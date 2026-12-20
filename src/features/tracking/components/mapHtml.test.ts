// Key giả mô phỏng secret CI dán thừa dòng trống và có dấu nháy: trước đây làm script bản đồ lỗi cú pháp.
jest.mock('@/utils/env', () => ({
  ENV: { GOOGLE_MAPS_API_KEY: "AIza'test\"key\n" },
}))

import { CAMPAIGN_MAP_HTML } from './campaignMapHtml'
import { MAP_HTML } from './mapHtml'

/** Lấy nội dung từng thẻ <script> trong trang. */
function scriptsOf(html: string): string[] {
  return html
    .split('<script>')
    .slice(1)
    .map((part) => part.split('</script>')[0])
}

describe.each([
  ['MAP_HTML', MAP_HTML],
  ['CAMPAIGN_MAP_HTML', CAMPAIGN_MAP_HTML],
])('%s', (_name, html) => {
  it('mọi thẻ <script> đều parse được dù key có xuống dòng và dấu nháy', () => {
    const scripts = scriptsOf(html)
    expect(scripts.length).toBe(3)
    for (const body of scripts) {
      expect(() => new Function(body)).not.toThrow()
    }
  })

  it('window.onerror nằm ở thẻ script đầu tiên, trước Leaflet', () => {
    const [first, second] = scriptsOf(html)
    expect(first).toContain('window.onerror')
    expect(second).toContain('Leaflet')
  })

  it('key được chèn dưới dạng literal JSON', () => {
    expect(html).toContain('var gKey = "AIza\'test\\"key\\n";')
  })
})
