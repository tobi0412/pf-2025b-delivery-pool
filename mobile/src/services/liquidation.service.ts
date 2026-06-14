import api from './api.service';

export type LiquidationRow = {
  id: number;
  pool_id: number;
  period_start: string;
  period_end: string;
  status: 'OPEN' | 'CLOSED' | string;
  created_at: string;
  closed_at: string | null;
};

export type RiderPayLine = {
  rider_id: number;
  rider_name: string;
  vehicle_type?: string | null;
  hours_billed: number;
  hourly_rate?: number | null;
  gross_honorarium: number;
  penalties_total: number;
  bonuses_total: number;
  cash_compensation: number;
  net_honorarium: number;
  cash_settlement_blocked?: boolean;
  hours_payment_blocked?: boolean;
  slots_completed: number;
};

export type RiderPayAdjustmentLine = {
  id: number;
  rider_id: number;
  type: string;
  code: string;
  amount: number;
  notes: string | null;
};

export type RiderPayPreview = {
  pool_id: number;
  liquidation_id: number;
  period_start: string;
  period_end: string;
  pool_total_cost: number;
  reconciliation_ok: boolean;
  preview: boolean;
  riders: RiderPayLine[];
  adjustments: RiderPayAdjustmentLine[];
};

export const liquidationApi = {
  listByPool: async (poolId: number): Promise<LiquidationRow[]> => {
    const { data } = await api.get<LiquidationRow[]>(`/liquidations/pool/${poolId}`);
    return data;
  },

  riderPay: async (liquidationId: number): Promise<RiderPayPreview> => {
    const { data } = await api.get<RiderPayPreview>(`/liquidations/${liquidationId}/rider-pay`);
    return data;
  },
};
