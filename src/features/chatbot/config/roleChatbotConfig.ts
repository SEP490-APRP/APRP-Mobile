import type { ChatbotConfigResponse, ChatbotSuggestionItem } from '@/services/chatbot.types'
import type { ChatbotRole } from '../utils/chatbotNavigation'

export interface MobileRoleChatbotUiConfig {
  role: ChatbotRole
  assistantTitle: string
  assistantSubtitle: string
  roleBadge: string
  welcomeMessage: string
  inputPlaceholder: string
  suggestions: ChatbotSuggestionItem[]
}

const DEFAULT_MOBILE_CONFIG: Record<ChatbotRole, Omit<MobileRoleChatbotUiConfig, 'role'>> = {
  buyer: {
    assistantTitle: 'Trợ Lý Đi Chợ',
    assistantSubtitle: 'Nông sản sạch, Chiến dịch & Đơn hàng',
    roleBadge: 'Khách hàng',
    welcomeMessage:
      'Chào bạn! Mình là **Trợ lý Đi Chợ CapNong**.\n\nMình có thể hỗ trợ bạn:\n- 🔥 Xem **Chiến dịch giải cứu đang mở** & tra **đơn đặt trước**\n- 🛵 Tra cứu đơn hàng thường & chính sách đổi trả 24h\n- 💰 Kiểm tra **Ví CapNong** & hoa hồng **tiếp thị liên kết 2%**\n- 🥗 Tư vấn theo **Hồ sơ sức khỏe** & săn Voucher',
    inputPlaceholder: 'Tìm nông sản, tra đơn, xem chiến dịch, ví hoặc thực đơn...',
    suggestions: [
      { id: 'b_camp', label: '🔥 Chiến dịch đang mở', prompt: 'Chiến dịch giải cứu nào đang mở?' },
      { id: 'b_pre', label: '📦 Đơn chiến dịch', prompt: 'Kiểm tra đơn đặt trước chiến dịch của tôi' },
      { id: 'b_order', label: '🛵 Tra đơn hàng', prompt: 'Kiểm tra đơn hàng của tôi' },
      { id: 'b_wallet', label: '💰 Ví & Affiliate', prompt: 'Kiểm tra số dư ví CapNong và hoa hồng tiếp thị liên kết' },
      { id: 'b_voucher', label: '🎟️ Săn Voucher', prompt: 'Hôm nay có mã giảm giá hay freeship nào không?' },
      { id: 'b_meal', label: '🥗 Thực đơn sức khỏe', prompt: 'Tư vấn thực đơn theo hồ sơ sức khỏe của tôi' },
      { id: 'b_flash', label: '⚡ Giải cứu gấp', prompt: 'Có nông sản nào đang giảm giá sốc hôm nay không?' },
      { id: 'b_return', label: '🔄 Đổi trả 24h', prompt: 'Hướng dẫn đổi trả hàng bị dập hỏng' },
    ],
  },
  shop: {
    assistantTitle: 'Trợ Lý Nhà Vườn',
    assistantSubtitle: 'Đơn hàng, Kho & Chiến dịch giải cứu',
    roleBadge: 'Nhà vườn',
    welcomeMessage:
      'Chào nhà vườn! Mình là **Trợ lý Nhà Vườn CapNong**.\n\nMình giúp bạn kiểm tra nhanh **việc cần xử lý hôm nay**, theo dõi **đợt kêu gọi & lô chiến dịch**, **hợp đồng chờ ký**, khiếu nại hoàn trả và **Ví doanh thu**.',
    inputPlaceholder: 'Hỏi việc cần làm, lô chiến dịch, hợp đồng hoặc ví shop...',
    suggestions: [
      { id: 's_todo', label: '📋 Việc cần làm hôm nay', prompt: 'Tóm tắt việc nhà vườn cần xử lý hôm nay' },
      { id: 's_camp', label: '🌾 Chiến dịch & Lô của tôi', prompt: 'Kiểm tra chiến dịch đang kêu gọi và các lô của tôi' },
      { id: 's_contract', label: '✍️ Hợp đồng chờ ký', prompt: 'Quy trình ký hợp đồng chiến dịch và đề xuất chiến dịch mới' },
      { id: 's_wallet', label: '💰 Ví & Chiết khấu', prompt: 'Kiểm tra ví nhà vườn và quy định chiết khấu sàn' },
      { id: 's_dispute', label: '⚖️ Xử lý khiếu nại', prompt: 'Hướng dẫn xử lý khiếu nại hoàn trả từ khách' },
      { id: 's_ai', label: '📦 Combo & Mô tả AI', prompt: 'Hướng dẫn tạo combo, túi mù và dùng AI viết mô tả sản phẩm' },
    ],
  },
  shipper: {
    assistantTitle: 'Trợ Lý Tài Xế',
    assistantSubtitle: 'Điều phối đơn, Chiến dịch & Ví COD',
    roleBadge: 'Tài xế',
    welcomeMessage:
      'Chào tài xế! Mình là **Trợ lý Tài Xế CapNong**.\n\nMình giúp bạn kiểm tra **nhiệm vụ hiện tại**, lý do **khóa nhận thêm đơn**, đơn sẵn sàng, **đơn chiến dịch tại Hub / chuyến xe giao Hub**, hạn mức cọc **COD** và quy trình xử lý sự cố.',
    inputPlaceholder: 'Hỏi nhiệm vụ hiện tại, chuyến xe Hub, khóa nhận đơn hoặc ví COD...',
    suggestions: [
      { id: 'd_todo', label: '🛵 Nhiệm vụ & Đơn sẵn sàng', prompt: 'Kiểm tra nhiệm vụ hiện tại và đơn sẵn sàng nhận' },
      { id: 'd_camp', label: '📦 Giao đơn chiến dịch Hub', prompt: 'Kiểm tra đơn đặt trước chiến dịch sẵn sàng giao từ Hub' },
      { id: 'd_guard', label: '🔒 Kiểm tra khóa nhận đơn', prompt: 'Tại sao tài khoản shipper của tôi bị khóa hoặc chưa nhận được đơn mới?' },
      { id: 'd_wallet', label: '💰 Ví & Cọc COD 3%', prompt: 'Kiểm tra ví shipper, tiền cọc COD và phí sàn 3%' },
      { id: 'd_fail', label: '↩️ Giao thất bại & Hoàn', prompt: 'Quy trình xử lý khi giao thất bại hoặc hoàn hàng về shop/hub' },
    ],
  },
}

export function getMobileRoleUiConfig(
  role: ChatbotRole,
  serverConfig?: ChatbotConfigResponse | null,
): MobileRoleChatbotUiConfig {
  const base = DEFAULT_MOBILE_CONFIG[role] || DEFAULT_MOBILE_CONFIG.buyer
  if (!serverConfig) {
    return { role, ...base }
  }
  return {
    role,
    assistantTitle: serverConfig.assistantTitle || base.assistantTitle,
    assistantSubtitle: serverConfig.assistantSubtitle || base.assistantSubtitle,
    roleBadge: serverConfig.roleBadge || base.roleBadge,
    welcomeMessage: serverConfig.welcomeMessage || base.welcomeMessage,
    inputPlaceholder: serverConfig.inputPlaceholder || base.inputPlaceholder,
    suggestions:
      serverConfig.suggestions && serverConfig.suggestions.length > 0
        ? serverConfig.suggestions
        : base.suggestions,
  }
}
