import axios from 'axios';
import { API_CONFIG } from '../config/api.config';
import { supabase } from '../lib/supabaseClient';
import { uniqueBookingRequests } from '../utils/shift-format';
import { cachedQuery, invalidateQuery, type CachedQueryOptions } from './query-cache';

const SHIFT_BOOKINGS_KEY = 'shift-bookings';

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

export type RiderShiftBooking = {
  id: number;
  rider_id: number;
  rider_name: string;
  pool_id: number;
  slot_id: number;
  service_date: string;
  start_time: string;
  end_time: string;
  slot_label: string | null;
  status: string;
  late_cancel: boolean;
  checked_in_at?: string | null;
  checked_out_at?: string | null;
};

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
    bookingRequests: { slot_id: number; service_date: string }[],
    terms?: { terms_version: string; terms_accepted: boolean }
  ): Promise<void> => {
    await api.post('/riders/me/join-pool', {
      invitation_token: invitationToken,
      booking_requests: bookingRequests,
      terms_version: terms?.terms_version,
      terms_accepted: terms?.terms_accepted,
    });
    shiftApi.invalidateBookingsCache();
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

  myBookings: async (options?: CachedQueryOptions): Promise<RiderShiftBooking[]> => {
    return cachedQuery(
      SHIFT_BOOKINGS_KEY,
      async () => {
        const { data } = await api.get<RiderShiftBooking[]>('/riders/me/shift-bookings');
        return data;
      },
      options
    );
  },

  invalidateBookingsCache: (): void => {
    invalidateQuery(SHIFT_BOOKINGS_KEY);
  },

  cancelBooking: async (bookingId: number): Promise<void> => {
    await api.delete(`/shift-bookings/${bookingId}`);
    shiftApi.invalidateBookingsCache();
  },

  checkIn: async (bookingId: number): Promise<RiderShiftBooking> => {
    const { data } = await api.post<RiderShiftBooking>(`/shift-bookings/${bookingId}/check-in`);
    shiftApi.invalidateBookingsCache();
    return data;
  },

  checkOut: async (bookingId: number): Promise<RiderShiftBooking> => {
    const { data } = await api.post<RiderShiftBooking>(`/shift-bookings/${bookingId}/check-out`);
    shiftApi.invalidateBookingsCache();
    return data;
  },

  createBooking: async (
    poolId: number,
    slotId: number,
    serviceDate: string
  ): Promise<RiderShiftBooking> => {
    const { data } = await api.post<RiderShiftBooking>(`/pools/${poolId}/shift-bookings`, {
      slot_id: slotId,
      service_date: serviceDate,
    });
    shiftApi.invalidateBookingsCache();
    return data;
  },

  createBookings: async (
    poolId: number,
    requests: { slot_id: number; service_date: string }[]
  ): Promise<void> => {
    for (const req of uniqueBookingRequests(requests)) {
      await shiftApi.createBooking(poolId, req.slot_id, req.service_date);
    }
  },
};
