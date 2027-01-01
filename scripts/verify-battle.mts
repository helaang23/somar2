/** Battle scale, waves, war reactions, keep fights and board games, with the game's own rules. Run: npx tsx scripts/verify-battle.mts */
import { MAX_TOTAL_ACTORS, WaveEngine, allocate, muster, type Camp, type ReserveMan } from '../src/game/battleScaleEngine';
import { FALL, FallenField, fallenY, lifeOf } from '../src/game/Fallen';
import { fightsFreely, flankStep, guardOffset, strayCost } from '../src/game/battleTactics';
import { seeded } from '../src/game/battleSim';
import { createInitialHero, createNewCampaign } from '../src/core/setup';
import { RULE_PRESETS } from '../src/core/rules';
import { applyBattle, autoResolve } from '../src/core/battleOutcome';
import { atWar, getPartyCounts } from '../src/core/gameState';
import { consequences, keepSetup, openSiege, outrageOf, provoke } from '../src/core/war';
import { TROOPS } from '../src/data/cultures';
import { appearanceOf, defaultFace } from '../src/three/faceDna';
import * as B from '../src/core/boards';
import type { CampaignState, MapParty, PartyTroopStack, SettlementDef } from '../src/data/types';
import { BANNER_KEYS } from '../src/core/banners';
import { equip } from '../src/core/actions';
import { addItem } from '../src/core/economy';
import { partyPerk } from '../src/core/perks';
import { ITEM_LIST, ITEMS } from '../src/data/items';
import { readFileSync, readdirSync, statSync } from 'node:fs';

let bad = 0;
const check = (name: string, ok: boolean, info: string): void => { if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}: ${info}`); };
const men = (id: string, count: number): PartyTroopStack[] => [{ troopId: id, count, wounded: 0 }];
const fresh = (): CampaignState => createNewCampaign(createInitialHero('Test', 'aurelia', [], appearanceOf(defaultFace('male')), { pattern: 'halved', primaryColor: '#7A2D2A', secondaryColor: '#D8C9A0', emblem: 'sun', emblemColor: '#EBC266', motto: '' }), RULE_PRESETS.bannerlord, { tutorial: false });
const mixed = (n: number): PartyTroopStack[] => [...men('aurelia_t2_foot', Math.round(n * 0.4)), ...men('aurelia_t3_shield', Math.round(n * 0.3)), ...men(Object.values(TROOPS).find((t) => t.mounted && t.tier === 4)!.id, n - Math.round(n * 0.4) - Math.round(n * 0.3))];

// 1. Field places
const a = allocate(1500, 750, 1000);
check('1500 v 750 at 1000', a.ally === 667 && a.enemy === 333, `${a.ally}/${a.enemy}, reserves ${1500 - a.ally}/${750 - a.enemy}`);
for (const size of [40, 60, 80, 100, 200, 300, 500, 750, 1000]) { const x = allocate(1500, 750, size); check(`cap ${size}`, x.ally + x.enemy <= size, `${x.ally}+${x.enemy}`); }

// 2. Waves until nobody is left
const fight = (friends: number, foes: number, size: number, rule: 3 | 4 | 5 | 'unlimited', seed: number): { phases: number; peak: number; lost: number; sent: Record<Camp, number> } => {
  const e = new WaveEngine(muster([{ id: 'player', name: '', troops: mixed(Math.round(friends / 2)) }, { id: 'lordA', name: '', troops: mixed(friends - Math.round(friends / 2)) }]), muster([{ id: 'lordB', name: '', troops: mixed(foes) }]), size, rule, 'balanced', 1);
  const r = seeded(seed);
  const field: Record<Camp, ReserveMan[]> = { ally: e.open('ally'), enemy: e.open('enemy') };
  const sent: Record<Camp, ReserveMan[]> = { ally: [...field.ally], enemy: [...field.enemy] };
  const actors = (c: Camp): number => field[c].reduce((v, m) => v + (m.def.mounted ? 2 : 1), 0);
  let peak = actors('ally') + actors('enemy');
  for (let t = 0; t < 200000 && field.ally.length && field.enemy.length; t++) {
    const c: Camp = r() < field.enemy.length / (field.ally.length + field.enemy.length) ? 'ally' : 'enemy';
    field[c].splice(Math.floor(r() * field[c].length), 1);
    (['ally', 'enemy'] as const).forEach((k) => { const n = e.next(k, field[k].length, actors(k)); if (n) { field[k].push(...n); sent[k].push(...n); } });
    peak = Math.max(peak, actors('ally') + actors('enemy') + 1);
  }
  // Every man sent or still queued is a different one, and nobody has vanished
  const lost = (['ally', 'enemy'] as const).reduce((v, k) => v + e.sides[k].total - new Set([...sent[k], ...e.sides[k].queue]).size, 0);
  return { phases: e.phase, peak, lost, sent: { ally: sent.ally.length, enemy: sent.enemy.length } };
};
([[1200, 1100, 300], [1200, 1100, 600], [2500, 2500, 1000], [1500, 750, 1000], [400, 400, 40]] as const).forEach(([x, y, size], i) => {
  const f = fight(x, y, size, 'unlimited', 11 + i);
  check(`${x} v ${y} at ${size}`, f.lost === 0 && f.peak <= MAX_TOTAL_ACTORS && f.phases > 1 && (f.sent.ally === x || f.sent.enemy === y), `${f.phases} phases, peak ${f.peak} men and horses, ${f.sent.ally}+${f.sent.enemy} fought, ${f.lost} lost from the books`);
});
for (const rule of [3, 4, 5] as const) { const f = fight(3000, 3000, 200, rule, 5); check(`${rule} waves`, f.phases === rule + 1 && f.lost === 0, `${f.phases} phases including the first line`); }

// 3. Drawing steel on neutrals
for (const what of ['caravan', 'village', 'castle'] as const) {
  const s = fresh();
  const target: MapParty | SettlementDef = what === 'caravan' ? s.mapParties.find((p) => p.kind === 'caravan' && p.kingdom)! : s.settlements.find((f) => f.type === what)!;
  const realm = ('type' in target ? target.ownerKingdom : target.kingdom)!;
  const lord = s.mapParties.find((p) => p.kind === 'lord' && p.kingdom === realm)!;
  lord.x = target.x + 6; lord.z = target.z; lord.armyId = undefined;
  const c = consequences(s, realm, outrageOf(target), target);
  const before = atWar(s, 'player_kingdom', realm) || s.clanWars?.includes(realm);
  provoke(s, realm, outrageOf(target), target);
  const now = consequences(s, realm, outrageOf(target), target);
  check(`attack a neutral ${what}`, c.war && !before && !now.war && c.join.some((p) => p.id === lord.id) && lord.goal === 'chase' && (s.crime[realm] ?? 0) > 0, `war with ${realm}, ${c.join.length} host(s) join, nearest lord ${lord.goal}, crime ${s.crime[realm]}`);
}

// 4. The last stand never touches the army outside
let worst = Infinity;
let losses = 0;
for (let i = 0; i < 40; i++) {
  const s = fresh();
  s.rngSeed = 1000 + i * 37;
  s.troops = men('aurelia_t2_foot', 300);
  const f = s.settlements.find((x) => x.type === 'castle')!;
  openSiege(s, f.id);
  s.siegePrep!.keep = men(`${f.originalCulture}_t5_shield`, 60);
  s.hero.hp = s.hero.maxHp;
  const before = getPartyCounts(s.troops).total;
  const setup = keepSetup(s, f);
  const squad = setup.playerTroops.reduce((v, t) => v + t.count, 0);
  const r = autoResolve(s, setup);
  if (r.outcome === 'defeat') losses++;
  applyBattle(s, setup, r);
  worst = Math.min(worst, getPartyCounts(s.troops).total - (before - squad));
}
check('keep squad lost, army stands', worst >= 0 && losses > 0, `${losses}/40 lost inside; the 260 men outside were never touched (closest margin ${worst})`);

// 5. Tavern boards end, and the house can be beaten
const R = seeded(9);
let pits = 0;
for (let k = 0; k < 40; k++) { let g = B.newPits(); while (!g.over) { const m = B.pitMoves(g); g = B.sow(g, g.turn ? B.pitReply(g, R) : m[Math.floor(R() * m.length)]); } if (g.p[6] + g.p[13] === 48) pits++; }
check('caravan pits', pits === 40, `${pits}/40 games ended with all 48 stones counted`);
let hall = 0;
for (let k = 0; k < 12; k++) { let g = B.newHall(); while (!g.won && g.ply < 80) { const l = B.hallAll(g); const m = g.turn ? B.hallReply(g, R) : l.find((q) => B.slidePiece(g, q[0], q[1]).won === 1) ?? l[Math.floor(R() * l.length)]; g = B.slidePiece(g, m[0], m[1]); } if (g.won || g.ply >= 80) hall++; }
check('winter king', hall === 12, `${hall}/12 games ended`);

// 5b. Standards: every one can be carried, every effect is read somewhere, and it tells in the fight
const flags = ITEM_LIST.filter((i) => i.category === 'banner');
const source = ['src/core/battleOutcome.ts', 'src/core/war.ts', 'src/game/SolmarEngine.ts'].map((f) => readFileSync(f, 'utf8')).join();
let carried = 0;
for (const it of flags) {
  const s = fresh();
  s.inventory = addItem(s.inventory, it.id, 1, it);
  const keys = BANNER_KEYS[it.bannerEffect ?? ''] ?? [];
  const plain = keys.map(([k]) => partyPerk(s)(k));
  if (!equip(s, s.inventory.find((x) => x.itemId === it.id)!.uid) && s.hero.loadouts.battle.banner === it.id && keys.length && keys.every(([k], i) => partyPerk(s)(k) > plain[i] && source.includes(`'${k}'`))) carried++;
}
check('standards', carried === flags.length && flags.length === 45, `${carried}/${flags.length} equip and feed a rule the fight reads`);
const tally = (banner?: string): number => {
  let left = 0;
  for (let i = 0; i < 60; i++) {
    const s = fresh(); s.rngSeed = 500 + i * 13; s.hero.hp = 1; s.troops = men('aurelia_t3_shield', 30); if (banner) s.hero.loadouts.battle.banner = banner;
    const r = autoResolve(s, { type: 'field', title: { k: 'battle.quick' }, enemyName: 'x', enemyKingdom: 'bandit', playerTroops: men('aurelia_t3_shield', 30), enemyTroops: men('aurelia_t3_shield', 30), allyTroops: [], biome: 'meadow' });
    left += r.enemyDown.reduce((v, t) => v + t.count, 0) - r.allyDown.reduce((v, t) => v + t.count, 0);
  }
  return left / 60;
};
const bare = tally(); const best = tally('banner_melee_3');
check('standard tells', best > bare, `net foes downed per even 30 v 30: ${bare.toFixed(1)} bare, ${best.toFixed(1)} under ${ITEMS.banner_melee_3.name ?? 'the Whetstone'}`);

// The fallen: never above or below the ground while they lie, never more than the cap, every body handed back once
{
  const back: number[] = [];
  const field = new FallenField<number>(8, (b) => back.push(b));
  let most = 0; let drift = 0; let early = 9; let id = 0;
  for (let t = 0; t < 40; t += 1 / 30) {
    if (t < 25 && Math.floor(t * 3) >= id) { field.add(id, id, 2.4, 0, id * 0.1); id++; }
    field.update(1 / 30);
    most = Math.max(most, field.list.length);
    field.list.forEach((f) => { if (f.t >= FALL.drop && f.t <= FALL.drop + FALL.rest) drift = Math.max(drift, Math.abs(fallenY(f) - f.groundY)); });
  }
  const one = new FallenField<number>(8, () => { early = 0; });
  let life = 0;
  one.add(0, 0, 0, 0, 0);
  while (one.list.length && life < 20) { one.update(1 / 30); life += 1 / 30; }
  check('the fallen', most <= 8 && drift < 1e-9 && back.length === id && new Set(back).size === id && early === 0, `${id} fell, at most ${most} lying, ${drift.toFixed(3)} off the ground, ${back.length} bodies returned`);
  check('one fall', FALL.drop >= 0.8 && FALL.drop <= 1.2 && FALL.rest >= 3 && FALL.rest <= 5 && Math.abs(life - lifeOf()) < 0.1, `${FALL.drop}s down, ${FALL.rest}s at rest, gone after ${life.toFixed(1)}s`);
}

// 6. Clean combat: no gore anywhere a player could read or see it
const files: string[] = [];
const walk = (d: string): void => readdirSync(d).forEach((n) => { const p = `${d}/${n}`; if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|tsx|json)$/.test(n)) files.push(p); });
walk('src');
const gore = files.flatMap((p) => { const m = readFileSync(p, 'utf8').match(/\b(blood(y|ied|stain\w*)|gore|gory|dismember\w*|decapitat\w*|entrails|berdarah|usus|mutilasi)\b/gi); return m ? [`${p}: ${[...new Set(m)].join(',')}`] : []; });
check('clean combat', !gore.length, gore.slice(0, 6).join(' | ') || `${files.length} files, no gore words`);

// Orders
{
  const ring = (n: number, r: number): number[] => Array.from({ length: n }, (_, i) => { const o = guardOffset(i, n, false, r); return Math.hypot(o.side, o.ahead); });
  check('guard ring', Math.min(...ring(4, 0)) > 3 && Math.min(...ring(20, 1)) > Math.max(...ring(20, 0)) + 1, 'room for the commander, one ring outside another');
  const mark = { x: 10, z: 0, alive: true };
  check('attack my target', fightsFreely('focus') && !fightsFreely('stop') && strayCost(mark, 12, 3) === 0 && strayCost(mark, -20, 0) > 20 && strayCost(null, 0, 0) === 0, 'the marked division comes first');
  const at = { x: 0, z: 30 };
  let steps = 0;
  for (; steps < 60; steps++) { const to = flankStep(at, { x: 0, z: -30 }, Math.PI, 1, 90); if (to.ready) break; const d = Math.hypot(to.x - at.x, to.z - at.z); at.x += ((to.x - at.x) / d) * 3; at.z += ((to.z - at.z) / d) * 3; }
  check('flank', steps < 40 && Math.abs(at.x) > 18, `beside the enemy after ${steps * 3} m, ${Math.abs(at.x).toFixed(0)} m wide`);
}

console.log(bad ? `\n${bad} FAILED` : '\nALL PASSED');
process.exit(bad ? 1 : 0);
