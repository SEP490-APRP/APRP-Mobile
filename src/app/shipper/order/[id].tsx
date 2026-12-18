import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Image } from 'expo-image'
import { router, useLocalSearchParams } from 'expo-router'
import {
  ChevronRight,
  Copy,
  MapPin,
  MessageSquare,
  Navigation,
  Package,
  Phone,
  ShieldAlert,
  Store,
  X,
} from 'lucide-react-native'
import { useState } from 'react'
import { Linking, Modal, Pressable, RefreshControl, ScrollView, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AppText, BottomSheet, Button, CapNongLoading, ErrorState, FallbackImage } from '@/components/ui'
import { BackButton } from '@/features/auth/components'
import { useHubTrips, useShipperPreOrders } from '@/features/campaign'
import { useStartConversation } from '@/features/chat'
import { orderIdOf, OrderStatusBadge, PickupCodeTag, useOrder } from '@/features/order'
import { money } from '@/features/product'
import {
  codReserveCheck,
  codToCollect,
  directionsUrl,
  failReasonLabel,
  isExecutingHubTrip,
  netShipperFee,
  ShipperDeliveryActions,
  shipperErrorCode,
  shipperErrorMessage,
  shipperKeys,
  useAcceptOrder,
  useActiveOrders,
  useShipperMyReturns,
} from '@/features/shipper'
import { copyToClipboard } from '@/utils/clipboard'
import { shipperService } from '@/services/shipper.service'
import { walletService } from '@/services/wallet.service'
import { TopupSheet, useMyWallet } from '@/features/wallet'
import { useUiStore } from '@/stores'
import { colors } from '@/theme/colors'
import type { OrderItem, OrderResponse } from '@/types/order.types'
import { cn } from '@/utils/helpers'

function formatDateTime(iso?: string | null) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  const date = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
  return `${time} · ${date}`
}

export default function ShipperOrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const orderId = Number(id)
  const qc = useQueryClient()
  const orderQuery = useOrder(orderId)

  // Tìm trong cache Đơn mới (READY) vì BE chặn GET /orders/{id} khi đơn chưa gán cho shipper này
  const cachedReady = (() => {
    const entries = qc.getQueriesData<{ content?: OrderResponse[] }>({ queryKey: shipperKeys.ready() })
    for (const [, data] of entries) {
      const found = data?.content?.find((o) => orderIdOf(o) === orderId)
      if (found) return found
    }
    return undefined
  })()

  // Nếu từ Thông báo mở thẳng vào đơn READY (chưa có trong cache), tự tìm trong danh sách /orders/ready
  const readyFallback = useQuery({
    queryKey: ['shipper', 'ready-detail', orderId],
    queryFn: async () => {
      const page = await shipperService.getReadyOrders(0, 50)
      return page.content.find((o) => orderIdOf(o) === orderId) ?? null
    },
    enabled: orderQuery.isError && !cachedReady && Number.isFinite(orderId) && orderId > 0,
    retry: false,
  })

  const order = orderQuery.data ?? cachedReady ?? readyFallback.data ?? undefined
  const settlementQuery = useQuery({
    queryKey: ['order-settlement', orderId],
    queryFn: () => walletService.getOrderSettlement(orderId),
    enabled: Number.isFinite(orderId) && orderId > 0 && Boolean(order) && order?.status !== 'READY' && Boolean(order?.shipperId),
    retry: false,
  })
  const accept = useAcceptOrder()
  const active = useActiveOrders()
  const myReturns = useShipperMyReturns()
  const hubTrips = useHubTrips()
  const campaignOrders = useShipperPreOrders()
  const startChat = useStartConversation()
  const wallet = useMyWallet()
  const showToast = useUiStore((s) => s.showToast)
  const [previewImage, setPreviewImage] = useState<string | null>(null)
  const [acceptOpen, setAcceptOpen] = useState(false)
  const [topupOpen, setTopupOpen] = useState(false)
  const [topupMissing, setTopupMissing] = useState(0)
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/shipper/delivering' as any))

  if ((orderQuery.isPending && !cachedReady) || (orderQuery.isError && !cachedReady && readyFallback.isFetching)) {
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-paper">
        <CapNongLoading />
      </SafeAreaView>
    )
  }

  if (!order) {
    const isForbidden = (orderQuery.error as { status?: number } | null)?.status === 403
    const readyErrCode = shipperErrorCode(readyFallback.error)
    const errorMsg =
      readyErrCode === 7006
        ? 'Bạn đang ở trạng thái nghỉ. Hãy bật "Đang nhận đơn" ở trang chủ để xem và nhận đơn mới.'
        : isForbidden
          ? `Đơn hàng #${orderId} không còn khả dụng (đã có tài xế khác nhận hoặc không thuộc tài khoản của bạn).`
          : undefined
    return (
      <SafeAreaView className="flex-1 bg-paper" edges={['top', 'bottom']}>
        <View className="flex-row items-center gap-2 px-4 py-3">
          <BackButton onPress={goBack} />
          <AppText weight="extrabold" className="text-base">
            Chi tiết đơn hàng
          </AppText>
        </View>
        <ErrorState
          description={errorMsg}
          onRetry={() => {
            void orderQuery.refetch()
            if (orderQuery.isError) void readyFallback.refetch()
          }}
        />
      </SafeAreaView>
    )
  }

  const cod = codToCollect(order)
  const dirUrl = directionsUrl(order)
  const shipFee = Number(order.shippingFee ?? 0)
  const netIncome = netShipperFee(shipFee)
  const isReady = order.status === 'READY'
  const isActive = order.status === 'SHIPPING' || order.status === 'PICKED_UP' || order.status === 'RETURNING_TO_SHOP'
  const isSettledOrEnded =
    order.status === 'DELIVERED' ||
    order.status === 'COMPLETED' ||
    order.status === 'FAILED' ||
    order.status === 'RETURNED_TO_SHOP' ||
    order.status === 'CANCELLED'
  const activeReturn = (myReturns.data ?? []).some(
    (r) => r.status === 'RETURN_SHIPPING' || r.status === 'RETURN_PICKED_UP',
  )
  const hasActiveCampaign =
    (hubTrips.mine.data ?? []).some(
      (t) => t.status !== 'DELIVERED' && t.status !== 'CANCELLED' && isExecutingHubTrip(t),
    ) ||
    (campaignOrders.mine.data ?? []).some(
      (o) =>
        o.status === 'READY' ||
        o.status === 'SHIPPING' ||
        (o.status === 'FAILED' && Boolean(o.returnToHubRequired) && !o.returnedToHubAt),
    )
  const busy = (active.data?.length ?? 0) > 0 || activeReturn || hasActiveCampaign
  const shopChatUserId = order.shopId ?? order.shopOwner?.id
  const buyerChatUserId = order.buyerId
  const openDirectChat = (targetUserId?: number) => {
    if (targetUserId) startChat.mutate(targetUserId)
    else router.push('/shipper/messages' as any)
  }
  const available = wallet.data?.availableBalance ?? wallet.data?.balance
  const reserve = codReserveCheck(order, available)

  const settlement = settlementQuery.data
  const goodsAmount = settlement?.goodsAmount ?? (order.items ?? []).reduce((sum, item) => {
    const subtotal = item.subtotal ?? Number(item.unitPrice ?? item.pricePerKg ?? 0) * Number(item.quantity ?? item.quantityKg ?? 0)
    return sum + Number(subtotal || 0)
  }, 0)
  const shopDiscount = Number(settlement?.shopVoucherDiscount ?? 0)
  const platformDiscount = Number(settlement?.platformVoucherDiscount ?? 0)
  const freeshipDiscount = Number(settlement?.platformFreeshipDiscount ?? 0)
  const totalDiscount = shopDiscount + platformDiscount
  const customerPaid = Number(settlement?.buyerPaid ?? order.totalAmount ?? 0)
  const walletPaid = Number(order.walletPaidAmount ?? 0)
  const paymentMethodUpper = String(order.paymentMethod ?? '').toUpperCase()
  const paymentMethodLabel =
    cod > 0
      ? 'Tiền mặt (COD)'
      : paymentMethodUpper === 'PAYOS'
        ? 'PayOS (Đã thanh toán)'
        : paymentMethodUpper === 'WALLET'
          ? 'Ví CapNong (Đã thanh toán)'
          : paymentMethodUpper
            ? `${paymentMethodUpper} (Đã thanh toán)`
            : 'Đã thanh toán trước'
  const shipperFee = Number(settlement?.shipperFee ?? shipFee * 0.03)
  const settlementNetIncome = Number(settlement?.shipperReceive ?? netIncome)
  const incomeReleased = order.status === 'DELIVERED' || order.status === 'COMPLETED' || Boolean(settlement?.settled)
  const balanceAmount = Number(wallet.data?.balance ?? 0)
  const currentAvailable = Number(available ?? balanceAmount)
  const codReservedAmount = Number(order.codReservedAmount ?? (cod > 0 ? cod : 0))
  const projectedAvailableAfterAccept = Math.max(0, currentAvailable - cod)

  const confirmAccept = () => {
    const idNum = orderIdOf(order)
    accept.mutate(idNum, {
      onSuccess: () => {
        setAcceptOpen(false)
        showToast(`Đã nhận đơn #${idNum}. Đến nhà vườn lấy hàng nhé!`)
        void orderQuery.refetch()
        router.navigate('/shipper/delivering' as any)
      },
      onError: (e) => {
        if (shipperErrorCode(e) !== 16013) setAcceptOpen(false)
        void wallet.refetch()
        showToast(shipperErrorMessage(e, 'Chưa nhận được đơn, thử lại nhé.'))
      },
    })
  }

  const callPhone = (phone?: string) => {
    if (phone) void Linking.openURL(`tel:${phone}`)
  }

  return (
    <SafeAreaView className="flex-1 bg-paper" edges={['top', 'bottom']}>
      {/* Header */}
      <View className="flex-row items-center justify-between gap-2 border-b border-line bg-white px-4 py-3">
        <View className="min-w-0 flex-1 flex-row items-center gap-2">
          <BackButton onPress={goBack} />
          <Pressable
            onPress={() => void copyToClipboard(`#${orderIdOf(order)}`, `Đã sao chép mã đơn #${orderIdOf(order)}`)}
            className="min-w-0 flex-1"
          >
            <View className="flex-row items-center gap-1.5">
              <AppText weight="extrabold" numberOfLines={1} className="text-base">
                Đơn hàng #{orderIdOf(order)}
              </AppText>
              <Copy size={13} color={colors.inkSubtle} />
            </View>
            <AppText numberOfLines={1} className="text-xs text-ink-muted">
              Tạo lúc {formatDateTime(order.createdAt)}
            </AppText>
          </Pressable>
        </View>
        <OrderStatusBadge status={order.status} />
      </View>

      <ScrollView
        contentContainerClassName="gap-3 p-4 pb-32"
        refreshControl={
          <RefreshControl
            refreshing={orderQuery.isRefetching}
            onRefresh={() => void orderQuery.refetch()}
            tintColor={colors.leaf700}
            colors={[colors.leaf700]}
          />
        }
      >
        {order.status === 'SHIPPING' && <PickupCodeTag orderId={orderIdOf(order)} variant="shipper" />}

        {/* Banner trạng thái hoàn hàng / giao thất bại */}
        {order.status === 'RETURNING_TO_SHOP' && (
          <View className="rounded-panel border border-amber-300 bg-amber-50 p-4">
            <View className="flex-row items-center gap-2">
              <ShieldAlert size={18} color="#b45309" />
              <AppText weight="bold" className="text-sm text-amber-900">
                Đơn giao thất bại · Mang hàng hoàn về Nhà vườn
              </AppText>
            </View>
            <AppText className="mt-1 text-xs text-amber-800">
              Lý do: {failReasonLabel(order.failReason)}
              {order.failNote ? ` · ${order.failNote}` : ''}
            </AppText>
            {order.failCallAttempts != null && (
              <AppText className="mt-0.5 text-xs text-amber-800">
                Số lần gọi khách: {order.failCallAttempts} lần
              </AppText>
            )}
          </View>
        )}

        {order.status === 'RETURNED_TO_SHOP' && (
          <View className="rounded-panel border border-purple-300 bg-purple-50 p-4">
            <View className="flex-row items-center gap-2">
              <Package size={18} color="#7e22ce" />
              <AppText weight="bold" className="text-sm text-purple-900">
                Đã trả hàng về Nhà vườn · Chờ Shop xác nhận
              </AppText>
            </View>
            <AppText className="mt-1 text-xs text-purple-800">
              Lý do giao thất bại: {failReasonLabel(order.failReason)}
              {order.failNote ? ` · ${order.failNote}` : ''}
            </AppText>
            {Boolean(order.returnedToShopAt) && (
              <AppText className="mt-0.5 text-xs text-purple-800">
                Thời điểm trả về Vườn: {formatDateTime(order.returnedToShopAt)}
              </AppText>
            )}
          </View>
        )}

        {order.status === 'FAILED' && (
          <View className="rounded-panel border border-sale/40 bg-sale-soft p-4">
            <View className="flex-row items-center gap-2">
              <ShieldAlert size={18} color={colors.sale} />
              <AppText weight="bold" className="text-sm text-sale">
                Đơn hàng giao không thành công
              </AppText>
            </View>
            <AppText className="mt-1 text-xs text-sale">
              Lý do: {failReasonLabel(order.failReason)}
              {order.failNote ? ` · ${order.failNote}` : ''}
            </AppText>
            {order.failCallAttempts != null && (
              <AppText className="mt-0.5 text-xs text-sale">
                Số lần gọi khách: {order.failCallAttempts} lần
              </AppText>
            )}
          </View>
        )}

        {/* Lộ trình: Shop & Người nhận */}
        <View className="overflow-hidden rounded-panel border border-line bg-white p-4">
          <AppText weight="bold" className="mb-3 text-xs uppercase tracking-wide text-ink-muted">
            Lộ trình giao nhận
          </AppText>

          {/* Điểm lấy hàng */}
          <View className="flex-row gap-3">
            <View className="mt-1 h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-100">
              <Store size={14} color="#d97706" />
            </View>
            <View className="min-w-0 flex-1">
              <AppText weight="bold" className="text-sm leading-snug">
                {order.shopName || 'Nhà vườn'}
              </AppText>
              <AppText className="mt-0.5 text-xs leading-snug text-ink-muted">
                {order.shopAddress || 'Chưa có địa chỉ vườn'}
              </AppText>
              <View className="mt-2 flex-row flex-wrap items-center gap-2">
                {Boolean(order.shopPhone) && (
                  <Pressable
                    onPress={() => callPhone(order.shopPhone)}
                    className="h-10 flex-row items-center gap-1.5 rounded-full border border-leaf-600/40 bg-leaf-50/70 px-3.5 active:bg-leaf-100"
                  >
                    <Phone size={14} color={colors.leaf700} />
                    <AppText weight="bold" className="text-xs text-leaf-800">
                      Gọi vườn
                    </AppText>
                  </Pressable>
                )}
                <Pressable
                  disabled={startChat.isPending}
                  onPress={() => openDirectChat(shopChatUserId)}
                  className="h-10 flex-row items-center gap-1.5 rounded-full border border-line bg-white px-3.5 active:bg-slate-50"
                >
                  <MessageSquare size={14} color={colors.ink} />
                  <AppText weight="bold" className="text-xs text-ink">
                    {startChat.isPending && startChat.variables === shopChatUserId ? 'Đang mở...' : 'Nhắn tin'}
                  </AppText>
                </Pressable>
                {Boolean(order.shopAddress) && (
                  <Pressable
                    onPress={() => void copyToClipboard(order.shopAddress!, 'Đã sao chép địa chỉ vườn')}
                    className="h-10 flex-row items-center gap-1 rounded-full border border-line bg-paper px-3 active:bg-slate-100"
                  >
                    <Copy size={13} color={colors.inkMuted} />
                    <AppText weight="semibold" className="text-xs text-ink-muted">
                      Chép
                    </AppText>
                  </Pressable>
                )}
              </View>
            </View>
          </View>

          <View className="my-2.5 ml-3 h-4 w-0.5 bg-line" />

          {/* Điểm giao hàng */}
          <View className="flex-row gap-3">
            <View className="mt-1 h-6 w-6 shrink-0 items-center justify-center rounded-full bg-leaf-100">
              <MapPin size={14} color={colors.leaf700} />
            </View>
            <View className="min-w-0 flex-1">
              <AppText weight="bold" className="text-sm leading-snug">
                {order.recipientName || 'Người nhận'}
              </AppText>
              <AppText className="mt-0.5 text-xs leading-snug text-ink-muted">
                {order.shippingAddress}
              </AppText>
              <View className="mt-2 flex-row flex-wrap items-center gap-2">
                {Boolean(order.recipientPhone) && (
                  <Pressable
                    onPress={() => callPhone(order.recipientPhone)}
                    className="h-10 flex-row items-center gap-1.5 rounded-full border border-leaf-600/40 bg-leaf-50/70 px-3.5 active:bg-leaf-100"
                  >
                    <Phone size={14} color={colors.leaf700} />
                    <AppText weight="bold" className="text-xs text-leaf-800">
                      Gọi khách
                    </AppText>
                  </Pressable>
                )}
                <Pressable
                  disabled={startChat.isPending}
                  onPress={() => openDirectChat(buyerChatUserId)}
                  className="h-10 flex-row items-center gap-1.5 rounded-full border border-line bg-white px-3.5 active:bg-slate-50"
                >
                  <MessageSquare size={14} color={colors.ink} />
                  <AppText weight="bold" className="text-xs text-ink">
                    {startChat.isPending && startChat.variables === buyerChatUserId ? 'Đang mở...' : 'Nhắn tin'}
                  </AppText>
                </Pressable>
                {Boolean(dirUrl) && (
                  <Pressable
                    onPress={() => void Linking.openURL(dirUrl!)}
                    className="h-10 flex-row items-center gap-1.5 rounded-full border border-leaf-200 bg-leaf-50 px-3.5 active:bg-leaf-100"
                  >
                    <Navigation size={13} color={colors.leaf700} />
                    <AppText weight="bold" className="text-xs text-leaf-800">
                      Chỉ đường
                    </AppText>
                  </Pressable>
                )}
                {Boolean(order.shippingAddress) && (
                  <Pressable
                    onPress={() => void copyToClipboard(order.shippingAddress, 'Đã sao chép địa chỉ giao')}
                    className="h-10 flex-row items-center gap-1 rounded-full border border-line bg-paper px-3 active:bg-slate-100"
                  >
                    <Copy size={13} color={colors.inkMuted} />
                    <AppText weight="semibold" className="text-xs text-ink-muted">
                      Chép
                    </AppText>
                  </Pressable>
                )}
              </View>
            </View>
          </View>

          {/* Ghi chú của khách */}
          {Boolean(order.note) && (
            <View className="mt-3 rounded-lg bg-amber-50 p-2.5">
              <AppText weight="bold" className="text-xs text-amber-900">
                Ghi chú từ khách:
              </AppText>
              <AppText className="mt-0.5 text-xs text-amber-800">
                {order.note}
              </AppText>
            </View>
          )}
        </View>

        {/* Kiện hàng & Chi tiết sản phẩm */}
        <View className="rounded-panel border border-line bg-white p-4">
          <View className="flex-row items-center justify-between">
            <AppText weight="bold" className="text-xs uppercase tracking-wide text-ink-muted">
              Tiền hàng · {(order.items?.length ?? 0)} món
            </AppText>
            <AppText weight="bold" className="text-sm text-ink">
              {money(goodsAmount)}
            </AppText>
          </View>

          <View className="mt-3 divide-y divide-line">
            {(order.items ?? []).map((item: OrderItem, idx: number) => {
              const name = item.productName || item.itemName || 'Sản phẩm'
              const quantity = Number(item.quantityKg ?? item.quantity ?? 0)
              const unit = item.quantityKg ? 'kg' : item.itemType === 'BUILD_COMBO' || item.itemType === 'MYSTERY_BOX' ? 'gói' : 'cái'
              const unitPrice = Number(item.unitPrice ?? item.pricePerKg ?? 0)
              const subtotal = Number(item.subtotal ?? unitPrice * quantity)
              return (
                <View key={item.id ?? item.orderDetailId ?? idx} className="flex-row gap-3 py-3">
                  <View className="h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-card bg-slate-100">
                    <FallbackImage
                      uri={item.imageUrl}
                      style={{ width: 56, height: 56 }}
                      fallback={<Package size={21} color={colors.inkSubtle} />}
                      className="h-14 w-14 items-center justify-center"
                    />
                  </View>
                  <View className="min-w-0 flex-1">
                    <AppText weight="bold" className="text-sm leading-snug text-ink">
                      {name}
                    </AppText>
                    <View className="mt-1.5 flex-row justify-between gap-3">
                      <View className="flex-1">
                        <AppText className="text-xs text-ink-muted">
                          Đơn giá: {money(unitPrice)}/{unit}
                        </AppText>
                        <AppText className="mt-0.5 text-xs text-ink-muted">
                          Số lượng: {quantity} {unit}
                        </AppText>
                      </View>
                      <View className="items-end">
                        <AppText className="text-xs text-ink-muted">Thành tiền</AppText>
                        <AppText weight="extrabold" className="mt-0.5 text-sm text-ink">
                          {money(subtotal)}
                        </AppText>
                      </View>
                    </View>
                  </View>
                </View>
              )
            })}
          </View>
        </View>

        {/* Tổng khách thanh toán — thống nhất breakdown đầy đủ cho cả COD và PayOS/Ví */}
        <View
          className={cn(
            'gap-2.5 rounded-panel border p-4',
            cod > 0 ? 'border-sun-500/50 bg-sun-300/20' : 'border-leaf-200 bg-leaf-50',
          )}
        >
          <View className="flex-row items-center justify-between gap-2">
            <AppText
              weight="bold"
              className={cn(
                'text-xs uppercase tracking-wide',
                cod > 0 ? 'text-amber-900' : 'text-leaf-800',
              )}
            >
              Thanh toán của khách
            </AppText>
            <View
              className={cn(
                'rounded-full px-2.5 py-0.5',
                cod > 0 ? 'bg-amber-200/80' : 'bg-leaf-200/80',
              )}
            >
              <AppText
                weight="bold"
                className={cn('text-xs', cod > 0 ? 'text-amber-900' : 'text-leaf-900')}
              >
                {paymentMethodLabel}
              </AppText>
            </View>
          </View>

          <View className="gap-1.5">
            <View className="flex-row justify-between">
              <AppText className="text-xs text-ink-muted">Tổng tiền hàng</AppText>
              <AppText weight="semibold" className="text-xs text-ink">
                {money(goodsAmount)}
              </AppText>
            </View>
            {totalDiscount > 0 && (
              <View className="flex-row justify-between">
                <AppText className="text-xs text-ink-muted">Giảm giá voucher</AppText>
                <AppText weight="semibold" className="text-xs text-sale">
                  -{money(totalDiscount)}
                </AppText>
              </View>
            )}
            <View className="flex-row justify-between">
              <AppText className="text-xs text-ink-muted">Phí vận chuyển</AppText>
              <AppText weight="semibold" className="text-xs text-ink">
                {money(shipFee)}
              </AppText>
            </View>
            {freeshipDiscount > 0 && (
              <View className="flex-row justify-between">
                <AppText className="text-xs text-ink-muted">Freeship sàn</AppText>
                <AppText weight="semibold" className="text-xs text-leaf-700">
                  -{money(freeshipDiscount)}
                </AppText>
              </View>
            )}
            {cod > 0 && walletPaid > 0 && (
              <View className="flex-row justify-between">
                <AppText className="text-xs text-ink-muted">Khách đã trả qua ví</AppText>
                <AppText weight="semibold" className="text-xs text-leaf-700">
                  -{money(walletPaid)}
                </AppText>
              </View>
            )}
          </View>

          {cod > 0 ? (
            <View className="border-t border-sun-500/40 pt-3">
              <View className="flex-row items-end justify-between">
                <View>
                  <AppText weight="extrabold" className="text-sm text-amber-900">
                    CẦN THU COD
                  </AppText>
                  <AppText className="mt-0.5 text-xs text-amber-800">
                    Tiền mặt thu hộ từ khách
                  </AppText>
                </View>
                <AppText weight="extrabold" className="text-2xl text-amber-900">
                  {money(cod)}
                </AppText>
              </View>
              <AppText className="mt-2 text-xs leading-relaxed text-amber-800">
                Đây không phải thu nhập của Shipper. Số tiền này là tiền thu hộ khách (tổng đơn {money(customerPaid)}).
              </AppText>
            </View>
          ) : (
            <View className="border-t border-leaf-200 pt-3">
              <View className="flex-row items-end justify-between">
                <View>
                  <AppText weight="extrabold" className="text-sm text-leaf-900">
                    KHÁCH ĐÃ THANH TOÁN
                  </AppText>
                  <AppText className="mt-0.5 text-xs text-leaf-800">
                    Cần thu tiền mặt: 0đ
                  </AppText>
                </View>
                <AppText weight="extrabold" className="text-2xl text-leaf-800">
                  {money(customerPaid)}
                </AppText>
              </View>
              <AppText className="mt-2 text-xs leading-relaxed text-leaf-800">
                Khách đã thanh toán đủ tiền hàng và phí ship trước đó. Không thu tiền mặt COD, chỉ bàn giao hàng theo quy trình.
              </AppText>
            </View>
          )}
        </View>

        {/* Thu nhập chuyến */}
        <View className="gap-2.5 rounded-panel border border-leaf-200 bg-white p-4">
          <View className="flex-row items-center justify-between">
            <AppText weight="bold" className="text-xs uppercase tracking-wide text-ink-muted">
              Thu nhập chuyến
            </AppText>
            <View className={cn('rounded-full px-2.5 py-1', incomeReleased ? 'bg-leaf-100' : 'bg-sun-300/60')}>
              <AppText weight="bold" className={cn('text-[10px]', incomeReleased ? 'text-leaf-800' : 'text-amber-900')}>
                {incomeReleased ? 'Đã ghi nhận' : 'Đang chờ giải ngân'}
              </AppText>
            </View>
          </View>
          <View className="flex-row justify-between">
            <AppText className="text-sm text-ink-muted">Cước giao hàng</AppText>
            <AppText weight="semibold" className="text-sm text-ink">{money(shipFee)}</AppText>
          </View>
          <View className="flex-row justify-between">
            <AppText className="text-sm text-ink-muted">Phí dịch vụ {settlement ? settlement.shipperFeeRate != null ? `${Math.round(settlement.shipperFeeRate * 1000) / 10}%` : '3%' : '3%'}</AppText>
            <AppText weight="semibold" className="text-sm text-sale">-{money(shipperFee)}</AppText>
          </View>
          <View className="border-t border-line pt-3">
            <View className="flex-row items-end justify-between">
              <View>
                <AppText weight="bold" className="text-xs text-ink-muted">
                  {incomeReleased ? 'Thực nhận đã cộng ví' : 'Thực nhận dự kiến'}
                </AppText>
              </View>
              <AppText weight="extrabold" className="text-2xl text-leaf-700">+{money(settlementNetIncome)}</AppText>
            </View>
            <AppText className="mt-1.5 text-xs leading-relaxed text-ink-muted">
              {incomeReleased
                ? 'Khoản thu nhập này đã được cộng vào ví chính của bạn.'
                : 'Khoản thu nhập sẽ được tự động cộng vào ví chính sau khi đơn hàng hoàn tất.'}
            </AppText>
          </View>
        </View>

        {/* Ký quỹ COD */}
        {cod > 0 && (
          <View className="gap-2.5 rounded-panel border border-indigo-200 bg-indigo-50/60 p-4">
            <View className="flex-row items-center justify-between gap-2">
              <AppText weight="bold" className="text-xs uppercase tracking-wide text-indigo-900">
                Ký quỹ COD
              </AppText>
              <View className="rounded-full bg-indigo-100 px-2.5 py-0.5">
                <AppText weight="bold" className="text-[10px] text-indigo-800">
                  {isReady
                    ? 'Cần ký quỹ khi nhận'
                    : isSettledOrEnded
                      ? order.status === 'DELIVERED' || order.status === 'COMPLETED'
                        ? 'Đã khấu trừ COD'
                        : 'Đã hoàn trả ký quỹ'
                      : 'Đang giữ chỗ'}
                </AppText>
              </View>
            </View>

            {isSettledOrEnded ? (
              <AppText className="text-xs leading-relaxed text-indigo-900">
                {order.status === 'DELIVERED' || order.status === 'COMPLETED'
                  ? `Đơn đã giao thành công: khoản ký quỹ ${money(cod)} đã được giải phóng và khấu trừ tương ứng tiền mặt COD bạn đã thu của khách.`
                  : `Khoản ký quỹ ${money(cod)} đã được hoàn trả về số dư khả dụng trong ví của bạn.`}
              </AppText>
            ) : (
              <>
                <View className="gap-1.5">
                  <View className="flex-row justify-between">
                    <AppText className="text-xs text-ink-muted">
                      {isReady ? 'Cần giữ chỗ cho đơn này' : 'Đang giữ chỗ cho đơn này'}
                    </AppText>
                    <AppText weight="bold" className="text-sm text-indigo-900">
                      {money(isReady ? cod : codReservedAmount)}
                    </AppText>
                  </View>
                  <View className="flex-row justify-between">
                    <AppText className="text-xs text-ink-muted">Tổng số dư ví</AppText>
                    <AppText weight="semibold" className="text-sm text-ink">
                      {money(balanceAmount)}
                    </AppText>
                  </View>
                  <View className="flex-row justify-between border-t border-indigo-200/70 pt-2">
                    <AppText weight="bold" className="text-xs text-ink">
                      {isReady ? 'Dự kiến khả dụng sau khi nhận' : 'Số dư khả dụng hiện tại'}
                    </AppText>
                    <AppText weight="extrabold" className="text-base text-leaf-800">
                      {money(isReady ? projectedAvailableAfterAccept : Math.max(0, currentAvailable))}
                    </AppText>
                  </View>
                </View>
                <AppText className="text-xs leading-relaxed text-ink-muted">
                  Ký quỹ COD chỉ giữ chỗ trên số dư khả dụng, không làm giảm tổng số dư ví cho đến khi bạn giao hàng và thu tiền mặt.
                </AppText>
              </>
            )}
          </View>
        )}

        {/* Tiến trình */}
        <View className="gap-2 rounded-panel border border-line bg-white p-4">
          <AppText weight="bold" className="text-xs uppercase tracking-wide text-ink-muted">
            Tiến trình
          </AppText>
          <View className="flex-row items-center justify-between py-1">
            <AppText className="text-xs text-ink-muted">Tạo đơn</AppText>
            <AppText weight="medium" className="text-xs text-ink">{formatDateTime(order.createdAt)}</AppText>
          </View>
          {Boolean(order.pickedUpAt) && (
            <View className="flex-row items-center justify-between py-1">
              <AppText className="text-xs text-ink-muted">Đã lấy hàng</AppText>
              <AppText weight="medium" className="text-xs text-ink">{formatDateTime(order.pickedUpAt)}</AppText>
            </View>
          )}
          {Boolean(order.deliveredAt) && (
            <View className="flex-row items-center justify-between py-1">
              <AppText className="text-xs text-leaf-800">Giao thành công</AppText>
              <AppText weight="bold" className="text-xs text-leaf-800">{formatDateTime(order.deliveredAt)}</AppText>
            </View>
          )}
          {Boolean(order.failedAt) && (
            <View className="flex-row items-center justify-between py-1">
              <AppText className="text-xs text-sale">Giao thất bại</AppText>
              <AppText weight="bold" className="text-xs text-sale">{formatDateTime(order.failedAt)}</AppText>
            </View>
          )}
        </View>

        {/* Ảnh bằng chứng đã chụp (nhấn để phóng to) */}
        {(() => {
          const allProofs = [
            ...(order.pickupProofUrls ?? []),
            ...(order.deliveryProofUrls ?? []),
            ...(order.failProofUrls ?? []),
            ...(order.returnToShopProofUrls ?? []),
          ].filter(Boolean)
          if (allProofs.length === 0) return null
          return (
            <View className="gap-2 rounded-panel border border-line bg-white p-4">
              <AppText weight="bold" className="text-xs uppercase tracking-wide text-ink-muted">
                Ảnh bằng chứng ({allProofs.length})
              </AppText>
              <View className="flex-row flex-wrap gap-2">
                {allProofs.map((uri, i) => (
                  <Pressable
                    key={`${uri}-${i}`}
                    onPress={() => setPreviewImage(uri)}
                    className="h-20 w-20 overflow-hidden rounded-xl border border-line bg-paper active:opacity-80"
                  >
                    <Image source={{ uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
                  </Pressable>
                ))}
              </View>
            </View>
          )
        })()}
      </ScrollView>

      {(isReady || isActive) && (
        <View className="border-t border-line bg-white px-4 pb-4 pt-3">
          {isReady && (
            <Button
              title={busy ? 'Đang giao 1 đơn khác' : 'Nhận đơn này'}
              icon={busy ? undefined : ChevronRight}
              disabled={busy}
              onPress={() => setAcceptOpen(true)}
              className="min-h-[48px] px-3"
              textClassName="text-sm"
            />
          )}
          {isActive && (
            <View className="gap-2">
              <Button
                title="Mở bản đồ điều hướng"
                icon={Navigation}
                variant="outline"
                onPress={() => router.push(`/shipper/tracking/${orderIdOf(order)}` as any)}
                className="min-h-[44px]"
              />
              <ShipperDeliveryActions
                order={order}
                showQuickContact={false}
                hidePickupCode
                onSuccess={() => void orderQuery.refetch()}
              />
            </View>
          )}
        </View>
      )}

      <BottomSheet
        visible={acceptOpen}
        onClose={() => !accept.isPending && setAcceptOpen(false)}
        title={`Nhận đơn #${orderIdOf(order)}?`}
        subtitle="Sau khi nhận, đến nhà vườn lấy hàng rồi giao cho khách"
        footer={
          <View className="flex-1 flex-row gap-3">
            <Button
              title="Để sau"
              variant="outline"
              disabled={accept.isPending}
              onPress={() => setAcceptOpen(false)}
              className="min-h-[48px] flex-1 px-3"
              textClassName="text-sm"
            />
            {reserve.missing > 0 ? (
              <Button
                title="Nạp ví"
                variant="primary"
                onPress={() => {
                  setTopupMissing(reserve.missing)
                  setAcceptOpen(false)
                  setTopupOpen(true)
                }}
                className="min-h-[48px] flex-[1.4] px-3"
                textClassName="text-sm"
              />
            ) : (
              <Button
                title={reserve.required > 0 ? 'Ký quỹ & nhận' : 'Nhận đơn'}
                loading={accept.isPending}
                disabled={wallet.isPending && reserve.required > 0}
                onPress={confirmAccept}
                className="min-h-[48px] flex-[1.4] px-3"
                textClassName="text-sm"
              />
            )}
          </View>
        }
      >
        <View className="gap-3">
          <View className="flex-row justify-between gap-4">
            <AppText className="text-sm text-ink-muted">Lấy hàng tại</AppText>
            <AppText weight="bold" className="flex-1 text-right text-sm">
              {order.shopName || '—'}
            </AppText>
          </View>
          <View className="flex-row justify-between gap-4">
            <AppText className="text-sm text-ink-muted">Giao cho</AppText>
            <AppText weight="bold" className="flex-1 text-right text-sm">
              {order.recipientName} · {order.recipientPhone}
            </AppText>
          </View>
          <View className="flex-row justify-between gap-4">
            <AppText className="text-sm text-ink-muted">Cước thực nhận</AppText>
            <AppText weight="bold" className="flex-1 text-right text-sm text-leaf-700">
              {shipFee > 0 ? `${money(netIncome)} (cước ${money(shipFee)}, -3% phí sàn)` : money(0)}
            </AppText>
          </View>
          {cod > 0 && (
            <View className={reserve.missing > 0 ? 'gap-1 rounded-card bg-sale-soft p-3' : 'gap-1 rounded-card bg-sun-300/40 p-3'}>
              <AppText weight="bold" className={reserve.missing > 0 ? 'text-sm text-sale' : 'text-sm text-leaf-900'}>
                Đơn COD: ký quỹ {money(cod)} · ví khả dụng {money(Math.max(0, Number(available ?? 0)))}
              </AppText>
              <AppText className={reserve.missing > 0 ? 'text-sm leading-relaxed text-sale' : 'text-sm leading-relaxed text-leaf-900'}>
                {reserve.missing > 0
                  ? `Ví còn thiếu ${money(reserve.missing)}. Nạp thêm để nhận đơn này.`
                  : 'Tiền được giữ chỗ trong ví khi nhận đơn. Giao xong, tiền mặt bạn thu chính là tiền ký quỹ; giao thất bại thì trả lại ví.'}
              </AppText>
            </View>
          )}
        </View>
      </BottomSheet>

      <TopupSheet
        visible={topupOpen}
        missing={topupMissing}
        onClose={() => setTopupOpen(false)}
        onPaid={() => void wallet.refetch()}
      />

      {/* Modal xem trước ảnh lớn */}
      <Modal visible={Boolean(previewImage)} transparent animationType="fade" onRequestClose={() => setPreviewImage(null)}>
        <View className="flex-1 items-center justify-center bg-black/90 p-4">
          <Pressable
            onPress={() => setPreviewImage(null)}
            accessibilityRole="button"
            accessibilityLabel="Đóng xem ảnh"
            className="absolute right-4 top-12 z-10 h-10 w-10 items-center justify-center rounded-full bg-white/20 active:bg-white/40"
          >
            <X size={22} color="#ffffff" />
          </Pressable>
          {Boolean(previewImage) && (
            <Image
              source={{ uri: previewImage! }}
              style={{ width: '100%', height: '80%' }}
              contentFit="contain"
            />
          )}
        </View>
      </Modal>
    </SafeAreaView>
  )
}
