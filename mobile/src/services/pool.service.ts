import api from './api.service';
import { cachedQuery, invalidateQueryPrefix, type CachedQueryOptions } from './query-cache';

const poolKey = (poolId: number) => `pool:${poolId}`;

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
  get: async (poolId: number, options?: CachedQueryOptions): Promise<PoolInfo> => {
    return cachedQuery(
      poolKey(poolId),
      async () => {
        const { data } = await api.get<PoolInfo>(`/pools/${poolId}`);
        return data;
      },
      options
    );
  },

  terms: async (poolId: number, options?: CachedQueryOptions): Promise<PoolTerms> => {
    return cachedQuery(
      `${poolKey(poolId)}:terms`,
      async () => {
        const { data } = await api.get<PoolTerms>(`/pools/${poolId}/terms`);
        return data;
      },
      options
    );
  },

  payoutInfo: async (poolId: number, options?: CachedQueryOptions): Promise<PayoutInfo> => {
    return cachedQuery(
      `${poolKey(poolId)}:payout`,
      async () => {
        const { data } = await api.get<PayoutInfo>(`/pools/${poolId}/payout-info`);
        return data;
      },
      options
    );
  },

  myComplianceEvents: async (
    limit = 20,
    options?: CachedQueryOptions
  ): Promise<ComplianceEvent[]> => {
    return cachedQuery(
      'compliance-events',
      async () => {
        const { data } = await api.get<ComplianceEvent[]>('/riders/me/compliance-events', {
          params: { limit },
        });
        return data;
      },
      options
    );
  },

  invalidatePoolCache: (poolId: number): void => {
    invalidateQueryPrefix(poolKey(poolId));
  },
};
