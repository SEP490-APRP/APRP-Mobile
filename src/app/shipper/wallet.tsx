import { router } from 'expo-router'
import { ArrowUpRight, Clock, Plus, RefreshCw, ShieldCheck } from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, RefreshControl, ScrollView, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AppText, Button, ErrorState, Skeleton } from '@/components/ui'
import { BackButton } from '@/features/auth/components'
import { money } from '@/features/product'
import {
  MobileWalletTransactionList,
  TopupSheet,
  WithdrawHistoryList,
  WithdrawSheet,
  useConfirmTopup,
  useMyTopups,
  useMyWallet,
  useMyWalletTransactions,
  useMyWithdrawals,
} from '@/features/wallet'
import { useUiStore } from '@/stores'
import { colors } from '@/theme/colors'

import { cn } from '@/utils/helpers'

/** Ví shipper: số dư khả dụng, ký quỹ COD, cước tạm giữ, nạp ví PayOS, rút tiền về ngân hàng, lịch sử. */
export default function ShipperWallet() {
  const wallet = useMyWallet()
  const [txSize, setTxSize] = useState(50)
  const tx = useMyWalletTransactions(0, txSize)
  const topups = useMyTopups()
  const confirmTopup = useConfirmTopup()
  const withdrawals = useMyWithdrawals()
  const showToast = useUiStore((s) => s.showToast)
  const [topupOpen, setTopupOpen] = useState(false)
  const [withdrawOpen, setWithdrawOpen] = useState(false)
  const [historyTab, setHistoryTab] = useState<'tx' | 'withdraw'>('tx')
  const w = wallet.data
  const rawBalance = Number(w?.balance ?? 0)
  const codReserved = Number(w?.codReserved ?? 0)
  const availableAmount = Number(w?.availableBalance ?? rawBalance - codReserved)
  const negative = rawBalance < 0 || availableAmount < 0
  const refreshing = wallet.isRefetching || tx.isRefetching || withdrawals.isRefetching || topups.isRefetching
  const pendingTopups = (topups.data ?? []).filter((item) => item.status === 'PENDING')
  const pendingWithdrawTotal = (withdrawals.data ?? [])
    .filter((item) => item.status === 'PENDING')
    .reduce((sum, item) => sum + Number(item.amount || 0), 0)
  const allTxs = tx.data?.content ?? []
  const hasMoreTxs = Number(tx.data?.totalElements ?? 0) > allTxs.length

  return (
    <SafeAreaView className="flex-1 bg-paper" edges={['top', 'bottom']}>
      <View className="flex-row items-center gap-2 px-4 py-3">
        <BackButton onPress={() => (router.canGoBack() ? router.back() : router.replace('/shipper/account'))} />
        <AppText accessibilityRole="header" weight="extrabold" className="flex-1 text-base">
          Ví tài xế
        </AppText>
      </View>
      <ScrollView
        contentContainerClassName="gap-4 p-4 pb-10"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              void wallet.refetch()
              void tx.refetch()
              void topups.refetch()
              void withdrawals.refetch()
            }}
            tintColor={colors.leaf700}
            colors={[colors.leaf700]}
          />
        }
      >
        {wallet.isPending ? (
          <Skeleton className="h-40 w-full rounded-panel" />
        ) : wallet.isError ? (
          <ErrorState onRetry={() => void wallet.refetch()} />
        ) : (
          <>
            <View className={cn('gap-1 rounded-panel p-5', negative ? 'bg-sale' : 'bg-leaf-700')}>
              <AppText weight="bold" className="text-xs uppercase text-white/80">
                Số dư khả dụng
              </AppText>
              <AppText weight="extrabold" className="text-3xl text-white">
                {money(availableAmount)}
              </AppText>
              <AppText className="text-xs text-white/85">
                {rawBalance < 0
                  ? 'Ví chính âm (do COD chưa nộp hoặc phí/bồi thường phát sinh)'
                  : codReserved > 0
                    ? `Tổng ví ${money(rawBalance)} − Ký quỹ COD ${money(codReserved)} = Khả dụng ${money(availableAmount)}`
                    : `Tổng số dư ${money(rawBalance)}`}
              </AppText>
              {pendingWithdrawTotal > 0 && (
                <AppText weight="semibold" className="text-xs text-sun-300">
                  Đang chờ duyệt rút: {money(pendingWithdrawTotal)}
                </AppText>
              )}
              <View className="mt-3 flex-row gap-2">
                <Button
                  title="Nạp ví"
                  icon={Plus}
                  variant="outline"
                  onPress={() => setTopupOpen(true)}
                  className="min-h-[44px] flex-1 bg-white"
                />
                <Button
                  title="Rút tiền"
                  icon={ArrowUpRight}
                  variant="outline"
                  onPress={() => setWithdrawOpen(true)}
                  className="min-h-[44px] flex-1 bg-white"
                  disabled={availableAmount < 50000}
                />
              </View>
              {availableAmount < 50000 && (
                <AppText className="mt-2 text-xs text-sun-300">
                  Cần tối thiểu 50.000đ số dư khả dụng để rút tiền về ngân hàng.
                </AppText>
              )}
            </View>
            <View className="flex-row gap-3">
              <Stat
                icon={<ShieldCheck size={16} color="#4338ca" />}
                label="Đang ký quỹ COD"
                value={money(Number(w?.codReserved ?? 0))}
                hint="Giữ chỗ đơn COD · giảm khả dụng"
                accent="indigo"
              />
              <Stat
                icon={<Clock size={16} color="#b45309" />}
                label="Cước tạm giữ"
                value={money(Number(w?.frozenBalance ?? 0))}
                hint="Cộng vào ví chính khi hoàn tất"
                accent="amber"
              />
            </View>
            <View className="rounded-card bg-leaf-50 p-3">
              <AppText className="text-xs leading-relaxed text-leaf-800">
                Đơn COD: số dư khả dụng phải đủ tiền thu của khách mới nhận được. Giao xong, tiền mặt bạn thu chính là tiền
                ký quỹ nên ví bị trừ đúng số này. Bạn có thể yêu cầu rút tiền về tài khoản ngân hàng bất cứ lúc nào (tối thiểu 50.000đ).
              </AppText>
            </View>

            {pendingTopups.length > 0 && (
              <View className="gap-2 rounded-card border border-amber-200 bg-amber-50 p-3.5">
                <AppText weight="bold" className="text-xs text-amber-900">
                  Bạn có {pendingTopups.length} giao dịch nạp PayOS đang chờ đối soát
                </AppText>
                {pendingTopups.slice(0, 3).map((t) => (
                  <View key={t.id} className="flex-row items-center justify-between gap-2 border-t border-amber-200/70 pt-2">
                    <View className="flex-1">
                      <AppText weight="bold" className="text-xs text-ink">
                        +{money(t.amount)}
                      </AppText>
                      <AppText className="text-xs text-ink-muted">Mã #{t.orderCode}</AppText>
                    </View>
                    <Pressable
                      disabled={confirmTopup.isPending}
                      onPress={() => {
                        confirmTopup.mutate(t.orderCode, {
                          onSuccess: (checked) => {
                            if (checked.status === 'PAID') showToast('Đã cộng tiền nạp vào ví!')
                            else if (checked.status === 'CANCELLED') showToast('Giao dịch nạp đã bị huỷ.')
                            else showToast('PayOS vẫn đang xử lý giao dịch này.')
                          },
                          onError: () => showToast('Chưa kiểm tra được trạng thái PayOS.'),
                        })
                      }}
                      className="flex-row items-center gap-1 rounded-lg border border-amber-400 bg-white px-2.5 py-1.5"
                    >
                      <RefreshCw size={12} color="#b45309" />
                      <AppText weight="bold" className="text-xs text-amber-900">
                        Kiểm tra lại
                      </AppText>
                    </Pressable>
                  </View>
                ))}
              </View>
            )}
          </>
        )}

        {/* Tab chuyển đổi Lịch sử */}
        <View className="mt-2 flex-row rounded-xl border border-line bg-slate-100 p-1">
          <Pressable
            onPress={() => setHistoryTab('tx')}
            className={cn(
              'flex-1 items-center justify-center rounded-lg py-2',
              historyTab === 'tx' ? 'bg-white shadow-sm' : '',
            )}
          >
            <AppText
              weight="bold"
              className={cn('text-xs', historyTab === 'tx' ? 'text-leaf-800' : 'text-ink-muted')}
            >
              Biến động số dư
            </AppText>
          </Pressable>
          <Pressable
            onPress={() => setHistoryTab('withdraw')}
            className={cn(
              'flex-1 items-center justify-center rounded-lg py-2',
              historyTab === 'withdraw' ? 'bg-white shadow-sm' : '',
            )}
          >
            <AppText
              weight="bold"
              className={cn('text-xs', historyTab === 'withdraw' ? 'text-leaf-800' : 'text-ink-muted')}
            >
              Lịch sử rút tiền
            </AppText>
          </Pressable>
        </View>

        {historyTab === 'tx' ? (
          <MobileWalletTransactionList
            items={allTxs}
            withdrawals={withdrawals.data}
            isLoading={tx.isPending}
            showHoldTab={true}
            showReserveTab={true}
            detailRoutePrefix="/shipper/wallet-tx"
            hasMore={hasMoreTxs}
            loadingMore={tx.isFetching && allTxs.length > 0}
            onLoadMore={() => setTxSize((s) => s + 50)}
            emptyText="Nạp ví hoặc nhận đơn để bắt đầu."
          />
        ) : (
          <WithdrawHistoryList />
        )}
      </ScrollView>

      <TopupSheet visible={topupOpen} onClose={() => setTopupOpen(false)} />
      <WithdrawSheet
        visible={withdrawOpen}
        onClose={() => setWithdrawOpen(false)}
        availableBalance={availableAmount}
      />
    </SafeAreaView>
  )
}

function Stat({
  icon,
  label,
  value,
  hint,
  accent,
}: {
  icon: React.ReactNode
  label: string
  value: string
  hint: string
  accent?: 'indigo' | 'amber'
}) {
  return (
    <View
      className={cn(
        'flex-1 gap-1 rounded-card border p-3',
        accent === 'indigo'
          ? 'border-indigo-200 bg-indigo-50/40'
          : accent === 'amber'
            ? 'border-amber-200 bg-amber-50/40'
            : 'border-line bg-white',
      )}
    >
      <View className="flex-row items-center gap-1.5">
        {icon}
        <AppText weight="bold" className="text-xs text-ink-muted">
          {label}
        </AppText>
      </View>
      <AppText weight="extrabold" className="text-lg text-ink">
        {value}
      </AppText>
      <AppText className="text-xs text-ink-muted">{hint}</AppText>
    </View>
  )
}


