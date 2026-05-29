import { BusinessInfo } from '../types/pedido';

type BusinessSource = {
  id: number;
  name: string;
  address?: string;
  phone?: string | null;
};

export function mergeSettlementBusinesses(
  fromOrders: BusinessSource[],
  paymentBusinessIds: number[]
): BusinessInfo[] {
  const map = new Map<number, BusinessInfo>();
  for (const b of fromOrders) {
    if (b?.id) {
      map.set(b.id, {
        id: b.id,
        name: b.name,
        address: b.address ?? '',
        phone: b.phone ?? null,
      });
    }
  }
  for (const businessId of paymentBusinessIds) {
    if (!map.has(businessId)) {
      map.set(businessId, {
        id: businessId,
        name: `Comercio #${businessId}`,
        address: '',
      });
    }
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'));
}
