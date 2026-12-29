/**
 * The one set of combat rules. The player, companions, lords and every soldier pass through these
 * functions with nothing but their equipment and skills; there are no hidden factors for any side.
 * Campaign difficulty is applied last, by `applyDifficulty`, and only as the rules panel states.
 */
import { ITEMS } from '../data/items';
import { TROOPS } from '../data/troops';
import type {
  AttackDir, CampaignRules, DamageType, EquipSlot, HeroCharacter, HitZone, ItemDef, PartyTroopStack, SkillId, TroopDef, WeaponKind, ZoneArmor,
} from '../data/types';

export const SOAK: Record<DamageType, number> = { cut: 0.45, pierce: 0.3, blunt: 0.08 };
/** Passive cover from a shield slung on the back. */
export const BACK_SHIELD_ARMOR = 10;
export const STAGGER_AT = 5;
export const HEAVY_BLUNT_STAGGER_AT = 3;

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/** Head 2.0x pierce and 1.2x otherwise, limbs of the body 1.0x, legs 0.8x, a mount's legs 1.2x. */
export function boneMultiplier(zone: HitZone, type: DamageType): number {
  if (zone === 'head') return type === 'pierce' ? 2 : 1.2;
  if (zone === 'legs') return 0.8;
  if (zone === 'mount') return 1.2;
  return 1;
}

/** Closing speed adds force, retreating from the blow takes it away. Metres per second. */
export function speedFactor(closing: number, style: 'melee' | 'couched' | 'missile' = 'melee'): number {
  if (style === 'couched') return 1 + clamp(closing, 0, 9) * 0.17;
  if (style === 'missile') return 1 + clamp(closing, -9, 9) * 0.012;
  return 1 + clamp(closing * 0.055, -0.3, 0.45);
}

export interface Blow {
  raw: number;
  type: DamageType;
  zone: HitZone;
  armor: number;
  /** Heavy blunt weapons stagger sooner. */
  heavy?: boolean;
}

export interface BlowResult {
  /** Exact damage dealt; hit points are fractional. */
  damage: number;
  /** Whole number shown to the player. */
  shown: number;
  absorbed: number;
  glancing: boolean;
  stagger: boolean;
}

/** Percentage mitigation, then a flat soak by damage type; contact always costs at least one point. */
export function resolveBlow(b: Blow): BlowResult {
  const base = b.raw * (100 / (100 + b.armor));
  const soaked = base - SOAK[b.type] * b.armor;
  const glancing = soaked <= 1;
  const damage = Math.max(1, Math.max(1, soaked) * boneMultiplier(b.zone, b.type));
  return {
    damage,
    shown: Math.max(1, Math.round(damage)),
    absorbed: Math.max(0, Math.round(b.raw - Math.max(1, soaked))),
    glancing,
    stagger: damage > (b.type === 'blunt' && b.heavy ? HEAVY_BLUNT_STAGGER_AT : STAGGER_AT),
  };
}

/** Where a strike lands. A swing from horseback comes down on heads, a rider is reached at the legs. */
export function rollZone(dir: AttackDir | 'missile', rnd: () => number, heightDiff = 0): HitZone {
  const r = rnd();
  if (dir === 'missile') return r < 0.12 ? 'head' : r < 0.66 ? 'body' : r < 0.83 ? 'arms' : 'legs';
  if (heightDiff < -0.5) return r < 0.55 ? 'legs' : r < 0.9 ? 'body' : 'arms';
  const head = (dir === 'up' ? 0.42 : dir === 'down' ? 0.04 : 0.12) + (heightDiff > 0.5 ? 0.25 : 0);
  if (r < head) return 'head';
  const q = (r - head) / (1 - head);
  if (dir === 'down') return q < 0.62 ? 'body' : q < 0.88 ? 'legs' : 'arms';
  if (dir === 'up') return q < 0.6 ? 'body' : 'arms';
  return q < 0.55 ? 'body' : q < 0.85 ? 'arms' : 'legs';
}

export function applyDifficulty(damage: number, target: 'player' | 'friend' | 'other', rules: Pick<CampaignRules, 'damageToPlayer' | 'damageToFriends'>): number {
  return damage * (target === 'player' ? rules.damageToPlayer : target === 'friend' ? rules.damageToFriends : 1);
}

// ---------------------------------------------------------------------------------------------
// Fighters
// ---------------------------------------------------------------------------------------------

export interface WeaponProfile {
  kind: WeaponKind;
  raw: number;
  type: DamageType;
  /** Handling rating, 100 = average. */
  speed: number;
  reach: number;
  ammo: number;
  skill: number;
  ranged: boolean;
  twoHanded: boolean;
  shieldBonus: number;
  itemId?: string;
}

export interface FighterProfile {
  hp: number;
  zones: ZoneArmor;
  shieldHp: number;
  mountHp: number;
  mountArmor: number;
  weapons: WeaponProfile[];
  /** Athletics on foot, riding when mounted. */
  move: number;
  mounted: boolean;
  footSpeed: number;
  mountSpeed: number;
  /** Share of a missile's force that never lands. */
  cover?: number;
}

export const RANGED_KINDS: WeaponKind[] = ['bow', 'crossbow', 'sling', 'javelin', 'throwing_axe', 'throwing_knife', 'stones'];
export const TWO_HANDED_KINDS: WeaponKind[] = ['sword_2h', 'axe_2h', 'mace_2h', 'polearm_2h', 'bow', 'crossbow'];
export const isRanged = (k: WeaponKind): boolean => RANGED_KINDS.includes(k);
const isAxe = (k: WeaponKind): boolean => k === 'axe_1h' || k === 'axe_2h' || k === 'throwing_axe';

/** Weapon skill raises damage by up to about a third at champion level. */
export const skillDamage = (skill: number): number => 1 + skill * 0.0015;
/** Seconds from the start of a swing until the next one can begin. */
export function swingTime(weaponSpeed: number, skill: number): number {
  return 1.02 / (weaponSpeed / 92) / (1 + skill * 0.0012);
}
export function reloadTime(kind: WeaponKind, skill: number): number {
  const base = kind === 'crossbow' ? 6 : kind === 'bow' ? 2.7 : kind === 'sling' ? 2.4 : 2.3;
  return base / (1 + skill * 0.0022);
}
/** Metres per second. Armour weight slows a man unless athletics makes up for it. */
export function footSpeed(armor: number, athletics: number): number {
  const burden = armor * 0.0052 * (1 - Math.min(0.6, athletics / 330));
  return clamp(4.85 + athletics * 0.0016 - burden, 3.4, 5.6);
}
/** One sigma of missile spread in radians. */
export function missileSpread(skill: number, moving: boolean, mounted: boolean): number {
  return (0.05 - Math.min(0.041, skill * 0.00019)) * (moving ? 1.45 : 1) * (mounted ? 1.35 : 1);
}

export function troopProfile(t: TroopDef): FighterProfile {
  const main: WeaponProfile = {
    kind: t.weaponKind, raw: t.damage * skillDamage(t.skill), type: t.damageType, speed: t.weaponSpeed, reach: t.reach,
    ammo: t.ammo, skill: t.skill, ranged: isRanged(t.weaponKind), twoHanded: TWO_HANDED_KINDS.includes(t.weaponKind), shieldBonus: isAxe(t.weaponKind) ? 1.5 : 1,
  };
  const weapons = [main];
  if (main.ranged) {
    weapons.push({ kind: 'sword_1h', raw: t.meleeDamage * skillDamage(t.skills.oneHanded), type: 'cut', speed: 96, reach: 1.8, ammo: 0, skill: t.skills.oneHanded, ranged: false, twoHanded: false, shieldBonus: 1 });
  }
  const move = t.mounted ? t.skills.riding : t.skills.athletics;
  return {
    hp: t.hp, zones: t.zones, shieldHp: t.hasShield ? t.shieldHp : 0, mountHp: t.mounted ? t.mountHp : 0, mountArmor: t.mountArmor, weapons, move,
    mounted: t.mounted, footSpeed: footSpeed(t.armor, t.skills.athletics), mountSpeed: t.speed,
  };
}

/** A dagger finds the gaps when its man does not see it coming. */
export const BACKSTAB = 1.8;

/** How an armour piece's rating is shared between zones. */
export function itemZones(it: ItemDef): ZoneArmor {
  const a = it.armor ?? 0;
  const z: ZoneArmor = { head: 0, body: 0, arms: 0, legs: 0 };
  if (it.category === 'head') z.head = a;
  else if (it.category === 'hands') z.arms = a;
  else if (it.category === 'legs') z.legs = a;
  else if (it.category === 'cape') { z.body = a * 0.6; z.arms = a * 0.4; }
  else if (it.category === 'body') { z.body = a * 0.62; z.arms = a * 0.18; z.legs = a * 0.2; }
  return z;
}

export const SKILL_OF_KIND: Record<WeaponKind, SkillId> = {
  sword_1h: 'one_handed', axe_1h: 'one_handed', mace_1h: 'one_handed', dagger: 'one_handed', shield: 'one_handed',
  sword_2h: 'two_handed', sword_bastard: 'two_handed', axe_2h: 'two_handed', mace_2h: 'two_handed',
  spear: 'polearms', lance: 'polearms', polearm_2h: 'polearms', bow: 'bow', crossbow: 'crossbow',
  sling: 'throwing', javelin: 'throwing', throwing_axe: 'throwing', throwing_knife: 'throwing', stones: 'throwing',
};

export type HeroPerk = (key: string) => number;
export const NO_PERKS: HeroPerk = () => 0;

export type ItemLookup = (id: string) => ItemDef | undefined;

export function sumZones(items: (ItemDef | undefined)[]): ZoneArmor {
  const z: ZoneArmor = { head: 0, body: 0, arms: 0, legs: 0 };
  items.forEach((it) => {
    if (!it) return;
    const p = itemZones(it);
    z.head += p.head; z.body += p.body; z.arms += p.arms; z.legs += p.legs;
  });
  return z;
}
export const totalArmor = (z: ZoneArmor): number => z.head + z.body + z.arms + z.legs;

const ARMOR_SLOTS: EquipSlot[] = ['head', 'cape', 'body', 'hands', 'legs'];
const WEAPON_SLOTS: EquipSlot[] = ['weapon0', 'weapon1', 'weapon2', 'weapon3'];

/** A hero is the sum of what they wear and what they have learned: the same profile a troop gets. */
/** Armour by body zone of what the hero wears now. */
export const heroZones = (hero: HeroCharacter, find: ItemLookup = (id) => ITEMS[id]): ZoneArmor => heroProfile(hero, find).zones;
export function heroProfile(hero: HeroCharacter, find: ItemLookup = (id) => ITEMS[id], perk: HeroPerk = NO_PERKS, allowMount = true): FighterProfile {
  const kit = hero.loadouts[hero.activeLoadout];
  const at = (s: EquipSlot): ItemDef | undefined => (kit[s] ? find(kit[s]!) : undefined);
  const zones = sumZones(ARMOR_SLOTS.map(at));
  const weapons: WeaponProfile[] = [];
  let shieldHp = 0;
  WEAPON_SLOTS.forEach((s) => {
    const it = at(s);
    if (!it) return;
    if (it.category === 'shield') {
      shieldHp = Math.max(shieldHp, (it.shieldHp ?? 0) * (1 + perk('shield_absorb')));
      return;
    }
    const kind = it.weaponKind ?? 'sword_1h';
    const skill = hero.skills[SKILL_OF_KIND[kind]].level;
    const ranged = isRanged(kind);
    const thrown = ranged && kind !== 'bow' && kind !== 'crossbow';
    const bonus = kind === 'bow' ? perk('bow_pierce') : kind === 'crossbow' ? perk('xb_dmg') : thrown ? perk('throw_dmg') : SKILL_OF_KIND[kind] === 'one_handed' ? perk('dmg_1h') : SKILL_OF_KIND[kind] === 'two_handed' ? perk('armor_pierce') : kind === 'lance' ? perk('lance_dmg') : 0;
    const quick = SKILL_OF_KIND[kind] === 'one_handed' ? perk('swing_speed') : SKILL_OF_KIND[kind] === 'polearms' ? perk('pole_speed') : kind === 'crossbow' ? perk('xb_reload') : 0;
    weapons.push({
      kind, raw: (it.damage ?? 10) * skillDamage(skill) * (1 + bonus), type: it.damageType ?? 'cut', speed: (it.speed ?? 90) * (1 + quick), reach: Math.max(1.2, 0.9 + (it.reach ?? 90) / 100),
      ammo: (it.ammo ?? 0) + (it.ammo ? (kind === 'bow' ? perk('ammo_bow') : thrown ? perk('ammo_throw') : 0) : 0), skill, ranged, twoHanded: TWO_HANDED_KINDS.includes(kind),
      shieldBonus: (it.bonusVsShield ?? (isAxe(kind) ? 1.5 : 1)) * (1 + (thrown ? perk('throw_shield') : SKILL_OF_KIND[kind] === 'two_handed' ? perk('shield_dmg') : 0)), itemId: it.id,
    });
  });
  if (weapons.length === 0) weapons.push({ kind: 'dagger', raw: 8, type: 'blunt', speed: 100, reach: 1.2, ammo: 0, skill: hero.skills.one_handed.level, ranged: false, twoHanded: false, shieldBonus: 1 });
  const mount = allowMount ? at('mount') : undefined;
  const riding = hero.skills.riding.level;
  const athletics = hero.skills.athletics.level;
  return {
    hp: hero.hp, zones, shieldHp, mountHp: mount ? (mount.mountHp ?? 100) + perk('mount_hp') : 0, mountArmor: mount ? (at('harness')?.armor ?? 0) : 0, weapons,
    move: mount ? riding : athletics, mounted: !!mount, footSpeed: footSpeed(totalArmor(zones), athletics),
    mountSpeed: ((mount?.mountSpeed ?? 38) / 40) * 7.2 * (1 + riding * 0.0009 + perk('mount_spd')),
  };
}

/** Bare maximum a perk list can add; the base is the same hundred points as any grown fighter. */
export const heroMaxHp = (perk: HeroPerk): number => 100 + perk('max_hp');

// ---------------------------------------------------------------------------------------------
// Defence
// ---------------------------------------------------------------------------------------------

export const AI_SKILL: Record<CampaignRules['combatAI'], { block: number; react: number; feint: number; lead: number; flank: number }> = {
  normal: { block: -0.05, react: 1.12, feint: 0, lead: 0.55, flank: 0 },
  veteran: { block: 0, react: 1, feint: 0.12, lead: 0.8, flank: 0.35 },
  master: { block: 0.07, react: 0.88, feint: 0.24, lead: 1, flank: 0.7 },
};

/** Chance that an AI fighter gets shield or weapon in the way of a blow it can see. */
export function blockChance(defSkill: number, atkSkill: number, shield: boolean, crowd: number, ai: CampaignRules['combatAI']): number {
  const base = 0.24 + (shield ? 0.2 : 0) + (defSkill - atkSkill) * 0.0011 + AI_SKILL[ai].block;
  return clamp(base - Math.max(0, crowd - 1) * 0.11, 0.03, 0.8);
}

/** Pause between an AI fighter's swings on top of the swing itself. */
export function aiPause(skill: number, ai: CampaignRules['combatAI']): number {
  return Math.max(0.25, 1.05 - skill * 0.0026) * AI_SKILL[ai].react;
}

const OPPOSITE: Record<AttackDir, AttackDir> = { left: 'right', right: 'left', up: 'up', down: 'down' };
/** A guard only stops the side it covers: mirror image for swings, same line for overheads and thrusts. */
export const guardStops = (guard: AttackDir, attack: AttackDir): boolean => guard === OPPOSITE[attack];
/** Raising the correct guard this shortly before impact turns the block into a chambering parry. */
export const PARRY_WINDOW = 0.24;

// ---------------------------------------------------------------------------------------------
// Power, for auto-resolve, AI judgement and the balance bar
// ---------------------------------------------------------------------------------------------

/** Reference opponent: a tier 3 man. Power is how long he fails to stop you times how fast you stop him. */
const REF = { zones: { head: 17.5, body: 27, arms: 11.5, legs: 14 } as ZoneArmor, raw: 40, hp: 82, skill: 83 };

const ZONE_SHARE: [keyof ZoneArmor, number][] = [['head', 0.13], ['body', 0.5], ['arms', 0.22], ['legs', 0.15]];
/** Mean damage of a blow over the zones it can land on. */
export function meanDamage(raw: number, type: DamageType, z: ZoneArmor): number {
  return ZONE_SHARE.reduce((s, [zone, w]) => s + w * resolveBlow({ raw, type, zone, armor: z[zone] }).damage, 0);
}

export function profilePower(p: FighterProfile): number {
  const taken = (meanDamage(REF.raw, 'cut', p.zones) + meanDamage(REF.raw, 'pierce', p.zones)) / 2;
  const melee = p.weapons.find((w) => !w.ranged);
  const bow = p.weapons.find((w) => w.ranged);
  const skill = Math.max(...p.weapons.map((w) => w.skill));
  const guard = blockChance(melee?.skill ?? 20, REF.skill, p.shieldHp > 0, 1.4, 'veteran');
  const life = (p.hp + p.shieldHp * 0.22 + p.mountHp * 0.32 * (1 + p.mountArmor / 100)) / taken / (1 - guard);
  const strike = (w: WeaponProfile): number => meanDamage(w.raw, w.type, REF.zones) * (1 - blockChance(REF.skill, w.skill, true, 1.4, 'veteran'));
  let out = melee ? strike(melee) / (swingTime(melee.speed, melee.skill) + aiPause(melee.skill, 'veteran')) : 0;
  if (p.mounted && melee) out *= 1.25;
  if (bow && bow.ammo > 0) {
    const hit = clamp(0.3 + skill * 0.0021, 0.3, 0.75);
    out = out * 0.6 + (strike(bow) * hit * 1.5) / reloadTime(bow.kind, bow.skill) * Math.min(1, bow.ammo / 12);
  }
  return Math.sqrt(life * out) * 10;
}

const powerCache = new Map<string, number>();
/** Fighting worth of one soldier, from hit points, armour, weapon, shield, skill and mount alone. */
export function calculateUnitPower(t: TroopDef): number {
  let v = powerCache.get(t.id);
  if (v === undefined) {
    v = Math.round(profilePower(troopProfile(t)) * 10) / 10;
    powerCache.set(t.id, v);
  }
  return v;
}

export function stackPower(stacks: PartyTroopStack[]): number {
  return stacks.reduce((s, x) => s + (TROOPS[x.troopId] ? calculateUnitPower(TROOPS[x.troopId]) * Math.max(0, x.count - x.wounded) : 0), 0);
}

// ---- Swept blows ---------------------------------------------------------------------------

/** Seconds the edge is live, centred on the contact frame of the clip. */
export const ACTIVE_WINDOW = 0.13;
/** Bearing and blade height through the live part of a blow: `k` 0..1, bearing + = attacker's left. */
export function bladeAt(dir: AttackDir, k: number, aimY: number): { bearing: number; y: number; thrust: boolean } {
  if (dir === 'left' || dir === 'right') {
    const s = dir === 'right' ? -1 : 1;
    // Side cuts start behind the shoulder and fall a little as they cross
    return { bearing: s * (1.05 - k * 2.1), y: aimY + 0.16 - k * 0.32, thrust: false };
  }
  if (dir === 'up') return { bearing: 0, y: aimY + 0.75 * (1 - Math.min(1, k * 1.7)), thrust: false };
  return { bearing: 0, y: aimY, thrust: true };
}
/** Whether the edge crossed a body between two moments of the same blow. */
export function sweepHits(dir: AttackDir, k0: number, k1: number, aimY: number, reach: number, t: { bearing: number; d: number; radius: number; base: number; height: number }): { y: number } | null {
  if (t.d > reach + t.radius) return null;
  const a = bladeAt(dir, k0, aimY);
  const b = bladeAt(dir, k1, aimY);
  const slack = Math.asin(Math.min(1, t.radius / Math.max(t.radius, t.d))) + 0.05;
  if (t.bearing < Math.min(a.bearing, b.bearing) - slack || t.bearing > Math.max(a.bearing, b.bearing) + slack) return null;
  if (b.thrust && t.d > reach * (0.55 + k1 * 0.45) + t.radius) return null;
  const y = (a.y + b.y) / 2;
  if (y < t.base - 0.1 || Math.min(a.y, b.y) > t.base + t.height) return null;
  return { y: Math.min(y, t.base + t.height) };
}
export function zoneAt(rel: number, edge: boolean): HitZone {
  return rel > 1.48 ? 'head' : rel > 0.82 ? (edge ? 'arms' : 'body') : 'legs';
}
/** Height a fighter means to strike at, from the zone they chose. */
export const zoneHeight = (z: HitZone): number => (z === 'head' ? 1.62 : z === 'legs' ? 0.5 : z === 'arms' ? 1.22 : 1.12);
