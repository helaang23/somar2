import { ITEMS } from '../data/items';
import { relicName } from '../data/nameGenerator';
import { TROOPS } from '../data/troops';
import type { CampaignState, MapParty, QuestDef, SettlementDef } from '../data/types';
import { walkable } from '../data/naval';
import { countOf, removeItem } from './economy';
import { addMorale, chronicle, clamp, changeRelation, clanTier, gainRenown, grantSkillXp, log, roll, side, townById } from './gameState';
import { err, type Result } from './kingdom';
import { banditParty, caravanParty } from './setup';

const pick = <T,>(s: CampaignState, a: T[]): T => a[Math.floor(roll(s) * a.length) % a.length];
const far = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);
type Kind = QuestDef['type'];
/** Who asks for what: villages fear poachers and bandits, towns need goods moved and people seen. */
const WANTS: Record<string, [Kind, number][]> = {
  village: [['hideout', 3], ['poachers', 3], ['delivery', 2], ['train', 2], ['dispute', 2], ['captives', 1]],
  town: [['delivery', 3], ['escort', 3], ['diplomacy', 2], ['captives', 2], ['dispute', 1], ['ambush', 1], ['hideout', 1]],
};
/** Open ground some way off, for a party that must be found or met on the road. */
function spot(s: CampaignState, from: { x: number; z: number }, r: number): { x: number; z: number } {
  for (let i = 0; i < 30; i++) {
    const a = roll(s) * Math.PI * 2;
    const p = { x: from.x + Math.sin(a) * r, z: from.z + Math.cos(a) * r };
    if (walkable(p.x, p.z)) return p;
  }
  return { x: from.x + 3, z: from.z + 3 };
}

/** A notable's current worry; the same person keeps the same offer until it is taken. */
export function offerQuest(s: CampaignState, giverId: string, settlementId: string): QuestDef | null {
  const f = townById(s, settlementId);
  const n = f?.notables.find((x) => x.id === giverId);
  if (!f || !n || s.quests.some((q) => q.giverId === giverId && !q.completed && !q.failed && q.accepted)) return null;
  const old = s.quests.find((q) => q.giverId === giverId && !q.accepted && !q.failed && !q.completed);
  if (old) return old;
  if (s.quests.some((q) => q.giverId === giverId && q.completed && q.daysLeft > 0)) return null;
  const tier = clanTier(s);
  const pool = WANTS[f.type === 'village' ? 'village' : 'town'].filter(([k]) => k !== 'ambush' || (s.kingdoms.find((k2) => k2.id === f.ownerKingdom)?.atWarWith.length ?? 0) > 0);
  let r = roll(s) * pool.reduce((v, x) => v + x[1], 0);
  const type = pool.find((x) => (r -= x[1]) < 0)?.[0] ?? 'hideout';
  const base = { id: `qst_${Math.floor(roll(s) * 1e9)}`, giverId, giverName: n.name, settlementId, progress: 0, completed: false, rewardInfluence: 0, type };
  const text = (k: string, p: NonNullable<QuestDef['title']['p']>): Pick<QuestDef, 'title' | 'description'> => ({ title: { k: `quest.${k}.t`, p }, description: { k: `quest.${k}.d`, p } });
  let q: QuestDef;
  if (type === 'hideout') {
    const goal = 1 + Math.floor(roll(s) * 2) + (tier > 1 ? 1 : 0);
    q = { ...base, ...text('hideout', { n: goal, place: f.name }), goal, rewardDenar: 110 * goal + tier * 60, rewardRenown: 3 + goal, daysLeft: 20 };
  } else if (type === 'delivery') {
    const good = pick(s, ['good_grain', 'good_wool', 'good_hides', 'good_timber', 'good_olives', 'good_fish', 'good_pottery', 'good_tools', 'good_linen'].filter((g) => ITEMS[g] && !f.localGoods.includes(g)));
    const goal = Math.max(2, Math.round((3 + Math.floor(roll(s) * 4) + tier) * Math.min(1, 60 / ITEMS[good].value)));
    q = { ...base, ...text('delivery', { n: goal, item: `@item.${good}`, place: f.name }), goal, targetItemId: good, rewardDenar: Math.round(ITEMS[good].value * goal * 1.9), rewardRenown: 2, daysLeft: 16 };
  } else if (type === 'poachers') {
    q = { ...base, ...text('poachers', { place: f.name }), goal: 1, targetSettlementId: f.id, rewardDenar: 160 + tier * 70, rewardRenown: 4, daysLeft: 14 };
  } else if (type === 'ambush') {
    const foe = pick(s, s.kingdoms.find((k) => k.id === f.ownerKingdom)!.atWarWith);
    q = { ...base, ...text('ambush', { realm: `@kingdom.${foe}` }), goal: 1, targetItemId: foe, rewardDenar: 520 + tier * 120, rewardRenown: 5, daysLeft: 26 };
  } else if (type === 'train') {
    const goal = 4 + tier * 2;
    q = { ...base, ...text('train', { n: goal, place: f.name }), goal, rewardDenar: 120 * goal, rewardRenown: 4, daysLeft: 30 };
  } else if (type === 'captives') {
    const goal = 4 + tier * 2 + Math.floor(roll(s) * 3);
    q = { ...base, ...text('captives', { n: goal, place: f.name }), goal, rewardDenar: 55 * goal, rewardRenown: 4, daysLeft: 22 };
  } else {
    // Letters and wagons go further; quarrels are between neighbours
    const near = type === 'dispute';
    const t = s.settlements.filter((x) => x.id !== f.id && (near ? x.type === 'village' : x.type !== 'village' && x.type !== 'castle') && x.notables.length).sort((a, b) => far(a, f) - far(b, f)).slice(0, near ? 4 : 9);
    const to = pick(s, t);
    const d = far(to, f);
    const k = type === 'diplomacy' ? 'letter' : type;
    q = { ...base, ...text(k, { place: to.name, from: f.name }), goal: 1, targetSettlementId: to.id, targetX: to.x, targetZ: to.z, rewardDenar: Math.round((type === 'escort' ? 260 : type === 'dispute' ? 140 : 160) + d * (type === 'escort' ? 5 : 2)), rewardRenown: type === 'dispute' ? 5 : 3, daysLeft: 16 + Math.round(d / 8) };
  }
  s.quests.push(q);
  return q;
}
export function acceptQuest(s: CampaignState, id: string): void {
  const q = s.quests.find((x) => x.id === id);
  if (!q) return;
  q.accepted = true;
  const f = townById(s, q.settlementId)!;
  if (q.type === 'poachers') {
    const p = spot(s, f, 9);
    const b = banditParty('bnd_liar', q.id, p.x, p.z, 7 + clanTier(s) * 3);
    s.mapParties.push({ ...b, id: `quest_${q.id}`, name: '@party.poachers', wealth: 90 });
    Object.assign(q, { partyId: `quest_${q.id}`, targetX: p.x, targetZ: p.z });
  } else if (q.type === 'escort') {
    const to = townById(s, q.targetSettlementId)!;
    s.mapParties.push({ ...caravanParty(f, to.id), id: `quest_${q.id}`, name: '@party.escort', goal: 'escort', wealth: 0 });
    q.partyId = `quest_${q.id}`;
    // Word of a rich wagon travels ahead of it
    const mid = { x: (f.x + to.x) / 2, z: (f.z + to.z) / 2 };
    const a = walkable(mid.x, mid.z) ? mid : spot(s, mid, 8);
    s.mapParties.push({ ...banditParty('bnd_karavan', `${q.id}_a`, a.x, a.z, 10 + clanTier(s) * 5), id: `quest_${q.id}_foe`, name: '@party.waylayers' });
  }
  log(s, 'log.questTaken', { quest: `@${q.title.k}`, ...q.title.p });
}
const trained = (s: CampaignState): number => s.troops.reduce((v, t) => v + ((TROOPS[t.troopId]?.tier ?? 0) >= 3 && !TROOPS[t.troopId].mounted ? t.count - t.wounded : 0), 0);
/** What the hero has in hand towards a task that is paid in goods or people. */
export function questHave(s: CampaignState, q: QuestDef): number {
  if (q.type === 'delivery') return countOf(s.inventory, q.targetItemId!);
  if (q.type === 'train') return trained(s);
  if (q.type === 'captives') return s.captives.reduce((v, c) => v + (TROOPS[c.troopId]?.branch === 'bandit' ? c.count : 0), 0);
  return q.progress;
}
export const questReady = (s: CampaignState, q: QuestDef): boolean => (['delivery', 'train', 'captives'].includes(q.type) ? questHave(s, q) >= q.goal : !!q.ready);
export function finishQuest(s: CampaignState, id: string): Result {
  const q = s.quests.find((x) => x.id === id);
  if (!q || !q.accepted || q.completed) return err('noQuest');
  if (!questReady(s, q)) return err('questOpen');
  let left = q.goal;
  if (q.type === 'delivery') s.inventory = removeItem(s.inventory, q.targetItemId!, q.goal);
  if (q.type === 'train') {
    // The cheapest trained men stay behind to hold the village
    [...s.troops].filter((t) => TROOPS[t.troopId].tier >= 3 && !TROOPS[t.troopId].mounted).sort((a, b) => TROOPS[a.troopId].tier - TROOPS[b.troopId].tier).forEach((t) => { const n = Math.min(left, t.count - t.wounded); t.count -= n; left -= n; });
    s.troops = s.troops.filter((t) => t.count > 0);
    const f = townById(s, q.settlementId);
    if (f) f.militia += q.goal;
    grantSkillXp(s, 'leadership', 60);
  }
  if (q.type === 'captives') {
    s.captives.forEach((c) => { if (TROOPS[c.troopId]?.branch !== 'bandit') return; const n = Math.min(left, c.count); c.count -= n; left -= n; });
    s.captives = s.captives.filter((c) => c.count > 0);
  }
  q.completed = true;
  q.progress = q.goal;
  q.daysLeft = 8;
  s.hero.gold += q.rewardDenar;
  gainRenown(s, q.rewardRenown);
  s.hero.influence += q.rewardInfluence;
  changeRelation(s, q.giverId, 8);
  grantSkillXp(s, 'charm', 40);
  addMorale(s, 'why.quest', 3, 3);
  log(s, 'log.questDone', { quest: `@${q.title.k}`, ...q.title.p });
  return null;
}
const open = (q: QuestDef): boolean => !!q.accepted && !q.completed && !q.failed;
function fail(s: CampaignState, q: QuestDef): void {
  q.failed = true;
  changeRelation(s, q.giverId, -6);
  log(s, 'log.questFailed', { quest: `@${q.title.k}`, ...q.title.p });
  s.mapParties = s.mapParties.filter((p) => p.id !== q.partyId && p.id !== `${q.partyId}_foe`);
}
export const settleChance = (s: CampaignState): number => clamp(0.45 + s.hero.skills.charm.level * 0.004 + s.hero.skills.steward.level * 0.002 + s.hero.traits.honor * 0.08, 0.2, 0.95);
/** Letters are handed over, wagons delivered and quarrels heard simply by arriving. */
export function arriveQuests(s: CampaignState, settlementId: string): void {
  s.quests.forEach((q) => {
    if (!open(q) || q.ready || q.targetSettlementId !== settlementId) return;
    if (q.type === 'diplomacy') { q.ready = true; q.progress = 1; log(s, 'log.letter'); }
    if (q.type === 'escort') {
      const p = s.mapParties.find((x) => x.id === q.partyId);
      if (!p || far(p, { x: s.partyX, z: s.partyZ }) > 9) { log(s, 'log.escortBehind'); return; }
      q.ready = true; q.progress = 1;
      s.mapParties = s.mapParties.filter((x) => x !== p);
      grantSkillXp(s, 'scouting', 60);
      log(s, 'log.escorted', { place: townById(s, settlementId)!.name });
    }
    if (q.type === 'dispute') {
      if (roll(s) < settleChance(s)) { q.ready = true; q.progress = 1; grantSkillXp(s, 'charm', 60); log(s, 'log.settled', { place: townById(s, settlementId)!.name }); }
      else { log(s, 'log.unsettled', { place: townById(s, settlementId)!.name }); fail(s, q); }
    }
  });
}
/** A victory may be somebody's errand. */
export function battleQuests(s: CampaignState, foe: MapParty | undefined): void {
  if (!foe) return;
  s.quests.forEach((q) => {
    if (!open(q)) return;
    const hit = (q.type === 'hideout' && (foe.kind === 'bandit' || foe.kind === 'naval_raider')) || (q.type === 'poachers' && foe.id === q.partyId) || (q.type === 'ambush' && ['caravan', 'villager'].includes(foe.kind) && foe.kingdom === q.targetItemId);
    if (!hit) return;
    q.progress = Math.min(q.goal, q.progress + 1);
    if (q.progress >= q.goal) q.ready = true;
  });
}
export function questDay(s: CampaignState): void {
  s.quests.forEach((q) => {
    if (q.completed) { q.daysLeft = Math.max(0, q.daysLeft - 1); return; }
    if (q.failed) return;
    q.daysLeft--;
    if (!q.accepted) return;
    if (q.type === 'escort' && !q.ready && !s.mapParties.some((p) => p.id === q.partyId)) fail(s, q);
    // Another band may have dealt with the poachers; the village thanks whoever asks
    else if (q.type === 'poachers' && !q.ready && !s.mapParties.some((p) => p.id === q.partyId)) q.ready = true;
    else if (q.daysLeft <= 0) fail(s, q);
  });
  s.quests = s.quests.filter((q) => (q.accepted ? true : q.daysLeft > 0)).slice(-40);
}

// ---- Things of legend ----------------------------------------------------------------------

/** A named piece changes hands: said aloud wherever fighters gather. */
export function seedRelics(s: CampaignState): void {
  s.relics = [];
  s.kingdoms.forEach((k, i) => {
    const pool = Object.values(ITEMS).filter((x) => x.tier === 6 && x.category === 'weapon' && x.culture === k.culture);
    const base = pool[Math.floor(roll(s) * pool.length)];
    const lead = s.heroes.find((h) => h.kingdom === k.id && h.role === 'ruler');
    if (!base || !lead) return;
    const id = `relic_${i}`;
    const name = relicName(k.culture, () => roll(s));
    s.customItems[id] = { ...base, id, name, quality: 'legendary', value: Math.round(base.value * 1.8), damage: Math.round((base.damage ?? 60) * 1.06) };
    s.relics!.push({ id, name, itemId: id, culture: k.culture, holder: lead.name, day: 0 });
  });
}
/** A captured lord's named blade goes to whoever took him. */
export function relicsOf(s: CampaignState, from: string, to: string): string[] {
  return (s.relics ?? []).filter((r) => r.holder === from).map((r) => { relicTaken(s, r.itemId, to); return r.itemId; });
}
export function relicTaken(s: CampaignState, itemId: string, holder: string): void {
  const r = s.relics?.find((x) => x.itemId === itemId);
  if (!r || r.holder === holder) return;
  r.holder = holder;
  chronicle(s, 'capture', 'log.relic', { name: r.name, by: holder }, holder === s.hero.name);
}
export const questTargets = (s: CampaignState): { x: number; z: number; q: QuestDef }[] => s.quests.filter((q) => open(q)).flatMap((q) => {
  const p = q.partyId ? s.mapParties.find((x) => x.id === q.partyId) : undefined;
  const f = townById(s, q.ready ? q.settlementId : q.targetSettlementId ?? q.settlementId);
  const at = !q.ready && p && q.type === 'poachers' ? p : (f as SettlementDef | undefined);
  return at ? [{ x: at.x, z: at.z, q }] : [];
});
export const questSide = side;
