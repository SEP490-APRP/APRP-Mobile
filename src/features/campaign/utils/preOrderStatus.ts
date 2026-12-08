import type { PreOrderResponse } from '@/services'

export type PreOrderTone = 'amber' | 'leaf' | 'blue' | 'gray' | 'rose'

export type BuyerPreOrderStageCode =
  | 'AWAITING_DEPOSIT'
  | 'DEPOSIT_COLLECTING'
  | 'HARVESTING'
  | 'PACKED'
  | 'WAITING_TRUCK'
  | 'IN_TRANSIT_TO_HUB'
  | 'AT_HUB_CHECKING'
  | 'AT_HUB_ISSUE'
  | 'WAITING_SHIPPER'
  | 'SHIPPER_ASSIGNED'
  | 'OUT_FOR_DELIVERY'
  | 'PICKUP_READY'
  | 'DELIVERED'
  | 'FAILED'
  | 'CANCELLED'

export interface BuyerPreOrderDisplay {
  code: BuyerPreOrderStageCode
  badgeLabel: string
  tone: PreOrderTone
  calloutTitle: string
  calloutDesc: string
  steps: string[]
  stepIndex: number
}

export interface TimelineEntry {
  key: string
  title: string
  desc?: string
  at: string
  tone: 'leaf' | 'blue' | 'amber' | 'rose'
}

const DELIVERY_STEPS = ['Đã cọc', 'Đóng gói', 'Ra Hub', 'Tại Hub', 'Giao', 'Xong']
const PICKUP_STEPS = ['Đã cọc', 'Sẵn sàng lấy', 'Đã nhận']

const fmtVnd = (n?: number | null) => `${Math.round(Number(n ?? 0)).toLocaleString('vi-VN')}đ`

/** Chuẩn hoá tên Hub, tránh lặp "Hub Hub Thủ Đức" */
export function formatHubName(name?: string | null): string {
  const raw = (name ?? '').trim()
  if (!raw) return 'Hub khu vực'
  if (/^hub\b/i.test(raw)) return raw
  return `Hub ${raw}`
}

/** Chuyển dữ liệu PreOrderResponse thành 1 trạng thái nhất quán (không dùng Map cho Buyer) */
export function resolvePreOrderDisplay(p: PreOrderResponse): BuyerPreOrderDisplay {
  const isPickup = p.fulfillmentMethod === 'PICKUP'
  const steps = isPickup ? PICKUP_STEPS : DELIVERY_STEPS
  const site = p.collectionSiteName?.trim() || 'điểm tập kết'
  const hub = formatHubName(p.hubName)

  if (p.status === 'PENDING') {
    return {
      code: 'AWAITING_DEPOSIT',
      badgeLabel: 'Chờ thanh toán cọc',
      tone: 'amber',
      calloutTitle: 'Chờ thanh toán tiền cọc giữ suất',
      calloutDesc: `Hoàn tất thanh toán ${fmtVnd(p.depositAmount)} tiền cọc để giữ suất nông sản trong chiến dịch.`,
      steps,
      stepIndex: -1,
    }
  }

  if (p.status === 'CANCELLED' || p.depositStatus === 'REFUNDED') {
    const refunded = p.depositStatus === 'REFUNDED'
    const refund = Number(p.shortfallRefundAmount ?? (refunded ? p.depositAmount : 0) ?? 0)
    return {
      code: 'CANCELLED',
      badgeLabel: refunded ? 'Đã hoàn cọc' : 'Đã huỷ',
      tone: 'gray',
      calloutTitle: refunded ? 'Đơn đặt trước đã được hoàn cọc' : 'Đơn đặt trước đã được huỷ',
      calloutDesc:
        p.cancelReason ||
        (refund > 0 ? `Đã hoàn ${fmtVnd(refund)} tiền cọc vào ví CapNong của bạn.` : 'Đơn hàng đã huỷ.'),
      steps,
      stepIndex: -1,
    }
  }

  if (p.status === 'FAILED') {
    return {
      code: 'FAILED',
      badgeLabel: isPickup ? 'Không tới nhận · mất cọc' : 'Giao không thành công',
      tone: 'rose',
      calloutTitle: isPickup ? 'Quá hạn nhận hàng tại điểm tập kết' : 'Giao hàng chưa thành công',
      calloutDesc:
        p.failReason ||
        (isPickup
          ? 'Bạn chưa đến nhận hàng theo lịch hẹn tại điểm tập kết.'
          : 'Hàng đã được đưa về Hub, vui lòng liên hệ hỗ trợ để xử lý giao lại.'),
      steps,
      stepIndex: -1,
    }
  }

  if (p.status === 'DELIVERED') {
    return {
      code: 'DELIVERED',
      badgeLabel: isPickup ? 'Đã nhận hàng' : 'Đã giao',
      tone: 'leaf',
      calloutTitle: isPickup ? 'Đã nhận hàng tại điểm tập kết' : 'Giao hàng thành công',
      calloutDesc: isPickup
        ? `Bạn đã nhận đủ hàng tại ${site}. Cảm ơn bạn đã đồng hành giải cứu nông sản!`
        : 'Đơn hàng đã giao tới bạn thành công. Bạn có thể xem ảnh xác nhận hoặc báo hư hỏng trong 24 giờ.',
      steps,
      stepIndex: steps.length - 1,
    }
  }

  if (p.status === 'DEPOSIT_PAID') {
    const collecting = p.campaignStatus === 'ACTIVE'
    return collecting
      ? {
          code: 'DEPOSIT_COLLECTING',
          badgeLabel: 'Đã cọc · Chờ chốt chiến dịch',
          tone: 'leaf',
          calloutTitle: 'Đã giữ suất thành công',
          calloutDesc: 'Chiến dịch đang gom đủ sản lượng mục tiêu để tiến hành thu hoạch.',
          steps,
          stepIndex: 0,
        }
      : {
          code: 'HARVESTING',
          badgeLabel: 'Đủ sản lượng · Chờ đóng gói',
          tone: 'leaf',
          calloutTitle: 'Đang thu hoạch & tập kết hàng',
          calloutDesc: `Chiến dịch đã chốt sản lượng. Nông sản đang được đưa về ${site} để cân và đóng thùng.`,
          steps,
          stepIndex: 0,
        }
  }

  if (p.status === 'PROCESSING') {
    if (isPickup) {
      return {
        code: 'PICKUP_READY',
        badgeLabel: 'Đã đóng gói · Mời tới lấy',
        tone: 'leaf',
        calloutTitle: `Hàng đã sẵn sàng tại ${site}`,
        calloutDesc: `Mời bạn tới nhận hàng và đọc mã ${p.code} cho nhân viên điểm tập kết.`,
        steps,
        stepIndex: 1,
      }
    }
    return {
      code: 'PACKED',
      badgeLabel: 'Đã đóng gói',
      tone: 'blue',
      calloutTitle: `Đã đóng thùng tại ${site}`,
      calloutDesc: 'Đơn đã được cân, đóng gói và dán tem QR. Hệ thống đang sắp xếp chuyến xe chuyển ra Hub.',
      steps,
      stepIndex: 1,
    }
  }

  if (p.status === 'SHIPPING' || (p.status === 'READY' && Boolean(p.pickedUpAt))) {
    return {
      code: 'OUT_FOR_DELIVERY',
      badgeLabel: 'Đang giao tới bạn',
      tone: 'blue',
      calloutTitle: 'Shipper đang giao hàng tới bạn',
      calloutDesc: p.shipperName
        ? `Shipper ${p.shipperName}${p.shipperPhone ? ` (${p.shipperPhone})` : ''} đang trên đường giao. Thanh toán khi nhận: ${fmtVnd(p.remainingAmount)}.`
        : `Đơn hàng đang được shipper giao tới địa chỉ của bạn. Thanh toán khi nhận: ${fmtVnd(p.remainingAmount)}.`,
      steps,
      stepIndex: 4,
    }
  }

  if (p.status === 'READY' && isPickup) {
    return {
      code: 'PICKUP_READY',
      badgeLabel: 'Sẵn sàng lấy tại điểm tập kết',
      tone: 'leaf',
      calloutTitle: `Hàng đã sẵn sàng tại ${site}`,
      calloutDesc: `Mời bạn tới nhận hàng và đọc mã ${p.code} cho nhân viên điểm tập kết.`,
      steps,
      stepIndex: 1,
    }
  }

  if (p.hubStage === 'AT_SITE') {
    return {
      code: 'WAITING_TRUCK',
      badgeLabel: 'Chờ xe tại điểm tập kết',
      tone: 'blue',
      calloutTitle: `Đang chờ xe tải tại ${site}`,
      calloutDesc: `Đơn đã được xếp chuyến về ${hub}, đang chờ xe tải bốc hàng rời điểm tập kết.`,
      steps,
      stepIndex: 1,
    }
  }

  if (p.hubStage === 'ON_THE_WAY') {
    return {
      code: 'IN_TRANSIT_TO_HUB',
      badgeLabel: 'Đang giao tới Hub',
      tone: 'blue',
      calloutTitle: `Đang vận chuyển tới ${hub}`,
      calloutDesc: `Xe tải đã rời ${site} và đang chở nông sản của bạn tới ${hub}.`,
      steps,
      stepIndex: 2,
    }
  }

  if (!p.hubReceivedAt) {
    if ((p.hubIssueCrates ?? 0) > 0 || Boolean(p.hubIssueNote?.trim())) {
      return {
        code: 'AT_HUB_ISSUE',
        badgeLabel: 'Tại Hub · Đang kiểm tra hàng',
        tone: 'amber',
        calloutTitle: `${hub} đang kiểm tra lại số lượng hàng`,
        calloutDesc: 'Nhân viên Hub đang đối chiếu số thùng nguyên vẹn để đảm bảo đúng cam kết trước khi giao.',
        steps,
        stepIndex: 3,
      }
    }
    return {
      code: 'AT_HUB_CHECKING',
      badgeLabel: 'Đã tới Hub · Đang kiểm nhận',
      tone: 'blue',
      calloutTitle: `Hàng đã tới ${hub}`,
      calloutDesc: `Xe tải đã giao hàng tới ${hub}. Nhân viên Hub đang kiểm nhận thùng trước khi bàn giao shipper.`,
      steps,
      stepIndex: 3,
    }
  }

  if (p.shipperId) {
    return {
      code: 'SHIPPER_ASSIGNED',
      badgeLabel: 'Shipper đang tới Hub lấy hàng',
      tone: 'blue',
      calloutTitle: p.shipperName ? `Shipper ${p.shipperName} đã nhận đơn` : 'Shipper đã nhận đơn',
      calloutDesc: `Tài xế đang tới ${hub} lấy hàng để chuẩn bị giao tới bạn.${p.shipperPhone ? ` SĐT: ${p.shipperPhone}` : ''}`,
      steps,
      stepIndex: 3,
    }
  }

  return {
    code: 'WAITING_SHIPPER',
    badgeLabel: 'Tại Hub · Đang chờ shipper',
    tone: 'leaf',
    calloutTitle: `Hàng đã sẵn sàng tại ${hub}`,
    calloutDesc: `Đơn đã kiểm nhận nguyên vẹn tại ${hub} và đang chờ điều phối shipper khu vực giao tới bạn.`,
    steps,
    stepIndex: 3,
  }
}

/** Mốc thời gian cho BottomSheet Hành trình đơn hàng (không dùng Map) */
export function buildPreOrderTimeline(p: PreOrderResponse): TimelineEntry[] {
  const isPickup = p.fulfillmentMethod === 'PICKUP'
  const site = p.collectionSiteName?.trim() || 'Điểm tập kết'
  const hub = formatHubName(p.hubName)
  const list: TimelineEntry[] = []

  if (p.deliveredAt) {
    list.push({
      key: 'delivered',
      title: isPickup ? 'Đã nhận hàng tại điểm tập kết' : 'Giao hàng thành công',
      desc: isPickup ? site : p.shippingAddress || undefined,
      at: p.deliveredAt,
      tone: 'leaf',
    })
  }
  if (p.status === 'FAILED') {
    list.push({
      key: 'failed',
      title: isPickup ? 'Không tới nhận tại điểm tập kết' : 'Giao hàng chưa thành công',
      desc: p.failReason || (isPickup ? 'Quá hạn nhận hàng theo lịch hẹn.' : 'Hàng đã được đưa về Hub để xử lý giao lại.'),
      at: p.pickedUpAt || p.hubReceivedAt || p.readyAt || p.createdAt || new Date().toISOString(),
      tone: 'rose',
    })
  }
  if (p.cancelledAt || p.depositStatus === 'REFUNDED') {
    list.push({
      key: 'cancelled',
      title: p.depositStatus === 'REFUNDED' ? 'Đã hoàn tiền cọc đơn đặt trước' : 'Đơn đặt trước đã huỷ',
      desc: p.cancelReason || undefined,
      at: p.cancelledAt || p.createdAt || new Date().toISOString(),
      tone: 'rose',
    })
  }
  if (p.pickedUpAt) {
    list.push({
      key: 'picked-up',
      title: p.shipperName ? `Shipper ${p.shipperName} đã lấy hàng khỏi ${hub}` : `Shipper đã lấy hàng khỏi ${hub}`,
      desc: 'Đơn hàng đang trên đường giao tới địa chỉ người nhận.',
      at: p.pickedUpAt,
      tone: 'blue',
    })
  }
  if (p.hubReceivedAt) {
    const partial = p.originalCrateQuantity != null && p.originalCrateQuantity > p.crateQuantity
    list.push({
      key: 'hub-received',
      title: partial
        ? `${hub} đã kiểm nhận (${p.crateQuantity}/${p.originalCrateQuantity} thùng nguyên vẹn)`
        : `${hub} đã kiểm nhận đủ hàng`,
      desc: partial
        ? p.hubIssueNote || 'Phần thiếu/hư đã được hoàn tiền cọc dư về ví của bạn.'
        : 'Đơn sẵn sàng để shipper khu vực nhận giao chặng cuối.',
      at: p.hubReceivedAt,
      tone: partial ? 'amber' : 'leaf',
    })
  }
  if (p.hubArrivedAt) {
    list.push({
      key: 'hub-arrived',
      title: `Xe tải đã tới ${hub}`,
      desc: 'Hàng đang chờ nhân viên Hub đối chiếu mã QR & kiểm nhận.',
      at: p.hubArrivedAt,
      tone: 'blue',
    })
  }
  if (p.tripStartedAt) {
    list.push({
      key: 'trip-started',
      title: `Xe tải đã rời ${site}`,
      desc: `Đang vận chuyển nông sản tới ${hub}.`,
      at: p.tripStartedAt,
      tone: 'blue',
    })
  }
  if (p.readyAt && !isPickup) {
    list.push({
      key: 'ready',
      title: 'Đã xếp chuyến vận chuyển ra Hub',
      desc: `Phân về ${hub}.`,
      at: p.readyAt,
      tone: 'amber',
    })
  }
  if (p.packedAt) {
    list.push({
      key: 'packed',
      title: `Đã đóng gói & dán tem QR tại ${site}`,
      desc: `${p.crateQuantity} thùng · tổng ${p.totalKg} kg.`,
      at: p.packedAt,
      tone: 'leaf',
    })
  }
  if (p.depositPaidAt) {
    list.push({
      key: 'deposit',
      title: 'Thanh toán cọc thành công',
      desc: `Đã giữ suất (${fmtVnd(p.depositAmount)}).`,
      at: p.depositPaidAt,
      tone: 'leaf',
    })
  }
  return list
}
