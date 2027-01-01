/** What a phone was found to manage, kept from one scene and one session to the next. */
export interface Pace { ratio: number; shed: number; eased: boolean }

/**
 * Keeps the frame rate steady on whatever phone the game lands on. It watches how long frames
 * really take and gives up, in this order: sharpness down to a comfortable level, then things to
 * draw, then more sharpness. When there is room again it takes them back, slowly. A phone that
 * still falls between two beats of its screen is held to an even 30: that looks smoother than a
 * rate that jumps about above it.
 * Free of three.js and of the clock, so it can be tested by itself.
 */
export class FramePacer {
  /** Pixel ratio to draw at. */
  public ratio: number;
  /** 0 = the preset as chosen; each step up drops more grass, shadows and close-up soldiers. */
  public shed = 0;
  /** Held to 30 although more was asked for. */
  public eased = false;

  private asked = 60;
  private top: number;
  private floor: number;
  private frames = 0;
  private slow = 0;
  private cpu = 0;
  private calm = 0;
  private behind = 0;
  private lastMs = 0;
  /** Frames that missed the beat the ones before them kept. */
  private uneven = 0;
  private restUntil = 0;
  /** A ratio that proved too much, and until when not to try it again. */
  private tooSharp = Infinity;
  private retryAt = 0;
  private patience = 20000;

  constructor(target: number, top: number, floor: number, private readonly start = top) {
    this.top = top;
    this.ratio = Math.min(top, start);
    this.floor = floor;
    this.asked = target;
  }

  /** The rate frames are held to right now. */
  public get target(): number { return this.eased ? Math.min(30, this.asked) : this.asked; }
  public get pace(): Pace { return { ratio: this.ratio, shed: this.shed, eased: this.eased }; }

  /** Takes up where an earlier scene or session left off. */
  public resume(p: Pace | undefined): void {
    this.ratio = Math.max(this.floor, Math.min(this.top, p?.ratio ?? this.start));
    this.shed = Math.max(0, Math.min(3, p?.shed ?? 0));
    this.eased = !!p?.eased && this.asked > 30;
    this.tooSharp = Infinity;
    this.patience = 20000;
    this.calm = this.behind = 0;
    this.reset();
  }

  /** True when the player asked for something else, and what was learnt no longer holds. */
  public configure(target: number, top: number, floor: number): boolean {
    if (this.asked === target && this.top === top && this.floor === Math.min(floor, top)) return false;
    this.asked = target;
    this.top = top;
    this.floor = Math.min(floor, top);
    this.resume(undefined);
    return true;
  }

  /** True when the display runs faster than the player asked for and this refresh should be skipped. */
  public early(sinceLast: number): boolean {
    return sinceLast < (1000 / this.target) * (this.target > 30 ? 0.6 : 0.72);
  }

  private reset(): void { this.frames = this.slow = this.cpu = this.uneven = 0; }

  /** One finished frame: its whole length, the script's part of it, and the time now. True when something changed. */
  public note(ms: number, script: number, now: number): boolean {
    // Loading, a hidden app or a scene change says nothing about the pace of play; a run of slow frames does
    const lone = ms > 260 && this.lastMs <= 260;
    const before = this.lastMs;
    this.lastMs = ms;
    if (lone || ms > 1200 || now < this.restUntil) { this.reset(); return false; }
    this.frames++;
    this.slow += ms;
    this.cpu += script;
    if (Math.abs(ms - before) > Math.max(4, before * 0.3)) this.uneven++;
    if (this.slow < 900 || (this.frames < 12 && this.slow < 1800)) return false;
    const mean = this.slow / this.frames;
    const busy = this.cpu / this.frames;
    const even = this.uneven <= this.frames * 0.08;
    this.reset();
    const want = 1000 / this.target;
    const comfort = Math.max(this.floor, Math.min(this.top, 1.45));
    // A 90 Hz screen keeping a clean 45 is already smooth: nothing to gain by giving things up
    if (mean > want * 1.18 && !(even && mean < 23)) {
      this.calm = 0;
      const scriptBound = busy > mean * 0.72;
      const from = this.ratio;
      const was = this.shed;
      // Badly behind: take a long step at once instead of many small ones
      const step = mean > want * 2 ? 0.72 : mean > want * 1.5 ? 0.82 : 0.9;
      const leap = mean > want * 2 ? 2 : 1;
      if (scriptBound && this.shed < 3) this.shed = Math.min(3, this.shed + leap);
      else if (this.ratio > comfort + 0.01) { this.ratio = Math.max(comfort, this.ratio * step); if (leap > 1) this.shed = Math.min(3, this.shed + 1); }
      else if (this.shed < 3) this.shed = Math.min(3, this.shed + leap);
      else if (!this.eased && this.asked > 30 && mean > 22.5) {
        if (++this.behind < 2) return false;
        this.eased = true;
        this.behind = 0;
        this.restUntil = now + 700;
        return true;
      } else if (this.eased || mean > want * 1.6) this.ratio = Math.max(this.floor, this.ratio * step);
      if (this.ratio < from) { this.tooSharp = from; this.retryAt = now + this.patience; this.patience = Math.min(180000, this.patience * 2); }
      this.ratio = Math.round(this.ratio * 100) / 100;
      this.restUntil = now + 700;
      return this.ratio !== from || this.shed !== was;
    }
    this.behind = 0;
    // Several calm seconds in a row before anything is taken back
    this.calm = mean < want * 1.06 ? this.calm + 1 : 0;
    if (this.calm < 6) return false;
    this.calm = 0;
    if (now > this.retryAt) this.tooSharp = Infinity;
    const up = Math.min(this.top, Math.round(this.ratio * 112) / 100);
    if (up > this.ratio && up < this.tooSharp) { this.ratio = up; this.restUntil = now + 700; return true; }
    return false;
  }
}
