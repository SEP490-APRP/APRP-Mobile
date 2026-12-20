import { useEffect, useRef, type ComponentType, type Ref } from 'react'
import { WebView as RNWebView, type WebViewMessageEvent } from 'react-native-webview'
import { MAP_HTML, type MapEvent, type MapState } from './mapHtml'

type WebViewHandle = { injectJavaScript: (script: string) => void }

// Kiểu props của react-native-webview 14 gộp props iOS/Android/Windows thành `never`
// với typings RN 0.88, nên khai báo lại phần props màn hình này dùng.
const WebView = RNWebView as unknown as ComponentType<{
  ref?: Ref<WebViewHandle>
  originWhitelist: string[]
  source: { html: string; baseUrl?: string }
  onMessage: (e: WebViewMessageEvent) => void
  onError?: (e: { nativeEvent?: { description?: string } }) => void
  onHttpError?: (e: { nativeEvent?: { statusCode?: number; url?: string } }) => void
  onLoadStart?: () => void
  onLoadEnd?: () => void
  onRenderProcessGone?: (e: { nativeEvent?: { didCrash?: boolean } }) => void
  webviewDebuggingEnabled?: boolean
  javaScriptEnabled?: boolean
  domStorageEnabled?: boolean
  scrollEnabled?: boolean
  overScrollMode?: 'always' | 'content' | 'never'
  setSupportMultipleWindows?: boolean
  mixedContentMode?: 'never' | 'always' | 'compatibility'
  style?: object
}>

type Props = {
  state: MapState
  onEvent?: (event: MapEvent) => void
}

/** Bản đồ Leaflet trong WebView; mỗi lần state đổi thì đẩy xuống trang qua injectJavaScript. */
export function TrackingMap({ state, onEvent }: Props) {
  const ref = useRef<WebViewHandle>(null)
  const ready = useRef(false)
  const latest = useRef(state)
  latest.current = state

  const push = (s: MapState) => {
    if (!ready.current) return
    ref.current?.injectJavaScript(`window.__capnong && window.__capnong(${JSON.stringify(s)}); true;`)
  }

  useEffect(() => {
    push(state)
  }, [state])

  // Chẩn đoán: ghi lại WebView đã tới bước nào. Nếu sau 10 giây trang chưa báo 'ready'
  // thì báo lỗi kèm các bước để biết hỏng ở khâu nạp HTML hay khâu chạy JS.
  const stage = useRef({ loadStart: false, loadEnd: false })
  useEffect(() => {
    const timer = setTimeout(() => {
      if (ready.current) return
      const s = stage.current
      onEvent?.({
        type: 'error',
        message: `Bản đồ không phản hồi (loadStart=${s.loadStart ? 'có' : 'không'}, loadEnd=${s.loadEnd ? 'có' : 'không'}, ready=không)`,
      })
    }, 10000)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onMessage = (e: WebViewMessageEvent) => {
    let msg: MapEvent
    try {
      msg = JSON.parse(e.nativeEvent.data) as MapEvent
    } catch {
      return
    }
    if (msg.type === 'ready') {
      ready.current = true
      push(latest.current)
    }
    onEvent?.(msg)
  }

  return (
    <WebView
      ref={ref}
      originWhitelist={['*']}
      source={{ html: MAP_HTML }}
      onMessage={onMessage}
      onError={(e) => onEvent?.({ type: 'error', message: 'WebView: ' + (e?.nativeEvent?.description || 'Không mở được bản đồ') })}
      onHttpError={(e) => onEvent?.({ type: 'error', message: 'HTTP ' + (e?.nativeEvent?.statusCode || '?') + ' khi tải bản đồ' })}
      onLoadStart={() => {
        stage.current.loadStart = true
      }}
      onLoadEnd={() => {
        stage.current.loadEnd = true
      }}
      onRenderProcessGone={(e) =>
        onEvent?.({ type: 'error', message: 'WebView bị dừng' + (e?.nativeEvent?.didCrash ? ' (crash)' : '') })
      }
      // Cho phép mở chrome://inspect trên máy tính để xem console của trang bản đồ.
      webviewDebuggingEnabled
      javaScriptEnabled
      domStorageEnabled
      mixedContentMode="compatibility"
      scrollEnabled={false}
      overScrollMode="never"
      setSupportMultipleWindows={false}
      style={{ flex: 1, backgroundColor: '#eef2ea' }}
    />
  )
}
