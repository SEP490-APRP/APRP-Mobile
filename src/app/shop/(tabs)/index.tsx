import AsyncStorage from '@react-native-async-storage/async-storage'
import { Image } from 'expo-image'
import { router } from 'expo-router'
import {
  AlertTriangle,
  BadgeCheck,
  ChevronRight,
  Coins,
  Flame,
  Gift,
  HelpCircle,
  Lightbulb,
  Megaphone,
  MessageSquare,
  PackageCheck,
  Plus,
  ShoppingBag,
  Wallet,
} from 'lucide-react-native'
import { useEffect, useMemo, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AppText, Skeleton } from '@/components/ui'
import { NotificationBellButton } from '@/features/notification'
import {
  formatKg,
  formatVnd,
  useMyRegistrations,
  useOpenFarmCalls,
  useProposalInvites,
} from '@/features/campaign'
import { useConversations } from '@/features/chat'
import { comboToCard, mysteryToCard } from '@/features/combo'
import { money, resolveProductPrices } from '@/features/product'
import { useMyProfile } from '@/features/profile'
import {
  greeting,
  ListingRow,
  listingStatus,
  ShopGuideModal,
  shopGuideStorageKey,
  ShopOrderRow,
  shopOrderStats,
  StatTile,
  useMyShopBoxes,
  useMyShopCombos,
  useMyShopProducts,
  useShopDisputes,
  useShopOrders,
  useShopReviewReport,
  useShopWallet,
  visibleShopOrders,
  type ShopOrderTab,
} from '@/features/shop'
import { useAuth } from '@/stores'
import { colors } from '@/theme/colors'
import { cn } from '@/utils/helpers'

const openOrders = (tab: ShopOrderTab) => router.navigate({ pathname: '/shop/orders', params: { tab } })

type ListingTab = 'PRODUCT' | 'COMBO' | 'BOX'
type PeriodType = 'week' | 'month' | 'all'

const LISTING_TABS: { id: ListingTab; label: string }[] = [
  { id: 'PRODUCT', label: 'Nông sản' },
  { id: 'COMBO', label: 'Combo' },
  { id: 'BOX', label: 'Túi mù' },
]

const PREVIEW = 5

export default function ShopDashboard() {
  const { user } = useAuth()
  const profile = useMyProfile()
  const orders = useShopOrders({ page: 0, size: 50 })
  const products = useMyShopProducts()
  const combos = useMyShopCombos()
  const boxes = useMyShopBoxes()
  const walletQuery = useShopWallet()
  const reviewReport = useShopReviewReport()
  const disputesQuery = useShopDisputes(0, 5, 'PENDING')
  const openCalls = useOpenFarmCalls()
  const myRegistrations = useMyRegistrations()
  const proposalInvites = useProposalInvites()
  const { data: convs } = useConversations()

  const [tab, setTab] = useState<ListingTab>('PRODUCT')
  const [period, setPeriod] = useState<PeriodType>('week')
  const [refreshing, setRefreshing] = useState(false)
  const [guideOpen, setGuideOpen] = useState(false)

  useEffect(() => {
    const key = shopGuideStorageKey(user?.id)
    let cancelled = false
    AsyncStorage.getItem(key)
      .then((val) => {
        if (!cancelled && val !== '1') setGuideOpen(true)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [user?.id])

  const closeGuide = () => {
    setGuideOpen(false)
    AsyncStorage.setItem(shopGuideStorageKey(user?.id), '1').catch(() => {})
  }

  const p = profile.data
  const shopName = p?.shopName || p?.fullName || user?.shopName || user?.name || 'Gian hàng của bạn'
  const logo = p?.logoUrl || p?.avatar || user?.avatar
  const verified = p?.status === 'ACTIVE'

  const stats = shopOrderStats(orders.data?.content)
  const recent = visibleShopOrders(orders.data?.content).slice(0, 4)
  const productList = products.data ?? []
  const comboList = combos.data ?? []
  const boxList = boxes.data ?? []

  const wallet = walletQuery.data
  const availableBalance = Math.max(0, Number(wallet?.availableBalance ?? wallet?.balance ?? 0))
  const avgRating = reviewReport.data?.averageRating ?? 0
  const pendingDisputes = disputesQuery.data?.totalElements ?? 0
  const openCallsList = openCalls.data ?? []
  const myLotsList = myRegistrations.data ?? []
  const pendingProposalInvites = (proposalInvites.data ?? []).filter((p) => p.myInvite?.status === 'PENDING').length
  const featuredCall = openCallsList[0]
  const featuredRemainingKg = featuredCall
    ? Math.max(0, featuredCall.targetVolumeKg - Number(featuredCall.approvedSurplusKg ?? 0))
    : 0

  // Tổng số tin nhắn chưa đọc
  const totalUnreadChat = useMemo(() => {
    if (!convs) return 0
    return convs.reduce((acc, c) => acc + (c.unreadCount ?? 0), 0)
  }, [convs])

  const refresh = async () => {
    setRefreshing(true)
    await Promise.all([
      profile.refetch(),
      orders.refetch(),
      products.refetch(),
      combos.refetch(),
      boxes.refetch(),
      walletQuery.refetch(),
      reviewReport.refetch(),
      disputesQuery.refetch(),
      openCalls.refetch(),
      myRegistrations.refetch(),
      proposalInvites.refetch(),
    ])
    setRefreshing(false)
  }

  // Tính toán biểu đồ 7 ngày trong tuần từ danh sách đơn hàng thực tế của Shop
  const chartDays = useMemo(() => {
    const dayNames = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
    const result = dayNames.map((day) => ({
      day,
      completed: 0,
      processing: 0,
    }))

    const orderList = orders.data?.content ?? []
    const now = new Date()
    const currentDayOfWeek = (now.getDay() + 6) % 7 // 0 là T2, 6 là CN
    const monday = new Date(now)
    monday.setDate(now.getDate() - currentDayOfWeek)
    monday.setHours(0, 0, 0, 0)

    const sunday = new Date(monday)
    sunday.setDate(monday.getDate() + 6)
    sunday.setHours(23, 59, 59, 999)

    orderList.forEach((order) => {
      const dateStr = (order as any).createdAt || (order as any).orderDate || (order as any).sentAt
      if (!dateStr) return
      const orderDate = new Date(dateStr)
      if (orderDate >= monday && orderDate <= sunday) {
        const orderDayIndex = (orderDate.getDay() + 6) % 7
        if (orderDayIndex >= 0 && orderDayIndex < 7) {
          if (order.status === 'COMPLETED' || order.status === 'DELIVERED') {
            result[orderDayIndex].completed += 1
          } else if (
            order.status === 'CONFIRMED' ||
            order.status === 'READY' ||
            order.status === 'SHIPPING' ||
            order.status === 'PICKED_UP' ||
            order.status === 'PENDING' ||
            order.status === 'PAID'
          ) {
            result[orderDayIndex].processing += 1
          }
        }
      }
    })

    return result
  }, [orders.data?.content])

  const hasAnyChartData = useMemo(
    () => chartDays.some((d) => d.completed > 0 || d.processing > 0),
    [chartDays],
  )

  const maxDayTotal = useMemo(() => {
    const max = Math.max(...chartDays.map((d) => d.completed + d.processing), 5)
    return max
  }, [chartDays])

  // Chỉ số KPI đồng bộ theo kỳ lọc (Tuần / Tháng / Tất cả)
  const periodStats = useMemo(() => {
    const allRevenue = Number(wallet?.totalRevenueAllTime ?? 0)
    const orderList = (orders.data?.content ?? []).filter((o) => o.status !== 'AWAITING_PAYMENT')
    const isRevenueOrder = (status?: string | null) => status === 'COMPLETED' || status === 'DELIVERED'

    let cutoff: Date | null = null
    if (period === 'week') {
      const now = new Date()
      cutoff = new Date(now)
      const currentDayOfWeek = (now.getDay() + 6) % 7
      cutoff.setDate(now.getDate() - currentDayOfWeek)
      cutoff.setHours(0, 0, 0, 0)
    } else if (period === 'month') {
      const now = new Date()
      cutoff = new Date(now)
      cutoff.setDate(1)
      cutoff.setHours(0, 0, 0, 0)
    }

    const filtered = cutoff
      ? orderList.filter((order) => {
          const dateStr = (order as any).createdAt || (order as any).orderDate
          return Boolean(dateStr && new Date(dateStr) >= cutoff)
        })
      : orderList

    let ordersRev = 0
    let completedCount = 0
    let rescueKg = 0
    filtered.forEach((order) => {
      if (isRevenueOrder(order.status)) {
        completedCount += 1
        ordersRev += Number(order.totalAmount || 0)
        order.items?.forEach((item) => {
          rescueKg += Number(item.quantityKg || item.quantity || 1)
        })
      }
    })

    return {
      revenue: period === 'all' ? Math.max(allRevenue, ordersRev) : ordersRev,
      completedCount,
      totalCount: filtered.length,
      rescueKg,
    }
  }, [wallet?.totalRevenueAllTime, period, orders.data?.content])

  const displayRevenue = periodStats.revenue

  const rows =
    tab === 'PRODUCT'
      ? productList.slice(0, PREVIEW).map((x) => {
          const { basePrice, price, hasDiscount, discountPercent } = resolveProductPrices(x)
          const stock = Number(x.stockQuantity ?? x.stock ?? 0)
          const unit = x.unit || 'kg'
          return {
            key: `p${x.id ?? x.productId}`,
            name: x.productName || x.name || 'Nông sản',
            image: x.primaryImageUrl || x.imageUrl || x.image || x.images?.[0]?.imageUrl,
            priceText: `${money(price)}/${unit}`,
            originalPriceText: hasDiscount ? money(basePrice) : undefined,
            discountPercent: hasDiscount ? discountPercent : undefined,
            stockText: stock > 0 && stock <= 5 ? `Sắp hết · còn ${stock} ${unit}` : `Còn ${stock} ${unit}`,
            lowStock: stock > 0 && stock <= 5,
            status: listingStatus(x.status),
          }
        })
      : tab === 'COMBO'
        ? comboList.slice(0, PREVIEW).map((x) => {
            const c = comboToCard(x)
            return {
              key: c.key,
              name: c.name,
              image: c.imageUrl,
              priceText: money(c.price),
              originalPriceText: undefined as string | undefined,
              discountPercent: undefined as number | undefined,
              stockText: c.stock > 0 && c.stock <= 5 ? `Sắp hết · còn ${c.stock}` : `Đã bán ${c.sold}/${c.sold + c.stock}`,
              lowStock: c.stock > 0 && c.stock <= 5,
              status: listingStatus(x.status),
            }
          })
        : boxList.slice(0, PREVIEW).map((x) => {
            const c = mysteryToCard(x)
            return {
              key: c.key,
              name: c.name,
              image: c.imageUrl,
              priceText: money(c.price),
              originalPriceText: undefined as string | undefined,
              discountPercent: undefined as number | undefined,
              stockText: c.stock > 0 && c.stock <= 5 ? `Sắp hết · còn ${c.stock}` : `Đã bán ${c.sold}/${c.sold + c.stock}`,
              lowStock: c.stock > 0 && c.stock <= 5,
              status: listingStatus(x.status, x.isActive),
            }
          })

  const tabTotal = tab === 'PRODUCT' ? productList.length : tab === 'COMBO' ? comboList.length : boxList.length

  return (
    <SafeAreaView className="flex-1 bg-leaf-800" edges={['top']}>
      <ScrollView
        className="flex-1 bg-paper"
        contentContainerClassName="pb-12"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor="#ffffff"
            colors={[colors.leaf700]}
          />
        }
      >
        {/* Header Hero với chuông thông báo & icon tin nhắn */}
        <View className="bg-leaf-800 px-4 pb-6 pt-2">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-3 flex-1 min-w-0 pr-3">
              <View className="h-12 w-12 items-center justify-center overflow-hidden rounded-2xl border-2 border-white/60 bg-sun-300">
                {logo ? (
                  <Image source={{ uri: logo }} style={{ width: 48, height: 48 }} contentFit="cover" />
                ) : (
                  <AppText weight="extrabold" className="text-xl text-leaf-800">
                    {shopName.charAt(0).toUpperCase()}
                  </AppText>
                )}
              </View>
              <View className="min-w-0 flex-1">
                <AppText className="text-xs text-leaf-200">{greeting()}</AppText>
                <View className="flex-row items-center gap-1.5">
                  <AppText weight="extrabold" numberOfLines={1} className="text-base text-white">
                    {shopName}
                  </AppText>
                  {verified && <BadgeCheck size={16} color={colors.sun300} />}
                </View>
              </View>
            </View>

            {/* Các icon thao tác trên Header: Hướng dẫn, Thông báo & Tin nhắn */}
            <View className="flex-row items-center gap-2">
              <Pressable
                onPress={() => setGuideOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Hướng dẫn sử dụng"
                className="h-10 w-10 items-center justify-center rounded-full bg-white/15 active:bg-white/25"
              >
                <HelpCircle size={18} color="#ffffff" />
              </Pressable>

              <NotificationBellButton role="shop" variant="translucent" size={18} />

              <Pressable
                onPress={() => router.push('/shop/chat' as any)}
                accessibilityLabel="Tin nhắn khách hàng"
                className="relative h-10 w-10 items-center justify-center rounded-full bg-white/15 active:bg-white/25"
              >
                <MessageSquare size={18} color="#ffffff" />
                {totalUnreadChat > 0 && (
                  <View className="absolute -top-1 -right-1 h-5 min-w-[20px] items-center justify-center rounded-full bg-sale px-1 border border-leaf-800">
                    <AppText weight="extrabold" className="text-[10px] text-white">
                      {totalUnreadChat}
                    </AppText>
                  </View>
                )}
              </Pressable>
            </View>
          </View>

          {/* Quick Wallet Bar ở chân header */}
          <Pressable
            onPress={() => router.push('/shop/wallet' as any)}
            className="mt-4 flex-row items-center justify-between rounded-2xl bg-white/10 px-4 py-3 active:bg-white/15"
          >
            <View className="flex-row items-center gap-2">
              <Wallet size={16} color={colors.sun300} />
              <AppText className="text-xs text-leaf-100">Số dư khả dụng:</AppText>
              <AppText weight="extrabold" className="text-sm text-sun-300">
                {walletQuery.isLoading ? '...' : money(availableBalance)}
              </AppText>
            </View>
            <View className="flex-row items-center gap-1">
              <AppText weight="bold" className="text-xs text-white">
                Rút tiền
              </AppText>
              <ChevronRight size={14} color="#ffffff" />
            </View>
          </Pressable>
        </View>

        <View className="p-4 gap-4">
          {/* Lối Tắt Thao Tác Nhanh (Quick Actions Grid) */}
          <View className="flex-row gap-2">
            <Pressable
              onPress={() => router.push('/shop/product/new' as any)}
              className="flex-1 items-center justify-center rounded-2xl border border-line bg-white py-3 active:bg-leaf-50"
            >
              <View className="h-10 w-10 items-center justify-center rounded-full bg-emerald-50">
                <Plus size={20} color="#059669" />
              </View>
              <AppText weight="bold" className="mt-1.5 text-[11px] text-ink text-center">
                Đăng Bán
              </AppText>
            </Pressable>

            <Pressable
              onPress={() => router.push('/shop/bundle' as any)}
              className="flex-1 items-center justify-center rounded-2xl border border-line bg-white py-3 active:bg-leaf-50"
            >
              <View className="h-10 w-10 items-center justify-center rounded-full bg-amber-50">
                <Gift size={20} color="#d97706" />
              </View>
              <AppText weight="bold" className="mt-1.5 text-[11px] text-ink text-center">
                Tạo Combo
              </AppText>
            </Pressable>

            <Pressable
              onPress={() => router.push('/shop/wallet' as any)}
              className="flex-1 items-center justify-center rounded-2xl border border-line bg-white py-3 active:bg-leaf-50"
            >
              <View className="h-10 w-10 items-center justify-center rounded-full bg-leaf-50">
                <Coins size={20} color="#326318" />
              </View>
              <AppText weight="bold" className="mt-1.5 text-[11px] text-ink text-center">
                Ví Tiền
              </AppText>
            </Pressable>

            <Pressable
              onPress={() => router.push('/shop/disputes' as any)}
              className="relative flex-1 items-center justify-center rounded-2xl border border-line bg-white py-3 active:bg-leaf-50"
            >
              <View className="h-10 w-10 items-center justify-center rounded-full bg-rose-50">
                <AlertTriangle size={20} color="#e11d48" />
              </View>
              {pendingDisputes > 0 && (
                <View className="absolute top-2 right-2 h-4 min-w-[16px] items-center justify-center rounded-full bg-sale px-1">
                  <AppText weight="extrabold" className="text-[9px] text-white">
                    {pendingDisputes}
                  </AppText>
                </View>
              )}
              <AppText weight="bold" className="mt-1.5 text-[11px] text-ink text-center">
                Khiếu Nại
              </AppText>
            </Pressable>
          </View>

          {/* Trọng tâm hệ thống: Chiến dịch giải cứu */}
          <View className="gap-3 rounded-panel border border-amber-200 bg-white p-4">
            <View className="flex-row items-center justify-between gap-2">
              <View className="flex-row items-center gap-2.5 flex-1 min-w-0">
                <View className="h-10 w-10 items-center justify-center rounded-xl bg-orange-50">
                  <Flame size={20} color="#ea580c" />
                </View>
                <View className="min-w-0 flex-1">
                  <AppText weight="extrabold" className="text-base text-ink">
                    Chiến dịch giải cứu
                  </AppText>
                  <AppText className="text-xs text-ink-muted">
                    Góp lô thu mua tập trung · Chi trả minh bạch 70/30
                  </AppText>
                </View>
              </View>
              {openCallsList.length > 0 && (
                <View className="rounded-full bg-orange-100 px-2.5 py-1">
                  <AppText weight="bold" className="text-xs text-orange-800">
                    {openCallsList.length} đang mở
                  </AppText>
                </View>
              )}
            </View>

            {pendingProposalInvites > 0 && (
              <Pressable
                onPress={() => router.navigate({ pathname: '/shop/campaigns', params: { tab: 'propose' } } as any)}
                className="flex-row items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 active:bg-amber-100"
              >
                <Lightbulb size={16} color="#b45309" />
                <AppText weight="semibold" className="flex-1 text-xs text-amber-900">
                  Có {pendingProposalInvites} lời mời đồng góp chiến dịch từ nhà vườn lân cận. Chạm để xem.
                </AppText>
                <ChevronRight size={15} color="#b45309" />
              </Pressable>
            )}

            <View className="flex-row gap-2.5">
              <Pressable
                onPress={() => router.navigate({ pathname: '/shop/campaigns', params: { tab: 'calls' } } as any)}
                className="flex-1 rounded-2xl border border-line/70 bg-paper p-3 active:bg-leaf-50"
              >
                <AppText weight="bold" className="text-xs text-ink-muted">
                  Đang kêu gọi
                </AppText>
                <AppText weight="extrabold" className="mt-1 text-lg text-orange-700">
                  {openCallsList.length} chiến dịch
                </AppText>
                <AppText className="mt-0.5 text-xs text-ink-muted">Mở nhận góp lô</AppText>
              </Pressable>

              <Pressable
                onPress={() => router.navigate({ pathname: '/shop/campaigns', params: { tab: 'mine' } } as any)}
                className="flex-1 rounded-2xl border border-line/70 bg-paper p-3 active:bg-leaf-50"
              >
                <AppText weight="bold" className="text-xs text-ink-muted">
                  Lô đã góp
                </AppText>
                <AppText weight="extrabold" className="mt-1 text-lg text-leaf-800">
                  {myLotsList.length} lô hàng
                </AppText>
                <AppText className="mt-0.5 text-xs text-leaf-700">Theo dõi duyệt & cân</AppText>
              </Pressable>
            </View>

            {featuredCall ? (
              <Pressable
                onPress={() => router.push(`/shop/campaign/${featuredCall.campaignId}` as any)}
                className="gap-1.5 rounded-2xl border border-leaf-200 bg-leaf-50/70 p-3 active:bg-leaf-100"
              >
                <View className="flex-row items-center gap-1.5">
                  <Megaphone size={14} color={colors.leaf700} />
                  <AppText weight="bold" className="text-xs text-leaf-800">
                    Đợt thu mua nổi bật
                  </AppText>
                </View>
                <AppText weight="extrabold" numberOfLines={2} className="text-sm text-ink">
                  {featuredCall.title}
                </AppText>
                <AppText className="text-xs text-ink-muted">
                  Thu mua <AppText weight="bold" className="text-xs text-leaf-800">{formatVnd(featuredCall.rescuePricePerKg)}/kg</AppText>
                  {' · '}Còn cần gom <AppText weight="bold" className="text-xs text-ink">{formatKg(featuredRemainingKg)}</AppText>
                </AppText>
              </Pressable>
            ) : (
              <View className="rounded-2xl border border-dashed border-line-strong bg-paper px-3.5 py-2.5">
                <AppText className="text-xs text-ink-muted">
                  Hiện chưa có đợt kêu gọi mới. Nếu vườn đang tồn nông sản, bạn có thể tự đề xuất chiến dịch giải cứu.
                </AppText>
              </View>
            )}

            <View className="flex-row gap-2">
              <Pressable
                onPress={() => router.navigate({ pathname: '/shop/campaigns', params: { tab: 'calls' } } as any)}
                accessibilityRole="button"
                className="min-h-[44px] flex-1 flex-row items-center justify-center gap-1.5 rounded-xl bg-leaf-700 px-3 active:bg-leaf-800"
              >
                <Flame size={16} color="#ffffff" />
                <AppText weight="bold" className="text-xs text-white">
                  Xem & Góp lô ngay
                </AppText>
              </Pressable>
              <Pressable
                onPress={() => router.navigate({ pathname: '/shop/campaigns', params: { tab: 'propose' } } as any)}
                accessibilityRole="button"
                className="min-h-[44px] flex-row items-center justify-center gap-1.5 rounded-xl border border-leaf-700 bg-white px-3.5 active:bg-leaf-50"
              >
                <Lightbulb size={15} color={colors.leaf700} />
                <AppText weight="bold" className="text-xs text-leaf-700">
                  Đề xuất mới
                </AppText>
              </Pressable>
            </View>
          </View>

          {/* Báo Cáo Hiệu Quả & Doanh Thu (từ RevenueReport.tsx & TongQuan.jsx) */}
          <View className="rounded-panel border border-line bg-white p-4 gap-3.5">
            <View className="gap-2.5">
              <View>
                <AppText weight="extrabold" className="text-base text-ink">
                  Hiệu Quả Kinh Doanh
                </AppText>
                <AppText className="text-xs text-ink-muted">
                  Doanh số mùa vụ & nông sản giải cứu
                </AppText>
              </View>

              {/* Bộ lọc kỳ - tách hàng riêng để không cắt chữ và dễ chạm */}
              <View className="flex-row rounded-xl bg-paper p-1 border border-line/60">
                {(['week', 'month', 'all'] as const).map((p) => (
                  <Pressable
                    key={p}
                    onPress={() => setPeriod(p)}
                    className={cn(
                      'flex-1 items-center rounded-lg py-1.5',
                      period === p ? 'bg-leaf-700 shadow-xs' : 'bg-transparent',
                    )}
                  >
                    <AppText
                      weight="bold"
                      className={cn('text-xs', period === p ? 'text-white' : 'text-ink-muted')}
                    >
                      {p === 'week' ? 'Tuần này' : p === 'month' ? 'Tháng này' : 'Tất cả'}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            </View>

            {/* 4 Thẻ chỉ số chính - chữ tối thiểu 12px cho dễ đọc */}
            <View className="gap-2.5">
              <View className="flex-row gap-2.5">
                <View className="flex-1 rounded-2xl bg-paper p-3 border border-line/60">
                  <AppText weight="bold" className="text-xs text-ink-muted">
                    {period === 'week' ? 'Doanh thu tuần' : period === 'month' ? 'Doanh thu tháng' : 'Tổng doanh thu'}
                  </AppText>
                  <AppText weight="extrabold" numberOfLines={1} className="mt-1 text-lg text-leaf-800">
                    {money(displayRevenue)}
                  </AppText>
                  <AppText className="mt-0.5 text-xs text-leaf-700 font-semibold">
                    {period === 'week' ? 'Đơn tuần này' : period === 'month' ? 'Đơn tháng này' : 'Toàn thời gian'}
                  </AppText>
                </View>

                <View className="flex-1 rounded-2xl bg-paper p-3 border border-line/60">
                  <AppText weight="bold" className="text-xs text-ink-muted">
                    Đơn hoàn thành
                  </AppText>
                  <AppText weight="extrabold" numberOfLines={1} className="mt-1 text-lg text-ink">
                    {periodStats.completedCount} đơn
                  </AppText>
                  <AppText className="mt-0.5 text-xs text-blue-700 font-semibold">
                    {periodStats.totalCount > 0
                      ? `${Math.round((periodStats.completedCount / periodStats.totalCount) * 100)}% thành công`
                      : 'Chưa có đơn'}
                  </AppText>
                </View>
              </View>

              <View className="flex-row gap-2.5">
                <View className="flex-1 rounded-2xl bg-paper p-3 border border-line/60">
                  <AppText weight="bold" className="text-xs text-ink-muted">
                    Đánh giá shop
                  </AppText>
                  <AppText weight="extrabold" numberOfLines={1} className="mt-1 text-lg text-ink">
                    {avgRating > 0 ? avgRating.toFixed(1) : '–'} ⭐
                  </AppText>
                  <AppText className="mt-0.5 text-xs text-amber-700 font-semibold">
                    {avgRating >= 4.5 ? 'Rất tích cực' : avgRating >= 3.5 ? 'Tích cực' : avgRating > 0 ? 'Cần cải thiện' : 'Chưa có đánh giá'}
                  </AppText>
                </View>

                <View className="flex-1 rounded-2xl bg-paper p-3 border border-line/60">
                  <AppText weight="bold" className="text-xs text-ink-muted">
                    Nông sản giải cứu
                  </AppText>
                  <AppText weight="extrabold" numberOfLines={1} className="mt-1 text-lg text-leaf-800">
                    {periodStats.rescueKg > 0 ? `${periodStats.rescueKg.toLocaleString('vi-VN')} kg` : '0 kg'}
                  </AppText>
                  <AppText className="mt-0.5 text-xs text-leaf-700 font-semibold">
                    {periodStats.rescueKg > 0 ? 'Đã giao tới khách' : 'Chờ hoàn tất đơn'}
                  </AppText>
                </View>
              </View>
            </View>

            {/* Stacked Bar Chart theo các ngày trong tuần (phong cách CapNong_Exe2 TongQuan.jsx) */}
            <View className="mt-1 border-t border-line pt-3">
              <View className="flex-row flex-wrap items-center justify-between gap-2 mb-2">
                <AppText weight="bold" className="text-xs text-ink">
                  Biểu đồ đơn hàng trong tuần
                </AppText>
                <View className="flex-row items-center gap-3">
                  <View className="flex-row items-center gap-1.5">
                    <View className="h-2.5 w-2.5 rounded-full bg-leaf-700" />
                    <AppText className="text-xs text-ink-subtle">Giao xong</AppText>
                  </View>
                  <View className="flex-row items-center gap-1.5">
                    <View className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                    <AppText className="text-xs text-ink-subtle">Đang làm</AppText>
                  </View>
                </View>
              </View>

              {!hasAnyChartData && (
                <AppText className="pt-2 text-center text-xs text-ink-muted">
                  Tuần này chưa có đơn hàng nào
                </AppText>
              )}

              <View className={cn(hasAnyChartData ? 'h-32 pt-4' : 'h-16 pt-3', 'flex-row items-end justify-between px-2')}>
                {chartDays.map((d, idx) => {
                  const compHeight = Math.max(6, (d.completed / maxDayTotal) * 80)
                  const procHeight = Math.max(4, (d.processing / maxDayTotal) * 40)
                  const hasData = d.completed > 0 || d.processing > 0
                  return (
                    <View key={idx} className="flex-1 items-center justify-end gap-1.5">
                      <View className="w-5 items-center justify-end">
                        {hasData ? (
                          <View style={{ height: compHeight + procHeight }} className="w-full rounded-t-md overflow-hidden">
                            <View style={{ height: procHeight }} className="w-full bg-amber-400" />
                            <View style={{ height: compHeight }} className="w-full bg-leaf-700" />
                          </View>
                        ) : (
                          <View className="h-1.5 w-full rounded-full bg-line" />
                        )}
                      </View>
                      <AppText weight="bold" className="text-xs text-ink-muted">
                        {d.day}
                      </AppText>
                    </View>
                  )
                })}
              </View>
            </View>
          </View>

          {/* Cần Xử Lý Ngay (Đơn hàng chờ xác nhận) - Chống sập layout Flexbox */}
          <View className="gap-2.5">
            <View className="flex-row items-baseline justify-between">
              <AppText weight="extrabold" className="text-base text-ink">
                Cần Xử Lý Ngay
              </AppText>
              <Pressable onPress={() => openOrders(stats.needsConfirm > 0 ? 'TO_CONFIRM' : stats.toPack > 0 ? 'PACKING' : 'ALL')}>
                <AppText weight="bold" className="text-xs text-leaf-700">
                  Xem tất cả ({stats.needsConfirm + stats.toPack})
                </AppText>
              </Pressable>
            </View>

            <View className="flex-row gap-3">
              <StatTile
                icon={ShoppingBag}
                label="Chờ xác nhận"
                value={String(stats.needsConfirm)}
                hint={stats.needsConfirm > 0 ? 'Cần xác nhận ngay' : 'Đã xử lý xong'}
                tone={stats.needsConfirm > 0 ? 'amber' : 'leaf'}
                onPress={() => openOrders('TO_CONFIRM')}
              />
              <StatTile
                icon={PackageCheck}
                label="Đang chuẩn bị"
                value={String(stats.toPack)}
                hint="Đóng gói chờ lấy"
                tone="leaf"
                onPress={() => openOrders('PACKING')}
              />
            </View>
          </View>

          {/* Đơn Hàng Gần Đây */}
          <View className="gap-2.5">
            <View className="flex-row items-baseline justify-between">
              <AppText weight="extrabold" className="text-base text-ink">
                Đơn hàng gần đây
              </AppText>
              <Pressable onPress={() => openOrders('ALL')}>
                <AppText weight="bold" className="text-xs text-leaf-700">
                  Quản lý đơn →
                </AppText>
              </Pressable>
            </View>

            {orders.isPending ? (
              <View className="gap-2">
                <Skeleton className="h-16 rounded-panel" />
                <Skeleton className="h-16 rounded-panel" />
              </View>
            ) : recent.length === 0 ? (
              <View className="rounded-panel border border-line bg-white p-6 items-center">
                <AppText className="text-xs text-ink-muted">Chưa có đơn hàng nào</AppText>
              </View>
            ) : (
              <View className="overflow-hidden rounded-panel border border-line bg-white px-3.5">
                {recent.map((order, i) => (
                  <Pressable
                    key={order.orderId ?? order.id ?? i}
                    onPress={() =>
                      router.push({
                        pathname: '/shop/order/[id]',
                        params: { id: String(order.orderId ?? order.id) },
                      })
                    }
                    className={cn(i > 0 && 'border-t border-line')}
                  >
                    <ShopOrderRow order={order} />
                  </Pressable>
                ))}
              </View>
            )}
          </View>

          {/* Kho Tin Đăng & Sản Phẩm */}
          <View className="gap-2.5">
            <View className="flex-row items-baseline justify-between">
              <AppText weight="extrabold" className="text-base text-ink">
                Kho tin đăng ({tabTotal})
              </AppText>
              <Pressable onPress={() => router.navigate('/shop/products')}>
                <AppText weight="bold" className="text-xs text-leaf-700">
                  Xem tất cả →
                </AppText>
              </Pressable>
            </View>

            {/* Filter Tabs */}
            <View className="flex-row rounded-2xl border border-line bg-white p-1">
              {LISTING_TABS.map((t) => (
                <Pressable
                  key={t.id}
                  onPress={() => setTab(t.id)}
                  className={cn(
                    'flex-1 items-center justify-center rounded-xl py-2',
                    tab === t.id ? 'bg-leaf-700 shadow-xs' : 'bg-transparent',
                  )}
                >
                  <AppText
                    weight="bold"
                    className={cn('text-xs', tab === t.id ? 'text-white' : 'text-ink-muted')}
                  >
                    {t.label}
                  </AppText>
                </Pressable>
              ))}
            </View>

            {rows.length === 0 ? (
              <View className="rounded-panel border border-line bg-white p-6 items-center">
                <AppText className="text-xs text-ink-muted">Chưa có sản phẩm nào</AppText>
              </View>
            ) : (
              <View className="overflow-hidden rounded-panel border border-line bg-white px-3.5">
                {rows.map((row, i) => (
                  <Pressable
                    key={row.key}
                    onPress={() => router.navigate('/shop/products')}
                    className={cn(i > 0 && 'border-t border-line')}
                  >
                    <ListingRow
                      name={row.name}
                      image={row.image}
                      priceText={row.priceText}
                      originalPriceText={row.originalPriceText}
                      discountPercent={row.discountPercent}
                      stockText={row.stockText}
                      lowStock={row.lowStock}
                      status={row.status}
                    />
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        </View>
      </ScrollView>

      <ShopGuideModal visible={guideOpen} onClose={closeGuide} />
    </SafeAreaView>
  )
}
