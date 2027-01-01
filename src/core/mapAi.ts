import { BANDIT_FACTIONS, TROOPS } from '../data/cultures';
import { navigable, walkable } from '../data/naval';
import type { CampaignState, EncounterState, MapParty } from '../data/types';
import { WORLD_HALF_SIZE } from '../data/world';
import { profilePower, stackPower } from '../game/combatMath';
import { garrisonTroops, heroFighter, partyDefeated, partyPower, partySetup } from './battleOutcome';
import { absHour, mapHour } from './clock';
import { atWar, clamp, clanTier, heroById, hostileTo, log, roll } from './gameState';
import { armyCanActNow } from './kingdom';
import { endFieldBattles, enemies, hostOf, isOutlaw, joinFieldBattles, muster, openFieldBattle, stormFief } from './war';
import { partyPerk } from './perks';
import { banditParty, caravanParty, headcount, HIDEOUT_FACTIONS, hideoutParty, villagerParty } from './setup';

/** Map metres covered per hour of road at speed 1. */
export const PACE = 0.34;

/** Steps towards a point, feeling its way round water. Returns false when boxed in. */
export function stepTowards(p: { x: number; z: number; vx: number; vz: number }, tx: number, tz: number, dist: number, ok: (x: number, z: number) => boolean): boolean {
  const dx = tx - p.x;
  const dz = tz - p.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.05) { p.vx = p.vz = 0; return true; }
  const go = Math.min(d, dist);
  const a = Math.atan2(dx, dz);
  for (const turn of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.2, -2.2]) {
    const vx = Math.sin(a + turn);
    const vz = Math.cos(a + turn);
    // Probe a little ahead so parties turn before the shore rather than at it
    if (ok(p.x + vx * go, p.z + vz * go) && (d < 2 || ok(p.x + vx * Math.min(d, 1.6), p.z + vz * Math.min(d, 1.6)))) {
      p.x = clamp(p.x + vx * go, -WORLD_HALF_SIZE, WORLD_HALF_SIZE);
      p.z = clamp(p.z + vz * go, -WORLD_HALF_SIZE, WORLD_HALF_SIZE);
      p.vx = vx; p.vz = vz;
      return true;
    }
  }
  p.vx = p.vz = 0;
  return false;
}

const hostilePair = (s: CampaignState, a: MapParty, b: MapParty): boolean => !a.hideout && !b.hideout && a.isNaval === b.isNaval && enemies(s, a, b);
/** At odds with the hero, whether or not it would dare to attack. */
export const hostileParty = (s: CampaignState, p: MapParty): boolean => isOutlaw(p) || (p.kind !== 'companion' && hostileTo(s, p.kingdom));
const fighter = (p: MapParty): boolean => p.kind !== 'caravan' && p.kind !== 'villager';

/**
 * One party's next plan. `now` is the map hour. On the march many plans fit into one hour of the calendar,
 * so `calm` (calendar hours per hour marched, 1 in camp) thins out those that start a war or spoil a village:
 * the realms bleed by the day, however fast the hero rides.
 */
function think(s: CampaignState, p: MapParty, now: number, myPower: number, calm: number): void {
  const dares = (): boolean => calm >= 1 || roll(s) < calm;
  p.thinkAt = now + 3 + roll(s) * 4;
  const today = absHour(s.clock);
  if ((p.restUntil ?? 0) > today) { p.goal = 'patrol'; return; }
  const pw = stackPower(p.troops);
  // The hero is judged by the same power as anyone else
  const dh = Math.hypot(s.partyX - p.x, s.partyZ - p.z);
  if (p.kind !== 'companion' && !s.currentSettlementId && p.isNaval === s.partyOnShip && now > s.graceUntil && dh < 13 && hostileParty(s, p)) {
    const r = pw / Math.max(1, myPower);
    if (r > 1.15 && fighter(p)) { p.goal = 'chase'; p.targetSettlementId = 'player'; return; }
    if (r < 0.6 || !fighter(p)) { p.goal = 'flee'; p.targetSettlementId = 'player'; return; }
  }
  let best: MapParty | null = null;
  let bd = 15;
  s.mapParties.forEach((o) => {
    if (o === p || o.battleId || (o.restUntil ?? 0) > today) return;
    const d = Math.hypot(o.x - p.x, o.z - p.z);
    if (d < bd && hostilePair(s, p, o)) { bd = d; best = o; }
  });
  if (best) {
    const r = pw / Math.max(1, stackPower((best as MapParty).troops));
    if (r > 1.2 && fighter(p) && dares()) { p.goal = 'chase'; p.targetSettlementId = (best as MapParty).id; return; }
    if (r < 0.7) { p.goal = 'flee'; p.targetSettlementId = (best as MapParty).id; return; }
  }
  if (p.kind === 'companion') { clanPlan(s, p, now, dares); return; }
  if (p.kind === 'lord') {
    if (p.goal === 'siege' && s.settlements.some((f) => f.siege?.by === p.id)) return;
    const army = s.armies.find((a) => a.leaderPartyId === p.id);
    // Until the called hosts are in, the marshal waits at home
    if (army && !armyCanActNow(s, army)) { p.goal = 'travel'; p.targetSettlementId = p.homeSettlementId; p.thinkAt = now + 4; return; }
    const foes = [...(s.kingdoms.find((k) => k.id === p.kingdom)?.atWarWith ?? []), ...(s.clanWars.includes(p.kingdom!) ? ['player_kingdom' as const] : [])];
    const pwAll = army ? hostOf(s, p).reduce((v, x) => v + stackPower(x.troops), 0) : pw;
    if (foes.length && p.size > 45 && (army || (roll(s) < 0.4 && dares()))) {
      const near = s.settlements.filter((f) => foes.includes(f.ownerKingdom) && !f.siege && (!army || f.type !== 'village') && !(f.raidedHours && f.type === 'village')).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
      if (near) {
        const strong = near.type !== 'village' && pwAll > stackPower(garrisonTroops(near)) * 0.75;
        p.goal = near.type === 'village' ? 'raid' : strong ? 'siege' : 'travel';
        if (p.goal !== 'travel') { p.targetSettlementId = near.id; return; }
      }
    }
    const own = s.settlements.filter((f) => f.ownerKingdom === p.kingdom);
    if (own.length) p.targetSettlementId = own[Math.floor(roll(s) * own.length)].id;
    p.goal = 'travel';
    p.thinkAt = now + 10 + roll(s) * 10;
    return;
  }
  if (p.kind === 'villager') {
    // Out to market with the harvest, home with the takings
    const home = s.settlements.find((f) => f.id === p.homeSettlementId);
    const mart = s.settlements.find((f) => f.id === home?.parentSettlementId);
    const at = s.settlements.find((f) => f.id === p.targetSettlementId);
    if (!home || !mart) return;
    if (!at || Math.hypot(at.x - p.x, at.z - p.z) < 3) {
      if (at === mart && !mart.siege) home.localGoods.forEach((g) => { const m = s.market[mart.id]; if (m) m[g] = (m[g] ?? 0) + 4; });
      p.targetSettlementId = at === mart ? home.id : mart.id;
      // The road itself takes no time worth the name on the march, so the stay makes up for it
      p.restUntil = today + 8 + 10 * (1 - calm);
    }
    p.goal = 'travel';
    return;
  }
  if (p.kind === 'caravan') {
    const at = s.settlements.find((f) => f.id === p.targetSettlementId);
    if (!at || Math.hypot(at.x - p.x, at.z - p.z) < 3) {
      const t = s.settlements.filter((f) => (f.type === 'town' || f.type === 'port') && f.id !== at?.id && !atWar(s, p.kingdom, f.ownerKingdom));
      if (t.length) p.targetSettlementId = t[Math.floor(roll(s) * t.length)].id;
    }
    p.goal = 'travel';
    return;
  }
  p.goal = 'patrol';
  p.patrolAngle = roll(s) * Math.PI * 2;
}

/** What a party of the clan does by itself, within the orders it was given. */
function clanPlan(s: CampaignState, p: MapParty, now: number, dares: () => boolean): void {
  const o = s.clanOrders;
  if (o.donate && p.size > 40) {
    const f = s.settlements.find((x) => x.ownerClanId === 'player' && x.type !== 'village' && x.garrison < 200);
    if (f) {
      if (Math.hypot(f.x - p.x, f.z - p.z) < 4) {
        const t = p.troops.reduce((a, b) => (b.count > a.count ? b : a));
        const n = Math.min(12, t.count - 1);
        t.count -= n;
        t.wounded = Math.min(t.wounded, t.count);
        p.size = headcount(p.troops);
        f.garrison += n;
        p.restUntil = absHour(s.clock) + 10;
        log(s, 'log.donated', { name: p.leaderName, n, place: f.name });
      }
      p.goal = 'travel'; p.targetSettlementId = f.id; p.thinkAt = now + 10;
      return;
    }
  }
  if (o.raid && p.size > 25 && dares()) {
    const v = s.settlements.filter((f) => f.type === 'village' && !f.raidedHours && hostileTo(s, f.ownerKingdom)).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    if (v && Math.hypot(v.x - p.x, v.z - p.z) < 60) { p.goal = 'raid'; p.targetSettlementId = v.id; p.thinkAt = now + 12; return; }
  }
  if (o.naval) {
    // Ships carry them from harbour to harbour, hunting corsairs on the way
    const here = s.settlements.find((f) => f.shipyardLevel > 0 && Math.hypot(f.x - p.x, f.z - p.z) < 5);
    const to = s.settlements.filter((f) => f.shipyardLevel > 0 && f !== here && !hostileTo(s, f.ownerKingdom));
    if (here && to.length && roll(s) < 0.5) {
      const f = to[Math.floor(roll(s) * to.length)];
      const wet = [0, 0.8, 1.6, 2.4, 3.2, 4, 4.8, 5.6].map((a) => ({ x: here.x + Math.sin(a) * 7, z: here.z + Math.cos(a) * 7 })).find((q) => navigable(q.x, q.z));
      if (wet) { p.isNaval = true; p.x = wet.x; p.z = wet.z; p.goal = 'travel'; p.targetSettlementId = f.id; p.sailUntil = now + 60; p.thinkAt = now + 60; return; }
    }
  }
  const own = s.settlements.filter((f) => (f.ownerClanId === 'player' || f.ownerKingdom === s.service.kingdom || !hostileTo(s, f.ownerKingdom)) && f.type !== 'castle');
  if (own.length) p.targetSettlementId = own[Math.floor(roll(s) * own.length)].id;
  p.goal = 'travel';
  p.thinkAt = now + 10 + roll(s) * 8;
}

/** Two AI hosts meet: large ones fight for hours on the map, small ones settle it on the spot. */
function clash(s: CampaignState, a: MapParty, b: MapParty): void {
  if (openFieldBattle(s, a, b)) return;
  const pa = stackPower(a.troops);
  const pb = stackPower(b.troops);
  const r = (pa / Math.max(1, pb)) ** 1.7;
  const win = roll(s) < r / (1 + r) ? a : b;
  const lose = win === a ? b : a;
  const cost = clamp(0.55 * Math.min(pa, pb) / Math.max(1, stackPower(win.troops)), 0.05, 0.6);
  win.troops = win.troops.map((t) => ({ ...t, count: Math.max(0, Math.round(t.count * (1 - cost * (0.7 + roll(s) * 0.6)))) })).filter((t) => t.count > 0).map((t) => ({ ...t, wounded: Math.min(t.wounded, t.count) }));
  if (!win.troops.length) win.troops = [{ ...lose.troops[0], count: 2, wounded: 0 }];
  win.size = headcount(win.troops);
  win.restUntil = absHour(s.clock) + 8;
  if (a.kind === 'lord' && b.kind === 'lord') log(s, 'log.aiBattle', { a: win.name, b: lose.name });
  partyDefeated(s, lose, win.id);
}

/**
 * Advances every party by `march` hours of road while the calendar moves on by `hours`; the same in camp.
 * Mutates the draft's own party list. Returns a forced encounter.
 */
export function mapStep(s: CampaignState, hours: number, march = hours): EncounterState | null {
  const now = mapHour(s);
  const calm = clamp(hours / Math.max(march, 1e-6), 0, 1);
  // Roads fill up again at the pace they are travelled
  if (Math.floor(now / 24) > Math.floor((now - march) / 24)) { respawnBands(s); respawnTraders(s); }
  const myPower = partyPower(s);
  let met: MapParty | null = null;
  joinFieldBattles(s);
  endFieldBattles(s, (p, by) => partyDefeated(s, p, by));
  const list = s.mapParties;
  for (const p of list) {
    if (p.hideout || p.battleId || !s.mapParties.includes(p)) continue;
    if (p.isNaval && p.kind === 'companion') {
      const f = s.settlements.find((x) => x.id === p.targetSettlementId);
      if (f && (Math.hypot(f.x - p.x, f.z - p.z) < 9 || now > (p.sailUntil ?? 0))) { p.isNaval = false; p.x = f.x + 3; p.z = f.z + 3; p.thinkAt = now + 6; p.goal = 'patrol'; }
    }
    const ok = p.isNaval ? navigable : walkable;
    if (p.armyId) {
      const a = s.armies.find((x) => x.id === p.armyId);
      const lead = a?.leaderPartyId === 'player' ? { x: s.partyX, z: s.partyZ } : s.mapParties.find((x) => x.id === a?.leaderPartyId);
      if (lead && lead !== p) {
        const d = Math.hypot(lead.x - p.x, lead.z - p.z);
        if (d > 3) stepTowards(p, lead.x, lead.z, Math.max(p.speed, 5.5) * PACE * march, ok);
        else p.vx = p.vz = 0;
        continue;
      }
    }
    if (p.goal === 'escort') {
      // A hired wagon train keeps close to the hero, slower than most
      if (Math.hypot(s.partyX - p.x, s.partyZ - p.z) > 2.5) stepTowards(p, s.partyX, s.partyZ, Math.max(p.speed, 5) * PACE * march, ok);
      else p.vx = p.vz = 0;
      continue;
    }
    if (now >= (p.thinkAt ?? 0)) think(s, p, now, myPower, calm);
    let tx = p.x;
    let tz = p.z;
    let pace = p.speed * PACE * march;
    if (p.goal === 'chase' || p.goal === 'flee') {
      const t = p.targetSettlementId === 'player' || p.goal === 'flee' && !s.mapParties.some((o) => o.id === p.targetSettlementId) ? { x: s.partyX, z: s.partyZ } : s.mapParties.find((o) => o.id === p.targetSettlementId);
      if (!t) p.thinkAt = 0;
      else {
        const s0 = p.goal === 'chase' ? 1 : -1;
        tx = p.goal === 'chase' ? t.x : p.x + (p.x - t.x) * 2;
        tz = p.goal === 'chase' ? t.z : p.z + (p.z - t.z) * 2;
        pace *= s0 > 0 ? 1.06 : 1;
        const d = Math.hypot(t.x - p.x, t.z - p.z);
        if (p.goal === 'chase' && d > 22) p.thinkAt = 0;
        if (d < 1.5 && p.goal === 'chase' && 'kind' in t && s.mapParties.includes(t as MapParty)) { clash(s, p, t as MapParty); continue; }
      }
    } else if (p.goal === 'patrol') {
      if ((p.restUntil ?? 0) > absHour(s.clock)) { p.vx = p.vz = 0; continue; }
      tx = p.x + Math.sin(p.patrolAngle) * 6;
      tz = p.z + Math.cos(p.patrolAngle) * 6;
      pace *= 0.45;
    } else {
      const f = s.settlements.find((x) => x.id === p.targetSettlementId);
      if (f) {
        tx = f.x; tz = f.z;
        if (Math.hypot(f.x - p.x, f.z - p.z) < 2.6) {
          p.vx = p.vz = 0;
          const foe = p.kind === 'companion' ? hostileTo(s, f.ownerKingdom) : atWar(s, p.kingdom, f.ownerKingdom);
          if (p.kind !== 'lord' && p.goal !== 'raid') { p.thinkAt = Math.min(p.thinkAt ?? 0, now); }
          if (p.goal === 'raid' && foe && !(f.raidedHours ?? 0)) {
            f.raidedHours = 24 * 12;
            f.prosperity = Math.round(f.prosperity * 0.88);
            p.wealth = (p.wealth ?? 0) + 260;
            log(s, 'log.raid', { who: p.name, place: f.name });
            p.thinkAt = now + 6;
            p.goal = 'patrol';
          } else if (p.goal === 'siege' && foe && f.type !== 'village') {
            if (!f.siege) { f.siege = { by: p.id, hours: 0 }; log(s, 'log.siege', { who: p.name, place: f.name }); }
            else if (f.siege.by === p.id) { f.siege.hours += hours; if (f.siege.hours > 72) {
              // With the hero inside, the assault waits for the hero's answer
              if (s.currentSettlementId === f.id && !s.meeting) s.meeting = { kind: 'siege', id: f.id, assault: true };
              else if (s.currentSettlementId !== f.id) stormFief(s, f, governedDefence(s, f), (x, by) => partyDefeated(s, x, by));
            } }
            p.thinkAt = now + 6;
          }
          continue;
        }
      }
    }
    if (!stepTowards(p, tx, tz, pace, ok)) { p.patrolAngle = roll(s) * 6.28; p.goal = p.goal === 'chase' ? 'patrol' : p.goal; p.thinkAt = Math.min(p.thinkAt ?? 0, now + 2); }
    if (!met && !s.currentSettlementId && now > s.graceUntil && p.goal === 'chase' && p.targetSettlementId === 'player' && p.isNaval === s.partyOnShip && Math.hypot(p.x - s.partyX, p.z - s.partyZ) < 1.6) met = p;
  }
  // A siege with nobody left before the walls is over
  s.settlements.forEach((f) => { if (f.siege && f.siege.by !== 'player' && !s.mapParties.some((p) => p.id === f.siege!.by && p.goal === 'siege')) f.siege = null; });
  return met ? encounterWith(s, met, true) : null;
}
/** Governor perks harden the hero's own walls. */
export function governedDefence(s: CampaignState, f: CampaignState['settlements'][number]): number {
  if (f.ownerClanId !== 'player') return 1;
  const perk = partyPerk(s);
  return 1 + perk('wall_def') + perk('def_power') + perk('gar_morale') * 0.5 + (f.type === 'port' ? perk('port_def') : 0);
}
export function encounterWith(s: CampaignState, p: MapParty, attackedByThem = false): EncounterState {
  const m = muster(s, p);
  const count = (l: MapParty[]): number => l.reduce((v, a) => v + a.troops.reduce((n, t) => n + t.count - t.wounded, 0), 0);
  const power = (l: MapParty[]): number => l.reduce((v, a) => v + stackPower(a.troops), 0);
  const names = (l: MapParty[]): { name: string; count: number }[] => l.map((x) => ({ name: x.leaderName || x.name, count: count([x]) }));
  if (p.hideout) {
    const picked = partySetup(s, p).playerTroops;
    return { partyId: p.id, allyCount: 1 + headcount(picked), enemyCount: headcount(p.troops), allyPower: Math.round(stackPower(picked) + profilePower(heroFighter(s))), enemyPower: Math.round(stackPower(p.troops)), hostile: true, attackedByThem };
  }
  return {
    partyId: p.id, allyCount: 1 + headcount(s.troops) - s.troops.reduce((v, t) => v + t.wounded, 0) + count(m.ally), enemyCount: count([p, ...m.enemy]), allyPower: Math.round(stackPower(s.troops) + profilePower(heroFighter(s)) + power(m.ally)), enemyPower: Math.round(power([p, ...m.enemy])),
    hostile: hostileParty(s, p), attackedByThem, allyJoin: names(m.ally), enemyJoin: names(m.enemy),
  };
}
/** New camps, day by day. */
export function respawnLairs(s: CampaignState): void {
  const lairs = s.mapParties.filter((p) => p.hideout);
  // A cleared camp stays empty for weeks before new outlaws dare to settle
  if (lairs.length < HIDEOUT_FACTIONS.length && roll(s) < 0.03) {
    const gone = HIDEOUT_FACTIONS.filter((id) => !lairs.some((p) => p.factionId === id));
    const id = gone[Math.floor(roll(s) * gone.length)];
    for (let i = 0; i < 12; i++) {
      const x = (roll(s) - 0.5) * WORLD_HALF_SIZE * 1.7;
      const z = (roll(s) - 0.5) * WORLD_HALF_SIZE * 1.7;
      if (!walkable(x, z) || Math.hypot(x - s.partyX, z - s.partyZ) < 25 || s.settlements.some((t) => Math.hypot(t.x - x, t.z - z) < 9)) continue;
      s.mapParties.push(hideoutParty(id, x, z, 12 + Math.floor(clanTier(s) * 1.5)));
      break;
    }
  }
}
/** Bandits a little stronger as the hero's name grows, never enough to outpace a careful captain. */
function respawnBands(s: CampaignState): void {
  const lairs = s.mapParties.filter((p) => p.hideout);
  // Every camp keeps a couple of bands on the roads around it; without camps only vagrants and corsairs are left
  const bands = s.mapParties.filter((p) => p.factionId && !p.hideout);
  const lair = lairs[Math.floor(roll(s) * lairs.length)];
  if (lair && roll(s) < 0.1 * lairs.length && bands.filter((p) => p.factionId === lair.factionId).length < 4) {
    for (let i = 0; i < 8; i++) {
      const a = roll(s) * Math.PI * 2;
      const x = lair.x + Math.sin(a) * 4;
      const z = lair.z + Math.cos(a) * 4;
      if (!walkable(x, z)) continue;
      const base = BANDIT_FACTIONS.find((b) => b.id === lair.factionId)!.baseSize * (0.5 + roll(s) * 0.5);
      s.mapParties.push(banditParty(lair.factionId!, `${Math.floor(roll(s) * 1e7)}`, x, z, Math.round(base * (1 + clanTier(s) * 0.18))));
      return;
    }
  }
  const loose = BANDIT_FACTIONS.filter((b) => !HIDEOUT_FACTIONS.includes(b.id));
  if (bands.filter((p) => loose.some((b) => b.id === p.factionId)).length >= 18 || roll(s) > 0.6) return;
  const f = roll(s) < 0.55 ? BANDIT_FACTIONS[0] : loose[Math.floor(roll(s) * loose.length)];
  for (let i = 0; i < 12; i++) {
    const x = (roll(s) - 0.5) * WORLD_HALF_SIZE * 1.8;
    const z = (roll(s) - 0.5) * WORLD_HALF_SIZE * 1.8;
    if (!(f.isNaval ? navigable(x, z) : walkable(x, z)) || Math.hypot(x - s.partyX, z - s.partyZ) < 20) continue;
    const base = f.id === 'bnd_solmar' ? 2 + roll(s) * 6 : f.baseSize * (0.5 + roll(s) * 0.5);
    s.mapParties.push(banditParty(f.id, `${Math.floor(roll(s) * 1e7)}`, x, z, Math.max(2, Math.round(base * (1 + clanTier(s) * 0.18)))));
    return;
  }
}
/** Rulers lead three hundred, great lords two, younger sons what they can feed. */
export function lordGoal(s: CampaignState, h: ReturnType<typeof heroById>): number {
  const c = s.nobleClans.find((x) => x.id === h?.clanId);
  if (h?.role === 'ruler') return 320;
  return h?.id === c?.leaderId ? 100 + (c?.tier ?? 2) * 35 : 90 + (c?.tier ?? 2) * 12;
}
/** Trade never stops for long: new caravans set out, and villagers take the harvest to market. */
function respawnTraders(s: CampaignState): void {
  const towns = s.settlements.filter((f) => (f.type === 'town' || f.type === 'port') && !f.siege);
  if (s.mapParties.filter((p) => p.kind === 'caravan').length < 14 && towns.length && roll(s) < 0.7) {
    const f = towns[Math.floor(roll(s) * towns.length)];
    if (!s.mapParties.some((p) => p.id === `caravan_${f.id}`)) s.mapParties.push(caravanParty(f, f.id));
  }
  const vill = s.settlements.filter((f) => f.type === 'village' && f.parentSettlementId && !f.raidedHours);
  if (s.mapParties.filter((p) => p.kind === 'villager').length < 16 && vill.length && roll(s) < 0.8) {
    const f = vill[Math.floor(roll(s) * vill.length)];
    if (!s.mapParties.some((p) => p.id === `villager_${f.id}`)) s.mapParties.push(villagerParty(f));
  }
}
/** Lords refill their hosts from the villages, faster at home. */
export function recruitLords(s: CampaignState): void {
  const now = absHour(s.clock);
  s.mapParties.forEach((p) => {
    if (p.kind !== 'lord') return;
    const h = heroById(s, p.heroId);
    const goal = lordGoal(s, h);
    if (h?.captiveOf || p.battleId || p.size >= goal || (p.restUntil ?? 0) > now + 72) return;
    const c = s.kingdoms.find((k) => k.id === p.kingdom)?.culture ?? 'aurelia';
    const pick = [`${c}_t1`, `${c}_t2_foot`, `${c}_t2_shot`, `${c}_t3_shield`, `${c}_n4`][Math.floor(roll(s) * 5)];
    if (!TROOPS[pick]) return;
    const n = 4 + Math.floor(roll(s) * 9);
    // The surgeons of a host put its wounded back in line
    p.troops.forEach((t) => { t.wounded = Math.max(0, t.wounded - Math.ceil(t.wounded * 0.2)); });
    const e = p.troops.find((t) => t.troopId === pick);
    if (e) e.count += n;
    else p.troops.push({ troopId: pick, count: n, wounded: 0 });
    p.size = headcount(p.troops);
  });
}
