import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ConvoyDrawer } from './components/ConvoyDrawer';
import { DrivingHUD } from './components/DrivingHUD';
import { LobbyView } from './components/LobbyView';
import { type MapLayerMode, MapModal } from './components/MapModal';
import { DEFAULT_AVATAR_CONFIG, DEFAULT_VEHICLE_CONFIG } from './game/constants';
import { OuarzazateEngine } from './game/engine';
import type { ActiveGpsRoute } from './game/geo';
import type {
  AvatarConfig,
  BlinkerState,
  CameraMode,
  ClientMessage,
  ConvoyChatMessage,
  ConvoyInvite,
  HudTelemetry,
  InviteKind,
  LandmarkDef,
  MapId,
  PlayerProfile,
  ServerMessage,
  TransmissionMode,
  VehicleConfig,
  VehicleStatePacket,
} from './shared/types';

const STORAGE_KEY = 'ouarzazate_drive_profile_v1';

interface SavedPrefs {
  name: string;
  vehicle: VehicleConfig;
  avatar: AvatarConfig;
  transmission: TransmissionMode;
  mapId: MapId;
}

function loadPrefs(): SavedPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedPrefs>;
      return {
        name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : 'Pilote Atlas',
        vehicle: { ...DEFAULT_VEHICLE_CONFIG, ...(parsed.vehicle ?? {}) },
        avatar: { ...DEFAULT_AVATAR_CONFIG, ...(parsed.avatar ?? {}) },
        transmission: parsed.transmission === 'manual' ? 'manual' : 'auto',
        mapId: parsed.mapId === 'leonida' ? 'leonida' : 'ouarzazate',
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    name: 'Pilote Atlas',
    vehicle: { ...DEFAULT_VEHICLE_CONFIG },
    avatar: { ...DEFAULT_AVATAR_CONFIG },
    transmission: 'auto',
    mapId: 'ouarzazate',
  };
}

interface ToastMsg {
  id: number;
  level: 'info' | 'success' | 'warning';
  text: string;
}

export default function App() {
  const initialPrefs = useRef<SavedPrefs>(loadPrefs());
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<OuarzazateEngine | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const toastSeq = useRef(0);

  const [mode, setMode] = useState<'lobby' | 'drive'>('lobby');
  const [mapId, setMapId] = useState<MapId>(initialPrefs.current.mapId);
  const [playerName, setPlayerName] = useState(initialPrefs.current.name);
  const [vehicle, setVehicle] = useState<VehicleConfig>(initialPrefs.current.vehicle);
  const [avatar, setAvatar] = useState<AvatarConfig>(initialPrefs.current.avatar);
  const [transmission, setTransmission] = useState<TransmissionMode>(initialPrefs.current.transmission);
  const [timeOfDay, setTimeOfDay] = useState(initialPrefs.current.mapId === 'leonida' ? 18.25 : 17.7);
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [muted, setMuted] = useState(false);
  const [hudHidden, setHudHidden] = useState(false);
  const [convoyOpen, setConvoyOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [mapLayer, setMapLayer] = useState<MapLayerMode>('hybrid');
  const [activeRoute, setActiveRoute] = useState<ActiveGpsRoute | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  const [webglLost, setWebglLost] = useState(false);

  // Multiplayer / Invite-only Convoy State
  const [selfId, setSelfId] = useState('');
  const [selfCode, setSelfCode] = useState('');
  const [onlinePlayers, setOnlinePlayers] = useState<PlayerProfile[]>([]);
  const [convoyMembers, setConvoyMembers] = useState<PlayerProfile[]>([]);
  const [pendingInvites, setPendingInvites] = useState<ConvoyInvite[]>([]);
  const [chatMessages, setChatMessages] = useState<ConvoyChatMessage[]>([]);
  const [allowRequests, setAllowRequests] = useState(true);
  const [toasts, setToasts] = useState<ToastMsg[]>([]);
  const [remotePositions, setRemotePositions] = useState<
    { id: string; name: string; x: number; z: number; heading: number; color: string }[]
  >([]);
  const [trafficPositions, setTrafficPositions] = useState<{ x: number; z: number }[]>([]);

  const [telemetry, setTelemetry] = useState<HudTelemetry>({
    speed: 0,
    rpm: 800,
    maxRpm: 6800,
    gear: 1,
    transmission: initialPrefs.current.transmission,
    absActive: false,
    handbrake: false,
    surface: 'asphalt',
    blinker: 'off',
    headlights: 'low',
    wipers: false,
    zone: 'Lycée Abou Bakr Esseddik',
    heading: 0.11,
    x: 54.9,
    z: -83.2,
    timeOfDay: 17.7,
    fuel: 94,
    odometer: 124.8,
    driftIntensity: 0,
    playerName: initialPrefs.current.name,
  });

  const pushToast = useCallback((level: ToastMsg['level'], text: string) => {
    const id = ++toastSeq.current;
    setToasts((prev) => [...prev.slice(-2), { id, level, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const sendWs = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  const savePrefs = useCallback((next: Partial<SavedPrefs>) => {
    try {
      const merged: SavedPrefs = {
        name: next.name ?? initialPrefs.current.name,
        vehicle: next.vehicle ?? initialPrefs.current.vehicle,
        avatar: next.avatar ?? initialPrefs.current.avatar,
        transmission: next.transmission ?? initialPrefs.current.transmission,
        mapId: next.mapId ?? initialPrefs.current.mapId,
      };
      initialPrefs.current = merged;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    } catch {
      // ignore storage errors
    }
  }, []);

  // Mount Three.js engine exactly once inside isolated container
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const engine = new OuarzazateEngine(
      mount,
      initialPrefs.current.vehicle,
      initialPrefs.current.avatar,
      initialPrefs.current.name,
      {
        onTelemetry: (t) => {
          setTelemetry(t);
          setRemotePositions(engine.getRemotePositions());
          setTrafficPositions(engine.getTrafficPositions());
        },
        onSendVehicleState: (state: Omit<VehicleStatePacket, 'id' | 'timestamp'>) => {
          sendWs({ type: 'vehicle:state', state });
        },
        onWebGLContextLost: () => setWebglLost(true),
      }
    );
    engine.setTransmission(initialPrefs.current.transmission);
    if (initialPrefs.current.mapId === 'leonida') {
      engine.setMap('leonida');
    } else {
      engine.setTimeOfDay(17.7);
    }
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [sendWs]);

  // Real-time WebSocket connection for invite-only multiplayer convoys
  const selfIdRef = useRef('');
  const lastZoneSentRef = useRef('Garage Ouarzazate');
  const latestProfileRef = useRef({
    name: playerName,
    vehicle,
    avatar,
    status: mode,
    allowRequests,
  });

  useEffect(() => {
    latestProfileRef.current = { name: playerName, vehicle, avatar, status: mode, allowRequests };
  }, [playerName, vehicle, avatar, mode, allowRequests]);

  useEffect(() => {
    let closedByUnmount = false;
    let reconnectTimer = 0;

    const connect = () => {
      const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
      const url = `${protocol}://${window.location.host}/ws`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (closedByUnmount) {
          ws.close();
          return;
        }
        const p = latestProfileRef.current;
        ws.send(
          JSON.stringify({
            type: 'profile:init',
            name: p.name,
            vehicle: p.vehicle,
            avatar: p.avatar,
            status: p.status === 'drive' ? 'driving' : 'lobby',
            zone: p.status === 'drive' ? lastZoneSentRef.current : 'Garage Ouarzazate',
            allowRequests: p.allowRequests,
          } satisfies ClientMessage)
        );
      };

      ws.onmessage = (ev) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(ev.data) as ServerMessage;
        } catch {
          return;
        }

        switch (msg.type) {
          case 'session:welcome':
            selfIdRef.current = msg.selfId;
            setSelfId(msg.selfId);
            setSelfCode(msg.selfCode);
            setOnlinePlayers(msg.onlinePlayers);
            setConvoyMembers(msg.convoyMembers);
            setPendingInvites(msg.pendingInvites);
            setChatMessages(msg.chatHistory);
            engineRef.current?.syncConvoyMembers(msg.convoyMembers, msg.selfId);
            break;

          case 'directory:update':
            setOnlinePlayers(msg.players);
            break;

          case 'convoy:update':
            setConvoyMembers(msg.members);
            engineRef.current?.syncConvoyMembers(msg.members, selfIdRef.current);
            if (msg.message) pushToast('info', msg.message);
            break;

          case 'convoy:invite_received':
            setPendingInvites((prev) =>
              prev.some((i) => i.id === msg.invite.id) ? prev : [msg.invite, ...prev]
            );
            engineRef.current?.playInviteChime();
            pushToast(
              'info',
              msg.invite.kind === 'invite'
                ? `${msg.invite.fromName} vous invite à rejoindre son convoi.`
                : `${msg.invite.fromName} demande à rejoindre votre session privée.`
            );
            break;

          case 'convoy:invite_resolved':
            setPendingInvites((prev) => prev.filter((i) => i.id !== msg.inviteId));
            pushToast(msg.status === 'accepted' ? 'success' : 'warning', msg.message);
            break;

          case 'convoy:chat_message':
            setChatMessages((prev) => [...prev.slice(-49), msg.message]);
            break;

          case 'convoy:time_sync':
            setTimeOfDay(msg.timeOfDay);
            engineRef.current?.setTimeOfDay(msg.timeOfDay);
            pushToast('info', `Heure synchronisée par ${msg.fromName}.`);
            break;

          case 'vehicle:state':
            engineRef.current?.applyRemoteVehicleState(msg.state);
            break;

          case 'vehicle:remove':
            engineRef.current?.removeRemoteVehicle(msg.id);
            break;

          case 'toast':
            pushToast(msg.level, msg.text);
            break;
        }
      };

      ws.onerror = () => {
        // Avoid noisy browser console errors during transient dev-server restarts
      };

      ws.onclose = () => {
        if (!closedByUnmount) {
          reconnectTimer = window.setTimeout(connect, 2400);
        }
      };
    };

    connect();

    return () => {
      closedByUnmount = true;
      window.clearTimeout(reconnectTimer);
      const ws = wsRef.current;
      // Only close immediately if already OPEN to avoid Chrome's "closed before connection is established" console error
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.close();
      }
    };
  }, [pushToast]);

  // Sync current driving zone to server directory cleanly when zone changes
  useEffect(() => {
    if (mode !== 'drive') return;
    if (telemetry.zone !== lastZoneSentRef.current) {
      lastZoneSentRef.current = telemetry.zone;
      sendWs({ type: 'profile:update', zone: telemetry.zone });
    }
  }, [mode, telemetry.zone, sendWs]);

  // Listen for Google Maps Platform quota exhaustion event (Case A)
  useEffect(() => {
    const onQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Global keyboard shortcuts: `H` toggles Zen HUD, `M` toggles fullscreen Google Maps, `Escape` closes map
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'KeyH' && mode === 'drive' && !mapOpen) {
        setHudHidden((v) => !v);
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        setMapOpen((v) => !v);
      } else if (e.code === 'Escape' && mapOpen) {
        setMapOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, mapOpen]);

  // Handlers
  const handleChangeName = (name: string) => {
    setPlayerName(name);
    savePrefs({ name });
    engineRef.current?.setPlayerName(name);
    sendWs({ type: 'profile:update', name });
  };

  const handleChangeVehicle = (cfg: VehicleConfig) => {
    setVehicle(cfg);
    savePrefs({ vehicle: cfg });
    engineRef.current?.setVehicleConfig(cfg);
    sendWs({ type: 'profile:update', vehicle: cfg });
  };

  const handleChangeAvatar = (cfg: AvatarConfig) => {
    setAvatar(cfg);
    savePrefs({ avatar: cfg });
    engineRef.current?.setAvatarConfig(cfg);
    sendWs({ type: 'profile:update', avatar: cfg });
  };

  const handleChangeTransmission = (next: TransmissionMode) => {
    setTransmission(next);
    savePrefs({ transmission: next });
    engineRef.current?.setTransmission(next);
  };

  const handleChangeTimeOfDay = (hour: number) => {
    setTimeOfDay(hour);
    engineRef.current?.setTimeOfDay(hour);
    if (convoyMembers.length > 1) {
      sendWs({ type: 'convoy:time_sync', timeOfDay: hour });
    }
  };

  const handleToggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      engineRef.current?.setMuted(next);
      return next;
    });
  };

  const handleChangeMap = (nextMap: MapId) => {
    if (nextMap === mapId) return;
    setMapId(nextMap);
    savePrefs({ mapId: nextMap });
    setActiveRoute(null);
    engineRef.current?.setMap(nextMap);
    const defaultHour = nextMap === 'leonida' ? 18.25 : 17.7;
    setTimeOfDay(defaultHour);
    pushToast(
      'success',
      nextMap === 'leonida'
        ? 'Carte sélectionnée : Leonida - Vice City (Style GTA 6)'
        : 'Carte sélectionnée : Ouarzazate / Tabounte'
    );
  };

  const handlePlay = () => {
    setMode('drive');
    setHudHidden(false);
    engineRef.current?.setMode('drive');
    sendWs({ type: 'profile:update', status: 'driving', zone: telemetry.zone });
  };

  const handleReturnLobby = () => {
    setMode('lobby');
    setHudHidden(false);
    engineRef.current?.setMode('lobby');
    sendWs({ type: 'profile:update', status: 'lobby', zone: mapId === 'leonida' ? 'Garage Leonida' : 'Garage Ouarzazate' });
  };

  const handleSelectLandmark = (lm: LandmarkDef) => {
    engineRef.current?.teleportTo(lm.x, lm.z, lm.heading);
    if (mode !== 'drive') {
      handlePlay();
    }
    pushToast('info', `Arrivée : ${lm.name}`);
  };

  const handleTeleportToCoords = (x: number, z: number, label: string) => {
    const clampedX = Math.max(-850, Math.min(850, x));
    const clampedZ = Math.max(-850, Math.min(850, z));
    engineRef.current?.teleportTo(clampedX, clampedZ, telemetry.heading);
    if (mode !== 'drive') {
      handlePlay();
    }
    pushToast('info', `Arrivée : ${label}`);
  };

  const handleToggleAllowRequests = () => {
    setAllowRequests((prev) => {
      const next = !prev;
      sendWs({ type: 'profile:update', allowRequests: next });
      return next;
    });
  };

  const handleSendInvite = ({
    targetId,
    targetCode,
    kind,
  }: {
    targetId?: string;
    targetCode?: string;
    kind: InviteKind;
  }) => {
    sendWs({ type: 'convoy:invite', targetId, targetCode, kind });
  };

  const handleRespondInvite = (inviteId: string, accept: boolean) => {
    sendWs({ type: 'convoy:respond', inviteId, accept });
    setPendingInvites((prev) => prev.filter((i) => i.id !== inviteId));
  };

  const handleCycleCamera = () => {
    const next = engineRef.current?.cycleCamera();
    if (next) setCameraMode(next);
  };

  const handleCycleHeadlights = () => {
    engineRef.current?.cycleHeadlights();
  };

  const handleSetBlinker = (state: BlinkerState) => {
    engineRef.current?.setBlinker(state);
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0b0c0f]">
      {/* Non-intrusive Google Maps Platform Quota Banner (Case A) */}
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Isolated WebGL Canvas Container */}
      <div ref={mountRef} className="fixed inset-0 z-0" />

      {webglLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b0c0f] p-6 text-center">
          <div className="max-w-md border border-white/15 bg-[#14161d] p-6">
            <h2 className="font-display text-xl font-bold text-[#f3efe8]">Contexte 3D interrompu</h2>
            <p className="text-sm text-[#a8a49c] mt-2">
              Le rendu WebGL a été suspendu par votre navigateur. Rechargez la page pour relancer Ouarzazate Drive.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="mt-4 px-5 py-2.5 text-xs font-bold bg-[#e59a38] text-[#0b0c0f]"
            >
              Recharger
            </button>
          </div>
        </div>
      )}

      {/* Lobby / Garage Social Overlay */}
      {mode === 'lobby' && (
        <LobbyView
          mapId={mapId}
          onChangeMap={handleChangeMap}
          playerName={playerName}
          onChangeName={handleChangeName}
          selfCode={selfCode}
          vehicle={vehicle}
          onChangeVehicle={handleChangeVehicle}
          avatar={avatar}
          onChangeAvatar={handleChangeAvatar}
          transmission={transmission}
          onChangeTransmission={handleChangeTransmission}
          timeOfDay={timeOfDay}
          onChangeTimeOfDay={handleChangeTimeOfDay}
          onlineCount={onlinePlayers.length}
          convoyMembers={convoyMembers}
          pendingInvites={pendingInvites}
          muted={muted}
          onToggleMute={handleToggleMute}
          onOpenConvoy={() => setConvoyOpen(true)}
          onOpenMap={() => setMapOpen(true)}
          onPlay={handlePlay}
        />
      )}

      {/* Driving HUD */}
      {mode === 'drive' && (
        <DrivingHUD
          mapId={mapId}
          telemetry={telemetry}
          cameraMode={cameraMode}
          muted={muted}
          hudHidden={hudHidden}
          pendingInvites={pendingInvites}
          convoyCount={convoyMembers.length}
          remotePositions={remotePositions}
          trafficPositions={trafficPositions}
          activeRoute={activeRoute}
          mapLayer={mapLayer}
          onToggleHudHidden={() => setHudHidden((v) => !v)}
          onCycleCamera={handleCycleCamera}
          onCycleHeadlights={handleCycleHeadlights}
          onSetBlinker={handleSetBlinker}
          onToggleWipers={() => engineRef.current?.toggleWipers()}
          onToggleTransmission={handleChangeTransmission}
          onHornDown={() => engineRef.current?.setHorn(true)}
          onHornUp={() => engineRef.current?.setHorn(false)}
          onSetTimeOfDay={handleChangeTimeOfDay}
          onToggleMute={handleToggleMute}
          onOpenConvoy={() => setConvoyOpen(true)}
          onOpenMap={() => setMapOpen(true)}
          onReturnLobby={handleReturnLobby}
          onRespondInvite={handleRespondInvite}
          onTouchChange={(p) => engineRef.current?.setTouchControls(p)}
        />
      )}

      {/* Slide-over Invite-Only Convoy Drawer */}
      <ConvoyDrawer
        open={convoyOpen}
        onClose={() => setConvoyOpen(false)}
        selfId={selfId}
        selfCode={selfCode}
        isDriving={mode === 'drive'}
        onlinePlayers={onlinePlayers}
        convoyMembers={convoyMembers}
        pendingInvites={pendingInvites}
        chatMessages={chatMessages}
        allowRequests={allowRequests}
        onToggleAllowRequests={handleToggleAllowRequests}
        onSendInvite={handleSendInvite}
        onRespondInvite={handleRespondInvite}
        onLeaveConvoy={() => sendWs({ type: 'convoy:leave' })}
        onKickMember={(targetId) => sendWs({ type: 'convoy:kick', targetId })}
        onSendChat={(text) => sendWs({ type: 'convoy:chat', text })}
        onTeleportToMember={(id) => {
          const ok = engineRef.current?.teleportToConvoyMember(id);
          if (ok) {
            setConvoyOpen(false);
            pushToast('success', 'Téléporté auprès du convoi.');
          }
        }}
      />

      {/* Fullscreen Interactive Google Maps / Leonida GPS Modal */}
      <MapModal
        open={mapOpen}
        mapId={mapId}
        onClose={() => setMapOpen(false)}
        playerX={telemetry.x}
        playerZ={telemetry.z}
        playerHeading={telemetry.heading}
        remotePositions={remotePositions}
        trafficPositions={trafficPositions}
        activeRoute={activeRoute}
        mapLayer={mapLayer}
        onChangeMapLayer={setMapLayer}
        onSetRoute={setActiveRoute}
        onSelectLandmark={handleSelectLandmark}
        onTeleportToCoords={handleTeleportToCoords}
      />

      {/* Subtle Toast Stack */}
      {toasts.length > 0 && (
        <div className="fixed bottom-24 left-4 z-50 flex flex-col gap-2 pointer-events-none max-w-xs">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`px-3.5 py-2 text-xs font-semibold border ${
                t.level === 'success'
                  ? 'bg-[#122018]/95 border-emerald-500/50 text-emerald-200'
                  : t.level === 'warning'
                  ? 'bg-[#241a10]/95 border-amber-500/50 text-amber-200'
                  : 'bg-[#12141b]/95 border-white/18 text-[#f3efe8]'
              }`}
            >
              {t.text}
            </div>
          ))}
        </div>
      )}

    </div>
  );
}
