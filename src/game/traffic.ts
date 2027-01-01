import * as THREE from 'three';
import type { MapId, VehicleConfig } from '../shared/types';
import { sampleActiveGroundHeight } from './mapContext';
import { samplePolyline } from './terrain';
import type { ProceduralTexturePack } from './textures';
import { buildVehicle, type VehicleHandles } from './vehicleBuilder';

interface TrafficCar {
  handles: VehicleHandles | null;
  busRoot?: THREE.Group;
  busWheels?: THREE.Mesh[];
  wheelRadius: number;
  samples: { x: number; z: number; tx: number; tz: number }[];
  segIdx: number;
  segDist: number;
  direction: 1 | -1;
  laneOffset: number;
  baseSpeedMs: number;
  speedMs: number;
  wheelSpin: number;
  x: number;
  z: number;
  heading: number;
  braking: boolean;
}

export interface TrafficMiniPos {
  x: number;
  z: number;
}

interface TrafficBlueprint {
  points: [number, number][];
  laneOffset: number;
  speedKmh: number;
  startFrac: number;
  direction: 1 | -1;
  isTaxi?: boolean;
  isBus?: boolean;
  busColor?: number;
  config: VehicleConfig;
}

function createTaxiSignTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f4c430';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#1f2328';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 88);
  ctx.fillStyle = '#181a1f';
  ctx.font = '800 54px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TAXI', 128, 52);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const TRAFFIC_BLUEPRINTS: TrafficBlueprint[] = [
  // RN9 Asphalt Primary — Eastbound (real OSM way 1210111640)
  {
    points: [
      [-151.6, -443.9],
      [-13.9, -393.2],
      [17.6, -381.4],
      [40.8, -373.0],
      [68.4, -360.9],
      [111.2, -336.1],
      [150.8, -307.1],
      [172.1, -288.9],
      [319.0, -155.8],
    ],
    laneOffset: 2.3,
    speedKmh: 46,
    startFrac: 0.35,
    direction: 1,
    config: {
      vehicleId: 'logan_berline',
      paintColor: '#e8e6e1',
      paintFinish: 'metallic',
      rimStyle: 'classic',
      rimColor: '#9aa0a8',
      plateText: '24189 | أ | 45',
    },
  },
  // RN9 Asphalt Primary — Westbound
  {
    points: [
      [-151.6, -443.9],
      [-13.9, -393.2],
      [17.6, -381.4],
      [40.8, -373.0],
      [68.4, -360.9],
      [111.2, -336.1],
      [150.8, -307.1],
      [172.1, -288.9],
      [319.0, -155.8],
    ],
    laneOffset: 2.3,
    speedKmh: 48,
    startFrac: 0.72,
    direction: -1,
    config: {
      vehicleId: 'duster_suv',
      paintColor: '#4c545e',
      paintFinish: 'metallic',
      rimStyle: 'offroad',
      rimColor: '#c5ccd4',
      plateText: '58310 | ب | 45',
    },
  },
  // Ouarzazate Beige Petit Taxi #1 — Rue du Lycée (real OSM way 707048739)
  {
    points: [
      [58.8, -3.95],
      [61.3, -20.3],
      [55.0, -83.2],
      [48.2, -143.8],
      [40.6, -211.3],
      [35.2, -259.5],
      [31.8, -376.5],
    ],
    laneOffset: 1.5,
    speedKmh: 24,
    startFrac: 0.45,
    direction: -1,
    isTaxi: true,
    config: {
      vehicleId: 'logan_berline',
      paintColor: '#e4cf9f',
      paintFinish: 'satin',
      rimStyle: 'classic',
      rimColor: '#9aa0a8',
      plateText: '10421 | ب | 45',
    },
  },
  // Ouarzazate Beige Petit Taxi #2 — South wall of Lycée (real OSM way 707237243)
  {
    points: [
      [81.7, -8.0],
      [125.7, -22.2],
      [208.5, -55.9],
      [306.4, -92.1],
      [340.0, -98.2],
      [366.9, -105.2],
    ],
    laneOffset: 1.4,
    speedKmh: 24,
    startFrac: 0.28,
    direction: 1,
    isTaxi: true,
    config: {
      vehicleId: 'sandero_citadine',
      paintColor: '#e6d2aa',
      paintFinish: 'metallic',
      rimStyle: 'classic',
      rimColor: '#8d949e',
      plateText: '33812 | أ | 45',
    },
  },
  // Kangoo utility van cruising RN9
  {
    points: [
      [-151.6, -443.9],
      [-13.9, -393.2],
      [17.6, -381.4],
      [40.8, -373.0],
      [111.2, -336.1],
      [172.1, -288.9],
      [319.0, -155.8],
    ],
    laneOffset: 2.3,
    speedKmh: 40,
    startFrac: 0.52,
    direction: 1,
    config: {
      vehicleId: 'kangoo_utilitaire',
      paintColor: '#f2f0eb',
      paintFinish: 'satin',
      rimStyle: 'classic',
      rimColor: '#7a808a',
      plateText: '77412 | ه | 45',
    },
  },
  // Ouarzazate Beige Petit Taxi #3 — Tertiary asphalt road east (real OSM way 1210801054)
  {
    points: [
      [299.0, -481.2],
      [330.0, -340.0],
      [355.0, -230.0],
      [391.9, -76.2],
    ],
    laneOffset: 1.8,
    speedKmh: 36,
    startFrac: 0.45,
    direction: 1,
    isTaxi: true,
    config: {
      vehicleId: 'logan_berline',
      paintColor: '#e2cca0',
      paintFinish: 'satin',
      rimStyle: 'classic',
      rimColor: '#8d949e',
      plateText: '45089 | د | 45',
    },
  },
];

const LEONIDA_TRAFFIC_BLUEPRINTS: TrafficBlueprint[] = [
  // Ocean Drive — Northbound sports coupe (pink neon!)
  {
    points: [[118, 285], [118, 120], [118, -60], [118, -240], [118, -355]],
    laneOffset: 3.1,
    speedKmh: 52,
    startFrac: 0.25,
    direction: 1,
    config: { vehicleId: 'maghreb_gt', paintColor: '#ff3b9a', paintFinish: 'metallic', rimStyle: 'sport', rimColor: '#e8ecf2', plateText: 'VICE · 01' },
  },
  // Ocean Drive — Southbound GT cyan
  {
    points: [[118, 285], [118, 120], [118, -60], [118, -240], [118, -355]],
    laneOffset: -3.1,
    speedKmh: 48,
    startFrac: 0.72,
    direction: -1,
    config: { vehicleId: 'maghreb_gt', paintColor: '#00d9ff', paintFinish: 'metallic', rimStyle: 'sport', rimColor: '#1a1d24', plateText: 'MIA · 86' },
  },
  // Ocean Drive — Sunset orange SUV
  {
    points: [[118, 285], [118, 120], [118, -60], [118, -240], [118, -355]],
    laneOffset: 3.1,
    speedKmh: 40,
    startFrac: 0.62,
    direction: 1,
    config: { vehicleId: 'atlas_4x4', paintColor: '#ff7b29', paintFinish: 'metallic', rimStyle: 'aero', rimColor: '#d0d7e0', plateText: 'LEO · 42' },
  },
  // Ocean Drive — Pearl white City Bus!
  {
    points: [[118, 285], [118, 120], [118, -60], [118, -240], [118, -355]],
    laneOffset: -3.2,
    speedKmh: 34,
    startFrac: 0.42,
    direction: -1,
    isBus: true,
    busColor: 0x00b4d8,
    config: { vehicleId: 'riad_sedan', paintColor: '#00b4d8', paintFinish: 'satin', rimStyle: 'classic', rimColor: '#1e222a', plateText: 'BUS · 04' },
  },
  // Collins Boulevard — Northbound GT yellow
  {
    points: [[62, 285], [62, 40], [62, -250], [62, -355]],
    laneOffset: 3.8,
    speedKmh: 58,
    startFrac: 0.18,
    direction: 1,
    config: { vehicleId: 'maghreb_gt', paintColor: '#ffd166', paintFinish: 'metallic', rimStyle: 'sport', rimColor: '#1a1d24', plateText: 'SUN · 99' },
  },
  // Collins Boulevard — Southbound sedan
  {
    points: [[62, 285], [62, 40], [62, -250], [62, -355]],
    laneOffset: -3.8,
    speedKmh: 54,
    startFrac: 0.66,
    direction: -1,
    config: { vehicleId: 'riad_sedan', paintColor: '#f5f2eb', paintFinish: 'metallic', rimStyle: 'aero', rimColor: '#c5ccd4', plateText: 'KEY · 21' },
  },
  // Vice Causeway North Bridge — Westbound SUV
  {
    points: [[62, -250], [34, -250], [-40, -250], [-126, -250], [-172, -250]],
    laneOffset: 3.4,
    speedKmh: 62,
    startFrac: 0.35,
    direction: 1,
    config: { vehicleId: 'duster_suv', paintColor: '#b565f2', paintFinish: 'metallic', rimStyle: 'offroad', rimColor: '#dce3ec', plateText: 'BAY · 77' },
  },
  // Vice Causeway North Bridge — Eastbound sports car
  {
    points: [[62, -250], [34, -250], [-40, -250], [-126, -250], [-172, -250]],
    laneOffset: -3.4,
    speedKmh: 66,
    startFrac: 0.78,
    direction: -1,
    config: { vehicleId: 'maghreb_gt', paintColor: '#ff4858', paintFinish: 'metallic', rimStyle: 'sport', rimColor: '#e6ecf2', plateText: 'GT6 · 26' },
  },
  // Starlight Island Bridge — East/West cruiser
  {
    points: [[-172, 40], [-47, 40], [62, 40]],
    laneOffset: 2.8,
    speedKmh: 48,
    startFrac: 0.45,
    direction: 1,
    config: { vehicleId: 'riad_sedan', paintColor: '#36f1cd', paintFinish: 'metallic', rimStyle: 'sport', rimColor: '#25272d', plateText: 'STR · 12' },
  },
  // Downtown Vice Boulevard — City Bus
  {
    points: [[-172, 330], [-172, 120], [-172, -100], [-172, -360]],
    laneOffset: 4.5,
    speedKmh: 38,
    startFrac: 0.55,
    direction: 1,
    isBus: true,
    busColor: 0xff5ca8,
    config: { vehicleId: 'riad_sedan', paintColor: '#ff5ca8', paintFinish: 'satin', rimStyle: 'classic', rimColor: '#1e222a', plateText: 'BUS · 12' },
  },
  // Downtown Vice Boulevard — Fast GT
  {
    points: [[-172, 330], [-172, 120], [-172, -100], [-172, -360]],
    laneOffset: -4.5,
    speedKmh: 68,
    startFrac: 0.25,
    direction: -1,
    config: { vehicleId: 'maghreb_gt', paintColor: '#111622', paintFinish: 'metallic', rimStyle: 'sport', rimColor: '#ff3b9a', plateText: 'VCE · 00' },
  },
  // Leonida Keys South Bridge cruiser
  {
    points: [[-172, 290], [-145, 355], [-115, 425], [-115, 488], [-20, 488]],
    laneOffset: 2.8,
    speedKmh: 50,
    startFrac: 0.35,
    direction: 1,
    config: { vehicleId: 'atlas_4x4', paintColor: '#f8f9fb', paintFinish: 'metallic', rimStyle: 'aero', rimColor: '#1f232b', plateText: 'KEY · 09' },
  },
];

function buildCityBus(accentHex: number, trackGeo: (g: THREE.BufferGeometry) => void, trackMat: (m: THREE.Material) => void): { group: THREE.Group; wheels: THREE.Mesh[] } {
  const g = new THREE.Group();
  const bodyGeo = new THREE.BoxGeometry(2.55, 2.35, 9.6);
  const stripeGeo = new THREE.BoxGeometry(2.6, 0.48, 9.65);
  const glassGeo = new THREE.BoxGeometry(2.61, 0.85, 8.2);
  const wheelGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.32, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const headGeo = new THREE.BoxGeometry(0.48, 0.22, 0.12);
  trackGeo(bodyGeo);
  trackGeo(stripeGeo);
  trackGeo(glassGeo);
  trackGeo(wheelGeo);
  trackGeo(headGeo);

  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f9, roughness: 0.35, metalness: 0.25 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.35, metalness: 0.3 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x101c2d, roughness: 0.12, metalness: 0.85 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.88 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff8e6, emissive: new THREE.Color(0xffe8b0), emissiveIntensity: 2.0, toneMapped: false });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xff2a3c, emissive: new THREE.Color(0xff2a3c), emissiveIntensity: 2.2, toneMapped: false });
  trackMat(whiteMat);
  trackMat(accentMat);
  trackMat(glassMat);
  trackMat(tireMat);
  trackMat(headMat);
  trackMat(tailMat);

  const body = new THREE.Mesh(bodyGeo, whiteMat);
  body.position.y = 1.66;
  g.add(body);
  const stripe = new THREE.Mesh(stripeGeo, accentMat);
  stripe.position.y = 0.85;
  g.add(stripe);
  const glass = new THREE.Mesh(glassGeo, glassMat);
  glass.position.set(0, 2.02, -0.1);
  g.add(glass);

  for (const sx of [-0.9, 0.9]) {
    const hl = new THREE.Mesh(headGeo, headMat);
    hl.position.set(sx, 0.85, -4.82);
    g.add(hl);
    const tl = new THREE.Mesh(headGeo, tailMat);
    tl.position.set(sx, 0.92, 4.82);
    g.add(tl);
  }

  const wheels: THREE.Mesh[] = [];
  for (const [wx, wz] of [[-1.24, -2.9], [1.24, -2.9], [-1.24, 2.7], [1.24, 2.7]] as [number, number][]) {
    const wm = new THREE.Mesh(wheelGeo, tireMat);
    wm.position.set(wx, 0.48, wz);
    g.add(wm);
    wheels.push(wm);
  }

  return { group: g, wheels };
}

function wrapAngle(a: number): number {
  let d = a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class TrafficManager {
  private cars: TrafficCar[] = [];
  private scene: THREE.Scene;
  private taxiGeos: THREE.BufferGeometry[] = [];
  private taxiMats: THREE.Material[] = [];
  private taxiTex: THREE.CanvasTexture | null = null;

  constructor(
    scene: THREE.Scene,
    textures: ProceduralTexturePack,
    isSoftwareGl: boolean,
    mapId: MapId = 'ouarzazate'
  ) {
    this.scene = scene;
    const taxiSignGeo = new THREE.BoxGeometry(0.48, 0.16, 0.22);
    const taxiBaseGeo = new THREE.BoxGeometry(0.56, 0.04, 0.28);
    this.taxiGeos.push(taxiSignGeo, taxiBaseGeo);
    const taxiBaseMat = new THREE.MeshStandardMaterial({ color: 0x1a1d24, roughness: 0.6 });
    this.taxiMats.push(taxiBaseMat);

    const source = mapId === 'leonida' ? LEONIDA_TRAFFIC_BLUEPRINTS : TRAFFIC_BLUEPRINTS;
    const list = isSoftwareGl ? source.slice(0, mapId === 'leonida' ? 10 : 6) : source;
    for (const bp of list) {
      const samples = samplePolyline(bp.points, 8);
      if (samples.length < 2) continue;

      const startIdx = Math.min(samples.length - 2, Math.max(0, Math.floor(bp.startFrac * (samples.length - 1))));
      const s = samples[startIdx];
      const heading = Math.atan2(-s.tx * bp.direction, -s.tz * bp.direction);
      const nx = -s.tz * bp.direction;
      const nz = s.tx * bp.direction;
      const x = s.x + nx * bp.laneOffset;
      const z = s.z + nz * bp.laneOffset;
      const gy = sampleActiveGroundHeight(x, z);

      if (bp.isBus) {
        const bus = buildCityBus(
          bp.busColor ?? 0x00b4d8,
          (g) => this.taxiGeos.push(g),
          (m) => this.taxiMats.push(m)
        );
        bus.group.position.set(x, gy, z);
        bus.group.rotation.y = heading;
        scene.add(bus.group);
        this.cars.push({
          handles: null,
          busRoot: bus.group,
          busWheels: bus.wheels,
          wheelRadius: 0.48,
          samples,
          segIdx: startIdx,
          segDist: 0,
          direction: bp.direction,
          laneOffset: bp.laneOffset,
          baseSpeedMs: bp.speedKmh / 3.6,
          speedMs: bp.speedKmh / 3.6,
          wheelSpin: 0,
          x,
          z,
          heading,
          braking: false,
        });
        continue;
      }

      const handles = buildVehicle(bp.config, textures, false, isSoftwareGl);

      if (bp.isTaxi) {
        if (!this.taxiTex) {
          this.taxiTex = createTaxiSignTexture();
        }
        const taxiMat = new THREE.MeshStandardMaterial({
          map: this.taxiTex,
          color: 0xffffff,
          emissive: 0xd99b26,
          emissiveIntensity: 0.62,
          roughness: 0.35,
        });
        this.taxiMats.push(taxiMat);
        const roofY = handles.spec.rideHeight + handles.spec.bodyHeight * 0.94 + handles.spec.cabinHeight + 0.075;
        const base = new THREE.Mesh(taxiBaseGeo, taxiBaseMat);
        base.position.set(0, roofY + 0.015, handles.spec.cabinOffsetZ - 0.12);
        handles.bodyGroup.add(base);
        const sign = new THREE.Mesh(taxiSignGeo, taxiMat);
        sign.position.set(0, roofY + 0.105, handles.spec.cabinOffsetZ - 0.12);
        handles.bodyGroup.add(sign);
      }

      handles.root.position.set(x, gy, z);
      handles.root.rotation.y = heading;
      scene.add(handles.root);

      this.cars.push({
        handles,
        wheelRadius: handles.spec.wheelRadius,
        samples,
        segIdx: startIdx,
        segDist: 0,
        direction: bp.direction,
        laneOffset: bp.laneOffset,
        baseSpeedMs: bp.speedKmh / 3.6,
        speedMs: bp.speedKmh / 3.6,
        wheelSpin: 0,
        x,
        z,
        heading,
        braking: false,
      });
    }
  }

  public update(dt: number, elapsed: number, playerX: number, playerZ: number, sunY: number): void {
    const isDark = sunY < 0.14;
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      // Check calm yield distance if player is directly in front
      const fwdX = -Math.sin(car.heading);
      const fwdZ = -Math.cos(car.heading);
      const toPx = playerX - car.x;
      const toPz = playerZ - car.z;
      const forwardDot = toPx * fwdX + toPz * fwdZ;
      const lateralDot = Math.abs(toPx * -fwdZ + toPz * fwdX);
      const mustYield = forwardDot > 0 && forwardDot < 15 && lateralDot < 3.4;

      const targetSpeed = mustYield ? 0 : car.baseSpeedMs;
      car.braking = mustYield || car.speedMs > targetSpeed + 1.0;
      const accel = mustYield ? 9.5 : 3.2;
      car.speedMs += Math.sign(targetSpeed - car.speedMs) * Math.min(Math.abs(targetSpeed - car.speedMs), accel * dt);

      // Advance along road polyline and smoothly turn around at ends
      let advance = car.speedMs * dt;
      while (advance > 0 && car.samples.length >= 2) {
        const nextIdx = car.segIdx + car.direction;
        if (nextIdx < 0 || nextIdx >= car.samples.length) {
          car.direction = (car.direction * -1) as 1 | -1;
          car.segDist = 0;
          break;
        }
        const a = car.samples[car.segIdx];
        const b = car.samples[nextIdx];
        const segLen = Math.max(0.01, Math.hypot(b.x - a.x, b.z - a.z));
        if (car.segDist + advance >= segLen) {
          advance -= segLen - car.segDist;
          car.segIdx = nextIdx;
          car.segDist = 0;
        } else {
          car.segDist += advance;
          advance = 0;
        }
      }

      const nextIdx = Math.max(0, Math.min(car.samples.length - 1, car.segIdx + car.direction));
      const a = car.samples[car.segIdx];
      const b = car.samples[nextIdx];
      const segLen = Math.max(0.01, Math.hypot(b.x - a.x, b.z - a.z));
      const t = Math.min(1, car.segDist / segLen);
      const cx = a.x + (b.x - a.x) * t;
      const cz = a.z + (b.z - a.z) * t;
      const tx = (b.x - a.x) / segLen;
      const tz = (b.z - a.z) / segLen;
      // Right-hand side lane offset in Morocco
      const nx = -tz;
      const nz = tx;

      car.x = cx + nx * car.laneOffset;
      car.z = cz + nz * car.laneOffset;
      const targetHeading = Math.atan2(-tx, -tz);
      const dHeading = wrapAngle(targetHeading - car.heading);
      car.heading += dHeading * Math.min(1, dt * 6);
      car.wheelSpin += (car.speedMs / car.wheelRadius) * dt;

      const gy = sampleActiveGroundHeight(car.x, car.z);
      const gyAhead = sampleActiveGroundHeight(car.x + fwdX * 1.8, car.z + fwdZ * 1.8);
      const pitch = THREE.MathUtils.clamp(Math.atan2(gyAhead - gy, 1.8), -0.22, 0.22);

      if (car.busRoot) {
        car.busRoot.position.set(car.x, gy, car.z);
        car.busRoot.rotation.y = car.heading;
        car.busRoot.rotation.x = -pitch;
        if (car.busWheels) {
          for (let wi = 0; wi < car.busWheels.length; wi++) {
            car.busWheels[wi].rotation.x = car.wheelSpin;
          }
        }
      } else if (car.handles) {
        car.handles.root.position.set(car.x, gy, car.z);
        car.handles.root.rotation.y = car.heading;
        car.handles.updateVisuals({
          steer: THREE.MathUtils.clamp(dHeading * 2.2, -0.5, 0.5),
          wheelSpin: car.wheelSpin,
          pitch,
          roll: 0,
          speedKmh: car.speedMs * 3.6,
          rpm: 1200 + car.speedMs * 160,
          gear: car.speedMs > 10 ? 3 : car.speedMs > 5 ? 2 : 1,
          braking: car.braking,
          blinker: 'off',
          headlights: isDark ? 'low' : 'off',
          wipers: false,
          time: elapsed,
          isCockpit: false,
          sunY,
        });
      }
    }
  }

  public getPositions(): TrafficMiniPos[] {
    return this.cars.map((c) => ({ x: c.x, z: c.z }));
  }

  public dispose(): void {
    for (const car of this.cars) {
      if (car.busRoot) {
        this.scene.remove(car.busRoot);
      }
      if (car.handles) {
        this.scene.remove(car.handles.root);
        car.handles.dispose();
      }
    }
    this.cars = [];
    this.taxiGeos.forEach((g) => g.dispose());
    this.taxiMats.forEach((m) => m.dispose());
    this.taxiTex?.dispose();
    this.taxiGeos = [];
    this.taxiMats = [];
    this.taxiTex = null;
  }
}
