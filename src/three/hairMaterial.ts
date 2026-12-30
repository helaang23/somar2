import * as THREE from 'three';
import { patchMaterial } from '../game/materials';
import { rng } from './faceDna';

const SIZE = 512;
const STRIPS = 4;

/**
 * Paints four strips of hair, roots at v = 0 and tips at v = 1: the opaque scalp cap with a frayed
 * edge, a full lock, a loose lock, and single baby hairs. Colour is a grey tone multiplied by the
 * hair colour. The tone is painted right across the gaps, so mipmaps never pull in a dark rim. It
 * is uploaded as raw pixels because a canvas forgets the colour of anything fully transparent.
 */
function paintStrands(): THREE.DataTexture {
  const layer = (fill: string): CanvasRenderingContext2D => {
    const c = document.createElement('canvas');
    c.width = c.height = SIZE;
    const x = c.getContext('2d', { willReadFrequently: true })!;
    x.fillStyle = fill;
    x.fillRect(0, 0, SIZE, SIZE);
    x.lineCap = 'round';
    return x;
  };
  const tone = layer('#777');
  const mask = layer('#000');
  const r = rng(7741);
  const W = SIZE / STRIPS;
  /** Darker at the root, a soft band of light past the middle, a little lighter at the tip. */
  const shade = (v: number, own: number): number => (0.5 + 0.24 * Math.min(1, v * 2.2) + 0.13 * Math.exp(-Math.pow((v - 0.55) / 0.2, 2)) + 0.08 * v) * own;
  const strand = (strip: number, x0: number, x1: number, v0: number, v1: number, w: number, own: number, solid: boolean): void => {
    const bend = (r() - 0.5) * 9;
    const kink = r() * 6.28;
    const N = 16;
    const lo = strip * W;
    const spot = (t: number): [number, number] => [lo + x0 + (x1 - x0) * t * t + Math.sin(t * Math.PI) * bend + Math.sin(t * 7 + kink) * 1.1, (v0 + (v1 - v0) * t) * SIZE];
    [tone, mask].forEach((g) => { g.save(); g.beginPath(); g.rect(lo, 0, W, SIZE); g.clip(); });
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N;
      const [ax, ay] = spot(i / N);
      const [bx, by] = spot((i + 1) / N);
      const c = Math.round(Math.min(1, shade(v0 + (v1 - v0) * t, own)) * 255);
      // Thin at the root, full in the middle, drawn out to a point
      const k = Math.min(1, 0.45 + t * 3) * Math.pow(1 - t, 0.55);
      const line = (g: CanvasRenderingContext2D, color: string, width: number): void => { g.strokeStyle = color; g.lineWidth = Math.max(0.5, width); g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); };
      line(tone, `rgb(${c},${c},${c})`, w * k + (solid ? 0 : 0.8));
      if (solid) line(mask, '#fff', w * k);
    }
    [tone, mask].forEach((g) => g.restore());
  };
  for (let s = 0; s < STRIPS; s++) {
    for (let i = 0; i < 150; i++) { const x = r() * W; strand(s, x, x + (r() - 0.5) * 10, -0.05, 1.2, 4, 0.66 + r() * 0.5, false); }
  }
  // Cap: closed down to its lower edge, which breaks into short hairs
  mask.fillStyle = '#fff';
  mask.fillRect(0, 0, W, SIZE * 0.86);
  for (let i = 0; i < 170; i++) { const x = r() * W; strand(0, x, x + (r() - 0.5) * 14, r() * 0.7, 0.87 + r() * 0.13, 2.4, 0.7 + r() * 0.5, true); }
  // Locks: many hairs drawn together towards uneven, parted tips
  const lock = (strip: number, n: number, tufts: number, w: number, spread: number): void => {
    const ends = Array.from({ length: tufts }, (_, k) => ({ x: W * (0.5 + ((k + 0.5) / tufts - 0.5) * spread + (r() - 0.5) * 0.08), v: 0.78 + r() * 0.2 }));
    for (let i = 0; i < n; i++) {
      const x = W * (0.09 + 0.82 * ((i * 0.618) % 1));
      const k = Math.min(tufts - 1, Math.max(0, Math.floor((x / W) * tufts + (r() - 0.5) * 0.9)));
      const e = ends[k];
      const stray = r() > 0.88 ? 14 : 5;
      strand(strip, x, Math.min(W - 5, Math.max(5, e.x + (r() - 0.5) * stray)), Math.pow(r(), 2.2) * 0.3, e.v * (0.72 + r() * 0.29), w * (0.6 + r() * 0.8), 0.68 + r() * 0.52, true);
    }
  };
  lock(1, 210, 4, 3.4, 0.7);
  lock(2, 92, 5, 2.7, 0.84);
  for (let i = 0; i < 11; i++) { const x = W * (0.06 + ((i + r() * 0.9) / 11) * 0.88); strand(3, x, Math.min(W - 4, Math.max(4, x + (r() - 0.5) * 40)), r() * 0.35, 0.45 + r() * 0.54, 2.6 + r() * 1.6, 0.85 + r() * 0.3, true); }

  const a = tone.getImageData(0, 0, SIZE, SIZE).data;
  const m = mask.getImageData(0, 0, SIZE, SIZE).data;
  const px = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < px.length; i += 4) {
    px[i] = a[i]; px[i + 1] = a[i + 1]; px[i + 2] = a[i + 2]; px[i + 3] = m[i];
  }
  const tex = new THREE.DataTexture(px, SIZE, SIZE, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * One material for every head of hair; the colour is in the vertices. Cut out rather than blended,
 * so it writes depth and never needs sorting. Light runs along the strands (Kajiya-Kay): a narrow
 * band the colour of the light and a wider one in the colour of the hair, both curving with the head.
 */
export function createHairMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ map: paintStrands(), vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.42, transparent: false, depthWrite: true, roughness: 0.68, metalness: 0 });
  return patchMaterial(mat, 'hair', (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aAlong;\nvarying vec3 vAlong;')
      .replace(
        '#include <skinnormal_vertex>',
        /* glsl */ `#include <skinnormal_vertex>
        vec3 hairWay = aAlong;
        #ifdef USE_SKINNING
          hairWay = (skinMatrix * vec4(hairWay, 0.0)).xyz;
        #endif
        vAlong = normalMatrix * hairWay;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAlong;\nfloat hairTone;')
      .replace(
        '#include <map_fragment>',
        /* glsl */ `#include <map_fragment>
        {
          // Small mips average the gaps away; give the strands back their weight with distance
          vec2 px = vMapUv * ${SIZE}.0;
          float mip = max(0.0, 0.5 * log2(max(dot(dFdx(px), dFdx(px)), dot(dFdy(px), dFdy(px)))));
          diffuseColor.a *= 1.0 + mip * 0.22;
          hairTone = sampledDiffuseColor.r;
        }`
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.72, 0.56, hairTone);')
      // Both faces of a card are the same hair: keep the rounded normal instead of flipping it
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);\nnonPerturbedNormal = normal;')
      .replace(
        '#include <lights_physical_pars_fragment>',
        /* glsl */ `#include <lights_physical_pars_fragment>
        float hairBand(vec3 way, vec3 h, float tight) {
          float d = dot(way, h);
          return smoothstep(-1.0, 0.0, d) * pow(max(0.0, 1.0 - d * d), tight * 0.5);
        }
        void RE_Direct_Hair(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
          vec3 before = reflectedLight.directSpecular;
          RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
          // The round highlight of a smooth ball makes hair look like clay; the strands bring their own
          reflectedLight.directSpecular = mix(before, reflectedLight.directSpecular, 0.35);
          vec3 way = normalize(vAlong);
          vec3 h = normalize(directLight.direction + geometryViewDir);
          float facing = smoothstep(-0.1, 0.55, dot(geometryNormal, directLight.direction));
          // Strands sit at slightly different angles, which breaks the band into fine threads
          float jitter = (hairTone - 0.45) * 0.4;
          float narrow = hairBand(normalize(way + geometryNormal * (0.1 + jitter)), h, 90.0);
          float broad = hairBand(normalize(way + geometryNormal * (jitter - 0.16)), h, 16.0);
          reflectedLight.directSpecular += directLight.color * facing * (vec3(0.028) * narrow + (material.diffuseColor * 0.15 + 0.0015) * broad) * (0.35 + hairTone);
        }
        #undef RE_Direct
        #define RE_Direct RE_Direct_Hair`
      );
  });
}
