import { readFileSync } from 'node:fs';
import { REGIONS, WORLD_HALF_SIZE, getCampaignBiome, getCampaignHeight, regionAt, riverDistance } from '../../src/data/terrain';
import { SEED_PLACES, SYLLABLES, combine, pronounceable, type Cul } from './names.mts';
export interface Place { id: string; name: string; type: 'town' | 'castle' | 'port' | 'village'; realm: string; culture: Cul; biome: string; x: number; z: number; parent?: string; goods: string[]; yard: number; prosperity: number; notables: { name: string; gender: 'male' | 'female'; role: string }[] }
const mulberry = (a: number) => (): number => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
interface Anchor { id: string; name: string; kind: 'town' | 'castle' | 'village'; region: string; position: [number, number]; bound: string; products?: Record<string, number> }
/** The sixty places of the Solmar app's own map (data/settlements/world.json there), copied as they are. They stand first; the rest of the land fills in around them. */
const ANCHORS = (JSON.parse(readFileSync(new URL('./arsantara.json', import.meta.url), 'utf8')) as { entries: Anchor[] }).entries;
/** That map is 480 by 360; this one is 560 square. */
const ACROSS = 1.15; const DOWN = 1.45;
const LANDS: { id: string; c: Cul; region: (typeof REGIONS)[number]['id']; towns: number; ports: number; keeps: number }[] = [
  { id: 'aurelia_north', c: 'aurelia', region: 'imperial', towns: 8, ports: 2, keeps: 12 },
  { id: 'brevand', c: 'brevand', region: 'feudal', towns: 6, ports: 4, keeps: 12 },
  { id: 'qazari', c: 'qazari', region: 'desert', towns: 6, ports: 4, keeps: 12 },
  { id: 'gaeloc', c: 'gaeloc', region: 'woodland', towns: 6, ports: 4, keeps: 12 },
  { id: 'khorgan', c: 'khorgan', region: 'steppe', towns: 6, ports: 2, keeps: 12 },
  { id: 'skarheim', c: 'skarheim', region: 'northern', towns: 5, ports: 4, keeps: 12 },
];
const REALMS = LANDS.map((l) => { const g = REGIONS.find((q) => q.id === l.region)!; return { ...l, hx: g.x, hz: g.z }; });
/** The Solmar data's wares under the names this game trades them by. */
const WARES: Record<string, string> = { good_olive: 'good_olives', good_grape: 'good_grapes', good_silver: 'good_silver_ore', good_wood: 'good_timber', good_iron: 'good_iron_ore', good_honey: 'good_butter', good_meat: 'animal_cow', good_cotton: 'good_flax', good_silk: 'good_raw_silk' };
/** The inland east of Hravnir is settled by the Jernhand clans, who keep their own ways. */
const peopleAt = (m: { c: Cul }, x: number): Cul => (m.c === 'skarheim' && x > -74 ? 'volgrad' : m.c);
const PRODUCE: Record<Cul, string[]> = {
  aurelia: ['good_grain', 'good_olives', 'good_grapes', 'good_clay', 'good_iron_ore', 'good_silver_ore', 'good_flax', 'animal_sheep'], brevand: ['good_grain', 'good_grapes', 'good_wool', 'good_timber', 'good_iron_ore', 'animal_hog', 'good_butter', 'good_cheese'],
  qazari: ['good_dates', 'good_raw_silk', 'good_salt', 'good_olives', 'good_clay', 'good_flax', 'animal_sheep', 'good_silver_ore'], gaeloc: ['good_timber', 'good_wool', 'good_flax', 'good_hides', 'animal_hog', 'good_silver_ore', 'good_cheese', 'good_grain'],
  volgrad: ['good_fur', 'good_grain', 'good_timber', 'good_flax', 'good_hides', 'good_charcoal', 'good_iron_ore', 'animal_cow'], khorgan: ['good_wool', 'good_hides', 'animal_sheep', 'animal_cow', 'good_butter', 'good_salt', 'good_raw_silk', 'good_meat'], skarheim: ['good_timber', 'good_iron_ore', 'good_fur', 'good_wool', 'animal_hog', 'good_charcoal', 'good_tar', 'good_amber'],
};
const ROLES: Record<Cul, string[]> = { aurelia: ['archon', 'artisan', 'merchant'], brevand: ['gentry', 'artisan', 'merchant'], qazari: ['merchant_prince', 'scholar', 'artisan'], gaeloc: ['highland_lord', 'seer', 'artisan'], volgrad: ['noble', 'guard_chief', 'merchant'], khorgan: ['tumen_leader', 'artisan', 'merchant'], skarheim: ['shieldmaiden', 'artisan', 'merchant'] };

export function buildWorld(): Place[] {
  const r = mulberry(20847);
  const ok = (x: number, z: number): boolean => { const h = getCampaignHeight(x, z); return h > 0.75 && h < 8.6 && riverDistance(x, z) > 4 && Math.abs(getCampaignHeight(x + 2, z) - h) < 1.6 && Math.abs(getCampaignHeight(x, z + 2) - h) < 1.6; };
  const deepNear = (x: number, z: number): number => { for (let d = 3; d < 22; d += 2) for (let a = 0; a < 20; a++) if (getCampaignHeight(x + Math.cos(a / 3.183) * d, z + Math.sin(a / 3.183) * d) < -1) return d; return 99; };
  const cells: { x: number; z: number; realm: number; sea: number }[] = [];
  for (let x = -WORLD_HALF_SIZE + 10; x < WORLD_HALF_SIZE; x += 3) for (let z = -WORLD_HALF_SIZE + 10; z < WORLD_HALF_SIZE; z += 3) if (ok(x, z)) cells.push({ x, z, realm: REALMS.findIndex((m) => m.region === regionAt(x, z).id), sea: deepNear(x, z) });
  const seeds = Object.fromEntries(Object.entries(SEED_PLACES).map(([k, v]) => [k, { towns: [...v.towns], castles: [...v.castles], ports: [...v.ports], villages: [...v.villages] }])) as typeof SEED_PLACES;
  const used = new Set<string>([...ANCHORS.map((a) => a.name), ...Object.values(SEED_PLACES).flatMap((p) => [...p.towns, ...p.castles, ...p.ports, ...p.villages])]);
  const pick = <T,>(a: T[]): T => a[Math.floor(r() * a.length)];
  const fresh = (c: Cul, kind: 'place' | 'keep'): string => {
    for (let i = 0; i < 4000; i++) {
      const s = SYLLABLES[c][kind];
      const a = pick(s.syllables_prefix);
      const mid = kind === 'place' && (c === 'qazari' || c === 'khorgan' || (['aurelia', 'volgrad'].includes(c) ? r() < 0.55 : r() < 0.12)) ? pick(SYLLABLES[c].place.syllables_mid) : '';
      const n = combine(combine(a, mid || pick(s.syllables_suffix)), mid ? pick(s.syllables_suffix) : '\u0000').replace('\u0000', '');
      if (!used.has(n) && pronounceable(n)) { used.add(n); return n; }
    }
    throw new Error(`names ran out for ${c}`);
  };
  const out: Place[] = [];
  const near = (x: number, z: number): number => out.reduce((d, p) => Math.min(d, Math.hypot(p.x - x, p.z - z)), 1e9);
  const slug = (n: string): string => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ð/g, 'd').replace(/æ/g, 'ae').toLowerCase().replace(/[^a-z0-9]+/g, '_');
  const people = (c: Cul, roles: string[]): Place['notables'] => roles.map((role) => { const g = role === 'shieldmaiden' ? 'female' : r() < 0.42 ? 'female' : 'male'; let name = ''; do { const s = SYLLABLES[c][g]; name = combine(pick(s.syllables_prefix), pick(s.syllables_suffix)); } while (!pronounceable(name)); return { name, gender: g as 'male' | 'female', role }; });
  const add = (m: (typeof REALMS)[number], name: string, type: Place['type'], x: number, z: number, rest: Partial<Place> = {}, c: Cul = peopleAt(m, x)): Place => {
    const goods = PRODUCE[c];
    const id = rest.id ?? `${type === 'village' ? 'vil' : type === 'castle' ? 'cas' : 'town'}_${slug(name)}`;
    const biome = getCampaignBiome(x, z);
    const p: Place = { id, name, type, realm: m.id, culture: c, biome: biome === 'sea' ? 'coast' : biome, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, goods: rest.goods ?? [goods[out.length % goods.length], goods[(out.length + 3) % goods.length]], yard: rest.yard ?? 0, prosperity: rest.prosperity ?? 0, notables: rest.notables ?? [], ...(rest.parent ? { parent: rest.parent } : {}) };
    out.push(p);
    return p;
  };
  // The places of the Arsantara map first, each on the nearest sound ground in its own land
  const ground = new Map<string, { x: number; z: number; sea: number }>();
  ANCHORS.forEach((a) => {
    const ri = REALMS.findIndex((m) => `region_${m.region}` === a.region);
    const ax = a.position[0] * ACROSS; const az = a.position[1] * DOWN;
    const c = cells.filter((q) => q.realm === ri && ![...ground.values()].some((g) => Math.hypot(g.x - q.x, g.z - q.z) < 9)).sort((p, q) => Math.hypot(p.x - ax, p.z - az) - Math.hypot(q.x - ax, q.z - az))[0];
    ground.set(a.id, c);
  });
  const named = new Map<string, Place>();
  const wares = (a: Anchor): string[] => Object.keys(a.products ?? {}).map((g) => WARES[g] ?? g);
  REALMS.forEach((m) => ANCHORS.filter((a) => a.kind !== 'village' && `region_${m.region}` === a.region).forEach((a) => {
    const g = ground.get(a.id)!;
    const shore = a.kind === 'town' && g.sea < 9;
    if (a.kind === 'castle') { named.set(a.id, add(m, a.name, 'castle', g.x, g.z, { prosperity: 1500 }, m.c)); return; }
    const seat = !out.some((p) => p.realm === m.id && p.type !== 'castle');
    named.set(a.id, add(m, a.name, shore ? 'port' : 'town', g.x, g.z, { yard: shore ? 3 : 0, prosperity: seat ? 5600 : 5000, notables: people(m.c, ROLES[m.c]) }, m.c));
  }));
  const spread = (ri: number, gap: number, score: (c: (typeof cells)[number]) => number): (typeof cells)[number] => {
    for (let g = gap; g > 6; g--) {
      let best: (typeof cells)[number] | null = null;
      let top = -1e9;
      cells.forEach((c) => { if (c.realm !== ri) return; const d = near(c.x, c.z); if (d < g || [...ground.values()].some((q) => Math.hypot(q.x - c.x, q.z - c.z) < 9)) return; const v = score(c) + Math.min(d, 46); if (v > top) { top = v; best = c; } });
      if (best) return best;
    }
    throw new Error(`no ground left in ${REALMS[ri].id}`);
  };
  const count = (m: (typeof REALMS)[number], t: Place['type']): number => out.filter((p) => p.realm === m.id && p.type === t).length;
  const title = (c: Cul, kind: 'towns' | 'ports' | 'castles'): string => seeds[c][kind].shift() ?? fresh(c, kind === 'castles' ? 'keep' : 'place');
  REALMS.forEach((m, ri) => { for (let i = 0; count(m, 'port') < m.ports; i++) {
    const shores = (far: number, gap: number): typeof cells => cells.filter((c) => c.realm === ri && c.sea < far && near(c.x, c.z) > gap && ![...ground.values()].some((g) => Math.hypot(g.x - c.x, g.z - c.z) < 9));
    const shore = [[9, 13], [13, 11], [17, 9]].map(([far, gap]) => shores(far, gap)).find((l) => l.length) ?? [];
    if (!shore.length) throw new Error(`no shore left in ${m.id}`);
    const c = shore.map((x) => ({ x, v: Math.min(60, near(x.x, x.z)) - x.sea * 0.4 })).sort((a, b) => b.v - a.v)[0].x;
    const who = peopleAt(m, c.x);
    add(m, title(who, 'ports'), 'port', c.x, c.z, { yard: 1 + ((i + ri) % 3), prosperity: 3600 + Math.round(r() * 1800), notables: people(who, ['port_warden', ...ROLES[who].slice(1)]) });
  } });
  REALMS.forEach((m, ri) => { while (count(m, 'town') < m.towns) { const c = spread(ri, 18, (q) => -Math.hypot(q.x - m.hx, q.z - m.hz) * 0.12 + (q.sea > 20 ? 6 : 0)); const who = peopleAt(m, c.x); add(m, title(who, 'towns'), 'town', c.x, c.z, { prosperity: 3200 + Math.round(r() * 1700), notables: people(who, ROLES[who]) }); } });
  REALMS.forEach((m, ri) => { while (count(m, 'castle') < m.keeps) { const c = spread(ri, 12, () => r() * 6); add(m, title(peopleAt(m, c.x), 'castles'), 'castle', c.x, c.z, { prosperity: 1100 + Math.round(r() * 700) }); } });
  // Villages: three to a town, the rest to castles, on ground their lord can see
  const lords = out.slice();
  const castles = lords.filter((p) => p.type === 'castle');
  let extra = 270 - (lords.length - castles.length) * 3 - castles.length;
  const bound = (p: Place): Anchor[] => ANCHORS.filter((a) => a.kind === 'village' && named.get(a.bound) === p);
  ANCHORS.forEach((a) => { const p = named.get(a.bound); if (a.kind !== 'village' || !p) return; const g = ground.get(a.id)!; const w = wares(a); add(REALMS.find((q) => q.id === p.realm)!, a.name, 'village', g.x, g.z, { parent: p.id, goods: w.includes('good_grain') ? w : [...w, 'good_grain'], prosperity: 560, notables: people(p.culture, ['headman', ...(r() < 0.4 ? [ROLES[p.culture][1]] : [])]) }, p.culture); });
  lords.forEach((p) => {
    const m = REALMS.find((q) => q.id === p.realm)!;
    const n = p.type === 'castle' ? 1 + (extra > 0 ? (extra--, 1) : 0) : 3;
    for (let i = bound(p).length; i < n; i++) {
      let c: { x: number; z: number } | null = null;
      for (let gap = 8.5; !c && gap > 4.5; gap -= 0.8) {
        const opts = cells.filter((q) => { const d = Math.hypot(q.x - p.x, q.z - p.z); return d > 8 && d < 26 && q.realm === REALMS.indexOf(m) && near(q.x, q.z) > gap; }).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
        if (opts.length) c = opts[Math.floor(r() * Math.min(5, opts.length))];
      }
      if (!c) throw new Error(`no village ground by ${p.name}`);
      const goods = PRODUCE[p.culture];
      const coastal = deepNear(c.x, c.z) < 9;
      const main = coastal && r() < 0.7 ? 'good_fish' : goods[(out.length * 3 + i) % goods.length];
      const name = seeds[p.culture].villages.shift() ?? fresh(p.culture, 'place');
      add(m, name, 'village', c.x + (r() - 0.5), c.z + (r() - 0.5), { parent: p.id, goods: main === 'good_grain' ? ['good_grain'] : [main, 'good_grain'], prosperity: 320 + Math.round(r() * 320), notables: people(p.culture, r() < 0.45 ? ['headman', 'gentry'] : ['headman']) }, p.culture);
    }
  });
  // Towns trade in what their own villages bring, so workshops always have a source nearby
  lords.forEach((p) => { p.goods = [...new Set([...out.filter((v) => v.parent === p.id).flatMap((v) => v.goods), ...p.goods])].slice(0, 5); });
  return out;
}
if (process.argv[1]?.endsWith('world.mts')) { const w = buildWorld(); const n = (t: string): number => w.filter((p) => p.type === t).length; console.log(n('town'), n('port'), n('castle'), n('village'), w.filter((p) => p.type === 'village').slice(0, 300).map((p) => p.name).join(' ')); }
