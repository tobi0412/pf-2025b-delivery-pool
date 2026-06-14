import { vi } from 'vitest'
import {
  createJoinRequest,
  discoverPools,
  formatDiscoveryDistance,
  listPoolJoinRequests,
  resolveJoinRequest,
} from '@/lib/pool-discovery-api'

describe('formatDiscoveryDistance', () => {
  it('formatea metros y kilómetros', () => {
    expect(formatDiscoveryDistance(500)).toBe('500 m')
    expect(formatDiscoveryDistance(1500)).toBe('1.5 km')
  })
})

describe('pool-discovery-api', () => {
  const authFetch = vi.fn()

  beforeEach(() => {
    authFetch.mockReset()
  })

  it('discoverPools sin business_id', async () => {
    authFetch.mockResolvedValue(new Response(JSON.stringify([{ pool_id: 1 }]), { status: 200 }))
    const pools = await discoverPools(authFetch)
    expect(pools).toEqual([{ pool_id: 1 }])
    expect(authFetch).toHaveBeenCalledWith('/api/pools/discover/me')
  })

  it('discoverPools con business_id', async () => {
    authFetch.mockResolvedValue(new Response('[]', { status: 200 }))
    await discoverPools(authFetch, 5)
    expect(authFetch).toHaveBeenCalledWith('/api/pools/discover/me?business_id=5')
  })

  it('discoverPools lanza en error', async () => {
    authFetch.mockResolvedValue(new Response('fail', { status: 500 }))
    await expect(discoverPools(authFetch)).rejects.toThrow('fail')
  })

  it('createJoinRequest POST', async () => {
    const body = { terms_version: 'v1', terms_accepted: true }
    authFetch.mockResolvedValue(new Response(JSON.stringify({ id: 1 }), { status: 200 }))
    const req = await createJoinRequest(authFetch, 2, body)
    expect(req).toEqual({ id: 1 })
  })

  it('listPoolJoinRequests GET', async () => {
    authFetch.mockResolvedValue(new Response('[]', { status: 200 }))
    await listPoolJoinRequests(authFetch, 3)
    expect(authFetch).toHaveBeenCalledWith('/api/pools/3/join-requests')
  })

  it('resolveJoinRequest PATCH', async () => {
    authFetch.mockResolvedValue(new Response(JSON.stringify({ id: 9 }), { status: 200 }))
    const req = await resolveJoinRequest(authFetch, 1, 9, { status: 'APPROVED' })
    expect(req).toEqual({ id: 9 })
  })
})
