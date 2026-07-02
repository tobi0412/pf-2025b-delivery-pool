import type { ShiftSlotAvailability } from '../services/shift.service';

export type JoinPoolScreenState = {
  loading: boolean;
  busy: boolean;
  slots: ShiftSlotAvailability[];
  selected: Set<string>;
  termsVersion: string | null;
  termsText: string | null;
  termsAccepted: boolean;
};

export type JoinPoolScreenAction =
  | { type: 'load_start' }
  | { type: 'load_success'; slots: ShiftSlotAvailability[]; termsVersion: string; termsText: string }
  | { type: 'load_end' }
  | { type: 'set_busy'; busy: boolean }
  | { type: 'toggle_slot'; key: string }
  | { type: 'set_terms_accepted'; accepted: boolean };

export function joinPoolScreenReducer(
  state: JoinPoolScreenState,
  action: JoinPoolScreenAction,
): JoinPoolScreenState {
  switch (action.type) {
    case 'load_start':
      return { ...state, loading: true };
    case 'load_success':
      return {
        ...state,
        slots: action.slots,
        termsVersion: action.termsVersion,
        termsText: action.termsText,
      };
    case 'load_end':
      return { ...state, loading: false };
    case 'set_busy':
      return { ...state, busy: action.busy };
    case 'toggle_slot': {
      const next = new Set(state.selected);
      if (next.has(action.key)) next.delete(action.key);
      else next.add(action.key);
      return { ...state, selected: next };
    }
    case 'set_terms_accepted':
      return { ...state, termsAccepted: action.accepted };
    default: {
      const _exhaustive: never = action;
      return state;
    }
  }
}

export const initialJoinPoolScreenState: JoinPoolScreenState = {
  loading: true,
  busy: false,
  slots: [],
  selected: new Set(),
  termsVersion: null,
  termsText: null,
  termsAccepted: false,
};
