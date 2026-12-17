import { getMobileRoleUiConfig } from './roleChatbotConfig'

describe('Mobile roleChatbotConfig', () => {
  it('tách biệt tiêu đề, badge và gợi ý cho buyer, shop, shipper', () => {
    const buyer = getMobileRoleUiConfig('buyer')
    const shop = getMobileRoleUiConfig('shop')
    const shipper = getMobileRoleUiConfig('shipper')

    expect(buyer.roleBadge).toBe('Khách hàng')
    expect(shop.roleBadge).toBe('Nhà vườn')
    expect(shipper.roleBadge).toBe('Tài xế')

    expect(buyer.suggestions.some((s) => s.id === 'b_camp')).toBe(true)
    expect(shop.suggestions.some((s) => s.id === 's_camp')).toBe(true)
    expect(shipper.suggestions.some((s) => s.id === 'd_guard')).toBe(true)

    expect(shop.suggestions.some((s) => s.prompt.includes('thực đơn'))).toBe(false)
    expect(shipper.suggestions.some((s) => s.prompt.includes('thực đơn'))).toBe(false)
  })
})
