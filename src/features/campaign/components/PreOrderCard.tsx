import { Image } from 'expo-image'
import { router } from 'expo-router'
import { Camera, ChevronRight, Clock, CreditCard, Flame, Phone, Scale, XCircle } from 'lucide-react-native'
import { useState } from 'react'
import { Modal, Pressable, View } from 'react-native'
import { AppText, BottomSheet, Button } from '@/components/ui'
import type { PreOrderResponse } from '@/services'
import { colors } from '@/theme/colors'
import { cn } from '@/utils/helpers'
import { fmtDateTime, formatCrateBreakdown, formatVnd, safeCallPhone } from '../utils/campaignFormat'
import { buildPreOrderTimeline, formatHubName, resolvePreOrderDisplay } from '../utils/preOrderStatus'
import { Notice, Pill } from './CampaignBits'

/** Thẻ đơn đặt trước chiến dịch (PreOrderCard bản web, theo dõi qua trạng thái & hành trình, không dùng Map) */
export function PreOrderCard({
  p,
  onPay,
  onCancel,
  onClaim,
  paying,
  cancelling,
  campaignHref,
}: {
  p: PreOrderResponse
  onPay: () => void
  onCancel: () => void
  onClaim: () => void
  paying: boolean
  cancelling: boolean
  campaignHref: string
}) {
  const [timelineOpen, setTimelineOpen] = useState(false)
  const [podOpen, setPodOpen] = useState(false)
  const display = resolvePreOrderDisplay(p)
  const timeline = buildPreOrderTimeline(p)
  const unpaid = p.status === 'PENDING'
  const reduced = p.originalCrateQuantity != null && p.originalCrateQuantity > p.crateQuantity
  const refund =
    Number(p.shortfallRefundAmount ?? 0) > 0
      ? Number(p.shortfallRefundAmount ?? 0)
      : p.depositStatus === 'REFUNDED'
        ? Number(p.depositAmount ?? 0)
        : 0
  const remainingDue = ['DEPOSIT_PAID', 'PROCESSING', 'READY', 'SHIPPING'].includes(p.status)
  const claimOpen =
    p.status === 'DELIVERED' && !!p.damageClaimDeadline && Date.parse(p.damageClaimDeadline) > Date.now() && p.damageClaimStatus !== 'PENDING'
  const showShipperContact = Boolean(p.shipperPhone) && (display.code === 'SHIPPER_ASSIGNED' || display.code === 'OUT_FOR_DELIVERY')
  const showHubContact =
    Boolean(p.hubPhone) &&
    ['AT_HUB_CHECKING', 'AT_HUB_ISSUE', 'WAITING_SHIPPER'].includes(display.code) &&
    !showShipperContact

  return (
    <View className={cn('overflow-hidden rounded-panel border bg-white', unpaid ? 'border-amber-300' : 'border-line')}>
      <Pressable onPress={() => router.push(campaignHref as never)} className="flex-row items-center gap-3 border-b border-line bg-orange-50/60 px-4 py-3">
        <View className="h-8 w-8 items-center justify-center rounded-xl bg-white">
          <Flame size={16} color="#ea580c" />
        </View>
        <View className="min-w-0 flex-1">
          <AppText weight="bold" numberOfLines={1} className="text-sm">
            {p.campaignTitle}
          </AppText>
          <AppText className="text-[11px] text-ink-subtle">
            Mã {p.code}
            {p.createdAt ? ` · ${fmtDateTime(p.createdAt)}` : ''}
          </AppText>
        </View>
        <ChevronRight size={16} color={colors.inkSubtle} />
      </Pressable>

      <View className="gap-2.5 p-4">
        <Pill tone={display.tone} text={display.badgeLabel} />
        <View className="flex-row items-start justify-between gap-3">
          <View className="flex-1 gap-0.5">
            <AppText weight="bold" className="text-sm">
              {formatCrateBreakdown(p)} · tổng {p.totalKg} kg
            </AppText>
            <AppText className="text-xs text-ink-muted">
              {formatVnd(p.unitPrice)}/kg ·{' '}
              {p.fulfillmentMethod === 'PICKUP'
                ? `tự đến lấy tại ${p.collectionSiteName || 'điểm tập kết'}`
                : `giao về ${p.shippingAddress || 'địa chỉ của bạn'} · phí giao ${Number(p.shippingFee ?? 0) > 0 ? formatVnd(p.shippingFee) : 'miễn phí'}`}
            </AppText>
          </View>
          <AppText weight="extrabold" className="text-sm text-leaf-700">
            {formatVnd(p.totalAmount)}
          </AppText>
        </View>

        {display.stepIndex >= 0 && (
          <View className="flex-row gap-0.5 pt-0.5">
            {display.steps.map((label, i) => (
              <View key={label} className="flex-1 gap-1">
                <View className={cn('h-1.5 rounded-full', i <= display.stepIndex ? 'bg-leaf-600' : 'bg-line')} />
                <AppText
                  weight="semibold"
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                  numberOfLines={1}
                  className={cn('text-center text-[10px]', i <= display.stepIndex ? 'text-leaf-700' : 'text-ink-subtle')}
                >
                  {label}
                </AppText>
              </View>
            ))}
          </View>
        )}

        <Notice tone={display.tone}>
          <AppText weight="extrabold" className="text-xs">
            {display.calloutTitle}
          </AppText>
          {'\n'}
          {display.calloutDesc}
        </Notice>

        {(showShipperContact || showHubContact) && (
          <View className="flex-row flex-wrap gap-2">
            {showShipperContact && (
              <Button
                title={`Gọi Shipper (${p.shipperPhone})`}
                variant="outline"
                icon={Phone}
                onPress={() => void safeCallPhone(p.shipperPhone)}
                className="min-h-[38px] px-3"
                textClassName="text-xs"
              />
            )}
            {showHubContact && (
              <Button
                title={`Gọi ${formatHubName(p.hubName)} (${p.hubPhone})`}
                variant="outline"
                icon={Phone}
                onPress={() => void safeCallPhone(p.hubPhone)}
                className="min-h-[38px] px-3"
                textClassName="text-xs"
              />
            )}
          </View>
        )}

        {Number(p.shippingDiscountAmount ?? 0) > 0 && (
          <Notice tone="leaf">Gom đơn cùng phường: giảm {formatVnd(p.shippingDiscountAmount)} phí giao</Notice>
        )}
        {reduced && <Notice>Giảm từ {p.originalCrateQuantity} thùng do nhà vườn thiếu hàng</Notice>}

        {p.damageClaimStatus && (
          <Notice tone={p.damageClaimStatus === 'PENDING' ? 'amber' : p.damageClaimStatus === 'APPROVED' ? 'leaf' : 'rose'}>
            {p.damageClaimStatus === 'PENDING'
              ? `Đã báo hư ${p.damageClaimKg} kg · CapNong đang xem ảnh`
              : p.damageClaimStatus === 'APPROVED'
                ? `Báo hư được duyệt ${p.damageClaimKg} kg · đã hoàn ${formatVnd(p.damageRefundTotal)} vào ví`
                : 'Báo hư gần nhất bị từ chối, xem lý do trong thông báo'}
          </Notice>
        )}
      </View>

      <View className="gap-3 border-t border-line bg-paper px-4 py-3">
        <View>
          <AppText className="text-xs text-ink-muted">
            {unpaid ? 'Cần cọc' : 'Đã cọc'}:{' '}
            <AppText weight="bold" className="text-xs">
              {formatVnd(p.depositAmount)}
            </AppText>
            {remainingDue && (
              <>
                {' · '}Trả khi nhận:{' '}
                <AppText weight="bold" className="text-xs">
                  {formatVnd(p.remainingAmount)}
                </AppText>
              </>
            )}
          </AppText>
          {refund > 0 && (
            <AppText weight="semibold" className="text-xs text-sale">
              Đã hoàn {formatVnd(refund)} vào ví
            </AppText>
          )}
        </View>
        <View className="flex-row flex-wrap gap-2">
          <Button
            title="Hành trình đơn hàng"
            variant="outline"
            icon={Clock}
            onPress={() => setTimelineOpen(true)}
            className="min-h-[38px] px-3"
            textClassName="text-xs"
          />
          {!!p.podImageUrl && (
            <Button
              title="Ảnh đã giao"
              variant="outline"
              icon={Camera}
              onPress={() => setPodOpen(true)}
              className="min-h-[38px] px-3"
              textClassName="text-xs"
            />
          )}
          {claimOpen && <Button title="Báo hàng hư" variant="outline" icon={Scale} onPress={onClaim} className="min-h-[38px] px-3" textClassName="text-xs" />}
          {unpaid && <Button title="Thanh toán cọc" icon={CreditCard} loading={paying} onPress={onPay} className="min-h-[38px] px-3" textClassName="text-xs" />}
          {unpaid && <Button title="Huỷ đơn" variant="ghost" icon={XCircle} loading={cancelling} onPress={onCancel} className="min-h-[38px] px-3" textClassName="text-xs" />}
        </View>
      </View>

      <BottomSheet
        visible={timelineOpen}
        title="Hành trình đơn hàng"
        subtitle={`${p.code} · ${p.campaignTitle}`}
        onClose={() => setTimelineOpen(false)}
      >
        <View className="gap-3 pb-4">
          <Notice tone={display.tone}>
            <AppText weight="extrabold" className="text-xs">
              {display.calloutTitle}
            </AppText>
            {'\n'}
            {display.calloutDesc}
          </Notice>
          {timeline.length === 0 ? (
            <AppText className="py-4 text-center text-xs text-ink-muted">Chưa có mốc cập nhật nào.</AppText>
          ) : (
            timeline.map((item, idx) => (
              <View key={item.key} className="flex-row gap-3">
                <View className="items-center">
                  <View
                    className={cn(
                      'mt-1 h-3 w-3 rounded-full',
                      item.tone === 'leaf'
                        ? 'bg-leaf-600'
                        : item.tone === 'blue'
                          ? 'bg-sky-600'
                          : item.tone === 'rose'
                            ? 'bg-rose-600'
                            : 'bg-amber-500',
                    )}
                  />
                  {idx < timeline.length - 1 && <View className="my-1 w-0.5 flex-1 bg-line" />}
                </View>
                <View className={cn('min-w-0 flex-1', idx < timeline.length - 1 && 'pb-3')}>
                  <AppText weight="bold" className="text-sm text-ink">
                    {item.title}
                  </AppText>
                  <AppText className="text-[11px] text-ink-subtle">{fmtDateTime(item.at)}</AppText>
                  {!!item.desc && <AppText className="mt-0.5 text-xs text-ink-muted">{item.desc}</AppText>}
                </View>
              </View>
            ))
          )}
        </View>
      </BottomSheet>

      <Modal visible={podOpen && Boolean(p.podImageUrl)} transparent animationType="fade" onRequestClose={() => setPodOpen(false)}>
        <View className="flex-1 items-center justify-center bg-black/75 p-6">
          <Pressable className="absolute inset-0" onPress={() => setPodOpen(false)} />
          <View className="w-full max-w-sm gap-3 rounded-panel bg-white p-4">
            <AppText weight="extrabold" className="text-base">
              Ảnh bàn giao đơn {p.code}
            </AppText>
            {!!p.podImageUrl && (
              <View className="h-72 w-full overflow-hidden rounded-xl border border-line bg-paper">
                <Image source={{ uri: p.podImageUrl }} style={{ width: '100%', height: '100%' }} contentFit="contain" />
              </View>
            )}
            <Button title="Đóng" variant="outline" onPress={() => setPodOpen(false)} />
          </View>
        </View>
      </Modal>
    </View>
  )
}
