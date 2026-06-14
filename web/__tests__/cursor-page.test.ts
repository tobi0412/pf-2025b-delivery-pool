import { appendCursorPage, parseCursorPage } from '@/lib/cursor-page'

describe('parseCursorPage', () => {
  it('normalizes cursor page payloads', () => {
    expect(
      parseCursorPage<{ id: number }>({
        items: [{ id: 1 }],
        has_more: true,
        next_cursor: 1,
      }),
    ).toEqual({
      items: [{ id: 1 }],
      has_more: true,
      next_cursor: 1,
    })
  })

  it('accepts legacy array responses', () => {
    expect(parseCursorPage([{ id: 2 }])).toEqual({
      items: [{ id: 2 }],
      has_more: false,
      next_cursor: null,
    })
  })

  it('returns empty page for invalid payloads', () => {
    expect(parseCursorPage(null)).toEqual({
      items: [],
      has_more: false,
      next_cursor: null,
    })
  })
})

describe('appendCursorPage', () => {
  it('appends only unseen items', () => {
    const current = [{ id: 1 }]
    const page = { items: [{ id: 1 }, { id: 2 }], has_more: false, next_cursor: null }
    expect(appendCursorPage(current, page)).toEqual([{ id: 1 }, { id: 2 }])
  })
})
