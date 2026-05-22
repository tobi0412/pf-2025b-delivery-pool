import type { PedidoResponse } from '../src/types/pedido';
import type { StorageAdapter } from '../src/offline/mutation-store';

export function createMemoryStorage(): StorageAdapter & { data: Record<string, string> } {
  const data: Record<string, string> = {};
  return {
    data,
    async getItem(key: string) {
      return data[key] ?? null;
    },
    async setItem(key: string, value: string) {
      data[key] = value;
    },
  };
}

export function sampleOrder(overrides: Partial<PedidoResponse> = {}): PedidoResponse {
  return {
    id: 1,
    description: 'Pedido test',
    destination_address: 'Calle 123',
    status: 'ASSIGNED',
    business: { id: 10, name: 'Comercio', address: 'Av. Siempre Viva' },
    rider: { id: 5, name: 'Rider Test' },
    amount: 100,
    creation_date: '2026-01-01T10:00:00',
    notes: null,
    client_phone: null,
    estimated_ready_time: null,
    payment_method: 'CASH',
    ...overrides,
  };
}
