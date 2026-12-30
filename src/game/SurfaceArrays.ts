import * as THREE from 'three';
import { clamp01, fbm, smoothstep, valueNoise } from './noise';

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
export const LAYER = { plain: 0, weave: 1, mail: 2, lamellar: 3, leather: 4, wood: 5, steel: 6, hair: 7, skin: 8 } as const;

/** rg = normal, b = roughness multiplier, a = cavity. */
export function createCharacterSurfaceArray(maxAniso: number): THREE.DataArrayTexture {
  const size = 128;
  const plain: SurfaceFn = (u, v) => {
    const f = fbm(u * 8, v * 8, 3, 3, 8);
    return { h: f * 0.4, rough: 0.86 + f * 0.14, ao: 0.93 + f * 0.07 };
  };
  const weave: SurfaceFn = (u, v) => {
    const s = 24;
    const over = (Math.floor(u * s) + Math.floor(v * s)) % 2 === 0;
    const a = Math.abs(Math.sin((over ? u : v) * s * Math.PI));
    const fold = fbm(u * 4, v * 4, 3, 5, 4);
    return { h: a * 0.35 + fold * 0.6, rough: 0.92 + a * 0.08, ao: 0.78 + a * 0.14 + fold * 0.08 };
  };
  const mail: SurfaceFn = (u, v) => {
    const s = 8;
    let best = 0;
    for (let k = 0; k < 2; k++) {
      const row = Math.floor(v * s * 1.5 + k);
      const cx = u * s + (row % 2) * 0.5;
      const dx = cx - Math.floor(cx) - 0.5;
      const dy = v * s * 1.5 + k - row - 0.5 - k + (k ? 0.5 : 0);
      const r = Math.hypot(dx, dy * 0.8);
      best = Math.max(best, 1 - smoothstep(0.05, 0.17, Math.abs(r - 0.34)));
    }
    return { h: best, rough: 1.1 - best * 0.35, ao: 0.34 + best * 0.66 };
  };
  const lamellar: SurfaceFn = (u, v) => {
    const cols = 6;
    const rows = 4;
    const row = Math.floor(v * rows);
    const fx = (u * cols + (row % 2) * 0.5) % 1;
    const fy = (v * rows) % 1;
    const edge = Math.min(smoothstep(0, 0.1, fx), smoothstep(0, 0.1, 1 - fx), smoothstep(0, 0.08, fy));
    const lace = smoothstep(0.12, 0.07, Math.hypot(fx - 0.5, (fy - 0.78) * 1.4));
    return { h: edge * (0.45 + 0.5 * fy) + lace * 0.2, rough: 0.85 + (1 - edge) * 0.15 + lace * 0.2, ao: 0.3 + edge * 0.7 - lace * 0.3 };
  };
  const leather: SurfaceFn = (u, v) => {
    const g = fbm(u * 24, v * 24, 2, 9, 24);
    const c = fbm(u * 6, v * 6, 3, 11, 6);
    return { h: g * 0.5 + c * 0.5, rough: 0.82 + g * 0.18, ao: 0.74 + c * 0.26 };
  };
  const wood: SurfaceFn = (u, v) => {
    const g = fbm(u * 26, v * 3, 3, 13, 0) * 0.5 + 0.5 * valueNoise(u * 32, v * 4, 14, 0);
    const w = smoothstep(0, 0.06, u) * smoothstep(0, 0.06, 1 - u);
    return { h: g * w, rough: 0.84 + g * 0.16, ao: 0.62 + g * 0.38 };
  };
  const steel: SurfaceFn = (u, v) => {
    const brushed = valueNoise(u * 4, v * 64, 15, 0);
    const dent = fbm(u * 5, v * 5, 3, 16, 5);
    const w = smoothstep(0, 0.05, v) * smoothstep(0, 0.05, 1 - v);
    return { h: dent * 0.8 + brushed * 0.07 * w, rough: 0.72 + brushed * 0.2 + dent * 0.3, ao: 0.84 + dent * 0.16 };
  };
  const hair: SurfaceFn = (u, v) => {
    const s = valueNoise(u * 40, v * 3, 19, 0);
    return { h: s, rough: 0.85 + s * 0.15, ao: 0.55 + s * 0.45 };
  };
  const skin: SurfaceFn = (u, v) => {
    // Pores over soft unevenness; oil and dryness change the shine more than the shape
    const pore = smoothstep(0.62, 0.9, valueNoise(u * 34, v * 34, 23, 34));
    const f = fbm(u * 7, v * 7, 3, 24, 7);
    return { h: f * 0.7 - pore * 0.5 + 0.4, rough: 0.9 + f * 0.1 + pore * 0.05, ao: 0.94 + f * 0.06 - pore * 0.07 };
  };
  const { detail } = bake(size, [
    { fn: plain, relief: 1.2 },
    { fn: weave, relief: 2.2 },
    { fn: mail, relief: 2.6 },
    { fn: lamellar, relief: 3 },
    { fn: leather, relief: 2 },
    { fn: wood, relief: 1.8 },
    { fn: steel, relief: 1.6 },
    { fn: hair, relief: 1.8 },
    { fn: skin, relief: 0.2 },
  ]);
  return finishArray(new THREE.DataArrayTexture(detail, size, size, 9), Math.min(4, maxAniso));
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
    const blades = valueNoise(u * 64, v * 22, 22, 0) * smoothstep(0, 0.05, v) * smoothstep(0, 0.05, 1 - v);
    const t = clamp01(a * 0.75 + blades * 0.3);
    return { h: t, rough: 0.9 + a * 0.1, ao: 0.6 + t * 0.4, rgb: tone([0.3, 0.32, 0.15], [0.54, 0.54, 0.28], t) };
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
