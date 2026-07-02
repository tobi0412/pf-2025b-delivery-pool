import type { PoolJoinRequest } from '../types/pool-discovery';

export type VistaOperativa = 'ruta' | 'inicio';

export type PedidosScreenState = {
  incidentModalVisible: boolean;
  incidentPedidoId: number | null;
  incidentCode: string;
  incidentNotes: string;
  incidentSubmitting: boolean;
  mostrarHistorial: boolean;
  vistaOperativa: VistaOperativa;
  mostrarModalEfectivo: boolean;
  menuVisible: boolean;
  inviteInput: string;
  activeJoinRequest: PoolJoinRequest | null;
};

export type PedidosScreenAction =
  | { type: 'open_incident'; pedidoId: number; code: string }
  | { type: 'close_incident' }
  | { type: 'set_incident_code'; code: string }
  | { type: 'set_incident_notes'; notes: string }
  | { type: 'set_incident_submitting'; submitting: boolean }
  | { type: 'toggle_historial' }
  | { type: 'set_vista'; vista: VistaOperativa }
  | { type: 'set_modal_efectivo'; visible: boolean }
  | { type: 'set_menu_visible'; visible: boolean }
  | { type: 'set_invite_input'; value: string }
  | { type: 'set_active_join_request'; request: PoolJoinRequest | null };

export function pedidosScreenReducer(
  state: PedidosScreenState,
  action: PedidosScreenAction,
): PedidosScreenState {
  switch (action.type) {
    case 'open_incident':
      return {
        ...state,
        incidentModalVisible: true,
        incidentPedidoId: action.pedidoId,
        incidentCode: action.code,
        incidentNotes: '',
      };
    case 'close_incident':
      return { ...state, incidentModalVisible: false };
    case 'set_incident_code':
      return { ...state, incidentCode: action.code };
    case 'set_incident_notes':
      return { ...state, incidentNotes: action.notes };
    case 'set_incident_submitting':
      return { ...state, incidentSubmitting: action.submitting };
    case 'toggle_historial':
      return { ...state, mostrarHistorial: !state.mostrarHistorial };
    case 'set_vista':
      return { ...state, vistaOperativa: action.vista };
    case 'set_modal_efectivo':
      return { ...state, mostrarModalEfectivo: action.visible };
    case 'set_menu_visible':
      return { ...state, menuVisible: action.visible };
    case 'set_invite_input':
      return { ...state, inviteInput: action.value };
    case 'set_active_join_request':
      return { ...state, activeJoinRequest: action.request };
    default: {
      const _exhaustive: never = action;
      return state;
    }
  }
}

export const initialPedidosScreenState: PedidosScreenState = {
  incidentModalVisible: false,
  incidentPedidoId: null,
  incidentCode: 'CLIENT_ABSENT',
  incidentNotes: '',
  incidentSubmitting: false,
  mostrarHistorial: false,
  vistaOperativa: 'ruta',
  mostrarModalEfectivo: false,
  menuVisible: false,
  inviteInput: '',
  activeJoinRequest: null,
};
