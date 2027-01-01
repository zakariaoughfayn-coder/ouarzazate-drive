import * as THREE from 'three';
import {
  LEONIDA_BRIDGE_PEAK_Y,
  LEONIDA_BUILDINGS,
  LEONIDA_ISLANDS,
  LEONIDA_ROADS,
  LEONIDA_TRAFFIC_LIGHTS,
  LEONIDA_WATER_LEVEL,
  type LeonidaIslandDef,
} from './leonidaData';
import {
  samplePolyline,
  type BoxCollider,
  type PhysicsColliders,
  type WallSegmentCollider,
  type WorldCollider,
} from './terrain';
import type { ProceduralTexturePack } from './textures';
import type { WorldHandles } from './worldBuilder';

function createRoundedRectShape(isl: LeonidaIslandDef): THREE.Shape {
  const x0 = isl.minX;
  const x1 = isl.maxX;
  // Three.js Shape XY rotated -PI/2 around X maps shapeY -> -worldZ
  const y0 = -isl.maxZ;
  const y1 = -isl.minZ;
  const r = Math.min(isl.cornerRadius, (x1 - x0) * 0.45, (y1 - y0) * 0.45);
  const s = new THREE.Shape();
  s.moveTo(x0 + r, y0);
  s.lineTo(x1 - r, y0);
  s.quadraticCurveTo(x1, y0, x1, y0 + r);
  s.lineTo(x1, y1 - r);
  s.quadraticCurveTo(x1, y1, x1 - r, y1);
  s.lineTo(x0 + r, y1);
  s.quadraticCurveTo(x0, y1, x0, y1 - r);
  s.lineTo(x0, y0 + r);
  s.quadraticCurveTo(x0, y0, x0 + r, y0);
  return s;
}

function createWindowFacadeTexture(baseHex: string, isTower: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 512);

  if (isTower) {
    // Sleek dark glass curtain wall with warm sunset/neon reflection bands
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, 'rgba(255, 80, 175, 0.16)');
    grad.addColorStop(0.5, 'rgba(0, 210, 255, 0.12)');
    grad.addColorStop(1, 'rgba(10, 14, 24, 0.25)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 512);

    const rows = 28;
    const cols = 8;
    const cw = 256 / cols;
    const rh = 512 / rows;
    for (let r = 1; r < rows - 1; r++) {
      for (let cl = 0; cl < cols; cl++) {
        const seed = Math.sin(r * 31.7 + cl * 17.3) * 43758.5;
        const f = seed - Math.floor(seed);
        if (f > 0.62) {
          ctx.fillStyle = f > 0.88 ? '#ffd8a8' : f > 0.78 ? '#7ce8ff' : '#ff8fd4';
        } else {
          ctx.fillStyle = 'rgba(16, 26, 48, 0.72)';
        }
        ctx.fillRect(cl * cw + 4, r * rh + 4, cw - 8, rh - 8);
      }
    }
  } else {
    // Pastel Art Deco hotel windows + horizontal speed-line banding
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    for (let y = 0; y < 512; y += 64) {
      ctx.fillRect(0, y, 256, 6);
    }
    const rows = 6;
    const cols = 6;
    const cw = 256 / cols;
    const rh = 512 / rows;
    for (let r = 1; r < rows; r++) {
      for (let cl = 0; cl < cols; cl++) {
        const seed = Math.sin(r * 19.3 + cl * 11.9) * 19283.7;
        const f = seed - Math.floor(seed);
        ctx.fillStyle = f > 0.55 ? '#ffe3b3' : f > 0.35 ? '#7fe6f2' : '#2b3954';
        ctx.fillRect(cl * cw + 7, r * rh + 14, cw - 14, rh - 28);
        // Deco horizontal louver bar
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(cl * cw + 5, r * rh + 11, cw - 10, 4);
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createLeonidaRoadTexture(lanes: number, isOceanDrive: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Damp-glint tropical dark asphalt reflecting sunset neon
  ctx.fillStyle = isOceanDrive ? '#262934' : '#20242f';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt grain
  for (let i = 0; i < 4200; i++) {
    const x = (Math.sin(i * 12.98) * 43758.5 % 1 + 1) % 1 * 512;
    const y = (Math.sin(i * 78.23) * 43758.5 % 1 + 1) % 1 * 512;
    const bright = 30 + ((i * 7) % 24);
    ctx.fillStyle = `rgba(${bright},${bright + 2},${bright + 8},0.28)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Crisp edge white lines
  ctx.fillStyle = 'rgba(240, 245, 255, 0.85)';
  ctx.fillRect(16, 0, 10, 512);
  ctx.fillRect(486, 0, 10, 512);

  // Double amber center median
  ctx.fillStyle = '#f7b93e';
  ctx.fillRect(247, 0, 6, 512);
  ctx.fillRect(259, 0, 6, 512);

  // Extra dashed lane dividers for multi-lane boulevards
  if (lanes >= 4) {
    ctx.fillStyle = 'rgba(240, 244, 255, 0.72)';
    const l1 = 132;
    const l2 = 380;
    for (let y = 16; y < 512; y += 96) {
      ctx.fillRect(l1 - 4, y, 8, 52);
      ctx.fillRect(l2 - 4, y, 8, 52);
    }
  }
  if (lanes >= 6) {
    ctx.fillStyle = 'rgba(240, 244, 255, 0.65)';
    for (let y = 16; y < 512; y += 96) {
      ctx.fillRect(88 - 3, y, 6, 48);
      ctx.fillRect(424 - 3, y, 6, 48);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createBoardwalkTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e7d9c6';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(180, 152, 128, 0.55)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  // Coral & teal Art Deco accent diamond strip
  ctx.fillStyle = 'rgba(255, 92, 160, 0.25)';
  ctx.fillRect(0, 120, 256, 16);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createHighwaySignTex(title: string, sub: string, bg: string, border: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = border;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 172);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 44px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 84);
  ctx.fillStyle = '#ffd166';
  ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(sub, 256, 138);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function buildLeonidaWorld(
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

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    disposableTex.push(t);
    return t;
  };

  // 1. SYNTHWAVE / GOLDEN HOUR TROPICAL SUNSET SKY DOME SHADER
  const skyUniforms = {
    uSunDir: { value: new THREE.Vector3(0.82, 0.14, -0.35).normalize() },
    uDayFactor: { value: 0.55 },
    uSunsetFactor: { value: 0.92 },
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

          vec3 dayZenith = vec3(0.09, 0.44, 0.84);
          vec3 dayHorizon = vec3(0.56, 0.85, 0.96);

          vec3 sunsetZenith = vec3(0.14, 0.10, 0.36);
          vec3 sunsetMid = vec3(0.84, 0.28, 0.56);
          vec3 sunsetHorizon = vec3(1.0, 0.56, 0.26);

          vec3 nightZenith = vec3(0.025, 0.02, 0.09);
          vec3 nightHorizon = vec3(0.14, 0.06, 0.22);

          vec3 sCol = mix(sunsetHorizon, sunsetMid, smoothstep(0.0, 0.24, h));
          sCol = mix(sCol, sunsetZenith, smoothstep(0.18, 0.78, h));

          vec3 dCol = mix(dayHorizon, dayZenith, pow(h, 0.55));
          vec3 nCol = mix(nightHorizon, nightZenith, pow(h, 0.55));

          vec3 col = mix(nCol, dCol, uDayFactor);
          col = mix(col, sCol, clamp(uSunsetFactor * 0.95, 0.0, 1.0));

          // Tropical pink-orange sunset cloud bands
          if (dir.y > 0.02) {
            vec2 cuv = dir.xz / (dir.y + 0.16) * 1.15 + vec2(uTime * 0.008, uTime * 0.003);
            float cl = noise2(cuv) * 0.62 + noise2(cuv * 2.5 + 4.1) * 0.38;
            float cloudAlpha = smoothstep(0.52, 0.82, cl) * smoothstep(0.02, 0.18, dir.y) * 0.42;
            vec3 cloudCol = mix(vec3(0.24, 0.14, 0.32), mix(vec3(1.0, 0.95, 0.95), vec3(1.0, 0.48, 0.62), uSunsetFactor), max(uDayFactor, uSunsetFactor));
            col = mix(col, cloudCol, cloudAlpha);
          }

          // Large tropical synthwave sun disk & luminous halo
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          col += vec3(1.0, 0.42, 0.58) * pow(sunDot, 10.0) * (0.28 + uSunsetFactor * 0.58) * step(-0.1, uSunDir.y);
          float sunDisk = smoothstep(0.9945, 0.9968, sunDot) * step(-0.04, uSunDir.y);
          vec3 sunTint = mix(vec3(1.6, 1.1, 0.5), vec3(1.8, 0.45, 0.72), clamp((uSunDir.y - dir.y) * 8.0 + 0.4, 0.0, 1.0));
          col += sunTint * sunDisk * 1.15;

          // Subtle twinkling twilight stars near zenith
          if (uDayFactor < 0.55 && dir.y > 0.12) {
            vec3 starCell = floor(dir * 250.0);
            float rnd = hash(starCell);
            if (rnd > 0.9935) {
              float tw = 0.65 + 0.35 * sin(uTime * 2.8 + rnd * 90.0);
              col += vec3(0.96, 0.88, 1.0) * (1.0 - uDayFactor / 0.55) * tw * smoothstep(0.12, 0.42, dir.y);
            }
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  const skyMesh = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(2200, 32, 20)), skyMat);
  group.add(skyMesh);

  // 2. ANIMATED SHIMMERING TURQUOISE ATLANTIC OCEAN
  const oceanUniforms = {
    uTime: { value: 0 },
    uSunDir: skyUniforms.uSunDir,
    uSunsetFactor: skyUniforms.uSunsetFactor,
    uDayFactor: skyUniforms.uDayFactor,
  };
  const oceanMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: oceanUniforms,
      vertexShader: `
        uniform float uTime;
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          wp.y += sin(wp.x * 0.08 + uTime * 1.4) * 0.18 + cos(wp.z * 0.06 + uTime * 1.1) * 0.14;
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform float uSunsetFactor;
        uniform float uDayFactor;
        varying vec3 vWorldPos;

        void main() {
          vec3 V = normalize(cameraPosition - vWorldPos);
          // Multi-frequency normal ripples for glistening tropical waves
          float w1 = sin(vWorldPos.x * 0.16 + uTime * 1.6 + vWorldPos.z * 0.09);
          float w2 = cos(vWorldPos.z * 0.21 - uTime * 1.2 + vWorldPos.x * 0.08);
          float w3 = sin((vWorldPos.x - vWorldPos.z) * 0.34 + uTime * 2.1);
          vec3 N = normalize(vec3((w1 + w3 * 0.5) * 0.075, 1.0, (w2 - w3 * 0.5) * 0.075));

          // Shallow turquoise glow along Ocean Beach & Keys, rich teal offshore
          float shallow = smoothstep(520.0, 170.0, abs(vWorldPos.x - 195.0));
          vec3 deepCol = vec3(0.01, 0.24, 0.42);
          vec3 turqCol = vec3(0.04, 0.72, 0.78);
          vec3 waterCol = mix(deepCol, turqCol, shallow * 0.85);

          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
          vec3 skyRef = mix(vec3(0.18, 0.09, 0.28), mix(vec3(0.32, 0.72, 0.96), vec3(1.0, 0.44, 0.62), uSunsetFactor), max(uDayFactor, uSunsetFactor));
          vec3 col = mix(waterCol, skyRef, fresnel * 0.78);

          // Bright solar specular glitter path
          vec3 L = normalize(uSunDir);
          vec3 H = normalize(L + V);
          float spec = pow(max(dot(N, H), 0.0), 140.0);
          float broad = pow(max(dot(N, H), 0.0), 22.0);
          vec3 sunCol = mix(vec3(1.0, 0.92, 0.72), vec3(1.0, 0.48, 0.66), uSunsetFactor * 0.7);
          col += sunCol * (spec * 1.9 + broad * 0.35) * step(-0.08, uSunDir.y);

          // Gentle shoreline surf shimmer near beach edge (x ~ 224)
          float foamBand = smoothstep(214.0, 224.0, vWorldPos.x) * (1.0 - smoothstep(224.0, 238.0, vWorldPos.x));
          float foamWave = 0.5 + 0.5 * sin(vWorldPos.z * 0.09 + uTime * 2.2 - vWorldPos.x * 0.35);
          col = mix(col, vec3(0.9, 0.98, 1.0), foamBand * foamWave * 0.45);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  const oceanGeo = trackGeo(new THREE.PlaneGeometry(3600, 3600, 64, 64));
  oceanGeo.rotateX(-Math.PI / 2);
  const waterMesh = new THREE.Mesh(oceanGeo, oceanMat);
  waterMesh.position.y = LEONIDA_WATER_LEVEL;
  group.add(waterMesh);

  // 3. SHARED MATERIALS
  const concreteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc8c3bc, roughness: 0.88, metalness: 0.04 }));
  const seawallMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9ca3ad, roughness: 0.85, metalness: 0.06 }));
  const sandMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4dfb8,
      map: textures.sandAlbedo,
      bumpMap: textures.sandBump,
      bumpScale: 0.25,
      roughness: 0.95,
    })
  );
  const boardwalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: trackTex(createBoardwalkTexture()),
      roughness: 0.72,
      metalness: 0.08,
    })
  );
  const asphaltCityMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: trackTex(createLeonidaRoadTexture(4, false)),
      roughness: 0.44,
      metalness: 0.24,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const oceanDriveMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: trackTex(createLeonidaRoadTexture(2, true)),
      roughness: 0.36,
      metalness: 0.3,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const viceBlvdMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: trackTex(createLeonidaRoadTexture(6, false)),
      roughness: 0.38,
      metalness: 0.28,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const streetLampEmissiveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff5e4,
      emissive: new THREE.Color(0xff92d0),
      emissiveIntensity: 2.2,
      roughness: 0.15,
      toneMapped: false,
    })
  );
  const buildingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0xff80c0),
      emissiveIntensity: 0.5,
    })
  );
  const kasbahUplightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2a1c38,
      emissive: new THREE.Color(0x00f0ff),
      emissiveIntensity: 2.4,
      toneMapped: false,
    })
  );
  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d2330, roughness: 0.42, metalness: 0.78 })
  );
  const haloSpriteMat = trackMat(
    new THREE.SpriteMaterial({
      map: textures.glowHalo,
      color: 0xff62b8,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );

  // 4. ISLANDS, BEACHES, BOARDWALK & SOLID SEAWALL BARRIERS
  for (const isl of LEONIDA_ISLANDS) {
    const shape = createRoundedRectShape(isl);
    const geo = trackGeo(new THREE.ExtrudeGeometry(shape, { depth: 2.6, bevelEnabled: false }));
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, -2.6, 0);
    const mesh = new THREE.Mesh(geo, concreteMat);
    mesh.receiveShadow = true;
    group.add(mesh);

    // Subtle green lawn plaza on mainland/keys
    if (isl.kind !== 'beach') {
      const plazaGeo = trackGeo(new THREE.ShapeGeometry(shape));
      plazaGeo.rotateX(-Math.PI / 2);
      const plaza = new THREE.Mesh(
        plazaGeo,
        trackMat(new THREE.MeshStandardMaterial({ color: isl.kind === 'key' ? 0x3f8f66 : 0x353b4a, roughness: 0.86 }))
      );
      plaza.position.y = 0.02;
      plaza.receiveShadow = true;
      group.add(plaza);
    }

    // Golden sandy beachfront on east side facing the turquoise ocean
    if (isl.beachEast && isl.beachWidth) {
      const bx = isl.maxX - isl.beachWidth * 0.5;
      const bd = isl.maxZ - isl.minZ - isl.cornerRadius * 1.1;
      const beachGeo = trackGeo(new THREE.BoxGeometry(isl.beachWidth, 0.35, bd));
      const beach = new THREE.Mesh(beachGeo, sandMat);
      beach.position.set(bx, -0.06, (isl.minZ + isl.maxZ) * 0.5);
      beach.receiveShadow = true;
      group.add(beach);

      if (isl.id === 'vice_beach') {
        // Iconic Ocean Drive Art Deco Boardwalk promenade between road & sand
        const bwGeo = trackGeo(new THREE.BoxGeometry(11, 0.14, 650));
        const bw = new THREE.Mesh(bwGeo, boardwalkMat);
        bw.position.set(131.5, 0.08, -35);
        bw.receiveShadow = true;
        group.add(bw);
      }
    }
  }

  // Solid invisible/low concrete perimeter barriers along exposed island waterlines (with openings at bridges!)
  const addWall = (ax: number, az: number, bx: number, bz: number, h: number, thick: number, visible = true, mat: THREE.Material = seawallMat, label = 'Barrière côtière') => {
    walls.push({ ax, az, bx, bz, halfThick: thick * 0.5 + 0.12, label });
    if (!visible) return;
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.5) return;
    const cx = (ax + bx) * 0.5;
    const cz = (az + bz) * 0.5;
    const ang = Math.atan2(bz - az, bx - ax);
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(len, h, thick)), mat);
    m.position.set(cx, h * 0.5, cz);
    m.rotation.y = -ang;
    m.receiveShadow = true;
    group.add(m);
  };

  // Keep player safely on Ocean Beach, Downtown, Starlight Isle & South Key (gaps strictly aligned to bridge decks!)
  // Ocean Beach east waterline edge (along sandy ocean shore so cars stay on land/beach)
  addWall(220, -390, 220, 310, 0.9, 0.9, false, seawallMat, 'Océan Atlantique');
  addWall(28, -390, 220, -390, 1.1, 0.9, true, seawallMat, 'Digue Nord');
  addWall(28, 310, 52, 310, 1.1, 0.9, true, seawallMat, 'Digue Sud');
  addWall(72, 310, 220, 310, 1.1, 0.9, true, seawallMat, 'Digue Sud');
  // Ocean Beach west seawall (leaving openings at z=-250 Vice Causeway & z=40 Starlight Bridge)
  addWall(28, -390, 28, -260, 1.2, 0.9, true);
  addWall(28, -240, 28, 31, 1.2, 0.9, true);
  addWall(28, 49, 28, 310, 1.2, 0.9, true);

  // Downtown east seawall (gaps at z=-250, z=40, z=290)
  addWall(-120, -400, -120, -260, 1.2, 0.9, true);
  addWall(-120, -240, -120, 31, 1.2, 0.9, true);
  addWall(-120, 49, -120, 281, 1.2, 0.9, true);
  addWall(-120, 299, -120, 390, 1.2, 0.9, true);
  addWall(-445, -400, -445, 390, 1.6, 1.2, false, seawallMat, 'Limite Downtown');
  addWall(-445, -400, -120, -400, 1.4, 1.1, false, seawallMat, 'Limite Nord');
  addWall(-445, 390, -158, 390, 1.4, 1.1, false, seawallMat, 'Limite Sud');
  addWall(-132, 390, -120, 390, 1.4, 1.1, false, seawallMat, 'Limite Sud');

  // Starlight Isle edges (gaps at bridge east/west z=40)
  addWall(-84, -120, -10, -120, 1.1, 0.8, true);
  addWall(-84, -120, -84, 31, 1.1, 0.8, true);
  addWall(-84, 49, -84, 65, 1.1, 0.8, true);
  addWall(-10, -120, -10, 31, 1.1, 0.8, true);
  addWall(-10, 49, -10, 65, 1.1, 0.8, true);
  addWall(-84, 65, -10, 65, 1.1, 0.8, true);

  // South Key perimeter (gaps at bridges)
  addWall(-190, 422, -190, 558, 1.1, 0.9, true);
  addWall(-190, 558, 36, 558, 1.1, 0.9, true);
  addWall(36, 422, 36, 558, 1.1, 0.9, false, seawallMat, 'Océan Sud');
  addWall(-190, 422, -125, 422, 1.1, 0.9, true);
  addWall(-105, 422, 15, 422, 1.1, 0.9, true);

  // 5. MULTI-LANE ROADS & ARCHED CAUSEWAY BRIDGES WITH SOLID RAILINGS
  const bridgeRailMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6eaf0, roughness: 0.48, metalness: 0.3 }));
  const bridgeNeonMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x00f0ff, emissive: new THREE.Color(0x00e5ff), emissiveIntensity: 2.2, toneMapped: false }));
  const bridgeNeonPinkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xff52a8, emissive: new THREE.Color(0xff3b9a), emissiveIntensity: 2.0, toneMapped: false }));
  const pilingGeo = trackGeo(new THREE.CylinderGeometry(1.15, 1.35, 14, 10));

  for (const road of LEONIDA_ROADS) {
    const samples = samplePolyline(road.points, road.isBridge ? 10 : 18);
    if (samples.length < 2) continue;

    // Total length for bridge arch profile
    const cumLen: number[] = [0];
    for (let i = 1; i < samples.length; i++) {
      cumLen.push(cumLen[i - 1] + Math.hypot(samples[i].x - samples[i - 1].x, samples[i].z - samples[i - 1].z));
    }
    const totalLen = Math.max(1, cumLen[cumLen.length - 1]);
    const halfW = road.width * 0.5;

    const pos: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];

    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      const frac = cumLen[i] / totalLen;
      const y = road.isBridge
        ? 0.14 + Math.pow(Math.sin(frac * Math.PI), 2) * (3 - 2 * Math.sin(frac * Math.PI)) * LEONIDA_BRIDGE_PEAK_Y
        : 0.1;
      const nx = -s.tz;
      const nz = s.tx;
      pos.push(s.x + nx * halfW, y, s.z + nz * halfW);
      pos.push(s.x - nx * halfW, y, s.z - nz * halfW);
      uvs.push(0, cumLen[i] / 18, 1, cumLen[i] / 18);
      if (i < samples.length - 1) {
        const b = i * 2;
        idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      }
    }

    const rGeo = trackGeo(new THREE.BufferGeometry());
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    rGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    rGeo.setIndex(idx);
    rGeo.computeVertexNormals();
    const mat = road.lanes >= 6 ? viceBlvdMat : road.isOceanDrive ? oceanDriveMat : asphaltCityMat;
    const rMesh = new THREE.Mesh(rGeo, mat);
    rMesh.receiveShadow = true;
    group.add(rMesh);

    if (road.isBridge) {
      // Concrete deck skirt, side railings, glowing neon strips, pilings & solid side collision walls!
      const neonMat = road.id.includes('starlight') ? bridgeNeonPinkMat : bridgeNeonMat;
      for (let i = 0; i < samples.length - 1; i++) {
        const a = samples[i];
        const b = samples[i + 1];
        const fa = cumLen[i] / totalLen;
        const fb = cumLen[i + 1] / totalLen;
        const ya = 0.14 + Math.pow(Math.sin(fa * Math.PI), 2) * (3 - 2 * Math.sin(fa * Math.PI)) * LEONIDA_BRIDGE_PEAK_Y;
        const yb = 0.14 + Math.pow(Math.sin(fb * Math.PI), 2) * (3 - 2 * Math.sin(fb * Math.PI)) * LEONIDA_BRIDGE_PEAK_Y;
        const segLen = Math.hypot(b.x - a.x, b.z - a.z);
        const mx = (a.x + b.x) * 0.5;
        const mz = (a.z + b.z) * 0.5;
        const my = (ya + yb) * 0.5;
        const yaw = -Math.atan2(b.z - a.z, b.x - a.x);
        const slope = Math.atan2(yb - ya, segLen);

        // Under-deck concrete slab
        const slab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(segLen + 0.5, 0.85, road.width + 1.6)), concreteMat);
        slab.position.set(mx, my - 0.45, mz);
        slab.rotation.y = yaw;
        slab.rotation.z = slope;
        group.add(slab);

        const nx = -a.tz;
        const nz = a.tx;
        for (const side of [-1, 1]) {
          const rx0 = a.x + nx * side * (halfW + 0.45);
          const rz0 = a.z + nz * side * (halfW + 0.45);
          const rx1 = b.x + nx * side * (halfW + 0.45);
          const rz1 = b.z + nz * side * (halfW + 0.45);

          // Solid side bridge barrier collider so cars can NEVER fall into the water!
          walls.push({ ax: rx0, az: rz0, bx: rx1, bz: rz1, halfThick: 0.45, label: 'Rambarde pont' });

          const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(segLen + 0.35, 1.15, 0.5)), bridgeRailMat);
          rail.position.set((rx0 + rx1) * 0.5, my + 0.55, (rz0 + rz1) * 0.5);
          rail.rotation.y = yaw;
          rail.rotation.z = slope;
          group.add(rail);

          const strip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(segLen + 0.25, 0.16, 0.16)), neonMat);
          strip.position.set((rx0 + rx1) * 0.5, my + 1.15, (rz0 + rz1) * 0.5);
          strip.rotation.y = yaw;
          strip.rotation.z = slope;
          group.add(strip);
        }

        // Support pilings down into turquoise bay
        if (i % 3 === 1 && my > 1.2) {
          for (const side of [-0.68, 0.68]) {
            const p = new THREE.Mesh(pilingGeo, concreteMat);
            p.position.set(mx + nx * side * halfW, my - 7.2, mz + nz * side * halfW);
            group.add(p);
          }
        }
      }
    }
  }

  // 6. ART DECO HOTELS, NEON CLUBS, VILLAS & DOWNTOWN SKYSCRAPERS (exact BoxColliders!)
  const awningMatPink = trackMat(new THREE.MeshStandardMaterial({ color: 0xff4fa3, roughness: 0.52 }));
  const awningMatCyan = trackMat(new THREE.MeshStandardMaterial({ color: 0x16c5e0, roughness: 0.52 }));
  const streetLights: THREE.PointLight[] = [];

  for (const b of LEONIDA_BUILDINGS) {
    const isTower = b.style === 'tower';
    const tex = trackTex(createWindowFacadeTexture(b.color, isTower));
    const bMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex,
        color: isTower ? 0xdde7ff : 0xffffff,
        roughness: isTower ? 0.22 : 0.62,
        metalness: isTower ? 0.68 : 0.12,
      })
    );

    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(b.w, b.h, b.d)), bMat);
    mesh.position.set(b.cx, b.h * 0.5, b.cz);
    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = true;
    group.add(mesh);

    // Exact rigid box collider!
    boxes.push({
      cx: b.cx,
      cz: b.cz,
      hx: b.w * 0.5,
      hz: b.d * 0.5,
      rotY: 0,
      label: isTower ? 'Gratte-ciel Vice City' : 'Hôtel Art Déco',
    });

    // Stepped Art Deco crown + glowing neon trim strips!
    const neonM = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(b.neonColor),
        emissive: new THREE.Color(b.neonColor),
        emissiveIntensity: 2.3,
        toneMapped: false,
      })
    );
    const neonAltM = b.neonAltColor
      ? trackMat(
          new THREE.MeshStandardMaterial({
            color: new THREE.Color(b.neonAltColor),
            emissive: new THREE.Color(b.neonAltColor),
            emissiveIntensity: 2.1,
            toneMapped: false,
          })
        )
      : neonM;

    // Rooftop crown ledge
    const crownH = isTower ? 4.2 : 2.1;
    const crown = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(b.w * 0.72, crownH, b.d * 0.72)),
      bMat
    );
    crown.position.set(b.cx, b.h + crownH * 0.5, b.cz);
    group.add(crown);

    // Roofline glowing neon halo band
    const band = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(b.w + 0.35, isTower ? 1.1 : 0.45, b.d + 0.35)),
      neonM
    );
    band.position.set(b.cx, b.h - 0.35, b.cz);
    group.add(band);

    // Upper crown accent neon band
    const crownBand = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(b.w * 0.74 + 0.2, isTower ? 0.85 : 0.36, b.d * 0.74 + 0.2)),
      neonAltM
    );
    crownBand.position.set(b.cx, b.h + crownH - 0.15, b.cz);
    group.add(crownBand);

    // Vertical neon blade fins along Ocean Drive facing the beach (+X)
    if (b.style === 'art_deco' || b.style === 'hotel' || b.style === 'club') {
      const fin = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.45, b.h * 0.78, 0.55)),
        neonM
      );
      fin.position.set(b.cx + b.w * 0.5 + 0.3, b.h * 0.52, b.cz);
      group.add(fin);

      // Street-level canopy / awning facing Ocean Drive
      if (b.hasAwning) {
        const awn = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(3.4, 0.28, b.d * 0.62)),
          b.id.endsWith('2') || b.id.endsWith('5') || b.id.endsWith('7') ? awningMatCyan : awningMatPink
        );
        awn.position.set(b.cx + b.w * 0.5 + 1.5, 4.1, b.cz);
        group.add(awn);
      }

      // Warm/neon entrance trim light bar
      const entryNeon = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.2, 0.22, b.d * 0.6)),
        neonAltM
      );
      entryNeon.position.set(b.cx + b.w * 0.5 + 0.18, 4.35, b.cz);
      group.add(entryNeon);
    }

    // Add real point light along Ocean Drive strip (conservative count for high FPS)
    if (b.cx === 90 && streetLights.length < 4) {
      const pt = new THREE.PointLight(new THREE.Color(b.neonColor), 42, 48, 1.4);
      pt.position.set(b.cx + b.w * 0.5 + 5, 7.5, b.cz);
      group.add(pt);
      streetLights.push(pt);
    }
  }

  // 7. NEON-LIT TROPICAL PALM TREES (Instanced trunks + lush fronds + pink/cyan/orange uplights!)
  const palmSpots: { x: number; z: number; h: number; glowColor: number }[] = [];
  // Ocean Drive boardwalk palms (both east beachfront side & west hotel edge)
  for (let z = -345; z <= 275; z += 26) {
    palmSpots.push({ x: 128.5, z, h: 9.8 + (Math.abs(z * 13) % 3) * 0.8, glowColor: z % 52 === 0 ? 0xff3b9a : 0x00e5ff });
    if (z % 52 !== 0) {
      palmSpots.push({ x: 108.5, z: z + 10, h: 9.2, glowColor: 0xff8a2b });
    }
  }
  // Collins Boulevard palms
  for (let z = -320; z <= 250; z += 42) {
    palmSpots.push({ x: 74, z, h: 10.5, glowColor: z % 84 === 0 ? 0x00f0ff : 0xff3b9a });
  }
  // Vice Boulevard median palms
  for (let z = -330; z <= 250; z += 48) {
    if (Math.abs(z - 40) < 22 || Math.abs(z + 250) < 22) continue;
    palmSpots.push({ x: -172, z, h: 10.2, glowColor: 0xff52a8 });
  }
  // South Key & Starlight palms
  for (const [px, pz, gc] of [
    [-34, 24, 0x00f0ff], [-58, 12, 0xff3b9a], [-35, -60, 0xff8a2b],
    [-125, 466, 0x00f0ff], [-92, 466, 0xff3b9a], [-28, 468, 0xff8a2b],
    [168, 185, 0x00e5ff], [174, -40, 0xff3b9a], [170, -180, 0xff8a2b],
  ] as [number, number, number][]) {
    palmSpots.push({ x: px, z: pz, h: 9.6, glowColor: gc });
  }

  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.34, 1, 7));
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x765a44, roughness: 0.9 }));
  const frondGeo = trackGeo(new THREE.ConeGeometry(0.55, 4.4, 5));
  frondGeo.rotateX(Math.PI / 2);
  frondGeo.translate(0, 0, 2.0);
  const frondMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x248f58, roughness: 0.72, flatShading: true }));
  const glowRingGeo = trackGeo(new THREE.CylinderGeometry(0.5, 0.56, 0.2, 8));

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, palmSpots.length);
  const frondInst = new THREE.InstancedMesh(frondGeo, frondMat, palmSpots.length * 6);
  const glowMats = new Map<number, THREE.MeshStandardMaterial>();
  const getGlowMat = (hex: number) => {
    let m = glowMats.get(hex);
    if (!m) {
      m = trackMat(
        new THREE.MeshStandardMaterial({
          color: hex,
          emissive: new THREE.Color(hex),
          emissiveIntensity: 2.5,
          toneMapped: false,
        })
      );
      glowMats.set(hex, m);
    }
    return m;
  };

  const dummy = new THREE.Object3D();
  palmSpots.forEach((p, i) => {
    dummy.position.set(p.x, p.h * 0.5, p.z);
    dummy.rotation.set((i % 3 - 1) * 0.04, i * 1.1, (i % 2 === 0 ? 1 : -1) * 0.05);
    dummy.scale.set(1, p.h, 1);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    // Fronds radiating outward from top
    for (let f = 0; f < 6; f++) {
      dummy.position.set(p.x, p.h - 0.1, p.z);
      dummy.rotation.set(0.32 + (f % 2) * 0.12, (f / 6) * Math.PI * 2 + i * 0.4, 0);
      dummy.scale.set(1.05, 0.22, 1.0);
      dummy.updateMatrix();
      frondInst.setMatrixAt(i * 6 + f, dummy.matrix);
    }

    // Neon uplight collar ring around trunk base
    const ring = new THREE.Mesh(glowRingGeo, getGlowMat(p.glowColor));
    ring.position.set(p.x, 0.14, p.z);
    group.add(ring);

    // Solid trunk collision circle (except median palms inside wide Vice Blvd? Keep safe radius!)
    if (p.x !== -172) {
      circles.push({ x: p.x, z: p.z, radius: 0.42, label: 'Palmier' });
    }
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  frondInst.instanceMatrix.needsUpdate = true;
  frondInst.computeBoundingSphere();
  group.add(trunkInst);
  group.add(frondInst);

  // 8. FUNCTIONAL GLOWING TRAFFIC LIGHTS (Red / Amber / Green cycle!)
  const redMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xff2a3c, emissive: new THREE.Color(0xff2a3c), emissiveIntensity: 3.0, toneMapped: false }));
  const amberMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffb703, emissive: new THREE.Color(0xffb703), emissiveIntensity: 0.1, toneMapped: false }));
  const greenMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x00ff88, emissive: new THREE.Color(0x00ff88), emissiveIntensity: 3.0, toneMapped: false }));
  const offMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1a1e26, roughness: 0.6 }));

  const tlHeads: { red: THREE.Mesh; amber: THREE.Mesh; green: THREE.Mesh; phaseOffset: number }[] = [];
  const tlPoleGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.14, 6.2, 7));
  const tlArmGeo = trackGeo(new THREE.BoxGeometry(3.8, 0.16, 0.16));
  const tlBoxGeo = trackGeo(new THREE.BoxGeometry(0.45, 1.35, 0.36));
  const tlLensGeo = trackGeo(new THREE.SphereGeometry(0.15, 8, 8));

  for (const tl of LEONIDA_TRAFFIC_LIGHTS) {
    const tg = new THREE.Group();
    const pole = new THREE.Mesh(tlPoleGeo, darkMetalMat);
    pole.position.y = 3.1;
    tg.add(pole);
    const arm = new THREE.Mesh(tlArmGeo, darkMetalMat);
    arm.position.set(-1.8, 5.9, 0);
    tg.add(arm);
    const box = new THREE.Mesh(tlBoxGeo, darkMetalMat);
    box.position.set(-3.2, 5.85, 0);
    tg.add(box);

    const red = new THREE.Mesh(tlLensGeo, tl.phaseOffset === 0 ? greenMat : redMat);
    red.position.set(-3.2, 6.26, 0.18);
    const amber = new THREE.Mesh(tlLensGeo, offMat);
    amber.position.set(-3.2, 5.85, 0.18);
    const green = new THREE.Mesh(tlLensGeo, tl.phaseOffset === 0 ? redMat : greenMat);
    green.position.set(-3.2, 5.44, 0.18);
    tg.add(red, amber, green);
    tlHeads.push({ red, amber, green, phaseOffset: tl.phaseOffset });

    tg.position.set(tl.x, 0, tl.z);
    tg.rotation.y = tl.rotY;
    group.add(tg);
    circles.push({ x: tl.x, z: tl.z, radius: 0.32, label: 'Feu tricolore' });
  }

  // 9. SUNSET BEACH LIFEGUARD TOWER, MARINA PIERS, YACHTS & HIGHWAY SIGNS
  const lgGroup = new THREE.Group();
  const lgBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.8, 2.2, 3.8)), trackMat(new THREE.MeshStandardMaterial({ color: 0xfefefe, roughness: 0.6 })));
  lgBase.position.y = 3.1;
  lgGroup.add(lgBase);
  const lgRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.8, 0.45, 4.8)), trackMat(new THREE.MeshStandardMaterial({ color: 0xff5fa2, roughness: 0.5 })));
  lgRoof.position.y = 4.5;
  lgGroup.add(lgRoof);
  for (const [lx, lz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]] as [number, number][]) {
    const leg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 2.3, 0.28)), trackMat(new THREE.MeshStandardMaterial({ color: 0x00c8d7, roughness: 0.55 })));
    leg.position.set(lx, 1.15, lz);
    lgGroup.add(leg);
  }
  lgGroup.position.set(174, -0.05, 62);
  group.add(lgGroup);
  boxes.push({ cx: 174, cz: 62, hx: 2.1, hz: 2.1, rotY: 0, label: 'Poste de secours' });

  // Marina wooden yachts bobbing near Starlight Isle
  const yachtHullMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf7f9fc, roughness: 0.28, metalness: 0.2 }));
  const yachtGlassMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0a2540, roughness: 0.12, metalness: 0.85 }));
  const yachtSpots: [number, number, number][] = [
    [-100, -45, 0.2], [-102, 120, -0.1], [8, 125, 0.15], [12, -135, 0.05], [16, -305, -0.2],
  ];
  for (const [yx, yz, yr] of yachtSpots) {
    const yg = new THREE.Group();
    const hull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.2, 1.5, 12.5)), yachtHullMat);
    hull.position.y = 0.7;
    yg.add(hull);
    const cabin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 1.4, 5.8)), yachtGlassMat);
    cabin.position.set(0, 1.9, -0.6);
    yg.add(cabin);
    const stripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.3, 0.2, 12.2)), neonStripMatFallback(trackMat));
    stripe.position.y = 1.1;
    yg.add(stripe);
    yg.position.set(yx, LEONIDA_WATER_LEVEL + 0.1, yz);
    yg.rotation.y = yr;
    group.add(yg);
  }

  // Iconic Vice City / Leonida road signs
  const signs: { x: number; z: number; rotY: number; title: string; sub: string; bg: string; border: string }[] = [
    { x: 129, z: 120, rotY: -Math.PI / 2, title: 'OCEAN DRIVE', sub: 'VICE BEACH · ART DECO', bg: '#1e1338', border: '#ff3b9a' },
    { x: -12, z: -236, rotY: 0, title: 'VICE CAUSEWAY', sub: 'DOWNTOWN ←  ·  BEACH →', bg: '#0c3b4c', border: '#00f0ff' },
    { x: -115, z: 432, rotY: 0, title: 'LEONIDA KEYS', sub: 'MARINA & PLAGES ↓', bg: '#20153a', border: '#ff8a2b' },
  ];
  for (const s of signs) {
    const sg = new THREE.Group();
    for (const px of [-1.8, 1.8]) {
      const p = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.1, 0.1, 4.4, 7)), darkMetalMat);
      p.position.set(px, 2.2, 0);
      sg.add(p);
    }
    const board = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(5.6, 2.0, 0.2)),
      trackMat(new THREE.MeshStandardMaterial({ map: trackTex(createHighwaySignTex(s.title, s.sub, s.bg, s.border)), emissive: new THREE.Color(s.border), emissiveIntensity: 0.25 }))
    );
    board.position.set(0, 3.8, 0);
    sg.add(board);
    sg.position.set(s.x, 0, s.z);
    sg.rotation.y = s.rotY;
    group.add(sg);
    circles.push({ x: s.x, z: s.z, radius: 0.45, label: 'Panneau Leonida' });
  }

  // Soft glowing pink/cyan streetlight halos along Ocean Drive
  for (let z = -310; z <= 250; z += 62) {
    const h = new THREE.Sprite(haloSpriteMat);
    h.position.set(126, 7.6, z);
    h.scale.set(6.4, 6.4, 1);
    group.add(h);
  }

  const updateNightFactor = (nightFactor: number, elapsed: number) => {
    oceanUniforms.uTime.value = elapsed;
    skyUniforms.uTime.value = elapsed;
    // Keep Leonida neons vivid even during golden hour sunset!
    const neonBoost = 0.72 + nightFactor * 0.65;
    streetLampEmissiveMat.emissiveIntensity = 1.6 + neonBoost * 2.2;
    kasbahUplightMat.emissiveIntensity = 1.8 + neonBoost * 2.0;
    haloSpriteMat.opacity = 0.34 + nightFactor * 0.44;
    for (const pt of streetLights) {
      pt.intensity = 28 + nightFactor * 60;
    }

    // Cycle traffic lights realistically every 9 seconds
    const cycle = elapsed % 9.0;
    for (const tl of tlHeads) {
      const local = (cycle + tl.phaseOffset * 4.5) % 9.0;
      if (local < 3.6) {
        tl.red.material = offMat;
        tl.amber.material = offMat;
        tl.green.material = greenMat;
      } else if (local < 4.5) {
        tl.red.material = offMat;
        tl.amber.material = amberMat;
        tl.green.material = offMat;
      } else {
        tl.red.material = redMat;
        tl.amber.material = offMat;
        tl.green.material = offMat;
      }
    }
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
    },
  };
}

function neonStripMatFallback(trackMat: <T extends THREE.Material>(m: T) => T): THREE.MeshStandardMaterial {
  return trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: new THREE.Color(0x00e5ff),
      emissiveIntensity: 1.8,
      toneMapped: false,
    })
  );
}
