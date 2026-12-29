import * as THREE from 'three';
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
