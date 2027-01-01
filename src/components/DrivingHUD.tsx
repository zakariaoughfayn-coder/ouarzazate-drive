import React, { useEffect, useRef } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  CloudRain,
  EyeOff,
  Home,
  Lightbulb,
  Map,
  Sun,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { LANDMARKS, SURFACE_LABELS, TIME_PRESETS } from '../game/constants';
import {
  type ActiveGpsRoute,
  computeRemainingRouteStats,
  formatDistance,
  formatEta,
} from '../game/geo';
import {
  LEONIDA_BUILDINGS,
  LEONIDA_ISLANDS,
  LEONIDA_LANDMARKS,
  LEONIDA_ROADS,
} from '../game/leonidaData';
import { OSM_BARRIERS, OSM_BUILDINGS, OSM_SCHOOL_POLY } from '../game/tabounteOsmData';
import { ROAD_PATHS } from '../game/terrain';
import type {
  BlinkerState,
  CameraMode,
  ConvoyInvite,
  HeadlightMode,
  HudTelemetry,
  MapId,
  TransmissionMode,
} from '../shared/types';
import type { MapLayerMode } from './MapModal';

interface DrivingHUDProps {
  mapId: MapId;
  telemetry: HudTelemetry;
  cameraMode: CameraMode;
  muted: boolean;
  hudHidden: boolean;
  pendingInvites: ConvoyInvite[];
  convoyCount: number;
  remotePositions: { id: string; name: string; x: number; z: number; heading: number; color: string }[];
  trafficPositions?: { x: number; z: number }[];
  activeRoute: ActiveGpsRoute | null;
  mapLayer: MapLayerMode;
  onToggleHudHidden: () => void;
  onCycleCamera: () => void;
  onCycleHeadlights: () => void;
  onSetBlinker: (state: BlinkerState) => void;
  onToggleWipers: () => void;
  onToggleTransmission: (next: TransmissionMode) => void;
  onHornDown: () => void;
  onHornUp: () => void;
  onSetTimeOfDay: (hour: number) => void;
  onToggleMute: () => void;
  onOpenConvoy: () => void;
  onOpenMap: () => void;
  onReturnLobby: () => void;
  onRespondInvite: (id: string, accept: boolean) => void;
  onTouchChange: (partial: {
    throttle?: number;
    brake?: number;
    left?: number;
    right?: number;
    handbrake?: boolean;
  }) => void;
}

function formatClock(hourFloat: number): string {
  const h = Math.floor(((hourFloat % 24) + 24) % 24);
  const m = Math.floor((hourFloat % 1) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: 'Externe',
  cockpit: 'Cockpit',
  hood: 'Capot',
  orbit: 'Libre',
};

export const DrivingHUD: React.FC<DrivingHUDProps> = ({
  mapId,
  telemetry,
  cameraMode,
  muted,
  hudHidden,
  pendingInvites,
  convoyCount,
  remotePositions,
  trafficPositions = [],
  activeRoute,
  mapLayer,
  onToggleHudHidden,
  onCycleCamera,
  onCycleHeadlights,
  onSetBlinker,
  onToggleWipers,
  onToggleTransmission,
  onHornDown,
  onHornUp,
  onSetTimeOfDay,
  onToggleMute,
  onOpenConvoy,
  onOpenMap,
  onReturnLobby,
  onRespondInvite,
  onTouchChange,
}) => {
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const [controlsCollapsed, setControlsCollapsed] = React.useState(false);

  const routeStats = activeRoute
    ? computeRemainingRouteStats(activeRoute, telemetry.x, telemetry.z)
    : null;

  // Draw live Google Maps-style minimap on Canvas2D
  useEffect(() => {
    const canvas = minimapRef.current;
    if (!canvas || hudHidden) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const isSat = mapLayer === 'hybrid';
    const isNight = telemetry.timeOfDay < 6.0 || telemetry.timeOfDay > 19.6;
    ctx.clearRect(0, 0, w, h);

    if (mapId === 'leonida') {
      // GTA 6 / Vice City coastal radar minimap (ocean, sandy islands, bridges, neon pink/blue route!)
      ctx.fillStyle = '#092d44';
      ctx.fillRect(0, 0, w, h);

      const scale = 0.24;
      const cx = w / 2;
      const cy = h / 2;
      const toRadar = (wx: number, wz: number): [number, number] => [
        cx + (wx - telemetry.x) * scale,
        cy + (wz - telemetry.z) * scale,
      ];

      // Islands
      for (const isl of LEONIDA_ISLANDS) {
        const [x0, y0] = toRadar(isl.minX, isl.minZ);
        const [x1, y1] = toRadar(isl.maxX, isl.maxZ);
        const rw = x1 - x0;
        const rh = y1 - y0;
        ctx.fillStyle = isl.kind === 'beach' ? '#233042' : '#1b2434';
        ctx.strokeStyle = '#00d9ff';
        ctx.lineWidth = 1.2;
        ctx.fillRect(x0, y0, rw, rh);
        ctx.strokeRect(x0, y0, rw, rh);
        if (isl.beachEast && isl.beachWidth) {
          const bx0 = x1 - isl.beachWidth * scale;
          ctx.fillStyle = '#d9b98c';
          ctx.fillRect(bx0, y0, isl.beachWidth * scale, rh);
        }
      }

      // Buildings footprints
      ctx.fillStyle = 'rgba(255, 110, 199, 0.28)';
      for (const b of LEONIDA_BUILDINGS) {
        const [bx, by] = toRadar(b.cx - b.w * 0.5, b.cz - b.d * 0.5);
        ctx.fillRect(bx, by, b.w * scale, b.d * scale);
      }

      // Roads & causeway bridges
      for (const r of LEONIDA_ROADS) {
        ctx.beginPath();
        r.points.forEach(([rx, rz], i) => {
          const [px, py] = toRadar(rx, rz);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.strokeStyle = r.isBridge ? '#38bdf8' : r.isOceanDrive ? '#ff6ec7' : '#8b9ab2';
        ctx.lineWidth = r.lanes >= 6 ? 4.4 : r.isBridge ? 3.8 : 2.8;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
      }

      // GTA-style pink/blue GPS route polyline
      if (activeRoute) {
        const rPts =
          activeRoute.worldPath.length >= 2
            ? activeRoute.worldPath
            : [
                [telemetry.x, telemetry.z] as [number, number],
                [activeRoute.targetWorld.x, activeRoute.targetWorld.z] as [number, number],
              ];
        ctx.beginPath();
        ctx.strokeStyle = '#00e5ff';
        ctx.lineWidth = 6.2;
        rPts.forEach(([rx, rz], i) => {
          const [px, py] = toRadar(rx, rz);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();

        ctx.beginPath();
        ctx.strokeStyle = '#ff3b9a';
        ctx.lineWidth = 3.2;
        rPts.forEach(([rx, rz], i) => {
          const [px, py] = toRadar(rx, rz);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();

        const [tx, ty] = toRadar(activeRoute.targetWorld.x, activeRoute.targetWorld.z);
        ctx.fillStyle = '#ff3b9a';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(tx, ty, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Nearby Leonida traffic dots
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      for (const t of trafficPositions) {
        const [tx, ty] = toRadar(t.x, t.z);
        if (tx >= 0 && tx <= w && ty >= 0 && ty <= h) {
          ctx.fillRect(tx - 1.5, ty - 1.5, 3, 3);
        }
      }

      // Landmarks
      for (const lm of LEONIDA_LANDMARKS) {
        const [lx, ly] = toRadar(lm.x, lm.z);
        if (lx >= -6 && lx <= w + 6 && ly >= -6 && ly <= h + 6) {
          ctx.fillStyle = lm.zoneType === 'bridge' ? '#00e5ff' : lm.zoneType === 'beach' ? '#ff3b9a' : '#ffd166';
          ctx.beginPath();
          ctx.arc(lx, ly, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Convoy members
      for (const rp of remotePositions) {
        const [rx, ry] = toRadar(rp.x, rp.z);
        ctx.fillStyle = '#10b981';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(rx, ry, 4.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Player GTA pink/white directional arrow
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-telemetry.heading);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#ff3b9a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -7.2);
      ctx.lineTo(5.6, 6);
      ctx.lineTo(0, 3);
      ctx.lineTo(-5.6, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // North badge
      ctx.fillStyle = '#ff3b9a';
      ctx.fillRect(w / 2 - 7, 3, 14, 11);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 8px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('N', w / 2, 8.8);
      return;
    }

    // Base land color (warm Google Maps desert beige / night dark slate / satellite ochre)
    ctx.fillStyle = isSat ? '#6f553c' : isNight ? '#1b212b' : '#efe7d8';
    ctx.fillRect(0, 0, w, h);

    const scale = 0.45; // crisp 1:1 meters scale showing every Tabounte building & street
    const cx = w / 2;
    const cy = h / 2;

    const worldToMini = (wx: number, wz: number): [number, number] => [
      cx + (wx - telemetry.x) * scale,
      cy + (wz - telemetry.z) * scale,
    ];

    // Real Lycée Abi baker Essadik compound polygon (OSM)
    if (OSM_SCHOOL_POLY.length >= 3) {
      ctx.beginPath();
      OSM_SCHOOL_POLY.forEach(([sx, sz], i) => {
        const [mx, my] = worldToMini(sx, sz);
        if (i === 0) ctx.moveTo(mx, my);
        else ctx.lineTo(mx, my);
      });
      ctx.closePath();
      ctx.fillStyle = isSat ? 'rgba(15, 118, 110, 0.5)' : isNight ? 'rgba(15, 118, 110, 0.4)' : 'rgba(15, 118, 110, 0.2)';
      ctx.fill();
      ctx.strokeStyle = '#0f766e';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Real 503 OpenStreetMap building footprints (rotated exact OBBs)
    ctx.fillStyle = isSat ? 'rgba(220, 198, 166, 0.68)' : isNight ? 'rgba(92, 102, 118, 0.5)' : 'rgba(196, 176, 148, 0.78)';
    for (let i = 0; i < OSM_BUILDINGS.length; i++) {
      const b = OSM_BUILDINGS[i];
      const [mx, my] = worldToMini(b[0], b[1]);
      if (mx < -24 || mx > w + 24 || my < -24 || my > h + 24) continue;
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(-b[4]);
      ctx.fillRect(-b[2] * scale, -b[3] * scale, b[2] * 2 * scale, b[3] * 2 * scale);
      ctx.restore();
    }

    // Real OSM retaining & enclosure walls
    ctx.strokeStyle = isSat ? '#9e7c5a' : '#78716c';
    ctx.lineWidth = 1.5;
    for (const bar of OSM_BARRIERS) {
      ctx.beginPath();
      bar.points.forEach(([bx, bz], i) => {
        const [mx, my] = worldToMini(bx, bz);
        if (i === 0) ctx.moveTo(mx, my);
        else ctx.lineTo(mx, my);
      });
      ctx.stroke();
    }

    // Roads (strict surface differentiation: asphalt RN9/tertiary vs. ochre unpaved dirt lanes)
    for (const pass of ['casing', 'fill'] as const) {
      for (const road of ROAD_PATHS) {
        ctx.beginPath();
        const isAsphalt = !road.isPiste;
        if (pass === 'casing') {
          ctx.strokeStyle = isSat
            ? 'rgba(15, 18, 22, 0.62)'
            : isNight
            ? 'rgba(8, 10, 14, 0.85)'
            : 'rgba(148, 134, 116, 0.78)';
          ctx.lineWidth = isAsphalt ? 6.2 : 3.2;
        } else {
          ctx.strokeStyle = isAsphalt
            ? '#f5b041'
            : isNight
            ? '#7c5d41'
            : '#d2ae82';
          ctx.lineWidth = isAsphalt ? 4.0 : 1.9;
        }
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.setLineDash(road.isPiste ? [3.5, 2.5] : []);
        road.points.forEach((pt, idx) => {
          const [mx, my] = worldToMini(pt[0], pt[1]);
          if (idx === 0) ctx.moveTo(mx, my);
          else ctx.lineTo(mx, my);
        });
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);

    // Active Google Maps Blue GPS Route line
    if (activeRoute) {
      const routePts =
        activeRoute.worldPath.length >= 2
          ? activeRoute.worldPath
          : [
              [telemetry.x, telemetry.z] as [number, number],
              [activeRoute.targetWorld.x, activeRoute.targetWorld.z] as [number, number],
            ];
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.strokeStyle = '#0b3d91';
      ctx.lineWidth = 6.2;
      routePts.forEach((pt, idx) => {
        const [rx, ry] = worldToMini(pt[0], pt[1]);
        if (idx === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      });
      ctx.stroke();

      ctx.beginPath();
      ctx.strokeStyle = '#1a73e8';
      ctx.lineWidth = 3.8;
      routePts.forEach((pt, idx) => {
        const [rx, ry] = worldToMini(pt[0], pt[1]);
        if (idx === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      });
      ctx.stroke();

      // Destination red pin dot
      const [tx, ty] = worldToMini(activeRoute.targetWorld.x, activeRoute.targetWorld.z);
      ctx.fillStyle = '#ea4335';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(tx, ty, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Highway Shield (RN9) on real paved highway
    ctx.font = '700 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const [sx, sy] = worldToMini(68.4, -360.9);
    if (sx > 12 && sx < w - 12 && sy > 12 && sy < h - 12) {
      ctx.fillStyle = '#15803d';
      ctx.fillRect(sx - 11, sy - 5.5, 22, 11);
      ctx.fillStyle = '#ffffff';
      ctx.fillText('N9', sx, sy + 0.5);
    }

    // Landmarks
    for (const lm of LANDMARKS) {
      const [lx, ly] = worldToMini(lm.x, lm.z);
      if (lx >= -6 && lx <= w + 6 && ly >= -6 && ly <= h + 6) {
        ctx.fillStyle =
          lm.zoneType === 'school'
            ? '#0f766e'
            : lm.zoneType === 'heritage'
            ? '#b45309'
            : lm.zoneType === 'airport'
            ? '#0369a1'
            : lm.zoneType === 'dam'
            ? '#0e7490'
            : lm.zoneType === 'nature'
            ? '#15803d'
            : '#e59a38';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(lx, ly, 3.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Accepted convoy members
    for (const rp of remotePositions) {
      const [rx, ry] = worldToMini(rp.x, rp.z);
      ctx.fillStyle = '#10b981';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(rx, ry, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Player Google Maps blue navigation arrow
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-telemetry.heading);
    ctx.fillStyle = '#1a73e8';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -7.2);
    ctx.lineTo(5.4, 5.8);
    ctx.lineTo(0, 3.2);
    ctx.lineTo(-5.4, 5.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Subtle North indicator
    ctx.fillStyle = 'rgba(11, 13, 18, 0.72)';
    ctx.fillRect(w / 2 - 7, 3, 14, 11);
    ctx.fillStyle = '#f3efe8';
    ctx.font = '700 8.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', w / 2, 8.8);
  }, [mapId, telemetry.x, telemetry.z, telemetry.heading, telemetry.timeOfDay, remotePositions, trafficPositions, hudHidden, activeRoute, mapLayer]);

  const rpmRatio = Math.min(1, Math.max(0, telemetry.rpm / Math.max(1, telemetry.maxRpm)));
  const gearLabel = telemetry.gear === -1 ? 'R' : telemetry.gear === 0 ? 'N' : String(telemetry.gear);

  const cycleTimePreset = () => {
    const idx = TIME_PRESETS.findIndex((p) => Math.abs(p.hour - telemetry.timeOfDay) < 1.2);
    const next = TIME_PRESETS[(idx + 1) % TIME_PRESETS.length];
    onSetTimeOfDay(next.hour);
  };

  if (hudHidden) {
    return (
      <button
        onClick={onToggleHudHidden}
        className="fixed bottom-4 right-4 z-30 px-3 py-1.5 text-xs font-semibold bg-[#0b0c10]/85 border border-white/15 text-[#f3efe8]"
      >
        Afficher HUD (H)
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-4">
      {/* Top Row: Left Minimap + Zone | Center Invite Alert | Right Utility Bar */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: Ouarzazate Minimap + Zone & Clock (for Leonida, radar sits in bottom-left GTA-style!) */}
        <div className="pointer-events-auto flex items-start gap-3">
          {mapId === 'ouarzazate' && (
            <div className="hidden sm:flex flex-col">
              <button
                onClick={onOpenMap}
                className="relative overflow-hidden border border-white/20 hover:border-[#1a73e8] transition-colors shadow-lg"
                title="Ouvrir la carte Google Maps plein écran (M)"
              >
                <canvas ref={minimapRef} width={168} height={118} className="block" />
                <span className="absolute bottom-1 right-1 px-1.5 py-0.5 text-[9px] font-bold bg-[#0b0d12]/80 text-[#f3efe8] border border-white/15">
                  M
                </span>
              </button>
              {activeRoute && routeStats && (
                <div className="bg-[#1a73e8] text-white px-2.5 py-1 flex items-center justify-between gap-2 text-[10px] font-bold tabular-nums shadow">
                  <span>{formatDistance(routeStats.remainingMeters)}</span>
                  <span className="text-blue-100">{formatEta(routeStats.remainingMillis)}</span>
                </div>
              )}
            </div>
          )}
          <div className={`bg-[#0b0c10]/84 border px-3.5 py-2 ${mapId === 'leonida' ? 'border-[#ff3b9a]/45' : 'border-white/12'}`}>
            <div className="text-xs font-bold text-[#f3efe8]">{telemetry.zone}</div>
            <div className="text-[11px] text-[#a8a49c] tabular-nums mt-0.5">
              {formatClock(telemetry.timeOfDay)} · {SURFACE_LABELS[telemetry.surface] ?? telemetry.surface} · Convoi {convoyCount}
            </div>
          </div>
        </div>

        {/* Center Incoming Convoy Invite / Request Banner */}
        {pendingInvites.length > 0 && (
          <div className="pointer-events-auto max-w-sm w-full bg-[#1a140e]/95 border border-[#e59a38] px-4 py-3">
            <div className="text-xs font-bold text-[#f3c47f]">
              {pendingInvites[0].kind === 'invite'
                ? 'Invitation de convoi reçue'
                : 'Demande pour rejoindre votre session'}
            </div>
            <div className="text-xs text-[#f3efe8] mt-0.5">
              {pendingInvites[0].fromName} ({pendingInvites[0].fromCode})
            </div>
            <div className="flex items-center gap-2 mt-2.5">
              <button
                onClick={() => onRespondInvite(pendingInvites[0].id, true)}
                className="flex-1 py-1.5 text-xs font-bold bg-[#e59a38] hover:bg-[#f0a947] text-[#0b0c10] transition-colors"
              >
                Accepter
              </button>
              <button
                onClick={() => onRespondInvite(pendingInvites[0].id, false)}
                className="flex-1 py-1.5 text-xs font-semibold bg-white/10 hover:bg-white/16 text-[#f3efe8] border border-white/12 transition-colors"
              >
                Refuser
              </button>
            </div>
          </div>
        )}

        {/* Top-Right Compact Action Strip */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            onClick={onOpenConvoy}
            className="flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold bg-[#0b0c10]/86 hover:bg-[#1a1d25] border border-white/12 text-[#f3efe8] transition-colors"
            title="Convoi & Invitations"
          >
            <Users className="w-4 h-4 text-[#e59a38]" />
            <span className="hidden sm:inline">Convoi</span>
            {pendingInvites.length > 0 && (
              <span className="px-1.5 text-[10px] font-bold bg-[#e59a38] text-[#0b0c10]">
                {pendingInvites.length}
              </span>
            )}
          </button>
          <button
            onClick={onOpenMap}
            className="p-2 bg-[#0b0c10]/86 hover:bg-[#1a1d25] border border-white/12 text-[#f3efe8]"
            title="Carte Google Maps & itinéraires (M)"
          >
            <Map className="w-4 h-4 text-[#60a5fa]" />
          </button>
          <button
            onClick={cycleTimePreset}
            className="p-2 bg-[#0b0c10]/86 hover:bg-[#1a1d25] border border-white/12 text-[#f3efe8]"
            title="Changer l'heure (Aube / Zénith / Coucher d'or / Nuit)"
          >
            <Sun className="w-4 h-4 text-[#e59a38]" />
          </button>
          <button
            onClick={onCycleCamera}
            className="flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold bg-[#0b0c10]/86 hover:bg-[#1a1d25] border border-white/12 text-[#f3efe8]"
            title="Changer de caméra (C)"
          >
            <Camera className="w-4 h-4" />
            <span className="hidden md:inline">{CAMERA_LABELS[cameraMode]}</span>
          </button>
          <button
            onClick={onToggleMute}
            className="p-2 bg-[#0b0c10]/86 hover:bg-[#1a1d25] border border-white/12 text-[#f3efe8]"
            title="Son"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            onClick={onToggleHudHidden}
            className="hidden sm:block p-2 bg-[#0b0c10]/86 hover:bg-[#1a1d25] border border-white/12 text-[#f3efe8]"
            title="Masquer l'interface (H)"
          >
            <EyeOff className="w-4 h-4" />
          </button>
          <button
            onClick={onReturnLobby}
            className="flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold bg-[#0b0c10]/86 hover:bg-[#211a14] border border-white/12 text-[#f3efe8]"
            title="Retour au garage / lobby"
          >
            <Home className="w-4 h-4 text-[#e59a38]" />
            <span className="hidden sm:inline">Garage</span>
          </button>
        </div>
      </div>

      {/* Bottom Row: GTA-style Leonida Radar (bottom-left) + Collapsible Control Dock + Digital Speedometer Cluster */}
      <div className="flex items-end justify-between gap-4">
        {mapId === 'leonida' && (
          <div className="pointer-events-auto hidden sm:flex flex-col shrink-0">
            <button
              onClick={onOpenMap}
              className="relative overflow-hidden border-2 border-[#00e5ff]/75 hover:border-[#ff3b9a] transition-colors shadow-2xl"
              title="Ouvrir la carte de Leonida / Vice City (M)"
            >
              <canvas ref={minimapRef} width={186} height={128} className="block" />
              <span className="absolute bottom-1 right-1 px-1.5 py-0.5 text-[9px] font-bold bg-[#140d28]/90 text-[#00e5ff] border border-[#00e5ff]/40">
                M
              </span>
            </button>
            {activeRoute && routeStats && (
              <div className="bg-[#ff3b9a] text-white px-2.5 py-1 flex items-center justify-between gap-2 text-[10px] font-bold tabular-nums shadow">
                <span>{formatDistance(routeStats.remainingMeters)}</span>
                <span className="text-pink-100">{formatEta(routeStats.remainingMillis)}</span>
              </div>
            )}
          </div>
        )}
        {/* Touch Controls for Mobile / Tablets */}
        <div className="pointer-events-auto flex md:hidden items-center gap-2">
          <button
            onPointerDown={() => onTouchChange({ left: 1 })}
            onPointerUp={() => onTouchChange({ left: 0 })}
            onPointerLeave={() => onTouchChange({ left: 0 })}
            className="w-12 h-12 bg-[#0b0c10]/85 border border-white/15 text-lg font-bold"
          >
            ◀
          </button>
          <button
            onPointerDown={() => onTouchChange({ right: 1 })}
            onPointerUp={() => onTouchChange({ right: 0 })}
            onPointerLeave={() => onTouchChange({ right: 0 })}
            className="w-12 h-12 bg-[#0b0c10]/85 border border-white/15 text-lg font-bold"
          >
            ▶
          </button>
        </div>

        {/* Center Collapsible Vehicle Function Bar */}
        <div className="pointer-events-auto hidden md:flex flex-col items-center mx-auto">
          <button
            onClick={() => setControlsCollapsed((v) => !v)}
            className="px-3 py-0.5 text-[10px] font-semibold bg-[#0b0c10]/84 border border-b-0 border-white/12 text-[#b8b3aa] hover:text-white flex items-center gap-1"
          >
            {controlsCollapsed ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            {controlsCollapsed ? 'Commandes' : 'Masquer'}
          </button>
          {!controlsCollapsed && (
            <div className="flex items-center gap-1 bg-[#0b0c10]/88 border border-white/12 px-2 py-1.5 text-[11px] font-semibold">
              <button
                onClick={() => onSetBlinker('left')}
                className={`px-2 py-1 border transition-colors ${
                  telemetry.blinker === 'left' || telemetry.blinker === 'hazard'
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-300'
                    : 'border-transparent text-[#b8b3aa] hover:text-white'
                }`}
                title="Clignotant gauche (Z)"
              >
                ◀ Z
              </button>
              <button
                onClick={() => onSetBlinker('hazard')}
                className={`px-2 py-1 border transition-colors ${
                  telemetry.blinker === 'hazard'
                    ? 'bg-amber-500/25 border-amber-400 text-amber-300'
                    : 'border-transparent text-[#b8b3aa] hover:text-white'
                }`}
                title="Feux de détresse (B)"
              >
                ⚠ B
              </button>
              <button
                onClick={() => onSetBlinker('right')}
                className={`px-2 py-1 border transition-colors ${
                  telemetry.blinker === 'right' || telemetry.blinker === 'hazard'
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-300'
                    : 'border-transparent text-[#b8b3aa] hover:text-white'
                }`}
                title="Clignotant droit (X)"
              >
                X ▶
              </button>
              <span className="h-4 w-px bg-white/12 mx-1" />
              <button
                onClick={onCycleHeadlights}
                className={`flex items-center gap-1 px-2 py-1 border transition-colors ${
                  telemetry.headlights === 'high'
                    ? 'bg-sky-500/25 border-sky-400 text-sky-300'
                    : telemetry.headlights === 'low'
                    ? 'bg-[#e59a38]/20 border-[#e59a38]/60 text-[#f3c47f]'
                    : 'border-transparent text-[#b8b3aa] hover:text-white'
                }`}
                title="Phares / Pleins phares (L / K)"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                {headlightLabel(telemetry.headlights)}
              </button>
              <button
                onClick={onToggleWipers}
                className={`flex items-center gap-1 px-2 py-1 border transition-colors ${
                  telemetry.wipers
                    ? 'bg-white/15 border-white/40 text-white'
                    : 'border-transparent text-[#b8b3aa] hover:text-white'
                }`}
                title="Essuie-glaces (R)"
              >
                <CloudRain className="w-3.5 h-3.5" />
                Essuie (R)
              </button>
              <button
                onClick={() => onToggleTransmission(telemetry.transmission === 'auto' ? 'manual' : 'auto')}
                className="px-2 py-1 border border-transparent text-[#b8b3aa] hover:text-white"
                title="Changer de boîte (T)"
              >
                {telemetry.transmission === 'auto' ? 'Auto (T)' : 'Man. Q/E'}
              </button>
              <button
                onPointerDown={onHornDown}
                onPointerUp={onHornUp}
                onPointerLeave={onHornUp}
                className="px-2 py-1 border border-transparent text-[#b8b3aa] hover:text-white"
                title="Klaxon (G)"
              >
                Klaxon (G)
              </button>
              <span className="h-4 w-px bg-white/12 mx-1" />
              <span className="text-[#8f8c85] px-1.5 font-normal">
                ZQSD / Flèches · Espace frein à main
              </span>
            </div>
          )}
        </div>

        {/* Bottom-Right Digital Speedometer & RPM Cluster */}
        <div className="pointer-events-auto flex items-end gap-2">
          {/* Mobile Gas / Brake pedals */}
          <div className="flex md:hidden flex-col gap-1.5 mr-1">
            <button
              onPointerDown={() => onTouchChange({ throttle: 1 })}
              onPointerUp={() => onTouchChange({ throttle: 0 })}
              onPointerLeave={() => onTouchChange({ throttle: 0 })}
              className="w-14 h-12 bg-[#e59a38] text-[#0b0c10] text-xs font-bold"
            >
              GAZ
            </button>
            <button
              onPointerDown={() => onTouchChange({ brake: 1 })}
              onPointerUp={() => onTouchChange({ brake: 0 })}
              onPointerLeave={() => onTouchChange({ brake: 0 })}
              className="w-14 h-10 bg-[#23262f] border border-white/15 text-xs font-bold"
            >
              FREIN
            </button>
          </div>

          <div className="bg-[#0b0c10]/88 border border-white/14 px-4 py-3 min-w-[184px]">
            {/* RPM Bar */}
            <div className="h-1.5 w-full bg-white/12 overflow-hidden mb-2">
              <div
                className="h-full transition-all duration-75"
                style={{
                  width: `${rpmRatio * 100}%`,
                  backgroundColor: rpmRatio > 0.85 ? '#ef4444' : '#e59a38',
                }}
              />
            </div>

            <div className="flex items-end justify-between gap-4">
              <div>
                <div className="font-display text-4xl font-bold leading-none text-[#f3efe8] tabular-nums">
                  {Math.round(telemetry.speed)}
                </div>
                <div className="text-[11px] font-semibold text-[#9c9992] mt-1">KM/H</div>
              </div>
              <div className="text-right">
                <div className="font-display text-3xl font-bold leading-none text-[#e59a38] tabular-nums">
                  {gearLabel}
                </div>
                <div className="text-[11px] text-[#9c9992] mt-1 tabular-nums">
                  {Math.round(telemetry.rpm)} tr
                </div>
              </div>
            </div>

            <div className="mt-2 pt-1.5 border-t border-white/10 flex items-center justify-between text-[10px] font-semibold text-[#9c9992] tabular-nums">
              <span className={telemetry.absActive ? 'text-amber-300' : ''}>
                {telemetry.absActive ? 'ABS ACTIF' : telemetry.transmission === 'auto' ? 'AUTO' : 'MANUEL'}
              </span>
              <span>{telemetry.odometer.toFixed(1)} km</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

function headlightLabel(mode: HeadlightMode): string {
  if (mode === 'high') return 'Pleins (L)';
  if (mode === 'low') return 'Feux (L)';
  return 'Éteints (L)';
}
