import type { CampaignState, CouncilVote, KingdomDef, KingdomId, Msg, NobleClan } from '../data/types';
import { stackPower } from '../game/combatMath';
import { absDay, absHour } from './clock';
import { allegiance, atWar, changeRealm, changeRelation, chronicle, clamp, clanTier, feat, grantSkillXp, heroById, kingdomOf, log, myFiefs, myPolicies, roll, side } from './gameState';
import { partyPerk } from './perks';
import { POLICY_MAP } from './policies';

export const err = (k: string, p?: Msg['p']): Msg => ({ k: `err.${k}`, p });
export type Result = Msg | null;

export const realmPower = (s: CampaignState, k: KingdomId): number => s.mapParties.reduce((v, p) => v + (p.kind === 'lord' && p.kingdom === k ? stackPower(p.troops) : 0), 0) + s.settlements.reduce((v, f) => v + (f.ownerKingdom === k ? f.garrison * 40 : 0), 0) + (allegiance(s) === k ? stackPower(s.troops) : 0);

// ---- Service -------------------------------------------------------------------------------

export function signMercenary(s: CampaignState, k: KingdomId): Result {
  if (clanTier(s) < 1) return err('needTier', { n: 1 });
  if (s.service.kind !== 'none') return err('alreadySworn');
  if ((s.crime[k] ?? 0) >= 30) return err('wanted');
  s.service = { kind: 'mercenary', kingdom: k, until: absDay(s.clock) + 30, payPerInfluence: Math.round((90 + clanTier(s) * 35) * (1 + feat(s.hero, 'merc_income'))) };
  s.hero.kingdom = k;
  changeRealm(s, k, 5);
  s.clanWars = s.clanWars.filter((x) => atWar(s, k, x));
  log(s, 'log.mercenary', { realm: `@kingdom.${k}` });
  return null;
}
export function swearFealty(s: CampaignState, k: KingdomId): Result {
  if (clanTier(s) < 2) return err('needTier', { n: 2 });
  if (s.service.kind === 'vassal' || s.service.kind === 'ruler') return err('alreadySworn');
  if ((s.relations[k] ?? 0) < 0) return err('needRealm', { n: 0 });
  s.service = { kind: 'vassal', kingdom: k, until: 0, payPerInfluence: 0 };
  s.hero.kingdom = k;
  s.hero.influence += 25;
  changeRealm(s, k, 15);
  // A new vassal is granted land at once when the crown has a castle to spare
  const spare = s.settlements.filter((f) => f.ownerKingdom === k && f.type === 'castle' && f.id !== kingdomOf(s, k)?.homeSettlementId);
  const ruled = spare[0];
  if (ruled) grantFief(s, ruled.id, 'player');
  s.clanWars = [];
  log(s, 'log.vassal', { realm: `@kingdom.${k}` });
  return null;
}
export function leaveService(s: CampaignState): Result {
  const k = s.service.kingdom;
  if (s.service.kind === 'none' || !k) return err('notSworn');
  if (s.service.kind === 'ruler') return err('youRule');
  if (s.service.kind === 'vassal') {
    // Land held from the crown goes back to it
    myFiefs(s).forEach((f) => grantFief(s, f.id, s.nobleClans.find((c) => c.kingdom === k)?.id ?? ''));
    changeRealm(s, k, -30);
    s.hero.traits.honor = clamp(s.hero.traits.honor - 1, -2, 2);
  }
  s.service = { kind: 'none', kingdom: null, until: 0, payPerInfluence: 0 };
  s.hero.kingdom = 'player_kingdom';
  s.armies = s.armies.filter((a) => a.leaderPartyId !== 'player' && !a.memberPartyIds.includes('player'));
  log(s, 'log.leftService', { realm: `@kingdom.${k}` });
  return null;
}
export const canFound = (s: CampaignState): { tier: boolean; land: boolean; free: boolean } => ({
  tier: clanTier(s) >= 4, land: myFiefs(s).some((f) => f.type !== 'village'), free: s.service.kind !== 'ruler',
});
/** Four laws a new crown swears by on its first day. */
export const FOUNDING_LAWS = 4;
export function foundKingdom(s: CampaignState, name: string, laws: string[] = []): Result {
  const c = canFound(s);
  if (!c.free) return err('youRule');
  if (!c.tier) return err('needTier', { n: 4 });
  if (!c.land) return err('needLand');
  const old = allegiance(s);
  const seat = myFiefs(s).find((f) => f.type !== 'village')!;
  const kd: KingdomDef = {
    id: 'player_kingdom', name: name.trim() || s.clanName, shortName: name.trim() || s.clanName, culture: s.hero.culture, rulerName: s.hero.name, rulerGender: s.hero.appearance.gender, clanName: s.clanName,
    banner: { ...s.hero.banner }, lore: 'lore.player', homeSettlementId: seat.id, atWarWith: [], policies: laws.filter((l) => POLICY_MAP[l]).slice(0, FOUNDING_LAWS), tribute: {},
  };
  s.kingdoms = [...s.kingdoms.filter((k) => k.id !== 'player_kingdom'), kd];
  s.service = { kind: 'ruler', kingdom: 'player_kingdom', until: 0, payPerInfluence: 0 };
  s.hero.kingdom = 'player_kingdom';
  s.hero.influence += 50;
  s.relations.player_kingdom = 100;
  myFiefs(s).forEach((f) => {
    f.ownerKingdom = 'player_kingdom';
    s.settlements.filter((v) => v.parentSettlementId === f.id).forEach((v) => { v.ownerKingdom = 'player_kingdom'; });
  });
  if (old) declareWar(s, 'player_kingdom', old);
  // Old quarrels of the clan become wars of the crown
  s.clanWars.forEach((k) => declareWar(s, k, 'player_kingdom'));
  s.clanWars = [];
  log(s, 'log.founded', { name: kd.name });
  chronicle(s, 'realm', 'log.founded', { name: kd.name }, true);
  return null;
}

// ---- Land ----------------------------------------------------------------------------------

export function grantFief(s: CampaignState, fiefId: string, clanId: string): void {
  const f = s.settlements.find((x) => x.id === fiefId);
  if (!f) return;
  s.nobleClans.forEach((c) => { c.fiefIds = c.fiefIds.filter((id) => id !== fiefId); });
  const clan = s.nobleClans.find((c) => c.id === clanId);
  if (clan) clan.fiefIds.push(fiefId);
  f.ownerClanId = clanId;
  f.wageBudget = clanId === 'player' ? Math.max(40, Math.round(f.garrison * 0.6)) : undefined;
  if (clanId === 'player') log(s, 'log.fief', { place: f.name });
}
export function captureFief(s: CampaignState, fiefId: string, kingdom: KingdomId | null, clanId: string): void {
  const f = s.settlements.find((x) => x.id === fiefId);
  if (!f) return;
  const from = f.ownerKingdom;
  const owner = kingdom ?? 'player_kingdom';
  f.ownerKingdom = owner;
  f.siege = null;
  f.queue = undefined;
  f.loyalty = clamp(f.loyalty - 25, 15, 100);
  f.security = clamp(f.security - 30, 10, 100);
  f.garrison = Math.max(20, Math.round(f.garrison * 0.25));
  f.militia = Math.round(f.militia * 0.3);
  s.settlements.filter((v) => v.parentSettlementId === f.id).forEach((v) => { v.ownerKingdom = owner; });
  grantFief(s, fiefId, clanId);
  const to = kingdom || kingdomOf(s, 'player_kingdom') ? `@kingdom.${owner}` : s.clanName;
  log(s, 'log.captured', { place: f.name, realm: to });
  chronicle(s, 'siege', 'log.captured', { place: f.name, realm: to }, clanId === 'player');
  // A realm without a wall of its own is broken; its houses find new masters
  if (!s.settlements.some((x) => x.ownerKingdom === from && x.type !== 'village')) dissolve(s, from, owner);
  else {
    const k = kingdomOf(s, from);
    if (k && k.homeSettlementId === fiefId) k.homeSettlementId = s.settlements.find((x) => x.ownerKingdom === from && x.type !== 'village')!.id;
  }
}
function dissolve(s: CampaignState, dead: KingdomId, heir: KingdomId): void {
  const alive = s.kingdoms.filter((k) => k.id !== dead && s.settlements.some((f) => f.ownerKingdom === k.id));
  s.nobleClans.filter((c) => c.kingdom === dead).forEach((c, i) => {
    const to = alive.length ? alive[(i + 1) % alive.length].id : heir;
    moveClan(s, c, to);
  });
  s.kingdoms = s.kingdoms.filter((k) => k.id !== dead).map((k) => ({ ...k, atWarWith: k.atWarWith.filter((x) => x !== dead) }));
  if (s.service.kingdom === dead) {
    s.service = { kind: 'none', kingdom: null, until: 0, payPerInfluence: 0 };
    s.hero.kingdom = 'player_kingdom';
  }
  log(s, 'log.realmFell', { realm: `@kingdom.${dead}` });
  chronicle(s, 'realm', 'log.realmFell', { realm: `@kingdom.${dead}` });
}
export function moveClan(s: CampaignState, c: NobleClan, to: KingdomId): void {
  c.kingdom = to;
  s.heroes.forEach((h) => { if (h.clanId === c.id) h.kingdom = to; });
  s.mapParties.forEach((p) => { if (s.heroes.find((h) => h.id === p.heroId)?.clanId === c.id) p.kingdom = to; });
  s.settlements.forEach((f) => { if (c.fiefIds.includes(f.id)) f.ownerKingdom = to; });
}

// ---- War and peace -------------------------------------------------------------------------

export function declareWar(s: CampaignState, a: KingdomId, b: KingdomId): void {
  const ka = kingdomOf(s, a);
  const kb = kingdomOf(s, b);
  if (!ka || !kb || a === b || ka.atWarWith.includes(b)) return;
  // Marching while a sworn truce still runs is a broken oath
  if (a === 'player_kingdom' && absDay(s.clock) < (s.truces[`${a}|${b}`] ?? s.truces[`${b}|${a}`] ?? 0)) breakOath(s);
  ka.atWarWith.push(b);
  kb.atWarWith.push(a);
  delete ka.tribute[b];
  delete kb.tribute[a];
  ka.allies = ka.allies?.filter((x) => x !== b);
  kb.allies = kb.allies?.filter((x) => x !== a);
  log(s, 'log.war', { a: `@kingdom.${a}`, b: `@kingdom.${b}` });
  chronicle(s, 'war', 'log.war', { a: `@kingdom.${a}`, b: `@kingdom.${b}` }, [a, b].includes(side(s)));
  // The attacked side's sworn allies take the field with it; they never answer for an aggressor
  kb.allies?.slice().forEach((x) => { if (x !== a && !kingdomOf(s, x)?.allies?.includes(a) && x !== allegiance(s)) declareWar(s, x, a); });
}
/** War on a crownless clan is a private affair between it and one realm. */
export function warOnClan(s: CampaignState, k: KingdomId): void {
  const mine = side(s);
  if (kingdomOf(s, mine)) { declareWar(s, k, mine); return; }
  if (s.clanWars.includes(k)) return;
  s.clanWars.push(k);
  log(s, 'log.war', { a: `@kingdom.${k}`, b: s.clanName });
  chronicle(s, 'war', 'log.war', { a: `@kingdom.${k}`, b: s.clanName }, true);
}
/** Blood money that buys a truce for a season. */
export const truceCost = (s: CampaignState, k: KingdomId): number => Math.round((600 + clanTier(s) * 450 + Math.max(0, -(s.relations[k] ?? 0)) * 14 + (s.crime[k] ?? 0) * 12) / 10) * 10;
export function buyTruce(s: CampaignState, k: KingdomId): Result {
  if (!s.clanWars.includes(k)) return err('noWar');
  const n = truceCost(s, k);
  if (s.hero.gold < n) return err('needGold', { n });
  s.hero.gold -= n;
  s.clanWars = s.clanWars.filter((x) => x !== k);
  s.crime[k] = Math.min(25, s.crime[k] ?? 0);
  s.truces[k] = absDay(s.clock) + 21;
  changeRealm(s, k, 10);
  s.mapParties.forEach((p) => { if (p.kingdom === k && p.targetSettlementId === 'player') { p.goal = 'travel'; p.thinkAt = 0; } });
  log(s, 'log.truce', { a: s.clanName, b: `@kingdom.${k}` });
  chronicle(s, 'peace', 'log.truce', { a: s.clanName, b: `@kingdom.${k}` }, true);
  return null;
}
export const ALLIANCE_COST = 80;
export function formAlliance(s: CampaignState, k: KingdomId): Result {
  const me = kingdomOf(s, 'player_kingdom');
  const o = kingdomOf(s, k);
  if (s.service.kind !== 'ruler' || !me || !o) return err('youMustRule');
  if (atWar(s, me.id, k)) return err('atWar');
  if ((s.relations[k] ?? 0) < 20) return err('needRealm', { n: 20 });
  if (s.hero.influence < ALLIANCE_COST) return err('needInfluence', { n: ALLIANCE_COST });
  s.hero.influence -= ALLIANCE_COST;
  bindAllies(s, me, o);
  return null;
}
export function bindAllies(s: CampaignState, a: KingdomDef, b: KingdomDef): void {
  a.allies = [...new Set([...(a.allies ?? []), b.id])];
  b.allies = [...new Set([...(b.allies ?? []), a.id])];
  log(s, 'log.alliance', { a: `@kingdom.${a.id}`, b: `@kingdom.${b.id}` });
  chronicle(s, 'peace', 'log.alliance', { a: `@kingdom.${a.id}`, b: `@kingdom.${b.id}` }, a.id === 'player_kingdom' || b.id === 'player_kingdom');
}
/** Raises a trusted companion to the peerage: a new vassal house holding one of the hero's fiefs. */
export function ennoble(s: CampaignState, companionId: string, fiefId: string): Result {
  const c = s.companions.find((x) => x.id === companionId && x.recruited);
  const f = s.settlements.find((x) => x.id === fiefId && x.ownerClanId === 'player' && x.type !== 'village');
  if (s.service.kind !== 'ruler') return err('youMustRule');
  if (!c || !f || c.leadingSubParty) return err('partyBusy');
  if (s.hero.influence < 100) return err('needInfluence', { n: 100 });
  if (s.hero.gold < 5000) return err('needGold', { n: 5000 });
  s.hero.influence -= 100;
  s.hero.gold -= 5000;
  const h = heroById(s, c.id)!;
  const id = `clan_new_${c.id}`;
  c.recruited = false;
  c.role = null;
  s.companions = s.companions.filter((x) => x.id !== c.id);
  h.role = h.gender === 'male' ? 'lord' : 'lady';
  h.clanId = id;
  h.kingdom = 'player_kingdom';
  h.relation = Math.max(60, h.relation);
  s.nobleClans.push({ id, name: h.name.split(' ')[0], leaderId: h.id, culture: h.culture, kingdom: 'player_kingdom', tier: 2, strength: 0, fiefIds: [], relation: 70, color: '#7A6035', influence: 50 });
  grantFief(s, f.id, id);
  s.mapParties.push({ id: `lord_${h.id}`, name: h.name, kind: 'lord', kingdom: 'player_kingdom', x: f.x + 3, z: f.z + 3, vx: 0, vz: 0, speed: 4.4, size: 40, troops: [{ troopId: `${h.culture}_t2_foot`, count: 25, wounded: 0 }, { troopId: `${h.culture}_t2_shot`, count: 15, wounded: 0 }], isNaval: false, homeSettlementId: f.id, targetSettlementId: f.id, leaderName: h.name, relation: 70, patrolAngle: 0, heroId: h.id, goal: 'travel', wealth: 400 });
  log(s, 'log.ennobled', { name: h.name, place: f.name });
  chronicle(s, 'realm', 'log.ennobled', { name: h.name, place: f.name }, true);
  return null;
}
/** Tribute the weaker side owes per day; positive means `a` pays. */
export function tributeTerms(s: CampaignState, a: KingdomId, b: KingdomId): number {
  const pa = realmPower(s, a);
  const pb = realmPower(s, b);
  return Math.round(((pb - pa) / Math.max(1, pa + pb)) * 900 / 10) * 10;
}
export function makePeace(s: CampaignState, a: KingdomId, b: KingdomId, tribute = 0): void {
  const ka = kingdomOf(s, a);
  const kb = kingdomOf(s, b);
  if (!ka || !kb) return;
  ka.atWarWith = ka.atWarWith.filter((x) => x !== b);
  kb.atWarWith = kb.atWarWith.filter((x) => x !== a);
  if (tribute > 0) ka.tribute[b] = tribute;
  if (tribute < 0) kb.tribute[a] = -tribute;
  s.settlements.forEach((f) => { if (f.siege && !atWar(s, kingdomByParty(s, f.siege.by), f.ownerKingdom)) f.siege = null; });
  s.truces[`${a}|${b}`] = absDay(s.clock) + 14;
  chronicle(s, 'peace', 'log.peace', { a: `@kingdom.${a}`, b: `@kingdom.${b}`, n: 0 }, [a, b].includes(side(s)));
  log(s, tribute ? 'log.peaceTribute' : 'log.peace', { a: `@kingdom.${a}`, b: `@kingdom.${b}`, n: Math.abs(tribute) });
}
export const kingdomByParty = (s: CampaignState, id: string): KingdomId | null => (id === 'player' ? allegiance(s) : s.mapParties.find((p) => p.id === id)?.kingdom ?? null);

/** A deed the roads will talk about; bynames are drawn from these. */
export function deed(s: CampaignState, k: string, n = 1): void { s.hero.deeds = { ...s.hero.deeds, [k]: (s.hero.deeds?.[k] ?? 0) + n }; }
export function breakOath(s: CampaignState): void {
  deed(s, 'oathbreak');
  s.hero.traits.honor = clamp(s.hero.traits.honor - 1, -2, 2);
  s.heroes.forEach((h) => { if (h.role === 'ruler') changeRelation(s, h.id, -6); });
  log(s, 'log.oathBroken');
}

// ---- Council -------------------------------------------------------------------------------

/** Every house weighs a law by its own leaning; the split is real, not decoration. */
function support(s: CampaignState, realm: KingdomId, score: (c: NobleClan) => number): { pct: number; yes: string[]; no: string[] } {
  const houses = s.nobleClans.filter((c) => c.kingdom === realm);
  const yes: string[] = [];
  const no: string[] = [];
  let w = 0;
  let t = 0;
  houses.forEach((c) => {
    const pro = score(c) + c.relation * 0.006 > 0;
    (pro ? yes : no).push(c.name);
    t += c.tier;
    if (pro) w += c.tier;
  });
  return { pct: t ? Math.round((w / t) * 100) : 100, yes, no };
}
export function proposeVote(s: CampaignState, type: CouncilVote['type'], subject: string, repeal = false): Result {
  const realm = allegiance(s);
  if (!realm || s.service.kind === 'mercenary') return err('needVassal');
  const named = type === 'expel' ? s.nobleClans.find((x) => x.id === subject)?.name : undefined;
  if (s.councilVotes.some((v) => !v.resolved && v.type === type && v.subject === subject)) return err('voteOpen');
  if (type === 'ruler' && s.service.kind === 'ruler') return err('youRule');
  if (type === 'expel') { const c = s.nobleClans.find((x) => x.id === subject); if (!c || c.kingdom !== realm || heroById(s, c.leaderId)?.role === 'ruler') return err('noItem'); }
  const base = type === 'policy' ? 30 : type === 'fief' ? 40 : type === 'expel' ? 90 : type === 'ruler' ? 150 : 60;
  const cost = Math.round(base * (1 + partyPerk(s)('vote_cost')) * (1 + feat(s.hero, 'decision_penalty')));
  if (s.hero.influence < cost) return err('needInfluence', { n: cost });
  s.hero.influence -= cost;
  const pol = POLICY_MAP[subject];
  const lean = (c: NobleClan): { a: number; o: number; e: number } => {
    const h = heroById(s, c.leaderId);
    return { a: (h?.role === 'ruler' ? 1 : -0.3) + (h?.traits.valor ?? 0) * 0.2, o: h?.role === 'ruler' ? -0.4 : 0.6, e: ((h?.traits.mercy ?? 0) + (h?.traits.generosity ?? 0)) * 0.4 };
  };
  const v = type === 'policy' && pol
    ? support(s, realm, (c) => { const l = lean(c); return (pol.authority * l.a + pol.oligarchy * l.o + pol.equality * l.e) * (repeal ? -1 : 1); })
    : type === 'expel' ? support(s, realm, (c) => (c.id === subject ? -9 : 0.15 - (s.nobleClans.find((x) => x.id === subject)?.relation ?? 0) * 0.004 - c.fiefIds.length * 0.06))
      : type === 'ruler' ? support(s, realm, (c) => (heroById(s, c.leaderId)?.role === 'ruler' ? -9 : c.relation * 0.02 + clanTier(s) * 0.12 - c.tier * 0.12 + s.hero.skills.charm.level * 0.001 - 0.2))
      : type === 'fief' ? support(s, realm, (c) => c.relation * 0.02 - c.fiefIds.length * 0.1 + 0.05)
      : type === 'war' ? support(s, realm, () => (realmPower(s, realm) - realmPower(s, subject as KingdomId)) / Math.max(1, realmPower(s, realm)))
        : support(s, realm, () => (realmPower(s, subject as KingdomId) - realmPower(s, realm) * 0.75) / Math.max(1, realmPower(s, realm)));
  s.councilVotes = [{ id: `vote_${absDay(s.clock)}_${s.councilVotes.length}`, type, subject, repeal, candidate: named, supportPct: v.pct, supporters: v.yes, opponents: v.no, costInfluence: cost, resolved: false }, ...s.councilVotes].slice(0, 12);
  return null;
}
/** Weight a house can throw behind its own voice, and what it costs in influence. */
export const VOTE_STAKES = [{ weight: 0, cost: 0 }, { weight: 30, cost: 20 }, { weight: 70, cost: 80 }] as const;
/** The council's leaning blended with the hero's stake. */
export const voteTally = (v: CouncilVote): number => { const w = (v.stake ?? 0) / 100; return Math.round(v.supportPct * (1 - w) + (v.against ? 0 : 100) * w); };
/** Changing one's mind before the count returns what was staked. */
export function backVote(s: CampaignState, voteId: string, weight: 0 | 30 | 70, against: boolean): Result {
  const v = s.councilVotes.find((x) => x.id === voteId);
  if (!v || v.resolved) return err('voteClosed');
  const cost = VOTE_STAKES.find((x) => x.weight === weight)!.cost;
  const back = VOTE_STAKES.find((x) => x.weight === (v.stake ?? 0))?.cost ?? 0;
  if (s.hero.influence + back < cost) return err('needInfluence', { n: cost });
  s.hero.influence += back - cost;
  if (weight > (v.stake ?? 0)) grantSkillXp(s, 'charm', 20);
  v.stake = weight;
  v.against = against;
  return null;
}
/** A ruler may set the council's answer aside; every house on the losing side remembers it. */
export const overrideCost = (s: CampaignState, v: CouncilVote): number => Math.round((60 + Math.abs(voteTally(v) - 50) * 2) * (1 + feat(s.hero, 'decision_penalty')));
export function overrideVote(s: CampaignState, voteId: string): Result {
  const v = s.councilVotes.find((x) => x.id === voteId);
  if (!v || v.resolved) return err('voteClosed');
  if (s.service.kind !== 'ruler') return err('youMustRule');
  const n = overrideCost(s, v);
  if (s.hero.influence < n) return err('needInfluence', { n });
  s.hero.influence -= n;
  v.overridden = true;
  const passes = voteTally(v) >= 50;
  s.nobleClans.filter((c) => (passes ? v.supporters : v.opponents).includes(c.name)).forEach((c) => changeRelation(s, c.leaderId, -8));
  closeVote(s, voteId);
  return null;
}
export function closeVote(s: CampaignState, voteId: string): boolean {
  const v = s.councilVotes.find((x) => x.id === voteId);
  const realm = allegiance(s);
  const k = kingdomOf(s, realm);
  if (!v || v.resolved || !realm || !k) return false;
  v.resolved = true;
  const passed = voteTally(v) >= 50 !== !!v.overridden;
  if (passed) {
    if (v.type === 'policy') k.policies = v.repeal ? k.policies.filter((p) => p !== v.subject) : [...new Set([...k.policies, v.subject])];
    else if (v.type === 'war') declareWar(s, realm, v.subject as KingdomId);
    else if (v.type === 'peace') makePeace(s, realm, v.subject as KingdomId, tributeTerms(s, realm, v.subject as KingdomId));
    else if (v.type === 'expel') expelClan(s, v.subject);
    else if (v.type === 'ruler') takeCrown(s, realm);
    else grantFief(s, v.subject, 'player');
  }
  log(s, passed ? 'log.votePassed' : 'log.voteFailed', { what: voteSubject(v) });
  return passed;
}
/** Cast out: the house keeps its name and people, loses its land, and looks for a new master. */
export function expelClan(s: CampaignState, id: string): void {
  const c = s.nobleClans.find((x) => x.id === id);
  if (!c) return;
  const from = c.kingdom;
  const heirs = s.nobleClans.filter((x) => x.kingdom === from && x !== c).sort((a, b) => a.fiefIds.length - b.fiefIds.length);
  c.fiefIds.slice().forEach((f, i) => grantFief(s, f, heirs[i % Math.max(1, heirs.length)]?.id ?? 'player'));
  const next = s.kingdoms.filter((k) => k.id !== from && k.id !== 'player_kingdom').sort((a, b) => Number(b.culture === c.culture) - Number(a.culture === c.culture))[0];
  if (next) moveClan(s, c, next.id);
  changeRelation(s, c.leaderId, -50);
  log(s, 'log.expelled', { clan: c.name });
  chronicle(s, 'realm', 'log.expelled', { clan: c.name }, true);
}
/** The council sets the hero on the throne of the realm he served. */
function takeCrown(s: CampaignState, realm: KingdomId): void {
  const k = kingdomOf(s, realm)!;
  const old = s.heroes.find((h) => h.kingdom === realm && h.role === 'ruler');
  if (old) { old.role = old.gender === 'male' ? 'lord' : 'lady'; changeRelation(s, old.id, -40); }
  // The realm lives on under the hero's own banner, with its wars, laws and lands
  s.kingdoms = s.kingdoms.filter((x) => x.id !== 'player_kingdom');
  const seat = k.homeSettlementId;
  const others = s.kingdoms.filter((x) => x.id !== realm);
  others.forEach((x) => { x.atWarWith = x.atWarWith.map((y) => (y === realm ? 'player_kingdom' : y)); x.allies = x.allies?.map((y) => (y === realm ? 'player_kingdom' : y)); if (x.tribute[realm]) { x.tribute.player_kingdom = x.tribute[realm]; delete x.tribute[realm]; } });
  s.kingdoms = [...others, { ...k, id: 'player_kingdom', name: `@kingdom.${realm}`, shortName: `@kingdom.${realm}`, rulerName: s.hero.name, rulerGender: s.hero.appearance.gender, clanName: s.clanName, banner: { ...s.hero.banner }, homeSettlementId: seat }];
  s.settlements.forEach((f) => { if (f.ownerKingdom === realm) f.ownerKingdom = 'player_kingdom'; });
  s.nobleClans.forEach((c) => { if (c.kingdom === realm) c.kingdom = 'player_kingdom'; });
  s.heroes.forEach((h) => { if (h.kingdom === realm) h.kingdom = 'player_kingdom'; });
  s.mapParties.forEach((p) => { if (p.kingdom === realm) p.kingdom = 'player_kingdom'; });
  s.armies.forEach((a) => { if (a.kingdom === realm) a.kingdom = 'player_kingdom'; });
  s.service = { kind: 'ruler', kingdom: 'player_kingdom', until: 0, payPerInfluence: 0 };
  s.hero.kingdom = 'player_kingdom';
  s.relations.player_kingdom = 100;
  log(s, 'log.crowned', { realm: `@kingdom.${realm}` });
  chronicle(s, 'realm', 'log.crowned', { realm: `@kingdom.${realm}` }, true);
}
export const voteSubject = (v: CouncilVote): string => (v.type === 'policy' ? `@policy.${v.subject}` : v.type === 'fief' ? '@vote.fief' : v.type === 'ruler' ? '@vote.ruler' : v.type === 'expel' ? v.candidate ?? '@vote.expel' : `@kingdom.${v.subject}`);

// ---- Clans ---------------------------------------------------------------------------------

export function defectChance(s: CampaignState, c: NobleClan): number {
  const lead = heroById(s, c.leaderId);
  if (!lead || lead.role === 'ruler') return 0;
  return clamp(0.02 + c.relation * 0.008 + s.hero.skills.charm.level * 0.0015 - c.fiefIds.length * 0.12 + (realmPower(s, 'player_kingdom') > realmPower(s, c.kingdom) ? 0.1 : 0), 0, 0.85);
}
export function inviteClan(s: CampaignState, clanId: string, gift: number): Result {
  const c = s.nobleClans.find((x) => x.id === clanId);
  if (!c || s.service.kind !== 'ruler') return err('youMustRule');
  if (s.hero.gold < gift) return err('needGold', { n: gift });
  if (roll(s) < defectChance(s, c) + gift / 40000) {
    s.hero.gold -= gift;
    moveClan(s, c, 'player_kingdom');
    log(s, 'log.defected', { clan: c.name });
    return null;
  }
  changeRelation(s, c.leaderId, -3);
  return err('defectRefused', { clan: c.name });
}
export function hireMinor(s: CampaignState, id: string): Result {
  const m = s.minorClans.find((x) => x.id === id);
  if (!m || s.service.kind !== 'ruler') return err('youMustRule');
  const fee = m.feePerDay * 10;
  if (m.hiredBy) return err('clanTaken');
  if (s.hero.gold < fee) return err('needGold', { n: fee });
  s.hero.gold -= fee;
  m.hiredBy = 'player_kingdom';
  const seat = myFiefs(s)[0];
  s.mapParties.push({ id: `minor_${m.id}_${absDay(s.clock)}`, name: m.name, kind: 'lord', kingdom: 'player_kingdom', x: seat.x + 4, z: seat.z + 4, vx: 0, vz: 0, speed: 4.6, size: m.strength, troops: [{ troopId: m.troopId, count: m.strength, wounded: 0 }], isNaval: false, homeSettlementId: seat.id, leaderName: m.leader, relation: 20, patrolAngle: 0, goal: 'patrol', wealth: 400 });
  log(s, 'log.minorHired', { clan: m.name });
  return null;
}

// ---- Armies --------------------------------------------------------------------------------

export function inviteCost(s: CampaignState, partyId: string): number {
  const p = s.mapParties.find((x) => x.id === partyId);
  // Kin and sworn companions come without being asked twice
  if (!p || p.kind === 'companion') return 0;
  const far = Math.hypot(p.x - s.partyX, p.z - s.partyZ);
  return Math.max(5, Math.round((12 + p.size * 0.12 + far * 0.15) * (1 + myPolicies(s).armyCost + feat(s.hero, 'army_cost') + feat(s.hero, 'army_gather_cost'))));
}
export const myArmy = (s: CampaignState): CampaignState['armies'][number] | undefined => s.armies.find((a) => a.leaderPartyId === 'player');
export function callToArmy(s: CampaignState, partyId: string): Result {
  if (s.service.kind !== 'vassal' && s.service.kind !== 'ruler' && s.mapParties.find((x) => x.id === partyId)?.kind !== 'companion') return err('needVassal');
  const p = s.mapParties.find((x) => x.id === partyId);
  if (!p || p.armyId || p.battleId || (p.kind === 'companion' ? !s.clanOrders.join : p.kingdom !== allegiance(s))) return err('partyBusy');
  const cost = inviteCost(s, partyId);
  if (s.hero.influence < cost) return err('needInfluence', { n: cost });
  s.hero.influence -= cost;
  let a = myArmy(s);
  if (!a) {
    a = { id: `army_${absDay(s.clock)}`, leaderPartyId: 'player', memberPartyIds: [], cohesion: 100, kingdom: side(s) };
    s.armies.push(a);
  }
  a.memberPartyIds.push(partyId);
  p.armyId = a.id;
  a.gatherUntil = Math.max(a.gatherUntil ?? 0, absHour(s.clock) + Math.min(48, 4 + Math.hypot(p.x - s.partyX, p.z - s.partyZ) / 1.6));
  p.goal = 'follow';
  return null;
}
/** Everyone called has come in, or the time given them has run out. */
export const armyCanActNow = (s: CampaignState, a: CampaignState['armies'][number]): boolean => absHour(s.clock) >= (a.gatherUntil ?? 0) || armyMissing(s, a) === 0;
export function armyMissing(s: CampaignState, a: CampaignState['armies'][number]): number {
  const at = a.leaderPartyId === 'player' ? { x: s.partyX, z: s.partyZ } : s.mapParties.find((p) => p.id === a.leaderPartyId);
  return at ? a.memberPartyIds.filter((id) => { const p = s.mapParties.find((x) => x.id === id); return p && Math.hypot(p.x - at.x, p.z - at.z) > 6; }).length : 0;
}
/** A well-fed army stays together; one that shares nothing drifts apart. */
export const armyFood = (s: CampaignState): number => { const a = myArmy(s); return a ? a.memberPartyIds.reduce((v, id) => v + (s.mapParties.find((p) => p.id === id)?.size ?? 0), 0) / 40 : 0; };
export const cohesionLoss = (s: CampaignState, members: number): number => (2 + members * 0.8) * (1 + feat(s.hero, 'cohesion_loss')) * (s.morale < 40 ? 1.4 : 1);
export function boostCohesion(s: CampaignState): Result {
  const a = myArmy(s);
  if (!a) return err('noArmy');
  if (s.hero.influence < 15) return err('needInfluence', { n: 15 });
  s.hero.influence -= 15;
  a.cohesion = Math.min(100, a.cohesion + 25);
  return null;
}
export function disbandArmy(s: CampaignState, id: string): void {
  s.mapParties.forEach((p) => { if (p.armyId === id) { p.armyId = undefined; p.goal = 'travel'; p.thinkAt = 0; } });
  s.armies = s.armies.filter((a) => a.id !== id);
}
