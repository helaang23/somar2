import { BANDIT_FACTIONS, CULTURES, INITIAL_KINGDOMS, MINOR_CLANS, TROOPS } from '../data/cultures';
import { INITIAL_SMITHING_ORDERS, ITEMS, SMITHING_PARTS } from '../data/items';
import { generateChildName, generateDynamicEpithet, generatePersonName } from '../data/nameGenerator';
import { BACKGROUND_STAGES, SKILLS, SKILL_MAP, xpForNextSkillLevel } from '../data/skills';
import type {
  ActiveBattleSetup,
  AttributeId,
  BannerConfig,
  CampaignState,
  CharacterAppearance,
  CouncilVote,
  CultureId,
  HeroCharacter,
  ItemDef,
  KingdomId,
  MapParty,
  PartyTroopStack,
  SkillId,
  SkillState,
  TraitId,
} from '../data/types';
import { INITIAL_COMPANIONS, INITIAL_QUESTS, INITIAL_SETTLEMENTS, getCampaignBiome } from '../data/world';

export const SEASON_NAMES = ['Spring', 'Summer', 'Autumn', 'Winter'] as const;

export function createInitialHero(
  name: string,
  culture: CultureId,
  backgroundChoiceIds: string[],
  appearance: CharacterAppearance,
  banner: BannerConfig
): HeroCharacter {
  const attributes: Record<AttributeId, number> = {
    vig: 2, ctr: 2, end: 2, cng: 2, soc: 2, int: 2,
  };
  const skills: Record<SkillId, SkillState> = {} as Record<SkillId, SkillState>;
  SKILLS.forEach((s) => {
    skills[s.id] = { level: 10, xp: 0, focus: 0, unlockedPerks: [] };
  });
  const traits: Record<TraitId, number> = {
    honor: 0, mercy: 0, valor: 0, generosity: 0, calculating: 0,
  };

  let gold = 950;
  for (const id of backgroundChoiceIds) {
    for (const stage of BACKGROUND_STAGES) {
      const ch = stage.choices.find((c) => c.id === id);
      if (!ch) continue;
      Object.entries(ch.attrBonus).forEach(([k, v]) => {
        attributes[k as AttributeId] += v || 0;
      });
      Object.entries(ch.skillBonus).forEach(([k, v]) => {
        skills[k as SkillId].level += v || 0;
        skills[k as SkillId].focus = Math.min(5, skills[k as SkillId].focus + 1);
      });
      Object.entries(ch.traitBonus).forEach(([k, v]) => {
        traits[k as TraitId] = Math.max(-2, Math.min(2, traits[k as TraitId] + (v || 0)));
      });
      if (ch.denarBonus) gold += ch.denarBonus;
    }
  }

  // Starting equipment matching culture flavor
  const starterWeapon =
    culture === 'qazari' ? 'scimitar_qazari' :
    culture === 'skarheim' ? 'axe_skarheim' :
    culture === 'brevand' ? 'broadsword_brevand' :
    culture === 'gaeloc' ? 'spathion_plain' :
    culture === 'volgrad' ? 'axe_skarheim' :
    'spathion_plain';

  const starterRanged =
    culture === 'gaeloc' ? 'bow_yew' :
    culture === 'khorgan' ? 'bow_steppe' :
    culture === 'brevand' ? 'crossbow_arbalest' :
    'javelin_qazari';

  const starterHelm =
    culture === 'qazari' ? 'helm_turban' :
    culture === 'brevand' ? 'helm_spangen' :
    'helm_nasal';

  const hero: HeroCharacter = {
    id: 'hero_player',
    name: name.trim() || generatePersonName(culture, appearance.gender),
    title: 'Free Captain',
    culture,
    kingdom: 'player_kingdom',
    appearance,
    banner,
    level: 1,
    xp: 0,
    hp: 100,
    maxHp: 100,
    stamina: 100,
    maxStamina: 100,
    attributePoints: 2,
    focusPoints: 3,
    attributes,
    skills,
    traits,
    loadouts: {
      battle: {
        head: starterHelm,
        cape: 'cape_wool',
        body: 'body_brigandine',
        hands: 'hands_leather',
        legs: 'legs_boots',
        mount: 'mount_rouncy',
        harness: 'harness_leather',
        weapon0: starterWeapon,
        weapon1: culture === 'skarheim' ? 'shield_raven' : 'shield_heater',
        weapon2: starterRanged,
        weapon3: 'spear_ash',
      },
      civilian: {
        cape: 'cape_wool',
        body: 'body_tunic',
        hands: 'hands_leather',
        legs: 'legs_boots',
        weapon0: 'dagger_imperial',
        weapon1: 'throwing_knife',
      },
      stealth: {
        cape: 'cape_wool',
        body: 'body_tunic',
        hands: 'hands_leather',
        legs: 'legs_boots',
        weapon0: 'dagger_imperial',
        weapon1: 'throwing_knife',
        weapon2: 'stones_pouch',
      },
    },
    activeLoadout: 'battle',
    renown: 20,
    influence: 15,
    gold,
    fatherName: generatePersonName(culture, 'male', 11),
    motherName: generatePersonName(culture, 'female', 19),
    children: [],
  };
  hero.title = generateDynamicEpithet(hero);
  return hero;
}

export function createStarterTroops(culture: CultureId): PartyTroopStack[] {
  const byCulture: Record<CultureId, PartyTroopStack[]> = {
    aurelia: [
      { troopId: 'aurelia_t3_legion', count: 10, wounded: 0 },
      { troopId: 'aurelia_t2_arc', count: 6, wounded: 0 },
      { troopId: 'aurelia_t3_scout', count: 4, wounded: 0 },
    ],
    brevand: [
      { troopId: 'brevand_t4_foot', count: 8, wounded: 0 },
      { troopId: 'brevand_t3_xbow', count: 6, wounded: 0 },
      { troopId: 'brevand_n5_knight', count: 3, wounded: 0 },
    ],
    qazari: [
      { troopId: 'qazari_t3_skirm', count: 10, wounded: 0 },
      { troopId: 'qazari_t3_cav', count: 6, wounded: 0 },
      { troopId: 'qazari_t1_rec', count: 4, wounded: 0 },
    ],
    gaeloc: [
      { troopId: 'gaeloc_t3_bow', count: 8, wounded: 0 },
      { troopId: 'gaeloc_t3_falx', count: 8, wounded: 0 },
      { troopId: 'gaeloc_t1_rec', count: 4, wounded: 0 },
    ],
    volgrad: [
      { troopId: 'volgrad_t4_wall', count: 8, wounded: 0 },
      { troopId: 'volgrad_t3_hunter', count: 6, wounded: 0 },
      { troopId: 'volgrad_m_raider', count: 4, wounded: 0 },
    ],
    khorgan: [
      { troopId: 'khorgan_t4_harc', count: 8, wounded: 0 },
      { troopId: 'khorgan_t1_rec', count: 8, wounded: 0 },
    ],
    skarheim: [
      { troopId: 'skarheim_t3_reaver', count: 10, wounded: 0 },
      { troopId: 'skarheim_t4_huscarl', count: 5, wounded: 0 },
      { troopId: 'skarheim_t1_rec', count: 5, wounded: 0 },
    ],
  };
  return byCulture[culture].map((s) => ({ ...s }));
}

export function createInitialMapParties(): MapParty[] {
  const parties: MapParty[] = [];

  // Patrols for all 11 bandit factions (including 2 naval corsair fleets)
  const banditCoords: [number, number][] = [
    [-2, -6], [-28, 16], [-42, -16], [36, -6], [58, 6],
    [-40, -52], [18, 8], [-58, -4], [38, 42], [6, 56], [-30, -78],
  ];
  BANDIT_FACTIONS.forEach((bf, i) => {
    const [x, z] = banditCoords[i] || [0, 0];
    parties.push({
      id: `party_${bf.id}`,
      name: bf.name,
      kind: bf.isNaval ? 'naval_raider' : 'bandit',
      factionId: bf.id,
      x,
      z,
      vx: 0,
      vz: 0,
      speed: bf.isNaval ? 4.4 : 3.2,
      size: bf.baseSize,
      troops: [{ troopId: bf.troopId, count: bf.baseSize, wounded: 0 }],
      isNaval: bf.isNaval,
      leaderName: bf.leaderTitle,
      relation: -40,
      patrolAngle: i * 1.1,
    });
  });

  // Major Kingdom Lord Parties
  const majorTowns = INITIAL_SETTLEMENTS.filter((s) => s.type !== 'village');
  INITIAL_KINGDOMS.forEach((k, i) => {
    const home = majorTowns.find((t) => t.id === k.homeSettlementId) || majorTowns[i % majorTowns.length];
    const primaryTroop =
      k.culture === 'aurelia' ? 'aurelia_t3_legion' :
      k.culture === 'brevand' ? 'brevand_t4_foot' :
      k.culture === 'qazari' ? 'qazari_t3_cav' :
      k.culture === 'gaeloc' ? 'gaeloc_t3_bow' :
      k.culture === 'volgrad' ? 'volgrad_t4_wall' :
      k.culture === 'khorgan' ? 'khorgan_t4_harc' :
      'skarheim_t3_reaver';
    parties.push({
      id: `lord_${k.id}`,
      name: `${k.rulerName}'s Host`,
      kind: 'lord',
      kingdom: k.id,
      x: home.x + 6,
      z: home.z + 5,
      vx: 0,
      vz: 0,
      speed: 3.8,
      size: 62,
      troops: [{ troopId: primaryTroop, count: 52, wounded: 0 }],
      isNaval: false,
      homeSettlementId: home.id,
      targetSettlementId: home.id,
      leaderName: k.rulerName,
      relation: 8,
      patrolAngle: i * 0.7,
    });
  });

  return parties;
}

export function createInitialCouncilVotes(): CouncilVote[] {
  return [
    {
      id: 'vote_policy_1',
      title: 'Enact Golden Road Charter (+10% Caravan Profit)',
      type: 'policy',
      options: [
        { label: 'Pass Charter', supportPct: 70, supporterNames: ['House Ostia', 'Banu-Hulyan'] },
        { label: 'Oppose Charter', supportPct: 30, supporterNames: ['Volkovich'] },
        { label: 'Abstain', supportPct: 0, supporterNames: [] },
      ],
      resolved: false,
      costInfluence: 35,
    },
    {
      id: 'vote_peace_1',
      title: 'Propose Truce With Western Aurelia',
      type: 'peace',
      options: [
        { label: 'Accept Truce', supportPct: 30, supporterNames: ['Lady Sabina'] },
        { label: 'Continue Campaign', supportPct: 70, supporterNames: ['Imperator Voren', 'Baron Bertrand'] },
        { label: 'Demand Tribute', supportPct: 0, supporterNames: [] },
      ],
      resolved: false,
      costInfluence: 45,
      targetKingdom: 'aurelia_west',
    },
  ];
}

export function createNewCampaign(hero: HeroCharacter): CampaignState {
  const startSettlement = INITIAL_SETTLEMENTS.find((s) => s.originalCulture === hero.culture && s.type !== 'village') || INITIAL_SETTLEMENTS[0];
  const shipType = CULTURES[hero.culture].shipType === 'none' ? 'roundship' : CULTURES[hero.culture].shipType;

  const state: CampaignState = {
    version: 1,
    slotName: `${hero.name} (${CULTURES[hero.culture].name})`,
    savedAt: Date.now(),
    clock: { day: 1, season: 0, year: 1084, hour: 10, speed: 0 },
    hero,
    partyX: startSettlement.x + 5,
    partyZ: startSettlement.z + 5,
    partyTargetX: null,
    partyTargetZ: null,
    partyOnShip: false,
    currentShipType: shipType,
    morale: 68,
    foodDays: 14,
    partySpeed: 4.8,
    troops: createStarterTroops(hero.culture),
    captives: [],
    inventory: [
      { uid: 'inv_1', itemId: 'spathion_fine', count: 1 },
      { uid: 'inv_2', itemId: 'menavlion_solmar', count: 1 },
      { uid: 'inv_3', itemId: 'body_hauberk', count: 1 },
      { uid: 'inv_4', itemId: 'mace_flanged', count: 1 },
      { uid: 'inv_5', itemId: 'good_grain', count: 12 },
      { uid: 'inv_6', itemId: 'good_olives', count: 5 },
      { uid: 'inv_7', itemId: 'good_amber', count: 2 },
      { uid: 'inv_8', itemId: 'good_iron_ore', count: 8 },
      { uid: 'inv_9', itemId: 'good_charcoal', count: 8 },
      { uid: 'inv_10', itemId: 'throwing_axe_north', count: 1 },
      { uid: 'inv_11', itemId: 'helm_aurelia_plume', count: 1 },
    ],
    companions: INITIAL_COMPANIONS.map((c) => ({ ...c, loadout: { ...c.loadout }, skills: { ...c.skills } })),
    settlements: INITIAL_SETTLEMENTS.map((s) => ({
      ...s,
      formerNames: [...s.formerNames],
      boundVillageIds: [...s.boundVillageIds],
      localGoods: [...s.localGoods],
      buildings: s.buildings.map((b) => ({ ...b })),
      notables: s.notables.map((n) => ({ ...n })),
    })),
    kingdoms: INITIAL_KINGDOMS.map((k) => ({ ...k, atWarWith: [...k.atWarWith], policies: [...k.policies], banner: { ...k.banner } })),
    minorClans: MINOR_CLANS.map((m) => ({ ...m })),
    mapParties: createInitialMapParties(),
    workshops: [],
    caravans: [],
    quests: INITIAL_QUESTS.map((q) => ({ ...q })),
    councilVotes: createInitialCouncilVotes(),
    smithingOrders: INITIAL_SMITHING_ORDERS.map((o) => ({ ...o })),
    smithingMaterials: { ore: 10, iron: 12, steel: 6, fine_steel: 2, oak: 12, charcoal: 14 },
    unlockedSmithParts: SMITHING_PARTS.filter((p) => p.tier <= 3).map((p) => p.id),
    currentSettlementId: null,
    relations: {
      aurelia_north: 6,
      aurelia_south: 8,
      aurelia_west: 4,
      brevand: 5,
      qazari: 6,
      gaeloc: 7,
      volgrad: 4,
      khorgan: 3,
      skarheim: 2,
    },
    logs: [
      { day: 1, text: `Arrived near ${startSettlement.name} under the fractured golden sun of Solmar.` },
    ],
  };
  state.partySpeed = computePartySpeed(state);
  return state;
}

export function getPartyCounts(troops: PartyTroopStack[]): { healthy: number; wounded: number; total: number } {
  let healthy = 0;
  let wounded = 0;
  for (const s of troops) {
    healthy += Math.max(0, s.count - s.wounded);
    wounded += Math.max(0, s.wounded);
  }
  return { healthy, wounded, total: healthy + wounded };
}

export function getPartyCapacity(state: CampaignState): number {
  const base = 30;
  const lead = state.hero.skills.leadership.level * 0.4;
  const steward = state.hero.skills.steward.level * 0.6;
  const qm = state.companions.find((c) => c.recruited && c.role === 'quartermaster');
  const qmBonus = qm ? (qm.skills.steward || 20) * 0.35 : 0;
  const renownBonus = state.hero.renown * 0.1;
  return Math.floor(base + lead + steward + qmBonus + renownBonus);
}

export function computePartySpeed(state: CampaignState): number {
  const { total } = getPartyCounts(state.troops);
  let mountedCount = 0;
  for (const s of state.troops) {
    if (TROOPS[s.troopId]?.mounted) mountedCount += s.count;
  }
  const cavRatio = total > 0 ? mountedCount / total : 0;
  const ridingBonus = state.hero.skills.riding.level * 0.012;
  const scout = state.companions.find((c) => c.recruited && c.role === 'scout');
  const scoutBonus = scout ? (scout.skills.scouting || 20) * 0.008 : 0;
  const biome = getCampaignBiome(state.partyX, state.partyZ);

  let terrainPenalty = 0;
  if (biome === 'forest') {
    terrainPenalty = state.hero.culture === 'gaeloc' ? 0.35 : 0.7;
  } else if (biome === 'desert') {
    terrainPenalty = state.hero.culture === 'qazari' ? 0 : 0.45;
  } else if (biome === 'snow') {
    terrainPenalty = state.hero.culture === 'volgrad' ? 0.15 : 0.5;
  } else if (biome === 'mountain') {
    terrainPenalty = 0.85;
  }

  let speed = 4.2 + cavRatio * 1.6 + ridingBonus + scoutBonus - terrainPenalty;
  if (state.partyOnShip) {
    speed = 5.4 + (state.hero.culture === 'skarheim' ? 0.6 : 0);
  }
  return Math.max(2.6, Math.min(7.8, Math.round(speed * 10) / 10));
}

export function computeDailyWage(state: CampaignState): number {
  let raw = 0;
  for (const s of state.troops) {
    raw += (TROOPS[s.troopId]?.wage || 3) * s.count;
  }
  if (state.hero.culture === 'qazari') raw *= 1.05;
  const qm = state.companions.find((c) => c.recruited && c.role === 'quartermaster');
  if (qm) raw *= 0.88;
  return Math.max(0, Math.round(raw));
}

export function computeDailyPassiveIncome(state: CampaignState): number {
  const ws = state.workshops.reduce((sum, w) => sum + w.dailyProfit, 0);
  const cv = state.caravans.reduce((sum, c) => sum + c.dailyProfit, 0);
  const fief = state.settlements
    .filter((s) => s.ownerKingdom === 'player_kingdom' && s.type !== 'village')
    .reduce((sum, s) => sum + Math.round(s.prosperity * 0.06), 0);
  return ws + cv + fief;
}

export function getClanTierInfo(renown: number): { tier: number; nextRenownReq: number } {
  const thresholds = [0, 50, 150, 350, 900, 2350, 6150];
  let tier = 0;
  for (let i = 1; i < thresholds.length; i++) {
    if (renown >= thresholds[i]) tier = i;
  }
  const nextRenownReq = thresholds[Math.min(thresholds.length - 1, tier + 1)] || thresholds[thresholds.length - 1];
  return { tier, nextRenownReq };
}

export function computeFinanceBreakdown(state: CampaignState): {
  fiefTaxes: number;
  workshopIncome: number;
  caravanIncome: number;
  mercStipend: number;
  totalIncome: number;
  partyWages: number;
  garrisonWages: number;
  totalExpenses: number;
  netChange: number;
} {
  const workshopIncome = state.workshops.reduce((sum, w) => sum + w.dailyProfit, 0);
  const caravanIncome = state.caravans.reduce((sum, c) => sum + c.dailyProfit, 0);
  const playerFiefs = state.settlements.filter((s) => s.ownerKingdom === 'player_kingdom' && s.type !== 'village');
  const fiefTaxes = playerFiefs.reduce((sum, s) => sum + Math.round(s.prosperity * 0.06), 0);
  const mercStipend = 0;
  const totalIncome = fiefTaxes + workshopIncome + caravanIncome + mercStipend;
  const partyWages = computeDailyWage(state);
  const garrisonWages = playerFiefs.reduce((sum, s) => sum + Math.round(s.garrison * 4), 0);
  const totalExpenses = partyWages + garrisonWages;
  return {
    fiefTaxes,
    workshopIncome,
    caravanIncome,
    mercStipend,
    totalIncome,
    partyWages,
    garrisonWages,
    totalExpenses,
    netChange: totalIncome - totalExpenses,
  };
}

export function grantSkillXp(hero: HeroCharacter, skillId: SkillId, amount: number): { leveledUp: boolean; heroLevelUp: boolean } {
  const sk = hero.skills[skillId];
  const def = SKILL_MAP[skillId];
  const attr = hero.attributes[def.attribute];
  const cap = attr * 18 + sk.focus * 32 + 25;
  const mult = sk.level >= cap ? 0.15 : 0.8 + attr * 0.2 + sk.focus * 0.7;
  sk.xp += amount * mult;
  let leveledUp = false;
  while (sk.xp >= xpForNextSkillLevel(sk.level) && sk.level < 300) {
    sk.xp -= xpForNextSkillLevel(sk.level);
    sk.level += 1;
    leveledUp = true;
  }

  hero.xp += amount * 0.5;
  let heroLevelUp = false;
  const heroNeed = 180 + hero.level * 140;
  if (hero.xp >= heroNeed) {
    hero.xp -= heroNeed;
    hero.level += 1;
    hero.focusPoints += 1;
    if (hero.level % 4 === 0) {
      hero.attributePoints += 1;
    }
    hero.maxHp = 100 + hero.level * 2 + hero.skills.athletics.level * 0.25;
    hero.hp = Math.min(hero.maxHp, hero.hp + 15);
    heroLevelUp = true;
  }

  if (leveledUp) {
    hero.title = generateDynamicEpithet(hero);
  }
  return { leveledUp, heroLevelUp };
}

export function resolveItemDef(itemId: string, inventory?: { itemId: string; customItem?: ItemDef }[]): ItemDef | undefined {
  if (ITEMS[itemId]) return ITEMS[itemId];
  const found = inventory?.find((i) => i.itemId === itemId && i.customItem);
  return found?.customItem;
}

export function advanceCampaignDay(state: CampaignState): CampaignState {
  const next: CampaignState = {
    ...state,
    clock: { ...state.clock },
    hero: { ...state.hero, children: state.hero.children.map((c) => ({ ...c })) },
    troops: state.troops.map((t) => ({ ...t })),
    settlements: state.settlements.map((s) => ({ ...s })),
    quests: state.quests.map((q) => ({ ...q })),
    logs: [...state.logs],
  };

  next.clock.day += 1;
  let agedUp = false;
  if (next.clock.day > 21) {
    next.clock.day = 1;
    next.clock.season = ((next.clock.season + 1) % 4) as 0 | 1 | 2 | 3;
    if (next.clock.season === 0) {
      next.clock.year += 1;
      agedUp = true;
    }
  }

  // Aging & Dynasty child growth
  if (agedUp) {
    next.hero.appearance = { ...next.hero.appearance, age: next.hero.appearance.age + 1 };
    next.hero.children.forEach((c) => { c.age += 1; });
    if (next.hero.spouseId && next.hero.children.length < 4 && Math.random() < 0.38) {
      const gender = Math.random() < 0.5 ? 'male' : 'female';
      const childName = generateChildName(next.hero.culture, 'aurelia', gender, next.hero.name);
      const isTwin = Math.random() < 0.12;
      next.hero.children.push({
        id: `child_${Date.now()}_${Math.random()}`,
        name: childName,
        age: 0,
        gender,
        culture: next.hero.culture,
        twin: isTwin,
      });
      next.logs.unshift({ day: next.clock.day, text: isTwin ? `Twin heirs were born! ${childName} joins your house.` : `A child named ${childName} was born to your house.` });
    }
  }

  // Wages & income
  const wage = computeDailyWage(next);
  const income = computeDailyPassiveIncome(next);
  const net = income - wage;
  next.hero.gold = Math.max(0, next.hero.gold + net);

  // Food consumption
  const { total } = getPartyCounts(next.troops);
  const grainStack = next.inventory.find((i) => i.itemId === 'good_grain' || i.itemId === 'good_olives' || i.itemId === 'good_fish');
  if (grainStack && total > 0 && Math.random() < 0.65) {
    grainStack.count = Math.max(0, grainStack.count - 1);
  }
  const foodItems = next.inventory.filter((i) => ['good_grain', 'good_olives', 'good_fish'].includes(i.itemId)).reduce((sum, i) => sum + i.count, 0);
  next.foodDays = total > 0 ? Math.min(99, Math.round((foodItems * 6) / Math.max(4, total))) : 30;

  // Morale & Wound Healing (boosted by Surgeon companion + Medicine)
  const surgeon = next.companions.find((c) => c.recruited && c.role === 'surgeon');
  const healChance = 0.25 + next.hero.skills.medicine.level * 0.004 + (surgeon ? 0.25 : 0);
  next.troops.forEach((t) => {
    if (t.wounded > 0 && Math.random() < healChance) {
      t.wounded -= 1;
    }
  });
  next.hero.hp = Math.min(next.hero.maxHp, next.hero.hp + (surgeon ? 18 : 10));
  next.hero.stamina = next.hero.maxStamina;
  if (next.foodDays === 0) {
    next.morale = Math.max(15, next.morale - 6);
  } else if (next.morale < 75) {
    next.morale = Math.min(95, next.morale + 1);
  }

  // Influence trickle
  next.hero.influence = Math.round((next.hero.influence + 1 + next.hero.renown * 0.01) * 10) / 10;

  // Settlement gentle drift
  next.settlements.forEach((s) => {
    if (s.type !== 'village') {
      const bonus = s.ownerKingdom === 'gaeloc' ? 1 : 0;
      s.militia = Math.min(280, s.militia + bonus + (Math.random() < 0.25 ? 1 : 0));
    }
  });

  // Quests timer
  next.quests.forEach((q) => {
    if (!q.completed && q.daysLeft > 0) q.daysLeft -= 1;
  });

  next.partySpeed = computePartySpeed(next);
  return next;
}

export function buildQuickBattleSetup(
  type: ActiveBattleSetup['type'],
  state?: CampaignState
): ActiveBattleSetup {
  if (type === 'siege') {
    return {
      type: 'siege',
      title: 'Siege of Voren Citadel',
      enemyName: 'Western Aurelia Garrison',
      enemyKingdom: 'aurelia_west',
      biome: 'meadow',
      isSiegeAttacker: true,
      playerTroops: state?.troops?.length ? state.troops : createStarterTroops('aurelia'),
      enemyTroops: [
        { troopId: 'aurelia_t3_legion', count: 14, wounded: 0 },
        { troopId: 'aurelia_t4_xbow', count: 8, wounded: 0 },
      ],
    };
  }
  if (type === 'naval') {
    return {
      type: 'naval',
      title: 'Skirmish in Qazar Bay',
      enemyName: 'Korsair Teluk Qazar',
      enemyKingdom: 'bandit',
      biome: 'sea',
      shipType: state?.currentShipType || 'dromon',
      playerTroops: state?.troops?.length ? state.troops : createStarterTroops('skarheim'),
      enemyTroops: [
        { troopId: 'bandit_corsair', count: 14, wounded: 0 },
        { troopId: 'bandit_sea', count: 6, wounded: 0 },
      ],
    };
  }
  if (type === 'arena') {
    return {
      type: 'arena',
      title: 'Solmar Grand Arena',
      enemyName: 'Arena Champions',
      enemyKingdom: 'bandit',
      biome: 'desert',
      arenaRound: 1,
      playerTroops: [{ troopId: 'aurelia_t2_inf', count: 3, wounded: 0 }],
      enemyTroops: [{ troopId: 'bandit_mountain', count: 4, wounded: 0 }],
    };
  }
  return {
    type: 'field',
    title: 'Battle of the Golden Ridge',
    enemyName: 'Northern Host',
    enemyKingdom: 'aurelia_north',
    biome: 'meadow',
    playerTroops: state?.troops?.length ? state.troops : createStarterTroops('brevand'),
    enemyTroops: [
      { troopId: 'aurelia_t3_legion', count: 12, wounded: 0 },
      { troopId: 'aurelia_t2_arc', count: 7, wounded: 0 },
      { troopId: 'aurelia_t3_scout', count: 5, wounded: 0 },
    ],
  };
}
