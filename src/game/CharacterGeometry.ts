import * as THREE from 'three';
import type { CultureId, FaceDNA, TroopDef, WeaponKind } from '../data/types';
import { HELM_FORMS, gradeOf, readForm, type ShieldOutline } from '../data/forms';
import { CULTURE_STYLE_GUIDES, armOf, type FormSet } from '../data/styleGuides';
import { SHIELD_AT, buildShield, buildWeapon } from './ArmsForm';
import { buildHelm } from './HelmForm';
import { buildBody, buildNeck } from './BodyForm';
import { HB, HUMAN, QB } from './CharacterSkeleton';
import { Builder, S, hairOf, headLocal, headScale, joint, only, skinOf, type Ring, type Surface, type V3, type Weights } from './MeshBuilder';
import { LAYER } from './SurfaceArrays';
import { sculptInto } from '../three/characterMeshBuilder';
import { BEARD_STYLES, HAIR_PALETTE, HEADS, SKIN_PALETTE, soldierFace } from '../three/faceDna';
import { valueNoise } from './noise';

export const HORSE_COATS = [0x5a3a24, 0x2a2420, 0x7a5232, 0x9a9084, 0x43291a];

export type BodyLook = 'tunic' | 'robe' | 'gambeson' | 'leather' | 'mail' | 'lamellar' | 'plate' | 'gilded';
export type ShieldShape = ShieldOutline;
/** What each worn piece looks like, independent of any soldier tier. */
export interface GearLook {
  body: BodyLook;
  cape: 'none' | 'wool' | 'mail' | 'pauldrons' | 'fur';
  hands: 'bare' | 'wraps' | 'leather' | 'plate';
  legs: 'bare' | 'shoes' | 'boots' | 'greaves';
  /** Weapons carried but not drawn. */
  slung: WeaponKind[];
  /** Shield on the back while both hands are busy. */
  shieldOnBack?: boolean;
}

export interface HumanSpec {
  /** Shapes of the pieces worn and carried; what is left out follows the realm's own style. */
  forms?: FormSet;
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
  /** Which of the kind's heads (0..2), or a colour for named people. */
  skin: number;
  /** 0 stubble, 1 short, 2 full; left out, the people's own habits decide. */
  beard?: number;
  hair?: string;
  /** Which fists close: `both` for two-handed arms and bows. */
  grips?: 'none' | 'right' | 'both';
  /** Leave the sword / shield out when a GLB replacement is attached instead. */
  bareWeapon?: boolean;
  bareShield?: boolean;
  /** Menus and portraits: stitches, nails, bindings. */
  fine?: boolean;
  /** 0 = close-up, 1 = battlefield distance. */
  lod: 0 | 1;
}

/** `none`: empty hands hanging at ease. */
export type HoldClass = 'none' | 'one' | 'two' | 'pole' | 'lance' | 'bow' | 'xbow' | 'throw';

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
  // Named people bring their own complexion; soldiers take one of the few heads their kind shares
  const face = spec.skin < HEADS ? plainFace(spec) : null;
  const skin = skinOf(face ? SKIN_PALETTE[face.skinTone] : spec.skin);
  const hairHex = spec.hair ? new THREE.Color(spec.hair).getHex() : HAIR_PALETTE[face?.hairColor ?? 1];
  const hair = hairOf(hairHex);

  buildBody(b, spec, skin);

  if (!spec.bareHead) {
    b.warp = headScale;
    if (hi) sculptInto(b, face ?? plainFace(spec), wearsOver(spec.helmet), { skin: skin.color, hair: hairHex });
    else {
      b.warp = null;
      buildNeck(b, skin, spec.female ? 0.9 : 1, 7, spec.female ? 1 : 0);
      b.warp = headScale;
      buildHead(b, face, spec, skin, hair);
    }
  }
  // Helmets sit above the brow; loose hair on a plain head is built with them
  b.warp = spec.helmet === 'none' ? headScale : (v) => { v.y += THREE.MathUtils.smoothstep(v.y, 1.5, 1.66) * 0.021; return headScale(v); };
  if (spec.helmet !== 'none' || !hi) buildHelmet(b, spec, hair, hi);
  b.warp = null;
  if (!spec.bareWeapon) buildWeapon(b, spec.weapon, hi, armFor(spec), hi && !!spec.fine);
  const shape = shieldFor(spec);
  if (spec.shield && !spec.bareShield) buildShield(b, shape, hi, hi && !!spec.fine);
  else if (spec.forms?.shield && look?.shieldOnBack) {
    b.place = { at: new THREE.Matrix4().makeTranslation(0, 1.2, -0.27).multiply(new THREE.Matrix4().makeRotationY(Math.PI)).multiply(new THREE.Matrix4().makeTranslation(-SHIELD_AT[0], -SHIELD_AT[1], 0)), bone: HB.chest };
    buildShield(b, shape, hi, hi && !!spec.fine);
    b.place = null;
  }
  // Undrawn weapons: short ones at the right hip, long ones across the back
  (look?.slung ?? []).slice(0, 3).forEach((kind, n) => {
    const long = holdClassOf(kind) !== 'one' && kind !== 'throwing_axe' && kind !== 'throwing_knife';
    const grip = new THREE.Matrix4().makeTranslation(kind === 'bow' ? -0.22 : 0.22, -0.81, 0);
    const pose = new THREE.Matrix4();
    const along = (x: number, y: number, z: number): THREE.Matrix4 => pose.makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(_v.set(0, 1, 0), new THREE.Vector3(x, y, z).normalize()));
    if (kind === 'sword_1h') along(0.056, -0.91, -0.41).scale(_v.set(0.72, 1, 0.72)).setPosition(0.191, 1.085, 0.098);
    else if (kind.startsWith('sword')) along(0.42, -0.9, -0.03).setPosition(-0.17 + n * 0.05, 1.5, -0.2 - n * 0.035);
    else if (long) along(-0.48 + n * 0.3, 0.87, 0).setPosition(0.02 - n * 0.05, 1.18, -0.19 - n * 0.035);
    // Short hafts hang head down outside the skirt, through a loop on the belt
    else along(-0.1, -0.95, -0.24).setPosition(-0.232, 1.02, 0.045 - n * 0.09);
    b.place = { at: pose.multiply(grip), bone: long ? HB.chest : HB.hips };
    if (kind === 'lance') buildWeapon(b, 'spear', hi, spec.forms?.slung?.[n], hi && !!spec.fine);
    else buildWeapon(b, kind, hi, spec.forms?.slung?.[n] ?? armOf(culture, kind, spec.tier), hi && !!spec.fine);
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
  if (part === 'shield') buildShield(b, shieldFor(spec), spec.lod === 0, spec.lod === 0 && !!spec.fine);
  else buildWeapon(b, spec.weapon, spec.lod === 0, armFor(spec), spec.lod === 0 && !!spec.fine);
  const g = b.build();
  const at = HUMAN[HB[part]].at;
  g.translate(-at[0], -at[1], -at[2]);
  return g;
}

const armFor = (s: HumanSpec): string => s.forms?.arm ?? armOf(s.culture, s.weapon, s.tier);
const shieldFor = (s: HumanSpec): string => s.forms?.shield ?? `${CULTURE_STYLE_GUIDES[s.culture].shield}.${gradeOf(s.tier)}`;

/** Helmets that hide the hair; a hood only frames it. */
export const wearsOver = (h: HumanSpec['helmet']): boolean => h !== 'none' && h !== 'hood';

/** One of the few heads a kind of soldier shares: same trade, people and number, same man. */
export function plainFace(spec: Pick<HumanSpec, 'culture' | 'tier' | 'weapon' | 'skin' | 'beard' | 'female'>): FaceDNA {
  const d = soldierFace(spec.culture, `${spec.culture}${spec.tier}${spec.weapon}`, spec.skin, spec.female ? 'female' : 'male');
  return spec.beard === undefined ? d : { ...d, beardStyle: BEARD_STYLES.indexOf((['stubble', 'short', 'full'] as const)[Math.min(2, Math.max(0, spec.beard))]) };
}
/** Beards seen from the ranks: none, short, long. */
const beardBulk = (d: FaceDNA): number => ({ none: 0, stubble: 0, short: 1, goatee: 1, moustache: 0, sideburns: 0, full: 2, forked: 2, braided: 2 })[BEARD_STYLES[d.beardStyle]];

const _l = new THREE.Vector3();
const _v = new THREE.Vector3();
export const gauss = (x: number, y: number, sx: number, sy: number): number => Math.exp(-((x * x) / (sx * sx) + (y * y) / (sy * sy)));

/** Head for battlefield distance. */
function buildHead(b: Builder, face: FaceDNA | null, spec: HumanSpec, skin: Surface, hair: Surface): void {
  const q = (_h: number, l: number): number => l;
  const cy = 1.7;
  const H = HB.head;

  // Skull sculpted from an ellipsoid; columns crowd towards the face so features stay sharp
  const rows = q(26, 9);
  const cols = q(33, 11);
  const beardHex = hair.color;
  // Nothing of the skull is built where a helmet hides it
  const top = wearsOver(spec.helmet) ? 1.16 : 0;
  b.grid(
    rows, cols,
    (i, j) => {
      const th = top + (i / (rows - 1)) * (Math.PI - top);
      const uu = (j / (cols - 1)) * 2 - 1;
      const ph = Math.PI * Math.sign(uu) * Math.pow(Math.abs(uu), 1.15);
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
        d += gauss(x, y + 0.02, 0.0145, 0.02) * 0.026; // nose tip
        d += gauss(x, y - 0.004, 0.0085, 0.024) * 0.013; // bridge
        d -= (gauss(x - 0.0308, y - 0.0085, 0.016, 0.0115) + gauss(x + 0.0308, y - 0.0085, 0.016, 0.0115)) * 0.013; // sockets
        d += (gauss(x - 0.03, y - 0.026, 0.022, 0.008) + gauss(x + 0.03, y - 0.026, 0.022, 0.008)) * 0.0065; // brow
        d += (gauss(x - 0.045, y + 0.014, 0.016, 0.015) + gauss(x + 0.045, y + 0.014, 0.016, 0.015)) * 0.006; // cheekbones
        d += gauss(x, y + 0.054, 0.025, 0.006) * 0.007 + gauss(x, y + 0.066, 0.021, 0.006) * 0.007; // lips
        d -= gauss(x, y + 0.06, 0.028, 0.0028) * 0.005; // mouth line
        d += gauss(x, y + 0.088, 0.024, 0.016) * 0.013; // chin
        z += d * w;
        // Jaw corners
        x *= 1 + gauss(Math.abs(x) - 0.055, y + 0.062, 0.02, 0.02) * 0.07;
      }
      return [x, cy + y, z + 0.008];
    },
    {
      surf: skin, wrap: true, weights: only(H),
      paint: (at, _i, _j, c) => {
        const p = headLocal(at, _l);
        const y = p.y - cy;
        const f = THREE.MathUtils.smoothstep(p.z, 0.03, 0.07);
        const shade = 1 - (gauss(p.x - 0.031, y - 0.0095, 0.02, 0.014) + gauss(p.x + 0.031, y - 0.0095, 0.02, 0.014)) * 0.3 * f;
        const lip = (gauss(p.x, y + 0.055, 0.025, 0.006) + gauss(p.x, y + 0.066, 0.021, 0.006)) * f;
        const line = gauss(p.x, y + 0.0605, 0.027, 0.0026) * f;
        c.multiplyScalar(shade * (1 - line * 0.55));
        c.r *= 1 + lip * 0.08; c.g *= 1 - lip * 0.24; c.b *= 1 - lip * 0.2;
        const flush = (gauss(p.x - 0.045, y + 0.02, 0.02, 0.018) + gauss(p.x + 0.045, y + 0.02, 0.02, 0.018) + gauss(p.x, y + 0.024, 0.012, 0.012)) * f;
        c.g *= 1 - flush * 0.09; c.b *= 1 - flush * 0.09;
        // Eyebrows and stubble are painted, not tinted
        const brow = (gauss(p.x - 0.031, y - 0.0255, 0.019, 0.0045) + gauss(p.x + 0.031, y - 0.0255, 0.019, 0.0045)) * f;
        const stub = THREE.MathUtils.smoothstep(-y, 0.034, 0.07) * THREE.MathUtils.smoothstep(p.z, -0.01, 0.03) * 0.3 * (1 - lip);
        c.lerp(new THREE.Color(beardHex), Math.min(0.85, brow * 0.85 + stub));
      },
    }
  );
  const beard = face ? beardBulk(face) : spec.beard ?? 0;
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
  }
}

/** Lathed skull piece: profile of [height above skull centre, radius]. */
function buildHelmet(b: Builder, spec: HumanSpec, hair: Surface, hi: boolean): void {
  const named = readForm(HELM_FORMS, spec.forms?.helm);
  if (named?.form.skull) { buildHelm(b, named.form, named.grade, hi, hi && !!spec.fine); return; }
  const q = (h: number, l: number): number => (hi ? (spec.fine ? h : Math.max(l, Math.round(h * 0.75))) : l);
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
    }, { surf, weights: (p) => [H, HB.chest, THREE.MathUtils.clamp((1.515 - p.y) * 6, 0, 0.7)], from: [0, cy - 0.05, 0] });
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
    case 'wrap': {
      // Civilian turban: one long cloth wound slantwise over a soft crown, the end left hanging
      const R = q(15, 6);
      const C = q(29, 11);
      const fold = (t: number, a: number): number => Math.abs(Math.sin(t * 8.2 + Math.sin(a + 0.5) * 1.15));
      b.grid(R, C, (i, j) => {
        const t = i / (R - 1);
        const a = (j / (C - 1)) * Math.PI * 2;
        const u = t * Math.PI;
        const r = (0.099 + 0.017 * Math.sin(u)) * Math.min(1, Math.sqrt(Math.max(0, Math.cos(u * 0.5))) * 1.22) + fold(t, a) * 0.0075 * (1 - t * 0.7);
        return [Math.sin(a) * r, cy + 0.02 + t * 0.135 + Math.sin(t * Math.PI) * Math.sin(a + 0.5) * 0.006, Math.cos(a) * r * 1.12 - 0.004 - t * 0.008];
      }, { surf: S.linen, wrap: true, weights: only(H), from: [0, cy + 0.05, 0], paint: (_p, i, j, c) => { c.multiplyScalar(0.5 + 0.62 * Math.pow(fold(i / (R - 1), (j / (C - 1)) * Math.PI * 2), 0.6)); } });
      b.grid(4, C, (i, j) => { const a = (j / (C - 1)) * Math.PI * 2; const r = 0.1175 + Math.sin((i / 3) * Math.PI) * 0.007; return [Math.sin(a) * r, cy + 0.034 + i * 0.0095 + (1 + Math.cos(a - 0.7)) * 0.016, Math.cos(a) * r * 1.12 - 0.006]; }, { surf: S.tintCloth, wrap: true, weights: only(H), from: [0, cy + 0.05, 0], paint: (_p, i, _j, c) => { c.multiplyScalar(i % 3 ? 1 : 0.55); } });
      b.grid(q(6, 3), 3, (i, j) => { const t = i / (q(6, 3) - 1); return [-0.082 - t * 0.012 + (j - 1) * 0.004, cy + 0.05 - t * 0.2, -0.05 + (j - 1) * 0.024 * (1 + t * 0.4) - t * 0.02]; }, { surf: S.tintCloth, weights: (p) => [H, HB.chest, THREE.MathUtils.clamp((1.56 - p.y) * 5, 0, 0.6)], from: [0, cy, 0], wave: (i) => i * 0.003 });
      return;
    }
    case 'veil': {
      // Head cloth falling to the shoulders, held by a twisted cord
      const R = q(13, 7);
      const C = q(25, 11);
      b.grid(R, C, (i, j) => {
        const t = i / (R - 1);
        const a = Math.PI + ((j / (C - 1)) * 2 - 1) * (Math.PI - 0.7 * THREE.MathUtils.smoothstep(t, 0.33, 0.52));
        const y = t < 0.45 ? Math.cos((t / 0.45) * Math.PI * 0.5) * 0.135 : -(t - 0.45) * 0.42;
        const r = t < 0.45 ? 0.103 * Math.sin((t / 0.45) * Math.PI * 0.5) : 0.103 + Math.pow((t - 0.45) / 0.55, 1.5) * 0.068;
        const fold = 1 + Math.sin(a * 9) * 0.03 * THREE.MathUtils.smoothstep(t, 0.45, 1);
        return [Math.sin(a) * r * fold, cy + 0.012 + y, Math.cos(a) * r * 1.13 * fold - 0.004];
      }, { surf: S.linen, weights: (p) => [H, HB.chest, THREE.MathUtils.clamp((1.56 - p.y) * 5, 0, 0.85)], from: [0, cy - 0.04, 0], wave: (i) => Math.max(0, i / (R - 1) - 0.5) * 0.012, paint: (p, i, j, c) => { c.multiplyScalar((0.8 + 0.2 * Math.sin((j / (C - 1)) * 30)) * (i === R - 1 ? 0.7 : 1)); } });
      [0.044, 0.058].forEach((y) => lathe([[y - 0.007, 0.101], [y, 0.108], [y + 0.007, 0.101]], S.tintCloth, -0.003, 1.13));
      return;
    }
    case 'furhat':
      // Felt crown in a thick fur brim that turns up over the ears
      lathe([[0.05, 0.1], [0.09, 0.096], [0.135, 0.07], [0.165, 0.03], [0.17, 0.006]], S.tintCloth, -0.002, 1.12, 'end');
      lathe([[0.006, 0.1], [0.012, 0.117], [0.04, 0.123], [0.066, 0.116], [0.074, 0.1]], { ...S.fur, color: spec.culture === 'khorgan' ? 0x8a5a2e : spec.culture === 'skarheim' ? 0x6e6254 : 0x4e3a2a }, 0, 1.12);
      return;
    case 'hood': {
      if (!hi) longHair();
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
      }, { surf: c, weights: (p) => [H, HB.chest, THREE.MathUtils.clamp((1.555 - p.y) * 5, 0, 0.85)], from: [0, cy - 0.04, 0] });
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
      else if (!hi) longHair();
      if (spec.culture === 'khorgan' && hi) b.rod([0, cy + 0.14, 0], [0, cy + 0.25, -0.05], 0.012, 0.03, 8, { ...S.fur, color: 0x2a1e18 }, H);
    }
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
