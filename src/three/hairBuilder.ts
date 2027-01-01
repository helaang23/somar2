import * as THREE from 'three';
import type { FaceDNA } from '../data/types';
import { HB } from '../game/CharacterSkeleton';
import { S, headLocal, headScale, only, type Builder, type Surface, type V3, type Weights } from '../game/MeshBuilder';
import { valueNoise } from '../game/noise';
import { HAIR_PALETTE, HAIR_STYLES, SKIN_PALETTE } from './faceDna';
import type { FaceShape } from './characterMeshBuilder';

const CY = 1.7;
const { smoothstep, clamp, lerp } = THREE.MathUtils;
type StyleId = (typeof HAIR_STYLES)[number];

/** Strips of the hair texture, left to right; see hairTexture.ts. */
export const STRIP = { cap: 0, lock: 1, loose: 2, wisp: 3 } as const;
type Strip = (typeof STRIP)[keyof typeof STRIP];

interface HairCut {
  /** Heights of the hairline: over the brow, foot of the sideburn, nape. */
  front: number; burn: number; back: number;
  to: 'down' | 'back' | 'up';
  /** Locks on a portrait head, their length and half width in metres, and how far they stand off the scalp. */
  n: number; len: [number, number]; w: number; lift: number;
  /** How far a lock may hang past the hairline over the brow. */
  fringe?: number;
  curl?: number;
  /** Only a strip along the middle grows long. */
  crest?: boolean;
  /** Hair that leaves the head and falls to between these heights. */
  fall?: { n: number; low: [number, number]; from: number; wave: number };
}

const CUTS: Record<StyleId, HairCut | null> = {
  bald: null,
  short: { front: 0.087, burn: -0.014, back: -0.05, to: 'down', n: 160, len: [0.034, 0.07], w: 0.0105, lift: 0.005, fringe: 0.02 },
  slicked: { front: 0.089, burn: -0.008, back: -0.062, to: 'back', n: 120, len: [0.07, 0.12], w: 0.0105, lift: 0.0062 },
  wavy: { front: 0.086, burn: -0.012, back: -0.06, to: 'down', n: 70, len: [0.06, 0.1], w: 0.0125, lift: 0.0115, curl: 0.35, fringe: 0.012, fall: { n: 64, low: [1.5, 1.575], from: 0.55, wave: 1.5 } },
  long: { front: 0.087, burn: -0.012, back: -0.06, to: 'down', n: 56, len: [0.07, 0.12], w: 0.0115, lift: 0.0085, curl: 0.1, fringe: 0.004, fall: { n: 84, low: [1.33, 1.46], from: 0.5, wave: 0.8 } },
  bun: { front: 0.088, burn: -0.006, back: -0.055, to: 'back', n: 130, len: [0.09, 0.15], w: 0.0105, lift: 0.0046 },
  warrior_braids: { front: 0.088, burn: -0.01, back: -0.06, to: 'back', n: 84, len: [0.08, 0.13], w: 0.011, lift: 0.0062, fall: { n: 40, low: [1.36, 1.46], from: -0.35, wave: 0.6 } },
  braided: { front: 0.088, burn: -0.008, back: -0.058, to: 'back', n: 125, len: [0.09, 0.15], w: 0.0105, lift: 0.005 },
  bowl: { front: 0.079, burn: -0.01, back: -0.045, to: 'down', n: 135, len: [0.07, 0.11], w: 0.0115, lift: 0.0098, fringe: 0.017 },
  topknot: { front: 0.092, burn: 0.004, back: -0.03, to: 'up', n: 90, len: [0.07, 0.12], w: 0.0095, lift: 0.0036 },
  shaved_sides: { front: 0.087, burn: 0.002, back: -0.048, to: 'back', n: 74, len: [0.06, 0.1], w: 0.0115, lift: 0.0125, crest: true },
  curly: { front: 0.083, burn: -0.012, back: -0.058, to: 'down', n: 170, len: [0.03, 0.052], w: 0.0115, lift: 0.0155, curl: 1, fringe: 0.012 },
};
const styleOf = (d: FaceDNA): StyleId => HAIR_STYLES[d.hairStyle % HAIR_STYLES.length];
export const hasHair = (d: FaceDNA): boolean => CUTS[styleOf(d)] !== null;

/** Hair greys with age, whatever colour it started. */
export const agedHair = (d: FaceDNA, hex: number): number =>
  new THREE.Color(hex).lerp(new THREE.Color(0xb9b4ac), smoothstep(d.age, 44, 76) * 0.85).getHex();

/** Room the ear takes on the side of the head: centre angle and height, half width and half height. */
const earOf = (f: FaceShape): { a: number; y: number; w: number; h: number } => {
  const { y, s, h } = f.ear;
  return { a: 1.78, y, w: 0.2 * s, h: h + 0.0005 };
};

/**
 * Lowest height of the hair for an angle around the head, shared by the tint on the scalp and the
 * hair itself: brow, temple, a thin sideburn, a clear arch over the ear, and down to the nape.
 */
export function hairline(f: FaceShape): ((a: number) => number) | null {
  const id = styleOf(f.d);
  const cut = CUTS[id];
  if (!cut) return null;
  const front = f.fromBase(cut.front);
  const ear = earOf(f);
  const over = ear.y + ear.h + 0.0055;
  return (a) => {
    const A = Math.abs(a);
    const ragged = (valueNoise(a * 9 + 40, 3, 5) - 0.5) * 0.006 + (valueNoise(a * 31 + 9, 7, 5) - 0.5) * 0.003;
    // Temples recede a little; the brow line dips in the middle
    const corner = Math.exp(-Math.pow((A - 0.66) / 0.24, 2)) * (id === 'bowl' ? 0 : 0.0055) - Math.exp(-Math.pow(A / 0.22, 2)) * 0.003;
    let y = lerp(front + corner, cut.burn, smoothstep(A, 0.86, 1.36));
    y = lerp(y, over, smoothstep(A, ear.a - ear.w - 0.14, ear.a - ear.w + 0.02));
    y = lerp(y, lerp(cut.back * 0.55, cut.back, smoothstep(A, 2.2, 2.75)), smoothstep(A, ear.a + ear.w, ear.a + ear.w + 0.26));
    return y + ragged;
  };
}

/** Upper body as ellipses [height, half width, front, back], so falling hair rests on it instead of sinking in. */
const TORSO: [number, number, number, number][] = [
  [1.3, 0.212, 0.142, 0.142], [1.375, 0.222, 0.138, 0.144], [1.412, 0.23, 0.12, 0.136], [1.438, 0.216, 0.104, 0.124], [1.459, 0.178, 0.09, 0.112],
  [1.476, 0.136, 0.082, 0.1], [1.492, 0.1, 0.077, 0.09], [1.512, 0.084, 0.076, 0.086], [1.53, 0.08, 0.072, 0.084], [1.56, 0.062, 0.05, 0.072],
];
const at = new THREE.Vector3();
/** Pushes a point in body space out of the skull, the ears, the neck and the shoulders. */
export function settle(p: THREE.Vector3, f: FaceShape, off: number, bulk: number): void {
  headLocal(p, at);
  const y = at.y - CY;
  if (y > -0.108 && y < 0.1) {
    const ear = earOf(f);
    const a = Math.atan2(at.x, at.z - 0.008);
    const bulge = 0.0145 * Math.exp(-Math.pow((Math.abs(a) - ear.a - 0.03) / 0.36, 4)) * Math.exp(-Math.pow((y - ear.y) / 0.044, 4));
    const m = off + bulge;
    const [rx, rz] = f.section(y);
    const e = Math.hypot(at.x / (rx + m), (at.z - 0.008) / (rz + m));
    if (e < 1) {
      const k = 1 / Math.max(e, 0.2);
      p.x *= k;
      p.z = 0.0085 + (p.z - 0.0085) * k;
    }
  }
  if (p.y >= 1.56 || p.y < 1.25) return;
  let i = 0;
  while (i < TORSO.length - 2 && p.y > TORSO[i + 1][0]) i++;
  const [lo, hi] = [TORSO[i], TORSO[i + 1]];
  const t = clamp((p.y - lo[0]) / (hi[0] - lo[0]), 0, 1);
  const grow = off * 0.7 + bulk * 0.03 * smoothstep(1.55 - p.y, 0, 0.06);
  // The slighter frame carries its shoulders further in
  const slim = lerp(f.d.gender === 'female' ? 0.84 : 0.95, 1, smoothstep(p.y, 1.47, 1.53));
  const rx = lerp(lo[1], hi[1], t) * slim + grow;
  const side = p.z < 0.004 ? -1 : 1;
  const rz = lerp(side > 0 ? lo[2] : lo[3], side > 0 ? hi[2] : hi[3], t) + grow;
  const u = Math.abs(p.x) / rx;
  if (u >= 1) return;
  // Slide to the front or the back of the shoulder, whichever side the hair is already on
  const z = side * rz * Math.sqrt(1 - u * u) - 0.012;
  if (side * (p.z - z) < 0) p.z = z;
}

interface Growth { b: Builder; f: FaceShape; cut: HairCut; id: StyleId; hair: Surface; edge: (a: number) => number; lite: boolean; solid: boolean; bulk: number }

export const wild = (n: number, k: number): number => { const s = Math.sin(n * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
const heightOf = (g: Growth, v: THREE.Vector3): number => (v.y > 0 ? v.y * g.f.fromBase(0.118) : v.y * 0.118);
const angleOf = (v: THREE.Vector3): number => Math.atan2(v.x, v.z);

const flow = new THREE.Vector3();
const CROWN = new THREE.Vector3(0.12, 0.95, -0.3).normalize();
const GOAL: Record<'back' | 'up', THREE.Vector3> = { back: new THREE.Vector3(0, 0.2, -0.98).normalize(), up: new THREE.Vector3(0, 0.98, -0.2).normalize() };

/** Combing direction at a spot on the scalp, laid flat against it. */
function comb(g: Growth, dir: THREE.Vector3, veer: number, falling: boolean): THREE.Vector3 {
  const { cut, id } = g;
  if (cut.to === 'down') {
    flow.copy(dir).sub(CROWN);
    const part = -0.16;
    const side = dir.x > part ? 1 : -1;
    // A loose parting: the front sweeps aside, and long hair is drawn right off the face
    if (dir.z > 0.1) flow.x += side * dir.z * (falling ? 2.6 : id === 'bowl' ? 0.12 : id === 'curly' ? 0.3 : side > 0 ? 0.85 : 0.6);
  } else {
    flow.copy(GOAL[cut.to]).sub(dir);
    if (falling) flow.y -= 0.5;
  }
  flow.addScaledVector(dir, -flow.dot(dir));
  if (flow.lengthSq() < 1e-5) flow.set(0.3, 0, -1);
  flow.normalize();
  // Every lock leans its own way
  return flow.applyAxisAngle(dir, veer);
}

/** Follows one lock from its root in 4 mm steps: along the scalp, then in free fall over the shoulders. */
function grow(g: Growth, root: THREE.Vector3, n: number, len: number, lift: number, low: number | null, spill: number): THREE.Vector3[] {
  const { f, cut, edge } = g;
  const top = f.fromBase(0.118);
  const out: THREE.Vector3[] = [];
  const dir = root.clone();
  const STEP = 0.004;
  const veer = (wild(n, 3) - 0.5) * (cut.to === 'down' && low === null ? 0.75 : 0.34);
  const bend = (wild(n, 8) - 0.5) * 0.5;
  let gone = 0;
  let free: THREE.Vector3 | null = null;
  const p = new THREE.Vector3();
  const v = new THREE.Vector3();
  while (gone < len && out.length < 130) {
    const t = gone / len;
    if (!free) {
      const y = heightOf(g, dir);
      const a = angleOf(dir);
      const body = low === null ? Math.sin(Math.min(1, t * 1.15 + 0.1) * Math.PI) : smoothstep(gone, 0, 0.05);
      const ear = earOf(f);
      const over = low === null ? 0 : 0.0145 * Math.exp(-Math.pow((Math.abs(a) - ear.a - 0.03) / 0.36, 4)) * smoothstep(0.07 - y, 0, 0.045);
      p.set(...f.at(Math.min(top - 0.0002, y), a, REST, 0.0012 + lift * (0.25 + 0.75 * body) + over));
      headScale(p);
      if (out.length) v.copy(p).sub(out[out.length - 1]);
      out.push(p.clone());
      if (low !== null && y < 0.03 && (cut.to === 'down' || Math.abs(a) > 2.2)) { free = v.clone().normalize(); gone += STEP; continue; }
      const way = comb(g, dir, veer + bend * t, low !== null || (!!cut.fall && cut.to === 'down'));
      const next = dir.clone().addScaledVector(way, STEP / 0.092).normalize();
      const na = angleOf(next);
      if (low === null) {
        // Cut hair ends near the hairline: past it over the brow, short of it round the ear
        const ear2 = Math.exp(-Math.pow((Math.abs(na) - ear.a) / 0.42, 4));
        const past = (cut.fringe ?? 0.003) * spill * smoothstep(1.1 - Math.abs(na), 0, 0.35) + 0.005 * spill;
        if (heightOf(g, next) < edge(na) - past * (1 - ear2) + ear2 * 0.002) break;
      } else if (Math.abs(na) < (g.lite ? 1.34 : 1.14) && heightOf(g, next) < edge(na) + 0.004) {
        // Long hair passes beside the face, never across it
        next.copy(dir);
        next.x += Math.sign(dir.x || 1) * (STEP / 0.092);
        next.z -= 0.02;
        next.normalize();
      }
      if (cut.to !== 'down' && low === null && next.distanceTo(GOAL[cut.to]) < 0.1) break;
      dir.copy(next);
    } else {
      const prev = out[out.length - 1];
      if (prev.y < low!) break;
      // Beside the face it hangs straight and drifts back over the cheek; only behind the ear does it close in
      const fore = smoothstep(1.62 - Math.abs(Math.atan2(prev.x, prev.z)), 0, 0.3) * smoothstep(prev.y, 1.5, 1.54);
      free.lerp(v.set(prev.x * lerp(-3.4, 0.6, fore), -1, lerp(-prev.z * 1.4, -1.1, fore)), 0.3).normalize();
      p.copy(prev).addScaledVector(free, STEP * 1.3);
      // Loose bends: away from the cheek, in at the jaw, out again over the collarbone
      const w = cut.fall!.wave;
      const s = (Math.sin((1.62 - p.y) * (17 + wild(n, 9) * 16) + n * 2.4) * 0.0006 + (wild(n, 16) - 0.5) * 0.0011) * w;
      p.x += s + Math.sign(p.x) * Math.sin((1.62 - p.y) * 24) * 0.0004;
      p.z += s * 0.6;
      settle(p, f, 0.004 + lift, g.bulk);
      free.copy(p).sub(prev).normalize();
      out.push(p.clone());
    }
    gone += STEP;
  }
  return out;
}
const REST = { jaw: 0, smile: 0, frown: 0, blink: 0, brow: 0 };

/** Even points along a path. */
function resample(path: THREE.Vector3[], n: number): THREE.Vector3[] {
  return Array.from({ length: n }, (_, i) => {
    const u = (i / (n - 1)) * (path.length - 1);
    const k = Math.min(path.length - 2, Math.floor(u));
    return path[k].clone().lerp(path[k + 1], u - k);
  });
}

/** Centre the hair is rounded about: the skull above, the spine below. */
const heart = (p: THREE.Vector3): V3 => [0, Math.min(1.66, Math.max(p.y - 0.01, 1.3)), -0.004];
/** Hair lying on the shoulders goes with them; the rest turns with the head. */
const ride = (p: THREE.Vector3): Weights => [HB.head, HB.chest, clamp((1.55 - p.y) * 8.5, 0, 0.88)];

interface Card { strip: Strip; half: number; rows: number; tone: number; tilt: number; flip: boolean; curl?: number; phase?: number; bow?: number; narrow?: number; fade?: THREE.Color; out?: boolean; root?: number; weights?: () => Weights }
const across = new THREE.Vector3();
const outward = new THREE.Vector3();

/** One curved ribbon of hair, bowed over its width and turned a little on its own axis. */
export function card(g: Pick<Growth, 'b' | 'hair' | 'solid'>, path: THREE.Vector3[], c: Card): void {
  const pts = resample(path, c.rows);
  const sides: THREE.Vector3[] = [];
  const outs: THREE.Vector3[] = [];
  const ways = pts.map((_, i) => pts[Math.min(c.rows - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize());
  pts.forEach((p, i) => {
    outward.copy(p).sub(at.set(...heart(p))).normalize();
    across.crossVectors(ways[i], outward);
    if (across.lengthSq() < 1e-8) across.set(1, 0, 0);
    across.normalize();
    outs.push(outward.crossVectors(across, ways[i]).normalize().clone());
    sides.push(across.clone().applyAxisAngle(ways[i], c.tilt));
  });
  const cols = c.strip === STRIP.wisp ? 2 : 3;
  const u0 = c.strip * 0.25 + 0.006;
  const u1 = (c.strip + 1) * 0.25 - 0.006;
  const curl = c.curl ?? 0;
  g.b.grid(c.rows, cols, (i, j) => {
    const t = i / (c.rows - 1);
    const s = (j / (cols - 1)) * 2 - 1;
    const taper = g.solid ? (t < 0.3 ? 0.55 + t : 0.85 * (1 - Math.pow((t - 0.3) / 0.7, 1.7) * 0.9)) : 1 - (c.narrow ?? 0.3) * t * t;
    const wave = curl ? Math.sin(t * 7.5 + c.phase!) * curl * 0.0052 : 0;
    const p = pts[i];
    const k = s * c.half * taper + wave;
    const o = (1 - s * s) * c.half * (c.bow ?? 0.26) + (curl ? curl * 0.003 * (1 + Math.cos(t * 8.5 + c.phase!)) : 0);
    return [p.x + sides[i].x * k + outs[i].x * o, p.y + sides[i].y * k + outs[i].y * o, p.z + sides[i].z * k + outs[i].z * o];
  }, {
    surf: g.hair, weights: c.weights ?? ride, from: heart(pts[c.rows >> 1]), soft: heart, softness: 0.72,
    uvAt: (i, j) => { const s = j / (cols - 1); return [lerp(u0, u1, c.flip ? 1 - s : s), i / (c.rows - 1)]; },
    along: (i) => ways[i],
    paint: (_p, i, j, col) => {
      const t = i / (c.rows - 1);
      col.multiplyScalar(c.tone * lerp(c.root ?? 0.84, 1.1, t) * (cols === 3 && j !== 1 ? 0.88 : 1));
      if (c.fade) col.lerp(c.fade, 0.05 + 0.5 * Math.pow(c.out ? t : 1 - t, 1.6));
    },
  });
}

/**
 * Hair in two parts: a thin dark cap fitted to the scalp, and layers of curved cards over it. Each
 * card is grown as a lock of its own, so length, lean and twist differ from one to the next. Fine
 * baby hair breaks up the hairline. `solid` leaves out everything that needs a see-through texture.
 */
export function growHair(b: Builder, f: FaceShape, hair: Surface, solid: boolean, bulk = 0): void {
  const id = styleOf(f.d);
  const cut = CUTS[id];
  const edge = hairline(f);
  if (!cut || !edge) return;
  const warp = b.warp;
  b.warp = null;
  const lite = f.lite;
  const g: Growth = { b, f, cut, id, hair, edge, lite, solid, bulk };
  const top = f.fromBase(0.118);
  const thin = cut.crest || cut.to === 'up';

  // ---- Scalp cap: columns crowd the ears, where the edge has to swing round them
  const half = lite ? [0, 0.35, 0.7, 0.95, 1.2, 1.4, 1.58, 1.8, 2.02, 2.2, 2.5, 2.85, Math.PI]
    : [0, 0.17, 0.34, 0.51, 0.68, 0.84, 0.98, 1.1, 1.22, 1.34, 1.45, 1.55, 1.66, 1.78, 1.9, 2.02, 2.12, 2.24, 2.4, 2.58, 2.76, 2.95, Math.PI];
  const ring = [...half.slice(1).reverse().map((a) => -a), ...half];
  const R = lite ? 7 : 12;
  b.grid(R, ring.length, (i, j) => {
    const a = ring[j];
    const t = i / (R - 1);
    const y = top - (top - edge(a) + (solid ? 0 : 0.004)) * (1 - Math.cos(t * Math.PI * 0.5)) - 0.0004;
    const p = headScale(at.set(...f.at(Math.min(top - 0.0002, y), a, REST, 0.0006 + 0.0012 * (1 - t))));
    return [p.x, p.y, p.z];
  }, {
    surf: hair, wrap: true, weights: only(HB.head), from: [0, 1.66, 0], soft: heart, softness: 0.72,
    // The strip is folded back and forth round the head, so it never shows a seam
    uvAt: (i, j) => [0.006 + (cut.to === 'down' ? 0.238 : 0.07) * Math.abs(((j * (lite ? 1 : 0.5) + 1) % 2) - 1), Math.pow(i / (R - 1), 1.25)],
    along: (i, j) => { const a = ring[j]; if (cut.to !== 'down') return comb(g, new THREE.Vector3(Math.sin(a) * 0.8, 0.9 - (i / (R - 1)) * 0.9, Math.cos(a) * 0.8).normalize(), 0, false).clone(); const t = (i / (R - 1)) * 1.4; return new THREE.Vector3(Math.sin(a) * Math.cos(t), -Math.sin(t) - 0.05, Math.cos(a) * Math.cos(t)).normalize(); },
    paint: (_p, i, j, c) => { c.multiplyScalar((thin ? 0.7 : 0.52) + 0.16 * valueNoise(j * 1.3, i * 0.7, 17)); },
  });

  // ---- Roots spread evenly over the scalp, laid from the nape up so upper locks cover lower ones
  const spread = (count: number, keep: (v: THREE.Vector3, a: number) => boolean): THREE.Vector3[] => {
    const all: THREE.Vector3[] = [];
    for (let i = 0; i < count * 2.4; i++) {
      const y = 1 - ((i + 0.5) / (count * 2.4)) * 1.62;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const a = i * 2.39996 + (wild(i, 1) - 0.5) * 0.9;
      const v = new THREE.Vector3(Math.sin(a) * r, clamp(y + (wild(i, 15) - 0.5) * 0.05, -0.99, 0.995), Math.cos(a) * r).normalize();
      const turn = angleOf(v);
      if (heightOf(g, v) > edge(turn) + 0.003 && keep(v, turn)) all.push(v);
    }
    // An even pick of what is left, whatever the cut leaves out
    const want = Math.min(all.length, count);
    return Array.from({ length: want }, (_, i) => all[Math.floor((i * all.length) / want)]).reverse();
  };
  const few = (n: number): number => Math.round(n * (solid ? 0.24 : lite ? 0.42 : 1));
  const wide = solid ? 1.9 : lite ? 1.5 : 1;

  if (cut.fall) {
    // Falling hair first: a dark lining, then two layers that end at different heights
    const { n, low, from } = cut.fall;
    // Nape and sides get a closed lining, or the neck would show between the locks
    const folds = solid ? 5 : lite ? 7 : 11;
    for (let i = 0; i < folds; i++) {
      const a = Math.PI + ((i + 0.5) / folds - 0.5) * (cut.to === 'down' ? 2.9 : 1.7);
      const path = grow(g, new THREE.Vector3(Math.sin(a) * 0.9, 0.42, Math.cos(a) * 0.9).normalize(), i + 700, 0.5, cut.lift * 0.3, lerp(low[0], low[1], 0.35 + wild(i, 31) * 0.4), 0);
      if (path.length > 7) card(g, path, { strip: STRIP.lock, half: (cut.to === 'down' ? 0.21 : 0.14) / folds + 0.004, rows: solid ? 5 : lite ? 6 : 10, tone: 0.56 + wild(i, 32) * 0.1, tilt: 0, flip: i % 2 > 0, narrow: -0.1, bow: 0.12 });
    }
    const roots = spread(few(n), (v) => (cut.to === 'down' ? v.y > from - 0.35 * Math.abs(v.x) && v.z < 0.72 + v.y * 0.3 : v.y > from && v.y < 0.42 && v.z < -0.35));
    roots.forEach((root, i) => {
      const lining = i % 3 === 0;
      const end = lerp(low[0], low[1], lining ? 0.25 + wild(i, 12) * 0.4 : Math.pow(wild(i, 12), 0.8));
      const path = grow(g, root, i, 0.6, cut.lift * (lining ? 0.35 : 0.8 + wild(i, 5) * 0.9), end, 0);
      if (path.length < 8) return;
      card(g, path, {
        strip: lining ? STRIP.lock : wild(i, 6) > 0.45 ? STRIP.loose : STRIP.lock, half: cut.w * wide * (lining ? 2.3 : 1.2 + wild(i, 4) * 0.7), rows: solid ? 6 : lite ? 7 : 12,
        tone: lining ? 0.58 : 0.8 + wild(i, 7) * 0.22, tilt: (wild(i, 10) - 0.5) * (lining ? 0.1 : 0.7), flip: wild(i, 11) > 0.5, curl: (cut.curl ?? 0) * 0.9, phase: wild(i, 13) * 6.3, narrow: lining ? -0.15 : 0.12, root: 0.74,
      });
    });
  }

  const roots = spread(few(cut.n), (v) => !cut.crest || Math.abs(v.x) < 0.44);
  if (cut.to !== 'down' && !cut.crest) {
    // Combed-back hair starts right at the hairline, so a row of its own is rooted there
    const row = few(62);
    const more = few(20);
    for (let i = 0; i < row + more; i++) {
      // The edge runs steeply down the temples, which takes a few more
      const temple = i >= row;
      const a = temple ? (i % 2 ? 1 : -1) * (1 + 0.5 * wild(i, 51)) : ((i + 0.5) / row - 0.5) * 3.1 + (wild(i, 51) - 0.5) * 0.06;
      const y = edge(a) + 0.001 + (temple ? 0.035 : i % 2 ? 0.02 : 0.004) * wild(i, 52);
      const h = clamp(y > 0 ? y / top : y / 0.118, -0.98, 0.98);
      const r = Math.sqrt(1 - h * h);
      roots.unshift(new THREE.Vector3(Math.sin(a) * r, h, Math.cos(a) * r));
    }
  }
  roots.forEach((root, i) => {
    const up = smoothstep(root.y, -0.2, 0.9);
    const len = lerp(cut.len[0], cut.len[1], wild(i, 2)) * (0.85 + up * 0.3);
    const path = grow(g, root, i, len, cut.lift * (0.45 + up * 0.55) * (0.7 + wild(i, 5) * 0.75), null, 0.25 + wild(i, 14) * 1.1);
    if (path.length < 4) return;
    // A lock cut short by the hairline is finer too
    const kept = Math.min(1, (path.length * 0.004) / len + 0.25);
    card(g, path, {
      strip: wild(i, 6) > 0.62 ? STRIP.loose : STRIP.lock, half: cut.w * wide * (0.75 + wild(i, 4) * 0.75) * kept, rows: solid ? 4 : lite ? 4 : 6,
      tone: (0.76 + up * 0.12 + wild(i, 7) * 0.2) * (cut.fall && cut.to === 'down' ? 0.82 : 1), tilt: (wild(i, 10) - 0.5) * 0.75, flip: wild(i, 11) > 0.5, curl: cut.curl, phase: wild(i, 13) * 6.3,
    });
  });
  if (solid) { b.warp = warp; return; }

  if (id === 'topknot') {
    // The tail springs up out of its ring and falls behind
    for (let i = 0; i < (lite ? 7 : 16); i++) {
      const turn = wild(i, 41) * 6.28;
      const r = 0.004 + wild(i, 42) * 0.007;
      const long = 0.085 + wild(i, 43) * 0.055;
      const path = Array.from({ length: 9 }, (_, k) => {
        const t = k / 8;
        const wide = r * (1 + t * 1.6);
        return headScale(new THREE.Vector3(Math.sin(turn) * wide, CY + top + 0.006 + Math.sin(Math.min(1, t * 1.5) * 1.75) * 0.027 - t * t * (long * 0.95) + Math.cos(turn) * wide * 0.7, -0.03 - Math.pow(t, 0.8) * long * 0.75));
      });
      card(g, path, { strip: i % 3 ? STRIP.lock : STRIP.loose, half: 0.009 * wide, rows: lite ? 5 : 8, tone: 0.78 + wild(i, 44) * 0.3, tilt: (wild(i, 45) - 0.5) * 1.2, flip: i % 2 > 0, narrow: 0.1 });
    }
  }

  // ---- Baby hair along the whole hairline, thinning out into the colour of the skin
  const skin = new THREE.Color(SKIN_PALETTE[f.d.skinTone % SKIN_PALETTE.length]).multiplyScalar(0.8);
  const ear = earOf(f);
  const count = lite ? 36 : 132;
  for (let i = 0; i < count; i++) {
    // Two thirds sit along the brow and temples
    const s = i % 2 ? 1 : -1;
    const u = (i + wild(i, 21)) / count;
    const A = u < 0.72 ? (u / 0.72) * 1.5 : lerp(2.1, 3.1, (u - 0.72) / 0.28);
    if (Math.abs(A - ear.a) < ear.w + 0.05) continue;
    const front = smoothstep(1.2 - A, 0, 0.4);
    const len = lerp(0.011, 0.026, wild(i, 22)) * (0.7 + front * 0.4);
    const back = cut.to !== 'down';
    const lean = (wild(i, 23) - 0.5) * (0.15 + front * 0.75);
    // Down the temple the edge is upright: there the fine hair leans forward over it
    const temple = smoothstep(A, 0.75, 1.0) * smoothstep(1.6 - A, 0, 0.2);
    const forward = -s * 0.34 * temple;
    const path: THREE.Vector3[] = [];
    let y = edge(s * A) + (back ? -0.0045 + wild(i, 24) * 0.005 : 0.004 + wild(i, 24) * 0.005);
    // Combed back they start at the edge and run into the hair; otherwise they hang out over the skin
    const drop = back && wild(i, 25) > 0.25 ? 0.85 : -0.8;
    let a = s * (A + (drop < 0 ? temple * 0.085 : 0));
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      path.push(headScale(new THREE.Vector3(...f.at(y, a, REST, 0.0007 + Math.sin(t * Math.PI) * 0.0022))));
      a += ((front * (a > -0.16 ? 0.75 : -0.6) * (back ? 0.3 : 1) + lean * (0.5 + t * 0.6) + forward) * len) / 6 / 0.08;
      y += (drop * len) / 6;
    }
    card(g, path, { strip: STRIP.wisp, half: lerp(0.005, 0.0095, wild(i, 26)) * (lite ? 1.5 : 1), rows: lite ? 3 : 4, tone: 0.8 + wild(i, 27) * 0.3, tilt: (wild(i, 28) - 0.5) * 0.3, flip: wild(i, 29) > 0.5, narrow: 0.5, fade: skin, out: !back || drop < 0, root: 0.9 });
  }
  b.warp = warp;
}

/** Three strands crossing: lobes that overlap by half, round a core that keeps the light out of the gaps. */
export function braid(b: Builder, from: V3, to: V3, r: number, hair: Surface, bone: number, n = 9): void {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const m = Math.max(n, Math.round(long / (r * 1.15)));
  const on = (t: number, sway: number): V3 => [lerp(from[0], to[0], t) + sway, lerp(from[1], to[1], t), lerp(from[2], to[2], t) + Math.sin(t * Math.PI) * 0.01];
  for (let i = 0; i < m; i++) {
    const t = i / (m - 1);
    const k = r * (1 - t * 0.45);
    b.ball(on(t, (i % 2 ? 1 : -1) * k * 0.36), [k * 0.82, k * 1.25, k * 0.8], n > 7 ? 5 : 4, 6, hair, bone, (p, _i, _j, c) => { c.multiplyScalar(0.7 + 0.45 * smoothstep(Math.abs(p.x - lerp(from[0], to[0], t)), 0, k)); });
  }
  b.ball(on(0.985, 0), [r * 0.62, r * 0.45, r * 0.62], 5, 8, S.brass, bone);
}

/** Braids, buns and knots are solid shapes and stay on the head's own mesh. */
export function buildKnots(b: Builder, f: FaceShape, hair: Surface): void {
  const H = HB.head;
  const lite = f.lite;
  const top = f.fromBase(0.118);
  switch (styleOf(f.d)) {
    case 'warrior_braids':
      [1, -1].forEach((sd) => braid(b, [sd * 0.084, CY + 0.034, 0.03], [sd * 0.09, CY - 0.17, 0.072], 0.0092, hair, H, lite ? 6 : 11));
      return;
    case 'braided': braid(b, [0, CY + 0.002, -0.089], [0.012, CY - 0.25, -0.128], 0.0175, hair, HB.neck, lite ? 7 : 12); return;
    case 'bun':
      b.ball([0, CY + 0.026, -0.1], [0.034, 0.032, 0.028], lite ? 6 : 9, lite ? 8 : 14, hair, H, (p, i, j, c) => { c.multiplyScalar(0.72 + 0.4 * Math.abs(Math.sin(j * 1.4 + i * 0.7)) - (p.z > -0.094 ? 0.25 : 0)); });
      b.rod([-0.05, CY + 0.041, -0.106], [0.05, CY + 0.015, -0.106], 0.0022, 0.0022, 6, S.brass, H);
      return;
    case 'topknot':
      b.ball([0, CY + top + 0.008, -0.03], [0.021, 0.017, 0.021], lite ? 5 : 8, lite ? 7 : 12, hair, H);
      if (f.tones) b.rod([0, CY + top + 0.014, -0.034], [0, CY + top - 0.018, -0.127], 0.014, 0.005, lite ? 5 : 9, hair, H);
      b.loft([{ c: [0, CY + top + 0.002, -0.029], rx: 0.0145, rz: 0.0145 }, { c: [0, CY + top + 0.009, -0.03], rx: 0.0145, rz: 0.0145 }], 10, { surf: S.brass, weights: only(H) }, 'none');
      return;
    default:
  }
}

const SHAPING = ['gender', 'age', 'skinTone', 'hairStyle', 'hairColor', 'foreheadHeight', 'chinLength', 'faceWidth', 'jawWidth', 'jawAngle', 'chinWidth', 'cheekHeight', 'earSize', 'earHeight'] as const;
/** Stable key over the few sliders hair depends on, so moving a nose does not regrow it. */
export const hairKey = (d: FaceDNA): string => SHAPING.map((k) => { const v = d[k]; return typeof v === 'number' ? Math.round(v * 200) : v; }).join(',');
export const hairHex = (d: FaceDNA): number => agedHair(d, HAIR_PALETTE[d.hairColor % HAIR_PALETTE.length]);
