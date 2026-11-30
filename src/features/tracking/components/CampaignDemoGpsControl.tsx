import { FastForward, MapPin, Pause, Play, Square, Zap } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { AppText, Button } from '@/components/ui'
import { useBroadcastState } from '@/features/shipper/hooks/useBroadcastLocation'
import { fetchOsrmRoute } from '@/features/tracking/utils/routeResample'
import { bearing, type LatLng } from '@/features/tracking/utils/trackingRules'
import { colors } from '@/theme/colors'
import { cn } from '@/utils/helpers'
import type { CampaignStopPoint } from './campaignMapHtml'

function nearbyPoint(lat: number, lng: number, offsetKm = 0.6): LatLng {
  const offset = offsetKm / 111
  return { lat: lat + offset, lng: lng + offset }
}

/**
 * Bộ điều khiển Fake GPS đa chặng cho luồng Chiến dịch:
 * - Chọn bất kỳ chặng nào (Điểm tập kết, Hub 1..N, Khách 1..N)
 * - Chạy theo đường OSRM thật (1x / 2x / 5x)
 * - Bấm nhanh "Tới ngay điểm này" để nhảy tới bán kính ~15m quanh điểm đang chọn
 */
export function CampaignDemoGpsControl({
  stops,
  activeIndex,
  currentPos,
  onSelectStop,
  onPositionChange,
  onRouteReady,
}: {
  stops: CampaignStopPoint[]
  activeIndex: number
  currentPos?: LatLng | null
  onSelectStop?: (index: number) => void
  onPositionChange: (pos: LatLng, heading: number) => void
  onRouteReady?: (points: LatLng[] | null) => void
}) {
  const setFakeGpsActive = useBroadcastState((s) => s.setFakeGpsActive)
  const setFakeCoords = useBroadcastState((s) => s.setFakeCoords)

  const [expanded, setExpanded] = useState(false)
  const [loadingRoute, setLoadingRoute] = useState(false)
  const [running, setRunning] = useState(false)
  const [speedMs, setSpeedMs] = useState(800)
  const [autoNext, setAutoNext] = useState(true)
  const [currentStep, setCurrentStep] = useState(0)
  const [totalSteps, setTotalSteps] = useState(0)
  const [statusText, setStatusText] = useState('Chưa kích hoạt')

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const autoNextTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const routeRef = useRef<LatLng[]>([])
  const stepIdxRef = useRef(0)
  const lastStopIdRef = useRef<string | null>(null)
  const autoNextRef = useRef(autoNext)
  autoNextRef.current = autoNext
  const activeIndexRef = useRef(activeIndex)
  activeIndexRef.current = activeIndex
  const stopsLenRef = useRef(stops.length)
  stopsLenRef.current = stops.length

  const targetStop = stops[activeIndex] ?? stops[0] ?? null

  const scheduleAutoAdvance = () => {
    if (autoNextTimerRef.current) clearTimeout(autoNextTimerRef.current)
    if (!autoNextRef.current) return
    const cur = activeIndexRef.current
    if (cur < stopsLenRef.current - 1) {
      autoNextTimerRef.current = setTimeout(() => {
        onSelectStop?.(cur + 1)
      }, 900)
    }
  }

  useEffect(() => {
    if (targetStop && targetStop.id !== lastStopIdRef.current) {
      lastStopIdRef.current = targetStop.id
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

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
      if (autoNextTimerRef.current) clearTimeout(autoNextTimerRef.current)
      setFakeGpsActive(false)
      setFakeCoords(null)
    }
  }, [setFakeGpsActive, setFakeCoords])

  const emitPoint = (pt: LatLng, nextPt?: LatLng) => {
    setFakeGpsActive(true)
    setFakeCoords({ latitude: pt.lat, longitude: pt.lng })
    const h = nextPt ? bearing(pt, nextPt) : 0
    onPositionChange(pt, h)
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
        setStatusText(`🏁 Đã tới gần ${targetStop?.label ?? 'điểm đích'}`)
        scheduleAutoAdvance()
        return
      }
      const pt = pts[idx]
      const nextPt = pts[idx + 1]
      emitPoint(pt, nextPt)
      stepIdxRef.current = idx + 1
      setCurrentStep(idx + 1)
    }, intervalMs)
  }

  const handleToggleRun = async () => {
    if (!targetStop) return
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

    setLoadingRoute(true)
    setStatusText('Đang tính lộ trình OSRM...')
    try {
      const dest: LatLng = { lat: targetStop.lat, lng: targetStop.lng }
      const origin: LatLng = currentPos ?? nearbyPoint(dest.lat, dest.lng, 0.9)
      const pts = await fetchOsrmRoute(origin, dest, 35)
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
      setStatusText('Lỗi tính lộ trình')
    } finally {
      setLoadingRoute(false)
    }
  }

  const handleStop = () => {
    if (timerRef.current) clearInterval(timerRef.current)
    setRunning(false)
    stepIdxRef.current = 0
    setCurrentStep(0)
    setTotalSteps(0)
    routeRef.current = []
    onRouteReady?.(null)
    setFakeGpsActive(false)
    setFakeCoords(null)
    setStatusText('Đã dừng Fake GPS')
  }

  const handleJumpNearStop = () => {
    if (!targetStop) return
    if (timerRef.current) clearInterval(timerRef.current)
    setRunning(false)
    const pt: LatLng = { lat: targetStop.lat + 0.00012, lng: targetStop.lng + 0.00012 }
    emitPoint(pt, { lat: targetStop.lat, lng: targetStop.lng })
    setStatusText(`⚡ Đã tới ngay ${targetStop.label} (~15m)`)
    scheduleAutoAdvance()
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
          <Pressable
            onPress={() => setAutoNext((x) => !x)}
            className={cn(
              'rounded-full px-2 py-0.5',
              autoNext ? 'bg-emerald-600' : 'border border-amber-300 bg-white',
            )}
          >
            <AppText className={cn('text-[10px] font-bold', autoNext ? 'text-white' : 'text-amber-800')}>
              {autoNext ? 'Tự chuyển: Bật' : 'Tự chuyển: Tắt'}
            </AppText>
          </Pressable>
          <Pressable onPress={() => setExpanded(false)} hitSlop={8}>
            <AppText className="text-xs font-bold text-amber-700">Thu gọn</AppText>
          </Pressable>
        </View>
      </View>

      {stops.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-1.5">
          {stops.map((s, idx) => {
            const on = idx === activeIndex
            return (
              <Pressable
                key={s.id}
                onPress={() => onSelectStop?.(idx)}
                className={cn(
                  'rounded-full border px-2.5 py-1',
                  on ? 'border-amber-600 bg-amber-600' : s.done ? 'border-line bg-slate-100' : 'border-amber-200 bg-white',
                )}
              >
                <AppText
                  weight="bold"
                  className={cn('text-[11px]', on ? 'text-white' : s.done ? 'text-ink-subtle' : 'text-amber-900')}
                >
                  {s.kind === 'SITE' ? 'K' : s.seq}. {s.label}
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
            title={loadingRoute ? 'Đang tạo...' : running ? 'Tạm dừng' : 'Chạy tới điểm'}
            icon={running ? Pause : Play}
            onPress={() => void handleToggleRun()}
            loading={loadingRoute}
          />
        </View>
        {(running || currentStep > 0) && (
          <Pressable
            onPress={handleStop}
            className="h-11 w-11 items-center justify-center rounded-2xl border border-rose-200 bg-rose-50"
          >
            <Square size={16} color={colors.sale} />
          </Pressable>
        )}
      </View>

      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <Pressable
          onPress={handleJumpNearStop}
          disabled={!targetStop}
          className="min-w-[160px] flex-1 flex-row items-center justify-center gap-1 rounded-xl border border-amber-300 bg-white px-2.5 py-2 active:bg-amber-100"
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
            { label: '2x', ms: 500 },
            { label: '5x', ms: 200 },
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
