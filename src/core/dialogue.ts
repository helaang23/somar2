import type { CampaignState, DialogueChoice, DialogueState, Expression, KingdomId, Msg, NpcHero, SettlementDef, TraitId } from '../data/types';
import { stackPower } from '../game/combatMath';
import { addCrime, companionCost, hireCompanion } from './actions';
import { partyLabel, partyPower } from './battleOutcome';
import { absDay, absHour } from './clock';
import { RELATION_FOR_COURTSHIP, affinity, canCourt, clanLeaderOf, dowry, marry, spendTime } from './dynasty';
import { allegiance, changeRealm, changeRelation, clamp, clanTier, grantSkillXp, heroById, heroPerkOf, hostileTo, kingdomOf, log, roll, townById } from './gameState';
import { callToArmy, err, inviteCost, leaveService, signMercenary, swearFealty } from './kingdom';
import { exonym } from '../data/nameGenerator';
import { acceptQuest, finishQuest, offerQuest, questReady } from './quests';

export type DialogueEffect = 'close' | 'battle' | 'recruit' | 'market' | 'duel' | 'leaveParty' | null;
export interface DialogueStep { dialogue: DialogueState | null; effect: DialogueEffect; toast?: Msg }

const m = (k: string, p?: Msg['p']): Msg => ({ k, p });
const pick = (id: string, label: Msg, extra: Partial<DialogueChoice> = {}): DialogueChoice => ({ id, label, ...extra });
const goldHint = (n: number): Msg => m('dlg.hint.gold', { n });

/** Lines vary by person so two headmen never open with the same words. */
const variant = (h: NpcHero, n: number): number => (h.seed % n) + 1;
const nobleish = (h: NpcHero): boolean => ['lord', 'lady', 'ruler'].includes(h.role);

export function peopleOf(s: CampaignState, f: SettlementDef): NpcHero[] {
  if (f.type === 'village') return [];
  const home = kingdomOf(s, f.ownerKingdom)?.homeSettlementId === f.id;
  return s.heroes.filter((h) => {
    if (h.fallen || h.captiveOf || !nobleish(h) || h.kingdom !== f.ownerKingdom || h.id === s.hero.spouseId) return false;
    const c = s.nobleClans.find((x) => x.id === h.clanId);
    const here = c ? (c.fiefIds.length ? c.fiefIds.includes(f.id) : home) : false;
    if (!here) return false;
    const party = s.mapParties.find((p) => p.heroId === h.id);
    return !party || Math.hypot(party.x - f.x, party.z - f.z) < 12;
  });
}
export function whereIs(s: CampaignState, h: NpcHero): Msg {
  if (h.fallen) return m('where.fallen');
  if (h.captiveOf === 'player') return m('where.yourCaptive');
  const party = s.mapParties.find((p) => p.heroId === h.id && p.kind === 'lord');
  const near = (x: number, z: number): SettlementDef => s.settlements.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b));
  if (party) return m('where.riding', { place: near(party.x, party.z).name });
  const f = s.settlements.find((x) => x.notables.some((n) => n.id === h.id)) ?? s.settlements.find((x) => x.ownerClanId === h.clanId) ?? townById(s, kingdomOf(s, h.kingdom)?.homeSettlementId);
  return f ? m('where.at', { place: f.name }) : m('where.wandering');
}

function hub(s: CampaignState, h: NpcHero, d: Pick<DialogueState, 'partyId' | 'settlementId'>): DialogueChoice[] {
  const out: DialogueChoice[] = [];
  const party = s.mapParties.find((p) => p.id === d.partyId);
  if (h.id === s.hero.spouseId) return [pick('spouse', m('dlg.c.spouse'), { hint: goldHint(40), tone: 'good' }), pick('rumor', m('dlg.c.rumor')), pick('bye', m('dlg.c.bye'))];
  if (h.role === 'companion') {
    const c = s.companions.find((x) => x.id === h.id);
    if (c && !c.recruited) out.push(pick('hire', m('dlg.c.hire'), { hint: goldHint(companionCost(s, h.id)), tone: 'gold' }));
    out.push(pick('story', m('dlg.c.story')), pick('rumor', m('dlg.c.rumor')), pick('bye', m('dlg.c.bye')));
    return out;
  }
  if (h.role === 'notable') {
    const mine = s.quests.find((q) => q.giverId === h.id && q.accepted && !q.completed && !q.failed);
    if (mine) out.push(pick('report', m('dlg.c.report'), { disabled: !questReady(s, mine), hint: m('dlg.hint.progress', { a: mine.progress, b: mine.goal }), tone: 'good' }));
    else out.push(pick('quest', m('dlg.c.quest')));
    out.push(pick('recruit', m('dlg.c.recruit')), pick('trade', m('dlg.c.trade')));
  }
  if (nobleish(h) && h.kingdom) {
    const k = h.kingdom;
    if (s.service.kind === 'none') {
      out.push(pick('merc', m('dlg.c.merc'), { hint: m('dlg.hint.tier', { a: clanTier(s), b: 1 }) }));
      if (h.role === 'ruler') out.push(pick('vassal', m('dlg.c.vassal'), { hint: m('dlg.hint.tier', { a: clanTier(s), b: 2 }), tone: 'gold' }));
    } else if (s.service.kind === 'mercenary' && s.service.kingdom === k && h.role === 'ruler') out.push(pick('vassal', m('dlg.c.vassal'), { hint: m('dlg.hint.tier', { a: clanTier(s), b: 2 }), tone: 'gold' }));
    if (s.service.kingdom === k && s.service.kind !== 'ruler' && h.role === 'ruler') out.push(pick('quit', m('dlg.c.quit'), { tone: 'bad' }));
    if (party && allegiance(s) === k && (s.service.kind === 'vassal' || s.service.kind === 'ruler') && !party.armyId) out.push(pick('army', m('dlg.c.army'), { hint: m('dlg.hint.influence', { n: inviteCost(s, party.id) }) }));
    // The head of a house hears suits for its members
    s.heroes.filter((x) => x.clanId === h.clanId && x.id !== h.id && canCourt(s, x) && x.romance >= 60).slice(0, 2).forEach((x) => out.push(pick(`hand:${x.id}`, m('dlg.c.hand', { name: x.name }), { hint: goldHint(dowry(s, x)), tone: 'gold' })));
  }
  if (canCourt(s, h)) {
    if (h.romance >= 60 && !clanLeaderOf(s, h)) out.push(pick(`hand:${h.id}`, m('dlg.c.wed'), { hint: goldHint(dowry(s, h)), tone: 'gold' }));
    else out.push(pick('court', m('dlg.c.court'), { hint: h.romance >= 60 ? m('dlg.hint.approval') : m('dlg.hint.court', { a: clanTier(s), b: h.relation }), tone: 'gold' }));
  }
  if (nobleish(h) || h.role === 'notable') out.push(pick('gift', m('dlg.c.gift'), { hint: goldHint(100) }));
  out.push(pick('rumor', m('dlg.c.rumor')));
  if ((nobleish(h) || h.role === 'bandit') && h.age < 62) out.push(pick('duel', m('dlg.c.duel'), { tone: 'bad' }));
  if (party && party.kind === 'lord' && !hostileTo(s, party.kingdom)) out.push(pick('attack', m('dlg.c.attackNeutral'), { tone: 'bad' }));
  out.push(pick('bye', m('dlg.c.bye')));
  return out;
}
function hostileHub(s: CampaignState, d: Pick<DialogueState, 'partyId'>, forced: boolean): DialogueChoice[] {
  const p = s.mapParties.find((x) => x.id === d.partyId)!;
  const r = partyPower(s) / Math.max(1, stackPower(p.troops));
  const out = [pick('fight', m('dlg.c.fight'), { tone: 'bad' })];
  out.push(pick('demand', m('dlg.c.demand'), { hint: m('dlg.hint.chance', { n: Math.round(surrenderChance(r) * 100) }) }));
  if (p.kind === 'caravan') return [pick('rob', m('dlg.c.rob'), { tone: 'bad' }), pick('bye', m('dlg.c.bye'))];
  if (forced || r < 1) out.push(pick('toll', m('dlg.c.toll'), { hint: goldHint(tollFor(s, p.size)), tone: 'gold' }));
  if (p.kind !== 'lord' && s.hero.skills.roguery.level >= 25) out.push(pick('talkdown', m('dlg.c.talkdown'), { hint: m('dlg.hint.chance', { n: Math.round(clamp(0.15 + s.hero.skills.roguery.level * 0.005, 0, 0.8) * 100) }) }));
  if (!forced) out.push(pick('withdraw', m('dlg.c.withdraw')));
  return out;
}
const surrenderChance = (r: number): number => clamp((r - 1.6) * 0.3, 0, 0.9);
export const tollFor = (s: CampaignState, size: number): number => Math.max(15, Math.min(Math.round(s.hero.gold * 0.3) + 10, size * 14));

function greeting(s: CampaignState, h: NpcHero): { speech: Msg; expression: Expression; mood: DialogueState['mood'] } {
  const p = { hero: s.hero.name, name: h.name, realm: h.kingdom ? `@kingdom.${h.kingdom}` : '' };
  if (h.id === s.hero.spouseId) return { speech: m(`dlg.greet.spouse${variant(h, 2)}`, p), expression: 'smile', mood: 'court' };
  const warm = h.relation >= 20;
  const cold = h.relation <= -10;
  const kind = h.role === 'companion' ? 'companion' : h.role === 'notable' ? 'notable' : h.role === 'ruler' ? 'ruler' : 'lord';
  return { speech: m(`dlg.greet.${kind}.${warm ? 'warm' : cold ? 'cold' : `plain${variant(h, 2)}`}`, p), expression: warm ? 'smile' : cold ? 'suspicious' : h.traits.mercy < 0 ? 'stern' : 'neutral', mood: h.role === 'notable' || h.role === 'companion' ? 'peace' : 'court' };
}

export function openDialogue(s: CampaignState, heroId: string, ctx: { partyId?: string; settlementId?: string; forced?: boolean } = {}): DialogueState | null {
  const h = heroById(s, heroId);
  if (!h) return null;
  const p = s.mapParties.find((x) => x.id === ctx.partyId);
  const hostile = !!p && (p.kind === 'bandit' || p.kind === 'naval_raider' || hostileTo(s, p.kingdom) || !!ctx.forced);
  if (p && (hostile || p.kind === 'caravan')) {
    const kind = p.kind === 'caravan' ? 'caravan' : p.kind === 'lord' ? 'enemyLord' : 'bandit';
    return { heroId, node: 'hostile', partyId: p.id, speech: m(`dlg.greet.${kind}${variant(h, 2)}`, { hero: s.hero.name, name: h.name }), expression: p.kind === 'caravan' ? 'neutral' : 'angry', mood: p.kind === 'caravan' ? 'peace' : 'hostile', choices: hostileHub(s, { partyId: p.id }, !!ctx.forced) };
  }
  const g = greeting(s, h);
  return { heroId, node: 'hub', partyId: ctx.partyId, settlementId: ctx.settlementId, ...g, choices: hub(s, h, ctx) };
}

// ---- Persuasion ----------------------------------------------------------------------------

export const PIPS = 4;
function persuasionOptions(s: CampaignState, h: NpcHero, hard: number): NonNullable<DialogueState['persuasion']>['options'] {
  const traits: TraitId[] = ['honor', 'mercy', 'valor', 'generosity', 'calculating'];
  const start = Math.floor(roll(s) * 5);
  const two = [traits[start], traits[(start + 2) % 5]];
  const base = 0.38 + s.hero.skills.charm.level * 0.0028 + h.relation * 0.003 + heroPerkOf(s)('court_bonus') - hard;
  // What the listener values and what the speaker is known for both count
  return [{ trait: 'charm' as const, chance: clamp(base + 0.05, 0.08, 0.95), key: `persuade.charm${1 + Math.floor(roll(s) * 2)}` }, ...two.map((t) => ({ trait: t, chance: clamp(base + h.traits[t] * 0.16 + s.hero.traits[t] * 0.08, 0.08, 0.95), key: `persuade.${t}` }))];
}
function persuadeState(s: CampaignState, d: DialogueState, h: NpcHero, goal: string, speech: Msg, hard = 0): DialogueState {
  return { ...d, node: 'persuade', speech, expression: 'suspicious', choices: [pick('back', m('dlg.c.back'))], persuasion: { goal, pips: 0, tries: 3, options: persuasionOptions(s, h, hard) } };
}

export function rumor(s: CampaignState): Msg {
  const wars = s.kingdoms.flatMap((k) => k.atWarWith.filter((x) => k.id < x).map((x) => [k.id, x] as const));
  const siege = s.settlements.find((f) => f.siege);
  const r = roll(s);
  // Tavern talk calls the neighbours what the locals call them
  const here = townById(s, s.currentSettlementId)?.originalCulture ?? s.hero.culture;
  const folk = (k: KingdomId): string => { const c = s.kingdoms.find((x) => x.id === k)?.culture; return c && roll(s) < 0.6 ? `@${exonym(here, c)}` : `@kingdom.${k}`; };
  if (s.relics?.length && r > 0.9) { const x = s.relics[Math.floor(roll(s) * s.relics.length)]; return m('dlg.rumor.relic', { name: x.name, by: x.holder }); }
  if (siege && r < 0.4) return m('dlg.rumor.siege', { place: siege.name });
  if (wars.length && r < 0.6) { const w = wars[Math.floor(roll(s) * wars.length)]; return m('dlg.rumor.war', { a: folk(w[0]), b: folk(w[1]) }); }
  const lair = s.mapParties.filter((p) => p.factionId).sort((a, b) => Math.hypot(a.x - s.partyX, a.z - s.partyZ) - Math.hypot(b.x - s.partyX, b.z - s.partyZ))[0];
  if (lair && r < 0.8) { const f = s.settlements.reduce((a, b) => (Math.hypot(a.x - lair.x, a.z - lair.z) < Math.hypot(b.x - lair.x, b.z - lair.z) ? a : b)); return m('dlg.rumor.bandits', { who: partyLabel(lair), place: f.name, n: lair.size }); }
  const dear = s.settlements.filter((f) => f.type !== 'village' && !f.localGoods.includes('good_grain'))[0];
  return dear ? m('dlg.rumor.trade', { place: dear.name, item: '@item.good_grain' }) : m('dlg.rumor.quiet');
}

export function choose(s: CampaignState, d: DialogueState, id: string): DialogueStep {
  const h = heroById(s, d.heroId)!;
  const party = s.mapParties.find((p) => p.id === d.partyId);
  const name = { name: h.name, hero: s.hero.name };
  const say = (speech: Msg, expression: Expression = 'neutral', extra: Partial<DialogueState> = {}, toast?: Msg): DialogueStep => ({ dialogue: { ...d, node: 'hub', persuasion: undefined, speech, expression, choices: d.node === 'hostile' ? d.choices : hub(s, h, d), ...extra }, effect: null, toast });
  const end = (effect: DialogueEffect = 'close', toast?: Msg): DialogueStep => ({ dialogue: null, effect, toast });

  if (d.persuasion && /^p\d$/.test(id)) {
    const o = d.persuasion.options[Number(id[1])];
    const ok = roll(s) < o.chance;
    const crit = ok && roll(s) < 0.18;
    const pips = clamp(d.persuasion.pips + (crit ? 2 : ok ? 1 : 0), 0, PIPS);
    const tries = d.persuasion.tries - (ok ? 0 : 1);
    grantSkillXp(s, 'charm', ok ? 24 : 10);
    if (pips >= PIPS) return persuaded(s, d, h, d.persuasion.goal, say);
    if (tries <= 0) {
      h.persuadeAgain = absDay(s.clock) + 5;
      changeRelation(s, h.id, -2);
      return say(m('dlg.persuade.fail', name), 'stern');
    }
    return { dialogue: { ...d, speech: m(ok ? (crit ? 'dlg.persuade.crit' : 'dlg.persuade.good') : 'dlg.persuade.bad', name), expression: ok ? 'smile' : 'suspicious', persuasion: { ...d.persuasion, pips, tries, options: persuasionOptions(s, h, d.persuasion.goal === 'approval' ? 0.05 : 0) } }, effect: null };
  }
  const cooling = (h.persuadeAgain ?? 0) > absDay(s.clock);

  if (id.startsWith('hand:')) {
    const who = heroById(s, id.slice(5))!;
    if (h.id !== who.id && h.relation < 0) return cooling ? say(m('dlg.cooling', { n: h.persuadeAgain! - absDay(s.clock) }), 'stern') : { dialogue: persuadeState(s, d, h, `approval:${who.id}`, m('dlg.court.leaderDoubt', { name: who.name }), 0.05), effect: null };
    const r = marry(s, who);
    return r ? say(m('dlg.court.dowry', { name: who.name, n: dowry(s, who) }), 'stern', {}, r) : say(m('dlg.court.wed', { name: who.name, hero: s.hero.name }), 'smile', {}, m('ok.married', { name: who.name }));
  }
  switch (id) {
    case 'bye': return end(party ? 'leaveParty' : 'close');
    case 'back': return say(m('dlg.moreWords', name));
    case 'story': return say(m(`companion.bio.${h.id}`));
    case 'rumor': return say(rumor(s));
    case 'hire': { const r = hireCompanion(s, h.id); return r ? say(m('dlg.hire.no', name), 'suspicious', {}, r) : say(m('dlg.hire.yes', name), 'smile'); }
    case 'spouse': { const r = spendTime(s, h.id); return r ? say(m('dlg.spouse.poor'), 'neutral', {}, r) : say(m('dlg.spouse.time', name), 'smile'); }
    case 'recruit': return end('recruit');
    case 'trade': return end('market');
    case 'duel': return end('duel');
    case 'gift': {
      if (s.hero.gold < 100) return say(m('dlg.gift.poor'), 'neutral', {}, err('needGold', { n: 100 }));
      s.hero.gold -= 100;
      changeRelation(s, h.id, h.traits.calculating > 0 ? 4 : 3);
      return say(m('dlg.gift.thanks', name), 'smile');
    }
    case 'quest': {
      const q = d.settlementId ? offerQuest(s, h.id, d.settlementId) : null;
      return q ? { dialogue: { ...d, node: `quest:${q.id}`, speech: q.description, expression: 'neutral', choices: [pick('take', m('dlg.c.take'), { hint: m('dlg.hint.reward', { n: q.rewardDenar, r: q.rewardRenown, d: q.daysLeft }), tone: 'good' }), pick('back', m('dlg.c.refuse'))] }, effect: null } : say(m('dlg.quest.none', name));
    }
    case 'take': { acceptQuest(s, d.node.slice(6)); return say(m('dlg.quest.thanks', name), 'smile', { node: 'hub' }); }
    case 'report': { const q = s.quests.find((x) => x.giverId === h.id && x.accepted && !x.completed && !x.failed); const r = q ? finishQuest(s, q.id) : err('noQuest'); return r ? say(m('dlg.quest.notYet', name), 'neutral', {}, r) : say(m('dlg.quest.done', { ...name, n: q!.rewardDenar }), 'smile'); }
    case 'merc': { const r = signMercenary(s, h.kingdom!); return r ? say(m('dlg.merc.no', name), 'stern', {}, r) : say(m('dlg.merc.yes', { realm: `@kingdom.${h.kingdom}` }), 'smile'); }
    case 'vassal': {
      if (clanTier(s) < 2) return say(m('dlg.vassal.low', name), 'stern', {}, err('needTier', { n: 2 }));
      if (cooling) return say(m('dlg.cooling', { n: h.persuadeAgain! - absDay(s.clock) }), 'stern');
      return { dialogue: persuadeState(s, d, h, 'vassal', m('dlg.vassal.ask', name)), effect: null };
    }
    case 'quit': { const r = leaveService(s); return r ? say(m('dlg.moreWords', name), 'neutral', {}, r) : say(m('dlg.quit', name), 'angry'); }
    case 'army': { const r = callToArmy(s, d.partyId!); return r ? say(m('dlg.army.no', name), 'neutral', {}, r) : say(m('dlg.army.yes', name), 'smile'); }
    case 'court': {
      if (clanTier(s) < 1) return say(m('dlg.court.tier', name), 'neutral', {}, err('needTier', { n: 1 }));
      if (h.relation < RELATION_FOR_COURTSHIP) return say(m('dlg.court.relation', name), 'neutral', {}, err('needRelation', { n: RELATION_FOR_COURTSHIP }));
      if (h.romance >= 60) { const l = clanLeaderOf(s, h); return say(m('dlg.court.seeLeader', { name: l?.name ?? h.name }), 'smile'); }
      if (cooling) return say(m('dlg.cooling', { n: h.persuadeAgain! - absDay(s.clock) }), 'neutral');
      return { dialogue: persuadeState(s, d, h, 'court', m(affinity(s, h) > 0 ? 'dlg.court.openWarm' : 'dlg.court.open', name)), effect: null };
    }
    case 'fight': return end('battle');
    case 'rob': case 'attack': {
      if (party?.kingdom) { addCrime(s, party.kingdom, 25); changeRealm(s, party.kingdom, -10); if (s.service.kingdom === party.kingdom) leaveService(s); }
      changeRelation(s, h.id, -15);
      return end('battle');
    }
    case 'withdraw': s.graceUntil = absHour(s.clock) + 3; return end('leaveParty');
    case 'demand': {
      const r = partyPower(s) / Math.max(1, stackPower(party!.troops));
      if (roll(s) < surrenderChance(r)) {
        const gold = Math.round((party!.wealth ?? 60) * 0.8);
        s.hero.gold += gold;
        party!.troops.forEach((t) => { const e = s.captives.find((x) => x.troopId === t.troopId); if (e) e.count += t.count; else s.captives.push({ ...t, wounded: 0 }); });
        s.mapParties = s.mapParties.filter((p) => p.id !== party!.id);
        grantSkillXp(s, 'roguery', 60);
        log(s, 'log.surrendered', { who: partyLabel(party!) });
        return end('close', m('ok.surrender', { n: gold }));
      }
      return { dialogue: { ...d, speech: m('dlg.demand.no', name), expression: 'angry', choices: d.choices.filter((c) => c.id !== 'demand') }, effect: null };
    }
    case 'toll': {
      const n = tollFor(s, party!.size);
      if (s.hero.gold < n) return { dialogue: { ...d, speech: m('dlg.toll.poor'), expression: 'angry', choices: d.choices.filter((c) => c.id !== 'toll') }, effect: null, toast: err('needGold', { n }) };
      s.hero.gold -= n;
      s.graceUntil = absHour(s.clock) + 24;
      party!.goal = 'patrol'; party!.thinkAt = absHour(s.clock) + 24;
      return end('leaveParty', m('ok.toll', { n }));
    }
    case 'talkdown': {
      grantSkillXp(s, 'roguery', 25);
      if (roll(s) < clamp(0.15 + s.hero.skills.roguery.level * 0.005, 0, 0.8)) { s.graceUntil = absHour(s.clock) + 24; party!.goal = 'patrol'; party!.thinkAt = absHour(s.clock) + 24; return end('leaveParty', m('ok.talkdown')); }
      return { dialogue: { ...d, speech: m('dlg.demand.no', name), expression: 'angry', choices: d.choices.filter((c) => c.id !== 'talkdown') }, effect: null };
    }
    default: return say(m('dlg.moreWords', name));
  }
}
function persuaded(s: CampaignState, d: DialogueState, h: NpcHero, goal: string, say: (m: Msg, e?: Expression, x?: Partial<DialogueState>, t?: Msg) => DialogueStep): DialogueStep {
  if (goal === 'court') {
    h.romance = 60;
    changeRelation(s, h.id, 8);
    const l = clanLeaderOf(s, h);
    return say(m(l ? 'dlg.court.yes' : 'dlg.court.yesFree', { name: l?.name ?? h.name }), 'smile');
  }
  if (goal === 'vassal') {
    const r = swearFealty(s, h.kingdom as KingdomId);
    return r ? say(m('dlg.vassal.low'), 'stern', {}, r) : say(m('dlg.vassal.yes', { realm: `@kingdom.${h.kingdom}` }), 'smile');
  }
  if (goal.startsWith('approval:')) {
    h.relation = Math.max(0, h.relation);
    return say(m('dlg.court.leaderYes', { name: heroById(s, goal.slice(9))?.name ?? '' }), 'smile');
  }
  return say(m('dlg.moreWords'));
}
