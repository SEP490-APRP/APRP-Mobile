import { useEffect, useRef, type ComponentType, type Ref } from 'react'
import { WebView as RNWebView, type WebViewMessageEvent } from 'react-native-webview'
import { CAMPAIGN_MAP_HTML, type CampaignMapEvent, type CampaignMapState } from './campaignMapHtml'

type WebViewHandle = { injectJavaScript: (script: string) => void }

const WebView = RNWebView as unknown as ComponentType<{
  ref?: Ref<WebViewHandle>
  originWhitelist: string[]
  source: { html: string; baseUrl?: string }
  onMessage: (e: WebViewMessageEvent) => void
  onError?: () => void
  javaScriptEnabled?: boolean
  domStorageEnabled?: boolean
  scrollEnabled?: boolean
  overScrollMode?: 'always' | 'content' | 'never'
  setSupportMultipleWindows?: boolean
  mixedContentMode?: 'never' | 'always' | 'compatibility'
  style?: object
}>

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

  const onMessage = (e: WebViewMessageEvent) => {
    let msg: CampaignMapEvent
    try {
      msg = JSON.parse(e.nativeEvent.data) as CampaignMapEvent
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
      source={{ html: CAMPAIGN_MAP_HTML }}
      onMessage={onMessage}
      onError={() => onEvent?.({ type: 'error', message: 'Không tải được bản đồ.' })}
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

