import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Building2,
  Camera,
  Compass,
  GraduationCap,
  Landmark,
  Layers,
  LocateFixed,
  MapPin,
  Minus,
  Navigation,
  Plane,
  Plus,
  Route as RouteIcon,
  Trash2,
  Trees,
  Waves,
  X,
} from 'lucide-react';
import { LANDMARKS } from '../game/constants';
import {
  type ActiveGpsRoute,
  type LatLngPoint,
  OUARZAZATE_CENTER,
  formatDistance,
  formatEta,
  latLngToWorld,
  worldToLatLng,
} from '../game/geo';
import {
  LEONIDA_BUILDINGS,
  LEONIDA_ISLANDS,
  LEONIDA_LANDMARKS,
  LEONIDA_ROADS,
  computeLeonidaRoute,
} from '../game/leonidaData';
import { computeOsmRoute } from '../game/roadRouter';
import type { LandmarkDef, MapId } from '../shared/types';

export type MapLayerMode = 'roadmap' | 'hybrid';

// Module-level constant prevents APIProvider from re-warning/re-initializing on render
const GMP_LIBRARIES = ['routes', 'marker'];

interface MapModalProps {
  open: boolean;
  mapId: MapId;
  onClose: () => void;
  playerX: number;
  playerZ: number;
  playerHeading: number;
  remotePositions: { id: string; name: string; x: number; z: number; heading: number; color: string }[];
  trafficPositions?: { x: number; z: number }[];
  activeRoute: ActiveGpsRoute | null;
  mapLayer: MapLayerMode;
  onChangeMapLayer: (layer: MapLayerMode) => void;
  onSetRoute: (route: ActiveGpsRoute | null) => void;
  onSelectLandmark: (landmark: LandmarkDef) => void;
  onTeleportToCoords: (x: number, z: number, label: string) => void;
}

const ZONE_LABELS: Record<LandmarkDef['zoneType'], string> = {
  city: 'Quartier',
  heritage: 'Patrimoine',
  cinema: 'Studios',
  nature: 'Oasis & Désert',
  highway: 'Route nationale',
  airport: 'Aéroport',
  dam: 'Barrage & Marina',
  school: 'Établissement',
  beach: 'Plage & Ocean Drive',
  bridge: 'Pont panoramique',
};

const ZONE_COLORS: Record<LandmarkDef['zoneType'], string> = {
  city: '#1a73e8',
  heritage: '#b45309',
  cinema: '#7c3aed',
  nature: '#15803d',
  highway: '#d97706',
  airport: '#0369a1',
  dam: '#0e7490',
  school: '#0f766e',
  beach: '#ff3b9a',
  bridge: '#00a8c6',
};

function renderZoneIcon(zoneType: LandmarkDef['zoneType'], className = 'w-3.5 h-3.5') {
  switch (zoneType) {
    case 'heritage':
      return <Landmark className={className} />;
    case 'cinema':
      return <Camera className={className} />;
    case 'nature':
      return <Trees className={className} />;
    case 'airport':
      return <Plane className={className} />;
    case 'dam':
    case 'beach':
      return <Waves className={className} />;
    case 'highway':
    case 'bridge':
      return <RouteIcon className={className} />;
    case 'school':
      return <GraduationCap className={className} />;
    default:
      return <Building2 className={className} />;
  }
}

function isQuotaError(err: unknown): boolean {
  const str = String(err ?? '');
  return (
    str.includes('RESOURCE_EXHAUSTED') ||
    str.includes('OVER_QUERY_LIMIT') ||
    str.includes('429') ||
    str.includes('OverQuota') ||
    str.includes('QuotaExceeded')
  );
}

type ComputeRoutesPromise = ReturnType<
  typeof google.maps.routes.Route.computeRoutes
>;

interface RouteLayerProps {
  origin: LatLngPoint;
  destination: LatLngPoint | null;
  destinationLabel: string;
  onRouteComputed: (route: ActiveGpsRoute | null) => void;
  onError: (msg: string | null) => void;
  onLoading: (loading: boolean) => void;
}

/**
 * Computes and renders real-time Google Maps blue route polylines via
 * routesLib.Route.computeRoutes() (modern Routes API wrapper — no legacy DirectionsService).
 */
const GpsRouteLayer: React.FC<RouteLayerProps> = ({
  origin,
  destination,
  destinationLabel,
  onRouteComputed,
  onError,
  onLoading,
}) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(null);
  // Latch if Routes API returns a non-quota fatal error so we stop spamming console errors on subsequent pins
  const routesUnavailableRef = useRef(false);

  const onRouteComputedRef = useRef(onRouteComputed);
  const onErrorRef = useRef(onError);
  const onLoadingRef = useRef(onLoading);
  const labelRef = useRef(destinationLabel);
  const originRef = useRef(origin);
  const destRef = useRef(destination);

  useEffect(() => {
    onRouteComputedRef.current = onRouteComputed;
    onErrorRef.current = onError;
    onLoadingRef.current = onLoading;
    labelRef.current = destinationLabel;
    originRef.current = origin;
    destRef.current = destination;
  });

  // Round origin slightly (~11m) so minor drift doesn't spam route recalculations
  const originKey = `${origin.lat.toFixed(4)},${origin.lng.toFixed(4)}`;
  const destKey = destination
    ? `${destination.lat.toFixed(5)},${destination.lng.toFixed(5)}`
    : '';

  useEffect(() => {
    if (!destKey) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      onErrorRef.current(null);
      onLoadingRef.current(false);
      return;
    }

    if (!routesLib || !map) {
      return;
    }

    const requestKey = `${originKey}->${destKey}:DRIVING`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      onLoadingRef.current(false);
      return;
    }

    const drawOsmDirect = () => {
      const curOrigin = originRef.current;
      const curDest = destRef.current;
      if (!curDest) return false;
      const oW = latLngToWorld(curOrigin.lat, curOrigin.lng);
      const dW = latLngToWorld(curDest.lat, curDest.lng);
      const osmRoute = computeOsmRoute(oW.x, oW.z, dW.x, dW.z);
      if (!osmRoute || osmRoute.worldPath.length < 2) return false;
      polylinesRef.current.forEach((p) => p.setMap(null));
      const llPath = osmRoute.worldPath.map(([wx, wz]) => worldToLatLng(wx, wz));
      const casing = new google.maps.Polyline({
        path: llPath,
        strokeColor: '#0b3d91',
        strokeOpacity: 0.72,
        strokeWeight: 9,
        zIndex: 10,
        map,
      });
      const core = new google.maps.Polyline({
        path: llPath,
        strokeColor: '#1a73e8',
        strokeOpacity: 0.98,
        strokeWeight: 5.5,
        zIndex: 11,
        map,
      });
      polylinesRef.current = [casing, core];
      onErrorRef.current(null);
      onLoadingRef.current(false);
      onRouteComputedRef.current({
        targetLatLng: { lat: curDest.lat, lng: curDest.lng },
        targetWorld: dW,
        label: labelRef.current || 'Repère GPS',
        distanceMeters: osmRoute.distanceMeters,
        durationMillis: osmRoute.durationMillis,
        worldPath: osmRoute.worldPath,
      });
      return true;
    };

    if (routesUnavailableRef.current) {
      lastFetchedKeyRef.current = requestKey;
      if (!drawOsmDirect()) {
        onLoadingRef.current(false);
        onErrorRef.current('Aucun itinéraire routier trouvé pour ce repère.');
      }
      return;
    }

    let cancelled = false;
    let activePromise: ComputeRoutesPromise;

    if (inFlightRef.current?.key === requestKey) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const curOrigin = originRef.current;
      const curDest = destRef.current;
      if (!curDest) return;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: { lat: curOrigin.lat, lng: curOrigin.lng },
        destination: { lat: curDest.lat, lng: curDest.lng },
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onErrorRef.current(null);
    onLoadingRef.current(true);

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onLoadingRef.current(false);

        const drawOsmFallback = () => {
          const curOrigin = originRef.current;
          const curDest = destRef.current!;
          const oW = latLngToWorld(curOrigin.lat, curOrigin.lng);
          const dW = latLngToWorld(curDest.lat, curDest.lng);
          const osmRoute = computeOsmRoute(oW.x, oW.z, dW.x, dW.z);
          if (!osmRoute || osmRoute.worldPath.length < 2) {
            onErrorRef.current('Aucun itinéraire routier trouvé pour ce repère.');
            return;
          }
          const llPath = osmRoute.worldPath.map(([wx, wz]) => worldToLatLng(wx, wz));
          const casing = new google.maps.Polyline({
            path: llPath,
            strokeColor: '#0b3d91',
            strokeOpacity: 0.72,
            strokeWeight: 9,
            zIndex: 10,
            map,
          });
          const core = new google.maps.Polyline({
            path: llPath,
            strokeColor: '#1a73e8',
            strokeOpacity: 0.98,
            strokeWeight: 5.5,
            zIndex: 11,
            map,
          });
          polylinesRef.current = [casing, core];
          onErrorRef.current(null);
          onRouteComputedRef.current({
            targetLatLng: { lat: curDest.lat, lng: curDest.lng },
            targetWorld: dW,
            label: labelRef.current || 'Repère GPS',
            distanceMeters: osmRoute.distanceMeters,
            durationMillis: osmRoute.durationMillis,
            worldPath: osmRoute.worldPath,
          });
        };

        const primaryRoute = routes?.[0];
        if (!primaryRoute) {
          drawOsmFallback();
          return;
        }

        // Draw crisp Google Maps blue route with dark navy border casing
        const casingPolylines = primaryRoute.createPolylines();
        casingPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#0b3d91',
            strokeOpacity: 0.72,
            strokeWeight: 9,
            zIndex: 10,
          });
          polyline.setMap(map);
        });

        const corePolylines = primaryRoute.createPolylines();
        corePolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#1a73e8',
            strokeOpacity: 0.98,
            strokeWeight: 5.5,
            zIndex: 11,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = [...casingPolylines, ...corePolylines];

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, {
            top: 76,
            right: 64,
            bottom: 110,
            left: 64,
          });
        }

        // Convert path points to exact 1:1 world space for the live HUD minimap
        const worldPath: [number, number][] = [];
        const rawPath = (primaryRoute as unknown as { path?: google.maps.LatLng[] }).path ?? [];
        for (let i = 0; i < rawPath.length; i++) {
          const p = rawPath[i];
          const lat = typeof p.lat === 'function' ? p.lat() : (p as unknown as LatLngPoint).lat;
          const lng = typeof p.lng === 'function' ? p.lng() : (p as unknown as LatLngPoint).lng;
          if (Number.isFinite(lat) && Number.isFinite(lng)) {
            const w = latLngToWorld(lat, lng);
            worldPath.push([w.x, w.z]);
          }
        }

        const curDest = destRef.current!;
        onRouteComputedRef.current({
          targetLatLng: { lat: curDest.lat, lng: curDest.lng },
          targetWorld: latLngToWorld(curDest.lat, curDest.lng),
          label: labelRef.current || 'Repère GPS',
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
          worldPath,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onLoadingRef.current(false);
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        } else {
          routesUnavailableRef.current = true;
        }
        // Gracefully route along real OSM Tabounte streets (never cut across houses!)
        const curOrigin = originRef.current;
        const curDest = destRef.current;
        if (curDest) {
          const oW = latLngToWorld(curOrigin.lat, curOrigin.lng);
          const dW = latLngToWorld(curDest.lat, curDest.lng);
          const osmRoute = computeOsmRoute(oW.x, oW.z, dW.x, dW.z);
          if (osmRoute && osmRoute.worldPath.length >= 2) {
            const llPath = osmRoute.worldPath.map(([wx, wz]) => worldToLatLng(wx, wz));
            const casing = new google.maps.Polyline({
              path: llPath,
              strokeColor: '#0b3d91',
              strokeOpacity: 0.72,
              strokeWeight: 9,
              zIndex: 10,
              map,
            });
            const core = new google.maps.Polyline({
              path: llPath,
              strokeColor: '#1a73e8',
              strokeOpacity: 0.98,
              strokeWeight: 5.5,
              zIndex: 11,
              map,
            });
            polylinesRef.current = [casing, core];
            onErrorRef.current(null);
            onRouteComputedRef.current({
              targetLatLng: { lat: curDest.lat, lng: curDest.lng },
              targetWorld: dW,
              label: labelRef.current || 'Repère GPS',
              distanceMeters: osmRoute.distanceMeters,
              durationMillis: osmRoute.durationMillis,
              worldPath: osmRoute.worldPath,
            });
            return;
          }
        }
        onErrorRef.current('Impossible de calculer l’itinéraire routier vers ce point.');
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originKey, destKey]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
};

interface MapControlsProps {
  playerLatLng: LatLngPoint;
  focusTarget: LatLngPoint | null;
  onFocusHandled: () => void;
  mapLayer: MapLayerMode;
  onChangeMapLayer: (layer: MapLayerMode) => void;
}

const MapFloatingControls: React.FC<MapControlsProps> = ({
  playerLatLng,
  focusTarget,
  onFocusHandled,
  mapLayer,
  onChangeMapLayer,
}) => {
  const map = useMap();

  useEffect(() => {
    if (!map || !focusTarget) return;
    map.panTo(focusTarget);
    map.setZoom(Math.max(map.getZoom() ?? 14, 15));
    onFocusHandled();
  }, [map, focusTarget, onFocusHandled]);

  const handleRecenter = () => {
    if (!map) return;
    map.panTo(playerLatLng);
    map.setZoom(15);
  };

  const handleZoom = (delta: number) => {
    if (!map) return;
    const z = map.getZoom() ?? 14;
    map.setZoom(Math.max(6, Math.min(20, z + delta)));
  };

  return (
    <div className="absolute right-3.5 bottom-5 z-20 flex flex-col gap-2">
      <button
        onClick={() => onChangeMapLayer(mapLayer === 'roadmap' ? 'hybrid' : 'roadmap')}
        className="w-10 h-10 bg-white hover:bg-[#f1f3f4] text-[#1f2937] shadow-lg border border-black/15 flex items-center justify-center transition-colors"
        title={mapLayer === 'roadmap' ? 'Passer en vue Satellite' : 'Passer en vue Plan'}
      >
        <Layers className="w-4.5 h-4.5" />
      </button>
      <button
        onClick={handleRecenter}
        className="w-10 h-10 bg-white hover:bg-[#f1f3f4] text-[#1a73e8] shadow-lg border border-black/15 flex items-center justify-center transition-colors"
        title="Centrer sur votre véhicule"
      >
        <LocateFixed className="w-4.5 h-4.5" />
      </button>
      <div className="flex flex-col bg-white shadow-lg border border-black/15 overflow-hidden">
        <button
          onClick={() => handleZoom(1)}
          className="w-10 h-9 hover:bg-[#f1f3f4] text-[#1f2937] flex items-center justify-center border-b border-black/10"
          title="Zoom avant"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          onClick={() => handleZoom(-1)}
          className="w-10 h-9 hover:bg-[#f1f3f4] text-[#1f2937] flex items-center justify-center"
          title="Zoom arrière"
        >
          <Minus className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export const MapModal: React.FC<MapModalProps> = ({
  open,
  mapId,
  onClose,
  playerX,
  playerZ,
  playerHeading,
  remotePositions,
  trafficPositions = [],
  activeRoute,
  mapLayer,
  onChangeMapLayer,
  onSetRoute,
  onSelectLandmark,
  onTeleportToCoords,
}) => {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const leoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [leoZoom, setLeoZoom] = useState(1.0);
  const [pinDest, setPinDest] = useState<LatLngPoint | null>(
    activeRoute?.targetLatLng ?? null
  );
  const [pinWorld, setPinWorld] = useState<{ x: number; z: number } | null>(
    activeRoute?.targetWorld ?? null
  );
  const [pinLabel, setPinLabel] = useState<string>(activeRoute?.label ?? '');
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [focusTarget, setFocusTarget] = useState<LatLngPoint | null>(null);

  const playerLatLng = useMemo(
    () => worldToLatLng(playerX, playerZ),
    [playerX, playerZ]
  );

  // Clear local pin state when switching maps
  useEffect(() => {
    setPinDest(null);
    setPinWorld(null);
    setPinLabel('');
    setRouteError(null);
  }, [mapId]);

  const handleMapClick = useCallback(
    (ev: { detail?: { latLng?: { lat: number; lng: number } | null } }) => {
      const ll = ev.detail?.latLng;
      if (!ll) return;
      setPinDest({ lat: ll.lat, lng: ll.lng });
      setPinWorld(latLngToWorld(ll.lat, ll.lng));
      setPinLabel(`Repère (${ll.lat.toFixed(4)}, ${ll.lng.toFixed(4)})`);
    },
    []
  );

  const handleChooseLandmarkRoute = (lm: LandmarkDef) => {
    if (mapId === 'leonida') {
      const route = computeLeonidaRoute(playerX, playerZ, lm.x, lm.z);
      setPinWorld({ x: lm.x, z: lm.z });
      setPinLabel(lm.name);
      if (route) {
        onSetRoute({
          targetLatLng: worldToLatLng(lm.x, lm.z),
          targetWorld: { x: lm.x, z: lm.z },
          label: lm.name,
          distanceMeters: route.distanceMeters,
          durationMillis: route.durationMillis,
          worldPath: route.worldPath,
        });
      }
      return;
    }
    const ll = worldToLatLng(lm.x, lm.z);
    setPinDest(ll);
    setPinWorld({ x: lm.x, z: lm.z });
    setPinLabel(lm.name);
    setFocusTarget(ll);
  };

  const handleClearRoute = () => {
    setPinDest(null);
    setPinWorld(null);
    setPinLabel('');
    setRouteError(null);
    onSetRoute(null);
  };

  const handleFocusHandled = useCallback(() => {
    setFocusTarget(null);
  }, []);

  // Draw interactive Leonida / Vice City GTA-style coastal map on Canvas2D
  useEffect(() => {
    if (!open || mapId !== 'leonida') return;
    const canvas = leoCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.max(320, Math.round(rect.width));
    const ch = Math.max(320, Math.round(rect.height));
    if (canvas.width !== cw * dpr || canvas.height !== ch * dpr) {
      canvas.width = cw * dpr;
      canvas.height = ch * dpr;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Rich Atlantic ocean gradient
    const bg = ctx.createLinearGradient(0, 0, cw, ch);
    bg.addColorStop(0, '#072a42');
    bg.addColorStop(0.55, '#0b3d57');
    bg.addColorStop(1, '#094b5e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cw, ch);

    const baseScale = Math.min(cw / 900, ch / 1180) * leoZoom;
    const cx = cw * 0.5;
    const cy = ch * 0.5;
    const worldCenterX = -85;
    const worldCenterZ = 40;
    const toScreen = (wx: number, wz: number): [number, number] => [
      cx + (wx - worldCenterX) * baseScale,
      cy + (wz - worldCenterZ) * baseScale,
    ];

    // Islands
    for (const isl of LEONIDA_ISLANDS) {
      const [x0, y0] = toScreen(isl.minX, isl.minZ);
      const [x1, y1] = toScreen(isl.maxX, isl.maxZ);
      ctx.fillStyle = isl.kind === 'beach' ? '#243248' : isl.kind === 'key' ? '#21423e' : '#1b2234';
      ctx.strokeStyle = '#00e5ff';
      ctx.lineWidth = 2;
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
      if (isl.beachEast && isl.beachWidth) {
        ctx.fillStyle = '#e5c694';
        ctx.fillRect(x1 - isl.beachWidth * baseScale, y0, isl.beachWidth * baseScale, y1 - y0);
      }
      ctx.fillStyle = 'rgba(255,255,255,0.42)';
      ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(isl.name.toUpperCase(), (x0 + x1) * 0.5, y0 + 18);
    }

    // Buildings
    for (const b of LEONIDA_BUILDINGS) {
      const [bx, by] = toScreen(b.cx - b.w * 0.5, b.cz - b.d * 0.5);
      ctx.fillStyle = b.style === 'tower' ? 'rgba(0, 229, 255, 0.25)' : 'rgba(255, 110, 199, 0.35)';
      ctx.fillRect(bx, by, b.w * baseScale, b.d * baseScale);
    }

    // Roads & arched bridges
    for (const r of LEONIDA_ROADS) {
      ctx.beginPath();
      r.points.forEach(([rx, rz], idx) => {
        const [sx, sy] = toScreen(rx, rz);
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.strokeStyle = r.isBridge ? '#38bdf8' : r.isOceanDrive ? '#ff6ec7' : '#94a3b8';
      ctx.lineWidth = Math.max(2, (r.lanes >= 6 ? 8 : r.isBridge ? 7 : 5) * Math.sqrt(leoZoom));
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    }

    // Pink/Blue GTA route line
    if (activeRoute && activeRoute.worldPath.length >= 2) {
      ctx.beginPath();
      ctx.strokeStyle = '#00e5ff';
      ctx.lineWidth = 8;
      activeRoute.worldPath.forEach(([rx, rz], idx) => {
        const [sx, sy] = toScreen(rx, rz);
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.stroke();
      ctx.beginPath();
      ctx.strokeStyle = '#ff3b9a';
      ctx.lineWidth = 4;
      activeRoute.worldPath.forEach(([rx, rz], idx) => {
        const [sx, sy] = toScreen(rx, rz);
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.stroke();
    }

    // Traffic blips
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    for (const t of trafficPositions) {
      const [tx, ty] = toScreen(t.x, t.z);
      ctx.fillRect(tx - 2, ty - 2, 4, 4);
    }

    // Landmarks
    for (const lm of LEONIDA_LANDMARKS) {
      const [lx, ly] = toScreen(lm.x, lm.z);
      ctx.fillStyle = ZONE_COLORS[lm.zoneType];
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(lx, ly, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 10.5px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(lm.name.split(' — ')[0], lx + 10, ly + 3.5);
    }

    // Pin marker
    if (pinWorld) {
      const [px, py] = toScreen(pinWorld.x, pinWorld.z);
      ctx.fillStyle = '#ff3b9a';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(px, py, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Player arrow
    const [plx, ply] = toScreen(playerX, playerZ);
    ctx.save();
    ctx.translate(plx, ply);
    ctx.rotate(-playerHeading);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ff3b9a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(8.5, 9);
    ctx.lineTo(0, 4.5);
    ctx.lineTo(-8.5, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [open, mapId, leoZoom, playerX, playerZ, playerHeading, trafficPositions, activeRoute, pinWorld]);

  const handleLeonidaCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = leoCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const baseScale = Math.min(rect.width / 900, rect.height / 1180) * leoZoom;
    const wx = -85 + (e.clientX - rect.left - rect.width * 0.5) / baseScale;
    const wz = 40 + (e.clientY - rect.top - rect.height * 0.5) / baseScale;
    const route = computeLeonidaRoute(playerX, playerZ, wx, wz);
    setPinWorld({ x: wx, z: wz });
    setPinLabel(`Repère Leonida (${Math.round(wx)}, ${Math.round(wz)})`);
    if (route) {
      onSetRoute({
        targetLatLng: worldToLatLng(wx, wz),
        targetWorld: { x: wx, z: wz },
        label: `Repère Leonida`,
        distanceMeters: route.distanceMeters,
        durationMillis: route.durationMillis,
        worldPath: route.worldPath,
      });
    }
  };

  if (!open) return null;

  const headingDeg = (-playerHeading * 180) / Math.PI;
  const isLeonida = mapId === 'leonida';
  const sidebarLandmarks = isLeonida ? LEONIDA_LANDMARKS : LANDMARKS;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#0b0d12]">
      {/* Top GPS Bar */}
      <div className={`flex items-center justify-between gap-4 px-4 py-3 border-b shrink-0 ${isLeonida ? 'bg-[#140d28] border-[#ff3b9a]/35' : 'bg-[#111319] border-white/12'}`}>
        <div className="flex items-center gap-3 min-w-0">
          <div className={`w-8 h-8 flex items-center justify-center shrink-0 ${isLeonida ? 'bg-[#ff3b9a]' : 'bg-[#1a73e8]'}`}>
            <Compass className="w-4.5 h-4.5 text-white" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-[#f3efe8] truncate">
              {isLeonida
                ? 'Leonida - Vice City (Style GTA 6) — Radar Côtiers & Ponts'
                : 'Tabounte · Ouarzazate GPS — Vue Satellite (30.8929, -6.9016)'}
            </h2>
            <p className="text-[11px] text-[#a8a49c] truncate">
              {isLeonida
                ? 'Ocean Drive · Art Déco · Ponts Leonida Keys · Cliquez pour tracer un itinéraire rose/bleu'
                : 'Autour du Lycée Qualifiant Abou Bakr Esseddik · Cliquez pour tracer un itinéraire'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isLeonida && (
            <div className="hidden sm:flex border border-white/14 overflow-hidden">
              <button
                onClick={() => onChangeMapLayer('roadmap')}
                className={`px-3 py-1.5 text-xs font-semibold transition-colors ${
                  mapLayer === 'roadmap'
                    ? 'bg-[#1a73e8] text-white'
                    : 'bg-[#191d26] text-[#c7c2b9] hover:text-white'
                }`}
              >
                Plan
              </button>
              <button
                onClick={() => onChangeMapLayer('hybrid')}
                className={`px-3 py-1.5 text-xs font-semibold transition-colors ${
                  mapLayer === 'hybrid'
                    ? 'bg-[#1a73e8] text-white'
                    : 'bg-[#191d26] text-[#c7c2b9] hover:text-white'
                }`}
              >
                Satellite
              </button>
            </div>
          )}
          <button
            onClick={onClose}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white/8 hover:bg-white/14 border border-white/14 text-[#f3efe8]"
            title="Fermer la carte (M / Échap)"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">Fermer (M)</span>
          </button>
        </div>
      </div>

      {/* Main Content: Full Interactive Map + Landmarks Sidebar */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Map Viewport */}
        <div className="relative flex-1 min-h-[380px] bg-[#1b1e24]">
          {isLeonida ? (
            <>
              <canvas
                ref={leoCanvasRef}
                onClick={handleLeonidaCanvasClick}
                className="w-full h-full block cursor-crosshair"
              />
              <div className="absolute right-3.5 bottom-5 z-20 flex flex-col bg-[#140d28]/90 border border-[#00e5ff]/40 overflow-hidden shadow-lg">
                <button
                  onClick={() => setLeoZoom((z) => Math.min(2.6, z + 0.25))}
                  className="w-10 h-9 hover:bg-white/10 text-white flex items-center justify-center border-b border-white/10"
                  title="Zoom avant"
                >
                  <Plus className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setLeoZoom((z) => Math.max(0.75, z - 0.25))}
                  className="w-10 h-9 hover:bg-white/10 text-white flex items-center justify-center"
                  title="Zoom arrière"
                >
                  <Minus className="w-4 h-4" />
                </button>
              </div>
            </>
          ) : apiKey ? (
            <APIProvider
              apiKey={apiKey}
              language="fr"
              region="MA"
              libraries={GMP_LIBRARIES}
            >
              <GoogleMap
                mapId="DEMO_MAP_ID"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                defaultCenter={OUARZAZATE_CENTER}
                defaultZoom={17}
                mapTypeId={mapLayer}
                gestureHandling="greedy"
                disableDefaultUI
                onClick={handleMapClick}
                style={{ width: '100%', height: '100%' }}
              >
                {/* Live Route Calculation & Blue Polyline */}
                <GpsRouteLayer
                  origin={playerLatLng}
                  destination={pinDest}
                  destinationLabel={pinLabel}
                  onRouteComputed={onSetRoute}
                  onError={setRouteError}
                  onLoading={setRouteLoading}
                />

                {/* Player live GPS Navigation Arrow */}
                <AdvancedMarker
                  position={playerLatLng}
                  zIndex={100}
                  title="Votre véhicule"
                >
                  <div
                    className="w-8 h-8 flex items-center justify-center"
                    style={{ transform: `rotate(${headingDeg}deg)` }}
                  >
                    <svg width="28" height="28" viewBox="0 0 28 28">
                      <circle cx="14" cy="14" r="11" fill="#1a73e8" fillOpacity="0.22" />
                      <path
                        d="M14 4 L22 22 L14 18 L6 22 Z"
                        fill="#1a73e8"
                        stroke="#ffffff"
                        strokeWidth="2.2"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>
                </AdvancedMarker>

                {/* Convoy teammate pins */}
                {remotePositions.map((rp) => {
                  const rPos = worldToLatLng(rp.x, rp.z);
                  return (
                    <AdvancedMarker
                      key={rp.id}
                      position={rPos}
                      zIndex={80}
                      title={rp.name}
                    >
                      <div className="flex flex-col items-center">
                        <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#0b0d12]/90 text-white border border-white/20 mb-0.5 whitespace-nowrap">
                          {rp.name}
                        </span>
                        <div className="w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-white shadow" />
                      </div>
                    </AdvancedMarker>
                  );
                })}

                {/* Ouarzazate In-Game Landmarks */}
                {LANDMARKS.map((lm) => {
                  const ll = worldToLatLng(lm.x, lm.z);
                  const bg = ZONE_COLORS[lm.zoneType];
                  return (
                    <AdvancedMarker
                      key={lm.id}
                      position={ll}
                      zIndex={40}
                      title={`${lm.name} — ${lm.subtitle}`}
                      onClick={() => handleChooseLandmarkRoute(lm)}
                    >
                      <div className="flex flex-col items-center cursor-pointer group">
                        <div
                          className="w-6.5 h-6.5 flex items-center justify-center rounded-full border-2 border-white shadow-md text-white transition-transform group-hover:scale-110"
                          style={{ backgroundColor: bg }}
                        >
                          {renderZoneIcon(lm.zoneType, 'w-3 h-3')}
                        </div>
                        <span className="mt-0.5 px-1.5 py-0.5 text-[10px] font-semibold bg-white/94 text-[#1f2937] shadow-sm border border-black/10 whitespace-nowrap">
                          {lm.name.split(' — ')[0].replace('Avenue ', 'Av. ').replace('Kasbah de ', '')}
                        </span>
                      </div>
                    </AdvancedMarker>
                  );
                })}

                {/* Active Dropped Destination Pin */}
                {pinDest && (
                  <AdvancedMarker
                    position={pinDest}
                    zIndex={120}
                    title={pinLabel || 'Destination'}
                  >
                    <Pin
                      background="#ea4335"
                      borderColor="#b31412"
                      glyphColor="#ffffff"
                      scale={1.15}
                    />
                  </AdvancedMarker>
                )}

                <MapFloatingControls
                  playerLatLng={playerLatLng}
                  focusTarget={focusTarget}
                  onFocusHandled={handleFocusHandled}
                  mapLayer={mapLayer}
                  onChangeMapLayer={onChangeMapLayer}
                />
              </GoogleMap>
            </APIProvider>
          ) : (
            <div className="w-full h-full flex items-center justify-center p-8 text-center">
              <div className="max-w-sm bg-[#14171f] border border-white/14 p-5">
                <div className="text-sm font-bold text-[#f3efe8]">Clé Google Maps non configurée</div>
                <p className="text-xs text-[#a8a49c] mt-2">
                  Activez Google Maps dans les paramètres de l’application pour charger les tuiles plan/satellite et les itinéraires.
                </p>
              </div>
            </div>
          )}

          {/* Active Route Summary Card overlaid bottom-left */}
          {((pinDest || pinWorld) || routeError) && (
            <div className="absolute left-3.5 bottom-4 z-20 max-w-sm w-[calc(100%-5.5rem)] bg-[#10131a]/96 border border-white/16 shadow-2xl px-4 py-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className={`flex items-center gap-1.5 text-[11px] font-bold ${isLeonida ? 'text-[#ff6ec7]' : 'text-[#60a5fa]'}`}>
                    <Navigation className="w-3.5 h-3.5" />
                    <span>
                      {routeLoading
                        ? 'Calcul de l’itinéraire...'
                        : routeError
                        ? 'Itinéraire indisponible'
                        : 'Itinéraire GPS actif'}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-[#f3efe8] truncate mt-0.5">
                    {pinLabel}
                  </div>
                </div>
                <button
                  onClick={handleClearRoute}
                  className="p-1 text-[#9c9992] hover:text-white"
                  title="Effacer l’itinéraire"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {routeError ? (
                <p className="text-xs text-amber-300 mt-1.5">{routeError}</p>
              ) : (
                activeRoute && (
                  <div className="flex items-center justify-between gap-3 mt-2.5 pt-2 border-t border-white/10">
                    <div className="flex items-center gap-3 text-xs tabular-nums">
                      <span className="font-bold text-[#f3efe8]">
                        {formatDistance(activeRoute.distanceMeters)}
                      </span>
                      <span className={`font-semibold ${isLeonida ? 'text-[#00e5ff]' : 'text-[#60a5fa]'}`}>
                        {formatEta(activeRoute.durationMillis)}
                      </span>
                    </div>
                    <button
                      onClick={() => {
                        const target = pinWorld ?? (pinDest ? latLngToWorld(pinDest.lat, pinDest.lng) : activeRoute.targetWorld);
                        onTeleportToCoords(target.x, target.z, pinLabel || 'Destination GPS');
                        onClose();
                      }}
                      className={`px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors ${isLeonida ? 'bg-[#ff3b9a] hover:bg-[#e12d86]' : 'bg-[#1a73e8] hover:bg-[#1557b0]'}`}
                    >
                      Téléporter ici
                    </button>
                  </div>
                )
              )}
            </div>
          )}
        </div>

        {/* Right Sidebar: Landmarks & Quick GPS Routes */}
        <div className={`w-full lg:w-[320px] flex flex-col border-t lg:border-t-0 lg:border-l max-h-[34vh] lg:max-h-none shrink-0 ${isLeonida ? 'border-[#ff3b9a]/25 bg-[#120d22]' : 'border-white/12 bg-[#101218]'}`}>
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
            <span className="text-xs font-bold text-[#d8d3c9]">
              {isLeonida ? 'Lieux de Leonida / Vice City' : 'Lieux de Ouarzazate'}
            </span>
            <span className="text-[11px] text-[#8f8c85] tabular-nums">{sidebarLandmarks.length} repères</span>
          </div>
          <div className="flex-1 overflow-y-auto oz-scroll divide-y divide-white/8">
            {sidebarLandmarks.map((lm) => (
              <div
                key={lm.id}
                className="px-4 py-3 hover:bg-white/5 transition-colors flex flex-col gap-2"
              >
                <div className="flex items-start gap-2.5">
                  <div
                    className="w-6.5 h-6.5 rounded-full flex items-center justify-center text-white shrink-0 mt-0.5"
                    style={{ backgroundColor: ZONE_COLORS[lm.zoneType] }}
                  >
                    {renderZoneIcon(lm.zoneType, 'w-3.5 h-3.5')}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold text-[#f3efe8] truncate">
                      {lm.name}
                    </div>
                    <div className="text-[11px] text-[#9c9992] truncate">
                      {ZONE_LABELS[lm.zoneType]} · {lm.subtitle}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 pl-9">
                  <button
                    onClick={() => handleChooseLandmarkRoute(lm)}
                    className="flex-1 py-1 text-[11px] font-semibold bg-[#1a73e8]/18 hover:bg-[#1a73e8]/32 border border-[#1a73e8]/45 text-[#93c5fd] flex items-center justify-center gap-1"
                  >
                    <Navigation className="w-3 h-3" />
                    Itinéraire
                  </button>
                  <button
                    onClick={() => {
                      onSelectLandmark(lm);
                      onClose();
                    }}
                    className="flex-1 py-1 text-[11px] font-semibold bg-white/8 hover:bg-white/14 border border-white/12 text-[#f3efe8] flex items-center justify-center gap-1"
                  >
                    <MapPin className="w-3 h-3 text-[#e59a38]" />
                    Aller
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
