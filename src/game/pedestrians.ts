import * as THREE from 'three';
import type { MapId } from '../shared/types';
import { sampleActiveGroundHeight } from './mapContext';

type PedMode = 'walk' | 'chat' | 'cross';

interface PedestrianUnit {
  root: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  mode: PedMode;
  waypoints: [number, number][];
  wpIdx: number;
  wpDir: 1 | -1;
  baseSpeed: number;
  x: number;
  z: number;
  heading: number;
  phase: number;
  dodgeX: number;
  dodgeZ: number;
  homeX: number;
  homeZ: number;
}

interface PedBlueprint {
  mode: PedMode;
  waypoints: [number, number][];
  speed: number;
  outfit: number;
  pants: number;
  skin: number;
  headwear?: 'none' | 'scarf' | 'cap';
  headwearColor?: number;
  backpack?: boolean;
  djellaba?: boolean;
}

const PED_BLUEPRINTS: PedBlueprint[] = [
  // Students walking along real Rue du Lycée right outside Lycée Abi baker Essadik West gate
  {
    mode: 'walk',
    waypoints: [[57.5, -62], [53.2, -96], [49.0, -138]],
    speed: 1.48,
    outfit: 0x2a4f7c,
    pants: 0x1e222a,
    skin: 0xb6835a,
    backpack: true,
  },
  {
    mode: 'walk',
    waypoints: [[50.6, -132], [54.4, -92], [58.2, -52]],
    speed: 1.42,
    outfit: 0x8f3444,
    pants: 0x23262e,
    skin: 0xc2936c,
    headwear: 'scarf',
    headwearColor: 0xede6d9,
    backpack: true,
  },
  {
    mode: 'walk',
    waypoints: [[56.2, -74], [54.0, -108]],
    speed: 1.35,
    outfit: 0x3b6e5c,
    pants: 0x242830,
    skin: 0xad784f,
    backpack: true,
  },
  // Chatting students near Lycée entrance gate (west wall around z = -84)
  {
    mode: 'chat',
    waypoints: [[56.8, -81.8]],
    speed: 0,
    outfit: 0x204e48,
    pants: 0x24272f,
    skin: 0xb6835a,
    backpack: true,
  },
  {
    mode: 'chat',
    waypoints: [[56.4, -84.2]],
    speed: 0,
    outfit: 0xb45309,
    pants: 0x1e222a,
    skin: 0xc08f68,
    backpack: true,
  },
  // Locals chatting outside Café Tabounte & Arrêt Petit Taxi (angle sud)
  {
    mode: 'chat',
    waypoints: [[64.2, 0.2]],
    speed: 0,
    outfit: 0xc4a47c,
    pants: 0x38332c,
    skin: 0xad784f,
    djellaba: true,
    headwear: 'cap',
    headwearColor: 0x262930,
  },
  {
    mode: 'chat',
    waypoints: [[66.0, -0.4]],
    speed: 0,
    outfit: 0x3b4958,
    pants: 0x1e2228,
    skin: 0xb6835a,
  },
  {
    mode: 'chat',
    waypoints: [[81.2, -3.5]],
    speed: 0,
    outfit: 0xd9d2c4,
    pants: 0x2c3038,
    skin: 0xb6835a,
    djellaba: true,
  },
  {
    mode: 'chat',
    waypoints: [[83.0, -4.0]],
    speed: 0,
    outfit: 0x5c3626,
    pants: 0x1f2228,
    skin: 0xc2936c,
    headwear: 'scarf',
    headwearColor: 0x2c4b7c,
  },
  // Walkers along south wall of Lycée (OSM 707237243)
  {
    mode: 'walk',
    waypoints: [[88, -11], [124, -24], [168, -40]],
    speed: 1.38,
    outfit: 0x4f6142,
    pants: 0x22252b,
    skin: 0xb6835a,
  },
  {
    mode: 'walk',
    waypoints: [[192, -52], [140, -30], [92, -13]],
    speed: 1.3,
    outfit: 0xd0c2a8,
    pants: 0x2c2b28,
    skin: 0xad784f,
    djellaba: true,
  },
  // Careful road-crossing students on Rue du Lycée (pauses when car approaches!)
  {
    mode: 'cross',
    waypoints: [[50.8, -68], [58.4, -68]],
    speed: 1.4,
    outfit: 0x1e5c52,
    pants: 0x1e2228,
    skin: 0xb6835a,
    backpack: true,
  },
  {
    mode: 'cross',
    waypoints: [[47.0, -148], [54.2, -148]],
    speed: 1.35,
    outfit: 0x9c452b,
    pants: 0x23262e,
    skin: 0xc2936c,
    headwear: 'scarf',
    headwearColor: 0xe6decb,
  },
  // Walkers along dirt road heading south into Tabounte quarter
  {
    mode: 'walk',
    waypoints: [[54, 16], [48, 48], [44, 78]],
    speed: 1.32,
    outfit: 0x8f6b47,
    pants: 0x2c2925,
    skin: 0xad784f,
    djellaba: true,
  },
];

const LEONIDA_PED_BLUEPRINTS: PedBlueprint[] = [
  // Ocean Drive boardwalk strollers (east side of Ocean Drive)
  { mode: 'walk', waypoints: [[131.5, 240], [131.5, 110]], speed: 1.48, outfit: 0xff5fa2, pants: 0xf4f4f6, skin: 0xc99672 },
  { mode: 'walk', waypoints: [[130.0, 90], [130.0, 210]], speed: 1.38, outfit: 0x00d4e6, pants: 0x243044, skin: 0x9b6b4a },
  { mode: 'walk', waypoints: [[132.5, 60], [132.5, -60]], speed: 1.52, outfit: 0xffa630, pants: 0xf0ede6, skin: 0xd9a883, headwear: 'cap', headwearColor: 0xff3b9a },
  { mode: 'walk', waypoints: [[131.0, -40], [131.0, -180]], speed: 1.42, outfit: 0x7b52f5, pants: 0x222630, skin: 0xb6835a },
  { mode: 'walk', waypoints: [[132.2, -160], [132.2, -290]], speed: 1.36, outfit: 0x24e5b5, pants: 0xffffff, skin: 0xc99672 },
  { mode: 'walk', waypoints: [[130.4, -270], [130.4, -120]], speed: 1.45, outfit: 0xff4c6b, pants: 0x1d2536, skin: 0x8d5f41 },
  // Art Deco hotel entrance chats
  { mode: 'chat', waypoints: [[106.5, 142]], speed: 0, outfit: 0xffffff, pants: 0x2b3954, skin: 0xc99672 },
  { mode: 'chat', waypoints: [[106.8, 144.4]], speed: 0, outfit: 0xff62b8, pants: 0xf4e8ef, skin: 0xa67450 },
  { mode: 'chat', waypoints: [[106.5, -12]], speed: 0, outfit: 0x00c8d7, pants: 0x222a38, skin: 0xd6a682, headwear: 'cap', headwearColor: 0x00f0ff },
  { mode: 'chat', waypoints: [[106.7, -14.2]], speed: 0, outfit: 0xffd166, pants: 0x2a2f3a, skin: 0x9b6b4a },
  { mode: 'chat', waypoints: [[106.6, -160]], speed: 0, outfit: 0xff8a2b, pants: 0xf5f5f5, skin: 0xb6835a },
  { mode: 'chat', waypoints: [[106.8, -162.5]], speed: 0, outfit: 0x36f1cd, pants: 0x1d2432, skin: 0xd29d76 },
  // Sunset Beach walkers along golden sand
  { mode: 'walk', waypoints: [[166, 150], [166, 55]], speed: 1.25, outfit: 0xff3b9a, pants: 0xfce7f3, skin: 0xd8a882 },
  { mode: 'walk', waypoints: [[178, 30], [178, -90]], speed: 1.32, outfit: 0x00b4d8, pants: 0xe0f2fe, skin: 0x9c6c4a },
  { mode: 'walk', waypoints: [[162, -110], [162, -210]], speed: 1.28, outfit: 0xffb703, pants: 0x2b2d38, skin: 0xc2936c },
  // Careful Ocean Drive crosswalk pedestrians
  { mode: 'cross', waypoints: [[109.5, 180], [126.5, 180]], speed: 1.4, outfit: 0x00e5ff, pants: 0x1e2534, skin: 0xc99672 },
  { mode: 'cross', waypoints: [[109.5, 40], [126.5, 40]], speed: 1.38, outfit: 0xff3b9a, pants: 0xffffff, skin: 0x9b6b4a },
  // Downtown Vice Blvd sidewalk strollers
  { mode: 'walk', waypoints: [[-157, 160], [-157, 60]], speed: 1.44, outfit: 0xe2e8f0, pants: 0x1e2430, skin: 0xb6835a, backpack: true },
  { mode: 'walk', waypoints: [[-187, -20], [-187, -140]], speed: 1.5, outfit: 0x38bdf8, pants: 0x1e222a, skin: 0xd29d76, backpack: true },
  { mode: 'chat', waypoints: [[-56, 466]], speed: 0, outfit: 0xff7b29, pants: 0xf5f5f5, skin: 0xc99672 },
];

export class PedestrianManager {
  private units: PedestrianUnit[] = [];
  private scene: THREE.Scene;
  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];

  constructor(scene: THREE.Scene, isSoftwareGl: boolean, mapId: MapId = 'ouarzazate') {
    this.scene = scene;

    const tg = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geos.push(g);
      return g;
    };
    const tm = <T extends THREE.Material>(m: T): T => {
      this.mats.push(m);
      return m;
    };

    const legGeo = tg(new THREE.BoxGeometry(0.16, 0.72, 0.18));
    legGeo.translate(0, -0.36, 0);
    const armGeo = tg(new THREE.BoxGeometry(0.13, 0.62, 0.14));
    armGeo.translate(0, -0.26, 0);
    const torsoGeo = tg(new THREE.BoxGeometry(0.42, 0.66, 0.24));
    const djellabaGeo = tg(new THREE.CylinderGeometry(0.21, 0.3, 1.24, 8));
    const headGeo = tg(new THREE.SphereGeometry(0.16, 10, 8));
    const bagGeo = tg(new THREE.BoxGeometry(0.28, 0.34, 0.14));
    const scarfGeo = tg(new THREE.SphereGeometry(0.185, 10, 8));
    const capGeo = tg(new THREE.CylinderGeometry(0.16, 0.17, 0.08, 10));

    const source = mapId === 'leonida' ? LEONIDA_PED_BLUEPRINTS : PED_BLUEPRINTS;
    const list = isSoftwareGl ? source.slice(0, mapId === 'leonida' ? 16 : 14) : source;

    list.forEach((bp, i) => {
      const root = new THREE.Group();
      const skinMat = tm(new THREE.MeshStandardMaterial({ color: bp.skin, roughness: 0.78 }));
      const outfitMat = tm(new THREE.MeshStandardMaterial({ color: bp.outfit, roughness: 0.88 }));
      const pantsMat = tm(new THREE.MeshStandardMaterial({ color: bp.pants, roughness: 0.9 }));

      const leftLeg = new THREE.Mesh(legGeo, pantsMat);
      leftLeg.position.set(-0.1, 0.74, 0);
      leftLeg.castShadow = !isSoftwareGl;
      root.add(leftLeg);

      const rightLeg = new THREE.Mesh(legGeo, pantsMat);
      rightLeg.position.set(0.1, 0.74, 0);
      rightLeg.castShadow = !isSoftwareGl;
      root.add(rightLeg);

      if (bp.djellaba) {
        const robe = new THREE.Mesh(djellabaGeo, outfitMat);
        robe.position.y = 0.82;
        robe.castShadow = !isSoftwareGl;
        root.add(robe);
      } else {
        const torso = new THREE.Mesh(torsoGeo, outfitMat);
        torso.position.y = 1.07;
        torso.castShadow = !isSoftwareGl;
        root.add(torso);
      }

      const leftArm = new THREE.Mesh(armGeo, outfitMat);
      leftArm.position.set(-0.27, 1.32, 0);
      root.add(leftArm);

      const rightArm = new THREE.Mesh(armGeo, outfitMat);
      rightArm.position.set(0.27, 1.32, 0);
      root.add(rightArm);

      const head = new THREE.Mesh(headGeo, skinMat);
      head.position.y = 1.56;
      root.add(head);

      if (bp.headwear === 'scarf' && bp.headwearColor) {
        const scarf = new THREE.Mesh(
          scarfGeo,
          tm(new THREE.MeshStandardMaterial({ color: bp.headwearColor, roughness: 0.9 }))
        );
        scarf.position.set(0, 1.59, 0.02);
        root.add(scarf);
      } else if (bp.headwear === 'cap' && bp.headwearColor) {
        const cap = new THREE.Mesh(
          capGeo,
          tm(new THREE.MeshStandardMaterial({ color: bp.headwearColor, roughness: 0.88 }))
        );
        cap.position.set(0, 1.68, 0);
        root.add(cap);
      }

      if (bp.backpack) {
        const bag = new THREE.Mesh(
          bagGeo,
          tm(new THREE.MeshStandardMaterial({ color: 0x283244, roughness: 0.85 }))
        );
        bag.position.set(0, 1.12, 0.17);
        root.add(bag);
      }

      const start = bp.waypoints[0];
      const gy = sampleActiveGroundHeight(start[0], start[1]);
      const heading = bp.mode === 'chat' ? (i % 2 === 0 ? 1.4 : -1.7) : 0;
      root.position.set(start[0], gy, start[1]);
      root.rotation.y = heading;
      scene.add(root);

      this.units.push({
        root,
        leftLeg,
        rightLeg,
        leftArm,
        rightArm,
        mode: bp.mode,
        waypoints: bp.waypoints,
        wpIdx: bp.waypoints.length > 1 ? 1 : 0,
        wpDir: 1,
        baseSpeed: bp.speed,
        x: start[0],
        z: start[1],
        heading,
        phase: i * 1.17,
        dodgeX: 0,
        dodgeZ: 0,
        homeX: start[0],
        homeZ: start[1],
      });
    });
  }

  public update(dt: number, elapsed: number, carX: number, carZ: number, carSpeedKmh: number): void {
    const carNearFast = Math.abs(carSpeedKmh) > 5;
    for (let i = 0; i < this.units.length; i++) {
      const p = this.units[i];

      // Smart non-violent pedestrian avoidance: step calmly aside & pause if a car approaches
      const toCarX = p.x - carX;
      const toCarZ = p.z - carZ;
      const distSq = toCarX * toCarX + toCarZ * toCarZ;
      const dangerDist = carNearFast ? 9.5 : 4.2;
      let pausing = false;
      if (distSq < dangerDist * dangerDist && distSq > 0.01) {
        const dist = Math.sqrt(distSq);
        const push = (1 - dist / dangerDist) * 2.4;
        const nx = toCarX / dist;
        const nz = toCarZ / dist;
        p.dodgeX = THREE.MathUtils.lerp(p.dodgeX, nx * push, Math.min(1, dt * 6));
        p.dodgeZ = THREE.MathUtils.lerp(p.dodgeZ, nz * push, Math.min(1, dt * 6));
        if (p.mode === 'cross' && dist < 8.5) pausing = true;
      } else {
        p.dodgeX = THREE.MathUtils.lerp(p.dodgeX, 0, Math.min(1, dt * 2.2));
        p.dodgeZ = THREE.MathUtils.lerp(p.dodgeZ, 0, Math.min(1, dt * 2.2));
      }

      if (p.mode !== 'chat' && !pausing && p.waypoints.length >= 2) {
        const target = p.waypoints[p.wpIdx];
        const dx = target[0] - p.x;
        const dz = target[1] - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.6) {
          let next = p.wpIdx + p.wpDir;
          if (next >= p.waypoints.length || next < 0) {
            p.wpDir = (p.wpDir * -1) as 1 | -1;
            next = p.wpIdx + p.wpDir;
          }
          p.wpIdx = Math.max(0, Math.min(p.waypoints.length - 1, next));
        } else {
          const step = Math.min(dist, p.baseSpeed * dt);
          p.x += (dx / dist) * step;
          p.z += (dz / dist) * step;
          const targetH = Math.atan2(-dx, -dz);
          let diff = targetH - p.heading;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          p.heading += diff * Math.min(1, dt * 7);
        }

        const swing = Math.sin(elapsed * 6.2 + p.phase) * 0.42;
        p.leftLeg.rotation.x = swing;
        p.rightLeg.rotation.x = -swing;
        p.leftArm.rotation.x = -swing * 0.65;
        p.rightArm.rotation.x = swing * 0.65;
      } else {
        // Gentle idle breathing & conversational arm gesture
        p.leftLeg.rotation.x = THREE.MathUtils.lerp(p.leftLeg.rotation.x, 0, Math.min(1, dt * 6));
        p.rightLeg.rotation.x = THREE.MathUtils.lerp(p.rightLeg.rotation.x, 0, Math.min(1, dt * 6));
        const g = p.mode === 'chat' ? Math.sin(elapsed * 2.1 + p.phase) * 0.22 : 0;
        p.leftArm.rotation.x = g;
        p.rightArm.rotation.x = -g * 0.7;
        // Turn gently to watch nearby car
        if (distSq < 36) {
          const lookH = Math.atan2(-(carX - p.x), -(carZ - p.z));
          let diff = lookH - p.heading;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          p.heading += diff * Math.min(1, dt * 3);
        }
      }

      const wx = p.x + p.dodgeX;
      const wz = p.z + p.dodgeZ;
      const gy = sampleActiveGroundHeight(wx, wz);
      p.root.position.set(wx, gy, wz);
      p.root.rotation.y = p.heading;
    }
  }

  public dispose(): void {
    for (const u of this.units) {
      this.scene.remove(u.root);
    }
    this.units = [];
    this.geos.forEach((g) => g.dispose());
    this.mats.forEach((m) => m.dispose());
    this.geos = [];
    this.mats = [];
  }
}
