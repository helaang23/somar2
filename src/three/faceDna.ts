import type { CharacterAppearance, CultureId, FaceDNA, VoiceArchetype } from '../data/types';

export const SKIN_PALETTE = [0xf0cfb4, 0xe3b998, 0xd9b091, 0xcfa07c, 0xc49a78, 0xb5825c, 0xab7a58, 0x966846, 0x8a5e40, 0x6e4730, 0x55351f, 0x3f281a];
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
    jawWidth: f ? 0.32 : 0.55, chinWidth: f ? 0.36 : 0.52, browThickness: f ? 0.32 : 0.55, eyeSize: f ? 0.62 : 0.48, upperLip: f ? 0.62 : 0.42, lowerLip: f ? 0.64 : 0.46, build: f ? 0.4 : 0.5, height: f ? 0.4 : 0.55, noseWidth: f ? 0.38 : 0.5,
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

const CULTURE_TONES: Record<CultureId, { skin: [number, number]; hair: number[]; iris: number[]; hairStyles: number[]; beards: number[] }> = {
  aurelia: { skin: [2, 6], hair: [0, 1, 2, 3], iris: [0, 1, 2, 3], hairStyles: [1, 2, 3, 8, 11], beards: [0, 0, 1, 2, 3] },
  brevand: { skin: [0, 4], hair: [2, 3, 4, 5, 7], iris: [1, 3, 5, 6], hairStyles: [1, 3, 4, 8, 11], beards: [0, 1, 2, 4, 5] },
  qazari: { skin: [5, 10], hair: [0, 0, 1], iris: [0, 0, 1, 9], hairStyles: [1, 2, 3, 11], beards: [2, 3, 5, 5] },
  gaeloc: { skin: [0, 3], hair: [3, 7, 8, 2], iris: [3, 4, 5, 6], hairStyles: [3, 4, 6, 7], beards: [0, 1, 4, 5] },
  volgrad: { skin: [0, 3], hair: [2, 4, 5, 6], iris: [5, 6, 7, 8], hairStyles: [1, 4, 8, 10], beards: [5, 5, 6, 2] },
  khorgan: { skin: [3, 7], hair: [0, 0, 1], iris: [0, 0, 1], hairStyles: [0, 6, 9, 10], beards: [0, 3, 4, 4] },
  skarheim: { skin: [0, 2], hair: [4, 5, 6, 7], iris: [5, 6, 7, 8], hairStyles: [4, 6, 7, 10], beards: [5, 6, 7, 7] },
};

/** The same seed always gives the same face, on the map, in dialogue and in the encyclopedia. */
export function faceFromSeed(seed: number, culture: CultureId, gender: FaceDNA['gender'], age?: number): FaceDNA {
  const r = rng(seed ^ hashSeed(culture));
  const f = defaultFace(gender);
  const c = CULTURE_TONES[culture];
  const pick = <T,>(a: readonly T[]): T => a[Math.floor(r() * a.length)];
  ALL_SLIDERS.forEach((k) => {
    // Sum of two draws keeps most faces near the average and lets a few be striking
    if (k !== 'age') f[k] = Math.max(0.04, Math.min(0.96, f[k] + (r() + r() - 1) * 0.42));
  });
  f.age = age ?? Math.round(22 + r() * 40);
  f.skinTone = Math.round(c.skin[0] + r() * (c.skin[1] - c.skin[0]));
  f.hairColor = pick(c.hair);
  f.beardColor = f.hairColor;
  f.browColor = f.hairColor;
  f.irisColor = pick(c.iris);
  f.browStyle = Math.floor(r() * 6);
  f.hairStyle = gender === 'female' ? pick([3, 4, 5, 7, 4]) : pick(c.hairStyles);
  f.beardStyle = gender === 'female' ? 0 : pick(c.beards);
  f.marking = r() < 0.16 ? 1 + Math.floor(r() * (MARKINGS.length - 1)) : 0;
  f.sclera = 0.5;
  f.voiceArchetype = gender === 'female' ? (r() < 0.5 ? 'female_noble' : 'female_warm') : f.age > 52 ? 'male_elder' : r() < 0.55 ? 'male_deep' : 'male_young';
  return f;
}

export function appearanceOf(dna: FaceDNA): CharacterAppearance {
  return { gender: dna.gender, skinTone: dna.skinTone, build: 0.85 + dna.build * 0.33, hairStyle: dna.hairStyle, beardStyle: dna.beardStyle, hairColor: `#${HAIR_PALETTE[dna.hairColor].toString(16).padStart(6, '0')}`, age: dna.age, dna };
}
/** Overall body scale used by the rig. */
export const bodyScale = (dna: FaceDNA): number => {
  const { age, height, gender } = safeFace(dna);
  // The whole woman is slighter, head included, so her figure keeps the same number of heads
  return (age < 16 ? 0.55 + age * 0.026 : 0.945 + height * 0.11) * (gender === 'female' ? lerpAge(age) : 1);
};
const lerpAge = (age: number): number => 1 - 0.05 * Math.min(1, Math.max(0, (age - 10) / 6));
