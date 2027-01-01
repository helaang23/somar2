import { CULTURE_PROFILES } from '../data/cultureProfiles';
import { BANDIT_FACTIONS, CULTURES, INITIAL_KINGDOMS, MINOR_CLANS } from '../data/cultures';
import { seedRelics } from './quests';
import { INITIAL_SMITHING_ORDERS, SMITHING_PARTS } from '../data/items';
import { BACKGROUND_STAGES, SKILLS } from '../data/skills';
import type {
  AttributeId, BannerConfig, CampaignRules, CampaignState, CharacterAppearance, CultureId, EquipSlot, FamilyMember, HeroCharacter, KingdomDef,
  MapParty, NobleClan, NpcHero, PartyTroopStack, SettlementDef, SkillId, SkillState, TraitId,
} from '../data/types';
import { INITIAL_COMPANIONS, INITIAL_SETTLEMENTS } from '../data/world';
import { HOUSE_LIST, familyName, firstName, houseName } from '../data/nameGenerator';
import { hashSeed, rng } from '../three/faceDna';
import { START_YEAR } from './clock';
import { newUid, seedMarket } from './economy';

export const SAVE_VERSION = 4;
/** Fields added after the first version 2 saves; loading an older one fills them in. */
export const WAR_DEFAULTS = (): Pick<CampaignState, 'clanWars' | 'truces' | 'fieldBattles' | 'meeting' | 'chronicle' | 'clanOrders' | 'alleys' | 'known'> => ({ clanWars: [], truces: {}, fieldBattles: [], meeting: null, chronicle: [], clanOrders: { raid: false, donate: true, join: true, naval: true }, alleys: [], known: [] });

export const NO_TRAITS = (): Record<TraitId, number> => ({ honor: 0, mercy: 0, valor: 0, generosity: 0, calculating: 0 });
const pickFrom = <T,>(a: readonly T[], r: () => number): T => a[Math.floor(r() * a.length)];

/** Poor clothes and whatever the backstory put in the hero's hands; total armour 9 to 13. */
export function starterKit(bg: string[]): { battle: Partial<Record<EquipSlot, string>>; mule: boolean } {
  const youth = bg.find((b) => b.startsWith('bg2_'));
  const weapon = youth === 'bg2_smith' ? 'club_oak' : youth === 'bg2_squire' ? 'sword_rusty' : youth === 'bg2_hunter' ? 'axe_hatchet' : 'sword_rusty';
  const battle: Partial<Record<EquipSlot, string>> = { body: 'body_tunic', legs: 'legs_shoes', weapon0: weapon };
  if (youth === 'bg2_hunter') { battle.weapon1 = 'bow_hunting'; battle.head = 'head_cap'; } else battle.weapon1 = 'shield_plank';
  const mule = bg.includes('bg0_merchant');
  if (mule) battle.mount = 'mount_mule';
  return { battle, mule };
}

export function createInitialHero(name: string, culture: CultureId, bg: string[], appearance: CharacterAppearance, banner: BannerConfig): HeroCharacter {
  const attributes: Record<AttributeId, number> = { vig: 2, ctr: 2, end: 2, cng: 2, soc: 2, int: 2 };
  const skills = Object.fromEntries(SKILLS.map((s) => [s.id, { level: 10, xp: 0, focus: 0, unlockedPerks: [] }])) as unknown as Record<SkillId, SkillState>;
  const traits = NO_TRAITS();
  let gold = 120;
  BACKGROUND_STAGES.forEach((stage) => stage.choices.forEach((ch) => {
    if (!bg.includes(ch.id)) return;
    (Object.entries(ch.attrBonus) as [AttributeId, number][]).forEach(([k, v]) => { attributes[k] += v; });
    (Object.entries(ch.skillBonus) as [SkillId, number][]).forEach(([k, v]) => {
      // Two chapters in the same craft still leave a novice: nobody starts above 40
      skills[k].level = Math.min(40, skills[k].level + Math.round(v * 0.9));
      skills[k].focus = Math.min(5, skills[k].focus + 1);
    });
    (Object.entries(ch.traitBonus) as [TraitId, number][]).forEach(([k, v]) => { traits[k] = Math.max(-2, Math.min(2, traits[k] + v)); });
    gold += Math.round((ch.denarBonus ?? 0) * 0.1);
  }));
  const kit = starterKit(bg);
  const seed = hashSeed(name + culture);
  const r = rng(seed);
  const c = CULTURES[culture];
  const surname = familyName(culture, 'male', r);
  const kin = (relation: FamilyMember['relation'], gender: 'male' | 'female', age: number, alive: boolean): FamilyMember => ({
    id: `fam_${relation}_${Math.floor(r() * 1e6)}`, name: `${pickFrom(CULTURE_PROFILES[culture].namingPool[gender], r)} ${surname}`, relation, gender, culture, age,
    seed: Math.floor(r() * 1e9), alive, education: 'none', role: 'none', bond: 40 + Math.floor(r() * 30), traits: { ...NO_TRAITS(), honor: Math.round(r() * 2 - 1), mercy: Math.round(r() * 2 - 1) },
  });
  const age = appearance.age;
  return {
    id: 'hero_player', name: name.trim() || `${pickFrom(CULTURE_PROFILES[culture].namingPool[appearance.gender], r)} ${surname}`, title: 'epithet.none', culture, kingdom: 'player_kingdom', appearance, banner,
    level: 1, xp: 0, hp: 100, maxHp: 100, stamina: 100, maxStamina: 100, attributePoints: 1, focusPoints: 2, attributes, background: bg, skills, traits,
    loadouts: { battle: kit.battle, civilian: {}, stealth: {} }, activeLoadout: 'battle', renown: 0, influence: 0, gold,
    family: [
      kin('grandfather', 'male', age + 50, false), kin('grandmother', 'female', age + 47, false),
      kin('father', 'male', age + 26, r() < 0.5), kin('mother', 'female', age + 23, true),
      kin('sibling', r() < 0.5 ? 'male' : 'female', Math.max(18, age - 3), true),
    ],
    heirId: null, spouseId: null,
  };
}

// ---------------------------------------------------------------------------------------------
// The realm
// ---------------------------------------------------------------------------------------------

function buildSettlements(): SettlementDef[] {
  return INITIAL_SETTLEMENTS.map((s) => ({ ...s, formerNames: [], boundVillageIds: [...s.boundVillageIds], localGoods: [...s.localGoods], buildings: s.buildings.map((b) => ({ ...b })), notables: s.notables.map((n) => ({ ...n })) }));
}
/** Shares a realm's walls out: the crown holds the seat, then each house takes ground nearest its own. */
function shareFiefs(settlements: SettlementDef[], k: KingdomDef): Record<number, SettlementDef[]> {
  const fiefs = settlements.filter((s) => s.ownerKingdom === k.id && s.type !== 'village');
  const home = fiefs.find((s) => s.id === k.homeSettlementId)!;
  const towns = fiefs.filter((s) => s.type !== 'castle' && s !== home).sort((a, b) => b.prosperity - a.prosperity);
  const castles = fiefs.filter((s) => s.type === 'castle');
  const houses = HOUSE_LIST[k.id].map((h) => (h[3] as CultureId | undefined) ?? k.culture);
  const out: Record<number, SettlementDef[]> = Object.fromEntries(houses.map((_, i) => [i, i ? [] : [home]]));
  // A house is given towns of its own people while there are any
  [1, 2, 0, 3, 4, 1, 2, 5, 0].forEach((i) => { const t = towns.find((x) => x.originalCulture === houses[i]) ?? towns[0]; if (t) { out[i].push(t); towns.splice(towns.indexOf(t), 1); } });
  out[0].push(...towns);
  castles.forEach((c) => {
    // The house with the fewest walls picks first, near what it already holds
    const far = (i: number): number => (houses[i] === c.originalCulture ? 0 : 500);
    const i = houses.map((_, n) => houses.length - 1 - n).sort((x, y) => out[x].length - out[y].length || far(x) - far(y) || out[x].reduce((d, f) => Math.min(d, Math.hypot(f.x - c.x, f.z - c.z)), 60) - out[y].reduce((d, f) => Math.min(d, Math.hypot(f.x - c.x, f.z - c.z)), 60))[0];
    out[i].push(c);
  });
  return out;
}

/** Every noble house, its people, and the notables and wanderers of the realm. */
function buildPeople(settlements: SettlementDef[], kingdoms: KingdomDef[]): { heroes: NpcHero[]; clans: NobleClan[] } {
  const heroes: NpcHero[] = [];
  const clans: NobleClan[] = [];
  const person = (id: string, name: string, culture: CultureId, gender: 'male' | 'female', kingdom: NpcHero['kingdom'], clanId: string, role: NpcHero['role'], age: number, r: () => number): NpcHero => {
    const t = NO_TRAITS();
    (Object.keys(t) as TraitId[]).forEach((k) => { t[k] = r() < 0.45 ? 0 : r() < 0.5 ? 1 : -1; });
    const h: NpcHero = { id, name, culture, gender, kingdom, clanId, role, age, relation: 0, traits: t, married: false, romance: 0, seed: hashSeed(id + name) };
    heroes.push(h);
    return h;
  };
  const wed = (a: NpcHero, b: NpcHero): void => { a.married = b.married = true; a.spouseId = b.id; b.spouseId = a.id; };
  kingdoms.forEach((k) => {
    const c = CULTURES[k.culture];
    const r = rng(hashSeed(k.id));
    const used = new Set<string>();
    const first = (g: 'male' | 'female', c: CultureId): string => {
      let n = firstName(c, g, r);
      for (let i = 0; i < 30 && used.has(n); i++) n = firstName(c, g, r);
      used.add(n);
      return n;
    };
    const share = shareFiefs(settlements, k);
    HOUSE_LIST[k.id].forEach(([sur, , , own], i) => {
      const people = (own as CultureId | undefined) ?? k.culture;
      const id = `clan_${k.id}_${i}`;
      const gender: 'male' | 'female' = i === 0 ? k.rulerGender : r() < 0.75 ? 'male' : 'female';
      used.add(k.rulerName.split(' ')[0]);
      const lead = person(`${id}_lead`, i === 0 ? k.rulerName : `${first(gender, people)} ${sur}`, people, gender, k.id, id, i === 0 ? 'ruler' : gender === 'male' ? 'lord' : 'lady', 40 + Math.floor(r() * 18), r);
      const other = gender === 'male' ? 'female' : 'male';
      wed(lead, person(`${id}_spouse`, `${first(other, people)} ${sur}`, people, other, k.id, id, other === 'male' ? 'lord' : 'lady', lead.age - 3, r));
      // One son and one daughter of age, both free to marry
      (['male', 'female'] as const).forEach((g, n) => {
        const ch = person(`${id}_child${n}`, `${first(g, people)} ${sur}`, people, g, k.id, id, g === 'male' ? 'lord' : 'lady', 19 + Math.floor(r() * 9), r);
        ch.parentId = lead.id;
      });
      const mine = share[i];
      mine.forEach((s) => { s.ownerClanId = id; });
      clans.push({ id, name: houseName(k.id, k.culture, sur), leaderId: lead.id, culture: people, kingdom: k.id, tier: [5, 4, 4, 3, 3, 2, 2, 2][i], strength: 0, fiefIds: mine.map((s) => s.id), relation: 0, color: i === 0 ? k.banner.primaryColor : c.palette.secondary, influence: 100 - i * 11 });
    });
  });
  settlements.forEach((s) => s.notables.forEach((n) => {
    const r = rng(hashSeed(n.id));
    const noble = ['noble', 'lady', 'scholar', 'highland_lord', 'gentry', 'shieldmaiden'].includes(n.role);
    const h = person(n.id, n.name, s.originalCulture, n.gender ?? 'male', null, s.id, 'notable', 28 + Math.floor(r() * 34), r);
    h.married = !noble || h.age > 40;
  }));
  INITIAL_COMPANIONS.forEach((c) => person(c.id, c.name, c.culture, c.gender, null, 'wanderers', 'companion', 24 + (hashSeed(c.id) % 20), rng(hashSeed(c.id))));
  BANDIT_FACTIONS.forEach((b) => {
    const culture = BANDIT_HOME[b.id];
    const r = rng(hashSeed(b.id));
    person(`chief_${b.id}`, firstName(culture, 'male', r), culture, 'male', null, b.id, 'bandit', 30 + Math.floor(r() * 20), r);
  });
  return { heroes, clans };
}

/** A believable host: mostly common men, a core of veterans, a few nobles for a ruler. */
export function lordTroops(culture: CultureId, size: number, r: () => number, elite = 0): PartyTroopStack[] {
  const mounted = culture === 'khorgan' ? 'horse_archer' : 'cavalry';
  const shot = culture === 'brevand' ? 'crossbow' : 'archer';
  const mix: [string, number][] = [
    [`${culture}_t1`, 0.16], [`${culture}_t2_foot`, 0.18], [`${culture}_t2_shot`, 0.12], [`${culture}_t3_shield`, 0.16], [`${culture}_t3_${shot}`, 0.12], [`${culture}_t3_${mounted}`, 0.1],
    [`${culture}_t4_shock`, 0.08], [`${culture}_t5_shield`, 0.03 + elite * 0.02], [`${culture}_n4`, 0.03], [`${culture}_n6`, 0.01 + elite * 0.03],
  ];
  return mix.map(([troopId, share]) => ({ troopId, count: Math.round(size * share * (0.8 + r() * 0.4)), wounded: 0 })).filter((s) => s.count > 0);
}
export const headcount = (t: PartyTroopStack[]): number => t.reduce((s, x) => s + x.count, 0);

/** Red Hills rise in the Sahrani desert, the Stone Pass crosses the mountains under Hravnir, and so on. */
export const BANDIT_SPAWNS: Record<string, [number, number]> = {
  bnd_solmar: [14, 24], bnd_bukit: [72, 176], bnd_kabut: [-214, -36], bnd_celah: [-98, -64], bnd_bayangan: [170, -84], bnd_fjord: [-108, -152], bnd_pecahan: [84, -34], bnd_liar: [-120, 30], bnd_karavan: [176, 150], bnd_korsair: [20, 226], bnd_anjing: [-246, -190],
};
export const BANDIT_HOME: Record<string, CultureId> = { bnd_solmar: 'aurelia', bnd_bukit: 'qazari', bnd_kabut: 'gaeloc', bnd_celah: 'brevand', bnd_bayangan: 'khorgan', bnd_fjord: 'skarheim', bnd_pecahan: 'aurelia', bnd_liar: 'gaeloc', bnd_karavan: 'qazari', bnd_korsair: 'qazari', bnd_anjing: 'skarheim' };

export function banditParty(factionId: string, serial: string, x: number, z: number, size: number): MapParty {
  const f = BANDIT_FACTIONS.find((b) => b.id === factionId)!;
  return {
    id: `bandit_${factionId}_${serial}`, name: f.name, kind: f.isNaval ? 'naval_raider' : 'bandit', factionId, x, z, vx: 0, vz: 0, speed: f.isNaval ? 5 : 4.3, size,
    troops: [{ troopId: f.troopId, count: size, wounded: 0 }], isNaval: f.isNaval, leaderName: f.name, relation: -40, patrolAngle: (x + z) % 6, heroId: `chief_${factionId}`, goal: 'patrol', wealth: size * 9,
  };
}

/** Where each land band keeps its camp. The Arsantara looters are only vagrants and have none. */
export const HIDEOUT_FACTIONS = ['bnd_bukit', 'bnd_kabut', 'bnd_celah', 'bnd_bayangan', 'bnd_pecahan', 'bnd_karavan'];
export function hideoutParty(factionId: string, x: number, z: number, size: number): MapParty {
  const p = banditParty(factionId, `lair_${Math.round(x * 10)}_${Math.round(z * 10)}`, x, z, size);
  return { ...p, hideout: true, speed: 0, wealth: 260 + size * 32 };
}

export function caravanParty(s: SettlementDef, to: string): MapParty {
  return {
    id: `caravan_${s.id}`, name: s.name, kind: 'caravan', kingdom: s.ownerKingdom, x: s.x + 4, z: s.z - 4, vx: 0, vz: 0, speed: 4.6, size: 26, troops: [{ troopId: `${s.originalCulture}_caravan`, count: 14, wounded: 0 }, { troopId: `${s.originalCulture}_t2_shot`, count: 12, wounded: 0 }],
    isNaval: false, homeSettlementId: s.id, targetSettlementId: to, leaderName: s.notables[0]?.name ?? s.name, relation: 0, patrolAngle: 0, heroId: s.notables[0]?.id, goal: 'travel', wealth: 1400,
  };
}
export function villagerParty(s: SettlementDef): MapParty {
  return {
    id: `villager_${s.id}`, name: s.name, kind: 'villager', kingdom: s.ownerKingdom, x: s.x + 2, z: s.z + 2, vx: 0, vz: 0, speed: 3.6, size: 14, troops: [{ troopId: `${s.originalCulture}_t0`, count: 14, wounded: 0 }],
    isNaval: false, homeSettlementId: s.id, targetSettlementId: s.parentSettlementId ?? s.id, leaderName: s.notables[0]?.name ?? s.name, relation: 0, patrolAngle: 0, heroId: s.notables[0]?.id, goal: 'travel', wealth: 220,
  };
}

function buildParties(heroes: NpcHero[], kingdoms: KingdomDef[], settlements: SettlementDef[], start: SettlementDef): MapParty[] {
  const out: MapParty[] = [];
  const r = rng(90210);
  BANDIT_FACTIONS.forEach((f, i) => {
    const [x, z] = BANDIT_SPAWNS[f.id];
    out.push(banditParty(f.id, 'a', x, z, f.id === 'bnd_solmar' ? 7 : Math.round(f.baseSize * 0.8)));
    if (!f.isNaval) ['b', 'c'].forEach((n, j) => out.push(banditParty(f.id, n, x + (j ? -26 : 24) - (i % 3) * 5, z + (j ? -18 : 20), f.id === 'bnd_solmar' ? 5 + j * 3 : 8 + j * 4)));
  });
  HIDEOUT_FACTIONS.forEach((id) => {
    const [x, z] = BANDIT_SPAWNS[id];
    out.push(hideoutParty(id, x + 6, z + 5, 12));
  });
  // Two frightened little bands by the home road, the right size for a first fight
  out.push(banditParty('bnd_solmar', 'home1', start.x + 9, start.z + 7, 2), banditParty('bnd_solmar', 'home2', start.x - 9, start.z + 8, 3));
  // Every house of a realm fields its head, and the elder houses a grown child as well
  kingdoms.forEach((k, i) => ([[0, 'lead', 320], [1, 'lead', 205], [2, 'lead', 180], [3, 'lead', 160], [4, 'lead', 140], [5, 'lead', 130], [6, 'lead', 122], [7, 'lead', 115], [0, 'child0', 150], [1, 'child0', 122]] as const).forEach(([ci, who, size], n) => {
    const lead = heroes.find((h) => h.id === `clan_${k.id}_${ci}_${who}`)!;
    const home = settlements.find((s) => s.ownerClanId === lead.clanId) ?? settlements.find((s) => s.id === k.homeSettlementId)!;
    const troops = lordTroops(lead.culture, size, r, n === 0 ? 1 : 0);
    out.push({
      id: `lord_${lead.id}`, name: lead.name, kind: 'lord', kingdom: k.id, x: home.x + 5 - (n % 3) * 5, z: home.z + 5 + Math.floor(n / 3) * 4, vx: 0, vz: 0, speed: 4.4, size: headcount(troops), troops, isNaval: false,
      homeSettlementId: home.id, targetSettlementId: home.id, leaderName: lead.name, relation: 0, patrolAngle: i * 0.7 + n, heroId: lead.id, goal: 'travel', wealth: 900,
    });
  }));
  const towns = settlements.filter((s) => s.type === 'town' || s.type === 'port');
  towns.filter((_, i) => i % 5 === 0).forEach((s, i) => out.push(caravanParty(s, towns[(i * 7 + 3) % towns.length].id)));
  settlements.filter((s) => s.type === 'village' && s.parentSettlementId).filter((_, i) => i % 22 === 0).forEach((s) => out.push(villagerParty(s)));
  return out;
}

export function createNewCampaign(hero: HeroCharacter, rules: CampaignRules, opts: { tutorial: boolean; clanName?: string; volunteers?: boolean } = { tutorial: false }): CampaignState {
  const settlements = buildSettlements();
  const kingdoms = INITIAL_KINGDOMS.map((k) => ({ ...k, atWarWith: [...k.atWarWith], policies: [...k.policies], tribute: { ...k.tribute }, banner: { ...k.banner } }));
  const { heroes, clans } = buildPeople(settlements, kingdoms);
  // A new life begins outside a village of one's own people, not at a palace gate
  const start = settlements.find((s) => s.originalCulture === hero.culture && s.type === 'village')!;
  const out: CampaignState = {
    version: SAVE_VERSION, slotName: hero.name, savedAt: Date.now(), clock: { day: 1, season: 0, year: START_YEAR, hour: 9, speed: 0 }, hero, partyX: start.x + 3, partyZ: start.z + 3, partyTargetX: null, partyTargetZ: null, partyOnShip: false,
    currentShipType: 'roundship', ownsShip: false, morale: 50, foodDays: 4, partySpeed: 5,
    troops: opts.volunteers ? [{ troopId: `${hero.culture}_t1`, count: 2, wounded: 0, xp: 0 }] : [], captives: [], inventory: [{ uid: newUid(), itemId: 'good_grain', count: 1 }],
    companions: INITIAL_COMPANIONS.map((c) => ({ ...c, loadout: { ...c.loadout }, skills: { ...c.skills } })), customItems: {}, settlements, kingdoms, minorClans: MINOR_CLANS.map((m) => ({ ...m })), rules: { ...rules },
    tutorial: { active: opts.tutorial, step: 0, collapsed: false, flags: {}, done: [] }, clanName: opts.clanName?.trim() || hero.name.split(' ').slice(-1)[0], crime: {}, service: { kind: 'none', kingdom: null, until: 0, payPerInfluence: 0 },
    heroes, market: seedMarket(settlements, rng(4711)), disorganizedUntil: 0, unpaidDays: 0, moraleEvents: [], weather: 'clear', graceUntil: 33, rngSeed: hashSeed(hero.name) || 1, tournaments: {}, waitingUntil: 0, battleReport: null,
    guardWarnings: 0, smuggled: 0, foodDebt: 0, seenGuides: [], mapParties: buildParties(heroes, kingdoms, settlements, start), workshops: [], caravans: [], quests: [], councilVotes: [], smithingOrders: INITIAL_SMITHING_ORDERS.map((o) => ({ ...o })),
    smithingMaterials: { ore: 0, crude: 0, solmar: 0, iron: 0, steel: 0, fine_steel: 0, oak: 0, charcoal: 0 }, unlockedSmithParts: SMITHING_PARTS.filter((p) => p.tier === 1).map((p) => p.id), currentSettlementId: null,
    relations: Object.fromEntries(kingdoms.map((k) => [k.id, k.culture === hero.culture ? 4 : 0])), logs: [{ day: 1, msg: { k: 'log.start', p: { place: start.name } } }], encounter: null, siegePrep: null, favoriteEncyclopediaIds: [], nobleClans: clans, armies: [], ...WAR_DEFAULTS(),
  };
  seedRelics(out);
  return out;
}

/** Preset hosts for Quick Battle only; the campaign never sees them. */
export function quickBattleHero(culture: CultureId, appearance: CharacterAppearance, banner: BannerConfig, name: string): HeroCharacter {
  const h = createInitialHero(name, culture, ['bg2_squire'], appearance, banner);
  (['one_handed', 'two_handed', 'polearms', 'bow', 'throwing', 'riding', 'athletics', 'tactics', 'leadership'] as SkillId[]).forEach((s) => { h.skills[s].level = 130; });
  h.loadouts.battle = { head: 'helm_spangen', cape: 'cape_mail_mantle', body: 'body_hauberk', hands: 'hands_gauntlets', legs: 'legs_greaves', mount: 'mount_destrier', harness: 'harness_leather', weapon0: 'spathion_fine', weapon1: 'shield_heater', weapon2: 'bow_yew', weapon3: 'lance_chivalric' };
  return h;
}
export const levyFor = (c: CultureId): string => `${c}_t1`;
