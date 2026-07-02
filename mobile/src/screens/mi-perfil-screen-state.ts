import type { ShiftReservation } from '../services/shift.service';

export type MiPerfilScreenState = {
  bookings: ShiftReservation[];
  loading: boolean;
  cbu: string;
  alias: string;
  editModal: boolean;
  payoutModal: boolean;
  editPhone: string;
  editLicensePlate: string;
  editCbu: string;
  editAlias: string;
  savingEdit: boolean;
  savingPayout: boolean;
};

export type MiPerfilScreenAction =
  | { type: 'set_loading'; loading: boolean }
  | { type: 'set_bookings'; bookings: ShiftReservation[] }
  | { type: 'hydrate_payout'; cbu: string; alias: string }
  | { type: 'open_edit_modal'; phone: string; licensePlate: string }
  | { type: 'close_edit_modal' }
  | { type: 'open_payout_modal'; cbu: string; alias: string }
  | { type: 'close_payout_modal' }
  | { type: 'set_edit_phone'; value: string }
  | { type: 'set_edit_license_plate'; value: string }
  | { type: 'set_edit_cbu'; value: string }
  | { type: 'set_edit_alias'; value: string }
  | { type: 'set_saving_edit'; saving: boolean }
  | { type: 'set_saving_payout'; saving: boolean }
  | { type: 'set_saved_payout'; cbu: string; alias: string };

export const initialMiPerfilScreenState: MiPerfilScreenState = {
  bookings: [],
  loading: true,
  cbu: '',
  alias: '',
  editModal: false,
  payoutModal: false,
  editPhone: '',
  editLicensePlate: '',
  editCbu: '',
  editAlias: '',
  savingEdit: false,
  savingPayout: false,
};

export function miPerfilScreenReducer(
  state: MiPerfilScreenState,
  action: MiPerfilScreenAction,
): MiPerfilScreenState {
  switch (action.type) {
    case 'set_loading':
      return { ...state, loading: action.loading };
    case 'set_bookings':
      return { ...state, bookings: action.bookings };
    case 'hydrate_payout':
      return { ...state, cbu: action.cbu, alias: action.alias };
    case 'open_edit_modal':
      return {
        ...state,
        editPhone: action.phone,
        editLicensePlate: action.licensePlate,
        editModal: true,
      };
    case 'close_edit_modal':
      return { ...state, editModal: false };
    case 'open_payout_modal':
      return {
        ...state,
        editCbu: action.cbu,
        editAlias: action.alias,
        payoutModal: true,
      };
    case 'close_payout_modal':
      return { ...state, payoutModal: false };
    case 'set_edit_phone':
      return { ...state, editPhone: action.value };
    case 'set_edit_license_plate':
      return { ...state, editLicensePlate: action.value };
    case 'set_edit_cbu':
      return { ...state, editCbu: action.value };
    case 'set_edit_alias':
      return { ...state, editAlias: action.value };
    case 'set_saving_edit':
      return { ...state, savingEdit: action.saving };
    case 'set_saving_payout':
      return { ...state, savingPayout: action.saving };
    case 'set_saved_payout':
      return { ...state, cbu: action.cbu, alias: action.alias };
    default: {
      const _exhaustive: never = action;
      return state;
    }
  }
}
