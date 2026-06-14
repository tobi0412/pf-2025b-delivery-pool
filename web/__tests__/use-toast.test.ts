import { reducer } from '@/hooks/use-toast'

describe('use-toast reducer', () => {
  const baseToast = {
    id: '1',
    open: true,
    title: 'Test',
  }

  it('ADD_TOAST agrega toast respetando límite', () => {
    const state = reducer({ toasts: [] }, { type: 'ADD_TOAST', toast: baseToast })
    expect(state.toasts).toHaveLength(1)
    expect(state.toasts[0].title).toBe('Test')
  })

  it('UPDATE_TOAST actualiza por id', () => {
    const state = reducer(
      { toasts: [baseToast] },
      { type: 'UPDATE_TOAST', toast: { id: '1', title: 'Updated' } },
    )
    expect(state.toasts[0].title).toBe('Updated')
  })

  it('DISMISS_TOAST marca open false', () => {
    const state = reducer({ toasts: [baseToast] }, { type: 'DISMISS_TOAST', toastId: '1' })
    expect(state.toasts[0].open).toBe(false)
  })

  it('REMOVE_TOAST elimina toast', () => {
    const allRemoved = reducer({ toasts: [baseToast] }, { type: 'REMOVE_TOAST' })
    expect(allRemoved.toasts).toEqual([])

    const oneRemoved = reducer(
      { toasts: [baseToast, { ...baseToast, id: '2' }] },
      { type: 'REMOVE_TOAST', toastId: '1' },
    )
    expect(oneRemoved.toasts).toHaveLength(1)
    expect(oneRemoved.toasts[0].id).toBe('2')
  })
})
