import * as THREE from 'three';
import { NOISE_GLSL } from './noise';
import type { ProceduralTextureSet } from './textures';

/** Uniforms shared by reference by every wind-driven or sun-aware shader. */
export const worldUniforms = {
  uTime: { value: 0 },
  uWind: { value: 1 },
  uWindDir: { value: new THREE.Vector2(0.86, 0.51) },
  /** View-space direction towards the sun. */
  uSunView: { value: new THREE.Vector3(0, 1, 0) },
  uSunTint: { value: new THREE.Color(1, 1, 1) },
};

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];

/**
 * Adds a shader patch to a material. three.js keys compiled programs on the source text of
 * onBeforeCompile, which is identical for wrapped hooks, so each patch names itself.
 */
export function patchMaterial<T extends THREE.Material>(material: T, key: string, patch: (shader: Shader) => void): T {
  const prev = material.onBeforeCompile;
  const prevKey = (material.userData.patchKey as string | undefined) ?? '';
  const nextKey = `${prevKey}|${key}`;
  material.userData.patchKey = nextKey;
  material.onBeforeCompile = (shader, renderer) => {
    prev.call(material, shader, renderer);
    patch(shader);
  };
  material.customProgramCacheKey = () => nextKey;
  return material;
}

/** Set once at start-up on phones: things that do not shine are then lit without the parts nobody would see. */
export const lean = { on: false };

/**
 * Earth, leaves, plaster and rough stone reflect next to nothing, yet the stock lighting works out a
 * highlight for every light and two more lookups for the sky. This keeps the diffuse half only, at the
 * same brightness; what is no longer read is dropped by the shader compiler.
 */
export function matte<T extends THREE.Material>(material: T): T {
  if (!lean.on) return material;
  const args = 'const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight';
  return patchMaterial(material, 'matte', (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_pars_fragment>', /* glsl */ `#include <lights_physical_pars_fragment>
      void matteDirect(const in IncidentLight directLight, ${args}) { reflectedLight.directDiffuse += saturate(dot(geometryNormal, directLight.direction)) * directLight.color * BRDF_Lambert(material.diffuseContribution); }
      void matteSky(const in vec3 irradiance, ${args}) { reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert(material.diffuseContribution); }
      void matteGloss(const in vec3 radiance, const in vec3 clearcoatRadiance, ${args}) {}
      #undef RE_Direct
      #undef RE_IndirectDiffuse
      #undef RE_IndirectSpecular
      #define RE_Direct matteDirect
      #define RE_IndirectDiffuse matteSky
      #define RE_IndirectSpecular matteGloss`);
  });
}

/** Foliage and cloth are lit the same from both sides, so undo the back-face normal flip. */
export const KEEP_NORMAL = /* glsl */ `
  #include <normal_fragment_begin>
  normal = normalize(vNormal);
`;

/** Light leaking through thin leaves and cloth when looking towards the sun. */
export const TRANSLUCENCY = /* glsl */ `
  {
    float back = pow(saturate(dot(-normalize(vViewPosition), uSunView)), 3.0);
    float lit = saturate(dot(reflectedLight.directDiffuse, vec3(0.6)) * 2.2);
    outgoingLight += diffuseColor.rgb * uSunTint * back * (0.18 + lit) * TRANSLUCENT_GAIN;
  }
  #include <opaque_fragment>
`;

export function bindWorldUniforms(shader: Shader): void {
  shader.uniforms.uTime = worldUniforms.uTime;
  shader.uniforms.uWind = worldUniforms.uWind;
  shader.uniforms.uWindDir = worldUniforms.uWindDir;
  shader.uniforms.uSunView = worldUniforms.uSunView;
  shader.uniforms.uSunTint = worldUniforms.uSunTint;
}

export interface StructureMaterials {
  stone: THREE.MeshStandardMaterial;
  sandstone: THREE.MeshStandardMaterial;
  oak: THREE.MeshStandardMaterial;
  darkOak: THREE.MeshStandardMaterial;
  leather: THREE.MeshStandardMaterial;
  steel: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  roof: (color: THREE.ColorRepresentation) => THREE.MeshStandardMaterial;
}

/** PBR building materials. `worldUV` tells mergeStatic() to box-project them at that density. */
export function createStructureMaterials(tex: ProceduralTextureSet): StructureMaterials {
  const make = (p: THREE.MeshStandardMaterialParameters, worldUV: number): THREE.MeshStandardMaterial => {
    const m = new THREE.MeshStandardMaterial(p);
    m.userData.worldUV = worldUV;
    return m;
  };
  const ns = (v: number): THREE.Vector2 => new THREE.Vector2(v, v);
  return {
    stone: make({ map: tex.stoneMap, normalMap: tex.stoneNormal, normalScale: ns(1.1), roughnessMap: tex.stoneRough, roughness: 1, metalness: 0 }, 0.2),
    sandstone: make({ map: tex.sandstoneMap, normalMap: tex.stoneNormal, normalScale: ns(0.8), roughnessMap: tex.stoneRough, roughness: 1, metalness: 0, color: 0xffe9c4 }, 0.2),
    oak: make({ map: tex.oakMap, normalMap: tex.oakNormal, normalScale: ns(0.9), roughnessMap: tex.oakRough, roughness: 1, metalness: 0, color: 0xd8c4a8 }, 0.24),
    darkOak: make({ map: tex.oakMap, normalMap: tex.oakNormal, normalScale: ns(0.9), roughnessMap: tex.oakRough, roughness: 1, metalness: 0, color: 0x8a6e54 }, 0.24),
    leather: make({ map: tex.leatherMap, normalMap: tex.leatherNormal, roughnessMap: tex.leatherRough, roughness: 1, metalness: 0 }, 0.6),
    steel: make({ map: tex.steelMap, normalMap: tex.steelNormal, normalScale: ns(0.5), roughnessMap: tex.steelRough, roughness: 0.36, metalness: 0.92, color: 0xd2d8de }, 0.8),
    brass: make({ map: tex.brassMap, roughnessMap: tex.steelRough, roughness: 0.38, metalness: 0.9, color: 0xe2ba64 }, 0.8),
    roof: (color) => make({ map: tex.roofMap, normalMap: tex.roofNormal, normalScale: ns(1), roughnessMap: tex.roofRough, roughness: 1, metalness: 0, color }, 0.55),
  };
}

/**
 * Banner / sail cloth with travelling waves. `anchor` is the UV edge fixed to the pole or yard;
 * displacement and its analytic slope grow away from it.
 */
export function createClothMaterial(
  opts: { map?: THREE.Texture; color?: THREE.ColorRepresentation; anchor: 'left' | 'top'; amplitude: number; physical?: boolean }
): THREE.MeshStandardMaterial {
  const params = { map: opts.map ?? null, color: opts.color ?? 0xffffff, roughness: 0.9, metalness: 0, side: THREE.DoubleSide };
  const mat = opts.physical
    ? new THREE.MeshPhysicalMaterial({ ...params, sheen: 0.35, sheenRoughness: 0.8, sheenColor: new THREE.Color(0xfff0dc) })
    : new THREE.MeshStandardMaterial(params);
  const free = opts.anchor === 'left' ? 'uv.x' : '1.0 - uv.y';
  return patchMaterial(mat, `cloth-${opts.anchor}-${opts.amplitude}`, (shader) => {
    bindWorldUniforms(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime, uWind;')
      .replace(
        '#include <beginnormal_vertex>',
        /* glsl */ `
        float cw = ${free};
        vec3 cOrigin = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float cPh = uTime * (2.6 + uWind * 1.4) + cOrigin.x * 0.7 + cOrigin.z * 0.5;
        float cAmp = ${opts.amplitude.toFixed(3)} * (0.35 + 0.65 * uWind) * cw;
        float cA = cw * 7.0 - cPh, cB = cw * 13.0 + uv.y * 3.0 - cPh * 1.7;
        float cWave = sin(cA) * cAmp + sin(cB) * cAmp * 0.35;
        float cSlope = cos(cA) * cAmp * 7.0 + cos(cB) * cAmp * 4.5;
        vec3 objectNormal = normalize(vec3(${opts.anchor === 'left' ? '-cSlope, 0.0' : '0.0, cSlope'}, 1.0));
        `
      )
      .replace('#include <begin_vertex>', 'vec3 transformed = position;\ntransformed.z += cWave;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uSunView, uSunTint;\n#define TRANSLUCENT_GAIN 0.35')
      .replace('#include <opaque_fragment>', TRANSLUCENCY);
  });
}

/**
 * Street paving. Each stone's own tone drifts with its place in the world, so the sheet never shows
 * its repeat; earth fills the joints first and then buries whole stones where `aWear` asks for it.
 */
export function createPavingMaterial(tex: ProceduralTextureSet): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ map: tex.paveMap, normalMap: tex.paveNormal, normalScale: new THREE.Vector2(0.9, 0.9), roughnessMap: tex.paveMask, roughness: 1, metalness: 0, vertexColors: true });
  return patchMaterial(matte(mat), 'paving', (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aWear;\nvarying vec2 vWear, vPave;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWear = aWear;\nvPave = (modelMatrix * vec4(position, 1.0)).xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vWear, vPave;\nfloat paveEarth;\n${NOISE_GLSL}`)
      .replace(
        '#include <map_fragment>',
        /* glsl */ `#include <map_fragment>
        {
          vec4 mask = texture2D(roughnessMap, vRoughnessMapUv);
          float tone = nValue(vPave * 0.55 + mask.b * 23.0), hue = nValue(vPave * 0.31 + mask.b * 41.0 + 7.0);
          float drift = nValue(vPave * 1.9) * 0.6 + nValue(vPave * 6.3) * 0.4;
          diffuseColor.rgb *= 0.6 + tone * 0.72;
          diffuseColor.rgb *= mix(vec3(0.93, 0.98, 1.07), vec3(1.1, 1.0, 0.86), hue);
          paveEarth = smoothstep(-0.12, 0.2, vWear.x * 1.3 + (drift - 0.5) * 0.8 - 0.1 - mask.r * 0.62);
          float moss = smoothstep(0.0, 0.3, vWear.y * 0.95 + (drift - 0.5) * 0.9 - mask.r * 0.78);
          vec3 earth = vec3(0.17, 0.125, 0.08) * (0.7 + drift * 0.6);
          diffuseColor.rgb = mix(diffuseColor.rgb, earth, paveEarth * 0.9);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.105, 0.045) * (0.7 + drift * 0.8), moss * 0.6);
          paveEarth = max(paveEarth, moss);
        }`
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 1.0, paveEarth);');
  });
}
