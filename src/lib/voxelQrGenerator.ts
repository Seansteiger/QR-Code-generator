import QRCode from 'qrcode';

export type ThemeCategory =
  | 'diorama'
  | 'scifi'
  | 'nature'
  | 'lifestyle'
  | 'retro'
  | 'classic';

export type SpecialMode =
  | 'none'
  | 'kyoto-zen'
  | 'aegean-cliffside'
  | 'solarpunk-citadel'
  | 'metropolis'
  | 'sky-island'
  | 'dungeon'
  | 'zen'
  | 'cafe'
  | 'terrarium'
  | 'vinyl'
  | 'equalizer'
  | 'lunar'
  | 'origami';

export type ParticleType =
  | 'none'
  | 'traffic'
  | 'steam'
  | 'sakura'
  | 'snow'
  | 'stars'
  | 'embers';

export interface VoxelTheme {
  id: string;
  name: string;
  description: string;
  category: ThemeCategory;
  specialMode: SpecialMode;
  particleType: ParticleType;
  defaultCenterpiece: string;
  backgroundColor: string;
  darkVoxelColor: string;
  lightVoxelColor: string;
  finderFrameColor: string;
  finderCenterColor: string;
  pedestalColor: string;
  pedestalEdgeColor: string;
  accentGlowColor: string;
}

export interface ModuleNeighbors {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
}

export interface VoxelModule {
  row: number;
  col: number;
  worldX: number;
  worldZ: number;
  isDark: boolean;
  isFinder: boolean;
  isFinderCenter: boolean;
  isFinderRing: boolean;
  neighbors: ModuleNeighbors;
  neighborCount: number;
  height: number;
  color: string;
}

export interface VoxelQrMatrixData {
  size: number;
  modules: VoxelModule[];
}

export interface GenerateVoxelQrOptions {
  clearCenterForModel?: boolean;
  moduleHeight?: number;
  baseTileHeight?: number;
  finderHeight?: number;
}

export const VOXEL_THEMES: Record<string, VoxelTheme> = {
  'kyoto-zen': {
    id: 'kyoto-zen',
    name: 'Kyoto Zen Garden',
    description:
      'Charred kawara timber pavilions on raked mineral gravel beside a tranquil koi moat.',
    category: 'diorama',
    specialMode: 'kyoto-zen',
    particleType: 'sakura',
    defaultCenterpiece: 'none',
    backgroundColor: '#e8e5de',
    darkVoxelColor: '#141518',
    lightVoxelColor: '#f7f6f2',
    finderFrameColor: '#111215',
    finderCenterColor: '#16171b',
    pedestalColor: '#4a463f',
    pedestalEdgeColor: '#2d2a26',
    accentGlowColor: '#fbbf24',
  },
  'aegean-cliffside': {
    id: 'aegean-cliffside',
    name: 'Aegean Cliffside',
    description:
      'Whitewashed Cycladic terraces and deep cobalt roofs overlooking sunlit coastal waters.',
    category: 'diorama',
    specialMode: 'aegean-cliffside',
    particleType: 'none',
    defaultCenterpiece: 'none',
    backgroundColor: '#dbeafe',
    darkVoxelColor: '#0c1933',
    lightVoxelColor: '#f8fafc',
    finderFrameColor: '#091429',
    finderCenterColor: '#0e1d3b',
    pedestalColor: '#e2e8f0',
    pedestalEdgeColor: '#94a3b8',
    accentGlowColor: '#38bdf8',
  },
  'solarpunk-citadel': {
    id: 'solarpunk-citadel',
    name: 'Solarpunk Citadel',
    description:
      'Obsidian solar-tiled arcology blocks ringed by orbital sky-transit tracks on alabaster.',
    category: 'diorama',
    specialMode: 'solarpunk-citadel',
    particleType: 'none',
    defaultCenterpiece: 'none',
    backgroundColor: '#0f172a',
    darkVoxelColor: '#0e1318',
    lightVoxelColor: '#f6f8fa',
    finderFrameColor: '#0b0f14',
    finderCenterColor: '#111820',
    pedestalColor: '#1e293b',
    pedestalEdgeColor: '#38bdf8',
    accentGlowColor: '#22d3ee',
  },
  metropolis: {
    id: 'metropolis',
    name: 'Cyber Metropolis',
    description: 'Neon-lit midnight skyscrapers rising from a gridded city block.',
    category: 'scifi',
    specialMode: 'metropolis',
    particleType: 'traffic',
    defaultCenterpiece: 'metropolis-tower',
    backgroundColor: '#070b14',
    darkVoxelColor: '#111a2e',
    lightVoxelColor: '#dbeafe',
    finderFrameColor: '#0f172a',
    finderCenterColor: '#06b6d4',
    pedestalColor: '#0a0f1c',
    pedestalEdgeColor: '#1e293b',
    accentGlowColor: '#22d3ee',
  },
  'sky-island': {
    id: 'sky-island',
    name: 'Floating Sky Island',
    description: 'Sunlit meadow terraces suspended over drifting cloud strata.',
    category: 'nature',
    specialMode: 'sky-island',
    particleType: 'none',
    defaultCenterpiece: 'sky-windmill',
    backgroundColor: '#0c1f33',
    darkVoxelColor: '#166534',
    lightVoxelColor: '#ecfdf5',
    finderFrameColor: '#14532d',
    finderCenterColor: '#0284c7',
    pedestalColor: '#78350f',
    pedestalEdgeColor: '#451a03',
    accentGlowColor: '#38bdf8',
  },
  dungeon: {
    id: 'dungeon',
    name: 'Retro Arcade Dungeon',
    description: 'Carved obsidian fortress walls illuminated by torchlit embers.',
    category: 'retro',
    specialMode: 'dungeon',
    particleType: 'embers',
    defaultCenterpiece: 'dungeon-knight',
    backgroundColor: '#120a10',
    darkVoxelColor: '#272030',
    lightVoxelColor: '#f5ebe0',
    finderFrameColor: '#1c1624',
    finderCenterColor: '#ea580c',
    pedestalColor: '#1f1826',
    pedestalEdgeColor: '#3f2e4d',
    accentGlowColor: '#f97316',
  },
  zen: {
    id: 'zen',
    name: 'Zen Rock Garden',
    description: 'Raked mineral sand and basalt stones beneath falling cherry petals.',
    category: 'nature',
    specialMode: 'zen',
    particleType: 'sakura',
    defaultCenterpiece: 'stone-lantern',
    backgroundColor: '#171516',
    darkVoxelColor: '#292524',
    lightVoxelColor: '#f5f5f4',
    finderFrameColor: '#1c1917',
    finderCenterColor: '#be185d',
    pedestalColor: '#44403c',
    pedestalEdgeColor: '#292524',
    accentGlowColor: '#f472b6',
  },
  cafe: {
    id: 'cafe',
    name: 'Cafe Coaster',
    description: 'Warm espresso-toned timber blocks with rising roast aroma.',
    category: 'lifestyle',
    specialMode: 'cafe',
    particleType: 'steam',
    defaultCenterpiece: 'coffee-mug',
    backgroundColor: '#1a120d',
    darkVoxelColor: '#3e2723',
    lightVoxelColor: '#fdf8f0',
    finderFrameColor: '#2b1914',
    finderCenterColor: '#b45309',
    pedestalColor: '#5d4037',
    pedestalEdgeColor: '#3e2723',
    accentGlowColor: '#f59e0b',
  },
  terrarium: {
    id: 'terrarium',
    name: 'Glass Terrarium',
    description: 'Botanical moss clusters framed inside a geometric glass conservatory.',
    category: 'nature',
    specialMode: 'terrarium',
    particleType: 'none',
    defaultCenterpiece: 'terrarium-succulents',
    backgroundColor: '#0a1914',
    darkVoxelColor: '#064e3b',
    lightVoxelColor: '#f0fdf4',
    finderFrameColor: '#022c22',
    finderCenterColor: '#10b981',
    pedestalColor: '#1f2937',
    pedestalEdgeColor: '#374151',
    accentGlowColor: '#34d399',
  },
  vinyl: {
    id: 'vinyl',
    name: 'Vinyl Turntable',
    description: 'Precision matte-black wax grooves mounted on a walnut deck.',
    category: 'lifestyle',
    specialMode: 'vinyl',
    particleType: 'none',
    defaultCenterpiece: 'vinyl-spindle',
    backgroundColor: '#111015',
    darkVoxelColor: '#18181b',
    lightVoxelColor: '#f4f4f5',
    finderFrameColor: '#09090b',
    finderCenterColor: '#dc2626',
    pedestalColor: '#451a03',
    pedestalEdgeColor: '#271002',
    accentGlowColor: '#ef4444',
  },
  equalizer: {
    id: 'equalizer',
    name: 'Audio Equalizer',
    description: 'Pulsing frequency columns engineered across an acoustic stage.',
    category: 'scifi',
    specialMode: 'equalizer',
    particleType: 'none',
    defaultCenterpiece: 'sound-core',
    backgroundColor: '#090914',
    darkVoxelColor: '#1e1b4b',
    lightVoxelColor: '#eef2ff',
    finderFrameColor: '#131133',
    finderCenterColor: '#7c3aed',
    pedestalColor: '#0f172a',
    pedestalEdgeColor: '#312e81',
    accentGlowColor: '#a78bfa',
  },
  lunar: {
    id: 'lunar',
    name: 'Lunar Base',
    description: 'Regolith craters and titanium habitats under deep-space starlight.',
    category: 'scifi',
    specialMode: 'lunar',
    particleType: 'stars',
    defaultCenterpiece: 'lunar-lander',
    backgroundColor: '#05070e',
    darkVoxelColor: '#1e293b',
    lightVoxelColor: '#f1f5f9',
    finderFrameColor: '#0f172a',
    finderCenterColor: '#3b82f6',
    pedestalColor: '#334155',
    pedestalEdgeColor: '#1e293b',
    accentGlowColor: '#60a5fa',
  },
  origami: {
    id: 'origami',
    name: 'Origami Paper',
    description: 'Crisp folded cardstock planes layered in geometric relief.',
    category: 'lifestyle',
    specialMode: 'origami',
    particleType: 'none',
    defaultCenterpiece: 'origami-crane',
    backgroundColor: '#18141c',
    darkVoxelColor: '#312e81',
    lightVoxelColor: '#fffbeb',
    finderFrameColor: '#1e1b4b',
    finderCenterColor: '#e11d48',
    pedestalColor: '#e7e5e4',
    pedestalEdgeColor: '#a8a29e',
    accentGlowColor: '#fb7185',
  },
  monochrome: {
    id: 'monochrome',
    name: 'Studio Monochrome',
    description: 'Architectural charcoal and alabaster blocks in crisp studio light.',
    category: 'classic',
    specialMode: 'none',
    particleType: 'none',
    defaultCenterpiece: 'minimal-monolith',
    backgroundColor: '#0d0e11',
    darkVoxelColor: '#111827',
    lightVoxelColor: '#f8fafc',
    finderFrameColor: '#030712',
    finderCenterColor: '#374151',
    pedestalColor: '#1f2937',
    pedestalEdgeColor: '#111827',
    accentGlowColor: '#e5e7eb',
  },
  bonsai: {
    id: 'bonsai',
    name: 'Spring Bonsai',
    description: 'Tranquil courtyard slate with a sculpted cherry blossom canopy.',
    category: 'classic',
    specialMode: 'none',
    particleType: 'sakura',
    defaultCenterpiece: 'bonsai-tree',
    backgroundColor: '#161218',
    darkVoxelColor: '#1f2937',
    lightVoxelColor: '#fdf2f8',
    finderFrameColor: '#111827',
    finderCenterColor: '#db2777',
    pedestalColor: '#374151',
    pedestalEdgeColor: '#1f2937',
    accentGlowColor: '#f472b6',
  },
  winter: {
    id: 'winter',
    name: 'Alpine Pine',
    description: 'Frosted evergreen ridges dusted with drifting alpine snow.',
    category: 'classic',
    specialMode: 'none',
    particleType: 'snow',
    defaultCenterpiece: 'winter-pine',
    backgroundColor: '#0b1420',
    darkVoxelColor: '#0f293a',
    lightVoxelColor: '#f8fafc',
    finderFrameColor: '#081c28',
    finderCenterColor: '#0284c7',
    pedestalColor: '#cbd5e1',
    pedestalEdgeColor: '#64748b',
    accentGlowColor: '#7dd3fc',
  },
};

function deterministicHash(row: number, col: number, seed = 1337): number {
  let h = (row * 374761393 + col * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  h = h ^ (h >> 16);
  return (h >>> 0) / 4294967295;
}

function classifyFinder(
  row: number,
  col: number,
  size: number
): { isFinder: boolean; isFinderCenter: boolean; isFinderRing: boolean } {
  const inTopLeft = row < 7 && col < 7;
  const inTopRight = row < 7 && col >= size - 7;
  const inBottomLeft = row >= size - 7 && col < 7;

  if (!inTopLeft && !inTopRight && !inBottomLeft) {
    return { isFinder: false, isFinderCenter: false, isFinderRing: false };
  }

  const localRow = row >= size - 7 ? row - (size - 7) : row;
  const localCol = col >= size - 7 ? col - (size - 7) : col;
  const isFinderCenter = localRow >= 2 && localRow <= 4 && localCol >= 2 && localCol <= 4;
  const isFinderRing =
    localRow === 0 || localRow === 6 || localCol === 0 || localCol === 6;

  return { isFinder: true, isFinderCenter, isFinderRing };
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function isDioramaSpecialMode(mode: SpecialMode): boolean {
  return (
    mode === 'kyoto-zen' ||
    mode === 'aegean-cliffside' ||
    mode === 'solarpunk-citadel'
  );
}

function computeDarkModuleHeight(
  row: number,
  col: number,
  size: number,
  isFinder: boolean,
  isFinderRing: boolean,
  neighborCount: number,
  theme: VoxelTheme,
  options: GenerateVoxelQrOptions
): number {
  if (isFinder) {
    if (isDioramaSpecialMode(theme.specialMode)) {
      if (isFinderRing) {
        return 0.6;
      }
      return options.finderHeight !== undefined
        ? clamp(options.finderHeight, 0.52, 0.72)
        : 0.68;
    }

    if (options.finderHeight !== undefined) {
      return options.finderHeight;
    }
    switch (theme.specialMode) {
      case 'metropolis':
        return 1.15;
      case 'dungeon':
        return 1.05;
      case 'equalizer':
        return 0.85;
      case 'vinyl':
        return 0.36;
      case 'origami':
        return 0.44;
      default:
        return 0.72;
    }
  }

  const baseHeight = options.moduleHeight ?? 0.65;
  const n = deterministicHash(row, col);
  const center = (size - 1) / 2;
  const distFromCenter = Math.hypot(row - center, col - center) / Math.max(1, center);
  const clusterBoost = neighborCount >= 3 ? 0.16 : neighborCount === 2 ? 0.05 : 0;

  switch (theme.specialMode) {
    case 'kyoto-zen': {
      // Sculpted pavilion roof ridges without self-occluding light cells at 24° tilt
      const h = clamp(0.54 + n * 0.24 + clusterBoost, 0.52, 0.98);
      return Number(h.toFixed(3));
    }
    case 'aegean-cliffside': {
      // Terraced Cycladic villas & stepped cobalt dome heights
      const h = clamp(0.52 + n * 0.26 + clusterBoost, 0.52, 0.98);
      return Number(h.toFixed(3));
    }
    case 'solarpunk-citadel': {
      // Precision solar arcology terraces boosted in dense interior clusters
      const h = clamp(0.56 + n * 0.24 + clusterBoost, 0.52, 0.98);
      return Number(h.toFixed(3));
    }
    case 'metropolis': {
      // Dramatic skyscraper skyline: taller midtown clusters with crisp street variation
      const cluster = deterministicHash(Math.floor(row / 2), Math.floor(col / 2), 99);
      const towerBias = 0.85 + cluster * 1.45 + n * 1.15;
      return Number(towerBias.toFixed(3));
    }
    case 'dungeon': {
      // Stepped stone maze walls with crenellation rhythm
      const ridge = (row + col) % 2 === 0 ? 0.25 : 0;
      const wallHeight = 0.9 + n * 0.65 + ridge;
      return Number(wallHeight.toFixed(3));
    }
    case 'equalizer': {
      // Audio spectrum bar profile across columns with subtle harmonic modulation
      const wave = 0.5 + 0.5 * Math.sin(col * 0.65 + row * 0.25);
      return Number((0.45 + wave * 1.1 + n * 0.45).toFixed(3));
    }
    case 'sky-island':
      return Number((0.58 + (1 - distFromCenter * 0.35) * 0.25 + n * 0.14).toFixed(3));
    case 'zen':
      return Number((0.44 + n * 0.2).toFixed(3));
    case 'cafe':
      return Number((0.42 + n * 0.12).toFixed(3));
    case 'terrarium':
      return Number((0.5 + n * 0.28).toFixed(3));
    case 'vinyl':
      return 0.32;
    case 'lunar':
      return Number((0.5 + n * 0.35).toFixed(3));
    case 'origami':
      return Number((0.38 + ((row + col) % 2 === 0 ? 0.12 : 0)).toFixed(3));
    case 'none':
    default:
      return baseHeight;
  }
}

export function generateVoxelQrMatrix(
  text: string,
  theme: VoxelTheme,
  options: GenerateVoxelQrOptions = {}
): VoxelQrMatrixData {
  const safeText = text && text.trim().length > 0 ? text.trim() : 'https://example.com';
  const qr = QRCode.create(safeText, { errorCorrectionLevel: 'H' });
  const size = qr.modules.size;
  const half = (size - 1) / 2;

  const baseTileHeight = options.baseTileHeight ?? 0.14;
  const centerZoneSize = size <= 25 ? 5 : 7;
  const centerHalf = Math.floor(centerZoneSize / 2);
  const centerIdx = Math.floor(size / 2);

  const isCellCleared = (r: number, c: number): boolean =>
    Boolean(
      options.clearCenterForModel &&
        Math.abs(r - centerIdx) <= centerHalf &&
        Math.abs(c - centerIdx) <= centerHalf
    );

  const isCellDark = (r: number, c: number): boolean => {
    if (r < 0 || r >= size || c < 0 || c >= size) return false;
    if (isCellCleared(r, c)) return false;
    return Boolean(qr.modules.get(r, c));
  };

  const modules: VoxelModule[] = [];

  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      if (isCellCleared(row, col)) {
        continue;
      }

      const isDark = Boolean(qr.modules.get(row, col));
      const { isFinder, isFinderCenter, isFinderRing } = classifyFinder(row, col, size);

      const neighbors: ModuleNeighbors = {
        up: isCellDark(row - 1, col),
        down: isCellDark(row + 1, col),
        left: isCellDark(row, col - 1),
        right: isCellDark(row, col + 1),
      };
      const neighborCount =
        (neighbors.up ? 1 : 0) +
        (neighbors.down ? 1 : 0) +
        (neighbors.left ? 1 : 0) +
        (neighbors.right ? 1 : 0);

      const worldX = col - half;
      const worldZ = row - half;

      if (!isDark) {
        modules.push({
          row,
          col,
          worldX,
          worldZ,
          isDark: false,
          isFinder,
          isFinderCenter,
          isFinderRing,
          neighbors,
          neighborCount,
          height: baseTileHeight,
          color: theme.lightVoxelColor,
        });
        continue;
      }

      const height = computeDarkModuleHeight(
        row,
        col,
        size,
        isFinder,
        isFinderRing,
        neighborCount,
        theme,
        options
      );
      let color = theme.darkVoxelColor;
      if (isFinder) {
        color = isFinderCenter ? theme.finderCenterColor : theme.finderFrameColor;
      }

      modules.push({
        row,
        col,
        worldX,
        worldZ,
        isDark: true,
        isFinder,
        isFinderCenter,
        isFinderRing,
        neighbors,
        neighborCount,
        height,
        color,
      });
    }
  }

  return { size, modules };
}
