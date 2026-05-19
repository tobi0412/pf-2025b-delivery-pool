import api from './api.service';

export type CashSettlementRequest = {
  rider_id: number;
  business_id: number;
  amount: number;
};

export const paymentApi = {
  liquidarEfectivo: async (body: CashSettlementRequest): Promise<void> => {
    await api.post('/payments/cash-settlement', body);
  },
};
