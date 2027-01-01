import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Tint } from './CharacterMaterial';
import type { HumanSpec } from './CharacterGeometry';
import { bindWorldUniforms, patchMaterial } from './materials';
import { LAYER } from './SurfaceArrays';
import { patchCharacterFx } from './SurfaceFx';

/**
 * Soldiers modelled in Blender (art/blender). A kit is one small file of meshes on the game's own skeleton
 * and three pictures: colour, relief with the dye mask in its blue channel, and shade/roughness/metal.
 * Until a kit has arrived, and for everyone no kit fits, the built-in figures are used.
 */
type Group = 'kain' | 'zirah' | 'helm' | 'perisai' | 'pedang' | 'sarung' | 'kulit';
interface MeshHead { lod: 0 | 1; group: Group; n: number; t: number; pos: number; nrm: number; uv: number; idx: number; bone: number; weight: number; tone?: number }
interface Pictures { col: THREE.Texture; nor: THREE.Texture; orm: THREE.Texture }
interface Kit { meshes: Map<string, THREE.BufferGeometry>; pictures: Pictures }

const NAMES = ['valtara'] as const;
type KitName = (typeof NAMES)[number];

const kits = new Map<KitName, Kit>();
let skin: Pictures | null = null;
const waiting = new Set<() => void>();
let started = false;

/** Which kit a man wears; null when the built-in figure has to do. */
export function kitFor(s: HumanSpec): KitName | null {
  if (!skin || s.look || s.bareHead || s.female || s.helmet === 'none' || s.helmet === 'hood') return null;
  return s.culture === 'aurelia' && s.tier >= 4 && kits.has('valtara') ? 'valtara' : null;
}

/** Calls back once new kits can be worn; returns the way to stop listening. */
export function onKits(f: () => void): () => void {
  waiting.add(f);
  return () => { waiting.delete(f); };
}

/** Fetches every kit once; `size` is the edge of the pictures in pixels. */
export async function loadKits(size: 1024 | 2048, aniso: number): Promise<void> {
  if (started || typeof window === 'undefined') return;
  started = true;
  const base = `${import.meta.env.BASE_URL}kits/`;
  const picture = async (file: string, colour: boolean): Promise<THREE.Texture> => {
    const res = await fetch(`${base}${file}_${size}.webp`);
    if (!res.ok) throw new Error(`${file}: ${res.status}`);
    // Relief and masks are numbers, not colours: the browser must hand them over untouched
    const map = new THREE.Texture(await createImageBitmap(await res.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
    map.flipY = false;
    map.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    map.anisotropy = Math.min(4, aniso);
    map.needsUpdate = true;
    return map;
  };
  const set = async (who: string): Promise<Pictures> => {
    const [col, nor, orm] = await Promise.all([picture(`${who}_col`, true), picture(`${who}_nor`, false), picture(`${who}_orm`, false)]);
    return { col, nor, orm };
  };
  try {
    const bare = await set('kulit');
    for (const name of NAMES) {
      const [file, pictures] = await Promise.all([fetch(`${base}${name}.kit`).then((r) => { if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.arrayBuffer(); }), set(name)]);
      kits.set(name, { meshes: unpack(file), pictures });
    }
    skin = bare;
    [...waiting].forEach((f) => f());
  } catch (e) {
    console.warn('Kits unavailable, built-in figures stay:', e);
  }
}

function unpack(file: ArrayBuffer): Map<string, THREE.BufferGeometry> {
  const view = new DataView(file);
  if (view.getUint32(0, false) !== 0x534b4954) throw new Error('not a kit');
  const size = view.getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 8, size))) as { meshes: MeshHead[] };
  const at = 8 + size;
  const out = new Map<string, THREE.BufferGeometry>();
  head.meshes.forEach((m) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(new Int16Array(file, at + m.pos, m.n * 3), (v) => v / 16000), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(new Int8Array(file, at + m.nrm, m.n * 3), (v) => v / 127), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(new Uint16Array(file, at + m.uv, m.n * 2), (v) => v / 65535), 2));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(file, at + m.bone, m.n * 4), 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(Float32Array.from(new Uint8Array(file, at + m.weight, m.n * 4), (v) => v / 255), 4));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(file, at + m.idx, m.t), 1));
    if (m.tone !== undefined) {
      // Colour, dye, roughness, metal per corner, in the form the shared character shader reads
      const tone = new Uint8Array(file, at + m.tone, m.n * 6);
      const col = new Float32Array(m.n * 3);
      const surf = new Float32Array(m.n * 4);
      for (let i = 0; i < m.n; i++) {
        for (let k = 0; k < 3; k++) col[i * 3 + k] = tone[i * 6 + k] / 255;
        surf.set([tone[i * 6 + 4] / 255, tone[i * 6 + 5] / 255, m.group === 'kulit' ? 0.12 : tone[i * 6 + 3] > 128 ? 1 : 0, LAYER.plain], i * 4);
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setAttribute('aSurf', new THREE.BufferAttribute(surf, 4));
      g.setAttribute('aWave', new THREE.BufferAttribute(new Float32Array(m.n), 1));
    }
    out.set(`${m.lod}${m.group}`, g);
  });
  return out;
}

const ORDER = ['position', 'normal', 'uv', 'color', 'aSurf', 'aWave', 'skinIndex', 'skinWeight'];

/** The clothed figure for one man: what he carries decides which pieces are in it. */
export function kitGeometry(name: KitName, s: HumanSpec, lod: 0 | 1, held: THREE.BufferGeometry | null): THREE.BufferGeometry {
  const { meshes } = kits.get(name)!;
  const sword = s.weapon === 'sword_1h';
  const parts: Group[] = ['zirah', 'kain', 'helm'];
  if (s.shield && !s.bareShield) parts.push('perisai');
  if (sword) parts.push('sarung');
  if (sword && !s.bareWeapon) parts.push('pedang');
  if (lod) parts.push('kulit');
  const list = parts.map((p) => meshes.get(`${lod}${p}`)!);
  if (lod && held) {
    held.clearGroups();
    Object.keys(held.attributes).forEach((k) => { if (!ORDER.includes(k)) held.deleteAttribute(k); });
    list.push(held);
  }
  const g = mergeGeometries(list, false)!;
  held?.dispose();
  g.computeBoundingSphere();
  return g;
}

/** Head, neck and hands. */
export const kitSkin = (name: KitName): THREE.BufferGeometry => kits.get(name)!.meshes.get('0kulit')!.clone();

/** One shader for kits and bare skin; `uCloth` colours only what the dye mask allows. */
export function createKitMaterial(name: KitName | 'kulit', tint: Tint): THREE.MeshStandardMaterial {
  const p = name === 'kulit' ? skin! : kits.get(name)!.pictures;
  const bare = name === 'kulit';
  const mat = new THREE.MeshStandardMaterial({ map: p.col, normalMap: p.nor, roughnessMap: p.orm, side: bare ? THREE.FrontSide : THREE.DoubleSide, roughness: 1, metalness: 1 });
  const uCloth = { value: new THREE.Color(tint.cloth) };
  return patchMaterial(mat, `kit-${bare ? 'skin' : 'wear'}`, (shader) => {
    bindWorldUniforms(shader);
    shader.uniforms.uCloth = uCloth;
    patchCharacterFx(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uCloth;\nvec4 vSurf;\nvec3 kRelief, kOrm;')
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        kRelief = texture2D(normalMap, vNormalMapUv).xyz;
        kOrm = texture2D(roughnessMap, vRoughnessMapUv).xyz;
        vSurf = vec4(kOrm.y, kOrm.z, ${bare ? '0.12' : 'kRelief.z'}, 0.0);
        ${bare ? '' : `{
          vec3 dye = mix(uCloth, vec3(dot(uCloth, vec3(0.3, 0.55, 0.15))) * vec3(1.06, 1.0, 0.92), 0.2);
          diffuseColor.rgb *= mix(vec3(1.0), dye * 1.7, kRelief.z);
        }`}
        diffuseColor.rgb *= mix(1.0, kOrm.x, 0.75);`
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(kOrm.y, 0.08, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = kOrm.z;')
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        {
          vec2 dn = kRelief.xy * 2.0 - 1.0;
          normal = normalize(tbn * vec3(dn, sqrt(max(0.04, 1.0 - dot(dn, dn)))));
        }`
      );
  });
}
