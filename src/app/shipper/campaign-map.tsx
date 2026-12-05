import { router, useLocalSearchParams } from 'expo-router'
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crosshair,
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
import { AppText, Button, EmptyState, Skeleton } from '@/components/ui'
import {
  CrateSheet,
  DeliveringActions,
  directionsUrl,
  fmtDateTime,
  formatKg,
  formatVnd,
  groupByHub,
  HubPickupGroup,
  Notice,
  PhotoConfirm,
  routeOrder,
  useArriveStop,
  useHubTripAction,
  useHubTrips,
  useLoadBoxes,
  useShipperPreOrderAction,
  useShipperPreOrders,
  useStartTrip,
  type CrateTicks,
} from '@/features/campaign'
import { boxesLeft } from '@/features/campaign/utils/crates'
import { useBroadcastState, useCurrentPosition } from '@/features/shipper'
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
  const mode = params.mode === 'trip' || params.tripId ? 'trip' : 'orders'
  const tripId = Number(params.tripId ?? 0)

  const hubTrips = useHubTrips()
  const { mine } = useShipperPreOrders()
  const { deliver, fail } = useShipperPreOrderAction()
  const tripAct = useHubTripAction()
  const startTrip = useStartTrip()
  const arriveStop = useArriveStop()
  const loadBoxes = useLoadBoxes(tripId)
  const gps = useCurrentPosition()
  const showToast = useUiStore((s) => s.showToast)

  const fakeGpsActive = useBroadcastState((s) => s.fakeGpsActive)
  const fakeCoords = useBroadcastState((s) => s.fakeCoords)

  const [follow, setFollow] = useState(true)
  const [recenter, setRecenter] = useState(0)
  const [mapError, setMapError] = useState<string | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const [demoPos, setDemoPos] = useState<LatLng | null>(null)
  const [demoHeading, setDemoHeading] = useState(0)
  const [demoRoute, setDemoRoute] = useState<LatLng[] | null>(null)
  const [ticks, setTicks] = useState<CrateTicks>({})
  const [checkingCrates, setCheckingCrates] = useState(false)
  const [pendingTripAct, setPendingTripAct] = useState<'accept' | 'decline' | 'release' | null>(null)

  const trip: HubTrip | undefined = useMemo(() => {
    if (mode !== 'trip') return undefined
    return [...(hubTrips.mine.data ?? []), ...(hubTrips.open.data ?? [])].find((t) => t.tripId === tripId)
  }, [mode, hubTrips.mine.data, hubTrips.open.data, tripId])

  const richStops: RichStop[] = useMemo(() => {
    if (mode === 'trip') {
      if (!trip) return []
      const list: RichStop[] = []
      if (trip.collectionSiteLatitude != null && trip.collectionSiteLongitude != null) {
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
        if (s.hubLatitude == null || s.hubLongitude == null) return
        list.push({
          point: {
            id: `hub-${s.hubId ?? idx}`,
            kind: 'HUB',
            seq: idx + 1,
            label: s.hubName || `Hub #${idx + 1}`,
            lat: Number(s.hubLatitude),
            lng: Number(s.hubLongitude),
            done: Boolean(s.arrivedAt),
            active: false,
          },
          subtitle: `${formatKg(s.kg)}${s.orderCount ? ` · ${s.orderCount} đơn` : ''}${s.hubAddress ? ` · ${s.hubAddress}` : ''}`,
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
      if (info?.hubLatitude == null || info?.hubLongitude == null) return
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
      if (o.shippingLatitude == null || o.shippingLongitude == null) return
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

  // Tự động chọn điểm đầu tiên chưa hoàn thành khi danh sách thay đổi
  useEffect(() => {
    if (richStops.length === 0) return
    const nextIdx = richStops.findIndex((s) => !s.point.done)
    setActiveIndex((prev) => {
      if (prev < richStops.length && !richStops[prev]?.point.done) return prev
      return nextIdx >= 0 ? nextIdx : 0
    })
  }, [richStops])

  const safeIndex = richStops.length > 0 ? Math.min(activeIndex, richStops.length - 1) : 0
  const currentStop = richStops[safeIndex] ?? null

  const vehiclePos: LatLng | null =
    demoPos ??
    (fakeGpsActive && fakeCoords ? { lat: fakeCoords.latitude, lng: fakeCoords.longitude } : null) ??
    (gps.position ? { lat: gps.position.latitude, lng: gps.position.longitude } : null)

  const mapPoints: CampaignStopPoint[] = useMemo(
    () =>
      richStops.map((s, idx) => ({
        ...s.point,
        active: idx === safeIndex,
      })),
    [richStops, safeIndex],
  )

  const mapState = useMemo(
    () => ({
      stops: mapPoints,
      shipper: vehiclePos,
      heading: demoHeading,
      activeIndex: safeIndex,
      demoRoute,
      follow: follow && !!vehiclePos,
      recenter,
    }),
    [mapPoints, vehiclePos, demoHeading, safeIndex, demoRoute, follow, recenter],
  )

  const onMapEvent = (e: CampaignMapEvent) => {
    if (e.type === 'userMoved') setFollow(false)
    if (e.type === 'error') setMapError(e.message)
    if (e.type === 'selectStop') {
      setActiveIndex(e.index)
    }
  }

  const isLoading =
    mode === 'trip'
      ? (hubTrips.mine.isPending || hubTrips.open.isPending) && !trip
      : mine.isPending && richStops.length === 0

  const onBack = () => (router.canGoBack() ? router.back() : router.replace('/shipper/campaign-orders' as any))
  const onError = (e: unknown) => showToast(getErrorMessage(e, 'Thao tác chưa thành công.'))

  const runTripAct = async (kind: 'accept' | 'decline' | 'release', okText: string) => {
    if (!trip) return
    setPendingTripAct(kind)
    try {
      await tripAct.mutateAsync({ id: trip.tripId, kind })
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
            {(() => {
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
                    {arrived && nextStop && (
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
              if (!vehiclePos) return null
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
                disabled={safeIndex >= richStops.length - 1}
                className={cn(
                  'flex-row items-center gap-1 rounded-xl border border-line px-2.5 py-1.5',
                  safeIndex >= richStops.length - 1 && 'opacity-40',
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

            {/* Nút thao tác thật ngay trên Map */}
            {currentStop.meta.kind === 'SITE' && (
              <SiteStopActions
                trip={currentStop.meta.trip}
                pendingAct={pendingTripAct}
                starting={startTrip.isPending}
                onTripAct={runTripAct}
                onOpenCrates={() => {
                  loadBoxes.reset()
                  setCheckingCrates(true)
                }}
                onStartTrip={(photoUrl) =>
                  startTrip.mutate(
                    { id: currentStop.meta.kind === 'SITE' ? currentStop.meta.trip.tripId : tripId, photoUrl },
                    { onSuccess: () => showToast('Đã ghi nhận lấy hàng, bắt đầu chạy ra hub.'), onError },
                  )
                }
              />
            )}

            {currentStop.meta.kind === 'TRIP_HUB' && (
              <TripHubStopActions
                trip={currentStop.meta.trip}
                stop={currentStop.meta.stop}
                busy={arriveStop.isPending && arriveStop.variables?.hubId === currentStop.meta.stop.hubId}
                onArrive={(photoUrl) => {
                  if (currentStop.meta.kind !== 'TRIP_HUB' || currentStop.meta.stop.hubId == null) return
                  const { trip: tr, stop: st } = currentStop.meta
                  arriveStop.mutate(
                    { id: tr.tripId, hubId: st.hubId as number, photoUrl },
                    {
                      onSuccess: () => showToast(`Đã giao hàng tới ${st.hubName || 'hub'}.`),
                      onError,
                    },
                  )
                }}
              />
            )}

            {currentStop.meta.kind === 'ORDER_HUB' && (
              <HubPickupGroup
                hub={currentStop.meta.hub}
                ticks={ticks}
                onTick={(id, crates) => setTicks((x) => ({ ...x, [id]: crates }))}
              />
            )}

            {currentStop.meta.kind === 'BUYER' && (
              <View className="gap-2">
                <View className="flex-row items-center justify-between rounded-xl bg-leaf-50 px-3 py-2">
                  <AppText className="text-xs text-ink-muted">
                    {currentStop.meta.order.crateQuantity} thùng × {currentStop.meta.order.crateKg} kg
                  </AppText>
                  <AppText weight="extrabold" className="text-sm text-leaf-800">
                    Thu hộ: {formatVnd(currentStop.meta.order.remainingAmount)}
                  </AppText>
                </View>
                <DeliveringActions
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
              onSelectStop={(idx) => {
                setActiveIndex(idx)
                setRecenter((n) => n + 1)
              }}
              onPositionChange={(pt, h) => {
                setDemoPos(pt)
                setDemoHeading(h)
              }}
              onRouteReady={setDemoRoute}
            />
          </ScrollView>
        </SafeAreaView>
      )}

      {checkingCrates && trip && (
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
          action={<Button title="Xong" onPress={() => setCheckingCrates(false)} />}
        />
      )}
    </View>
  )
}

function SiteStopActions({
  trip,
  pendingAct,
  starting,
  onTripAct,
  onOpenCrates,
  onStartTrip,
}: {
  trip: HubTrip
  pendingAct: 'accept' | 'decline' | 'release' | null
  starting: boolean
  onTripAct: (kind: 'accept' | 'decline' | 'release', okText: string) => void
  onOpenCrates: () => void
  onStartTrip: (photoUrl: string) => void
}) {
  const tooEarly = !!trip.pickupDate && new Date(`${String(trip.pickupDate).slice(0, 10)}T00:00:00`).getTime() > Date.now()
  const left = boxesLeft(trip)
  const canLoad = trip.status === 'ACCEPTED' && trip.confirmed && !tooEarly

  if (trip.status === 'OPEN') {
    return (
      <View className="flex-row gap-2">
        <View className="flex-1">
          <Button
            title="Không nhận"
            variant="ghost"
            icon={Ban}
            loading={pendingAct === 'decline'}
            onPress={() => onTripAct('decline', 'Đã bỏ qua chuyến này.')}
          />
        </View>
        <View className="flex-[1.4]">
          <Button
            title="Nhận chuyến"
            icon={CheckCircle2}
            loading={pendingAct === 'accept'}
            onPress={() => onTripAct('accept', 'Đã nhận chuyến.')}
          />
        </View>
      </View>
    )
  }

  if (trip.status === 'ACCEPTED') {
    return (
      <View className="gap-2">
        {!canLoad && <Notice>{tooEarly ? `Lấy hàng từ ngày ${trip.pickupDate}.` : 'Chờ CapNong chốt xe sau khi cân hàng.'}</Notice>}
        {canLoad && left > 0 && (
          <Button title={`Nhận hàng (${trip.boxLoaded ?? 0}/${trip.boxTotal ?? 0} thùng)`} icon={PackageCheck} onPress={onOpenCrates} />
        )}
        {canLoad && left === 0 && (
          <PhotoConfirm
            subtitle="Chụp thùng hàng đã bốc lên xe"
            captureLabel="Chụp ảnh hàng trên xe"
            confirmLabel="Chạy ra hub"
            busy={starting}
            onConfirm={onStartTrip}
          />
        )}
        <Button
          title="Không nhận nữa"
          variant="ghost"
          icon={Undo2}
          loading={pendingAct === 'release'}
          onPress={() => onTripAct('release', 'Đã trả chuyến.')}
        />
      </View>
    )
  }

  return <Notice>Đã lấy hàng tại điểm tập kết. Chuyển sang các chặng Hub để giao hàng.</Notice>
}

function TripHubStopActions({
  trip,
  stop,
  busy,
  onArrive,
}: {
  trip: HubTrip
  stop: HubTripStop
  busy: boolean
  onArrive: (photoUrl: string) => void
}) {
  if (stop.arrivedAt) {
    return (
      <AppText weight="bold" className={`text-xs ${stop.confirmed ? 'text-leaf-700' : 'text-amber-700'}`}>
        {stop.confirmed
          ? `✓ Đã giao tới ${stop.hubName || 'hub'} lúc ${fmtDateTime(stop.arrivedAt)} · Admin đã xác nhận xong`
          : `⏳ Đã giao tới ${stop.hubName || 'hub'} lúc ${fmtDateTime(stop.arrivedAt)} · Chờ admin xác nhận hàng xong`}
      </AppText>
    )
  }
  if (trip.status !== 'IN_TRANSIT' || stop.hubId == null) {
    return <Notice>Chưa tới chặng giao hub (cần lấy hàng & bấm Chạy ra hub tại điểm tập kết trước).</Notice>
  }
  const idx = trip.stops.findIndex((s) => s.hubId === stop.hubId)
  const prevPending = (idx >= 0 ? trip.stops.slice(0, idx) : trip.stops).find((prev) => !prev.arrivedAt || !prev.confirmed)
  if (prevPending) {
    return <Notice>Chờ admin xác nhận hàng xong tại {prevPending.hubName || 'hub trước'} mới được giao tới hub này.</Notice>
  }
  return (
    <PhotoConfirm
      subtitle={`Chụp thùng hàng tại ${stop.hubName || 'hub'}`}
      captureLabel="Chụp ảnh hàng tại hub"
      confirmLabel={`Đã giao tới ${stop.hubName || 'hub'}`}
      busy={busy}
      onConfirm={onArrive}
    />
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
