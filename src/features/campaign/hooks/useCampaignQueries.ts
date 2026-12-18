import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { walletKeys } from '@/features/wallet'
import {
  campaignProposalService,
  campaignService,
  notificationService,
  shipperHubTripService,
  shipperPreOrderService,
  type CampaignPhase,
  type CampaignProposalRequest,
  type FarmRegistrationRequest,
  type HubTrip,
} from '@/services'
import { withLoaded } from '../utils/crates'

export const campaignKeys = {
  all: ['campaigns'] as const,
  list: (phase: CampaignPhase, page: number, size: number) => [...campaignKeys.all, 'list', phase, page, size] as const,
  detail: (id: number) => [...campaignKeys.all, 'detail', id] as const,
  homeBanners: () => [...campaignKeys.all, 'home-banners'] as const,
  myPreOrders: () => ['pre-orders', 'my'] as const,
  shipQuote: (...args: unknown[]) => ['campaign-ship-quote', ...args] as const,
  shopCalls: () => ['shop-campaigns', 'calls'] as const,
  shopMine: () => ['shop-campaigns', 'mine'] as const,
  shopInviteNotis: () => ['notifications', 'my', 'campaign-invites'] as const,
  proposalsMine: () => ['campaign-proposals', 'mine'] as const,
  proposalInvites: () => ['campaign-proposals', 'invites'] as const,
  nearby: (id: number, radius: number, same: boolean) => ['campaign-proposals', id, 'nearby', radius, same] as const,
  shipperAll: ['shipper-preorders'] as const,
}

/* ───── Khách mua ───── */

/** Danh sách chiến dịch theo giai đoạn (bộ lọc trên màn Chiến dịch) */
export function useCampaignsByPhase(phase: CampaignPhase, page = 0, size = 10) {
  return useQuery({
    queryKey: campaignKeys.list(phase, page, size),
    queryFn: () => campaignService.getCampaigns(phase, page, size),
    staleTime: 60_000,
    retry: 1,
  })
}

/** Banner chiến dịch ở đầu trang chủ (Admin chọn). Lỗi thì trang chủ bỏ qua khối này. */
export function useHomeBanners() {
  return useQuery({
    queryKey: campaignKeys.homeBanners(),
    queryFn: () => campaignService.getHomeBanners(),
    staleTime: 60_000,
    retry: 1,
  })
}

export function useCampaign(campaignId: number | null) {
  return useQuery({
    queryKey: campaignKeys.detail(campaignId ?? 0),
    queryFn: () => campaignService.getCampaign(campaignId as number),
    enabled: !!campaignId,
    staleTime: 30_000,
    retry: 1,
  })
}

export function useMyPreOrders(enabled = true) {
  return useQuery({
    queryKey: campaignKeys.myPreOrders(),
    queryFn: async () => (await campaignService.getMyPreOrders(0, 50)).content ?? [],
    enabled,
  })
}

export function useCancelPreOrder() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => campaignService.cancelPreOrder(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: campaignKeys.myPreOrders() }),
  })
}

/* ───── Nhà vườn ───── */

export function useOpenFarmCalls() {
  return useQuery({ queryKey: campaignKeys.shopCalls(), queryFn: () => campaignService.getOpenFarmCalls(), retry: 1 })
}

export function useMyRegistrations() {
  return useQuery({ queryKey: campaignKeys.shopMine(), queryFn: () => campaignService.getMyRegistrations(), retry: 1 })
}

export function useRegisterFarm(campaignId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: FarmRegistrationRequest) => campaignService.registerFarm(campaignId, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['shop-campaigns'] }),
  })
}

/** Lời mời góp hàng của CapNong gửi qua thông báo của shop */
export function useCampaignInviteNotifications() {
  return useQuery({
    queryKey: campaignKeys.shopInviteNotis(),
    queryFn: async () => (await notificationService.getMyNotifications()).result ?? [],
    retry: 1,
  })
}

export function useMyProposals() {
  return useQuery({ queryKey: campaignKeys.proposalsMine(), queryFn: () => campaignProposalService.getMine(), retry: 1 })
}

export function useProposalInvites() {
  return useQuery({ queryKey: campaignKeys.proposalInvites(), queryFn: () => campaignProposalService.getInvites(), retry: 1 })
}

/** Làm mới cả đề xuất của tôi lẫn lời mời */
export function useRefreshProposals() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['campaign-proposals'] })
}

export function useSaveProposal() {
  const refresh = useRefreshProposals()
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: CampaignProposalRequest }) =>
      id ? campaignProposalService.update(id, body) : campaignProposalService.create(body),
    onSuccess: () => void refresh(),
  })
}

export function useNearbyShops(id: number, radiusKm: number, sameCategory: boolean, enabled: boolean) {
  return useQuery({
    queryKey: campaignKeys.nearby(id, radiusKm, sameCategory),
    queryFn: () => campaignProposalService.nearbyShops(id, radiusKm, sameCategory),
    enabled,
  })
}

/* ───── Tài xế ───── */

/** Đơn đặt trước chiến dịch mà shipper đang giữ (dùng cho guard/layout để tránh poll /ready thừa). */
export function useMyShipperPreOrders() {
  return useQuery({
    queryKey: [...campaignKeys.shipperAll, 'mine'],
    queryFn: shipperPreOrderService.mine,
    refetchInterval: 30_000,
  })
}

export function useShipperPreOrders() {
  const ready = useQuery({
    queryKey: [...campaignKeys.shipperAll, 'ready'],
    queryFn: shipperPreOrderService.ready,
    refetchInterval: 30_000,
  })
  const mine = useMyShipperPreOrders()
  return { ready, mine }
}

/** Sức chở của xe, số kg đang chở và số dư ví còn ký quỹ được */
export function useShipperCapacity() {
  return useQuery({ queryKey: [...campaignKeys.shipperAll, 'capacity'], queryFn: shipperPreOrderService.capacity, refetchInterval: 30_000 })
}

/** Tài xế xe tải: chỉ lấy danh sách chuyến của tôi (dùng cho layout/guard để tránh poll /open thừa). */
export function useMyHubTrips() {
  return useQuery({ queryKey: ['shipper-hub-trips', 'mine'], queryFn: shipperHubTripService.mine, refetchInterval: 30_000 })
}

/** Chuyến chở hàng ra hub: đang kêu gọi (chưa có tài xế) và của tôi */
export function useHubTrips() {
  const open = useQuery({ queryKey: ['shipper-hub-trips', 'open'], queryFn: shipperHubTripService.open, refetchInterval: 30_000 })
  const mine = useMyHubTrips()
  return { open, mine }
}

export function useHubTripAction() {
  const qc = useQueryClient()
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['shipper-hub-trips'] })
    void qc.invalidateQueries({ queryKey: walletKeys.all })
  }
  return useMutation({
    mutationFn: ({ id, kind }: { id: number; kind: 'accept' | 'decline' | 'release' }) => shipperHubTripService[kind](id),
    onSettled: refresh,
  })
}

/** Tài xế xe tải xác nhận đã tới điểm tập kết (kiểm tra geofence 500m) */
export function useArriveSite() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, latitude, longitude }: { id: number; latitude?: number; longitude?: number }) =>
      shipperHubTripService.arriveSite(id, latitude, longitude),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['shipper-hub-trips'] })
      void qc.invalidateQueries({ queryKey: walletKeys.all })
    },
  })
}

/** Tài xế xe tải báo đã giao hàng của một hub */
export function useArriveStop() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, hubId, photoUrl, latitude, longitude }: { id: number; hubId: number; photoUrl: string; latitude?: number; longitude?: number }) =>
      shipperHubTripService.arriveStop(id, hubId, photoUrl, latitude, longitude),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['shipper-hub-trips'] })
      void qc.invalidateQueries({ queryKey: walletKeys.all })
    },
  })
}

/** Tài xế bốc xong hàng, gửi ảnh và chạy ra hub */
export function useStartTrip() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, photoUrl, latitude, longitude }: { id: number; photoUrl: string; latitude?: number; longitude?: number }) =>
      shipperHubTripService.start(id, photoUrl, latitude, longitude),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['shipper-hub-trips'] })
      void qc.invalidateQueries({ queryKey: walletKeys.all })
    },
  })
}

export function useReportTripShortage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, note, photoUrl, latitude, longitude }: { id: number; note: string; photoUrl: string; latitude?: number; longitude?: number }) =>
      shipperHubTripService.reportShortage(id, note, photoUrl, latitude, longitude),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['shipper-hub-trips'] })
      void qc.invalidateQueries({ queryKey: walletKeys.all })
    },
  })
}

/** Tài xế đánh dấu thùng đã bốc lên xe: hiện ngay, lưu lần lượt để chạm nhanh không ghi đè nhau */
export function useLoadBoxes(tripId: number) {
  const qc = useQueryClient()
  const mutationKey = ['hub-boxes', tripId]
  const mineKey = ['shipper-hub-trips', 'mine']
  return useMutation({
    mutationKey,
    scope: { id: `hub-boxes-${tripId}` },
    mutationFn: ({ orderId, loaded }: { orderId: number; loaded: number[] }) => shipperHubTripService.loadBoxes(tripId, orderId, loaded),
    onMutate: async ({ orderId, loaded }) => {
      await qc.cancelQueries({ queryKey: mineKey })
      const prev = qc.getQueryData<HubTrip[]>(mineKey)
      qc.setQueryData<HubTrip[]>(mineKey, (old) => old?.map((t) => (t.tripId === tripId ? withLoaded(t, orderId, loaded) : t)))
      return { prev }
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev && qc.isMutating({ mutationKey }) <= 1) qc.setQueryData(mineKey, ctx.prev)
    },
    onSettled: () => {
      if (qc.isMutating({ mutationKey }) <= 1) void qc.invalidateQueries({ queryKey: ['shipper-hub-trips'] })
    },
  })
}

export function useShipperPreOrderAction() {
  const qc = useQueryClient()
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: campaignKeys.shipperAll })
    void qc.invalidateQueries({ queryKey: walletKeys.all })
  }
  const accept = useMutation({ mutationFn: (id: number) => shipperPreOrderService.accept(id), onSettled: refresh })
  const acceptBatch = useMutation({ mutationFn: (ids: number[]) => shipperPreOrderService.acceptBatch(ids), onSettled: refresh })
  const deliver = useMutation({
    mutationFn: ({ id, pod, latitude, longitude }: { id: number; pod?: string; latitude?: number; longitude?: number }) =>
      shipperPreOrderService.deliver(id, pod, latitude != null && longitude != null ? { latitude, longitude } : undefined),
    onSettled: refresh,
  })
  const fail = useMutation({
    mutationFn: ({
      id,
      reason,
      podImageUrl,
      damagedReturn,
      latitude,
      longitude,
    }: {
      id: number
      reason: string
      podImageUrl?: string
      damagedReturn?: boolean
      latitude?: number
      longitude?: number
    }) =>
      shipperPreOrderService.fail(id, reason, {
        podImageUrl,
        damagedReturn,
        ...(latitude != null && longitude != null ? { latitude, longitude } : {}),
      }),
    onSettled: refresh,
  })
  const pickup = useMutation({
    mutationFn: ({ id, crates, latitude, longitude }: { id: number; crates: number[]; latitude?: number; longitude?: number }) =>
      shipperPreOrderService.pickup(id, crates, latitude != null && longitude != null ? { latitude, longitude } : undefined),
    onSettled: refresh,
  })
  const release = useMutation({ mutationFn: (id: number) => shipperPreOrderService.release(id), onSettled: refresh })
  const rejectAtHub = useMutation({
    mutationFn: ({ id, reason, photoUrl, latitude, longitude }: { id: number; reason: string; photoUrl?: string; latitude?: number; longitude?: number }) =>
      shipperPreOrderService.rejectAtHub(id, reason, photoUrl, latitude != null && longitude != null ? { latitude, longitude } : undefined),
    onSettled: refresh,
  })
  const handoverReturn = useMutation({
    mutationFn: ({ id, latitude, longitude }: { id: number; latitude?: number; longitude?: number }) =>
      shipperPreOrderService.handoverReturn(id, latitude != null && longitude != null ? { latitude, longitude } : undefined),
    onSettled: refresh,
  })
  return { accept, acceptBatch, deliver, fail, pickup, release, rejectAtHub, handoverReturn }
}
