import type { OrderResponse } from '@/types/order.types'
import { isDelivered } from './shipperEarnings'

/**
 * Đơn bị người mua yêu cầu hoàn trả sau khi đã giao (BE chỉ cho hoàn đơn DELIVERED/COMPLETED).
 * Chuyến giao gốc vẫn là chuyến đã giao xong của shipper, đơn hoàn được tính là một chuyến riêng.
 */
const REFUND_AFTER_DELIVERY = ['REFUND_REQUESTED', 'REFUNDED']

const FINISHED_DELIVERY = ['DELIVERED', 'COMPLETED', 'RETURNED_TO_SHOP', 'FAILED', ...REFUND_AFTER_DELIVERY]

/** Chuyến giao đã kết thúc, đưa vào "Đã giao / Lịch sử" (giống cách tab Thu nhập lấy dữ liệu). */
export function isFinishedDelivery(o: Pick<OrderResponse, 'status'>): boolean {
  return FINISHED_DELIVERY.includes(o.status)
}

/** Chuyến giao đã tới tay người mua, kể cả khi sau đó người mua yêu cầu hoàn trả. */
export function wasDelivered(o: Pick<OrderResponse, 'status' | 'deliveredAt'>): boolean {
  return isDelivered(o) || REFUND_AFTER_DELIVERY.includes(o.status)
}

/** Id riêng cho dòng đơn hoàn trong lịch sử, không trùng với mã đơn gốc. */
export const RETURN_TRIP_ID_OFFSET = 3_000_000
