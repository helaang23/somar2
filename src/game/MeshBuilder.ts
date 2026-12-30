import * as THREE from 'three';
import type { Metal } from '../data/forms';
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

export type Weights = [number, number, number]; // bone a, bone b, weight of b
export type V3 = [number, number, number];

const cloth = (color: number, tint = 0): Surface => ({ slot: 1, color, rough: 0.92, metal: 0, layer: LAYER.weave, tint, density: 11 });
export const S = {
  tintCloth: cloth(0xffffff, 1),
  tintTrim: { ...cloth(0xffffff, 0.5), layer: LAYER.weave },
  linen: cloth(0xa4926f),
  quilt: { ...cloth(0x94835f), layer: LAYER.weave, density: 9 },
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
/** The few alloys every smith in the realms works in. */
const METAL: Record<Metal, [number, number]> = { iron: [0x8a7f76, 0.52], steel: [0xc4cad0, 0.3], bright: [0xe2e6ea, 0.2], dark: [0x6e757c, 0.36], bronze: [0xa9713a, 0.38], brass: [0xb88f48, 0.33], gilt: [0xe0ad4e, 0.24], silver: [0xd6d8d6, 0.24] };
export const metalOf = (m: Metal, layer: number = LAYER.steel): Surface => ({ slot: 2, color: METAL[m][0], rough: METAL[m][1], metal: 0.9, layer, density: layer === LAYER.mail ? 9 : layer === LAYER.lamellar ? 4.2 : 3 });
export const skinOf = (hex: number): Surface => ({ slot: 0, color: hex, rough: 0.8, metal: 0, tint: 0.12, layer: LAYER.skin, density: 30 });
export const hairOf = (hex: number): Surface => ({ slot: 0, color: hex, rough: 0.86, metal: 0, layer: LAYER.hair, density: 6 });

export interface GridOpts {
  surf: Surface;
  weights: (p: THREE.Vector3, row: number, col: number) => Weights;
  /** Columns form a closed ring. */
  wrap?: boolean;
  /** Point the surface faces away from; defaults to each row's centroid. */
  from?: V3;
  wave?: (row: number, col: number) => number;
  /** Texture coordinates laid flat instead of following the grid. */
  flat?: (p: THREE.Vector3) => [number, number];
  /** Bends normals towards a direction away from this point: soft shading for hair. */
  soft?: V3 | ((p: THREE.Vector3) => V3);
  /** How far normals are bent, 0..1. */
  softness?: number;
  /** Texture coordinates by grid position. */
  uvAt?: (row: number, col: number) => [number, number];
  /** Direction the strands run, for materials that shine along them. */
  along?: (row: number, col: number) => THREE.Vector3;
  /** Per-vertex colour override. */
  paint?: (p: THREE.Vector3, row: number, col: number, out: THREE.Color) => void;
}

export interface Ring {
  c: V3;
  rx: number;
  rz: number;
  /** Depth behind the centre, when the back differs from the front. */
  back?: number;
  /** 2 = ellipse; higher is squarer. */
  n?: number;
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
  private way: number[] = [];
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
    // The middle of a hollow faces the same way as the slope around it
    [0, rows - 1].forEach((i) => {
      if (!normals[i][0].userPole || rows < 3) return;
      a.set(0, 0, 0);
      normals[i ? i - 1 : 1].forEach((n) => a.add(n));
      const way = facing < 0 ? 1 : -1;
      if (a.lengthSq() > 1 && a.dot(normals[i][0]) * way < 0) normals[i].forEach((n) => n.negate());
    });
    const flip = facing < 0;
    const soft = o.soft ? new THREE.Vector3(...(typeof o.soft === 'function' ? o.soft(pts[0][0]) : o.soft)) : null;
    const bent = o.softness ?? 0.55;
    if (soft) this.warp?.(soft);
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
        if (soft) {
          if (typeof o.soft === 'function') soft.set(...o.soft(p));
          n.multiplyScalar(1 - bent).addScaledVector(a.copy(p).sub(soft).normalize(), bent).normalize();
        }
        this.pos.push(p.x, p.y, p.z);
        this.nrm.push(n.x, n.y, n.z);
        if (o.along) this.way.push(...o.along(i, j).toArray());
        if (o.uvAt) this.uv.push(...o.uvAt(i, j));
        else if (o.flat) this.uv.push(...o.flat(p));
        else this.uv.push((j / (cols - 1)) * uSpan, along * dens);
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
    if (cap === 'both' || cap === 'start') rs.unshift({ ...rings[0], rx: 0, rz: 0, back: 0 });
    if (cap === 'both' || cap === 'end') rs.push({ ...rings[rings.length - 1], rx: 0, rz: 0, back: 0 });
    this.grid(
      rs.length,
      seg + 1,
      (i, j) => {
        const r = rs[i];
        const t = ((j % seg) / seg) * Math.PI * 2;
        const u = r.u ?? [1, 0, 0];
        const v = r.v ?? [0, 0, 1];
        const e = 2 / (r.n ?? 2);
        const su = Math.sin(t);
        const sv = Math.cos(t);
        const cu = (e === 1 ? su : Math.sign(su) * Math.pow(Math.abs(su), e)) * r.rx;
        const cv = (e === 1 ? sv : Math.sign(sv) * Math.pow(Math.abs(sv), e)) * (sv < 0 ? r.back ?? r.rz : r.rz);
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
    if (this.way.length === this.pos.length) g.setAttribute('aAlong', f(this.way, 3));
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

const HEAD_SCALE = 1.07;
/** The skull is modelled around y = 1.7 and sits this much lower, on a short strong neck. */
export const HEAD_DROP = 0.045;
/** Sizes the head to a little over one seventh of the body and settles it on the neck. */
export function headScale(v: THREE.Vector3): THREE.Vector3 {
  const k = 1 + (HEAD_SCALE - 1) * THREE.MathUtils.smoothstep(v.y, 1.5, 1.61);
  return v.set(v.x * k, 1.585 + (v.y - 1.585) * k - HEAD_DROP, v.z * k);
}

/** Back from the finished head to the coordinates it was sculpted in, for painting features. */
export function headLocal(v: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  const y = v.y + HEAD_DROP;
  const k = 1 + (HEAD_SCALE - 1) * THREE.MathUtils.smoothstep(y, 1.5, 1.61);
  return out.set(v.x / k, 1.585 + (y - 1.585) / k, v.z / k);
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
