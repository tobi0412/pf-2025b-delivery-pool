export interface PedidoResponse {
  id: number;
  descripcion: string;
  direccionDestino: string;
  latitudDestino: number;
  longitudDestino: number;
  estado: EstadoPedido;
  comercio: ComercioSimpleDTO;
  repartidor: RepartidorSimpleDTO | null;
  monto: number;
  fechaCreacion: string;
  fechaAsignacion: string | null;
  fechaEntrega: string | null;
  notas: string | null;
}

export interface ComercioSimpleDTO {
  id: number;
  nombre: string;
  direccion: string;
  latitud: number;
  longitud: number;
}

export interface RepartidorSimpleDTO {
  id: number;
  nombre: string;
  apellido: string;
  telefono: string;
  tipoVehiculo: string;
}

export enum EstadoPedido {
  PENDIENTE = 'PENDIENTE',
  ASIGNADO = 'ASIGNADO',
  EN_CAMINO = 'EN_CAMINO',
  ENTREGADO = 'ENTREGADO',
  CANCELADO = 'CANCELADO'
}

