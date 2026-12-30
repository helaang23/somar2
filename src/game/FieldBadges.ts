import * as THREE from 'three';

/** Whose man it is, as far as the ring is concerned; grey is for ground to be taken and men past fighting. */
export type BadgeRing = 'ally' | 'enemy' | 'neutral';

interface Slot {
  key: string;
  el: HTMLElement;
  use: SVGUseElement | null;
  text: HTMLElement | null;
  live: boolean;
  seen: boolean;
  x: number;
  y: number;
  s: number;
  o: number;
  ring: string;
  crest: string;
  label: string;
}

const _p = new THREE.Vector3();

/**
 * Round badges floating over the field. The elements are made once by the HUD and only ever moved:
 * position and size go through `translate3d`/`scale`, so nothing here makes the browser lay out the page.
 */
export class FieldBadges {
  private slots: Slot[] = [];
  private byKey = new Map<string, Slot>();
  private plate: Slot | null = null;
  private w = 1;
  private h = 1;
  private readonly eye = new THREE.Vector3(Infinity, 0, 0);
  private readonly turn = new THREE.Quaternion();
  private fresh = true;
  /** Division badges already placed this round, so the next one can step aside. */
  private readonly placed: number[] = [];

  /** Takes over the pool under `root`, or lets go of it. */
  public attach(root: HTMLElement | null): void {
    this.byKey.clear();
    const slot = (el: HTMLElement): Slot => ({ key: '', el, use: el.querySelector('use'), text: el.querySelector('[data-badge-text]'), live: false, seen: false, x: 0, y: 0, s: 0, o: -1, ring: '', crest: '', label: '' });
    this.slots = root ? [...root.querySelectorAll<HTMLElement>('[data-badge]')].map(slot) : [];
    const plate = root?.querySelector<HTMLElement>('[data-plate]');
    this.plate = plate ? slot(plate) : null;
    this.fresh = true;
  }
  public get ready(): boolean { return this.slots.length > 0; }

  /** Starts a round. False when neither the lens nor the world has moved, so the whole round can be skipped. */
  public begin(cam: THREE.PerspectiveCamera, w: number, h: number, worldStill: boolean): boolean {
    const still = !this.fresh && worldStill && w === this.w && h === this.h && this.eye.distanceToSquared(cam.position) < 1e-6 && 1 - Math.abs(this.turn.dot(cam.quaternion)) < 1e-9;
    if (still) return false;
    this.w = w;
    this.h = h;
    this.eye.copy(cam.position);
    this.turn.copy(cam.quaternion);
    this.fresh = false;
    this.placed.length = 0;
    for (const s of this.slots) s.seen = false;
    if (this.plate) this.plate.seen = false;
    return true;
  }

  /** Shows (or keeps) the badge `key` over a point. Off-screen, faint and surplus badges are simply not shown. */
  public put(cam: THREE.Camera, key: string, ring: BadgeRing, crest: string, x: number, y: number, z: number, scale: number, opacity: number, label: string, major = false): void {
    if (opacity < 0.05) return;
    _p.set(x, y, z).project(cam);
    if (_p.z > 1 || Math.abs(_p.x) > 0.97 || _p.y > (major ? 1.15 : 0.7) || _p.y < -0.86) return;
    let px = (_p.x * 0.5 + 0.5) * this.w;
    let py = (0.5 - _p.y * 0.5) * this.h;
    if (major) {
      // Clear of the balance bar above, and never two on one spot
      py = Math.max(py, this.h < 500 ? 122 : 128);
      const gap = 38 * scale;
      for (let turn = 0; turn < this.placed.length / 2; turn++) {
        let clash = false;
        for (let i = 0; i < this.placed.length; i += 2) if (Math.abs(this.placed[i] - px) < gap - 0.5 && Math.abs(this.placed[i + 1] - py) < 50) { px = this.placed[i] + gap; clash = true; }
        if (!clash) break;
      }
      this.placed.push(px, py);
    }
    let s = this.byKey.get(key);
    if (!s) {
      s = this.slots.find((q) => !q.live && !q.seen);
      if (!s) return;
      s.key = key;
      this.byKey.set(key, s);
    }
    s.seen = true;
    if (s.ring !== ring) { s.ring = ring; s.el.dataset.ring = ring; }
    if (s.crest !== crest) { s.crest = crest; s.use?.setAttribute('href', `#crest-${crest}`); }
    if (s.label !== label && s.text) { s.label = label; s.text.textContent = label; }
    this.move(s, px, py, scale, opacity);
  }
  /** The name plate rides just over the man looked at. */
  public putPlate(cam: THREE.Camera, x: number, y: number, z: number): void {
    if (!this.plate) return;
    _p.set(x, y, z).project(cam);
    if (_p.z > 1 || Math.abs(_p.x) > 0.95 || Math.abs(_p.y) > 0.9) return;
    this.plate.seen = true;
    this.move(this.plate, (_p.x * 0.5 + 0.5) * this.w, (0.5 - _p.y * 0.5) * this.h, 1, 1);
  }
  /** Whatever was not named this round goes back to the pool at once. */
  public end(): void {
    for (const s of this.slots) if (s.live && !s.seen) { this.hide(s); this.byKey.delete(s.key); }
    if (this.plate?.live && !this.plate.seen) this.hide(this.plate);
  }
  public clear(): void {
    for (const s of this.slots) if (s.live) this.hide(s);
    this.byKey.clear();
    if (this.plate?.live) this.hide(this.plate);
    this.fresh = true;
  }

  private hide(s: Slot): void { s.live = false; s.o = -1; s.el.style.visibility = 'hidden'; }
  private move(s: Slot, x: number, y: number, scale: number, opacity: number): void {
    if (!s.live) { s.live = true; s.x = Infinity; s.el.style.visibility = 'visible'; }
    // Less than half a pixel is not worth a write
    if (Math.abs(s.x - x) > 0.5 || Math.abs(s.y - y) > 0.5 || Math.abs(s.s - scale) > 0.02) {
      s.x = x; s.y = y; s.s = scale;
      s.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${scale.toFixed(2)})`;
    }
    if (Math.abs(s.o - opacity) > 0.03) { s.o = opacity; s.el.style.opacity = opacity.toFixed(2); }
  }
}
