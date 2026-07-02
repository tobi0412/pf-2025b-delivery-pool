export type PoolDiscoveryDetailState = {
  loading: boolean;
  poolName: string;
  termsVersion: string;
  termsText: string | null;
  termsAccepted: boolean;
  message: string;
  submitting: boolean;
};

export type PoolDiscoveryDetailAction =
  | { type: 'load_start' }
  | {
      type: 'load_success';
      poolName: string;
      termsVersion: string;
      termsText: string;
    }
  | { type: 'load_end' }
  | { type: 'set_terms_accepted'; accepted: boolean }
  | { type: 'set_message'; message: string }
  | { type: 'set_submitting'; submitting: boolean };

export function poolDiscoveryDetailReducer(
  state: PoolDiscoveryDetailState,
  action: PoolDiscoveryDetailAction,
): PoolDiscoveryDetailState {
  switch (action.type) {
    case 'load_start':
      return { ...state, loading: true };
    case 'load_success':
      return {
        ...state,
        poolName: action.poolName,
        termsVersion: action.termsVersion,
        termsText: action.termsText,
      };
    case 'load_end':
      return { ...state, loading: false };
    case 'set_terms_accepted':
      return { ...state, termsAccepted: action.accepted };
    case 'set_message':
      return { ...state, message: action.message };
    case 'set_submitting':
      return { ...state, submitting: action.submitting };
    default: {
      const _exhaustive: never = action;
      return state;
    }
  }
}

export const initialPoolDiscoveryDetailState: PoolDiscoveryDetailState = {
  loading: true,
  poolName: '',
  termsVersion: '1',
  termsText: null,
  termsAccepted: false,
  message: '',
  submitting: false,
};
