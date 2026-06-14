import axios from 'axios';
import { extractApiErrorMessage } from '../src/utils/api-error';

describe('api-error', () => {
  it('extrae message del body axios', () => {
    const error = new axios.AxiosError(
      'Request failed with status code 409',
      'ERR_BAD_REQUEST',
      undefined,
      undefined,
      {
        status: 409,
        statusText: 'Conflict',
        headers: {},
        config: {} as never,
        data: { message: 'Conflicto de estado' },
      },
    );
    expect(extractApiErrorMessage(error, 'fallback')).toBe('Conflicto de estado');
  });

  it('mensaje específico para 404', () => {
    const error = new axios.AxiosError(
      'Request failed',
      'ERR',
      undefined,
      undefined,
      {
        status: 404,
        statusText: 'Not Found',
        headers: {},
        config: {} as never,
        data: { message: 'Not Found' },
      },
    );
    expect(extractApiErrorMessage(error, 'fallback')).toMatch(/No se encontró el pedido/);
  });

  it('usa Error.message cuando no es axios genérico', () => {
    expect(extractApiErrorMessage(new Error('Red caída'), 'fallback')).toBe('Red caída');
  });

  it('retorna fallback para errores desconocidos', () => {
    expect(extractApiErrorMessage({}, 'Algo salió mal')).toBe('Algo salió mal');
  });
});
