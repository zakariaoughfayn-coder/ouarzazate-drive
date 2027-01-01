import * as THREE from 'three';
import type { AvatarConfig, BlinkerState, HeadlightMode, VehicleConfig, VehicleId } from '../shared/types';
import { VEHICLE_SPECS, type VehicleSpec } from './constants';
import type { ProceduralTexturePack } from './textures';

export interface VehicleHandles {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Group[];
  wheelRollGroups: THREE.Group[];
  steeringWheel: THREE.Group;
  gearShifter: THREE.Group;
  wiperLeft: THREE.Group;
  wiperRight: THREE.Group;
  mirrorSurfaceMat: THREE.MeshBasicMaterial;
  headlightSpots: THREE.SpotLight[];
  headlightBulbMat: THREE.MeshStandardMaterial;
  headlightHalos: THREE.Sprite[];
  highBeamCones: THREE.Mesh[];
  brakeLightMat: THREE.MeshStandardMaterial;
  brakeHalos: THREE.Sprite[];
  reverseLightMat: THREE.MeshStandardMaterial;
  blinkerLeftMat: THREE.MeshStandardMaterial;
  blinkerRightMat: THREE.MeshStandardMaterial;
  dashCanvas: HTMLCanvasElement;
  dashCtx: CanvasRenderingContext2D;
  dashTex: THREE.CanvasTexture;
  spec: VehicleSpec;
  updateVisuals: (params: {
    steer: number;
    wheelSpin: number;
    pitch: number;
    roll: number;
    speedKmh: number;
    rpm: number;
    gear: number;
    braking: boolean;
    blinker: BlinkerState;
    headlights: HeadlightMode;
    wipers: boolean;
    time: number;
    isCockpit: boolean;
    sunY: number;
  }) => void;
  setMirrorTexture: (tex: THREE.Texture) => void;
  dispose: () => void;
}

function createLicensePlateTexture(text: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f2efe9';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#181a1f';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 504, 120);
  ctx.fillStyle = '#9e2626';
  ctx.fillRect(8, 8, 52, 112);
  ctx.fillStyle = '#f2efe9';
  ctx.font = '700 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MA', 34, 72);
  ctx.fillStyle = '#15171c';
  ctx.font = '700 54px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(text || '48291 | أ | 45', 284, 82);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Build sculpted automotive lower-hull side profile shape (X = forward/rear Z after rotateY, Y = height)
function makeBodyProfileShape(vehicleId: VehicleId, halfL: number, baseY: number, bodyH: number): THREE.Shape {
  const shape = new THREE.Shape();
  // Coordinates in (z_profile, y_profile) where -halfL is front nose, +halfL is rear tail
  if (vehicleId === 'maghreb_gt') {
    shape.moveTo(-halfL, baseY + 0.08);
    shape.lineTo(-halfL + 0.14, baseY + 0.36);
    shape.quadraticCurveTo(-halfL + 0.55, baseY + bodyH + 0.04, -halfL * 0.32, baseY + bodyH + 0.1);
    shape.lineTo(halfL * 0.45, baseY + bodyH + 0.08);
    shape.quadraticCurveTo(halfL * 0.92, baseY + bodyH + 0.04, halfL - 0.08, baseY + 0.52);
    shape.lineTo(halfL, baseY + 0.18);
    shape.lineTo(halfL - 0.18, baseY);
    shape.lineTo(-halfL + 0.18, baseY);
  } else if (vehicleId === 'desert_pickup') {
    shape.moveTo(-halfL, baseY + 0.18);
    shape.lineTo(-halfL + 0.1, baseY + bodyH - 0.06);
    shape.quadraticCurveTo(-halfL + 0.4, baseY + bodyH + 0.06, -halfL * 0.42, baseY + bodyH + 0.08);
    shape.lineTo(halfL - 0.08, baseY + bodyH + 0.06);
    shape.lineTo(halfL, baseY + 0.24);
    shape.lineTo(halfL - 0.18, baseY);
    shape.lineTo(-halfL + 0.18, baseY);
  } else if (vehicleId === 'riad_sedan' || vehicleId === 'logan_berline') {
    shape.moveTo(-halfL, baseY + 0.12);
    shape.lineTo(-halfL + 0.14, baseY + bodyH * 0.74);
    shape.quadraticCurveTo(-halfL + 0.5, baseY + bodyH + 0.04, -halfL * 0.38, baseY + bodyH + 0.06);
    shape.lineTo(halfL * 0.62, baseY + bodyH + 0.06);
    shape.quadraticCurveTo(halfL * 0.95, baseY + bodyH, halfL, baseY + 0.28);
    shape.lineTo(halfL - 0.16, baseY);
    shape.lineTo(-halfL + 0.16, baseY);
  } else if (vehicleId === 'sandero_citadine') {
    // Compact Stepway hatchback profile
    shape.moveTo(-halfL, baseY + 0.14);
    shape.lineTo(-halfL + 0.14, baseY + bodyH * 0.78);
    shape.quadraticCurveTo(-halfL + 0.45, baseY + bodyH + 0.06, -halfL * 0.36, baseY + bodyH + 0.08);
    shape.lineTo(halfL - 0.22, baseY + bodyH + 0.08);
    shape.quadraticCurveTo(halfL - 0.02, baseY + bodyH * 0.9, halfL, baseY + 0.34);
    shape.lineTo(halfL - 0.14, baseY);
    shape.lineTo(-halfL + 0.16, baseY);
  } else if (vehicleId === 'kangoo_utilitaire') {
    // Tall boxy ludospace / utility van silhouette
    shape.moveTo(-halfL, baseY + 0.14);
    shape.lineTo(-halfL + 0.08, baseY + bodyH * 0.72);
    shape.quadraticCurveTo(-halfL + 0.38, baseY + bodyH + 0.05, -halfL * 0.42, baseY + bodyH + 0.08);
    shape.lineTo(halfL - 0.06, baseY + bodyH + 0.08);
    shape.lineTo(halfL, baseY + 0.2);
    shape.lineTo(halfL - 0.14, baseY);
    shape.lineTo(-halfL + 0.14, baseY);
  } else {
    // atlas_4x4 / duster_suv muscular SUV silhouette
    shape.moveTo(-halfL, baseY + 0.18);
    shape.lineTo(-halfL + 0.12, baseY + bodyH - 0.05);
    shape.quadraticCurveTo(-halfL + 0.35, baseY + bodyH + 0.07, -halfL * 0.45, baseY + bodyH + 0.08);
    shape.lineTo(halfL - 0.1, baseY + bodyH + 0.08);
    shape.lineTo(halfL, baseY + 0.32);
    shape.lineTo(halfL - 0.16, baseY);
    shape.lineTo(-halfL + 0.18, baseY);
  }
  shape.closePath();
  return shape;
}

export function buildVehicle(
  config: VehicleConfig,
  textures: ProceduralTexturePack,
  isPlayer: boolean,
  isSoftwareGl: boolean
): VehicleHandles {
  const spec = VEHICLE_SPECS[config.vehicleId] || VEHICLE_SPECS.atlas_4x4;
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const tg = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const tm = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  // Contact shadow grounding plane beneath entire vehicle
  const shadowPlane = new THREE.Mesh(
    tg(new THREE.PlaneGeometry(spec.width * 1.48, spec.length * 1.32)),
    tm(
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.78,
      })
    )
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.04;
  root.add(shadowPlane);

  // High-realism Clearcoat Metallic Car Paint with micro-flake sheen
  const isMatte = config.paintFinish === 'matte';
  const isSatin = config.paintFinish === 'satin';
  const paintMat = tm(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(config.paintColor),
      metalness: isMatte ? 0.18 : isSatin ? 0.62 : 0.84,
      roughness: isMatte ? 0.56 : isSatin ? 0.28 : 0.16,
      bumpMap: isMatte ? undefined : textures.carMetalFlakeBump,
      bumpScale: 0.003,
      clearcoat: isMatte ? 0.05 : isSatin ? 0.52 : 1.0,
      clearcoatRoughness: isMatte ? 0.72 : isSatin ? 0.22 : 0.05,
      envMapIntensity: 1.65,
    })
  );
  const claddingMat = tm(
    new THREE.MeshStandardMaterial({
      color: 0x17181c,
      roughness: 0.74,
      metalness: 0.12,
    })
  );
  const trimGlossMat = tm(
    new THREE.MeshPhysicalMaterial({
      color: 0x111216,
      roughness: 0.18,
      metalness: 0.35,
      clearcoat: 1.0,
      envMapIntensity: 1.3,
    })
  );
  const chromeMat = tm(
    new THREE.MeshStandardMaterial({
      color: 0xe4e8ed,
      roughness: 0.12,
      metalness: 0.96,
      envMapIntensity: 1.8,
    })
  );
  const glassMat = tm(
    new THREE.MeshPhysicalMaterial({
      color: 0x0c1520,
      metalness: 0.18,
      roughness: 0.04,
      transparent: true,
      opacity: 0.42,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      reflectivity: 1.0,
      envMapIntensity: 2.25,
      depthWrite: false,
    })
  );
  const interiorLeatherMat = tm(
    new THREE.MeshStandardMaterial({
      color: 0x1d1c1b,
      roughness: 0.72,
      metalness: 0.04,
    })
  );
  const dashAccentMat = tm(
    new THREE.MeshStandardMaterial({
      color: 0x453123,
      roughness: 0.54,
      metalness: 0.2,
    })
  );
  const tireMat = tm(
    new THREE.MeshStandardMaterial({
      color: 0x1b1c1f,
      map: textures.tireTreadAlbedo,
      bumpMap: textures.tireTreadBump,
      bumpScale: 0.06,
      roughness: 0.92,
      metalness: 0.03,
    })
  );
  const sidewallMat = tm(
    new THREE.MeshStandardMaterial({
      color: 0x16171a,
      roughness: 0.88,
      metalness: 0.04,
    })
  );
  const rimMat = tm(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(config.rimColor || '#25272d'),
      roughness: 0.22,
      metalness: 0.9,
      envMapIntensity: 1.6,
    })
  );
  const brakeDiscMat = tm(
    new THREE.MeshStandardMaterial({
      color: 0x9aa0a8,
      roughness: 0.28,
      metalness: 0.9,
    })
  );
  const caliperMat = tm(
    new THREE.MeshStandardMaterial({
      color: config.vehicleId === 'maghreb_gt' ? 0xc82620 : 0xd99b43,
      roughness: 0.3,
      metalness: 0.5,
    })
  );

  // Light materials with crisp bloom emissive intensities
  const headlightBulbMat = tm(
    new THREE.MeshStandardMaterial({
      color: 0xfff8e7,
      emissive: new THREE.Color(0xfff1cf),
      emissiveIntensity: 0.6,
      roughness: 0.1,
      toneMapped: false,
    })
  );
  const drlMat = tm(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0xfff6e5),
      emissiveIntensity: 1.4,
      toneMapped: false,
    })
  );
  const brakeLightMat = tm(
    new THREE.MeshStandardMaterial({
      color: 0x520b0b,
      emissive: new THREE.Color(0xff1e16),
      emissiveIntensity: 0.55,
      roughness: 0.18,
      toneMapped: false,
    })
  );
  const tailHousingMat = tm(
    new THREE.MeshPhysicalMaterial({
      color: 0x1a0808,
      roughness: 0.1,
      clearcoat: 1.0,
      metalness: 0.2,
    })
  );
  const reverseLightMat = tm(
    new THREE.MeshStandardMaterial({
      color: 0xe6e6e6,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0,
      roughness: 0.18,
      toneMapped: false,
    })
  );
  const blinkerLeftMat = tm(
    new THREE.MeshStandardMaterial({
      color: 0x6b450b,
      emissive: new THREE.Color(0xff9a16),
      emissiveIntensity: 0,
      roughness: 0.22,
      toneMapped: false,
    })
  );
  const blinkerRightMat = tm(
    new THREE.MeshStandardMaterial({
      color: 0x6b450b,
      emissive: new THREE.Color(0xff9a16),
      emissiveIntensity: 0,
      roughness: 0.22,
      toneMapped: false,
    })
  );

  const halfL = spec.length * 0.5;
  const halfW = spec.width * 0.5;
  const baseY = spec.rideHeight;
  const halfTrack = spec.trackWidth * 0.5;
  const halfWB = spec.wheelbase * 0.5;

  // 1. SCULPTED BEVELED EXTRUDED BODY SHELL (ends the boxy block look!)
  const bodyShape = makeBodyProfileShape(config.vehicleId, halfL - 0.1, baseY + 0.08, spec.bodyHeight * 0.88);
  const extrudeW = spec.width - 0.22;
  const bodyGeo = tg(
    new THREE.ExtrudeGeometry(bodyShape, {
      depth: extrudeW,
      bevelEnabled: true,
      bevelThickness: 0.11,
      bevelSize: 0.075,
      bevelSegments: 4,
      curveSegments: 16,
    })
  );
  // Center along X and orient so shape X (+ = rear) aligns with world +Z
  bodyGeo.translate(0, 0, -extrudeW * 0.5);
  bodyGeo.rotateY(-Math.PI / 2);
  bodyGeo.computeVertexNormals();

  const sculptedBody = new THREE.Mesh(bodyGeo, paintMat);
  sculptedBody.castShadow = true;
  sculptedBody.receiveShadow = true;
  bodyGroup.add(sculptedBody);

  // Dark underbody diffuser / rock sliders
  const rocker = new THREE.Mesh(
    tg(new THREE.BoxGeometry(spec.width * 0.96, 0.14, spec.wheelbase - 0.95)),
    claddingMat
  );
  rocker.position.set(0, baseY + 0.1, 0);
  rocker.castShadow = true;
  bodyGroup.add(rocker);

  // Flared Wheel Arch Fenders (front & rear, left & right!)
  const archGeo = tg(new THREE.TorusGeometry(spec.wheelRadius + 0.11, 0.075, 10, 22, Math.PI));
  archGeo.rotateY(Math.PI / 2);
  for (const sx of [-1, 1]) {
    for (const wz of [-halfWB, halfWB]) {
      const hasBlackArch =
        config.vehicleId === 'atlas_4x4' ||
        config.vehicleId === 'desert_pickup' ||
        config.vehicleId === 'duster_suv' ||
        config.vehicleId === 'sandero_citadine' ||
        config.vehicleId === 'kangoo_utilitaire';
      const arch = new THREE.Mesh(archGeo, hasBlackArch ? claddingMat : paintMat);
      arch.position.set(sx * (halfW - 0.03), spec.wheelRadius + 0.04, wz);
      arch.castShadow = true;
      bodyGroup.add(arch);
    }
  }

  // Chrome door handles & subtle side beltline crease
  for (const sx of [-1, 1]) {
    for (const hz of [-0.15, 0.72]) {
      if (config.vehicleId === 'maghreb_gt' && hz > 0.3) continue;
      const handle = new THREE.Mesh(tg(new THREE.BoxGeometry(0.05, 0.04, 0.22)), chromeMat);
      handle.position.set(sx * (halfW + 0.015), baseY + spec.bodyHeight * 0.74, hz);
      bodyGroup.add(handle);
    }
    const crease = new THREE.Mesh(tg(new THREE.BoxGeometry(0.025, 0.03, spec.wheelbase * 0.72)), trimGlossMat);
    crease.position.set(sx * (halfW + 0.004), baseY + 0.28, 0);
    bodyGroup.add(crease);
  }

  // 2. SCULPTED GREENHOUSE / CABIN (slanted pillars, curved roof, shark-fin antenna, glossy glass)
  const cabinBottomY = baseY + spec.bodyHeight * 0.94;
  const roofY = cabinBottomY + spec.cabinHeight;
  const cabZ = spec.cabinOffsetZ;
  const cabW = spec.width * 0.84;
  const cabL = spec.cabinLength;

  // Slightly arched beveled roof cap
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-cabL * 0.44, 0);
  roofShape.quadraticCurveTo(0, 0.08, cabL * 0.44, 0);
  roofShape.lineTo(cabL * 0.44, -0.08);
  roofShape.lineTo(-cabL * 0.44, -0.08);
  roofShape.closePath();
  const roofGeo = tg(
    new THREE.ExtrudeGeometry(roofShape, {
      depth: cabW * 0.9,
      bevelEnabled: true,
      bevelSize: 0.035,
      bevelThickness: 0.035,
      bevelSegments: 2,
    })
  );
  roofGeo.translate(0, 0, -cabW * 0.45);
  roofGeo.rotateY(-Math.PI / 2);
  const roof = new THREE.Mesh(roofGeo, config.vehicleId === 'maghreb_gt' ? trimGlossMat : paintMat);
  roof.position.set(0, roofY + 0.02, cabZ);
  roof.castShadow = true;
  bodyGroup.add(roof);

  // Shark-fin roof antenna
  const fin = new THREE.Mesh(tg(new THREE.ConeGeometry(0.055, 0.14, 4)), trimGlossMat);
  fin.position.set(0, roofY + 0.12, cabZ + cabL * 0.28);
  fin.scale.set(0.6, 1, 1.9);
  bodyGroup.add(fin);

  for (const side of [-1, 1]) {
    const aPillar = new THREE.Mesh(tg(new THREE.BoxGeometry(0.08, spec.cabinHeight * 1.15, 0.1)), trimGlossMat);
    aPillar.position.set(side * (cabW * 0.46), cabinBottomY + spec.cabinHeight * 0.5, cabZ - cabL * 0.44);
    aPillar.rotation.x = -0.36;
    aPillar.rotation.z = side * 0.1;
    bodyGroup.add(aPillar);

    const bPillar = new THREE.Mesh(tg(new THREE.BoxGeometry(0.07, spec.cabinHeight, 0.11)), trimGlossMat);
    bPillar.position.set(side * (cabW * 0.47), cabinBottomY + spec.cabinHeight * 0.48, cabZ + cabL * 0.02);
    bodyGroup.add(bPillar);

    const cPillar = new THREE.Mesh(tg(new THREE.BoxGeometry(0.11, spec.cabinHeight * 1.08, 0.16)), paintMat);
    cPillar.position.set(side * (cabW * 0.45), cabinBottomY + spec.cabinHeight * 0.5, cabZ + cabL * 0.42);
    cPillar.rotation.x =
      config.vehicleId === 'kangoo_utilitaire'
        ? 0.03
        : config.vehicleId === 'atlas_4x4' || config.vehicleId === 'duster_suv'
        ? 0.14
        : 0.38;
    bodyGroup.add(cPillar);

    const sGlass = new THREE.Mesh(tg(new THREE.PlaneGeometry(cabL * 0.78, spec.cabinHeight * 0.88)), glassMat);
    sGlass.position.set(side * (cabW * 0.475), cabinBottomY + spec.cabinHeight * 0.48, cabZ);
    sGlass.rotation.y = side * Math.PI * 0.5;
    sGlass.renderOrder = 3;
    bodyGroup.add(sGlass);
  }

  const wsLen = Math.hypot(spec.cabinHeight, 0.34);
  const windshield = new THREE.Mesh(tg(new THREE.PlaneGeometry(cabW * 0.9, wsLen)), glassMat);
  windshield.position.set(0, cabinBottomY + spec.cabinHeight * 0.5, cabZ - cabL * 0.46);
  windshield.rotation.x = -0.36;
  windshield.renderOrder = 4;
  bodyGroup.add(windshield);

  const rearGlass = new THREE.Mesh(tg(new THREE.PlaneGeometry(cabW * 0.86, spec.cabinHeight * 0.9)), glassMat);
  rearGlass.position.set(0, cabinBottomY + spec.cabinHeight * 0.5, cabZ + cabL * 0.44);
  rearGlass.rotation.y = Math.PI;
  rearGlass.rotation.x =
    config.vehicleId === 'kangoo_utilitaire'
      ? -0.02
      : config.vehicleId === 'atlas_4x4' || config.vehicleId === 'duster_suv'
      ? -0.1
      : -0.34;
  rearGlass.renderOrder = 4;
  bodyGroup.add(rearGlass);

  // 3. Vehicle-Specific Signature Equipment
  if (config.vehicleId === 'atlas_4x4') {
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(tg(new THREE.BoxGeometry(0.06, 0.09, cabL * 0.78)), trimGlossMat);
      rail.position.set(side * (cabW * 0.36), roofY + 0.1, cabZ + 0.06);
      bodyGroup.add(rail);
    }
    const spare = new THREE.Mesh(tg(new THREE.CylinderGeometry(spec.wheelRadius * 0.9, spec.wheelRadius * 0.9, 0.28, 22)), tireMat);
    spare.rotation.x = Math.PI / 2;
    spare.position.set(0, baseY + spec.bodyHeight * 0.72, halfL + 0.08);
    spare.castShadow = true;
    bodyGroup.add(spare);
    const spareRim = new THREE.Mesh(tg(new THREE.CylinderGeometry(spec.wheelRadius * 0.5, spec.wheelRadius * 0.5, 0.3, 14)), rimMat);
    spareRim.rotation.x = Math.PI / 2;
    spareRim.position.set(0, baseY + spec.bodyHeight * 0.72, halfL + 0.08);
    bodyGroup.add(spareRim);
  } else if (config.vehicleId === 'maghreb_gt') {
    const wing = new THREE.Mesh(tg(new THREE.BoxGeometry(spec.width * 0.92, 0.06, 0.3)), trimGlossMat);
    wing.position.set(0, baseY + spec.bodyHeight * 1.28, halfL - 0.18);
    wing.castShadow = true;
    bodyGroup.add(wing);
    for (const sx of [-0.54, 0.54]) {
      const strut = new THREE.Mesh(tg(new THREE.BoxGeometry(0.06, 0.26, 0.18)), trimGlossMat);
      strut.position.set(sx, baseY + spec.bodyHeight * 1.14, halfL - 0.2);
      bodyGroup.add(strut);
    }
  } else if (config.vehicleId === 'desert_pickup') {
    const bed = new THREE.Mesh(tg(new THREE.BoxGeometry(spec.width * 0.84, 0.08, 1.78)), claddingMat);
    bed.position.set(0, baseY + spec.bodyHeight * 0.98, halfL - 0.98);
    bodyGroup.add(bed);
    for (const sx of [-0.72, 0.72]) {
      const bar = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.048, 0.048, 0.78, 10)), chromeMat);
      bar.position.set(sx, roofY - 0.14, cabZ + cabL * 0.55);
      bar.rotation.x = 0.32;
      bodyGroup.add(bar);
    }
    const cross = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.048, 0.048, 1.48, 10)), chromeMat);
    cross.rotation.z = Math.PI / 2;
    cross.position.set(0, roofY + 0.16, cabZ + cabL * 0.44);
    bodyGroup.add(cross);
  } else if (config.vehicleId === 'duster_suv') {
    // Duster-style satin aluminum roof rails & lower side protection strip
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(tg(new THREE.BoxGeometry(0.065, 0.09, cabL * 0.82)), chromeMat);
      rail.position.set(side * (cabW * 0.37), roofY + 0.11, cabZ + 0.04);
      bodyGroup.add(rail);
      const sideTrim = new THREE.Mesh(tg(new THREE.BoxGeometry(0.045, 0.14, spec.wheelbase * 0.66)), claddingMat);
      sideTrim.position.set(side * (halfW + 0.015), baseY + 0.24, 0.02);
      bodyGroup.add(sideTrim);
    }
    const rearSkid = new THREE.Mesh(tg(new THREE.BoxGeometry(spec.width * 0.54, 0.14, 0.2)), chromeMat);
    rearSkid.position.set(0, baseY + 0.16, halfL + 0.03);
    bodyGroup.add(rearSkid);
  } else if (config.vehicleId === 'sandero_citadine') {
    // Sandero Stepway-style roof bars & rugged lower door trim
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(tg(new THREE.BoxGeometry(0.055, 0.08, cabL * 0.68)), trimGlossMat);
      rail.position.set(side * (cabW * 0.36), roofY + 0.1, cabZ + 0.06);
      bodyGroup.add(rail);
      const lowerTrim = new THREE.Mesh(tg(new THREE.BoxGeometry(0.04, 0.1, spec.wheelbase * 0.62)), claddingMat);
      lowerTrim.position.set(side * (halfW + 0.012), baseY + 0.22, 0.04);
      bodyGroup.add(lowerTrim);
    }
  } else if (config.vehicleId === 'kangoo_utilitaire') {
    // Kangoo-style tall cargo shell, roof rack bars, sliding door rail & rear split barn door seam
    const cargoSideL = new THREE.Mesh(tg(new THREE.BoxGeometry(0.06, spec.cabinHeight * 0.96, cabL * 0.9)), paintMat);
    cargoSideL.position.set(-cabW * 0.45, cabinBottomY + spec.cabinHeight * 0.48, cabZ + 0.08);
    bodyGroup.add(cargoSideL);
    const cargoSideR = cargoSideL.clone();
    cargoSideR.position.x = cabW * 0.45;
    bodyGroup.add(cargoSideR);
    // Roof luggage rack rails & crossbars
    for (const side of [-1, 1]) {
      const rack = new THREE.Mesh(tg(new THREE.BoxGeometry(0.05, 0.08, cabL * 0.86)), trimGlossMat);
      rack.position.set(side * (cabW * 0.38), roofY + 0.11, cabZ + 0.04);
      bodyGroup.add(rack);
      const slideRail = new THREE.Mesh(tg(new THREE.BoxGeometry(0.035, 0.045, 1.32)), claddingMat);
      slideRail.position.set(side * (halfW + 0.012), baseY + spec.bodyHeight * 0.72, cabZ + 0.48);
      bodyGroup.add(slideRail);
    }
    for (const cz of [-0.55, 0.35, 1.15]) {
      const bar = new THREE.Mesh(tg(new THREE.BoxGeometry(cabW * 0.78, 0.04, 0.05)), trimGlossMat);
      bar.position.set(0, roofY + 0.14, cabZ + cz);
      bodyGroup.add(bar);
    }
    // Split rear barn door seam
    const seam = new THREE.Mesh(tg(new THREE.BoxGeometry(0.03, spec.cabinHeight * 0.92 + spec.bodyHeight * 0.75, 0.05)), claddingMat);
    seam.position.set(0, baseY + spec.bodyHeight * 0.75 + spec.cabinHeight * 0.12, halfL + 0.02);
    bodyGroup.add(seam);
  } else if (config.vehicleId === 'logan_berline') {
    // Clean subtle trunk lip & chrome beltline accent on popular Moroccan 3-box sedan
    const trunkTrim = new THREE.Mesh(tg(new THREE.BoxGeometry(spec.width * 0.48, 0.035, 0.06)), chromeMat);
    trunkTrim.position.set(0, baseY + spec.bodyHeight * 0.94, halfL - 0.14);
    bodyGroup.add(trunkTrim);
  }

  // 4. SCULPTED FRONT & REAR BUMPERS, GRILLE, SKID PLATE, DIFFUSER, EXHAUST
  const skidPlate = new THREE.Mesh(tg(new THREE.BoxGeometry(spec.width * 0.56, 0.14, 0.26)), chromeMat);
  skidPlate.position.set(0, baseY + 0.14, -halfL - 0.02);
  bodyGroup.add(skidPlate);

  const diffuser = new THREE.Mesh(tg(new THREE.BoxGeometry(spec.width * 0.78, 0.18, 0.18)), claddingMat);
  diffuser.position.set(0, baseY + 0.15, halfL + 0.02);
  bodyGroup.add(diffuser);

  const grille = new THREE.Mesh(tg(new THREE.BoxGeometry(spec.width * 0.54, spec.bodyHeight * 0.34, 0.1)), trimGlossMat);
  grille.position.set(0, baseY + spec.bodyHeight * 0.54, -halfL + 0.02);
  bodyGroup.add(grille);
  for (let i = -1; i <= 1; i++) {
    const slat = new THREE.Mesh(tg(new THREE.BoxGeometry(spec.width * 0.48, 0.028, 0.12)), chromeMat);
    slat.position.set(0, baseY + spec.bodyHeight * 0.54 + i * 0.075, -halfL + 0.01);
    bodyGroup.add(slat);
  }

  for (const ex of [-0.56, 0.56]) {
    const pipe = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.06, 0.06, 0.28, 12)), chromeMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(ex, baseY + 0.15, halfL + 0.08);
    bodyGroup.add(pipe);
  }

  const plateTex = createLicensePlateTexture(config.plateText);
  texs.push(plateTex);
  const plateMat = tm(new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.42 }));
  const plateGeo = tg(new THREE.PlaneGeometry(0.56, 0.14));
  const fPlate = new THREE.Mesh(plateGeo, plateMat);
  fPlate.position.set(0, baseY + 0.24, -halfL - 0.14);
  fPlate.rotation.y = Math.PI;
  bodyGroup.add(fPlate);
  const rPlate = new THREE.Mesh(plateGeo, plateMat);
  rPlate.position.set(0, baseY + 0.44, halfL + 0.11);
  bodyGroup.add(rPlate);

  // 5. DETAILED MULTI-ELEMENT LED HEADLIGHTS & LAYERED SMOKED RED TAILLIGHTS + HALO GLOW SPRITES
  const headlightSpots: THREE.SpotLight[] = [];
  const highBeamCones: THREE.Mesh[] = [];
  const headlightHalos: THREE.Sprite[] = [];
  const brakeHalos: THREE.Sprite[] = [];

  const hlHaloMat = tm(
    new THREE.SpriteMaterial({
      map: textures.glowHalo,
      color: 0xfff0d0,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const brHaloMat = tm(
    new THREE.SpriteMaterial({
      map: textures.glowHalo,
      color: 0xff2b1c,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );

  const coneGeo = tg(new THREE.ConeGeometry(2.8, 17, 14, 1, true));
  coneGeo.rotateX(Math.PI / 2);
  coneGeo.translate(0, 0, -8.5);
  const coneMat = tm(
    new THREE.MeshBasicMaterial({
      color: 0xfff0cc,
      transparent: true,
      opacity: 0.085,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );

  // Continuous sleek rear LED light bar across tailgate
  const tailBar = new THREE.Mesh(tg(new THREE.BoxGeometry(spec.width * 0.78, 0.036, 0.06)), brakeLightMat);
  tailBar.position.set(0, baseY + spec.bodyHeight * 0.7, halfL + 0.045);
  bodyGroup.add(tailBar);

  for (const side of [-1, 1]) {
    // Smoked headlight bezel + twin projector lenses + DRL signature strip
    const hlBox = new THREE.Mesh(tg(new THREE.BoxGeometry(0.42, 0.16, 0.1)), tailHousingMat);
    hlBox.position.set(side * (halfW * 0.68), baseY + spec.bodyHeight * 0.64, -halfL + 0.02);
    bodyGroup.add(hlBox);

    const hlLens = new THREE.Mesh(tg(new THREE.BoxGeometry(0.32, 0.09, 0.06)), headlightBulbMat);
    hlLens.position.set(side * (halfW * 0.68), baseY + spec.bodyHeight * 0.65, -halfL - 0.02);
    bodyGroup.add(hlLens);

    const drl = new THREE.Mesh(tg(new THREE.BoxGeometry(0.38, 0.024, 0.065)), drlMat);
    drl.position.set(side * (halfW * 0.68), baseY + spec.bodyHeight * 0.57, -halfL - 0.025);
    bodyGroup.add(drl);

    const fBlink = new THREE.Mesh(
      tg(new THREE.BoxGeometry(0.14, 0.06, 0.09)),
      side < 0 ? blinkerLeftMat : blinkerRightMat
    );
    fBlink.position.set(side * (halfW * 0.88), baseY + spec.bodyHeight * 0.64, -halfL + 0.04);
    bodyGroup.add(fBlink);

    // Optical bloom halo for headlight
    const hHalo = new THREE.Sprite(hlHaloMat);
    hHalo.position.set(side * (halfW * 0.68), baseY + spec.bodyHeight * 0.64, -halfL - 0.15);
    hHalo.scale.set(2.2, 1.8, 1);
    bodyGroup.add(hHalo);
    headlightHalos.push(hHalo);

    // Layered smoked 3D red taillight unit (dark outer housing + dual glowing LED blades)
    const tlHousing = new THREE.Mesh(tg(new THREE.BoxGeometry(0.46, 0.16, 0.1)), tailHousingMat);
    tlHousing.position.set(side * (halfW * 0.68), baseY + spec.bodyHeight * 0.7, halfL + 0.02);
    bodyGroup.add(tlHousing);

    const tlTop = new THREE.Mesh(tg(new THREE.BoxGeometry(0.38, 0.042, 0.07)), brakeLightMat);
    tlTop.position.set(side * (halfW * 0.68), baseY + spec.bodyHeight * 0.73, halfL + 0.055);
    bodyGroup.add(tlTop);
    const tlBot = new THREE.Mesh(tg(new THREE.BoxGeometry(0.34, 0.042, 0.07)), brakeLightMat);
    tlBot.position.set(side * (halfW * 0.68), baseY + spec.bodyHeight * 0.665, halfL + 0.055);
    bodyGroup.add(tlBot);

    const bHalo = new THREE.Sprite(brHaloMat);
    bHalo.position.set(side * (halfW * 0.68), baseY + spec.bodyHeight * 0.7, halfL + 0.18);
    bHalo.scale.set(1.6, 1.1, 1);
    bodyGroup.add(bHalo);
    brakeHalos.push(bHalo);

    const rBlink = new THREE.Mesh(
      tg(new THREE.BoxGeometry(0.14, 0.09, 0.08)),
      side < 0 ? blinkerLeftMat : blinkerRightMat
    );
    rBlink.position.set(side * (halfW * 0.88), baseY + spec.bodyHeight * 0.7, halfL + 0.04);
    bodyGroup.add(rBlink);

    const rv = new THREE.Mesh(tg(new THREE.BoxGeometry(0.16, 0.06, 0.08)), reverseLightMat);
    rv.position.set(side * (halfW * 0.44), baseY + spec.bodyHeight * 0.64, halfL + 0.045);
    bodyGroup.add(rv);

    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(side * (halfW * 0.68), baseY + spec.bodyHeight * 0.64, -halfL);
    cone.visible = false;
    bodyGroup.add(cone);
    highBeamCones.push(cone);

    if (isPlayer && (!isSoftwareGl || side < 0)) {
      const spot = new THREE.SpotLight(0xffeec8, 0, 88, Math.PI * 0.22, 0.48, 1.3);
      spot.position.set(isSoftwareGl ? 0 : side * (halfW * 0.68), baseY + spec.bodyHeight * 0.65, -halfL);
      const target = new THREE.Object3D();
      target.position.set(isSoftwareGl ? 0 : side * 1.4, -0.35, -36);
      bodyGroup.add(target);
      spot.target = target;
      bodyGroup.add(spot);
      headlightSpots.push(spot);
    }
  }

  // 6. COCKPIT INTERIOR (same crisp live gauges, rotating steering wheel, animated wipers & functional mirrors!)
  const mirrorSurfaceMat = tm(new THREE.MeshBasicMaterial({ color: 0x99b2cc }));
  const dashZ = cabZ - cabL * 0.34;
  const dashY = cabinBottomY + 0.14;
  const dash = new THREE.Mesh(tg(new THREE.BoxGeometry(cabW * 0.88, 0.28, 0.44)), interiorLeatherMat);
  dash.position.set(0, dashY, dashZ);
  bodyGroup.add(dash);

  const dashTrim = new THREE.Mesh(tg(new THREE.BoxGeometry(cabW * 0.86, 0.04, 0.06)), dashAccentMat);
  dashTrim.position.set(0, dashY + 0.08, dashZ + 0.22);
  bodyGroup.add(dashTrim);

  const consoleBox = new THREE.Mesh(tg(new THREE.BoxGeometry(0.32, 0.26, 1.1)), interiorLeatherMat);
  consoleBox.position.set(0, cabinBottomY - 0.06, cabZ - 0.02);
  bodyGroup.add(consoleBox);

  const gearShifter = new THREE.Group();
  gearShifter.position.set(0, cabinBottomY + 0.07, cabZ - 0.14);
  const stalk = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.015, 0.02, 0.18, 8)), chromeMat);
  stalk.position.y = 0.09;
  gearShifter.add(stalk);
  const knob = new THREE.Mesh(tg(new THREE.SphereGeometry(0.042, 12, 10)), dashAccentMat);
  knob.position.y = 0.19;
  gearShifter.add(knob);
  bodyGroup.add(gearShifter);

  const dashCanvas = document.createElement('canvas');
  dashCanvas.width = 512;
  dashCanvas.height = 192;
  const dashCtx = dashCanvas.getContext('2d')!;
  const dashTex = new THREE.CanvasTexture(dashCanvas);
  dashTex.colorSpace = THREE.SRGBColorSpace;
  texs.push(dashTex);

  const clusterScreen = new THREE.Mesh(
    tg(new THREE.PlaneGeometry(0.36, 0.135)),
    tm(new THREE.MeshBasicMaterial({ map: dashTex }))
  );
  clusterScreen.position.set(spec.cockpitEyeX, dashY + 0.095, dashZ + 0.232);
  bodyGroup.add(clusterScreen);

  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(spec.cockpitEyeX, dashY + 0.06, dashZ + 0.34);
  steeringWheel.rotation.x = -0.32;
  steeringWheel.add(new THREE.Mesh(tg(new THREE.TorusGeometry(0.165, 0.022, 10, 28)), interiorLeatherMat));
  const hub = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 14)), trimGlossMat);
  hub.rotation.x = Math.PI / 2;
  steeringWheel.add(hub);
  const topMark = new THREE.Mesh(
    tg(new THREE.BoxGeometry(0.025, 0.052, 0.052)),
    tm(new THREE.MeshStandardMaterial({ color: 0xe59a38, roughness: 0.4 }))
  );
  topMark.position.y = 0.165;
  steeringWheel.add(topMark);
  for (const ang of [0, Math.PI, -Math.PI / 2]) {
    const spoke = new THREE.Mesh(tg(new THREE.BoxGeometry(0.14, 0.025, 0.022)), chromeMat);
    spoke.rotation.z = ang;
    spoke.position.set(Math.cos(ang) * 0.08, Math.sin(ang) * 0.08, 0);
    steeringWheel.add(spoke);
  }
  bodyGroup.add(steeringWheel);

  const rearMirrorHousing = new THREE.Mesh(tg(new THREE.BoxGeometry(0.28, 0.08, 0.04)), trimGlossMat);
  rearMirrorHousing.position.set(0, roofY - 0.12, dashZ + 0.12);
  bodyGroup.add(rearMirrorHousing);
  const rearMirrorGlass = new THREE.Mesh(tg(new THREE.PlaneGeometry(0.25, 0.064)), mirrorSurfaceMat);
  rearMirrorGlass.position.set(0, roofY - 0.12, dashZ + 0.142);
  bodyGroup.add(rearMirrorGlass);

  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(tg(new THREE.BoxGeometry(0.16, 0.06, 0.08)), paintMat);
    arm.position.set(side * (halfW + 0.06), cabinBottomY + 0.08, dashZ + 0.02);
    bodyGroup.add(arm);
    const housing = new THREE.Mesh(tg(new THREE.BoxGeometry(0.22, 0.14, 0.11)), paintMat);
    housing.position.set(side * (halfW + 0.15), cabinBottomY + 0.1, dashZ + 0.03);
    bodyGroup.add(housing);
    const glass = new THREE.Mesh(tg(new THREE.PlaneGeometry(0.18, 0.11)), mirrorSurfaceMat);
    glass.position.set(side * (halfW + 0.15), cabinBottomY + 0.1, dashZ + 0.088);
    bodyGroup.add(glass);
  }

  const wiperLeft = new THREE.Group();
  wiperLeft.position.set(-0.34, cabinBottomY + 0.06, cabZ - cabL * 0.56);
  const wBladeL = new THREE.Mesh(tg(new THREE.BoxGeometry(0.56, 0.024, 0.024)), trimGlossMat);
  wBladeL.position.set(0.26, 0.02, 0);
  wiperLeft.add(wBladeL);
  bodyGroup.add(wiperLeft);

  const wiperRight = new THREE.Group();
  wiperRight.position.set(0.16, cabinBottomY + 0.06, cabZ - cabL * 0.56);
  const wBladeR = new THREE.Mesh(tg(new THREE.BoxGeometry(0.56, 0.024, 0.024)), trimGlossMat);
  wBladeR.position.set(0.26, 0.02, 0);
  wiperRight.add(wBladeR);
  bodyGroup.add(wiperRight);

  for (const sx of [-0.42, 0.42]) {
    const seatBack = new THREE.Mesh(tg(new THREE.BoxGeometry(0.46, 0.54, 0.12)), interiorLeatherMat);
    seatBack.position.set(sx, cabinBottomY + 0.1, cabZ + 0.25);
    seatBack.rotation.x = 0.16;
    bodyGroup.add(seatBack);
  }

  // 7. SCULPTED TREADED WHEELS (tread texture + concave multi-spoke rim + ventilated brake disc + caliper)
  const wheels: THREE.Group[] = [];
  const wheelRollGroups: THREE.Group[] = [];
  const wheelPositions: [number, number, number][] = [
    [-halfTrack, spec.wheelRadius, -halfWB],
    [halfTrack, spec.wheelRadius, -halfWB],
    [-halfTrack, spec.wheelRadius, halfWB],
    [halfTrack, spec.wheelRadius, halfWB],
  ];

  const tireW = config.vehicleId === 'maghreb_gt' ? 0.3 : 0.32;
  const tireGeo = tg(new THREE.CylinderGeometry(spec.wheelRadius, spec.wheelRadius, tireW, 28, 1, false));
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = tg(new THREE.CylinderGeometry(spec.wheelRadius * 0.65, spec.wheelRadius * 0.65, tireW + 0.02, 22));
  rimGeo.rotateZ(Math.PI / 2);
  const spokeCount = config.rimStyle === 'offroad' ? 6 : config.rimStyle === 'sport' ? 5 : config.rimStyle === 'aero' ? 8 : 7;
  const discGeo = tg(new THREE.CylinderGeometry(spec.wheelRadius * 0.48, spec.wheelRadius * 0.48, 0.06, 20));
  discGeo.rotateZ(Math.PI / 2);
  const tireMats = [tireMat, sidewallMat, sidewallMat];

  wheelPositions.forEach(([wx, wy, wz]) => {
    const steerGroup = new THREE.Group();
    steerGroup.position.set(wx, wy, wz);
    const rollGroup = new THREE.Group();
    steerGroup.add(rollGroup);

    const tire = new THREE.Mesh(tireGeo, tireMats);
    tire.castShadow = true;
    tire.receiveShadow = true;
    rollGroup.add(tire);

    const disc = new THREE.Mesh(discGeo, brakeDiscMat);
    disc.position.x = wx < 0 ? 0.04 : -0.04;
    rollGroup.add(disc);

    const caliper = new THREE.Mesh(tg(new THREE.BoxGeometry(0.11, 0.17, 0.15)), caliperMat);
    caliper.position.set(wx < 0 ? -0.04 : 0.04, 0.12, -spec.wheelRadius * 0.32);
    steerGroup.add(caliper);

    const rimBarrel = new THREE.Mesh(rimGeo, rimMat);
    rollGroup.add(rimBarrel);

    // Outer chrome rim lip ring
    const lipGeo = tg(new THREE.TorusGeometry(spec.wheelRadius * 0.64, 0.018, 8, 28));
    lipGeo.rotateY(Math.PI / 2);
    const faceX = wx < 0 ? -tireW * 0.5 - 0.012 : tireW * 0.5 + 0.012;
    const lip = new THREE.Mesh(lipGeo, chromeMat);
    lip.position.x = faceX;
    rollGroup.add(lip);

    for (let s = 0; s < spokeCount; s++) {
      const ang = (s / spokeCount) * Math.PI * 2;
      const spoke = new THREE.Mesh(
        tg(new THREE.BoxGeometry(0.032, spec.wheelRadius * 0.62, 0.056)),
        chromeMat
      );
      spoke.position.set(faceX, Math.cos(ang) * spec.wheelRadius * 0.3, Math.sin(ang) * spec.wheelRadius * 0.3);
      spoke.rotation.x = ang;
      rollGroup.add(spoke);
    }

    // Center hub cap
    const hubCap = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.075, 0.08, 0.05, 14)), chromeMat);
    hubCap.rotation.z = Math.PI / 2;
    hubCap.position.x = faceX;
    rollGroup.add(hubCap);

    root.add(steerGroup);
    wheels.push(steerGroup);
    wheelRollGroups.push(rollGroup);
  });

  let lastDashDraw = 0;
  function drawDashboard(speedKmh: number, rpm: number, gear: number, blinker: BlinkerState, headlights: HeadlightMode, blinkOn: boolean) {
    dashCtx.fillStyle = '#0c0e12';
    dashCtx.fillRect(0, 0, 512, 192);
    dashCtx.strokeStyle = 'rgba(229,154,56,0.45)';
    dashCtx.lineWidth = 3;
    dashCtx.strokeRect(4, 4, 504, 184);

    const rpmFrac = Math.min(1, Math.max(0, rpm / spec.maxRpm));
    dashCtx.fillStyle = '#1d2129';
    dashCtx.fillRect(28, 22, 456, 18);
    dashCtx.fillStyle = rpmFrac > 0.85 ? '#ef4444' : '#e59a38';
    dashCtx.fillRect(28, 22, 456 * rpmFrac, 18);

    dashCtx.fillStyle = '#f3efe8';
    dashCtx.font = '700 84px "Chakra Petch", sans-serif';
    dashCtx.textAlign = 'center';
    dashCtx.fillText(String(Math.round(Math.abs(speedKmh))), 256, 130);
    dashCtx.fillStyle = '#9aa0ad';
    dashCtx.font = '600 20px sans-serif';
    dashCtx.fillText('KM/H', 256, 160);

    const gearText = gear === -1 ? 'R' : gear === 0 ? 'N' : String(gear);
    dashCtx.fillStyle = '#e59a38';
    dashCtx.font = '700 54px "Chakra Petch", sans-serif';
    dashCtx.textAlign = 'left';
    dashCtx.fillText(gearText, 44, 132);
    dashCtx.fillStyle = '#8b919d';
    dashCtx.font = '600 18px sans-serif';
    dashCtx.fillText('RAPPORT', 36, 160);

    if ((blinker === 'left' || blinker === 'hazard') && blinkOn) {
      dashCtx.fillStyle = '#34d399';
      dashCtx.font = '700 32px sans-serif';
      dashCtx.fillText('◀', 120, 118);
    }
    if ((blinker === 'right' || blinker === 'hazard') && blinkOn) {
      dashCtx.fillStyle = '#34d399';
      dashCtx.font = '700 32px sans-serif';
      dashCtx.textAlign = 'right';
      dashCtx.fillText('▶', 392, 118);
    }
    dashCtx.textAlign = 'right';
    dashCtx.fillStyle = headlights === 'high' ? '#60a5fa' : headlights === 'low' ? '#34d399' : '#3a3f4a';
    dashCtx.font = '700 20px sans-serif';
    dashCtx.fillText(headlights === 'high' ? 'PLEINS PHARES' : headlights === 'low' ? 'FEUX' : 'OFF', 476, 130);
    dashCtx.fillStyle = '#9aa0ad';
    dashCtx.font = '600 18px sans-serif';
    dashCtx.fillText(`${Math.round(rpm)} tr/m`, 476, 160);
    dashTex.needsUpdate = true;
  }

  const updateVisuals: VehicleHandles['updateVisuals'] = ({
    steer,
    wheelSpin,
    pitch,
    roll,
    speedKmh,
    rpm,
    gear,
    braking,
    blinker,
    headlights,
    wipers,
    time,
    isCockpit,
    sunY,
  }) => {
    bodyGroup.rotation.x = pitch;
    bodyGroup.rotation.z = roll;

    const maxSteerRad = 0.56;
    wheels[0].rotation.y = -steer * maxSteerRad;
    wheels[1].rotation.y = -steer * maxSteerRad;
    for (let i = 0; i < 4; i++) {
      wheelRollGroups[i].rotation.x = -wheelSpin;
    }

    steeringWheel.rotation.z = steer * 2.15;
    gearShifter.rotation.x = gear === -1 ? 0.24 : gear === 0 ? 0 : gear % 2 === 1 ? -0.18 : 0.16;

    if (wipers) {
      const swipe = Math.sin(time * 4.6) * 0.5 + 0.5;
      const ang = -0.12 + swipe * 1.48;
      wiperLeft.rotation.z = ang;
      wiperRight.rotation.z = ang;
    } else {
      wiperLeft.rotation.z += (-0.08 - wiperLeft.rotation.z) * 0.14;
      wiperRight.rotation.z += (-0.08 - wiperRight.rotation.z) * 0.14;
    }

    const nightBoost = sunY < 0.08 ? 1.55 : 0.85;
    const beamPower = headlights === 'high' ? 98 * nightBoost : headlights === 'low' ? 48 * nightBoost : 0;
    headlightBulbMat.emissiveIntensity = headlights === 'high' ? 5.2 : headlights === 'low' ? 2.8 : 0.2;
    hlHaloMat.opacity = headlights === 'high' ? 0.85 : headlights === 'low' ? (sunY < 0.2 ? 0.55 : 0.22) : 0;

    for (const sp of headlightSpots) {
      sp.intensity = beamPower;
      sp.distance = headlights === 'high' ? 125 : 74;
      sp.angle = headlights === 'high' ? Math.PI * 0.28 : Math.PI * 0.21;
    }
    for (const cone of highBeamCones) {
      cone.visible = headlights !== 'off' && (sunY < 0.22 || headlights === 'high');
    }

    brakeLightMat.emissiveIntensity = braking ? 4.8 : headlights !== 'off' ? 1.45 : 0.25;
    brHaloMat.opacity = braking ? 0.68 : headlights !== 'off' ? 0.28 : 0.0;
    reverseLightMat.emissiveIntensity = gear === -1 ? 3.2 : 0;

    const blinkOn = Math.floor(time * 3.0) % 2 === 0;
    blinkerLeftMat.emissiveIntensity = (blinker === 'left' || blinker === 'hazard') && blinkOn ? 4.0 : 0;
    blinkerRightMat.emissiveIntensity = (blinker === 'right' || blinker === 'hazard') && blinkOn ? 4.0 : 0;

    if (isCockpit && time - lastDashDraw > 0.055) {
      lastDashDraw = time;
      drawDashboard(speedKmh, rpm, gear, blinker, headlights, blinkOn);
    }
  };

  drawDashboard(0, spec.idleRpm, 0, 'off', 'low', false);

  return {
    root,
    bodyGroup,
    wheels,
    wheelRollGroups,
    steeringWheel,
    gearShifter,
    wiperLeft,
    wiperRight,
    mirrorSurfaceMat,
    headlightSpots,
    headlightBulbMat,
    headlightHalos,
    highBeamCones,
    brakeLightMat,
    brakeHalos,
    reverseLightMat,
    blinkerLeftMat,
    blinkerRightMat,
    dashCanvas,
    dashCtx,
    dashTex,
    spec,
    updateVisuals,
    setMirrorTexture: (tex: THREE.Texture) => {
      mirrorSurfaceMat.map = tex;
      mirrorSurfaceMat.color.setHex(0xffffff);
      mirrorSurfaceMat.needsUpdate = true;
    },
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
    },
  };
}

export function buildAvatar(config: AvatarConfig): {
  group: THREE.Group;
  updateIdle: (time: number) => void;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const tg = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const tm = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const skinMat = tm(new THREE.MeshStandardMaterial({ color: new THREE.Color(config.skinTone), roughness: 0.65 }));
  const jacketMat = tm(new THREE.MeshStandardMaterial({ color: new THREE.Color(config.jacketColor), roughness: 0.58 }));
  const pantsMat = tm(new THREE.MeshStandardMaterial({ color: new THREE.Color(config.pantsColor), roughness: 0.8 }));
  const bootMat = tm(new THREE.MeshStandardMaterial({ color: 0x1a1816, roughness: 0.7 }));
  const headMat = tm(new THREE.MeshStandardMaterial({ color: new THREE.Color(config.headwearColor), roughness: 0.88 }));
  const glassesMat = tm(new THREE.MeshStandardMaterial({ color: 0x101318, roughness: 0.12, metalness: 0.9 }));

  for (const lx of [-0.11, 0.11]) {
    const leg = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.085, 0.068, 0.82, 10)), pantsMat);
    leg.position.set(lx, 0.48, 0);
    leg.castShadow = true;
    group.add(leg);
    const boot = new THREE.Mesh(tg(new THREE.BoxGeometry(0.14, 0.12, 0.24)), bootMat);
    boot.position.set(lx, 0.06, 0.04);
    boot.castShadow = true;
    group.add(boot);
  }

  const upper = new THREE.Group();
  upper.position.y = 0.88;
  group.add(upper);

  const torso = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.22, 0.18, 0.62, 12)), jacketMat);
  torso.position.y = 0.31;
  torso.castShadow = true;
  upper.add(torso);

  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.058, 0.05, 0.56, 8)), jacketMat);
    arm.position.set(sx * 0.26, 0.29, sx < 0 ? 0.02 : -0.02);
    arm.rotation.z = sx * 0.16;
    arm.castShadow = true;
    upper.add(arm);
    const hand = new THREE.Mesh(tg(new THREE.SphereGeometry(0.048, 10, 8)), skinMat);
    hand.position.set(sx * 0.31, 0.02, sx < 0 ? 0.02 : -0.02);
    upper.add(hand);
  }

  const head = new THREE.Mesh(tg(new THREE.SphereGeometry(0.145, 16, 14)), skinMat);
  head.position.y = 0.78;
  head.castShadow = true;
  upper.add(head);

  if (config.sunglasses) {
    const shades = new THREE.Mesh(tg(new THREE.BoxGeometry(0.22, 0.055, 0.08)), glassesMat);
    shades.position.set(0, 0.79, 0.12);
    upper.add(shades);
  }

  if (config.headwear === 'cheche') {
    const wrap = new THREE.Mesh(tg(new THREE.TorusGeometry(0.135, 0.062, 10, 18)), headMat);
    wrap.rotation.x = Math.PI / 2;
    wrap.position.set(0, 0.87, 0);
    upper.add(wrap);
    const scarfNeck = new THREE.Mesh(tg(new THREE.TorusGeometry(0.125, 0.055, 8, 16)), headMat);
    scarfNeck.rotation.x = Math.PI / 2;
    scarfNeck.position.set(0, 0.63, 0.01);
    upper.add(scarfNeck);
    const drape = new THREE.Mesh(tg(new THREE.BoxGeometry(0.14, 0.3, 0.04)), headMat);
    drape.position.set(0.07, 0.5, 0.16);
    drape.rotation.z = -0.14;
    upper.add(drape);
  } else if (config.headwear === 'cap') {
    const crown = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.148, 0.15, 0.1, 14)), headMat);
    crown.position.set(0, 0.89, 0);
    upper.add(crown);
    const brim = new THREE.Mesh(tg(new THREE.BoxGeometry(0.22, 0.02, 0.18)), headMat);
    brim.position.set(0, 0.86, 0.14);
    upper.add(brim);
  } else {
    const hair = new THREE.Mesh(tg(new THREE.SphereGeometry(0.148, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)), bootMat);
    hair.position.set(0, 0.81, -0.01);
    upper.add(hair);
  }

  return {
    group,
    updateIdle: (time: number) => {
      upper.position.y = 0.88 + Math.sin(time * 2.1) * 0.012;
      group.rotation.y = Math.sin(time * 0.55) * 0.06;
    },
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
