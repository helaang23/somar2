import * as THREE from 'three';
import type { Plan } from '../core/walk';
import type { BannerConfig, BiomeType, CultureId } from '../data/types';
import { CULTURES } from '../data/cultures';
import { mergeStatic } from './Foliage';
import { box, buildGreatHall, buildShipMesh, crenels, cyl, gable, put, type PropKit } from './models';
import { mulberry32 } from './noise';
import { barrel as makeBarrel, cart, clutter, crate as makeCrate, hayHeap, pavedFloor, pitchedRoof, stalks, tint, trim } from './TownDressing';

/** Dressing for the walkable districts. Solid things stand exactly on the boxes of the floor plan. */
export interface StreetSet { root: THREE.Group; torches: THREE.Vector3[]; water: boolean }
export interface StreetStyle { culture: CultureId; biome: BiomeType; banner: BannerConfig; seed: number; port: boolean; rank: 'town' | 'castle' | 'village' }

/** Fired tiles, shingles and slate, dark with soot and rain; one is drawn per house. */
const ROOF: Partial<Record<CultureId, number[]>> = { aurelia: [0x8a4f3c, 0x744538, 0x68503f, 0x7e5642], brevand: [0x7a5f45, 0x695443, 0x84593f, 0x5f5a52], volgrad: [0x5a6068, 0x4f545c, 0x6a625a, 0x5e564e] };
const TILES = [0x86563c, 0x6f4d3b, 0x7a5a42, 0x5f5348];
/** Limewash over daub: cream, ochre, ash and a tired rose. */
const LIME = [0xcdbb98, 0xc4a878, 0xbfb6a2, 0xc6a890, 0xd2c6a8];
const FLAT: BiomeType[] = ['desert'];

export function buildStreet(kit: PropKit, plan: Plan, o: StreetStyle): StreetSet {
  const root = new THREE.Group();
  const g = new THREE.Group();
  const { oak, darkOak, steel, leather, brass } = kit.mats;
  const dry = FLAT.includes(o.biome);
  const stone = dry ? kit.dryAshlar : kit.ashlar;
  const wall = kit.plaster;
  const rng = mulberry32(o.seed + plan.id.length * 97);
  const tiles = ROOF[o.culture] ?? TILES;
  const hang = (u: THREE.Object3D) => (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): void => { put(u, geo, mat, x, y, z, rx, ry, rz); };
  const lay = hang(g);
  /** Thresholds of the houses, kept clear of stores. */
  const sills: { x: number; z: number }[] = [];
  const dark = kit.roof(0x5c4636);
  const torches: THREE.Vector3[] = [];
  const { x: hx, z: hz } = plan.half;

  const lamp = (x: number, y: number, z: number): void => {
    put(g, cyl(0.12, 0.07, 0.26, 8), kit.glow, x, y, z).castShadow = false;
    torches.push(new THREE.Vector3(x, y + 0.2, z));
  };
  const barrel = (x: number, z: number, k = 1): void => makeBarrel(lay, kit, x, z, k);
  const crate = (x: number, z: number, s: number, y = 0): void => makeCrate(lay, kit, x, z, s, y, rng() * 0.4);
  /** Glazed opening set back between shutters, lintel and sill; `z` is the face of the wall. */
  const opening = (u: THREE.Object3D, x: number, y: number, z: number): void => {
    put(u, trim(0.64, 0.84, 0.04), kit.glow, x, y, z).castShadow = false;
    put(u, trim(0.05, 0.84, 0.05), darkOak, x, y, z + 0.03);
    put(u, trim(0.64, 0.05, 0.05), darkOak, x, y + 0.1, z + 0.03);
    [-1, 1].forEach((s) => {
      put(u, trim(0.09, 0.92, 0.2), darkOak, x + s * 0.35, y, z + 0.09);
      put(u, trim(0.3, 0.88, 0.05), oak, x + s * 0.56, y, z + 0.13, 0, -s * 0.16);
    });
    put(u, trim(0.94, 0.12, 0.24), darkOak, x, y + 0.48, z + 0.11);
    put(u, trim(1, 0.1, 0.3), stone, x, y - 0.47, z + 0.14);
  };
  /** Plank door sunk between its posts, with strap hinges and a step. */
  const entry = (u: THREE.Object3D, x: number, z: number): void => {
    put(u, trim(1.06, 2.1, 0.05), oak, x, 1.13, z + 0.01);
    [0.6, 1.65].forEach((y) => put(u, trim(0.8, 0.07, 0.03), leather, x - 0.1, y, z + 0.05));
    [-1, 1].forEach((s) => put(u, trim(0.2, 2.3, 0.3), darkOak, x + s * 0.62, 1.15, z + 0.12));
    put(u, trim(1.6, 0.24, 0.36), darkOak, x, 2.32, z + 0.14);
    put(u, trim(1.5, 0.16, 0.6), stone, x, 0.08, z + 0.3);
  };
  /** Town house with its door on `face`: 0 south, 1 east, 2 north, 3 west. */
  const house = (x: number, z: number, w: number, d: number, h: number, face: number): void => {
    const u = new THREE.Group();
    u.position.set(x, 0, z);
    u.rotation.y = (face * Math.PI) / 2;
    const limed = rng() > 0.35 || dry;
    const lime = LIME[Math.floor(rng() * LIME.length)];
    const wash = (geo: THREE.BufferGeometry): THREE.BufferGeometry => tint(geo, lime);
    const front = d / 2;
    const doorX = (rng() - 0.5) * w * 0.35;
    const color = tiles[Math.floor(rng() * tiles.length)];
    // Upper storeys of timbered houses lean out over the street
    const storey = Math.min(2.75, h - 0.9);
    const jetty = limed && !dry && h > 4.2 ? 0.24 : 0;
    const base = limed && rng() > 0.45 ? stone : null;
    put(u, box(w + 0.16, 0.6, d + 0.16), stone, 0, 0.3, 0);
    if (dry) {
      put(u, box(w, h, d), wall, 0, h / 2, 0);
      put(u, box(w + 0.2, 0.3, d + 0.2), wall, 0, h + 0.1, 0);
      crenels(u, wall, -w / 2, front, w / 2, front, h + 0.2, 0.5, 0.4, 0.25);
      for (let i = 0; i < 4; i++) put(u, cyl(0.07, 0.07, 0.7, 6), darkOak, -w / 2 + ((i + 0.5) * w) / 4, h - 0.5, front + 0.2, Math.PI / 2);
    } else {
      if (!limed) put(u, box(w, h, d), stone, 0, h / 2, 0);
      else {
        put(u, base ? box(w, storey, d) : wash(box(w, storey, d)), base ?? kit.daub, 0, storey / 2, 0);
        put(u, wash(box(w, h - storey, d + jetty)), kit.daub, 0, (h + storey) / 2, jetty / 2);
      }
      const top = front + jetty;
      const gabled = rng() > 0.55 && w < 6.6;
      const rise = gabled ? w * 0.42 : d * (0.34 + rng() * 0.08);
      if (gabled) {
        put(u, limed ? wash(gable(w - 0.04, rise, d + jetty)) : gable(w - 0.04, rise, d), limed ? kit.daub : stone, 0, h, jetty / 2);
        pitchedRoof(hang(u), kit, { len: d + jetty + 0.8, span: w, rise, y: h, over: 0.3, color, seed: x * 3 + z, z: jetty / 2, turn: true });
        const a = Math.atan2(rise, w / 2);
        const l = w / 2 / Math.cos(a) + 0.35;
        [-1, 1].forEach((s) => put(u, box(l, 0.2, 0.1), darkOak, (s * w) / 4 + s * 0.08, h + rise / 2 - 0.12, top + 0.32, 0, 0, -s * a));
        if (limed) { put(u, trim(0.16, rise * 0.9, 0.14), oak, 0, h + rise * 0.45, top + 0.05); put(u, trim(w * 0.5, 0.15, 0.14), oak, 0, h + rise * 0.48, top + 0.05); }
      } else {
        const ends = gable(d + jetty - 0.04, rise, w - 0.04).rotateY(Math.PI / 2);
        put(u, limed ? wash(ends) : ends, limed ? kit.daub : stone, 0, h, jetty / 2);
        pitchedRoof(hang(u), kit, { len: w + 0.3, span: d + jetty, rise, y: h, over: 0.45, color, seed: x * 3 + z, z: jetty / 2 });
        for (let i = 0; i < 6; i++) put(u, trim(0.1, 0.12, 0.4), darkOak, -w / 2 + ((i + 0.5) * w) / 6, h - 0.09, top + 0.2);
      }
      if (limed) {
        const y0 = base ? storey : 0.6;
        const tall = h - y0;
        const posts = (k: number, lo: number, hi: number, z1: number): void => { put(u, trim(0.18, hi - lo, 0.14), oak, k * (w / 2 - 0.09), (lo + hi) / 2, z1); };
        [-1, -0.19, 0.19, 1].forEach((k) => { posts(k, storey, h, top + 0.05); if (!base && Math.abs(k * w * 0.5 - doorX) > 0.85) posts(k, 0.6, storey, front + 0.05); });
        put(u, trim(w, 0.2, 0.16), oak, 0, h - 0.1, top + 0.05);
        put(u, trim(w, 0.24, 0.2 + jetty), oak, 0, storey + 0.02, front + 0.05 + jetty / 2);
        if (jetty) for (let i = 0; i < 7; i++) put(u, trim(0.12, 0.14, jetty + 0.12), oak, -w / 2 + ((i + 0.5) * w) / 7, storey - 0.17, front + jetty / 2 + 0.05);
        if (tall > 1.4) [-1, 1].forEach((k) => put(u, trim(0.14, (h - storey) * 1.02, 0.1), oak, k * (w / 2 - 0.36), (h + storey) / 2, top + 0.045, 0, 0, k * 0.24));
      }
      const cx = w * 0.28;
      put(u, box(0.62, rise + 1.1, 0.62), stone, cx, h + (rise + 1.1) / 2, -d * 0.2);
      put(u, box(0.76, 0.14, 0.76), stone, cx, h + rise + 1.12, -d * 0.2);
    }
    entry(u, doorX, front);
    [-1, 1].forEach((k) => {
      const wx = k * w * 0.27;
      if (h - storey > 1.3) opening(u, wx, storey + (h - storey) * 0.52, front + jetty);
      if (Math.abs(wx - doorX) > 1.45) opening(u, wx, 1.65, front);
    });
    const at = new THREE.Vector3(doorX, 0, front).applyAxisAngle(new THREE.Vector3(0, 1, 0), u.rotation.y);
    sills.push({ x: x + at.x, z: z + at.z });
    g.add(u);
  };
  /** Closes one side of the square with a terrace of houses, leaving the named gaps. */
  const terrace = (side: 'n' | 's' | 'e' | 'w', gaps: number[], lo = 3.6, hi = 6.2): void => {
    const along = side === 'n' || side === 's' ? hx : hz;
    const depth = 6;
    let p = -along - 1;
    while (p < along + 1) {
      const w = 5 + rng() * 2.4;
      const mid = p + w / 2;
      const gap = gaps.find((v) => Math.abs(v - mid) < w / 2 + 1.5);
      if (gap !== undefined) { p = Math.max(gap + 2.1, p + 0.5); continue; }
      const h = lo + rng() * (hi - lo);
      if (side === 'n') house(mid, -hz - depth / 2 - 0.15, w, depth, h, 0);
      if (side === 's') house(mid, hz + depth / 2 + 0.15, w, depth, h, 2);
      if (side === 'w') house(-hx - depth / 2 - 0.15, mid, w, depth, h, 1);
      if (side === 'e') house(hx + depth / 2 + 0.15, mid, w, depth, h, 3);
      p += w + 0.05;
    }
  };
  /** Stone archway standing over a door of the plan. */
  const arch = (x: number, z: number, big = false): void => {
    const side = Math.abs(x) > hx - 1.5 && Math.abs(z) < hz - 1.5;
    const yaw = side ? Math.PI / 2 : 0;
    const k = big ? 1.7 : 1;
    // A curtain wall is solid, so there the whole arch stands proud of it
    const [sunk, leaf] = plan.id === 'courtyard' ? [-0.1, 0.04] : [0.5, 0.42];
    const u = new THREE.Group();
    u.position.set(side ? Math.sign(x) * (hx + sunk) : x, 0, side ? z : Math.sign(z) * (hz + sunk));
    u.rotation.y = yaw;
    [-1, 1].forEach((s) => put(u, box(0.8 * k, 3.2 * k, 1.1 * k), stone, s * 1.5 * k, 1.6 * k, 0));
    put(u, box(4.2 * k, 0.9 * k, 1.2 * k), stone, 0, 3.4 * k, 0);
    put(u, box(2.3 * k, 3 * k, 0.16), darkOak, 0, 1.5 * k, side ? Math.sign(x) * leaf : Math.sign(z) * leaf);
    if (big) crenels(u, stone, -3.4, 0, 3.4, 0, 6.5, 0.7, 0.8, 0.6);
    g.add(u);
    lamp(side ? Math.sign(x) * (hx - 0.1) : x - 1.6 * k, 2.4, side ? z - 1.6 : Math.sign(z) * (hz - 0.1));
  };
  const curtain = (h: number): void => {
    [[-hx - 1, 0, 2, hz * 2 + 4], [hx + 1, 0, 2, hz * 2 + 4], [0, -hz - 1, hx * 2 + 4, 2], [0, hz + 1, hx * 2 + 4, 2]].forEach(([x, z, w, d]) => put(g, box(w, h, d), stone, x, h / 2, z));
    crenels(g, stone, -hx, -hz, hx, -hz, h, 0.8, 0.9, 0.5);
    crenels(g, stone, -hx, hz, hx, hz, h, 0.8, 0.9, 0.5);
    crenels(g, stone, -hx, -hz, -hx, hz, h, 0.8, 0.9, 0.5);
    crenels(g, stone, hx, -hz, hx, hz, h, 0.8, 0.9, 0.5);
    [-1, 1].forEach((a) => [-1, 1].forEach((b) => put(g, cyl(2.4, 2.7, h + 3.4, 16), stone, a * (hx + 1), (h + 3.4) / 2, b * (hz + 1))));
  };
  const well = (x: number, z: number, r: number): void => {
    put(g, cyl(r, r * 1.05, 0.9, 18), stone, x, 0.45, z);
    put(g, cyl(r * 0.78, r * 0.78, 0.04, 18), steel, x, 0.92, z);
    [-1, 1].forEach((s) => put(g, box(0.16, 2.4, 0.16), darkOak, x + s * r * 0.86, 1.4, z));
    pitchedRoof(lay, kit, { len: r * 1.9, span: r * 2, rise: r * 0.55, y: 2.5, over: 0.25, color: tiles[2], seed: 3, x, z, turn: true });
    put(g, box(0.14, 0.14, r * 1.7), darkOak, x, 2.5, z);
    put(g, cyl(0.09, 0.09, r * 1.7, 8), oak, x, 2.05, z, 0, 0, Math.PI / 2);
  };
  const fountain = (x: number, z: number): void => {
    put(g, cyl(2.15, 2.25, 0.7, 24), stone, x, 0.35, z);
    put(g, cyl(1.9, 1.9, 0.05, 24), steel, x, 0.7, z);
    put(g, cyl(0.35, 0.5, 2.4, 14), stone, x, 1.2, z);
    put(g, cyl(0.95, 0.4, 0.35, 18), stone, x, 2.1, z);
    put(g, new THREE.SphereGeometry(0.34, 14, 10), brass, x, 2.65, z);
  };
  const cloths: THREE.Mesh[] = [];
  const stall = (x: number, z: number, i: number): void => {
    put(g, box(1.5, 0.12, 3.3), oak, x, 0.92, z);
    [-1, 1].forEach((a) => [-1, 1].forEach((b) => put(g, box(0.09, 2.5, 0.09), oak, x + a * 0.85, 1.25, z + b * 1.65)));
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 3.9, 6, 8), kit.plainCloth([o.banner.primaryColor, o.banner.secondaryColor, '#8a6a3a', '#3b5a63'][i % 4], 0.03));
    cloth.rotation.x = -Math.PI / 2;
    cloth.position.set(x, 2.55, z);
    cloth.castShadow = true;
    cloths.push(cloth);
    for (let n = 0; n < 9; n++) {
      const zz = z - 1.35 + (n % 5) * 0.66;
      const xx = x + (n > 4 ? 0.42 : -0.35);
      if (i % 3 === 0) put(g, tint(new THREE.SphereGeometry(0.1 + rng() * 0.04, 8, 6), n % 2 ? 0x9c4a2c : 0x8c8038), kit.daub, xx, 1.1, zz);
      else if (i % 3 === 1) put(g, tint(cyl(0.1, 0.14, 0.3, 10), n % 2 ? 0x94603f : 0x857a68, (_x, y) => 0.8 + y), kit.daub, xx, 1.13, zz);
      else put(g, box(0.42, 0.16, 0.5), n % 2 ? leather : dark, xx, 1.06, zz, 0, rng() * 0.5);
    }
    crate(x + 0.2, z + 2.3, 0.6);
  };
  const flag = (x: number, y: number, z: number, yaw: number, w = 1.2, h = 2.8): void => {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 5, 8), cloth);
    f.position.set(x, y, z);
    f.rotation.y = yaw;
    f.castShadow = true;
    cloths.push(f);
  };
  const cloth = kit.banner(o.banner, 0.04, 'top');
  const dummy = (x: number, z: number): void => {
    put(g, cyl(0.08, 0.1, 1.9, 8), darkOak, x, 0.95, z);
    put(g, cyl(0.3, 0.24, 0.8, 12), leather, x, 1.2, z);
    put(g, box(1.3, 0.1, 0.1), darkOak, x, 1.45, z);
    put(g, new THREE.SphereGeometry(0.17, 10, 8), leather, x, 1.95, z);
  };
  const rack = (x: number, z: number, w: number, d: number): void => {
    const long = w > d;
    put(g, box(w, 0.12, long ? 0.2 : d), darkOak, x, 0.35, z);
    put(g, box(long ? w : 0.2, 0.12, long ? 0.2 : d), darkOak, x, 1.35, z);
    const n = Math.floor(Math.max(w, d) / 0.45);
    for (let i = 0; i < n; i++) {
      const k = -Math.max(w, d) / 2 + (i + 0.5) * 0.45;
      put(g, cyl(0.03, 0.03, 2.2, 6), oak, x + (long ? k : 0), 1.1, z + (long ? 0 : k), long ? 0.12 : 0, 0, long ? 0 : 0.12);
      put(g, new THREE.ConeGeometry(0.06, 0.32, 6), steel, x + (long ? k : 0.13), 2.3, z + (long ? 0.13 : k));
    }
  };
  /** Room shell: floor, four walls with one door to the south, beams overhead. */
  const room = (h: number, mat: THREE.Material): void => {
    put(g, box(hx * 2 + 2, 0.3, hz * 2 + 2), plan.id === 'tavern' ? oak : stone, 0, -0.15, 0);
    [-1, 1].forEach((s) => { put(g, box(0.6, h, hz * 2 + 1.2), mat, s * (hx + 0.3), h / 2, 0); put(g, box(hx - 1.1, h, 0.6), mat, s * (hx / 2 + 0.6), h / 2, hz + 0.3); });
    put(g, box(hx * 2 + 1.2, h, 0.6), mat, 0, h / 2, -hz - 0.3);
    put(g, box(2.5, h - 2.5, 0.6), mat, 0, 2.5 + (h - 2.5) / 2, hz + 0.3);
    put(g, box(2.3, 2.5, 0.16), darkOak, 0, 1.25, hz + 0.25);
    for (let z = -hz + 1.4; z < hz; z += 2.9) put(g, box(hx * 2, 0.32, 0.32), darkOak, 0, h - 0.35, z);
    put(g, box(hx * 2 + 1.2, 0.3, hz * 2 + 1.2), darkOak, 0, h + 0.1, 0);
  };

  // Towns and castles are paved; a village keeps its trodden earth
  if (!plan.indoor && plan.id !== 'green') {
    const quay = plan.id === 'alley' && o.port;
    root.add(pavedFloor(kit, plan, { x: quay ? -3 : 0, w: hx * 2 + (quay ? 7.2 : 14), d: hz * 2 + 14, green: !dry && o.biome !== 'snow', color: dry ? 0xffdfae : 0xffffff }));
    // A yard wall closes every gap between the houses
    if (plan.id !== 'courtyard') {
      [-1, 1].forEach((s) => put(g, box(hx * 2 + 8, 4.4, 0.7), stone, 0, 2.2, s * (hz + 3.4)));
      put(g, box(0.7, 4.4, hz * 2 + 8), stone, -hx - 3.4, 2.2, 0);
      if (!quay) put(g, box(0.7, 4.4, hz * 2 + 8), stone, hx + 3.4, 2.2, 0);
    }
  }
  let water = false;
  switch (plan.id) {
    case 'ring': {
      if (o.rank === 'castle') { crenels(g, stone, -hx - 3.4, -hz - 3.4, hx + 3.4, -hz - 3.4, 4.4, 0.8, 0.9, 0.5); [-1, 1].forEach((k) => put(g, cyl(2.4, 2.6, 9, 14), stone, k * (hx + 2.6), 4.5, -hz - 2.6)); break; }
      terrace('w', [], 4.4, 6.4);
      terrace('e', [], 4.4, 6.4);
      terrace('n', [], 4.4, 6.4);
      terrace('s', [], 4.4, 6.4);
      crate(-hx + 0.6, -6, 1.1); crate(-hx + 0.7, -4.7, 0.8); barrel(hx - 0.6, 4); barrel(hx - 0.5, 5.1); barrel(hx - 0.6, -11);
      break;
    }
    case 'gate': {
      terrace('w', [-6]);
      terrace('e', [-6]);
      terrace('n', [0]);
      put(g, box(9, 8, 3), stone, -8.6, 4, hz + 2.2);
      put(g, box(9, 8, 3), stone, 8.6, 4, hz + 2.2);
      [-1, 1].forEach((s) => put(g, cyl(2.3, 2.5, 11.5, 16), stone, s * 5.4, 5.7, hz + 1.8));
      crenels(g, stone, -12, hz + 1, 12, hz + 1, 8, 0.8, 0.9, 0.5);
      arch(0, hz, true);
      plan.doors.slice(1).forEach((d) => arch(d.x, d.z));
      well(0, -4, 1.55);
      // Hay cart, trough and stores on their boxes
      cart(lay, kit, -8.4, 9, 'hay', o.seed + 5);
      stall(8.8, 3, 1);
      crate(-9.4, -14.6, 1.1); crate(-9.2, -13.2, 0.9); crate(-9.4, -14.6, 0.7, 1.1); barrel(-8.4, -13.8);
      barrel(9, -13.4); barrel(9.5, -12.4); barrel(8.7, -12.5);
      flag(-3.4, 5.6, hz - 0.6, Math.PI); flag(3.4, 5.6, hz - 0.6, Math.PI);
      break;
    }
    case 'market': {
      terrace('n', [0, 8], 4.2, 7);
      terrace('s', [0], 4.2, 7);
      terrace('e', [-4], 4.2, 7);
      terrace('w', [-4], 4.2, 7);
      plan.doors.forEach((d) => arch(d.x, d.z, d.to === 'keep'));
      fountain(0, 0);
      plan.boxes.slice(1).forEach((b, i) => stall(b.x, b.z, i));
      flag(-3.6, 4.6, -hz + 0.2, 0); flag(3.6, 4.6, -hz + 0.2, 0);
      break;
    }
    case 'tavern': {
      room(4.4, wall);
      // Counter, shelves and kegs
      put(g, box(8, 1.05, 0.9), darkOak, -2, 0.52, -5); put(g, box(8.3, 0.1, 1.15), oak, -2, 1.1, -5);
      [1.7, 2.4].forEach((y) => put(g, box(7, 0.08, 0.34), oak, -2, y, -hz + 0.2));
      for (let i = 0; i < 16; i++) put(g, cyl(0.07, 0.1, 0.28, 8), i % 3 ? leather : brass, -5.2 + i * 0.42, i % 2 ? 1.88 : 2.58, -hz + 0.2);
      [-0.9, 0.9, 2.7].forEach((x) => { put(g, cyl(0.42, 0.42, 1, 14), oak, 4.4 + x, 0.9, -hz + 0.7, Math.PI / 2); put(g, box(0.9, 0.42, 0.7), darkOak, 4.4 + x, 0.2, -hz + 0.7); });
      plan.boxes.slice(1, 5).forEach((b) => {
        put(g, cyl(0.98, 0.98, 0.1, 20), oak, b.x, 0.84, b.z); put(g, cyl(0.14, 0.3, 0.8, 8), darkOak, b.x, 0.4, b.z);
        [0.7, 2.6, 4.4].forEach((a) => put(g, cyl(0.24, 0.2, 0.5, 10), darkOak, b.x + Math.sin(a) * 0.95, 0.25, b.z + Math.cos(a) * 0.95));
        put(g, cyl(0.08, 0.07, 0.2, 8), brass, b.x + 0.3, 0.99, b.z); put(g, cyl(0.06, 0.08, 0.14, 8), kit.glow, b.x, 0.96, b.z - 0.2);
      });
      // Hearth on the east wall
      put(g, box(1.5, 4.2, 3.2), stone, 8.4, 2.1, -2.6); put(g, box(0.3, 1.3, 1.9), dark, 7.62, 0.75, -2.6); put(g, box(0.34, 0.3, 1.5), kit.ember, 7.6, 0.28, -2.6); put(g, box(1.8, 0.2, 3.5), darkOak, 8.2, 1.65, -2.6);
      torches.push(new THREE.Vector3(6.9, 1.2, -2.6));
      lamp(-3.5, 3.1, 0.4); lamp(3, 3.1, 3); lamp(-2, 2.9, -4.6);
      flag(-6, 2.9, -hz + 0.42, 0, 0.9, 1.5);
      break;
    }
    case 'keep': {
      const hall = buildGreatHall(kit, o.banner, { x: hx, z: hz }, true);
      root.add(hall.root);
      torches.push(...hall.torches);
      break;
    }
    case 'dungeon': {
      room(3.7, stone);
      const core = plan.boxes[0];
      put(g, box(core.w, 3.7, core.d), stone, core.x, 1.85, core.z);
      [-1, 1].forEach((s) => {
        for (let z = -11; z <= 7.2; z += 0.3) put(g, cyl(0.035, 0.035, 3.6, 6), steel, s * 6.2, 1.8, z);
        [0.5, 2.6].forEach((y) => put(g, box(0.1, 0.1, 18.4), steel, s * 6.2, y, -2));
        [-7, -3, 1, 5].forEach((z) => put(g, box(2.8, 3.7, 0.4), stone, s * 7.7, 1.85, z));
        [-9, -5, 3].forEach((z) => { put(g, tint(box(0.9, 0.16, 1.8), 0x8a7040), kit.straw, s * 8.4, 0.08, z); stalks(lay, kit, s * 8.4, 0.17, z, 0.5, 0.95, 46, rng); });
        [-6, 3].forEach((z) => lamp(s * 2.75, 2.3, z));
      });
      crate(4.4, 10.8, 1.1); barrel(-3.4, -10.9);
      put(g, box(1.3, 0.1, 0.7), oak, 4.4, 1.16, 10.8);
      break;
    }
    case 'arena': {
      terrace('n', []); terrace('e', []); terrace('w', []); terrace('s', [0]);
      arch(0, hz);
      rack(-11.6, -9, 3, 1.4); rack(11.6, -9, 3, 1.4);
      plan.boxes.slice(2).forEach((b) => dummy(b.x, b.z));
      // Low rail round the sparring ring
      for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; if (Math.abs(a - Math.PI * 2) < 0.35 || a < 0.35) continue; put(g, cyl(0.06, 0.07, 0.5, 6), oak, Math.sin(a) * 3.6, 0.25, -3.4 + Math.cos(a) * 3.6); }
      flag(-5, 4.4, -hz + 0.2, 0); flag(5, 4.4, -hz + 0.2, 0);
      break;
    }
    case 'smithy': {
      terrace('n', []); terrace('e', []); terrace('w', []); terrace('s', [0]);
      arch(0, hz);
      // Open forge under a lean-to
      put(g, box(3.6, 1, 2.6), stone, -7.6, 0.5, -6); put(g, box(2.4, 0.14, 1.5), kit.ember, -7.4, 1.03, -5.8); put(g, box(3.6, 3.6, 0.5), stone, -7.6, 2, -7.2); put(g, cyl(0.4, 1.6, 1.6, 4), stone, -7.6, 3.4, -6.4, 0, Math.PI / 4); put(g, box(0.9, 3.4, 0.9), stone, -7.6, 5, -6.6);
      torches.push(new THREE.Vector3(-6.6, 1.6, -5.2));
      put(g, cyl(0.34, 0.4, 0.7, 12), darkOak, -4.2, 0.35, -3.2); put(g, box(0.82, 0.24, 0.32), steel, -4.2, 0.86, -3.2); put(g, new THREE.ConeGeometry(0.13, 0.42, 10), steel, -4.8, 0.87, -3.2, 0, 0, Math.PI / 2);
      rack(-8.8, 0.6, 1.2, 2.4);
      barrel(-5.2, -7); 
      stall(7.6, -4, 2); crate(8, 5.6, 1.4); crate(8.2, 7, 1); crate(8, 5.6, 0.8, 1.4);
      break;
    }
    case 'alley': {
      water = o.port;
      if (!o.port) { terrace('e', [], 4.6, 7.4); terrace('w', [], 4.6, 7.4); terrace('n', [], 4.6, 7); terrace('s', [0], 4.6, 7); } else {
        // The quay: warehouses to the west, open water to the east
        terrace('w', [], 4.6, 7); terrace('n', [], 4, 6); terrace('s', [0], 4, 6);
        put(g, box(1.2, 1.6, hz * 2 + 6), stone, hx + 0.6, -0.5, 0);
        for (let z = -14; z <= 14; z += 4) { put(g, cyl(0.17, 0.2, 1.2, 10), darkOak, hx + 0.4, 0.8, z); }
        const ship = buildShipMesh(kit, CULTURES[o.culture].shipType === 'none' ? 'roundship' : CULTURES[o.culture].shipType, o.banner.primaryColor);
        ship.position.set(hx + 5.6, -1.35, -1);
        ship.rotation.y = Math.PI;
        root.add(ship);
      }
      arch(0, hz);
      crate(-3.8, 6, 1.4); crate(-3.6, 6, 0.8, 1.4); crate(3.9, 0.8, 1.2); crate(3.9, -0.6, 1); barrel(3.4, 1.6, 0.8); crate(-3.7, -5, 1.6); barrel(3.2, -10.2); barrel(4, -10.8);
      for (let z = -9; z <= 9; z += 9) if (!o.port) { const line = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.3, 4, 5), kit.plainCloth(z ? '#8a7a62' : '#6c4a3a', 0.05)); line.position.set(z / 6, 4.4, z); line.castShadow = true; cloths.push(line); put(g, cyl(0.02, 0.02, 11.4, 4), darkOak, 0, 5.05, z, 0, 0, Math.PI / 2); }
      lamp(-hx + 0.2, 2.5, -9); lamp(-hx + 0.2, 2.5, 3);
      break;
    }
    case 'courtyard': {
      curtain(6.4);
      put(g, box(13, 13, 7), stone, -1, 6.5, -hz - 5);
      crenels(g, stone, -7.4, -hz - 1.6, 5.4, -hz - 1.6, 13, 0.9, 1, 0.6);
      [[-5, 8.4], [3, 8.4], [-1, 10.6]].forEach(([x, y]) => put(g, box(0.6, 1.4, 0.12), kit.glow, x, y, -hz - 1.45));
      plan.doors.forEach((d) => arch(d.x, d.z, d.to === 'leave'));
      well(5, 3, 1.1);
      // Stables, forge and practice posts
      put(g, box(4, 0.2, 8.4), darkOak, -12.6, 3.1, -4, 0, 0, 0.16); [-7.9, -4, -0.1].forEach((z) => put(g, box(0.2, 3, 0.2), darkOak, -10.7, 1.5, z)); put(g, box(0.3, 3, 8), oak, -14.4, 1.5, -4); [-6, -2].forEach((z) => put(g, box(3.6, 1.2, 0.14), oak, -12.6, 0.6, z)); put(g, box(0.8, 0.6, 7.4), oak, -13.8, 0.6, -4); [-7, -4, -1].forEach((z) => hayHeap(lay, kit, -13.8, 0.85, z, 0.36, 0.9, 0.4, o.seed + z));
      put(g, box(3.4, 1, 2.2), stone, 13, 0.5, -8); put(g, box(1.7, 0.14, 1.3), kit.ember, 12.8, 1.03, -7.8); put(g, box(0.5, 3.4, 4.8), stone, 14.4, 1.7, -7); put(g, box(3.8, 0.2, 5.2), darkOak, 13, 3.4, -7, 0, 0, -0.14); torches.push(new THREE.Vector3(12.2, 1.6, -7));
      rack(11.4, 8, 3, 1.4); dummy(-9, 9); dummy(-11, 11);
      flag(-3.4, 8, -hz - 1.3, 0, 1.6, 4); flag(1.4, 8, -hz - 1.3, 0, 1.6, 4);
      break;
    }
    case 'green': {
      [1, 2, 3, 4].forEach((i) => { const b = plan.boxes[i]; house(b.x, b.z, i < 3 ? b.w - 0.4 : b.d - 0.4, i < 3 ? b.d - 0.6 : b.w - 0.6, 2.6 + rng() * 0.5, b.x < 0 ? (i < 3 ? 0 : 1) : i < 3 ? 0 : 3); });
      well(0, 0, 1);
      stall(6.4, -2, 0);
      // Ploughed strips behind a wattle fence, stacks beyond
      for (let i = 0; i < 6; i++) put(g, box(6.6, 0.22, 0.26), dark, -5, 0.06, -15.2 + i * 0.5);
      for (let i = 0; i < 44; i++) { const a = (i / 44) * Math.PI * 2; const x = Math.max(-hx, Math.min(hx, Math.sin(a) * hx * 1.35)); const z = Math.max(-hz, Math.min(hz, Math.cos(a) * hz * 1.35)); if (Math.abs(x) < 3 && z > 0) continue; put(g, box(0.1, 1.1, 0.1), darkOak, x, 0.5, z); const side = Math.abs(x) >= hx - 0.1; [0.4, 0.8].forEach((y) => put(g, box(side ? 0.06 : 2.7, 0.08, side ? 2.7 : 0.06), oak, x, y, z)); }
      [[-24, -14], [24, 13], [22, -16]].forEach(([x, z]) => hayHeap(lay, kit, x, 0, z, 1.7, 1.6, 2.4, o.seed + x));
      lamp(-2.4, 2.2, hz - 0.2);
      break;
    }
  }
  if (!plan.indoor && plan.id !== 'green' && !(plan.id === 'alley' && o.port)) clutter(lay, kit, plan, sills, o.seed * 7 + plan.id.length);
  // Sills, beams and stalks are drawn once; only the solid pieces go through the shadow cascades again
  const fine = new THREE.Group();
  g.updateMatrixWorld(true);
  const bits: THREE.Object3D[] = [];
  g.traverse((m) => { if ((m as THREE.Mesh).geometry?.userData.small) bits.push(m); });
  bits.forEach((m) => { fine.attach(m); m.castShadow = false; });
  mergeStatic(g);
  mergeStatic(fine);
  root.add(g, fine, ...cloths);
  return { root, torches, water };
}
