// Procedural Web Audio API synthesizer for Sunsplit: Realms of Solmar
// Zero external .mp3 dependencies; clean unlock on first user gesture.

export type AmbientMode = 'none' | 'wind' | 'forge' | 'battle' | 'crowd' | 'tavern' | 'sea';
/** Share of music and ambience left while somebody speaks. */
export const DUCK_LEVEL = 0.4;

class SolmarAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;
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

  public unlock(): void {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.ambienceGain = this.ctx.createGain();
        this.voiceGain = this.ctx.createGain();
        this.ambienceGain.connect(this.masterGain);
        this.voiceGain.connect(this.masterGain);
        this.sfxGain.connect(this.masterGain);
        this.musicGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
        this.noiseBuffer = this.createNoiseBuffer();
        this.applyVolumes();
        this.unlockHooks.splice(0).forEach((f) => f());
        // A phone put away or a tab left behind falls silent, and picks up where it stopped
        document.addEventListener('visibilitychange', () => { void (document.hidden ? this.ctx?.suspend() : this.ctx?.resume()); });
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      // Ignore audio failures gracefully in locked sandboxes
    }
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
    this.sfxGain.gain.setTargetAtTime(this.sfxVol, now, 0.04);
    this.musicGain.gain.setTargetAtTime(this.musicVol * k, now, ease);
    this.ambienceGain.gain.setTargetAtTime(this.ambienceVol * k, now, ease);
    this.voiceGain.gain.setTargetAtTime(this.voiceVol, now, 0.04);
  }

  private createNoiseBuffer(): AudioBuffer | null {
    if (!this.ctx) return null;
    const len = this.ctx.sampleRate * 1.5;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  public setAmbientMode(mode: AmbientMode): void {
    if (this.ambientMode === mode) return;
    this.ambientMode = mode;
    if (this.ambientTimer !== null) window.clearInterval(this.ambientTimer);
    this.ambientTimer = null;
    this.stopBed();
    if (mode === 'none') return;
    this.onUnlock(() => { if (this.ambientMode === mode) this.startBed(mode); });
    this.ambientTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
      if (mode === 'forge') { if (Math.random() < 0.45) this.playEmberHiss(0.18); }
      else if (mode === 'wind') this.playWindGust(0.14);
      else if (mode === 'sea') this.playWindGust(0.2);
    }, 2800);
  }

  private bed: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  /** Murmur of people for halls, taverns and stands; a low rush for the sea and the field. */
  private startBed(mode: AmbientMode): void {
    if (!this.ctx || !this.noiseBuffer || !this.ambienceGain || mode === 'wind' || mode === 'forge') return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const band = this.ctx.createBiquadFilter();
    band.type = mode === 'sea' ? 'lowpass' : 'bandpass';
    band.frequency.value = mode === 'sea' ? 420 : mode === 'crowd' ? 620 : 480;
    band.Q.value = 0.9;
    const gain = this.ctx.createGain();
    const level = { crowd: 0.13, tavern: 0.07, sea: 0.12, battle: 0.05 }[mode as 'crowd' | 'tavern' | 'sea' | 'battle'] ?? 0.05;
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.8);
    // Voices rise and fall
    const lfo = this.ctx.createOscillator();
    const depth = this.ctx.createGain();
    lfo.frequency.value = mode === 'sea' ? 0.13 : 0.37;
    depth.gain.value = level * 0.45;
    lfo.connect(depth).connect(gain.gain);
    lfo.start();
    src.connect(band).connect(gain).connect(this.ambienceGain);
    src.start();
    src.onended = () => { lfo.stop(); gain.disconnect(); };
    this.bed = { src, gain };
  }
  private stopBed(): void {
    if (!this.bed || !this.ctx) return;
    const { src, gain } = this.bed;
    gain.gain.cancelScheduledValues(this.ctx.currentTime);
    gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4);
    src.stop(this.ctx.currentTime + 2);
    this.bed = null;
  }

  public playClick(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.045);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playCoin(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    [1320, 1760].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.065);
      g.gain.setValueAtTime(0.12, now + i * 0.065);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.065 + 0.2);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(now + i * 0.065);
      osc.stop(now + i * 0.065 + 0.22);
    });
  }

  public playSwordSwing(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(280, now + 0.14);
    filter.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.16);
  }

  public playMetalClang(intensity = 1): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = [1180, 1790, 2610];
    freqs.forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = idx === 0 ? 'square' : 'triangle';
      const pitch = f * (0.9 + Math.random() * 0.2);
      osc.frequency.setValueAtTime(pitch, now);
      osc.frequency.exponentialRampToValueAtTime(pitch * 0.85, now + 0.18);
      g.gain.setValueAtTime(0.075 * intensity / (idx + 1), now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16 + idx * 0.04);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(now);
      osc.stop(now + 0.26);
    });
  }

  public playShieldBlock(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.12);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.14);
    this.playMetalClang(0.4);
  }

  public playBowTwang(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(88, now + 0.14);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1100;
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playHorn(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    [146.8, 220].forEach((f) => {
      const osc = this.ctx!.createOscillator();
      const lp = this.ctx!.createBiquadFilter();
      const g = this.ctx!.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f * 0.96, now);
      osc.frequency.linearRampToValueAtTime(f, now + 0.12);
      lp.type = 'lowpass';
      lp.frequency.value = 540;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.12);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.sfxGain!);
      osc.start(now);
      osc.stop(now + 0.76);
    });
  }

  public playForgeHammer(): void {
    this.unlock();
    this.playMetalClang(1.3);
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.16);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.19);
    this.playEmberHiss(0.14);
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
    src.connect(hp);
    hp.connect(g);
    g.connect(this.ambienceGain);
    src.start(now);
    src.stop(now + 0.6);
  }

  public playWindGust(vol = 0.12): void {
    if (!this.ctx || !this.ambienceGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(240, now);
    bp.frequency.linearRampToValueAtTime(420, now + 0.7);
    bp.frequency.linearRampToValueAtTime(200, now + 1.4);
    bp.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.55);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.ambienceGain);
    src.start(now);
    src.stop(now + 1.45);
  }

  public playDrumPulse(vol = 0.22): void {
    if (!this.ctx || !this.musicGain || this.muted) return;
    const now = this.ctx.currentTime;
    [0, 0.28].forEach((offset, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(i === 0 ? 96 : 74, now + offset);
      osc.frequency.exponentialRampToValueAtTime(36, now + offset + 0.22);
      g.gain.setValueAtTime(i === 0 ? vol : vol * 0.65, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.24);
      osc.connect(g);
      g.connect(this.musicGain!);
      osc.start(now + offset);
      osc.stop(now + offset + 0.26);
    });
  }

  public playVictoryFanfare(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [293.66, 369.99, 440, 587.33];
    notes.forEach((n, idx) => {
      const osc = this.ctx!.createOscillator();
      const lp = this.ctx!.createBiquadFilter();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n, now + idx * 0.14);
      lp.type = 'lowpass';
      lp.frequency.value = 1600;
      g.gain.setValueAtTime(0.14, now + idx * 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.55);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.sfxGain!);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.6);
    });
  }

  public playGateThud(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.26);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 320;
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }
}

export const audio = new SolmarAudio();
