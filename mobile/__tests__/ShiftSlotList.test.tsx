import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import ShiftSlotList from '../src/components/ShiftSlotList';
import { renderWithProviders } from './test-utils/renderWithProviders';

const slots = [
  {
    slot_id: 1,
    pool_id: 2,
    service_date: '2026-06-20',
    day_of_week: 'FRIDAY',
    start_time: '18:00:00',
    end_time: '22:00:00',
    label: 'Noche',
    max_motorcycles: 4,
    booked_count: 2,
    spots_remaining: 2,
  },
  {
    slot_id: 2,
    pool_id: 2,
    service_date: '2026-06-21',
    day_of_week: 'SATURDAY',
    start_time: '10:00:00',
    end_time: '14:00:00',
    label: null,
    max_motorcycles: 3,
    booked_count: 1,
    spots_remaining: 2,
  },
];

describe('ShiftSlotList', () => {
  it('muestra mensaje vacío sin slots', () => {
    const { getByText } = renderWithProviders(
      <ShiftSlotList slots={[]} selected={new Set()} onToggle={jest.fn()} />,
    );
    expect(getByText('No hay franjas con cupo disponibles.')).toBeTruthy();
  });

  it('renderiza slots y permite seleccionar', () => {
    const onToggle = jest.fn();
    const selected = new Set<string>();
    const { getByText } = renderWithProviders(
      <ShiftSlotList slots={slots} selected={selected} onToggle={onToggle} />,
    );
    expect(getByText('Noche')).toBeTruthy();
    expect(getByText(/Cupo libre: 2 de 4/)).toBeTruthy();
    fireEvent.press(getByText('Turno'));
    expect(onToggle).toHaveBeenCalledWith(slots[1]);
  });

  it('marca slot seleccionado', () => {
    const selected = new Set(['1']);
    const { getByText } = renderWithProviders(
      <ShiftSlotList slots={[slots[0]]} selected={selected} onToggle={jest.fn()} />,
    );
    expect(getByText('Noche')).toBeTruthy();
  });
});
