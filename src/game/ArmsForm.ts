import * as THREE from 'three';
import { SHIELD_FORMS, WEAPON_FORMS, readForm, type ShieldForm, type WeaponForm } from '../data/forms';
import type { WeaponKind } from '../data/types';
import { HB, HUMAN } from './CharacterSkeleton';
import { Builder, S, metalOf, only, type Ring, type Surface, type V3 } from './MeshBuilder';
import { LAYER } from './SurfaceArrays';
import { valueNoise } from './noise';

const { lerp } = THREE.MathUtils;
const TAU = Math.PI * 2;

/** Held gear is modelled around its bone's bind position, pointing +Y with the edge on +X. */
export function buildWeapon(b: Builder, kind: WeaponKind, hi: boolean, key?: string, fine = hi): void {
  const found = readForm(WEAPON_FORMS, key);
  const f: WeaponForm = found?.form ?? { c: '' };
  const grade = found?.grade ?? 1;
  const club = f.head === 'club';
  // Humble work keeps its iron; the best is mounted in gilt
  const fit = metalOf(grade === 0 ? (f.fit === 'brass' || f.fit === 'bronze' || f.fit === 'gilt' ? 'bronze' : 'iron') : grade === 2 && f.fit !== 'silver' ? 'gilt' : f.fit ?? 'brass');
  const edge: Surface = grade === 0 ? { ...S.blade, color: 0xb4b2ac, rough: 0.4 } : S.blade;
  const wood: Surface = f.color ? { ...S.wood, color: f.color } : S.wood;
  const q = (h: number, l: number): number => (fine ? h : hi ? Math.max(l, Math.round(h * 0.7)) : l);
  const W = HB.weapon;
  const at = (x: number, y: number, z = 0): V3 => [-0.22 + x, 0.81 + y, z];
  const long = f.len ?? 1;
  const blade = (y0: number, y1: number, w: number, t: number): void => {
    const L = y1 - y0;
    const tip = f.tip ?? 'taper';
    const bend = f.curve ?? 0;
    // Half width along the blade, by family of point
    const width = (u: number): number => {
      const end = (from: number, pow: number): number => (u < from ? 1 : Math.pow(Math.max(0, 1 - Math.pow((u - from) / (1 - from), pow)), 0.62));
      if (tip === 'leaf') return (0.66 + 0.42 * Math.pow(Math.sin(Math.min(1, u / 0.98) * Math.PI * 0.86 + 0.1), 2)) * end(0.7, 1.6);
      if (tip === 'broad') return (1 - u * 0.1) * end(0.86, 1.5);
      if (tip === 'round') return (1 - u * 0.16) * end(0.88, 2.2);
      if (tip === 'flare') return (0.82 + 0.5 * THREE.MathUtils.smoothstep(u, 0.52, 0.8)) * end(0.8, 1.3);
      if (tip === 'clip') return (0.92 + 0.12 * u) * end(0.72, 1.4);
      return (1 - u * 0.34) * end(0.82, 1.2);
    };
    const plain = !bend && tip === 'taper';
    const n = plain ? (hi ? 7 : 4) : q(15, 7);
    // Two bevels a side: the ridge runs down the middle, or along the back when one edge is ground
    const off = (u: number): number => -bend * Math.pow(u, 2) + bend * 0.16 * Math.sin(u * Math.PI);
    ([[1, 1], [1, -1], [-1, 1], [-1, -1]] as const).forEach(([sx, sz]) =>
      b.grid(n, 2, (i, j) => {
        const u = plain && n === 7 ? [0, 0.4, 0.75, 0.86, 0.94, 0.98, 1][i] : i / (n - 1);
        const k = Math.max(0.02, width(u));
        const ridge = f.single ? -0.45 * w * k : 0;
        // A single edge keeps its back thick
        const back = f.single && sx < 0;
        return at(off(u) + (j ? ridge : sx * k * w * (back ? 0.75 : 1)), y0 + L * u, (j ? sz * t : back ? sz * t * 0.7 : 0) * (1 - u * 0.35) * (u > 0.97 ? 0.3 : 1));
      }, { surf: edge, weights: only(W), from: at(off(0.5), y0 + L / 2, -sz * 0.4), paint: (_p, _i, j, c) => { c.multiplyScalar(j ? (grade === 2 ? 0.86 : 0.8) : 1.06); } })
    );
    // Gold runs a third of the way up the best blades
    if (hi && grade === 2 && L > 0.4) [1, -1].forEach((sz) => b.grid(5, 2, (i, j) => { const u = 0.02 + (i / 4) * 0.3; return at(off(u) + (f.single ? -0.3 * w : 0) + (j ? 0.0045 : -0.0045), y0 + L * u, sz * (t * 0.96 + 0.0007)); }, { surf: fit, weights: only(W), from: at(0, y0 + 0.1, -sz) }));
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
  /** Metal bands, side straps, a scrap of fur or a tassel where shaft meets head. */
  const collars = (y: number, r: number, top = y + 0.14): void => {
    if (!hi || !f.deco) return;
    const band = (yy: number, rr: number, surf: Surface): void => b.loft([-0.008, -0.006, 0.006, 0.008].map((d, i) => ({ c: at(0, yy + d), rx: rr + (i % 3 ? 0.003 : 0), rz: rr + (i % 3 ? 0.003 : 0) })), q(8, 5), { surf, weights: only(W) }, 'none');
    if (f.deco === 'bands') [0, 0.045, 0.09].forEach((d) => band(y - d, r, fit));
    if (f.deco === 'langets') [1, -1].forEach((sd) => b.box(at(0, top - 0.13, sd * (r + 0.001)), [0.011, 0.24, 0.003], fit, W));
    if (f.deco === 'fur') b.loft([[-0.05, 0.6], [-0.03, 1.5], [0.02, 1.75], [0.045, 0.8]].map(([d, k]) => ({ c: at(0, y + d), rx: r * k + 0.004, rz: r * k + 0.004 })), q(9, 6), { surf: { ...S.fur, color: 0x5a4a3a }, weights: only(W) });
  };
  /** Cloth or hair that flies from the shaft. */
  const flag = (top: number): void => {
    if (f.deco === 'tuft') {
      b.loft([[0, 0.7], [-0.03, 1.6], [-0.1, 1.9], [-0.17, 1.1], [-0.2, 0.3]].map(([d, k]) => ({ c: at(0, top + d), rx: 0.017 * k, rz: 0.017 * k })), q(9, 5), { surf: { ...S.fur, color: 0x2a1e18 }, weights: only(W), wave: (i) => i * 0.004 });
      return;
    }
    if (f.deco !== 'pennon' && f.deco !== 'triangle' && f.deco !== 'swallow') return;
    const L = f.deco === 'triangle' ? 0.36 : 0.52;
    const H = f.deco === 'triangle' ? 0.17 : 0.21;
    const rows = f.deco === 'swallow' ? 5 : 4;
    b.grid(rows, 9, (i, j) => {
      const t = j / 8;
      const v = i / (rows - 1);
      // Swallowtail: the middle of the fly is cut back
      const reach = f.deco === 'swallow' ? 1 - 0.38 * (1 - Math.abs(v * 2 - 1)) : 1;
      const slim = f.deco === 'triangle' ? 1 - t * 0.97 : f.deco === 'swallow' ? 1 : 1 - t * 0.55;
      return at(-t * L * reach, top - 0.01 - (0.5 + (v - 0.5) * slim) * H - t * 0.04);
    }, { surf: S.tintCloth, weights: only(W), from: at(0, top, -1), wave: (_i, j) => (j / 8) * 0.05 });
    if (hi) b.grid(2, 5, (i, j) => at(-(j / 4) * L * 0.5, top - 0.01 - H * (0.42 + i * 0.16) - (j / 4) * 0.02, 0.004), { surf: S.tintTrim, weights: only(W), from: at(0, top, -1), wave: (_i, j) => (j / 8) * 0.05 });
  };
  const axeHead = (y: number, k: number, shape = f.head ?? 'hatchet'): void => {
    // Upper and lower corner of the blade, and how far the edge stands out, by family
    const [up, down, out, thin] = ({ hatchet: [0.105, 0.1, 0.135, 0.035], bearded: [0.085, 0.17, 0.135, 0.032], broad: [0.13, 0.13, 0.12, 0.05], crescent: [0.165, 0.165, 0.14, 0.03], bardiche: [0.3, 0.26, 0.085, 0.03], voulge: [0.21, 0.13, 0.095, 0.075] } as Record<string, number[]>)[shape] ?? [0.105, 0.1, 0.135, 0.035];
    const rows = q(9, 5);
    [1, -1].forEach((sz) =>
      b.grid(rows, 5, (i, j) => {
        const t = j / 4;
        const v = (i / (rows - 1)) * 2 - 1;
        const s = v > 0 ? up : down;
        const fan = shape === 'broad' || shape === 'voulge' ? t : Math.pow(t, 1.7);
        const lens = thin + fan * (s - thin);
        const belly = shape === 'crescent' ? 0.055 : shape === 'bardiche' ? 0.03 : 0.03;
        return at((0.012 + t * out - v * v * t * t * belly) * k, y + v * lens * k, sz * (0.017 - t * 0.0165) * k);
      }, { surf: edge, weights: only(W), from: at(0.05, y, -sz), paint: (_p, _i, j, c) => { c.multiplyScalar([0.55, 0.62, 0.7, 0.8, 1.1][j]); } })
    );
    b.rod(at(0, y - 0.035 * k), at(0, y + 0.035 * k), 0.022 * k, 0.022 * k, 8, f.fit ? fit : S.darkSteel, W);
    // Poll at the back; inlaid lines on the best
    if (hi && shape !== 'bardiche') b.box(at(-0.028 * k, y), [0.026 * k, 0.034 * k, 0.026 * k], S.darkSteel, W);
    if (hi && grade === 2) [1, -1].forEach((sz) => b.box(at(0.055 * k, y, sz * 0.0125 * k), [0.045 * k, 0.01 * k, 0.003], fit, W));
  };
  /** Head of a spear, dart or glaive, on its socket. */
  const spearHead = (top: number, base: number): void => {
    const p = f.point ?? 'leaf';
    const L = base * long;
    const w0 = f.w ?? 0.027;
    b.rod(at(0, top - 0.06), at(0, top + 0.05), 0.0195, 0.013, q(8, 5), f.fit ? fit : S.steel, W);
    if (p === 'needle') b.rod(at(0, top + 0.03), at(0, top + 0.04 + L), 0.0125, 0.0012, 4, edge, W);
    else if (p === 'glaive') { blade(top + 0.03, top + 0.03 + L, w0, 0.008); if (hi) b.box(at(-0.01, top + 0.05), [0.07, 0.014, 0.014], fit, W); }
    else {
      const n = q(9, 5);
      ([[1, 1], [1, -1], [-1, 1], [-1, -1]] as const).forEach(([sx, sz]) => b.grid(n, 2, (i, j) => {
        const u = i / (n - 1);
        const k = p === 'diamond' ? (u < 0.4 ? 0.3 + (u / 0.4) * 0.7 : 1 - (u - 0.4) / 0.6) : p === 'broad' ? (u < 0.22 ? 0.45 + (u / 0.22) * 0.55 : 1 - Math.pow((u - 0.22) / 0.78, 1.5)) : p === 'barbed' ? 1 - Math.pow(u, 1.1) : Math.pow(Math.sin(Math.min(1, u * 0.93 + 0.09) * Math.PI), 0.8) * (1.08 - u * 0.25);
        // Barbs sweep back past the socket
        return at(j ? 0 : sx * Math.max(0.0006, k) * w0, top + 0.03 + L * u - (p === 'barbed' && !j && i === 0 ? 0.045 : 0), j ? sz * 0.0085 * (1 - u * 0.8) : 0);
      }, { surf: edge, weights: only(W), from: at(0, top + L / 2, -sz * 0.4), paint: (_p, _i, j, c) => { c.multiplyScalar(j ? 0.8 : 1.06); } }));
    }
    if (p === 'lugs') [1, -1].forEach((sd) => b.rod(at(0, top + 0.015), at(sd * 0.062, top + 0.035), 0.01, 0.004, 5, f.fit ? fit : S.steel, W));
  };
  switch (kind) {
    case 'bow': {
      // Recurve limbs ride the bow bone; the string's middle rides the nock
      const B = HB.bow;
      const c: V3 = [0.22, 0.81, 0];
      const rows = q(23, 11);
      const [half, set, recurve, stout] = f.bow ?? [0.62, 0.225, 0.07, 1];
      const spine = (t: number): V3 => {
        return [c[0], c[1] + t * half, 0.045 - set * Math.pow(Math.abs(t), 1.8) + recurve * Math.pow(Math.abs(t), 7)];
      };
      const rings: Ring[] = [];
      for (let i = 0; i < rows; i++) {
        const t = (i / (rows - 1)) * 2 - 1;
        const th = 0.017 * stout * (1 - Math.abs(t) * 0.55);
        rings.push({ c: spine(t), rx: th * 1.05, rz: th * 0.75 });
      }
      b.loft(rings, q(8, 5), { surf: wood, weights: only(B) });
      if (hi && f.lash) [-0.72, -0.5, -0.3, 0.3, 0.5, 0.72].forEach((t) => { const p = spine(t); const r0 = 0.0185 * stout * (1 - Math.abs(t) * 0.55); b.rod([p[0], p[1] - 0.011, p[2]], [p[0], p[1] + 0.011, p[2]], r0, r0, 7, grade === 2 ? fit : { ...S.leather, color: f.lash! }, B); });
      b.rod([c[0], c[1] - 0.06, 0.045], [c[0], c[1] + 0.06, 0.045], 0.021, 0.021, q(8, 5), S.leather, B);
      const tip = spine(1);
      const nock: V3 = [c[0], c[1], -0.17];
      [1, -1].forEach((sd) => {
        const e: V3 = [c[0], c[1] + sd * half * 0.985, tip[2]];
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
      b.rod(at(0, -0.22), at(0, 0.44), 0.03, 0.02, 6, wood, W, 0.8);
      const R = q(11, 7);
      const span = 0.34 * (f.prod ?? 1);
      const heavy = Math.max(1, f.prod ?? 1);
      collars(0.02, 0.026, 0.36);
      if (hi) [1, -1].forEach((sd) => b.rod(at(sd * 0.03, 0.44, 0), at(sd * 0.035, 0.53, 0), 0.006, 0.006, 5, fit, W));
      if (hi) b.rod(at(-0.035, 0.53), at(0.035, 0.53), 0.006, 0.006, 5, fit, W);
      if (hi) {
        // Nut that holds the string, and the long lever beneath that lets it go
        b.ball(at(0, 0.1, -0.026), [0.012, 0.012, 0.012], 5, 8, { ...S.string, color: 0xd8cdb4 }, W);
        b.rod(at(0, 0.09, 0.024), at(0, -0.03, 0.05), 0.0052, 0.0048, 5, fit, W);
        b.rod(at(0, -0.03, 0.05), at(0, -0.16, 0.044), 0.0048, 0.004, 5, fit, W);
      }
      b.loft(Array.from({ length: R }, (_, i) => {
        const t = (i / (R - 1)) * 2 - 1;
        return { c: at(t * span, 0.4 - t * t * 0.13), rx: 0.016 * heavy * (1.2 - Math.abs(t) * 0.6), rz: 0.013, u: [0, 1, 0] as V3, v: [0, 0, 1] as V3 };
      }), 7, { surf: S.steel, weights: only(W) });
      [1, -1].forEach((sd) => b.rod(at(sd * span * 0.97, 0.275, -0.018), at(0, 0.1, -0.026), 0.0032, 0.0032, 4, S.string, W));
      b.rod(at(0, 0.1, -0.03), at(0, 0.5, -0.03), 0.006, 0.006, 5, S.string, W);
      return;
    }
    case 'spear': case 'lance': case 'polearm_2h': case 'javelin': {
      const len = (kind === 'lance' ? 2.9 : kind === 'polearm_2h' ? 2.2 : kind === 'javelin' ? 1.25 : 2.05) * (f.haft ?? 1);
      const lo = kind === 'lance' ? -0.62 : -len * 0.38;
      const top = lo + len;
      b.rod(at(0, lo), at(0, top), kind === 'lance' ? 0.024 : 0.0155, 0.0135, q(8, 5), wood, W);
      spearHead(top, kind === 'javelin' ? 0.16 : 0.27);
      if (hi) b.rod(at(0, lo - 0.06), at(0, lo + 0.04), 0.004, 0.0175, 7, S.darkSteel, W);
      if (kind !== 'javelin') wrapGrip(-0.09, 0.09, kind === 'lance' ? 0.0195 : 0.0145);
      collars(top - 0.1, 0.0145, top);
      if (kind === 'polearm_2h' && (f.head || !f.point)) {
        axeHead(top - 0.12, 1.4, f.head ?? 'hatchet');
        b.rod(at(-0.13, top - 0.12), at(0, top - 0.08), 0.004, 0.016, 5, S.steel, W);
      }
      if (kind === 'lance' || f.deco) flag(top - 0.08);
      return;
    }
    case 'axe_1h': case 'axe_2h': case 'throwing_axe': {
      const len = (kind === 'axe_2h' ? 1.32 : kind === 'axe_1h' ? 0.72 : 0.42) * (f.haft ?? 1);
      haft(-len * 0.24, len * 0.76, 0.0155, wood);
      collars(len * 0.4, 0.0165);
      wrapGrip(kind === 'axe_2h' ? -0.17 : -0.07, kind === 'axe_2h' ? 0.17 : 0.075, 0.0155);
      if (hi && kind !== 'throwing_axe') pommel(-len * 0.24, 0.019, S.darkSteel);
      axeHead(len * 0.68, (kind === 'axe_2h' ? 1.35 : 1) * (f.w ?? 1));
      if (f.head === 'bardiche' && hi) b.rod(at(0.0, len * 0.68 - 0.24), at(0.06, len * 0.68 - 0.24), 0.011, 0.008, 6, fit, W);
      return;
    }
    case 'mace_1h': case 'mace_2h': {
      const big = kind === 'mace_2h';
      const len = (big ? 1.1 : 0.66) * (f.haft ?? 1);
      const lo = -len * 0.2;
      const y = len * 0.78;
      haft(lo, y, big ? 0.0165 : 0.0155, club || big || f.color ? wood : { ...S.wood, color: 0x5f452c });
      wrapGrip(big ? -0.17 : -0.075, big ? 0.17 : 0.085, big ? 0.0165 : 0.0155);
      pommel(lo, 0.0225, club ? S.darkSteel : f.fit ? fit : S.steel);
      collars(len * 0.42, big ? 0.0175 : 0.0165, y - 0.06);
      const R = f.w ?? 1;
      const alloy = f.fit ? fit : S.darkSteel;
      if (f.deco === 'tuft') b.loft([[0, 0.6], [-0.03, 1.7], [-0.09, 1.7], [-0.13, 0.4]].map(([d, k]) => ({ c: at(0, y - 0.06 + d), rx: 0.016 * k, rz: 0.016 * k })), q(8, 5), { surf: { ...S.fur, color: 0x2a1e18 }, weights: only(W) });
      if (f.head === 'knob') {
        b.loft([[-0.12, 0.0165], [-0.05, 0.026], [0.01, 0.041], [0.05, 0.043], [0.08, 0.028], [0.09, 0.008]].map(([dy, r]) => ({ c: at(0, y + dy), rx: r, rz: r * 0.92 })), q(10, 6), { surf: wood, weights: only(W), paint: (p, _i, _j, c) => { c.multiplyScalar(0.75 + 0.35 * valueNoise(p.x * 70, p.y * 30 + p.z * 60, 4)); } });
        return;
      }
      if (f.head === 'ball' || f.head === 'star') {
        b.ball(at(0, y), [0.043 * R, 0.046 * R, 0.043 * R], q(8, 5), q(12, 7), f.head === 'ball' ? S.darkSteel : alloy, W);
        b.loft([-0.07, -0.05, -0.04].map((d, i) => ({ c: at(0, y + d * R), rx: [0.019, 0.026, 0.02][i] * R, rz: [0.019, 0.026, 0.02][i] * R })), q(9, 5), { surf: fit, weights: only(W) }, 'none');
        const n = f.head === 'star' ? q(8, 5) : 0;
        for (let row = -1; row <= 1; row++) for (let i = 0; i < n; i++) {
          if (row && i % 2) continue;
          const a = ((i + (row ? 0.5 : 0)) / n) * Math.PI * 2;
          const [cx, cy] = [Math.cos(row * 0.8), Math.sin(row * 0.8)];
          b.rod(at(Math.cos(a) * cx * 0.036 * R, y + cy * 0.036 * R, Math.sin(a) * cx * 0.036 * R), at(Math.cos(a) * cx * 0.076 * R, y + cy * 0.076 * R, Math.sin(a) * cx * 0.076 * R), 0.0125 * R, 0.0015, 4, S.steel, W);
        }
        if (f.head === 'star') b.rod(at(0, y + 0.036 * R), at(0, y + 0.086 * R), 0.013 * R, 0.0015, 4, S.steel, W);
        else if (hi) for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; b.ball(at(Math.cos(a) * 0.04, y, Math.sin(a) * 0.04), [0.01, 0.01, 0.01], 4, 6, fit, W); }
        return;
      }
      if (f.head === 'hammer' || f.head === 'maul') {
        const m = f.head === 'maul';
        const w = m ? 0.105 : 0.06;
        const r0 = m ? 0.046 : 0.032;
        b.loft([-1, -0.86, -0.8, 0.8, 0.86, 1].map((t, i) => ({ c: at(t * w, y), rx: r0 * [0.9, 1.08, 0.86, 0.86, 1.08, 0.9][i], rz: r0 * [0.9, 1.08, 0.86, 0.86, 1.08, 0.9][i], n: m ? 5 : 2.4, u: [0, 1, 0] as V3, v: [0, 0, 1] as V3 })), q(12, 8), { surf: S.darkSteel, weights: only(W) });
        b.rod(at(0, y - 0.05), at(0, y + 0.055), 0.022, 0.018, q(8, 5), alloy, W);
        if (!m) { b.ball(at(0.062, y), [0.026, 0.034, 0.034], q(6, 4), q(9, 6), alloy, W); b.rod(at(0, y + 0.05), at(0, y + 0.1), 0.012, 0.002, 5, S.steel, W); }
        return;
      }
      if (f.head === 'ribbed') {
        // Turned bronze head with upright ribs
        const n = q(8, 6);
        b.loft([[-0.075, 0.019], [-0.055, 0.03], [0, 0.038], [0.045, 0.031], [0.062, 0.02], [0.085, 0.012], [0.1, 0.003]].map(([dy, r]) => ({ c: at(0, y + dy), rx: r, rz: r })), q(12, 7), { surf: alloy, weights: only(W) });
        for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; b.rod(at(Math.cos(a) * 0.03, y - 0.05, Math.sin(a) * 0.03), at(Math.cos(a) * 0.033, y + 0.045, Math.sin(a) * 0.033), 0.0075, 0.0075, 4, fit, W); }
        return;
      }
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
          const R1 = j ? r * R : 0.017;
          return at(ca * R1 - sa * t * sd, y + dy * (j ? 1 : 0.92), sa * R1 + ca * t * sd);
        }, { surf: S.steel, weights: only(W), from: at(ca * 0.035 + sa * sd, y, sa * 0.035 - ca * sd), paint: (_p, _i, j, c) => { c.multiplyScalar(j ? 1.1 : 0.5); } }));
      }
      return;
    }
    case 'sling': {
      // Two braided cords, a leather cradle at the bend, a stone in it
      const cord: Surface = { ...S.string, color: 0x6e5a40 };
      [1, -1].forEach((sd) => b.loft(Array.from({ length: q(6, 3) }, (_, i) => { const t = i / (q(6, 3) - 1); return { c: at(sd * (0.004 + Math.sin(t * Math.PI) * 0.018 + t * 0.026), 0.02 - t * 0.4, 0.004), rx: 0.0042, rz: 0.0042 }; }), 5, { surf: cord, weights: only(W) }));
      b.grid(q(6, 4), q(7, 4), (i, j) => { const u = (i / (q(6, 4) - 1)) * 2 - 1; const v = (j / (q(7, 4) - 1)) * 2 - 1; const r = 1 - u * u * 0.75; return at(u * 0.046, -0.385 - Math.cos(v * 1.35) * 0.034 * r, Math.sin(v * 1.35) * 0.036 * r); }, { surf: S.leather, weights: only(W), from: at(0, -0.37) });
      b.ball(at(0, -0.392), [0.027, 0.024, 0.026], q(6, 4), q(8, 6), { ...S.wood, color: 0x8a8478, layer: LAYER.plain }, W);
      if (hi) b.rod(at(-0.012, 0.03), at(0.012, 0.03), 0.009, 0.009, 6, cord, W);
      return;
    }
    case 'stones':
      b.ball(at(0, 0, 0.01), [0.036, 0.03, 0.034], 6, 8, { ...S.wood, color: 0x8a8478, layer: LAYER.plain }, W);
      return;
    case 'shield':
      return;
    default: {
      const len = (kind === 'sword_2h' ? 1.12 : kind === 'sword_bastard' ? 0.98 : kind === 'dagger' || kind === 'throwing_knife' ? 0.28 : 0.8) * long;
      const small = kind === 'dagger' || kind === 'throwing_knife';
      const grip = f.grip ?? (kind === 'sword_2h' ? 0.3 : kind === 'sword_bastard' ? 0.22 : 0.13);
      wrapGrip(0.05 - grip, 0.05, 0.012);
      const py = 0.032 - grip;
      const k = small ? 0.8 : 1;
      switch (f.pommel ?? 'ball') {
        case 'none': break;
        case 'wheel': b.loft([[-1, 0.6], [-0.7, 1], [0.7, 1], [1, 0.6]].map(([d, m]) => ({ c: at(0, py, d * 0.0125), rx: 0.0275 * m * k, rz: 0.0275 * m * k, u: [1, 0, 0] as V3, v: [0, 1, 0] as V3 })), q(12, 7), { surf: fit, weights: only(W) }); if (hi) b.ball(at(0, py, 0.012), [0.01, 0.01, 0.006], 4, 7, S.brass, W); break;
        case 'lobes': [-1, 0, 1].forEach((t) => b.ball(at(t * 0.0165 * k, py - (t ? 0 : 0.009)), [0.0125 * k, (t ? 0.0135 : 0.018) * k, 0.013 * k], q(6, 4), q(8, 5), fit, W)); b.box(at(0, py + 0.011), [0.05 * k, 0.009, 0.024], fit, W); break;
        case 'crescent': b.loft([-1, -0.5, 0, 0.5, 1].map((t) => ({ c: at(t * 0.028, py - 0.004 - (t * t) * 0.02), rx: 0.0075 * (1.2 - Math.abs(t) * 0.8), rz: 0.009, u: [0, 1, 0] as V3, v: [0, 0, 1] as V3 })), 6, { surf: fit, weights: only(W) }); break;
        // The grip of a desert sword curls over the little finger
        case 'beak': b.loft([[0.0, 0.02, 1], [-0.004, 0.004, 1.15], [0.006, -0.012, 1.2], [0.024, -0.02, 0.95], [0.04, -0.014, 0.4]].map(([x, d, m]) => ({ c: at(x, py + d), rx: 0.0145 * m, rz: 0.0125 * m })), q(9, 6), { surf: fit, weights: only(W) }); break;
        case 'cap': b.loft([[0.014, 0.9], [0, 1.05], [-0.014, 0.85], [-0.02, 0.4]].map(([d, m]) => ({ c: at(0.003, py + d), rx: 0.0165 * m, rz: 0.0145 * m })), q(9, 6), { surf: fit, weights: only(W) }); break;
        case 'ring': b.grid(q(6, 4), q(13, 8), (i, j) => { const t = (i / (q(6, 4) - 1)) * Math.PI * 2; const a = (j / (q(13, 8) - 1)) * Math.PI * 2; const r = 0.018 * k + Math.cos(t) * 0.0055; return at(Math.sin(a) * r, py - 0.01 + Math.cos(a) * r, Math.sin(t) * 0.0055); }, { surf: fit, wrap: true, weights: only(W), from: at(0, py - 0.01) }); break;
        case 'tee': b.loft([-1, -0.6, 0, 0.6, 1].map((t) => ({ c: at(t * 0.027, py + Math.abs(t) * 0.008), rx: 0.009, rz: 0.011, u: [0, 1, 0] as V3, v: [0, 0, 1] as V3 })), 7, { surf: fit, weights: only(W) }); break;
        default: b.ball(at(0, py), [0.025 * k, 0.021 * k, 0.016 * k], q(7, 5), q(10, 6), fit, W);
      }
      if (hi && grade === 2 && !small) b.ball(at(0, 0.066, 0.013), [0.0075, 0.0075, 0.005], 5, 8, { ...S.steel, color: 0xa02a22, metal: 0.1, rough: 0.15 }, W);
      const span = (small ? 0.048 : kind === 'sword_1h' ? 0.1 : 0.12) * ({ stub: 0.52, lobes: 0.62, disc: 0.55 } as Record<string, number>)[f.guard ?? ''] || (small ? 0.048 : kind === 'sword_1h' ? 0.1 : 0.12);
      const guard = f.guard ?? 'cross';
      if (guard !== 'none') {
        // Guard: thick at the tang; its arms droop, rise, curl or stay short with the family
        const rise = (t: number): number => { const m = Math.abs(t); return guard === 'down' ? m * m * 0.032 : guard === 'horn' ? Math.pow(m, 2.5) * 0.03 : guard === 'ess' ? t * m * 0.024 : m * m * 0.01; };
        const fat = guard === 'stub' || guard === 'lobes' ? 1.75 : 1;
        b.loft([-1, -0.9, -0.4, 0, 0.4, 0.9, 1].map((t) => { const m = Math.abs(t); return { c: at(t * span, 0.064 + rise(t)), rx: (0.0085 + (m > 0.8 && guard !== 'stub' ? 0.0035 : m === 0 ? 0.004 : 0)) * fat, rz: (0.0095 + (m === 0 ? 0.003 : 0)) * (fat > 1 ? 1.3 : 1), u: [0, 1, 0] as V3, v: [0, 0, 1] as V3 }; }), q(8, 4), { surf: fit, weights: only(W) });
        if (hi && (guard === 'lobes' || guard === 'horn' || guard === 'down')) [1, -1].forEach((sd) => b.ball(at(sd * span, 0.064 + rise(sd)), [0.012, 0.012, 0.012], 5, 7, fit, W));
      } else if (hi) b.loft([-0.008, -0.006, 0.006, 0.008].map((d, i) => ({ c: at(0, 0.056 + d), rx: i % 3 ? 0.019 : 0.015, rz: i % 3 ? 0.013 : 0.01 })), 8, { surf: fit, weights: only(W) }, 'none');
      blade(0.07, 0.07 + len, f.w ?? (kind === 'sword_2h' ? 0.03 : 0.0255), small ? 0.0048 : 0.0062);
    }
  }
}

/** The shield hangs from this point, on the forearm's own axis. */
export const SHIELD_AT: V3 = HUMAN[HB.shield].at;

/**
 * A dished board of planks with an iron rim and boss. Local +Z faces outward; the back rests on the
 * forearm, so the arm loop belongs to the forearm bone and the hand strap to the hand.
 */
export function buildShield(b: Builder, key: string, hi: boolean, fine = hi): void {
  const found = readForm(SHIELD_FORMS, key);
  const f: ShieldForm = found?.form ?? SHIELD_FORMS.plank;
  const grade = found?.grade ?? 1;
  const { shape } = f;
  const size = f.size ?? 1;
  const q = (h: number, l: number): number => (fine ? h : hi ? Math.max(l, Math.round(h * 0.7)) : l);
  const B = HB.shield;
  const round = shape === 'round' || shape === 'broad' || shape === 'plank';
  const plain = shape === 'plank';
  const R = round ? (shape === 'broad' ? 0.42 : plain ? 0.3 : 0.34) * size : 0;
  const flat = round ? 1 : size;
  const c: V3 = [SHIELD_AT[0], SHIELD_AT[1], round ? 0.02 : 0.0];
  const BACK = 0.011;
  const cols = q(33, 13);
  const outline = (a: number): [number, number] => {
    const [x, y] = shapeAt(a);
    return [x * flat, y * flat];
  };
  const shapeAt = (a: number): [number, number] => {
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
  const dome = (x: number, y: number): number => (round ? 0.056 * (f.dome ?? 1) * (1 - Math.pow((x * x + y * y) / (R * R), 0.85)) : 0.085 * (1 - Math.pow(x / (0.29 * flat), 2)));
  // Planks run upright, so the mesh does too: every seam is a pair of columns, every board has its own oak
  const W = round ? R : (shape === 'heater' || shape === 'kite' ? 0.27 : 0.29) * flat;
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
  const planks = round && !['hide', 'studs', 'cane'].includes(f.face) && f.rim !== 'rope' && f.boss !== 'cone';
  const accent: Surface = f.accent !== undefined ? { ...S.leather, color: f.accent, layer: planks ? LAYER.plank : LAYER.weave } : { ...S.tintTrim, layer: planks ? LAYER.plank : LAYER.weave };
  /** Boards run through the paint; sized linen shows its threads. */
  const grain = (p: THREE.Vector3): [number, number] => (planks ? [(p.y - c[1]) * 1.2, (p.x - c[0]) * 1.6 + 0.5] : [(p.y - c[1]) * 9, (p.x - c[0]) * 9]);
  // Boards show on rounds; the tall shields are faced with painted linen, which hides them
  const face = (z: number, surf: Surface, towards: number): void =>
    b.grid(rows, xs.length, (i, j) => {
      const t = i / (rows - 1);
      const x = THREE.MathUtils.clamp(xs[j], -W, W);
      const y = ends[j][0] + (ends[j][1] - ends[j][0]) * t;
      return [c[0] + x, c[1] + y, c[2] + dome(x, y) + z];
    }, {
      surf, weights: only(B), from: [c[0], c[1], c[2] - towards], flat: grain,
      paint: (p, i, j, col) => {
        const x = xs[j];
        const board = Math.min(boards - 1, Math.max(0, Math.floor(((x / W + 1) / 2) * boards)));
        const seam = fine && planks ? j % 3 !== 1 : false;
        const chip = valueNoise(p.x * 30, p.y * 22, 12);
        col.multiplyScalar(planks || towards < 0 ? (0.86 + 0.2 * valueNoise(board * 7.3, 2, 6)) * (0.84 + 0.24 * chip) : 0.84 + 0.24 * chip);
        if (seam) col.multiplyScalar(0.82);
        if (i === 0 || i === rows - 1) col.multiplyScalar(0.7);
        // Grime gathers round the boss
        if (towards > 0) col.multiplyScalar(1 - 0.35 * Math.exp(-(Math.pow(p.x - c[0], 2) + Math.pow(p.y - c[1], 2)) / 0.016));
      },
    });
  face(0, f.color !== undefined ? (f.face === 'hide' || f.face === 'spiral' ? { ...S.leather, color: f.color } : f.face === 'studs' ? metalOf('dark') : f.face === 'cane' ? { ...S.wood, color: f.color, layer: LAYER.weave, density: 7 } : { ...S.plank, color: f.color }) : { slot: 1, color: 0xffffff, rough: 0.8, metal: 0, layer: planks ? LAYER.plank : LAYER.weave, tint: 1, density: 2 }, 1);
  face(-BACK, { ...S.wood, color: 0x7a5c3e }, -1);
  /** A painted field with crisp edges, laid on the boards and never crossing the rim. */
  const paint = (n: number, m: number, at: (s: number, t: number) => [number, number], wrap = false): void =>
    b.grid(n, m, (i, j) => {
      let [x, y] = at(i / (n - 1), j / (m - 1));
      x = THREE.MathUtils.clamp(x, -W * 0.955, W * 0.955);
      const [lo, up] = reach(x + 1e-5);
      const m2 = Math.min(0.016, (up - lo) / 2);
      y = THREE.MathUtils.clamp(y, lo + m2, up - m2);
      return [c[0] + x, c[1] + y, c[2] + dome(x, y) + (hi ? 0.0032 : 0.006)];
    }, { surf: accent, wrap, weights: only(B), from: [c[0], c[1], c[2] - 1], flat: grain, paint: (p, _i, _j, col) => { col.multiplyScalar(0.76 + 0.3 * valueNoise(p.x * 34, p.y * 26, 5)); } });
  const ringOf = (r0: number, r1: number): void => paint(hi ? 3 : 2, q(33, 13), (t, a) => { const r = lerp(r0, r1, t) * R; return [Math.sin(a * TAU) * r, Math.cos(a * TAU) * r]; }, true);
  const far = round ? R : 0.7;
  const oy = round || shape === 'tower' || shape === 'pavise' ? 0 : 0.08;
  const wedge = (a0: number, a1: number, r0 = 0.02, r1 = 0.965): void => paint(q(6, 3), q(9, 4), (t, k) => { const a = lerp(a0, a1, k); const r = lerp(r0, r1, t) * far; return [Math.sin(a) * r, oy + Math.cos(a) * r]; });
  switch (f.face) {
    case 'rings': ringOf(0.36, 0.5); ringOf(0.74, 0.9); break;
    case 'cane': ringOf(0.6, 0.66); ringOf(0.84, 0.9); break;
    case 'hide': ringOf(0.7, 0.84); break;
    case 'studs': ringOf(0.72, 0.78); break;
    case 'rays': case 'gyron': for (let k = 0; k < 4; k++) wedge((k / 4) * TAU, ((k + 0.5) / 4) * TAU); break;
    case 'sun': {
      const [sx, sy] = [round ? R : 0.27 * flat, round ? R : 0.4 * flat];
      const el = (a: number, r: number): [number, number] => [Math.sin(a) * r * sx, Math.cos(a) * r * sy];
      paint(2, q(29, 13), (t, a) => el(a * TAU, lerp(0.24, 0.42, t)), true);
      const n = hi ? 12 : 8;
      for (let k = 0; k < n; k++) paint(q(5, 2), 3, (t, u) => el(((k + 0.5) / n) * TAU + (u - 0.5) * (TAU / n) * 0.74 * (1 - t * 0.96), lerp(0.47, 0.9, t)));
      break;
    }
    case 'quarters':
      if (round) { wedge(0, TAU / 4); wedge(TAU / 2, TAU * 0.75); }
      else [[0, 1], [-1, 0]].forEach(([x0, y0]) => paint(q(9, 4), q(7, 3), (t, k) => [lerp(x0, x0 + 1, k) * W, oy + (y0 === 1 ? t * 0.6 : -t * 0.75)]));
      break;
    case 'chevron': [0, 0.17].forEach((d) => paint(2, 9, (t, k) => { const x = (k * 2 - 1) * W; return [x, 0.15 * flat - d - Math.abs(x) * 0.95 - (1 - t) * 0.075]; })); break;
    case 'cross': { const w = 0.03 * flat; paint(2, q(11, 5), (t, k) => [(k * 2 - 1) * W, 0.1 + (t * 2 - 1) * w]); paint(q(13, 6), 2, (t, k) => [(k * 2 - 1) * w, lerp(-0.7, 0.5, t)]); break; }
    case 'spiral': for (let k = 0; k < 3; k++) paint(q(15, 7), hi ? 3 : 2, (t, u) => { const a = (k / 3) * TAU + t * 3.1; const r = lerp(0.24, 0.9, t) * R; const w = Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.5) * (1 - Math.pow(t, 5)) * 0.17 * R * (u * 2 - 1); return [Math.sin(a) * (r + w), Math.cos(a) * (r + w)]; }); break;
    case 'pale': if (!round) { const w = 0.014; paint(2, 7, (t, k) => [(k * 2 - 1) * W, 0.1 + (t * 2 - 1) * w]); paint(q(9, 5), 2, (t, k) => [(k * 2 - 1) * w, lerp(-0.7, 0.5, t)]); } break;
    default:
  }
  // Iron rim folded over the edge
  const rimR = q(6, 4);
  b.grid(rimR, cols, (i, j) => {
    const [ox, oy] = outline((j / (cols - 1)) * Math.PI * 2);
    const t = (i / (rimR - 1)) * Math.PI * 2;
    const l = Math.hypot(ox, oy) || 1;
    return [c[0] + ox * (1 + (Math.cos(t) * 0.0105) / l), c[1] + oy * (1 + (Math.cos(t) * 0.0105) / l), c[2] + dome(ox, oy) - BACK / 2 + Math.sin(t) * 0.0125];
  }, { surf: f.rim === 'leather' ? S.leather : f.rim === 'rope' ? { ...S.string, color: 0xa9905e, layer: LAYER.hair, density: 14 } : metalOf(grade === 2 && f.rim !== 'steel' ? 'gilt' : f.rim), wrap: true, weights: only(B), from: [c[0], c[1], c[2]], paint: (p, _i, _j, col) => { col.multiplyScalar(0.72 + 0.4 * valueNoise(p.x * 30, p.y * 30, 3)); } });
  const bossY = round || shape === 'tower' || shape === 'pavise' ? 0 : 0.1;
  const iron = metalOf(grade === 2 ? 'gilt' : f.metal ?? 'steel');
  const bz = c[2] + dome(0, bossY);
  // Boss: a flat flange nailed to the boards with a dome over the fist
  const ring = (r: number, z: number): Ring => ({ c: [c[0], c[1] + bossY, bz + z], rx: r, rz: r, u: [1, 0, 0], v: [0, 1, 0] });
  const bossPaint = (_p: THREE.Vector3, i: number, _j: number, col: THREE.Color): void => { if (hi) col.multiplyScalar([0.5, 0.95, 0.55, 0.9, 1, 1.05, 1.05][i] ?? 1); };
  if (f.boss === 'dome' || f.boss === 'flat' || f.boss === 'cone' || f.boss === 'four') {
    const m = f.boss === 'four' ? 0.62 : 1;
    const h = f.boss === 'flat' ? 0.5 : f.boss === 'cone' ? 1.9 : 1;
    b.loft([ring(0.088 * m, -0.006), ring(0.087 * m, 0.0035), ring(0.066 * m, 0.006), ring((f.boss === 'cone' ? 0.052 : 0.061) * m, 0.019 * h), ring((f.boss === 'cone' ? 0.03 : 0.047) * m, 0.036 * h), ring((f.boss === 'cone' ? 0.014 : 0.026) * m, 0.046 * h), ring(0.004, 0.051 * h)].filter((_, i) => hi || i % 2 === 0), q(16, 8), { surf: iron, weights: only(B), paint: bossPaint }, 'end');
  }
  // Four small bosses, as on the round shields of the south and the steppe
  if (f.boss === 'four') for (let k = 0; k < 4; k++) { const a = (k + 0.5) * Math.PI * 0.5; const [x, y] = [Math.sin(a) * R * 0.52, Math.cos(a) * R * 0.52]; b.ball([c[0] + x, c[1] + y, c[2] + dome(x, y) + 0.004], [0.034, 0.034, 0.02], q(6, 4), q(10, 6), iron, B); }
  if (f.boss === 'long') { b.ball([c[0], c[1], bz + 0.004], [0.052, 0.088, 0.036], q(8, 5), q(12, 7), iron, B); b.box([c[0], c[1], bz + 0.003], [0.026, 0.62 * flat, 0.012], iron, B); }
  if (f.tassels && hi) [-0.9, 0, 0.9].forEach((k) => { const a = Math.PI + k; const [x, y] = [Math.sin(a) * R * 0.96, Math.cos(a) * R * 0.96]; b.loft([[0, 0.5], [-0.03, 1.2], [-0.09, 1.5], [-0.12, 0.8]].map(([d, m]) => ({ c: [c[0] + x, c[1] + y + d, c[2] + 0.004] as V3, rx: 0.011 * m, rz: 0.011 * m })), 7, { surf: S.tintTrim, weights: only(B), wave: (i) => i * 0.004 }); });
  if (hi) {
    if (fine && f.boss !== 'none' && f.boss !== 'long' && f.boss !== 'four') for (let k = 0; k < 6; k++) { const a = ((k + 0.5) / 6) * Math.PI * 2; b.ball([c[0] + Math.sin(a) * 0.077, c[1] + bossY + Math.cos(a) * 0.077, bz + 0.003], [0.0055, 0.0055, 0.004], 3, 5, S.steel, B); }
    if (fine && round) for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; const r = R - 0.022; b.ball([c[0] + Math.sin(a) * r, c[1] + Math.cos(a) * r, c[2] + dome(Math.sin(a) * r, Math.cos(a) * r) + 0.002], [0.006, 0.006, 0.0045], 3, 5, S.darkSteel, B); }
    // Battens across the back hold the planks together
    if (!b.place) [-0.6, 0.6].forEach((k) => {
      const y = round ? R * k : 0.28 * k + 0.02;
      const half = round ? Math.sqrt(R * R - y * y) * 0.86 : 0.23 * flat;
      b.grid(4, 9, (i, j) => { const x = ((j / 8) * 2 - 1) * half; return [c[0] + x, c[1] + y + [-0.016, -0.013, 0.013, 0.016][i], c[2] + dome(x, y + [-0.016, -0.013, 0.013, 0.016][i]) - BACK - (i === 1 || i === 2 ? 0.01 : 0.001)]; }, { surf: { ...S.wood, color: 0x553d27 }, weights: only(B), from: [c[0], c[1] + y, c[2] + 1] });
    });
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
