import { MAX_TOPUP_AMOUNT, MIN_TOPUP_AMOUNT } from '@/services/wallet.service'

export const QUICK_TOPUP_AMOUNTS = [100_000, 200_000, 500_000, 1_000_000] as const

/** Chuỗi người dùng gõ → số tiền (bỏ dấu chấm, chữ). */
export const parseAmount = (text: string) => Number(text.replace(/\D/g, '')) || 0

/** Lỗi số tiền nạp, undefined nếu hợp lệ */
export function topupAmountError(amount: number): string | undefined {
  const fmt = (n: number) => new Intl.NumberFormat('vi-VN').format(n) + 'đ'
  if (amount < MIN_TOPUP_AMOUNT) return `Tối thiểu ${fmt(MIN_TOPUP_AMOUNT)}`
  if (amount > MAX_TOPUP_AMOUNT) return `Tối đa ${fmt(MAX_TOPUP_AMOUNT)}`
  return undefined
}

/** Gợi ý số tiền nạp: làm tròn lên nghìn, không dưới mức tối thiểu */
export function suggestTopup(missing?: number | null): number {
  if (!missing || missing <= 0) return 0
  return Math.max(MIN_TOPUP_AMOUNT, Math.ceil(missing / 1000) * 1000)
}

/** Nhãn bút toán ví cho tài xế / shop / người mua */
export const WALLET_TX_LABEL: Record<string, string> = {
  SHOP_INCOME: 'Tiền hàng về ví',
  SHOP_INCOME_HOLD: 'Tạm giữ tiền hàng',
  SHIPPER_INCOME: 'Cước giao về ví',
  SHIPPER_INCOME_HOLD: 'Tạm giữ cước giao',
  PLATFORM_INCOME_HOLD: 'Tạm giữ phần sàn',
  PLATFORM_FARMER_FEE: 'Phí dịch vụ nông dân',
  PLATFORM_SHIPPER_FEE: 'Phí dịch vụ giao hàng',
  RETURN_SHIPPER_SERVICE_FEE: 'Phí sàn cước đơn hoàn trả',
  PLATFORM_VOUCHER_SUBSIDY: 'Sàn bù voucher',
  PLATFORM_FREESHIP_SUBSIDY: 'Sàn bù cước hoàn / freeship',
  HOLD_RELEASED: 'Mở tạm giữ (đơn hoàn tất)',
  HOLD_CANCELLED: 'Huỷ tạm giữ (đơn huỷ / thất bại)',
  COD_RESERVED: 'Ký quỹ đơn COD / chuyến xe',
  COD_RESERVE_RELEASED: 'Hoàn trả ký quỹ',
  HUB_TRIP_DAMAGE_DEDUCT: 'Trừ bồi thường thiếu/hư hàng',
  COD_CASH_COLLECTED: 'Thu tiền mặt COD',
  COD_CASH_REMITTED: 'Đã nộp tiền COD',
  TOP_UP: 'Nạp ví qua PayOS',
  WITHDRAW_REQUESTED: 'Rút tiền về ngân hàng',
  WITHDRAW_REFUNDED: 'Hoàn lệnh rút bị từ chối',
  BUYER_REFUND: 'Hoàn tiền cho người mua',
  SHOP_REFUND_DEDUCT: 'Trừ tiền do hoàn hàng',
  PLATFORM_REFUND_DEDUCT: 'Sàn điều chỉnh do hoàn tiền',
  ORDER_WALLET_PAYMENT: 'Trả đơn hàng bằng ví',
  ORDER_WALLET_REFUND: 'Hoàn tiền ví (đơn huỷ / thất bại)',
  REFERRAL_COMMISSION: 'Hoa hồng tiếp thị liên kết',
}
