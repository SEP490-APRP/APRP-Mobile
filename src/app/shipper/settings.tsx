import { router } from 'expo-router'
import {
  Bell,
  ChevronRight,
  Info,
  KeyRound,
  Shield,
  Smartphone,
  Trash2,
  Volume2,
} from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { Pressable, ScrollView, Switch, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AppText, ConfirmDialog } from '@/components/ui'
import { BackButton } from '@/features/auth/components'
import { getShipperSettings, saveShipperSettings } from '@/features/shipper/utils/shipperSettings'
import { colors } from '@/theme/colors'

export default function ShipperSettingsScreen() {
  const [vibration, setVibration] = useState(true)
  const [sound, setSound] = useState(true)
  const [newOrderNotif, setNewOrderNotif] = useState(true)
  const [deleteOpen, setDeleteOpen] = useState(false)

  useEffect(() => {
    void getShipperSettings().then((parsed) => {
      setVibration(parsed.vibration)
      setSound(parsed.sound)
      setNewOrderNotif(parsed.newOrderNotif)
    })
  }, [])

  const saveSetting = async (key: 'vibration' | 'sound' | 'newOrderNotif', val: boolean) => {
    await saveShipperSettings({ vibration, sound, newOrderNotif, [key]: val })
  }

  const handleDeleteAccount = () => setDeleteOpen(true)

  return (
    <SafeAreaView className="flex-1 bg-paper" edges={['top', 'bottom']}>
      {/* Header */}
      <View className="flex-row items-center gap-2 border-b border-line bg-white px-4 py-3">
        <BackButton onPress={() => router.back()} />
        <AppText accessibilityRole="header" weight="extrabold" className="flex-1 text-base">
          Cài đặt ứng dụng
        </AppText>
      </View>

      <ScrollView contentContainerClassName="gap-4 p-4 pb-12" showsVerticalScrollIndicator={false}>
        {/* Thông báo & Rung nhận đơn */}
        <View className="overflow-hidden rounded-panel border border-line bg-white">
          <View className="border-b border-line px-4 py-3 bg-slate-50">
            <AppText weight="bold" className="text-xs uppercase tracking-wide text-ink-muted">
              Chuông & Rung nhận đơn
            </AppText>
          </View>

          <View className="flex-row items-center justify-between p-4 border-b border-line">
            <View className="flex-row items-center gap-3 flex-1 pr-3">
              <Smartphone size={20} color={colors.leaf700} />
              <View className="flex-1">
                <AppText weight="bold" className="text-sm">
                  Rung khi có đơn mới
                </AppText>
                <AppText className="text-xs text-ink-muted">
                  Rung thiết bị khi nhận thông báo mời giao hàng
                </AppText>
              </View>
            </View>
            <Switch
              value={vibration}
              onValueChange={(val) => {
                setVibration(val)
                void saveSetting('vibration', val)
              }}
              trackColor={{ false: '#cbd5e1', true: colors.leaf700 }}
            />
          </View>

          <View className="flex-row items-center justify-between p-4 border-b border-line">
            <View className="flex-row items-center gap-3 flex-1 pr-3">
              <Volume2 size={20} color={colors.leaf700} />
              <View className="flex-1">
                <AppText weight="bold" className="text-sm">
                  Âm thanh thông báo
                </AppText>
                <AppText className="text-xs text-ink-muted">
                  Phát chuông cảnh báo khi có đơn mới cần giao
                </AppText>
              </View>
            </View>
            <Switch
              value={sound}
              onValueChange={(val) => {
                setSound(val)
                void saveSetting('sound', val)
              }}
              trackColor={{ false: '#cbd5e1', true: colors.leaf700 }}
            />
          </View>

          <View className="flex-row items-center justify-between p-4">
            <View className="flex-row items-center gap-3 flex-1 pr-3">
              <Bell size={20} color={colors.leaf700} />
              <View className="flex-1">
                <AppText weight="bold" className="text-sm">
                  Thông báo hệ thống
                </AppText>
                <AppText className="text-xs text-ink-muted">
                  Nhận tin nhắn điều phối, hoàn tất đơn và ví tiền
                </AppText>
              </View>
            </View>
            <Switch
              value={newOrderNotif}
              onValueChange={(val) => {
                setNewOrderNotif(val)
                void saveSetting('newOrderNotif', val)
              }}
              trackColor={{ false: '#cbd5e1', true: colors.leaf700 }}
            />
          </View>
        </View>

        {/* Bảo mật & Tài khoản */}
        <View className="overflow-hidden rounded-panel border border-line bg-white">
          <View className="border-b border-line px-4 py-3 bg-slate-50">
            <AppText weight="bold" className="text-xs uppercase tracking-wide text-ink-muted">
              Tài khoản & Bảo mật
            </AppText>
          </View>

          <Pressable
            onPress={() => router.push('/shipper/password' as any)}
            className="flex-row items-center justify-between p-4 border-b border-line active:bg-slate-50"
          >
            <View className="flex-row items-center gap-3">
              <KeyRound size={20} color={colors.leaf700} />
              <AppText weight="bold" className="text-sm">
                Đổi mật khẩu tài khoản
              </AppText>
            </View>
            <ChevronRight size={18} color={colors.inkSubtle} />
          </Pressable>

          <Pressable
            onPress={() => router.push('/shipper/verification' as any)}
            className="flex-row items-center justify-between p-4 active:bg-slate-50"
          >
            <View className="flex-row items-center gap-3">
              <Shield size={20} color={colors.leaf700} />
              <AppText weight="bold" className="text-sm">
                Trạng thái xác minh tài xế
              </AppText>
            </View>
            <ChevronRight size={18} color={colors.inkSubtle} />
          </Pressable>
        </View>

        {/* Thông tin phần mềm */}
        <View className="overflow-hidden rounded-panel border border-line bg-white p-4 gap-2">
          <View className="flex-row items-center gap-2">
            <Info size={18} color={colors.inkMuted} />
            <AppText weight="bold" className="text-sm">
              Thông tin ứng dụng
            </AppText>
          </View>
          <View className="flex-row justify-between pt-1">
            <AppText className="text-xs text-ink-muted">Phiên bản</AppText>
            <AppText weight="semibold" className="text-xs text-ink">
              CapNong Driver v1.0.0
            </AppText>
          </View>
          <View className="flex-row justify-between">
            <AppText className="text-xs text-ink-muted">Nền tảng</AppText>
            <AppText weight="semibold" className="text-xs text-ink">
              React Native / Expo
            </AppText>
          </View>
        </View>

        {/* Xóa tài khoản */}
        <Pressable
          onPress={handleDeleteAccount}
          className="flex-row items-center justify-center gap-2 rounded-panel border border-sale/40 bg-sale-soft p-3.5 active:bg-rose-100"
        >
          <Trash2 size={16} color={colors.sale} />
          <AppText weight="bold" className="text-sm text-sale">
            Yêu cầu đóng / khóa tài khoản tài xế
          </AppText>
        </Pressable>
      </ScrollView>

      <ConfirmDialog
        visible={deleteOpen}
        title="Đóng / khóa tài khoản tài xế"
        message="Để đảm bảo tất toán hết số dư ví, ký quỹ COD và các đơn đang vận hành, vui lòng liên hệ Quản trị viên qua mục Hỗ trợ tài xế để được khóa tài khoản an toàn."
        confirmLabel="Mở Hỗ trợ tài xế"
        destructive
        onConfirm={() => {
          setDeleteOpen(false)
          router.push('/shipper/support' as any)
        }}
        onCancel={() => setDeleteOpen(false)}
      />
    </SafeAreaView>
  )
}
