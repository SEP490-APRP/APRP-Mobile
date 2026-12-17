import { create } from 'zustand'
import { cartKeys } from '@/features/cart/hooks/useCartQueries'
import { queryClient } from '@/lib/queryClient'
import {
  chatbotService,
  type AiItemOption,
  type ChatbotConfigResponse,
  type ChatbotMessageResponse,
} from '@/services/chatbot.service'
import { useAuthStore } from '@/stores/useAuthStore'
import { getErrorMessage } from '@/utils/errors'
import {
  createErrorMessage,
  createUserMessage,
  createWelcomeMessage,
  summarizeBulkAdd,
  toBotMessage,
  toHistoryMessage,
  type ChatbotMessage,
} from '../utils/chatbotMessage'
import type { ChatbotRole } from '../utils/chatbotNavigation'

type ChatbotState = {
  /** Đang ở màn chat; dùng để đếm tin chưa đọc khi người dùng rời màn lúc bot đang trả lời. */
  isScreenOpen: boolean
  isLoading: boolean
  historyLoaded: boolean
  unreadCount: number
  lastFailedMessage: string | null
  lastContextPath?: string
  serverConfig: ChatbotConfigResponse | null
  messages: ChatbotMessage[]
  setScreenOpen: (open: boolean) => void
  setLastContextPath: (path?: string) => void
  sendMessage: (text: string, currentPath?: string) => Promise<void>
  retryLastFailed: (currentPath?: string) => Promise<void>
  selectOption: (item: AiItemOption, quantity?: number) => Promise<void>
  /** Trả về số món thực sự vào giỏ. */
  addMultipleToCart: (items: AiItemOption[]) => Promise<number>
  loadConfig: () => Promise<void>
  loadHistory: () => Promise<void>
  /** Ném lỗi khi API thất bại và giữ nguyên hội thoại để nơi gọi báo cho người dùng. */
  clearHistory: () => Promise<void>
  /** Đưa về hội thoại mới khi đổi tài khoản, không gọi API. */
  reset: () => void
}

/** Tăng mỗi khi hội thoại bị thay thế để bỏ các phản hồi về muộn của hội thoại cũ. */
let conversationVersion = 0

function currentRole(): ChatbotRole {
  const role = useAuthStore.getState()?.user?.role
  return role === 'shop' || role === 'shipper' ? role : 'buyer'
}

const invalidateCartIfChanged = (res: ChatbotMessageResponse) => {
  if (res.type === 'CART_UPDATED' || res.cart) void queryClient.invalidateQueries({ queryKey: cartKeys.all })
}

export const useChatbotStore = create<ChatbotState>((set, get) => {
  const exchange = async (
    content: string,
    request: Parameters<typeof chatbotService.sendMessage>[0],
    fallback: string,
    failedText?: string,
  ) => {
    const version = conversationVersion
    set((s) => ({
      messages: [...s.messages, createUserMessage(content)],
      isLoading: true,
      lastFailedMessage: null,
    }))
    try {
      const res = await chatbotService.sendMessage(request)
      if (version !== conversationVersion) return
      invalidateCartIfChanged(res)
      set((s) => ({
        messages: [...s.messages, toBotMessage(res)],
        isLoading: false,
        unreadCount: s.isScreenOpen ? 0 : s.unreadCount + 1,
      }))
    } catch (err) {
      if (version !== conversationVersion) return
      set((s) => ({
        messages: [...s.messages, createErrorMessage(getErrorMessage(err, fallback))],
        isLoading: false,
        lastFailedMessage: failedText ?? null,
        unreadCount: s.isScreenOpen ? 0 : s.unreadCount + 1,
      }))
    }
  }

  return {
    isScreenOpen: false,
    isLoading: false,
    historyLoaded: false,
    unreadCount: 0,
    lastFailedMessage: null,
    lastContextPath: undefined,
    serverConfig: null,
    messages: [createWelcomeMessage(currentRole())],

    setScreenOpen: (open) => set(open ? { isScreenOpen: true, unreadCount: 0 } : { isScreenOpen: false }),

    setLastContextPath: (path) => set({ lastContextPath: path }),

    reset: () => {
      conversationVersion += 1
      set({
        isLoading: false,
        historyLoaded: false,
        unreadCount: 0,
        lastFailedMessage: null,
        lastContextPath: undefined,
        serverConfig: null,
        messages: [createWelcomeMessage(currentRole(), null)],
      })
    },

    loadConfig: async () => {
      const version = conversationVersion
      try {
        const cfg = await chatbotService.getConfig?.()
        if (version !== conversationVersion || !cfg) return
        set((s) => {
          const onlyWelcome = s.messages.length === 1 && s.messages[0]?.id === 'welcome-msg'
          return {
            serverConfig: cfg,
            messages: onlyWelcome ? [createWelcomeMessage(currentRole(), cfg)] : s.messages,
          }
        })
      } catch {
        // Fallback to local role config
      }
    },

    loadHistory: async () => {
      const version = conversationVersion
      try {
        const history = await chatbotService.getChatHistory()
        if (version !== conversationVersion) return
        set({ historyLoaded: true })
        if (history.length === 0) return
        const s = get()
        const stillInitialWelcome =
          !s.isLoading &&
          s.messages.length <= 1 &&
          (s.messages.length === 0 || s.messages[0]?.id === 'welcome-msg')
        if (!stillInitialWelcome) return
        set({ messages: history.map(toHistoryMessage) })
      } catch {
        // Giữ historyLoaded = false để thử tải lại khi mở màn chat
      }
    },

    sendMessage: async (text, currentPath) => {
      const trimmed = text.trim()
      if (!trimmed || get().isLoading) return
      const resolvedPath = currentPath ?? get().lastContextPath
      const payload = resolvedPath ? { message: trimmed, currentPath: resolvedPath } : { message: trimmed }
      await exchange(trimmed, payload, 'Đã có lỗi xảy ra. Vui lòng thử lại!', trimmed)
    },

    retryLastFailed: async (currentPath) => {
      const failed = get().lastFailedMessage
      if (!failed || get().isLoading) return
      set((s) => {
        const next = [...s.messages]
        if (next.length > 0 && next[next.length - 1]?.status === 'error') {
          next.pop()
        }
        if (next.length > 0 && next[next.length - 1]?.sender === 'user' && next[next.length - 1]?.content === failed) {
          next.pop()
        }
        return {
          lastFailedMessage: null,
          messages: next,
        }
      })
      await get().sendMessage(failed, currentPath)
    },

    selectOption: async (item, quantity = 1) => {
      if (get().isLoading) return
      await exchange(
        `Chọn mua: ${item.name} (${quantity} ${item.unit || 'phần'})`,
        { selectedOptionId: item.itemId, selectedOptionType: item.itemType, selectedQuantity: quantity },
        'Không thể chọn sản phẩm này.',
      )
    },

    addMultipleToCart: async (items) => {
      const validItems = (items || []).filter((i) => !i.isOutOfStock)
      if (validItems.length === 0 || get().isLoading) return 0

      const version = conversationVersion
      set({ isLoading: true })

      const failedNames: string[] = []
      let rejection: ChatbotMessageResponse | undefined
      for (const item of validItems) {
        try {
          const res = await chatbotService.sendMessage({
            selectedOptionId: item.itemId,
            selectedOptionType: item.itemType,
            selectedQuantity: item.orderQuantity || 1,
          })
          if (res.type !== 'CART_UPDATED') {
            failedNames.push(item.name)
            rejection ??= res
          }
        } catch {
          failedNames.push(item.name)
        }
        if (version !== conversationVersion) return 0
      }

      const addedCount = validItems.length - failedNames.length
      if (addedCount > 0) void queryClient.invalidateQueries({ queryKey: cartKeys.all })
      set((s) => ({
        messages: [...s.messages, summarizeBulkAdd(validItems.length, failedNames, rejection)],
        isLoading: false,
        unreadCount: s.isScreenOpen ? 0 : s.unreadCount + 1,
      }))
      return addedCount
    },

    clearHistory: async () => {
      await chatbotService.clearChatHistory()
      conversationVersion += 1
      set((s) => ({
        isLoading: false,
        unreadCount: 0,
        lastFailedMessage: null,
        messages: [createWelcomeMessage(currentRole(), s.serverConfig)],
      }))
    },
  }
})
