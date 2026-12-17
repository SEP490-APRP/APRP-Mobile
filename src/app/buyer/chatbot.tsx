import { router } from 'expo-router'
import { Image } from 'expo-image'
import { Trash2 } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import { FlatList, KeyboardAvoidingView, Platform, Pressable, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AppText, ConfirmDialog } from '@/components/ui'
import { BackButton } from '@/features/auth/components'
import {
  ChatbotInput,
  ChatbotMessageItem,
  ChatbotSuggestions,
  ChatbotTyping,
  getMobileRoleUiConfig,
  homeRoute,
  useChatbotRole,
  useChatbotStore,
  type ChatbotMessage,
} from '@/features/chatbot'
import { useAuth, useAuthStore, useUiStore } from '@/stores'
import { authService } from '@/services'
import { colors } from '@/theme/colors'
import { getErrorMessage } from '@/utils/errors'

const logo = require('../../../assets/images/logo-icon.png')

/** Trợ lý CapNong Copilot hiển thị giao diện, gợi ý & phạm vi theo đúng role (Buyer/Shop/Shipper). */
export default function ChatbotScreen() {
  const messages = useChatbotStore((s) => s.messages)
  const isLoading = useChatbotStore((s) => s.isLoading)
  const historyLoaded = useChatbotStore((s) => s.historyLoaded)
  const serverConfig = useChatbotStore((s) => s.serverConfig)
  const loadConfig = useChatbotStore((s) => s.loadConfig)
  const loadHistory = useChatbotStore((s) => s.loadHistory)
  const clearHistory = useChatbotStore((s) => s.clearHistory)
  const setScreenOpen = useChatbotStore((s) => s.setScreenOpen)
  const showToast = useUiStore((s) => s.showToast)
  const { user, setUser } = useAuth()
  const listRef = useRef<FlatList<ChatbotMessage>>(null)
  const isNearBottomRef = useRef(true)
  const hasInitialScrolledRef = useRef(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const [clearing, setClearing] = useState(false)
  const role = useChatbotRole()
  const ui = getMobileRoleUiConfig(role, serverConfig)

  const scrollToBottom = (animated: boolean) => {
    if (!isNearBottomRef.current || messages.length === 0) return
    listRef.current?.scrollToEnd({ animated })
  }

  useEffect(() => {
    setScreenOpen(true)
    void loadConfig()
    if (!historyLoaded) {
      void loadHistory()
    }
    return () => setScreenOpen(false)
  }, [setScreenOpen, loadConfig, loadHistory, historyLoaded])

  useEffect(() => {
    if (!user?.id) return
    let cancelled = false
    authService
      .getMyInfo()
      .then((res) => {
        if (cancelled) return
        const latestUser = useAuthStore.getState().user
        if (!latestUser || latestUser.id !== user.id) return
        const fetchedAvatar = (res.result?.logoUrl || res.result?.avatar || '').trim() || undefined
        const fetchedName = res.result?.fullName || res.result?.shopName || latestUser.name
        if (fetchedAvatar !== latestUser.avatar || fetchedName !== latestUser.name) {
          setUser({ ...latestUser, avatar: fetchedAvatar, name: fetchedName })
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [user?.id, setUser])

  useEffect(() => {
    if (isNearBottomRef.current) {
      listRef.current?.scrollToEnd({ animated: hasInitialScrolledRef.current })
      hasInitialScrolledRef.current = true
    }
  }, [messages.length, isLoading])

  const handleClear = async () => {
    setClearing(true)
    try {
      await clearHistory()
      setConfirmClear(false)
    } catch (err) {
      setConfirmClear(false)
      showToast(getErrorMessage(err, 'Không thể xóa đoạn hội thoại. Vui lòng thử lại.'))
    } finally {
      setClearing(false)
    }
  }

  return (
    <SafeAreaView className="flex-1 bg-paper" edges={['top', 'bottom']}>
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View className="flex-row items-center gap-2 border-b border-line bg-white px-3 py-2">
          <BackButton onPress={() => (router.canGoBack() ? router.back() : router.replace(homeRoute[role]))} />
          <View className="h-9 w-9 items-center justify-center rounded-full border border-leaf-200 bg-white p-0.5">
            <Image source={logo} contentFit="contain" style={{ width: '100%', height: '100%' }} />
          </View>
          <View className="flex-1">
            <View className="flex-row items-center gap-1.5">
              <AppText accessibilityRole="header" weight="extrabold" className="shrink text-base" numberOfLines={1}>
                {ui.assistantTitle}
              </AppText>
              <View className="shrink-0 rounded-full bg-leaf-100 px-2 py-0.5">
                <AppText weight="bold" className="text-caption text-leaf-800">
                  {ui.roleBadge}
                </AppText>
              </View>
            </View>
            <AppText className="text-caption text-ink-muted" numberOfLines={1}>
              {isLoading ? 'Đang trả lời...' : ui.assistantSubtitle}
            </AppText>
          </View>
          <Pressable
            onPress={() => setConfirmClear(true)}
            disabled={isLoading}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Xóa đoạn hội thoại"
            className="h-10 w-10 items-center justify-center rounded-full active:bg-leaf-50 disabled:opacity-40"
          >
            <Trash2 size={20} color={colors.inkMuted} />
          </Pressable>
        </View>

        <FlatList
          ref={listRef}
          data={messages}
          renderItem={({ item, index }) => (
            <ChatbotMessageItem message={item} isLatest={index === messages.length - 1} />
          )}
          keyExtractor={(item) => item.id}
          contentContainerClassName="gap-4 p-3"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={100}
          onScroll={({ nativeEvent }) => {
            const { contentOffset, layoutMeasurement, contentSize } = nativeEvent
            isNearBottomRef.current = contentOffset.y + layoutMeasurement.height >= contentSize.height - 80
          }}
          onContentSizeChange={() => {
            scrollToBottom(hasInitialScrolledRef.current)
            hasInitialScrolledRef.current = true
          }}
          onLayout={() => scrollToBottom(false)}
          ListFooterComponent={isLoading ? <ChatbotTyping /> : undefined}
        />

        <ChatbotSuggestions />
        <ChatbotInput />
      </KeyboardAvoidingView>

      <ConfirmDialog
        visible={confirmClear}
        title="Xóa lịch sử chat?"
        message="Toàn bộ cuộc trò chuyện sẽ bị xóa và không thể khôi phục."
        confirmLabel="Xóa"
        cancelLabel="Hủy"
        destructive
        loading={clearing}
        onConfirm={() => void handleClear()}
        onCancel={() => setConfirmClear(false)}
      />
    </SafeAreaView>
  )
}
