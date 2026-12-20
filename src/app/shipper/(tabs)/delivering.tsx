import { router, useLocalSearchParams } from 'expo-router'
import { ChevronRight, CircleCheck, CircleX, Map, Navigation, PackageCheck, Phone, Search, Truck, X } from 'lucide-react-native'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Linking, Pressable, RefreshControl, ScrollView, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AppText, Button, ConfirmDialog, EmptyState, ErrorState, Skeleton } from '@/components/ui'
import { HubTripCard, ShipperPreOrderCard, useMyHubTrips, useMyShipperPreOrders } from '@/features/campaign'
import { NotificationBellButton } from '@/features/notification'
import { orderIdOf } from '@/features/order/utils/orderStatus'
import { PickupCodeTag } from '@/features/order/components/PickupCodeTag'
import { money } from '@/features/product'
import {
  CampaignHistoryDetailSheet,
  codToCollect,
  CompletedCampaignOrderCard,
  CompletedHubTripCard,
  DeliveryResultSheet,
  directionsUrl,
  isCod,
  isFinishedDelivery,
  RETURN_TRIP_ID_OFFSET,
  wasDelivered,
  isExecutingHubTrip,
  isPaidTrip,
  itemsSummary,
  netShipperFee,
  ShipperOrderCard,
  ShipperReturnActions,
  ShipperReturnCard,
  shipperErrorCode,
  shipperErrorMessage,
  useActiveOrders,
  useBroadcastState,
  useCurrentPosition,
  useDeliveryAction,
  useShipperHistory,
  useShipperMyReturns,
  workDate,
  type BroadcastState,
  type CampaignHistoryTarget,
  type DeliveryAction,
  type DeliveryProof,
} from '@/features/shipper'
import { useUiStore } from '@/stores'
import { colors } from '@/theme/colors'
import { fontFamily } from '@/theme/fonts'
import type { OrderResponse } from '@/types/order.types'
import { cn } from '@/utils/helpers'

const ASK: Record<DeliveryAction, { title: string; confirm: string; done: string }> = {
  pickup: { title: 'Đối soát mã đơn', confirm: 'Xác nhận đã lấy hàng', done: 'Đã lấy hàng. Giao cho khách nhé!' },
  deliver: {
    title: 'Đã giao cho khách?',
    confirm: 'Giao thành công',
    done: 'Giao thành công! Cước giao đã được cộng thẳng vào số dư khả dụng của bạn.',
  },
  fail: {
    title: 'Báo giao thất bại?',
    confirm: 'Báo thất bại',
    done: 'Đã báo giao thất bại.',
  },
  return_shop: {
    title: 'Trả hàng về nhà vườn',
    confirm: 'Đã trả hàng',
    done: 'Đã bàn giao hàng hoàn về nhà vườn thành công!',
  },
}

const HISTORY_FILTERS: { key: 'ALL' | 'DELIVERED' | 'RETURN' | 'FAILED'; label: string }[] = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'DELIVERED', label: 'Đã giao' },
  { key: 'RETURN', label: 'Hoàn hàng' },
  { key: 'FAILED', label: 'Thất bại' },
]

/** Đơn đang giao và lịch sử đã giao (cả đơn thường và đơn hoàn trả), chuyển từ tab Đang giao. */
export default function ShipperDelivering() {
  const params = useLocalSearchParams<{ tab?: string }>()
  const [subTab, setSubTab] = useState<'active' | 'history'>(params.tab === 'history' ? 'history' : 'active')
  const [historyFilter, setHistoryFilter] = useState<'ALL' | 'DELIVERED' | 'RETURN' | 'FAILED'>('ALL')
  const [historyQuery, setHistoryQuery] = useState('')

  useEffect(() => {
    if (params.tab === 'history') setSubTab('history')
    else if (params.tab === 'active') setSubTab('active')
  }, [params.tab])

  const active = useActiveOrders()
  const history = useShipperHistory()
  const returns = useShipperMyReturns()
  const hubTrips = useMyHubTrips()
  const campaignOrders = useMyShipperPreOrders()
  const gps = useCurrentPosition()
  const act = useDeliveryAction()

  const sharing = useBroadcastState((s) => s.state)
  const hubTripSharing = useBroadcastState((s) => s.hubTripState)
  const preOrderSharing = useBroadcastState((s) => s.preOrderState)
  const showToast = useUiStore((s) => s.showToast)
  const [ask, setAsk] = useState<{ order: OrderResponse; action: DeliveryAction } | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [preparing, setPreparing] = useState(false)
  const submittingRef = useRef(false)
  const [geoPrompt, setGeoPrompt] = useState<{ orderId: number; title: string; message: string } | null>(null)
  const [campaignHistoryDetail, setCampaignHistoryDetail] = useState<CampaignHistoryTarget | null>(null)

  const run = async (proof?: DeliveryProof) => {
    if (!ask || submittingRef.current) return
    submittingRef.current = true
    setPreparing(true)
    setSubmitError(null)
    const { order, action } = ask
    const orderId = orderIdOf(order)
    const { fakeScope, fakeCoords } = useBroadcastState.getState()
    let actionCoords = fakeScope?.kind === 'order' && fakeCoords ? fakeCoords : gps.position
    if (!actionCoords) {
      try {
        actionCoords = (await gps.refresh()) ?? null
      } catch {
        actionCoords = null
      }
    }
    setPreparing(false)
    act.mutate(
      {
        orderId,
        action,
        proof,
        coords: actionCoords,
      },
      {
        onSuccess: () => {
          submittingRef.current = false
          setAsk(null)
          showToast(ASK[action].done)
        },
        onError: (e) => {
          submittingRef.current = false
          const code = shipperErrorCode(e)
          const msg = shipperErrorMessage(e, 'Chưa cập nhật được đơn, thử lại nhé.')
          if (code === 7011) {
            setAsk(null)
            setGeoPrompt({
              orderId,
              title: 'Ngoài bán kính cho phép (>500m)',
              message: msg,
            })
          } else if (code === 7012) {
            setAsk(null)
            setGeoPrompt({
              orderId,
              title: 'Không xác định được vị trí GPS',
              message: 'Vui lòng bật GPS trên điện thoại, hoặc mở Bản đồ dùng Demo Fake GPS để đối soát.',
            })
          } else {
            setSubmitError(msg)
          }
        },
      },
    )
  }

  const list = active.data ?? []
  const returnList = (returns.data ?? []).filter(
    (r) => r.status === 'RETURN_SHIPPING' || r.status === 'RETURN_PICKED_UP',
  )
  const activeHubTrips = (hubTrips.data ?? []).filter((t) => t.status !== 'DELIVERED' && t.status !== 'CANCELLED')
  const doneHubTrips = useMemo(() => (hubTrips.data ?? []).filter((t) => t.status === 'DELIVERED'), [hubTrips.data])
  const activeCampaignOrders = (campaignOrders.data ?? []).filter(
    (o) =>
      o.status === 'READY' ||
      o.status === 'SHIPPING' ||
      (o.status === 'FAILED' && Boolean(o.returnToHubRequired) && !o.returnedToHubAt),
  )
  const doneCampaignOrders = useMemo(
    () =>
      (campaignOrders.data ?? []).filter(
        (o) =>
          o.status === 'DELIVERED' ||
          (o.status === 'FAILED' && (!o.returnToHubRequired || Boolean(o.returnedToHubAt))) ||
          (o.status === 'CANCELLED' && Boolean(o.returnedToHubAt)),
      ),
    [campaignOrders.data],
  )
  const historyOrders = useMemo(() => {
    // Gồm cả đơn đã giao rồi bị yêu cầu hoàn (REFUND_REQUESTED/REFUNDED): chuyến giao gốc vẫn là một chuyến đã xong
    const forwardDone = (history.data ?? []).filter(isFinishedDelivery)
    const returnDone: OrderResponse[] = (returns.data ?? [])
      .filter((r) => ['COMPLETED', 'RETURN_DELIVERED', 'RETURN_FAILED', 'DISPUTED'].includes(r.status))
      .map((r) => ({
        // Id riêng để dòng đơn hoàn không trùng với dòng đơn gốc cùng orderId
        id: RETURN_TRIP_ID_OFFSET + r.id,
        orderId: r.orderId,
        status: r.status === 'RETURN_FAILED' || r.status === 'DISPUTED' ? 'FAILED' : 'COMPLETED',
        recipientName: r.buyerName || 'Khách hàng',
        recipientPhone: r.buyerPhone || '',
        shippingAddress: r.buyerAddress || '',
        paymentMethod: r.shippingPaymentMethod || 'WALLET',
        note: `__RETURN__:${r.id}:${r.status}`,
        totalAmount: Number(r.refundAmount ?? 0),
        shippingFee: Number(r.returnShippingFee ?? 0),
        shopName: r.shopName,
        createdAt: r.createdAt,
        deliveredAt: r.returnedAt || r.updatedAt || r.createdAt,
        items: [{ productName: r.productName, quantity: r.quantity ?? 1, unitPrice: Number(r.unitPrice ?? 0) }],
      }))
    return [...forwardDone, ...returnDone].sort(
      (a, b) => (workDate(b)?.getTime() ?? 0) - (workDate(a)?.getTime() ?? 0),
    )
  }, [history.data, returns.data])

  const filteredHistory = useMemo(() => {
    const q = historyQuery.trim().toLowerCase().replace(/^#/, '')
    return historyOrders.filter((o) => {
      const isReturnReq = Boolean(o.note?.startsWith('__RETURN__:'))
      const isReturnToShop = o.status === 'RETURNED_TO_SHOP' || (o.status === 'FAILED' && Boolean(o.shipperPaidAt || o.returnConfirmedAt))
      const isReturnAny = isReturnReq || isReturnToShop
      const ok = wasDelivered(o) && !isReturnReq

      if (historyFilter === 'DELIVERED' && !ok) return false
      if (historyFilter === 'RETURN' && !isReturnAny) return false
      if (historyFilter === 'FAILED' && (ok || isReturnAny)) return false

      if (!q) return true
      const idStr = String(isReturnReq ? o.note!.split(':')[1] : orderIdOf(o))
      const buyer = (o.recipientName || o.buyerName || '').toLowerCase()
      const shop = (o.shopName || '').toLowerCase()
      return idStr.includes(q) || buyer.includes(q) || shop.includes(q)
    })
  }, [historyOrders, historyFilter, historyQuery])

  const filteredDoneHubTrips = useMemo(() => {
    if (historyFilter === 'RETURN' || historyFilter === 'FAILED') return []
    const q = historyQuery.trim().toLowerCase().replace(/^#/, '')
    if (!q) return doneHubTrips
    return doneHubTrips.filter(
      (t) =>
        String(t.tripNo ?? '').toLowerCase().includes(q) ||
        (t.campaignTitle ?? '').toLowerCase().includes(q) ||
        (t.collectionSiteName ?? '').toLowerCase().includes(q),
    )
  }, [doneHubTrips, historyFilter, historyQuery])

  const filteredDoneCampaignOrders = useMemo(() => {
    const q = historyQuery.trim().toLowerCase().replace(/^#/, '')
    return doneCampaignOrders.filter((o) => {
      const ok = o.status === 'DELIVERED'
      if (historyFilter === 'DELIVERED' && !ok) return false
      if (historyFilter === 'RETURN') return false
      if (historyFilter === 'FAILED' && ok) return false
      if (!q) return true
      return (
        String(o.code ?? o.preOrderId ?? '').toLowerCase().includes(q) ||
        (o.recipientName ?? '').toLowerCase().includes(q) ||
        (o.sourceShopName ?? '').toLowerCase().includes(q)
      )
    })
  }, [doneCampaignOrders, historyFilter, historyQuery])

  const isPending =
    subTab === 'active'
      ? active.isPending || returns.isPending || hubTrips.isPending || campaignOrders.isPending
      : history.isPending || returns.isPending || hubTrips.isPending || campaignOrders.isPending
  const activeCount = list.length + returnList.length + activeHubTrips.length + activeCampaignOrders.length
  const isEmpty = activeCount === 0
  const isError =
    subTab === 'active'
      ? isEmpty && (active.isError || returns.isError || hubTrips.isError || campaignOrders.isError)
      : history.isError && returns.isError

  const refreshAll = () => {
    void active.refetch()
    void returns.refetch()
    void history.refetch()
    void hubTrips.refetch()
    void campaignOrders.refetch()
  }

  return (
    <SafeAreaView className="flex-1 bg-paper" edges={['top']}>
      <View className="gap-3 border-b border-line px-4 pb-3 pt-2">
        <View className="flex-row items-center justify-between">
          <View className="flex-1">
            <AppText accessibilityRole="header" weight="extrabold" className="text-2xl">
              Đang giao
            </AppText>
            <AppText className="text-xs text-ink-muted">Mỗi lần nhận một nhiệm vụ, giao xong mới nhận tiếp</AppText>
          </View>
          <NotificationBellButton role="shipper" variant="default" size={18} />
        </View>

        <View className="flex-row rounded-xl bg-slate-200/70 p-1">
          <Pressable
            onPress={() => setSubTab('active')}
            className={cn('flex-1 items-center rounded-lg py-2', subTab === 'active' && 'bg-white shadow-sm')}
          >
            <AppText
              weight={subTab === 'active' ? 'bold' : 'regular'}
              className={cn('text-xs', subTab === 'active' ? 'text-leaf-800' : 'text-ink-muted')}
            >
              Đang thực hiện ({activeCount})
            </AppText>
          </Pressable>
          <Pressable
            onPress={() => setSubTab('history')}
            className={cn('flex-1 items-center rounded-lg py-2', subTab === 'history' && 'bg-white shadow-sm')}
          >
            <AppText
              weight={subTab === 'history' ? 'bold' : 'regular'}
              className={cn('text-xs', subTab === 'history' ? 'text-leaf-800' : 'text-ink-muted')}
            >
              Đã giao / Lịch sử ({historyOrders.length + doneHubTrips.length + doneCampaignOrders.length})
            </AppText>
          </Pressable>
        </View>
      </View>
      <ScrollView
        contentContainerClassName="gap-4 p-4 pb-8"
        refreshControl={
          <RefreshControl
            refreshing={
              active.isRefetching ||
              returns.isRefetching ||
              history.isRefetching ||
              hubTrips.isRefetching ||
              campaignOrders.isRefetching
            }
            onRefresh={refreshAll}
            tintColor={colors.leaf700}
            colors={[colors.leaf700]}
          />
        }
      >
        {isPending ? (
          <Skeleton className="h-80 rounded-panel" />
        ) : isError ? (
          <ErrorState onRetry={refreshAll} />
        ) : subTab === 'history' ? (
          <View className="gap-3">
            <View className="flex-row items-center gap-2 rounded-xl border border-line bg-white px-3 py-2">
              <Search size={16} color={colors.inkMuted} />
              <TextInput
                placeholder="Tìm mã đơn #123, tên khách, nhà vườn..."
                value={historyQuery}
                onChangeText={setHistoryQuery}
                className="flex-1 p-0 text-sm text-ink"
                style={{ fontFamily: fontFamily.regular }}
                placeholderTextColor={colors.inkSubtle}
              />
              {Boolean(historyQuery) && (
                <Pressable onPress={() => setHistoryQuery('')} hitSlop={8}>
                  <X size={16} color={colors.inkMuted} />
                </Pressable>
              )}
            </View>

            <View className="flex-row flex-wrap gap-2">
              {HISTORY_FILTERS.map((f) => {
                const activeChip = historyFilter === f.key
                return (
                  <Pressable
                    key={f.key}
                    onPress={() => setHistoryFilter(f.key)}
                    className={cn(
                      'rounded-full border px-3 py-1.5',
                      activeChip ? 'border-leaf-700 bg-leaf-700' : 'border-line bg-white',
                    )}
                  >
                    <AppText weight="bold" className={cn('text-xs', activeChip ? 'text-white' : 'text-ink-muted')}>
                      {f.label}
                    </AppText>
                  </Pressable>
                )
              })}
            </View>

            {filteredHistory.length === 0 && filteredDoneHubTrips.length === 0 && filteredDoneCampaignOrders.length === 0 ? (
              <EmptyState
                icon={<Truck size={30} color={colors.leaf600} />}
                title="Chưa có đơn nào trong mục này"
                description="Các đơn đã giao thành công, hoàn về nhà vườn hoặc hoàn trả sẽ hiển thị tại đây."
              />
            ) : (
              <View className="gap-3">
                {filteredDoneHubTrips.map((t) => (
                  <CompletedHubTripCard
                    key={`done-trip-${t.tripId}`}
                    trip={t}
                    onPress={() => setCampaignHistoryDetail({ kind: 'trip', trip: t })}
                  />
                ))}
                {filteredDoneCampaignOrders.map((o) => (
                  <CompletedCampaignOrderCard
                    key={`done-camp-${o.preOrderId}`}
                    order={o}
                    onPress={() => setCampaignHistoryDetail({ kind: 'order', order: o })}
                  />
                ))}
                {filteredHistory.map((o) => (
                  <CompletedTripCard key={`${o.note ?? 'ord'}-${orderIdOf(o)}`} order={o} />
                ))}
              </View>
            )}
          </View>
        ) : isEmpty ? (
          <EmptyState
            icon={<Truck size={30} color={colors.leaf600} />}
            title="Chưa có đơn đang giao"
            description="Bật nhận đơn ở tab Đơn mới và chọn một đơn gần bạn."
            action={<Button title="Xem đơn mới" onPress={() => router.navigate('/shipper')} className="min-h-[48px]" />}
          />
        ) : (
          <>
            {/* Chuyến xe tải chở hàng chiến dịch ra Hub */}
            {activeHubTrips.length > 0 && (
              <View className="gap-3">
                <View className="flex-row items-center justify-between gap-2">
                  <AppText weight="extrabold" className="text-sm text-ink">
                    Chuyến chở hàng chiến dịch ra hub ({activeHubTrips.length})
                  </AppText>
                  {activeHubTrips.some(isExecutingHubTrip) && <SharingChip state={hubTripSharing} labels={HUB_TRIP_SHARING} />}
                </View>
                {activeHubTrips.map((t) => (
                  <HubTripCard key={`hub-trip-${t.tripId}`} t={t} gpsPosition={gps.position} />
                ))}
              </View>
            )}

            {/* Đơn chiến dịch giao lẻ từ Hub */}
            {activeCampaignOrders.length > 0 && (
              <View className="gap-3">
                <View className="flex-row flex-wrap items-center justify-between gap-2">
                  <AppText weight="extrabold" className="text-sm text-ink">
                    Đơn chiến dịch giao tại nhà ({activeCampaignOrders.length})
                  </AppText>
                  <View className="flex-row items-center gap-1.5">
                    <Pressable
                      onPress={() => router.push({ pathname: '/shipper/campaign-map' as any, params: { mode: 'orders' } })}
                      className="flex-row items-center gap-1 rounded-lg border border-leaf-300 bg-white px-2.5 py-1 active:bg-leaf-50"
                    >
                      <Map size={13} color={colors.leaf700} />
                      <AppText weight="bold" className="text-xs text-leaf-800">
                        Bản đồ lộ trình
                      </AppText>
                    </Pressable>
                    <Pressable
                      onPress={() => router.push('/shipper/campaign-orders' as any)}
                      className="rounded-lg bg-leaf-100 px-2.5 py-1"
                    >
                      <AppText weight="bold" className="text-xs text-leaf-800">
                        Mở Đơn chiến dịch →
                      </AppText>
                    </Pressable>
                  </View>
                </View>
                <SharingChip state={preOrderSharing} labels={PRE_ORDER_SHARING} />
                {activeCampaignOrders.map((o) => (
                  <ShipperPreOrderCard
                    key={`camp-order-${o.preOrderId}`}
                    o={o}
                    action={
                      <View className="flex-row gap-2">
                        <View className="flex-1">
                          <Button
                            title="Mở bản đồ"
                            icon={Map}
                            lines={1}
                            className="min-h-[44px] px-3"
                            textClassName="text-xs"
                            onPress={() =>
                              router.push({
                                pathname: '/shipper/campaign-map' as any,
                                params: { mode: 'orders', orderId: String(o.preOrderId) },
                              })
                            }
                          />
                        </View>
                        <View className="flex-1">
                          <Button
                            title={
                              o.status === 'FAILED' && o.returnToHubRequired
                                ? 'Hoàn về Hub'
                                : o.status === 'READY' && !o.pickedUpAt
                                  ? 'Kiểm thùng'
                                  : 'Xử lý đơn'
                            }
                            variant="outline"
                            lines={1}
                            className="min-h-[44px] px-3"
                            textClassName="text-xs"
                            onPress={() => router.push('/shipper/campaign-orders' as any)}
                          />
                        </View>
                      </View>
                    }
                  />
                ))}
              </View>
            )}

            {/* Đơn giao hàng thường */}
            {list.map((o) => {
              const picked = o.status === 'PICKED_UP'
              const returning = o.status === 'RETURNING_TO_SHOP'
              return (
                <View key={`order-${orderIdOf(o)}`} className="gap-3">
                  {returning ? (
                    <View className="rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-2.5">
                      <AppText weight="bold" className="text-xs text-amber-900">
                        Đơn giao thất bại · Mang hàng hoàn về Nhà vườn
                      </AppText>
                    </View>
                  ) : (
                    <Stage picked={picked} />
                  )}
                  {!picked && !returning && <PickupCodeTag orderId={orderIdOf(o)} variant="shipper" />}
                  <SharingChip state={sharing} />
                  <ShipperOrderCard
                    order={o}
                    me={gps.position}
                    highlight
                    footer={
                      <View className="gap-2">
                        {/* Hàng 1: Bản đồ & Chỉ đường (50% - 50%) */}
                        <View className="flex-row flex-wrap gap-2">
                          <SmallButton
                            label="Bản đồ"
                            icon={<Map size={15} color={colors.leaf700} />}
                            onPress={() =>
                              router.push({ pathname: '/shipper/tracking/[id]', params: { id: String(orderIdOf(o)) } })
                            }
                          />
                          <SmallButton
                            label="Chỉ đường"
                            icon={<Navigation size={15} color={colors.leaf700} />}
                            onPress={() => {
                              const url = directionsUrl(o)
                              if (url) void Linking.openURL(url)
                              else showToast('Đơn chưa có địa chỉ để chỉ đường.')
                            }}
                          />
                        </View>

                        {/* Hàng 2: Gọi nhà vườn & Gọi khách (50% - 50%) */}
                        <View className="flex-row flex-wrap gap-2">
                          <CallButton label="Gọi nhà vườn" phone={o.shopPhone} />
                          <CallButton label="Gọi khách" phone={o.recipientPhone} />
                        </View>

                        {/* Hàng 3: Thao tác giao hàng (50% - 50% đều 3 hàng) */}
                        {returning ? (
                          <Button
                            title="Đã trả hàng về nhà vườn"
                            icon={PackageCheck}
                            onPress={() => {
                              setSubmitError(null)
                              setAsk({ order: o, action: 'return_shop' })
                            }}
                            className="min-h-[48px] w-full"
                          />
                        ) : picked ? (
                          <View className="flex-row gap-2">
                            <Button
                              title="Thất bại"
                              variant="danger-outline"
                              icon={CircleX}
                              onPress={() => {
                                setSubmitError(null)
                                setAsk({ order: o, action: 'fail' })
                              }}
                              className="min-h-[48px] flex-1 px-2.5"
                              textClassName="text-sm"
                              lines={1}
                            />
                            <Button
                              title="Giao thành công"
                              icon={CircleCheck}
                              onPress={() => {
                                setSubmitError(null)
                                setAsk({ order: o, action: 'deliver' })
                              }}
                              className="min-h-[48px] flex-1 px-2.5"
                              textClassName="text-sm"
                              lines={1}
                            />
                          </View>
                        ) : (
                          <View className="flex-row gap-2">
                            <Button
                              title="Không lấy được"
                              variant="danger-outline"
                              onPress={() => {
                                setSubmitError(null)
                                setAsk({ order: o, action: 'fail' })
                              }}
                              className="min-h-[48px] flex-1 px-2.5"
                              textClassName="text-sm"
                              lines={1}
                            />
                            <Button
                              title="Đã lấy hàng"
                              icon={PackageCheck}
                              onPress={() => {
                                setSubmitError(null)
                                setAsk({ order: o, action: 'pickup' })
                              }}
                              className="min-h-[48px] flex-1 px-2.5"
                              textClassName="text-sm"
                              lines={1}
                            />
                          </View>
                        )}
                      </View>
                    }
                  />
                </View>
              )
            })}

            {/* Đơn hoàn trả (Returns) */}
            {returnList.map((ret) => {
              const isPickedUp = ret.status === 'RETURN_PICKED_UP'
              return (
                <View key={`return-${ret.id}`} className="gap-3">
                  <ReturnStage pickedUp={isPickedUp} />
                  <ShipperReturnCard
                    returnItem={ret}
                    onOpen={() => router.push({ pathname: '/shipper/return/[id]' as any, params: { id: String(ret.id) } })}
                    onTrack={() =>
                      router.push({ pathname: '/shipper/return-tracking/[id]' as any, params: { id: String(ret.id) } })
                    }
                    footer={<ShipperReturnActions returnItem={ret} />}
                  />
                </View>
              )
            })}
          </>
        )}
      </ScrollView>

      {/* Lấy hàng / Giao thành công / Thất bại đơn thường: cần ảnh bằng chứng & Geofence <= 500m */}
      <DeliveryResultSheet
        visible={ask != null}
        orderId={ask ? orderIdOf(ask.order) : 0}
        failed={ask?.action === 'fail'}
        codAmount={ask ? codToCollect(ask.order) : 0}
        paymentMethod={ask?.order.paymentMethod}
        stage={ask?.action === 'return_shop' ? 'return_shop' : ask?.order.status === 'PICKED_UP' ? 'delivery' : 'pickup'}
        loading={act.isPending || preparing}
        error={submitError}
        onSubmit={(proof) => void run(proof)}
        onClose={() => {
          setSubmitError(null)
          setAsk(null)
        }}
      />

      <ConfirmDialog
        visible={geoPrompt != null}
        title={geoPrompt?.title ?? ''}
        message={geoPrompt?.message}
        confirmLabel="Mở bản đồ điều hướng"
        cancelLabel="Đã hiểu"
        onConfirm={() => {
          const targetId = geoPrompt?.orderId
          setGeoPrompt(null)
          if (targetId) router.push(`/shipper/tracking/${targetId}` as any)
        }}
        onCancel={() => setGeoPrompt(null)}
      />

      <CampaignHistoryDetailSheet
        target={campaignHistoryDetail}
        onClose={() => setCampaignHistoryDetail(null)}
      />
    </SafeAreaView>
  )
}

function Stage({ picked }: { picked: boolean }) {
  return (
    <View className="flex-row gap-2">
      {['1. Lấy tại vườn', '2. Giao cho khách'].map((label, i) => {
        const on = picked ? i === 1 : i === 0
        const done = picked && i === 0
        return (
          <View
            key={label}
            className={cn(
              'flex-1 justify-center rounded-full px-3 py-2',
              on ? 'bg-leaf-700' : done ? 'bg-leaf-100' : 'bg-white border border-line',
            )}
          >
            <AppText
              weight="bold"
              className={cn('text-center text-xs leading-snug', on ? 'text-white' : done ? 'text-leaf-800' : 'text-ink-muted')}
            >
              {done ? '✓ ' : ''}
              {label}
            </AppText>
          </View>
        )
      })}
    </View>
  )
}

function ReturnStage({ pickedUp }: { pickedUp: boolean }) {
  return (
    <View className="flex-row gap-2">
      {['1. Lấy từ khách', '2. Trả về vườn'].map((label, i) => {
        const on = pickedUp ? i === 1 : i === 0
        const done = pickedUp && i === 0
        return (
          <View
            key={label}
            className={cn(
              'flex-1 justify-center rounded-full px-3 py-2',
              on ? 'bg-soil-600' : done ? 'bg-sun-100' : 'bg-white border border-line',
            )}
          >
            <AppText
              weight="bold"
              className={cn('text-center text-xs leading-snug', on ? 'text-white' : done ? 'text-soil-700' : 'text-ink-muted')}
            >
              {done ? '✓ ' : ''}
              {label}
            </AppText>
          </View>
        )
      })}
    </View>
  )
}

function CallButton({ label, phone }: { label: string; phone?: string }) {
  return (
    <Pressable
      onPress={() => phone && void Linking.openURL(`tel:${phone}`)}
      disabled={!phone}
      accessibilityRole="button"
      accessibilityLabel={phone ? `${label} ${phone}` : `${label} (chưa có số)`}
      className={cn(
        'h-10 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-leaf-200 bg-leaf-50 active:bg-leaf-100',
        !phone && 'opacity-40',
      )}
    >
      <Phone size={15} color={colors.leaf700} />
      <AppText weight="bold" className="text-sm text-leaf-700">
        {label}
      </AppText>
    </Pressable>
  )
}

function SmallButton({ label, icon, onPress }: { label: string; icon: React.ReactNode; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="h-10 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-leaf-200 bg-white active:bg-leaf-50"
    >
      {icon}
      <AppText weight="bold" className="text-sm text-leaf-700">
        {label}
      </AppText>
    </Pressable>
  )
}

const SHARING: Record<BroadcastState, { text: string; dot: string; box: string; tone: string }> = {
  live: {
    text: 'Đang chia sẻ vị trí cho nhà vườn và khách',
    dot: 'bg-emerald-500',
    box: 'bg-emerald-50',
    tone: 'text-emerald-800',
  },
  connecting: {
    text: 'Đang kết nối để chia sẻ vị trí…',
    dot: 'bg-amber-500',
    box: 'bg-amber-50',
    tone: 'text-amber-800',
  },
  'no-permission': {
    text: 'Chưa có quyền vị trí: khách không thấy xe trên bản đồ',
    dot: 'bg-rose-500',
    box: 'bg-rose-50',
    tone: 'text-rose-800',
  },
  error: {
    text: 'Mất kết nối chia sẻ vị trí, đang thử lại',
    dot: 'bg-rose-500',
    box: 'bg-rose-50',
    tone: 'text-rose-800',
  },
  off: { text: 'Chưa chia sẻ vị trí', dot: 'bg-gray-400', box: 'bg-white', tone: 'text-ink-muted' },
}

const HUB_TRIP_SHARING: Record<BroadcastState, { text: string; dot: string; box: string; tone: string }> = {
  live: {
    text: 'Đang chia sẻ vị trí cho Admin chiến dịch & Hub',
    dot: 'bg-emerald-500',
    box: 'bg-emerald-50',
    tone: 'text-emerald-800',
  },
  connecting: {
    text: 'Đang kết nối chia sẻ vị trí chuyến xe…',
    dot: 'bg-amber-500',
    box: 'bg-amber-50',
    tone: 'text-amber-800',
  },
  'no-permission': {
    text: 'Chưa có quyền vị trí: Admin chưa thấy xe trên bản đồ',
    dot: 'bg-rose-500',
    box: 'bg-rose-50',
    tone: 'text-rose-800',
  },
  error: {
    text: 'Mất kết nối chia sẻ vị trí, đang thử lại',
    dot: 'bg-rose-500',
    box: 'bg-rose-50',
    tone: 'text-rose-800',
  },
  off: { text: 'Chưa chia sẻ vị trí', dot: 'bg-gray-400', box: 'bg-white', tone: 'text-ink-muted' },
}

const PRE_ORDER_SHARING: Record<BroadcastState, { text: string; dot: string; box: string; tone: string }> = {
  live: {
    text: 'Đang chia sẻ vị trí cho người mua đơn chiến dịch',
    dot: 'bg-emerald-500',
    box: 'bg-emerald-50',
    tone: 'text-emerald-800',
  },
  connecting: {
    text: 'Đang kết nối chia sẻ vị trí đơn chiến dịch…',
    dot: 'bg-amber-500',
    box: 'bg-amber-50',
    tone: 'text-amber-800',
  },
  'no-permission': {
    text: 'Chưa có quyền vị trí: người mua chưa thấy xe trên bản đồ',
    dot: 'bg-rose-500',
    box: 'bg-rose-50',
    tone: 'text-rose-800',
  },
  error: {
    text: 'Mất kết nối chia sẻ vị trí, đang thử lại',
    dot: 'bg-rose-500',
    box: 'bg-rose-50',
    tone: 'text-rose-800',
  },
  off: { text: 'Chưa chia sẻ vị trí', dot: 'bg-gray-400', box: 'bg-white', tone: 'text-ink-muted' },
}

function formatShortDateTime(date: Date | null): string {
  if (!date || Number.isNaN(date.getTime())) return ''
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  const mo = String(date.getMonth() + 1).padStart(2, '0')
  return `${hh}:${mm} · ${dd}/${mo}`
}

function CompletedTripCard({ order }: { order: OrderResponse }) {
  const isReturnReq = Boolean(order.note?.startsWith('__RETURN__:'))
  const returnParts = isReturnReq ? order.note!.split(':') : []
  const returnId = isReturnReq ? Number(returnParts[1]) : null
  const rawReturnStatus = isReturnReq ? returnParts[2] : null
  const paid = isPaidTrip(order) && (!isReturnReq || rawReturnStatus === 'COMPLETED' || rawReturnStatus === 'RETURN_DELIVERED')
  const ok = wasDelivered(order) && !isReturnReq
  const isReturnedToShop = order.status === 'RETURNED_TO_SHOP' || (order.status === 'FAILED' && Boolean(order.shipperPaidAt || order.returnConfirmedAt))
  const netFee = netShipperFee(Number(order.shippingFee ?? 0))
  const doneTime = formatShortDateTime(workDate(order))

  const badge = isReturnReq
    ? rawReturnStatus === 'COMPLETED' || rawReturnStatus === 'RETURN_DELIVERED'
      ? { text: 'Hoàn trả thành công', bg: 'bg-sky-50', color: 'text-sky-800' }
      : { text: 'Hoàn trả thất bại', bg: 'bg-rose-50', color: 'text-rose-700' }
    : isReturnedToShop
      ? { text: order.status === 'RETURNED_TO_SHOP' ? 'Chờ nhà vườn xác nhận hoàn' : 'Hoàn về nhà vườn (có cước)', bg: 'bg-sun-100', color: 'text-soil-700' }
      : ok
        ? { text: 'Giao thành công', bg: 'bg-leaf-50', color: 'text-leaf-800' }
        : { text: 'Giao thất bại', bg: 'bg-rose-50', color: 'text-rose-700' }

  return (
    <Pressable
      onPress={() =>
        isReturnReq && returnId
          ? router.push({ pathname: '/shipper/return/[id]' as any, params: { id: String(returnId) } })
          : router.push(`/shipper/order/${orderIdOf(order)}` as any)
      }
      className="gap-2.5 rounded-panel border border-line bg-white p-4 active:bg-slate-50"
    >
      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-row items-center gap-2">
          <View className={cn('h-8 w-8 items-center justify-center rounded-full', paid ? 'bg-leaf-50' : 'bg-rose-50')}>
            {paid ? <CircleCheck size={16} color={colors.leaf700} /> : <CircleX size={16} color={colors.sale} />}
          </View>
          <View>
            <AppText weight="extrabold" className="text-sm">
              {isReturnReq ? `Đơn hoàn trả #${returnId}` : `Đơn #${orderIdOf(order)}`}
            </AppText>
            {!!doneTime && <AppText className="text-[11px] text-ink-subtle">{doneTime}</AppText>}
          </View>
        </View>
        <View className="items-end">
          <AppText weight="extrabold" className={cn('text-sm', paid ? 'text-leaf-700' : 'text-ink-subtle')}>
            {paid ? `+${money(netFee)}` : money(0)}
          </AppText>
          <AppText className="text-[10px] text-ink-muted">Cước thực nhận</AppText>
        </View>
      </View>

      <View className="gap-1 rounded-xl bg-paper px-3 py-2">
        <AppText className="text-xs leading-snug text-ink">
          <AppText weight="bold">Khách:</AppText> {order.recipientName || order.buyerName || 'Khách hàng'}
        </AppText>
        <AppText className="text-xs leading-snug text-ink-muted">
          <AppText weight="bold">Từ:</AppText> {order.shopName || 'Nhà vườn'} · {itemsSummary(order)}
        </AppText>
      </View>

      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-row flex-wrap items-center gap-1.5">
          <View className={cn('rounded-full px-2.5 py-0.5', badge.bg)}>
            <AppText weight="semibold" className={cn('text-xs', badge.color)}>
              {badge.text}
            </AppText>
          </View>
          {isCod(order) && ok && (
            <View className="rounded-full bg-amber-100 px-2 py-0.5">
              <AppText weight="semibold" className="text-xs text-amber-800">
                Thu COD {money(Number(order.codAmount ?? order.totalAmount ?? 0))}
              </AppText>
            </View>
          )}
        </View>
        <View className="flex-row items-center gap-0.5">
          <AppText weight="semibold" className="text-xs text-leaf-700">
            Chi tiết
          </AppText>
          <ChevronRight size={14} color={colors.leaf700} />
        </View>
      </View>
    </Pressable>
  )
}

function SharingChip({
  state,
  labels = SHARING,
}: {
  state: BroadcastState
  labels?: Record<BroadcastState, { text: string; dot: string; box: string; tone: string }>
}) {
  const s = labels[state]
  return (
    <View className={cn('flex-row items-center gap-2 rounded-xl px-3 py-2', s.box)}>
      <View className={cn('h-2 w-2 rounded-full', s.dot)} />
      <AppText weight="semibold" className={cn('flex-1 text-xs', s.tone)}>
        {s.text}
      </AppText>
    </View>
  )
}
