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

function sortByDistanceFrom<T>(
  origin: Coordinates,
  items: { coords: Coordinates; data: T }[],
): T[] {
  return [...items]
    .sort((x, y) => dist(origin, x.coords) - dist(origin, y.coords))
    .map((i) => i.data);
}

export function buildRiderRoutePlan(
  pedidos: PedidoResponse[],
  resolved: Map<number, ResolvedOrderCoords>,
  riderLocation: Coordinates | null,
): RiderRoutePlan {
  const activos = pedidos.filter(isActivePedido);
  const assigned = activos.filter((p) => p.status === OrderStatus.ASSIGNED);
  const inTravel = activos.filter((p) => p.status === OrderStatus.IN_TRAVEL);

  let origin: Coordinates | null = riderLocation;

  if (inTravel.length > 0) {
    let latest = inTravel[0];
    for (let i = 1; i < inTravel.length; i++) {
      if (inTravel[i].id > latest.id) latest = inTravel[i];
    }
    const coords = resolved.get(latest.id);
    if (coords) origin = coords.destination;
  }

  const orderedStops: RouteStop[] = [];
  let cursor = origin;

  const byBusiness = new Map<number, PedidoResponse[]>();
  for (const p of assigned) {
    const list = byBusiness.get(p.business.id) ?? [];
    list.push(p);
    byBusiness.set(p.business.id, list);
  }

  const businessEntries = [...byBusiness.entries()].map(([businessId, orders]) => {
    const sample = orders[0];
    const coords = resolved.get(sample.id);
    return {
      businessId,
      orders,
      coords: coords?.business ?? null,
      name: sample.business.name,
      phone: sample.business.phone ?? null,
    };
  }).filter((e) => e.coords != null) as {
    businessId: number;
    orders: PedidoResponse[];
    coords: Coordinates;
    name: string;
    phone: string | null;
  }[];

  const sortedBusinesses = cursor
    ? sortByDistanceFrom(
        cursor,
        businessEntries.map((e) => ({ coords: e.coords, data: e })),
      )
    : businessEntries;

  for (const b of sortedBusinesses) {
    const orderIds = b.orders.map((o) => o.id);
    orderedStops.push({
      key: `pickup-${b.businessId}`,
      kind: 'pickup',
      coordinates: b.coords,
      businessId: b.businessId,
      businessName: b.name,
      businessPhone: b.phone,
      orderIds,
      label: `Retirar en ${b.name}`,
    });
    cursor = b.coords;
  }

  const deliveryEntries = inTravel
    .map((p) => {
      const coords = resolved.get(p.id);
      return coords ? { pedido: p, coords: coords.destination } : null;
    })
    .filter((x): x is { pedido: PedidoResponse; coords: Coordinates } => x != null);

  const sortedDeliveries = cursor
    ? sortByDistanceFrom(
        cursor,
        deliveryEntries.map((e) => ({ coords: e.coords, data: e })),
      )
    : deliveryEntries;

  for (const d of sortedDeliveries) {
    const pedido = d.pedido;
    const pedidoId = pedido.id;
    orderedStops.push({
      key: `delivery-${pedidoId}`,
      kind: 'delivery',
      coordinates: d.coords,
      businessId: pedido.business.id,
      businessName: pedido.business.name,
      businessPhone: pedido.business.phone ?? null,
      orderIds: [pedidoId],
      label: `Entregar pedido #${pedidoId}`,
    });
    cursor = d.coords;
  }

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
        ? `Pedidos ${siguienteParada.orderIds.map((id) => `#${id}`).join(', ')}`
        : siguienteParada.businessName;
  }

  return {
    orderedStops,
    siguienteParada,
    siguienteTitulo,
    siguienteSubtitulo,
  };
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
