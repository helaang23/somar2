import * as THREE from 'three';
import { bindWorldUniforms, patchMaterial } from './materials';

const _plane = new THREE.Plane();
const _clip = new THREE.Vector4();
const _q = new THREE.Vector4();
const _dir = new THREE.Vector3();
const _size = new THREE.Vector2();

/** Renders the scene mirrored about a horizontal plane into a half-float target. */
class PlanarReflection {
  public readonly target: THREE.WebGLRenderTarget;
  public readonly matrix = new THREE.Matrix4();
  private readonly cam = new THREE.PerspectiveCamera();
  public ready = false;
  private frame = 0;
  private readonly scale: number;
  private readonly interval: number;

  constructor(scale: number, interval: number) {
    this.scale = scale;
    this.interval = interval;
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: false });
  }

  public render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, level: number, hidden: readonly THREE.Object3D[]): void {
    if (camera.position.y <= level + 0.05) return;
    if (this.frame++ % this.interval !== 0) return;
    renderer.getDrawingBufferSize(_size);
    const w = Math.max(64, Math.round(_size.x * this.scale));
    const h = Math.max(64, Math.round(_size.y * this.scale));
    if (this.target.width !== w || this.target.height !== h) this.target.setSize(w, h);

    // Mirror position, view direction and up vector about y = level
    const c = this.cam;
    camera.getWorldDirection(_dir);
    c.position.set(camera.position.x, 2 * level - camera.position.y, camera.position.z);
    const e = camera.matrixWorld.elements;
    c.up.set(e[4], -e[5], e[6]).negate();
    c.up.negate();
    c.lookAt(c.position.x + _dir.x, c.position.y - _dir.y, c.position.z + _dir.z);
    c.near = camera.near;
    c.far = camera.far;
    c.updateMatrixWorld();
    c.projectionMatrix.copy(camera.projectionMatrix);

    // Texture lookup matrix, before the oblique clip distorts depth
    this.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.matrix.multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);

    // Oblique near plane: nothing under the surface may show in the mirror
    _plane.set(_dir.set(0, 1, 0), -level + 0.03).applyMatrix4(c.matrixWorldInverse);
    _clip.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
    const p = c.projectionMatrix.elements;
    _q.set((Math.sign(_clip.x) + p[8]) / p[0], (Math.sign(_clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    _clip.multiplyScalar(2 / _clip.dot(_q));
    p[2] = _clip.x;
    p[6] = _clip.y;
    p[10] = _clip.z + 1;
    p[14] = _clip.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();

    const was = hidden.map((o) => o.visible);
    hidden.forEach((o) => { o.visible = false; });
    const prevTarget = renderer.getRenderTarget();
    const prevShadow = renderer.shadowMap.autoUpdate;
    // The main pass has already set this frame's cascades up; reuse them
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, c);
    renderer.setRenderTarget(prevTarget);
    renderer.shadowMap.autoUpdate = prevShadow;
    hidden.forEach((o, i) => { o.visible = was[i]; });
    this.ready = true;
  }

  public dispose(): void {
    this.target.dispose();
  }
}

/**
 * Sea surface: world-space ripples, depth-tinted body colour, shoreline foam and a planar mirror.
 * Without the mirror (Low, or toggled off) the baked sky environment supplies the reflection.
 */
export class WaterSurface {
  public readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private mirror: PlanarReflection | null = null;
  private readonly level: number;
  private readonly uniforms = {
    tMirror: { value: null as THREE.Texture | null },
    uMirrorMatrix: { value: new THREE.Matrix4() },
    uMirrorMix: { value: 0 },
    uDrift: { value: new THREE.Vector2() },
    uShallow: { value: new THREE.Color(0x4f9a94) },
    uDeep: { value: new THREE.Color(0x123c52) },
  };

  constructor(opts: { half: number; segments: number; level: number; normalMap: THREE.Texture; ripple: number; depthAt?: (x: number, z: number) => number; /** Waves in rings along the shore; a coarse grid would show them as zigzags. */ rings?: boolean }) {
    this.level = opts.level;
    const geo = new THREE.PlaneGeometry(opts.half * 2, opts.half * 2, opts.segments, opts.segments);
    geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    const depth = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) depth[i] = opts.depthAt ? opts.depthAt(p.getX(i), p.getZ(i)) : 20;
    geo.setAttribute('aDepth', new THREE.BufferAttribute(depth, 1));
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12, metalness: 0, transparent: true });
    patchMaterial(mat, 'water', (shader) => {
      bindWorldUniforms(shader);
      Object.assign(shader.uniforms, this.uniforms, { tRipple: { value: opts.normalMap }, uRings: { value: opts.rings === false ? 0 : 1 }, uRipple: { value: opts.ripple } });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aDepth;\nvarying float vDepth;\nvarying vec3 vW;\nvarying vec4 vMirror;\nuniform mat4 uMirrorMatrix;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDepth = aDepth;\nvW = (modelMatrix * vec4(position, 1.0)).xyz;\nvMirror = uMirrorMatrix * vec4(vW, 1.0);');
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          /* glsl */ `#include <common>
          uniform sampler2D tMirror, tRipple;
          uniform float uRings, uMirrorMix, uRipple, uTime, uWind;
          uniform vec2 uDrift;
          uniform vec3 uShallow, uDeep;
          varying float vDepth;
          varying vec3 vW;
          varying vec4 vMirror;
          vec3 wNormal; float wFoam;`
        )
        .replace(
          '#include <map_fragment>',
          /* glsl */ `
          vec2 wuv = vW.xz + uDrift;
          float wt = uTime * (0.5 + 0.5 * uWind);
          vec2 r1 = texture2D(tRipple, wuv * 0.052 + vec2(0.014, 0.009) * wt).xy * 2.0 - 1.0;
          vec2 r2 = texture2D(tRipple, wuv.yx * 0.121 - vec2(0.011, 0.021) * wt).xy * 2.0 - 1.0;
          vec2 r3 = texture2D(tRipple, wuv * 0.012 + vec2(-0.004, 0.003) * wt).xy * 2.0 - 1.0;
          float calm = 1.0 / (1.0 + length(vViewPosition) * 0.012);
          wNormal = normalize(vec3((r1 + r2 * 0.7 + r3 * 0.9) * uRipple * calm, 1.0).xzy);
          float dep = clamp(vDepth / 3.2, 0.0, 1.0);
          diffuseColor.rgb = mix(uShallow, uDeep, 1.0 - exp(-dep * 3.0));
          float surf = mix(0.42 + r1.x * 0.5 + 0.12 * sin(uTime * 0.9 + (vW.x + vW.z) * 0.8), sin(vDepth * 9.0 - uTime * 1.3 + r1.x * 3.0) * 0.5 + 0.5, uRings);
          wFoam = smoothstep(0.55, 0.05, vDepth) * smoothstep(0.35, 0.9, surf + r2.y * 0.7);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.88), wFoam * 0.8);
          diffuseColor.a = mix(0.35, 0.97, smoothstep(0.0, 0.5, dep));`
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.9, wFoam);')
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(wNormal, 0.0)).xyz);')
        .replace(
          '#include <opaque_fragment>',
          /* glsl */ `
          {
            vec3 toEye = normalize(vViewPosition);
            float fres = 0.03 + 0.97 * pow(1.0 - saturate(dot(normal, toEye)), 5.0);
            vec2 muv = vMirror.xy / vMirror.w + wNormal.xz * 0.11;
            vec3 mir = texture2D(tMirror, clamp(muv, 0.002, 0.998)).rgb;
            // Swap the smooth environment reflection for the mirror, keep the sun's own glitter
            vec3 mirrored = totalDiffuse + reflectedLight.directSpecular + mir * fres;
            outgoingLight = mix(outgoingLight, mirrored, uMirrorMix * (1.0 - wFoam));
            diffuseColor.a = max(diffuseColor.a, fres);
          }
          #include <opaque_fragment>`
        );
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.position.y = opts.level;
    this.mesh.receiveShadow = true;
    this.mesh.name = 'water';
  }

  public setReflection(scale: number, interval: number): void {
    this.mirror?.dispose();
    this.mirror = scale > 0 ? new PlanarReflection(scale, interval) : null;
    this.uniforms.tMirror.value = this.mirror?.target.texture ?? null;
    // The sky environment stands in until the first mirror image exists
    this.uniforms.uMirrorMix.value = 0;
  }

  /** Apparent travel through the ripples, for a moving ship. */
  public drift(x: number, z: number): void {
    this.uniforms.uDrift.value.x += x;
    this.uniforms.uDrift.value.y += z;
  }

  public renderReflection(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, hidden: readonly THREE.Object3D[]): void {
    if (!this.mirror) return;
    this.mirror.render(renderer, scene, camera, this.level, [this.mesh, ...hidden]);
    this.uniforms.uMirrorMatrix.value.copy(this.mirror.matrix);
    this.uniforms.uMirrorMix.value = this.mirror.ready ? 1 : 0;
  }

  public dispose(): void {
    this.mirror?.dispose();
    this.mirror = null;
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
