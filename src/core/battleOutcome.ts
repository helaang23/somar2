import { TROOPS } from '../data/cultures';
import { shipOf } from '../data/naval';
import { ITEMS } from '../data/items';
import type { ActiveBattleSetup, BattleReport, CampaignState, HostParty, MapParty, PartyTroopStack, SettlementDef, SkillId } from '../data/types';
import { getCampaignBiome } from '../data/world';
import { fightersOf, simulateBattle, type SimFighter } from '../game/battleSim';
import { heroProfile, profilePower, stackPower, type FighterProfile } from '../game/combatMath';
import { absDay, absHour } from './clock';
import { addItem, findItem } from './economy';
import { addMorale, allegiance, changeRealm, changeRelation, chronicle, clamp, computeMorale, feat, gainRenown, getPartyCapacity, getPartyCounts, grantHeroXp, grantSkillXp, heroById, hostileTo, log, roll, townById } from './gameState';
import { deathChance, succession } from './dynasty';
import { captureFief, deed, disbandArmy, myArmy } from './kingdom';
import { battleQuests, relicsOf } from './quests';
import { shipStats, type ShipStats } from './ship';
import { assaultSetup, endSiege, fieldSetup, keepGuard, keepReserves, liftSiege, openSiege, siegeHost } from './war';
import { plunder } from './actions';
import { partyPerk, partySkill } from './perks';

export const heroFighter = (s: CampaignState): FighterProfile => heroProfile(s.hero, findItem(s), partyPerk(s));
export const partyPower = (s: CampaignState): number => stackPower(s.troops) + profilePower(heroFighter(s)) + armyAllies(s).reduce((v, p) => v + stackPower(p.troops), 0);
/** Friendly hosts close enough to join: the hero's own army, and lords of the same realm. */
export function armyAllies(s: CampaignState): MapParty[] {
  const a = myArmy(s) ?? s.armies.find((x) => x.memberPartyIds.includes('player'));
  if (!a) return [];
  return s.mapParties.filter((p) => (a.memberPartyIds.includes(p.id) || a.leaderPartyId === p.id) && Math.hypot(p.x - s.partyX, p.z - s.partyZ) < 14);
}
const merge = (list: PartyTroopStack[][]): PartyTroopStack[] => {
  const m = new Map<string, PartyTroopStack>();
  list.flat().forEach((t) => {
    const n = t.count - t.wounded;
    if (n <= 0) return;
    const e = m.get(t.troopId);
    if (e) e.count += n;
    else m.set(t.troopId, { troopId: t.troopId, count: n, wounded: 0 });
  });
  return [...m.values()];
};

/** A people born to the oar hits harder on a deck. */
export const seaLegs = (p: FighterProfile, k: number): FighterProfile => (k === 1 ? p : { ...p, weapons: p.weapons.map((w) => ({ ...w, raw: w.raw * k })) });

/** Captain perks act on the soldiers a hero leads, in the field and in auto-resolve alike. */
export function drillTroop(p: FighterProfile, troopId: string, perk: (k: string) => number, ship?: Pick<ShipStats, 'boarding' | 'archery' | 'cover'>): FighterProfile {
  const t = TROOPS[troopId];
  if (!t) return p;
  const q: FighterProfile = { ...p, zones: { ...p.zones }, weapons: p.weapons.map((w) => ({ ...w })) };
  const inf = t.role === 'infantry';
  const armor = 1 + (inf ? perk('inf_armor') : 0) + perk('form_def') * 0.5 + perk('ban_armor') + (ship ? perk('deck_armor') + ship.cover * 0.5 : 0);
  (['head', 'body', 'arms', 'legs'] as const).forEach((z) => { q.zones[z] *= armor; });
  if (['spear', 'lance', 'polearm_2h'].includes(t.weaponKind)) q.hp *= 1 + perk('pole_hp');
  if (t.weaponKind === 'crossbow') q.shieldHp *= 1 + perk('xb_shield');
  q.shieldHp *= 1 + perk('ban_shield');
  q.mountHp *= 1 + perk('ban_mount');
  q.footSpeed *= 1 + perk('ban_speed');
  q.mountSpeed *= 1 + perk('ban_speed');
  q.cover = perk('ban_cover');
  if (inf) q.footSpeed *= 1 + perk('inf_spd');
  if (t.archetype === 'skirmisher') q.footSpeed *= 1 + perk('skirm_spd');
  q.weapons.forEach((w) => {
    if (w.ranged) w.speed *= 1 + perk('arc_reload');
    if (t.mounted && !w.ranged) w.raw *= 1 + perk('cav_charge') * 0.5 + perk('ban_charge');
    w.raw *= 1 + perk(w.ranged ? 'ban_ranged' : 'ban_melee');
    if (w.ranged) w.skill *= 1 + perk('ban_aim');
    else w.speed *= 1 + perk('ban_swing');
    w.raw *= 1 + perk('army_dmg') * 0.5;
    // On a pitching deck, sea legs count for more than drill
    if (ship) w.raw *= (1 + perk('deck_dmg')) * (w.ranged ? ship.archery : ship.boarding);
  });
  return q;
}

export function garrisonTroops(f: SettlementDef): PartyTroopStack[] {
  const c = f.originalCulture;
  const g = f.garrison;
  return [
    { troopId: `${c}_t2_foot`, count: Math.round(g * 0.3), wounded: 0 }, { troopId: `${c}_t3_shield`, count: Math.round(g * 0.3), wounded: 0 }, { troopId: `${c}_t3_${c === 'brevand' ? 'crossbow' : 'archer'}`, count: Math.round(g * 0.25), wounded: 0 },
    { troopId: `${c}_t4_shock`, count: Math.round(g * 0.15), wounded: 0 }, { troopId: `${c}_t1`, count: f.militia, wounded: 0 },
  ].filter((t) => t.count > 0);
}

export const HIDEOUT_PARTY = 9;
export function partySetup(s: CampaignState, p: MapParty): ActiveBattleSetup {
  const allies = armyAllies(s);
  const naval = p.isNaval || s.partyOnShip;
  const biome = getCampaignBiome(p.x, p.z);
  // A camp is stormed by a picked handful, or the outlaws would be warned
  if (p.hideout) {
    let room = HIDEOUT_PARTY;
    const picked = [...s.troops].sort((a, b) => (TROOPS[b.troopId]?.tier ?? 0) - (TROOPS[a.troopId]?.tier ?? 0)).flatMap((t) => { const n = Math.min(room, t.count - t.wounded); room -= Math.max(0, n); return n > 0 ? [{ troopId: t.troopId, count: n, wounded: 0 }] : []; });
    return { type: 'field', title: { k: 'battle.hideout', p: { enemy: partyLabel(p) } }, enemyName: p.name, enemyKingdom: 'bandit', playerTroops: picked, enemyTroops: merge([p.troops]), allyTroops: [], biome: biome === 'sea' ? 'coast' : biome, partyId: p.id };
  }
  if (!naval) return fieldSetup(s, p);
  return {
    type: 'naval', title: { k: 'battle.naval', p: { enemy: partyLabel(p) } }, enemyName: p.name, enemyKingdom: p.kingdom ?? 'bandit', playerTroops: s.troops.map((t) => ({ ...t })), enemyTroops: merge([p.troops]), allyTroops: [], biome: 'sea', shipType: shipOf(s.currentShipType).model, partyId: p.id,
  };
}
/** Bandit bands have translated names; people and houses keep their own. */
export const partyLabel = (p: Pick<MapParty, 'factionId' | 'name' | 'kind' | 'hideout'>): string => (p.hideout ? `@lair.${p.factionId}` : p.factionId ? `@bandit.${p.factionId}` : p.kind === 'caravan' ? '@party.caravan' : p.kind === 'villager' ? '@party.villager' : p.name);
export const siegeSetup = (s: CampaignState, f: SettlementDef): ActiveBattleSetup => assaultSetup(s, f);

export interface FightResult {
  outcome: BattleReport['outcome'];
  /** Men of the hero's own party who went down. */
  allyDown: PartyTroopStack[];
  allyHostDown: number;
  /** Every man down with the host he marched with, so the right lord, clan or garrison pays for him. */
  losses: { side: 'ally' | 'enemy'; host: string; troopId: string; count: number }[];
  enemyDown: PartyTroopStack[];
  playerKills: number;
  playerHp: number;
  playerDown: boolean;
  /** Share of enemies felled by blunt weapons, who live to be ransomed. */
  stunnedShare: number;
  auto: boolean;
  /** Practice earned with the hero's own hands, per skill. */
  deeds?: Partial<Record<SkillId, number>>;
}

/** Fights without a scene, with the same rules, the hero standing in the line. */
export function autoResolve(s: CampaignState, setup: ActiveBattleSetup): FightResult {
  const ship = setup.type === 'naval' ? shipStats(s) : undefined;
  const perk = partyPerk(s, !!ship);
  const deck = 1 + (ship ? feat(s.hero, 'sea_combat') : 0);
  const mine = fightersOf(setup.playerTroops).map((f) => ({ ...f, profile: seaLegs(drillTroop(f.profile, f.troopId!, perk, ship), deck) }));
  const tagged = (list: HostParty[] | undefined, all: PartyTroopStack[]): { fighters: SimFighter[]; host: string[] } => { const hosts = list ?? [{ id: 'host', name: '', troops: all }]; const fighters: SimFighter[] = []; const host: string[] = []; hosts.forEach((h) => fightersOf(h.troops).forEach((f) => { fighters.push(f); host.push(h.id); })); return { fighters, host }; };
  const help = tagged(setup.allyHosts, setup.allyTroops ?? []);
  const allies = help.fighters;
  const foes = tagged(setup.enemyHosts, setup.enemyTroops);
  const me: SimFighter = { troopId: null, profile: seaLegs({ ...heroFighter(s), hp: s.hero.hp }, deck), hero: 'player' };
  const a = [me, ...mine, ...allies];
  const b = foes.fighters;
  if (setup.type === 'siege' && setup.stage !== 'keep') {
    // Men behind battlements are hard to hit; engines breach that advantage
    const prep = s.siegePrep;
    const storming = setup.isSiegeAttacker !== false;
    const cover = storming ? 1 + Math.max(0.1, 0.55 - ((prep?.ramBuilt ? 0.12 : 0) + (prep?.towers ?? 0) * 0.1) * (1 + perk('siege_hp')) - (1 - (prep?.wallHp ?? 100) / 100) * 0.35) : 1.35;
    (storming ? b : a).forEach((f) => { (['head', 'body', 'arms', 'legs'] as const).forEach((z) => { f.profile.zones = { ...f.profile.zones, [z]: f.profile.zones[z] * cover }; }); f.profile.hp *= cover; });
  }
  const edge = 1 + partyTactics(s) * 0.0006;
  const r = simulateBattle(a, b, () => roll(s), s.rules, edge);
  const count = (side: SimFighter[], idx: number[]): PartyTroopStack[] => merge([idx.map((i) => side[i]).filter((f) => f.troopId).map((f) => ({ troopId: f.troopId!, count: 1, wounded: 0 }))]);
  const own = r.down[0].filter((i) => i > 0 && i <= mine.length);
  return {
    outcome: r.winner === 0 ? 'victory' : 'defeat', allyDown: count(a, own), allyHostDown: r.down[0].filter((i) => i > mine.length).length,
    losses: tallyLosses([...r.down[0].filter((i) => i > 0).map((i) => ({ side: 'ally' as const, host: i <= mine.length ? 'player' : help.host[i - 1 - mine.length], troopId: a[i].troopId! })), ...r.down[1].map((i) => ({ side: 'enemy' as const, host: foes.host[i], troopId: b[i].troopId! }))]), enemyDown: count(b, r.down[1]), playerKills: Math.round(r.down[1].length * Math.min(0.5, profilePower(me.profile) / Math.max(1, a.reduce((v, f) => v + profilePower(f.profile), 0)))),
    playerHp: r.down[0].includes(0) ? 0 : Math.max(8, s.hero.hp * (0.5 + roll(s) * 0.5)), playerDown: r.down[0].includes(0), stunnedShare: 0.15, auto: true,
  };
}
type Loss = FightResult['losses'][number];
function tallyLosses(list: Omit<Loss, 'count'>[]): Loss[] {
  const m = new Map<string, Loss>();
  list.forEach((l) => { const k = `${l.side}|${l.host}|${l.troopId}`; const e = m.get(k); if (e) e.count++; else m.set(k, { ...l, count: 1 }); });
  return [...m.values()];
}
/** Every host pays for its own men: lords and clans from their stacks, a fief from garrison and militia. */
export function debitHosts(s: CampaignState, losses: Loss[]): void {
  losses.forEach((l) => {
    if (l.host === 'player' || l.host.startsWith('keep:')) return;
    const [kind, id] = l.host.split(':');
    if (kind === 'garrison' || kind === 'watch') {
      const f = townById(s, id);
      if (!f) return;
      const gone = Math.round(l.count * 0.6);
      if (kind === 'watch' || TROOPS[l.troopId]?.tier === 1) f.militia = Math.max(0, f.militia - gone);
      else f.garrison = Math.max(0, f.garrison - gone);
      return;
    }
    const p = s.mapParties.find((x) => x.id === l.host);
    if (!p) return;
    let dead = 0;
    for (let i = 0; i < l.count; i++) if (roll(s) < 0.5) dead++;
    take(p.troops, l.troopId, dead, false);
    take(p.troops, l.troopId, l.count - dead, true);
    p.troops = p.troops.filter((t) => t.count > 0);
    p.size = p.troops.reduce((v, t) => v + t.count, 0);
  });
  s.mapParties = s.mapParties.filter((p) => p.size > 0);
}
export const partyTactics = (s: CampaignState): number => Math.max(s.hero.skills.tactics.level, ...s.companions.filter((c) => c.recruited).map((c) => c.skills.tactics ?? 0));

const take = (stacks: PartyTroopStack[], id: string, n: number, wounded: boolean): void => {
  const t = stacks.find((x) => x.troopId === id);
  if (!t) return;
  if (wounded) t.wounded = Math.min(t.count, t.wounded + n);
  else {
    t.count = Math.max(0, t.count - n);
    t.wounded = Math.min(t.wounded, t.count);
  }
};

/** Something the fallen really carried: pieces from their own tier, usually the cheaper end. */
function lootItem(s: CampaignState, tier: number): string {
  const want = Math.max(1, Math.min(6, tier - (roll(s) < 0.55 ? 1 : 0)));
  const pool = Object.values(ITEMS).filter((i) => i.tier === want && !['goods', 'material', 'mount', 'banner'].includes(i.category) && !i.livestock);
  return pool[Math.floor(roll(s) * pool.length)].id;
}

/** Skills grow by use: every blow, block and gallop of the fight counts. */
export function grantDeeds(s: CampaignState, r: FightResult): void {
  Object.entries(r.deeds ?? {}).forEach(([k, v]) => grantSkillXp(s, k as SkillId, Math.min(600, v ?? 0)));
}

export function applyBattle(s: CampaignState, setup: ActiveBattleSetup, r: FightResult): BattleReport {
  const afloat = setup.type === 'naval';
  const perk = partyPerk(s, afloat);
  const surgeon = partySkill(s, 'surgeon');
  // A merciful name makes men lay down arms; a cruel one makes them fight to the last
  const mercy = s.hero.traits.mercy;
  const saved = clamp(0.42 + surgeon * 0.0028 + perk('save_rate'), 0, 0.92);
  const won = r.outcome === 'victory';
  const allyWounded: PartyTroopStack[] = [];
  const allyFallen: PartyTroopStack[] = [];
  const enemyBefore = stackPower(setup.enemyTroops);
  const allyBefore = Math.max(1, stackPower(setup.playerTroops) + profilePower(heroFighter(s)) + stackPower(setup.allyTroops ?? []));
  const head = (l: PartyTroopStack[]): number => l.reduce((v, t) => v + t.count - t.wounded, 0);
  const ours = 1 + head(setup.playerTroops);
  // Spoils are divided by the men each host brought
  const cut = ours / Math.max(1, ours + head(setup.allyTroops ?? []));
  const theirs = head(setup.enemyTroops);
  const hostLosses = ([['ally', setup.allyHosts], ['enemy', setup.enemyHosts]] as const).flatMap(([side, hosts]) => (hosts ?? []).map((h) => ({ name: h.name, side, of: head(h.troops), down: r.losses.filter((l) => l.side === side && l.host === h.id).reduce((v, l) => v + l.count, 0) })));
  debitHosts(s, r.losses);
  r.allyDown.forEach((d) => {
    let w = 0;
    for (let i = 0; i < d.count; i++) if (roll(s) < saved) w++;
    if (w) allyWounded.push({ troopId: d.troopId, count: w, wounded: w });
    if (d.count - w) allyFallen.push({ troopId: d.troopId, count: d.count - w, wounded: 0 });
    take(s.troops, d.troopId, d.count - w, false);
    take(s.troops, d.troopId, w, true);
  });
  // A rout costs the rearguard; tactics brings more of them home
  if (r.outcome === 'retreat') s.troops.forEach((t) => {
    const n = Math.floor(t.count * 0.12 * (1 - perk('retreat_save')) * roll(s) * 2);
    if (n) { allyFallen.push({ troopId: t.troopId, count: n, wounded: 0 }); take(s.troops, t.troopId, n, false); }
  });
  s.troops = s.troops.filter((t) => t.count > 0);
  let enemyWounded = 0;
  let enemyFallen = 0;
  const captive: PartyTroopStack[] = [];
  let gold = 0;
  let xp = 0;
  const loot = new Map<string, number>();
  const lootRate = (0.2 + s.hero.skills.roguery.level * 0.0008) * (1 + perk('loot_mult') + feat(s.hero, 'loot_bonus') - mercy * 0.05);
  r.enemyDown.forEach((d) => {
    const t = TROOPS[d.troopId];
    let live = 0;
    for (let i = 0; i < d.count; i++) {
      const lives = roll(s) < clamp(0.3 + r.stunnedShare * 0.65 + mercy * 0.07, 0.05, 0.97);
      if (lives) live++;
      if (won && roll(s) < lootRate * cut) {
        const id = lootItem(s, t.tier);
        loot.set(id, (loot.get(id) ?? 0) + 1);
      }
    }
    enemyWounded += live;
    enemyFallen += d.count - live;
    xp += d.count * (6 + t.tier * t.tier * 4);
    gold += d.count * t.tier * 5 * (0.7 + roll(s) * 0.6);
    const mine = Math.round(live * cut);
    if (won && mine) captive.push({ troopId: d.troopId, count: mine, wounded: 0 });
  });
  gold *= cut;
  const party = s.mapParties.find((p) => p.id === setup.partyId);
  if (won && party) gold += (party.wealth ?? 0) * (party.kind === 'caravan' ? 0.7 : 0.4);
  if (won && party?.kind === 'caravan') ['good_wool', 'good_olives', 'good_hides', 'good_amber'].forEach((g) => { if (roll(s) < 0.7) loot.set(g, 2 + Math.floor(roll(s) * 6)); });
  if (won && party?.factionId && roll(s) < 0.6) loot.set('good_grain', 1 + Math.floor(roll(s) * 2));
  gold = won ? Math.round(gold * (1 + perk('loot_mult') + (party?.hideout ? perk('hideout_loot') : 0))) : 0;
  const ratio = clamp(enemyBefore / allyBefore, 0.3, 2);
  const renown = won ? Math.round((party?.hideout ? 1.6 : 1) * Math.sqrt(enemyBefore) * 0.17 * ratio * (1 + feat(s.hero, 'battle_renown')) * 10) / 10 : 0;
  const enemyRealm = party?.kingdom ?? townById(s, setup.settlementId)?.ownerKingdom;
  const realm = allegiance(s);
  const forRealm = won && !!realm && (setup.type === 'siege' || (!!enemyRealm && hostileTo(s, enemyRealm)) || !!party?.factionId);
  const influence = forRealm ? Math.round(renown * (party?.factionId ? 0.15 : 0.9) * (1 + feat(s.hero, 'army_influence')) * 10) / 10 : 0;
  const soft = setup.stage === 'keep' || setup.stage === 'sally';
  const morale = won ? Math.round(4 + ratio * 5) : soft ? -3 : r.outcome === 'retreat' ? -10 : -16;
  const report: BattleReport = {
    outcome: r.outcome, type: setup.type, enemyName: setup.enemyName, autoResolved: r.auto, playerKills: r.playerKills, enemyWounded, enemyFallen, allyWounded, allyFallen, prisoners: captive, loot: [...loot].map(([itemId, count]) => ({ itemId, count })), gold, renown, influence, morale, xp: Math.round(xp), playerWounded: r.playerDown, ours: ours + head(setup.allyTroops ?? []), theirs, stage: setup.stage, hostLosses,
  };
  if (ours + head(setup.allyTroops ?? []) + theirs > 60) chronicle(s, setup.type === 'siege' ? 'siege' : 'battle', won ? 'log.battleEntry' : 'log.battleLostEntry', { a: s.hero.name, b: party ? partyLabel(party) : setup.enemyName, n: ours + head(setup.allyTroops ?? []), m: theirs }, true);
  s.hero.gold += gold;
  gainRenown(s, renown);
  if (influence) {
    s.hero.influence += influence;
    if (s.service.kind === 'mercenary') s.hero.gold += Math.round(influence * s.service.payPerInfluence);
  }
  addMorale(s, won ? 'why.victory' : 'why.defeat', morale, won ? 5 : 6);
  // Veterans are made, not bought: the whole company shares what the field taught it
  const men = Math.max(1, getPartyCounts(s.troops).healthy);
  s.troops.forEach((t) => { t.xp = (t.xp ?? 0) + Math.round((xp * 1.6 * (1 + perk('troop_xp') + feat(s.hero, 'troop_xp')) * (t.count - t.wounded)) / men); });
  if (!r.auto) grantHeroXp(s, xp * 0.15);
  grantSkillXp(s, 'tactics', r.auto ? xp * 0.25 : xp * 0.1);
  grantSkillXp(s, 'leadership', xp * 0.06);
  if (allyWounded.length) grantSkillXp(s, 'medicine', allyWounded.reduce((v, t) => v + t.count, 0) * 8);
  if (loot.size) grantSkillXp(s, 'roguery', loot.size * 5);
  if (setup.type === 'siege') grantSkillXp(s, 'engineering', 40 + xp * 0.08);
  grantDeeds(s, r);
  if (afloat) {
    grantSkillXp(s, 'mariner', xp * 0.12);
    grantSkillXp(s, 'shipmaster', 30 + xp * 0.03);
    if (s.moraleEvents.length && won) grantSkillXp(s, 'boatswain', 40);
    // Timbers remember the fight; the first mate and the hull guard keep the bill down
    if (s.ownsShip && s.ship) s.ship.hp = Math.max(8, s.ship.hp - (won ? 14 : 34) * shipStats(s).damageTaken * (0.7 + roll(s) * 0.6));
    if (won) deed(s, 'seaWins');
  }
  if (won && setup.type === 'siege' && setup.isSiegeAttacker === false) deed(s, 'defended');
  // Riderless horses of the hero's own that were caught again
  const horses = [...allyFallen, ...allyWounded].reduce((v, t) => v + (TROOPS[t.troopId]?.mounted ? t.count : 0), 0);
  const caught = Math.floor(horses * Math.min(0.6, perk('horse_save')));
  if (caught) { s.inventory = addItem(s.inventory, 'mount_sol_rouncy_t2a', caught, ITEMS.mount_sol_rouncy_t2a); log(s, 'log.horsesSaved', { n: caught }); }
  // Companions fight beside the hero, and some are carried off the field
  const rough = clamp(r.allyDown.reduce((v, d) => v + d.count, 0) / Math.max(1, ours), 0, 1);
  s.companions.filter((c) => c.recruited && !c.leadingSubParty).forEach((c) => { if (roll(s) < rough * (won ? 0.18 : 0.5)) { c.hurtUntil = absDay(s.clock) + 3 + Math.round(roll(s) * 7 * (1 - Math.min(0.6, surgeon * 0.003))); log(s, 'log.companionHurt', { name: c.name }); } });
  s.hero.hp = clamp(r.playerDown ? 15 : r.playerHp, 1, s.hero.maxHp);
  s.disorganizedUntil = absHour(s.clock) + 6;
  s.graceUntil = absHour(s.clock) + 5;
  if (won) {
    const foes = (setup.enemyHosts ?? []).map((h) => s.mapParties.find((p) => p.id === h.id)).filter((p): p is MapParty => !!p);
    if (party && !foes.includes(party)) foes.unshift(party);
    const f = townById(s, setup.settlementId);
    if (f && setup.raid) plunder(s, f);
    else if (f && setup.type === 'siege' && setup.isSiegeAttacker !== false) {
      if (setup.stage !== 'keep') {
        // The wall is taken, but the lord's last men have barred themselves in the keep
        if (!s.siegePrep) openSiege(s, f.id);
        s.siegePrep!.keep = keepGuard(s, f, theirs);
        log(s, 'log.wallsTaken', { place: f.name });
      } else takeFief(s, f);
    } else if (f && f.siege && foes.length) {
      endSiege(s, f, siegeHost(s, f), 48);
      log(s, 'log.siegeBroken', { place: f.name });
      if (f.ownerClanId && f.ownerClanId !== 'player') { const c = s.nobleClans.find((x) => x.id === f.ownerClanId); if (c) changeRelation(s, c.leaderId, 12); }
      changeRealm(s, f.ownerKingdom, 6);
    }
    foes.forEach((p) => partyDefeated(s, p, 'player', report));
    (setup.allyHosts ?? []).forEach((h) => { const p = s.mapParties.find((x) => x.id === h.id); if (p?.heroId && p.kind === 'lord') changeRelation(s, p.heroId, 3); });
    battleQuests(s, party);
    const near = s.settlements.find((f) => f.type === 'village' && Math.hypot(f.x - s.partyX, f.z - s.partyZ) < 22);
    if (party?.hideout) {
      log(s, 'log.lairCleared', { who: partyLabel(party) });
      s.settlements.forEach((f) => { if (Math.hypot(f.x - party.x, f.z - party.z) < 34) { f.security = clamp(f.security + 6, 0, 100); f.notables.forEach((n) => changeRelation(s, n.id, 2)); } });
    } else if (party?.factionId && near) near.notables.forEach((n) => changeRelation(s, n.id, 1));
  } else {
    const f = townById(s, setup.settlementId);
    if (setup.stage === 'keep' && f && s.siegePrep?.keep) {
      // Only the squad is lost: the rest of the army still holds the walls and the yard
      s.siegePrep.keep.forEach((t) => { t.count -= r.enemyDown.find((d) => d.troopId === t.troopId)?.count ?? 0; });
      s.siegePrep.keep = s.siegePrep.keep.filter((t) => t.count > 0);
      if (!s.siegePrep.keep.length) takeFief(s, f);
      else if (keepReserves(s, f) <= 0) { log(s, 'log.siegeFailed', { place: f.name }); liftSiege(s); }
    } else if (setup.stage === 'sally' && f?.siege) f.siege.hours = Math.max(0, f.siege.hours - 24);
    else if (setup.type === 'siege' && f && setup.isSiegeAttacker === false) {
      const lord = s.mapParties.find((p) => p.id === f.siege?.by) ?? party;
      captureFief(s, f.id, lord?.kingdom ?? null, heroById(s, lord?.heroId)?.clanId ?? '');
      if (lord) endSiege(s, f, siegeHost(s, f), 24);
      if (s.currentSettlementId === f.id) s.currentSettlementId = null;
    } else if (setup.type === 'siege' && r.outcome === 'defeat') liftSiege(s);
    if (r.outcome === 'defeat' && !soft) (setup.allyHosts ?? []).forEach((h) => { const p = s.mapParties.find((x) => x.id === h.id); if (p) partyDefeated(s, p, setup.partyId ?? 'enemy'); });
    if (r.outcome === 'defeat' && !soft) {
      // Taken, stripped of coin and let go by the roadside
      const lostGold = Math.round(s.hero.gold * 0.25);
      s.hero.gold -= lostGold;
      report.gold = -lostGold;
      s.captives = [];
      s.troops = s.troops.map((t) => ({ ...t, count: Math.round(t.count * (0.25 + roll(s) * 0.25)) })).filter((t) => t.count > 0).map((t) => ({ ...t, wounded: Math.min(t.wounded, t.count) }));
      s.graceUntil = absHour(s.clock) + 30;
      const a = myArmy(s);
      if (a) disbandArmy(s, a.id);
      const safe = s.settlements.filter((f) => !hostileTo(s, f.ownerKingdom)).sort((x, y) => Math.hypot(x.x - s.partyX, x.z - s.partyZ) - Math.hypot(y.x - s.partyX, y.z - s.partyZ))[0];
      if (safe) { s.partyX = safe.x + 3; s.partyZ = safe.z + 3; s.partyOnShip = false; }
    }
  }
  if (setup.battleId) { s.fieldBattles = s.fieldBattles.filter((b) => b.id !== setup.battleId); s.mapParties.forEach((p) => { if (p.battleId === setup.battleId) { p.battleId = undefined; p.thinkAt = 0; p.goal = p.goal === 'follow' ? 'follow' : 'patrol'; } }); }
  s.partyTargetX = s.partyTargetZ = null;
  s.meeting = null;
  s.encounter = null;
  s.battleReport = report;
  // Harsh campaigns let a knocked-out hero never rise again; the house goes on through an heir
  const captor = heroById(s, s.mapParties.find((p) => p.id === setup.partyId)?.heroId);
  const owed = captor && (s.hero.bloodDebt ?? []).some((id) => id === captor.clanId || s.nobleClans.find((c) => c.id === id)?.kingdom === captor.kingdom);
  if (r.outcome === 'defeat' && !soft && owed && s.rules.heroDeath !== 'disabled' && roll(s) < (captor.traits.mercy > 0 ? 0.08 : captor.traits.mercy < 0 ? 0.4 : 0.22)) {
    // Those whose kin the hero put to death may answer in kind
    log(s, 'log.bloodPaid', { name: s.hero.name, by: captor.name });
    chronicle(s, 'death', 'log.bloodPaid', { name: s.hero.name, by: captor.name }, true);
    succession(s);
  } else if (r.playerDown && roll(s) < deathChance(s)) succession(s);
  s.morale = computeMorale(s);
  log(s, won ? 'log.won' : r.outcome === 'retreat' ? 'log.retreated' : 'log.lost', { enemy: party ? partyLabel(party) : setup.enemyName });
  return report;
}

/** The keep has fallen: the fief changes hands. */
function takeFief(s: CampaignState, f: SettlementDef): void {
  const realm = allegiance(s);
  // A free captain keeps what he storms; a vassal's prize is his only if he led the assault
  const k = s.service.kind === 'vassal' || s.service.kind === 'mercenary' ? realm : s.service.kind === 'ruler' ? 'player_kingdom' : null;
  const from = f.ownerKingdom;
  s.siegePrep = null;
  captureFief(s, f.id, k, s.service.kind === 'mercenary' ? s.nobleClans.find((c) => c.kingdom === realm)?.id ?? '' : 'player');
  if (!k) changeRealm(s, from, -40);
  if (s.service.kind === 'mercenary') s.hero.gold += 1500;
}
/** Shared by the hero's victories and AI battles: the losing host is broken and its lord may be taken. */
export function partyDefeated(s: CampaignState, p: MapParty, by: string, report?: BattleReport): void {
  const h = heroById(s, p.heroId);
  p.battleId = undefined;
  s.armies.slice().forEach((a) => { a.memberPartyIds = a.memberPartyIds.filter((id) => id !== p.id); if (a.leaderPartyId === p.id) disbandArmy(s, a.id); });
  if (p.kind === 'lord' && h) {
    if (by === 'player') {
      if (roll(s) < 0.6) {
        h.captiveOf = 'player';
        if (report) report.capturedHeroId = h.id;
        relicsOf(s, h.name, s.hero.name).forEach((id) => { s.inventory = addItem(s.inventory, id, 1, s.customItems[id]); });
        chronicle(s, 'capture', 'log.tookLord', { name: h.name, by: s.hero.name }, true);
      }
      changeRelation(s, h.id, -8);
      if (p.kingdom) changeRealm(s, p.kingdom, -4);
    } else if (roll(s) < 0.3) {
      // Taken by another realm: the cells of its nearest town hold the lord for a while
      const k = s.mapParties.find((x) => x.id === by)?.kingdom ?? townById(s, by.split(':')[1])?.ownerKingdom;
      const cell = s.settlements.filter((x) => x.ownerKingdom === k && x.type !== 'village').sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
      if (cell) { const lord = s.mapParties.find((x) => x.id === by); if (lord) relicsOf(s, h.name, lord.leaderName); h.captiveOf = cell.id; chronicle(s, 'capture', 'log.lordTaken', { name: h.name, place: cell.name }); }
    }
    const home = townById(s, p.homeSettlementId);
    const f = home && home.ownerKingdom === p.kingdom ? home : s.settlements.find((x) => x.ownerKingdom === p.kingdom && x.type !== 'village');
    if (!f) { s.mapParties = s.mapParties.filter((x) => x.id !== p.id); return; }
    // The lord rides home with a remnant and spends days rebuilding
    p.x = f.x + 2; p.z = f.z + 2;
    p.troops = [{ troopId: `${f.originalCulture}_t2_foot`, count: 8, wounded: 0 }];
    p.size = 8;
    p.goal = 'patrol';
    p.restUntil = absHour(s.clock) + 24 * (h.captiveOf ? 14 : 6);
    p.thinkAt = p.restUntil;
    return;
  }
  if (p.kind === 'companion') {
    const c = s.companions.find((x) => x.id === p.heroId);
    if (c) c.leadingSubParty = false;
    log(s, 'log.clanPartyLost', { name: p.leaderName });
  }
  if (p.kind === 'caravan' && by === 'player' && p.kingdom) { s.crime[p.kingdom] = clamp((s.crime[p.kingdom] ?? 0) + 35, 0, 100); changeRealm(s, p.kingdom, -12); }
  s.mapParties = s.mapParties.filter((x) => x.id !== p.id);
}

// ---- After the battle ----------------------------------------------------------------------

export const captiveLimit = (s: CampaignState): number => 5 + Math.floor(getPartyCapacity(s) * 0.5 * (1 + partyPerk(s)('prisoner_cap')));
export function claimReport(s: CampaignState, lootTaken: Record<string, number>, captivesTaken: Record<string, number>): void {
  const r = s.battleReport;
  if (!r) return;
  r.loot.forEach((l) => { const n = Math.min(l.count, lootTaken[l.itemId] ?? 0); if (n) s.inventory = addItem(s.inventory, l.itemId, n, ITEMS[l.itemId]); });
  let room = captiveLimit(s) - s.captives.reduce((v, c) => v + c.count, 0);
  r.prisoners.forEach((c) => {
    const n = Math.max(0, Math.min(c.count, captivesTaken[c.troopId] ?? 0, room));
    if (!n) return;
    room -= n;
    const e = s.captives.find((x) => x.troopId === c.troopId);
    if (e) e.count += n;
    else s.captives.push({ troopId: c.troopId, count: n, wounded: 0 });
  });
  s.battleReport = null;
}
export const ransomValue = (s: CampaignState, troopId: string): number => Math.round((8 + (TROOPS[troopId]?.tier ?? 1) ** 1.7 * 9) * (1 + s.hero.skills.roguery.level * 0.002 + partyPerk(s)('ransom_mult')));
export const powerLabel = (r: number): string => (r > 2 ? 'odds.crush' : r > 1.25 ? 'odds.good' : r > 0.8 ? 'odds.even' : r > 0.45 ? 'odds.poor' : 'odds.hopeless');
