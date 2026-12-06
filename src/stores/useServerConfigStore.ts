import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { queryClient } from '@/lib/queryClient'
import { syncAxiosBaseUrl } from '@/services/api/axiosInstance'
import { chatSocketService } from '@/services/websocket/chatSocket.service'
import {
  ENV,
  normalizeApiUrl,
  normalizeWebUrl,
  setRuntimeServerOverride,
} from '@/utils/env'
import { asyncStorage } from './storage'

type ServerConfigState = {
  /** URL BE người dùng ghi đè khi test APK/dev (null = dùng mặc định từ .env / eas.json). */
  customApiUrl: string | null
  /** URL FE Web người dùng ghi đè khi test (null = dùng mặc định). */
  customWebUrl: string | null
  /** Tăng mỗi lần đổi cấu hình để các hook WebSocket tự ngắt và nối lại server mới. */
  revision: number
  hasHydrated: boolean
  setServerConfig: (next: { apiUrl?: string | null; webUrl?: string | null }) => void
  resetServerConfig: () => void
}

function applyRuntimeOverride(apiUrl: string | null, webUrl: string | null): void {
  try {
    setRuntimeServerOverride({ apiUrl, webUrl })
  } catch {
    setRuntimeServerOverride({ apiUrl: null, webUrl: null })
  }
  syncAxiosBaseUrl()
}

export const useServerConfigStore = create<ServerConfigState>()(
  persist(
    (set) => ({
      customApiUrl: null,
      customWebUrl: null,
      revision: 0,
      hasHydrated: false,
      setServerConfig: ({ apiUrl, webUrl }) => {
        if (!ENV.ALLOW_SERVER_OVERRIDE) return

        const normalizedApi = apiUrl?.trim() ? normalizeApiUrl(apiUrl) : null
        const normalizedWeb = webUrl?.trim() ? normalizeWebUrl(webUrl) : null

        applyRuntimeOverride(normalizedApi, normalizedWeb)
        chatSocketService.disconnect()
        queryClient.clear()

        set((state) => ({
          customApiUrl: normalizedApi,
          customWebUrl: normalizedWeb,
          revision: state.revision + 1,
        }))
      },
      resetServerConfig: () => {
        applyRuntimeOverride(null, null)
        chatSocketService.disconnect()
        queryClient.clear()

        set((state) => ({
          customApiUrl: null,
          customWebUrl: null,
          revision: state.revision + 1,
        }))
      },
    }),
    {
      name: 'capnong-server-config',
      storage: createJSONStorage(() => asyncStorage),
      partialize: ({ customApiUrl, customWebUrl }) => ({ customApiUrl, customWebUrl }),
      onRehydrateStorage: () => (state) => {
        if (state && ENV.ALLOW_SERVER_OVERRIDE) {
          applyRuntimeOverride(state.customApiUrl, state.customWebUrl)
        } else {
          applyRuntimeOverride(null, null)
        }
        useServerConfigStore.setState((prev) => ({
          hasHydrated: true,
          revision: prev.revision + 1,
        }))
      },
    },
  ),
)
