import { TROOPS } from '../data/cultures';
import { ITEMS, SMITHING_PARTS, WORKSHOP_TYPES } from '../data/items';
import { canEmbark, EMBARK_FEE, launchPoint } from '../data/naval';
import { SKILL_MAP } from '../data/skills';
import type { ActiveBattleSetup, CampaignState, ClanRoleId, EquipSlot, ItemCategory, ItemDef, KingdomId, LoadoutType, MapParty, SettlementDef, SkillId, SmithingOrder } from '../data/types';
import { partyLabel, ransomValue } from './battleOutcome';
import { absDay, absHour, mapHour } from './clock';
import { addItem, buyPrice, countOf, findItem, newUid, removeItem, removeUid, sellPrice, stacks } from './economy';
import {
  addMorale, allegiance, caravanLimit, changeRealm, changeRelation, chronicle, clamp, clanParties, clanTier, companionLimit, feat, getPartyCapacity, governorSkill, getPartyCounts, gainRenown, grantHeroXp, grantSkillXp, heroById, hostileTo, log, roll, townById, workshopLimit,
} from './gameState';
import { err, type Result, deed } from './kingdom';
import { partyPerk } from './perks';
import { arriveQuests } from './quests';
import { headcount, levyFor } from './setup';

// ---- Equipment -----------------------------------------------------------------------------

export const SLOT_OF: Partial<Record<ItemCategory, EquipSlot>> = { head: 'head', cape: 'cape', body: 'body', hands: 'hands', legs: 'legs', mount: 'mount', harness: 'harness', banner: 'banner' };
export const WEAPON_SLOTS: EquipSlot[] = ['weapon0', 'weapon1', 'weapon2', 'weapon3'];
export function slotFor(s: CampaignState, it: ItemDef): EquipSlot | null {
  if (it.category === 'weapon' || it.category === 'shield') {
    const kit = s.hero.loadouts[s.hero.activeLoadout];
    if (it.category === 'shield') {
      const held = WEAPON_SLOTS.find((w) => kit[w] && findItem(s)(kit[w]!)?.category === 'shield');
      if (held) return held;
    }
    return WEAPON_SLOTS.find((w) => !kit[w]) ?? 'weapon0';
  }
  return SLOT_OF[it.category] ?? null;
}
/** Moves a piece from pack to body; whatever was worn there returns to the pack. */
export function equip(s: CampaignState, uid: string, slot?: EquipSlot): Result {
  const inv = s.inventory.find((x) => x.uid === uid);
  const it = inv && findItem(s)(inv.itemId);
  if (!inv || !it) return err('noItem');
  const to = slot ?? slotFor(s, it);
  if (!to || stacks(it)) return err('cannotWear');
  const fits = to.startsWith('weapon') ? it.category === 'weapon' || it.category === 'shield' : SLOT_OF[it.category] === to;
  if (!fits) return err('wrongSlot');
  if (s.hero.activeLoadout !== 'battle' && !it.civilianAllowed) return err('notCivilian');
  const kit = s.hero.loadouts[s.hero.activeLoadout];
  if (to === 'harness' && !kit.mount) return err('needMount');
  const old = kit[to];
  s.inventory = removeUid(s.inventory, uid);
  kit[to] = it.id;
  if (old) s.inventory = addItem(s.inventory, old, 1, findItem(s)(old));
  return null;
}
export function unequip(s: CampaignState, slot: EquipSlot): Result {
  const kit = s.hero.loadouts[s.hero.activeLoadout];
  const id = kit[slot];
  if (!id) return null;
  delete kit[slot];
  s.inventory = addItem(s.inventory, id, 1, findItem(s)(id));
  if (slot === 'mount' && kit.harness) unequip(s, 'harness');
  return null;
}
export const setLoadout = (s: CampaignState, l: LoadoutType): void => { s.hero.activeLoadout = l; };
export const toggleLock = (s: CampaignState, uid: string): void => { s.inventory = s.inventory.map((x) => (x.uid === uid ? { ...x, locked: !x.locked } : x)); };

// ---- Market --------------------------------------------------------------------------------

export const marketOpen = (s: CampaignState): SettlementDef | null => townById(s, s.currentSettlementId) ?? null;
export function buy(s: CampaignState, itemId: string, n = 1): Result {
  const f = marketOpen(s);
  const it = ITEMS[itemId];
  if (!f || !it) return err('noMarket');
  for (let i = 0; i < n; i++) {
    const stock = s.market[f.id]?.[itemId] ?? 0;
    if (stock <= 0) return i ? null : err('noStock');
    const p = buyPrice(s, f, it);
    if (s.hero.gold < p) return i ? null : err('needGold', { n: p });
    s.hero.gold -= p;
    s.market[f.id][itemId] = stock - 1;
    s.inventory = addItem(s.inventory, itemId, 1, it);
  }
  return null;
}
export function sell(s: CampaignState, uid: string, n = 1): Result {
  const f = marketOpen(s);
  const inv = s.inventory.find((x) => x.uid === uid);
  const it = inv && findItem(s)(inv.itemId);
  if (!f) return err('noMarket');
  if (!inv || !it) return err('noItem');
  if (inv.locked) return err('locked');
  for (let i = 0; i < Math.min(n, inv.count); i++) {
    const p = sellPrice(s, f, it);
    s.hero.gold += p;
    if (stacks(it)) {
      s.market[f.id] = { ...s.market[f.id], [it.id]: (s.market[f.id]?.[it.id] ?? 0) + 1 };
      grantSkillXp(s, 'trade', Math.max(1, p * 0.12));
    } else if (!it.customHeirloom) s.market[f.id] = { ...s.market[f.id], [it.id]: (s.market[f.id]?.[it.id] ?? 0) + 1 };
    s.inventory = removeUid(s.inventory, uid);
  }
  return null;
}
/** Sells every unlocked weapon and piece of armour in the pack. */
export function sellSurplus(s: CampaignState): number {
  const before = s.hero.gold;
  s.inventory.filter((x) => !x.locked && !stacks(findItem(s)(x.itemId))).forEach((x) => sell(s, x.uid));
  return s.hero.gold - before;
}

// ---- Troops --------------------------------------------------------------------------------

/** Notables offer men by trust: strangers get peasants from the first slots only. */
export function volunteerPool(s: CampaignState, f: SettlementDef): { notableId: string; troopId: string }[] {
  if (f.volunteers) return f.volunteers;
  const out: { notableId: string; troopId: string }[] = [];
  const hosts = f.notables.length ? f.notables : [];
  hosts.forEach((n) => {
    for (let i = 0; i < 5; i++) {
      const r = roll(s);
      const noble = n.power >= 180 && i >= 3 && r < 0.5;
      out.push({ notableId: n.id, troopId: noble ? `${f.originalCulture}_n2` : i >= 3 && r > 0.7 ? `${f.originalCulture}_t2_${r > 0.85 ? 'foot' : 'shot'}` : levyFor(f.originalCulture) });
    }
  });
  f.volunteers = out;
  return out;
}
/** Slots of five a notable will open for the hero. */
export function openSlots(s: CampaignState, notableId: string, realm: KingdomId): number {
  const rel = heroById(s, notableId)?.relation ?? 0;
  const base = s.rules.recruitment === 'easy' ? 4 : s.rules.recruitment === 'medium' ? 3 : 2;
  return clamp(base + Math.floor(rel / 15) + (allegiance(s) === realm ? 1 : 0) + (clanTier(s) >= 3 ? 1 : 0), 0, 5);
}
export const hireCost = (troopId: string): number => ({ 1: 12, 2: 30, 3: 70 } as Record<number, number>)[TROOPS[troopId].tier] ?? 120;
export function recruit(s: CampaignState, index: number): Result {
  const f = marketOpen(s);
  if (!f) return err('noMarket');
  const pool = volunteerPool(s, f);
  const v = pool[index];
  if (!v) return err('noVolunteer');
  if (hostileTo(s, f.ownerKingdom)) return err('hostilePlace');
  const slot = pool.slice(0, index).filter((x) => x.notableId === v.notableId).length;
  if (slot >= openSlots(s, v.notableId, f.ownerKingdom)) return err('slotLocked');
  if (getPartyCounts(s.troops).total >= getPartyCapacity(s)) return err('partyFull');
  const cost = hireCost(v.troopId);
  if (s.hero.gold < cost) return err('needGold', { n: cost });
  s.hero.gold -= cost;
  addTroops(s, v.troopId, 1);
  f.volunteers = pool.filter((_, i) => i !== index);
  grantSkillXp(s, 'leadership', 6);
  return null;
}
export function addTroops(s: CampaignState, troopId: string, n: number): void {
  const e = s.troops.find((t) => t.troopId === troopId);
  if (e) e.count += n;
  else s.troops.push({ troopId, count: n, wounded: 0, xp: 0 });
}
export const XP_TO_NEXT = [0, 70, 160, 330, 620, 1050, 0];
export const upgradeCost = (s: CampaignState, to: string): number => {
  const from = Object.values(TROOPS).find((t) => t.upgradeTo.includes(to));
  return Math.round((from?.upgradeCost ?? 40) * (TROOPS[to].mounted ? 1.25 * (1 + feat(s.hero, 'mounted_upgrade')) : 1));
};
/** Cavalry is promoted with a beast in hand: any riding horse for the lower ranks, a war mount for the best. */
export function mountFor(from: string, to: string): 'riding' | 'war' | null {
  const a = TROOPS[from]; const b = TROOPS[to];
  if (!b?.mounted) return null;
  return b.tier >= 5 ? 'war' : a?.mounted ? null : 'riding';
}
/** Unlocked mounts in the pack that will do, cheapest first. */
export function ridable(s: CampaignState, need: 'riding' | 'war'): string[] {
  const ok = need === 'war' ? ['war', 'noble'] : ['riding', 'war', 'noble'];
  return s.inventory.filter((x) => !x.locked && ITEMS[x.itemId]?.category === 'mount' && ok.includes(ITEMS[x.itemId].mountClass ?? 'riding')).sort((a, b) => ITEMS[a.itemId].value - ITEMS[b.itemId].value).flatMap((x) => Array.from({ length: x.count }, () => x.uid));
}
export function readyToUpgrade(s: CampaignState, troopId: string): number {
  const t = s.troops.find((x) => x.troopId === troopId);
  const need = XP_TO_NEXT[TROOPS[troopId]?.tier ?? 6];
  return t && need && TROOPS[troopId].upgradeTo.length ? Math.min(t.count - t.wounded, Math.floor((t.xp ?? 0) / need)) : 0;
}
export function upgrade(s: CampaignState, troopId: string, to: string, n = 1): Result {
  const t = s.troops.find((x) => x.troopId === troopId);
  if (!t || !TROOPS[troopId].upgradeTo.includes(to)) return err('noItem');
  const k = Math.min(n, readyToUpgrade(s, troopId));
  if (k <= 0) return err('needXp');
  const cost = upgradeCost(s, to) * k;
  if (s.hero.gold < cost) return err('needGold', { n: cost });
  const need = mountFor(troopId, to);
  if (need) {
    const herd = ridable(s, need);
    if (herd.length < k) return err(need === 'war' ? 'needWarHorse' : 'needHorse', { n: k - herd.length });
    herd.slice(0, k).forEach((uid) => { s.inventory = removeUid(s.inventory, uid); });
  }
  s.hero.gold -= cost;
  t.count -= k;
  t.xp = Math.max(0, (t.xp ?? 0) - XP_TO_NEXT[TROOPS[troopId].tier] * k);
  s.troops = s.troops.filter((x) => x.count > 0);
  addTroops(s, to, k);
  grantSkillXp(s, 'leadership', 8 * k);
  return null;
}
export function dismiss(s: CampaignState, troopId: string, n = 1): void {
  s.troops = s.troops.map((t) => (t.troopId === troopId ? { ...t, count: t.count - n, wounded: Math.min(t.wounded, t.count - n) } : t)).filter((t) => t.count > 0);
}
/** Prisoners come over when the camp is confident and their pride is small. */
export const recruitCaptiveChance = (s: CampaignState, troopId: string): number =>
  clamp(0.55 - TROOPS[troopId].tier * 0.09 + s.hero.skills.leadership.level * 0.002 + (s.morale - 50) * 0.004 + (TROOPS[troopId].branch === 'bandit' ? (partyPerk(s)('bandit_rec') ? 0.35 : 0.05) : 0), 0.04, 0.95);
export function recruitCaptive(s: CampaignState, troopId: string): Result {
  const c = s.captives.find((x) => x.troopId === troopId);
  if (!c) return err('noItem');
  if (getPartyCounts(s.troops).total >= getPartyCapacity(s)) return err('partyFull');
  if ((s.unlockCaptiveAt ?? 0) > absHour(s.clock)) return err('captiveWait');
  s.unlockCaptiveAt = absHour(s.clock) + 1;
  if (roll(s) > recruitCaptiveChance(s, troopId)) return err('captiveRefused');
  c.count--;
  s.captives = s.captives.filter((x) => x.count > 0);
  addTroops(s, troopId, 1);
  addMorale(s, 'why.turncoats', -1, 2);
  return null;
}
export function ransomAll(s: CampaignState): number {
  const gold = s.captives.reduce((v, c) => v + ransomValue(s, c.troopId) * c.count, 0);
  s.hero.gold += gold;
  if (s.captives.length) grantSkillXp(s, 'roguery', gold * 0.08);
  s.captives = [];
  s.heroes.forEach((h) => { if (h.captiveOf === 'player') { h.captiveOf = null; s.hero.gold += 1200; if (h.kingdom) changeRealm(s, h.kingdom, 2); } });
  return gold;
}

/** Sent home without ransom: mercy is remembered. */
export function releaseLord(s: CampaignState, id: string): void {
  const h = heroById(s, id);
  if (!h) return;
  h.captiveOf = null;
  changeRelation(s, id, 15);
  s.hero.traits.mercy = clamp(s.hero.traits.mercy + 1, -2, 2);
}
/**
 * A sentence passed in council and carried out behind closed doors; the game shows the decree, never the deed.
 * The whole peerage answers for it: the house for a generation, the realm, and every honourable lord.
 */
export function executeLord(s: CampaignState, id: string): Result {
  const h = heroById(s, id);
  if (!h || h.captiveOf !== 'player') return err('noItem');
  if (s.rules.heroDeath === 'disabled') return err('deathOff');
  const c = s.nobleClans.find((x) => x.id === h.clanId);
  const next = c && s.heroes.find((x) => x.clanId === c.id && x.id !== id && !x.fallen);
  h.fallen = true;
  h.captiveOf = null;
  if (c && next && c.leaderId === id) c.leaderId = next.id;
  if (h.role === 'ruler' && next) { next.role = 'ruler'; const k = s.kingdoms.find((x) => x.id === h.kingdom); if (k) { k.rulerName = next.name; k.rulerGender = next.gender; } }
  s.mapParties = s.mapParties.filter((p) => p.heroId !== id);
  s.heroes.forEach((o) => {
    if (o.fallen || !['ruler', 'lord', 'lady'].includes(o.role)) return;
    const drop = o.clanId === h.clanId ? -80 : o.kingdom === h.kingdom ? -30 : o.traits.honor > 0 || o.traits.mercy > 0 ? -12 : -4;
    changeRelation(s, o.id, drop);
  });
  if (h.kingdom) { changeRealm(s, h.kingdom, -45); addCrime(s, h.kingdom, 60); }
  s.hero.traits.honor = clamp(s.hero.traits.honor - 1, -2, 2);
  s.hero.traits.mercy = -2;
  deed(s, 'executions');
  // From now on those who catch the hero may answer in kind
  s.hero.bloodDebt = [...new Set([...(s.hero.bloodDebt ?? []), h.clanId])];
  log(s, 'log.executed', { name: h.name });
  chronicle(s, 'capture', 'log.executed', { name: h.name }, true);
  return null;
}
/** Stripped of rank and sent abroad: the harsh sentence that leaves a life. */
export function exileLord(s: CampaignState, id: string): Result {
  const h = heroById(s, id);
  if (!h || h.role === 'ruler') return err('noItem');
  const c = s.nobleClans.find((x) => x.leaderId === id);
  const next = c && s.heroes.find((x) => x.clanId === c.id && x.id !== id && !x.fallen);
  if (c && !next) return err('lastOfHouse');
  if (c && next) c.leaderId = next.id;
  s.mapParties = s.mapParties.filter((p) => p.heroId !== id);
  h.captiveOf = null;
  if (h.kingdom) changeRealm(s, h.kingdom, -12);
  h.kingdom = null;
  changeRelation(s, id, -60);
  s.hero.traits.mercy = clamp(s.hero.traits.mercy - 1, -2, 2);
  log(s, 'log.exiled', { name: h.name });
  return null;
}

// ---- Companions, clan and money ------------------------------------------------------------

/** Wanderers drift from inn to inn every ten days: home ground on even turns, the wide road on odd ones. Sailors keep to harbours. */
export const tavernGuests = (s: CampaignState, f: SettlementDef): CampaignState['companions'] => {
  const turn = Math.floor(absDay(s.clock) / 10);
  const inns = s.settlements.filter((x) => x.type === 'town' || x.type === 'port');
  const ports = inns.filter((x) => x.shipyardLevel > 0);
  return s.companions.filter((c, i) => {
    if (c.recruited) return false;
    const sea = c.naval ? ports : inns;
    const near = sea.filter((x) => x.originalCulture === c.culture);
    const from = turn % 2 === 0 && near.length ? near : sea;
    return from[(i * 7 + turn * 3) % from.length]?.id === f.id;
  });
};
export const companionCost = (s: CampaignState, id: string): number => {
  const c = s.companions.find((x) => x.id === id)!;
  return Math.max(80, Math.round(c.cost * (1 - Math.max(0, heroById(s, id)?.relation ?? 0) * 0.01 - s.hero.skills.charm.level * 0.001)));
};
export function hireCompanion(s: CampaignState, id: string): Result {
  const c = s.companions.find((x) => x.id === id);
  if (!c || c.recruited) return err('noItem');
  if (s.companions.filter((x) => x.recruited).length >= companionLimit(s)) return err('companionLimit');
  const cost = companionCost(s, id);
  if (s.hero.gold < cost) return err('needGold', { n: cost });
  s.hero.gold -= cost;
  c.recruited = true;
  log(s, 'log.companion', { name: c.name });
  return null;
}
export function dismissCompanion(s: CampaignState, id: string): void {
  const c = s.companions.find((x) => x.id === id);
  if (c) { c.recruited = false; c.role = null; c.leadingSubParty = false; }
}
export function assignRole(s: CampaignState, id: string, role: ClanRoleId | null): void {
  s.companions.forEach((c) => { if (role && c.role === role) c.role = null; if (c.id === id) c.role = role; });
}
/** Dresses a companion for the work they do from what lies in the bag; what they wore goes back in. */
export function autoEquip(s: CampaignState, id: string): Result {
  const c = s.companions.find((x) => x.id === id);
  if (!c?.recruited) return err('needCompanion');
  const thinker = c.role === 'surgeon' || c.role === 'quartermaster' || c.role === 'engineer' || c.role === 'navigator';
  const bowman = c.role === 'scout' || (c.skills.bow ?? 0) + (c.skills.crossbow ?? 0) > Math.max(c.skills.one_handed ?? 0, c.skills.two_handed ?? 0, c.skills.polearms ?? 0) * 1.4;
  const want: [EquipSlot, (it: ItemDef) => boolean][] = [
    ...(['head', 'body', 'cape', 'hands', 'legs'] as EquipSlot[]).map((slot): [EquipSlot, (it: ItemDef) => boolean] => [slot, (it) => SLOT_OF[it.category] === slot]),
    ['weapon0', (it) => (bowman ? it.weaponKind === 'bow' || it.weaponKind === 'crossbow' : it.category === 'weapon' && ['sword_1h', 'axe_1h', 'mace_1h'].includes(it.weaponKind ?? ''))],
    ['weapon1', (it) => (bowman ? ['sword_1h', 'axe_1h', 'mace_1h', 'dagger'].includes(it.weaponKind ?? '') : it.category === 'shield')],
    ['mount', (it) => it.category === 'mount' && it.mountClass !== 'pack'], ['harness', (it) => it.category === 'harness'],
  ];
  // Those who work with their heads are not sent about in forty kilos of plate
  const worth = (it: ItemDef | undefined): number => (it ? it.tier * 100 + (it.armor ?? 0) * 3 + (it.damage ?? 0) + (it.shieldHp ?? 0) * 0.2 - (thinker || bowman ? it.weight * 14 : 0) : -1e9);
  let n = 0;
  want.forEach(([slot, ok]) => {
    const now = c.loadout[slot] ? findItem(s)(c.loadout[slot]!) : undefined;
    let best: { uid: string; it: ItemDef } | null = null;
    s.inventory.forEach((i) => { const it = findItem(s)(i.itemId); if (it && !i.locked && !i.customItem && ok(it) && worth(it) > worth(best?.it ?? now)) best = { uid: i.uid, it }; });
    if (!best) return;
    const b = best as { uid: string; it: ItemDef };
    s.inventory = removeUid(s.inventory, b.uid, 1);
    if (now) s.inventory = addItem(s.inventory, now.id, 1, now);
    c.loadout = { ...c.loadout, [slot]: b.it.id };
    n++;
  });
  return n ? { k: 'ok.dressed', p: { name: c.name, n } } : { k: 'ok.dressedNone', p: { name: c.name } };
}
export function buyWorkshop(s: CampaignState, type: (typeof WORKSHOP_TYPES)[number]['type']): Result {
  const f = marketOpen(s);
  const w = WORKSHOP_TYPES.find((x) => x.type === type);
  if (!f || !w || f.type === 'village' || f.type === 'castle') return err('noMarket');
  if (hostileTo(s, f.ownerKingdom)) return err('hostilePlace');
  if (s.workshops.length >= workshopLimit(s)) return err('workshopLimit');
  if (s.workshops.some((x) => x.settlementId === f.id && x.type === type)) return err('workshopOwned');
  if (s.hero.gold < w.cost) return err('needGold', { n: w.cost });
  s.hero.gold -= w.cost;
  s.workshops.push({ id: newUid(), settlementId: f.id, type, name: w.name, rawMaterial: w.rawMaterial, dailyProfit: w.baseProfit, cost: w.cost });
  return null;
}
export function sellWorkshop(s: CampaignState, id: string): void {
  const w = s.workshops.find((x) => x.id === id);
  if (!w) return;
  s.hero.gold += Math.round(w.cost * 0.5);
  s.workshops = s.workshops.filter((x) => x.id !== id);
}
export const caravanCost = (s: CampaignState): number => Math.round(3000 * (1 + feat(s.hero, 'caravan_cost')));
export function startCaravan(s: CampaignState, companionId: string): Result {
  const f = marketOpen(s);
  const c = s.companions.find((x) => x.id === companionId);
  if (!f || !c?.recruited || c.leadingSubParty) return err('needCompanion');
  if (s.caravans.length >= caravanLimit(s)) return err('caravanLimit');
  const cost = caravanCost(s);
  if (s.hero.gold < cost) return err('needGold', { n: cost });
  s.hero.gold -= cost;
  c.leadingSubParty = true;
  c.role = null;
  s.caravans.push({ id: newUid(), leaderName: c.name, companionId, originSettlementId: f.id, targetSettlementId: f.id, dailyProfit: 0, escortSize: 24, x: f.x, z: f.z, avoidWar: true, routeId: null });
  return null;
}
export function setCaravan(s: CampaignState, id: string, patch: { avoidWar?: boolean; routeId?: string | null; originSettlementId?: string }): void {
  const v = s.caravans.find((x) => x.id === id);
  if (v) Object.assign(v, patch);
}

// ---- Clan parties --------------------------------------------------------------------------

export const PARTY_FEE = 600;
export const clanPartyLimit = (s: CampaignState): number => clanTier(s);
export const clanPartyCap = (s: CampaignState, level: number): number => 25 + clanTier(s) * 12 + level * 2;
/** A companion rides out under the clan's own banner with a first handful of men. */
export function raiseClanParty(s: CampaignState, companionId: string): Result {
  const c = s.companions.find((x) => x.id === companionId);
  if (!c?.recruited || c.leadingSubParty) return err('needCompanion');
  if (clanTier(s) < 1) return err('needTier', { n: 1 });
  if (clanParties(s).length >= clanPartyLimit(s)) return err('clanPartyLimit');
  if (s.hero.gold < PARTY_FEE) return err('needGold', { n: PARTY_FEE });
  s.hero.gold -= PARTY_FEE;
  c.leadingSubParty = true;
  c.role = null;
  const home = s.settlements.find((f) => f.ownerClanId === 'player') ?? townById(s, s.currentSettlementId) ?? s.settlements.find((f) => f.originalCulture === s.hero.culture)!;
  s.mapParties.push({ id: `clan_${c.id}`, name: c.name, kind: 'companion', kingdom: undefined, x: s.partyX + 1.5, z: s.partyZ + 1, vx: 0, vz: 0, speed: 4.7, size: 16, troops: [{ troopId: `${c.culture}_t2_foot`, count: 10, wounded: 0 }, { troopId: `${c.culture}_t2_shot`, count: 6, wounded: 0 }], isNaval: false, homeSettlementId: home.id, targetSettlementId: home.id, leaderName: c.name, relation: 100, patrolAngle: 0, heroId: c.id, goal: 'travel', wealth: 0 });
  log(s, 'log.clanParty', { name: c.name });
  return null;
}
export function dismissClanParty(s: CampaignState, partyId: string): void {
  const p = s.mapParties.find((x) => x.id === partyId && x.kind === 'companion');
  if (!p || p.battleId) return;
  const c = s.companions.find((x) => x.id === p.heroId);
  if (c) c.leadingSubParty = false;
  let room = getPartyCapacity(s) - headcount(s.troops);
  p.troops.forEach((t) => { const n = Math.min(room, t.count); if (n <= 0) return; room -= n; const e = s.troops.find((x) => x.troopId === t.troopId); if (e) e.count += n; else s.troops.push({ troopId: t.troopId, count: n, wounded: 0, xp: 0 }); });
  s.armies.forEach((a) => { a.memberPartyIds = a.memberPartyIds.filter((id) => id !== p.id); });
  s.mapParties = s.mapParties.filter((x) => x.id !== p.id);
}
// ---- Back streets --------------------------------------------------------------------------

export const gangSize = (f: SettlementDef): number => Math.round(clamp(3 + f.prosperity / 1500 + (100 - f.security) / 25, 3, 9));
export function alleySetup(s: CampaignState, f: SettlementDef): ActiveBattleSetup {
  const n = gangSize(f);
  const mates = [...s.troops].sort((a, b) => TROOPS[b.troopId].tier - TROOPS[a.troopId].tier).filter((x) => !TROOPS[x.troopId].mounted && x.count > x.wounded).slice(0, 1).map((x) => ({ troopId: x.troopId, count: Math.min(5, x.count - x.wounded), wounded: 0 }));
  return { ...arenaSetup(s, 0, f.id), title: { k: 'battle.alley', p: { place: f.name } }, enemyName: '@walk.gang', ground: 'street', crowd: false, playerTroops: mates, enemyTroops: [{ troopId: `${f.originalCulture}_t1`, count: n - 1, wounded: 0 }, { troopId: `${f.originalCulture}_t2_foot`, count: 1, wounded: 0 }] };
}
/** The chief of a lair answers a challenge only when the men behind the hero make it worth his while. */
export const chiefAccepts = (s: CampaignState, p: MapParty): boolean => !!p.hideout && s.troops.reduce((v, t) => v + t.count - t.wounded, 0) >= Math.ceil(p.size / 3);
export function bossSetup(s: CampaignState, p: MapParty): ActiveBattleSetup {
  const top = [...p.troops].sort((a, b) => TROOPS[b.troopId].tier - TROOPS[a.troopId].tier)[0].troopId;
  const c = TROOPS[top].culture;
  const chief = [`${c}_t3_shock`, `${c}_t3_shield`, `${c}_t3_foot`].find((id) => TROOPS[id]) ?? top;
  return { ...arenaSetup(s, 0), title: { k: 'battle.boss', p: { enemy: partyLabel(p) } }, enemyName: partyLabel(p), ground: 'lair', crowd: false, enemyTroops: [{ troopId: chief, count: 1, wounded: 0 }], partyId: p.id };
}
/** Beaten by a chief: he takes a purse and lets the hero limp away. */
export function loseDuel(s: CampaignState): void {
  s.hero.hp = Math.min(s.hero.hp, 15);
  s.hero.gold -= Math.round(s.hero.gold * 0.1);
  s.graceUntil = mapHour(s) + 6;
  addMorale(s, 'why.duelLost', -8, 4);
}
export function takeAlley(s: CampaignState, id: string): void {
  if (!s.alleys.includes(id)) s.alleys.push(id);
  grantSkillXp(s, 'roguery', 180);
  log(s, 'log.alleyTaken', { place: townById(s, id)?.name ?? '' });
}
// ---- Dungeons ------------------------------------------------------------------------------

/** Friends and kin of the hero's side who sit in this town's cells. */
export const cellmates = (s: CampaignState, f: SettlementDef): CampaignState['heroes'] => s.heroes.filter((h) => h.captiveOf === f.id);
export function freeCaptive(s: CampaignState, heroId: string, thanks: number): void {
  const h = heroById(s, heroId);
  if (!h) return;
  h.captiveOf = null;
  changeRelation(s, h.id, thanks);
  log(s, 'log.freed', { name: h.name });
}
export function recallCaravan(s: CampaignState, id: string): void {
  const v = s.caravans.find((x) => x.id === id);
  const c = s.companions.find((x) => x.id === v?.companionId);
  if (c) c.leadingSubParty = false;
  s.caravans = s.caravans.filter((x) => x.id !== id);
  s.hero.gold += 900;
}
export function setFief(s: CampaignState, id: string, patch: Partial<Pick<SettlementDef, 'taxLevel' | 'wageBudget' | 'autoRecruit' | 'continuousProject'>>): void {
  const f = townById(s, id);
  if (f?.ownerClanId === 'player') Object.assign(f, patch);
}
export const buildCost = (level: number): number => 900 + level * 1400;
export function improve(s: CampaignState, fiefId: string, buildingId: string): Result {
  const f = townById(s, fiefId);
  const b = f?.buildings.find((x) => x.id === buildingId);
  if (!f || !b || b.level >= b.maxLevel) return err('maxLevel');
  const cost = Math.round(buildCost(b.level) * (1 - partyPerk(s)('build_rate') - feat(s.hero, 'build_rate')));
  if (s.hero.gold < cost) return err('needGold', { n: cost });
  if (f.queue?.some((q) => q.id === b.id)) return err('workOpen');
  s.hero.gold -= cost;
  const total = 300 + b.level * 260;
  f.queue = [...(f.queue ?? []), { id: b.id, left: total, total }];
  grantSkillXp(s, 'engineering', 60);
  return { k: 'ok.queued', p: { what: `@building.${b.id}`, n: worksDays(s, f, total) } };
}
/** Coin in the reserve pays for extra hands: up to 50 a day, half as fast again. */
export const RESERVE_DAY = 50;
export function fundReserve(s: CampaignState, fiefId: string, n: number): Result {
  const f = townById(s, fiefId);
  if (f?.ownerClanId !== 'player') return err('noItem');
  if (s.hero.gold < n) return err('needGold', { n });
  s.hero.gold -= n;
  f.reserve = (f.reserve ?? 0) + n;
  return null;
}
export function workSpeed(s: CampaignState, f: SettlementDef): number {
  const hands = 45 + f.prosperity / 140 + governorSkill(s, f) * 0.25;
  return hands * (f.loyalty < 25 ? 0.5 : f.loyalty > 75 ? 1.15 : 1) * ((f.reserve ?? 0) >= RESERVE_DAY ? 1.5 : 1) * (1 + feat(s.hero, 'siege_work'));
}
export const worksDays = (s: CampaignState, f: SettlementDef, left: number): number => Math.ceil(left / workSpeed(s, f));
export function buildDay(s: CampaignState, f: SettlementDef): void {
  const q = f.queue?.[0];
  if (!q || f.siege) return;
  q.left -= workSpeed(s, f);
  if ((f.reserve ?? 0) >= RESERVE_DAY) f.reserve! -= RESERVE_DAY;
  if (q.left > 0) return;
  f.queue = f.queue!.slice(1);
  const b = f.buildings.find((x) => x.id === q.id);
  if (!b) return;
  b.level = Math.min(b.maxLevel, b.level + 1);
  if (b.id === 'shipyard') f.shipyardLevel = Math.max(f.shipyardLevel, b.level);
  grantSkillXp(s, 'engineering', 90);
  log(s, 'log.built', { what: `@building.${b.id}`, place: f.name, n: b.level });
}
export function moveGarrison(s: CampaignState, fiefId: string, troopId: string, n: number): Result {
  const f = townById(s, fiefId);
  const t = s.troops.find((x) => x.troopId === troopId);
  if (f?.ownerClanId !== 'player' || !t) return err('noItem');
  const k = Math.min(n, t.count - t.wounded);
  dismiss(s, troopId, k);
  f.garrison += k;
  return null;
}

// ---- Growth --------------------------------------------------------------------------------

export function spendFocus(s: CampaignState, id: SkillId): Result {
  const k = s.hero.skills[id];
  if (s.hero.focusPoints <= 0) return err('noFocus');
  if (k.focus >= 5) return err('maxLevel');
  s.hero.focusPoints--;
  k.focus++;
  return null;
}
export function spendAttribute(s: CampaignState, id: keyof CampaignState['hero']['attributes']): Result {
  if (s.hero.attributePoints <= 0) return err('noAttribute');
  if (s.hero.attributes[id] >= 10) return err('maxLevel');
  s.hero.attributePoints--;
  s.hero.attributes[id]++;
  return null;
}
export function takePerk(s: CampaignState, skill: SkillId, perkId: string): Result {
  const p = SKILL_MAP[skill].perks.find((x) => x.id === perkId);
  const k = s.hero.skills[skill];
  if (!p || k.level < p.levelReq) return err('needSkill', { n: p?.levelReq ?? 0 });
  // Two paths on each rung; taking one closes the other
  if (SKILL_MAP[skill].perks.some((x) => x.levelReq === p.levelReq && k.unlockedPerks.includes(x.id))) return err('perkTaken');
  k.unlockedPerks.push(perkId);
  return null;
}

// ---- Places --------------------------------------------------------------------------------

export type EntryBlock = 'enemy' | 'crime' | 'banned' | null;
export function entryBlock(s: CampaignState, f: SettlementDef): EntryBlock {
  if ((f.bannedUntil ?? 0) > absHour(s.clock)) return 'banned';
  if (f.type === 'village') return null;
  if (hostileTo(s, f.ownerKingdom) && f.ownerClanId !== 'player') return 'enemy';
  // Commoners are stopped at the gate sooner than landed names
  return (s.crime[f.ownerKingdom] ?? 0) >= 30 ? 'crime' : null;
}
export function enter(s: CampaignState, id: string): void {
  const f = townById(s, id);
  if (!f) return;
  s.currentSettlementId = id;
  s.partyX = f.x + 1.4;
  s.partyZ = f.z + 1.8;
  s.partyOnShip = false;
  s.partyTargetX = s.partyTargetZ = null;
  s.clock.speed = 0;
  s.guardWarnings = 0;
  volunteerPool(s, f);
  arriveQuests(s, id);
}
export function leave(s: CampaignState): void {
  s.currentSettlementId = null;
  s.waitingUntil = 0;
  s.guardWarnings = 0;
}
const crimeWeight = (s: CampaignState): number => (clanTier(s) === 0 ? 1.5 : clanTier(s) >= 3 ? 0.7 : 1);
export const fineFor = (s: CampaignState, k: KingdomId): number => Math.round((s.crime[k] ?? 0) * 14 * crimeWeight(s) * (1 - partyPerk(s)('bribe_cut') * 0.5));
export function addCrime(s: CampaignState, k: KingdomId, n: number): void {
  s.crime[k] = clamp(Math.round((s.crime[k] ?? 0) + n * crimeWeight(s)), 0, 100);
  changeRealm(s, k, -n * 0.3);
}
export function payFine(s: CampaignState, k: KingdomId): Result {
  const n = fineFor(s, k);
  if (s.hero.gold < n) return err('needGold', { n });
  s.hero.gold -= n;
  s.crime[k] = 0;
  log(s, 'log.fine', { n });
  return null;
}
export const bribeChance = (s: CampaignState): number => clamp(0.25 + s.hero.skills.charm.level * 0.004 + s.hero.skills.roguery.level * 0.004, 0, 0.95);
export function bribe(s: CampaignState, k: KingdomId): Result {
  const n = Math.round((fineFor(s, k) * 0.45 + 20) * (1 - partyPerk(s)('bribe_cut')));
  if (s.hero.gold < n) return err('needGold', { n });
  s.hero.gold -= n;
  grantSkillXp(s, 'roguery', 30);
  if (roll(s) > bribeChance(s)) { addCrime(s, k, 6); return err('bribeFailed'); }
  s.crime[k] = Math.round((s.crime[k] ?? 0) * 0.35);
  return null;
}
export const sneakChance = (s: CampaignState): number => clamp(0.3 + s.hero.skills.roguery.level * 0.006 + (Object.keys(s.hero.loadouts.stealth).length ? 0.15 : 0), 0, 0.95);
export function sneakIn(s: CampaignState, id: string): Result {
  const f = townById(s, id)!;
  grantSkillXp(s, 'roguery', 25);
  if (roll(s) > sneakChance(s)) {
    addCrime(s, f.ownerKingdom, 8);
    f.bannedUntil = absHour(s.clock) + 24;
    return err('sneakFailed');
  }
  enter(s, id);
  s.hero.activeLoadout = Object.keys(s.hero.loadouts.stealth).length ? 'stealth' : s.hero.activeLoadout;
  return null;
}
/** Steel in the street: two warnings, then the watch acts. */
export function brandish(s: CampaignState): 'warn1' | 'warn2' | 'arrest' {
  const f = marketOpen(s)!;
  s.guardWarnings++;
  addCrime(s, f.ownerKingdom, 4);
  if (s.guardWarnings < 3) return s.guardWarnings === 1 ? 'warn1' : 'warn2';
  return 'arrest';
}
export function submitArrest(s: CampaignState): void {
  const f = marketOpen(s)!;
  const n = Math.min(s.hero.gold, Math.max(60, fineFor(s, f.ownerKingdom)));
  s.hero.gold -= n;
  s.crime[f.ownerKingdom] = Math.round((s.crime[f.ownerKingdom] ?? 0) * 0.4);
  f.bannedUntil = absHour(s.clock) + (clanTier(s) === 0 ? 72 : 24);
  s.clock.hour = Math.min(23.5, s.clock.hour + 8);
  log(s, 'log.arrest', { place: f.name, n });
  leave(s);
}
export function smuggle(s: CampaignState): Result {
  const f = marketOpen(s);
  if (!f || f.type === 'village') return err('noMarket');
  if (s.smuggled > 0) return err('smuggleWait');
  const goods = s.inventory.filter((x) => ITEMS[x.itemId]?.category === 'goods' && !x.locked && !['good_grain'].includes(x.itemId));
  if (!goods.length) return err('noGoods');
  s.smuggled = 3;
  grantSkillXp(s, 'roguery', 40);
  if (roll(s) > 0.45 + s.hero.skills.roguery.level * 0.005) {
    const g = goods[0];
    s.inventory = removeItem(s.inventory, g.itemId, g.count);
    addCrime(s, f.ownerKingdom, 18);
    return err('smuggleCaught', { item: `@item.${g.itemId}` });
  }
  let gold = 0;
  goods.forEach((g) => { gold += Math.round(ITEMS[g.itemId].value * 1.35 * Math.min(5, g.count)); s.inventory = removeItem(s.inventory, g.itemId, Math.min(5, g.count)); });
  s.hero.gold += gold;
  return { k: 'ok.smuggled', p: { n: gold } };
}
/** What raiders carry off, and what it does to everyone's opinion of them. */
export function plunder(s: CampaignState, f: SettlementDef): void {
  f.raidedHours = 24 * 12;
  f.prosperity = Math.round(f.prosperity * 0.85);
  const n = Math.round((3 + roll(s) * 4) * (1 + feat(s.hero, 'loot_bonus') - s.hero.traits.mercy * 0.12));
  f.localGoods.forEach((g) => { s.inventory = addItem(s.inventory, g, n, ITEMS[g]); });
  s.hero.gold += 120 + Math.round(roll(s) * 160);
  changeRealm(s, f.ownerKingdom, -10);
  f.notables.forEach((x) => changeRelation(s, x.id, -25));
  s.hero.traits.mercy = clamp(s.hero.traits.mercy - 1, -2, 2);
  s.clock.hour = Math.min(23.5, s.clock.hour + 5 / (1 + feat(s.hero, 'raid_speed')));
  log(s, 'log.youRaid', { place: f.name });
}
export function embark(s: CampaignState): Result {
  const f = marketOpen(s);
  if (!f || !canEmbark(s)) return err('noHarbour');
  if (s.hero.gold < EMBARK_FEE) return err('needGold', { n: EMBARK_FEE });
  const p = launchPoint(f)!;
  s.hero.gold -= EMBARK_FEE;
  leave(s);
  s.partyOnShip = true;
  s.partyX = p.x;
  s.partyZ = p.z;
  return null;
}

// ---- Smithing ------------------------------------------------------------------------------

export const SMELT: Record<string, { iron: number; steel: number; fine_steel: number; crude?: number; solmar?: number }> = { rusty: { iron: 1, steel: 0, fine_steel: 0 }, plain: { iron: 2, steel: 0, fine_steel: 0 }, fine: { iron: 1, steel: 2, fine_steel: 0 }, lordly: { iron: 0, steel: 2, fine_steel: 1 }, legendary: { iron: 0, steel: 2, fine_steel: 3 } };
/** Common blades give slag and crude iron, great ones a bar of star-bright steel. */
export function smeltYield(it: ItemDef): (typeof SMELT)[string] {
  const g = SMELT[it.quality];
  return { ...g, crude: it.tier <= 2 ? 2 : 1, solmar: it.tier >= 6 ? 1 : 0 };
}
export function smelt(s: CampaignState, uid: string): Result {
  const inv = s.inventory.find((x) => x.uid === uid);
  const it = inv && findItem(s)(inv.itemId);
  if (!inv || !it || it.category !== 'weapon') return err('noItem');
  if (inv.locked) return err('locked');
  if (s.smithingMaterials.charcoal < 1) return err('needCharcoal');
  if (s.hero.stamina < 10) return err('needStamina');
  const g = smeltYield(it);
  s.smithingMaterials.charcoal--;
  s.smithingMaterials.iron += g.iron; s.smithingMaterials.steel += g.steel; s.smithingMaterials.fine_steel += g.fine_steel;
  s.smithingMaterials.crude += g.crude ?? 0; s.smithingMaterials.solmar += g.solmar ?? 0;
  s.hero.stamina -= 10;
  s.inventory = removeUid(s.inventory, uid);
  grantSkillXp(s, 'smithing', 18 + it.tier * 10);
  // Taking a blade apart teaches how it was made
  const locked = SMITHING_PARTS.filter((p) => !s.unlockedSmithParts.includes(p.id) && p.tier <= it.tier + 1);
  if (locked.length && roll(s) < 0.3 * (1 + partyPerk(s)('part_unlock'))) s.unlockedSmithParts.push(locked[Math.floor(roll(s) * locked.length)].id);
  return null;
}
export type RefineId = 'charcoal' | 'ore' | 'crude' | 'iron' | 'steel' | 'fine' | 'star';
export const REFINES: Record<RefineId, { from: Partial<CampaignState['smithingMaterials']>; to: Partial<CampaignState['smithingMaterials']> }> = {
  charcoal: { from: { oak: 2 }, to: { charcoal: 1 } }, ore: { from: { ore: 1, charcoal: 1 }, to: { crude: 3 } }, crude: { from: { crude: 2, charcoal: 1 }, to: { iron: 2 } }, star: { from: { fine_steel: 2, charcoal: 2 }, to: { solmar: 1 } }, iron: { from: { iron: 2, charcoal: 1 }, to: { steel: 1 } }, steel: { from: { steel: 2, charcoal: 1 }, to: { fine_steel: 1 } }, fine: { from: { fine_steel: 1 }, to: { steel: 1 } },
};
export function refine(s: CampaignState, id: RefineId): Result {
  const r = REFINES[id];
  const m = s.smithingMaterials;
  if ((Object.entries(r.from) as [keyof typeof m, number][]).some(([k, v]) => m[k] < v)) return err('needMaterials');
  if (s.hero.stamina < 6) return err('needStamina');
  (Object.entries(r.from) as [keyof typeof m, number][]).forEach(([k, v]) => { m[k] -= v; });
  (Object.entries(r.to) as [keyof typeof m, number][]).forEach(([k, v]) => { m[k] += v + (k === 'charcoal' ? partyPerk(s)('charcoal_bonus') : 0); });
  s.hero.stamina -= 6;
  grantSkillXp(s, 'smithing', 12);
  return null;
}
/** Trade goods become forge stock at the anvil. */
export function stockForge(s: CampaignState): Result {
  const pull = (id: string, key: keyof CampaignState['smithingMaterials']): number => { const n = countOf(s.inventory, id); if (n) { s.inventory = removeItem(s.inventory, id, n); s.smithingMaterials[key] += n; } return n; };
  return pull('good_iron_ore', 'ore') + pull('good_charcoal', 'charcoal') + pull('good_timber', 'oak') + pull('mat_crude_iron', 'crude') + pull('mat_iron', 'iron') + pull('mat_steel', 'steel') + pull('mat_fine_steel', 'fine_steel') + pull('mat_solmar_steel', 'solmar') ? null : err('noForgeGoods');
}
/** `size` stretches the blade: 0.85 short and quick, 1.15 long and heavy. */
export interface Design { blade: string; guard: string; grip: string; pommel: string; size?: number }
export interface ForgePreview { damage: number; reach: number; speed: number; handling: number; weight: number; value: number; tier: number; difficulty: number; cost: Record<'iron' | 'steel' | 'fine_steel' | 'solmar' | 'oak' | 'charcoal', number> }
export function forgePreview(s: CampaignState, d: Design): ForgePreview {
  const parts = [d.blade, d.guard, d.grip, d.pommel].map((id) => SMITHING_PARTS.find((p) => p.id === id)!);
  const z = clamp(d.size ?? 1, 0.85, 1.15);
  // Length and weight follow the blade; a longer edge hits harder but turns slower
  const mul = { damage: 1 + (z - 1) * 0.6, reach: z, speed: 1 - (z - 1) * 0.7, handling: 1 - (z - 1) * 0.9, weight: z * z };
  const add = (k: 'damage' | 'reach' | 'speed' | 'handling' | 'weight'): number => parts.reduce((v, p) => v + p[k] * (p.slot === 'blade' ? mul[k] : 1), 0);
  const cost = { iron: 0, steel: 0, fine_steel: 0, solmar: 0, oak: 0, charcoal: 0 };
  parts.forEach((p) => { (Object.keys(cost) as (keyof typeof cost)[]).forEach((k) => { cost[k] += (p.cost as Partial<typeof cost>)[k] ?? 0; }); });
  // The Twin-Sun blade is drawn from one bar of Arsantara steel
  if (d.blade === 'bl_sunsplit_t5') cost.solmar += 1;
  if (z > 1.08) cost.charcoal += 1;
  const tier = Math.round(parts.reduce((v, p) => v + p.tier * (p.slot === 'blade' ? 2 : 1), 0) / 5);
  const damage = Math.round(add('damage') * (1 + partyPerk(s)('forge_dmg')));
  return { damage, reach: Math.round(add('reach')), speed: Math.round(add('speed')), handling: Math.round(add('handling')), weight: Math.round(add('weight') * 10) / 10, value: Math.round(damage * damage * (0.45 + tier * 0.12)), tier, difficulty: Math.round(tier * 26 + parts.reduce((v, p) => v + p.tier, 0) * 2), cost };
}
export function forge(s: CampaignState, d: Design, name: string, order?: SmithingOrder): { result: Result; item?: ItemDef } {
  const p = forgePreview(s, d);
  if ([d.blade, d.guard, d.grip, d.pommel].some((id) => !s.unlockedSmithParts.includes(id))) return { result: err('partLocked') };
  if ((Object.keys(p.cost) as (keyof typeof p.cost)[]).some((k) => s.smithingMaterials[k] < p.cost[k])) return { result: err('needMaterials') };
  if (s.hero.stamina < 25) return { result: err('needStamina') };
  (Object.keys(p.cost) as (keyof typeof p.cost)[]).forEach((k) => { s.smithingMaterials[k] -= p.cost[k]; });
  s.hero.stamina -= 25;
  const over = s.hero.skills.smithing.level - p.difficulty;
  const luck = roll(s) + over * 0.006 + partyPerk(s)('masterwork');
  const quality: ItemDef['quality'] = luck > 1.25 ? 'legendary' : luck > 0.95 ? 'lordly' : luck > 0.6 ? 'fine' : luck > 0.15 ? 'plain' : 'rusty';
  const mul = { rusty: 0.85, plain: 1, fine: 1.05, lordly: 1.1, legendary: 1.16 }[quality];
  const item: ItemDef = {
    id: `forged_${newUid()}`, name: name.trim() || 'Solmar', category: 'weapon', weaponKind: p.reach > 118 ? 'sword_2h' : 'sword_1h', damageType: 'cut', damage: Math.round(p.damage * mul), reach: p.reach, speed: Math.round(p.speed * (0.9 + mul * 0.1)), handling: p.handling, weight: p.weight,
    value: Math.round(p.value * mul * mul), tier: Math.max(1, Math.min(6, p.tier)), quality, culture: s.hero.culture, customHeirloom: true, civilianAllowed: p.reach <= 118, bonusVsShield: 1, twoHandedOnly: p.reach > 118,
  };
  grantSkillXp(s, 'smithing', 40 + p.difficulty * 0.8);
  if (order && !order.completed) {
    const o = s.smithingOrders.find((x) => x.id === order.id)!;
    const score = (item.damage! / o.targetDamage + item.reach! / o.targetReach + (item.handling ?? 80) / o.targetHandling) / 3;
    o.completed = true;
    const pay = Math.round(o.rewardDenar * clamp(score, 0.3, 1.15) * 0.5);
    s.hero.gold += pay;
    log(s, 'log.order', { n: pay });
    return { result: { k: 'ok.order', p: { n: pay } }, item };
  }
  s.customItems[item.id] = item;
  s.inventory = addItem(s.inventory, item.id, 1, item);
  return { result: { k: 'ok.forged', p: { item: item.name, q: `@quality.${quality}` } }, item };
}

/** Patrons change with the week: nobles and captains of the realms, each with a blade in mind. */
export function freshOrders(s: CampaignState): SmithingOrder[] {
  const lords = s.heroes.filter((h) => !h.fallen && ['lord', 'lady', 'ruler'].includes(h.role) && !hostileTo(s, h.kingdom ?? undefined));
  const skill = s.hero.skills.smithing.level;
  return [0, 1, 2].map((i) => {
    const h = lords[Math.floor(roll(s) * lords.length)];
    const difficulty = Math.round(clamp(skill + 10 + i * 30 + roll(s) * 15, 25, 260));
    const grade = difficulty / 40;
    return { id: `ord_${Math.floor(roll(s) * 1e9)}`, clientName: h?.name ?? s.clanName, weaponType: 'sword', targetDamage: Math.round(28 + grade * 7), targetReach: Math.round(90 + roll(s) * 28), targetHandling: Math.round(78 + grade * 4), difficulty, rewardDenar: Math.round((700 + difficulty * 24) / 10) * 10, completed: false };
  });
}

// ---- Arena ---------------------------------------------------------------------------------

export function arenaSetup(s: CampaignState | null, round: number, settlementId?: string): ActiveBattleSetup {
  const f = s ? townById(s, settlementId) : undefined;
  const c = f?.originalCulture ?? 'aurelia';
  const foes: [string, number][] = round === 0 ? [[`${c}_t1`, 1]] : round === 1 ? [[`${c}_t2_foot`, 2], [`${c}_t2_shot`, 1]] : round === 2 ? [[`${c}_t3_shield`, 1], [`${c}_t3_shock`, 1]] : round === 3 ? [[`${c}_t4_shield`, 1]] : [[`${c}_t5_shock`, 1]];
  const mates: [string, number][] = round === 1 ? [[`${c}_t2_foot`, 2]] : round === 2 ? [[`${c}_t3_shield`, 1]] : [];
  return { type: 'arena', title: { k: round === 0 ? 'battle.practice' : 'battle.arena', p: { n: round } }, enemyName: '', enemyKingdom: 'bandit', playerTroops: mates.map(([troopId, count]) => ({ troopId, count, wounded: 0 })), enemyTroops: foes.map(([troopId, count]) => ({ troopId, count, wounded: 0 })), biome: 'meadow', arenaRound: round, settlementId, crowd: true };
}
/** Bookmakers pay by the hero's honest strength against that round's field. */
export function arenaOdds(myPower: number, round: number): number {
  const foe = [23, 60, 140, 130, 190][round] ?? 200;
  const p = clamp(myPower / (myPower + foe * 0.6), 0.12, 0.92);
  return Math.round((1 / p) * 0.92 * 100) / 100;
}
export const canTournament = (s: CampaignState, id: string): boolean => absDay(s.clock) - (s.tournaments[id] ?? -99) >= 7;

// ---- Tournament honours --------------------------------------------------------------------

/** The prize on the table: a blade, helm or horse of the people who host the games, new every week. */
export function prizeOf(s: CampaignState, f: SettlementDef): string {
  const pool = Object.values(ITEMS).filter((x) => x.culture === f.originalCulture && (x.tier === 5 || x.tier === 6) && ['weapon', 'armor', 'mount', 'shield'].includes(x.category)).map((x) => x.id).sort();
  const week = Math.floor(absDay(s.clock) / 7);
  const seed = f.id.split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, week * 97 + 11);
  return pool[seed % Math.max(1, pool.length)] ?? 'spathion_fine';
}
/** Crowns the hero: purse, prize, renown and a line in the realm's memory. */
export function winTournament(s: CampaignState, pot: number): string {
  const f = townById(s, s.currentSettlementId)!;
  const prize = prizeOf(s, f);
  s.hero.gold += pot;
  s.inventory = addItem(s.inventory, prize, 1, ITEMS[prize]);
  s.champions = { ...s.champions, [s.hero.name]: (s.champions?.[s.hero.name] ?? 0) + 1 };
  gainRenown(s, 12);
  grantHeroXp(s, 180);
  chronicle(s, 'tournament', 'log.champion', { who: s.hero.name, place: f.name }, true);
  return prize;
}
/** Once a week games are held somewhere without the hero, and somebody's name goes up on the board. */
export function awayGames(s: CampaignState): void {
  const towns = s.settlements.filter((f) => (f.type === 'town' || f.type === 'port') && f.id !== s.currentSettlementId);
  const f = towns[Math.floor(roll(s) * towns.length)];
  const lords = s.heroes.filter((h) => h.role !== 'notable' && h.kingdom === f.ownerKingdom && !h.captiveOf && !h.fallen && h.age >= 18);
  if (!f || !lords.length) return;
  const h = lords[Math.floor(roll(s) * lords.length)];
  s.champions = { ...s.champions, [h.name]: (s.champions?.[h.name] ?? 0) + 1 };
  chronicle(s, 'tournament', 'log.champion', { who: h.name, place: f.name });
}
