import { API_CONFIG } from '../config/api.config';

export interface ActualizarEfectivoRequest {
  monto: number;
}

export const efectivoService = {
  /**
   * La API actual no expone PATCH de efectivo para riders.
   * Se mantiene la firma para no romper la UI; no realiza llamada HTTP.
   */
  actualizarEfectivo: async (
    _repartidorId: number,
    _monto: number
  ): Promise<void> => {
    console.warn(
      '[efectivoService] Sin endpoint en la API; use configuración local. API:',
      API_CONFIG.API_BASE_URL
    );
  },
};
