import axios from 'axios';
import { API_CONFIG } from '../config/api.config';

export interface ActualizarEfectivoRequest {
  monto: number;
}

export const efectivoService = {
  /**
   * Actualiza el efectivo en mano de un repartidor
   */
  actualizarEfectivo: async (repartidorId: number, monto: number): Promise<any> => {
    try {
      const response = await axios.patch(
        `${API_CONFIG.API_BASE_URL}/repartidores/${repartidorId}/efectivo`,
        { monto },
        {
          headers: {
            'Content-Type': 'application/json',
          },
          timeout: API_CONFIG.TIMEOUT,
        }
      );
      return response.data;
    } catch (error) {
      console.error('Error al actualizar efectivo:', error);
      throw error;
    }
  },
};

