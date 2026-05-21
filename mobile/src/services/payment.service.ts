import api from './api.service';
import { PedidoResponse } from '../types/pedido';
import { BusinessInfo } from '../types/pedido';
import { mergeSettlementBusinesses } from '../utils/settlement-businesses';

export type CashSettlementRequest = {
  rider_id: number;
  business_id: number;
  amount: number;
};

export type PaymentRecord = {
  id: number;
  rider_id: number | null;
  business_id: number | null;
  order_id: number | null;
  type: string;
  amount: number;
  status: string;
  created_at: string;
};

export const paymentApi = {
  liquidarEfectivo: async (body: CashSettlementRequest): Promise<void> => {
    await api.post('/payments/cash-settlement', body);
  },

  listPayments: async (riderId: number): Promise<PaymentRecord[]> => {
    const { data } = await api.get<PaymentRecord[]>('/payments', {
      params: { riderId },
    });
    return data;
  },

  fetchSettlementBusinesses: async (
    riderId: number,
    activeOrders: PedidoResponse[] = []
  ): Promise<BusinessInfo[]> => {
    const [historyOrders, payments] = await Promise.all([
      api
        .get<PedidoResponse[]>('/orders', { params: { riderId } })
        .then((res) => res.data)
        .catch(() => [] as PedidoResponse[]),
      paymentApi.listPayments(riderId).catch(() => [] as PaymentRecord[]),
    ]);

    const orderBusinesses = [...activeOrders, ...historyOrders]
      .map((o) => o.business)
      .filter((b): b is BusinessInfo => Boolean(b?.id));

    const paymentBusinessIds = payments
      .map((p) => p.business_id)
      .filter((id): id is number => id != null && id > 0);

    return mergeSettlementBusinesses(orderBusinesses, paymentBusinessIds);
  },
};
