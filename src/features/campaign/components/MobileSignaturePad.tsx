import { RotateCcw } from 'lucide-react-native'
import { type ComponentType, type Ref, useRef, useState } from 'react'
import { Pressable, View } from 'react-native'
import { WebView as RNWebView, type WebViewMessageEvent } from 'react-native-webview'
import { AppText } from '@/components/ui'

type WebViewHandle = { injectJavaScript: (script: string) => void }
const WebView = RNWebView as unknown as ComponentType<{
  ref?: Ref<WebViewHandle>
  originWhitelist?: string[]
  source: { html: string }
  scrollEnabled?: boolean
  nestedScrollEnabled?: boolean
  javaScriptEnabled?: boolean
  onMessage: (e: WebViewMessageEvent) => void
}>

interface MobileSignaturePadProps {
  label?: string
  hint?: string
  value: string | null
  onChange: (dataUrl: string | null) => void
  height?: number
}

const PAD_HTML = `<!doctype html>
<html>
<head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<style>
  html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#fff;touch-action:none;}
  canvas{display:block;width:100%;height:100%;touch-action:none;}
</style>
</head>
<body>
<canvas id="c"></canvas>
<script>
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
let drawing = false;
let hasInk = false;
function setup() {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = canvas.clientWidth * dpr;
  canvas.height = canvas.clientHeight * dpr;
  ctx.scale(dpr, dpr);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = '#1c2216';
}
setup();
window.addEventListener('resize', () => { if (!hasInk) setup(); });
function pos(e) {
  const r = canvas.getBoundingClientRect();
  const t = e.touches && e.touches[0] ? e.touches[0] : e;
  return { x: t.clientX - r.left, y: t.clientY - r.top };
}
function start(e) {
  e.preventDefault();
  drawing = true;
  hasInk = true;
  const p = pos(e);
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x + 0.01, p.y + 0.01);
  ctx.stroke();
}
function move(e) {
  if (!drawing) return;
  e.preventDefault();
  const p = pos(e);
  ctx.lineTo(p.x, p.y);
  ctx.stroke();
}
function end() {
  if (!drawing) return;
  drawing = false;
  window.ReactNativeWebView && window.ReactNativeWebView.postMessage(canvas.toDataURL('image/png'));
}
canvas.addEventListener('touchstart', start, { passive: false });
canvas.addEventListener('touchmove', move, { passive: false });
canvas.addEventListener('touchend', end);
canvas.addEventListener('mousedown', start);
canvas.addEventListener('mousemove', move);
window.addEventListener('mouseup', end);
window.clearSig = function() {
  hasInk = false;
  setup();
};
</script>
</body>
</html>`

/** Khung ký điện tử trên Mobile, xuất PNG DataURL tương thích BE & pdfmake */
export function MobileSignaturePad({
  label = 'Chữ ký điện tử Bên B (Nhà vườn)',
  hint = 'Ký tay trực tiếp vào khung bên dưới',
  value,
  onChange,
  height = 140,
}: MobileSignaturePadProps) {
  const webRef = useRef<WebViewHandle>(null)
  const [hasStroke, setHasStroke] = useState(Boolean(value))

  const clear = () => {
    webRef.current?.injectJavaScript('window.clearSig && window.clearSig(); true;')
    setHasStroke(false)
    onChange(null)
  }

  return (
    <View className="gap-1.5">
      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-1">
          <AppText className="text-xs font-bold text-[#1c2216]">{label}</AppText>
          <AppText className="text-[11px] text-[#6d7768]">{hint}</AppText>
        </View>
        <Pressable
          onPress={clear}
          disabled={!hasStroke}
          className="flex-row items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1 disabled:opacity-40"
        >
          <RotateCcw size={12} color="#4b5563" />
          <AppText className="text-[11px] font-bold text-neutral-600">Ký lại</AppText>
        </Pressable>
      </View>
      <View style={{ height }} className="overflow-hidden rounded-xl border-2 border-dashed border-[#c8dac0] bg-white">
        <WebView
          ref={webRef}
          originWhitelist={['*']}
          source={{ html: PAD_HTML }}
          scrollEnabled={false}
          nestedScrollEnabled={false}
          javaScriptEnabled
          onMessage={(e: WebViewMessageEvent) => {
            const dataUrl = e.nativeEvent.data
            if (dataUrl?.startsWith('data:image/png')) {
              setHasStroke(true)
              onChange(dataUrl)
            }
          }}
        />
      </View>
    </View>
  )
}
