import { ITEMS } from '../data/items';
import type { HeroCharacter } from '../data/types';

/**
 * What the standard carried in the battle loadout does for the men who follow it.
 * Each effect feeds keys the fight already reads, so the field and auto-resolve agree.
 */
export const BANNER_KEYS: Record<string, [key: string, scale: number][]> = {
  melee: [['ban_melee', 1]],
  ranged: [['ban_ranged', 1]],
  armor: [['ban_armor', 1]],
  speed: [['ban_speed', 1]],
  morale: [['battle_morale', 2]],
  anticav: [['anti_cav', 2]],
  charge: [['ban_charge', 2]],
  shield: [['ban_shield', 2]],
  arrowguard: [['ban_cover', 1.5]],
  accuracy: [['ban_aim', 2]],
  mounthp: [['ban_mount', 1.5]],
  siege: [['gate_dmg', 2], ['siege_speed', 1]],
  rout: [['ban_nerve', 1]],
  swing: [['ban_swing', 0.8]],
  naval: [['deck_dmg', 1.5]],
};
/** The figure shown on the card: the first key, in per cent. */
export const bannerShare = (effect: string, power: number): number => Math.round((BANNER_KEYS[effect]?.[0][1] ?? 1) * power * 100);

export function bannerSums(hero: HeroCharacter): Record<string, number> {
  const it = hero.loadouts.battle.banner ? ITEMS[hero.loadouts.battle.banner] : undefined;
  const out: Record<string, number> = {};
  if (it?.bannerEffect) BANNER_KEYS[it.bannerEffect]?.forEach(([k, scale]) => { out[k] = (it.bannerPower ?? 0) * scale; });
  return out;
}
