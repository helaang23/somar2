import * as THREE from 'three';
import type { FaceDNA } from '../data/types';
import { HB } from '../game/CharacterSkeleton';
import { buildNeck } from '../game/BodyForm';
import { Builder, S, hairOf, headLocal, headScale, only, skinOf, type Surface, type V3 } from '../game/MeshBuilder';
import { valueNoise } from '../game/noise';
import { LAYER } from '../game/SurfaceArrays';
import { BEARD_STYLES, HAIR_PALETTE, HAIR_STYLES, IRIS_PALETTE, MARKINGS, SKIN_PALETTE } from './faceDna';

/** Facial poses blended on top of the sculpted face, in morph target order. */
export const EXPRESSIONS = ['jaw', 'smile', 'frown', 'blink', 'brow'] as const;
export type Expression = (typeof EXPRESSIONS)[number];
type Pose = Record<Expression, number>;
const NEUTRAL: Pose = { jaw: 0, smile: 0, frown: 0, blink: 0, brow: 0 };

const CY = 1.7;
const H = HB.head;
const _l = new THREE.Vector3();
const { smoothstep, clamp, lerp } = THREE.MathUtils;
const bump = (x: number, y: number, sx: number, sy: number): number => Math.exp(-((x * x) / (sx * sx) + (y * y) / (sy * sy)));

/** Everything the sliders decide, turned into metres around the skull centre. */
class FaceShape {
  public readonly eyeX: number; public readonly eyeY: number; public readonly eyeR: number;
  public readonly browY: number; public readonly mouthY: number; public readonly mouthW: number;
  public readonly noseY: number; public readonly chinY: number;
  private readonly up: number; private readonly down: number;
  public readonly old: number;
  private readonly k: Record<string, number>;

  constructor(public readonly d: FaceDNA, public readonly lite = false, public readonly tones?: { skin: number; hair: number }) {
    const k = (key: keyof FaceDNA): number => (d[key] as number) - 0.5;
    this.k = Object.fromEntries(Object.entries(d).filter(([, v]) => typeof v === 'number').map(([n]) => [n, k(n as keyof FaceDNA)]));
    this.old = smoothstep(d.age, 34, 74);
    const child = smoothstep(16 - d.age, 0, 12);
    this.up = 1 + this.k.foreheadHeight * 0.26 + child * 0.06;
    this.down = 1 + this.k.chinLength * 0.38 - child * 0.16;
    this.eyeX = 0.0315 + this.k.eyeSpacing * 0.013;
    this.eyeY = 0.0095 + this.k.eyeHeight * 0.016 - child * 0.006;
    this.eyeR = 0.0118 * (1 + this.k.eyeSize * 0.42 + child * 0.12);
    this.browY = this.eyeY + 0.0205 + this.k.browHeight * 0.011;
    this.noseY = -0.0215 - this.k.noseLength * 0.017;
    this.mouthY = Math.min(this.noseY - 0.021, -0.0535 - this.k.mouthHeight * 0.013);
    this.mouthW = 0.0225 + this.k.mouthWidth * 0.015;
    this.chinY = this.fromBase(-0.093);
  }

  /** Stretches forehead and chin; everything between brow and mouth keeps its height. */
  public fromBase(y: number): number {
    return y > 0.03 ? 0.03 + (y - 0.03) * this.up : y < -0.05 ? -0.05 + (y + 0.05) * this.down : y;
  }
  private toBase(y: number): number {
    return y > 0.03 ? 0.03 + (y - 0.03) / this.up : y < -0.05 ? -0.05 + (y + 0.05) / this.down : y;
  }
  /** Half width and half depth of the skull at a height. */
  public section(y: number): [number, number] {
    const b = clamp(this.toBase(y), -0.118, 0.118);
    // Rounder below than an ellipse: a full jaw running into a blunt chin
    const s = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(b) / 0.118, b < 0 ? 2.35 : 2)), b < 0 ? 0.4 : 0.44);
    const k = this.k;
    let rx = 0.0765 * (1 + k.faceWidth * 0.17);
    let rz = 0.094;
    if (b < 0) {
      const t = Math.pow(-b / 0.118, 1.5);
      rx *= 1 - (0.265 - k.jawWidth * 0.2) * t;
      rz *= 1 - 0.07 * t;
    }
    // Jaw corners sit higher or lower with the jaw angle; the chin has its own width
    rx *= 1 + bump(0, b + 0.062 - k.jawAngle * 0.03, 1, 0.024) * (0.035 + k.jawWidth * 0.22);
    rx *= 1 + bump(0, b + 0.104, 1, 0.016) * (0.06 + k.chinWidth * 0.46);
    rx *= 1 + bump(0, b + 0.012 - k.cheekHeight * 0.02, 1, 0.022) * 0.02;
    return [rx * s, rz * s];
  }
  /** Forward relief of the face at a point, before expressions. */
  private relief(x: number, y: number, e: Pose): number {
    const k = this.k;
    const ax = Math.abs(x);
    const nw = 1 + k.noseWidth * 0.75;
    const bridgeTop = this.eyeY + 0.006;
    let d = 0;
    // Nose: bridge from brow to tip, tip, wings
    const run = clamp((bridgeTop - y) / (bridgeTop - this.noseY), 0, 1);
    const onNose = smoothstep(y, this.noseY - 0.012, this.noseY - 0.003) * (1 - smoothstep(y, bridgeTop, bridgeTop + 0.016));
    const hump = Math.sin(run * Math.PI) * k.noseBridge * 0.009;
    d += Math.exp(-Math.pow(x / ((0.0072 + run * 0.0048) * nw), 2)) * onNose * (0.0068 + run * (0.0098 + k.noseTip * 0.011) + hump);
    d += bump(x, y - this.noseY - k.noseAngle * 0.008, 0.0098 * nw, 0.0092) * (0.0052 + k.noseTip * 0.008);
    d += bump(ax - 0.0105 * nw, y - this.noseY + 0.003, 0.0056 * (1 + k.nostril * 0.6), 0.0062) * (0.0088 + k.nostril * 0.008);
    // Eye sockets, brow ridge, temples
    d -= bump(ax - this.eyeX, y - this.eyeY, 0.0192, 0.0128) * (0.0132 + k.eyeDepth * 0.009);
    d -= bump(ax - 0.0125, y - this.eyeY - 0.004, 0.0065, 0.011) * 0.0042;
    d += bump(ax - this.eyeX * 0.95, y - this.browY - 0.001, 0.024, 0.0112) * (0.0056 + (this.d.gender === 'male' ? 0.0022 : 0));
    // Cheekbones above, hollows below
    d += bump(ax - 0.046, y + 0.011 - k.cheekHeight * 0.018, 0.021, 0.0155) * (0.0046 + k.faceWidth * 0.004 + e.smile * 0.0045);
    d -= bump(ax - 0.046, y + 0.043, 0.018, 0.02) * (0.0015 + k.cheekDepth * 0.013 + this.old * 0.003);
    // Lips
    const c = this.mouthLift(x, e);
    const mw = this.mouthW * (1 + e.smile * 0.16);
    const span = 1 - smoothstep(ax, mw * 0.72, mw * 1.08);
    const uh = 0.0052 + k.upperLip * 0.0048;
    const lh = 0.0058 + k.lowerLip * 0.0056;
    d += span * Math.exp(-Math.pow((y - c - uh * 0.95) / uh, 2)) * (0.0036 + k.upperLip * 0.0052);
    d += span * Math.exp(-Math.pow((y - c + lh) / lh, 2)) * (0.0042 + k.lowerLip * 0.0056);
    d -= span * Math.exp(-Math.pow((y - c) / 0.0013, 2)) * (0.0052 + e.jaw * 0.012);
    d -= bump(ax - mw, y - c, 0.006, 0.006) * 0.0022;
    d -= bump(x, y - (this.mouthY + this.noseY) / 2, 0.0036, 0.007) * 0.0016;
    // Chin and the crease above it
    d += bump(x, y - this.chinY, 0.025 * (1 + k.chinWidth * 0.8), 0.0185) * (0.0082 + k.chinProtrusion * 0.02);
    d -= bump(x, y - (this.mouthY + this.chinY) / 2 - 0.002, 0.02, 0.008) * 0.0026;
    // Age: folds from nose to mouth, bags under the eyes
    const fold = Math.abs(ax - lerp(0.017, 0.029, clamp((this.noseY - y) / 0.03, 0, 1)));
    d -= Math.exp(-Math.pow(fold / 0.0028, 2)) * bump(0, y - this.noseY + 0.014, 1, 0.014) * (this.old * 0.0036 + e.smile * 0.003);
    d += bump(ax - this.eyeX, y - this.eyeY + 0.0145, 0.012, 0.004) * this.old * 0.003;
    return d;
  }
  public mouthLift(x: number, e: Pose): number {
    const u = Math.min(1.4, Math.abs(x) / this.mouthW);
    return this.mouthY + u * u * (this.k.mouthCorner * 0.0055 + e.smile * 0.0068 - e.frown * 0.0042);
  }
  /** Point on the face for a height and an angle around the skull; 0 = straight ahead. */
  public at(y: number, a: number, e: Pose, off = 0): V3 {
    const [rx, rz] = this.section(y);
    const x = Math.sin(a) * rx;
    let z = Math.cos(a) * rz;
    let yy = y;
    if (z > 0) {
      z += this.relief(x, y, e) * smoothstep(z, 0.012, 0.055);
      // The jaw swings down from the mouth line, lips and chin together
      const below = smoothstep(this.mouthLift(x, e) - y, -0.0002, 0.0012);
      const front = smoothstep(z, 0.0, 0.05);
      yy -= below * front * e.jaw * 0.0125 * (y > this.mouthY - 0.02 ? 1 - Math.pow(Math.min(1, Math.abs(x) / (this.mouthW * 1.5)), 2) * 0.55 : 0.85);
      z -= below * front * e.jaw * 0.003;
    }
    // Lift along the skull's own normal, so hair rises off the crown instead of only sideways
    const b = clamp(this.toBase(y) / 0.118, -1, 1);
    const h = Math.sqrt(Math.max(0, 1 - b * b));
    const n = Math.hypot(h, b * 0.72) || 1;
    return [x + ((Math.sin(a) * h) / n) * off, CY + yy + ((b * 0.72) / n) * off, z + 0.008 + ((Math.cos(a) * h) / n) * off];
  }
  /** Point on the face straight behind a frontal position. */
  public front(x: number, y: number, e: Pose, off = 0): V3 {
    const [rx] = this.section(y);
    return this.at(y, Math.asin(clamp(x / Math.max(0.001, rx), -0.98, 0.98)), e, off);
  }
}

interface HairCut { front: number; side: number; back: number }
const CUTS: Record<(typeof HAIR_STYLES)[number], HairCut | null> = {
  bald: null,
  short: { front: 0.064, side: 0.012, back: -0.045 },
  slicked: { front: 0.072, side: 0.008, back: -0.062 },
  wavy: { front: 0.062, side: -0.012, back: -0.075 },
  long: { front: 0.066, side: -0.03, back: -0.09 },
  bun: { front: 0.068, side: 0.004, back: -0.055 },
  warrior_braids: { front: 0.068, side: -0.01, back: -0.08 },
  braided: { front: 0.068, side: 0.0, back: -0.06 },
  bowl: { front: 0.047, side: -0.012, back: -0.05 },
  topknot: { front: 0.07, side: 0.03, back: -0.02 },
  shaved_sides: { front: 0.066, side: 0.02, back: -0.045 },
  curly: { front: 0.058, side: -0.005, back: -0.06 },
};

/** Three strands crossing: lobes that overlap by half, round a core that keeps the light out of the gaps. */
function braid(b: Builder, from: V3, to: V3, r: number, hair: Surface, bone: number, n = 9): void {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const m = Math.max(n, Math.round(long / (r * 1.15)));
  const at = (t: number, sway: number): V3 => [lerp(from[0], to[0], t) + sway, lerp(from[1], to[1], t), lerp(from[2], to[2], t) + Math.sin(t * Math.PI) * 0.01];
  for (let i = 0; i < m; i++) {
    const t = i / (m - 1);
    const k = r * (1 - t * 0.45);
    b.ball(at(t, (i % 2 ? 1 : -1) * k * 0.36), [k * 0.82, k * 1.25, k * 0.8], n > 7 ? 5 : 4, 6, hair, bone, (p, _i, _j, c) => { c.multiplyScalar(0.7 + 0.45 * smoothstep(Math.abs(p.x - lerp(from[0], to[0], t)), 0, k)); });
  }
  b.ball(at(0.985, 0), [r * 0.62, r * 0.45, r * 0.62], 5, 8, S.brass, bone);
}

function sculpt(b: Builder, f: FaceShape, e: Pose, covered: boolean): void {
  const d = f.d;
  const skinHex = f.tones?.skin ?? SKIN_PALETTE[d.skinTone % SKIN_PALETTE.length];
  const grey = smoothstep(d.age, 44, 76) * 0.85;
  const aged = (i: number): number => new THREE.Color(f.tones?.hair ?? HAIR_PALETTE[i % HAIR_PALETTE.length]).lerp(new THREE.Color(0xb9b4ac), grey).getHex();
  const skin = skinOf(skinHex);
  const hair = hairOf(aged(d.hairColor));
  const beardTone = aged(d.beardColor);
  const beard = hairOf(beardTone);
  const browTone = new THREE.Color(aged(d.browColor));
  const style = BEARD_STYLES[d.beardStyle % BEARD_STYLES.length];
  const neck = 0.9 + d.build * 0.16 + d.muscle * 0.1 - (d.gender === 'female' ? 0.09 : 0);

  const lite = f.lite;
  const q = (h: number, l: number): number => (lite ? l : h);
  // The neck belongs to the body's proportions, not to the head's
  const fit = b.warp;
  b.warp = null;
  buildNeck(b, skin, neck, q(18, 10));
  b.warp = fit;
  const edge = CUTS[HAIR_STYLES[d.hairStyle % HAIR_STYLES.length]] ? hairline(f) : null;

  // Rows crowd the eyes and the mouth line, which needs its own row to part when the jaw drops
  const ys: number[] = [];
  const span = q(54, 26);
  for (let i = 0; i <= span; i++) ys.push(f.fromBase(Math.cos((i / span) * Math.PI) * 0.118));
  const m = f.mouthY;
  const local = lite ? [m + 0.007, m + 0.0004, m - 0.007, f.eyeY + 0.008, f.eyeY - 0.008, f.noseY, f.noseY - 0.008, f.browY] : [m + 0.013, m + 0.009, m + 0.006, m + 0.0035, m + 0.0016, m + 0.0004, m - 0.0012, m - 0.0032, m - 0.006, m - 0.0095, m - 0.0135, f.eyeY + 0.011, f.eyeY + 0.006, f.eyeY, f.eyeY - 0.006, f.eyeY - 0.011, f.noseY, f.noseY - 0.005, f.noseY - 0.009, f.browY];
  // Even spacing keeps shading smooth: general rows give way to the detail rows beside them
  const rowsY = [...local.filter((y, i) => local.findIndex((o) => Math.abs(o - y) < 0.0011) === i), ...ys.filter((y) => local.every((o) => Math.abs(o - y) > q(0.0026, 0.0045)))].sort((p, q) => q - p);
  const cols = q(57, 31);
  const angle = (j: number): number => {
    const u = (j / (cols - 1)) * 2 - 1;
    return Math.PI * Math.sign(u) * Math.pow(Math.abs(u), 1.62);
  };
  const white = new THREE.Color();
  const stubble = style === 'stubble' ? 0.5 : style === 'none' || d.gender === 'female' ? (d.gender === 'male' && d.age > 18 ? 0.17 : 0) : 0.34;
  b.grid(rowsY.length, cols, (i, j) => f.at(rowsY[i], angle(j), e), {
    surf: skin, wrap: true, weights: only(H),
    paint: (at, _i, _j, c) => {
      const p = headLocal(at, _l);
      const y = p.y - CY;
      const x = p.x;
      const ax = Math.abs(x);
      const face = smoothstep(p.z, 0.02, 0.065);
      const mouth = f.mouthLift(x, NEUTRAL);
      const wide = (1 - smoothstep(ax, f.mouthW * 0.8, f.mouthW * 1.05)) * face;
      const lip = wide * smoothstep(0.0105 - Math.abs(y - mouth + 0.001), 0, 0.004);
      const line = wide * Math.exp(-Math.pow((y - mouth) / q(0.0013, 0.0022), 2));
      const flush = (bump(ax - 0.044, y + 0.018, 0.02, 0.018) + bump(x, y - f.noseY, 0.011, 0.011)) * face;
      c.g *= 1 - flush * 0.08; c.b *= 1 - flush * 0.09;
      c.multiplyScalar(1 - bump(ax - f.eyeX, y - f.eyeY, 0.021, 0.0135) * (0.3 + f.old * 0.1) * face);
      // Soft shade beside the nose, under the lip, the cheekbone and the jaw
      c.multiplyScalar(1 - (bump(ax - 0.0165, y - f.noseY - 0.004, 0.005, 0.014) * 0.16 + bump(x, y - f.mouthY + 0.0125, 0.016, 0.005) * 0.2 + bump(ax - 0.05, y + 0.044, 0.018, 0.02) * 0.1) * face);
      c.multiplyScalar(1 - smoothstep(-y, 0.085, 0.112) * 0.38);
      c.r *= 1 + lip * (d.gender === 'female' ? 0.1 : 0.02); c.g *= 1 - lip * (d.gender === 'female' ? 0.36 : 0.22); c.b *= 1 - lip * (d.gender === 'female' ? 0.28 : 0.18);
      c.multiplyScalar(1 - line * 0.72);
      c.multiplyScalar(1 - bump(ax - 0.0085, y - f.noseY + 0.0075, 0.0034, 0.0022) * 0.6 * face);
      // Weathered skin: faint blotches and warmth, never one flat tone
      const mottle = valueNoise(p.x * 95 + 9, y * 95 + p.z * 60, 41) - 0.5;
      c.multiplyScalar(1 + mottle * 0.13);
      c.g *= 1 - Math.max(0, mottle) * 0.07; c.b *= 1 - Math.max(0, mottle) * 0.09;
      // Worry lines and crow's feet
      if (f.old > 0) {
        const brow = smoothstep(y, f.browY + 0.008, f.browY + 0.012) * (1 - smoothstep(y, f.browY + 0.034, f.browY + 0.04));
        c.multiplyScalar(1 - f.old * 0.16 * brow * face * (0.5 + 0.5 * Math.sin(y * 1500 + Math.sin(x * 60))));
        c.multiplyScalar(1 - f.old * 0.2 * bump(ax - f.eyeX - 0.017, y - f.eyeY, 0.006, 0.01) * (0.5 + 0.5 * Math.sin(y * 1900)));
      }
      const jawline = smoothstep(-y, 0.03, 0.062) * smoothstep(p.z, -0.012, 0.03);
      const lipArea = Math.max(jawline, bump(x, y - (mouth + f.noseY) / 2 - 0.001, f.mouthW, 0.0055) * face);
      if (stubble) c.lerp(white.set(beardTone), stubble * lipArea * (1 - lip));
      // Roots show through the skin along the hairline, so hair never starts as a hard rim
      if (edge) {
        const root = edge(Math.atan2(p.x, p.z - 0.008)) + (valueNoise(p.x * 420, p.y * 260 + p.z * 420, 9) - 0.5) * 0.012;
        c.lerp(white.set(hair.color).multiplyScalar(0.6), smoothstep(y, root - 0.004, root + 0.008) * 0.86);
      }
    },
  });

  const lidTone = new THREE.Color(skinHex).multiplyScalar(0.86);
  const lash = new THREE.Color(0x1c1410);
  [1, -1].forEach((sd) => {
    const at = f.front(sd * f.eyeX, f.eyeY, NEUTRAL);
    const R = f.eyeR;
    const c: V3 = [at[0], at[1], at[2] - R * 0.56];
    const wide = 1 + (d.eyeWidth - 0.5) * 0.34;
    const iris = IRIS_PALETTE[d.irisColor % IRIS_PALETTE.length];
    const whiteOfEye = new THREE.Color(0xe9e2d8).multiplyScalar(0.62 + d.sclera * 0.36);
    const rim = new THREE.Color(iris).multiplyScalar(0.45);
    const ER = q(20, 10);
    const EC = q(25, 13);
    b.grid(ER, EC, (i0, j) => {
      const i = lite ? [0, 2, 4, 5, 8, 10, 11, 13, 16, 19][i0] : i0;
      // Rings run from the pupil outwards, so the iris is crisp at any distance
      const r = i < 12 ? (i / 11) * 0.62 : 0.62 + ((i - 11) / 8) * 0.9;
      const a = (j / (EC - 1)) * Math.PI * 2;
      const s = Math.sin(r);
      return [c[0] + Math.sin(a) * s * R * wide, c[1] + Math.cos(a) * s * R, c[2] + Math.cos(r) * R * (1 + Math.exp(-r * r * 9) * 0.05)];
    }, {
      surf: { ...skin, rough: 0.14, layer: LAYER.plain }, wrap: true, weights: only(H), from: c,
      paint: (p, i0, j, col) => {
        const i = lite ? [0, 2, 4, 5, 8, 10, 11, 13, 16, 19][i0] : i0;
        if (i <= 4) col.setHex(0x060504);
        else if (i <= 10) { col.setHex(iris).multiplyScalar(0.8 + 0.35 * Math.abs(Math.sin(j * 2.3))); if (i >= 9) col.lerp(rim, 0.75); }
        else col.copy(whiteOfEye);
        // The upper lid throws its shadow on the eye
        col.multiplyScalar(1 - smoothstep(headLocal(p, _l).y - c[1], -0.001, R * 0.42) * 0.55);
      },
    });
    const openUp = 0.335 + (d.eyelid - 0.5) * 0.44 - f.old * 0.1 + e.brow * 0.12 - e.frown * 0.13 - e.smile * 0.06;
    const openLow = -0.36 + e.smile * 0.1;
    const tilt = (d.eyeTilt - 0.5) * 0.5;
    const LR = q(8, 4);
    const LC = q(17, 9);
    const lid = (from: number, edge: number): void =>
      b.grid(LR, LC, (i, j) => {
        const u = (j / (LC - 1)) * 2 - 1;
        const t = i / (LR - 1);
        const close = edge * (1 - u * u * 0.85) + tilt * u * sd;
        const lat = lerp(from, close, t);
        const lon = u * 1.42;
        const r = R * (1.13 - t * 0.02);
        return [c[0] + Math.sin(lon) * Math.cos(lat * 0.9) * r * wide * 1.06, c[1] + Math.sin(lat) * r * 1.02, c[2] + Math.cos(lon) * Math.cos(lat) * r * 1.03];
      }, {
        surf: skin, weights: only(H), from: c,
        paint: (_p, i, _j, col) => { col.copy(lidTone); col.multiplyScalar(from > 0 ? 1 - Math.exp(-Math.pow((i / (LR - 1) - 0.45) / 0.14, 2)) * 0.22 : 1); if (i === LR - 1) col.lerp(lash, from > 0 ? 0.8 : 0.22); if (i === LR - 2 && from > 0 && !lite) col.lerp(lash, d.gender === 'female' ? 0.6 : 0.25); },
      });
    lid(1.35, lerp(openUp, -0.36, e.blink));
    lid(-1.35, lerp(openLow, -0.4, e.blink));

    // Brows are a tapering strip of hair riding on the brow ridge
    const shape = d.browStyle % 6;
    const arch = [0.0052, 0.0032, 0.0008, 0.0006, 0.0045, 0.0028][shape];
    const thick = [0.0034, 0.0052, 0.0038, 0.0044, 0.0021, 0.0062][shape] * (0.72 + d.browThickness * 0.6);
    const inner = 0.0105 + (d.browSpacing - 0.5) * 0.012;
    const BR = q(5, 3);
    const BC = q(19, 7);
    b.grid(BR, BC, (i, j) => {
      const t = j / (BC - 1);
      const v = (i / (BR - 1)) * 2 - 1;
      const x = inner + t * 0.0345;
      const w = thick * Math.pow(Math.sin(Math.min(1, t * 0.72 + 0.3) * Math.PI), 0.6);
      const y = f.browY + Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.62) * arch - Math.pow(t, 2.6) * 0.0052 - Math.pow(1 - t, 3) * 0.0022 + (t - 0.45) * 0.0026 + (d.browTilt - 0.5) * 0.016 * (t - 0.4) * 1.4
        + (shape === 3 ? t * 0.005 - 0.0025 : 0) + e.brow * 0.0062 - e.frown * (0.0062 * (1 - t) - 0.0012) + e.smile * 0.0012;
      const p = f.front(sd * x, y + v * w, NEUTRAL, 0.0006 + (1 - v * v) * (shape === 5 ? 0.0028 : 0.0016));
      return p;
    }, { surf: { ...hair, color: browTone.getHex() }, weights: only(H), from: [0, CY, 0], paint: (_p, i, j, col) => { const v = Math.abs((i / (BR - 1)) * 2 - 1); col.lerp(white.set(skinHex), v > 0.9 ? 0.5 : 0.12 + 0.2 * valueNoise(j * 2.3, i * 1.7, 4)); } });

    // Ears: a curled rim around a shallow bowl
    const es = 0.72 + d.earSize * 0.4;
    const earAt = f.at((d.earHeight - 0.5) * 0.022 - 0.004, sd * 1.72, NEUTRAL, -0.002);
    const flare = 0.12 + d.earAngle * 0.62;
    const AR = q(9, 5);
    const AC = q(21, 11);
    b.grid(AR, AC, (i, j) => {
      const a = (j / (AC - 1)) * Math.PI * 2;
      const t = i / (AR - 1);
      const r = t < 0.72 ? t / 0.72 : 1 - (t - 0.72) * 0.55;
      const oy = Math.cos(a) * r * 0.029 * es * (Math.cos(a) < 0 ? 0.92 : 1);
      const oz = Math.sin(a) * r * 0.0165 * es * (1 - Math.cos(a) * -0.12) - 0.006;
      const cup = t < 0.72 ? Math.pow(t / 0.72, 2.2) * 0.0075 : 0.0075 + Math.sin(((t - 0.72) / 0.28) * Math.PI) * 0.0028 - (t - 0.72) * 0.03;
      return [earAt[0] + sd * (0.001 + cup * es - oz * flare), earAt[1] + oy, earAt[2] + oz];
    }, { surf: skin, wrap: true, weights: only(H), from: [earAt[0] - sd * 0.03, earAt[1], earAt[2]], paint: (_p, i, _j, col) => { if (i / (AR - 1) < 0.3) col.multiplyScalar(0.68); col.g *= 0.95; col.b *= 0.95; } });
  });

  buildBeard(b, f, e, style, beard);
  if (!covered) buildHair(b, f, hair);
  buildMarking(b, f, e, skinHex);
}

function buildBeard(b: Builder, f: FaceShape, e: Pose, style: (typeof BEARD_STYLES)[number], hair: Surface): void {
  if (f.d.gender === 'female' || f.d.age < 16 || style === 'none' || style === 'stubble') return;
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
        const y = lerp(f.noseY - 0.0085, f.mouthLift(x, e) + 0.0055, 0.42) - t * t * (0.007 + droop) + v * w;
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
      const y = CY + f.chinY - 0.055 - e.jaw * 0.011;
      braid(b, [0, y, 0.082], [0, y - 0.085, 0.092], 0.0115, hair, H, 7);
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

/** Lowest height of the hair for an angle around the head, shared by the scalp's tint and the hair itself. */
function hairline(f: FaceShape): (a: number) => number {
  const id = HAIR_STYLES[f.d.hairStyle % HAIR_STYLES.length];
  const cut = CUTS[id]!;
  const front = f.fromBase(cut.front);
  return (a) => {
    const c = Math.cos(a);
    const s = Math.abs(Math.sin(a));
    const ragged = (valueNoise(a * 9 + 40, 3, 5) - 0.5) * 0.004;
    if (c <= 0) return lerp(cut.side + 0.012, cut.back, Math.pow(-c, 0.5)) + ragged;
    if (id === 'bowl') return lerp(cut.side, front, smoothstep(c, 0.1, 0.45)) + ragged;
    // Up the temple, round the corner of the forehead, a slight peak in the middle
    const temple = smoothstep(c, 0.12, 0.42);
    const corner = Math.exp(-Math.pow((c - 0.66) / 0.17, 2)) * 0.011;
    return lerp(cut.side - 0.014 * s, front, temple) + corner - (c > 0.94 ? (c - 0.94) * 0.05 : 0) + ragged;
  };
}

/** How the locks of a cut lie: where they grow from, where they are combed to, and their size. */
interface Lay { to: 'down' | 'back' | 'up'; n: number; len: number; w: number; lift: number; curl?: number; crest?: boolean }
const LAYS: Partial<Record<(typeof HAIR_STYLES)[number], Lay>> = {
  short: { to: 'down', n: 150, len: 0.44, w: 0.0125, lift: 0.0062 },
  slicked: { to: 'back', n: 120, len: 0.8, w: 0.0135, lift: 0.0062 },
  wavy: { to: 'down', n: 130, len: 0.72, w: 0.0165, lift: 0.0115, curl: 0.35 },
  long: { to: 'down', n: 110, len: 1.15, w: 0.0165, lift: 0.0085, curl: 0.12 },
  bun: { to: 'back', n: 110, len: 0.95, w: 0.0135, lift: 0.0052 },
  warrior_braids: { to: 'back', n: 110, len: 0.8, w: 0.0135, lift: 0.0068 },
  braided: { to: 'back', n: 110, len: 0.9, w: 0.0135, lift: 0.0055 },
  bowl: { to: 'down', n: 140, len: 0.8, w: 0.0145, lift: 0.0105 },
  topknot: { to: 'up', n: 70, len: 0.62, w: 0.0125, lift: 0.0042 },
  shaved_sides: { to: 'back', n: 64, len: 0.7, w: 0.014, lift: 0.0125, crest: true },
  curly: { to: 'down', n: 170, len: 0.34, w: 0.0155, lift: 0.0165, curl: 1 },
};

/**
 * Hair is a dark scalp cap under overlapping layers of tapered locks. Every lock follows the skull,
 * lies on the ones below it, and runs from dark roots to light tips; normals are bent outward so the
 * whole head shades softly instead of as separate strips.
 */
function buildHair(b: Builder, f: FaceShape, hair: Surface): void {
  const id = HAIR_STYLES[f.d.hairStyle % HAIR_STYLES.length];
  const cut = CUTS[id];
  const lay = LAYS[id];
  if (!cut || !lay) return;
  const top = f.fromBase(0.118);
  const edgeAt = hairline(f);
  const lite = f.lite;
  const mid: V3 = [0, CY + 0.012, -0.006];
  const wild = (n: number, k: number): number => valueNoise(n * 3.17 + k * 11.3, k * 5.1, 31);

  const R = lite ? 8 : 13;
  const C = lite ? 21 : 37;
  b.grid(R, C, (i, j) => {
    const a = (j / (C - 1)) * Math.PI * 2 - Math.PI;
    const t = i / (R - 1);
    const y = top - (top - edgeAt(a) - 0.002) * (1 - Math.cos(t * Math.PI * 0.5)) - 0.0004;
    const crest = lay.crest || id === 'topknot' ? 0.25 : 1;
    return f.at(Math.min(top - 0.0002, y), a, NEUTRAL, Math.max(0.0004, (lite ? 0.75 : 0.42) * lay.lift * crest * (1 - Math.pow(t, 3))));
  }, {
    surf: hair, wrap: true, weights: only(H), from: mid, soft: mid,
    paint: (p, i, j, c) => { c.multiplyScalar((lite ? 0.72 : 0.5) + 0.24 * valueNoise(j * 1.3, p.y * 40, 17) - (i === R - 1 ? 0.12 : 0)); },
  });

  // Locks: roots spread evenly over the scalp, laid from the nape up so upper layers cover lower ones
  const dir = new THREE.Vector3();
  const flow = new THREE.Vector3();
  const crown = new THREE.Vector3(0.12, 0.95, -0.3).normalize();
  const goal = lay.to === 'up' ? new THREE.Vector3(0, 0.98, -0.2) : new THREE.Vector3(0, 0.22, -0.97);
  const height = (v: THREE.Vector3): number => (v.y > 0 ? v.y * top : v.y * 0.118);
  const total = lite ? Math.round(lay.n * 0.24) : lay.n;
  const roots: THREE.Vector3[] = [];
  for (let i = 0; i < total * 2.2; i++) {
    const y = 1 - ((i + 0.5) / (total * 2.2)) * 1.62;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const a = i * 2.39996 + (wild(i, 1) - 0.5) * 0.5;
    const v = new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r);
    if (height(v) < edgeAt(a) + 0.003) continue;
    if (lay.crest && Math.abs(v.x) > 0.42) continue;
    roots.push(v);
  }
  roots.reverse();
  const rows = lite ? 4 : 6;
  const grow = lite ? 1.75 : 1;
  roots.forEach((root, n) => {
    const len = lay.len * (0.75 + wild(n, 2) * 0.5);
    const steps: THREE.Vector3[] = [];
    dir.copy(root);
    for (let i = 0; i < rows; i++) {
      steps.push(dir.clone());
      if (lay.to === 'down') {
        flow.copy(dir).sub(crown);
        // A loose parting: the front falls to the side instead of straight over the brow
        if (dir.z > 0.2 && id !== 'bowl') flow.x += (dir.x > -0.12 ? 0.5 : -0.6) * dir.z;
      } else flow.copy(goal).sub(dir);
      flow.addScaledVector(dir, -flow.dot(dir));
      if (flow.lengthSq() < 1e-5) flow.set(0.3, 0, -1);
      flow.normalize();
      flow.x += (wild(n, 3) - 0.5) * 0.5;
      const left = lay.to === 'down' ? 1 : Math.min(1, dir.distanceTo(goal) * 2);
      const next = dir.clone().addScaledVector(flow, (len / (rows - 1)) * left).normalize();
      // Stop at the hairline; only the last few millimetres may fall past it
      if (height(next) < edgeAt(Math.atan2(next.x, next.z)) - 0.007) next.copy(dir).addScaledVector(flow, 0.012).normalize();
      dir.copy(next);
    }
    const w = lay.w * grow * (0.8 + wild(n, 4) * 0.45);
    const lift = lay.lift * (0.75 + wild(n, 5) * 0.6);
    const tone = 0.86 + wild(n, 6) * 0.3;
    const phase = wild(n, 7) * 6.28;
    const across = new THREE.Vector3();
    b.grid(rows, 3, (i, j) => {
      const t = i / (rows - 1);
      const at = steps[i];
      across.copy(steps[Math.min(rows - 1, i + 1)]).sub(steps[Math.max(0, i - 1)]).cross(at);
      if (across.lengthSq() < 1e-9) across.set(1, 0, 0);
      across.normalize();
      const curl = lay.curl ? Math.sin(t * 7 + phase) * lay.curl : 0;
      const half = w * (t < 0.35 ? 0.7 + t * 0.86 : 1 - Math.pow((t - 0.35) / 0.65, 1.6) * 0.9);
      const off = lift * (0.35 + 0.65 * Math.sin(Math.min(1, t * 1.25 + 0.12) * Math.PI)) * (1 + (lay.curl ?? 0) * 0.45 * Math.cos(t * 9 + phase)) + (j === 1 ? 0.0022 : 0) + 0.0008;
      const p = f.at(Math.min(top - 0.0002, height(at)), Math.atan2(at.x, at.z), NEUTRAL, off);
      const s = (j - 1) * half + curl * 0.0052;
      return [p[0] + across.x * s, p[1] + across.y * s, p[2] + across.z * s];
    }, {
      surf: hair, weights: only(H), from: mid, soft: mid,
      paint: (_p, i, j, c) => { c.multiplyScalar(tone * lerp(0.5, 1.42, Math.pow(i / (rows - 1), 0.85)) * (j === 1 ? 1.06 : 0.78)); },
    });
  });

  /** Hair past the jaw: layered hanging locks over a plain dark backing, following the shoulders. */
  const curtain = (len: number, open: number, wave: number): void => {
    const hang = (a: number, t: number, out: number, l: number): V3 => {
      const p = f.at(lerp(0.045, -0.03, Math.min(1, t * 2.2)), a, NEUTRAL, 0.0004 + (0.0075 + out) * smoothstep(t, 0, 0.3));
      const fall = Math.max(0, t - 0.25) / 0.75;
      const sway = Math.sin(t * 9 + a * 2) * 0.004 * wave;
      return [p[0] * (1 + fall * 0.2) + sway * Math.cos(a), CY + 0.045 - t * (0.105 + l), p[2] * (1 + fall * 0.08) - fall * 0.016 + sway];
    };
    const weights = (p: THREE.Vector3): [number, number, number] => [H, HB.chest, clamp((1.52 - p.y) * 5, 0, 0.8)];
    const r = lite ? 6 : 9;
    const cc = lite ? 13 : 21;
    b.grid(r, cc, (i, j) => hang(Math.PI + ((j / (cc - 1)) * 2 - 1) * (Math.PI - open), i / (r - 1), 0, len * (0.86 + 0.1 * Math.sin(j * 2.4))), {
      surf: hair, weights, from: [0, CY - 0.05, 0.02], paint: (_p, i, j, c) => { c.multiplyScalar((0.46 + 0.26 * (i / r)) * (0.85 + 0.3 * valueNoise(j * 1.7, 1, 17))); },
    });
    const locks = lite ? 11 : 34;
    const lr = lite ? 5 : 8;
    for (let n = 0; n < locks; n++) {
      const a0 = Math.PI + (((n + 0.5) / locks) * 2 - 1) * (Math.PI - open + 0.05);
      const l = len * (0.78 + wild(n, 12) * 0.4);
      const half = (lite ? 0.24 : 0.1) * (0.85 + wild(n, 13) * 0.4);
      const tone = 0.84 + wild(n, 14) * 0.34;
      b.grid(lr, 3, (i, j) => {
        const t = i / (lr - 1);
        const k = t < 0.5 ? 1 : 1 - Math.pow((t - 0.5) / 0.5, 1.7) * 0.86;
        return hang(a0 + (j - 1) * half * k + Math.sin(t * 6 + n * 1.9) * 0.035 * wave, t, 0.0035 + (n % 2) * 0.0035 + (j === 1 ? 0.0026 : 0), l);
      }, { surf: hair, weights, from: [0, CY - 0.05, 0.02], soft: [0, CY - 0.06, 0], paint: (_p, i, j, c) => { c.multiplyScalar(tone * lerp(0.62, 1.4, i / (lr - 1)) * (j === 1 ? 1.06 : 0.76)); } });
    }
  };
  if (id === 'long') curtain(0.17, 1.1, 1);
  else if (id === 'wavy') curtain(0.05, 1.35, 1.6);
  else if (id === 'warrior_braids') {
    curtain(0.11, 1.55, 0.6);
    [1, -1].forEach((sd) => braid(b, [sd * 0.079, CY - 0.015, 0.024], [sd * 0.086, CY - 0.18, 0.07], 0.0095, hair, H, lite ? 6 : 11));
  } else if (id === 'braided') braid(b, [0, CY - 0.03, -0.098], [0.012, CY - 0.27, -0.128], 0.0175, hair, HB.neck, lite ? 7 : 12);
  else if (id === 'bun') {
    b.ball([0, CY + 0.045, -0.112], [0.034, 0.032, 0.028], lite ? 6 : 9, lite ? 8 : 14, hair, H, (p, i, j, c) => { c.multiplyScalar(0.72 + 0.4 * Math.abs(Math.sin(j * 1.4 + i * 0.7)) - (p.z > -0.104 ? 0.25 : 0)); });
    b.rod([-0.05, CY + 0.06, -0.115], [0.05, CY + 0.034, -0.115], 0.0022, 0.0022, 6, S.brass, H);
  } else if (id === 'topknot') {
    b.ball([0, CY + top + 0.006, -0.03], [0.021, 0.017, 0.021], lite ? 5 : 8, lite ? 7 : 12, hair, H);
    b.rod([0, CY + top + 0.012, -0.034], [0, CY + top - 0.02, -0.125], 0.014, 0.005, lite ? 5 : 9, hair, H);
    b.loft([{ c: [0, CY + top + 0.001, -0.029], rx: 0.0145, rz: 0.0145 }, { c: [0, CY + top + 0.008, -0.03], rx: 0.0145, rz: 0.0145 }], 10, { surf: S.brass, weights: only(H) }, 'none');
  }
}

function buildMarking(b: Builder, f: FaceShape, e: Pose, skinHex: number): void {
  const id = MARKINGS[f.d.marking % MARKINGS.length];
  if (id === 'none' || f.d.markingOpacity <= 0.01) return;
  const line = (path: [number, number][], w: number, tone: number, k = 1): void => {
    const color = new THREE.Color(skinHex).lerp(new THREE.Color(tone), clamp(f.d.markingOpacity * k, 0, 1)).getHex();
    const n = path.length;
    b.grid(n, 3, (i, j) => {
      const a = path[Math.max(0, i - 1)];
      const c = path[Math.min(n - 1, i + 1)];
      const l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      const width = w * Math.sin(((i + 0.6) / (n + 0.2)) * Math.PI);
      const s = (j - 1) * width;
      return f.front(path[i][0] - ((c[1] - a[1]) / l) * s, path[i][1] + ((c[0] - a[0]) / l) * s, e, 0.0009);
    }, { surf: { ...skinOf(color), rough: 0.7, tint: 0 }, weights: only(H), from: [0, CY, 0] });
  };
  const seg = (x0: number, y0: number, x1: number, y1: number, bend = 0, n = 14): [number, number][] =>
    Array.from({ length: n }, (_, i) => { const t = i / (n - 1); return [lerp(x0, x1, t) + Math.sin(t * Math.PI) * bend, lerp(y0, y1, t)]; });
  const scar = 0xa8574c;
  const ink = 0x1f3240;
  const y0 = f.eyeY;
  if (id === 'scar_brow') line(seg(f.eyeX - 0.004, y0 + 0.042, f.eyeX + 0.009, y0 - 0.032, 0.003), 0.0019, scar);
  else if (id === 'scar_cheek') { line(seg(-0.058, y0 - 0.012, -0.022, f.mouthY + 0.008, 0.004), 0.0022, scar); line(seg(-0.052, y0 - 0.026, -0.036, y0 - 0.044), 0.0014, scar); }
  else if (id === 'scar_nose') line(seg(-0.026, y0 - 0.008, 0.026, y0 - 0.016, 0, 20), 0.0019, scar);
  else if (id === 'tattoo_lines') [1, -1].forEach((sd) => [0, 1, 2].forEach((n) => line(seg(sd * (0.036 + n * 0.0085), y0 - 0.02, sd * (0.03 + n * 0.0085), f.mouthY - 0.012), 0.0017, ink)));
  else if (id === 'tattoo_spiral') {
    const c: [number, number] = [f.eyeX + 0.019, y0 - 0.03];
    line(Array.from({ length: 40 }, (_, i) => { const a = i * 0.32; const r = 0.0165 - i * 0.00036; return [c[0] + Math.cos(a) * r * 0.85, c[1] + Math.sin(a) * r] as [number, number]; }), 0.0014, ink);
    line(seg(-0.02, f.browY + 0.014, 0.02, f.browY + 0.014, 0, 16).map(([x, y]) => [x, y + Math.cos(x * 220) * 0.005]), 0.0014, ink);
  } else if (id === 'paint_band') {
    // War paint across the eyes, following the relief of nose and cheek
    for (let k = -3; k <= 3; k++) line(seg(-0.066, y0 - 0.012 + k * 0.0032, 0.066, y0 - 0.012 + k * 0.0032, 0, 42), 0.0046, 0x2a4a66, 0.92);
  } else if (id === 'paint_streaks') [1, -1].forEach((sd) => [0, 1].forEach((n) => line(seg(sd * (0.028 + n * 0.014), y0 - 0.015, sd * (0.034 + n * 0.013), f.mouthY - 0.016), 0.0036, 0x9a3426, 0.95)));
}

/**
 * Head mesh for a face, sharing the body's skeleton and shader. Expressions are morph targets
 * built by sculpting the same topology in another pose. `covered` leaves room for a helmet;
 * `lite` is the face seen in town and battle, with a third of the points.
 */
export function buildFaceGeometry(dna: FaceDNA, covered: boolean, animated = true, lite = false): THREE.BufferGeometry {
  const shape = new FaceShape(dna, lite);
  const b = new Builder();
  b.warp = headScale;
  sculpt(b, shape, NEUTRAL, covered);
  const g = b.build();
  g.clearGroups();
  if (animated) {
    const base = g.attributes.position.array as Float32Array;
    g.morphTargetsRelative = true;
    g.morphAttributes.position = EXPRESSIONS.map((name) => {
      const q = new Builder();
      q.quick = true;
      q.warp = headScale;
      sculpt(q, shape, { ...NEUTRAL, [name]: 1 }, covered);
      const p = q.positions();
      for (let i = 0; i < p.length; i++) p[i] -= base[i];
      return new THREE.BufferAttribute(p, 3);
    });
  }
  return g;
}

/** Sculpts a light head straight into a soldier's own mesh, so the crowd's faces cost no extra draw call. */
export function sculptInto(b: Builder, dna: FaceDNA, covered: boolean, tones: { skin: number; hair: number }): void {
  sculpt(b, new FaceShape(dna, true, tones), NEUTRAL, covered);
}

/** Stable key: the same face reuses its geometry. */
export const faceKey = (d: FaceDNA): string =>
  Object.entries(d).filter(([k]) => k !== 'voiceArchetype' && k !== 'voicePitch').map(([, v]) => (typeof v === 'number' ? Math.round(v * 200) : v)).join(',');
