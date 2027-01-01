import * as THREE from 'three';
import type { ProceduralTexturePack } from './textures';

export interface GarageHandles {
  group: THREE.Group;
  turntable: THREE.Group;
  dispose: () => void;
}

export function buildMoroccanGarage(textures: ProceduralTexturePack): GarageHandles {
  const group = new THREE.Group();
  const turntable = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  // Floor (polished concrete architectural slab)
  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.garageFloorAlbedo,
      roughness: 0.36,
      metalness: 0.12,
    })
  );
  const floor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(46, 46)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  // Rotating circular showroom turntable
  const plinthMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1c1e23,
      roughness: 0.28,
      metalness: 0.45,
    })
  );
  const ringMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe59a38,
      emissive: new THREE.Color(0xe59a38),
      emissiveIntensity: 0.85,
      roughness: 0.3,
      metalness: 0.6,
    })
  );
  const plinth = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.85, 4.1, 0.14, 64)), plinthMat);
  plinth.position.y = 0.07;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  turntable.add(plinth);

  const glowRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(3.96, 0.035, 10, 72)), ringMat);
  glowRing.rotation.x = Math.PI / 2;
  glowRing.position.y = 0.08;
  turntable.add(glowRing);
  group.add(turntable);

  // Moroccan architectural showroom enclosure (warm pisé walls + dramatic sunset desert arch)
  const wallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b2c25,
      map: textures.piseAlbedo,
      bumpMap: textures.piseBump,
      bumpScale: 0.12,
      roughness: 0.88,
      metalness: 0.02,
    })
  );
  const trimMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x181a1f,
      roughness: 0.42,
      metalness: 0.82,
    })
  );
  const ledMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff5e4,
      emissive: new THREE.Color(0xffdfa6),
      emissiveIntensity: 1.85,
      roughness: 0.2,
    })
  );

  // Back architectural curved/segmented wall with recessed arches
  const backWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(28, 8.5, 1.0)), wallMat);
  backWall.position.set(0, 4.25, -10.5);
  backWall.receiveShadow = true;
  group.add(backWall);

  // Flanking colonnade walls
  for (const side of [-1, 1]) {
    const sWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.0, 8.5, 22)), wallMat);
    sWall.position.set(side * 12.5, 4.25, 0);
    sWall.receiveShadow = true;
    group.add(sWall);

    // Decorative vertical steel fins
    for (let z = -8; z <= 8; z += 4) {
      const fin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 8.2, 0.42)), trimMetalMat);
      fin.position.set(side * 11.8, 4.1, z);
      group.add(fin);
    }
  }

  // Overhead minimalist LED strip canopy (sleek motorsport showroom lighting)
  for (const zOff of [-3.4, 0, 3.4]) {
    const beam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.6, 0.16, 0.52)), trimMetalMat);
    beam.position.set(0, 5.2, zOff);
    group.add(beam);

    const strip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.0, 0.05, 0.28)), ledMat);
    strip.position.set(0, 5.1, zOff);
    group.add(strip);
  }

  // Moroccan geometric accent screen panels on back wall
  for (const xOff of [-6.5, 0, 6.5]) {
    const panel = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(4.6, 5.2, 0.24)),
      trackMat(
        new THREE.MeshStandardMaterial({
          map: textures.piseFriezeAlbedo,
          color: 0x8f5d42,
          roughness: 0.82,
        })
      )
    );
    panel.position.set(xOff, 3.2, -9.85);
    group.add(panel);
  }

  // Low spare-tire & tool chest props in corner for garage realism
  const tireMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.88 }));
  const tireGeo = trackGeo(new THREE.TorusGeometry(0.36, 0.14, 12, 24));
  for (let i = 0; i < 3; i++) {
    const t = new THREE.Mesh(tireGeo, tireMat);
    t.rotation.x = Math.PI / 2;
    t.position.set(-8.6, 0.16 + i * 0.28, -7.2);
    t.castShadow = true;
    group.add(t);
  }

  // Warm terracotta planter boxes with small desert palms
  const potMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xa65938, roughness: 0.88 }));
  const frondMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.palmFrondAlbedo,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.8,
    })
  );
  for (const px of [-6.2, 6.2]) {
    const pot = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.56, 0.42, 0.85, 10)), potMat);
    pot.position.set(px, 0.42, -5.8);
    pot.castShadow = true;
    group.add(pot);
    for (let f = 0; f < 5; f++) {
      const fr = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.65, 1.5)), frondMat);
      fr.position.set(px, 1.45, -5.8);
      fr.rotation.set(0.68, (f / 5) * Math.PI * 2, 0, 'YXZ');
      group.add(fr);
    }
  }

  // Subtle showroom lights
  const key = new THREE.DirectionalLight(0xffe1b5, 2.2);
  key.position.set(6, 9, 8);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -8;
  key.shadow.camera.right = 8;
  key.shadow.camera.top = 8;
  key.shadow.camera.bottom = -8;
  key.shadow.bias = -0.0005;
  group.add(key);

  const rim = new THREE.DirectionalLight(0x9bc4f0, 1.25);
  rim.position.set(-7, 5, -6);
  group.add(rim);

  const warmGlow = new THREE.PointLight(0xffb562, 18, 22, 1.6);
  warmGlow.position.set(0, 4.4, 2.5);
  group.add(warmGlow);

  const hemi = new THREE.HemisphereLight(0xd9cfc0, 0x3b2c25, 0.72);
  group.add(hemi);

  return {
    group,
    turntable,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
