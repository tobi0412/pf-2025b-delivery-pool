import api from './api.service';
import { PedidoResponse } from '../types/pedido';
import { BusinessInfo } from '../types/pedido';
import { mergeSettlementBusinesses } from '../utils/settlement-businesses';

export type CashSettlementRequest = {
  rider_id: number;
  business_id: number;
  amount: number;
  suggested_business_id?: number | null;
};

export type SettlementSuggestion = {
  suggested_business_id: number;
  suggested_business_name: string;
  reason: 'NEXT_PICKUP' | 'HIGHEST_ORIGIN_DEBT' | 'ADMIN_FALLBACK';
  message: string;
  active_order_id: number | null;
  amount_suggested: number | null;
};

export type CashSettlementRecord = {
  id: number;
  rider_id: number | null;
  rider_name: string | null;
  business_id: number | null;
  business_name: string | null;
  amount: number;
  status: 'PENDING' | 'CONFIRMED' | 'REJECTED';
  created_at: string;
  confirmed_at: string | null;
  rejected_at: string | null;
  rejection_reason: string | null;
  suggested_business_id: number | null;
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
  createCashSettlement: async (body: CashSettlementRequest): Promise<CashSettlementRecord> => {
    const { data } = await api.post<CashSettlementRecord>('/payments/cash-settlement', body);
    return data;
  },

  /** @deprecated use createCashSettlement */
  liquidarEfectivo: async (body: CashSettlementRequest): Promise<CashSettlementRecord> => {
    return paymentApi.createCashSettlement(body);
  },

  listMyCashSettlements: async (): Promise<CashSettlementRecord[]> => {
    const { data } = await api.get<CashSettlementRecord[]>('/riders/me/cash-settlements');
    return data;
  },

  getSettlementSuggestion: async (): Promise<SettlementSuggestion> => {
    const { data } = await api.get<SettlementSuggestion>('/riders/me/settlement-suggestion');
    return data;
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
