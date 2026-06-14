import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import RiderPedidoCard from '../src/components/RiderPedidoCard';
import { OrderStatus } from '../src/types/pedido';
import { renderWithProviders } from './test-utils/renderWithProviders';

const mockOrder = {
  id: 42,
  description: '2 pizzas',
  destination_address: 'Av. Corrientes 1234',
  status: OrderStatus.ASSIGNED,
  business: { id: 1, name: 'Pizzería Roma', address: 'Calle Falsa 123', phone: '5491111111111' },
  rider: { id: 7, name: 'Ana Rider' },
  amount: 1500,
  creation_date: '2026-06-01T12:00:00Z',
  notes: 'Timbre roto',
  client_phone: null,
  estimated_ready_time: null,
  payment_method: 'CASH',
};

describe('RiderPedidoCard', () => {
  it('renderiza pedido con comercio, monto y acciones', () => {
    const onIniciar = jest.fn();
    const { getByText } = renderWithProviders(
      <RiderPedidoCard
        item={mockOrder}
        borderColor="#667eea"
        estadoColor="#667eea"
        estadoLabel="Asignado"
        onIniciar={onIniciar}
      />,
    );
    expect(getByText('Pizzería Roma')).toBeTruthy();
    expect(getByText('Pedido #42')).toBeTruthy();
    expect(getByText('2 pizzas')).toBeTruthy();
    expect(getByText('Av. Corrientes 1234')).toBeTruthy();
    expect(getByText('Timbre roto')).toBeTruthy();
    expect(getByText('$1500.00')).toBeTruthy();
    fireEvent.press(getByText('Iniciar entrega'));
    expect(onIniciar).toHaveBeenCalledWith(42);
  });

  it('muestra botón completar en IN_TRAVEL', () => {
    const onCompletar = jest.fn();
    const { getByText } = renderWithProviders(
      <RiderPedidoCard
        item={{ ...mockOrder, status: OrderStatus.IN_TRAVEL }}
        borderColor="#22c55e"
        estadoColor="#22c55e"
        estadoLabel="En camino"
        onCompletar={onCompletar}
      />,
    );
    fireEvent.press(getByText('Marcar como entregado'));
    expect(onCompletar).toHaveBeenCalledWith(42);
  });

  it('muestra chip sync pendiente con mutaciones locales', () => {
    const { getByText } = renderWithProviders(
      <RiderPedidoCard
        item={{ ...mockOrder, _pendingMutations: +2 } as never}
        borderColor="#667eea"
        estadoColor="#667eea"
        estadoLabel="Asignado"
      />,
    );
    expect(getByText('Sync pendiente')).toBeTruthy();
  });
});
