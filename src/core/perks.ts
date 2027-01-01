import { bannerSums } from './banners';
import { CLAN_ROLES, PERK_LIST, PERK_MAP, SEA_SKILLS } from '../data/skills';
import { absDay } from './clock';
import type { CampaignState, CompanionDef, HeroCharacter, ClanRoleId, PerkDef, SkillId } from '../data/types';

/** Sum of every unlocked perk feeding one stat. Afloat, landsmen's tricks are worth half. */
export function heroPerk(hero: HeroCharacter, afloat = false): (key: string) => number {
  const sums: Record<string, number> = {};
  Object.values(hero.skills).forEach((st) => st.unlockedPerks.forEach((id) => {
    const p = PERK_MAP[id];
    if (p) sums[p.statKey] = (sums[p.statKey] ?? 0) + p.value * (afloat && p.role !== 'Governor' && !SEA_SKILLS.includes(p.skill) ? 0.5 : 1);
  }));
  return (key) => sums[key] ?? 0;
}

/** Whoever holds a clan office. Somebody laid up with wounds cannot do the work. */
export const roleHolder = (state: Pick<CampaignState, 'companions' | 'clock'>, role: ClanRoleId): CompanionDef | undefined =>
  state.companions.find((c) => c.recruited && c.role === role && (c.hurtUntil ?? 0) <= absDay(state.clock));

/** Party work is done by whoever holds the role, or by the hero when that hand is better. */
export function partySkill(state: Pick<CampaignState, 'companions' | 'hero' | 'clock'>, role: ClanRoleId): number {
  const skill = CLAN_ROLES.find((r) => r.id === role)!.skill;
  return Math.max(state.hero.skills[skill].level, roleHolder(state, role)?.skills[skill] ?? 0);
}

/** An officer knows the craft perks of the post up to his skill, alternating paths the way a practical hand would. */
export function officerPerks(c: CompanionDef, skill: SkillId): PerkDef[] {
  const level = c.skills[skill] ?? 0;
  return PERK_LIST.filter((p) => p.skill === skill && p.role === 'Role' && p.levelReq <= level && (p.levelReq / 25) % 2 === (p.pick === 'a' ? 1 : 0));
}
/** The hero's perks, plus what the clan's officers bring when they are the better hand. */
export function partyPerk(state: Pick<CampaignState, 'companions' | 'hero' | 'clock'>, afloat = false): (key: string) => number {
  const own = heroPerk(state.hero, afloat);
  const extra: Record<string, number> = {};
  CLAN_ROLES.forEach((r) => {
    const c = roleHolder(state, r.id);
    if (c && (c.skills[r.skill] ?? 0) > state.hero.skills[r.skill].level) officerPerks(c, r.skill).forEach((p) => { extra[p.statKey] = (extra[p.statKey] ?? 0) + p.value; });
  });
  const flag = bannerSums(state.hero);
  return (key) => own(key) + (extra[key] ?? 0) + (flag[key] ?? 0);
}

export const skillOf = (state: Pick<CampaignState, 'hero'>, id: SkillId): number => state.hero.skills[id].level;
