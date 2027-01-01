import * as THREE from 'three';
import {
  OSM_BARRIERS,
  OSM_BUILDINGS,
  OSM_SCHOOL_POLY,
} from './tabounteOsmData';
import {
  ROAD_PATHS,
  SPEED_BUMPS,
  WATER_LEVEL_Y,
  getNearestRoad,
  sampleGroundHeight,
  sampleNaturalTerrainHeight,
  samplePolyline,
  type BoxCollider,
  type PhysicsColliders,
  type WallSegmentCollider,
  type WorldCollider,
} from './terrain';
import type { ProceduralTexturePack } from './textures';

export interface WorldHandles {
  group: THREE.Group;
  colliders: PhysicsColliders;
  streetLampEmissiveMat: THREE.MeshStandardMaterial;
  buildingMat: THREE.MeshStandardMaterial;
  kasbahUplightMat: THREE.MeshStandardMaterial;
  skyMesh: THREE.Mesh;
  skyUniforms: {
    uSunDir: { value: THREE.Vector3 };
    uDayFactor: { value: number };
    uSunsetFactor: { value: number };
    uTime: { value: number };
  };
  waterMesh: THREE.Mesh;
  streetLights: THREE.PointLight[];
  updateNightFactor: (nightFactor: number, elapsed: number) => void;
  dispose: () => void;
}

function makeSeed(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createRoadSignTexture(
  title: string,
  subtitle: string,
  bg = '#15543e',
  accent = '#f3efe8'
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 172);
  ctx.fillStyle = accent;
  ctx.font = '700 40px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 84);
  ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#e5cf9c';
  ctx.fillText(subtitle, 256, 138);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function pointInPolygon(x: number, z: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function buildOuarzazateWorld(
  textures: ProceduralTexturePack,
  isSoftwareGl: boolean
): WorldHandles {
  const group = new THREE.Group();
  const circles: WorldCollider[] = [];
  const boxes: BoxCollider[] = [];
  const walls: WallSegmentCollider[] = [];
  const colliders: PhysicsColliders = { circles, boxes, walls };

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTex: THREE.Texture[] = [];
  const haloSprites: THREE.Sprite[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };

  // Shared Matte Architectural PBR Materials
  const piseRoseMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd19c7b,
      map: textures.piseAlbedo,
      bumpMap: textures.piseBump,
      roughnessMap: textures.piseRoughness,
      bumpScale: 0.28,
      roughness: 0.96,
      metalness: 0.01,
    })
  );
  const limeTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6d6be,
      bumpMap: textures.piseBump,
      bumpScale: 0.08,
      roughness: 0.92,
      metalness: 0.01,
    })
  );
  const concreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb1a495,
      bumpMap: textures.piseBump,
      bumpScale: 0.14,
      roughness: 0.92,
      metalness: 0.02,
    })
  );
  const darkIronMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b1c20,
      roughness: 0.45,
      metalness: 0.82,
    })
  );
  const buildingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd8c3a5,
      map: textures.piseAlbedo,
      bumpMap: textures.piseBump,
      roughnessMap: textures.piseRoughness,
      emissiveMap: textures.buildingFacadeNight,
      emissive: new THREE.Color(0xffb45c),
      emissiveIntensity: 0,
      bumpScale: 0.18,
      roughness: 0.94,
      metalness: 0.01,
    })
  );
  const kasbahUplightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b2a1c,
      emissive: new THREE.Color(0xffaa44),
      emissiveIntensity: 0,
      roughness: 0.5,
      metalness: 0.5,
    })
  );
  const streetLampEmissiveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff3dc,
      emissive: new THREE.Color(0xffc06a),
      emissiveIntensity: 0,
      roughness: 0.15,
      toneMapped: false,
    })
  );
  const haloSpriteMat = trackMat(
    new THREE.SpriteMaterial({
      map: textures.glowHalo,
      color: 0xffc670,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );

  // 1. CINEMATIC DESERT SKY DOME SHADER
  const skyUniforms = {
    uSunDir: { value: new THREE.Vector3(0.7, 0.22, -0.6).normalize() },
    uDayFactor: { value: 0.8 },
    uSunsetFactor: { value: 0.6 },
    uTime: { value: 0 },
  };
  const skyMat = trackMat(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: skyUniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = normalize(wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        varying vec3 vWorldPos;
        uniform vec3 uSunDir;
        uniform float uDayFactor;
        uniform float uSunsetFactor;
        uniform float uTime;

        float hash(vec3 p) {
          p = fract(p * vec3(443.897, 441.423, 437.195));
          p += dot(p, p.yzx + 19.19);
          return fract((p.x + p.y) * p.z);
        }

        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453);
          float b = fract(sin(dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5453);
          float c = fract(sin(dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
          float d = fract(sin(dot(i + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, 0.0, 1.0);

          vec3 dayZenith = vec3(0.16, 0.36, 0.68);
          vec3 dayHorizon = vec3(0.84, 0.72, 0.56);
          vec3 sunsetZenith = vec3(0.15, 0.16, 0.34);
          vec3 sunsetHorizon = vec3(0.95, 0.44, 0.19);
          vec3 nightZenith = vec3(0.015, 0.024, 0.055);
          vec3 nightHorizon = vec3(0.06, 0.075, 0.14);

          vec3 zenith = mix(nightZenith, dayZenith, uDayFactor);
          zenith = mix(zenith, sunsetZenith, uSunsetFactor * 0.7);
          vec3 horizon = mix(nightHorizon, dayHorizon, uDayFactor);
          horizon = mix(horizon, sunsetHorizon, uSunsetFactor * 0.85);

          vec3 col = mix(horizon, zenith, pow(h, 0.52));

          // Soft desert cirrus cloud wisps
          if (dir.y > 0.03) {
            vec2 cuv = dir.xz / (dir.y + 0.18) * 1.45 + vec2(uTime * 0.004, 0.0);
            float cl = noise2(cuv) * 0.6 + noise2(cuv * 2.4 + 3.1) * 0.4;
            float cloudAlpha = smoothstep(0.56, 0.84, cl) * smoothstep(0.03, 0.25, dir.y) * (0.28 + uDayFactor * 0.18);
            vec3 cloudCol = mix(vec3(0.12, 0.14, 0.2), mix(vec3(0.95, 0.91, 0.85), vec3(1.0, 0.62, 0.36), uSunsetFactor), uDayFactor + uSunsetFactor * 0.3);
            col = mix(col, cloudCol, cloudAlpha);
          }

          // Sun disk & warm atmospheric halo
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          col += vec3(1.0, 0.56, 0.24) * pow(sunDot, 16.0) * (0.25 + uSunsetFactor * 0.55) * step(-0.08, uSunDir.y);
          col += vec3(1.4, 1.05, 0.68) * smoothstep(0.9972, 0.9994, sunDot) * step(-0.02, uSunDir.y);

          // Twinkling night stars
          if (uDayFactor < 0.35 && dir.y > 0.06) {
            vec3 starCell = floor(dir * 260.0);
            float rnd = hash(starCell);
            if (rnd > 0.993) {
              float tw = 0.6 + 0.4 * sin(uTime * 3.0 + rnd * 80.0);
              col += vec3(0.95, 0.92, 0.85) * (1.0 - uDayFactor / 0.35) * tw * smoothstep(0.06, 0.3, dir.y);
            }
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  const skyMesh = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(2100, 32, 20)), skyMat);
  group.add(skyMesh);

  // 2. STONY BEIGE/OCHRE TABOUNTE TERRAIN & HIGH ATLAS HORIZON
  const terrainSize = 2150;
  const terrainSegs = isSoftwareGl ? 96 : 152;
  const terrainGeo = trackGeo(new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs));
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const tmpCol = new THREE.Color();
  const cSoil = new THREE.Color(0xc8a47c);   // stony Tabounte beige-ochre soil
  const cDirt = new THREE.Color(0xb2875d);   // dusty packed earth
  const cRock = new THREE.Color(0x915b3b);   // rocky Atlas foothills
  const cPeak = new THREE.Color(0x6e4b3c);   // High Atlas dark ridge

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = sampleNaturalTerrainHeight(x, z);
    posAttr.setY(i, y);

    if (y > 68) {
      tmpCol.copy(cRock).lerp(cPeak, Math.min(1, (y - 68) / 80));
    } else if (y > 16) {
      tmpCol.copy(cDirt).lerp(cRock, Math.min(1, (y - 16) / 52));
    } else {
      const micro = 0.5 + 0.5 * Math.sin(x * 0.045 + z * 0.032) * Math.cos(x * 0.028 - z * 0.05);
      tmpCol.copy(cSoil).lerp(cDirt, micro * 0.45);
    }
    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.sandAlbedo,
      bumpMap: textures.sandBump,
      bumpScale: 0.45,
      vertexColors: true,
      roughness: 0.98,
      metalness: 0.01,
    })
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // Unused dummy water mesh to preserve WorldHandles interface cleanly
  const waterGeo = trackGeo(new THREE.PlaneGeometry(10, 10));
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = trackMat(new THREE.MeshBasicMaterial({ visible: false }));
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = WATER_LEVEL_Y;
  group.add(waterMesh);

  // 3. REAL OPENSTREETMAP ROADS (STRICT SURFACE CLASSIFICATION!)
  // Asphalt ONLY on true paved roads (RN9 primary / tertiary);
  // Every neighborhood street, lane & track stays pure ochre packed-earth (*terre battue*).
  const asphaltRoadMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9ca1aa,
      map: textures.roadMarkingAlbedo,
      bumpMap: textures.asphaltBump,
      bumpScale: 0.16,
      roughnessMap: textures.roadMarkingRoughness,
      roughness: 0.9,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const dirtTrackMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb98d62,
      map: textures.sandAlbedo,
      bumpMap: textures.sandBump,
      bumpScale: 0.28,
      roughness: 0.99,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const shoulderMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa9805a,
      map: textures.sandAlbedo,
      bumpMap: textures.sandBump,
      bumpScale: 0.24,
      roughness: 0.98,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  // Batch asphalt & dirt roads separately for super crisp rendering and tiny draw-call count!
  const asphaltPos: number[] = [];
  const asphaltUvs: number[] = [];
  const asphaltIdx: number[] = [];
  const shoulderPos: number[] = [];
  const shoulderUvs: number[] = [];
  const shoulderIdx: number[] = [];
  const dirtPos: number[] = [];
  const dirtUvs: number[] = [];
  const dirtIdx: number[] = [];

  for (const road of ROAD_PATHS) {
    if (road.points.length < 2) continue;
    const samples = samplePolyline(road.points, road.isPiste ? 9 : 10);
    if (samples.length < 2) continue;
    const halfW = road.width * 0.5;
    const shHalfW = halfW + 2.2;
    let distAcc = 0;

    const targetPos = road.isPiste ? dirtPos : asphaltPos;
    const targetUvs = road.isPiste ? dirtUvs : asphaltUvs;
    const targetIdx = road.isPiste ? dirtIdx : asphaltIdx;
    const baseVert = targetPos.length / 3;
    const shBaseVert = shoulderPos.length / 3;

    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      if (i > 0) distAcc += Math.hypot(s.x - samples[i - 1].x, s.z - samples[i - 1].z);
      const nx = -s.tz;
      const nz = s.tx;
      const lx = s.x + nx * halfW;
      const lz = s.z + nz * halfW;
      const rx = s.x - nx * halfW;
      const rz = s.z - nz * halfW;
      const yMax = Math.max(
        sampleNaturalTerrainHeight(lx, lz),
        sampleNaturalTerrainHeight(rx, rz),
        sampleNaturalTerrainHeight(s.x, s.z)
      ) + (road.isPiste ? 0.055 : 0.11);

      targetPos.push(lx, yMax, lz, rx, yMax, rz);
      targetUvs.push(0, distAcc / (road.isPiste ? 12 : 16), 1, distAcc / (road.isPiste ? 12 : 16));

      if (!road.isPiste) {
        const slx = s.x + nx * shHalfW;
        const slz = s.z + nz * shHalfW;
        const srx = s.x - nx * shHalfW;
        const srz = s.z - nz * shHalfW;
        shoulderPos.push(slx, yMax - 0.04, slz, srx, yMax - 0.04, srz);
        shoulderUvs.push(0, distAcc / 14, 1, distAcc / 14);
      }

      if (i < samples.length - 1) {
        const b = baseVert + i * 2;
        // CCW upward-facing winding (+Y)
        targetIdx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
        if (!road.isPiste) {
          const sb = shBaseVert + i * 2;
          shoulderIdx.push(sb, sb + 2, sb + 1, sb + 1, sb + 2, sb + 3);
        }
      }
    }
  }

  if (dirtIdx.length > 0) {
    const dGeo = trackGeo(new THREE.BufferGeometry());
    dGeo.setAttribute('position', new THREE.Float32BufferAttribute(dirtPos, 3));
    dGeo.setAttribute('uv', new THREE.Float32BufferAttribute(dirtUvs, 2));
    dGeo.setIndex(dirtIdx);
    dGeo.computeVertexNormals();
    const dMesh = new THREE.Mesh(dGeo, dirtTrackMat);
    dMesh.receiveShadow = true;
    group.add(dMesh);
  }
  if (shoulderIdx.length > 0) {
    const sGeo = trackGeo(new THREE.BufferGeometry());
    sGeo.setAttribute('position', new THREE.Float32BufferAttribute(shoulderPos, 3));
    sGeo.setAttribute('uv', new THREE.Float32BufferAttribute(shoulderUvs, 2));
    sGeo.setIndex(shoulderIdx);
    sGeo.computeVertexNormals();
    const sMesh = new THREE.Mesh(sGeo, shoulderMat);
    sMesh.receiveShadow = true;
    group.add(sMesh);
  }
  if (asphaltIdx.length > 0) {
    const aGeo = trackGeo(new THREE.BufferGeometry());
    aGeo.setAttribute('position', new THREE.Float32BufferAttribute(asphaltPos, 3));
    aGeo.setAttribute('uv', new THREE.Float32BufferAttribute(asphaltUvs, 2));
    aGeo.setIndex(asphaltIdx);
    aGeo.computeVertexNormals();
    const aMesh = new THREE.Mesh(aGeo, asphaltRoadMat);
    aMesh.receiveShadow = true;
    group.add(aMesh);
  }

  // 3b. SPEED BUMPS (*dos-d'âne*) on real paved RN9 asphalt approach
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 64;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#2d2f34';
  bctx.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 8; i++) {
    bctx.fillStyle = i % 2 === 0 ? '#e8b931' : '#f1ede4';
    bctx.fillRect(i * 32 + 4, 8, 24, 48);
  }
  const bumpTex = new THREE.CanvasTexture(bumpCanvas);
  bumpTex.colorSpace = THREE.SRGBColorSpace;
  disposableTex.push(bumpTex);
  const bumpMat = trackMat(new THREE.MeshStandardMaterial({ map: bumpTex, roughness: 0.84 }));
  const bollardYellowMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xebb72f, roughness: 0.52 }));
  const bollardGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 0.95, 8));

  for (const sb of SPEED_BUMPS) {
    const gy = sampleNaturalTerrainHeight(sb.x, sb.z);
    const humpGeo = trackGeo(
      new THREE.CylinderGeometry(sb.length * 0.5, sb.length * 0.5, sb.width, 12, 1, false, 0, Math.PI)
    );
    humpGeo.rotateZ(Math.PI / 2);
    humpGeo.scale(1, (sb.height * 1.15) / (sb.length * 0.5), 1);
    const hump = new THREE.Mesh(humpGeo, bumpMat);
    hump.position.set(sb.x, gy + 0.11, sb.z);
    hump.rotation.y = sb.rotY;
    hump.receiveShadow = true;
    group.add(hump);

    const cos = Math.cos(sb.rotY);
    const sin = Math.sin(sb.rotY);
    for (const side of [-1, 1]) {
      const off = side * (sb.width * 0.5 + 0.55);
      const bx = sb.x + off * cos;
      const bz = sb.z - off * sin;
      const by = sampleNaturalTerrainHeight(bx, bz);
      const post = new THREE.Mesh(bollardGeo, bollardYellowMat);
      post.position.set(bx, by + 0.45, bz);
      post.castShadow = !isSoftwareGl;
      group.add(post);
      circles.push({ x: bx, z: bz, radius: 0.25, label: 'Borne' });
    }
  }

  // 4. ALL 503 REAL OPENSTREETMAP TABOUNTE BUILDINGS (Instanced + EXACT ROTATED OBB COLLIDERS!)
  const houseSandMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdcc4a0,
      map: textures.piseAlbedo,
      bumpMap: textures.piseBump,
      roughnessMap: textures.piseRoughness,
      bumpScale: 0.16,
      roughness: 0.94,
    })
  );
  const houseOchreMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcda075,
      map: textures.piseAlbedo,
      bumpMap: textures.piseBump,
      roughnessMap: textures.piseRoughness,
      bumpScale: 0.18,
      roughness: 0.95,
    })
  );
  const houseCreamMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xeae2d3,
      bumpMap: textures.piseBump,
      roughnessMap: textures.piseRoughness,
      bumpScale: 0.12,
      roughness: 0.92,
    })
  );
  const schoolWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf1ece1,
      bumpMap: textures.piseBump,
      roughnessMap: textures.piseRoughness,
      bumpScale: 0.1,
      roughness: 0.9,
    })
  );
  const blackTankMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.52 }));
  const dishMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd4d6da, roughness: 0.38, metalness: 0.35 }));
  const winDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x222933, roughness: 0.38, metalness: 0.45 }));

  const shadeGroups: [number, number, number, number, number, number, number][][] = [[], [], [], []];
  for (const b of OSM_BUILDINGS) {
    const shade = Math.min(3, Math.max(0, b[6]));
    shadeGroups[shade].push(b);
    // Register exact oriented bounding box collider for 100% of real buildings!
    boxes.push({
      cx: b[0],
      cz: b[1],
      hx: b[2],
      hz: b[3],
      rotY: b[4],
      label: shade === 3 ? 'Bâtiment Lycée' : 'Maison Tabounte',
    });
  }

  const unitBoxGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const parapetGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const tankGeo = trackGeo(new THREE.CylinderGeometry(0.62, 0.62, 1.15, 8));
  const dishGeo = trackGeo(new THREE.CylinderGeometry(0.55, 0.12, 0.16, 8));
  const shadeMats = [houseSandMat, houseOchreMat, houseCreamMat, schoolWallMat];
  const dummy = new THREE.Object3D();

  // Rooftop details pools
  const tankMatrices: THREE.Matrix4[] = [];
  const dishMatrices: THREE.Matrix4[] = [];
  const parapetMatrices: THREE.Matrix4[] = [];
  const winMatrices: THREE.Matrix4[] = [];

  shadeGroups.forEach((items, shadeIdx) => {
    if (items.length === 0) return;
    const inst = new THREE.InstancedMesh(unitBoxGeo, shadeMats[shadeIdx], items.length);
    inst.castShadow = !isSoftwareGl;
    inst.receiveShadow = true;

    items.forEach((b, i) => {
      const [cx, cz, hx, hz, rotY, h] = b;
      const w = hx * 2;
      const d = hz * 2;
      const gy = sampleNaturalTerrainHeight(cx, cz);

      dummy.position.set(cx, gy + h * 0.5 - 0.1, cz);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(w, h + 0.2, d);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);

      // Flat rooftop parapet rim (*acrotère*)
      dummy.position.set(cx, gy + h + 0.32, cz);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(w + 0.24, 0.62, d + 0.24);
      dummy.updateMatrix();
      parapetMatrices.push(dummy.matrix.clone());

      // Window band strips on taller houses & school wings
      if (h >= 5.0 && (w > 6 || d > 6)) {
        const longAlongX = w >= d;
        dummy.position.set(cx, gy + h * 0.62, cz);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(
          longAlongX ? w * 0.86 : w + 0.08,
          0.95,
          longAlongX ? d + 0.08 : d * 0.86
        );
        dummy.updateMatrix();
        winMatrices.push(dummy.matrix.clone());
      }

      // Authentic rooftop black water tanks & satellite dishes
      if (shadeIdx !== 3 && i % 2 === 0) {
        const offX = (Math.cos(rotY) * hx * 0.32);
        const offZ = (-Math.sin(rotY) * hx * 0.32);
        dummy.position.set(cx + offX, gy + h + 1.15, cz + offZ);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        tankMatrices.push(dummy.matrix.clone());
      }
      if (shadeIdx !== 3 && i % 3 === 0) {
        const offX = (-Math.cos(rotY) * hx * 0.28);
        const offZ = (Math.sin(rotY) * hx * 0.28);
        dummy.position.set(cx + offX, gy + h + 1.18, cz + offZ);
        dummy.rotation.set(0.75, rotY + 0.4, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        dishMatrices.push(dummy.matrix.clone());
      }
    });

    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    group.add(inst);
  });

  if (parapetMatrices.length > 0) {
    const pInst = new THREE.InstancedMesh(parapetGeo, limeTrimMat, parapetMatrices.length);
    pInst.receiveShadow = true;
    parapetMatrices.forEach((m, i) => pInst.setMatrixAt(i, m));
    pInst.instanceMatrix.needsUpdate = true;
    pInst.computeBoundingSphere();
    group.add(pInst);
  }
  if (winMatrices.length > 0) {
    const wInst = new THREE.InstancedMesh(unitBoxGeo, winDarkMat, winMatrices.length);
    winMatrices.forEach((m, i) => wInst.setMatrixAt(i, m));
    wInst.instanceMatrix.needsUpdate = true;
    wInst.computeBoundingSphere();
    group.add(wInst);
  }
  if (tankMatrices.length > 0) {
    const tInst = new THREE.InstancedMesh(tankGeo, blackTankMat, tankMatrices.length);
    tankMatrices.forEach((m, i) => tInst.setMatrixAt(i, m));
    tInst.instanceMatrix.needsUpdate = true;
    tInst.computeBoundingSphere();
    group.add(tInst);
  }
  if (dishMatrices.length > 0) {
    const dInst = new THREE.InstancedMesh(dishGeo, dishMat, dishMatrices.length);
    dishMatrices.forEach((m, i) => dInst.setMatrixAt(i, m));
    dInst.instanceMatrix.needsUpdate = true;
    dInst.computeBoundingSphere();
    group.add(dInst);
  }

  // 5. REAL LYCÉE ABI BAKER ESSADIK ENCLOSURE WALL, GATE & SPORTS COURT (EXACT OSM POLYGON)
  const schoolTealMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.55, metalness: 0.45 })
  );
  const schoolGroundMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd0c6b5,
      roughness: 0.96,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  // Courtyard polygon slab flush on ground
  if (OSM_SCHOOL_POLY.length >= 4) {
    const sShape = new THREE.Shape();
    OSM_SCHOOL_POLY.forEach(([px, pz], idx) => {
      // Three.js Shape in XY rotated -PI/2 around X puts shapeY at -worldZ
      if (idx === 0) sShape.moveTo(px, -pz);
      else sShape.lineTo(px, -pz);
    });
    const slabGeo = trackGeo(new THREE.ShapeGeometry(sShape));
    slabGeo.rotateX(-Math.PI / 2);
    const slab = new THREE.Mesh(slabGeo, schoolGroundMat);
    slab.position.y = sampleNaturalTerrainHeight(110, -110) + 0.04;
    slab.receiveShadow = true;
    group.add(slab);
  }

  function addSolidWallSegment(
    ax: number,
    az: number,
    bx: number,
    bz: number,
    height: number,
    thick: number,
    mat: THREE.Material,
    label: string
  ) {
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.4) return;
    const cx = (ax + bx) * 0.5;
    const cz = (az + bz) * 0.5;
    const gy = sampleNaturalTerrainHeight(cx, cz);
    const ang = Math.atan2(bz - az, bx - ax);
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(len, height, thick)), mat);
    mesh.position.set(cx, gy + height * 0.5 - 0.1, cz);
    mesh.rotation.y = -ang;
    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = true;
    group.add(mesh);

    const cap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(len + 0.1, 0.14, thick + 0.16)), limeTrimMat);
    cap.position.set(cx, gy + height - 0.06, cz);
    cap.rotation.y = -ang;
    group.add(cap);

    // Register solid impenetrable wall collider!
    walls.push({ ax, az, bx, bz, halfThick: thick * 0.5 + 0.06, label });
  }

  // Exact perimeter enclosure walls of Lycée Abou Bakr Esseddik (with teal entrance gate on West edge!)
  for (let i = 0; i < OSM_SCHOOL_POLY.length - 1; i++) {
    const [ax, az] = OSM_SCHOOL_POLY[i];
    const [bx, bz] = OSM_SCHOOL_POLY[i + 1];
    // West wall edge runs from [66.4, -11] to [44.4, -208] (facing Rue du Lycée!)
    const isWestEdge = ax < 72 && bx < 52 && Math.abs(az - bz) > 100;
    if (isWestEdge) {
      // Split wall around authentic entrance gate near z = -84 (facing player spawn!)
      const gateT = 0.37;
      const gx0 = ax + (bx - ax) * (gateT - 0.02);
      const gz0 = az + (bz - az) * (gateT - 0.02);
      const gx1 = ax + (bx - ax) * (gateT + 0.02);
      const gz1 = az + (bz - az) * (gateT + 0.02);
      addSolidWallSegment(ax, az, gx0, gz0, 2.55, 0.48, schoolWallMat, 'Mur du Lycée');
      addSolidWallSegment(gx1, gz1, bx, bz, 2.55, 0.48, schoolWallMat, 'Mur du Lycée');

      // Closed teal iron gate bars (also solid!)
      const gcx = (gx0 + gx1) * 0.5;
      const gcz = (gz0 + gz1) * 0.5;
      const gLen = Math.hypot(gx1 - gx0, gz1 - gz0);
      const gAng = Math.atan2(gz1 - gz0, gx1 - gx0);
      const gy = sampleNaturalTerrainHeight(gcx, gcz);
      const gate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(gLen, 2.45, 0.35)), schoolTealMat);
      gate.position.set(gcx, gy + 1.2, gcz);
      gate.rotation.y = -gAng;
      group.add(gate);
      walls.push({ ax: gx0, az: gz0, bx: gx1, bz: gz1, halfThick: 0.25, label: 'Portail du Lycée' });

      // Bilingual signboard above Lycée main gate facing west street
      const schSignTex = createRoadSignTexture(
        'LYCÉE ABOU BAKR ESSEDDIK',
        'TABOUNTE · الثانوية التأهيلية',
        '#0f5f58',
        '#f8f5ef'
      );
      disposableTex.push(schSignTex);
      const schSign = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(8.6, 1.65, 0.28)),
        trackMat(new THREE.MeshStandardMaterial({ map: schSignTex, roughness: 0.42 }))
      );
      schSign.position.set(gcx - 0.3, gy + 4.1, gcz);
      schSign.rotation.y = -gAng;
      group.add(schSign);

      // Gate concrete pillars
      for (const [px, pz] of [[gx0, gz0], [gx1, gz1]] as [number, number][]) {
        const pil = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.9, 3.8, 0.9)), schoolWallMat);
        pil.position.set(px, gy + 1.85, pz);
        group.add(pil);
        circles.push({ x: px, z: pz, radius: 0.55, label: 'Pilier du Lycée' });
      }
    } else {
      addSolidWallSegment(ax, az, bx, bz, 2.55, 0.48, schoolWallMat, 'Mur du Lycée');
    }
  }

  // Painted green school sports court inside Lycée yard (clear of OSM buildings)
  const court = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(24, 14)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x2c6e63, roughness: 0.88 }))
  );
  court.rotation.x = -Math.PI / 2;
  court.rotation.z = 0.25;
  court.position.set(112, sampleNaturalTerrainHeight(112, -135) + 0.08, -135);
  court.receiveShadow = true;
  group.add(court);

  // Moroccan flagpole inside Lycée courtyard
  const fY = sampleNaturalTerrainHeight(74, -84);
  const fPole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.09, 7.6, 8)), darkIronMat);
  fPole.position.set(74, fY + 3.8, -84);
  group.add(fPole);
  const flag = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.9, 1.25)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xc1272d, side: THREE.DoubleSide, roughness: 0.8 }))
  );
  flag.position.set(75, fY + 6.9, -84);
  group.add(flag);
  circles.push({ x: 74, z: -84, radius: 0.3, label: 'Mât' });

  // 6. ALL 8 REAL OPENSTREETMAP RETAINING WALLS & BARRIERS (visible + solid!)
  for (const bar of OSM_BARRIERS) {
    const h = bar.kind === 'retaining_wall' ? 2.4 : 2.1;
    const mat = bar.kind === 'retaining_wall' ? concreteMat : piseRoseMat;
    for (let i = 0; i < bar.points.length - 1; i++) {
      const [ax, az] = bar.points[i];
      const [bx, bz] = bar.points[i + 1];
      addSolidWallSegment(ax, az, bx, bz, h, 0.52, mat, 'Mur Tabounte');
    }
  }

  // 7. NEIGHBORHOOD SHOPS & REAL RN9 MOROCCAN HIGHWAY SIGNS
  const shops: { x: number; z: number; rotY: number; title: string; sub: string; bg: string }[] = [
    { x: 46, z: -48, rotY: Math.PI / 2, title: 'LIBRAIRIE DU LYCÉE', sub: 'COPIES · FOURNITURES', bg: '#0f766e' },
    { x: 64, z: 4, rotY: 0, title: 'CAFÉ TABOUNTE', sub: 'THÉ · CAFÉ · TERRASSE', bg: '#1b6b45' },
    { x: 82, z: -1, rotY: Math.PI, title: 'ARRÊT PETIT TAXI', sub: 'TABOUNTE ↔ CENTRE', bg: '#b45309' },
  ];
  for (const sh of shops) {
    const sy = sampleNaturalTerrainHeight(sh.x, sh.z);
    const tex = createRoadSignTexture(sh.title, sh.sub, sh.bg, '#f8f5ef');
    disposableTex.push(tex);
    const sg = new THREE.Group();
    for (const px of [-2.2, 2.2]) {
      const p = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.07, 0.08, 3.8, 7)), darkIronMat);
      p.position.set(px, 1.9, 0);
      sg.add(p);
    }
    const board = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(5.2, 1.15, 0.16)),
      trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.44 }))
    );
    board.position.set(0, 3.55, 0);
    sg.add(board);
    sg.position.set(sh.x, sy, sh.z);
    sg.rotation.y = sh.rotY;
    group.add(sg);
  }

  // Real RN9 green Moroccan direction signs
  const hwySigns: { x: number; z: number; rotY: number; title: string; sub: string; bg: string }[] = [
    { x: 24, z: -385, rotY: 0.35, title: 'N9  TABOUNTE', sub: 'LYCÉE ABOU BAKR  ↓', bg: '#135942' },
    { x: 162, z: -306, rotY: -0.7, title: 'N9  OUARZAZATE', sub: 'MARRAKECH  ←  ·  ZAGORA  →', bg: '#135942' },
    { x: 328, z: -158, rotY: -0.8, title: 'N9  ZAGORA', sub: 'AGDZ · 65 KM  ↘', bg: '#135942' },
  ];
  for (const s of hwySigns) {
    const tex = createRoadSignTexture(s.title, s.sub, s.bg);
    disposableTex.push(tex);
    const sg = new THREE.Group();
    const gy = sampleNaturalTerrainHeight(s.x, s.z);
    for (const px of [-1.6, 1.6]) {
      const p = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.1, 0.1, 4.5, 8)), darkIronMat);
      p.position.set(px, 2.25, 0);
      sg.add(p);
    }
    const board = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(5.2, 1.9, 0.18)),
      trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42 }))
    );
    board.position.set(0, 3.85, 0);
    sg.add(board);
    sg.position.set(s.x, gy, s.z);
    sg.rotation.y = s.rotY;
    group.add(sg);
    circles.push({ x: s.x, z: s.z, radius: 0.45, label: 'Panneau' });
  }

  // 8. UTILITY POLES WITH OVERHEAD CABLES (with solid pole colliders!)
  const wireMat = trackMat(new THREE.LineBasicMaterial({ color: 0x1a1c20, transparent: true, opacity: 0.72 }));
  const utilPoleGeo = trackGeo(new THREE.CylinderGeometry(0.1, 0.15, 7.6, 7));
  const crossArmGeo = trackGeo(new THREE.BoxGeometry(1.9, 0.14, 0.14));
  const poleRuns: [number, number][][] = [
    // Along Rue du Lycée (west side of Lycée)
    [[56.5, -16], [52.0, -76], [45.0, -142], [38.0, -210], [34.0, -280], [28.0, -356]],
    // Along RN9 north shoulder
    [[-120, -438], [-40, -408], [32, -384], [108, -346], [176, -296], [248, -230], [324, -162]],
  ];
  for (const run of poleRuns) {
    const tops: THREE.Vector3[] = [];
    for (let i = 0; i < run.length; i++) {
      const [px, pz] = run[i];
      const py = sampleNaturalTerrainHeight(px, pz);
      const pg = new THREE.Group();
      const post = new THREE.Mesh(utilPoleGeo, concreteMat);
      post.position.y = 3.8;
      post.castShadow = !isSoftwareGl;
      pg.add(post);
      const arm = new THREE.Mesh(crossArmGeo, darkIronMat);
      arm.position.y = 7.1;
      pg.add(arm);
      pg.position.set(px, py - 0.1, pz);
      if (i < run.length - 1) {
        pg.rotation.y = Math.atan2(run[i + 1][0] - px, run[i + 1][1] - pz);
      }
      group.add(pg);
      tops.push(new THREE.Vector3(px, py + 7.0, pz));
      circles.push({ x: px, z: pz, radius: 0.35, label: 'Poteau électrique' });
    }
    for (let i = 0; i < tops.length - 1; i++) {
      const a = tops[i];
      const b = tops[i + 1];
      const curve = new THREE.QuadraticBezierCurve3(
        a,
        new THREE.Vector3((a.x + b.x) * 0.5, Math.min(a.y, b.y) - 0.7, (a.z + b.z) * 0.5),
        b
      );
      group.add(new THREE.Line(trackGeo(new THREE.BufferGeometry().setFromPoints(curve.getPoints(8))), wireMat));
    }
  }

  // 9. OLIVE TREES, SHRUBS & RN9 STREET LAMPS (with pole/trunk colliders!)
  const streetLights: THREE.PointLight[] = [];
  const rn9Lamps: [number, number][] = [
    [-12, -400], [32, -370], [84, -342], [148, -298], [218, -238], [308, -158],
  ];
  const lampPoleGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.13, 6.8, 7));
  const lampHeadGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.16, 0.45, 6));
  rn9Lamps.forEach(([lx, lz], idx) => {
    const gy = sampleNaturalTerrainHeight(lx, lz);
    const pole = new THREE.Mesh(lampPoleGeo, darkIronMat);
    pole.position.set(lx, gy + 3.4, lz);
    group.add(pole);
    const lantern = new THREE.Mesh(lampHeadGeo, streetLampEmissiveMat);
    lantern.position.set(lx, gy + 6.9, lz);
    group.add(lantern);
    const halo = new THREE.Sprite(haloSpriteMat);
    halo.position.set(lx, gy + 6.9, lz);
    halo.scale.set(5.2, 5.2, 1);
    group.add(halo);
    haloSprites.push(halo);
    circles.push({ x: lx, z: lz, radius: 0.35, label: 'Lampadaire' });
    if (idx % 2 === 0) {
      const pt = new THREE.PointLight(0xffb562, 0, 48, 1.35);
      pt.position.set(lx, gy + 6.7, lz);
      group.add(pt);
      streetLights.push(pt);
    }
  });

  // Olive trees inside Lycée yard & open plot edges
  const oliveTrunkGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.22, 2.2, 6));
  const oliveCrownGeo = trackGeo(new THREE.DodecahedronGeometry(1.5, 0));
  const oliveTrunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c4738, roughness: 0.96 }));
  const oliveLeafMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x62704e, roughness: 0.92, flatShading: true }));
  const oliveSpots: [number, number, number][] = [
    [69, -45, 1.05], [75, -110, 1.1], [82, -165, 1.0], [110, -180, 1.15],
    [136, -120, 0.95], [146, -80, 1.0], [10, -25, 0.92], [-25, -55, 0.88],
    [22, 42, 0.95], [120, 35, 1.0], [210, 5, 0.9], [-95, -90, 0.88],
  ];
  const oTrunks = new THREE.InstancedMesh(oliveTrunkGeo, oliveTrunkMat, oliveSpots.length);
  const oCrowns = new THREE.InstancedMesh(oliveCrownGeo, oliveLeafMat, oliveSpots.length);
  oliveSpots.forEach(([ox, oz, os], i) => {
    const oy = sampleNaturalTerrainHeight(ox, oz);
    dummy.position.set(ox, oy + 1.0 * os, oz);
    dummy.rotation.set(0, i * 1.2, 0);
    dummy.scale.set(os, os, os);
    dummy.updateMatrix();
    oTrunks.setMatrixAt(i, dummy.matrix);
    dummy.position.set(ox, oy + 2.55 * os, oz);
    dummy.scale.set(os * 1.15, os * 0.85, os * 1.15);
    dummy.updateMatrix();
    oCrowns.setMatrixAt(i, dummy.matrix);
    circles.push({ x: ox, z: oz, radius: 0.55 * os, label: 'Olivier' });
  });
  oTrunks.instanceMatrix.needsUpdate = true;
  oCrowns.instanceMatrix.needsUpdate = true;
  group.add(oTrunks);
  group.add(oCrowns);

  // 10. NATURAL DESERT ROCKS outside built-up Tabounte zone (with solid colliders!)
  const rngRock = makeSeed(6190);
  const rockGeo = trackGeo(new THREE.DodecahedronGeometry(1, 1));
  const rockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa26643,
      map: textures.sandAlbedo,
      bumpMap: textures.sandBump,
      bumpScale: 0.3,
      roughness: 0.96,
      flatShading: true,
    })
  );
  const rockCount = 120;
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.receiveShadow = true;
  let rPlaced = 0;
  let attempts = 0;
  const tint = new THREE.Color();
  while (rPlaced < rockCount && attempts < 700) {
    attempts++;
    const x = (rngRock() - 0.5) * 1400;
    const z = (rngRock() - 0.5) * 1400;
    if (Math.hypot(x, z + 60) < 380) continue; // Keep entire real Tabounte neighborhood clean!
    if (pointInPolygon(x, z, OSM_SCHOOL_POLY)) continue;
    const nr = getNearestRoad(x, z);
    if (nr.dist < nr.width + 6) continue;
    const gy = sampleNaturalTerrainHeight(x, z);
    const sx = 2.0 + rngRock() * 5.8;
    const sy = 1.2 + rngRock() * 3.8;
    const sz = 2.0 + rngRock() * 5.8;
    dummy.position.set(x, gy + sy * 0.2, z);
    dummy.rotation.set(rngRock() * 0.4, rngRock() * Math.PI * 2, rngRock() * 0.4);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rockInst.setMatrixAt(rPlaced, dummy.matrix);
    tint.setHSL(0.055 + (rngRock() - 0.5) * 0.025, 0.36 + rngRock() * 0.14, 0.4 + rngRock() * 0.12);
    rockInst.setColorAt(rPlaced, tint);
    circles.push({ x, z, radius: Math.max(sx, sz) * 0.65, label: 'Rocher' });
    rPlaced++;
  }
  rockInst.count = rPlaced;
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);

  const updateNightFactor = (nightFactor: number, elapsed: number) => {
    streetLampEmissiveMat.emissiveIntensity = nightFactor * 4.4;
    kasbahUplightMat.emissiveIntensity = nightFactor * 3.8;
    buildingMat.emissiveIntensity = nightFactor * 1.4;
    haloSpriteMat.opacity = nightFactor * 0.72;
    for (const pt of streetLights) {
      pt.intensity = nightFactor * 82;
    }
    skyUniforms.uTime.value = elapsed;
  };

  return {
    group,
    colliders,
    streetLampEmissiveMat,
    buildingMat,
    kasbahUplightMat,
    skyMesh,
    skyUniforms,
    waterMesh,
    streetLights,
    updateNightFactor,
    dispose: () => {
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      disposableTex.forEach((t) => t.dispose());
      haloSprites.length = 0;
    },
  };
}
