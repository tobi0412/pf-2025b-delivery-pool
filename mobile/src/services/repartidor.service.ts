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
    active: r.active,
    latitude: r.latitude,
    longitude: r.longitude,
    pool_id: r.pool_id ?? undefined,
    current_cash_amount: r.current_cash_amount ?? undefined,
    cash_limit: r.cash_limit ?? undefined,
    payout_cbu: r.payout_cbu ?? undefined,
    payout_alias: r.payout_alias ?? undefined,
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

  leavePool: async (): Promise<void> => {
    await api.post('/riders/me/leave-pool');
  },
};
