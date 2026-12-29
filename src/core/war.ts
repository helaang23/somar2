import { TROOPS } from '../data/troops';
import type { ActiveBattleSetup, CampaignState, FieldBattle, HostParty, KingdomId, MapParty, PartyTroopStack, SettlementDef, SiegeEngineKind, SiegeStage } from '../data/types';
import { getCampaignBiome } from '../data/world';
import { stackPower } from '../game/combatMath';
import { armyAllies, garrisonTroops, partyLabel, partyPower, partyTactics } from './battleOutcome';
import { absDay, absHour } from './clock';
import { addCrime } from './actions';
import { feat, allegiance, atWar, changeRealm, chronicle, clamp, getPartyCounts, grantSkillXp, heroById, kingdomOf, log, roll, side, townById } from './gameState';
import { captureFief, disbandArmy, warOnClan } from './kingdom';
import { partyPerk } from './perks';
import { headcount } from './setup';

/** How far a horn carries on the map: parties inside this ring may join a fight. */
export const JOIN_RADIUS = 14;
const dist = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);
export const isOutlaw = (p: MapParty): boolean => p.kind === 'bandit' || p.kind === 'naval_raider';
const partyRealm = (s: CampaignState, p: MapParty): KingdomId | undefined => (p.kind === 'companion' ? side(s) : p.kingdom);
export const friends = (s: CampaignState, a: KingdomId | undefined, b: KingdomId | undefined): boolean => !!a && !!b && (a === b || !!kingdomOf(s, a)?.allies?.includes(b));
export const enemies = (s: CampaignState, a: MapParty, b: MapParty): boolean => (isOutlaw(a) !== isOutlaw(b) ? true : !isOutlaw(a) && atWar(s, partyRealm(s, a), partyRealm(s, b)));

/** Fit to march to a battle: free, rested, fed, not half made of wounded, and strong enough to matter. */
export function fit(s: CampaignState, p: MapParty): boolean {
  if (p.hideout || p.battleId || p.isNaval || (p.kind !== 'lord' && p.kind !== 'companion') || (p.restUntil ?? 0) > absHour(s.clock)) return false;
  if (heroById(s, p.heroId)?.captiveOf) return false;
  const hurt = p.troops.reduce((v, t) => v + t.wounded, 0);
  return p.size >= 12 && hurt < p.size * 0.5;
}
/** Parties of one banner near a place, nearest first. A hopeless fight tempts nobody. */
function near(s: CampaignState, at: { x: number; z: number }, realm: KingdomId | undefined, skip: string[], mine: number, theirs: number, r = JOIN_RADIUS): MapParty[] {
  let pw = mine;
  return s.mapParties.filter((p) => !skip.includes(p.id) && fit(s, p) && friends(s, realm, partyRealm(s, p)) && dist(p, at) < r).sort((a, b) => dist(a, at) - dist(b, at)).filter((p) => {
    const own = stackPower(p.troops);
    if ((pw + own) / Math.max(1, theirs) < 0.35) return false;
    pw += own;
    return true;
  });
}
export const armyOf = (s: CampaignState, p: MapParty): MapParty[] => {
  const a = s.armies.find((x) => x.id === p.armyId);
  return a ? s.mapParties.filter((x) => x.armyId === a.id && x.id !== p.id && dist(x, p) < 14) : [];
};

/** Everyone who would stand with the hero and against him if he fought this party here and now. */
export function muster(s: CampaignState, p: MapParty): { ally: MapParty[]; enemy: MapParty[] } {
  const own = armyAllies(s);
  if (p.hideout || p.isNaval || s.partyOnShip) return { ally: p.isNaval ? [] : own, enemy: [] };
  const mine = partyPower(s);
  const core = [p, ...armyOf(s, p)];
  const foePw = core.reduce((v, x) => v + stackPower(x.troops), 0);
  const skip = [...core, ...own].map((x) => x.id);
  const enemy = isOutlaw(p) ? [] : near(s, p, partyRealm(s, p), skip, foePw, mine).filter((x) => partyRealm(s, x) !== side(s));
  const total = foePw + enemy.reduce((v, x) => v + stackPower(x.troops), 0);
  // Only a quarrel they share brings other lords in; the clan's own people always come
  const help = near(s, p, side(s), [...skip, ...enemy.map((x) => x.id)], mine, total).filter((x) => x.kind === 'companion' ? s.clanOrders.join : isOutlaw(p) || atWar(s, x.kingdom, p.kingdom));
  return { ally: [...own, ...help], enemy: [...core.slice(1), ...enemy] };
}

const fresh = (t: PartyTroopStack[]): PartyTroopStack[] => t.map((x) => ({ troopId: x.troopId, count: x.count - x.wounded, wounded: 0 })).filter((x) => x.count > 0);
export const mergeStacks = (list: PartyTroopStack[][]): PartyTroopStack[] => {
  const m = new Map<string, PartyTroopStack>();
  list.flat().forEach((t) => { const e = m.get(t.troopId); if (e) e.count += t.count; else m.set(t.troopId, { ...t }); });
  return [...m.values()];
};
const turn = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/** Turns map positions into bearings on the field, so help arrives from the road it came by. */
function hostsFrom(at: { x: number; z: number }, home: number, list: MapParty[]): HostParty[] {
  return list.map((p) => ({ id: p.id, name: partyLabel(p), troops: fresh(p.troops), yaw: dist(p, at) < 1.8 ? 0 : clamp(turn(Math.atan2(p.x - at.x, p.z - at.z) - home), -1.1, 1.1) })).filter((h) => h.troops.length);
}
const garrisonHost = (f: SettlementDef): HostParty => ({ id: `garrison:${f.id}`, name: f.name, troops: garrisonTroops(f) });
const land = (x: number, z: number): ActiveBattleSetup['biome'] => { const b = getCampaignBiome(x, z); return b === 'sea' ? 'coast' : b; };

interface Shape { type?: ActiveBattleSetup['type']; title: ActiveBattleSetup['title']; enemyName: string; enemyKingdom: ActiveBattleSetup['enemyKingdom']; biome: ActiveBattleSetup['biome']; stage?: SiegeStage; attacker?: boolean; settlementId?: string; partyId?: string; battleId?: string }
export function buildSetup(s: CampaignState, ally: HostParty[], enemy: HostParty[], o: Shape): ActiveBattleSetup {
  return {
    type: o.type ?? 'field', title: o.title, enemyName: o.enemyName, enemyKingdom: o.enemyKingdom, playerTroops: s.troops.map((t) => ({ ...t })), allyTroops: mergeStacks(ally.map((h) => h.troops)), enemyTroops: mergeStacks(enemy.map((h) => h.troops)), allyHosts: ally, enemyHosts: enemy,
    biome: o.biome, stage: o.stage, isSiegeAttacker: o.attacker, settlementId: o.settlementId, partyId: o.partyId, battleId: o.battleId,
  };
}
export function fieldSetup(s: CampaignState, p: MapParty): ActiveBattleSetup {
  const m = muster(s, p);
  const home = Math.atan2(s.partyX - p.x, s.partyZ - p.z);
  return buildSetup(s, hostsFrom(p, home, m.ally), [{ id: p.id, name: partyLabel(p), troops: fresh(p.troops), yaw: 0 }, ...hostsFrom(p, home + Math.PI, m.enemy)], { title: { k: 'battle.field', p: { enemy: partyLabel(p) } }, enemyName: p.name, enemyKingdom: p.kingdom ?? 'bandit', biome: land(p.x, p.z), partyId: p.id });
}

// ---- Provocation ---------------------------------------------------------------------------

export type Outrage = 'caravan' | 'villager' | 'lord' | 'village' | 'castle' | 'town';
const PRICE: Record<Outrage, { relation: number; influence: number; crime: number }> = {
  caravan: { relation: 25, influence: 150, crime: 40 }, villager: { relation: 20, influence: 100, crime: 35 }, lord: { relation: 35, influence: 200, crime: 50 },
  village: { relation: 30, influence: 150, crime: 45 }, castle: { relation: 45, influence: 250, crime: 60 }, town: { relation: 60, influence: 300, crime: 60 },
};
export const outrageOf = (x: MapParty | SettlementDef): Outrage => ('type' in x ? (x.type === 'village' ? 'village' : x.type === 'castle' ? 'castle' : 'town') : x.kind === 'caravan' ? 'caravan' : x.kind === 'villager' ? 'villager' : 'lord');
export interface Outcome { war: boolean; realm: KingdomId; relation: number; influence: number; crime: number; truce: boolean; sworn: boolean; join: MapParty[] }
/** Exactly what drawing steel on a neutral will cost, told before it is done. */
export function consequences(s: CampaignState, k: KingdomId, what: Outrage, at: { x: number; z: number }, skip: string[] = []): Outcome {
  const p = PRICE[what];
  return {
    war: !atWar(s, side(s), k), realm: k, relation: p.relation, influence: allegiance(s) ? Math.min(Math.floor(s.hero.influence), p.influence) : 0, crime: p.crime, truce: (s.truces[k] ?? 0) > absDay(s.clock), sworn: allegiance(s) === k,
    join: near(s, at, k, skip, 1e6, partyPower(s)),
  };
}
export function provoke(s: CampaignState, k: KingdomId, what: Outrage, at: { x: number; z: number }): void {
  const c = consequences(s, k, what, at);
  if (c.sworn) return;
  changeRealm(s, k, -c.relation - (c.truce ? 15 : 0));
  s.hero.influence = Math.max(0, s.hero.influence - c.influence);
  addCrime(s, k, c.crime);
  if (c.truce) { s.hero.traits.honor = clamp(s.hero.traits.honor - 1, -2, 2); delete s.truces[k]; }
  if (c.war) warOnClan(s, k);
  retaliate(s, k, at);
}
/** Word spreads: lords close by turn on the offender, and the crown calls its banners. */
export function retaliate(s: CampaignState, k: KingdomId, at: { x: number; z: number }): number {
  const now = absHour(s.clock);
  let n = 0;
  s.mapParties.forEach((p) => {
    if (p.kind !== 'lord' || p.kingdom !== k || p.armyId || !fit(s, p) || dist(p, at) > 45) return;
    if (stackPower(p.troops) < partyPower(s) * 0.8) return;
    p.goal = 'chase';
    p.targetSettlementId = 'player';
    p.thinkAt = now + 14;
    n++;
  });
  if (n) log(s, 'log.pursuit', { n, realm: `@kingdom.${k}` });
  callBanners(s, k, true);
  return n;
}

// ---- Armies of the realms ------------------------------------------------------------------

/** The strongest lord spends influence to gather the realm's hosts, then marches on an enemy wall. */
export function callBanners(s: CampaignState, k: KingdomId, angry = false): boolean {
  if (k === 'player_kingdom' || s.armies.some((a) => a.kingdom === k && a.leaderPartyId !== 'player')) return false;
  const now = absHour(s.clock);
  const free = s.mapParties.filter((p) => p.kind === 'lord' && p.kingdom === k && !p.armyId && fit(s, p) && p.goal !== 'siege' && !(p.goal === 'chase' && p.targetSettlementId === 'player') && p.size >= 60);
  const clanOf = (p: MapParty) => s.nobleClans.find((c) => c.id === heroById(s, p.heroId)?.clanId);
  const lead = free.filter((p) => heroById(s, p.heroId)?.role === 'ruler' || (clanOf(p)?.tier ?? 0) >= 2).sort((a, b) => b.size - a.size)[0];
  const clan = lead && clanOf(lead);
  if (!lead || !clan || free.length < 2) return false;
  const called = free.filter((p) => p !== lead).sort((a, b) => dist(a, lead) - dist(b, lead)).filter((p) => {
    const cost = clanOf(p) === clan ? 0 : 12 + dist(p, lead) * 0.15;
    if (clan.influence < cost) return false;
    clan.influence -= cost;
    return true;
  }).slice(0, 6);
  if (!called.length) return false;
  const id = `army_${k}_${absDay(s.clock)}`;
  called.forEach((p) => { p.armyId = id; p.goal = 'follow'; });
  lead.armyId = id;
  lead.goal = 'travel';
  lead.targetSettlementId = lead.homeSettlementId;
  lead.thinkAt = now + (angry ? 20 : 34);
  s.armies.push({ id, kingdom: k, leaderPartyId: lead.id, memberPartyIds: called.map((p) => p.id), cohesion: 100, gatherUntil: now + (angry ? 20 : 34) });
  log(s, 'log.army', { who: lead.name, realm: `@kingdom.${k}`, n: lead.size + called.reduce((v, p) => v + p.size, 0) });
  return true;
}
export const hostOf = (s: CampaignState, p: MapParty): MapParty[] => [p, ...armyOf(s, p)];
const powerOf = (l: MapParty[]): number => l.reduce((v, p) => v + stackPower(p.troops), 0);
const find = (s: CampaignState, ids: string[]): MapParty[] => ids.map((id) => s.mapParties.find((p) => p.id === id)).filter((p): p is MapParty => !!p);

// ---- Battles between other hosts -----------------------------------------------------------

/** Two hosts lock shields on the map for some hours. Returns false when it is too small to matter. */
export function openFieldBattle(s: CampaignState, a: MapParty, b: MapParty): boolean {
  const sa = hostOf(s, a);
  const sb = hostOf(s, b);
  const na = sa.reduce((v, p) => v + p.size, 0);
  const nb = sb.reduce((v, p) => v + p.size, 0);
  if (Math.min(na, nb) < 20 || a.isNaval) return false;
  const id = `fb_${Math.round(absHour(s.clock) * 10)}_${a.id}`;
  const fb: FieldBattle = { id, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, a: sa.map((p) => p.id), b: sb.map((p) => p.id), start: { a: na, b: nb }, until: absHour(s.clock) + 5 + Math.min(12, (na + nb) / 90) };
  [...sa, ...sb].forEach((p) => { p.battleId = id; p.vx = p.vz = 0; });
  s.fieldBattles.push(fb);
  if (na + nb > 120) log(s, 'log.fieldBattle', { a: partyLabel(a), b: partyLabel(b), n: na, m: nb });
  return true;
}
/** Lords within earshot ride to the sound of horns. */
export function joinFieldBattles(s: CampaignState): void {
  s.fieldBattles.forEach((fb) => {
    const A = find(s, fb.a);
    const B = find(s, fb.b);
    if (!A.length || !B.length) return;
    ([['a', A, B], ['b', B, A]] as const).forEach(([key, us, them]) => near(s, fb, partyRealm(s, us[0]), [...fb.a, ...fb.b], powerOf(us), powerOf(them)).forEach((p) => {
      if (p.kind === 'companion' && !s.clanOrders.join) return;
      if (p.armyId && !us.some((x) => x.armyId === p.armyId)) return;
      if (!them.some((x) => enemies(s, p, x))) return;
      fb[key].push(p.id);
      fb.start[key] += p.size;
      p.battleId = fb.id;
      p.vx = p.vz = 0;
    }));
  });
}
const free = (s: CampaignState, fb: FieldBattle): void => { s.mapParties.forEach((p) => { if (p.battleId === fb.id) { p.battleId = undefined; p.thinkAt = 0; if (p.goal !== 'follow') p.goal = 'patrol'; } }); s.fieldBattles = s.fieldBattles.filter((x) => x.id !== fb.id); };
export function bleed(p: MapParty, share: number, rnd: () => number): void {
  p.troops = p.troops.map((t) => ({ ...t, count: Math.max(0, Math.round(t.count * (1 - clamp(share * (0.7 + rnd() * 0.6), 0, 0.95)))) })).filter((t) => t.count > 0).map((t) => ({ ...t, wounded: Math.min(t.wounded, t.count) }));
  if (!p.troops.length) p.troops = [{ troopId: `${TROOPS[p.troops[0]?.troopId]?.culture ?? 'aurelia'}_t1`, count: 2, wounded: 0 }];
  p.size = headcount(p.troops);
}
export function endFieldBattles(s: CampaignState, defeated: (p: MapParty, by: string) => void): void {
  const now = absHour(s.clock);
  s.fieldBattles.slice().forEach((fb) => {
    const A = find(s, fb.a);
    const B = find(s, fb.b);
    if (!A.length || !B.length) { free(s, fb); return; }
    if (now < fb.until || s.meeting?.id === fb.id) return;
    const pa = powerOf(A);
    const pb = powerOf(B);
    const r = (pa / Math.max(1, pb)) ** 1.7;
    const won = roll(s) < r / (1 + r);
    const [win, lose] = won ? [A, B] : [B, A];
    const cost = clamp((0.5 * Math.min(pa, pb)) / Math.max(1, powerOf(win)), 0.05, 0.55);
    free(s, fb);
    win.forEach((p) => { bleed(p, cost, () => roll(s)); p.restUntil = now + 6; });
    if (fb.start.a + fb.start.b > 120) {
      const [n, m] = won ? [fb.start.a, fb.start.b] : [fb.start.b, fb.start.a];
      log(s, 'log.aiBattle', { a: partyLabel(win[0]), b: partyLabel(lose[0]) });
      chronicle(s, 'battle', 'log.battleEntry', { a: partyLabel(win[0]), b: partyLabel(lose[0]), n, m });
    }
    lose.forEach((p) => defeated(p, win[0].id));
  });
}
export const battleSides = (s: CampaignState, fb: FieldBattle): { a: MapParty[]; b: MapParty[] } => ({ a: find(s, fb.a), b: find(s, fb.b) });
/** The hero rides in on one side of a battle already joined. */
export function sideSetup(s: CampaignState, fb: FieldBattle, with_: 'a' | 'b'): ActiveBattleSetup {
  const { a, b } = battleSides(s, fb);
  const [us, them] = with_ === 'a' ? [a, b] : [b, a];
  const own = armyAllies(s).filter((p) => !us.includes(p));
  const home = Math.atan2(us[0].x - them[0].x, us[0].z - them[0].z);
  const line = (l: MapParty[]): HostParty[] => l.map((p, i) => ({ id: p.id, name: partyLabel(p), troops: fresh(p.troops), yaw: i ? ((i % 2 ? 1 : -1) * 0.2 * Math.ceil(i / 2)) : 0 })).filter((h) => h.troops.length);
  return buildSetup(s, [...line(us), ...hostsFrom(fb, home, own)], line(them), { title: { k: 'battle.field', p: { enemy: partyLabel(them[0]) } }, enemyName: them[0].name, enemyKingdom: them[0].kingdom ?? 'bandit', biome: land(fb.x, fb.z), partyId: them[0].id, battleId: fb.id });
}

// ---- Sieges the hero did not start ---------------------------------------------------------

export const besieger = (s: CampaignState, f: SettlementDef | undefined): MapParty | undefined => (f?.siege ? s.mapParties.find((p) => p.id === f.siege!.by) : undefined);
export const siegeHost = (s: CampaignState, f: SettlementDef): MapParty[] => { const p = besieger(s, f); return p ? hostOf(s, p) : []; };
/** From outside: fall on the camp, and the garrison comes out to help. */
export function reliefSetup(s: CampaignState, f: SettlementDef, stage: 'relief' | 'sally' = 'relief'): ActiveBattleSetup {
  const foes = siegeHost(s, f);
  const own = armyAllies(s);
  const help = near(s, f, side(s), [...foes, ...own].map((p) => p.id), partyPower(s), powerOf(foes)).filter((p) => enemies(s, p, foes[0]));
  const out = garrisonTroops(f).map((t) => ({ ...t, count: Math.round(t.count * 0.6) })).filter((t) => t.count);
  return buildSetup(s, [{ id: `garrison:${f.id}`, name: f.name, troops: out, yaw: stage === 'sally' ? 0 : 1 }, ...hostsFrom(f, 0, [...own, ...help])], foes.map((p, i) => ({ id: p.id, name: partyLabel(p), troops: fresh(p.troops), yaw: i * 0.15 })), { title: { k: `battle.${stage}`, p: { place: f.name } }, enemyName: foes[0].name, enemyKingdom: foes[0].kingdom ?? 'bandit', biome: land(f.x, f.z), stage, settlementId: f.id, partyId: foes[0].id });
}
/** From inside: hold the wall with the garrison. */
export function defenceSetup(s: CampaignState, f: SettlementDef): ActiveBattleSetup {
  const foes = siegeHost(s, f);
  return buildSetup(s, [garrisonHost(f), ...hostsFrom(f, Math.PI, armyAllies(s))], foes.map((p) => ({ id: p.id, name: partyLabel(p), troops: fresh(p.troops) })), { type: 'siege', title: { k: 'battle.defence', p: { place: f.name } }, enemyName: foes[0].name, enemyKingdom: foes[0].kingdom ?? 'bandit', biome: land(f.x, f.z), stage: 'walls', attacker: false, settlementId: f.id, partyId: foes[0].id });
}
/** Share of the party lost slipping through the lines; good tactics find the gap. */
export const breakInLoss = (s: CampaignState, f: SettlementDef): number => { const foe = siegeHost(s, f).reduce((v, p) => v + p.size, 0); return clamp((0.1 + foe / 4000) * (1 - partyTactics(s) * 0.0035) * (1 - partyPerk(s)('retreat_save')), 0.02, 0.45); };
export function breakIn(s: CampaignState, f: SettlementDef): number {
  const share = breakInLoss(s, f);
  let n = 0;
  s.troops = s.troops.map((t) => { const go = Math.round(t.count * share * (0.6 + roll(s) * 0.8)); n += go; return { ...t, count: t.count - go }; }).filter((t) => t.count > 0).map((t) => ({ ...t, wounded: Math.min(t.wounded, t.count) }));
  grantSkillXp(s, 'tactics', 60);
  s.meeting = null;
  log(s, 'log.brokeIn', { place: f.name, n });
  return n;
}
/** Terms before the assault: the stronger the walls and the larger the purse, the likelier they ride off. */
export const parleyCost = (s: CampaignState, f: SettlementDef): number => Math.round((siegeHost(s, f).reduce((v, p) => v + p.size, 0) * 7 + 400) / 50) * 50;
export const parleyChance = (s: CampaignState, f: SettlementDef): number => clamp(0.2 + s.hero.skills.charm.level * 0.002 + (stackPower(garrisonTroops(f)) + partyPower(s)) / Math.max(1, powerOf(siegeHost(s, f))) * 0.3 - (f.siege?.hours ?? 0) * 0.002, 0.05, 0.9);
export function parley(s: CampaignState, f: SettlementDef): boolean {
  const n = parleyCost(s, f);
  const foes = siegeHost(s, f);
  if (roll(s) > parleyChance(s, f)) { f.parleyUntil = absHour(s.clock) + 24; return false; }
  s.hero.gold -= n;
  endSiege(s, f, foes, 72);
  log(s, 'log.parley', { place: f.name, n });
  return true;
}
export function endSiege(s: CampaignState, f: SettlementDef, foes: MapParty[], rest: number): void {
  f.siege = null;
  foes.forEach((p) => { p.goal = p.goal === 'follow' ? 'follow' : 'travel'; p.targetSettlementId = p.homeSettlementId; p.restUntil = absHour(s.clock) + rest; p.thinkAt = absHour(s.clock) + rest / 2; });
  const a = s.armies.find((x) => x.id === foes[0]?.armyId);
  if (a) disbandArmy(s, a.id);
}
/** AI against AI: the wall decides together with numbers. */
export function stormFief(s: CampaignState, f: SettlementDef, guard: number, defeated: (p: MapParty, by: string) => void): void {
  const foes = siegeHost(s, f);
  const atk = powerOf(foes);
  const men = f.garrison + f.militia;
  const n = foes.reduce((v, p) => v + p.size, 0);
  const def = stackPower(garrisonTroops(f)) * (0.9 + (f.buildings.find((b) => b.id === 'walls')?.level ?? 0) * 0.12) * guard;
  const r = (atk / Math.max(1, def)) ** 1.6;
  const lead = foes[0];
  if (roll(s) < r / (1 + r)) {
    chronicle(s, 'siege', 'log.stormed', { a: partyLabel(lead), place: f.name, n, m: men });
    captureFief(s, f.id, lead.kingdom ?? null, heroById(s, lead.heroId)?.clanId ?? s.nobleClans.find((c) => c.kingdom === lead.kingdom)?.id ?? '');
    foes.forEach((p) => bleed(p, 0.3, () => roll(s)));
    endSiege(s, f, foes, 24);
  } else {
    f.garrison = Math.max(10, Math.round(f.garrison * 0.7));
    log(s, 'log.siegeBroken', { place: f.name });
    chronicle(s, 'siege', 'log.heldOut', { a: partyLabel(lead), place: f.name, n, m: men });
    endSiege(s, f, foes, 48);
    if (roll(s) < 0.35) defeated(lead, `garrison:${f.id}`);
    else foes.forEach((p) => bleed(p, 0.5, () => roll(s)));
  }
}

// ---- The hero's own siege ------------------------------------------------------------------

export const ENGINE_HP: Record<SiegeEngineKind, number> = { ram: 0, tower: 0, ballista: 60, fire_ballista: 55, onager: 80, fire_onager: 75, trebuchet: 120 };
export const ENGINE_HOURS: Record<SiegeEngineKind, number> = { ram: 12, tower: 20, ballista: 10, fire_ballista: 14, onager: 14, fire_onager: 19, trebuchet: 24 };
/** Damage per hour to the wall and to the engines upon it. */
export const ENGINE_FIRE: Partial<Record<SiegeEngineKind, { wall: number; guns: number }>> = { ballista: { wall: 0.15, guns: 9 }, fire_ballista: { wall: 0.2, guns: 14 }, onager: { wall: 0.75, guns: 5 }, fire_onager: { wall: 0.9, guns: 8 }, trebuchet: { wall: 1.5, guns: 2 } };
export const SLOTS = 4;
export function openSiege(s: CampaignState, id: string): void {
  const f = townById(s, id)!;
  const lvl = f.buildings.find((b) => b.id === 'walls')?.level ?? 1;
  s.siegePrep = { settlementId: id, name: f.name, wallsLevel: lvl, defenderCount: f.garrison, militiaCount: f.militia, foodDays: Math.max(2, Math.round(f.food / Math.max(1, (f.garrison + f.militia) / 45))), ramBuilt: false, towers: 0, wallHp: 100, hours: 0, works: [], engines: [], guns: Array.from({ length: 1 + Math.min(3, lvl) }, () => 90), keep: null, news: [] };
  f.siege = { by: 'player', hours: 0 };
  s.partyX = f.x + 3;
  s.partyZ = f.z + 3.4;
  s.partyTargetX = s.partyTargetZ = null;
  s.waitingUntil = 0;
  s.meeting = null;
  s.graceUntil = Math.max(s.graceUntil, absHour(s.clock) + 6);
  log(s, 'log.siege', { who: s.hero.name, place: f.name });
}
export function liftSiege(s: CampaignState): void {
  const f = townById(s, s.siegePrep?.settlementId);
  if (f?.siege?.by === 'player') f.siege = null;
  s.siegePrep = null;
  s.graceUntil = Math.max(s.graceUntil, absHour(s.clock) + 3);
}
export const siegeLimit = (s: CampaignState, k: SiegeEngineKind): boolean => { const w = s.siegePrep!; const q = w.works.filter((x) => x.kind === k).length; return k === 'ram' ? w.ramBuilt || q > 0 : k === 'tower' ? w.towers + q >= 2 : w.engines.length + w.works.filter((x) => ENGINE_HP[x.kind]).length >= 8; };
export function queueWork(s: CampaignState, k: SiegeEngineKind): void { if (!siegeLimit(s, k)) s.siegePrep!.works.push({ kind: k, left: ENGINE_HOURS[k] }); }
export const workRate = (s: CampaignState): number => Math.min(5, (1 + partyPerk(s)('siege_speed') + feat(s.hero, 'siege_work')) * (1 + s.hero.skills.engineering.level * 0.006 + getPartyCounts(s.troops).healthy * 0.006 + armyAllies(s).reduce((v, p) => v + p.size, 0) * 0.002));
/** Rolls the whole park onto the line at once, so the walls cannot pick engines off one by one. */
export function deployPark(s: CampaignState): number {
  const w = s.siegePrep!;
  let room = SLOTS - w.engines.filter((e) => e.out).length;
  let n = 0;
  w.engines.forEach((e) => { if (!e.out && room > 0 && e.hp > 20) { e.out = true; room--; n++; } });
  return n;
}
export function toggleEngine(s: CampaignState, id: number): void {
  const w = s.siegePrep!;
  const e = w.engines.find((x) => x.id === id);
  if (e && (e.out || w.engines.filter((x) => x.out).length < SLOTS)) e.out = !e.out;
}
/** One hour before the walls: carpenters work, both sides shoot, the granary empties. */
export function siegeHour(s: CampaignState): void {
  const w = s.siegePrep;
  const f = townById(s, w?.settlementId);
  if (!w || !f) return;
  const say = (k: string, p?: Record<string, string | number>): void => { w.news = [{ k, p }, ...w.news].slice(0, 5); };
  w.hours++;
  f.siege = { by: 'player', hours: w.hours };
  const job = w.works[0];
  if (job) {
    job.left -= workRate(s);
    if (job.left <= 0) {
      w.works.shift();
      if (job.kind === 'ram') w.ramBuilt = true;
      else if (job.kind === 'tower') w.towers++;
      else w.engines.push({ id: w.hours * 10 + w.engines.length, kind: job.kind, hp: ENGINE_HP[job.kind], out: false });
      say('siegenews.built', { what: `@siege.${job.kind}` });
      grantSkillXp(s, 'engineering', 30);
    }
  }
  const eng = 1 + s.hero.skills.engineering.level * 0.003 + partyPerk(s)('siege_hp') * 0.5;
  w.engines.filter((e) => e.out).forEach((e) => {
    const fire = ENGINE_FIRE[e.kind]!;
    const was = w.wallHp;
    w.wallHp = Math.max(0, w.wallHp - (fire.wall * eng * (0.7 + roll(s) * 0.6)) / (0.75 + w.wallsLevel * 0.25));
    if ((was >= 45 && w.wallHp < 45) || (was >= 15 && w.wallHp < 15)) say('siegenews.breach');
    const up = w.guns.map((h, i) => ({ h, i })).filter((g) => g.h > 0);
    if (up.length) {
      const g = up[Math.floor(roll(s) * up.length)];
      w.guns[g.i] = Math.max(0, g.h - fire.guns * eng * (0.6 + roll(s) * 0.8));
      if (!w.guns[g.i]) say('siegenews.gunDown');
    }
    if (e.kind === 'onager' && roll(s) < 0.4 && f.garrison > 20) f.garrison--;
  });
  w.guns.forEach((h) => {
    const mark = w.engines.filter((e) => e.out);
    if (h <= 0 || !mark.length) return;
    const e = mark[Math.floor(roll(s) * mark.length)];
    e.hp -= 5 * (0.6 + roll(s) * 0.8);
    if (e.hp <= 0) { w.engines = w.engines.filter((x) => x !== e); say('siegenews.lost', { what: `@siege.${e.kind}` }); }
  });
  // Damaged engines mend in the park
  w.engines.forEach((e) => { if (!e.out) e.hp = Math.min(ENGINE_HP[e.kind], e.hp + 2); });
  if (w.hours % 24 === 0) {
    w.foodDays = Math.max(0, w.foodDays - 1);
    if (!w.foodDays) { f.garrison = Math.max(12, Math.round(f.garrison * 0.88)); f.militia = Math.round(f.militia * 0.85); f.food = 0; say('siegenews.hunger'); }
  }
  w.defenderCount = f.garrison;
  w.militiaCount = Math.round(f.militia);
}
export const attackHosts = (s: CampaignState, f: SettlementDef): MapParty[] => {
  const own = armyAllies(s);
  return [...own, ...near(s, f, side(s), own.map((p) => p.id), partyPower(s), stackPower(garrisonTroops(f))).filter((p) => p.kind === 'companion' ? s.clanOrders.join : atWar(s, p.kingdom, f.ownerKingdom))];
};
export function assaultSetup(s: CampaignState, f: SettlementDef): ActiveBattleSetup {
  return buildSetup(s, hostsFrom(f, 0, attackHosts(s, f)).map((h) => ({ ...h, yaw: 0 })), [garrisonHost(f)], { type: 'siege', title: { k: 'battle.siege', p: { place: f.name } }, enemyName: f.name, enemyKingdom: f.ownerKingdom, biome: land(f.x, f.z), stage: 'walls', attacker: true, settlementId: f.id });
}
/** The best few who fell back behind the last door: 5 to 15 in a hundred of the garrison. */
export function keepGuard(s: CampaignState, f: SettlementDef, garrison: number): PartyTroopStack[] {
  const c = f.originalCulture;
  const n = Math.round(clamp(garrison * (0.05 + roll(s) * 0.1), 6, 60));
  const elite = Math.max(1, Math.round(n * 0.25));
  const shock = Math.round(n * 0.35);
  return [{ troopId: `${c}_t5_shield`, count: elite, wounded: 0 }, { troopId: `${c}_t4_shock`, count: shock, wounded: 0 }, { troopId: `${c}_t3_shield`, count: Math.max(1, n - elite - shock), wounded: 0 }].filter((t) => t.count > 0);
}
export const KEEP_SQUAD = 40;
export function keepSquad(s: CampaignState): PartyTroopStack[] {
  let room = KEEP_SQUAD;
  return [...s.troops].sort((a, b) => (TROOPS[b.troopId]?.tier ?? 0) - (TROOPS[a.troopId]?.tier ?? 0)).flatMap((t) => { const n = Math.min(room, t.count - t.wounded); room -= Math.max(0, n); return n > 0 ? [{ troopId: t.troopId, count: n, wounded: 0 }] : []; });
}
/** Only the picked squad goes in. Whatever happens indoors, the army outside stands untouched. */
export function keepSetup(s: CampaignState, f: SettlementDef): ActiveBattleSetup {
  const squad = keepSquad(s);
  const lent = squad.length ? [] : attackHosts(s, f).slice(0, 1).map((p) => ({ id: p.id, name: partyLabel(p), troops: fresh(p.troops).sort((a, b) => TROOPS[b.troopId].tier - TROOPS[a.troopId].tier).slice(0, 2).map((t) => ({ ...t, count: Math.min(20, t.count) })) }));
  const guard: HostParty = { id: `keep:${f.id}`, name: f.name, troops: s.siegePrep!.keep!.map((t) => ({ ...t })) };
  return { ...buildSetup(s, lent, [guard], { type: 'siege', title: { k: 'battle.keep', p: { place: f.name } }, enemyName: f.name, enemyKingdom: f.ownerKingdom, biome: land(f.x, f.z), stage: 'keep', attacker: true, settlementId: f.id }), playerTroops: squad };
}
export const keepReserves = (s: CampaignState, f: SettlementDef): number => getPartyCounts(s.troops).healthy + attackHosts(s, f).reduce((v, p) => v + p.size, 0);

// ---- Raids ---------------------------------------------------------------------------------

/** The village watch comes out to meet raiders, by land or from the beach. */
export function raidSetup(s: CampaignState, f: SettlementDef, sea = false): ActiveBattleSetup {
  const c = f.originalCulture;
  const n = Math.max(6, Math.round(f.militia * 0.55));
  const guard: PartyTroopStack[] = [{ troopId: `${c}_t1`, count: Math.round(n * 0.75), wounded: 0 }, { troopId: `${c}_t2_shot`, count: Math.max(1, Math.round(n * 0.25)), wounded: 0 }];
  const foes = near(s, f, f.ownerKingdom, [], 1e6, partyPower(s));
  const home = Math.atan2(s.partyX - f.x, s.partyZ - f.z);
  return { ...buildSetup(s, sea ? [] : hostsFrom(f, home, armyAllies(s)), [{ id: `watch:${f.id}`, name: f.name, troops: guard }, ...hostsFrom(f, home + Math.PI, foes)], { title: { k: sea ? 'battle.coast' : 'battle.raid', p: { place: f.name } }, enemyName: f.name, enemyKingdom: f.ownerKingdom, biome: sea ? 'coast' : land(f.x, f.z), settlementId: f.id }), raid: true };
}
