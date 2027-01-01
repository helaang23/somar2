/**
 * Draws hundreds of soldiers in a handful of calls. Every pose of every clip is baked once into a
 * small float texture (one row per frame, three texels per bone); each instance only names its rows,
 * so there is no skeleton, mixer or bone upload per man. Nearby men keep full rigs, see SolmarEngine.
 */
import * as THREE from 'three';
import { helmStyle } from '../data/forms';
import { troopForms } from '../data/styleGuides';
import type { TroopDef } from '../data/types';
import { motionOf, type ClipId, type Grip } from './CharacterClips';
import type { Livery } from '../data/liveries';
import { buildHeldGeometry, buildHorseGeometry, buildHumanGeometry, holdClassOf, plainFace, type HumanSpec } from './CharacterGeometry';
import { kitFor, kitGeometry } from './KitLibrary';
import { LAYER, type CharacterSurfaces } from './SurfaceArrays';
import { SKIN_PALETTE } from '../three/faceDna';
import { createCharacterMaterial } from './CharacterMaterial';
import { HB, BONES, RIDER_ROOT, boneInverses, type RigKind } from './CharacterSkeleton';
import { patchMaterial } from './materials';

export type CrowdLoco = 'Idle' | 'Walk' | 'Run' | 'Trot' | 'Gallop';
export type CrowdAct = 'AttackUp' | 'AttackDown' | 'AttackLeft' | 'AttackRight' | 'Shoot' | 'Throw' | 'ShieldBlock' | 'Couch' | 'Cheer';
const FRAMES = 16;
const HUMAN_CLIPS = ['Idle', 'Walk', 'Run', 'RideIdle', 'RideWalk', 'RideTrot', 'RideGallop', 'AttackUp', 'AttackDown', 'AttackLeft', 'AttackRight', 'Shoot', 'Throw', 'ShieldBlock', 'Couch', 'Cheer', 'FallBack', 'FallFront'] as const;
const HORSE_CLIPS = ['Idle', 'Walk', 'Trot', 'Gallop'] as const;
/** Natural speed and period of each gait, to keep feet from skating. */
const PACE: Record<string, [number, number]> = { Walk: [1.45, 1.02], Run: [3.7, 0.68], Trot: [3.9, 0.68], Gallop: [8.4, 0.47], Idle: [0, 9] };
/** The distant figure of one rank, from its Blender kit when there is one. */
const farFigure = (s: HumanSpec): THREE.BufferGeometry => {
  const kit = kitFor(s);
  return kit ? kitGeometry(kit, s, 1, s.weapon === 'sword_1h' ? null : buildHeldGeometry(s)) : buildHumanGeometry(s);
};
export const gaitStep = (loco: CrowdLoco, speed: number, dt: number): number => { const [v, p] = PACE[loco]; return (dt / p) * (v ? THREE.MathUtils.clamp(speed / v, 0.45, 1.9) : 1); };
export const crowdLoco = (speed: number, mounted: boolean): CrowdLoco => (mounted ? (speed > 5.6 ? 'Gallop' : speed > 2.6 ? 'Trot' : speed > 0.35 ? 'Walk' : 'Idle') : speed > 2.4 ? 'Run' : speed > 0.35 ? 'Walk' : 'Idle');

interface PoseBook { tex: THREE.DataTexture; row: Map<string, number>; seat: THREE.Matrix4[] }

function bakeBook(kind: RigKind, grip: Grip): PoseBook {
  const names: readonly string[] = kind === 'human' ? HUMAN_CLIPS : HORSE_CLIPS;
  const bones = BONES[kind];
  const inv = boneInverses(kind);
  const width = bones.length * 3;
  const data = new Float32Array(width * names.length * FRAMES * 4);
  const row = new Map<string, number>();
  const seat: THREE.Matrix4[] = [];
  const world = bones.map(() => new THREE.Matrix4());
  const out = new THREE.Matrix4();
  const scale = new THREE.Vector3();
  names.forEach((name, c) => {
    row.set(name, c * FRAMES);
    const m = motionOf(`${kind}:${name}` as ClipId, grip);
    for (let f = 0; f < FRAMES; f++) {
      const last = m.local.length - 1;
      const pose = m.local[Math.round((f / (m.loop ? FRAMES : FRAMES - 1)) * last)];
      bones.forEach((b, i) => {
        const l = pose[i];
        world[i].compose(l.p, l.q, scale.setScalar(l.s));
        if (b.parent >= 0) world[i].premultiply(world[b.parent]);
        const e = out.multiplyMatrices(world[i], inv[i]).elements;
        const at = ((c * FRAMES + f) * width + i * 3) * 4;
        for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) data[at + r * 4 + k] = e[k * 4 + r];
      });
      if (kind === 'horse') seat[c * FRAMES + f] = world[0].clone().multiply(new THREE.Matrix4().makeTranslation(RIDER_ROOT.x, RIDER_ROOT.y, RIDER_ROOT.z));
    }
  });
  const tex = new THREE.DataTexture(data, width, names.length * FRAMES, THREE.RGBAFormat, THREE.FloatType);
  tex.needsUpdate = true;
  return { tex, row, seat };
}

/** Merges vertices that share a cell and a bone: a silhouette with a fraction of the triangles. */
export function thin(src: THREE.BufferGeometry, cell: number, fine: number, fineBones: ReadonlySet<number>): THREE.BufferGeometry {
  const a = src.attributes;
  const names = ['position', 'normal', 'uv', 'color', 'aSurf', 'aWave', 'skinIndex', 'skinWeight'];
  const map = new Map<string, number>();
  const to: number[] = [];
  const sum: number[][] = [];
  const out: number[] = [];
  for (let i = 0; i < a.position.count; i++) {
    const heavy = a.skinWeight.getX(i) >= a.skinWeight.getY(i) ? a.skinIndex.getX(i) : a.skinIndex.getY(i);
    const c = fineBones.has(heavy) ? fine : cell;
    const key = `${heavy}|${Math.round(a.aSurf.getZ(i) * 2)}|${Math.round(a.position.getX(i) / c)}|${Math.round(a.position.getY(i) / (c * 1.5))}|${Math.round(a.position.getZ(i) / c)}`;
    let v = map.get(key);
    if (v === undefined) { v = map.size; map.set(key, v); sum.push([i, 0, 0, 0, 0, 0, 0, 0]); out.push(0); }
    const s = sum[v];
    // On the head the outermost surface gives the cell its colour, or skulls would show through helmets
    if (heavy === HB.head && fineBones.size) {
      const r = Math.hypot(a.position.getX(i), a.position.getY(i) - 1.62, a.position.getZ(i));
      if (r > out[v]) { out[v] = r; s[0] = i; }
    }
    s[1] += a.position.getX(i); s[2] += a.position.getY(i); s[3] += a.position.getZ(i);
    s[4] += a.normal.getX(i); s[5] += a.normal.getY(i); s[6] += a.normal.getZ(i); s[7]++;
    to.push(v);
  }
  const idx: number[] = [];
  const seen = new Set<string>();
  const ix = src.index!;
  for (let t = 0; t < ix.count; t += 3) {
    const [p, q, r] = [to[ix.getX(t)], to[ix.getX(t + 1)], to[ix.getX(t + 2)]];
    if (p === q || q === r || p === r) continue;
    const key = [p, q, r].sort((x, y) => x - y).join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    idx.push(p, q, r);
  }
  const g = new THREE.BufferGeometry();
  names.forEach((n) => {
    const from = a[n];
    const arr = new (from.array.constructor as new (n: number) => Float32Array)(sum.length * from.itemSize);
    sum.forEach((s, v) => {
      if (n === 'position') { arr[v * 3] = s[1] / s[7]; arr[v * 3 + 1] = s[2] / s[7]; arr[v * 3 + 2] = s[3] / s[7]; return; }
      if (n === 'normal') { const l = Math.hypot(s[4], s[5], s[6]) || 1; arr[v * 3] = s[4] / l; arr[v * 3 + 1] = s[5] / l; arr[v * 3 + 2] = s[6] / l; return; }
      for (let k = 0; k < from.itemSize; k++) arr[v * from.itemSize + k] = from.getComponent(s[0], k);
    });
    g.setAttribute(n, new THREE.BufferAttribute(arr, from.itemSize, from.normalized));
  });
  g.setIndex(idx);
  return g;
}

const DECL = /* glsl */ `
attribute vec4 skinIndex, skinWeight, iPose;
uniform highp sampler2D tPose;
mat4 crowdBone(int bone, int row) {
  int x = bone * 3;
  vec4 a = texelFetch(tPose, ivec2(x, row), 0), b = texelFetch(tPose, ivec2(x + 1, row), 0), c = texelFetch(tPose, ivec2(x + 2, row), 0);
  return mat4(a.x, b.x, c.x, 0.0, a.y, b.y, c.y, 0.0, a.z, b.z, c.z, 0.0, a.w, b.w, c.w, 1.0);
}
mat4 crowdPose(float bone) {
  mat4 m = crowdBone(int(bone + 0.5), int(iPose.x + 0.5));
  // Hips, legs and horses follow the stride; everything above the belt can strike or guard
  if (iPose.z > 0.0 && bone > 0.5 && (bone < 15.5 || bone > 21.5)) m = m * (1.0 - iPose.z) + crowdBone(int(bone + 0.5), int(iPose.y + 0.5)) * iPose.z;
  return m;
}`;
const BASE = 'mat4 crowdM = crowdPose(skinIndex.x) * skinWeight.x + (skinWeight.y > 0.0 ? crowdPose(skinIndex.y) * skinWeight.y : mat4(0.0));';
type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];
const pose = (shader: Shader, tex: THREE.Texture): void => {
  shader.uniforms.tPose = { value: tex };
  shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${DECL}`).replace('#include <skinbase_vertex>', BASE).replace('#include <skinnormal_vertex>', 'objectNormal = mat3(crowdM) * objectNormal;')
    .replace('#include <skinning_vertex>', 'transformed = (crowdM * vec4(transformed, 1.0)).xyz;');
};

const WHITE = new THREE.Color(1, 1, 1);
class Batch {
  public mesh: THREE.InstancedMesh;
  public n = 0;
  private cap = 0;
  private pose!: THREE.InstancedBufferAttribute;
  private cloth!: THREE.InstancedBufferAttribute;
  private trim!: THREE.InstancedBufferAttribute;

  constructor(private readonly parent: THREE.Object3D, private readonly geo: THREE.BufferGeometry, private readonly mat: THREE.Material, private readonly depth: THREE.Material, private readonly shadow: boolean) {
    this.mesh = null as unknown as THREE.InstancedMesh;
    this.grow(64);
  }

  private grow(cap: number): void {
    const old = this.mesh;
    const was = [this.pose, this.cloth, this.trim];
    this.cap = cap;
    this.pose = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.cloth = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    this.trim = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    // Shared vertex data, own instance data
    const g = new THREE.BufferGeometry();
    Object.entries(this.geo.attributes).forEach(([k, v]) => g.setAttribute(k, v));
    g.setIndex(this.geo.index);
    g.setAttribute('iPose', this.pose);
    g.setAttribute('iCloth', this.cloth);
    g.setAttribute('iTrim', this.trim);
    this.mesh = new THREE.InstancedMesh(g, this.mat, cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.shadow;
    this.mesh.receiveShadow = true;
    this.mesh.customDepthMaterial = this.depth;
    this.mesh.userData.sharedMaterial = true;
    if (old) {
      (this.mesh.instanceMatrix.array as Float32Array).set(old.instanceMatrix.array as Float32Array);
      [this.pose, this.cloth, this.trim].forEach((x, i) => (x.array as Float32Array).set(was[i].array as Float32Array));
      old.removeFromParent();
      old.dispose();
    }
    this.parent.add(this.mesh);
  }

  public push(m: THREE.Matrix4, lower: number, upper: number, weight: number, cloth: THREE.Color, trim: THREE.Color, wear: number, tone: THREE.Color = WHITE): void {
    if (this.n >= this.cap) this.grow(this.cap * 2);
    this.mesh.setMatrixAt(this.n, m);
    this.pose.setXYZW(this.n, lower, upper, weight, wear);
    this.cloth.setXYZ(this.n, cloth.r, cloth.g, cloth.b);
    // Complexion travels in the fourth number, three steps of 1/63, so no phone runs out of attributes
    const step = (v: number): number => Math.min(255, Math.round(v * 63));
    this.trim.setXYZW(this.n, trim.r, trim.g, trim.b, step(tone.r) * 65536 + step(tone.g) * 256 + step(tone.b));
    this.n++;
  }

  public commit(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n) [this.mesh.instanceMatrix, this.pose, this.cloth, this.trim].forEach((a) => { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; });
    this.n = 0;
  }
  public dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.dispose(); }
}

export interface CrowdMan {
  def: TroopDef;
  mounted: boolean;
  /** Varies coat and complexion. */
  seed: number;
  x: number; y: number; z: number;
  yaw: number;
  pitch: number;
  roll?: number;
  scale: number;
  /** Which of his kind's heads he wears close up; from afar only its complexion shows. */
  head?: number;
  loco: CrowdLoco;
  phase: number;
  act: CrowdAct | null;
  /** 0..1 through the action, and how far it has taken over the torso. */
  at: number;
  weight: number;
  /** Set once a man goes down: 0..1 through the fall. */
  fall?: { back: boolean; at: number };
}

const FINE_HUMAN = new Set(['weapon', 'bow', 'nock', 'arrow', 'handR', 'handL'].map((n) => BONES.human.findIndex((b) => b.name === n)));
const NONE: ReadonlySet<number> = new Set();
const _m = new THREE.Matrix4();
const _r = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

export class CrowdRenderer {
  private readonly books = new Map<string, PoseBook>();
  private readonly geos = new Map<string, THREE.BufferGeometry>();
  private readonly mats = new Map<PoseBook, { lit: THREE.Material; depth: THREE.Material }>();
  private readonly batches = new Map<string, Batch>();
  private readonly tints = new Map<string, THREE.Color>();
  public drawn = 0;

  /** `farAt`: metres beyond which the plainest silhouettes take over. */
  constructor(private readonly parent: THREE.Object3D, private readonly surfaces: CharacterSurfaces, private readonly shadows: boolean, private readonly farAt: number, private readonly onNew: (o: THREE.Object3D) => void) {}

  private book(kind: RigKind, grip: Grip): PoseBook {
    const key = kind === 'horse' ? 'horse' : `${grip.hold}${grip.shield}`;
    let b = this.books.get(key);
    if (!b) { b = bakeBook(kind, grip); this.books.set(key, b); }
    return b;
  }

  private material(b: PoseBook): { lit: THREE.Material; depth: THREE.Material } {
    let m = this.mats.get(b);
    if (!m) {
      const lit = patchMaterial(createCharacterMaterial(this.surfaces, { cloth: '#fff', trim: '#fff' }, 'all'), 'crowd', (s) => {
        pose(s, b.tex);
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 iCloth;\nattribute highp vec4 iTrim;\nvarying vec3 vCloth, vTrim;\nvarying float vWear;').replace('#include <begin_vertex>', 'vWear = iPose.w;\nvCloth = iCloth;\nvTrim = iTrim.xyz;\n#include <begin_vertex>')
          .replace('#include <color_vertex>', '#include <color_vertex>\nif (abs(aSurf.w - SKIN) < 0.5) vColor.rgb *= vec3(floor(iTrim.w / 65536.0), floor(mod(iTrim.w, 65536.0) / 256.0), mod(iTrim.w, 256.0)) / 63.0;'.replace('SKIN', `${LAYER.skin}.0`));
        s.fragmentShader = s.fragmentShader.replace('uniform vec3 uCloth, uTrim;', 'varying vec3 vCloth, vTrim;\nvarying float vWear;').replace('#define FX_WEAR 1.0', '#define FX_WEAR vWear').replace('mix(vec3(1.0), uTrim, mTrim), uCloth', 'mix(vec3(1.0), vTrim, mTrim), vCloth');
      });
      const depth = patchMaterial(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), 'crowd-depth', (s) => {
        pose(s, b.tex);
        // Men who are down throw no shadow: their triangles fold into a point
        s.vertexShader = s.vertexShader.replace('#include <project_vertex>', 'if (iPose.z < 0.0) transformed = vec3(0.0);\n#include <project_vertex>');
      });
      m = { lit, depth };
      this.mats.set(b, m);
    }
    return m;
  }

  private geometry(key: string, far: boolean, fine: ReadonlySet<number>, build: () => THREE.BufferGeometry): THREE.BufferGeometry {
    const id = `${key}#${far ? 2 : 1}`;
    let g = this.geos.get(id);
    if (!g) {
      const src = build();
      g = thin(src, far ? 0.17 : 0.075, far ? 0.07 : 0.035, fine);
      src.dispose();
      this.geos.set(id, g);
    }
    return g;
  }

  private batch(key: string, far: boolean, b: PoseBook, fine: ReadonlySet<number>, build: () => THREE.BufferGeometry): Batch {
    const id = `${key}#${far ? 2 : 1}`;
    let x = this.batches.get(id);
    if (!x) {
      const m = this.material(b);
      x = new Batch(this.parent, this.geometry(key, far, fine, build), m.lit, m.depth, this.shadows && !far);
      this.batches.set(id, x);
      this.onNew(x.mesh);
    }
    return x;
  }

  private tint(c: string): THREE.Color {
    let t = this.tints.get(c);
    if (!t) { t = new THREE.Color(c); this.tints.set(c, t); }
    return t;
  }

  /** Queues one man (and his horse) for this frame. */
  public add(u: CrowdMan, dye: Livery, distance: number): void {
    const { def } = u;
    const far = distance > this.farAt;
    const grip: Grip = { hold: holdClassOf(def.weaponKind), shield: def.hasShield && !['bow', 'crossbow', 'sword_2h', 'axe_2h', 'mace_2h', 'polearm_2h'].includes(def.weaponKind) };
    const human = this.book('human', grip);
    // Some come clean from the baggage, some from the front of three fights
    const wear = 0.3 + ((u.seed * 37) % 17) / 11;
    const c = this.tint(dye.cloth);
    const trim = this.tint(dye.trim);
    _m.compose(_p.set(u.x, u.y, u.z), _q.setFromEuler(_e.set(u.pitch, u.yaw, u.roll ?? 0)), _s.setScalar(u.scale));
    const frame = (t: number, loop: boolean): number => (loop ? Math.floor((((t % 1) + 1) % 1) * FRAMES) : Math.min(FRAMES - 1, Math.floor(t * FRAMES)));
    let loco: string = u.loco;
    if (u.mounted && !u.fall) {
      const horse = this.book('horse', grip);
      const { mount, bard } = troopForms(def);
      const coat = u.seed % (mount ? 2 : 3);
      const barded = def.tier >= 4;
      const row = horse.row.get(u.loco === 'Run' ? 'Trot' : u.loco)! + frame(u.phase, true);
      this.batch(`q${coat}${mount ?? barded}${bard ?? ''}`, far, horse, NONE, () => buildHorseGeometry({ coat, barded, mount, bard, tack: bard ? undefined : 'saddle', lod: 1 } as Parameters<typeof buildHorseGeometry>[0])).push(_m, row, 0, 0, c, trim, wear);
      _m.multiply(_r.copy(horse.seat[row]));
      loco = `Ride${u.loco}`;
      this.drawn++;
    }
    const b = this.batch(`h${def.id}`, far, human, FINE_HUMAN, () => farFigure({ culture: def.culture, helmet: helmStyle(troopForms(def).helm, def.helmetStyle), weapon: def.weaponKind, shield: grip.shield, tier: Math.min(6, Math.max(1, def.tier)), skin: 1, lod: 1, grips: 'both', forms: troopForms(def) } as Parameters<typeof buildHumanGeometry>[0]));
    const low = u.fall ? human.row.get(u.fall.back ? 'FallBack' : 'FallFront')! + frame(u.fall.at, false) : human.row.get(loco)! + frame(u.phase, true);
    const up = u.act && !u.fall ? human.row.get(u.act)! + frame(u.at, u.act === 'Cheer') : 0;
    b.push(_m, low, up, u.fall ? -1 : u.act ? u.weight : 0, c, trim, wear, this.tone(def, u.head ?? 1));
    this.drawn++;
  }

  /** Complexion of one head against the one baked into the rank's mesh. */
  private tone(def: TroopDef, head: number): THREE.Color {
    const key = `tone${def.id}${head}`;
    let t = this.tints.get(key);
    if (!t) {
      const at = (skin: number): THREE.Color => new THREE.Color(SKIN_PALETTE[plainFace({ culture: def.culture, tier: Math.min(6, Math.max(1, def.tier)), weapon: def.weaponKind, skin }).skinTone]);
      const base = at(1);
      t = at(head);
      t.setRGB(t.r / base.r, t.g / base.g, t.b / base.b);
      this.tints.set(key, t);
    }
    return t;
  }

  /** Builds a troop's ranks before they are needed. */
  public warm(def: TroopDef, mounted: boolean): void {
    const man: CrowdMan = { def, mounted, seed: 0, x: 0, y: -50, z: 0, yaw: 0, pitch: 0, scale: 1, loco: 'Idle', phase: 0, act: null, at: 0, weight: 0 };
    for (man.seed = 0; man.seed < (mounted ? 3 : 1); man.seed++) { this.add(man, { cloth: '#ffffff', trim: '#ffffff' }, 0); this.add(man, { cloth: '#ffffff', trim: '#ffffff' }, 1e6); }
    this.batches.forEach((b) => { b.n = 0; });
  }
  public commit(): void { this.batches.forEach((b) => b.commit()); }
  public begin(): void { this.drawn = 0; }
  public get triangles(): number { let n = 0; this.batches.forEach((b) => { n += (b.mesh.geometry.index!.count / 3) * b.mesh.count; }); return n; }

  public dispose(): void {
    this.batches.forEach((b) => b.dispose());
    this.batches.clear();
    this.geos.forEach((g) => g.dispose());
    this.geos.clear();
    this.mats.forEach((m) => { m.lit.dispose(); m.depth.dispose(); });
    this.mats.clear();
    this.books.forEach((b) => b.tex.dispose());
    this.books.clear();
  }
}
