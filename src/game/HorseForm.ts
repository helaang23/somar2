import * as THREE from 'three';
import { BARD_FORMS, MOUNT_FORMS, readForm, type BardForm, type Metal, type MountForm } from '../data/forms';
import { QB } from './CharacterSkeleton';
import { Builder, S, joint, metalOf, only, type Ring, type Surface, type V3, type Weights } from './MeshBuilder';
import { LAYER } from './SurfaceArrays';
import { valueNoise } from './noise';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
/** Coats of horses no one has named. */
export const HORSE_COATS = [0x5a3a24, 0x2a2420, 0x7a5232, 0x9a9084, 0x43291a];

export interface HorseSpec {
  /** Which animal of the string: shades the coat, or picks one where no breed is named. */
  coat: number;
  barded: boolean;
  /** Named breeds bring their own coat and build. */
  breed?: 'mule' | 'rouncy' | 'steppe' | 'destrier';
  /** Bare back, plain saddle, or full trapper. */
  tack?: 'none' | 'saddle' | 'barding';
  /** Shapes of the animal and of what it wears; they replace breed, tack and barding. */
  mount?: string;
  bard?: string;
  lod: 0 | 1;
}

export function buildHorseGeometry(spec: HorseSpec): THREE.BufferGeometry {
  const b = new Builder();
  const hi = spec.lod === 0;
  const q = (h: number, l: number): number => (hi ? h : l);
  const f: MountForm | null = readForm(MOUNT_FORMS, spec.mount)?.form ?? (spec.breed ? MOUNT_FORMS[spec.breed] : null);
  const camel = f?.camel;
  const coatHex = f ? new THREE.Color(f.coat).multiplyScalar(spec.coat % 2 ? 0.78 : 1).getHex() : HORSE_COATS[Math.abs(spec.coat) % HORSE_COATS.length];
  const bulk = f?.bulk ?? 1;
  const slim = f?.legs ?? (camel ? 0.88 : 1);
  const arch = f?.neck ?? 0;
  const blaze = f ? !!f.blaze : spec.coat % 2 === 0;
  const coat: Surface = { slot: 0, color: coatHex, rough: camel ? 0.9 : 0.62, metal: 0, layer: LAYER.plain, density: 3 };
  const grey = coatHex === 0x9a9084;
  const hairHex = f?.hair ?? (camel ? new THREE.Color(f!.coat).multiplyScalar(0.5).getHex() : grey ? 0x5a5650 : 0x17110d);
  const mane: Surface = { slot: 0, color: hairHex, rough: 0.92, metal: 0, layer: LAYER.hair, density: 5 };
  const dark = new THREE.Color(coatHex).multiplyScalar(0.42);
  const Zp: Pick<Ring, 'u' | 'v'> = { u: [1, 0, 0], v: [0, 1, 0] };
  const B = QB.body;

  // Belly and flanks lighter, topline darker
  const paintBody = (p: THREE.Vector3, _i: number, _j: number, c: THREE.Color): void => {
    c.multiplyScalar(0.88 + 0.24 * THREE.MathUtils.smoothstep(1.35 - p.y, -0.1, 0.5));
    if (f?.dapple) c.multiplyScalar(0.86 + 0.42 * smoothstep(valueNoise(p.z * 13, p.y * 13 + p.x * 9, 17), 0.42, 0.72));
  };
  const barrel: Ring[] = [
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
  ];
  b.loft(barrel, q(20, 10), { surf: coat, weights: only(B), paint: paintBody });

  if (camel) {
// A tall hump behind the saddle, soft and leaning; steppe camels carry a second over the withers
    const hump = (z: number, k: number): void => b.loft([[1.28, 0.215, 0.36], [1.42, 0.2, 0.33], [1.56, 0.165, 0.27], [1.7, 0.115, 0.19], [1.79, 0.055, 0.09]].map(([y, rx, rz]) => ({ c: [0, 1.28 + (y - 1.28) * k, z - (y - 1.28) * 0.16] as V3, rx, rz: rz * k })), q(14, 8), { surf: { ...coat, layer: LAYER.fur, density: 5 }, weights: only(B), paint: (p, _i, _j, c) => { c.multiplyScalar((0.8 + 0.25 * valueNoise(p.x * 18, p.z * 18 + p.y * 10, 4)) * (1 - 0.3 * smoothstep(p.y, 1.5, 1.78))); } }, 'end');
    hump(-0.44, 1);
    if (f?.humps === 2) hump(0.44, 0.72);
  }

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
  const thin = camel ? 0.74 : 1;
  const sag = camel ? -0.15 : arch;
  const neck: Ring[] = [
    { c: [0, 1.16, 0.5], rx: 0.17 * thin, rz: 0.27 * thin, ...N },
    { c: [0, 1.32 + sag * 0.5, 0.63 - sag * 0.4], rx: 0.135 * thin * bulk, rz: 0.225 * thin, ...N },
    { c: [0, 1.48 + sag, 0.745 - sag * 0.8], rx: 0.105 * thin * bulk, rz: 0.18 * thin, ...N },
    { c: [0, 1.64 + sag, 0.845 - sag * 0.8], rx: 0.086 * thin * bulk, rz: 0.15 * thin, ...N },
    { c: [0, 1.79 + sag * 0.5, 0.93 - sag * 0.4], rx: 0.078 * thin, rz: 0.13 * thin, ...N },
    { c: [0, 1.89, 0.985], rx: 0.068 * thin, rz: 0.105 * thin, ...N },
  ];
  b.loft(neck, q(16, 8), { surf: coat, weights: neckW, paint: paintBody });

  // Head: skull, tapering cheek, muzzle
  const h = new THREE.Vector3(0, -0.66, 0.75).normalize();
  const F: Pick<Ring, 'u' | 'v'> = { u: [1, 0, 0], v: [0, h.z, -h.y] };
  const along = (d: number, off = 0): V3 => [0, 1.9 + h.y * d + h.z * off, 1.0 + h.z * d - h.y * off];
  b.loft(
    [
      { c: along(-0.06, -0.02), rx: 0.06, rz: 0.075, ...F },
      { c: along(0.02, -0.02), rx: 0.083, rz: 0.112, ...F },
      { c: along(0.12, -0.03), rx: 0.084, rz: 0.118, ...F },
      { c: along(0.24, -0.015 - (f?.head === 'dish' ? 0.012 : f?.head === 'roman' ? -0.014 : 0)), rx: camel ? 0.07 : 0.062, rz: camel ? 0.095 : 0.085, ...F },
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
        if (blaze && Math.abs(p.x) < 0.022 && front > 0.03 && d > 0.04) c.setHex(0xd8d0c4);
      },
    }
  );
  [1, -1].forEach((sd) => {
    b.rod([sd * 0.046, 1.95, 0.945], f?.ears === 'mule' ? [sd * 0.1, 2.2, 0.93] : camel ? [sd * 0.092, 1.99, 0.9] : [sd * 0.064, 2.075, 0.955], f?.ears === 'mule' ? 0.032 : 0.027, 0.006, q(7, 4), coat, QB.head, 0.6);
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

  // Mane: falls to one side, hangs long, or stands clipped
  const kind = camel ? 'none' : f?.mane ?? 'fall';
  const mR = q(14, 7);
  const crest = (t: number): [number, number] => [1.36 + t * 0.64 + Math.sin(t * Math.PI) * arch, 0.47 + t * 0.47 - Math.sin(t * Math.PI) * arch * 0.6];
  if (kind === 'roach') b.grid(mR, 4, (i, j) => {
    const t = i / (mR - 1);
    const [y, z] = crest(t);
    const up = Math.sin(Math.min(1, t * 1.4 + 0.2) * Math.PI * 0.62) * 0.085 * (j === 1 || j === 2 ? 1 : 0);
    return [[-0.02, -0.008, 0.008, 0.02][j], y + 0.01 + up * 0.8, z - 0.035 - up * 0.6];
  }, { surf: mane, weights: neckW, from: [0, 1.2, 0.9] });
  else if (kind !== 'none') b.grid(mR, q(6, 3), (i, j) => {
    const t = i / (mR - 1);
    const u = j / (q(6, 3) - 1);
    const [y, z] = crest(t);
    const hang = (kind === 'long' ? 0.36 : 0.24) * (0.75 + 0.25 * Math.sin(i * 2.3));
    return [0.015 + Math.sin(u * 1.4) * (0.11 - t * 0.03), y + 0.035 - u * hang * 0.95 + (1 - u) * 0.03, z - 0.045 + u * 0.05];
  }, { surf: mane, weights: neckW, from: [-0.4, 1.6, 0.75], wave: (_i, j) => (j / 6) * 0.03 });
  if (!camel) b.rod([0, 1.985, 0.955], [0, 1.86, 1.09], 0.026, 0.006, q(6, 4), mane, QB.head);
  // Tail
  const tR = q(9, 5);
  b.loft(Array.from({ length: tR }, (_, i) => {
    const t = i / (tR - 1);
    const lift = f?.tail === 'high' ? Math.sin(Math.min(1, t * 2.4) * Math.PI) * 0.1 : 0;
    const full = camel ? (t > 0.55 ? 0.5 : 0.12) : f?.tail === 'full' ? 1.25 : 1;
    return { c: [0, 1.33 + lift - t * (camel ? 0.6 : 0.82), -0.77 - Math.sin(t * 2.2) * 0.13 - lift * 0.6] as V3, rx: (camel ? 0.012 : 0.026) + Math.sin(Math.min(1, t * 1.25) * Math.PI) * 0.055 * full, rz: (camel ? 0.012 : 0.03) + Math.sin(Math.min(1, t * 1.2) * Math.PI) * 0.05 * full };
  }), q(10, 6), { surf: mane, weights: joint(0.96, 0.2, QB.tail1, QB.tail2), wave: (i) => (i / tR) * 0.03 });

  // Legs
  const leg = (sd: number, front: boolean): void => {
    const n = `${front ? 'F' : 'B'}${sd > 0 ? 'L' : 'R'}`;
    const U = QB[`upper${n}`];
    const L = QB[`lower${n}`];
    const H = QB[`hoof${n}`];
    const x = sd * (front ? 0.15 : 0.16);
    const nth = (front ? 0 : 2) + (sd > 0 ? 0 : 1);
    const sock = f ? 3 - nth < (f.socks ?? 0) : !front || spec.coat % 3 === 0;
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
    b.loft(rings.map((r) => ({ ...r, rx: r.rx * (r.c[1] > 0.9 ? bulk : slim), rz: r.rz * (r.c[1] > 0.9 ? 0.5 + bulk * 0.5 : slim) })), q(11, 6), {
      surf: coat, paint,
      weights: (p) => {
        if (p.y > (front ? 0.98 : 1.0)) return [U, B, THREE.MathUtils.smoothstep(p.y, front ? 0.96 : 0.98, 1.2)];
        if (p.y > 0.3) return joint(front ? 0.54 : 0.57, 0.06, U, L)(p);
        return joint(0.14, 0.035, L, H)(p);
      },
    });
    const z = front ? 0.485 : -0.555;
    if (f?.feather && hi) b.loft([{ c: [x, 0.27, z - 0.02], rx: 0.034, rz: 0.04 }, { c: [x, 0.17, z - 0.025], rx: 0.056, rz: 0.064 }, { c: [x, 0.07, z - 0.02], rx: 0.07, rz: 0.08 }, { c: [x, 0.075, z - 0.015], rx: 0.04, rz: 0.046 }], q(10, 6), { surf: { ...coat, layer: LAYER.fur, density: 6, color: sock ? 0xb9b0a2 : dark.getHex() }, weights: (p) => joint(0.14, 0.035, L, H)(p) }, 'none');
    if (camel) { b.loft([{ c: [x, 0.09, z - 0.01], rx: 0.036, rz: 0.042 }, { c: [x, 0.045, z + 0.006], rx: 0.058, rz: 0.07 }, { c: [x, 0.0, z + 0.014], rx: 0.064, rz: 0.08 }], q(10, 6), { surf: { ...coat, color: dark.getHex() }, weights: only(H) }); return; }
    b.loft([{ c: [x, 0.095, z - 0.008], rx: 0.037, rz: 0.042 }, { c: [x, 0.05, z + 0.006], rx: 0.045, rz: 0.054 }, { c: [x, 0.0, z + 0.018], rx: 0.052, rz: 0.063 }], q(10, 6), { surf: { ...coat, color: 0x231c17, rough: 0.6 }, weights: only(H) });
  };
  [1, -1].forEach((sd) => { leg(sd, true); leg(sd, false); });

  // ---- What it wears
  /** The barrel's own section at a depth, so every cover lies on it. */
  const section = (z: number): [cy: number, rx: number, rz: number] => {
    let i = 0;
    while (i < barrel.length - 2 && z < barrel[i + 1].c[2]) i++;
    const [p, n] = [barrel[i], barrel[i + 1]];
    const t = clamp((z - p.c[2]) / (n.c[2] - p.c[2]), 0, 1);
    return [lerp(p.c[1], n.c[1], t), lerp(p.rx, n.rx, t), lerp(p.rz, n.rz, t)];
  };
  /** Cloth or armour laid over the back: rounds the ribs, then hangs straight to `low`. */
  const drape = (z0: number, z1: number, low: number, surf: Surface, grow: number, o: { u0?: number; u1?: number; wave?: number; rows?: number; edge?: boolean } = {}): void => {
    const R = q(o.rows ?? 9, 4);
    const C = q(o.u0 === undefined ? 17 : 9, o.u0 === undefined ? 9 : 5);
    const { u0 = -1, u1 = 1 } = o;
    b.grid(R, C, (i, j) => {
      const z = lerp(z0, z1, i / (R - 1));
      const u = lerp(u0, u1, j / (C - 1));
      const t = Math.abs(u);
      const [cy, rx, rz] = section(z);
      const a = Math.min(1, t / 0.6) * Math.PI * 0.5;
      const over = Math.max(0, t - 0.6) / 0.4;
      // Hangs clear of the shoulders and thighs that move beneath it
      const wide = Math.max(rx + grow, 0.246 * bulk + grow) + over * 0.035;
      return [Math.sign(u) * Math.sin(a) * lerp(rx + grow, wide, over > 0 ? 1 : smoothstep(t, 0.3, 0.6)), lerp(cy + Math.cos(a) * (rz + grow), low + (o.wave ? Math.sin(i * 1.9) * 0.012 : 0), over), z];
    }, {
      surf, weights: only(B), from: [0, 1.0, (z0 + z1) / 2], wave: (_i, j) => Math.max(0, Math.abs(lerp(u0, u1, j / (C - 1))) - 0.62) * (o.wave ?? 0),
      paint: (p, i, j, c) => { const u = Math.abs(lerp(u0, u1, j / (C - 1))); c.multiplyScalar((0.84 + 0.22 * valueNoise(p.z * 9, p.y * 8, 21)) * (u > 0.97 || i === 0 || i === R - 1 ? 0.66 : 1) * (1 - 0.28 * smoothstep(0.95 - p.y, 0, 0.4))); },
    });
  };
  /** Bib over the breast, or the same round the rump. */
  const apron = (front: boolean, low: number, surf: Surface, grow: number, wave: number, half = 1.5): void => {
    const R = q(6, 4);
    const C = q(13, 7);
    b.grid(R, C, (i, j) => {
      const t = i / (R - 1);
      const a = ((j / (C - 1)) * 2 - 1) * half;
      const y = lerp(front ? 1.36 : 1.42, low, t);
      const bow = Math.sin(Math.min(1, t * 1.5 + 0.25) * Math.PI * 0.5);
      return [Math.sin(a) * (0.246 * bulk + grow + t * 0.02), y, (front ? 0.53 : -0.52) + (front ? 1 : -1) * Math.cos(a) * ((front ? 0.32 : 0.29) * bow + grow)];
    }, { surf, weights: only(B), from: [0, 1.1, 0], wave: (i) => (i / R) * wave, paint: (p, i, _j, c) => { c.multiplyScalar((0.84 + 0.22 * valueNoise(p.x * 9, p.y * 8, 22)) * (i === R - 1 ? 0.66 : 1)); } });
  };
  /** Cover along the crest and sides of the neck. */
  const crinet = (surf: Surface, grow: number, half: number): void => {
    const R = q(9, 5);
    const C = q(11, 6);
    b.grid(R, C, (i, j) => {
      const k = (i / (R - 1)) * 3.7 + 0.9;
      const n = Math.min(neck.length - 2, Math.floor(k));
      const [p, s] = [neck[n], neck[n + 1]];
      const t = k - n;
      const a = Math.PI + ((j / (C - 1)) * 2 - 1) * half;
      const rx = lerp(p.rx, s.rx, t) + grow;
      const rz = lerp(p.rz, s.rz, t) + grow;
      const cv = -Math.cos(a) * rz;
      return [Math.sin(a) * rx, lerp(p.c[1], s.c[1], t) + (nAxis.z) * cv, lerp(p.c[2], s.c[2], t) - nAxis.y * cv];
    }, { surf, weights: neckW, from: [0, 1.62, 0.86], paint: (p, i, j, c) => { c.multiplyScalar((0.84 + 0.22 * valueNoise(p.y * 11, p.z * 9, 23)) * (i % 2 && surf.slot === 2 ? 0.82 : 1) * (j === 0 || j === C - 1 ? 0.7 : 1)); } });
  };
  const chanfron = (surf: Surface): void => {
    b.grid(q(7, 4), q(7, 4), (i, j) => {
      const d = (i / (q(7, 4) - 1)) * 0.38;
      const a = ((j / (q(7, 4) - 1)) * 2 - 1) * 1.0;
      const p = along(d, 0.03 + Math.cos(a) * (0.1 - d * 0.09));
      return [Math.sin(a) * (0.09 - d * 0.07), p[1], p[2]];
    }, { surf, weights: only(QB.head), from: along(0.15, -0.2) });
    if (hi) { const p = along(0.1, 0.135); b.ball([0, p[1], p[2]], [0.022, 0.022, 0.016], 5, 9, S.brass, QB.head); }
  };
  const tassels = (y: number, z0: number, z1: number, n: number): void => {
    if (hi) for (let k = 0; k < n; k++) [1, -1].forEach((sd) => { const z = lerp(z0, z1, k / (n - 1)); const x = sd * (0.246 * bulk + 0.07); b.loft([[0, 0.5], [-0.03, 1.2], [-0.085, 1.4], [-0.1, 0.8]].map(([d, m]) => ({ c: [x, y + d, z] as V3, rx: 0.012 * m, rz: 0.012 * m })), 6, { surf: S.tintTrim, weights: only(B), wave: (i) => i * 0.006 }); });
  };
  const cloth: Surface = { ...S.tintCloth, density: 3 };
  const named = readForm(BARD_FORMS, spec.bard);
  const w: BardForm | null = named?.form ?? (spec.bard === undefined && (spec.tack ? spec.tack === 'barding' : spec.barded) ? BARD_FORMS.mail : null);
  if (!w) { if (spec.tack !== 'none') drape(-0.36, 0.34, 1.0, cloth, 0.018, { wave: 0.03, rows: 7 }); }
  else {
    const metal: Metal = named?.grade === 0 ? 'iron' : w.metal ?? 'steel';
    const layer = w.cover === 'lames' ? LAYER.lamellar : w.cover === 'scale' ? LAYER.scale : LAYER.mail;
    const plate: Surface = w.color !== undefined && w.cover === 'lames' ? { ...S.leather, color: w.color, rough: 0.42, layer, density: 4.2 } : { ...metalOf(metal, layer), density: w.cover === 'mail' ? 9 : 4.2 };
    const fur: Surface = { ...S.fur, color: 0x5a4a38 };
    switch (w.cover) {
      case 'saddle': drape(-0.36, 0.34, 1.0, cloth, 0.018, { wave: 0.03, rows: 7 }); break;
      case 'blanket':
        drape(-0.52, 0.36, 0.9, w.color !== undefined ? { ...S.linen, color: w.color, density: 3 } : cloth, 0.016, { wave: 0.04 });
        drape(-0.34, 0.3, 1.02, cloth, 0.024, { wave: 0.03, rows: 6 });
        break;
      case 'trapper':
        // Quartered in the two colours of the house, breast and rump covered to the knee
        [[-0.76, -0.08, -1, 0], [-0.08, 0.6, 0, 1], [-0.76, -0.08, 0, 1], [-0.08, 0.6, -1, 0]].forEach(([z0, z1, u0, u1], k) => drape(z0, z1, 0.62, k < 2 && w.pattern === 'quarters' ? { ...S.tintTrim, density: 3 } : cloth, 0.022, { u0, u1, wave: 0.07, rows: 6 }));
        apron(true, 0.66, cloth, 0.03, 0.03); apron(false, 0.64, cloth, 0.026, 0.03, 1.05); crinet(cloth, 0.016, 2.2); chanfron(cloth);
        break;
      case 'lames': case 'mail': case 'scale':
        // Dyed felt beneath keeps the metal off the hide and shows whose horse it is
        drape(-0.76, 0.56, 0.74, cloth, 0.016, { wave: 0.06 });
        drape(-0.72, 0.52, 0.82, plate, 0.03);
        apron(true, 0.82, plate, 0.032, 0); if (hi) apron(true, 0.76, cloth, 0.02, 0.02);
        if (named?.grade !== 0) crinet(plate, 0.018, 1.9);
        if (w.pattern === 'stripes' && hi) [-0.5, -0.1, 0.3].forEach((z) => drape(z, z + 0.07, 0.8, { ...S.tintTrim, density: 3 }, 0.034, { rows: 4 }));
        if (w.pattern === 'border' && hi) apron(false, 0.8, plate, 0.034, 0, 1.05);
        break;
      case 'hide':
        drape(-0.6, 0.46, 0.88, { ...S.leather, color: w.color ?? 0x6a4a30, density: 2 }, 0.018);
        drape(-0.34, 0.3, 1.02, cloth, 0.026, { wave: 0.03, rows: 6 });
        apron(true, 0.95, { ...S.leather, color: w.color ?? 0x6a4a30, density: 2 }, 0.022, 0);
        break;
      default:
        drape(-0.4, 0.34, 0.98, cloth, 0.018, { wave: 0.03, rows: 7 });
        // Broad straps round breast and rump, set with discs
        apron(true, 1.18, { ...S.leather, color: w.color ?? 0x4a3526 }, 0.024, 0, 1.4);
        if (hi) for (let k = -2; k <= 2; k++) { const a = k * 0.5; b.ball([Math.sin(a) * (0.246 * bulk + 0.034), 1.22, 0.53 + Math.cos(a) * 0.356], [0.03, 0.03, 0.02], 5, 9, metalOf(metal, LAYER.chased), B); }
    }
    if (w.fur) drape(-0.3, 0.27, 1.13, fur, 0.036, { rows: 6 });
    if (w.chanfron) chanfron(metalOf(named?.grade === 0 ? 'iron' : w.chanfron, LAYER.steel));
    if (w.tassels) tassels(0.8, -0.62, 0.42, 7);
  }
  if (f?.pack && spec.bard === undefined && spec.tack !== 'saddle') [1, -1].forEach((sd) => { b.ball([sd * 0.36, 1.16, -0.32], [0.13, 0.19, 0.24], q(8, 5), q(12, 7), { ...S.linen, color: 0x8a7650 }, B); if (hi) [-0.42, -0.22].forEach((z) => b.rod([sd * 0.1, 1.45, z], [sd * 0.47, 1.18, z], 0.011, 0.011, 4, S.darkLeather, B)); });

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
