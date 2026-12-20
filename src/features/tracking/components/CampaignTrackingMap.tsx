import { useEffect, useRef, type ComponentType, type Ref } from 'react'
import { WebView as RNWebView, type WebViewMessageEvent } from 'react-native-webview'
import { ENV } from '@/utils/env'
import { CAMPAIGN_MAP_HTML, type CampaignMapEvent, type CampaignMapState } from './campaignMapHtml'

type WebViewHandle = { injectJavaScript: (script: string) => void }

const WebView = RNWebView as unknown as ComponentType<{
  ref?: Ref<WebViewHandle>
  originWhitelist: string[]
  source: { html: string; baseUrl?: string }
  onMessage: (e: WebViewMessageEvent) => void
  onError?: (e: { nativeEvent?: { description?: string } }) => void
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

const MAP_ERROR_TEXT = 'Không tải được bản đồ'

type Props = {
  state: CampaignMapState
  onEvent?: (event: CampaignMapEvent) => void
}

/** Bản đồ Leaflet đa chặng cho chiến dịch trong WebView. */
export function CampaignTrackingMap({ state, onEvent }: Props) {
  const ref = useRef<WebViewHandle>(null)
  const ready = useRef(false)
  const latest = useRef(state)
  latest.current = state

  const push = (s: CampaignMapState) => {
    if (!ready.current) return
    ref.current?.injectJavaScript(`window.__capnongCampaign && window.__capnongCampaign(${JSON.stringify(s)}); true;`)
  }

  useEffect(() => {
    push(state)
  }, [state])

  /**
   * Chi tiết kỹ thuật chỉ ghi ra log (xem bằng `adb logcat`), UI chỉ nhận câu thân thiện.
   * Lỗi JS xảy ra khi bản đồ đã chạy thì chỉ ghi log, không thay cả bản đồ bằng thông báo lỗi.
   */
  const fail = (detail: string, fatal = !ready.current) => {
    console.warn('[CampaignTrackingMap]', detail)
    if (fatal) onEvent?.({ type: 'error', message: MAP_ERROR_TEXT })
  }

  const onMessage = (e: WebViewMessageEvent) => {
    let msg: CampaignMapEvent
    try {
      msg = JSON.parse(e.nativeEvent.data) as CampaignMapEvent
    } catch {
      return
    }
    if (msg.type === 'error') {
      fail(msg.message)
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
      source={{ html: CAMPAIGN_MAP_HTML }}
      onMessage={onMessage}
      onError={(e) => fail('WebView: ' + (e?.nativeEvent?.description || 'không mở được trang'), true)}
      onRenderProcessGone={(e) => fail('WebView bị dừng' + (e?.nativeEvent?.didCrash ? ' (crash)' : ''), true)}
      // Bản test/dev cho phép mở chrome://inspect để xem console của trang bản đồ; production thì tắt.
      webviewDebuggingEnabled={__DEV__ || ENV.ALLOW_SERVER_OVERRIDE}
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
