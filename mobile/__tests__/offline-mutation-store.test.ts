import { OfflineMutationStore } from '../src/offline/mutation-store';
import { OrderStatus } from '../src/types/pedido';
import { MAX_PENDING_MUTATIONS, QueueFullError } from '../src/offline/types';
import { createMemoryStorage } from './offline-test-helpers';

describe('OfflineMutationStore', () => {
  let store: OfflineMutationStore;
  let storage: ReturnType<typeof createMemoryStorage>;

  beforeEach(async () => {
    storage = createMemoryStorage();
    store = new OfflineMutationStore(storage);
    await store._reset();
  });

  it('persiste mutaciones round-trip', async () => {
    await store.enqueue({
      type: 'ORDER_STATUS',
      orderId: 1,
      payload: { status: OrderStatus.IN_TRAVEL },
      expectedStatusBefore: OrderStatus.ASSIGNED,
      id: 'm1',
      createdAt: '2026-01-01T10:00:00.000Z',
    });

    const store2 = new OfflineMutationStore(storage);
    await store2.init();
    expect(store2.getPending()).toHaveLength(1);
    expect(store2.getPending()[0].id).toBe('m1');
  });

  it('recupera in_flight como pending al init', async () => {
    storage.data['@dp/offline/mutations/v1'] = JSON.stringify([
      {
        id: 'm1',
        type: 'ORDER_STATUS',
        orderId: 1,
        payload: { status: 'IN_TRAVEL' },
        clientSequence: 1,
        createdAt: '2026-01-01T10:00:00.000Z',
        expectedStatusBefore: 'ASSIGNED',
        attempts: 0,
        state: 'in_flight',
      },
    ]);

    await store.init();
    expect(store.getPending()[0].state).toBe('pending');
  });

  it('prune acked antiguos', async () => {
    const old = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString();
    storage.data['@dp/offline/mutations/v1'] = JSON.stringify([
      {
        id: 'old',
        type: 'ORDER_STATUS',
        orderId: 1,
        payload: { status: 'IN_TRAVEL' },
        clientSequence: 1,
        createdAt: old,
        attempts: 0,
        state: 'acked',
      },
      {
        id: 'new',
        type: 'ORDER_STATUS',
        orderId: 2,
        payload: { status: 'IN_TRAVEL' },
        clientSequence: 1,
        createdAt: new Date().toISOString(),
        attempts: 0,
        state: 'pending',
      },
    ]);

    await store.init();
    expect(store.getAll().some((m) => m.id === 'old')).toBe(false);
    expect(store.getPending()).toHaveLength(1);
  });

  it('rechaza enqueue cuando cola llena', async () => {
    for (let i = 0; i < MAX_PENDING_MUTATIONS; i++) {
      await store.enqueue({
        type: 'ORDER_STATUS',
        orderId: i + 1,
        payload: { status: OrderStatus.IN_TRAVEL },
        expectedStatusBefore: OrderStatus.ASSIGNED,
      });
    }

    await expect(
      store.enqueue({
        type: 'ORDER_STATUS',
        orderId: 999,
        payload: { status: OrderStatus.IN_TRAVEL },
        expectedStatusBefore: OrderStatus.ASSIGNED,
      })
    ).rejects.toBeInstanceOf(QueueFullError);
  });

  it('incrementa clientSequence por orderId', async () => {
    await store.enqueue({
      type: 'ORDER_STATUS',
      orderId: 1,
      payload: { status: OrderStatus.IN_TRAVEL },
      expectedStatusBefore: OrderStatus.ASSIGNED,
    });
    const second = await store.enqueue({
      type: 'ORDER_STATUS',
      orderId: 1,
      payload: { status: OrderStatus.DELIVERED },
      expectedStatusBefore: OrderStatus.IN_TRAVEL,
    });
    expect(second.clientSequence).toBe(2);
  });
});
