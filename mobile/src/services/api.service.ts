import axios from 'axios';
import { PedidoResponse } from '../types/pedido';
import { API_CONFIG } from '../config/api.config';

const api = axios.create({
  baseURL: API_CONFIG.API_BASE_URL,
  timeout: API_CONFIG.TIMEOUT,
  headers: {
    'Content-Type': 'application/json',
  },
});

export const pedidosApi = {
  obtenerTodos: async (): Promise<PedidoResponse[]> => {
    const response = await api.get<PedidoResponse[]>('/pedidos');
    return response.data;
  },

  obtenerPendientes: async (): Promise<PedidoResponse[]> => {
    const response = await api.get<PedidoResponse[]>('/pedidos/pendientes');
    return response.data;
  },

  obtenerPorRepartidor: async (repartidorId: number): Promise<PedidoResponse[]> => {
    const response = await api.get<PedidoResponse[]>('/pedidos', {
      params: { repartidorId }
    });
    return response.data;
  },

  obtenerPorId: async (pedidoId: number): Promise<PedidoResponse> => {
    const response = await api.get<PedidoResponse>(`/pedidos/${pedidoId}`);
    return response.data;
  },

  actualizarEstado: async (
    pedidoId: number,
    estado: string,
    repartidorId?: number
  ): Promise<PedidoResponse> => {
    const url = `/pedidos/${pedidoId}/estado`;
    const payload = { estado, repartidorId };
    
    console.log('🔵 Actualizando estado del pedido:', pedidoId, '→', estado);
    
    try {
      const response = await api.patch<PedidoResponse>(url, payload);
      console.log('✅ Estado actualizado correctamente');
      return response.data;
    } catch (error: any) {
      console.error('❌ Error al actualizar estado:', error.response?.data?.message || error.message);
      throw error;
    }
  },
};

export default api;

