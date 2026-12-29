import { RIVERS, WORLD_HALF_SIZE, getCampaignBiome, getCampaignHeight, riverDistance } from '../../src/data/terrain';
import { SEED_PLACES, SYLLABLES, combine, pronounceable, type Cul } from './names.mts';
export interface Place { id: string; name: string; type: 'town' | 'castle' | 'port' | 'village'; realm: string; culture: Cul; biome: string; x: number; z: number; parent?: string; goods: string[]; yard: number; prosperity: number; notables: { name: string; gender: 'male' | 'female'; role: string }[] }
const mulberry = (a: number) => (): number => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Capital anchors, and how the seed names are shared where one people has three realms. */
const REALMS: { id: string; c: Cul; home: string; hx: number; hz: number; towns: string[]; ports: string[]; keeps: number; seats: string[] }[] = [
  { id: 'aurelia_north', c: 'aurelia', home: 'town_ostia', hx: 8, hz: -36, towns: ['Aurelon', 'Cassia', 'Valeria'], ports: ['Ostium Bay'], keeps: 8, seats: ['Lapis Ver', 'Murus Altus'] },
  { id: 'aurelia_south', c: 'aurelia', home: 'town_pethra', hx: 24, hz: 40, towns: ['Solmaris', 'Syrum'], ports: ['Portus Solis', 'Thalassia'], keeps: 7, seats: ['Arx Solis'] },
  { id: 'aurelia_west', c: 'aurelia', home: 'town_voren', hx: -46, hz: 40, towns: ['Vorenum', 'Lycaon'], ports: ['Marmor Dock'], keeps: 8, seats: ['Ferrum Gate', 'Castrum Ruber'] },
  { id: 'brevand', c: 'brevand', home: 'town_meroc', hx: -138, hz: 58, towns: SEED_PLACES.brevand.towns, ports: SEED_PLACES.brevand.ports, keeps: 9, seats: SEED_PLACES.brevand.castles },
  { id: 'qazari', c: 'qazari', home: 'town_qazar', hx: 92, hz: 122, towns: SEED_PLACES.qazari.towns, ports: SEED_PLACES.qazari.ports, keeps: 8, seats: SEED_PLACES.qazari.castles },
  { id: 'gaeloc', c: 'gaeloc', home: 'town_dorn', hx: -124, hz: -34, towns: SEED_PLACES.gaeloc.towns, ports: SEED_PLACES.gaeloc.ports, keeps: 8, seats: SEED_PLACES.gaeloc.castles },
  { id: 'volgrad', c: 'volgrad', home: 'town_volgrad', hx: 44, hz: -132, towns: SEED_PLACES.volgrad.towns, ports: SEED_PLACES.volgrad.ports, keeps: 8, seats: SEED_PLACES.volgrad.castles },
  { id: 'khorgan', c: 'khorgan', home: 'town_urkhun', hx: 142, hz: -20, towns: SEED_PLACES.khorgan.towns, ports: SEED_PLACES.khorgan.ports, keeps: 8, seats: SEED_PLACES.khorgan.castles },
  { id: 'skarheim', c: 'skarheim', home: 'town_skarheim', hx: -86, hz: -142, towns: SEED_PLACES.skarheim.towns, ports: SEED_PLACES.skarheim.ports, keeps: 8, seats: ['Drift-Ey', ...SEED_PLACES.skarheim.castles] },
];
const HOME_NAME: Record<string, string> = { town_ostia: 'Aurelon', town_pethra: 'Portus Solis', town_voren: 'Vorenum', town_meroc: 'Brevamont', town_qazar: 'Bandar-Qazar', town_dorn: 'Gaeloc', town_volgrad: 'Volgrad', town_urkhun: 'Khorgan-Or', town_skarheim: 'Skarheim' };
/** Keep ids of the first campaign so old references still find their castle. */
const KEEP_ID: Record<string, string> = { aurelia_north: 'cas_north', aurelia_south: 'cas_south', aurelia_west: 'cas_west', brevand: 'cas_brevand', qazari: 'cas_qazari', gaeloc: 'cas_gaeloc', volgrad: 'cas_volgrad', khorgan: 'cas_khorgan', skarheim: 'cas_skarheim' };
const PRODUCE: Record<Cul, string[]> = {
  aurelia: ['good_grain', 'good_olives', 'good_grapes', 'good_clay', 'good_iron_ore', 'good_silver_ore', 'good_flax', 'animal_sheep'], brevand: ['good_grain', 'good_grapes', 'good_wool', 'good_timber', 'good_iron_ore', 'animal_hog', 'good_butter', 'good_cheese'],
  qazari: ['good_dates', 'good_raw_silk', 'good_salt', 'good_olives', 'good_clay', 'good_flax', 'animal_sheep', 'good_silver_ore'], gaeloc: ['good_timber', 'good_wool', 'good_flax', 'good_hides', 'animal_hog', 'good_silver_ore', 'good_cheese', 'good_grain'],
  volgrad: ['good_fur', 'good_grain', 'good_timber', 'good_flax', 'good_hides', 'good_charcoal', 'good_iron_ore', 'animal_cow'], khorgan: ['good_wool', 'good_hides', 'animal_sheep', 'animal_cow', 'good_butter', 'good_salt', 'good_raw_silk', 'good_meat'], skarheim: ['good_timber', 'good_iron_ore', 'good_fur', 'good_wool', 'animal_hog', 'good_charcoal', 'good_tar', 'good_amber'],
};
const ROLES: Record<Cul, string[]> = { aurelia: ['archon', 'artisan', 'merchant'], brevand: ['gentry', 'artisan', 'merchant'], qazari: ['merchant_prince', 'scholar', 'artisan'], gaeloc: ['highland_lord', 'seer', 'artisan'], volgrad: ['noble', 'guard_chief', 'merchant'], khorgan: ['tumen_leader', 'artisan', 'merchant'], skarheim: ['shieldmaiden', 'artisan', 'merchant'] };

export function buildWorld(): Place[] {
  const r = mulberry(20847);
  const ok = (x: number, z: number): boolean => { const h = getCampaignHeight(x, z); return h > 0.75 && h < 8.6 && riverDistance(x, z) > 4 && Math.abs(getCampaignHeight(x + 2, z) - h) < 1.6 && Math.abs(getCampaignHeight(x, z + 2) - h) < 1.6; };
  const deepNear = (x: number, z: number): number => { for (let d = 3; d < 22; d += 2) for (let a = 0; a < 20; a++) if (getCampaignHeight(x + Math.cos(a / 3.183) * d, z + Math.sin(a / 3.183) * d) < -0.6) return d; return 99; };
  const cells: { x: number; z: number; realm: number; sea: number }[] = [];
  for (let x = -WORLD_HALF_SIZE + 10; x < WORLD_HALF_SIZE; x += 3) for (let z = -WORLD_HALF_SIZE + 10; z < WORLD_HALF_SIZE; z += 3) if (ok(x, z)) cells.push({ x, z, realm: 0, sea: deepNear(x, z) });
  // Weighted borders: nudge each realm's reach until its land matches the places it must hold
  const want = REALMS.map((m) => m.towns.length + m.ports.length + m.keeps);
  const sum = want.reduce((a, b) => a + b, 0);
  const w = REALMS.map(() => 0);
  for (let it = 0; it < 220; it++) {
    const got = REALMS.map(() => 0);
    cells.forEach((c) => { let best = 1e9; REALMS.forEach((m, i) => { const d = Math.hypot(c.x - m.hx, c.z - m.hz) - w[i]; if (d < best) { best = d; c.realm = i; } }); got[c.realm]++; });
    got.forEach((g, i) => { w[i] += (want[i] / sum - g / cells.length) * 90; });
  }
  const used = new Set<string>(REALMS.flatMap((m) => [...m.towns, ...m.ports, ...m.seats]));
  Object.values(SEED_PLACES).forEach((p) => p.villages.forEach((v) => used.add(v)));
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
  const add = (m: (typeof REALMS)[number], name: string, type: Place['type'], x: number, z: number, rest: Partial<Place> = {}): Place => {
    const goods = PRODUCE[m.c];
    const id = rest.id ?? `${type === 'village' ? 'vil' : type === 'castle' ? 'cas' : 'town'}_${slug(name)}`;
    const biome = getCampaignBiome(x, z);
    const p: Place = { id, name, type, realm: m.id, culture: m.c, biome: biome === 'sea' ? 'coast' : biome, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, goods: rest.goods ?? [goods[out.length % goods.length], goods[(out.length + 3) % goods.length]], yard: rest.yard ?? 0, prosperity: rest.prosperity ?? 0, notables: rest.notables ?? [], ...(rest.parent ? { parent: rest.parent } : {}) };
    out.push(p);
    return p;
  };
  // Capitals first, then harbours, inland towns and the ring of castles
  REALMS.forEach((m) => {
    const port = m.ports.includes(HOME_NAME[m.home]);
    const isHarbour = port || ['Volgrad', 'Brevamont', 'Skarheim'].includes(HOME_NAME[m.home]);
    const best = cells.filter((c) => (!isHarbour || c.sea < 14)).sort((a, b) => Math.hypot(a.x - m.hx, a.z - m.hz) - Math.hypot(b.x - m.hx, b.z - m.hz))[0];
    add(m, HOME_NAME[m.home], port ? 'port' : 'town', best.x, best.z, { id: m.home, yard: port ? 3 : isHarbour ? 2 : 0, prosperity: 5600, notables: people(m.c, ROLES[m.c]) });
  });
  const spread = (ri: number, gap: number, score: (c: (typeof cells)[number]) => number): (typeof cells)[number] => {
    let best: (typeof cells)[number] | null = null;
    let top = -1e9;
    cells.forEach((c) => { if (c.realm !== ri) return; const d = near(c.x, c.z); if (d < gap) return; const v = score(c) + Math.min(d, 46); if (v > top) { top = v; best = c; } });
    if (!best) throw new Error(`no ground left in ${REALMS[ri].id} at gap ${gap}`);
    return best;
  };
  REALMS.forEach((m, ri) => m.ports.filter((n) => n !== HOME_NAME[m.home]).forEach((n, i) => {
    let coast = cells.filter((c) => c.realm === ri && c.sea < 13 && near(c.x, c.z) > 16);
    if (!coast.length) coast = cells.filter((c) => c.sea < 13 && near(c.x, c.z) > 22).sort((a, b) => Math.hypot(a.x - m.hx, a.z - m.hz) - Math.hypot(b.x - m.hx, b.z - m.hz)).slice(0, 6);
    const c = coast.map((x) => ({ x, v: Math.min(60, near(x.x, x.z)) - x.sea * 0.4 })).sort((a, b) => b.v - a.v)[0].x;
    add(m, n, 'port', c.x, c.z, { yard: 1 + ((i + ri) % 3), prosperity: 3600 + Math.round(r() * 1800), notables: people(m.c, ['port_warden', ...ROLES[m.c].slice(1)]) });
  }));
  REALMS.forEach((m, ri) => m.towns.filter((n) => n !== HOME_NAME[m.home]).forEach((n) => { const c = spread(ri, 18, (q) => -Math.hypot(q.x - m.hx, q.z - m.hz) * 0.12 + (q.sea > 20 ? 6 : 0)); add(m, n, 'town', c.x, c.z, { prosperity: 3200 + Math.round(r() * 2200), notables: people(m.c, ROLES[m.c]) }); }));
  REALMS.forEach((m, ri) => { for (let i = 0; i < m.keeps; i++) {
    const name = m.seats[i] ?? fresh(m.c, 'keep');
    const c = name === 'Drift-Ey' ? cells.filter((q) => q.realm === ri && q.sea < 8 && near(q.x, q.z) > 14).sort((a, b) => a.x - b.x)[0] : spread(ri, 12, () => r() * 6);
    add(m, name, 'castle', c.x, c.z, { ...(i === (name === 'Drift-Ey' ? 9 : m.id === 'skarheim' ? 1 : 0) ? { id: KEEP_ID[m.id] } : {}), yard: name === 'Drift-Ey' ? 1 : 0, prosperity: 1100 + Math.round(r() * 700) });
  } });
  // Villages: three to a town, the rest to castles, on ground their lord can see
  const lords = out.slice();
  const castles = lords.filter((p) => p.type === 'castle');
  let extra = 270 - (lords.length - castles.length) * 3 - castles.length;
  const seeds = Object.fromEntries(Object.entries(SEED_PLACES).map(([k, v]) => [k, [...v.villages]])) as Record<Cul, string[]>;
  lords.forEach((p) => {
    const m = REALMS.find((q) => q.id === p.realm)!;
    const n = p.type === 'castle' ? 1 + (extra > 0 ? (extra--, 1) : 0) : 3;
    for (let i = 0; i < n; i++) {
      let c: { x: number; z: number } | null = null;
      for (let gap = 8.5; !c && gap > 4.5; gap -= 0.8) {
        const opts = cells.filter((q) => { const d = Math.hypot(q.x - p.x, q.z - p.z); return d > 8 && d < 26 && near(q.x, q.z) > gap; }).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
        if (opts.length) c = opts[Math.floor(r() * Math.min(5, opts.length))];
      }
      if (!c) throw new Error(`no village ground by ${p.name}`);
      const goods = PRODUCE[p.culture];
      const coastal = deepNear(c.x, c.z) < 9;
      const main = coastal && r() < 0.7 ? 'good_fish' : goods[(out.length * 3 + i) % goods.length];
      const name = seeds[p.culture].shift() ?? fresh(p.culture, 'place');
      add(m, name, 'village', c.x + (r() - 0.5), c.z + (r() - 0.5), { parent: p.id, goods: main === 'good_grain' ? ['good_grain'] : [main, 'good_grain'], prosperity: 320 + Math.round(r() * 320), notables: people(p.culture, r() < 0.45 ? ['headman', 'gentry'] : ['headman']) });
    }
  });
  // Towns trade in what their own villages bring, so workshops always have a source nearby
  lords.forEach((p) => { p.goods = [...new Set([...out.filter((v) => v.parent === p.id).flatMap((v) => v.goods), ...p.goods])].slice(0, 5); });
  void RIVERS;
  return out;
}
if (process.argv[1]?.endsWith('world.mts')) { const w = buildWorld(); const n = (t: string): number => w.filter((p) => p.type === t).length; console.log(n('town'), n('port'), n('castle'), n('village'), w.filter((p) => p.type === 'village').slice(0, 300).map((p) => p.name).join(' ')); }
