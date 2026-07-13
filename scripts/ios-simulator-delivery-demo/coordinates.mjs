/** Waypoints alineados con seed-demo/catalog.mjs (Pool A). */

export const DEVICE = process.env.SIM_DEVICE || 'booted';
export const STEP_MS = Number(process.env.STEP_MS || 2000);
export const INTERPOLATE_STEPS = Number(process.env.INTERPOLATE_STEPS || 6);

/** @type {Record<string, { id: string, label: string, lat: number, lng: number, kind: 'rider'|'pickup'|'deliver', order?: number }>} */
export const WAYPOINTS = {
  rider: {
    id: 'rider',
    label: 'Tomás — posición inicial',
    lat: -34.585,
    lng: -58.422,
    kind: 'rider',
  },
  pickup1: {
    id: 'pickup1',
    label: 'Pickup 1 — Don Julio Grill',
    lat: -34.5862,
    lng: -58.4241,
    kind: 'pickup',
    order: 1,
  },
  deliver1: {
    id: 'deliver1',
    label: 'Entrega 1 — Av. Santa Fe 3200',
    lat: -34.5828,
    lng: -58.4112,
    kind: 'deliver',
    order: 1,
  },
  pickup2: {
    id: 'pickup2',
    label: 'Pickup 2 — Café Martínez',
    lat: -34.5889,
    lng: -58.4305,
    kind: 'pickup',
    order: 2,
  },
  deliver2: {
    id: 'deliver2',
    label: 'Entrega 2 — Thames 1600',
    lat: -34.5889,
    lng: -58.4322,
    kind: 'deliver',
    order: 2,
  },
  pickup3: {
    id: 'pickup3',
    label: 'Pickup 3 — El Sanjuanino',
    lat: -34.5897,
    lng: -58.3875,
    kind: 'pickup',
    order: 3,
  },
  deliver3: {
    id: 'deliver3',
    label: 'Entrega 3 — Arenales 2400',
    lat: -34.5925,
    lng: -58.3988,
    kind: 'deliver',
    order: 3,
  },
};

export const DELIVERIES = [
  {
    order: 1,
    pickupId: 'pickup1',
    deliverId: 'deliver1',
    business: 'Don Julio Grill',
    destination: 'Santa Fe 3200',
    riderActionPickup: 'Retirar → IN_TRAVEL',
    riderActionDeliver: 'Marcar ENTREGADO',
  },
  {
    order: 2,
    pickupId: 'pickup2',
    deliverId: 'deliver2',
    business: 'Café Martínez',
    destination: 'Thames 1600',
    riderActionPickup: 'Retirar → IN_TRAVEL',
    riderActionDeliver: 'Marcar ENTREGADO',
  },
  {
    order: 3,
    pickupId: 'pickup3',
    deliverId: 'deliver3',
    business: 'El Sanjuanino',
    destination: 'Arenales 2400',
    riderActionPickup: 'Retirar → IN_TRAVEL',
    riderActionDeliver: 'Marcar ENTREGADO',
  },
];
