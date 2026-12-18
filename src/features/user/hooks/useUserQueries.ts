import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { profileKeys } from '@/features/profile'
import { userService } from '@/services'

export const userKeys = {
  all: ['users'] as const,
  detail: (id: number) => [...userKeys.all, 'detail', id] as const,
  publicShop: (id: number) => [...userKeys.all, 'public-shop', id] as const,
}

/** Hồ sơ công khai của một user (VD chủ shop: tên shop, logo, địa chỉ). */
export function useUser(id: number | undefined) {
  return useQuery({
    queryKey: userKeys.detail(id ?? 0),
    queryFn: async () => (await userService.getUserById(id!)).result ?? null,
    enabled: id != null && id > 0,
  })
}

/** Thông tin gian hàng công khai (từ endpoint public mới ở BE, hỗ trợ cả shopActive & ratingAverage). */
export function usePublicShop(id: number | undefined) {
  return useQuery({
    queryKey: userKeys.publicShop(id ?? 0),
    queryFn: async () => (await userService.getPublicShopById(id!)).result ?? null,
    enabled: id != null && id > 0,
  })
}

/** Shop tự bật/tắt trạng thái nhận đơn (ĐANG BÁN / TẠM NGHỈ). */
export function useToggleMyShopActive() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (active: boolean) => userService.updateMyShopActive(active),
    onSuccess: (res) => {
      if (res.result) {
        queryClient.setQueryData(profileKeys.me, res.result)
      }
      void queryClient.invalidateQueries({ queryKey: profileKeys.me })
      void queryClient.invalidateQueries({ queryKey: userKeys.all })
    },
  })
}
