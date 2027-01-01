import * as THREE from 'three';
import { FOG_FALLOFF, IS_SOFTWARE_GL, type SurfaceProfile } from './GraphicsProfile';
import { bindWorldUniforms, lean, matte, patchMaterial } from './materials';
import { NOISE_GLSL } from './noise';

/** Live strengths, shared by every patched material: a change of tier needs no rebuild of the scene. */
export const fx = {
  uFxWeather: { value: 1 },
  /** depth, 1 / steps, fade range */
  uFxParallax: { value: new THREE.Vector3(0, 0, 1) },
  uFxRim: { value: 0.4 },
  uFxSkin: { value: 0.6 },
  uFxGlint: { value: 0.6 },
};
export function setSurfaceProfile(p: SurfaceProfile): void {
  fx.uFxWeather.value = p.weather;
  fx.uFxParallax.value.set(p.parallax.depth, p.parallax.steps, Math.max(0.01, p.parallax.range));
  fx.uFxRim.value = p.rim;
  fx.uFxSkin.value = p.skin;
  fx.uFxGlint.value = p.glint;
}

/**
 * Height fog for every material at once: the stock exponential fog, thinned by the air actually
 * crossed between the eye and the surface.
 */
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying float vFogY;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogDepth = -mvPosition.z;\n vFogY = dot(viewMatrix[1].xyz, mvPosition.xyz) + cameraPosition.y;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; varying float vFogDepth; varying float vFogY;\n #ifdef FOG_EXP2\n uniform float fogDensity;\n #else\n uniform float fogNear, fogFar;\n #endif\n#endif';
THREE.ShaderChunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogA = max(cameraPosition.y, 0.0) * ${FOG_FALLOFF.toFixed(5)}, fogB = max(vFogY, 0.0) * ${FOG_FALLOFF.toFixed(5)};
    float fogAir = abs(fogA - fogB) < 0.01 ? exp(-fogA) : (exp(-fogA) - exp(-fogB)) / (fogB - fogA);
    float fogD = fogDensity * vFogDepth * mix(0.35, 1.1, fogAir);
    float fogFactor = 1.0 - exp(-fogD * fogD);
  #else
    float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
#endif`;

/** The softer of the two tone curves (Hable's filmic shoulder); ACES stays the default. Never both. */
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  /* glsl */ `vec3 filmicCurve(vec3 x) { return ((x * (0.15 * x + 0.05) + 0.004) / (x * (0.15 * x + 0.5) + 0.06)) - 0.0667; }
  vec3 CustomToneMapping( vec3 color ) { return clamp(filmicCurve(color * toneMappingExposure * 3.1) / filmicCurve(vec3(11.2)), 0.0, 1.0); }`
);

/** The curve of phones: filmic contrast and a touch of colour in a dozen operations, with no pass of its own. */
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CineonToneMapping( vec3 color ) {',
  /* glsl */ `vec3 CineonToneMapping( vec3 color ) {
    color *= toneMappingExposure * 1.06;
    color = clamp((color * (2.51 * color + 0.03)) / (color * (2.43 * color + 0.59) + 0.14), 0.0, 1.0);
    return clamp(mix(vec3(dot(color, vec3(0.2126, 0.7152, 0.0722))), color, 0.97), 0.0, 1.0);
  }
  vec3 unusedCineon( vec3 color ) {`
);

type Kind = 'stone' | 'wood' | 'roof' | 'plaster' | 'metal';
const KIND: Record<Kind, number> = { stone: 0, wood: 1, roof: 2, plaster: 3, metal: 4 };

/**
 * What years outdoors do to a wall: splashed earth at its foot, damp streaks under the eaves, moss
 * where rain lies, and bleached patches. Stone additionally gets relief parallax from its height map.
 * `aBake` is the occlusion baked by bakeOcclusion(); meshes without it read zero, which means open.
 */
export function weathered(mat: THREE.MeshStandardMaterial, kind: Kind, height?: THREE.Texture): THREE.MeshStandardMaterial {
  if (IS_SOFTWARE_GL) return mat;
  const relief = !!height && !!mat.map && !lean.on;
  // On phones one octave of grain instead of three
  const noise = lean.on ? 'nValue' : 'nFbm';
  return patchMaterial(kind === 'metal' ? mat : matte(mat), `weather-${kind}${relief ? '-relief' : ''}`, (shader) => {
    Object.assign(shader.uniforms, fx, height ? { tHeight: { value: height } } : {});
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aBake;\nvarying float vBake;\nvarying vec3 vFxPos, vFxNrm;')
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        vBake = aBake;
        #ifdef USE_INSTANCING
          vFxPos = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz; vFxNrm = mat3(modelMatrix) * mat3(instanceMatrix) * normal;
        #else
          vFxPos = (modelMatrix * vec4(position, 1.0)).xyz; vFxNrm = mat3(modelMatrix) * normal;
        #endif`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vBake;\nvarying vec3 vFxPos, vFxNrm;\nuniform float uFxWeather;\nuniform vec3 uFxParallax;\n${relief ? 'uniform sampler2D tHeight;' : ''}\nfloat fxDamp;\n${NOISE_GLSL}`)
      .replace(
        '#include <normal_pars_fragment>',
        relief
          ? /* glsl */ `#include <normal_pars_fragment>
          vec2 fxUv;
          void fxRelief() {
            fxUv = vMapUv;
            vec3 p = -vViewPosition;
            float far = length(p);
            if (uFxParallax.y < 1.0 || far > uFxParallax.z) return;
            vec2 gx = dFdx(vMapUv), gy = dFdy(vMapUv);
            vec3 n = normalize(vNormal), px = dFdx(p), py = dFdy(p);
            vec3 r1 = cross(py, n), r2 = cross(n, px);
            float det = dot(px, r1);
            vec3 T = (r1 * gx.x + r2 * gy.x) / det, B = (r1 * gx.y + r2 * gy.y) / det;
            vec3 eye = p / far;
            float down = max(0.28, abs(dot(eye, n)));
            // uv travelled per unit of depth, limited at grazing angles where relief would swim
            float scale = uFxParallax.x * smoothstep(uFxParallax.z, uFxParallax.z * 0.45, far);
            vec2 dir = vec2(dot(eye, T), dot(eye, B));
            dir *= min(1.0, 1.0 / max(length(dir), 1e-5)) * scale / down;
            float stepD = 1.0 / uFxParallax.y, depth = 0.0, h = 1.0 - textureGrad(tHeight, fxUv, gx, gy).r, last = h;
            for (int i = 0; i < 14; i++) {
              if (depth >= h || float(i) >= uFxParallax.y) break;
              last = h - depth;
              depth += stepD;
              h = 1.0 - textureGrad(tHeight, vMapUv + dir * depth, gx, gy).r;
            }
            float over = depth - h;
            depth -= stepD * clamp(over / max(over + last, 1e-4), 0.0, 1.0);
            fxUv = vMapUv + dir * depth;
          }
          #define FX_RELIEF
          #define vMapUv fxUv
          #define vNormalMapUv fxUv
          #define vRoughnessMapUv fxUv`
          : '#include <normal_pars_fragment>'
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        #ifdef FX_RELIEF
          #undef vMapUv
          fxRelief();
          #define vMapUv fxUv
        #endif
        #include <map_fragment>
        {
          vec3 wn = normalize(vFxNrm);
          vec2 side = abs(wn.x) > abs(wn.z) ? vFxPos.zy : vFxPos.xy;
          vec2 q = wn.y > 0.7 ? vFxPos.xz : side;
          float broad = ${noise}(q * 0.42 + 3.7), fine = ${noise}(q * 2.3 + 9.1);
          float upright = 1.0 - smoothstep(0.35, 0.8, abs(wn.y));
          float foot = upright * smoothstep(1.3, 0.0, vFxPos.y + (fine - 0.5) * 0.9) * step(-0.6, vFxPos.y);
          float streak = upright * smoothstep(0.52, 0.8, nValue(vec2(side.x * 2.6, side.y * 0.22))) * smoothstep(0.35, 0.65, broad);
          float moss = smoothstep(0.58, 0.8, broad * 0.75 + fine * 0.3 + (1.0 - upright) * 0.12) * ${kind === 'stone' || kind === 'roof' ? '1.0' : '0.0'};
          vec3 c = diffuseColor.rgb;
          c = mix(c, c * vec3(0.52, 0.42, 0.31), foot * 0.75);
          c *= 1.0 - streak * 0.3;
          c = mix(c, vec3(dot(c, vec3(0.33))) * vec3(0.72, 0.86, 0.42), moss * ${kind === 'roof' ? '0.35' : '0.42'});
          c *= 0.86 + broad * 0.28;
          diffuseColor.rgb = mix(diffuseColor.rgb, c, uFxWeather);
          fxDamp = (streak * 0.3 + moss * 0.1) * uFxWeather;
        }`
      )
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor ${kind === 'metal' ? '+ fxDamp * 1.2' : '- fxDamp'}, 0.05, 1.0);`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n{ float open = 1.0 - vBake; reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open; reflectedLight.directDiffuse *= mix(1.0, open, 0.35); }');
    if (KIND[kind] === KIND.metal) glint(shader);
  });
}

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];
/** Tiny facets that catch the sun one after another as the view moves. */
function glint(shader: Shader): void {
  bindWorldUniforms(shader);
  shader.uniforms.uFxGlint = fx.uFxGlint;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec3 uSunView, uSunTint;\nuniform float uFxGlint;')
    .replace('#include <opaque_fragment>', `{ vec3 hv = normalize(uSunView + normalize(vViewPosition)); float f = pow(saturate(dot(normal, hv)), 48.0); vec2 cell = floor(vFxPos.xz * 90.0 + vFxPos.y * 71.0); outgoingLight += uSunTint * f * step(0.9, nHash(cell + floor(hv.xy * 24.0))) * uFxGlint * 2.2; }\n#include <opaque_fragment>`);
}

/** Skin, rim, mud and glint for people and horses. Works on the mask values createCharacterMaterial() sets up. */
export function patchCharacterFx(shader: Shader): void {
  if (IS_SOFTWARE_GL) return;
  Object.assign(shader.uniforms, fx);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vFxLocal;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFxLocal = position;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vFxLocal;\nuniform vec3 uSunView, uSunTint;\nuniform float uFxWeather, uFxRim, uFxSkin, uFxGlint;\n#define FX_WEAR 1.0\nfloat fxSkin;\n${NOISE_GLSL}`)
    .replace(
      '#include <roughnessmap_fragment>',
      /* glsl */ `#include <roughnessmap_fragment>
      fxSkin = step(0.06, vSurf.z) * (1.0 - step(0.2, vSurf.z));
      {
        // Road mud climbs the boots and hem; mail and plate gather tarnish in patches
        float grain = nFbm(vFxLocal.xz * 9.0 + vFxLocal.y * 6.0);
        float mud = smoothstep(0.62, 0.02, vFxLocal.y + (grain - 0.5) * 0.4) * (1.0 - fxSkin);
        float tarnish = vSurf.y * smoothstep(0.5, 0.75, nFbm(vFxLocal.xy * 7.0 + vFxLocal.z * 5.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.085, 0.05), mud * 0.5 * FX_WEAR * uFxWeather);
        diffuseColor.rgb *= 1.0 - tarnish * 0.28 * FX_WEAR * uFxWeather;
      }`
    )
    .replace(
      '#include <opaque_fragment>',
      /* glsl */ `
      {
        vec3 toEye = normalize(vViewPosition);
        float sunN = dot(normal, uSunView);
        float lit = saturate(dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(0.6)) * 1.6);
        // Light bleeds past the shadow line and comes out red
        float bleed = smoothstep(-0.45, 0.1, sunN) * (1.0 - smoothstep(0.1, 0.55, sunN));
        outgoingLight += diffuseColor.rgb * uSunTint * vec3(0.62, 0.2, 0.12) * bleed * lit * fxSkin * uFxSkin;
        float edge = pow(1.0 - saturate(dot(normal, toEye)), 4.0);
        outgoingLight += uSunTint * (diffuseColor.rgb * 0.7 + 0.12) * edge * smoothstep(-0.25, 0.65, sunN) * lit * uFxRim;
        vec3 hv = normalize(uSunView + toEye);
        float spark = step(0.93, nHash(floor(vFxLocal.xy * 130.0 + vFxLocal.z * 97.0) + floor(hv.xy * 22.0)));
        outgoingLight += uSunTint * pow(saturate(dot(normal, hv)), 40.0) * spark * vSurf.y * uFxGlint * 2.0;
      }
      #include <opaque_fragment>`
    );
}

const DIRS = ((): THREE.Vector3[] => {
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < 14; i++) { const y = 1 - (i + 0.5) / 7; const r = Math.sqrt(1 - y * y); out.push(new THREE.Vector3(Math.cos(i * 2.39996) * r, y, Math.sin(i * 2.39996) * r)); }
  return out;
})();
/**
 * Bakes how much sky each vertex of a still set can see into `aBake`. Surfaces are sampled into
 * half-metre cells, then fourteen short rays per vertex count the occupied ones.
 */
export function bakeOcclusion(root: THREE.Object3D): void {
  if (IS_SOFTWARE_GL) return;
  const CELL = 0.55;
  const full = new Set<number>();
  const key = (x: number, y: number, z: number): number => (Math.floor(x / CELL) + 512) * 1048576 + (Math.floor(y / CELL) + 128) * 2048 + Math.floor(z / CELL) + 1024;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const meshes: THREE.Mesh[] = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !(o as THREE.InstancedMesh).isInstancedMesh && m.geometry.attributes.normal && !Array.isArray(m.material) && !m.material.transparent) meshes.push(m); });
  meshes.forEach((m) => {
    const p = m.geometry.attributes.position;
    const ix = m.geometry.index;
    const n = ix ? ix.count : p.count;
    for (let i = 0; i < n; i += 3) {
      const v = (k: number, t: THREE.Vector3): THREE.Vector3 => t.fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(m.matrixWorld);
      v(0, a); v(1, b).sub(a); v(2, c).sub(a);
      const su = Math.min(40, Math.ceil(b.length() / CELL) + 1);
      const sv = Math.min(40, Math.ceil(c.length() / CELL) + 1);
      for (let j = 0; j <= su; j++) for (let k = 0; k <= sv * (1 - j / su); k++) full.add(key(a.x + (b.x * j) / su + (c.x * k) / sv, a.y + (b.y * j) / su + (c.y * k) / sv, a.z + (b.z * j) / su + (c.z * k) / sv));
    }
  });
  const memo = new Map<string, number>();
  meshes.forEach((m) => {
    const { position: p, normal: nn } = m.geometry.attributes;
    const out = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      a.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
      b.fromBufferAttribute(nn, i).transformDirection(m.matrixWorld);
      // Broad floors have corners far apart; a dark corner would smear right across them
      if (b.y > 0.7) continue;
      const id = `${Math.round(a.x * 4)},${Math.round(a.y * 4)},${Math.round(a.z * 4)},${Math.round(b.x * 2)},${Math.round(b.y * 2)},${Math.round(b.z * 2)}`;
      let shade = memo.get(id);
      if (shade === undefined) {
        let hit = 0;
        let sum = 0;
        DIRS.forEach((d) => {
          const w = d.dot(b);
          if (w < 0.1) return;
          sum += w;
          for (let s = 1; s <= 4; s++) {
            const r = CELL * (0.7 + s * 0.9);
            const y = a.y + b.y * 0.3 + d.y * r;
            if (y < -0.1 || full.has(key(a.x + b.x * 0.5 + d.x * r, y, a.z + b.z * 0.5 + d.z * r))) { hit += w * (1.15 - s * 0.2); break; }
          }
        });
        shade = Math.min(0.72, (hit / Math.max(0.01, sum)) * 0.85);
        memo.set(id, shade);
      }
      out[i] = shade;
    }
    m.geometry.setAttribute('aBake', new THREE.BufferAttribute(out, 1));
  });
}

/** Additive planes of light slanting down from the sun, for tiers without the light march. */
export function createSunShafts(count: number, sunDir: THREE.Vector3, color: THREE.Color, strength: number): THREE.InstancedMesh {
  const geo = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uColor: { value: color.clone() }, uGain: { value: strength } },
    vertexShader: 'varying vec2 vUv; varying float vD; void main() { vUv = uv; vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: /* glsl */ `varying vec2 vUv; varying float vD; uniform vec3 uColor; uniform float uGain;
      void main() {
        float across = sin(vUv.x * 3.1416), along = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.7, vUv.y);
        float streaks = 0.65 + 0.35 * sin(vUv.x * 23.0) * sin(vUv.x * 9.0 + 1.3);
        gl_FragColor = vec4(uColor * across * across * along * streaks * uGain * smoothstep(3.0, 12.0, vD), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const up = sunDir.clone();
  const side = new THREE.Vector3().crossVectors(up, new THREE.Vector3(0, 1, 0)).normalize();
  const face = new THREE.Vector3().crossVectors(side, up).normalize();
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const ang = i * 2.39996;
    const r = 13 + ((i * 7) % count) * (30 / count);
    const w = 1.6 + ((i * 5) % 4) * 0.8;
    const len = 20 + ((i * 3) % 5) * 2;
    m.makeBasis(side.clone().multiplyScalar(w), up.clone().multiplyScalar(len), face);
    m.setPosition(Math.cos(ang) * r + up.x * len * 0.35, up.y * len * 0.42, Math.sin(ang) * r + up.z * len * 0.35);
    mesh.setMatrixAt(i, m);
  }
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  mesh.name = 'sunShafts';
  return mesh;
}
