/** Uniform hash grid over the battlefield: neighbours are found by cell, never by scanning everyone. */
export interface Placed { x: number; z: number }

export class SpatialGrid<T extends Placed> {
  private readonly cells: T[][];
  private readonly used: number[] = [];
  private readonly n: number;

  constructor(public readonly half: number, public readonly size: number) {
    this.n = Math.max(1, Math.ceil((half * 2) / size));
    this.cells = Array.from({ length: this.n * this.n }, () => []);
  }

  private at(v: number): number {
    const i = Math.floor((v + this.half) / this.size);
    return i < 0 ? 0 : i >= this.n ? this.n - 1 : i;
  }

  public rebuild(items: readonly T[]): void {
    for (const c of this.used) this.cells[c].length = 0;
    this.used.length = 0;
    for (const it of items) {
      const c = this.at(it.z) * this.n + this.at(it.x);
      if (!this.cells[c].length) this.used.push(c);
      this.cells[c].push(it);
    }
  }

  /** Visits everyone whose cell touches the square around a point; return true to stop early. */
  public near(x: number, z: number, r: number, visit: (t: T) => boolean | void): void {
    const x1 = this.at(x + r);
    const z1 = this.at(z + r);
    for (let cz = this.at(z - r); cz <= z1; cz++) {
      for (let cx = this.at(x - r); cx <= x1; cx++) {
        const cell = this.cells[cz * this.n + cx];
        for (let i = 0; i < cell.length; i++) if (visit(cell[i])) return;
      }
    }
  }

  /**
   * Lowest-scoring item, searched outward ring by ring. `score` must never fall below the true
   * distance minus `slack`, so the search can stop as soon as no farther ring could win.
   */
  public best(x: number, z: number, max: number, slack: number, score: (t: T) => number): T | null {
    const cx = this.at(x);
    const cz = this.at(z);
    const rings = Math.min(this.n, Math.ceil(max / this.size));
    let pick: T | null = null;
    let low = Infinity;
    for (let r = 0; r <= rings; r++) {
      if (low + slack < (r - 1) * this.size) break;
      for (let j = -r; j <= r; j++) {
        const row = cz + j;
        if (row < 0 || row >= this.n) continue;
        const step = Math.abs(j) === r ? 1 : Math.max(1, r * 2);
        for (let i = -r; i <= r; i += step) {
          const col = cx + i;
          if (col < 0 || col >= this.n) continue;
          const cell = this.cells[row * this.n + col];
          for (let k = 0; k < cell.length; k++) {
            const s = score(cell[k]);
            if (s < low) { low = s; pick = cell[k]; }
          }
        }
      }
    }
    return pick;
  }
}
