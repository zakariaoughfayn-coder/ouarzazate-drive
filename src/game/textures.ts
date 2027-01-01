import * as THREE from 'three';

export interface ProceduralTexturePack {
  piseAlbedo: THREE.CanvasTexture;
  piseBump: THREE.CanvasTexture;
  piseRoughness: THREE.CanvasTexture;
  piseFriezeAlbedo: THREE.CanvasTexture;
  asphaltAlbedo: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  roadMarkingAlbedo: THREE.CanvasTexture;
  roadMarkingRoughness: THREE.CanvasTexture;
  sandAlbedo: THREE.CanvasTexture;
  sandBump: THREE.CanvasTexture;
  sidewalkAlbedo: THREE.CanvasTexture;
  sidewalkBump: THREE.CanvasTexture;
  garageFloorAlbedo: THREE.CanvasTexture;
  palmFrondAlbedo: THREE.CanvasTexture;
  palmBarkAlbedo: THREE.CanvasTexture;
  buildingFacadeAlbedo: THREE.CanvasTexture;
  buildingFacadeBump: THREE.CanvasTexture;
  buildingFacadeNight: THREE.CanvasTexture;
  tireTreadAlbedo: THREE.CanvasTexture;
  tireTreadBump: THREE.CanvasTexture;
  carMetalFlakeBump: THREE.CanvasTexture;
  dustSprite: THREE.CanvasTexture;
  glowHalo: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  waterAlbedo: THREE.CanvasTexture;
  dispose: () => void;
}

function makeNoiseSeed(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isSRGB: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  wrap: THREE.Wrapping = THREE.RepeatWrapping
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(16, Math.max(4, anisotropy || 4));
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTexturePack {
  const all: THREE.Texture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    all.push(t);
    return t;
  };

  // 1. Pisé / Ocre Moroccan rammed earth wall (albedo + deep bump + matte roughness)
  const piseCanvas = document.createElement('canvas');
  piseCanvas.width = 512;
  piseCanvas.height = 512;
  const pctx = piseCanvas.getContext('2d')!;
  const pBumpCanvas = document.createElement('canvas');
  pBumpCanvas.width = 512;
  pBumpCanvas.height = 512;
  const pbctx = pBumpCanvas.getContext('2d')!;
  const pRoughCanvas = document.createElement('canvas');
  pRoughCanvas.width = 512;
  pRoughCanvas.height = 512;
  const prctx = pRoughCanvas.getContext('2d')!;
  const rng1 = makeNoiseSeed(4501);

  pctx.fillStyle = '#bc734b';
  pctx.fillRect(0, 0, 512, 512);
  pbctx.fillStyle = '#808080';
  pbctx.fillRect(0, 0, 512, 512);
  prctx.fillStyle = '#e5e5e5'; // very matte earthen plaster (0.90)
  prctx.fillRect(0, 0, 512, 512);

  // Horizontal rammed-earth lift bands (*banchées de pisé*)
  for (let y = 0; y < 512; y += 26) {
    const shade = (rng1() - 0.5) * 32;
    const r = Math.min(255, Math.max(0, 186 + shade));
    const g = Math.min(255, Math.max(0, 114 + shade * 0.7));
    const b = Math.min(255, Math.max(0, 74 + shade * 0.55));
    pctx.fillStyle = `rgb(${r},${g},${b})`;
    pctx.fillRect(0, y, 512, 26);

    // Subtle lift seam shadow & erosion streak
    pctx.fillStyle = 'rgba(72, 34, 18, 0.22)';
    pctx.fillRect(0, y, 512, 2);
    pbctx.fillStyle = '#3c3c3c';
    pbctx.fillRect(0, y, 512, 3);
    prctx.fillStyle = '#f8f8f8';
    prctx.fillRect(0, y, 512, 3);
  }
  // Vertical rain-wash streaks typical of Ouarzazate earthen walls
  for (let i = 0; i < 42; i++) {
    const sx = rng1() * 512;
    const sw = 4 + rng1() * 14;
    const sh = 60 + rng1() * 180;
    const grad = pctx.createLinearGradient(0, 0, 0, sh);
    grad.addColorStop(0, 'rgba(78, 38, 20, 0.22)');
    grad.addColorStop(1, 'rgba(78, 38, 20, 0)');
    pctx.fillStyle = grad;
    pctx.fillRect(sx, 0, sw, sh);
  }
  // Straw flecks, clay pits & fine pebbles
  for (let i = 0; i < 14000; i++) {
    const x = rng1() * 512;
    const y = rng1() * 512;
    const w = 1 + rng1() * 4.5;
    const h = 1 + rng1() * 2;
    const light = rng1() > 0.48;
    pctx.fillStyle = light ? 'rgba(232,188,136,0.18)' : 'rgba(92,44,24,0.22)';
    pctx.fillRect(x, y, w, h);
    pbctx.fillStyle = light ? 'rgba(218,218,218,0.28)' : 'rgba(42,42,42,0.32)';
    pbctx.fillRect(x, y, w, h);
    prctx.fillStyle = light ? 'rgba(210,210,210,0.4)' : 'rgba(250,250,250,0.4)';
    prctx.fillRect(x, y, w, h);
  }
  // Hairline mud cracks
  pctx.strokeStyle = 'rgba(68, 30, 16, 0.42)';
  pbctx.strokeStyle = '#1e1e1e';
  for (let c = 0; c < 18; c++) {
    let cx = rng1() * 512;
    let cy = rng1() * 512;
    pctx.beginPath();
    pbctx.beginPath();
    pctx.lineWidth = 1;
    pbctx.lineWidth = 1.4;
    pctx.moveTo(cx, cy);
    pbctx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (rng1() - 0.5) * 26;
      cy += rng1() * 22;
      pctx.lineTo(cx, cy);
      pbctx.lineTo(cx, cy);
    }
    pctx.stroke();
    pbctx.stroke();
  }
  // Traditional putlog scaffold holes (*trous de boulin*)
  for (let y = 38; y < 512; y += 78) {
    for (let x = 28; x < 512; x += 64) {
      pctx.fillStyle = 'rgba(54, 24, 14, 0.72)';
      pctx.fillRect(x, y, 7, 6);
      pbctx.fillStyle = '#0d0d0d';
      pbctx.fillRect(x, y, 7, 6);
    }
  }
  const piseAlbedo = track(configureTexture(piseCanvas, true, maxAnisotropy, 2, 2));
  const piseBump = track(configureTexture(pBumpCanvas, false, maxAnisotropy, 2, 2));
  const piseRoughness = track(configureTexture(pRoughCanvas, false, maxAnisotropy, 2, 2));

  // 2. Kasbah Taourirt Berber geometric carved frieze band (deep relief!)
  const friezeCanvas = document.createElement('canvas');
  friezeCanvas.width = 512;
  friezeCanvas.height = 256;
  const fctx = friezeCanvas.getContext('2d')!;
  fctx.drawImage(piseCanvas, 0, 0, 512, 256);
  // Subtle lime wash bands
  fctx.fillStyle = 'rgba(242, 224, 196, 0.34)';
  fctx.fillRect(0, 14, 512, 22);
  fctx.fillRect(0, 142, 512, 16);
  fctx.fillRect(0, 214, 512, 18);

  // Carved recessed Berber lozenges & chevron arches
  for (let x = 0; x < 512; x += 32) {
    // Deep recessed diamond
    fctx.fillStyle = '#532513';
    fctx.beginPath();
    fctx.moveTo(x + 16, 48);
    fctx.lineTo(x + 29, 86);
    fctx.lineTo(x + 16, 124);
    fctx.lineTo(x + 3, 86);
    fctx.closePath();
    fctx.fill();
    fctx.strokeStyle = 'rgba(235,204,162,0.58)';
    fctx.lineWidth = 2;
    fctx.stroke();

    // Inner raised lozenge
    fctx.fillStyle = '#c87e52';
    fctx.beginPath();
    fctx.moveTo(x + 16, 70);
    fctx.lineTo(x + 23, 86);
    fctx.lineTo(x + 16, 102);
    fctx.lineTo(x + 9, 86);
    fctx.closePath();
    fctx.fill();

    // Sawtooth niche row below
    fctx.fillStyle = '#4a1f0f';
    fctx.beginPath();
    fctx.moveTo(x + 4, 206);
    fctx.lineTo(x + 16, 164);
    fctx.lineTo(x + 28, 206);
    fctx.closePath();
    fctx.fill();
  }
  const piseFriezeAlbedo = track(configureTexture(friezeCanvas, true, maxAnisotropy, 3, 1));

  // 3. Weathered Ouarzazate Asphalt (coarse basalt grain + cracks + patch seams + roughness)
  const aspCanvas = document.createElement('canvas');
  aspCanvas.width = 512;
  aspCanvas.height = 512;
  const actx = aspCanvas.getContext('2d')!;
  const aspBumpCanvas = document.createElement('canvas');
  aspBumpCanvas.width = 512;
  aspBumpCanvas.height = 512;
  const abctx = aspBumpCanvas.getContext('2d')!;
  const aspRoughCanvas = document.createElement('canvas');
  aspRoughCanvas.width = 512;
  aspRoughCanvas.height = 512;
  const arctx = aspRoughCanvas.getContext('2d')!;
  const rng2 = makeNoiseSeed(9912);

  actx.fillStyle = '#363433';
  actx.fillRect(0, 0, 512, 512);
  abctx.fillStyle = '#808080';
  abctx.fillRect(0, 0, 512, 512);
  arctx.fillStyle = '#c8c8c8';
  arctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt aggregate speckles (warm desert dust trapped in pores)
  for (let i = 0; i < 36000; i++) {
    const x = rng2() * 512;
    const y = rng2() * 512;
    const s = 1 + rng2() * 2.2;
    const v = 28 + rng2() * 68;
    const dusty = rng2() > 0.78;
    actx.fillStyle = dusty
      ? `rgb(${v + 24}, ${v + 12}, ${v})`
      : `rgb(${v + 4}, ${v + 2}, ${v})`;
    actx.fillRect(x, y, s, s);
    const bv = 55 + rng2() * 145;
    abctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    abctx.fillRect(x, y, s, s);
  }
  // Longitudinal polished tire wear tracks
  for (const tx of [100, 152, 310, 362]) {
    actx.fillStyle = 'rgba(20, 20, 22, 0.34)';
    actx.fillRect(tx, 0, 42, 512);
    arctx.fillStyle = 'rgba(130, 130, 130, 0.65)';
    arctx.fillRect(tx, 0, 42, 512);
  }
  // Realistic road cracks & dark tar patch lines
  actx.strokeStyle = 'rgba(15, 14, 14, 0.72)';
  abctx.strokeStyle = '#181818';
  for (let k = 0; k < 14; k++) {
    let cx = rng2() * 512;
    let cy = rng2() * 512;
    actx.lineWidth = 1.2 + rng2() * 1.4;
    abctx.lineWidth = 2.0;
    actx.beginPath();
    abctx.beginPath();
    actx.moveTo(cx, cy);
    abctx.moveTo(cx, cy);
    for (let s = 0; s < 6; s++) {
      cx += (rng2() - 0.5) * 34;
      cy += (rng2() - 0.25) * 44;
      actx.lineTo(cx, cy);
      abctx.lineTo(cx, cy);
    }
    actx.stroke();
    abctx.stroke();
  }
  const asphaltAlbedo = track(configureTexture(aspCanvas, true, maxAnisotropy, 1, 1));
  const asphaltBump = track(configureTexture(aspBumpCanvas, false, maxAnisotropy, 1, 1));

  // 4. Moroccan Highway Road (weathered asphalt + worn markings + ochre sand drift on edges!)
  const rmCanvas = document.createElement('canvas');
  rmCanvas.width = 512;
  rmCanvas.height = 512;
  const rmctx = rmCanvas.getContext('2d')!;
  rmctx.drawImage(aspCanvas, 0, 0);

  // Solid worn edge lines
  rmctx.fillStyle = 'rgba(232, 224, 206, 0.72)';
  rmctx.fillRect(38, 0, 10, 512);
  rmctx.fillRect(464, 0, 10, 512);
  // Dashed weathered centerline
  rmctx.fillStyle = 'rgba(238, 226, 194, 0.8)';
  rmctx.fillRect(250, 28, 12, 178);
  rmctx.fillRect(250, 288, 12, 178);
  // Scuff away bits of painted lines so they look authentically worn by heat & trucks
  for (let i = 0; i < 650; i++) {
    const wy = rng2() * 512;
    rmctx.fillStyle = 'rgba(54, 52, 51, 0.58)';
    rmctx.fillRect(248 + rng2() * 16, wy, 3 + rng2() * 6, 2 + rng2() * 5);
    rmctx.fillRect(36 + rng2() * 14, wy, 3 + rng2() * 4, 2 + rng2() * 4);
    rmctx.fillRect(462 + rng2() * 14, wy, 3 + rng2() * 4, 2 + rng2() * 4);
  }
  // Ochre desert sand creeping irregularly across road shoulders
  const gradL = rmctx.createLinearGradient(0, 0, 118, 0);
  gradL.addColorStop(0, 'rgba(196, 134, 84, 0.86)');
  gradL.addColorStop(0.42, 'rgba(192, 130, 82, 0.36)');
  gradL.addColorStop(1, 'rgba(192, 130, 82, 0)');
  rmctx.fillStyle = gradL;
  rmctx.fillRect(0, 0, 118, 512);
  const gradR = rmctx.createLinearGradient(512, 0, 394, 0);
  gradR.addColorStop(0, 'rgba(196, 134, 84, 0.86)');
  gradR.addColorStop(0.42, 'rgba(192, 130, 82, 0.36)');
  gradR.addColorStop(1, 'rgba(192, 130, 82, 0)');
  rmctx.fillStyle = gradR;
  rmctx.fillRect(394, 0, 118, 512);
  // Subtle sandy patches blown onto road center
  for (let i = 0; i < 42; i++) {
    const sx = rng2() * 512;
    const sy = rng2() * 512;
    const rx = 20 + rng2() * 60;
    const g = rmctx.createRadialGradient(sx, sy, 2, sx, sy, rx);
    g.addColorStop(0, 'rgba(198, 140, 92, 0.22)');
    g.addColorStop(1, 'rgba(198, 140, 92, 0)');
    rmctx.fillStyle = g;
    rmctx.fillRect(sx - rx, sy - rx, rx * 2, rx * 2);
  }
  const roadMarkingAlbedo = track(configureTexture(rmCanvas, true, maxAnisotropy, 1, 1));
  const roadMarkingRoughness = track(configureTexture(aspRoughCanvas, false, maxAnisotropy, 1, 1));

  // 5. Desert Reg / Ochre Sand (rich gravel & wind ripples)
  const sandCanvas = document.createElement('canvas');
  sandCanvas.width = 512;
  sandCanvas.height = 512;
  const sctx = sandCanvas.getContext('2d')!;
  const sandBumpCanvas = document.createElement('canvas');
  sandBumpCanvas.width = 512;
  sandBumpCanvas.height = 512;
  const sbctx = sandBumpCanvas.getContext('2d')!;
  const rng3 = makeNoiseSeed(7773);

  sctx.fillStyle = '#c49263';
  sctx.fillRect(0, 0, 512, 512);
  sbctx.fillStyle = '#808080';
  sbctx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 2) {
    const wave = Math.sin((y / 512) * Math.PI * 18) * 0.5 + 0.5;
    sctx.fillStyle = `rgba(226, 184, 134, ${0.05 + wave * 0.09})`;
    sctx.fillRect(0, y, 512, 2);
    sbctx.fillStyle = `rgb(${108 + wave * 42}, ${108 + wave * 42}, ${108 + wave * 42})`;
    sbctx.fillRect(0, y, 512, 2);
  }
  for (let i = 0; i < 16000; i++) {
    const x = rng3() * 512;
    const y = rng3() * 512;
    const sz = 1 + rng3() * 4.2;
    const dark = rng3() > 0.48;
    sctx.fillStyle = dark ? 'rgba(116, 66, 38, 0.28)' : 'rgba(232, 198, 152, 0.25)';
    sctx.fillRect(x, y, sz, sz * 0.85);
    sbctx.fillStyle = dark ? 'rgba(56,56,56,0.34)' : 'rgba(222,222,222,0.32)';
    sbctx.fillRect(x, y, sz, sz * 0.85);
  }
  const sandAlbedo = track(configureTexture(sandCanvas, true, maxAnisotropy, 44, 44));
  const sandBump = track(configureTexture(sandBumpCanvas, false, maxAnisotropy, 44, 44));

  // 6. Stone Sidewalk Pavers (*trottoirs en pierre marocaine*)
  const swCanvas = document.createElement('canvas');
  swCanvas.width = 512;
  swCanvas.height = 512;
  const swCtx = swCanvas.getContext('2d')!;
  const swBumpCanvas = document.createElement('canvas');
  swBumpCanvas.width = 512;
  swBumpCanvas.height = 512;
  const swBCtx = swBumpCanvas.getContext('2d')!;
  swCtx.fillStyle = '#c2a78b';
  swCtx.fillRect(0, 0, 512, 512);
  swBCtx.fillStyle = '#b8b8b8';
  swBCtx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 8; row++) {
    const offset = row % 2 === 0 ? 0 : 32;
    for (let col = -1; col < 9; col++) {
      const px = col * 64 + offset;
      const py = row * 64;
      const v = (rng1() - 0.5) * 24;
      swCtx.fillStyle = `rgb(${190 + v}, ${160 + v * 0.9}, ${130 + v * 0.7})`;
      swCtx.fillRect(px + 2, py + 2, 60, 60);
      swCtx.strokeStyle = 'rgba(84, 58, 40, 0.55)';
      swCtx.lineWidth = 3;
      swCtx.strokeRect(px + 1, py + 1, 62, 62);
      swBCtx.strokeStyle = '#303030';
      swBCtx.lineWidth = 4;
      swBCtx.strokeRect(px + 1, py + 1, 62, 62);
    }
  }
  const sidewalkAlbedo = track(configureTexture(swCanvas, true, maxAnisotropy, 12, 1.4));
  const sidewalkBump = track(configureTexture(swBumpCanvas, false, maxAnisotropy, 12, 1.4));

  // 7. Garage Floor (polished architectural concrete slabs)
  const gCanvas = document.createElement('canvas');
  gCanvas.width = 512;
  gCanvas.height = 512;
  const gctx = gCanvas.getContext('2d')!;
  const rng4 = makeNoiseSeed(3031);
  gctx.fillStyle = '#212328';
  gctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const v = 26 + rng4() * 28;
    gctx.fillStyle = `rgba(${v}, ${v + 1}, ${v + 3}, 0.28)`;
    gctx.fillRect(rng4() * 512, rng4() * 512, 3 + rng4() * 14, 3 + rng4() * 14);
  }
  gctx.strokeStyle = 'rgba(10, 11, 14, 0.7)';
  gctx.lineWidth = 3;
  gctx.strokeRect(0, 0, 256, 256);
  gctx.strokeRect(256, 0, 256, 256);
  gctx.strokeRect(0, 256, 256, 256);
  gctx.strokeRect(256, 256, 256, 256);
  const garageFloorAlbedo = track(configureTexture(gCanvas, true, maxAnisotropy, 6, 6));

  // 8. Detailed Palm Frond (rich alpha-cutout leaflets with veins & dry tips)
  const pfCanvas = document.createElement('canvas');
  pfCanvas.width = 256;
  pfCanvas.height = 512;
  const pfctx = pfCanvas.getContext('2d')!;
  pfctx.clearRect(0, 0, 256, 512);
  pfctx.fillStyle = '#536b2c';
  pfctx.fillRect(123, 14, 10, 498);
  for (let i = 0; i < 30; i++) {
    const t = i / 29;
    const y = 32 + t * 452;
    const len = 114 * Math.sin(t * Math.PI * 0.94 + 0.1);
    const g = Math.floor(82 + t * 38);
    const r = Math.floor(48 + t * 28);
    pfctx.fillStyle = `rgb(${r}, ${g}, 34)`;
    pfctx.beginPath();
    pfctx.moveTo(126, y);
    pfctx.lineTo(126 - len, y - 30 + t * 20);
    pfctx.lineTo(126 - len * 0.65, y + 9);
    pfctx.closePath();
    pfctx.fill();
    pfctx.beginPath();
    pfctx.moveTo(130, y);
    pfctx.lineTo(130 + len, y - 30 + t * 20);
    pfctx.lineTo(130 + len * 0.65, y + 9);
    pfctx.closePath();
    pfctx.fill();
  }
  const palmFrondAlbedo = track(
    configureTexture(pfCanvas, true, maxAnisotropy, 1, 1, THREE.ClampToEdgeWrapping)
  );

  // 9. Palm Bark (diamond scaly date-palm petiole scars)
  const pbCanvas = document.createElement('canvas');
  pbCanvas.width = 256;
  pbCanvas.height = 256;
  const pkbCtx = pbCanvas.getContext('2d')!;
  pkbCtx.fillStyle = '#5e432c';
  pkbCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 12; row++) {
    const y = row * 22;
    const ox = row % 2 === 0 ? 0 : 16;
    for (let x = -16; x < 272; x += 32) {
      pkbCtx.fillStyle = '#75563b';
      pkbCtx.beginPath();
      pkbCtx.moveTo(x + ox + 16, y);
      pkbCtx.lineTo(x + ox + 30, y + 10);
      pkbCtx.lineTo(x + ox + 16, y + 20);
      pkbCtx.lineTo(x + ox + 2, y + 10);
      pkbCtx.closePath();
      pkbCtx.fill();
      pkbCtx.strokeStyle = '#362316';
      pkbCtx.lineWidth = 2;
      pkbCtx.stroke();
    }
  }
  const palmBarkAlbedo = track(configureTexture(pbCanvas, true, maxAnisotropy, 1, 4));

  // 10. Detailed Moroccan Building Facade (carved wood windows, wrought iron grilles, lime arch surrounds, bump & warm night map)
  const bfCanvas = document.createElement('canvas');
  bfCanvas.width = 512;
  bfCanvas.height = 512;
  const bfCtx = bfCanvas.getContext('2d')!;
  const bfBumpCanvas = document.createElement('canvas');
  bfBumpCanvas.width = 512;
  bfBumpCanvas.height = 512;
  const bfBCtx = bfBumpCanvas.getContext('2d')!;
  const bfnCanvas = document.createElement('canvas');
  bfnCanvas.width = 512;
  bfnCanvas.height = 512;
  const bfnCtx = bfnCanvas.getContext('2d')!;

  // Layered earthen stucco base
  bfCtx.drawImage(piseCanvas, 0, 0, 512, 512);
  bfCtx.fillStyle = 'rgba(222, 160, 120, 0.25)';
  bfCtx.fillRect(0, 0, 512, 512);
  bfBCtx.fillStyle = '#909090';
  bfBCtx.fillRect(0, 0, 512, 512);
  bfnCtx.fillStyle = '#000000';
  bfnCtx.fillRect(0, 0, 512, 512);

  // Carved horizontal stucco cornices + geometric frieze
  bfCtx.fillStyle = '#e8d0b2';
  bfCtx.fillRect(0, 0, 512, 22);
  bfCtx.fillRect(0, 168, 512, 12);
  bfCtx.fillRect(0, 336, 512, 12);
  bfBCtx.fillStyle = '#dadada';
  bfBCtx.fillRect(0, 0, 512, 22);
  bfBCtx.fillRect(0, 168, 512, 12);
  bfBCtx.fillRect(0, 336, 512, 12);

  const rng5 = makeNoiseSeed(5521);
  // Horseshoe-arched recessed windows with carved cedar shutters & wrought-iron grille (*ferronnerie*)
  for (let row = 0; row < 3; row++) {
    const wy = row * 168 + 46;
    for (let col = 0; col < 4; col++) {
      const wx = col * 128 + 34;
      // Cream lime surround pilaster & arch
      bfCtx.fillStyle = '#ead5b8';
      bfCtx.fillRect(wx - 8, wy - 8, 76, 102);
      bfBCtx.fillStyle = '#dcdcdc';
      bfBCtx.fillRect(wx - 8, wy - 8, 76, 102);

      // Deep recessed cedar window opening
      bfCtx.fillStyle = '#332015';
      bfCtx.beginPath();
      bfCtx.arc(wx + 30, wy + 26, 26, Math.PI, 0);
      bfCtx.lineTo(wx + 56, wy + 86);
      bfCtx.lineTo(wx + 4, wy + 86);
      bfCtx.closePath();
      bfCtx.fill();

      bfBCtx.fillStyle = '#141414';
      bfBCtx.beginPath();
      bfBCtx.arc(wx + 30, wy + 26, 26, Math.PI, 0);
      bfBCtx.lineTo(wx + 56, wy + 86);
      bfBCtx.lineTo(wx + 4, wy + 86);
      bfBCtx.closePath();
      bfBCtx.fill();

      // Dark reflective glass panes inside cedar mullions
      bfCtx.fillStyle = '#1d2736';
      bfCtx.fillRect(wx + 10, wy + 26, 40, 56);
      // Warm night glow for ~62% of windows
      if (rng5() < 0.62) {
        const wGrad = bfnCtx.createLinearGradient(0, wy, 0, wy + 86);
        wGrad.addColorStop(0, '#ffcb7a');
        wGrad.addColorStop(1, '#e88b35');
        bfnCtx.fillStyle = wGrad;
        bfnCtx.beginPath();
        bfnCtx.arc(wx + 30, wy + 26, 22, Math.PI, 0);
        bfnCtx.lineTo(wx + 52, wy + 82);
        bfnCtx.lineTo(wx + 8, wy + 82);
        bfnCtx.closePath();
        bfnCtx.fill();
      }

      // Carved wooden mullion & wrought-iron diamond lattice
      bfCtx.strokeStyle = '#191614';
      bfCtx.lineWidth = 2.5;
      bfCtx.strokeRect(wx + 10, wy + 26, 40, 56);
      for (let gx = 18; gx <= 42; gx += 12) {
        bfCtx.beginPath();
        bfCtx.moveTo(wx + gx, wy + 26);
        bfCtx.lineTo(wx + gx, wy + 82);
        bfCtx.stroke();
      }
      bfCtx.beginPath();
      bfCtx.moveTo(wx + 10, wy + 52);
      bfCtx.lineTo(wx + 50, wy + 52);
      bfCtx.stroke();

      // Keep mullions crisp dark in emissive map
      bfnCtx.strokeStyle = '#15100c';
      bfnCtx.lineWidth = 3;
      bfnCtx.beginPath();
      bfnCtx.moveTo(wx + 30, wy + 8);
      bfnCtx.lineTo(wx + 30, wy + 84);
      bfnCtx.moveTo(wx + 8, wy + 52);
      bfnCtx.lineTo(wx + 52, wy + 52);
      bfnCtx.stroke();
    }
  }
  const buildingFacadeAlbedo = track(configureTexture(bfCanvas, true, maxAnisotropy, 1, 1));
  const buildingFacadeBump = track(configureTexture(bfBumpCanvas, false, maxAnisotropy, 1, 1));
  const buildingFacadeNight = track(configureTexture(bfnCanvas, true, maxAnisotropy, 1, 1));

  // 11. Sculpted Tire Tread (albedo + deep chevron bump)
  const ttCanvas = document.createElement('canvas');
  ttCanvas.width = 256;
  ttCanvas.height = 512;
  const ttCtx = ttCanvas.getContext('2d')!;
  const ttBCanvas = document.createElement('canvas');
  ttBCanvas.width = 256;
  ttBCanvas.height = 512;
  const ttBCtx = ttBCanvas.getContext('2d')!;
  ttCtx.fillStyle = '#1a1b1e';
  ttCtx.fillRect(0, 0, 256, 512);
  ttBCtx.fillStyle = '#d0d0d0';
  ttBCtx.fillRect(0, 0, 256, 512);
  // Deep circumferential water channels
  for (const cx of [58, 122, 186]) {
    ttCtx.fillStyle = '#09090b';
    ttCtx.fillRect(cx, 0, 12, 512);
    ttBCtx.fillStyle = '#141414';
    ttBCtx.fillRect(cx, 0, 12, 512);
  }
  // Angled shoulder tread lugs
  ttCtx.strokeStyle = '#0a0a0c';
  ttBCtx.strokeStyle = '#181818';
  ttCtx.lineWidth = 8;
  ttBCtx.lineWidth = 10;
  for (let y = 0; y < 512; y += 32) {
    ttCtx.beginPath();
    ttCtx.moveTo(0, y + 14);
    ttCtx.lineTo(128, y);
    ttCtx.lineTo(256, y + 14);
    ttCtx.stroke();
    ttBCtx.beginPath();
    ttBCtx.moveTo(0, y + 14);
    ttBCtx.lineTo(128, y);
    ttBCtx.lineTo(256, y + 14);
    ttBCtx.stroke();
  }
  const tireTreadAlbedo = track(configureTexture(ttCanvas, true, maxAnisotropy, 1, 2));
  const tireTreadBump = track(configureTexture(ttBCanvas, false, maxAnisotropy, 1, 2));

  // 12. Subtle metallic paint micro-flake bump
  const mfCanvas = document.createElement('canvas');
  mfCanvas.width = 256;
  mfCanvas.height = 256;
  const mfCtx = mfCanvas.getContext('2d')!;
  mfCtx.fillStyle = '#808080';
  mfCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 12000; i++) {
    const v = 108 + rng2() * 40;
    mfCtx.fillStyle = `rgb(${v},${v},${v})`;
    mfCtx.fillRect(rng2() * 256, rng2() * 256, 1.5, 1.5);
  }
  const carMetalFlakeBump = track(configureTexture(mfCanvas, false, maxAnisotropy, 8, 8));

  // 13. Soft dust puff sprite
  const dCanvas = document.createElement('canvas');
  dCanvas.width = 128;
  dCanvas.height = 128;
  const dctx = dCanvas.getContext('2d')!;
  const dGrad = dctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  dGrad.addColorStop(0, 'rgba(225, 186, 138, 0.72)');
  dGrad.addColorStop(0.45, 'rgba(206, 156, 108, 0.36)');
  dGrad.addColorStop(1, 'rgba(196, 144, 96, 0)');
  dctx.fillStyle = dGrad;
  dctx.fillRect(0, 0, 128, 128);
  const dustSprite = track(
    configureTexture(dCanvas, true, 1, 1, 1, THREE.ClampToEdgeWrapping)
  );

  // 14. Optical Light Bloom / Halo sprite (used on street lanterns, headlights, taillights)
  const hCanvas = document.createElement('canvas');
  hCanvas.width = 128;
  hCanvas.height = 128;
  const hctx = hCanvas.getContext('2d')!;
  const hGrad = hctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  hGrad.addColorStop(0, 'rgba(255, 250, 232, 0.95)');
  hGrad.addColorStop(0.18, 'rgba(255, 206, 132, 0.55)');
  hGrad.addColorStop(0.5, 'rgba(245, 156, 72, 0.16)');
  hGrad.addColorStop(1, 'rgba(245, 156, 72, 0)');
  hctx.fillStyle = hGrad;
  hctx.fillRect(0, 0, 128, 128);
  const glowHalo = track(
    configureTexture(hCanvas, true, 1, 1, 1, THREE.ClampToEdgeWrapping)
  );

  // 15. Contact shadow
  const csCanvas = document.createElement('canvas');
  csCanvas.width = 128;
  csCanvas.height = 128;
  const csCtx = csCanvas.getContext('2d')!;
  const csGrad = csCtx.createRadialGradient(64, 64, 18, 64, 64, 62);
  csGrad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
  csGrad.addColorStop(0.62, 'rgba(0, 0, 0, 0.36)');
  csGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  csCtx.fillStyle = csGrad;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadow = track(
    configureTexture(csCanvas, true, 1, 1, 1, THREE.ClampToEdgeWrapping)
  );

  // 16. Oued shimmering water
  const wCanvas = document.createElement('canvas');
  wCanvas.width = 256;
  wCanvas.height = 256;
  const wctx = wCanvas.getContext('2d')!;
  wctx.fillStyle = '#366570';
  wctx.fillRect(0, 0, 256, 256);
  const rng6 = makeNoiseSeed(2027);
  for (let i = 0; i < 700; i++) {
    wctx.fillStyle = rng6() > 0.5 ? 'rgba(136, 192, 200, 0.16)' : 'rgba(22, 48, 56, 0.2)';
    wctx.fillRect(rng6() * 256, rng6() * 256, 22 + rng6() * 48, 2 + rng6() * 4);
  }
  const waterAlbedo = track(configureTexture(wCanvas, true, maxAnisotropy, 4, 16));

  return {
    piseAlbedo,
    piseBump,
    piseRoughness,
    piseFriezeAlbedo,
    asphaltAlbedo,
    asphaltBump,
    roadMarkingAlbedo,
    roadMarkingRoughness,
    sandAlbedo,
    sandBump,
    sidewalkAlbedo,
    sidewalkBump,
    garageFloorAlbedo,
    palmFrondAlbedo,
    palmBarkAlbedo,
    buildingFacadeAlbedo,
    buildingFacadeBump,
    buildingFacadeNight,
    tireTreadAlbedo,
    tireTreadBump,
    carMetalFlakeBump,
    dustSprite,
    glowHalo,
    contactShadow,
    waterAlbedo,
    dispose: () => {
      for (const tex of all) tex.dispose();
    },
  };
}
