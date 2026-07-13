import type { Coordinates } from '../services/geocoding.service';
import { geocodingService } from '../services/geocoding.service';
import { PedidoResponse, OrderStatus, isRiderActiveStatus } from '../types/pedido';
import { coordinatesFromStored } from './coordinates';
import { distanceMeters } from './geofence';

export const STOP_ACTION_RADIUS_M = 80;

export type StopKind = 'pickup' | 'delivery';

export interface RouteStop {
  key: string;
  kind: StopKind;
  coordinates: Coordinates;
  businessId: number;
  businessName: string;
  businessPhone?: string | null;
  orderIds: number[];
  label: string;
}

export interface RiderRoutePlan {
  orderedStops: RouteStop[];
  siguienteParada: RouteStop | null;
  siguienteTitulo: string;
  siguienteSubtitulo: string;
}

/** Firma estable para evitar setState en bucle cuando el plan no cambió. */
export function riderRoutePlanSignature(plan: RiderRoutePlan): string {
  const stops = plan.orderedStops.map((s) => s.key).join(',');
  return `${stops}|${plan.siguienteParada?.key ?? ''}`;
}

export interface ResolvedOrderCoords {
  business: Coordinates;
  destination: Coordinates;
}

export function isActivePedido(p: PedidoResponse): boolean {
  return isRiderActiveStatus(p.status);
}

export async function resolveActiveOrderCoordinates(
  pedidos: PedidoResponse[],
): Promise<Map<number, ResolvedOrderCoords>> {
  const map = new Map<number, ResolvedOrderCoords>();
  const activos = pedidos.filter(isActivePedido);

  for (const p of activos) {
    let business =
      coordinatesFromStored(p.business.latitude, p.business.longitude) ?? null;
    let destination =
      coordinatesFromStored(p.destination_latitude, p.destination_longitude) ?? null;

    if (!business && p.business.address?.trim()) {
      business = await geocodingService.geocodeWithCache(p.business.address.trim());
    }
    if (!destination && p.destination_address?.trim()) {
      destination = await geocodingService.geocodeWithCache(p.destination_address.trim());
    }

    if (business && destination) {
      map.set(p.id, { business, destination });
    }
  }

  return map;
}

function dist(a: Coordinates, b: Coordinates): number {
  return distanceMeters(a, b);
}

type PickupGroup = {
  businessId: number;
  orders: PedidoResponse[];
  coords: Coordinates;
  name: string;
  phone: string | null;
};

type DeliveryJob = {
  pedido: PedidoResponse;
  coords: Coordinates;
};

type SearchState = {
  cursor: Coordinates | null;
  pendingPickups: PickupGroup[];
  deliverable: DeliveryJob[];
  path: RouteStop[];
  cost: number;
};

/**
 * Ordena paradas minimizando distancia (proxy de tiempo), con precedencia
 * retiro → entrega por pedido. Agrupa retiros del mismo comercio.
 *
 * Origen: GPS del rider. Si no hay GPS pero hay pedidos en mano (IN_TRAVEL),
 * usa el centroide de esas entregas para no armar un “tour abierto” que
 * empiece en un retiro lejano.
 */
export function buildRiderRoutePlan(
  pedidos: PedidoResponse[],
  resolved: Map<number, ResolvedOrderCoords>,
  riderLocation: Coordinates | null,
): RiderRoutePlan {
  const activos = pedidos.filter(isActivePedido);
  const assigned = activos.filter((p) => p.status === OrderStatus.ASSIGNED);
  const inTravel = activos.filter((p) => p.status === OrderStatus.IN_TRAVEL);

  const byBusiness = new Map<number, PedidoResponse[]>();
  for (const p of assigned) {
    const list = byBusiness.get(p.business.id) ?? [];
    list.push(p);
    byBusiness.set(p.business.id, list);
  }

  const pendingPickups: PickupGroup[] = [];
  for (const [businessId, orders] of byBusiness) {
    const sample = orders[0];
    const coords = resolved.get(sample.id)?.business;
    if (!coords) continue;
    pendingPickups.push({
      businessId,
      orders,
      coords,
      name: sample.business.name,
      phone: sample.business.phone ?? null,
    });
  }

  const deliverable: DeliveryJob[] = [];
  for (const p of inTravel) {
    const coords = resolved.get(p.id)?.destination;
    if (!coords) continue;
    deliverable.push({ pedido: p, coords });
  }

  const origin = resolveRouteOrigin(riderLocation, deliverable);

  const orderedStops =
    pendingPickups.length === 0 && deliverable.length === 0
      ? []
      : optimizeStops(origin, pendingPickups, deliverable, resolved);

  const siguienteParada = orderedStops[0] ?? null;
  let siguienteTitulo = 'Sin paradas pendientes';
  let siguienteSubtitulo = '';

  if (siguienteParada) {
    siguienteTitulo =
      siguienteParada.kind === 'pickup'
        ? `Siguiente: Retirar en ${siguienteParada.businessName}`
        : `Siguiente: Entregar pedido #${siguienteParada.orderIds[0]}`;
    siguienteSubtitulo =
      siguienteParada.kind === 'pickup'
        ? `${siguienteParada.orderIds.length === 1 ? 'Pedido' : 'Pedidos'} ${siguienteParada.orderIds.map((id) => `#${id}`).join(', ')}`
        : siguienteParada.businessName;
  }

  return {
    orderedStops,
    siguienteParada,
    siguienteTitulo,
    siguienteSubtitulo,
  };
}

function resolveRouteOrigin(
  riderLocation: Coordinates | null,
  deliverable: DeliveryJob[],
): Coordinates | null {
  if (riderLocation) return riderLocation;
  if (deliverable.length === 0) return null;
  let lat = 0;
  let lon = 0;
  for (const d of deliverable) {
    lat += d.coords.latitude;
    lon += d.coords.longitude;
  }
  return {
    latitude: lat / deliverable.length,
    longitude: lon / deliverable.length,
  };
}

function pickupStop(group: PickupGroup): RouteStop {
  return {
    key: `pickup-${group.businessId}`,
    kind: 'pickup',
    coordinates: group.coords,
    businessId: group.businessId,
    businessName: group.name,
    businessPhone: group.phone,
    orderIds: group.orders.map((o) => o.id),
    label: `Retirar en ${group.name}`,
  };
}

function deliveryStop(job: DeliveryJob): RouteStop {
  const pedido = job.pedido;
  return {
    key: `delivery-${pedido.id}`,
    kind: 'delivery',
    coordinates: job.coords,
    businessId: pedido.business.id,
    businessName: pedido.business.name,
    businessPhone: pedido.business.phone ?? null,
    orderIds: [pedido.id],
    label: `Entregar pedido #${pedido.id}`,
  };
}

function optimizeStops(
  origin: Coordinates | null,
  pendingPickups: PickupGroup[],
  deliverable: DeliveryJob[],
  resolved: Map<number, ResolvedOrderCoords>,
): RouteStop[] {
  let bestPath: RouteStop[] | null = null;
  let bestCost = Number.POSITIVE_INFINITY;

  const search = (state: SearchState) => {
    if (state.pendingPickups.length === 0 && state.deliverable.length === 0) {
      if (state.cost < bestCost) {
        bestCost = state.cost;
        bestPath = state.path;
      }
      return;
    }

    // Poda: si ya superamos la mejor, no seguir.
    if (state.cost >= bestCost) return;

    for (let i = 0; i < state.pendingPickups.length; i++) {
      const group = state.pendingPickups[i];
      const stepCost = state.cursor ? dist(state.cursor, group.coords) : 0;
      const nextCost = state.cost + stepCost;
      if (nextCost >= bestCost) continue;

      const nextPickups = state.pendingPickups.filter((_, idx) => idx !== i);
      const newlyDeliverable: DeliveryJob[] = [];
      for (const order of group.orders) {
        const dest = resolved.get(order.id)?.destination;
        if (!dest) continue;
        newlyDeliverable.push({
          pedido: { ...order, status: OrderStatus.IN_TRAVEL },
          coords: dest,
        });
      }

      search({
        cursor: group.coords,
        pendingPickups: nextPickups,
        deliverable: [...state.deliverable, ...newlyDeliverable],
        path: [...state.path, pickupStop(group)],
        cost: nextCost,
      });
    }

    for (let i = 0; i < state.deliverable.length; i++) {
      const job = state.deliverable[i];
      const stepCost = state.cursor ? dist(state.cursor, job.coords) : 0;
      const nextCost = state.cost + stepCost;
      if (nextCost >= bestCost) continue;

      search({
        cursor: job.coords,
        pendingPickups: state.pendingPickups,
        deliverable: state.deliverable.filter((_, idx) => idx !== i),
        path: [...state.path, deliveryStop(job)],
        cost: nextCost,
      });
    }
  };

  search({
    cursor: origin,
    pendingPickups,
    deliverable,
    path: [],
    cost: 0,
  });

  return bestPath ?? [];
}

export function isWithinStopRadius(
  rider: Coordinates | null,
  stop: RouteStop | null,
  radiusM = STOP_ACTION_RADIUS_M,
): boolean {
  if (!rider || !stop) return false;
  return distanceMeters(rider, stop.coordinates) <= radiusM;
}

export function stopForPedido(
  plan: RiderRoutePlan,
  pedido: PedidoResponse,
): RouteStop | null {
  if (pedido.status === OrderStatus.ASSIGNED) {
    return (
      plan.orderedStops.find(
        (s) => s.kind === 'pickup' && s.businessId === pedido.business.id,
      ) ?? null
    );
  }
  if (pedido.status === OrderStatus.IN_TRAVEL) {
    return plan.orderedStops.find((s) => s.key === `delivery-${pedido.id}`) ?? null;
  }
  return null;
}
