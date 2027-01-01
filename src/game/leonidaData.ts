import type { LandmarkDef, SurfaceType } from '../shared/types';

export interface LeonidaIslandDef {
  id: string;
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  cornerRadius: number;
  kind: 'mainland' | 'beach' | 'key';
  beachEast?: boolean; // sandy strip on east side facing the turquoise ocean
  beachWidth?: number;
}

export interface LeonidaRoadDef {
  id: string;
  name: string;
  width: number;
  lanes: number;
  isBridge?: boolean;
  isOceanDrive?: boolean;
  points: [number, number][];
}

export interface LeonidaBuildingDef {
  id: string;
  cx: number;
  cz: number;
  w: number;
  d: number;
  h: number;
  color: string;
  neonColor: string;
  neonAltColor?: string;
  style: 'art_deco' | 'hotel' | 'tower' | 'villa' | 'marina' | 'club';
  hasAwning?: boolean;
}

export interface LeonidaTrafficLightDef {
  x: number;
  z: number;
  rotY: number;
  phaseOffset: number; // 0 = NS green first, 1 = EW green first
}

// Coastal Leonida / Vice City layout (1 unit = 1 meter)
// East (+X) opens onto the vast shimmering turquoise Atlantic ocean.
// Ocean Drive runs right along the sandy beach & boardwalk on Beach Island!
export const LEONIDA_SPAWN = {
  x: 118,
  z: 148,
  heading: 0.0, // facing North (-Z) along neon-lit Ocean Drive with ocean on the right
};

export const LEONIDA_WORLD_LIMIT = 680;
export const LEONIDA_WATER_LEVEL = -1.6;
export const LEONIDA_GROUND_Y = 0.0;
export const LEONIDA_BRIDGE_PEAK_Y = 7.2;

export const LEONIDA_ISLANDS: LeonidaIslandDef[] = [
  {
    id: 'downtown_mainland',
    name: 'Downtown Vice City',
    minX: -480,
    maxX: -120,
    minZ: -440,
    maxZ: 420,
    cornerRadius: 48,
    kind: 'mainland',
  },
  {
    id: 'vice_beach',
    name: 'Ocean Beach',
    minX: 28,
    maxX: 224,
    minZ: -420,
    maxZ: 340,
    cornerRadius: 44,
    kind: 'beach',
    beachEast: true,
    beachWidth: 66,
  },
  {
    id: 'south_key',
    name: 'Leonida South Key',
    minX: -190,
    maxX: 40,
    minZ: 420,
    maxZ: 560,
    cornerRadius: 36,
    kind: 'key',
    beachEast: true,
    beachWidth: 28,
  },
  {
    id: 'starlight_isle',
    name: 'Starlight Isle',
    minX: -84,
    maxX: -10,
    minZ: -128,
    maxZ: 68,
    cornerRadius: 30,
    kind: 'key',
  },
];

export const LEONIDA_ROADS: LeonidaRoadDef[] = [
  // Ocean Drive — iconic neon beachfront boulevard
  {
    id: 'ocean_drive',
    name: 'Ocean Drive',
    width: 14,
    lanes: 2,
    isOceanDrive: true,
    points: [
      [118, 290],
      [118, 180],
      [118, 40],
      [118, -110],
      [118, -250],
      [118, -360],
    ],
  },
  // Collins Avenue — multi-lane palm-lined avenue west of the Art Deco hotels
  {
    id: 'collins_ave',
    name: 'Collins Boulevard',
    width: 18,
    lanes: 4,
    points: [
      [62, 290],
      [62, 180],
      [62, 40],
      [62, -110],
      [62, -250],
      [62, -360],
    ],
  },
  // Cross streets connecting Collins Blvd & Ocean Drive
  {
    id: 'south_beach_st',
    name: 'South Pointe Street',
    width: 12,
    lanes: 2,
    points: [
      [62, 290],
      [118, 290],
    ],
  },
  {
    id: 'fifth_street',
    name: '5th Street',
    width: 12,
    lanes: 2,
    points: [
      [62, 180],
      [118, 180],
    ],
  },
  {
    id: 'neon_plaza_st',
    name: 'Starlight Causeway East',
    width: 14,
    lanes: 2,
    points: [
      [62, 40],
      [118, 40],
    ],
  },
  {
    id: 'midtown_beach_st',
    name: 'Midtown Street',
    width: 14,
    lanes: 2,
    points: [
      [62, -110],
      [118, -110],
    ],
  },
  {
    id: 'north_causeway_st',
    name: 'Vice Causeway East',
    width: 16,
    lanes: 4,
    points: [
      [62, -250],
      [118, -250],
    ],
  },
  {
    id: 'north_pointe_st',
    name: 'North Pointe Drive',
    width: 12,
    lanes: 2,
    points: [
      [62, -360],
      [118, -360],
    ],
  },
  // Main Causeway Bridge North (Downtown <-> Ocean Beach)
  {
    id: 'north_causeway_bridge',
    name: 'Pont Vice Causeway',
    width: 16,
    lanes: 4,
    isBridge: true,
    points: [
      [-172, -250],
      [-126, -250],
      [-40, -250],
      [34, -250],
      [62, -250],
    ],
  },
  // Starlight Island Bridge (Downtown <-> Starlight Isle <-> Ocean Beach)
  {
    id: 'starlight_bridge_west',
    name: 'Pont Starlight Ouest',
    width: 14,
    lanes: 2,
    isBridge: true,
    points: [
      [-172, 40],
      [-128, 40],
      [-47, 40],
    ],
  },
  {
    id: 'starlight_bridge_east',
    name: 'Pont Starlight Est',
    width: 14,
    lanes: 2,
    isBridge: true,
    points: [
      [-47, 40],
      [34, 40],
      [62, 40],
    ],
  },
  // Leonida Keys South Bridge (Downtown <-> South Key)
  {
    id: 'keys_bridge_west',
    name: 'Pont Leonida Keys',
    width: 14,
    lanes: 2,
    isBridge: true,
    points: [
      [-172, 290],
      [-145, 355],
      [-115, 425],
      [-115, 488],
    ],
  },
  // Leonida Keys East Bridge (South Key <-> Ocean Beach South)
  {
    id: 'keys_bridge_east',
    name: 'Pont Sud Marina',
    width: 14,
    lanes: 2,
    isBridge: true,
    points: [
      [-115, 488],
      [-20, 488],
      [25, 445],
      [62, 340],
      [62, 290],
    ],
  },
  // Starlight Isle inner loop road
  {
    id: 'starlight_loop',
    name: 'Starlight Drive',
    width: 11,
    lanes: 2,
    points: [
      [-47, 40],
      [-47, -85],
    ],
  },
  // Downtown Vice Boulevard (multi-lane grand avenue)
  {
    id: 'vice_boulevard',
    name: 'Vice Boulevard',
    width: 22,
    lanes: 6,
    points: [
      [-172, 340],
      [-172, 290],
      [-172, 180],
      [-172, 40],
      [-172, -110],
      [-172, -250],
      [-172, -370],
    ],
  },
  // Downtown West Skyline Avenue
  {
    id: 'skyline_ave',
    name: 'Biscayne West Avenue',
    width: 16,
    lanes: 4,
    points: [
      [-310, 290],
      [-310, 40],
      [-310, -250],
      [-310, -370],
    ],
  },
  // Downtown cross streets
  {
    id: 'dt_south_cross',
    name: 'Marina Way',
    width: 14,
    lanes: 2,
    points: [
      [-310, 290],
      [-172, 290],
    ],
  },
  {
    id: 'dt_mid_cross',
    name: 'Flagler Street',
    width: 16,
    lanes: 4,
    points: [
      [-310, 40],
      [-172, 40],
    ],
  },
  {
    id: 'dt_north_cross',
    name: 'Palm Causeway West',
    width: 16,
    lanes: 4,
    points: [
      [-310, -250],
      [-172, -250],
    ],
  },
  {
    id: 'dt_top_cross',
    name: 'North Bay Boulevard',
    width: 14,
    lanes: 2,
    points: [
      [-310, -370],
      [-172, -370],
    ],
  },
  // South Key Beach Road
  {
    id: 'south_key_rd',
    name: 'Leonida Key Drive',
    width: 12,
    lanes: 2,
    points: [
      [-160, 488],
      [-115, 488],
      [-20, 488],
    ],
  },
];

// Iconic Art Deco hotels along Ocean Drive + Downtown glass neon towers + Villas on Starlight Isle
export const LEONIDA_BUILDINGS: LeonidaBuildingDef[] = [
  // Ocean Drive Art Deco strip (west side of Ocean Drive, x between 82 and 98 so clear of both roads!)
  { id: 'ad_1', cx: 90, cz: 235, w: 22, d: 34, h: 17, color: '#f7c5cc', neonColor: '#ff3b9a', neonAltColor: '#00f0ff', style: 'art_deco', hasAwning: true },
  { id: 'ad_2', cx: 90, cz: 142, w: 22, d: 28, h: 21, color: '#bff0e2', neonColor: '#00f0ff', neonAltColor: '#ff8a2b', style: 'hotel', hasAwning: true },
  { id: 'ad_3', cx: 90, cz: 94, w: 22, d: 28, h: 16, color: '#fff2d8', neonColor: '#ff8a2b', neonAltColor: '#ff3b9a', style: 'art_deco', hasAwning: true },
  { id: 'ad_4', cx: 90, cz: -14, w: 22, d: 32, h: 24, color: '#d9c6f8', neonColor: '#ff3b9a', neonAltColor: '#48c6ff', style: 'hotel', hasAwning: true },
  { id: 'ad_5', cx: 90, cz: -66, w: 22, d: 30, h: 19, color: '#b8e8ff', neonColor: '#00e5ff', neonAltColor: '#ff52a8', style: 'art_deco', hasAwning: true },
  { id: 'ad_6', cx: 90, cz: -162, w: 22, d: 34, h: 26, color: '#ffd7ba', neonColor: '#ff7b29', neonAltColor: '#ff3b9a', style: 'hotel', hasAwning: true },
  { id: 'ad_7', cx: 90, cz: -206, w: 22, d: 26, h: 18, color: '#f2f7f4', neonColor: '#24f0c8', neonAltColor: '#ff3b9a', style: 'art_deco', hasAwning: true },
  { id: 'ad_8', cx: 90, cz: -306, w: 22, d: 42, h: 30, color: '#f5b8c8', neonColor: '#ff2f92', neonAltColor: '#ffd166', style: 'club', hasAwning: true },

  // West of Collins Boulevard resort condos (between x=36 and x=48 -> actually Collins is x=62 width 18, island edge x=28, so small waterfront condos around x=41)
  { id: 'cb_1', cx: 42, cz: 225, w: 14, d: 28, h: 28, color: '#ede7f6', neonColor: '#ff3b9a', style: 'hotel' },
  { id: 'cb_2', cx: 42, cz: 112, w: 14, d: 32, h: 34, color: '#e0f7fa', neonColor: '#00e5ff', style: 'hotel' },
  { id: 'cb_3', cx: 42, cz: -35, w: 14, d: 36, h: 38, color: '#fce4ec', neonColor: '#ff6ec7', style: 'hotel' },
  { id: 'cb_4', cx: 42, cz: -182, w: 14, d: 34, h: 32, color: '#fff3e0', neonColor: '#ff9100', style: 'hotel' },
  { id: 'cb_5', cx: 42, cz: -305, w: 14, d: 30, h: 26, color: '#e8f5e9', neonColor: '#00ffc8', style: 'marina' },

  // Starlight Isle luxury tropical villas (west & east of x=-47 road)
  { id: 'si_1', cx: -67, cz: -28, w: 18, d: 22, h: 9.5, color: '#fff5ee', neonColor: '#00e5ff', style: 'villa' },
  { id: 'si_2', cx: -27, cz: -32, w: 18, d: 24, h: 10.5, color: '#fdf0f5', neonColor: '#ff3b9a', style: 'villa' },
  { id: 'si_3', cx: -66, cz: -84, w: 16, d: 18, h: 8.5, color: '#eefaf7', neonColor: '#ff9e2c', style: 'villa' },

  // South Key marina club & beach bungalows
  { id: 'sk_1', cx: -58, cz: 454, w: 30, d: 22, h: 11, color: '#ffebd6', neonColor: '#ff6b2b', neonAltColor: '#00f0ff', style: 'club', hasAwning: true },
  { id: 'sk_2', cx: -146, cz: 522, w: 22, d: 18, h: 9, color: '#d7f4ee', neonColor: '#00e5ff', style: 'villa' },
  { id: 'sk_3', cx: -78, cz: 522, w: 28, d: 20, h: 12, color: '#ffd9e4', neonColor: '#ff3b9a', style: 'marina' },
  { id: 'sk_4', cx: -18, cz: 522, w: 24, d: 18, h: 10, color: '#fff3cd', neonColor: '#ffae00', style: 'villa' },

  // Downtown Vice City Skyline (between Biscayne West x=-310 and Vice Blvd x=-172)
  { id: 'dt_1', cx: -242, cz: 215, w: 46, d: 42, h: 68, color: '#1b2a47', neonColor: '#00e5ff', neonAltColor: '#ff3b9a', style: 'tower' },
  { id: 'dt_2', cx: -242, cz: 128, w: 42, d: 38, h: 88, color: '#211c3d', neonColor: '#ff3b9a', neonAltColor: '#ffb703', style: 'tower' },
  { id: 'dt_3', cx: -242, cz: -28, w: 48, d: 46, h: 112, color: '#17233b', neonColor: '#00f5ff', neonAltColor: '#ff2f92', style: 'tower' },
  { id: 'dt_4', cx: -242, cz: -120, w: 44, d: 40, h: 78, color: '#2a1f45', neonColor: '#ff6d00', neonAltColor: '#ff3b9a', style: 'tower' },
  { id: 'dt_5', cx: -242, cz: -188, w: 40, d: 36, h: 62, color: '#1d324a', neonColor: '#00ffd5', style: 'tower' },
  { id: 'dt_6', cx: -242, cz: -312, w: 48, d: 44, h: 96, color: '#241b38', neonColor: '#ff3b9a', neonAltColor: '#00d9ff', style: 'tower' },

  // Far West Downtown High-rises (x = -385)
  { id: 'dw_1', cx: -385, cz: 245, w: 52, d: 48, h: 74, color: '#1e2c45', neonColor: '#ff8a2b', style: 'tower' },
  { id: 'dw_2', cx: -385, cz: 135, w: 48, d: 52, h: 102, color: '#211c3d', neonColor: '#ff3b9a', style: 'tower' },
  { id: 'dw_3', cx: -385, cz: -10, w: 56, d: 50, h: 128, color: '#16253c', neonColor: '#00e5ff', neonAltColor: '#ff3b9a', style: 'tower' },
  { id: 'dw_4', cx: -385, cz: -135, w: 50, d: 48, h: 92, color: '#261e3f', neonColor: '#ff48b0', style: 'tower' },
  { id: 'dw_5', cx: -385, cz: -295, w: 54, d: 52, h: 84, color: '#1a2e45', neonColor: '#00f0ff', style: 'tower' },
];

// Functional glowing traffic lights at main intersections
export const LEONIDA_TRAFFIC_LIGHTS: LeonidaTrafficLightDef[] = [
  { x: 127, z: 189, rotY: 0, phaseOffset: 0 },
  { x: 109, z: 171, rotY: Math.PI, phaseOffset: 0 },
  { x: 127, z: 49, rotY: 0, phaseOffset: 1 },
  { x: 109, z: 31, rotY: Math.PI, phaseOffset: 1 },
  { x: 127, z: -101, rotY: 0, phaseOffset: 0 },
  { x: 109, z: -241, rotY: Math.PI, phaseOffset: 1 },
  { x: 73, z: 49, rotY: 0, phaseOffset: 0 },
  { x: 51, z: -241, rotY: Math.PI, phaseOffset: 0 },
  { x: -160, z: 50, rotY: 0, phaseOffset: 0 },
  { x: -184, z: -240, rotY: Math.PI, phaseOffset: 1 },
  { x: -160, z: 299, rotY: 0, phaseOffset: 0 },
];

export const LEONIDA_LANDMARKS: LandmarkDef[] = [
  {
    id: 'ocean_drive',
    name: 'Ocean Drive — Néons & Palmiers',
    subtitle: 'Avenue mythique en bord de plage · Hôtels Art Déco',
    x: 118,
    z: 148,
    heading: 0,
    zoneType: 'beach',
  },
  {
    id: 'art_deco_hotels',
    name: 'Quartier Art Déco & Boardwalk',
    subtitle: 'Façades pastel, néons rose/cyan et promenade piétonne',
    x: 118,
    z: -40,
    heading: 0,
    zoneType: 'heritage',
  },
  {
    id: 'starlight_bridge',
    name: 'Pont Starlight & Île Privée',
    subtitle: 'Pont panoramique au-dessus de l’océan turquoise',
    x: -47,
    z: 40,
    heading: Math.PI / 2,
    zoneType: 'bridge',
  },
  {
    id: 'vice_causeway',
    name: 'Pont Vice Causeway (Nord)',
    subtitle: 'Grand pont à 4 voies reliant Downtown à la plage',
    x: -45,
    z: -250,
    heading: Math.PI / 2,
    zoneType: 'bridge',
  },
  {
    id: 'downtown_vice',
    name: 'Downtown — Vice Boulevard',
    subtitle: 'Boulevard urbain à 6 voies & gratte-ciel illuminés',
    x: -172,
    z: 20,
    heading: 0,
    zoneType: 'city',
  },
  {
    id: 'leonida_keys',
    name: 'Leonida Keys — Marina Sud',
    subtitle: 'Îles tropicales reliées par des ponts côtiers',
    x: -60,
    z: 488,
    heading: -Math.PI / 2,
    zoneType: 'dam',
  },
  {
    id: 'sunset_pier',
    name: 'Sunset Beach & Poste Secours',
    subtitle: 'Sable doré, océan turquoise et coucher de soleil',
    x: 174,
    z: 60,
    heading: 0,
    zoneType: 'nature',
  },
  {
    id: 'vice_club_north',
    name: 'North Pointe Neon Club',
    subtitle: 'Bout Nord d’Ocean Drive · Vue baie & marina',
    x: 118,
    z: -310,
    heading: Math.PI,
    zoneType: 'cinema',
  },
];

function roundedRectSDF(
  px: number,
  pz: number,
  isl: LeonidaIslandDef
): number {
  const cx = (isl.minX + isl.maxX) * 0.5;
  const cz = (isl.minZ + isl.maxZ) * 0.5;
  const hx = (isl.maxX - isl.minX) * 0.5 - isl.cornerRadius;
  const hz = (isl.maxZ - isl.minZ) * 0.5 - isl.cornerRadius;
  const dx = Math.max(Math.abs(px - cx) - hx, 0);
  const dz = Math.max(Math.abs(pz - cz) - hz, 0);
  return Math.hypot(dx, dz) - isl.cornerRadius;
}

export function getLeonidaIslandAt(x: number, z: number): LeonidaIslandDef | null {
  for (let i = 0; i < LEONIDA_ISLANDS.length; i++) {
    const isl = LEONIDA_ISLANDS[i];
    if (roundedRectSDF(x, z, isl) <= 0) return isl;
  }
  return null;
}

function distToSegmentSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): { dSq: number; t: number } {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) return { dSq: (px - ax) * (px - ax) + (pz - az) * (pz - az), t: 0 };
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq));
  const cx = ax + vx * t;
  const cz = az + vz * t;
  return { dSq: (px - cx) * (px - cx) + (pz - cz) * (pz - cz), t };
}

export function getLeonidaBridgeHeightAt(x: number, z: number): number | null {
  for (let i = 0; i < LEONIDA_ROADS.length; i++) {
    const r = LEONIDA_ROADS[i];
    if (!r.isBridge) continue;
    const pts = r.points;
    let totalLen = 0;
    const segLens: number[] = [];
    for (let j = 0; j < pts.length - 1; j++) {
      const l = Math.hypot(pts[j + 1][0] - pts[j][0], pts[j + 1][1] - pts[j][1]);
      segLens.push(l);
      totalLen += l;
    }
    let bestDistSq = Infinity;
    let bestFrac = 0;
    let accLen = 0;
    for (let j = 0; j < pts.length - 1; j++) {
      const res = distToSegmentSq(x, z, pts[j][0], pts[j][1], pts[j + 1][0], pts[j + 1][1]);
      if (res.dSq < bestDistSq) {
        bestDistSq = res.dSq;
        bestFrac = (accLen + res.t * segLens[j]) / Math.max(1, totalLen);
      }
      accLen += segLens[j];
    }
    if (bestDistSq <= (r.width * 0.5 + 1.5) * (r.width * 0.5 + 1.5)) {
      // Smooth arched bridge deck rising cleanly above turquoise bay
      const arch = Math.sin(Math.max(0, Math.min(1, bestFrac)) * Math.PI);
      const ease = arch * arch * (3 - 2 * arch);
      return 0.14 + ease * LEONIDA_BRIDGE_PEAK_Y;
    }
  }
  return null;
}

export function sampleLeonidaHeight(x: number, z: number): number {
  const bridgeH = getLeonidaBridgeHeightAt(x, z);
  if (bridgeH !== null) return bridgeH;

  const isl = getLeonidaIslandAt(x, z);
  if (isl) {
    if (isl.beachEast && isl.beachWidth) {
      const fromEast = isl.maxX - x;
      if (fromEast < isl.beachWidth) {
        // Gentle beach slope toward turquoise water
        const t = Math.max(0, Math.min(1, fromEast / isl.beachWidth));
        return -0.35 + t * 0.35;
      }
    }
    return LEONIDA_GROUND_Y;
  }
  return LEONIDA_WATER_LEVEL;
}

export function sampleLeonidaSurface(x: number, z: number): SurfaceType {
  // Check bridge first so bridges over water report 'bridge'
  if (getLeonidaBridgeHeightAt(x, z) !== null) return 'bridge';

  for (let i = 0; i < LEONIDA_ROADS.length; i++) {
    const r = LEONIDA_ROADS[i];
    if (r.isBridge) continue;
    const pts = r.points;
    const hw = r.width * 0.5 + 0.6;
    const hwSq = hw * hw;
    for (let j = 0; j < pts.length - 1; j++) {
      if (distToSegmentSq(x, z, pts[j][0], pts[j][1], pts[j + 1][0], pts[j + 1][1]).dSq <= hwSq) {
        return 'asphalt';
      }
    }
  }

  const isl = getLeonidaIslandAt(x, z);
  if (isl) {
    if (isl.beachEast && isl.beachWidth && isl.maxX - x < isl.beachWidth) {
      return 'sand';
    }
    return 'asphalt'; // paved sidewalks/plazas
  }
  return 'water';
}

export function getLeonidaZoneName(x: number, z: number): string {
  if (getLeonidaBridgeHeightAt(x, z) !== null) {
    if (z < -180) return 'Pont Vice Causeway — Leonida';
    if (z > 240) return 'Pont Leonida Keys';
    return 'Pont Starlight — Leonida Bay';
  }
  const isl = getLeonidaIslandAt(x, z);
  if (isl?.id === 'vice_beach') {
    if (x > 136) return 'Ocean Beach — Plage Turquoise';
    if (x > 96) return 'Ocean Drive — Art Déco';
    return 'Collins Boulevard — Vice City';
  }
  if (isl?.id === 'starlight_isle') return 'Starlight Isle — Villas';
  if (isl?.id === 'south_key') return 'Leonida Keys — Marina Sud';
  if (isl?.id === 'downtown_mainland') {
    return x < -280 ? 'Biscayne West — Downtown' : 'Vice Boulevard — Downtown';
  }
  return 'Baie de Leonida — Océan';
}

// Road-only Dijkstra graph router for Leonida GPS (pink/blue route line)
interface GraphNode {
  id: number;
  x: number;
  z: number;
  edges: { to: number; w: number }[];
}

let cachedNodes: GraphNode[] | null = null;

function getLeonidaGraph(): GraphNode[] {
  if (cachedNodes) return cachedNodes;
  const nodes: GraphNode[] = [];
  const findOrAdd = (x: number, z: number): number => {
    for (let i = 0; i < nodes.length; i++) {
      if (Math.hypot(nodes[i].x - x, nodes[i].z - z) < 3.5) return i;
    }
    const id = nodes.length;
    nodes.push({ id, x, z, edges: [] });
    return id;
  };
  const addEdge = (a: number, b: number) => {
    if (a === b) return;
    const w = Math.hypot(nodes[b].x - nodes[a].x, nodes[b].z - nodes[a].z);
    if (!nodes[a].edges.some((e) => e.to === b)) nodes[a].edges.push({ to: b, w });
    if (!nodes[b].edges.some((e) => e.to === a)) nodes[b].edges.push({ to: a, w });
  };

  for (const r of LEONIDA_ROADS) {
    let prev = -1;
    for (const [px, pz] of r.points) {
      const idx = findOrAdd(px, pz);
      if (prev >= 0) addEdge(prev, idx);
      prev = idx;
    }
  }
  cachedNodes = nodes;
  return nodes;
}

export function computeLeonidaRoute(
  sx: number,
  sz: number,
  tx: number,
  tz: number
): { worldPath: [number, number][]; distanceMeters: number; durationMillis: number } | null {
  const nodes = getLeonidaGraph();
  if (nodes.length < 2) return null;
  let startId = 0;
  let endId = 0;
  let minS = Infinity;
  let minE = Infinity;
  for (let i = 0; i < nodes.length; i++) {
    const ds = Math.hypot(nodes[i].x - sx, nodes[i].z - sz);
    if (ds < minS) {
      minS = ds;
      startId = i;
    }
    const de = Math.hypot(nodes[i].x - tx, nodes[i].z - tz);
    if (de < minE) {
      minE = de;
      endId = i;
    }
  }

  const dist = new Float64Array(nodes.length).fill(Infinity);
  const prev = new Int32Array(nodes.length).fill(-1);
  const visited = new Uint8Array(nodes.length);
  dist[startId] = 0;

  for (let step = 0; step < nodes.length; step++) {
    let u = -1;
    let best = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      if (!visited[i] && dist[i] < best) {
        best = dist[i];
        u = i;
      }
    }
    if (u === -1 || u === endId) break;
    visited[u] = 1;
    for (const edge of nodes[u].edges) {
      const alt = dist[u] + edge.w;
      if (alt < dist[edge.to]) {
        dist[edge.to] = alt;
        prev[edge.to] = u;
      }
    }
  }

  if (!Number.isFinite(dist[endId])) return null;
  const path: [number, number][] = [];
  let cur = endId;
  while (cur !== -1) {
    path.push([nodes[cur].x, nodes[cur].z]);
    cur = prev[cur];
  }
  path.reverse();
  const distanceMeters = dist[endId];
  return {
    worldPath: path,
    distanceMeters,
    durationMillis: Math.round((distanceMeters / 16.5) * 1000),
  };
}
