import { ChevronRight, Map as MapIcon, Navigation, Phone } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { Linking, Pressable, View } from 'react-native'
import { AppText } from '@/components/ui'
import { money } from '@/features/product'
import { netShipperFee } from '@/features/shipper/utils/shipperEarnings'
import type { ReturnRequestResponse } from '@/services/return.types'
import { colors } from '@/theme/colors'
import { cn } from '@/utils/helpers'

export function ShipperReturnCard({
  returnItem,
  onOpen,
  onTrack,
  footer,
}: {
  returnItem: ReturnRequestResponse
  onOpen?: () => void
  onTrack?: () => void
  footer?: ReactNode
}) {
  const isPickedUp = returnItem.status === 'RETURN_PICKED_UP'
  const targetPhone = isPickedUp ? returnItem.shopPhone : returnItem.buyerPhone
  const targetAddress = isPickedUp ? returnItem.shopAddress : returnItem.buyerAddress

  const openDirections = () => {
    if (!targetAddress) return
    const url = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(targetAddress)}&travelmode=two-wheeler`
    void Linking.openURL(url)
  }

  const callTarget = () => {
    if (targetPhone) void Linking.openURL(`tel:${targetPhone}`)
  }

  return (
    <View className="overflow-hidden rounded-panel border border-leaf-500 bg-white">
      {/* Header */}
      <Pressable
        onPress={onOpen}
        disabled={!onOpen}
        className="flex-row items-start justify-between gap-3 px-4 pt-4 active:opacity-80"
      >
        <View className="gap-1">
          <View className="flex-row items-center gap-1.5">
            <View className="rounded-md bg-amber-100 px-2 py-0.5">
              <AppText weight="bold" className="text-xs text-amber-800">
                ĐƠN HOÀN TRẢ #{returnItem.id}
              </AppText>
            </View>
            {onOpen && <ChevronRight size={15} color={colors.inkMuted} />}
          </View>
          <AppText className="text-xs text-ink-muted">
            Đơn gốc #{returnItem.orderId}
          </AppText>
        </View>
        <View className="items-end">
          <AppText className="text-xs text-ink-muted">Thực nhận (-3%)</AppText>
          <AppText weight="extrabold" className="text-xl text-leaf-700">
            {money(netShipperFee(Number(returnItem.returnShippingFee ?? 0)))}
          </AppText>
        </View>
      </Pressable>

      {/* Thông tin món hàng */}
      <View className="mx-4 mt-3 rounded-card bg-slate-50 p-3">
        <View className="flex-row items-start justify-between gap-2">
          <AppText weight="bold" className="flex-1 text-sm leading-snug text-ink">
            {returnItem.productName}
          </AppText>
          {returnItem.quantity && (
            <AppText weight="semibold" className="shrink-0 text-xs text-ink-muted">
              x{returnItem.quantity}
            </AppText>
          )}
        </View>
        <AppText className="mt-0.5 text-xs text-ink-muted">
          Lý do hoàn: {returnItem.reason || 'Sản phẩm lỗi/hư hỏng'}
        </AppText>
      </View>

      {/* Lộ trình thu hồi */}
      <View className="gap-3 px-4 py-4">
        {/* Điểm lấy hàng từ người mua */}
        <View className="flex-row gap-3">
          <View className={cn('mt-1 h-5 w-5 items-center justify-center rounded-full', !isPickedUp ? 'bg-amber-100' : 'bg-slate-100')}>
            <View className={cn('h-2 w-2 rounded-full', !isPickedUp ? 'bg-amber-600' : 'bg-slate-400')} />
          </View>
          <View className="min-w-0 flex-1 gap-0.5">
            <View className="flex-row items-center justify-between gap-2">
              <AppText weight="bold" className="text-xs uppercase tracking-wide text-ink-muted">
                1. LẤY TỪ NGƯỜI MUA
              </AppText>
              {!isPickedUp && (
                <AppText weight="bold" className="text-xs text-amber-800">
                  Đang cần lấy
                </AppText>
              )}
            </View>
            <AppText weight="bold" className="text-base leading-snug">
              {returnItem.buyerName || 'Người mua'}
            </AppText>
            {!!returnItem.buyerAddress && (
              <AppText className="text-sm leading-snug text-ink-muted">
                {returnItem.buyerAddress}
              </AppText>
            )}
          </View>
        </View>

        {/* Điểm trả về nhà vườn */}
        <View className="flex-row gap-3">
          <View className={cn('mt-1 h-5 w-5 items-center justify-center rounded-full', isPickedUp ? 'bg-leaf-100' : 'bg-slate-100')}>
            <View className={cn('h-2 w-2 rounded-full', isPickedUp ? 'bg-leaf-700' : 'bg-slate-400')} />
          </View>
          <View className="min-w-0 flex-1 gap-0.5">
            <View className="flex-row items-center justify-between gap-2">
              <AppText weight="bold" className="text-xs uppercase tracking-wide text-ink-muted">
                2. TRẢ VỀ CHO VƯỜN
              </AppText>
              {isPickedUp && (
                <AppText weight="bold" className="text-xs text-leaf-700">
                  Đang giao về vườn
                </AppText>
              )}
            </View>
            <AppText weight="bold" className="text-base leading-snug">
              {returnItem.shopName || 'Nhà vườn'}
            </AppText>
            {!!returnItem.shopAddress && (
              <AppText className="text-sm leading-snug text-ink-muted">
                {returnItem.shopAddress}
              </AppText>
            )}
          </View>
        </View>
      </View>

      {/* Nút thao tác nhanh: tách 2 hàng gọn 50-50 trên màn 375px */}
      <View className="gap-2 px-4 pb-3">
        <View className="flex-row gap-2">
          {onTrack && (
            <Pressable
              onPress={onTrack}
              accessibilityRole="button"
              className="h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-leaf-200 bg-leaf-50 px-3 active:bg-leaf-100"
            >
              <MapIcon size={15} color={colors.leaf700} />
              <AppText weight="bold" numberOfLines={1} className="text-sm text-leaf-700">
                Bản đồ
              </AppText>
            </Pressable>
          )}
          <Pressable
            onPress={openDirections}
            disabled={!targetAddress}
            accessibilityRole="button"
            className={cn(
              'h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-leaf-200 bg-white px-3 active:bg-leaf-50',
              !targetAddress && 'opacity-40',
            )}
          >
            <Navigation size={15} color={colors.leaf700} />
            <AppText weight="bold" numberOfLines={1} className="text-sm text-leaf-700">
              Chỉ đường
            </AppText>
          </Pressable>
        </View>

        <Pressable
          onPress={callTarget}
          disabled={!targetPhone}
          accessibilityRole="button"
          className={cn(
            'h-11 flex-row items-center justify-center gap-1.5 rounded-xl border border-leaf-200 bg-leaf-50 px-3 active:bg-leaf-100',
            !targetPhone && 'opacity-40',
          )}
        >
          <Phone size={15} color={colors.leaf700} />
          <AppText weight="bold" numberOfLines={1} className="text-sm text-leaf-700">
            {isPickedUp ? 'Gọi nhà vườn' : 'Gọi khách'}
          </AppText>
        </Pressable>
      </View>

      {!!footer && <View className="border-t border-line px-4 py-3">{footer}</View>}
    </View>
  )
}
