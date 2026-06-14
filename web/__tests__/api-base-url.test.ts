import { getServerApiBaseUrl, resolveClientApiBaseUrl } from '@/lib/api-base-url'

describe('resolveClientApiBaseUrl', () => {
  const env = process.env

  beforeEach(() => {
    process.env = { ...env }
    delete process.env.NEXT_PUBLIC_API_URL
  })

  afterAll(() => {
    process.env = env
  })

  it('usa explicit cuando se provee', () => {
    expect(resolveClientApiBaseUrl('https://api.example.com/')).toBe('https://api.example.com')
  })

  it('en servidor sin candidato usa localhost', () => {
    const originalWindow = global.window
    // @ts-expect-error simulate SSR
    delete global.window
    expect(resolveClientApiBaseUrl()).toBe('http://localhost:8080')
    global.window = originalWindow
  })

  it('en producción ignora localhost en candidato', () => {
    Object.defineProperty(window, 'location', {
      value: { hostname: 'app.example.com' },
      configurable: true,
    })
    expect(resolveClientApiBaseUrl('http://localhost:8080')).toBe('')
  })

  it('en local permite localhost', () => {
    Object.defineProperty(window, 'location', {
      value: { hostname: 'localhost' },
      configurable: true,
    })
    process.env.NEXT_PUBLIC_API_URL = 'http://localhost:8080'
    expect(resolveClientApiBaseUrl()).toBe('http://localhost:8080')
  })
})

describe('getServerApiBaseUrl', () => {
  const env = process.env

  beforeEach(() => {
    process.env = { ...env }
  })

  afterAll(() => {
    process.env = env
  })

  it('prioriza RUNTIME_API_BASE_URL', () => {
    process.env.RUNTIME_API_BASE_URL = 'https://runtime.api/'
    expect(getServerApiBaseUrl()).toBe('https://runtime.api')
  })

  it('fallback a localhost', () => {
    delete process.env.RUNTIME_API_BASE_URL
    delete process.env.API_URL
    delete process.env.NEXT_PUBLIC_API_URL
    expect(getServerApiBaseUrl()).toBe('http://localhost:8080')
  })
})
