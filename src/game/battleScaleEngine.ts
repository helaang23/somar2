/**
 * How many of an army stand on the field at once, who they are, and when the rest arrive.
 * Pure rules: the 3D battle, the checks and the interface all read the same numbers.
 */
import type { ActiveBattleSetup, HostParty, PartyTroopStack, SpawnPriority, TroopDef, WaveRule } from '../data/types';
import { TROOPS } from '../data/troops';
import { calculateUnitPower } from './combatMath';

export const BATTLE_SIZES = [100, 200, 300, 500, 750, 1000] as const;
/** Men and horses together; nothing may push the scene past it. */
export const MAX_TOTAL_ACTORS = 2048;
/** A side calls its next men once fewer than this share of its places are filled. */
export const WAVE_AT = 0.55;
export type Camp = 'ally' | 'enemy';

/** One named place in the queue: which man, and whose. */
export interface ReserveMan { def: TroopDef; host: string; own: boolean; power: number; yaw?: number }

/** Phones carry fewer; a manual choice is kept but never above what a phone can hold. */
export const defaultBattleSize = (mobile: boolean): number => (mobile ? 140 : 300);

/** Field places split strictly by the size of each host. */
export function allocate(friendly: number, enemy: number, size: number): Record<Camp, number> {
  const total = friendly + enemy;
  if (total <= size) return { ally: friendly, enemy };
  if (!friendly || !enemy) return { ally: Math.min(friendly, size), enemy: Math.min(enemy, size) };
  const ally = Math.min(friendly, size - 1, Math.max(1, Math.round(size * (friendly / total))));
  return { ally, enemy: Math.min(enemy, size - ally) };
}

export function hostsOf(setup: ActiveBattleSetup): Record<Camp, HostParty[]> {
  const allies = setup.allyHosts ?? (setup.allyTroops?.length ? [{ id: 'allies', name: '', troops: setup.allyTroops }] : []);
  return { ally: [{ id: 'player', name: '', troops: setup.playerTroops }, ...allies], enemy: setup.enemyHosts ?? [{ id: setup.partyId ?? 'enemy', name: setup.enemyName, troops: setup.enemyTroops }] };
}

/** Lists every fit soldier of every host. The wounded stay with the baggage. */
export function muster(hosts: HostParty[]): ReserveMan[] {
  const power = new Map<string, number>();
  return hosts.flatMap((h) => h.troops.flatMap((s) => {
    const def = TROOPS[s.troopId];
    if (!def) return [];
    if (!power.has(def.id)) power.set(def.id, calculateUnitPower(def));
    return Array.from({ length: Math.max(0, s.count - s.wounded) }, () => ({ def, host: h.id, own: h.id === 'player', power: power.get(def.id)!, yaw: h.yaw }));
  }));
}

/** Order of march. Every rule keeps each man; only his turn changes. */
export function orderReserve(men: ReserveMan[], rule: SpawnPriority): ReserveMan[] {
  // The same share of every kind in any stretch of the queue
  const even = (list: ReserveMan[]): ReserveMan[] => {
    const seen = new Map<string, number>();
    const total = new Map<string, number>();
    const key = (m: ReserveMan): string => `${m.host}|${m.def.id}`;
    list.forEach((m) => total.set(key(m), (total.get(key(m)) ?? 0) + 1));
    return list.map((m, i) => { const k = key(m); const n = seen.get(k) ?? 0; seen.set(k, n + 1); return { m, i, at: (n + 0.5) / total.get(k)! }; }).sort((a, b) => a.at - b.at || a.i - b.i).map((x) => x.m);
  };
  const spread = even(men);
  if (rule === 'proportional') return spread;
  if (rule === 'high') return spread.map((m, i) => ({ m, i })).sort((a, b) => b.m.def.tier - a.m.def.tier || a.i - b.i).map((x) => x.m);
  if (rule === 'low') return spread.map((m, i) => ({ m, i })).sort((a, b) => a.m.def.tier - b.m.def.tier || a.i - b.i).map((x) => x.m);
  // Balanced: an even mix that leans a little towards the better men
  const n = Math.max(1, spread.length);
  return spread.map((m, i) => ({ m, at: i / n - (m.def.tier - 3) * 0.04 })).sort((a, b) => a.at - b.at).map((x) => x.m);
}

export interface SideState { cap: number; queue: ReserveMan[]; reserve: number; waves: number; sent: number; total: number; closed: boolean }

/** Both queues, the caps, and the phase of the battle. */
export class WaveEngine {
  public readonly sides: Record<Camp, SideState>;
  public phase = 1;
  private readonly limit: number;
  private readonly actors: Record<Camp, number>;

  /** `lead` counts the hero, who always holds one friendly place. */
  constructor(ally: ReserveMan[], enemy: ReserveMan[], public readonly size: number, rule: WaveRule, priority: SpawnPriority, lead = 0) {
    const cap = allocate(ally.length + lead, enemy.length, size);
    this.limit = rule === 'unlimited' ? Infinity : rule;
    const side = (men: ReserveMan[], c: number): SideState => ({ cap: c, queue: orderReserve(men, priority), reserve: Math.max(0, men.length - c), waves: 0, sent: 0, total: men.length, closed: false });
    this.sides = { ally: side(ally, Math.max(0, cap.ally - lead)), enemy: side(enemy, cap.enemy) };
    const share = (cap.ally / Math.max(1, cap.ally + cap.enemy));
    this.actors = { ally: Math.floor(MAX_TOTAL_ACTORS * share), enemy: MAX_TOTAL_ACTORS - Math.floor(MAX_TOTAL_ACTORS * share) };
  }

  /** Takes up to `n` men, stopping where men plus horses would pass this side's share of the ceiling. */
  private take(camp: Camp, n: number, actorsNow: number): ReserveMan[] {
    const s = this.sides[camp];
    let room = this.actors[camp] - actorsNow;
    let k = 0;
    while (k < n && k < s.queue.length) {
      room -= s.queue[k].def.mounted ? 2 : 1;
      if (room < 0) break;
      k++;
    }
    s.sent += k;
    return s.queue.splice(0, k);
  }

  public open(camp: Camp): ReserveMan[] { return this.take(camp, this.sides[camp].cap, 0); }

  /** Next men for a side, or null while it still holds the field (or has nobody left to send). */
  public next(camp: Camp, living: number, actorsNow: number): ReserveMan[] | null {
    const s = this.sides[camp];
    if (!this.waiting(camp) || living >= s.cap * WAVE_AT) return null;
    const free = Math.max(0, s.cap - living);
    const chunk = this.limit === Infinity ? free : Math.min(free, Math.ceil(s.reserve / this.limit));
    const men = this.take(camp, Math.max(1, chunk), actorsNow);
    if (!men.length) return null;
    s.waves++;
    this.phase = Math.max(this.phase, 1 + s.waves);
    return men;
  }

  /** Men who can still come. Past the agreed number of waves the rest stay in camp, unhurt. */
  public waiting(camp: Camp): number { const s = this.sides[camp]; return s.closed || s.waves >= this.limit ? 0 : s.queue.length; }
  public power(camp: Camp): number { return this.waiting(camp) ? this.sides[camp].queue.reduce((v, m) => v + m.power, 0) : 0; }
  /** A broken host calls nobody else. */
  public close(camp: Camp): void { this.sides[camp].closed = true; }
}

/**
 * Where fresh men step onto the field: on the rim, near the road they came by, as far from the
 * enemy as that side allows and never within `keepOff` metres of the player.
 */
export function arrivalPoint(home: number, foes: readonly { x: number; z: number }[], radius: number, player: { x: number; z: number } | null, keepOff = 45): { x: number; z: number; yaw: number } {
  let best = { x: Math.sin(home) * radius, z: Math.cos(home) * radius, yaw: home + Math.PI };
  let top = -Infinity;
  for (let i = -5; i <= 5; i++) {
    const a = home + i * 0.24;
    const x = Math.sin(a) * radius;
    const z = Math.cos(a) * radius;
    let gap = radius * 2;
    for (const f of foes) gap = Math.min(gap, Math.hypot(f.x - x, f.z - z));
    const me = player ? Math.hypot(player.x - x, player.z - z) : Infinity;
    const score = Math.min(gap, 70) - Math.abs(i) * 1.6 - (me < keepOff ? (keepOff - me) * 4 : 0);
    if (score > top) { top = score; best = { x, z, yaw: a + Math.PI }; }
  }
  return best;
}

/** Half-width of the ground a battle needs: the usual field for a skirmish, far more for a thousand men. */
export const fieldHalf = (size: number): number => Math.round(Math.min(120, 65 + Math.max(0, size - 90) * 0.06));

/** Adds a man to a tally of stacks. */
export function tally(list: PartyTroopStack[], troopId: string, n = 1): void {
  const t = list.find((x) => x.troopId === troopId);
  if (t) t.count += n;
  else list.push({ troopId, count: n, wounded: 0 });
}
