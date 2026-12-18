import { Client } from '@stomp/stompjs'
import * as Location from 'expo-location'
import { useEffect, useMemo, useRef } from 'react'
import { useBroadcastState } from '@/features/shipper/hooks/useBroadcastLocation'
import { stompBrokerUrl } from '@/features/tracking/utils/trackingRules'
import type { PreOrderResponse } from '@/services'
import { useAuthStore, useServerConfigStore } from '@/stores'
import { ENV } from '@/utils/env'

const SEND_MS = 4000

function timedCurrentPosition(timeoutMs = 4000): Promise<Location.LocationObject | null> {
  return Promise.race([
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
  ]).catch(() => null)
}

/**
 * Khi shipper đang giữ hoặc giao đơn chiến dịch từ Hub (READY / SHIPPING),
 * tự động phát GPS thật lên /app/shipper/pre-order/location (giữ heartbeat Fake GPS nếu đang bật),
 * đồng thời dọn sạch fakeScope khi không còn đơn chiến dịch active.
 */
export function useBroadcastPreOrderLocation(orders: PreOrderResponse[]) {
  const token = useAuthStore((s) => s.token)
  const serverRevision = useServerConfigStore((s) => s.revision)
  const setPreOrderState = useBroadcastState((s) => s.setPreOrderState)
  const last = useRef<{ latitude: number; longitude: number } | null>(null)
  const clientRef = useRef<Client | null>(null)

  const activeTargets = useMemo(
    () =>
      orders
        .filter(
          (o) =>
            o.status === 'READY' ||
            o.status === 'SHIPPING' ||
            (o.status === 'FAILED' && Boolean(o.returnToHubRequired) && !o.returnedToHubAt && !o.returnHandedOverAt),
        )
        .map((o) => ({
          id: o.preOrderId,
          phase:
            o.status === 'FAILED'
              ? 'RETURN_TO_HUB'
              : o.status === 'SHIPPING' || Boolean(o.pickedUpAt)
                ? 'TO_BUYER'
                : 'TO_SHOP',
        })),
    [orders],
  )

  const hasActiveTargets = activeTargets.length > 0
  const targetsKey = useMemo(
    () => activeTargets.map((t) => `${t.id}:${t.phase}`).join('|'),
    [activeTargets],
  )
  const targetsRef = useRef(activeTargets)
  targetsRef.current = activeTargets

  const tokenRef = useRef(token)
  tokenRef.current = token

  useEffect(() => {
    if (!hasActiveTargets) {
      setPreOrderState('off')
      const st = useBroadcastState.getState()
      if (st.fakeScope?.kind === 'campaign-orders') {
        st.clearFakeGps()
      }
      return
    }

    let cancelled = false
    let watch: Location.LocationSubscription | null = null
    let timer: ReturnType<typeof setInterval> | null = null
    let gpsFailed = false
    setPreOrderState('connecting')

    const client = new Client({
      brokerURL: stompBrokerUrl(ENV.API_URL),
      connectHeaders: token ? { Authorization: `Bearer ${token}` } : {},
      reconnectDelay: 3000,
      forceBinaryWSFrames: true,
      appendMissingNULLonIncoming: true,
      onWebSocketClose: () =>
        !cancelled && useBroadcastState.getState().preOrderState === 'live' && setPreOrderState('connecting'),
      onStompError: () => !cancelled && setPreOrderState('error'),
    })
    clientRef.current = client

    const sendAll = (body: Record<string, unknown>) => {
      if (!client.connected) return
      const curToken = tokenRef.current
      const headers: Record<string, string> = curToken ? { Authorization: `Bearer ${curToken}` } : {}
      for (const target of targetsRef.current) {
        client.publish({
          destination: '/app/shipper/pre-order/location',
          headers,
          body: JSON.stringify({
            orderId: target.id,
            preOrderId: target.id,
            deliveryPhase: target.phase,
            ...body,
          }),
        })
      }
    }

    const pushTick = () => {
      const { fakeScope, fakeCoords } = useBroadcastState.getState()
      if (fakeScope?.kind === 'campaign-orders' && fakeCoords) {
        sendAll({ ...fakeCoords, isFake: true, gpsOff: false })
        return
      }
      if (last.current) {
        sendAll({ ...last.current, gpsOff: false })
      } else if (gpsFailed) {
        sendAll({ gpsOff: true })
      }
    }

    client.onConnect = () => {
      if (cancelled) return
      const { fakeScope, fakeCoords } = useBroadcastState.getState()
      const hasFake = fakeScope?.kind === 'campaign-orders' && Boolean(fakeCoords)
      setPreOrderState(gpsFailed && !last.current && !hasFake ? 'no-permission' : 'live')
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
        const hasFake = fakeScope?.kind === 'campaign-orders' && Boolean(fakeCoords)
        if (!hasFake) setPreOrderState('no-permission')
        pushTick()
        return
      }

      const cached = await Location.getLastKnownPositionAsync().catch(() => null)
      if (cancelled) return
      if (cached && !last.current) {
        last.current = { latitude: cached.coords.latitude, longitude: cached.coords.longitude }
        pushTick()
      }

      const initial = await timedCurrentPosition(4000)
      if (cancelled) return
      if (initial) {
        gpsFailed = false
        last.current = { latitude: initial.coords.latitude, longitude: initial.coords.longitude }
        if (client.connected) setPreOrderState('live')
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
        if (!last.current && fakeScope?.kind !== 'campaign-orders') sendAll({ gpsOff: true })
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
      clientRef.current = null
      setPreOrderState('off')
      watch?.remove()
      if (timer) clearInterval(timer)
      void client.deactivate()
    }
  }, [hasActiveTargets, token, serverRevision, setPreOrderState])

  // Khi trạng thái từng đơn đổi (READY -> SHIPPING hoặc bớt đơn), đẩy ngay pha mới mà không ngắt STOMP
  useEffect(() => {
    const client = clientRef.current
    if (!hasActiveTargets || !client?.connected) return
    const { fakeScope, fakeCoords } = useBroadcastState.getState()
    const payload =
      fakeScope?.kind === 'campaign-orders' && fakeCoords
        ? { ...fakeCoords, isFake: true, gpsOff: false }
        : last.current
          ? { ...last.current, gpsOff: false }
          : null
    if (!payload) return
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {}
    for (const target of targetsRef.current) {
      client.publish({
        destination: '/app/shipper/pre-order/location',
        headers,
        body: JSON.stringify({
          orderId: target.id,
          preOrderId: target.id,
          deliveryPhase: target.phase,
          ...payload,
        }),
      })
    }
  }, [targetsKey, hasActiveTargets, token])
}
