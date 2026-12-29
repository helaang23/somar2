import type { CampaignState, KingdomId } from '../data/types';
import { getCampaignBiome } from '../data/world';
import { DAYS_PER_SEASON, absDay } from './clock';
import { foodKinds, removeItem, tickMarket } from './economy';
import { familyDay } from './dynasty';
import {
  GARRISON_WAGE, atWar, clamp, dailyFood, fiefTrend, financeLines, foodStore, getPartyCounts, grantSkillXp, influenceLines, kingdomOf, log, refresh, roll, sum, townById, clanParties,
} from './gameState';
import { armyFood, bindAllies, captureFief, cohesionLoss, declareWar, disbandArmy, leaveService, makePeace, realmPower, tributeTerms } from './kingdom';
import { recruitLords, respawnBandits, respawnTraders } from './mapAi';
import { callBanners } from './war';
import { partyPerk, partySkill } from './perks';
import { policyEffects } from './policies';
import { questDay } from './quests';
import { awayGames, buildDay, clanPartyCap, freshOrders } from './actions';
import { shipDay } from './ship';
import { workshopDay } from './economy';
import { generateDynamicEpithet, relabel } from '../data/nameGenerator';

/** Everything that happens overnight. Mutates the draft; the caller refreshes derived figures. */
export function advanceDay(s: CampaignState): void {
  const today = absDay(s.clock);
  const newYear = today > 0 && today % (DAYS_PER_SEASON * 4) === 0;

  // Food first, then pay: hungry unpaid men leave soonest
  let need = dailyFood(s) + s.foodDebt;
  const kinds = foodKinds(s.inventory);
  let i = 0;
  while (need >= 1 && foodKinds(s.inventory).length) {
    const left = foodKinds(s.inventory);
    s.inventory = removeItem(s.inventory, left[i++ % left.length], 1);
    need--;
  }
  s.smuggled = Math.max(0, s.smuggled - 1);
  s.foodDebt = foodKinds(s.inventory).length ? need : 0;
  if (!kinds.length && getPartyCounts(s.troops).total > 0) log(s, 'log.hungry');
  if (!foodKinds(s.inventory).length && !kinds.length) s.hero.hp = Math.max(25, s.hero.hp - 5);

  const lines = financeLines(s);
  const net = sum(lines);
  if (s.hero.gold + net >= 0) {
    s.hero.gold += Math.round(net);
    s.unpaidDays = Math.max(0, s.unpaidDays - 2);
  } else {
    s.hero.gold = 0;
    s.unpaidDays++;
    log(s, 'log.unpaid');
  }
  const wage = lines.find((l) => l.k === 'fin.wages');
  if (wage) grantSkillXp(s, 'steward', Math.min(40, Math.abs(wage.v) * 0.35));
  s.hero.influence = Math.max(0, Math.round((s.hero.influence + sum(influenceLines(s))) * 10) / 10);
  if (s.service.kind === 'mercenary' && today >= s.service.until) leaveService(s);

  // Healing
  const perk = partyPerk(s);
  const surgeon = partySkill(s, 'surgeon');
  const rest = s.currentSettlementId ? 1.8 : 1;
  s.hero.hp = Math.min(s.hero.maxHp, s.hero.hp + (10 + surgeon * 0.12) * (1 + perk('heal_rate')) * rest);
  s.hero.stamina = Math.min(s.hero.maxStamina, s.hero.stamina + 45 * rest);
  s.troops.forEach((t) => { if (t.wounded) t.wounded = Math.max(0, t.wounded - Math.max(roll(s) < 0.5 ? 1 : 0, Math.round(t.wounded * (0.16 + surgeon * 0.002) * (1 + perk('heal_rate')) * rest))); });

  // Morale memory fades; below a quarter men slip away in the night
  s.moraleEvents = s.moraleEvents.map((e) => ({ ...e, days: e.days - 1, value: e.value * 0.86 })).filter((e) => e.days > 0);
  refresh(s);
  if (s.morale < 25) {
    let gone = 0;
    s.troops.forEach((t) => { const n = Math.min(t.count, Math.ceil(t.count * (25 - s.morale) * 0.008)); if (roll(s) < 0.7) { t.count -= n; t.wounded = Math.min(t.wounded, t.count); gone += n; } });
    s.troops = s.troops.filter((t) => t.count > 0);
    if (gone) log(s, 'log.deserted', { n: gone });
  }
  s.captives = s.captives.map((c) => ({ ...c, count: roll(s) < 0.12 ? c.count - 1 : c.count })).filter((c) => c.count > 0);

  // Realm
  s.settlements.forEach((f) => {
    // A name wears out: ten years under another tongue and the maps are redrawn
    const tongue = kingdomOf(s, f.ownerKingdom)?.culture;
    const was = f.name;
    if (tongue && relabel(f, tongue, today, () => roll(s))) log(s, 'log.renamed', { old: was, place: f.name });
    buildDay(s, f);
    if (f.raidedHours) f.raidedHours = Math.max(0, f.raidedHours - 24);
    if (f.type === 'village') {
      const grow = 1 + policyEffects(kingdomOf(s, f.ownerKingdom)).prosperity * 0.2 + (f.ownerClanId === 'player' ? perk('village_growth') * 4 + s.hero.traits.mercy * 0.15 : 0);
      f.prosperity = Math.max(120, Math.round((f.prosperity + (f.raidedHours ? -4 : (620 - f.prosperity) * 0.006 * grow)) * 10) / 10);
      if (f.volunteers && roll(s) < 0.5) f.volunteers = undefined;
      return;
    }
    const t = fiefTrend(s, f);
    f.loyalty = clamp(Math.round((f.loyalty + sum(t.loyalty)) * 10) / 10, 0, 100);
    f.security = clamp(Math.round((f.security + sum(t.security)) * 10) / 10, 0, 100);
    f.prosperity = Math.max(300, Math.round((f.prosperity + sum(t.prosperity)) * 10) / 10);
    f.militia = Math.max(0, Math.round((f.militia + sum(t.militia)) * 10) / 10);
    f.food = clamp(Math.round((f.food + sum(t.food)) * 10) / 10, 0, foodStore(f));
    if (f.food <= 0 && f.garrison > 20) f.garrison = Math.round(f.garrison * 0.95);
    if (f.ownerClanId === 'player') {
      const cap = Math.floor((f.wageBudget ?? 100) / GARRISON_WAGE);
      if (f.garrison > cap) { const go = Math.max(1, Math.round((f.garrison - cap) * 0.2)); f.garrison -= go; } else if (f.autoRecruit && f.garrison < cap && s.hero.gold > 60) { const n = Math.min(3, cap - f.garrison); f.garrison += n; s.hero.gold -= n * 14; }
    } else if (f.garrison < (f.type === 'castle' ? 300 : 620) && !f.siege) f.garrison += 3;
    // Harsh lords are feared: their towns rise less often than their hatred deserves
    if (f.loyalty < 8 && roll(s) < 0.12 + (f.ownerClanId === 'player' ? s.hero.traits.mercy * 0.03 : 0)) rebel(s, f.id);
    if (roll(s) < 0.6) f.volunteers = undefined;
    if (f.buildings.length && f.ownerClanId !== 'player' && roll(s) < 0.002) { const b = f.buildings[Math.floor(roll(s) * f.buildings.length)]; b.level = Math.min(b.maxLevel, b.level + 1); }
  });
  s.market = tickMarket(s, () => roll(s));
  workshopDay(s);

  // Caravans run risks when roads are at war
  s.caravans = s.caravans.filter((c) => {
    const lead = s.companions.find((x) => x.id === c.companionId);
    if (roll(s) > (0.006 - (lead?.skills.scouting ?? 0) * 0.00003) * (c.avoidWar === false ? 3 : c.routeId ? 0.6 : 1)) return true;
    if (lead) lead.leadingSubParty = false;
    log(s, 'log.caravanLost', { name: c.leaderName });
    return false;
  });
  s.armies.slice().forEach((a) => {
    let drift = cohesionLoss(s, a.memberPartyIds.length);
    if (a.leaderPartyId === 'player') {
      // Shared bread keeps the banners together; the hero's stores feed the guests
      let need = Math.round(armyFood(s));
      const spare = s.foodDays > 2;
      while (spare && need > 0 && foodKinds(s.inventory).length) { s.inventory = removeItem(s.inventory, foodKinds(s.inventory)[0], 1); need--; }
      drift *= spare && need <= 0 ? 0.8 : 1.4;
    }
    a.cohesion -= drift;
    if (a.cohesion < 10 || !a.memberPartyIds.length) { disbandArmy(s, a.id); if (a.leaderPartyId === 'player') log(s, 'log.armyDissolved'); }
  });
  // Clan parties draw recruits up to what their captain can lead
  clanParties(s).forEach((p) => {
    const c = s.companions.find((x) => x.id === p.heroId);
    const cap = clanPartyCap(s, c?.level ?? 1);
    if (p.size < cap && !p.battleId && s.hero.gold > 200) { const id = `${c?.culture ?? s.hero.culture}_${roll(s) < 0.6 ? 't2_foot' : 't2_shot'}`; const e = p.troops.find((t) => t.troopId === id); if (e) e.count += 2; else p.troops.push({ troopId: id, count: 2, wounded: 0 }); p.size += 2; s.hero.gold -= 30; }
    p.troops.forEach((t) => { t.wounded = Math.max(0, t.wounded - Math.ceil(t.wounded * 0.2)); });
  });
  // Rivals and the watch both nibble at back-street business
  s.alleys = s.alleys.filter((id) => { const f = townById(s, id); if (f) grantSkillXp(s, 'roguery', 8); if (f && roll(s) > 0.012 - s.hero.skills.roguery.level * 0.00004) return true; log(s, 'log.alleyLost', { place: f?.name ?? '' }); return false; });
  (Object.keys(s.crime) as KingdomId[]).forEach((k) => { s.crime[k] = Math.max(0, (s.crime[k] ?? 0) - 1); });
  s.nobleClans.forEach((c) => { const e = policyEffects(kingdomOf(s, c.kingdom)); c.influence = Math.max(0, c.influence + 0.5 + e.influenceClan); });
  s.heroes.forEach((h) => { if (h.captiveOf && roll(s) < (h.captiveOf === 'player' ? 0.03 : 0.06)) { h.captiveOf = null; log(s, 'log.escaped', { name: h.name }); } });

  diplomacy(s);
  recruitLords(s);
  respawnBandits(s);
  respawnTraders(s);
  // A realm at war musters its hosts now and then, and more eagerly when it is the stronger
  s.kingdoms.forEach((k) => { if ((k.atWarWith.length || s.clanWars.includes(k.id)) && roll(s) < 0.14) callBanners(s, k.id); });
  questDay(s);
  if (today % 7 === 0) s.smithingOrders = freshOrders(s);
  if (today % 7 === 3) awayGames(s);
  shipDay(s);
  s.hero.title = generateDynamicEpithet(s.hero);
  familyDay(s, newYear);
  weather(s);
}

function rebel(s: CampaignState, id: string): void {
  const f = townById(s, id)!;
  const native = s.kingdoms.find((k) => k.culture === f.originalCulture && k.id !== f.ownerKingdom);
  log(s, 'log.rebellion', { place: f.name });
  if (native) captureFief(s, id, native.id, s.nobleClans.find((c) => c.kingdom === native.id)?.id ?? '');
  f.loyalty = 60;
}
function diplomacy(s: CampaignState): void {
  if (roll(s) > 0.14 || s.kingdoms.length < 2) return;
  const a = s.kingdoms[Math.floor(roll(s) * s.kingdoms.length)];
  const b = s.kingdoms[Math.floor(roll(s) * s.kingdoms.length)];
  // The hero's own realm decides by council, not behind his back
  if (a === b || a.id === 'player_kingdom') return;
  if (atWar(s, a.id, b.id)) {
    if (b.id !== 'player_kingdom' && (a.atWarWith.length > 1 || roll(s) < 0.35)) makePeace(s, a.id, b.id, tributeTerms(s, a.id, b.id));
  } else if (absDay(s.clock) < (s.truces[`${a.id}|${b.id}`] ?? s.truces[`${b.id}|${a.id}`] ?? 0)) return;
  else if (b.id !== 'player_kingdom' && a.allies?.includes(b.id)) { if (roll(s) < 0.15) { a.allies = a.allies.filter((x) => x !== b.id); b.allies = b.allies?.filter((x) => x !== a.id); } }
  // A shared enemy makes friends
  else if (b.id !== 'player_kingdom' && !(a.allies?.length) && !(b.allies?.length) && a.atWarWith.some((x) => b.atWarWith.includes(x)) && roll(s) < 0.5) bindAllies(s, a, b);
  else if (a.atWarWith.length < 2 && realmPower(s, a.id) > realmPower(s, b.id) * 0.85 && roll(s) < 0.5) declareWar(s, a.id, b.id);
}
function weather(s: CampaignState): void {
  const r = roll(s);
  const cold = s.clock.season === 3 || getCampaignBiome(s.partyX, s.partyZ) === 'snow';
  const dry = getCampaignBiome(s.partyX, s.partyZ) === 'desert';
  s.weather = r < 0.62 || dry ? 'clear' : r < 0.9 ? (cold ? 'snow' : 'rain') : 'storm';
}
