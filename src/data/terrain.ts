import type { BiomeType } from './types';

/** World map dimensions: -280..+280 on X and Z, sea all round. */
export const WORLD_HALF_SIZE = 280;
export const SEA_LEVEL = 0.0;
/** The continent's outline was drawn on a map half this size; every macro shape is read through this. */
const SCALE = 2;
const LIFT = 1.4;

/** Rivers run from the hills to the sea. Shallow enough to ford, too shallow for a keel. */
export const RIVERS: { id: string; en: string; ind: string; pts: [number, number][] }[] = [
  { id: 'river_solis', en: 'Solis', ind: 'Solis', pts: [[-34, -48], [-14, -14], [-6, 20], [-14, 50], [-2, 84]] },
  { id: 'river_volna', en: 'Volna', ind: 'Volna', pts: [[14, -66], [34, -92], [42, -122], [30, -152], [40, -190]] },
  { id: 'river_meroc', en: 'Merwyn', ind: 'Merwyn', pts: [[-72, 0], [-92, 22], [-122, 36], [-150, 64], [-190, 80]] },
  { id: 'river_tengri', en: 'Tengri', ind: 'Tengri', pts: [[92, -50], [118, -34], [140, -2], [168, 14], [214, 18]] },
  { id: 'river_nahr', en: 'Nahr-Qazar', ind: 'Nahr-Qazar', pts: [[86, 20], [84, 56], [104, 92], [92, 126], [104, 168]] },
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

/**
 * Deterministic height of Benua Solmar: central highlands and the Aurelian basin, the Qazari desert in the
 * south, Brevand's valleys in the west, Volgrad's snow plain, the Khorgan steppe and Skarheim's fjords.
 */
export function getCampaignHeight(wx: number, wz: number): number {
  const x = wx / SCALE;
  const z = wz / SCALE;
  const r = Math.hypot(x * 0.92, z * 1.05);
  const coastEdge = 112 + Math.sin(x * 0.065) * 8 + Math.cos(z * 0.075) * 7 + Math.sin((x + z) * 0.04) * 5 + Math.sin(wx * 0.11 + wz * 0.05) * 1.6;
  if (r > coastEdge + 12) return -3.2;
  const landMask = Math.max(0, Math.min(1, (coastEdge + 6 - r) / 18));
  // The inland bay between Southern Aurelia and Qazari
  const bayDist = Math.hypot((x - 4) * 0.85, (z - 54) * 1.25);
  const bayCarve = Math.max(0, 1 - bayDist / 26) * 5.2;
  const fjordCarve = x < -25 && z < -48 ? Math.max(0, Math.sin(x * 0.22 + z * 0.14) * 2.2) * Math.max(0, (-z - 48) / 36) : 0;
  const hills = Math.sin(x * 0.055) * Math.cos(z * 0.055) * 2.2 + Math.sin(x * 0.12 + 1.2) * Math.cos(z * 0.09 - 0.5) * 1.1 + Math.sin((x - z) * 0.045) * 1.6;
  const ridge1 = Math.exp(-Math.pow((x + 26 + Math.sin(z * 0.08) * 6) / 10, 2)) * Math.exp(-Math.pow((z + 8) / 42, 2)) * 9.5;
  const ridge2 = Math.exp(-Math.pow((x - 40 + Math.cos(z * 0.07) * 5) / 12, 2)) * Math.exp(-Math.pow((z + 18) / 34, 2)) * 8.0;
  const ridge3 = Math.exp(-Math.pow((x + 6) / 28, 2)) * Math.exp(-Math.pow((z + 40) / 8, 2)) * 7.5;
  const h = (1.6 + hills * 0.85 + ridge1 + ridge2 + ridge3) * landMask - (1 - landMask) * 3.0 - bayCarve - fjordCarve;
  if (h <= 0) return h;
  const detail = (Math.sin(wx * 0.13 + 0.7) * Math.cos(wz * 0.12) + Math.sin((wx + wz) * 0.21) * 0.4) * 0.35 * Math.min(1, h / 2);
  const dry = h * LIFT + detail;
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
  if (z < -76 && x > -56) return 'snow';
  if (z < -100) return 'snow';
  if (z > 84 && x > -36) return 'desert';
  if (x > 88 && z > -76 && z < 84) return 'steppe';
  if (x < -60 && z > -48 && z < 68) return 'forest';
  if (h < SEA_LEVEL + 1.1) return 'coast';
  return 'meadow';
}

export function getBattleTerrainHeight(x: number, z: number, biome: BiomeType): number {
  const gentle = Math.sin(x * 0.045) * Math.cos(z * 0.05) * (biome === 'mountain' ? 2.4 : biome === 'desert' ? 1.3 : biome === 'steppe' ? 0.6 : 1.0) + Math.sin((x + z) * 0.025) * 0.8;
  return gentle + Math.max(0, (Math.hypot(x, z) - 55) * 0.08);
}
