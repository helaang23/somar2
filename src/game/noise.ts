/** Deterministic noise helpers shared by terrain, foliage placement and texture synthesis. */

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const smooth = (t: number): number => t * t * (3 - 2 * t);
const wrap = (v: number, p: number): number => ((v % p) + p) % p;

/** Value noise in 0..1. A positive `period` makes it tile. */
export function valueNoise(x: number, y: number, seed = 0, period = 0): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const x0 = period ? wrap(ix, period) : ix;
  const x1 = period ? wrap(ix + 1, period) : ix + 1;
  const y0 = period ? wrap(iy, period) : iy;
  const y1 = period ? wrap(iy + 1, period) : iy + 1;
  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

/** Fractal value noise in 0..1. */
export function fbm(x: number, y: number, octaves: number, seed = 0, period = 0): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let f = 1;
  for (let o = 0; o < octaves; o++) {
    sum += valueNoise(x * f, y * f, seed + o * 17, period * f) * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2;
  }
  return sum / norm;
}

export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export function smoothstep(a: number, b: number, v: number): number {
  return smooth(clamp01((v - a) / (b - a)));
}

/** Gradient (Perlin) noise in -1..1. A positive `period` makes it tile. */
export function perlin(x: number, y: number, seed = 0, period = 0): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const dot = (cx: number, cy: number): number => {
    const a = hash2(period ? wrap(ix + cx, period) : ix + cx, period ? wrap(iy + cy, period) : iy + cy, seed) * Math.PI * 2;
    return Math.cos(a) * (fx - cx) + Math.sin(a) * (fy - cy);
  };
  const u = smooth(fx);
  const v = smooth(fy);
  const top = dot(0, 0) + (dot(1, 0) - dot(0, 0)) * u;
  const low = dot(0, 1) + (dot(1, 1) - dot(0, 1)) * u;
  return (top + (low - top) * v) * 1.41;
}

/** Simplex noise in -1..1: three corners instead of four and no axis-aligned streaks. */
export function simplex(x: number, y: number, seed = 0): number {
  const F = (Math.sqrt(3) - 1) / 2;
  const G = (3 - Math.sqrt(3)) / 6;
  const k = (x + y) * F;
  const i = Math.floor(x + k);
  const j = Math.floor(y + k);
  const x0 = x - i + (i + j) * G;
  const y0 = y - j + (i + j) * G;
  const i1 = x0 > y0 ? 1 : 0;
  const corner = (cx: number, cy: number, dx: number, dy: number): number => {
    const t = 0.5 - dx * dx - dy * dy;
    if (t < 0) return 0;
    const a = hash2(i + cx, j + cy, seed) * Math.PI * 2;
    return t * t * t * t * (Math.cos(a) * dx + Math.sin(a) * dy);
  };
  return 99 * (corner(0, 0, x0, y0) + corner(i1, 1 - i1, x0 - i1 + G, y0 - (1 - i1) + G) + corner(1, 1, x0 - 1 + 2 * G, y0 - 1 + 2 * G));
}

/** Cellular (Voronoi) noise: distance to the nearest and second nearest seed point. */
export function voronoi(x: number, y: number, seed = 0, period = 0): [number, number] {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let a = 9;
  let b = 9;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = period ? wrap(ix + i, period) : ix + i;
    const cy = period ? wrap(iy + j, period) : iy + j;
    const d = Math.hypot(ix + i + hash2(cx, cy, seed) - x, iy + j + hash2(cx, cy, seed + 7) - y);
    if (d < a) { b = a; a = d; } else if (d < b) b = d;
  }
  return [a, b];
}

/** The same family for shaders. Hashes stay in small numbers so mediump phones agree with desktops. */
export const NOISE_GLSL = /* glsl */ `
float nHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 nHash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float nValue(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(nHash(i), nHash(i + vec2(1, 0)), f.x), mix(nHash(i + vec2(0, 1)), nHash(i + vec2(1, 1)), f.x), f.y); }
float nFbm(vec2 p) { return nValue(p) * 0.53 + nValue(p * 2.03 + 17.0) * 0.27 + nValue(p * 4.1 + 5.0) * 0.2; }
float nVoronoi(vec2 p) { vec2 i = floor(p), f = fract(p); float d = 4.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); vec2 r = g + nHash2(i + g) - f; d = min(d, dot(r, r)); } return sqrt(d); }
`;
