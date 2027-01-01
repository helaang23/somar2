import * as THREE from 'three';
import type { Plan } from '../core/walk';
import { fbm, mulberry32, smoothstep, valueNoise } from './noise';
import type { PropKit } from './models';

/**
 * Parts a walkable town is dressed with: roofs, paving, hay and wares. Everything returned here is
 * plain geometry for the shared kit materials, so mergeStatic() folds a whole street into one
 * draw call per material however many barrels stand in it.
 */
type Put = (geo: THREE.BufferGeometry, mat: THREE.Material, x?: number, y?: number, z?: number, rx?: number, ry?: number, rz?: number) => void;
const _c = new THREE.Color();

/** Multiplies a vertex tint into geometry meant for a kit material with `vertexColors`. */
export function tint(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, shade?: (x: number, y: number, z: number) => number): THREE.BufferGeometry {
  const p = geo.attributes.position;
  const out = new Float32Array(p.count * 3);
  _c.set(color);
  for (let i = 0; i < p.count; i++) {
    const k = shade ? shade(p.getX(i), p.getY(i), p.getZ(i)) : 1;
    out.set([_c.r * k, _c.g * k, _c.b * k], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return geo;
}

/** Marks detail too small for its shadow to be worth drawing again in every cascade. */
const small = <T extends THREE.BufferGeometry>(g: T): T => { g.userData.small = true; return g; };

/** A box without its back (-Z) face, for trim that lies against a wall. */
export function trim(w: number, h: number, d: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  g.setIndex(Array.from(g.index!.array).slice(0, 30));
  return small(g);
}

/**
 * Pitched roof of two tiled slabs with eaves and a ridge cap; the ridge runs along local X.
 * Courses follow the slope, and the tiles pale from a sooty ridge towards weathered eaves.
 */
export function pitchedRoof(put: Put, kit: PropKit, o: { len: number; span: number; rise: number; y: number; over: number; color: number; seed: number; x?: number; z?: number; turn?: boolean }): void {
  const run = o.span / 2 + o.over;
  const a = Math.atan2(o.rise, o.span / 2);
  const slope = run / Math.cos(a);
  const drop = (Math.tan(a) * run) / 2;
  const cx = o.x ?? 0;
  const cz = o.z ?? 0;
  [-1, 1].forEach((s) => {
    const g = new THREE.BoxGeometry(o.len, 0.13, slope, 4, 1, 4);
    const p = g.attributes.position;
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + o.seed) * 0.55, (p.getZ(i) * -s + p.getY(i)) * 0.55);
    tint(g, o.color, (x, _y, z) => 0.48 + 0.55 * smoothstep(-0.5, 0.45, (z * s) / slope) + (valueNoise(x * 0.8 + o.seed, z * 0.9, 71) - 0.5) * 0.34);
    g.rotateX(s * a);
    g.translate(0, o.y + o.rise - drop + 0.05, (s * run) / 2);
    if (o.turn) g.rotateY(Math.PI / 2);
    put(g, kit.tile, cx, 0, cz);
  });
  const cap = tint(small(new THREE.CylinderGeometry(0.13, 0.13, o.len + 0.06, 6)), o.color, () => 0.55);
  cap.rotateZ(Math.PI / 2);
  if (o.turn) cap.rotateY(Math.PI / 2);
  put(cap, kit.tile, cx, o.y + o.rise + 0.09, cz);
}

const STAVES = [[0.8, 0], [0.94, 0.17], [1, 0.5], [0.94, 0.83], [0.8, 1], [0.72, 0.95], [0, 0.95]].map(([r, y]) => new THREE.Vector2(r, y));
/** Coopered barrel: bulging staves, sunk lid, two iron hoops. */
export function barrel(put: Put, kit: PropKit, x: number, z: number, k = 1, y = 0, lying = 0): void {
  const r = 0.32 * k;
  const h = 0.88 * k;
  const parts: [THREE.BufferGeometry, THREE.Material][] = [
    [new THREE.LatheGeometry(STAVES.map((p) => new THREE.Vector2(p.x * r, p.y * h)), 10), kit.mats.oak],
    ...[0.2, 0.8].map((t): [THREE.BufferGeometry, THREE.Material] => [small(new THREE.CylinderGeometry(r * (t > 0.5 ? 0.94 : 0.985), r * (t > 0.5 ? 0.985 : 0.94), 0.05 * k, 10, 1, true).scale(1.02, 1, 1.02).translate(0, t * h, 0)), kit.mats.steel]),
  ];
  parts.forEach(([g, m]) => {
    if (lying) g.translate(0, -h / 2, 0).rotateX(Math.PI / 2).rotateY(lying).translate(0, r, 0);
    put(g, m, x, y, z);
  });
}

/** Nailed crate: plank body with a frame of battens standing proud of it. */
export function crate(put: Put, kit: PropKit, x: number, z: number, s: number, y = 0, yaw = 0): void {
  put(new THREE.BoxGeometry(s * 0.94, s * 0.94, s * 0.94), kit.mats.oak, x, y + s / 2, z, 0, yaw);
  const e = s / 2 - 0.035;
  [-1, 1].forEach((a) => {
    put(small(new THREE.BoxGeometry(s, 0.08, s)), kit.mats.darkOak, x, y + s / 2 + a * (e - 0.005), z, 0, yaw);
    [-1, 1].forEach((b) => {
      const g = small(new THREE.BoxGeometry(0.08, s * 0.98, 0.08));
      g.translate(a * e, 0, b * e);
      put(g, kit.mats.darkOak, x, y + s / 2, z, 0, yaw);
    });
  });
}

/** Tied sheaf: strands run along it, pinched at the cord and splayed at both ends. */
function sheaf(len: number, r: number, color: number, seed: number): THREE.BufferGeometry {
  const rings: [number, number][] = [[-0.5, 1.15], [-0.22, 0.86], [0, 0.72], [0.2, 0.9], [0.5, 1.35]];
  const N = 7;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  rings.forEach(([t, k], j) => {
    for (let i = 0; i <= N; i++) {
      const a = ((i % N) / N) * Math.PI * 2;
      const rough = 1 + (valueNoise((i % N) * 1.7 + seed, j * 2.3, 47) - 0.5) * 0.5;
      const end = j === 0 || j === rings.length - 1 ? (valueNoise((i % N) * 3.1, seed + j, 48) - 0.5) * 0.22 : 0;
      pos.push(Math.cos(a) * r * k * rough, Math.sin(a) * r * k * rough, (t + end) * len);
      uv.push((i / N) * 2, t * len * 1.4);
      if (j && i) { const c = j * (N + 1) + i; const b = c - N - 1; idx.push(b - 1, b, c, b - 1, c, c - 1); }
    }
  });
  [0, rings.length - 1].forEach((j) => {
    const c = pos.length / 3;
    pos.push(0, 0, rings[j][0] * len * 0.86);
    uv.push(0.5, 0.5);
    for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; idx.push(...(j ? [c, a, a + 1] : [c, a + 1, a])); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // The cut faces look into the dark between the stalks
  const last = pos.length / 3 - 2;
  let n = 0;
  return small(tint(g, color, () => (n++ >= last ? 0.35 : 1)));
}

const STRAW = [0xc9b37c, 0xb8a06a, 0xd4c08c, 0xa28a58];
/**
 * Heap of hay: a lumpy dark core, sheaves laid over it in uneven layers, loose stalks at the foot.
 * `w`, `d` are the half extents of the foot and `h` the height.
 */
export function hayHeap(put: Put, kit: PropKit, x: number, y: number, z: number, w: number, d: number, h: number, seed: number): void {
  const rng = mulberry32(seed);
  const core = new THREE.SphereGeometry(1, 11, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  const p = core.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i));
    const lump = 0.82 + fbm(Math.cos(a) * 1.3 + seed, Math.sin(a) * 1.3 + p.getY(i) * 1.6, 2, 49) * 0.36;
    p.setXYZ(i, p.getX(i) * w * lump, p.getY(i) * h * (0.5 + lump * 0.2), p.getZ(i) * d * lump);
  }
  const cuv = core.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < cuv.count; i++) cuv.setXY(i, cuv.getX(i) * 7, cuv.getY(i) * 2.4);
  core.computeVertexNormals();
  put(tint(core, STRAW[1], (_x, yy) => 0.4 + 0.2 * (yy / h)), kit.straw, x, y, z);
  const size = Math.min(w, d, 0.8);
  const n = Math.round(16 + ((w * d) / (size * size)) * 7);
  for (let i = 0; i < n; i++) {
    const t = Math.sqrt((i + 0.5) / n);
    const a = i * 2.39996 + rng() * 0.7;
    const hy = h * Math.sqrt(1 - t * t) * 0.72;
    const g = sheaf(size * (0.8 + rng() * 0.5), size * (0.13 + rng() * 0.07), STRAW[Math.floor(rng() * 4)], seed + i * 3.3);
    // Lies on the slope of the heap, each one pointing its own way
    g.rotateY(rng() * Math.PI);
    g.rotateZ(-Math.cos(a) * t * 0.75 + (rng() - 0.5) * 0.35);
    g.rotateX(Math.sin(a) * t * 0.75 + (rng() - 0.5) * 0.35);
    put(g, kit.straw, x + Math.cos(a) * t * w * 0.84, y + hy + size * 0.05, z + Math.sin(a) * t * d * 0.84);
  }
  stalks(put, kit, x, y + 0.02, z, w * 1.25, d * 1.25, Math.round(10 + w * d * 5), rng);
}

/** Loose straw on the ground, one thin sliver each, merged into a single piece. */
export function stalks(put: Put, kit: PropKit, x: number, y: number, z: number, w: number, d: number, n: number, rng: () => number): void {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(0.35 + rng() * 0.65);
    const px = Math.cos(a) * r * w;
    const pz = Math.sin(a) * r * d;
    const b = rng() * Math.PI;
    const l = 0.14 + rng() * 0.2;
    const [dx, dz] = [Math.cos(b) * l, Math.sin(b) * l];
    const [ox, oz] = [-Math.sin(b) * 0.013, Math.cos(b) * 0.013];
    const up = rng() * 0.05;
    pos.push(px - dx + ox, 0.005, pz - dz + oz, px + dx, 0.005 + up, pz + dz, px - dx - ox, 0.005, pz - dz - oz);
    nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    uv.push(0, 0, 0.1, 0.4, 0.2, 0);
    _c.set(STRAW[i % 4]).multiplyScalar(0.75 + rng() * 0.35);
    for (let k = 0; k < 3; k++) col.push(_c.r, _c.g, _c.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  put(small(g), kit.straw, x, y, z);
}

function wheel(put: Put, kit: PropKit, x: number, y: number, z: number, r: number, lean = 0, yaw = 0): void {
  const { darkOak, oak, steel } = kit.mats;
  const set = (g: THREE.BufferGeometry, m: THREE.Material): void => put(g.rotateX(lean).rotateY(yaw), m, x, y, z);
  set(new THREE.TorusGeometry(r * 0.9, r * 0.09, 4, 14), darkOak);
  set(small(new THREE.CylinderGeometry(r, r, 0.05, 14, 1, true).rotateX(Math.PI / 2)), steel);
  set(new THREE.CylinderGeometry(r * 0.17, r * 0.17, 0.2, 8).rotateX(Math.PI / 2), darkOak);
  for (let i = 0; i < 4; i++) set(small(new THREE.BoxGeometry(r * 1.76, 0.055, 0.045)).rotateZ((i * Math.PI) / 4), oak);
}

/** Two-wheeled farm cart resting on its shafts, 2.2 m of bed at knee height; faces local -X. */
export function cart(put: Put, kit: PropKit, x: number, z: number, load: 'hay' | 'empty', seed: number): void {
  const { oak, darkOak } = kit.mats;
  put(new THREE.BoxGeometry(2.2, 0.08, 1.2), oak, x, 0.76, z);
  [-0.5, 0.5].forEach((s) => put(new THREE.BoxGeometry(3.5, 0.09, 0.09), darkOak, x - 0.6, 0.68, z + s, 0, 0, 0.03));
  [-1, 1].forEach((s) => {
    [0.95, 1.2].forEach((y) => put(new THREE.BoxGeometry(2.24, 0.1, 0.05), oak, x, y, z + s * 0.62, s * 0.1));
    [-1, -0.33, 0.33, 1].forEach((k) => put(new THREE.BoxGeometry(0.06, 0.62, 0.06), darkOak, x + k * 1.04, 1.02, z + s * 0.6, s * 0.1));
    wheel(put, kit, x + 0.15, 0.55, z + s * 0.78, 0.55);
  });
  [-1, 1].forEach((s) => put(new THREE.BoxGeometry(0.05, 0.42, 1.2), oak, x + s * 1.08, 1, z));
  put(new THREE.CylinderGeometry(0.05, 0.05, 1.7, 6).rotateX(Math.PI / 2), darkOak, x + 0.15, 0.55, z);
  put(new THREE.BoxGeometry(0.08, 0.7, 0.08), darkOak, x - 1.5, 0.35, z);
  if (load === 'hay') hayHeap(put, kit, x, 0.8, z, 0.98, 0.52, 0.95, seed);
}

/** Grain sack slumped against whatever is behind it. */
function sack(put: Put, kit: PropKit, x: number, z: number, k: number, yaw: number, y = 0): void {
  const g = new THREE.LatheGeometry([[0, 0], [0.24, 0.02], [0.29, 0.18], [0.24, 0.4], [0.12, 0.54], [0.06, 0.58], [0.11, 0.66], [0, 0.64]].map(([r, h]) => new THREE.Vector2(r * k, h * k)), 9);
  put(tint(g.scale(1, 1, 0.8), 0xa08a62, (_x, yy) => 0.65 + yy * 0.6), kit.daub, x, y, z, 0, yaw);
}

function firewood(put: Put, kit: PropKit, x: number, z: number, along: 'x' | 'z', out: number): void {
  for (let row = 0; row < 3; row++) for (let i = 0; i < 7 - row; i++) {
    const k = (i - (6 - row) / 2) * 0.2;
    const g = small(new THREE.CylinderGeometry(0.095, 0.1, 0.5, 6)).rotateX(Math.PI / 2);
    if (along === 'z') g.rotateY(Math.PI / 2);
    put(g, (i + row) % 3 ? kit.mats.oak : kit.mats.darkOak, x + (along === 'x' ? k : out * 0.02 * (i % 2)), 0.1 + row * 0.17, z + (along === 'z' ? k : out * 0.02 * (i % 2)));
  }
}

/**
 * Small stores along the walls of a yard: barrels, crates, sacks, firewood, a spare wheel. They
 * keep inside the strip nobody can walk in, clear of every doorway in `doors`.
 */
export function clutter(put: Put, kit: PropKit, plan: Plan, doors: { x: number; z: number }[], seed: number): void {
  const rng = mulberry32(seed);
  const { x: hx, z: hz } = plan.half;
  (['w', 'e', 'n', 's'] as const).forEach((side) => {
    const lies = side === 'n' || side === 's';
    const s = side === 'w' || side === 'n' ? -1 : 1;
    const along = lies ? hx : hz;
    for (let p = -along + 1.2 + rng() * 2; p < along - 1; p += 2.6 + rng() * 3.4) {
      const off = 0.12;
      const at = (q: number, o: number): [number, number] => (lies ? [p + q, s * (hz - off - o)] : [s * (hx - off - o), p + q]);
      const [x, z] = at(0, 0);
      const near = (q: { x: number; z: number }, r: number): boolean => Math.abs(q.x - x) < r && Math.abs(q.z - z) < r;
      if (doors.some((d) => near(d, 1.35)) || plan.doors.some((d) => near(d, 2.7)) || plan.boxes.some((b) => Math.abs(b.x - x) < b.w / 2 + 1.1 && Math.abs(b.z - z) < b.d / 2 + 1.1)) continue;
      const kind = Math.floor(rng() * 6);
      if (kind === 0) { barrel(put, kit, x, z); if (rng() > 0.4) barrel(put, kit, ...at(0.7, 0), 0.8); }
      else if (kind === 1) { const k = 0.56; crate(put, kit, x, z, k, 0, 0.1); if (rng() > 0.4) crate(put, kit, x, z, 0.42, k, 0.5); }
      else if (kind === 2) { sack(put, kit, x, z, 1, rng() * 3); sack(put, kit, ...at(0.5, 0.05), 0.86, rng() * 3); }
      else if (kind === 3) firewood(put, kit, x, z, lies ? 'x' : 'z', s);
      else if (kind === 4) { wheel(put, kit, ...((): [number, number, number] => [x, 0.54, z])(), 0.55, lies ? s * 0.22 : 0.22 * s, lies ? 0 : Math.PI / 2); }
      else { barrel(put, kit, x, z, 0.9); sack(put, kit, ...at(-0.56, 0.02), 0.8, rng() * 3); }
    }
  });
}

/**
 * The floor of a yard as a coarse grid. `aWear` tells the paving shader where earth has drifted over
 * the setts (x) and where moss keeps its hold (y); the vertex tint carries the broad stains.
 */
export function pavedFloor(kit: PropKit, plan: Plan, o: { x: number; w: number; d: number; green: boolean; color: number }): THREE.Mesh {
  const nx = Math.ceil(o.w / 1.3);
  const nz = Math.ceil(o.d / 1.3);
  const g = new THREE.PlaneGeometry(o.w, o.d, nx, nz).rotateX(-Math.PI / 2).translate(o.x, 0.015, 0);
  const p = g.attributes.position;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const wear = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    let dist = Math.min(plan.half.x - Math.abs(x), plan.half.z - Math.abs(z));
    plan.boxes.forEach((b) => { dist = Math.min(dist, 0.5 + Math.max(Math.abs(x - b.x) - b.w / 2, Math.abs(z - b.z) - b.d / 2)); });
    const n = fbm(x * 0.17 + 9, z * 0.17, 3, 57);
    const wall = 1 - smoothstep(0.1, 2.6, dist);
    wear[i * 2] = Math.min(1, wall * (0.45 + n * 0.7) + smoothstep(0.56, 0.78, n) * 0.55);
    wear[i * 2 + 1] = o.green ? wall * smoothstep(0.35, 0.62, fbm(x * 0.23, z * 0.23 + 31, 2, 58)) : 0;
    uv.setXY(i, x * 0.3, z * 0.3);
  }
  g.setAttribute('aWear', new THREE.BufferAttribute(wear, 2));
  tint(g, o.color, (x, _y, z) => 0.82 + fbm(x * 0.11 + 5, z * 0.11 + 2, 2, 59) * 0.36);
  const mesh = new THREE.Mesh(g, kit.paving);
  mesh.receiveShadow = true;
  return mesh;
}
