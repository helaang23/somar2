import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { BLOOM, type AirProfile, type MoodConfig, type ToneCurve } from './GraphicsProfile';

const quadVertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const BLOOM_LEVELS = BLOOM.levels;

export interface PostToggles {
  bloom: boolean;
  volumetric: boolean;
  grading: boolean;
  tone: ToneCurve;
}

/**
 * HDR frame, in this order: scene (MSAA) -> half-size occlusion -> bright-pass and bloom pyramid ->
 * quarter-size light march -> final pass (occlusion, haze, shafts, bloom, one tone curve, grade, dither).
 * All intermediate targets are half float, so only the last pass is display referred.
 */
export class PostPipeline {
  private readonly renderer: THREE.WebGLRenderer;
  private scene: THREE.WebGLRenderTarget;
  private readonly down: THREE.WebGLRenderTarget[] = [];
  private readonly up: THREE.WebGLRenderTarget[] = [];
  private readonly rays: THREE.WebGLRenderTarget;
  private readonly ao: THREE.WebGLRenderTarget;
  private readonly aoMat: THREE.ShaderMaterial;
  private readonly quad = new FullScreenQuad();
  private readonly prefilter: THREE.ShaderMaterial;
  private readonly downMat: THREE.ShaderMaterial;
  private readonly upMat: THREE.ShaderMaterial;
  private readonly rayMat: THREE.ShaderMaterial;
  private readonly finalMat: THREE.ShaderMaterial;
  private readonly size = new THREE.Vector2();
  private readonly sun = new THREE.Vector3();
  private msaa: number;

  constructor(renderer: THREE.WebGLRenderer, msaa: number, private readonly raySteps: number, private readonly air: AirProfile) {
    this.renderer = renderer;
    this.msaa = msaa;
    const hdr = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.scene = this.makeSceneTarget(4, 4);
    for (let i = 0; i < BLOOM_LEVELS; i++) {
      this.down.push(new THREE.WebGLRenderTarget(2, 2, hdr));
      if (i < BLOOM_LEVELS - 1) this.up.push(new THREE.WebGLRenderTarget(2, 2, hdr));
    }
    this.rays = new THREE.WebGLRenderTarget(2, 2, { ...hdr, format: THREE.RedFormat });
    this.ao = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false, format: THREE.RedFormat });

    const mat = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, defines: Record<string, number> = {}): THREE.ShaderMaterial =>
      new THREE.ShaderMaterial({ vertexShader: quadVertex, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });

    this.prefilter = mat(
      /* glsl */ `
      uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uExposure; varying vec2 vUv;
      vec3 pick(vec2 o) {
        vec3 c = min(texture2D(tSrc, vUv + o * uTexel).rgb, vec3(40.0));
        float l = max(c.r, max(c.g, c.b)) * uExposure;
        // Soft knee: only genuinely emissive or mirror-bright pixels pass
        float k = clamp(l - ${BLOOM.threshold.toFixed(2)}, 0.0, ${BLOOM.knee.toFixed(2)});
        float w = max(k * k / ${(BLOOM.knee * 2).toFixed(2)}, l - ${(BLOOM.threshold + BLOOM.knee / 2).toFixed(2)}) / max(l, 1e-4);
        c *= max(w, 0.0);
        return c / (1.0 + max(c.r, max(c.g, c.b)) * 0.12);
      }
      void main() {
        vec3 c = pick(vec2(0.0)) * 0.4 + (pick(vec2(1.0, 1.0)) + pick(vec2(-1.0, 1.0)) + pick(vec2(1.0, -1.0)) + pick(vec2(-1.0, -1.0))) * 0.15;
        gl_FragColor = vec4(c, 1.0);
      }`,
      { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uExposure: { value: 1 } }
    );
    this.downMat = mat(
      /* glsl */ `
      uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
      void main() {
        vec3 c = texture2D(tSrc, vUv).rgb * 4.0;
        c += texture2D(tSrc, vUv + uTexel).rgb + texture2D(tSrc, vUv - uTexel).rgb;
        c += texture2D(tSrc, vUv + vec2(uTexel.x, -uTexel.y)).rgb + texture2D(tSrc, vUv + vec2(-uTexel.x, uTexel.y)).rgb;
        gl_FragColor = vec4(c / 8.0, 1.0);
      }`,
      { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } }
    );
    this.upMat = mat(
      /* glsl */ `
      uniform sampler2D tSrc, tBase; uniform vec2 uTexel; varying vec2 vUv;
      void main() {
        vec2 d = uTexel; vec3 c = vec3(0.0);
        c += texture2D(tSrc, vUv + vec2(-2.0 * d.x, 0.0)).rgb + texture2D(tSrc, vUv + vec2(2.0 * d.x, 0.0)).rgb;
        c += texture2D(tSrc, vUv + vec2(0.0, 2.0 * d.y)).rgb + texture2D(tSrc, vUv + vec2(0.0, -2.0 * d.y)).rgb;
        c += 2.0 * (texture2D(tSrc, vUv + d).rgb + texture2D(tSrc, vUv - d).rgb + texture2D(tSrc, vUv + vec2(d.x, -d.y)).rgb + texture2D(tSrc, vUv + vec2(-d.x, d.y)).rgb);
        gl_FragColor = vec4(texture2D(tBase, vUv).rgb + c / 12.0, 1.0);
      }`,
      { tSrc: { value: null }, tBase: { value: null }, uTexel: { value: new THREE.Vector2() } }
    );
    this.rayMat = mat(
      /* glsl */ `
      uniform sampler2D tDepth; uniform vec2 uSun; uniform float uAspect; varying vec2 vUv;
      float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      void main() {
        // March towards the sun and count how much open sky the light crosses
        vec2 stepUv = (uSun - vUv) / float(STEPS);
        float reach = length((uSun - vUv) * vec2(uAspect, 1.0));
        stepUv *= min(1.0, 0.85 / max(reach, 1e-3));
        vec2 p = vUv + stepUv * ign(gl_FragCoord.xy);
        float acc = 0.0, w = 1.0, total = 0.0;
        for (int i = 0; i < STEPS; i++) {
          vec2 q = clamp(p, 0.001, 0.999);
          acc += step(0.99995, texture2D(tDepth, q).r) * w;
          total += w; w *= 0.955; p += stepUv;
        }
        gl_FragColor = vec4(acc / total, 0.0, 0.0, 1.0);
      }`,
      { tDepth: { value: null }, uSun: { value: new THREE.Vector2() }, uAspect: { value: 1 } },
      { STEPS: Math.max(1, raySteps) }
    );
    this.aoMat = mat(
      /* glsl */ `
      uniform sampler2D tDepth; uniform mat4 uProj, uInvProj; uniform vec2 uTexel; uniform float uRadius; varying vec2 vUv;
      float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      vec3 at(vec2 uv) { vec4 p = uInvProj * vec4(uv * 2.0 - 1.0, texture2D(tDepth, uv).r * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
      void main() {
        vec3 p = at(vUv);
        if (-p.z > 60.0) { gl_FragColor = vec4(1.0); return; }
        // The nearer neighbour on each axis keeps normals clean along silhouettes
        vec3 r = at(vUv + vec2(uTexel.x, 0.0)) - p, l = p - at(vUv - vec2(uTexel.x, 0.0));
        vec3 u = at(vUv + vec2(0.0, uTexel.y)) - p, d = p - at(vUv - vec2(0.0, uTexel.y));
        vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
        float turn = ign(gl_FragCoord.xy) * 6.2832, reach = min(uRadius * uProj[1][1] * 0.5 / -p.z, 0.12), occ = 0.0;
        float aspect = uTexel.x / uTexel.y;
        for (int i = 0; i < SAMPLES; i++) {
          float k = (float(i) + 0.5) / float(SAMPLES), a = turn + float(i) * 2.39996;
          vec3 v = at(vUv + vec2(cos(a) * aspect, sin(a)) * reach * sqrt(k)) - p;
          float len = length(v);
          occ += max(0.0, dot(n, v) / max(len, 1e-4) - 0.12 - 0.002 * -p.z) * smoothstep(uRadius * 1.6, uRadius * 0.4, len);
        }
        gl_FragColor = vec4(1.0 - occ / float(SAMPLES) * 1.9 * smoothstep(60.0, 35.0, -p.z));
      }`,
      { tDepth: { value: null }, uProj: { value: new THREE.Matrix4() }, uInvProj: { value: new THREE.Matrix4() }, uTexel: { value: new THREE.Vector2() }, uRadius: { value: air.ssao.radius } },
      { SAMPLES: Math.max(1, air.ssao.samples) }
    );
    this.finalMat = mat(
      /* glsl */ `
      uniform sampler2D tScene, tBloom, tRays, tDepth, tAo;
      uniform float uBloom, uShaft, uGrade, uNear, uFar, uFogDensity, uTime;
      uniform float uSaturation, uContrast, uVignette;
      uniform vec3 uSunColor, uSunDir, uShadowTint, uHighlightTint;
      uniform vec2 uRayTexel, uAoTexel;
      uniform float uAo;
      uniform mat4 uInvProj, uCamWorld;
      varying vec2 vUv;
      #include <tonemapping_pars_fragment>

      void main() {
        vec3 c = texture2D(tScene, vUv).rgb;
        #ifdef USE_AO
          float ao = 0.25 * (texture2D(tAo, vUv + uAoTexel * vec2(0.75, 0.25)).r + texture2D(tAo, vUv + uAoTexel * vec2(-0.25, 0.75)).r + texture2D(tAo, vUv + uAoTexel * vec2(-0.75, -0.25)).r + texture2D(tAo, vUv + uAoTexel * vec2(0.25, -0.75)).r);
          // Sunlit and glowing pixels keep their light: occlusion belongs to the ambient share
          c *= mix(1.0, saturate(ao), uAo * (1.0 - 0.6 * smoothstep(0.35, 1.2, max(c.r, max(c.g, c.b)))));
        #endif
        #ifdef USE_HAZE
          float z = texture2D(tDepth, vUv).r;
          vec4 vp = uInvProj * vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
          vec3 view = vp.xyz / vp.w;
          float dist = min(length(view), uFar);
          float mu = dot(normalize(mat3(uCamWorld) * view), uSunDir);
          // Mie phase: haze glows forward around the sun and fades behind the viewer
          float g = 0.68;
          float phase = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) * 0.08;
          float haze = 1.0 - exp(-pow(dist * uFogDensity * 1.15, 1.35));
          #ifdef USE_SHAFTS
          float ray = 0.25 * (texture2D(tRays, vUv + uRayTexel * vec2(0.7, 0.3)).r + texture2D(tRays, vUv + uRayTexel * vec2(-0.3, 0.7)).r
                    + texture2D(tRays, vUv + uRayTexel * vec2(-0.7, -0.3)).r + texture2D(tRays, vUv + uRayTexel * vec2(0.3, -0.7)).r);
          #else
          float ray = 0.45;
          #endif
          float open = mix(0.35, 1.0, ray);
          float nearAir = 1.0 - exp(-dist * 0.045);
          c += uSunColor * uShaft * phase * (haze * open * 0.5 + nearAir * ray * 0.24);
        #endif
        c += texture2D(tBloom, vUv).rgb * uBloom;
        #ifdef TONE_FILMIC
          c = CustomToneMapping(c);
        #else
          c = ACESFilmicToneMapping(c);
        #endif
        c = sRGBTransferOETF(vec4(c, 1.0)).rgb;

        // Colour grade in display space: split tone, S-curve, saturation, lens falloff
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        vec3 graded = c + (uShadowTint - 0.5) * (1.0 - smoothstep(0.0, 0.55, l)) * 0.34;
        graded += (uHighlightTint - 0.5) * smoothstep(0.4, 1.0, l) * 0.34;
        graded = mix(vec3(dot(graded, vec3(0.2126, 0.7152, 0.0722))), graded, uSaturation);
        graded = (graded - 0.46) * uContrast + 0.46;
        vec2 v = (vUv - 0.5) * vec2(1.05, 1.0);
        graded *= 1.0 - uVignette * smoothstep(0.16, 0.72, dot(v, v) * 1.6);
        c = mix(c, graded, uGrade);
        // Sub-LSB dither removes banding from skies and fog
        c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
        gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
      }`,
      {
        tScene: { value: null }, tBloom: { value: null }, tRays: { value: null }, tDepth: { value: null },
        uBloom: { value: 0 }, uShaft: { value: 0 }, uGrade: { value: 1 }, uNear: { value: 0.1 }, uFar: { value: 100 }, uFogDensity: { value: 0.006 }, uTime: { value: 0 },
        uSaturation: { value: 1 }, uContrast: { value: 1 }, uVignette: { value: 0.2 },
        uSunColor: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3() }, uShadowTint: { value: new THREE.Color() }, uHighlightTint: { value: new THREE.Color() },
        uRayTexel: { value: new THREE.Vector2() }, uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() },
        toneMappingExposure: { value: 1 }, tAo: { value: null }, uAo: { value: air.ssao.strength }, uAoTexel: { value: new THREE.Vector2() },
      }
    );
    this.finalMat.name = 'SolmarFinal';
  }

  private makeSceneTarget(w: number, h: number): THREE.WebGLRenderTarget {
    const depth = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    return new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.msaa, depthTexture: depth, depthBuffer: true });
  }

  private resize(): void {
    this.renderer.getDrawingBufferSize(this.size);
    const w = Math.max(2, this.size.x);
    const h = Math.max(2, this.size.y);
    if (this.scene.width === w && this.scene.height === h) return;
    this.scene.setSize(w, h);
    let dw = w;
    let dh = h;
    for (let i = 0; i < BLOOM_LEVELS; i++) {
      dw = Math.max(2, dw >> 1);
      dh = Math.max(2, dh >> 1);
      this.down[i].setSize(dw, dh);
      this.up[i]?.setSize(dw, dh);
    }
    const k = this.air.rayScale || 0.25;
    this.rays.setSize(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k)));
    this.ao.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1));
  }

  private pass(mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null): void {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.quad.render(this.renderer);
  }

  public render(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    mood: MoodConfig,
    sun: { dir: THREE.Vector3; color: THREE.Color; outdoor: boolean },
    toggles: PostToggles,
    elapsed: number
  ): void {
    const r = this.renderer;
    this.resize();
    r.setRenderTarget(this.scene);
    r.clear();
    r.render(scene, camera);
    // Report the scene's own draw calls; the fullscreen passes below are a fixed handful
    const autoReset = r.info.autoReset;
    r.info.autoReset = false;

    const f = this.finalMat.uniforms;
    if (toggles.bloom) {
      this.prefilter.uniforms.tSrc.value = this.scene.texture;
      this.prefilter.uniforms.uTexel.value.set(1 / this.scene.width, 1 / this.scene.height);
      this.prefilter.uniforms.uExposure.value = r.toneMappingExposure;
      this.pass(this.prefilter, this.down[0]);
      for (let i = 1; i < BLOOM_LEVELS; i++) {
        this.downMat.uniforms.tSrc.value = this.down[i - 1].texture;
        this.downMat.uniforms.uTexel.value.set(1 / this.down[i - 1].width, 1 / this.down[i - 1].height);
        this.pass(this.downMat, this.down[i]);
      }
      let src = this.down[BLOOM_LEVELS - 1];
      for (let i = BLOOM_LEVELS - 2; i >= 0; i--) {
        this.upMat.uniforms.tSrc.value = src.texture;
        this.upMat.uniforms.tBase.value = this.down[i].texture;
        this.upMat.uniforms.uTexel.value.set(0.5 / src.width, 0.5 / src.height);
        this.pass(this.upMat, this.up[i]);
        src = this.up[i];
      }
      f.tBloom.value = src.texture;
      f.uBloom.value = mood.bloom / 2.2;
    } else {
      f.tBloom.value = this.down[0].texture;
      f.uBloom.value = 0;
    }

    const haze = toggles.volumetric && sun.outdoor;
    const shafts = haze && this.raySteps > 0;
    const ao = this.air.ssao.samples > 0;
    const define = (k: string, on: boolean): void => {
      if (on === k in this.finalMat.defines) return;
      if (on) this.finalMat.defines[k] = 1;
      else delete this.finalMat.defines[k];
      this.finalMat.needsUpdate = true;
    };
    define('USE_HAZE', haze);
    define('USE_SHAFTS', shafts);
    define('USE_AO', ao);
    define('TONE_FILMIC', toggles.tone === 'filmic');
    if (ao) {
      const u = this.aoMat.uniforms;
      u.tDepth.value = this.scene.depthTexture;
      (u.uProj.value as THREE.Matrix4).copy(camera.projectionMatrix);
      (u.uInvProj.value as THREE.Matrix4).copy(camera.projectionMatrixInverse);
      u.uTexel.value.set(1 / this.ao.width, 1 / this.ao.height);
      this.pass(this.aoMat, this.ao);
      f.tAo.value = this.ao.texture;
      f.uAoTexel.value.set(1.5 / this.ao.width, 1.5 / this.ao.height);
    }
    if (shafts) {
      camera.getWorldDirection(this.sun);
      const facing = this.sun.dot(sun.dir);
      this.sun.copy(sun.dir).multiplyScalar(1000).add(camera.position).project(camera);
      const ru = this.rayMat.uniforms;
      ru.tDepth.value = this.scene.depthTexture;
      ru.uAspect.value = camera.aspect;
      // Behind the camera the projection flips; keep marching upwards instead
      if (facing > 0.05) ru.uSun.value.set(THREE.MathUtils.clamp(this.sun.x * 0.5 + 0.5, -1.5, 2.5), THREE.MathUtils.clamp(this.sun.y * 0.5 + 0.5, -1, 2.5));
      else ru.uSun.value.set(0.5, 2);
      this.pass(this.rayMat, this.rays);
      f.tRays.value = this.rays.texture;
      f.uRayTexel.value.set(1 / this.rays.width, 1 / this.rays.height);
    }
    if (haze) {
      f.tDepth.value = this.scene.depthTexture;
      f.uShaft.value = mood.volumetric;
      (f.uSunColor.value as THREE.Color).copy(sun.color);
      (f.uSunDir.value as THREE.Vector3).copy(sun.dir);
      f.uFar.value = camera.far;
      f.uFogDensity.value = scene.fog instanceof THREE.FogExp2 ? scene.fog.density : 0;
      (f.uInvProj.value as THREE.Matrix4).copy(camera.projectionMatrixInverse);
      (f.uCamWorld.value as THREE.Matrix4).copy(camera.matrixWorld);
    }

    f.tScene.value = this.scene.texture;
    f.toneMappingExposure.value = r.toneMappingExposure;
    f.uTime.value = elapsed;
    f.uGrade.value = toggles.grading ? 1 : 0;
    // Grade tints are authored as display values around mid grey
    (f.uShadowTint.value as THREE.Color).setHex(mood.grade.shadowTint, THREE.LinearSRGBColorSpace);
    (f.uHighlightTint.value as THREE.Color).setHex(mood.grade.highlightTint, THREE.LinearSRGBColorSpace);
    f.uSaturation.value = mood.grade.saturation;
    f.uContrast.value = mood.grade.contrast;
    f.uVignette.value = mood.grade.vignette;
    this.pass(this.finalMat, null);
    r.info.autoReset = autoReset;
  }

  public dispose(): void {
    this.scene.depthTexture?.dispose();
    this.scene.dispose();
    [...this.down, ...this.up, this.rays, this.ao].forEach((t) => t.dispose());
    [this.aoMat, this.prefilter, this.downMat, this.upMat, this.rayMat, this.finalMat].forEach((m) => m.dispose());
    this.quad.dispose();
  }
}
