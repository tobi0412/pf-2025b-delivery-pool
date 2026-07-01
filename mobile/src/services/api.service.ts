import axios from 'axios';
import { OrderStatus, PedidoResponse, OrderStatusType } from '../types/pedido';
import { API_CONFIG } from '../config/api.config';
import { supabase } from '../lib/supabaseClient';

const RIDER_ACTIVE_STATUSES: OrderStatusType[] = [
  OrderStatus.ASSIGNED,
  OrderStatus.IN_TRAVEL,
  OrderStatus.RETURNING,
  OrderStatus.AWAITING_ADDRESS_FIX,
  OrderStatus.AWAITING_MERCHANT_REMEDIATION,
  OrderStatus.AWAITING_MERCHANT_CLOSED_CONFIRM,
];

const api = axios.create({
  baseURL: API_CONFIG.API_BASE_URL,
  timeout: API_CONFIG.TIMEOUT,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(async (config) => {
  try {
    if (supabase) {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
  } catch {
    /* sin sesión Supabase */
  }
  return config;
});

/** Solo completa coords en BD si estaban vacías (backfill tras geocode en app). */
export const ubicacionApi = {
  persistirComercioSiFaltaban: async (
    businessId: number,
    latitude: number,
    longitude: number
  ): Promise<void> => {
    await api.patch(`/businesses/${businessId}/coordinates`, { latitude, longitude });
  },
  persistirDestinoPedidoSiFaltaban: async (
    orderId: number,
    latitude: number,
    longitude: number
  ): Promise<void> => {
    await api.patch(`/orders/${orderId}/destination-coordinates`, { latitude, longitude });
  },
};

export const pedidosApi = {
  /** Pedidos activos del JWT (riderId solo se usa para caché offline). */
  obtenerActivosPorRepartidor: async (_riderId: number): Promise<PedidoResponse[]> => {
    const response = await api.get<{ content: PedidoResponse[] }>('/orders/page', {
      params: {
        statuses: RIDER_ACTIVE_STATUSES.join(','),
        page: 0,
        size: 50,
      },
    });
    return response.data.content ?? [];
  },

  /** Pedidos READY asignados al repartidor (solo lectura). */
  obtenerPendientesPool: async (_riderId: number): Promise<PedidoResponse[]> => {
    const response = await api.get<PedidoResponse[]>('/orders/pending');
    return response.data;
  },

  obtenerHistorialEntregados: async (_riderId: number): Promise<PedidoResponse[]> => {
    const response = await api.get<PedidoResponse[]>('/orders', {
      params: { status: 'DELIVERED' },
    });
    return response.data.slice(0, 30);
  },

  obtenerPorId: async (pedidoId: number): Promise<PedidoResponse> => {
    const response = await api.get<PedidoResponse>(`/orders/${pedidoId}`);
    return response.data;
  },

  /** PATCH /api/orders/{id}/status */
  actualizarEstado: async (
    pedidoId: number,
    status: OrderStatusType
  ): Promise<PedidoResponse> => {
    const url = `/orders/${pedidoId}/status`;
    console.log('🔵 Actualizando estado del pedido:', pedidoId, '→', status);
    try {
      const response = await api.patch<PedidoResponse>(url, { status });
      console.log('✅ Estado actualizado correctamente');
      return response.data;
    } catch (error: unknown) {
      const err = error as { response?: { data?: { message?: string } }; message?: string };
      console.error(
        '❌ Error al actualizar estado:',
        err.response?.data?.message || err.message
      );
      throw error;
    }
  },

  reportarIncidencia: async (
    pedidoId: number,
    code: string,
    notes?: string,
    riderLocation?: { latitude: number; longitude: number } | null
  ): Promise<void> => {
    await api.post(`/orders/${pedidoId}/incidents`, {
      code,
      notes: notes ?? '',
      rider_latitude: riderLocation?.latitude ?? null,
      rider_longitude: riderLocation?.longitude ?? null,
    });
  },

  marcarDevolucionEnComercio: async (pedidoId: number): Promise<PedidoResponse> => {
    const { data } = await api.post<PedidoResponse>(`/orders/${pedidoId}/mark-at-merchant`);
    return data;
  },
};

export default api;
