import { stompBrokerUrl } from '@/features/tracking/utils/trackingRules'
import {
  ENV,
  normalizeApiUrl,
  normalizeWebUrl,
  setRuntimeServerOverride,
} from './env'

describe('env runtime server override', () => {
  afterEach(() => {
    setRuntimeServerOverride({ apiUrl: null, webUrl: null })
  })

  it('chuẩn hoá URL BE và tự thêm /api nếu thiếu', () => {
    expect(normalizeApiUrl('http://192.168.1.15:8080')).toBe('http://192.168.1.15:8080/api')
    expect(normalizeApiUrl('http://192.168.1.15:8080/')).toBe('http://192.168.1.15:8080/api')
    expect(normalizeApiUrl('http://192.168.1.15:8080/api/')).toBe('http://192.168.1.15:8080/api')
    expect(normalizeApiUrl('https://api.capnong.vn/api/v1/')).toBe('https://api.capnong.vn/api/v1')
  })

  it('báo lỗi nếu URL không có giao thức http/https', () => {
    expect(() => normalizeApiUrl('192.168.1.15:8080')).toThrow()
    expect(() => normalizeWebUrl('capnong.vn')).toThrow()
  })

  it('cho phép ghi đè runtime API_URL, API_ORIGIN, WEB_URL và cập nhật WebSocket', () => {
    setRuntimeServerOverride({
      apiUrl: 'http://192.168.1.99:8080',
      webUrl: 'https://staging.capnong.vn/',
    })

    expect(ENV.API_URL).toBe('http://192.168.1.99:8080/api')
    expect(ENV.API_ORIGIN).toBe('http://192.168.1.99:8080')
    expect(ENV.WEB_URL).toBe('https://staging.capnong.vn')
    expect(stompBrokerUrl(ENV.API_URL)).toBe('ws://192.168.1.99:8080/api/ws/websocket')

    setRuntimeServerOverride({ apiUrl: null, webUrl: null })
    expect(ENV.API_URL).toBe(ENV.DEFAULT_API_URL)
    expect(ENV.WEB_URL).toBe(ENV.DEFAULT_WEB_URL)
  })
})
