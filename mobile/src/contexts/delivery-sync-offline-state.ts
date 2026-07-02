import type { ConnectivityMode, OfflineConflict } from '../offline';

export type DeliverySyncOfflineState = {
  connectivity: ConnectivityMode;
  offlinePendingCount: number;
  isFlushing: boolean;
  lastFlushError: string | null;
  conflicts: OfflineConflict[];
};

export type DeliverySyncOfflineAction =
  | { type: 'set_connectivity'; connectivity: ConnectivityMode }
  | { type: 'set_pending_count'; count: number }
  | { type: 'set_flushing'; flushing: boolean }
  | { type: 'set_last_error'; error: string | null }
  | { type: 'add_conflict'; conflict: OfflineConflict }
  | { type: 'dismiss_conflict'; id: string };

export function deliverySyncOfflineReducer(
  state: DeliverySyncOfflineState,
  action: DeliverySyncOfflineAction,
): DeliverySyncOfflineState {
  switch (action.type) {
    case 'set_connectivity':
      return { ...state, connectivity: action.connectivity };
    case 'set_pending_count':
      return { ...state, offlinePendingCount: action.count };
    case 'set_flushing':
      return { ...state, isFlushing: action.flushing };
    case 'set_last_error':
      return { ...state, lastFlushError: action.error };
    case 'add_conflict':
      if (state.conflicts.some((c) => c.id === action.conflict.id)) return state;
      return { ...state, conflicts: [...state.conflicts, action.conflict] };
    case 'dismiss_conflict':
      return { ...state, conflicts: state.conflicts.filter((c) => c.id !== action.id) };
    default: {
      const _exhaustive: never = action;
      return state;
    }
  }
}

export const initialDeliverySyncOfflineState: DeliverySyncOfflineState = {
  connectivity: 'online',
  offlinePendingCount: 0,
  isFlushing: false,
  lastFlushError: null,
  conflicts: [],
};
