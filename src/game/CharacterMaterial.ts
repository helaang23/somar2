import * as THREE from 'three';
import { bindWorldUniforms, patchMaterial } from './materials';
import { patchCharacterFx } from './SurfaceFx';

export interface Tint {
  cloth: THREE.ColorRepresentation;
  trim: THREE.ColorRepresentation;
}

/**
 * One shader for every character surface. Colour, roughness, metalness and pattern come from
 * vertex data; the faction tint is multiplied in only where the vertex tint mask allows it, so
 * skin, hair and bare steel can never take a team colour.
 */
export function createCharacterMaterial(surfaces: THREE.Texture, tint: Tint, slot: 'all' | 'body' | 'cloth' | 'metal'): THREE.MeshStandardMaterial {
  const base = { vertexColors: true, side: THREE.DoubleSide, roughness: 1, metalness: 1 };
  let mat: THREE.MeshStandardMaterial;
  if (slot === 'cloth') mat = new THREE.MeshPhysicalMaterial({ ...base, sheen: 0.35, sheenRoughness: 0.75, sheenColor: new THREE.Color(0xffeedd) });
  else if (slot === 'metal') mat = new THREE.MeshPhysicalMaterial({ ...base, anisotropy: 0.6, anisotropyRotation: Math.PI / 2 });
  else mat = new THREE.MeshStandardMaterial(base);
  const uniforms = {
    tSurf: { value: surfaces },
    uCloth: { value: new THREE.Color(tint.cloth) },
    uTrim: { value: new THREE.Color(tint.trim) },
  };
  return patchMaterial(mat, `character-${slot}`, (shader) => {
    bindWorldUniforms(shader);
    Object.assign(shader.uniforms, uniforms);
    patchCharacterFx(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aSurf;\nattribute float aWave;\nuniform float uTime, uWind;\nvarying vec4 vSurf;\nvarying vec2 vSUv;')
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        vSurf = aSurf;
        vSUv = uv;
        {
          float ph = modelMatrix[3].x * 1.7 + modelMatrix[3].z * 1.3;
          transformed += normal * aWave * (0.45 + 0.55 * uWind) *
            (sin(uTime * 5.2 + position.y * 10.0 + position.x * 5.0 + ph) + 0.5 * sin(uTime * 8.7 + position.y * 17.0 - position.x * 9.0 + ph));
        }`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        uniform highp sampler2DArray tSurf;
        uniform vec3 uCloth, uTrim;
        varying vec4 vSurf;
        varying vec2 vSUv;`
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        vec4 sDet = texture(tSurf, vec3(vSUv, floor(vSurf.w + 0.5)));
        float mCloth = step(0.75, vSurf.z), mTrim = step(0.25, vSurf.z) - mCloth;
        diffuseColor.rgb *= mix(mix(vec3(1.0), uTrim, mTrim), uCloth, mCloth) * mix(1.0, sDet.a, 0.85);`
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vSurf.x * sDet.b, 0.08, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        {
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
          vec2 st0 = dFdx(vSUv), st1 = dFdy(vSUv);
          vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
          vec3 cT = q1p * st0.x + q0p * st1.x, cB = q1p * st0.y + q0p * st1.y;
          float cd = max(dot(cT, cT), dot(cB, cB));
          float cs = cd == 0.0 ? 0.0 : inversesqrt(cd);
          vec2 dn = (sDet.rg * 2.0 - 1.0) * (1.0 - smoothstep(6.0, 24.0, length(vViewPosition)));
          normal = normalize(cT * (dn.x * cs) + cB * (dn.y * cs) + normal);
        }`
      );
  });
}
