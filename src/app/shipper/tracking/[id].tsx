import { router, useLocalSearchParams } from 'expo-router'
import { View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AppText, CapNongLoading, ErrorState } from '@/components/ui'
import { BackButton } from '@/features/auth/components'
import { useOrder } from '@/features/order'
import { ShipperDeliveryActions } from '@/features/shipper'
import { ShipperTrackingView } from '@/features/tracking'

/** Bản đồ của tài xế cho đơn đang giao (role SHIPPER), tích hợp đầy đủ thao tác lấy/giao hàng ngay trên Map. */
export default function ShipperTrackingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const orderId = Number(id)
  const orderQuery = useOrder(orderId)
  const order = orderQuery.data
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/shipper/delivering'))

  if (!Number.isFinite(orderId) || orderId <= 0) {
    return (
      <SafeAreaView className="flex-1 bg-paper" edges={['top']}>
        <View className="flex-row items-center gap-2 border-b border-line bg-white px-4 py-3">
          <BackButton onPress={goBack} />
          <AppText weight="extrabold" className="text-base">
            Bản đồ giao hàng
          </AppText>
        </View>
        <View className="flex-1 justify-center p-5">
          <ErrorState description="Mã đơn hàng không hợp lệ." onRetry={goBack} />
        </View>
      </SafeAreaView>
    )
  }

  if (orderQuery.isPending && !order) {
    return <CapNongLoading message="Đang tải bản đồ giao hàng..." />
  }

  if (orderQuery.isError || !order) {
    return (
      <SafeAreaView className="flex-1 bg-paper" edges={['top']}>
        <View className="flex-row items-center gap-2 border-b border-line bg-white px-4 py-3">
          <BackButton onPress={goBack} />
          <AppText weight="extrabold" className="text-base">
            Bản đồ đơn #{orderId}
          </AppText>
        </View>
        <View className="flex-1 justify-center p-5">
          <ErrorState description="Không tải được thông tin đơn hàng." onRetry={() => void orderQuery.refetch()} />
        </View>
      </SafeAreaView>
    )
  }

  return (
    <ShipperTrackingView
      orderId={orderId}
      role="SHIPPER"
      overrideOrderStatus={order.status}
      initial={{
        shop: { lat: order.shopLatitude, lng: order.shopLongitude },
        dest: { lat: order.shippingLatitude, lng: order.shippingLongitude },
      }}
      fallback={{
        shopName: order.shopName,
        shopAddress: order.shopAddress,
        recipientName: order.recipientName,
        destinationAddress: order.shippingAddress,
      }}
      actions={
        <ShipperDeliveryActions
          order={order}
          inMap
          showQuickContact={false}
          onSuccess={(action) => {
            void orderQuery.refetch()
            if (
              action === 'deliver' ||
              action === 'return_shop' ||
              (action === 'fail' && order.status === 'SHIPPING')
            ) {
              router.replace('/shipper/delivering' as any)
            }
          }}
        />
      }
      onBack={goBack}
    />
  )
}
