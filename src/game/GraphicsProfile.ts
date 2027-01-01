import type { GameSettings, QualityPreset, TimeMood } from '../data/types';
import type { SkyPalette } from './SkySystem';

/**
 * Every number the renderer reads, in one place. A tier changes values here and nowhere else;
 * scene moods sit below the tiers because they are shared by all of them.
 */
export interface SurfaceProfile {
  /** 0..1 dirt, damp, moss and mud. */
  weather: number;
  /** Relief depth in texture space, march steps and the metres it fades over; steps 0 = off. */
  parallax: { depth: number; steps: number; range: number };
  /** Real normal maps, or the cheaper single-channel bump on Low. */
  normalMaps: boolean;
  /** Fresnel edge light that follows the sun. */
  rim: number;
  /** Wrapped light through skin. */
  skin: number;
  /** Sparkle on steel, snow and water. */
  glint: number;
}
export interface AirProfile {
  /** Share of the full particle budget. */
  particles: number;
  /** Screen-space occlusion: samples 0 = off; radius in metres. */
  ssao: { samples: number; radius: number; strength: number };
  /** Size of the light-march target relative to the canvas. */
  rayScale: number;
  /** Additive sun-shaft planes for tiers without the march. */
  shafts: number;
  /** How far the scattering table replaces the painted sky gradient. */
  scatter: number;
}
export type ToneCurve = 'aces' | 'filmic';

const FX: Record<'low' | 'medium' | 'high' | 'ultra', SurfaceProfile> = {
  low: { weather: 0.5, parallax: { depth: 0, steps: 0, range: 0 }, normalMaps: false, rim: 0.25, skin: 0, glint: 0 },
  medium: { weather: 1, parallax: { depth: 0.028, steps: 6, range: 9 }, normalMaps: true, rim: 0.4, skin: 0.55, glint: 0.6 },
  high: { weather: 1, parallax: { depth: 0.036, steps: 10, range: 18 }, normalMaps: true, rim: 0.5, skin: 0.8, glint: 1 },
  ultra: { weather: 1, parallax: { depth: 0.04, steps: 14, range: 26 }, normalMaps: true, rim: 0.5, skin: 0.8, glint: 1 },
};
const AIR: Record<'low' | 'medium' | 'high' | 'ultra', AirProfile> = {
  low: { particles: 0.25, ssao: { samples: 0, radius: 0, strength: 0 }, rayScale: 0, shafts: 8, scatter: 0 },
  medium: { particles: 0.6, ssao: { samples: 0, radius: 0, strength: 0 }, rayScale: 0, shafts: 14, scatter: 0.35 },
  high: { particles: 1, ssao: { samples: 8, radius: 0.7, strength: 0.75 }, rayScale: 0.25, shafts: 0, scatter: 0.4 },
  ultra: { particles: 1, ssao: { samples: 12, radius: 0.8, strength: 0.8 }, rayScale: 0.25, shafts: 0, scatter: 0.4 },
};

/** Haze that thins with height: density halves about every 45 metres. */
export const FOG_FALLOFF = 0.0155;
/** Near and far planes hug each kind of scene, so depth precision goes where it is needed. */
export const CLIP = { campaign: [1, 460], battle: [0.2, 420], walk: [0.12, 320], indoor: [0.08, 90], studio: [0.1, 60], menu: [0.3, 420] } as const;
/** Field of view in battle: on foot, in the saddle, at full gallop and while aiming. */
export const LENS = { foot: 52, saddle: 5, rushMax: 6, rushGain: 1.1, aim: -9, overhead: 46, damp: 5 } as const;
export const BLOOM = { levels: 5, threshold: 1.05, knee: 0.9 } as const;

/** `?gfx=full` lets a developer look at the complete pipeline on a CPU rasteriser. */
const FORCED = typeof location !== 'undefined' && new URLSearchParams(location.search).get('gfx') === 'full';
export const IS_SOFTWARE_GL = !FORCED && (() => {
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
  /** Sharpest pixel ratio, and how far it may fall when the frame rate needs help. */
  dpr: number;
  dprFloor: number;
  /** Where a device nothing is known about begins; it climbs from there if it can. */
  dprStart?: number;
  /**
   * Built for a phone's tile-based GPU: one pass straight to the screen with the grade folded into
   * the tone curve, cheap texture lookups, and a sun shadow that is not redrawn every frame.
   */
  pocket: boolean;
  /** Frames between two redraws of the sun shadow. */
  shadowEvery: number;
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
  fx: SurfaceProfile;
  air: AirProfile;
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
  // Phones pack two or three pixels into a point: drawing at half of that is what looks blurred
  const cap = mobile ? 2 : 1.5;
  const base = IS_SOFTWARE_GL ? 0.75 : Math.min(window.devicePixelRatio || 1, cap);
  let spec: QualitySpec;
  switch (tier) {
    case 'low':
      spec = {
        tier, dpr: Math.min(base, mobile ? 1.5 : 1), dprFloor: 1, pocket: false, shadowEvery: 1, cascades: 1, shadowSize: 1024, shadowFar: 60, fogDensity: 0.0085, maxActiveUnits: 24, maxFallen: 8,
        grassBlades: 4000, grassRadius: 15, post: false, msaa: 0, raySteps: 0, reflectionScale: 0, reflectionInterval: 1,
        physical: false, richTerrain: false, dustMotes: 0.35, treeCount: 0.55, label: 'Low', fx: FX.low, air: AIR.low,
      };
      break;
    case 'medium':
      spec = {
        tier, dpr: Math.min(base, mobile ? 2 : 1.35), dprFloor: 1, pocket: false, shadowEvery: 1, cascades: 2, shadowSize: 1024, shadowFar: 85, fogDensity: 0.0068, maxActiveUnits: 40, maxFallen: 8,
        grassBlades: 12000, grassRadius: 21, post: true, msaa: 2, raySteps: 0, reflectionScale: 0.35, reflectionInterval: 2,
        physical: false, richTerrain: true, dustMotes: 0.65, treeCount: 0.8, label: 'Medium', fx: FX.medium, air: AIR.medium,
      };
      break;
    case 'ultra':
      spec = {
        tier, dpr: base, dprFloor: 1, pocket: false, shadowEvery: 1, cascades: 3, shadowSize: 2048, shadowFar: 190, fogDensity: 0.0052, maxActiveUnits: 80, maxFallen: 10,
        grassBlades: 48000, grassRadius: 36, post: true, msaa: 4, raySteps: 8, reflectionScale: 0.65, reflectionInterval: 1,
        physical: true, richTerrain: true, dustMotes: 1.4, treeCount: 1.3, label: 'Ultra', fx: FX.ultra, air: AIR.ultra,
      };
      break;
    default:
      spec = {
        tier: 'high', dpr: Math.min(base, mobile ? 2 : 1.75), dprFloor: 1, pocket: false, shadowEvery: 1, cascades: 3, shadowSize: 2048, shadowFar: 125, fogDensity: 0.006, maxActiveUnits: 64, maxFallen: 10,
        grassBlades: 28000, grassRadius: 29, post: true, msaa: 4, raySteps: 6, reflectionScale: 0.5, reflectionInterval: 1,
        physical: true, richTerrain: true, dustMotes: 1, treeCount: 1, label: 'High', fx: FX.high, air: AIR.high,
      };
  }
  if (mobile && tier !== 'ultra') {
    spec = {
      ...spec, pocket: true, dprFloor: Math.min(spec.dpr, 1.2), dprStart: Math.min(spec.dpr, tier === 'high' ? 2 : 1.6), shadowEvery: tier === 'high' ? 2 : 3, post: false, msaa: 0, raySteps: 0, reflectionScale: 0, physical: false,
      cascades: 1, shadowSize: tier === 'low' ? 1024 : 1536, shadowFar: tier === 'high' ? 80 : 62, fogDensity: spec.fogDensity * 0.82,
      maxActiveUnits: tier === 'high' ? 22 : tier === 'medium' ? 13 : 9, maxFallen: 6, grassBlades: tier === 'high' ? 14000 : tier === 'medium' ? 8000 : 3500,
      treeCount: Math.min(spec.treeCount, 0.8), fx: { ...spec.fx, parallax: FX.low.parallax }, air: { ...spec.air, ssao: AIR.low.ssao, shafts: 0, rayScale: 0 },
    };
  }
  // A CPU rasteriser cannot afford any of the multi-pass effects
  if (IS_SOFTWARE_GL) {
    spec = { ...spec, cascades: 0, post: false, msaa: 0, raySteps: 0, reflectionScale: 0, physical: false, richTerrain: false, fx: FX.low, air: { ...AIR.low, shafts: 0 }, grassBlades: Math.min(spec.grassBlades, 4000), grassRadius: 15 };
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
    hemiSky: 0xa8c8e8, hemiGround: 0x6e644c, hemiIntensity: 0.62, envIntensity: 0.8, rimColor: 0xdce8ff, rimIntensity: 0.16, exposure: 1.0,
    volumetric: 0.45, bloom: 0.32, grade: { shadowTint: 0x8896a4, highlightTint: 0x8a8478, saturation: 1.02, contrast: 1.05, vignette: 0.08 },
  },
  golden: {
    sky: { zenith: 0x3f6796, mid: 0xb0b2a4, horizon: 0xeec896, ground: 0x5c4c36, disc: 0xffd494, discPower: 30, mie: 1.35, cloud: 0.62, stars: 0 },
    fog: 0xd8bd92, sunColor: 0xffd6a0, sunIntensity: 3.8, sunPos: [62, 32, 42],
    hemiSky: 0xc2cce0, hemiGround: 0x5c4c38, hemiIntensity: 0.7, envIntensity: 0.86, rimColor: 0xffc078, rimIntensity: 0.22, exposure: 1.08,
    volumetric: 1, bloom: 0.42, grade: { shadowTint: 0x75828c, highlightTint: 0x95846a, saturation: 1.05, contrast: 1.06, vignette: 0.1 },
  },
  sunset: {
    sky: { zenith: 0x34406e, mid: 0xa8706c, horizon: 0xf09a5e, ground: 0x3c2c24, disc: 0xffa45e, discPower: 34, mie: 1.7, cloud: 0.8, stars: 0.1 },
    fog: 0xb97c5c, sunColor: 0xffb07a, sunIntensity: 3.4, sunPos: [-68, 19, 38],
    hemiSky: 0x9a8c9c, hemiGround: 0x443630, hemiIntensity: 0.85, envIntensity: 0.98, rimColor: 0xffae70, rimIntensity: 0.26, exposure: 1.12,
    volumetric: 1.25, bloom: 0.5, grade: { shadowTint: 0x6e7890, highlightTint: 0x9a8066, saturation: 0.94, contrast: 1.04, vignette: 0.12 },
  },
  night: {
    sky: { zenith: 0x0b1a2a, mid: 0x163445, horizon: 0x27505c, ground: 0x10181a, disc: 0xc8dcf0, discPower: 5, mie: 0.35, cloud: 0.45, stars: 0.9 },
    fog: 0x1c3c46, sunColor: 0x8fbada, sunIntensity: 1.15, sunPos: [-36, 52, -32],
    hemiSky: 0x3a6f80, hemiGround: 0x2c3432, hemiIntensity: 1.75, envIntensity: 1.75, rimColor: 0x5f9cb0, rimIntensity: 0.3, exposure: 1.5,
    volumetric: 0.35, bloom: 0.75, grade: { shadowTint: 0x6a868e, highlightTint: 0x8c847a, saturation: 0.95, contrast: 1.03, vignette: 0.14 },
  },
  dawn: {
    sky: { zenith: 0x5a719e, mid: 0xb8a8b8, horizon: 0xf2ceb4, ground: 0x544a40, disc: 0xffd8b4, discPower: 24, mie: 1.2, cloud: 0.7, stars: 0.05 },
    fog: 0xcbb6b0, sunColor: 0xffc8a0, sunIntensity: 3.1, sunPos: [58, 24, -46],
    hemiSky: 0xc8c0d6, hemiGround: 0x4e4638, hemiIntensity: 0.68, envIntensity: 0.86, rimColor: 0xffd8b8, rimIntensity: 0.2, exposure: 1.08,
    volumetric: 1.1, bloom: 0.42, grade: { shadowTint: 0x7c86a0, highlightTint: 0x94847c, saturation: 1, contrast: 1.03, vignette: 0.1 },
  },
};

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
