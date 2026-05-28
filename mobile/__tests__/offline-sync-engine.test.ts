import { OfflineMutationStore } from '../src/offline/mutation-store';
import { OrderCache } from '../src/offline/order-cache';
import { OfflineSyncEngine, type OfflineApiAdapter } from '../src/offline/sync-engine';
import { OrderStatus, type OrderStatusType, type PedidoResponse } from '../src/types/pedido';
import { createMemoryStorage, sampleOrder } from './offline-test-helpers';

function createEngine(api: OfflineApiAdapter, storage = createMemoryStorage()) {
  const store = new OfflineMutationStore(storage);
  const cache = new OrderCache(storage);
  const timers: Array<{ fn: () => void; delay: number }> = [];
  const engine = new OfflineSyncEngine({
    store,
    cache,
    api,
    now: () => 1_700_000_000_000,
    setTimeoutFn: ((fn: () => void, delay: number) => {
      timers.push({ fn, delay });
      return timers.length as unknown as ReturnType<typeof setTimeout>;
    }) as typeof setTimeout,
    clearTimeoutFn: (() => {}) as typeof clearTimeout,
  });
  return { engine, store, timers };
}

describe('OfflineSyncEngine', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
  });

  it('encolar IN_TRAVEL offline deja 1 pending', async () => {
    const api: OfflineApiAdapter = {
      actualizarEstado: jest.fn(),
      reportarIncidencia: jest.fn(),
      obtenerPorId: jest.fn(),
      obtenerActivosPorRepartidor: jest.fn(),
    };
    const { store } = createEngine(api);
    await store.init();
    await store.enqueue({
      type: 'ORDER_STATUS',
      orderId: 1,
      payload: { status: OrderStatus.IN_TRAVEL },
      expectedStatusBefore: OrderStatus.ASSIGNED,
    });
    expect(store.countPending()).toBe(1);
  });

  it('flush FIFO: IN_TRAVEL antes de DELIVERED mismo pedido', async () => {
    const calls: string[] = [];
    const api: OfflineApiAdapter = {
      actualizarEstado: jest.fn(async (_id, status) => {
        calls.push(status);
        return sampleOrder({ status });
      }),
      reportarIncidencia: jest.fn(),
      obtenerPorId: jest.fn(),
      obtenerActivosPorRepartidor: jest.fn(async () => []),
    };
    const { engine, store } = createEngine(api);
    await engine.init(5);
    await store.enqueue({
      type: 'ORDER_STATUS',
      orderId: 1,
      payload: { status: OrderStatus.DELIVERED },
      expectedStatusBefore: OrderStatus.IN_TRAVEL,
      createdAt: '2026-01-02T10:00:00.000Z',
    });
    await store.enqueue({
      type: 'ORDER_STATUS',
      orderId: 1,
      payload: { status: OrderStatus.IN_TRAVEL },
      expectedStatusBefore: OrderStatus.ASSIGNED,
      createdAt: '2026-01-01T10:00:00.000Z',
    });

    await engine.flush();
    expect(calls).toEqual([OrderStatus.IN_TRAVEL, OrderStatus.DELIVERED]);
  });

  it('400 pero servidor ya en estado deseado → ack', async () => {
    const api: OfflineApiAdapter = {
      actualizarEstado: jest.fn(async () => {
        const err = new Error('bad') as Error & { response?: { status: number } };
        err.response = { status: 400 };
        throw err;
      }),
      reportarIncidencia: jest.fn(),
      obtenerPorId: jest.fn(async () =>
        sampleOrder({ status: OrderStatus.IN_TRAVEL })
      ),
      obtenerActivosPorRepartidor: jest.fn(async () => []),
    };
    const { engine, store } = createEngine(api);
    await engine.init(5);
    const m = await store.enqueue({
      type: 'ORDER_STATUS',
      orderId: 1,
      payload: { status: OrderStatus.IN_TRAVEL },
      expectedStatusBefore: OrderStatus.ASSIGNED,
    });

    await engine.flush();
    const updated = store.getAll().find((x) => x.id === m.id);
    expect(updated?.state).toBe('acked');
  });

  it('incidencia acked descarta DELIVERED pendiente', async () => {
    const api: OfflineApiAdapter = {
      actualizarEstado: jest.fn(),
      reportarIncidencia: jest.fn(async () => undefined),
      obtenerPorId: jest.fn(async () =>
        sampleOrder({ status: OrderStatus.CANCELLED })
      ),
      obtenerActivosPorRepartidor: jest.fn(async () => []),
    };
    const { engine, store } = createEngine(api);
    await engine.init(5);
    await store.enqueue({
      type: 'ORDER_STATUS',
      orderId: 1,
      payload: { status: OrderStatus.DELIVERED },
      expectedStatusBefore: OrderStatus.IN_TRAVEL,
    });
    const incident = await store.enqueue({
      type: 'ORDER_INCIDENT',
      orderId: 1,
      payload: { code: 'CLIENT_ABSENT', notes: '' },
      expectedStatusBefore: OrderStatus.IN_TRAVEL,
      createdAt: '2026-01-01T09:00:00.000Z',
    });

    await engine.flush();
    const delivered = store.getAll().find(
      (m) =>
        m.type === 'ORDER_STATUS' &&
        (m.payload as { status: OrderStatusType }).status === OrderStatus.DELIVERED
    );
    const inc = store.getAll().find((m) => m.id === incident.id);
    expect(inc?.state).toBe('acked');
    expect(delivered?.state).toBe('superseded');
  });

  it('mutex evita flushes concurrentes', async () => {
    let resolveFirst!: (value: PedidoResponse) => void;
    const hang = new Promise<PedidoResponse>((resolve) => {
      resolveFirst = resolve;
    });
    const api: OfflineApiAdapter = {
      actualizarEstado: jest.fn(() => hang),
      reportarIncidencia: jest.fn(),
      obtenerPorId: jest.fn(),
      obtenerActivosPorRepartidor: jest.fn(async () => []),
    };
    const { engine, store } = createEngine(api);
    await engine.init(5);
    await store.enqueue({
      type: 'ORDER_STATUS',
      orderId: 1,
      payload: { status: OrderStatus.IN_TRAVEL },
      expectedStatusBefore: OrderStatus.ASSIGNED,
    });

    const p1 = engine.flush();
    await Promise.resolve();
    const p2 = engine.flush();
    resolveFirst(sampleOrder({ status: OrderStatus.IN_TRAVEL }));
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1.skipped).toBe(false);
    expect(r2.skipped).toBe(true);
  });

  it('401 pausa cola', async () => {
    const api: OfflineApiAdapter = {
      actualizarEstado: jest.fn(async () => {
        const err = new Error('unauth') as Error & { response?: { status: number } };
        err.response = { status: 401 };
        throw err;
      }),
      reportarIncidencia: jest.fn(),
      obtenerPorId: jest.fn(),
      obtenerActivosPorRepartidor: jest.fn(async () => []),
    };
    const { engine, store } = createEngine(api);
    await engine.init(5);
    await store.enqueue({
      type: 'ORDER_STATUS',
      orderId: 1,
      payload: { status: OrderStatus.IN_TRAVEL },
      expectedStatusBefore: OrderStatus.ASSIGNED,
    });

    await engine.flush();
    expect(engine.isPaused()).toBe(true);
    expect(store.countPending()).toBe(1);
  });

  it('IN_TRAVEL conflict bloquea DELIVERED del mismo pedido', async () => {
    const api: OfflineApiAdapter = {
      actualizarEstado: jest.fn(async (_id, status) => {
        if (status === OrderStatus.IN_TRAVEL) {
          const err = new Error('conflict') as Error & { response?: { status: number } };
          err.response = { status: 404 };
          throw err;
        }
        return sampleOrder({ status });
      }),
      reportarIncidencia: jest.fn(),
      obtenerPorId: jest.fn(async () => sampleOrder({ status: OrderStatus.CANCELLED })),
      obtenerActivosPorRepartidor: jest.fn(async () => []),
    };
    const { engine, store } = createEngine(api);
    await engine.init(5);
    await store.enqueue({
      type: 'ORDER_STATUS',
      orderId: 1,
      payload: { status: OrderStatus.IN_TRAVEL },
      expectedStatusBefore: OrderStatus.ASSIGNED,
      createdAt: '2026-01-01T10:00:00.000Z',
    });
    await store.enqueue({
      type: 'ORDER_STATUS',
      orderId: 1,
      payload: { status: OrderStatus.DELIVERED },
      expectedStatusBefore: OrderStatus.IN_TRAVEL,
      createdAt: '2026-01-02T10:00:00.000Z',
    });

    await engine.flush();
    const delivered = store.getAll().find(
      (m) =>
        m.type === 'ORDER_STATUS' &&
        (m.payload as { status: OrderStatusType }).status === OrderStatus.DELIVERED
    );
    expect(delivered?.state).toBe('pending');
    expect(api.actualizarEstado).toHaveBeenCalledTimes(1);
  });
});
