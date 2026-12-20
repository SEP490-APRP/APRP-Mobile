import { isReturnTx, returnTxTitle, txRefLabel } from './txReturnRef'

describe('txReturnRef', () => {
  it('cước giao đơn gốc #11 giữ nhãn cũ', () => {
    const tx = { orderId: 11, returnId: null, type: 'SHIPPER_INCOME' as const }
    expect(isReturnTx(tx)).toBe(false)
    expect(txRefLabel(tx)).toBe('#11')
    expect(returnTxTitle(tx)).toBeNull()
  })

  it('cước giao đơn hoàn #1 của đơn #11 có tên và mã riêng', () => {
    const tx = { orderId: 11, returnId: 1, type: 'SHIPPER_INCOME' as const }
    expect(isReturnTx(tx)).toBe(true)
    expect(txRefLabel(tx)).toBe('Hoàn trả #1 (đơn #11)')
    expect(returnTxTitle(tx)).toBe('Cước giao hàng hoàn')
  })

  it('phí sàn của đơn hoàn đổi tên, loại khác giữ tên mặc định', () => {
    expect(returnTxTitle({ returnId: 1, type: 'PLATFORM_SHIPPER_FEE' })).toBe('Phí dịch vụ giao hàng hoàn')
    expect(returnTxTitle({ returnId: 1, type: 'BUYER_REFUND' })).toBeNull()
  })

  it('không gắn đơn thì không có mã tham chiếu', () => {
    expect(txRefLabel({ orderId: null })).toBeNull()
    expect(txRefLabel({ orderId: null, returnId: 3 })).toBe('Hoàn trả #3')
  })
})
