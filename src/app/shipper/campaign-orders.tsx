import { router } from 'expo-router'
import { ChevronDown, ChevronUp, Map, Navigation, Phone } from 'lucide-react-native'
import { useEffect, useState, type ReactNode } from 'react'
import { Linking, Pressable, RefreshControl, ScrollView, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AppText, Button, ConfirmDialog, ErrorState, Skeleton } from '@/components/ui'
import { BackButton } from '@/features/auth/components'
import { shipperErrorCode, shipperErrorMessage, useBroadcastState, useCurrentPosition } from '@/features/shipper'
import { haversineMeters } from '@/features/tracking/utils/routeResample'
import {
  DeliveringActions,
  groupByHub,
  HubPickupGroup,
  HubRunPicker,
  HubTripCard,
  routeOrder,
  ShipperPreOrderCard,
  useHubTrips,
  useShipperPreOrderAction,
  useShipperPreOrders,
  type CrateTicks,
} from '@/features/campaign'
import { directionsUrl, formatKg, formatVnd } from '@/features/campaign/utils/campaignFormat'
import { useUiStore } from '@/stores'
import { colors } from '@/theme/colors'
import { cn } from '@/utils/helpers'

type Tab = 'trips' | 'pick' | 'orders'

/** Đơn chiến dịch của tài xế (ShipperCampaignOrders bản web), chia 3 tab: xe ra hub, nhận đơn ở hub, đơn đang giữ */
export default function ShipperCampaignOrdersScreen() {
  const { ready, mine } = useShipperPreOrders()
  const hubTrips = useHubTrips()
  const gps = useCurrentPosition()
  const fakeScope = useBroadcastState((s) => s.fakeScope)
  const fakeCoords = useBroadcastState((s) => s.fakeCoords)
  const clearFakeGps = useBroadcastState((s) => s.clearFakeGps)
  const { deliver, fail } = useShipperPreOrderAction()
  const showToast = useUiStore((s) => s.showToast)
  const [refreshing, setRefreshing] = useState(false)
  const [picked, setPicked] = useState<Tab | null>(null)
  const [ticks, setTicks] = useState<CrateTicks>({})
  const [showDeclined, setShowDeclined] = useState(false)
  const [geoPrompt, setGeoPrompt] = useState<{ title: string; message: string; orderId?: number } | null>(null)

  const actionCoords = fakeScope?.kind === 'campaign-orders' && fakeCoords ? fakeCoords : gps.position

  const openOrdersMap = (orderId?: number) =>
    router.push({
      pathname: '/shipper/campaign-map' as any,
      params: orderId ? { mode: 'orders', orderId: String(orderId) } : { mode: 'orders' },
    })

  const handleActionError = (e: unknown, orderId?: number) => {
    const code = shipperErrorCode(e)
    const msg = shipperErrorMessage(e, 'Thao tác thất bại.')
    if (code === 7011) {
      setGeoPrompt({ title: 'Ngoài bán kính cho phép (>500m)', message: msg, orderId })
    } else if (code === 7012) {
      setGeoPrompt({
        title: 'Không xác định được vị trí GPS',
        message: 'Hãy bật GPS trên điện thoại hoặc mở Bản đồ lộ trình dùng Demo Fake GPS để đối soát.',
        orderId,
      })
    } else {
      showToast(msg)
    }
  }
  const all = mine.data ?? []
  // READY chưa lấy khỏi hub; SHIPPING (hoặc đơn cũ READY đã lấy) là đang giao
  const waiting = all.filter((o) => o.status === 'READY' && !o.pickedUpAt)
  const carrying = all.filter((o) => o.status === 'SHIPPING' || (o.status === 'READY' && o.pickedUpAt))
  // Đơn giao thất bại do hàng hỏng/có vấn đề, shipper chưa bấm Đã hoàn hàng tại Hub
  const pendingReturn = all.filter((o) => o.status === 'FAILED' && Boolean(o.returnToHubRequired) && !o.returnedToHubAt && !o.returnHandedOverAt)
  // Shipper đã tới Hub và bấm Đã hoàn hàng, đang chờ Admin Hub xác nhận / từ chối (shipper đã có thể nhận đơn khác)
  const awaitingHubConfirm = all.filter((o) => o.status === 'FAILED' && Boolean(o.returnToHubRequired) && !o.returnedToHubAt && Boolean(o.returnHandedOverAt))
  // Đang giao xếp theo đường ngắn, xuất phát từ hub của đơn đầu tiên
  const first = carrying[0]
  const delivering = routeOrder(
    first?.hubLatitude != null && first?.hubLongitude != null
      ? [Number(first.hubLatitude), Number(first.hubLongitude)]
      : null,
    carrying,
  )
  const done = all
    .filter(
      (o) =>
        o.status === 'DELIVERED' ||
        (o.status === 'FAILED' && (!o.returnToHubRequired || Boolean(o.returnedToHubAt))) ||
        (o.status === 'CANCELLED' && Boolean(o.returnedToHubAt)),
    )
    .slice(0, 10)
  const tripsMine = (hubTrips.mine.data ?? []).filter((t) => t.status !== 'DELIVERED' && t.status !== 'CANCELLED')
  const tripsDone = (hubTrips.mine.data ?? []).filter((t) => t.status === 'DELIVERED').slice(0, 5)
  const tripsOpen = (hubTrips.open.data ?? []).filter((t) => !t.declined)
  const tripsDeclined = (hubTrips.open.data ?? []).filter((t) => t.declined)

  const tabs: { id: Tab; label: string; count: number }[] = [
    { id: 'trips', label: 'Chuyến xe', count: tripsMine.length + tripsOpen.length },
    { id: 'pick', label: 'Nhận đơn', count: ready.data?.length ?? 0 },
    { id: 'orders', label: 'Đơn của tôi', count: waiting.length + delivering.length + pendingReturn.length },
  ]
  // Lần đầu có dữ liệu: mở tab đang có việc của mình trước, sau đó giữ nguyên để không tự nhảy tab
  const auto: Tab =
    waiting.length + delivering.length + pendingReturn.length > 0
      ? 'orders'
      : tripsMine.length + tripsOpen.length > 0
        ? 'trips'
        : 'pick'
  useEffect(() => {
    if (!picked && !mine.isPending && !hubTrips.mine.isPending && !hubTrips.open.isPending) {
      setPicked(auto)
    }
  }, [picked, mine.isPending, hubTrips.mine.isPending, hubTrips.open.isPending, auto])
  const tab = picked ?? auto

  const refresh = async () => {
    setRefreshing(true)
    await Promise.all([ready.refetch(), mine.refetch(), hubTrips.open.refetch(), hubTrips.mine.refetch()])
    setRefreshing(false)
  }

  return (
    <SafeAreaView className="flex-1 bg-paper" edges={['top']}>
      <View className="flex-row items-center gap-2 px-4 py-2">
        <BackButton />
        <AppText weight="extrabold" className="flex-1 text-lg">
          Đơn chiến dịch
        </AppText>
      </View>
      <View className="mx-4 mb-3 flex-row rounded-xl bg-slate-200/70 p-1">
        {tabs.map((t) => {
          const on = tab === t.id
          return (
            <Pressable
              key={t.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => setPicked(t.id)}
              className={cn('min-h-[40px] flex-1 flex-row items-center justify-center gap-1 rounded-lg px-1', on && 'bg-white')}
            >
              <AppText weight="bold" numberOfLines={1} className={cn('shrink text-xs', on ? 'text-leaf-800' : 'text-ink-muted')}>
                {t.label}
              </AppText>
              {t.count > 0 && (
                <View className="h-5 min-w-5 items-center justify-center rounded-full bg-sale px-1">
                  <AppText weight="extrabold" className="text-[11px] text-white">
                    {t.count}
                  </AppText>
                </View>
              )}
            </Pressable>
          )
        })}
      </View>
      <ScrollView
        contentContainerClassName="gap-6 px-4 pb-12"
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.leaf700} colors={[colors.leaf700]} />}
      >
        {tab === 'trips' &&
          (hubTrips.open.isPending || hubTrips.mine.isPending ? (
            <Skeleton className="h-60 rounded-panel" />
          ) : hubTrips.open.isError || hubTrips.mine.isError ? (
            <ErrorState
              onRetry={() => {
                void hubTrips.open.refetch()
                void hubTrips.mine.refetch()
              }}
            />
          ) : (
            <>
              {tripsMine.length + tripsOpen.length === 0 && <Empty text="Chưa có chuyến xe ra hub nào." />}
              {tripsMine.length > 0 && (
                <Group title="Chuyến của bạn">
                  {tripsMine.map((t) => (
                    <HubTripCard key={t.tripId} t={t} gpsPosition={gps.position} />
                  ))}
                </Group>
              )}
              {tripsOpen.length > 0 && (
                <Group title="Đang chờ tài xế">
                  {tripsOpen.map((t) => (
                    <HubTripCard key={t.tripId} t={t} gpsPosition={gps.position} />
                  ))}
                </Group>
              )}
              {tripsDeclined.length > 0 && (
                <View className="gap-3">
                  <Pressable accessibilityRole="button" accessibilityState={{ expanded: showDeclined }} onPress={() => setShowDeclined((x) => !x)} className="flex-row items-center gap-1.5 py-1">
                    <AppText weight="bold" className="flex-1 text-sm text-ink-muted">
                      Chuyến bạn không nhận ({tripsDeclined.length})
                    </AppText>
                    {showDeclined ? <ChevronUp size={18} color={colors.inkMuted} /> : <ChevronDown size={18} color={colors.inkMuted} />}
                  </Pressable>
                  {showDeclined && tripsDeclined.map((t) => <HubTripCard key={t.tripId} t={t} gpsPosition={gps.position} />)}
                </View>
              )}
              {tripsDone.length > 0 && (
                <Group title="Đã giao tới hub">
                  <History
                    rows={tripsDone.map((t) => ({
                      key: t.tripId,
                      title: `Xe ${t.tripNo} · ${t.campaignTitle}`,
                      note: `${formatKg(t.totalKg)} · cước +${formatVnd(t.netAmount)}`,
                    }))}
                  />
                </Group>
              )}
            </>
          ))}

        {tab === 'pick' &&
          (ready.isPending ? (
            <Skeleton className="h-60 rounded-panel" />
          ) : ready.isError ? (
            <ErrorState onRetry={() => void ready.refetch()} />
          ) : (ready.data?.length ?? 0) === 0 ? (
            <Empty text="Chưa có đơn nào. Đơn chỉ hiện sau khi hub xác nhận đã nhận hàng." />
          ) : (
            <HubRunPicker orders={ready.data ?? []} onAccepted={() => setPicked('orders')} />
          ))}

        {tab === 'orders' &&
          (mine.isPending ? (
            <Skeleton className="h-60 rounded-panel" />
          ) : mine.isError ? (
            <ErrorState onRetry={() => void mine.refetch()} />
          ) : (
            <>
              {waiting.length + delivering.length + pendingReturn.length + awaitingHubConfirm.length === 0 && (
                <Empty text="Bạn chưa giữ đơn nào. Qua tab Nhận đơn để chọn." />
              )}
              {fakeScope?.kind === 'campaign-orders' && fakeCoords != null && (
                <View className="flex-row items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2">
                  <AppText weight="bold" className="flex-1 text-xs text-amber-900">
                    ⚡ Đang dùng GPS giả lập trên bản đồ tuyến
                  </AppText>
                  <Pressable
                    onPress={() => {
                      clearFakeGps()
                      showToast('Đã tắt GPS giả lập, quay lại dùng GPS thật.')
                    }}
                    className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 active:bg-amber-100"
                  >
                    <AppText weight="bold" className="text-[11px] text-amber-900">
                      Tắt GPS giả
                    </AppText>
                  </Pressable>
                </View>
              )}
              {waiting.length + delivering.length + pendingReturn.length > 0 && (
                <Button
                  title={
                    waiting.length + delivering.length > 0
                      ? `Xem bản đồ lộ trình (${waiting.length + delivering.length + pendingReturn.length} đơn)`
                      : `Xem bản đồ hoàn hàng về Hub (${pendingReturn.length} đơn)`
                  }
                  variant="outline"
                  icon={Map}
                  onPress={() => router.push({ pathname: '/shipper/campaign-map' as any, params: { mode: 'orders' } })}
                />
              )}
              {waiting.length > 0 && (
                <Group title="Cần lấy ở hub">
                  {groupByHub(waiting).map((hub) => {
                    const hubDist =
                      actionCoords && hub.point
                        ? Math.round(
                            haversineMeters(
                              { lat: actionCoords.latitude, lng: actionCoords.longitude },
                              { lat: hub.point[0], lng: hub.point[1] },
                            ),
                          )
                        : null
                    return (
                      <HubPickupGroup
                        key={hub.hubId}
                        hub={hub}
                        ticks={ticks}
                        actionCoords={actionCoords}
                        distanceMeters={hubDist}
                        onOpenMap={() => openOrdersMap()}
                        onGeofenceError={(e) => handleActionError(e)}
                        onTick={(id, crates) => setTicks((x) => ({ ...x, [id]: crates }))}
                      />
                    )
                  })}
                </Group>
              )}
              {delivering.length > 0 && (
                <Group title="Đang giao · theo thứ tự nên đi">
                  {delivering.map((o) => {
                    const buyerDist =
                      actionCoords && o.shippingLatitude != null && o.shippingLongitude != null
                        ? Math.round(
                            haversineMeters(
                              { lat: actionCoords.latitude, lng: actionCoords.longitude },
                              { lat: Number(o.shippingLatitude), lng: Number(o.shippingLongitude) },
                            ),
                          )
                        : null
                    return (
                      <ShipperPreOrderCard
                        key={o.preOrderId}
                        o={o}
                        onOpenMap={() => openOrdersMap(o.preOrderId)}
                        action={
                          <DeliveringActions
                            o={o}
                            distanceMeters={buyerDist}
                            busy={(deliver.isPending && deliver.variables?.id === o.preOrderId) || (fail.isPending && fail.variables?.id === o.preOrderId)}
                          onDeliver={(pod) =>
                            deliver.mutate(
                              {
                                id: o.preOrderId,
                                pod,
                                latitude: actionCoords?.latitude,
                                longitude: actionCoords?.longitude,
                              },
                              {
                                onError: (e) => handleActionError(e, o.preOrderId),
                                onSuccess: () => {
                                  const remainingAfter = waiting.length + delivering.filter((d) => d.preOrderId !== o.preOrderId).length
                                  if (remainingAfter === 0 && fakeScope?.kind === 'campaign-orders') clearFakeGps()
                                  showToast('Đã giao xong đơn.')
                                },
                              },
                            )
                          }
                          onFail={({ reason, podImageUrl, damagedReturn }) =>
                            fail.mutate(
                              {
                                id: o.preOrderId,
                                reason,
                                podImageUrl,
                                damagedReturn,
                                latitude: actionCoords?.latitude,
                                longitude: actionCoords?.longitude,
                              },
                              {
                                onError: (e) => handleActionError(e, o.preOrderId),
                                onSuccess: () => {
                                  const remainingAfter =
                                    waiting.length +
                                    delivering.filter((d) => d.preOrderId !== o.preOrderId).length +
                                    pendingReturn.length +
                                    (damagedReturn ? 1 : 0)
                                  if (remainingAfter === 0 && fakeScope?.kind === 'campaign-orders') clearFakeGps()
                                  showToast(
                                    damagedReturn
                                      ? 'Đã báo hàng hỏng. Mang hàng hoàn về Hub để giải phóng ký quỹ COD.'
                                      : 'Đã báo giao thất bại.',
                                  )
                                },
                              },
                            )
                          }
                        />
                      }
                    />
                    )
                  })}
                </Group>
              )}
              {pendingReturn.length > 0 && (
                <Group title="Cần hoàn hàng hỏng về Hub">
                  {pendingReturn.map((o) => {
                    const returnDestName = o.hubName || o.collectionSiteName || 'Hub / điểm tập kết'
                    const returnDestAddress = o.hubAddress || o.collectionSiteAddress || ''
                    const dirUrl = directionsUrl(o.hubLatitude, o.hubLongitude, returnDestAddress)
                    return (
                      <View key={o.preOrderId} className="gap-2.5 rounded-panel border border-rose-200 bg-rose-50/70 p-4">
                        <View className="flex-row items-start justify-between gap-2">
                          <View className="min-w-0 flex-1 gap-0.5">
                            <AppText weight="extrabold" className="text-sm text-rose-900">
                              {o.code} · {o.recipientName}
                            </AppText>
                            {!!o.failReason && (
                              <AppText className="text-xs text-rose-800">Lý do: {o.failReason}</AppText>
                            )}
                            {!!o.returnRejectedNote && (
                              <AppText weight="bold" className="text-xs text-sale">
                                Admin Hub từ chối lần trước: {o.returnRejectedNote}
                              </AppText>
                            )}
                          </View>
                          <View className="rounded-full bg-rose-600 px-2.5 py-0.5">
                            <AppText weight="bold" className="text-[11px] text-white">
                              Chờ hoàn Hub
                            </AppText>
                          </View>
                        </View>
                        <View className="gap-1 rounded-xl border border-rose-200/80 bg-white px-3 py-2">
                          <AppText weight="bold" className="text-xs text-ink">
                            Mang trả về: {returnDestName}
                          </AppText>
                          {!!returnDestAddress && (
                            <AppText className="text-xs text-ink-muted">{returnDestAddress}</AppText>
                          )}
                          {Number(o.codReservedAmount ?? 0) > 0 && (
                            <AppText weight="semibold" className="text-xs text-amber-800">
                              Đang giữ ký quỹ COD {formatVnd(o.codReservedAmount)} cho tới khi Hub xác nhận nhận lại hàng.
                            </AppText>
                          )}
                        </View>
                        <View className="flex-row gap-2">
                          <Pressable
                            onPress={() => openOrdersMap(o.preOrderId)}
                            accessibilityRole="button"
                            className="h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl bg-leaf-700 px-3 active:opacity-85"
                          >
                            <Map size={15} color={colors.white} />
                            <AppText weight="bold" numberOfLines={1} className="text-sm text-white">
                              Bản đồ về Hub
                            </AppText>
                          </Pressable>
                          {!!o.hubPhone && (
                            <Pressable
                              onPress={() => void Linking.openURL(`tel:${o.hubPhone}`)}
                              accessibilityRole="button"
                              className="h-11 flex-row items-center justify-center gap-1.5 rounded-xl border border-leaf-200 bg-white px-3 active:bg-leaf-50"
                            >
                              <Phone size={15} color={colors.leaf700} />
                              <AppText weight="bold" numberOfLines={1} className="text-sm text-leaf-700">
                                Gọi Hub
                              </AppText>
                            </Pressable>
                          )}
                          {!!dirUrl && (
                            <Pressable
                              onPress={() => void Linking.openURL(dirUrl)}
                              accessibilityRole="button"
                              className="h-11 flex-row items-center justify-center gap-1.5 rounded-xl border border-line bg-white px-3 active:bg-paper"
                            >
                              <Navigation size={15} color={colors.ink} />
                              <AppText weight="bold" numberOfLines={1} className="text-sm text-ink">
                                Chỉ đường
                              </AppText>
                            </Pressable>
                          )}
                        </View>
                      </View>
                    )
                  })}
                </Group>
              )}
              {awaitingHubConfirm.length > 0 && (
                <Group title="Đang chờ Admin Hub xác nhận hoàn hàng">
                  {awaitingHubConfirm.map((o) => (
                    <View key={o.preOrderId} className="gap-1.5 rounded-panel border border-amber-200 bg-amber-50/70 p-4">
                      <View className="flex-row items-start justify-between gap-2">
                        <AppText weight="extrabold" className="flex-1 text-sm text-amber-950">
                          {o.code} · {o.recipientName}
                        </AppText>
                        <View className="rounded-full bg-amber-600 px-2.5 py-0.5">
                          <AppText weight="bold" className="text-[11px] text-white">
                            Chờ Hub xác nhận
                          </AppText>
                        </View>
                      </View>
                      <AppText className="text-xs text-amber-900">
                        Đã bàn giao về {o.hubName || o.collectionSiteName || 'Hub'}. Bạn đã có thể qua tab Nhận đơn để nhận đơn chiến dịch khác; ký quỹ COD và cước chiều về sẽ tự động cập nhật sau khi Admin Hub xác nhận.
                      </AppText>
                    </View>
                  ))}
                </Group>
              )}
              {done.length > 0 && (
                <Group title="Đã xử lý gần đây">
                  <History
                    rows={done.map((o) => {
                      const returnedHub = o.status === 'CANCELLED' && Boolean(o.returnedToHubAt)
                      return {
                        key: o.preOrderId,
                        title: `${o.code} · ${o.recipientName}`,
                        note: `${
                          o.status === 'DELIVERED'
                            ? `Đã giao · thu ${formatVnd(o.remainingAmount)}`
                            : returnedHub
                              ? `Đã hoàn về Hub${o.failReason ? `: ${o.failReason}` : ''}`
                              : `Thất bại${o.failReason ? `: ${o.failReason}` : ''}`
                        }${Number(o.shipperIncomeAmount ?? 0) > 0 ? ` · cước +${formatVnd(o.shipperIncomeAmount)}` : ''}`,
                        bad: o.status !== 'DELIVERED' && !returnedHub,
                      }
                    })}
                  />
                </Group>
              )}
            </>
          ))}
      </ScrollView>

      <ConfirmDialog
        visible={geoPrompt != null}
        title={geoPrompt?.title ?? ''}
        message={geoPrompt?.message}
        confirmLabel="Mở bản đồ lộ trình"
        cancelLabel="Đã hiểu"
        onConfirm={() => {
          const targetId = geoPrompt?.orderId
          setGeoPrompt(null)
          openOrdersMap(targetId)
        }}
        onCancel={() => setGeoPrompt(null)}
      />
    </SafeAreaView>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-3">
      <AppText accessibilityRole="header" weight="extrabold" className="text-sm text-ink-muted">
        {title}
      </AppText>
      {children}
    </View>
  )
}

function Empty({ text }: { text: string }) {
  return (
    <View className="rounded-2xl border border-dashed border-line bg-white p-6">
      <AppText className="text-center text-sm text-ink-subtle">{text}</AppText>
    </View>
  )
}

function History({ rows }: { rows: { key: number; title: string; note: string; bad?: boolean }[] }) {
  return (
    <View className="rounded-2xl border border-line bg-white">
      {rows.map((r, i) => (
        <View key={r.key} className={cn('gap-0.5 px-4 py-3', i > 0 && 'border-t border-line')}>
          <AppText weight="bold" className="text-sm">
            {r.title}
          </AppText>
          <AppText weight="bold" className={cn('text-xs', r.bad ? 'text-sale' : 'text-leaf-700')}>
            {r.note}
          </AppText>
        </View>
      ))}
    </View>
  )
}
