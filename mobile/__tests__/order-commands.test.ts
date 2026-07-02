import { OrderCommandService } from '../src/offline/order-commands';
import { OfflineMutationStore } from '../src/offline/mutation-store';
import { OfflineSyncEngine } from '../src/offline/sync-engine';
import { InvalidTransitionError, MAX_PENDING_MUTATIONS, QueueFullError } from '../src/offline/types';
import { OrderStatus } from '../src/types/pedido';
import { pedidosApi } from '../src/services/api.service';
import { createMemoryStorage, sampleOrder } from './offline-test-helpers';

jest.mock('../src/services/api.service', () => ({
  pedidosApi: {
    actualizarEstado: jest.fn(),
    reportarIncidencia: jest.fn(),
    obtenerPorId: jest.fn(),
  },
}));

describe('OrderCommandService', () => {
  it('validación transición local rechaza ASSIGNED → DELIVERED', () => {
    const storage = createMemoryStorage();
    const store = new OfflineMutationStore(storage);
    const engine = new OfflineSyncEngine({ store, cache: { save: jest.fn(), load: jest.fn(async () => []) } as never });
    const svc = new OrderCommandService({ store, engine });

    expect(() => svc.validateTransition(OrderStatus.ASSIGNED, OrderStatus.DELIVERED)).toThrow(
      InvalidTransitionError
    );
  });

  it('online directo sin encolar', async () => {
    const storage = createMemoryStorage();
    const store = new OfflineMutationStore(storage);
    const engine = new OfflineSyncEngine({ store });
    const api = {
      actualizarEstado: jest.fn(async () =>
        sampleOrder({ status: OrderStatus.IN_TRAVEL })
      ),
      reportarIncidencia: jest.fn(),
    };
    const svc = new OrderCommandService({
      store,
      engine,
      api,
      getConnectivity: async () => 'online',
    });

    const result = await svc.transitionStatus(
      sampleOrder({ status: OrderStatus.ASSIGNED }),
      OrderStatus.IN_TRAVEL
    );
    expect(result.queued).toBe(false);
    expect(result.order.status).toBe(OrderStatus.IN_TRAVEL);
    expect(store.countPending()).toBe(0);
  });

  it('offline encola mutación', async () => {
    const storage = createMemoryStorage();
    const store = new OfflineMutationStore(storage);
    const engine = new OfflineSyncEngine({ store });
    const svc = new OrderCommandService({
      store,
      engine,
      getConnectivity: async () => 'offline',
    });

    const result = await svc.transitionStatus(
      sampleOrder({ status: OrderStatus.ASSIGNED }),
      OrderStatus.IN_TRAVEL
    );
    expect(result.queued).toBe(true);
    expect(store.countPending()).toBe(1);
    expect(result.order._localStatus).toBe(OrderStatus.IN_TRAVEL);
  });

  it('propaga QueueFullError', async () => {
    const storage = createMemoryStorage();
    const store = new OfflineMutationStore(storage);
    const engine = new OfflineSyncEngine({ store });
    const svc = new OrderCommandService({
      store,
      engine,
      getConnectivity: async () => 'offline',
    });

    for (let i = 0; i < MAX_PENDING_MUTATIONS; i++) {
      await store.enqueue({
        type: 'ORDER_STATUS',
        orderId: i + 1,
        payload: { status: OrderStatus.IN_TRAVEL },
        expectedStatusBefore: OrderStatus.ASSIGNED,
      });
    }

    await expect(
      svc.transitionStatus(sampleOrder({ id: 999 }), OrderStatus.IN_TRAVEL)
    ).rejects.toBeInstanceOf(QueueFullError);
  });

  it('reportIncident online actualiza snapshot', async () => {
    const storage = createMemoryStorage();
    const store = new OfflineMutationStore(storage);
    const engine = new OfflineSyncEngine({ store });
    const api = {
      actualizarEstado: jest.fn(),
      reportarIncidencia: jest.fn(async () => undefined),
    };
    (pedidosApi.obtenerPorId as jest.Mock).mockResolvedValue(
      sampleOrder({ status: OrderStatus.CANCELLED }),
    );
    const svc = new OrderCommandService({
      store,
      engine,
      api,
      getConnectivity: async () => 'online',
    });

    const result = await svc.reportIncident(
      sampleOrder({ status: OrderStatus.IN_TRAVEL }),
      'CLIENT_ABSENT',
      'No atiende',
    );
    expect(result.queued).toBe(false);
    expect(result.order.status).toBe(OrderStatus.CANCELLED);
  });

  it('transitionStatus con red degradada encola mutación', async () => {
    const storage = createMemoryStorage();
    const store = new OfflineMutationStore(storage);
    const engine = new OfflineSyncEngine({ store });
    const api = {
      actualizarEstado: jest.fn(async () => {
        const err = new Error('network') as Error & { code?: string };
        err.code = 'ERR_NETWORK';
        throw err;
      }),
      reportarIncidencia: jest.fn(),
    };
    const svc = new OrderCommandService({
      store,
      engine,
      api,
      getConnectivity: async () => 'online',
    });

    const result = await svc.transitionStatus(
      sampleOrder({ status: OrderStatus.ASSIGNED }),
      OrderStatus.IN_TRAVEL,
    );
    expect(result.queued).toBe(true);
    expect(store.countPending()).toBe(1);
  });

  it('reportIncident offline encola mutación optimista', async () => {
    const storage = createMemoryStorage();
    const store = new OfflineMutationStore(storage);
    const engine = new OfflineSyncEngine({ store });
    const svc = new OrderCommandService({
      store,
      engine,
      getConnectivity: async () => 'offline',
    });

    const result = await svc.reportIncident(
      sampleOrder({ status: OrderStatus.IN_TRAVEL }),
      'CLIENT_ABSENT',
      '',
    );
    expect(result.queued).toBe(true);
    expect(result.order.status).toBe(OrderStatus.RETURNING);
    expect(result.order._localStatus).toBe(OrderStatus.RETURNING);
  });

  it('error no-network en online se propaga', async () => {
    const storage = createMemoryStorage();
    const store = new OfflineMutationStore(storage);
    const engine = new OfflineSyncEngine({ store });
    const api = {
      actualizarEstado: jest.fn(async () => {
        const err = new Error('bad') as Error & { response?: { status: number } };
        err.response = { status: 400 };
        throw err;
      }),
      reportarIncidencia: jest.fn(),
    };
    const svc = new OrderCommandService({
      store,
      engine,
      api,
      getConnectivity: async () => 'online',
    });

    await expect(
      svc.transitionStatus(sampleOrder(), OrderStatus.IN_TRAVEL),
    ).rejects.toThrow('bad');
  });
});
