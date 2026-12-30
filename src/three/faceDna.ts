import { CULTURE_PROFILES, draw, mostly, weighted, type CultureProfile, type MorphKey, type MorphRange } from '../data/cultureProfiles';
import type { CharacterAppearance, CultureId, FaceDNA, VoiceArchetype } from '../data/types';

export const SKIN_PALETTE = [0xf0cfb4, 0xe3b998, 0xd9b091, 0xcfa07c, 0xc49a78, 0xb5825c, 0xab7a58, 0x966846, 0x8a5e40, 0x6e4730, 0x55351f, 0x3f281a,
  // Olive, tanned and rosy tones, added at the end because saves keep the index
  0xead0ae, 0xdcbd94, 0xc8a376, 0xb08a5c, 0x9a6f45, 0x7d5434, 0x613f28, 0xf3d8c6, 0xe6c3ab];
export const HAIR_PALETTE = [0x17110e, 0x261b14, 0x3a2618, 0x5a3c22, 0x7a5a36, 0xa07a46, 0xc9a566, 0x8a3b1c, 0x5e2413, 0x8d8780, 0xd9d4cc];
export const IRIS_PALETTE = [0x4a3018, 0x6b4a26, 0x8a6a34, 0x5a6a3a, 0x3f6b4a, 0x4a6272, 0x5c86a8, 0x7f8f98, 0x3a4a78, 0x8a5a20];
export const HAIR_STYLES = ['bald', 'short', 'slicked', 'wavy', 'long', 'bun', 'warrior_braids', 'braided', 'bowl', 'topknot', 'shaved_sides', 'curly'] as const;
export const BEARD_STYLES = ['none', 'stubble', 'short', 'goatee', 'moustache', 'full', 'forked', 'braided', 'sideburns'] as const;
export const BROW_STYLES = ['arched', 'thick', 'straight', 'furrowed', 'thin', 'bushy'] as const;
export const MARKINGS = ['none', 'scar_brow', 'scar_cheek', 'scar_nose', 'tattoo_lines', 'tattoo_spiral', 'paint_band', 'paint_streaks'] as const;
export const VOICES: VoiceArchetype[] = ['male_deep', 'male_young', 'male_elder', 'female_noble', 'female_warm', 'gruff_bandit'];

/** Every slider of the editor, grouped by tab. All run 0..1 except age. */
export const FACE_SLIDERS = {
  body: ['height', 'build', 'muscle', 'age'],
  shape: ['faceWidth', 'jawWidth', 'jawAngle', 'chinLength', 'chinWidth', 'chinProtrusion', 'cheekHeight', 'cheekDepth', 'foreheadHeight'],
  eyes: ['eyeSize', 'eyeWidth', 'eyeSpacing', 'eyeHeight', 'eyeTilt', 'eyeDepth', 'eyelid', 'sclera'],
  brows: ['browHeight', 'browTilt', 'browThickness', 'browSpacing'],
  nose: ['noseLength', 'noseWidth', 'noseBridge', 'noseTip', 'nostril', 'noseAngle'],
  mouth: ['mouthWidth', 'mouthHeight', 'upperLip', 'lowerLip', 'mouthCorner', 'earSize', 'earAngle', 'earHeight'],
  hair: ['markingOpacity', 'voicePitch'],
} as const satisfies Record<string, readonly (keyof FaceDNA)[]>;

type SliderKey = (typeof FACE_SLIDERS)[keyof typeof FACE_SLIDERS][number];
export const ALL_SLIDERS = Object.values(FACE_SLIDERS).flat() as SliderKey[];

/** A face no save, seed or slider can push past what the sculpt was made for. */
export function safeFace(d: FaceDNA): FaceDNA {
  let out: FaceDNA | null = null;
  for (const k of ALL_SLIDERS) {
    const v = d[k];
    const [lo, hi] = k === 'age' ? [4, 80] : [0, 1];
    const w = Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : k === 'age' ? 30 : 0.5;
    if (w !== v) (out ??= { ...d })[k] = w;
  }
  return out ?? d;
}

export function defaultFace(gender: FaceDNA['gender'] = 'male'): FaceDNA {
  const mid = Object.fromEntries(ALL_SLIDERS.map((k) => [k, 0.5])) as Record<SliderKey, number>;
  const f = gender === 'female';
  return {
    ...mid, gender, age: 24, skinTone: 3, irisColor: 1, browStyle: f ? 0 : 2, browColor: 2, hairStyle: f ? 4 : 1, hairColor: 2, beardStyle: 0, beardColor: 2, marking: 0, markingOpacity: 0.8,
    jawWidth: f ? 0.32 : 0.55, chinWidth: f ? 0.36 : 0.52, browThickness: f ? 0.32 : 0.55, eyeSize: f ? 0.62 : 0.48, upperLip: f ? 0.62 : 0.42, lowerLip: f ? 0.64 : 0.46, build: f ? 0.4 : 0.5, height: f ? 0.56 : 0.54, noseWidth: f ? 0.38 : 0.5,
    voiceArchetype: f ? 'female_warm' : 'male_young',
  };
}

export const hashSeed = (text: string): number => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
};
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MID = 0.14;
const LIMIT: readonly [number, number] = [0.08, 0.92];
/** Builds by class, as centre of the slider and matching muscle. */
const BUILDS = { lean: [0.28, 0.42], athletic: [0.5, 0.6], sturdy: [0.72, 0.56] } as const;
const styleIndex = (list: readonly string[], id: string): number => Math.max(0, list.indexOf(id));
const shiftOf = (p: CultureProfile, k: SliderKey): MorphRange => p.facialMorphRanges[k as MorphKey] ?? { shift: 0, stdDev: MID };

/** The same seed always gives the same face, on the map, in dialogue and in the encyclopedia. */
export function faceFromSeed(seed: number, culture: CultureId, gender: FaceDNA['gender'], age?: number): FaceDNA {
  const r = rng(seed ^ hashSeed(culture));
  const p = CULTURE_PROFILES[culture];
  const f = defaultFace(gender);
  const style = p.hairAndBeardStyles;
  ALL_SLIDERS.forEach((k) => {
    if (k === 'age' || k === 'height') return;
    const m = shiftOf(p, k);
    f[k] = draw({ mean: Math.min(0.85, Math.max(0.15, f[k] + m.shift)), stdDev: m.stdDev, min: LIMIT[0], max: LIMIT[1] }, r);
  });
  const b = p.buildWeights;
  const [build, muscle] = BUILDS[weighted([['lean', b.lean], ['athletic', b.athletic], ['sturdy', b.sturdy]] as const, r())];
  f.build = draw({ mean: build - (gender === 'female' ? 0.07 : 0), stdDev: 0.07, min: LIMIT[0], max: LIMIT[1] }, r);
  f.muscle = draw({ mean: muscle - (gender === 'female' ? 0.12 : 0), stdDev: 0.1, min: LIMIT[0], max: LIMIT[1] }, r);
  f.height = heightSlider(draw(p.heightRangeCm[gender], r), gender);
  f.age = age ?? Math.round(22 + r() * 40);
  f.skinTone = weighted(p.skinTonePalette.map((x) => [x.tone, x.weight] as const), r());
  f.hairColor = weighted(p.hairAndEyePalettes.hair, r());
  f.browColor = f.hairColor;
  // Some are grey at fifty, some keep their colour to the grave
  const grey = p.hairAndEyePalettes.greyWeight * Math.min(1, Math.max(0, (f.age - 40) / 30));
  if (r() < grey) f.hairColor = f.age > 60 && r() < 0.6 ? 10 : 9;
  f.beardColor = f.hairColor;
  f.irisColor = weighted(p.hairAndEyePalettes.eyes, r());
  f.browStyle = gender === 'female' && r() < 0.6 ? (r() < 0.6 ? 0 : 4) : styleIndex(BROW_STYLES, weighted(style.brows, r()));
  f.hairStyle = styleIndex(HAIR_STYLES, weighted(style[gender], r()));
  f.beardStyle = gender === 'female' || f.age < 17 ? 0 : styleIndex(BEARD_STYLES, weighted(style.beards, r()));
  f.marking = f.age < 17 ? 0 : styleIndex(MARKINGS, weighted(style.markings, r()));
  f.sclera = 0.5;
  f.voiceArchetype = gender === 'female' ? (r() < 0.5 ? 'female_noble' : 'female_warm') : f.age > 52 ? 'male_elder' : r() < 0.55 ? 'male_deep' : 'male_young';
  return f;
}

/** The middle of a people: where the creation screen starts before anyone touches a slider. */
export function presetFace(culture: CultureId, gender: FaceDNA['gender']): FaceDNA {
  const p = CULTURE_PROFILES[culture];
  const f = defaultFace(gender);
  const style = p.hairAndBeardStyles;
  ALL_SLIDERS.forEach((k) => { if (k !== 'age') f[k] = Math.min(LIMIT[1], Math.max(LIMIT[0], f[k] + (p.facialMorphRanges[k as MorphKey]?.shift ?? 0))); });
  const b = p.buildWeights;
  f.build = (b.lean * BUILDS.lean[0] + b.athletic * BUILDS.athletic[0] + b.sturdy * BUILDS.sturdy[0]) / (b.lean + b.athletic + b.sturdy) - (gender === 'female' ? 0.07 : 0);
  f.height = heightSlider(p.heightRangeCm[gender].mean, gender);
  f.skinTone = mostly(p.skinTonePalette.map((x) => [x.tone, x.weight] as const));
  f.hairColor = f.browColor = f.beardColor = mostly(p.hairAndEyePalettes.hair);
  f.irisColor = mostly(p.hairAndEyePalettes.eyes);
  f.browStyle = gender === 'female' ? 0 : styleIndex(BROW_STYLES, mostly(style.brows));
  f.hairStyle = styleIndex(HAIR_STYLES, mostly(style[gender]));
  f.beardStyle = gender === 'female' ? 0 : styleIndex(BEARD_STYLES, mostly(style.beards));
  return f;
}
/** Swaps the face underneath (`was`) for another. Whatever the player has set by hand since stays as it is. */
export function rebase(d: FaceDNA, was: FaceDNA, next: FaceDNA): FaceDNA {
  const kept = Object.fromEntries(Object.entries(d).filter(([k, v]) => k !== 'gender' && v !== was[k as keyof FaceDNA]));
  return { ...next, ...kept, gender: next.gender };
}

/** Ranks share a handful of heads per kind of soldier; these are how many. */
export const HEADS = 3;
/** One soldier's head. The heads of a kind are spread across the people's complexions, darkest to fairest. */
export function soldierFace(culture: CultureId, kind: string, head: number, gender: FaceDNA['gender'] = 'male'): FaceDNA {
  const seed = hashSeed(`${kind}|${head}`);
  const d = faceFromSeed(seed, culture, gender, 21 + (seed % 27));
  const u = (head % HEADS + 0.1 + 0.8 * rng(seed + 1)()) / HEADS;
  d.skinTone = weighted([...CULTURE_PROFILES[culture].skinTonePalette].sort((a, b) => luminance(SKIN_PALETTE[a.tone]) - luminance(SKIN_PALETTE[b.tone])).map((x) => [x.tone, x.weight] as const), u);
  return { ...d, marking: 0 };
}
/** A soldier's own height, from the man's number rather than chance, against the 1.80 m base body. */
export const soldierScale = (culture: CultureId, seed: number): number => draw(CULTURE_PROFILES[culture].heightRangeCm.male, rng(seed ^ 0x5bd1e995)) / BASE_CM.male;
export const luminance = (hex: number): number => 0.3 * (hex >> 16) + 0.59 * ((hex >> 8) & 255) + 0.11 * (hex & 255);

export function appearanceOf(dna: FaceDNA): CharacterAppearance {
  return { gender: dna.gender, skinTone: dna.skinTone, build: 0.85 + dna.build * 0.33, hairStyle: dna.hairStyle, beardStyle: dna.beardStyle, hairColor: `#${HAIR_PALETTE[dna.hairColor].toString(16).padStart(6, '0')}`, age: dna.age, dna };
}
/** Height of the unscaled base body, sole to crown, and what the two ends of the height slider mean. */
const BASE_CM = { male: 179.9, female: 178.9 } as const;
const HEIGHT_CM = { male: [152, 204], female: [140, 190] } as const;
export const heightCm = (d: Pick<FaceDNA, 'height' | 'gender'>): number => HEIGHT_CM[d.gender][0] + d.height * (HEIGHT_CM[d.gender][1] - HEIGHT_CM[d.gender][0]);
export const heightSlider = (cm: number, gender: FaceDNA['gender']): number => Math.min(1, Math.max(0, (cm - HEIGHT_CM[gender][0]) / (HEIGHT_CM[gender][1] - HEIGHT_CM[gender][0])));
/** Overall body scale used by the rig. */
export const bodyScale = (dna: FaceDNA): number => {
  const d = safeFace(dna);
  const grown = heightCm(d) / BASE_CM[d.gender];
  // Children grow towards the height they will have
  return d.age < 16 ? grown * (0.5 + d.age * 0.0308) : grown;
};
