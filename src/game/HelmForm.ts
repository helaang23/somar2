import * as THREE from 'three';
import type { Grade, HelmForm } from '../data/forms';
import { HB } from './CharacterSkeleton';
import { Builder, S, metalOf, only, type Surface, type V3 } from './MeshBuilder';
import { LAYER } from './SurfaceArrays';

const { lerp, clamp } = THREE.MathUtils;
const CY = 1.7;
type Profile = [height: number, radius: number][];
/** Bowl shapes as turned profiles, from the brow band up. */
const SKULLS: Record<NonNullable<HelmForm['skull']>, Profile> = {
  bowl: [[0.018, 0.1], [0.055, 0.1], [0.095, 0.089], [0.125, 0.065], [0.142, 0.032], [0.147, 0.006]],
  ridge: [[0.018, 0.1], [0.055, 0.1], [0.097, 0.09], [0.13, 0.066], [0.15, 0.034], [0.156, 0.006]],
  cone: [[0.018, 0.1], [0.06, 0.098], [0.105, 0.083], [0.145, 0.058], [0.18, 0.03], [0.205, 0.008]],
  spire: [[0.018, 0.1], [0.07, 0.097], [0.12, 0.08], [0.165, 0.05], [0.2, 0.024], [0.235, 0.012], [0.285, 0.004]],
  onion: [[0.018, 0.099], [0.05, 0.106], [0.085, 0.107], [0.12, 0.092], [0.15, 0.06], [0.172, 0.03], [0.195, 0.014], [0.22, 0.005]],
  bascinet: [[0.0, 0.103], [0.05, 0.103], [0.1, 0.09], [0.145, 0.06], [0.178, 0.028], [0.198, 0.006]],
  flat: [[-0.135, 0.107], [-0.06, 0.114], [0.03, 0.117], [0.1, 0.112], [0.128, 0.104], [0.134, 0.06], [0.136, 0.004]],
  sugar: [[-0.14, 0.1], [-0.06, 0.112], [0.03, 0.115], [0.1, 0.1], [0.155, 0.068], [0.2, 0.034], [0.222, 0.006]],
  kettle: [[0.03, 0.101], [0.07, 0.1], [0.105, 0.088], [0.135, 0.06], [0.15, 0.03], [0.155, 0.006]],
  cap: [[0.01, 0.1], [0.05, 0.102], [0.095, 0.094], [0.128, 0.068], [0.144, 0.034], [0.148, 0.006]],
  straw: [[0.03, 0.1], [0.07, 0.098], [0.105, 0.09], [0.125, 0.07], [0.132, 0.006]],
  coif: [[-0.012, 0.098], [0.035, 0.1], [0.075, 0.097], [0.112, 0.081], [0.136, 0.049], [0.145, 0.006]],
};
const radiusAt = (p: Profile, y: number): number => { let i = 0; while (i < p.length - 2 && y > p[i + 1][0]) i++; return lerp(p[i][1], p[i + 1][1], clamp((y - p[i][0]) / (p[i + 1][0] - p[i][0]), 0, 1)); };

/** A helmet put together from a bowl, a face, something hanging behind and something on top. */
export function buildHelm(b: Builder, f: HelmForm, grade: Grade, hi: boolean, fine: boolean): void {
  const q = (h: number, l: number): number => (fine ? h : hi ? Math.max(l, Math.round(h * 0.75)) : l);
  const H = HB.head;
  const seg = q(24, 10);
  const Z = 1.13;
  const skull = SKULLS[f.skull ?? 'bowl'];
  const hard = !!f.metal && f.skull !== 'coif';
  const metal = metalOf(f.metal === undefined ? 'steel' : grade === 0 && f.metal !== 'bronze' ? 'iron' : f.metal);
  const trimAs = (m: string | undefined): Surface => (m === 'fur' ? { ...S.fur, color: 0x5a4636 } : m === 'leather' ? { ...S.leather, color: 0x4a3526 } : metalOf(grade === 2 ? 'gilt' : grade === 0 ? 'bronze' : ((m as 'steel') ?? 'brass')));
  const shell: Surface = hard ? metal : f.skull === 'coif' ? (f.curtain === 'mail' ? metalOf('steel', LAYER.mail) : metalOf(f.metal ?? 'steel', LAYER.lamellar)) : f.skull === 'straw' ? { ...S.string, color: f.color ?? 0xc2a25c, layer: LAYER.weave, density: 12 } : f.color !== undefined && (f.style === 'conical' || f.skull === 'cone') ? { ...S.leather, color: f.color, rough: f.style === 'conical' ? 0.3 : 0.7 } : { ...S.darkCloth, color: f.color ?? 0x6b5338 };
  const lathe = (prof: Profile, surf: Surface, cap: 'end' | 'none' = 'none', oz = 0): void => b.loft(prof.map(([y, r]) => ({ c: [0, CY + y, oz + 0.004] as V3, rx: r, rz: r * Z })), seg, { surf, weights: only(H) }, cap);
  const at = (a: number, y: number, r: number): V3 => [Math.sin(a) * r, CY + y, Math.cos(a) * r * Z + 0.004];
  const hang = (surf: Surface, y0: number, y1: number, r0: number, r1: number, open: number): void => {
    const R = q(7, 3);
    const C = q(19, 9);
    b.grid(R, C, (i, j) => {
      const t = i / (R - 1);
      const a = Math.PI + ((j / (C - 1)) * 2 - 1) * (Math.PI - open);
      return [Math.sin(a) * lerp(r0, r1, t * t * 0.6 + t * 0.4), CY + lerp(y0, y1, t), Math.cos(a) * lerp(r0, r1, t * t * 0.6 + t * 0.4) * 1.1 + 0.002];
    }, { surf, weights: (p) => [H, HB.chest, clamp((1.515 - p.y) * 6, 0, 0.7)], from: [0, CY - 0.05, 0], paint: (_p, i, _j, c) => { c.multiplyScalar(i === R - 1 ? 0.65 : 1); } });
  };
  /** Bent rod in the plane that splits the head, or beside it. */
  const horn = (pts: V3[], r0: number, r1: number, surf: Surface): void => { for (let i = 0; i < pts.length - 1; i++) { const n = pts.length - 1; b.rod([pts[i][0], CY + pts[i][1], pts[i][2]], [pts[i + 1][0], CY + pts[i + 1][1], pts[i + 1][2]], lerp(r0, r1, i / n), lerp(r0, r1, (i + 1) / n), q(7, 4), surf, H); } };

  lathe(skull, shell, 'end');
  if (f.skull === 'kettle' || f.skull === 'straw') {
    const wide = f.skull === 'straw' ? 0.19 : 0.158;
    lathe([[0.036, 0.1], [0.03, wide * 0.85], [0.014, wide], [0.009, wide - 0.003], [0.022, wide * 0.8], [0.026, 0.098]], shell);
    if (f.skull === 'straw') lathe([[0.034, 0.102], [0.05, 0.103], [0.054, 0.1]], { ...S.darkLeather });
  } else if (f.rim === 'fur') lathe([[-0.002, 0.099], [0.004, 0.113], [0.026, 0.12], [0.048, 0.114], [0.054, 0.1]], trimAs('fur'));
  else if (hard || f.rim) lathe([[0.004, 0.1015], [0.007, 0.1065], [0.031, 0.1065], [0.034, 0.1015]].map(([y, r]) => (f.style === 'great' ? [y - 0.012, r + 0.0135] : [y, r]) as [number, number]), trimAs(f.rim ?? f.bands));
  // Plates riveted between bands, or the comb of a ridge helm
  if (f.bands && f.style !== 'great' && hi) {
    const ridge = f.skull === 'ridge';
    const top = skull[skull.length - 1][0];
    (ridge ? [0] : [0, Math.PI / 2]).forEach((turn) => b.grid(q(17, 9), 3, (i, j) => {
      const t = (i / (q(17, 9) - 1)) * 2 - 1;
      const y = lerp(0.03, top + 0.001, Math.sqrt(1 - t * t));
      const r = radiusAt(skull, y) * Math.sign(t || 1) * (Math.abs(t) < 0.02 ? 0 : 1);
      const w = (j - 1) * (ridge ? 0.006 : 0.0095);
      const lift = 1 + (ridge ? 0.05 : 0.022) + (j === 1 ? (ridge ? 0.09 : 0.012) : 0);
      return [Math.sin(turn) * r * lift + Math.cos(turn) * w, CY + y + (ridge && j === 1 ? 0.012 : 0.0015), Math.cos(turn) * r * Z * lift - Math.sin(turn) * w + 0.004];
    }, { surf: trimAs(f.bands), weights: only(H), from: [0, CY, 0] }));
  }
  if (f.wrap) {
    // A cloth band wound aslant round the brow
    [0, 1].forEach((w) => b.grid(q(8, 5), seg + 1, (i, j) => {
      const t = (i / (q(8, 5) - 1)) * Math.PI * 2;
      const a = (j / seg) * Math.PI * 2;
      const r = 0.103 + Math.cos(t) * 0.0165;
      return [Math.sin(a) * r, CY + 0.024 + w * 0.024 + Math.sin(t) * 0.0155 + Math.sin(a + w * 2.4) * 0.008, Math.cos(a) * r * Z];
    }, { surf: w ? S.linen : S.tintCloth, wrap: true, weights: only(H), from: [0, CY + 0.035, 0], paint: (_p, i, _j, c) => { c.multiplyScalar(i === 0 || i === q(8, 5) - 1 ? 0.6 : 1); } }));
  }
  if (f.curtain && f.style !== 'great') {
    const open = f.face === 'cheeks' ? 1.2 : f.skull === 'bascinet' || f.skull === 'coif' ? 0.72 : 0.66;
    const surf = f.curtain === 'mail' ? metalOf(f.metal === 'dark' ? 'dark' : 'steel', LAYER.mail) : f.curtain === 'lamellar' || f.curtain === 'scale' ? metalOf(f.metal === 'gilt' ? 'gilt' : f.metal ?? 'dark', LAYER.lamellar) : f.curtain === 'fur' ? { ...S.fur, color: f.color ?? 0x5a4636 } : f.curtain === 'leather' ? { ...S.leather, color: f.color ?? 0x5a3a24 } : f.curtain === 'quilt' ? S.quilt : S.linen;
    hang(surf, 0.012, f.curtain === 'leather' ? -0.12 : f.curtain === 'lamellar' || f.curtain === 'scale' ? -0.165 : -0.19, 0.1, f.curtain === 'lamellar' ? 0.156 : 0.146, open);
    // Chain is drawn close under the chin of a bascinet or a hood of mail
    if (f.skull === 'bascinet' || f.skull === 'coif') b.grid(q(5, 3), q(11, 6), (i, j) => { const t = i / (q(5, 3) - 1); const a = ((j / (q(11, 6) - 1)) * 2 - 1) * 0.85; const r = lerp(0.092, 0.135, t); return [Math.sin(a) * r, CY - 0.112 - t * 0.075 - Math.cos(a) * 0.012, Math.cos(a) * r * 1.08 + 0.006]; }, { surf, weights: (p) => [H, HB.chest, clamp((1.515 - p.y) * 6, 0, 0.7)], from: [0, CY - 0.13, 0] });
  } else if (f.style === 'great') hang(f.curtain === 'lamellar' ? metalOf('bronze', LAYER.lamellar) : metalOf('steel', LAYER.mail), -0.1, -0.2, 0.106, 0.15, 0.4);

  const dark: Surface = { ...S.darkSteel, color: 0x08080a, metal: 0, rough: 1 };
  if (f.face === 'nasal') b.box([0, CY - 0.014, 0.121], [0.019, 0.086, 0.01], f.bands ? trimAs(f.bands) : shell, H, new THREE.Euler(-0.1, 0, 0));
  if (f.face === 'spectacle' || f.face === 'goggle') {
    const m = trimAs(f.rim ?? f.bands ?? f.metal);
    [1, -1].forEach((sd) => b.grid(q(7, 4), q(15, 8), (i, j) => {
      const t = (i / (q(7, 4) - 1)) * Math.PI * 2;
      const a = (j / (q(15, 8) - 1)) * Math.PI * 2;
      const r = 0.0245 + Math.cos(t) * (f.face === 'goggle' ? 0.0072 : 0.0055);
      const x = sd * 0.033 + Math.sin(a) * r;
      // Only the brow half of a goggle helm is closed
      return [x, CY + 0.006 + Math.cos(a) * r * 0.92, 0.113 - Math.abs(x) * 0.35 + Math.sin(t) * 0.006];
    }, { surf: m, wrap: true, weights: only(H), from: [sd * 0.033, CY + 0.006, 0.1] }));
    b.box([0, CY - 0.024, 0.126], [0.014, 0.058, 0.009], m, H, new THREE.Euler(-0.1, 0, 0));
    if (hi && f.face === 'spectacle') [1, -1].forEach((sd) => b.box([sd * 0.035, CY + 0.036, 0.108], [0.05, 0.009, 0.012], m, H, new THREE.Euler(0, sd * 0.35, sd * -0.12)));
  }
  if (f.face === 'cheeks') [1, -1].forEach((sd) => b.grid(q(7, 3), q(6, 3), (i, j) => {
    const t = i / (q(7, 3) - 1);
    const a = sd * (0.62 + (j / (q(6, 3) - 1)) * 0.86 * (1 - t * 0.4));
    return [Math.sin(a) * (0.0965 - t * 0.006), CY + 0.012 - t * 0.108, Math.cos(a) * 0.106 + 0.006];
  }, { surf: shell, weights: only(H), from: [0, CY - 0.04, 0], paint: (_p, i, j, c) => { c.multiplyScalar(i === 0 || j === 0 ? 0.7 : 1); } }));
  if (f.face === 'mask') {
    // A calm silver face
    b.grid(q(15, 7), q(15, 7), (i, j) => {
      const v = 1 - (i / (q(15, 7) - 1)) * 2;
      const a = ((j / (q(15, 7) - 1)) * 2 - 1) * 1.35;
      const y = v * 0.075 - 0.035;
      const g = (x0: number, y0: number, sx: number, sy: number): number => Math.exp(-Math.pow((a - x0) / sx, 2) - Math.pow((y - y0) / sy, 2));
      const r = 0.1 - Math.max(0, -y - 0.05) * 0.35 + g(0, -0.028, 0.13, 0.026) * 0.02 + g(0, -0.105, 0.24, 0.014) * 0.007 - (g(0.34, 0.002, 0.16, 0.011) + g(-0.34, 0.002, 0.16, 0.011)) * 0.01;
      return [Math.sin(a) * r, CY + y, Math.cos(a) * r * 1.17 + 0.006];
    }, { surf: metal, weights: only(H), from: [0, CY - 0.03, 0] });
    [1, -1].forEach((sd) => b.box([sd * 0.034, CY + 0.001, 0.109], [0.026, 0.0065, 0.012], dark, H, new THREE.Euler(0, sd * 0.32, 0)));
    b.box([0, CY - 0.074, 0.118], [0.03, 0.0045, 0.01], dark, H);
  }
  if (f.face === 'visor') {
    b.box([0, CY + 0.018, 0.133], [0.18, 0.011, 0.012], dark, H);
    b.box([0, CY - 0.045, 0.137], [0.018, 0.17, 0.012], trimAs(f.bands), H);
    b.box([0, CY + 0.036, 0.135], [0.17, 0.015, 0.012], trimAs(f.bands), H);
    if (hi) for (let i = 0; i < 12; i++) b.ball([(i % 2 ? 1 : -1) * (0.028 + (i >> 2) * 0.017), CY - 0.045 - ((i >> 1) % 2) * 0.028, 0.129 - (i >> 2) * 0.006], [0.0045, 0.0045, 0.004], 4, 6, dark, H);
  }

  const peak = skull[skull.length - 1][0];
  switch (f.top) {
    case 'finial': b.ball([0, CY + peak - 0.004, 0.004], [0.012, 0.012, 0.012], 5, 8, trimAs(f.bands ?? f.rim), H); b.rod([0, CY + peak, 0.004], [0, CY + peak + 0.055, 0.004], 0.006, 0.001, 6, trimAs(f.bands ?? f.rim), H); break;
    case 'plume': b.rod([0, CY + peak - 0.01, 0.004], [0, CY + peak + 0.03, 0.004], 0.009, 0.008, 7, trimAs('brass'), H); b.grid(q(8, 4), 5, (i, j) => { const t = i / (q(8, 4) - 1); return [(j - 2) * 0.011 * Math.sin(0.4 + t * 2.4), CY + peak + 0.02 + Math.sin(t * 2.2) * 0.12, -t * 0.13]; }, { surf: { ...S.tintCloth, layer: LAYER.hair, density: 9 }, weights: only(H), from: [0, CY, 0.05], wave: (i) => i * 0.003 }); break;
    case 'horsetail': b.rod([0, CY + peak - 0.01, 0.004], [0, CY + peak + 0.045, 0.0], 0.009, 0.007, 7, trimAs('brass'), H); b.loft([[0, 0.045, 0], [0.004, 0.06, -0.03], [0.004, 0.03, -0.08], [0, -0.05, -0.115], [0, -0.16, -0.125], [0, -0.23, -0.12]].map(([x, y, z], i) => ({ c: [x, CY + peak + y, z] as V3, rx: [0.008, 0.02, 0.026, 0.028, 0.021, 0.004][i], rz: [0.008, 0.016, 0.02, 0.022, 0.018, 0.004][i] })), q(9, 5), { surf: { ...S.fur, color: 0x231811 }, weights: only(H), wave: (i) => i * 0.005 }); break;
    case 'crest': case 'cross_crest': {
      const cross = f.top === 'cross_crest';
      const C = q(21, 9);
      [1, -1].forEach((sd) => b.grid(q(5, 3), C, (i, j) => {
        const a = cross ? ((j / (C - 1)) * 2 - 1) * 1.35 : -1.2 + (j / (C - 1)) * 2.95;
        const t = i / (q(5, 3) - 1);
        const r = 0.15 + t * (0.075 + Math.sin(j * 1.7) * 0.003);
        const off = sd * 0.009 * (1 - t * 0.6);
        return cross ? [Math.sin(a) * r * 0.86, CY + 0.012 + Math.cos(a) * r, off] : [off, CY + 0.012 + Math.cos(a) * r, -Math.sin(a) * r * 1.0 + 0.004];
      }, { surf: { ...S.tintCloth, layer: LAYER.hair, density: 9 }, weights: only(H), from: cross ? [0, CY + 0.1, -sd] : [-sd, CY + 0.1, 0], wave: (i) => i * 0.002 }));
      if (hi) b.box([0, CY + 0.157, 0], cross ? [0.14, 0.016, 0.02] : [0.02, 0.016, 0.14], trimAs('brass'), H);
      break;
    }
    case 'antlers': [1, -1].forEach((sd) => {
      const bone: Surface = { ...S.string, color: 0xb9a684 };
      horn([[sd * 0.065, 0.1, 0.02], [sd * 0.12, 0.17, 0.0], [sd * 0.15, 0.25, -0.02], [sd * 0.135, 0.34, 0.0]], 0.013, 0.004, bone);
      horn([[sd * 0.12, 0.17, 0.0], [sd * 0.13, 0.2, 0.07]], 0.009, 0.002, bone);
      horn([[sd * 0.148, 0.245, -0.02], [sd * 0.2, 0.31, -0.01]], 0.008, 0.002, bone);
    }); break;
    case 'boar': { const g = trimAs('gilt'); b.loft([[0.07, 0.008], [0.05, 0.016], [0.015, 0.02], [-0.03, 0.021], [-0.062, 0.012]].map(([z, r], i) => ({ c: [0, CY + peak + 0.022 + (i === 0 ? -0.004 : 0), z] as V3, rx: r * 0.75, rz: r, u: [1, 0, 0] as V3, v: [0, 1, 0] as V3 })), q(9, 6), { surf: g, weights: only(H) }); [0.04, -0.045].forEach((z) => [1, -1].forEach((sd) => b.rod([sd * 0.01, CY + peak + 0.02, z], [sd * 0.013, CY + peak - 0.008, z], 0.005, 0.004, 4, g, H))); b.grid(3, 7, (i, j) => [(i - 1) * 0.002, CY + peak + 0.036 + (i === 1 ? 0.018 : 0) , 0.03 - j * 0.013], { surf: g, weights: only(H), from: [0, CY, 0] }); break; }
    case 'tassels': [0.75, 2.2, -0.75, -2.2].forEach((a) => { const [x, , z] = at(a, 0, 0.108); b.loft([[0.03, 0.6], [0, 1.2], [-0.07, 1.6], [-0.1, 0.7]].map(([d, k]) => ({ c: [x, CY + d, z] as V3, rx: 0.0085 * k, rz: 0.0085 * k })), 6, { surf: S.tintCloth, weights: only(H), wave: (i) => i * 0.003 }); }); b.ball([0, CY + peak, 0.004], [0.011, 0.011, 0.011], 5, 7, trimAs('brass'), H); break;
    case 'ears': [1, -1].forEach((sd) => b.rod([sd * 0.062, CY + 0.115, 0.03], [sd * 0.078, CY + 0.175, 0.025], 0.024, 0.005, 6, { ...S.fur, color: f.color ?? 0x5c564e }, H, 0.5)); b.loft([{ c: [0, CY + 0.075, 0.1], rx: 0.045, rz: 0.03 }, { c: [0, CY + 0.055, 0.135], rx: 0.028, rz: 0.018 }, { c: [0, CY + 0.045, 0.15], rx: 0.012, rz: 0.008 }], q(9, 6), { surf: { ...S.fur, color: f.color ?? 0x5c564e }, weights: only(H) }); break;
    case 'laurel': for (let i = 0; i < q(16, 8); i++) { const a = ((i + 0.5) / q(16, 8)) * Math.PI * 2; if (Math.abs(a - Math.PI) < 0.2) continue; const p = at(a, 0.03, 0.106); const d = a < Math.PI ? -1 : 1; b.box([p[0], p[1] + (i % 2 ? 0.008 : -0.004), p[2]], [0.034, 0.013, 0.004], grade === 2 ? metalOf('gilt') : { ...S.darkCloth, color: 0x4f6b38 }, H, new THREE.Euler(0, a, d * 0.45)); } break;
    case 'knot': b.ball([0, CY + peak + 0.006, 0.004], [0.019, 0.015, 0.019], 6, 9, hard ? trimAs(f.bands ?? f.rim) : S.tintCloth, H); break;
    default:
  }
  // Rivets along the brow, a jewel for the best
  if (fine && hard && f.style !== 'great') for (let i = 0; i < 12; i++) b.ball(at((i / 12) * Math.PI * 2, 0.019, 0.107), [0.0038, 0.0038, 0.0038], 3, 5, S.steel, H);
  if (hi && grade === 2 && hard && f.style !== 'great') b.ball(at(0, 0.02, 0.1085), [0.009, 0.009, 0.005], 5, 8, { ...S.steel, color: 0x9a2a22, metal: 0.1, rough: 0.15 }, H);
}
