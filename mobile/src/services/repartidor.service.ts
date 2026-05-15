import api from './api.service';
import { RepartidorResponse, VehicleType } from '../types/repartidor';

/** Cuerpo esperado por PUT /api/riders/{id} (RiderCreateDTO). */
function riderToUpdateBody(r: RepartidorResponse) {
  return {
    first_name: r.first_name,
    surname: r.surname,
    email: r.email,
    phone: r.phone,
    identification: r.identification,
    type: r.type as VehicleType,
    license_plate: r.license_plate,
    available: r.available,
    active: r.active,
    latitude: r.latitude,
    longitude: r.longitude,
    pool_id: r.pool_id ?? undefined,
    current_cash_amount: r.current_cash_amount ?? undefined,
    cash_limit: r.cash_limit ?? undefined,
  };
}

export const repartidorApi = {
  obtenerTodos: async (): Promise<RepartidorResponse[]> => {
    const response = await api.get<RepartidorResponse[]>('/riders');
    return response.data;
  },

  obtenerDisponibles: async (): Promise<RepartidorResponse[]> => {
    const response = await api.get<RepartidorResponse[]>('/riders/available');
    return response.data;
  },

  obtenerPorId: async (id: number): Promise<RepartidorResponse> => {
    const response = await api.get<RepartidorResponse>(`/riders/${id}`);
    return response.data;
  },

  marcarDisponible: async (id: number): Promise<RepartidorResponse> => {
    const current = await repartidorApi.obtenerPorId(id);
    await api.put(`/riders/${id}`, riderToUpdateBody({ ...current, available: true }));
    return repartidorApi.obtenerPorId(id);
  },

  marcarNoDisponible: async (id: number): Promise<void> => {
    const current = await repartidorApi.obtenerPorId(id);
    await api.put(`/riders/${id}`, riderToUpdateBody({ ...current, available: false }));
  },

  /** PATCH /api/riders/{id}/availability */
  patchAvailability: async (id: number, available: boolean): Promise<RepartidorResponse> => {
    const response = await api.patch<RepartidorResponse>(`/riders/${id}/availability`, { available });
    return response.data;
  },

  obtenerSaldoEfectivo: async (
    id: number
  ): Promise<{ current_cash_amount: number; cash_limit: number; cash_settlement_blocked: boolean }> => {
    const response = await api.get(`/riders/${id}/cash-balance`);
    return response.data;
  },

  /** POST /api/riders/link-account — vincula JWT Supabase al rider con el mismo email (SPEC §16.3). */
  vincularCuentaSupabase: async (): Promise<void> => {
    await api.post('/riders/link-account');
  },
};
