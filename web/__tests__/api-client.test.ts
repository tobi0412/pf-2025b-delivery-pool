import { vi } from 'vitest'
import { apiFetch } from '@/lib/api-client'

const getSupabaseBrowserClient = vi.fn()
const getSupabaseSession = vi.fn()
const refreshSupabaseSession = vi.fn()

vi.mock('@/lib/supabase/client', () => ({
  getSupabaseBrowserClient: () => getSupabaseBrowserClient(),
  getSupabaseSession: (...args: unknown[]) => getSupabaseSession(...args),
  refreshSupabaseSession: (...args: unknown[]) => refreshSupabaseSession(...args),
}))

describe('apiFetch', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
    getSupabaseBrowserClient.mockReset()
    getSupabaseSession.mockReset()
    refreshSupabaseSession.mockReset()
  })

  it('lanza si no hay sesión', async () => {
    getSupabaseBrowserClient.mockReturnValue({})
    getSupabaseSession.mockResolvedValue(null)

    await expect(apiFetch('/api/test')).rejects.toThrow('Sesion no autenticada')
  })

  it('envía Authorization y devuelve response', async () => {
    const client = {}
    getSupabaseBrowserClient.mockReturnValue(client)
    getSupabaseSession.mockResolvedValue({ access_token: 'token-1' })
    fetchMock.mockResolvedValue(new Response('ok', { status: 200 }))

    const res = await apiFetch('/api/test', { method: 'GET' }, { baseUrl: 'http://localhost:8080' })

    expect(res.status).toBe(200)
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:8080/api/test',
      expect.objectContaining({
        method: 'GET',
      }),
    )
    const headers = fetchMock.mock.calls[0][1].headers as Headers
    expect(headers.get('Authorization')).toBe('Bearer token-1')
  })

  it('reintenta con token refrescado tras 401', async () => {
    const client = {}
    getSupabaseBrowserClient.mockReturnValue(client)
    getSupabaseSession.mockResolvedValue({ access_token: 'old-token' })
    refreshSupabaseSession.mockResolvedValue({ access_token: 'new-token' })
    fetchMock
      .mockResolvedValueOnce(new Response('unauthorized', { status: 401 }))
      .mockResolvedValueOnce(new Response('ok', { status: 200 }))

    const res = await apiFetch('/api/test', {}, { baseUrl: '' })

    expect(res.status).toBe(200)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const secondHeaders = fetchMock.mock.calls[1][1].headers as Headers
    expect(secondHeaders.get('Authorization')).toBe('Bearer new-token')
  })

  it('no reintenta si refresh devuelve el mismo token', async () => {
    const client = {}
    getSupabaseBrowserClient.mockReturnValue(client)
    getSupabaseSession.mockResolvedValue({ access_token: 'same-token' })
    refreshSupabaseSession.mockResolvedValue({ access_token: 'same-token' })
    fetchMock.mockResolvedValue(new Response('unauthorized', { status: 401 }))

    const res = await apiFetch('/api/test', {}, { baseUrl: '' })

    expect(res.status).toBe(401)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('deduplica GET in-flight al mismo path', async () => {
    const client = {}
    getSupabaseBrowserClient.mockReturnValue(client)
    getSupabaseSession.mockResolvedValue({ access_token: 'token-1' })
    let resolveFetch: (value: Response) => void = () => {}
    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve
        }),
    )

    const p1 = apiFetch('/api/orders', {}, { baseUrl: 'http://localhost:8080' })
    const p2 = apiFetch('/api/orders', {}, { baseUrl: 'http://localhost:8080' })
    // Dejar que la sesión resuelva y se dispare el fetch compartido.
    await Promise.resolve()
    await Promise.resolve()
    expect(fetchMock).toHaveBeenCalledTimes(1)

    resolveFetch(new Response(JSON.stringify([{ id: 1 }]), { status: 200 }))
    const [r1, r2] = await Promise.all([p1, p2])
    expect(r1.status).toBe(200)
    expect(r2.status).toBe(200)
    expect(await r1.json()).toEqual([{ id: 1 }])
    expect(await r2.json()).toEqual([{ id: 1 }])
  })
})
