import type { OrderResponse } from '@/types/order.types'
import { isFinishedDelivery, wasDelivered } from './shipperHistory'

const order = (status: string, deliveredAt?: string) => ({ status, deliveredAt }) as Pick<OrderResponse, 'status' | 'deliveredAt'>

describe('shipperHistory', () => {
  it('đơn #11 đã giao rồi bị yêu cầu hoàn vẫn nằm trong lịch sử và tính là đã giao', () => {
    for (const status of ['REFUND_REQUESTED', 'REFUNDED']) {
      expect(isFinishedDelivery(order(status))).toBe(true)
      expect(wasDelivered(order(status))).toBe(true)
    }
  })

  it('đơn giao xong, hoàn về shop hoặc thất bại vẫn vào lịch sử như cũ', () => {
    for (const status of ['DELIVERED', 'COMPLETED', 'RETURNED_TO_SHOP', 'FAILED']) {
      expect(isFinishedDelivery(order(status))).toBe(true)
    }
    expect(wasDelivered(order('FAILED'))).toBe(false)
    expect(wasDelivered(order('COMPLETED'))).toBe(true)
  })

  it('đơn đang giao không vào lịch sử', () => {
    for (const status of ['SHIPPING', 'PICKED_UP', 'RETURNING_TO_SHOP']) {
      expect(isFinishedDelivery(order(status))).toBe(false)
    }
  })
})
