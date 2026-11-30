import { useEffect, useRef } from 'react'
import { CAMPAIGN_MAP_HTML, type CampaignMapEvent, type CampaignMapState } from './campaignMapHtml'

type Props = {
  state: CampaignMapState
  onEvent?: (event: CampaignMapEvent) => void
}

/** Bản web: cùng trang Leaflet đa chặng nhưng đặt trong iframe, trao đổi bằng postMessage. */
export function CampaignTrackingMap({ state, onEvent }: Props) {
  const frame = useRef<HTMLIFrameElement>(null)
  const ready = useRef(false)
  const latest = useRef(state)
  latest.current = state
  const onEventRef = useRef(onEvent)
  onEventRef.current = onEvent

  useEffect(() => {
    const listener = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return
      const msg = (e.data as { capnongCampaignMap?: CampaignMapEvent })?.capnongCampaignMap
      if (!msg) return
      if (msg.type === 'ready') {
        ready.current = true
        frame.current?.contentWindow?.postMessage(latest.current, '*')
      }
      onEventRef.current?.(msg)
    }
    window.addEventListener('message', listener)
    return () => window.removeEventListener('message', listener)
  }, [])

  useEffect(() => {
    if (ready.current) frame.current?.contentWindow?.postMessage(state, '*')
  }, [state])

  return (
    <iframe
      ref={frame}
      title="Bản đồ lộ trình chiến dịch"
      srcDoc={CAMPAIGN_MAP_HTML}
      style={{ flex: 1, width: '100%', height: '100%', border: 0, backgroundColor: '#eef2ea' }}
    />
  )
}

