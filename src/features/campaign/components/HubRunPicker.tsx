import { Check, Navigation, Package, Warehouse } from 'lucide-react-native'
import { useState } from 'react'
import { Linking, Pressable, ScrollView, View } from 'react-native'
import { AppText, Button, ConfirmDialog } from '@/components/ui'
import { isExecutingHubTrip, shipperErrorCode, useActiveOrders, useShipperMyReturns } from '@/features/shipper'
import { TopupSheet, useMyWallet } from '@/features/wallet'
import type { PreOrderResponse } from '@/services'
import { useUiStore } from '@/stores'
import { colors } from '@/theme/colors'
import { getErrorMessage } from '@/utils/errors'
import { useHubTrips, useShipperCapacity, useShipperPreOrderAction, useShipperPreOrders } from '../hooks/useCampaignQueries'
import { formatKg, formatVnd, hubConfirmText } from '../utils/campaignFormat'
import {
  blockedReason,
  codOf,
  feeOf,
  groupByHub,
  kgOf,
  limitsOf,
  mapsRoute,
  pointOf,
  roadKm,
  routeKm,
  routeOrder,
  runTotals,
  suggestRun,
  type SuggestMode,
} from '../utils/hubRun'

const MODES: { id: SuggestMode; label: string }[] = [
  { id: 'near', label: 'Gần nhau' },
  { id: 'fee', label: 'Cước cao nhất' },
  { id: 'urgent', label: 'Đơn gấp trước' },
]

/** Đơn tại hub: tài xế chọn hub, tick nhiều đơn hoặc bấm gợi ý, rồi nhận cả chuyến một lần */
export function HubRunPicker({ orders, onAccepted }: { orders: PreOrderResponse[]; onAccepted?: () => void }) {
  const capacity = useShipperCapacity()
  const { acceptBatch } = useShipperPreOrderAction()
  const activeOrders = useActiveOrders()
  const myReturns = useShipperMyReturns()
  const hubTrips = useHubTrips()
  const campaignOrders = useShipperPreOrders()
  const showToast = useUiStore((s) => s.showToast)
  const [hubId, setHubId] = useState<number | null>(null)
  const [ids, setIds] = useState<number[]>([])
  const [mode, setMode] = useState<SuggestMode | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [topupOpen, setTopupOpen] = useState(false)
  const [topupMissing, setTopupMissing] = useState(0)
  const wallet = useMyWallet()

  const groups = groupByHub(orders)
  const hub = groups.find((g) => g.hubId === hubId) ?? groups[0]
  if (!hub) return null
  const activeOrder = activeOrders.data?.[0]
  const activeReturn = (myReturns.data ?? []).find(
    (r) => r.status === 'RETURN_SHIPPING' || r.status === 'RETURN_PICKED_UP',
  )
  const activeTrip = (hubTrips.mine.data ?? []).find((t) => t.status !== 'DELIVERED' && t.status !== 'CANCELLED' && isExecutingHubTrip(t))
  const heldPreOrders = (campaignOrders.mine.data ?? []).filter((o) => o.status === 'READY' || o.status === 'SHIPPING')
  const departedPreOrder = heldPreOrders.find((o) => o.status === 'SHIPPING' || Boolean(o.pickedUpAt))
  const diffHubPreOrder = heldPreOrders.find((o) => o.hubId != null && Number(o.hubId) !== Number(hub.hubId))
  const lockReason = activeOrder
    ? `Bạn đang giao đơn thường #${activeOrder.orderId ?? activeOrder.id}. Hoàn tất đơn này trước khi nhận đơn chiến dịch.`
    : activeReturn
      ? `Bạn đang xử lý đơn hoàn trả #${activeReturn.id}. Hoàn tất trước khi nhận đơn chiến dịch.`
      : activeTrip
        ? `Bạn đang phụ trách chuyến xe ${activeTrip.tripNo} ra hub. Hoàn tất trước khi nhận đơn giao lẻ.`
        : departedPreOrder
          ? 'Bạn đang đi giao đơn chiến dịch. Giao xong đợt hiện tại mới nhận thêm được.'
          : diffHubPreOrder
            ? `Bạn đang giữ đơn tại ${diffHubPreOrder.hubName || 'hub khác'}. Hoàn tất trước khi nhận đơn ở hub này.`
            : null
  const limits = capacity.data ? limitsOf(capacity.data) : null
  const picked = routeOrder(hub.point, hub.orders.filter((o) => ids.includes(o.preOrderId)))
  const rest = hub.orders
    .filter((o) => !ids.includes(o.preOrderId))
    .sort((a, b) => (roadKm(hub.point, pointOf(a)) || 0) - (roadKm(hub.point, pointOf(b)) || 0))
  const totals = runTotals(picked)
  const km = routeKm(hub.point, picked)
  const link = picked.length ? mapsRoute(hub.point, picked) : null
  const overLimit = !!limits && (totals.kg > limits.kg || totals.cod > limits.cod)

  const reset = () => {
    setIds([])
    setMode(null)
  }
  const suggest = (m: SuggestMode) => {
    if (!limits || lockReason) return
    const next = suggestRun(hub.point, hub.orders, m, limits)
    setMode(m)
    setIds(next)
    if (!next.length) showToast('Không có đơn nào vừa sức chở và số dư ví hiện tại.')
  }
  const toggle = (id: number) => {
    if (lockReason) return
    setMode(null)
    setIds((x) => (x.includes(id) ? x.filter((i) => i !== id) : [...x, id]))
  }
  const accept = () =>
    acceptBatch.mutate(
      picked.map((o) => o.preOrderId),
      {
        onSuccess: () => {
          reset()
          showToast('Đã nhận đơn. Mở bản đồ lộ trình hoặc tới hub lấy đủ thùng để giao.')
          onAccepted?.()
        },
        onError: (e) => {
          if (shipperErrorCode(e) === 16013) {
            const avail = Number(wallet.data?.availableBalance ?? wallet.data?.balance ?? 0)
            setTopupMissing(Math.max(0, Math.ceil(totals.cod - Math.max(0, avail))))
            setTopupOpen(true)
          }
          showToast(getErrorMessage(e, 'Chưa nhận được chuyến.'))
        },
      },
    )

  const row = (o: PreOrderResponse, index: number | null) => {
    const on = index != null
    const blocked = !on && limits ? blockedReason(o, picked, limits) : null
    const isRowDisabled = Boolean(lockReason) || Boolean(blocked)
    const dist = roadKm(hub.point, pointOf(o))
    return (
      <Pressable
        key={o.preOrderId}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on, disabled: isRowDisabled }}
        disabled={isRowDisabled}
        onPress={() => toggle(o.preOrderId)}
        className={`flex-row items-start gap-3 border-t border-line px-4 py-3 ${on ? 'bg-leaf-50' : ''} ${isRowDisabled ? 'opacity-60' : 'active:bg-paper'}`}
      >
        <View className={`h-6 w-6 items-center justify-center rounded-full ${on ? 'bg-leaf-700' : 'border-2 border-line'}`}>
          {on && (
            <AppText weight="extrabold" className="text-xs text-white">
              {index + 1}
            </AppText>
          )}
        </View>
        <View className="min-w-0 flex-1">
          <AppText weight="extrabold" className="text-sm">
            {o.recipientName}
            {o.priorityLevel === 'URGENT' ? ' · Gấp' : ''}
          </AppText>
          <AppText className="text-xs text-ink-muted">{o.shippingAddress}</AppText>
          <AppText className="text-xs text-ink-subtle">
            {formatKg(kgOf(o))}
            {Number.isFinite(dist) ? ` · cách hub ${dist.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} km` : ''} · thu hộ {formatVnd(codOf(o))}
          </AppText>
          {!!hubConfirmText(o) && (
            <AppText weight="bold" className="text-[11px] text-leaf-700">
              ✓ {hubConfirmText(o)}
            </AppText>
          )}
          {!!blocked && (
            <AppText weight="bold" className="text-[11px] text-sale">
              {blocked}
            </AppText>
          )}
        </View>
        <AppText weight="extrabold" className="text-sm text-leaf-700">
          +{formatVnd(feeOf(o))}
        </AppText>
      </Pressable>
    )
  }

  return (
    <View className="overflow-hidden rounded-panel border border-line bg-white">
      {capacity.data && limits && (
        <View className="bg-paper px-4 py-2.5">
          <AppText className="text-xs text-ink-muted">
            {capacity.data.vehicleLabel}: còn chở được {formatKg(limits.kg)} / {formatKg(capacity.data.capacityKg)} · ví còn ký quỹ được {formatVnd(limits.cod)}
          </AppText>
        </View>
      )}
      {lockReason && (
        <View className="mx-3 mt-3 rounded-xl border border-soil-100 bg-sun-100 px-3 py-2.5">
          <AppText weight="semibold" className="text-xs leading-snug text-soil-700">
            {lockReason}
          </AppText>
        </View>
      )}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2 p-3">
        {groups.map((g) => {
          const on = g.hubId === hub.hubId
          return (
            <Pressable
              key={g.hubId}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => {
                setHubId(g.hubId)
                reset()
              }}
              className={`flex-row items-center gap-1.5 rounded-2xl px-3.5 py-2 ${on ? 'bg-leaf-700' : 'bg-paper'}`}
            >
              <Warehouse size={14} color={on ? colors.white : colors.ink} />
              <AppText weight="bold" className={`text-sm ${on ? 'text-white' : ''}`}>
                {g.name} ({g.orders.length})
              </AppText>
            </Pressable>
          )
        })}
      </ScrollView>
      <View className="flex-row flex-wrap items-center gap-2 px-4 pb-3">
        <AppText weight="bold" className="text-xs text-ink-subtle">
          Gợi ý chuyến
        </AppText>
        {MODES.map((m) => {
          const disabledMode = !limits || Boolean(lockReason)
          return (
            <Pressable
              key={m.id}
              disabled={disabledMode}
              onPress={() => suggest(m.id)}
              className={`rounded-full border px-3 py-1.5 ${mode === m.id ? 'border-leaf-700 bg-sun-300' : 'border-line'} ${disabledMode ? 'opacity-50' : ''}`}
            >
              <AppText weight="bold" className="text-xs">
                {m.label}
              </AppText>
            </Pressable>
          )
        })}
        {picked.length > 0 && (
          <Pressable onPress={reset} className="ml-auto py-1.5">
            <AppText weight="bold" className="text-xs text-ink-muted underline">
              Bỏ chọn
            </AppText>
          </Pressable>
        )}
      </View>
      {!!hub.address && <AppText className="px-4 pb-2 text-xs text-ink-subtle">Lấy hàng tại: {hub.address}</AppText>}
      {picked.length > 0 && (
        <View className="mx-3 mb-2 flex-row items-center justify-between rounded-xl border border-leaf-200 bg-leaf-50 px-3 py-2">
          <AppText weight="bold" className="text-xs text-leaf-900">
            Đã chọn {picked.length} đơn · {formatKg(totals.kg)} · Ký quỹ {formatVnd(totals.cod)}
          </AppText>
          <Pressable onPress={reset}>
            <AppText weight="bold" className="text-xs text-leaf-700 underline">
              Bỏ chọn
            </AppText>
          </Pressable>
        </View>
      )}

      {picked.map((o, i) => row(o, i))}
      {rest.map((o) => row(o, null))}

      <View className="gap-3 border-t border-line bg-paper p-4">
        <View className="flex-row flex-wrap gap-2">
          <Tile label="Tải" value={limits ? `${formatKg(totals.kg)} / ${formatKg(limits.kg)}` : formatKg(totals.kg)} />
          <Tile label="Bạn nhận" value={formatVnd(totals.fee)} cls="text-leaf-700" />
          <Tile label="Thu hộ cần giữ" value={formatVnd(totals.cod)} cls="text-amber-700" />
          <Tile label="Quãng đường" value={picked.length && km != null ? `~${km.toLocaleString('vi-VN')} km` : '—'} />
        </View>
        {link && (
          <Pressable onPress={() => void Linking.openURL(link).catch(() => {})} className="flex-row items-center justify-center gap-1.5 rounded-xl border border-line bg-white py-2.5">
            <Navigation size={15} color={colors.ink} />
            <AppText weight="bold" className="text-sm">
              Xem lộ trình
            </AppText>
          </Pressable>
        )}
        <Button
          title={lockReason ? 'Đang bận nhiệm vụ khác' : picked.length ? `Nhận ${picked.length} đơn` : 'Chọn đơn để nhận'}
          icon={picked.length && !lockReason ? Check : Package}
          disabled={!picked.length || overLimit || Boolean(lockReason)}
          loading={acceptBatch.isPending}
          onPress={() => setConfirmOpen(true)}
        />
      </View>

      <ConfirmDialog
        visible={confirmOpen}
        title={`Nhận ${picked.length} đơn giao từ ${hub.name}?`}
        message={`Tổng khối lượng ${formatKg(totals.kg)} · Thu nhập dự kiến ${formatVnd(totals.fee)} · Ký quỹ COD ${formatVnd(totals.cod)}.`}
        confirmLabel="Xác nhận nhận"
        loading={acceptBatch.isPending}
        onConfirm={() => {
          setConfirmOpen(false)
          accept()
        }}
        onCancel={() => setConfirmOpen(false)}
      />

      <TopupSheet
        visible={topupOpen}
        missing={topupMissing}
        onClose={() => setTopupOpen(false)}
        onPaid={() => void wallet.refetch()}
      />
    </View>
  )
}

function Tile({ label, value, cls = '' }: { label: string; value: string; cls?: string }) {
  return (
    <View className="min-w-[46%] flex-1 rounded-xl border border-line bg-white px-3 py-2">
      <AppText className="text-xs text-ink-subtle">{label}</AppText>
      <AppText weight="extrabold" className={`text-sm ${cls}`}>
        {value}
      </AppText>
    </View>
  )
}
