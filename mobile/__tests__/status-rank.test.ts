import { maxStatus, statusRank, isAllowedLocalTransition } from '../src/offline/status-rank';
import { OrderStatus } from '../src/types/pedido';

describe('status-rank', () => {
  it('ordena estados operativos', () => {
    expect(statusRank(OrderStatus.ASSIGNED)).toBeLessThan(statusRank(OrderStatus.IN_TRAVEL));
    expect(statusRank(OrderStatus.IN_TRAVEL)).toBeLessThan(statusRank(OrderStatus.DELIVERED));
    expect(statusRank(OrderStatus.DELIVERED)).toBeLessThan(statusRank(OrderStatus.CANCELLED));
  });

  it('maxStatus elige el más avanzado', () => {
    expect(maxStatus(OrderStatus.ASSIGNED, OrderStatus.IN_TRAVEL)).toBe(OrderStatus.IN_TRAVEL);
    expect(maxStatus(OrderStatus.IN_TRAVEL, OrderStatus.DELIVERED)).toBe(OrderStatus.DELIVERED);
    expect(maxStatus(OrderStatus.CANCELLED, OrderStatus.IN_TRAVEL)).toBe(OrderStatus.CANCELLED);
  });

  it('valida transiciones locales permitidas', () => {
    expect(isAllowedLocalTransition(OrderStatus.ASSIGNED, OrderStatus.IN_TRAVEL)).toBe(true);
    expect(isAllowedLocalTransition(OrderStatus.IN_TRAVEL, OrderStatus.DELIVERED)).toBe(true);
    expect(isAllowedLocalTransition(OrderStatus.ASSIGNED, OrderStatus.DELIVERED)).toBe(false);
  });
});
