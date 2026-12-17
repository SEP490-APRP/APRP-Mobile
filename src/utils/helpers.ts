import { ENV } from './env'

/** Ghép className có điều kiện, bỏ qua giá trị falsy. Không cần thêm thư viện. */
export type ClassValue = string | false | null | undefined

export function cn(...classes: ClassValue[]): string {
  return classes.filter(Boolean).join(' ')
}

/**
 * URL tuyệt đối tới một route của app (dùng để chia sẻ/sao chép link).
 * Link trỏ về bản web: /cua-hang/101 -> https://capnong.com/cua-hang/101
 */
export function absoluteUrl(route: string): string {
  const cleanRoute = route.startsWith('/') ? route : `/${route}`
  return `${ENV.WEB_URL}${cleanRoute}`
}

/** Chuẩn hóa link tiếp thị liên kết theo ENV.WEB_URL (hỗ trợ cả ServerConfigModal override trên APK test) */
export function buildReferralShareUrl(
  referralCode?: string | null,
  backendShareUrl?: string | null,
): string {
  const origin = ENV.WEB_URL
  if (referralCode) {
    return `${origin}/ref/${encodeURIComponent(referralCode)}`
  }
  if (backendShareUrl) {
    const match = backendShareUrl.match(/\/ref\/([^/?#]+)/i)
    if (match?.[1]) {
      return `${origin}/ref/${encodeURIComponent(decodeURIComponent(match[1]))}`
    }
    if (backendShareUrl.startsWith('/')) {
      return `${origin}${backendShareUrl}`
    }
    return backendShareUrl
  }
  return origin
}

export function money(n: number): string {
  return `${Number(n || 0).toLocaleString('vi-VN')}đ`
}
