// Sound of Sunsplit: Realms of Solmar. Blows and surroundings are recordings (src/assets/audio), instruments are worked out by src/audio/synth.ts.
import BankWorker from '../audio/bank.worker?worker&inline';
import field from '../assets/audio/field.json';
import fieldUrl from '../assets/audio/field.ogg?url';
import { RATE, RECIPES, render, type Sample } from '../audio/synth';

export type AmbientMode = 'none' | 'wind' | 'forge' | 'battle' | 'crowd' | 'tavern' | 'sea';
/** Share of music and ambience left while somebody speaks. */
export const DUCK_LEVEL = 0.4;
/** Steel leads in a battle; the score carries it from below. */
const UNDER_BATTLE = 0.62;
const SFX_LIFT = 1.7;

export interface Take { buffer: AudioBuffer; midi: number; loop?: [number, number] }
export interface FxOptions {
  vol?: number;
  /** Where in the world; left out, it sounds at the listener. */
  x?: number; z?: number;
  /** Playback speed: below 1 is bigger and lower. */
  rate?: number;
  /** Seconds from now. */
  delay?: number;
}
/** Sounds going at once; a battle of hundreds must neither drown the phone nor the ear. */
const MOST_VOICES = 22;
/** Shortest gap between two of the same sound, milliseconds. */
const GAP: Record<string, number> = { blade: 45, plate: 45, mail: 45, cloth: 45, wood: 50, bow: 40, whiz: 90, stick: 60, grunt: 130, hoof: 35, cry: 900, crash: 120, fall: 90, neigh: 1500, draw: 200, step: 90, click: 30 };

class SolmarAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;
  private hall: ConvolverNode | null = null;
  private hallSend: GainNode | null = null;
  private ambientTimer: number | null = null;
  private ambientMode: AmbientMode = 'none';
  private ambienceVol = 0.6;
  private voiceVol = 0.9;
  private ducked = false;
  private readonly unlockHooks: (() => void)[] = [];
  private muted = false;
  private masterVol = 0.7;
  private sfxVol = 0.8;
  private musicVol = 0.45;
  private noiseBuffer: AudioBuffer | null = null;

  private readonly bank = new Map<string, Take[]>();
  private readonly lastTake = new Map<string, number>();
  private readonly lastAt = new Map<string, number>();
  private playing = 0;
  private readonly ear = { x: 0, z: 0, rx: 1, rz: 0 };

  public unlock(): void {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        // A slightly larger buffer keeps sound whole while a phone is busy drawing
        const ctx = new AudioCtx({ latencyHint: 'balanced' });
        this.ctx = ctx;
        this.masterGain = ctx.createGain();
        this.sfxGain = ctx.createGain();
        this.musicGain = ctx.createGain();
        this.ambienceGain = ctx.createGain();
        this.voiceGain = ctx.createGain();
        // Holds back the peaks when blows, drums and brass land together
        const glue = ctx.createDynamicsCompressor();
        glue.threshold.value = -16;
        glue.knee.value = 12;
        glue.ratio.value = 5;
        glue.attack.value = 0.004;
        glue.release.value = 0.2;
        [this.ambienceGain, this.voiceGain, this.sfxGain].forEach((g) => g.connect(this.masterGain!));
        // Small loudspeakers: more edge to the instruments, and no power spent on what they cannot sound
        const edge = ctx.createBiquadFilter();
        edge.type = 'highshelf';
        edge.frequency.value = 1500;
        edge.gain.value = 5;
        const body = ctx.createBiquadFilter();
        body.type = 'lowshelf';
        body.frequency.value = 170;
        body.gain.value = -5;
        this.musicGain.connect(edge).connect(body).connect(this.masterGain);
        const floor = ctx.createBiquadFilter();
        floor.type = 'highpass';
        floor.frequency.value = 62;
        this.masterGain.connect(floor).connect(glue).connect(ctx.destination);
        this.hall = this.buildHall(ctx);
        this.hall.connect(this.sfxGain);
        this.hallSend = ctx.createGain();
        this.hallSend.gain.value = 0.16;
        this.hallSend.connect(this.hall);
        this.noiseBuffer = this.createNoiseBuffer();
        this.applyVolumes();
        this.fillBank();
        void this.loadField();
        this.unlockHooks.splice(0).forEach((f) => f());
        // A phone put away or a tab left behind falls silent, and picks up where it stopped
        document.addEventListener('visibilitychange', () => { void (document.hidden ? this.ctx?.suspend() : this.ctx?.resume()); });
      }
      if (this.ctx.state === 'suspended' && !document.hidden) {
        void this.ctx.resume();
      }
    } catch {
      // Ignore audio failures gracefully in locked sandboxes
    }
  }

  // ==================== THE BANK ====================
  private keep(s: Sample): void {
    if (!this.ctx) return;
    const buffer = this.ctx.createBuffer(1, s.data.length, RATE);
    buffer.getChannelData(0).set(s.data);
    this.keepTake(s.name, { buffer, midi: s.midi ?? 60, loop: s.loop });
  }
  private keepTake(name: string, take: Take): void {
    const list = this.bank.get(name) ?? [];
    list.push(take);
    this.bank.set(name, list);
  }
  /** One file holds every recording end to end; it is cut up once and the long strip let go. */
  private async loadField(again = 2): Promise<void> {
    if (!this.ctx) return;
    try {
      const raw = await (await fetch(fieldUrl)).arrayBuffer();
      // Unpacked at its own rate, which on a phone saves a third of the memory
      const strip = await new OfflineAudioContext(1, 1, field.rate).decodeAudioData(raw);
      const all = strip.getChannelData(0);
      for (const [name, at, len] of field.takes as [string, number, number, number][]) {
        const buffer = this.ctx.createBuffer(1, len, strip.sampleRate);
        buffer.getChannelData(0).set(all.subarray(at, at + len));
        this.keepTake(name, { buffer, midi: 60 });
      }
      if (this.ambientMode !== 'none') this.startBed(this.ambientMode);
    } catch {
      if (again) window.setTimeout(() => void this.loadField(again - 1), 1500);
    }
  }
  /** Worked out beside the game; where workers are not allowed, one sound at a time between frames. */
  private fillBank(): void {
    let got = 0;
    let handed = false;
    const here = (i: number): void => { if (i >= RECIPES.length) return; this.keep(render(i)); window.setTimeout(() => here(i + 1), 40); };
    const byHand = (): void => { if (!handed) { handed = true; here(got); } };
    try {
      const w = new BankWorker();
      w.onmessage = (e: MessageEvent<Sample>): void => { if (handed) return; this.keep(e.data); if (++got === RECIPES.length) w.terminate(); };
      w.onerror = (): void => { w.terminate(); byHand(); };
      // Some WebViews neither run the worker nor say so
      window.setTimeout(() => { if (!got) { w.terminate(); byHand(); } }, 6000);
    } catch {
      byHand();
    }
  }
  public takes(name: string): Take[] | undefined { return this.bank.get(name); }
  /** How many recordings are ready, for tests. */
  public get ready(): number { let n = 0; this.bank.forEach((l) => { n += l.length; }); return n; }
  public get voices(): number { return this.playing; }

  // ==================== PLAYING ====================
  /** Where the camera stands and which way is right of it. */
  public listen(x: number, z: number, rightX: number, rightZ: number): void {
    this.ear.x = x; this.ear.z = z; this.ear.rx = rightX; this.ear.rz = rightZ;
  }
  /** Indoors and in caves the walls answer; 0..1. */
  public setRoom(k: number): void { if (this.hallSend && this.ctx) this.hallSend.gain.setTargetAtTime(0.12 + k * 0.5, this.ctx.currentTime, 0.3); }

  public fx(name: string, o: FxOptions = {}): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const list = this.bank.get(name);
    if (!list) return;
    let vol = o.vol ?? 1;
    let pan = 0;
    let far = 0;
    if (o.x !== undefined && o.z !== undefined) {
      const dx = o.x - this.ear.x;
      const dz = o.z - this.ear.z;
      far = Math.hypot(dx, dz);
      vol /= 1 + Math.pow(far / 11, 1.6);
      pan = far < 0.5 ? 0 : ((dx * this.ear.rx + dz * this.ear.rz) / far) * Math.min(0.8, far / 9);
    }
    if (vol < 0.025) return;
    // When it gets crowded only what stands out is heard
    if (this.playing >= MOST_VOICES || (this.playing > MOST_VOICES * 0.6 && vol < 0.14)) return;
    const ms = performance.now();
    if (!o.delay && ms - (this.lastAt.get(name) ?? -1e9) < (GAP[name] ?? 0)) return;
    this.lastAt.set(name, ms);
    let n = Math.floor(Math.random() * list.length);
    if (list.length > 1 && n === this.lastTake.get(name)) n = (n + 1) % list.length;
    this.lastTake.set(name, n);
    const at = this.ctx.currentTime + (o.delay ?? 0);
    const src = this.ctx.createBufferSource();
    src.buffer = list[n].buffer;
    src.playbackRate.value = (o.rate ?? 1) * (0.93 + Math.random() * 0.14);
    const g = this.ctx.createGain();
    g.gain.value = vol * (0.88 + Math.random() * 0.24);
    let tail: AudioNode = src.connect(g);
    // Air swallows the edge of distant sounds
    if (far > 22) { const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.max(700, 5200 - far * 60); tail = tail.connect(lp); }
    if (Math.abs(pan) > 0.05 && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; tail = tail.connect(p); }
    tail.connect(this.sfxGain);
    if (this.hallSend) tail.connect(this.hallSend);
    this.playing++;
    src.onended = (): void => { this.playing--; tail.disconnect(); };
    src.start(at);
  }

  private buildHall(ctx: AudioContext): ConvolverNode {
    const len = Math.floor(ctx.sampleRate * 1.5);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let low = 0;
      // Echoes grow duller as they fade
      for (let i = 0; i < len; i++) { const k = i / len; low += (Math.random() * 2 - 1 - low) * (0.75 - k * 0.6); d[i] = low * Math.pow(1 - k, 3); }
    }
    const conv = ctx.createConvolver();
    conv.buffer = ir;
    return conv;
  }

  /** Audio graph for the music and voice engines; null until the first gesture unlocks sound. */
  public graph(): { ctx: AudioContext; music: GainNode; ambience: GainNode; voice: GainNode; noise: AudioBuffer } | null {
    if (!this.ctx || !this.musicGain || !this.ambienceGain || !this.voiceGain || !this.noiseBuffer) return null;
    return { ctx: this.ctx, music: this.musicGain, ambience: this.ambienceGain, voice: this.voiceGain, noise: this.noiseBuffer };
  }

  /** Runs once sound is available, straight away if it already is. */
  public onUnlock(f: () => void): void {
    if (this.ctx) f();
    else this.unlockHooks.push(f);
  }

  public setVolumes(v: { master: number; sfx: number; music: number; ambience: number; voice: number; muted: boolean }): void {
    this.masterVol = v.master;
    this.sfxVol = v.sfx;
    this.musicVol = v.music;
    this.ambienceVol = v.ambience;
    this.voiceVol = v.voice;
    this.muted = v.muted;
    this.applyVolumes();
  }

  /** Loudness for speech synthesis, which bypasses the audio graph. */
  public get speechVolume(): number {
    return this.muted ? 0 : Math.min(1, this.masterVol * this.voiceVol * 1.3);
  }

  /** Lowers music and ambience under a speaking voice. */
  public duck(on: boolean): void {
    if (this.ducked === on) return;
    this.ducked = on;
    this.applyVolumes(0.18);
  }
  public get isDucked(): boolean { return this.ducked; }

  private applyVolumes(ease = 0.04): void {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.musicGain || !this.ambienceGain || !this.voiceGain) return;
    const now = this.ctx.currentTime;
    const k = this.ducked ? DUCK_LEVEL : 1;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVol, now, 0.04);
    this.sfxGain.gain.setTargetAtTime(this.sfxVol * SFX_LIFT, now, 0.04);
    this.musicGain.gain.setTargetAtTime(this.musicVol * k * (this.ambientMode === 'battle' ? UNDER_BATTLE : 1), now, ease);
    this.ambienceGain.gain.setTargetAtTime(this.ambienceVol * k, now, ease);
    this.voiceGain.gain.setTargetAtTime(this.voiceVol, now, 0.04);
  }

  private createNoiseBuffer(): AudioBuffer | null {
    if (!this.ctx) return null;
    const len = Math.floor(this.ctx.sampleRate * 1.5);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  // ==================== SURROUNDINGS ====================
  public setAmbientMode(mode: AmbientMode): void {
    if (this.ambientMode === mode) return;
    this.ambientMode = mode;
    if (this.ambientTimer !== null) window.clearInterval(this.ambientTimer);
    this.ambientTimer = null;
    this.stopBed();
    this.setRoom(mode === 'tavern' || mode === 'forge' ? 0.5 : mode === 'crowd' ? 0.25 : 0);
    this.applyVolumes(0.6);
    if (mode === 'none') return;
    this.onUnlock(() => { if (this.ambientMode === mode) this.startBed(mode); });
    this.ambientTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
      const r = Math.random();
      if (mode === 'wind' && r < 0.42) this.around('bird', 0.05 + Math.random() * 0.07);
      else if (mode === 'crowd') { if (r < 0.12) this.around('hammer', 0.05); else if (r < 0.2) this.around('bell', 0.035); else if (r < 0.34) this.around('hoof', 0.12); else if (r < 0.42) this.around('coin', 0.05); }
      else if (mode === 'tavern' && r < 0.25) this.around(r < 0.12 ? 'wood' : 'coin', 0.06);
      else if (mode === 'forge' && r < 0.4) this.playEmberHiss(0.14);
      else if (mode === 'sea' && r < 0.3) this.around(r < 0.14 ? 'gull' : 'wood', r < 0.14 ? 0.09 : 0.05);
    }, 2300);
  }
  /** Something heard from a random side, a little way off. */
  private around(name: string, vol: number): void {
    const a = Math.random() * Math.PI * 2;
    this.fx(name, { vol: vol * 1.6 * this.ambienceVol, x: this.ear.x + Math.cos(a) * 8, z: this.ear.z + Math.sin(a) * 8 });
  }

  private bed: { src: AudioBufferSourceNode; gain: GainNode; level: number } | null = null;
  private startBed(mode: AmbientMode): void {
    const take = this.bank.get(BED[mode] ?? '')?.[0];
    if (this.bed || !this.ctx || !take || !this.ambienceGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = take.buffer;
    src.loop = true;
    const gain = this.ctx.createGain();
    const level = { wind: 0.34, forge: 0.7, battle: 0.3, crowd: 0.3, tavern: 0.62, sea: 0.5, none: 0 }[mode];
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.8);
    src.connect(gain).connect(this.ambienceGain);
    src.start(0, Math.random() * take.buffer.duration * 0.8);
    src.onended = () => gain.disconnect();
    this.bed = { src, gain, level };
  }
  /** The din of battle grows and dies with the fighting, 0..1. */
  public setDin(k: number): void {
    if (this.bed && this.ctx && this.ambientMode === 'battle') this.bed.gain.gain.setTargetAtTime(this.bed.level * (0.25 + k * 1.5), this.ctx.currentTime, 0.7);
  }
  private stopBed(): void {
    if (!this.bed || !this.ctx) return;
    const { src, gain } = this.bed;
    gain.gain.cancelScheduledValues(this.ctx.currentTime);
    gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4);
    src.stop(this.ctx.currentTime + 2);
    this.bed = null;
  }

  // ==================== NAMED SOUNDS ====================
  public playClick(): void { this.unlock(); this.fx('click', { vol: 0.3 }); }
  public playCoin(): void { this.unlock(); this.fx('coin', { vol: 0.4 }); }
  public playSwordSwing(heavy = false, x?: number, z?: number): void { this.fx('swing', { vol: heavy ? 0.6 : 0.42, rate: heavy ? 0.76 : 1.05, x, z }); }
  public playMetalClang(k = 1, x?: number, z?: number): void { this.fx('blade', { vol: 0.62 * k, x, z }); }
  public playShieldBlock(x?: number, z?: number): void { this.fx('wood', { vol: 0.8, x, z }); }
  public playBowTwang(x?: number, z?: number, crossbow = false): void { this.fx(crossbow ? 'crossbow' : 'bow', { vol: 0.5, x, z }); }
  public playGateThud(x?: number, z?: number): void { this.fx('crash', { vol: 0.85, x, z }); }
  public playForgeHammer(): void { this.unlock(); this.fx('hammer', { vol: 0.75 }); this.playEmberHiss(0.14); }

  /** A signal blown on a war horn; the calls differ, so the ear learns what they mean. */
  public playHorn(call: 'charge' | 'halt' | 'far' = 'charge', x?: number, z?: number): void {
    this.unlock();
    const calls: Record<string, [number, number, number][]> = {
      charge: [[50, 0, 0.42], [57, 0.38, 0.4], [62, 0.74, 1.25]],
      halt: [[57, 0, 0.5], [50, 0.46, 1.2]],
      far: [[45, 0, 1.1], [52, 0.95, 1.7]],
    };
    calls[call].forEach(([m, at, len]) => { this.tone('horn', m, at, len, call === 'far' ? 0.2 : 0.34, x, z); this.tone('horn', m - 12, at, len, 0.16, x, z); });
  }
  private tone(name: string, midi: number, delay: number, len: number, vol: number, x?: number, z?: number): void {
    const list = this.bank.get(name);
    if (!this.ctx || !this.sfxGain || this.muted || !list) return;
    const take = list.reduce((a, b) => (Math.abs(b.midi - midi) < Math.abs(a.midi - midi) ? b : a));
    const at = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = take.buffer;
    const r = Math.pow(2, (midi - take.midi) / 12);
    src.playbackRate.setValueAtTime(r * 0.95, at);
    src.playbackRate.linearRampToValueAtTime(r, at + 0.09);
    if (take.loop) { src.loop = true; [src.loopStart, src.loopEnd] = take.loop; }
    const g = this.ctx.createGain();
    const k = x === undefined || z === undefined ? 1 : 1 / (1 + Math.pow(Math.hypot(x - this.ear.x, z - this.ear.z) / 40, 1.5));
    g.gain.value = 0;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol * k, at + 0.07);
    g.gain.setValueAtTime(vol * k, at + len * 0.6);
    g.gain.linearRampToValueAtTime(0, at + len);
    src.connect(g).connect(this.sfxGain);
    if (this.hallSend) g.connect(this.hallSend);
    src.start(at);
    src.stop(at + len + 0.05);
    src.onended = () => g.disconnect();
  }

  public playEmberHiss(vol = 0.15): void {
    if (!this.ctx || !this.ambienceGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 2200;
    hp.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    src.connect(hp).connect(g).connect(this.ambienceGain);
    src.start(now);
    src.stop(now + 0.6);
  }

  public playVictoryFanfare(): void {
    this.unlock();
    ([[57, 0, 0.3], [57, 0.24, 0.2], [57, 0.4, 0.2], [62, 0.56, 0.7], [66, 1.12, 0.4], [69, 1.44, 1.9]] as const).forEach(([m, at, len]) => {
      this.tone('horn', m, at, len, 0.26);
      this.tone('horn', m - 5, at, len, 0.17);
    });
    [0, 0.56, 1.44].forEach((delay) => this.fx('taiko', { vol: 0.7, delay }));
    this.fx('cymbal', { vol: 0.35, delay: 1.44 });
    this.fx('cry', { vol: 0.55, delay: 1.7, rate: 1.05 });
  }
}

const BED: Partial<Record<AmbientMode, string>> = { wind: 'wind', forge: 'fire', battle: 'war', crowd: 'crowd', tavern: 'tavern', sea: 'sea' };

export const audio = new SolmarAudio();
