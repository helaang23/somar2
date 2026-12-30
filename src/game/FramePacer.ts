/**
 * Keeps the frame rate steady on whatever phone the game lands on. It watches how long frames
 * really take and gives up, in this order: sharpness down to a comfortable level, then things to
 * draw, then more sharpness. When there is room again it takes them back, slowly.
 * Free of three.js and of the clock, so it can be tested by itself.
 */
export class FramePacer {
  /** Pixel ratio to draw at. */
  public ratio: number;
  /** 0 = the preset as chosen; each step up drops more grass, shadows and close-up soldiers. */
  public shed = 0;

  private target = 60;
  private top: number;
  private floor: number;
  private frames = 0;
  private slow = 0;
  private cpu = 0;
  private calm = 0;
  private restUntil = 0;
  /** A ratio that proved too much, and until when not to try it again. */
  private tooSharp = Infinity;
  private retryAt = 0;
  private patience = 20000;

  constructor(target: number, top: number, floor: number) {
    this.top = this.ratio = top;
    this.floor = floor;
    this.configure(target, top, floor);
  }

  public configure(target: number, top: number, floor: number): void {
    if (this.target === target && this.top === top && this.floor === floor) return;
    this.target = target;
    this.top = top;
    this.floor = Math.min(floor, top);
    this.ratio = top;
    this.shed = 0;
    this.tooSharp = Infinity;
    this.reset();
  }

  /** True when the display runs faster than the player asked for and this refresh should be skipped. */
  public early(sinceLast: number): boolean {
    return sinceLast < (1000 / this.target) * (this.target > 30 ? 0.6 : 0.72);
  }

  private reset(): void { this.frames = this.slow = this.cpu = 0; }

  /** One finished frame: its whole length, the script's part of it, and the time now. True when something changed. */
  public note(ms: number, script: number, now: number): boolean {
    // Loading, a hidden app or a scene change says nothing about the pace of play
    if (ms > 260 || now < this.restUntil) { this.reset(); return false; }
    this.frames++;
    this.slow += ms;
    this.cpu += script;
    if (this.slow < 900 || this.frames < 12) return false;
    const mean = this.slow / this.frames;
    const busy = this.cpu / this.frames;
    this.reset();
    const want = 1000 / this.target;
    const comfort = Math.max(this.floor, Math.min(this.top, 1.45));
    if (mean > want * 1.18) {
      this.calm = 0;
      const scriptBound = busy > mean * 0.72;
      const from = this.ratio;
      const was = this.shed;
      // Badly behind: take a long step at once instead of many small ones
      const step = mean > want * 2 ? 0.72 : mean > want * 1.5 ? 0.82 : 0.9;
      if (scriptBound && this.shed < 3) this.shed++;
      else if (this.ratio > comfort + 0.01) this.ratio = Math.max(comfort, this.ratio * step);
      else if (this.shed < 3) this.shed++;
      else if (mean > want * 1.6) this.ratio = Math.max(this.floor, this.ratio * step);
      if (this.ratio < from) { this.tooSharp = from; this.retryAt = now + this.patience; this.patience = Math.min(180000, this.patience * 2); }
      this.ratio = Math.round(this.ratio * 100) / 100;
      this.restUntil = now + 700;
      return this.ratio !== from || this.shed !== was;
    }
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
