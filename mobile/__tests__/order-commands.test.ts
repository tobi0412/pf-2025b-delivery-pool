import { OrderCommandService } from '../src/offline/order-commands';
import { OfflineMutationStore } from '../src/offline/mutation-store';
import { OfflineSyncEngine } from '../src/offline/sync-engine';
import { InvalidTransitionError, MAX_PENDING_MUTATIONS, QueueFullError } from '../src/offline/types';
import { OrderStatus } from '../src/types/pedido';
import { createMemoryStorage, sampleOrder } from './offline-test-helpers';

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
});
