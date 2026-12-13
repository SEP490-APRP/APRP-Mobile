import { router } from 'expo-router'
import { ChevronRight, CircleCheck, CircleX, MapPin, PackageCheck, Truck } from 'lucide-react-native'
import { Image, Pressable, View } from 'react-native'
import { AppText, BottomSheet, Button } from '@/components/ui'
import { fmtDateTime, formatCrateBreakdown, formatKg, formatVnd } from '@/features/campaign/utils/campaignFormat'
import { money } from '@/features/product'
import type { HubTrip, PreOrderResponse } from '@/services'
import { colors } from '@/theme/colors'
import { cn } from '@/utils/helpers'

export type CampaignHistoryTarget =
  | { kind: 'trip'; trip: HubTrip }
  | { kind: 'order'; order: PreOrderResponse }

function formatShortDateTime(raw?: string | null): string {
  if (!raw) return ''
  const d = new Date(raw.length === 10 ? `${raw}T00:00:00` : raw)
  if (Number.isNaN(d.getTime())) return ''
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  const mo = String(d.getMonth() + 1).padStart(2, '0')
  return `${hh}:${mm} · ${dd}/${mo}`
}

function DetailRow({ label, value, bold, accent }: { label: string; value: string; bold?: boolean; accent?: boolean }) {
  return (
    <View className="flex-row items-start justify-between gap-3 py-1">
      <AppText className="text-xs text-ink-muted">{label}</AppText>
      <AppText
        weight={bold ? 'extrabold' : 'semibold'}
        className={cn('flex-1 text-right text-xs', accent ? 'text-leaf-700' : 'text-ink')}
      >
        {value}
      </AppText>
    </View>
  )
}

/** Thẻ lịch sử gọn cho chuyến xe chở hàng ra Hub, đồng bộ với CompletedTripCard. */
export function CompletedHubTripCard({ trip, onPress }: { trip: HubTrip; onPress: () => void }) {
  const netFee = Number(trip.netAmount ?? trip.feeAmount ?? 0)
  const doneTime = formatShortDateTime(trip.deliveredAt || trip.pickupDate)
  const stopsText =
    trip.stops?.length > 0
      ? trip.stops.map((s) => s.hubName || 'Hub').join(', ')
      : 'Hub nhận hàng'

  return (
    <Pressable
      onPress={onPress}
      className="gap-2.5 rounded-panel border border-line bg-white p-4 active:bg-slate-50"
    >
      <View className="flex-row items-center justify-between gap-2">
        <View className="min-w-0 flex-1 flex-row items-center gap-2">
          <View className="h-8 w-8 items-center justify-center rounded-full bg-leaf-50">
            <Truck size={15} color={colors.leaf700} />
          </View>
          <View className="min-w-0 flex-1">
            <AppText weight="extrabold" numberOfLines={1} className="text-sm">
              Xe {trip.tripNo} · Chuyến ra Hub
            </AppText>
            {!!doneTime && <AppText className="text-[11px] text-ink-subtle">{doneTime}</AppText>}
          </View>
        </View>
        <View className="items-end">
          <AppText weight="extrabold" className="text-sm text-leaf-700">
            +{money(netFee)}
          </AppText>
          <AppText className="text-[10px] text-ink-muted">Cước thực nhận</AppText>
        </View>
      </View>

      <View className="gap-1 rounded-xl bg-paper px-3 py-2">
        <AppText numberOfLines={1} className="text-xs leading-snug text-ink">
          <AppText weight="bold">Chiến dịch:</AppText> {trip.campaignTitle}
        </AppText>
        <AppText numberOfLines={2} className="text-xs leading-snug text-ink-muted">
          <AppText weight="bold">Lộ trình:</AppText> {trip.collectionSiteName || 'Điểm tập kết'} → {stopsText} · {formatKg(trip.totalKg)}
        </AppText>
      </View>

      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-row flex-wrap items-center gap-1.5">
          <View className="rounded-full bg-leaf-50 px-2.5 py-0.5">
            <AppText weight="semibold" className="text-xs text-leaf-800">
              Đã giao tới hub
            </AppText>
          </View>
          <View className={cn('rounded-full px-2 py-0.5', trip.paidAt ? 'bg-leaf-50' : 'bg-sun-100')}>
            <AppText weight="semibold" className={cn('text-xs', trip.paidAt ? 'text-leaf-700' : 'text-soil-700')}>
              {trip.paidAt ? 'Đã giải ngân' : 'Chờ giải ngân'}
            </AppText>
          </View>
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

/** Thẻ lịch sử gọn cho đơn chiến dịch giao từ Hub, đồng bộ với CompletedTripCard. */
export function CompletedCampaignOrderCard({ order, onPress }: { order: PreOrderResponse; onPress: () => void }) {
  const ok = order.status === 'DELIVERED'
  const returnedHub = order.status === 'CANCELLED' && Boolean(order.returnedToHubAt)
  const income = ok
    ? Number(order.shipperIncomeAmount ?? order.shipperEarnEstimate ?? 0)
    : Number(order.shipperIncomeAmount ?? 0)
  const paid = income > 0
  const doneTime = formatShortDateTime(order.deliveredAt || order.returnedToHubAt || order.pickedUpAt || order.createdAt)

  return (
    <Pressable
      onPress={onPress}
      className="gap-2.5 rounded-panel border border-line bg-white p-4 active:bg-slate-50"
    >
      <View className="flex-row items-center justify-between gap-2">
        <View className="min-w-0 flex-1 flex-row items-center gap-2">
          <View className={cn('h-8 w-8 items-center justify-center rounded-full', ok ? 'bg-leaf-50' : 'bg-rose-50')}>
            {ok ? <CircleCheck size={16} color={colors.leaf700} /> : <CircleX size={16} color={colors.sale} />}
          </View>
          <View className="min-w-0 flex-1">
            <AppText weight="extrabold" numberOfLines={1} className="text-sm">
              Đơn chiến dịch {order.code}
            </AppText>
            {!!doneTime && <AppText className="text-[11px] text-ink-subtle">{doneTime}</AppText>}
          </View>
        </View>
        <View className="items-end">
          <AppText weight="extrabold" className={cn('text-sm', paid ? 'text-leaf-700' : 'text-ink-subtle')}>
            {paid ? `+${money(income)}` : money(0)}
          </AppText>
          <AppText className="text-[10px] text-ink-muted">Cước thực nhận</AppText>
        </View>
      </View>

      <View className="gap-1 rounded-xl bg-paper px-3 py-2">
        <AppText numberOfLines={1} className="text-xs leading-snug text-ink">
          <AppText weight="bold">Khách:</AppText> {order.recipientName || order.buyerName || 'Khách hàng'}
        </AppText>
        <AppText numberOfLines={2} className="text-xs leading-snug text-ink-muted">
          <AppText weight="bold">Từ:</AppText> {order.hubName || 'Hub trung chuyển'} · {formatCrateBreakdown(order)} ({order.totalKg} kg)
        </AppText>
      </View>

      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-row flex-wrap items-center gap-1.5">
          <View className={cn('rounded-full px-2.5 py-0.5', ok ? 'bg-leaf-50' : returnedHub ? 'bg-amber-50' : 'bg-rose-50')}>
            <AppText weight="semibold" className={cn('text-xs', ok ? 'text-leaf-800' : returnedHub ? 'text-amber-800' : 'text-rose-700')}>
              {ok ? 'Giao thành công' : returnedHub ? 'Đã hoàn về Hub' : 'Giao thất bại'}
            </AppText>
          </View>
          {ok && Number(order.remainingAmount ?? 0) > 0 && (
            <View className="rounded-full bg-amber-100 px-2 py-0.5">
              <AppText weight="semibold" className="text-xs text-amber-800">
                Thu hộ {money(Number(order.remainingAmount ?? 0))}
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

/** Tấm xem chi tiết lịch sử cho Đơn chiến dịch hoặc Chuyến xe ra Hub. */
export function CampaignHistoryDetailSheet({
  target,
  onClose,
}: {
  target: CampaignHistoryTarget | null
  onClose: () => void
}) {
  const isTrip = target?.kind === 'trip'
  const trip = isTrip ? target.trip : null
  const order = target?.kind === 'order' ? target.order : null

  return (
    <BottomSheet
      visible={target != null}
      title={
        trip
          ? `Chuyến xe ${trip.tripNo} · Ra Hub`
          : order
            ? `Đơn chiến dịch ${order.code}`
            : ''
      }
      subtitle={trip ? trip.campaignTitle : order?.campaignTitle}
      onClose={onClose}
      footer={
        <>
          <View className="flex-[0.8]">
            <Button
              title="Đóng"
              variant="outline"
              onPress={onClose}
              className="min-h-[48px] px-3"
              textClassName="text-sm"
            />
          </View>
          <View className="flex-[1.5]">
            <Button
              title="Đơn chiến dịch"
              onPress={() => {
                onClose()
                router.push('/shipper/campaign-orders' as any)
              }}
              className="min-h-[48px] px-3"
              textClassName="text-sm"
            />
          </View>
        </>
      }
    >
      {order && (
        <View className="gap-3">
          <View className="rounded-2xl bg-paper p-3.5">
            <DetailRow
              label="Trạng thái"
              value={
                order.status === 'DELIVERED'
                  ? 'Đã giao thành công'
                  : order.status === 'CANCELLED' && order.returnedToHubAt
                    ? 'Đã hoàn hàng hỏng về Hub'
                    : 'Giao thất bại'
              }
              bold
              accent={order.status === 'DELIVERED'}
            />
            {order.status !== 'DELIVERED' && !!order.failReason && (
              <DetailRow label="Lý do thất bại" value={order.failReason} />
            )}
            {!!order.returnedToHubAt && (
              <DetailRow
                label="Hub nhận lại lúc"
                value={`${fmtDateTime(order.returnedToHubAt)}${order.returnedToHubBy ? ` · ${order.returnedToHubBy}` : ''}`}
              />
            )}
            <DetailRow label="Chiến dịch" value={order.campaignTitle || '—'} />
            {!!order.sourceShopName && (
              <DetailRow
                label="Lô nhà vườn"
                value={`${order.sourceShopName}${order.sourceProductName ? ` · ${order.sourceProductName}` : ''}`}
              />
            )}
            <DetailRow label="Quy cách" value={`${formatCrateBreakdown(order)} · ${formatKg(order.totalKg)}`} />
          </View>

          <View className="rounded-2xl border border-line bg-white p-3.5">
            <DetailRow label="Nhận tại Hub" value={order.hubName || 'Hub trung chuyển'} bold />
            {!!order.hubAddress && <DetailRow label="Địa chỉ Hub" value={order.hubAddress} />}
            <DetailRow label="Người nhận" value={order.recipientName || order.buyerName || 'Khách hàng'} bold />
            {!!order.recipientPhone && <DetailRow label="SĐT người nhận" value={order.recipientPhone} />}
            {!!order.shippingAddress && <DetailRow label="Giao tới" value={order.shippingAddress} />}
          </View>

          <View className="rounded-2xl border border-line bg-white p-3.5">
            <DetailRow label="Giá trị đơn hàng" value={formatVnd(order.totalAmount)} />
            <DetailRow label="Khách đã đặt cọc" value={formatVnd(order.depositAmount)} />
            <DetailRow label="Thu hộ khi giao" value={formatVnd(order.remainingAmount)} bold />
            <DetailRow
              label="Cước shipper thực nhận"
              value={`+${formatVnd(
                order.status === 'DELIVERED'
                  ? order.shipperIncomeAmount ?? order.shipperEarnEstimate ?? 0
                  : order.shipperIncomeAmount ?? 0,
              )}`}
              bold
              accent
            />
          </View>

          {(order.pickedUpAt || order.deliveredAt) && (
            <View className="rounded-2xl bg-paper p-3.5">
              {!!order.pickedUpAt && <DetailRow label="Lấy tại Hub lúc" value={fmtDateTime(order.pickedUpAt)} />}
              {!!order.deliveredAt && <DetailRow label="Hoàn tất lúc" value={fmtDateTime(order.deliveredAt)} />}
            </View>
          )}

          {!!order.podImageUrl && (
            <View className="gap-1.5">
              <View className="flex-row items-center gap-1.5">
                <PackageCheck size={14} color={colors.leaf700} />
                <AppText weight="bold" className="text-xs text-ink-muted">
                  Ảnh bằng chứng giao hàng
                </AppText>
              </View>
              <Image
                source={{ uri: order.podImageUrl }}
                style={{ width: '100%', height: 180, borderRadius: 12 }}
                resizeMode="cover"
              />
            </View>
          )}
        </View>
      )}

      {trip && (
        <View className="gap-3">
          <View className="rounded-2xl bg-paper p-3.5">
            <DetailRow label="Trạng thái" value="Đã giao tới hub" bold accent />
            <DetailRow label="Tổng khối lượng" value={formatKg(trip.totalKg)} bold />
            {trip.routeKm != null && <DetailRow label="Quãng đường" value={`${trip.routeKm} km`} />}
            <DetailRow label="Cước gộp chuyến" value={formatVnd(trip.feeAmount)} />
            <DetailRow label="Cước thực nhận" value={`+${formatVnd(trip.netAmount ?? trip.feeAmount)}`} bold accent />
            <DetailRow label="Giải ngân" value={trip.paidAt ? `Đã giải ngân (${fmtDateTime(trip.paidAt)})` : 'Chờ hub duyệt'} />
          </View>

          <View className="rounded-2xl border border-line bg-white p-3.5">
            <DetailRow label="Điểm tập kết" value={trip.collectionSiteName || 'Điểm tập kết'} bold />
            {!!trip.collectionSiteAddress && <DetailRow label="Địa chỉ lấy hàng" value={trip.collectionSiteAddress} />}
            {!!trip.startedAt && <DetailRow label="Xuất phát lúc" value={fmtDateTime(trip.startedAt)} />}
            {!!trip.deliveredAt && <DetailRow label="Giao xong lúc" value={fmtDateTime(trip.deliveredAt)} />}
          </View>

          {trip.stops?.length > 0 && (
            <View className="gap-2 rounded-2xl border border-line bg-white p-3.5">
              <AppText weight="bold" className="text-xs text-ink-muted">
                Các Hub điểm dừng ({trip.stops.length})
              </AppText>
              {trip.stops.map((s, idx) => (
                <View key={`${s.hubId ?? idx}`} className={cn('gap-0.5 pt-1.5', idx > 0 && 'border-t border-line')}>
                  <View className="flex-row items-center justify-between gap-2">
                    <View className="flex-row items-center gap-1">
                      <MapPin size={12} color={colors.leaf700} />
                      <AppText weight="bold" className="text-xs text-ink">
                        {s.hubName || `Hub #${s.hubId ?? idx + 1}`}
                      </AppText>
                    </View>
                    <AppText weight="semibold" className="text-xs text-leaf-700">
                      {formatKg(s.kg)} · {s.orderCount ?? 0} đơn
                    </AppText>
                  </View>
                  {!!s.hubAddress && <AppText className="text-[11px] text-ink-muted">{s.hubAddress}</AppText>}
                  {!!s.arrivedAt && <AppText className="text-[11px] text-ink-subtle">Đến lúc {fmtDateTime(s.arrivedAt)}</AppText>}
                </View>
              ))}
            </View>
          )}

          {!!trip.shortageNote && (
            <View className="rounded-2xl bg-sun-100 p-3">
              <AppText weight="bold" className="text-xs text-soil-700">
                Ghi chú thiếu/hư: {trip.shortageNote}
              </AppText>
            </View>
          )}

          {!!trip.loadPhotoUrl && (
            <View className="gap-1.5">
              <AppText weight="bold" className="text-xs text-ink-muted">
                Ảnh bốc hàng tại điểm tập kết
              </AppText>
              <Image
                source={{ uri: trip.loadPhotoUrl }}
                style={{ width: '100%', height: 180, borderRadius: 12 }}
                resizeMode="cover"
              />
            </View>
          )}
        </View>
      )}
    </BottomSheet>
  )
}
