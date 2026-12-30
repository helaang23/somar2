import * as THREE from 'three';
import { BODY_FORMS, CAPE_FORMS, HAND_FORMS, LEG_FORMS, readForm, type BodyForm, type CapeForm, type Grade, type HandForm, type LegForm, type Metal } from '../data/forms';
import { CULTURE_STYLE_GUIDES, rankForms } from '../data/styleGuides';
import { armIn, armOf, bell, buildHand, crease, legIn, robeW, skirtW, torsoRings, torsoW, worn, type Paint } from './BodyForm';
import type { BodyLook, HumanSpec } from './CharacterGeometry';
import { HB } from './CharacterSkeleton';
import { S, joint, metalOf, only, type Builder, type Ring, type Surface, type V3 } from './MeshBuilder';
import { valueNoise } from './noise';
import { LAYER } from './SurfaceArrays';

const { clamp, lerp, smoothstep } = THREE.MathUtils;

/** What a figure wears, whoever chose it: named pieces, a civilian's plain look, or his rank and realm. */
interface Dress { body: BodyForm; grade: Grade; cape: CapeForm | null; hands: HandForm; handGrade: Grade; legs: LegForm; legGrade: Grade }
const PLAIN_BODY: Record<BodyLook, BodyForm> = {
  tunic: { c: '', base: 'tunic' }, robe: { c: '', base: 'robe', hem: 'ankle', add: ['sash', 'overlap'] }, gambeson: BODY_FORMS.padded, leather: BODY_FORMS.jerkin,
  mail: BODY_FORMS.hauberk, lamellar: { c: '', base: 'lamellar', metal: 'steel', hem: 'knee', add: ['collar'] }, plate: BODY_FORMS.plate, gilded: { c: '', base: 'lamellar', metal: 'gilt', hem: 'knee', add: ['collar', 'spaulders'] },
};
function dressOf(spec: HumanSpec): Dress {
  const { look } = spec;
  const f = spec.forms ?? (look ? {} : rankForms(spec.culture, spec.tier));
  const body = readForm(BODY_FORMS, f.body);
  const cape = readForm(CAPE_FORMS, f.cape);
  const hands = readForm(HAND_FORMS, f.hands);
  const legs = readForm(LEG_FORMS, f.legs);
  const g = (spec.tier >= 5 ? 2 : spec.tier >= 3 ? 1 : 0) as Grade;
  return {
    body: body?.form ?? PLAIN_BODY[look?.body ?? 'tunic'], grade: body?.grade ?? (look?.body === 'gilded' ? 2 : g),
    cape: cape?.form ?? (look && look.cape !== 'none' ? { c: '', base: look.cape, metal: look.cape === 'pauldrons' ? 'gilt' : undefined } : null),
    hands: hands?.form ?? { c: '', base: look?.hands ?? 'bare' }, handGrade: hands?.grade ?? g,
    legs: legs?.form ?? { c: '', base: look?.legs ?? 'shoes' }, legGrade: legs?.grade ?? g,
  };
}

/** Undyed and dyed stuffs that are not the side's own colour. */
const cloth = (color: number): Surface => ({ ...S.linen, color });
const HEMS = { short: 0.73, knee: 0.52, long: 0.38, ankle: 0.21 } as const;
/** Trousers and hose as the realms wear them. */
const HOSE: Record<string, number> = { aurelia: 0x54483a, brevand: 0x3c3f46, qazari: 0x6e5c42, gaeloc: 0x4c4a34, volgrad: 0x45433f, khorgan: 0x3d2b22, skarheim: 0x3f474a };

/** Everything below the jaw, built in the order it is put on: shirt and hose, armour, belt and skirts, shoulders and cloaks. */
export function buildBody(b: Builder, spec: HumanSpec, skin: Surface): void {
  const hi = spec.lod === 0;
  // Menus and portraits get every stitch; the same body in town or battle keeps the shape with fewer points
  const fine = hi && !!spec.fine;
  const q = (h: number, l: number): number => (fine ? h : hi ? Math.max(l, Math.round(h * 0.68)) : l);
  const { look } = spec;
  const d = dressOf(spec);
  const { base, add = [] } = d.body;
  const has = (k: NonNullable<BodyForm['add']>[number]): boolean => add.includes(k);
  const guide = CULTURE_STYLE_GUIDES[spec.culture];
  const girth = spec.girth ?? 1;
  const brawn = 1 + (spec.muscle ?? 0) * 0.075;
  const fem = spec.female ? 1 : 0;

  // ---- What it is made of
  const soldier = !look;
  const metal: Metal = d.body.metal ?? (d.grade === 0 ? 'iron' : guide.materials.armour);
  const own = d.grade === 2 && metal !== 'gilt' && metal !== 'silver' ? metal : metal;
  const trimMetal: Metal = d.grade === 2 ? 'gilt' : d.grade === 1 ? guide.materials.trim : 'iron';
  const trim = metalOf(trimMetal);
  const armoured = base === 'mail' || base === 'lamellar' || base === 'plate';
  const scaly = spec.culture === 'gaeloc' || (d.body.c === 'aurelia' && has('overlap')) || spec.culture === 'volgrad' && has('furcollar');
  const mail = metalOf(d.body.base === 'mail' && metal === 'dark' ? 'dark' : d.grade === 0 ? 'iron' : 'steel', LAYER.mail);
  const plates: Surface = d.body.color !== undefined ? { ...S.leather, color: d.body.color, rough: 0.42, layer: scaly ? LAYER.scale : LAYER.lamellar, density: 4.2 } : { ...metalOf(own, scaly ? LAYER.scale : LAYER.lamellar), density: 4.2 };
  const hideOf = (color: number): Surface => ({ ...S.leather, color });
  const shellSurf: Surface = base === 'lamellar' ? plates : base === 'mail' || base === 'plate' ? mail
    : base === 'leather' ? (has('rivets') || has('studs') ? { ...S.brigandine, color: d.body.color ?? 0x4a3526 } : hideOf(d.body.color ?? 0x5c4230))
      : base === 'gambeson' ? (d.body.color !== undefined ? { ...S.quilt, color: d.body.color } : soldier ? S.tintQuilt : S.quilt)
        : base === 'robe' ? S.tintCloth : d.body.color !== undefined ? cloth(d.body.color) : S.tintCloth;
  const soft = !armoured && base !== 'leather';
  // Under a vest the shirt shows; in the field it carries the side's colour
  const shirt: Surface = soft ? shellSurf : base === 'leather' ? (soldier || spec.forms ? S.tintCloth : S.linen) : base === 'lamellar' && d.grade === 0 ? S.tintQuilt : mail;

  // ---- Torso
  const torso = (grow: number): Ring[] => torsoRings(girth, brawn, fem, grow);
  const thick = base === 'gambeson' ? 0.016 : base === 'lamellar' ? 0.017 : armoured ? 0.012 : base === 'leather' ? 0.011 : 0.006;
  // Cloth blouses over the belt instead of being painted on
  const shell = torso(thick).map((r) => (r.c[1] === 1.09 ? { ...r, rx: r.rx + (soft ? 0.009 : 0.004), rz: r.rz + (soft ? 0.008 : 0.004), back: r.back! + (soft ? 0.008 : 0.004) } : soft && r.c[1] === 1.03 ? { ...r, rx: r.rx + 0.005, rz: r.rz + 0.004 } : r));
  const torsoPaint: Paint = (p, _i, _j, c) => {
    const ax = Math.abs(p.x);
    let k = worn(p);
    k *= 1 - 0.45 * bell(ax - 0.185, 0.035) * bell(p.y - 1.3, 0.075); // under the arm
    k *= 1 - 0.45 * smoothstep(1.085 - p.y, 0, 0.055); // above the belt
    k *= 1 - 0.35 * smoothstep(p.y, 1.472, 1.505); // under the collar
    if (soft) k *= crease(p, 1.1, 0.06, 0.3) * (1 - 0.16 * bell(p.x, 0.02) * smoothstep(p.z, 0, 0.08) * bell(p.y - 1.34, 0.09));
    c.multiplyScalar(k);
  };
  b.loft(hi ? shell : shell.filter((_, i) => ![0, 3, 5, 10, 12].includes(i)), q(24, 10), { surf: shellSurf, weights: torsoW, paint: torsoPaint }, 'start');

  /** Radius of the body at a height, for things worn on top. */
  type Prof = (y: number, k: 'rx' | 'rz' | 'back') => number;
  const profile = (off: number): Prof => {
    const rs = torso(off);
    return (y, k) => {
      let i = 0;
      while (i < rs.length - 2 && y > rs[i + 1].c[1]) i++;
      return lerp(rs[i][k]!, rs[i + 1][k]!, clamp((y - rs[i].c[1]) / (rs[i + 1].c[1] - rs[i].c[1]), 0, 1));
    };
  };
  const onBody = (r: Prof, y: number, a: number, more = 0): V3 => {
    const e = 2 / 2.35;
    const s = Math.sin(a);
    const c = Math.cos(a);
    return [Math.sign(s) * Math.pow(Math.abs(s), e) * (r(y, 'rx') + more), y, Math.sign(c) * Math.pow(Math.abs(c), e) * (r(y, c < 0 ? 'back' : 'rz') + more)];
  };
  const over = profile(thick);
  /** A strap, sash or fold of cloth lying on the body along `path` (height, angle). */
  const strap = (path: [number, number][], half: number, lift: number, surf: Surface, n: number, o: { cols?: number; folds?: number; edge?: number } = {}): void => {
    const cols = o.cols ?? 3;
    const at = (t: number): [number, number] => { const k = clamp(t, 0, 1) * (path.length - 1); const i = Math.min(path.length - 2, Math.floor(k)); return [lerp(path[i][0], path[i + 1][0], k - i), lerp(path[i][1], path[i + 1][1], k - i)]; };
    b.grid(n, cols, (i, j) => {
      const t = i / (n - 1);
      const [y, a] = at(t);
      const [y0, a0] = at(t - 0.03);
      const [y1, a1] = at(t + 0.03);
      const dy = y1 - y0;
      const da = (a1 - a0) * 0.155;
      const len = Math.hypot(dy, da) || 1;
      const u = (j / (cols - 1)) * 2 - 1;
      const edge = Math.abs(u) > 0.95 ? -0.004 : 0;
      const yy = Math.min(1.492, y - (da / len) * u * half);
      return onBody(over, yy, a + ((dy / len) * u * half) / 0.155, lift + 0.005 + edge + (o.folds ? (0.5 + 0.5 * Math.cos(j * Math.PI)) * o.folds : 0));
    }, { surf, weights: torsoW, from: [0, 1.22, 0], paint: (p, _i, j, c) => { c.multiplyScalar(worn(p) * (j === 0 || j === cols - 1 ? o.edge ?? 0.6 : o.folds && j % 2 ? 0.72 : 1.05)); } });
  };
  /** One loop from the left hip over the right shoulder and back; `sd` -1 mirrors it. */
  const loop = (sd: 1 | -1): [number, number][] => ([[1.0, 1.35], [1.12, 0.95], [1.26, 0.2], [1.39, -0.5], [1.468, -0.92], [1.482, -1.57], [1.466, -2.2], [1.38, -2.7], [1.24, -3.5], [1.1, -4.2], [1.0, -4.93]] as [number, number][]).map(([y, a]) => [y, a * sd]);

  // ---- Skirts, each flaring over the one beneath
  const hips = profile(0);
  const sc = q(33, 11);
  const pleat = (a: number): number => Math.sin(a * 9 + Math.sin(a * 2) * 1.2);
  const flare = (y: number): number => 0.066 * Math.pow(Math.max(0, 0.99 - y) / 0.37, 0.85);
  const sq = (v: number): number => Math.sign(v) * Math.pow(Math.abs(v), 0.88);
  const skirtAt = (a: number, y: number, off: number, wave = 0): V3 => {
    const o = flare(y) + off;
    const y1 = Math.max(y, 0.86);
    return [sq(Math.sin(a)) * (hips(y1, 'rx') + 0.009 + o) * (1 + wave), y, sq(Math.cos(a)) * (hips(y1, Math.cos(a) < 0 ? 'back' : 'rz') + 0.008 + o * 1.18) * (1 + wave)];
  };
  /** One rule for the whole garment: layers that swing by different rules cut through each other. */
  const swing = clamp((d.body.hem ? HEMS[d.body.hem] : armoured ? 0.63 : 0.6) - 0.065, 0.2, 0.7) < 0.5 ? robeW : skirtW;
  const skirt = (surf: Surface, hem: number, off: number, o: { top?: number; split?: number; pleats?: number; rows?: number; dark?: number; cols?: number } = {}): void => {
    const top = o.top ?? 0.99;
    const rows = q(o.rows ?? (hem < 0.5 ? 10 : 7), 4);
    const cols = o.cols ?? sc;
    b.grid(rows, cols, (i, j) => {
      const t = i / (rows - 1);
      const y = lerp(top, hem, t);
      const gap = o.split ? o.split * (0.12 + t) : 0;
      const a = gap + (j / (cols - 1)) * (Math.PI * 2 - gap * 2);
      const p = skirtAt(a, y + 0, off, pleat(a) * (o.pleats ?? 0) * t + (hi && i === rows - 1 ? 0.012 : 0));
      if (soft && i === rows - 1) p[1] += Math.sin(a * 3 + 1) * 0.008;
      return p;
    }, {
      surf, wrap: !o.split, weights: swing, from: [0, (top + hem) / 2, 0], wave: (i) => (i / rows) * (armoured ? 0.005 : hem < 0.5 ? 0.018 : 0.008),
      paint: (p, i, j, c) => {
        const t = i / (rows - 1);
        // Hems drag through mud and wet grass
        const mud = smoothstep(0.62 - p.y, 0, 0.35) * (0.5 + 0.5 * valueNoise(p.x * 14, p.z * 14 + p.y * 6, 11));
        c.multiplyScalar(worn(p) * (o.dark ?? 1) * (0.62 + 0.38 * smoothstep(t, 0, 0.16)) * (1 - (o.pleats ? 0.36 : 0.12) * t * (0.5 - 0.5 * pleat((j / (cols - 1)) * Math.PI * 2))) * (i === rows - 1 ? 0.55 : 1) * (1 - mud * 0.38));
      },
    });
  };
  /** Rows of hanging straps with metal ends. */
  const straps = (top: number, hem: number, off: number, surf: Surface, n: number): void => {
    if (!hi) { skirt(surf, hem, off, { top, rows: 4, pleats: 0.03 }); return; }
    for (let k = 0; k < n; k++) {
      const mid = ((k + 0.5) / n) * Math.PI * 2;
      const half = (Math.PI / n) * 0.86;
      const R = fine ? 4 : 3;
      b.grid(R, 3, (i, j) => { const t = i / (R - 1); return skirtAt(mid + (j - 1) * half, lerp(top, hem - (j === 1 ? 0.012 : 0), t), off + (j === 1 ? 0.005 : 0) + (k % 2) * 0.002); }, { surf, weights: swing, from: [0, 0.8, 0], paint: (p, i, j, c) => { c.multiplyScalar(worn(p) * (i === 0 ? 0.55 : 1) * (j === 1 ? 1.05 : 0.72)); } });
      if (fine) { const p = skirtAt(mid, hem + 0.012, off + 0.006); b.ball(p, [0.0085, 0.0085, 0.0085], 4, 6, trim, p[0] > 0 ? HB.thighL : HB.thighR); }
    }
  };
  /** Overlapping lames below the belt, split at the front so the legs can stride. */
  const lames = (surf: Surface, n: number, top: number, drop: number, off: number): void => {
    for (let k = 0; k < n; k++) {
      const y0 = top - k * drop;
      const cols = q(31, 13);
      b.grid(3, cols, (i, j) => { const gap = 0.05 + (0.99 - y0 + (i / 2) * drop) * 0.34; const a = gap + (j / (cols - 1)) * (Math.PI * 2 - gap * 2); return skirtAt(a, y0 - (i / 2) * (drop + 0.012), off + (i / 2) * 0.007 + 0.001 * k); },
        { surf, weights: swing, from: [0, y0, 0], paint: (p, i, _j, c) => { c.multiplyScalar(worn(p) * [0.5, 1, 0.92][i]); } });
      if (fine) b.grid(2, cols, (i, j) => { const gap = 0.05 + (0.99 - y0 + drop) * 0.34; const a = gap + (j / (cols - 1)) * (Math.PI * 2 - gap * 2); return skirtAt(a, y0 - drop - 0.012 + i * 0.007, off + 0.0085 + 0.001 * k); }, { surf: trim, weights: swing, from: [0, y0, 0] });
    }
  };

  const hem = d.body.hem ? HEMS[d.body.hem] : armoured ? 0.63 : 0.6;
  const under = clamp(hem - 0.065, 0.2, 0.7);
  const split = armoured || base === 'leather' ? 0.2 : hem < 0.5 && base !== 'robe' ? 0.16 : 0;
  if (armoured) {
    // Padding in the side's colour shows below the metal
    skirt(has('surcoat') ? mail : base === 'plate' || has('sash') ? S.tintCloth : S.tintQuilt, under, 0, { pleats: has('surcoat') ? 0 : 0.03, split: under < 0.55 ? 0.12 : 0 });
    if (has('surcoat')) skirt(S.tintCloth, hem, 0.019, { split: 0.22, pleats: 0.03 });
    else if (base === 'mail') skirt(mail, hem, 0.011, { split });
    else if (base === 'lamellar') { skirt(mail, hem + 0.02, 0.009, { split, rows: 5 }); lames(plates, hem < 0.55 ? 4 : 3, 0.985, 0.075, 0.021); }
    else if (!has('pteruges')) { skirt(mail, 0.66, 0.01, { split, rows: 5 }); lames(metalOf(own), 3, 0.98, 0.062, 0.022); }
  } else if (base === 'leather') {
    skirt(S.tintCloth, under, 0, { pleats: 0.04 });
    skirt(has('rivets') || has('studs') ? shellSurf : { ...shellSurf }, hem, 0.011, { split: 0.26 });
  } else {
    skirt(shellSurf, hem, 0, { pleats: base === 'gambeson' ? 0.022 : 0.05, split });
    // Woven border along the hem
    if (hi && base !== 'gambeson') b.grid(3, sc, (i, j) => { const gap = split * 1.1; const a = gap + (j / (sc - 1)) * (Math.PI * 2 - gap * 2); return skirtAt(a, hem + 0.05 - i * 0.016, 0.0055, pleat(a) * 0.05 * (0.9 + i * 0.03)); }, { surf: S.tintTrim, wrap: !split, weights: hem < 0.5 ? robeW : skirtW, from: [0, hem, 0], wave: () => (hem < 0.5 ? 0.016 : 0.007), paint: (p, _i, _j, c) => { c.multiplyScalar(worn(p) * 0.8); } });
  }
  if (has('pteruges')) { straps(0.985, 0.72, 0.024, hideOf(0x8a6a48), 22); if (fine) straps(0.982, 0.83, 0.032, hideOf(0x7a5236), 22); }

  // ---- Body armour over the shell
  if (base === 'plate' || has('segments')) {
    const steel = metalOf(own, d.grade === 2 ? LAYER.chased : LAYER.steel);
    const at = profile(0.024);
    if (has('segments')) {
      // Hoops of plate, each lapped over the one below
      for (let k = 0; k < 6; k++) {
        const y0 = 1.09 + k * 0.047;
        const w = (y: number, m: number): Ring => ({ c: [0, y, 0.002], rx: at(y, 'rx') + m, rz: at(y, 'rz') + m, back: at(y, 'back') + m, n: 2.35 });
        b.loft([w(y0 - 0.004, 0.002), w(y0, 0.008), w(y0 + 0.028, 0.006), w(y0 + 0.052, -0.001)], q(22, 10), { surf: metalOf(own), weights: torsoW, paint: (p, i, _j, c) => { c.multiplyScalar(worn(p) * [0.4, 1, 1, 0.75][i]); } }, 'none');
        if (fine) [1, -1].forEach((sd) => b.ball(onBody(at, y0 + 0.022, sd * 0.24, 0.0105), [0.006, 0.006, 0.004], 4, 6, trim, y0 > 1.22 ? HB.chest : HB.spine));
      }
    } else if (!has('plates')) {
      // Breastplate follows the chest: narrow waist, full ribs, a keel down the middle
      const pr = q(13, 5);
      const pc = q(21, 7);
      const muscle = has('muscle');
      [1, -1].forEach((dir) => b.grid(pr, pc, (i, j) => {
        const t = i / (pr - 1);
        const u = (j / (pc - 1)) * 2 - 1;
        const y = 1.085 + t * (0.345 - (dir > 0 ? Math.pow(1 - Math.abs(u), 1.4) * 0.03 : 0));
        const a = u * (1.36 - Math.pow(t, 4) * 0.5);
        const x = Math.sin(a) * 0.17;
        const relief = muscle && dir > 0 ? 0.013 * bell(Math.abs(x) - 0.062, 0.05) * bell(y - 1.34, 0.042) - 0.006 * bell(x, 0.008) - 0.005 * bell(y - 1.285, 0.012) + 0.005 * bell(Math.abs(x) - 0.028, 0.02) * Math.abs(Math.sin((y - 1.1) * 52)) * (y < 1.27 ? 1 : 0) : 0;
        const keel = dir > 0 && !muscle ? Math.exp(-u * u * 40) * 0.008 + Math.sin(t * Math.PI) * 0.012 : 0;
        const p = onBody(at, y, dir > 0 ? a : Math.PI - a, 0.002);
        return [p[0], y, p[2] + keel + relief];
      }, { surf: steel, weights: (p) => (p.y > 1.345 ? [HB.chest, HB.chest, 0] : torsoW(p)), from: [0, 1.25, 0], paint: (p, i, _j, c) => { c.multiplyScalar((0.88 + 0.12 * valueNoise(p.x * 20, p.y * 20, 9)) * (i === 0 ? 0.55 : 1)); } }));
      // Rolled edges at the waist and neck
      const w = (y: number, m: number): Ring => ({ c: [0, y, 0.004], rx: at(y, 'rx') + m, rz: at(y, 'rz') + m, back: at(y, 'back') + m, n: 2.35 });
      if (hi) b.loft([w(1.08, 0), w(1.092, 0.008), w(1.105, 0.003)], q(22, 10), { surf: trim, weights: torsoW }, 'none');
      if (fine) strap([[1.418, -0.75], [1.405, -0.4], [1.398, 0], [1.405, 0.4], [1.418, 0.75]], 0.007, 0.023, trim, 11);
      if (fine && !muscle) [1, -1].forEach((sd) => strap([[1.43, sd * 0.62], [1.475, sd * 1.25], [1.44, sd * 2.4]], 0.014, 0.018, S.darkLeather, 8));
    }
  }
  if (has('plates')) {
    // Rows of plates rivetted to the coat
    for (let r = 0; r < (hi ? 4 : 2); r++) for (let k = 0; k < (hi ? 8 : 6); k++) {
      const n = hi ? 8 : 6;
      const y0 = 1.105 + r * (hi ? 0.076 : 0.15);
      const mid = ((k + 0.5) / n) * Math.PI * 2;
      const half = (Math.PI / n) * 0.9;
      const tall = hi ? 0.07 : 0.14;
      b.grid(3, 3, (i, j) => onBody(over, y0 + (i / 2) * tall, mid + (j - 1) * half, (i === 1 && j === 1 ? 0.0125 : 0.0095) + (has('surcoat') ? 0.004 : 0)), { surf: metalOf(own), weights: (p) => (p.y > 1.345 ? only(HB.chest)() : torsoW(p)), from: [0, y0, 0], paint: (_p, i, j, c) => { c.multiplyScalar(i === 1 && j === 1 ? 1.05 : 0.62); } });
    }
  } else if (has('surcoat')) {
    // Sleeveless coat of arms over the mail
    const c0 = torso(thick + 0.009).slice(2, 11);
    b.loft(hi ? c0 : c0.filter((_, i) => i % 2 === 0), q(24, 10), { surf: S.tintCloth, weights: torsoW, paint: (p, i, j, c) => { torsoPaint(p, i, j, c); if (i === (hi ? c0.length : 5) - 1) c.multiplyScalar(0.55); } }, 'none');
  }
  if (has('surcoat') && hi) {
    // Chevron on the breast, faded with the cloth
    const at = has('plates') ? 0.018 : 0.0135;
    [0, 0.06].forEach((dy) => strap([[1.25 - dy, -0.62], [1.34 - dy, 0], [1.25 - dy, 0.62]], 0.017, at, S.tintTrim, q(13, 7), { edge: 0.9 }));
  }
  if (has('mirror')) {
    const disc = (a: number, y: number, r: number): void => {
      const c = onBody(over, y, a, 0.005);
      const n = new THREE.Vector3(Math.sin(a), 0.05, Math.cos(a));
      const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n.normalize()));
      const m = new THREE.Matrix4().makeRotationFromEuler(e).setPosition(...c);
      const R = q(6, 4);
      const C = q(21, 9);
      b.grid(R, C, (i, j) => { const t = i / (R - 1); const g = (j / (C - 1)) * Math.PI * 2; const v = new THREE.Vector3(Math.cos(g) * r * t, Math.sin(g) * r * t, 0.017 * Math.sqrt(1 - t * t * 0.96)).applyMatrix4(m); return [v.x, v.y, v.z]; }, { surf: metalOf(d.grade === 2 ? 'gilt' : 'bright', LAYER.chased), wrap: true, weights: torsoW, from: [0, y, 0], paint: (_p, i, _j, c2) => { c2.multiplyScalar(i === R - 1 ? 0.45 : i === R - 2 ? 0.8 : 1); } });
    };
    disc(0, 1.285, 0.092); disc(Math.PI, 1.29, 0.092);
    if (hi) { disc(1.35, 1.2, 0.055); disc(-1.35, 1.2, 0.055); }
    if (fine) [1, -1].forEach((sd) => strap([[1.35, sd * 0.4], [1.47, sd * 0.95], [1.47, sd * 2.1], [1.36, sd * 2.7]], 0.011, 0.008, S.darkLeather, 9));
  }
  if (has('stripes')) {
    // Woven bands down the coat front and round its hem
    const n = q(9, 5);
    [1, -1].forEach((sd) => strap([[1.03, sd * 0.13], [1.25, sd * 0.13], [1.44, sd * 0.24]], 0.014, 0.004, S.tintTrim, n));
    if (hi) for (let k = 1; k < 6; k++) [1, -1].forEach((sd) => { const a = sd * k * 0.55; b.grid(5, 2, (i, j) => skirtAt(a + (j - 0.5) * 0.09, lerp(0.95, Math.max(under, 0.24) + 0.02, i / 4), base === 'robe' ? 0.006 : 0.0055, pleat(a) * (base === 'robe' ? 0.05 : 0.03) * (i / 4)), { surf: S.tintTrim, weights: hem < 0.5 ? robeW : skirtW, from: [0, 0.6, 0] }); });
  }
  // On mail the fold lies over the shoulder mantle, not under it
  if (has('overlap')) strap([[1.0, -1.15], [1.14, -0.85], [1.3, -0.3], [1.44, 0.24], [1.476, 0.5]], 0.016, base === 'mail' ? 0.021 : 0.0055, d.body.color !== undefined && base === 'leather' ? S.fur : S.tintTrim, q(13, 6));
  if (has('studs') && fine) for (let r = 0; r < 4; r++) for (let k = 0; k < 11; k++) { const p = onBody(over, 1.13 + r * 0.078, ((k + (r % 2) * 0.5) / 11) * Math.PI * 2, 0.001); b.ball(p, [0.0085, 0.0085, 0.006], 3, 6, trim, p[1] > 1.24 ? HB.chest : HB.spine); }
  if (base === 'leather' && hi && !has('overlap')) {
    // Laced or buckled front
    strap([[1.05, 0], [1.25, 0], [1.44, 0]], 0.011, 0.0035, S.darkLeather, q(9, 5));
    if (fine) for (let k = 0; k < 6; k++) b.box([0, 1.12 + k * 0.055, onBody(over, 1.12 + k * 0.055, 0)[2] + 0.006], [0.034, 0.009, 0.006], trim, k > 2 ? HB.chest : HB.spine);
  }
  if (has('straps')) [1, -1].forEach((sd) => strap(loop(sd as 1 | -1), 0.017, 0.008 + (sd > 0 ? 0.003 : 0), S.darkLeather, q(27, 13)));
  if (has('straps') && hi) b.ball([0, 1.275, onBody(over, 1.275, 0)[2] + 0.012], [0.024, 0.024, 0.008], 5, 10, trim, HB.chest);
  if (has('plaid')) {
    strap(loop(1), 0.068, 0.013, { ...S.tintPlaid }, q(27, 13), { cols: q(7, 4), folds: 0.007 });
    if (hi) { const p = onBody(over, 1.425, 0.72, 0.024); b.ball([-p[0], p[1], p[2]], [0.024, 0.024, 0.012], 5, 10, trim, HB.chest); }
  }
  if (has('toga')) strap(loop(-1), 0.085, 0.013, S.tintCloth, q(27, 13), { cols: q(9, 5), folds: 0.01 });

  // ---- Neck: collar, gorget or fur
  const neckRing = (y: number, r: number, k = 1): Ring => ({ c: [0, y, -0.012 + (1.52 - y) * 0.05], rx: r, rz: r * 0.92 * k, back: r * 0.98 });
  const neckW = (p: THREE.Vector3): [number, number, number] => [HB.chest, HB.neck, clamp((p.y - 1.49) * 12, 0, 0.45)];
  if (has('furcollar')) {
    const fur: Surface = { ...S.fur, color: spec.culture === 'skarheim' ? 0x5e564c : spec.culture === 'gaeloc' ? 0x6e5840 : 0x55412f };
    b.loft([neckRing(1.43, 0.125, 0.9), neckRing(1.445, 0.146, 0.94), neckRing(1.48, 0.128), neckRing(1.518, 0.098), neckRing(1.522, 0.078), neckRing(1.5, 0.066)], q(22, 10), { surf: fur, weights: neckW, paint: (p, i, _j, c) => { c.multiplyScalar((0.7 + 0.45 * valueNoise(p.x * 60, p.y * 60 + p.z * 60, 3)) * (i === 0 || i === 5 ? 0.5 : 1)); } }, 'none');
  } else if (has('collar') && armoured) {
    b.loft([neckRing(1.452, 0.114, 0.9), neckRing(1.474, 0.1), neckRing(1.512, 0.083), neckRing(1.536, 0.082), neckRing(1.53, 0.073)], q(20, 9), { surf: base === 'lamellar' ? plates : mail, weights: neckW, paint: (_p, i, _j, c) => { c.multiplyScalar(i === 0 || i === 4 ? 0.5 : 1); } }, 'none');
  } else if (hi && !armoured) {
    // Standing collar with an open throat, and the short slit below it
    const col: Surface = base === 'leather' ? S.darkLeather : soft && base !== 'gambeson' ? S.tintTrim : { ...shellSurf };
    b.grid(4, q(21, 13), (i, j) => {
      const a = 0.3 + (j / (q(21, 13) - 1)) * (Math.PI * 2 - 0.6);
      const t = i / 3;
      const open = Math.pow(Math.max(0, Math.cos(a)), 3);
      const r = [0.0675, 0.0705, 0.0735, 0.0695][i];
      return [Math.sin(a) * r, 1.494 + Math.min(1, t * 1.5) * 0.03 - open * 0.02 - (i === 3 ? 0.006 : 0), Math.cos(a) * r * 0.93 - 0.012 + open * 0.006];
    }, { surf: col, weights: neckW, from: [0, 1.5, -0.012], paint: (p, i, _j, c) => { c.multiplyScalar(worn(p) * [0.55, 0.85, 0.95, 0.55][i]); } });
    if (soft) {
      b.grid(5, 3, (i, j) => { const y = 1.487 - (i / 4) * 0.085; const x = (j - 1) * 0.0085 * (1 - i / 5); return [x, y, onBody(over, y, 0, 0.0025)[2] - 0.006 * (1 - i / 4) - (j === 1 ? 0.004 : 0)]; }, { surf: { ...S.darkCloth, color: 0x3a2e20 }, weights: only(HB.chest), from: [0, 1.4, -0.1] });
      if (fine) for (let k = 0; k < 2; k++) b.rod([-0.011, 1.462 - k * 0.026, onBody(over, 1.462 - k * 0.026, 0)[2] + 0.004], [0.011, 1.455 - k * 0.026, onBody(over, 1.455 - k * 0.026, 0)[2] + 0.004], 0.0022, 0.0022, 4, S.darkLeather, HB.chest);
    }
  } else if (armoured) b.loft([neckRing(1.47, 0.108, 0.92), neckRing(1.495, 0.086), neckRing(1.522, 0.073), neckRing(1.518, 0.066)], q(18, 8), { surf: mail, weights: neckW, paint: (_p, i, _j, c) => { c.multiplyScalar(i === 3 ? 0.4 : 0.85); } }, 'none');

  // ---- Belt: a thick strap drawn tight, framed buckle, hanging tail, pouch and knife
  const lift = armoured ? 0.017 : base === 'leather' ? 0.012 : 0.007;
  const bw = (y: number, m: number): Ring => ({ c: [0, y, 0.001], rx: hips(0.995, 'rx') + lift + m, rz: hips(0.995, 'rz') + lift + m, back: hips(0.995, 'back') + lift + m, n: 2.3 });
  const beltW = joint(1.03, 0.06, HB.spine, HB.hips);
  if (has('sash')) {
    // Cloth wound twice round the waist, its ends hanging at the hip
    b.loft([bw(0.965, 0.002), bw(0.972, 0.014), bw(0.99, 0.02), bw(1.006, 0.015), bw(1.024, 0.021), bw(1.044, 0.014), bw(1.052, 0.002)], q(24, 10), { surf: S.tintCloth, weights: beltW, paint: (p, i, _j, c) => { c.multiplyScalar(worn(p) * [0.5, 0.95, 1.08, 0.62, 1.08, 0.95, 0.5][i]); } }, 'none');
    if (hi) [0, 1].forEach((k) => b.grid(q(7, 4), 3, (i, j) => { const t = i / (q(7, 4) - 1); return skirtAt(0.52 + k * 0.17 + (j - 1) * (0.07 + t * 0.03), lerp(0.99, 0.7 - k * 0.05, t), 0.036 + (j === 1 ? 0.007 : 0) - t * 0.01); }, { surf: k ? S.tintTrim : S.tintCloth, weights: swing, from: [0, 0.8, 0], wave: (i) => i * 0.003, paint: (p, _i, j, c) => { c.multiplyScalar(worn(p) * (j === 1 ? 1.05 : 0.65)); } }));
  }
  const leatherBelt: Surface = { ...S.darkLeather, color: d.grade === 2 ? 0x4a2f1e : 0x3b2b20 };
  const at0 = has('sash') ? 0.016 : 0;
  b.loft([bw(0.972, 0.006 + at0), bw(0.976, 0.0145 + at0), bw(1.02, 0.0145 + at0), bw(1.024, 0.005 + at0)], q(24, 10), { surf: leatherBelt, weights: beltW, paint: (p, i, _j, c) => { c.multiplyScalar(worn(p) * (i === 0 || i === 3 ? 0.55 : 1.1)); } }, 'none');
  if (hi) {
    const z = hips(0.995, 'rz') + lift + at0 + 0.0195;
    const side = (hips(0.985, 'rx') + lift) / 0.156;
    const buckle = trim;
    [[0, 0.026, 0.066, 0.008], [0, -0.026, 0.066, 0.008], [-0.03, 0, 0.008, 0.052], [0.03, 0, 0.008, 0.052], [0.004, 0, 0.052, 0.006]].slice(0, fine ? 5 : 4).forEach(([x, y, w, h]) => b.box([x, 0.998 + y, z], [w, h, 0.009], buckle, HB.hips));
    if (fine) { b.box([0.066, 0.998, z - 0.007], [0.014, 0.05, 0.014], S.leather, HB.hips); if (d.grade > 0) [0.5, 0.85, 1.2, -0.5, -0.85, -1.2].forEach((a) => b.ball([Math.sin(a) * (hips(0.995, 'rx') + lift + at0 + 0.0135), 0.998, Math.cos(a) * (hips(0.995, 'rz') + lift + at0 + 0.0135)], [0.011, 0.011, 0.005], 4, 8, trim, HB.hips)); }
    const tail = q(6, 4);
    b.grid(tail, 3, (i, j) => { const t = i / (tail - 1); const y = 0.985 - t * 0.17; const p = skirtAt(0.36 + (j - 1) * (i === tail - 1 ? 0.02 : 0.085), y, lift + at0 + 0.03 - t * 0.004); return p; }, { surf: leatherBelt, weights: swing, from: [0, 0.9, 0] });
    b.box([-0.143 * side, 0.94, 0.086 * girth], [0.078, 0.09, 0.042], S.leather, HB.hips, new THREE.Euler(0.05, -0.85, 0));
    b.box([-0.15 * side, 0.963, 0.097 * girth], [0.083, 0.049, 0.046], S.darkLeather, HB.hips, new THREE.Euler(0.05, -0.85, 0));
    if (fine) b.box([-0.158 * side, 0.946, 0.111 * girth], [0.014, 0.02, 0.03], trim, HB.hips, new THREE.Euler(0.05, -0.85, 0));
  }
  const blade = spec.weapon.startsWith('sword') && !spec.bareWeapon;
  const sheathed = look?.slung.find((k) => k.startsWith('sword_1h'));
  if (blade || sheathed || (!look && spec.weapon === 'bow')) {
    const out = 0.012 + lift;
    b.rod([0.196 + out, 0.99, 0.055], [0.232 + out, 0.36, -0.23], 0.0235, 0.015, q(8, 5), S.darkLeather, HB.hips, 0.5);
    if (fine) { b.rod([0.195 + out, 1.0, 0.06], [0.198 + out, 0.955, 0.04], 0.0265, 0.0258, 8, trim, HB.hips, 0.55); b.rod([0.23 + out, 0.4, -0.212], [0.233 + out, 0.345, -0.237], 0.0185, 0.011, 8, trim, HB.hips, 0.55); }
    // The baldric that carries it
    if (hi && !has('straps') && !has('plaid') && !has('toga') && spec.tier >= 2) strap(loop(1), 0.0155, base === 'plate' ? 0.034 : has('mirror') ? 0.024 : 0.0085 + (has('surcoat') ? 0.01 : 0), S.leather, q(27, 13));
  }

  // ---- Limbs: lofts with real muscle bellies that bend smoothly across the joint
  const shoulder = d.cape?.shoulder ?? (d.cape?.base === 'pauldrons' ? 'round' : has('spaulders') ? (spec.culture === 'khorgan' ? 'lamellar' : 'round') : has('segments') ? 'segments' : base === 'plate' ? 'round' : base === 'lamellar' && d.grade > 0 ? 'lamellar' : has('pteruges') ? 'leather' : undefined);
  const guard: Metal = d.cape?.metal ?? (d.grade === 2 ? guide.materials.armour : own);
  [1, -1].forEach((sd) => {
    const L = sd > 0;
    const [T, K, F, U, A, H] = L ? [HB.thighL, HB.shinL, HB.footL, HB.upperArmL, HB.foreArmL, HB.handL] : [HB.thighR, HB.shinR, HB.footR, HB.upperArmR, HB.foreArmR, HB.handR];
    const lg = d.legs;
    const bare = lg.base === 'bare';
    const legMetal = metalOf(lg.metal ?? (d.legGrade === 0 ? 'iron' : guide.materials.armour));
    // Knees, calves and ankles are finer on the slighter frame, thighs are not
    const calf = (y: number): number => 0.09 * smoothstep(0.66 - y, 0, 0.2);
    const legX = 0.1 + legIn(fem, 0.1);
    const mailLeg = lg.base === 'greaves';
    const legSurf: Surface = mailLeg ? metalOf('steel', LAYER.mail) : bare ? skin : lg.add === 'wool' ? S.tintPlaid : cloth(HOSE[spec.culture] ?? 0x4a4034);
    const g = (mailLeg ? 0.005 : 0.003) + (girth - 1) * 0.06 + (brawn - 1) * 0.05;
    const leg = (x: number, y: number, z: number, rx: number, rz: number, back: number, m = 1): Ring => ({ c: [sd * (x + legIn(fem, y)), y, z], rx: (rx + g * m) * (1 - fem * calf(y)), rz: (rz + g * m) * (1 - fem * calf(y)), back: (back + g * m) * (1 - fem * calf(y)) * (armoured && y > 0.6 ? 0.7 : 1) });
    const legs = [
      leg(0.085, 0.93, 0, 0.066, 0.066, 0.084), leg(0.092, 0.84, 0.002, 0.08, 0.084, 0.092), leg(0.098, 0.74, 0.006, 0.077, 0.087, 0.083), leg(0.099, 0.625, 0.006, 0.064, 0.071, 0.067),
      leg(0.099, 0.54, 0.005, 0.054, 0.06, 0.056, 0.8), leg(0.099, 0.495, 0.006, 0.0515, 0.06, 0.05, 0.6), leg(0.099, 0.45, 0.002, 0.048, 0.055, 0.052, 0.6), leg(0.1, 0.385, -0.005, 0.051, 0.05, 0.066, 0.7),
      leg(0.1, 0.32, -0.007, 0.0495, 0.0475, 0.066, 0.7), leg(0.1, 0.22, -0.004, 0.0385, 0.041, 0.049, 0.5), leg(0.1, 0.13, 0, 0.031, 0.036, 0.036, 0.4), leg(0.1, 0.09, 0.002, 0.031, 0.036, 0.036, 0.3),
    ];
    b.loft(hi ? legs : legs.filter((_, i) => ![2, 5, 8].includes(i)), q(13, 7), {
      surf: legSurf, weights: joint(0.485, 0.08, T, K),
      paint: (p, _i, _j, c) => { c.multiplyScalar(worn(p) * (1 - 0.35 * smoothstep(p.y, 0.62, 0.8)) * (mailLeg ? 1 : crease(p, 0.48, 0.05, 0.4) * crease(p, 0.2, 0.08, 0.25)) * (1 - 0.2 * bell(p.y - 0.48, 0.05) * smoothstep(-p.z, 0, 0.04))); },
    }, 'none');

    // Boot: fitted shaft, folded cuff, sole and heel
    const shoe = lg.base === 'shoes';
    const boot: Surface = bare ? skin : lg.color !== undefined ? hideOf(lg.color) : shoe ? S.leather : S.darkLeather;
    const muddy = (p: THREE.Vector3): number => 1 - 0.35 * smoothstep(0.3 - p.y, 0, 0.3) * (0.4 + 0.6 * valueNoise(p.x * 30, p.y * 22 + p.z * 26, 13));
    const hidePaint: Paint = (p, _i, _j, c) => { c.multiplyScalar(worn(p) * crease(p, 0.115, 0.035, 0.45) * muddy(p)); };
    const sh = (y: number, z: number, rx: number, rz: number, back: number): Ring => ({ c: [sd * legX, y, z], rx, rz, back });
    const calfRing = (y: number, m: number): Ring => { const t = clamp((y - 0.12) / 0.23, 0, 1); return sh(y, lerp(0.001, -0.007, t), lerp(0.039, 0.0575, t) + m, lerp(0.045, 0.0555, t) + m, lerp(0.043, 0.074, t) + m); };
    if (!bare) {
      b.loft(shoe ? [sh(0.165, -0.002, 0.041, 0.043, 0.045), sh(0.145, -0.002, 0.043, 0.045, 0.047), sh(0.11, 0.001, 0.039, 0.045, 0.043), sh(0.075, 0.004, 0.039, 0.053, 0.05)]
        : [sh(0.36, -0.007, 0.0585, 0.056, 0.075), sh(0.25, -0.006, 0.0485, 0.05, 0.058), sh(0.17, -0.002, 0.041, 0.045, 0.046), sh(0.12, 0.001, 0.039, 0.045, 0.043), sh(0.075, 0.004, 0.04, 0.054, 0.05)],
      q(12, 7), { surf: boot, weights: joint(0.1, 0.035, K, F), paint: hidePaint }, 'none');
      if (hi && !shoe) b.loft([sh(0.366, -0.007, 0.055, 0.053, 0.071), sh(0.368, -0.007, 0.0665, 0.064, 0.082), sh(0.335, -0.007, 0.067, 0.064, 0.082), sh(0.31, -0.006, 0.0635, 0.061, 0.078), sh(0.312, -0.006, 0.052, 0.05, 0.066)], q(14, 8), { surf: lg.add === 'fur' ? { ...S.fur, color: 0x5a4c3e } : { ...boot, color: new THREE.Color(boot.color).lerp(new THREE.Color(0x8a6a48), 0.35).getHex() }, weights: only(K), paint: (p, i, _j, c) => { c.multiplyScalar(worn(p) * (i > 2 ? 0.55 : 0.95)); } }, 'none');
      if (fine) [shoe ? 0.128 : 0.142].forEach((y) => b.loft([sh(y - 0.007, 0, 0.042, 0.047, 0.047), sh(y, 0, 0.0455, 0.0505, 0.0505), sh(y + 0.007, 0, 0.0425, 0.0475, 0.0475)], 10, { surf: S.darkLeather, weights: only(K) }, 'none'));
      // Leg wraps, laces and sewn-on armour of the shin
      if (hi && (lg.add === 'laces' || lg.add === 'wool' || (shoe && !look && lg.add !== 'curl'))) for (let k = 0; k < (fine ? 7 : 4); k++) { const y = 0.165 + k * (fine ? 0.029 : 0.05); const wool = lg.add !== 'laces'; const w = wool ? (fine ? 0.0165 : 0.026) : 0.0055; b.loft([calfRing(y - w, wool ? 0.001 : -0.001), calfRing(y, wool ? 0.0055 : 0.0045), calfRing(y + w, wool ? 0.003 : -0.001)].map((r) => ({ ...r, c: [r.c[0], r.c[1] + sd * 0.002, r.c[2]] as V3 })), q(11, 7), { surf: wool ? cloth(0x857658) : S.leather, weights: only(K), paint: (p, i, _j, c) => { c.multiplyScalar(worn(p) * muddy(p) * [0.55, 1, 0.8][i]); } }, 'none'); }
      if (lg.add === 'lamellar' || lg.add === 'mail') b.loft([calfRing(0.15, 0.002), calfRing(0.16, 0.0065), calfRing(0.25, 0.007), calfRing(0.325, 0.006), calfRing(0.33, 0.001)], q(12, 7), { surf: metalOf(lg.metal ?? 'steel', lg.add === 'mail' ? LAYER.mail : LAYER.lamellar), weights: only(K) }, 'none');
      if (lg.add === 'splints' && hi) for (let k = -2; k <= 2; k++) b.grid(4, 3, (i, j) => { const y = 0.15 + i * 0.062; const r = calfRing(y, 0.006 + (j === 1 ? 0.004 : 0)); const a = k * 0.55 + (j - 1) * 0.17; return [r.c[0] + Math.sin(a) * r.rx, y, r.c[2] + Math.cos(a) * r.rz]; }, { surf: legMetal, weights: only(K), from: [sd * legX, 0.25, 0] });
    }
    const long = 1 - fem * 0.035;
    const foot = (z: number, top: number, rx: number, low = 0.006): Ring => ({ c: [sd * (legX + 0.002 + Math.max(0, z) * 0.06), (top + low) / 2, z * long], rx: rx * 0.95, rz: (top - low) / 2, u: [1, 0, 0], v: [0, 1, 0], n: 2.3 });
    b.loft(hi ? [foot(-0.066, 0.05, 0.02, 0.014), foot(-0.056, 0.082, 0.033), foot(-0.02, 0.112, 0.038), foot(0.025, 0.106, 0.041), foot(0.065, 0.08, 0.045), foot(0.11, 0.058, 0.048), foot(0.15, 0.045, 0.043), foot(0.178, 0.036, 0.032), lg.add === 'curl' ? foot(0.205, 0.05, 0.015, 0.026) : foot(0.194, 0.026, 0.014, 0.01), ...(lg.add === 'curl' ? [foot(0.212, 0.072, 0.008, 0.056)] : [])]
      : [foot(-0.062, 0.07, 0.026), foot(0.0, 0.112, 0.04), foot(0.11, 0.058, 0.048), foot(0.185, 0.034, 0.024)], q(11, 6), { surf: boot, weights: only(F), paint: (p, _i, _j, c) => { c.multiplyScalar(worn(p) * muddy(p) * (0.6 + 0.4 * smoothstep(p.y, 0.004, 0.03)) * (1 - 0.3 * bell(p.z - 0.085, 0.012) * smoothstep(p.y, 0.03, 0.06))); } });
    if (fine && !bare) {
      const sole = (z: number, r: number): Ring => ({ c: [sd * (legX + 0.002 + Math.max(0, z) * 0.06), 0.0075, z * long], rx: r * 0.95, rz: 0.0075, u: [1, 0, 0], v: [0, 1, 0], n: 3.5 });
      b.loft([sole(-0.071, 0.024), sole(-0.05, 0.037), sole(0.02, 0.041), sole(0.11, 0.051), sole(0.16, 0.044), sole(0.196, 0.02)], 8, { surf: { ...S.darkLeather, color: 0x241a13 }, weights: only(F) });
      b.box([sd * (legX + 0.001), 0.01, -0.045], [0.056, 0.02, 0.042], { ...S.darkLeather, color: 0x241a13 }, F);
    }
    if (mailLeg) {
      // Greave and knee cop
      b.grid(q(7, 3), q(9, 5), (i, j) => {
        const t = i / (q(7, 3) - 1);
        const y = 0.12 + t * 0.33;
        const a = ((j / (q(9, 5) - 1)) * 2 - 1) * 1.8;
        const r = 0.05 + bell(t - 0.72, 0.4) * 0.016;
        return [sd * (0.1 + legIn(fem, y)) + Math.sin(a) * r, y, Math.cos(a) * (r + 0.008) + (Math.abs(a) < 0.1 ? 0.005 : 0) - 0.004];
      }, { surf: lg.add === 'mail' ? metalOf('steel', LAYER.mail) : legMetal, weights: only(K), from: [sd * legX, 0.3, -0.02], paint: (p, i, j, c) => { c.multiplyScalar(muddy(p) * (i === 0 || j === 0 || j === q(9, 5) - 1 ? 0.6 : 1)); } });
      b.ball([sd * (0.099 + legIn(fem, 0.488)), 0.488, 0.034], [0.053, 0.056, 0.042], q(7, 5), q(10, 6), d.legGrade === 2 ? trim : legMetal, K);
      if (fine) [0.17, 0.38].forEach((y) => b.loft([calfRing(y - 0.008, 0.006), calfRing(y, 0.012), calfRing(y + 0.008, 0.006)], 11, { surf: S.darkLeather, weights: only(K) }, 'none'));
    }

    // Arm: deltoid, biceps, elbow, forearm, wrist
    const metalArm = shirt.layer === LAYER.mail;
    const s = (metalArm ? 0.006 : base === 'gambeson' || shirt.layer === LAYER.quilt ? 0.009 : 0.005) + (brawn - 1) * 0.1 + (girth - 1) * 0.03 - fem * 0.006;
    const hands = d.hands.base;
    const arm = (x: number, y: number, z: number, rx: number, rz: number, m = 1): Ring => ({ c: [sd * (x - armIn(fem, y)), y, z], rx: rx + s * m - fem * 0.007 * smoothstep(y, 1.13, 1.36), rz: rz + s * m - fem * 0.007 * smoothstep(y, 1.13, 1.36) });
    const arms = [
      arm(0.146, 1.45, -0.0115, 0.024, 0.03, 0.5), arm(0.168, 1.4395, -0.0095, 0.0395, 0.046), arm(0.188, 1.413, -0.007, 0.0525, 0.0595), arm(0.2, 1.375, -0.005, 0.057, 0.0635), arm(0.2045, 1.32, -0.003, 0.0505, 0.0575),
      arm(0.208, 1.245, 0, 0.0445, 0.053), arm(0.2115, 1.18, -0.001, 0.039, 0.045, 0.9), arm(0.214, 1.131, -0.005, 0.0365, 0.041, 0.8), arm(0.216, 1.087, -0.002, 0.0405, 0.043, 0.6), arm(0.2175, 1.032, 0.002, 0.0395, 0.04, 0.4),
      arm(0.2195, 0.96, 0.001, 0.031, 0.033, 0.3), arm(0.22, 0.9, 0, 0.0245, 0.0285, 0.2),
    ];
    b.loft(hi ? arms : arms.filter((_, i) => ![0, 3, 6, 9].includes(i)), q(13, 7), {
      surf: shirt, weights: (p) => (p.y > 1.39 ? [U, HB.chest, clamp((p.y - 1.39) * 7, 0, 0.46)] : joint(1.129, 0.06, U, A)(p)),
      paint: (p, _i, _j, c) => { c.multiplyScalar(worn(p) * (metalArm ? 1 : crease(p, 1.13, 0.06, 0.45) * crease(p, 1.36, 0.05, 0.18)) * (1 - 0.32 * smoothstep(0.205 - armIn(fem, p.y) - Math.abs(p.x), 0, 0.035) * smoothstep(1.42 - p.y, 0, 0.06) * smoothstep(p.y, 1.15, 1.3))); },
    }, 'start');
    const upper = (y: number, m: number): Ring => { const t = clamp((1.375 - y) / 0.24, 0, 1); return { c: [sd * (lerp(0.2, 0.2135, t) - armIn(fem, y)), y, -0.004], rx: lerp(0.059, 0.043, t) + m - fem * 0.005, rz: lerp(0.066, 0.05, t) + m - fem * 0.005 }; };
    // Short sleeve of the coat over the mail or the shirt
    if (armoured && hi && base !== 'plate' && !shoulder) b.loft([upper(1.39, 0.012), upper(1.3, 0.013), upper(1.235, 0.017), upper(1.23, 0.008)], q(13, 8), { surf: base === 'mail' ? mail : S.tintQuilt, weights: (p) => [U, HB.chest, clamp((p.y - 1.36) * 7, 0, 0.35)], paint: (_p, i, _j, c) => { c.multiplyScalar(i === 3 ? 0.4 : 1); } }, 'none');
    const handMetal = metalOf(d.hands.metal ?? (d.handGrade === 0 ? 'iron' : guide.materials.armour));
    const glove = hands === 'plate' ? (d.hands.add === 'mail' ? metalOf('steel', LAYER.mail) : handMetal) : hands === 'leather' ? hideOf(d.hands.color ?? 0x3b2b20) : skin;
    if (hands === 'bare') {
      // Loose sleeve, a little wide at the hem, over a bare wrist
      const hm = (y: number, r: number): Ring => ({ c: [sd * 0.2195, y, 0.001], rx: r, rz: r * 1.08 });
      b.loft([hm(1.0, 0.0385), hm(0.955, 0.041), hm(0.925, 0.0445), hm(0.921, 0.0435), hm(0.94, 0.0262)], q(12, 6), { surf: shirt, weights: only(A), paint: (p, i, _j, c) => { c.multiplyScalar(worn(p) * [0.95, 1, 0.62, 0.5, 0.3][i] * crease(p, 0.97, 0.03, 0.3)); } }, 'none');
      b.loft([hm(0.96, 0.029), hm(0.93, 0.027), hm(0.888, 0.0245)], q(9, 5), { surf: skin, weights: only(A), paint: (p, i, _j, c) => { if (!i) c.multiplyScalar(0.5); } }, 'none');
    } else {
      const cuff = (y: number, m = 0): Ring => { const r = lerp(0.033, 0.0485, clamp((y - 0.9) / 0.17, 0, 1)) + m; return { c: [sd * 0.219, y, 0.0015], rx: r, rz: r * 1.07 }; };
      const cs = hands === 'plate' ? handMetal : hands === 'leather' ? (d.hands.add === 'lamellar' || d.hands.add === 'mail' ? metalOf(d.hands.metal ?? 'steel', d.hands.add === 'mail' ? LAYER.mail : LAYER.lamellar) : hideOf(d.hands.color ?? 0x4a3626)) : cloth(0x857658);
      b.loft([cuff(1.086, -0.004), cuff(1.078, 0.002), cuff(1.02), cuff(0.95), cuff(0.905), cuff(0.888, 0.004)], q(11, 6), { surf: cs, weights: only(A), paint: (p, i, _j, c) => { c.multiplyScalar(worn(p) * (i === 0 ? 0.5 : 1) * (hands === 'wraps' ? 0.8 + 0.25 * Math.sin(p.y * 330 + p.z * 40) : 1)); } }, 'none');
      if (d.hands.add === 'fur' && hi) b.loft([cuff(1.05, 0.002), cuff(1.062, 0.014), cuff(1.09, 0.013), cuff(1.1, 0)], q(12, 7), { surf: { ...S.fur, color: 0x5a4636 }, weights: only(A) }, 'none');
      if (d.hands.add === 'splints' && hi) for (let k = 0; k < 5; k++) b.grid(3, 3, (i, j) => { const y = 0.92 + i * 0.066; const r = cuff(y, 0.004 + (j === 1 ? 0.004 : 0)); const a = k * 1.05 + (j - 1) * 0.3; return [r.c[0] + sd * Math.cos(a - 2.1) * r.rx, y, Math.sin(a - 2.1) * r.rz]; }, { surf: handMetal, weights: only(A), from: [sd * 0.219, 1, 0] });
      if (fine && hands !== 'wraps') [1.045, 0.945].forEach((y) => b.loft([cuff(y - 0.006, 0.001), cuff(y, 0.006), cuff(y + 0.006, 0.001)], 10, { surf: hands === 'plate' ? trim : S.darkLeather, weights: only(A) }, 'none'));
      // Elbow cop on full harness
      if (hands === 'plate' && base === 'plate' && hi) b.ball([sd * 0.214, 1.13, -0.014], [0.049, 0.045, 0.047], q(6, 5), q(10, 6), handMetal, A);
    }
    const holds = L ? spec.shield || spec.grips === 'both' : spec.grips !== 'none' && !spec.bareWeapon;
    buildHand(b, sd, H, glove, holds, hi, fine);

    // ---- Shoulder defences
    const capAt = (t: number, a: number, m: number): V3 => {
      // From the top of the shoulder, over the deltoid and down the outside of the arm
      const y = 1.462 - t * 0.225;
      const inn = armIn(fem, 1.43);
      const reach = lerp(0.06, 0.066, smoothstep(t, 0, 0.3)) + m;
      return [sd * (lerp(0.132, 0.19, smoothstep(t, 0, 0.42)) - inn + Math.cos(a) * (reach + 0.004) * lerp(0.3, 1, smoothstep(t, 0, 0.36))), y - (1 - Math.cos(a)) * 0.014, Math.sin(a) * (reach + 0.012) - 0.006];
    };
    const capW = (w: number) => (): [number, number, number] => [U, HB.chest, w];
    if (shoulder === 'round' || shoulder === 'segments') {
      const n = hi ? (shoulder === 'segments' ? 5 : 4) : 2;
      for (let k = 0; k < n; k++) {
        const t0 = (k / n) * 0.86;
        const t1 = t0 + 0.86 / n + 0.05;
        const R = k === 0 ? q(5, 3) : 3;
        const C = q(11, 5);
        b.grid(R, C, (i, j) => capAt(lerp(t0, t1, i / (R - 1)), ((j / (C - 1)) * 2 - 1) * 1.5, 0.012 + (i / (R - 1)) * 0.007), { surf: metalOf(guard, d.grade === 2 && k === 0 ? LAYER.chased : LAYER.steel), weights: capW(0.42 - (k / n) * 0.34), from: [sd * 0.14, 1.36, 0], paint: (p, i, j, c) => { c.multiplyScalar(worn(p) * (i === 0 && k ? 0.45 : j === 0 || j === C - 1 ? 0.65 : 1)); } });
        if (fine) b.grid(2, C, (i, j) => capAt(t1 - 0.028 + i * 0.03, ((j / (C - 1)) * 2 - 1) * 1.5, 0.0205), { surf: trim, weights: capW(0.42 - (k / n) * 0.34), from: [sd * 0.14, 1.36, 0] });
      }
      if (fine && has('pteruges')) for (let k = -2; k <= 2; k++) b.grid(3, 3, (i, j) => capAt(0.84 + (i / 2) * 0.3, k * 0.5 + (j - 1) * 0.2, 0.014), { surf: hideOf(0x8a6a48), weights: only(U), from: [sd * 0.16, 1.3, 0], paint: (_p, i, j, c) => { c.multiplyScalar((i ? 1 : 0.5) * (j === 1 ? 1 : 0.7)); } });
    } else if (shoulder) {
      // Squared guards of lames, leather or horn, bound at the edge
      const R = q(8, 4);
      const C = q(11, 5);
      const surf: Surface = shoulder === 'lamellar' || shoulder === 'lames' ? (d.cape?.shoulder || d.body.color === undefined ? { ...metalOf(guard, LAYER.lamellar), density: 4.6 } : { ...plates, density: 4.6 }) : shoulder === 'horn' ? { ...S.leather, color: d.cape?.color ?? 0x8f8060, layer: LAYER.scale, rough: 0.5 } : { ...S.leather, color: 0x5c4230 };
      const lenT = shoulder === 'leather' ? 0.8 : 1;
      b.grid(R, C, (i, j) => capAt((i / (R - 1)) * lenT, ((j / (C - 1)) * 2 - 1) * 1.25, 0.013 + (i % 2) * 0.002), { surf, weights: (p) => [U, HB.chest, clamp((p.y - 1.28) * 2.4, 0.04, 0.42)], from: [sd * 0.14, 1.34, 0], paint: (p, _i, _j, c) => { c.multiplyScalar(worn(p)); } });
      if (hi) {
        const edge = shoulder === 'leather' ? S.darkLeather : trim;
        b.grid(2, C, (i, j) => capAt(lenT - 0.05 + i * 0.055, ((j / (C - 1)) * 2 - 1) * 1.27, 0.0175), { surf: edge, weights: capW(0.05), from: [sd * 0.14, 1.34, 0] });
        [1, -1].forEach((f) => b.grid(R, 2, (i, j) => capAt((i / (R - 1)) * lenT, f * (1.27 - j * 0.12), 0.0175), { surf: edge, weights: (p) => [U, HB.chest, clamp((p.y - 1.28) * 2.4, 0.04, 0.42)], from: [sd * 0.14, 1.34, 0] }));
      }
    }
  });

  // ---- Mantles
  const mantle = (surf: Surface, low: number, ragged: number): void => {
    const C = q(29, 12);
    const R = q(8, 5);
    b.grid(R, C, (i, j) => {
      const t = i / (R - 1);
      const a = (j / (C - 1)) * Math.PI * 2;
      const inn = armIn(fem, 1.43);
      // Stands off the shoulders, falls lower behind than in front
      const back = 0.5 - 0.5 * Math.cos(a);
      const rx = lerp(0.074, 0.262 - inn, smoothstep(t, 0, 0.55)) + t * 0.008;
      const rz = lerp(0.07, 0.128 + back * 0.028, smoothstep(t, 0, 0.7)) + t * 0.014;
      const y = lerp(1.515, 1.462, smoothstep(t, 0, 0.45)) - Math.pow(Math.max(0, t - 0.3) / 0.7, 1.35) * (low + back * 0.05) - (i === R - 1 ? ragged * (0.5 + 0.5 * Math.sin(j * 2.4)) : 0);
      const lump = 1 + (ragged ? (valueNoise(j * 1.7, i * 1.3, 6) - 0.5) * 0.06 : 0);
      return [Math.sin(a) * rx * lump, y, Math.cos(a) * rz * lump - 0.012];
    }, { surf, wrap: true, weights: (p) => (p.y > 1.5 ? [HB.chest, HB.neck, 0.4] : [HB.chest, armOf(p.x), clamp((Math.abs(p.x) - 0.11) * 4.4, 0, 0.5)]), from: [0, 1.38, 0], paint: (p, i, _j, c) => { c.multiplyScalar((ragged ? 0.66 + 0.5 * valueNoise(p.x * 40, p.y * 40 + p.z * 40, 3) : worn(p)) * (i === 0 ? 0.5 : i === R - 1 ? 0.62 : 1)); } });
  };
  /** A long scarf wound round neck and shoulders. */
  const scarf = (surf: Surface): void => {
    const C = q(25, 11);
    for (let k = 0; k < (hi ? 2 : 1); k++) b.grid(q(7, 5), C, (i, j) => {
      const t = (i / (q(7, 5) - 1)) * Math.PI * 2;
      const a = (j / (C - 1)) * Math.PI * 2;
      const r = 0.106 + k * 0.022 + Math.cos(t) * (0.026 - k * 0.003) + Math.sin(a * 5 + k) * 0.003;
      return [Math.sin(a) * r * 1.12, 1.498 - k * 0.026 + Math.sin(t) * 0.021 - Math.max(0, Math.cos(a)) * (0.018 + k * 0.022) + Math.sin(a + k) * 0.008, Math.cos(a) * r * 0.98 - 0.008];
    }, { surf, wrap: true, weights: neckW, from: [0, 1.49, -0.01], paint: (p, i, j, c) => { c.multiplyScalar(worn(p) * (0.75 + 0.3 * Math.sin((j / (C - 1)) * 34 + i * 2)) * (i === 0 || i === q(7, 5) - 1 ? 0.7 : 1)); } });
    if (hi) strap([[1.46, 0.42], [1.36, 0.5], [1.24, 0.46]], 0.036, base === 'plate' ? 0.04 : 0.024, surf, q(7, 4), { cols: 4 });
  };
  const c = d.cape;
  const dyeOf = (f: CapeForm): Surface => (f.pattern === 'plaid' ? S.tintPlaid : f.color !== undefined && !f.dyed ? cloth(f.color) : f.dyed ? S.tintCloth : cloth(0x5c5240));
  const fur = c?.base === 'fur';
  if (fur) mantle({ ...S.fur, color: c.color ?? (spec.culture === 'skarheim' ? 0x6e6254 : 0x4e3a2a) }, 0.13, 0.022);
  else if (c?.base === 'mail') mantle(metalOf(c.metal ?? 'steel', LAYER.mail), 0.12, 0.012);
  else if (c?.base === 'wool') mantle(dyeOf(c), 0.085, 0);
  else if (spec.helmet === 'hood') mantle(S.tintCloth, 0.09, 0);
  else if (!look && !shoulder && !has('furcollar') && !has('plaid') && !has('toga') && (spec.tier >= 2 || spec.culture === 'qazari') && !(has('collar') && armoured)) scarf(base === 'tunic' || base === 'robe' ? S.tintTrim : S.tintCloth);

  // ---- Cape: hung from the shoulders on two trailing bones, rippled in the vertex shader
  if (c && (c.base === 'wool' || c.base === 'fur' || c.base === 'pauldrons')) {
    // A traveller's cloak ends at the hip, a commander's nearly sweeps the ground
    const hang = c.base === 'pauldrons' ? 0.915 : (c.len ?? (look ? 0.62 : 0.8)) * 1.06;
    const rows = q(11, 6);
    const cols = q(17, 7);
    const fold = (u: number): number => Math.cos(u * 11);
    const at = (i: number, j: number, m = 0): V3 => {
      const t = i / (rows - 1);
      const u = (j / (cols - 1)) * 2 - 1;
      const top = 1 - smoothstep(t, 0, 0.16);
      return [u * (0.205 - armIn(fem, 1.43) * 0.8 + t * 0.1), 1.468 - t * hang - top * Math.pow(Math.abs(u), 2.2) * 0.035, -0.142 - m - t * 0.075 - (armoured ? 0.092 : 0.055) * smoothstep(t * hang, 0.4, 0.75) + (1 - Math.cos(u * 1.25)) * 0.11 * (1 - t * 0.6) + top * Math.pow(Math.abs(u), 3) * 0.05 + fold(u) * 0.013 * (0.25 + t)];
    };
    const capeW = (p: THREE.Vector3): [number, number, number] => (p.y > 1.38 ? [HB.cape1, HB.chest, clamp((p.y - 1.36) * 12, 0, 0.85)] : joint(1.02, 0.16, HB.cape1, HB.cape2)(p));
    const shade: Paint = (p, i, j, col) => { const t = i / (rows - 1); col.multiplyScalar(worn(p) * (1 - 0.34 * (0.5 + 0.5 * fold((j / (cols - 1)) * 2 - 1)) * (0.4 + t * 0.6)) * (i === rows - 1 ? 0.6 : 1) * (1 - 0.3 * smoothstep(0.7 - p.y, 0, 0.35))); };
    const wave = (i: number): number => Math.pow(i / (rows - 1), 1.4) * 0.05;
    b.grid(rows, cols, (i, j) => at(i, j), { surf: c.base === 'fur' ? { ...S.darkCloth, color: 0x4a4036 } : c.base === 'pauldrons' ? S.tintCloth : dyeOf(c), from: [0, 1.1, 0.2], weights: capeW, wave, paint: shade });
    if (hi && (c.pattern === 'border' || c.pattern === 'halves' || c.base === 'pauldrons')) b.grid(2, cols, (i, j) => at(rows - 1.75 + i * 0.6, j, 0.009), { surf: S.tintTrim, from: [0, 1.1, 0.2], weights: capeW, wave: () => wave(rows - 1.4), paint: (p, _i, _j, col) => { col.multiplyScalar(worn(p) * 0.85); } });
    if (hi && c.pattern === 'stripes') [3, 6, 10, 13].forEach((k) => { const jj = Math.round((k / 16) * (cols - 1)); b.grid(rows, 2, (i, j) => at(i, jj + (j - 0.5) * 0.7, 0.007), { surf: S.tintTrim, from: [0, 1.1, 0.2], weights: capeW, wave }); });
    if (hi) {
      const z = fur ? 0.112 : 0.118;
      b.rod([0.085, 1.42, z - 0.012], [-0.085, 1.42, z - 0.012], 0.006, 0.006, 5, S.leather, HB.chest);
      [0.09, -0.09].forEach((x) => b.ball([x, 1.42, z - 0.008], [0.022, 0.022, 0.011], 5, 10, trim, HB.chest));
    }
  }
}
