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
  obtenerMe: async (): Promise<RepartidorResponse> => {
    const response = await api.get<RepartidorResponse>('/riders/me');
    return response.data;
  },

  obtenerPorId: async (id: number): Promise<RepartidorResponse> => {
    const response = await api.get<RepartidorResponse>(`/riders/${id}`);
    return response.data;
  },

  marcarNoDisponible: async (id: number): Promise<void> => {
    const current = await repartidorApi.obtenerPorId(id);
    await api.put(`/riders/${id}`, riderToUpdateBody({ ...current, available: false }));
  },

  actualizarUbicacion: async (id: number, latitude: number, longitude: number): Promise<void> => {
    await api.patch(`/riders/${id}/location`, { latitude, longitude });
  },

  obtenerSaldoEfectivo: async (
    id: number
  ): Promise<{
    current_cash_amount: number;
    cash_limit: number;
    cash_settlement_blocked: boolean;
    settlement_required: boolean;
  }> => {
    const response = await api.get(`/riders/${id}/cash-balance`);
    return response.data;
  },

  /** POST /api/riders/link-account — vincula JWT Supabase al rider con el mismo email (SPEC §16.3). */
  vincularCuentaSupabase: async (): Promise<void> => {
    await api.post('/riders/link-account');
  },

  patchAvailability: async (id: number, available: boolean): Promise<RepartidorResponse> => {
    const { data } = await api.patch<RepartidorResponse>(`/riders/${id}/availability`, { available });
    return data;
  },

  leavePool: async (): Promise<void> => {
    await api.post('/riders/me/leave-pool');
  },
};
