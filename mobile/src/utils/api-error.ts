import axios from 'axios';

/** Mensaje legible desde respuesta Spring ErrorResponse o Axios. */
export function extractApiErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string } | undefined;
    const serverMsg = data?.message?.trim();
    if (serverMsg && serverMsg !== 'Not Found') {
      return serverMsg;
    }
    if (error.response?.status === 404) {
      return 'No se encontró el pedido o no tenés permiso para reportar la incidencia. Actualizá la lista e intentá de nuevo.';
    }
    if (error.response?.status === 400 && serverMsg) {
      return serverMsg;
    }
  }
  if (error instanceof Error && error.message && !error.message.startsWith('Request failed with status code')) {
    return error.message;
  }
  return fallback;
}
