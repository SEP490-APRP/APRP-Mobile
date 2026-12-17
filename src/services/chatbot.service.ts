import axiosInstance from '@/services/api/axiosInstance'
import type { ApiResponse } from '@/types'
import type {
  ChatbotConfigResponse,
  ChatbotMessageRequest,
  ChatbotMessageResponse,
  ChatHistoryItem,
} from './chatbot.types'

export * from './chatbot.types'

export const chatbotService = {
  /**
   * Lấy cấu hình trợ lý AI theo vai trò & phương tiện hiện tại
   */
  async getConfig(): Promise<ChatbotConfigResponse | null> {
    try {
      const res = await axiosInstance.get<ApiResponse<ChatbotConfigResponse>>('/chatbot/config')
      return res.data?.result || null
    } catch {
      return null
    }
  },

  /**
   * Gửi tin nhắn hoặc lựa chọn sản phẩm tới AI Chatbot Copilot (timeout 35s tránh lỗi 8s mặc định)
   */
  async sendMessage(req: ChatbotMessageRequest): Promise<ChatbotMessageResponse> {
    const res = await axiosInstance.post<ApiResponse<ChatbotMessageResponse>>(
      '/chatbot/message',
      {
        ...req,
        client: 'MOBILE',
      },
      { timeout: 35_000 },
    )
    if (!res.data?.result) {
      throw new Error(res.data?.message || 'Không nhận được phản hồi từ AI Copilot')
    }
    return res.data.result
  },

  /**
   * Lấy lịch sử hội thoại của người dùng đã đăng nhập
   */
  async getChatHistory(): Promise<ChatHistoryItem[]> {
    const res = await axiosInstance.get<ApiResponse<ChatHistoryItem[]>>('/chatbot/history')
    return res.data?.result || []
  },

  /**
   * Xóa lịch sử trò chuyện
   */
  async clearChatHistory(): Promise<void> {
    await axiosInstance.delete('/chatbot/history')
  },
}
