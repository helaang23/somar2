import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import modelFiles from 'virtual:solmar-models';
import { CULTURES } from '../data/cultures';
import type { AttackDir, CultureId, FaceDNA, TroopDef, WeaponKind } from '../data/types';
import { EXPRESSIONS, buildFaceGeometry, faceKey, type Expression } from '../three/characterMeshBuilder';
import { SKIN_PALETTE, bodyScale } from '../three/faceDna';
import {
  ACTION_TIMING, ATTACK_CLIP, HORSE_LOCO, HUMAN_LOCO, clipOf,
  type ClipId, type Grip, type HorseLoco, type HumanLoco, type UpperAction,
} from './CharacterClips';
import { buildGearGeometry, buildHorseGeometry, buildHumanGeometry, holdClassOf, type GearLook, type HorseSpec, type HumanSpec } from './CharacterGeometry';
import { createCharacterMaterial, type Tint } from './CharacterMaterial';
import { RIDER_ROOT, boneInverses, createBones, type RigKind } from './CharacterSkeleton';
import type { GlbLibrary, GlbRig } from './GlbAssets';

export interface SoldierOptions {
  culture: CultureId;
  clothColor?: string;
  secondaryColor?: string;
  helmetStyle?: TroopDef['helmetStyle'];
  weaponKind?: WeaponKind;
  hasShield?: boolean;
  mounted?: boolean;
  skinToneIdx?: number;
  scale?: number;
  armorTier?: number;
  beardStyle?: number;
  hairColor?: string;
  /** A real person: sculpted head, own build, skin and hair. */
  face?: FaceDNA;
  /** Worn pieces one by one; without it the outfit follows `armorTier`. */
  look?: GearLook;
  /** Nothing in the hand. */
  unarmed?: boolean;
  breed?: HorseSpec['breed'];
  tack?: HorseSpec['tack'];
  /** Always use the close-up mesh (menus, dialogue). */
  detailedPortrait?: boolean;
}

/** What the simulation tells a rig each frame. Speeds are true ground speeds. */
export interface Motion {
  speed: number;
  /** Travel direction relative to facing, radians; 0 = forward, +PI/2 = to the character's left. */
  angle: number;
  yawRate: number;
  blocking: boolean;
  crouching: boolean;
  couched: boolean;
  airborne: boolean;
  cheering: boolean;
  /** Ground pitch along the facing, radians, positive uphill. */
  slope: number;
  aimPitch: number;
  stunned: boolean;
  /** Metres from the camera, for level of detail. */
  distance: number;
}

export const AT_REST: Motion = {
  speed: 0, angle: 0, yawRate: 0, blocking: false, crouching: false, couched: false, airborne: false,
  cheering: false, slope: 0, aimPitch: 0, stunned: false, distance: 5,
};

const { damp, clamp } = THREE.MathUtils;
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _v = new THREE.Vector3();
const _m = new THREE.Matrix4();

const GAIT_NAMES = new Set(['Walk', 'Run', 'Sprint', 'StrafeL', 'StrafeR', 'CrouchWalk', 'RideWalk', 'RideTrot', 'RideGallop', 'Trot', 'Gallop']);

interface Layer {
  name: string;
  actions: { action: THREE.AnimationAction; upper: boolean }[];
  weight: number;
  target: number;
  duration: number;
  speed: number;
}

/**
 * Skeleton + meshes + mixer for one body, procedural or GLB. Locomotion clips are split into a
 * lower and an upper half so strikes, blocks and bow draws can replace the torso while the legs run.
 */
class AnimatedBody {
  public readonly root = new THREE.Group();
  public readonly nodes: Record<string, THREE.Object3D> = {};
  public readonly near: THREE.Object3D[] = [];
  public readonly far: THREE.Object3D[] = [];
  private readonly mixer: THREE.AnimationMixer;
  private readonly layers = new Map<string, Layer>();
  private readonly saved = new Map<THREE.Object3D, THREE.Quaternion>();
  private readonly upperActions = new Map<string, THREE.AnimationAction>();
  public current = '';
  public readonly skeletons: THREE.Skeleton[] = [];
  /** Share of the torso currently owned by strikes and guards. */
  public upperBusy = 0;

  constructor(public readonly kind: RigKind, private readonly grip: Grip, public readonly glb: GlbRig | null) {
    if (glb) {
      const scene = cloneSkinned(glb.source);
      this.root.add(scene);
      scene.updateMatrixWorld(true);
      Object.entries(glb.map).forEach(([c, n]) => {
        const o = scene.getObjectByName(n);
        if (o) this.nodes[c] = o;
      });
      scene.traverse((o) => {
        const m = o as THREE.SkinnedMesh;
        if (m.isMesh) this.near.push(m);
        if (m.isSkinnedMesh) {
          m.frustumCulled = false;
          this.skeletons.push(m.skeleton);
        }
      });
      this.mixer = new THREE.AnimationMixer(scene);
    } else {
      const set = createBones(kind);
      this.root.add(set.bones[0]);
      Object.assign(this.nodes, set.byName);
      const skeleton = new THREE.Skeleton(set.bones, boneInverses(kind));
      this.skeletons.push(skeleton);
      this.mixer = new THREE.AnimationMixer(this.root);
      // Names repeat between horse and rider, so bind tracks through this skeleton only
      (this.root as unknown as { skeleton: THREE.Skeleton }).skeleton = skeleton;
    }
  }

  public addSkin(geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], tier: 'near' | 'far'): THREE.SkinnedMesh {
    const mesh = new THREE.SkinnedMesh(geo, mat);
    mesh.bind(this.skeletons[0], new THREE.Matrix4());
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), this.kind === 'horse' ? 1.9 : 2.3);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.root.add(mesh);
    this[tier].push(mesh);
    return mesh;
  }

  private makeClip(name: string, part: 'full' | 'lower' | 'upper'): THREE.AnimationClip | null {
    const id = `${this.kind}:${name}` as ClipId;
    return this.glb ? this.glb.clip(id, this.grip, part) : clipOf(id, this.grip, part);
  }

  private speedOf(name: string): number {
    const own = this.kind === 'horse' ? HORSE_LOCO[name as HorseLoco] : HUMAN_LOCO[name as HumanLoco];
    return this.glb?.nativeSpeed(name) ?? own?.speed ?? 0;
  }

  /** Crossfades to a locomotion state; matching gaits keep their footfall phase. */
  public play(name: string, fade: number): void {
    if (this.current === name) return;
    const prev = this.layers.get(this.current);
    let layer = this.layers.get(name);
    if (!layer) {
      const parts: ('full' | 'lower' | 'upper')[] = this.kind === 'horse' ? ['full'] : ['lower', 'upper'];
      const actions = parts.flatMap((part) => {
        const clip = this.makeClip(name, part);
        return clip && clip.tracks.length ? [{ action: this.mixer.clipAction(clip), upper: part === 'upper' }] : [];
      });
      layer = { name, actions, weight: 0, target: 0, duration: actions[0]?.action.getClip().duration ?? 1, speed: this.speedOf(name) };
      this.layers.set(name, layer);
    }
    const l = layer;
    const oneShot = name === 'Jump';
    if (l.weight <= 0.001) {
      const phase = prev && GAIT_NAMES.has(name) && GAIT_NAMES.has(prev.name) ? prev.actions[0].action.time / prev.duration : oneShot ? 0 : Math.random();
      l.actions.forEach(({ action }) => {
        action.reset();
        action.time = phase * l.duration;
        action.setLoop(oneShot ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
        action.clampWhenFinished = oneShot;
        action.setEffectiveWeight(0);
        action.play();
      });
    }
    this.layers.forEach((x) => { x.target = x === l ? 1 : 0; });
    this.fade = Math.max(0.01, fade);
    if (!prev) l.weight = 1;
    this.current = name;
  }

  private fade = 0.2;

  /** Matches foot cadence to travel so planted feet do not skate. */
  public setGroundSpeed(speed: number, reverse: boolean): void {
    this.layers.forEach((l) => {
      const k = l.speed > 0 ? clamp(speed / l.speed, 0.45, 1.9) * (reverse ? -1 : 1) : 1;
      l.actions.forEach(({ action }) => { action.timeScale = k; });
    });
  }

  /** Phase of the active gait, 0..1. */
  public get phase(): number {
    const l = this.layers.get(this.current);
    return l && l.actions[0] ? l.actions[0].action.time / l.duration : 0;
  }

  public upper(name: UpperAction): THREE.AnimationAction | null {
    let a = this.upperActions.get(name);
    if (!a) {
      const clip = this.makeClip(name, 'upper');
      if (!clip || !clip.tracks.length) return null;
      a = this.mixer.clipAction(clip);
      this.upperActions.set(name, a);
    }
    return a;
  }

  /** Whole-body clip that overrides everything else. */
  public playFull(name: string): number {
    const clip = this.makeClip(name, 'full');
    if (!clip) return 0;
    this.layers.forEach((l) => { l.target = 0; });
    this.upperActions.forEach((a) => a.stop());
    this.upperBusy = 0;
    this.fade = 0.12;
    const action = this.mixer.clipAction(clip);
    action.reset().setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    this.layers.set(name, { name, actions: [{ action, upper: false }], weight: 0, target: 1, duration: clip.duration, speed: 0 });
    action.play();
    this.current = name;
    return clip.duration;
  }

  /** Undoes last frame's additive nudges, then advances every clip. */
  public advance(dt: number): void {
    this.saved.forEach((q, o) => o.quaternion.copy(q));
    this.saved.clear();
    const step = dt / this.fade;
    this.layers.forEach((l) => {
      if (l.weight !== l.target) l.weight = l.target > l.weight ? Math.min(l.target, l.weight + step) : Math.max(l.target, l.weight - step);
      l.actions.forEach(({ action, upper }) => {
        if (l.weight <= 0) {
          if (action.isRunning() || action.enabled) action.stop();
        } else {
          action.enabled = true;
          action.setEffectiveWeight(l.weight * (upper ? 1 - this.upperBusy : 1));
        }
      });
    });
    this.mixer.update(dt);
  }

  /** Adds a rotation in the character's own axes on top of the animated pose. */
  public nudge(bone: string, x: number, y = 0, z = 0): void {
    const o = this.nodes[bone];
    if (!o || (Math.abs(x) + Math.abs(y) + Math.abs(z)) < 1e-4) return;
    if (!this.saved.has(o)) this.saved.set(o, o.quaternion.clone());
    _q.setFromEuler(_e.set(x, y, z));
    if (this.glb) {
      const rest = this.glb.parentRest(bone);
      _q2.copy(rest).invert();
      _q.premultiply(_q2).multiply(rest);
    }
    o.quaternion.premultiply(_q);
  }

  public setLod(near: boolean): void {
    if (this.far.length === 0) return;
    this.near.forEach((m) => { m.visible = near; });
    this.far.forEach((m) => { m.visible = !near; });
  }

  public dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.mixer.getRoot() as THREE.Object3D);
    this.skeletons.forEach((s) => s.dispose());
    this.root.removeFromParent();
  }
}

/**
 * Freezes a posed body into plain meshes with no skeleton, mixer or per-frame work.
 * The result belongs to the caller's scene.
 */
function bakeStatic(manager: CharacterRigManager, src: AnimatedBody, root: THREE.Object3D, tint: Tint): THREE.Object3D {
  root.updateMatrixWorld(true);
  const group = new THREE.Group();
  group.applyMatrix4(root.matrixWorld);
  const inv = root.matrixWorld.clone().invert();
  const meshes = (src.far.length ? src.far : src.near) as THREE.SkinnedMesh[];
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const bone = new THREE.Matrix4();
  meshes.forEach((mesh) => {
    const g = mesh.geometry.clone();
    const mat = src.glb ? mesh.material : manager.materials(tint, true, false);
    if (mesh.isSkinnedMesh) {
      mesh.skeleton.update();
      const pos = g.attributes.position;
      const nrm = g.attributes.normal;
      const si = g.attributes.skinIndex;
      const sw = g.attributes.skinWeight;
      const toRoot = _m.multiplyMatrices(inv, mesh.matrixWorld).clone().multiply(mesh.bindMatrixInverse);
      const normalM = new THREE.Matrix3();
      const outP = new Float32Array(pos.count * 3);
      const outN = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        p.set(0, 0, 0);
        n.set(0, 0, 0);
        for (let k = 0; k < 4; k++) {
          const w = sw.getComponent(i, k);
          if (w === 0) continue;
          bone.fromArray(mesh.skeleton.boneMatrices as unknown as number[], si.getComponent(i, k) * 16).multiply(mesh.bindMatrix).premultiply(toRoot);
          p.addScaledVector(_v.fromBufferAttribute(pos, i).applyMatrix4(bone), w);
          n.addScaledVector(_v.fromBufferAttribute(nrm, i).applyMatrix3(normalM.setFromMatrix4(bone)), w);
        }
        n.normalize();
        p.toArray(outP, i * 3);
        n.toArray(outN, i * 3);
      }
      g.setAttribute('position', new THREE.BufferAttribute(outP, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(outN, 3));
    } else {
      g.applyMatrix4(_m.multiplyMatrices(inv, mesh.matrixWorld));
    }
    g.deleteAttribute('skinIndex');
    g.deleteAttribute('skinWeight');
    if (!Array.isArray(mat)) g.clearGroups();
    g.computeBoundingSphere();
    const still = new THREE.Mesh(g, mat);
    still.receiveShadow = true;
    still.castShadow = true;
    still.matrixAutoUpdate = false;
    still.userData.sharedMaterial = true;
    group.add(still);
  });
  return group;
}

/** A riderless horse: runs off, slows, and is then frozen in a grazing stance. */
export class StrayHorse {
  public readonly root = new THREE.Group();
  private pending = 0;

  constructor(private readonly manager: CharacterRigManager, private readonly body: AnimatedBody, private readonly tint: Tint, from: THREE.Object3D, yaw: number) {
    from.matrixWorld.decompose(this.root.position, this.root.quaternion, this.root.scale);
    this.root.rotation.set(0, from.rotation.y + yaw, 0);
    this.root.add(body.root);
  }

  public update(dt: number, speed: number, slope: number): void {
    this.pending += dt;
    if (this.pending < 0.02) return;
    this.body.play(speed > 5.6 ? 'Gallop' : speed > 2.6 ? 'Trot' : speed > 0.3 ? 'Walk' : 'Graze', 0.3);
    this.body.setGroundSpeed(speed, false);
    this.body.advance(Math.min(this.pending, 0.1));
    this.pending = 0;
    this.body.root.rotation.x = damp(this.body.root.rotation.x, -slope, 6, dt);
  }

  public bake(): THREE.Object3D {
    return bakeStatic(this.manager, this.body, this.root, this.tint);
  }

  public dispose(): void {
    this.body.dispose();
    this.root.removeFromParent();
    this.manager.untrack(this);
  }
}

/** One soldier, on foot or mounted, with layered animation and a procedural finishing pass. */
export class CharacterRig {
  public readonly root = new THREE.Group();
  public body!: AnimatedBody;
  public horse: AnimatedBody | null = null;
  public fallen = false;
  private readonly horsePivot = new THREE.Group();
  private options: SoldierOptions;
  private face: THREE.SkinnedMesh | null = null;
  private readonly mood: Record<Expression, number> = { jaw: 0, smile: 0, frown: 0, blink: 0, brow: 0 };
  private readonly moodNow: Record<Expression, number> = { jaw: 0, smile: 0, frown: 0, blink: 0, brow: 0 };
  private nextBlink = 2;
  private headTurn = 0;
  private headTilt = 0;
  /** Extra head yaw and pitch for people who are talking or listening. */
  public gaze: { yaw: number; pitch: number } = { yaw: 0, pitch: 0 };
  private action: { name: UpperAction; t: number; length: number; weight: number; node: THREE.AnimationAction } | null = null;
  private hold: { name: UpperAction; weight: number; node: THREE.AnimationAction } | null = null;
  private time = Math.random() * 10;
  private lod = -1;
  private pendingDt = 0;
  private tick = Math.floor(Math.random() * 4);
  private twist = 0;
  private horseYaw = 0;
  private lean = 0;
  private bank = 0;
  private capeSwing = 0;
  private peek = 0;
  private lastSpeed = 0;
  private recoil = 0;
  private recoilSide = 0;
  private slope = 0;
  private slump = 0;
  private headHidden = false;
  private crouched = 0;

  constructor(private readonly manager: CharacterRigManager, options: SoldierOptions) {
    this.options = { ...options, skinToneIdx: options.skinToneIdx ?? Math.floor(Math.random() * 3) };
    this.applyScale();
    this.root.name = 'soldier';
    this.mount();
  }

  private applyScale(): void {
    this.root.scale.setScalar((this.options.scale ?? 1) * (this.options.face ? bodyScale(this.options.face) : 1));
  }

  /** Changes clothes, arms, mount or face on a live rig; the pose carries straight on. */
  public outfit(options: SoldierOptions): void {
    this.options = { ...options, skinToneIdx: options.skinToneIdx ?? this.options.skinToneIdx };
    this.applyScale();
    this.mount();
  }

  /** Target weights for the sculpted face; ignored by plain soldiers. */
  public express(mood: Partial<Record<Expression, number>>): void {
    Object.assign(this.mood, mood);
  }

  public get mounted(): boolean {
    return !!this.options.mounted;
  }

  /** Builds (or rebuilds, when quality or the GLB toggle changes) every mesh of this rig. */
  public mount(): void {
    this.unmount();
    const o = this.options;
    const kind = o.weaponKind ?? 'sword_1h';
    const shield = !o.unarmed && o.hasShield !== false && !['bow', 'crossbow', 'sword_2h', 'axe_2h', 'mace_2h', 'polearm_2h'].includes(kind);
    const grip: Grip = { hold: holdClassOf(kind), shield };
    const tint = this.tint();
    this.body = this.manager.buildBody(this.spec(kind, shield), grip, tint, !!o.detailedPortrait);
    this.face = o.face && !this.body.glb ? this.manager.addFace(this.body, o.face, (o.helmetStyle ?? 'none') !== 'none', tint) : null;
    if (o.mounted) {
      this.horse = this.manager.buildHorse({ coat: o.skinToneIdx ?? 0, barded: (o.armorTier ?? 3) >= 4, breed: o.breed, tack: o.tack, lod: 0 }, grip, tint, !!o.detailedPortrait);
      this.horsePivot.add(this.horse.root);
      this.root.add(this.horsePivot);
      const seat = this.horse.nodes.body ?? this.horse.root;
      if (this.horse.glb) {
        // Seat the rider on the GLB's back, cancelling whatever scale and tilt its bones carry
        const at = new THREE.Vector3(0, 0.64, 0.02);
        this.horse.root.updateMatrixWorld(true);
        _m.makeTranslation(at.x, at.y, at.z).premultiply(this.horse.root.matrixWorld).premultiply(_m.clone().identity().copy(seat.matrixWorld).invert());
        const holder = new THREE.Group();
        _m.decompose(holder.position, holder.quaternion, holder.scale);
        holder.add(this.body.root);
        seat.add(holder);
      } else {
        this.body.root.position.copy(RIDER_ROOT);
        seat.add(this.body.root);
      }
    } else {
      this.root.add(this.body.root);
    }
    this.lod = -1;
    this.body.play(o.mounted ? 'RideIdle' : 'Idle', 0.01);
    this.horse?.play('Idle', 0.01);
    this.body.advance(0);
    this.horse?.advance(0);
    this.setFirstPerson(this.headHidden);
    this.manager.onMaterials(this.root);
  }

  private unmount(): void {
    this.action = null;
    this.hold = null;
    this.body?.dispose();
    this.horse?.dispose();
    this.horse = null;
    this.horsePivot.removeFromParent();
  }

  public tint(): Tint {
    const c = CULTURES[this.options.culture];
    return { cloth: this.options.clothColor || c.palette.clothTint, trim: this.options.secondaryColor || c.palette.secondary };
  }

  private spec(weapon: WeaponKind, shield: boolean): HumanSpec {
    const o = this.options;
    const f = o.face;
    const north = o.culture === 'volgrad' || o.culture === 'skarheim';
    return {
      culture: o.culture, helmet: o.helmetStyle ?? 'nasal', weapon, shield,
      tier: o.armorTier ?? 3, skin: f ? SKIN_PALETTE[f.skinTone] : o.skinToneIdx ?? 0, look: o.look, bareWeapon: o.unarmed, bareHead: !!f,
      female: f?.gender === 'female', girth: f ? 0.86 + f.build * 0.3 : undefined, muscle: f ? (f.muscle - 0.5) * 2 : undefined,
      beard: o.beardStyle ?? (north ? 2 : (o.skinToneIdx ?? 0) % 2), hair: o.hairColor, lod: 0,
    };
  }

  /** Starts a strike and returns the delay until the blow lands, in seconds. */
  public strike(dir: AttackDir, length: number, throwing = false): number {
    return this.startAction(throwing ? 'Throw' : ATTACK_CLIP[dir], length);
  }

  public shoot(length: number): number {
    return this.startAction('Shoot', length);
  }

  public bash(length = 0.5): number {
    return this.startAction('ShieldBash', length);
  }

  private startAction(name: UpperAction, length: number): number {
    const node = this.body.upper(name);
    const spec = ACTION_TIMING[name];
    if (this.action && this.action.node !== node) this.action.node.stop();
    if (node) {
      node.reset().setLoop(THREE.LoopOnce, 1);
      node.clampWhenFinished = true;
      node.timeScale = node.getClip().duration / length;
      node.setEffectiveWeight(this.action?.weight ?? 0);
      node.play();
      this.action = { name, t: 0, length, weight: this.action?.weight ?? 0, node };
    }
    return spec.hit * length;
  }

  /** Body jolt from a blow taken or a shield struck. */
  public jolt(power: number, side = 0): void {
    this.recoil = Math.min(1.4, this.recoil + power);
    this.recoilSide = clamp(side, -1, 1);
  }

  /**
   * Knocked down: the body topples to the ground. A mounted rider leaves the saddle and the
   * horse is handed back to run on by itself.
   */
  public fall(backwards: boolean): { settle: number; horse: StrayHorse | null } {
    this.fallen = true;
    this.action = null;
    this.hold = null;
    let stray: StrayHorse | null = null;
    if (this.horse) {
      this.root.updateMatrixWorld(true);
      this.body.root.removeFromParent();
      this.body.root.position.set(0.8, 0, -0.2);
      this.body.root.quaternion.identity();
      this.body.root.scale.setScalar(1);
      this.root.add(this.body.root);
      stray = new StrayHorse(this.manager, this.horse, this.tint(), this.root, this.horseYaw);
      this.manager.track(stray);
      this.horse = null;
      this.horsePivot.removeFromParent();
    }
    this.setFirstPerson(false);
    return { settle: this.body.playFull(backwards ? 'FallBack' : 'FallFront'), horse: stray };
  }

  private locomotion(m: Motion, dt: number): void {
    const v = m.speed;
    if (this.horse) {
      const cur = this.horse.current as HorseLoco;
      const up = (a: number, b: number, on: HorseLoco[]): boolean => v > (on.includes(cur) ? a : b);
      const gait: HorseLoco = up(5.3, 5.9, ['Gallop']) || m.airborne ? 'Gallop' : up(2.4, 2.8, ['Trot', 'Gallop']) ? 'Trot' : up(0.25, 0.4, ['Walk', 'Trot', 'Gallop']) ? 'Walk' : 'Idle';
      this.horse.play(gait, gait === 'Idle' ? 0.35 : 0.25);
      this.horse.setGroundSpeed(v, false);
      if (!this.fallen) {
        this.body.play(`Ride${gait}`, 0.25);
        this.body.setGroundSpeed(v, false);
      }
      // The mount turns into its line of travel while the rider keeps facing the foe
      const want = v > 0.4 ? m.angle : 0;
      const delta = Math.atan2(Math.sin(want - this.horseYaw), Math.cos(want - this.horseYaw));
      this.horseYaw += delta * (1 - Math.exp(-dt * 5));
      this.horsePivot.rotation.y = this.horseYaw;
      this.twist = damp(this.twist, clamp(Math.atan2(Math.sin(-this.horseYaw), Math.cos(-this.horseYaw)), -2.3, 2.3), 14, dt);
      return;
    }
    const cur = this.body.current;
    const moving = v > (GAIT_NAMES.has(cur) ? 0.2 : 0.4);
    let name: HumanLoco;
    let turn = 0;
    let reverse = false;
    if (m.airborne) name = 'Jump';
    else if (!moving) name = m.crouching ? 'Crouch' : Math.abs(m.yawRate) > (cur === 'Turn' ? 0.5 : 1.1) ? 'Turn' : 'Idle';
    else {
      const a = Math.atan2(Math.sin(m.angle), Math.cos(m.angle));
      const side = Math.abs(a) > 1.05 && Math.abs(a) < 2.1;
      if (side && v < 2.6 && !m.crouching) name = a > 0 ? 'StrafeL' : 'StrafeR';
      else {
        reverse = Math.abs(a) > (this.twist !== 0 && Math.abs(a) > 1.6 ? 1.75 : 1.9);
        turn = reverse ? a - Math.sign(a) * Math.PI : a;
        name = m.crouching ? 'CrouchWalk' : v > (cur === 'Sprint' ? 5 : 5.4) && !reverse ? 'Sprint' : v > (cur === 'Run' || cur === 'Sprint' ? 2.2 : 2.6) ? 'Run' : 'Walk';
      }
    }
    this.body.play(name, name === 'Jump' ? 0.08 : name === 'Idle' ? 0.24 : 0.18);
    this.body.setGroundSpeed(v, reverse);
    this.twist = damp(this.twist, turn, 11, dt);
  }

  public update(frameDt: number, m: Motion): void {
    // Distant bodies animate at a lower rate; elapsed time is carried over, never dropped
    this.pendingDt += frameDt;
    const every = m.distance > 70 ? 4 : m.distance > 38 ? 2 : 1;
    if (every > 1 && ++this.tick % every !== 0) return;
    const dt = Math.min(this.pendingDt, 0.1);
    this.pendingDt = 0;
    if (dt <= 0) return;
    this.time += dt;

    const near = this.options.detailedPortrait || m.distance < this.manager.nearDistance * (this.lod === 1 ? 1.12 : 1) ? 1 : 0;
    if (near !== this.lod) {
      this.lod = near;
      this.body.setLod(near === 1);
      this.horse?.setLod(near === 1);
    }

    if (!this.fallen) {
      this.locomotion(m, dt);
      this.updateUpper(m, dt);
    }
    this.horse?.advance(dt);
    this.body.advance(dt);
    this.finish(m, dt);
    this.animateFace(dt);
  }

  private updateUpper(m: Motion, dt: number): void {
    const want: UpperAction | null = m.cheering ? 'Cheer' : m.blocking ? 'ShieldBlock' : m.couched ? 'Couch' : null;
    if (want && this.hold?.name !== want) {
      const node = this.body.upper(want);
      if (node) {
        this.hold?.node.stop();
        node.reset().setLoop(THREE.LoopRepeat, Infinity).play();
        this.hold = { name: want, weight: this.hold?.weight ?? 0, node };
      }
    }
    if (this.hold) {
      this.hold.weight = clamp(this.hold.weight + (want === this.hold.name ? dt / 0.12 : -dt / 0.18), 0, 1);
      if (this.hold.weight <= 0) {
        this.hold.node.stop();
        this.hold = null;
      }
    }
    if (this.action) {
      this.action.t += dt;
      const u = this.action.t / this.action.length;
      this.action.weight = clamp(this.action.weight + (u < 0.78 ? dt / 0.07 : -dt / (this.action.length * 0.24)), 0, 1);
      if (u >= 1) {
        this.action.node.stop();
        this.action = null;
      }
    }
    const a = this.action?.weight ?? 0;
    const h = (this.hold?.weight ?? 0) * (1 - a);
    this.action?.node.setEffectiveWeight(a);
    this.hold?.node.setEffectiveWeight(h);
    this.body.upperBusy = Math.min(1, a + h);
  }

  /** Procedural pass: lean, bank, breathing, recoil, slope and trailing cape. */
  private finish(m: Motion, dt: number): void {
    const accel = clamp((m.speed - this.lastSpeed) / Math.max(dt, 0.001), -14, 14);
    this.lastSpeed = m.speed;
    this.lean = damp(this.lean, accel * 0.012, 6, dt);
    this.bank = damp(this.bank, clamp(m.yawRate * Math.min(1, m.speed / 5) * 0.07, -0.24, 0.24), 6, dt);
    this.recoil = damp(this.recoil, 0, 9, dt);
    this.slump = damp(this.slump, m.stunned && !this.fallen ? 1 : 0, 8, dt);
    this.crouched = damp(this.crouched, m.crouching ? 1 : 0, 8, dt);
    this.slope = damp(this.slope, m.slope, 7, dt);
    const b = this.body;
    const breath = Math.sin(this.time * 1.9) * 0.012;
    const jolt = this.recoil * Math.cos(this.recoil * 5);

    if (this.horse) {
      // Horse follows the ground and leans into its turns; hoof cadence already follows speed
      this.horsePivot.rotation.x = -this.slope * Math.cos(this.horseYaw);
      this.horsePivot.rotation.z = this.bank * 0.7 + this.slope * Math.sin(this.horseYaw) * 0.6;
      this.horse.nudge('neck1', this.slope * 0.4 - this.lean * 0.8 - this.recoil * 0.2, clamp(m.yawRate * 0.12, -0.35, 0.35));
      this.horse.nudge('neck2', -this.lean * 0.5, clamp(m.yawRate * 0.1, -0.3, 0.3));
      if (!this.fallen) {
        b.nudge('spine', this.slope * 0.5 + this.lean, this.twist * 0.42, 0);
        b.nudge('chest', -jolt * 0.22 + breath, this.twist * 0.42, -this.recoilSide * this.recoil * 0.2);
        b.nudge('neck', 0, this.twist * 0.16, 0);
        b.nudge('head', m.aimPitch * 0.4 - jolt * 0.2, 0, 0);
      }
    } else if (!this.fallen) {
      b.nudge('hips', this.lean * 0.5 + this.slump * 0.1, this.twist, this.bank * 0.6);
      b.nudge('spine', this.lean + this.slope * 0.12 + this.slump * 0.22 - jolt * 0.16, -this.twist * 0.45, this.bank * 0.3);
      b.nudge('chest', breath + m.aimPitch * 0.45 + this.slump * 0.16 - jolt * 0.24, -this.twist * 0.45, -this.recoilSide * this.recoil * 0.24);
      b.nudge('neck', 0, -this.twist * 0.1, -this.bank * 0.4);
      b.nudge('head', m.aimPitch * 0.3 + this.slump * 0.3 - jolt * 0.25, 0, -this.bank * 0.4);
      b.nudge('upperArmL', -this.recoil * 0.22, 0, 0);
    }

    // In first person a raised shield guards the lower half of the view instead of filling it
    this.peek = damp(this.peek, this.headHidden && m.blocking ? 1 : 0, 10, dt);
    if (this.peek > 0.01) b.nudge('upperArmL', this.peek * 0.5, 0, this.peek * 0.12);

    // The cape trails behind speed and billows out of turns
    const drag = this.fallen ? 0.02 : 0.05 + Math.min(this.mounted ? 0.72 : 0.86, m.speed * 0.115);
    this.capeSwing = damp(this.capeSwing, drag, 5, dt);
    const flap = Math.sin(this.time * (3 + m.speed * 0.9)) * (0.03 + Math.min(0.09, m.speed * 0.012));
    const seat = this.mounted && !this.fallen ? 0.2 : 0;
    b.nudge('cape1', this.capeSwing * 0.8 + seat + flap, 0, -this.bank * 1.2 + Math.sin(this.time * 1.3) * 0.03);
    b.nudge('cape2', this.capeSwing * 0.5 + flap * 1.6, 0, -this.bank * 0.8);
  }

  private animateFace(dt: number): void {
    this.headTurn = damp(this.headTurn, this.gaze.yaw, 4, dt);
    this.headTilt = damp(this.headTilt, this.gaze.pitch, 5, dt);
    if (!this.fallen) this.body.nudge('head', this.headTilt, this.headTurn, 0);
    const mesh = this.face;
    if (!mesh?.morphTargetInfluences || !mesh.visible) return;
    this.nextBlink -= dt;
    if (this.nextBlink < -0.15) this.nextBlink = 1.8 + Math.random() * 3.4;
    const lid = this.nextBlink < 0 ? Math.sin((-this.nextBlink / 0.15) * Math.PI) : 0;
    EXPRESSIONS.forEach((k, i) => {
      this.moodNow[k] = damp(this.moodNow[k], this.mood[k], k === 'jaw' ? 26 : 6, dt);
      mesh.morphTargetInfluences![i] = k === 'blink' ? Math.max(this.moodNow.blink, lid) : this.moodNow[k];
    });
  }

  public setFirstPerson(on: boolean): void {
    this.headHidden = on;
    const head = this.body.nodes.head;
    if (head) head.scale.setScalar(on ? 0.001 : 1);
    ['cape1'].forEach((n) => this.body.nodes[n]?.scale.setScalar(on ? 0.001 : 1));
  }

  public headPosition(out: THREE.Vector3): THREE.Vector3 {
    const head = this.body.nodes.head ?? this.body.root;
    head.updateWorldMatrix(true, false);
    return head.getWorldPosition(out);
  }

  public weaponPosition(out: THREE.Vector3): THREE.Vector3 {
    const w = this.body.nodes.weapon ?? this.body.nodes.handR ?? this.body.root;
    w.updateWorldMatrix(true, false);
    return w.localToWorld(out.set(0, 0.6, 0));
  }

  /** Hoof or foot phase, used to time dust puffs to the gait. */
  public get gaitPhase(): number {
    return (this.horse ?? this.body).phase;
  }

  /** Freezes the settled body into plain meshes; see bakeStatic. */
  public bake(): THREE.Object3D {
    return bakeStatic(this.manager, this.body, this.root, this.tint());
  }

  public dispose(): void {
    this.unmount();
    this.root.removeFromParent();
    this.manager.forget(this);
  }
}

/**
 * Owns everything shared between characters: geometry and material caches, the optional GLB
 * library and the live rigs. Missing GLB files are known at build time, so nothing is requested
 * for them and the built-in articulated rigs are used.
 */
export class CharacterRigManager {
  private readonly geometries = new Map<string, THREE.BufferGeometry>();
  private readonly mats = new Map<string, THREE.Material | THREE.Material[]>();
  private readonly rigs = new Set<CharacterRig>();
  private readonly strays = new Set<StrayHorse>();
  private library: GlbLibrary | null = null;
  private disposed = false;
  private physical: boolean;
  private forced: boolean;
  public nearDistance: number;
  public status = modelFiles.length ? 'loading' : 'procedural (no GLB files)';

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly surfaces: THREE.Texture,
    opts: { physical: boolean; nearDistance: number; forceProcedural: boolean },
    /** Lets the lighting system register new materials. */
    public readonly onMaterials: (root: THREE.Object3D) => void,
    private readonly onLibrary: (lib: GlbLibrary | null) => void
  ) {
    this.physical = opts.physical;
    this.nearDistance = opts.nearDistance;
    this.forced = opts.forceProcedural;
    if (modelFiles.length) void this.load();
  }

  private async load(): Promise<void> {
    const { loadGlbLibrary } = await import('./GlbAssets');
    const lib = await loadGlbLibrary(modelFiles, this.renderer);
    if (this.disposed) {
      lib.dispose();
      return;
    }
    this.library = lib;
    this.apply();
  }

  private get active(): GlbLibrary | null {
    return this.forced ? null : this.library;
  }

  private apply(): void {
    this.status = this.forced ? 'procedural (forced)' : this.library ? this.library.notes.join('; ') : modelFiles.length ? 'loading' : 'procedural (no GLB files)';
    this.rigs.forEach((r) => { if (!r.fallen) r.mount(); });
    this.onLibrary(this.active);
  }

  public configure(opts: { physical: boolean; nearDistance: number; forceProcedural: boolean }): void {
    this.nearDistance = opts.nearDistance;
    if (opts.physical === this.physical && opts.forceProcedural === this.forced) return;
    const glbChanged = opts.forceProcedural !== this.forced && this.library !== null;
    const remount = opts.physical !== this.physical || glbChanged;
    this.physical = opts.physical;
    this.forced = opts.forceProcedural;
    if (remount) this.apply();
    else this.status = this.forced ? 'procedural (forced)' : modelFiles.length ? this.status : 'procedural (no GLB files)';
  }

  public createSoldier(options: SoldierOptions): CharacterRig {
    const rig = new CharacterRig(this, options);
    this.rigs.add(rig);
    return rig;
  }

  public forget(rig: CharacterRig): void {
    this.rigs.delete(rig);
  }

  public track(stray: StrayHorse): void {
    this.strays.add(stray);
  }

  public untrack(stray: StrayHorse): void {
    this.strays.delete(stray);
  }

  /** Adds the sculpted head to a body, on the same skeleton. */
  public addFace(body: AnimatedBody, dna: FaceDNA, covered: boolean, tint: Tint): THREE.SkinnedMesh {
    const g = this.geometry(`f|${covered}|${faceKey(dna)}`, () => {
      // Sliders create a new face on every step; only the latest few stay in memory
      const old = [...this.geometries.keys()].filter((k) => k.startsWith('f|'));
      if (old.length > 40) this.faceTrash.push(...old.slice(0, old.length - 40));
      return buildFaceGeometry(dna, covered);
    });
    return body.addSkin(g, this.materials(tint, false, false) as THREE.Material, 'near');
  }

  /** Frees faces no live rig uses any more. */
  public sweepFaces(): void {
    if (!this.faceTrash.length) return;
    const used = new Set<THREE.BufferGeometry>();
    this.rigs.forEach((r) => r.body.near.forEach((m) => used.add((m as THREE.Mesh).geometry)));
    this.faceTrash.splice(0).forEach((k) => {
      const g = this.geometries.get(k);
      if (g && !used.has(g)) { g.dispose(); this.geometries.delete(k); }
    });
  }
  private readonly faceTrash: string[] = [];

  /** Cached per tint; `split` yields the body / cloth / metal set matching geometry groups. */
  public materials(tint: Tint, still: boolean, split: boolean): THREE.Material | THREE.Material[] {
    const key = `${tint.cloth}|${tint.trim}|${still ? 's' : 'a'}|${split ? 'm' : '1'}`;
    let m = this.mats.get(key);
    if (!m) {
      m = split ? (['body', 'cloth', 'metal'] as const).map((s) => createCharacterMaterial(this.surfaces, tint, s)) : createCharacterMaterial(this.surfaces, tint, 'all');
      this.mats.set(key, m);
    }
    return m;
  }

  private geometry(key: string, build: () => THREE.BufferGeometry): THREE.BufferGeometry {
    let g = this.geometries.get(key);
    if (!g) {
      g = build();
      this.geometries.set(key, g);
    }
    return g;
  }

  private skins(body: AnimatedBody, key: string, build: (lod: 0 | 1) => THREE.BufferGeometry, tint: Tint, portrait: boolean): void {
    const near = this.geometry(`${key}#0`, () => build(0));
    body.addSkin(near, this.materials(tint, false, this.physical), 'near');
    if (portrait) return;
    // Distant bodies are one draw call: groups are dropped along with the detail
    const far = this.geometry(`${key}#1`, () => {
      const g = build(1);
      g.clearGroups();
      return g;
    });
    body.addSkin(far, this.materials(tint, false, false), 'far');
  }

  public buildBody(spec: HumanSpec, grip: Grip, tint: Tint, portrait: boolean): AnimatedBody {
    const lib = this.active;
    const swordGlb = lib?.sword && !spec.bareWeapon && spec.weapon === 'sword_1h' ? lib.sword : null;
    const round = spec.culture === 'skarheim' || spec.culture === 'qazari' || spec.culture === 'khorgan' || spec.culture === 'gaeloc';
    const shieldGlb = lib?.shield && spec.shield && round ? lib.shield : null;
    const body = new AnimatedBody('human', grip, lib?.soldier ?? null);
    let sockets: Record<string, THREE.Object3D> = body.nodes;
    if (body.glb) {
      sockets = body.glb.addSockets(body.root.children[0]);
      Object.assign(body.nodes, sockets);
      this.tintGlb(body, tint);
      const gear = (part: 'weapon' | 'bow' | 'shield'): void => {
        const g = this.geometry(`gear-${part}|${spec.weapon}|${spec.culture}`, () => {
          const x = buildGearGeometry(part, spec);
          x.clearGroups();
          return x;
        });
        const mesh = new THREE.Mesh(g, this.materials(tint, true, false));
        mesh.castShadow = true;
        sockets[part]?.add(mesh);
      };
      if (!swordGlb && !spec.bareWeapon) gear(spec.weapon === 'bow' ? 'bow' : 'weapon');
      if (spec.shield && !shieldGlb) gear('shield');
    } else {
      const s: HumanSpec = { ...spec, bareWeapon: !!swordGlb || !!spec.bareWeapon, bareShield: !!shieldGlb };
      const look = s.look ? JSON.stringify(s.look) : '';
      const key = `h|${s.culture}|${s.helmet}|${s.weapon}|${s.shield}|${s.tier}|${s.skin}|${s.beard}|${s.hair ?? ''}|${s.bareWeapon}|${s.bareShield}|${s.bareHead}|${s.female}|${s.girth?.toFixed(2)}|${s.muscle?.toFixed(2)}|${look}`;
      // From afar the simple built-in head is enough even for named people
      this.skins(body, key, (lod) => buildHumanGeometry({ ...s, lod, bareHead: s.bareHead && lod === 0 }), tint, portrait);
    }
    const attach = (prop: THREE.Object3D | null, socket: string): void => {
      if (prop) sockets[socket]?.add(prop.clone());
    };
    attach(swordGlb, 'weapon');
    attach(shieldGlb, 'shield');
    return body;
  }

  public buildHorse(spec: HorseSpec, grip: Grip, tint: Tint, portrait: boolean): AnimatedBody {
    const lib = this.active;
    const body = new AnimatedBody('horse', grip, lib?.horse ?? null);
    if (body.glb) this.tintGlb(body, tint);
    else this.skins(body, `q|${spec.coat % 5}|${spec.barded}|${spec.breed}|${spec.tack}`, (lod) => buildHorseGeometry({ ...spec, coat: spec.coat % 5, lod }), tint, portrait);
    return body;
  }

  /** Faction colour goes only to slots named as cloth, banner or emblem; everything else is left alone. */
  private tintGlb(body: AnimatedBody, tint: Tint): void {
    const swap = (m: THREE.Material): THREE.Material => {
      if (!/cloth|surcoat|tabard|cape|cloak|banner|emblem|fabric|caparison/i.test(m.name)) return m;
      const key = `glb|${m.uuid}|${tint.cloth}`;
      let t = this.mats.get(key) as THREE.Material | undefined;
      if (!t) {
        t = m.clone();
        (t as THREE.MeshStandardMaterial).color?.set(tint.cloth);
        this.mats.set(key, t);
      }
      return t;
    };
    body.near.forEach((o) => {
      const mesh = o as THREE.Mesh;
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
    });
  }

  /** Drops every rig and all cached GPU data; called between scenes. */
  public clear(): void {
    [...this.rigs].forEach((r) => r.dispose());
    [...this.strays].forEach((h) => h.dispose());
    this.rigs.clear();
    this.geometries.forEach((g) => g.dispose());
    this.geometries.clear();
    this.mats.forEach((m) => (Array.isArray(m) ? m : [m]).forEach((x) => x.dispose()));
    this.mats.clear();
  }

  public dispose(): void {
    this.disposed = true;
    this.clear();
    this.library?.dispose();
    this.library = null;
  }
}

