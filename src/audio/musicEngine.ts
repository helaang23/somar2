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

/** [degree of the scale, beats]; each melody fills eight bars. */
type Tune = [number, number][];
const REST = 99;
const TUNES: Record<'crown' | 'road' | 'jig' | 'court' | 'dread' | 'lament' | 'charge', Tune> = {
  // The theme of the realm: returns, dressed differently, in the menu, on the road, in triumph and in defeat
  crown: [[0, 1.5], [0, 0.5], [4, 2], [3, 1], [2, 1], [1, 2], [2, 1.5], [3, 0.5], [4, 2], [1, 4], [4, 1.5], [4, 0.5], [7, 2], [6, 1], [5, 1], [4, 2], [3, 1.5], [2, 0.5], [1, 2], [0, 4]],
  road: [[4, 1], [5, 1], [4, 0.5], [2, 1.5], [0, 2], [REST, 1], [2, 1], [3, 1.5], [2, 0.5], [1, 1], [4, 1], [1, 4], [4, 1], [6, 1], [7, 1.5], [6, 0.5], [4, 2], [REST, 1], [2, 1], [3, 1], [2, 1], [1, 1], [-1, 1], [0, 4]],
  jig: [[0, 0.67], [2, 0.33], [4, 0.67], [2, 0.33], [5, 1], [4, 1], [3, 0.67], [4, 0.33], [3, 0.67], [1, 0.33], [2, 1], [0, 1], [0, 0.67], [2, 0.33], [4, 0.67], [6, 0.33], [7, 1], [6, 1], [4, 0.67], [5, 0.33], [4, 0.67], [2, 0.33], [0, 2], [7, 0.67], [6, 0.33], [7, 0.67], [4, 0.33], [5, 1], [4, 1], [3, 0.67], [4, 0.33], [5, 0.67], [3, 0.33], [4, 2], [4, 0.67], [2, 0.33], [3, 0.67], [1, 0.33], [2, 1], [0, 1], [1, 0.67], [2, 0.33], [1, 0.67], [-1, 0.33], [0, 2]],
  court: [[7, 2], [6, 1], [5, 1], [4, 3], [2, 1], [3, 2], [5, 1], [4, 1], [2, 4], [4, 2], [5, 1], [6, 1], [7, 3], [4, 1], [3, 1], [2, 1], [1, 2], [0, 4]],
  dread: [[0, 3], [1, 1], [0, 4], [REST, 2], [4, 1], [3, 1], [1, 4], [0, 3], [1, 1], [3, 2], [4, 2], [1, 4], [0, 4]],
  lament: [[4, 3], [3, 1], [2, 4], [REST, 1], [2, 1], [1, 1], [0, 1], [-1, 4], [2, 3], [1, 1], [0, 4], [1, 2], [-1, 2], [0, 4]],
  charge: [[0, 0.75], [0, 0.25], [0, 1], [2, 1], [4, 1], [3, 1.5], [2, 0.5], [1, 2], [2, 0.75], [2, 0.25], [2, 1], [4, 1], [6, 1], [4, 4], [7, 1.5], [6, 0.5], [4, 2], [5, 1.5], [4, 0.5], [2, 2], [3, 1], [2, 1], [1, 1], [-1, 1], [0, 4]],
};
const CHORDS: Record<'hero' | 'open' | 'dark' | 'grief' | 'dance', number[]> = {
  hero: [0, 5, 2, 6, 0, 5, 3, 4], open: [0, 3, 6, 4, 0, 5, 3, 0], dark: [0, 0, 1, 0, 5, 5, 1, 0], grief: [0, 5, 3, 4, 0, 5, 1, 0], dance: [0, 0, 3, 4, 0, 5, 4, 0],
};
/** Sixteen steps to the bar: X hard, x soft. */
const DRUMS: Record<'march' | 'charge' | 'stalk' | 'ride', string[]> = {
  march: ['X.....x.X...x.x.', 'X.....x.X.x.X...'],
  charge: ['X..xX..xX..xX.x.', 'X.xxX.x.X.xxX.X.', 'X..xx.X.X..xX.xx'],
  stalk: ['X.......x.......', 'X.....x.....x...'],
  ride: ['X.xxX.xxX.xxX.xx', 'X.xxX.xxX.xxXxxx'],
};
const FILL = 'X.xxX.xxXxXxXXXX';

interface Score {
  bpm: number;
  /** Loudness of each voice; missing voices stay silent. */
  lute?: number; harp?: number; drone?: number; flute?: number; strings?: number; brass?: number; choir?: number; ostinato?: number;
  frame?: number; taiko?: number; cymbal?: number;
  tune: keyof typeof TUNES;
  chords: keyof typeof CHORDS;
  drums?: keyof typeof DRUMS;
  /** Raises or lowers the root. */
  shift: number;
  /** Forces a mode regardless of culture. */
  mode?: number[];
  ambient: AmbientMode;
  fade: number;
  /** Plays through once, then rests on the drone. */
  once?: boolean;
  /** Follows the heat of the fight instead of its own rise and fall. */
  fight?: boolean;
}
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];

const SCORES: Record<MusicState, Score> = {
  MAIN_MENU: { bpm: 72, tune: 'crown', chords: 'hero', harp: 0.5, drone: 0.4, strings: 0.5, flute: 0.4, brass: 0.4, choir: 0.5, taiko: 0.5, drums: 'march', cymbal: 0.3, shift: 0, mode: MINOR, ambient: 'wind', fade: 2.5 },
  CHARACTER_CREATION: { bpm: 72, tune: 'road', chords: 'open', harp: 0.55, lute: 0.25, drone: 0.3, strings: 0.35, choir: 0.22, shift: 2, ambient: 'none', fade: 2 },
  OVERWORLD_EXPLORATION: { bpm: 80, tune: 'road', chords: 'open', lute: 0.5, harp: 0.24, flute: 0.44, drone: 0.3, strings: 0.36, brass: 0.18, choir: 0.16, frame: 0.2, shift: 0, ambient: 'wind', fade: 2.5 },
  SETTLEMENT_TOWN: { bpm: 96, tune: 'jig', chords: 'dance', lute: 0.55, flute: 0.32, strings: 0.16, frame: 0.3, drone: 0.16, shift: 5, ambient: 'crowd', fade: 2 },
  TAVERN_SOCIAL: { bpm: 116, tune: 'jig', chords: 'dance', lute: 0.6, flute: 0.4, frame: 0.42, shift: 5, ambient: 'tavern', fade: 1.8 },
  DIALOGUE_PEACE: { bpm: 64, tune: 'road', chords: 'open', lute: 0.34, harp: 0.3, strings: 0.2, drone: 0.2, shift: 0, ambient: 'none', fade: 1.6 },
  DIALOGUE_COURT: { bpm: 60, tune: 'court', chords: 'hero', harp: 0.44, strings: 0.44, brass: 0.14, choir: 0.26, drone: 0.2, shift: 2, ambient: 'none', fade: 1.6 },
  DIALOGUE_HOSTILE: { bpm: 70, tune: 'dread', chords: 'dark', drone: 0.55, strings: 0.36, choir: 0.2, taiko: 0.34, drums: 'stalk', shift: -2, mode: PHRYGIAN, ambient: 'none', fade: 1.5 },
  BANDIT_AMBUSH: { bpm: 108, tune: 'dread', chords: 'dark', drone: 0.4, taiko: 0.5, drums: 'charge', frame: 0.3, strings: 0.36, ostinato: 0.4, brass: 0.24, shift: -2, mode: PHRYGIAN, ambient: 'wind', fade: 1.2 },
  TOURNAMENT_ARENA: { bpm: 118, tune: 'charge', chords: 'hero', brass: 0.46, taiko: 0.5, drums: 'charge', frame: 0.34, ostinato: 0.36, strings: 0.3, cymbal: 0.3, shift: 3, ambient: 'crowd', fade: 1.2, fight: true },
  BATTLE_PHASE_0_SETUP: { bpm: 84, tune: 'dread', chords: 'dark', drone: 0.5, taiko: 0.5, drums: 'stalk', strings: 0.36, choir: 0.34, brass: 0.2, shift: -5, mode: MINOR, ambient: 'wind', fade: 1.5 },
  BATTLE_PHASE_1_CLASH: { bpm: 138, tune: 'charge', chords: 'hero', taiko: 0.72, drums: 'charge', frame: 0.3, strings: 0.46, ostinato: 0.56, brass: 0.54, choir: 0.5, cymbal: 0.36, shift: -5, mode: MINOR, ambient: 'battle', fade: 1.2, fight: true },
  BATTLE_PHASE_2_STANDOFF: { bpm: 104, tune: 'dread', chords: 'dark', taiko: 0.5, drums: 'march', strings: 0.44, ostinato: 0.3, choir: 0.34, drone: 0.4, brass: 0.26, shift: -5, mode: PHRYGIAN, ambient: 'battle', fade: 1.8, fight: true },
  BATTLE_PHASE_3_DOMINANCE: { bpm: 132, tune: 'crown', chords: 'hero', taiko: 0.7, drums: 'ride', brass: 0.62, strings: 0.46, ostinato: 0.5, choir: 0.55, frame: 0.3, cymbal: 0.36, shift: 0, ambient: 'battle', fade: 1.4, fight: true },
  SIEGE_ASSAULT: { bpm: 122, tune: 'charge', chords: 'dark', taiko: 0.8, drums: 'march', brass: 0.54, strings: 0.44, ostinato: 0.46, choir: 0.56, drone: 0.34, cymbal: 0.34, shift: -7, mode: PHRYGIAN, ambient: 'battle', fade: 1.4, fight: true },
  VICTORY_OUTRO: { bpm: 92, tune: 'crown', chords: 'hero', brass: 0.6, harp: 0.4, strings: 0.5, choir: 0.6, taiko: 0.5, drums: 'march', cymbal: 0.34, shift: 5, mode: MAJOR, ambient: 'none', fade: 1.2, once: true },
  DEFEAT_OUTRO: { bpm: 56, tune: 'lament', chords: 'grief', strings: 0.46, drone: 0.4, choir: 0.34, flute: 0.4, shift: -5, mode: MINOR, ambient: 'wind', fade: 1.8, once: true },
};

type Voice = 'lute' | 'harp' | 'flute' | 'strings' | 'horn' | 'choir' | 'spiccato' | 'taiko' | 'frame' | 'snare' | 'cymbal' | 'swell';
/** Seat in the orchestra, from left to right, and how much of the hall is heard. */
const SEAT: Record<Voice, [number, number]> = { lute: [-0.25, 0.3], harp: [-0.45, 0.45], flute: [0.2, 0.55], strings: [-0.1, 0.5], horn: [0.35, 0.6], choir: [0, 0.8], spiccato: [-0.35, 0.35], taiko: [0, 0.4], frame: [0.3, 0.25], snare: [0.15, 0.3], cymbal: [0.25, 0.4], swell: [0.25, 0.4] };
/** Who carries the melody when each people is at ease: strings of the south, pipes of the hills, horns of the north. */
const LEADS: Record<CultureId, Voice[]> = { aurelia: ['flute', 'strings', 'horn'], brevand: ['flute', 'horn', 'strings'], qazari: ['lute', 'flute', 'strings'], gaeloc: ['flute', 'harp', 'flute'], volgrad: ['strings', 'choir', 'horn'], khorgan: ['lute', 'choir', 'horn'], skarheim: ['horn', 'choir', 'strings'] };

/** One playing piece. Notes are written a little ahead of the clock and routed to its own fader. */
class Piece {
  private readonly out: GainNode;
  private readonly wet: GainNode;
  private readonly seats = new Map<Voice, AudioNode>();
  private readonly lead: { at: number; degree: number; len: number }[] = [];
  private timer = 0;
  private beat = 0;
  private nextAt: number;
  private seed: number;
  private media: HTMLAudioElement | null = null;
  private stopped = false;
  /** How hard the music is working, easing after the fight. */
  private drive = 0.45;

  constructor(private readonly ctx: AudioContext, bus: AudioNode, reverb: AudioNode, public readonly state: MusicState, private readonly culture: CultureId, private readonly losing: boolean, private readonly heat: () => number) {
    this.out = ctx.createGain();
    this.wet = ctx.createGain();
    this.out.gain.value = 0;
    this.wet.gain.value = 0;
    this.out.connect(bus);
    this.wet.connect(reverb);
    this.nextAt = ctx.currentTime + 0.12;
    this.seed = [...state, ...culture].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) ^ Math.floor(Math.random() * 65536);
    let at = 0;
    TUNES[SCORES[state].tune].forEach(([degree, len]) => { if (degree !== REST) this.lead.push({ at: Math.round(at * 12) / 12, degree, len }); at += len; });
    const file = `${state}.mp3`;
    if (trackFiles.includes(file)) this.playFile(`${import.meta.env.BASE_URL}audio/${file}`);
    else this.begin();
  }

  private begin(): void {
    if (this.stopped || this.timer) return;
    this.nextAt = this.ctx.currentTime + 0.12;
    this.timer = window.setInterval(() => this.write(), 70);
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
    const now = this.ctx.currentTime;
    [this.out.gain, this.wet.gain].forEach((g) => {
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      g.linearRampToValueAtTime(to, now + seconds);
    });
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

  private note(degree: number, octave = 0, lift = 0): number {
    const s = SCORES[this.state];
    const scale = this.losing ? MINOR : s.mode ?? MODES[this.culture];
    const n = scale.length;
    const o = Math.floor(degree / n);
    return ROOT[this.culture] + s.shift + lift - (this.losing ? 3 : 0) + scale[((degree % n) + n) % n] + (o + octave) * 12;
  }

  private seat(v: Voice): AudioNode {
    let node = this.seats.get(v);
    if (!node) {
      const g = this.ctx.createGain();
      const [pan, hall] = SEAT[v];
      if (this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(this.out); } else g.connect(this.out);
      const send = this.ctx.createGain();
      send.gain.value = hall;
      g.connect(send).connect(this.wet);
      this.seats.set(v, g);
      node = g;
    }
    return node;
  }

  /** One recorded note, moved to the pitch asked for; `len` 0 lets it ring out. */
  private sound(v: Voice, midi: number, at: number, len: number, vol: number, attack = 0.004, release = 0.12): void {
    const list = audio.takes(v);
    if (!list || vol < 0.004) return;
    const drum = midi === 0;
    const take = drum ? list[Math.floor(this.rnd() * list.length)] : list.reduce((a, b) => (Math.abs(b.midi - midi) < Math.abs(a.midi - midi) ? b : a));
    const src = this.ctx.createBufferSource();
    src.buffer = take.buffer;
    src.playbackRate.value = drum ? 0.97 + this.rnd() * 0.06 : Math.pow(2, (midi - take.midi) / 12);
    const g = this.ctx.createGain();
    const t = Math.max(at, this.ctx.currentTime + 0.002);
    if (len) {
      if (take.loop) { src.loop = true; [src.loopStart, src.loopEnd] = take.loop; }
      // Silent before the clock reaches the note as well, or its very first sample would crack
      g.gain.value = 0;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + Math.min(attack, len * 0.5));
      g.gain.setValueAtTime(vol, t + Math.max(len * 0.55, Math.min(attack, len * 0.5)));
      g.gain.linearRampToValueAtTime(0, t + len + release);
    } else g.gain.value = vol;
    src.connect(g).connect(this.seat(v));
    src.start(t);
    if (len) src.stop(t + len + release + 0.02);
    src.onended = () => g.disconnect();
  }

  /** A sudden blow of the whole orchestra: a lord falls, a gate gives way. */
  public sting(good: boolean): void {
    const at = this.ctx.currentTime + 0.03;
    [0, good ? 4 : 1, 7].forEach((d) => this.sound('horn', this.note(d, -1), at, 1.3, 0.3, 0.03, 0.8));
    this.sound('choir', this.note(good ? 4 : 0), at, 1.5, 0.3, 0.05, 1);
    [0, 0.14, 0.28].forEach((d, i) => this.sound('taiko', 0, at + d, 0, 0.5 + i * 0.15));
    this.sound('cymbal', 0, at + 0.28, 0, 0.3);
  }

  private write(): void {
    const s = SCORES[this.state];
    // Hidden tabs throttle timers: skip the gap instead of cramming it with notes
    if (this.nextAt < this.ctx.currentTime - 0.5) this.nextAt = this.ctx.currentTime + 0.05;
    while (this.nextAt < this.ctx.currentTime + 0.4) {
      const spb = 60 / s.bpm;
      this.score(s, this.beat, this.nextAt, spb);
      this.nextAt += spb;
      this.beat++;
    }
  }

  private score(s: Score, beat: number, at: number, spb: number): void {
    const inBar = beat % 4;
    const bar = Math.floor(beat / 4);
    const phrase = Math.floor(bar / 8);
    if (s.once && bar >= 16) {
      if (inBar === 0 && bar % 2 === 0) [0, 4].forEach((d) => this.sound('strings', this.note(d, -1), at, spb * 6, 0.14, 1, 2));
      return;
    }
    // Quiet music breathes in five phrases; a fight follows the fighting
    const want = s.fight ? Math.max(0.12, this.heat()) : s.once ? (phrase ? 1 : 0.75) : [0.3, 0.55, 0.75, 0.4, 1][phrase % 5];
    this.drive += (want - this.drive) * (s.fight ? 0.16 : 0.35);
    const e = this.drive;
    const open = (from: number): number => Math.max(0, Math.min(1, (e - from) / 0.18));
    // The last phrase of the round is lifted a whole tone for its triumph
    const lift = !this.losing && !s.fight && e > 0.86 && phrase % 5 === 4 ? 2 : 0;
    const chord = CHORDS[this.losing ? 'grief' : s.chords][bar % 8];
    const top = bar % 8 === 7;
    const swing = s.tune === 'jig';

    if (inBar === 0) {
      if (s.drone && bar % 2 === 0) { this.sound('strings', this.note(0, -1, lift), at, spb * 7.4, s.drone * 0.24, 0.8, 1.2); this.sound('strings', this.note(4, -1, lift), at, spb * 7.4, s.drone * 0.14, 1, 1.2); }
      // Chords in three parts, the bass an octave below
      if (s.strings) { const k = s.strings * (0.5 + open(0.2) * 0.5); [[0, -1, 0.3], [0, 0, 0.2], [2, 0, 0.18], [4, 0, 0.18]].forEach(([d, o, v]) => this.sound('strings', this.note(chord + d, o, lift), at, spb * 3.8, k * v, spb * 0.5, spb * 0.8)); }
      if (s.choir && open(0.5)) [0, 2, 4].forEach((d) => this.sound('choir', this.note(chord + d, d ? 0 : 1, lift), at, spb * 3.7, s.choir! * open(0.5) * 0.17, spb * 0.4, spb));
      if (s.cymbal && bar % 8 === 0 && beat > 0) this.sound('cymbal', 0, at, 0, s.cymbal * (0.35 + e * 0.5));
      if (s.cymbal && top) this.sound('swell', 0, at + spb * 4 - 2.4, 0, s.cymbal * 0.45);
    }

    // Plucked strings run through the chord
    const steps = swing ? 3 : s.bpm < 90 ? 2 : 2;
    for (let k = 0; k < steps; k++) {
      if (swing && k === 1) continue;
      const when = at + (k / steps) * spb + this.rnd() * 0.012;
      const i = inBar * steps + k;
      if (s.lute && this.rnd() < 0.9) this.sound('lute', this.note(chord + [0, 4, 2, 4, 7, 4, 2, 4][i % 8], swing && k ? 0 : i % 8 === 0 ? -1 : 0, lift), when, 0, s.lute * (k ? 0.3 : 0.46));
      if (s.harp && (phrase % 5 !== 3 || k === 0)) this.sound('harp', this.note(chord + [0, 2, 4, 7, 9, 7, 4, 2][i % 8], 0, lift), when, 0, s.harp * (k ? 0.32 : 0.44));
    }
    // Driving short strokes of the low strings
    if (s.ostinato && open(0.08)) {
      const n = e > 0.62 ? 4 : 2;
      for (let k = 0; k < n; k++) {
        const strong = k === 0;
        this.sound('spiccato', this.note(chord + (e > 0.4 && (inBar * n + k) % 4 === 3 ? 4 : (inBar * n + k) % 8 === 6 ? 2 : 0), -1), at + (k / n) * spb, 0, s.ostinato * open(0.08) * (strong ? 0.5 : 0.32));
        if (e > 0.75 && strong) this.sound('spiccato', this.note(chord + 4), at, 0, s.ostinato * 0.26);
      }
    }

    this.sing(s, beat, at, spb, e, phrase, lift);

    // Brass strikes the chord under the tune
    if (s.brass && open(0.34) && (inBar === 0 || (inBar === 2 && bar % 2 === 1))) {
      const k = s.brass * open(0.34) * 0.24;
      [0, 4].forEach((d) => this.sound('horn', this.note(chord + d, -1, lift), at, spb * (inBar ? 1.2 : 1.8), k, 0.04, spb * 0.5));
      if (s.fight && e > 0.66 && inBar === 0) this.sound('horn', this.note(chord + 4, -1), at + spb * 1.5, spb * 0.4, k, 0.03, 0.1);
    }

    this.beatDrums(s, inBar, bar, at, spb, e, open, top, swing);
  }

  /** The melody, handed from player to player; ornaments differ each time round. */
  private sing(s: Score, beat: number, at: number, spb: number, e: number, phrase: number, lift: number): void {
    // The tune rests in the first and fourth phrases so that its return means something
    const rests = s.fight ? e < 0.42 : !s.once && (phrase % 5 === 0 ? s.tune !== 'jig' && s.tune !== 'crown' : phrase % 5 === 3);
    if (rests) return;
    const b = beat % 32;
    const big = s.fight || e > 0.7;
    const voices: Voice[] = big && s.brass ? ['horn', 'strings'] : [LEADS[this.culture][phrase % 3]];
    if (voices[0] === 'horn' && !s.brass) voices[0] = s.flute ? 'flute' : 'strings';
    if (voices[0] === 'choir' && !s.choir) voices[0] = s.strings ? 'strings' : 'flute';
    if (voices[0] === 'flute' && !s.flute) voices[0] = s.lute ? 'lute' : 'harp';
    this.lead.forEach((n) => {
      if (n.at < b || n.at >= b + 1) return;
      const when = at + (n.at - b) * spb;
      const len = n.len * spb;
      voices.forEach((v) => {
        const level = { horn: (s.brass ?? 0.3) * 0.56, strings: (s.strings ?? 0.3) * 0.44, flute: (s.flute ?? 0.3) * 0.42, choir: (s.choir ?? 0.3) * 0.42, lute: (s.lute ?? 0.3) * 0.95, harp: (s.harp ?? 0.3) * 0.9 }[v as 'horn'] ?? 0.1;
        const octave = v === 'flute' || v === 'harp' ? 1 : v === 'strings' ? 1 : 0;
        const ring = v === 'lute' || v === 'harp';
        // A grace note now and then, from the step above
        if (n.len >= 1.5 && this.rnd() < 0.3 && !big && v !== 'choir') { this.sound(v, this.note(n.degree + 1, octave, lift), when, ring ? 0 : 0.09, level * 0.7, 0.02, 0.05); this.sound(v, this.note(n.degree, octave, lift), when + 0.1, ring ? 0 : len * 0.8, level, 0.03, 0.25); }
        else this.sound(v, this.note(n.degree, octave, lift), when, ring ? 0 : len * 0.86, level, v === 'strings' || v === 'choir' ? 0.09 : 0.035, 0.22);
      });
    });
  }

  private beatDrums(s: Score, inBar: number, bar: number, at: number, spb: number, e: number, open: (from: number) => number, top: boolean, swing: boolean): void {
    if (s.taiko && s.drums && (s.fight || open(0.3) || s.drums === 'stalk')) {
      const set = DRUMS[s.fight && e < 0.3 ? 'march' : s.drums];
      const pattern = top && (s.fight ? e > 0.35 : e > 0.6) ? FILL : set[Math.floor(bar / 2) % set.length];
      const k = s.taiko * (s.fight ? 0.42 + e * 0.4 : 0.4 + open(0.3) * 0.4);
      for (let i = 0; i < 4; i++) {
        const c = pattern[inBar * 4 + i];
        const when = at + (i / 4) * spb + this.rnd() * 0.006;
        if (c === 'X') this.sound('taiko', 0, when, 0, k * 0.8);
        else if (c === 'x') this.sound('taiko', 0, when, 0, k * 0.36);
        if (s.fight && e > 0.68 && c !== '.' && i % 2 === 0) this.sound('snare', 0, when, 0, k * 0.26);
      }
    }
    if (s.frame) {
      const hits = swing ? [0, 0.667] : [0, 0.5, 0.75];
      hits.forEach((h, i) => {
        if (i === 2 && this.rnd() > 0.4) return;
        this.sound('frame', 0, at + h * spb, 0, s.frame! * (i ? 0.24 : inBar % 2 ? 0.42 : 0.5));
      });
    }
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
    this.piece = new Piece(g.ctx, g.music, this.reverb, w.state, w.culture, w.losing, () => this.heat);
    // Quiet pieces are brought up so that they are not lost beside the battle
    this.piece.fade(SCORES[w.state].fight ? 1.1 : 1.75, fade);
  }
  private lastKey = '';

  /** Heat of the fighting, 0..1: layers of the battle music come and go with it. */
  public heat = 0.3;
  public sting(good: boolean): void { this.piece?.sting(good); }

  private hall(ctx: AudioContext, out: AudioNode): ConvolverNode {
    const len = Math.floor(ctx.sampleRate * 1.9);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let low = 0;
      for (let i = 0; i < len; i++) { low += (Math.random() * 2 - 1 - low) * (0.6 - (i / len) * 0.45); d[i] = low * Math.pow(1 - i / len, 2.6); }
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
