import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type {
  AvatarConfig,
  BlinkerState,
  CameraMode,
  HeadlightMode,
  HudTelemetry,
  MapId,
  PlayerProfile,
  TransmissionMode,
  VehicleConfig,
  VehicleStatePacket,
} from '../shared/types';
import { DrivingAudioEngine } from './audio';
import { VEHICLE_SPECS } from './constants';
import { buildMoroccanGarage, type GarageHandles } from './garageBuilder';
import { buildLeonidaWorld } from './leonidaWorldBuilder';
import {
  getActiveZoneName,
  getMapSpawn,
  sampleActiveGroundHeight,
  setActiveMap,
} from './mapContext';
import {
  createInitialPhysicsState,
  stepVehiclePhysics,
  type DrivingInput,
  type PhysicsState,
} from './physics';
import { createProceduralTextures, type ProceduralTexturePack } from './textures';
import { PedestrianManager } from './pedestrians';
import { TrafficManager } from './traffic';
import { buildAvatar, buildVehicle, type VehicleHandles } from './vehicleBuilder';
import { buildOuarzazateWorld, type WorldHandles } from './worldBuilder';

interface DustParticle {
  mesh: THREE.Sprite;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  baseScale: number;
}

interface RemoteCarEntry {
  id: string;
  name: string;
  configKey: string;
  handles: VehicleHandles;
  labelSprite: THREE.Sprite;
  target: VehicleStatePacket;
  curX: number;
  curY: number;
  curZ: number;
  curHeading: number;
  curPitch: number;
  curRoll: number;
  curSteer: number;
  curWheelSpin: number;
}

export interface EngineCallbacks {
  onTelemetry: (t: HudTelemetry) => void;
  onSendVehicleState: (state: Omit<VehicleStatePacket, 'id' | 'timestamp'>) => void;
  onWebGLContextLost?: () => void;
}

export interface TouchControls {
  throttle: number;
  brake: number;
  left: number;
  right: number;
  handbrake: boolean;
}

// Pre-allocated math helpers for zero GC in render loop
const _vec3 = new THREE.Vector3();
const _vec3b = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _fogColor = new THREE.Color();
const _dayFog = new THREE.Color(0xd2bda0);
const _sunsetFog = new THREE.Color(0xcf7b4c);
const _nightFog = new THREE.Color(0x0f1422);
const _sunColorDay = new THREE.Color(0xfff3de);
const _sunColorSunset = new THREE.Color(0xff944a);
const _moonColor = new THREE.Color(0x8aa8d8);
const _hemiSkyDay = new THREE.Color(0x98c2ed);
const _hemiSkySunset = new THREE.Color(0xf29f6a);
const _hemiSkyNight = new THREE.Color(0x1f2d4f);
const _hemiGroundDay = new THREE.Color(0xb07c50);
const _hemiGroundNight = new THREE.Color(0x1b1815);
const _leoDayFog = new THREE.Color(0x88cde8);
const _leoSunsetFog = new THREE.Color(0xd25c86);
const _leoNightFog = new THREE.Color(0x140d28);
const _leoSunSunset = new THREE.Color(0xff7aa8);
const _leoHemiSunset = new THREE.Color(0xff6eb4);
const _leoGround = new THREE.Color(0x2a1f3d);

function createNameLabelSprite(name: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(11, 12, 16, 0.82)';
  ctx.fillRect(8, 12, 240, 40);
  ctx.strokeStyle = 'rgba(229, 154, 56, 0.85)';
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 12, 240, 40);
  ctx.fillStyle = '#f3efe8';
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(name.slice(0, 18), 128, 40);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.8, 0.7, 1);
  sprite.renderOrder = 20;
  return sprite;
}

function angleLerp(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export class OuarzazateEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private isSoftwareGl: boolean;
  private audio = new DrivingAudioEngine();

  private textures: ProceduralTexturePack;
  private lobbyScene: THREE.Scene;
  private driveScene: THREE.Scene;
  private garage: GarageHandles;
  private world: WorldHandles;
  private camera: THREE.PerspectiveCamera;
  private mirrorCamera: THREE.PerspectiveCamera;
  private mirrorTarget: THREE.WebGLRenderTarget | null = null;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private desertEnvTex: THREE.Texture | null = null;
  private leonidaEnvTex: THREE.Texture | null = null;
  private garageEnvTex: THREE.Texture | null = null;
  private mirrorCanvasFallback: HTMLCanvasElement;
  private mirrorFallbackTex: THREE.CanvasTexture;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fillLight: THREE.DirectionalLight;

  private mapId: MapId = 'ouarzazate';
  private mode: 'lobby' | 'drive' = 'lobby';
  private cameraMode: CameraMode = 'chase';
  private transmission: TransmissionMode = 'auto';
  private headlights: HeadlightMode = 'low';
  private blinker: BlinkerState = 'off';
  private wipers = false;
  private horn = false;
  private timeOfDay = 17.7; // Golden desert sunset default!
  private autoDayCycle = true;
  private playerName = 'Pilote';
  private vehicleConfig: VehicleConfig;
  private avatarConfig: AvatarConfig;

  // Player objects
  private lobbyCar: VehicleHandles;
  private lobbyAvatar: ReturnType<typeof buildAvatar>;
  private driveCar: VehicleHandles;
  private physics: PhysicsState;

  // Remote convoy players, calm Moroccan AI traffic & neighborhood pedestrians
  private remoteCars = new Map<string, RemoteCarEntry>();
  private traffic: TrafficManager;
  private pedestrians: PedestrianManager;

  // Dust particle pool
  private dustPool: DustParticle[] = [];
  private dustCursor = 0;

  // Input state
  private keys = new Set<string>();
  private shiftUpQueue = false;
  private shiftDownQueue = false;
  private touch: TouchControls = { throttle: 0, brake: 0, left: 0, right: 0, handbrake: false };

  // Orbit camera control state (both garage turntable & free drive orbit)
  private isPointerDown = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private orbitYaw = 0.65;
  private orbitPitch = 0.2;
  private orbitDist = 7.4;
  private freeDriveYawOffset = 0;

  // Loop & timing
  private frameId = 0;
  private disposed = false;
  private lastTime = performance.now();
  private elapsed = 0;
  private lastTelemetryAt = 0;
  private lastNetworkAt = 0;
  private lastMirrorAt = 0;

  // Bound event listeners
  private onResizeBound: () => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerUpBound: () => void;
  private onWheelBound: (e: WheelEvent) => void;
  private onContextLostBound: (e: Event) => void;

  constructor(
    container: HTMLElement,
    initialVehicle: VehicleConfig,
    initialAvatar: AvatarConfig,
    initialName: string,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.vehicleConfig = { ...initialVehicle };
    this.avatarConfig = { ...initialAvatar };
    this.playerName = initialName;

    // Detect software WebGL strictly for rendering cost (never alter scene content/UI/logic)
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);

    // Zero-dependency procedural Studio RoomEnvironment for garage + custom Moroccan Desert PMREM for outdoor car reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const garageEnvTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.garageEnvTex = garageEnvTex;

    const envScene = new THREE.Scene();
    const envGeo = new THREE.SphereGeometry(20, 24, 16);
    const envMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vDir;
        void main() {
          float y = vDir.y;
          vec3 skyTop = vec3(0.22, 0.42, 0.78);
          vec3 horizon = vec3(1.05, 0.68, 0.42);
          vec3 ground = vec3(0.38, 0.24, 0.14);
          vec3 col = y >= 0.0
            ? mix(horizon, skyTop, pow(clamp(y, 0.0, 1.0), 0.65))
            : mix(horizon * 0.85, ground, pow(clamp(-y, 0.0, 1.0), 0.55));
          // Bright golden sun glint for crisp metallic body streaks
          float sunDot = max(dot(normalize(vDir), normalize(vec3(0.7, 0.28, -0.62))), 0.0);
          col += vec3(2.8, 2.0, 1.2) * pow(sunDot, 24.0);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    envScene.add(new THREE.Mesh(envGeo, envMat));
    const desertEnvTex = pmrem.fromScene(envScene, 0.02).texture;
    envGeo.dispose();
    envMat.dispose();

    // Tropical Golden Hour / Synthwave PMREM for glossy Leonida / Vice City reflections
    const leoScene = new THREE.Scene();
    const leoGeo = new THREE.SphereGeometry(20, 24, 16);
    const leoMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vDir;
        void main() {
          float y = vDir.y;
          vec3 skyTop = vec3(0.14, 0.16, 0.48);
          vec3 mid = vec3(0.95, 0.34, 0.64);
          vec3 horizon = vec3(1.15, 0.62, 0.32);
          vec3 ground = vec3(0.08, 0.34, 0.48);
          vec3 col = y >= 0.0
            ? mix(mix(horizon, mid, clamp(y * 2.2, 0.0, 1.0)), skyTop, pow(clamp(y, 0.0, 1.0), 0.72))
            : mix(horizon * 0.75, ground, pow(clamp(-y, 0.0, 1.0), 0.55));
          float sunDot = max(dot(normalize(vDir), normalize(vec3(0.8, 0.18, -0.35))), 0.0);
          col += vec3(3.0, 1.4, 2.0) * pow(sunDot, 18.0);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    leoScene.add(new THREE.Mesh(leoGeo, leoMat));
    this.leonidaEnvTex = pmrem.fromScene(leoScene, 0.02).texture;
    leoGeo.dispose();
    leoMat.dispose();
    pmrem.dispose();
    this.desertEnvTex = desertEnvTex;

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);

    // Scenes
    this.lobbyScene = new THREE.Scene();
    this.lobbyScene.background = new THREE.Color(0x161210);
    this.lobbyScene.fog = new THREE.Fog(0x181311, 16, 40);
    this.lobbyScene.environment = garageEnvTex;

    this.driveScene = new THREE.Scene();
    this.driveScene.background = new THREE.Color(0xd2bda0);
    this.driveScene.fog = new THREE.FogExp2(0xd2bda0, 0.0014);
    this.driveScene.environment = desertEnvTex;

    // Cameras
    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(58, aspect, 0.12, 3200);
    this.mirrorCamera = new THREE.PerspectiveCamera(55, 2.5, 0.4, 900);

    // Live rearview mirror target (GPU only; dynamic sky/horizon gradient fallback on software WebGL)
    this.mirrorCanvasFallback = document.createElement('canvas');
    this.mirrorCanvasFallback.width = 256;
    this.mirrorCanvasFallback.height = 96;
    this.mirrorFallbackTex = new THREE.CanvasTexture(this.mirrorCanvasFallback);
    this.mirrorFallbackTex.colorSpace = THREE.SRGBColorSpace;
    if (!this.isSoftwareGl) {
      this.mirrorTarget = new THREE.WebGLRenderTarget(256, 128, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
      });
    }

    // Outdoor Lighting Rig (Sun Directional + Hemisphere Sky/Desert + Soft Back Fill)
    this.sunLight = new THREE.DirectionalLight(0xffd2a0, 2.5);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.left = -95;
    this.sunLight.shadow.camera.right = 95;
    this.sunLight.shadow.camera.top = 95;
    this.sunLight.shadow.camera.bottom = -95;
    this.sunLight.shadow.camera.near = 4;
    this.sunLight.shadow.camera.far = 310;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.035;
    this.driveScene.add(this.sunLight);
    this.driveScene.add(this.sunLight.target);

    // Selective HDR Bloom composer for headlights, taillights, and Moroccan street lanterns (GPU only)
    if (!this.isSoftwareGl) {
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      const composer = new EffectComposer(this.renderer);
      composer.addPass(new RenderPass(this.driveScene, this.camera));
      const bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.34, 0.48, 1.08);
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloomPass;
    }

    this.hemiLight = new THREE.HemisphereLight(0xf2b580, 0xb07c50, 0.78);
    this.driveScene.add(this.hemiLight);

    this.fillLight = new THREE.DirectionalLight(0x8bb8e8, 0.48);
    this.fillLight.position.set(-40, 22, 40);
    this.driveScene.add(this.fillLight);

    // Build Garage + Open World
    this.garage = buildMoroccanGarage(this.textures);
    this.lobbyScene.add(this.garage.group);

    this.world = buildOuarzazateWorld(this.textures, this.isSoftwareGl);
    this.driveScene.add(this.world.group);

    // Build initial lobby car + avatar on turntable
    this.lobbyCar = buildVehicle(this.vehicleConfig, this.textures, false, this.isSoftwareGl);
    this.lobbyCar.root.position.set(0.35, 0.14, 0);
    this.lobbyCar.root.rotation.y = -0.45;
    this.garage.turntable.add(this.lobbyCar.root);

    this.lobbyAvatar = buildAvatar(this.avatarConfig);
    this.lobbyAvatar.group.position.set(-1.68, 0.14, 0.92);
    this.lobbyAvatar.group.rotation.y = 0.35;
    this.garage.turntable.add(this.lobbyAvatar.group);

    // Build player drive car & physics state on real OSM Rue du Lycée (Tabounte, Ouarzazate)
    this.driveCar = buildVehicle(this.vehicleConfig, this.textures, true, this.isSoftwareGl);
    this.driveCar.setMirrorTexture(this.mirrorTarget ? this.mirrorTarget.texture : this.mirrorFallbackTex);
    this.driveScene.add(this.driveCar.root);
    this.physics = createInitialPhysicsState(this.driveCar.spec, 54.9, -83.2, 0.11);

    // Calm Moroccan road traffic (Logan, Sandero, Duster, Kangoo & beige petits taxis)
    this.traffic = new TrafficManager(this.driveScene, this.textures, this.isSoftwareGl);

    // Peaceful neighborhood pedestrians & students with smart car avoidance
    this.pedestrians = new PedestrianManager(this.driveScene, this.isSoftwareGl);

    // Build desert dust particle pool (48 pooled sprites for zero GC)
    const dustMat = new THREE.SpriteMaterial({
      map: this.textures.dustSprite,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      color: 0xdca772,
    });
    for (let i = 0; i < 48; i++) {
      const sprite = new THREE.Sprite(dustMat.clone());
      sprite.visible = false;
      this.driveScene.add(sprite);
      this.dustPool.push({
        mesh: sprite,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 99,
        maxAge: 1.2,
        baseScale: 0.9,
      });
    }

    this.applyDayNightLighting(0);

    // Pre-compile shaders on real GPU so first switch to Ouarzazate is stutter-free
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.lobbyScene, this.camera);
    }

    // Bind events
    this.onResizeBound = () => this.handleResize();
    this.onKeyDownBound = (e) => this.handleKeyDown(e);
    this.onKeyUpBound = (e) => this.handleKeyUp(e);
    this.onPointerDownBound = (e) => {
      this.audio.unlock();
      this.isPointerDown = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    };
    this.onPointerMoveBound = (e) => {
      if (!this.isPointerDown) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      if (this.mode === 'lobby') {
        this.orbitYaw -= dx * 0.008;
        this.orbitPitch = Math.max(0.06, Math.min(0.65, this.orbitPitch + dy * 0.005));
      } else {
        this.freeDriveYawOffset -= dx * 0.0065;
        this.orbitPitch = Math.max(0.08, Math.min(0.55, this.orbitPitch + dy * 0.004));
      }
    };
    this.onPointerUpBound = () => {
      this.isPointerDown = false;
    };
    this.onWheelBound = (e) => {
      if (this.mode === 'lobby') {
        this.orbitDist = Math.max(4.6, Math.min(11.5, this.orbitDist + e.deltaY * 0.004));
      }
    };
    this.onContextLostBound = (e) => {
      e.preventDefault();
      this.callbacks.onWebGLContextLost?.();
    };

    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    this.renderer.domElement.addEventListener('wheel', this.onWheelBound, { passive: true });
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound);

    this.tick();
  }

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
    this.bloomPass?.resolution.set(w, h);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    this.audio.unlock();
    this.keys.add(e.code);

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }

    if (this.mode !== 'drive') return;

    switch (e.code) {
      case 'KeyC':
        this.cycleCamera();
        break;
      case 'KeyL':
        this.cycleHeadlights();
        break;
      case 'KeyK':
        this.headlights = this.headlights === 'high' ? 'low' : 'high';
        break;
      case 'KeyR':
        this.wipers = !this.wipers;
        break;
      case 'KeyT':
        this.transmission = this.transmission === 'auto' ? 'manual' : 'auto';
        break;
      case 'KeyE':
        this.shiftUpQueue = true;
        break;
      case 'KeyQ':
        this.shiftDownQueue = true;
        break;
      case 'KeyZ':
        this.blinker = this.blinker === 'left' ? 'off' : 'left';
        break;
      case 'KeyX':
        this.blinker = this.blinker === 'right' ? 'off' : 'right';
        break;
      case 'KeyB':
        this.blinker = this.blinker === 'hazard' ? 'off' : 'hazard';
        break;
      case 'KeyG':
        this.horn = true;
        break;
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
    if (e.code === 'KeyG') this.horn = false;
  }

  public setMode(mode: 'lobby' | 'drive'): void {
    this.mode = mode;
    this.freeDriveYawOffset = 0;
    if (mode === 'drive') {
      this.audio.unlock();
      if (!this.isSoftwareGl) {
        this.renderer.compile(this.driveScene, this.camera);
      }
    }
  }

  public getMap(): MapId {
    return this.mapId;
  }

  public getTrafficPositions(): { x: number; z: number }[] {
    return this.traffic.getPositions();
  }

  public setMap(nextMap: MapId): void {
    if (nextMap === this.mapId) return;
    this.mapId = nextMap;
    setActiveMap(nextMap);

    // Dispose previous world, traffic & pedestrians cleanly
    this.driveScene.remove(this.world.group);
    this.world.dispose();
    this.traffic.dispose();
    this.pedestrians.dispose();

    // Hide pooled dust particles
    for (const p of this.dustPool) {
      p.mesh.visible = false;
      p.age = 99;
    }

    // Build selected map world + traffic + pedestrians
    this.world =
      nextMap === 'leonida'
        ? buildLeonidaWorld(this.textures, this.isSoftwareGl)
        : buildOuarzazateWorld(this.textures, this.isSoftwareGl);
    this.driveScene.add(this.world.group);

    this.driveScene.environment =
      nextMap === 'leonida' ? this.leonidaEnvTex : this.desertEnvTex;

    this.traffic = new TrafficManager(
      this.driveScene,
      this.textures,
      this.isSoftwareGl,
      nextMap
    );
    this.pedestrians = new PedestrianManager(
      this.driveScene,
      this.isSoftwareGl,
      nextMap
    );

    // Set signature time of day (tropical golden hour sunset for Leonida, golden desert for Ouarzazate)
    this.timeOfDay = nextMap === 'leonida' ? 18.25 : 17.7;

    // Teleport cleanly to the active map spawn
    const sp = getMapSpawn(nextMap);
    this.teleportTo(sp.x, sp.z, sp.heading);
    this.applyDayNightLighting(0);

    if (this.mode === 'drive' && !this.isSoftwareGl) {
      this.renderer.compile(this.driveScene, this.camera);
    }
  }

  public setVehicleConfig(cfg: VehicleConfig): void {
    this.vehicleConfig = { ...cfg };
    // Rebuild lobby car
    this.garage.turntable.remove(this.lobbyCar.root);
    this.lobbyCar.dispose();
    this.lobbyCar = buildVehicle(this.vehicleConfig, this.textures, false, this.isSoftwareGl);
    this.lobbyCar.root.position.set(0.35, 0.14, 0);
    this.lobbyCar.root.rotation.y = -0.45;
    this.garage.turntable.add(this.lobbyCar.root);

    // Rebuild drive car keeping physics position
    this.driveScene.remove(this.driveCar.root);
    this.driveCar.dispose();
    this.driveCar = buildVehicle(this.vehicleConfig, this.textures, true, this.isSoftwareGl);
    this.driveCar.setMirrorTexture(this.mirrorTarget ? this.mirrorTarget.texture : this.mirrorFallbackTex);
    this.driveScene.add(this.driveCar.root);
  }

  public setAvatarConfig(cfg: AvatarConfig): void {
    this.avatarConfig = { ...cfg };
    this.garage.turntable.remove(this.lobbyAvatar.group);
    this.lobbyAvatar.dispose();
    this.lobbyAvatar = buildAvatar(this.avatarConfig);
    this.lobbyAvatar.group.position.set(-1.68, 0.14, 0.92);
    this.lobbyAvatar.group.rotation.y = 0.35;
    this.garage.turntable.add(this.lobbyAvatar.group);
  }

  public setPlayerName(name: string): void {
    this.playerName = name;
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    this.freeDriveYawOffset = 0;
  }

  public cycleCamera(): CameraMode {
    const order: CameraMode[] = ['chase', 'cockpit', 'hood', 'orbit'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    this.freeDriveYawOffset = 0;
    return this.cameraMode;
  }

  public cycleHeadlights(): HeadlightMode {
    const order: HeadlightMode[] = ['off', 'low', 'high'];
    this.headlights = order[(order.indexOf(this.headlights) + 1) % order.length];
    return this.headlights;
  }

  public setBlinker(state: BlinkerState): void {
    this.blinker = this.blinker === state ? 'off' : state;
  }

  public toggleWipers(): void {
    this.wipers = !this.wipers;
  }

  public setTransmission(mode: TransmissionMode): void {
    this.transmission = mode;
  }

  public setHorn(active: boolean): void {
    this.horn = active;
  }

  public setTimeOfDay(hour: number): void {
    this.timeOfDay = ((hour % 24) + 24) % 24;
  }

  public setAutoDayCycle(enabled: boolean): void {
    this.autoDayCycle = enabled;
  }

  public setMuted(muted: boolean): void {
    this.audio.setMuted(muted);
  }

  public playInviteChime(): void {
    this.audio.playInviteChime();
  }

  public setTouchControls(tc: Partial<TouchControls>): void {
    Object.assign(this.touch, tc);
  }

  public teleportTo(x: number, z: number, heading = Math.PI / 2): void {
    this.physics.x = x;
    this.physics.z = z;
    this.physics.y = sampleActiveGroundHeight(x, z);
    this.physics.heading = heading;
    this.physics.vx = 0;
    this.physics.vz = 0;
    this.physics.speedMs = 0;
    this.physics.speedKmh = 0;
    this.physics.pitch = 0;
    this.physics.roll = 0;
    this.physics.pitchVel = 0;
    this.physics.rollVel = 0;
    this.freeDriveYawOffset = 0;
  }

  public syncConvoyMembers(members: PlayerProfile[], selfId: string): void {
    const activeIds = new Set(members.filter((m) => m.id !== selfId).map((m) => m.id));
    for (const [id, entry] of this.remoteCars) {
      if (!activeIds.has(id)) {
        this.driveScene.remove(entry.handles.root);
        this.driveScene.remove(entry.labelSprite);
        entry.handles.dispose();
        (entry.labelSprite.material as THREE.SpriteMaterial).map?.dispose();
        entry.labelSprite.material.dispose();
        this.remoteCars.delete(id);
      }
    }
    for (const m of members) {
      if (m.id === selfId) continue;
      const key = `${m.vehicle.vehicleId}:${m.vehicle.paintColor}:${m.vehicle.paintFinish}:${m.vehicle.rimStyle}:${m.name}`;
      const existing = this.remoteCars.get(m.id);
      if (!existing) {
        const handles = buildVehicle(m.vehicle, this.textures, false, this.isSoftwareGl);
        const label = createNameLabelSprite(m.name);
        const spawnX = this.physics.x + 6 + this.remoteCars.size * 5;
        const spawnZ = this.physics.z + 4;
        const spawnY = sampleActiveGroundHeight(spawnX, spawnZ);
        handles.root.position.set(spawnX, spawnY, spawnZ);
        label.position.set(spawnX, spawnY + 3.0, spawnZ);
        this.driveScene.add(handles.root);
        this.driveScene.add(label);
        this.remoteCars.set(m.id, {
          id: m.id,
          name: m.name,
          configKey: key,
          handles,
          labelSprite: label,
          target: {
            id: m.id,
            x: spawnX,
            y: spawnY,
            z: spawnZ,
            heading: this.physics.heading,
            pitch: 0,
            roll: 0,
            speed: 0,
            steer: 0,
            wheelSpin: 0,
            gear: 1,
            rpm: 900,
            braking: false,
            blinker: 'off',
            headlights: 'low',
            wipers: false,
            horn: false,
            surface: 'asphalt',
            drift: 0,
            timestamp: Date.now(),
          },
          curX: spawnX,
          curY: spawnY,
          curZ: spawnZ,
          curHeading: this.physics.heading,
          curPitch: 0,
          curRoll: 0,
          curSteer: 0,
          curWheelSpin: 0,
        });
      } else if (existing.configKey !== key) {
        this.driveScene.remove(existing.handles.root);
        this.driveScene.remove(existing.labelSprite);
        existing.handles.dispose();
        (existing.labelSprite.material as THREE.SpriteMaterial).map?.dispose();
        existing.labelSprite.material.dispose();
        const handles = buildVehicle(m.vehicle, this.textures, false, this.isSoftwareGl);
        const label = createNameLabelSprite(m.name);
        this.driveScene.add(handles.root);
        this.driveScene.add(label);
        existing.handles = handles;
        existing.labelSprite = label;
        existing.configKey = key;
        existing.name = m.name;
      }
    }
  }

  public applyRemoteVehicleState(packet: VehicleStatePacket): void {
    const entry = this.remoteCars.get(packet.id);
    if (!entry) return;
    entry.target = packet;
  }

  public removeRemoteVehicle(id: string): void {
    const entry = this.remoteCars.get(id);
    if (!entry) return;
    this.driveScene.remove(entry.handles.root);
    this.driveScene.remove(entry.labelSprite);
    entry.handles.dispose();
    (entry.labelSprite.material as THREE.SpriteMaterial).map?.dispose();
    entry.labelSprite.material.dispose();
    this.remoteCars.delete(id);
  }

  public getRemotePositions(): { id: string; name: string; x: number; z: number; heading: number; color: string }[] {
    const out: { id: string; name: string; x: number; z: number; heading: number; color: string }[] = [];
    for (const entry of this.remoteCars.values()) {
      out.push({
        id: entry.id,
        name: entry.name,
        x: entry.curX,
        z: entry.curZ,
        heading: entry.curHeading,
        color: '#e59a38',
      });
    }
    return out;
  }

  public teleportToConvoyMember(id?: string): boolean {
    const entry = id ? this.remoteCars.get(id) : this.remoteCars.values().next().value;
    if (!entry) return false;
    const rx = Math.cos(entry.curHeading) * 5.2;
    const rz = -Math.sin(entry.curHeading) * 5.2;
    this.teleportTo(entry.curX + rx, entry.curZ + rz, entry.curHeading);
    return true;
  }

  private spawnDust(x: number, y: number, z: number, intensity: number, speedMs: number): void {
    const p = this.dustPool[this.dustCursor];
    this.dustCursor = (this.dustCursor + 1) % this.dustPool.length;
    p.age = 0;
    p.maxAge = 0.8 + Math.random() * 0.65;
    p.baseScale = 0.65 + intensity * 1.15;
    p.mesh.position.set(x + (Math.random() - 0.5) * 0.35, y + 0.25, z + (Math.random() - 0.5) * 0.35);
    p.vx = (Math.random() - 0.5) * 1.6;
    p.vy = 0.8 + Math.abs(speedMs) * 0.06;
    p.vz = (Math.random() - 0.5) * 1.6;
    p.mesh.visible = true;
  }

  private updateDust(dt: number): void {
    for (let i = 0; i < this.dustPool.length; i++) {
      const p = this.dustPool[i];
      if (!p.mesh.visible) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.mesh.visible = false;
        continue;
      }
      const t = p.age / p.maxAge;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const scale = p.baseScale * (1 + t * 2.8);
      p.mesh.scale.set(scale, scale, 1);
      (p.mesh.material as THREE.SpriteMaterial).opacity = (1 - t) * 0.42;
    }
  }

  private applyDayNightLighting(dt: number): number {
    if (this.autoDayCycle && this.mode === 'drive') {
      this.timeOfDay = (this.timeOfDay + dt * 0.045) % 24;
    }
    // Solar angle: 6:00 sunrise (0), 12:00 zenith (PI/2), 18:00 sunset (PI)
    const sunAngle = ((this.timeOfDay - 6) / 12) * Math.PI;
    const sunY = Math.sin(sunAngle);
    const sunX = Math.cos(sunAngle) * 0.92;
    const sunZ = -0.45;

    const dayFactor = THREE.MathUtils.clamp((sunY + 0.08) / 0.55, 0, 1);
    const sunsetFactor = THREE.MathUtils.clamp(1 - Math.abs(sunY - 0.08) / 0.28, 0, 1);
    const nightFactor = THREE.MathUtils.clamp(1 - (sunY + 0.14) / 0.26, 0, 1);

    this.world.skyUniforms.uSunDir.value.set(sunX, sunY, sunZ).normalize();
    this.world.skyUniforms.uDayFactor.value = dayFactor;
    this.world.skyUniforms.uSunsetFactor.value = sunsetFactor;
    this.world.updateNightFactor(nightFactor, this.elapsed);

    // Move sun directional light & tight shadow frustum around player vehicle
    const lightDirY = sunY > -0.05 ? Math.max(0.14, sunY) : 0.45;
    const lightDirX = sunY > -0.05 ? sunX : -sunX * 0.6;
    this.sunLight.position.set(
      this.physics.x + lightDirX * 110,
      this.physics.y + lightDirY * 110,
      this.physics.z + sunZ * 90
    );
    this.sunLight.target.position.set(this.physics.x, this.physics.y, this.physics.z);

    const isLeo = this.mapId === 'leonida';
    if (sunY > -0.05) {
      this.sunLight.color
        .copy(_sunColorDay)
        .lerp(isLeo ? _leoSunSunset : _sunColorSunset, sunsetFactor * 0.92);
      this.sunLight.intensity = (isLeo ? 0.85 : 0.65) + dayFactor * 2.1;
    } else {
      this.sunLight.color.copy(_moonColor);
      this.sunLight.intensity = isLeo ? 0.62 : 0.48;
    }

    // Warm/cool hemisphere fill (tropical coral-violet for Leonida!)
    this.hemiLight.color
      .copy(_hemiSkyNight)
      .lerp(_hemiSkyDay, dayFactor)
      .lerp(isLeo ? _leoHemiSunset : _hemiSkySunset, sunsetFactor * (isLeo ? 0.82 : 0.65));
    this.hemiLight.groundColor
      .copy(isLeo ? _leoGround : _hemiGroundNight)
      .lerp(isLeo ? _leoGround : _hemiGroundDay, dayFactor);
    this.hemiLight.intensity = isLeo
      ? 0.44 + dayFactor * 0.52 + sunsetFactor * 0.25
      : 0.28 + dayFactor * 0.56 + sunsetFactor * 0.12;

    // Horizon-matched atmospheric fog
    _fogColor
      .copy(isLeo ? _leoNightFog : _nightFog)
      .lerp(isLeo ? _leoDayFog : _dayFog, dayFactor)
      .lerp(isLeo ? _leoSunsetFog : _sunsetFog, sunsetFactor * (isLeo ? 0.82 : 0.85));
    (this.driveScene.fog as THREE.FogExp2).color.copy(_fogColor);
    (this.driveScene.fog as THREE.FogExp2).density = isLeo
      ? 0.00072 + sunsetFactor * 0.00028
      : 0.00125 + sunsetFactor * 0.00045 + nightFactor * 0.00035;
    this.driveScene.background = _fogColor;

    if (this.bloomPass) {
      this.bloomPass.strength = isLeo ? 0.44 : 0.34;
    }

    // Update fallback mirror canvas gradient for software WebGL
    if (!this.mirrorTarget) {
      const mctx = this.mirrorCanvasFallback.getContext('2d')!;
      const g = mctx.createLinearGradient(0, 0, 0, 96);
      g.addColorStop(0, nightFactor > 0.5 ? '#10182a' : sunsetFactor > 0.4 ? '#df7f46' : '#6c9bd2');
      g.addColorStop(0.55, `#${_fogColor.getHexString()}`);
      g.addColorStop(0.56, '#38383c');
      g.addColorStop(1, '#202124');
      mctx.fillStyle = g;
      mctx.fillRect(0, 0, 256, 96);
      this.mirrorFallbackTex.needsUpdate = true;
    }

    return sunY;
  }

  private renderRearviewMirror(now: number): void {
    if (!this.mirrorTarget || this.cameraMode !== 'cockpit') return;
    if (now - this.lastMirrorAt < 50) return; // ~20Hz keeps framerate silky!
    this.lastMirrorAt = now;

    const fwdX = -Math.sin(this.physics.heading);
    const fwdZ = -Math.cos(this.physics.heading);
    this.mirrorCamera.position.set(
      this.physics.x - fwdX * 1.4,
      this.physics.y + 1.55,
      this.physics.z - fwdZ * 1.4
    );
    _vec3.set(this.physics.x - fwdX * 45, this.physics.y + 1.1, this.physics.z - fwdZ * 45);
    this.mirrorCamera.lookAt(_vec3);

    this.driveCar.root.visible = false;
    this.renderer.setRenderTarget(this.mirrorTarget);
    this.renderer.render(this.driveScene, this.mirrorCamera);
    this.renderer.setRenderTarget(null);
    this.driveCar.root.visible = true;
  }

  private updateCamera(dt: number): void {
    const spec = this.driveCar.spec;
    const fwdX = -Math.sin(this.physics.heading);
    const fwdZ = -Math.cos(this.physics.heading);
    const rightX = Math.cos(this.physics.heading);
    const rightZ = -Math.sin(this.physics.heading);

    if (this.cameraMode === 'cockpit') {
      // Exact driver eye position inside sculpted cockpit
      const eyeX = this.physics.x + rightX * spec.cockpitEyeX + fwdX * -spec.cockpitEyeZ;
      const eyeZ = this.physics.z + rightZ * spec.cockpitEyeX + fwdZ * -spec.cockpitEyeZ;
      const eyeY = this.physics.y + spec.cockpitEyeY;
      this.camera.position.set(eyeX, eyeY, eyeZ);

      const lookYaw = this.physics.heading + this.freeDriveYawOffset * 0.65;
      _camTarget.set(
        eyeX - Math.sin(lookYaw) * 28,
        eyeY - 1.35 + this.physics.pitch * 18,
        eyeZ - Math.cos(lookYaw) * 28
      );
      this.camera.lookAt(_camTarget);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 64, 5, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    if (this.cameraMode === 'hood') {
      const hx = this.physics.x + fwdX * 0.85;
      const hz = this.physics.z + fwdZ * 0.85;
      const hy = this.physics.y + spec.rideHeight + spec.bodyHeight + 0.36;
      this.camera.position.set(hx, hy, hz);
      _camTarget.set(hx + fwdX * 36, hy - 1.2, hz + fwdZ * 36);
      this.camera.lookAt(_camTarget);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 62 + Math.min(10, Math.abs(this.physics.speedKmh) * 0.05), 5, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    // Chase / Free Orbit third-person view with silky exponential damping & FOV speed widening
    const camYaw = this.cameraMode === 'orbit' ? this.physics.heading + this.freeDriveYawOffset : this.physics.heading + this.freeDriveYawOffset * 0.85;
    if (!this.isPointerDown && this.cameraMode === 'chase') {
      this.freeDriveYawOffset = THREE.MathUtils.damp(this.freeDriveYawOffset, 0, 2.2, dt);
    }
    const dist = this.cameraMode === 'orbit' ? 9.2 : 7.8 + Math.min(2.2, Math.abs(this.physics.speedKmh) * 0.012);
    const height = this.cameraMode === 'orbit' ? 3.2 + this.orbitPitch * 6.5 : 2.95 + Math.abs(this.physics.speedKmh) * 0.004;

    _desiredCamPos.set(
      this.physics.x + Math.sin(camYaw) * dist,
      this.physics.y + height,
      this.physics.z + Math.cos(camYaw) * dist
    );
    const groundAtCam = sampleActiveGroundHeight(_desiredCamPos.x, _desiredCamPos.z);
    if (_desiredCamPos.y < groundAtCam + 1.1) _desiredCamPos.y = groundAtCam + 1.1;

    this.camera.position.lerp(_desiredCamPos, 1 - Math.exp(-8.2 * dt));
    if (this.physics.lastImpactIntensity > 0.04) {
      const shake = this.physics.lastImpactIntensity * 0.22;
      this.camera.position.x += (Math.random() - 0.5) * shake;
      this.camera.position.y += (Math.random() - 0.5) * shake * 0.6;
      this.camera.position.z += (Math.random() - 0.5) * shake;
    }
    _camTarget.set(
      this.physics.x + fwdX * 4.5,
      this.physics.y + 1.35,
      this.physics.z + fwdZ * 4.5
    );
    this.camera.lookAt(_camTarget);

    const targetFov = 58 + Math.min(14, Math.abs(this.physics.speedKmh) * 0.065);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4.5, dt);
    this.camera.updateProjectionMatrix();
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    if (this.mode === 'lobby') {
      if (!this.isPointerDown) {
        this.garage.turntable.rotation.y += dt * 0.14;
      }
      this.lobbyAvatar.updateIdle(this.elapsed);
      this.lobbyCar.updateVisuals({
        steer: 0.18,
        wheelSpin: 0,
        pitch: 0,
        roll: 0,
        speedKmh: 0,
        rpm: 800,
        gear: 0,
        braking: false,
        blinker: 'off',
        headlights: 'low',
        wipers: false,
        time: this.elapsed,
        isCockpit: false,
        sunY: -0.2,
      });

      const cx = Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;
      const cz = Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;
      const cy = 1.2 + Math.sin(this.orbitPitch) * this.orbitDist * 0.85;
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(0, 1.05, 0);
      this.camera.fov = 44;
      this.camera.updateProjectionMatrix();

      this.audio.update({
        active: false,
        spec: this.driveCar.spec,
        rpm: 800,
        throttle: 0,
        speedKmh: 0,
        drift: 0,
        surface: 'asphalt',
        isCockpit: false,
        horn: false,
        blinkerOn: false,
        blinkerActive: false,
        wipers: false,
        justShifted: false,
        time: this.elapsed,
      });

      this.renderer.render(this.lobbyScene, this.camera);
    } else {
      // Combine keyboard (AZERTY ZQSD + QWERTY WASD + Arrows) & touch controls
      const throttle = Math.max(
        this.touch.throttle,
        this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0
      );
      const brake = Math.max(
        this.touch.brake,
        this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0
      );
      const steerLeft = Math.max(
        this.touch.left,
        this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0
      );
      const steerRight = Math.max(
        this.touch.right,
        this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0
      );
      const handbrake = this.touch.handbrake || this.keys.has('Space');

      const input: DrivingInput = {
        throttle,
        brake,
        steerLeft,
        steerRight,
        handbrake,
        shiftUpRequested: this.shiftUpQueue,
        shiftDownRequested: this.shiftDownQueue,
      };
      this.shiftUpQueue = false;
      this.shiftDownQueue = false;

      stepVehiclePhysics(
        this.physics,
        this.driveCar.spec,
        input,
        this.transmission,
        this.world.colliders,
        dt
      );

      const sunY = this.applyDayNightLighting(dt);

      // Keep sky dome centered on camera
      this.world.skyMesh.position.set(this.physics.x, 0, this.physics.z);

      // Update player vehicle transforms & visuals
      this.driveCar.root.position.set(this.physics.x, this.physics.y, this.physics.z);
      this.driveCar.root.rotation.y = this.physics.heading;
      this.driveCar.updateVisuals({
        steer: this.physics.steerAngle,
        wheelSpin: this.physics.wheelSpin,
        pitch: this.physics.pitch,
        roll: this.physics.roll,
        speedKmh: this.physics.speedKmh,
        rpm: this.physics.rpm,
        gear: this.physics.gear,
        braking: brake > 0.1 || handbrake,
        blinker: this.blinker,
        headlights: this.headlights,
        wipers: this.wipers,
        time: this.elapsed,
        isCockpit: this.cameraMode === 'cockpit',
        sunY,
      });

      // Spawn dust particles off rear wheels on sand / piste / drift
      const rearOffroad =
        this.physics.surface === 'sand' ||
        this.physics.surface === 'piste' ||
        this.physics.surface === 'rock';
      if (Math.abs(this.physics.speedKmh) > 10 && (rearOffroad || this.physics.driftIntensity > 0.45)) {
        if (Math.random() < (rearOffroad ? 0.85 : 0.4)) {
          const rightX = Math.cos(this.physics.heading);
          const rightZ = -Math.sin(this.physics.heading);
          const fwdX = -Math.sin(this.physics.heading);
          const fwdZ = -Math.cos(this.physics.heading);
          const side = Math.random() > 0.5 ? 1 : -1;
          const wx = this.physics.x + rightX * side * 0.88 - fwdX * 1.45;
          const wz = this.physics.z + rightZ * side * 0.88 - fwdZ * 1.45;
          this.spawnDust(wx, this.physics.y, wz, this.physics.driftIntensity + (rearOffroad ? 0.45 : 0), this.physics.speedMs);
        }
      }
      this.updateDust(dt);

      // Update calm Moroccan civilian road traffic & neighborhood pedestrians
      this.traffic.update(dt, this.elapsed, this.physics.x, this.physics.z, sunY);
      this.pedestrians.update(dt, this.elapsed, this.physics.x, this.physics.z, this.physics.speedKmh);

      // Interpolate remote convoy vehicles smoothly
      const interp = 1 - Math.exp(-10 * dt);
      for (const entry of this.remoteCars.values()) {
        entry.curX = THREE.MathUtils.lerp(entry.curX, entry.target.x, interp);
        entry.curY = THREE.MathUtils.lerp(entry.curY, entry.target.y, interp);
        entry.curZ = THREE.MathUtils.lerp(entry.curZ, entry.target.z, interp);
        entry.curHeading = angleLerp(entry.curHeading, entry.target.heading, interp);
        entry.curPitch = THREE.MathUtils.lerp(entry.curPitch, entry.target.pitch, interp);
        entry.curRoll = THREE.MathUtils.lerp(entry.curRoll, entry.target.roll, interp);
        entry.curSteer = THREE.MathUtils.lerp(entry.curSteer, entry.target.steer, interp);
        entry.curWheelSpin += (entry.target.speed / 3.6 / entry.handles.spec.wheelRadius) * dt;

        entry.handles.root.position.set(entry.curX, entry.curY, entry.curZ);
        entry.handles.root.rotation.y = entry.curHeading;
        entry.handles.updateVisuals({
          steer: entry.curSteer,
          wheelSpin: entry.curWheelSpin,
          pitch: entry.curPitch,
          roll: entry.curRoll,
          speedKmh: entry.target.speed,
          rpm: entry.target.rpm,
          gear: entry.target.gear,
          braking: entry.target.braking,
          blinker: entry.target.blinker,
          headlights: entry.target.headlights,
          wipers: entry.target.wipers,
          time: this.elapsed,
          isCockpit: false,
          sunY,
        });
        _vec3b.set(entry.curX, entry.curY + 3.05, entry.curZ);
        entry.labelSprite.position.copy(_vec3b);
      }

      // Render mirror & main camera
      this.renderRearviewMirror(now);
      this.updateCamera(dt);

      // Update Web Audio engine
      this.audio.update({
        active: true,
        spec: this.driveCar.spec,
        rpm: this.physics.rpm,
        throttle,
        speedKmh: this.physics.speedKmh,
        drift: this.physics.driftIntensity,
        surface: this.physics.surface,
        isCockpit: this.cameraMode === 'cockpit',
        horn: this.horn,
        blinkerOn: Math.floor(this.elapsed * 3.0) % 2 === 0,
        blinkerActive: this.blinker !== 'off',
        wipers: this.wipers,
        justShifted: this.physics.justShifted,
        time: this.elapsed,
      });

      if (this.composer) {
        this.composer.render();
      } else {
        this.renderer.render(this.driveScene, this.camera);
      }

      // Broadcast telemetry to React HUD at ~15Hz
      if (now - this.lastTelemetryAt > 66) {
        this.lastTelemetryAt = now;
        this.callbacks.onTelemetry({
          speed: Math.abs(this.physics.speedKmh),
          rpm: this.physics.rpm,
          maxRpm: this.driveCar.spec.maxRpm,
          gear: this.physics.gear,
          transmission: this.transmission,
          absActive: this.physics.absActive,
          handbrake,
          surface: this.physics.surface,
          blinker: this.blinker,
          headlights: this.headlights,
          wipers: this.wipers,
          zone: getActiveZoneName(this.physics.x, this.physics.z),
          heading: this.physics.heading,
          x: this.physics.x,
          z: this.physics.z,
          timeOfDay: this.timeOfDay,
          fuel: this.physics.fuel,
          odometer: this.physics.odometerKm,
          driftIntensity: this.physics.driftIntensity,
          playerName: this.playerName,
          mapId: this.mapId,
        });
      }

      // Broadcast vehicle state to accepted convoy room at ~18Hz
      if (now - this.lastNetworkAt > 56 && this.remoteCars.size > 0) {
        this.lastNetworkAt = now;
        this.callbacks.onSendVehicleState({
          x: this.physics.x,
          y: this.physics.y,
          z: this.physics.z,
          heading: this.physics.heading,
          pitch: this.physics.pitch,
          roll: this.physics.roll,
          speed: this.physics.speedKmh,
          steer: this.physics.steerAngle,
          wheelSpin: this.physics.wheelSpin,
          gear: this.physics.gear,
          rpm: this.physics.rpm,
          braking: brake > 0.1 || handbrake,
          blinker: this.blinker,
          headlights: this.headlights,
          wipers: this.wipers,
          horn: this.horn,
          surface: this.physics.surface,
          drift: this.physics.driftIntensity,
        });
      }
    }

    // Pace continuous loop safely on software WebGL via fenceSync + afterDraw
    if (this.isSoftwareGl) {
      this.scheduleSoftwareFrame();
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private scheduleSoftwareFrame(): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(this.tick, 90);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 8);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(this.tick, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 8);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    this.renderer.domElement.removeEventListener('wheel', this.onWheelBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound);

    this.audio.dispose();
    this.lobbyCar.dispose();
    this.lobbyAvatar.dispose();
    this.driveCar.dispose();
    for (const entry of this.remoteCars.values()) {
      entry.handles.dispose();
      (entry.labelSprite.material as THREE.SpriteMaterial).map?.dispose();
      entry.labelSprite.material.dispose();
    }
    this.remoteCars.clear();
    this.traffic.dispose();
    this.pedestrians.dispose();
    this.garage.dispose();
    this.world.dispose();
    this.textures.dispose();
    this.desertEnvTex?.dispose();
    this.leonidaEnvTex?.dispose();
    this.garageEnvTex?.dispose();
    this.composer?.dispose();
    this.mirrorTarget?.dispose();
    this.mirrorFallbackTex.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
