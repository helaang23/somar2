import * as THREE from 'three';

export type RigKind = 'human' | 'horse';

interface BoneDef {
  name: string;
  parent: number;
  /** Bind position in model space; every bind rotation is identity. */
  at: [number, number, number];
}

const build = (defs: [string, string | null, number, number, number][]): BoneDef[] => {
  const names = defs.map((d) => d[0]);
  return defs.map(([name, parent, x, y, z]) => ({ name, parent: parent ? names.indexOf(parent) : -1, at: [x, y, z] }));
};

/** Faces +Z; anatomical right is -X. */
export const HUMAN: BoneDef[] = build([
  ['hips', null, 0, 0.95, 0],
  ['spine', 'hips', 0, 1.06, 0],
  ['chest', 'spine', 0, 1.25, 0],
  ['neck', 'chest', 0, 1.5, -0.01],
  ['head', 'neck', 0, 1.6, 0.005],
  ['upperArmL', 'chest', 0.175, 1.43, 0],
  ['foreArmL', 'upperArmL', 0.205, 1.127, 0],
  ['handL', 'foreArmL', 0.22, 0.89, 0],
  ['shield', 'foreArmL', 0.2185, 0.98, 0],
  ['bow', 'handL', 0.22, 0.81, 0],
  ['nock', 'bow', 0.22, 0.81, -0.17],
  ['arrow', 'nock', 0.22, 0.81, -0.17],
  ['upperArmR', 'chest', -0.175, 1.43, 0],
  ['foreArmR', 'upperArmR', -0.205, 1.127, 0],
  ['handR', 'foreArmR', -0.22, 0.89, 0],
  ['weapon', 'handR', -0.22, 0.81, 0],
  ['thighL', 'hips', 0.095, 0.92, 0],
  ['shinL', 'thighL', 0.099, 0.48, 0],
  ['footL', 'shinL', 0.1, 0.08, 0],
  ['thighR', 'hips', -0.095, 0.92, 0],
  ['shinR', 'thighR', -0.099, 0.48, 0],
  ['footR', 'shinR', -0.1, 0.08, 0],
  ['cape1', 'chest', 0, 1.46, -0.125],
  ['cape2', 'cape1', 0, 1.02, -0.17],
]);

/**
 * How far the shoulders of each build sit inside the wrist line, and how the leg runs from hip to
 * ankle. Hands, gear and spine are the same on both, so every weapon fits either hand.
 */
export const FRAME = {
  male: { shoulder: 0.02, hip: 0, knee: 0, ankle: 0 },
  female: { shoulder: 0.048, hip: 0.006, knee: -0.013, ankle: -0.011 },
} as const;

/** The slighter frame: narrower shoulders, wider-set hips, thighs that slant in to the knee. */
const SLIM: BoneDef[] = HUMAN.map((d) => {
  const f = FRAME.female;
  const by: Record<string, number> = { upperArm: FRAME.male.shoulder - f.shoulder, foreArm: (FRAME.male.shoulder - f.shoulder) * 0.44, thigh: f.hip, shin: f.knee, foot: f.ankle };
  return { ...d, at: [d.at[0] + Math.sign(d.at[0]) * (by[d.name.slice(0, -1)] ?? 0), d.at[1], d.at[2]] };
});

export const HORSE: BoneDef[] = build([
  ['body', null, 0, 1.14, 0],
  ['neck1', 'body', 0, 1.3, 0.58],
  ['neck2', 'neck1', 0, 1.62, 0.82],
  ['head', 'neck2', 0, 1.88, 1.0],
  ['tail1', 'body', 0, 1.32, -0.76],
  ['tail2', 'tail1', 0, 0.96, -0.9],
  ['upperFL', 'body', 0.15, 0.98, 0.46],
  ['lowerFL', 'upperFL', 0.15, 0.54, 0.47],
  ['hoofFL', 'lowerFL', 0.15, 0.13, 0.46],
  ['upperFR', 'body', -0.15, 0.98, 0.46],
  ['lowerFR', 'upperFR', -0.15, 0.54, 0.47],
  ['hoofFR', 'lowerFR', -0.15, 0.13, 0.46],
  ['upperBL', 'body', 0.16, 1.02, -0.5],
  ['lowerBL', 'upperBL', 0.16, 0.56, -0.6],
  ['hoofBL', 'lowerBL', 0.16, 0.13, -0.58],
  ['upperBR', 'body', -0.16, 1.02, -0.5],
  ['lowerBR', 'upperBR', -0.16, 0.56, -0.6],
  ['hoofBR', 'lowerBR', -0.16, 0.13, -0.58],
]);

export const BONES: Record<RigKind, BoneDef[]> = { human: HUMAN, horse: HORSE };
const defsOf = (kind: RigKind, slim: boolean): BoneDef[] => (slim && kind === 'human' ? SLIM : BONES[kind]);

const indexOf = (defs: BoneDef[]): Record<string, number> => Object.fromEntries(defs.map((d, i) => [d.name, i]));
export const HB = indexOf(HUMAN);
export const QB = indexOf(HORSE);

/** Hip joint of a rider sits this far above the horse's body bone. */
export const SADDLE_OFFSET = new THREE.Vector3(0, 0.46, 0.02);

/** Rider hips stay animatable around the saddle, so the rider root hangs below by the bind height. */
export const RIDER_ROOT = new THREE.Vector3(SADDLE_OFFSET.x, SADDLE_OFFSET.y - HUMAN[0].at[1], SADDLE_OFFSET.z);

/** Named mounting points: the palm of the sword hand and the outside of the shield arm. */
export const SOCKETS: Record<string, string> = { weapon: 'RightHandSocket', shield: 'LeftForearmSocket' };

export interface BoneSet {
  bones: THREE.Bone[];
  byName: Record<string, THREE.Object3D>;
}

export function createBones(kind: RigKind, slim = false): BoneSet {
  const defs = defsOf(kind, slim);
  const sockets: Record<string, THREE.Object3D> = {};
  const bones = defs.map((d) => {
    const b = new THREE.Bone();
    b.name = d.name;
    return b;
  });
  defs.forEach((d, i) => {
    const p = d.parent >= 0 ? defs[d.parent].at : [0, 0, 0];
    bones[i].position.set(d.at[0] - p[0], d.at[1] - p[1], d.at[2] - p[2]);
    if (d.parent < 0) return;
    const socket = kind === 'human' ? SOCKETS[d.name] : undefined;
    if (!socket) { bones[d.parent].add(bones[i]); return; }
    // Held gear hangs from its socket and nowhere else, so it can only turn inside the grip
    const o = new THREE.Object3D();
    o.name = socket;
    o.position.copy(bones[i].position);
    bones[i].position.set(0, 0, 0);
    bones[d.parent].add(o.add(bones[i]));
    sockets[socket] = o;
  });
  return { bones, byName: { ...Object.fromEntries(bones.map((b) => [b.name, b])), ...sockets } };
}

const inverseCache = new Map<string, THREE.Matrix4[]>();
/** Bind rotations are identity, so inverse binds are plain translations shared by every rig. */
export function boneInverses(kind: RigKind, slim = false): THREE.Matrix4[] {
  const key = `${kind}${slim}`;
  let inv = inverseCache.get(key);
  if (!inv) {
    inv = defsOf(kind, slim).map((d) => new THREE.Matrix4().makeTranslation(-d.at[0], -d.at[1], -d.at[2]));
    inverseCache.set(key, inv);
  }
  return inv;
}

const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _m = new THREE.Matrix4();

/** Rotation taking local +Y to `up` with local +Z as close to `front` as possible. */
export function basisQuat(up: THREE.Vector3, front: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  _y.copy(up).normalize();
  _z.copy(front).addScaledVector(_y, -front.dot(_y));
  if (_z.lengthSq() < 1e-8) _z.set(0.01, 0.02, 1).addScaledVector(_y, -_y.z);
  _z.normalize();
  _x.crossVectors(_y, _z);
  return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}

const _to = new THREE.Vector3();
const _knee = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _seg = new THREE.Vector3();
const _front = new THREE.Vector3();
const _qp = new THREE.Quaternion();
const _qw = new THREE.Quaternion();
const _pw = new THREE.Vector3();

/**
 * Off-screen skeleton used to author clips: joint angles, two-bone IK for limbs, and explicit
 * world orientations for held gear.
 */
export class Poser {
  public readonly root = new THREE.Object3D();
  public readonly set: BoneSet;
  private readonly rest: THREE.Vector3[];

  constructor(public readonly kind: RigKind, public readonly slim = false) {
    this.set = createBones(kind, slim);
    this.root.add(this.set.bones[0]);
    this.rest = this.set.bones.map((b) => b.position.clone());
  }

  public reset(): void {
    this.set.bones.forEach((b, i) => {
      b.position.copy(this.rest[i]);
      b.quaternion.identity();
      b.scale.set(1, 1, 1);
    });
    this.root.updateMatrixWorld(true);
  }

  public bone(name: string): THREE.Object3D {
    return this.set.byName[name];
  }

  public rot(name: string, x: number, y = 0, z = 0): void {
    this.bone(name).rotation.set(x, y, z, 'YXZ');
  }

  public worldPos(name: string, out = new THREE.Vector3()): THREE.Vector3 {
    return this.bone(name).getWorldPosition(out);
  }

  public setWorldQuat(name: string, q: THREE.Quaternion): void {
    const b = this.bone(name);
    b.parent!.updateWorldMatrix(true, false);
    b.parent!.getWorldQuaternion(_qp).invert();
    b.quaternion.copy(_qp).multiply(q);
    b.updateWorldMatrix(false, true);
  }

  /** Points a held item's local +Y along `dir`; `edge` is where its cutting edge (+X) faces. */
  public aim(name: string, dir: THREE.Vector3, edge: THREE.Vector3): void {
    _front.crossVectors(edge, dir);
    basisQuat(dir, _front, _qw);
    this.setWorldQuat(name, _qw);
  }

  /** Faces a shield: local +Z along `normal`, local +Y towards `up`. */
  public face(name: string, normal: THREE.Vector3, up: THREE.Vector3): void {
    _x.crossVectors(up, normal).normalize();
    _z.copy(normal).normalize();
    _y.crossVectors(_z, _x);
    _qw.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
    this.setWorldQuat(name, _qw);
  }

  /**
   * Two-bone IK. `pole` is where the middle joint points; `hinge` is +1 when that side is the
   * limb's front (knees) and -1 when it is the back (elbows, hocks).
   */
  public limb(upper: string, lower: string, end: string, target: THREE.Vector3, pole: THREE.Vector3, hinge: 1 | -1): void {
    const u = this.bone(upper);
    const l = this.bone(lower);
    const e = this.bone(end);
    u.parent!.updateWorldMatrix(true, false);
    u.updateWorldMatrix(false, false);
    u.getWorldPosition(_pw);
    const l1 = l.position.length();
    const l2 = e.position.length();
    _to.copy(target).sub(_pw);
    const d = THREE.MathUtils.clamp(_to.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.999);
    _to.normalize();
    _pole.copy(pole).addScaledVector(_to, -pole.dot(_to)).normalize();
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    _knee.copy(_to).multiplyScalar(a).addScaledVector(_pole, h);
    const front = _pole.clone().multiplyScalar(hinge);
    const orient = (name: string, dir: THREE.Vector3, rest: THREE.Vector3): void => {
      // Undo the slight splay the bone has in the bind pose, then swing it onto `dir`
      const splay = new THREE.Quaternion().setFromUnitVectors(rest.clone().normalize(), new THREE.Vector3(0, -1, 0));
      const q = basisQuat(dir.clone().negate(), front, new THREE.Quaternion()).multiply(splay);
      this.setWorldQuat(name, q);
    };
    _seg.copy(_knee);
    const second = _to.clone().multiplyScalar(d).sub(_knee);
    orient(upper, _seg.clone(), l.position);
    orient(lower, second, e.position);
  }
}
