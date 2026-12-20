import type { OrderResponse } from '@/types/order.types'
import { codToCollect, isCod } from './shipperOrders'

/**
 * Thu nhập của tài xế tính từ các đơn đã giao.
 * Sàn thu phí dịch vụ 3% trên cước giao hàng (cấu hình capnong.wallet.shipper-fee-rate).
 * Thu nhập thực nhận = cước giao hàng * 0.97.
 */

export const SHIPPER_PLATFORM_FEE_RATE = 0.03

/** Thu nhập thực nhận sau khi khấu trừ 3% phí sàn CapNong */
export function netShipperFee(shippingFee: number): number {
  return Math.round(shippingFee * (1 - SHIPPER_PLATFORM_FEE_RATE))
}

export type EarningsPeriod = 'today' | '7d' | '30d' | 'all'

export const EARNINGS_PERIODS: { value: EarningsPeriod; label: string }[] = [
  { value: 'today', label: 'Hôm nay' },
  { value: '7d', label: '7 ngày' },
  { value: '30d', label: '30 ngày' },
  { value: 'all', label: 'Tất cả' },
]

/** Thu nhập thực nhận cho 1 chuyến: ưu tiên số thực nhận đã tính sẵn (chiến dịch) nếu có, không thì trừ 3% phí sàn */
export function tripNetShipperFee(o: Pick<OrderResponse, 'shippingFee'> & { netShippingFee?: number }): number {
  if (o.netShippingFee != null && Number.isFinite(o.netShippingFee)) {
    return Math.round(o.netShippingFee)
  }
  return netShipperFee(Number(o.shippingFee ?? 0))
}

export const isDelivered = (o: Pick<OrderResponse, 'status' | 'deliveredAt'>) =>
  o.status === 'DELIVERED' || o.status === 'COMPLETED' || Boolean(o.deliveredAt)

export const isCampaignEarningsTrip = (o: Pick<OrderResponse, 'note'>) =>
  Boolean(o.note?.startsWith('__CAMPAIGN_TRIP__:') || o.note?.startsWith('__CAMPAIGN_ORD__:'))

/** Đơn có phát sinh thu nhập cước cho Shipper (giao thành công, đơn hoàn về Shop đã quyết toán, hoặc chuyến chiến dịch đã giao). */
export const isPaidTrip = (o: Pick<OrderResponse, 'status' | 'shipperPaidAt' | 'returnConfirmedAt'>) =>
  isDelivered(o) || (o.status === 'FAILED' && Boolean(o.shipperPaidAt || o.returnConfirmedAt))

export const isReturnEarningsTrip = (o: Pick<OrderResponse, 'status' | 'note' | 'shipperPaidAt' | 'returnConfirmedAt'>) =>
  Boolean(o.note?.startsWith('__RETURN__:')) || (o.status === 'FAILED' && Boolean(o.shipperPaidAt || o.returnConfirmedAt))

export type EarningsSourceFilter = 'ALL' | 'COD' | 'PAYOS' | 'RETURN' | 'CAMPAIGN'

export function matchEarningsSource(
  o: Pick<OrderResponse, 'status' | 'note' | 'paymentMethod' | 'shipperPaidAt' | 'returnConfirmedAt'>,
  filter: EarningsSourceFilter,
): boolean {
  if (filter === 'ALL') return true
  const isCamp = isCampaignEarningsTrip(o)
  if (filter === 'CAMPAIGN') return isCamp
  if (isCamp) return false
  const isRet = isReturnEarningsTrip(o)
  if (filter === 'RETURN') return isRet
  if (isRet) return false
  if (filter === 'COD') return isCod(o as OrderResponse)
  return !isCod(o as OrderResponse)
}

/** Ngày tài xế chạy đơn: ưu tiên lúc giao xong / kết thúc, sau đó lúc lấy hàng hoặc tạo đơn */
export function workDate(
  o: Pick<OrderResponse, 'deliveredAt' | 'failedAt' | 'pickedUpAt' | 'createdAt'>,
): Date | null {
  const ts = o.deliveredAt || o.failedAt || o.pickedUpAt || o.createdAt
  if (!ts) return null
  const d = new Date(ts)
  return Number.isNaN(d.getTime()) ? null : d
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const DAY_MS = 86_400_000

export function inPeriod(o: OrderResponse, period: EarningsPeriod, now = new Date()): boolean {
  if (period === 'all') return true
  const d = workDate(o)
  if (!d) return false
  const days = period === 'today' ? 1 : period === '7d' ? 7 : 30
  const from = startOfDay(now).getTime() - (days - 1) * DAY_MS
  return d.getTime() >= from
}

export interface EarningsSummary {
  delivered: number
  paidReturns: number
  failed: number
  grossFees: number
  platformFees: number
  fees: number
  cod: number
  codCount: number
  codFees: number
  prepaidCount: number
  prepaidFees: number
  returnCount: number
  returnFees: number
  campaignCount: number
  campaignFees: number
  /** Phần trăm chuyến có thu nhập trên tổng chuyến kết thúc, undefined khi chưa có đơn nào kết thúc */
  successRate?: number
}

export function earningsSummary(orders: readonly (OrderResponse & { netShippingFee?: number })[]): EarningsSummary {
  let delivered = 0
  let paidReturns = 0
  let failed = 0
  let grossFees = 0
  let fees = 0
  let cod = 0
  let codCount = 0
  let codFees = 0
  let prepaidCount = 0
  let prepaidFees = 0
  let returnCount = 0
  let returnFees = 0
  let campaignCount = 0
  let campaignFees = 0

  for (const o of orders) {
    if (isPaidTrip(o)) {
      const gross = Math.round(Number(o.shippingFee ?? 0))
      const net = tripNetShipperFee(o)
      grossFees += Math.max(gross, net)
      fees += net
      if (isCampaignEarningsTrip(o)) {
        if (o.status !== 'FAILED') delivered++
        campaignCount++
        campaignFees += net
      } else if (isReturnEarningsTrip(o)) {
        paidReturns++
        returnCount++
        returnFees += net
      } else {
        delivered++
        if (isCod(o)) {
          codCount++
          codFees += net
          cod += codToCollect(o)
        } else {
          prepaidCount++
          prepaidFees += net
        }
      }
    } else if (o.status === 'FAILED') {
      failed++
    }
  }
  const done = delivered + paidReturns + failed
  return {
    delivered,
    paidReturns,
    failed,
    grossFees,
    platformFees: Math.max(0, grossFees - fees),
    fees,
    cod,
    codCount,
    codFees,
    prepaidCount,
    prepaidFees,
    returnCount,
    returnFees,
    campaignCount,
    campaignFees,
    successRate: done ? Math.round(((delivered + paidReturns) / done) * 100) : undefined,
  }
}

const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']
const pad = (n: number) => String(n).padStart(2, '0')
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export interface DayBar {
  key: string
  label: string
  fees: number
  count: number
}

/** Phí giao theo từng ngày trong `days` ngày gần nhất, ngày cũ trước. */
export function dailyFees(orders: readonly (OrderResponse & { netShippingFee?: number })[], days = 7, now = new Date()): DayBar[] {
  const today = startOfDay(now)
  const bars: DayBar[] = Array.from({ length: days }, (_, i) => {
    const d = new Date(today.getTime() - (days - 1 - i) * DAY_MS)
    return { key: dayKey(d), label: i === days - 1 ? 'Nay' : WEEKDAYS[d.getDay()], fees: 0, count: 0 }
  })
  const byKey = new Map(bars.map((b) => [b.key, b]))
  for (const o of orders) {
    if (!isPaidTrip(o)) continue
    const d = workDate(o)
    const bar = d && byKey.get(dayKey(d))
    if (!bar) continue
    bar.fees += tripNetShipperFee(o)
    bar.count++
  }
  return bars
}

export function dayTitle(d: Date, now = new Date()): string {
  const diff = Math.round((startOfDay(now).getTime() - startOfDay(d).getTime()) / DAY_MS)
  if (diff === 0) return 'Hôm nay'
  if (diff === 1) return 'Hôm qua'
  return `${WEEKDAYS[d.getDay()]}, ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`
}

export interface HistoryDay {
  key: string
  title: string
  fees: number
  orders: OrderResponse[]
}

/** Nhóm lịch sử theo ngày chạy đơn, ngày mới trước, trong ngày đơn mới trước. */
export function groupByDay(orders: readonly (OrderResponse & { netShippingFee?: number })[], now = new Date()): HistoryDay[] {
  const groups = new Map<string, HistoryDay>()
  const sorted = [...orders].sort((a, b) => (workDate(b)?.getTime() ?? 0) - (workDate(a)?.getTime() ?? 0))
  for (const o of sorted) {
    const d = workDate(o)
    const key = d ? dayKey(d) : 'unknown'
    let g = groups.get(key)
    if (!g) {
      g = { key, title: d ? dayTitle(d, now) : 'Không rõ ngày', fees: 0, orders: [] }
      groups.set(key, g)
    }
    g.orders.push(o)
    if (isPaidTrip(o)) g.fees += tripNetShipperFee(o)
  }
  return [...groups.values()]
}
