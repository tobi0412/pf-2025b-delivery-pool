import {
  clearPendingBusiness,
  PENDING_BUSINESS_STORAGE_KEY,
  readPendingBusiness,
  writePendingBusiness,
} from '@/lib/pending-business-storage'

describe('pending-business-storage', () => {
  beforeEach(() => {
    sessionStorage.clear()
  })

  it('write y read roundtrip', () => {
    const payload = { name: 'Cafe', address: 'Calle 1', phone: '1112345678' }
    writePendingBusiness(payload)
    expect(readPendingBusiness()).toEqual(payload)
  })

  it('clear elimina datos', () => {
    writePendingBusiness({ name: 'Cafe', address: 'Calle 1', phone: '1112345678' })
    clearPendingBusiness()
    expect(sessionStorage.getItem(PENDING_BUSINESS_STORAGE_KEY)).toBeNull()
    expect(readPendingBusiness()).toBeNull()
  })

  it('read devuelve null para JSON inválido', () => {
    sessionStorage.setItem(PENDING_BUSINESS_STORAGE_KEY, '{bad')
    expect(readPendingBusiness()).toBeNull()
    expect(sessionStorage.getItem(PENDING_BUSINESS_STORAGE_KEY)).toBeNull()
  })

  it('read devuelve null si faltan campos requeridos', () => {
    sessionStorage.setItem(PENDING_BUSINESS_STORAGE_KEY, JSON.stringify({ name: 'x' }))
    expect(readPendingBusiness()).toBeNull()
  })
})
