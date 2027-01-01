import React, { useState } from 'react';
import { Car, Check, ChevronRight, Copy, Map, Palette, Play, Shield, SlidersHorizontal, User, Users, Volume2, VolumeX } from 'lucide-react';
import {
  CHECHE_COLORS,
  JACKET_COLORS,
  PAINT_SWATCHES,
  RIM_COLORS,
  TIME_PRESETS,
  VEHICLE_LIST,
} from '../game/constants';
import type {
  AvatarConfig,
  ConvoyInvite,
  HeadwearType,
  MapId,
  PaintFinish,
  PlayerProfile,
  RimStyle,
  TransmissionMode,
  VehicleConfig,
} from '../shared/types';

interface LobbyViewProps {
  mapId: MapId;
  onChangeMap: (mapId: MapId) => void;
  playerName: string;
  onChangeName: (name: string) => void;
  selfCode: string;
  vehicle: VehicleConfig;
  onChangeVehicle: (cfg: VehicleConfig) => void;
  avatar: AvatarConfig;
  onChangeAvatar: (cfg: AvatarConfig) => void;
  transmission: TransmissionMode;
  onChangeTransmission: (mode: TransmissionMode) => void;
  timeOfDay: number;
  onChangeTimeOfDay: (hour: number) => void;
  onlineCount: number;
  convoyMembers: PlayerProfile[];
  pendingInvites: ConvoyInvite[];
  muted: boolean;
  onToggleMute: () => void;
  onOpenConvoy: () => void;
  onOpenMap: () => void;
  onPlay: () => void;
}

export const LobbyView: React.FC<LobbyViewProps> = ({
  mapId,
  onChangeMap,
  playerName,
  onChangeName,
  selfCode,
  vehicle,
  onChangeVehicle,
  avatar,
  onChangeAvatar,
  transmission,
  onChangeTransmission,
  timeOfDay,
  onChangeTimeOfDay,
  onlineCount,
  convoyMembers,
  pendingInvites,
  muted,
  onToggleMute,
  onOpenConvoy,
  onOpenMap,
  onPlay,
}) => {
  const [drawerTab, setDrawerTab] = useState<'none' | 'vehicle' | 'paint' | 'avatar' | 'settings'>('vehicle');
  const [copied, setCopied] = useState(false);

  const selectedSpec = VEHICLE_LIST.find((v) => v.id === vehicle.vehicleId) ?? VEHICLE_LIST[0];

  const handleCopyCode = () => {
    void navigator.clipboard?.writeText(selfCode);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between">
      {/* Top Bar — 3 clean zones, zero clutter, zero overlap across widths */}
      <header className="pointer-events-auto flex items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 py-3.5 bg-[#0b0c10]/88 border-b border-white/10">
        <div className="flex items-center gap-3 min-w-0 shrink">
          <span className="font-display text-lg sm:text-xl font-bold tracking-wider text-[#f3efe8] whitespace-nowrap shrink-0">
            Ouarzazate Drive
          </span>
          <span className="hidden xl:inline-block h-4 w-px bg-white/15 shrink-0" />
          <span className="hidden xl:inline text-xs text-[#9c9992] truncate">
            {mapId === 'leonida'
              ? 'Leonida - Vice City (Style GTA 6) · Plage & Néons'
              : 'Tabounte · Maroc · Exploration & Convoi'}
          </span>
        </div>

        <nav className="hidden md:flex items-center gap-4 lg:gap-6 text-xs font-semibold shrink-0">
          <button
            onClick={() => setDrawerTab(drawerTab === 'vehicle' ? 'none' : 'vehicle')}
            className={`whitespace-nowrap pb-1 border-b-2 transition-colors ${
              drawerTab === 'vehicle' || drawerTab === 'paint'
                ? 'border-[#e59a38] text-white'
                : 'border-transparent text-[#b8b3aa] hover:text-white'
            }`}
          >
            Garage
          </button>
          <button
            onClick={() => setDrawerTab(drawerTab === 'avatar' ? 'none' : 'avatar')}
            className={`whitespace-nowrap pb-1 border-b-2 transition-colors ${
              drawerTab === 'avatar'
                ? 'border-[#e59a38] text-white'
                : 'border-transparent text-[#b8b3aa] hover:text-white'
            }`}
          >
            Pilote
          </button>
          <button
            onClick={onOpenMap}
            className="whitespace-nowrap pb-1 border-b-2 border-transparent text-[#b8b3aa] hover:text-white transition-colors"
          >
            Carte
          </button>
          <button
            onClick={onOpenConvoy}
            className="whitespace-nowrap pb-1 border-b-2 border-transparent text-[#b8b3aa] hover:text-white transition-colors flex items-center gap-1.5"
          >
            Convoi
            {pendingInvites.length > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#e59a38] text-[#0b0c10]">
                {pendingInvites.length}
              </span>
            )}
          </button>
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={handleCopyCode}
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-semibold text-[#e59a38] bg-[#161820] border border-white/12 hover:border-[#e59a38]/60 transition-colors whitespace-nowrap"
            title="Copier votre code de session privée"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {selfCode || 'OZ-····'}
          </button>
          <button
            onClick={onOpenConvoy}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#161820] hover:bg-[#1f222d] text-[#f3efe8] border border-white/12 transition-colors whitespace-nowrap"
          >
            <Users className="w-3.5 h-3.5 text-[#e59a38]" />
            <span>{onlineCount} en ligne</span>
          </button>
          <button
            onClick={onToggleMute}
            className="p-2 bg-[#161820] hover:bg-[#1f222d] border border-white/12 text-[#d9d4cb] transition-colors"
            aria-label={muted ? 'Activer le son' : 'Couper le son'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Center stays open so player sees the 3D Moroccan garage turntable & drags to orbit */}
      <div className="flex-1 flex items-end justify-between px-5 md:px-8 pb-4 gap-6">
        {/* Left compact player identity & active convoy readout (Free Fire lobby style) */}
        <div className="pointer-events-auto hidden lg:block w-64 bg-[#0d0e13]/88 border border-white/12 p-4">
          <label className="block text-[11px] text-[#9c9992] mb-1">Nom de pilote</label>
          <input
            value={playerName}
            onChange={(e) => onChangeName(e.target.value)}
            maxLength={20}
            className="w-full bg-[#161820] border border-white/12 px-2.5 py-1.5 text-sm font-semibold text-[#f3efe8] focus:outline-none focus:border-[#e59a38]"
          />
          <div className="mt-3 pt-3 border-t border-white/10 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-[#b8b3aa]">
              <span className="flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-[#e59a38]" />
                Session privée
              </span>
              <span className="font-mono text-[#e59a38]">{selfCode || 'OZ-····'}</span>
            </div>
            <div className="flex items-center justify-between text-[#b8b3aa]">
              <span>Convoi actuel</span>
              <span className="text-[#f3efe8] font-semibold tabular-nums">
                {convoyMembers.length} {convoyMembers.length > 1 ? 'pilotes' : 'pilote'}
              </span>
            </div>
          </div>
          <button
            onClick={onOpenConvoy}
            className="mt-3 w-full py-2 text-xs font-semibold bg-white/8 hover:bg-white/14 text-[#f3efe8] border border-white/12 transition-colors flex items-center justify-center gap-1.5"
          >
            <Users className="w-3.5 h-3.5" />
            Gérer les invitations
            {pendingInvites.length > 0 && ` (${pendingInvites.length})`}
          </button>
        </div>

        {/* Right Map Switcher + Hero Spec + Primary CTA ("PRENDRE LA ROUTE") */}
        <div className="pointer-events-auto ml-auto flex flex-col items-end gap-2.5 max-w-xs w-full sm:w-auto">
          {/* Playable Map Selector */}
          <div className="w-full sm:w-[292px] bg-[#0d0e13]/90 border border-white/12 p-2">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9c9992] px-1 mb-1.5">
              Carte jouable
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => onChangeMap('ouarzazate')}
                className={`px-2.5 py-2 text-[11px] font-bold border text-left transition-colors ${
                  mapId === 'ouarzazate'
                    ? 'bg-[#e59a38]/20 border-[#e59a38] text-[#f3c47f]'
                    : 'bg-[#151821] border-white/10 text-[#b8b3aa] hover:text-white'
                }`}
              >
                <div className="truncate">Ouarzazate</div>
                <div className="text-[9px] font-normal opacity-80 truncate">Tabounte · Réel</div>
              </button>
              <button
                onClick={() => onChangeMap('leonida')}
                className={`px-2.5 py-2 text-[11px] font-bold border text-left transition-colors ${
                  mapId === 'leonida'
                    ? 'bg-[#ff3b9a]/22 border-[#ff3b9a] text-[#ff9bd0]'
                    : 'bg-[#151821] border-white/10 text-[#b8b3aa] hover:text-white'
                }`}
              >
                <div className="truncate">Leonida</div>
                <div className="text-[9px] font-normal opacity-80 truncate">Vice City · GTA 6</div>
              </button>
            </div>
          </div>

          <div className="text-right bg-[#0d0e13]/82 border border-white/10 px-4 py-3 w-full sm:w-auto">
            <div className={`text-[11px] font-semibold ${mapId === 'leonida' ? 'text-[#ff6ec7]' : 'text-[#e59a38]'}`}>
              {selectedSpec.category}
            </div>
            <div className="font-display text-2xl font-bold text-[#f3efe8] leading-tight">
              {selectedSpec.name}
            </div>
            <div className="text-xs text-[#b8b3aa] mt-1 tabular-nums">
              {selectedSpec.maxSpeedKmh} km/h · {selectedSpec.massKg} kg · {transmission === 'auto' ? 'Auto' : 'Manuel'}
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              onClick={onOpenMap}
              className="px-4 py-3.5 text-xs font-semibold bg-[#161820]/95 hover:bg-[#222531] text-[#f3efe8] border border-white/14 flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Map className={`w-4 h-4 ${mapId === 'leonida' ? 'text-[#00e5ff]' : 'text-[#e59a38]'}`} />
              Carte
            </button>
            <button
              onClick={onPlay}
              className="flex-1 sm:flex-none px-7 py-3.5 bg-[#e59a38] hover:bg-[#f0a947] text-[#0b0c10] font-display text-base font-bold tracking-wider flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              Prendre la route
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Unified Bottom Garage Customization Dock */}
      <div className="pointer-events-auto bg-[#0b0c10]/92 border-t border-white/12 px-5 md:px-8 py-3">
        {/* Dock Tab Row */}
        <div className="flex items-center justify-between gap-4 mb-2.5 overflow-x-auto">
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'vehicle', label: 'Véhicule', icon: Car },
                { id: 'paint', label: 'Peinture & Jantes', icon: Palette },
                { id: 'avatar', label: 'Tenue Avatar', icon: User },
                { id: 'settings', label: 'Réglages & Heure', icon: SlidersHorizontal },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = drawerTab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setDrawerTab(active ? 'none' : t.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#e59a38]/20 text-[#f3c47f] border-[#e59a38]/60'
                      : 'bg-white/5 text-[#b8b3aa] border-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
          <span className="hidden sm:inline text-[11px] text-[#8f8c85] whitespace-nowrap">
            Glissez pour faire pivoter le garage · Molette pour zoomer
          </span>
        </div>

        {/* Active Drawer Content */}
        {drawerTab === 'vehicle' && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
            {VEHICLE_LIST.map((v) => {
              const active = v.id === vehicle.vehicleId;
              return (
                <button
                  key={v.id}
                  onClick={() => onChangeVehicle({ ...vehicle, vehicleId: v.id })}
                  className={`text-left p-2.5 border transition-colors ${
                    active
                      ? 'bg-[#1f1912] border-[#e59a38]'
                      : 'bg-[#14161d] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#f3efe8] truncate">{v.name}</span>
                    <span className="text-[11px] font-mono text-[#e59a38] tabular-nums">{v.maxSpeedKmh}</span>
                  </div>
                  <div className="text-[11px] text-[#9c9992] mt-0.5 truncate">{v.category}</div>
                </button>
              );
            })}
          </div>
        )}

        {drawerTab === 'paint' && (
          <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
            <div>
              <div className="text-[11px] text-[#9c9992] mb-1.5">Teinte carrosserie</div>
              <div className="flex items-center gap-2">
                {PAINT_SWATCHES.map((sw) => (
                  <button
                    key={sw.hex}
                    onClick={() => onChangeVehicle({ ...vehicle, paintColor: sw.hex })}
                    title={sw.name}
                    className={`w-6 h-6 border transition-transform ${
                      vehicle.paintColor === sw.hex ? 'border-[#e59a38] scale-110' : 'border-white/25'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  />
                ))}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#9c9992] mb-1.5">Finition</div>
              <div className="flex gap-1.5">
                {(['metallic', 'satin', 'matte'] as PaintFinish[]).map((f) => (
                  <button
                    key={f}
                    onClick={() => onChangeVehicle({ ...vehicle, paintFinish: f })}
                    className={`px-2.5 py-1 text-xs border transition-colors ${
                      vehicle.paintFinish === f
                        ? 'bg-[#e59a38] text-[#0b0c10] border-[#e59a38] font-semibold'
                        : 'bg-white/5 text-[#d9d4cb] border-white/12'
                    }`}
                  >
                    {f === 'metallic' ? 'Métallisé' : f === 'satin' ? 'Satiné' : 'Mat'}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#9c9992] mb-1.5">Style de jantes</div>
              <div className="flex gap-1.5">
                {(['offroad', 'sport', 'classic', 'aero'] as RimStyle[]).map((r) => (
                  <button
                    key={r}
                    onClick={() => onChangeVehicle({ ...vehicle, rimStyle: r })}
                    className={`px-2.5 py-1 text-xs border transition-colors ${
                      vehicle.rimStyle === r
                        ? 'bg-[#e59a38] text-[#0b0c10] border-[#e59a38] font-semibold'
                        : 'bg-white/5 text-[#d9d4cb] border-white/12'
                    }`}
                  >
                    {r === 'offroad' ? 'Raid' : r === 'sport' ? 'Sport' : r === 'classic' ? 'Classique' : 'Aéro'}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#9c9992] mb-1.5">Couleur jantes</div>
              <div className="flex items-center gap-2">
                {RIM_COLORS.map((rc) => (
                  <button
                    key={rc.hex}
                    onClick={() => onChangeVehicle({ ...vehicle, rimColor: rc.hex })}
                    title={rc.name}
                    className={`w-6 h-6 border ${
                      vehicle.rimColor === rc.hex ? 'border-[#e59a38]' : 'border-white/25'
                    }`}
                    style={{ backgroundColor: rc.hex }}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        {drawerTab === 'avatar' && (
          <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
            <div>
              <div className="text-[11px] text-[#9c9992] mb-1.5">Veste</div>
              <div className="flex items-center gap-2">
                {JACKET_COLORS.map((j) => (
                  <button
                    key={j.hex}
                    onClick={() => onChangeAvatar({ ...avatar, jacketColor: j.hex })}
                    title={j.name}
                    className={`w-6 h-6 border ${avatar.jacketColor === j.hex ? 'border-[#e59a38]' : 'border-white/25'}`}
                    style={{ backgroundColor: j.hex }}
                  />
                ))}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#9c9992] mb-1.5">Coiffe</div>
              <div className="flex gap-1.5">
                {(
                  [
                    { id: 'cheche', label: 'Chèche' },
                    { id: 'cap', label: 'Casquette' },
                    { id: 'none', label: 'Sans' },
                  ] as { id: HeadwearType; label: string }[]
                ).map((hw) => (
                  <button
                    key={hw.id}
                    onClick={() => onChangeAvatar({ ...avatar, headwear: hw.id })}
                    className={`px-2.5 py-1 text-xs border transition-colors ${
                      avatar.headwear === hw.id
                        ? 'bg-[#e59a38] text-[#0b0c10] border-[#e59a38] font-semibold'
                        : 'bg-white/5 text-[#d9d4cb] border-white/12'
                    }`}
                  >
                    {hw.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#9c9992] mb-1.5">Couleur chèche / coiffe</div>
              <div className="flex items-center gap-2">
                {CHECHE_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    onClick={() => onChangeAvatar({ ...avatar, headwearColor: c.hex })}
                    title={c.name}
                    className={`w-6 h-6 border ${avatar.headwearColor === c.hex ? 'border-[#e59a38]' : 'border-white/25'}`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#9c9992] mb-1.5">Lunettes de soleil</div>
              <button
                onClick={() => onChangeAvatar({ ...avatar, sunglasses: !avatar.sunglasses })}
                className={`px-3 py-1 text-xs border transition-colors ${
                  avatar.sunglasses
                    ? 'bg-[#e59a38] text-[#0b0c10] border-[#e59a38] font-semibold'
                    : 'bg-white/5 text-[#d9d4cb] border-white/12'
                }`}
              >
                {avatar.sunglasses ? 'Portées' : 'Retirées'}
              </button>
            </div>
          </div>
        )}

        {drawerTab === 'settings' && (
          <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
            <div>
              <div className="text-[11px] text-[#9c9992] mb-1.5">Boîte de vitesses</div>
              <div className="flex gap-1.5">
                {(['auto', 'manual'] as TransmissionMode[]).map((m) => (
                  <button
                    key={m}
                    onClick={() => onChangeTransmission(m)}
                    className={`px-3 py-1 text-xs border transition-colors ${
                      transmission === m
                        ? 'bg-[#e59a38] text-[#0b0c10] border-[#e59a38] font-semibold'
                        : 'bg-white/5 text-[#d9d4cb] border-white/12'
                    }`}
                  >
                    {m === 'auto' ? 'Automatique' : 'Manuelle (Q / E)'}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex-1 min-w-[240px]">
              <div className="text-[11px] text-[#9c9992] mb-1.5">Heure de départ à Ouarzazate</div>
              <div className="flex flex-wrap items-center gap-1.5">
                {TIME_PRESETS.map((tp) => (
                  <button
                    key={tp.id}
                    onClick={() => onChangeTimeOfDay(tp.hour)}
                    className={`px-2.5 py-1 text-xs border transition-colors ${
                      Math.abs(timeOfDay - tp.hour) < 0.9
                        ? 'bg-[#e59a38] text-[#0b0c10] border-[#e59a38] font-semibold'
                        : 'bg-white/5 text-[#d9d4cb] border-white/12'
                    }`}
                  >
                    {tp.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
