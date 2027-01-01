import { FOOD_IDS, GEAR, ITEMS, WARES, WORKSHOP_TYPES } from '../data/items';
import { hashSeed } from '../three/faceDna';
import type { CampaignState, CultureId, InventoryItem, ItemDef, SettlementDef } from '../data/types';
import { partyPerk } from './perks';

export const findItem = (state: Pick<CampaignState, 'customItems'>) => (id: string): ItemDef | undefined => ITEMS[id] ?? state.customItems[id];

let uidCounter = 0;
export const newUid = (): string => `it_${Date.now().toString(36)}_${(uidCounter++).toString(36)}`;

/** Goods stack; each piece of gear keeps its own instance id. */
export const stacks = (it: ItemDef | undefined): boolean => it?.category === 'goods' || it?.category === 'material';

export function addItem(inv: InventoryItem[], id: string, count: number, def: ItemDef | undefined): InventoryItem[] {
  if (count <= 0) return inv;
  if (stacks(def)) {
    const i = inv.findIndex((x) => x.itemId === id);
    if (i >= 0) return inv.map((x, k) => (k === i ? { ...x, count: x.count + count } : x));
    return [...inv, { uid: newUid(), itemId: id, count }];
  }
  return [...inv, ...Array.from({ length: count }, () => ({ uid: newUid(), itemId: id, count: 1 }))];
}
export function removeUid(inv: InventoryItem[], uid: string, count = 1): InventoryItem[] {
  return inv.flatMap((x) => (x.uid !== uid ? [x] : x.count > count ? [{ ...x, count: x.count - count }] : []));
}
export const countOf = (inv: InventoryItem[], id: string): number => inv.reduce((s, x) => s + (x.itemId === id ? x.count : 0), 0);
export function removeItem(inv: InventoryItem[], id: string, count: number): InventoryItem[] {
  let left = count;
  return inv.flatMap((x) => {
    if (x.itemId !== id || left <= 0) return [x];
    const take = Math.min(left, x.count);
    left -= take;
    return x.count > take ? [{ ...x, count: x.count - take }] : [];
  });
}

const RACK: Record<string, number> = { village: 8, castle: 44, town: 72, port: 64 };
const pools = new Map<string, ItemDef[]>();
/** What smiths of this place could sell at all: foreign finery only in rich cities, never the crown's own best. */
function pool(s: SettlementDef): ItemDef[] {
  const cap = s.type === 'village' ? 1 : s.type === 'castle' ? 4 : s.prosperity > 4800 ? 6 : 5;
  const key = `${s.originalCulture}:${cap}`;
  let p = pools.get(key);
  if (!p) { p = GEAR.filter((it) => it.tier <= cap && it.value > 0 && (!it.culture || it.culture === (s.originalCulture as CultureId) || it.tier <= 2)); pools.set(key, p); }
  return p;
}
/** The rack of one shop: a fixed draw that turns over by a third each week, so towns differ and return visits pay. */
export function rackOf(s: SettlementDef, week: number): string[] {
  const p = pool(s);
  const size = RACK[s.type];
  const out = new Set<string>();
  for (let slot = 0; slot < size && p.length; slot++) {
    const turn = Math.floor((week + (slot % 3)) / 3);
    out.add(p[hashSeed(`${s.id}|${slot}|${turn}`) % p.length].id);
  }
  return [...out];
}
const VILLAGE_BASICS = ['good_grain', 'good_fish', 'good_meat', 'good_cheese', 'good_hides', 'good_timber'];
/** What supply settles at when nothing disturbs it. */
export function targetStock(s: SettlementDef, it: ItemDef): number {
  if (!stacks(it)) return it.tier <= 2 ? 3 : it.tier <= 4 ? 2 : 1;
  const local = s.localGoods.includes(it.id);
  if (s.type === 'village' && !local && !VILLAGE_BASICS.includes(it.id)) return 0;
  const size = Math.max(0.5, s.prosperity / 3000);
  const raided = (s.raidedHours ?? 0) > 0 ? 0.15 : 1;
  return Math.round((local ? 42 : s.type === 'village' ? (it.id === 'good_grain' ? 10 : 2) : 12) * Math.min(1.6, size) * raided);
}

const farms = new WeakMap<SettlementDef[], Map<string, SettlementDef[]>>();
/** Villages by the walls that shelter them; built once per copy of the world. */
export function villagesOf(settlements: SettlementDef[], id: string): SettlementDef[] {
  let m = farms.get(settlements);
  if (!m) {
    m = new Map();
    for (const v of settlements) if (v.parentSettlementId) { const l = m.get(v.parentSettlementId); if (l) l.push(v); else m.set(v.parentSettlementId, [v]); }
    farms.set(settlements, m);
  }
  return m.get(id) ?? [];
}

/** Villages, workshops, wars and sieges push what a market can hold up or down, within bounds. */
export function supplyFactor(state: Pick<CampaignState, 'settlements' | 'kingdoms' | 'workshops'>, s: SettlementDef, it: ItemDef): number {
  if (!stacks(it) || s.type === 'village') return 1;
  let k = 1;
  villagesOf(state.settlements, s.id).forEach((v) => { if (v.localGoods.includes(it.id)) k += (v.raidedHours ?? 0) > 0 ? -0.2 : 0.2 * Math.min(1.5, v.prosperity / 500); });
  const mills = state.workshops.filter((w) => w.settlementId === s.id && w.rawMaterial === it.id).length;
  k -= mills * 0.22;
  const wars = state.kingdoms.find((x) => x.id === s.ownerKingdom)?.atWarWith.length ?? 0;
  if (!s.localGoods.includes(it.id)) k -= Math.min(0.24, wars * 0.08);
  if (s.siege) k *= 0.3;
  return Math.max(0.15, Math.min(1.8, k));
}

export function seedMarket(settlements: SettlementDef[], rnd: () => number): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  settlements.forEach((s) => {
    const m: Record<string, number> = {};
    WARES.forEach((it) => { const n = Math.round(targetStock(s, it) * (0.7 + rnd() * 0.6)); if (n > 0) m[it.id] = n; });
    rackOf(s, 0).forEach((id) => { m[id] = targetStock(s, ITEMS[id]); });
    out[s.id] = m;
  });
  return out;
}

/** Stock drifts back towards supply; distant shocks fade over about a week. */
export function tickMarket(state: CampaignState, rnd: () => number): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  const day = (state.clock.year * 4 + state.clock.season) * 21 + state.clock.day;
  const turn = day % 7 === 0;
  state.settlements.forEach((s) => {
    const old = state.market[s.id] ?? {};
    const m: Record<string, number> = {};
    WARES.forEach((it) => {
      const goal = targetStock(s, it) * supplyFactor(state, s, it);
      const cur = old[it.id] ?? 0;
      const next = Math.max(0, Math.round(cur + (goal - cur) * 0.16 + (rnd() - 0.5) * goal * 0.16));
      if (next > 0) m[it.id] = next;
    });
    if (turn) rackOf(s, day / 7).forEach((id) => { m[id] = Math.max(old[id] ?? 0, targetStock(s, ITEMS[id])); });
    else for (const id in old) if (!stacks(ITEMS[id]) && ITEMS[id]) m[id] = old[id];
    out[s.id] = m;
  });
  return out;
}

/** Scarcity raises price, glut lowers it. `extra` prices the n-th unit of one deal. */
export function priceFactor(state: Pick<CampaignState, 'market'>, s: SettlementDef, it: ItemDef, extra = 0): number {
  if (!stacks(it)) return 1;
  // Goods this town does not make are wanted at a premium
  const wanted = s.localGoods.includes(it.id) ? 0.72 : 1.12;
  const normal = Math.max(3, s.localGoods.includes(it.id) ? targetStock(s, it) : 12 * Math.max(0.5, s.prosperity / 3000));
  const stock = Math.max(0, (state.market[s.id]?.[it.id] ?? 0) + extra);
  return wanted * Math.max(0.5, Math.min(2.3, Math.pow((normal + 3) / (stock + 3), 0.42)));
}

export function tradeSpread(state: CampaignState): number {
  const perk = partyPerk(state);
  const base = 0.24 - state.hero.skills.trade.level * 0.0006 - perk('trade_spread') + (state.hero.culture === 'qazari' ? -0.024 : 0);
  return Math.max(0.03, base * (1 + perk('trade_pen')) * (1 - perk('trade_bonus')));
}
export const buyPrice = (state: CampaignState, s: SettlementDef, it: ItemDef): number =>
  Math.max(1, Math.round(it.value * priceFactor(state, s, it) * (1 + tradeSpread(state) * 0.5)));
export const sellPrice = (state: CampaignState, s: SettlementDef | null, it: ItemDef): number =>
  s ? Math.max(1, Math.round(it.value * priceFactor(state, s, it, 1) * (1 - tradeSpread(state)) * (stacks(it) ? 1 : 0.32))) : 0;

const means = new WeakMap<object, Map<string, number>>();
/** Where a good is dear or cheap compared with the average of known markets. */
export function profitHint(state: CampaignState, s: SettlementDef, it: ItemDef): number {
  let m = means.get(state.market);
  if (!m) means.set(state.market, (m = new Map()));
  let mean = m.get(it.id);
  if (mean === undefined) {
    let v = 0; let n = 0;
    for (const x of state.settlements) if (x.type !== 'village') { v += priceFactor(state, x, it); n++; }
    m.set(it.id, (mean = v / Math.max(1, n)));
  }
  return priceFactor(state, s, it) / mean - 1;
}

export const isFood = (id: string): boolean => (FOOD_IDS as readonly string[]).includes(id);
export const foodUnits = (inv: InventoryItem[]): number => inv.reduce((s, x) => s + (isFood(x.itemId) ? x.count : 0), 0);
export const foodKinds = (inv: InventoryItem[]): string[] => FOOD_IDS.filter((f) => countOf(inv, f) > 0);
export const cargoWeight = (state: CampaignState): number => state.inventory.reduce((s, x) => s + (findItem(state)(x.itemId)?.weight ?? 0) * x.count, 0);

const SHOOTS: string[] = ['bow', 'crossbow', 'sling', 'javelin', 'throwing_axe', 'throwing_knife', 'stones'];
const PART_OF: Record<string, (it: ItemDef) => boolean> = {
  '@melee': (it) => it.category === 'weapon' && !SHOOTS.includes(it.weaponKind ?? ''), '@armor': (it) => ['head', 'body', 'cape', 'hands', 'legs'].includes(it.category), '@ranged': (it) => it.category === 'weapon' && SHOOTS.includes(it.weaponKind ?? ''), '@shield': (it) => it.category === 'shield',
};
/** The hero's shops eat their raw goods off the local stalls and put their work back on them. */
export function workshopDay(state: CampaignState): void {
  state.workshops.forEach((w, i) => {
    const spec = WORKSHOP_TYPES.find((x) => x.type === w.type);
    const f = state.settlements.find((x) => x.id === w.settlementId);
    const m = state.market[w.settlementId];
    if (!spec || !f || !m || f.siege) return;
    const day = (state.clock.year * 4 + state.clock.season) * 21 + state.clock.day;
    const eat = Math.min(4, m[spec.raw] ?? 0);
    if (!eat) return;
    m[spec.raw] = m[spec.raw]! - eat;
    const make = spec.out[(day + i) % spec.out.length];
    if (!make.startsWith('@')) { m[make] = (m[make] ?? 0) + Math.max(1, Math.round(eat * 0.75)); return; }
    // A finer town asks for finer work: tiers one to five
    const tier = 1 + Math.min(4, Math.floor((f.prosperity / 7000) * 3 + (hashSeed(`${w.id}${day}`) % 3)));
    const pool = GEAR.filter((it) => it.tier === tier && PART_OF[make](it));
    if (pool.length) { const it = pool[hashSeed(`${w.id}|${day}`) % pool.length]; m[it.id] = (m[it.id] ?? 0) + 1; }
  });
}
