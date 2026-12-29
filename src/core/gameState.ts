import { CULTURES, TROOPS } from '../data/cultures';
import { WORKSHOP_TYPES } from '../data/items';
import { SHIPS } from '../data/naval';
import { SKILL_MAP, learningRateForSkill, xpForNextSkillLevel } from '../data/skills';
import type { CampaignState, ChronicleKind, HeroCharacter, KingdomDef, KingdomId, Msg, NpcHero, SettlementDef, SkillId } from '../data/types';
import { getCampaignBiome, riverDistance } from '../data/world';
import { heroMaxHp } from '../game/combatMath';
import { absHour, isNight } from './clock';
import { cargoWeight, countOf, findItem, foodKinds, priceFactor } from './economy';
import { ITEMS } from '../data/items';
import { shipStats } from './ship';
import { partyPerk, partySkill } from './perks';
import { NO_EFFECT, TAX_RATE, policyEffects, type PolicyEffect } from './policies';

export interface Line { k: string; v: number; p?: Record<string, string | number> }
export const sum = (lines: Line[]): number => lines.reduce((s, l) => s + l.v, 0);
export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

export function log(s: CampaignState, k: string, p?: Msg['p']): void {
  s.logs = [{ day: s.clock.day, msg: { k, p } }, ...s.logs].slice(0, 60);
}
/** What the chroniclers keep: the encyclopedia reads this back years later. */
export function chronicle(s: CampaignState, kind: ChronicleKind, k: string, p?: Msg['p'], mine = false): void {
  s.chronicle = [{ id: (s.chronicle[0]?.id ?? 0) + 1, day: s.clock.day, season: s.clock.season, year: s.clock.year, kind, msg: { k, p }, mine }, ...s.chronicle].slice(0, 300);
}
/** The campaign's own random stream, so a saved game replays the same. */
export function roll(s: CampaignState): number {
  s.rngSeed = (s.rngSeed + 0x6d2b79f5) >>> 0;
  let t = Math.imul(s.rngSeed ^ (s.rngSeed >>> 15), s.rngSeed | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const feat = (h: Pick<HeroCharacter, 'culture'>, key: string): number => CULTURES[h.culture].feats.find((f) => f.key === key)?.value ?? 0;
export const kingdomOf = (s: CampaignState, id: KingdomId | null | undefined): KingdomDef | undefined => s.kingdoms.find((k) => k.id === id);
export const heroById = (s: CampaignState, id: string | null | undefined): NpcHero | undefined => s.heroes.find((h) => h.id === id);
export const townById = (s: CampaignState, id: string | null | undefined): SettlementDef | undefined => s.settlements.find((x) => x.id === id);
/** The realm the hero fights for, if any. */
export const allegiance = (s: CampaignState): KingdomId | null => (s.service.kind === 'none' ? null : s.service.kingdom);
export const myFiefs = (s: CampaignState): SettlementDef[] => s.settlements.filter((x) => x.ownerClanId === 'player');
/** A free clan has no crown, but realms can be at war with it all the same. */
export const atWar = (s: CampaignState, a: KingdomId | null | undefined, b: KingdomId | null | undefined): boolean => {
  if (!a || !b || a === b) return false;
  if (a === 'player_kingdom' && !kingdomOf(s, a)) return s.clanWars.includes(b);
  if (b === 'player_kingdom' && !kingdomOf(s, b)) return s.clanWars.includes(a);
  return !!kingdomOf(s, a)?.atWarWith.includes(b);
};
/** The banner the hero's own men count under. */
export const side = (s: CampaignState): KingdomId => allegiance(s) ?? 'player_kingdom';
export const hostileTo = (s: CampaignState, k: KingdomId | undefined): boolean => atWar(s, side(s), k) || (!!k && allegiance(s) !== k && (s.crime[k] ?? 0) >= 60);

// ---------------------------------------------------------------------------------------------
// Clan
// ---------------------------------------------------------------------------------------------

export const CLAN_TIERS = [0, 50, 150, 350, 900, 2350, 6150];
export function getClanTierInfo(renown: number): { tier: number; current: number; next: number | null; progress: number } {
  let tier = 0;
  while (tier < 6 && renown >= CLAN_TIERS[tier + 1]) tier++;
  const next = tier < 6 ? CLAN_TIERS[tier + 1] : null;
  return { tier, current: renown, next, progress: next ? (renown - CLAN_TIERS[tier]) / (next - CLAN_TIERS[tier]) : 1 };
}
export const clanTierOf = (renown: number): number => getClanTierInfo(renown).tier;
export const clanTier = (s: CampaignState): number => getClanTierInfo(s.hero.renown).tier;
export const companionLimit = (s: CampaignState): number => 3 + clanTier(s);
export const workshopLimit = (s: CampaignState): number => 1 + clanTier(s);
export const caravanLimit = (s: CampaignState): number => 1 + clanTier(s);

export function getPartyCounts(troops: CampaignState['troops']): { healthy: number; wounded: number; total: number } {
  const total = troops.reduce((v, t) => v + t.count, 0);
  const wounded = troops.reduce((v, t) => v + t.wounded, 0);
  return { healthy: total - wounded, wounded, total };
}
export const activeCompanions = (s: CampaignState): CampaignState['companions'] => s.companions.filter((c) => c.recruited && !c.leadingSubParty);

/** First tier brings twenty-five men, every later one fifteen. */
export const tierCapacity = (t: number): number => (t > 0 ? 25 + (t - 1) * 15 : 0);
export function capacityLines(s: CampaignState): Line[] {
  const perk = partyPerk(s);
  const pol = myPolicies(s);
  const base: Line[] = [
    { k: 'why.base', v: 20 },
    { k: 'why.clanTier', v: tierCapacity(clanTier(s)) },
    { k: 'skill.steward', v: Math.floor(partySkill(s, 'quartermaster') * 0.25) },
    { k: 'why.perks', v: perk('party_cap') },
    // Kin who carry a banner of their own bring a following
    { k: 'why.fiefs', v: myFiefs(s).reduce((v, f) => v + (f.type === 'castle' ? 12 : f.type === 'village' ? 0 : 20), 0) },
    { k: 'why.crown', v: s.service.kind === 'ruler' ? 30 : 0 },
    { k: 'why.kin', v: s.hero.family.filter((m) => m.alive && m.role === 'party_leader').length * 12 },
  ];
  const v = Math.round(sum(base) * pol.partySize);
  if (v) base.push({ k: 'why.policies', v });
  return base.filter((l) => l.v !== 0);
}
export const getPartyCapacity = (s: CampaignState): number => sum(capacityLines(s));

export const myPolicies = (s: CampaignState): PolicyEffect => {
  const k = kingdomOf(s, allegiance(s));
  return k ? policyEffects(k) : NO_EFFECT;
};

// ---------------------------------------------------------------------------------------------
// Travel
// ---------------------------------------------------------------------------------------------

export const BASE_SPEED = 5;
export interface SpeedInput {
  infantry: number;
  cavalry: number;
  /** Carried weight over carrying capacity. */
  load: number;
}
/** Riders per head raise pace by 3 * c / (i + c), at most +2. */
export const cavalryBonus = (i: number, c: number): number => (i + c > 0 ? Math.min(2, (3 * c) / (i + c)) : 0);
/** Any cargo costs a little; a full train costs 9% and every overload beyond it far more. */
export const cargoPenalty = (load: number): number => (load <= 0 ? 0 : load <= 1 ? 0.01 + 0.08 * load : Math.min(0.6, 0.09 + (load - 1) * 0.45));
export const sizePenalty = (n: number): number => Math.min(0.22, Math.max(0, n - 1) * 0.0018);

export function carryCapacity(s: CampaignState): number {
  const { healthy } = getPartyCounts(s.troops);
  const kit = s.hero.loadouts[s.hero.activeLoadout];
  const spare = s.inventory.reduce((v, x) => v + (ITEMS[x.itemId]?.category === 'mount' ? x.count : 0), 0);
  const own = 40 + healthy * 14 + (kit.mount === 'mount_mule' ? 90 : kit.mount ? 30 : 0) + spare * 70;
  return s.partyOnShip ? own + shipStats(s).cargo : own;
}
export function speedLines(s: CampaignState, x = s.partyX, z = s.partyZ): Line[] {
  const perk = partyPerk(s);
  if (s.partyOnShip) {
    const ship = shipStats(s);
    const v = ship.speed;
    const hurt = 1 - (s.ownsShip ? s.ship?.hp ?? 100 : 100) / 100;
    return [{ k: 'why.ship', v }, { k: 'why.cargo', v: -v * cargoPenalty(cargoWeight(s) / carryCapacity(s)) }, { k: 'why.culture', v: v * feat(s.hero, 'ship_speed') }, { k: 'why.weather', v: s.weather === 'storm' ? -v * 0.35 * ship.storm : 0 }, { k: 'why.hull', v: -v * 0.4 * hurt }].filter((l) => l.v !== 0);
  }
  const heroMounted = !!s.hero.loadouts[s.hero.activeLoadout].mount;
  const cav = s.troops.reduce((v, t) => v + (TROOPS[t.troopId]?.mounted ? t.count : 0), 0) + (heroMounted ? 1 : 0);
  const total = getPartyCounts(s.troops).total + 1 + activeCompanions(s).length;
  const now = absHour(s.clock);
  const biome = getCampaignBiome(x, z);
  const lines: Line[] = [{ k: 'why.base', v: BASE_SPEED }, { k: 'why.cavalry', v: cavalryBonus(total - cav, cav) * (heroMounted && s.hero.loadouts[s.hero.activeLoadout].mount === 'mount_mule' && total <= 3 ? 0.3 : 1) }];
  const mul = (k: string, f: number): void => { if (f) lines.push({ k, v: BASE_SPEED * f }); };
  mul('why.size', -sizePenalty(total));
  mul('why.cargo', -cargoPenalty(cargoWeight(s) / carryCapacity(s)));
  mul('why.disorganized', now < s.disorganizedUntil ? -0.3 : 0);
  mul('why.wounded', -Math.min(0.12, (getPartyCounts(s.troops).wounded / Math.max(1, total)) * 0.2));
  mul('why.night', isNight(s.clock) ? -0.18 * (1 + perk('night_pen')) : 0);
  const herd = herdOf(s);
  const walkers = Math.max(0, total - cav);
  // A led horse for a tired man quickens the march; more beasts than hands to lead them slow it
  mul('why.spareMounts', Math.min(0.12, (Math.min(herd.horses, walkers) / Math.max(1, total)) * 0.2));
  mul('why.herding', -Math.min(0.3, (Math.max(0, herd.horses - walkers) + herd.cattle) / Math.max(8, total) * 0.3));
  mul('terrain.river', riverDistance(x, z) < 1.4 ? -0.35 : 0);
  mul('terrain.forest', biome === 'forest' ? -0.24 * (1 + perk('forest_pen')) * (feat(s.hero, 'forest_speed') ? 0.5 : 1) : 0);
  mul('terrain.mountain', biome === 'mountain' ? -0.2 : 0);
  mul('terrain.desert', biome === 'desert' && s.hero.culture !== 'qazari' ? -0.1 : 0);
  const winter = s.clock.season === 3;
  mul('terrain.snow', (biome === 'snow' ? -0.1 : 0) - (winter && biome !== 'desert' ? 0.08 : 0) + ((biome === 'snow' || winter) && feat(s.hero, 'snow_speed') ? 0.08 : 0));
  mul('why.weather', s.weather === 'storm' ? -0.2 : s.weather === 'rain' || s.weather === 'snow' ? -0.08 : 0);
  mul('skill.scouting', partySkill(s, 'scout') * 0.0008);
  mul('why.rules', s.rules.mapSpeedBonus);
  if (perk('map_spd')) lines.push({ k: 'why.perks', v: perk('map_spd') });
  mul('why.captives', -Math.min(0.15, s.captives.reduce((v, c) => v + c.count, 0) * 0.003));
  return lines.filter((l) => Math.abs(l.v) > 0.004);
}
/** Beasts in the train: led horses, and cattle on the hoof. */
export function herdOf(s: CampaignState): { horses: number; cattle: number } {
  let horses = 0; let cattle = 0;
  s.inventory.forEach((x) => { const it = ITEMS[x.itemId]; if (it?.category === 'mount') horses += x.count; else if (it?.livestock) cattle += x.count; });
  return { horses, cattle };
}
export const computePartySpeed = (s: CampaignState): number => Math.max(1.2, Math.round(sum(speedLines(s)) * 100) / 100);
export const sightRadius = (s: CampaignState): number => (17 + partySkill(s, 'scout') * 0.07) * (1 + partyPerk(s)('sight') + (s.partyOnShip ? partyPerk(s, true)('sea_sight') : 0) + (getCampaignBiome(s.partyX, s.partyZ) === 'forest' ? -0.25 + feat(s.hero, 'forest_sight') : 0)) * (isNight(s.clock) ? 0.72 : 1);

// ---------------------------------------------------------------------------------------------
// Morale, food and wages
// ---------------------------------------------------------------------------------------------

export function moraleLines(s: CampaignState): Line[] {
  const kinds = foodKinds(s.inventory).length;
  const lines: Line[] = [
    { k: 'why.base', v: 50 },
    { k: 'why.foodVariety', v: kinds === 0 ? -20 : (kinds - 1) * 3 },
    { k: 'skill.leadership', v: Math.round(s.hero.skills.leadership.level * 0.1) },
    { k: 'skill.steward', v: Math.round(partySkill(s, 'quartermaster') * 0.04) },
    { k: 'why.kinNear', v: Math.min(6, s.hero.family.filter((m) => m.alive && m.role === 'companion').length * 3) },
    { k: 'why.nursing', v: getPartyCounts(s.troops).wounded ? partyPerk(s)('morale_wounded') : 0 },
    { k: 'why.crewSpirit', v: s.partyOnShip ? Math.round(shipStats(s).morale) : 0 },
    { k: 'why.unpaid', v: -s.unpaidDays * 9 },
    { k: 'why.overCapacity', v: -Math.max(0, getPartyCounts(s.troops).total - getPartyCapacity(s)) * 1.5 },
    ...s.moraleEvents.map((e) => ({ k: e.k, v: Math.round(e.value) })),
  ];
  return lines.filter((l) => l.v !== 0);
}
export const computeMorale = (s: CampaignState): number => Math.round(clamp(sum(moraleLines(s)), 0, 100));
export function addMorale(s: CampaignState, k: string, value: number, days = 4): void {
  s.moraleEvents = [...s.moraleEvents.filter((e) => e.k !== k), { k, value, days }];
  s.morale = computeMorale(s);
}
/** One unit of food feeds twelve mouths for a day. */
export const dailyFood = (s: CampaignState): number => (getPartyCounts(s.troops).total + 1 + activeCompanions(s).length + s.captives.reduce((v, c) => v + c.count, 0) * 0.5) / 12 / (1 + partyPerk(s)('food_save') + (s.partyOnShip ? partyPerk(s, true)('sea_food') : 0));
export function foodDays(s: CampaignState): number {
  const have = foodKinds(s.inventory).reduce((v, id) => v + countOf(s.inventory, id), 0);
  // A lone traveller stretches one sack over four days
  return Math.floor(have / Math.max(0.25, dailyFood(s)));
}

export function wageLines(s: CampaignState): Line[] {
  const perk = partyPerk(s);
  const raw = s.troops.reduce((v, t) => v + (TROOPS[t.troopId]?.wage ?? 1) * t.count, 0);
  const comp = s.companions.reduce((v, c) => v + (c.recruited ? 4 + Math.round(c.level * 0.8) : 0), 0);
  const cut = perk('wage_mult') - Math.min(0.15, partySkill(s, 'quartermaster') * 0.0007) + myPolicies(s).wages + feat(s.hero, 'troop_wage');
  return [{ k: 'why.troops', v: raw }, { k: 'why.companions', v: comp }, { k: 'why.modifiers', v: Math.round(raw * cut) }].filter((l) => l.v !== 0);
}
export const computeDailyWage = (s: CampaignState): number => Math.max(0, sum(wageLines(s)));

// ---------------------------------------------------------------------------------------------
// Fiefs
// ---------------------------------------------------------------------------------------------

export const GARRISON_WAGE = 0.55;
export function garrisonCost(s: CampaignState, f: SettlementDef): number {
  const pol = policyEffects(kingdomOf(s, f.ownerKingdom));
  const mine = f.ownerClanId === 'player';
  return Math.round(f.garrison * GARRISON_WAGE * (1 + pol.garrisonWages + (mine ? feat(s.hero, 'garrison_wage') + partyPerk(s)('gar_wage') : 0)));
}
export function taxLines(s: CampaignState, f: SettlementDef): Line[] {
  const pol = policyEffects(kingdomOf(s, f.ownerKingdom));
  const mine = f.ownerClanId === 'player';
  const perk = partyPerk(s);
  const base = f.prosperity * (f.type === 'village' ? 0.05 : 0.036);
  const lines: Line[] = [{ k: 'stat.prosperity', v: Math.round(base) }];
  const mul = (k: string, m: number): void => { if (Math.abs(m) > 0.001) lines.push({ k, v: Math.round(base * m) }); };
  mul('stat.tax', TAX_RATE[f.taxLevel].tax - 1);
  mul('stat.loyalty', f.loyalty < 25 ? -0.8 : f.loyalty < 50 ? -0.25 : 0);
  mul('why.policies', pol.tax);
  if (mine) {
    mul('why.perks', perk('fief_rev') + perk('tax_bonus'));
    mul('why.culture', feat(s.hero, 'town_tax'));
    mul('why.governor', governorSkill(s, f) * 0.001);
    mul('why.tariffs', f.shipyardLevel > 0 ? perk('harbour_tax') : 0);
  }
  if ((f.raidedHours ?? 0) > 0) mul('why.raided', -1);
  return lines;
}
export const fiefTax = (s: CampaignState, f: SettlementDef): number => Math.max(0, sum(taxLines(s, f)));
export function governorSkill(s: CampaignState, f: SettlementDef): number {
  const fam = s.hero.family.find((m) => m.role === 'governor' && m.governorOf === f.id && m.alive);
  return fam ? 40 + Math.max(0, fam.age - 18) * 2 + (fam.education === 'steward' ? 40 : 0) : 0;
}

export interface FiefTrend { loyalty: Line[]; security: Line[]; prosperity: Line[]; militia: Line[]; food: Line[] }
/** Everything that moves a fief tomorrow, itemised for tooltips and applied by the daily tick. */
export function fiefTrend(s: CampaignState, f: SettlementDef): FiefTrend {
  const k = kingdomOf(s, f.ownerKingdom);
  const pol = policyEffects(k);
  const mine = f.ownerClanId === 'player';
  const perk = partyPerk(s);
  const lvl = (id: string): number => f.buildings.find((b) => b.id === id)?.level ?? 0;
  const villages = s.settlements.filter((v) => v.parentSettlementId === f.id);
  const fed = villages.filter((v) => !(v.raidedHours ?? 0)).length;
  const foreign = !!k && k.culture !== f.originalCulture;
  const tax = TAX_RATE[f.taxLevel];
  const gov = governorSkill(s, f);
  const clean = (l: Line[]): Line[] => l.filter((x) => Math.abs(x.v) > 0.004);
  const siege = !!f.siege;
  return {
    loyalty: clean([
      { k: 'why.drift', v: (55 - f.loyalty) * 0.04 }, { k: 'why.foreignRule', v: foreign ? -1.2 : 0 }, { k: 'stat.tax', v: tax.loyalty }, { k: 'why.policies', v: pol.loyalty }, { k: 'stat.security', v: f.security > 70 ? 0.4 : f.security < 35 ? -0.8 : 0 },
      { k: 'why.starving', v: f.food <= 0 ? -3 : 0 }, { k: 'why.governor', v: gov > 0 ? 1 : 0 }, { k: 'why.perks', v: mine ? perk('loyalty_day') + perk('loy_sec') : 0 }, { k: 'why.festival', v: f.continuousProject === 'festival' ? 1.5 : 0 },
    ]),
    security: clean([
      { k: 'why.drift', v: (50 - f.security) * 0.03 }, { k: 'stat.garrison', v: Math.min(2, f.garrison / 180) - 0.6 }, { k: 'why.policies', v: pol.security }, { k: 'why.perks', v: mine ? (perk('sec_bonus') * 8 + perk('loy_sec')) : 0 }, { k: 'why.siege', v: siege ? -3 : 0 },
    ]),
    prosperity: clean([
      { k: 'why.growth', v: Math.max(-6, (5600 - f.prosperity) * 0.001) }, { k: 'stat.food', v: f.food > 40 ? 2 : f.food <= 0 ? -8 : 0 }, { k: 'stat.tax', v: tax.prosperity }, { k: 'why.policies', v: pol.prosperity },
      { k: 'why.perks', v: mine ? perk('prosperity') * 20 : 0 }, { k: 'why.housing', v: f.continuousProject === 'housing' ? 3 : 0 }, { k: 'why.siege', v: siege ? -12 : 0 },
    ]),
    militia: clean([
      { k: 'why.base', v: 1.5 }, { k: 'why.retire', v: -f.militia * 0.012 }, { k: 'building.barracks', v: lvl('barracks') * 0.5 }, { k: 'why.policies', v: pol.militia }, { k: 'why.perks', v: mine ? perk('militia_day') + perk('militia_xp') + feat(s.hero, 'daily_militia') : 0 }, { k: 'why.drill', v: f.continuousProject === 'militia' ? 2 : 0 },
    ]),
    food: clean([
      { k: 'why.villages', v: siege ? 0 : fed * 6 + (f.type === 'castle' ? 5 : 3) }, { k: 'building.granary', v: lvl('granary') * 1.5 }, { k: 'why.people', v: -f.prosperity / 1500 }, { k: 'stat.garrison', v: -f.garrison / 60 }, { k: 'why.irrigation', v: f.continuousProject === 'irrigation' ? 3 : 0 },
    ]),
  };
}
export const foodStore = (f: SettlementDef): number => 80 + (f.buildings.find((b) => b.id === 'granary')?.level ?? 0) * 40;

export function workshopProfit(s: CampaignState, w: CampaignState['workshops'][number]): number {
  const t = townById(s, w.settlementId);
  const def = WORKSHOP_TYPES.find((x) => x.type === w.type);
  if (!t || !def) return 0;
  const raw = ITEMS[def.rawMaterial];
  // Cheap raw goods and a rich town make a shop pay; war with its owner closes the doors
  if (hostileTo(s, t.ownerKingdom)) return 0;
  const cost = priceFactor(s, t, raw);
  const pol = policyEffects(kingdomOf(s, t.ownerKingdom));
  const made = ITEMS[def.out.find((o) => o[0] !== '@')!];
  const gain = priceFactor(s, t, made);
  return Math.round(def.baseProfit * (t.prosperity / 5400) * clamp(1 + (gain - 1) * 0.8 - (cost - 1) * 0.75, -0.3, 1.6) * (1 + pol.production + partyPerk(s)('workshop_profit')) * (t.siege ? 0.2 : 1));
}
export const clanParties = (s: CampaignState): CampaignState['mapParties'] => s.mapParties.filter((p) => p.kind === 'companion');
export const clanPartyWage = (p: CampaignState['mapParties'][number]): number => Math.round(p.troops.reduce((v, t) => v + (TROOPS[t.troopId]?.wage ?? 1) * t.count, 0) * 0.7);
export const alleyIncome = (s: CampaignState, f: SettlementDef): number => Math.round((f.prosperity / 130) * (1 + s.hero.skills.roguery.level * 0.003) * (f.security > 75 ? 0.7 : 1));
export const caravanProfit = (s: CampaignState, c: CampaignState['caravans'][number]): number => {
  const lead = s.companions.find((x) => x.id === c.companionId);
  // A fixed road is safe and dull; avoiding every war costs some of the best markets
  const at = townById(s, c.routeId ?? undefined);
  if (at && hostileTo(s, at.ownerKingdom)) return 0;
  return Math.round((55 + (lead?.skills.trade ?? 20) * 0.7) * (c.routeId ? 0.9 : 1) * (c.avoidWar === false ? 1.12 : 1) * (1 + partyPerk(s)('caravan_profit') + partyPerk(s)('trade_spd')));
};

export function financeLines(s: CampaignState): Line[] {
  const lines: Line[] = [{ k: 'fin.wages', v: -computeDailyWage(s) }];
  myFiefs(s).forEach((f) => {
    lines.push({ k: 'fin.tax', v: fiefTax(s, f), p: { place: f.name } });
    s.settlements.filter((v) => v.parentSettlementId === f.id).forEach((v) => lines.push({ k: 'fin.tax', v: fiefTax(s, v), p: { place: v.name } }));
    lines.push({ k: 'fin.garrison', v: -garrisonCost(s, f), p: { place: f.name } });
  });
  s.workshops.forEach((w) => lines.push({ k: 'fin.workshop', v: workshopProfit(s, w), p: { place: townById(s, w.settlementId)?.name ?? '' } }));
  clanParties(s).forEach((p) => lines.push({ k: 'fin.clanParty', v: -clanPartyWage(p), p: { name: p.leaderName } }));
  s.alleys.forEach((id) => { const f = townById(s, id); if (f) lines.push({ k: 'fin.alley', v: alleyIncome(s, f), p: { place: f.name } }); });
  s.caravans.forEach((c) => lines.push({ k: 'fin.caravan', v: caravanProfit(s, c), p: { name: c.leaderName } }));
  if (s.service.kind === 'ruler') lines.push({ k: 'fin.crown', v: Math.round(myPolicies(s).crownGold) });
  const k = kingdomOf(s, allegiance(s));
  if (k && s.service.kind === 'ruler') {
    const out = (Object.values(k.tribute) as number[]).reduce((v, x) => v + x, 0);
    const inc = s.kingdoms.reduce((v, o) => v + (o.tribute[k.id] ?? 0), 0);
    if (inc - out) lines.push({ k: 'fin.tribute', v: inc - out });
  }
  return lines.filter((l) => l.v !== 0);
}

export function influenceLines(s: CampaignState): Line[] {
  if (s.service.kind === 'none') return [];
  const pol = myPolicies(s);
  return [
    { k: 'why.base', v: s.service.kind === 'mercenary' ? 0 : 0.5 + clanTier(s) * 0.3 }, { k: 'why.fiefs', v: s.service.kind === 'mercenary' ? 0 : myFiefs(s).length * 0.5 },
    { k: 'why.policies', v: s.service.kind === 'ruler' ? pol.influenceRuler : s.service.kind === 'vassal' ? pol.influenceClan : 0 }, { k: 'why.perks', v: partyPerk(s)('inf_day') },
  ].filter((l) => l.v !== 0);
}

// ---------------------------------------------------------------------------------------------
// Growth
// ---------------------------------------------------------------------------------------------

export const xpForLevel = (level: number): number => 220 + level * level * 60;
/** Experience goes to a skill and, a fifth of it, to the character's level. */
export function grantSkillXp(s: CampaignState, skill: SkillId, amount: number): void {
  const h = s.hero;
  const st = h.skills[skill];
  const rate = learningRateForSkill(h.attributes[SKILL_MAP[skill].attribute], st.focus, st.level);
  st.xp += amount * rate;
  while (st.level < 300 && st.xp >= xpForNextSkillLevel(st.level)) {
    st.xp -= xpForNextSkillLevel(st.level);
    st.level++;
  }
  grantHeroXp(s, amount * 0.3);
}
export function grantHeroXp(s: CampaignState, amount: number): void {
  const h = s.hero;
  h.xp += amount;
  while (h.xp >= xpForLevel(h.level)) {
    h.xp -= xpForLevel(h.level);
    h.level++;
    h.focusPoints++;
    if (h.level % 4 === 0) h.attributePoints++;
    log(s, 'log.level', { n: h.level });
  }
}
export function gainRenown(s: CampaignState, amount: number): void {
  const before = clanTier(s);
  s.hero.renown = Math.max(0, s.hero.renown + Math.round(amount * (1 + partyPerk(s)('renown_mult')) * 10) / 10);
  if (clanTier(s) > before) log(s, 'log.tier', { n: clanTier(s) });
}
export function changeRelation(s: CampaignState, heroId: string, amount: number): void {
  const h = heroById(s, heroId);
  if (!h || !amount) return;
  const v = amount > 0 ? amount * (1 + partyPerk(s)('rel_gain') + s.hero.skills.charm.level * 0.002) : amount;
  h.relation = clamp(Math.round(h.relation + v), -100, 100);
  const c = s.nobleClans.find((x) => x.id === h.clanId);
  if (c) c.relation = clamp(Math.round(c.relation + v * 0.5), -100, 100);
}
export const changeRealm = (s: CampaignState, k: KingdomId, v: number): void => { s.relations[k] = clamp(Math.round((s.relations[k] ?? 0) + v), -100, 100); };
export function refreshHero(s: CampaignState): void {
  s.hero.maxHp = heroMaxHp(partyPerk(s));
  s.hero.hp = Math.min(s.hero.hp, s.hero.maxHp);
}
/** Recomputes everything the HUD shows after any change. */
export function refresh(s: CampaignState): void {
  refreshHero(s);
  s.partySpeed = computePartySpeed(s);
  s.morale = computeMorale(s);
  s.foodDays = foodDays(s);
}
export const itemOf = (s: CampaignState, id: string) => findItem(s)(id);
/** Runs a change on a private copy and refreshes derived figures; the caller's state is untouched. */
export function mutate(state: CampaignState, fn: (d: CampaignState) => void): CampaignState {
  const d = structuredClone(state);
  fn(d);
  refresh(d);
  return d;
}
export const heroPerkOf = (s: CampaignState): ((k: string) => number) => partyPerk(s);
