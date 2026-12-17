import * as Clipboard from 'expo-clipboard'
import { router, useLocalSearchParams } from 'expo-router'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  Gift,
  Landmark,
  MousePointer,
  Package,
  PackageCheck,
  Plus,
  Share2,
  ShoppingBag,
  Sparkles,
  Store,
  Tag,
  TrendingUp,
  Wallet as WalletIcon,
} from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import { Image, Platform, Pressable, RefreshControl, ScrollView, Share, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AppText, Skeleton } from '@/components/ui'
import { BackButton } from '@/features/auth/components'
import {
  useMyReferralCommissions,
  useMyReferralLinks,
  useReferralDashboard,
} from '@/features/referral'
import {
  MobileWalletTransactionList,
  TopupSheet,
  WithdrawHistoryList,
  useConfirmTopup,
  useMyWallet,
  useMyWalletTransactions,
  useMyWithdrawals,
} from '@/features/wallet'
import { useUiStore } from '@/stores'
import { colors } from '@/theme/colors'
import { getErrorMessage } from '@/utils/errors'
import { buildReferralShareUrl, cn } from '@/utils/helpers'
import type { ReferralTargetType } from '@/services/referral.types'

const money = (n: number) => `${Number(n || 0).toLocaleString('vi-VN')}đ`

const formatRate = (rate?: number) => {
  if (rate == null) return '2%'
  const pct = rate > 1 ? rate : rate * 100
  return `${Number(pct.toFixed(1))}%`
}

const getTargetMeta = (targetType: ReferralTargetType, targetId: number) => {
  switch (targetType) {
    case 'PRODUCT':
      return {
        label: 'Sản phẩm',
        Icon: ShoppingBag,
        open: () => router.push({ pathname: '/buyer/product/[id]', params: { id: String(targetId) } }),
      }
    case 'BUILD_COMBO':
      return {
        label: 'Combo',
        Icon: Package,
        open: () => router.push({ pathname: '/buyer/combo/[id]', params: { id: String(targetId), kind: 'BUILD_COMBO' } }),
      }
    case 'MYSTERY_BOX':
      return {
        label: 'Túi mù',
        Icon: Gift,
        open: () => router.push({ pathname: '/buyer/combo/[id]', params: { id: String(targetId), kind: 'MYSTERY_BOX' } }),
      }
    case 'SHOP':
    default:
      return {
        label: 'Nhà vườn',
        Icon: Store,
        open: () => router.push({ pathname: '/buyer/shop/[id]', params: { id: String(targetId) } }),
      }
  }
}

const formatDateText = (dateVal?: unknown) => {
  if (!dateVal) return 'Gần đây'
  if (Array.isArray(dateVal)) {
    const [y, mo, d, h = 0, mi = 0] = dateVal
    const date = new Date(y, mo - 1, d, h, mi)
    return Number.isNaN(date.getTime()) ? 'Gần đây' : date.toLocaleDateString('vi-VN')
  }
  const date = new Date(dateVal as string | number)
  return Number.isNaN(date.getTime()) ? 'Gần đây' : date.toLocaleDateString('vi-VN')
}

export default function BuyerWalletScreen() {
  const { orderCode, tab: tabParam } = useLocalSearchParams<{ orderCode?: string; tab?: string }>()
  const [tab, setTab] = useState<'affiliate' | 'history' | 'withdraw'>(
    tabParam === 'affiliate' ? 'affiliate' : 'history',
  )
  const [linksPage, setLinksPage] = useState(0)
  const [commissionsPage, setCommissionsPage] = useState(0)
  const [copiedCode, setCopiedCode] = useState<string | null>(null)
  const [topupOpen, setTopupOpen] = useState(false)
  const confirmTopup = useConfirmTopup()
  const showToast = useUiStore((s) => s.showToast)
  const handledOrderCode = useRef<string | null>(null)

  useEffect(() => {
    if (tabParam === 'affiliate') setTab('affiliate')
  }, [tabParam])

  useEffect(() => {
    const code = typeof orderCode === 'string' ? orderCode : ''
    if (!code || handledOrderCode.current === code) return
    handledOrderCode.current = code
    confirmTopup.mutate(code, {
      onSuccess: (t) => {
        if (t.status === 'PAID') showToast(`Đã nạp thành công ${money(Number(t.amount))} vào ví.`)
        else if (t.status === 'CANCELLED') showToast('Lệnh nạp tiền đã huỷ, ví không thay đổi.')
        else showToast('Đang chờ PayOS xác nhận thanh toán.')
      },
      onError: (err) => showToast(getErrorMessage(err, 'Không kiểm tra được lệnh nạp tiền.')),
      onSettled: () => router.setParams({ orderCode: undefined }),
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderCode])

  const walletQuery = useMyWallet()
  const txQuery = useMyWalletTransactions(0, 50)
  const withdrawalsQuery = useMyWithdrawals()
  const dashboardQuery = useReferralDashboard()
  const linksQuery = useMyReferralLinks({ page: linksPage, size: 10 })
  const commissionsQuery = useMyReferralCommissions({ page: commissionsPage, size: 10 })

  const w = walletQuery.data
  const pendingWithdrawTotal = (withdrawalsQuery.data ?? [])
    .filter((item) => item.status === 'PENDING')
    .reduce((sum, item) => sum + Number(item.amount || 0), 0)
  const tx = txQuery.data
  const d = dashboardQuery.data
  const links = linksQuery.data?.content ?? []
  const commissions = commissionsQuery.data?.content ?? []

  const refreshing =
    walletQuery.isRefetching ||
    txQuery.isRefetching ||
    withdrawalsQuery.isRefetching ||
    dashboardQuery.isRefetching ||
    linksQuery.isRefetching ||
    commissionsQuery.isRefetching

  const handleRefresh = () => {
    void walletQuery.refetch()
    void txQuery.refetch()
    void withdrawalsQuery.refetch()
    void dashboardQuery.refetch()
    void linksQuery.refetch()
    void commissionsQuery.refetch()
  }

  const handleCopyLink = async (code: string, shareUrl: string) => {
    try {
      const normalized = buildReferralShareUrl(code, shareUrl)
      await Clipboard.setStringAsync(normalized)
      setCopiedCode(code)
      showToast('Đã sao chép link tiếp thị!')
      setTimeout(() => setCopiedCode(null), 2000)
    } catch {
      showToast('Không thể sao chép liên kết.')
    }
  }

  const handleShareLink = async (name: string, code: string, shareUrl: string) => {
    try {
      const normalized = buildReferralShareUrl(code, shareUrl)
      await Share.share(
        Platform.OS === 'ios'
          ? { title: name, url: normalized }
          : { title: name, message: `🌱 Giới thiệu bạn ${name} trên CapNong: ${normalized}` },
      )
    } catch {
      // ignore
    }
  }

  return (
    <SafeAreaView className="flex-1 bg-paper" edges={['top']}>
      {/* Top Header */}
      <View className="flex-row items-center gap-2 border-b border-line bg-paper px-4 py-3">
        <BackButton onPress={() => (router.canGoBack() ? router.back() : router.replace('/buyer/(tabs)/account'))} />
        <AppText accessibilityRole="header" weight="extrabold" className="flex-1 text-base text-ink">
          Ví của tôi & Tiếp thị
        </AppText>
      </View>

      <ScrollView
        contentContainerClassName="gap-4 p-4 pb-12"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.leaf700}
            colors={[colors.leaf700]}
          />
        }
      >
        {/* Main Balance Banner */}
        {walletQuery.isPending ? (
          <Skeleton className="h-36 w-full rounded-panel" />
        ) : (
          <View className="gap-2 rounded-panel bg-leaf-700 p-5 shadow-sm">
            <View className="flex-row items-center justify-between">
              <AppText weight="bold" className="text-xs uppercase tracking-wider text-white/80">
                SỐ DƯ KHẢ DỤNG · VÍ NGƯỜI MUA
              </AppText>
              <WalletIcon size={18} color="#ffffff" />
            </View>
            <AppText weight="extrabold" className="text-3xl text-white">
              {money(Number(w?.availableBalance ?? w?.balance ?? 0))}
            </AppText>
            <View className="mt-1 flex-row items-start justify-between gap-2 border-t border-white/20 pt-2.5">
              <View className="flex-1">
                <AppText className="text-[10px] text-sun-200">Đang chờ rút</AppText>
                <AppText weight="bold" className="text-xs text-sun-300">
                  {money(pendingWithdrawTotal)}
                </AppText>
              </View>
              <View className="flex-1 border-l border-white/15 pl-2">
                <AppText className="text-[10px] text-white/75">Đã rút</AppText>
                <AppText weight="bold" className="text-xs text-white">
                  {money(Number(w?.totalWithdrawn ?? 0))}
                </AppText>
              </View>
              <View className="flex-1 border-l border-white/15 pl-2">
                <AppText className="text-[10px] text-white/75">Hoa hồng chờ</AppText>
                <AppText weight="bold" className="text-xs text-white">
                  {money(d?.pendingCommission ?? 0)}
                </AppText>
              </View>
            </View>
            <Pressable
              onPress={() => setTopupOpen(true)}
              className="mt-2 flex-row items-center justify-center gap-1.5 rounded-2xl bg-white py-2.5 active:opacity-90"
            >
              <Plus size={16} color={colors.leaf700} />
              <AppText weight="extrabold" className="text-xs text-leaf-700">
                Nạp tiền vào ví qua PayOS
              </AppText>
            </Pressable>
          </View>
        )}

        {/* Tab Toggle */}
        <View className="flex-row rounded-2xl bg-line/40 p-1">
          <Pressable
            onPress={() => setTab('history')}
            className={cn(
              'flex-1 flex-row items-center justify-center gap-1 rounded-xl py-2.5',
              tab === 'history' ? 'bg-white shadow-sm' : '',
            )}
          >
            <Clock size={13} color={tab === 'history' ? colors.leaf700 : colors.inkMuted} />
            <AppText
              weight="bold"
              className={cn('text-[11px]', tab === 'history' ? 'text-leaf-700' : 'text-ink-muted')}
            >
              Biến động ví
            </AppText>
          </Pressable>
          <Pressable
            onPress={() => setTab('withdraw')}
            className={cn(
              'flex-1 flex-row items-center justify-center gap-1 rounded-xl py-2.5',
              tab === 'withdraw' ? 'bg-white shadow-sm' : '',
            )}
          >
            <Landmark size={13} color={tab === 'withdraw' ? colors.leaf700 : colors.inkMuted} />
            <AppText
              weight="bold"
              className={cn('text-[11px]', tab === 'withdraw' ? 'text-leaf-700' : 'text-ink-muted')}
            >
              Rút tiền
            </AppText>
          </Pressable>
          <Pressable
            onPress={() => setTab('affiliate')}
            className={cn(
              'flex-1 flex-row items-center justify-center gap-1 rounded-xl py-2.5',
              tab === 'affiliate' ? 'bg-white shadow-sm' : '',
            )}
          >
            <Sparkles size={13} color={tab === 'affiliate' ? colors.leaf700 : colors.inkMuted} />
            <AppText
              weight="bold"
              className={cn('text-[11px]', tab === 'affiliate' ? 'text-leaf-700' : 'text-ink-muted')}
            >
              Tiếp thị
            </AppText>
          </Pressable>
        </View>

        {/* TAB: AFFILIATE */}
        {tab === 'affiliate' && (
          <View className="gap-4">
            {/* 4 Stats Cards */}
            <View className="flex-row gap-3">
              <View className="flex-1 rounded-2xl border border-line bg-white p-3.5 shadow-xs">
                <View className="flex-row items-center gap-1">
                  <MousePointer size={14} color={colors.leaf700} />
                  <AppText weight="bold" className="text-[10px] uppercase text-ink-muted">
                    Lượt Click
                  </AppText>
                </View>
                <AppText weight="extrabold" className="mt-1 text-xl text-ink">
                  {d?.totalClicks ?? 0}
                </AppText>
              </View>

              <View className="flex-1 rounded-2xl border border-line bg-white p-3.5 shadow-xs">
                <View className="flex-row items-center gap-1">
                  <PackageCheck size={14} color={colors.leaf700} />
                  <AppText weight="bold" className="text-[10px] uppercase text-ink-muted">
                    Đơn chốt
                  </AppText>
                </View>
                <AppText weight="extrabold" className="mt-1 text-xl text-ink">
                  {d?.totalOrders ?? 0}
                </AppText>
              </View>
            </View>

            <View className="flex-row gap-3">
              <View className="flex-1 rounded-2xl border border-line bg-white p-3.5 shadow-xs">
                <View className="flex-row items-center gap-1">
                  <TrendingUp size={14} color={colors.leaf700} />
                  <AppText weight="bold" className="text-[10px] uppercase text-ink-muted">
                    Hoa hồng đã nhận
                  </AppText>
                </View>
                <AppText weight="extrabold" className="mt-1 text-lg text-leaf-700">
                  {money(d?.totalEarned ?? 0)}
                </AppText>
              </View>

              <View className="flex-1 rounded-2xl border border-line bg-white p-3.5 shadow-xs">
                <View className="flex-row items-center gap-1">
                  <Tag size={14} color={colors.leaf700} />
                  <AppText weight="bold" className="text-[10px] uppercase text-ink-muted">
                    Tỷ lệ hoa hồng
                  </AppText>
                </View>
                <AppText weight="extrabold" className="mt-1 text-lg text-ink">
                  {formatRate(d?.defaultCommissionRate)}
                </AppText>
                <AppText className="mt-0.5 text-[9px] text-ink-muted">
                  Hiệu lực 7 ngày · Không giới hạn đơn
                </AppText>
              </View>
            </View>

            {/* Links section */}
            <View className="rounded-panel border border-line bg-white p-4 shadow-xs">
              <View className="flex-row items-center justify-between mb-3">
                <AppText weight="extrabold" className="text-sm text-ink">
                  Liên kết tiếp thị của tôi ({linksQuery.data?.totalElements ?? links.length})
                </AppText>
              </View>

              {linksQuery.isPending ? (
                <Skeleton className="h-20 w-full rounded-card" />
              ) : links.length === 0 ? (
                <View className="items-center py-6">
                  <Share2 size={32} color={colors.inkMuted} />
                  <AppText weight="bold" className="mt-2 text-xs text-ink">
                    Chưa tạo liên kết nào
                  </AppText>
                  <AppText className="mt-0.5 text-center text-[11px] text-ink-muted">
                    Mở sản phẩm, combo, túi mù hoặc nhà vườn bất kỳ và bấm Chia sẻ để tạo link nhận hoa hồng {formatRate(d?.defaultCommissionRate)}.
                  </AppText>
                </View>
              ) : (
                <View className="gap-3">
                  {links.map((item) => {
                    const meta = getTargetMeta(item.targetType, item.targetId)
                    const TargetIcon = meta.Icon
                    return (
                      <View
                        key={item.id}
                        className="rounded-2xl border border-line bg-paper p-3 gap-2"
                      >
                        <Pressable onPress={meta.open} className="flex-row gap-3">
                          {item.targetImageUrl ? (
                            <Image
                              source={{ uri: item.targetImageUrl }}
                              className="h-14 w-14 rounded-xl"
                              resizeMode="cover"
                            />
                          ) : (
                            <View className="h-14 w-14 items-center justify-center rounded-xl bg-leaf-50">
                              <TargetIcon size={22} color={colors.leaf700} />
                            </View>
                          )}
                          <View className="flex-1 justify-center">
                            <View className="flex-row items-center gap-1.5 mb-0.5">
                              <View className="rounded bg-leaf-50 px-1.5 py-0.5">
                                <AppText weight="bold" className="text-[9px] text-leaf-700">
                                  {meta.label}
                                </AppText>
                              </View>
                              <View className="rounded bg-emerald-50 px-1.5 py-0.5">
                                <AppText weight="bold" className="text-[9px] text-emerald-700">
                                  {formatRate(item.commissionRate ?? d?.defaultCommissionRate)}
                                </AppText>
                              </View>
                            </View>
                            <AppText weight="bold" numberOfLines={2} className="text-xs leading-snug text-ink">
                              {item.targetName}
                            </AppText>
                            <AppText className="text-[11px] text-ink-muted">
                              Mã: <AppText weight="bold" className="text-leaf-700">{item.referralCode}</AppText> · Lượt xem: <AppText weight="bold">{item.clicksCount}</AppText>
                            </AppText>
                          </View>
                        </Pressable>

                        <View className="flex-row gap-2 border-t border-line/60 pt-2">
                          <Pressable
                            onPress={meta.open}
                            className="flex-row items-center justify-center gap-1 rounded-xl border border-line bg-white px-3 py-1.5"
                          >
                            <ExternalLink size={12} color={colors.ink} />
                            <AppText weight="bold" className="text-xs text-ink">
                              Xem
                            </AppText>
                          </Pressable>

                          <Pressable
                            onPress={() => void handleCopyLink(item.referralCode, item.shareUrl)}
                            className="flex-1 flex-row items-center justify-center gap-1 rounded-xl border border-leaf-700 bg-white py-1.5"
                          >
                            {copiedCode === item.referralCode ? (
                              <>
                                <Check size={12} color={colors.leaf700} />
                                <AppText weight="bold" className="text-xs text-leaf-700">
                                  Đã chép
                                </AppText>
                              </>
                            ) : (
                              <>
                                <Copy size={12} color={colors.leaf700} />
                                <AppText weight="bold" className="text-xs text-leaf-700">
                                  Sao chép
                                </AppText>
                              </>
                            )}
                          </Pressable>

                          <Pressable
                            onPress={() => void handleShareLink(item.targetName, item.referralCode, item.shareUrl)}
                            className="flex-1 flex-row items-center justify-center gap-1 rounded-xl bg-leaf-700 py-1.5"
                          >
                            <Share2 size={12} color="#ffffff" />
                            <AppText weight="bold" className="text-xs text-white">
                              Chia sẻ
                            </AppText>
                          </Pressable>
                        </View>
                      </View>
                    )
                  })}

                  {(linksQuery.data?.totalPages ?? 1) > 1 && (
                    <View className="flex-row items-center justify-end gap-2 pt-1">
                      <Pressable
                        disabled={linksPage === 0}
                        onPress={() => setLinksPage((p) => Math.max(0, p - 1))}
                        className="flex-row items-center gap-1 rounded-lg border border-line px-2.5 py-1 disabled:opacity-40"
                      >
                        <ChevronLeft size={14} color={colors.ink} />
                        <AppText weight="bold" className="text-xs text-ink">Trước</AppText>
                      </Pressable>
                      <AppText className="text-xs text-ink-muted">
                        {linksPage + 1}/{linksQuery.data?.totalPages}
                      </AppText>
                      <Pressable
                        disabled={linksPage + 1 >= (linksQuery.data?.totalPages ?? 1)}
                        onPress={() => setLinksPage((p) => p + 1)}
                        className="flex-row items-center gap-1 rounded-lg border border-line px-2.5 py-1 disabled:opacity-40"
                      >
                        <AppText weight="bold" className="text-xs text-ink">Sau</AppText>
                        <ChevronRight size={14} color={colors.ink} />
                      </Pressable>
                    </View>
                  )}
                </View>
              )}
            </View>

            {/* Commissions section */}
            <View className="rounded-panel border border-line bg-white p-4 shadow-xs">
              <AppText weight="extrabold" className="text-sm text-ink mb-3">
                Lịch sử hoa hồng chi tiết ({commissionsQuery.data?.totalElements ?? commissions.length})
              </AppText>

              {commissionsQuery.isPending ? (
                <Skeleton className="h-20 w-full rounded-card" />
              ) : commissions.length === 0 ? (
                <AppText className="py-4 text-center text-xs text-ink-muted">
                  Chưa có hoa hồng phát sinh từ đơn hàng
                </AppText>
              ) : (
                <View className="gap-2.5">
                  {commissions.map((c) => (
                    <View
                      key={c.id}
                      className="flex-row items-center justify-between rounded-xl border border-line bg-paper p-3"
                    >
                      <View className="flex-1 pr-2">
                        <AppText weight="bold" className="text-xs leading-snug text-ink">
                          {c.productName}
                        </AppText>
                        <AppText className="text-[10px] text-ink-muted">
                          Đơn #{c.orderId} · {formatDateText(c.createdAt)}
                        </AppText>
                        <View className="mt-1 self-start">
                          {c.status === 'COMPLETED' && (
                            <View className="rounded-full bg-emerald-100 px-2 py-0.5">
                              <AppText weight="bold" className="text-[9px] text-emerald-800">
                                Đã vào ví
                              </AppText>
                            </View>
                          )}
                          {c.status === 'PENDING' && (
                            <View className="rounded-full bg-amber-100 px-2 py-0.5">
                              <AppText weight="bold" className="text-[9px] text-amber-800">
                                Chờ quyết toán
                              </AppText>
                            </View>
                          )}
                          {c.status === 'CANCELLED' && (
                            <View className="rounded-full bg-red-100 px-2 py-0.5">
                              <AppText weight="bold" className="text-[9px] text-red-700">
                                Đã hủy
                              </AppText>
                            </View>
                          )}
                        </View>
                      </View>

                      <View className="items-end">
                        <AppText weight="extrabold" className="text-sm text-leaf-700">
                          +{money(c.commissionAmount)}
                        </AppText>
                        <AppText className="text-[10px] text-ink-muted">
                          {formatRate(c.commissionRate)} / {money(c.baseAmount)}
                        </AppText>
                      </View>
                    </View>
                  ))}

                  {(commissionsQuery.data?.totalPages ?? 1) > 1 && (
                    <View className="flex-row items-center justify-end gap-2 pt-1">
                      <Pressable
                        disabled={commissionsPage === 0}
                        onPress={() => setCommissionsPage((p) => Math.max(0, p - 1))}
                        className="flex-row items-center gap-1 rounded-lg border border-line px-2.5 py-1 disabled:opacity-40"
                      >
                        <ChevronLeft size={14} color={colors.ink} />
                        <AppText weight="bold" className="text-xs text-ink">Trước</AppText>
                      </Pressable>
                      <AppText className="text-xs text-ink-muted">
                        {commissionsPage + 1}/{commissionsQuery.data?.totalPages}
                      </AppText>
                      <Pressable
                        disabled={commissionsPage + 1 >= (commissionsQuery.data?.totalPages ?? 1)}
                        onPress={() => setCommissionsPage((p) => p + 1)}
                        className="flex-row items-center gap-1 rounded-lg border border-line px-2.5 py-1 disabled:opacity-40"
                      >
                        <AppText weight="bold" className="text-xs text-ink">Sau</AppText>
                        <ChevronRight size={14} color={colors.ink} />
                      </Pressable>
                    </View>
                  )}
                </View>
              )}
            </View>
          </View>
        )}

        {/* TAB: WALLET BALANCE HISTORY */}
        {tab === 'history' && (
          <View className="gap-3">
            <MobileWalletTransactionList
              items={tx?.content ?? []}
              withdrawals={withdrawalsQuery.data}
              isLoading={txQuery.isPending}
              showCommissionTab={true}
              emptyText="Hoa hồng tiếp thị hoặc biến động ví sẽ ghi nhận tại đây khi đơn hoàn tất."
            />
          </View>
        )}

        {/* TAB: WITHDRAWAL HISTORY */}
        {tab === 'withdraw' && <WithdrawHistoryList />}
      </ScrollView>
      <TopupSheet
        visible={topupOpen}
        onClose={() => setTopupOpen(false)}
        returnPath="/buyer/wallet"
        onPaid={handleRefresh}
      />
    </SafeAreaView>
  )
}
