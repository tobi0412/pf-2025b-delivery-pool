import { htmlSafeJsonStringify } from '@/lib/html-safe-json'

describe('htmlSafeJsonStringify', () => {
  it('escapa caracteres que rompen script HTML', () => {
    const malicious = '</script><script>alert(1)</script>'
    const encoded = htmlSafeJsonStringify(malicious)
    expect(encoded).not.toContain('</script>')
    expect(encoded).toContain('\\u003c')
    expect(JSON.parse(encoded.replace(/\\u003c/g, '<').replace(/\\u003e/g, '>').replace(/\\u0026/g, '&'))).toBe(
      malicious
    )
  })

  it('serializa URLs normales', () => {
    expect(htmlSafeJsonStringify('https://api.example.com')).toBe('"https://api.example.com"')
  })
})
