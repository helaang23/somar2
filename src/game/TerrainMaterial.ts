import * as THREE from 'three';
import type { TerrainArrays } from './SurfaceArrays';
import { IS_SOFTWARE_GL } from './lighting';
import { bindWorldUniforms, matte, patchMaterial } from './materials';
import { NOISE_GLSL } from './noise';
import { fx } from './SurfaceFx';

/**
 * Splat-mapped ground. Per-vertex `aSplat` carries what only the world data knows
 * (x sand, y snow, z forest floor, w trodden path); slope, height and noise are resolved per pixel.
 */
export function createTerrainMaterial(
  arrays: TerrainArrays,
  opts: { rich: boolean; pocket?: boolean; snowLine: number; tile: number; grassTint?: THREE.ColorRepresentation }
): THREE.Material {
  if (IS_SOFTWARE_GL) return createFlatTerrainMaterial(arrays, opts);
  const mat = matte(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }));
  const uniforms = {
    tAlbedo: { value: arrays.albedo },
    tDetail: { value: arrays.detail },
    uSnowLine: { value: opts.snowLine },
    uTile: { value: opts.tile },
    uGrassTint: { value: new THREE.Color(opts.grassTint ?? 0xffffff) },
  };
  return patchMaterial(mat, `terrain-${opts.pocket ? 'pocket' : opts.rich ? 'rich' : 'basic'}`, (shader) => {
    bindWorldUniforms(shader);
    Object.assign(shader.uniforms, uniforms, fx);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aSplat;\nvarying vec4 vSplat;\nvarying vec3 vWPos;\nvarying vec3 vWNrm;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvSplat = aSplat;\nvWPos = (modelMatrix * vec4(position, 1.0)).xyz;\nvWNrm = normalize(mat3(modelMatrix) * normal);'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        ${opts.pocket ? '#define POCKET' : opts.rich ? '#define RICH_TERRAIN' : ''}
        uniform highp sampler2DArray tAlbedo;
        uniform highp sampler2DArray tDetail;
        uniform float uSnowLine, uTile;
        uniform vec3 uGrassTint;
        varying vec4 vSplat;
        varying vec3 vWPos;
        varying vec3 vWNrm;
        vec3 tNormalW;
        float tRough, tSparkle;
        uniform vec3 uFxParallax, uSunView, uSunTint;
        uniform float uFxGlint;
        ${NOISE_GLSL}

        struct Ground { vec4 albedo; vec4 detail; };
        // One mip level worked out per pixel: far cheaper on phones than explicit gradients, and crisper
        float tLod;
        // Explicit gradients keep mip selection valid inside the weight branches
        Ground planar(float layer, vec2 uv, vec2 gx, vec2 gy) {
          Ground g;
          g.albedo = textureGrad(tAlbedo, vec3(uv, layer), gx, gy);
          g.detail = textureGrad(tDetail, vec3(uv, layer), gx, gy);
          #ifdef RICH_TERRAIN
            // A second, rotated and larger scale hides the repeat
            const mat2 R = mat2(0.342, -0.940, 0.940, 0.342);
            vec2 uv2 = R * uv * 0.27 + 0.37;
            vec4 a2 = textureGrad(tAlbedo, vec3(uv2, layer), R * gx * 0.27, R * gy * 0.27);
            g.albedo = mix(g.albedo, a2, 0.42);
          #endif
          return g;
        }`
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        vec3 wN = normalize(vWNrm);
        vec2 gUv = vWPos.xz * uTile;
        vec2 gX = dFdx(gUv), gY = dFdy(gUv);
        #ifdef POCKET
          vec2 tSize = vec2(textureSize(tAlbedo, 0).xy);
          float lx = dot(gX * tSize, gX * tSize), ly = dot(gY * tSize, gY * tSize);
          tLod = max(0.0, 0.25 * log2(max(lx * ly, 1e-8)) - 0.35);
        #endif
        vec3 tEye = normalize(vWPos - cameraPosition);
        float tNear = uFxParallax.y < 1.0 ? 0.0 : smoothstep(uFxParallax.z, uFxParallax.z * 0.4, length(vViewPosition));
        #ifdef RICH_TERRAIN
          // Ruts and stones sink a little along the view: two refinements of an offset lookup
          if (tNear > 0.0) {
            vec2 go = gUv, run = tEye.xz / max(0.35, abs(tEye.y)) * uTile * uFxParallax.x * 1.6 * tNear;
            for (int i = 0; i < 2; i++) gUv = go + run * (1.0 - textureGrad(tAlbedo, vec3(gUv, vSplat.w > 0.4 ? 1.0 : 0.0), gX, gY).a);
          }
        #endif
        float broad = texture(tAlbedo, vec3(vWPos.xz * 0.011, 1.0)).a;
        float mid = texture(tAlbedo, vec3(vWPos.xz * 0.047 + 0.31, 0.0)).a;
        float jitter = (broad * 0.6 + mid * 0.4) - 0.5;
        float slope = 1.0 - wN.y;

        float wRock = smoothstep(0.13, 0.27, slope + jitter * 0.16);
        float wSnow = max(vSplat.y, smoothstep(uSnowLine, uSnowLine + 1.6, vWPos.y + jitter * 3.0));
        wSnow = smoothstep(0.35, 0.65, wSnow + jitter * 0.5) * (1.0 - smoothstep(0.24, 0.42, slope));
        float wSand = smoothstep(0.35, 0.65, vSplat.x + jitter * 0.55);
        float wMoss = smoothstep(0.35, 0.65, vSplat.z + jitter * 0.7) * 0.85;
        float wPath = smoothstep(0.34, 0.66, vSplat.w + jitter * 0.5);
        // Sparse bare patches even in open meadow
        wPath = max(wPath, smoothstep(0.14, 0.24, jitter) * 0.5 * (1.0 - vSplat.y));

        // Painter's order: each layer covers what is left of the ones beneath it
        float left = 1.0;
        float kSnow = wSnow; left -= kSnow;
        float kRock = left * wRock; left -= kRock;
        float kPath = left * wPath * (1.0 - wSand * 0.8); left -= kPath;
        float kSand = left * wSand; left -= kSand;
        float kMoss = left * wMoss; left -= kMoss;
        float kGrass = left;

        vec4 acc = vec4(0.0);
        vec3 det = vec3(0.0);
        vec3 bump = vec3(0.0);
        #ifdef POCKET
          // The two strongest layers carry the picture. Each counts for what it has over the third, so
          // they change places without a seam; the ground costs three lookups wherever one stands.
          float kk[6] = float[6](kGrass, kPath, kRock, kMoss, kSand, kSnow);
          const float scale[6] = float[6](1.0, 1.0, 0.55, 1.0, 0.6, 0.5);
          int top = 0, next = 0;
          float a1 = -1.0, a2 = -1.0, a3 = 0.0;
          for (int i = 0; i < 6; i++) {
            float k = kk[i];
            if (k > a1) { a3 = a2; a2 = a1; next = top; a1 = k; top = i; } else if (k > a2) { a3 = a2; a2 = k; next = i; } else if (k > a3) a3 = k;
          }
          a3 = max(a3, 0.0);
          float second = max(a2 - a3, 0.0) / max(a1 + a2 - 2.0 * a3, 1e-3);
          // Cliffs are read along the face they show most of
          vec3 an = abs(wN);
          vec2 face = an.y > 0.72 ? vWPos.xz : an.x > an.z ? vWPos.zy : vWPos.xy;
          vec2 uv1 = (top == 2 ? face * uTile : gUv) * scale[top];
          acc = textureLod(tAlbedo, vec3(uv1, float(top)), tLod);
          vec4 d1 = textureLod(tDetail, vec3(uv1, float(top)), tLod);
          if (top == 0) acc.rgb *= uGrassTint;
          if (second > 0.02) {
            vec4 more = textureLod(tAlbedo, vec3((next == 2 ? face * uTile : gUv) * scale[next], float(next)), tLod);
            if (next == 0) more.rgb *= uGrassTint;
            acc = mix(acc, more, second);
          }
          det = vec3(d1.zw, 0.0);
          bump = vec3(d1.x * 2.0 - 1.0, 0.0, 1.0 - d1.y * 2.0) * (1.0 - second * 0.5);
        #else
        vec2 nrm = vec2(0.0);
        Ground g;
        if (kGrass > 0.01) { g = planar(0.0, gUv, gX, gY); g.albedo.rgb *= uGrassTint; acc += g.albedo * kGrass; nrm += (g.detail.xy * 2.0 - 1.0) * kGrass; det += vec3(g.detail.zw, 0.0) * kGrass; }
        if (kPath > 0.01) { g = planar(1.0, gUv, gX, gY); acc += g.albedo * kPath; nrm += (g.detail.xy * 2.0 - 1.0) * kPath; det += vec3(g.detail.zw, 0.0) * kPath; }
        if (kMoss > 0.01) { g = planar(3.0, gUv, gX, gY); acc += g.albedo * kMoss; nrm += (g.detail.xy * 2.0 - 1.0) * kMoss; det += vec3(g.detail.zw, 0.0) * kMoss; }
        if (kSand > 0.01) { g = planar(4.0, gUv * 0.6, gX * 0.6, gY * 0.6); acc += g.albedo * kSand; nrm += (g.detail.xy * 2.0 - 1.0) * kSand; det += vec3(g.detail.zw, 0.0) * kSand; }
        if (kSnow > 0.01) { g = planar(5.0, gUv * 0.5, gX * 0.5, gY * 0.5); acc += g.albedo * kSnow; nrm += (g.detail.xy * 2.0 - 1.0) * kSnow; det += vec3(g.detail.zw, 0.0) * kSnow; }

        bump = vec3(nrm.x, 0.0, -nrm.y);
        if (kRock > 0.01) {
          #ifdef RICH_TERRAIN
            // Triplanar projection: cliffs sample along their own face, so nothing stretches
            vec3 tw = pow(abs(wN), vec3(4.0)); tw /= tw.x + tw.y + tw.z;
            vec3 p = vWPos * uTile * 0.55; vec3 pX = dFdx(p), pY = dFdy(p);
            if (tNear > 0.0) {
              float inward = dot(tEye, wN);
              vec3 slide = (tEye - wN * inward) / max(0.35, abs(inward)) * uTile * uFxParallax.x * 2.2 * tNear;
              p += slide * (1.0 - (textureGrad(tAlbedo, vec3(p.zy, 2.0), pX.zy, pY.zy).a * tw.x + textureGrad(tAlbedo, vec3(p.xz, 2.0), pX.xz, pY.xz).a * tw.y + textureGrad(tAlbedo, vec3(p.xy, 2.0), pX.xy, pY.xy).a * tw.z));
            }
            vec4 rA = textureGrad(tAlbedo, vec3(p.zy, 2.0), pX.zy, pY.zy) * tw.x
                    + textureGrad(tAlbedo, vec3(p.xz, 2.0), pX.xz, pY.xz) * tw.y
                    + textureGrad(tAlbedo, vec3(p.xy, 2.0), pX.xy, pY.xy) * tw.z;
            vec4 dX = textureGrad(tDetail, vec3(p.zy, 2.0), pX.zy, pY.zy);
            vec4 dY = textureGrad(tDetail, vec3(p.xz, 2.0), pX.xz, pY.xz);
            vec4 dZ = textureGrad(tDetail, vec3(p.xy, 2.0), pX.xy, pY.xy);
            vec3 rN = vec3(0.0, dX.y * 2.0 - 1.0, dX.x * 2.0 - 1.0) * tw.x
                    + vec3(dY.x * 2.0 - 1.0, 0.0, dY.y * 2.0 - 1.0) * tw.y
                    + vec3(dZ.x * 2.0 - 1.0, dZ.y * 2.0 - 1.0, 0.0) * tw.z;
            acc += rA * kRock; bump += rN * kRock * 1.2;
            det += vec3((dX.zw * tw.x + dY.zw * tw.y + dZ.zw * tw.z), 0.0) * kRock;
          #else
            g = planar(2.0, gUv * 0.55, gX * 0.55, gY * 0.55); acc += g.albedo * kRock; det += vec3(g.detail.zw, 0.0) * kRock;
            bump += vec3(g.detail.x * 2.0 - 1.0, 0.0, 1.0 - g.detail.y * 2.0) * kRock;
          #endif
        }
        #endif

        // Metres-wide light and dark drifts keep large fields from looking printed
        acc.rgb *= 0.8 + 0.4 * broad;
        acc.rgb = mix(acc.rgb, acc.rgb * vec3(1.14, 1.04, 0.8), smoothstep(0.45, 0.75, mid) * (kGrass + kMoss) * 0.55);
        acc.rgb *= mix(1.0, det.y, 0.75);
        float detailFade = 1.0 - smoothstep(35.0, 130.0, length(vViewPosition));
        tNormalW = normalize(wN + bump * (0.25 + 0.75 * detailFade));
        tRough = clamp(det.x, 0.35, 1.0);
        diffuseColor.rgb *= acc.rgb;
        tSparkle = kSnow + kSand * 0.25;
        `
      )
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `if (tSparkle * uFxGlint > 0.01) {
          vec3 hv = normalize(uSunView + normalize(vViewPosition));
          float spark = step(0.965, nHash(floor(vWPos.xz * 60.0) + floor(hv.xy * 30.0)));
          outgoingLight += uSunTint * pow(saturate(dot(normal, hv)), 14.0) * spark * tSparkle * uFxGlint * 1.8 * (1.0 - smoothstep(8.0, 30.0, length(vViewPosition)));
        }
        #include <opaque_fragment>`
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = tRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(tNormalW, 0.0)).xyz);');
  });
}

/**
 * The same palette for CPU rasterisers: layers are blended per vertex and one texture lookup
 * supplies the grain, because the ground fills most of the screen.
 */
function createFlatTerrainMaterial(
  arrays: TerrainArrays,
  opts: { snowLine: number; tile: number; grassTint?: THREE.ColorRepresentation }
): THREE.Material {
  const uniforms = {
    tAlbedo: { value: arrays.albedo },
    uSnowLine: { value: opts.snowLine },
    uTile: { value: opts.tile },
    uGrassTint: { value: new THREE.Color(opts.grassTint ?? 0xffffff) },
  };
  return patchMaterial(new THREE.MeshLambertMaterial(), 'terrain-flat', (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aSplat;\nuniform float uSnowLine, uTile;\nuniform vec3 uGrassTint;\nvarying vec3 vGround;\nvarying vec2 vGrain;')
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        vec3 gW = (modelMatrix * vec4(position, 1.0)).xyz;
        float gSlope = 1.0 - normalize(mat3(modelMatrix) * normal).y;
        vGrain = gW.xz * uTile;
        vGround = vec3(0.15, 0.155, 0.045) * uGrassTint;
        vGround = mix(vGround, vec3(0.05, 0.062, 0.018), smoothstep(0.35, 0.65, aSplat.z) * 0.85);
        vGround = mix(vGround, vec3(0.54, 0.36, 0.16), smoothstep(0.35, 0.65, aSplat.x));
        vGround = mix(vGround, vec3(0.2, 0.11, 0.048), smoothstep(0.34, 0.66, aSplat.w) * (1.0 - aSplat.x * 0.8));
        vGround = mix(vGround, vec3(0.26, 0.23, 0.18), smoothstep(0.13, 0.27, gSlope));
        vGround = mix(vGround, vec3(0.7, 0.75, 0.82), max(smoothstep(0.35, 0.65, aSplat.y), smoothstep(uSnowLine, uSnowLine + 1.6, gW.y)) * (1.0 - smoothstep(0.24, 0.42, gSlope)));`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform highp sampler2DArray tAlbedo;\nvarying vec3 vGround;\nvarying vec2 vGrain;')
      .replace('#include <map_fragment>', 'diffuseColor.rgb *= vGround * (0.55 + 0.9 * texture(tAlbedo, vec3(vGrain, 0.0)).a);');
  });
}

/**
 * Square ground grid whose spacing tightens towards the centre, so the fighting area is smooth
 * while the same mesh reaches the hazy horizon.
 */
export function buildTerrainGeometry(
  half: number,
  segments: number,
  focus: number,
  height: (x: number, z: number) => number,
  splat: (x: number, z: number, y: number, out: [number, number, number, number]) => void
): THREE.BufferGeometry {
  const row = segments + 1;
  const count = row * row;
  const pos = new Float32Array(count * 3);
  const nrm = new Float32Array(count * 3);
  const spl = new Float32Array(count * 4);
  const tmp: [number, number, number, number] = [0, 0, 0, 0];
  const axis = (i: number): number => {
    const t = (i / segments) * 2 - 1;
    return Math.sign(t) * Math.pow(Math.abs(t), focus) * half;
  };
  for (let j = 0; j < row; j++) {
    const z = axis(j);
    for (let i = 0; i < row; i++) {
      const x = axis(i);
      const k = j * row + i;
      const y = height(x, z);
      pos[k * 3] = x;
      pos[k * 3 + 1] = y;
      pos[k * 3 + 2] = z;
      const e = 0.6;
      const nx = height(x - e, z) - height(x + e, z);
      const nz = height(x, z - e) - height(x, z + e);
      const inv = 1 / Math.hypot(nx, 2 * e, nz);
      nrm[k * 3] = nx * inv;
      nrm[k * 3 + 1] = 2 * e * inv;
      nrm[k * 3 + 2] = nz * inv;
      splat(x, z, y, tmp);
      spl.set(tmp, k * 4);
    }
  }
  const idx = new Uint32Array(segments * segments * 6);
  let o = 0;
  for (let j = 0; j < segments; j++) {
    for (let i = 0; i < segments; i++) {
      const a = j * row + i;
      const b = a + row;
      idx[o++] = a; idx[o++] = b; idx[o++] = a + 1;
      idx[o++] = b; idx[o++] = b + 1; idx[o++] = a + 1;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setAttribute('aSplat', new THREE.BufferAttribute(spl, 4));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Cuts one big grid into `n` by `n` pieces that share its vertices, so whatever lies outside the view is
 * never sent through the vertex shader. The original stays, unseen, for picking.
 */
export function tileMesh(mesh: THREE.Mesh, n: number, parent: THREE.Object3D): void {
  const g = mesh.geometry;
  const p = g.attributes.position;
  const src = g.index!.array;
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  const at = (v: number, lo: number, hi: number): number => Math.min(n - 1, Math.max(0, Math.floor(((v - lo) / Math.max(1e-6, hi - lo)) * n)));
  const lists: number[][] = Array.from({ length: n * n }, () => []);
  for (let i = 0; i < src.length; i += 3) {
    const a = src[i];
    lists[at(p.getZ(a), min.z, max.z) * n + at(p.getX(a), min.x, max.x)].push(a, src[i + 1], src[i + 2]);
  }
  const v = new THREE.Vector3();
  lists.forEach((l) => {
    if (!l.length) return;
    const part = new THREE.BufferGeometry();
    Object.entries(g.attributes).forEach(([k, x]) => part.setAttribute(k, x));
    part.setIndex(l);
    const box = new THREE.Box3();
    l.forEach((k) => box.expandByPoint(v.fromBufferAttribute(p, k)));
    part.boundingBox = box;
    part.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(part, mesh.material);
    m.receiveShadow = mesh.receiveShadow;
    m.castShadow = mesh.castShadow;
    m.renderOrder = mesh.renderOrder;
    m.name = mesh.name;
    parent.add(m);
  });
  mesh.visible = false;
}
