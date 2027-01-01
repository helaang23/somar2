import * as THREE from 'three';
import { clamp01, fbm, smoothstep, valueNoise, voronoi } from './noise';

/**
 * Packs many small tileable PBR surfaces into texture arrays, so a whole soldier or a whole
 * landscape is shaded with one bound texture and one draw call.
 */

interface Texel {
  /** Relief height 0..1, turned into a tangent-space normal. */
  h: number;
  /** Roughness multiplier (character) or absolute roughness (terrain). */
  rough: number;
  /** Cavity / ambient occlusion 0..1. */
  ao: number;
  rgb?: [number, number, number];
}

type SurfaceFn = (u: number, v: number) => Texel;

function finishArray(tex: THREE.DataArrayTexture, aniso: number): THREE.DataArrayTexture {
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

function bake(size: number, layers: { fn: SurfaceFn; relief: number }[]): { detail: Uint8Array; albedo: Uint8Array } {
  const n = size * size;
  const detail = new Uint8Array(n * 4 * layers.length);
  const albedo = new Uint8Array(n * 4 * layers.length);
  const heights = new Float32Array(n);
  layers.forEach(({ fn, relief }, l) => {
    const base = l * n * 4;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const t = fn(x / size, y / size);
        const i = y * size + x;
        const o = base + i * 4;
        heights[i] = t.h;
        detail[o + 2] = Math.round(clamp01(t.rough) * 255);
        detail[o + 3] = Math.round(clamp01(t.ao) * 255);
        const c = t.rgb ?? [1, 1, 1];
        albedo[o] = Math.round(clamp01(c[0]) * 255);
        albedo[o + 1] = Math.round(clamp01(c[1]) * 255);
        albedo[o + 2] = Math.round(clamp01(c[2]) * 255);
        albedo[o + 3] = Math.round(clamp01(t.h) * 255);
      }
    }
    for (let y = 0; y < size; y++) {
      const yu = ((y + 1) % size) * size;
      const yd = ((y - 1 + size) % size) * size;
      for (let x = 0; x < size; x++) {
        const dx = heights[y * size + ((x - 1 + size) % size)] - heights[y * size + ((x + 1) % size)];
        const dy = heights[yd + x] - heights[yu + x];
        const nx = dx * relief;
        const ny = dy * relief;
        const inv = 1 / Math.hypot(nx, ny, 1);
        const o = base + (y * size + x) * 4;
        detail[o] = Math.round((nx * inv * 0.5 + 0.5) * 255);
        detail[o + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      }
    }
  });
  return { detail, albedo };
}

/** Layer index of every character surface. */
export const LAYER = {
  plain: 0, weave: 1, mail: 2, lamellar: 3, leather: 4, wood: 5, steel: 6, hair: 7, skin: 8,
  scale: 9, brigandine: 10, quilt: 11, tartan: 12, fur: 13, plank: 14, chased: 15,
} as const;

/** Colour stored at two thirds of white, so a highlight can rise above the vertex colour it multiplies. */
export const ALBEDO_GAIN = 1.5;

export interface CharacterSurfaces {
  /** rg = normal, b = roughness multiplier, a = cavity. */
  detail: THREE.DataArrayTexture;
  /** rgb = colour multiplier / ALBEDO_GAIN, a = how much of this texel is bare metal. */
  albedo: THREE.DataArrayTexture;
}

type Rgb = [number, number, number];
interface Stuff { h: number; rough: number; ao: number; metal: number; rgb: Rgb }
const grey = (v: number): Rgb => [v, v, v];
const dye = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** Rust and road dirt that settle where a cloth never reaches. */
const RUST: Rgb = [0.52, 0.36, 0.25];
const GRIME: Rgb = [0.46, 0.4, 0.33];

/** Every tileable character material, u and v in 0..1. Heights feed the normals, the rest is read straight. */
const STUFFS: { fn: (u: number, v: number) => Stuff; relief: number }[] = [
  { relief: 1.2, fn: (u, v) => { const f = fbm(u * 8, v * 8, 3, 3, 8); return { h: f * 0.4, rough: 0.86 + f * 0.14, ao: 0.93 + f * 0.07, metal: 0, rgb: grey(0.94 + f * 0.12) }; } },
  // Wool and linen: threads over and under, slubs, patches the sun has bleached
  { relief: 2.3, fn: (u, v) => {
    const s = 32;
    const over = (Math.floor(u * s) + Math.floor(v * s)) % 2 === 0;
    const a = Math.abs(Math.sin((over ? u : v) * s * Math.PI));
    const b = Math.abs(Math.sin((over ? v : u) * s * Math.PI));
    const slub = valueNoise(over ? Math.floor(v * s) : Math.floor(u * s), over ? u * 6 : v * 6, 71, 0);
    const fold = fbm(u * 4, v * 4, 3, 5, 4);
    const thread = a * (0.45 + b * 0.55);
    const fade = 0.82 + thread * 0.2 + (slub - 0.5) * 0.16 + (fold - 0.5) * 0.3;
    return { h: thread * 0.4 + fold * 0.55, rough: 0.92 + a * 0.08, ao: 0.7 + thread * 0.26, metal: 0, rgb: dye(grey(fade), [fade * 1.04, fade, fade * 0.93], fold) };
  } },
  // Riveted rings: each round wire passes through the row below, and between them it is nearly black
  { relief: 3.4, fn: (u, v) => {
    const s = 8;
    const rows = 12;
    let best = 0;
    let lit = 0;
    let rivet = 0;
    for (let k = -1; k <= 1; k++) {
      const row = Math.floor(v * rows) + k;
      const cx = u * s + ((((row % 2) + 2) % 2) ? 0.5 : 0);
      const dx = cx - Math.floor(cx) - 0.5;
      const dy = v * rows - row - 0.5;
      const r = Math.hypot(dx, dy * 0.62);
      const wire = Math.max(0, 1 - Math.pow((r - 0.4) / 0.17, 2));
      // One half of a ring lies above its neighbours, the other half dives under
      const top = Math.sqrt(wire) * (0.72 + 0.28 * Math.sin(Math.atan2(dy, dx) + k * 0.3));
      if (top > best) { best = top; lit = wire; rivet = smoothstep(0.08, 0.04, Math.hypot(dx, dy * 0.62 - 0.39)); }
    }
    const old = fbm(u * 5, v * 5, 3, 72, 5);
    const rust = smoothstep(0.56, 0.78, old) * 0.55;
    const c = dye(grey(0.16 + 0.92 * smoothstep(0.05, 0.8, best)), RUST, rust * smoothstep(0.1, 0.5, best));
    return { h: best + rivet * 0.12, rough: 1.25 - best * 0.4 + rust * 0.5, ao: 0.16 + lit * 0.84, metal: smoothstep(0.12, 0.42, best) * (1 - rust * 0.5), rgb: c };
  } },
  // Laced plates in overlapping rows; edges are bright, the cord is not metal at all
  { relief: 3.2, fn: (u, v) => {
    const row = Math.floor(v * 4);
    const col = u * 6 + (row % 2) * 0.5;
    const fx = col % 1;
    const fy = (v * 4) % 1;
    const round = Math.max(0, 1 - fy * 3.2) * 0.12;
    const side = Math.min(fx, 1 - fx) - round;
    const edge = smoothstep(0, 0.07, side) * smoothstep(0, 0.07, fy);
    const rim = edge * (1 - smoothstep(0.07, 0.16, Math.min(side, fy)));
    const lace = Math.max(smoothstep(0.1, 0.055, Math.abs(fx - 0.33)), smoothstep(0.1, 0.055, Math.abs(fx - 0.67))) * smoothstep(0.17, 0.12, Math.abs(fy - 0.74)) * edge;
    const old = fbm(u * 6, v * 6, 3, 73, 6);
    const plate = 0.84 + valueNoise(Math.floor(col) % 6, row, 74, 6) * 0.14 + rim * 0.36 - (1 - fy) * 0.06;
    const c = dye(dye(grey(0.12), dye(grey(plate), RUST, smoothstep(0.62, 0.85, old) * 0.5), edge), [0.42, 0.2, 0.14], lace * 0.9);
    return { h: edge * (0.4 + 0.5 * fy + 0.12 * Math.sin(fx * Math.PI)) + lace * 0.2, rough: 0.84 + old * 0.3 + lace * 0.7, ao: 0.24 + edge * 0.76 - lace * 0.15, metal: edge * (1 - lace), rgb: c };
  } },
  // Oiled hide: pebbled grain, long creases rubbed pale at the crest
  { relief: 2.4, fn: (u, v) => {
    const [d1, d2] = voronoi(u * 44, v * 44, 75, 44);
    const pebble = smoothstep(0, 0.3, d2 - d1);
    const warp = fbm(u * 5, v * 5, 3, 11, 5);
    const crease = smoothstep(0.09, 0, Math.abs(fbm(u * 4, v * 4, 3, 76, 4) - 0.5));
    const rub = smoothstep(0.55, 0.8, warp);
    return { h: pebble * 0.17 + warp * 0.5 - crease * 0.3, rough: 1.02 - rub * 0.26 - pebble * 0.05, ao: 0.76 + pebble * 0.16 - crease * 0.2 + warp * 0.08, metal: 0, rgb: dye(grey(0.82 + pebble * 0.08 + warp * 0.14 - crease * 0.22), [1.24, 1.12, 0.98], rub * 0.5) };
  } },
  { relief: 2, fn: (u, v) => {
    const warp = fbm(u * 3, v * 2, 2, 77, 0) * 0.12 * smoothstep(0, 0.1, u) * smoothstep(0, 0.1, 1 - u);
    const g = fbm((u + warp) * 26, v * 3, 3, 13, 0) * 0.5 + 0.5 * valueNoise((u + warp) * 40, v * 4, 14, 0);
    const w = smoothstep(0, 0.06, Math.min(v, 1 - v)) * smoothstep(0, 0.04, Math.min(u, 1 - u));
    const k = 0.5 + (g - 0.5) * w;
    return { h: k, rough: 0.82 + k * 0.18, ao: 0.62 + k * 0.38, metal: 0, rgb: dye([0.66, 0.6, 0.54], [1.12, 1.08, 1], k) };
  } },
  // Forged iron: hammer flats, fine scratches, oil-dark hollows with a breath of rust
  { relief: 1.9, fn: (u, v) => {
    const [d1, d2] = voronoi(u * 9, v * 9, 78, 9);
    const flat = smoothstep(0, 0.5, d2 - d1);
    const dent = fbm(u * 5, v * 5, 3, 16, 5);
    const scratch = smoothstep(0.86, 0.97, valueNoise(u * 5 + v * 3, v * 96, 79, 0)) * smoothstep(0, 0.05, Math.min(v, 1 - v)) * smoothstep(0, 0.05, Math.min(u, 1 - u));
    const rust = smoothstep(0.63, 0.86, fbm(u * 7, v * 7, 4, 80, 7));
    return { h: dent * 0.66 + (1 - d1) * 0.1 - scratch * 0.08, rough: 0.76 + dent * 0.34 - flat * 0.06 + scratch * 0.16 + rust * 0.5, ao: 0.82 + dent * 0.18, metal: 1 - rust * 0.45, rgb: dye(grey(0.82 + flat * 0.1 + dent * 0.12 + scratch * 0.2), RUST, rust * 0.5) };
  } },
  { relief: 2.2, fn: (u, v) => { const s = valueNoise(u * 48, v * 3, 19, 0) * 0.65 + valueNoise(u * 96, v * 5, 81, 0) * 0.35; const w = smoothstep(0, 0.08, Math.min(v, 1 - v)) * smoothstep(0, 0.02, Math.min(u, 1 - u)); const k = 0.5 + (s - 0.5) * w; return { h: k, rough: 0.85 + k * 0.15, ao: 0.5 + k * 0.5, metal: 0, rgb: grey(0.72 + k * 0.5) }; } },
  // Pores over soft unevenness; oil and dryness change the shine more than the shape
  { relief: 0.16, fn: (u, v) => { const pore = smoothstep(0.62, 0.9, valueNoise(u * 34, v * 34, 23, 34)); const f = fbm(u * 7, v * 7, 3, 24, 7); return { h: f * 0.7 - pore * 0.5 + 0.4, rough: 0.9 + f * 0.1 + pore * 0.05, ao: 0.94 + f * 0.06 - pore * 0.07, metal: 0, rgb: [1 + (f - 0.5) * 0.06, 1 - (f - 0.5) * 0.05, 1 - (f - 0.5) * 0.07] }; } },
  // Scales: round-tipped leaves, each row lying over the next
  { relief: 3.4, fn: (u, v) => {
    let h = 0;
    let c: Rgb = grey(0.1);
    let metal = 0;
    let ao = 0.2;
    for (let k = 1; k >= -1; k--) {
      const row = Math.floor(v * 8) + k;
      const col = u * 8 + (((row % 2) + 2) % 2) * 0.5;
      const dx = col - Math.floor(col) - 0.5;
      const dy = v * 8 - row;
      // The tip points down the garment (towards larger v)
      const r = Math.hypot(dx, Math.max(0, dy - 0.75)) / 0.51;
      if (dy < 0 || r > 1) continue;
      const tip = smoothstep(1, 0.86, r);
      const rim = tip * smoothstep(0.62, 0.86, r) * smoothstep(0.55, 1, dy);
      h = 0.25 + dy * 0.4 + Math.cos(dx * Math.PI) * 0.16;
      const own = valueNoise(Math.floor(col) % 8, ((row % 8) + 8) % 8, 82, 8);
      c = dye(grey(0.18), dye(grey(0.78 + own * 0.2 + rim * 0.4), RUST, own > 0.8 ? 0.3 : 0), tip);
      metal = tip;
      ao = 0.3 + tip * smoothstep(0.1, 0.6, dy) * 0.7;
    }
    return { h, rough: 0.92, ao, metal, rgb: c };
  } },
  // Brigandine: cloth faced coat with the rivets of the hidden plates showing in triplets
  { relief: 2.6, fn: (u, v) => {
    const fx = (u * 4) % 1;
    const fy = (v * 4) % 1;
    const swell = Math.pow(Math.sin(fy * Math.PI), 0.5) * Math.pow(Math.sin(fx * Math.PI), 0.3);
    let r = 9;
    [[0.32, 0.2], [0.68, 0.2], [0.5, 0.36]].forEach(([x, y]) => { r = Math.min(r, Math.hypot(fx - x, fy - y)); });
    const dome = smoothstep(0.075, 0.05, r);
    const ring = smoothstep(0.13, 0.075, r) * (1 - dome);
    const nap = fbm(u * 40, v * 40, 2, 83, 40);
    const t = 0.72 + swell * 0.2 + (nap - 0.5) * 0.24 - ring * 0.34;
    return { h: swell * 0.42 + dome * (0.55 - r * 3) + nap * 0.06, rough: dome ? 0.45 : 0.98, ao: 0.5 + swell * 0.5 - ring * 0.3, metal: dome, rgb: dye(grey(t), [1.05, 0.98, 0.84], dome) };
  } },
  // Padded linen: tall tubes, stitches biting into the seam between them
  { relief: 3.6, fn: (u, v) => {
    const fx = (u * 6) % 1;
    const tube = Math.pow(Math.sin(fx * Math.PI), 0.55);
    const seam = smoothstep(0.1, 0.03, Math.min(fx, 1 - fx));
    const stitch = seam * smoothstep(0.35, 0.2, Math.abs(((v * 24) % 1) - 0.5));
    const pucker = Math.sin(v * 24 * Math.PI * 2) * 0.05 * (1 - tube);
    const weave = valueNoise(u * 90, v * 90, 84, 90);
    const soil = fbm(u * 4, v * 4, 3, 85, 4);
    const t = 0.62 + tube * 0.36 + (weave - 0.5) * 0.14 - smoothstep(0.55, 0.8, soil) * 0.18;
    return { h: tube * 0.8 + pucker + weave * 0.05, rough: 0.96, ao: 0.42 + tube * 0.58, metal: 0, rgb: dye(dye(grey(t), GRIME, seam * 0.4), [1.15, 1.08, 0.92], stitch * 0.7) };
  } },
  // Checked plaid: dark and light bands crossing in a twill, a thin bright line through each
  { relief: 1.9, fn: (u, v) => {
    const band = (x: number): number => { const f = (x * 2) % 1; return f < 0.3 ? 0 : f < 0.38 ? 1 : f < 0.62 ? 2 : f < 0.7 ? 1 : 3; };
    const tone: Rgb[] = [[0.42, 0.44, 0.42], [0.92, 0.9, 0.82], [1.02, 1, 0.98], [0.66, 0.68, 0.6]];
    const s = 48;
    const twill = (Math.floor(u * s) + Math.floor(v * s)) % 4 < 2;
    const line = (x: number): number => smoothstep(0.014, 0.006, Math.abs(((x * 2 + 0.15) % 1) - 0.5));
    const c = twill ? dye(tone[band(u)], [1.42, 1.22, 0.7], line(u)) : dye(tone[band(v)], [1.42, 1.22, 0.7], line(v));
    const a = Math.abs(Math.sin((twill ? v : u) * s * Math.PI));
    const fold = fbm(u * 4, v * 4, 3, 86, 4);
    return { h: a * 0.3 + fold * 0.6, rough: 0.96, ao: 0.76 + a * 0.2, metal: 0, rgb: dye(grey(0), c, 0.86 + a * 0.12 + (fold - 0.5) * 0.12) };
  } },
  // Fur: locks that part, pale at the tip and dark at the root
  { relief: 3, fn: (u, v) => {
    const lean = Math.sin(v * Math.PI * 2) * 0.03 + (fbm(u * 6, v * 6, 2, 87, 6) - 0.5) * 0.16;
    const lock = valueNoise((u + lean) * 22, v * 5, 88, 0);
    const hair = valueNoise((u + lean) * 90, v * 9, 89, 0);
    const w = smoothstep(0, 0.06, Math.min(v, 1 - v)) * smoothstep(0, 0.05, Math.min(u, 1 - u));
    const k = 0.5 + (lock * 0.6 + hair * 0.4 - 0.5) * w;
    return { h: k, rough: 1, ao: 0.36 + k * 0.64, metal: 0, rgb: dye([0.44, 0.4, 0.36], [1.32, 1.24, 1.12], k) };
  } },
  // Boards: four to a tile, dark gaps, nails near the joints
  { relief: 2.8, fn: (u, v) => {
    const n = Math.floor(u * 4);
    const fx = (u * 4) % 1;
    const gap = smoothstep(0.012, 0.05, Math.min(fx, 1 - fx));
    const warp = (fbm(u * 6, v * 3, 2, 90 + n, 0) - 0.5) * 0.3 * smoothstep(0, 0.1, Math.min(v, 1 - v));
    const grain = valueNoise((fx + warp) * 12 + n * 40, v * 3, 91, 0) * 0.6 + valueNoise((fx + warp) * 30 + n * 90, v * 5, 92, 0) * 0.4;
    const w = smoothstep(0, 0.05, Math.min(v, 1 - v));
    const k = 0.5 + (grain - 0.5) * w;
    const chip = smoothstep(0.78, 0.92, fbm(u * 9, v * 9, 3, 93, 9));
    const own = 0.86 + valueNoise(n, 0, 94, 4) * 0.22;
    return { h: gap * (0.6 + k * 0.3) - chip * 0.2, rough: 0.84 + k * 0.16, ao: 0.3 + gap * (0.5 + k * 0.2), metal: 0, rgb: dye([0.3, 0.26, 0.22], dye([0.7 * own, 0.65 * own, 0.6 * own], [1.12 * own, 1.08 * own, 1.02 * own], k), gap * (1 - chip * 0.25)) };
  } },
  // Chased metal: running scroll between two beaded lines, blackened in the cut
  { relief: 2.6, fn: (u, v) => {
    const y = (v * 2) % 1;
    const wave = Math.abs(y - 0.5 - Math.sin(u * Math.PI * 8) * 0.17);
    const curl = Math.abs(Math.hypot(((u * 8 + 0.5) % 1) - 0.5, (y - 0.5 + Math.cos(Math.floor(u * 8 + 0.5) * Math.PI) * 0.12) * 1.5) - 0.17);
    const raised = Math.max(smoothstep(0.055, 0.025, wave), smoothstep(0.055, 0.03, curl), smoothstep(0.05, 0.03, Math.min(Math.abs(y - 0.06), Math.abs(y - 0.94))));
    const wear = fbm(u * 6, v * 6, 3, 95, 6);
    return { h: raised * 0.7 + wear * 0.2, rough: 1.05 - raised * 0.35 + wear * 0.15, ao: 0.5 + raised * 0.5, metal: 1, rgb: grey(0.5 + raised * 0.62 + (wear - 0.5) * 0.18) };
  } },
];

const baked = new Map<number, { detail: Uint8Array; albedo: Uint8Array }>();

/** Paints all layers at `size`; each size is painted once and shared by every renderer. */
function characterPixels(size: number): { detail: Uint8Array; albedo: Uint8Array } {
  const known = baked.get(size);
  if (known) return known;
  const n = size * size;
  const detail = new Uint8Array(n * 4 * STUFFS.length);
  const albedo = new Uint8Array(n * 4 * STUFFS.length);
  const H = new Float32Array(n);
  const byte = (v: number): number => Math.round(clamp01(v) * 255);
  STUFFS.forEach(({ fn, relief }, l) => {
    const base = l * n * 4;
    for (let i = 0; i < n; i++) {
      const t = fn((i % size) / size, Math.floor(i / size) / size);
      const o = base + i * 4;
      H[i] = t.h;
      detail[o + 2] = byte(t.rough / 1.3);
      detail[o + 3] = byte(t.ao);
      for (let k = 0; k < 3; k++) albedo[o + k] = byte(t.rgb[k] / ALBEDO_GAIN);
      albedo[o + 3] = byte(t.metal);
    }
    // Sobel over the wrapped height field; slopes are per 128 texels so any size looks alike
    const k = (relief * size) / 128 / 4;
    const at = (x: number, y: number): number => H[((y + size) % size) * size + ((x + size) % size)];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const nx = (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1) - at(x + 1, y - 1) - 2 * at(x + 1, y) - at(x + 1, y + 1)) * k;
      const ny = (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1) - at(x - 1, y + 1) - 2 * at(x, y + 1) - at(x + 1, y + 1)) * k;
      const inv = 1 / Math.hypot(nx, ny, 1);
      const o = base + (y * size + x) * 4;
      detail[o] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      detail[o + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
    }
  });
  const px = { detail, albedo };
  baked.set(size, px);
  return px;
}

/** The largest set already painted, so a second renderer never paints its own. */
export const bakedSize = (): 128 | 256 => (baked.has(256) || !baked.has(128) ? 256 : 128);

export function createCharacterSurfaces(maxAniso: number, size: 128 | 256): CharacterSurfaces {
  const px = characterPixels(size);
  const aniso = Math.min(4, maxAniso);
  const make = (d: Uint8Array): THREE.DataArrayTexture => finishArray(new THREE.DataArrayTexture(d as Uint8Array<ArrayBuffer>, size, size, STUFFS.length), aniso);
  return { detail: make(px.detail), albedo: make(px.albedo) };
}

/** Layer index of every terrain material. */
export const GROUND = { grass: 0, dirt: 1, rock: 2, moss: 3, sand: 4, snow: 5 } as const;

const tone = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

export interface TerrainArrays {
  /** rgb = sRGB albedo, a = relief height for height blending. */
  albedo: THREE.DataArrayTexture;
  /** rg = normal, b = roughness, a = ambient occlusion. */
  detail: THREE.DataArrayTexture;
}

export function createTerrainArrays(maxAniso: number): TerrainArrays {
  const size = 256;
  const grass: SurfaceFn = (u, v) => {
    const a = fbm(u * 10, v * 10, 4, 21, 10);
    // Tufts without a grain of their own: a one-way weave looks like motion blur from above
    const tuft = fbm(u * 34, v * 34, 3, 22, 34);
    const fleck = valueNoise(u * 96, v * 96, 23, 96);
    const t = clamp01((a - 0.5) * 0.7 + (tuft - 0.5) * 1.15 + (fleck - 0.5) * 0.4 + 0.5);
    return { h: t, rough: 0.9 + a * 0.1, ao: 0.55 + t * 0.45, rgb: tone(tone([0.24, 0.27, 0.13], [0.47, 0.49, 0.25], t), [0.58, 0.52, 0.31], smoothstep(0.62, 0.9, fleck) * 0.28) };
  };
  const dirt: SurfaceFn = (u, v) => {
    const a = fbm(u * 7, v * 7, 5, 31, 7);
    const p = smoothstep(0.8, 0.94, valueNoise(u * 38, v * 38, 33, 38));
    return { h: a * 0.75 + p * 0.22, rough: 0.94 - p * 0.12, ao: 0.66 + a * 0.34, rgb: tone(tone([0.36, 0.26, 0.16], [0.6, 0.47, 0.31], a), [0.6, 0.55, 0.46], p * 0.4) };
  };
  const rock: SurfaceFn = (u, v) => {
    const warp = fbm(u * 4, v * 4, 3, 41, 4);
    const strata = 0.5 + 0.5 * Math.sin((v * 5 + warp * 0.55) * Math.PI * 2);
    const a = fbm(u * 8, v * 8, 5, 42, 8);
    const crack = smoothstep(0.03, 0.1, Math.abs(fbm(u * 5, v * 5, 3, 43, 5) - 0.5));
    const h = clamp01((strata * 0.35 + a * 0.65) * (0.55 + 0.45 * crack));
    return { h, rough: 0.8 + a * 0.16, ao: 0.4 + crack * 0.45 + a * 0.15, rgb: tone([0.37, 0.34, 0.3], [0.69, 0.66, 0.59], h) };
  };
  const moss: SurfaceFn = (u, v) => {
    const a = fbm(u * 14, v * 14, 4, 51, 14);
    const l = smoothstep(0.58, 0.74, valueNoise(u * 20, v * 20, 53, 20));
    return { h: a * 0.8 + l * 0.2, rough: 0.95, ao: 0.55 + a * 0.45, rgb: tone(tone([0.14, 0.17, 0.08], [0.31, 0.35, 0.15], a), [0.4, 0.28, 0.15], l * 0.55) };
  };
  const sand: SurfaceFn = (u, v) => {
    const w = fbm(u * 4, v * 4, 3, 61, 4);
    const ripple = 0.5 + 0.5 * Math.sin((v * 9 + w * 1.6) * Math.PI * 2);
    const g = valueNoise(u * 90, v * 90, 62, 90);
    return { h: ripple * 0.6 + w * 0.3 + g * 0.1, rough: 0.9 + g * 0.08, ao: 0.82 + ripple * 0.18, rgb: tone([0.67, 0.53, 0.35], [0.85, 0.72, 0.51], ripple * 0.45 + w * 0.4 + g * 0.15) };
  };
  const snow: SurfaceFn = (u, v) => {
    const a = fbm(u * 5, v * 5, 4, 71, 5);
    const g = valueNoise(u * 80, v * 80, 72, 80);
    return { h: a, rough: 0.62 + g * 0.24, ao: 0.86 + a * 0.14, rgb: tone([0.75, 0.8, 0.88], [0.94, 0.95, 0.97], a * 0.8 + g * 0.2) };
  };
  const { detail, albedo } = bake(size, [
    { fn: grass, relief: 3.2 },
    { fn: dirt, relief: 3.6 },
    { fn: rock, relief: 6 },
    { fn: moss, relief: 3.4 },
    { fn: sand, relief: 2.4 },
    { fn: snow, relief: 2 },
  ]);
  const aniso = Math.min(8, maxAniso);
  const albedoTex = finishArray(new THREE.DataArrayTexture(albedo, size, size, 6), aniso);
  albedoTex.colorSpace = THREE.SRGBColorSpace;
  return { albedo: albedoTex, detail: finishArray(new THREE.DataArrayTexture(detail, size, size, 6), aniso) };
}
