import type { LiquidationRow, RiderPayPreview } from '../services/liquidation.service';

export type MisLiquidacionesState = {
  liquidations: LiquidationRow[];
  selectedId: number | null;
  honorarios: RiderPayPreview | null;
  loading: boolean;
  detailLoading: boolean;
  refreshing: boolean;
  error: string | null;
};

export type MisLiquidacionesAction =
  | { type: 'load_start'; refresh: boolean }
  | {
      type: 'load_success';
      liquidations: LiquidationRow[];
      selectedId: number | null;
      honorarios: RiderPayPreview | null;
    }
  | { type: 'load_end' }
  | { type: 'set_error'; error: string | null }
  | { type: 'select_start'; id: number }
  | { type: 'select_success'; honorarios: RiderPayPreview }
  | { type: 'select_end' }
  | { type: 'select_error'; error: string };

export function misLiquidacionesReducer(
  state: MisLiquidacionesState,
  action: MisLiquidacionesAction,
): MisLiquidacionesState {
  switch (action.type) {
    case 'load_start':
      return action.refresh
        ? { ...state, refreshing: true, error: null }
        : { ...state, loading: true, error: null };
    case 'load_success':
      return {
        ...state,
        liquidations: action.liquidations,
        selectedId: action.selectedId,
        honorarios: action.honorarios,
      };
    case 'load_end':
      return { ...state, loading: false, refreshing: false };
    case 'set_error':
      return { ...state, error: action.error };
    case 'select_start':
      return { ...state, selectedId: action.id, detailLoading: true, error: null };
    case 'select_success':
      return { ...state, honorarios: action.honorarios };
    case 'select_end':
      return { ...state, detailLoading: false };
    case 'select_error':
      return { ...state, error: action.error, detailLoading: false };
    default: {
      const _exhaustive: never = action;
      return state;
    }
  }
}

export const initialMisLiquidacionesState: MisLiquidacionesState = {
  liquidations: [],
  selectedId: null,
  honorarios: null,
  loading: true,
  detailLoading: false,
  refreshing: false,
  error: null,
};
