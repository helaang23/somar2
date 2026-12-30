import * as THREE from 'three';
import type { BodyLook, HumanSpec } from './CharacterGeometry';
import { FRAME, HB } from './CharacterSkeleton';
import { S, joint, only, type Builder, type GridOpts, type Ring, type Surface, type V3, type Weights } from './MeshBuilder';
import { valueNoise } from './noise';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const bell = (d: number, w: number): number => Math.exp(-(d * d) / (w * w));
type Paint = NonNullable<GridOpts['paint']>;

/** Middle of the palm, where every grip passes; the bind position of the hand sockets. */
export const PALM: V3 = [0.22, 0.81, 0];

/** Cloth and leather are never one flat tone: dust, wear and damp gather in soft patches. */
const worn = (p: THREE.Vector3): number => 0.86 + 0.2 * valueNoise(p.x * 9 + 31, p.y * 7 + p.z * 5, 23);
/** Soft diagonal creases, darkest where cloth is pinched. */
const crease = (p: THREE.Vector3, at: number, spread: number, k: number): number =>
  1 - k * bell(p.y - at, spread) * Math.pow(0.5 + 0.5 * Math.sin(p.y * 120 + p.x * 46 + valueNoise(p.x * 16, p.z * 16, 5) * 7), 2);

/** Middle ground between the two frames: `m` on a man, `f` on a woman. */
const either = (fem: number) => (m: number, f: number): number => lerp(m, f, fem);

/** Shoulders lie inside the wrist line; the arm slants out to meet it. */
export const armIn = (fem: number, y: number): number => either(fem)(FRAME.male.shoulder, FRAME.female.shoulder) * clamp((y - 0.89) / 0.54, 0, 1);
/** Sideways run of the leg from hip to ankle. */
const legIn = (fem: number, y: number): number => fem * (y > 0.48 ? lerp(FRAME.female.knee, FRAME.female.hip, clamp((y - 0.48) / 0.44, 0, 1)) : lerp(FRAME.female.ankle, FRAME.female.knee, clamp((y - 0.08) / 0.4, 0, 1)));

/**
 * Torso sections from hip to collar, for one build, in a figure 7.5 heads tall. A man tapers from
 * the ribs to narrow hips; a woman's ribs are smaller, her waist higher and her pelvis wider. The
 * centres trace the spine: hollow at the waist, forward at the ribs, back again under the neck.
 */
function torsoRings(girth: number, brawn: number, fem: number, grow: number): Ring[] {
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

const armOf = (x: number): number => (x > 0 ? HB.upperArmL : HB.upperArmR);
const thighOf = (x: number): number => (x > 0 ? HB.thighL : HB.thighR);
/** Bends over hips, spine and chest; the shoulder caps follow the arms halfway. */
const torsoW = (p: THREE.Vector3): Weights => {
  if (p.y > 1.345) return [HB.chest, armOf(p.x), smoothstep(Math.abs(p.x), 0.1, 0.18) * smoothstep(p.y, 1.345, 1.405) * 0.5];
  return p.y < 1.14 ? joint(1.04, 0.09, HB.spine, HB.hips)(p) : joint(1.24, 0.1, HB.chest, HB.spine)(p);
};
const skirtW = (p: THREE.Vector3): Weights => [HB.hips, thighOf(p.x), clamp((0.965 - p.y) * 4.6, 0, 0.8) * smoothstep(Math.abs(p.x), 0, 0.09)];

/** A long hem follows both knees a little instead of splitting between the legs. */
const robeW = (p: THREE.Vector3): Weights => (p.y > 0.55 ? [HB.hips, thighOf(p.x), clamp((0.965 - p.y) * 1.9, 0, 0.72) * smoothstep(Math.abs(p.x), 0, 0.12)] : [thighOf(p.x), HB.hips, 1 - 0.72 * smoothstep(Math.abs(p.x), 0, 0.12)]);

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
function buildHand(b: Builder, sd: number, bone: number, surf: Surface, grip: boolean, hi: boolean, fine: boolean): void {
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

/** Everything below the jaw: body, clothes, armour, hands, boots and cape. */
export function buildBody(b: Builder, spec: HumanSpec, skin: Surface): void {
  const hi = spec.lod === 0;
  // Menus and portraits get every stitch; the same body in town or battle keeps the shape with fewer points
  const fine = hi && !!spec.fine;
  const q = (h: number, l: number): number => (fine ? h : hi ? Math.max(l, Math.round(h * 0.7)) : l);
  const look = spec.look;
  // Outfit pieces map onto the tier ladder the soldiers use, piece by piece
  const LADDER: Record<BodyLook, number> = { tunic: 1, robe: 1, gambeson: 1.5, leather: 2, mail: 3, lamellar: 3.5, plate: 4, gilded: 5 };
  const tier = look ? LADDER[look.body] : spec.tier;
  const girth = spec.girth ?? 1;
  const brawn = 1 + (spec.muscle ?? 0) * 0.075;
  const fem = spec.female ? 1 : 0;
  const body: Surface = tier >= 5 ? S.lamellarBrass : tier >= 3.5 ? S.lamellar : tier === 3 ? S.mail : tier === 2 ? S.leather : tier === 1.5 ? S.quilt : look?.body === 'robe' ? S.tintCloth : S.linen;
  const plate = tier >= 5 ? S.brass : S.steel;
  const soft = tier < 3;

  const torso = (grow: number): Ring[] => torsoRings(girth, brawn, fem, grow);
  const base = tier === 1.5 ? 0.016 : tier >= 3 ? 0.012 : 0.006;
  // Cloth blouses over the belt instead of being painted on
  const shell = torso(base).map((r) => (soft && r.c[1] === 1.09 ? { ...r, rx: r.rx + 0.009, rz: r.rz + 0.008, back: r.back! + 0.008 } : soft && r.c[1] === 1.03 ? { ...r, rx: r.rx + 0.005, rz: r.rz + 0.004 } : r));
  b.loft(hi ? shell : shell.filter((_, i) => ![0, 3, 5, 10, 12].includes(i)), q(24, 10), {
    surf: body, weights: torsoW,
    paint: (p, _i, _j, c) => {
      const ax = Math.abs(p.x);
      let k = worn(p);
      k *= 1 - 0.42 * bell(ax - 0.185, 0.035) * bell(p.y - 1.3, 0.075); // under the arm
      k *= 1 - 0.4 * smoothstep(1.075 - p.y, 0, 0.06); // above the belt
      k *= 1 - 0.3 * smoothstep(p.y, 1.478, 1.505); // under the collar
      if (soft) k *= crease(p, 1.1, 0.06, 0.3) * (1 - 0.16 * bell(p.x, 0.02) * smoothstep(p.z, 0, 0.08) * bell(p.y - 1.34, 0.09));
      c.multiplyScalar(k);
    },
  }, 'start');

  /** Radius of the body at a height, for things worn on top. */
  const profile = (off: number): ((y: number, k: 'rx' | 'rz' | 'back') => number) => {
    const rs = torso(off);
    return (y, k) => {
      let i = 0;
      while (i < rs.length - 2 && y > rs[i + 1].c[1]) i++;
      return lerp(rs[i][k]!, rs[i + 1][k]!, clamp((y - rs[i].c[1]) / (rs[i + 1].c[1] - rs[i].c[1]), 0, 1));
    };
  };
  const onBody = (r: ReturnType<typeof profile>, y: number, a: number, more = 0): V3 => {
    const e = 2 / 2.35;
    const s = Math.sin(a);
    const c = Math.cos(a);
    return [Math.sign(s) * Math.pow(Math.abs(s), e) * (r(y, 'rx') + more), y, Math.sign(c) * Math.pow(Math.abs(c), e) * (r(y, c < 0 ? 'back' : 'rz') + more)];
  };

  if (hi && soft) {
    // Standing collar with an open throat, and the short slit below it
    const col: Surface = tier === 2 ? S.darkLeather : { ...body, color: tier === 1.5 ? 0x6f6146 : 0x75654a };
    b.grid(4, 21, (i, j) => {
      const a = 0.3 + (j / 20) * (Math.PI * 2 - 0.6);
      const t = i / 3;
      const open = Math.pow(Math.max(0, Math.cos(a)), 3);
      const r = [0.0675, 0.0705, 0.0735, 0.0695][i];
      return [Math.sin(a) * r, 1.494 + Math.min(1, t * 1.5) * 0.03 - open * 0.02 - (i === 3 ? 0.006 : 0), Math.cos(a) * r * 0.93 - 0.012 + open * 0.006];
    }, { surf: col, weights: (p) => [HB.chest, HB.neck, clamp((p.y - 1.49) * 12, 0, 0.45)], from: [0, 1.5, -0.012], paint: (p, i, _j, c) => { c.multiplyScalar(worn(p) * [0.62, 0.95, 1.08, 0.6][i]); } });
    const at = profile(base + 0.0025);
    b.grid(5, 3, (i, j) => { const y = 1.487 - (i / 4) * 0.085; const x = (j - 1) * 0.0085 * (1 - i / 5); return [x, y, onBody(at, y, 0)[2] - 0.006 * (1 - i / 4) - (j === 1 ? 0.004 : 0)]; }, { surf: { ...col, color: 0x3a2e20 }, weights: only(HB.chest), from: [0, 1.4, -0.1] });
    if (fine && tier < 2) for (let k = 0; k < 2; k++) b.rod([-0.011, 1.462 - k * 0.026, onBody(at, 1.462 - k * 0.026, 0)[2] + 0.001], [0.011, 1.455 - k * 0.026, onBody(at, 1.455 - k * 0.026, 0)[2] + 0.001], 0.0022, 0.0022, 4, S.darkLeather, HB.chest);
  }
  if (fine && look?.body === 'gambeson') {
    const at = profile(base + 0.004);
    // Quilting ridges
    for (let k = -4; k <= 4; k++) b.grid(6, 3, (i, j) => onBody(at, 1.05 + i * 0.066, k * 0.3 + (j - 1) * 0.035, j === 1 ? 0.004 : -0.006), { surf: S.quilt, weights: torsoW, from: [0, 1.2, 0], paint: (_p, _i, j, c) => { c.multiplyScalar(j === 1 ? 1 : 0.55); } });
  }
  if (fine && look?.body === 'leather') {
    const at = profile(base + 0.001);
    for (let k = 0; k < 15; k++) { const p = onBody(at, 1.13 + Math.floor(k / 5) * 0.09, ((k % 5) - 2) * 0.3); b.ball(p, [0.006, 0.006, 0.0045], 3, 5, S.brass, p[1] > 1.24 ? HB.chest : HB.spine); }
  }

  // Tabard over the armour: the only place besides shield, cape and skirt that shows faction colour
  const panel = (front: 1 | -1, half: number, y0: number, y1: number, off: number): void => {
    const rows = q(11, 6);
    const cols = q(9, 4);
    const at = profile(off);
    b.grid(rows, cols, (i, j) => {
      const y = y0 + ((y1 - y0) * i) / (rows - 1);
      const u = (j / (cols - 1)) * 2 - 1;
      const low = Math.max(0, 0.98 - y);
      const flare = Math.min(0.03, low * 0.5) + low * 0.17 + (low > 0 && hi ? Math.sin(u * 8) * 0.012 * low * 2.4 : 0);
      const p = onBody(at, y, u * half, flare);
      return [p[0], y, front * (front > 0 ? p[2] : p[2] * (at(y, 'back') + flare) / (at(y, 'rz') + flare)) + 0.004];
    }, {
      surf: S.tintCloth, from: [0, 1, 0], weights: (p) => (p.y > 0.95 ? torsoW(p) : skirtW(p)),
      wave: (i) => (i < rows * 0.4 ? 0.012 * (1 - i / (rows * 0.4)) : 0),
      paint: (p, i, j, c) => {
        const u = (j / (cols - 1)) * 2 - 1;
        c.multiplyScalar(worn(p) * (1 - 0.32 * smoothstep(0.98 - p.y, 0.02, 0.2) * (0.5 - 0.5 * Math.sin(u * 8))) * (1 - 0.35 * bell(p.y - 1.05, 0.03)) * (i === 0 ? 0.62 : 1));
      },
    });
  };
  if (tier >= 4) {
    // Breastplate follows the chest: narrow waist, full ribs, a keel down the middle
    const at = profile(0.024);
    const pr = q(10, 5);
    const pc = q(17, 7);
    [1, -1].forEach((dir) =>
      b.grid(pr, pc, (i, j) => {
        const t = i / (pr - 1);
        const u = (j / (pc - 1)) * 2 - 1;
        const scoop = Math.pow(1 - Math.abs(u), 1.4) * 0.03;
        const y = 1.1 + t * (0.325 - (dir > 0 ? scoop : 0));
        const a = u * (1.36 - Math.pow(t, 4) * 0.5);
        const keel = dir > 0 ? Math.exp(-u * u * 40) * 0.008 + Math.sin(t * Math.PI) * 0.012 : 0;
        const p = onBody(at, y, dir > 0 ? a : Math.PI - a, 0.002);
        return [p[0], y, p[2] + (dir > 0 ? keel : 0)];
      }, { surf: plate, weights: (p) => (p.y > 1.345 ? [HB.chest, HB.chest, 0] : torsoW(p)), from: [0, 1.25, 0], paint: (p, i, _j, c) => { c.multiplyScalar((0.88 + 0.12 * valueNoise(p.x * 20, p.y * 20, 9)) * (i === 0 ? 0.6 : 1)); } })
    );
    if (fine) {
      // Rolled lower edge and a sun boss
      const w = (y: number, m: number): Ring => ({ c: [0, y, 0.004], rx: at(y, 'rx') + m, rz: at(y, 'rz') + m, back: at(y, 'back') + m, n: 2.35 });
      b.loft([w(1.094, 0), w(1.105, 0.007), w(1.117, 0.003)], 22, { surf: tier >= 5 ? S.steel : S.brass, weights: torsoW }, 'none');
      b.ball([0, 1.31, at(1.31, 'rz') + 0.022], [0.026, 0.026, 0.01], 6, 12, tier >= 5 ? S.steel : S.brass, HB.chest);
    }
    panel(1, 0.8, 0.52, 0.98, 0.024);
    panel(-1, 0.8, 0.52, 0.98, 0.024);
  } else {
    // Poor clothes carry no colours; armour below plate shows them on a short surcoat
    const top = look ? (tier < 2 ? 0 : 0.98) : 1.425;
    if (top) [1, -1].forEach((f) => panel(f as 1 | -1, look ? 0.6 : 0.95, tier >= 2 ? 0.58 : 0.66, top, 0.02));
  }

  // Skirt of the tunic, mail or leather coat: pleats open towards the hem
  const hips = profile(0);
  const sr = q(look?.body === 'robe' ? 12 : 8, 4);
  const sc = q(33, 13);
  // A caftan falls loose to the shins and swings with the stride
  const robe = look?.body === 'robe';
  const hemY = robe ? 0.21 : tier < 2 ? 0.585 : 0.62;
  const pleat = (a: number): number => Math.sin(a * 9 + Math.sin(a * 2) * 1.2);
  b.grid(sr, sc, (i, j) => {
    const t = i / (sr - 1);
    const a = (j / (sc - 1)) * Math.PI * 2;
    const open = Math.pow(t, 0.85);
    const wave = 1 + pleat(a) * (soft ? 0.052 : 0.028) * t + (hi && i === sr - 1 ? 0.018 : 0);
    const yy = 0.99 - t * (0.99 - hemY);
    const sq = (v: number): number => Math.sign(v) * Math.pow(Math.abs(v), 0.88);
    return [sq(Math.sin(a)) * (hips(Math.max(yy, 0.86), 'rx') + 0.009 + open * (robe ? 0.085 : 0.06)) * wave, 0.99 - t * (0.99 - hemY) + (soft ? Math.sin(a * 3 + 1) * 0.008 * t : 0), sq(Math.cos(a)) * (hips(Math.max(yy, 0.86), Math.cos(a) < 0 ? 'back' : 'rz') + 0.008 + open * (robe ? 0.13 : 0.072)) * wave];
  }, {
    surf: robe ? S.tintCloth : tier >= 3 ? S.mail : tier === 2 ? S.darkCloth : tier === 1.5 ? S.quilt : S.linen, wrap: true, weights: robe ? robeW : skirtW, wave: (i) => (i / sr) * (robe ? 0.022 : 0.006),
    paint: (p, i, j, c) => {
      const t = i / (sr - 1);
      c.multiplyScalar(worn(p) * (0.62 + 0.38 * smoothstep(t, 0, 0.16)) * (1 - 0.36 * t * (0.5 - 0.5 * pleat((j / (sc - 1)) * Math.PI * 2))) * (i === sr - 1 ? 0.55 : 1 - 0.16 * smoothstep(t, 0.55, 1)));
    },
  });

  // Belt with a framed buckle, a hanging tail and a pouch
  const bw = (y: number, m: number): Ring => ({ c: [0, y, 0.001], rx: hips(0.985, 'rx') + 0.006 + m, rz: hips(0.985, 'rz') + 0.004 + m, back: hips(0.985, 'back') + 0.006 + m, n: 2.3 });
  b.loft([bw(0.976, 0.011), bw(0.98, 0.0165), bw(1.014, 0.0165), bw(1.018, 0.01)], q(24, 10), { surf: S.darkLeather, weights: joint(1.03, 0.06, HB.spine, HB.hips), paint: (p, i, _j, c) => { c.multiplyScalar(worn(p) * (i === 0 || i === 3 ? 0.6 : 1.05)); } }, 'none');
  if (hi) {
    const z = hips(0.985, 'rz') + 0.025;
    const side = hips(0.985, 'rx') / 0.156;
    [[0, 0.0215, 0.052, 0.006], [0, -0.0215, 0.052, 0.006], [-0.024, 0, 0.006, 0.043], [0.024, 0, 0.006, 0.043], [0.004, 0, 0.04, 0.0045]].slice(0, fine ? 5 : 4).forEach(([x, y, w, h]) => b.box([x, 0.997 + y, z], [w, h, 0.007], S.brass, HB.hips));
    if (fine) b.box([0.058, 0.997, z - 0.007], [0.012, 0.044, 0.012], S.leather, HB.hips);
    b.grid(5, 3, (i, j) => [0.05 + i * 0.004 + (j - 1) * (i === 4 ? 0.003 : 0.0125), 0.985 - i * 0.036, z - 0.002 + Math.sin(i * 0.9) * 0.008 + i * 0.006], { surf: S.darkLeather, weights: skirtW, from: [0, 0.9, 0] });
    b.box([-0.137 * side, 0.945, 0.083 * girth], [0.075, 0.085, 0.04], S.leather, HB.hips, new THREE.Euler(0.05, -0.85, 0));
    b.box([-0.144 * side, 0.967, 0.093 * girth], [0.08, 0.046, 0.044], S.darkLeather, HB.hips, new THREE.Euler(0.05, -0.85, 0));
  }
  const blade = spec.weapon.startsWith('sword') && !spec.bareWeapon;
  const sheathed = look?.slung.find((k) => k.startsWith('sword_1h'));
  if (blade || sheathed || (!look && spec.weapon === 'bow')) {
    b.rod([0.196, 0.99, 0.055], [0.232, 0.36, -0.23], 0.0235, 0.015, q(8, 5), S.darkLeather, HB.hips, 0.5);
    if (fine) { b.rod([0.195, 1.0, 0.06], [0.198, 0.955, 0.04], 0.0265, 0.0258, 8, S.brass, HB.hips, 0.55); b.rod([0.23, 0.4, -0.212], [0.233, 0.345, -0.237], 0.0185, 0.011, 8, S.brass, HB.hips, 0.55); }
  }

  // ---- Limbs: lofts with real muscle bellies that bend smoothly across the joint
  [1, -1].forEach((sd) => {
    const L = sd > 0;
    const [T, K, F, U, A, H] = L ? [HB.thighL, HB.shinL, HB.footL, HB.upperArmL, HB.foreArmL, HB.handL] : [HB.thighR, HB.shinR, HB.footR, HB.upperArmR, HB.foreArmR, HB.handR];
    const legTier = look ? { bare: 0, shoes: 1, boots: 2, greaves: 4 }[look.legs] : tier;
    // Knees, calves and ankles are finer on the slighter frame, thighs are not
    const calf = (y: number): number => 0.09 * smoothstep(0.66 - y, 0, 0.2);
    const legX = 0.1 + legIn(fem, 0.1);
    const legSurf: Surface = legTier >= 3 ? S.mail : look?.legs === 'bare' ? skin : { ...S.darkCloth, color: 0x4a4034 };
    const g = (legTier >= 3 ? 0.005 : 0.002) + (girth - 1) * 0.06 + (brawn - 1) * 0.05;
    const leg = (x: number, y: number, z: number, rx: number, rz: number, back: number, m = 1): Ring => ({ c: [sd * (x + legIn(fem, y)), y, z], rx: (rx + g * m) * (1 - fem * calf(y)), rz: (rz + g * m) * (1 - fem * calf(y)), back: (back + g * m) * (1 - fem * calf(y)) });
    const legs = [
      leg(0.085, 0.93, 0, 0.066, 0.066, 0.084), leg(0.092, 0.84, 0.002, 0.08, 0.084, 0.092), leg(0.098, 0.74, 0.006, 0.077, 0.087, 0.083), leg(0.099, 0.625, 0.006, 0.064, 0.071, 0.067),
      leg(0.099, 0.54, 0.005, 0.054, 0.06, 0.056, 0.8), leg(0.099, 0.495, 0.006, 0.0515, 0.06, 0.05, 0.6), leg(0.099, 0.45, 0.002, 0.048, 0.055, 0.052, 0.6), leg(0.1, 0.385, -0.005, 0.051, 0.05, 0.066, 0.7),
      leg(0.1, 0.32, -0.007, 0.05, 0.046, 0.066, 0.6), leg(0.1, 0.24, -0.006, 0.041, 0.041, 0.05, 0.4), leg(0.1, 0.16, -0.002, 0.033, 0.036, 0.037, 0.3), leg(0.1, 0.09, 0, 0.032, 0.037, 0.036, 0.3),
    ];
    b.loft(hi ? legs : legs.filter((_, i) => ![2, 5, 8].includes(i)), q(13, 7), {
      surf: legSurf, weights: joint(0.485, 0.08, T, K),
      paint: (p, _i, _j, c) => { c.multiplyScalar(worn(p) * (1 - 0.35 * smoothstep(p.y, 0.62, 0.8)) * (legTier < 3 ? crease(p, 0.48, 0.05, 0.4) * crease(p, 0.2, 0.08, 0.25) : 1) * (1 - 0.2 * bell(p.y - 0.48, 0.05) * smoothstep(-p.z, 0, 0.04))); },
    }, 'none');

    // Boot: fitted shaft, folded cuff, sole and heel
    const shoe = legTier <= 1;
    const boot: Surface = look?.legs === 'bare' ? skin : shoe ? S.leather : S.darkLeather;
    const hide: Paint = (p, _i, _j, c) => { c.multiplyScalar(worn(p) * crease(p, 0.115, 0.035, 0.45)); };
    const sh = (y: number, z: number, rx: number, rz: number, back: number): Ring => ({ c: [sd * legX, y, z], rx, rz, back });
    if (look?.legs !== 'bare') {
      b.loft(shoe ? [sh(0.165, -0.002, 0.041, 0.043, 0.045), sh(0.145, -0.002, 0.043, 0.045, 0.047), sh(0.11, 0.001, 0.039, 0.045, 0.043), sh(0.075, 0.004, 0.039, 0.053, 0.05)]
        : [sh(0.345, -0.007, 0.057, 0.055, 0.073), sh(0.25, -0.006, 0.0485, 0.05, 0.058), sh(0.17, -0.002, 0.041, 0.045, 0.046), sh(0.12, 0.001, 0.039, 0.045, 0.043), sh(0.075, 0.004, 0.04, 0.054, 0.05)],
      q(12, 7), { surf: boot, weights: joint(0.1, 0.035, K, F), paint: hide }, 'none');
      if (hi && !shoe) b.loft([sh(0.352, -0.007, 0.054, 0.052, 0.07), sh(0.354, -0.007, 0.064, 0.062, 0.079), sh(0.322, -0.007, 0.065, 0.062, 0.08), sh(0.3, -0.006, 0.062, 0.06, 0.077), sh(0.302, -0.006, 0.052, 0.05, 0.066)], 14, { surf: S.leather, weights: only(K), paint: (p, i, _j, c) => { c.multiplyScalar(worn(p) * (i > 2 ? 0.55 : 0.95)); } }, 'none');
      if (fine) [shoe ? 0.128 : 0.142].forEach((y) => b.loft([sh(y - 0.007, 0, 0.042, 0.047, 0.047), sh(y, 0, 0.0455, 0.0505, 0.0505), sh(y + 0.007, 0, 0.0425, 0.0475, 0.0475)], 10, { surf: S.darkLeather, weights: only(K) }, 'none'));
    }
    const long = 1 - fem * 0.035;
    const foot = (z: number, top: number, rx: number, low = 0.006): Ring => ({ c: [sd * (legX + 0.002 + Math.max(0, z) * 0.06), (top + low) / 2, z * long], rx: rx * 0.95, rz: (top - low) / 2, u: [1, 0, 0], v: [0, 1, 0], n: 2.3 });
    b.loft(hi ? [foot(-0.066, 0.05, 0.02, 0.014), foot(-0.056, 0.082, 0.033), foot(-0.02, 0.112, 0.038), foot(0.025, 0.106, 0.041), foot(0.065, 0.08, 0.045), foot(0.11, 0.058, 0.048), foot(0.15, 0.045, 0.043), foot(0.178, 0.036, 0.032), foot(0.194, 0.026, 0.014, 0.01)]
      : [foot(-0.062, 0.07, 0.026), foot(0.0, 0.112, 0.04), foot(0.11, 0.058, 0.048), foot(0.185, 0.034, 0.024)], q(11, 6), { surf: boot, weights: only(F), paint: (p, _i, _j, c) => { c.multiplyScalar(worn(p) * (0.6 + 0.4 * smoothstep(p.y, 0.004, 0.03)) * (1 - 0.3 * bell(p.z - 0.085, 0.012) * smoothstep(p.y, 0.03, 0.06))); } });
    if (fine && look?.legs !== 'bare') {
      const sole = (z: number, r: number): Ring => ({ c: [sd * (legX + 0.002 + Math.max(0, z) * 0.06), 0.0075, z * long], rx: r * 0.95, rz: 0.0075, u: [1, 0, 0], v: [0, 1, 0], n: 3.5 });
      b.loft([sole(-0.071, 0.024), sole(-0.05, 0.037), sole(0.02, 0.041), sole(0.11, 0.051), sole(0.16, 0.044), sole(0.196, 0.02)], 8, { surf: { ...S.darkLeather, color: 0x241a13 }, weights: only(F) });
    }
    if (legTier >= 4) {
      // Greave and knee cop
      const metal = legTier === 5 || (look && tier >= 5) ? S.brass : S.steel;
      b.grid(q(7, 3), q(9, 5), (i, j) => {
        const t = i / (q(7, 3) - 1);
        const y = 0.12 + t * 0.33;
        const a = ((j / (q(9, 5) - 1)) * 2 - 1) * 1.8;
        const r = 0.047 + bell(t - 0.72, 0.4) * 0.014;
        return [sd * (0.1 + legIn(fem, y)) + Math.sin(a) * r, y, Math.cos(a) * (r + 0.008) + (Math.abs(a) < 0.1 ? 0.005 : 0) - 0.004];
      }, { surf: metal, weights: only(K), from: [sd * legX, 0.3, -0.02] });
      b.ball([sd * (0.099 + legIn(fem, 0.488)), 0.488, 0.034], [0.052, 0.056, 0.04], q(7, 5), q(10, 6), metal === S.brass ? S.steel : S.brass, K);
    }

    // Arm: deltoid, biceps, elbow, forearm, wrist
    const sleeve = tier >= 3 ? S.mail : tier === 2 ? { ...S.darkCloth, color: 0x51463a } : tier === 1.5 ? S.quilt : S.linen;
    const s = (tier >= 3 ? 0.006 : tier === 1.5 ? 0.008 : 0.004) + (brawn - 1) * 0.1 + (girth - 1) * 0.03 - fem * 0.006;
    const hands = look?.hands ?? (tier >= 4 ? 'plate' : tier >= 3 ? 'leather' : 'wraps');
    const arm = (x: number, y: number, z: number, rx: number, rz: number, m = 1): Ring => ({ c: [sd * (x - armIn(fem, y)), y, z], rx: rx + s * m - fem * 0.007 * smoothstep(y, 1.13, 1.36), rz: rz + s * m - fem * 0.007 * smoothstep(y, 1.13, 1.36) });
    const arms = [
      arm(0.146, 1.45, -0.0115, 0.024, 0.03, 0.5), arm(0.168, 1.4395, -0.0095, 0.0395, 0.046), arm(0.188, 1.413, -0.007, 0.0525, 0.0595), arm(0.2, 1.375, -0.005, 0.057, 0.0635), arm(0.2045, 1.32, -0.003, 0.0505, 0.0575),
      arm(0.208, 1.245, 0, 0.0445, 0.053), arm(0.2115, 1.18, -0.001, 0.039, 0.045, 0.9), arm(0.214, 1.131, -0.005, 0.0365, 0.041, 0.8), arm(0.216, 1.087, -0.002, 0.0405, 0.043, 0.6), arm(0.2175, 1.032, 0.002, 0.0395, 0.04, 0.4),
      arm(0.2195, 0.96, 0.001, 0.031, 0.033, 0.3), arm(0.22, 0.9, 0, 0.0245, 0.0285, 0.2),
    ];
    b.loft(hi ? arms : arms.filter((_, i) => ![0, 3, 6, 9].includes(i)), q(13, 7), {
      surf: sleeve, weights: (p) => (p.y > 1.39 ? [U, HB.chest, clamp((p.y - 1.39) * 7, 0, 0.46)] : joint(1.129, 0.06, U, A)(p)),
      paint: (p, _i, _j, c) => { c.multiplyScalar(worn(p) * (soft ? crease(p, 1.13, 0.06, 0.45) * crease(p, 1.36, 0.05, 0.18) : 1) * (1 - 0.32 * smoothstep(0.205 - armIn(fem, p.y) - Math.abs(p.x), 0, 0.035) * smoothstep(1.42 - p.y, 0, 0.06) * smoothstep(p.y, 1.15, 1.3))); },
    }, 'start');
    const glove = look ? (hands === 'plate' ? S.steel : hands === 'leather' ? S.darkLeather : hands === 'wraps' ? S.linen : skin) : tier >= 3 ? S.darkLeather : skin;
    if (hands === 'bare') {
      // Loose sleeve, a little wide at the hem, over a bare wrist
      const hem = (y: number, r: number): Ring => ({ c: [sd * 0.2195, y, 0.001], rx: r, rz: r * 1.08 });
      b.loft([hem(1.0, 0.0385), hem(0.955, 0.041), hem(0.925, 0.0445), hem(0.921, 0.0435), hem(0.94, 0.0262)], q(12, 6), { surf: sleeve, weights: only(A), paint: (p, i, _j, c) => { c.multiplyScalar(worn(p) * [0.95, 1, 0.62, 0.5, 0.3][i] * crease(p, 0.97, 0.03, 0.3)); } }, 'none');
      b.loft([hem(0.96, 0.029), hem(0.93, 0.027), hem(0.888, 0.0245)], q(9, 5), { surf: skin, weights: only(A), paint: (p, i, _j, c) => { if (!i) c.multiplyScalar(0.5); } }, 'none');
    } else {
      const cuff = (y: number, rx: number): Ring => ({ c: [sd * 0.219, y, 0.0015], rx, rz: rx * 1.07 });
      const cs = hands === 'plate' ? (look ? S.steel : plate) : hands === 'leather' ? S.darkLeather : look ? S.linen : S.leather;
      b.loft([cuff(1.082, 0.047), cuff(1.076, 0.0495), cuff(1.02, 0.045), cuff(0.95, 0.037), cuff(0.905, 0.033), cuff(0.888, 0.036)], q(11, 6), { surf: cs, weights: only(A), paint: (p, i, _j, c) => { c.multiplyScalar(worn(p) * (i === 0 ? 0.5 : 1) * (hands === 'wraps' ? 0.8 + 0.25 * Math.sin(p.y * 330 + p.z * 40) : 1)); } }, 'none');
      if (fine && hands !== 'wraps') [1.045, 0.945].forEach((y) => b.loft([cuff(y - 0.006, y > 1 ? 0.0475 : 0.037), cuff(y, y > 1 ? 0.051 : 0.041), cuff(y + 0.006, y > 1 ? 0.049 : 0.0385)], 10, { surf: hands === 'plate' ? S.brass : S.leather, weights: only(A) }, 'none'));
    }
    const holds = L ? spec.shield || spec.grips === 'both' : spec.grips !== 'none' && !spec.bareWeapon;
    buildHand(b, sd, H, glove, holds, hi, fine);

    // Pauldrons
    if (tier >= 4 || look?.cape === 'pauldrons') {
      for (let p = 0; p < 3; p++) {
        const y = 1.472 - p * 0.046;
        const out = 0.2 - armIn(fem, 1.43) + p * 0.013;
        b.grid(q(5, 3), q(9, 5), (i, j) => {
          const t = i / (q(5, 3) - 1);
          const a = ((j / (q(9, 5) - 1)) * 2 - 1) * 1.45;
          const r = 0.058 + t * 0.022 + p * 0.003;
          return [sd * (out - 0.03 + Math.cos(a) * r * 0.9), y - t * 0.062, Math.sin(a) * (r + 0.022) - 0.007];
        }, { surf: look?.cape === 'pauldrons' ? S.brass : p === 0 || tier < 5 ? S.steel : S.brass, weights: () => [U, HB.chest, 0.45 - p * 0.18], from: [sd * (out - 0.03), y - 0.08, 0], paint: (_p, i, _j, c) => { c.multiplyScalar(i === 0 ? 0.55 : 1); } });
      }
    } else if (look ? look.cape === 'mail' : tier >= 2) {
      b.grid(q(6, 4), q(12, 6), (i, j) => {
        const t = (i / (q(6, 4) - 1)) * 1.4;
        const a = (j / (q(12, 6) - 1)) * Math.PI * 2;
        return [sd * (0.186 - armIn(fem, 1.43) + Math.sin(t) * Math.cos(a) * 0.082), 1.405 + Math.cos(t) * 0.064, Math.sin(t) * Math.sin(a) * 0.085 - 0.007];
      }, { surf: look ? S.mail : tier === 3 ? S.steel : S.leather, weights: () => [U, HB.chest, 0.4], from: [sd * (0.18 - armIn(fem, 1.43)), 1.36, 0], wrap: true, paint: (_p, i, _j, c) => { c.multiplyScalar(i === q(6, 4) - 1 ? 0.6 : 1); } });
    }
  });

  const { culture } = spec;
  if (look ? look.cape === 'fur' || look.cape === 'mail' : culture === 'volgrad' || culture === 'skarheim' || spec.helmet === 'hood') {
    // Northern fur mantle
    const m = (y: number, rx: number, rz: number, back: number): Ring => ({ c: [0, y, -0.01], rx: rx - armIn(fem, 1.43) * smoothstep(rx, 0.08, 0.2), rz, back, n: 2.2 });
    b.loft([m(1.35, 0.262, 0.146, 0.156), m(1.395, 0.268, 0.142, 0.156), m(1.435, 0.25, 0.126, 0.146), m(1.468, 0.196, 0.106, 0.126), m(1.495, 0.13, 0.092, 0.106), m(1.52, 0.088, 0.082, 0.088), m(1.512, 0.058, 0.055, 0.06)], q(24, 10), {
      surf: look?.cape === 'mail' ? S.mail : { ...S.fur, color: culture === 'skarheim' ? 0x6e6254 : 0x4e3a2a }, weights: (p) => [HB.chest, armOf(p.x), clamp((Math.abs(p.x) - 0.12) * 4, 0, 0.42)],
      paint: (p, i, _j, c) => { c.multiplyScalar((0.72 + 0.4 * valueNoise(p.x * 40, p.y * 40 + p.z * 40, 3)) * (i === 0 ? 0.6 : 1)); },
    }, 'none');
  }

  // ---- Cape: hung from the shoulders on two trailing bones, rippled in the vertex shader
  if (look ? look.cape !== 'none' && look.cape !== 'mail' : tier >= 3 || culture === 'gaeloc') {
    // A traveller's cloak ends at the hip, a commander's nearly sweeps the ground
    const hang = look?.cape === 'wool' ? 0.62 : 0.915;
    const rows = q(11, 6);
    const cols = q(15, 6);
    const fold = (u: number): number => Math.cos(u * 11);
    b.grid(rows, cols, (i, j) => {
      const t = i / (rows - 1);
      const u = (j / (cols - 1)) * 2 - 1;
      const top = 1 - smoothstep(t, 0, 0.16);
      return [u * (0.205 - armIn(fem, 1.43) * 0.8 + t * 0.1), 1.468 - t * hang - top * Math.pow(Math.abs(u), 2.2) * 0.035, -0.136 - t * 0.075 + (1 - Math.cos(u * 1.25)) * 0.11 * (1 - t * 0.6) + top * Math.pow(Math.abs(u), 3) * 0.05 + fold(u) * 0.013 * (0.25 + t)];
    }, {
      surf: look?.cape === 'wool' ? { ...S.darkCloth, color: 0x5c5240 } : S.tintCloth, from: [0, 1.1, 0.2],
      weights: (p) => (p.y > 1.38 ? [HB.cape1, HB.chest, clamp((p.y - 1.36) * 12, 0, 0.85)] : joint(1.02, 0.16, HB.cape1, HB.cape2)(p)),
      wave: (i) => Math.pow(i / (rows - 1), 1.4) * 0.05,
      paint: (p, i, j, c) => { const t = i / (rows - 1); c.multiplyScalar(worn(p) * (1 - 0.34 * (0.5 + 0.5 * fold((j / (cols - 1)) * 2 - 1)) * (0.4 + t * 0.6)) * (i === rows - 1 ? 0.6 : 1)); },
    });
    if (hi) {
      const z = 0.082;
      b.rod([0.1, 1.45, z - 0.012], [-0.1, 1.45, z - 0.012], 0.006, 0.006, 5, S.leather, HB.chest);
      [0.1, -0.1].forEach((x) => b.ball([x, 1.448, z - 0.01], [0.019, 0.019, 0.01], 5, 10, S.brass, HB.chest));
    }
  }
}
