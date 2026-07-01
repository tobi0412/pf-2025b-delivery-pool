import type { OrderStatusType, PedidoResponse } from '../types/pedido';
import type { OfflineMutation, OrderStatusPayload } from './types';
import { isTerminalStatus, statusRank } from './status-rank';

export type MutationOutcome =
  | { action: 'ack'; order?: PedidoResponse }
  | { action: 'retry'; error: string }
  | { action: 'conflict'; message: string }
  | { action: 'pause'; error: string };

function isNetworkError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as {
    code?: string;
    message?: string;
    response?: { status?: number };
  };
  if (err.code === 'ECONNABORTED' || err.code === 'ERR_NETWORK') return true;
  if (!err.response && typeof err.message === 'string') {
    return err.message.toLowerCase().includes('network');
  }
  return false;
}

function getHttpStatus(error: unknown): number | undefined {
  if (!error || typeof error !== 'object') return undefined;
  return (error as { response?: { status?: number } }).response?.status;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object') {
    const err = error as { response?: { data?: { message?: string } }; message?: string };
    return err.response?.data?.message ?? err.message ?? 'Error desconocido';
  }
  return 'Error desconocido';
}

export function classifySuccess(order?: PedidoResponse): MutationOutcome {
  return { action: 'ack', order };
}

export function classifyHttpError(
  error: unknown,
  mutation: OfflineMutation,
  serverOrder: PedidoResponse | null,
  riderId: number | null
): MutationOutcome {
  if (isNetworkError(error)) {
    return { action: 'retry', error: getErrorMessage(error) };
  }

  const status = getHttpStatus(error);
  if (status === 401) {
    return { action: 'pause', error: 'Sesión expirada. Volvé a iniciar sesión.' };
  }

  if (status === 404) {
    return {
      action: 'conflict',
      message: `El pedido #${mutation.orderId} ya no está disponible.`,
    };
  }

  if (status === 409) {
    return {
      action: 'conflict',
      message: getErrorMessage(error),
    };
  }

  if (status === 400 && serverOrder) {
    return reconcileInvalidTransition(mutation, serverOrder, riderId);
  }

  if (status === 400) {
    return {
      action: 'conflict',
      message: getErrorMessage(error),
    };
  }

  return { action: 'retry', error: getErrorMessage(error) };
}

export function reconcileInvalidTransition(
  mutation: OfflineMutation,
  serverOrder: PedidoResponse,
  riderId: number | null
): MutationOutcome {
  if (riderId != null && serverOrder.rider?.id != null && serverOrder.rider.id !== riderId) {
    return {
      action: 'conflict',
      message: `El pedido #${mutation.orderId} fue reasignado a otro repartidor.`,
    };
  }

  if (serverOrder.status === 'CANCELLED') {
    return {
      action: 'conflict',
      message: `El pedido #${mutation.orderId} fue cancelado.`,
    };
  }

  if (mutation.type === 'ORDER_STATUS') {
    const desired = (mutation.payload as OrderStatusPayload).status;
    if (
      statusRank(serverOrder.status) >= statusRank(desired) ||
      serverOrder.status === desired
    ) {
      return { action: 'ack', order: serverOrder };
    }
  }

  if (mutation.type === 'ORDER_INCIDENT') {
    if (isTerminalStatus(serverOrder.status)) {
      return { action: 'ack', order: serverOrder };
    }
    if (
      serverOrder.status === 'AWAITING_ADDRESS_FIX' ||
      serverOrder.status === 'AWAITING_MERCHANT_REMEDIATION' ||
      serverOrder.status === 'AWAITING_MERCHANT_CLOSED_CONFIRM' ||
      serverOrder.status === 'RETURNING'
    ) {
      return { action: 'ack', order: serverOrder };
    }
  }

  return {
    action: 'conflict',
    message: `No se pudo sincronizar el pedido #${mutation.orderId}.`,
  };
}

export function isPermanentBlockForOrder(
  mutation: OfflineMutation,
  outcome: MutationOutcome
): boolean {
  if (outcome.action !== 'conflict' && outcome.action !== 'pause') return false;
  if (mutation.type !== 'ORDER_STATUS') return false;
  const payload = mutation.payload as OrderStatusPayload;
  return payload.status === 'IN_TRAVEL';
}
