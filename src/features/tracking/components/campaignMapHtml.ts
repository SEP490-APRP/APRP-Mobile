import { ENV } from '@/utils/env'
import { toJsStringLiteral } from '../utils/htmlEmbed'
import { LEAFLET_CSS, LEAFLET_JS } from './leafletAssets'
import type { LatLng } from '../utils/trackingRules'

export interface CampaignStopPoint {
  id: string
  kind: 'SITE' | 'HUB' | 'BUYER'
  seq: number
  label: string
  lat: number
  lng: number
  done: boolean
  active: boolean
}

export interface CampaignMapState {
  stops: CampaignStopPoint[]
  shipper: LatLng | null
  heading: number
  activeIndex: number
  mode?: 'trip' | 'orders'
  demoRoute?: LatLng[] | null
  follow: boolean
  recenter: number
}

export type CampaignMapEvent =
  | { type: 'ready' }
  | { type: 'userMoved' }
  | { type: 'selectStop'; stopId: string; index: number }
  | { type: 'error'; message: string }

/**
 * Trang Leaflet đa chặng cho luồng chiến dịch:
 * Xe tài xế -> Điểm tập kết -> Hub 1..N -> Khách 1..N.
 * Đồng bộ hoàn toàn với mapHtml.ts:
 * - Tự động cắt/xoá đoạn đường đã đi qua (sliceAhead) theo từng nhịp di chuyển.
 * - Xe di chuyển mượt, xoay hướng theo bearing thực tế, snap khi nhảy > ~330m.
 * - Tự re-route OSRM khi đi lệch tuyến (> ~250m) nếu không dùng demoRoute.
 */
export const CAMPAIGN_MAP_HTML = `<!doctype html>
<html><head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<style>${LEAFLET_CSS}</style>
<style>
  html, body, #map { margin: 0; height: 100%; width: 100%; background: #eef2ea; }
  .c-pin-wrap { transform: translate(-50%, -100%); display: flex; flex-direction: column; align-items: center; cursor: pointer; }
  .c-lbl { margin-bottom: 3px; max-width: 140px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    background: #fff; border: 1.5px solid #cbd5e1; color: #0f172a; font: 700 11px/1.2 system-ui;
    padding: 2px 6px; border-radius: 8px; box-shadow: 0 1px 4px rgba(0,0,0,.22); }
  .c-dot { display: flex; align-items: center; justify-content: center; width: 32px; height: 32px;
    border-radius: 16px; border: 3px solid #fff; color: #fff; font: 800 13px system-ui;
    box-shadow: 0 2px 6px rgba(0,0,0,.35); transition: transform .15s ease; }
  .c-pin-wrap.active .c-dot { transform: scale(1.18); box-shadow: 0 0 0 4px rgba(234,88,12,.35), 0 3px 8px rgba(0,0,0,.4); }
  .c-pin-wrap.active .c-lbl { border-color: #ea580c; color: #9a3412; }
  .c-pin-wrap.done .c-dot { opacity: .65; }
  .bike { width: 46px; height: 46px; }
  .leaflet-control-attribution { font-size: 9px; }
</style>
</head><body>
<div id="map"></div>
<script>
// Khối riêng, đặt trước mọi script khác: lỗi cú pháp ở khối sau vẫn báo được về app.
window.onerror = function (msg, url, line) {
  var m = { type: 'error', message: 'Map JS: ' + msg + ' (L' + line + ')' };
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(m));
  else if (window.parent && window.parent !== window) window.parent.postMessage({ capnongCampaignMap: m }, '*');
};
</script>
<script>${LEAFLET_JS}</script>
<script>
(function () {
  function send(msg) {
    var s = JSON.stringify(msg);
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(s);
    else if (window.parent && window.parent !== window) window.parent.postMessage({ capnongCampaignMap: msg }, '*');
  }
  if (!window.L) { send({ type: 'error', message: 'Không tải được thư viện bản đồ' }); return; }

  var map = L.map('map', { zoomControl: false, attributionControl: true }).setView([10.78, 106.70], 13);
  var gKey = ${toJsStringLiteral(ENV.GOOGLE_MAPS_API_KEY)};
  var googleUrl = 'https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}' + (gKey ? '&key=' + encodeURIComponent(gKey) : '');
  var baseLayer = L.tileLayer(googleUrl, {
    maxZoom: 20,
    subdomains: '0123',
    attribution: '&copy; Google Maps'
  }).addTo(map);

  baseLayer.on('tileerror', function () {
    if (!map.__osmFallback) {
      map.__osmFallback = true;
      L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        maxZoom: 19,
        subdomains: 'abcd',
        attribution: '&copy; OpenStreetMap &copy; CARTO'
      }).addTo(map);
    }
  });
  map.on('dragstart', function () { send({ type: 'userMoved' }); });

  var stopsLayer = L.layerGroup().addTo(map);
  var futureLine = null;
  var activeLine = null, activePts = null, activeKey = '', activeFetched = false;
  var bike = null, bikeMode = '';
  var lastStopsKey = '', lastFutureKey = '', lastFutureOk = false, lastFutureTryAt = 0, lastActiveOk = false, lastActiveTryAt = 0, lastRecenter = -1, firstFit = true, state = null;
  var shown = null, lastTarget = null, anim = null, lastHeading = 0, lastMoveTime = 0, lastTrimTime = 0;

  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function pinColor(kind, done) {
    if (done) return '#64748b';
    if (kind === 'SITE') return '#d97706';
    if (kind === 'HUB') return '#15803d';
    return '#e11d48';
  }

  function stopIcon(s) {
    var bg = pinColor(s.kind, s.done);
    var txt = s.done ? '✓' : (s.kind === 'SITE' ? 'K' : (s.kind === 'HUB' && state && state.mode === 'orders' ? 'H' : String(s.seq)));
    var cls = 'c-pin-wrap' + (s.active ? ' active' : '') + (s.done ? ' done' : '');
    return L.divIcon({
      className: '',
      iconSize: [0, 0],
      html: '<div class="' + cls + '">' +
        '<span class="c-lbl">' + esc(s.label) + '</span>' +
        '<div class="c-dot" style="background:' + bg + '">' + esc(txt) + '</div>' +
      '</div>'
    });
  }

  function truckIcon(h) {
    return L.divIcon({
      className: '', iconSize: [46, 46], iconAnchor: [23, 23],
      html: '<svg class="bike" viewBox="0 0 48 48"><circle cx="24" cy="24" r="21" fill="#326318" stroke="#fff" stroke-width="3"/>' +
        '<g class="bike-rot" transform="rotate(' + h + ',24,24)"><polygon points="24,5 29,13 19,13" fill="#fff"/>' +
        '<g transform="translate(13,15) scale(0.9)" fill="none" stroke="#fff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">' +
        '<rect x="1" y="4" width="13" height="9" rx="1.5"/><path d="M14 7h4l3 3v3h-7z"/><circle cx="6" cy="15" r="2.2" fill="#fff"/><circle cx="18" cy="15" r="2.2" fill="#fff"/></g></g></svg>'
    });
  }

  function vehicleIcon(h) {
    return (state && state.mode === 'trip') ? truckIcon(h) : bikeIcon(h);
  }

  function bikeIcon(h) {
    return L.divIcon({
      className: '', iconSize: [46, 46], iconAnchor: [23, 23],
      html: '<svg class="bike" viewBox="0 0 48 48"><circle cx="24" cy="24" r="21" fill="#00B14F" stroke="#fff" stroke-width="3"/>' +
        '<g class="bike-rot" transform="rotate(' + h + ',24,24)"><polygon points="24,5 29,13 19,13" fill="#fff"/>' +
        '<g transform="translate(13,14) scale(0.9)" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
        '<circle cx="4" cy="11" r="3"/><circle cx="18" cy="11" r="3"/><path d="M4 11l4-6h5l2 3h3"/><path d="M12 5l-2 6h5"/></g></g></svg>'
    });
  }

  function isValidPt(p) {
    return Boolean(p && typeof p.lat === 'number' && Number.isFinite(p.lat) && typeof p.lng === 'number' && Number.isFinite(p.lng));
  }

  function routeKey(a, b) {
    if (!isValidPt(a) || !isValidPt(b)) return '';
    return [a.lat, a.lng, b.lat, b.lng].map(function (n) { return n.toFixed(5); }).join(',');
  }
  function calcBearing(a, b) {
    var rad = Math.PI / 180;
    var lat1 = a.lat * rad, lat2 = b.lat * rad, dLng = (b.lng - a.lng) * rad;
    var y = Math.sin(dLng) * Math.cos(lat2);
    var x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
    return ((Math.atan2(y, x) / rad) + 360) % 360;
  }

  function resample(pts, stepDeg) {
    if (!pts || pts.length <= 1) return pts || [];
    var out = [pts[0]], carry = 0, step = stepDeg || 0.00032;
    for (var i = 1; i < pts.length; i++) {
      var prev = pts[i - 1], curr = pts[i];
      var seg = Math.hypot(curr.lat - prev.lat, curr.lng - prev.lng);
      if (seg < 1e-6) continue;
      while (carry + seg >= step) {
        var need = step - carry, t = need / seg;
        var next = { lat: prev.lat + (curr.lat - prev.lat) * t, lng: prev.lng + (curr.lng - prev.lng) * t };
        out.push(next);
        prev = next;
        seg -= need;
        carry = 0;
      }
      carry += seg;
    }
    out.push(pts[pts.length - 1]);
    return out;
  }

  function osrmCoords(pts) {
    return (pts || []).filter(isValidPt).map(function (p) { return p.lng.toFixed(5) + ',' + p.lat.toFixed(5); }).join(';');
  }

  function dedupPts(pts) {
    var out = [];
    (pts || []).filter(isValidPt).forEach(function (p) {
      var prev = out[out.length - 1];
      if (!prev || Math.hypot(p.lat - prev.lat, p.lng - prev.lng) > 0.00015) out.push(p);
    });
    return out;
  }

  function fetchOsrmSingle(pts, attempt) {
    var clean = dedupPts(pts);
    if (clean.length < 2) return Promise.resolve([]);
    var tried = attempt || 0;
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var t = setTimeout(function () { if (ctrl) ctrl.abort(); }, 10000);
    var url = 'https://router.project-osrm.org/route/v1/driving/' + osrmCoords(clean) + '?overview=full&geometries=geojson';
    return fetch(url, ctrl ? { signal: ctrl.signal } : {}).then(function (r) { return r.json(); }).then(function (d) {
      clearTimeout(t);
      var c = d && d.routes && d.routes[0] && d.routes[0].geometry && d.routes[0].geometry.coordinates;
      return c && c.length > 1 ? resample(c.map(function (p) { return { lat: p[1], lng: p[0] }; }), 0.00032) : [];
    }).catch(function () {
      clearTimeout(t);
      if (tried < 1) {
        return new Promise(function (resolve) { setTimeout(resolve, 600); }).then(function () { return fetchOsrmSingle(clean, tried + 1); });
      }
      return [];
    });
  }

  function routeOnce(pts) {
    var clean = dedupPts(pts);
    if (clean.length < 2) return Promise.resolve([]);
    return fetchOsrmSingle(clean, 0).then(function (res) {
      if (res.length > 1 || clean.length <= 2) return res;
      // Fallback ghép từng chặng lẻ nếu OSRM multi-waypoint thất bại
      var jobs = [];
      for (var i = 0; i < clean.length - 1; i++) jobs.push(fetchOsrmSingle([clean[i], clean[i + 1]], 0));
      return Promise.all(jobs).then(function (legs) {
        var merged = [];
        legs.forEach(function (leg) {
          if (leg.length > 1) merged = merged.concat(leg);
        });
        return merged;
      });
    });
  }

  function toLL(pts) { return pts.map(function (p) { return [p.lat, p.lng]; }); }

  function closestInfo(pts, p) {
    var best = 0, min = Infinity;
    for (var i = 0; i < pts.length; i++) {
      var d = Math.pow(pts[i].lat - p.lat, 2) + Math.pow(pts[i].lng - p.lng, 2);
      if (d < min) { min = d; best = i; }
    }
    return { idx: best, dist: Math.sqrt(min) };
  }

  function sliceAhead(pts, pos) {
    var info = closestInfo(pts, pos);
    var idx = info.idx;
    if (idx < pts.length - 1) {
      var a = pts[idx], b = pts[idx + 1];
      var dot = (pos.lat - a.lat) * (b.lat - a.lat) + (pos.lng - a.lng) * (b.lng - a.lng);
      if (dot > 0) idx = idx + 1;
    }
    return [[pos.lat, pos.lng]].concat(toLL(pts.slice(idx)));
  }

  function trimActiveLeg(pos) {
    if (!activeLine || !activePts || !activePts.length) return;
    if (!pos) { activeLine.setLatLngs(toLL(activePts)); return; }
    activeLine.setLatLngs(sliceAhead(activePts, pos));
  }

  function setActiveRoute(pts) {
    activePts = pts;
    if (activeLine) { map.removeLayer(activeLine); activeLine = null; }
    if (pts && pts.length) {
      activeLine = L.polyline(toLL(pts), { color: '#EA580C', weight: 6, opacity: 0.9 }).addTo(map);
      trimActiveLeg(shown || (state && state.shipper));
    }
  }

  function setFutureRoute(pts) {
    if (futureLine) { map.removeLayer(futureLine); futureLine = null; }
    if (pts && pts.length >= 2) {
      futureLine = L.polyline(toLL(pts), { color: '#00B14F', weight: 5, opacity: 0.65, dashArray: '8,6' }).addTo(map);
    }
  }

  function rotateBike(h) {
    if (!bike) return;
    var el = bike.getElement();
    var rot = el && el.querySelector && el.querySelector('.bike-rot');
    if (rot) rot.setAttribute('transform', 'rotate(' + h + ',24,24)');
  }

  function safelyPan(pos) {
    if (!state || !state.follow) return;
    map.panTo([pos.lat, pos.lng], { animate: false });
  }

  function moveBike(to, fallbackHeading) {
    var desiredMode = (state && state.mode) || 'orders';
    if (!bike || bikeMode !== desiredMode) {
      if (bike) map.removeLayer(bike);
      bikeMode = desiredMode;
      lastHeading = fallbackHeading || 0;
      bike = L.marker([to.lat, to.lng], { icon: vehicleIcon(lastHeading), zIndexOffset: 1000 }).addTo(map);
      shown = to;
      lastTarget = to;
      lastMoveTime = Date.now();
      trimActiveLeg(shown);
      return;
    }
    if (lastTarget && Math.abs(to.lat - lastTarget.lat) < 1e-6 && Math.abs(to.lng - lastTarget.lng) < 1e-6) {
      return;
    }
    lastTarget = to;
    var from = shown || to;
    var dist = Math.hypot(to.lat - from.lat, to.lng - from.lng);
    if (dist > 0.00002) {
      lastHeading = calcBearing(from, to);
      rotateBike(lastHeading);
    }
    var now = Date.now();
    var dt = lastMoveTime ? (now - lastMoveTime) : 800;
    lastMoveTime = now;
    if (anim) cancelAnimationFrame(anim);

    // Nhảy cóc > ~330m (mới bật Fake GPS hoặc bấm Tới ngay) -> snap tức thì
    if (dist > 0.003) {
      shown = to;
      bike.setLatLng([to.lat, to.lng]);
      trimActiveLeg(shown);
      safelyPan(shown);
      return;
    }

    var dur = Math.max(200, Math.min(1800, dt * 0.98));
    var start = now;
    (function step() {
      if (!bike) { anim = null; return; }
      var curNow = Date.now();
      var k = Math.min(1, (curNow - start) / dur);
      shown = { lat: from.lat + (to.lat - from.lat) * k, lng: from.lng + (to.lng - from.lng) * k };
      bike.setLatLng([shown.lat, shown.lng]);
      if (curNow - lastTrimTime >= 120 || k >= 1) {
        lastTrimTime = curNow;
        trimActiveLeg(shown);
      }
      safelyPan(shown);
      if (k < 1) anim = requestAnimationFrame(step);
      else anim = null;
    })();
  }

  function frame(s, validStops) {
    if (s.follow && isValidPt(s.shipper)) {
      map.setView([s.shipper.lat, s.shipper.lng], Math.max(map.getZoom(), 15), { animate: !firstFit });
      return;
    }
    var pts = validStops.map(function (st) { return [st.lat, st.lng]; });
    if (isValidPt(s.shipper)) pts.push([s.shipper.lat, s.shipper.lng]);
    if (pts.length === 1) map.setView(pts[0], 15);
    else if (pts.length > 1) {
      var h = (map.getSize && map.getSize().y) || 320;
      var padTop = Math.min(72, Math.max(24, Math.round(h * 0.22)));
      var padBottom = Math.min(56, Math.max(20, Math.round(h * 0.18)));
      map.fitBounds(pts, { paddingTopLeft: [36, padTop], paddingBottomRight: [36, padBottom], maxZoom: 15 });
    }
  }

  window.__capnongCampaign = function (s) {
    state = s;
    if (!s || !s.stops) return;

    var validStops = s.stops.filter(function (st) {
      return typeof st.lat === 'number' && Number.isFinite(st.lat) && typeof st.lng === 'number' && Number.isFinite(st.lng);
    });
    var stopsKey = validStops.map(function (st) {
      return st.id + ':' + st.seq + ':' + st.label + ':' + st.lat.toFixed(5) + ',' + st.lng.toFixed(5) + ':' + (st.done ? 1 : 0) + ':' + (st.active ? 1 : 0);
    }).join('|') + '::' + (s.mode || '');
    if (stopsKey !== lastStopsKey) {
      lastStopsKey = stopsKey;
      stopsLayer.clearLayers();
      validStops.forEach(function (st, idx) {
        var m = L.marker([st.lat, st.lng], { icon: stopIcon(st), zIndexOffset: st.active ? 700 : 300 });
        m.on('click', function () { send({ type: 'selectStop', stopId: st.id, index: idx }); });
        m.addTo(stopsLayer);
      });
    }

    var targetStop = validStops[s.activeIndex] || validStops[0] || null;
    var activeIdxNum = Math.min(s.activeIndex || 0, Math.max(0, validStops.length - 1));
    var futureStops;
    if (s.mode === 'orders') {
      var afterActive = validStops.slice(activeIdxNum + 1).filter(function (st) { return !st.done; });
      var beforeActive = validStops.slice(0, activeIdxNum).filter(function (st) { return !st.done; });
      var seqList = (targetStop && !targetStop.done ? [targetStop] : []).concat(afterActive, beforeActive);
      futureStops = dedupPts(seqList);
    } else {
      futureStops = dedupPts(validStops.slice(activeIdxNum));
    }
    var fKey = futureStops.map(function (st) { return st.id + ':' + st.lat.toFixed(4) + ',' + st.lng.toFixed(4); }).join('|');
    var nowMs = Date.now();
    if (fKey !== lastFutureKey || (!lastFutureOk && nowMs - lastFutureTryAt > 4000)) {
      lastFutureKey = fKey;
      lastFutureTryAt = nowMs;
      if (futureStops.length >= 2) {
        lastFutureOk = false;
        routeOnce(futureStops).then(function (pts) {
          if (fKey !== lastFutureKey) return;
          if (pts.length > 1) {
            lastFutureOk = true;
            setFutureRoute(pts);
          } else {
            setFutureRoute(futureStops);
          }
        });
      } else {
        lastFutureOk = true;
        setFutureRoute([]);
      }
    }

    var demoPts = Array.isArray(s.demoRoute) ? s.demoRoute.filter(isValidPt) : null;
    var hasShipper = isValidPt(s.shipper);
    if (targetStop && targetStop.done) {
      activeKey = '';
      activeFetched = false;
      lastActiveOk = false;
      setActiveRoute([]);
    } else if (demoPts && demoPts.length > 1 && targetStop) {
      var dk = targetStop.id + ':' + routeKey(demoPts[0], demoPts[demoPts.length - 1]) + ':' + demoPts.length;
      if (dk !== activeKey) {
        activeKey = dk;
        activeFetched = true;
        lastActiveOk = true;
        setActiveRoute(resample(demoPts, 0.00032));
      } else {
        trimActiveLeg(hasShipper ? shown : null);
      }
    } else if (hasShipper && targetStop) {
      var baseKey = targetStop.id + ':' + targetStop.lat.toFixed(4) + ',' + targetStop.lng.toFixed(4);
      var offRoute = activePts && activePts.length ? closestInfo(activePts, s.shipper).dist > 0.0025 : false;
      var sameTargetSpot = Math.hypot(s.shipper.lat - targetStop.lat, s.shipper.lng - targetStop.lng) <= 0.00015;
      if (sameTargetSpot) {
        activeKey = baseKey;
        activeFetched = true;
        lastActiveOk = true;
        setActiveRoute([]);
      } else if (baseKey !== activeKey || !activeFetched || offRoute || (!lastActiveOk && nowMs - lastActiveTryAt > 4000)) {
        activeKey = baseKey;
        activeFetched = true;
        lastActiveOk = false;
        lastActiveTryAt = nowMs;
        routeOnce([s.shipper, targetStop]).then(function (pts) {
          if (activeKey !== baseKey) return;
          if (pts.length > 1) {
            lastActiveOk = true;
            setActiveRoute(pts);
          } else {
            setActiveRoute([s.shipper, targetStop]);
          }
        });
      } else {
        trimActiveLeg(shown);
      }
    } else {
      activeKey = '';
      activeFetched = false;
      lastActiveOk = false;
      setActiveRoute([]);
    }

    if (hasShipper) moveBike(s.shipper, s.heading);
    else {
      if (anim) { cancelAnimationFrame(anim); anim = null; }
      if (bike) { map.removeLayer(bike); bike = null; shown = null; lastTarget = null; trimActiveLeg(null); }
    }

    if (firstFit || s.recenter !== lastRecenter) {
      lastRecenter = s.recenter;
      frame(s, validStops);
      firstFit = false;
    }
  };

  window.addEventListener('message', function (e) {
    if (e.data && typeof e.data === 'object' && !e.data.capnongCampaignMap) window.__capnongCampaign(e.data);
  });
  send({ type: 'ready' });
})();
</script>
</body></html>`
