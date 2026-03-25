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
};
