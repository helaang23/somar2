/** Balance, rules and economy checks with the game's own code. Run: npx tsx scripts/verify.mts [rules|month|season]; no argument runs all. */
import { TROOPS } from '../src/data/troops';
import { SKILLS } from '../src/data/skills';
import { ITEMS } from '../src/data/items';
import { applyDifficulty, calculateUnitPower, resolveBlow } from '../src/game/combatMath';
import { FAIR, fightersOf, seeded, simulateBattle } from '../src/game/battleSim';
import { createInitialHero, createNewCampaign, HIDEOUT_FACTIONS } from '../src/core/setup';
import { RULE_PRESETS } from '../src/core/rules';
import { advanceDay } from '../src/core/daily';
import { mapStep } from '../src/core/mapAi';
import { buyPrice, addItem, sellPrice } from '../src/core/economy';
import { heroFighter } from '../src/core/battleOutcome';
import { computePartySpeed as partySpeedOf, fiefTrend, getPartyCapacity, sightRadius } from '../src/core/gameState';
import { POLICIES, policyEffects } from '../src/core/policies';
import { appearanceOf, defaultFace } from '../src/three/faceDna';
import type { CampaignState, PartyTroopStack } from '../src/data/types';
import { readFileSync, readdirSync } from 'node:fs';

const part = process.argv[2];
const on = (p: string): boolean => !part || part === p;
let bad = 0;
const check = (name: string, ok: boolean, info: string): void => { if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}: ${info}`); };
const men = (id: string, count: number): PartyTroopStack[] => [{ troopId: id, count, wounded: 0 }];
const winRate = (a: PartyTroopStack[], b: PartyTroopStack[], n = 200): number => { let w = 0; for (let i = 0; i < n; i++) if (simulateBattle(fightersOf(a), fightersOf(b), seeded(i * 77 + 5)).winner === 0) w++; return (w / n) * 100; };
const fresh = (preset: keyof typeof RULE_PRESETS = 'bannerlord'): CampaignState => createNewCampaign(createInitialHero('Test', 'aurelia', [], appearanceOf(defaultFace('male')), { pattern: 'halved', primaryColor: '#7A2D2A', secondaryColor: '#D8C9A0', emblem: 'sun', emblemColor: '#EBC266', motto: '' }), RULE_PRESETS[preset], { tutorial: false });

// 1. Weapons against armour
const t6 = Object.values(TROOPS).filter((t) => t.tier === 6 && t.culture === 'aurelia')[0];
const heavy = Math.max(...(Object.values(t6.armor ?? {}) as number[]), 0) || 55;
const cut = resolveBlow({ raw: 20, type: 'cut', armor: 55, zone: 'body' } as never);
const back = resolveBlow({ raw: 75, type: 'cut', armor: 6, zone: 'body' } as never);
check('T1 blade on T6 plate', cut.damage >= 1 && cut.damage <= 3, `${cut.damage} of 20 raw (armour 55; best T6 zone ${heavy})`);
check('T6 blade on T1 cloth', back.damage >= 50, `${back.damage} of 75 raw`);
// 2. Even and uneven fights
for (const id of ['aurelia_t1', 'aurelia_t3_shield', 'aurelia_t5_shield', 'aurelia_n6']) { const w = winRate(men(id, 10), men(id, 10)); check(`even 10v10 ${id}`, w > 42 && w < 58, `${w.toFixed(1)}%`); }
check('30 T1 v 10 T5', winRate(men('aurelia_t1', 30), men('aurelia_t5_shield', 10), 80) < 5, `${winRate(men('aurelia_t1', 30), men('aurelia_t5_shield', 10), 80)}%`);
// 3. A fresh hero against bandits
const s0 = fresh();
const solo = (n: number): number => { let w = 0; for (let i = 0; i < 200; i++) if (simulateBattle([{ troopId: null, profile: heroFighter(s0), hero: 'player' }], fightersOf(men('bandit_looter', n)), seeded(i * 31 + 7), FAIR).winner === 0) w++; return w / 2; };
const s1 = solo(1); const s4 = solo(4);
check('fresh hero v 1 looter', s1 > 40, `${s1}%`); check('fresh hero v 4 looters', s4 < 5, `${s4}%`);
// 4. Difficulty scales exactly
const dmg = [1, 0.75, 0.5, 0.25].map((k) => applyDifficulty(80, 'player', { damageToPlayer: k, damageToFriends: 1 } as never));
check('damage to player slider', JSON.stringify(dmg) === '[80,60,40,20]', dmg.join(' / '));
// 5. Marching
const foot = fresh(); foot.troops = men('aurelia_t3_shield', 20);
const horse = fresh(); horse.troops = men('aurelia_t3_cavalry', 20);
const laden = fresh(); laden.troops = men('aurelia_t3_shield', 20); laden.inventory = addItem(laden.inventory, 'good_iron_ore', 60, ITEMS.good_iron_ore);
const big = fresh(); big.troops = men('aurelia_t3_shield', 90);
const [vf, vh, vl, vb] = [foot, horse, laden, big].map(partySpeedOf);
check('march speed', vh > vf && vl < vf && vb < vf, `foot 20: ${vf.toFixed(2)}, cavalry 20: ${vh.toFixed(2)}, overloaded: ${vl.toFixed(2)}, foot 90: ${vb.toFixed(2)}`);
// 6. Policies move daily figures
const base = JSON.stringify(policyEffects({ policies: [] } as never));
const idle = POLICIES.filter((p) => JSON.stringify(policyEffects({ policies: [p.id] } as never)) === base);
check('policies with an effect', POLICIES.length >= 16 && !idle.length, `${POLICIES.length - idle.length}/${POLICIES.length}`);
const p = fresh(); const town = p.settlements.find((f) => f.type === 'town')!; const realm = p.kingdoms.find((k) => k.id === town.ownerKingdom)!;
const trend = (): string => Object.values(fiefTrend(p, town)).map((l: { v: number }[]) => l.reduce((v, x) => v + x.v, 0).toFixed(2)).join('/');
realm.policies = []; const t0 = trend(); realm.policies = POLICIES.slice(0, 5).map((x) => x.id); const t1 = trend();
check('policies change a town', t0 !== t1, `${t0} -> ${t1} (loyalty/security/prosperity/militia/food)`);
// 7. Every perk key is read somewhere
const src = (dir: string): string => readdirSync(dir, { withFileTypes: true }).map((e) => (e.isDirectory() ? (e.name === 'i18n' ? '' : src(`${dir}/${e.name}`)) : /\.tsx?$/.test(e.name) && e.name !== 'skills.ts' ? readFileSync(`${dir}/${e.name}`, 'utf8') : '')).join('\n');
const code = src(new URL('../src', import.meta.url).pathname);
const perks = SKILLS.flatMap((k) => k.perks);
const dead = perks.filter((k) => !code.includes(`'${k.statKey}'`));
check('perks wired', !dead.length, `${perks.length - dead.length}/${perks.length}${dead.length ? ` missing ${dead.map((d) => d.statKey)}` : ''}`);
// 8. Clan roles
const r = fresh(); const c0 = r.companions[0]; const cap0 = getPartyCapacity(r); const see0 = sightRadius(r);
c0.recruited = true; c0.role = 'quartermaster'; c0.skills.steward = 120; const cap1 = getPartyCapacity(r); c0.role = 'scout'; c0.skills.scouting = 120; const see1 = sightRadius(r);
check('roles', cap1 > cap0 && see1 > see0, `quartermaster ${cap0} -> ${cap1} men, scout ${see0.toFixed(1)} -> ${see1.toFixed(1)} sight`);
// 9. Economy: the world alone for a season
const run = (days: number, lairs: boolean): { s: CampaignState; lo: number; hi: number; odd: string[]; bands: number; first: number; last: number } => {
  const s = fresh(); s.hero.gold = 2000; s.rngSeed = 4242; let lo = 9; let hi = 0; const odd: string[] = []; let bands = 0; let first = 0; let last = 0;
  if (!lairs) s.mapParties = s.mapParties.filter((x) => !x.hideout);
  s.currentSettlementId = town.id;
  s.troops = men('aurelia_t2_foot', 12);
  for (let d = 0; d < days; d++) {
    for (let h = 0; h < 24; h += 2) { mapStep(s, 2); s.clock.hour += 2; }
    s.clock.hour -= 24; s.clock.day++; if (s.clock.day > 21) { s.clock.day = 1; s.clock.season = ((s.clock.season + 1) % 4) as 0 | 1 | 2 | 3; if (!s.clock.season) s.clock.year++; }
    if (!lairs) s.mapParties = s.mapParties.filter((x) => !x.hideout);
    advanceDay(s);
    let mean = 0; let n = 0;
    s.settlements.forEach((f) => Object.values(ITEMS).filter((i) => i.category === 'goods').forEach((i) => { const b = buyPrice(s, f, i); const q = sellPrice(s, f, i); if (!(b > 0 && q > 0 && q <= b && Number.isFinite(b))) odd.push(`${f.id} ${i.id} ${b}/${q}`); const k = b / i.value; lo = Math.min(lo, k); hi = Math.max(hi, k); mean += k; n++; }));
    if (d === 0) first = mean / n; last = mean / n;
    const scan = (o: unknown, at: string, deep = 0): void => { if (typeof o === 'number') { if (!Number.isFinite(o)) odd.push(`${at}=${o}`); } else if (o && typeof o === 'object' && deep < 7) Object.entries(o).forEach(([k, v]) => scan(v, `${at}.${k}`, deep + 1)); };
    scan(s, 's');
    if (s.hero.gold < 0) odd.push(`gold ${s.hero.gold}`);
    s.mapParties.forEach((x) => x.troops.forEach((t) => { if (t.count < 0) odd.push(`troops ${x.id}`); }));
    s.settlements.forEach((f) => { if (f.garrison < 0 || f.food < 0 || f.prosperity < 0) odd.push(`town ${f.id}`); });
    bands += s.mapParties.filter((x) => HIDEOUT_FACTIONS.includes(x.factionId ?? '') && !x.hideout).length;
  }
  return { s, lo, hi, odd, bands: bands / days, first, last };
};
if (on('month')) {
const e = run(30, true);
check('30 days, sane numbers', !e.odd.length, e.odd.slice(0, 4).join(', ') || 'no NaN, no negatives');
check('30 days, prices bounded', e.lo > 0.25 && e.hi < 3 && Math.abs(e.last / e.first - 1) < 0.35, `×${e.lo.toFixed(2)}…×${e.hi.toFixed(2)} of base value; average ×${e.first.toFixed(2)} on day 1, ×${e.last.toFixed(2)} on day 30`);
console.log(`     hero gold 2000 -> ${e.s.hero.gold} with 12 men paid; lords ${e.s.mapParties.filter((x) => x.kind === 'lord').length}, caravans ${e.s.mapParties.filter((x) => x.kind === 'caravan').length}, sieges ${e.s.settlements.filter((x) => x.siege).length}`);
}
if (on('season')) {
const long = run(100, true); const calm = run(100, false);
check('100 days, sane numbers', !long.odd.length, long.odd.slice(0, 4).join(', ') || 'no NaN, no negatives');
console.log(`     realms holding land after 100 days: ${new Set(long.s.settlements.map((x) => x.ownerKingdom)).size}; caravans ${long.s.mapParties.filter((x) => x.kind === 'caravan').length}; prosperity ${Math.round(long.s.settlements.filter((x) => x.type !== 'village').reduce((v, x) => v + x.prosperity, 0) / long.s.settlements.filter((x) => x.type !== 'village').length)}`);
check('clearing camps thins bandits', calm.bands < long.bands * 0.75, `average bands ${long.bands.toFixed(1)} -> ${calm.bands.toFixed(1)}`);
}
console.log(`     unit power: ${['aurelia_t1', 'aurelia_t2_foot', 'aurelia_t3_shield', 'aurelia_t4_shield', 'aurelia_t5_shield', 'aurelia_n6'].map((id) => `${id.replace('aurelia_', '')} ${calculateUnitPower(TROOPS[id])}`).join(', ')}`);
console.log(bad ? `\n${bad} FAILED` : '\nALL PASSED');
process.exit(bad ? 1 : 0);
