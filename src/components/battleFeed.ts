import { useSyncExternalStore } from 'react';
import type { BattleSnapshot } from '../data/types';

/** Read-outs nobody sees change; they must not wake the interface. */
const QUIET = new Set(['fps', 'drawCalls', 'heading', 'wind', 'targetDistance', 'activeUnitCount', 'allyMorale', 'enemyMorale', 'cameraMode']);

function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) < 0.004;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!same(a[i], b[i])) return false;
    return true;
  }
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  const keys = Object.keys(x);
  if (keys.length !== Object.keys(y).length) return false;
  for (const k of keys) if (!same(x[k], y[k])) return false;
  return true;
}
export function sameView(a: BattleSnapshot, b: BattleSnapshot): boolean {
  for (const k of Object.keys(b) as (keyof BattleSnapshot)[]) if (!QUIET.has(k) && !same(a[k], b[k])) return false;
  return true;
}

/**
 * The battle's read-outs on their way to the interface. They used to pass through the root of the app,
 * which then drew everything again eight times a second; now only the battle screen listens, and only
 * hears of what one could actually see change.
 */
export class BattleFeed {
  private now: BattleSnapshot | null = null;
  private readonly ears = new Set<() => void>();
  public readonly get = (): BattleSnapshot | null => this.now;
  public readonly listen = (f: () => void): (() => void) => { this.ears.add(f); return () => { this.ears.delete(f); }; };
  public push(b: BattleSnapshot | null): void {
    if (b && this.now && sameView(this.now, b)) return;
    this.now = b;
    this.ears.forEach((f) => f());
  }
}
export const useBattle = (feed: BattleFeed): BattleSnapshot | null => useSyncExternalStore(feed.listen, feed.get);
