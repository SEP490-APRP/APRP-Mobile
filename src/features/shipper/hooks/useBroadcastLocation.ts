import { Client } from '@stomp/stompjs'
import * as Location from 'expo-location'
import { useEffect, useRef } from 'react'
import { create } from 'zustand'
import { stompBrokerUrl } from '@/features/tracking/utils/trackingRules'
import { useAuthStore, useServerConfigStore } from '@/stores'
import { ENV } from '@/utils/env'

export type BroadcastState = 'off' | 'connecting' | 'live' | 'no-permission' | 'error'
export type FakeGpsScope =
  | { kind: 'order' }
  | { kind: 'trip'; id: number }
  | { kind: 'campaign-orders' }
  | null

/** Trạng thái chia sẻ vị trí, để tab Đang giao hiện ra mà không phải mở thêm kết nối. */
export const useBroadcastState = create<{
  state: BroadcastState
  hubTripState: BroadcastState
  preOrderState: BroadcastState
  fakeScope: FakeGpsScope
  fakeGpsActive: boolean
  fakeTripId: number | null
  fakeCoords: { latitude: number; longitude: number } | null
  set: (s: BroadcastState) => void
  setHubTripState: (s: BroadcastState) => void
  setPreOrderState: (s: BroadcastState) => void
  setFakeGpsActive: (active: boolean, tripId?: number | null) => void
  setFakeCoords: (coords: { latitude: number; longitude: number } | null) => void
  setFakePosition: (scope: FakeGpsScope, coords: { latitude: number; longitude: number } | null) => void
  clearFakeGps: () => void
}>((set) => ({
  state: 'off',
  hubTripState: 'off',
  preOrderState: 'off',
  fakeScope: null,
  fakeGpsActive: false,
  fakeTripId: null,
  fakeCoords: null,
  set: (state) => set({ state }),
  setHubTripState: (hubTripState) => set({ hubTripState }),
  setPreOrderState: (preOrderState) => set({ preOrderState }),
  setFakeGpsActive: (fakeGpsActive, tripId) =>
    set(() => {
      if (!fakeGpsActive) {
        return { fakeScope: null, fakeGpsActive: false, fakeTripId: null, fakeCoords: null }
      }
      if (typeof tripId === 'number') {
        return { fakeScope: { kind: 'trip', id: tripId }, fakeGpsActive: true, fakeTripId: tripId }
      }
      if (tripId === null) {
        return { fakeScope: { kind: 'campaign-orders' }, fakeGpsActive: true, fakeTripId: null }
      }
      return { fakeScope: { kind: 'order' }, fakeGpsActive: true, fakeTripId: null }
    }),
  setFakeCoords: (fakeCoords) => set({ fakeCoords }),
  setFakePosition: (fakeScope, fakeCoords) =>
    set(() => {
      if (!fakeScope) {
        return { fakeScope: null, fakeGpsActive: false, fakeTripId: null, fakeCoords: null }
      }
      return {
        fakeScope,
        fakeGpsActive: true,
        fakeTripId: fakeScope.kind === 'trip' ? fakeScope.id : null,
        fakeCoords,
      }
    }),
  clearFakeGps: () => set({ fakeScope: null, fakeGpsActive: false, fakeTripId: null, fakeCoords: null }),
}))

/** Gửi vị trí theo nhịp này, đủ mượt cho bản đồ mà không tốn pin. */
const SEND_MS = 4000

/**
 * Khi đang cầm đơn, gửi GPS lên /app/shipper/location để nhà vườn và người mua thấy xe trên bản đồ
 * (thay cho watchPosition + SockJS của bản web). Chỉ chạy khi app đang mở.
 */
export function useBroadcastLocation(orderId: number | undefined, orderStatus?: string) {
  // Gửi kèm chặng để bản đồ của nhà vườn và người mua hiện đúng (backend lưu lại phase này).
  const phase =
    orderStatus === 'PICKED_UP'
      ? 'TO_BUYER'
      : orderStatus === 'RETURNING_TO_SHOP'
        ? 'RETURN_TO_SHOP'
        : 'TO_SHOP'
  const phaseRef = useRef(phase)
  phaseRef.current = phase
  const token = useAuthStore((s) => s.token)
  const serverRevision = useServerConfigStore((s) => s.revision)
  const state = useBroadcastState((s) => s.state)
  const set = useBroadcastState((s) => s.set)
  const last = useRef<{ latitude: number; longitude: number } | null>(null)

  useEffect(() => {
    if (!orderId) {
      set('off')
      return
    }
    let cancelled = false
    let watch: Location.LocationSubscription | null = null
    let timer: ReturnType<typeof setInterval> | null = null
    set('connecting')

    const client = new Client({
      brokerURL: stompBrokerUrl(ENV.API_URL),
      connectHeaders: token ? { Authorization: `Bearer ${token}` } : {},
      reconnectDelay: 3000,
      forceBinaryWSFrames: true,
      appendMissingNULLonIncoming: true,
      onConnect: () =>
        !cancelled && set(useBroadcastState.getState().state === 'no-permission' ? 'no-permission' : 'live'),
      onWebSocketClose: () => !cancelled && useBroadcastState.getState().state === 'live' && set('connecting'),
      onStompError: () => !cancelled && set('error'),
    })

    const send = (body: Record<string, unknown>) => {
      if (!client.connected) return
      client.publish({
        destination: '/app/shipper/location',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: JSON.stringify({ orderId, ...body }),
      })
    }

    ;(async () => {
      const perm = await Location.requestForegroundPermissionsAsync().catch(() => null)
      if (cancelled) return
      if (perm?.status !== 'granted') {
        set('no-permission')
        client.onConnect = () => send({ gpsOff: true })
        client.activate()
        return
      }
      const seedPos =
        (await Location.getLastKnownPositionAsync().catch(() => null)) ??
        (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null))
      if (!cancelled && seedPos) {
        last.current = { latitude: seedPos.coords.latitude, longitude: seedPos.coords.longitude }
      }
      client.onConnect = () => {
        if (cancelled) return
        set(useBroadcastState.getState().state === 'no-permission' ? 'no-permission' : 'live')
        if (last.current && useBroadcastState.getState().fakeScope?.kind !== 'order') {
          send({ ...last.current, deliveryPhase: phaseRef.current })
        }
      }
      client.activate()
      watch = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: SEND_MS, distanceInterval: 10 },
        (pos) => {
          last.current = { latitude: pos.coords.latitude, longitude: pos.coords.longitude }
        },
      ).catch(() => null)
      if (cancelled) {
        watch?.remove()
        return
      }
      timer = setInterval(() => {
        const { fakeScope } = useBroadcastState.getState()
        if (fakeScope?.kind === 'order') return
        if (last.current) send({ ...last.current, deliveryPhase: phaseRef.current })
      }, SEND_MS)
    })()

    return () => {
      cancelled = true
      set('off')
      const st = useBroadcastState.getState()
      if (st.fakeScope?.kind === 'order') {
        st.clearFakeGps()
      }
      watch?.remove()
      if (timer) clearInterval(timer)
      void client.deactivate()
    }
  }, [orderId, token, serverRevision, set])

  return { state, position: last.current }
}
