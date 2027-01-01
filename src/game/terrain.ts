import type { SurfaceType } from '../shared/types';
import { OSM_ROADS, OSM_SCHOOL_POLY } from './tabounteOsmData';

export interface RoadPathDef {
  id: string;
  name: string;
  width: number;
  isPiste?: boolean;
  highway?: string;
  ref?: string;
  points: [number, number][]; // [x, z] exact 1:1 meters from Tabounte center (30.8929, -6.9016)
}

export interface WorldCollider {
  x: number;
  z: number;
  radius: number;
  label?: string;
}

export interface BoxCollider {
  cx: number;
  cz: number;
  hx: number;
  hz: number;
  rotY: number; // Three.js rotation around +Y matching building mesh
  label?: string;
}

export interface WallSegmentCollider {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  halfThick: number;
  label?: string;
}

export interface PhysicsColliders {
  circles: WorldCollider[];
  boxes: BoxCollider[];
  walls: WallSegmentCollider[];
}

export interface RoundaboutDef {
  id: string;
  name: string;
  x: number;
  z: number;
  outerRadius: number;
  innerRadius: number;
}

export interface SpeedBumpDef {
  x: number;
  z: number;
  rotY: number;
  width: number;
  length: number;
  height: number;
}

// No fictional roundabouts inside the real Tabounte neighborhood
export const ROUNDABOUTS: RoundaboutDef[] = [];

// Authentic calming speed bumps placed only on real paved RN9 approach near Tabounte
export const SPEED_BUMPS: SpeedBumpDef[] = [
  { x: 17.6, z: -381.4, rotY: 0.35, width: 9.6, length: 2.0, height: 0.12 },
  { x: 150.8, z: -307.1, rotY: 0.72, width: 9.6, length: 2.0, height: 0.12 },
];

// Kept well outside Tabounte 1:1 core so no imaginary river cuts across real streets
export function ouedCenterX(_z: number): number {
  return 1180;
}

// Exact 1:1 road network from OpenStreetMap Overpass data for Tabounte, Ouarzazate.
// Strictly preserves REAL surface: asphalt ONLY on true paved roads (RN9 primary / tertiary);
// every residential/unclassified/track/path alley remains natural ochre packed-earth (*terre battue*).
export const ROAD_PATHS: RoadPathDef[] = OSM_ROADS.map((r) => ({
  id: r.id,
  name: r.name,
  width: r.width,
  isPiste: !r.asphalt,
  highway: r.highway,
  ref: r.ref,
  points: r.points,
}));

function hash2(x: number, z: number): number {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function smoothNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x: number, z: number): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    val += amp * smoothNoise(x * freq, z * freq);
    freq *= 2.04;
    amp *= 0.48;
  }
  return val;
}

function distPointToSegmentSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  const cx = ax + t * dx;
  const cz = az + t * dz;
  return (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
}

function pointInPolygon(x: number, z: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export interface RoadDistanceInfo {
  dist: number;
  width: number;
  isPiste: boolean;
  roadId: string;
}

export function getNearestRoad(x: number, z: number): RoadDistanceInfo {
  let bestDistSq = Infinity;
  let bestWidth = 6;
  let bestPiste = true;
  let bestId = '';
  for (let r = 0; r < ROAD_PATHS.length; r++) {
    const road = ROAD_PATHS[r];
    const pts = road.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const dSq = distPointToSegmentSq(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestWidth = road.width;
        bestPiste = Boolean(road.isPiste);
        bestId = road.id;
      }
    }
  }
  return { dist: Math.sqrt(bestDistSq), width: bestWidth, isPiste: bestPiste, roadId: bestId };
}

// Keep the entire 1:1 Tabounte neighborhood flat and true to street elevations,
// rising smoothly into stony hills and the High Atlas mountains along the far horizon.
function cityFlattenFactor(x: number, z: number): number {
  const dTabounte = Math.hypot(x * 0.92, (z + 60) * 0.92);
  return 1 - Math.min(1, Math.max(0, (dTabounte - 480) / 210));
}

export function sampleNaturalTerrainHeight(x: number, z: number): number {
  let h = (fbm(x * 0.0024 + 3.1, z * 0.0024 + 1.7) - 0.42) * 12;
  h += (fbm(x * 0.009 - 2.4, z * 0.009 + 5.2) - 0.5) * 2.2;

  // High Atlas mountains rising dramatically north of Tabounte
  if (z < -520) {
    const northFactor = Math.min(1.5, (-z - 520) / 480);
    const mountainNoise = Math.pow(fbm(x * 0.0038 + 8.1, z * 0.0038 - 4.3), 1.35);
    h += northFactor * northFactor * (58 + mountainNoise * 130);
  }

  // Southern desert mesas & stony hills
  if (z > 480) {
    const southFactor = Math.min(1.2, (z - 480) / 520);
    const dune = fbm(x * 0.0034 - 5.2, z * 0.0034 + 3.4);
    h += southFactor * (14 + dune * 34);
  }

  // Outer perimeter mountain enclosure
  const edgeDist = Math.max(Math.abs(x), Math.abs(z));
  if (edgeDist > 780) {
    const wallT = Math.min(1.8, (edgeDist - 780) / 260);
    const ridge = fbm(x * 0.006, z * 0.006);
    h += wallT * wallT * (48 + ridge * 92);
  }

  const flat = cityFlattenFactor(x, z);
  h = h * (1 - flat * 0.99);
  return h;
}

export function isOnBridge(_x: number, _z: number): boolean {
  return false;
}

export const WATER_LEVEL_Y = -6.0;

export function sampleGroundHeight(x: number, z: number): number {
  let h = sampleNaturalTerrainHeight(x, z);
  for (let i = 0; i < SPEED_BUMPS.length; i++) {
    const sb = SPEED_BUMPS[i];
    const dx = x - sb.x;
    const dz = z - sb.z;
    if (dx * dx + dz * dz > sb.width * sb.width) continue;
    const cos = Math.cos(-sb.rotY);
    const sin = Math.sin(-sb.rotY);
    const localX = dx * cos - dz * sin;
    const localZ = dx * sin + dz * cos;
    if (Math.abs(localX) <= sb.width * 0.5 && Math.abs(localZ) <= sb.length * 0.5) {
      const t = localZ / (sb.length * 0.5);
      h += Math.cos(t * Math.PI * 0.5) * sb.height;
    }
  }
  return h;
}

// Strict surface lookup: asphalt ONLY on true paved OSM roads (RN9 primary / tertiary);
// unpaved dirt streets & alleys return 'piste', open terrain returns 'sand'.
export function sampleSurfaceType(x: number, z: number): SurfaceType {
  const roadInfo = getNearestRoad(x, z);
  if (roadInfo.dist <= roadInfo.width * 0.55) {
    return roadInfo.isPiste ? 'piste' : 'asphalt';
  }
  const naturalY = sampleNaturalTerrainHeight(x, z);
  if (naturalY > 18) return 'rock';
  return 'sand';
}

// Accurate Moroccan neighborhood zone label from exact 1:1 Tabounte coordinates
export function getZoneName(x: number, z: number): string {
  if (pointInPolygon(x, z, OSM_SCHOOL_POLY) || (x > 36 && x < 72 && z > -225 && z < -8)) {
    return 'Lycée Abou Bakr Esseddik';
  }
  const near = getNearestRoad(x, z);
  if (!near.isPiste && near.dist < 18) {
    return near.roadId.includes('1210801054') || near.roadId.includes('49155969')
      ? 'Route Asphaltée Est — Tabounte'
      : 'Route Nationale N9 — Tabounte';
  }
  if (x < -120) return 'Tabounte Ouest — Ruelles';
  if (z > 80) return 'Tabounte Sud — Quartier';
  if (x > 220) return 'Tabounte Est';
  return 'Tabounte — Ouarzazate';
}

export function samplePolyline(
  points: [number, number][],
  stepMeters = 10
): { x: number; z: number; tx: number; tz: number }[] {
  const out: { x: number; z: number; tx: number; tz: number }[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i];
    const [bx, bz] = points[i + 1];
    const segLen = Math.hypot(bx - ax, bz - az);
    if (segLen < 0.05) continue;
    const steps = Math.max(1, Math.ceil(segLen / stepMeters));
    const tx = (bx - ax) / segLen;
    const tz = (bz - az) / segLen;
    for (let s = 0; s < steps; s++) {
      if (i > 0 && s === 0) continue;
      const t = s / steps;
      out.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t, tx, tz });
    }
  }
  const last = points[points.length - 1];
  const prev = points[Math.max(0, points.length - 2)];
  const len = Math.max(0.05, Math.hypot(last[0] - prev[0], last[1] - prev[1]));
  out.push({
    x: last[0],
    z: last[1],
    tx: (last[0] - prev[0]) / len,
    tz: (last[1] - prev[1]) / len,
  });
  return out;
}
