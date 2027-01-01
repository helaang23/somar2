import type { CampaignState, EducationFocus, FamilyMember, NpcHero, SkillId } from '../data/types';
import { childName } from '../data/nameGenerator';
import { appearanceOf, faceFromSeed } from '../three/faceDna';
import { changeRelation, clamp, clanTier, grantSkillXp, heroById, heroPerkOf, log, roll } from './gameState';
import { err, type Result } from './kingdom';

export const RELATION_FOR_COURTSHIP = 10;
export interface CourtStep { key: 'tier' | 'relation' | 'persuasion' | 'approval' | 'wed'; done: boolean; value: number; goal: number }
/** The road to a wedding, exactly as the dialogue enforces it. */
export function courtSteps(s: CampaignState, h: NpcHero): CourtStep[] {
  const wed = s.hero.spouseId === h.id;
  const lead = clanLeaderOf(s, h);
  return [
    { key: 'tier', done: clanTier(s) >= 1, value: clanTier(s), goal: 1 },
    { key: 'relation', done: h.relation >= RELATION_FOR_COURTSHIP, value: h.relation, goal: RELATION_FOR_COURTSHIP },
    { key: 'persuasion', done: h.romance >= 60, value: Math.min(60, h.romance), goal: 60 },
    { key: 'approval', done: h.romance >= 100 || wed, value: lead?.relation ?? 0, goal: 0 },
    { key: 'wed', done: wed, value: wed ? 1 : 0, goal: 1 },
  ];
}
export const clanLeaderOf = (s: CampaignState, h: NpcHero): NpcHero | undefined => {
  const c = s.nobleClans.find((x) => x.id === h.clanId);
  return c && c.leaderId !== h.id ? heroById(s, c.leaderId) : undefined;
};
export const canCourt = (s: CampaignState, h: NpcHero): boolean =>
  !h.married && !h.fallen && h.age >= 18 && h.gender !== s.hero.appearance.gender && ['lord', 'lady', 'ruler', 'notable'].includes(h.role) && !s.hero.spouseId;
export function dowry(s: CampaignState, h: NpcHero): number {
  const tier = s.nobleClans.find((c) => c.id === h.clanId)?.tier ?? 1;
  const lead = clanLeaderOf(s, h);
  return Math.max(200, Math.round((500 + tier * 420 - (lead?.relation ?? 0) * 18 - clanTier(s) * 120) / 10) * 10);
}
/** Traits in common open doors; opposed ones close them. */
export const affinity = (s: CampaignState, h: NpcHero): number => (['honor', 'mercy', 'valor', 'generosity', 'calculating'] as const).reduce((v, t) => v + Math.sign(s.hero.traits[t]) * Math.sign(h.traits[t]), 0);

export function marry(s: CampaignState, h: NpcHero): Result {
  const cost = dowry(s, h);
  if (s.hero.spouseId) return err('alreadyMarried');
  if (h.romance < 60) return err('needRomance');
  if (s.hero.gold < cost) return err('needGold', { n: cost });
  s.hero.gold -= cost;
  s.hero.spouseId = h.id;
  h.romance = 100;
  h.married = true;
  h.spouseId = 'player';
  s.hero.family.push({ id: h.id, name: h.name, relation: 'spouse', gender: h.gender, culture: h.culture, age: h.age, seed: h.seed, alive: true, education: 'none', role: 'none', bond: 40 + Math.max(0, h.relation) / 2, traits: { ...h.traits } });
  changeRelation(s, h.id, 20);
  const lead = clanLeaderOf(s, h);
  if (lead) changeRelation(s, lead.id, 15);
  s.hero.renown += 10;
  grantSkillXp(s, 'charm', 120);
  log(s, 'log.married', { name: h.name });
  return null;
}

export const adult = (m: FamilyMember): boolean => m.age >= 18;
export function setHeir(s: CampaignState, id: string): Result {
  const m = s.hero.family.find((x) => x.id === id);
  if (!m || !m.alive || !['child', 'sibling', 'spouse'].includes(m.relation)) return err('notHeir');
  s.hero.heirId = id;
  return null;
}
export function setEducation(s: CampaignState, id: string, e: EducationFocus): void {
  const m = s.hero.family.find((x) => x.id === id);
  if (m) m.education = e;
}
export function setFamilyRole(s: CampaignState, id: string, role: FamilyMember['role'], fief?: string): Result {
  const m = s.hero.family.find((x) => x.id === id);
  if (!m || !m.alive || !adult(m)) return err('notAdult');
  if (role === 'governor' && !fief) return err('needLand');
  if (role === 'governor') s.hero.family.forEach((x) => { if (x.governorOf === fief) { x.governorOf = undefined; x.role = 'none'; } });
  m.role = role;
  m.governorOf = role === 'governor' ? fief : undefined;
  return null;
}
export function spendTime(s: CampaignState, id: string): Result {
  const m = s.hero.family.find((x) => x.id === id);
  if (!m || !m.alive) return err('notHeir');
  if (s.hero.gold < 40) return err('needGold', { n: 40 });
  s.hero.gold -= 40;
  m.bond = clamp(m.bond + 6, 0, 100);
  return null;
}

/** Once a day: births. Once a year (84 days): everyone a year older. */
export function familyDay(s: CampaignState, newYear: boolean): void {
  const sp = s.hero.family.find((m) => m.relation === 'spouse' && m.alive);
  const mother = s.hero.appearance.gender === 'female' ? s.hero.appearance.age : sp?.age ?? 99;
  const kids = s.hero.family.filter((m) => m.relation === 'child').length;
  if (sp && kids < 5 && mother < 46 && roll(s) < 0.006 + sp.bond * 0.00012) {
    const girl = roll(s) < 0.5;
    // The first name belongs to the land of birth, the family name to the head of the house; looks come from both
    const born = s.settlements.find((f) => f.id === s.currentSettlementId)?.originalCulture ?? [...s.settlements].sort((a, b) => Math.hypot(a.x - s.partyX, a.z - s.partyZ) - Math.hypot(b.x - s.partyX, b.z - s.partyZ))[0].originalCulture;
    const child: FamilyMember = {
      id: `child_${Math.floor(roll(s) * 1e9)}`, name: childName(born, girl ? 'female' : 'male', s.clanName, () => roll(s)), relation: 'child', gender: girl ? 'female' : 'male', culture: s.hero.culture, culture2: sp.culture !== s.hero.culture ? sp.culture : undefined,
      age: 0, seed: Math.floor(roll(s) * 1e9), alive: true, education: 'none', role: 'none', bond: 60, traits: { honor: 0, mercy: 0, valor: 0, generosity: 0, calculating: 0 },
    };
    s.hero.family.push(child);
    if (!s.hero.heirId) s.hero.heirId = child.id;
    log(s, 'log.birth', { name: child.name });
  }
  if (!newYear) return;
  const deaths = s.rules.heroDeath !== 'disabled';
  s.hero.appearance.age++;
  s.hero.appearance.dna.age = Math.min(75, s.hero.appearance.age);
  s.hero.family.forEach((m) => {
    if (!m.alive) return;
    m.age++;
    // Each year from the sixth is spent under some tutor; what was learned stays learned
    if (m.relation === 'child' && m.age > 6 && m.age <= 18 && m.education !== 'none') m.schooling = { ...m.schooling, [m.education]: (m.schooling?.[m.education] ?? 0) + 1 };
    if (m.age === 18 && m.relation === 'child') {
      (Object.keys(m.traits) as (keyof FamilyMember['traits'])[]).forEach((t) => { m.traits[t] = clamp(Math.round(s.hero.traits[t] * 0.6 + (roll(s) - 0.5) * 2), -2, 2); });
      log(s, 'log.adult', { name: m.name });
    }
    if (deaths && m.age > 62 && roll(s) < (m.age - 60) * 0.012) { m.alive = false; log(s, 'log.familyDeath', { name: m.name }); }
  });
  s.heroes.forEach((h) => {
    h.age++;
    if (deaths && h.role !== 'companion' && h.age > 66 && roll(s) < (h.age - 64) * 0.012) {
      h.fallen = true;
      const c = s.nobleClans.find((x) => x.leaderId === h.id);
      const next = c && s.heroes.find((x) => x.clanId === c.id && !x.fallen);
      if (c && next) { c.leaderId = next.id; if (h.role === 'ruler') { next.role = 'ruler'; const k = s.kingdoms.find((x) => x.id === h.kingdom); if (k) { k.rulerName = next.name; k.rulerGender = next.gender; } } }
      log(s, 'log.nobleDeath', { name: h.name });
    }
  });
  if (deaths && s.hero.appearance.age > 65 && roll(s) < (s.hero.appearance.age - 63) * 0.015) succession(s);
}

export function heirOf(s: CampaignState): FamilyMember | undefined {
  const ok = s.hero.family.filter((m) => m.alive && adult(m) && ['child', 'sibling', 'spouse'].includes(m.relation));
  return ok.find((m) => m.id === s.hero.heirId) ?? ok.find((m) => m.relation === 'child') ?? ok[0];
}
const LESSONS: Record<EducationFocus, SkillId[]> = { none: ['athletics'], warrior: ['one_handed', 'riding', 'tactics'], steward: ['steward', 'trade'], envoy: ['charm', 'leadership'], scholar: ['medicine', 'engineering'] };
/** Three stages of an upbringing: nursery, tutoring and squiring. */
export const stageOf = (m: FamilyMember): 'infant' | 'child' | 'youth' | 'adult' => (m.age < 6 ? 'infant' : m.age < 14 ? 'child' : m.age < 18 ? 'youth' : 'adult');
const lessons = (m: FamilyMember, k: SkillId): number => Math.min(60, (Object.entries(m.schooling ?? { [m.education]: 9 }) as [EducationFocus, number][]).reduce((v, [e, n]) => v + (LESSONS[e].includes(k) ? n * 4.5 : 0), 0));
/** "The Retreat": a hero of fifty may hang up the sword and hand the banner on alive. */
export const RETIRE_AGE = 50;
export function retire(s: CampaignState): Result {
  if (s.hero.appearance.age < RETIRE_AGE) return err('tooYoungToRetire', { n: RETIRE_AGE });
  if (!heirOf(s)) return err('noHeir');
  if (s.siegePrep || s.encounter || myArmyOf(s)) return err('notWhileCampaigning');
  const name = s.hero.name;
  const old = s.hero.appearance.age;
  succession(s);
  const m = s.hero.family.find((x) => x.id === 'late_hero');
  if (m) { m.alive = true; m.age = old; }
  log(s, 'log.retired', { name });
  return null;
}
const myArmyOf = (s: CampaignState): boolean => s.armies.some((a) => a.leaderPartyId === 'player');
/** The banner passes on. Land, coin and name remain; skill has to be earned again. */
export function succession(s: CampaignState): boolean {
  const m = heirOf(s);
  if (!m) { s.gameOver = true; log(s, 'log.lineEnds'); return false; }
  const old = s.hero;
  const dna = faceFromSeed(m.seed, m.culture, m.gender, m.age);
  s.hero = {
    ...old, name: m.name, appearance: appearanceOf(dna), culture: m.culture, title: 'epithet.none', hp: 100, maxHp: 100, level: Math.max(1, Math.round(old.level * 0.5)), traits: { ...m.traits }, renown: Math.round(old.renown * 0.85), spouseId: null, heirId: null,
    skills: Object.fromEntries(Object.entries(old.skills).map(([k, v]) => [k, { level: Math.round(10 + v.level * 0.3 + lessons(m, k as SkillId)), xp: 0, focus: Math.round(v.focus / 2), unlockedPerks: [] }])) as unknown as typeof old.skills,
    family: [
      { id: 'late_hero', name: old.name, relation: m.relation === 'child' ? (old.appearance.gender === 'male' ? 'father' : 'mother') : 'sibling', gender: old.appearance.gender, culture: old.culture, age: old.appearance.age, seed: m.seed + 7, alive: false, education: 'none', role: 'none', bond: 80, traits: { ...old.traits } },
      ...old.family.filter((x) => x.id !== m.id && x.relation === 'child').map((x) => ({ ...x, relation: 'sibling' as const })),
      ...old.family.filter((x) => x.id !== m.id && x.relation === 'spouse' && m.relation === 'child').map((x) => ({ ...x, relation: (x.gender === 'male' ? 'father' : 'mother') as 'father' | 'mother', role: 'none' as const })),
    ],
  };
  log(s, 'log.succession', { name: m.name });
  return true;
}
/** Chance that a knocked-out hero does not get up again, by campaign rule. */
export const deathChance = (s: CampaignState): number => (s.rules.heroDeath === 'realistic' ? 0.02 : s.rules.heroDeath === 'reduced' ? 0.006 : 0) * (1 - heroPerkOf(s)('save_rate'));
