import * as THREE from 'three';
import type { CultureId, WeaponKind } from '../data/types';
import type { ShieldShape } from './CharacterGeometry';
import { HB, HUMAN } from './CharacterSkeleton';
import { Builder, S, only, type Ring, type Surface, type V3 } from './MeshBuilder';
import { LAYER } from './SurfaceArrays';
import { valueNoise } from './noise';

/** Held gear is modelled around its bone's bind position, pointing +Y with the edge on +X. */
export function buildWeapon(b: Builder, kind: WeaponKind, hi: boolean, club = false, fine = hi): void {
  const q = (h: number, l: number): number => (fine ? h : hi ? Math.max(l, Math.round(h * 0.7)) : l);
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
  /** Turned shaft: a slight swell and grain running along it. */
  const haft = (y0: number, y1: number, r: number, surf: Surface): void => {
    b.loft([0, 0.12, 0.5, 0.88, 1].map((t) => ({ c: at(0, y0 + (y1 - y0) * t), rx: r * (1 + 0.1 * Math.cos(t * Math.PI * 2)), rz: r * (1 + 0.1 * Math.cos(t * Math.PI * 2)) })), q(9, 5), { surf, weights: only(W), paint: (p, _i, _j, c) => { c.multiplyScalar(0.78 + 0.34 * valueNoise(p.x * 160, p.y * 9 + p.z * 90, 4)); } });
  };
  /** Leather strip wound round the grip, with a cord binding at each end. */
  const wrapGrip = (y0: number, y1: number, r: number): void => {
    if (!hi) return;
    const turns = fine ? Math.max(6, Math.round((y1 - y0) / 0.017)) : 4;
    const rings: Ring[] = [];
    for (let i = 0; i <= turns * 2; i++) { const rr = r + (i % 2 ? 0.0046 : 0.0026); rings.push({ c: at(0, y0 + ((y1 - y0) * i) / (turns * 2)), rx: rr, rz: rr }); }
    b.loft(rings, q(8, 5), { surf: S.darkLeather, weights: only(W), paint: (_p, i, _j, c) => { c.multiplyScalar(i % 2 ? 1.25 : 0.6); } });
    if (fine) [y0, y1].forEach((y) => b.loft([-0.005, 0, 0.005].map((d, i) => ({ c: at(0, y + d), rx: r + (i === 1 ? 0.007 : 0.003), rz: r + (i === 1 ? 0.007 : 0.003) })), 8, { surf: S.leather, weights: only(W) }, 'none'));
  };
  const pommel = (y: number, r: number, surf: Surface): void => {
    if (!hi) return;
    b.loft([[0.014, 0.6], [0.006, 1], [-0.012, 1], [-0.022, 0.55]].map(([d, k]) => ({ c: at(0, y + d), rx: r * k, rz: r * k })), q(9, 5), { surf, weights: only(W) });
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
      if (hi) b.rod(at(0, lo - 0.06), at(0, lo + 0.04), 0.004, 0.0175, 7, S.darkSteel, W);
      if (kind !== 'javelin') wrapGrip(-0.09, 0.09, kind === 'lance' ? 0.0195 : 0.0145);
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
      haft(-len * 0.24, len * 0.76, 0.0155, S.wood);
      wrapGrip(kind === 'axe_2h' ? -0.17 : -0.07, kind === 'axe_2h' ? 0.17 : 0.075, 0.0155);
      if (hi && kind !== 'throwing_axe') pommel(-len * 0.24, 0.019, S.darkSteel);
      axeHead(len * 0.68, kind === 'axe_2h' ? 1.5 : 1.08);
      return;
    }
    case 'mace_1h': case 'mace_2h': {
      const big = kind === 'mace_2h';
      const len = big ? 1.1 : 0.66;
      const lo = -len * 0.2;
      const y = len * 0.78;
      haft(lo, y, big ? 0.0165 : 0.0155, club || big ? S.wood : { ...S.wood, color: 0x5f452c });
      wrapGrip(big ? -0.17 : -0.075, big ? 0.17 : 0.085, big ? 0.0165 : 0.0155);
      pommel(lo, 0.0225, club ? S.darkSteel : S.steel);
      if (club) {
        // Soldier's mace: an oak head bound in iron and set with studs
        b.loft([[-0.11, 0.016], [-0.075, 0.027], [-0.02, 0.0375], [0.045, 0.039], [0.066, 0.03], [0.07, 0.012]].map(([dy, r]) => ({ c: at(0, y + dy), rx: r, rz: r })), q(11, 7), { surf: S.wood, weights: only(W), paint: (p, i, _j, c) => { c.multiplyScalar((i === 1 ? 0.55 : 1) * (0.8 + 0.3 * valueNoise(p.x * 90, p.y * 14 + p.z * 50, 8))); } }, 'both');
        [-0.062, 0.048].forEach((dy, k) => { const r = k ? 0.0415 : 0.033; b.loft([{ c: at(0, y + dy - 0.009), rx: r - 0.004, rz: r - 0.004 }, { c: at(0, y + dy - 0.007), rx: r, rz: r }, { c: at(0, y + dy + 0.007), rx: r + (k ? 0 : 0.002), rz: r + (k ? 0 : 0.002) }, { c: at(0, y + dy + 0.009), rx: r - 0.004, rz: r - 0.004 }], q(11, 7), { surf: S.darkSteel, weights: only(W) }, 'none'); });
        const n = q(6, 4);
        for (let row = 0; row < 2; row++) for (let i = 0; i < n; i++) {
          const a = ((i + row * 0.5) / n) * Math.PI * 2;
          const r = row ? 0.037 : 0.033;
          const py = y - 0.03 + row * 0.045;
          b.rod(at(Math.cos(a) * r, py, Math.sin(a) * r), at(Math.cos(a) * (r + 0.02), py + 0.002, Math.sin(a) * (r + 0.02)), 0.0085, 0.0015, q(5, 4), S.steel, W);
        }
        b.rod(at(0, y + 0.068), at(0, y + 0.1), 0.011, 0.002, q(6, 4), S.steel, W);
        return;
      }
      // Flanged head: socket, seven notched blades, a finial
      b.loft([[-0.085, 0.0185], [-0.075, 0.0215], [-0.05, 0.0195], [0, 0.021], [0.05, 0.0195], [0.066, 0.023], [0.078, 0.014], [0.1, 0.004]].map(([dy, r]) => ({ c: at(0, y + dy), rx: r, rz: r })), q(10, 6), { surf: S.darkSteel, weights: only(W) }, 'both');
      const n = q(7, 5);
      const edge = [[-0.058, 0.02], [-0.03, 0.041], [-0.005, 0.0585], [0.004, 0.053], [0.013, 0.0585], [0.04, 0.043], [0.056, 0.02]];
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        const [ca, sa] = [Math.cos(a), Math.sin(a)];
        // Each flange thins from its root to a bright worn edge
        [1, -1].forEach((sd) => b.grid(edge.length, 2, (i, j) => {
          const [dy, r] = edge[i];
          const t = j ? 0.0009 : 0.0052;
          const R = j ? r : 0.017;
          return at(ca * R - sa * t * sd, y + dy * (j ? 1 : 0.92), sa * R + ca * t * sd);
        }, { surf: S.steel, weights: only(W), from: at(ca * 0.035 + sa * sd, y, sa * 0.035 - ca * sd), paint: (_p, _i, j, c) => { c.multiplyScalar(j ? 1.1 : 0.5); } }));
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
      wrapGrip(0.05 - grip, 0.05, 0.012);
      b.ball(at(0, 0.032 - grip), [0.025, 0.021, 0.016], q(7, 5), q(10, 6), S.brass, W);
      const span = kind === 'dagger' ? 0.048 : 0.1;
      // Guard: thick at the tang, drooping a little to flared tips
      b.loft([-1, -0.9, -0.4, 0, 0.4, 0.9, 1].map((t) => { const k = Math.abs(t); return { c: at(t * span, 0.064 + k * k * 0.012), rx: 0.0085 + (k > 0.8 ? 0.0035 : k === 0 ? 0.004 : 0), rz: 0.0095 + (k === 0 ? 0.003 : 0), u: [0, 1, 0] as V3, v: [0, 0, 1] as V3 }; }), q(8, 4), { surf: S.brass, weights: only(W) });
      blade(0.07, 0.07 + len, kind === 'sword_2h' ? 0.03 : 0.0255, 0.0062);
    }
  }
}

/** Which shield each people carries when nothing else is said. */
export const SHIELD_OF: Record<CultureId, ShieldShape> = { aurelia: 'tower', brevand: 'heater', qazari: 'round', gaeloc: 'round', volgrad: 'kite', khorgan: 'round', skarheim: 'broad' };
/** The shield hangs from this point, on the forearm's own axis. */
export const SHIELD_AT: V3 = HUMAN[HB.shield].at;

/**
 * A dished board of planks with an iron rim and boss. Local +Z faces outward; the back rests on the
 * forearm, so the arm loop belongs to the forearm bone and the hand strap to the hand.
 */
export function buildShield(b: Builder, shape: ShieldShape, hi: boolean, fine = hi): void {
  const q = (h: number, l: number): number => (fine ? h : hi ? Math.max(l, Math.round(h * 0.7)) : l);
  const B = HB.shield;
  const round = shape === 'round' || shape === 'broad' || shape === 'plank';
  const plain = shape === 'plank';
  const R = round ? (shape === 'broad' ? 0.42 : plain ? 0.3 : 0.34) : 0;
  const c: V3 = [SHIELD_AT[0], SHIELD_AT[1], round ? 0.02 : 0.0];
  const BACK = 0.011;
  const cols = q(33, 13);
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
  const dome = (x: number, y: number): number => (round ? 0.056 * (1 - Math.pow((x * x + y * y) / (R * R), 0.85)) : 0.085 * (1 - Math.pow(x / 0.29, 2)));
  // Planks run upright, so the mesh does too: every seam is a pair of columns, every board has its own oak
  const W = round ? R : shape === 'heater' || shape === 'kite' ? 0.27 : 0.29;
  const boards = hi ? (shape === 'broad' ? 8 : 7) : 4;
  const xs: number[] = [];
  for (let k = 0; k <= boards; k++) {
    const x = ((k / boards) * 2 - 1) * W;
    if (k) xs.push(x - 0.0035);
    if (k < boards) { xs.push(x + 0.0035); if (fine) xs.push(x + W / boards); }
  }
  const poly = Array.from({ length: 181 }, (_, i) => outline((i / 180) * Math.PI * 2));
  const reach = (x: number): [number, number] => {
    let lo = 0;
    let up = 0;
    for (let i = 1; i < poly.length; i++) {
      const [x0, y0] = poly[i - 1];
      const [x1, y1] = poly[i];
      if ((x0 - x) * (x1 - x) > 0 || x0 === x1) continue;
      const y = y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
      if (y > up) up = y;
      if (y < lo) lo = y;
    }
    return [lo, up];
  };
  const ends = xs.map((x) => reach(THREE.MathUtils.clamp(x + 1e-5, -W * 0.998, W * 0.998)));
  const rows = q(9, 5);
  const face = (z: number, surf: Surface, towards: number): void =>
    b.grid(rows, xs.length, (i, j) => {
      const t = i / (rows - 1);
      const x = THREE.MathUtils.clamp(xs[j], -W, W);
      const y = ends[j][0] + (ends[j][1] - ends[j][0]) * t;
      return [c[0] + x, c[1] + y, c[2] + dome(x, y) + z];
    }, {
      surf, weights: only(B), from: [c[0], c[1], c[2] - towards], flat: (p) => [p.y * 3.1, p.x * 5.2 + 0.5],
      paint: (p, i, j, col) => {
        const x = xs[j];
        const board = Math.min(boards - 1, Math.max(0, Math.floor(((x / W + 1) / 2) * boards)));
        const seam = fine ? j % 3 !== 1 : hi;
        const chip = valueNoise(p.x * 30, p.y * 22, 12);
        // A pale down the middle in a deeper shade of the same colours
        if (surf.tint) col.multiplyScalar((round && Math.abs(board - (boards - 1) / 2) < 1.1 ? 0.55 : 1) * (0.74 + 0.32 * chip));
        else col.multiplyScalar((0.78 + 0.36 * valueNoise(board * 7.3, 2, 6)) * (0.8 + 0.34 * chip));
        if (seam) col.multiplyScalar(0.42);
        if (i === 0 || i === rows - 1) col.multiplyScalar(0.6);
        // Grime gathers round the boss
        if (towards > 0) col.multiplyScalar(1 - 0.35 * Math.exp(-(Math.pow(p.x - c[0], 2) + Math.pow(p.y - c[1], 2)) / 0.016));
      },
    });
  face(0, plain ? { ...S.wood, color: 0x94724c } : { slot: 1, color: 0xffffff, rough: 0.8, metal: 0, layer: LAYER.wood, tint: 1, density: 1.6 }, 1);
  face(-BACK, { ...S.wood, color: 0x7a5c3e }, -1);
  // Iron rim folded over the edge
  const rimR = q(6, 4);
  b.grid(rimR, cols, (i, j) => {
    const [ox, oy] = outline((j / (cols - 1)) * Math.PI * 2);
    const t = (i / (rimR - 1)) * Math.PI * 2;
    const l = Math.hypot(ox, oy) || 1;
    return [c[0] + ox * (1 + (Math.cos(t) * 0.0105) / l), c[1] + oy * (1 + (Math.cos(t) * 0.0105) / l), c[2] + dome(ox, oy) - BACK / 2 + Math.sin(t) * 0.0125];
  }, { surf: shape === 'broad' ? S.leather : round || shape === 'heater' ? S.darkSteel : S.brass, wrap: true, weights: only(B), from: [c[0], c[1], c[2]], paint: (p, _i, _j, col) => { col.multiplyScalar(0.72 + 0.4 * valueNoise(p.x * 30, p.y * 30, 3)); } });
  const bossY = round || shape === 'tower' || shape === 'pavise' ? 0 : 0.1;
  const bz = c[2] + dome(0, bossY);
  // Boss: a flat flange nailed to the boards with a dome over the fist
  const ring = (r: number, z: number): Ring => ({ c: [c[0], c[1] + bossY, bz + z], rx: r, rz: r, u: [1, 0, 0], v: [0, 1, 0] });
  b.loft([ring(0.088, -0.006), ring(0.087, 0.0035), ring(0.066, 0.006), ring(0.061, 0.019), ring(0.047, 0.036), ring(0.026, 0.046), ring(0.007, 0.051)].filter((_, i) => hi || i % 2 === 0), q(16, 8), {
    surf: plain ? S.darkSteel : S.steel, weights: only(B), paint: (_p, i, _j, col) => { if (hi) col.multiplyScalar([0.5, 0.95, 0.55, 0.9, 1, 1.05, 1.05][i] ?? 1); },
  }, 'end');
  if (hi) {
    if (fine) for (let k = 0; k < 6; k++) { const a = ((k + 0.5) / 6) * Math.PI * 2; b.ball([c[0] + Math.sin(a) * 0.077, c[1] + bossY + Math.cos(a) * 0.077, bz + 0.003], [0.0055, 0.0055, 0.004], 3, 5, S.steel, B); }
    if (fine && round) for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; const r = R - 0.022; b.ball([c[0] + Math.sin(a) * r, c[1] + Math.cos(a) * r, c[2] + dome(Math.sin(a) * r, Math.cos(a) * r) + 0.002], [0.006, 0.006, 0.0045], 3, 5, S.darkSteel, B); }
    // Battens across the back hold the planks together
    if (!b.place) [-0.6, 0.6].forEach((k) => {
      const y = round ? R * k : 0.28 * k + 0.02;
      const half = round ? Math.sqrt(R * R - y * y) * 0.86 : 0.23;
      b.grid(4, 9, (i, j) => { const x = ((j / 8) * 2 - 1) * half; return [c[0] + x, c[1] + y + [-0.016, -0.013, 0.013, 0.016][i], c[2] + dome(x, y + [-0.016, -0.013, 0.013, 0.016][i]) - BACK - (i === 1 || i === 2 ? 0.01 : 0.001)]; }, { surf: { ...S.wood, color: 0x553d27 }, weights: only(B), from: [c[0], c[1] + y, c[2] + 1] });
    });
    if (!round) {
      // Raised emblem cross-straps in the trim colour
      const strap = (n: number, at: (t: number, s: number) => [number, number]): void => b.grid(n, 4, (i, j) => { const [x, y] = at((i / (n - 1)) * 2 - 1, [-1, -0.9, 0.9, 1][j]); return [c[0] + x, c[1] + y, c[2] + dome(x, y) + (j === 0 || j === 3 ? -0.002 : 0.0045)]; }, { surf: S.tintTrim, weights: only(B), from: [c[0], c[1], c[2] - 1] });
      strap(2, (t, s) => [s * 0.0125, bossY - 0.02 + t * 0.3]);
      strap(9, (t, s) => [t * 0.21, bossY + s * 0.0125]);
    }
  }
  if (b.place || !hi) return;
  // Enarmes: a loop round the forearm and a strap in the fist, both running into the boards
  const A = HB.foreArmL;
  const arm = (y: number): Ring => ({ c: [0.2185, y, 0.001], rx: 0.047, rz: 0.048 });
  b.loft([arm(0.996), arm(1.0), arm(1.032), arm(1.036)].map((r, i) => (i === 1 || i === 2 ? { ...r, rx: r.rx + 0.0035, rz: r.rz + 0.0035 } : r)), q(12, 6), { surf: S.darkLeather, weights: only(A), paint: (_p, i, _j, col) => { col.multiplyScalar(i === 0 || i === 3 ? 0.6 : 1.1); } }, 'none');
  {
    const [px, py] = [HUMAN[HB.bow].at[0], HUMAN[HB.bow].at[1]];
    const n = fine ? 11 : 7;
    b.loft(Array.from({ length: n }, (_, i) => {
      const t = (i / (n - 1)) * 2 - 1;
      const bow = Math.pow(Math.abs(t), 4);
      return { c: [px + bow * 0.05, py, t * 0.066] as V3, rx: 0.0095, rz: 0.013, u: [1, 0, 0] as V3, v: [0, 1, 0] as V3 };
    }), 7, { surf: S.leather, weights: only(HB.handL) });
  }
}
