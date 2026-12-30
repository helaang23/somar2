import { audio } from '../core/audio';
import type { Expression as FaceMood, VoiceArchetype } from '../data/types';
import { getLanguage } from '../i18n/core';
import { pickDroid, TIMBRE, type DroidVoice } from './voices';

const FEMALE = /female|woman|zira|samantha|victoria|karen|moira|tessa|fiona|susan|hazel|gadis|damayanti|sonia|aria|jenny|libby|serena|google uk english female/i;
const MALE = /\bmale|\bman\b|david|mark|daniel|alex|fred|george|ryan|guy|ardi|thomas|rishi|google uk english male/i;

/** What the Android app offers in place of speechSynthesis, which a WebView lacks (android/src/…/Voice.java). */
interface Droid {
  voices(): string;
  speak(id: string, text: string, name: string, lang: string, pitch: number, rate: number, volume: number): boolean;
  stop(): void;
}
interface Bridged extends Window { SolmarVoice?: Droid; __solmarVoice?: (what: 'start' | 'word' | 'done' | 'fail', id: string, at: number) => void }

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
 * Speaks through the browser's own voices, or the phone's in the Android app. Where none exists for the
 * language the line passes in silence: mouth and subtitles move, and nothing pretends to be a voice.
 */
class VoiceEngine {
  public enabled = true;
  public speaking = false;
  /** Which path carried the last line. */
  public mode: 'speech' | 'mute' | 'silent' = 'silent';
  /** Characters spoken so far, for subtitle highlighting. */
  public progress = 0;
  private token = 0;
  private current: Utterance | null = null;
  private startedAt = 0;
  private length = 1;
  private pulse = 0;
  private lastPulseAt = 0;
  private timers: number[] = [];
  private readonly listeners = new Set<() => void>();

  public subscribe = (f: () => void): (() => void) => {
    this.listeners.add(f);
    return () => { this.listeners.delete(f); };
  };
  private changed(): void { this.listeners.forEach((f) => f()); }

  private synth(): SpeechSynthesis | null {
    return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined' ? window.speechSynthesis : null;
  }

  private droid(): Droid | null { return typeof window !== 'undefined' ? (window as Bridged).SolmarVoice ?? null : null; }
  private droidVoices: DroidVoice[] = [];
  private speakDroid(d: Droid, u: Utterance, text: string, pitch: number, rate: number, mine: number): boolean {
    if (!this.droidVoices.length) { try { this.droidVoices = JSON.parse(d.voices() || '[]') as DroidVoice[]; } catch { return false; } }
    const who = pickDroid(getLanguage(), u.archetype, u.seed, this.droidVoices);
    if (!who) return false;
    const id = `s${mine}`;
    let started = false;
    (window as Bridged).__solmarVoice = (what, from, at) => {
      if (from !== id || mine !== this.token) return;
      if (what === 'start') { started = true; this.begin('speech'); }
      else if (what === 'word') { this.progress = at; this.pulse = 1; this.lastPulseAt = performance.now(); this.changed(); }
      else if (what === 'done' || started) this.finish();
      else this.hush(text, rate, mine);
    };
    // The phone's voices already sound like people; the archetype only leans on them
    const lean = 1 + (pitch - (TIMBRE[u.archetype].female ? 1.12 : 0.92)) * 0.75;
    if (!d.speak(id, text, who.voice.name, who.voice.lang, clamp(who.bend * lean, 0.6, 1.5), rate * 0.97, audio.speechVolume)) return false;
    this.timers.push(window.setTimeout(() => { if (mine === this.token && !started) { d.stop(); this.hush(text, rate, mine); } }, 4000));
    this.timers.push(window.setTimeout(() => { if (mine === this.token && this.speaking) this.finish(); }, this.length * 2500 + 6000));
    return true;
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
    const droid = this.droid();
    if (droid) {
      if (!this.speakDroid(droid, u, text, pitch, rate, mine)) this.hush(text, rate, mine);
      return;
    }
    const synth = this.synth();
    const voice = this.pick(u.archetype, u.seed);
    if (!synth || !voice) {
      this.hush(text, rate, mine);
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
    line.onerror = (e) => { if (mine !== this.token || e.error === 'canceled' || e.error === 'interrupted') return; if (started) this.finish(); else this.hush(text, rate, mine); };
    try {
      synth.speak(line);
    } catch {
      this.hush(text, rate, mine);
      return;
    }
    // Some browsers accept a line and never say it
    this.timers.push(window.setTimeout(() => { if (mine === this.token && !started) { synth.cancel(); this.hush(text, rate, mine); } }, 1600));
    this.timers.push(window.setTimeout(() => { if (mine === this.token && this.speaking) this.finish(); }, this.length * 2500 + 5000));
  }

  private begin(mode: 'speech' | 'mute'): void {
    this.mode = mode;
    this.speaking = true;
    this.startedAt = performance.now();
    audio.duck(mode === 'speech');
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
    this.speaking = false;
    this.current = null;
    audio.duck(false);
  }

  /** No voice to be had: the line goes by at reading pace without a sound. */
  private hush(text: string, rate: number, mine: number): void {
    if (mine !== this.token) return;
    this.length = Math.max(1, text.length / 16 / rate);
    this.begin('mute');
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
    try { this.droid()?.stop(); this.synth()?.cancel(); } catch { /* nothing to cancel */ }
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
