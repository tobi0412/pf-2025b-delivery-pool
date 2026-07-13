jest.mock('../src/services/api.service', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn() },
  pedidosApi: {
    obtenerActivosPorRepartidor: jest.fn().mockResolvedValue([
      {
        id: 42,
        description: 'Pizza',
        destination_address: 'Av. Corrientes 1234',
        destination_latitude: -34.61,
        destination_longitude: -58.39,
        status: 'ASSIGNED',
        business: {
          id: 1,
          name: 'Pizzería Roma',
          address: 'Calle 1',
          phone: '5491111111111',
          latitude: -34.6,
          longitude: -58.38,
        },
        rider: { id: 7, name: 'Ana' },
        amount: 1500,
        creation_date: '2026-06-01',
        notes: null,
        client_phone: null,
        estimated_ready_time: null,
        payment_method: 'CASH',
      },
    ]),
    obtenerPendientesPool: jest.fn().mockResolvedValue([]),
    obtenerHistorialEntregados: jest.fn().mockResolvedValue([]),
    actualizarEstado: jest.fn(),
    reportarIncidencia: jest.fn(),
  },
  ubicacionApi: {
    persistirComercioSiFaltaban: jest.fn(),
    persistirDestinoPedidoSiFaltaban: jest.fn(),
  },
}));

jest.mock('../src/services/shift.service', () => ({
  shiftApi: {
    myReservations: jest.fn().mockResolvedValue([]),
    checkIn: jest.fn(),
    checkOut: jest.fn(),
  },
}));

jest.mock('../src/services/payment.service', () => ({
  paymentApi: {
    listMyCashSettlements: jest.fn().mockResolvedValue([]),
  },
}));

jest.mock('../src/services/repartidor.service', () => ({
  repartidorApi: {
    obtenerMe: jest.fn(),
    obtenerSaldoEfectivo: jest.fn(),
  },
}));

jest.mock('../src/services/location.service', () => ({
  locationService: {
    getCurrentLocation: jest.fn().mockResolvedValue({ latitude: -34.6, longitude: -58.38 }),
    watchPosition: jest.fn().mockResolvedValue({ remove: jest.fn() }),
  },
}));

jest.mock('../src/services/query-cache', () => ({
  getCachedQuery: jest.fn().mockReturnValue(null),
}));

jest.mock('../src/services/route.service', () => ({
  routeService: {
    calculateRoute: jest.fn().mockResolvedValue({
      coordinates: [],
      distance: 0,
      duration: 0,
      steps: [],
    }),
    formatDistance: () => '0 m',
    formatDuration: () => '0 min',
  },
}));

jest.mock('../src/offline', () => ({
  orderCommandService: {
    transitionStatus: jest.fn().mockResolvedValue({ queued: false, order: { id: 42, status: 'IN_TRAVEL' } }),
    reportIncident: jest.fn(),
  },
  offlineSyncEngine: {
    init: jest.fn().mockResolvedValue(undefined),
    getPendingCount: jest.fn().mockReturnValue(0),
    flush: jest.fn().mockResolvedValue({ flushed: 0, failed: 0, conflicts: [] }),
    setListeners: jest.fn(),
    setConnectivity: jest.fn(),
    loadOrdersCache: jest.fn().mockResolvedValue([]),
    mergeWithServer: jest.fn((x) => x),
    persistOrdersCache: jest.fn().mockResolvedValue(undefined),
  },
  fetchConnectivity: jest.fn().mockResolvedValue('online'),
  QueueFullError: class QueueFullError extends Error {},
}));

import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import RiderOrdersSheet from '../src/components/RiderOrdersSheet';
import { sampleOrder } from './test-utils/sampleRider';
import { renderWithProviders } from './test-utils/renderWithProviders';

describe('PedidosScreen extended', () => {
  it('RiderOrdersSheet renderiza parada siguiente', () => {
    const plan = {
      orderedStops: [
        {
          key: 'pickup-1',
          kind: 'pickup' as const,
          coordinates: { latitude: -34.6, longitude: -58.38 },
          businessId: 1,
          businessName: 'Pizzería Roma',
          orderIds: [42],
          label: 'Retiro',
        },
      ],
      siguienteParada: {
        key: 'pickup-1',
        kind: 'pickup' as const,
        coordinates: { latitude: -34.6, longitude: -58.38 },
        businessId: 1,
        businessName: 'Pizzería Roma',
        orderIds: [42],
        label: 'Retiro',
      },
      siguienteTitulo: 'Retirá en Pizzería Roma',
      siguienteSubtitulo: 'Pedido #42',
    };
    const { getByText } = renderWithProviders(
      <RiderOrdersSheet
        plan={plan}
        pedidosActivos={[sampleOrder]}
        pendientes={[]}
        repartidorLocation={{ latitude: -34.6, longitude: -58.38 }}
        navigationActive={false}
        navInstruction={null}
        onStartNavigation={jest.fn()}
        onEndNavigation={jest.fn()}
        onRetirarEnComercio={jest.fn()}
        onEntregar={jest.fn()}
        onIncidencia={jest.fn()}
        getEstadoColor={() => '#667eea'}
        getEstadoTexto={() => 'Asignado'}
        cycleSnap={jest.fn()}
        snap="expanded"
      />,
    );
    expect(getByText('Retirá en Pizzería Roma')).toBeTruthy();
    expect(getByText('Retiré pedido en Pizzería Roma')).toBeTruthy();
  });
});
