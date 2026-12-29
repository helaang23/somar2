import * as THREE from 'three';
import type { CultureId, TroopDef, WeaponKind } from '../data/types';
import { HB, HUMAN, QB } from './CharacterSkeleton';
import { valueNoise } from './noise';
import { LAYER } from './SurfaceArrays';

/** Which physical material a surface needs; only split on quality tiers that can afford it. */
type Slot = 0 | 1 | 2; // body, cloth, metal

export interface Surface {
  slot: Slot;
  color: number;
  rough: number;
  metal: number;
  layer: number;
  /** 0 = never tinted, 0.12 = bare skin, 0.5 = trim colour, 1 = faction cloth colour. */
  tint?: number;
  /** Texture repeats per metre. */
  density?: number;
}

type Weights = [number, number, number]; // bone a, bone b, weight of b
export type V3 = [number, number, number];

const cloth = (color: number, tint = 0): Surface => ({ slot: 1, color, rough: 0.92, metal: 0, layer: LAYER.weave, tint, density: 5 });
export const S = {
  tintCloth: cloth(0xffffff, 1),
  tintTrim: { ...cloth(0xffffff, 0.5), layer: LAYER.weave },
  linen: cloth(0xb8a88a),
  quilt: { ...cloth(0xa8956c), layer: LAYER.weave, density: 9 },
  darkCloth: cloth(0x3a322a),
  mail: { slot: 2, color: 0xa7adb2, rough: 0.38, metal: 0.85, layer: LAYER.mail, density: 9 } as Surface,
  lamellar: { slot: 2, color: 0xb4b6b4, rough: 0.34, metal: 0.84, layer: LAYER.lamellar, density: 4.2 } as Surface,
  lamellarBrass: { slot: 2, color: 0xc89a4c, rough: 0.34, metal: 0.86, layer: LAYER.lamellar, density: 4.2 } as Surface,
  steel: { slot: 2, color: 0xc4cad0, rough: 0.3, metal: 0.92, layer: LAYER.steel, density: 3 } as Surface,
  darkSteel: { slot: 2, color: 0x6e757c, rough: 0.36, metal: 0.88, layer: LAYER.steel, density: 3 } as Surface,
  blade: { slot: 2, color: 0xdde3e8, rough: 0.22, metal: 0.95, layer: LAYER.steel, density: 1.4 } as Surface,
  brass: { slot: 2, color: 0xb88f48, rough: 0.33, metal: 0.9, layer: LAYER.steel, density: 3 } as Surface,
  leather: { slot: 0, color: 0x6a4a30, rough: 0.78, metal: 0, layer: LAYER.leather, density: 4 } as Surface,
  darkLeather: { slot: 0, color: 0x3c2a1e, rough: 0.74, metal: 0, layer: LAYER.leather, density: 4 } as Surface,
  wood: { slot: 0, color: 0x8a6844, rough: 0.82, metal: 0, layer: LAYER.wood, density: 2 } as Surface,
  fur: { slot: 0, color: 0x5a4331, rough: 0.98, metal: 0, layer: LAYER.hair, density: 6 } as Surface,
  string: { slot: 0, color: 0xd8ccb0, rough: 0.8, metal: 0, layer: LAYER.plain } as Surface,
};
export const skinOf = (hex: number): Surface => ({ slot: 0, color: hex, rough: 0.66, metal: 0, tint: 0.12, layer: LAYER.plain, density: 3 });
export const hairOf = (hex: number): Surface => ({ slot: 0, color: hex, rough: 0.86, metal: 0, layer: LAYER.hair, density: 6 });

interface GridOpts {
  surf: Surface;
  weights: (p: THREE.Vector3, row: number, col: number) => Weights;
  /** Columns form a closed ring. */
  wrap?: boolean;
  /** Point the surface faces away from; defaults to each row's centroid. */
  from?: V3;
  wave?: (row: number, col: number) => number;
  shade?: (p: THREE.Vector3, row: number, col: number) => THREE.ColorRepresentation | number;
  /** Per-vertex colour override. */
  paint?: (p: THREE.Vector3, row: number, col: number, out: THREE.Color) => void;
}

interface Ring {
  c: V3;
  rx: number;
  rz: number;
  /** Section plane axes; default is horizontal. */
  u?: V3;
  v?: V3;
}

/** Accumulates skinned parts into one vertex buffer with up to three material groups. */
export class Builder {
  private pos: number[] = [];
  private nrm: number[] = [];
  private uv: number[] = [];
  private col: number[] = [];
  private surf: number[] = [];
  private wave: number[] = [];
  private si: number[] = [];
  private sw: number[] = [];
  private idx: number[][] = [[], [], []];
  /** Positions only: used for expression targets that share another build's topology. */
  public quick = false;
  /** Last touch on every point. */
  public warp: ((v: THREE.Vector3) => THREE.Vector3) | null = null;
  /** Places a finished part somewhere else on the body, riding another bone. */
  public place: { at: THREE.Matrix4; bone: number } | null = null;
  private readonly c = new THREE.Color();
  private readonly c2 = new THREE.Color();

  /** Core primitive: any part is a grid of points with analytic neighbour normals. */
  public grid(rows: number, cols: number, at: (i: number, j: number) => V3, o: GridOpts): void {
    if (this.quick) {
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
        const v = new THREE.Vector3(...at(i, j));
        this.warp?.(v);
        this.pos.push(v.x, v.y, v.z);
      }
      return;
    }
    const base = this.pos.length / 3;
    const pts: THREE.Vector3[][] = [];
    for (let i = 0; i < rows; i++) {
      const r: THREE.Vector3[] = [];
      for (let j = 0; j < cols; j++) {
        const v = new THREE.Vector3(...at(i, j));
        r.push(this.place ? v.applyMatrix4(this.place.at) : this.warp ? this.warp(v) : v);
      }
      pts.push(r);
    }
    const J = (j: number): number => (o.wrap ? (j + cols - 1) % (cols - 1) : Math.max(0, Math.min(cols - 1, j)));
    const I = (i: number): number => Math.max(0, Math.min(rows - 1, i));
    const centroids = pts.map((r) => r.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(cols));
    const normals: THREE.Vector3[][] = pts.map((r) => r.map(() => new THREE.Vector3()));
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    let facing = 0;
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        a.copy(pts[i][J(j + 1)]).sub(pts[i][J(j - 1)]);
        b.copy(pts[I(i + 1)][j]).sub(pts[I(i - 1)][j]);
        const n = normals[i][j].crossVectors(a, b);
        if (n.lengthSq() < 1e-12) {
          // Pole of a closed form: the surface looks along the axis
          const inner = centroids[i === 0 ? 1 : i === rows - 1 ? rows - 2 : i];
          n.copy(pts[i][j]).sub(inner).multiplyScalar(-1e-4);
          n.userPole = true;
        }
        n.normalize();
      }
    }
    const ref = o.from ? new THREE.Vector3(...o.from) : null;
    if (ref && this.place) ref.applyMatrix4(this.place.at);
    else if (ref) this.warp?.(ref);
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        if (normals[i][j].userPole) continue;
        facing += normals[i][j].dot(a.copy(pts[i][j]).sub(ref ?? centroids[i]));
      }
    }
    const flip = facing < 0;
    const s = o.surf;
    let along = 0;
    const width = pts[Math.floor(rows / 2)].reduce((w, p, j, r) => (j ? w + p.distanceTo(r[j - 1]) : 0), 0);
    const dens = s.density ?? 4;
    // Whole repeats around a ring keep its UV seam invisible
    const uSpan = o.wrap ? Math.max(1, Math.round(width * dens)) : width * dens;
    for (let i = 0; i < rows; i++) {
      if (i) along += centroids[i].distanceTo(centroids[i - 1]) || pts[i][0].distanceTo(pts[i - 1][0]);
      for (let j = 0; j < cols; j++) {
        const p = pts[i][j];
        const n = normals[i][j];
        if (n.userPole) n.negate();
        else if (flip) n.negate();
        this.pos.push(p.x, p.y, p.z);
        this.nrm.push(n.x, n.y, n.z);
        this.uv.push((j / (cols - 1)) * uSpan, along * dens);
        this.c.setHex(s.color);
        if (o.paint) o.paint(p, i, j, this.c);
        this.col.push(this.c.r, this.c.g, this.c.b);
        this.surf.push(s.rough, s.metal, s.tint ?? 0, s.layer);
        this.wave.push(o.wave ? o.wave(i, j) : 0);
        const [ba, bb, w] = this.place ? [this.place.bone, this.place.bone, 0] : o.weights(p, i, j);
        this.si.push(ba, bb, 0, 0);
        this.sw.push(1 - w, w, 0, 0);
      }
    }
    const list = this.idx[s.slot];
    for (let i = 0; i < rows - 1; i++) {
      for (let j = 0; j < cols - 1; j++) {
        const p = base + i * cols + j;
        const q = p + cols;
        if (flip) list.push(p, q, p + 1, p + 1, q, q + 1);
        else list.push(p, p + 1, q, p + 1, q + 1, q);
      }
    }
  }

  /** Tube through elliptical rings; ends are capped by pinching to a point. */
  public loft(rings: Ring[], seg: number, o: Omit<GridOpts, 'wrap'>, cap: 'both' | 'start' | 'end' | 'none' = 'both'): void {
    const rs = [...rings];
    if (cap === 'both' || cap === 'start') rs.unshift({ ...rings[0], rx: 0, rz: 0 });
    if (cap === 'both' || cap === 'end') rs.push({ ...rings[rings.length - 1], rx: 0, rz: 0 });
    this.grid(
      rs.length,
      seg + 1,
      (i, j) => {
        const r = rs[i];
        const t = ((j % seg) / seg) * Math.PI * 2;
        const u = r.u ?? [1, 0, 0];
        const v = r.v ?? [0, 0, 1];
        const cu = Math.sin(t) * r.rx;
        const cv = Math.cos(t) * r.rz;
        return [r.c[0] + u[0] * cu + v[0] * cv, r.c[1] + u[1] * cu + v[1] * cv, r.c[2] + u[2] * cu + v[2] * cv];
      },
      { ...o, wrap: true }
    );
  }

  /** Straight tube between two points. */
  public rod(a: V3, b: V3, ra: number, rb: number, seg: number, surf: Surface, bone: number, squash = 1): void {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const u = new THREE.Vector3(Math.abs(d.x) > 0.9 ? 0 : 1, Math.abs(d.x) > 0.9 ? 1 : 0, 0).addScaledVector(d, -(Math.abs(d.x) > 0.9 ? d.y : d.x)).normalize();
    const v = new THREE.Vector3().crossVectors(d, u);
    const frame = { u: u.toArray() as V3, v: v.toArray() as V3 };
    this.loft([{ c: a, rx: ra, rz: ra * squash, ...frame }, { c: b, rx: rb, rz: rb * squash, ...frame }], seg, { surf, weights: () => [bone, bone, 0] });
  }

  public ball(c: V3, r: V3, rows: number, seg: number, surf: Surface, bone: number, paint?: GridOpts['paint']): void {
    const rings: Ring[] = [];
    for (let i = 0; i < rows; i++) {
      const t = (i / (rows - 1)) * Math.PI;
      rings.push({ c: [c[0], c[1] + Math.cos(t) * r[1], c[2]], rx: Math.sin(t) * r[0], rz: Math.sin(t) * r[2] });
    }
    this.loft(rings, seg, { surf, weights: () => [bone, bone, 0], paint }, 'none');
  }

  /** Flat-faced block with crisp edges. */
  public box(c: V3, s: V3, surf: Surface, bone: number, rot?: THREE.Euler): void {
    const m = rot ? new THREE.Matrix4().makeRotationFromEuler(rot) : new THREE.Matrix4();
    const p = new THREE.Vector3();
    const faces: [V3, V3, V3][] = [
      [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 1, 0], [0, 0, 1]],
      [[0, 1, 0], [1, 0, 0], [0, 0, 1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
      [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [1, 0, 0], [0, 1, 0]],
    ];
    faces.forEach(([n, a, b]) =>
      this.grid(
        2, 2,
        (i, j) => {
          const ka = i ? 1 : -1;
          const kb = j ? 1 : -1;
          p.set(((n[0] + a[0] * ka + b[0] * kb) * s[0]) / 2, ((n[1] + a[1] * ka + b[1] * kb) * s[1]) / 2, ((n[2] + a[2] * ka + b[2] * kb) * s[2]) / 2).applyMatrix4(m);
          return [p.x + c[0], p.y + c[1], p.z + c[2]];
        },
        { surf, weights: () => [bone, bone, 0], from: c }
      )
    );
  }

  public positions(): Float32Array {
    return new Float32Array(this.pos);
  }

  public build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    const f = (a: number[], n: number): THREE.BufferAttribute => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(this.pos, 3));
    g.setAttribute('normal', f(this.nrm, 3));
    g.setAttribute('uv', f(this.uv, 2));
    g.setAttribute('color', f(this.col, 3));
    g.setAttribute('aSurf', f(this.surf, 4));
    g.setAttribute('aWave', f(this.wave, 1));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(this.si), 4));
    g.setAttribute('skinWeight', f(this.sw, 4));
    const all = this.idx.flat();
    g.setIndex(this.pos.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(all), 1) : new THREE.BufferAttribute(new Uint16Array(all), 1));
    let start = 0;
    this.idx.forEach((l, slot) => {
      if (l.length) g.addGroup(start, l.length, slot);
      start += l.length;
    });
    g.computeBoundingSphere();
    return g;
  }

  public mix(hexA: number, hexB: number, t: number, out: THREE.Color): void {
    out.setHex(hexA).lerp(this.c2.setHex(hexB), t);
  }
}

const HELMET_LIFT = 0.021;
const HEAD_SCALE = 1.1;
/** Enlarges the head around the top of the neck. */
export function headScale(v: THREE.Vector3): THREE.Vector3 {
  const k = 1 + (HEAD_SCALE - 1) * THREE.MathUtils.smoothstep(v.y, 1.5, 1.61);
  return v.set(v.x * k, 1.585 + (v.y - 1.585) * k, v.z * k);
}

declare module 'three' {
  interface Vector3 {
    userPole?: boolean;
  }
}

/** Blend between two bones around a joint height. */
export const joint = (y: number, soft: number, above: number, below: number) => (p: THREE.Vector3): Weights => {
  const t = THREE.MathUtils.smoothstep(y + soft - p.y, 0, soft * 2);
  return [above, below, t];
};
export const only = (b: number) => (): Weights => [b, b, 0];

export const SKIN_TONES = [0xd9b091, 0xc49a78, 0xab7a58, 0x8a5e40, 0x6e4730];
const HAIR_TONES = [0x261b14, 0x3a2618, 0x5a3c22, 0x7a5a36, 0x1a1614];
export const HORSE_COATS = [0x5a3a24, 0x2a2420, 0x7a5232, 0x9a9084, 0x43291a];

export type BodyLook = 'tunic' | 'gambeson' | 'leather' | 'mail' | 'lamellar' | 'plate' | 'gilded';
export type ShieldShape = 'round' | 'broad' | 'heater' | 'kite' | 'tower' | 'plank' | 'pavise';
/** What each worn piece looks like, independent of any soldier tier. */
export interface GearLook {
  body: BodyLook;
  cape: 'none' | 'wool' | 'mail' | 'pauldrons' | 'fur';
  hands: 'bare' | 'wraps' | 'leather' | 'plate';
  legs: 'bare' | 'shoes' | 'boots' | 'greaves';
  shield?: ShieldShape;
  /** Weapons carried but not drawn. */
  slung: WeaponKind[];
  /** Shield on the back while both hands are busy. */
  shieldOnBack?: boolean;
  /** The mace in hand is only a wooden cudgel. */
  club?: boolean;
}

export interface HumanSpec {
  look?: GearLook;
  /** The head comes as its own mesh; build only the helmet here. */
  bareHead?: boolean;
  female?: boolean;
  /** 0.85 slight .. 1.18 heavy. */
  girth?: number;
  /** -1 lean .. 1 brawny. */
  muscle?: number;
  culture: CultureId;
  helmet: TroopDef['helmetStyle'];
  weapon: WeaponKind;
  shield: boolean;
  tier: number;
  skin: number;
  beard: number;
  hair?: string;
  /** Leave the sword / shield out when a GLB replacement is attached instead. */
  bareWeapon?: boolean;
  bareShield?: boolean;
  /** 0 = close-up, 1 = battlefield distance. */
  lod: 0 | 1;
}

export type HoldClass = 'one' | 'two' | 'pole' | 'lance' | 'bow' | 'xbow' | 'throw';

export function holdClassOf(kind: WeaponKind): HoldClass {
  switch (kind) {
    case 'bow': return 'bow';
    case 'crossbow': return 'xbow';
    case 'sword_2h': case 'axe_2h': case 'mace_2h': case 'sword_bastard': return 'two';
    case 'polearm_2h': case 'spear': return 'pole';
    case 'lance': return 'lance';
    case 'javelin': case 'throwing_axe': case 'throwing_knife': case 'sling': case 'stones': return 'throw';
    default: return 'one';
  }
}

export function buildHumanGeometry(spec: HumanSpec): THREE.BufferGeometry {
  const b = new Builder();
  const hi = spec.lod === 0;
  const q = (h: number, l: number): number => (hi ? h : l);
  const { culture } = spec;
  const look = spec.look;
  // Outfit pieces map onto the tier ladder the soldiers use, piece by piece
  const LADDER: Record<BodyLook, number> = { tunic: 1, gambeson: 1.5, leather: 2, mail: 3, lamellar: 3.5, plate: 4, gilded: 5 };
  const tier = look ? LADDER[look.body] : spec.tier;
  const girth = spec.girth ?? 1;
  const brawn = 1 + (spec.muscle ?? 0) * 0.1;
  const skin = skinOf(spec.skin >= SKIN_TONES.length ? spec.skin : SKIN_TONES[spec.skin]);
  const hairHex = spec.hair ? new THREE.Color(spec.hair).getHex() : HAIR_TONES[(spec.skin * 2 + spec.tier) % HAIR_TONES.length];
  const hair = hairOf(hairHex);
  const body: Surface = tier >= 5 ? S.lamellarBrass : tier >= 3.5 ? S.lamellar : tier === 3 ? S.mail : tier === 2 ? S.leather : tier === 1.5 ? S.quilt : S.linen;
  const plate = tier >= 5 ? S.brass : S.steel;

  // ---- Torso: one tapered shell from pelvis to collar, bending over hips, spine and chest
  const torsoW = (p: THREE.Vector3): Weights => (p.y < 1.14 ? joint(1.04, 0.09, HB.spine, HB.hips)(p) : joint(1.24, 0.1, HB.chest, HB.spine)(p));
  const fem = spec.female ? 1 : 0;
  const waist = girth * (1 - fem * 0.07);
  const torso = (grow: number): Ring[] => [
    { c: [0, 0.9, 0], rx: 0.155 * girth * (1 + fem * 0.03) + grow, rz: 0.118 * girth + grow },
    { c: [0, 1.0, 0], rx: 0.15 * girth + grow, rz: 0.112 * girth + grow },
    { c: [0, 1.09, 0.004], rx: 0.146 * waist + grow, rz: 0.11 * waist + grow },
    { c: [0, 1.2, 0.01], rx: 0.166 * waist + grow, rz: 0.122 * girth + grow + fem * 0.004 },
    { c: [0, 1.32, 0.012 + fem * 0.006], rx: 0.187 * (0.5 + girth * 0.5) * (1 - fem * 0.06) * brawn + grow, rz: 0.13 * (0.5 + girth * 0.5) + grow + fem * 0.01 },
    { c: [0, 1.41, 0.004], rx: 0.184 * (1 - fem * 0.07) * (0.7 + brawn * 0.3) + grow, rz: 0.118 + grow },
    { c: [0, 1.465, -0.004], rx: 0.128 + grow * 0.7, rz: 0.092 + grow * 0.7 },
    { c: [0, 1.5, -0.008], rx: 0.07 + grow * 0.5, rz: 0.068 + grow * 0.5 },
  ];
  b.loft(torso(tier === 1.5 ? 0.02 : tier >= 3 ? 0.016 : 0.008), q(18, 9), { surf: body, weights: torsoW });
  if (hi && look?.body === 'gambeson') {
    // Quilting ridges
    for (let k = -4; k <= 4; k++) b.grid(7, 3, (i, j) => {
      const y = 1.03 + i * 0.055;
      const a = k * 0.3 + (j - 1) * 0.03;
      const ring = torso(0.021 + (j === 1 ? 0.005 : 0)).reduce((m, x) => (Math.abs(x.c[1] - y) < Math.abs(m.c[1] - y) ? x : m));
      return [Math.sin(a) * ring.rx, y, Math.cos(a) * ring.rz + 0.004];
    }, { surf: S.quilt, weights: torsoW, from: [0, 1.2, 0] });
  }
  if (hi && look?.body === 'leather') {
    for (let k = 0; k < 24; k++) b.ball([((k % 6) - 2.5) * 0.045, 1.12 + Math.floor(k / 6) * 0.075, 0.152 - Math.pow((k % 6) - 2.5, 2) * 0.006], [0.006, 0.006, 0.004], 4, 6, S.brass, HB.spine);
  }

  // Tabard over the armour: the only place besides shield, cape and skirt that shows faction colour
  const panel = (front: 1 | -1, half: number, y0: number, y1: number, off: number): void => {
    const rows = q(9, 5);
    const cols = q(7, 4);
    const prof = torso(off);
    const radius = (y: number, k: 'rx' | 'rz'): number => {
      for (let i = 0; i < prof.length - 1; i++) {
        const a = prof[i];
        const c = prof[i + 1];
        if (y <= c.c[1]) return THREE.MathUtils.lerp(a[k], c[k], THREE.MathUtils.clamp((y - a.c[1]) / (c.c[1] - a.c[1]), 0, 1));
      }
      return prof[prof.length - 1][k];
    };
    b.grid(
      rows, cols,
      (i, j) => {
        const y = y0 + ((y1 - y0) * i) / (rows - 1);
        const a = ((j / (cols - 1)) * 2 - 1) * half;
        const flare = y < 0.96 ? Math.min(0.036, (0.96 - y) * 0.6) + (0.96 - y) * 0.2 : 0;
        return [Math.sin(a) * (radius(y, 'rx') + flare), y, front * Math.cos(a) * (radius(y, 'rz') + flare) + 0.006];
      },
      {
        surf: S.tintCloth, from: [0, 1, 0],
        weights: (p) => (p.y > 0.95 ? torsoW(p) : [HB.hips, p.x > 0 ? HB.thighL : HB.thighR, THREE.MathUtils.clamp((0.95 - p.y) * 2.2, 0, 0.72) * THREE.MathUtils.clamp(Math.abs(p.x) * 9, 0, 1)]),
        wave: (i) => (i < rows * 0.4 ? 0.012 * (1 - i / (rows * 0.4)) : 0),
      }
    );
  };
  if (tier >= 4) {
    // Officers wear plate on top; the tabard shows below the belt
    // Breastplate follows the chest: narrow waist, full ribs, a keel down the middle
    const shell = torso(0.032);
    const at = (y: number, k: 'rx' | 'rz'): number => {
      const n = shell.findIndex((ring) => ring.c[1] >= y);
      const lo = shell[Math.max(0, n - 1)];
      const up = shell[Math.max(1, n)];
      return THREE.MathUtils.lerp(lo[k], up[k], (y - lo.c[1]) / (up.c[1] - lo.c[1]));
    };
    const pr = q(10, 5);
    const pc = q(17, 7);
    [1, -1].forEach((dir) =>
      b.grid(
        pr, pc,
        (i, j) => {
          const t = i / (pr - 1);
          const u = (j / (pc - 1)) * 2 - 1;
          const scoop = Math.pow(1 - Math.abs(u), 1.4) * 0.035;
          const y = 1.115 + t * (0.31 - (dir > 0 ? scoop : 0));
          const a = u * (1.36 - Math.pow(t, 5) * 0.55);
          const keel = dir > 0 ? Math.exp(-u * u * 40) * 0.008 + Math.sin(t * Math.PI) * 0.014 : 0;
          return [Math.sin(a) * (at(y, 'rx') + 0.002), y, dir * (Math.cos(a) * (at(y, 'rz') + keel)) + 0.008];
        },
        { surf: plate, weights: torsoW, from: [0, 1.25, 0] }
      )
    );
    if (hi) {
      // Rolled lower edge and a sun boss
      b.loft([{ c: [0, 1.108, 0.008], rx: 0.183, rz: 0.146 }, { c: [0, 1.12, 0.008], rx: 0.19, rz: 0.153 }, { c: [0, 1.132, 0.008], rx: 0.187, rz: 0.15 }], 22, { surf: tier >= 5 ? S.steel : S.brass, weights: torsoW }, 'none');
      b.ball([0, 1.31, 0.188], [0.026, 0.026, 0.01], 6, 12, tier >= 5 ? S.steel : S.brass, HB.chest);
    }
    panel(1, 0.8, 0.52, 0.98, 0.03);
    panel(-1, 0.8, 0.52, 0.98, 0.03);
  } else {
    // Poor clothes carry no colours; armour below plate shows them on a short surcoat
    const top = look ? (tier < 2 ? 0 : 0.98) : 1.43;
    if (top) [1, -1].forEach((f) => panel(f as 1 | -1, look ? 0.6 : 0.95, tier >= 2 ? 0.58 : 0.66, top, 0.024));
  }

  // Mail or leather skirt, split between both thighs
  const skirtRows = q(6, 4);
  b.grid(
    skirtRows, q(19, 11),
    (i, j) => {
      const t = i / (skirtRows - 1);
      const a = (j / (q(19, 11) - 1)) * Math.PI * 2;
      const ripple = 1 + Math.sin(a * 7) * 0.035 * t;
      return [Math.sin(a) * (0.166 + t * 0.075) * ripple, 0.98 - t * 0.36, Math.cos(a) * (0.13 + t * 0.075) * ripple];
    },
    {
      surf: tier >= 3 ? S.mail : tier === 2 ? S.darkCloth : tier === 1.5 ? S.quilt : S.linen, wrap: true,
      weights: (p) => [HB.hips, p.x > 0 ? HB.thighL : HB.thighR, THREE.MathUtils.clamp((0.95 - p.y) * 2.2, 0, 0.72) * THREE.MathUtils.clamp(Math.abs(p.x) * 9, 0, 1)],
      wave: (i) => (i / skirtRows) * 0.006,
    }
  );
  // Belt, buckle and scabbard
  b.loft([{ c: [0, 0.965, 0], rx: 0.182, rz: 0.146 }, { c: [0, 0.99, 0], rx: 0.187, rz: 0.15 }, { c: [0, 1.02, 0], rx: 0.18, rz: 0.144 }], q(18, 9), { surf: S.darkLeather, weights: only(HB.hips) }, 'none');
  if (hi) {
    b.box([0, 0.992, 0.155], [0.055, 0.05, 0.018], S.brass, HB.hips);
    b.rod([0.17, 0.94, 0.02], [0.14, 1.0, 0.11], 0.035, 0.03, 6, S.leather, HB.hips);
  }
  if (look ? !spec.bareWeapon && spec.weapon.startsWith('sword') : spec.weapon.startsWith('sword') || spec.weapon === 'bow') b.rod([0.2, 0.98, 0.06], [0.235, 0.36, -0.24], 0.024, 0.016, q(8, 5), S.darkLeather, HB.hips, 0.5);

  // ---- Limbs: tapered lofts that bend across the joint
  [1, -1].forEach((sd) => {
    const L = sd > 0;
    const T = L ? HB.thighL : HB.thighR;
    const K = L ? HB.shinL : HB.shinR;
    const F = L ? HB.footL : HB.footR;
    const U = L ? HB.upperArmL : HB.upperArmR;
    const A = L ? HB.foreArmL : HB.foreArmR;
    const H = L ? HB.handL : HB.handR;
    const legTier = look ? { bare: 0, shoes: 1, boots: 2, greaves: 4 }[look.legs] : tier;
    const legSurf = legTier >= 3 ? S.mail : S.darkCloth;
    const g = (legTier >= 3 ? 0.006 : 0) + (girth - 1) * 0.06;
    b.loft(
      [
        { c: [sd * 0.092, 0.93, 0], rx: 0.088, rz: 0.098 },
        { c: [sd * 0.096, 0.8, 0.004], rx: 0.085 + g, rz: 0.094 + g },
        { c: [sd * 0.097, 0.64, 0.006], rx: 0.068 + g, rz: 0.075 + g },
        { c: [sd * 0.098, 0.54, 0.004], rx: 0.057 + g, rz: 0.062 + g },
        { c: [sd * 0.098, 0.5, 0.002], rx: 0.055 + g, rz: 0.06 + g },
        { c: [sd * 0.098, 0.45, -0.004], rx: 0.053 + g, rz: 0.058 + g },
        { c: [sd * 0.099, 0.36, -0.016], rx: 0.056, rz: 0.062 },
        { c: [sd * 0.1, 0.2, -0.008], rx: 0.042, rz: 0.045 },
        { c: [sd * 0.1, 0.09, 0], rx: 0.038, rz: 0.042 },
      ],
      q(12, 7), { surf: legSurf, weights: joint(0.5, 0.07, T, K) }
    );
    // Boot shaft, then the foot: heel, instep, toe
    const bootSurf = look?.legs === 'bare' ? skin : look?.legs === 'shoes' ? S.leather : S.darkLeather;
    if (!look || legTier >= 2) b.loft([{ c: [sd * 0.1, 0.34, -0.014], rx: 0.063, rz: 0.069 }, { c: [sd * 0.1, 0.2, -0.007], rx: 0.05, rz: 0.054 }, { c: [sd * 0.1, 0.1, 0], rx: 0.046, rz: 0.053 }], q(10, 6), { surf: S.darkLeather, weights: joint(0.1, 0.04, K, F) }, 'none');
    const up: V3 = [0, 1, 0];
    const foot = (z: number, y: number, rx: number, ry: number): Ring => ({ c: [sd * 0.103, y, z], rx, rz: ry, u: [1, 0, 0], v: up });
    b.loft([foot(-0.062, 0.05, 0.03, 0.036), foot(-0.03, 0.058, 0.042, 0.052), foot(0.03, 0.055, 0.044, 0.05), foot(0.09, 0.04, 0.048, 0.036), foot(0.145, 0.03, 0.042, 0.026), foot(0.18, 0.024, 0.026, 0.016)], q(10, 6), { surf: bootSurf, weights: only(F) });
    if (legTier >= 4) {
      // Greave and knee cop
      b.grid(q(6, 3), q(8, 5), (i, j) => {
        const y = 0.12 + (i / (q(6, 3) - 1)) * 0.32;
        const a = ((j / (q(8, 5) - 1)) * 2 - 1) * 1.7;
        const r = 0.058 + (y - 0.12) * 0.045;
        return [sd * 0.099 + Math.sin(a) * r, y, Math.cos(a) * (r + 0.012) - 0.008];
      }, { surf: legTier === 5 || (look && tier >= 5) ? S.brass : S.steel, weights: only(K), from: [sd * 0.099, 0.3, -0.02] });
      b.ball([sd * 0.098, 0.505, 0.042], [0.05, 0.055, 0.035], q(7, 5), q(10, 6), S.brass, K);
    }

    // Arm: deltoid, biceps, elbow, forearm, wrist
    const sleeve = tier >= 3 ? S.mail : tier === 2 ? S.darkCloth : tier === 1.5 ? S.quilt : S.linen;
    const s = (tier >= 3 ? 0.007 : tier === 1.5 ? 0.009 : 0.004) + (brawn - 1) * 0.07 - fem * 0.006;
    const hands = look?.hands ?? (tier >= 4 ? 'plate' : tier >= 3 ? 'leather' : 'wraps');
    b.loft(
      [
        { c: [sd * 0.165, 1.445, 0], rx: 0.05, rz: 0.062 },
        { c: [sd * 0.195, 1.415, 0], rx: 0.058 + s, rz: 0.068 + s },
        { c: [sd * 0.203, 1.34, 0], rx: 0.053 + s, rz: 0.06 + s },
        { c: [sd * 0.209, 1.24, 0.002], rx: 0.045 + s, rz: 0.051 + s },
        { c: [sd * 0.214, 1.17, 0], rx: 0.039 + s, rz: 0.043 + s },
        { c: [sd * 0.215, 1.12, 0], rx: 0.039 + s, rz: 0.043 + s },
        { c: [sd * 0.217, 1.06, 0.003], rx: 0.041, rz: 0.044 },
        { c: [sd * 0.219, 0.96, 0.002], rx: 0.031, rz: 0.034 },
        { c: [sd * 0.22, 0.89, 0], rx: 0.026, rz: 0.03 },
      ],
      q(11, 6), { surf: sleeve, weights: (p) => (p.y > 1.4 ? [U, HB.chest, THREE.MathUtils.clamp((p.y - 1.4) * 9, 0, 0.5)] : joint(1.145, 0.05, U, A)(p)) }
    );
    b.loft(
      [{ c: [sd * 0.217, 1.075, 0.003], rx: 0.048, rz: 0.052 }, { c: [sd * 0.219, 0.97, 0.002], rx: 0.039, rz: 0.043 }, { c: [sd * 0.22, 0.895, 0], rx: 0.034, rz: 0.038 }],
      q(10, 6), { surf: hands === 'plate' ? (look ? S.steel : plate) : hands === 'leather' ? S.darkLeather : hands === 'wraps' ? (look ? S.linen : S.leather) : sleeve, weights: only(A) }, 'none'
    );
    // Gripping hand: palm, curled fingers, thumb
    const glove = look ? (hands === 'plate' ? S.steel : hands === 'leather' ? S.darkLeather : hands === 'wraps' ? S.linen : skin) : tier >= 3 ? S.darkLeather : skin;
    b.loft([{ c: [sd * 0.22, 0.9, 0], rx: 0.021, rz: 0.029 }, { c: [sd * 0.221, 0.86, 0.002], rx: 0.02, rz: 0.04 }, { c: [sd * 0.22, 0.825, 0.004], rx: 0.02, rz: 0.043 }, { c: [sd * 0.211, 0.795, 0.004], rx: 0.02, rz: 0.04 }], q(9, 5), { surf: glove, weights: only(H) });
    if (hi) {
      for (let f = 0; f < 4; f++) b.rod([sd * 0.214, 0.792, 0.032 - f * 0.02], [sd * 0.184, 0.81, 0.032 - f * 0.02], 0.0105, 0.009, 6, glove, H);
      b.rod([sd * 0.212, 0.858, 0.036], [sd * 0.188, 0.822, 0.042], 0.012, 0.0095, 6, glove, H);
    }

    // Pauldrons
    if (look ? look.cape === 'pauldrons' || tier >= 4 : tier >= 4) {
      for (let p = 0; p < 3; p++) {
        const y = 1.475 - p * 0.05;
        const out = 0.2 + p * 0.016;
        b.grid(q(5, 3), q(9, 5), (i, j) => {
          const t = i / (q(5, 3) - 1);
          const a = ((j / (q(9, 5) - 1)) * 2 - 1) * 1.45;
          const r = 0.06 + t * 0.022 + p * 0.003;
          return [sd * (out - 0.03 + Math.cos(a) * r * 0.9), y - t * 0.062, Math.sin(a) * (r + 0.022)];
        }, { surf: look?.cape === 'pauldrons' ? S.brass : p === 0 || tier < 5 ? S.steel : S.brass, weights: () => [U, HB.chest, 0.45 - p * 0.18], from: [sd * 0.17, y - 0.08, 0] });
      }
    } else if (look ? look.cape === 'mail' : tier >= 2) {
      b.grid(q(6, 4), q(11, 6), (i, j) => {
        const t = (i / (q(6, 4) - 1)) * 1.35;
        const a = (j / (q(11, 6) - 1)) * Math.PI * 2;
        return [sd * (0.192 + Math.sin(t) * Math.cos(a) * 0.072), 1.42 + Math.cos(t) * 0.062, Math.sin(t) * Math.sin(a) * 0.088];
      }, { surf: look ? S.mail : tier === 3 ? S.steel : S.leather, weights: () => [U, HB.chest, 0.4], from: [sd * 0.18, 1.38, 0], wrap: true });
    }
  });

  if (look ? look.cape === 'fur' || look.cape === 'mail' : culture === 'volgrad' || culture === 'skarheim' || spec.helmet === 'hood') {
    // Northern fur mantle
    b.loft([{ c: [0, 1.395, -0.01], rx: 0.236, rz: 0.166 }, { c: [0, 1.44, -0.01], rx: 0.226, rz: 0.166 }, { c: [0, 1.485, -0.01], rx: 0.15, rz: 0.125 }, { c: [0, 1.51, -0.012], rx: 0.098, rz: 0.088 }], q(20, 9), {
      surf: look?.cape === 'mail' ? S.mail : { ...S.fur, color: culture === 'skarheim' ? 0x6e6254 : 0x4e3a2a }, weights: (p) => [HB.chest, p.x > 0 ? HB.upperArmL : HB.upperArmR, THREE.MathUtils.clamp((Math.abs(p.x) - 0.14) * 4, 0, 0.35)],
    }, 'none');
  }

  // ---- Cape: hung from the shoulders on two trailing bones, rippled in the vertex shader
  if (look ? look.cape !== 'none' && look.cape !== 'mail' : tier >= 3 || culture === 'gaeloc') {
    // A traveller's cloak ends at the hip, a commander's nearly sweeps the ground
    const hang = look?.cape === 'wool' ? 0.62 : 0.915;
    const rows = q(11, 6);
    const cols = q(11, 6);
    b.grid(rows, cols, (i, j) => {
      const t = i / (rows - 1);
      const u = (j / (cols - 1)) * 2 - 1;
      const half = 0.19 + t * 0.12;
      const fold = Math.cos(u * 9.5) * 0.012 * (0.3 + t);
      return [u * half, 1.475 - t * hang, -0.168 - t * 0.05 + (1 - Math.cos(u * 1.2)) * 0.075 * (1 - t * 0.55) + fold];
    }, {
      surf: look?.cape === 'wool' ? { ...S.darkCloth, color: 0x5c5240, density: 4 } : { ...S.tintCloth, density: 4 }, from: [0, 1.1, 0.2],
      weights: (p) => (p.y > 1.4 ? [HB.cape1, HB.chest, THREE.MathUtils.clamp((p.y - 1.38) * 12, 0, 0.8)] : joint(1.02, 0.16, HB.cape1, HB.cape2)(p)),
      wave: (i) => Math.pow(i / (rows - 1), 1.4) * 0.05,
    });
    if (hi) [0.115, -0.115].forEach((x) => b.ball([x, 1.44, 0.115], [0.022, 0.022, 0.012], 6, 10, S.brass, HB.chest));
  }

  if (spec.bareHead) {
    // Sculpted heads are a touch larger, and wear their helmets above the brow
    b.warp = (v) => { v.y += THREE.MathUtils.smoothstep(v.y, 1.5, 1.66) * HELMET_LIFT; return headScale(v); };
    if (spec.helmet !== 'none') buildHelmet(b, spec, hair, hi);
    b.warp = null;
  } else buildHead(b, spec, skin, hair, hi);
  if (!spec.bareWeapon) buildWeapon(b, spec.weapon, hi, look?.club);
  const shape = look?.shield ?? SHIELD_OF[culture];
  if (spec.shield && !spec.bareShield) buildShield(b, shape, hi);
  else if (look?.shield && look.shieldOnBack) {
    b.place = { at: new THREE.Matrix4().makeTranslation(0, 1.2, -0.27).multiply(new THREE.Matrix4().makeRotationY(Math.PI)).multiply(new THREE.Matrix4().makeTranslation(-0.26, -0.98, -0.1)), bone: HB.chest };
    buildShield(b, shape, hi);
    b.place = null;
  }
  // Undrawn weapons: short ones at the right hip, long ones across the back
  (look?.slung ?? []).slice(0, 3).forEach((kind, n) => {
    const long = holdClassOf(kind) !== 'one' && kind !== 'throwing_axe' && kind !== 'throwing_knife';
    const grip = new THREE.Matrix4().makeTranslation(kind === 'bow' ? -0.22 : 0.22, -0.81, 0);
    const pose = long
      ? new THREE.Matrix4().makeRotationZ(0.5 - n * 0.35).setPosition(0.02 - n * 0.05, 1.18, -0.19 - n * 0.035)
      : new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-2.75, 0.2, -0.1)).setPosition(-0.19, 1.0, 0.03 - n * 0.09);
    b.place = { at: pose.multiply(grip), bone: long ? HB.chest : HB.hips };
    if (kind === 'lance') buildWeapon(b, 'spear', hi);
    else buildWeapon(b, kind, hi);
    b.place = null;
  });
  if (spec.weapon === 'bow' || look?.slung.includes('bow')) {
    b.rod([-0.1, 1.04, -0.19], [0.1, 1.44, -0.2], 0.042, 0.052, q(9, 5), S.leather, HB.chest);
    for (let i = 0; i < q(5, 2); i++) b.rod([0.09 + (i % 3) * 0.018, 1.42, -0.215 + (i % 2) * 0.03], [0.13 + (i % 3) * 0.02, 1.53, -0.22 + (i % 2) * 0.03], 0.011, 0.012, 4, S.string, HB.chest);
  }
  return b.build();
}

/** Held gear alone, centred on its bone, for GLB soldiers that bring no weapon of their own. */
export function buildGearGeometry(part: 'weapon' | 'bow' | 'shield', spec: HumanSpec): THREE.BufferGeometry {
  const b = new Builder();
  if (part === 'shield') buildShield(b, spec.look?.shield ?? SHIELD_OF[spec.culture], spec.lod === 0);
  else buildWeapon(b, spec.weapon, spec.lod === 0, spec.look?.club);
  const g = b.build();
  const at = HUMAN[HB[part]].at;
  g.translate(-at[0], -at[1], -at[2]);
  return g;
}

export const gauss = (x: number, y: number, sx: number, sy: number): number => Math.exp(-((x * x) / (sx * sx) + (y * y) / (sy * sy)));

function buildHead(b: Builder, spec: HumanSpec, skin: Surface, hair: Surface, hi: boolean): void {
  const q = (h: number, l: number): number => (hi ? h : l);
  const cy = 1.7;
  const H = HB.head;
  b.loft([{ c: [0, 1.46, -0.012], rx: 0.062, rz: 0.066 }, { c: [0, 1.54, -0.004], rx: 0.053, rz: 0.057 }, { c: [0, 1.62, 0.004], rx: 0.053, rz: 0.06 }], q(12, 7), { surf: skin, weights: joint(1.55, 0.05, HB.head, HB.neck) }, 'none');

  // Skull sculpted from an ellipsoid; columns crowd towards the face so features stay sharp
  const rows = q(26, 9);
  const cols = q(33, 11);
  const beardHex = hair.color;
  b.grid(
    rows, cols,
    (i, j) => {
      const th = (i / (rows - 1)) * Math.PI;
      const uu = (j / (cols - 1)) * 2 - 1;
      const ph = Math.PI * Math.sign(uu) * Math.pow(Math.abs(uu), hi ? 1.55 : 1.15);
      const y = Math.cos(th) * 0.118;
      let rx = 0.078;
      let rz = 0.094;
      if (y < 0) {
        const k = Math.pow(-y / 0.118, 1.5);
        rx *= 1 - 0.2 * k;
        rz *= 1 - 0.1 * k;
      }
      const s = Math.pow(Math.sin(th), 0.82);
      let x = Math.sin(ph) * s * rx;
      let z = Math.cos(ph) * s * rz;
      if (z > 0) {
        const w = THREE.MathUtils.smoothstep(z, 0.02, 0.06);
        let d = 0;
        d += gauss(x, y + 0.022, 0.0125, 0.02) * 0.026; // nose tip
        d += gauss(x, y - 0.004, 0.0085, 0.024) * 0.013; // bridge
        d -= (gauss(x - 0.032, y - 0.012, 0.016, 0.0115) + gauss(x + 0.032, y - 0.012, 0.016, 0.0115)) * 0.013; // sockets
        d += (gauss(x - 0.03, y - 0.032, 0.022, 0.008) + gauss(x + 0.03, y - 0.032, 0.022, 0.008)) * 0.0065; // brow
        d += (gauss(x - 0.045, y + 0.014, 0.016, 0.015) + gauss(x + 0.045, y + 0.014, 0.016, 0.015)) * 0.006; // cheekbones
        d += gauss(x, y + 0.049, 0.021, 0.006) * 0.007 + gauss(x, y + 0.061, 0.018, 0.006) * 0.007; // lips
        d -= gauss(x, y + 0.055, 0.024, 0.0028) * 0.005; // mouth line
        d += gauss(x, y + 0.088, 0.024, 0.016) * 0.013; // chin
        z += d * w;
        // Jaw corners
        x *= 1 + gauss(Math.abs(x) - 0.055, y + 0.062, 0.02, 0.02) * 0.07;
      }
      return [x, cy + y, z + 0.008];
    },
    {
      surf: skin, wrap: true, weights: only(H),
      paint: (p, _i, _j, c) => {
        const y = p.y - cy;
        const f = THREE.MathUtils.smoothstep(p.z, 0.03, 0.07);
        const shade = 1 - (gauss(p.x - 0.032, y - 0.013, 0.02, 0.014) + gauss(p.x + 0.032, y - 0.013, 0.02, 0.014)) * 0.3 * f;
        const lip = (gauss(p.x, y + 0.05, 0.02, 0.006) + gauss(p.x, y + 0.061, 0.018, 0.006)) * f;
        const line = gauss(p.x, y + 0.0555, 0.022, 0.0026) * f;
        c.multiplyScalar(shade * (1 - line * 0.55));
        c.r *= 1 + lip * 0.08; c.g *= 1 - lip * 0.24; c.b *= 1 - lip * 0.2;
        const flush = (gauss(p.x - 0.045, y + 0.02, 0.02, 0.018) + gauss(p.x + 0.045, y + 0.02, 0.02, 0.018) + gauss(p.x, y + 0.024, 0.012, 0.012)) * f;
        c.g *= 1 - flush * 0.09; c.b *= 1 - flush * 0.09;
        // Eyebrows and stubble are painted, not tinted
        const brow = (gauss(p.x - 0.032, y - 0.031, 0.019, 0.0045) + gauss(p.x + 0.032, y - 0.031, 0.019, 0.0045)) * f;
        const stub = THREE.MathUtils.smoothstep(-y, 0.034, 0.07) * THREE.MathUtils.smoothstep(p.z, -0.01, 0.03) * 0.3 * (1 - lip);
        c.lerp(new THREE.Color(beardHex), Math.min(0.85, brow * 0.85 + stub));
      },
    }
  );
  if (hi) {
    [1, -1].forEach((sd) => {
      const e: V3 = [sd * 0.0315, cy + 0.0105, 0.0805];
      b.ball(e, [0.0125, 0.0105, 0.0115], 13, 16, { ...skin, rough: 0.28 }, H, (p, _i, _j, c) => {
        const r = Math.hypot(p.x - e[0], p.y - e[1]);
        c.setHex(p.z < e[2] ? 0xbfb5a9 : r < 0.0028 ? 0x0a0806 : r < 0.0066 ? [0x5a4026, 0x4a6272, 0x5a6a3a][spec.skin % 3] : 0xbfb5a9);
        if (p.y > e[1] + 0.0036) c.copy(new THREE.Color(skin.color)).multiplyScalar(0.62);
      });
      b.ball([sd * 0.081, cy - 0.006, -0.004], [0.009, 0.026, 0.016], 7, 8, skin, H);
    });
  }

  const beard = spec.beard;
  if (beard >= 1) {
    const len = beard >= 2 ? 0.085 : 0.034;
    const R = q(9, 5);
    const C = q(17, 7);
    b.grid(R, C, (i, j) => {
      const t = i / (R - 1);
      const a = ((j / (C - 1)) * 2 - 1) * 1.5;
      const y = cy - 0.04 - t * (0.075 + len * Math.pow(Math.cos(a * 0.62), 2));
      const clump = Math.sin(j * 2.6 + i) * 0.0028;
      const taper = 1 - Math.pow(t, 2) * (beard >= 2 ? 0.55 : 0.35);
      const lip = gauss(a, t, 0.24, 0.24) * -0.008;
      return [Math.sin(a) * (0.075 * taper + clump), y, Math.cos(a) * (0.092 * (1 - t * 0.1) * Math.max(0.6, taper) + clump) + 0.014 + lip];
    }, { surf: hair, weights: only(H), from: [0, cy - 0.06, 0] });
    if (hi) [1, -1].forEach((sd) => b.rod([sd * 0.003, cy - 0.038, 0.107], [sd * 0.034, cy - 0.052, 0.092], 0.0075, 0.003, 7, hair, H, 0.7));
  }

  buildHelmet(b, spec, hair, hi);
}

/** Lathed skull piece: profile of [height above skull centre, radius]. */
function buildHelmet(b: Builder, spec: HumanSpec, hair: Surface, hi: boolean): void {
  const q = (h: number, l: number): number => (hi ? h : l);
  const cy = 1.7;
  const H = HB.head;
  const seg = q(22, 10);
  const lathe = (prof: [number, number][], surf: Surface, oz = 0, squash = 1.14, cap: 'end' | 'none' = 'none'): void =>
    b.loft(prof.map(([y, r]) => ({ c: [0, cy + y, oz + 0.004] as V3, rx: r, rz: r * squash })), seg, { surf, weights: only(H) }, cap);
  const curtain = (surf: Surface, y0: number, y1: number, r0: number, r1: number, open: number): void => {
    const R = q(6, 3);
    const C = q(17, 8);
    b.grid(R, C, (i, j) => {
      const t = i / (R - 1);
      const a = Math.PI + ((j / (C - 1)) * 2 - 1) * (Math.PI - open);
      const r = THREE.MathUtils.lerp(r0, r1, t * t * 0.6 + t * 0.4);
      return [Math.sin(a) * r, cy + THREE.MathUtils.lerp(y0, y1, t), Math.cos(a) * r * 1.1 + 0.002];
    }, { surf, weights: (p) => [H, HB.chest, THREE.MathUtils.clamp((1.56 - p.y) * 6, 0, 0.7)], from: [0, cy - 0.05, 0] });
  };
  const longHair = (): void => {
    const R = q(12, 6);
    b.grid(R, q(25, 10), (i, j) => {
      const C = q(25, 10) - 1;
      const a = (j / C) * Math.PI * 2;
      const front = Math.max(0, Math.cos(a));
      const t = i / (R - 1);
      const reach = 1.75 - front * 0.92 - (1 - Math.abs(Math.sin(a))) * 0.05;
      const th = t * reach;
      const strand = 1 + (valueNoise(j * 1.9, i * 0.5, 7) - 0.5) * 0.05;
      return [Math.sin(a) * Math.sin(th) * 0.09 * strand, cy + 0.006 + Math.cos(th) * 0.124 * strand - (th > 1.5 ? (th - 1.5) * 0.12 : 0), Math.cos(a) * Math.sin(th) * 0.106 * strand + 0.002];
    }, { surf: hair, wrap: true, weights: only(H), from: [0, cy, 0] });
  };

  switch (spec.helmet) {
    case 'cap':
      // Soft wool cap with a rolled brim
      lathe([[0.02, 0.097], [0.06, 0.099], [0.1, 0.092], [0.135, 0.066], [0.15, 0.03], [0.153, 0.006]], { ...S.darkCloth, color: 0x6b5338 }, 0, 1.13, 'end');
      lathe([[0.004, 0.1], [0.02, 0.107], [0.04, 0.102]], { ...S.darkCloth, color: 0x55412b }, 0, 1.13);
      return;
    case 'coif':
      lathe([[0.012, 0.097], [0.035, 0.098], [0.07, 0.096], [0.11, 0.08], [0.135, 0.048], [0.143, 0.008]], S.quilt, 0, 1.13, 'end');
      curtain(S.quilt, 0.014, -0.17, 0.097, 0.125, 0.8);
      return;
    case 'none':
      longHair();
      return;
    case 'hood': {
      longHair();
      const c = S.tintCloth;
      const R = q(12, 6);
      const C = q(21, 9);
      // Wool hood: open at the face, draped onto the shoulders, pulled back into a point
      b.grid(R, C, (i, j) => {
        const t = i / (R - 1);
        const a = Math.PI + ((j / (C - 1)) * 2 - 1) * (Math.PI - 0.62 * THREE.MathUtils.smoothstep(t, 0.12, 0.4));
        const y = t < 0.5 ? Math.cos(t * Math.PI) * 0.135 + 0.01 : 0.01 - (t - 0.5) * 0.4;
        const r = t < 0.5 ? Math.sin(t * Math.PI) * 0.102 : 0.102 + Math.pow((t - 0.5) * 2, 2) * 0.075;
        const peak = Math.max(0, 0.32 - t) * 0.22;
        return [Math.sin(a) * r, cy + y + peak * 0.3, Math.cos(a) * r * 1.12 - peak - 0.004];
      }, { surf: c, weights: (p) => [H, HB.chest, THREE.MathUtils.clamp((1.6 - p.y) * 5, 0, 0.85)], from: [0, cy - 0.04, 0] });
      return;
    }
    case 'turban': {
      lathe([[0.03, 0.098], [0.09, 0.09], [0.15, 0.06], [0.2, 0.022], [0.23, 0.006]], S.steel, 0, 1.12, 'end');
      for (let w = 0; w < 3; w++) {
        const R = 9;
        const tilt = (w - 1) * 0.16;
        b.grid(q(R, 6), seg + 1, (i, j) => {
          const t = (i / (q(R, 6) - 1)) * Math.PI * 2;
          const a = (j / seg) * Math.PI * 2;
          const r = 0.094 + w * 0.003 + Math.cos(t) * 0.024;
          return [Math.sin(a) * r, cy + 0.042 + w * 0.02 + Math.sin(t) * 0.022 + Math.sin(a + w) * tilt * 0.06, Math.cos(a) * r * 1.12];
        }, { surf: w === 1 ? S.linen : S.tintCloth, wrap: true, weights: only(H), from: [0, cy + 0.05, 0] });
      }
      curtain(S.mail, 0.02, -0.17, 0.096, 0.13, 0.75);
      return;
    }
    case 'great': {
      lathe([[-0.135, 0.108], [-0.06, 0.114], [0.03, 0.116], [0.09, 0.108], [0.125, 0.09], [0.135, 0.05]], S.steel, 0.004, 1.1, 'end');
      b.box([0, cy + 0.018, 0.13], [0.19, 0.012, 0.012], { ...S.darkSteel, color: 0x08080a, metal: 0, rough: 1 }, H);
      b.box([0, cy - 0.045, 0.133], [0.018, 0.17, 0.012], S.brass, H);
      b.box([0, cy + 0.04, 0.131], [0.18, 0.018, 0.012], S.brass, H);
      if (hi) for (let i = 0; i < 8; i++) b.ball([(i % 2 ? 1 : -1) * (0.03 + (i >> 2) * 0.022), cy - 0.05 - ((i >> 1) % 2) * 0.03, 0.128], [0.005, 0.005, 0.004], 4, 6, { ...S.darkSteel, color: 0x08080a, metal: 0 }, H);
      curtain(S.mail, -0.1, -0.2, 0.106, 0.15, 0.4);
      return;
    }
    default: {
      const tall = spec.helmet === 'conical';
      const shell = spec.tier >= 5 ? S.brass : S.steel;
      if (tall) lathe([[0.018, 0.099], [0.07, 0.096], [0.13, 0.076], [0.19, 0.042], [0.235, 0.014], [0.27, 0.007]], shell, 0, 1.12, 'end');
      else lathe([[0.018, 0.099], [0.055, 0.099], [0.095, 0.088], [0.125, 0.064], [0.142, 0.032], [0.147, 0.008]], shell, 0, 1.13, 'end');
      lathe([[0.005, 0.101], [0.018, 0.105], [0.034, 0.102]], S.brass, 0, 1.13);
      if (spec.helmet === 'spangen' && hi) {
        // Riveted bands over the crown
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI;
          b.grid(13, 3, (i, j) => {
            const t = (i / 12) * 2 - 1;
            const h = Math.sqrt(Math.max(0, 1 - t * t));
            const r = t * 0.102;
            const w = (j - 1) * 0.009;
            return [Math.sin(a) * r + Math.cos(a) * w, cy + 0.03 + h * 0.121, Math.cos(a) * r * 1.13 - Math.sin(a) * w + 0.004];
          }, { surf: S.brass, weights: only(H), from: [0, cy, 0] });
        }
      }
      if (spec.helmet === 'nasal' || spec.helmet === 'spangen') b.box([0, cy - 0.012, 0.121], [0.018, 0.082, 0.01], shell, H, new THREE.Euler(-0.1, 0, 0));
      if (spec.culture === 'skarheim') {
        // Spectacle guard
        [1, -1].forEach((sd) => {
          b.grid(q(7, 4), q(13, 8), (i, j) => {
            const t = (i / (q(7, 4) - 1)) * Math.PI * 2;
            const a = (j / (q(13, 8) - 1)) * Math.PI * 2;
            const r = 0.024 + Math.cos(t) * 0.0055;
            return [sd * 0.033 + Math.sin(a) * r, cy + 0.008 + Math.cos(a) * r * 0.9, 0.112 - Math.abs(sd * 0.033 + Math.sin(a) * r) * 0.35 + Math.sin(t) * 0.0055];
          }, { surf: shell, wrap: true, weights: only(H), from: [sd * 0.033, cy + 0.008, 0.1] });
        });
      }
      if (spec.helmet === 'winged') {
        // Imperial crest: a horsehair fan in the commander's colour on a brass holder
        b.grid(q(5, 3), q(19, 9), (i, j) => {
          const a = -1.25 + (j / (q(19, 9) - 1)) * 2.9;
          const t = i / (q(5, 3) - 1);
          const r = 0.142 + t * (0.085 + Math.sin(j * 1.7) * 0.004);
          return [Math.sin(t * 9 + j) * 0.006, cy + 0.02 + Math.cos(a) * r, -Math.sin(a) * r * 1.02 + 0.004];
        }, { surf: { ...S.tintCloth, layer: LAYER.hair, density: 9 }, weights: only(H), from: [1, cy, 0], wave: (i) => i * 0.002 });
        if (hi) b.box([0, cy + 0.155, 0], [0.018, 0.022, 0.14], S.brass, H);
        [1, -1].forEach((sd) => {
          // Cheek guards
          b.grid(q(6, 3), q(5, 3), (i, j) => {
            const t = i / (q(6, 3) - 1);
            const a = sd * (0.62 + (j / (q(5, 3) - 1)) * 0.85 * (1 - t * 0.35));
            return [Math.sin(a) * (0.094 - t * 0.006), cy + 0.012 - t * 0.1, Math.cos(a) * 0.104 + 0.006];
          }, { surf: shell, weights: only(H), from: [0, cy - 0.04, 0] });
        });
      }
      if (tall || spec.tier >= 3) curtain(S.mail, 0.012, -0.19, 0.1, 0.148, spec.helmet === 'winged' ? 1.2 : 0.62);
      else longHair();
      if (spec.culture === 'khorgan' && hi) b.rod([0, cy + 0.14, 0], [0, cy + 0.25, -0.05], 0.012, 0.03, 8, { ...S.fur, color: 0x2a1e18 }, H);
    }
  }
}

/** Held gear is modelled around its bone's bind position, pointing +Y with the edge on +X. */
function buildWeapon(b: Builder, kind: WeaponKind, hi: boolean, club = false): void {
  const q = (h: number, l: number): number => (hi ? h : l);
  const W = HB.weapon;
  const at = (x: number, y: number, z = 0): V3 => [-0.22 + x, 0.81 + y, z];
  const blade = (y0: number, y1: number, w: number, t: number): void => {
    // Diamond section with a fuller-like taper; four facets give the edge its hard glint
    const secs = [0, 0.75, 0.93, 1];
    const half: [number, number][] = [[1, 1], [0.84, 0.8], [0.6, 0.6], [0.02, 0.1]];
    ([[1, 1], [1, -1], [-1, 1], [-1, -1]] as const).forEach(([sx, sz]) =>
      b.grid(4, 2, (i, j) => at(j ? 0 : sx * half[i][0] * w, y0 + (y1 - y0) * secs[i], j ? sz * half[i][1] * t : 0), { surf: S.blade, weights: only(W), from: at(0, (y0 + y1) / 2) })
    );
  };
  const axeHead = (y: number, k: number): void => {
    [1, -1].forEach((sz) =>
      b.grid(5, 5, (i, j) => {
        const t = j / 4;
        const v = (i / 4) * 2 - 1;
        const spread = 0.035 + Math.pow(t, 1.7) * 0.085;
        return at((0.012 + t * 0.13 - Math.abs(v) * t * t * 0.03) * k, y + v * spread * k + t * 0.012, sz * (0.017 - t * 0.0165) * k);
      }, { surf: S.blade, weights: only(W), from: at(0.05, y, -sz) })
    );
    b.rod(at(0, y - 0.035 * k), at(0, y + 0.035 * k), 0.022 * k, 0.022 * k, 8, S.darkSteel, W);
  };
  switch (kind) {
    case 'bow': {
      // Recurve limbs ride the bow bone; the string's middle rides the nock
      const B = HB.bow;
      const c: V3 = [0.22, 0.81, 0];
      const rows = q(23, 11);
      const spine = (t: number): V3 => {
        const y = t * 0.62;
        return [c[0], c[1] + y, 0.045 - 0.225 * Math.pow(Math.abs(t), 1.8) + 0.07 * Math.pow(Math.abs(t), 7)];
      };
      const rings: Ring[] = [];
      for (let i = 0; i < rows; i++) {
        const t = (i / (rows - 1)) * 2 - 1;
        const th = 0.017 * (1 - Math.abs(t) * 0.55);
        rings.push({ c: spine(t), rx: th * 1.05, rz: th * 0.75 });
      }
      b.loft(rings, q(8, 5), { surf: S.wood, weights: only(B) });
      b.rod([c[0], c[1] - 0.06, 0.045], [c[0], c[1] + 0.06, 0.045], 0.021, 0.021, q(8, 5), S.leather, B);
      const tip = spine(1);
      const nock: V3 = [c[0], c[1], -0.17];
      [1, -1].forEach((sd) => {
        const e: V3 = [c[0], c[1] + sd * 0.61, tip[2]];
        b.grid(2, 5, (i, j) => {
          const a = (j / 4) * Math.PI * 2;
          const p = i ? nock : e;
          return [p[0] + Math.sin(a) * 0.0028, p[1], p[2] + Math.cos(a) * 0.0028];
        }, { surf: S.string, wrap: true, weights: (_p, i) => (i ? [HB.nock, HB.nock, 0] : [B, B, 0]) });
      });
      if (b.place) return;
      // Nocked arrow: its bone is scaled to nothing except while an arrow is on the string
      b.rod(nock, [nock[0], nock[1], nock[2] + 0.72], 0.0045, 0.0045, 5, S.string, HB.arrow);
      b.rod([nock[0], nock[1], nock[2] + 0.72], [nock[0], nock[1], nock[2] + 0.78], 0.009, 0.001, 4, S.darkSteel, HB.arrow);
      return;
    }
    case 'crossbow': {
      b.rod(at(0, -0.22), at(0, 0.44), 0.03, 0.02, 6, S.wood, W, 0.8);
      const R = q(11, 7);
      b.loft(Array.from({ length: R }, (_, i) => {
        const t = (i / (R - 1)) * 2 - 1;
        return { c: at(t * 0.34, 0.4 - t * t * 0.13), rx: 0.016 * (1.2 - Math.abs(t) * 0.6), rz: 0.013, u: [0, 1, 0] as V3, v: [0, 0, 1] as V3 };
      }), 7, { surf: S.steel, weights: only(W) });
      [1, -1].forEach((sd) => b.rod(at(sd * 0.33, 0.275, -0.018), at(0, 0.1, -0.026), 0.0032, 0.0032, 4, S.string, W));
      b.rod(at(0, 0.1, -0.03), at(0, 0.5, -0.03), 0.006, 0.006, 5, S.string, W);
      return;
    }
    case 'spear': case 'lance': case 'polearm_2h': case 'javelin': {
      const len = kind === 'lance' ? 2.9 : kind === 'polearm_2h' ? 2.2 : kind === 'javelin' ? 1.25 : 2.05;
      const lo = kind === 'lance' ? -0.62 : -len * 0.38;
      const top = lo + len;
      b.rod(at(0, lo), at(0, top), kind === 'lance' ? 0.024 : 0.0155, 0.0135, q(8, 5), S.wood, W);
      const hd = kind === 'javelin' ? 0.16 : 0.27;
      b.rod(at(0, top - 0.05), at(0, top + 0.05), 0.019, 0.013, q(8, 5), S.steel, W);
      blade(top + 0.03, top + 0.03 + hd, 0.027, 0.008);
      if (kind === 'polearm_2h') {
        axeHead(top - 0.1, 1.5);
        b.rod(at(-0.13, top - 0.12), at(0, top - 0.08), 0.004, 0.016, 5, S.steel, W);
      }
      if (kind === 'lance') {
        // Pennon in the bearer's colours
        b.grid(4, 9, (i, j) => at(-(j / 8) * 0.5, top - 0.16 - (i / 3) * 0.2 * (1 - (j / 8) * 0.55) - (j / 8) * 0.05), { surf: S.tintCloth, weights: only(W), from: at(0, top, -1), wave: (_i, j) => (j / 8) * 0.05 });
      }
      return;
    }
    case 'axe_1h': case 'axe_2h': case 'throwing_axe': {
      const len = kind === 'axe_2h' ? 1.32 : kind === 'axe_1h' ? 0.72 : 0.42;
      b.rod(at(0, -len * 0.24), at(0, len * 0.76), 0.0165, 0.014, q(8, 5), S.wood, W);
      axeHead(len * 0.68, kind === 'axe_2h' ? 1.5 : 1.08);
      return;
    }
    case 'mace_1h': case 'mace_2h': {
      if (club) {
        b.rod(at(0, -0.13), at(0, 0.3), 0.0165, 0.024, q(9, 6), S.wood, W);
        b.rod(at(0, 0.3), at(0.008, 0.56), 0.024, 0.037, q(9, 6), S.wood, W);
        b.ball(at(0.008, 0.56), [0.037, 0.026, 0.037], q(8, 5), q(10, 6), S.wood, W);
        b.rod(at(0, -0.12), at(0, 0.06), 0.02, 0.02, q(8, 5), S.darkLeather, W);
        return;
      }
      const len = kind === 'mace_2h' ? 1.1 : 0.66;
      b.rod(at(0, -len * 0.22), at(0, len * 0.76), 0.0155, 0.0135, q(8, 5), kind === 'mace_2h' ? S.wood : S.darkSteel, W);
      const y = len * 0.78;
      b.ball(at(0, y), [0.03, 0.05, 0.03], 6, 8, S.steel, W);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        b.box(at(Math.cos(a) * 0.036, y, Math.sin(a) * 0.036), [0.042, 0.086, 0.007], S.steel, W, new THREE.Euler(0, -a, 0));
      }
      return;
    }
    case 'sling': case 'stones':
      b.ball(at(0, 0, 0.01), [0.036, 0.03, 0.034], 6, 8, { ...S.wood, color: 0x8a8478, layer: LAYER.plain }, W);
      return;
    case 'shield':
      return;
    default: {
      const len = kind === 'sword_2h' ? 1.12 : kind === 'sword_bastard' ? 0.98 : kind === 'dagger' || kind === 'throwing_knife' ? 0.28 : 0.8;
      const grip = kind === 'sword_2h' ? 0.3 : kind === 'sword_bastard' ? 0.22 : 0.13;
      b.rod(at(0, 0.055 - grip), at(0, 0.055), 0.0145, 0.016, q(8, 5), S.darkLeather, W);
      b.ball(at(0, 0.04 - grip), [0.025, 0.021, 0.016], q(7, 5), q(10, 6), S.brass, W);
      b.box(at(0, 0.064), [kind === 'dagger' ? 0.09 : 0.19, 0.02, 0.024], S.brass, W);
      blade(0.07, 0.07 + len, kind === 'sword_2h' ? 0.03 : 0.0255, 0.0062);
    }
  }
}

/** Faction-coloured face on oak planks, brass boss and rim. Local +Z faces outward. */
const SHIELD_OF: Record<CultureId, ShieldShape> = { aurelia: 'tower', brevand: 'heater', qazari: 'round', gaeloc: 'round', volgrad: 'kite', khorgan: 'round', skarheim: 'broad' };

function buildShield(b: Builder, shape: ShieldShape, hi: boolean): void {
  const q = (h: number, l: number): number => (hi ? h : l);
  const B = HB.shield;
  const c: V3 = [0.26, 0.98, 0.1]; // held clear of the fist on its straps
  const round = shape === 'round' || shape === 'broad' || shape === 'plank';
  const worn = shape === 'plank';
  const R = round ? (shape === 'broad' ? 0.42 : worn ? 0.29 : 0.33) : 0;
  const rows = q(9, 5);
  const cols = q(25, 13);
  const outline = (a: number): [number, number] => {
    if (round) return [Math.sin(a) * R, Math.cos(a) * R];
    const s = Math.sin(a);
    const k = Math.cos(a);
    if (shape === 'heater') return k > 0 ? [Math.sign(s) * Math.min(0.27, Math.abs(s) * 0.36), Math.min(0.2, k * 0.36) + 0.06] : [s * 0.27 * Math.pow(1 - Math.abs(k), 0.2), k * 0.42 + 0.06];
    if (shape === 'tower' || shape === 'pavise') {
      // Tall imperial oval-rectangle
      const p = 4.5;
      const r = Math.pow(Math.pow(Math.abs(s) / 0.29, p) + Math.pow(Math.abs(k) / 0.46, p), -1 / p);
      return [s * r, k * r];
    }
    // Kite: round shoulders, long point
    return k > 0 ? [s * 0.27, k * 0.27 + 0.1] : [s * 0.27 * Math.pow(1 - Math.abs(k), 0.12), k * 0.62 + 0.1];
  };
  const dome = (x: number, y: number): number => (round ? 0.055 * (1 - (x * x + y * y) / (R * R)) : 0.075 * (1 - Math.pow(x / 0.29, 2)));
  const face = (z: number, surf: Surface, towards: number): void =>
    b.grid(rows, cols, (i, j) => {
      const [ox, oy] = outline((j / (cols - 1)) * Math.PI * 2);
      const t = i / (rows - 1);
      const x = ox * t;
      const y = oy * t;
      return [c[0] + x, c[1] + y, c[2] + dome(x, y) + z];
    }, {
      surf, wrap: true, weights: only(B), from: [c[0], c[1], c[2] - towards],
      // Quartered field: alternate sectors go to the trim colour through a darker paint
      paint: (_p, i, j, col) => {
        if (surf.tint && !round && Math.abs(j / (cols - 1) - 0.5) < 0.02) col.multiplyScalar(0.8);
        if (surf.tint && round && Math.floor((j / (cols - 1)) * 8) % 2 === 0 && i > rows * 0.32) col.multiplyScalar(0.55);
      },
    });
  face(0, worn ? { ...S.wood, color: 0x7a5c3c } : { slot: 1, color: 0xffffff, rough: 0.8, metal: 0, layer: LAYER.wood, tint: 1, density: 1.6 }, 1);
  face(-0.014, S.wood, -1);
  // Rim
  b.grid(q(6, 4), cols, (i, j) => {
    const [ox, oy] = outline((j / (cols - 1)) * Math.PI * 2);
    const t = (i / (q(6, 4) - 1)) * Math.PI * 2;
    const l = Math.hypot(ox, oy) || 1;
    return [c[0] + ox * (1 + (Math.cos(t) * 0.012) / l), c[1] + oy * (1 + (Math.cos(t) * 0.012) / l), c[2] + dome(ox, oy) - 0.007 + Math.sin(t) * 0.014];
  }, { surf: worn ? S.darkLeather : shape === 'broad' ? S.leather : S.brass, wrap: true, weights: only(B), from: [c[0], c[1], c[2] - 0.007] });
  const bossY = round || shape === 'tower' || shape === 'pavise' ? 0 : 0.1;
  b.ball([c[0], c[1] + bossY, c[2] + (round ? 0.05 : 0.07)], [0.068, 0.068, 0.045], q(8, 5), q(14, 8), worn ? S.darkSteel : S.steel, B);
  if (!round && hi) {
    // Raised emblem cross-straps in the trim colour
    b.box([c[0], c[1] + bossY - 0.02, c[2] + 0.078], [0.022, 0.6, 0.008], S.tintTrim, B);
    b.box([c[0], c[1] + bossY, c[2] + 0.062], [0.4, 0.022, 0.03], S.tintTrim, B);
  }
}

export interface HorseSpec {
  coat: number;
  barded: boolean;
  /** Named breeds bring their own coat and build. */
  breed?: 'mule' | 'rouncy' | 'steppe' | 'destrier';
  /** Bare back, plain saddle, or full trapper. */
  tack?: 'none' | 'saddle' | 'barding';
  lod: 0 | 1;
}

export function buildHorseGeometry(spec: HorseSpec): THREE.BufferGeometry {
  const b = new Builder();
  const hi = spec.lod === 0;
  const q = (h: number, l: number): number => (hi ? h : l);
  const coatHex = spec.breed ? { mule: 0x6b6056, rouncy: 0x7a5232, steppe: 0xb08a58, destrier: 0x241f1d }[spec.breed] : HORSE_COATS[Math.abs(spec.coat) % HORSE_COATS.length];
  const bulk = spec.breed === 'mule' ? 0.9 : spec.breed === 'steppe' ? 0.94 : spec.breed === 'destrier' ? 1.12 : 1;
  const coat: Surface = { slot: 0, color: coatHex, rough: 0.62, metal: 0, layer: LAYER.plain, density: 3 };
  const grey = coatHex === 0x9a9084;
  const mane: Surface = { slot: 0, color: grey ? 0x5a5650 : 0x17110d, rough: 0.92, metal: 0, layer: LAYER.hair, density: 5 };
  const dark = new THREE.Color(coatHex).multiplyScalar(0.42);
  const Zp: Pick<Ring, 'u' | 'v'> = { u: [1, 0, 0], v: [0, 1, 0] };
  const B = QB.body;

  // Belly and flanks lighter, topline darker
  const paintBody = (p: THREE.Vector3, _i: number, _j: number, c: THREE.Color): void => {
    c.multiplyScalar(0.88 + 0.24 * THREE.MathUtils.smoothstep(1.35 - p.y, -0.1, 0.5));
  };
  b.loft(
    [
      { c: [0, 1.2, 0.8], rx: 0.1 * bulk, rz: 0.14 * (0.5 + bulk * 0.5), ...Zp },
      { c: [0, 1.17, 0.72], rx: 0.17 * bulk, rz: 0.22 * (0.5 + bulk * 0.5), ...Zp },
      { c: [0, 1.14, 0.58], rx: 0.215 * bulk, rz: 0.29 * (0.5 + bulk * 0.5), ...Zp },
      { c: [0, 1.13, 0.4], rx: 0.235 * bulk, rz: 0.325 * (0.5 + bulk * 0.5), ...Zp },
      { c: [0, 1.1, 0.16], rx: 0.255 * bulk, rz: 0.315 * (0.5 + bulk * 0.5), ...Zp },
      { c: [0, 1.1, -0.1], rx: 0.262 * bulk, rz: 0.305 * (0.5 + bulk * 0.5), ...Zp },
      { c: [0, 1.13, -0.34], rx: 0.25 * bulk, rz: 0.29 * (0.5 + bulk * 0.5), ...Zp },
      { c: [0, 1.16, -0.54], rx: 0.243 * bulk, rz: 0.29 * (0.5 + bulk * 0.5), ...Zp },
      { c: [0, 1.17, -0.7], rx: 0.2 * bulk, rz: 0.24 * (0.5 + bulk * 0.5), ...Zp },
      { c: [0, 1.17, -0.8], rx: 0.11 * bulk, rz: 0.15 * (0.5 + bulk * 0.5), ...Zp },
    ],
    q(20, 10), { surf: coat, weights: only(B), paint: paintBody }
  );

  // Neck: deep at the shoulder, arched crest
  const nAxis = new THREE.Vector3(0, 0.8, 0.6).normalize();
  const across: V3 = [0, nAxis.z, -nAxis.y];
  const N: Pick<Ring, 'u' | 'v'> = { u: [1, 0, 0], v: across };
  const neckW = (p: THREE.Vector3): Weights => {
    const t = (p.y - 1.14) / 0.8;
    if (t < 0.3) return [B, QB.neck1, THREE.MathUtils.smoothstep(t, 0.0, 0.3)];
    if (t < 0.72) return [QB.neck1, QB.neck2, THREE.MathUtils.smoothstep(t, 0.42, 0.72)];
    return [QB.neck2, QB.head, THREE.MathUtils.smoothstep(t, 0.82, 1.02) * 0.8];
  };
  b.loft(
    [
      { c: [0, 1.16, 0.5], rx: 0.17, rz: 0.27, ...N },
      { c: [0, 1.32, 0.63], rx: 0.135, rz: 0.225, ...N },
      { c: [0, 1.48, 0.745], rx: 0.105, rz: 0.18, ...N },
      { c: [0, 1.64, 0.845], rx: 0.086, rz: 0.15, ...N },
      { c: [0, 1.79, 0.93], rx: 0.078, rz: 0.13, ...N },
      { c: [0, 1.89, 0.985], rx: 0.068, rz: 0.105, ...N },
    ],
    q(16, 8), { surf: coat, weights: neckW, paint: paintBody }
  );

  // Head: skull, tapering cheek, muzzle
  const h = new THREE.Vector3(0, -0.66, 0.75).normalize();
  const F: Pick<Ring, 'u' | 'v'> = { u: [1, 0, 0], v: [0, h.z, -h.y] };
  const along = (d: number, off = 0): V3 => [0, 1.9 + h.y * d + h.z * off, 1.0 + h.z * d - h.y * off];
  b.loft(
    [
      { c: along(-0.06, -0.02), rx: 0.06, rz: 0.075, ...F },
      { c: along(0.02, -0.02), rx: 0.083, rz: 0.112, ...F },
      { c: along(0.12, -0.03), rx: 0.084, rz: 0.118, ...F },
      { c: along(0.24, -0.015), rx: 0.062, rz: 0.085, ...F },
      { c: along(0.36, 0), rx: 0.05, rz: 0.062, ...F },
      { c: along(0.45, 0), rx: 0.054, rz: 0.06, ...F },
      { c: along(0.51, 0.002), rx: 0.044, rz: 0.044, ...F },
    ],
    q(16, 8),
    {
      surf: coat, weights: only(QB.head),
      paint: (p, _i, _j, c) => {
        const d = (p.y - 1.9) * h.y + (p.z - 1.0) * h.z;
        c.lerp(dark, THREE.MathUtils.smoothstep(d, 0.32, 0.5) * 0.85);
        // White blaze on some coats
        const front = (p.y - 1.9) * h.z - (p.z - 1.0) * h.y;
        if (spec.coat % 2 === 0 && Math.abs(p.x) < 0.022 && front > 0.03 && d > 0.04) c.setHex(0xd8d0c4);
      },
    }
  );
  [1, -1].forEach((sd) => {
    b.rod([sd * 0.046, 1.95, 0.945], spec.breed === 'mule' ? [sd * 0.1, 2.2, 0.93] : [sd * 0.064, 2.075, 0.955], spec.breed === 'mule' ? 0.032 : 0.027, 0.006, q(7, 4), coat, QB.head, 0.6);
    if (hi) {
      const e = along(0.1, 0.035);
      b.ball([sd * 0.078, e[1], e[2]], [0.012, 0.018, 0.019], 7, 9, { ...coat, color: 0x0c0806, rough: 0.16 }, QB.head);
      const n = along(0.47, 0.018);
      b.ball([sd * 0.043, n[1], n[2]], [0.008, 0.015, 0.012], 5, 7, { ...coat, color: 0x120c0a }, QB.head);
    }
    // Bridle
    const c1 = along(0.02, 0.05);
    const c2 = along(0.34, 0.0);
    b.rod([sd * 0.084, c1[1], c1[2]], [sd * 0.058, c2[1], c2[2]], 0.008, 0.008, 4, S.darkLeather, QB.head);
    // Reins, sagging from bit to saddle bow
    const bit = along(0.38, -0.03);
    const R = q(8, 5);
    b.loft(Array.from({ length: R }, (_, i) => {
      const t = i / (R - 1);
      return {
        c: [sd * THREE.MathUtils.lerp(0.06, 0.09, Math.sin(t * Math.PI) * 1.8 * 0.5 + t * 0.5), THREE.MathUtils.lerp(bit[1], 1.55, t) - Math.sin(t * Math.PI) * 0.09, THREE.MathUtils.lerp(bit[2], 0.24, t)] as V3,
        rx: 0.006, rz: 0.01, ...Zp,
      };
    }), 4, { surf: S.darkLeather, weights: (_p, i) => { const t = i / R; return t < 0.35 ? [QB.head, QB.neck2, t * 2] : [QB.neck1, B, THREE.MathUtils.smoothstep(t, 0.35, 0.9)]; } });
  });
  b.loft([{ c: along(0.32), rx: 0.063, rz: 0.077, ...F }, { c: along(0.35), rx: 0.061, rz: 0.074, ...F }], q(12, 7), { surf: S.darkLeather, weights: only(QB.head) }, 'none');

  // Mane falls to one side, forelock between the ears
  const mR = q(14, 7);
  b.grid(mR, q(6, 3), (i, j) => {
    const t = i / (mR - 1);
    const u = j / (q(6, 3) - 1);
    const y = 1.36 + t * 0.64;
    const z = 0.47 + t * 0.47;
    const hang = 0.24 * (0.75 + 0.25 * Math.sin(i * 2.3));
    return [0.015 + Math.sin(u * 1.4) * (0.11 - t * 0.03), y + 0.035 - u * hang * 0.95 + (1 - u) * 0.03, z - 0.045 + u * 0.05];
  }, { surf: mane, weights: neckW, from: [-0.4, 1.6, 0.75], wave: (_i, j) => (j / 6) * 0.03 });
  b.rod([0, 1.985, 0.955], [0, 1.86, 1.09], 0.026, 0.006, q(6, 4), mane, QB.head);
  // Tail
  const tR = q(9, 5);
  b.loft(Array.from({ length: tR }, (_, i) => {
    const t = i / (tR - 1);
    return { c: [0, 1.33 - t * 0.82, -0.77 - Math.sin(t * 2.2) * 0.13] as V3, rx: 0.026 + Math.sin(Math.min(1, t * 1.25) * Math.PI) * 0.055, rz: 0.03 + Math.sin(Math.min(1, t * 1.2) * Math.PI) * 0.05 };
  }), q(10, 6), { surf: mane, weights: joint(0.96, 0.2, QB.tail1, QB.tail2), wave: (i) => (i / tR) * 0.03 });

  // Legs
  const leg = (sd: number, front: boolean): void => {
    const n = `${front ? 'F' : 'B'}${sd > 0 ? 'L' : 'R'}`;
    const U = QB[`upper${n}`];
    const L = QB[`lower${n}`];
    const H = QB[`hoof${n}`];
    const x = sd * (front ? 0.15 : 0.16);
    const sock = !front || spec.coat % 3 === 0;
    const paint = (p: THREE.Vector3, _i: number, _j: number, c: THREE.Color): void => {
      if (p.y < 0.36) c.lerp(sock ? new THREE.Color(0xcfc6b8) : dark, THREE.MathUtils.smoothstep(0.36 - p.y, 0, 0.1) * 0.9);
    };
    const rings: Ring[] = front
      ? [
          { c: [sd * 0.13, 1.14, 0.45], rx: 0.09, rz: 0.15 }, { c: [x, 0.98, 0.45], rx: 0.085, rz: 0.12 }, { c: [x, 0.8, 0.46], rx: 0.064, rz: 0.083 },
          { c: [x, 0.62, 0.468], rx: 0.046, rz: 0.054 }, { c: [x, 0.54, 0.472], rx: 0.047, rz: 0.053 }, { c: [x, 0.47, 0.468], rx: 0.036, rz: 0.042 },
          { c: [x, 0.3, 0.462], rx: 0.028, rz: 0.035 }, { c: [x, 0.17, 0.46], rx: 0.035, rz: 0.04 }, { c: [x, 0.1, 0.475], rx: 0.03, rz: 0.034 },
        ]
      : [
          { c: [sd * 0.13, 1.2, -0.5], rx: 0.115, rz: 0.2 }, { c: [x, 1.02, -0.5], rx: 0.11, rz: 0.185 }, { c: [x, 0.84, -0.52], rx: 0.082, rz: 0.13 },
          { c: [x, 0.68, -0.57], rx: 0.053, rz: 0.075 }, { c: [x, 0.57, -0.605], rx: 0.045, rz: 0.062 }, { c: [x, 0.47, -0.603], rx: 0.037, rz: 0.046 },
          { c: [x, 0.3, -0.59], rx: 0.03, rz: 0.037 }, { c: [x, 0.17, -0.58], rx: 0.036, rz: 0.042 }, { c: [x, 0.1, -0.565], rx: 0.031, rz: 0.035 },
        ];
    b.loft(rings, q(11, 6), {
      surf: coat, paint,
      weights: (p) => {
        if (p.y > (front ? 0.98 : 1.0)) return [U, B, THREE.MathUtils.smoothstep(p.y, front ? 0.96 : 0.98, 1.2)];
        if (p.y > 0.3) return joint(front ? 0.54 : 0.57, 0.06, U, L)(p);
        return joint(0.14, 0.035, L, H)(p);
      },
    });
    const z = front ? 0.485 : -0.555;
    b.loft([{ c: [x, 0.095, z - 0.008], rx: 0.037, rz: 0.042 }, { c: [x, 0.05, z + 0.006], rx: 0.045, rz: 0.054 }, { c: [x, 0.0, z + 0.018], rx: 0.052, rz: 0.063 }], q(10, 6), { surf: { ...coat, color: 0x231c17, rough: 0.6 }, weights: only(H) });
  };
  [1, -1].forEach((sd) => { leg(sd, true); leg(sd, false); });

  // Saddle blanket in the rider's colours, then the saddle
  const wrapCloth = (z0: number, z1: number, drop: number, surf: Surface, grow: number, wave: number): void => {
    const R = q(9, 5);
    const C = q(17, 9);
    b.grid(R, C, (i, j) => {
      const z = z0 + (z1 - z0) * (i / (R - 1));
      const a = ((j / (C - 1)) * 2 - 1);
      const ang = a * Math.PI * 0.5;
      const t = Math.abs(a);
      const over = Math.max(0, t - 0.62) / 0.38;
      const scallop = 1 + Math.sin((i / (R - 1)) * Math.PI * 5) * 0.03 * over;
      const y = 1.11 + Math.cos(ang) * (0.315 + grow);
      return [Math.sign(a) * Math.min(1, Math.sin(Math.min(1, t / 0.8) * Math.PI * 0.5)) * (0.262 + grow + over * 0.02), y - over * drop * scallop, z];
    }, { surf, weights: only(B), from: [0, 1.0, (z0 + z1) / 2], wave: (_i, j) => Math.max(0, Math.abs((j / (C - 1)) * 2 - 1) - 0.65) * wave });
  };
  if (spec.tack ? spec.tack === 'barding' : spec.barded) {
    wrapCloth(-0.76, 0.66, 0.42, { ...S.tintCloth, density: 3 }, 0.022, 0.07);
    wrapCloth(-0.4, 0.4, 0.16, S.lamellar, 0.034, 0);
    // Chanfron
    b.grid(q(7, 4), q(7, 4), (i, j) => {
      const d = (i / (q(7, 4) - 1)) * 0.38;
      const a = ((j / (q(7, 4) - 1)) * 2 - 1) * 1.0;
      const p = along(d, 0.03 + Math.cos(a) * (0.1 - d * 0.09));
      return [Math.sin(a) * (0.09 - d * 0.07), p[1], p[2]];
    }, { surf: S.steel, weights: only(QB.head), from: along(0.15, -0.2) });
  } else if (spec.tack !== 'none') {
    wrapCloth(-0.36, 0.34, 0.12, { ...S.tintCloth, density: 3 }, 0.018, 0.02);
  }
  const sR = q(11, 6);
  b.grid(sR, q(11, 6), (i, j) => {
    const t = i / (sR - 1);
    const a = (j / (q(11, 6) - 1)) * 2 - 1;
    const z = -0.26 + t * 0.5;
    const rise = Math.pow(Math.abs(t - 0.52) * 2, 3) * 0.12;
    return [a * (0.2 - Math.abs(t - 0.5) * 0.08), 1.47 + rise * (1 - Math.abs(a) * 0.5) - Math.pow(Math.abs(a), 2.4) * 0.1, z];
  }, { surf: S.leather, weights: only(B), from: [0, 1.0, 0] });
  [1, -1].forEach((sd) => {
    b.rod([sd * 0.285, 1.34, 0.02], [sd * 0.335, 0.86, 0.09], 0.012, 0.01, 4, S.darkLeather, B, 0.4);
    b.box([sd * 0.335, 0.83, 0.1], [0.1, 0.014, 0.07], S.darkSteel, B);
  });
  b.loft([{ c: [0, 1.13, 0.62], rx: 0.213, rz: 0.24, ...Zp }, { c: [0, 1.12, 0.57], rx: 0.232, rz: 0.268, ...Zp }], q(16, 8), { surf: S.darkLeather, weights: only(B) }, 'none');
  return b.build();
}
