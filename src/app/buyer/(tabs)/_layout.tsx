import { Flame, Gift, House, Leaf, UserRound, UtensilsCrossed } from 'lucide-react-native'
import { Tabs } from 'expo-router/js-tabs'
import { Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { colors } from '@/theme/colors'
import { fontFamily } from '@/theme/fonts'

/** Thanh tab dưới của Khách Mua, thay cho Header/menu của bản web. */
export default function BuyerTabsLayout() {
  const insets = useSafeAreaInsets()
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
                fontSize: 10,
                lineHeight: 12,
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
        // Cao hơn mặc định một chút để chữ Be Vietnam Pro và gạch dưới không bị cắt.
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
        options={{ title: 'Trang chủ', tabBarIcon: ({ color }) => <House color={color} size={20} /> }}
      />
      <Tabs.Screen
        name="campaigns"
        options={{ title: 'Chiến dịch', tabBarIcon: ({ color }) => <Flame color={color} size={20} /> }}
      />
      <Tabs.Screen
        name="fresh"
        options={{ title: 'Nông sản', tabBarIcon: ({ color }) => <Leaf color={color} size={20} /> }}
      />
      <Tabs.Screen
        name="combos"
        options={{ title: 'Combo', tabBarIcon: ({ color }) => <Gift color={color} size={20} /> }}
      />
      <Tabs.Screen
        name="meal-plan"
        options={{ title: 'Thực đơn', tabBarIcon: ({ color }) => <UtensilsCrossed color={color} size={20} /> }}
      />
      <Tabs.Screen
        name="account"
        options={{ title: 'Tài Khoản', tabBarIcon: ({ color }) => <UserRound color={color} size={20} /> }}
      />
    </Tabs>
  )
}
