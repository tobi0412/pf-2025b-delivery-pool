jest.mock('../src/services/geocoding.service', () => ({
  geocodingService: {
    geocodeWithCache: jest.fn(),
  },
}));

import { geocodingService } from '../src/services/geocoding.service';
import {
  buildRiderRoutePlan,
  isActivePedido,
  isWithinStopRadius,
  resolveActiveOrderCoordinates,
  riderRoutePlanSignature,
  stopForPedido,
} from '../src/utils/rider-route-plan';
import { OrderStatus } from '../src/types/pedido';

const coords = new Map([
  [
    42,
    {
      business: { latitude: -34.6, longitude: -58.38 },
      destination: { latitude: -34.61, longitude: -58.39 },
    },
  ],
  [
    43,
    {
      business: { latitude: -34.62, longitude: -58.4 },
      destination: { latitude: -34.63, longitude: -58.41 },
    },
  ],
]);

const pedido = {
  id: 42,
  description: 'Test',
  destination_address: 'Destino',
  status: OrderStatus.ASSIGNED,
  business: {
    id: 1,
    name: 'Pizzería',
    address: 'Calle 1',
    latitude: -34.6,
    longitude: -58.38,
  },
  rider: { id: 7, name: 'Ana' },
  amount: 100,
  creation_date: '2026-01-01',
  notes: null,
  client_phone: null,
  estimated_ready_time: null,
  payment_method: 'CASH',
};

describe('rider-route-plan extended', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('buildRiderRoutePlan ordena paradas de retiro y entrega', () => {
    const plan = buildRiderRoutePlan([pedido], coords, { latitude: -34.6, longitude: -58.38 });
    expect(plan.orderedStops.length).toBeGreaterThan(0);
    expect(plan.siguienteParada).not.toBeNull();
    expect(riderRoutePlanSignature(plan)).toContain('pickup');
    expect(plan.siguienteTitulo).toMatch(/Retirar/);
    expect(plan.siguienteSubtitulo).toBe('Pedido #42');
  });

  it('stopForPedido identifica pickup para ASSIGNED', () => {
    const plan = buildRiderRoutePlan([pedido], coords, { latitude: -34.6, longitude: -58.38 });
    const stop = stopForPedido(plan, pedido);
    expect(stop?.kind).toBe('pickup');
  });

  it('stopForPedido identifica delivery para IN_TRAVEL', () => {
    const inTravel = { ...pedido, id: 43, status: OrderStatus.IN_TRAVEL };
    const plan = buildRiderRoutePlan([inTravel], coords, { latitude: -34.62, longitude: -58.4 });
    const stop = stopForPedido(plan, inTravel);
    expect(stop?.kind).toBe('delivery');
    expect(plan.siguienteTitulo).toMatch(/Entregar/);
  });

  it('isWithinStopRadius valida proximidad al comercio', () => {
    const plan = buildRiderRoutePlan([pedido], coords, { latitude: -34.6, longitude: -58.38 });
    const stop = plan.siguienteParada;
    expect(isWithinStopRadius({ latitude: -34.6, longitude: -58.38 }, stop)).toBe(true);
    expect(isWithinStopRadius(null, stop)).toBe(false);
  });

  it('isActivePedido excluye entregados', () => {
    expect(isActivePedido({ ...pedido, status: OrderStatus.DELIVERED })).toBe(false);
    expect(isActivePedido({ ...pedido, status: OrderStatus.IN_TRAVEL })).toBe(true);
  });

  it('buildRiderRoutePlan agrupa pedidos del mismo comercio', () => {
    const second = { ...pedido, id: 44, business: { ...pedido.business } };
    const resolved = new Map([
      [42, coords.get(42)!],
      [44, coords.get(42)!],
    ]);
    const plan = buildRiderRoutePlan([pedido, second], resolved, { latitude: -34.6, longitude: -58.38 });
    const pickup = plan.orderedStops.find((s) => s.kind === 'pickup');
    expect(pickup?.orderIds).toEqual(expect.arrayContaining([42, 44]));
    expect(plan.siguienteSubtitulo).toBe('Pedidos #42, #44');
  });

  it('resolveActiveOrderCoordinates geocodifica direcciones faltantes', async () => {
    (geocodingService.geocodeWithCache as jest.Mock)
      .mockResolvedValueOnce({ latitude: -34.6, longitude: -58.38 })
      .mockResolvedValueOnce({ latitude: -34.61, longitude: -58.39 });

    const pedidoSinCoords = {
      ...pedido,
      business: { ...pedido.business, latitude: null, longitude: null },
      destination_latitude: null,
      destination_longitude: null,
    };

    const map = await resolveActiveOrderCoordinates([pedidoSinCoords]);
    expect(map.get(42)).toEqual({
      business: { latitude: -34.6, longitude: -58.38 },
      destination: { latitude: -34.61, longitude: -58.39 },
    });
  });

  it('plan sin pedidos activos queda vacío', () => {
    const plan = buildRiderRoutePlan(
      [{ ...pedido, status: OrderStatus.DELIVERED }],
      coords,
      null,
    );
    expect(plan.orderedStops).toHaveLength(0);
    expect(plan.siguienteParada).toBeNull();
    expect(plan.siguienteTitulo).toBe('Sin paradas pendientes');
  });

  it('prioriza entregar lo cercano antes de retirar lejos', () => {
    // A en mano, entrega cerca del rider; B por retirar muy lejos (su entrega también cerca de A).
    const rider = { latitude: -34.6, longitude: -58.38 };
    const orderA = {
      ...pedido,
      id: 100,
      status: OrderStatus.IN_TRAVEL,
      business: { ...pedido.business, id: 1, name: 'Local A' },
    };
    const orderB = {
      ...pedido,
      id: 200,
      status: OrderStatus.ASSIGNED,
      business: { ...pedido.business, id: 2, name: 'Local B Lejos' },
    };
    const resolved = new Map([
      [
        100,
        {
          business: { latitude: -34.601, longitude: -58.381 },
          destination: { latitude: -34.602, longitude: -58.382 }, // cerca del rider
        },
      ],
      [
        200,
        {
          business: { latitude: -34.75, longitude: -58.55 }, // lejos
          destination: { latitude: -34.603, longitude: -58.383 }, // cerca de A
        },
      ],
    ]);

    const plan = buildRiderRoutePlan([orderA, orderB], resolved, rider);

    expect(plan.orderedStops.map((s) => s.key)).toEqual([
      'delivery-100',
      'pickup-2',
      'delivery-200',
    ]);
    expect(plan.siguienteParada?.kind).toBe('delivery');
    expect(plan.siguienteParada?.orderIds).toEqual([100]);
  });

  it('sin GPS igualmente entrega primero si hay pedido en mano cercano', () => {
    const orderA = {
      ...pedido,
      id: 100,
      status: OrderStatus.IN_TRAVEL,
      business: { ...pedido.business, id: 1, name: 'Local A' },
    };
    const orderB = {
      ...pedido,
      id: 200,
      status: OrderStatus.ASSIGNED,
      business: { ...pedido.business, id: 2, name: 'Local B Lejos' },
    };
    const resolved = new Map([
      [
        100,
        {
          business: { latitude: -34.601, longitude: -58.381 },
          destination: { latitude: -34.602, longitude: -58.382 },
        },
      ],
      [
        200,
        {
          business: { latitude: -34.75, longitude: -58.55 },
          destination: { latitude: -34.603, longitude: -58.383 },
        },
      ],
    ]);

    const plan = buildRiderRoutePlan([orderA, orderB], resolved, null);

    expect(plan.orderedStops[0]?.key).toBe('delivery-100');
  });
});
