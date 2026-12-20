import type { WalletTransactionResponse } from '@/services/wallet.types'

type TxRef = Pick<WalletTransactionResponse, 'orderId' | 'returnId'>

/** Bút toán phát sinh từ yêu cầu hoàn trả (BE gắn returnId; orderId khi đó là đơn gốc). */
export function isReturnTx(tx: TxRef): boolean {
  return typeof tx.returnId === 'number' && tx.returnId > 0
}

/** Nhãn mã tham chiếu: "Hoàn trả #1 (đơn #11)" cho bút toán hoàn, "#11" cho đơn thường, null nếu không gắn đơn. */
export function txRefLabel(tx: TxRef): string | null {
  if (isReturnTx(tx)) return tx.orderId ? `Hoàn trả #${tx.returnId} (đơn #${tx.orderId})` : `Hoàn trả #${tx.returnId}`
  return tx.orderId ? `#${tx.orderId}` : null
}

/** Tên riêng cho các bút toán cước của đơn hoàn, để không trùng tên với cước giao đơn gốc. */
export function returnTxTitle(tx: Pick<WalletTransactionResponse, 'type' | 'returnId'>): string | null {
  if (!isReturnTx(tx as TxRef)) return null
  switch (tx.type) {
    case 'SHIPPER_INCOME':
      return 'Cước giao hàng hoàn'
    case 'PLATFORM_SHIPPER_FEE':
      return 'Phí dịch vụ giao hàng hoàn'
    default:
      return null
  }
}
