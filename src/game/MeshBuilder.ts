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

const cloth = (color: number, tint = 0): Surface => ({ slot: 1, color, rough: 0.94, metal: 0, layer: LAYER.weave, tint, density: 9 });
const iron = (color: number, rough: number, layer: number, density: number, metal = 0.9): Surface => ({ slot: 2, color, rough, metal, layer, density });
const hide = (color: number, rough: number, layer: number, density: number): Surface => ({ slot: 0, color, rough, metal: 0, layer, density });
/** Undyed wool and linen, vegetable-tanned hides, iron that has seen weather and old gold: nothing here shouts. */
export const S = {
  tintCloth: cloth(0xf4efe6, 1),
  tintTrim: cloth(0xf4efe6, 0.5),
  /** Side colour on a rivetted coat of plates, on plaid and on padding. */
  tintBrig: { ...cloth(0xf0e8dc, 1), layer: LAYER.brigandine, density: 3.4 },
  tintPlaid: { ...cloth(0xffffff, 1), layer: LAYER.tartan, density: 3 },
  tintQuilt: { ...cloth(0xf4efe6, 1), layer: LAYER.quilt, density: 4 },
  linen: cloth(0xa39474),
  ochre: cloth(0x8f7440),
  quilt: { ...cloth(0x978864), layer: LAYER.quilt, density: 4 },
  darkCloth: cloth(0x40382f),
  mail: iron(0x8f9494, 0.46, LAYER.mail, 9),
  lamellar: iron(0x92928c, 0.46, LAYER.lamellar, 4.2),
  lamellarBrass: iron(0x967242, 0.46, LAYER.lamellar, 4.2),
  scale: iron(0x90938f, 0.46, LAYER.scale, 4),
  scaleBrass: iron(0x937040, 0.46, LAYER.scale, 4),
  brigandine: { ...cloth(0x5a4a3a), layer: LAYER.brigandine, density: 3.4 },
  steel: iron(0x9ea3a5, 0.42, LAYER.steel, 3, 0.94),
  darkSteel: iron(0x62676b, 0.42, LAYER.steel, 3),
  blade: iron(0xd2d6d8, 0.24, LAYER.steel, 0.9, 0.96),
  brass: iron(0x947140, 0.45, LAYER.steel, 3),
  chased: iron(0xa07c46, 0.42, LAYER.chased, 9),
  leather: hide(0x654831, 0.74, LAYER.leather, 4),
  darkLeather: hide(0x3b2b20, 0.7, LAYER.leather, 4),
  wood: hide(0x82664a, 0.82, LAYER.wood, 2),
  plank: hide(0x86694c, 0.84, LAYER.plank, 2),
  fur: hide(0x5a4838, 1, LAYER.fur, 5),
  string: hide(0xcbbfa4, 0.8, LAYER.plain, 4),
  /** Openings one cannot see into. */
  gap: hide(0x0a0908, 1, LAYER.plain, 4),
};
/** The few alloys every smith in the realms works in. */
const METAL: Record<Metal, [number, number]> = { iron: [0x716a62, 0.56], steel: [0x9ea3a5, 0.42], bright: [0xb4b9bb, 0.36], dark: [0x5d6368, 0.44], bronze: [0x8a6238, 0.46], brass: [0x947140, 0.45], gilt: [0xad8646, 0.4], silver: [0xaeb0ac, 0.38] };
export const metalOf = (m: Metal, layer: number = LAYER.steel): Surface => ({ slot: 2, color: METAL[m][0], rough: METAL[m][1], metal: 0.9, layer, density: layer === LAYER.mail ? 9 : layer === LAYER.lamellar ? 4.2 : 3 });
/** Weathered: a pale face in full sun must still read as skin, not chalk. */
const weathered = (hex: number): number => { const c = new THREE.Color(hex); return c.lerp(new THREE.Color(0xb57f5c), 0.5 * THREE.MathUtils.smoothstep(c.r * 0.3 + c.g * 0.59 + c.b * 0.11, 0.3, 0.7)).getHex(); };
export const skinOf = (hex: number): Surface => ({ slot: 0, color: weathered(hex), rough: 0.8, metal: 0, tint: 0.12, layer: LAYER.skin, density: 30 });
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
    // Scales, lames and rivet rows hang downwards whichever way the grid was laid
    const hung = (s.layer === LAYER.scale || s.layer === LAYER.brigandine || s.layer === LAYER.lamellar) && centroids[rows - 1].y > centroids[0].y ? -1 : 1;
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
        else this.uv.push((j / (cols - 1)) * uSpan, along * dens * hung);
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
