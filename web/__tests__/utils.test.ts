import { cn } from '@/lib/utils'

describe('cn', () => {
  it('combina clases con tailwind-merge', () => {
    expect(cn('px-2', 'px-4')).toBe('px-4')
    expect(cn('text-red-500', false && 'hidden', 'font-bold')).toBe('text-red-500 font-bold')
  })
})
