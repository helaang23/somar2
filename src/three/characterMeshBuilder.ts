import * as THREE from 'three';
import type { FaceDNA } from '../data/types';
import { HB } from '../game/CharacterSkeleton';
import { buildNeck } from '../game/BodyForm';
import { Builder, S, hairOf, headLocal, headScale, only, skinOf, type Surface, type V3 } from '../game/MeshBuilder';
import { valueNoise } from '../game/noise';
import { LAYER } from '../game/SurfaceArrays';
import { beardCover, beardPlait, buildSolidBeard, growBeard, hasBeard } from './beardBuilder';
import { agedHair, buildKnots, growHair, hairHex, hairline, hasHair } from './hairBuilder';
import { BEARD_STYLES, HAIR_PALETTE, IRIS_PALETTE, MARKINGS, SKIN_PALETTE, safeFace } from './faceDna';

/** Facial poses blended on top of the sculpted face, in morph target order. */
export const EXPRESSIONS = ['jaw', 'smile', 'frown', 'blink', 'brow'] as const;
export type Expression = (typeof EXPRESSIONS)[number];
export type Pose = Record<Expression, number>;
const NEUTRAL: Pose = { jaw: 0, smile: 0, frown: 0, blink: 0, brow: 0 };

const CY = 1.7;
const H = HB.head;
const _l = new THREE.Vector3();
const { smoothstep, clamp, lerp } = THREE.MathUtils;
const bump = (x: number, y: number, sx: number, sy: number): number => Math.exp(-((x * x) / (sx * sx) + (y * y) / (sy * sy)));

/** Everything the sliders decide, turned into metres around the skull centre. */
export class FaceShape {
  public readonly eyeX: number; public readonly eyeY: number; public readonly eyeR: number;
  public readonly browY: number; public readonly mouthY: number; public readonly mouthW: number;
  public readonly noseY: number; public readonly chinY: number;
  private readonly up: number; private readonly down: number;
  public readonly old: number;
  private readonly k: Record<string, number>;

  /** Eye opening, half width against half height of the ball. */
  public readonly eyeWide: number;
  /** 1 on a man's skull, 0 on a woman's. */
  private readonly man: number;
  public readonly d: FaceDNA;

  /**
   * Resting layout, measured on a skull running from +0.118 (crown) to -0.102 (point of the chin):
   * eyes halfway, brow, base of the nose and chin a third of the face apart, lips parting a third
   * of the way down from nose to chin, eyes one eye apart in a head five eyes wide, nostrils under
   * the inner corners and the mouth's corners under the pupils. Sliders move features a limited way
   * from there, and the last lines keep any mix of them from colliding.
   */
  constructor(dna: FaceDNA, public readonly lite = false, public readonly tones?: { skin: number; hair: number }) {
    const d = safeFace(dna);
    this.d = d;
    const k = (key: keyof FaceDNA): number => (d[key] as number) - 0.5;
    this.k = Object.fromEntries(Object.entries(d).filter(([, v]) => typeof v === 'number').map(([n]) => [n, k(n as keyof FaceDNA)]));
    const man = d.gender === 'male' ? 1 : 0;
    this.man = man;
    this.old = smoothstep(d.age, 34, 74);
    const child = smoothstep(16 - d.age, 0, 12);
    this.up = 1 + this.k.foreheadHeight * 0.18 + child * 0.06;
    this.down = 1 + this.k.chinLength * 0.26 - child * 0.16;
    this.eyeX = lerp(0.0303, 0.0308, man) + this.k.eyeSpacing * 0.0085;
    this.eyeY = 0.0085 + this.k.eyeHeight * 0.01 - child * 0.006;
    this.eyeWide = 1.2 + (d.eyeWidth - 0.5) * 0.26;
    // The openings never touch over the nose nor run round the temple
    this.eyeR = Math.min(0.0125 * (1 + this.k.eyeSize * 0.3 + child * 0.12), (this.eyeX - 0.0105) / this.eyeWide);
    this.browY = this.eyeY + lerp(0.0186, 0.0158, man) + this.k.browHeight * 0.009;
    this.noseY = lerp(-0.0238, -0.0255, man) - this.k.noseLength * 0.013;
    this.chinY = this.fromBase(-0.093);
    this.mouthY = clamp(-0.0608 - this.k.mouthHeight * 0.01 - this.k.noseLength * 0.005, this.chinY + 0.026, this.noseY - 0.031);
    this.mouthW = Math.min(lerp(0.0278, 0.0295, man) + this.k.mouthWidth * 0.011, this.section(this.mouthY)[0] * 0.62);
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
    let rx = 0.0765 * (1 + k.faceWidth * 0.13);
    let rz = 0.094;
    if (b < 0) {
      const t = Math.pow(-b / 0.118, 1.5);
      rx *= 1 - (0.285 - this.man * 0.035 - k.jawWidth * 0.15) * t;
      rz *= 1 - 0.07 * t;
    }
    // Jaw corners sit higher or lower with the jaw angle; the chin has its own width
    // On a man they are square and nearly as wide as the cheekbones; on a woman the line runs in a soft V
    rx *= 1 + bump(0, b + 0.064 - k.jawAngle * 0.022, 1, 0.022) * (0.02 + this.man * 0.055 + k.jawWidth * 0.16);
    rx *= 1 + bump(0, b + 0.104, 1, 0.016) * (0.03 + this.man * 0.05 + k.chinWidth * 0.34);
    rx *= 1 + bump(0, b + 0.012 - k.cheekHeight * 0.016, 1, 0.034) * 0.022;
    return [rx * s, rz * s];
  }
  /** Forward relief of the face at a point, before expressions. */
  private relief(x: number, y: number, e: Pose): number {
    const k = this.k;
    const ax = Math.abs(x);
    const nw = 1 + k.noseWidth * 0.5;
    const bridgeTop = this.eyeY + 0.006;
    let d = 0;
    // Nose: bridge from brow to tip, tip, wings
    // The tip hangs lowest and the wings sweep up beside it
    const base = this.noseY - 0.0015 + Math.min(0.0045, ax * ax * 26);
    const run = clamp((bridgeTop - y) / (bridgeTop - this.noseY), 0, 1);
    const onNose = smoothstep(y, base - 0.0125, base + 0.001) * (1 - smoothstep(y, bridgeTop, bridgeTop + 0.016));
    const hump = Math.sin(run * Math.PI) * k.noseBridge * 0.009;
    d += Math.exp(-Math.pow(x / ((0.0072 + run * 0.0048) * nw), 2)) * onNose * (0.0068 + run * (0.0098 + k.noseTip * 0.011) + hump);
    d += bump(x, y - this.noseY - k.noseAngle * 0.008, 0.0098 * nw, 0.0092) * (0.0052 + k.noseTip * 0.008);
    // The wings end under the inner corners of the eyes
    const wing = this.wing;
    d += bump(ax - wing + 0.0042, y - this.noseY - 0.0002, 0.0054 * (1 + k.nostril * 0.35), 0.0068) * (0.0088 + k.nostril * 0.006);
    // Eye sockets, brow ridge, temples
    d -= bump(ax - this.eyeX, y - this.eyeY, 0.0192, 0.0128) * (0.0138 + k.eyeDepth * 0.006);
    d -= bump(ax - 0.0125, y - this.eyeY - 0.004, 0.0065, 0.011) * 0.0042;
    d += bump(ax - this.eyeX * 0.95, y - this.browY - 0.001, 0.024, 0.0112) * (0.0048 + this.man * 0.0036);
    // A man's glabella joins the ridges and his forehead leans back above them; a woman's rounds out in two low swells
    d += bump(x, y - this.browY + 0.001, 0.012, 0.009) * 0.0022 * this.man;
    d -= smoothstep(y, this.browY + 0.012, this.browY + 0.06) * 0.0035 * this.man;
    d += bump(ax - 0.021, y - this.browY - 0.031, 0.023, 0.021) * 0.0034 * (1 - this.man);
    // Cheekbones above, hollows below
    d += bump(ax - 0.047, y + 0.0125 - (1 - this.man) * 0.0025 - k.cheekHeight * 0.014, 0.021, 0.0155) * (0.0052 + (1 - this.man) * 0.0012 + k.faceWidth * 0.004 + e.smile * 0.0045);
    d -= bump(ax - 0.046, y + 0.043, 0.018, 0.02) * (0.0012 + this.man * 0.0012 + k.cheekDepth * 0.008 + this.old * 0.003);
    // The mouth lies on the round of the teeth: full in the middle, falling back to its corners
    d += Math.exp(-Math.pow(x / 0.022, 2)) * bump(0, y - this.mouthY + 0.001, 1, 0.016) * 0.0012;
    // Lips
    const c = this.mouthLift(x, e);
    const mw = this.mouthW * (1 + e.smile * 0.16);
    const span = 1 - smoothstep(ax, mw * 0.55, mw * 1.06);
    const { uh, lh } = this.lips(ax / mw);
    d += span * Math.exp(-Math.pow((y - c - uh * 0.95) / uh, 2)) * (0.0032 + k.upperLip * 0.0042);
    d += span * Math.exp(-Math.pow((y - c + lh) / lh, 2)) * (0.0042 + k.lowerLip * 0.0056);
    d -= span * Math.exp(-Math.pow((y - c) / 0.0015, 2)) * (0.004 + e.jaw * 0.012);
    d -= bump(ax - mw, y - c, 0.0065, 0.006) * 0.0032;
    d -= bump(x, y - (this.mouthY + this.noseY) / 2, 0.0036, 0.007) * 0.0016;
    // Chin and the crease above it
    d += bump(x, y - this.chinY, 0.025 * (1 + k.chinWidth * 0.8), 0.0185) * (0.0092 + this.man * 0.0008 + k.chinProtrusion * 0.012);
    d -= bump(x, y - (this.mouthY + this.chinY) / 2 - 0.002, 0.02, 0.008) * 0.0026;
    // Age: folds from nose to mouth, bags under the eyes
    const fold = Math.abs(ax - lerp(this.wing + 0.003, this.mouthW + 0.006, clamp((this.noseY - y) / 0.03, 0, 1)));
    d -= Math.exp(-Math.pow(fold / 0.0028, 2)) * bump(0, y - this.noseY + 0.014, 1, 0.014) * (0.0005 + this.old * 0.0023 + e.smile * 0.003);
    d += bump(ax - this.eyeX, y - this.eyeY + 0.0145, 0.012, 0.004) * this.old * 0.003;
    return d;
  }
  /** Middle, size and half height of the ear: its top level with the brow, its lobe with the base of the nose. */
  public get ear(): { y: number; s: number; h: number } {
    const s = 0.84 + this.d.earSize * 0.32;
    return { y: -0.0115 + (this.d.earHeight - 0.5) * 0.014, s, h: 0.0285 * s };
  }
  /** Outer edge of the nostrils. */
  public get wing(): number {
    return Math.max(0.0115, (0.0166 - (1 - this.man) * 0.0002) * (1 + this.k.noseWidth * 0.42 + this.k.nostril * 0.12));
  }
  /** Half heights of the lips at a share of the mouth's width: a bow above, fullest in the middle below. */
  public lips(u: number): { uh: number; lh: number } {
    const a = Math.min(1, Math.abs(u));
    const bow = 0.86 + 0.2 * Math.exp(-Math.pow((a - 0.24) / 0.17, 2)) - 0.5 * a * a;
    return { uh: (0.0054 + this.k.upperLip * 0.0048) * bow, lh: (0.0062 + this.k.lowerLip * 0.0056) * (1.04 - 0.62 * a * a) };
  }
  public mouthLift(x: number, e: Pose): number {
    const u = Math.min(1.4, Math.abs(x) / this.mouthW);
    return this.mouthY + u * u * (this.k.mouthCorner * 0.0055 + e.smile * 0.0068 - e.frown * 0.0042);
  }
  /** Point on the face for a height and an angle around the skull; 0 = straight ahead. */
  public at(y: number, a: number, e: Pose, off = 0): V3 {
    const [rx, rz] = this.section(y);
    let x = Math.sin(a) * rx;
    let z = Math.cos(a) * rz;
    let yy = y;
    if (z < 0 && y < -0.03) {
      // Behind the jaw the skull runs in under itself and meets the neck
      const t = smoothstep(-y, 0.03, 0.074) * smoothstep(-Math.cos(a), 0.02, 0.5);
      const m = Math.max(0.001, Math.hypot(x, z));
      const s = lerp(1, Math.min(1, (0.064 - 0.02 * smoothstep(-y, 0.07, 0.09)) / m), t);
      x *= s;
      z *= s;
    }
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

function sculpt(b: Builder, f: FaceShape, e: Pose, covered: boolean): void {
  const d = f.d;
  const skinHex = f.tones?.skin ?? SKIN_PALETTE[d.skinTone % SKIN_PALETTE.length];
  const aged = (i: number): number => agedHair(d, f.tones?.hair ?? HAIR_PALETTE[i % HAIR_PALETTE.length]);
  const skin = skinOf(skinHex);
  const hair = hairOf(aged(d.hairColor));
  const beardTone = aged(d.beardColor);
  const beard = hairOf(beardTone);
  const browTone = new THREE.Color(aged(d.browColor));
  const style = BEARD_STYLES[d.beardStyle % BEARD_STYLES.length];
  const neck = 0.915 + d.build * 0.16 + d.muscle * 0.1 - (d.gender === 'female' ? 0.09 : 0);

  const lite = f.lite;
  const q = (h: number, l: number): number => (lite ? l : h);
  // The neck belongs to the body's proportions, not to the head's
  const fit = b.warp;
  b.warp = null;
  buildNeck(b, skin, neck, q(20, 10), d.gender === 'female' ? 1 : 0);
  b.warp = fit;
  const edge = hairline(f);

  // Rows crowd the eyes and the mouth line, which needs its own row to part when the jaw drops
  const ys: number[] = [];
  const span = q(54, 26);
  for (let i = 0; i <= span; i++) ys.push(f.fromBase(Math.cos((i / span) * Math.PI) * 0.118));
  const m = f.mouthY;
  const local = lite ? [m + 0.011, m + 0.0062, m + 0.0004, m - 0.0062, m - 0.0115, f.eyeY + 0.008, f.eyeY - 0.008, (f.eyeY - 0.008) * 0.5 + (f.noseY + 0.007) * 0.5, f.noseY + 0.007, f.noseY, f.noseY - 0.008, f.browY] : [m + 0.013, m + 0.009, m + 0.006, m + 0.0035, m + 0.0016, m + 0.0004, m - 0.0012, m - 0.0032, m - 0.006, m - 0.0095, m - 0.0135, f.eyeY + 0.011, f.eyeY + 0.006, f.eyeY, f.eyeY - 0.006, f.eyeY - 0.011, f.noseY, f.noseY - 0.005, f.noseY - 0.009, f.browY];
  // Even spacing keeps shading smooth: general rows give way to the detail rows beside them
  const rowsY = [...local.filter((y, i) => local.findIndex((o) => Math.abs(o - y) < 0.0011) === i), ...ys.filter((y) => local.every((o) => Math.abs(o - y) > q(0.0026, 0.0045)))].sort((p, q) => q - p);
  const cols = q(57, 31);
  const angle = (j: number): number => {
    const u = (j / (cols - 1)) * 2 - 1;
    return Math.PI * Math.sign(u) * Math.pow(Math.abs(u), 1.62);
  };
  const white = new THREE.Color();
  // Skin under a grown beard is dark with roots
  const rooted = !f.tones && hasBeard(d) ? beardCover(f) : null;
  const stubble = style === 'stubble' ? 0.5 : style === 'none' || d.gender === 'female' ? (d.gender === 'male' && d.age > 18 ? 0.17 : 0) : 0.34;
  const paintFace = (at: THREE.Vector3, c: THREE.Color): void => {
    const p = headLocal(at, _l);
    const y = p.y - CY;
    const x = p.x;
    const ax = Math.abs(x);
    const face = smoothstep(p.z, 0.02, 0.065);
    const mouth = f.mouthLift(x, NEUTRAL);
    const wide = (1 - smoothstep(ax, f.mouthW * 0.8, f.mouthW * 1.05)) * face;
    const { uh, lh } = f.lips(ax / f.mouthW);
    const lip = wide * (y > mouth ? smoothstep(uh * 1.95 - (y - mouth), 0, 0.003) : smoothstep(lh * 1.85 - (mouth - y), 0, 0.0035));
    const line = wide * Math.exp(-Math.pow((y - mouth) / q(0.0013, 0.0032), 2));
    // Blood shows in cheeks, nose and chin; brow is sallow, sockets and the underside of the jaw run cool
    const flush = (bump(ax - 0.045, y + 0.016, 0.02, 0.016) * 0.9 + bump(x, y - f.noseY - 0.002, 0.013, 0.011) + bump(x, y - f.chinY, 0.016, 0.012) * 0.45) * face;
    c.g *= 1 - flush * 0.115; c.b *= 1 - flush * 0.125;
    c.b *= 1 - smoothstep(y, f.browY + 0.008, f.browY + 0.03) * face * 0.045;
    const socket = (bump(ax - f.eyeX, y - f.eyeY - 0.007, 0.0185, 0.0085) * 0.11 + bump(ax - f.eyeX, y - f.eyeY, 0.02, 0.0125) * 0.1 + bump(ax - 0.0135, y - f.eyeY - 0.002, 0.0055, 0.0085) * 0.1 + bump(ax - f.eyeX + 0.002, y - f.eyeY + 0.0135, 0.013, 0.004) * (0.05 + f.old * 0.09)) * face;
    const under = smoothstep(-y, 0.078, 0.108);
    c.multiplyScalar(1 - socket);
    c.r *= 1 - socket * 0.2 - under * 0.05; c.b *= 1 + socket * 0.14 + under * 0.05;
    // Soft shade beside the nose, under the lip, the cheekbone and the jaw
    c.multiplyScalar(1 - (bump(ax - f.wing - 0.004, y - f.noseY - 0.003, 0.0062, 0.012) * 0.09 + bump(x, y - f.mouthY + 0.0125, 0.016, 0.005) * 0.2 + bump(ax - 0.05, y + 0.044, 0.018, 0.02) * 0.1) * face);
    c.multiplyScalar(1 - smoothstep(-y, 0.085, 0.112) * 0.38);
    c.r *= 1 + lip * (d.gender === 'female' ? 0.1 : 0.02); c.g *= 1 - lip * (d.gender === 'female' ? 0.36 : 0.22); c.b *= 1 - lip * (d.gender === 'female' ? 0.28 : 0.18);
    c.multiplyScalar(1 - line * q(0.62, 0.78));
    c.multiplyScalar(1 - bump(ax - f.wing * 0.6, y - f.noseY + 0.0075, 0.0034, 0.0022) * 0.6 * face);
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
    if (rooted) c.lerp(white.set(beardTone).multiplyScalar(0.62), rooted(Math.atan2(p.x, p.z - 0.008), y) * 0.86 * (1 - lip));
    else if (stubble) c.lerp(white.set(beardTone), stubble * lipArea * (1 - lip));
    // Roots show through the skin along the hairline, so hair never starts as a hard rim
    if (edge) {
      const root = edge(Math.atan2(p.x, p.z - 0.008)) + (valueNoise(p.x * 420, p.y * 260 + p.z * 420, 9) - 0.5) * 0.012;
      c.lerp(white.set(hair.color).multiplyScalar(0.6), smoothstep(y, root - 0.007, root + 0.013) * 0.86);
    }
  };
  b.grid(rowsY.length, cols, (i, j) => f.at(rowsY[i], angle(j), e), {
    surf: skin, wrap: true, weights: only(H), paint: (at, _i, _j, c) => paintFace(at, c),
  });

  const lash = new THREE.Color(0x1c1410);
  [1, -1].forEach((sd) => {
    const at = f.front(sd * f.eyeX, f.eyeY, NEUTRAL);
    const R = f.eyeR;
    const c: V3 = [at[0], at[1], at[2] - R * q(0.66, 0.44)];
    const wide = f.eyeWide;
    const iris = IRIS_PALETTE[d.irisColor % IRIS_PALETTE.length];
    const whiteOfEye = new THREE.Color(0xd3c8ba).multiplyScalar(0.6 + d.sclera * 0.36);
    // At rest the lid covers about a sixth of the iris; the slider opens or narrows it from there
    const openUp = 0.292 + (d.eyelid - 0.5) * 0.36 - f.old * 0.08 + e.brow * 0.12 - e.frown * 0.13 - e.smile * 0.06;
    const openLow = -0.39 + e.smile * 0.1;
    const tilt = (d.eyeTilt - 0.5) * 0.5;
    /** Almond outline: both lids run together at the corners. */
    const rimAt = (edge: number, u: number): number => edge * (1 - Math.pow(Math.min(1, Math.abs(u)), 2.3)) + tilt * u * sd + 0.02 * u * sd;
    const rim = new THREE.Color(iris).multiplyScalar(0.45);
    const ER = q(20, 10);
    const EC = q(25, 13);
    b.grid(ER, EC, (i0, j) => {
      const i = lite ? [0, 2, 4, 5, 8, 10, 11, 13, 16, 19][i0] : i0;
      // Rings run from the pupil outwards, so the iris is crisp at any distance
      const r = i < 12 ? (i / 11) * 0.62 : 0.62 + ((i - 11) / 8) * 0.9;
      const a = (j / (EC - 1)) * Math.PI * 2;
      const s = Math.sin(r);
      // The white is wider than it is tall; the iris stays round
      return [c[0] + Math.sin(a) * s * R * lerp(1, wide, smoothstep(r, 0.5, 1.1)), c[1] + Math.cos(a) * s * R, c[2] + Math.cos(r) * R * (1 + Math.exp(-r * r * 9) * 0.05)];
    }, {
      surf: { ...skin, rough: 0.2, layer: LAYER.plain }, wrap: true, weights: only(H), from: c,
      paint: (p, i0, j, col) => {
        const i = lite ? [0, 2, 4, 5, 8, 10, 11, 13, 16, 19][i0] : i0;
        if (i <= 4) col.setHex(0x060504);
        else if (i <= 10) { col.setHex(iris).multiplyScalar(0.8 + 0.35 * Math.abs(Math.sin(j * 2.3))); if (i >= 9) col.lerp(rim, 0.75); }
        else col.copy(whiteOfEye);
        // Soft shadow under the upper lid, a thin one over the lower, and flesh in the corners
        headLocal(p, _l);
        const u = clamp((_l.x - c[0]) / (R * wide * 0.9), -1, 1);
        const down = Math.sin(rimAt(openUp, u)) * R * 1.06 - (_l.y - c[1]);
        const up = _l.y - c[1] - Math.sin(rimAt(openLow, u)) * R * 1.06;
        const corner = smoothstep(Math.abs(u), 0.6, 0.98);
        if (i > 10) { col.g *= 1 - corner * 0.2; col.b *= 1 - corner * 0.22; }
        col.multiplyScalar((1 - 0.62 * Math.exp(-Math.max(0, down) / (R * 0.2))) * (1 - 0.2 * Math.exp(-Math.max(0, up) / (R * 0.12))) * (1 - corner * 0.22));
      },
    });
    // Lids grow out of the skin round the socket: the outer row lies on the face, the inner one rides on the eye
    const LR = q(10, 5);
    const LC = q(19, 9);
    const lid = (up: number, edge: number): void =>
      b.grid(LR, LC, (i, j) => {
        const u = (j / (LC - 1)) * 2 - 1;
        const last = i === LR - 1;
        const t = last ? 1 : i / (LR - 2);
        const x = c[0] + u * R * wide * lerp(1.42, 0.87, Math.pow(t, 0.85));
        const y = c[1] + lerp(up * Math.sqrt(1 - u * u * 0.96) * R * (up > 0 ? 1.28 : 1.22), Math.sin(rimAt(edge, u)) * R * 1.06, t);
        const skinAt = f.front(x, y, NEUTRAL, Math.sin(Math.min(1, t * 2.2) * Math.PI * 0.5) * 0.0011 - 0.0002);
        const dx = (x - c[0]) / wide;
        // The last row turns in to the eye, which gives the rim its thickness
        const shell = R * (last ? 1.0 : 1.085);
        const ball = c[2] + Math.sqrt(Math.max(0, shell * shell - dx * dx - (y - c[1]) * (y - c[1])));
        const k = 0.0034;
        const h = clamp(0.5 + (ball - skinAt[2]) / (2 * k), 0, 1);
        const over = lerp(skinAt[2], ball, h) + k * h * (1 - h);
        const fold = up > 0 ? Math.exp(-Math.pow((t - 0.5) / 0.1, 2)) * 0.0013 * (1 - u * u) : 0;
        return [x, y, lerp(skinAt[2], over, smoothstep(t, 0, 0.6)) - fold];
      }, {
        surf: skin, weights: only(H), from: c, soft: [c[0] * 0.5, c[1] + 0.012, c[2] - 0.07], softness: 0.3,
        paint: (p, i, j, col) => {
          paintFace(p, col);
          const t = Math.min(1, i / (LR - 2));
          const u = Math.abs((j / (LC - 1)) * 2 - 1);
          if (up > 0) col.multiplyScalar(1 - Math.exp(-Math.pow((t - 0.5) / 0.1, 2)) * 0.26 * (1 - u * u));
          // Shade gathers where the lid meets the socket, so its edge melts into the face
          col.multiplyScalar(up > 0 ? lerp(0.7, 0.96, smoothstep(t, 0.05, 0.8)) : lerp(0.86, 0.98, smoothstep(t, 0.1, 0.7)));
          const flesh = smoothstep(t, 0.6, 1);
          col.g *= 1 - flesh * 0.06; col.b *= 1 - flesh * 0.05;
          if (i === LR - 1) col.lerp(lash, up > 0 ? 0.86 : 0.35);
          if (i === LR - 2) col.lerp(lash, up > 0 ? (d.gender === 'female' ? 0.62 : 0.34) : 0.06);
        },
      });
    lid(1, lerp(openUp, -0.36, e.blink));
    lid(-1, lerp(openLow, -0.4, e.blink));

    // Brows: a soft underlayer along the ridge, and on portraits the single hairs that lie over it
    const shape = d.browStyle % 6;
    const arch = [0.0056, 0.0038, 0.0016, 0.0014, 0.0048, 0.0034][shape];
    const thick = [0.0034, 0.005, 0.0037, 0.0043, 0.0022, 0.006][shape] * (0.72 + d.browThickness * 0.6);
    const inner = 0.0105 + (d.browSpacing - 0.5) * 0.012;
    const browHalf = (t: number): number => thick * Math.pow(clamp((t + 0.03) / 0.2, 0, 1), 0.55) * Math.pow(Math.max(0, 1 - Math.pow(t, 2.2)), 0.75);
    const browLine = (t: number): number => f.browY + Math.sin(Math.min(1, t * 1.1) * Math.PI * 0.66) * arch - Math.pow(t, 2.4) * 0.0056 - Math.pow(1 - t, 3) * 0.0016 + (t - 0.45) * 0.0026 + (d.browTilt - 0.5) * 0.016 * (t - 0.4) * 1.4
      + (shape === 3 ? t * 0.005 - 0.0025 : 0) + e.brow * 0.0062 - e.frown * (0.0062 * (1 - t) - 0.0012) + e.smile * 0.0012;
    const onBrow = (t: number, v: number, off: number): V3 => f.front(sd * (inner + t * 0.0355), browLine(t) + v * browHalf(t), NEUTRAL, off);
    const BR = q(5, 3);
    const BC = q(19, 8);
    b.grid(BR, BC, (i, j) => {
      const v = (i / (BR - 1)) * 2 - 1;
      return onBrow(j / (BC - 1), v, 0.0013 + (1 - v * v) * (shape === 5 ? 0.0015 : 0.0009));
    }, {
      surf: { ...hair, color: browTone.getHex() }, weights: only(H), from: [0, CY, 0],
      paint: (_p, i, j, col) => {
        const v = Math.abs((i / (BR - 1)) * 2 - 1);
        const t = j / (BC - 1);
        const fade = clamp(q(0.24, 0.08) + v * v * 0.5 + Math.pow(1 - Math.min(1, t / 0.24), 1.4) * 0.5 + (valueNoise(j * 2.3, i * 1.7, 4) - 0.5) * 0.25, 0, 0.95);
        col.lerp(white.set(skinHex).multiplyScalar(0.92), fade);
      },
    });
    if (!lite) {
      const N = 30;
      for (let n = 0; n < N; n++) {
        const t0 = Math.pow((n + 0.5) / N, 0.9) * 0.9;
        const v0 = valueNoise(n * 3.7, 1.3, 61) * 1.35 - 0.78;
        const long = 0.13 + valueNoise(n * 2.9, 5.1, 62) * 0.09;
        // Upright by the nose, lying flat towards the temple
        const rise = lerp(1.5, 0.12, Math.min(1, t0 * 1.7)) * (v0 > 0.3 ? 0.5 : 1);
        b.grid(4, 2, (i, j) => {
          const u = i / 3;
          const w = (j - 0.5) * 0.24 * (1 - u * 0.85) * (0.0036 / thick);
          return onBrow(Math.min(0.995, t0 + u * long * (1 - 0.45 * Math.max(0, 1 - t0 * 3))), v0 + rise * u + w, 0.0017 + Math.sin(u * 2.4) * 0.0009);
        }, { surf: { ...hair, color: browTone.getHex() }, weights: only(H), from: [0, CY, 0], paint: (_p, i, _j, col) => { col.multiplyScalar(0.85 + valueNoise(n * 1.9, 2, 63) * 0.5 + i * 0.05); } });
      }
    }

    // Ears: rolled rim, inner ridge, the hollow with its small flap in front, and a soft lobe
    const ear = f.ear;
    const es = ear.s;
    const earAt = f.at(ear.y, sd * 1.72, NEUTRAL, -0.002);
    const flare = 0.12 + d.earAngle * 0.5;
    const AR = q(12, 6);
    const AC = q(25, 13);
    b.grid(AR, AC, (i, j) => {
      const a = (j / (AC - 1)) * Math.PI * 2;
      const t = i / (AR - 1);
      const r = t < 0.72 ? t / 0.72 : 1 - (t - 0.72) * 0.5;
      const cs = Math.cos(a);
      const sn = Math.sin(a);
      const low = Math.max(0, -cs);
      const y0 = cs * r * 0.029 * es * (cs < 0 ? 0.95 : 1);
      const z0 = sn * r * 0.0172 * es * (1 - low * 0.36) + low * r * 0.004 * es;
      const lobe = smoothstep(low, 0.72, 0.98);
      const rim = t < 0.72 ? Math.pow(t / 0.72, 2.6) * 0.0078 : 0.0078 + Math.sin(((t - 0.72) / 0.28) * Math.PI) * 0.0026 - (t - 0.72) * 0.03;
      const ridge = Math.exp(-Math.pow((t - 0.47) / 0.09, 2)) * 0.0042 * smoothstep(0.35 - sn, 0, 0.6) * (1 - lobe);
      const flap = Math.exp(-Math.pow((t - 0.5) / 0.14, 2)) * 0.005 * Math.pow(Math.max(0, sn), 6);
      const cup = lerp(rim + ridge + flap, 0.0055 * (t < 0.72 ? 1 : 1 - (t - 0.72) * 2.4), lobe * 0.8);
      // The whole ear leans back a little
      const oy = y0 * 0.98 + z0 * 0.17;
      const oz = z0 * 0.98 - y0 * 0.17 - 0.006;
      return [earAt[0] + sd * (0.001 + cup * es - oz * flare), earAt[1] + oy, earAt[2] + oz];
    }, {
      surf: skin, wrap: true, weights: only(H), from: [earAt[0] - sd * 0.03, earAt[1], earAt[2]],
      paint: (_p, i, _j, col) => {
        const t = i / (AR - 1);
        col.multiplyScalar(1 - 0.36 * Math.exp(-Math.pow((t - 0.1) / 0.2, 2)) - 0.2 * Math.exp(-Math.pow((t - 0.61) / 0.05, 2)));
        col.g *= 0.9; col.b *= 0.89;
      },
    });
  });

  // As with hair: solid on a soldier's own mesh, grown strand by strand for a named face
  if (f.tones) buildSolidBeard(b, f, e, beard);
  else beardPlait(b, f, e, beard);
  if (!covered) {
    buildKnots(b, f, hair);
    // Soldiers carry their hair on their own mesh; a named face wears it as a mesh of its own
    if (f.tones) growHair(b, f, hair, true);
  }
  buildMarking(b, f, e, skinHex);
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

/** Poses that move a beard. */
export const BEARD_POSES = ['jaw', 'smile', 'frown'] as const;

/**
 * Hair and beard for a face: their own mesh, for the one see-through material. `bulk` clears a cloak
 * or mantle on the shoulders; under a helmet only the beard is left. On an animated face the beard
 * follows the jaw through morph targets in the order of BEARD_POSES.
 */
export function buildHairGeometry(dna: FaceDNA, lite: boolean, bulk: boolean, covered = false, animated = false): THREE.BufferGeometry | null {
  const crown = !covered && hasHair(dna);
  const beard = hasBeard(dna);
  if (!crown && !beard) return null;
  const f = new FaceShape(dna, lite);
  const b = new Builder();
  if (crown) growHair(b, f, hairOf(hairHex(dna)), false, bulk ? 1 : 0);
  const tone = hairOf(agedHair(dna, HAIR_PALETTE[dna.beardColor % HAIR_PALETTE.length]));
  if (beard) growBeard(b, f, NEUTRAL, tone, bulk ? 1 : 0);
  const g = b.build();
  g.clearGroups();
  if (beard && animated) {
    const base = g.attributes.position.array as Float32Array;
    g.morphTargetsRelative = true;
    g.morphAttributes.position = BEARD_POSES.map((name) => {
      const q = new Builder();
      q.quick = true;
      growBeard(q, f, { ...NEUTRAL, [name]: 1 }, tone, bulk ? 1 : 0);
      const p = q.positions();
      const full = new Float32Array(base.length);
      const start = base.length - p.length;
      for (let i = 0; i < p.length; i++) full[start + i] = p[i] - base[start + i];
      return new THREE.BufferAttribute(full, 3);
    });
  }
  // Only the character shader reads these
  g.deleteAttribute('aSurf');
  g.deleteAttribute('aWave');
  return g;
}

/** Sculpts a light head straight into a soldier's own mesh, so the crowd's faces cost no extra draw call. */
export function sculptInto(b: Builder, dna: FaceDNA, covered: boolean, tones: { skin: number; hair: number }): void {
  sculpt(b, new FaceShape(dna, true, tones), NEUTRAL, covered);
}

/** Stable key: the same face reuses its geometry. */
export const faceKey = (d: FaceDNA): string =>
  Object.entries(d).filter(([k]) => k !== 'voiceArchetype' && k !== 'voicePitch').map(([, v]) => (typeof v === 'number' ? Math.round(v * 200) : v)).join(',');
