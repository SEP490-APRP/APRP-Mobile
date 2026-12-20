import { Platform } from 'react-native'

/**
 * Nơi DUY NHẤT đọc biến môi trường và quản lý URL máy chủ (tĩnh + ghi đè runtime khi test).
 * Expo chỉ nhúng biến có tiền tố EXPO_PUBLIC_ vào bundle (xem .env.example).
 */

// Android emulator gọi máy host qua 10.0.2.2; iOS simulator / Web dùng được localhost.
const LOCAL_API_URL =
  Platform.OS === 'android' ? 'http://10.0.2.2:8080/api' : 'http://localhost:8080/api'

const DEFAULT_API_URL = (process.env.EXPO_PUBLIC_API_URL || LOCAL_API_URL).replace(/\/+$/, '')
const DEFAULT_WEB_URL = (process.env.EXPO_PUBLIC_WEB_URL || 'https://capnong.com').replace(/\/+$/, '')

/**
 * Cho phép đổi URL BE/FE ngay trong app (bản test/APK preview).
 * Bản production đặt EXPO_PUBLIC_ALLOW_SERVER_OVERRIDE=false trong eas.json để khóa hoàn toàn.
 */
const ALLOW_SERVER_OVERRIDE =
  process.env.EXPO_PUBLIC_ALLOW_SERVER_OVERRIDE === 'true'
    ? true
    : process.env.EXPO_PUBLIC_ALLOW_SERVER_OVERRIDE === 'false'
      ? false
      : typeof __DEV__ !== 'undefined'
        ? __DEV__
        : false

let runtimeApiUrl: string | null = null
let runtimeWebUrl: string | null = null

export function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '')
}

/**
 * Chuẩn hóa URL API Backend:
 * - Bắt buộc bắt đầu bằng http:// hoặc https://
 * - Bỏ dấu / ở cuối
 * - Tự nối thêm /api nếu người dùng chỉ nhập gốc host (vd: http://192.168.1.10:8080 -> .../api)
 */
export function normalizeApiUrl(raw: string): string {
  const cleaned = normalizeBaseUrl(raw)
  if (!/^https?:\/\/[^/\s]+/i.test(cleaned)) {
    throw new Error('URL phải bắt đầu bằng http:// hoặc https://')
  }
  if (/\/api(\/v\d+)?$/i.test(cleaned)) {
    return cleaned
  }
  return `${cleaned}/api`
}

export function normalizeWebUrl(raw: string): string {
  const cleaned = normalizeBaseUrl(raw)
  if (!/^https?:\/\/[^/\s]+/i.test(cleaned)) {
    throw new Error('URL Web phải bắt đầu bằng http:// hoặc https://')
  }
  return cleaned
}

export function setRuntimeServerOverride(next: {
  apiUrl?: string | null
  webUrl?: string | null
}): void {
  if (!ALLOW_SERVER_OVERRIDE) {
    runtimeApiUrl = null
    runtimeWebUrl = null
    return
  }

  if (next.apiUrl !== undefined) {
    const trimmed = next.apiUrl?.trim() ?? ''
    runtimeApiUrl = trimmed ? normalizeApiUrl(trimmed) : null
  }
  if (next.webUrl !== undefined) {
    const trimmed = next.webUrl?.trim() ?? ''
    runtimeWebUrl = trimmed ? normalizeWebUrl(trimmed) : null
  }
}

export function getApiUrl(): string {
  return (ALLOW_SERVER_OVERRIDE && runtimeApiUrl) || DEFAULT_API_URL
}

export function getApiOrigin(): string {
  const apiUrl = getApiUrl()
  return apiUrl.match(/^https?:\/\/[^/]+/)?.[0] ?? apiUrl
}

export function getWebUrl(): string {
  return (ALLOW_SERVER_OVERRIDE && runtimeWebUrl) || DEFAULT_WEB_URL
}

export function isServerOverridden(): boolean {
  return ALLOW_SERVER_OVERRIDE && Boolean(runtimeApiUrl || runtimeWebUrl)
}

export const ENV = {
  get API_URL(): string {
    return getApiUrl()
  },
  /** Gốc server (không có /api), dùng cho file tĩnh như ảnh KYC. */
  get API_ORIGIN(): string {
    return getApiOrigin()
  },
  /** Địa chỉ bản web, dùng để tạo link chia sẻ/giới thiệu. */
  get WEB_URL(): string {
    return getWebUrl()
  },
  DEFAULT_API_URL,
  DEFAULT_WEB_URL,
  ALLOW_SERVER_OVERRIDE,
  /** Google Maps API Key đồng bộ từ bản Web */
  // trim(): secret CI hay bị dán thừa xuống dòng/khoảng trắng ở cuối.
  GOOGLE_MAPS_API_KEY: (process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY || '').trim(),
} as const
