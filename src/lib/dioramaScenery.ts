import * as THREE from 'three';
import { VoxelTheme } from '@/lib/voxelQrGenerator';

export interface DioramaSceneryHandle {
  group: THREE.Group;
  update: (elapsed: number, delta: number, reduceMotion: boolean) => void;
  dispose: () => void;
}

interface RoundedLoopPoint {
  x: number;
  z: number;
  angle: number;
}

/**
 * Samples a point and tangent heading along a rounded-square perimeter loop
 * centered at (0, 0) with half-extent `half` and corner radius `cornerRadius`.
 */
function sampleRoundedSquareLoop(
  t: number,
  half: number,
  cornerRadius: number
): RoundedLoopPoint {
  const r = Math.min(cornerRadius, half * 0.45);
  const straight = Math.max(0.01, (half - r) * 2);
  const arcLen = (Math.PI * 0.5) * r;
  const perimeter = 4 * straight + 4 * arcLen;

  let dist = (((t % 1) + 1) % 1) * perimeter;
  const innerHalf = half - r;

  // Segment 1: Top edge (-X to +X at -Z)
  if (dist < straight) {
    return { x: -innerHalf + dist, z: -half, angle: 0 };
  }
  dist -= straight;

  // Corner 1: Top-Right
  if (dist < arcLen) {
    const a = -Math.PI * 0.5 + (dist / r);
    return {
      x: innerHalf + Math.cos(a) * r,
      z: -innerHalf + Math.sin(a) * r,
      angle: a + Math.PI * 0.5,
    };
  }
  dist -= arcLen;

  // Segment 2: Right edge (-Z to +Z at +X)
  if (dist < straight) {
    return { x: half, z: -innerHalf + dist, angle: Math.PI * 0.5 };
  }
  dist -= straight;

  // Corner 2: Bottom-Right
  if (dist < arcLen) {
    const a = dist / r;
    return {
      x: innerHalf + Math.cos(a) * r,
      z: innerHalf + Math.sin(a) * r,
      angle: a + Math.PI * 0.5,
    };
  }
  dist -= arcLen;

  // Segment 3: Bottom edge (+X to -X at +Z)
  if (dist < straight) {
    return { x: innerHalf - dist, z: half, angle: Math.PI };
  }
  dist -= straight;

  // Corner 3: Bottom-Left
  if (dist < arcLen) {
    const a = Math.PI * 0.5 + (dist / r);
    return {
      x: -innerHalf + Math.cos(a) * r,
      z: innerHalf + Math.sin(a) * r,
      angle: a + Math.PI * 0.5,
    };
  }
  dist -= arcLen;

  // Segment 4: Left edge (+Z to -Z at -X)
  if (dist < straight) {
    return { x: -half, z: innerHalf - dist, angle: -Math.PI * 0.5 };
  }
  dist -= straight;

  // Corner 4: Top-Left
  const a = Math.PI + (dist / r);
  return {
    x: -innerHalf + Math.cos(a) * r,
    z: -innerHalf + Math.sin(a) * r,
    angle: a + Math.PI * 0.5,
  };
}

/**
 * Builds 4 rectangular slabs forming a square frame ring from `innerHalf` to `outerHalf`.
 */
function addSquareFrameRing(
  parent: THREE.Group,
  innerHalf: number,
  outerHalf: number,
  thickness: number,
  yCenter: number,
  material: THREE.Material
): THREE.Mesh[] {
  const width = outerHalf - innerHalf;
  const mid = (innerHalf + outerHalf) * 0.5;
  const fullSpan = outerHalf * 2;
  const innerSpan = innerHalf * 2;

  const specs: [number, number, number, number][] = [
    [0, -mid, fullSpan, width], // North
    [0, mid, fullSpan, width], // South
    [-mid, 0, width, innerSpan], // West
    [mid, 0, width, innerSpan], // East
  ];

  const meshes: THREE.Mesh[] = [];
  for (const [x, z, w, d] of specs) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, thickness, d), material);
    mesh.position.set(x, yCenter, z);
    mesh.receiveShadow = true;
    parent.add(mesh);
    meshes.push(mesh);
  }
  return meshes;
}

function disposeGroupContents(root: THREE.Group) {
  root.traverse((obj) => {
    const renderable = obj as THREE.Mesh & {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };
    if (renderable.geometry) {
      renderable.geometry.dispose();
    }
    if (renderable.material) {
      if (Array.isArray(renderable.material)) {
        renderable.material.forEach((m) => m.dispose());
      } else {
        renderable.material.dispose();
      }
    }
  });
}

function buildKyotoZenScenery(
  outerStart: number,
  terraceHalf: number
): DioramaSceneryHandle {
  const group = new THREE.Group();
  const moatWidth = 4.6;
  const moatOuter = outerStart + moatWidth;

  // Stone retaining curb hugging the outer edge of the quiet-zone terrace
  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#4a463f',
    roughness: 0.9,
    metalness: 0.04,
  });
  addSquareFrameRing(group, outerStart - 0.1, outerStart + 0.35, 0.34, -0.04, stoneMat);
  addSquareFrameRing(group, moatOuter, moatOuter + 0.55, 0.42, -0.06, stoneMat);

  // Dark slate basin floor beneath translucent jade water
  const basinMat = new THREE.MeshStandardMaterial({
    color: '#182b2a',
    roughness: 0.95,
    metalness: 0.02,
  });
  addSquareFrameRing(group, outerStart + 0.35, moatOuter, 0.14, -0.32, basinMat);

  // Translucent jade-slate water moat ring
  const waterMat = new THREE.MeshStandardMaterial({
    color: '#2f6b64',
    roughness: 0.15,
    metalness: 0.1,
    transparent: true,
    opacity: 0.82,
  });
  const waterMeshes = addSquareFrameRing(
    group,
    outerStart + 0.35,
    moatOuter,
    0.16,
    -0.14,
    waterMat
  );

  // Sculpted dark basalt rock islands at outer corners
  const basaltMat = new THREE.MeshStandardMaterial({
    color: '#2b2927',
    roughness: 0.88,
    metalness: 0.04,
    flatShading: true,
  });
  const mossMat = new THREE.MeshStandardMaterial({
    color: '#4d7c0f',
    roughness: 0.92,
    flatShading: true,
  });

  const cornerAnchor = outerStart + moatWidth * 0.52;
  const cornerSigns: [number, number][] = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];

  for (let i = 0; i < cornerSigns.length; i++) {
    const [sx, sz] = cornerSigns[i];
    const island = new THREE.Group();
    island.position.set(sx * cornerAnchor, -0.08, sz * cornerAnchor);

    const mainRock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 0), basaltMat);
    mainRock.scale.set(1.25, 0.58, 1.05);
    mainRock.rotation.y = i * 0.9;
    mainRock.castShadow = true;
    island.add(mainRock);

    const sideRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 0), basaltMat);
    sideRock.scale.set(1.1, 0.65, 0.95);
    sideRock.position.set(-sx * 0.95, -0.05, sz * 0.55);
    sideRock.castShadow = true;
    island.add(sideRock);

    const mossPad = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), mossMat);
    mossPad.scale.set(1.2, 0.35, 1.1);
    mossPad.position.set(sx * 0.25, 0.25, -sz * 0.2);
    island.add(mossPad);

    group.add(island);
  }

  // Miniature sakura cherry blossom trees along the outer border
  const trunkMat = new THREE.MeshStandardMaterial({
    color: '#3e2723',
    roughness: 0.9,
  });
  const blossomMatA = new THREE.MeshStandardMaterial({
    color: '#f9a8d4',
    roughness: 0.82,
    flatShading: true,
  });
  const blossomMatB = new THREE.MeshStandardMaterial({
    color: '#fbcfe8',
    roughness: 0.82,
    flatShading: true,
  });

  const treeAnchor = moatOuter + 0.28;
  const treePositions: [number, number, number][] = [
    [-treeAnchor, -treeAnchor * 0.52, 1.05],
    [treeAnchor, treeAnchor * 0.48, 0.95],
    [-treeAnchor * 0.45, treeAnchor, 1.0],
    [treeAnchor * 0.55, -treeAnchor, 1.1],
    [-treeAnchor, treeAnchor * 0.72, 0.85],
    [treeAnchor, -treeAnchor * 0.72, 0.9],
  ];

  for (let i = 0; i < treePositions.length; i++) {
    const [tx, tz, scale] = treePositions[i];
    const tree = new THREE.Group();
    tree.position.set(tx, 0.14, tz);
    tree.scale.setScalar(scale);

    const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.45, 0.32), trunkMat);
    trunk.position.y = 0.72;
    trunk.rotation.z = i % 2 === 0 ? 0.08 : -0.08;
    trunk.castShadow = true;
    tree.add(trunk);

    const branch = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.2, 0.2), trunkMat);
    branch.position.set(i % 2 === 0 ? 0.28 : -0.28, 1.15, 0);
    branch.rotation.z = i % 2 === 0 ? 0.35 : -0.35;
    tree.add(branch);

    const canopyOffsets: [number, number, number, number][] = [
      [0, 1.65, 0, 1.05],
      [0.52, 1.48, 0.22, 0.75],
      [-0.45, 1.55, -0.2, 0.72],
      [0.12, 1.95, -0.15, 0.68],
    ];
    canopyOffsets.forEach(([cx, cy, cz, r], idx) => {
      const puff = new THREE.Mesh(
        new THREE.DodecahedronGeometry(r, 0),
        idx % 2 === 0 ? blossomMatA : blossomMatB
      );
      puff.scale.set(1.15, 0.68, 1.1);
      puff.position.set(cx, cy, cz);
      puff.castShadow = true;
      tree.add(puff);
    });

    group.add(tree);
  }

  // 6 gently orbiting koi fish swimming around the moat
  const koiPalettes = [
    ['#f97316', '#f8fafc'],
    ['#f8fafc', '#ef4444'],
    ['#fbbf24', '#f59e0b'],
    ['#ea580c', '#f8fafc'],
    ['#f8fafc', '#fb923c'],
    ['#f59e0b', '#fef3c7'],
  ];

  const koiTrackHalf = outerStart + moatWidth * 0.5;
  const koiTrackInner = outerStart + moatWidth * 0.36;
  const koiFish: {
    mesh: THREE.Group;
    tail: THREE.Mesh;
    phase: number;
    speed: number;
    trackHalf: number;
  }[] = [];

  for (let i = 0; i < 6; i++) {
    const [primary, secondary] = koiPalettes[i % koiPalettes.length];
    const bodyMat = new THREE.MeshStandardMaterial({ color: primary, roughness: 0.45 });
    const finMat = new THREE.MeshStandardMaterial({ color: secondary, roughness: 0.5 });

    const koi = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.42, 4, 8), bodyMat);
    body.rotation.z = Math.PI * 0.5;
    koi.add(body);

    const spot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.2), finMat);
    spot.position.set(0.06, 0.04, 0);
    koi.add(spot);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 4), finMat);
    tail.rotation.z = -Math.PI * 0.5;
    tail.position.set(-0.36, 0, 0);
    koi.add(tail);

    const phase = i / 6;
    const trackHalf = i % 2 === 0 ? koiTrackHalf : koiTrackInner;
    const pt = sampleRoundedSquareLoop(phase, trackHalf, 1.8);
    koi.position.set(pt.x, -0.1, pt.z);
    koi.rotation.y = -pt.angle;
    group.add(koi);

    koiFish.push({
      mesh: koi,
      tail,
      phase,
      speed: 0.018 + (i % 3) * 0.004,
      trackHalf,
    });
  }

  // 40 sparse drifting sakura petals orbiting strictly outside radius outerStart + 1.0
  // (and outside the terrace corner radius so they never cross over the QR center!)
  const minPetalRadius = Math.max(
    outerStart + 1.0,
    Math.SQRT2 * terraceHalf + 0.65
  );
  const petalGeo = new THREE.PlaneGeometry(0.24, 0.15);
  const petalMat = new THREE.MeshStandardMaterial({
    color: '#fbcfe8',
    roughness: 0.65,
    side: THREE.DoubleSide,
  });

  const petals: {
    mesh: THREE.Mesh;
    angle: number;
    radius: number;
    speed: number;
    baseY: number;
    fallOffset: number;
    bobPhase: number;
  }[] = [];

  for (let i = 0; i < 40; i++) {
    const mesh = new THREE.Mesh(petalGeo, petalMat);
    const angle = (i / 40) * Math.PI * 2 + (i % 5) * 0.11;
    const radius = minPetalRadius + ((i * 7) % 10) * 0.34;
    const baseY = 1.6 + ((i * 13) % 7) * 0.48;
    mesh.position.set(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius);
    mesh.rotation.set(i * 0.4, i * 0.7, i * 0.3);
    group.add(mesh);

    petals.push({
      mesh,
      angle,
      radius,
      speed: 0.16 + (i % 4) * 0.035,
      baseY,
      fallOffset: (i * 0.37) % 2.4,
      bobPhase: i * 0.65,
    });
  }

  return {
    group,
    update: (elapsed: number, _delta: number, reduceMotion: boolean) => {
      if (reduceMotion) return;

      // Subtle water surface shimmer
      const shimmer = 0.8 + Math.sin(elapsed * 1.4) * 0.04;
      waterMat.opacity = shimmer;
      waterMeshes.forEach((m, idx) => {
        m.position.y = -0.14 + Math.sin(elapsed * 1.2 + idx * 0.7) * 0.015;
      });

      // Koi fish gliding smoothly around the moat
      for (let i = 0; i < koiFish.length; i++) {
        const k = koiFish[i];
        const t = k.phase + elapsed * k.speed;
        const pt = sampleRoundedSquareLoop(t, k.trackHalf, 1.8);
        k.mesh.position.set(
          pt.x,
          -0.09 + Math.sin(elapsed * 2.2 + i) * 0.02,
          pt.z
        );
        k.mesh.rotation.y = -pt.angle;
        k.tail.rotation.y = Math.sin(elapsed * 7.5 + i * 1.3) * 0.35;
      }

      // Drifting sakura petals strictly outside outerStart + 1.0
      for (const p of petals) {
        const a = p.angle + elapsed * p.speed;
        const radialSway = p.radius + Math.sin(elapsed * 0.9 + p.bobPhase) * 0.35;
        const fallCycle = ((elapsed * 0.42 + p.fallOffset) % 2.6);
        const y = p.baseY - fallCycle + 1.1;
        p.mesh.position.set(Math.cos(a) * radialSway, y, Math.sin(a) * radialSway);
        p.mesh.rotation.x = elapsed * 1.3 + p.bobPhase;
        p.mesh.rotation.z = elapsed * 0.9 + p.bobPhase;
      }
    },
    dispose: () => {
      disposeGroupContents(group);
    },
  };
}

function buildAegeanCliffsideScenery(
  outerStart: number
): DioramaSceneryHandle {
  const group = new THREE.Group();
  const seaWidth = 5.4;
  const seaOuter = outerStart + seaWidth;

  // Whitewashed & limestone coastal cliff frame along terrace perimeter
  const limestoneMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.88,
    metalness: 0.02,
    flatShading: true,
  });
  const whiteCliffMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.85,
    metalness: 0.02,
    flatShading: true,
  });
  const warmStoneMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.9,
    flatShading: true,
  });

  // Stepped white cliff ledge outside the quiet zone
  addSquareFrameRing(group, outerStart - 0.08, outerStart + 0.65, 0.38, -0.06, whiteCliffMat);
  addSquareFrameRing(group, outerStart + 0.55, outerStart + 1.15, 0.28, -0.18, limestoneMat);

  // Shimmering deep-blue Aegean sea ring
  const seaBedMat = new THREE.MeshStandardMaterial({
    color: '#082f49',
    roughness: 0.92,
  });
  addSquareFrameRing(group, outerStart + 0.95, seaOuter + 0.4, 0.14, -0.36, seaBedMat);

  const seaMat = new THREE.MeshStandardMaterial({
    color: '#0284c7',
    roughness: 0.14,
    metalness: 0.14,
    transparent: true,
    opacity: 0.88,
  });
  const seaMeshes = addSquareFrameRing(
    group,
    outerStart + 0.95,
    seaOuter + 0.4,
    0.18,
    -0.2,
    seaMat
  );

  // Sculpted terraced white coastal cliff blocks around the perimeter & corners
  const cliffCoords: [number, number, number, number, number][] = [
    [-outerStart - 0.55, -outerStart - 0.55, 1.9, 0.95, 1.9],
    [outerStart + 0.55, -outerStart - 0.55, 2.0, 0.85, 1.7],
    [-outerStart - 0.55, outerStart + 0.55, 1.8, 0.9, 2.1],
    [outerStart + 0.55, outerStart + 0.55, 2.1, 1.0, 1.8],
    [-outerStart - 0.5, 0, 1.2, 0.72, 2.4],
    [outerStart + 0.5, 0.8, 1.2, 0.68, 2.2],
    [0.5, -outerStart - 0.5, 2.4, 0.7, 1.2],
    [-0.6, outerStart + 0.5, 2.3, 0.75, 1.2],
  ];

  const cypressTrunkMat = new THREE.MeshStandardMaterial({
    color: '#5c4033',
    roughness: 0.9,
  });
  const cypressLeafMat = new THREE.MeshStandardMaterial({
    color: '#14532d',
    roughness: 0.85,
    flatShading: true,
  });
  const cypressHighlightMat = new THREE.MeshStandardMaterial({
    color: '#166534',
    roughness: 0.85,
    flatShading: true,
  });

  cliffCoords.forEach(([cx, cz, w, h, d], idx) => {
    const upper = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      idx % 2 === 0 ? whiteCliffMat : limestoneMat
    );
    upper.position.set(cx, h * 0.5 - 0.22, cz);
    upper.castShadow = true;
    upper.receiveShadow = true;
    group.add(upper);

    const lower = new THREE.Mesh(
      new THREE.BoxGeometry(w * 1.22, h * 0.52, d * 1.22),
      warmStoneMat
    );
    lower.position.set(cx, -0.26, cz);
    group.add(lower);

    // Slender Mediterranean cypress trees perched on the outer cliffs
    const treeCount = idx < 4 ? 2 : 1;
    for (let t = 0; t < treeCount; t++) {
      const cypress = new THREE.Group();
      const offsetX = t === 0 ? 0 : w * 0.25 * (idx % 2 === 0 ? 1 : -1);
      const offsetZ = t === 0 ? 0 : -d * 0.22;
      cypress.position.set(cx + offsetX, h - 0.22, cz + offsetZ);

      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.1, 0.35, 6),
        cypressTrunkMat
      );
      trunk.position.y = 0.17;
      cypress.add(trunk);

      const foliage = new THREE.Mesh(
        new THREE.ConeGeometry(0.28, 1.35 + (t % 2) * 0.25, 7),
        (idx + t) % 2 === 0 ? cypressLeafMat : cypressHighlightMat
      );
      foliage.position.y = 0.95;
      foliage.castShadow = true;
      cypress.add(foliage);

      group.add(cypress);
    }
  });

  // 4 miniature white-sailed sailboats smoothly gliding around the sea ring
  const boatHullMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 });
  const hullTrimMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.6 });
  const sailMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.6,
    side: THREE.DoubleSide,
  });
  const mastMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.8 });

  const boatTrackHalf = outerStart + 1.15 + (seaOuter - (outerStart + 1.15)) * 0.55;
  const sailboats: { mesh: THREE.Group; phase: number; speed: number }[] = [];

  for (let i = 0; i < 4; i++) {
    const boat = new THREE.Group();

    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.42), boatHullMat);
    hull.position.y = 0.08;
    hull.castShadow = true;
    boat.add(hull);

    const bow = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.4, 4), hullTrimMat);
    bow.rotation.z = -Math.PI * 0.5;
    bow.rotation.x = Math.PI * 0.25;
    bow.position.set(0.62, 0.1, 0);
    boat.add(bow);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.15, 6), mastMat);
    mast.position.set(0.02, 0.72, 0);
    boat.add(mast);

    // Triangular main sail
    const sailShape = new THREE.Shape();
    sailShape.moveTo(0, 0);
    sailShape.lineTo(-0.55, 0.06);
    sailShape.lineTo(0.02, 0.98);
    sailShape.closePath();
    const sailGeo = new THREE.ShapeGeometry(sailShape);
    const sail = new THREE.Mesh(sailGeo, sailMat);
    sail.position.set(0.02, 0.26, 0);
    sail.castShadow = true;
    boat.add(sail);

    const phase = i / 4;
    const pt = sampleRoundedSquareLoop(phase, boatTrackHalf, 2.2);
    boat.position.set(pt.x, -0.09, pt.z);
    boat.rotation.y = -pt.angle;
    group.add(boat);

    sailboats.push({
      mesh: boat,
      phase,
      speed: 0.016,
    });
  }

  return {
    group,
    update: (elapsed: number, _delta: number, reduceMotion: boolean) => {
      if (reduceMotion) return;

      seaMeshes.forEach((m, idx) => {
        m.position.y = -0.2 + Math.sin(elapsed * 1.5 + idx * 0.8) * 0.02;
      });

      for (let i = 0; i < sailboats.length; i++) {
        const b = sailboats[i];
        const pt = sampleRoundedSquareLoop(
          b.phase + elapsed * b.speed,
          boatTrackHalf,
          2.2
        );
        b.mesh.position.set(
          pt.x,
          -0.09 + Math.sin(elapsed * 2.1 + i * 1.4) * 0.03,
          pt.z
        );
        b.mesh.rotation.y = -pt.angle;
        b.mesh.rotation.x = Math.sin(elapsed * 2.4 + i) * 0.05;
        b.mesh.rotation.z = Math.cos(elapsed * 1.9 + i) * 0.04;
      }
    },
    dispose: () => {
      disposeGroupContents(group);
    },
  };
}

function buildSolarpunkCitadelScenery(
  outerStart: number,
  terraceHalf: number
): DioramaSceneryHandle {
  const group = new THREE.Group();

  // Strictly outside outerStart + 1.5 AND clear of the square terrace diagonal corners
  const baseOrbitRadius = Math.max(
    outerStart + 1.8,
    Math.SQRT2 * terraceHalf + 1.35
  );

  const titaniumMat = new THREE.MeshStandardMaterial({
    color: '#64748b',
    metalness: 0.72,
    roughness: 0.28,
  });
  const darkAlloyMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    metalness: 0.55,
    roughness: 0.35,
  });
  const cyanGlowMat = new THREE.MeshStandardMaterial({
    color: '#22d3ee',
    emissive: '#22d3ee',
    emissiveIntensity: 0.95,
    roughness: 0.2,
  });
  const amberGlowMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    emissive: '#f59e0b',
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });

  // Botanical planter pods along the outer plaza rim (just outside outerStart)
  const planterMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    roughness: 0.6,
    metalness: 0.3,
  });
  const foliageMatA = new THREE.MeshStandardMaterial({
    color: '#10b981',
    roughness: 0.85,
    flatShading: true,
  });
  const foliageMatB = new THREE.MeshStandardMaterial({
    color: '#059669',
    roughness: 0.85,
    flatShading: true,
  });

  const podRing = outerStart + 0.55;
  const podCoords: [number, number][] = [
    [-podRing, -podRing * 0.55],
    [-podRing, podRing * 0.55],
    [podRing, -podRing * 0.55],
    [podRing, podRing * 0.55],
    [-podRing * 0.55, -podRing],
    [podRing * 0.55, -podRing],
    [-podRing * 0.55, podRing],
    [podRing * 0.55, podRing],
  ];

  podCoords.forEach(([px, pz], idx) => {
    const pod = new THREE.Group();
    pod.position.set(px, 0.02, pz);

    const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.32, 1.1), planterMat);
    box.position.y = 0.08;
    box.castShadow = true;
    pod.add(box);

    const shrub1 = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.36, 0),
      idx % 2 === 0 ? foliageMatA : foliageMatB
    );
    shrub1.position.set(0, 0.38, 0);
    shrub1.castShadow = true;
    pod.add(shrub1);

    const shrub2 = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.24, 0),
      idx % 2 === 0 ? foliageMatB : foliageMatA
    );
    shrub2.position.set(0.24, 0.32, -0.18);
    pod.add(shrub2);

    group.add(pod);
  });

  // Dual inclined floating brushed-titanium & glowing cyan orbital transit rings
  const trackConfigs = [
    { radius: baseOrbitRadius, tiltX: 0.075, tiltZ: 0.045, y: 0.55, dir: 1 },
    {
      radius: baseOrbitRadius + 1.35,
      tiltX: -0.08,
      tiltZ: 0.05,
      y: 0.85,
      dir: -1,
    },
  ];

  const trackGroups: THREE.Group[] = [];
  const shuttles: {
    mesh: THREE.Group;
    radius: number;
    phase: number;
    speed: number;
    dir: number;
  }[] = [];

  trackConfigs.forEach((cfg, tIdx) => {
    const trackGroup = new THREE.Group();
    trackGroup.position.y = cfg.y;
    trackGroup.rotation.set(cfg.tiltX, 0, cfg.tiltZ);

    const mainRail = new THREE.Mesh(
      new THREE.TorusGeometry(cfg.radius, 0.11, 10, 88),
      titaniumMat
    );
    mainRail.rotation.x = Math.PI * 0.5;
    trackGroup.add(mainRail);

    const glowRail = new THREE.Mesh(
      new THREE.TorusGeometry(cfg.radius - 0.14, 0.045, 8, 88),
      cyanGlowMat
    );
    glowRail.rotation.x = Math.PI * 0.5;
    trackGroup.add(glowRail);

    // 3 illuminated miniature transit shuttles per track (6 total)
    for (let s = 0; s < 3; s++) {
      const shuttle = new THREE.Group();

      const chassis = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.32, 1.35),
        darkAlloyMat
      );
      chassis.castShadow = true;
      shuttle.add(chassis);

      const canopy = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.16, 0.92),
        s % 2 === 0 ? cyanGlowMat : amberGlowMat
      );
      canopy.position.y = 0.14;
      shuttle.add(canopy);

      const nose = new THREE.Mesh(
        new THREE.ConeGeometry(0.22, 0.35, 6),
        titaniumMat
      );
      nose.rotation.x = Math.PI * 0.5;
      nose.position.z = 0.82;
      shuttle.add(nose);

      const phase = (s / 3) * Math.PI * 2 + tIdx * 0.55;
      shuttle.position.set(
        Math.cos(phase) * cfg.radius,
        0,
        Math.sin(phase) * cfg.radius
      );
      shuttle.rotation.y = -phase + (cfg.dir > 0 ? 0 : Math.PI);
      trackGroup.add(shuttle);

      shuttles.push({
        mesh: shuttle,
        radius: cfg.radius,
        phase,
        speed: 0.24 + tIdx * 0.06,
        dir: cfg.dir,
      });
    }

    group.add(trackGroup);
    trackGroups.push(trackGroup);
  });

  return {
    group,
    update: (elapsed: number, _delta: number, reduceMotion: boolean) => {
      if (reduceMotion) return;

      trackGroups.forEach((tg, idx) => {
        tg.position.y =
          trackConfigs[idx].y + Math.sin(elapsed * 1.1 + idx * 1.6) * 0.1;
      });

      for (const sh of shuttles) {
        const angle = sh.phase + elapsed * sh.speed * sh.dir;
        sh.mesh.position.set(
          Math.cos(angle) * sh.radius,
          0,
          Math.sin(angle) * sh.radius
        );
        sh.mesh.rotation.y = -angle + (sh.dir > 0 ? 0 : Math.PI);
      }
    },
    dispose: () => {
      disposeGroupContents(group);
    },
  };
}

export function buildDioramaScenery(
  theme: VoxelTheme,
  qrSize: number,
  quietZoneModules: number
): DioramaSceneryHandle | null {
  const safeQuiet = Math.max(4.4, quietZoneModules);
  const terraceHalf = qrSize / 2 + safeQuiet;
  const outerStart = terraceHalf + 0.4;

  switch (theme.specialMode) {
    case 'kyoto-zen':
      return buildKyotoZenScenery(outerStart, terraceHalf);
    case 'aegean-cliffside':
      return buildAegeanCliffsideScenery(outerStart);
    case 'solarpunk-citadel':
      return buildSolarpunkCitadelScenery(outerStart, terraceHalf);
    default:
      return null;
  }
}
