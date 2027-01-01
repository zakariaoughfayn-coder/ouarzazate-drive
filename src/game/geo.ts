// Bidirectional 1:1 real-meter coordinate projection between the 3D world
// and real-world GPS coordinates anchored at Tabounte, Ouarzazate (30.8929, -6.9016).
// 1 Three.js meter = 1 exact real meter on Google Maps Satellite.

export const TABOUNTE_LYCEE_CENTER = {
  lat: 30.8929,
  lng: -6.9016,
};

// Keep exported alias for compatibility
export const OUARZAZATE_CENTER = TABOUNTE_LYCEE_CENTER;

// Exact 1:1 origin anchor matching Tabounte OSM building/road extraction
export const TABOUNTE_ANCHOR_WORLD = {
  x: 0,
  z: 0,
};

export const WORLD_TO_REAL_SCALE = 1.0;
const METERS_PER_DEG_LAT = 110865;
const METERS_PER_DEG_LNG = 111320 * Math.cos((TABOUNTE_LYCEE_CENTER.lat * Math.PI) / 180);

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface ActiveGpsRoute {
  targetLatLng: LatLngPoint;
  targetWorld: { x: number; z: number };
  label: string;
  distanceMeters: number;
  durationMillis: number;
  /** Decoded route path in 1:1 world coordinates strictly following roads */
  worldPath: [number, number][];
}

export function worldToLatLng(x: number, z: number): LatLngPoint {
  const realNorthMeters = -(z - TABOUNTE_ANCHOR_WORLD.z) * WORLD_TO_REAL_SCALE;
  const realEastMeters = (x - TABOUNTE_ANCHOR_WORLD.x) * WORLD_TO_REAL_SCALE;
  return {
    lat: TABOUNTE_LYCEE_CENTER.lat + realNorthMeters / METERS_PER_DEG_LAT,
    lng: TABOUNTE_LYCEE_CENTER.lng + realEastMeters / METERS_PER_DEG_LNG,
  };
}

export function latLngToWorld(lat: number, lng: number): { x: number; z: number } {
  const realNorthMeters = (lat - TABOUNTE_LYCEE_CENTER.lat) * METERS_PER_DEG_LAT;
  const realEastMeters = (lng - TABOUNTE_LYCEE_CENTER.lng) * METERS_PER_DEG_LNG;
  return {
    x: TABOUNTE_ANCHOR_WORLD.x + realEastMeters / WORLD_TO_REAL_SCALE,
    z: TABOUNTE_ANCHOR_WORLD.z - realNorthMeters / WORLD_TO_REAL_SCALE,
  };
}

export function haversineDistanceMeters(a: LatLngPoint, b: LatLngPoint): number {
  const toRad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toRad;
  const dLng = (b.lng - a.lng) * toRad;
  const sLat = Math.sin(dLat / 2);
  const sLng = Math.sin(dLng / 2);
  const h =
    sLat * sLat +
    Math.cos(a.lat * toRad) * Math.cos(b.lat * toRad) * sLng * sLng;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '0 m';
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(1)} km`;
  }
  return `${Math.round(meters / 10) * 10} m`;
}

export function formatEta(durationMillis: number): string {
  if (!Number.isFinite(durationMillis) || durationMillis <= 0) return '< 1 min';
  const mins = Math.max(1, Math.round(durationMillis / 60000));
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h} h ${m > 0 ? `${m} min` : ''}`.trim();
  }
  return `${mins} min`;
}

/**
 * Estimates remaining distance and ETA along an active worldPath from the player's
 * current 3D position so the HUD updates live as the player drives.
 */
export function computeRemainingRouteStats(
  route: ActiveGpsRoute,
  playerX: number,
  playerZ: number
): { remainingMeters: number; remainingMillis: number } {
  const pts = route.worldPath;
  if (pts.length >= 2) {
    let bestIdx = 0;
    let bestDistSq = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const dx = pts[i][0] - playerX;
      const dz = pts[i][1] - playerZ;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }
    let worldDist = Math.hypot(pts[bestIdx][0] - playerX, pts[bestIdx][1] - playerZ);
    for (let i = bestIdx; i < pts.length - 1; i++) {
      worldDist += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    }
    const remainingMeters = worldDist * WORLD_TO_REAL_SCALE;
    const ratio =
      route.distanceMeters > 1
        ? Math.min(1, remainingMeters / route.distanceMeters)
        : 0;
    return {
      remainingMeters,
      remainingMillis: Math.round(route.durationMillis * ratio),
    };
  }
  const directMeters =
    Math.hypot(route.targetWorld.x - playerX, route.targetWorld.z - playerZ) *
    WORLD_TO_REAL_SCALE;
  return {
    remainingMeters: directMeters,
    remainingMillis: Math.round((directMeters / 10.5) * 1000),
  };
}
