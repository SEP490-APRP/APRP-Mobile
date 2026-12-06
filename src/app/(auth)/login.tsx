import { zodResolver } from '@hookform/resolvers/zod'
import { Link, router, useLocalSearchParams } from 'expo-router'
import { Lock, LogIn, Mail, Server } from 'lucide-react-native'
import { useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Pressable, View, type TextInputInstance } from 'react-native'
import { ServerConfigModal } from '@/components/ServerConfigModal'
import { AppText, Banner, Button, Screen } from '@/components/ui'
import { AuthHeader, FormTextField } from '@/features/auth/components'
import {
  isNotVerifiedError,
  loginErrorMessage,
  mobileLoginSchema,
  useLogin,
  type LoginValues,
} from '@/features/auth'
import { useServerConfigStore } from '@/stores'
import { colors } from '@/theme/colors'
import { ENV } from '@/utils/env'

export default function LoginScreen() {
  const params = useLocalSearchParams<{ email?: string }>()
  const passwordRef = useRef<TextInputInstance>(null)
  const [error, setError] = useState('')
  const [serverModalOpen, setServerModalOpen] = useState(false)
  const login = useLogin()
  const customApiUrl = useServerConfigStore((s) => s.customApiUrl)
  const activeApiUrl = customApiUrl || ENV.API_URL

  const { control, handleSubmit } = useForm<LoginValues>({
    resolver: zodResolver(mobileLoginSchema),
    defaultValues: { identifier: params.email ?? '', password: '' },
  })

  const onSubmit = () =>
    void handleSubmit(({ identifier, password }) => {
    setError('')
    login.mutate(
      { email: identifier, password },
      {
        // Thành công: store có user, route guard ở _layout tự chuyển vào khu vực theo vai trò.
        onError: (err) => {
          setError(loginErrorMessage(err))
          if (isNotVerifiedError(err)) {
            setTimeout(
              () => router.push({ pathname: '/verify-otp', params: { email: identifier.trim() } }),
              1200,
            )
          }
        },
      },
    )
  })()

  return (
    <Screen className="justify-center" loading={login.isPending && 'Đang đăng nhập'}>
      <AuthHeader
        title="Đăng nhập CapNong"
        subtitle="Kết nối trực tiếp nhà vườn và người mua, cùng giải cứu nông sản Việt"
        onLogoLongPress={ENV.ALLOW_SERVER_OVERRIDE ? () => setServerModalOpen(true) : undefined}
      />

      <View className="gap-4">
        <Banner tone="error" message={error} />

        {/* /auth/login chỉ nhận email nên ô này ghi rõ Email (bản web ghi "Email hoặc SĐT"). */}
        <FormTextField
          control={control}
          name="identifier"
          label="Email"
          icon={Mail}
          placeholder="ban@email.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
        />
        <FormTextField
          control={control}
          name="password"
          label="Mật khẩu"
          icon={Lock}
          inputRef={passwordRef}
          password
          placeholder="Nhập mật khẩu"
          autoComplete="password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={onSubmit}
        />

        <Button title="Đăng nhập" icon={LogIn} loading={login.isPending} onPress={onSubmit} className="mt-2" />

        <View className="mt-4 flex-row justify-center">
          <AppText className="text-sm text-ink-muted">Chưa có tài khoản? </AppText>
          <Link href="/register" asChild>
            <AppText weight="bold" className="text-sm text-leaf-700" accessibilityRole="link">
              Đăng ký ngay
            </AppText>
          </Link>
        </View>

        {ENV.ALLOW_SERVER_OVERRIDE ? (
          <Pressable
            onPress={() => setServerModalOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Cấu hình máy chủ Backend"
            className="mt-4 flex-row items-center justify-center gap-1.5 self-center rounded-full border border-line bg-paper px-3.5 py-2 active:bg-leaf-50"
          >
            <Server size={14} color={colors.leaf700} />
            <AppText numberOfLines={1} className="max-w-[230px] text-xs text-ink-muted">
              {activeApiUrl.replace(/^https?:\/\//, '')}
            </AppText>
            <AppText weight="bold" className="text-xs text-leaf-700">
              · Đổi server
            </AppText>
          </Pressable>
        ) : null}
      </View>

      {ENV.ALLOW_SERVER_OVERRIDE ? (
        <ServerConfigModal visible={serverModalOpen} onClose={() => setServerModalOpen(false)} />
      ) : null}
    </Screen>
  )
}
