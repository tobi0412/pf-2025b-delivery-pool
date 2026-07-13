/**
 * Demo de presentación — Pool Norte CABA (mini) + Pool Palermo–Belgrano (rico).
 * Mini: 2 comercios, 1 rider, 1 pedido Sushi READY (Don Julio se carga en vivo).
 *
 * Geografía demo:
 *   Rider Nuñez → Sushi pickup Belgrano → entrega San Telmo
 *   Don Julio (manual): pickup Palermo → entrega La Boca (botonera E2)
 */

export const PASSWORD = 'juancruz';
export const EMAIL = (n) => `tveslosada+${n}@itba.edu.ar`;
/** Referencia interna para limpieza idempotente (no usar en descripciones visibles). */
export const SEED_REF = 'dp-opt-v2';
export const SEED_REF_RICH = 'dp-opt-v2-r';

/** Etiquetas legacy de corridas anteriores — solo para purge en re-seed. */
export const LEGACY_SEED_TAGS = [
  'presentation-demo-2026',
  'presentation-rich-2026',
  'demo-seed-2026',
];

export const ADMIN = {
  n: 1,
  name: 'Tobias Ves Losada',
  payoutCbu: '0070293620000043219876',
  payoutAlias: 'tobias.veslosada.dp',
};

export const POOL = {
  name: 'Pool Norte CABA',
  center: { lat: -34.575, lng: -58.42 },
  radiusMeters: 12000,
  hourlyRate: 12000,
  cashLimitDefault: 150000,
  equalShare: 0.5,
};

export const RICH_POOL = {
  name: 'Pool Palermo–Belgrano',
  center: { lat: -34.5875, lng: -58.425 },
  radiusMeters: 8000,
  hourlyRate: 12000,
  cashLimitDefault: 150000,
  equalShare: 0.5,
};

/** Comercios del pool rico (Palermo–Belgrano sin Don Julio/Sushi). */
export const RICH_BUSINESSES = [
  {
    n: 12,
    name: 'Café Martínez Palermo',
    phone: '1148034412',
    address: 'Honduras 5273, Palermo, C1414 Buenos Aires',
    lat: -34.5889,
    lng: -58.4305,
    cbu: '0110599520000012345678',
    alias: 'martinez.palermo',
  },
  {
    n: 13,
    name: 'Empanadas El Sanjuanino',
    phone: '1147719088',
    address: 'Posadas 1515, Recoleta, C1112 Buenos Aires',
    lat: -34.5897,
    lng: -58.3875,
    cbu: '0140009701000098765432',
    alias: 'sanjuanino.emp',
  },
  {
    n: 14,
    name: 'Heladería Cadore',
    phone: '1148125560',
    address: 'Av. Corrientes 1695, San Nicolás, C1042 Buenos Aires',
    lat: -34.6041,
    lng: -58.3912,
    cbu: '0290000010000055512345',
    alias: 'cadore.helados',
  },
];

export const RICH_RIDERS = [
  { n: 110, firstName: 'Lucas', surname: 'Méndez', phone: '1155012101', dni: '39110445', type: 'MOTORCYCLE', plate: 'BA345KL', lat: -34.574, lng: -58.447 },
  { n: 111, firstName: 'Camila', surname: 'Ruiz', phone: '1155011102', dni: '40122887', type: 'BIKE', plate: null, lat: -34.589, lng: -58.428 },
  { n: 112, firstName: 'Nicolás', surname: 'Acosta', phone: '1155011103', dni: '37221994', type: 'MOTORCYCLE', plate: 'AC456EF', lat: -34.582, lng: -58.431 },
  { n: 113, firstName: 'Valentina', surname: 'Mora', phone: '1155011104', dni: '41556772', type: 'MOTORCYCLE', plate: 'AD789GH', lat: -34.591, lng: -58.419 },
  { n: 114, firstName: 'Diego', surname: 'Farías', phone: '1155011105', dni: '35881220', type: 'CAR', plate: 'AE012IJ', lat: -34.578, lng: -58.435 },
  { n: 115, firstName: 'Sofía', surname: 'Paredes', phone: '1155011106', dni: '42334118', type: 'BIKE', plate: null, lat: -34.586, lng: -58.441 },
];

export const RICH_DESTINATIONS = [
  { address: 'Av. Santa Fe 3200, Palermo, CABA', lat: -34.5828, lng: -58.4112 },
  { address: 'Scalabrini Ortiz 2100, Palermo, CABA', lat: -34.5881, lng: -58.4155 },
  { address: 'Av. Libertador 5500, Palermo, CABA', lat: -34.5675, lng: -58.4308 },
  { address: 'Juramento 1800, Belgrano, CABA', lat: -34.5622, lng: -58.4521 },
  { address: 'Cabildo 1700, Belgrano, CABA', lat: -34.5668, lng: -58.4495 },
  { address: 'Arenales 2400, Recoleta, CABA', lat: -34.5925, lng: -58.3988 },
  { address: 'Thames 1600, Palermo Soho, CABA', lat: -34.5889, lng: -58.4322 },
  { address: 'Av. Córdoba 4500, Palermo, CABA', lat: -34.5962, lng: -58.4215 },
];

export const RICH_MENU_ITEMS = [
  'Hamburguesa completa + papas',
  'Pizza muzzarella grande',
  'Combo sushi 20 piezas',
  'Milanesa napolitana con guarnición',
  'Ensalada César + limonada',
  'Empanadas x12 surtidas',
  'Bife de chorizo para 2',
  'Helado 1kg + toppings',
  'Café con medialunas x6',
  'Burger doble cheddar',
  'Ramen miso + gyozas',
  'Tarta de verdura + ensalada',
];

export const RICH_CLIENT_PHONES = [
  '1156789012',
  '1167890123',
  '1145678901',
  '1178901234',
  '1134567890',
  '1189012345',
  '1123456789',
  '1190123456',
];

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
    destination: 'Defensa 1200, San Telmo, C1143 Buenos Aires',
    lat: -34.6025,
    lng: -58.3712,
    minutesAgo: 18,
    amount: 22400,
    payment: 'CARD',
    clientPhone: CLIENT_PHONES[0],
    featured: true,
    dockLabel: '1',
  },
];

/** Ruta manual Don Julio — pedido lo carga el usuario en la web. */
export const MANUAL_DOCK_ROUTES = [
  {
    label: '2',
    business: 'donJulio',
    destination: 'La Boca',
    lat: -34.63499657375369,
    lng: -58.361199980065635,
    deliverArea: 'La Boca',
  },
];

/** Paradas intermedias entre inicio del rider y el primer pickup (demo en vivo). */
export const TRANSIT_WAYPOINTS = [
  {
    id: 'transit1',
    label: 'Saavedra — camino a Sushi',
    short: 'Saavedra',
    lat: -34.5464,
    lng: -58.4556,
    kind: 'transit',
    hint: 'Rider en ruta hacia Sushi Club Belgrano (entre Nuñez y Belgrano)',
  },
];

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
      hint: 'Check-in en Nuñez — el optimizer asigna pedido Sushi Club',
    };
  }
  for (const t of TRANSIT_WAYPOINTS) {
    wp[t.id] = { ...t };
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
      hint: `Retiro en ${biz.name}`,
    };
    wp[`deliver${o.dockLabel}`] = {
      id: `deliver${o.dockLabel}`,
      label: `E${o.dockLabel}`,
      short: `E${o.dockLabel}`,
      lat: o.lat,
      lng: o.lng,
      kind: 'deliver',
      order: Number(o.dockLabel),
      hint: `Entrega ${o.destination.split(',')[0].trim()}`,
    };
  }
  for (const r of MANUAL_DOCK_ROUTES) {
    const biz = BUSINESSES[r.business];
    wp[`pickup${r.label}`] = {
      id: `pickup${r.label}`,
      label: `P${r.label} ${biz.name.split(' ')[0]}`,
      short: `P${r.label}`,
      lat: biz.lat,
      lng: biz.lng,
      kind: 'pickup',
      order: Number(r.label),
      hint: `Retiro en ${biz.name}`,
    };
    wp[`deliver${r.label}`] = {
      id: `deliver${r.label}`,
      label: `E${r.label}`,
      short: `E${r.label}`,
      lat: r.lat,
      lng: r.lng,
      kind: 'deliver',
      order: Number(r.label),
      hint: `Entrega ${r.destination} (${r.deliverArea})`,
    };
  }
  return wp;
}

function routeFromOrder(o) {
  const business = BUSINESSES[o.business].name;
  const destParts = o.destination.split(',').map((s) => s.trim());
  const businessShort = business.replace(/ Grill$/, '').replace(/ Club Belgrano$/, '');
  return {
    label: o.dockLabel,
    business,
    businessShort,
    destination: destParts[0],
    deliverArea: destParts[1] || destParts[0],
    pickupId: `pickup${o.dockLabel}`,
    deliverId: `deliver${o.dockLabel}`,
    pickupHint: `Retiro en ${business} — marcá RETIRADO → IN_TRAVEL`,
    deliverHint: `Entrega ${destParts[0]} (${destParts[1] || ''}) — marcá ENTREGADO`,
  };
}

function routeFromManual(r) {
  const business = BUSINESSES[r.business].name;
  const businessShort = business.replace(/ Grill$/, '').replace(/ Club Belgrano$/, '');
  return {
    label: r.label,
    business,
    businessShort,
    destination: r.destination,
    deliverArea: r.deliverArea,
    pickupId: `pickup${r.label}`,
    deliverId: `deliver${r.label}`,
    pickupHint: `Retiro en ${business} — marcá RETIRADO → IN_TRAVEL`,
    deliverHint: `Entrega ${r.destination} (${r.deliverArea}) — marcá ENTREGADO`,
  };
}

export const FEATURED_ROUTES = [
  ...ORDERS.filter((o) => o.featured).map(routeFromOrder),
  ...MANUAL_DOCK_ROUTES.map(routeFromManual),
];
