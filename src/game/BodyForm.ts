import * as THREE from 'three';
import { FRAME, HB } from './CharacterSkeleton';
import { S, joint, only, type Builder, type GridOpts, type Ring, type Surface, type V3, type Weights } from './MeshBuilder';
import { valueNoise } from './noise';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
export const bell = (d: number, w: number): number => Math.exp(-(d * d) / (w * w));
export type Paint = NonNullable<GridOpts['paint']>;

/** Middle of the palm, where every grip passes; the bind position of the hand sockets. */
export const PALM: V3 = [0.22, 0.81, 0];

/** Cloth and leather are never one flat tone: dust, wear and damp gather in soft patches. */
export const worn = (p: THREE.Vector3): number => 0.86 + 0.2 * valueNoise(p.x * 9 + 31, p.y * 7 + p.z * 5, 23);
/** Soft diagonal creases, darkest where cloth is pinched. */
export const crease = (p: THREE.Vector3, at: number, spread: number, k: number): number =>
  1 - k * bell(p.y - at, spread) * Math.pow(0.5 + 0.5 * Math.sin(p.y * 120 + p.x * 46 + valueNoise(p.x * 16, p.z * 16, 5) * 7), 2);

/** Middle ground between the two frames: `m` on a man, `f` on a woman. */
const either = (fem: number) => (m: number, f: number): number => lerp(m, f, fem);

/** Shoulders lie inside the wrist line; the arm slants out to meet it. */
export const armIn = (fem: number, y: number): number => either(fem)(FRAME.male.shoulder, FRAME.female.shoulder) * clamp((y - 0.89) / 0.54, 0, 1);
/** Sideways run of the leg from hip to ankle. */
export const legIn = (fem: number, y: number): number => fem * (y > 0.48 ? lerp(FRAME.female.knee, FRAME.female.hip, clamp((y - 0.48) / 0.44, 0, 1)) : lerp(FRAME.female.ankle, FRAME.female.knee, clamp((y - 0.08) / 0.4, 0, 1)));

/**
 * Torso sections from hip to collar, for one build, in a figure 7.5 heads tall. A man tapers from
 * the ribs to narrow hips; a woman's ribs are smaller, her waist higher and her pelvis wider. The
 * centres trace the spine: hollow at the waist, forward at the ribs, back again under the neck.
 */
export function torsoRings(girth: number, brawn: number, fem: number, grow: number): Ring[] {
  const e = either(fem);
  const ribs = 0.5 + girth * 0.5;
  const hip = 0.35 + girth * 0.65;
  const sh = 0.72 + brawn * 0.28;
  const r = (y: number, z: number, rx: number, rz: number, back: number, n: number, g = 1): Ring => ({ c: [0, y, z], rx: rx + grow * g, rz: rz + grow * g, back: back + grow * g, n });
  return [
    r(0.86, 0, e(0.157, 0.171) * hip, 0.11 * girth, e(0.122, 0.132) * girth, 2.2),
    r(0.95, 0, e(0.153, 0.168) * hip, 0.109 * girth, e(0.122, 0.133) * girth, 2.25),
    r(1.03, e(0.004, 0.008), e(0.143, 0.142) * girth, 0.108 * girth, e(0.103, 0.107) * girth, 2.3),
    r(1.09, e(0.006, 0.011), e(0.14, 0.122) * girth, e(0.111, 0.104) * girth, e(0.099, 0.095) * girth, 2.3),
    r(1.17, e(0.006, 0.009), e(0.15, 0.129) * girth, e(0.116, 0.106) * girth, e(0.107, 0.1) * girth, 2.35),
    r(1.25, 0.004, e(0.163, 0.139) * ribs, e(0.124, 0.12) * ribs, e(0.12, 0.112), 2.4),
    r(1.32, e(0.002, 0), e(0.173, 0.145) * ribs * brawn, e(0.13, 0.133) * ribs * (0.6 + brawn * 0.4), e(0.128, 0.117), 2.45),
    r(1.375, -0.005, e(0.179, 0.144) * sh * brawn, e(0.121, 0.113) * ribs, e(0.128, 0.115), 2.35),
    r(1.412, -0.01, e(0.182, 0.142) * sh, e(0.103, 0.094), e(0.119, 0.107), 2.2),
    r(1.44, -0.0125, e(0.166, 0.127) * sh, e(0.087, 0.079), e(0.107, 0.096), 2.1, 0.9),
    r(1.463, -0.0145, e(0.138, 0.104) * sh, e(0.074, 0.067), e(0.095, 0.084), 2, 0.8),
    r(1.482, -0.0145, e(0.106, 0.081), e(0.066, 0.059), e(0.082, 0.072), 2, 0.7),
    r(1.496, -0.013, e(0.082, 0.067), e(0.06, 0.054), e(0.071, 0.063), 2, 0.6),
    r(1.506, -0.012, e(0.066, 0.059), e(0.057, 0.052), e(0.063, 0.057), 2, 0.5),
  ];
}

export const armOf = (x: number): number => (x > 0 ? HB.upperArmL : HB.upperArmR);
const thighOf = (x: number): number => (x > 0 ? HB.thighL : HB.thighR);
/** Bends over hips, spine and chest; the shoulder caps follow the arms halfway. */
export const torsoW = (p: THREE.Vector3): Weights => {
  if (p.y > 1.345) return [HB.chest, armOf(p.x), smoothstep(Math.abs(p.x), 0.1, 0.18) * smoothstep(p.y, 1.345, 1.405) * 0.5];
  return p.y < 1.14 ? joint(1.04, 0.09, HB.spine, HB.hips)(p) : joint(1.24, 0.1, HB.chest, HB.spine)(p);
};
/** By bearing round the hips, not by distance: every layer at one bearing then swings alike and none cuts through another. */
const aside = (p: THREE.Vector3, full: number): number => smoothstep(Math.abs(p.x) / Math.max(0.05, Math.hypot(p.x, p.z)), 0, full);
export const skirtW = (p: THREE.Vector3): Weights => [HB.hips, thighOf(p.x), clamp((0.965 - p.y) * 4.6, 0, 0.85) * aside(p, 0.5)];

/** A long hem follows both knees a little instead of splitting between the legs. */
export const robeW = (p: THREE.Vector3): Weights => (p.y > 0.55 ? [HB.hips, thighOf(p.x), clamp((0.965 - p.y) * 1.9, 0, 0.72) * aside(p, 0.65)] : [thighOf(p.x), HB.hips, 1 - 0.72 * aside(p, 0.65)]);

/** Neck and the slope of the trapezius, skin only; shared by every head. */
export function buildNeck(b: Builder, skin: Surface, k: number, seg: number, fem = 0): void {
  // A man's nape runs wide into the shoulders; a woman's neck is a slimmer column with a gentler foot
  const foot = k * lerp(1, 0.86, fem);
  // Two cords run from behind the ear to the collarbone; a man's throat has its small knob
  const was = b.warp;
  b.warp = (v) => {
    if (v.z > 0) {
      const up = clamp((v.y - 1.48) / 0.09, 0, 1);
      v.z += (0.0028 * bell(Math.abs(v.x) - lerp(0.012, 0.045, up), 0.012) * (1 - fem * 0.4) + 0.005 * (1 - fem) * bell(v.x, 0.013) * bell(v.y - 1.529, 0.012)) * smoothstep(v.z, 0.01, 0.04);
    }
    return v;
  };
  b.loft([
    { c: [0, 1.462, -0.016], rx: 0.108 * foot, rz: 0.062 * k, back: 0.08 * k }, { c: [0, 1.487, -0.015], rx: 0.083 * foot, rz: 0.058 * k, back: 0.07 * k },
    { c: [0, 1.51, -0.012], rx: 0.063 * k, rz: 0.056 * k, back: 0.062 * k }, { c: [0, 1.535, -0.008], rx: 0.0565 * k, rz: 0.054 * k, back: 0.06 * k },
    { c: [0, 1.565, -0.004], rx: 0.055 * k, rz: 0.054 * k, back: 0.062 * k }, { c: [0, 1.61, 0], rx: 0.054 * k, rz: 0.05 * k, back: 0.066 * k },
  ], seg, {
    surf: skin, weights: (p) => (p.y > 1.505 ? joint(1.545, 0.045, HB.head, HB.neck)(p) : joint(1.475, 0.03, HB.neck, HB.chest)(p)),
    paint: (p, _i, _j, c) => {
      // Shadow under the jaw, and the two cords running down to the collarbone
      const front = smoothstep(p.z, -0.01, 0.035);
      c.multiplyScalar((1 - smoothstep(p.y, 1.522, 1.57) * front * 0.42) * (1 - smoothstep(1.505 - p.y, 0, 0.03) * 0.25));
      // Skin folds round the throat, and the colour cools away from the light
      const fold = bell(p.y - 1.533 - p.x * 0.1, 0.0032) + bell(p.y - 1.512 + p.x * 0.07, 0.003) * 0.8;
      c.multiplyScalar(1 - fold * 0.13 * (0.4 + front * 0.6));
      const shade = smoothstep(p.y, 1.515, 1.57);
      c.r *= 1 - shade * 0.06; c.b *= 1 + shade * 0.05;
      c.multiplyScalar(1 - front * 0.12 * bell(Math.abs(p.x) - lerp(0.012, 0.045, clamp((p.y - 1.48) / 0.09, 0, 1)) - 0.011, 0.006));
    },
  }, 'none');
  b.warp = was;
}

/** A fist closed round the palm axis, or an open hand at rest. The thumb side is local +Z. */
export function buildHand(b: Builder, sd: number, bone: number, surf: Surface, grip: boolean, hi: boolean, fine: boolean): void {
  const [x, y] = PALM;
  const at = (dx: number, yy: number, z: number): V3 => [sd * (x + dx), yy, z];
  const shade: Paint = (p, _i, _j, c) => { c.multiplyScalar(0.94 - 0.22 * bell(p.y - 0.895, 0.014)); };
  const out = grip ? 0.029 : 0.014;
  b.loft([
    { c: at(0, 0.905, 0), rx: 0.023, rz: 0.029 }, { c: at(0.002, 0.872, 0.001), rx: 0.0195, rz: 0.034 },
    { c: at(out * 0.62, 0.84, 0.002), rx: 0.0155, rz: 0.04 }, { c: at(out, 0.808, 0), rx: 0.0135, rz: 0.0415 }, { c: at(out * 0.95, 0.782, -0.002), rx: 0.0115, rz: 0.039 },
  ], fine ? 9 : hi ? 7 : 5, { surf, weights: only(bone), paint: shade });
  // Each finger is a short tube bent round the haft: knuckle, underside, and back up to the palm
  const finger = (z: number, r: number, len: number): void => {
    const n = fine ? 6 : 5;
    const rings: Ring[] = [];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      if (grip) {
        const a = lerp(0.15, 4.05 * len, t);
        const R = lerp(0.029, 0.0255, t);
        rings.push({ c: at(Math.cos(a) * R, y - 0.004 - Math.sin(a) * R, z), rx: r * (1 - t * 0.22), rz: r * (1 - t * 0.22), u: [sd * Math.cos(a), -Math.sin(a), 0], v: [0, 0, 1] });
      } else {
        const a = lerp(0, 1.15, t * t);
        rings.push({ c: at(0.013 - Math.sin(a) * 0.036, 0.785 - t * 0.088 * len + (1 - Math.cos(a)) * 0.02, z * (1 - t * 0.12)), rx: r * (0.95 - t * 0.3), rz: r * (0.95 - t * 0.25) });
      }
    }
    b.loft(rings, fine ? 6 : 4, { surf, weights: only(bone), paint: (_p, i, _j, c) => { c.multiplyScalar(0.9 - 0.12 * (i / n)); } });
  };
  if (hi) [[0.029, 0.0098, 0.95], [0.0098, 0.0102, 1.0], [-0.0098, 0.0099, 0.98], [-0.028, 0.0086, 0.9]].forEach(([z, r, l]) => finger(z, r, l));
  else {
    // One mitten-like curl reads the same from a few metres
    b.grid(4, 3, (i, j) => {
      const t = i / 3;
      const a = grip ? lerp(0.1, 3.9, t) : t * 0.9;
      const z = (j - 1) * 0.037;
      return grip ? at(Math.cos(a) * 0.035, y - 0.004 - Math.sin(a) * 0.035, z) : at(0.02 - Math.sin(a) * 0.03, 0.785 - t * 0.066, z);
    }, { surf, weights: only(bone), from: at(grip ? 0 : -0.03, y - 0.01, 0) });
  }
  if (!hi) return;
  // Thumb folds over the first two fingers
  const thumb: Ring[] = grip
    ? [{ c: at(0.008, 0.862, 0.03), rx: 0.0125, rz: 0.0125 }, { c: at(-0.012, 0.838, 0.041), rx: 0.0115, rz: 0.0112 }, { c: at(-0.03, 0.817, 0.036), rx: 0.0102, rz: 0.01 }, { c: at(-0.036, 0.797, 0.022), rx: 0.0082, rz: 0.0082 }]
    : [{ c: at(0.002, 0.862, 0.03), rx: 0.012, rz: 0.012 }, { c: at(-0.004, 0.83, 0.047), rx: 0.0108, rz: 0.0105 }, { c: at(-0.012, 0.798, 0.05), rx: 0.0085, rz: 0.0085 }];
  b.loft(thumb, fine ? 6 : 4, { surf, weights: only(bone) });
}
