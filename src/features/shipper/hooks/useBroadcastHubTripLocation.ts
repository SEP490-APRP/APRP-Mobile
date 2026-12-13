import { Client } from '@stomp/stompjs'
import * as Location from 'expo-location'
import { useEffect, useRef } from 'react'
import { useBroadcastState } from '@/features/shipper/hooks/useBroadcastLocation'
import { stompBrokerUrl } from '@/features/tracking/utils/trackingRules'
import type { HubTrip } from '@/services'
import { useAuthStore, useServerConfigStore } from '@/stores'
import { ENV } from '@/utils/env'

const SEND_MS = 4000

/** True nếu ngày lấy hàng của chuyến vẫn ở tương lai (> hôm nay theo múi giờ Việt Nam UTC+7). */
export function isHubTripTooEarly(pickupDate?: string | null): boolean {
  if (!pickupDate) return false
  const datePart = String(pickupDate).slice(0, 10)
  const vnTodayStr = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10)
  return datePart > vnTodayStr
}

/**
 * Chuyến xe tải đang trong trạng thái thực thi (khóa nhận nhiệm vụ khác & bật phát GPS cho Admin tracking):
 * ARRIVED_AT_SITE, IN_TRANSIT, hoặc ACCEPTED đã chốt và tới ngày lấy hàng.
 */
export function isExecutingHubTrip(t: Pick<HubTrip, 'status' | 'confirmed' | 'pickupDate'>): boolean {
  if (t.status === 'ARRIVED_AT_SITE' || t.status === 'IN_TRANSIT') return true
  if (t.status === 'ACCEPTED') {
    return Boolean(t.confirmed) && !isHubTripTooEarly(t.pickupDate)
  }
  return false
}

/**
 * Khi tài xế đang giữ chuyến xe tải thực thi, phát GPS lên /app/shipper/hub-trip/location
 * để Admin Chiến dịch & Admin Hub tracking theo thời gian thực.
 */
export function useBroadcastHubTripLocation(tripId: number | undefined, _tripStatus?: string) {
  const token = useAuthStore((s) => s.token)
  const serverRevision = useServerConfigStore((s) => s.revision)
  const setHubTripState = useBroadcastState((s) => s.setHubTripState)
  const last = useRef<{ latitude: number; longitude: number } | null>(null)

  useEffect(() => {
    if (!tripId) {
      setHubTripState('off')
      return
    }
    let cancelled = false
    let watch: Location.LocationSubscription | null = null
    let timer: ReturnType<typeof setInterval> | null = null
    let gpsFailed = false
    setHubTripState('connecting')

    const client = new Client({
      brokerURL: stompBrokerUrl(ENV.API_URL),
      connectHeaders: token ? { Authorization: `Bearer ${token}` } : {},
      reconnectDelay: 3000,
      forceBinaryWSFrames: true,
      appendMissingNULLonIncoming: true,
      onWebSocketClose: () =>
        !cancelled && useBroadcastState.getState().hubTripState === 'live' && setHubTripState('connecting'),
      onStompError: () => !cancelled && setHubTripState('error'),
    })

    const send = (body: Record<string, unknown>) => {
      if (!client.connected) return
      client.publish({
        destination: '/app/shipper/hub-trip/location',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: JSON.stringify({ tripId, ...body }),
      })
    }

    const pushTick = () => {
      const { fakeScope, fakeCoords } = useBroadcastState.getState()
      if (fakeScope?.kind === 'trip' && fakeScope.id === tripId && fakeCoords) {
        // Giữ heartbeat vị trí giả lập khi tài xế quay về màn HubTripCard để bản đồ Admin không bị ngắt quãng
        send({ ...fakeCoords, isFake: true, gpsOff: false })
        return
      }
      if (last.current) {
        send({ ...last.current, gpsOff: false })
      } else if (gpsFailed) {
        send({ gpsOff: true })
      }
    }

    client.onConnect = () => {
      if (cancelled) return
      const { fakeScope, fakeCoords } = useBroadcastState.getState()
      const hasFake = fakeScope?.kind === 'trip' && fakeScope.id === tripId && Boolean(fakeCoords)
      setHubTripState(gpsFailed && !last.current && !hasFake ? 'no-permission' : 'live')
      pushTick()
    }
    client.activate()
    timer = setInterval(pushTick, SEND_MS)

    ;(async () => {
      const perm = await Location.requestForegroundPermissionsAsync().catch(() => null)
      if (cancelled) return
      if (perm?.status !== 'granted') {
        gpsFailed = true
        const { fakeScope, fakeCoords } = useBroadcastState.getState()
        const hasFake = fakeScope?.kind === 'trip' && fakeScope.id === tripId && Boolean(fakeCoords)
        if (!hasFake) setHubTripState('no-permission')
        pushTick()
        return
      }

      const cached = await Location.getLastKnownPositionAsync().catch(() => null)
      if (cancelled) return
      if (cached && !last.current) {
        last.current = { latitude: cached.coords.latitude, longitude: cached.coords.longitude }
        pushTick()
      }

      // Seed vị trí ban đầu kèm timeout 4s để không treo WebView/Chrome khi GPS chậm
      const initial = await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
      ]).catch(() => null)
      if (cancelled) return
      if (initial) {
        gpsFailed = false
        last.current = { latitude: initial.coords.latitude, longitude: initial.coords.longitude }
        if (client.connected) setHubTripState('live')
        pushTick()
      }

      const sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: SEND_MS, distanceInterval: 10 },
        (pos) => {
          gpsFailed = false
          last.current = { latitude: pos.coords.latitude, longitude: pos.coords.longitude }
        },
      ).catch(() => {
        gpsFailed = true
        const { fakeScope } = useBroadcastState.getState()
        if (!last.current && fakeScope?.kind !== 'trip') send({ gpsOff: true })
        return null
      })
      if (cancelled) {
        sub?.remove()
        return
      }
      watch = sub
    })()

    return () => {
      cancelled = true
      setHubTripState('off')
      watch?.remove()
      if (timer) clearInterval(timer)
      const st = useBroadcastState.getState()
      if (st.fakeScope?.kind === 'trip' && st.fakeScope.id === tripId) {
        st.clearFakeGps()
      }
      void client.deactivate()
    }
  }, [tripId, token, serverRevision, setHubTripState])
}
