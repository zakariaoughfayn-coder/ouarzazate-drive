import type { MapId, SurfaceType } from '../shared/types';
import {
  getLeonidaZoneName,
  LEONIDA_SPAWN,
  sampleLeonidaHeight,
  sampleLeonidaSurface,
} from './leonidaData';
import {
  getZoneName as getOuarzazateZoneName,
  sampleGroundHeight as sampleOuarzazateHeight,
  sampleSurfaceType as sampleOuarzazateSurface,
} from './terrain';

let activeMap: MapId = 'ouarzazate';

export const OUARZAZATE_SPAWN = {
  x: 54.9,
  z: -83.2,
  heading: 0.11,
};

export function setActiveMap(mapId: MapId): void {
  activeMap = mapId;
}

export function getActiveMap(): MapId {
  return activeMap;
}

export function getMapSpawn(mapId: MapId = activeMap): { x: number; z: number; heading: number } {
  return mapId === 'leonida' ? LEONIDA_SPAWN : OUARZAZATE_SPAWN;
}

export function sampleActiveGroundHeight(x: number, z: number): number {
  return activeMap === 'leonida'
    ? sampleLeonidaHeight(x, z)
    : sampleOuarzazateHeight(x, z);
}

export function sampleActiveSurfaceType(x: number, z: number): SurfaceType {
  return activeMap === 'leonida'
    ? sampleLeonidaSurface(x, z)
    : sampleOuarzazateSurface(x, z);
}

export function getActiveZoneName(x: number, z: number): string {
  return activeMap === 'leonida'
    ? getLeonidaZoneName(x, z)
    : getOuarzazateZoneName(x, z);
}
