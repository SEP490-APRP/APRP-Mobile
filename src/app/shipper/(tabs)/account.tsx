import { Image } from 'expo-image'
import { router } from 'expo-router'
import {
  Bell,
  Bike,
  ChevronRight,
  Edit3,
  Flame,
  HelpCircle,
  LogOut,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Settings,
  ShieldCheck,
  TrendingUp,
  User,
  Wallet,
  type LucideIcon,
} from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, RefreshControl, ScrollView, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AppText, Button, ConfirmDialog, Skeleton } from '@/components/ui'
import { useLogout } from '@/features/auth'
import { useMyHubTrips, useMyShipperPreOrders } from '@/features/campaign'
import { useMyProfile } from '@/features/profile'
import { useNotificationUnreadCount } from '@/features/notification'
import { money } from '@/features/product'
import { earningsSummary, useShipperHistory, useShipperMyReturns, useShipperStatus } from '@/features/shipper'
import { useMyWallet } from '@/features/wallet'
import { useAuth } from '@/stores'
import { colors } from '@/theme/colors'
import { cn } from '@/utils/helpers'

const MENU = [
  { icon: User, label: 'Thông tin cá nhân', hint: 'Chỉnh sửa họ tên, SĐT, biển số xe', href: '/shipper/profile-edit' },
  { icon: ShieldCheck, label: 'Xác minh tài xế', hint: 'GPLX, đăng ký xe và trạng thái duyệt', href: '/shipper/verification' },
  { icon: Flame, label: 'Đơn chiến dịch', hint: 'Nhận và giao đơn giải cứu tại hub', href: '/shipper/campaign-orders' },
  { icon: Bell, label: 'Thông báo', hint: 'Cập nhật đơn hàng và hệ thống', href: '/shipper/notifications' },
  { icon: MessageCircle, label: 'Tin nhắn', hint: 'Trao đổi với khách hàng', href: '/shipper/messages' },
  { icon: Wallet, label: 'Ví tài xế', hint: 'Số dư, ký quỹ COD, nạp & rút tiền', href: '/shipper/wallet' },
  { icon: TrendingUp, label: 'Thu nhập và lịch sử', hint: 'Phí giao, chuyến đã chạy theo ngày', href: '/shipper/earnings' },
  { icon: HelpCircle, label: 'Trung tâm hỗ trợ', hint: 'Hotline 24/7, xử lý sự cố & FAQ', href: '/shipper/support' },
  { icon: Settings, label: 'Cài đặt ứng dụng', hint: 'Chuông rung nhận đơn, thông báo', href: '/shipper/settings' },
] as const

/** Hồ sơ tài xế, chuyển từ thẻ "Hồ sơ cá nhân" trong pages/shipper/Dashboard.tsx, thêm số chuyến và lối vào thu nhập. */
export default function ShipperAccount() {
  const { user } = useAuth()
  const profile = useMyProfile()
  const status = useShipperStatus()
  const wallet = useMyWallet()
  const history = useShipperHistory()
  const myReturns = useShipperMyReturns()
  const myTrips = useMyHubTrips()
  const myPreOrders = useMyShipperPreOrders()
  const logout = useLogout()
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false)
  const { data: unreadNotif = 0 } = useNotificationUnreadCount()
  const p = profile.data
  const name = p?.fullName || user?.name || 'Tài xế'
  const avatar = p?.logoUrl || p?.avatar || user?.avatar
  const online = status.data?.online
  const total = earningsSummary(history.data ?? [])
  const returnsDelivered = (myReturns.data ?? []).filter((r) => r.status === 'COMPLETED' || r.status === 'RETURN_DELIVERED').length
  const returnsFailed = (myReturns.data ?? []).filter((r) => r.status === 'RETURN_FAILED' || r.status === 'DISPUTED').length
  const tripsDelivered = (myTrips.data ?? []).filter((t) => t.status === 'DELIVERED').length
  const preOrdersDelivered = (myPreOrders.data ?? []).filter((o) => o.status === 'DELIVERED').length
  const preOrdersFailed = (myPreOrders.data ?? []).filter(
    (o) => o.status === 'FAILED' || (o.status === 'CANCELLED' && Boolean(o.returnedToHubAt)),
  ).length
  const combinedDelivered = total.delivered + returnsDelivered + tripsDelivered + preOrdersDelivered
  const combinedFinished = combinedDelivered + total.failed + returnsFailed + preOrdersFailed
  const combinedSuccessRate = combinedFinished > 0 ? Math.round((combinedDelivered / combinedFinished) * 100) : null
  const loadedStats = Boolean(history.data || myReturns.data || myTrips.data || myPreOrders.data)

  const stats = [
    { label: 'Chuyến giao xong', value: loadedStats ? String(combinedDelivered) : '—' },
    { label: 'Tỉ lệ thành công', value: combinedSuccessRate != null ? `${combinedSuccessRate}%` : '—' },
    { label: 'Đánh giá', value: p?.ratingAverage != null ? `${p.ratingAverage.toFixed(1)}★` : '—' },
  ]

  const rows: { icon: LucideIcon; label: string; value?: string }[] = [
    { icon: Mail, label: 'Email', value: p?.email || user?.email },
    { icon: Phone, label: 'Số điện thoại', value: p?.phoneNumber || p?.phone },
    { icon: Bike, label: 'Biển số xe', value: p?.vehicleNumber || p?.licensePlate },
    { icon: MapPin, label: 'Khu vực', value: p?.address },
  ]

  const refresh = () => {
    void profile.refetch()
    void wallet.refetch()
    void history.refetch()
    void myReturns.refetch()
    void myTrips.refetch()
    void myPreOrders.refetch()
    void status.refetch()
  }

  const walletAvail =
    wallet.data != null
      ? Number(wallet.data.availableBalance ?? Number(wallet.data.balance ?? 0) - Number(wallet.data.codReserved ?? 0))
      : null
  const isKycVerified = p?.kycStatus === 'APPROVED' || p?.kycStatus === 'ACTIVE' || p?.status === 'ACTIVE'

  return (
    <SafeAreaView className="flex-1 bg-paper" edges={['top']}>
      <ScrollView
        contentContainerClassName="gap-5 p-4 pb-10"
        refreshControl={
          <RefreshControl
            refreshing={profile.isRefetching || history.isRefetching}
            onRefresh={refresh}
            tintColor={colors.leaf700}
            colors={[colors.leaf700]}
          />
        }
      >
        <Pressable
          onPress={() => router.push('/shipper/profile-edit')}
          className="items-center gap-3 rounded-panel bg-leaf-700 p-6 active:opacity-95"
        >
          <View className="relative">
            <View className="h-20 w-20 items-center justify-center overflow-hidden rounded-3xl border-2 border-white/60 bg-sun-300">
              {avatar ? (
                <Image source={{ uri: avatar }} style={{ width: 80, height: 80 }} contentFit="cover" />
              ) : (
                <AppText weight="extrabold" className="text-3xl text-leaf-800">
                  {name.charAt(0).toUpperCase()}
                </AppText>
              )}
            </View>
            <View className="absolute -bottom-1 -right-1 h-7 w-7 items-center justify-center rounded-full border-2 border-leaf-700 bg-white">
              <Edit3 size={13} color={colors.leaf700} />
            </View>
          </View>
          <View className="items-center gap-1">
            <AppText weight="extrabold" numberOfLines={2} className="text-center text-xl text-white">
              {name}
            </AppText>
            <AppText className="text-sm text-leaf-100">Tài xế CapNong · Nhấn để sửa</AppText>
          </View>
          <View className="flex-row items-center gap-1.5 rounded-full bg-white/15 px-3 py-1">
            <View className={cn('h-2 w-2 rounded-full', online ? 'bg-sun-300' : 'bg-white/50')} />
            <AppText weight="bold" className={cn('text-xs', online ? 'text-sun-300' : 'text-leaf-100')}>
              {online ? 'Đang trực tuyến' : 'Đang ngoại tuyến'}
            </AppText>
          </View>
        </Pressable>

        <View className="flex-row rounded-panel border border-line bg-white py-4">
          {stats.map((s, i) => (
            <View key={s.label} className={cn('flex-1 items-center gap-0.5 px-1', i > 0 && 'border-l border-line')}>
              <AppText weight="extrabold" className="text-xl text-leaf-700">
                {s.value}
              </AppText>
              <AppText className="text-center text-xs text-ink-muted">{s.label}</AppText>
            </View>
          ))}
        </View>

        <View className="rounded-panel border border-line bg-white">
          {MENU.map(({ icon: Icon, label, hint, href }, i) => (
            <Pressable
              key={href}
              onPress={() => router.push(href as any)}
              accessibilityRole="button"
              className={cn(
                'min-h-[64px] flex-row items-center gap-3 px-4 py-3 active:bg-leaf-50',
                i > 0 && 'border-t border-line',
              )}
            >
              <View className="h-10 w-10 items-center justify-center rounded-full bg-leaf-50">
                <Icon size={19} color={colors.leaf700} />
              </View>
              <View className="min-w-0 flex-1">
                <AppText weight="bold" className="text-base">
                  {label}
                </AppText>
                <AppText className="text-xs text-ink-muted">{hint}</AppText>
              </View>
              {label === 'Ví tài xế' && walletAvail != null && (
                <View className="mr-1 rounded-full bg-leaf-50 px-2.5 py-0.5 border border-leaf-200">
                  <AppText weight="bold" className={cn('text-xs', walletAvail < 0 ? 'text-sale' : 'text-leaf-800')}>
                    {money(walletAvail)}
                  </AppText>
                </View>
              )}
              {label === 'Xác minh tài xế' && p != null && (
                <View
                  className={cn(
                    'mr-1 rounded-full px-2.5 py-0.5',
                    isKycVerified ? 'bg-emerald-50 border border-emerald-200' : 'bg-amber-50 border border-amber-200',
                  )}
                >
                  <AppText weight="bold" className={cn('text-xs', isKycVerified ? 'text-emerald-800' : 'text-amber-800')}>
                    {isKycVerified ? 'Đã duyệt' : 'Chờ duyệt'}
                  </AppText>
                </View>
              )}
              {label === 'Thông báo' && unreadNotif > 0 && (
                <View className="mr-1 h-5 min-w-[20px] items-center justify-center rounded-full bg-sale px-1.5">
                  <AppText weight="bold" className="text-xs text-white">
                    {unreadNotif > 99 ? '99+' : unreadNotif}
                  </AppText>
                </View>
              )}
              <ChevronRight size={18} color={colors.inkSubtle} />
            </Pressable>
          ))}
        </View>

        {profile.isPending ? (
          <Skeleton className="h-60 rounded-panel" />
        ) : (
          <View className="overflow-hidden rounded-panel border border-line bg-white">
            <View className="flex-row items-center justify-between border-b border-line px-4 py-3 bg-slate-50">
              <AppText weight="bold" className="text-xs uppercase tracking-wide text-ink-muted">
                Thông tin phương tiện & cá nhân
              </AppText>
              <Pressable
                onPress={() => router.push('/shipper/profile-edit')}
                className="flex-row items-center gap-1"
              >
                <Edit3 size={13} color={colors.leaf700} />
                <AppText weight="bold" className="text-xs text-leaf-700">
                  Chỉnh sửa
                </AppText>
              </Pressable>
            </View>
            {rows.map(({ icon: Icon, label, value }, i) => (
              <View
                key={label}
                className={cn('min-h-[56px] flex-row items-center gap-3 px-4 py-3', i > 0 && 'border-t border-line')}
              >
                <Icon size={18} color={colors.leaf700} />
                <View className="min-w-0 flex-1">
                  <AppText className="text-xs text-ink-muted">{label}</AppText>
                  <AppText weight="semibold" className={cn('text-sm', value ? 'text-ink' : 'text-ink-subtle')}>
                    {value || 'Chưa cập nhật'}
                  </AppText>
                </View>
              </View>
            ))}
          </View>
        )}

        <Button
          title="Đăng xuất"
          variant="outline"
          icon={LogOut}
          loading={logout.isPending}
          onPress={() => setLogoutConfirmOpen(true)}
        />
      </ScrollView>

      <ConfirmDialog
        visible={logoutConfirmOpen}
        title="Đăng xuất tài khoản?"
        message="Bạn sẽ ngừng nhận thông báo đơn mới cho tới khi đăng nhập lại."
        confirmLabel="Đăng xuất"
        destructive
        loading={logout.isPending}
        onConfirm={() => {
          setLogoutConfirmOpen(false)
          logout.mutate()
        }}
        onCancel={() => setLogoutConfirmOpen(false)}
      />
    </SafeAreaView>
  )
}
