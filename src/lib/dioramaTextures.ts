import * as THREE from 'three';
import { VoxelTheme } from '@/lib/voxelQrGenerator';

export interface DioramaMaterialSet {
  groundMaterial: THREE.MeshStandardMaterial;
  darkTopMaterial: THREE.MeshStandardMaterial;
  darkSideMaterial: THREE.MeshStandardMaterial;
  darkBottomMaterial: THREE.MeshStandardMaterial;
  crownMaterial: THREE.MeshStandardMaterial;
  textures: THREE.CanvasTexture[];
  dispose: () => void;
}

const TEX_SIZE = 512;

function createCanvasTexture(
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = TEX_SIZE;
  canvas.height = TEX_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  draw(ctx, TEX_SIZE);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = Math.max(1, Math.min(maxAnisotropy, 8));
  texture.needsUpdate = true;
  return texture;
}

function mixHex(hexA: string, hexB: string, t: number): string {
  const c1 = new THREE.Color(hexA);
  const c2 = new THREE.Color(hexB);
  c1.lerp(c2, t);
  return `#${c1.getHexString()}`;
}

function drawKyotoGround(ctx: CanvasRenderingContext2D, size: number) {
  ctx.fillStyle = '#f7f6f2';
  ctx.fillRect(0, 0, size, size);

  // Fine mineral gravel speckles
  for (let i = 0; i < 2400; i++) {
    const x = ((i * 73) % size);
    const y = ((i * 197 + (i % 13) * 19) % size);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(220, 217, 208, 0.45)' : 'rgba(255, 255, 255, 0.5)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Gentle raked Zen sand wave grooves
  ctx.strokeStyle = '#e8e6df';
  ctx.lineWidth = 3;
  const step = 24;
  for (let y = step / 2; y < size; y += step) {
    ctx.beginPath();
    for (let x = 0; x <= size; x += 16) {
      const waveY = y + Math.sin((x / size) * Math.PI * 4) * 3.5;
      if (x === 0) ctx.moveTo(x, waveY);
      else ctx.lineTo(x, waveY);
    }
    ctx.stroke();
  }
}

function drawKyotoRoofTop(ctx: CanvasRenderingContext2D, size: number) {
  ctx.fillStyle = '#101216';
  ctx.fillRect(0, 0, size, size);

  // Subtle charred kawara slate tile seams
  const cols = 8;
  const rows = 8;
  const cw = size / cols;
  const rh = size / rows;

  ctx.strokeStyle = '#1a1d23';
  ctx.lineWidth = 3;

  for (let r = 0; r < rows; r++) {
    const y = r * rh;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();

    for (let c = 0; c < cols; c++) {
      const x = c * cw + (r % 2 === 0 ? 0 : cw * 0.5);
      ctx.beginPath();
      ctx.arc(x % size, y + rh * 0.55, cw * 0.42, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
  }
}

function drawKyotoShojiSide(ctx: CanvasRenderingContext2D, size: number) {
  // Warm cedar timber base
  ctx.fillStyle = '#5a3b26';
  ctx.fillRect(0, 0, size, size);

  // Subtle cedar wood grain
  ctx.fillStyle = 'rgba(36, 22, 13, 0.25)';
  for (let x = 0; x < size; x += 18) {
    ctx.fillRect(x, 0, 3, size);
  }

  // Shoji screen panel bay
  const padX = 54;
  const padTop = 76;
  const padBottom = 64;
  const panelW = size - padX * 2;
  const panelH = size - padTop - padBottom;

  // Gentle interior lantern glow gradient behind paper screen
  const glow = ctx.createRadialGradient(
    size * 0.5,
    size * 0.52,
    20,
    size * 0.5,
    size * 0.52,
    panelW * 0.65
  );
  glow.addColorStop(0, '#fff5d6');
  glow.addColorStop(0.55, '#f3e3c3');
  glow.addColorStop(1, '#dfc89f');
  ctx.fillStyle = glow;
  ctx.fillRect(padX, padTop, panelW, panelH);

  // Kumiko wooden lattice grid
  ctx.strokeStyle = '#4a2f1d';
  ctx.lineWidth = 8;
  ctx.strokeRect(padX, padTop, panelW, panelH);

  ctx.lineWidth = 4;
  const cols = 4;
  const rows = 4;
  for (let c = 1; c < cols; c++) {
    const x = padX + (panelW * c) / cols;
    ctx.beginPath();
    ctx.moveTo(x, padTop);
    ctx.lineTo(x, padTop + panelH);
    ctx.stroke();
  }
  for (let r = 1; r < rows; r++) {
    const y = padTop + (panelH * r) / rows;
    ctx.beginPath();
    ctx.moveTo(padX, y);
    ctx.lineTo(padX + panelW, y);
    ctx.stroke();
  }

  // Dark eaves trim along top edge
  ctx.fillStyle = '#241811';
  ctx.fillRect(0, 0, size, 32);
  // Stone plinth along bottom edge
  ctx.fillStyle = '#4a463f';
  ctx.fillRect(0, size - 28, size, 28);
}

function drawAegeanGround(ctx: CanvasRenderingContext2D, size: number) {
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, size, size);

  // Subtle Mediterranean limestone flagstone joints
  ctx.strokeStyle = '#e6ebf2';
  ctx.lineWidth = 3;
  const rows = 4;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();

    const offset = r % 2 === 0 ? 0 : size * 0.25;
    for (let c = 0; c < 3; c++) {
      const x = (c * (size / 2) + offset) % size;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + rowH);
      ctx.stroke();
    }
  }
}

function drawAegeanRoofTop(ctx: CanvasRenderingContext2D, size: number) {
  ctx.fillStyle = '#0c1220';
  ctx.fillRect(0, 0, size, size);

  // Faint circular dome/parapet tile rings
  ctx.strokeStyle = '#141e33';
  ctx.lineWidth = 3;
  const center = size / 2;
  for (let r = 42; r <= size * 0.48; r += 42) {
    ctx.beginPath();
    ctx.arc(center, center, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeRect(10, 10, size - 20, size - 20);
}

function drawAegeanStuccoSide(ctx: CanvasRenderingContext2D, size: number) {
  // Shaded coastal limestone/cobalt stucco tuned below jsQR's threshold against #f8fafc ground
  ctx.fillStyle = '#586d85';
  ctx.fillRect(0, 0, size, size);

  // Subtle warm limestone mortar & shaded plaster variation
  for (let i = 0; i < 1600; i++) {
    const x = (i * 97) % size;
    const y = (i * 151) % size;
    ctx.fillStyle =
      i % 3 === 0 ? 'rgba(103, 124, 148, 0.55)' : 'rgba(60, 78, 100, 0.35)';
    ctx.fillRect(x, y, 4, 3);
  }

  // Subtle horizontal limestone mortar joints in the stucco zone
  const parapetH = Math.round(size * 0.3);
  const plinthH = 34;
  ctx.strokeStyle = 'rgba(103, 124, 148, 0.45)';
  ctx.lineWidth = 2;
  for (let y = parapetH + 44; y < size - plinthH; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  // Upper deep Aegean cobalt cornice/parapet band along top 30% for seamless roof-to-wall contrast
  ctx.fillStyle = '#162d50';
  ctx.fillRect(0, 0, size, parapetH);
  ctx.fillStyle = '#23477c';
  ctx.fillRect(0, 24, size, 10);
  ctx.fillRect(0, parapetH - 18, size, 18);

  // Aegean blue arched doorway in center
  const archW = 148;
  const archX = (size - archW) / 2;
  const archTop = 212;
  const archBottom = size - plinthH;

  ctx.fillStyle = '#2563eb';
  ctx.beginPath();
  ctx.arc(size / 2, archTop + archW / 2, archW / 2, Math.PI, 0);
  ctx.lineTo(archX + archW, archBottom);
  ctx.lineTo(archX, archBottom);
  ctx.closePath();
  ctx.fill();

  // Inner deep recessed doorway panel
  ctx.fillStyle = '#102347';
  ctx.beginPath();
  ctx.arc(size / 2, archTop + archW / 2, archW / 2 - 12, Math.PI, 0);
  ctx.lineTo(archX + archW - 12, archBottom);
  ctx.lineTo(archX + 12, archBottom);
  ctx.closePath();
  ctx.fill();

  // Two flanking recessed Aegean blue windows with warm terracotta sills
  const winW = 88;
  const winH = 96;
  const winY = parapetH + 40;
  const winPositions = [52, size - 52 - winW];
  for (const wx of winPositions) {
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(wx, winY, winW, winH);
    ctx.fillStyle = '#102347';
    ctx.fillRect(wx + 10, winY + 10, winW - 20, winH - 20);
    // Subtle Aegean frame mullions
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(wx + winW / 2 - 2, winY + 10, 4, winH - 20);
    ctx.fillRect(wx + 10, winY + winH / 2 - 2, winW - 20, 4);
    // Warm terracotta sill
    ctx.fillStyle = '#a34227';
    ctx.fillRect(wx - 8, winY + winH, winW + 16, 16);
  }

  // Lower stone plinth
  ctx.fillStyle = '#3c4e64';
  ctx.fillRect(0, size - plinthH, size, plinthH);
  ctx.fillStyle = '#677c94';
  ctx.fillRect(0, size - plinthH, size, 3);
}

function drawSolarpunkGround(ctx: CanvasRenderingContext2D, size: number) {
  ctx.fillStyle = '#f6f8fa';
  ctx.fillRect(0, 0, size, size);

  // Fine architectural alabaster plaza expansion seams
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 3;
  const step = size / 4;
  for (let i = 0; i <= 4; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }
}

function drawSolarpunkSolarTop(ctx: CanvasRenderingContext2D, size: number) {
  ctx.fillStyle = '#0a0f14';
  ctx.fillRect(0, 0, size, size);

  // Fine photovoltaic solar cell grid
  ctx.strokeStyle = '#151e27';
  ctx.lineWidth = 2.5;
  const grid = 6;
  const cell = size / grid;
  for (let i = 0; i <= grid; i++) {
    const p = i * cell;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Subtle inner solar cell busbar lines
  ctx.strokeStyle = '#101820';
  ctx.lineWidth = 1;
  for (let i = 0; i < grid; i++) {
    const mid = i * cell + cell * 0.5;
    ctx.beginPath();
    ctx.moveTo(mid, 0);
    ctx.lineTo(mid, size);
    ctx.stroke();
  }
}

function drawSolarpunkTowerSide(ctx: CanvasRenderingContext2D, size: number) {
  // Brushed dark metallic tower facade
  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0, '#1e2634');
  grad.addColorStop(0.5, '#273142');
  grad.addColorStop(1, '#1e2634');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle vertical structural ribs
  ctx.fillStyle = '#161c27';
  for (let x = 24; x < size; x += 64) {
    ctx.fillRect(x, 0, 8, size);
  }

  // Horizontal luminous cyan & amber skybridge bands
  const bands = [
    { y: 88, h: 28, color: '#22d3ee', glow: 'rgba(34, 211, 238, 0.3)' },
    { y: 206, h: 24, color: '#f59e0b', glow: 'rgba(245, 158, 11, 0.28)' },
    { y: 328, h: 28, color: '#22d3ee', glow: 'rgba(34, 211, 238, 0.3)' },
  ];

  for (const band of bands) {
    ctx.fillStyle = band.glow;
    ctx.fillRect(0, band.y - 8, size, band.h + 16);
    ctx.fillStyle = band.color;
    ctx.fillRect(28, band.y, size - 56, band.h);
    // Mullion dividers across luminous band
    ctx.fillStyle = '#1b2330';
    for (let x = 84; x < size - 40; x += 64) {
      ctx.fillRect(x, band.y, 10, band.h);
    }
  }

  // Botanical terrace trim near base
  ctx.fillStyle = '#0f766e';
  ctx.fillRect(0, size - 36, size, 12);
  ctx.fillStyle = '#0e1318';
  ctx.fillRect(0, size - 24, size, 24);
}

function drawFallbackGround(
  ctx: CanvasRenderingContext2D,
  size: number,
  lightHex: string
) {
  ctx.fillStyle = lightHex;
  ctx.fillRect(0, 0, size, size);

  const seamColor = mixHex(lightHex, '#64748b', 0.14);
  ctx.strokeStyle = seamColor;
  ctx.lineWidth = 2;
  const step = size / 4;
  for (let i = 1; i < 4; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }
}

function drawFallbackDarkTop(
  ctx: CanvasRenderingContext2D,
  size: number,
  darkHex: string
) {
  ctx.fillStyle = darkHex;
  ctx.fillRect(0, 0, size, size);

  const seamColor = mixHex(darkHex, '#ffffff', 0.07);
  ctx.strokeStyle = seamColor;
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 8, size - 16, size - 16);
}

function drawFallbackDarkSide(
  ctx: CanvasRenderingContext2D,
  size: number,
  darkHex: string,
  accentHex: string
) {
  const wallBase = mixHex(darkHex, '#ffffff', 0.12);
  const trim = mixHex(darkHex, '#000000', 0.25);
  const band = mixHex(darkHex, accentHex, 0.28);

  ctx.fillStyle = wallBase;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = trim;
  ctx.fillRect(0, 0, size, 24);
  ctx.fillRect(0, size - 24, size, 24);

  ctx.fillStyle = band;
  ctx.fillRect(40, size * 0.34, size - 80, 22);
  ctx.fillRect(40, size * 0.62, size - 80, 22);
}

export function createDioramaMaterials(
  theme: VoxelTheme,
  maxAnisotropy: number
): DioramaMaterialSet {
  const textures: THREE.CanvasTexture[] = [];

  const registerTex = (
    draw: (ctx: CanvasRenderingContext2D, size: number) => void,
    rx = 1,
    ry = 1
  ): THREE.CanvasTexture | null => {
    const tex = createCanvasTexture(draw, maxAnisotropy, rx, ry);
    if (tex) textures.push(tex);
    return tex;
  };

  let groundMaterial: THREE.MeshStandardMaterial;
  let darkTopMaterial: THREE.MeshStandardMaterial;
  let darkSideMaterial: THREE.MeshStandardMaterial;
  let darkBottomMaterial: THREE.MeshStandardMaterial;
  let crownMaterial: THREE.MeshStandardMaterial;

  if (theme.specialMode === 'kyoto-zen') {
    const groundTex = registerTex(drawKyotoGround, 4, 4);
    const topTex = registerTex(drawKyotoRoofTop, 1, 1);
    const sideTex = registerTex(drawKyotoShojiSide, 1, 1);

    groundMaterial = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: groundTex ?? undefined,
      roughness: 0.98,
      metalness: 0.0,
    });
    darkTopMaterial = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: topTex ?? undefined,
      roughness: 0.98,
      metalness: 0.01,
    });
    darkSideMaterial = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: sideTex ?? undefined,
      roughness: 0.72,
      metalness: 0.04,
      emissive: new THREE.Color('#3b2310'),
      emissiveIntensity: 0.14,
    });
    darkBottomMaterial = new THREE.MeshStandardMaterial({
      color: '#111215',
      roughness: 0.96,
      metalness: 0.01,
    });
    crownMaterial = new THREE.MeshStandardMaterial({
      color: '#101216',
      roughness: 0.98,
      metalness: 0.01,
    });
  } else if (theme.specialMode === 'aegean-cliffside') {
    const groundTex = registerTex(drawAegeanGround, 4, 4);
    const topTex = registerTex(drawAegeanRoofTop, 1, 1);
    const sideTex = registerTex(drawAegeanStuccoSide, 1, 1);

    groundMaterial = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: groundTex ?? undefined,
      roughness: 0.98,
      metalness: 0.0,
    });
    darkTopMaterial = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: topTex ?? undefined,
      roughness: 0.98,
      metalness: 0.01,
    });
    darkSideMaterial = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: sideTex ?? undefined,
      roughness: 0.78,
      metalness: 0.02,
    });
    darkBottomMaterial = new THREE.MeshStandardMaterial({
      color: '#091429',
      roughness: 0.96,
      metalness: 0.01,
    });
    crownMaterial = new THREE.MeshStandardMaterial({
      color: '#0c1220',
      roughness: 0.98,
      metalness: 0.01,
    });
  } else if (theme.specialMode === 'solarpunk-citadel') {
    const groundTex = registerTex(drawSolarpunkGround, 4, 4);
    const topTex = registerTex(drawSolarpunkSolarTop, 1, 1);
    const sideTex = registerTex(drawSolarpunkTowerSide, 1, 1);

    groundMaterial = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: groundTex ?? undefined,
      roughness: 0.98,
      metalness: 0.0,
    });
    darkTopMaterial = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: topTex ?? undefined,
      roughness: 0.98,
      metalness: 0.01,
    });
    darkSideMaterial = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: sideTex ?? undefined,
      roughness: 0.45,
      metalness: 0.35,
      emissive: new THREE.Color('#0c2a38'),
      emissiveIntensity: 0.18,
    });
    darkBottomMaterial = new THREE.MeshStandardMaterial({
      color: '#0b0f14',
      roughness: 0.94,
      metalness: 0.05,
    });
    crownMaterial = new THREE.MeshStandardMaterial({
      color: '#0a0f14',
      roughness: 0.98,
      metalness: 0.01,
    });
  } else {
    const groundTex = registerTex(
      (ctx, size) => drawFallbackGround(ctx, size, theme.lightVoxelColor),
      4,
      4
    );
    const topTex = registerTex(
      (ctx, size) => drawFallbackDarkTop(ctx, size, theme.darkVoxelColor),
      1,
      1
    );
    const sideTex = registerTex(
      (ctx, size) =>
        drawFallbackDarkSide(
          ctx,
          size,
          theme.darkVoxelColor,
          theme.accentGlowColor
        ),
      1,
      1
    );

    groundMaterial = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: groundTex ?? undefined,
      roughness: 0.98,
      metalness: 0.0,
    });
    darkTopMaterial = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: topTex ?? undefined,
      roughness: 0.97,
      metalness: 0.02,
    });
    darkSideMaterial = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: sideTex ?? undefined,
      roughness: 0.65,
      metalness: 0.12,
    });
    darkBottomMaterial = new THREE.MeshStandardMaterial({
      color: theme.darkVoxelColor,
      roughness: 0.95,
      metalness: 0.02,
    });
    crownMaterial = new THREE.MeshStandardMaterial({
      color: theme.finderCenterColor,
      roughness: 0.92,
      metalness: 0.04,
    });
  }

  return {
    groundMaterial,
    darkTopMaterial,
    darkSideMaterial,
    darkBottomMaterial,
    crownMaterial,
    textures,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      groundMaterial.dispose();
      darkTopMaterial.dispose();
      darkSideMaterial.dispose();
      darkBottomMaterial.dispose();
      crownMaterial.dispose();
    },
  };
}
