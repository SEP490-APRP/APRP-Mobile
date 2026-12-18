import { ClipboardList, Flame, LayoutDashboard, Package, Store } from 'lucide-react-native'
import { useOpenFarmCalls, useProposalInvites } from '@/features/campaign'
import { useShopOrders, shopOrderStats } from '@/features/shop'
import { Tabs } from 'expo-router/js-tabs'
import { Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { colors } from '@/theme/colors'
import { fontFamily } from '@/theme/fonts'

/** Thanh tab dưới của Nhà Vườn: đưa Chiến dịch lên tab chính cùng 4 mục vận hành, đồng bộ gạch chân active như Buyer. */
export default function ShopTabsLayout() {
  const insets = useSafeAreaInsets()
  // Số đơn chờ xác nhận hiện thành chấm đỏ trên tab Đơn hàng.
  const needsConfirm = shopOrderStats(useShopOrders().data?.content).needsConfirm
  const openCallsCount = useOpenFarmCalls().data?.length ?? 0
  const pendingProposalInvites = (useProposalInvites().data ?? []).filter((p) => p.myInvite?.status === 'PENDING').length
  const campaignBadge = pendingProposalInvites > 0 ? pendingProposalInvites : openCallsCount

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.leaf700,
        tabBarInactiveTintColor: colors.inkSubtle,
        tabBarLabel: ({ focused, color, children }) => (
          <View style={{ alignSelf: 'center' }}>
            <Text
              numberOfLines={1}
              style={{
                fontFamily: fontFamily.semibold,
                fontSize: 11,
                lineHeight: 15,
                color,
                textAlign: 'center',
              }}
            >
              {children}
            </Text>
            <View
              style={{
                marginTop: 3,
                width: '100%',
                height: 2.5,
                borderRadius: 2,
                backgroundColor: focused ? colors.leaf700 : 'transparent',
              }}
            />
          </View>
        ),
        tabBarItemStyle: {
          paddingHorizontal: 2,
          paddingVertical: 4,
        },
        tabBarStyle: {
          borderTopColor: colors.line,
          height: 70 + insets.bottom,
          paddingTop: 4,
          paddingBottom: insets.bottom + 6,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Tổng quan', tabBarIcon: ({ color }) => <LayoutDashboard color={color} size={20} /> }}
      />
      <Tabs.Screen
        name="campaigns"
        options={{
          title: 'Chiến dịch',
          tabBarIcon: ({ color }) => <Flame color={color} size={20} />,
          tabBarBadge: campaignBadge > 0 ? campaignBadge : undefined,
          tabBarBadgeStyle: { backgroundColor: pendingProposalInvites > 0 ? colors.sale : '#ea580c', fontSize: 11, lineHeight: 15 },
        }}
      />
      <Tabs.Screen
        name="orders"
        options={{
          title: 'Đơn hàng',
          tabBarIcon: ({ color }) => <ClipboardList color={color} size={20} />,
          tabBarBadge: needsConfirm > 0 ? needsConfirm : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.sale, fontSize: 11, lineHeight: 15 },
        }}
      />
      <Tabs.Screen
        name="products"
        options={{ title: 'Sản phẩm', tabBarIcon: ({ color }) => <Package color={color} size={20} /> }}
      />
      <Tabs.Screen
        name="account"
        options={{ title: 'Gian hàng', tabBarIcon: ({ color }) => <Store color={color} size={20} /> }}
      />
    </Tabs>
  )
}
