import AsyncStorage from '@react-native-async-storage/async-storage';
import type { OrderResponse } from '../types/order';
import { STORAGE_KEYS } from './types';
import type { StorageAdapter } from './mutation-store';

export class OrderCache {
  constructor(private readonly storage: StorageAdapter = AsyncStorage) {}

  async save(orders: OrderResponse[]): Promise<void> {
    await this.storage.setItem(STORAGE_KEYS.ordersCache, JSON.stringify(orders));
  }

  async load(): Promise<OrderResponse[]> {
    const raw = await this.storage.getItem(STORAGE_KEYS.ordersCache);
    if (!raw) return [];
    try {
      return JSON.parse(raw) as OrderResponse[];
    } catch {
      return [];
    }
  }

  async clear(): Promise<void> {
    await this.storage.setItem(STORAGE_KEYS.ordersCache, '[]');
  }
}

export const orderCache = new OrderCache();
