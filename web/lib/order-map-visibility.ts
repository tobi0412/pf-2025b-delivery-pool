/** Estados de pedido que se muestran en el mapa (evita saturar con cancelados, entregados, etc.). */
export function isOrderVisibleOnMap(status: string): boolean {
  return status === "READY" || status === "ASSIGNED" || status === "IN_TRAVEL"
}
