import { toJsStringLiteral } from './htmlEmbed'

describe('toJsStringLiteral', () => {
  it('chuỗi rỗng hoặc thiếu thành literal rỗng', () => {
    expect(toJsStringLiteral('')).toBe('""')
    expect(toJsStringLiteral(undefined)).toBe('""')
    expect(toJsStringLiteral(null)).toBe('""')
  })

  it('giữ nguyên giá trị sau khi parse lại, kể cả xuống dòng và dấu nháy', () => {
    const raw = "AIza'abc\"def\r\n"
    const literal = toJsStringLiteral(raw)
    expect(literal).not.toMatch(/[\r\n]/)
    expect(new Function(`return ${literal}`)()).toBe(raw)
  })

  it('không thể đóng sớm thẻ </script>', () => {
    const literal = toJsStringLiteral('</script><script>alert(1)</script>')
    expect(literal).not.toContain('</script')
    expect(new Function(`return ${literal}`)()).toBe('</script><script>alert(1)</script>')
  })
})
