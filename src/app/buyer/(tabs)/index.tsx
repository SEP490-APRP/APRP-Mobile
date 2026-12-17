import { useQueryClient } from '@tanstack/react-query'
import { router, useFocusEffect } from 'expo-router'
import { Camera, MessageSquare, Search, ShoppingCart } from 'lucide-react-native'
import { useCallback, useState } from 'react'
import { Image, Pressable, RefreshControl, ScrollView, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AppText } from '@/components/ui'
import { blogKeys } from '@/features/blog'
import { useAddProductToCart, useCartCount, useCartQuantities } from '@/features/cart'
import { HomeCampaignBanner } from '@/features/campaign'
import { chatKeys, useChatUnreadCount } from '@/features/chat'
import { HomeCatalogSection, HomeHero, StoriesTeaser } from '@/features/home'
import { notificationKeys, NotificationBellButton } from '@/features/notification'
import { useStorefrontProducts } from '@/features/product'
import { useAuth } from '@/stores'
import { colors } from '@/theme/colors'

const logoIcon = require('../../../../assets/images/logo-icon.png')

const openFresh = (category?: string) =>
  router.navigate({ pathname: '/buyer/fresh', params: category ? { category } : {} })

/** Trang chủ Khách Mua, chuyển từ pages/Home.tsx (bỏ các khối giới thiệu dài dành cho web). */
export default function BuyerHome() {
  const { user } = useAuth()
  const products = useStorefrontProducts()
  const cart = useCartQuantities()
  const cartCount = useCartCount()
  const { addProduct, pendingId } = useAddProductToCart()
  const queryClient = useQueryClient()
  const [refreshing, setRefreshing] = useState(false)
  const { data: chatUnreadCount = 0 } = useChatUnreadCount()

  // Làm mới số đếm chưa đọc mỗi khi quay về Trang chủ
  useFocusEffect(
    useCallback(() => {
      queryClient.invalidateQueries({ queryKey: chatKeys.unreadCount() })
      queryClient.invalidateQueries({ queryKey: notificationKeys.unreadCount() })
    }, [queryClient]),
  )

  const refresh = async () => {
    setRefreshing(true)
    await Promise.all([products.refetch(), queryClient.invalidateQueries({ queryKey: blogKeys.lists() }), queryClient.invalidateQueries({ queryKey: ['campaigns'] })])
    setRefreshing(false)
  }

  return (
    <SafeAreaView className="flex-1 bg-paper" edges={['top']}>
      {/* Đầu trang: luôn hiển thị lời chào, thông báo, tin nhắn và ô tìm kiếm */}
      <View className="gap-3 border-b border-line bg-paper px-5 pb-3 pt-2">
        <View className="flex-row items-center gap-3">
          <Image source={logoIcon} style={{ width: 36, height: 36 }} resizeMode="contain" />
          <View className="flex-1">
            <AppText className="text-xs text-ink-muted">Xin chào,</AppText>
            <AppText weight="extrabold" numberOfLines={1} className="text-lg">
              {user?.name ?? 'bạn'}
            </AppText>
          </View>

          {/* Icon Giỏ hàng, Thông báo & Chat */}
          <View className="flex-row items-center gap-2">
            <Pressable
              onPress={() => router.push('/buyer/cart')}
              accessibilityRole="button"
              accessibilityLabel="Giỏ hàng"
              className="relative h-10 w-10 items-center justify-center rounded-xl border border-line bg-white active:bg-leaf-50"
            >
              <ShoppingCart size={18} color={colors.ink} />
              {cartCount > 0 && (
                <View className="absolute -right-1 -top-1 h-4 min-w-[16px] items-center justify-center rounded-full bg-sale px-1">
                  <AppText weight="extrabold" className="text-[9px] text-white">
                    {cartCount > 99 ? '99+' : cartCount}
                  </AppText>
                </View>
              )}
            </Pressable>

            <NotificationBellButton role="buyer" variant="default" size={18} />

            <Pressable
              onPress={() => router.push('/buyer/chat' as any)}
              accessibilityRole="button"
              accessibilityLabel="Hộp thư tin nhắn"
              className="relative h-10 w-10 items-center justify-center rounded-xl border border-line bg-white active:bg-leaf-50"
            >
              <MessageSquare size={18} color={colors.ink} />
              {chatUnreadCount > 0 && (
                <View className="absolute -right-1 -top-1 h-4 min-w-[16px] items-center justify-center rounded-full bg-sale px-1">
                  <AppText weight="extrabold" className="text-[9px] text-white">
                    {chatUnreadCount > 99 ? '99+' : chatUnreadCount}
                  </AppText>
                </View>
              )}
            </Pressable>
          </View>
        </View>
        <View className="flex-row items-center gap-2">
          <Pressable
            onPress={() => openFresh()}
            accessibilityRole="search"
            accessibilityLabel="Tìm nông sản"
            className="h-11 flex-1 flex-row items-center gap-2 rounded-xl border border-line bg-white px-3"
          >
            <Search size={16} color={colors.inkSubtle} />
            <AppText className="text-sm text-ink-subtle">Tìm theo tên, nhà vườn…</AppText>
          </Pressable>
          <Pressable
            onPress={() => router.navigate({ pathname: '/buyer/fresh', params: { openCamera: 'true' } })}
            accessibilityRole="button"
            accessibilityLabel="Tìm bằng hình ảnh AI"
            className="h-11 w-11 items-center justify-center rounded-xl border border-leaf-700 bg-white active:bg-leaf-50"
          >
            <Camera size={18} color={colors.leaf700} />
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerClassName="pb-10"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={colors.leaf700}
            colors={[colors.leaf700]}
          />
        }
      >
        <HomeHero onShop={() => openFresh()} />
        <View className="mt-5 gap-7 px-5">
          <HomeCampaignBanner />
          <HomeCatalogSection
            products={products.data ?? []}
            status={products.isPending ? 'loading' : products.isError ? 'error' : 'success'}
            onRetry={() => void products.refetch()}
            onAdd={addProduct}
            onAddCombo={(c) =>
              addProduct(c.id, {
                itemType: c.kind,
                successMessage: c.kind === 'MYSTERY_BOX' ? 'Đã thêm túi mù vào giỏ!' : 'Đã thêm combo vào giỏ!',
              })
            }
            cart={cart}
            addingId={pendingId != null ? String(pendingId) : undefined}
            pendingComboId={pendingId}
            onSeeAll={openFresh}
            onSeeAllCombos={() => router.navigate('/buyer/combos')}
          />
          <StoriesTeaser />
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}
