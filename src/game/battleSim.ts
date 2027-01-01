/**
 * Battle without a scene. Auto-resolve and the balance checks run this; it uses the same blow,
 * guard and timing rules as the 3D battle and treats both sides identically.
 */
import { TROOPS } from '../data/troops';
import type { AttackDir, CampaignRules, PartyTroopStack } from '../data/types';
import {
  AI_SKILL, BACKSTAB, aiPause, applyDifficulty, blockChance, reloadTime, resolveBlow, rollZone, speedFactor, swingTime, troopProfile, type FighterProfile, type WeaponProfile,
} from './combatMath';

export type Rng = () => number;

/** Small seeded generator so checks can be repeated exactly. */
export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SimFighter {
  troopId: string | null;
  profile: FighterProfile;
  hero?: 'player';
}

interface Unit extends SimFighter {
  hp: number;
  mountHp: number;
  shield: number;
  ammo: number;
  at: number;
  x: number;
  side: 0 | 1;
  target: Unit | null;
  attackers: number;
  bow?: WeaponProfile;
  melee: WeaponProfile;
}

export interface SimResult {
  winner: 0 | 1;
  seconds: number;
  /** Fighters out of action per side, by index into the input. */
  down: [number[], number[]];
  hpLeft: [number, number];
}

export const fightersOf = (stacks: PartyTroopStack[]): SimFighter[] =>
  stacks.flatMap((s) => (TROOPS[s.troopId] ? Array.from({ length: Math.max(0, s.count - s.wounded) }, () => ({ troopId: s.troopId, profile: troopProfile(TROOPS[s.troopId]) })) : []));

type SimRules = Pick<CampaignRules, 'damageToPlayer' | 'damageToFriends' | 'combatAI'>;
export const FAIR: SimRules = { damageToPlayer: 1, damageToFriends: 1, combatAI: 'veteran' };

const DIRS: AttackDir[] = ['left', 'right', 'up', 'down'];

/** `edge` scales side 0's hit damage: 1 except for tactics skill in auto-resolve. */
export function simulateBattle(a: SimFighter[], b: SimFighter[], rnd: Rng, rules: SimRules = FAIR, edge = 1, maxSeconds = 420): SimResult {
  const make = (f: SimFighter, side: 0 | 1, i: number, n: number): Unit => {
    const p = f.profile;
    const bow = p.weapons.find((w) => w.ranged && w.ammo > 0);
    const melee = p.weapons.find((w) => !w.ranged) ?? { ...p.weapons[0], raw: 8, type: 'blunt', ranged: false, ammo: 0 };
    return { ...f, hp: p.hp, mountHp: p.mountHp, shield: p.shieldHp, ammo: bow?.ammo ?? 0, at: rnd() * 1.2, x: (side ? 1 : -1) * (24 + (i / Math.max(1, n)) * 5 + (bow ? 8 : 0)), side, target: null, attackers: 0, bow, melee };
  };
  const sides: [Unit[], Unit[]] = [a.map((f, i) => make(f, 0, i, a.length)), b.map((f, i) => make(f, 1, i, b.length))];
  const alive: [Unit[], Unit[]] = [sides[0].slice(), sides[1].slice()];
  const dt = 0.1;
  let t = 0;
  const strike = (u: Unit, foe: Unit, w: WeaponProfile, missile: boolean, closing: number): void => {
    const dir = missile ? 'missile' : DIRS[Math.floor(rnd() * 4)];
    const seen = rnd() > (foe.attackers > 2 ? 0.45 : foe.attackers > 1 ? 0.2 : 0.04);
    const canBlock = missile ? foe.shield > 0 : true;
    const feint = missile ? 0 : AI_SKILL[rules.combatAI].feint * Math.min(1, u.melee.skill / 150);
    if (seen && canBlock && rnd() < blockChance(foe.melee.skill, w.skill, foe.shield > 0, foe.attackers, rules.combatAI) * (missile ? 0.7 : 1) * (1 - feint)) {
      if (foe.shield > 0) foe.shield -= w.raw * w.shieldBonus * 0.55;
      return;
    }
    const mountHit = foe.mountHp > 0 && rnd() < (missile ? 0.35 : u.mountHp > 0 ? 0.12 : 0.34);
    const raw = w.raw * speedFactor(closing, w.kind === 'lance' && u.mountHp > 0 && closing > 4 ? 'couched' : missile ? 'missile' : 'melee') * (u.side === 0 ? edge : 1) * (missile ? 1 - (foe.profile.cover ?? 0) : w.kind === 'dagger' && !seen ? BACKSTAB : 1);
    if (mountHit) {
      foe.mountHp -= resolveBlow({ raw, type: w.type, zone: 'mount', armor: foe.profile.mountArmor }).damage;
      return;
    }
    const zone = rollZone(dir, rnd, foe.mountHp > 0 && u.mountHp <= 0 ? -1 : u.mountHp > 0 && foe.mountHp <= 0 ? 1 : 0) as 'head' | 'body' | 'arms' | 'legs';
    const back = !seen && foe.shield > 0 ? 10 : 0;
    const hit = resolveBlow({ raw, type: w.type, zone, armor: foe.profile.zones[zone] + back, heavy: w.kind === 'mace_2h' });
    foe.hp -= applyDifficulty(hit.damage, foe.hero === 'player' ? 'player' : foe.side === 0 ? 'friend' : 'other', rules);
    if (hit.stagger) foe.at = Math.max(foe.at, t + 0.35);
  };
  while (t < maxSeconds && alive[0].length && alive[1].length) {
    t += dt;
    const n = alive[0].length + alive[1].length;
    const order = Math.floor(rnd() * n);
    for (let k = 0; k < n; k++) {
      // Whoever acts first within a tick is drawn at random, so neither side gains from its index
      const i = (k + order) % n;
      const u = i < alive[0].length ? alive[0][i] : alive[1][i - alive[0].length];
      if (!u || u.hp <= 0) continue;
      const foes = alive[u.side ? 0 : 1];
      if (!u.target || u.target.hp <= 0) {
        if (u.target) u.target.attackers--;
        let best: Unit | null = null;
        let score = Infinity;
        for (let c = 0; c < Math.min(foes.length, 5); c++) {
          const f = foes[Math.floor(rnd() * foes.length)];
          const s = Math.abs(f.x - u.x) + f.attackers * 5 + (f.hp <= 0 ? 999 : 0);
          if (s < score) { score = s; best = f; }
        }
        if (!best || best.hp <= 0) continue;
        u.target = best;
        best.attackers++;
      }
      const foe = u.target;
      const gap = Math.abs(foe.x - u.x);
      const mounted = u.mountHp > 0;
      if (u.bow && u.ammo > 0 && gap > 5) {
        if (t >= u.at) {
          u.at = t + reloadTime(u.bow.kind, u.bow.skill) + 0.4;
          u.ammo--;
          const thrown = u.bow.kind !== 'bow' && u.bow.kind !== 'crossbow';
          if (gap < (thrown ? 16 : 60) && rnd() < Math.min(0.85, 0.34 + u.bow.skill * 0.0021 - gap * 0.005)) strike(u, foe, u.bow, true, 0);
        }
        if (gap > 34) u.x += Math.sign(foe.x - u.x) * u.profile.footSpeed * dt;
        continue;
      }
      if (gap > 1.6) {
        const v = (mounted ? u.profile.mountSpeed : u.profile.footSpeed) * dt;
        const arrive = gap - v <= 1.6;
        u.x += Math.sign(foe.x - u.x) * Math.min(v, gap - 1.5);
        if (arrive && t >= u.at) {
          u.at = t + swingTime(u.melee.speed, u.melee.skill) + aiPause(u.melee.skill, rules.combatAI);
          strike(u, foe, u.melee, false, mounted ? 7 : 2);
        }
        continue;
      }
      if (t >= u.at) {
        u.at = t + swingTime(u.melee.speed, u.melee.skill) + aiPause(u.melee.skill, rules.combatAI);
        // Riders wheel out and charge again rather than trading blows at a standstill
        const charging = mounted && rnd() < 0.35;
        strike(u, foe, u.melee, false, charging ? 6 : 0);
      }
    }
    for (const s of [0, 1] as const) if (alive[s].some((u) => u.hp <= 0)) {
      alive[s].forEach((u) => { if (u.hp <= 0 && u.target) { u.target.attackers--; u.target = null; } });
      alive[s] = alive[s].filter((u) => u.hp > 0);
    }
  }
  const left = (s: 0 | 1): number => alive[s].reduce((v, u) => v + u.hp, 0);
  const hpLeft: [number, number] = [left(0), left(1)];
  const winner: 0 | 1 = !alive[1].length ? 0 : !alive[0].length ? 1 : hpLeft[0] >= hpLeft[1] ? 0 : 1;
  const idx = (s: 0 | 1): number[] => sides[s].map((u, i) => (u.hp <= 0 ? i : -1)).filter((i) => i >= 0);
  return { winner, seconds: t, down: [idx(0), idx(1)], hpLeft };
}
