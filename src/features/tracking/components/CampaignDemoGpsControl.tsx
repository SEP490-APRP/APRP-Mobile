import { Client } from '@stomp/stompjs'
import { FastForward, MapPin, Pause, Play, Square, Zap } from 'lucide-react-native'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { AppText, Button } from '@/components/ui'
import { useBroadcastState, type FakeGpsScope } from '@/features/shipper/hooks/useBroadcastLocation'
import { fetchOsrmRoute, haversineMeters } from '@/features/tracking/utils/routeResample'
import { bearing, stompBrokerUrl, type LatLng } from '@/features/tracking/utils/trackingRules'
import { useAuthStore, useServerConfigStore } from '@/stores'
import { colors } from '@/theme/colors'
import { ENV } from '@/utils/env'
import type { CampaignStopPoint } from './campaignMapHtml'

import { cn } from '@/utils/helpers'

function nearbyPoint(lat: number, lng: number, offsetKm = 0.6): LatLng {
  const offset = offsetKm / 111
  return { lat: lat + offset, lng: lng + offset }
}

export interface CampaignPreOrderTarget {
  id: number
  pickedUp: boolean
}

/**
 * Bộ điều khiển Fake GPS đa chặng cho luồng Chiến dịch:
 * - Chọn bất kỳ chặng nào (Điểm tập kết, Hub 1..N, Khách 1..N)
 * - Chạy theo đường OSRM thật (1x / 2x / 5x)
 * - Bấm nhanh "Tới ngay điểm này" để nhảy tới bán kính ~12m quanh điểm đang chọn
 */
export function CampaignDemoGpsControl({
  stops,
  activeIndex,
  currentPos,
  tripId,
  preOrderIds,
  preOrderTargets,
  isStopLocked,
  isFakeGpsLocked,
  onSelectStop,
  onPositionChange,
  onStop,
  onRouteReady,
}: {
  stops: CampaignStopPoint[]
  activeIndex: number
  currentPos?: LatLng | null
  tripId?: number
  preOrderIds?: number[]
  preOrderTargets?: CampaignPreOrderTarget[]
  isStopLocked?: (stop: CampaignStopPoint, index: number) => boolean
  isFakeGpsLocked?: (stop: CampaignStopPoint, index: number) => boolean
  onSelectStop?: (index: number) => void
  onPositionChange: (pos: LatLng, heading: number) => void
  onStop?: () => void
  onRouteReady?: (points: LatLng[] | null) => void
}) {
  const fakeGpsActive = useBroadcastState((s) => s.fakeGpsActive)
  const fakeScope = useBroadcastState((s) => s.fakeScope)
  const setFakePosition = useBroadcastState((s) => s.setFakePosition)
  const clearFakeGps = useBroadcastState((s) => s.clearFakeGps)
  const token = useAuthStore((s) => s.token)
  const serverRevision = useServerConfigStore((s) => s.revision)
  const stompRef = useRef<Client | null>(null)
  const stompAuthRef = useRef<string>('')
  const stompPendingRef = useRef<Promise<Client | null> | null>(null)

  const [expanded, setExpanded] = useState(false)
  const [loadingRoute, setLoadingRoute] = useState(false)
  const [running, setRunning] = useState(false)
  const [speedMs, setSpeedMs] = useState(1000)
  const [currentStep, setCurrentStep] = useState(0)
  const [totalSteps, setTotalSteps] = useState(0)
  const [statusText, setStatusText] = useState('Chưa kích hoạt')

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const routeRef = useRef<LatLng[]>([])
  const stepIdxRef = useRef(0)
  const lastStopIdRef = useRef<string | null>(null)
  const mountedRef = useRef(true)
  const routeReqIdRef = useRef(0)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])
  const onPositionChangeRef = useRef(onPositionChange)
  onPositionChangeRef.current = onPositionChange

  const normalizedTargets: CampaignPreOrderTarget[] =
    preOrderTargets ?? (preOrderIds ?? []).map((id) => ({ id, pickedUp: true }))
  const preOrderTargetsRef = useRef<CampaignPreOrderTarget[]>(normalizedTargets)
  preOrderTargetsRef.current = normalizedTargets
  const targetStop = stops[activeIndex] ?? stops[0] ?? null
  const targetStopRef = useRef(targetStop)
  targetStopRef.current = targetStop

  useEffect(() => {
    if (targetStop && targetStop.id !== lastStopIdRef.current) {
      lastStopIdRef.current = targetStop.id
      routeReqIdRef.current += 1
      if (timerRef.current) clearInterval(timerRef.current)
      setRunning(false)
      stepIdxRef.current = 0
      setCurrentStep(0)
      setTotalSteps(0)
      routeRef.current = []
      onRouteReady?.(null)
      setStatusText(`Mục tiêu: ${targetStop.label}`)
    }
  }, [targetStop, onRouteReady])

  const hasStompTarget = Boolean(tripId || normalizedTargets.length > 0)

  const ensureStomp = useCallback((): Promise<Client | null> => {
    if (!hasStompTarget) return Promise.resolve(null)
    const authKey = `${token ?? ''}|${serverRevision}`
    if (stompRef.current?.connected && stompAuthRef.current === authKey) {
      return Promise.resolve(stompRef.current)
    }
    if (stompPendingRef.current && stompAuthRef.current === authKey) {
      return stompPendingRef.current
    }
    if (stompRef.current) {
      void stompRef.current.deactivate()
      stompRef.current = null
    }
    stompAuthRef.current = authKey
    const p = new Promise<Client | null>((resolve) => {
      const timeout = setTimeout(() => {
        stompPendingRef.current = null
        resolve(null)
      }, 6000)
      const client = new Client({
        brokerURL: stompBrokerUrl(ENV.API_URL),
        connectHeaders: token ? { Authorization: `Bearer ${token}` } : {},
        reconnectDelay: 0,
        forceBinaryWSFrames: true,
        appendMissingNULLonIncoming: true,
        onConnect: () => {
          clearTimeout(timeout)
          stompPendingRef.current = null
          resolve(client)
        },
        onStompError: () => {
          clearTimeout(timeout)
          stompPendingRef.current = null
          resolve(null)
        },
        onWebSocketError: () => {
          clearTimeout(timeout)
          stompPendingRef.current = null
          resolve(null)
        },
      })
      stompRef.current = client
      client.activate()
    })
    stompPendingRef.current = p
    return p
  }, [hasStompTarget, token, serverRevision])

  useEffect(() => {
    if (hasStompTarget && expanded) {
      void ensureStomp()
    }
  }, [hasStompTarget, expanded, ensureStomp])

  useEffect(() => {
    return () => {
      routeReqIdRef.current += 1
      if (timerRef.current) clearInterval(timerRef.current)
      void stompRef.current?.deactivate()
      stompRef.current = null
      stompPendingRef.current = null
      // Giữ lại fakeCoords khi quay về thẻ đơn/chuyến nếu vẫn còn đơn hoặc chuyến active
      if (!tripId && preOrderTargetsRef.current.length === 0) {
        clearFakeGps()
      }
    }
  }, [tripId, clearFakeGps])

  const emitPoint = (pt: LatLng, nextPt?: LatLng) => {
    const scope: FakeGpsScope = tripId ? { kind: 'trip', id: tripId } : { kind: 'campaign-orders' }
    setFakePosition(scope, { latitude: pt.lat, longitude: pt.lng })
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {}
    const publishWithClient = (client: Client) => {
      if (tripId) {
        client.publish({
          destination: '/app/shipper/hub-trip/location',
          headers,
          body: JSON.stringify({ tripId, latitude: pt.lat, longitude: pt.lng, isFake: true, gpsOff: false }),
        })
      } else if (preOrderTargetsRef.current.length > 0) {
        const stop = targetStopRef.current
        const nearHub = stop && stop.kind === 'HUB' && haversineMeters(pt, stop) <= 60
        for (const target of preOrderTargetsRef.current) {
          const phase = target.pickedUp ? 'TO_BUYER' : nearHub ? 'AT_SHOP' : 'TO_SHOP'
          client.publish({
            destination: '/app/shipper/pre-order/location',
            headers,
            body: JSON.stringify({
              orderId: target.id,
              preOrderId: target.id,
              latitude: pt.lat,
              longitude: pt.lng,
              deliveryPhase: phase,
              isFake: true,
              gpsOff: false,
            }),
          })
        }
      }
    }
    if (tripId || preOrderTargetsRef.current.length > 0) {
      if (stompRef.current?.connected && stompAuthRef.current === `${token ?? ''}|${serverRevision}`) {
        publishWithClient(stompRef.current)
      } else {
        void ensureStomp().then((c) => {
          if (c?.connected) publishWithClient(c)
        })
      }
    }
    const h = nextPt ? bearing(pt, nextPt) : 0
    onPositionChangeRef.current(pt, h)
  }

  const startTimer = (pts: LatLng[], startIdx: number, intervalMs: number) => {
    if (timerRef.current) clearInterval(timerRef.current)
    stepIdxRef.current = startIdx
    setRunning(true)

    timerRef.current = setInterval(() => {
      const idx = stepIdxRef.current
      if (idx >= pts.length) {
        if (timerRef.current) clearInterval(timerRef.current)
        setRunning(false)
        setStatusText(`🏁 Đã tới gần ${targetStopRef.current?.label ?? 'điểm đích'}`)
        return
      }
      const pt = pts[idx]
      const nextPt = pts[idx + 1]
      emitPoint(pt, nextPt)
      stepIdxRef.current = idx + 1
      setCurrentStep(idx + 1)
    }, intervalMs)
  }

  const targetHardLocked = Boolean(targetStop && isStopLocked?.(targetStop, activeIndex))
  const targetGpsLocked = Boolean(targetStop && isFakeGpsLocked?.(targetStop, activeIndex))
  const targetLocked = targetHardLocked || targetGpsLocked

  const handleToggleRun = async () => {
    if (!targetStop || targetLocked) {
      if (targetLocked) {
        setStatusText(
          targetGpsLocked
            ? 'Cần kiểm thùng & lấy hàng tại Hub trước khi di chuyển tới khách này'
            : 'Chặng này đang bị khoá — hoàn tất chặng trước đó trước',
        )
      }
      return
    }
    if (running) {
      if (timerRef.current) clearInterval(timerRef.current)
      setRunning(false)
      setStatusText(`Tạm dừng (${currentStep}/${totalSteps})`)
      return
    }

    if (routeRef.current.length > 0 && stepIdxRef.current < routeRef.current.length) {
      setStatusText(`Đang chạy tới ${targetStop.label}...`)
      startTimer(routeRef.current, stepIdxRef.current, speedMs)
      return
    }

    const reqId = ++routeReqIdRef.current
    setLoadingRoute(true)
    setStatusText('Đang tính lộ trình OSRM...')
    try {
      const dest: LatLng = { lat: targetStop.lat, lng: targetStop.lng }
      const distToDest = currentPos ? haversineMeters(currentPos, dest) : Number.POSITIVE_INFINITY
      const origin: LatLng = currentPos && distToDest <= 50_000 ? currentPos : nearbyPoint(dest.lat, dest.lng, 0.9)
      if (haversineMeters(origin, dest) <= 60) {
        const nearPt: LatLng = { lat: dest.lat + 0.00008, lng: dest.lng + 0.00008 }
        emitPoint(nearPt, dest)
        setStatusText(`🏁 Đã ở ngay ${targetStop.label} (~12m)`)
        return
      }
      const pts = await fetchOsrmRoute(origin, dest, 35)
      if (!mountedRef.current || routeReqIdRef.current !== reqId) return
      if (pts.length === 0) {
        setStatusText('Không tìm được tuyến đường')
        return
      }
      routeRef.current = pts
      stepIdxRef.current = 0
      setTotalSteps(pts.length)
      setCurrentStep(0)
      onRouteReady?.(pts)
      emitPoint(pts[0], pts[1])
      setStatusText(`Đang chạy tới ${targetStop.label}...`)
      startTimer(pts, 1, speedMs)
    } catch {
      if (mountedRef.current && routeReqIdRef.current === reqId) {
        setStatusText('Lỗi tính lộ trình')
      }
    } finally {
      if (mountedRef.current && routeReqIdRef.current === reqId) {
        setLoadingRoute(false)
      }
    }
  }

  const handleStop = () => {
    routeReqIdRef.current += 1
    if (timerRef.current) clearInterval(timerRef.current)
    setRunning(false)
    stepIdxRef.current = 0
    setCurrentStep(0)
    setTotalSteps(0)
    routeRef.current = []
    onRouteReady?.(null)
    onStop?.()
    clearFakeGps()
    setStatusText('Đã dừng Fake GPS')
  }

  const handleJumpNearStop = () => {
    if (!targetStop || targetLocked) {
      if (targetLocked) {
        setStatusText(
          targetGpsLocked
            ? 'Cần kiểm thùng & lấy hàng tại Hub trước khi nhảy tới khách này'
            : 'Chặng này đang bị khoá — hoàn tất chặng trước đó trước',
        )
      }
      return
    }
    routeReqIdRef.current += 1
    setLoadingRoute(false)
    if (timerRef.current) clearInterval(timerRef.current)
    setRunning(false)
    stepIdxRef.current = 0
    setCurrentStep(0)
    setTotalSteps(0)
    routeRef.current = []
    onRouteReady?.(null)
    const pt: LatLng = { lat: targetStop.lat + 0.00008, lng: targetStop.lng + 0.00008 }
    emitPoint(pt, { lat: targetStop.lat, lng: targetStop.lng })
    setStatusText(`⚡ Đã tới ngay ${targetStop.label} (~12m)`)
  }

  const handleChangeSpeed = (ms: number) => {
    setSpeedMs(ms)
    if (running && routeRef.current.length > 0) {
      startTimer(routeRef.current, stepIdxRef.current, ms)
    }
  }

  if (!expanded) {
    return (
      <Pressable
        onPress={() => setExpanded(true)}
        className="flex-row items-center justify-between rounded-2xl border border-amber-200 bg-amber-50/90 px-3 py-2"
      >
        <View className="flex-row items-center gap-2">
          <Zap size={15} color="#d97706" />
          <AppText weight="bold" className="text-xs text-amber-800">
            Demo Fake GPS đa chặng
          </AppText>
        </View>
        <View className="flex-row items-center gap-1.5">
          {running && <View className="h-2 w-2 rounded-full bg-emerald-500" />}
          <AppText className="text-[11px] font-semibold text-amber-700">Mở bảng chỉnh</AppText>
        </View>
      </Pressable>
    )
  }

  return (
    <View className="gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/90 p-3">
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
          <Zap size={15} color="#d97706" />
          <AppText weight="extrabold" numberOfLines={1} className="flex-1 text-xs text-amber-900">
            Fake GPS Chiến dịch (Demo)
          </AppText>
        </View>
        <View className="shrink-0 flex-row items-center gap-2">
          <Pressable onPress={() => setExpanded(false)} hitSlop={8}>
            <AppText className="text-xs font-bold text-amber-700">Thu gọn</AppText>
          </Pressable>
        </View>
      </View>

      {stops.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-1.5">
          {stops.map((s, idx) => {
            const on = idx === activeIndex
            const locked = Boolean(isStopLocked?.(s, idx))
            const gpsLocked = Boolean(isFakeGpsLocked?.(s, idx))
            const chipDisabled = locked || gpsLocked
            return (
              <Pressable
                key={s.id}
                disabled={chipDisabled}
                onPress={() => !chipDisabled && onSelectStop?.(idx)}
                className={cn(
                  'rounded-full border px-2.5 py-1',
                  chipDisabled
                    ? 'border-line bg-slate-100 opacity-45'
                    : on
                      ? 'border-amber-600 bg-amber-600'
                      : s.done
                        ? 'border-line bg-slate-100'
                        : 'border-amber-200 bg-white',
                )}
              >
                <AppText
                  weight="bold"
                  className={cn('text-[11px]', chipDisabled || s.done ? 'text-ink-subtle' : on ? 'text-white' : 'text-amber-900')}
                >
                  {chipDisabled ? '🔒 ' : ''}
                  {s.kind === 'SITE' ? 'K' : s.seq === 0 && s.kind === 'HUB' ? 'H' : s.seq}. {s.label}
                </AppText>
              </Pressable>
            )
          })}
        </ScrollView>
      )}

      <View className="flex-row items-center justify-between gap-2">
        <AppText numberOfLines={1} className="flex-1 text-[11px] font-medium text-amber-800">
          {statusText}
        </AppText>
        {totalSteps > 0 && (
          <AppText className="text-[11px] font-bold text-amber-900">
            {currentStep}/{totalSteps}
          </AppText>
        )}
      </View>

      <View className="flex-row items-center gap-2">
        <View className="flex-1">
          <Button
            title={loadingRoute ? 'Đang tạo...' : running ? 'Tạm dừng' : targetLocked ? 'Chặng đang khoá' : 'Chạy tới điểm'}
            icon={running ? Pause : Play}
            disabled={targetLocked}
            onPress={() => void handleToggleRun()}
            loading={loadingRoute}
            lines={1}
            textClassName="text-sm"
          />
        </View>
        {(running ||
          currentStep > 0 ||
          (fakeGpsActive &&
            (tripId ? fakeScope?.kind === 'trip' && fakeScope.id === tripId : fakeScope?.kind === 'campaign-orders'))) && (
          <Pressable
            onPress={handleStop}
            accessibilityLabel="Tắt Demo Fake GPS"
            className="h-11 w-11 items-center justify-center rounded-2xl border border-rose-200 bg-rose-50"
          >
            <Square size={16} color={colors.sale} />
          </Pressable>
        )}
      </View>

      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <Pressable
          onPress={handleJumpNearStop}
          disabled={!targetStop || targetLocked}
          className={cn(
            'min-w-[160px] flex-1 flex-row items-center justify-center gap-1 rounded-xl border border-amber-300 bg-white px-2.5 py-2 active:bg-amber-100',
            (!targetStop || targetLocked) && 'opacity-45',
          )}
        >
          <MapPin size={13} color="#d97706" />
          <AppText weight="bold" numberOfLines={1} className="flex-1 text-center text-xs text-amber-900">
            ⚡ Tới ngay {targetStop ? targetStop.label : 'điểm này'}
          </AppText>
        </Pressable>

        <View className="shrink-0 flex-row items-center gap-1">
          <FastForward size={13} color="#92400e" />
          {[
            { label: '1x', ms: 1000 },
            { label: '2x', ms: 600 },
            { label: '5x', ms: 350 },
          ].map((sp) => (
            <Pressable
              key={sp.label}
              onPress={() => handleChangeSpeed(sp.ms)}
              className={cn(
                'rounded-lg px-2 py-1',
                speedMs === sp.ms ? 'bg-amber-600' : 'border border-amber-200 bg-white',
              )}
            >
              <AppText className={cn('text-[11px] font-bold', speedMs === sp.ms ? 'text-white' : 'text-amber-900')}>
                {sp.label}
              </AppText>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  )
}
