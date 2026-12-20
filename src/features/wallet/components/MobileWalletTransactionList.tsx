import { router } from 'expo-router'
import { useState, useMemo } from 'react'
import { View, Pressable, ScrollView } from 'react-native'
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Gift,
  History,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react-native'
import { AppText, Skeleton } from '@/components/ui'
import { colors } from '@/theme/colors'
import { cn } from '@/utils/helpers'
import type { WalletTransactionResponse, WithdrawResponse } from '@/services/wallet.types'
import { WALLET_TX_LABEL } from '../utils/topup'
import { returnTxTitle, txRefLabel } from '../utils/txReturnRef'

export type TransactionCategory = 'MAIN' | 'HOLD' | 'RESERVE' | 'COMMISSION' | 'WITHDRAW'

interface MobileWalletTransactionListProps {
  items: WalletTransactionResponse[]
  withdrawals?: WithdrawResponse[]
  isLoading?: boolean
  emptyText?: string
  showCommissionTab?: boolean
  showHoldTab?: boolean
  showReserveTab?: boolean
  detailRoutePrefix?: string
  hasMore?: boolean
  loadingMore?: boolean
  onLoadMore?: () => void
}

const money = (n: number) => `${Number(n || 0).toLocaleString('vi-VN')}đ`

function parseTs(raw?: unknown): number | null {
  if (!raw) return null
  if (Array.isArray(raw) && raw.length >= 3) {
    const [y, m, day, hh = 0, mm = 0, ss = 0] = raw as number[]
    const t = new Date(y, m - 1, day, hh, mm, ss).getTime()
    return Number.isNaN(t) ? null : t
  }
  const t = new Date(raw as string | number).getTime()
  return Number.isNaN(t) ? null : t
}

function buildWithdrawalLookup(
  items: WalletTransactionResponse[],
  withdrawals?: WithdrawResponse[],
): {
  byTxId: Map<number, WithdrawResponse>
  requestedTxByWithdrawId: Map<number, WalletTransactionResponse>
} {
  const byTxId = new Map<number, WithdrawResponse>()
  const requestedTxByWithdrawId = new Map<number, WalletTransactionResponse>()
  if (!withdrawals || withdrawals.length === 0) {
    return { byTxId, requestedTxByWithdrawId }
  }

  const byId = new Map<number, WithdrawResponse>()
  for (const w of withdrawals) byId.set(Number(w.id), w)

  const usedRequested = new Set<number>()

  // 1. Khớp chính xác theo "Lệnh rút #<id>" từ description của BE
  for (const tx of items) {
    if (tx.type !== 'WITHDRAW_REQUESTED' && tx.type !== 'WITHDRAW_REFUNDED') continue
    const match = (tx.description ?? '').match(/#(\d+)/)
    if (match) {
      const w = byId.get(Number(match[1]))
      if (w) {
        byTxId.set(tx.id, w)
        if (tx.type === 'WITHDRAW_REQUESTED') {
          usedRequested.add(Number(w.id))
          requestedTxByWithdrawId.set(Number(w.id), tx)
        }
      }
    }
  }

  // 2. Fallback cho dữ liệu cũ chưa gắn #<id>: khớp theo số tiền + thời điểm tạo gần nhất
  for (const tx of items) {
    if (tx.type !== 'WITHDRAW_REQUESTED' || byTxId.has(tx.id)) continue
    const absAmt = Math.abs(Number(tx.amount || 0))
    const txTime = parseTs(tx.createdAt)
    let best: WithdrawResponse | null = null
    let bestDiff = Number.MAX_SAFE_INTEGER
    for (const w of withdrawals) {
      if (usedRequested.has(Number(w.id))) continue
      if (Math.abs(Number(w.amount || 0) - absAmt) > 1) continue
      const wTime = parseTs(w.createdAt)
      const diff = txTime != null && wTime != null ? Math.abs(txTime - wTime) : 0
      if (diff <= 10 * 60 * 1000 && diff < bestDiff) {
        best = w
        bestDiff = diff
      }
    }
    if (best) {
      byTxId.set(tx.id, best)
      usedRequested.add(Number(best.id))
      requestedTxByWithdrawId.set(Number(best.id), tx)
    }
  }
  return { byTxId, requestedTxByWithdrawId }
}

type MobileLedgerEntry =
  | {
      kind: 'TX'
      key: string
      sortTime: number
      orderIdx: number
      category: TransactionCategory
      tx: WalletTransactionResponse
      linkedWithdraw?: WithdrawResponse
    }
  | {
      kind: 'WITHDRAW_APPROVED'
      key: string
      sortTime: number
      orderIdx: number
      category: 'WITHDRAW'
      withdraw: WithdrawResponse
      requestedTx?: WalletTransactionResponse
    }

export function getTransactionCategory(tx: WalletTransactionResponse): TransactionCategory {
  const typeStr = String(tx.type || '')
  if (
    typeStr === 'REFERRAL_COMMISSION' ||
    (tx.walletType as string) === 'REFERRAL' ||
    tx.description?.toLowerCase().includes('hoa hồng') ||
    tx.description?.toLowerCase().includes('tiếp thị liên kết')
  ) {
    return 'COMMISSION'
  }
  if (tx.reserve === true || typeStr.includes('RESERVE')) {
    return 'RESERVE'
  }
  if (tx.hold === true || typeStr.includes('HOLD')) {
    return 'HOLD'
  }
  if (typeStr.includes('WITHDRAW')) {
    return 'WITHDRAW'
  }
  return 'MAIN'
}

export function getTransactionTitle(tx: WalletTransactionResponse): string {
  const returnTitle = returnTxTitle(tx)
  if (returnTitle) return returnTitle
  const typeStr = String(tx.type || '')
  const descLower = (tx.description ?? '').toLowerCase()
  if (typeStr === 'REFERRAL_COMMISSION' || descLower.includes('hoa hồng')) {
    return 'Hoa hồng giới thiệu'
  }
  if (tx.type === 'BUYER_REFUND' || tx.type === 'ORDER_WALLET_REFUND') {
    return 'Hoàn tiền đơn hàng'
  }
  if (tx.type === 'TOP_UP') {
    return 'Nạp tiền vào ví'
  }
  if (tx.type === 'ORDER_WALLET_PAYMENT') {
    return 'Thanh toán bằng ví'
  }
  if (tx.type === 'WITHDRAW_REQUESTED') {
    return 'Yêu cầu rút tiền'
  }
  if (tx.type === 'WITHDRAW_REFUNDED') {
    return 'Hoàn tiền lệnh rút'
  }
  if (tx.type === 'SHOP_INCOME_HOLD') {
    return 'Tạm giữ tiền hàng'
  }
  if (tx.type === 'SHIPPER_INCOME_HOLD') {
    return 'Tạm giữ cước giao'
  }
  if (tx.type === 'PLATFORM_INCOME_HOLD') {
    return 'Tạm giữ phí sàn'
  }
  if (tx.type === 'HOLD_RELEASED') {
    return 'Giải ngân tạm giữ'
  }
  if (tx.type === 'HOLD_CANCELLED') {
    return 'Hủy tiền tạm giữ'
  }
  if (tx.type === 'SHOP_INCOME') {
    return 'Tiền hàng về ví'
  }
  if (tx.type === 'SHIPPER_INCOME') {
    return 'Cước giao về ví'
  }
  if (tx.type === 'COD_CASH_COLLECTED') {
    return 'Đối soát COD đã thu'
  }
  if (tx.type === 'COD_CASH_REMITTED') {
    return 'Nộp COD về sàn'
  }
  if (tx.type === 'SHOP_RETURN_SHIPPING_DEDUCT') {
    return 'Trừ cước ship hoàn'
  }
  if (tx.type === 'SHOP_RETURN_SHIPPING_REFUND') {
    return 'Hoàn cước ship hoàn'
  }
  if (tx.type === 'COD_RESERVED') {
    if (descLower.includes('chuyến') || descLower.startsWith('xe ')) {
      return 'Ký quỹ chở ra hub'
    }
    return 'Ký quỹ đơn COD'
  }
  if (tx.type === 'COD_RESERVE_RELEASED') {
    if (descLower.includes('chuyến') || descLower.startsWith('xe ')) {
      return 'Mở ký quỹ ra hub'
    }
    if (descLower.includes('thành công') || descLower.includes('đối soát')) {
      return 'Mở ký quỹ đối soát'
    }
    return 'Hoàn ký quỹ COD'
  }
  if (tx.type === 'HUB_TRIP_DAMAGE_DEDUCT') {
    return 'Trừ bồi thường hàng'
  }
  if (tx.type === 'CAMPAIGN_FARM_INCOME') {
    return 'Tiền chiến dịch về ví'
  }
  if (tx.type === 'CAMPAIGN_DEPOSIT_WALLET_PAID') {
    return 'Đặt cọc chiến dịch'
  }
  if (tx.type === 'CAMPAIGN_DEPOSIT_WALLET_REFUND' || tx.type === 'CAMPAIGN_DEPOSIT_REFUNDED') {
    return 'Hoàn cọc chiến dịch'
  }
  if (tx.type === 'CAMPAIGN_DAMAGE_REFUND') {
    return 'Bồi thường hàng hư'
  }
  if (tx.type === 'PLATFORM_FARMER_FEE') {
    return 'Phí dịch vụ nông dân'
  }
  if (tx.type === 'PLATFORM_SHIPPER_FEE') {
    return 'Phí dịch vụ giao hàng'
  }
  if (tx.type === 'PLATFORM_VOUCHER_SUBSIDY') {
    return 'Sàn bù mã giảm giá'
  }
  if (tx.type === 'PLATFORM_FREESHIP_SUBSIDY') {
    return 'Sàn bù giảm phí ship'
  }
  if (WALLET_TX_LABEL[tx.type]) {
    return WALLET_TX_LABEL[tx.type]
  }
  if (tx.hold) {
    return tx.amount < 0 ? 'Gỡ tiền tạm giữ' : 'Ghi nhận tạm giữ'
  }
  if (tx.amount >= 0) {
    return 'Cộng tiền vào ví'
  }
  return tx.description ?? 'Giao dịch ví'
}

function formatTxDate(raw?: unknown): string {
  if (!raw) return 'Gần đây'
  let d: Date | null = null
  if (Array.isArray(raw) && raw.length >= 3) {
    const [y, m, day, hh = 0, mm = 0] = raw as number[]
    d = new Date(y, m - 1, day, hh, mm)
  } else if (typeof raw === 'string' || typeof raw === 'number') {
    d = new Date(raw)
  }
  if (!d || Number.isNaN(d.getTime())) return 'Gần đây'
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())} · ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`
}

export function MobileWalletTransactionList({
  items,
  withdrawals,
  isLoading,
  emptyText = 'Chưa có giao dịch biến động nào.',
  showCommissionTab = false,
  showHoldTab = false,
  showReserveTab = false,
  detailRoutePrefix,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
}: MobileWalletTransactionListProps) {
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [filterCategory, setFilterCategory] = useState<'ALL' | TransactionCategory>('ALL')

  // Hợp nhất sổ cái BE với mốc kế toán duyệt lệnh rút (từ withdraw_requests thật) theo đúng dòng thời gian
  const entries = useMemo<MobileLedgerEntry[]>(() => {
    const { byTxId, requestedTxByWithdrawId } = buildWithdrawalLookup(items, withdrawals)
    const list: MobileLedgerEntry[] = []
    let oldestTxTime: number | null = null

    for (let idx = 0; idx < items.length; idx++) {
      const tx = items[idx]
      const ts = parseTs(tx.createdAt) ?? 0
      if (ts > 0 && (oldestTxTime == null || ts < oldestTxTime)) {
        oldestTxTime = ts
      }
      list.push({
        kind: 'TX',
        key: `tx-${tx.id}`,
        sortTime: ts,
        orderIdx: idx,
        category: getTransactionCategory(tx),
        tx,
        linkedWithdraw: byTxId.get(tx.id),
      })
    }

    if (withdrawals && withdrawals.length > 0 && items.length > 0) {
      let extraIdx = items.length
      for (const w of withdrawals) {
        if (w.status !== 'COMPLETED') continue
        const reqTx = requestedTxByWithdrawId.get(Number(w.id))
        const createdTs = parseTs(w.createdAt) ?? (reqTx ? parseTs(reqTx.createdAt) : null) ?? 0
        const rawProcessedTs = parseTs(w.processedAt)
        const processedTs =
          rawProcessedTs != null && rawProcessedTs > createdTs ? rawProcessedTs : createdTs + 1000

        const inWindow = reqTx != null || (oldestTxTime != null && processedTs >= oldestTxTime)
        if (!inWindow) continue

        list.push({
          kind: 'WITHDRAW_APPROVED',
          key: `withdraw-approved-${w.id}`,
          sortTime: processedTs,
          orderIdx: extraIdx++,
          category: 'WITHDRAW',
          withdraw: w,
          requestedTx: reqTx,
        })
      }
    }

    list.sort((a, b) => {
      if (b.sortTime !== a.sortTime) return b.sortTime - a.sortTime
      return a.orderIdx - b.orderIdx
    })

    return list
  }, [items, withdrawals])

  // Đếm số lượng theo danh mục
  const { mainCount, holdCount, reserveCount, commissionCount, withdrawCount } = useMemo(() => {
    let main = 0
    let hold = 0
    let reserve = 0
    let commission = 0
    let withdraw = 0
    for (const entry of entries) {
      if (entry.category === 'HOLD') hold++
      else if (entry.category === 'RESERVE') reserve++
      else if (entry.category === 'COMMISSION') commission++
      else if (entry.category === 'WITHDRAW') withdraw++
      else main++
    }
    return {
      mainCount: main,
      holdCount: hold,
      reserveCount: reserve,
      commissionCount: commission,
      withdrawCount: withdraw,
    }
  }, [entries])

  // Lọc theo tab
  const filteredEntries = useMemo(() => {
    if (filterCategory === 'ALL') return entries
    return entries.filter((entry) => entry.category === filterCategory)
  }, [entries, filterCategory])

  if (isLoading) {
    return (
      <View className="gap-3 py-2">
        <Skeleton className="h-16 w-full rounded-2xl" />
        <Skeleton className="h-16 w-full rounded-2xl" />
        <Skeleton className="h-16 w-full rounded-2xl" />
      </View>
    )
  }

  return (
    <View className="gap-3">
      {/* BỘ LỌC PHÂN LOẠI DẠNG PILLS (Cuộn ngang êm ái trên Mobile) */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingHorizontal: 2 }}
        className="py-1"
      >
        {/* Tất cả */}
        <Pressable
          onPress={() => setFilterCategory('ALL')}
          className={cn(
            'flex-row items-center rounded-full px-3.5 py-1.5 border',
            filterCategory === 'ALL'
              ? 'bg-emerald-50 border-emerald-500 shadow-sm'
              : 'bg-slate-100 border-transparent',
          )}
        >
          <AppText
            weight="bold"
            className={cn('text-xs', filterCategory === 'ALL' ? 'text-emerald-800' : 'text-slate-600')}
          >
            Tất cả ({entries.length})
          </AppText>
        </Pressable>

        {/* Ví chính (Xanh lục) */}
        <Pressable
          onPress={() => setFilterCategory('MAIN')}
          className={cn(
            'flex-row items-center rounded-full px-3.5 py-1.5 border',
            filterCategory === 'MAIN'
              ? 'bg-emerald-50 border-emerald-500 shadow-sm'
              : 'bg-slate-100 border-transparent',
          )}
        >
          <View className="mr-1.5 h-2 w-2 rounded-full bg-emerald-600" />
          <AppText
            weight="bold"
            className={cn('text-xs', filterCategory === 'MAIN' ? 'text-emerald-800' : 'text-slate-600')}
          >
            Ví chính ({mainCount})
          </AppText>
        </Pressable>

        {/* Ví tạm giữ (Cam/Hổ phách) */}
        {(showHoldTab || holdCount > 0) && (
          <Pressable
            onPress={() => setFilterCategory('HOLD')}
            className={cn(
              'flex-row items-center rounded-full px-3.5 py-1.5 border',
              filterCategory === 'HOLD'
                ? 'bg-amber-100 border-amber-500 shadow-sm'
                : 'bg-amber-50/70 border-amber-200/50',
            )}
          >
            <View className="mr-1.5 h-2 w-2 rounded-full bg-amber-600" />
            <AppText
              weight="bold"
              className={cn('text-xs', filterCategory === 'HOLD' ? 'text-amber-900' : 'text-amber-800')}
            >
              Tạm giữ ({holdCount})
            </AppText>
          </Pressable>
        )}

        {/* Ký quỹ COD (Tím/Indigo — chỉ Shipper) */}
        {(showReserveTab || reserveCount > 0) && (
          <Pressable
            onPress={() => setFilterCategory('RESERVE')}
            className={cn(
              'flex-row items-center rounded-full px-3.5 py-1.5 border',
              filterCategory === 'RESERVE'
                ? 'bg-indigo-100 border-indigo-500 shadow-sm'
                : 'bg-indigo-50/70 border-indigo-200/50',
            )}
          >
            <View className="mr-1.5 h-2 w-2 rounded-full bg-indigo-600" />
            <AppText
              weight="bold"
              className={cn('text-xs', filterCategory === 'RESERVE' ? 'text-indigo-900' : 'text-indigo-800')}
            >
              Ký quỹ COD ({reserveCount})
            </AppText>
          </Pressable>
        )}

        {/* Ví hoa hồng (Xanh dương) */}
        {(showCommissionTab || commissionCount > 0) && (
          <Pressable
            onPress={() => setFilterCategory('COMMISSION')}
            className={cn(
              'flex-row items-center rounded-full px-3.5 py-1.5 border',
              filterCategory === 'COMMISSION'
                ? 'bg-blue-100 border-blue-500 shadow-sm'
                : 'bg-blue-50/70 border-blue-200/50',
            )}
          >
            <View className="mr-1.5 h-2 w-2 rounded-full bg-blue-600" />
            <AppText
              weight="bold"
              className={cn('text-xs', filterCategory === 'COMMISSION' ? 'text-blue-900' : 'text-blue-800')}
            >
              Hoa hồng ({commissionCount})
            </AppText>
          </Pressable>
        )}

        {/* Rút tiền (Đỏ hồng) */}
        {withdrawCount > 0 && (
          <Pressable
            onPress={() => setFilterCategory('WITHDRAW')}
            className={cn(
              'flex-row items-center rounded-full px-3.5 py-1.5 border',
              filterCategory === 'WITHDRAW'
                ? 'border-rose-500 bg-rose-100 shadow-sm'
                : 'border-rose-200/60 bg-rose-50/70',
            )}
          >
            <View className="mr-1.5 h-2 w-2 rounded-full bg-rose-600" />
            <AppText
              weight="bold"
              className={cn('text-xs', filterCategory === 'WITHDRAW' ? 'text-rose-900' : 'text-rose-800')}
            >
              Rút tiền ({withdrawCount})
            </AppText>
          </Pressable>
        )}
      </ScrollView>

      {/* DANH SÁCH GIAO DỊCH */}
      {filteredEntries.length === 0 ? (
        <View className="items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-paper py-10 px-4">
          <View className="mb-2 h-10 w-10 items-center justify-center rounded-full bg-slate-100">
            <History size={20} color={colors.inkSubtle} />
          </View>
          <AppText weight="bold" className="text-sm text-ink">
            Chưa có giao dịch
          </AppText>
          <AppText className="mt-1 text-center text-xs text-ink-muted">
            {emptyText}
          </AppText>
        </View>
      ) : (
        <View className="gap-2">
          {filteredEntries.map((entry) => {
            if (entry.kind === 'WITHDRAW_APPROVED') {
              const w = entry.withdraw
              const open = openKey === entry.key
              const processedStr = formatTxDate(w.processedAt ?? w.createdAt)
              const createdStr = formatTxDate(w.createdAt)
              const last4 = w.bankAccountNumber.slice(-4)

              return (
                <View
                  key={entry.key}
                  className="overflow-hidden rounded-2xl border border-emerald-200/80 bg-white shadow-sm"
                >
                  <Pressable
                    onPress={() => setOpenKey(open ? null : entry.key)}
                    className="flex-row items-center justify-between p-3.5 active:bg-slate-50"
                  >
                    <View className="flex-1 flex-row items-center gap-3 pr-2">
                      <View className="h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-50">
                        <CheckCircle2 size={18} color={colors.leaf700} />
                      </View>
                      <View className="min-w-0 flex-1">
                        <AppText weight="bold" className="text-xs leading-snug text-ink">
                          Đã duyệt chuyển khoản
                        </AppText>
                        <View className="mt-1 flex-row flex-wrap items-center gap-1.5">
                          <View className="rounded bg-rose-100 px-1.5 py-0.5">
                            <AppText weight="bold" className="text-[9px] text-rose-900">
                              Rút tiền
                            </AppText>
                          </View>
                          <View className="rounded bg-emerald-100 px-1.5 py-0.5">
                            <AppText weight="bold" className="text-[9px] text-emerald-800">
                              Đã chuyển
                            </AppText>
                          </View>
                          <AppText className="text-[10px] text-ink-muted">{processedStr}</AppText>
                        </View>
                      </View>
                    </View>

                    <View className="shrink-0 flex-row items-center gap-1">
                      <View className="items-end">
                        <AppText weight="extrabold" className="text-xs text-leaf-700">
                          {money(w.amount)}
                        </AppText>
                        <AppText className="text-[10px] text-ink-muted">Không đổi số dư</AppText>
                      </View>
                      <View className="ml-1 opacity-60">
                        {open ? (
                          <ChevronUp size={16} color={colors.ink} />
                        ) : (
                          <ChevronDown size={16} color={colors.ink} />
                        )}
                      </View>
                    </View>
                  </Pressable>

                  {open && (
                    <View className="gap-2.5 border-t border-slate-100 bg-slate-50/80 p-3.5">
                      <View className="flex-row gap-2">
                        <View className="flex-1 rounded-xl border border-slate-200/60 bg-white p-2.5">
                          <AppText className="text-[10px] text-ink-muted">Ngăn tiền tác động</AppText>
                          <AppText weight="bold" className="mt-0.5 text-xs text-ink">
                            Ví chính → Ngân hàng
                          </AppText>
                        </View>
                        <View className="flex-1 rounded-xl border border-slate-200/60 bg-white p-2.5">
                          <AppText className="text-[10px] text-ink-muted">Mã lệnh rút</AppText>
                          <AppText weight="bold" className="mt-0.5 text-xs text-ink">
                            #{w.id}
                          </AppText>
                        </View>
                      </View>

                      <View className="gap-1.5 rounded-xl border border-slate-200/60 bg-white p-3">
                        <AppText weight="bold" className="text-[11px] text-ink">
                          Tiến trình lệnh rút #{w.id}
                        </AppText>
                        <View className="flex-row items-center justify-between">
                          <AppText className="text-[11px] text-ink-muted">1. Gửi yêu cầu & trừ ví</AppText>
                          <AppText className="text-[11px] text-ink">{createdStr}</AppText>
                        </View>
                        <View className="flex-row items-center justify-between">
                          <AppText className="text-[11px] text-leaf-800">2. Kế toán duyệt chuyển</AppText>
                          <AppText weight="bold" className="text-[11px] text-leaf-800">
                            {processedStr}
                          </AppText>
                        </View>
                        <View className="mt-1 flex-row items-center justify-between border-t border-slate-100 pt-1.5">
                          <AppText className="text-[11px] text-ink-muted">Ngân hàng nhận</AppText>
                          <AppText weight="semibold" className="text-xs text-ink">
                            {w.bankName} · •••• {last4}
                          </AppText>
                        </View>
                        {Boolean(w.adminNote) && (
                          <View className="mt-1 rounded-lg bg-leaf-50 p-2">
                            <AppText weight="semibold" className="text-[11px] text-leaf-900">
                              Phản hồi kế toán: {w.adminNote}
                            </AppText>
                          </View>
                        )}
                      </View>

                      <View className="gap-1.5 rounded-xl border border-slate-200/60 bg-white p-3">
                        <View className="flex-row items-center justify-between">
                          <AppText className="text-[11px] text-ink-muted">Số tiền lệnh rút</AppText>
                          <AppText weight="bold" className="text-xs text-ink">
                            {money(w.amount)}
                          </AppText>
                        </View>
                        <View className="flex-row items-center justify-between border-t border-slate-100 pt-1.5">
                          <AppText className="text-[11px] text-ink-muted">Ảnh hưởng Ví chính</AppText>
                          <AppText weight="extrabold" className="text-xs text-leaf-800">
                            Không đổi (0đ)
                          </AppText>
                        </View>
                        {entry.requestedTx?.balanceAfter != null && (
                          <View className="flex-row items-center justify-between pt-0.5">
                            <AppText className="text-[10px] text-ink-muted">Số dư lúc trừ lệnh rút</AppText>
                            <AppText className="text-[10px] text-ink-muted">
                              {money(entry.requestedTx.balanceAfter)}
                            </AppText>
                          </View>
                        )}
                      </View>

                      <View className="rounded-xl border border-emerald-200/70 bg-emerald-50/70 p-2.5">
                        <AppText weight="bold" className="text-[11px] text-emerald-900">
                          Ý nghĩa khoản tiền:
                        </AppText>
                        <AppText className="mt-1 text-[11px] leading-relaxed text-emerald-800">
                          Kế toán đã xử lý chuyển khoản cho lệnh rút #{w.id}. Ví chính không trừ thêm vì số tiền {money(w.amount)} đã được trừ ở bước Yêu cầu rút tiền lúc {createdStr}. Tiền thường vào tài khoản ngân hàng trong 5–15 phút.
                        </AppText>
                      </View>
                    </View>
                  )}
                </View>
              )
            }

            const tx = entry.tx
            const cat = entry.category
            const isIn = tx.amount >= 0
            const isHold = cat === 'HOLD'
            const isReserve = cat === 'RESERVE'
            const isCommission = cat === 'COMMISSION'
            const isWithdraw = cat === 'WITHDRAW'
            const linkedWithdraw = entry.linkedWithdraw
            const isWithdrawRequested = tx.type === 'WITHDRAW_REQUESTED'
            const isWithdrawPending = isWithdrawRequested && linkedWithdraw?.status === 'PENDING'

            // Giữ đúng tên sự kiện theo thời điểm phát sinh (không ghi đè thành kết quả sau đó)
            const title = getTransactionTitle(tx)
            const dateStr = formatTxDate(tx.createdAt)
            const open = openKey === entry.key

            // Màu icon & badge rõ ràng theo từng loại ví và tác vụ rút tiền tại thời điểm phát sinh
            let iconBg = isIn ? 'bg-emerald-50' : 'bg-slate-100'
            let iconColor: string = isIn ? colors.leaf700 : '#334155'
            let badgeBg = 'bg-emerald-50'
            let badgeText = 'text-emerald-800'
            let badgeLabel = 'Ví chính'
            let amountColor = isIn ? 'text-leaf-700' : 'text-sale'

            let statusPillBg: string | null = null
            let statusPillText: string | null = null
            let statusPillLabel: string | null = null

            if (isHold) {
              iconBg = 'bg-amber-100'
              iconColor = '#d97706'
              badgeBg = 'bg-amber-100'
              badgeText = 'text-amber-900'
              badgeLabel = 'Tạm giữ'
              amountColor = isIn ? 'text-amber-800' : 'text-amber-700'
            } else if (isReserve) {
              iconBg = 'bg-indigo-100'
              iconColor = '#4338ca'
              badgeBg = 'bg-indigo-100'
              badgeText = 'text-indigo-900'
              badgeLabel = 'Ký quỹ COD'
              amountColor = 'text-indigo-800'
            } else if (isCommission) {
              iconBg = 'bg-blue-100'
              iconColor = '#2563eb'
              badgeBg = 'bg-blue-100'
              badgeText = 'text-blue-900'
              badgeLabel = 'Hoa hồng'
              amountColor = 'text-blue-700'
            } else if (isWithdraw) {
              badgeBg = 'bg-rose-100'
              badgeText = 'text-rose-900'
              badgeLabel = 'Rút tiền'
              if (isIn) {
                iconBg = 'bg-emerald-50'
                iconColor = colors.leaf700
                amountColor = 'text-leaf-700'
                statusPillBg = 'bg-rose-100'
                statusPillText = 'text-rose-800'
                statusPillLabel = 'Bị từ chối'
              } else if (isWithdrawPending) {
                iconBg = 'bg-amber-100'
                iconColor = '#b45309'
                amountColor = 'text-amber-900'
                statusPillBg = 'bg-amber-100'
                statusPillText = 'text-amber-900'
                statusPillLabel = 'Chờ duyệt'
              } else {
                iconBg = 'bg-slate-100'
                iconColor = '#475569'
                amountColor = 'text-ink'
                statusPillBg = 'bg-slate-100'
                statusPillText = 'text-slate-700'
                statusPillLabel = 'Đã trừ ví'
              }
            }

            const descLower = (tx.description ?? '').toLowerCase()
            const isCodDeliveredRelease =
              isReserve && isIn && (descLower.includes('thành công') || descLower.includes('đối soát'))
            const absAmount = Math.abs(Number(tx.amount || 0))
            const mainBefore =
              !isHold && !isReserve && tx.balanceAfter != null
                ? Number(tx.balanceAfter) - Number(tx.amount || 0)
                : null
            const holdBefore =
              isHold && tx.frozenAfter != null
                ? Math.max(0, Number(tx.frozenAfter) - Number(tx.amount || 0))
                : null

            const affectedWalletLabel = isHold
              ? 'Ngăn Tạm giữ'
              : isReserve
                ? 'Hạn mức Ký quỹ COD'
                : isCommission
                  ? 'Ví chính (Hoa hồng)'
                  : isWithdraw
                    ? 'Ví chính → Ngân hàng'
                    : 'Ví chính'

            const changeTypeLabel = isReserve
              ? isIn
                ? isCodDeliveredRelease
                  ? 'Mở để đối soát'
                  : 'Hoàn hạn mức'
                : 'Giữ chỗ COD'
              : isHold
                ? isIn
                  ? 'Cộng tạm giữ'
                  : 'Gỡ tạm giữ'
                : isWithdraw
                  ? isIn
                    ? 'Hoàn tiền lệnh rút'
                    : isWithdrawPending
                      ? 'Trừ ví chờ duyệt'
                      : 'Trừ ví tạo lệnh rút'
                  : isIn
                    ? 'Cộng ví chính'
                    : 'Trừ ví chính'

            const explanationText = isReserve
              ? isIn
                ? isCodDeliveredRelease
                  ? `Đơn COD đã giao thành công: hệ thống mở khóa giữ chỗ ${money(absAmount)} và đối soát trừ tương ứng ${money(absAmount)} ở bút toán tiền mặt COD đã thu.`
                  : `Đơn không giao thành công nên bạn không thu tiền mặt. Hạn mức giữ chỗ ${money(absAmount)} đã được mở lại vào số dư khả dụng, ví chính không bị trừ.`
                : `Giữ chỗ ${money(absAmount)} trong hạn mức khả dụng để nhận đơn COD. Tổng số dư ví chính chưa bị trừ; chỉ trừ khi bạn giao thành công và thu tiền mặt của khách.`
              : isHold
                ? isIn
                  ? `Khoản thu nhập ${money(absAmount)} đang nằm ở ngăn Tạm giữ (chưa cộng vào Ví chính). Khi đơn hàng hoàn tất, tiền sẽ tự động chuyển sang Ví chính để bạn rút.`
                  : `Khoản tạm giữ ${money(absAmount)} đã được gỡ để chuyển sang Ví chính (hoặc hủy nếu đơn bị hủy/thất bại).`
                : tx.type === 'COD_CASH_COLLECTED'
                  ? `Bạn đã thu ${money(absAmount)} tiền mặt trực tiếp từ khách nên hệ thống đối soát trừ tương ứng vào Ví chính (thay cho khoản giữ chỗ trước đó).`
                  : isCommission
                    ? 'Tiền hoa hồng tiếp thị liên kết đã được cộng trực tiếp vào Ví chính khi đơn hàng giới thiệu hoàn tất.'
                    : isWithdraw
                      ? isIn
                        ? 'Yêu cầu rút tiền bị từ chối nên hệ thống đã hoàn lại đủ số tiền vào Ví chính của bạn.'
                        : isWithdrawPending
                          ? 'Số tiền đã được trừ tạm thời khỏi Ví chính khi bạn gửi yêu cầu. Kế toán đang kiểm tra và sẽ chuyển khoản sớm.'
                          : 'Số tiền đã được trừ khỏi Ví chính ngay tại thời điểm bạn gửi yêu cầu rút tiền. Kết quả xử lý được ghi nhận ở giao dịch tiếp theo trong sổ biến động hoặc tab Lịch sử rút tiền.'
                      : 'Khoản tiền này tác động trực tiếp vào Ví chính của bạn.'

            return (
              <View
                key={entry.key}
                className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm"
              >
                {/* DÒNG TIÊU ĐỀ BẤM ĐƯỢC ĐỂ MỞ/ĐÓNG ACCORDION */}
                <Pressable
                  onPress={() => setOpenKey(open ? null : entry.key)}
                  className="flex-row items-center justify-between p-3.5 active:bg-slate-50"
                >
                  <View className="flex-1 flex-row items-center gap-3 pr-2">
                    <View className={cn('h-10 w-10 shrink-0 items-center justify-center rounded-full', iconBg)}>
                      {isHold ? (
                        <Clock size={18} color={iconColor} />
                      ) : isReserve ? (
                        <ShieldCheck size={18} color={iconColor} />
                      ) : isCommission ? (
                        <Gift size={18} color={iconColor} />
                      ) : isWithdraw ? (
                        isIn ? (
                          <RotateCcw size={18} color={iconColor} />
                        ) : isWithdrawPending ? (
                          <Clock size={18} color={iconColor} />
                        ) : (
                          <ArrowUpRight size={18} color={iconColor} />
                        )
                      ) : isIn ? (
                        <ArrowDownLeft size={18} color={iconColor} />
                      ) : (
                        <ArrowUpRight size={18} color={iconColor} />
                      )}
                    </View>

                    <View className="min-w-0 flex-1">
                      <AppText weight="bold" className="text-xs leading-snug text-ink">
                        {title}
                        {txRefLabel(tx) ? ` · ${txRefLabel(tx)}` : ''}
                      </AppText>
                      <View className="mt-1 flex-row flex-wrap items-center gap-1.5">
                        <View className={cn('rounded px-1.5 py-0.5', badgeBg)}>
                          <AppText weight="bold" className={cn('text-[9px]', badgeText)}>
                            {badgeLabel}
                          </AppText>
                        </View>
                        {statusPillLabel && statusPillBg && statusPillText && (
                          <View className={cn('rounded px-1.5 py-0.5', statusPillBg)}>
                            <AppText weight="bold" className={cn('text-[9px]', statusPillText)}>
                              {statusPillLabel}
                            </AppText>
                          </View>
                        )}
                        <AppText className="text-[10px] text-ink-muted">{dateStr}</AppText>
                      </View>
                    </View>
                  </View>

                  <View className="shrink-0 flex-row items-center gap-1">
                    <View className="items-end">
                      <AppText weight="extrabold" className={cn('text-xs', amountColor)}>
                        {isReserve
                          ? money(absAmount)
                          : `${isIn ? '+' : ''}${money(tx.amount)}`}
                      </AppText>
                      {isReserve ? (
                        <AppText className="text-[10px] text-indigo-700">
                          {isIn ? 'Đã mở khóa' : 'Đang giữ chỗ'}
                        </AppText>
                      ) : isHold && tx.frozenAfter != null ? (
                        <AppText className="text-[10px] text-amber-800">
                          Giữ: {money(tx.frozenAfter)}
                        </AppText>
                      ) : tx.balanceAfter != null ? (
                        <AppText className="text-[10px] text-ink-muted">
                          Dư: {money(tx.balanceAfter)}
                        </AppText>
                      ) : null}
                    </View>
                    <View className="ml-1 opacity-60">
                      {open ? (
                        <ChevronUp size={16} color={colors.ink} />
                      ) : (
                        <ChevronDown size={16} color={colors.ink} />
                      )}
                    </View>
                  </View>
                </Pressable>

                {/* KHỐI XỔ XUỐNG CHI TIẾT (ACCORDION) */}
                {open && (
                  <View className="border-t border-slate-100 bg-slate-50/80 p-3.5 gap-2.5">
                    {/* Bảng thông số 2 cột gọn gàng */}
                    <View className="flex-row gap-2">
                      <View className="flex-1 rounded-xl bg-white p-2.5 border border-slate-200/60">
                        <AppText className="text-[10px] text-ink-muted">Ngăn tiền tác động</AppText>
                        <AppText weight="bold" className="mt-0.5 text-xs text-ink">
                          {affectedWalletLabel}
                        </AppText>
                      </View>
                      <View className="flex-1 rounded-xl bg-white p-2.5 border border-slate-200/60">
                        <AppText className="text-[10px] text-ink-muted">Hành động</AppText>
                        <AppText weight="bold" className="mt-0.5 text-xs text-ink">
                          {changeTypeLabel}
                        </AppText>
                      </View>
                    </View>

                    <View className="flex-row gap-2">
                      <View className="flex-1 rounded-xl bg-white p-2.5 border border-slate-200/60">
                        <AppText className="text-[10px] text-ink-muted">Mã bút toán</AppText>
                        <AppText weight="bold" className="mt-0.5 text-xs text-ink">
                          #{tx.id}
                        </AppText>
                      </View>
                      <View className="flex-1 rounded-xl bg-white p-2.5 border border-slate-200/60">
                        <AppText className="text-[10px] text-ink-muted">
                          {linkedWithdraw ? 'Mã lệnh rút' : 'Đơn hàng liên quan'}
                        </AppText>
                        <AppText weight="bold" className="mt-0.5 text-xs text-ink">
                          {linkedWithdraw ? `#${linkedWithdraw.id}` : (txRefLabel(tx) ?? '—')}
                        </AppText>
                      </View>
                    </View>

                    {/* Thông tin lệnh rút: Bước 1 chỉ hiện thông tin tạo lệnh; Bước 2 (hoàn ví) mới hiện kết quả & phản hồi kế toán */}
                    {linkedWithdraw && (
                      isWithdrawRequested ? (
                        <View className="rounded-xl bg-white p-3 border border-slate-200/60 gap-1.5">
                          <AppText weight="bold" className="text-[11px] text-ink">
                            Thông tin lệnh rút #{linkedWithdraw.id}
                          </AppText>
                          <View className="flex-row items-center justify-between">
                            <AppText className="text-[11px] text-ink-muted">Ngân hàng nhận</AppText>
                            <AppText weight="semibold" className="text-xs text-ink">
                              {linkedWithdraw.bankName} · •••• {linkedWithdraw.bankAccountNumber.slice(-4)}
                            </AppText>
                          </View>
                          {Boolean(linkedWithdraw.bankAccountHolder || linkedWithdraw.bankAccountName) && (
                            <View className="flex-row items-center justify-between">
                              <AppText className="text-[11px] text-ink-muted">Chủ tài khoản</AppText>
                              <AppText className="text-[11px] text-ink">
                                {linkedWithdraw.bankAccountHolder || linkedWithdraw.bankAccountName}
                              </AppText>
                            </View>
                          )}
                          {Boolean(linkedWithdraw.note) && (
                            <View className="flex-row items-start justify-between gap-3">
                              <AppText className="text-[11px] text-ink-muted">Ghi chú của bạn</AppText>
                              <AppText className="flex-1 text-right text-[11px] text-ink">
                                {linkedWithdraw.note}
                              </AppText>
                            </View>
                          )}
                        </View>
                      ) : (
                        <View className="rounded-xl bg-white p-3 border border-slate-200/60 gap-1.5">
                          <View className="flex-row items-center justify-between">
                            <AppText weight="bold" className="text-[11px] text-ink">
                              Tiến trình lệnh rút #{linkedWithdraw.id}
                            </AppText>
                            <AppText weight="bold" className="text-xs text-rose-700">
                              Bị từ chối
                            </AppText>
                          </View>
                          <View className="flex-row items-center justify-between">
                            <AppText className="text-[11px] text-ink-muted">1. Gửi yêu cầu & trừ ví</AppText>
                            <AppText className="text-[11px] text-ink">
                              {formatTxDate(linkedWithdraw.createdAt)}
                            </AppText>
                          </View>
                          <View className="flex-row items-center justify-between">
                            <AppText className="text-[11px] text-ink-muted">2. Từ chối & hoàn ví</AppText>
                            <AppText weight="semibold" className="text-[11px] text-rose-700">
                              {formatTxDate(linkedWithdraw.processedAt ?? linkedWithdraw.createdAt)}
                            </AppText>
                          </View>
                          <View className="mt-0.5 flex-row items-center justify-between border-t border-slate-100 pt-1.5">
                            <AppText className="text-[11px] text-ink-muted">Ngân hàng nhận</AppText>
                            <AppText weight="semibold" className="text-xs text-ink">
                              {linkedWithdraw.bankName} · •••• {linkedWithdraw.bankAccountNumber.slice(-4)}
                            </AppText>
                          </View>
                          {Boolean(linkedWithdraw.adminNote) && (
                            <View className="mt-1 rounded-lg bg-rose-50 p-2">
                              <AppText weight="semibold" className="text-[11px] text-rose-800">
                                Phản hồi kế toán: {linkedWithdraw.adminNote}
                              </AppText>
                            </View>
                          )}
                        </View>
                      )
                    )}

                    {/* Khối Biến động Trước → Thay đổi → Sau theo đúng ngăn tiền */}
                    <View className="rounded-xl bg-white p-3 border border-slate-200/60 gap-1.5">
                      {isReserve ? (
                        <>
                          <View className="flex-row items-center justify-between">
                            <AppText className="text-[11px] text-ink-muted">Ảnh hưởng số dư khả dụng</AppText>
                            <AppText weight="extrabold" className="text-xs text-indigo-800">
                              {isIn ? `+${money(absAmount)} (mở khóa)` : `Giữ chỗ ${money(absAmount)}`}
                            </AppText>
                          </View>
                          {tx.balanceAfter != null && (
                            <View className="flex-row items-center justify-between border-t border-slate-100 pt-1.5">
                              <AppText className="text-[11px] text-ink-muted">Ví chính (tổng số dư)</AppText>
                              <AppText weight="bold" className="text-xs text-ink">
                                Không đổi · {money(tx.balanceAfter)}
                              </AppText>
                            </View>
                          )}
                        </>
                      ) : isHold ? (
                        <>
                          {holdBefore != null && (
                            <View className="flex-row items-center justify-between">
                              <AppText className="text-[11px] text-ink-muted">Tiền tạm giữ trước</AppText>
                              <AppText weight="semibold" className="text-xs text-ink">
                                {money(holdBefore)}
                              </AppText>
                            </View>
                          )}
                          <View className="flex-row items-center justify-between">
                            <AppText className="text-[11px] text-ink-muted">Thay đổi ngăn tạm giữ</AppText>
                            <AppText weight="extrabold" className="text-xs text-amber-800">
                              {isIn ? '+' : ''}
                              {money(tx.amount)}
                            </AppText>
                          </View>
                          {tx.frozenAfter != null && (
                            <View className="flex-row items-center justify-between border-t border-slate-100 pt-1.5">
                              <AppText weight="bold" className="text-[11px] text-amber-900">
                                Tiền tạm giữ sau bút toán
                              </AppText>
                              <AppText weight="extrabold" className="text-xs text-amber-900">
                                {money(tx.frozenAfter)}
                              </AppText>
                            </View>
                          )}
                          {tx.balanceAfter != null && (
                            <View className="flex-row items-center justify-between pt-0.5">
                              <AppText className="text-[10px] text-ink-muted">Ví chính</AppText>
                              <AppText className="text-[10px] text-ink-muted">
                                Không đổi ({money(tx.balanceAfter)})
                              </AppText>
                            </View>
                          )}
                        </>
                      ) : (
                        <>
                          {mainBefore != null && (
                            <View className="flex-row items-center justify-between">
                              <AppText className="text-[11px] text-ink-muted">Ví chính trước</AppText>
                              <AppText weight="semibold" className="text-xs text-ink">
                                {money(mainBefore)}
                              </AppText>
                            </View>
                          )}
                          <View className="flex-row items-center justify-between">
                            <AppText className="text-[11px] text-ink-muted">Thay đổi</AppText>
                            <AppText weight="extrabold" className={cn('text-xs', amountColor)}>
                              {isIn ? '+' : ''}
                              {money(tx.amount)}
                            </AppText>
                          </View>
                          {tx.balanceAfter != null && (
                            <View className="flex-row items-center justify-between border-t border-slate-100 pt-1.5">
                              <AppText weight="bold" className="text-[11px] text-ink">
                                Ví chính sau bút toán
                              </AppText>
                              <AppText weight="extrabold" className="text-xs text-ink">
                                {money(tx.balanceAfter)}
                              </AppText>
                            </View>
                          )}
                        </>
                      )}
                    </View>

                    {/* Ý nghĩa giải thích */}
                    <View
                      className={cn(
                        'rounded-xl p-2.5 border',
                        isReserve
                          ? 'bg-indigo-50/70 border-indigo-200/70'
                          : isHold
                            ? 'bg-amber-50/70 border-amber-200/70'
                            : isWithdraw
                              ? 'bg-rose-50/60 border-rose-200/60'
                              : 'bg-emerald-50/60 border-emerald-200/60',
                      )}
                    >
                      <AppText
                        weight="bold"
                        className={cn(
                          'text-[11px]',
                          isReserve
                            ? 'text-indigo-900'
                            : isHold
                              ? 'text-amber-900'
                              : isWithdraw
                                ? 'text-rose-900'
                                : 'text-emerald-900',
                        )}
                      >
                        Ý nghĩa khoản tiền:
                      </AppText>
                      <AppText
                        className={cn(
                          'mt-1 text-[11px] leading-relaxed',
                          isReserve
                            ? 'text-indigo-800'
                            : isHold
                              ? 'text-amber-800'
                              : isWithdraw
                                ? 'text-rose-800'
                                : 'text-emerald-800',
                        )}
                      >
                        {explanationText}
                      </AppText>
                    </View>

                    {/* Ghi chú chi tiết nếu có */}
                    {!!tx.description && (
                      <View className="rounded-xl bg-white p-2.5 border border-slate-200/60">
                        <AppText weight="bold" className="text-[11px] text-ink-muted">
                          Chi tiết ghi nhận:
                        </AppText>
                        <AppText className="mt-0.5 text-[11px] text-ink">
                          {tx.description}
                        </AppText>
                      </View>
                    )}

                    {Boolean(detailRoutePrefix) && (
                      <Pressable
                        onPress={() => router.push(`${detailRoutePrefix}/${tx.id}` as any)}
                        className="flex-row items-center justify-between rounded-xl border border-leaf-200 bg-leaf-50/80 px-3 py-2 active:bg-leaf-100"
                      >
                        <AppText weight="bold" className="text-xs text-leaf-800">
                          Xem chi tiết giao dịch & đối soát
                        </AppText>
                        <ChevronRight size={15} color={colors.leaf700} />
                      </Pressable>
                    )}
                  </View>
                )}
              </View>
            )
          })}
          {hasMore && onLoadMore && (
            <Pressable
              onPress={onLoadMore}
              disabled={loadingMore}
              className="items-center justify-center rounded-xl border border-line bg-white py-3 active:bg-slate-50"
            >
              <AppText weight="bold" className="text-xs text-leaf-700">
                {loadingMore ? 'Đang tải thêm...' : 'Xem thêm giao dịch'}
              </AppText>
            </Pressable>
          )}
        </View>
      )}
    </View>
  )
}
