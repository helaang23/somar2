import type { CultureId, ItemDef, TroopDef } from './types';

/**
 * What a catalogue entry must carry before it may enter the game. The generator fills these records,
 * `npm run validate` and `npm run audit` refuse the ones that fall short.
 */
export type SpawnSource = 'shop' | 'loot' | 'troop' | 'smith' | 'quest';
/** Shape and finish: enough to build the mesh and its thumbnail, and to tell two items apart by eye. */
export interface VisualSpec {
  /** Modular base mesh, e.g. `helm.spired` or `blade.saif`. */
  base: string;
  material: string;
  /** Interchangeable parts and trim laid over the base. */
  parts: readonly string[];
  /** Index into the shared palette; never a texture of its own. */
  palette: string;
}
export interface ItemRecord {
  id: string;
  name: readonly [en: string, id: string];
  cultureId: CultureId | 'neutral';
  tier: number;
  stats: Partial<Record<string, number>>;
  value: number;
  weight: number;
  visualSpec?: VisualSpec;
  spawn: readonly SpawnSource[];
}
export interface Fault { id: string; rule: string; note: string }

const STATS: Partial<Record<ItemDef['category'], readonly (keyof ItemDef)[]>> = {
  weapon: ['damage', 'reach', 'speed'], shield: ['shieldHp', 'speed'], head: ['armor'], body: ['armor'], cape: ['armor'], hands: ['armor'], legs: ['armor'], harness: ['armor'],
  mount: ['mountSpeed', 'mountHp', 'mountCharge'], ammo: ['ammo', 'damage'], banner: ['bannerPower'],
};
export function statsOf(i: ItemDef): Partial<Record<string, number>> {
  return Object.fromEntries((STATS[i.category] ?? []).map((k) => [k, i[k] as number | undefined]));
}

export const ItemSchema = {
  id: /^[a-z][a-z0-9_]*$/, tiers: [1, 6] as const,
  /** A price may stray this far from the middle of its category and tier before it is suspect. */
  priceBand: [0.25, 4] as const,
  check(r: ItemRecord): Fault[] {
    const out: Fault[] = [];
    const bad = (rule: string, note = ''): void => { out.push({ id: r.id, rule, note }); };
    if (!this.id.test(r.id)) bad('id');
    if (!r.name[0]?.trim() || !r.name[1]?.trim()) bad('name', 'kedua bahasa wajib');
    if (!r.cultureId) bad('cultureId');
    if (!Number.isInteger(r.tier) || r.tier < this.tiers[0] || r.tier > this.tiers[1]) bad('tier', String(r.tier));
    if (!(r.value > 0)) bad('value', String(r.value));
    if (!(r.weight >= 0)) bad('weight', String(r.weight));
    Object.entries(r.stats).forEach(([k, v]) => { if (v === undefined || !Number.isFinite(v) || v <= 0) bad('stats', k); });
    if (!r.visualSpec?.base || !r.visualSpec.material || !r.visualSpec.palette) bad('visualSpec', 'bentuk dan material belum ditetapkan');
    if (!r.spawn.length) bad('spawn', 'tidak pernah muncul di dunia');
    return out;
  },
};

/** Rules one item cannot show alone: prices against their neighbours, and a family that must improve tier by tier. */
export function balanceFaults(items: readonly ItemDef[], familyOf: (i: ItemDef) => string): Fault[] {
  const out: Fault[] = [];
  const shelves = new Map<string, number[]>();
  const shelf = (i: ItemDef): string => `${i.category}|${i.tier}`;
  items.forEach((i) => { const l = shelves.get(shelf(i)) ?? []; l.push(i.value); shelves.set(shelf(i), l); });
  shelves.forEach((l) => l.sort((a, b) => a - b));
  items.forEach((i) => {
    const l = shelves.get(shelf(i))!;
    const k = i.value / l[l.length >> 1];
    if (k < ItemSchema.priceBand[0] || k > ItemSchema.priceBand[1]) out.push({ id: i.id, rule: 'harga', note: `${k.toFixed(2)}x nilai tengah ${i.category} T${i.tier}` });
  });
  const main = (i: ItemDef): number => i.damage ?? i.armor ?? i.shieldHp ?? i.mountHp ?? i.bannerPower ?? 0;
  const families = new Map<string, ItemDef[]>();
  items.forEach((i) => { const f = familyOf(i); families.set(f, [...(families.get(f) ?? []), i]); });
  families.forEach((l) => {
    l.sort((a, b) => a.tier - b.tier);
    l.forEach((i, n) => { const low = l.slice(0, n).find((x) => x.tier < i.tier && (main(x) >= main(i) || x.value >= i.value)); if (low) out.push({ id: i.id, rule: 'jenjang', note: `tidak lebih baik dari ${low.id}` }); });
  });
  return out;
}

export const TroopTreeSchema = {
  /** Every people needs a levy that climbs to these peaks. */
  commonPeak: 5, noblePeak: 6, branches: ['infantry', 'archer', 'cavalry'] as const,
  check(troops: readonly TroopDef[], cultures: readonly CultureId[]): Fault[] {
    const out: Fault[] = [];
    const by = new Map(troops.map((t) => [t.id, t]));
    const bad = (id: string, rule: string, note: string): void => { out.push({ id, rule, note }); };
    troops.forEach((t) => {
      if (!cultures.includes(t.culture)) bad(t.id, 'cultureId', t.culture);
      if (t.tier < 0 || t.tier > 6) bad(t.id, 'tier', String(t.tier));
      if (!(t.hp > 0) || !(t.damage > 0) || t.armor < 0) bad(t.id, 'stats', 'hp/damage/armor');
      t.upgradeTo.forEach((u) => { const n = by.get(u); if (!n) bad(t.id, 'jalur', `${u} tidak ada`); else if (n.tier <= t.tier) bad(t.id, 'jalur', `${u} tidak naik tier`); });
    });
    cultures.forEach((c) => {
      const walk = (from: TroopDef[]): Set<TroopDef> => { const seen = new Set<TroopDef>(); const go = (t?: TroopDef): void => { if (t && !seen.has(t)) { seen.add(t); t.upgradeTo.forEach((u) => go(by.get(u))); } }; from.forEach(go); return seen; };
      const own = troops.filter((t) => t.culture === c);
      const peak = (roots: TroopDef[], goal: number, name: string): Set<TroopDef> => {
        const tree = walk(roots);
        if (!roots.length) bad(c, 'pohon', `${name} tidak punya akar`);
        tree.forEach((t) => { if (!t.upgradeTo.length && t.tier < goal) bad(t.id, 'pohon', `${name} putus di T${t.tier}, seharusnya T${goal}`); });
        return tree;
      };
      const common = peak(own.filter((t) => t.branch === 'common' && t.tier === 1), this.commonPeak, 'reguler');
      const noble = own.filter((t) => t.branch === 'noble');
      const low = Math.min(...noble.map((t) => t.tier));
      peak(noble.filter((t) => t.tier === low), this.noblePeak, 'bangsawan');
      this.branches.forEach((r) => { if (![...common].some((t) => t.tier === this.commonPeak && t.role === r)) bad(c, 'cabang', `tidak ada ${r} di puncak reguler`); });
    });
    return out;
  },
};
