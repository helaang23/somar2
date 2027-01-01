/** Pure battlefield tactics: where men stand, what a formation is worth, and how a commander thinks. */
import type { CampaignRules, FormationType, OrderType, SkillId, SquadGroup } from '../data/types';
import { AI_SKILL, type FighterProfile } from './combatMath';

export type Squad = Exclude<SquadGroup, 'all'>;
export const SQUADS: Squad[] = ['infantry', 'archers', 'cavalry', 'horse_archers', 'skirmishers', 'guard', 'left', 'right'];

export interface SquadState {
  order: OrderType;
  formation: FormationType;
  /** Anchor the formation is built around, and the way it faces. */
  x: number;
  z: number;
  yaw: number;
  holdFire: boolean;
  /** Front in metres drawn by the commander; unset lets the formation choose. */
  width?: number;
  /** The enemy pointed out by a `focus` order. */
  mark?: Mark | null;
  /** Which way round a `flank` order goes: 1 = the enemy's left as we see it. */
  wing?: 1 | -1;
}
export interface Mark { x: number; z: number; alive: boolean }

/** Orders under which every man picks his own fight instead of keeping his place. */
export const fightsFreely = (o: OrderType): boolean => o === 'charge' || o === 'focus';

/** Extra distance a man under `focus` imagines to anyone who does not stand near the marked enemy. */
export const strayCost = (mark: Mark | null | undefined, x: number, z: number): number => (mark && Math.hypot(x - mark.x, z - mark.z) > 9 ? 30 : 0);

/** Place in the ring around a guarded man; `ring` keeps several divisions from standing in one another. */
export function guardOffset(i: number, n: number, mounted: boolean, ring: number): { side: number; ahead: number } {
  const o = slotOffset('circle', i, n, mounted);
  const r = Math.max(0.01, Math.hypot(o.side, o.ahead));
  const k = (Math.max(3.2, r) + ring * 2.6) / r;
  return { side: o.side * k, ahead: o.ahead * k };
}

/** Where a flanking division heads next, and whether it stands beside the enemy and may go in. */
export function flankStep(from: { x: number; z: number }, foe: { x: number; z: number }, facing: number, wing: 1 | -1, half: number): { x: number; z: number; ready: boolean } {
  const wide = Math.min(30, half * 0.5);
  const keep = (v: number): number => Math.max(-half + 6, Math.min(half - 6, v));
  const side = slotAt({ x: foe.x, z: foe.z, yaw: facing }, { side: wing * wide, ahead: 0 });
  const x = keep(side.x);
  const z = keep(side.z);
  return { x, z, ready: Math.hypot(x - from.x, z - from.z) < 9 };
}

export interface FormationRule {
  /** March pace against a free run. */
  pace: number;
  /** Extra chance to stop a blow seen coming. */
  guard: number;
  /** Chance that a raised shield stops a missile from the front. */
  cover: number;
  /** Faces outward from its centre. */
  outward: boolean;
  /** Bonus weight of a mounted charge. */
  shock: number;
}
export const FORMATION_RULES: Record<FormationType, FormationRule> = {
  line: { pace: 0.8, guard: 0, cover: 0.45, outward: false, shock: 0 },
  shield_wall: { pace: 0.45, guard: 0.16, cover: 0.9, outward: false, shock: 0 },
  loose: { pace: 0.92, guard: -0.05, cover: 0.35, outward: false, shock: 0 },
  circle: { pace: 0.4, guard: 0.1, cover: 0.75, outward: true, shock: 0 },
  square: { pace: 0.45, guard: 0.1, cover: 0.7, outward: true, shock: 0 },
  skein: { pace: 0.95, guard: 0, cover: 0.3, outward: false, shock: 0.25 },
  column: { pace: 1, guard: -0.05, cover: 0.35, outward: false, shock: 0.05 },
  scatter: { pace: 1, guard: -0.08, cover: 0.3, outward: false, shock: 0 },
};

/** Place of man `i` of `n`: metres to the right of the anchor and forward of it. */
export function slotOffset(form: FormationType, i: number, n: number, mounted: boolean, front?: number): { side: number; ahead: number } {
  const k = mounted ? 1.9 : 1;
  const rows = (width: number, gap: number, depth: number): { side: number; ahead: number } => {
    const w = Math.max(1, Math.min(front ? Math.max(2, Math.round(front / (gap * k)) + 1) : width, n));
    const row = Math.floor(i / w);
    const inRow = Math.min(w, n - row * w);
    return { side: ((i % w) - (inRow - 1) / 2) * gap * k, ahead: -row * depth * k };
  };
  switch (form) {
    case 'shield_wall': return rows(Math.max(6, Math.min(60, Math.ceil(n / 3))), 0.85, 1.1);
    case 'loose': return rows(Math.max(6, Math.min(26, Math.ceil(n / 2))), 3, 3);
    case 'column': return rows(Math.max(3, Math.round(n / 24)), 1.3, 1.7);
    case 'scatter': {
      const a = i * 2.399963;
      const r = 2.6 * Math.sqrt(i) * k;
      return { side: Math.cos(a) * r, ahead: Math.sin(a) * r };
    }
    case 'circle': {
      // Big hosts stand in several rings, the outermost facing the enemy
      const rings = Math.max(1, Math.ceil(n / 60));
      const per = Math.max(1, Math.ceil(n / rings));
      const r = Math.max(1.4, (per * 1.05 * k) / (Math.PI * 2)) - Math.floor(i / per) * 1.3;
      const a = ((i % per) / per) * Math.PI * 2;
      return { side: Math.sin(a) * r, ahead: Math.cos(a) * r };
    }
    case 'square': {
      const rings = Math.max(1, Math.ceil(n / 60));
      const per = Math.max(1, Math.ceil(n / rings));
      const s = Math.max(2, (per * 1.1 * k) / 4) - Math.floor(i / per) * 2.6;
      const p = ((i % per) / per) * 4;
      const f = (p % 1) * s - s / 2;
      return p < 1 ? { side: f, ahead: s / 2 } : p < 2 ? { side: s / 2, ahead: -f } : p < 3 ? { side: -f, ahead: -s / 2 } : { side: -s / 2, ahead: f };
    }
    case 'skein': {
      // One rider at the point, one more on each side per rank
      const row = Math.floor(Math.sqrt(i));
      const at = i - row * row;
      return { side: (at - row) * 1.25 * k, ahead: -row * 1.5 * k };
    }
    default: return rows(Math.max(8, Math.min(44, Math.ceil(n / 2))), 1.45, 1.8);
  }
}

/** World place of an offset around an anchor facing `yaw` (0 = +Z, the character's right is −X). */
export function slotAt(s: Pick<SquadState, 'x' | 'z' | 'yaw'>, o: { side: number; ahead: number }): { x: number; z: number } {
  const sin = Math.sin(s.yaw);
  const cos = Math.cos(s.yaw);
  return { x: s.x + sin * o.ahead - cos * o.side, z: s.z + cos * o.ahead + sin * o.side };
}

export interface FieldView {
  /** Gap between the two hosts, metres. */
  gap: number;
  foePower: number;
  myPower: number;
  foeArchers: number;
  foeCount: number;
  myArchers: number;
  myShields: number;
  myCount: number;
}

/** What an AI commander tells one squad. Better commanders use cover, hold high value men back and flank. */
export function commanderPlan(squad: Squad, v: FieldView, ai: CampaignRules['combatAI'], defending: boolean): Pick<SquadState, 'order' | 'formation'> & { flank: boolean } {
  const skill = AI_SKILL[ai];
  const shotAt = v.foeCount > 0 && v.foeArchers / v.foeCount > 0.28;
  if (squad === 'archers') return { order: v.gap < 9 ? 'charge' : v.gap > 30 && !defending ? 'advance' : 'stop', formation: skill.flank > 0 ? 'loose' : 'line', flank: false };
  if (squad === 'horse_archers') return { order: 'charge', formation: 'loose', flank: false };
  // Javelins open the fight in loose order, then make way for the line
  if (squad === 'skirmishers') return { order: v.gap < 10 ? 'charge' : defending ? 'stop' : 'advance', formation: skill.flank > 0 ? 'loose' : 'line', flank: false };
  if (squad === 'cavalry') {
    // Horse waits until the lines meet, then goes round the side
    const wait = skill.flank > 0.3 && v.gap > 20 && v.myCount > 12;
    return { order: wait ? 'stop' : 'charge', formation: 'skein', flank: skill.flank > 0 };
  }
  if (defending) return { order: v.gap < 8 ? 'charge' : 'stop', formation: shotAt && skill.flank > 0 ? 'shield_wall' : 'line', flank: false };
  // Master commanders who win the archery duel let the enemy come to them
  if (ai === 'master' && v.myArchers > v.foeArchers * 1.3 + 3 && v.gap > 14) return { order: 'stop', formation: 'shield_wall', flank: false };
  if (v.gap < 13) return { order: 'charge', formation: 'line', flank: false };
  return { order: 'advance', formation: shotAt && v.myShields > v.myCount * 0.3 && skill.flank > 0 ? 'shield_wall' : 'line', flank: false };
}

/** Share of heart left in a host, 0..100, from its own losses, the enemy's and the balance of power. */
export function hostMorale(start: number, lost: number, foeLost: number, share: number): number {
  return Math.max(0, Math.min(100, start - lost * 78 + foeLost * 34 + (share - 0.5) * 36));
}
/** Below this a host breaks and runs. */
export const ROUT_AT = 14;

/** What a captain's own craft is worth to the division they lead, as a share of 1. */
export function captainWorth(skill: Partial<Record<SkillId, number>>, squad: Squad): number {
  const s = (k: SkillId): number => skill[k] ?? 0;
  const craft = squad === 'archers' ? Math.max(s('bow'), s('crossbow')) : squad === 'cavalry' ? (s('riding') + s('polearms')) / 2 : squad === 'horse_archers' ? (s('riding') + s('bow')) / 2 : squad === 'skirmishers' ? (s('throwing') + s('athletics')) / 2 : Math.max(s('one_handed'), s('two_handed'), s('polearms'));
  return Math.min(0.22, craft * 0.0008 + s('leadership') * 0.0004 + s('tactics') * 0.0004);
}
export function captainDrill(p: FighterProfile, skill: Partial<Record<SkillId, number>>, squad: Squad): FighterProfile {
  const k = 1 + captainWorth(skill, squad);
  return { ...p, hp: Math.round(p.hp * k), shieldHp: Math.round(p.shieldHp * k), weapons: p.weapons.map((w) => ({ ...w, raw: w.raw * (1 + (k - 1) * 0.6), skill: Math.round(w.skill * k) })) };
}
