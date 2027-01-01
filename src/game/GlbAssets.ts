import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import dracoJs from 'three/examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js?url';
import dracoWasm from 'three/examples/jsm/libs/draco/gltf/draco_decoder.wasm?url';
import basisJs from 'three/examples/jsm/libs/basis/basis_transcoder.js?url';
import basisWasm from 'three/examples/jsm/libs/basis/basis_transcoder.wasm?url';
import { isLowerBone, motionOf, type ClipId, type Grip, gripKey } from './CharacterClips';
import { BONES, HB, HORSE, HUMAN, type RigKind } from './CharacterSkeleton';

export interface GlbLibrary {
  soldier?: GlbRig;
  horse?: GlbRig;
  sword?: THREE.Object3D;
  shield?: THREE.Object3D;
  pine?: { geometry: THREE.BufferGeometry; material: THREE.Material }[];
  /** Human-readable outcome per file, shown in the Debug Drawer. */
  notes: string[];
  dispose: () => void;
}

const norm = (s: string): string => s.toLowerCase().replace(/mixamorig\d*|bip\d*|armature|def[-_]|[^a-z0-9]/g, '');

const sided = (l: string[], canonical: string): [string, string[]][] =>
  (['L', 'R'] as const).map((s) => {
    const w = s === 'L' ? 'left' : 'right';
    const c = s.toLowerCase();
    return [canonical + s, l.flatMap((n) => [w + n, n + c, c + n, n + w])];
  });

const HUMAN_ALIASES: [string, string[]][] = [
  ['hips', ['hips', 'pelvis', 'hip']],
  ['spine', ['spine', 'spine01', 'spine1', 'torso', 'abdomen']],
  ['chest', ['upperchest', 'chest', 'spine2', 'spine03', 'spine3', 'spine02', 'spine002', 'spine003']],
  ['neck', ['neck', 'neck01', 'neck1']],
  ['head', ['head']],
  ...sided(['arm', 'upperarm', 'armupper'], 'upperArm'),
  ...sided(['forearm', 'lowerarm', 'armlower'], 'foreArm'),
  ...sided(['hand', 'wrist'], 'hand'),
  ...sided(['upleg', 'thigh', 'upperleg', 'legupper'], 'thigh'),
  ...sided(['leg', 'shin', 'calf', 'lowerleg', 'leglower'], 'shin'),
  ...sided(['foot', 'ankle'], 'foot'),
];
const HORSE_ALIASES: [string, string[]][] = HORSE.map((b) => [b.name, [norm(b.name)]]);

const REQUIRED: Record<RigKind, string[]> = {
  human: ['hips', 'upperArmL', 'foreArmL', 'handL', 'upperArmR', 'foreArmR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'],
  horse: ['body', 'neck1', 'head', 'upperFL', 'lowerFL', 'upperFR', 'lowerFR', 'upperBL', 'lowerBL', 'upperBR', 'lowerBR'],
};

/** Animation names shipped inside a GLB that replace the authored clip of the same purpose. */
const NATIVE: Record<RigKind, [string, RegExp][]> = {
  human: [
    ['Idle', /^(idle|stand|breath)/], ['Walk', /^walk(ing|forward)?$/], ['Run', /^(run|running|jog)$/], ['Sprint', /^sprint/], ['StrafeL', /strafe.*(left|l)$/], ['StrafeR', /strafe.*(right|r)$/],
    ['Turn', /^turn/], ['Jump', /^jump/], ['Crouch', /^crouch(idle)?$/], ['CrouchWalk', /^crouchwalk/], ['RideIdle', /^rideidle/], ['RideWalk', /^ridewalk/], ['RideTrot', /^ridetrot/], ['RideGallop', /^ridegallop/],
    ['AttackUp', /^attackup|overhead/], ['AttackDown', /^attackdown|thrust|stab/], ['AttackLeft', /^attackleft/], ['AttackRight', /^attackright/], ['ShieldBlock', /^(shield)?block/], ['Shoot', /^(shoot|bowdraw|aimbow)/],
  ],
  horse: [['Idle', /^(idle|stand)/], ['Walk', /^walk/], ['Trot', /^trot/], ['Gallop', /^(gallop|run|canter)/], ['Graze', /^(graze|eat)/]],
};

interface Joint {
  name: string;
  parent: number;
  canonical: string | null;
  restLocal: THREE.Quaternion;
  restWorld: THREE.Quaternion;
  align: THREE.Quaternion;
}

/** A skinned GLB prepared so any authored motion can be retargeted onto its skeleton. */
export class GlbRig {
  public readonly source: THREE.Object3D;
  public readonly kind: RigKind;
  /** canonical bone name -> node name in the GLB */
  public readonly map: Record<string, string> = {};
  public readonly mapped: boolean;
  public readonly scale: number;
  private readonly joints: Joint[] = [];
  private readonly native = new Map<string, { clip: THREE.AnimationClip; speed: number }>();
  private readonly cache = new Map<string, THREE.AnimationClip>();
  private readonly hipsRest = new THREE.Vector3();
  private readonly hipsParentInv = new THREE.Matrix4();
  private hipsRatio = 1;

  constructor(gltf: GLTF, kind: RigKind, height: number) {
    this.kind = kind;
    this.source = gltf.scene;
    const box = new THREE.Box3().setFromObject(this.source);
    const size = box.getSize(new THREE.Vector3());
    this.scale = size.y > 0.01 ? height / size.y : 1;
    this.source.scale.multiplyScalar(this.scale);
    this.source.position.y -= box.min.y * this.scale;
    this.source.updateMatrixWorld(true);

    const nodes: THREE.Object3D[] = [];
    this.source.traverse((o) => { nodes.push(o); });
    const byNorm = new Map<string, THREE.Object3D>();
    nodes.forEach((o) => {
      const k = norm(o.name);
      const prev = byNorm.get(k);
      // Prefer real bones over same-named containers
      if (k && (!prev || (!(prev as THREE.Bone).isBone && (o as THREE.Bone).isBone))) byNorm.set(k, o);
    });
    const taken = new Set<string>();
    (kind === 'human' ? HUMAN_ALIASES : HORSE_ALIASES).forEach(([canonical, names]) => {
      const hit = [canonical.toLowerCase(), ...names].map((n) => byNorm.get(n)).find((o) => o && !taken.has(o.name));
      if (hit) {
        this.map[canonical] = hit.name;
        taken.add(hit.name);
      }
    });
    this.mapped = REQUIRED[kind].every((b) => this.map[b]);
    if (this.mapped) this.prepare(nodes);
    this.collectNative(gltf.animations);
  }

  /** Playable if its bones are recognised, or it brings at least idle and one gait of its own. */
  public get usable(): boolean {
    return this.mapped || (this.native.has('Idle') && ['Walk', 'Run', 'Trot', 'Gallop'].some((n) => this.native.has(n)));
  }

  private prepare(nodes: THREE.Object3D[]): void {
    const canon = Object.fromEntries(Object.entries(this.map).map(([c, n]) => [n, c]));
    const index = new Map<THREE.Object3D, number>();
    nodes.forEach((o) => {
      index.set(o, this.joints.length);
      this.joints.push({
        name: o.name,
        parent: o.parent ? (index.get(o.parent) ?? -1) : -1,
        canonical: canon[o.name] ?? null,
        restLocal: o.quaternion.clone(),
        restWorld: o.getWorldQuaternion(new THREE.Quaternion()),
        align: new THREE.Quaternion(),
      });
    });
    const defs = BONES[this.kind];
    const names = defs.map((d) => d.name);
    const node = (c: string): THREE.Object3D | undefined => (this.map[c] ? nodes.find((o) => o.name === this.map[c]) : undefined);
    // Limbs may rest in a T or A pose; swing each onto the direction the authored motion expects
    const chains = this.kind === 'human'
      ? ['L', 'R'].flatMap((s) => [[`upperArm${s}`, `foreArm${s}`], [`foreArm${s}`, `hand${s}`], [`thigh${s}`, `shin${s}`], [`shin${s}`, `foot${s}`]])
      : ['FL', 'FR', 'BL', 'BR'].flatMap((s) => [[`upper${s}`, `lower${s}`], [`lower${s}`, `hoof${s}`]]);
    chains.forEach(([a, b]) => {
      const na = node(a);
      const nb = node(b);
      const j = this.joints.find((x) => x.canonical === a);
      if (!na || !nb || !j) return;
      const have = nb.getWorldPosition(new THREE.Vector3()).sub(na.getWorldPosition(new THREE.Vector3())).normalize();
      const pa = defs[names.indexOf(a)].at;
      const pb = defs[names.indexOf(b)].at;
      const want = new THREE.Vector3(pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]).normalize();
      j.align.setFromUnitVectors(have, want);
    });
    ['L', 'R'].forEach((s) => {
      const hand = this.joints.find((x) => x.canonical === `hand${s}`);
      const fore = this.joints.find((x) => x.canonical === `foreArm${s}`);
      if (hand && fore) hand.align.copy(fore.align);
    });
    const root = node(names[0])!;
    root.getWorldPosition(this.hipsRest);
    this.hipsRatio = this.hipsRest.y / defs[0].at[1];
    this.hipsParentInv.copy(root.parent!.matrixWorld).invert();
  }

  private collectNative(list: THREE.AnimationClip[]): void {
    list.forEach((clip) => {
      const n = norm(clip.name.split('|').pop() ?? clip.name);
      const hit = NATIVE[this.kind].find(([, re]) => re.test(n));
      if (!hit || this.native.has(hit[0])) return;
      const root = this.map[this.kind === 'human' ? 'hips' : 'body'];
      const c = clip.clone();
      // Travel belongs to the game, not the clip: pin the root horizontally
      c.tracks.forEach((t) => {
        if (t.name === `${root}.position`) for (let i = 0; i < t.values.length; i += 3) { t.values[i] = t.values[0]; t.values[i + 2] = t.values[2]; }
      });
      this.native.set(hit[0], { clip: c, speed: this.measureSpeed(c) });
    });
  }

  /** Ground speed implied by the planted foot, so native gaits can be matched to movement too. */
  private measureSpeed(clip: THREE.AnimationClip): number {
    const foot = this.source.getObjectByName(this.map[this.kind === 'human' ? 'footL' : 'lowerFL'] ?? '');
    if (!foot) return 0;
    const mixer = new THREE.AnimationMixer(this.source);
    mixer.clipAction(clip).play();
    const n = 40;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= n; i++) {
      mixer.setTime((clip.duration * i) / n);
      this.source.updateMatrixWorld(true);
      pts.push(foot.getWorldPosition(new THREE.Vector3()));
    }
    mixer.stopAllAction();
    mixer.uncacheRoot(this.source);
    this.source.updateMatrixWorld(true);
    const minY = Math.min(...pts.map((p) => p.y));
    const maxY = Math.max(...pts.map((p) => p.y));
    const planted: number[] = [];
    for (let i = 1; i <= n; i++) {
      if (pts[i].y < minY + (maxY - minY) * 0.25) planted.push(Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z) / (clip.duration / n));
    }
    planted.sort((a, b) => a - b);
    return planted.length ? planted[Math.floor(planted.length / 2)] : 0;
  }

  public nativeSpeed(name: string): number | null {
    const n = this.native.get(name);
    return n && n.speed > 0.2 ? n.speed : null;
  }

  private isLower(node: string): boolean {
    let j = this.joints.find((x) => x.name === node);
    while (j) {
      if (j.canonical) return isLowerBone(j.canonical);
      j = this.joints[j.parent];
    }
    return false;
  }

  public clip(id: ClipId, grip: Grip, part: 'full' | 'lower' | 'upper'): THREE.AnimationClip | null {
    const name = id.split(':')[1];
    const key = `${id}@${this.kind === 'human' ? gripKey(grip) : ''}/${part}`;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const nat = this.native.get(name);
    let clip: THREE.AnimationClip | null = null;
    if (nat) {
      const tracks = nat.clip.tracks.filter((t) => part === 'full' || (part === 'lower') === this.isLower(t.name.split('.')[0]));
      clip = new THREE.AnimationClip(key, nat.clip.duration, tracks);
    } else if (this.mapped) {
      clip = this.retarget(id, grip, part, key);
    } else {
      // Unmapped rigs can only play what they brought; substitute the nearest gait
      const alt = this.native.get(/Idle|Graze|Turn|Crouch$/.test(name) ? 'Idle' : ['Gallop', 'Run', 'Trot', 'Walk'].find((n) => this.native.has(n))!);
      clip = alt && part !== 'upper' ? new THREE.AnimationClip(key, alt.clip.duration, alt.clip.tracks) : null;
    }
    if (clip) this.cache.set(key, clip);
    return clip;
  }

  private retarget(id: ClipId, grip: Grip, part: string, key: string): THREE.AnimationClip {
    const m = motionOf(id, grip);
    const defs = BONES[this.kind];
    const names = defs.map((d) => d.name);
    const out = new Map<string, number[]>();
    const hipsPos: number[] = [];
    const world: THREE.Quaternion[] = this.joints.map(() => new THREE.Quaternion());
    const inv = new THREE.Quaternion();
    const v = new THREE.Vector3();
    const push = (n: string, q: THREE.Quaternion): void => {
      const a = out.get(n) ?? [];
      const l = a.length;
      if (l && a[l - 4] * q.x + a[l - 3] * q.y + a[l - 2] * q.z + a[l - 1] * q.w < 0) a.push(-q.x, -q.y, -q.z, -q.w);
      else a.push(q.x, q.y, q.z, q.w);
      out.set(n, a);
    };
    m.times.forEach((_, f) => {
      this.joints.forEach((j, i) => {
        const pw = j.parent >= 0 ? world[j.parent] : null;
        if (!j.canonical) {
          world[i].copy(j.restLocal);
          if (pw) world[i].premultiply(pw);
          return;
        }
        world[i].copy(m.world[f][names.indexOf(j.canonical)]).multiply(j.align).multiply(j.restWorld);
        if (pw) push(j.name, inv.copy(pw).invert().multiply(world[i]));
        if (this.kind === 'human') {
          const socket = j.canonical === 'handR' ? ['weapon'] : j.canonical === 'foreArmL' ? ['shield'] : j.canonical === 'handL' ? ['bow'] : [];
          socket.forEach((s) => push(s, inv.copy(world[i]).invert().multiply(m.world[f][HB[s]])));
        }
      });
      const src = m.local[f][0].p;
      const at = defs[0].at;
      v.set(src.x - at[0], src.y - at[1], src.z - at[2]).multiplyScalar(this.hipsRatio).add(this.hipsRest).applyMatrix4(this.hipsParentInv);
      hipsPos.push(v.x, v.y, v.z);
    });
    const tracks: THREE.KeyframeTrack[] = [];
    out.forEach((vals, n) => {
      const j = this.joints.find((x) => x.name === n);
      const lower = j?.canonical ? isLowerBone(j.canonical) : false;
      if (part !== 'full' && (part === 'lower') !== lower) return;
      tracks.push(new THREE.QuaternionKeyframeTrack(`${n}.quaternion`, m.times, vals));
    });
    if (part !== 'upper') tracks.push(new THREE.VectorKeyframeTrack(`${this.map[names[0]]}.position`, m.times, hipsPos));
    return new THREE.AnimationClip(key, m.duration, tracks);
  }

  /** Adds oriented sockets for held gear under the cloned skeleton's hands. */
  public addSockets(clone: THREE.Object3D): Record<string, THREE.Object3D> {
    const sockets: Record<string, THREE.Object3D> = {};
    if (!this.mapped) return sockets;
    const idle = motionOf('human:Idle', { hold: 'one', shield: true });
    ([['weapon', 'handR'], ['bow', 'handL'], ['shield', 'foreArmL']] as const).forEach(([s, c]) => {
      const j = this.joints.find((x) => x.canonical === c)!;
      const bone = clone.getObjectByName(j.name)!;
      const o = new THREE.Object3D();
      o.name = s;
      const a = HUMAN[HB[s]].at;
      const b = HUMAN[HB[c]].at;
      const toLocal = j.align.clone().multiply(j.restWorld).invert();
      const ws = bone.getWorldScale(new THREE.Vector3());
      o.position.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]).applyQuaternion(toLocal).divide(ws);
      o.scale.set(1 / ws.x, 1 / ws.y, 1 / ws.z);
      const fore = idle.world[0][HB[c]].clone().multiply(j.align).multiply(j.restWorld);
      o.quaternion.copy(fore.invert().multiply(idle.world[0][HB[s]]));
      bone.add(o);
      sockets[s] = o;
    });
    return sockets;
  }

  /** Rest orientation of a bone's parent, for applying model-space nudges to it. */
  public parentRest(canonical: string): THREE.Quaternion {
    const j = this.joints.find((x) => x.canonical === canonical);
    return j && j.parent >= 0 ? this.joints[j.parent].restWorld : new THREE.Quaternion();
  }
}

/** Reorients and scales a loose prop to the convention used by the procedural gear. */
function fitProp(scene: THREE.Object3D, kind: 'sword' | 'shield'): THREE.Object3D {
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene);
  const size = box.getSize(new THREE.Vector3());
  const dims = [size.x, size.y, size.z];
  const wrap = new THREE.Group();
  const q = new THREE.Quaternion();
  if (kind === 'sword') {
    const axis = dims.indexOf(Math.max(...dims));
    const lo = box.min.getComponent(axis);
    const hi = box.max.getComponent(axis);
    // The grip is the end nearest the model's own origin
    const dir = new THREE.Vector3().setComponent(axis, Math.abs(hi) >= Math.abs(lo) ? 1 : -1);
    q.setFromUnitVectors(dir, new THREE.Vector3(0, 1, 0));
    const k = 1.0 / Math.max(0.01, dims[axis]);
    wrap.scale.setScalar(k);
    const near = Math.min(Math.abs(lo), Math.abs(hi)) * k;
    wrap.position.y = near > 0.35 ? near - 0.12 : 0;
  } else {
    const axis = dims.indexOf(Math.min(...dims));
    q.setFromUnitVectors(new THREE.Vector3().setComponent(axis, 1), new THREE.Vector3(0, 0, 1));
    wrap.scale.setScalar(0.8 / Math.max(0.01, ...dims));
    scene.position.sub(box.getCenter(new THREE.Vector3()));
  }
  wrap.quaternion.copy(q);
  wrap.add(scene);
  const holder = new THREE.Group();
  holder.add(wrap);
  return holder;
}

export async function loadGlbLibrary(files: readonly string[], renderer: THREE.WebGLRenderer): Promise<GlbLibrary> {
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((url) => (url.endsWith('basis_transcoder.js') ? basisJs : url.endsWith('basis_transcoder.wasm') ? basisWasm : url));
  const draco = new DRACOLoader(manager);
  draco.setDecoderPath({ js: dracoJs, wasm: dracoWasm });
  const ktx2 = new KTX2Loader(manager).detectSupport(renderer);
  const loader = new GLTFLoader(manager).setDRACOLoader(draco).setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
  const base = import.meta.env.BASE_URL;
  const lib: GlbLibrary = { notes: [], dispose: () => undefined };
  const scenes: THREE.Object3D[] = [];

  await Promise.all(
    files.map(async (file) => {
      let gltf: GLTF;
      try {
        gltf = await loader.loadAsync(`${base}models/${file}`);
      } catch {
        lib.notes.push(`${file}: unreadable, procedural model used`);
        return;
      }
      scenes.push(gltf.scene);
      gltf.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.castShadow = true;
        m.receiveShadow = true;
      });
      if (file === 'soldier_base.glb' || file === 'horse_base.glb') {
        const human = file === 'soldier_base.glb';
        const rig = new GlbRig(gltf, human ? 'human' : 'horse', human ? 1.8 : 2.1);
        if (!rig.usable) {
          lib.notes.push(`${file}: skeleton not recognised and no idle/gait clips, procedural model used`);
          return;
        }
        if (human && !rig.mapped) {
          lib.notes.push(`${file}: bones not recognised, procedural model used`);
          return;
        }
        lib[human ? 'soldier' : 'horse'] = rig;
      } else if (file === 'weapon_sword.glb') lib.sword = fitProp(gltf.scene, 'sword');
      else if (file === 'shield_round.glb') lib.shield = fitProp(gltf.scene, 'shield');
      else if (file === 'tree_pine.glb') {
        const box = new THREE.Box3().setFromObject(gltf.scene);
        const k = 6 / Math.max(0.01, box.max.y - box.min.y);
        const parts: { geometry: THREE.BufferGeometry; material: THREE.Material }[] = [];
        gltf.scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh || Array.isArray(m.material)) return;
          const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
          g.translate(0, -box.min.y, 0).scale(k, k, k);
          parts.push({ geometry: g, material: m.material });
        });
        lib.pine = parts;
      }
      lib.notes.push(`${file}: loaded`);
    })
  );
  draco.dispose();
  ktx2.dispose();
  lib.dispose = () => {
    lib.pine?.forEach((p) => p.geometry.dispose());
    scenes.forEach((s) => s.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      (Array.isArray(m.material) ? m.material : [m.material]).forEach((mat) => {
        Object.values(mat).forEach((v) => { if (v instanceof THREE.Texture) v.dispose(); });
        mat.dispose();
      });
    }));
  };
  return lib;
}

