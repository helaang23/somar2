import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { QualityPreset, TimeMood } from '../data/types';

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

export interface QualitySpec {
  dpr: number;
  shadowSize: number;
  fogDensity: number;
  maxActiveUnits: number;
  label: string;
}

export function getQualitySpec(preset: QualityPreset): QualitySpec {
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
  const resolved =
    preset === 'auto'
      ? isMobile ? 'medium' : IS_SOFTWARE_GL ? 'medium' : 'high'
      : preset;

  const baseDpr = IS_SOFTWARE_GL ? 1 : Math.min(window.devicePixelRatio || 1, 2);
  switch (resolved) {
    case 'low':
      return { dpr: Math.min(baseDpr, 1), shadowSize: 512, fogDensity: 0.0085, maxActiveUnits: 24, label: 'Low' };
    case 'medium':
      return { dpr: Math.min(baseDpr, 1.35), shadowSize: 1024, fogDensity: 0.0068, maxActiveUnits: 40, label: 'Medium' };
    case 'ultra':
      return { dpr: baseDpr, shadowSize: 2048, fogDensity: 0.0052, maxActiveUnits: 80, label: 'Ultra' };
    case 'high':
    default:
      return { dpr: Math.min(baseDpr, 1.75), shadowSize: 1024, fogDensity: 0.006, maxActiveUnits: 64, label: 'High' };
  }
}

export interface MoodConfig {
  sky: number;
  fog: number;
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  rimColor: number;
  rimIntensity: number;
  exposure: number;
}

export const MOOD_CONFIGS: Record<TimeMood, MoodConfig> = {
  daylight: {
    sky: 0xC8D8E4,
    fog: 0xC9D2C8,
    sunColor: 0xFFF2D6,
    sunIntensity: 2.35,
    sunPos: [48, 76, 40],
    hemiSky: 0xA8C8E8,
    hemiGround: 0x6E644C,
    hemiIntensity: 1.05,
    rimColor: 0xDCE8FF,
    rimIntensity: 0.45,
    exposure: 1.08,
  },
  golden: {
    sky: 0xD8BA8E,
    fog: 0xCBB086,
    sunColor: 0xFFD08A,
    sunIntensity: 2.55,
    sunPos: [62, 34, 42],
    hemiSky: 0xE6C296,
    hemiGround: 0x564834,
    hemiIntensity: 0.95,
    rimColor: 0xFFBC70,
    rimIntensity: 0.6,
    exposure: 1.12,
  },
  sunset: {
    sky: 0x9C654F,
    fog: 0x8C5E4E,
    sunColor: 0xFF9655,
    sunIntensity: 2.25,
    sunPos: [-68, 22, 38],
    hemiSky: 0xC47E6A,
    hemiGround: 0x3C2C22,
    hemiIntensity: 0.85,
    rimColor: 0xFFAE70,
    rimIntensity: 0.72,
    exposure: 1.05,
  },
  night: {
    sky: 0x1A2E3A,
    fog: 0x1B2F3B,
    sunColor: 0x88B4D4,
    sunIntensity: 0.95,
    sunPos: [-36, 52, -32],
    hemiSky: 0x2F5266,
    hemiGround: 0x1F1E1A,
    hemiIntensity: 0.85,
    rimColor: 0xFFB45C,
    rimIntensity: 0.55,
    exposure: 1.02,
  },
  dawn: {
    sky: 0xC8B2B8,
    fog: 0xB8A6A8,
    sunColor: 0xFFCEB0,
    sunIntensity: 2.05,
    sunPos: [58, 28, -46],
    hemiSky: 0xC8C0D6,
    hemiGround: 0x4E4638,
    hemiIntensity: 0.92,
    rimColor: 0xFFD8B8,
    rimIntensity: 0.5,
    exposure: 1.06,
  },
};

export function setupStudioEnvironment(renderer: THREE.WebGLRenderer, scene: THREE.Scene): void {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmrem.dispose();
}

export interface SceneLightRig {
  key: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  rim: THREE.DirectionalLight;
  applyMood: (mood: TimeMood, scene: THREE.Scene, renderer: THREE.WebGLRenderer, fogDensity?: number) => void;
}

export function createLightRig(scene: THREE.Scene, shadowSize = 1024): SceneLightRig {
  const key = new THREE.DirectionalLight(0xFFD08A, 2.5);
  key.position.set(60, 42, 42);
  key.castShadow = !IS_SOFTWARE_GL;
  key.shadow.mapSize.set(shadowSize, shadowSize);
  key.shadow.camera.near = 4;
  key.shadow.camera.far = 220;
  const d = 75;
  key.shadow.camera.left = -d;
  key.shadow.camera.right = d;
  key.shadow.camera.top = d;
  key.shadow.camera.bottom = -d;
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.03;
  scene.add(key);

  const hemi = new THREE.HemisphereLight(0xE6C296, 0x564834, 0.95);
  scene.add(hemi);

  const rim = new THREE.DirectionalLight(0xFFBC70, 0.55);
  rim.position.set(-40, 28, -40);
  scene.add(rim);

  return {
    key,
    hemi,
    rim,
    applyMood(mood: TimeMood, sc: THREE.Scene, renderer: THREE.WebGLRenderer, fogDensity = 0.006) {
      const cfg = MOOD_CONFIGS[mood];
      sc.background = new THREE.Color(cfg.sky);
      sc.fog = new THREE.FogExp2(cfg.fog, fogDensity);
      key.color.setHex(cfg.sunColor);
      key.intensity = cfg.sunIntensity;
      key.position.set(...cfg.sunPos);
      hemi.color.setHex(cfg.hemiSky);
      hemi.groundColor.setHex(cfg.hemiGround);
      hemi.intensity = cfg.hemiIntensity;
      rim.color.setHex(cfg.rimColor);
      rim.intensity = cfg.rimIntensity;
      renderer.toneMappingExposure = cfg.exposure;
    },
  };
}
