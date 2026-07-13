/**
 * Demo de presentación — Pool Palermo–Belgrano.
 * 2 comercios, 1 rider, 2 pedidos (Sushi READY + Don Julio PENDING).
 *
 * Geografía demo (sur → norte):
 *   Rider Nuñez → Sushi pickup Belgrano → Don Julio pickup Palermo
 *   → entrega Sushi San Telmo (sur de Don Julio) → entrega Don Julio La Boca
 */

export const PASSWORD = 'juancruz';
export const EMAIL = (n) => `tveslosada+${n}@itba.edu.ar`;
export const DEMO_TAG = 'presentation-demo-2026';

export const ADMIN = {
  n: 1,
  name: 'Tomás Veslosada',
  payoutCbu: '0070293620000043219876',
  payoutAlias: 'tomas.veslosada.dp',
};

export const POOL = {
  name: 'Pool Palermo–Belgrano',
  center: { lat: -34.575, lng: -58.42 },
  radiusMeters: 12000,
  hourlyRate: 12000,
  cashLimitDefault: 150000,
  equalShare: 0.5,
};

/** @type {Array<{ key: string, n: number, name: string, phone: string, address: string, lat: number, lng: number, cbu: string, alias: string }>} */
export const BUSINESS_LIST = [
  {
    key: 'donJulio',
    n: 2,
    name: 'Don Julio Grill',
    phone: '1148321901',
    address: 'Guatemala 4699, Palermo, C1425 Buenos Aires',
    lat: -34.5862,
    lng: -58.4241,
    cbu: '0170099120000045678901',
    alias: 'donjulio.grill',
  },
  {
    key: 'sushiBelgrano',
    n: 3,
    name: 'Sushi Club Belgrano',
    phone: '1147882203',
    address: 'Av. Cabildo 2450, Belgrano, C1428 Buenos Aires',
    lat: -34.5608,
    lng: -58.4562,
    cbu: '0720000788000034567890',
    alias: 'sushiclub.belgrano',
  },
];

export const BUSINESSES = Object.fromEntries(BUSINESS_LIST.map((b) => [b.key, b]));

export const CLIENT_PHONES = ['1156789012', '1167890123'];

/** Rider principal para presentación: +4 */
export const PRIMARY_RIDER_N = 4;

export const RIDERS = [
  {
    n: 4,
    label: 'T',
    name: 'Tomás',
    firstName: 'Tomás',
    surname: 'Benítez',
    phone: '1154821901',
    dni: '38451201',
    type: 'MOTORCYCLE',
    plate: 'AFR219',
    // Nuñez — al norte de Sushi Club Belgrano
    lat: -34.532,
    lng: -58.455,
  },
];

/**
 * @type {Array<{
 *   key: string,
 *   business: string,
 *   status: 'READY' | 'PENDING',
 *   description: string,
 *   destination: string,
 *   lat: number,
 *   lng: number,
 *   minutesAgo: number,
 *   amount: number,
 *   payment: string,
 *   clientPhone: string,
 *   featured: boolean,
 *   dockLabel: string,
 * }>}
 */
export const ORDERS = [
  {
    key: 'sushi',
    business: 'sushiBelgrano',
    status: 'READY',
    description: 'Combo sushi 20 piezas + sopa miso',
    // Sur de Don Julio — en el camino desde Belgrano hacia el sur
    destination: 'Defensa 1200, San Telmo, C1143 Buenos Aires',
    lat: -34.6025,
    lng: -58.3712,
    minutesAgo: 18,
    amount: 22400,
    payment: 'CASH',
    clientPhone: CLIENT_PHONES[0],
    featured: true,
    dockLabel: '1',
  },
  {
    key: 'don-julio',
    business: 'donJulio',
    status: 'PENDING',
    description: 'Ojo de bife 400g + ensalada mixta',
    // Más al sur — segunda entrega del recorrido
    destination: 'Brasil 1100, La Boca, C1159 Buenos Aires',
    lat: -34.6345,
    lng: -58.3635,
    minutesAgo: 12,
    amount: 31500,
    payment: 'CARD',
    clientPhone: CLIENT_PHONES[1],
    featured: true,
    dockLabel: '2',
  },
];

export function orderNotes(key) {
  return `${DEMO_TAG}:${key}`;
}

export function buildWaypoints() {
  const wp = {};
  for (const r of RIDERS) {
    wp[`rider${r.n}`] = {
      id: `rider${r.n}`,
      label: r.name,
      short: r.label,
      lat: r.lat,
      lng: r.lng,
      kind: 'rider',
    };
  }
  for (const o of ORDERS.filter((x) => x.featured)) {
    const biz = BUSINESSES[o.business];
    wp[`pickup${o.dockLabel}`] = {
      id: `pickup${o.dockLabel}`,
      label: `P${o.dockLabel} ${biz.name.split(' ')[0]}`,
      short: `P${o.dockLabel}`,
      lat: biz.lat,
      lng: biz.lng,
      kind: 'pickup',
      order: Number(o.dockLabel),
    };
    wp[`deliver${o.dockLabel}`] = {
      id: `deliver${o.dockLabel}`,
      label: `E${o.dockLabel}`,
      short: `E${o.dockLabel}`,
      lat: o.lat,
      lng: o.lng,
      kind: 'deliver',
      order: Number(o.dockLabel),
    };
  }
  return wp;
}

export const FEATURED_ROUTES = ORDERS.filter((o) => o.featured).map((o) => {
  const business = BUSINESSES[o.business].name;
  const destParts = o.destination.split(',').map((s) => s.trim());
  return {
    label: o.dockLabel,
    business,
    businessShort: business.replace(/ Grill$/, ''),
    destination: destParts[0],
    deliverArea: destParts[1] || destParts[0],
    pickupId: `pickup${o.dockLabel}`,
    deliverId: `deliver${o.dockLabel}`,
  };
});
