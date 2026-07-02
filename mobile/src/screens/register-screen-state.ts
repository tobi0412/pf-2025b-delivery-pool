import type { VehicleType } from '../types/repartidor';

export type RegisterFormState = {
  firstName: string;
  surname: string;
  email: string;
  phone: string;
  identification: string;
  licensePlate: string;
  payoutCbu: string;
  payoutAlias: string;
  password: string;
  type: VehicleType;
  loading: boolean;
};

export type RegisterFormField =
  | 'firstName'
  | 'surname'
  | 'email'
  | 'phone'
  | 'identification'
  | 'licensePlate'
  | 'payoutCbu'
  | 'payoutAlias'
  | 'password';

export type RegisterFormAction =
  | { type: 'set_field'; field: RegisterFormField; value: string }
  | { type: 'set_type'; value: VehicleType }
  | { type: 'set_loading'; loading: boolean };

export function registerFormReducer(
  state: RegisterFormState,
  action: RegisterFormAction,
): RegisterFormState {
  switch (action.type) {
    case 'set_field':
      return { ...state, [action.field]: action.value };
    case 'set_type':
      return { ...state, type: action.value };
    case 'set_loading':
      return { ...state, loading: action.loading };
    default: {
      const _exhaustive: never = action;
      return state;
    }
  }
}

export const initialRegisterFormState: RegisterFormState = {
  firstName: '',
  surname: '',
  email: '',
  phone: '',
  identification: '',
  licensePlate: '',
  payoutCbu: '',
  payoutAlias: '',
  password: '',
  type: 'MOTORCYCLE',
  loading: false,
};
