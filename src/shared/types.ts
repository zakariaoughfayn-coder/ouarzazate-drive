export type VehicleId =
  | 'atlas_4x4'
  | 'maghreb_gt'
  | 'desert_pickup'
  | 'riad_sedan'
  | 'logan_berline'
  | 'sandero_citadine'
  | 'duster_suv'
  | 'kangoo_utilitaire';
export type RimStyle = 'sport' | 'offroad' | 'classic' | 'aero';
export type PaintFinish = 'metallic' | 'matte' | 'satin';
export type HeadwearType = 'none' | 'cheche' | 'cap';
export type TransmissionMode = 'auto' | 'manual';
export type CameraMode = 'chase' | 'orbit' | 'cockpit' | 'hood';
export type SurfaceType = 'asphalt' | 'bridge' | 'piste' | 'sand' | 'rock' | 'water';
export type BlinkerState = 'off' | 'left' | 'right' | 'hazard';
export type HeadlightMode = 'off' | 'low' | 'high';
export type MapId = 'ouarzazate' | 'leonida';

export interface VehicleConfig {
  vehicleId: VehicleId;
  paintColor: string;
  paintFinish: PaintFinish;
  rimStyle: RimStyle;
  rimColor: string;
  plateText: string;
}

export interface AvatarConfig {
  jacketColor: string;
  pantsColor: string;
  skinTone: string;
  headwear: HeadwearType;
  headwearColor: string;
  sunglasses: boolean;
}

export interface PlayerProfile {
  id: string;
  code: string;
  name: string;
  vehicle: VehicleConfig;
  avatar: AvatarConfig;
  status: 'lobby' | 'driving';
  zone: string;
  roomId: string;
  isHost: boolean;
  convoyCount: number;
  allowRequests: boolean;
}

export interface VehicleStatePacket {
  id: string;
  x: number;
  y: number;
  z: number;
  heading: number;
  pitch: number;
  roll: number;
  speed: number; // km/h
  steer: number; // -1..1
  wheelSpin: number;
  gear: number; // -1 R, 0 N, 1..6
  rpm: number;
  braking: boolean;
  blinker: BlinkerState;
  headlights: HeadlightMode;
  wipers: boolean;
  horn: boolean;
  surface: SurfaceType;
  drift: number;
  timestamp: number;
}

export type InviteKind = 'invite' | 'request';

export interface ConvoyInvite {
  id: string;
  kind: InviteKind; // 'invite' = sender invites receiver to sender's session; 'request' = sender asks to join receiver's session
  fromId: string;
  fromCode: string;
  fromName: string;
  fromVehicleId: VehicleId;
  fromPaintColor: string;
  toId: string;
  roomId: string;
  createdAt: number;
}

export interface ConvoyChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: number;
}

export interface LandmarkDef {
  id: string;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  heading: number;
  zoneType: 'city' | 'heritage' | 'cinema' | 'nature' | 'highway' | 'airport' | 'dam' | 'school' | 'beach' | 'bridge';
}

export interface HudTelemetry {
  speed: number;
  rpm: number;
  maxRpm: number;
  gear: number;
  transmission: TransmissionMode;
  absActive: boolean;
  handbrake: boolean;
  surface: SurfaceType;
  blinker: BlinkerState;
  headlights: HeadlightMode;
  wipers: boolean;
  zone: string;
  heading: number;
  x: number;
  z: number;
  timeOfDay: number;
  fuel: number;
  odometer: number;
  driftIntensity: number;
  playerName: string;
  mapId?: MapId;
}

export type ClientMessage =
  | {
      type: 'profile:init';
      name: string;
      vehicle: VehicleConfig;
      avatar: AvatarConfig;
      status: 'lobby' | 'driving';
      zone: string;
      allowRequests: boolean;
    }
  | {
      type: 'profile:update';
      name?: string;
      vehicle?: VehicleConfig;
      avatar?: AvatarConfig;
      status?: 'lobby' | 'driving';
      zone?: string;
      allowRequests?: boolean;
    }
  | { type: 'vehicle:state'; state: Omit<VehicleStatePacket, 'id' | 'timestamp'> }
  | { type: 'convoy:invite'; targetId?: string; targetCode?: string; kind: InviteKind }
  | { type: 'convoy:respond'; inviteId: string; accept: boolean }
  | { type: 'convoy:leave' }
  | { type: 'convoy:kick'; targetId: string }
  | { type: 'convoy:chat'; text: string }
  | { type: 'convoy:time_sync'; timeOfDay: number };

export type ServerMessage =
  | {
      type: 'session:welcome';
      selfId: string;
      selfCode: string;
      roomId: string;
      onlinePlayers: PlayerProfile[];
      convoyMembers: PlayerProfile[];
      pendingInvites: ConvoyInvite[];
      chatHistory: ConvoyChatMessage[];
    }
  | { type: 'directory:update'; players: PlayerProfile[] }
  | { type: 'convoy:update'; roomId: string; hostId: string; members: PlayerProfile[]; message?: string }
  | { type: 'convoy:invite_received'; invite: ConvoyInvite }
  | { type: 'convoy:invite_resolved'; inviteId: string; status: 'accepted' | 'declined' | 'expired'; message: string }
  | { type: 'convoy:chat_message'; message: ConvoyChatMessage }
  | { type: 'convoy:time_sync'; timeOfDay: number; fromName: string }
  | { type: 'vehicle:state'; state: VehicleStatePacket }
  | { type: 'vehicle:remove'; id: string }
  | { type: 'toast'; level: 'info' | 'success' | 'warning'; text: string };
