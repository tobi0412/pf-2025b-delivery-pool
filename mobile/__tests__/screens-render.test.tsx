jest.mock('../src/services/pool.service', () => ({
  poolApi: {
    get: jest.fn().mockResolvedValue({
      id: 2,
      name: 'Pool Centro',
      hourly_rate: 1200,
      operation_radius_meters: 5000,
      center_latitude: -34.6,
      center_longitude: -58.38,
      active: true,
    }),
    discover: jest.fn().mockResolvedValue([
      {
        pool_id: 2,
        name: 'Pool Centro',
        distance_meters: 500,
        operation_radius_meters: 5000,
        hourly_rate: 1200,
        member_counts: { riders: 3, businesses: 2 },
        capacity: {
          max_riders: 10,
          max_businesses: 5,
          riders_open: 2,
          businesses_open: 1,
        },
        open_for_requests: true,
        has_capacity: true,
      },
    ]),
    discoverMe: jest.fn().mockResolvedValue([]),
    myJoinRequests: jest.fn().mockResolvedValue([]),
    myComplianceEventsPage: jest.fn().mockResolvedValue({ items: [], has_more: false }),
    payoutInfo: jest.fn().mockResolvedValue({
      admin_payout_cbu: null,
      admin_payout_alias: null,
      my_payout_cbu: null,
      my_payout_alias: null,
    }),
    terms: jest.fn().mockResolvedValue({ pool_id: 2, terms_version: 'v1', terms_text: 'Términos' }),
    createJoinRequest: jest.fn(),
    completeJoinRequest: jest.fn(),
    cancelJoinRequest: jest.fn(),
  },
}));

jest.mock('../src/services/shift.service', () => ({
  shiftApi: {
    joinPreview: jest.fn().mockResolvedValue({
      pool_id: 2,
      pool_name: 'Pool',
      invitee_type: 'RIDER',
      terms_version: 'v1',
      terms_text: null,
    }),
    availability: jest.fn().mockResolvedValue([
      {
        slot_id: 1,
        pool_id: 2,
        service_date: '2026-07-01',
        day_of_week: 'MONDAY',
        start_time: '18:00:00',
        end_time: '22:00:00',
        label: 'Noche',
        max_motorcycles: 4,
        booked_count: 1,
        spots_remaining: 3,
      },
    ]),
    poolTerms: jest.fn().mockResolvedValue({ pool_id: 2, terms_version: 'v1', terms_text: null }),
    joinPool: jest.fn().mockResolvedValue(undefined),
    myReservations: jest.fn().mockResolvedValue([
      {
        id: 1,
        rider_id: 7,
        rider_name: 'Ana Rider',
        pool_id: 2,
        slot_id: 1,
        service_date: '2026-07-01',
        start_time: '18:00:00',
        end_time: '22:00:00',
        slot_label: 'Noche',
        checked_in: false,
      },
    ]),
    myHistory: jest.fn().mockResolvedValue([]),
    createReservations: jest.fn(),
    cancelReservation: jest.fn(),
    checkIn: jest.fn(),
    checkOut: jest.fn(),
  },
}));

jest.mock('../src/services/location.service', () => ({
  locationService: {
    getCurrentLocation: jest.fn().mockResolvedValue({ latitude: -34.6, longitude: -58.38 }),
    watchPosition: jest.fn(() => ({ remove: jest.fn() })),
    subscribeToLocationUpdates: jest.fn(() => ({ remove: jest.fn() })),
  },
}));

jest.mock('../src/services/payment.service', () => ({
  paymentApi: {
    listMyCashSettlements: jest.fn().mockResolvedValue([]),
    getSettlementSuggestion: jest.fn().mockResolvedValue({
      suggested_business_id: 1,
      suggested_business_name: 'Café',
      reason: 'NEXT_PICKUP',
      message: 'Próximo retiro',
      active_order_id: null,
      amount_suggested: null,
    }),
    createCashSettlement: jest.fn(),
    fetchSettlementBusinesses: jest.fn().mockResolvedValue([]),
  },
}));

jest.mock('../src/services/liquidation.service', () => ({
  liquidationApi: {
    listByPool: jest.fn().mockResolvedValue([
      {
        id: 1,
        pool_id: 2,
        period_start: '2026-06-01',
        period_end: '2026-06-07',
        status: 'OPEN',
        created_at: '2026-06-01',
        closed_at: null,
      },
    ]),
    honorarios: jest.fn().mockResolvedValue({
      pool_id: 2,
      liquidation_id: 1,
      period_start: '2026-06-01',
      period_end: '2026-06-07',
      costo_total_pool: 10000,
      reconciliation_ok: true,
      preview: true,
      riders: [
        {
          rider_id: 7,
          rider_name: 'Ana Rider',
          hours_billed: 10,
          gross_honorario: 5000,
          penalties_total: 0,
          bonuses_total: 0,
          cash_compensation: 0,
          net_honorario: 5000,
          slots_completed: 2,
        },
      ],
      adjustments: [],
    }),
  },
}));

jest.mock('../src/services/repartidor.service', () => ({
  repartidorApi: {
    obtenerMe: jest.fn(),
    leavePool: jest.fn(),
    obtenerSaldoEfectivo: jest.fn().mockResolvedValue({
      current_cash_amount: 500,
      cash_limit: 2000,
      cash_settlement_blocked: false,
      settlement_required: false,
    }),
  },
}));

jest.mock('../src/services/api.service', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn() },
  pedidosApi: {
    obtenerActivosPorRepartidor: jest.fn().mockResolvedValue([]),
    obtenerPendientesPool: jest.fn().mockResolvedValue([]),
    obtenerHistorialEntregados: jest.fn().mockResolvedValue([]),
    actualizarEstado: jest.fn(),
    reportarIncidencia: jest.fn(),
  },
}));

jest.mock('../src/services/route.service', () => ({
  routeService: {
    getRoute: jest.fn().mockResolvedValue({
      coordinates: [],
      distance: 0,
      duration: 0,
      steps: [],
    }),
  },
}));

jest.mock('../src/services/geocoding.service', () => ({
  geocodingService: {
    geocodeWithCache: jest.fn().mockResolvedValue({ latitude: -34.6, longitude: -58.38 }),
  },
}));

jest.mock('../src/services/query-cache', () => ({
  getCachedQuery: jest.fn().mockReturnValue(null),
  cachedQuery: jest.fn((_k: string, fn: () => Promise<unknown>) => fn()),
  invalidateQuery: jest.fn(),
  invalidateQueryPrefix: jest.fn(),
}));

jest.mock('../src/offline', () => ({
  orderCommandService: {
    startTravel: jest.fn(),
    completeDelivery: jest.fn(),
    reportIncident: jest.fn(),
    transitionStatus: jest.fn().mockResolvedValue({ ok: true, order: null }),
  },
  offlineSyncEngine: {
    init: jest.fn().mockResolvedValue(undefined),
    getPendingCount: jest.fn().mockReturnValue(0),
    flush: jest.fn().mockResolvedValue({ flushed: 0, failed: 0, conflicts: [] }),
    setListeners: jest.fn(),
    setConnectivity: jest.fn(),
    loadOrdersCache: jest.fn().mockResolvedValue([]),
    mergeWithServer: jest.fn((orders: unknown[]) => orders),
    persistOrdersCache: jest.fn().mockResolvedValue(undefined),
  },
  fetchConnectivity: jest.fn().mockResolvedValue('online'),
  QueueFullError: class QueueFullError extends Error {},
}));

import React from 'react';
import { waitFor } from '@testing-library/react-native';
import ExplorePoolsScreen from '../src/screens/ExplorePoolsScreen';
import RegisterScreen from '../src/screens/RegisterScreen';
import ReservarTurnoScreen from '../src/screens/ReservarTurnoScreen';
import JoinPoolScreen from '../src/screens/JoinPoolScreen';
import CompletarIngresoPoolScreen from '../src/screens/CompletarIngresoPoolScreen';
import PoolDiscoveryDetailScreen from '../src/screens/PoolDiscoveryDetailScreen';
import MisTurnosScreen from '../src/screens/MisTurnosScreen';
import MisLiquidacionesScreen from '../src/screens/MisLiquidacionesScreen';
import MiPerfilScreen from '../src/screens/MiPerfilScreen';
import MiPoolScreen from '../src/screens/MiPoolScreen';
import PedidosScreen from '../src/screens/PedidosScreen';
import {
  mockAuthValue,
  renderWithProviders,
  resetMockProviders,
} from './test-utils/renderWithProviders';
import { sampleOrder, sampleRider } from './test-utils/sampleRider';

describe('screen render suite', () => {
  beforeEach(() => {
    resetMockProviders();
    mockAuthValue.repartidor = { ...sampleRider };
    mockAuthValue.loading = false;
    mockAuthValue.recargarRepartidor.mockResolvedValue(undefined);
  });

  it('ExplorePoolsScreen carga pools', async () => {
    const { findByText } = renderWithProviders(<ExplorePoolsScreen onBack={jest.fn()} />);
    expect(await findByText('Pool Centro')).toBeTruthy();
  });

  it('RegisterScreen renderiza formulario', () => {
    const { getByPlaceholderText } = renderWithProviders(
      <RegisterScreen onIrALogin={jest.fn()} />,
    );
    expect(getByPlaceholderText('Nombre')).toBeTruthy();
    expect(getByPlaceholderText('Email')).toBeTruthy();
  });

  it('ReservarTurnoScreen carga grilla', async () => {
    const { getByText } = renderWithProviders(
      <ReservarTurnoScreen onBack={jest.fn()} onDone={jest.fn()} />,
    );
    await waitFor(() => {
      expect(getByText(/Noche|Turno/)).toBeTruthy();
    });
  });

  it('JoinPoolScreen carga slots de invitación', async () => {
    const { getByText } = renderWithProviders(
      <JoinPoolScreen poolId={2} invitationToken="tok" onDone={jest.fn()} onBack={jest.fn()} />,
    );
    await waitFor(() => {
      expect(getByText(/turno|Turno|Noche/i)).toBeTruthy();
    });
  });

  it('CompletarIngresoPoolScreen renderiza', async () => {
    const { findByText } = renderWithProviders(
      <CompletarIngresoPoolScreen poolId={2} requestId={1} onDone={jest.fn()} onBack={jest.fn()} />,
    );
    expect(await findByText('Completar ingreso')).toBeTruthy();
  });

  it('PoolDiscoveryDetailScreen renderiza detalle', async () => {
    const { getByText } = renderWithProviders(
      <PoolDiscoveryDetailScreen poolId={2} onBack={jest.fn()} />,
    );
    await waitFor(() => {
      expect(getByText('Pool Centro')).toBeTruthy();
    });
  });

  it('MisTurnosScreen renderiza', async () => {
    const { findByText } = renderWithProviders(<MisTurnosScreen onBack={jest.fn()} />);
    expect(await findByText('Gestionar turnos')).toBeTruthy();
  });

  it('MisLiquidacionesScreen renderiza', async () => {
    const { findByText } = renderWithProviders(<MisLiquidacionesScreen onBack={jest.fn()} />);
    expect(await findByText('Mis liquidaciones')).toBeTruthy();
  });

  it('MiPerfilScreen renderiza', async () => {
    const { getByText } = renderWithProviders(<MiPerfilScreen onBack={jest.fn()} />);
    await waitFor(() => {
      expect(getByText(/Ana|perfil|Rider/i)).toBeTruthy();
    });
  });

  it('MiPoolScreen renderiza pool del rider', async () => {
    const { getByText } = renderWithProviders(<MiPoolScreen onBack={jest.fn()} />);
    await waitFor(() => {
      expect(getByText('Pool Centro')).toBeTruthy();
    });
  });

  it('PedidosScreen renderiza vista operativa', async () => {
    const { findByText } = renderWithProviders(<PedidosScreen />);
    expect(await findByText(/pedido activo|DeliveryPool/i)).toBeTruthy();
  });

  it('ExplorePoolsScreen muestra bloqueo por sanción', async () => {
    mockAuthValue.repartidor = { ...sampleRider, pool_join_blocked: true };
    const { getByText } = renderWithProviders(<ExplorePoolsScreen onBack={jest.fn()} />);
    await waitFor(() => {
      expect(getByText(/sanción previa/)).toBeTruthy();
    });
  });
});
