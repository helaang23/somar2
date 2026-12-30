/** The hero's party must really cross the map: every road, water in the way, moving quarry, ships. */
import { advanceDay } from '../src/core/daily';
import { mapStep } from '../src/core/mapAi';
import { CLOCK_PER_SECOND, MARCH_PER_SECOND } from '../src/core/clock';
import { heroMarch, plotWay, clearWay } from '../src/core/travel';
import { launchPoint, navigable, walkable } from '../src/data/naval';
import { createInitialHero, createNewCampaign } from '../src/core/setup';
import { RULE_PRESETS } from '../src/core/rules';
import { appearanceOf, defaultFace } from '../src/three/faceDna';

let bad = 0;
const ok = (good: boolean, what: string): void => { if (!good) bad++; console.log(`${good ? 'OK  ' : 'FAIL'} ${what}`); };
const hero = createInitialHero('Test', 'aurelia', [], appearanceOf(defaultFace('male')), { pattern: 'halved', primaryColor: '#883322', secondaryColor: '#ddcc99', emblem: 'sun', emblemColor: '#EBC266', motto: '' });
const s = createNewCampaign(hero, RULE_PRESETS.warrior);
s.currentSettlementId = null;
let STEP = MARCH_PER_SECOND / 10; // hours of road in a tenth of a second

/** Marches until something happens; returns what, and how many real seconds it took at normal speed. */
function go(tx: number, tz: number, limit = 1800): { end: string; sec: number; wet: number } {
  s.partyTargetX = tx; s.partyTargetZ = tz;
  let wet = 0;
  for (let i = 0; i < limit / (STEP / MARCH_PER_SECOND); i++) {
    const r = heroMarch(s, STEP);
    if (!(s.partyOnShip ? navigable : walkable)(s.partyX, s.partyZ)) wet++;
    if (r !== 'moving') return { end: r, sec: Math.round((i * STEP) / MARCH_PER_SECOND), wet };
  }
  return { end: 'timeout', sec: limit, wet };
}
const x0 = s.partyX; const z0 = s.partyZ;
s.partyTargetX = x0 + 6; s.partyTargetZ = z0;
heroMarch(s, STEP);
ok(Math.hypot(s.partyX - x0, s.partyZ - z0) > 0.03, 'one step moves the party');

const places = s.settlements;
let done = 0; let walked = 0; let wet = 0; let longest = 0;
const lost: string[] = [];
const near: number[] = [];
const roads = places.map((f) => ({ x: f.x + 1.4, z: f.z + 1.8 }));
STEP = 0.21;
for (let i = 0; i < places.length; i += 3) {
  const j = places.map((_, k) => k).filter((k) => k !== i).sort((a, b) => Math.hypot(places[a].x - places[i].x, places[a].z - places[i].z) - Math.hypot(places[b].x - places[i].x, places[b].z - places[i].z))[0];
  for (const k of [j, (i * 7 + 13) % places.length, (i * 3 + 29) % places.length]) {
    if (k === i) continue;
    s.partyX = roads[i].x; s.partyZ = roads[i].z;
    const r = go(roads[k].x, roads[k].z);
    done++; wet += r.wet;
    if (k === j) near.push(r.sec);
    if (r.end === 'arrived') { walked++; longest = Math.max(longest, r.sec); } else lost.push(`${places[i].id}>${places[k].id}:${r.end}`);
    if (r.end === 'timeout') bad++;
  }
}
near.sort((a, b) => a - b);
console.log(`     ${walked}/${done} journeys arrive on foot; to the next place ${near[near.length >> 1]} s (longest ${near[near.length - 1]} s), across the map up to ${longest} s; by sea only: ${lost.length}, such as ${lost.slice(0, 5).join(' ')}`);
ok(walked / done > 0.8, 'most journeys can be made on foot');
ok(wet === 0, 'nobody walks on water');

STEP = MARCH_PER_SECOND;
const port = places.find((f) => f.id === 'town_volgrad')!;
const sea = launchPoint(port)!;
s.partyOnShip = true; s.partyX = sea.x; s.partyZ = sea.z;
const other = places.filter((f) => f !== port && f.shipyardLevel > 0 && launchPoint(f)).map((f) => launchPoint(f)!);
const sails = other.filter((_, i) => i % 3 === 0).map((o) => { s.partyX = sea.x; s.partyZ = sea.z; return go(o.x, o.z); });
ok(sails.filter((r) => r.end === 'arrived').length >= sails.length - 2 && sails.every((r) => r.end !== 'timeout' && !r.wet), `ships reach ${sails.filter((r) => r.end === 'arrived').length} of ${sails.length} harbours and keep off the land`);
s.partyOnShip = false;
STEP = MARCH_PER_SECOND / 10;

// A quarry running away: the order follows it
s.partyX = roads[0].x; s.partyZ = roads[0].z;
let qx = s.partyX + 8; const qz = s.partyZ;
let gap = Infinity;
for (let i = 0; i < 1200 && gap > 1.4; i++) { qx += clearWay(false, qx, qz, qx + 0.09, qz) ? 0.09 : 0; s.partyTargetX = qx; s.partyTargetZ = qz; heroMarch(s, STEP); gap = Math.hypot(qx - s.partyX, qz - s.partyZ); }
ok(gap <= 1.4, `a slower quarry is caught (${gap.toFixed(1)})`);

const t = performance.now();
for (let i = 0; i < 20; i++) plotWay(false, roads[i].x, roads[i].z, roads[places.length - 1 - i].x, roads[places.length - 1 - i].z);
const ms = (performance.now() - t) / 20;
ok(ms < 40, `a way across the map is found in ${ms.toFixed(1)} ms`);
// The calendar must crawl while the hero rides, and the realms must bleed by the day, not by the mile
ok(Math.abs(CLOCK_PER_SECOND * 60 - 1) < 1e-9, 'an hour of the calendar takes a minute');
ok(near[near.length >> 1] <= 8, 'the next place is a few seconds away');
const world = (days: number, riding: boolean): { size: number; sieges: number; raided: number; bands: number; clash: number; thinks: number } => {
  const w = createNewCampaign(hero, RULE_PRESETS.warrior);
  w.currentSettlementId = w.settlements[0].id; w.rngSeed = 77;
  const step = riding ? 1 : 2 / MARCH_PER_SECOND;
  let sieges = 0; let thinks = 0;
  const seen = new Set<string>(); const raids = new Set<string>();
  for (let d = 0; d < days; d++) {
    while (w.clock.hour < 24) {
      const road = step * MARCH_PER_SECOND; const hours = riding ? step * CLOCK_PER_SECOND : road;
      w.clock.hour += hours; w.mapLead = (w.mapLead ?? 0) + road - hours;
      mapStep(w, hours, road); thinks++;
      w.fieldBattles.forEach((b) => seen.add(b.id));
    }
    w.clock.hour -= 24; w.clock.day++;
    advanceDay(w);
    sieges += w.settlements.filter((f) => f.siege).length;
    w.settlements.forEach((f) => { if (f.raidedHours) raids.add(f.id); });
  }
  const lords = w.mapParties.filter((p) => p.kind === 'lord');
  return { size: Math.round(lords.reduce((v, p) => v + p.size, 0) / lords.length), sieges, raided: raids.size, bands: w.mapParties.filter((p) => p.factionId && !p.hideout).length, clash: seen.size, thinks };
};
const camp = world(12, false); const ride = world(12, true);
console.log(`     12 days in camp ${JSON.stringify(camp)}\n     12 days riding  ${JSON.stringify(ride)}`);
ok(ride.size > camp.size * 0.7 && ride.clash <= camp.clash * 2 + 6 && ride.raided <= camp.raided * 2 + 6, 'the realms fare alike whether the hero rides or camps');
ok(ride.bands > 12, 'outlaws keep to the roads while the hero rides');

console.log(bad ? `${bad} FAILED` : 'ALL PASSED');
process.exit(bad ? 1 : 0);
