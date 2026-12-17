import type { Href } from 'expo-router'
import type { AiItemOption } from '@/services/chatbot.types'

export type ChatbotRole = 'buyer' | 'shop' | 'shipper'

const TAB_ROUTES = new Set<string>([
  '/buyer',
  '/buyer/campaigns',
  '/buyer/fresh',
  '/buyer/combos',
  '/buyer/meal-plan',
  '/buyer/account',
  '/shop',
  '/shop/campaigns',
  '/shop/orders',
  '/shop/products',
  '/shop/account',
  '/shipper',
  '/shipper/delivering',
  '/shipper/earnings',
  '/shipper/account',
])

/** Tab nằm dưới màn chat trong stack nên phải quay về, không mở thêm một bộ tab mới. */
export const isTabRoute = (href: Href): boolean => typeof href === 'string' && TAB_ROUTES.has(href)

export const chatbotRoute: Record<ChatbotRole, Href> = {
  buyer: '/buyer/chatbot' as Href,
  shop: '/shop/chatbot' as Href,
  shipper: '/shipper/chatbot' as Href,
}

export const homeRoute: Record<ChatbotRole, Href> = {
  buyer: '/buyer',
  shop: '/shop',
  shipper: '/shipper',
}

export const messagesRoute: Record<ChatbotRole, Href> = {
  buyer: '/buyer/chat' as Href,
  shop: '/shop/chat' as Href,
  shipper: '/shipper/messages' as Href,
}

function parseUrl(url: string): { path: string; query: Record<string, string> } {
  const [rawPath, rawQuery = ''] = url.trim().split('?')
  const query: Record<string, string> = {}
  for (const pair of rawQuery.split('&')) {
    const [key, value] = pair.split('=')
    if (key) query[key] = decodeURIComponent(value ?? '')
  }
  return { path: rawPath.replace(/\/+$/, '') || '/', query }
}

const orderRoute = (id: string): Href => ({ pathname: '/buyer/order/[id]', params: { id } })

const hasId = (id?: string): id is string => Number(id) > 0

function buyerRoute(first: string | undefined, second: string | undefined, query: Record<string, string>): Href | null {
  switch (first) {
    case 'cart':
    case 'gio-hang':
      return '/buyer/cart'
    case 'checkout':
    case 'thanh-toan':
      return '/buyer/checkout'
    case 'orders':
    case 'my-orders':
    case 'don-hang':
      if (query.tab === 'CAMPAIGN') return '/buyer/pre-orders' as Href
      return hasId(query.orderId) ? orderRoute(query.orderId) : '/buyer/orders'
    case 'pre-orders':
      return '/buyer/pre-orders' as Href
    case 'chien-dich':
    case 'campaigns':
      return hasId(second)
        ? ({ pathname: '/buyer/campaign/[id]', params: { id: second } } as Href)
        : ('/buyer/campaigns' as Href)
    case 'my-wallet':
    case 'wallet':
    case 'vi-cua-toi':
      return query.tab === 'affiliate'
        ? ({ pathname: '/buyer/wallet', params: { tab: 'affiliate' } } as Href)
        : ('/buyer/wallet' as Href)
    case 'ke-hoach-an-uong':
    case 'meal-plan':
    case 'meal-planner':
    case 'thuc-don':
      return '/buyer/meal-plan' as Href
    case 'health-profile':
      return '/buyer/health-profile' as Href
    case 'notifications':
    case 'thong-bao':
      return '/buyer/notifications' as Href
    case 'doi-mat-khau':
    case 'change-password':
      return '/buyer/password' as Href
    case 'profile':
    case 'tai-khoan':
      if (query.tab === 'orders') return hasId(query.orderId) ? orderRoute(query.orderId) : '/buyer/orders'
      if (query.tab === 'address' || query.tab === 'addresses' || query.tab === 'dia-chi') return '/buyer/addresses'
      if (query.tab === 'wallet') return '/buyer/wallet' as Href
      if (query.tab === 'health' || query.tab === 'dinh-duong' || query.tab === 'suc-khoe') {
        return '/buyer/health-profile' as Href
      }
      if (query.tab === 'notifications' || query.tab === 'thong-bao') return '/buyer/notifications' as Href
      if (query.tab === 'account') return '/buyer/profile' as Href
      return '/buyer/account'
    case 'san-pham':
      return hasId(second) ? { pathname: '/buyer/product/[id]', params: { id: second } } : '/buyer/fresh'
    case 'nong-san-tuoi':
      return '/buyer/fresh'
    case 'combo-tui-mu':
      return '/buyer/combos'
    case 'combo':
      return hasId(second)
        ? ({ pathname: '/buyer/combo/[id]', params: { id: second, kind: 'BUILD_COMBO' } } as Href)
        : '/buyer/combos'
    case 'mystery-box':
    case 'tui-mu':
      return hasId(second)
        ? ({ pathname: '/buyer/combo/[id]', params: { id: second, kind: 'MYSTERY_BOX' } } as Href)
        : '/buyer/combos'
    case 'my-vouchers':
    case 'kho-voucher':
    case 'voucher-cua-toi':
      return '/buyer/vouchers'
    case 'cua-hang':
      return hasId(second) ? { pathname: '/buyer/shop/[id]', params: { id: second } } : null
    case 'cau-chuyen-nong-dan':
    case 'stories':
      return hasId(second)
        ? ({ pathname: '/buyer/story/[id]', params: { id: second } } as Href)
        : '/buyer/stories'
    default:
      return null
  }
}

function shopRoute(first: string | undefined, second: string | undefined, query: Record<string, string>): Href | null {
  if (first === 'tai-khoan' || first === 'profile') return '/shop/account'
  if (first === 'my-wallet' || first === 'wallet' || first === 'vi-cua-toi') return '/shop/wallet' as Href
  if (first === 'chien-dich' || first === 'campaigns') {
    return hasId(second)
      ? ({ pathname: '/shop/campaign/[id]', params: { id: second } } as Href)
      : ('/shop/campaigns' as Href)
  }
  if (first !== 'shop') return null
  switch (query.tab) {
    case undefined:
    case 'overview':
      return '/shop'
    case 'products':
      if (query.action === 'add') return '/shop/product/new'
      if (query.action === 'blindbox') return { pathname: '/shop/bundle', params: { kind: 'MYSTERY_BOX' } }
      if (query.action === 'combo') return { pathname: '/shop/bundle', params: { kind: 'COMBO' } }
      return '/shop/products'
    case 'orders':
      return '/shop/orders'
    case 'campaigns':
      return '/shop/campaigns' as Href
    case 'wallet':
      return '/shop/wallet' as Href
    case 'disputes':
      return '/shop/disputes' as Href
    case 'reviews':
      return '/shop/reviews' as Href
    case 'notifications':
      return '/shop/notifications' as Href
    case 'vouchers':
      return query.action === 'add' ? ('/shop/voucher-new' as Href) : '/shop/vouchers'
    case 'blogs':
      return query.action === 'add' ? ('/shop/blog-editor' as Href) : '/shop/blogs'
    case 'profile':
      return '/shop/profile-edit'
    case 'messages':
      return '/shop/chat' as Href
    default:
      return null
  }
}

function shipperRoute(first: string | undefined, query: Record<string, string>): Href | null {
  if (first === 'tai-khoan' || first === 'profile') return '/shipper/account'
  if (first === 'my-wallet' || first === 'wallet' || first === 'vi-cua-toi') return '/shipper/wallet' as Href
  if (first === 'chien-dich' || first === 'campaigns') return '/shipper/campaign-orders' as Href
  if (first !== 'shipper') return null
  switch (query.tab) {
    case undefined:
    case 'new':
      return '/shipper'
    case 'delivering':
      return '/shipper/delivering'
    case 'earnings':
      return '/shipper/earnings' as Href
    case 'campaigns':
      return '/shipper/campaign-orders' as Href
    case 'campaign-map': {
      const mapParams: Record<string, string> = {}
      if (query.mode) mapParams.mode = query.mode
      if (query.tripId) mapParams.tripId = query.tripId
      if (query.orderId) mapParams.orderId = query.orderId
      if (Object.keys(mapParams).length > 0) {
        return { pathname: '/shipper/campaign-map', params: mapParams } as Href
      }
      return '/shipper/campaign-orders' as Href
    }
    case 'wallet':
      return '/shipper/wallet' as Href
    case 'verification':
      return '/shipper/verification' as Href
    case 'support':
      return '/shipper/support' as Href
    case 'settings':
      return '/shipper/settings' as Href
    case 'notifications':
      return '/shipper/notifications' as Href
    case 'profile':
      return '/shipper/account'
    default:
      return null
  }
}

/**
 * BE trả URL của web (/cart, /shop?tab=products...), đổi sang route của vai trò đang đăng nhập.
 * Trả null khi app chưa có màn tương ứng hoặc URL dành cho vai trò khác.
 */
export function resolveChatbotRoute(url: string | null | undefined, role: ChatbotRole): Href | null {
  if (!url || !url.startsWith('/')) return null
  const { path, query } = parseUrl(url)
  const [, first, second] = path.split('/')
  if (first === 'tin-nhan' || first === 'messages' || first === 'chat') return messagesRoute[role]
  if (role === 'shop') return shopRoute(first, second, query)
  if (role === 'shipper') return shipperRoute(first, query)
  return buyerRoute(first, second, query)
}

export function resolveChatbotRouteByKey(
  routeKey: string | undefined,
  fallbackUrl: string | null | undefined,
  role: ChatbotRole,
): Href | null {
  switch (routeKey) {
    case 'CAMPAIGNS':
      return role === 'shop' ? ('/shop/campaigns' as Href) : role === 'shipper' ? ('/shipper/campaign-orders' as Href) : ('/buyer/campaigns' as Href)
    case 'PRE_ORDERS':
      return role === 'buyer' ? ('/buyer/pre-orders' as Href) : null
    case 'WALLET':
      if (role === 'shop') return '/shop/wallet' as Href
      if (role === 'shipper') return '/shipper/wallet' as Href
      if (fallbackUrl && parseUrl(fallbackUrl).query.tab === 'affiliate') {
        return { pathname: '/buyer/wallet', params: { tab: 'affiliate' } } as Href
      }
      return '/buyer/wallet' as Href
    case 'RETURNS':
      return role === 'shop' ? ('/shop/disputes' as Href) : role === 'buyer' ? '/buyer/orders' : null
    case 'SHOP_ORDERS':
      return role === 'shop' ? '/shop/orders' : null
    case 'SHOP_PRODUCTS':
      return role === 'shop' ? (resolveChatbotRoute(fallbackUrl, role) ?? '/shop/products') : null
    case 'SHOP_DISPUTES':
      return role === 'shop' ? ('/shop/disputes' as Href) : null
    case 'SHOP_CAMPAIGNS':
      return role === 'shop' ? ('/shop/campaigns' as Href) : null
    case 'SHIPPER_NEW':
      return role === 'shipper' ? '/shipper' : null
    case 'SHIPPER_DELIVERING':
      return role === 'shipper' ? '/shipper/delivering' : null
    case 'SHIPPER_CAMPAIGN_ORDERS':
      return role === 'shipper' ? ('/shipper/campaign-orders' as Href) : null
    case 'SHIPPER_CAMPAIGN_MAP': {
      if (role !== 'shipper') return null
      if (fallbackUrl) {
        const { query } = parseUrl(fallbackUrl)
        if (query.mode || query.tripId || query.orderId) {
          const mapParams: Record<string, string> = {}
          if (query.mode) mapParams.mode = query.mode
          if (query.tripId) mapParams.tripId = query.tripId
          if (query.orderId) mapParams.orderId = query.orderId
          return { pathname: '/shipper/campaign-map', params: mapParams } as Href
        }
      }
      return '/shipper/campaign-orders' as Href
    }
    default:
      return resolveChatbotRoute(fallbackUrl, role)
  }
}

/** Màn chi tiết của một món. */
export function itemDetailRoute(item: Pick<AiItemOption, 'itemType' | 'itemId'>): Href {
  const id = String(item.itemId)
  if (item.itemType === 'PRODUCT') return { pathname: '/buyer/product/[id]', params: { id } }
  return {
    pathname: '/buyer/combo/[id]',
    params: { id, kind: item.itemType === 'MYSTERY_BOX' ? 'MYSTERY_BOX' : 'BUILD_COMBO' },
  }
}

/** Nút chính của thẻ theo dõi đơn: đơn đang giao mở bản đồ, còn lại mở chi tiết đơn. */
export function orderTrackingAction(orderId: number, status?: string): { label: string; href: Href } {
  const id = String(orderId)
  const detail: Href = { pathname: '/buyer/order/[id]', params: { id } }
  switch (status) {
    case 'SHIPPING':
    case 'PICKED_UP':
      return { label: 'Theo dõi hành trình Shipper', href: { pathname: '/buyer/tracking/[id]', params: { id } } }
    case 'PENDING':
      return { label: 'Xem đơn hàng chờ xác nhận', href: detail }
    case 'CONFIRMED':
    case 'READY':
      return { label: 'Xem đơn hàng đang đóng gói', href: detail }
    case 'AWAITING_PAYMENT':
      return { label: 'Thanh toán đơn hàng ngay', href: detail }
    case 'COMPLETED':
    case 'DELIVERED':
      return { label: 'Xem chi tiết đơn đã giao', href: detail }
    case 'CANCELLED':
      return { label: 'Xem chi tiết đơn đã hủy', href: detail }
    default:
      return { label: 'Xem chi tiết đơn hàng', href: detail }
  }
}
