import { parseCursorPage } from '../src/utils/cursor-page';

describe('parseCursorPage', () => {
  it('normalizes cursor page payloads', () => {
    expect(
      parseCursorPage<{ id: number }>({
        items: [{ id: 1 }],
        has_more: true,
        next_cursor: 1,
      })
    ).toEqual({
      items: [{ id: 1 }],
      has_more: true,
      next_cursor: 1,
    });
  });

  it('accepts legacy array responses', () => {
    expect(parseCursorPage([{ id: 2 }])).toEqual({
      items: [{ id: 2 }],
      has_more: false,
      next_cursor: null,
    });
  });
});
