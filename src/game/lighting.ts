import * as THREE from 'three';
import { CSM } from 'three/addons/csm/CSM.js';
import type { GameSettings, QualityPreset, TimeMood } from '../data/types';
import { SkySystem, type SkyPalette } from './SkySystem';

export const IS_SOFTWARE_GL = (() => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
})();

export type ResolvedQuality = Exclude<QualityPreset, 'auto'>;

export interface QualitySpec {
  tier: ResolvedQuality;
  dpr: number;
  /** 0 = no sun shadow, 1 = a single camera-following map, 2+ = cascades. */
  cascades: number;
  shadowSize: number;
  shadowFar: number;
  fogDensity: number;
  maxActiveUnits: number;
  /** Fallen soldiers kept on the field as static meshes. */
  maxFallen: number;
  grassBlades: number;
  grassRadius: number;
  /** HDR pipeline: bloom, volumetric light, grading. */
  post: boolean;
  msaa: number;
  raySteps: number;
  /** Planar reflection resolution relative to the canvas; 0 disables it. */
  reflectionScale: number;
  reflectionInterval: number;
  /** Separate physical materials for cloth sheen and blade anisotropy. */
  physical: boolean;
  /** Triplanar cliffs and two-scale ground detail. */
  richTerrain: boolean;
  dustMotes: number;
  treeCount: number;
  label: string;
}

/** Phones in landscape are wide but short, so the short edge decides. */
export function isMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const shortEdge = Math.min(window.innerWidth, window.innerHeight);
  return window.innerWidth < 768 || (coarse && shortEdge < 820) || shortEdge < 480;
}

export function getQualitySpec(preset: QualityPreset): QualitySpec {
  const mobile = isMobileViewport();
  const tier: ResolvedQuality = preset === 'auto' ? (mobile || IS_SOFTWARE_GL ? 'medium' : 'high') : preset;
  const cap = mobile ? 1.5 : 2;
  const base = IS_SOFTWARE_GL ? 0.75 : Math.min(window.devicePixelRatio || 1, cap);
  let spec: QualitySpec;
  switch (tier) {
    case 'low':
      spec = {
        tier, dpr: Math.min(base, 1), cascades: 1, shadowSize: 1024, shadowFar: 60, fogDensity: 0.0085, maxActiveUnits: 24, maxFallen: 16,
        grassBlades: 4000, grassRadius: 15, post: false, msaa: 0, raySteps: 0, reflectionScale: 0, reflectionInterval: 1,
        physical: false, richTerrain: false, dustMotes: 0.35, treeCount: 0.55, label: 'Low',
      };
      break;
    case 'medium':
      spec = {
        tier, dpr: Math.min(base, 1.35), cascades: 2, shadowSize: 1024, shadowFar: 85, fogDensity: 0.0068, maxActiveUnits: 40, maxFallen: 26,
        grassBlades: 12000, grassRadius: 21, post: true, msaa: 2, raySteps: 14, reflectionScale: 0.35, reflectionInterval: 2,
        physical: false, richTerrain: true, dustMotes: 0.65, treeCount: 0.8, label: 'Medium',
      };
      break;
    case 'ultra':
      spec = {
        tier, dpr: base, cascades: 3, shadowSize: 2048, shadowFar: 190, fogDensity: 0.0052, maxActiveUnits: 80, maxFallen: 60,
        grassBlades: 48000, grassRadius: 36, post: true, msaa: 4, raySteps: 32, reflectionScale: 0.65, reflectionInterval: 1,
        physical: true, richTerrain: true, dustMotes: 1.4, treeCount: 1.3, label: 'Ultra',
      };
      break;
    default:
      spec = {
        tier: 'high', dpr: Math.min(base, 1.75), cascades: 3, shadowSize: 2048, shadowFar: 125, fogDensity: 0.006, maxActiveUnits: 64, maxFallen: 42,
        grassBlades: 28000, grassRadius: 29, post: true, msaa: 4, raySteps: 22, reflectionScale: 0.5, reflectionInterval: 1,
        physical: true, richTerrain: true, dustMotes: 1, treeCount: 1, label: 'High',
      };
  }
  // A CPU rasteriser cannot afford any of the multi-pass effects
  if (IS_SOFTWARE_GL) {
    spec = { ...spec, cascades: 0, post: false, msaa: 0, raySteps: 0, reflectionScale: 0, physical: false, richTerrain: false, grassBlades: Math.min(spec.grassBlades, 4000), grassRadius: 15 };
  }
  return spec;
}

/** Display-referred colour grade, applied after ACES. */
export interface GradeConfig {
  shadowTint: number;
  highlightTint: number;
  saturation: number;
  contrast: number;
  vignette: number;
}

export interface MoodConfig {
  sky: SkyPalette;
  fog: number;
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  envIntensity: number;
  rimColor: number;
  rimIntensity: number;
  exposure: number;
  /** Strength of sun shafts and forward-scattered haze. */
  volumetric: number;
  bloom: number;
  grade: GradeConfig;
}

export const MOOD_CONFIGS: Record<TimeMood, MoodConfig> = {
  daylight: {
    sky: { zenith: 0x2f64a8, mid: 0x86b0d6, horizon: 0xcfdce0, ground: 0x6a644e, disc: 0xfff3d8, discPower: 26, mie: 0.75, cloud: 0.75, stars: 0 },
    fog: 0xc3d0d4, sunColor: 0xfff1d8, sunIntensity: 3.5, sunPos: [48, 70, 40],
    hemiSky: 0xa8c8e8, hemiGround: 0x6e644c, hemiIntensity: 0.35, envIntensity: 0.62, rimColor: 0xdce8ff, rimIntensity: 0.16, exposure: 0.86,
    volumetric: 0.45, bloom: 0.32, grade: { shadowTint: 0x8896a4, highlightTint: 0x8a8478, saturation: 1.02, contrast: 1.05, vignette: 0.2 },
  },
  golden: {
    sky: { zenith: 0x3f6796, mid: 0xb0b2a4, horizon: 0xeec896, ground: 0x5c4c36, disc: 0xffd494, discPower: 30, mie: 1.35, cloud: 0.62, stars: 0 },
    fog: 0xd8bd92, sunColor: 0xffcb86, sunIntensity: 3.9, sunPos: [62, 32, 42],
    hemiSky: 0xd6c4a4, hemiGround: 0x564834, hemiIntensity: 0.28, envIntensity: 0.6, rimColor: 0xffc078, rimIntensity: 0.22, exposure: 0.88,
    volumetric: 1, bloom: 0.42, grade: { shadowTint: 0x75828c, highlightTint: 0x95846a, saturation: 1.05, contrast: 1.06, vignette: 0.26 },
  },
  sunset: {
    sky: { zenith: 0x34406e, mid: 0xa8706c, horizon: 0xf09a5e, ground: 0x3c2c24, disc: 0xffa45e, discPower: 34, mie: 1.7, cloud: 0.8, stars: 0.1 },
    fog: 0xb97c5c, sunColor: 0xffb07a, sunIntensity: 3.4, sunPos: [-68, 19, 38],
    hemiSky: 0x9a8c9c, hemiGround: 0x443630, hemiIntensity: 0.42, envIntensity: 0.72, rimColor: 0xffae70, rimIntensity: 0.26, exposure: 0.9,
    volumetric: 1.25, bloom: 0.5, grade: { shadowTint: 0x6e7890, highlightTint: 0x9a8066, saturation: 0.94, contrast: 1.04, vignette: 0.3 },
  },
  night: {
    sky: { zenith: 0x0b1a2a, mid: 0x163445, horizon: 0x27505c, ground: 0x10181a, disc: 0xc8dcf0, discPower: 5, mie: 0.35, cloud: 0.45, stars: 0.9 },
    fog: 0x1c3c46, sunColor: 0x8fbada, sunIntensity: 1.15, sunPos: [-36, 52, -32],
    hemiSky: 0x3a6f80, hemiGround: 0x2c3432, hemiIntensity: 1.15, envIntensity: 1.25, rimColor: 0x5f9cb0, rimIntensity: 0.3, exposure: 1.18,
    volumetric: 0.35, bloom: 0.75, grade: { shadowTint: 0x6a868e, highlightTint: 0x8c847a, saturation: 0.95, contrast: 1.03, vignette: 0.34 },
  },
  dawn: {
    sky: { zenith: 0x5a719e, mid: 0xb8a8b8, horizon: 0xf2ceb4, ground: 0x544a40, disc: 0xffd8b4, discPower: 24, mie: 1.2, cloud: 0.7, stars: 0.05 },
    fog: 0xcbb6b0, sunColor: 0xffc8a0, sunIntensity: 3.1, sunPos: [58, 24, -46],
    hemiSky: 0xc8c0d6, hemiGround: 0x4e4638, hemiIntensity: 0.32, envIntensity: 0.64, rimColor: 0xffd8b8, rimIntensity: 0.2, exposure: 0.9,
    volumetric: 1.1, bloom: 0.42, grade: { shadowTint: 0x7c86a0, highlightTint: 0x94847c, saturation: 1, contrast: 1.03, vignette: 0.24 },
  },
};

type CompileHook = THREE.Material['onBeforeCompile'];

/**
 * Sun, fill and sky as one unit. The sun is either a set of CSM cascades or one
 * camera-following directional light; callers only ever talk to `setSun`.
 */
export class SceneLighting {
  public readonly hemi: THREE.HemisphereLight;
  public readonly rim: THREE.DirectionalLight;
  public readonly sky: SkySystem;
  public readonly sunDir = new THREE.Vector3(0.6, 0.5, 0.5).normalize();
  public readonly sunColor = new THREE.Color(0xffffff);
  public sunIntensity = 1;
  public mood: MoodConfig = MOOD_CONFIGS.golden;

  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly key: THREE.DirectionalLight;
  private csm: CSM | null = null;
  private cascades = 0;
  private shadowSize = 0;
  private shadowFar = 0;
  /** Materials routed through CSM, with the hook they had before. */
  private readonly routed = new Map<THREE.Material, { hook: CompileHook; onDispose: () => void }>();
  /** Last compiled shader per material: CSM strips its uniforms on teardown, but the program lives on. */
  private readonly compiled = new WeakMap<THREE.Material, THREE.WebGLProgramParametersWithUniforms>();
  private frustumKey = '';

  constructor(private readonly renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.scene = scene;
    this.camera = camera;
    this.sky = new SkySystem(renderer);
    scene.add(this.sky.mesh);

    this.key = new THREE.DirectionalLight(0xffffff, 3);
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.04;
    scene.add(this.key, this.key.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.4);
    scene.add(this.hemi);
    this.rim = new THREE.DirectionalLight(0xffffff, 0.2);
    this.rim.position.set(-40, 28, -40);
    scene.add(this.rim);
  }

  public get hasCascades(): boolean {
    return this.csm !== null;
  }

  public get castsShadows(): boolean {
    return this.csm !== null || this.key.castShadow;
  }

  /** (Re)builds the sun shadows for a preset. Cheap when nothing changed. */
  public configure(cascades: number, shadowSize: number, shadowFar: number): void {
    if (cascades === this.cascades && shadowSize === this.shadowSize && shadowFar === this.shadowFar) return;
    this.teardownCsm();
    this.cascades = cascades;
    this.shadowSize = shadowSize;
    this.shadowFar = shadowFar;
    this.key.shadow.map?.dispose();
    this.key.shadow.map = null;
    if (cascades >= 2) {
      this.key.visible = false;
      this.key.castShadow = false;
      this.csm = new CSM({
        camera: this.camera,
        parent: this.scene,
        cascades,
        maxFar: shadowFar,
        mode: 'practical',
        shadowMapSize: shadowSize,
        shadowBias: -0.0003,
        lightDirection: this.sunDir.clone().negate(),
        lightIntensity: this.sunIntensity,
        lightMargin: 70,
        lightFar: 420,
      });
      this.csm.fade = true;
      this.csm.lights.forEach((l, i) => {
        l.shadow.normalBias = 0.025 + i * 0.03;
      });
      this.csm.updateFrustums();
      this.frustumKey = '';
      this.syncSun();
      this.adopt(this.scene);
    } else {
      this.key.visible = true;
      this.key.castShadow = cascades === 1;
      this.key.shadow.mapSize.set(shadowSize, shadowSize);
      const cam = this.key.shadow.camera;
      const r = shadowFar * 0.5;
      cam.left = -r;
      cam.right = r;
      cam.top = r;
      cam.bottom = -r;
      cam.near = 1;
      cam.far = 260;
      cam.updateProjectionMatrix();
      this.syncSun();
    }
  }

  public setSun(color: number, intensity: number, dir: THREE.Vector3 | [number, number, number]): void {
    this.sunColor.setHex(color);
    this.sunIntensity = intensity;
    if (Array.isArray(dir)) this.sunDir.set(...dir);
    else this.sunDir.copy(dir);
    this.sunDir.normalize();
    this.syncSun();
  }

  public applyMood(mood: TimeMood, renderer: THREE.WebGLRenderer, fogDensity: number): void {
    const cfg = MOOD_CONFIGS[mood];
    this.mood = cfg;
    this.setSun(cfg.sunColor, cfg.sunIntensity, cfg.sunPos);
    this.scene.environment = this.sky.apply(mood, cfg.sky, this.sunDir);
    this.scene.environmentIntensity = cfg.envIntensity;
    this.scene.background = null;
    this.sky.mesh.visible = true;
    this.setFog(cfg.fog, fogDensity);
    this.hemi.color.setHex(cfg.hemiSky);
    this.hemi.groundColor.setHex(cfg.hemiGround);
    this.hemi.intensity = cfg.hemiIntensity;
    this.rim.color.setHex(cfg.rimColor);
    this.rim.intensity = cfg.rimIntensity;
    renderer.toneMappingExposure = cfg.exposure;
  }

  /** Closed interior sets replace the sky with a plain dark backdrop but keep its reflections. */
  public useInterior(color: number, fogDensity: number, envIntensity: number): void {
    this.sky.mesh.visible = false;
    this.scene.background = new THREE.Color(color);
    this.setFog(color, fogDensity);
    this.scene.environmentIntensity = envIntensity;
  }

  private setFog(color: number, density: number): void {
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(color);
      this.scene.fog.density = density;
    } else {
      this.scene.fog = new THREE.FogExp2(color, density);
    }
  }

  private syncSun(): void {
    this.key.color.copy(this.sunColor);
    this.key.intensity = this.sunIntensity;
    if (!this.csm) return;
    this.csm.lightDirection.copy(this.sunDir).negate();
    this.csm.lightIntensity = this.sunIntensity;
    this.csm.lights.forEach((l) => {
      l.color.copy(this.sunColor);
      l.intensity = this.sunIntensity;
    });
  }

  /** Every lit material must pass through here, or it would receive each cascade light in full. */
  public adopt(root: THREE.Object3D): void {
    if (!this.csm) return;
    root.traverse((obj) => {
      const mat = (obj as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (!mat) return;
      if (Array.isArray(mat)) mat.forEach((m) => this.route(m));
      else this.route(mat);
    });
  }

  private route(material: THREE.Material): void {
    const lit = material as THREE.MeshStandardMaterial;
    const isLit = lit.isMeshStandardMaterial || (material as THREE.MeshLambertMaterial).isMeshLambertMaterial;
    if (!this.csm || !isLit || this.routed.has(material)) return;
    const hook = material.onBeforeCompile;
    this.csm.setupMaterial(material);
    const csmHook = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      this.compiled.set(material, shader);
      csmHook.call(material, shader, renderer);
      hook.call(material, shader, renderer);
    };
    material.needsUpdate = true;
    const known = this.compiled.get(material);
    if (known) csmHook.call(material, known, this.renderer);
    const onDispose = (): void => {
      material.removeEventListener('dispose', onDispose);
      this.csm?.shaders.delete(material);
      this.routed.delete(material);
    };
    material.addEventListener('dispose', onDispose);
    this.routed.set(material, { hook, onDispose });
  }

  /** Call once per frame after the camera moved. */
  public update(elapsed: number, focus: THREE.Vector3): void {
    this.sky.update(elapsed);
    if (this.csm) {
      const cam = this.camera;
      const key = `${cam.fov}|${cam.aspect.toFixed(4)}|${cam.near}|${cam.far}`;
      if (key !== this.frustumKey) {
        this.frustumKey = key;
        this.csm.updateFrustums();
      }
      cam.updateMatrixWorld();
      this.csm.update();
      return;
    }
    // Snap the single map to whole texels so shadow edges do not crawl
    const step = this.shadowFar / Math.max(1, this.shadowSize);
    const snap = (v: number): number => Math.round(v / (step * 8)) * step * 8;
    this.key.target.position.set(snap(focus.x), snap(focus.y), snap(focus.z));
    this.key.position.copy(this.sunDir).multiplyScalar(120).add(this.key.target.position);
  }

  private teardownCsm(): void {
    if (!this.csm) return;
    const csm = this.csm;
    this.csm = null;
    csm.remove();
    csm.lights.forEach((l) => l.dispose());
    csm.dispose();
    this.routed.forEach(({ hook, onDispose }, material) => {
      material.removeEventListener('dispose', onDispose);
      material.onBeforeCompile = hook;
      material.needsUpdate = true;
    });
    this.routed.clear();
  }

  public dispose(): void {
    this.teardownCsm();
    this.key.shadow.map?.dispose();
    this.sky.dispose();
    this.scene.environment = null;
    [this.key, this.key.target, this.hemi, this.rim].forEach((o) => this.scene.remove(o));
    this.key.dispose();
    this.hemi.dispose();
    this.rim.dispose();
  }
}

/** Applies the player's live graphics toggles on top of the preset. */
export function resolveGraphics(settings: GameSettings): QualitySpec {
  const spec = getQualitySpec(settings.quality);
  const cascades = settings.csmShadows ? spec.cascades : Math.min(1, spec.cascades);
  return {
    ...spec,
    cascades,
    grassBlades: Math.round(spec.grassBlades * settings.grassDensity),
    reflectionScale: settings.planarReflections ? spec.reflectionScale : 0,
  };
}
