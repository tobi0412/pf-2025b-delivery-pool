import { mergeOrdersWithSnapshots } from '../src/offline/order-merge';
import { OrderStatus } from '../src/types/pedido';
import { sampleOrder } from './offline-test-helpers';

describe('order-merge', () => {
  it('usa estado servidor sin pending', () => {
    const server = [sampleOrder({ id: 1, status: OrderStatus.ASSIGNED })];
    const merged = mergeOrdersWithSnapshots(server, {}, {});
    expect(merged[0].status).toBe(OrderStatus.ASSIGNED);
  });

  it('muestra max server/local con pending', () => {
    const server = [sampleOrder({ id: 1, status: OrderStatus.ASSIGNED })];
    const snapshots = {
      1: {
        ...sampleOrder({ id: 1, status: OrderStatus.ASSIGNED }),
        _localStatus: OrderStatus.IN_TRAVEL,
        _pendingMutations: 1,
      },
    };
    const merged = mergeOrdersWithSnapshots(server, snapshots, { 1: 1 });
    expect(merged[0].status).toBe(OrderStatus.IN_TRAVEL);
  });

  it('CANCELLED gana sobre IN_TRAVEL local', () => {
    const server = [sampleOrder({ id: 1, status: OrderStatus.CANCELLED })];
    const snapshots = {
      1: {
        ...sampleOrder({ id: 1, status: OrderStatus.IN_TRAVEL }),
        _localStatus: OrderStatus.IN_TRAVEL,
        _pendingMutations: 1,
      },
    };
    const merged = mergeOrdersWithSnapshots(server, snapshots, { 1: 1 });
    expect(merged[0].status).toBe(OrderStatus.CANCELLED);
  });

  it('DELIVERED local + ASSIGNED server → IN_TRAVEL/DELIVERED local', () => {
    const server = [sampleOrder({ id: 1, status: OrderStatus.ASSIGNED })];
    const snapshots = {
      1: {
        ...sampleOrder({ id: 1, status: OrderStatus.ASSIGNED }),
        _localStatus: OrderStatus.DELIVERED,
        _pendingMutations: 2,
        _syncPendingDelivered: true,
      },
    };
    const merged = mergeOrdersWithSnapshots(server, snapshots, { 1: 2 });
    expect(merged[0].status).toBe(OrderStatus.DELIVERED);
    expect(merged[0]._syncPendingDelivered).toBe(true);
  });
});
