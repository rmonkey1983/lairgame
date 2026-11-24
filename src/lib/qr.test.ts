import { describe, expect, it } from 'vitest'
import { qrMatrix } from './qr'

describe('qrMatrix', () => {
  it('grows with the text and keeps the three finder patterns', () => {
    const small = qrMatrix('https://a.it/play/T1')
    const large = qrMatrix(`https://a.it/play/${'X'.repeat(120)}`)
    expect(small.length).toBe(25)
    expect(large.length).toBeGreaterThan(small.length)
    for (const m of [small, large]) {
      const n = m.length
      for (const [r, c] of [[0, 0], [0, n - 7], [n - 7, 0]]) expect(m.slice(r, r + 7).map((row) => row.slice(c, c + 7).map((v) => (v ? 1 : 0)).join(''))).toEqual(['1111111', '1000001', '1011101', '1011101', '1011101', '1000001', '1111111'])
    }
  })
  it('refuses text that does not fit', () => { expect(() => qrMatrix('x'.repeat(400))).toThrow('QR_TEXT_TOO_LONG') })
})
