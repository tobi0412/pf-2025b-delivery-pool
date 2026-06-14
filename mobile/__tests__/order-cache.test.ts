import { OrderCache } from '../src/offline/order-cache';
import { createMemoryStorage, sampleOrder } from './offline-test-helpers';

describe('order-cache', () => {
  it('save y load persisten pedidos', async () => {
    const storage = createMemoryStorage();
    const cache = new OrderCache(storage);
    await cache.save([sampleOrder()]);
    await expect(cache.load()).resolves.toHaveLength(1);
  });

  it('load retorna [] con JSON inválido', async () => {
    const storage = createMemoryStorage();
    await storage.setItem('@dp/offline/orders/cache/v1', '{bad');
    const cache = new OrderCache(storage);
    await expect(cache.load()).resolves.toEqual([]);
  });

  it('clear vacía cache', async () => {
    const storage = createMemoryStorage();
    const cache = new OrderCache(storage);
    await cache.save([sampleOrder()]);
    await cache.clear();
    await expect(cache.load()).resolves.toEqual([]);
  });
});
