import { Image } from 'expo-image'
import { CheckCircle2, ChevronDown, ChevronUp, Clock, ExternalLink, XCircle } from 'lucide-react-native'
import { useMemo, useState } from 'react'
import { Linking, Pressable, ScrollView, View } from 'react-native'
import { AppText, EmptyState, Skeleton } from '@/components/ui'
import { money } from '@/features/product'
import { WITHDRAW_STATUS_LABEL } from '@/services/wallet.service'
import type { WithdrawResponse, WithdrawStatus } from '@/services/wallet.types'
import { cn } from '@/utils/helpers'
import { useMyWithdrawals } from '../hooks/useWalletQueries'

type StatusFilter = 'ALL' | 'PENDING' | 'COMPLETED' | 'REJECTED'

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

export function WithdrawHistoryList() {
  const { data: withdrawals, isLoading, isError } = useMyWithdrawals()
  const [openId, setOpenId] = useState<number | null>(null)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL')

  const list = withdrawals ?? []

  const counts = useMemo(() => {
    let pending = 0
    let completed = 0
    let rejected = 0
    for (const w of list) {
      if (w.status === 'PENDING') pending++
      else if (w.status === 'COMPLETED') completed++
      else if (w.status === 'REJECTED') rejected++
    }
    return { pending, completed, rejected }
  }, [list])

  const filtered = useMemo(() => {
    if (statusFilter === 'ALL') return list
    return list.filter((w) => w.status === statusFilter)
  }, [list, statusFilter])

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
          Không thể tải lịch sử rút tiền. Vui lòng kéo xuống để thử lại.
        </AppText>
      </View>
    )
  }

  if (list.length === 0) {
    return (
      <EmptyState
        title="Chưa có yêu cầu rút tiền"
        description="Bạn chưa tạo lệnh rút tiền nào từ ví này."
      />
    )
  }

  const completedTotal = list
    .filter((w) => w.status === 'COMPLETED')
    .reduce((sum, w) => sum + Number(w.amount || 0), 0)
  const pendingTotal = list
    .filter((w) => w.status === 'PENDING')
    .reduce((sum, w) => sum + Number(w.amount || 0), 0)

  return (
    <View className="gap-3">
      {/* Tóm tắt nhanh các lệnh rút */}
      <View className="flex-row gap-2.5">
        <View className="flex-1 rounded-card border border-leaf-200 bg-leaf-50/70 p-3">
          <AppText className="text-xs font-semibold uppercase text-leaf-800">
            Đã chuyển khoản
          </AppText>
          <AppText weight="extrabold" className="mt-0.5 text-sm text-leaf-900">
            {money(completedTotal)}
          </AppText>
        </View>
        <View className="flex-1 rounded-card border border-amber-200 bg-amber-50/70 p-3">
          <AppText className="text-xs font-semibold uppercase text-amber-800">
            Đang chờ duyệt ({counts.pending})
          </AppText>
          <AppText weight="extrabold" className="mt-0.5 text-sm text-amber-900">
            {money(pendingTotal)}
          </AppText>
        </View>
      </View>

      {/* Bộ lọc trạng thái dạng pills */}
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
            statusFilter === 'ALL'
              ? 'border-emerald-500 bg-emerald-50'
              : 'border-transparent bg-slate-100',
          )}
        >
          <AppText
            weight="bold"
            className={cn('text-xs', statusFilter === 'ALL' ? 'text-emerald-800' : 'text-slate-600')}
          >
            Tất cả ({list.length})
          </AppText>
        </Pressable>

        {counts.pending > 0 && (
          <Pressable
            onPress={() => setStatusFilter('PENDING')}
            className={cn(
              'flex-row items-center rounded-full border px-3 py-1.5',
              statusFilter === 'PENDING'
                ? 'border-amber-500 bg-amber-100'
                : 'border-amber-200/60 bg-amber-50/70',
            )}
          >
            <View className="mr-1.5 h-2 w-2 rounded-full bg-amber-600" />
            <AppText weight="bold" className="text-xs text-amber-900">
              Chờ duyệt ({counts.pending})
            </AppText>
          </Pressable>
        )}

        {counts.completed > 0 && (
          <Pressable
            onPress={() => setStatusFilter('COMPLETED')}
            className={cn(
              'flex-row items-center rounded-full border px-3 py-1.5',
              statusFilter === 'COMPLETED'
                ? 'border-emerald-500 bg-emerald-100'
                : 'border-emerald-200/60 bg-emerald-50/70',
            )}
          >
            <View className="mr-1.5 h-2 w-2 rounded-full bg-emerald-600" />
            <AppText weight="bold" className="text-xs text-emerald-900">
              Đã chuyển ({counts.completed})
            </AppText>
          </Pressable>
        )}

        {counts.rejected > 0 && (
          <Pressable
            onPress={() => setStatusFilter('REJECTED')}
            className={cn(
              'flex-row items-center rounded-full border px-3 py-1.5',
              statusFilter === 'REJECTED'
                ? 'border-rose-500 bg-rose-100'
                : 'border-rose-200/60 bg-rose-50/70',
            )}
          >
            <View className="mr-1.5 h-2 w-2 rounded-full bg-rose-600" />
            <AppText weight="bold" className="text-xs text-rose-900">
              Bị từ chối ({counts.rejected})
            </AppText>
          </Pressable>
        )}
      </ScrollView>

      {/* Danh sách lệnh rút thu gọn — bấm để xổ chi tiết */}
      <View className="gap-2">
        {filtered.map((item: WithdrawResponse) => {
          const meta = WITHDRAW_STATUS_LABEL[item.status as WithdrawStatus] ?? {
            label: item.status,
            color: '#64748b',
            bg: '#f1f5f9',
          }
          const maskedAccount =
            item.bankAccountNumber.length > 4
              ? `•••• ${item.bankAccountNumber.slice(-4)}`
              : item.bankAccountNumber
          const isCompleted = item.status === 'COMPLETED'
          const isPending = item.status === 'PENDING'
          const isRejected = item.status === 'REJECTED'
          const open = openId === item.id

          const shortStatusLabel = isCompleted
            ? 'Đã chuyển'
            : isPending
              ? 'Chờ duyệt'
              : isRejected
                ? 'Bị từ chối'
                : meta.label

          return (
            <View
              key={item.id}
              className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm"
            >
              {/* Hàng thu gọn — bấm để mở/đóng chi tiết */}
              <Pressable
                onPress={() => setOpenId(open ? null : item.id)}
                className="flex-row items-center justify-between p-3.5 active:bg-slate-50"
              >
                <View className="min-w-0 flex-1 flex-row items-center gap-3 pr-2">
                  <View
                    className={cn(
                      'h-10 w-10 shrink-0 items-center justify-center rounded-full',
                      isCompleted ? 'bg-leaf-50' : isRejected ? 'bg-rose-50' : 'bg-amber-50',
                    )}
                  >
                    {isCompleted ? (
                      <CheckCircle2 size={18} color="#15803d" />
                    ) : isRejected ? (
                      <XCircle size={18} color="#be123c" />
                    ) : (
                      <Clock size={18} color="#b45309" />
                    )}
                  </View>

                  <View className="min-w-0 flex-1">
                    <View className="flex-row items-center gap-1.5">
                      <AppText weight="extrabold" className="text-sm text-ink">
                        {money(item.amount)}
                      </AppText>
                      <AppText className="text-[11px] text-ink-muted">· #{item.id}</AppText>
                    </View>
                    <AppText className="mt-0.5 text-[11px] leading-snug text-ink-muted">
                      {item.bankName} {maskedAccount}
                    </AppText>
                    <AppText className="mt-0.5 text-[10px] text-ink-subtle">
                      {formatDateTime(item.createdAt)}
                    </AppText>
                  </View>
                </View>

                <View className="shrink-0 flex-row items-center gap-1.5">
                  <View
                    className="rounded-full px-2.5 py-1"
                    style={{ backgroundColor: meta.bg }}
                  >
                    <AppText
                      weight="bold"
                      className="text-xs"
                      style={{ color: meta.color }}
                    >
                      {shortStatusLabel}
                    </AppText>
                  </View>
                  {open ? (
                    <ChevronUp size={16} color="#64748b" />
                  ) : (
                    <ChevronDown size={16} color="#64748b" />
                  )}
                </View>
              </Pressable>

              {/* Chi tiết xổ xuống khi bấm */}
              {open && (
                <View className="gap-2.5 border-t border-slate-100 bg-slate-50/80 p-3.5">
                  <View className="gap-1 rounded-xl border border-slate-200/60 bg-white p-3">
                    <AppText weight="bold" className="text-xs text-ink">
                      {item.bankName} · {maskedAccount}
                    </AppText>
                    {Boolean(item.bankAccountHolder || item.bankAccountName) && (
                      <AppText className="text-xs text-ink-muted">
                        Chủ tài khoản: {item.bankAccountHolder || item.bankAccountName}
                      </AppText>
                    )}
                    <View className="mt-1.5 gap-1 border-t border-slate-100 pt-1.5">
                      <View className="flex-row justify-between">
                        <AppText className="text-xs text-ink-muted">Đã trừ khỏi ví chính</AppText>
                        <AppText weight="semibold" className="text-xs text-ink">
                          -{money(Number(item.amount ?? 0))}
                        </AppText>
                      </View>
                      <View className="flex-row justify-between">
                        <AppText className="text-xs text-ink-muted">Phí rút tiền</AppText>
                        <AppText weight="semibold" className="text-xs text-ink">
                          {money(Number(item.fee ?? 0))}
                        </AppText>
                      </View>
                      <View className="flex-row justify-between">
                        <AppText className="text-xs text-ink-muted">Thực nhận về ngân hàng</AppText>
                        <AppText weight="extrabold" className="text-xs text-leaf-800">
                          {money(Number(item.receiveAmount ?? item.amount))}
                        </AppText>
                      </View>
                    </View>
                  </View>

                  {isPending && (
                    <View className="rounded-xl bg-amber-50 p-2.5">
                      <AppText className="text-xs leading-relaxed text-amber-900">
                        Số dư đã được giữ cho lệnh rút này. Kế toán đang kiểm tra và chuyển khoản về ngân hàng của bạn.
                      </AppText>
                    </View>
                  )}

                  {isCompleted && (
                    <View className="gap-0.5 rounded-xl bg-leaf-50 p-2.5">
                      <AppText className="text-xs leading-relaxed text-leaf-800">
                        Kế toán đã xử lý chuyển khoản. Tiền thường vào tài khoản ngân hàng trong 5–15 phút.
                      </AppText>
                      {Boolean(item.processedAt) && (
                        <AppText className="text-[11px] text-leaf-700">
                          Xử lý lúc: {formatDateTime(item.processedAt)}
                        </AppText>
                      )}
                    </View>
                  )}

                  {isRejected && (
                    <View className="gap-0.5 rounded-xl bg-rose-50 p-2.5">
                      <AppText className="text-xs leading-relaxed text-rose-800">
                        Yêu cầu bị từ chối. Số tiền rút đã được hoàn trả về Ví chính (xem chi tiết tại mục Biến động số dư → Rút tiền).
                      </AppText>
                      {Boolean(item.processedAt) && (
                        <AppText className="text-[11px] text-rose-700">
                          Từ chối lúc: {formatDateTime(item.processedAt)}
                        </AppText>
                      )}
                    </View>
                  )}

                  {Boolean(item.note) && (
                    <AppText className="text-xs italic text-ink-muted">
                      Ghi chú của bạn: {item.note}
                    </AppText>
                  )}

                  {Boolean(item.adminNote) && (
                    <View
                      className={cn(
                        'rounded-xl border p-2.5',
                        isCompleted ? 'border-leaf-200/70 bg-leaf-50' : 'border-rose-200/70 bg-rose-50',
                      )}
                    >
                      <AppText
                        weight="semibold"
                        className={cn('text-xs', isCompleted ? 'text-leaf-900' : 'text-rose-800')}
                      >
                        Phản hồi kế toán: {item.adminNote}
                      </AppText>
                    </View>
                  )}

                  {(() => {
                    const proofs = [
                      ...(item.proofImageUrls ?? []),
                      ...(item.proofImageUrl && !(item.proofImageUrls ?? []).includes(item.proofImageUrl) ? [item.proofImageUrl] : []),
                    ].filter(Boolean)
                    if (proofs.length === 0) return null
                    return (
                      <View className="gap-1.5 rounded-xl border border-leaf-200/70 bg-white p-2.5">
                        <AppText weight="bold" className="text-xs text-leaf-800">
                          Ảnh chứng từ chuyển khoản ({proofs.length})
                        </AppText>
                        <View className="flex-row flex-wrap gap-2">
                          {proofs.map((url, idx) => (
                            <Pressable
                              key={`${url}-${idx}`}
                              onPress={() => void Linking.openURL(url).catch(() => undefined)}
                              className="overflow-hidden rounded-lg border border-line bg-slate-100"
                            >
                              <Image
                                source={{ uri: url }}
                                className="h-20 w-20"
                                contentFit="cover"
                              />
                              <View className="flex-row items-center justify-center gap-1 bg-white/95 py-0.5">
                                <ExternalLink size={10} color="#15803d" />
                                <AppText weight="semibold" className="text-xs text-leaf-800">
                                  Mở ảnh
                                </AppText>
                              </View>
                            </Pressable>
                          ))}
                        </View>
                      </View>
                    )
                  })()}
                </View>
              )}
            </View>
          )
        })}
      </View>
    </View>
  )
}
