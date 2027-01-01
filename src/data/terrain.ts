import type { BiomeType } from './types';

/** World map dimensions: -280..+280 on X and Z, sea all round. */
export const WORLD_HALF_SIZE = 280;
export const SEA_LEVEL = 0.0;

/** The lands of Arsantara, each grown outward from its heart. The same six the Solmar app is built on. */
export type RegionId = 'imperial' | 'northern' | 'steppe' | 'woodland' | 'feudal' | 'desert';
export const REGIONS: { id: RegionId; en: string; ind: string; x: number; z: number; ground: BiomeType }[] = [
  { id: 'imperial', en: 'Valtara Plains', ind: 'Dataran Valtara', x: 34, z: 3, ground: 'meadow' },
  { id: 'northern', en: 'Hravnir Fjords', ind: 'Fjord Hravnir', x: -124, z: -162, ground: 'snow' },
  { id: 'steppe', en: 'Orghun Grasslands', ind: 'Padang Orghun', x: 147, z: -154, ground: 'steppe' },
  { id: 'woodland', en: 'Brennoc Wilds', ind: 'Rimba Brennoc', x: -198, z: 9, ground: 'forest' },
  { id: 'feudal', en: 'Aurelmont Vale', ind: 'Lembah Aurelmont', x: -83, z: 151, ground: 'meadow' },
  { id: 'desert', en: 'Sahrani Desert', ind: 'Gurun Sahrani', x: 145, z: 157, ground: 'desert' },
];

/** Rivers run from the hills to the sea. Shallow enough to ford, too shallow for a keel. */
export const RIVERS: { id: string; en: string; ind: string; pts: [number, number][] }[] = [
  { id: 'river_solenne', en: 'Solenne', ind: 'Solenne', pts: [[-69, -90], [-51, -58], [-39, -20], [-41, 20], [-32, 64], [-16, 96], [-5, 139], [5, 186], [0, 262]] },
  { id: 'river_drava', en: 'Drava', ind: 'Drava', pts: [[97, -90], [106, -52], [110, -12], [127, 26], [161, 49], [202, 58], [278, 64]] },
  { id: 'river_derwen', en: 'Derwen', ind: 'Derwen', pts: [[-150, -87], [-145, -52], [-136, 0], [-145, 49], [-173, 93], [-202, 122], [-278, 139]] },
];
const SEGS = RIVERS.flatMap((r) => r.pts.slice(1).map((b, i) => ({ ax: r.pts[i][0], az: r.pts[i][1], bx: b[0], bz: b[1] })));
/** Distance to the nearest river bed, wandering a little so no reach is ruler-straight. */
export function riverDistance(x: number, z: number): number {
  const px = x + Math.sin(z * 0.11) * 3.2 + Math.sin(z * 0.043 + 1) * 4;
  const pz = z + Math.sin(x * 0.1 + 2) * 3;
  let best = 1e9;
  for (let i = 0; i < SEGS.length; i++) {
    const s = SEGS[i];
    const dx = s.bx - s.ax;
    const dz = s.bz - s.az;
    const t = Math.max(0, Math.min(1, ((px - s.ax) * dx + (pz - s.az) * dz) / (dx * dx + dz * dz)));
    const ex = px - s.ax - dx * t;
    const ez = pz - s.az - dz * t;
    const d = ex * ex + ez * ez;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

const smooth = (a: number, b: number, v: number): number => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const spot = (x: number, z: number, seed: number): number => { let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(seed, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; };
/** Smooth noise, -1..1. */
function noise(x: number, z: number, seed: number): number {
  const ix = Math.floor(x); const iz = Math.floor(z);
  let fx = x - ix; let fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  const a = spot(ix, iz, seed); const b = spot(ix + 1, iz, seed); const c = spot(ix, iz + 1, seed); const d = spot(ix + 1, iz + 1, seed);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
/** Which land a point lies in, and how far it is from the next one: 0 on the border itself. */
const near = { region: 0, border: 0 };
function locate(x: number, z: number): typeof near {
  const px = x + noise(x * 0.017, z * 0.017, 71) * 26 + noise(x * 0.05, z * 0.05, 72) * 7;
  const pz = z + noise(x * 0.017 + 40, z * 0.017, 73) * 26 + noise(x * 0.05, z * 0.05, 74) * 7;
  let first = 1e9; let second = 1e9;
  for (let i = 0; i < REGIONS.length; i++) {
    const d = Math.hypot(REGIONS[i].x - px, REGIONS[i].z - pz);
    if (d < first) { second = first; first = d; near.region = i; } else if (d < second) second = d;
  }
  near.border = second - first;
  return near;
}
export const regionAt = (x: number, z: number): (typeof REGIONS)[number] => REGIONS[locate(x, z).region];

/** A bite the sea takes out of the land: middle, reach along and across, and how it is turned. */
const INLETS: [x: number, z: number, long: number, wide: number, turn: number][] = [
  // The three great fjords of Hravnir
  [-184, -232, 62, 9, 1.02], [-112, -240, 58, 8, 1.42], [-62, -226, 56, 8, 1.9],
  // The bay between Aurelmont and the Sahrani coast, where the Solenne ends
  [22, 236, 74, 40, 1.57], [46, 166, 44, 15, 1.25],
  // The gulf where the Drava ends, and the western roads of Brennoc
  [256, 32, 100, 20, 0.1], [-268, 92, 50, 20, -0.3], [-262, -66, 46, 15, 0.35],
  // The cold bight between Hravnir and the steppe
  [24, -256, 78, 30, 1.5],
];
const TURNED = INLETS.map(([x, z, long, wide, a]) => ({ x, z, long, wide, c: Math.cos(a), s: Math.sin(a) }));

/**
 * Deterministic height of Arsantara: the Valtara plains in the middle, Hravnir's fjords in the north-west,
 * the Orghun steppe in the north-east, Brennoc's wilds in the west, the vale of Aurelmont in the south-west
 * and the Sahrani desert in the south-east. Mountains stand where two lands meet, broken by passes.
 */
export function getCampaignHeight(wx: number, wz: number): number {
  const ax = Math.abs(wx) / 272; const az = Math.abs(wz) / 264;
  const rim = Math.sqrt(Math.sqrt(ax * ax * ax * ax + az * az * az * az));
  if (rim > 1.14) return -3.2;
  const coast = noise(wx * 0.014, wz * 0.014, 5) * 0.085 + noise(wx * 0.04, wz * 0.04, 6) * 0.04 + noise(wx * 0.1, wz * 0.1, 7) * 0.014 + Math.sin(wx * 0.11 + wz * 0.05) * 0.005;
  let land = 1 - smooth(0.88, 0.99, rim + coast);
  // Inlets wind as real shores do
  const qx = wx + noise(wx * 0.03, wz * 0.03, 8) * 11 + noise(wx * 0.085, wz * 0.085, 9) * 4;
  const qz = wz + noise(wx * 0.03 + 30, wz * 0.03, 10) * 11 + noise(wx * 0.085, wz * 0.085 + 30, 13) * 4;
  for (let i = 0; i < TURNED.length; i++) {
    const n = TURNED[i];
    const dx = qx - n.x; const dz = qz - n.z;
    const u = (dx * n.c + dz * n.s) / n.long; const v = (dz * n.c - dx * n.s) / n.wide;
    const d = Math.sqrt(u * u + v * v) + coast * 1.4;
    if (d < 1.25) land = Math.min(land, smooth(0.62, 1.25, d));
  }
  if (land <= 0) return -3.2;
  const hills = Math.sin(wx * 0.0275) * Math.cos(wz * 0.0275) * 1.1 + noise(wx * 0.045, wz * 0.045, 11) * 1.15 + noise(wx * 0.11, wz * 0.11, 12) * 0.35;
  const at = locate(wx, wz);
  let ridge = 0;
  if (at.border < 54) {
    const crest = 1 - Math.abs(noise(wx * 0.021, wz * 0.021, 23)) * 1.25 - Math.abs(noise(wx * 0.055, wz * 0.055, 24)) * 0.45;
    ridge = Math.max(0, crest - 0.08) * 14.5 * (1 - smooth(6, 50, at.border));
  }
  const ground = REGIONS[at.region].id;
  const roll = ground === 'steppe' ? 0.6 : ground === 'northern' ? 1.35 : ground === 'woodland' ? 1.2 : 0.95;
  const h = (2.5 + hills * roll + ridge) * land - (1 - land) * 3.2;
  if (h <= 0) return h;
  const dry = h + (Math.sin(wx * 0.13 + 0.7) * Math.cos(wz * 0.12) + Math.sin((wx + wz) * 0.21) * 0.4) * 0.35 * Math.min(1, h / 2);
  const d = riverDistance(wx, wz);
  if (d > 7) return dry;
  const bank = Math.max(0, (d - 1.5) / 5.5);
  return Math.min(dry, -0.62 + (dry + 0.62) * bank * bank * (3 - 2 * bank));
}

export function getCampaignBiome(x: number, z: number): BiomeType {
  const h = getCampaignHeight(x, z);
  const river = riverDistance(x, z) < 5;
  if (h < SEA_LEVEL + 0.15 && !river) return 'sea';
  if (h > 8.1) return 'mountain';
  const ground = regionAt(x, z).ground;
  if (ground === 'snow' || ground === 'desert' || ground === 'steppe') return ground;
  const wooded = noise(x * 0.034, z * 0.034, 37) * 0.75 + noise(x * 0.09, z * 0.09, 38) * 0.25;
  if (wooded > (ground === 'forest' ? -0.34 : 0.33)) return 'forest';
  return h < SEA_LEVEL + 1.1 ? 'coast' : 'meadow';
}

export function getBattleTerrainHeight(x: number, z: number, biome: BiomeType): number {
  const gentle = Math.sin(x * 0.045) * Math.cos(z * 0.05) * (biome === 'mountain' ? 2.4 : biome === 'desert' ? 1.3 : biome === 'steppe' ? 0.6 : 1.0) + Math.sin((x + z) * 0.025) * 0.8;
  return gentle + Math.max(0, (Math.hypot(x, z) - 55) * 0.08);
}
