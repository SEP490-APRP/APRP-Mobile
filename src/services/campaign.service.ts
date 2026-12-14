import type { AxiosResponse } from 'axios'
import { axiosInstance } from './api/axiosInstance'
import { unwrap as unwrapRaw } from './api/apiUtils'
import type {
  CampaignPage,
  CampaignPhase,
  CampaignResponse,
  DamageClaim,
  FarmRegistrationRequest,
  FarmRegistrationResponse,
  HomeBannerConfig,
  HubTrip, ShipperCapacity,
  PreOrderCreateRequest,
  PreOrderResponse,
  ShippingQuote,
} from './campaign.types'

export type * from './campaign.types'

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * BE trả LocalDate/LocalDateTime dạng mảng [yyyy, M, d, H, m, s]. Interceptor chung chỉ đổi khoá …At/…Date,
 * nên ở đây đổi thêm deliverBy, damageClaimDeadline (giống campaign.service bản web).
 */
export function normalizeCampaignDates<T>(v: T, keyPattern = /(At|Date|By|Deadline|Before)$/): T {
  if (Array.isArray(v)) return v.map((x) => normalizeCampaignDates(x, keyPattern)) as T
  if (!v || typeof v !== 'object') return v
  const out: Record<string, unknown> = {}
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    if (keyPattern.test(k) && Array.isArray(val) && val.length >= 3 && val.every((x) => typeof x === 'number')) {
      const [y, mo, d, h, mi, se = 0] = val as number[]
      out[k] = h == null ? `${y}-${pad(mo)}-${pad(d)}` : `${y}-${pad(mo)}-${pad(d)}T${pad(h)}:${pad(mi ?? 0)}:${pad(se)}`
    } else {
      out[k] = normalizeCampaignDates(val, keyPattern)
    }
  }
  return out as T
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const unwrap = <T,>(res: AxiosResponse<any>): T => normalizeCampaignDates(unwrapRaw<T>(res))

/** Chiến dịch giải cứu: chép từ campaign.service bản web, giữ nguyên endpoint */
export const campaignService = {
  /** Danh sách công khai theo giai đoạn: sắp mở / đang diễn ra / đang giao / đã hoàn thành */
  async getCampaigns(phase: CampaignPhase, page = 0, size = 10): Promise<CampaignPage<CampaignResponse>> {
    return unwrap(await axiosInstance.get('/campaigns', { params: { phase, page, size } }))
  },
  async getActiveCampaigns(page = 0, size = 10): Promise<CampaignPage<CampaignResponse>> {
    return campaignService.getCampaigns('ONGOING', page, size)
  },
  /** Banner đầu trang chủ do Admin chọn */
  async getHomeBanners(): Promise<HomeBannerConfig> {
    return unwrap(await axiosInstance.get('/campaigns/home-banners'))
  },
  async getCampaign(campaignId: number): Promise<CampaignResponse> {
    return unwrap(await axiosInstance.get(`/campaigns/${campaignId}`))
  },

  /** Người mua đặt thùng + nhận link cọc PayOS (checkoutUrl) */
  async createPreOrder(campaignId: number, body: PreOrderCreateRequest): Promise<PreOrderResponse> {
    return unwrap(await axiosInstance.post(`/campaigns/${campaignId}/pre-orders`, body))
  },
  async getMyPreOrders(page = 0, size = 10): Promise<CampaignPage<PreOrderResponse>> {
    return unwrap(await axiosInstance.get('/pre-orders/my', { params: { page, size } }))
  },
  async cancelPreOrder(preOrderId: number): Promise<PreOrderResponse> {
    return unwrap(await axiosInstance.post(`/pre-orders/${preOrderId}/cancel`))
  },
  /** Hỏi BE (BE hỏi PayOS) xem tiền cọc đã về chưa; gọi nhiều lần vẫn an toàn */
  async confirmDepositPayment(preOrderId: number): Promise<PreOrderResponse> {
    return unwrap(await axiosInstance.post(`/pre-orders/${preOrderId}/confirm-payment`))
  },
  /** Báo giá phí giao trước khi đặt */
  async quoteShipping(
    campaignId: number,
    params: { totalKg: number; method: 'DELIVERY' | 'PICKUP'; lat?: number; lng?: number; address?: string },
  ): Promise<ShippingQuote> {
    return unwrap(await axiosInstance.get(`/campaigns/${campaignId}/shipping-quote`, { params }))
  },
  /** Báo hàng hư: số kg tự cân + ảnh/video bằng chứng (không cần hoàn hàng) */
  async reportDamage(
    preOrderId: number,
    body: { claimedKg: number; photoUrls: string[]; videoUrl?: string; reason?: string },
  ): Promise<DamageClaim> {
    return unwrap(await axiosInstance.post(`/pre-orders/${preOrderId}/damage-claims`, body))
  },
  async myDamageClaims(preOrderId: number): Promise<DamageClaim[]> {
    return unwrap(await axiosInstance.get(`/pre-orders/${preOrderId}/damage-claims`))
  },

  /* ───── Nhà vườn (shop) ───── */

  /** Chiến dịch đang kêu gọi nhà vườn góp hàng */
  async getOpenFarmCalls(): Promise<CampaignResponse[]> {
    return unwrap(await axiosInstance.get('/shop/campaigns/calls'))
  },
  /** Đăng ký lô hàng (sản phẩm, số kg, ảnh, cam kết, thời gian bảo quản); giá theo chiến dịch */
  async registerFarm(campaignId: number, body: FarmRegistrationRequest): Promise<FarmRegistrationResponse> {
    return unwrap(await axiosInstance.post(`/shop/campaigns/${campaignId}/register`, body))
  },
  async getMyRegistrations(): Promise<FarmRegistrationResponse[]> {
    return unwrap(await axiosInstance.get('/shop/campaigns/my'))
  },
  async signRegistrationContract(registrationId: number, signature: string): Promise<FarmRegistrationResponse> {
    return unwrap(await axiosInstance.put(`/shop/campaigns/registrations/${registrationId}/sign`, { signature }))
  },
}

/** Tài xế nhận chuyến chở hàng chiến dịch từ điểm tập kết ra hub: /shipper/hub-trips/* */
export const shipperHubTripService = {
  /** Chuyến chưa có tài xế (đang kêu gọi) */
  async open(): Promise<HubTrip[]> {
    return unwrap(await axiosInstance.get('/shipper/hub-trips/open'))
  },
  async mine(): Promise<HubTrip[]> {
    return unwrap(await axiosInstance.get('/shipper/hub-trips/my'))
  },
  async accept(id: number): Promise<HubTrip> {
    return unwrap(await axiosInstance.put(`/shipper/hub-trips/${id}/accept`))
  },
  /** Không nhận chuyến đang chờ (vẫn nhận lại được nếu chưa ai nhận) */
  async decline(id: number): Promise<HubTrip> {
    return unwrap(await axiosInstance.put(`/shipper/hub-trips/${id}/decline`))
  },
  /** Trả chuyến để người khác nhận (chỉ khi chưa lấy hàng) */
  async release(id: number): Promise<HubTrip> {
    return unwrap(await axiosInstance.put(`/shipper/hub-trips/${id}/release`))
  },
  /** Đánh dấu các thùng của một đơn đã nhận lên xe */
  async loadBoxes(id: number, orderId: number, loaded: number[]): Promise<HubTrip> {
    return unwrap(await axiosInstance.put(`/shipper/hub-trips/${id}/boxes`, { orderId, loaded }))
  },
  /** Tài xế xác nhận đã tới điểm tập kết */
  async arriveSite(id: number, latitude?: number, longitude?: number): Promise<HubTrip> {
    return unwrap(await axiosInstance.put(`/shipper/hub-trips/${id}/arrive-site`, { latitude, longitude }))
  },
  /** Báo thiếu hàng tại điểm tập kết (chụp ảnh + ghi chú + toạ độ geofence) để Admin xử lý */
  async reportShortage(
    id: number,
    note: string,
    photoUrl: string,
    latitude?: number,
    longitude?: number,
  ): Promise<HubTrip> {
    return unwrap(await axiosInstance.put(`/shipper/hub-trips/${id}/report-shortage`, { note, photoUrl, latitude, longitude }))
  },
  /** Đã lấy hàng tại điểm tập kết, bắt đầu chở ra hub */
  async start(id: number, photoUrl: string, latitude?: number, longitude?: number): Promise<HubTrip> {
    return unwrap(await axiosInstance.put(`/shipper/hub-trips/${id}/start`, { photoUrl, latitude, longitude }))
  },
  /** Đã giao hàng của một hub trên lộ trình */
  async arriveStop(id: number, hubId: number, photoUrl: string, latitude?: number, longitude?: number): Promise<HubTrip> {
    return unwrap(await axiosInstance.put(`/shipper/hub-trips/${id}/stops/${hubId}/arrive`, { photoUrl, latitude, longitude }))
  },
}

/** Shipper nhận và giao đơn chiến dịch tại hub: /shipper/pre-orders/* */
export const shipperPreOrderService = {
  /** Xe chở được bao nhiêu, đang chở bao nhiêu, ví còn ký quỹ được bao nhiêu */
  async capacity(): Promise<ShipperCapacity> {
    return unwrap(await axiosInstance.get('/shipper/pre-orders/capacity'))
  },
  /** Nhận một lần nhiều đơn cùng hub thành chuyến giao */
  async acceptBatch(preOrderIds: number[]): Promise<PreOrderResponse[]> {
    return unwrap(await axiosInstance.put('/shipper/pre-orders/accept-batch', { preOrderIds }))
  },
  /** Đơn tại hub chưa có ai nhận (xếp theo độ gấp) */
  async ready(): Promise<PreOrderResponse[]> {
    return unwrap(await axiosInstance.get('/shipper/pre-orders/ready'))
  },
  /** Đơn đã giao cho tôi / tôi đang giao */
  async mine(): Promise<PreOrderResponse[]> {
    return unwrap(await axiosInstance.get('/shipper/pre-orders/my'))
  },
  async accept(id: number): Promise<PreOrderResponse> {
    return unwrap(await axiosInstance.put(`/shipper/pre-orders/${id}/accept`))
  },
  /** Đã kiểm đủ thùng tại hub, bắt đầu giao */
  async pickup(id: number, crates: number[], coords?: { latitude: number; longitude: number } | null): Promise<PreOrderResponse> {
    return unwrap(
      await axiosInstance.put(`/shipper/pre-orders/${id}/pickup`, {
        crates,
        ...(coords ? { latitude: coords.latitude, longitude: coords.longitude } : {}),
      }),
    )
  },
  /** Bỏ nhận đơn chưa lấy khỏi hub */
  async release(id: number): Promise<PreOrderResponse> {
    return unwrap(await axiosInstance.put(`/shipper/pre-orders/${id}/release`))
  },
  /** Báo hàng không hợp lệ / hư hỏng ngay lúc nhận tại hub */
  async rejectAtHub(
    id: number,
    reason: string,
    photoUrl?: string,
    coords?: { latitude: number; longitude: number } | null,
  ): Promise<PreOrderResponse> {
    return unwrap(
      await axiosInstance.put(`/shipper/pre-orders/${id}/reject-at-hub`, {
        reason,
        photoUrl,
        ...(coords ? { latitude: coords.latitude, longitude: coords.longitude } : {}),
      }),
    )
  },
  async deliver(id: number, podImageUrl?: string, coords?: { latitude: number; longitude: number } | null): Promise<PreOrderResponse> {
    return unwrap(
      await axiosInstance.put(`/shipper/pre-orders/${id}/deliver`, {
        podImageUrl,
        ...(coords ? { latitude: coords.latitude, longitude: coords.longitude } : {}),
      }),
    )
  },
  async fail(
    id: number,
    reason: string,
    options?: { latitude?: number; longitude?: number; podImageUrl?: string; damagedReturn?: boolean } | null,
  ): Promise<PreOrderResponse> {
    return unwrap(
      await axiosInstance.put(`/shipper/pre-orders/${id}/fail`, {
        reason,
        podImageUrl: options?.podImageUrl,
        damagedReturn: options?.damagedReturn,
        ...(options?.latitude != null && options?.longitude != null
          ? { latitude: options.latitude, longitude: options.longitude }
          : {}),
      }),
    )
  },
  async handoverReturn(
    id: number,
    coords?: { latitude: number; longitude: number } | null,
  ): Promise<PreOrderResponse> {
    return unwrap(
      await axiosInstance.put(`/shipper/pre-orders/${id}/return-handover`, coords ? { latitude: coords.latitude, longitude: coords.longitude } : {}),
    )
  },
}
