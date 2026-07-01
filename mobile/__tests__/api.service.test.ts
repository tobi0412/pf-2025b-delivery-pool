jest.mock('../src/lib/supabaseClient', () => ({
  supabase: {
    auth: {
      getSession: jest.fn().mockResolvedValue({ data: { session: { access_token: 'jwt' } } }),
    },
  },
}));

jest.mock('axios', () => {
  const actual = jest.requireActual('axios');
  const mockApi = {
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
    interceptors: { request: { use: jest.fn() } },
  };
  return {
    ...actual,
    __esModule: true,
    default: {
      ...actual.default,
      create: jest.fn(() => mockApi),
      isAxiosError: actual.default.isAxiosError,
    },
    create: jest.fn(() => mockApi),
    isAxiosError: actual.isAxiosError,
  };
});

import axios from 'axios';
import api, { pedidosApi, ubicacionApi } from '../src/services/api.service';
import { OrderStatus } from '../src/types/pedido';

const mockApi = (axios.create as jest.Mock)();

describe('api.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('pedidosApi.obtenerActivosPorRepartidor trae todos los estados activos del rider', async () => {
    mockApi.get.mockResolvedValueOnce({
      data: {
        content: [
          { id: 1, status: 'ASSIGNED' },
          { id: 2, status: 'IN_TRAVEL' },
          { id: 3, status: 'AWAITING_ADDRESS_FIX' },
        ],
      },
    });
    const orders = await pedidosApi.obtenerActivosPorRepartidor(7);
    expect(orders).toHaveLength(3);
    expect(mockApi.get).toHaveBeenCalledWith('/orders/page', {
      params: {
        statuses:
          'ASSIGNED,IN_TRAVEL,RETURNING,AWAITING_ADDRESS_FIX,AWAITING_MERCHANT_REMEDIATION,AWAITING_MERCHANT_CLOSED_CONFIRM',
        page: 0,
        size: 50,
      },
    });
  });

  it('pedidosApi.obtenerPendientesPool y historial', async () => {
    mockApi.get.mockResolvedValueOnce({ data: [{ id: 3 }] });
    await expect(pedidosApi.obtenerPendientesPool(7)).resolves.toEqual([{ id: 3 }]);
    mockApi.get.mockResolvedValueOnce({ data: [{ id: 4 }, { id: 5 }] });
    await expect(pedidosApi.obtenerHistorialEntregados(7)).resolves.toHaveLength(2);
  });

  it('pedidosApi.actualizarEstado y reportarIncidencia', async () => {
    mockApi.patch.mockResolvedValue({ data: { id: 1, status: OrderStatus.IN_TRAVEL } });
    await pedidosApi.actualizarEstado(1, OrderStatus.IN_TRAVEL);
    mockApi.post.mockResolvedValue({});
    await pedidosApi.reportarIncidencia(1, 'CLIENT_ABSENT', 'notas');
    expect(mockApi.post).toHaveBeenCalledWith('/orders/1/incidents', {
      code: 'CLIENT_ABSENT',
      notes: 'notas',
      rider_latitude: null,
      rider_longitude: null,
    });
  });

  it('ubicacionApi persiste coordenadas', async () => {
    mockApi.patch.mockResolvedValue({});
    await ubicacionApi.persistirComercioSiFaltaban(1, -34.6, -58.38);
    await ubicacionApi.persistirDestinoPedidoSiFaltaban(2, -34.61, -58.39);
    expect(mockApi.patch).toHaveBeenCalledTimes(2);
  });

  it('export default api es instancia axios', () => {
    expect(api.get).toBeDefined();
  });
});
