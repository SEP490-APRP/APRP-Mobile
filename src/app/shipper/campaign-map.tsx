import { Image } from 'expo-image'
import { router, useLocalSearchParams } from 'expo-router'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Map as MapIcon,
  MapPin,
  Navigation,
  PackageCheck,
  Phone,
  Undo2,
  Warehouse,
} from 'lucide-react-native'
import { useEffect, useMemo, useState } from 'react'
import { Linking, Pressable, ScrollView, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AppText, Button, ConfirmDialog, EmptyState, Skeleton } from '@/components/ui'
import {
  CrateSheet,
  DeliveringActions,
  directionsUrl,
  fmtDate,
  fmtDateTime,
  formatKg,
  formatVnd,
  groupByHub,
  HubPickupGroup,
  IssuePhotoSheet,
  Notice,
  PhotoConfirm,
  routeOrder,
  useArriveSite,
  useArriveStop,
  useHubTripAction,
  useHubTrips,
  useLoadBoxes,
  useReportTripShortage,
  useShipperPreOrderAction,
  useShipperPreOrders,
  useStartTrip,
  type CrateTicks,
} from '@/features/campaign'
import { boxesLeft } from '@/features/campaign/utils/crates'
import {
  isExecutingHubTrip,
  isHubTripTooEarly,
  shipperErrorCode,
  shipperErrorMessage,
  useActiveOrders,
  useBroadcastState,
  useCurrentPosition,
  useShipperMyReturns,
} from '@/features/shipper'
import {
  CampaignDemoGpsControl,
  CampaignTrackingMap,
  formatEta,
  type CampaignMapEvent,
  type CampaignStopPoint,
  type LatLng,
} from '@/features/tracking'
import { haversineMeters } from '@/features/tracking/utils/routeResample'
import type { HubGroup } from '@/features/campaign/utils/hubRun'
import type { HubTrip, HubTripStop, PreOrderResponse } from '@/services'
import { useUiStore } from '@/stores'
import { colors } from '@/theme/colors'
import { getErrorMessage } from '@/utils/errors'
import { cn } from '@/utils/helpers'

type StopMeta =
  | { kind: 'SITE'; trip: HubTrip }
  | { kind: 'TRIP_HUB'; trip: HubTrip; stop: HubTripStop; index: number }
  | { kind: 'ORDER_HUB'; hub: HubGroup }
  | { kind: 'BUYER'; order: PreOrderResponse }

const isCoord = (lat: unknown, lng: unknown) =>
  lat != null && lng != null && lat !== '' && lng !== '' && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))

interface RichStop {
  point: CampaignStopPoint
  subtitle?: string
  phone?: string | null
  navUrl?: string | null
  meta: StopMeta
}

/**
 * Bản đồ đa chặng cho luồng Chiến dịch Shipper:
 * - mode=trip&tripId=X : Xe -> Điểm tập kết -> Hub 1 -> Hub 2 -> ...
 * - mode=orders        : Xe -> Hub lấy đơn -> Khách 1 -> Khách 2 -> ...
 * Tích hợp Fake GPS đa chặng, bấm nhanh tới điểm và thao tác thật ngay dưới Bottom Sheet.
 */
export default function ShipperCampaignMapScreen() {
  const params = useLocalSearchParams<{ mode?: string; tripId?: string }>()
  const mode: 'trip' | 'orders' = params.mode === 'trip' || params.tripId ? 'trip' : 'orders'
  const tripId = Number(params.tripId ?? 0)

  const hubTrips = useHubTrips()
  const activeOrders = useActiveOrders()
  const myReturns = useShipperMyReturns()
  const { mine } = useShipperPreOrders()
  const { deliver, fail } = useShipperPreOrderAction()
  const tripAct = useHubTripAction()
  const arriveSite = useArriveSite()
  const startTrip = useStartTrip()
  const arriveStop = useArriveStop()
  const loadBoxes = useLoadBoxes(tripId)
  const reportShortage = useReportTripShortage()
  const gps = useCurrentPosition()
  const showToast = useUiStore((s) => s.showToast)

  const fakeScope = useBroadcastState((s) => s.fakeScope)
  const fakeCoords = useBroadcastState((s) => s.fakeCoords)
  const clearFakeGps = useBroadcastState((s) => s.clearFakeGps)

  const [follow, setFollow] = useState(true)
  const [recenter, setRecenter] = useState(0)
  const [mapError, setMapError] = useState<string | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const [demoPos, setDemoPos] = useState<LatLng | null>(null)
  const [demoHeading, setDemoHeading] = useState(0)
  const [demoRoute, setDemoRoute] = useState<LatLng[] | null>(null)
  const [ticks, setTicks] = useState<CrateTicks>({})
  const [checkingCrates, setCheckingCrates] = useState(false)
  const [shortageOpen, setShortageOpen] = useState(false)
  const [releaseConfirmOpen, setReleaseConfirmOpen] = useState(false)
  const [completedInfo, setCompletedInfo] = useState<{ tripNo: number; stopCount: number } | null>(null)
  const [geoPrompt, setGeoPrompt] = useState<{ title: string; message: string } | null>(null)
  const [pendingTripAct, setPendingTripAct] = useState<'accept' | 'decline' | 'release' | null>(null)

  const isFakeActiveForCurrent =
    fakeCoords != null &&
    (mode === 'trip'
      ? fakeScope?.kind === 'trip' && fakeScope.id === tripId
      : fakeScope?.kind === 'campaign-orders')

  const actionCoords =
    demoPos != null
      ? { latitude: demoPos.lat, longitude: demoPos.lng }
      : isFakeActiveForCurrent
        ? fakeCoords
        : gps.position

  const trip: HubTrip | undefined = useMemo(() => {
    if (mode !== 'trip') return undefined
    return [...(hubTrips.mine.data ?? []), ...(hubTrips.open.data ?? [])].find((t) => t.tripId === tripId)
  }, [mode, hubTrips.mine.data, hubTrips.open.data, tripId])

  useEffect(() => {
    if (trip && (trip.status === 'DELIVERED' || trip.status === 'CANCELLED') && fakeScope?.kind === 'trip' && fakeScope.id === trip.tripId) {
      clearFakeGps()
      setDemoPos(null)
    }
  }, [trip?.status, trip?.tripId, fakeScope, clearFakeGps])

  const tripBusyReason = useMemo(() => {
    if (!trip) return null
    const tooEarly = isHubTripTooEarly(trip.pickupDate)
    const tripDateKey = trip.pickupDate ? String(trip.pickupDate).slice(0, 10) : null
    const hasOtherOrder = (activeOrders.data?.length ?? 0) > 0
    const hasOtherReturn = (myReturns.data ?? []).some((r) => r.status === 'RETURN_SHIPPING' || r.status === 'RETURN_PICKED_UP')
    const hasOtherPreOrder = (mine.data ?? []).some((o) => o.status === 'READY' || o.status === 'SHIPPING')
    const hasOtherTripConflict = (hubTrips.mine.data ?? []).some(
      (m) =>
        m.tripId !== trip.tripId &&
        m.status !== 'DELIVERED' &&
        m.status !== 'CANCELLED' &&
        (isExecutingHubTrip(m) || !tripDateKey || !m.pickupDate || String(m.pickupDate).slice(0, 10) === tripDateKey),
    )
    if (hasOtherTripConflict) return 'Bạn đã có chuyến xe khác trùng ngày hoặc đang thực thi.'
    if (!tooEarly) {
      if (hasOtherOrder) return 'Đang giao đơn thường — hoàn tất mới nhận được chuyến chạy hôm nay.'
      if (hasOtherReturn) return 'Đang xử lý đơn hoàn trả — hoàn tất mới nhận được chuyến chạy hôm nay.'
      if (hasOtherPreOrder) return 'Đang giữ đơn chiến dịch tại hub — hoàn tất mới nhận được chuyến chạy hôm nay.'
    }
    return null
  }, [trip, activeOrders.data, myReturns.data, mine.data, hubTrips.mine.data])

  const missingStopLabels = useMemo(() => {
    if (!trip) return [] as string[]
    const missing: string[] = []
    if (!isCoord(trip.collectionSiteLatitude, trip.collectionSiteLongitude)) {
      missing.push(trip.collectionSiteName || 'Điểm tập kết')
    }
    trip.stops.forEach((s, i) => {
      if (!isCoord(s.hubLatitude, s.hubLongitude)) {
        missing.push(s.hubName || `Hub #${i + 1}`)
      }
    })
    return missing
  }, [trip])

  const richStops: RichStop[] = useMemo(() => {
    if (mode === 'trip') {
      if (!trip) return []
      const list: RichStop[] = []
      if (isCoord(trip.collectionSiteLatitude, trip.collectionSiteLongitude)) {
        const done = trip.status === 'IN_TRANSIT' || trip.status === 'DELIVERED'
        list.push({
          point: {
            id: `site-${trip.tripId}`,
            kind: 'SITE',
            seq: 0,
            label: trip.collectionSiteName || 'Điểm tập kết',
            lat: Number(trip.collectionSiteLatitude),
            lng: Number(trip.collectionSiteLongitude),
            done,
            active: false,
          },
          subtitle: trip.collectionSiteAddress ?? undefined,
          navUrl: directionsUrl(trip.collectionSiteLatitude, trip.collectionSiteLongitude, trip.collectionSiteAddress),
          meta: { kind: 'SITE', trip },
        })
      }
      trip.stops.forEach((s, idx) => {
        if (!isCoord(s.hubLatitude, s.hubLongitude)) return
        list.push({
          point: {
            id: `hub-${s.hubId ?? idx}`,
            kind: 'HUB',
            seq: idx + 1,
            label: s.hubName || `Hub #${idx + 1}`,
            lat: Number(s.hubLatitude),
            lng: Number(s.hubLongitude),
            done: Boolean(s.arrivedAt && s.confirmed),
            active: false,
          },
          subtitle: `${formatKg(s.kg)}${s.orderCount ? ` · ${s.orderCount} đơn` : ''}${s.hubAddress ? ` · ${s.hubAddress}` : ''}`,
          phone: s.hubManagerPhone || s.hubPhone,
          navUrl: directionsUrl(s.hubLatitude, s.hubLongitude, s.hubAddress),
          meta: { kind: 'TRIP_HUB', trip, stop: s, index: idx },
        })
      })
      return list
    }

    const all = mine.data ?? []
    const waiting = all.filter((o) => o.status === 'READY' && !o.pickedUpAt)
    const carrying = all.filter((o) => o.status === 'SHIPPING' || (o.status === 'READY' && o.pickedUpAt))
    const first = carrying[0]
    const delivering = routeOrder(
      first?.hubLatitude != null ? [Number(first.hubLatitude), Number(first.hubLongitude)] : null,
      carrying,
    )

    const list: RichStop[] = []
    let seq = 1
    groupByHub(waiting).forEach((hub) => {
      const info = hub.orders[0]
      if (!info || !isCoord(info.hubLatitude, info.hubLongitude)) return
      list.push({
        point: {
          id: `pick-hub-${hub.hubId}`,
          kind: 'HUB',
          seq: seq++,
          label: info.hubName || hub.name,
          lat: Number(info.hubLatitude),
          lng: Number(info.hubLongitude),
          done: false,
          active: false,
        },
        subtitle: `${hub.orders.length} đơn cần lấy tại hub${hub.address ? ` · ${hub.address}` : ''}`,
        phone: info.hubPhone,
        navUrl: directionsUrl(info.hubLatitude, info.hubLongitude, info.hubAddress),
        meta: { kind: 'ORDER_HUB', hub },
      })
    })

    delivering.forEach((o) => {
      if (!isCoord(o.shippingLatitude, o.shippingLongitude)) return
      list.push({
        point: {
          id: `buyer-${o.preOrderId}`,
          kind: 'BUYER',
          seq: seq++,
          label: o.recipientName || o.code,
          lat: Number(o.shippingLatitude),
          lng: Number(o.shippingLongitude),
          done: false,
          active: false,
        },
        subtitle: `${o.code} · ${o.shippingAddress}`,
        phone: o.recipientPhone,
        navUrl: directionsUrl(o.shippingLatitude, o.shippingLongitude, o.shippingAddress),
        meta: { kind: 'BUYER', order: o },
      })
    })

    return list
  }, [mode, trip, mine.data])

  // Tự động chọn điểm đầu tiên chưa hoàn thành khi danh sách thay đổi; nếu đã hoàn tất hết thì giữ ở điểm cuối
  useEffect(() => {
    if (richStops.length === 0) return
    const nextIdx = richStops.findIndex((s) => !s.point.done)
    setActiveIndex((prev) => {
      if (prev < richStops.length && !richStops[prev]?.point.done) return prev
      return nextIdx >= 0 ? nextIdx : richStops.length - 1
    })
  }, [richStops])

  const safeIndex = richStops.length > 0 ? Math.min(activeIndex, richStops.length - 1) : 0
  const currentStop = richStops[safeIndex] ?? null
  const tripFinished = mode === 'trip' && (trip?.status === 'DELIVERED' || trip?.status === 'CANCELLED')

  const vehiclePos: LatLng | null = tripFinished
    ? null
    : demoPos ??
      (isFakeActiveForCurrent && fakeCoords ? { lat: fakeCoords.latitude, lng: fakeCoords.longitude } : null) ??
      (gps.position ? { lat: gps.position.latitude, lng: gps.position.longitude } : null)

  const mapPoints: CampaignStopPoint[] = useMemo(
    () =>
      richStops.map((s, idx) => ({
        ...s.point,
        active: !tripFinished && idx === safeIndex,
      })),
    [richStops, safeIndex, tripFinished],
  )

  const mapState = useMemo(
    () => ({
      stops: mapPoints,
      shipper: vehiclePos,
      heading: demoHeading,
      activeIndex: tripFinished ? Math.max(0, mapPoints.length - 1) : safeIndex,
      mode,
      demoRoute: tripFinished ? null : demoRoute,
      follow: follow && !!vehiclePos && !tripFinished,
      recenter,
    }),
    [mapPoints, vehiclePos, demoHeading, safeIndex, mode, demoRoute, follow, recenter, tripFinished],
  )

  const isStopLockedAt = (idx: number) => {
    const target = richStops[idx]
    if (!target || target.meta.kind !== 'TRIP_HUB') return false
    const tr = target.meta.trip
    if (tr.status !== 'IN_TRANSIT') return true
    return tr.stops.slice(0, target.meta.index).some((prev) => !prev.arrivedAt || !prev.confirmed)
  }

  const onMapEvent = (e: CampaignMapEvent) => {
    if (e.type === 'userMoved') setFollow(false)
    if (e.type === 'error') setMapError(e.message)
    if (e.type === 'selectStop') {
      const targetIdx = e.stopId ? richStops.findIndex((s) => s.point.id === e.stopId) : e.index
      if (targetIdx < 0) return
      if (isStopLockedAt(targetIdx)) {
        showToast('Chặng này đang bị khoá — cần Admin hub trước xác nhận nhận hàng xong mới được di chuyển tiếp.')
        return
      }
      setActiveIndex(targetIdx)
    }
  }

  const isLoading =
    mode === 'trip'
      ? (hubTrips.mine.isPending || hubTrips.open.isPending) && !trip
      : mine.isPending && richStops.length === 0

  const onBack = () => (router.canGoBack() ? router.back() : router.replace('/shipper/campaign-orders' as any))
  const onError = (e: unknown) => {
    const code = shipperErrorCode(e)
    const msg = shipperErrorMessage(e, 'Thao tác chưa thành công.')
    if (code === 7011) {
      setGeoPrompt({ title: 'Ngoài bán kính cho phép (>500m)', message: msg })
    } else if (code === 7012) {
      setGeoPrompt({
        title: 'Không xác định được vị trí GPS',
        message: 'Hãy bật GPS trên điện thoại hoặc dùng nút "⚡ Tới ngay" trong Demo Fake GPS ngay bên dưới.',
      })
    } else {
      showToast(msg)
    }
  }

  const runTripAct = async (kind: 'accept' | 'decline' | 'release', okText: string) => {
    if (!trip) return
    setPendingTripAct(kind)
    try {
      await tripAct.mutateAsync({ id: trip.tripId, kind })
      if (kind === 'release' && fakeScope?.kind === 'trip' && fakeScope.id === trip.tripId) {
        clearFakeGps()
        setDemoPos(null)
      }
      showToast(okText)
    } catch (e) {
      onError(e)
    } finally {
      setPendingTripAct(null)
    }
  }

  const headerTitle =
    mode === 'trip'
      ? trip
        ? `Xe ${trip.tripNo} · ${richStops.length} điểm`
        : 'Bản đồ chuyến xe'
      : `Lộ trình giao · ${richStops.length} điểm`

  return (
    <View className="flex-1 bg-paper">
      <View className="flex-1">
        <View className="absolute inset-0">
          {isLoading ? (
            <Skeleton className="flex-1" />
          ) : mapError ? (
            <View className="flex-1 items-center justify-center gap-2 p-8">
              <AppText weight="bold" className="text-center text-base">
                {mapError}
              </AppText>
              <AppText className="text-center text-sm text-ink-muted">
                Kiểm tra kết nối mạng rồi mở lại màn hình này.
              </AppText>
            </View>
          ) : richStops.length === 0 ? (
            <View className="flex-1 items-center justify-center p-6">
              <EmptyState
                title="Chưa có điểm nào có toạ độ"
                description="Hiện chưa có chặng nào khả dụng để hiển thị trên bản đồ."
                action={<Button title="Quay lại" onPress={onBack} />}
              />
            </View>
          ) : (
            <CampaignTrackingMap state={mapState} onEvent={onMapEvent} />
          )}
        </View>

        <SafeAreaView edges={['top']} pointerEvents="box-none">
          <View className="flex-row items-center gap-2 px-3 pt-2" pointerEvents="box-none">
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel="Quay lại"
              className="h-11 w-11 items-center justify-center rounded-full bg-white shadow-md active:bg-paper"
            >
              <ArrowLeft size={22} color={colors.ink} />
            </Pressable>
            <View className="min-h-11 flex-1 flex-row items-center gap-2 rounded-full bg-white px-4 py-2 shadow-md">
              <View className="h-2.5 w-2.5 shrink-0 rounded-full bg-leaf-600" />
              <AppText weight="bold" numberOfLines={2} className="flex-1 text-sm leading-snug">
                {headerTitle}
              </AppText>
            </View>
          </View>
        </SafeAreaView>

        <View className="flex-1" pointerEvents="box-none" />

        {/* Nút căn bản đồ đồng bộ với ShipperTrackingView */}
        <View className="items-end px-3 pb-10" pointerEvents="box-none">
          <Pressable
            onPress={() => {
              setFollow(true)
              setRecenter((n) => n + 1)
            }}
            accessibilityRole="button"
            className={cn(
              'h-11 flex-row items-center gap-2 rounded-full px-4 shadow-md',
              follow && !!vehiclePos ? 'bg-leaf-700' : 'bg-white',
            )}
          >
            <Crosshair size={16} color={follow && !!vehiclePos ? colors.white : colors.leaf700} />
            <AppText weight="bold" className={cn('text-xs', follow && !!vehiclePos ? 'text-white' : 'text-leaf-700')}>
              {vehiclePos ? (follow ? 'Đang bám theo xe' : 'Về vị trí xe') : 'Xem toàn tuyến'}
            </AppText>
          </Pressable>
        </View>
      </View>

      {richStops.length > 0 && currentStop && (
        <SafeAreaView edges={['bottom']} className="-mt-7 max-h-[58%] rounded-t-[28px] bg-white shadow-lg">
          <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerClassName="gap-3 px-4 pb-14 pt-4" keyboardShouldPersistTaps="handled">
            {/* Banner trạng thái hành trình giống 3 luồng cũ + gợi ý chuyển chặng khi tới gần (GPS thật & Fake GPS) */}
            {tripFinished ? (
              <View className="gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3">
                <AppText weight="extrabold" className="text-sm text-emerald-900">
                  {trip?.status === 'DELIVERED'
                    ? `🎉 Đã hoàn tất giao Xe ${trip.tripNo} tới tất cả ${trip.stops.length} Hub!`
                    : 'Chuyến xe đã bị huỷ.'}
                </AppText>
                {trip?.status === 'DELIVERED' && (
                  <AppText className="text-xs leading-relaxed text-emerald-800">
                    {trip.paidAt
                      ? `Đã cộng ${formatVnd(trip.netAmount)} tiền cước vào ví của bạn.`
                      : 'Bạn đã có thể nhận đơn khác ngay. Tiền cước sẽ tự cộng vào ví sau khi các Hub kiểm nhận xong.'}
                  </AppText>
                )}
                <Button title="Quay về danh sách chuyến" icon={CheckCircle2} lines={1} onPress={onBack} className="min-h-[44px]" />
              </View>
            ) : (() => {
              const distMeters = vehiclePos ? haversineMeters(vehiclePos, currentStop.point) : null
              const arrived = distMeters != null && distMeters <= 60
              const nextStop = safeIndex < richStops.length - 1 ? richStops[safeIndex + 1] : null
              return (
                <View className={cn('gap-2 rounded-2xl px-3 py-2.5', arrived ? 'bg-sky-50 border border-sky-200' : 'bg-leaf-50')}>
                  <View className="flex-row items-center gap-2">
                    <View className={cn('h-2.5 w-2.5 rounded-full', arrived ? 'bg-sky-600' : 'bg-leaf-600')} />
                    <AppText weight="bold" className={cn('flex-1 text-sm', arrived ? 'text-sky-900' : 'text-leaf-800')}>
                      {arrived
                        ? `📍 Đã tới gần ${currentStop.point.label} — Xác nhận bên dưới`
                        : currentStop.point.done
                          ? `Đã hoàn thành chặng: ${currentStop.point.label}`
                          : currentStop.point.kind === 'SITE'
                            ? `Đang tới điểm tập kết: ${currentStop.point.label}`
                            : currentStop.point.kind === 'HUB'
                              ? mode === 'trip'
                                ? `Đang chở hàng tới ${currentStop.point.label}`
                                : `Đến ${currentStop.point.label} lấy đơn hàng`
                              : `Đang giao tới khách: ${currentStop.point.label}`}
                    </AppText>
                    {arrived && nextStop && currentStop.point.done && !isStopLockedAt(safeIndex + 1) && (
                      <Pressable
                        onPress={() => {
                          setActiveIndex(safeIndex + 1)
                          setRecenter((n) => n + 1)
                        }}
                        className="rounded-xl bg-sky-600 px-2.5 py-1.5 active:opacity-80"
                      >
                        <AppText weight="bold" className="text-[11px] text-white">
                          Sang điểm sau →
                        </AppText>
                      </Pressable>
                    )}
                  </View>
                </View>
              )
            })()}

            {(() => {
              if (!vehiclePos || tripFinished) return null
              const distKm = Math.round((haversineMeters(vehiclePos, currentStop.point) / 1000) * 10) / 10
              const etaMin = Math.max(1, Math.round((distKm / 25) * 60))
              const etaText = formatEta(distKm, etaMin)
              if (!etaText) return null
              return (
                <AppText weight="extrabold" className="px-1 text-sm text-leaf-700">
                  {etaText}
                </AppText>
              )
            })()}
            {/* Thanh chuyển nhanh giữa các điểm chặn */}
            <View className="flex-row items-center justify-between gap-2">
              <Pressable
                onPress={() => setActiveIndex(Math.max(0, safeIndex - 1))}
                disabled={safeIndex === 0}
                className={cn(
                  'flex-row items-center gap-1 rounded-xl border border-line px-2.5 py-1.5',
                  safeIndex === 0 && 'opacity-40',
                )}
              >
                <ChevronLeft size={14} color={colors.ink} />
                <AppText weight="bold" className="text-xs">
                  Trước
                </AppText>
              </Pressable>

              <AppText weight="extrabold" className="text-xs text-ink-muted">
                Điểm {safeIndex + 1} / {richStops.length} ·{' '}
                {currentStop.point.kind === 'SITE'
                  ? 'Điểm tập kết'
                  : currentStop.point.kind === 'HUB'
                    ? 'Điểm Hub'
                    : 'Giao khách'}
              </AppText>

              <Pressable
                onPress={() => setActiveIndex(Math.min(richStops.length - 1, safeIndex + 1))}
                disabled={safeIndex >= richStops.length - 1 || isStopLockedAt(safeIndex + 1)}
                className={cn(
                  'flex-row items-center gap-1 rounded-xl border border-line px-2.5 py-1.5',
                  (safeIndex >= richStops.length - 1 || isStopLockedAt(safeIndex + 1)) && 'opacity-40',
                )}
              >
                <AppText weight="bold" className="text-xs">
                  Sau
                </AppText>
                <ChevronRight size={14} color={colors.ink} />
              </Pressable>
            </View>

            {/* Thông tin chặng đang chọn */}
            <View className="gap-1.5 rounded-2xl border border-line bg-paper p-3">
              <View className="flex-row items-start justify-between gap-2">
                <View className="flex-1 gap-0.5">
                  <View className="flex-row items-center gap-1.5">
                    {currentStop.point.kind === 'HUB' ? (
                      <Warehouse size={15} color={colors.leaf700} />
                    ) : (
                      <MapPin size={15} color={currentStop.point.kind === 'SITE' ? '#d97706' : colors.sale} />
                    )}
                    <AppText weight="extrabold" className="flex-1 text-base leading-snug">
                      {currentStop.point.label}
                    </AppText>
                  </View>
                  {!!currentStop.subtitle && (
                    <AppText className="text-xs text-ink-muted">{currentStop.subtitle}</AppText>
                  )}
                </View>

                <View className="flex-row gap-1.5">
                  {!!currentStop.phone && (
                    <Pressable
                      onPress={() => void Linking.openURL(`tel:${currentStop.phone}`)}
                      className="flex-row items-center gap-1 rounded-xl border border-line bg-white px-2.5 py-1.5"
                    >
                      <Phone size={13} color={colors.ink} />
                      <AppText weight="bold" className="text-xs">
                        Gọi
                      </AppText>
                    </Pressable>
                  )}
                  {!!currentStop.navUrl && (
                    <Pressable
                      onPress={() => void Linking.openURL(currentStop.navUrl!)}
                      className="flex-row items-center gap-1 rounded-xl bg-leaf-700 px-2.5 py-1.5"
                    >
                      <Navigation size={13} color={colors.white} />
                      <AppText weight="bold" className="text-xs text-white">
                        Chỉ đường
                      </AppText>
                    </Pressable>
                  )}
                </View>
              </View>
            </View>

            {missingStopLabels.length > 0 && (
              <Notice tone="amber">
                Các điểm thiếu toạ độ nên không hiện pin trên bản đồ: {missingStopLabels.join(', ')}. Vui lòng mở lại thẻ chuyến nếu cần thao tác.
              </Notice>
            )}

            {/* Nút thao tác thật ngay trên Map */}
            {currentStop.meta.kind === 'SITE' && (
              <SiteStopActions
                key={currentStop.point.id}
                trip={currentStop.meta.trip}
                busyReason={tripBusyReason}
                pendingAct={pendingTripAct}
                arrivingSite={arriveSite.isPending}
                starting={startTrip.isPending}
                distanceMeters={
                  vehiclePos
                    ? Math.round(haversineMeters(vehiclePos, currentStop.point))
                    : null
                }
                onTripAct={runTripAct}
                onAskRelease={() => setReleaseConfirmOpen(true)}
                onArriveSite={() => {
                  if (arriveSite.isPending) return
                  const targetTripId = currentStop.meta.kind === 'SITE' ? currentStop.meta.trip.tripId : tripId
                  arriveSite.mutate(
                    {
                      id: targetTripId,
                      latitude: actionCoords?.latitude,
                      longitude: actionCoords?.longitude,
                    },
                    {
                      onSuccess: () => showToast('Đã check-in tới điểm tập kết. Bạn có thể kiểm thùng và bốc hàng.'),
                      onError,
                    },
                  )
                }}
                onOpenCrates={() => {
                  loadBoxes.reset()
                  setCheckingCrates(true)
                }}
                onStartTrip={(photoUrl) =>
                  startTrip.mutate(
                    {
                      id: currentStop.meta.kind === 'SITE' ? currentStop.meta.trip.tripId : tripId,
                      photoUrl,
                      latitude: actionCoords?.latitude,
                      longitude: actionCoords?.longitude,
                    },
                    { onSuccess: () => showToast('Đã ghi nhận lấy hàng, bắt đầu chạy ra hub.'), onError },
                  )
                }
              />
            )}

            {currentStop.meta.kind === 'TRIP_HUB' && (
              <TripHubStopActions
                key={currentStop.point.id}
                trip={currentStop.meta.trip}
                stop={currentStop.meta.stop}
                stopIndex={currentStop.meta.index}
                distanceMeters={vehiclePos ? Math.round(haversineMeters(vehiclePos, currentStop.point)) : null}
                busy={arriveStop.isPending && arriveStop.variables?.hubId === currentStop.meta.stop.hubId}
                onArrive={(photoUrl) => {
                  if (arriveStop.isPending) return
                  if (currentStop.meta.kind !== 'TRIP_HUB' || currentStop.meta.stop.hubId == null) return
                  const { trip: tr, stop: st } = currentStop.meta
                  arriveStop.mutate(
                    {
                      id: tr.tripId,
                      hubId: st.hubId as number,
                      photoUrl,
                      latitude: actionCoords?.latitude,
                      longitude: actionCoords?.longitude,
                    },
                    {
                      onSuccess: (updated) => {
                        if (updated?.status === 'DELIVERED' || updated?.status === 'CANCELLED') {
                          if (fakeScope?.kind === 'trip' && fakeScope.id === tr.tripId) clearFakeGps()
                          setDemoPos(null)
                        }
                        if (updated?.status === 'DELIVERED') {
                          setCompletedInfo({ tripNo: updated.tripNo, stopCount: updated.stops.length })
                          showToast(`Hoàn tất giao Xe ${updated.tripNo} tới tất cả Hub!`)
                        } else {
                          showToast(`Đã giao hàng tới ${st.hubName || 'hub'}.`)
                        }
                      },
                      onError,
                    },
                  )
                }}
              />
            )}

            {currentStop.meta.kind === 'ORDER_HUB' && (
              <HubPickupGroup
                key={currentStop.point.id}
                hub={currentStop.meta.hub}
                ticks={ticks}
                onTick={(id, crates) => setTicks((x) => ({ ...x, [id]: crates }))}
              />
            )}

            {currentStop.meta.kind === 'BUYER' && (
              <View key={currentStop.point.id} className="gap-2">
                <View className="flex-row items-center justify-between rounded-xl bg-leaf-50 px-3 py-2">
                  <AppText className="text-xs text-ink-muted">
                    {currentStop.meta.order.crateQuantity} thùng × {currentStop.meta.order.crateKg} kg
                  </AppText>
                  <AppText weight="extrabold" className="text-sm text-leaf-800">
                    Thu hộ: {formatVnd(currentStop.meta.order.remainingAmount)}
                  </AppText>
                </View>
                <DeliveringActions
                  key={currentStop.meta.order.preOrderId}
                  o={currentStop.meta.order}
                  busy={
                    (deliver.isPending && deliver.variables?.id === currentStop.meta.order.preOrderId) ||
                    (fail.isPending && fail.variables?.id === currentStop.meta.order.preOrderId)
                  }
                  onDeliver={(pod) =>
                    deliver.mutate(
                      { id: currentStop.meta.kind === 'BUYER' ? currentStop.meta.order.preOrderId : 0, pod },
                      { onSuccess: () => showToast('Đã giao xong đơn.'), onError },
                    )
                  }
                  onFail={(reason) =>
                    fail.mutate(
                      { id: currentStop.meta.kind === 'BUYER' ? currentStop.meta.order.preOrderId : 0, reason },
                      { onSuccess: () => showToast('Đã báo giao thất bại.'), onError },
                    )
                  }
                />
              </View>
            )}

            {!tripFinished && (
              <>
                {/* Chú thích màu đường giống 3 luồng cũ */}
                <View className="flex-row flex-wrap items-center gap-x-4 gap-y-1">
                  <Legend color="#EA580C" label="Xe ➔ Điểm đang chọn" />
                  <Legend color="#00B14F" label="Các chặng tiếp theo" />
                </View>

                {/* Bộ điều khiển Fake GPS đa chặng */}
                <CampaignDemoGpsControl
                  stops={mapPoints}
                  activeIndex={safeIndex}
                  currentPos={vehiclePos}
                  tripId={mode === 'trip' ? tripId : undefined}
                  isStopLocked={(_, idx) => isStopLockedAt(idx)}
                  onSelectStop={(idx) => {
                    if (isStopLockedAt(idx)) return
                    setActiveIndex(idx)
                    setRecenter((n) => n + 1)
                  }}
                  onPositionChange={(pt, h) => {
                    setDemoPos(pt)
                    setDemoHeading(h)
                  }}
                  onStop={() => {
                    setDemoPos(null)
                    setDemoHeading(0)
                  }}
                  onRouteReady={setDemoRoute}
                />
              </>
            )}
          </ScrollView>
        </SafeAreaView>
      )}

      {checkingCrates && trip && trip.status === 'ARRIVED_AT_SITE' && trip.confirmed && !isHubTripTooEarly(trip.pickupDate) && (() => {
        const left = boxesLeft(trip)
        return (
          <CrateSheet
            title={`Nhận hàng lên xe ${trip.tripNo}`}
            subtitle={trip.collectionSiteName || 'Điểm tập kết'}
            word="nhận"
            boxes={trip.boxes ?? []}
            line={(b) => `Giao tới ${b.hubName ?? 'hub'}`}
            saving={loadBoxes.isPending}
            error={loadBoxes.isError ? getErrorMessage(loadBoxes.error, 'Chưa lưu được, kiểm tra lại các thùng vừa chọn.') : null}
            onSet={(b, loaded) => loadBoxes.mutate({ orderId: b.orderId, loaded })}
            onClose={() => setCheckingCrates(false)}
            action={
              <View className="gap-2">
                {left > 0 && (
                  <Button
                    title={`Báo thiếu ${left} thùng tại điểm tập kết`}
                    variant="outline"
                    icon={AlertTriangle}
                    disabled={loadBoxes.isPending}
                    onPress={() => setShortageOpen(true)}
                  />
                )}
                <Button
                  title={left === 0 ? 'Đủ hàng · chụp ảnh để chạy' : `Còn ${left} thùng, đóng lại`}
                  variant={left === 0 ? 'primary' : 'ghost'}
                  disabled={loadBoxes.isPending}
                  onPress={() => setCheckingCrates(false)}
                />
              </View>
            }
          />
        )
      })()}

      {trip && (
        <IssuePhotoSheet
          visible={shortageOpen}
          title="Báo thiếu hàng tại điểm tập kết"
          description={`Bạn đã nhận ${trip.boxLoaded ?? 0}/${trip.boxTotal ?? 0} thùng (thiếu ${boxesLeft(trip)} thùng). Chụp ảnh thực tế tại điểm tập kết để Admin xử lý.`}
          noteLabel="Ghi chú tình trạng thiếu hàng *"
          notePlaceholder="VD: Kho tập kết báo còn thiếu thùng..."
          submitLabel="Gửi báo thiếu cho Admin"
          photoRequired
          busy={reportShortage.isPending}
          onClose={() => setShortageOpen(false)}
          onSubmit={(note, photoUrl) => {
            if (!photoUrl) return
            reportShortage.mutate(
              { id: trip.tripId, note, photoUrl },
              {
                onSuccess: () => {
                  setShortageOpen(false)
                  setCheckingCrates(false)
                  showToast('Đã gửi báo thiếu hàng tại điểm tập kết cho Admin.')
                },
                onError: (e) => showToast(getErrorMessage(e, 'Không gửi được báo thiếu hàng.')),
              },
            )
          }}
        />
      )}

      <ConfirmDialog
        visible={releaseConfirmOpen}
        title="Trả lịch chuyến xe?"
        message="Chuyến xe sẽ được mở lại để tài xế khác nhận thay. Bạn chắc chắn muốn trả lịch chuyến này?"
        confirmLabel="Trả lịch chuyến"
        destructive
        loading={pendingTripAct === 'release'}
        onConfirm={() => {
          setReleaseConfirmOpen(false)
          void runTripAct('release', 'Đã trả lịch chuyến.')
        }}
        onCancel={() => setReleaseConfirmOpen(false)}
      />

      <ConfirmDialog
        visible={geoPrompt != null}
        hideCancel
        title={geoPrompt?.title ?? ''}
        message={geoPrompt?.message}
        confirmLabel="Đã hiểu"
        onConfirm={() => setGeoPrompt(null)}
        onCancel={() => setGeoPrompt(null)}
      />

      <ConfirmDialog
        visible={completedInfo != null}
        title={completedInfo ? `Hoàn tất giao Xe ${completedInfo.tripNo}!` : ''}
        message={
          completedInfo
            ? `Bạn đã giao đủ hàng tới tất cả ${completedInfo.stopCount} Hub. Bạn đã có thể nhận đơn khác ngay; tiền cước sẽ tự động cộng vào ví sau khi Hub kiểm nhận xong.`
            : ''
        }
        confirmLabel="Về danh sách chuyến"
        cancelLabel="Ở lại xem"
        onConfirm={() => {
          setCompletedInfo(null)
          onBack()
        }}
        onCancel={() => setCompletedInfo(null)}
      />
    </View>
  )
}

function SiteStopActions({
  trip,
  busyReason,
  pendingAct,
  arrivingSite,
  starting,
  distanceMeters,
  onTripAct,
  onAskRelease,
  onArriveSite,
  onOpenCrates,
  onStartTrip,
}: {
  trip: HubTrip
  busyReason: string | null
  pendingAct: 'accept' | 'decline' | 'release' | null
  arrivingSite: boolean
  starting: boolean
  distanceMeters: number | null
  onTripAct: (kind: 'accept' | 'decline' | 'release', okText: string) => void
  onAskRelease: () => void
  onArriveSite: () => void
  onOpenCrates: () => void
  onStartTrip: (photoUrl: string) => void
}) {
  const tooEarly = isHubTripTooEarly(trip.pickupDate)
  const left = boxesLeft(trip)
  const canArriveSite = trip.status === 'ACCEPTED' && trip.confirmed && !tooEarly
  const canLoad = trip.status === 'ARRIVED_AT_SITE' && trip.confirmed && !tooEarly
  const canRelease = trip.status === 'ACCEPTED' && (!trip.confirmed || tooEarly) && !trip.shortageReportedAt && (trip.boxLoaded ?? 0) === 0

  if (trip.declined) {
    return (
      <View className="gap-2">
        {busyReason && <Notice tone="amber">{busyReason}</Notice>}
        <Button
          title={busyReason ? 'Đang bận nhiệm vụ khác' : 'Nhận lại chuyến'}
          icon={CheckCircle2}
          disabled={Boolean(busyReason)}
          loading={pendingAct === 'accept'}
          onPress={() => onTripAct('accept', 'Đã nhận chuyến.')}
        />
      </View>
    )
  }

  if (trip.status === 'OPEN') {
    return (
      <View className="gap-2">
        {!trip.confirmed && <Notice>Kế hoạch dự kiến, chốt sau khi cân hàng.</Notice>}
        {busyReason && <Notice tone="amber">{busyReason}</Notice>}
        <View className="flex-row gap-2.5">
          <View className="flex-1">
            <Button
              title="Không nhận"
              variant="outline"
              lines={1}
              loading={pendingAct === 'decline'}
              onPress={() => onTripAct('decline', 'Đã bỏ qua chuyến này.')}
              className="min-h-[46px] border-line bg-white px-3 active:bg-paper"
              textClassName="text-sm text-ink-muted"
            />
          </View>
          <View className="flex-1">
            <Button
              title={busyReason ? 'Đang bận' : 'Nhận chuyến'}
              icon={CheckCircle2}
              lines={1}
              disabled={Boolean(busyReason)}
              loading={pendingAct === 'accept'}
              onPress={() => onTripAct('accept', 'Đã nhận chuyến.')}
              className="min-h-[46px] px-3"
              textClassName="text-sm"
            />
          </View>
        </View>
      </View>
    )
  }

  if (trip.status === 'ACCEPTED') {
    return (
      <View className="gap-2">
        {!canArriveSite && (
          <Notice>
            {tooEarly
              ? `Lấy hàng từ ngày ${fmtDate(trip.pickupDate!)}. Trước ngày chạy bạn vẫn nhận giao đơn thường bình thường.`
              : 'Chờ CapNong chốt xe sau khi cân hàng.'}
          </Notice>
        )}
        {canArriveSite && (
          <>
            <Notice tone="blue">
              Khi tới điểm tập kết (trong 500m), bấm xác nhận để kiểm thùng & bốc hàng.
              {distanceMeters != null ? ` (Hiện cách ~${distanceMeters}m)` : ''}
            </Notice>
            <Button
              title="Xác nhận đã tới điểm tập kết"
              icon={MapIcon}
              loading={arrivingSite}
              onPress={onArriveSite}
            />
          </>
        )}
        {canRelease ? (
          <Button
            title="Trả lịch chuyến"
            variant="outline"
            icon={Undo2}
            lines={1}
            loading={pendingAct === 'release'}
            onPress={onAskRelease}
            className="min-h-[46px] border-leaf-700/45 bg-leaf-50/70 active:bg-leaf-100"
            textClassName="text-sm"
          />
        ) : (
          <Notice tone="amber">
            Đã chốt lịch chạy hôm nay — không thể tự trả chuyến. Liên hệ Admin điều phối nếu gặp sự cố bất khả kháng.
          </Notice>
        )}
      </View>
    )
  }

  if (trip.status === 'ARRIVED_AT_SITE') {
    return (
      <View className="gap-2">
        {trip.shortageReportedAt ? (
          <View className="flex-row items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3">
            {!!trip.shortagePhotoUrl && (
              <View className="h-12 w-12 overflow-hidden rounded-lg border border-amber-300">
                <Image source={{ uri: trip.shortagePhotoUrl }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
              </View>
            )}
            <View className="min-w-0 flex-1">
              <AppText weight="extrabold" className="text-xs text-amber-900">
                Đã báo thiếu hàng tại điểm tập kết · Đang chờ Admin xử lý
              </AppText>
              {!!trip.shortageNote && <AppText className="mt-0.5 text-[11px] text-amber-800">{trip.shortageNote}</AppText>}
            </View>
          </View>
        ) : (
          <>
            {trip.shortageResolution === 'PARTIAL_DEPARTED' && (
              <Notice>Admin đã chốt chạy theo số thùng thực nhận. Hãy chụp ảnh và bấm Chạy ra hub.</Notice>
            )}
            {trip.shortageResolution === 'RESTOCKED' && (
              <Notice>Điểm tập kết đã bù đủ hàng. Hãy kiểm tra, chọn đủ thùng rồi bấm Chạy ra hub.</Notice>
            )}
            {canLoad && left > 0 && (
              <Button title={`Nhận hàng (${trip.boxLoaded ?? 0}/${trip.boxTotal ?? 0} thùng)`} icon={PackageCheck} onPress={onOpenCrates} />
            )}
            {canLoad && left === 0 && (
              <>
                {(trip.boxTotal ?? 0) > 0 && (
                  <Pressable accessibilityRole="button" onPress={onOpenCrates} className="py-1">
                    <AppText weight="bold" className="text-xs text-leaf-700 underline">
                      Đã nhận đủ {trip.boxTotal} thùng · Xem lại hàng
                    </AppText>
                  </Pressable>
                )}
                <PhotoConfirm
                  key={`site-photo-${trip.tripId}`}
                  subtitle="Chụp thùng hàng đã bốc lên xe"
                  captureLabel="Chụp ảnh hàng trên xe"
                  confirmLabel="Chạy ra hub"
                  busy={starting}
                  onConfirm={onStartTrip}
                />
              </>
            )}
          </>
        )}
      </View>
    )
  }

  if (trip.status === 'CANCELLED') {
    return <Notice>Chuyến xe đã bị huỷ.</Notice>
  }
  if (trip.status === 'DELIVERED') {
    return <Notice tone="leaf">Chuyến xe đã hoàn tất giao tới tất cả Hub.</Notice>
  }
  return (
    <View className="gap-2">
      {!!trip.loadPhotoUrl && (
        <View className="h-14 w-14 overflow-hidden rounded-xl border border-line">
          <Image source={{ uri: trip.loadPhotoUrl }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
        </View>
      )}
      <Notice>Đã lấy hàng tại điểm tập kết. Chuyển sang các chặng Hub để giao hàng.</Notice>
    </View>
  )
}

function TripHubStopActions({
  trip,
  stop,
  stopIndex,
  distanceMeters,
  busy,
  onArrive,
}: {
  trip: HubTrip
  stop: HubTripStop
  stopIndex: number
  distanceMeters: number | null
  busy: boolean
  onArrive: (photoUrl: string) => void
}) {
  if (stop.arrivedAt) {
    return (
      <View className="flex-row items-center gap-2">
        {!!stop.photoUrl && (
          <View className="h-12 w-12 overflow-hidden rounded-xl border border-line">
            <Image source={{ uri: stop.photoUrl }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
          </View>
        )}
        <AppText weight="bold" className={`flex-1 text-xs ${stop.confirmed ? 'text-leaf-700' : 'text-amber-700'}`}>
          {stop.confirmed
            ? `✓ Đã giao tới ${stop.hubName || 'hub'} lúc ${fmtDateTime(stop.arrivedAt)} · Admin đã xác nhận xong`
            : `⏳ Đã giao tới ${stop.hubName || 'hub'} lúc ${fmtDateTime(stop.arrivedAt)} · Đang chờ admin kiểm nhận hàng xong mới được đi tiếp`}
        </AppText>
      </View>
    )
  }
  if (trip.status !== 'IN_TRANSIT' || stop.hubId == null) {
    return <Notice>Chưa tới chặng giao hub (cần lấy hàng & bấm Chạy ra hub tại điểm tập kết trước).</Notice>
  }
  const prevPending = trip.stops.slice(0, stopIndex).find((prev) => !prev.arrivedAt || !prev.confirmed)
  if (prevPending) {
    return (
      <Notice>
        {!prevPending.arrivedAt
          ? `Cần hoàn tất giao hàng tại ${prevPending.hubName || 'hub trước'} mới được giao tới hub này.`
          : `Đang chờ Admin ${prevPending.hubName || 'hub trước'} xác nhận nhận hàng xong mới được di chuyển tiếp.`}
      </Notice>
    )
  }
  return (
    <View className="gap-2">
      {distanceMeters != null && (
        <AppText className="text-[11px] font-semibold text-ink-muted">
          Hiện cách {stop.hubName || 'Hub'} ~{distanceMeters}m (yêu cầu ≤ 500m để xác nhận)
        </AppText>
      )}
      <PhotoConfirm
        subtitle={`Chụp thùng hàng tại ${stop.hubName || 'hub'}`}
        captureLabel="Chụp ảnh hàng tại hub"
        confirmLabel={`Đã giao tới ${stop.hubName || 'hub'}`}
        busy={busy}
        onConfirm={onArrive}
      />
    </View>
  )
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View className="flex-row items-center gap-1.5">
      <View className="h-1.5 w-5 rounded-full" style={{ backgroundColor: color }} />
      <AppText className="text-xs text-ink-muted">{label}</AppText>
    </View>
  )
}
