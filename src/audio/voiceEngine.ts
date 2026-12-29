import { audio } from '../core/audio';
import type { Expression as FaceMood, VoiceArchetype } from '../data/types';
import { getLanguage } from '../i18n/core';

interface Timbre { pitch: number; rate: number; female: boolean }
const TIMBRE: Record<VoiceArchetype, Timbre> = {
  male_deep: { pitch: 0.8, rate: 0.92, female: false },
  male_young: { pitch: 1.04, rate: 1.03, female: false },
  male_elder: { pitch: 0.88, rate: 0.87, female: false },
  female_noble: { pitch: 1.14, rate: 0.94, female: true },
  female_warm: { pitch: 1.2, rate: 1.0, female: true },
  gruff_bandit: { pitch: 0.74, rate: 1.06, female: false },
};
const FEMALE = /female|woman|zira|samantha|victoria|karen|moira|tessa|fiona|susan|hazel|gadis|damayanti|sonia|aria|jenny|libby|serena|google uk english female/i;
const MALE = /\bmale|\bman\b|david|mark|daniel|alex|fred|george|ryan|guy|ardi|thomas|rishi|google uk english male/i;

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/** The same person always speaks at the same pitch and pace. */
export function voiceOf(archetype: VoiceArchetype, seed: number, slider = 0.5): { pitch: number; rate: number } {
  const t = TIMBRE[archetype];
  const j = ((seed >>> 0) % 997) / 997 - 0.5;
  const k = (((seed >>> 0) * 7) % 991) / 991 - 0.5;
  return { pitch: clamp(t.pitch + j * 0.12 + (slider - 0.5) * 0.3, 0.72, 1.3), rate: clamp(t.rate + k * 0.06, 0.85, 1.12) };
}

/** Drops stage directions and markup so only spoken words reach the synthesiser. */
export const spoken = (text: string): string =>
  text.replace(/\*[^*]*\*/g, ' ').replace(/\[[^\]]*\]/g, ' ').replace(/<[^>]*>/g, ' ').replace(/[_#`~|]/g, '').replace(/\s+/g, ' ').trim();

export interface Utterance {
  text: string;
  archetype: VoiceArchetype;
  seed: number;
  slider?: number;
  mood?: FaceMood;
  onEnd?: () => void;
}

/**
 * Speaks through the browser's own voices. Where none exists for the language, or the browser
 * never starts talking, a soft syllable murmur carries the line so mouth and subtitles still move.
 */
class VoiceEngine {
  public enabled = true;
  public speaking = false;
  /** Which path carried the last line. */
  public mode: 'speech' | 'murmur' | 'silent' = 'silent';
  /** Characters spoken so far, for subtitle highlighting. */
  public progress = 0;
  private token = 0;
  private current: Utterance | null = null;
  private startedAt = 0;
  private length = 1;
  private pulse = 0;
  private lastPulseAt = 0;
  private timers: number[] = [];
  private nodes: OscillatorNode[] = [];
  private readonly listeners = new Set<() => void>();

  public subscribe = (f: () => void): (() => void) => {
    this.listeners.add(f);
    return () => { this.listeners.delete(f); };
  };
  private changed(): void { this.listeners.forEach((f) => f()); }

  private synth(): SpeechSynthesis | null {
    return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined' ? window.speechSynthesis : null;
  }

  /** Best installed voice for the active language and the speaker's sex. */
  public pick(archetype: VoiceArchetype, seed: number): SpeechSynthesisVoice | null {
    const all = this.synth()?.getVoices() ?? [];
    const lang = getLanguage();
    const fits = (v: SpeechSynthesisVoice): boolean => (lang === 'id' ? /^(id|in|ms)\b/i.test(v.lang) : /^en\b/i.test(v.lang));
    const pool = all.filter(fits);
    if (!pool.length) return null;
    const female = TIMBRE[archetype].female;
    const right = pool.filter((v) => (female ? FEMALE.test(v.name) && !/\bmale/i.test(v.name.replace(/female/gi, '')) : MALE.test(v.name.replace(/female/gi, '')) && !FEMALE.test(v.name)));
    // British voices suit nobles and elders, any other English the rest
    const regional = lang === 'en' && (archetype === 'female_noble' || archetype === 'male_elder' || archetype === 'male_deep') ? /en[-_]GB/i : lang === 'en' ? /en[-_]US/i : /id/i;
    const from = right.length ? right : pool;
    const near = from.filter((v) => regional.test(v.lang));
    const list = near.length ? near : from;
    return list[(seed >>> 0) % list.length];
  }

  public speak(u: Utterance): void {
    this.stop();
    const text = spoken(u.text);
    const mine = ++this.token;
    this.current = u;
    this.progress = 0;
    if (!this.enabled || !text) {
      this.mode = 'silent';
      return;
    }
    const { pitch, rate } = voiceOf(u.archetype, u.seed, u.slider);
    this.length = Math.max(1, (text.length / 14.5) / rate);
    const synth = this.synth();
    const voice = this.pick(u.archetype, u.seed);
    if (!synth || !voice) {
      this.murmur(text, pitch, rate, mine);
      return;
    }
    const line = new SpeechSynthesisUtterance(text);
    line.voice = voice;
    line.lang = getLanguage() === 'id' ? 'id-ID' : voice.lang.replace('_', '-') || 'en-US';
    line.pitch = pitch;
    line.rate = rate;
    line.volume = audio.speechVolume;
    let started = false;
    line.onstart = () => { if (mine !== this.token) return; started = true; this.begin('speech'); };
    line.onboundary = (e) => { if (mine !== this.token) return; this.progress = e.charIndex; this.pulse = 1; this.lastPulseAt = performance.now(); };
    line.onend = () => { if (mine === this.token) this.finish(); };
    line.onerror = (e) => { if (mine !== this.token || e.error === 'canceled' || e.error === 'interrupted') return; if (started) this.finish(); else this.murmur(text, pitch, rate, mine); };
    try {
      synth.speak(line);
    } catch {
      this.murmur(text, pitch, rate, mine);
      return;
    }
    // Some browsers accept a line and never say it
    this.timers.push(window.setTimeout(() => { if (mine === this.token && !started) { synth.cancel(); this.murmur(text, pitch, rate, mine); } }, 1600));
    this.timers.push(window.setTimeout(() => { if (mine === this.token && this.speaking) this.finish(); }, this.length * 2500 + 5000));
  }

  private begin(mode: 'speech' | 'murmur'): void {
    this.mode = mode;
    this.speaking = true;
    this.startedAt = performance.now();
    audio.duck(true);
    this.changed();
  }
  private finish(): void {
    const u = this.current;
    this.clear();
    this.progress = u ? spoken(u.text).length : 0;
    this.changed();
    u?.onEnd?.();
  }
  private clear(): void {
    this.timers.splice(0).forEach((t) => window.clearTimeout(t));
    this.nodes.splice(0).forEach((n) => { try { n.stop(); } catch { /* already stopped */ } });
    this.speaking = false;
    this.current = null;
    audio.duck(false);
  }

  /** Vowel-like syllable tones at the speaker's pitch. */
  private murmur(text: string, pitch: number, rate: number, mine: number): void {
    if (mine !== this.token) return;
    const syllables = Math.min(90, Math.max(2, (text.match(/[aeiouy]+/gi) ?? []).length));
    const step = 0.155 / rate;
    this.length = syllables * step + 0.2;
    this.begin('murmur');
    const g = audio.graph();
    if (g && g.ctx.state === 'running') {
      const t0 = g.ctx.currentTime + 0.03;
      const base = 128 * pitch;
      for (let i = 0; i < syllables; i++) {
        const at = t0 + i * step;
        const o = g.ctx.createOscillator();
        const f = g.ctx.createBiquadFilter();
        const e = g.ctx.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(base * (1 + Math.sin(i * 1.7) * 0.09 - (i / syllables) * 0.08), at);
        f.type = 'bandpass';
        f.frequency.value = [520, 760, 1050, 640, 880][(text.charCodeAt(i % text.length) + i) % 5];
        f.Q.value = 3.2;
        e.gain.setValueAtTime(0.0001, at);
        e.gain.linearRampToValueAtTime(0.16, at + step * 0.25);
        e.gain.exponentialRampToValueAtTime(0.0001, at + step * 0.95);
        o.connect(f).connect(e).connect(g.voice);
        o.start(at);
        o.stop(at + step);
        this.nodes.push(o);
      }
    }
    const tick = (): void => {
      if (mine !== this.token) return;
      const k = (performance.now() - this.startedAt) / 1000 / this.length;
      this.progress = Math.floor(Math.min(1, k) * text.length);
      if (k >= 1) this.finish();
      else this.timers.push(window.setTimeout(tick, 60));
    };
    tick();
  }

  public stop(): void {
    this.token++;
    const was = this.speaking;
    this.clear();
    try { this.synth()?.cancel(); } catch { /* nothing to cancel */ }
    if (was) this.changed();
  }

  /** Mouth opening right now, 0..1; follows word boundaries where the browser reports them. */
  public jaw(): number {
    if (!this.speaking) return 0;
    const now = performance.now();
    const t = (now - this.startedAt) / 1000;
    if (now - this.lastPulseAt > 90) this.pulse *= 0.86;
    const wave = Math.abs(Math.sin(t * 11.3)) * 0.55 + Math.abs(Math.sin(t * 6.1 + 1)) * 0.35;
    const breath = Math.sin(t * 1.9) > 0.93 ? 0.1 : 1;
    return clamp((wave * 0.8 + this.pulse * 0.3) * breath, 0, 1);
  }
}

export const voice = new VoiceEngine();
