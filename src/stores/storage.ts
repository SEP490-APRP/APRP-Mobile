import AsyncStorage from '@react-native-async-storage/async-storage'
import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'
import type { StateStorage } from 'zustand/middleware'

/**
 * Thay cho localStorage của bản web. Cả hai đều bất đồng bộ; lỗi đọc/ghi
 * được nuốt để phiên vẫn chạy trong bộ nhớ (giống storage.ts bản web).
 */

function webGet(key: string): string | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage.getItem(key) : null
  } catch {
    return null
  }
}

function webSet(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined') window.localStorage.setItem(key, value)
  } catch {
    /* bỏ qua */
  }
}

function webRemove(key: string): void {
  try {
    if (typeof window !== 'undefined') window.localStorage.removeItem(key)
  } catch {
    /* bỏ qua */
  }
}

/** Token và thông tin đăng nhập: Keychain/Keystore trên mobile, localStorage trên web. */
export const secureStorage: StateStorage = {
  getItem: async (key) => {
    if (Platform.OS === 'web') return webGet(key)
    try {
      return await SecureStore.getItemAsync(key)
    } catch {
      return null
    }
  },
  setItem: async (key, value) => {
    if (Platform.OS === 'web') {
      webSet(key, value)
      return
    }
    try {
      await SecureStore.setItemAsync(key, value)
    } catch {
      /* bỏ qua */
    }
  },
  removeItem: async (key) => {
    if (Platform.OS === 'web') {
      webRemove(key)
      return
    }
    try {
      await SecureStore.deleteItemAsync(key)
    } catch {
      /* bỏ qua */
    }
  },
}

/** Dữ liệu không nhạy cảm (giỏ hàng, tuỳ chọn giao diện). */
export const asyncStorage: StateStorage = {
  getItem: async (key) => {
    try {
      return await AsyncStorage.getItem(key)
    } catch {
      return null
    }
  },
  setItem: async (key, value) => {
    try {
      await AsyncStorage.setItem(key, value)
    } catch {
      /* bỏ qua */
    }
  },
  removeItem: async (key) => {
    try {
      await AsyncStorage.removeItem(key)
    } catch {
      /* bỏ qua */
    }
  },
}

export async function readJson(storage: StateStorage, key: string): Promise<unknown> {
  const raw = await storage.getItem(key)
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}
