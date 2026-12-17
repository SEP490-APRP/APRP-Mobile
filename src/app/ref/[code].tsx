import { router, useLocalSearchParams } from 'expo-router'
import { AlertCircle, Gift, Home, LogIn, Package, ShoppingBag, Store, UserCheck } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import { Image, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AppText, Button, CapNongLoading } from '@/components/ui'
import {
  clearPendingReferral,
  referralService,
  savePendingReferral,
  savePendingReferralTarget,
  type ReferralResolveResponse,
} from '@/services/referral.service'
import { useAuth } from '@/stores'
import { colors } from '@/theme/colors'
import { money } from '@/utils/helpers'

export default function ReferralDeepLinkScreen() {
  const { code, fromWeb } = useLocalSearchParams<{ code: string; fromWeb?: string }>()
  const { isAuthenticated, user } = useAuth()

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [resolveData, setResolveData] = useState<ReferralResolveResponse | null>(null)
  const processedKeyRef = useRef<string | null>(null)

  useEffect(() => {
    if (!code) {
      setError('Mã giới thiệu không hợp lệ')
      setLoading(false)
      return
    }

    if (processedKeyRef.current === code) return
    processedKeyRef.current = code

    let isMounted = true

    const processLink = async () => {
      try {
        // 1. Phân giải link trước khi lưu pending
        const data = await referralService.resolveLink(code)
        if (!isMounted) return
        setResolveData(data)
        setLoading(false)

        // 2. Chỉ đếm click nếu chưa đếm ở trang Web Fallback (?fromWeb=1)
        if (fromWeb !== '1') {
          void referralService.trackClick(code).catch(() => {})
        }

        // 3. Nếu Buyer đã đăng nhập: claim ngay, xóa pending tránh rò rỉ tài khoản, rồi mở thẳng trang đích
        if (isAuthenticated && user?.role === 'buyer') {
          await referralService.claimReferral(code).catch(() => {})
          await clearPendingReferral()
          if (!isMounted) return
          if (data.targetType === 'PRODUCT') {
            router.replace({ pathname: '/buyer/product/[id]', params: { id: String(data.targetId) } })
          } else if (data.targetType === 'BUILD_COMBO' || data.targetType === 'MYSTERY_BOX') {
            router.replace({
              pathname: '/buyer/combo/[id]',
              params: { id: String(data.targetId), kind: data.targetType },
            })
          } else {
            router.replace({ pathname: '/buyer/shop/[id]', params: { id: String(data.targetId) } })
          }
          return
        }

        // 4. Nếu là khách vãng lai: lưu mã chờ claim khi đăng nhập
        if (!isAuthenticated) {
          await savePendingReferral(code)
        }
      } catch (err: unknown) {
        if (!isMounted) return
        const msg = (err as { message?: string })?.message || 'Liên kết không tồn tại hoặc đã hết hạn'
        setError(msg)
        setLoading(false)
      }
    }

    void processLink()

    return () => {
      isMounted = false
    }
  }, [code, fromWeb, isAuthenticated, user?.role])

  if (loading) {
    return <CapNongLoading message="Đang mở liên kết giới thiệu..." />
  }

  if (error || !resolveData) {
    return (
      <SafeAreaView className="flex-1 bg-paper items-center justify-center p-6">
        <View className="w-full max-w-sm rounded-3xl border border-red-200 bg-red-50 p-6 items-center">
          <View className="h-14 w-14 items-center justify-center rounded-2xl bg-red-100 mb-3">
            <AlertCircle size={28} color={colors.sale} />
          </View>
          <AppText weight="extrabold" className="text-lg text-center text-ink">
            Liên kết không khả dụng
          </AppText>
          <AppText className="mt-1.5 text-xs text-center text-ink-muted">
            {error || 'Không tìm thấy thông tin chia sẻ'}
          </AppText>
          <Button
            title="Về trang chủ"
            className="mt-6 w-full"
            onPress={() => router.replace('/')}
          />
        </View>
      </SafeAreaView>
    )
  }

  const navigateToLoginWithTarget = async () => {
    await savePendingReferralTarget(resolveData.targetType, resolveData.targetId)
    router.replace('/(auth)/login')
  }

  const targetMeta =
    resolveData.targetType === 'PRODUCT'
      ? { header: 'Sản phẩm chia sẻ', tag: 'Nông sản an lành', Icon: ShoppingBag }
      : resolveData.targetType === 'BUILD_COMBO'
        ? { header: 'Combo nông sản chia sẻ', tag: 'Combo nông sản', Icon: Package }
        : resolveData.targetType === 'MYSTERY_BOX'
          ? { header: 'Túi mù may mắn chia sẻ', tag: 'Túi mù may mắn', Icon: Gift }
          : { header: 'Nhà vườn chia sẻ', tag: 'Nhà vườn đối tác', Icon: Store }

  const TargetIcon = targetMeta.Icon
  const isNonBuyerSession = isAuthenticated && user?.role !== 'buyer'

  return (
    <SafeAreaView className="flex-1 bg-paper items-center justify-center p-6">
      <View className="w-full max-w-sm overflow-hidden rounded-3xl border border-line bg-white shadow-lg">
        {/* Header */}
        <View className="bg-leaf-700 p-5 items-center">
          <View className="flex-row items-center gap-1.5 rounded-full bg-white/20 px-3 py-1">
            <UserCheck size={14} color="#ffffff" />
            <AppText weight="bold" className="text-xs text-white">
              Nông sản được giới thiệu
            </AppText>
          </View>
          <AppText weight="extrabold" className="mt-2 text-lg text-white text-center">
            {targetMeta.header}
          </AppText>
          <AppText className="text-xs text-white/90 text-center">
            Từ người bạn: <AppText weight="bold" className="text-white">{resolveData.referrerName}</AppText>
          </AppText>
        </View>

        {/* Target Details */}
        <View className="p-5 gap-4">
          <View className="flex-row gap-3 rounded-2xl border border-line bg-paper p-3">
            {resolveData.imageUrl ? (
              <Image
                source={{ uri: resolveData.imageUrl }}
                className="h-20 w-20 rounded-xl"
                resizeMode="cover"
              />
            ) : (
              <View className="h-20 w-20 items-center justify-center rounded-xl bg-leaf-50">
                <TargetIcon size={28} color={colors.leaf700} />
              </View>
            )}
            <View className="flex-1 justify-center">
              <AppText weight="semibold" className="text-[10px] uppercase text-leaf-700">
                {targetMeta.tag}
              </AppText>
              <AppText weight="bold" numberOfLines={2} className="text-sm text-ink">
                {resolveData.targetName}
              </AppText>
              {(resolveData.shopName || resolveData.price != null) && (
                <AppText numberOfLines={1} className="mt-0.5 text-[11px] text-ink-muted">
                  {resolveData.shopName || ''}
                  {resolveData.shopName && resolveData.price != null ? ' · ' : ''}
                  {resolveData.price != null ? (
                    <AppText weight="bold" className="text-leaf-700">
                      {money(resolveData.price)}
                    </AppText>
                  ) : null}
                </AppText>
              )}
              <AppText className="mt-1 text-xs text-ink-muted">
                Mã: <AppText weight="bold" className="text-leaf-700">{resolveData.referralCode}</AppText>
              </AppText>
            </View>
          </View>

          {isNonBuyerSession ? (
            <View className="gap-3">
              <AppText className="rounded-xl bg-amber-50 p-3 text-center text-xs text-amber-800">
                Bạn đang đăng nhập bằng tài khoản đối tác ({user?.role}). Vui lòng dùng tài khoản Người mua để xem và nhận ưu đãi giới thiệu.
              </AppText>
              <Button
                title="Về trang chủ"
                icon={Home}
                onPress={() => router.replace('/')}
              />
            </View>
          ) : (
            <View className="gap-2.5">
              <Button
                title="Đăng nhập để xem & nhận ưu đãi"
                icon={LogIn}
                onPress={() => void navigateToLoginWithTarget()}
              />
            </View>
          )}

          <AppText className="text-center text-[11px] text-ink-muted">
            Mua hàng qua liên kết giúp bạn nhận nông sản tận vườn và đồng hành cùng người giới thiệu!
          </AppText>
        </View>
      </View>
    </SafeAreaView>
  )
}
