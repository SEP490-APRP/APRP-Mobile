import { Stack } from 'expo-router'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Toast } from '@/components/ui'
import { ChatbotFab, useChatbotSession } from '@/features/chatbot'
import { useMyHubTrips, useMyShipperPreOrders } from '@/features/campaign'
import { orderIdOf } from '@/features/order/utils/orderStatus'
import {
  isExecutingHubTrip,
  useActiveOrders,
  useBroadcastHubTripLocation,
  useBroadcastLocation,
  useBroadcastPreOrderLocation,
  useShipperHeartbeat,
  useShipperMyReturns,
  useShipperOffers,
} from '@/features/shipper'

/** Khu vực Tài xế: các tab chính, bản đồ giao hàng, đổi mật khẩu. */
export default function ShipperLayout() {
  const insets = useSafeAreaInsets()
  // Đang cầm đơn thường hoặc đơn hoàn trả thì gửi vị trí liên tục, dù tài xế đang ở tab nào.
  const current = useActiveOrders().data?.[0]
  const activeReturn = (useShipperMyReturns().data ?? []).find(
    (r) => r.status === 'RETURN_SHIPPING' || r.status === 'RETURN_PICKED_UP',
  )
  const broadcastOrderId = current ? orderIdOf(current) : activeReturn?.orderId
  const broadcastStatus = current
    ? current.status
    : activeReturn?.status === 'RETURN_PICKED_UP'
      ? 'PICKED_UP'
      : activeReturn?.status === 'RETURN_SHIPPING'
        ? 'SHIPPING'
        : undefined
  useBroadcastLocation(broadcastOrderId, broadcastStatus)
  // Đang giữ chuyến xe tải thực thi -> phát GPS chuyến xe tới Admin
  const activeTrip = (useMyHubTrips().data ?? []).find(isExecutingHubTrip)
  useBroadcastHubTripLocation(activeTrip?.tripId, activeTrip?.status)
  // Đang giữ/giao đơn chiến dịch từ Hub -> phát GPS tới Buyer & giữ heartbeat Geofence
  const myPreOrders = useMyShipperPreOrders().data ?? []
  useBroadcastPreOrderLocation(myPreOrders)
  // Đang nhận đơn: báo BE còn hoạt động mỗi 60s, và nghe đơn mới / đơn đã có người nhận qua STOMP
  useShipperHeartbeat()
  useShipperOffers()
  useChatbotSession()
  return (
    <View className="flex-1 bg-paper">
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
      </Stack>
      <ChatbotFab role="shipper" />
      {/* Nằm trên thanh tab (cao khoảng 66) */}
      <Toast bottom={insets.bottom + 78} />
    </View>
  )
}
