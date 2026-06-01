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
});
