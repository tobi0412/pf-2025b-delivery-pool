import type { ComplianceEvent, PoolInfo } from '../services/pool.service';
import type { ShiftReservation } from '../services/shift.service';

export type MiPoolScreenState = {
  inviteInput: string;
  pool: PoolInfo | null;
  bookings: ShiftReservation[];
  loading: boolean;
  termsModal: boolean;
  termsText: string | null;
  termsVersion: string | null;
  compliance: ComplianceEvent[];
  complianceHasMore: boolean;
  complianceLoadingMore: boolean;
  leavingPool: boolean;
  leaveConfirmModal: boolean;
  leaveConfirmText: string;
};

export type MiPoolScreenAction =
  | { type: 'set_invite_input'; value: string }
  | { type: 'set_loading'; loading: boolean }
  | { type: 'hydrate_cache'; pool: PoolInfo | null; bookings: ShiftReservation[]; compliance: ComplianceEvent[]; complianceHasMore: boolean }
  | { type: 'load_success'; pool: PoolInfo; bookings: ShiftReservation[]; termsVersion: string | null; compliance: ComplianceEvent[]; complianceHasMore: boolean }
  | { type: 'set_compliance_loading_more'; loading: boolean }
  | { type: 'append_compliance'; compliance: ComplianceEvent[]; hasMore: boolean }
  | { type: 'open_terms_modal'; text: string | null; version: string | null }
  | { type: 'close_terms_modal' }
  | { type: 'open_leave_confirm' }
  | { type: 'close_leave_confirm' }
  | { type: 'set_leave_confirm_text'; value: string }
  | { type: 'set_leaving_pool'; leaving: boolean };

export const initialMiPoolScreenState: MiPoolScreenState = {
  inviteInput: '',
  pool: null,
  bookings: [],
  loading: true,
  termsModal: false,
  termsText: null,
  termsVersion: null,
  compliance: [],
  complianceHasMore: false,
  complianceLoadingMore: false,
  leavingPool: false,
  leaveConfirmModal: false,
  leaveConfirmText: '',
};

export function miPoolScreenReducer(
  state: MiPoolScreenState,
  action: MiPoolScreenAction,
): MiPoolScreenState {
  switch (action.type) {
    case 'set_invite_input':
      return { ...state, inviteInput: action.value };
    case 'set_loading':
      return { ...state, loading: action.loading };
    case 'hydrate_cache':
      return {
        ...state,
        pool: action.pool ?? state.pool,
        bookings: action.bookings.length ? action.bookings : state.bookings,
        compliance: action.compliance.length ? action.compliance : state.compliance,
        complianceHasMore: action.compliance.length ? action.complianceHasMore : state.complianceHasMore,
      };
    case 'load_success':
      return {
        ...state,
        pool: action.pool,
        bookings: action.bookings,
        termsVersion: action.termsVersion,
        compliance: action.compliance,
        complianceHasMore: action.complianceHasMore,
      };
    case 'set_compliance_loading_more':
      return { ...state, complianceLoadingMore: action.loading };
    case 'append_compliance':
      return {
        ...state,
        compliance: action.compliance,
        complianceHasMore: action.hasMore,
      };
    case 'open_terms_modal':
      return { ...state, termsModal: true, termsText: action.text, termsVersion: action.version };
    case 'close_terms_modal':
      return { ...state, termsModal: false };
    case 'open_leave_confirm':
      return { ...state, leaveConfirmModal: true, leaveConfirmText: '' };
    case 'close_leave_confirm':
      return { ...state, leaveConfirmModal: false, leaveConfirmText: '' };
    case 'set_leave_confirm_text':
      return { ...state, leaveConfirmText: action.value };
    case 'set_leaving_pool':
      return { ...state, leavingPool: action.leaving };
    default: {
      const _exhaustive: never = action;
      return state;
    }
  }
}
