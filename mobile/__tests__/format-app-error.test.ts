import axios from 'axios';
import { formatAppError } from '../src/utils/errors';

describe('formatAppError', () => {
  it('extrae message del body en errores axios 409', () => {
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
        data: {
          message: 'Debés hacer check-in antes de finalizar el turno.',
        },
      }
    );

    expect(formatAppError(error)).toBe('Debés hacer check-in antes de finalizar el turno.');
  });

  it('cubre 404, 409 genérico, status genérico y auth codes', () => {
    const err404 = new axios.AxiosError('x', 'ERR', undefined, undefined, {
      status: 404,
      statusText: '',
      headers: {},
      config: {} as never,
      data: {},
    });
    expect(formatAppError(err404)).toMatch(/No se encontró el recurso/);

    const err409 = new axios.AxiosError('x', 'ERR', undefined, undefined, {
      status: 409,
      statusText: '',
      headers: {},
      config: {} as never,
      data: {},
    });
    expect(formatAppError(err409)).toMatch(/conflicto/);

    const err500 = new axios.AxiosError('x', 'ERR', undefined, undefined, {
      status: 500,
      statusText: '',
      headers: {},
      config: {} as never,
      data: {},
    });
    expect(formatAppError(err500)).toMatch(/Error del servidor \(500\)/);

    expect(
      formatAppError({ message: 'User already registered', code: 'user_already_exists', status: 400 }),
    ).toMatch(/ya está registrado/);
    expect(
      formatAppError({ message: 'Invalid email', code: 'email_address_invalid', status: 400 }),
    ).toMatch(/email no es válido/);
    expect(
      formatAppError({ message: 'Password too weak', code: 'weak_password', status: 400 }),
    ).toMatch(/contraseña es débil/);
    expect(formatAppError({ message: 'Rate limit exceeded', code: 'rate_limit', status: 429 })).toMatch(
      /Demasiados intentos/,
    );
  });
});
