import * as Linking from 'expo-linking'
import * as WebBrowser from 'expo-web-browser'
import { CheckCircle2, ChevronDown, ChevronUp, Clock, ExternalLink, RefreshCw, XCircle } from 'lucide-react-native'
import { useMemo, useState } from 'react'
import { Platform, Pressable, ScrollView, View } from 'react-native'
import { AppText, EmptyState, Skeleton } from '@/components/ui'
import { money } from '@/features/product'
import type { WalletTopupResponse, WalletTopupStatus } from '@/services/wallet.types'
import { useUiStore } from '@/stores'
import { getErrorMessage } from '@/utils/errors'
import { cn } from '@/utils/helpers'
import { useConfirmTopup, useMyTopups } from '../hooks/useWalletQueries'

type TopupFilter = 'ALL' | WalletTopupStatus

const STATUS_META: Record<
  WalletTopupStatus,
  { label: string; shortLabel: string; color: string; bg: string; iconBg: string }
> = {
  PAID: {
    label: 'Đã nạp thành công',
    shortLabel: 'Đã nạp',
    color: '#15803d',
    bg: '#dcfce7',
    iconBg: 'bg-leaf-50',
  },
  PENDING: {
    label: 'Đang chờ thanh toán',
    shortLabel: 'Đang chờ',
    color: '#b45309',
    bg: '#fef3c7',
    iconBg: 'bg-amber-50',
  },
  CANCELLED: {
    label: 'Đã huỷ / hết hạn',
    shortLabel: 'Đã huỷ',
    color: '#dc2626',
    bg: '#fee2e2',
    iconBg: 'bg-rose-50',
  },
}

function formatDateTime(v?: string | number[] | null) {
  if (!v) return 'Gần đây'
  let d: Date
  if (Array.isArray(v)) {
    d = new Date(v[0], (v[1] || 1) - 1, v[2] || 1, v[3] || 0, v[4] || 0)
  } else {
    d = new Date(v)
  }
  if (Number.isNaN(d.getTime())) return 'Gần đây'
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  const date = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
  return `${time} · ${date}`
}

/** Danh sách 20 lệnh nạp ví gần nhất qua PayOS (hỗ trợ lọc trạng thái và kiểm tra lại lệnh đang chờ) */
export function TopupHistoryList({
  onConfirmed,
  returnPath = '/shop/wallet',
}: {
  onConfirmed?: () => void
  returnPath?: string
}) {
  const { data: topups, isLoading, isError } = useMyTopups()
  const confirmTopup = useConfirmTopup()
  const showToast = useUiStore((s) => s.showToast)
  const [openId, setOpenId] = useState<number | null>(null)
  const [statusFilter, setStatusFilter] = useState<TopupFilter>('ALL')
  const [checkingCode, setCheckingCode] = useState<string | null>(null)

  const list = useMemo(() => topups ?? [], [topups])

  const counts = useMemo(() => {
    let paid = 0
    let pending = 0
    let cancelled = 0
    for (const item of list) {
      if (item.status === 'PAID') paid++
      else if (item.status === 'PENDING') pending++
      else if (item.status === 'CANCELLED') cancelled++
    }
    return { paid, pending, cancelled }
  }, [list])

  const filtered = useMemo(() => {
    if (statusFilter === 'ALL') return list
    return list.filter((item) => item.status === statusFilter)
  }, [list, statusFilter])

  const handleRecheck = async (orderCode: string) => {
    if (checkingCode) return
    setCheckingCode(orderCode)
    try {
      const checked = await confirmTopup.mutateAsync(orderCode)
      if (checked.status === 'PAID') {
        showToast(`Đã xác nhận nạp ${money(Number(checked.amount))} vào ví.`)
        onConfirmed?.()
      } else if (checked.status === 'CANCELLED') {
        showToast('Lệnh nạp đã huỷ hoặc hết hạn, ví không thay đổi.')
      } else {
        showToast('PayOS chưa ghi nhận thanh toán cho lệnh này.')
      }
    } catch (err) {
      showToast(getErrorMessage(err, 'Không kiểm tra được trạng thái lệnh nạp.'))
    } finally {
      setCheckingCode(null)
    }
  }

  const handleContinuePay = async (item: WalletTopupResponse) => {
    if (!item.checkoutUrl) return
    if (Platform.OS === 'web') {
      window.location.assign(item.checkoutUrl)
      return
    }
    await WebBrowser.openAuthSessionAsync(item.checkoutUrl, Linking.createURL(returnPath))
    await handleRecheck(item.orderCode)
  }

  if (isLoading) {
    return (
      <View className="gap-2">
        <Skeleton className="h-16 w-full rounded-2xl" />
        <Skeleton className="h-16 w-full rounded-2xl" />
        <Skeleton className="h-16 w-full rounded-2xl" />
      </View>
    )
  }

  if (isError) {
    return (
      <View className="rounded-card bg-amber-50 p-4">
        <AppText className="text-center text-xs text-amber-800">
          Không thể tải lịch sử nạp tiền. Vui lòng kéo xuống để thử lại.
        </AppText>
      </View>
    )
  }

  if (list.length === 0) {
    return (
      <EmptyState
        title="Chưa có giao dịch nạp tiền"
        description='Khi bạn bấm "Nạp tiền vào ví" qua PayOS, các lệnh nạp sẽ hiển thị tại đây để dễ đối soát.'
      />
    )
  }

  const paidTotal = list
    .filter((item) => item.status === 'PAID')
    .reduce((sum, item) => sum + Number(item.amount || 0), 0)
  const pendingTotal = list
    .filter((item) => item.status === 'PENDING')
    .reduce((sum, item) => sum + Number(item.amount || 0), 0)

  return (
    <View className="gap-3">
      <View className="flex-row gap-2.5">
        <View className="flex-1 rounded-card border border-leaf-200 bg-leaf-50/70 p-3">
          <AppText className="text-[10px] font-semibold uppercase text-leaf-800">
            Đã nạp thành công
          </AppText>
          <AppText weight="extrabold" className="mt-0.5 text-sm text-leaf-900">
            {money(paidTotal)}
          </AppText>
        </View>
        <View className="flex-1 rounded-card border border-amber-200 bg-amber-50/70 p-3">
          <AppText className="text-[10px] font-semibold uppercase text-amber-800">
            Đang chờ ({counts.pending})
          </AppText>
          <AppText weight="extrabold" className="mt-0.5 text-sm text-amber-900">
            {money(pendingTotal)}
          </AppText>
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingHorizontal: 2 }}
        className="py-0.5"
      >
        <Pressable
          onPress={() => setStatusFilter('ALL')}
          className={cn(
            'rounded-full border px-3 py-1.5',
            statusFilter === 'ALL' ? 'border-emerald-500 bg-emerald-50' : 'border-transparent bg-slate-100',
          )}
        >
          <AppText weight="bold" className={cn('text-xs', statusFilter === 'ALL' ? 'text-emerald-800' : 'text-slate-600')}>
            Tất cả ({list.length})
          </AppText>
        </Pressable>

        {counts.paid > 0 && (
          <Pressable
            onPress={() => setStatusFilter('PAID')}
            className={cn(
              'flex-row items-center rounded-full border px-3 py-1.5',
              statusFilter === 'PAID' ? 'border-emerald-500 bg-emerald-100' : 'border-emerald-200/60 bg-emerald-50/70',
            )}
          >
            <View className="mr-1.5 h-2 w-2 rounded-full bg-emerald-600" />
            <AppText weight="bold" className="text-xs text-emerald-900">
              Đã nạp ({counts.paid})
            </AppText>
          </Pressable>
        )}

        {counts.pending > 0 && (
          <Pressable
            onPress={() => setStatusFilter('PENDING')}
            className={cn(
              'flex-row items-center rounded-full border px-3 py-1.5',
              statusFilter === 'PENDING' ? 'border-amber-500 bg-amber-100' : 'border-amber-200/60 bg-amber-50/70',
            )}
          >
            <View className="mr-1.5 h-2 w-2 rounded-full bg-amber-600" />
            <AppText weight="bold" className="text-xs text-amber-900">
              Đang chờ ({counts.pending})
            </AppText>
          </Pressable>
        )}

        {counts.cancelled > 0 && (
          <Pressable
            onPress={() => setStatusFilter('CANCELLED')}
            className={cn(
              'flex-row items-center rounded-full border px-3 py-1.5',
              statusFilter === 'CANCELLED' ? 'border-rose-500 bg-rose-100' : 'border-rose-200/60 bg-rose-50/70',
            )}
          >
            <View className="mr-1.5 h-2 w-2 rounded-full bg-rose-600" />
            <AppText weight="bold" className="text-xs text-rose-900">
              Đã huỷ ({counts.cancelled})
            </AppText>
          </Pressable>
        )}
      </ScrollView>

      <View className="gap-2">
        {filtered.map((item) => {
          const meta = STATUS_META[item.status] ?? STATUS_META.PENDING
          const open = openId === item.id
          const isPaid = item.status === 'PAID'
          const isPending = item.status === 'PENDING'
          const isChecking = checkingCode === item.orderCode

          return (
            <View key={item.id} className="overflow-hidden rounded-2xl border border-line bg-white shadow-xs">
              <Pressable
                onPress={() => setOpenId(open ? null : item.id)}
                className="flex-row items-center justify-between p-3.5 active:bg-slate-50"
              >
                <View className="min-w-0 flex-1 flex-row items-center gap-3 pr-2">
                  <View className={cn('h-10 w-10 shrink-0 items-center justify-center rounded-full', meta.iconBg)}>
                    {isPaid ? (
                      <CheckCircle2 size={18} color="#15803d" />
                    ) : isPending ? (
                      <Clock size={18} color="#b45309" />
                    ) : (
                      <XCircle size={18} color="#be123c" />
                    )}
                  </View>

                  <View className="min-w-0 flex-1">
                    <View className="flex-row items-center gap-1.5">
                      <AppText weight="extrabold" className={cn('text-sm', isPaid ? 'text-leaf-700' : 'text-ink')}>
                        {isPaid ? `+${money(Number(item.amount ?? 0))}` : money(Number(item.amount ?? 0))}
                      </AppText>
                      <AppText className="text-[11px] text-ink-muted">· PayOS</AppText>
                    </View>
                    <AppText numberOfLines={1} className="mt-0.5 text-[11px] text-ink-muted">
                      Mã lệnh #{item.orderCode}
                    </AppText>
                    <AppText className="mt-0.5 text-[10px] text-ink-subtle">
                      {formatDateTime(item.paidAt ?? item.createdAt)}
                    </AppText>
                  </View>
                </View>

                <View className="shrink-0 flex-row items-center gap-1.5">
                  <View className="rounded-full px-2.5 py-1" style={{ backgroundColor: meta.bg }}>
                    <AppText weight="bold" className="text-[11px]" style={{ color: meta.color }}>
                      {meta.shortLabel}
                    </AppText>
                  </View>
                  {open ? <ChevronUp size={16} color="#64748b" /> : <ChevronDown size={16} color="#64748b" />}
                </View>
              </Pressable>

              {open && (
                <View className="gap-2.5 border-t border-slate-100 bg-slate-50/80 p-3.5">
                  <View className="gap-1.5 rounded-xl border border-slate-200/60 bg-white p-3">
                    <View className="flex-row justify-between gap-2">
                      <AppText className="text-xs text-ink-muted">Mã giao dịch PayOS</AppText>
                      <AppText weight="bold" className="text-xs text-ink">
                        #{item.orderCode}
                      </AppText>
                    </View>
                    <View className="flex-row justify-between gap-2">
                      <AppText className="text-xs text-ink-muted">Số tiền nạp</AppText>
                      <AppText weight="extrabold" className="text-xs text-leaf-800">
                        {money(Number(item.amount ?? 0))}
                      </AppText>
                    </View>
                    <View className="flex-row justify-between gap-2">
                      <AppText className="text-xs text-ink-muted">Thời gian tạo</AppText>
                      <AppText className="text-xs text-ink">{formatDateTime(item.createdAt)}</AppText>
                    </View>
                    {Boolean(item.paidAt) && (
                      <View className="flex-row justify-between gap-2">
                        <AppText className="text-xs text-ink-muted">Thanh toán lúc</AppText>
                        <AppText className="text-xs text-leaf-700">{formatDateTime(item.paidAt)}</AppText>
                      </View>
                    )}
                  </View>

                  {isPaid && (
                    <View className="rounded-xl bg-leaf-50 p-2.5">
                      <AppText className="text-xs leading-relaxed text-leaf-900">
                        Tiền đã được cộng vào số dư khả dụng của ví (không tính vào doanh thu bán hàng).
                      </AppText>
                    </View>
                  )}

                  {isPending && (
                    <View className="gap-2 rounded-xl bg-amber-50 p-2.5">
                      <AppText className="text-xs leading-relaxed text-amber-900">
                        Lệnh nạp chưa được xác nhận thanh toán. Nếu bạn đã chuyển khoản, bấm Kiểm tra lại để cập nhật số dư.
                      </AppText>
                      <View className="flex-row gap-2">
                        <Pressable
                          disabled={isChecking}
                          onPress={() => void handleRecheck(item.orderCode)}
                          className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-amber-400 bg-white py-2 active:bg-amber-100"
                        >
                          <RefreshCw size={13} color="#b45309" />
                          <AppText weight="bold" className="text-xs text-amber-900">
                            {isChecking ? 'Đang kiểm tra...' : 'Kiểm tra lại'}
                          </AppText>
                        </Pressable>
                        {Boolean(item.checkoutUrl) && (
                          <Pressable
                            onPress={() => void handleContinuePay(item)}
                            className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl bg-leaf-700 py-2 active:bg-leaf-800"
                          >
                            <ExternalLink size={13} color="#ffffff" />
                            <AppText weight="bold" className="text-xs text-white">
                              Thanh toán tiếp
                            </AppText>
                          </Pressable>
                        )}
                      </View>
                    </View>
                  )}

                  {item.status === 'CANCELLED' && (
                    <View className="rounded-xl bg-rose-50 p-2.5">
                      <AppText className="text-xs leading-relaxed text-rose-800">
                        Lệnh nạp đã bị huỷ hoặc quá hạn 30 phút. Số dư ví không thay đổi.
                      </AppText>
                    </View>
                  )}
                </View>
              )}
            </View>
          )
        })}
      </View>
    </View>
  )
}
