jest.mock('../src/services/shift.service', () => ({
  shiftApi: {
    myReservations: jest.fn(),
    invalidateReservationsCache: jest.fn(),
    checkIn: jest.fn(),
    checkOut: jest.fn(),
    cancelReservation: jest.fn(),
  },
}));

jest.mock('../src/services/pool.service', () => ({
  poolApi: {
    get: jest.fn().mockResolvedValue({
      id: 2,
      name: 'Pool',
      center_latitude: -34.6,
      center_longitude: -58.38,
      operation_radius_meters: 5000,
      hourly_rate: 1000,
      active: true,
    }),
  },
}));

jest.mock('../src/services/location.service', () => ({
  locationService: {
    getCurrentLocation: jest.fn().mockResolvedValue({ latitude: -34.6, longitude: -58.38 }),
  },
}));

jest.mock('../src/services/query-cache', () => ({
  getCachedQuery: jest.fn().mockReturnValue(null),
}));

jest.mock('../src/services/route.service', () => ({
  routeService: {
    calculateRoute: jest.fn().mockResolvedValue({
      coordinates: [
        { latitude: -34.6, longitude: -58.38 },
        { latitude: -34.61, longitude: -58.39 },
      ],
      distance: 1000,
      duration: 120,
      steps: [],
    }),
    formatDistance: (m: number) => `${m} m`,
    formatDuration: (s: number) => `${s} s`,
  },
}));

jest.mock('../src/services/geocoding.service', () => ({
  geocodingService: {
    geocodeWithCache: jest.fn().mockResolvedValue({ latitude: -34.61, longitude: -58.39 }),
  },
}));

jest.mock('../src/services/api.service', () => ({
  __esModule: true,
  default: { patch: jest.fn() },
  ubicacionApi: {
    persistirComercioSiFaltaban: jest.fn(),
    persistirDestinoPedidoSiFaltaban: jest.fn(),
  },
  pedidosApi: {},
}));

jest.mock('../src/services/payment.service', () => ({
  paymentApi: {
    getSettlementSuggestion: jest.fn().mockResolvedValue({
      suggested_business_id: 1,
      suggested_business_name: 'Café',
      reason: 'NEXT_PICKUP',
      message: 'Próximo retiro',
      active_order_id: null,
      amount_suggested: 500,
    }),
    createCashSettlement: jest.fn().mockResolvedValue({ id: 1, amount: 500, status: 'PENDING' }),
  },
}));

import React from 'react';
import { Alert, Text } from 'react-native';
import { fireEvent, waitFor } from '@testing-library/react-native';
import ModalLiquidarEfectivo from '../src/components/ModalLiquidarEfectivo';
import RiderShiftTurnoCard from '../src/components/RiderShiftTurnoCard';
import RiderIdleHome from '../src/components/RiderIdleHome';
import RiderDraggableSheet from '../src/components/RiderDraggableSheet';
import PedidoMapView from '../src/components/PedidoMapView';
import { shiftApi } from '../src/services/shift.service';
import { locationService } from '../src/services/location.service';
import { paymentApi } from '../src/services/payment.service';
import { todayLocalIso } from '../src/utils/shift-format';
import { sampleOrder, sampleRider } from './test-utils/sampleRider';
import { renderWithProviders } from './test-utils/renderWithProviders';

const mockedShiftApi = shiftApi as jest.Mocked<typeof shiftApi>;

function booking(partial: Record<string, unknown> = {}) {
  return {
    id: 1,
    rider_id: 7,
    rider_name: 'Ana Rider',
    pool_id: 2,
    slot_id: 1,
    service_date: todayLocalIso(),
    day_of_week: 'MONDAY',
    start_time: '00:00:00',
    end_time: '23:59:00',
    slot_label: 'Noche',
    checked_in: false,
    checked_in_at: null,
    checked_out_at: null,
    ...partial,
  };
}

describe('components ui extended', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedShiftApi.myReservations.mockResolvedValue([booking()]);
    mockedShiftApi.checkIn.mockResolvedValue(undefined);
    mockedShiftApi.checkOut.mockResolvedValue(undefined);
  });

  it('ModalLiquidarEfectivo renderiza con repartidor', async () => {
    const { findByText } = renderWithProviders(
      <ModalLiquidarEfectivo
        visible
        repartidor={sampleRider}
        onClose={jest.fn()}
        onLiquidado={jest.fn().mockResolvedValue(undefined)}
      />,
    );
    expect(await findByText('Liquidar efectivo')).toBeTruthy();
    expect(await findByText('Café')).toBeTruthy();
  });

  it('ModalLiquidarEfectivo muestra bloqueo y rendición pendiente', async () => {
    const { findByText, rerender } = renderWithProviders(
      <ModalLiquidarEfectivo
        visible
        repartidor={{ ...sampleRider, cash_settlement_blocked: true }}
        onClose={jest.fn()}
        onLiquidado={jest.fn()}
      />,
    );
    expect(await findByText(/Liquidación bloqueada/)).toBeTruthy();

    rerender(
      <ModalLiquidarEfectivo
        visible
        repartidor={sampleRider}
        hasPendingSettlement
        onClose={jest.fn()}
        onLiquidado={jest.fn()}
      />,
    );
    expect(await findByText(/rendición pendiente/)).toBeTruthy();
  });

  it('ModalLiquidarEfectivo registra rendición exitosa', async () => {
    const onLiquidado = jest.fn().mockResolvedValue(undefined);
    const onClose = jest.fn();
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

    const { findByText } = renderWithProviders(
      <ModalLiquidarEfectivo
        visible
        repartidor={sampleRider}
        onClose={onClose}
        onLiquidado={onLiquidado}
        onSettlementRequested={jest.fn()}
      />,
    );

    await findByText('Café');
    fireEvent.press(await findByText('Registrar rendición'));
    await waitFor(() => expect(paymentApi.createCashSettlement).toHaveBeenCalled());
    await waitFor(() => expect(onLiquidado).toHaveBeenCalled());
    expect(onClose).toHaveBeenCalled();
    alertSpy.mockRestore();
  });

  it('RiderShiftTurnoCard muestra turno reservado', async () => {
    const { findByText } = renderWithProviders(
      <RiderShiftTurnoCard poolId={2} onShiftChanged={jest.fn()} />,
    );
    expect(await findByText(/Noche|turno|Reservado/i)).toBeTruthy();
  });

  it('RiderShiftTurnoCard no renderiza sin poolId', () => {
    const { toJSON } = renderWithProviders(<RiderShiftTurnoCard poolId={null} />);
    expect(toJSON()).toBeNull();
  });

  it('RiderShiftTurnoCard muestra turno en curso con check-out', async () => {
    mockedShiftApi.myReservations.mockResolvedValue([
      booking({ checked_in_at: `${todayLocalIso()}T10:00:00`, checked_in: true }),
    ]);
    const { findByText } = renderWithProviders(
      <RiderShiftTurnoCard poolId={2} onShiftChanged={jest.fn()} />,
    );
    expect(await findByText('Turno en curso')).toBeTruthy();
    expect(await findByText('Finalizar turno')).toBeTruthy();
  });

  it('RiderShiftTurnoCard ejecuta check-in dentro de zona', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
      buttons?.find((b) => b.text === 'Iniciar turno')?.onPress?.();
    });
    const onShiftChanged = jest.fn();

    const { findByText } = renderWithProviders(
      <RiderShiftTurnoCard poolId={2} onShiftChanged={onShiftChanged} />,
    );

    fireEvent.press(await findByText('Iniciar turno'));
    await waitFor(() => expect(mockedShiftApi.checkIn).toHaveBeenCalled());
    await waitFor(() => expect(onShiftChanged).toHaveBeenCalled());
    alertSpy.mockRestore();
  });

  it('RiderShiftTurnoCard avisa si falta ubicación', async () => {
    (locationService.getCurrentLocation as jest.Mock).mockResolvedValueOnce(null);
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
      buttons?.find((b) => b.text === 'Iniciar turno')?.onPress?.();
    });

    const { findByText } = renderWithProviders(<RiderShiftTurnoCard poolId={2} />);
    fireEvent.press(await findByText('Iniciar turno'));
    await waitFor(() =>
      expect(Alert.alert).toHaveBeenCalledWith(
        'Ubicación requerida',
        expect.stringContaining('ubicación'),
      ),
    );
    alertSpy.mockRestore();
  });

  it('RiderShiftTurnoCard avisa si está fuera de zona', async () => {
    (locationService.getCurrentLocation as jest.Mock).mockResolvedValueOnce({
      latitude: -35,
      longitude: -59,
    });
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
      buttons?.find((b) => b.text === 'Iniciar turno')?.onPress?.();
    });

    const { findByText } = renderWithProviders(<RiderShiftTurnoCard poolId={2} />);
    fireEvent.press(await findByText('Iniciar turno'));
    await waitFor(() =>
      expect(Alert.alert).toHaveBeenCalledWith('Fuera de zona', expect.stringContaining('pool')),
    );
    alertSpy.mockRestore();
  });

  it('RiderShiftTurnoCard finaliza turno activo', async () => {
    const active = booking({
      id: 9,
      checked_in_at: `${todayLocalIso()}T10:00:00`,
      checked_in: true,
    });
    mockedShiftApi.myReservations.mockImplementation(async () => {
      if (mockedShiftApi.checkOut.mock.calls.length > 0) return [];
      return [active];
    });

    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
      const confirm = buttons?.find((b) => b.text === 'Finalizar turno' && b.style === 'destructive');
      confirm?.onPress?.();
    });
    const onShiftChanged = jest.fn();

    const { findByText } = renderWithProviders(
      <RiderShiftTurnoCard poolId={2} onShiftChanged={onShiftChanged} />,
    );
    fireEvent.press(await findByText('Finalizar turno'));
    await waitFor(() => expect(mockedShiftApi.checkOut).toHaveBeenCalledWith(9));
    await waitFor(() => expect(onShiftChanged).toHaveBeenCalled());
    alertSpy.mockRestore();
  });

  it('RiderIdleHome renderiza pasos sin pool', () => {
    const { getByText } = renderWithProviders(
      <RiderIdleHome
        repartidor={{ ...sampleRider, pool_id: null }}
        enPool={false}
        connected
        turnosHint=""
        pendientes={[]}
        activeJoinRequest={null}
        homeBlocks={null}
        activityPanel={null}
        header={<Text>Inicio</Text>}
        refreshing={false}
        onRefresh={jest.fn()}
      />,
    );
    expect(getByText('Explorá pools cercanos')).toBeTruthy();
  });

  it('RiderDraggableSheet renderiza children y cicla snap', () => {
    const onSnapChange = jest.fn();
    const { getByText } = renderWithProviders(
      <RiderDraggableSheet initialSnap="collapsed" onSnapChange={onSnapChange}>
        {({ cycleSnap, snap }) => (
          <Text onPress={cycleSnap}>Sheet {snap}</Text>
        )}
      </RiderDraggableSheet>,
    );
    expect(getByText('Sheet collapsed')).toBeTruthy();
    fireEvent.press(getByText('Sheet collapsed'));
    expect(onSnapChange).toHaveBeenCalledWith('half');
  });

  it('RiderDraggableSheet arranca expandido', () => {
    const { getByText } = renderWithProviders(
      <RiderDraggableSheet initialSnap="expanded">
        {({ snap }) => <Text>Sheet {snap}</Text>}
      </RiderDraggableSheet>,
    );
    expect(getByText('Sheet expanded')).toBeTruthy();
  });

  it('PedidoMapView monta sin errores', async () => {
    const { toJSON } = renderWithProviders(
      <PedidoMapView pedido={sampleOrder} repartidorLocation={{ latitude: -34.6, longitude: -58.38 }} />,
    );
    expect(toJSON()).toBeTruthy();
  });
});
