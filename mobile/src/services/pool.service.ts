import api from './api.service';
import { cachedQuery, invalidateQueryPrefix, type CachedQueryOptions } from './query-cache';
import { parseCursorPage, type CursorPage } from '../utils/cursor-page';
import type {
  PoolDiscoveryCard,
  PoolJoinRequest,
  PoolJoinRequestCompleteBody,
  PoolJoinRequestCreateBody,
} from '../types/pool-discovery';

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

  myComplianceEventsPage: async (
    beforeId: number | null = null,
    limit = 20,
    options?: CachedQueryOptions
  ): Promise<CursorPage<ComplianceEvent>> => {
    const fetchPage = async (): Promise<CursorPage<ComplianceEvent>> => {
      const params: Record<string, number> = { limit };
      if (beforeId != null) params.before_id = beforeId;
      const { data } = await api.get<CursorPage<ComplianceEvent> | ComplianceEvent[]>(
        '/riders/me/compliance-events',
        { params }
      );
      return parseCursorPage(data);
    };
    if (beforeId == null) {
      return cachedQuery('compliance-events', fetchPage, options);
    }
    return fetchPage();
  },

  myComplianceEvents: async (
    limit = 20,
    options?: CachedQueryOptions
  ): Promise<ComplianceEvent[]> => {
    const page = await poolApi.myComplianceEventsPage(null, limit, options);
    return page.items;
  },

  invalidatePoolCache: (poolId: number): void => {
    invalidateQueryPrefix(poolKey(poolId));
  },

  discover: async (lat: number, lon: number, options?: CachedQueryOptions): Promise<PoolDiscoveryCard[]> => {
    return cachedQuery(
      `pools:discover:${lat.toFixed(3)},${lon.toFixed(3)}`,
      async () => {
        const { data } = await api.get<PoolDiscoveryCard[]>('/pools/discover', {
          params: { lat, lon },
        });
        return data;
      },
      { ttlMs: 30_000, ...options }
    );
  },

  discoverMe: async (options?: CachedQueryOptions): Promise<PoolDiscoveryCard[]> => {
    return cachedQuery(
      'pools:discover:me',
      async () => {
        const { data } = await api.get<PoolDiscoveryCard[]>('/pools/discover/me');
        return data;
      },
      { ttlMs: 30_000, ...options }
    );
  },

  createJoinRequest: async (
    poolId: number,
    body: PoolJoinRequestCreateBody
  ): Promise<PoolJoinRequest> => {
    const { data } = await api.post<PoolJoinRequest>(`/pools/${poolId}/join-requests`, body);
    invalidateQueryPrefix('pools:discover');
    return data;
  },

  myJoinRequests: async (options?: CachedQueryOptions): Promise<PoolJoinRequest[]> => {
    return cachedQuery(
      'join-requests:mine',
      async () => {
        const { data } = await api.get<PoolJoinRequest[]>('/riders/me/join-requests');
        return data;
      },
      options
    );
  },

  completeJoinRequest: async (
    poolId: number,
    requestId: number,
    body: PoolJoinRequestCompleteBody
  ): Promise<PoolJoinRequest> => {
    const { data } = await api.post<PoolJoinRequest>(
      `/pools/${poolId}/join-requests/${requestId}/complete`,
      body
    );
    invalidateQueryPrefix('join-requests');
    invalidateQueryPrefix('pools:discover');
    return data;
  },

  cancelJoinRequest: async (poolId: number, requestId: number): Promise<void> => {
    await api.delete(`/pools/${poolId}/join-requests/${requestId}`);
    invalidateQueryPrefix('join-requests');
    invalidateQueryPrefix('pools:discover');
  },
};
