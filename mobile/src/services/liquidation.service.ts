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

export type RiderHonorarioLine = {
  rider_id: number;
  rider_name: string;
  vehicle_type?: string | null;
  hours_billed: number;
  hourly_rate?: number | null;
  gross_honorario: number;
  penalties_total: number;
  bonuses_total: number;
  cash_compensation: number;
  net_honorario: number;
  cash_settlement_blocked?: boolean;
  hours_payment_blocked?: boolean;
  slots_completed: number;
};

export type HonorarioAdjustmentLine = {
  id: number;
  rider_id: number;
  type: string;
  code: string;
  amount: number;
  notes: string | null;
};

export type HonorarioPreview = {
  pool_id: number;
  liquidation_id: number;
  period_start: string;
  period_end: string;
  costo_total_pool: number;
  reconciliation_ok: boolean;
  preview: boolean;
  riders: RiderHonorarioLine[];
  adjustments: HonorarioAdjustmentLine[];
};

export const liquidationApi = {
  listByPool: async (poolId: number): Promise<LiquidationRow[]> => {
    const { data } = await api.get<LiquidationRow[]>(`/liquidations/pool/${poolId}`);
    return data;
  },

  honorarios: async (liquidationId: number): Promise<HonorarioPreview> => {
    const { data } = await api.get<HonorarioPreview>(`/liquidations/${liquidationId}/honorarios`);
    return data;
  },
};
