/**
 * What happens to a man after he goes down: one fall that is locked to the ground, a few seconds
 * at rest, then he sinks out of sight and his body goes back to the pool. No physics at all.
 * Kept free of three.js so the timing can be checked by itself.
 */
export const FALL = {
  /** Seconds the topple takes, lies still, and takes to sink. */
  drop: 0.95, rest: 3.6, sink: 1,
  /** How far below the ground he goes. */
  depth: 0.8,
  /** How much faster the oldest leaves once the field is full. */
  hurry: 4,
};

export interface Fallen<B> {
  body: B;
  x: number;
  z: number;
  /** Where he was when struck, and the ground he comes to rest on. */
  fromY: number;
  groundY: number;
  t: number;
  rate: number;
}

export const lifeOf = (): number => FALL.drop + FALL.rest + FALL.sink;

/** Height of the body: down to the ground early in the topple, exactly on it at rest, then under. */
export function fallenY(f: Fallen<unknown>): number {
  if (f.t < FALL.drop) {
    const k = Math.min(1, f.t / (FALL.drop * 0.55));
    return f.fromY + (f.groundY - f.fromY) * k * k;
  }
  const s = Math.max(0, f.t - FALL.drop - FALL.rest) / FALL.sink;
  return f.groundY - FALL.depth * s * s * (3 - 2 * s);
}

/** Share of the contact shadow left. */
export const fallenShade = (f: Fallen<unknown>): number => 1 - Math.min(1, Math.max(0, f.t - FALL.drop - FALL.rest) / (FALL.sink * 0.6));

/** A short queue, oldest first. Records are reused, so a long battle leaves nothing for the collector. */
export class FallenField<B> {
  public readonly list: Fallen<B>[] = [];
  private readonly spare: Fallen<B>[] = [];

  constructor(private readonly max: number, private readonly release: (body: B) => void) {}

  public add(body: B, x: number, fromY: number, z: number, groundY: number): void {
    while (this.list.length >= this.max) this.drop(0);
    const f = this.spare.pop() ?? ({} as Fallen<B>);
    f.body = body; f.x = x; f.z = z; f.fromY = fromY; f.groundY = groundY; f.t = 0; f.rate = 1;
    this.list.push(f);
  }

  private drop(i: number): void {
    const f = this.list[i];
    this.list.splice(i, 1);
    this.spare.push(f);
    this.release(f.body);
  }

  public update(dt: number): void {
    // Room is made before it is needed: the oldest leave early while the last places fill
    const over = this.list.length - (this.max - 2);
    for (let i = 0; i < this.list.length; i++) {
      const f = this.list[i];
      if (i < over && f.t >= FALL.drop) f.rate = FALL.hurry;
      // Hurry shortens the rest; the sinking itself always stays smooth
      f.t += dt * (f.t < FALL.drop + FALL.rest ? f.rate : Math.min(2, f.rate));
    }
    for (let i = this.list.length - 1; i >= 0; i--) if (this.list[i].t >= lifeOf()) this.drop(i);
  }

  public clear(): void { while (this.list.length) this.drop(this.list.length - 1); }
}
