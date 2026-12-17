import AsyncStorage from '@react-native-async-storage/async-storage'
import { axiosInstance } from './api/axiosInstance'
import { unwrap } from './api/apiUtils'
import type { SpringPage } from './wallet.types'
import type {
  ReferralCommissionResponse,
  ReferralLinkCreateRequest,
  ReferralLinkResponse,
  ReferralResolveResponse,
  ReferralStatsResponse,
  ReferralTargetType,
} from './referral.types'

export type * from './referral.types'

const PENDING_REFERRAL_KEY = 'capnong_mobile_pending_referral'
const PENDING_REFERRAL_TARGET_KEY = 'capnong_mobile_pending_referral_target'
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000

export interface PendingReferralTarget {
  targetType: ReferralTargetType
  targetId: number
  timestamp: number
}

function shouldDropPendingOnError(err: unknown): boolean {
  const status = (err as { response?: { status?: number }; status?: number })?.response?.status
    ?? (err as { status?: number })?.status
  const code = (err as { response?: { data?: { code?: number } }; data?: { code?: number } })?.response?.data?.code
    ?? (err as { data?: { code?: number } })?.data?.code
  if (status && status >= 400 && status < 500 && status !== 401 && status !== 429) {
    return true
  }
  if (code && code >= 20001 && code <= 20006) {
    return true
  }
  return false
}

export const referralService = {
  /** Tạo mới hoặc lấy link tiếp thị cho sản phẩm hoặc shop */
  async getOrCreateLink(data: ReferralLinkCreateRequest): Promise<ReferralLinkResponse> {
    const res = await axiosInstance.post('/referrals/links', data)
    return unwrap<ReferralLinkResponse>(res)
  },

  /** Danh sách link đã tạo của Buyer (0-based) */
  async getMyLinks(params?: { page?: number; size?: number }): Promise<SpringPage<ReferralLinkResponse>> {
    const res = await axiosInstance.get('/referrals/links/my', { params })
    return unwrap<SpringPage<ReferralLinkResponse>>(res)
  },

  /** Phân giải thông tin link referral công khai */
  async resolveLink(code: string): Promise<ReferralResolveResponse> {
    const res = await axiosInstance.get(`/referrals/resolve/${encodeURIComponent(code)}`)
    return unwrap<ReferralResolveResponse>(res)
  },

  /** Ghi nhận click từ client (public) */
  async trackClick(code: string): Promise<void> {
    await axiosInstance.post('/referrals/clicks', { referralCode: code })
  },

  /** Gắn mã pending của khách vào tài khoản sau login */
  async claimReferral(code: string): Promise<void> {
    await axiosInstance.post('/referrals/claim', { referralCode: code })
  },

  /** Thống kê hoa hồng của tôi */
  async getDashboard(): Promise<ReferralStatsResponse> {
    const res = await axiosInstance.get('/referrals/dashboard')
    return unwrap<ReferralStatsResponse>(res)
  },

  /** Lịch sử hoa hồng chi tiết (0-based) */
  async getMyCommissions(params?: { page?: number; size?: number }): Promise<SpringPage<ReferralCommissionResponse>> {
    const res = await axiosInstance.get('/referrals/commissions', { params })
    return unwrap<SpringPage<ReferralCommissionResponse>>(res)
  },
}

/** Lưu mã referral đang chờ claim vào AsyncStorage */
export async function savePendingReferral(code: string): Promise<void> {
  try {
    await AsyncStorage.setItem(
      PENDING_REFERRAL_KEY,
      JSON.stringify({
        code,
        timestamp: Date.now(),
      }),
    )
  } catch {
    // ignore
  }
}

/** Xóa mã referral đang chờ claim */
export async function clearPendingReferral(): Promise<void> {
  try {
    await AsyncStorage.removeItem(PENDING_REFERRAL_KEY)
  } catch {
    // ignore
  }
}

/** Lưu đích đến sau khi khách đăng nhập từ deep link /ref/[code] */
export async function savePendingReferralTarget(
  targetType: ReferralTargetType,
  targetId: number,
): Promise<void> {
  try {
    await AsyncStorage.setItem(
      PENDING_REFERRAL_TARGET_KEY,
      JSON.stringify({ targetType, targetId, timestamp: Date.now() } satisfies PendingReferralTarget),
    )
  } catch {
    // ignore
  }
}

/** Đọc và xóa đích đến đang chờ sau khi Buyer đăng nhập */
export async function consumePendingReferralTarget(): Promise<PendingReferralTarget | null> {
  try {
    const raw = await AsyncStorage.getItem(PENDING_REFERRAL_TARGET_KEY)
    await AsyncStorage.removeItem(PENDING_REFERRAL_TARGET_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as PendingReferralTarget
    if (!parsed?.targetId || !parsed?.targetType) return null
    if (Date.now() - (parsed.timestamp || 0) > SEVEN_DAYS_MS) return null
    return parsed
  } catch {
    await AsyncStorage.removeItem(PENDING_REFERRAL_TARGET_KEY).catch(() => {})
    return null
  }
}

/** Tự động claim mã referral đang chờ nếu có (chỉ xóa khi thành công hoặc lỗi 4xx nghiệp vụ) */
export async function claimPendingReferral(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(PENDING_REFERRAL_KEY)
    if (!raw) return
    const data = JSON.parse(raw) as { code: string; timestamp: number }
    if (data?.code && Date.now() - (data.timestamp || 0) < SEVEN_DAYS_MS) {
      try {
        await referralService.claimReferral(data.code)
        await clearPendingReferral()
      } catch (err) {
        if (shouldDropPendingOnError(err)) {
          await clearPendingReferral()
        }
      }
    } else {
      await clearPendingReferral()
    }
  } catch {
    await clearPendingReferral()
  }
}

