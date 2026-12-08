import type { PreOrderResponse } from '@/services'
import { buildPreOrderTimeline, formatHubName, resolvePreOrderDisplay } from './preOrderStatus'

function baseOrder(overrides: Partial<PreOrderResponse> = {}): PreOrderResponse {
  return {
    preOrderId: 10,
    code: 'TEST-PO-01',
    campaignId: 1,
    campaignTitle: 'Giải cứu xoài cát Thủ Đức',
    campaignStatus: 'FULFILLING',
    sourceProductName: 'Xoài cát',
    collectionSiteName: 'Điểm tập kết Thủ Đức',
    fulfillmentMethod: 'DELIVERY',
    crateSize: 'KG_50',
    crateQuantity: 3,
    crateKg: 50,
    totalKg: 150,
    unitPrice: 22000,
    shippingFee: 0,
    totalAmount: 3300000,
    depositAmount: 990000,
    remainingAmount: 2310000,
    status: 'READY',
    hubName: 'Hub Thủ Đức',
    shippingAddress: '88 Phạm Văn Đồng',
    ...overrides,
  }
}

describe('Mobile Buyer PreOrder status & timeline helpers', () => {
  it('chuẩn hoá formatHubName không lặp chữ Hub', () => {
    expect(formatHubName('Hub Thủ Đức')).toBe('Hub Thủ Đức')
    expect(formatHubName('Quận 7')).toBe('Hub Quận 7')
    expect(formatHubName(null)).toBe('Hub khu vực')
  })

  it('phân biệt READY tại điểm tập kết, đang chở ra Hub, tại Hub và đang giao', () => {
    expect(resolvePreOrderDisplay(baseOrder({ status: 'READY', hubStage: 'AT_SITE' })).code).toBe('WAITING_TRUCK')
    expect(resolvePreOrderDisplay(baseOrder({ status: 'READY', hubStage: 'ON_THE_WAY' })).code).toBe('IN_TRANSIT_TO_HUB')
    expect(resolvePreOrderDisplay(baseOrder({ status: 'READY', hubStage: 'AT_HUB', hubReceivedAt: null })).code).toBe('AT_HUB_CHECKING')
    expect(resolvePreOrderDisplay(baseOrder({ status: 'READY', hubStage: 'AT_HUB', hubReceivedAt: '2026-12-06T08:00:00Z' })).code).toBe('WAITING_SHIPPER')
    expect(
      resolvePreOrderDisplay(
        baseOrder({
          status: 'READY',
          hubStage: 'AT_HUB',
          hubReceivedAt: '2026-12-06T08:00:00Z',
          shipperId: 9,
          shipperName: 'Nguyễn Văn A',
        }),
      ).code,
    ).toBe('SHIPPER_ASSIGNED')
    expect(resolvePreOrderDisplay(baseOrder({ status: 'READY', pickedUpAt: '2026-12-06T10:00:00Z' })).code).toBe('OUT_FOR_DELIVERY')
  })

  it('tạo timeline theo thứ tự mới nhất trước và dùng đúng tên Hub đã chuẩn hoá', () => {
    const items = buildPreOrderTimeline(
      baseOrder({
        depositPaidAt: '2026-12-05T08:00:00Z',
        packedAt: '2026-12-06T06:00:00Z',
        readyAt: '2026-12-06T07:00:00Z',
        tripStartedAt: '2026-12-06T08:00:00Z',
        hubArrivedAt: '2026-12-06T09:00:00Z',
        hubReceivedAt: '2026-12-06T09:30:00Z',
      }),
    )
    expect(items[0].key).toBe('hub-received')
    expect(items[0].title).toContain('Hub Thủ Đức')
    expect(items[0].title).not.toContain('Hub Hub')
  })

  it('xử lý đơn FAILED và đơn đã hoàn cọc REFUNDED đúng nhãn', () => {
    const failed = resolvePreOrderDisplay({
      preOrderId: 11,
      status: 'FAILED',
      fulfillmentMethod: 'DELIVERY',
      crateQuantity: 1,
      totalKg: 10,
      depositAmount: 100000,
      failReason: 'Khách không nghe máy',
    } as never)
    expect(failed.code).toBe('FAILED')
    expect(failed.tone).toBe('rose')

    const failedTimeline = buildPreOrderTimeline({
      preOrderId: 11,
      status: 'FAILED',
      fulfillmentMethod: 'DELIVERY',
      crateQuantity: 1,
      totalKg: 10,
      depositAmount: 100000,
      failReason: 'Khách không nghe máy',
      createdAt: '2026-12-08T10:00:00Z',
    } as never)
    expect(failedTimeline[0]?.key).toBe('failed')
    expect(failedTimeline[0]?.desc).toBe('Khách không nghe máy')

    const refunded = resolvePreOrderDisplay({
      preOrderId: 12,
      status: 'CONFIRMED',
      depositStatus: 'REFUNDED',
      fulfillmentMethod: 'DELIVERY',
      crateQuantity: 1,
      totalKg: 10,
      depositAmount: 150000,
      shortfallRefundAmount: 150000,
    } as never)
    expect(refunded.code).toBe('CANCELLED')
    expect(refunded.badgeLabel).toBe('Đã hoàn cọc')

    const issueNoteOnly = resolvePreOrderDisplay({
      preOrderId: 13,
      status: 'READY',
      hubStage: 'AT_HUB',
      hubReceivedAt: null,
      hubIssueCrates: null,
      hubIssueNote: 'Shipper báo hàng móp',
      fulfillmentMethod: 'DELIVERY',
      crateQuantity: 2,
      totalKg: 20,
      depositAmount: 100000,
    } as never)
    expect(issueNoteOnly.code).toBe('AT_HUB_ISSUE')

    const partialTimeline = buildPreOrderTimeline({
      preOrderId: 14,
      status: 'READY',
      fulfillmentMethod: 'DELIVERY',
      crateQuantity: 2,
      originalCrateQuantity: 3,
      hubName: 'Hub Thủ Đức',
      hubReceivedAt: '2026-12-08T10:30:00Z',
    } as never)
    expect(partialTimeline[0]?.title).toContain('2/3 thùng nguyên vẹn')
  })
})
