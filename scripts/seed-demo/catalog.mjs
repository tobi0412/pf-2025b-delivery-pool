/** Catálogo fijo de la seed demo (CABA, montos ARS creíbles). */

export const PASSWORD = 'juancruz';
export const EMAIL = (n) => `jboullosagutierrez+${n}@itba.edu.ar`;
export const DEMO_TAG = 'demo-seed-2026';

export const ADMIN = {
  n: 51,
  name: 'Martín Ríos',
  email: EMAIL(51),
  payoutCbu: '0070293620000043219876',
  payoutAlias: 'martin.rios.dp',
};

export const POOLS = [
  {
    key: 'A',
    name: 'Pool Palermo–Belgrano',
    center: { lat: -34.5875, lng: -58.425 },
    radiusMeters: 8000,
    hourlyRate: 12000,
    cashLimitDefault: 150000,
    equalShare: 0.5,
  },
  {
    key: 'B',
    name: 'Pool Colegiales–Chacarita',
    center: { lat: -34.573, lng: -58.449 },
    radiusMeters: 6000,
    hourlyRate: 10000,
    cashLimitDefault: 120000,
    equalShare: 0.5,
  },
];

export const BUSINESSES = [
  // Pool A (5)
  {
    n: 10,
    pool: 'A',
    name: 'Don Julio Grill',
    phone: '1148321901',
    address: 'Guatemala 4699, Palermo, C1425 Buenos Aires',
    lat: -34.5862,
    lng: -58.4241,
    cbu: '0170099120000045678901',
    alias: 'donjulio.grill',
  },
  {
    n: 11,
    pool: 'A',
    name: 'Sushi Club Belgrano',
    phone: '1147882203',
    address: 'Av. Cabildo 2450, Belgrano, C1428 Buenos Aires',
    lat: -34.5608,
    lng: -58.4562,
    cbu: '0720000788000034567890',
    alias: 'sushiclub.belgrano',
  },
  {
    n: 12,
    pool: 'A',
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
    pool: 'A',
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
    pool: 'A',
    name: 'Heladería Cadore',
    phone: '1148125560',
    address: 'Av. Corrientes 1695, San Nicolás, C1042 Buenos Aires',
    lat: -34.6041,
    lng: -58.3912,
    cbu: '0290000010000055512345',
    alias: 'cadore.helados',
  },
  // Pool B (3)
  {
    n: 15,
    pool: 'B',
    name: 'Panadería La Espiga',
    phone: '1145547781',
    address: 'Av. Federico Lacroze 2250, Colegiales, C1426 Buenos Aires',
    lat: -34.5755,
    lng: -58.4482,
    cbu: '0340000901000076543210',
    alias: 'laespiga.pan',
  },
  {
    n: 16,
    pool: 'B',
    name: 'Parrilla El Preferido',
    phone: '1145569012',
    address: 'Av. Elcano 3250, Colegiales, C1426 Buenos Aires',
    lat: -34.5718,
    lng: -58.4521,
    cbu: '0440001201000011223344',
    alias: 'preferido.parrilla',
  },
  {
    n: 17,
    pool: 'B',
    name: 'Burger Joint Chacarita',
    phone: '1145573344',
    address: 'Av. Dorrego 850, Chacarita, C1414 Buenos Aires',
    lat: -34.5864,
    lng: -58.4548,
    cbu: '0150000601000099887766',
    alias: 'burgerjoint.chaca',
  },
];

export const RIDERS = [
  // Pool A (6)
  { n: 110, pool: 'A', firstName: 'Tomás', surname: 'Benítez', phone: '1155011101', dni: '38451201', type: 'MOTORCYCLE', plate: 'AB123CD', lat: -34.585, lng: -58.422 },
  { n: 111, pool: 'A', firstName: 'Camila', surname: 'Ruiz', phone: '1155011102', dni: '40122887', type: 'BIKE', plate: null, lat: -34.589, lng: -58.428 },
  { n: 112, pool: 'A', firstName: 'Nicolás', surname: 'Acosta', phone: '1155011103', dni: '37221994', type: 'MOTORCYCLE', plate: 'AC456EF', lat: -34.582, lng: -58.431 },
  { n: 113, pool: 'A', firstName: 'Valentina', surname: 'Mora', phone: '1155011104', dni: '41556772', type: 'MOTORCYCLE', plate: 'AD789GH', lat: -34.591, lng: -58.419 },
  { n: 114, pool: 'A', firstName: 'Diego', surname: 'Farías', phone: '1155011105', dni: '35881220', type: 'CAR', plate: 'AE012IJ', lat: -34.578, lng: -58.435 },
  { n: 115, pool: 'A', firstName: 'Sofía', surname: 'Paredes', phone: '1155011106', dni: '42334118', type: 'BIKE', plate: null, lat: -34.586, lng: -58.441 },
  // Pool B (4)
  { n: 116, pool: 'B', firstName: 'Lucas', surname: 'Méndez', phone: '1155012101', dni: '39110445', type: 'MOTORCYCLE', plate: 'BA345KL', lat: -34.574, lng: -58.447 },
  { n: 117, pool: 'B', firstName: 'Martina', surname: 'Quiroga', phone: '1155012102', dni: '40887661', type: 'MOTORCYCLE', plate: 'BB678MN', lat: -34.571, lng: -58.451 },
  { n: 118, pool: 'B', firstName: 'Agustín', surname: 'Vidal', phone: '1155012103', dni: '36779003', type: 'BIKE', plate: null, lat: -34.577, lng: -58.455 },
  { n: 119, pool: 'B', firstName: 'Florencia', surname: 'Castro', phone: '1155012104', dni: '41995532', type: 'MOTORCYCLE', plate: 'BC901OP', lat: -34.58, lng: -58.449 },
];

/** Destinos creíbles cerca de cada pool. */
export const DESTINATIONS_A = [
  { address: 'Av. Santa Fe 3200, Palermo, CABA', lat: -34.5828, lng: -58.4112 },
  { address: 'Scalabrini Ortiz 2100, Palermo, CABA', lat: -34.5881, lng: -58.4155 },
  { address: 'Av. Libertador 5500, Palermo, CABA', lat: -34.5675, lng: -58.4308 },
  { address: 'Juramento 1800, Belgrano, CABA', lat: -34.5622, lng: -58.4521 },
  { address: 'Cabildo 1700, Belgrano, CABA', lat: -34.5668, lng: -58.4495 },
  { address: 'Arenales 2400, Recoleta, CABA', lat: -34.5925, lng: -58.3988 },
  { address: 'Thames 1600, Palermo Soho, CABA', lat: -34.5889, lng: -58.4322 },
  { address: 'Av. Córdoba 4500, Palermo, CABA', lat: -34.5962, lng: -58.4215 },
];

export const DESTINATIONS_B = [
  { address: 'Av. Álvarez Thomas 1200, Colegiales, CABA', lat: -34.5768, lng: -58.4462 },
  { address: 'Moldes 2100, Colegiales, CABA', lat: -34.5725, lng: -58.4508 },
  { address: 'Av. Corrientes 5800, Chacarita, CABA', lat: -34.5882, lng: -58.4485 },
  { address: 'Charlone 900, Chacarita, CABA', lat: -34.5845, lng: -58.4522 },
  { address: 'Av. Forest 1400, Colegiales, CABA', lat: -34.5698, lng: -58.4471 },
];

export const MENU_ITEMS = [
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

export const CLIENT_PHONES = [
  '1156789012',
  '1167890123',
  '1145678901',
  '1178901234',
  '1134567890',
  '1189012345',
  '1123456789',
  '1190123456',
];
