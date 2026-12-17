const ORDER_STATUS_LABELS: Record<string, string> = {
  AWAITING_PAYMENT: 'Chờ thanh toán',
  PENDING: 'Chờ xác nhận',
  PAID: 'Đã thanh toán',
  CONFIRMED: 'Đã xác nhận',
  READY: 'Sẵn sàng giao',
  SHIPPING: 'Đang giao hàng',
  PICKED_UP: 'Đã lấy hàng',
  DELIVERED: 'Đã giao hàng',
  COMPLETED: 'Hoàn tất',
  CANCELLED: 'Đã hủy',
  FAILED: 'Giao thất bại',
  RETURNING_TO_SHOP: 'Đang hoàn về nhà vườn',
  RETURNED_TO_SHOP: 'Đã hoàn về nhà vườn',
  REFUND_REQUESTED: 'Chờ hoàn tiền',
  REFUNDED: 'Đã hoàn tiền',
  DEPOSIT_PAID: 'Đã đặt cọc',
  PROCESSING: 'Đang đóng gói',
  FULLY_PAID: 'Đã thanh toán đủ',
}

const WALLET_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Đang hoạt động',
  FROZEN: 'Tạm khóa',
  INACTIVE: 'Ngừng hoạt động',
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  PAYOS: 'PayOS (Chuyển khoản QR)',
  WALLET: 'Ví CapNong',
  COD: 'Thanh toán khi nhận hàng (COD)',
  VNPAY: 'VNPay',
  CASH: 'Tiền mặt',
}

export function formatOrderStatusLabel(status?: string | null): string {
  if (!status) return 'Đang cập nhật'
  const key = status.trim().toUpperCase()
  return ORDER_STATUS_LABELS[key] ?? status
}

export function formatWalletStatusLabel(status?: string | null): string {
  if (!status) return 'Chưa có giao dịch'
  const key = status.trim().toUpperCase()
  return WALLET_STATUS_LABELS[key] ?? status
}

export function formatPaymentMethodLabel(method?: string | null): string {
  if (!method) return 'Thanh toán trực tuyến'
  const key = method.trim().toUpperCase()
  return PAYMENT_METHOD_LABELS[key] ?? method
}
