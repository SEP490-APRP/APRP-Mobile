import { Camera, CheckCircle2, Clock, Map as MapIcon, MapPin, Navigation, Phone, Warehouse, X, XCircle } from 'lucide-react-native'
import { useState, type ReactNode } from 'react'
import { ActivityIndicator, Image, Linking, Pressable, View } from 'react-native'
import { AppText, Button } from '@/components/ui'
import { ImageSourceSheet, uploadImageUrl, usePickProductImage, type ImageSource } from '@/features/shop'
import type { PreOrderResponse, PriorityLevel } from '@/services'
import { useUiStore } from '@/stores'
import { colors } from '@/theme/colors'
import { getErrorMessage } from '@/utils/errors'
import { cn } from '@/utils/helpers'
import { directionsUrl, fmtDateTime, formatCrateBreakdown, formatVnd } from '../utils/campaignFormat'
import { Pill } from './CampaignBits'

const PRIORITY: Record<PriorityLevel, { label: string; tone: 'rose' | 'amber' | 'leaf' }> = {
  URGENT: { label: 'Gấp', tone: 'rose' },
  HIGH: { label: 'Ưu tiên', tone: 'amber' },
  NORMAL: { label: 'Thường', tone: 'leaf' },
}

export const FAIL_REASONS = [
  'Không liên lạc được người nhận',
  'Người nhận hẹn giao lại',
  'Sai địa chỉ',
  'Người nhận từ chối nhận hàng',
  'Hàng hư hỏng / có vấn đề (hoàn về Hub)',
]
export const DAMAGED_FAIL_REASON = 'Hàng hư hỏng / có vấn đề (hoàn về Hub)'

/** Phí dịch vụ shipper (khớp capnong.wallet.shipper-fee-rate) */
const SHIPPER_FEE_RATE = 0.03
const shipperEarn = (o: PreOrderResponse) =>
  o.shipperEarnEstimate != null ? Math.round(Number(o.shipperEarnEstimate)) : Math.round(Number(o.shippingBaseFee ?? o.shippingFee ?? 0) * (1 - SHIPPER_FEE_RATE))

/** Thẻ đơn chiến dịch cho tài xế (OrderCard trong ShipperCampaignOrders bản web) */
export function ShipperPreOrderCard({
  o,
  action,
  hideHub = false,
  onOpenMap,
}: {
  o: PreOrderResponse
  action: ReactNode
  hideHub?: boolean
  onOpenMap?: () => void
}) {
  const p = PRIORITY[(o.priorityLevel ?? 'NORMAL') as PriorityLevel]
  return (
    <View className={cn('gap-3 rounded-panel border bg-white p-4', o.priorityLevel === 'URGENT' ? 'border-rose-200' : 'border-line')}>
      <View className="flex-row items-start justify-between gap-3">
        <View className="min-w-0 flex-1 gap-1">
          <View className="flex-row flex-wrap items-center gap-2">
            <Pill tone={p.tone} text={p.label} />
            <AppText weight="bold" className="text-xs text-ink-subtle">
              {o.code}
              {o.deliveryZone ? ` · ${o.deliveryZone}` : ''}
            </AppText>
          </View>
          <AppText weight="extrabold" className="text-lg">
            {o.recipientName}
          </AppText>
          <View className="flex-row gap-1">
            <MapPin size={14} color={colors.inkSubtle} />
            <AppText className="flex-1 text-sm text-ink-muted">{o.shippingAddress}</AppText>
          </View>
        </View>
        <View className="items-end">
          <AppText weight="bold" className="text-[11px] uppercase text-ink-subtle">
            Thu khi giao
          </AppText>
          <AppText weight="extrabold" className="text-xl text-leaf-700">
            {formatVnd(o.remainingAmount)}
          </AppText>
          {shipperEarn(o) > 0 && (
            <AppText weight="bold" className="text-xs text-leaf-600">
              Cước {formatVnd(shipperEarn(o))}
            </AppText>
          )}
        </View>
      </View>
      {!hideHub && !!o.hubName && <HubPickup o={o} />}
      {Number(o.codReservedAmount ?? 0) > 0 && (
        <AppText weight="semibold" className="text-xs text-sky-700">
          Đang ký quỹ {formatVnd(o.codReservedAmount)} · giao xong trừ ví, thất bại lỗi khách hoàn ngay (hàng hỏng giữ tới khi trả về Hub)
        </AppText>
      )}
      <View className="gap-1 rounded-2xl bg-paper px-3 py-2">
        <AppText weight="semibold" className="text-xs">
          {formatCrateBreakdown(o)} ({o.totalKg} kg)
        </AppText>
        <View className="flex-row items-center gap-1">
          <Clock size={12} color={colors.inkSubtle} />
          <AppText className="text-xs text-ink-muted">
            Giao trước{' '}
            <AppText weight="bold" className={cn('text-xs', o.priorityLevel === 'URGENT' && 'text-sale')}>
              {fmtDateTime(o.deliverBy)}
            </AppText>
          </AppText>
        </View>
        {!!o.priorityReason && <AppText className="text-xs text-ink-muted">{o.priorityReason}</AppText>}
        {!!o.sourceShopName && (
          <AppText className="text-xs text-ink-muted">
            Lô: {o.sourceShopName} · {o.sourceProductName}
          </AppText>
        )}
      </View>
      {(onOpenMap || !!o.recipientPhone) && (
        <View className="flex-row gap-2">
          {onOpenMap && (
            <Pressable
              onPress={onOpenMap}
              accessibilityRole="button"
              className="h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-leaf-200 bg-leaf-50 px-3 active:bg-leaf-100"
            >
              <MapIcon size={15} color={colors.leaf700} />
              <AppText weight="bold" numberOfLines={1} className="text-sm text-leaf-700">
                Bản đồ
              </AppText>
            </Pressable>
          )}
          {!!o.recipientPhone && <SmallLink icon={Phone} label="Gọi" url={`tel:${o.recipientPhone}`} />}
        </View>
      )}
      {action}
    </View>
  )
}

/** Hub shipper tới lấy hàng: xe CapNong đã chở thùng từ điểm tập kết tới đây */
function HubPickup({ o }: { o: PreOrderResponse }) {
  const url = directionsUrl(o.hubLatitude, o.hubLongitude, o.hubAddress)
  const pickedUp = o.status === 'SHIPPING' || !!o.pickedUpAt
  return (
    <View className="gap-1.5 rounded-2xl border border-leaf-200 bg-leaf-50 p-3">
      <View className="flex-row items-center gap-2">
        <Warehouse size={16} color={colors.leaf700} />
        <AppText weight="extrabold" className="flex-1 text-sm text-leaf-800">
          {pickedUp ? 'Đã lấy hàng tại' : 'Lấy hàng tại'} {/^hub /i.test(o.hubName ?? '') ? o.hubName : `hub ${o.hubName}`}
        </AppText>
      </View>
      {!!o.hubAddress && <AppText className="text-xs text-ink-muted">{o.hubAddress}</AppText>}
      {(!!o.hubOpenHours || !!o.hubPhone) && (
        <AppText className="text-xs text-ink-subtle">{[o.hubOpenHours, o.hubPhone].filter(Boolean).join(' · ')}</AppText>
      )}
      {!pickedUp && (url || !!o.hubPhone) && (
        <View className="flex-row gap-2">
          {url && (
            <Pressable
              onPress={() => void Linking.openURL(url)}
              accessibilityRole="button"
              className="h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl bg-leaf-700 px-3 active:opacity-85"
            >
              <Navigation size={15} color={colors.white} />
              <AppText weight="bold" numberOfLines={1} className="text-sm text-white">
                Đường tới hub
              </AppText>
            </Pressable>
          )}
          {!!o.hubPhone && <SmallLink icon={Phone} label="Gọi hub" url={`tel:${o.hubPhone}`} />}
        </View>
      )}
    </View>
  )
}

function SmallLink({ icon: Icon, label, url }: { icon: typeof Phone; label: string; url: string }) {
  return (
    <Pressable
      onPress={() => void Linking.openURL(url)}
      accessibilityRole="button"
      className="h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-leaf-200 bg-white px-3 active:bg-leaf-50"
    >
      <Icon size={15} color={colors.leaf700} />
      <AppText weight="bold" numberOfLines={1} className="text-sm text-leaf-700">
        {label}
      </AppText>
    </Pressable>
  )
}

export type PreOrderFailPayload = {
  reason: string
  podImageUrl: string
  damagedReturn: boolean
}

/** Đang giao: chụp ảnh giao hàng rồi bấm Giao xong, hoặc báo thất bại (bắt buộc ảnh bằng chứng) */
export function DeliveringActions({
  o,
  onDeliver,
  onFail,
  busy,
  distanceMeters,
}: {
  o: PreOrderResponse
  onDeliver: (pod: string) => void
  onFail: (payload: PreOrderFailPayload) => void
  busy: boolean
  distanceMeters?: number | null
}) {
  const pick = usePickProductImage()
  const showToast = useUiStore((s) => s.showToast)
  const [photo, setPhoto] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [sourceOpen, setSourceOpen] = useState(false)
  const [failing, setFailing] = useState(false)
  const [reason, setReason] = useState(FAIL_REASONS[0])
  const isDamagedReason = reason === DAMAGED_FAIL_REASON

  const onPick = async (source: ImageSource) => {
    setSourceOpen(false)
    let file: Awaited<ReturnType<typeof pick>> = undefined
    try {
      file = await pick(source, [3, 4])
    } catch (e) {
      showToast(getErrorMessage(e, 'Không mở được camera hoặc thư viện ảnh.'))
      return
    }
    if (!file) return
    setUploading(true)
    try {
      setPhoto(await uploadImageUrl(file, 'pod'))
    } catch (e) {
      showToast(getErrorMessage(e, 'Không tải được ảnh bằng chứng.'))
    } finally {
      setUploading(false)
    }
  }

  const photoPreview = photo ? (
    <View className="relative overflow-hidden rounded-xl border border-leaf-200 bg-paper">
      <Image source={{ uri: photo }} className="h-44 w-full" resizeMode="cover" />
      <Pressable
        disabled={busy || uploading}
        onPress={() => setPhoto(null)}
        accessibilityRole="button"
        accessibilityLabel="Xoá ảnh bằng chứng"
        className="absolute right-2 top-2 h-7 w-7 items-center justify-center rounded-full bg-black/60 active:bg-black/80"
      >
        <X size={14} color="#ffffff" />
      </Pressable>
    </View>
  ) : null

  if (failing) {
    return (
      <View className="gap-2">
        {FAIL_REASONS.map((r) => (
          <Pressable
            key={r}
            disabled={busy || uploading}
            onPress={() => setReason(r)}
            className={cn(
              'rounded-xl border px-3 py-2',
              reason === r ? 'border-sale bg-rose-50' : 'border-line',
              (busy || uploading) && 'opacity-60',
            )}
          >
            <AppText className={cn('text-xs', reason === r ? 'font-bold text-rose-700' : 'text-ink')}>{r}</AppText>
          </Pressable>
        ))}
        {isDamagedReason && (
          <View className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2">
            <AppText weight="semibold" className="text-xs leading-snug text-amber-900">
              Đơn hàng hỏng cần mang hoàn về Hub. Ký quỹ COD sẽ giữ nguyên cho tới khi Admin Hub xác nhận đã nhận lại hàng.
            </AppText>
          </View>
        )}
        <Pressable
          disabled={busy || uploading}
          onPress={() => setSourceOpen(true)}
          accessibilityRole="button"
          className={cn(
            'h-11 flex-row items-center justify-center gap-1.5 rounded-xl border px-3',
            photo ? 'border-leaf-200 bg-leaf-50 active:bg-leaf-100' : 'border-rose-300 bg-white active:bg-rose-50',
            (busy || uploading) && 'opacity-50',
          )}
        >
          {uploading ? (
            <ActivityIndicator size="small" color={colors.sale} />
          ) : (
            <Camera size={15} color={photo ? colors.leaf800 : colors.sale} />
          )}
          <AppText weight="bold" numberOfLines={1} className={cn('text-sm', photo ? 'text-leaf-800' : 'text-rose-700')}>
            {photo ? 'Đã chụp ảnh bằng chứng (bấm để đổi)' : 'Chụp ảnh bằng chứng (bắt buộc)'}
          </AppText>
        </Pressable>
        {photoPreview}
        {!photo && (
          <AppText className="text-[11px] text-amber-700">
            {isDamagedReason
              ? 'Chụp ảnh tình trạng hàng hỏng trước khi xác nhận để hoàn về Hub.'
              : 'Chụp ảnh bằng chứng tại địa chỉ khách (cửa đóng, lịch sử gọi…) trước khi xác nhận thất bại.'}
          </AppText>
        )}
        <View className="flex-row gap-2">
          <View className="flex-[1.5]">
            <Button
              title="Xác nhận thất bại"
              variant="danger"
              lines={1}
              className="min-h-[46px] px-3"
              textClassName="text-sm"
              disabled={!photo || uploading}
              loading={busy}
              onPress={() => photo && onFail({ reason, podImageUrl: photo, damagedReturn: isDamagedReason })}
            />
          </View>
          <View className="flex-1">
            <Button
              title="Huỷ"
              variant="outline"
              lines={1}
              disabled={busy || uploading}
              className="min-h-[46px] border-line-strong bg-white px-3 active:bg-paper"
              textClassName="text-sm text-ink-muted"
              onPress={() => setFailing(false)}
            />
          </View>
        </View>
        <ImageSourceSheet
          visible={sourceOpen}
          title="Ảnh bằng chứng thất bại"
          subtitle={isDamagedReason ? 'Chụp rõ phần hàng hư hỏng để hoàn về Hub' : 'Chụp bằng chứng tại địa chỉ giao hàng'}
          onClose={() => setSourceOpen(false)}
          onPick={(s) => void onPick(s)}
        />
      </View>
    )
  }

  return (
    <View className="gap-2">
      {distanceMeters != null && (
        <AppText className="text-[11px] font-semibold text-ink-muted">
          Hiện cách {o.recipientName || 'khách'} ~{distanceMeters}m (yêu cầu ≤ 500m để xác nhận)
        </AppText>
      )}
      <View className="flex-row gap-2">
        <Pressable
          disabled={busy || uploading}
          onPress={() => setSourceOpen(true)}
          accessibilityRole="button"
          className={cn(
            'h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border px-3',
            photo ? 'border-leaf-200 bg-leaf-50 active:bg-leaf-100' : 'border-leaf-700 bg-white active:bg-leaf-50',
            (busy || uploading) && 'opacity-50',
          )}
        >
          {uploading ? (
            <ActivityIndicator size="small" color={colors.leaf700} />
          ) : (
            <Camera size={15} color={photo ? colors.leaf800 : colors.leaf700} />
          )}
          <AppText weight="bold" numberOfLines={1} className={cn('text-sm', photo ? 'text-leaf-800' : 'text-leaf-700')}>
            {photo ? 'Đã chụp ảnh' : 'Ảnh giao hàng'}
          </AppText>
        </Pressable>
        <Pressable
          disabled={busy || uploading}
          onPress={() => setFailing(true)}
          accessibilityRole="button"
          className={cn(
            'h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-white px-3 active:bg-rose-50',
            (busy || uploading) && 'opacity-50',
          )}
        >
          <XCircle size={15} color={colors.sale} />
          <AppText weight="bold" numberOfLines={1} className="text-sm text-rose-700">
            Thất bại
          </AppText>
        </Pressable>
      </View>
      {photoPreview}
      {!photo && <AppText className="text-[11px] text-amber-700">Chụp ảnh giao hàng trước khi bấm Giao xong.</AppText>}
      <Button
        title={`Giao xong · đã thu ${formatVnd(o.remainingAmount)}`}
        icon={CheckCircle2}
        lines={1}
        className="min-h-[48px]"
        textClassName="text-sm"
        disabled={!photo || uploading}
        loading={busy}
        onPress={() => photo && onDeliver(photo)}
      />
      <ImageSourceSheet
        visible={sourceOpen}
        title="Ảnh giao hàng"
        subtitle="Chụp thùng hàng tại nơi giao"
        onClose={() => setSourceOpen(false)}
        onPick={(s) => void onPick(s)}
      />
    </View>
  )
}
