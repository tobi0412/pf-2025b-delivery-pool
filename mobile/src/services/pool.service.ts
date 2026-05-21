import api from './api.service';

export type PoolInfo = {
  id: number;
  name: string;
  hourly_rate: number | null;
  operation_radius_meters: number | null;
  center_latitude: number | null;
  center_longitude: number | null;
  active: boolean;
};

export type PoolTerms = {
  pool_id: number;
  terms_version: string;
  terms_text: string | null;
};

export type PayoutInfo = {
  admin_payout_cbu: string | null;
  admin_payout_alias: string | null;
  my_payout_cbu: string | null;
  my_payout_alias: string | null;
};

export type ComplianceEvent = {
  id: number;
  code: string;
  occurred_at: string;
  metadata_json?: string | null;
};

export const poolApi = {
  get: async (poolId: number): Promise<PoolInfo> => {
    const { data } = await api.get<PoolInfo>(`/pools/${poolId}`);
    return data;
  },

  terms: async (poolId: number): Promise<PoolTerms> => {
    const { data } = await api.get<PoolTerms>(`/pools/${poolId}/terms`);
    return data;
  },

  payoutInfo: async (poolId: number): Promise<PayoutInfo> => {
    const { data } = await api.get<PayoutInfo>(`/pools/${poolId}/payout-info`);
    return data;
  },

  myComplianceEvents: async (limit = 20): Promise<ComplianceEvent[]> => {
    const { data } = await api.get<ComplianceEvent[]>('/riders/me/compliance-events', {
      params: { limit },
    });
    return data;
  },
};
