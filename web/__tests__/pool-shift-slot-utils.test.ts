import {
  dayLabel,
  defaultSlotForm,
  exceptionToFormState,
  formatDaysSummary,
  formatTime,
  formatTimeForInput,
  groupToFormState,
  groupWeeklyShiftSlots,
  isShiftSlotActive,
  parseApiError,
  weeklyGroupId,
  type ShiftSlotRow,
  type WeeklySlotGroup,
} from '@/lib/pool-shift-slot-utils'

const baseSlot = (partial: Partial<ShiftSlotRow> & Pick<ShiftSlotRow, 'id'>): ShiftSlotRow => ({
  pool_id: 1,
  day_of_week: 'MONDAY',
  local_date: null,
  start_time: '12:00:00',
  end_time: '14:00:00',
  label: null,
  max_motorcycles: 2,
  active: true,
  ...partial,
})

describe('pool-shift-slot-utils', () => {
  it('dayLabel traduce días', () => {
    expect(dayLabel('MONDAY')).toBe('Lunes')
    expect(dayLabel(null)).toBe('—')
    expect(dayLabel('UNKNOWN')).toBe('UNKNOWN')
  })

  it('formatDaysSummary resume rangos', () => {
    expect(formatDaysSummary(['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'])).toBe('Lun–Vie')
    expect(formatDaysSummary(['SATURDAY', 'SUNDAY'])).toBe('Sáb–Dom')
    expect(
      formatDaysSummary([
        'MONDAY',
        'TUESDAY',
        'WEDNESDAY',
        'THURSDAY',
        'FRIDAY',
        'SATURDAY',
        'SUNDAY',
      ]),
    ).toBe('Todos los días')
  })

  it('formatTime trunca a HH:MM', () => {
    expect(formatTime('12:30:00')).toBe('12:30')
    expect(formatTimeForInput('09:00:00')).toBe('09:00')
  })

  it('groupWeeklyShiftSlots agrupa por horario', () => {
    const slots = [
      baseSlot({ id: 1, day_of_week: 'MONDAY' }),
      baseSlot({ id: 2, day_of_week: 'TUESDAY' }),
    ]
    const groups = groupWeeklyShiftSlots(slots)
    expect(groups).toHaveLength(1)
    expect(groups[0].slots).toHaveLength(2)
    expect(weeklyGroupId(groups[0])).toBe(1)
  })

  it('groupToFormState y exceptionToFormState', () => {
    const group: WeeklySlotGroup = {
      id: 1,
      start_time: '12:00:00',
      end_time: '14:00:00',
      label: 'Almuerzo',
      max_motorcycles: 3,
      active: true,
      slots: [baseSlot({ id: 1, day_of_week: 'FRIDAY' })],
    }
    expect(groupToFormState(group).days).toEqual(['FRIDAY'])
    const exception = baseSlot({ id: 5, day_of_week: null, local_date: '2026-06-15' })
    expect(exceptionToFormState(exception).localDate).toBe('2026-06-15')
  })

  it('isShiftSlotActive y defaultSlotForm', () => {
    expect(isShiftSlotActive(baseSlot({ id: 1, active: true }))).toBe(true)
    expect(defaultSlotForm().start).toBe('12:00')
  })

  it('parseApiError extrae mensaje JSON o texto', async () => {
    const jsonRes = new Response(JSON.stringify({ message: 'Error custom' }), { status: 400 })
    expect(await parseApiError(jsonRes, 'fallback')).toBe('Error custom')

    const textRes = new Response('plain error', { status: 500 })
    expect(await parseApiError(textRes, 'fallback')).toBe('plain error')

    const emptyRes = new Response('', { status: 500 })
    expect(await parseApiError(emptyRes, 'fallback')).toBe('fallback')
  })
})
