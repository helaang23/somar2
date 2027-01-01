import * as THREE from 'three';
import type { AttackDir } from '../data/types';
import type { HoldClass } from './CharacterGeometry';
import { BONES, HUMAN, Poser, basisQuat, type RigKind } from './CharacterSkeleton';

export type HumanLoco =
  | 'Idle' | 'Walk' | 'Run' | 'Sprint' | 'StrafeL' | 'StrafeR' | 'Turn' | 'Jump' | 'Crouch' | 'CrouchWalk'
  | 'RideIdle' | 'RideWalk' | 'RideTrot' | 'RideGallop';
export type HorseLoco = 'Idle' | 'Walk' | 'Trot' | 'Gallop' | 'Graze';
export type UpperAction = 'AttackUp' | 'AttackDown' | 'AttackLeft' | 'AttackRight' | 'ShieldBlock' | 'ShieldBash' | 'Shoot' | 'Throw' | 'Couch' | 'Cheer' | 'Stow' | 'Draw';
export type FullAction = 'FallBack' | 'FallFront';

/** Clips are authored for one grip: what is held decides where the hands go. */
export interface Grip {
  hold: HoldClass;
  shield: boolean;
  /** Empty hands reach over the shoulder instead of to the hip when they draw. */
  over?: boolean;
  /** Women's frame: its own shoulder and hip joints, so the hands still meet on the haft. */
  slim?: boolean;
}
export const gripKey = (g: Grip): string => `${g.hold}${g.shield ? '+s' : ''}${g.over ? '+o' : ''}${g.slim ? '+f' : ''}`;
/** Long weapons ride on the back, the rest at the belt. */
export const drawsOver = (h: HoldClass): boolean => h !== 'one' && h !== 'throw' && h !== 'none';

export interface LocoSpec {
  /** Ground speed (m/s) at which the authored feet do not slide. */
  speed: number;
  period: number;
}

export const HUMAN_LOCO: Record<HumanLoco, LocoSpec> = {
  Idle: { speed: 0, period: 9 },
  Walk: { speed: 1.45, period: 1.02 },
  Run: { speed: 3.7, period: 0.68 },
  Sprint: { speed: 6.1, period: 0.56 },
  StrafeL: { speed: 1.7, period: 0.66 },
  StrafeR: { speed: 1.7, period: 0.66 },
  Turn: { speed: 0, period: 0.7 },
  Jump: { speed: 0, period: 0.72 },
  Crouch: { speed: 0, period: 9 },
  CrouchWalk: { speed: 1.25, period: 0.96 },
  RideIdle: { speed: 0, period: 3.6 },
  RideWalk: { speed: 1.55, period: 1.1 },
  RideTrot: { speed: 3.9, period: 0.68 },
  RideGallop: { speed: 8.4, period: 0.47 },
};

export const HORSE_LOCO: Record<HorseLoco, LocoSpec> = {
  Idle: { speed: 0, period: 3.6 },
  Walk: { speed: 1.55, period: 1.1 },
  Trot: { speed: 3.9, period: 0.68 },
  Gallop: { speed: 8.4, period: 0.47 },
  Graze: { speed: 0, period: 4 },
};

/** Normalised moment the blow lands or the missile leaves, and the clip's natural length. */
export const ACTION_TIMING: Record<UpperAction, { length: number; hit: number }> = {
  AttackUp: { length: 0.72, hit: 0.46 },
  AttackDown: { length: 0.68, hit: 0.46 },
  AttackLeft: { length: 0.7, hit: 0.46 },
  AttackRight: { length: 0.7, hit: 0.46 },
  ShieldBash: { length: 0.6, hit: 0.4 },
  Shoot: { length: 1.25, hit: 0.68 },
  Throw: { length: 0.8, hit: 0.48 },
  ShieldBlock: { length: 0.8, hit: 0 },
  Couch: { length: 0.8, hit: 0 },
  Cheer: { length: 1.1, hit: 0 },
  Stow: { length: 0.34, hit: 1 },
  Draw: { length: 0.42, hit: 0 },
};

export const ATTACK_CLIP: Record<AttackDir, UpperAction> = { up: 'AttackUp', down: 'AttackDown', left: 'AttackLeft', right: 'AttackRight' };

const LOWER = new Set(['hips', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']);
/** Cape bones belong to the procedural layer alone. */
const PROCEDURAL = new Set(['cape1', 'cape2']);
export const isLowerBone = (name: string): boolean => LOWER.has(name);

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const { sin, cos, max, min, abs } = Math;
const mix = THREE.MathUtils.lerp;
const ss = THREE.MathUtils.smoothstep;
const wrap01 = (v: number): number => ((v % 1) + 1) % 1;

// ------------------------------------------------------------------ hands and gear

const CHEST = V(...HUMAN[2].at);
const _q = new THREE.Quaternion();

/** Carries a point given for the upright chest along with the posed chest. */
function onChest(p: Poser, v: THREE.Vector3): THREE.Vector3 {
  const c = p.bone('chest');
  c.updateWorldMatrix(true, false);
  return v.clone().sub(CHEST).applyMatrix4(c.matrixWorld);
}
function chestDir(p: Poser, v: THREE.Vector3): THREE.Vector3 {
  p.bone('chest').getWorldQuaternion(_q);
  return v.clone().applyQuaternion(_q);
}

function arm(p: Poser, side: 'L' | 'R', wrist: THREE.Vector3, pole?: THREE.Vector3): void {
  const sx = side === 'L' ? 1 : -1;
  p.limb(`upperArm${side}`, `foreArm${side}`, `hand${side}`, wrist, chestDir(p, pole ?? V(sx * 0.3, -0.75, -0.6)), -1);
}

interface HandPose {
  r: THREE.Vector3;
  dir: THREE.Vector3;
  edge: THREE.Vector3;
  l: THREE.Vector3;
  shieldN: THREE.Vector3;
}

/** Ready stance: weapon forward and up from a bent elbow, shield slanted across chest and ribs. */
function restHands(g: Grip): HandPose {
  const o: HandPose = { r: V(-0.275, 1.03, 0.2), dir: V(-0.03, 0.66, 0.75), edge: V(0, -0.75, 0.66), l: V(0.25, 0.92, 0.1), shieldN: V(0.66, 0.02, 0.75) };
  switch (g.hold) {
    case 'none': { const x = g.slim ? 0.212 : 0.245; o.r = V(-x, 0.9, 0.06); o.l = V(x, 0.9, 0.06); break; }
    case 'two': o.r = V(-0.15, 1.08, 0.27); o.dir = V(-0.26, 0.82, 0.48); break;
    case 'pole': o.r = V(-0.29, 1.1, 0.19); o.dir = V(-0.01, 1, 0.05); break;
    case 'lance': o.r = V(-0.31, 1.06, 0.14); o.dir = V(-0.03, 0.95, 0.3); break;
    case 'xbow': o.r = V(-0.19, 1.06, 0.14); o.dir = V(0.42, 0.42, 0.8); o.edge = V(1, 0, 0); break;
    case 'throw': o.r = V(-0.32, 1.1, 0.16); o.dir = V(-0.04, 0.78, 0.62); break;
    case 'bow': o.r = V(-0.27, 0.93, 0.1); o.l = V(0.3, 1.02, 0.22); break;
    default:
  }
  // Shield at the ready beside the body, the breast behind it open to view
  if (g.shield) o.l = V(0.17, 1.07, 0.29);
  return o;
}

const PALM_REACH = 0.08;
const WRIST_LIMIT = 0.87;

/**
 * Turns a fist so the haft along `dir` lies in it. The wrist stays as straight as the pose allows and
 * never bends past its limit; whatever is left is taken up inside the grip. Returns where the knuckles point.
 */
function gripHand(p: Poser, side: 'L' | 'R', dir: THREE.Vector3, edge: THREE.Vector3): THREE.Vector3 {
  const f = p.worldPos(`hand${side}`).sub(p.worldPos(`foreArm${side}`)).normalize();
  const d = dir.clone().normalize();
  const e = edge.clone().addScaledVector(d, -edge.dot(d));
  if (e.lengthSq() < 1e-6) e.set(0, -1, 0.01).addScaledVector(d, d.y);
  const k = f.clone().addScaledVector(d, -f.dot(d)).addScaledVector(e.normalize(), 0.25).normalize();
  const bend = Math.acos(THREE.MathUtils.clamp(f.dot(k), -1, 1));
  if (bend > WRIST_LIMIT) {
    k.addScaledVector(f, -f.dot(k)).normalize().multiplyScalar(sin(WRIST_LIMIT)).addScaledVector(f, cos(WRIST_LIMIT));
  }
  p.setWorldQuat(`hand${side}`, basisQuat(k.clone().negate(), d, new THREE.Quaternion()));
  return k;
}

/** The shield is strapped along the forearm: it can roll round the arm but never leaves it. */
function strapShield(p: Poser, normal: THREE.Vector3): void {
  const f = p.worldPos('handL').sub(p.worldPos('foreArmL')).normalize();
  const n = normal.clone().addScaledVector(f, -normal.dot(f)).normalize();
  p.face('shield', n, V(0, 1, 0));
  p.setWorldQuat('handL', basisQuat(f.clone().negate(), f.clone().cross(n), new THREE.Quaternion()));
}

/** Places both arms and the held gear. World-space inputs. */
function applyHands(p: Poser, g: Grip, h: HandPose, twoGrip = 0.17): void {
  arm(p, 'R', h.r);
  if (g.hold !== 'none' && g.hold !== 'bow') gripHand(p, 'R', h.dir, h.edge);
  p.aim('weapon', h.dir, h.edge);
  const both = !g.shield && (g.hold === 'two' || g.hold === 'xbow' || (g.hold === 'pole' && twoGrip > 0.2));
  if (both) {
    const along = g.hold === 'xbow' ? 0.3 : -twoGrip;
    const palm = p.worldPos('weapon').addScaledVector(h.dir.clone().normalize(), along);
    // The wrist sits a palm's length short of the haft; settle wrist and fist together
    let k = palm.clone().sub(p.worldPos('upperArmL')).normalize();
    for (let i = 0; i < 4; i++) {
      arm(p, 'L', palm.clone().addScaledVector(k, -PALM_REACH));
      k = gripHand(p, 'L', h.dir, h.edge);
    }
  } else {
    // The shield arm carries its elbow out and level, so the boards stand upright clear of the coat
    if (g.shield) arm(p, 'L', h.l, V(0.92, -0.32, 0.12));
    else arm(p, 'L', h.l);
  }
  if (g.shield) strapShield(p, h.shieldN);
  if (g.hold === 'bow') holdBow(p, chestDir(p, V(-0.25, 0.86, 0.45)), chestDir(p, V(1, 0, 0)));
  p.bone('arrow').scale.setScalar(0.001);
}

function holdBow(p: Poser, up: THREE.Vector3, across: THREE.Vector3): void {
  gripHand(p, 'L', up, p.worldPos('handL').sub(p.worldPos('foreArmL')));
  p.aim('bow', up, across);
}

/** Resting hands that follow the chest, with counter-swing from the gait. */
function carryHands(p: Poser, g: Grip, swingR: number, swingL: number, raise = 0): void {
  const h = restHands(g);
  const heavy = g.hold === 'two' || g.hold === 'xbow' ? 0.25 : g.hold === 'pole' || g.hold === 'lance' ? 0.4 : 1;
  h.r.z += swingR * heavy;
  h.r.y += abs(swingR) * 0.35 * heavy + raise;
  h.l.z += swingL * (g.shield || g.hold === 'bow' ? 0.3 : 1);
  h.l.y += (abs(swingL) * 0.35 + raise) * (g.shield ? 0.3 : 1);
  h.r = onChest(p, h.r);
  h.l = onChest(p, h.l);
  h.dir = g.hold === 'pole' ? h.dir.lerp(chestDir(p, h.dir), 0.35) : chestDir(p, h.dir);
  h.edge = chestDir(p, h.edge);
  h.shieldN = chestDir(p, h.shieldN);
  applyHands(p, g, h);
}

// ------------------------------------------------------------------ on foot

interface Gait {
  speed: number;
  period: number;
  stance: number;
  lift: number;
  drop: number;
  bob: number;
  lean: number;
  arm: number;
  twist: number;
  dir: [number, number];
  width: number;
}

const GAITS: Partial<Record<HumanLoco, Omit<Gait, 'speed' | 'period'>>> = {
  Walk: { stance: 0.6, lift: 0.07, drop: 0.045, bob: 0.018, lean: 0.035, arm: 0.12, twist: 0.1, dir: [0, 1], width: 0.085 },
  Run: { stance: 0.34, lift: 0.2, drop: 0.07, bob: 0.036, lean: 0.17, arm: 0.2, twist: 0.2, dir: [0, 1], width: 0.07 },
  Sprint: { stance: 0.255, lift: 0.3, drop: 0.075, bob: 0.042, lean: 0.29, arm: 0.27, twist: 0.26, dir: [0, 1], width: 0.06 },
  StrafeL: { stance: 0.55, lift: 0.06, drop: 0.07, bob: 0.016, lean: 0.03, arm: 0.02, twist: 0.02, dir: [1, 0], width: 0.15 },
  StrafeR: { stance: 0.55, lift: 0.06, drop: 0.07, bob: 0.016, lean: 0.03, arm: 0.02, twist: 0.02, dir: [-1, 0], width: 0.15 },
  CrouchWalk: { stance: 0.6, lift: 0.07, drop: 0.27, bob: 0.012, lean: 0.3, arm: 0.06, twist: 0.08, dir: [0, 1], width: 0.12 },
};

/** Foot travels backwards at exactly ground speed during stance, then swings through. */
function footPath(g: Gait, phase: number): { along: number; up: number; pitch: number } {
  const stride = g.speed * g.period * g.stance;
  const f = wrap01(phase);
  if (f < g.stance) {
    const u = f / g.stance;
    const toeOff = ss(u, 0.62, 1);
    const pitch = -0.28 * (1 - ss(u, 0, 0.2)) + toeOff * 0.62;
    return { along: stride * (0.5 - u), up: sin(max(0, pitch)) * 0.13, pitch };
  }
  const w = (f - g.stance) / (1 - g.stance);
  const e = w * w * (3 - 2 * w);
  const pitch = mix(0.62, -0.28, ss(w, 0.1, 0.85)) + sin(w * Math.PI) * g.lift * 1.6;
  return { along: stride * (-0.5 + e), up: 0.075 * (1 - w) * (1 - w) + sin(Math.pow(w, 0.8) * Math.PI) * g.lift, pitch };
}

function placeLeg(p: Poser, side: 'L' | 'R', x: number, y: number, z: number, pitch: number, yaw = 0, poleX = 0.1): void {
  const s = side === 'L' ? 1 : -1;
  p.limb(`thigh${side}`, `shin${side}`, `foot${side}`, V(p.slim ? x * 0.88 : x, y + 0.08, z), V(s * poleX, 0.05, 1), 1);
  p.setWorldQuat(`foot${side}`, new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw + s * 0.12, 0, 'YXZ')));
}

function stepCycle(p: Poser, name: HumanLoco, t: number, grip: Grip): void {
  const g: Gait = { ...GAITS[name]!, ...HUMAN_LOCO[name] };
  const hips = p.bone('hips');
  const sprint = g.stance < 0.5;
  // Runners sink at mid-stance and float between steps; walkers vault over the planted leg
  const mid = g.stance * 0.5;
  const wave = cos((t - mid) * 2 * TAU);
  hips.position.set(sin(t * TAU - 0.4) * (sprint ? 0.012 : 0.022) * -1, 0.95 - g.drop + (sprint ? -wave : wave) * g.bob, 0);
  const tw = sin((t - mid) * TAU + Math.PI / 2) * g.twist;
  p.rot('hips', g.lean * 0.35, -tw * 0.55 * g.dir[1], sin(t * TAU) * 0.03);
  p.root.updateMatrixWorld(true);
  ([['L', 0, 1], ['R', 0.5, -1]] as const).forEach(([side, off, s]) => {
    const f = footPath(g, t + off);
    const side0 = s * g.width;
    placeLeg(p, side, side0 + g.dir[0] * f.along, f.up, g.dir[1] * f.along + (g.dir[0] ? 0.02 : 0.03), g.dir[1] ? f.pitch : f.pitch * 0.2);
  });
  p.rot('spine', g.lean * 0.4, tw * 0.75 * g.dir[1], -sin(t * TAU) * 0.02);
  p.rot('chest', g.lean * 0.35, tw * 0.9 * g.dir[1], -sin(t * TAU) * 0.015);
  p.rot('neck', -g.lean * 0.45, -tw * 0.55);
  p.rot('head', -g.lean * 0.45, -tw * 0.5);
  p.root.updateMatrixWorld(true);
  const sw = sin((t - mid) * TAU + Math.PI / 2) * g.arm;
  carryHands(p, grip, sw, -sw, sprint ? 0.08 : 0);
}

/**
 * Three breaths long. Within it the man settles from one leg to the other, looks along the line and eases his grip;
 * each starts at his own moment, so no two in a rank stand alike.
 */
function idle(p: Poser, t: number, grip: Grip, crouch: number): void {
  const breath = sin(t * TAU * 3);
  // Rests on one leg for a while, then on the other
  const side = Math.tanh(sin(t * TAU) * 2.6) * (1 - crouch);
  const shift = side * 0.026;
  const look = (sin(t * TAU * 2 + 1.1) * 0.5 + sin(t * TAU + 2.4) * 0.5) * (1 - crouch * 0.6);
  const ease = 0.5 - 0.5 * cos(t * TAU + 0.6);
  // Armed men stand ready: feet a shoulder apart, knees soft, the strong side a step back
  const g = grip.hold === 'none' ? 0 : 1;
  p.bone('hips').position.set(shift, 0.94 - g * 0.012 - abs(side) * 0.004 - crouch * 0.27 + breath * 0.003, -g * 0.005 - crouch * 0.03);
  p.rot('hips', g * 0.01 + crouch * 0.1, -0.05 - g * 0.08 + side * 0.05, -side * 0.035);
  p.root.updateMatrixWorld(true);
  placeLeg(p, 'L', 0.105 + g * 0.025, 0, 0.04 + g * 0.045 + crouch * 0.12, 0, 0.06, 0.12 + g * 0.05);
  placeLeg(p, 'R', -0.115 - g * 0.025, 0, -0.03 - g * 0.05 - crouch * 0.08, crouch * 0.18, -0.12 - g * 0.16, 0.18 + g * 0.08);
  p.rot('spine', 0.015 + g * 0.012 + crouch * 0.2 + breath * 0.008, 0.025 + g * 0.05 - side * 0.03, side * 0.03);
  p.rot('chest', 0.005 + g * 0.008 + crouch * 0.12 + breath * 0.016, 0.025 + g * 0.05 + look * 0.05, side * 0.022);
  p.rot('neck', -g * 0.01 - crouch * 0.18, look * 0.12);
  p.rot('head', -g * 0.012 - crouch * 0.16 - breath * 0.008 + ease * 0.03, g * 0.06 + look * 0.24, -side * 0.02);
  p.root.updateMatrixWorld(true);
  const slack = ease * 0.035 * g * (1 - crouch) * (grip.hold === 'pole' || grip.hold === 'lance' ? 0 : 1);
  carryHands(p, grip, breath * 0.004 - slack, breath * 0.004 - slack * 0.6, breath * 0.006 - slack + crouch * 0.05 * g);
}

function turnStep(p: Poser, t: number, grip: Grip): void {
  p.bone('hips').position.set(sin(t * TAU) * 0.025, 0.92 + abs(sin(t * TAU)) * 0.01, 0);
  p.root.updateMatrixWorld(true);
  ([['L', 0, 1], ['R', 0.5, -1]] as const).forEach(([side, off, s]) => {
    const f = wrap01(t + off);
    const w = f < 0.5 ? 0 : sin((f - 0.5) * TAU);
    placeLeg(p, side, s * 0.115, w * 0.075, 0.02 + w * 0.04, w * 0.25);
  });
  p.rot('spine', 0.04, 0);
  p.rot('chest', 0.02, 0);
  p.root.updateMatrixWorld(true);
  carryHands(p, grip, sin(t * TAU) * 0.03, -sin(t * TAU) * 0.03);
}

function jump(p: Poser, t: number, grip: Grip): void {
  const load = ss(t, 0, 0.08) * (1 - ss(t, 0.08, 0.2));
  const tuck = ss(t, 0.12, 0.42) * (1 - ss(t, 0.62, 0.88));
  const land = ss(t, 0.8, 0.93) * (1 - ss(t, 0.93, 1) * 0.6);
  p.bone('hips').position.y = 0.93 - load * 0.14 - land * 0.16;
  p.rot('hips', 0.06 + tuck * 0.1);
  p.root.updateMatrixWorld(true);
  placeLeg(p, 'L', 0.11, tuck * 0.34, 0.06 + tuck * 0.2, tuck * 0.35);
  placeLeg(p, 'R', -0.11, tuck * 0.22, -0.04 - tuck * 0.2, tuck * 0.8);
  p.rot('spine', 0.08 + (load + land) * 0.2);
  p.rot('chest', 0.05 + (load + land) * 0.16);
  p.rot('head', -0.08 - (load + land) * 0.16);
  p.root.updateMatrixWorld(true);
  carryHands(p, grip, tuck * 0.06, tuck * 0.08, tuck * 0.14);
}

// ------------------------------------------------------------------ in the saddle

function ride(p: Poser, name: HumanLoco, t: number, grip: Grip): void {
  const k = name === 'RideGallop' ? 1 : name === 'RideTrot' ? 0.5 : name === 'RideWalk' ? 0.12 : 0;
  const beat = name === 'RideTrot' ? sin(t * TAU * 2) : sin(t * TAU);
  const hips = p.bone('hips');
  // Seat rises off the saddle with the stride: posting trot, two-point gallop
  hips.position.set(0, 0.95 + k * 0.05 + beat * (name === 'RideTrot' ? 0.03 : 0.022 * k * 2), k * 0.05);
  p.rot('hips', k * 0.24 + beat * 0.05 * k);
  p.root.updateMatrixWorld(true);
  ([['L', 1], ['R', -1]] as const).forEach(([side, s]) => {
    p.limb(`thigh${side}`, `shin${side}`, `foot${side}`, V(s * 0.325, 0.3, 0.1 - k * 0.06), V(s * 0.45, 0.1, 1), 1);
    p.setWorldQuat(`foot${side}`, new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.2, s * 0.3, 0, 'YXZ')));
  });
  const breath = name === 'RideIdle' ? sin(t * TAU) * 0.014 : 0;
  p.rot('spine', k * 0.16 - beat * 0.05 * k + breath);
  p.rot('chest', k * 0.14 - beat * 0.04 * k + breath);
  p.rot('neck', -k * 0.24);
  p.rot('head', -k * 0.22 + beat * 0.03 * k);
  p.root.updateMatrixWorld(true);
  const h = restHands(grip);
  if (!grip.shield && grip.hold !== 'bow') h.l = V(0.09, 1.13, 0.33 + beat * 0.03 * k);
  else if (grip.shield) h.l = V(0.14, 1.16, 0.3);
  if (grip.hold === 'none') h.r = V(-0.09, 1.1, 0.32 + beat * 0.03 * k);
  h.r.y += 0.04;
  (['r', 'l'] as const).forEach((s) => { h[s] = onChest(p, h[s]); });
  h.dir = chestDir(p, h.dir);
  if (grip.hold === 'lance' || grip.hold === 'pole') h.dir.lerp(V(-0.03, 0.95, 0.3), 0.6);
  h.edge = chestDir(p, h.edge);
  h.shieldN = chestDir(p, h.shieldN);
  applyHands(p, grip, h);
}

// ------------------------------------------------------------------ upper-body actions

interface Key {
  t: number;
  r: [number, number, number];
  d: [number, number, number];
  yaw: number;
  pitch: number;
}

/** windUp -> active -> recovery; the blow lands between the two middle keys. */
const SWINGS: Record<AttackDir, { keys: Key[]; edge: [number, number, number] }> = {
  up: {
    edge: [0, -0.7, 0.7],
    keys: [
      { t: 0.28, r: [-0.2, 1.76, -0.05], d: [0.18, 0.5, -0.85], yaw: -0.32, pitch: -0.14 },
      { t: 0.42, r: [-0.16, 1.72, 0.34], d: [0.04, 0.62, 0.78], yaw: 0.05, pitch: 0.06 },
      { t: 0.52, r: [-0.03, 1.24, 0.5], d: [0.12, -0.3, 0.94], yaw: 0.36, pitch: 0.28 },
      { t: 0.66, r: [0.06, 1.0, 0.36], d: [0.3, -0.62, 0.72], yaw: 0.42, pitch: 0.3 },
    ],
  },
  left: {
    edge: [-1, 0, 0],
    keys: [
      { t: 0.28, r: [0.2, 1.44, 0.26], d: [0.74, 0.42, -0.52], yaw: 0.72, pitch: 0.02 },
      { t: 0.42, r: [0.02, 1.37, 0.5], d: [0.58, 0.06, 0.81], yaw: 0.14, pitch: 0.1 },
      { t: 0.52, r: [-0.38, 1.31, 0.42], d: [-0.68, 0, 0.73], yaw: -0.46, pitch: 0.12 },
      { t: 0.66, r: [-0.54, 1.25, 0.12], d: [-0.94, -0.08, -0.26], yaw: -0.68, pitch: 0.08 },
    ],
  },
  right: {
    edge: [1, 0, 0],
    keys: [
      { t: 0.28, r: [-0.5, 1.46, -0.12], d: [-0.52, 0.42, -0.74], yaw: -0.74, pitch: 0 },
      { t: 0.42, r: [-0.4, 1.4, 0.34], d: [-0.6, 0.06, 0.8], yaw: -0.1, pitch: 0.1 },
      { t: 0.52, r: [-0.03, 1.32, 0.5], d: [0.52, -0.02, 0.85], yaw: 0.42, pitch: 0.14 },
      { t: 0.66, r: [0.18, 1.2, 0.38], d: [0.92, -0.14, 0.34], yaw: 0.64, pitch: 0.12 },
    ],
  },
  down: {
    edge: [0, -1, 0],
    keys: [
      { t: 0.28, r: [-0.36, 1.22, -0.18], d: [0.07, 0.04, 1], yaw: -0.6, pitch: 0.02 },
      { t: 0.46, r: [-0.09, 1.36, 0.58], d: [0.02, 0, 1], yaw: 0.4, pitch: 0.14 },
      { t: 0.56, r: [-0.08, 1.36, 0.6], d: [0.02, -0.02, 1], yaw: 0.42, pitch: 0.15 },
    ],
  },
};

const POLE_OVERHEAD: Key[] = [
  { t: 0.28, r: [-0.28, 1.7, -0.1], d: [0.02, -0.04, 1], yaw: -0.45, pitch: -0.06 },
  { t: 0.46, r: [-0.13, 1.62, 0.5], d: [0.02, -0.18, 0.98], yaw: 0.36, pitch: 0.18 },
  { t: 0.56, r: [-0.12, 1.6, 0.52], d: [0.02, -0.2, 0.98], yaw: 0.38, pitch: 0.19 },
];

/** Non-uniform Catmull-Rom through the keys: fast through the strike, no kinks. */
function sampleKeys<T extends { t: number }>(keys: T[], t: number, pick: (k: T) => number[]): number[] {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1].t) i++;
  const k1 = keys[i];
  const k2 = keys[i + 1];
  const k0 = keys[max(0, i - 1)];
  const k3 = keys[min(keys.length - 1, i + 2)];
  const h = k2.t - k1.t;
  const u = THREE.MathUtils.clamp((t - k1.t) / h, 0, 1);
  const [a, b, c, d] = [pick(k0), pick(k1), pick(k2), pick(k3)];
  const u2 = u * u;
  const u3 = u2 * u;
  return b.map((_, n) => {
    const m1 = i === 0 ? 0 : ((c[n] - a[n]) / (k2.t - k0.t)) * h;
    const m2 = i + 2 >= keys.length ? 0 : ((d[n] - b[n]) / (k3.t - k1.t)) * h;
    return (2 * u3 - 3 * u2 + 1) * b[n] + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * c[n] + (u3 - u2) * m2;
  });
}

function twistTorso(p: Poser, yaw: number, pitch: number): void {
  p.rot('spine', pitch * 0.45, yaw * 0.4);
  p.rot('chest', pitch * 0.55, yaw * 0.6);
  p.rot('neck', -pitch * 0.4, -yaw * 0.45);
  p.rot('head', -pitch * 0.4, -yaw * 0.45);
  p.root.updateMatrixWorld(true);
}

function attack(p: Poser, dir: AttackDir, t: number, grip: Grip): void {
  const thrustOnly = grip.hold === 'lance' || (grip.hold === 'pole' && grip.shield);
  const src = thrustOnly ? { edge: SWINGS.down.edge, keys: dir === 'up' || dir === 'left' ? POLE_OVERHEAD : SWINGS.down.keys } : SWINGS[dir];
  const rest = restHands(grip);
  const two = grip.hold === 'two' || (grip.hold === 'pole' && !grip.shield);
  const home = (tt: number): Key => ({ t: tt, r: rest.r.toArray(), d: rest.dir.clone().normalize().toArray(), yaw: 0, pitch: 0 });
  const keys = [home(0), ...src.keys, home(1)];
  const v = sampleKeys(keys, t, (k) => [...k.r, ...k.d, k.yaw, k.pitch]);
  twistTorso(p, v[6] * (two ? 1.15 : 1), v[7]);
  const h: HandPose = { r: V(v[0] + (two ? 0.09 : 0), v[1], v[2] - (two ? 0.05 : 0)), dir: V(v[3], v[4], v[5]).normalize(), edge: V(...src.edge), l: onChest(p, grip.shield ? rest.l.clone().add(V(0.03, 0.04, -0.01)) : V(0.27, 1.12, 0.14)), shieldN: chestDir(p, rest.shieldN) };
  const active = ss(t, 0.02, 0.2) * (1 - ss(t, 0.8, 1));
  h.edge.lerp(rest.edge, 1 - active);
  if (!grip.shield && !two) h.l.lerp(onChest(p, V(0.36, 1.2, -0.08)), active * 0.7);
  applyHands(p, grip, h, grip.hold === 'pole' ? 0.42 : 0.17);
}

function block(p: Poser, t: number, grip: Grip): void {
  const b = sin(t * TAU) * 0.006;
  if (grip.shield) {
    twistTorso(p, -0.22, 0.12);
    applyHands(p, grip, { r: V(-0.36, 1.24 + b, 0.02), dir: V(0.12, 0.8, 0.58), edge: V(0, -0.6, 0.8), l: V(0.14, 1.36 + b, 0.38), shieldN: V(0.06, 0.06, 1) });
  } else {
    twistTorso(p, 0.12, 0.05);
    const r = grip.hold === 'bow' ? V(-0.2, 1.3, 0.3) : V(-0.24, 1.5 + b, 0.36);
    applyHands(p, grip, { r, dir: V(0.9, 0.36, 0.12), edge: V(0, 0, 1), l: V(0.24, 1.36, 0.32), shieldN: V(0, 0, 1) }, 0.17);
  }
}

function bash(p: Poser, t: number, grip: Grip): void {
  const back = ss(t, 0, 0.24) * (1 - ss(t, 0.24, 0.4));
  const push = ss(t, 0.24, 0.42) * (1 - ss(t, 0.55, 1));
  twistTorso(p, back * 0.4 - push * 0.55, push * 0.2);
  const rest = restHands(grip);
  const l = rest.l.clone().lerp(V(0.12, 1.24, 0.2), back).lerp(V(0.0, 1.36, 0.5), push);
  const r = grip.shield ? V(-0.34, 1.12, -0.02) : rest.r.clone().lerp(V(-0.1, 1.32, 0.5), push);
  applyHands(p, grip, { r: rest.r.clone().lerp(r, max(back, push)), dir: rest.dir.clone().lerp(V(0.2, 0.9, 0.2), push), edge: rest.edge, l, shieldN: rest.shieldN.clone().lerp(V(0, 0.04, 1), max(back, push)) });
}

function shoot(p: Poser, t: number, grip: Grip): void {
  const up = ss(t, 0, 0.2) * (1 - ss(t, 0.82, 1));
  if (grip.hold === 'xbow') {
    const kick = ss(t, 0.67, 0.7) * (1 - ss(t, 0.7, 0.84));
    twistTorso(p, -0.3 * up, 0.04 * up - kick * 0.07);
    const rest = restHands(grip);
    applyHands(p, grip, {
      r: onChest(p, rest.r).lerp(V(-0.12, 1.42 + kick * 0.02, 0.18 - kick * 0.05), up),
      dir: chestDir(p, rest.dir).lerp(V(0.03, 0.01 + kick * 0.06, 1), up).normalize(), edge: V(1, 0, 0), l: rest.l, shieldN: rest.shieldN,
    });
    p.rot('head', 0.1 * up, 0.12 * up, -0.1 * up);
    return;
  }
  // Side-on archer: bow arm out, string hand to the jaw, then a clean loose
  const draw = ss(t, 0.2, 0.54) * (t < 0.68 ? 1 : 0);
  const loosed = ss(t, 0.68, 0.74) * (1 - ss(t, 0.84, 1));
  twistTorso(p, -0.95 * up, 0);
  p.rot('neck', 0, 0.42 * up);
  p.rot('head', 0.04 * up, 0.42 * up, -0.08 * draw);
  p.root.updateMatrixWorld(true);
  const rest = restHands(grip);
  const bowHand = onChest(p, rest.l).lerp(V(0.03, 1.46, 0.62), up);
  arm(p, 'L', bowHand, V(0.7, -0.35, -0.3));
  holdBow(p, chestDir(p, V(-0.25, 0.86, 0.45)).lerp(V(-0.12, 1, 0), up).normalize(), V(1, 0, 0).lerp(chestDir(p, V(1, 0, 0)), 1 - up));
  const bow = p.bone('bow');
  bow.updateWorldMatrix(true, false);
  const slack = V(0, 0, -0.17).applyMatrix4(bow.matrixWorld);
  const full = V(-0.075, 1.52, 0.06);
  const pulled = slack.clone().lerp(full, draw);
  const reach = ss(t, 0.06, 0.2) * (1 - ss(t, 0.8, 1));
  const back = V(-0.16, 1.5, -0.08);
  const wrist = onChest(p, rest.r).lerp(pulled.clone().add(V(-0.02, -0.02, -0.075)), reach).lerp(back, loosed);
  arm(p, 'R', wrist, V(-0.8, 0.25, -0.5));
  p.aim('weapon', V(0, 0.5, 0.86), V(0, -0.6, 0.8));
  const nock = p.bone('nock');
  const local = pulled.applyMatrix4(bow.matrixWorld.clone().invert());
  // Loosed string snaps home with a small overshoot
  if (t >= 0.68) local.set(0, 0, -0.17 + sin((t - 0.68) * 160) * 0.03 * max(0, 1 - (t - 0.68) * 12));
  nock.position.copy(local);
  p.bone('arrow').scale.setScalar(t > 0.14 && t < 0.68 ? 1 : 0.001);
  if (grip.shield) strapShield(p, chestDir(p, V(0.9, 0, 0.3)));
}

function couch(p: Poser, t: number, grip: Grip): void {
  const b = sin(t * TAU) * 0.012;
  twistTorso(p, -0.12, 0.16);
  const rest = restHands(grip);
  applyHands(p, grip, { r: V(-0.25, 1.17 + b, 0.06), dir: V(0.07, -0.015 + b * 0.4, 1), edge: V(0, -1, 0), l: onChest(p, grip.shield ? V(0.14, 1.17, 0.3) : V(0.09, 1.13, 0.33)), shieldN: chestDir(p, rest.shieldN) });
}

function cheer(p: Poser, t: number, grip: Grip): void {
  const k = 0.5 + 0.5 * sin(t * TAU);
  twistTorso(p, 0.05, -0.08 - k * 0.05);
  p.rot('head', -0.16);
  p.root.updateMatrixWorld(true);
  applyHands(p, grip, { r: V(-0.3, 1.74 + k * 0.1, 0.1), dir: V(-0.06, 1, 0.1), edge: V(0, 0, 1), l: onChest(p, V(0.3, grip.shield ? 1.2 : 1.35, 0.2)), shieldN: V(0.6, 0.1, 0.8) }, 0);
}

/** From the ready stance to the scabbard (or over the shoulder); `Draw` is the same path back. */
function reach(p: Poser, t: number, grip: Grip): void {
  const over = grip.over ?? drawsOver(grip.hold);
  const u = t * t * (3 - 2 * t);
  const arc = sin(u * Math.PI);
  twistTorso(p, u * (over ? -0.12 : 0.24), u * (over ? -0.02 : 0.07));
  p.rot('head', u * (over ? 0 : 0.1), u * (over ? 0.05 : 0.08));
  p.root.updateMatrixWorld(true);
  const rest = restHands(grip);
  const to = over ? V(-0.22, 1.6, -0.06) : V(0.1, 1.1, 0.24);
  const r = rest.r.clone().lerp(to, u).add(over ? V(-0.1, 0, 0.12).multiplyScalar(arc) : V(-0.02, 0.05, 0.12).multiplyScalar(arc));
  // The point leads into the scabbard's mouth; a long haft swings up over the shoulder
  const dir = rest.dir.clone().normalize().lerp(over ? V(0.3, 0.62, -0.72) : V(0.42, 0.62, -0.66), u);
  if (!over) dir.add(V(-0.2, 0.55, 0.3).multiplyScalar(arc));
  const l = rest.l.clone();
  if (grip.shield || grip.hold === 'none') l.lerp(V(0.25, 1.06, 0.16), u);
  applyHands(p, grip, { r: onChest(p, r), dir: chestDir(p, dir.normalize()), edge: chestDir(p, rest.edge), l: onChest(p, l), shieldN: chestDir(p, rest.shieldN.clone().lerp(V(0.92, 0, 0.38), u)) });
}

// ------------------------------------------------------------------ knocked down

function fall(p: Poser, t: number, back: boolean, grip: Grip): void {
  const s = back ? -1 : 1;
  const buckle = ss(t, 0, 0.35);
  const topple = Math.pow(ss(t, 0.12, 0.72), 1.3);
  const settle = t > 0.72 ? sin((t - 0.72) * 11) * 0.03 * (1 - (t - 0.72) / 0.28) : 0;
  const hips = p.bone('hips');
  hips.position.set(0, mix(mix(0.95, 0.66, buckle), 0.155, topple) + max(0, settle), s * topple * 0.32);
  p.rot('hips', s * topple * 1.5, 0.1 * topple);
  p.root.updateMatrixWorld(true);
  const bend = buckle * (1 - topple * 0.72);
  p.rot('thighL', -bend * 1.0 * (back ? 1 : 0.4) - 0.12 * topple, 0, 0.14 * topple);
  p.rot('thighR', -bend * 0.7 * (back ? 1 : 0.4), 0, -0.22 * topple);
  p.rot('shinL', bend * 1.35 + 0.25 * topple);
  p.rot('shinR', bend * 1.1 + 0.08 * topple);
  p.rot('footL', 0.45 * topple);
  p.rot('footR', 0.5 * topple);
  p.rot('spine', -s * topple * 0.05 + buckle * 0.18 * (1 - topple));
  p.rot('chest', -s * topple * 0.03 + buckle * 0.15 * (1 - topple));
  p.rot('neck', 0.08 * s * topple, 0.3 * topple);
  p.rot('head', -0.1 * s * topple, 0.35 * topple);
  p.root.updateMatrixWorld(true);
  carryHands(p, grip, 0, 0);
  const flat = ss(t, 0.18, 0.7);
  const slack = (name: string, e: THREE.Euler): void => {
    p.bone(name).quaternion.slerp(new THREE.Quaternion().setFromEuler(e), flat);
  };
  // Arms fall open beside the body; gear comes to rest flat
  slack('upperArmL', new THREE.Euler(back ? 0.06 : -0.12, 0, 0.95));
  slack('upperArmR', new THREE.Euler(back ? 0.06 : -0.12, 0, -1.1));
  slack('foreArmL', new THREE.Euler(-0.18, 0, 0.35));
  slack('foreArmR', new THREE.Euler(-0.18, 0, -0.5));
  // The haft lies level on the ground whatever the hand is doing
  p.root.updateMatrixWorld(true);
  const level = (name: string, along: THREE.Vector3): void => {
    const o = p.bone(name);
    const want = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize());
    o.quaternion.slerp(o.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(want), flat);
  };
  level('weapon', new THREE.Vector3(-0.75, -0.03, s * 0.66));
  slack('shield', new THREE.Euler(back ? 0.05 : Math.PI, 0, 0.3));
  level('bow', new THREE.Vector3(0.75, -0.02, s * 0.66));
}

// ------------------------------------------------------------------ horse

const HORSE_LEGS = ['BL', 'BR', 'FL', 'FR'] as const;

const HORSE_GAITS: Record<'Walk' | 'Trot' | 'Gallop', { stance: number; lift: number; off: Record<(typeof HORSE_LEGS)[number], number>; drop: number }> = {
  Walk: { stance: 0.6, lift: 0.1, drop: 0.05, off: { BL: 0, FL: 0.25, BR: 0.5, FR: 0.75 } },
  Trot: { stance: 0.4, lift: 0.17, drop: 0.05, off: { BL: 0, FR: 0, BR: 0.5, FL: 0.5 } },
  Gallop: { stance: 0.25, lift: 0.28, drop: 0.07, off: { BL: 0, BR: 0.12, FL: 0.42, FR: 0.56 } },
};

function horse(p: Poser, name: HorseLoco, t: number): void {
  const body = p.bone('body');
  if (name === 'Idle' || name === 'Graze') {
    const b = sin(t * TAU);
    const graze = name === 'Graze' ? 1 : 0;
    body.position.y = 1.115 + b * 0.004;
    p.root.updateMatrixWorld(true);
    HORSE_LEGS.forEach((l) => horseLeg(p, l, 0, 0, 0));
    p.rot('neck1', 0.04 + graze * 0.95 + b * 0.015, sin(t * TAU) * 0.03);
    p.rot('neck2', 0.03 + graze * 0.55 + b * 0.012);
    p.rot('head', -0.04 - graze * 0.35 + sin(t * TAU * 2) * 0.02, 0);
    p.rot('tail1', 0.05, 0, sin(t * TAU) * 0.12);
    p.rot('tail2', 0.04, 0, sin(t * TAU - 0.8) * 0.2);
    return;
  }
  const g = HORSE_GAITS[name];
  const spec = HORSE_LOCO[name];
  const stride = spec.speed * spec.period * g.stance;
  const gallop = name === 'Gallop';
  const beat = gallop ? t : t * 2;
  body.position.y = 1.14 - g.drop + sin((beat + (gallop ? 0.62 : 0.05)) * TAU) * (gallop ? 0.055 : name === 'Trot' ? 0.032 : 0.012);
  // Gallop rocks between hind drive and forehand landing
  p.rot('body', gallop ? sin((t + 0.12) * TAU) * 0.085 : sin(t * TAU * 2) * 0.014, 0, name === 'Walk' ? sin(t * TAU) * 0.02 : 0);
  p.root.updateMatrixWorld(true);
  HORSE_LEGS.forEach((l) => {
    const f = wrap01(t + g.off[l]);
    if (f < g.stance) {
      const u = f / g.stance;
      horseLeg(p, l, stride * (0.5 - u), ss(u, 0.75, 1) * 0.04, ss(u, 0.65, 1) * 0.75);
    } else {
      const w = (f - g.stance) / (1 - g.stance);
      const e = w * w * (3 - 2 * w);
      horseLeg(p, l, stride * (-0.5 + e), 0.04 * (1 - w) + sin(Math.pow(w, 0.85) * Math.PI) * g.lift, mix(0.75, -0.1, w) + sin(w * Math.PI) * 0.9);
    }
  });
  const nod = sin((beat + 0.2) * TAU);
  const k = gallop ? 1 : name === 'Trot' ? 0.35 : 0.5;
  p.rot('neck1', (gallop ? 0.2 : 0.05) + nod * 0.07 * k);
  p.rot('neck2', (gallop ? 0.14 : 0.03) + nod * 0.05 * k);
  p.rot('head', (gallop ? -0.3 : -0.06) - nod * 0.06 * k);
  p.rot('tail1', gallop ? 0.95 : 0.35, 0, sin(t * TAU) * 0.1);
  p.rot('tail2', gallop ? 0.35 + sin(t * TAU) * 0.18 : 0.12, 0, sin(t * TAU - 1) * 0.16);
}

function horseLeg(p: Poser, leg: (typeof HORSE_LEGS)[number], along: number, up: number, pitch: number): void {
  const front = leg[0] === 'F';
  const u = p.bone(`upper${leg}`);
  // The shoulder blade and pelvis swing too, which is what gives a horse its reach
  u.position.z += along * 0.3;
  u.position.y -= abs(along) * 0.03;
  p.root.updateMatrixWorld(true);
  const sx = leg[1] === 'L' ? 1 : -1;
  const target = V(sx * (front ? 0.14 : 0.15), 0.13 + up, (front ? 0.46 : -0.58) + along);
  p.limb(`upper${leg}`, `lower${leg}`, `hoof${leg}`, target, V(0, 0, front ? 1 : -1), front ? 1 : -1);
  p.setWorldQuat(`hoof${leg}`, new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, 0, 0)));
}

// ------------------------------------------------------------------ baking

export type ClipId = `human:${HumanLoco | UpperAction | FullAction}` | `horse:${HorseLoco}`;

function evaluate(p: Poser, id: ClipId, t: number, grip: Grip): void {
  p.reset();
  const [kind, name] = id.split(':') as [RigKind, string];
  if (kind === 'horse') { horse(p, name as HorseLoco, t); return; }
  switch (name) {
    case 'Idle': idle(p, t, grip, 0); break;
    case 'Crouch': idle(p, t, grip, 1); break;
    case 'Turn': turnStep(p, t, grip); break;
    case 'Jump': jump(p, t, grip); break;
    case 'RideIdle': case 'RideWalk': case 'RideTrot': case 'RideGallop': ride(p, name, t, grip); break;
    case 'AttackUp': attack(p, 'up', t, grip); break;
    case 'AttackDown': attack(p, 'down', t, grip); break;
    case 'AttackLeft': attack(p, 'left', t, grip); break;
    case 'AttackRight': attack(p, 'right', t, grip); break;
    case 'ShieldBlock': block(p, t, grip); break;
    case 'ShieldBash': bash(p, t, grip); break;
    case 'Shoot': shoot(p, t, grip); break;
    case 'Throw': attack(p, 'up', t, grip); break;
    case 'Couch': couch(p, t, grip); break;
    case 'Cheer': cheer(p, t, grip); break;
    case 'Stow': reach(p, t, grip); break;
    case 'Draw': reach(p, 1 - t, grip); break;
    case 'FallBack': fall(p, t, true, grip); break;
    case 'FallFront': fall(p, t, false, grip); break;
    default: stepCycle(p, name as HumanLoco, t, grip);
  }
}

const LOOPING_ACTIONS = new Set(['ShieldBlock', 'Couch', 'Cheer']);

/** World-space joint frames per sample; also what GLB retargeting reads. */
export interface BakedMotion {
  duration: number;
  loop: boolean;
  times: number[];
  /** [sample][bone] */
  local: { q: THREE.Quaternion; p: THREE.Vector3; s: number }[][];
  world: THREE.Quaternion[][];
}

const posers: Partial<Record<string, Poser>> = {};
const motions = new Map<string, BakedMotion>();

export function motionOf(id: ClipId, grip: Grip): BakedMotion {
  const kind = id.split(':')[0] as RigKind;
  const key = kind === 'horse' ? id : `${id}@${gripKey(grip)}`;
  const hit = motions.get(key);
  if (hit) return hit;
  const name = id.split(':')[1];
  const isAction = name in ACTION_TIMING;
  const isFall = name.startsWith('Fall');
  const duration = isFall ? 0.95 : isAction ? ACTION_TIMING[name as UpperAction].length : kind === 'horse' ? HORSE_LOCO[name as HorseLoco].period : HUMAN_LOCO[name as HumanLoco].period;
  const loop = !isFall && name !== 'Jump' && (!isAction || LOOPING_ACTIONS.has(name));
  const n = isAction || isFall ? Math.ceil(duration * 40) : 24;
  const slim = kind === 'human' && !!grip.slim;
  const p = (posers[`${kind}${slim}`] ??= new Poser(kind, slim));
  const m: BakedMotion = { duration, loop, times: [], local: [], world: [] };
  for (let i = 0; i <= n; i++) {
    evaluate(p, id, loop && i === n ? 0 : i / n, grip);
    p.root.updateMatrixWorld(true);
    m.times.push((i / n) * duration);
    // Positions are recorded against the parent bone, seeing through any socket in between
    m.local.push(p.set.bones.map((b) => ({ q: b.quaternion.clone(), p: b.parent && !(b.parent as THREE.Bone).isBone && b.parent !== p.root ? b.position.clone().add(b.parent.position) : b.position.clone(), s: b.scale.x })));
    m.world.push(p.set.bones.map((b) => b.getWorldQuaternion(new THREE.Quaternion())));
  }
  motions.set(key, m);
  return m;
}

const clips = new Map<string, THREE.AnimationClip>();
const MOVING = new Set(['hips', 'nock', 'body', ...HORSE_LEGS.map((l) => `upper${l}`)]);

/** Bone-filtered clip, so legs and torso can play different things at once. */
export function clipOf(id: ClipId, grip: Grip, part: 'full' | 'lower' | 'upper'): THREE.AnimationClip {
  const kind = id.split(':')[0] as RigKind;
  const key = `${kind === 'horse' ? id : `${id}@${gripKey(grip)}`}/${part}`;
  const hit = clips.get(key);
  if (hit) return hit;
  const m = motionOf(id, grip);
  const tracks: THREE.KeyframeTrack[] = [];
  BONES[kind].forEach((def, b) => {
    if (PROCEDURAL.has(def.name)) return;
    if (part !== 'full' && (part === 'lower') !== LOWER.has(def.name)) return;
    const q: number[] = [];
    const prev = new THREE.Quaternion();
    m.local.forEach((f, i) => {
      const c = f[b].q;
      // Keep neighbouring keys on the same hemisphere
      if (i && prev.dot(c) < 0) c.set(-c.x, -c.y, -c.z, -c.w);
      prev.copy(c);
      q.push(c.x, c.y, c.z, c.w);
    });
    tracks.push(new THREE.QuaternionKeyframeTrack(`${def.name}.quaternion`, m.times, q));
    if (MOVING.has(def.name)) tracks.push(new THREE.VectorKeyframeTrack(`${def.name}.position`, m.times, m.local.flatMap((f) => f[b].p.toArray())));
    if (def.name === 'arrow') tracks.push(new THREE.VectorKeyframeTrack('arrow.scale', m.times, m.local.flatMap((f) => [f[b].s, f[b].s, f[b].s]), THREE.InterpolateDiscrete));
  });
  const clip = new THREE.AnimationClip(key, m.duration, tracks);
  clips.set(key, clip);
  return clip;
}

export function clearClipCache(): void {
  clips.clear();
  motions.clear();
}

