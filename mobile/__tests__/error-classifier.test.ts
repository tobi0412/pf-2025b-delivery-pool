import {
  classifyHttpError,
  reconcileInvalidTransition,
} from '../src/offline/error-classifier';
import { OrderStatus } from '../src/types/pedido';
import { sampleOrder } from './offline-test-helpers';

describe('error-classifier', () => {
  const baseMutation = {
    id: 'm1',
    type: 'ORDER_STATUS' as const,
    orderId: 1,
    payload: { status: OrderStatus.IN_TRAVEL },
    clientSequence: 1,
    createdAt: '2026-01-01T10:00:00.000Z',
    expectedStatusBefore: OrderStatus.ASSIGNED,
    attempts: 0,
    state: 'pending' as const,
  };

  it('400 + servidor ya DELIVERED cuando pedíamos IN_TRAVEL → ack', () => {
    const outcome = reconcileInvalidTransition(
      baseMutation,
      sampleOrder({ status: OrderStatus.DELIVERED }),
      5
    );
    expect(outcome.action).toBe('ack');
  });

  it('CANCELLED → conflict', () => {
    const outcome = reconcileInvalidTransition(
      baseMutation,
      sampleOrder({ status: OrderStatus.CANCELLED }),
      5
    );
    expect(outcome.action).toBe('conflict');
  });

  it('timeout/red → retry', () => {
    const outcome = classifyHttpError(
      { code: 'ERR_NETWORK', message: 'Network Error' },
      baseMutation,
      null,
      5
    );
    expect(outcome.action).toBe('retry');
  });

  it('401 → pause', () => {
    const outcome = classifyHttpError(
      { response: { status: 401 } },
      baseMutation,
      null,
      5
    );
    expect(outcome.action).toBe('pause');
  });

  it('404 → conflict', () => {
    const outcome = classifyHttpError(
      { response: { status: 404 } },
      baseMutation,
      null,
      5
    );
    expect(outcome.action).toBe('conflict');
  });
});
