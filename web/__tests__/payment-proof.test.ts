import { hasUploadedProof } from '@/lib/payment-proof'

describe('hasUploadedProof', () => {
  it('devuelve true cuando has_proof es true', () => {
    expect(hasUploadedProof({ has_proof: true })).toBe(true)
  })

  it('devuelve false para null o sin comprobante', () => {
    expect(hasUploadedProof(null)).toBe(false)
    expect(hasUploadedProof({ has_proof: false })).toBe(false)
    expect(hasUploadedProof(undefined)).toBe(false)
  })
})
