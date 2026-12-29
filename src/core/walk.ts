import type { CampaignState, CultureId, Msg, SettlementDef, ActiveBattleSetup } from '../data/types';
import { TROOPS } from '../data/troops';
import { alleySetup, arenaSetup, cellmates, freeCaptive, gangSize, hireCost, tavernGuests } from './actions';
import { absDay, absHour } from './clock';
import { peopleOf } from './dialogue';
import { addMorale, allegiance, changeRelation, clamp, getPartyCapacity, getPartyCounts, grantSkillXp, heroById, townById } from './gameState';
import { err, inviteClan } from './kingdom';

/**
 * Places on foot. A district is a flat floor plan with solid boxes on it; the engine dresses it in stone and
 * timber, this file decides where anybody may stand, who is there and what they offer.
 */
export type District = 'gate' | 'market' | 'tavern' | 'keep' | 'dungeon' | 'arena' | 'smithy' | 'alley' | 'courtyard' | 'green';
export type WalkRole =
  | 'guard' | 'trader' | 'notable' | 'keeper' | 'broker' | 'captain' | 'gambler' | 'companion' | 'court' | 'steward' | 'jailer' | 'prisoner'
  | 'master' | 'fighter' | 'smith' | 'artisan' | 'boss' | 'thug' | 'ally' | 'smuggler' | 'folk' | 'groom' | 'shipwright';
export interface Spot { x: number; z: number; yaw: number }
export interface Box { x: number; z: number; w: number; d: number; /** Blocks sight as well as steps. */ tall?: boolean }
export interface Plan {
  id: District | 'ring';
  indoor: boolean;
  half: { x: number; z: number };
  boxes: Box[];
  spawn: Spot;
  doors: { to: District | 'leave'; x: number; z: number }[];
  spots: Partial<Record<SpotKind, Spot[]>>;
  /** Closed rounds walked by townsfolk or guards. */
  routes: { x: number; z: number }[][];
}
type SpotKind = 'post' | 'stall' | 'stand' | 'bar' | 'table' | 'court' | 'cell' | 'forge' | 'boss' | 'spar';
export interface Person {
  key: string;
  role: WalkRole;
  heroId?: string;
  spot: Spot;
  route?: number;
  seed: number;
  culture: CultureId;
  gender: 'male' | 'female';
  age: number;
}

const N = Math.PI;
const W = -Math.PI / 2;
const E = Math.PI / 2;
const at = (x: number, z: number, yaw = 0): Spot => ({ x, z, yaw });
const box = (x: number, z: number, w: number, d: number, tall = false): Box => ({ x, z, w, d, tall });

/** Bare floor for a scuffle between houses or walls. */
export const ringPlan = (): Plan => ({ id: 'ring', indoor: false, half: { x: 12, z: 18 }, boxes: [], spawn: at(0, 12, N), doors: [], spots: {}, routes: [] });

const HOME: Record<SettlementDef['type'], District> = { town: 'gate', port: 'gate', castle: 'courtyard', village: 'green' };
export function districtsOf(f: SettlementDef): District[] {
  if (f.type === 'village') return ['green'];
  if (f.type === 'castle') return ['courtyard', 'keep', 'dungeon'];
  return ['gate', 'market', 'tavern', 'keep', 'dungeon', 'arena', 'smithy', 'alley'];
}
export const homeDistrict = (f: SettlementDef): District => HOME[f.type];

/** Where the stairs of an indoor place lead back to. */
const outside = (f: SettlementDef): District => (f.type === 'castle' ? 'courtyard' : 'market');

export function planOf(id: District, f: SettlementDef): Plan {
  const base = { id, routes: [] as Plan['routes'] };
  switch (id) {
    case 'gate': return {
      ...base, indoor: false, half: { x: 11, z: 24 }, spawn: at(0, 19, N),
      boxes: [box(0, -4, 3.4, 3.4), box(-8.6, 9, 3, 2), box(8.8, 3, 2.6, 3.4), box(-9, -14, 2.4, 3), box(9.2, -13, 2.2, 2.2)],
      doors: [{ to: 'leave', x: 0, z: 23.2 }, { to: 'market', x: 0, z: -23.2 }, { to: 'smithy', x: 10.2, z: -6 }, { to: 'alley', x: -10.2, z: -6 }],
      spots: { post: [at(-3.4, 21, N * 0.9), at(3.4, 21, -N * 0.9), at(-3, -21, 0.3)], stand: [at(4.6, -1, W), at(-4.8, 3, E), at(6.4, 9, W), at(-6, -10, E)] },
      routes: [[{ x: -5, z: 15 }, { x: -5, z: -18 }, { x: 5, z: -18 }, { x: 5, z: 15 }], [{ x: 3.6, z: 12 }, { x: -3.6, z: 12 }, { x: -3.6, z: 0 }, { x: 3.6, z: 0 }]],
    };
    case 'market': return {
      ...base, indoor: false, half: { x: 19, z: 17 }, spawn: at(0, 13, N),
      boxes: [box(0, 0, 4.4, 4.4), ...[-11, 11].flatMap((x) => [-8, 0, 8].map((z) => box(x, z, 2, 3.6)))],
      doors: [{ to: 'gate', x: 0, z: 16.2 }, { to: 'keep', x: 0, z: -16.2 }, { to: 'tavern', x: -18.2, z: -4 }, { to: 'arena', x: 18.2, z: -4 }, { to: 'dungeon', x: 8, z: -16.2 }],
      spots: {
        post: [at(-2.6, -15, 0), at(2.6, -15, 0)], stall: [at(-12.8, -8, E), at(12.8, -8, W), at(-12.8, 0, E), at(12.8, 0, W), at(-12.8, 8, E), at(12.8, 8, W)],
        stand: [at(-4.4, -7, 0.4), at(4.6, -7, -0.4), at(-5, 5.4, 2.4), at(5, 5.4, -2.4), at(-6.4, -1, E), at(6.4, -1, W)],
      },
      routes: [[{ x: -8, z: 12 }, { x: -8, z: -12 }, { x: 8, z: -12 }, { x: 8, z: 12 }], [{ x: 16.2, z: 12 }, { x: 16.2, z: -12 }, { x: 15, z: -12 }, { x: 15, z: 12 }], [{ x: -3.4, z: 9.6 }, { x: 3.4, z: 9.6 }, { x: 3.4, z: 3.4 }, { x: -3.4, z: 3.4 }]],
    };
    case 'tavern': return {
      ...base, indoor: true, half: { x: 9, z: 7 }, spawn: at(0, 5.4, N),
      boxes: [box(-2, -5, 8, 1.1), box(-6, -0.6, 2, 2), box(5.6, 2.6, 2, 2), box(-5.4, 4.2, 2, 2), box(2.4, -0.8, 2, 2), box(8.1, -2.6, 1.8, 3.4)],
      doors: [{ to: 'market', x: 0, z: 6.3 }],
      spots: { bar: [at(-2, -6.1, 0)], table: [at(-6, 1, N), at(5.6, 0.9, 0), at(4.1, -1.4, W), at(-3.6, 4.4, W), at(7.4, 3.4, W * 1.2), at(-7.7, -1.2, E)], stand: [at(5.8, -4.6, -0.6), at(-8, -4.4, 0.8)] },
      routes: [[{ x: -3.6, z: 2 }, { x: 0.4, z: 2 }, { x: 0.4, z: -3 }, { x: -3.6, z: -3 }]],
    };
    case 'keep': return {
      ...base, indoor: true, half: { x: 9, z: 15 }, spawn: at(0, 12.4, N),
      boxes: [...[-10, -2.6, 4.8].flatMap((z) => [-5.58, 5.58].map((x) => box(x, z, 1.3, 1.3, true))), box(-7.56, 1, 1.3, 9), box(7.56, 1, 1.3, 9), box(0, -13.4, 1.7, 1.4, true)],
      doors: [{ to: outside(f), x: 0, z: 14.2 }],
      spots: { post: [at(-2.8, 13, N * 0.9), at(2.8, 13, -N * 0.9)], court: [at(0, -11.6, 0), at(-2.6, -9.4, 0.5), at(2.6, -9.4, -0.5), at(-3.2, -5.4, 0.9), at(3.2, -5.4, -0.9), at(-3.2, 2, E), at(3.2, 2, W), at(-3.2, 8, E)], stand: [at(3.4, 9.4, W)] },
      routes: [],
    };
    case 'dungeon': return {
      ...base, indoor: true, half: { x: 9, z: 12 }, spawn: at(0, 10.2, N),
      // Two aisles round a solid core; cells behind bars along both flanks
      boxes: [box(0, -0.6, 5, 13.2, true), ...[-1, 1].map((s) => box(s * 7.6, -2, 2.8, 18.4)), box(4.4, 10.8, 1.4, 1.4), box(-3.4, -10.9, 1.2, 1.2)],
      doors: [{ to: outside(f), x: 0, z: 11.2 }],
      spots: { post: [at(2.4, 9.4, -2.2)], cell: [at(-7.4, 3, E), at(7.4, -1, W), at(-7.4, -5, E), at(7.4, -9, W), at(7.4, 3.4, W), at(-7.4, -9, E)] },
      routes: [[{ x: -4.3, z: 7.6 }, { x: -4.3, z: -9 }, { x: 4.3, z: -9 }, { x: 4.3, z: 7.6 }], [{ x: 4.3, z: -8.4 }, { x: 4.3, z: 7 }, { x: -4.3, z: 7 }, { x: -4.3, z: -8.4 }]],
    };
    case 'arena': return {
      ...base, indoor: false, half: { x: 15, z: 14 }, spawn: at(0, 11, N),
      boxes: [box(-11.6, -9, 3, 1.4), box(11.6, -9, 3, 1.4), box(-8, 7, 0.9, 0.9), box(-10.6, 4, 0.9, 0.9), box(-8, 1, 0.9, 0.9)],
      doors: [{ to: 'market', x: 0, z: 13.2 }],
      spots: { stand: [at(3, 6, -0.5), at(12, 5, W), at(12, -2, W)], spar: [at(-1.1, -3.4, E), at(1.1, -3.4, W), at(6, -7, E), at(8.2, -7, W)], post: [at(-3, 12, N * 0.9)] },
      routes: [[{ x: 10, z: 10 }, { x: 10, z: 0 }, { x: 5, z: 0 }, { x: 5, z: 10 }]],
    };
    case 'smithy': return {
      ...base, indoor: false, half: { x: 11, z: 15 }, spawn: at(0, 12, N),
      boxes: [box(-7.6, -6, 4, 3), box(-4.2, -3.2, 1, 1), box(-8.8, 0.6, 1.2, 2.4), box(7.6, -4, 3, 4), box(8, 6, 2.6, 3)],
      doors: [{ to: 'gate', x: 0, z: 14.2 }],
      spots: { forge: [at(-4.4, -4.4, 0.4)], stand: [at(5.2, -4, W), at(5.4, 6, W), at(-5.6, 4, E)], post: [] },
      routes: [[{ x: -2.4, z: 9 }, { x: -2.4, z: -11 }, { x: 2.4, z: -11 }, { x: 2.4, z: 9 }]],
    };
    case 'alley': return {
      ...base, indoor: false, half: { x: f.type === 'port' ? 8 : 5.5, z: 17 }, spawn: at(0, 14, N),
      boxes: [box(-3.8, 6, 2, 2), box(3.9, 0, 1.8, 3), box(-3.7, -5, 2.2, 2), box(3.6, -10.4, 2, 1.8)],
      doors: [{ to: 'gate', x: 0, z: 16.2 }],
      spots: { boss: [at(0, -12.6, 0)], stand: [at(-1.8, -11.6, 0.3), at(1.6, -13.4, -0.3), at(3.2, 5, W), at(-3.8, -1, E)] },
      routes: [[{ x: 1, z: 12 }, { x: 1, z: -7 }, { x: -1, z: -7 }, { x: -1, z: 12 }]],
    };
    case 'courtyard': return {
      ...base, indoor: false, half: { x: 16, z: 16 }, spawn: at(0, 12.4, N),
      boxes: [box(5, 3, 2.4, 2.4), box(-12.6, -4, 4, 8), box(12.8, -7, 3.6, 5), box(11.4, 8, 3, 1.4), box(-9, 9, 0.9, 0.9), box(-11, 11, 0.9, 0.9)],
      doors: [{ to: 'leave', x: 0, z: 15.2 }, { to: 'keep', x: 0, z: -15.2 }, { to: 'dungeon', x: 7, z: -15.2 }],
      spots: { post: [at(-3, 14, N * 0.9), at(3, 14, -N * 0.9), at(-2.6, -14, 0), at(2.6, -14, 0)], stand: [at(9.6, 6.4, W), at(-9, -4, E), at(9.8, -6, W)], spar: [at(-6.4, 6, E), at(-4.2, 6, W)] },
      routes: [[{ x: -4, z: 11 }, { x: -4, z: -11 }, { x: 8, z: -11 }, { x: 8, z: 11 }]],
    };
    case 'green': return {
      ...base, indoor: false, half: { x: 20, z: 18 }, spawn: at(0, 15, N),
      boxes: [box(0, 0, 2.4, 2.4), box(-13, -7, 6, 5, true), box(12, -9, 6, 5, true), box(-14, 7, 5, 6, true), box(14, 6, 5, 5, true), box(6.4, -2, 2, 3.4), box(-5, -14, 7, 3)],
      doors: [{ to: 'leave', x: 0, z: 17.2 }],
      spots: { stand: [at(-3, -4, 0.5), at(3.4, -5, -0.4), at(-8.6, -3, E), at(8.6, 3, W), at(-9.6, 4, E)], stall: [at(8, -2, W)], post: [at(3.6, 13, -2.6)] },
      routes: [[{ x: -8, z: 12 }, { x: -8, z: 0 }, { x: 4, z: 3 }, { x: 6, z: 12 }], [{ x: 3, z: -8 }, { x: 3, z: 8 }, { x: -3, z: 8 }, { x: -3, z: -8 }]],
    };
  }
}

const GIRTH = 0.36;
/** True where no body fits: outside the walls or inside something solid. */
export function blocked(p: Plan, x: number, z: number, r = GIRTH): boolean {
  if (Math.abs(x) > p.half.x - r || Math.abs(z) > p.half.z - r) return true;
  return p.boxes.some((b) => Math.abs(x - b.x) < b.w / 2 + r && Math.abs(z - b.z) < b.d / 2 + r);
}
/** One step that slides along whatever it meets. */
export function slide(p: Plan, x: number, z: number, dx: number, dz: number): { x: number; z: number } {
  if (!blocked(p, x + dx, z + dz)) return { x: x + dx, z: z + dz };
  if (!blocked(p, x + dx, z)) return { x: x + dx, z };
  if (!blocked(p, x, z + dz)) return { x, z: z + dz };
  return { x, z };
}
/** Clear line between two people; only full-height masonry hides anybody. */
export function sees(p: Plan, ax: number, az: number, bx: number, bz: number): boolean {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.35);
  for (let i = 1; i < n; i++) {
    const x = ax + ((bx - ax) * i) / n;
    const z = az + ((bz - az) * i) / n;
    if (p.boxes.some((b) => b.tall && Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2)) return false;
  }
  return true;
}

/** Everybody to be met in a district today. The same day always shows the same faces. */
export function castOf(s: CampaignState, f: SettlementDef, id: District): Person[] {
  const plan = planOf(id, f);
  const used: Partial<Record<SpotKind, number>> = {};
  const out: Person[] = [];
  let salt = [...f.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) + absDay(s.clock) * 13 + id.charCodeAt(0) * 7919 + id.length * 104729;
  const next = (): number => (salt = (Math.imul(salt ^ (salt >>> 13), 1274126177) + 11) >>> 0);
  const add = (role: WalkRole, kind: SpotKind, heroId?: string): boolean => {
    const i = used[kind] ?? 0;
    const spot = plan.spots[kind]?.[i];
    if (!spot) return false;
    used[kind] = i + 1;
    const h = heroById(s, heroId);
    const seed = h?.seed ?? next();
    const man = ['guard', 'thug', 'boss', 'smith', 'jailer', 'fighter', 'master'].includes(role) ? seed % 9 !== 0 : seed % 2 === 0;
    out.push({ key: heroId ?? `${role}${i}${kind}`, role, heroId, spot, seed, culture: h?.culture ?? f.originalCulture, gender: h?.gender ?? (man ? 'male' : 'female'), age: h?.age ?? 22 + (seed % 34) });
    return true;
  };
  const guards = (n: number): void => { for (let i = 0; i < n; i++) add('guard', 'post'); };
  const walkers = (role: WalkRole): void => plan.routes.forEach((r, i) => {
    const seed = next();
    out.push({ key: `${role}r${i}`, role, spot: at(r[0].x, r[0].z), route: i, seed, culture: f.originalCulture, gender: seed % 2 ? 'female' : 'male', age: 18 + (seed % 40) });
  });
  const notables = f.notables.filter((n) => heroById(s, n.id));
  const mine = s.alleys.includes(f.id);
  switch (id) {
    case 'gate': guards(3); add('groom', 'stand'); add('folk', 'stand'); walkers('folk'); break;
    case 'market': guards(2); add('trader', 'stall'); add('trader', 'stall'); add('trader', 'stall'); notables.slice(0, 6).forEach((n) => add('notable', 'stand', n.id)); walkers('folk'); break;
    case 'tavern':
      add('keeper', 'bar'); add('captain', 'stand'); add('broker', 'stand'); add('gambler', 'table');
      tavernGuests(s, f).slice(0, 4).forEach((c) => add('companion', 'table', c.id));
      walkers('folk'); break;
    case 'keep': {
      guards(2);
      const court = peopleOf(s, f).sort((a, b) => Number(b.role === 'ruler') - Number(a.role === 'ruler'));
      const spouse = f.ownerClanId === 'player' ? heroById(s, s.hero.spouseId) : undefined;
      [...(spouse ? [spouse] : []), ...court].slice(0, 8).forEach((h) => add('court', 'court', h.id));
      add('steward', 'stand'); break;
    }
    case 'dungeon':
      add('jailer', 'post');
      [...cellmates(s, f), ...(f.ownerClanId === 'player' ? s.heroes.filter((h) => h.captiveOf === 'player') : [])].slice(0, 6).forEach((h) => add('prisoner', 'cell', h.id));
      walkers('guard'); break;
    case 'arena': add('master', 'stand'); add('fighter', 'spar'); add('fighter', 'spar'); add('fighter', 'spar'); add('fighter', 'spar'); guards(1); add('folk', 'stand'); walkers('folk'); break;
    case 'smithy': add('smith', 'forge'); add('artisan', 'stand'); if (f.shipyardLevel > 0) add('shipwright', 'stand'); walkers('folk'); break;
    case 'alley': add(mine ? 'ally' : 'boss', 'boss'); if (!mine) { add('thug', 'stand'); add('thug', 'stand'); } add('smuggler', 'stand'); walkers('folk'); break;
    case 'courtyard': guards(4); add('trader', 'stand'); add('groom', 'stand'); add('smith', 'stand'); add('fighter', 'spar'); add('fighter', 'spar'); walkers('folk'); break;
    case 'green': notables.slice(0, 5).forEach((n) => add('notable', 'stand', n.id)); add('trader', 'stall'); add('folk', 'post'); walkers('folk'); break;
  }
  return out;
}

// ---- What strangers offer ------------------------------------------------------------------

export interface MercOffer { troopId: string; count: number; each: number }
/** A free company in the tavern: seasoned men, dear, a different handful every few days. */
export function mercOffer(s: CampaignState, f: SettlementDef): MercOffer | null {
  const week = Math.floor(absDay(s.clock) / 5);
  if ((s.mercWeek ?? {})[f.id] === week) return null;
  const pool = Object.values(TROOPS).filter((x) => x.culture === f.originalCulture && (x.tier === 3 || x.tier === 4)).sort((a, b) => a.id.localeCompare(b.id));
  if (!pool.length) return null;
  const n = week * 7 + f.id.length * 3 + f.id.charCodeAt(f.id.length - 1);
  const t = pool[n % pool.length];
  return { troopId: t.id, count: 3 + (n % 5), each: Math.round(hireCost(t.id) * 1.7) };
}
export function hireMercs(s: CampaignState, id: string, want: number): Msg | null {
  const f = townById(s, id)!;
  const o = mercOffer(s, f);
  if (!o) return err('noMercs');
  const room = getPartyCapacity(s) - getPartyCounts(s.troops).total - 1;
  const n = Math.min(want, o.count, room);
  if (n < 1) return err('partyFull');
  if (s.hero.gold < n * o.each) return err('needGold', { n: n * o.each });
  s.hero.gold -= n * o.each;
  const e = s.troops.find((x) => x.troopId === o.troopId);
  if (e) e.count += n;
  else s.troops.push({ troopId: o.troopId, count: n, wounded: 0, xp: 0 });
  s.mercWeek = { ...s.mercWeek, [f.id]: Math.floor(absDay(s.clock) / 5) };
  return { k: 'ok.mercs', p: { n, who: `@troop.${o.troopId}` } };
}
/** A round for the house: spirits up, once a day. */
export const ROUND_COST = 20;
export function buyRound(s: CampaignState): Msg | null {
  if (s.roundDay === absDay(s.clock)) return err('roundDone');
  if (s.hero.gold < ROUND_COST) return err('needGold', { n: ROUND_COST });
  s.hero.gold -= ROUND_COST;
  s.roundDay = absDay(s.clock);
  addMorale(s, 'why.round', 4, 3);
  grantSkillXp(s, 'charm', 15);
  return { k: 'ok.round' };
}
/** Words through the bars, once a day for each prisoner. */
export function visitPrisoner(s: CampaignState, heroId: string, how: 'comfort' | 'taunt'): Msg | null {
  const h = heroById(s, heroId);
  if (!h) return null;
  if (h.visitedDay === absDay(s.clock)) return err('visited', { name: h.name });
  h.visitedDay = absDay(s.clock);
  if (how === 'comfort') { changeRelation(s, h.id, 3); grantSkillXp(s, 'charm', 20); return { k: 'ok.comfort', p: { name: h.name } }; }
  changeRelation(s, h.id, -6);
  grantSkillXp(s, 'roguery', 20);
  return { k: 'ok.taunt', p: { name: h.name } };
}
export function letGo(s: CampaignState, heroId: string): Msg | null {
  freeCaptive(s, heroId, 18);
  return null;
}
/** A ruler may offer a captive lord a better banner. */
export function turnPrisoner(s: CampaignState, heroId: string): Msg | null {
  const h = heroById(s, heroId);
  if (!h) return null;
  if (h.visitedDay === absDay(s.clock)) return err('visited', { name: h.name });
  const c = s.nobleClans.find((x) => x.id === h.clanId);
  const r = c ? inviteClan(s, c.id, 0) : err('defectRefused', { clan: h.name });
  h.visitedDay = absDay(s.clock);
  if (!r) freeCaptive(s, heroId, 10);
  return r;
}
/** Captives belong to whoever holds the walls: the hero may open the door only in his own house or his realm's. */
export const holdsKeys = (s: CampaignState, f: SettlementDef): boolean => f.ownerClanId === 'player' || (s.service.kind === 'ruler' && allegiance(s) === f.ownerKingdom);

/** How quickly a guard is sure of what he saw: 1 is an ordinary clumsy visitor. */
export const noticePace = (s: CampaignState, f: SettlementDef): number =>
  clamp(1.35 + f.security * 0.004 - s.hero.skills.roguery.level * 0.004 - (s.hero.activeLoadout === 'stealth' ? 0.3 : 0), 0.45, 1.8);
export function prisonSetup(s: CampaignState, f: SettlementDef): ActiveBattleSetup {
  const c = f.originalCulture;
  return { ...arenaSetup(s, 0, f.id), title: { k: 'battle.prison', p: { place: f.name } }, enemyName: '@crime.watch', ground: 'yard', enemyTroops: [{ troopId: `${c}_t2_foot`, count: f.type === 'castle' ? 3 : 4, wounded: 0 }] };
}
export { alleySetup, gangSize };
