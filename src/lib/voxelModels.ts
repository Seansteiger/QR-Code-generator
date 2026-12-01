export interface VoxelPoint {
  x: number;
  y: number;
  z: number;
  color: string;
  scale?: number;
}

class VoxelBuilder {
  private readonly step: number;
  private readonly map = new Map<string, VoxelPoint>();

  constructor(step = 0.26) {
    this.step = step;
  }

  set(ix: number, iy: number, iz: number, color: string, scale = this.step): this {
    const key = `${ix},${iy},${iz}`;
    this.map.set(key, {
      x: Number((ix * this.step).toFixed(4)),
      y: Number((iy * this.step + this.step * 0.5).toFixed(4)),
      z: Number((iz * this.step).toFixed(4)),
      color,
      scale,
    });
    return this;
  }

  box(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    color: string,
    scale = this.step
  ): this {
    const minX = Math.min(x0, x1);
    const maxX = Math.max(x0, x1);
    const minY = Math.min(y0, y1);
    const maxY = Math.max(y0, y1);
    const minZ = Math.min(z0, z1);
    const maxZ = Math.max(z0, z1);
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          this.set(x, y, z, color, scale);
        }
      }
    }
    return this;
  }

  ring(cx: number, cz: number, y0: number, y1: number, radius: number, color: string): this {
    const r = Math.round(radius);
    for (let y = y0; y <= y1; y++) {
      for (let x = -r; x <= r; x++) {
        for (let z = -r; z <= r; z++) {
          const d = Math.hypot(x, z);
          if (d <= radius + 0.35 && d >= radius - 0.75) {
            this.set(cx + x, y, cz + z, color);
          }
        }
      }
    }
    return this;
  }

  disc(cx: number, cz: number, y0: number, y1: number, radius: number, color: string): this {
    const r = Math.ceil(radius);
    for (let y = y0; y <= y1; y++) {
      for (let x = -r; x <= r; x++) {
        for (let z = -r; z <= r; z++) {
          if (Math.hypot(x, z) <= radius + 0.25) {
            this.set(cx + x, y, cz + z, color);
          }
        }
      }
    }
    return this;
  }

  build(): VoxelPoint[] {
    return Array.from(this.map.values());
  }
}

function buildMetropolisTower(): VoxelPoint[] {
  const b = new VoxelBuilder(0.25);
  const darkBase = '#0f172a';
  const slate = '#1e293b';
  const glass = '#334155';
  const cyan = '#22d3ee';
  const magenta = '#ec4899';
  const gold = '#facc15';

  // Stepped podium
  b.box(-4, 0, -4, 4, 1, 4, darkBase);
  b.box(-3, 2, -3, 3, 2, 3, slate);
  // Podium neon trim
  for (let i = -4; i <= 4; i += 2) {
    b.set(i, 1, 4, cyan).set(i, 1, -4, cyan).set(4, 1, i, cyan).set(-4, 1, i, cyan);
  }

  // Lower shaft (5x5)
  b.box(-2, 3, -2, 2, 8, 2, slate);
  for (let y = 3; y <= 8; y++) {
    // Vertical neon corner fins
    b.set(-2, y, -2, cyan).set(2, y, -2, cyan).set(-2, y, 2, cyan).set(2, y, 2, cyan);
    // Window bands
    if (y % 2 === 0) {
      b.set(0, y, 2, glass).set(0, y, -2, glass).set(2, y, 0, glass).set(-2, y, 0, glass);
    }
  }

  // Mid glowing ring & crown setback
  b.box(-2, 9, -2, 2, 9, 2, magenta);
  b.box(-1, 10, -1, 1, 13, 1, slate);
  b.set(0, 11, 1, cyan).set(0, 11, -1, cyan).set(1, 11, 0, cyan).set(-1, 11, 0, cyan);

  // Spire antenna
  b.box(0, 14, 0, 0, 17, 0, '#94a3b8', 0.18);
  b.set(0, 18, 0, gold, 0.22);

  return b.build();
}

function buildSkyWindmill(): VoxelPoint[] {
  const b = new VoxelBuilder(0.25);
  const stone = '#78716c';
  const grass = '#22c55e';
  const wall = '#f5f5f4';
  const timber = '#78350f';
  const roof = '#dc2626';
  const sail = '#fef3c7';

  // Mossy stone plinth
  b.box(-3, 0, -3, 3, 0, 3, stone);
  b.box(-3, 1, -3, 3, 1, 3, grass);

  // Cottage tower
  b.box(-2, 2, -2, 2, 5, 2, wall);
  b.box(-1, 6, -1, 1, 7, 1, wall);
  // Timber door & beams
  b.box(0, 2, 2, 0, 3, 2, timber);
  b.set(-2, 4, 2, timber).set(2, 4, 2, timber);

  // Pitched terracotta roof
  b.box(-2, 8, -2, 2, 8, 2, roof);
  b.box(-1, 9, -1, 1, 9, 1, roof);
  b.set(0, 10, 0, roof);

  // Rotor hub & 4 windmill blades facing +Z
  b.set(0, 6, 3, timber);
  for (let i = 1; i <= 4; i++) {
    b.set(0, 6 + i, 3, timber);
    b.set(1, 6 + i, 3, sail);
    b.set(0, 6 - i, 3, timber);
    b.set(-1, 6 - i, 3, sail);
    b.set(i, 6, 3, timber);
    b.set(i, 5, 3, sail);
    b.set(-i, 6, 3, timber);
    b.set(-i, 7, 3, sail);
  }

  return b.build();
}

function buildDungeonKnight(): VoxelPoint[] {
  const b = new VoxelBuilder(0.26);
  const pedestal = '#3f2e4d';
  const steel = '#94a3b8';
  const darkSteel = '#475569';
  const visor = '#0f172a';
  const plume = '#ef4444';
  const gold = '#f59e0b';
  const blade = '#e2e8f0';

  // Dungeon stone pedestal
  b.box(-3, 0, -3, 3, 0, 3, pedestal);

  // Armored boots & legs
  b.box(-2, 1, -1, -1, 3, 1, darkSteel);
  b.box(1, 1, -1, 2, 3, 1, darkSteel);

  // Torso plate & belt
  b.box(-2, 4, -1, 2, 7, 1, steel);
  b.box(-2, 4, -1, 2, 4, 1, gold);
  b.set(0, 6, 1, gold);

  // Helmet & visor
  b.box(-2, 8, -2, 2, 11, 2, steel);
  b.box(-1, 9, 2, 1, 10, 2, visor);
  // Crimson plume
  b.box(0, 12, -2, 0, 13, 1, plume);
  b.set(0, 12, -3, plume);

  // Shield on left (-X)
  b.box(-3, 4, -1, -3, 7, 2, darkSteel);
  b.box(-3, 5, 0, -3, 6, 1, gold);

  // Raised sword on right (+X)
  b.set(3, 5, 1, gold);
  b.box(3, 6, 1, 3, 11, 1, blade, 0.22);

  return b.build();
}

function buildStoneLantern(): VoxelPoint[] {
  const b = new VoxelBuilder(0.26);
  const granite = '#78716c';
  const darkGranite = '#57534e';
  const moss = '#4d7c0f';
  const glow = '#fbbf24';
  const warm = '#f59e0b';

  // Stepped base (Kiso)
  b.box(-3, 0, -3, 3, 0, 3, darkGranite);
  b.box(-2, 1, -2, 2, 1, 2, granite);
  b.set(-3, 0, 2, moss).set(2, 1, -2, moss);

  // Shaft (Sao)
  b.box(-1, 2, -1, 1, 5, 1, granite);
  b.box(-2, 6, -2, 2, 6, 2, darkGranite);

  // Glowing firebox (Hibukuro)
  b.box(-1, 7, -1, 1, 8, 1, glow);
  // Corner stone pillars of firebox
  b.set(-2, 7, -2, granite).set(2, 7, -2, granite).set(-2, 7, 2, granite).set(2, 7, 2, granite);
  b.set(-2, 8, -2, granite).set(2, 8, -2, granite).set(-2, 8, 2, granite).set(2, 8, 2, granite);
  b.set(0, 7, 1, warm).set(0, 7, -1, warm);

  // Sweeping pagoda roof (Kasa)
  b.box(-3, 9, -3, 3, 9, 3, darkGranite);
  b.box(-2, 10, -2, 2, 10, 2, granite);
  b.box(-1, 11, -1, 1, 11, 1, granite);
  // Finial (Hoju)
  b.set(0, 12, 0, darkGranite).set(0, 13, 0, granite, 0.2);

  return b.build();
}

function buildCoffeeMug(): VoxelPoint[] {
  const b = new VoxelBuilder(0.26);
  const saucer = '#e7e5e4';
  const ceramic = '#fafaf9';
  const terracotta = '#b45309';
  const coffee = '#3e2723';
  const crema = '#d97706';
  const foam = '#fef3c7';

  // Ceramic saucer
  b.disc(0, 0, 0, 0, 4.2, saucer);

  // Mug body (hollow cylinder)
  b.ring(0, 0, 1, 6, 2.5, ceramic);
  b.disc(0, 0, 1, 1, 2.3, ceramic);
  // Decorative terracotta band
  b.ring(0, 0, 2, 2, 2.5, terracotta);

  // Espresso & latte art surface
  b.disc(0, 0, 5, 5, 1.9, coffee);
  b.set(0, 5, 0, foam).set(-1, 5, 0, foam).set(1, 5, 0, crema).set(0, 5, 1, crema);

  // Curved mug handle (+X side)
  b.set(3, 5, 0, ceramic).set(4, 5, 0, ceramic);
  b.set(4, 4, 0, ceramic).set(4, 3, 0, ceramic);
  b.set(4, 2, 0, ceramic).set(3, 2, 0, ceramic);

  return b.build();
}

function buildTerrariumSucculents(): VoxelPoint[] {
  const b = new VoxelBuilder(0.25);
  const pot = '#475569';
  const soil = '#451a03';
  const moss = '#15803d';
  const jade = '#10b981';
  const mint = '#6ee7b7';
  const pebble = '#cbd5e1';
  const blossom = '#fb7185';

  // Hexagonal planter dish & soil
  b.disc(0, 0, 0, 1, 3.8, pot);
  b.disc(0, 0, 2, 2, 3.4, soil);
  b.set(-2, 3, 1, moss).set(2, 3, -1, moss).set(1, 3, 2, pebble).set(-2, 3, -2, pebble);

  // Central rosette succulent
  b.box(-1, 3, -1, 1, 3, 1, jade);
  b.set(-2, 4, 0, jade).set(2, 4, 0, jade).set(0, 4, -2, jade).set(0, 4, 2, jade);
  b.set(-1, 4, -1, mint).set(1, 4, -1, mint).set(-1, 4, 1, mint).set(1, 4, 1, mint);
  b.set(0, 5, 0, mint).set(0, 6, 0, blossom, 0.22);

  // Secondary side succulent cluster
  b.set(-2, 4, -2, jade).set(-3, 4, -2, mint).set(-2, 5, -2, mint);
  b.set(2, 4, 2, jade).set(2, 5, 2, mint).set(3, 4, 2, jade);

  return b.build();
}

function buildVinylSpindle(): VoxelPoint[] {
  const b = new VoxelBuilder(0.25);
  const platter = '#27272a';
  const vinyl = '#09090b';
  const label = '#dc2626';
  const brass = '#f59e0b';
  const steel = '#e4e4e7';

  // Mini platter & vinyl disc
  b.disc(0, 0, 0, 0, 4.4, platter);
  b.disc(0, 0, 1, 1, 4.0, vinyl);
  b.disc(0, 0, 2, 2, 2.3, label);

  // Heavy machined record stabilizer puck
  b.disc(0, 0, 3, 4, 1.5, brass);
  b.ring(0, 0, 4, 4, 1.5, '#fbbf24');
  // Center chrome spindle shaft
  b.box(0, 5, 0, 0, 7, 0, steel, 0.2);

  // Strobe rim dots
  b.set(4, 0, 0, brass, 0.16).set(-4, 0, 0, brass, 0.16);
  b.set(0, 0, 4, brass, 0.16).set(0, 0, -4, brass, 0.16);

  return b.build();
}

function buildSoundCore(): VoxelPoint[] {
  const b = new VoxelBuilder(0.25);
  const obsidian = '#1e1b4b';
  const violet = '#7c3aed';
  const cyan = '#22d3ee';
  const core = '#e0f2fe';

  // Acoustic stage ring
  b.ring(0, 0, 0, 0, 3.5, obsidian);
  b.ring(0, 0, 1, 1, 2.5, '#312e81');

  // 4 stepped equalizer corner pillars
  const corners = [
    [-3, -3],
    [3, -3],
    [-3, 3],
    [3, 3],
  ];
  for (const [cx, cz] of corners) {
    b.box(cx, 0, cz, cx, 3, cz, obsidian);
    b.set(cx, 4, cz, violet);
    b.set(cx, 5, cz, cyan, 0.2);
  }

  // Suspended harmonic energy crystal
  b.set(0, 3, 0, violet);
  b.box(-1, 4, -1, 1, 6, 1, violet);
  b.set(0, 5, 0, core);
  b.set(-2, 5, 0, cyan).set(2, 5, 0, cyan).set(0, 5, -2, cyan).set(0, 5, 2, cyan);
  b.set(0, 7, 0, cyan);
  b.set(0, 8, 0, core, 0.22);

  return b.build();
}

function buildLunarLander(): VoxelPoint[] {
  const b = new VoxelBuilder(0.25);
  const regolith = '#334155';
  const goldFoil = '#f59e0b';
  const cabin = '#f8fafc';
  const windowDark = '#0f172a';
  const strut = '#94a3b8';
  const dish = '#38bdf8';

  // Crater pad
  b.disc(0, 0, 0, 0, 4.0, regolith);

  // 4 splayed landing legs & footpads
  const legs = [
    [-3, -3, -2, -2],
    [3, -3, 2, -2],
    [-3, 3, -2, 2],
    [3, 3, 2, 2],
  ];
  for (const [fx, fz, kx, kz] of legs) {
    b.set(fx, 1, fz, goldFoil);
    b.set(kx, 2, kz, strut);
    b.set(kx, 3, kz, strut);
  }

  // Octagonal gold-foil descent stage
  b.box(-2, 3, -2, 2, 4, 2, goldFoil);
  // Thruster nozzle underneath
  b.set(0, 2, 0, '#475569');

  // Ascent module cabin
  b.box(-1, 5, -1, 1, 7, 1, cabin);
  b.set(-1, 6, 1, windowDark).set(1, 6, 1, windowDark);

  // Communications dish & antenna
  b.set(0, 8, 0, strut);
  b.set(1, 9, 0, dish).set(0, 9, 0, dish).set(0, 10, 0, cabin, 0.18);

  return b.build();
}

function buildOrigamiCrane(): VoxelPoint[] {
  const b = new VoxelBuilder(0.25);
  const paper = '#fffbeb';
  const foldShadow = '#fde68a';
  const coral = '#f43f5e';
  const indigo = '#312e81';

  // Base stand
  b.box(-2, 0, -2, 2, 0, 2, indigo);
  b.set(0, 1, 0, indigo);

  // Faceted folded body
  b.box(-1, 2, -2, 1, 3, 2, paper);
  b.box(-1, 4, -1, 1, 4, 1, foldShadow);

  // Sweeping outstretched wings (-X and +X)
  for (let w = 2; w <= 5; w++) {
    const lift = Math.floor(w / 2) + 2;
    b.box(-w, lift, -1, -w, lift, 1, w === 5 ? coral : paper);
    b.box(w, lift, -1, w, lift, 1, w === 5 ? coral : paper);
  }

  // Arched neck & head (+Z)
  b.set(0, 4, 3, paper).set(0, 5, 3, paper).set(0, 6, 3, paper).set(0, 7, 3, paper);
  b.set(0, 7, 4, coral);

  // Tail (-Z)
  b.set(0, 4, -3, paper).set(0, 5, -4, paper).set(0, 6, -4, foldShadow);

  return b.build();
}

function buildMinimalMonolith(): VoxelPoint[] {
  const b = new VoxelBuilder(0.26);
  const base = '#1f2937';
  const obsidian = '#030712';
  const slate = '#374151';
  const inlay = '#eab308';

  // Architectural stepped plinth
  b.box(-3, 0, -3, 3, 0, 3, base);
  b.box(-2, 1, -2, 2, 1, 2, slate);

  // Sleek tall obelisk
  b.box(-1, 2, -1, 1, 10, 1, obsidian);
  b.box(-1, 11, -1, 1, 11, 1, slate);
  b.set(0, 12, 0, obsidian);

  // Fine gold architectural inlay seam
  for (let y = 3; y <= 9; y++) {
    b.set(0, y, 1, inlay, 0.18);
  }

  return b.build();
}

function buildBonsaiTree(): VoxelPoint[] {
  const b = new VoxelBuilder(0.25);
  const pot = '#1e293b';
  const rim = '#334155';
  const soil = '#3f2e21';
  const bark = '#5c4033';
  const blossomDeep = '#db2777';
  const blossomLight = '#fbcfe8';

  // Ceramic bonsai tray
  b.box(-3, 0, -2, 3, 1, 2, pot);
  b.box(-3, 2, -2, 3, 2, 2, rim);
  b.box(-2, 2, -1, 2, 2, 1, soil);

  // Gnarled curving trunk
  b.set(0, 3, 0, bark).set(0, 4, 0, bark).set(-1, 5, 0, bark).set(-1, 6, 0, bark);
  b.set(0, 7, 0, bark).set(1, 7, 0, bark).set(1, 8, 0, bark);
  b.set(-2, 6, 1, bark);

  // Lower left blossom pad
  b.disc(-2, 1, 7, 7, 1.8, blossomDeep);
  b.disc(-2, 1, 8, 8, 1.3, blossomLight);

  // Upper main blossom canopy
  b.disc(1, 0, 9, 9, 2.5, blossomDeep);
  b.disc(1, 0, 10, 10, 2.0, blossomLight);
  b.disc(1, 0, 11, 11, 1.1, blossomLight);

  return b.build();
}

function buildWinterPine(): VoxelPoint[] {
  const b = new VoxelBuilder(0.25);
  const snowBase = '#e2e8f0';
  const trunk = '#78350f';
  const pine = '#065f46';
  const pineDark = '#064e3b';
  const snow = '#ffffff';
  const star = '#facc15';

  // Snow mound
  b.disc(0, 0, 0, 0, 3.6, snowBase);

  // Trunk
  b.box(0, 1, 0, 0, 3, 0, trunk);

  // Tier 1 (bottom boughs)
  b.disc(0, 0, 3, 3, 3.2, pineDark);
  b.disc(0, 0, 4, 4, 2.7, pine);
  b.ring(0, 0, 4, 4, 2.8, snow);

  // Tier 2 (middle boughs)
  b.disc(0, 0, 6, 6, 2.4, pineDark);
  b.disc(0, 0, 7, 7, 1.9, pine);
  b.ring(0, 0, 7, 7, 2.0, snow);

  // Tier 3 (upper crown)
  b.disc(0, 0, 9, 9, 1.4, pine);
  b.set(0, 10, 0, pine);
  b.set(0, 11, 0, snow);
  b.set(0, 12, 0, star, 0.22);

  return b.build();
}

export const CENTERPIECE_MODELS: Record<string, () => VoxelPoint[]> = {
  none: () => [],
  'metropolis-tower': buildMetropolisTower,
  'sky-windmill': buildSkyWindmill,
  'dungeon-knight': buildDungeonKnight,
  'stone-lantern': buildStoneLantern,
  'coffee-mug': buildCoffeeMug,
  'terrarium-succulents': buildTerrariumSucculents,
  'vinyl-spindle': buildVinylSpindle,
  'sound-core': buildSoundCore,
  'lunar-lander': buildLunarLander,
  'origami-crane': buildOrigamiCrane,
  'minimal-monolith': buildMinimalMonolith,
  'bonsai-tree': buildBonsaiTree,
  'winter-pine': buildWinterPine,
};

export const CENTERPIECE_LIST: { id: string; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'metropolis-tower', label: 'Cyber Spire' },
  { id: 'sky-windmill', label: 'Sky Windmill' },
  { id: 'dungeon-knight', label: 'Pixel Knight' },
  { id: 'stone-lantern', label: 'Stone Lantern' },
  { id: 'coffee-mug', label: 'Espresso Mug' },
  { id: 'terrarium-succulents', label: 'Terrarium Succulents' },
  { id: 'vinyl-spindle', label: 'Turntable Spindle' },
  { id: 'sound-core', label: 'Harmonic Core' },
  { id: 'lunar-lander', label: 'Lunar Lander' },
  { id: 'origami-crane', label: 'Origami Crane' },
  { id: 'minimal-monolith', label: 'Studio Monolith' },
  { id: 'bonsai-tree', label: 'Sakura Bonsai' },
  { id: 'winter-pine', label: 'Alpine Pine' },
];
