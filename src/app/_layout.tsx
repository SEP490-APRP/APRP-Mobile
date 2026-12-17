import '../../global.css'

import AsyncStorage from '@react-native-async-storage/async-storage'
import { QueryClientProvider } from '@tanstack/react-query'
import { useFonts } from 'expo-font'
import { Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useState } from 'react'
import * as Notifications from 'expo-notifications'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { CapNongOnboarding } from '@/components/ui/CapNongOnboarding'
import { CapNongSplashIntro } from '@/components/ui/CapNongSplashIntro'
import { queryClient, setupReactQueryForMobile } from '@/lib/queryClient'
import { useAuth, useServerConfigStore } from '@/stores'
import { appFonts } from '@/theme/fonts'
import {
  registerForPushNotificationsAsync,
  handleNotificationDeepLink,
} from '@/services/pushNotification'
import { invalidateQueriesForNotification, useNotificationListener } from '@/services/useNotificationListener'

SplashScreen.preventAutoHideAsync().catch(() => {})

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(appFonts)
  const { hasHydrated, isAuthenticated, user } = useAuth()
  const serverHydrated = useServerConfigStore((s) => s.hasHydrated)
  const fontsReady = fontsLoaded || !!fontError
  const appHydrated = hasHydrated && serverHydrated
  const [introDone, setIntroDone] = useState(false)
  const [onboardingLoaded, setOnboardingLoaded] = useState(false)
  const [onboardingSeen, setOnboardingSeen] = useState(true)

  useEffect(() => {
    AsyncStorage.getItem('capnong.onboarding.seen')
      .then((val) => setOnboardingSeen(val === '1'))
      .catch(() => setOnboardingSeen(false))
      .finally(() => setOnboardingLoaded(true))
  }, [])

  const finishOnboarding = () => {
    setOnboardingSeen(true)
    AsyncStorage.setItem('capnong.onboarding.seen', '1').catch(() => {})
  }

  // Lắng nghe WebSocket thông báo thời gian thực để kích hoạt banner native
  useNotificationListener()

  useEffect(() => setupReactQueryForMobile(), [])

  useEffect(() => {
    if (fontsReady) SplashScreen.hideAsync().catch(() => {})
  }, [fontsReady])

  // Tự động đăng ký Push Token với Backend khi người dùng đã có phiên đăng nhập hợp lệ
  useEffect(() => {
    if (serverHydrated && isAuthenticated) {
      registerForPushNotificationsAsync().catch((err) => {
        console.warn('[RootLayout] Auto push token registration failed:', err)
      })
    }
  }, [serverHydrated, isAuthenticated])

  // Kiểm tra Cold-start: Người dùng bấm vào thông báo khi app đang tắt hoàn toàn hoặc chạy ngầm bị kill
  useEffect(() => {
    if (!appHydrated || !isAuthenticated) return

    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (response) {
          const data = response.notification.request.content.data
          console.log('[RootLayout] Cold-start notification tap detected:', data)
          handleNotificationDeepLink(data, user?.role)
        }
      })
      .catch((err) => {
        console.warn('[RootLayout] Error reading cold-start notification response:', err)
      })
  }, [appHydrated, isAuthenticated, user?.role])

  // Lắng nghe sự kiện thông báo (khi mở app & khi bấm vào banner ngoài màn hình khóa/khay thông báo)
  useEffect(() => {
    const receivedSubscription = Notifications.addNotificationReceivedListener(() => {
      invalidateQueriesForNotification()
    })

    const responseSubscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data
      console.log('[RootLayout] Warm/Foreground notification tap detected:', data)
      handleNotificationDeepLink(data, user?.role)
    })

    return () => {
      receivedSubscription.remove()
      responseSubscription.remove()
    }
  }, [user?.role])

  // Giữ splash tới khi có font; sau đó hiện intro chuyển động logo CapNong trước khi vào Đăng nhập / Trang chủ.
  if (!fontsReady) return null

  const role = isAuthenticated ? user?.role : undefined

  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        <StatusBar style="dark" />
        {appHydrated ? (
          <Stack screenOptions={{ headerShown: false }}>
          {/* Màn hình Deep Link tiếp thị mở cho cả khách vãng lai và người dùng đã đăng nhập */}
          <Stack.Screen name="ref/[code]" />

          {/* Thay cho RequireRole.tsx: mỗi khu vực chỉ mở khi đúng vai trò; sai thì Expo Router đưa về index. */}
          <Stack.Protected guard={!isAuthenticated}>
            <Stack.Screen name="(auth)" />
          </Stack.Protected>
          <Stack.Protected guard={role === 'buyer'}>
            <Stack.Screen name="buyer" />
          </Stack.Protected>
          <Stack.Protected guard={role === 'shop'}>
            <Stack.Screen name="shop" />
          </Stack.Protected>
          <Stack.Protected guard={role === 'shipper'}>
            <Stack.Screen name="shipper" />
          </Stack.Protected>
        </Stack>
        ) : null}
        {appHydrated && onboardingLoaded && !isAuthenticated && !onboardingSeen && (
          <CapNongOnboarding onDone={finishOnboarding} />
        )}
        {!introDone && (
          <CapNongSplashIntro ready={appHydrated && onboardingLoaded} onFinish={() => setIntroDone(true)} />
        )}
      </SafeAreaProvider>
    </QueryClientProvider>
  )
}
