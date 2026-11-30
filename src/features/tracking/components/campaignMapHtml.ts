import { ENV } from '@/utils/env'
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
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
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
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
(function () {
  function send(msg) {
    var s = JSON.stringify(msg);
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(s);
    else if (window.parent && window.parent !== window) window.parent.postMessage({ capnongCampaignMap: msg }, '*');
  }
  if (!window.L) { send({ type: 'error', message: 'Không tải được thư viện bản đồ' }); return; }

  var map = L.map('map', { zoomControl: false, attributionControl: true }).setView([10.78, 106.70], 13);
  var gKey = '${ENV.GOOGLE_MAPS_API_KEY}';
  var googleUrl = 'https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}' + (gKey ? '&key=' + encodeURIComponent(gKey) : '');
  var baseLayer = L.tileLayer(googleUrl, {
    maxZoom: 20,
    subdomains: '0123',
    attribution: '&copy; Google Maps'
  }).addTo(map);

  baseLayer.on('tileerror', function () {
    if (!map.__osmFallback) {
      map.__osmFallback = true;
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors'
      }).addTo(map);
    }
  });
  map.on('dragstart', function () { send({ type: 'userMoved' }); });

  var stopsLayer = L.layerGroup().addTo(map);
  var futureLine = null;
  var activeLine = null, activePts = null, activeKey = '', activeFetched = false;
  var bike = null;
  var lastFutureKey = '', lastRecenter = -1, firstFit = true, state = null;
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
    var txt = s.done ? '✓' : (s.kind === 'SITE' ? 'K' : String(s.seq));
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

  function bikeIcon(h) {
    return L.divIcon({
      className: '', iconSize: [46, 46], iconAnchor: [23, 23],
      html: '<svg class="bike" viewBox="0 0 48 48"><circle cx="24" cy="24" r="21" fill="#00B14F" stroke="#fff" stroke-width="3"/>' +
        '<g class="bike-rot" transform="rotate(' + h + ',24,24)"><polygon points="24,5 29,13 19,13" fill="#fff"/>' +
        '<g transform="translate(13,14) scale(0.9)" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
        '<circle cx="4" cy="11" r="3"/><circle cx="18" cy="11" r="3"/><path d="M4 11l4-6h5l2 3h3"/><path d="M12 5l-2 6h5"/></g></g></svg>'
    });
  }

  function routeKey(a, b) { return [a.lat, a.lng, b.lat, b.lng].map(function (n) { return n.toFixed(5); }).join(','); }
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
    return pts.map(function (p) { return p.lng.toFixed(5) + ',' + p.lat.toFixed(5); }).join(';');
  }

  function routeOnce(pts) {
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var t = setTimeout(function () { if (ctrl) ctrl.abort(); }, 8000);
    var url = 'https://router.project-osrm.org/route/v1/driving/' + osrmCoords(pts) + '?overview=full&geometries=geojson';
    return fetch(url, ctrl ? { signal: ctrl.signal } : {}).then(function (r) { return r.json(); }).then(function (d) {
      clearTimeout(t);
      var c = d && d.routes && d.routes[0] && d.routes[0].geometry && d.routes[0].geometry.coordinates;
      return c && c.length ? resample(c.map(function (p) { return { lat: p[1], lng: p[0] }; }), 0.00032) : [];
    }).catch(function () { clearTimeout(t); return []; });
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
    if (!bike) {
      lastHeading = fallbackHeading || 0;
      bike = L.marker([to.lat, to.lng], { icon: bikeIcon(lastHeading), zIndexOffset: 1000 }).addTo(map);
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
    if (s.follow && s.shipper) {
      map.setView([s.shipper.lat, s.shipper.lng], Math.max(map.getZoom(), 15), { animate: !firstFit });
      return;
    }
    var pts = validStops.map(function (st) { return [st.lat, st.lng]; });
    if (s.shipper) pts.push([s.shipper.lat, s.shipper.lng]);
    if (pts.length === 1) map.setView(pts[0], 15);
    else if (pts.length > 1) map.fitBounds(pts, { paddingTopLeft: [40, 80], paddingBottomRight: [40, 220], maxZoom: 15 });
  }

  window.__capnongCampaign = function (s) {
    state = s;
    if (!s || !s.stops) return;

    stopsLayer.clearLayers();
    var validStops = s.stops.filter(function (st) { return typeof st.lat === 'number' && typeof st.lng === 'number'; });
    validStops.forEach(function (st, idx) {
      var m = L.marker([st.lat, st.lng], { icon: stopIcon(st), zIndexOffset: st.active ? 700 : 300 });
      m.on('click', function () { send({ type: 'selectStop', stopId: st.id, index: idx }); });
      m.addTo(stopsLayer);
    });

    var futureStops = validStops.slice(Math.min(s.activeIndex || 0, Math.max(0, validStops.length - 1)));
    var fKey = futureStops.map(function (st) { return st.id + ':' + st.lat.toFixed(4) + ',' + st.lng.toFixed(4); }).join('|');
    if (fKey !== lastFutureKey) {
      lastFutureKey = fKey;
      if (futureStops.length >= 2) {
        routeOnce(futureStops).then(function (pts) {
          if (fKey !== lastFutureKey) return;
          setFutureRoute(pts.length ? pts : futureStops);
        });
      } else {
        setFutureRoute([]);
      }
    }

    var targetStop = validStops[s.activeIndex] || validStops[0] || null;
    if (s.demoRoute && s.demoRoute.length > 1 && targetStop) {
      var dk = targetStop.id + ':' + routeKey(s.demoRoute[0], s.demoRoute[s.demoRoute.length - 1]) + ':' + s.demoRoute.length;
      if (dk !== activeKey) {
        activeKey = dk;
        activeFetched = true;
        setActiveRoute(resample(s.demoRoute, 0.00032));
      } else {
        trimActiveLeg(s.shipper ? shown : null);
      }
    } else if (s.shipper && targetStop) {
      var baseKey = targetStop.id + ':' + targetStop.lat.toFixed(4) + ',' + targetStop.lng.toFixed(4);
      var offRoute = activePts && activePts.length ? closestInfo(activePts, s.shipper).dist > 0.0025 : false;
      if (baseKey !== activeKey || !activeFetched || offRoute) {
        activeKey = baseKey;
        activeFetched = true;
        routeOnce([s.shipper, targetStop]).then(function (pts) {
          if (activeKey !== baseKey) return;
          setActiveRoute(pts.length ? pts : [s.shipper, targetStop]);
        });
      } else {
        trimActiveLeg(shown);
      }
    } else {
      activeKey = '';
      activeFetched = false;
      setActiveRoute([]);
    }

    if (s.shipper) moveBike(s.shipper, s.heading);
    else if (bike) { map.removeLayer(bike); bike = null; shown = null; lastTarget = null; trimActiveLeg(null); }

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
