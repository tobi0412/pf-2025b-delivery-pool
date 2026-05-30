import axios from 'axios';
import { API_CONFIG } from '../config/api.config';
import { supabase } from '../lib/supabaseClient';
import { isWithinCheckInWindow, uniqueBookingRequests } from '../utils/shift-format';
import { cachedQuery, invalidateQuery, type CachedQueryOptions } from './query-cache';

const SHIFT_RESERVATIONS_KEY = 'shift-reservations';
const SHIFT_HISTORY_KEY = 'shift-history';

const api = axios.create({
  baseURL: API_CONFIG.API_BASE_URL,
  timeout: API_CONFIG.TIMEOUT,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use(async (config) => {
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

export type ShiftSlotAvailability = {
  slot_id: number;
  pool_id: number;
  service_date: string;
  day_of_week: string | null;
  start_time: string;
  end_time: string;
  label: string | null;
  max_motorcycles: number;
  booked_count: number;
  spots_remaining: number;
};

export type ShiftReservation = {
  id: number;
  rider_id: number;
  rider_name: string;
  pool_id: number;
  slot_id: number;
  service_date: string;
  start_time: string;
  end_time: string;
  slot_label: string | null;
  checked_in: boolean;
  checked_in_at?: string | null;
  checked_out_at?: string | null;
};

export type ShiftHistoryEvent = {
  id: number;
  reservation_id: number | null;
  rider_id: number;
  rider_name: string;
  pool_id: number;
  slot_id: number;
  service_date: string;
  start_time: string;
  end_time: string;
  slot_label: string | null;
  event_type: string;
  occurred_at: string;
  metadata_json?: string | null;
};

/** @deprecated use ShiftReservation */
export type RiderShiftBooking = ShiftReservation;

export type PoolJoinPreview = {
  pool_id: number;
  pool_name: string;
  invitee_type: string;
  terms_version: string;
  terms_text: string | null;
};

export const shiftApi = {
  joinPreview: async (invitationToken: string): Promise<PoolJoinPreview> => {
    const { data } = await api.get<PoolJoinPreview>('/pools/join-preview', {
      params: { token: invitationToken },
    });
    return data;
  },

  availability: async (
    poolId: number,
    from: string,
    to: string,
    invitationToken?: string
  ): Promise<ShiftSlotAvailability[]> => {
    const params: Record<string, string> = { from, to };
    if (invitationToken) {
      params.invitation_token = invitationToken;
    }
    const { data } = await api.get<ShiftSlotAvailability[]>(
      `/pools/${poolId}/shift-slots/availability`,
      { params }
    );
    return data;
  },

  joinPool: async (
    invitationToken: string,
    reservationRequests: { slot_id: number; service_date: string }[],
    terms?: { terms_version: string; terms_accepted: boolean }
  ): Promise<void> => {
    await api.post('/riders/me/join-pool', {
      invitation_token: invitationToken,
      reservation_requests: uniqueBookingRequests(reservationRequests),
      terms_version: terms?.terms_version,
      terms_accepted: terms?.terms_accepted,
    });
    shiftApi.invalidateReservationsCache();
  },

  poolTerms: async (
    poolId: number,
    invitationToken: string
  ): Promise<{ pool_id: number; terms_version: string; terms_text: string | null }> => {
    const { data } = await api.get(`/pools/${poolId}/terms`, {
      params: { invitation_token: invitationToken },
    });
    return data;
  },

  myReservations: async (options?: CachedQueryOptions): Promise<ShiftReservation[]> => {
    return cachedQuery(
      SHIFT_RESERVATIONS_KEY,
      async () => {
        const { data } = await api.get<ShiftReservation[]>('/riders/me/shift-reservations');
        return data;
      },
      options
    );
  },

  myHistory: async (
    from: string,
    to: string,
    options?: CachedQueryOptions
  ): Promise<ShiftHistoryEvent[]> => {
    const key = `${SHIFT_HISTORY_KEY}:${from}:${to}`;
    return cachedQuery(
      key,
      async () => {
        const { data } = await api.get<ShiftHistoryEvent[]>('/riders/me/shift-history', {
          params: { from, to },
        });
        return data;
      },
      options
    );
  },

  /** @deprecated use myReservations */
  myBookings: async (options?: CachedQueryOptions): Promise<ShiftReservation[]> =>
    shiftApi.myReservations(options),

  invalidateReservationsCache: (): void => {
    invalidateQuery(SHIFT_RESERVATIONS_KEY);
  },

  /** @deprecated use invalidateReservationsCache */
  invalidateBookingsCache: (): void => {
    shiftApi.invalidateReservationsCache();
  },

  cancelReservation: async (reservationId: number): Promise<void> => {
    await api.delete(`/shift-reservations/${reservationId}`);
    shiftApi.invalidateReservationsCache();
  },

  /** @deprecated use cancelReservation */
  cancelBooking: async (reservationId: number): Promise<void> =>
    shiftApi.cancelReservation(reservationId),

  checkIn: async (reservationId: number): Promise<ShiftReservation> => {
    const { data } = await api.post<ShiftReservation>(`/shift-reservations/${reservationId}/check-in`);
    shiftApi.invalidateReservationsCache();
    return data;
  },

  checkOut: async (reservationId: number): Promise<ShiftReservation> => {
    const { data } = await api.post<ShiftReservation>(`/shift-reservations/${reservationId}/check-out`);
    shiftApi.invalidateReservationsCache();
    return data;
  },

  createReservation: async (
    poolId: number,
    slotId: number,
    serviceDate: string
  ): Promise<ShiftReservation> => {
    const { data } = await api.post<ShiftReservation>(`/pools/${poolId}/shift-reservations`, {
      slot_id: slotId,
      service_date: serviceDate,
    });
    shiftApi.invalidateReservationsCache();
    if (
      !data.checked_in &&
      isWithinCheckInWindow(data.service_date, data.start_time, data.end_time)
    ) {
      return shiftApi.checkIn(data.id);
    }
    return data;
  },

  createReservations: async (
    poolId: number,
    requests: { slot_id: number; service_date: string }[]
  ): Promise<void> => {
    for (const req of uniqueBookingRequests(requests)) {
      await shiftApi.createReservation(poolId, req.slot_id, req.service_date);
    }
  },

  /** @deprecated use createReservation */
  createBooking: async (
    poolId: number,
    slotId: number,
    serviceDate: string
  ): Promise<ShiftReservation> => shiftApi.createReservation(poolId, slotId, serviceDate),

  /** @deprecated use createReservations */
  createBookings: async (
    poolId: number,
    requests: { slot_id: number; service_date: string }[]
  ): Promise<void> => shiftApi.createReservations(poolId, requests),
};
