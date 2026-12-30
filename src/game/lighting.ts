import * as THREE from 'three';
import { CSM } from 'three/addons/csm/CSM.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { TimeMood } from '../data/types';
import { MOOD_CONFIGS, type MoodConfig } from './GraphicsProfile';
import { SkySystem } from './SkySystem';

export { IS_SOFTWARE_GL, MOOD_CONFIGS, getQualitySpec, isMobileViewport, resolveGraphics, type GradeConfig, type MoodConfig, type QualitySpec, type ResolvedQuality } from './GraphicsProfile';

const STREET_FILL: Record<TimeMood, { sky: number; ground: number; power: number }> = {
  daylight: { sky: 0xc2daf0, ground: 0xa08562, power: 2.1 },
  golden: { sky: 0xc4d2e4, ground: 0x987850, power: 1.7 },
  dawn: { sky: 0xc8d0e6, ground: 0x907458, power: 1.6 },
  sunset: { sky: 0x9ea0c0, ground: 0x7c5c46, power: 1.4 },
  night: { sky: 0x4a7c90, ground: 0x3c3a34, power: 1.3 },
};

/** Soft boxes all round, for portraits, icons and the showcase; the open world reflects its own sky. */
export function studioRoom(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const { texture } = pmrem.fromScene(room, 0.04);
  room.dispose();
  pmrem.dispose();
  return texture;
}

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

  public applyMood(mood: TimeMood, renderer: THREE.WebGLRenderer, fogDensity: number, scatter = 0): void {
    const cfg = MOOD_CONFIGS[mood];
    this.mood = cfg;
    this.setSun(cfg.sunColor, cfg.sunIntensity, cfg.sunPos);
    this.scene.environment = this.sky.apply(mood, cfg.sky, this.sunDir, scatter);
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

  /** Narrow streets see little open sky: pale blue from above and warm bounce off the paving keep shade readable. */
  public fillStreet(mood: TimeMood): void {
    const f = STREET_FILL[mood];
    this.hemi.color.setHex(f.sky);
    this.hemi.groundColor.setHex(f.ground);
    this.hemi.intensity = f.power;
  }

  /** Closed interior sets replace the sky with a plain dark backdrop but keep its reflections. */
  public useInterior(color: number, fogDensity: number, envIntensity: number): void {
    this.sky.mesh.visible = false;
    this.scene.background = new THREE.Color(color);
    this.setFog(color, fogDensity);
    // Rooms by candlelight still have to be read on a phone in daylight
    this.scene.environmentIntensity = envIntensity * 1.45;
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

