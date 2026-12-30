import type { VoiceArchetype } from '../data/types';

export interface Timbre { pitch: number; rate: number; female: boolean }
export const TIMBRE: Record<VoiceArchetype, Timbre> = {
  male_deep: { pitch: 0.8, rate: 0.92, female: false },
  male_young: { pitch: 1.04, rate: 1.03, female: false },
  male_elder: { pitch: 0.88, rate: 0.87, female: false },
  female_noble: { pitch: 1.14, rate: 0.94, female: true },
  female_warm: { pitch: 1.2, rate: 1.0, female: true },
  gruff_bandit: { pitch: 0.74, rate: 1.06, female: false },
};

/** Google's voices on Android are named by letters only; whose they are is known. */
const DROID_MALE = /-x-(ide|dfz|iol|iom|tpd|gbb|gbd|rjs|aub|aud)\b/i;
const DROID_FEMALE = /-x-(idc|idd|sfg|iob|iog|tpc|tpf|gba|gbc|gbg|fis|aua|auc)\b/i;

export interface DroidVoice { name: string; lang: string; quality: number }

/** The phone's voice for this speaker, and how far it has to be bent to pass for one of the right sex. */
export function pickDroid(lang: string, archetype: VoiceArchetype, seed: number, all: DroidVoice[]): { voice: DroidVoice; bend: number } | null {
  const pool = all.filter((v) => v.lang.toLowerCase().startsWith(lang));
  if (!pool.length) return null;
  const { female } = TIMBRE[archetype];
  const fits = pool.filter((v) => (female ? DROID_FEMALE : DROID_MALE).test(v.name));
  if (fits.length) {
    const top = Math.max(...fits.map((v) => v.quality));
    const best = fits.filter((v) => v.quality === top).sort((a, b) => a.name.localeCompare(b.name));
    return { voice: best[(seed >>> 0) % best.length], bend: 1 };
  }
  const known = pool.find((v) => DROID_FEMALE.test(v.name) || DROID_MALE.test(v.name));
  // An unnamed voice is a woman's on nearly every phone
  const woman = known ? DROID_FEMALE.test(known.name) : true;
  return { voice: known ?? pool[0], bend: woman === female ? 1 : female ? 1.3 : 0.78 };
}
