import api from './api.service';
import { RepartidorResponse } from '../types/repartidor';

export const repartidorApi = {
  obtenerTodos: async (): Promise<RepartidorResponse[]> => {
    const response = await api.get<RepartidorResponse[]>('/repartidores');
    return response.data;
  },

  obtenerDisponibles: async (): Promise<RepartidorResponse[]> => {
    const response = await api.get<RepartidorResponse[]>('/repartidores/disponibles');
    return response.data;
  },

  obtenerPorId: async (id: number): Promise<RepartidorResponse> => {
    const response = await api.get<RepartidorResponse>(`/repartidores/${id}`);
    return response.data;
  },

  marcarDisponible: async (id: number): Promise<RepartidorResponse> => {
    const response = await api.patch<RepartidorResponse>(`/repartidores/${id}/disponible`);
    return response.data;
  },

  marcarNoDisponible: async (id: number): Promise<RepartidorResponse> => {
    const response = await api.patch<RepartidorResponse>(`/repartidores/${id}/no-disponible`);
    return response.data;
  },
};

