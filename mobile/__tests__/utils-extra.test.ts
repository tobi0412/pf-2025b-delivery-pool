import axios from 'axios';
import { debounceTrailing } from '../src/utils/debounce';
import { formatDevApiConnectionHint, isAxiosNetworkError } from '../src/utils/dev-api-hint';
import { formatAppError } from '../src/utils/errors';
import {
  formatManeuverInstruction,
  navigationStepsForDisplay,
} from '../src/utils/route-instructions';
import { pedidoAmount } from '../src/types/pedido';
import {
  repartidorNombreCompleto,
  riderCashAmount,
  riderCashLimit,
} from '../src/types/repartidor';
import { buildDayTabsFromDates, buildDayTabsFromWeekdays } from '../src/components/ShiftDayTabs';
import { pickActiveJoinRequest } from '../src/components/JoinRequestBanner';

describe('utils extra', () => {
  jest.useFakeTimers();

  it('debounceTrailing ejecuta fn una vez tras espera', () => {
    const fn = jest.fn();
    const debounced = debounceTrailing(fn, 200);
    debounced();
    debounced();
    expect(fn).not.toHaveBeenCalled();
    jest.advanceTimersByTime(200);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('isAxiosNetworkError detecta errores de red', () => {
    const err = new axios.AxiosError('Network Error');
    err.code = 'ERR_NETWORK';
    expect(isAxiosNetworkError(err)).toBe(true);
    expect(isAxiosNetworkError(new Error('x'))).toBe(false);
  });

  it('formatDevApiConnectionHint incluye URL del API', () => {
    expect(formatDevApiConnectionHint()).toMatch(/No se pudo conectar al API/);
  });

  it('formatAppError cubre axios, auth y genéricos', () => {
    expect(formatAppError(null)).toBe('Error desconocido');
    const err401 = new axios.AxiosError('x', 'ERR', undefined, undefined, {
      status: 401,
      statusText: '',
      headers: {},
      config: {} as never,
      data: {},
    });
    expect(formatAppError(err401)).toMatch(/No autorizado/);
    expect(formatAppError(new Error('Fallo local'))).toBe('Fallo local');
    expect(
      formatAppError({ message: 'Email not confirmed', code: 'email_not_confirmed', status: 400 }),
    ).toMatch(/Confirmá tu email/);
  });

  it('route-instructions formatea maniobras', () => {
    expect(formatManeuverInstruction('turn', 'right', 'Callao')).toMatch(/derecha/);
    const steps = navigationStepsForDisplay([
      { instruction: 'Head north', distance: 0, duration: 0, maneuverType: 'depart' },
      { instruction: 'Turn', distance: 100, duration: 10, maneuverType: 'turn' },
    ]);
    expect(steps).toHaveLength(1);
  });

  it('helpers de tipos pedido y repartidor', () => {
    expect(pedidoAmount({ amount: '1200' } as never)).toBe(1200);
    expect(repartidorNombreCompleto({ first_name: 'Ana', surname: 'Rider' } as never)).toBe(
      'Ana Rider',
    );
    expect(riderCashAmount({ current_cash_amount: 100 } as never)).toBe(100);
    expect(riderCashLimit(null)).toBe(0);
  });

  it('ShiftDayTabs helpers y JoinRequestBanner picker', () => {
    expect(buildDayTabsFromWeekdays(['MONDAY', 'FRIDAY'])).toHaveLength(2);
    expect(buildDayTabsFromDates(['2026-06-20'])).toHaveLength(1);
    expect(
      pickActiveJoinRequest([
        { id: 1, status: 'REJECTED' } as never,
        { id: 2, status: 'PENDING', pool_id: 1, pool_name: 'P' } as never,
      ]),
    ).toMatchObject({ id: 2 });
  });
});
