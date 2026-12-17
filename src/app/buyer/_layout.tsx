import { router, Stack } from 'expo-router'
import { useEffect } from 'react'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Toast } from '@/components/ui'
import { useBuyerRealtimeSync } from '@/features/chat'
import { CampaignSpotlightPill } from '@/features/campaign'
import { ChatbotFab, useChatbotSession } from '@/features/chatbot'
import { claimPendingReferral, consumePendingReferralTarget } from '@/services/referral.service'

/** Khu vực Khách Mua: các tab chính, cộng các màn mở chồng lên (chi tiết sản phẩm...). */
export default function BuyerLayout() {
  const insets = useSafeAreaInsets()
  // Duy trì kết nối WebSocket STOMP và đồng bộ real-time toàn cục
  useBuyerRealtimeSync()
  useChatbotSession()

  // Đồng bộ claim mã referral khi rehydrate phiên và đưa khách về đúng món vừa mở từ link giới thiệu
  useEffect(() => {
    void claimPendingReferral().catch(() => {})
    void consumePendingReferralTarget().then((target) => {
      if (!target) return
      if (target.targetType === 'PRODUCT') {
        router.replace({ pathname: '/buyer/product/[id]', params: { id: String(target.targetId) } })
      } else if (target.targetType === 'BUILD_COMBO' || target.targetType === 'MYSTERY_BOX') {
        router.replace({
          pathname: '/buyer/combo/[id]',
          params: { id: String(target.targetId), kind: target.targetType },
        })
      } else {
        router.replace({ pathname: '/buyer/shop/[id]', params: { id: String(target.targetId) } })
      }
    })
  }, [])

  return (
    <View className="flex-1 bg-paper">
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
      </Stack>
      <CampaignSpotlightPill />
      <ChatbotFab role="buyer" />
      {/* Nằm trên thanh tab (cao khoảng 66) */}
      <Toast bottom={insets.bottom + 78} />
    </View>
  )
}
