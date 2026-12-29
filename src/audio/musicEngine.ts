import trackFiles from 'virtual:solmar-audio';
import { audio, type AmbientMode } from '../core/audio';
import type { CultureId } from '../data/types';

export const MUSIC_STATES = [
  'MAIN_MENU', 'CHARACTER_CREATION', 'OVERWORLD_EXPLORATION', 'SETTLEMENT_TOWN', 'TAVERN_SOCIAL', 'DIALOGUE_PEACE', 'DIALOGUE_COURT', 'DIALOGUE_HOSTILE', 'BANDIT_AMBUSH',
  'TOURNAMENT_ARENA', 'BATTLE_PHASE_0_SETUP', 'BATTLE_PHASE_1_CLASH', 'BATTLE_PHASE_2_STANDOFF', 'BATTLE_PHASE_3_DOMINANCE', 'SIEGE_ASSAULT', 'VICTORY_OUTRO', 'DEFEAT_OUTRO',
] as const;
export type MusicState = (typeof MUSIC_STATES)[number];

/** Semitones of the mode each people tunes to. */
const MODES: Record<CultureId, number[]> = {
  aurelia: [0, 2, 3, 5, 7, 9, 10], // dorian
  brevand: [0, 2, 4, 5, 7, 9, 10], // mixolydian
  qazari: [0, 1, 4, 5, 7, 8, 10], // phrygian dominant
  gaeloc: [0, 2, 5, 7, 9, 12, 14], // open pentatonic
  volgrad: [0, 2, 3, 5, 7, 8, 11], // harmonic minor
  khorgan: [0, 3, 5, 7, 10, 12, 15], // minor pentatonic
  skarheim: [0, 2, 3, 5, 7, 8, 10], // aeolian
};
const ROOT: Record<CultureId, number> = { aurelia: 50, brevand: 53, qazari: 52, gaeloc: 50, volgrad: 45, khorgan: 48, skarheim: 47 };

interface Score {
  bpm: number;
  /** Loudness of each voice; missing voices stay silent. */
  lute?: number; harp?: number; drone?: number; flute?: number; strings?: number; brass?: number; frame?: number; taiko?: number; cymbal?: number;
  /** Notes per beat of the plucked line. */
  busy: number;
  /** Raises or lowers the root. */
  shift: number;
  /** Forces a mode regardless of culture. */
  mode?: number[];
  ambient: AmbientMode;
  fade: number;
  /** Plays through once, then rests on the drone. */
  once?: boolean;
}
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];

const SCORES: Record<MusicState, Score> = {
  MAIN_MENU: { bpm: 66, harp: 0.5, drone: 0.5, strings: 0.45, flute: 0.35, brass: 0.14, busy: 1, shift: 0, ambient: 'wind', fade: 2.5 },
  CHARACTER_CREATION: { bpm: 72, harp: 0.55, lute: 0.25, drone: 0.35, strings: 0.3, busy: 1, shift: 2, ambient: 'none', fade: 2 },
  OVERWORLD_EXPLORATION: { bpm: 78, lute: 0.5, flute: 0.4, drone: 0.34, strings: 0.22, frame: 0.16, busy: 1, shift: 0, ambient: 'wind', fade: 2.5 },
  SETTLEMENT_TOWN: { bpm: 92, lute: 0.55, flute: 0.3, frame: 0.26, drone: 0.2, busy: 2, shift: 5, ambient: 'crowd', fade: 2 },
  TAVERN_SOCIAL: { bpm: 112, lute: 0.6, flute: 0.38, frame: 0.36, busy: 2, shift: 5, ambient: 'tavern', fade: 1.8 },
  DIALOGUE_PEACE: { bpm: 64, lute: 0.36, harp: 0.22, drone: 0.24, busy: 1, shift: 0, ambient: 'none', fade: 1.6 },
  DIALOGUE_COURT: { bpm: 60, harp: 0.44, strings: 0.4, brass: 0.08, drone: 0.24, busy: 1, shift: 2, ambient: 'none', fade: 1.6 },
  DIALOGUE_HOSTILE: { bpm: 70, drone: 0.55, strings: 0.34, frame: 0.3, busy: 0.5, lute: 0.2, shift: -2, mode: PHRYGIAN, ambient: 'none', fade: 1.5 },
  BANDIT_AMBUSH: { bpm: 104, drone: 0.5, taiko: 0.4, frame: 0.34, strings: 0.36, busy: 1, shift: -2, mode: PHRYGIAN, ambient: 'wind', fade: 1.5 },
  TOURNAMENT_ARENA: { bpm: 116, brass: 0.34, taiko: 0.4, frame: 0.34, lute: 0.3, cymbal: 0.16, busy: 2, shift: 3, ambient: 'crowd', fade: 1.5 },
  BATTLE_PHASE_0_SETUP: { bpm: 84, drone: 0.5, taiko: 0.4, strings: 0.3, busy: 0.5, shift: -5, mode: MINOR, ambient: 'wind', fade: 1.5 },
  BATTLE_PHASE_1_CLASH: { bpm: 132, taiko: 0.6, frame: 0.42, strings: 0.44, brass: 0.36, cymbal: 0.24, busy: 2, shift: -5, mode: MINOR, ambient: 'battle', fade: 1.5 },
  BATTLE_PHASE_2_STANDOFF: { bpm: 100, taiko: 0.42, frame: 0.26, strings: 0.4, drone: 0.4, busy: 1, shift: -5, mode: PHRYGIAN, ambient: 'battle', fade: 2 },
  BATTLE_PHASE_3_DOMINANCE: { bpm: 126, taiko: 0.55, brass: 0.5, strings: 0.4, frame: 0.36, cymbal: 0.22, busy: 2, shift: 0, ambient: 'battle', fade: 1.6 },
  SIEGE_ASSAULT: { bpm: 118, taiko: 0.65, brass: 0.42, strings: 0.42, drone: 0.4, cymbal: 0.2, busy: 1, shift: -7, mode: PHRYGIAN, ambient: 'battle', fade: 1.6 },
  VICTORY_OUTRO: { bpm: 96, brass: 0.55, harp: 0.4, strings: 0.45, taiko: 0.3, cymbal: 0.2, busy: 1, shift: 5, mode: MAJOR, ambient: 'none', fade: 1.5, once: true },
  DEFEAT_OUTRO: { bpm: 52, strings: 0.42, drone: 0.5, flute: 0.4, busy: 0.5, shift: -5, mode: MINOR, ambient: 'wind', fade: 1.8, once: true },
};

const freq = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

/** One playing piece. Notes are written a little ahead of the clock and routed to its own fader. */
class Piece {
  private readonly out: GainNode;
  private readonly wet: GainNode;
  private timer = 0;
  private beat = 0;
  private nextAt: number;
  private seed: number;
  private motif: number[] = [];
  private media: HTMLAudioElement | null = null;
  private stopped = false;

  constructor(private readonly ctx: AudioContext, bus: AudioNode, reverb: AudioNode, private readonly noise: AudioBuffer, public readonly state: MusicState, private readonly culture: CultureId, private readonly losing: boolean) {
    this.out = ctx.createGain();
    this.wet = ctx.createGain();
    this.out.gain.value = 0;
    this.wet.gain.value = 0.42;
    this.out.connect(bus);
    this.out.connect(this.wet).connect(reverb);
    this.nextAt = ctx.currentTime + 0.12;
    this.seed = [...state, ...culture].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
    const file = `${state}.mp3`;
    if (trackFiles.includes(file)) this.playFile(`${import.meta.env.BASE_URL}audio/${file}`);
    else this.begin();
  }

  private begin(): void {
    if (this.stopped || this.timer) return;
    this.nextAt = this.ctx.currentTime + 0.12;
    this.timer = window.setInterval(() => this.write(), 60);
    this.write();
  }

  /** A recorded track takes over; anything wrong with it falls back to the written score. */
  private playFile(url: string): void {
    const el = new Audio(url);
    el.loop = !SCORES[this.state].once;
    this.media = el;
    const fail = (): void => { this.media = null; this.begin(); };
    el.addEventListener('error', fail, { once: true });
    try {
      this.ctx.createMediaElementSource(el).connect(this.out);
      el.play().catch(fail);
    } catch {
      fail();
    }
  }

  public fade(to: number, seconds: number): void {
    const g = this.out.gain;
    const now = this.ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(to, now + seconds);
  }

  public stop(after: number): void {
    window.setTimeout(() => {
      this.stopped = true;
      window.clearInterval(this.timer);
      this.media?.pause();
      this.media = null;
      this.out.disconnect();
      this.wet.disconnect();
    }, after * 1000 + 200);
  }

  private rnd(): number {
    this.seed = (this.seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.seed ^ (this.seed >>> 15), this.seed | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  private note(degree: number, octave = 0): number {
    const s = SCORES[this.state];
    const scale = this.losing ? MINOR : s.mode ?? MODES[this.culture];
    const n = scale.length;
    const o = Math.floor(degree / n);
    return freq(ROOT[this.culture] + s.shift - (this.losing ? 3 : 0) + scale[((degree % n) + n) % n] + (o + octave) * 12);
  }

  private env(at: number, peak: number, attack: number, hold: number, release: number): GainNode {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, peak), at + attack);
    g.gain.setValueAtTime(Math.max(0.0002, peak), at + attack + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + hold + release);
    g.connect(this.out);
    return g;
  }
  private osc(type: OscillatorType, f: number, at: number, end: number, to: AudioNode, detune = 0): OscillatorNode {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, at);
    o.detune.value = detune;
    o.connect(to);
    o.start(at);
    o.stop(end);
    return o;
  }

  private pluck(f: number, at: number, vol: number, bright: number): void {
    const ring = 0.9 + 500 / f;
    const g = this.env(at, vol * 0.2, 0.004, 0, ring);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(f * bright, at);
    lp.frequency.exponentialRampToValueAtTime(f * 1.4, at + ring * 0.5);
    lp.connect(g);
    this.osc('sawtooth', f, at, at + ring, lp);
    this.osc('triangle', f * 2.002, at, at + ring * 0.6, lp);
  }
  private breath(f: number, at: number, len: number, vol: number): void {
    const g = this.env(at, vol * 0.13, 0.09, Math.max(0.05, len - 0.25), 0.28);
    const o = this.osc('sine', f, at, at + len + 0.4, g);
    this.osc('triangle', f * 2, at, at + len + 0.4, this.sub(g, 0.16));
    const vib = this.ctx.createOscillator();
    const amt = this.ctx.createGain();
    vib.frequency.value = 5.1;
    amt.gain.setValueAtTime(0, at);
    amt.gain.linearRampToValueAtTime(f * 0.008, at + len * 0.6);
    vib.connect(amt).connect(o.frequency);
    vib.start(at);
    vib.stop(at + len + 0.4);
    this.hiss(at, len, vol * 0.012, f * 3, 'bandpass');
  }
  private sub(to: AudioNode, k: number): GainNode {
    const g = this.ctx.createGain();
    g.gain.value = k;
    g.connect(to);
    return g;
  }
  private bow(f: number, at: number, len: number, vol: number): void {
    const g = this.env(at, vol * 0.055, len * 0.3, len * 0.45, len * 0.5);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = Math.min(2400, f * 5);
    lp.connect(g);
    [-7, 6].forEach((d) => this.osc('sawtooth', f, at, at + len * 1.3, lp, d));
  }
  private horn(f: number, at: number, len: number, vol: number): void {
    const g = this.env(at, vol * 0.1, 0.06, len * 0.6, len * 0.5);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(f * 1.5, at);
    lp.frequency.linearRampToValueAtTime(f * 6, at + 0.14);
    lp.frequency.linearRampToValueAtTime(f * 2.6, at + len);
    lp.connect(g);
    [-4, 5].forEach((d) => this.osc('sawtooth', f, at, at + len * 1.2, lp, d));
  }
  private drum(at: number, vol: number, deep: boolean): void {
    const g = this.env(at, vol * (deep ? 0.62 : 0.3), 0.003, 0, deep ? 0.55 : 0.2);
    const o = this.osc('sine', deep ? 112 : 210, at, at + 0.6, g);
    o.frequency.exponentialRampToValueAtTime(deep ? 46 : 120, at + 0.13);
    this.hiss(at, 0.05, vol * (deep ? 0.14 : 0.1), deep ? 500 : 1500, 'lowpass');
  }
  private hiss(at: number, len: number, vol: number, f: number, type: BiquadFilterType): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const fl = this.ctx.createBiquadFilter();
    fl.type = type;
    fl.frequency.value = f;
    const g = this.env(at, vol, 0.004, 0, Math.max(0.03, len));
    src.connect(fl).connect(g);
    src.start(at, this.rnd());
    src.stop(at + len + 0.1);
  }

  private write(): void {
    const s = SCORES[this.state];
    const spb = 60 / s.bpm;
    // A hidden tab throttles timers: skip the gap instead of cramming it with notes
    if (this.nextAt < this.ctx.currentTime - 0.5) this.nextAt = this.ctx.currentTime + 0.05;
    while (this.nextAt < this.ctx.currentTime + 0.35) {
      this.bar(s, this.beat, this.nextAt, spb);
      this.nextAt += spb;
      this.beat++;
    }
  }

  private bar(s: Score, beat: number, at: number, spb: number): void {
    const inBar = beat % 4;
    const bar = Math.floor(beat / 4);
    if (s.once && bar >= 8) {
      if (inBar === 0 && bar % 2 === 0) this.bow(this.note(0, -1), at, spb * 7, 0.3);
      return;
    }
    // Every eight bars a new motif; the second half answers the first
    if (beat % 32 === 0) this.motif = Array.from({ length: 8 }, (_, i) => (i === 0 || i === 7 ? 0 : Math.floor(this.rnd() * 6)));
    const chord = [0, 0, 3, 4, 0, 5, 3, 4][bar % 8];
    const section = Math.floor(bar / 8) % 3;
    if (s.drone && inBar === 0 && bar % 2 === 0) {
      this.bow(this.note(0, -1), at, spb * 7.6, s.drone);
      this.bow(this.note(4, -1), at, spb * 7.6, s.drone * 0.6);
    }
    if (s.strings && inBar === 0) [0, 2, 4].forEach((d) => this.bow(this.note(chord + d), at, spb * 3.6, s.strings! * 0.7));
    const plucked = s.lute ?? 0;
    if (s.busy >= 1 ? plucked + (s.harp ?? 0) > 0 : inBar % 2 === 0) {
      const steps = Math.max(1, Math.round(s.busy));
      for (let k = 0; k < steps; k++) {
        const when = at + (k / steps) * spb + (this.rnd() - 0.5) * 0.008;
        const m = this.motif[(beat * steps + k) % 8];
        if (plucked && this.rnd() < 0.86) this.pluck(this.note(chord + (k % 2 ? m : [0, 2, 4, 2][inBar])), when, plucked * (k ? 0.7 : 1), 6);
        if (s.harp && section !== 2) this.pluck(this.note(chord + [0, 2, 4, 6][(inBar + k) % 4], 1), when, s.harp * 0.8, 9);
      }
    }
    if (s.flute && section > 0 && inBar % 2 === 0) this.breath(this.note(this.motif[(beat / 2) % 8 | 0] + chord, 1), at, spb * (this.rnd() < 0.3 ? 1 : 1.8), s.flute);
    if (s.brass && (inBar === 0 || (inBar === 2 && bar % 2 === 1)) && section !== 1) {
      this.horn(this.note(chord), at, spb * 1.6, s.brass);
      this.horn(this.note(chord + 4), at, spb * 1.6, s.brass * 0.7);
    }
    if (s.taiko) {
      if (inBar === 0 || inBar === 2) this.drum(at, s.taiko, true);
      if (s.bpm > 110) { this.drum(at + spb * 0.5, s.taiko * 0.4, true); if (inBar === 3) [0.25, 0.5, 0.75].forEach((d) => this.drum(at + spb * d, s.taiko! * 0.5, true)); }
    }
    if (s.frame) {
      this.drum(at + spb * 0.5, s.frame * 0.7, false);
      if (inBar % 2 === 1) this.drum(at, s.frame, false);
      if (this.rnd() < 0.3) this.drum(at + spb * 0.75, s.frame * 0.5, false);
    }
    if (s.cymbal && inBar === 0 && bar % 4 === 0) this.hiss(at, 1.4, s.cymbal * 0.22, 5200, 'highpass');
  }
}

/** Keeps the score matched to what is happening; changes cross-fade over about two seconds. */
class MusicEngine {
  private piece: Piece | null = null;
  private wanted: { state: MusicState; culture: CultureId; losing: boolean } | null = null;
  private reverb: ConvolverNode | null = null;
  private readonly listeners = new Set<() => void>();
  /** Shown by the optional mood badge. */
  public state: MusicState | null = null;
  /** Length of the running cross-fade, seconds. */
  public lastFade = 0;

  public play(state: MusicState, culture: CultureId = 'aurelia', losing = false): void {
    if (this.wanted && this.wanted.state === state && this.wanted.culture === culture && this.wanted.losing === losing) return;
    this.wanted = { state, culture, losing };
    this.state = state;
    audio.setAmbientMode(SCORES[state].ambient);
    this.listeners.forEach((f) => f());
    audio.onUnlock(() => this.start());
  }

  private start(): void {
    const g = audio.graph();
    const w = this.wanted;
    if (!g || !w) return;
    if (this.piece?.state === w.state && this.lastKey === JSON.stringify(w)) return;
    this.lastKey = JSON.stringify(w);
    this.reverb ??= this.hall(g.ctx, g.music);
    const fade = SCORES[w.state].fade;
    this.lastFade = fade;
    this.piece?.fade(0, fade);
    this.piece?.stop(fade);
    this.piece = new Piece(g.ctx, g.music, this.reverb, g.noise, w.state, w.culture, w.losing);
    this.piece.fade(1, fade);
  }
  private lastKey = '';

  private hall(ctx: AudioContext, out: AudioNode): ConvolverNode {
    const len = Math.floor(ctx.sampleRate * 2.4);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.8);
    }
    const conv = ctx.createConvolver();
    conv.buffer = ir;
    conv.connect(out);
    return conv;
  }

  public subscribe = (f: () => void): (() => void) => {
    this.listeners.add(f);
    return () => { this.listeners.delete(f); };
  };
}

export const music = new MusicEngine();
