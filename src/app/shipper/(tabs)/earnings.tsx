import { router, useFocusEffect } from 'expo-router'
import { Banknote, ChevronRight, CircleCheck, CircleX, Clock, Info, ReceiptText, Search, Wallet, X } from 'lucide-react-native'
import { useCallback, useMemo, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AppText, Button, EmptyState, ErrorState, Skeleton } from '@/components/ui'
import { useMyHubTrips, useMyShipperPreOrders } from '@/features/campaign'
import { orderIdOf } from '@/features/order/utils/orderStatus'
import { money } from '@/features/product'
import {
  CampaignHistoryDetailSheet,
  dailyFees,
  EARNINGS_PERIODS,
  earningsSummary,
  groupByDay,
  inPeriod,
  isCampaignEarningsTrip,
  isCod,
  isDelivered,
  isPaidTrip,
  itemsSummary,
  matchEarningsSource,
  tripNetShipperFee,
  useShipperHistory,
  useShipperMyReturns,
  type CampaignHistoryTarget,
  type DayBar,
  type EarningsPeriod,
  type EarningsSourceFilter,
} from '@/features/shipper'
import { useMyWallet } from '@/features/wallet'
import { colors } from '@/theme/colors'
import { fontFamily } from '@/theme/fonts'
import type { OrderResponse } from '@/types/order.types'
import { cn } from '@/utils/helpers'

const PAGE = 30

/** Gọn số tiền cho cột biểu đồ: 45.000 → 45k, 1.250.000 → 1,3tr. */
const shortMoney = (v: number) =>
  v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1).replace('.', ',')}tr` : v >= 1000 ? `${Math.round(v / 1000)}k` : `${v}`

function WeekChart({ bars }: { bars: DayBar[] }) {
  const max = Math.max(...bars.map((b) => b.fees), 1)
  const total = bars.reduce((s, b) => s + b.fees, 0)
  return (
    <View className="gap-3 rounded-panel border border-line bg-white p-4">
      <View className="flex-row items-baseline justify-between">
        <AppText weight="bold" className="text-base">
          7 ngày gần đây
        </AppText>
        <AppText weight="semibold" className="text-sm text-leaf-700">
          {money(total)}
        </AppText>
      </View>
      <View className="h-36 flex-row items-end gap-2">
        {bars.map((b, i) => {
          const today = i === bars.length - 1
          return (
            <View key={b.key} className="flex-1 items-center gap-1">
              <AppText className="text-xs text-ink-muted">{b.fees > 0 ? shortMoney(b.fees) : ''}</AppText>
              <View
                className={cn('w-full rounded-t-lg', b.fees > 0 ? (today ? 'bg-leaf-700' : 'bg-leaf-500') : 'bg-line')}
                style={{ height: b.fees > 0 ? Math.max(8, (b.fees / max) * 96) : 4 }}
              />
              <AppText
                weight={today ? 'bold' : 'regular'}
                className={cn('text-xs', today ? 'text-leaf-800' : 'text-ink-muted')}
              >
                {b.label}
              </AppText>
            </View>
          )
        })}
      </View>
    </View>
  )
}

function HistoryRow({
  order,
  first,
  onOpenCampaign,
}: {
  order: OrderResponse & { netShippingFee?: number }
  first: boolean
  onOpenCampaign?: (kind: 'trip' | 'order', id: number) => void
}) {
  const isReturnTrip = order.note?.startsWith('__RETURN__:')
  const isCampaignTrip = order.note?.startsWith('__CAMPAIGN_TRIP__:')
  const isCampaignOrd = order.note?.startsWith('__CAMPAIGN_ORD__:')
  const isCamp = isCampaignEarningsTrip(order)
  const returnId = isReturnTrip ? Number(order.note!.split(':')[1]) : null
  const campCode = isCamp ? order.note!.split(':')[1] : null
  const campTargetId = isCamp ? Number(order.note!.split(':')[2]) : null
  const paid = isPaidTrip(order)
  const ok = isDelivered(order)
  const isPaidReturnToShop = !ok && paid && !isCamp
  const netFee = tripNetShipperFee(order)

  return (
    <Pressable
      onPress={() => {
        if (isCamp && campTargetId && onOpenCampaign) {
          onOpenCampaign(isCampaignTrip ? 'trip' : 'order', campTargetId)
          return
        }
        if (isCamp) {
          router.push('/shipper/campaign-orders' as any)
        } else if (isReturnTrip && returnId) {
          router.push({ pathname: '/shipper/return/[id]' as any, params: { id: String(returnId) } })
        } else {
          router.push(`/shipper/order/${orderIdOf(order)}` as any)
        }
      }}
      className={cn('flex-row items-center gap-3 px-4 py-3 active:bg-slate-50', !first && 'border-t border-line')}
    >
      <View className={cn('h-9 w-9 items-center justify-center rounded-full', paid ? 'bg-leaf-50' : 'bg-sale-soft')}>
        {paid ? <CircleCheck size={18} color={colors.leaf700} /> : <CircleX size={18} color={colors.sale} />}
      </View>
      <View className="min-w-0 flex-1 gap-1">
        <View className="flex-row items-start justify-between gap-2">
          <AppText weight="bold" className="flex-1 text-sm leading-snug">
            {isCampaignTrip
              ? `Xe chiến dịch ${campCode}`
              : isCampaignOrd
                ? `Đơn chiến dịch ${campCode} · ${order.recipientName || 'Khách hàng'}`
                : isReturnTrip
                  ? `Hoàn trả #${returnId}`
                  : `#${orderIdOf(order)}`}{' '}
            {!isCamp && `· ${order.recipientName || order.buyerName || 'Khách hàng'}`}
          </AppText>
          <AppText
            weight="bold"
            className={cn('shrink-0 text-sm', paid ? 'text-leaf-700' : 'text-ink-subtle line-through')}
          >
            {paid ? `+${money(netFee)}` : money(0)}
          </AppText>
        </View>
        <AppText className="text-xs leading-snug text-ink-muted">
          {isCamp ? itemsSummary(order) : `Từ ${order.shopName || 'nhà vườn'} · ${itemsSummary(order)}`}
        </AppText>
        <View className="flex-row flex-wrap items-center gap-1.5 pt-0.5">
          <View
            className={cn(
              'rounded-full px-2 py-0.5',
              isCamp
                ? 'bg-leaf-100'
                : isReturnTrip
                  ? 'bg-leaf-50'
                  : isPaidReturnToShop
                    ? 'bg-sun-100'
                    : ok
                      ? 'bg-leaf-50'
                      : 'bg-sale-soft',
            )}
          >
            <AppText
              weight="semibold"
              className={cn(
                'text-xs',
                isCamp
                  ? 'text-leaf-800'
                  : isReturnTrip
                    ? 'text-leaf-800'
                    : isPaidReturnToShop
                      ? 'text-soil-700'
                      : ok
                        ? 'text-leaf-800'
                        : 'text-sale',
              )}
            >
              {isCamp
                ? isCampaignTrip
                  ? 'Chở hàng ra hub'
                  : ok
                    ? 'Giao đơn chiến dịch'
                    : 'Đơn chiến dịch (hỗ trợ cước)'
                : isReturnTrip
                  ? 'Hoàn trả thành công'
                  : isPaidReturnToShop
                    ? 'Hoàn về nhà vườn (có cước)'
                    : ok
                      ? 'Giao thành công'
                      : 'Giao thất bại'}
            </AppText>
          </View>
          {isCod(order) && ok && !isReturnTrip && !isCamp && (
            <View className="rounded-full bg-sun-100 px-2 py-0.5">
              <AppText weight="semibold" className="text-xs text-soil-700">
                Thu COD {money(Number(order.codAmount ?? order.totalAmount ?? 0))}
              </AppText>
            </View>
          )}
        </View>
      </View>
      <ChevronRight size={16} color={colors.inkSubtle} />
    </Pressable>
  )
}

/**
 * Thu nhập và lịch sử chuyến giao. Tổng hợp từ đơn thường, đơn hoàn trả,
 * chuyến xe chiến dịch ra hub và đơn chiến dịch giao tại nhà.
 */
const SOURCE_FILTERS: { value: EarningsSourceFilter; label: string }[] = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'COD', label: 'COD' },
  { value: 'PAYOS', label: 'PayOS' },
  { value: 'RETURN', label: 'Hoàn hàng' },
  { value: 'CAMPAIGN', label: 'Chiến dịch' },
]

export default function ShipperEarnings() {
  const history = useShipperHistory()
  const myReturns = useShipperMyReturns('COMPLETED')
  const hubTrips = useMyHubTrips()
  const campaignOrders = useMyShipperPreOrders()
  const wallet = useMyWallet()
  const [period, setPeriod] = useState<EarningsPeriod>('7d')
  const [sourceFilter, setSourceFilter] = useState<EarningsSourceFilter>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [shown, setShown] = useState(PAGE)

  useFocusEffect(
    useCallback(() => {
      void history.refetch()
      void myReturns.refetch()
      void hubTrips.refetch()
      void campaignOrders.refetch()
      void wallet.refetch()
    }, [history.refetch, myReturns.refetch, hubTrips.refetch, campaignOrders.refetch, wallet.refetch]),
  )

  const all = useMemo(() => {
    const base = history.data ?? []
    const returnTrips: (OrderResponse & { netShippingFee?: number })[] = (myReturns.data ?? [])
      .filter((r) => r.status === 'COMPLETED' && Number(r.returnShippingFee ?? 0) > 0)
      .map((r) => ({
        id: 2_000_000 + r.id,
        orderId: r.orderId,
        status: 'COMPLETED',
        recipientName: r.buyerName || 'Khách hàng',
        recipientPhone: r.buyerPhone || '',
        shippingAddress: r.buyerAddress || '',
        paymentMethod: r.shippingPaymentMethod || 'WALLET',
        note: `__RETURN__:${r.id}`,
        totalAmount: Number(r.refundAmount ?? 0),
        shippingFee: Number(r.returnShippingFee ?? 0),
        shopName: r.shopName,
        createdAt: r.createdAt,
        deliveredAt: r.returnedAt || r.updatedAt || r.createdAt,
        items: [{ productName: r.productName, quantity: r.quantity ?? 1, unitPrice: Number(r.unitPrice ?? 0) }],
      }))
    const doneHubTrips: (OrderResponse & { netShippingFee?: number })[] = (hubTrips.data ?? [])
      .filter((t) => t.status === 'DELIVERED' && Boolean(t.paidAt))
      .map((t) => ({
        id: 1_000_000 + t.tripId,
        orderId: 1_000_000 + t.tripId,
        status: 'COMPLETED',
        recipientName: t.campaignTitle || 'Chiến dịch giải cứu',
        recipientPhone: '',
        shippingAddress: t.stops.map((s) => s.hubName).join(', '),
        paymentMethod: 'WALLET',
        note: `__CAMPAIGN_TRIP__:${t.tripNo}:${t.tripId}`,
        totalAmount: 0,
        shippingFee: Number(t.feeAmount ?? t.netAmount ?? 0),
        netShippingFee: Number(t.netAmount ?? 0),
        shopName: t.collectionSiteName || 'Điểm tập kết',
        createdAt: t.pickupDate || '',
        deliveredAt: t.paidAt || t.deliveredAt || t.pickupDate || '',
        items: [{ productName: `${t.campaignTitle} (${t.totalKg} kg)`, quantity: 1, unitPrice: 0 }],
      }))
    const doneCampaignOrders: (OrderResponse & { netShippingFee?: number })[] = (campaignOrders.data ?? [])
      .filter(
        (o) =>
          o.status === 'DELIVERED' ||
          ((o.status === 'FAILED' || (o.status === 'CANCELLED' && Boolean(o.returnedToHubAt))) &&
            Number(o.shipperIncomeAmount ?? 0) > 0),
      )
      .map((o) => {
        const gross = Number(o.shippingBaseFee ?? o.shippingFee ?? 0)
        const net =
          o.status === 'DELIVERED'
            ? Number(o.shipperIncomeAmount ?? o.shipperEarnEstimate ?? Math.round(gross * 0.97))
            : Number(o.shipperIncomeAmount ?? 0)
        return {
          id: 2_000_000 + o.preOrderId,
          orderId: 2_000_000 + o.preOrderId,
          status: o.status === 'DELIVERED' ? 'DELIVERED' : 'FAILED',
          shipperPaidAt: o.deliveredAt || o.returnedToHubAt || o.readyAt || undefined,
          recipientName: o.recipientName || 'Khách hàng',
          recipientPhone: o.recipientPhone || '',
          shippingAddress: o.shippingAddress || '',
          paymentMethod: 'COD',
          note: `__CAMPAIGN_ORD__:${o.code}:${o.preOrderId}`,
          totalAmount: Number(o.remainingAmount ?? 0),
          shippingFee: gross,
          netShippingFee: net,
          shopName: o.hubName || 'Hub giao hàng',
          createdAt: o.readyAt || '',
          deliveredAt: o.deliveredAt || o.returnedToHubAt || o.readyAt || '',
          items: [{ productName: o.sourceProductName || `Đơn giải cứu ${o.code}`, quantity: o.crateQuantity ?? 1, unitPrice: 0 }],
        }
      })
    return [...base, ...returnTrips, ...doneHubTrips, ...doneCampaignOrders]
  }, [history.data, myReturns.data, hubTrips.data, campaignOrders.data])
  const inRange = useMemo(() => all.filter((o) => inPeriod(o, period)), [all, period])

  const searched = useMemo(() => {
    const bySource = inRange.filter((o) => matchEarningsSource(o, sourceFilter))
    if (!searchQuery.trim()) return bySource
    const q = searchQuery.trim().toLowerCase()
    return bySource.filter((o) => {
      const idStr = String(orderIdOf(o))
      const noteStr = (o.note || '').toLowerCase()
      const buyer = (o.recipientName || o.buyerName || '').toLowerCase()
      const shop = (o.shopName || '').toLowerCase()
      return idStr.includes(q) || noteStr.includes(q) || buyer.includes(q) || shop.includes(q)
    })
  }, [inRange, sourceFilter, searchQuery])

  const summary = useMemo(() => earningsSummary(inRange), [inRange])
  const bars = useMemo(() => dailyFees(all), [all])
  const days = useMemo(() => groupByDay(searched), [searched])

  // Cắt theo số đơn, giữ nguyên nhóm ngày.
  let left = shown
  const visibleDays = days
    .map((d) => {
      const orders = d.orders.slice(0, Math.max(0, left))
      left -= orders.length
      return { ...d, orders }
    })
    .filter((d) => d.orders.length > 0)

  const pickPeriod = (p: EarningsPeriod) => {
    setPeriod(p)
    setShown(PAGE)
  }

  const [campaignDetail, setCampaignDetail] = useState<CampaignHistoryTarget | null>(null)
  const openCampaignRow = (kind: 'trip' | 'order', id: number) => {
    if (kind === 'trip') {
      const trip = (hubTrips.data ?? []).find((t) => t.tripId === id)
      if (trip) setCampaignDetail({ kind: 'trip', trip })
      else router.push('/shipper/campaign-orders' as any)
    } else {
      const ord = (campaignOrders.data ?? []).find((o) => o.preOrderId === id)
      if (ord) setCampaignDetail({ kind: 'order', order: ord })
      else router.push('/shipper/campaign-orders' as any)
    }
  }

  return (
    <SafeAreaView className="flex-1 bg-paper" edges={['top']}>
      <ScrollView
        contentContainerClassName="gap-4 p-4 pb-10"
        refreshControl={
          <RefreshControl
            refreshing={
              history.isRefetching ||
              myReturns.isRefetching ||
              hubTrips.isRefetching ||
              campaignOrders.isRefetching ||
              wallet.isRefetching
            }
            onRefresh={() => {
              void history.refetch()
              void myReturns.refetch()
              void hubTrips.refetch()
              void campaignOrders.refetch()
              void wallet.refetch()
            }}
            tintColor={colors.leaf700}
            colors={[colors.leaf700]}
          />
        }
      >
        <View className="flex-row items-start justify-between gap-3">
          <View className="flex-1 gap-0.5">
            <AppText weight="extrabold" className="text-2xl">
              Thu nhập
            </AppText>
            <AppText className="text-sm text-ink-muted">Phí giao hàng từ các chuyến bạn đã chạy</AppText>
          </View>
          <Pressable
            onPress={() => router.push('/shipper/delivering?tab=history' as any)}
            className="flex-row items-center gap-1 rounded-full border border-leaf-300 bg-leaf-50 px-3 py-1.5 active:bg-leaf-100"
          >
            <ReceiptText size={14} color={colors.leaf800} />
            <AppText weight="bold" className="text-xs text-leaf-800">
              Xem lịch sử đơn
            </AppText>
            <ChevronRight size={14} color={colors.leaf800} />
          </Pressable>
        </View>

        <View className="flex-row rounded-full border border-line bg-white p-1" accessibilityRole="radiogroup">
          {EARNINGS_PERIODS.map((p) => {
            const selected = p.value === period
            return (
              <Pressable
                key={p.value}
                onPress={() => pickPeriod(p.value)}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                className={cn(
                  'min-h-[40px] flex-1 items-center justify-center rounded-full',
                  selected && 'bg-leaf-700',
                )}
              >
                <AppText
                  weight={selected ? 'bold' : 'semibold'}
                  className={cn('text-sm', selected ? 'text-white' : 'text-ink-muted')}
                >
                  {p.label}
                </AppText>
              </Pressable>
            )
          })}
        </View>

        {history.isPending ? (
          <>
            <Skeleton className="h-44 rounded-panel" />
            <Skeleton className="h-48 rounded-panel" />
          </>
        ) : history.isError ? (
          <ErrorState title="Chưa tải được thu nhập" onRetry={() => void history.refetch()} />
        ) : (
          <>
            <View className="gap-4 rounded-panel bg-leaf-700 p-5">
              <View className="gap-1">
                <View className="flex-row items-center gap-1.5">
                  <Wallet size={16} color={colors.sun300} />
                  <AppText weight="semibold" className="text-sm text-leaf-100">
                    Tổng thu nhập thực nhận
                  </AppText>
                </View>
                <AppText weight="extrabold" className="text-3xl text-white">
                  {money(summary.fees)}
                </AppText>
                <AppText className="text-xs text-leaf-100">
                  Cước gộp: {money(summary.grossFees)} · Phí sàn (3% đơn lẻ · 0% chuyến xe): -{money(summary.platformFees)}
                </AppText>
              </View>
              <View className="flex-row rounded-2xl bg-white/10 py-3">
                {[
                  { label: 'Giao xong', value: String(summary.delivered) },
                  { label: 'Hoàn có cước', value: String(summary.paidReturns) },
                  { label: 'Thất bại', value: String(summary.failed) },
                  { label: 'Đạt', value: summary.successRate != null ? `${summary.successRate}%` : '—' },
                ].map((s, i) => (
                  <View
                    key={s.label}
                    className={cn('flex-1 items-center gap-0.5', i > 0 && 'border-l border-white/20')}
                  >
                    <AppText weight="extrabold" className="text-base text-sun-300">
                      {s.value}
                    </AppText>
                    <AppText className="text-xs text-leaf-100">{s.label}</AppText>
                  </View>
                ))}
              </View>
            </View>

            {/* Số dư ví, Ký quỹ COD & Cước tạm giữ */}
            <Pressable
              onPress={() => router.push('/shipper/wallet' as any)}
              className="flex-row items-center justify-between rounded-panel border border-leaf-200 bg-white p-4 active:bg-slate-50"
            >
              <View className="flex-1 gap-0.5 pr-2">
                <AppText className="text-xs text-ink-muted">Số dư khả dụng trong ví</AppText>
                <AppText
                  weight="extrabold"
                  className={cn(
                    'text-lg',
                    Number(wallet.data?.availableBalance ?? Number(wallet.data?.balance ?? 0) - Number(wallet.data?.codReserved ?? 0)) < 0
                      ? 'text-sale'
                      : 'text-leaf-700',
                  )}
                >
                  {money(
                    Number(
                      wallet.data?.availableBalance ??
                        Number(wallet.data?.balance ?? 0) - Number(wallet.data?.codReserved ?? 0),
                    ),
                  )}
                </AppText>
                {Number(wallet.data?.codReserved ?? 0) > 0 && (
                  <AppText className="text-xs text-indigo-800">
                    Đang ký quỹ COD: {money(Number(wallet.data?.codReserved ?? 0))}
                  </AppText>
                )}
                {Number(wallet.data?.frozenBalance ?? 0) > 0 && (
                  <View className="flex-row items-center gap-1 pt-0.5">
                    <Clock size={12} color={colors.soil600} />
                    <AppText className="text-xs text-amber-800">
                      Đang tạm giữ (chờ hoàn tất): {money(Number(wallet.data?.frozenBalance ?? 0))}
                    </AppText>
                  </View>
                )}
              </View>
              <View className="flex-row items-center gap-1 rounded-lg border border-leaf-200 bg-leaf-50 px-3 py-1.5">
                <Wallet size={13} color={colors.leaf700} />
                <AppText weight="bold" className="text-xs text-leaf-700">
                  Mở ví
                </AppText>
              </View>
            </Pressable>

            {/* Phân tích nguồn thu nhập */}
            <View className="gap-2 rounded-panel border border-line bg-white p-4">
              <AppText weight="bold" className="text-sm text-ink">
                Nguồn thu nhập theo hình thức
              </AppText>
              <View className="gap-1.5 pt-1">
                <View className="flex-row items-center justify-between">
                  <AppText className="text-xs text-ink-muted">Đơn PayOS / Ví ({summary.prepaidCount} chuyến)</AppText>
                  <AppText weight="bold" className="text-xs text-leaf-700">
                    +{money(summary.prepaidFees)}
                  </AppText>
                </View>
                <View className="flex-row items-center justify-between">
                  <AppText className="text-xs text-ink-muted">Đơn COD ({summary.codCount} chuyến)</AppText>
                  <AppText weight="bold" className="text-xs text-leaf-700">
                    +{money(summary.codFees)}
                  </AppText>
                </View>
                <View className="flex-row items-center justify-between">
                  <AppText className="text-xs text-ink-muted">
                    Hoàn về nhà vườn & Hoàn trả ({summary.returnCount} chuyến)
                  </AppText>
                  <AppText weight="bold" className="text-xs text-leaf-700">
                    +{money(summary.returnFees)}
                  </AppText>
                </View>
                <View className="flex-row items-center justify-between">
                  <AppText className="text-xs text-ink-muted">
                    Chuyến xe & Đơn chiến dịch ({summary.campaignCount} chuyến)
                  </AppText>
                  <AppText weight="bold" className="text-xs text-leaf-700">
                    +{money(summary.campaignFees)}
                  </AppText>
                </View>
              </View>
            </View>

            {summary.cod > 0 && (
              <View className="flex-row items-center gap-3 rounded-panel border border-amber-200 bg-amber-50 p-4">
                <View className="h-10 w-10 items-center justify-center rounded-full bg-amber-100">
                  <Banknote size={20} color={colors.soil600} />
                </View>
                <View className="min-w-0 flex-1">
                  <AppText className="text-xs text-amber-800">Tiền hàng đã thu hộ (đơn COD)</AppText>
                  <AppText weight="extrabold" className="text-lg text-amber-900">
                    {money(summary.cod)}
                  </AppText>
                </View>
              </View>
            )}

            <WeekChart bars={bars} />

            <View className="flex-row items-center gap-2 rounded-xl bg-leaf-50 p-3">
              <Info size={15} color={colors.leaf700} />
              <AppText className="flex-1 text-xs leading-relaxed text-leaf-800">
                Thu nhập thực nhận đã trừ 3% phí sàn CapNong và được cộng vào ví tài xế.
              </AppText>
            </View>

            <View className="flex-row items-center justify-between pt-1">
              <AppText weight="bold" className="text-lg">
                Lịch sử chuyến giao
              </AppText>
              {Boolean(searchQuery) && (
                <AppText className="text-xs text-leaf-700 font-medium">
                  Khớp {searched.length} đơn
                </AppText>
              )}
            </View>

            {/* Ô tìm kiếm đơn */}
            <View className="flex-row items-center gap-2 rounded-xl border border-line bg-white px-3 py-2">
              <Search size={16} color={colors.inkMuted} />
              <TextInput
                placeholder="Tìm theo mã đơn #123, tên khách, nhà vườn..."
                value={searchQuery}
                onChangeText={setSearchQuery}
                className="flex-1 text-sm text-ink p-0"
                style={{ fontFamily: fontFamily.regular }}
                placeholderTextColor={colors.inkSubtle}
              />
              {Boolean(searchQuery) && (
                <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
                  <X size={16} color={colors.inkMuted} />
                </Pressable>
              )}
            </View>

            {/* Chip lọc theo nguồn tiền */}
            <View className="flex-row flex-wrap gap-2">
              {SOURCE_FILTERS.map((f) => {
                const active = sourceFilter === f.value
                return (
                  <Pressable
                    key={f.value}
                    onPress={() => {
                      setSourceFilter(f.value)
                      setShown(PAGE)
                    }}
                    className={cn(
                      'rounded-full border px-3 py-1.5',
                      active ? 'border-leaf-700 bg-leaf-700' : 'border-line bg-white',
                    )}
                  >
                    <AppText weight="bold" className={cn('text-xs', active ? 'text-white' : 'text-ink-muted')}>
                      {f.label}
                    </AppText>
                  </Pressable>
                )
              })}
            </View>

            {visibleDays.length === 0 ? (
              <EmptyState
                icon={<ReceiptText size={32} color={colors.leaf600} />}
                title="Chưa có chuyến nào"
                description={
                  period === 'all'
                    ? 'Nhận đơn ở tab Đơn mới, giao xong sẽ hiện ở đây.'
                    : 'Không có chuyến nào trong khoảng này. Thử chọn "Tất cả".'
                }
              />
            ) : (
              visibleDays.map((d) => (
                <View key={d.key} className="gap-2">
                  <View className="flex-row items-baseline justify-between px-1">
                    <AppText weight="bold" className="text-sm text-ink-muted">
                      {d.title}
                    </AppText>
                    <AppText weight="semibold" className="text-sm text-ink-muted">
                      {money(d.fees)}
                    </AppText>
                  </View>
                  <View className="rounded-panel border border-line bg-white">
                    {d.orders.map((o, i) => (
                      <HistoryRow
                        key={`${o.note ?? 'ord'}-${orderIdOf(o)}`}
                        order={o}
                        first={i === 0}
                        onOpenCampaign={openCampaignRow}
                      />
                    ))}
                  </View>
                </View>
              ))
            )}

            {searched.length > shown && (
              <Button
                title={`Xem thêm ${Math.min(PAGE, searched.length - shown)} chuyến`}
                variant="outline"
                onPress={() => setShown((n) => n + PAGE)}
              />
            )}
          </>
        )}
      </ScrollView>
      <CampaignHistoryDetailSheet target={campaignDetail} onClose={() => setCampaignDetail(null)} />
    </SafeAreaView>
  )
}
