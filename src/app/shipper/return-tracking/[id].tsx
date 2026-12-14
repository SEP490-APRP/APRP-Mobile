import { router, useLocalSearchParams } from 'expo-router'
import { View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AppText, CapNongLoading, ErrorState } from '@/components/ui'
import { BackButton } from '@/features/auth/components'
import { ShipperReturnActions, useShipperReturnDetail } from '@/features/shipper'
import { ShipperTrackingView } from '@/features/tracking'

/** Bản đồ dẫn đường đơn hoàn trả (Khách ➔ Nhà vườn), đồng bộ thao tác & Fake GPS như đơn giao. */
export default function ShipperReturnTrackingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const returnId = Number(id)
  const detail = useShipperReturnDetail(returnId)
  const r = detail.data
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/shipper/delivering' as any))

  if (!Number.isFinite(returnId) || returnId <= 0) {
    return (
      <SafeAreaView className="flex-1 bg-paper" edges={['top']}>
        <View className="flex-row items-center gap-2 border-b border-line bg-white px-4 py-3">
          <BackButton onPress={goBack} />
          <AppText weight="extrabold" className="text-base">
            Bản đồ hoàn hàng
          </AppText>
        </View>
        <View className="flex-1 justify-center p-5">
          <ErrorState description="Mã đơn hoàn trả không hợp lệ." onRetry={goBack} />
        </View>
      </SafeAreaView>
    )
  }

  if (detail.isPending && !r) {
    return <CapNongLoading message="Đang tải bản đồ hoàn hàng..." />
  }

  if (detail.isError || !r || !r.orderId) {
    return (
      <SafeAreaView className="flex-1 bg-paper" edges={['top']}>
        <View className="flex-row items-center gap-2 border-b border-line bg-white px-4 py-3">
          <BackButton onPress={goBack} />
          <AppText weight="extrabold" className="text-base">
            Bản đồ hoàn hàng #{returnId}
          </AppText>
        </View>
        <View className="flex-1 justify-center p-5">
          <ErrorState description="Không tải được thông tin đơn hoàn trả." onRetry={() => void detail.refetch()} />
        </View>
      </SafeAreaView>
    )
  }

  const mappedStatus =
    r.status === 'RETURN_PICKED_UP'
      ? 'PICKED_UP'
      : r.status === 'RETURN_SHIPPING'
        ? 'SHIPPING'
        : r.status

  return (
    <ShipperTrackingView
      orderId={r.orderId}
      role="SHIPPER"
      mode="RETURN"
      overrideOrderStatus={mappedStatus}
      initial={{
        shop: { lat: r.buyerLatitude, lng: r.buyerLongitude },
        dest: { lat: r.shopLatitude, lng: r.shopLongitude },
      }}
      fallback={{
        shopName: r.buyerName ? `Lấy từ: ${r.buyerName}` : 'Điểm lấy hàng hoàn (Khách)',
        shopAddress: r.buyerAddress,
        recipientName: r.shopName ? `Trả về: ${r.shopName}` : 'Điểm trả hàng (Nhà vườn)',
        destinationAddress: r.shopAddress,
      }}
      actions={
        <ShipperReturnActions
          returnItem={r}
          inMap
          onSuccess={(action) => {
            void detail.refetch()
            if (action === 'deliver' || action === 'fail') {
              router.replace('/shipper/delivering' as any)
            }
          }}
        />
      }
      onBack={goBack}
    />
  )
}

