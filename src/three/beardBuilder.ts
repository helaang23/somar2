import * as THREE from 'three';
import type { FaceDNA } from '../data/types';
import { HB } from '../game/CharacterSkeleton';
import { headScale, only, type Builder, type Surface, type V3 } from '../game/MeshBuilder';
import { valueNoise } from '../game/noise';
import { BEARD_STYLES, SKIN_PALETTE } from './faceDna';
import { STRIP, braid, card, settle, wild } from './hairBuilder';
import type { FaceShape, Pose } from './characterMeshBuilder';

const CY = 1.7;
const H = HB.head;
const { smoothstep, clamp, lerp } = THREE.MathUtils;
const REST: Pose = { jaw: 0, smile: 0, frown: 0, blink: 0, brow: 0 };
type StyleId = (typeof BEARD_STYLES)[number];

interface BeardCut {
  /** Half angle the beard spans round the jaw; 0 leaves the chin bare. */
  half: number;
  /** Locks on a portrait, how far they stand off the skin, and how far they hang below the chin. */
  n: number; lift: number; hang: number;
  /** Parted in two points. */
  fork?: boolean;
  /** Only in front of the ears. */
  cheeksOnly?: boolean;
  lip?: { size: number; droop: number };
}
const CUTS: Partial<Record<StyleId, BeardCut>> = {
  short: { half: 1.62, n: 170, lift: 0.0036, hang: 0.007, lip: { size: 0.85, droop: 0 } },
  goatee: { half: 0.4, n: 62, lift: 0.0055, hang: 0.026, lip: { size: 0.8, droop: 0.004 } },
  moustache: { half: 0, n: 0, lift: 0, hang: 0, lip: { size: 1.25, droop: 0.013 } },
  full: { half: 1.62, n: 190, lift: 0.0085, hang: 0.05, lip: { size: 1.15, droop: 0.004 } },
  forked: { half: 1.62, n: 190, lift: 0.0085, hang: 0.07, fork: true, lip: { size: 1.15, droop: 0.008 } },
  braided: { half: 1.62, n: 180, lift: 0.008, hang: 0.036, lip: { size: 1.1, droop: 0.007 } },
  sideburns: { half: 1.62, n: 96, lift: 0.0055, hang: 0, cheeksOnly: true },
};
const styleOf = (d: FaceDNA): StyleId => BEARD_STYLES[d.beardStyle % BEARD_STYLES.length];
export const hasBeard = (d: FaceDNA): boolean => d.gender !== 'female' && d.age >= 16 && !!CUTS[styleOf(d)];

/** Upper edge of the beard: under the lip in front, climbing the cheek to the ear. */
const cheekLine = (f: FaceShape, a: number): number => {
  const side = smoothstep(Math.abs(a), 0.3, 1.25);
  return lerp(f.mouthY - 0.0135, 0.004, Math.pow(side, 1.35)) + (valueNoise(a * 14 + 30, 5, 8) - 0.5) * 0.006;
};
/** Inner edge of side whiskers, which widen on the way down. */
const whiskerEdge = (f: FaceShape, y: number): number => 1.26 - 0.42 * smoothstep(-y, 0, -f.mouthY + 0.012);

/** How thickly the beard grows at a spot on the face, 0 to 1. */
export function beardCover(f: FaceShape): (a: number, y: number) => number {
  const cut = CUTS[styleOf(f.d)]!;
  return (a, y) => {
    const A = Math.abs(a);
    let on = 0;
    if (cut.half) {
      on = smoothstep(cheekLine(f, a) + 0.002 - y, 0, 0.008) * smoothstep(cut.half + 0.05 - A, 0, 0.12);
      if (cut.cheeksOnly) on *= smoothstep(A, whiskerEdge(f, y) - 0.03, whiskerEdge(f, y) + 0.06) * smoothstep(y, f.mouthY - 0.02, f.mouthY - 0.008);
    }
    if (cut.lip) {
      const x = Math.sin(a) * f.section(y)[0];
      const mid = f.mouthY + 0.0105 - Math.pow(Math.abs(x) / f.mouthW, 2) * 0.004;
      on = Math.max(on, Math.exp(-Math.pow((y - mid) / 0.0048, 2)) * smoothstep(f.mouthW * 1.12 - Math.abs(x), 0, 0.006) * 0.9);
    }
    return on;
  };
}

/** A spot on the face: angle, height, and distance off the skin. */
type Spot = [a: number, y: number, off: number];

/**
 * Beard as layers of curved cards. Every lock follows the skin down to the jaw and then hangs free;
 * its points keep the spot of skin they grow from, so an open mouth carries the whole lock along.
 */
export function growBeard(b: Builder, f: FaceShape, e: Pose, hair: Surface, bulk = 0): void {
  if (!hasBeard(f.d)) return;
  const cut = CUTS[styleOf(f.d)]!;
  const { lite } = f;
  const g = { b, hair, solid: false };
  const weights = only(H);
  const few = (n: number): number => Math.round(n * (lite ? 0.36 : 1));
  const wide = lite ? 1.65 : 1;
  const on = ([a, y, off]: Spot, pose: Pose): THREE.Vector3 => headScale(new THREE.Vector3(...f.at(y, a, pose, off)));
  const jaw = f.chinY + 0.004;

  /** One lock from its root down the face, then `hang` metres in the air. */
  const lock = (a0: number, y0: number, n: number, lift: number, run: number, hang: number): THREE.Vector3[] => {
    const spots: Spot[] = [];
    const lean = (wild(n, 61) - 0.5) * 0.5;
    let a = a0;
    let y = y0;
    const steps = 8;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      spots.push([a, y, 0.0006 + lift * Math.sin(Math.min(1, t * 1.25 + 0.05) * Math.PI * (hang > 0.01 ? 0.5 : 0.86))]);
      if (y < jaw) break;
      // Cheek hair is drawn forward to the chin
      const s = run / steps;
      a += ((-Math.sign(a) * 0.42 * smoothstep(Math.abs(a), 0.2, 1) + lean) * s) / 0.075;
      y -= s;
    }
    const rest = spots.map((p) => on(p, REST));
    const last = spots[spots.length - 1];
    const shift = on(last, e).sub(rest[rest.length - 1]);
    const path = spots.map((p) => on(p, e));
    const reached = clamp((y0 - y + 0.02) / 0.04, 0, 1) * smoothstep(f.mouthY - 0.002 - y, 0, 0.026);
    const long = hang * reached;
    if (long > 0.004) {
      const p = rest[rest.length - 1].clone();
      const dir = p.clone().sub(rest[Math.max(0, rest.length - 2)]).normalize();
      const v = new THREE.Vector3();
      const point = cut.fork ? Math.sign(p.x || 1) * 0.017 : 0;
      for (let k = 1; k <= 8; k++) {
        const t = k / 8;
        dir.lerp(v.set((point - p.x) * (9 + t * 14), -1, 0.16 - t * 0.2), 0.3).normalize();
        p.addScaledVector(dir, long / 8);
        p.x += Math.sin(t * 7 + n * 2.1) * 0.0005;
        settle(p, f, 0.003, bulk);
        path.push(p.clone().add(shift));
      }
    }
    return path;
  };

  if (cut.half) {
    const { half, lift, hang } = cut;
    const front = (a: number): number => Math.pow(Math.max(0, Math.cos(a * 0.95)), 1.2);
    const bottom = (a: number): number => (cut.cheeksOnly ? f.mouthY - 0.004 : lerp(jaw + 0.002, -0.08, smoothstep(Math.abs(a), 0.5, 1.4)));
    if (hang > 0.02) {
      // Dark lining that closes the beard behind the locks
      const folds = lite ? 5 : 9;
      const reach = Math.min(half, 0.95);
      for (let i = 0; i < folds; i++) {
        const a = ((i + 0.5) / folds - 0.5) * 2 * reach;
        const path = lock(a, lerp(f.mouthY - 0.02, -0.05, smoothstep(Math.abs(a), 0.4, 1)), i + 900, lift * 0.35, 0.04, hang * (0.45 + 0.4 * front(a)) * 0.85);
        card(g, path, { strip: STRIP.lock, half: (reach * 0.078) / folds + 0.004, rows: lite ? 4 : 7, tone: 0.5 + wild(i, 62) * 0.1, tilt: 0, flip: i % 2 > 0, narrow: 0.15, bow: 0.15, weights });
      }
    }
    const count = few(cut.n);
    const roots = Array.from({ length: count }, (_, i) => {
      let a = (((i * 0.61803) % 1) * 2 - 1) * (half - 0.06);
      // Rows from the jaw up, so the upper locks lie over the lower ones
      const t = clamp((i + wild(i, 63) * count * 0.1) / count, 0, 1);
      const y = lerp(bottom(a), cheekLine(f, a) - 0.001, t);
      if (cut.cheeksOnly) a = Math.sign(a || 1) * lerp(whiskerEdge(f, y), half - 0.06, Math.abs(a) / half);
      return { a, y, t };
    });
    roots.forEach(({ a, y, t }, i) => {
      const edge = smoothstep(t, 0.75, 1);
      const long = cut.cheeksOnly ? 0 : hang * lerp(0.28, 1, front(a)) * (0.62 + wild(i, 64) * 0.5) * (1 - 0.35 * t);
      const run = lerp(0.016, 0.032, wild(i, 65)) * (hang > 0.01 ? 1.25 : 0.85);
      const path = lock(a, y, i, lift * (0.55 + wild(i, 66) * 0.7) * (1 - edge * 0.35), run, long);
      card(g, path, {
        strip: wild(i, 67) > 0.6 ? STRIP.wisp : STRIP.loose, half: (hang > 0.01 ? 0.0074 : 0.0058) * wide * (0.7 + wild(i, 68) * 0.65), rows: lite ? (long > 0.012 ? 4 : 3) : long > 0.012 ? 7 : 4,
        tone: 0.84 + wild(i, 69) * 0.16, tilt: (wild(i, 70) - 0.5) * 0.25, flip: wild(i, 71) > 0.5, curl: 0.28, phase: wild(i, 72) * 6.3, narrow: 0.42, root: 0.76, weights,
      });
    });
    // Fine hairs feather the edge on the cheek into the skin
    const skin = new THREE.Color(SKIN_PALETTE[f.d.skinTone % SKIN_PALETTE.length]).multiplyScalar(0.72);
    const fine = few(cut.cheeksOnly ? 0 : half > 1 ? 62 : 22);
    for (let i = 0; i < fine; i++) {
      const a = ((i + wild(i, 73)) / fine - 0.5) * 2 * (half - 0.08);
      const y = cheekLine(f, a) + 0.0035 + wild(i, 74) * 0.003;
      card(g, lock(a, y, i + 400, 0.0014, lerp(0.009, 0.016, wild(i, 75)), 0), { strip: STRIP.wisp, half: 0.0062 * (lite ? 1.4 : 1), rows: 3, tone: 0.86 + wild(i, 76) * 0.2, tilt: 0, flip: i % 2 > 0, narrow: 0.4, fade: skin, out: false, root: 0.95, weights });
    }
  }

  if (cut.lip) {
    // Each side is combed out from the middle and turns down past the corner of the mouth
    const { size, droop } = cut.lip;
    const still: Pose = { ...e, jaw: 0 };
    const count = few(38);
    for (let i = 0; i < count * 2; i++) {
      const sd = i % 2 ? 1 : -1;
      const u = Math.pow(((i >> 1) + 0.5) / count, 0.9);
      const up = 1 - ((i * 0.38197) % 1);
      const x0 = 0.0006 + u * f.mouthW * 0.86;
      const long = lerp(0.011, 0.018, wild(i, 81)) * (0.85 + size * 0.2) + droop * u * 1.3;
      const floor = f.mouthLift(x0, REST) + 0.0058;
      const ceiling = floor + (0.0062 + size * 0.0026) * (1 - 0.45 * u);
      let x = x0;
      let y = lerp(floor, ceiling, up);
      const path: THREE.Vector3[] = [];
      for (let k = 0; k <= 7; k++) {
        const t = k / 7;
        const off = 0.0008 + 0.0024 * size * Math.sin(Math.min(1, t * 1.1 + 0.08) * Math.PI) + 0.0012 * up;
        path.push(headScale(new THREE.Vector3(...f.front(sd * x, y, still, off))));
        // Steep in the middle, where hair falls on the lip; flatter further out; down again at the end
        const out = x / f.mouthW;
        const fall = lerp(0.85, 0.3, smoothstep(out, 0, 0.4)) + smoothstep(out, 0.75, 1.15) * (0.55 + droop * 90) + (wild(i, 82) - 0.5) * 0.4;
        const step = long / 7;
        x += Math.cos(fall) * step;
        y -= Math.sin(fall) * step;
        // The mouth stays free
        if (out < 0.9) y = Math.max(y, f.mouthLift(x, REST) + 0.0026);
      }
      card(g, path, {
        strip: wild(i, 83) > 0.62 ? STRIP.wisp : STRIP.loose, half: 0.0036 * size * (lite ? 1.6 : 1) * (0.7 + wild(i, 84) * 0.6), rows: lite ? 3 : 5,
        tone: 0.84 + wild(i, 85) * 0.14, tilt: (wild(i, 86) - 0.5) * 0.2, flip: wild(i, 87) > 0.5, narrow: 0.55, root: 0.8, weights,
      });
    }
  }
}

/** The plait below a braided beard is solid and stays on the face's own mesh. */
export function beardPlait(b: Builder, f: FaceShape, e: Pose, hair: Surface): void {
  if (!hasBeard(f.d) || styleOf(f.d) !== 'braided') return;
  const y = CY + f.chinY - 0.018 - e.jaw * 0.011;
  braid(b, [0, y, 0.083], [0, y - 0.085, 0.088], 0.0115, hair, H, 7);
}

/** Closed shapes for the crowd, whose faces are part of the body and have no see-through material. */
export function buildSolidBeard(b: Builder, f: FaceShape, e: Pose, hair: Surface): void {
  if (!hasBeard(f.d)) return;
  const style = styleOf(f.d);
  const lite = f.lite;
  const fade = (R: number) => (_p: THREE.Vector3, i: number, j: number, c: THREE.Color): void => { c.multiplyScalar(lerp(0.62, 1.22, i / (R - 1)) * (0.8 + 0.4 * valueNoise(j * 1.9, i * 0.5, 21))); };
  const whisker = (i: number, j: number): number => (valueNoise(j * 1.7, i * 0.6, 11) - 0.5) * 0.003;
  const shell = (half: number, inner: number, depth: number, hang: number, fork = 0): void => {
    const R = lite ? 7 : 13;
    const C = lite ? 15 : 31;
    b.grid(R, C, (i, j) => {
      const u = (j / (C - 1)) * 2 - 1;
      const a = u * half;
      const t = i / (R - 1);
      // Upper edge: under the lip in front, climbing the cheek to the ear
      const side = smoothstep(Math.abs(a), 0.3, 1.25);
      const top = lerp(f.mouthY - 0.0135, 0.002, Math.pow(side, 1.35));
      const low = f.chinY - 0.012;
      const y = lerp(top, low, Math.min(1, t * 1.5));
      const edge = Math.min(1, t * 5) * Math.min(1, (1 - Math.abs(u)) * 5 + (inner ? 0 : 0.3));
      const p = f.at(y, a, e, (0.0008 + depth * edge * (0.86 + 0.14 * Math.sin(j * 2.1 + i * 0.35))) + whisker(i, j) * edge);
      const drop = Math.max(0, t - 0.62) / 0.38;
      const front = Math.pow(Math.max(0, Math.cos(a * 0.92)), 1.15);
      const split = fork ? 1 - fork * Math.exp(-Math.pow(p[0] / 0.007, 2)) * 0.75 : 1;
      // Uneven locks along the lower edge
      p[1] -= drop * (hang * front * split + 0.006 * (0.5 + 0.5 * Math.sin(j * 2.1)));
      const pinch = 1 - drop * drop * (0.18 + hang * (half < 1 ? 14 : 5));
      p[0] = p[0] * Math.max(0.24, pinch) + (fork ? Math.sign(p[0]) * drop * 0.006 : 0);
      p[2] -= drop * (0.012 - hang * 0.06) * (1 - front * 0.4);
      return p;
    }, { surf: hair, weights: only(H), from: [0, CY - 0.05, 0.01], paint: fade(R) });
  };
  const moustache = (droop: number, size: number): void =>
    [1, -1].forEach((sd) =>
      b.grid(6, 11, (i, j) => {
        const t = j / 10;
        const v = (i / 5) * 2 - 1;
        const x = 0.0012 + t * f.mouthW * 1.18;
        const w = 0.0048 * size * (1 - t * 0.55);
        const y = f.mouthLift(x, e) + 0.0105 - t * t * (0.007 + droop) + v * w;
        return f.front(sd * x, y, { ...e, jaw: 0 }, 0.0034 + (1 - v * v) * 0.0046 * size + whisker(i, j) * 0.5);
      }, { surf: hair, weights: only(H), from: [0, CY - 0.04, 0] }));
  switch (style) {
    case 'short': shell(1.5, 0, 0.0048, 0.004); moustache(0, 0.85); return;
    case 'goatee': shell(0.36, 1, 0.0062, 0.024); moustache(0.004, 0.8); return;
    case 'moustache': moustache(0.013, 1.25); return;
    case 'full': shell(1.5, 0, 0.0095, 0.058); moustache(0.004, 1.15); return;
    case 'forked': shell(1.5, 0, 0.0092, 0.082, 1); moustache(0.009, 1.15); return;
    case 'braided': {
      shell(1.5, 0, 0.009, 0.045); moustache(0.007, 1.1);
      beardPlait(b, f, e, hair);
      return;
    }
    case 'sideburns':
      [1, -1].forEach((sd) => b.grid(10, 7, (i, j) => {
        const t = i / 9;
        const span = (0.12 + t * 0.4) * Math.min(1, 0.35 + (1 - t) * 2.6);
        const a = sd * (1.4 - t * 0.05 - (j / 6) * span);
        const w = Math.sin((j / 6) * Math.PI);
        return f.at(lerp(0.02, f.mouthY - 0.012, t), a, e, 0.0008 + 0.0062 * w * Math.min(1, (1 - t) * 6) + whisker(i, j) * 0.6);
      }, { surf: hair, weights: only(H), from: [0, CY - 0.02, 0] }));
  }
}
