import { navigable, walkable } from '../data/naval';
import type { CampaignState } from '../data/types';
import { WORLD_HALF_SIZE } from '../data/world';
import { computePartySpeed } from './gameState';
import { PACE } from './mapAi';

/** Side of a square of the chart the way is searched on, map metres. */
const CELL = 4;
const N = Math.ceil((WORLD_HALF_SIZE * 2) / CELL);
/** Closer than this counts as there. */
const THERE = 0.12;

interface Way { tx: number; tz: number; naval: boolean; pts: { x: number; z: number }[]; short: boolean }
export type March = 'idle' | 'moving' | 'arrived' | 'blocked';

// What each square is, looked up once: 0 unknown, 1 open, 2 closed
const charts = { land: new Uint8Array(N * N), sea: new Uint8Array(N * N) };
const mid = (i: number): number => -WORLD_HALF_SIZE + (i + 0.5) * CELL;
const cellOf = (v: number): number => Math.max(0, Math.min(N - 1, Math.floor((v + WORLD_HALF_SIZE) / CELL)));
function open(naval: boolean, cx: number, cz: number): boolean {
  const chart = naval ? charts.sea : charts.land;
  const i = cz * N + cx;
  if (!chart[i]) chart[i] = (naval ? navigable : walkable)(mid(cx), mid(cz)) ? 1 : 2;
  return chart[i] === 1;
}
/** Whether a straight march from one point to the other stays on passable ground. */
export function clearWay(naval: boolean, ax: number, az: number, bx: number, bz: number): boolean {
  const ok = naval ? navigable : walkable;
  const d = Math.hypot(bx - ax, bz - az);
  const n = Math.ceil(d / 0.3);
  for (let i = 1; i <= n; i++) if (!ok(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)) return false;
  return true;
}

/** Steps between neighbouring squares that turned out to cross a thin bar of the wrong ground; learned as ways are tried. */
const shut = { land: new Set<number>(), sea: new Set<number>() };

/** Shortest way round water (or land, for a ship). Where there is none, the nearest point that can be reached. */
export function plotWay(naval: boolean, ax: number, az: number, tx: number, tz: number): Way {
  if (clearWay(naval, ax, az, tx, tz)) return { tx, tz, naval, pts: [{ x: tx, z: tz }], short: false };
  const sx = cellOf(ax); const sz = cellOf(az);
  const gx = cellOf(tx); const gz = cellOf(tz);
  const goal = gz * N + gx;
  const bars = naval ? shut.sea : shut.land;
  const cost = new Float32Array(N * N).fill(Infinity);
  const from = new Int32Array(N * N).fill(-1);
  const done = new Uint8Array(N * N);
  const heap: number[] = [];
  const rank: number[] = [];
  const guess = (i: number): number => Math.hypot((i % N) - gx, Math.floor(i / N) - gz);
  const push = (i: number, r: number): void => {
    let k = heap.length;
    heap.push(i); rank.push(r);
    while (k > 0) { const p = (k - 1) >> 1; if (rank[p] <= r) break; heap[k] = heap[p]; rank[k] = rank[p]; k = p; }
    heap[k] = i; rank[k] = r;
  };
  const pop = (): number => {
    const top = heap[0];
    const i = heap.pop()!; const r = rank.pop()!;
    const n = heap.length;
    if (n) {
      let k = 0;
      for (;;) { let c = k * 2 + 1; if (c >= n) break; if (c + 1 < n && rank[c + 1] < rank[c]) c++; if (rank[c] >= r) break; heap[k] = heap[c]; rank[k] = rank[c]; k = c; }
      heap[k] = i; rank[k] = r;
    }
    return top;
  };
  const start = sz * N + sx;
  cost[start] = 0;
  push(start, guess(start));
  let best = start;
  while (heap.length) {
    const i = pop();
    if (done[i]) continue;
    done[i] = 1;
    if (guess(i) < guess(best)) best = i;
    if (i === goal) break;
    const cx = i % N; const cz = Math.floor(i / N);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      const x = cx + dx; const z = cz + dz;
      if (x < 0 || z < 0 || x >= N || z >= N || !open(naval, x, z)) continue;
      // No cutting a corner between two closed squares
      if (dx && dz && (!open(naval, cx + dx, cz) || !open(naval, cx, cz + dz))) continue;
      const j = z * N + x;
      if (bars.size && bars.has(i * N * N + j)) continue;
      const c = cost[i] + (dx && dz ? 1.414 : 1);
      if (c < cost[j]) { cost[j] = c; from[j] = i; push(j, c + guess(j)); }
    }
  }
  const cells: { x: number; z: number }[] = [];
  for (let i = best; i !== -1 && i !== start; i = from[i]) cells.unshift({ x: mid(i % N), z: mid(Math.floor(i / N)) });
  // Two open squares can still have a bar between their middles: note it and look for another way
  const known = bars.size;
  for (let k = 1; k < cells.length; k++) if (!clearWay(naval, cells[k - 1].x, cells[k - 1].z, cells[k].x, cells[k].z)) {
    const a = cellOf(cells[k - 1].z) * N + cellOf(cells[k - 1].x); const b = cellOf(cells[k].z) * N + cellOf(cells[k].x);
    bars.add(a * N * N + b); bars.add(b * N * N + a);
  }
  if (bars.size > known) return plotWay(naval, ax, az, tx, tz);
  const end = cells[cells.length - 1] ?? { x: ax, z: az };
  // A quay or a shore village may lie in a square whose middle is closed
  const reach = guess(best) < 3 && clearWay(naval, end.x, end.z, tx, tz);
  if (reach) cells.push({ x: tx, z: tz });
  // Pull the string tight: walk towards the farthest corner in plain sight
  const pts: { x: number; z: number }[] = [];
  let at = { x: ax, z: az };
  for (let i = 0; i < cells.length;) {
    let far = i;
    for (let j = i + 1; j < cells.length && j < i + 40; j++) if (clearWay(naval, at.x, at.z, cells[j].x, cells[j].z)) far = j;
    at = cells[far];
    pts.push(at);
    i = far + 1;
  }
  return { tx, tz, naval, pts, short: !reach };
}

let way: Way | null = null;
const stood = { x: Infinity, z: Infinity };
/** Marches the hero's own party for some hours of road towards where it was sent; mutates the draft. */
export function heroMarch(s: CampaignState, march: number): March {
  if (s.partyTargetX === null || s.partyTargetZ === null || s.currentSettlementId) return 'idle';
  const halt = (r: March): March => { s.partyTargetX = s.partyTargetZ = null; way = null; return r; };
  const { partyTargetX: tx, partyTargetZ: tz, partyOnShip: naval } = s;
  const last = way?.pts[0];
  // A quarry on the move shifts the goal a little every step: keep the way until it has drifted off
  const drift = way ? Math.hypot(way.tx - tx, way.tz - tz) : Infinity;
  // Not where the last step ended: another campaign was loaded, or the party was moved
  const astray = !last || way!.naval !== naval || Math.hypot(stood.x - s.partyX, stood.z - s.partyZ) > 0.5;
  if (astray || drift > 1.5) way = plotWay(naval, s.partyX, s.partyZ, tx, tz);
  // (a short step of the quarry on open ground needs no new search)
  else if (drift > 0 && !way!.short && way!.pts.length === 1) { way!.pts[0] = { x: tx, z: tz }; way!.tx = tx; way!.tz = tz; }
  const route = way!;
  stood.x = s.partyX; stood.z = s.partyZ;
  // Woods, fords and nightfall slow the column where it actually is
  s.partySpeed = computePartySpeed(s);
  let left = Math.max(1, s.partySpeed) * PACE * march;
  const ok = naval ? navigable : walkable;
  while (route.pts.length) {
    const p = route.pts[0];
    const d = Math.hypot(p.x - s.partyX, p.z - s.partyZ);
    if (d <= THERE) { route.pts.shift(); continue; }
    if (left <= 0) return 'moving';
    const go = Math.min(d, left);
    let x = s.partyX + ((p.x - s.partyX) / d) * go;
    let z = s.partyZ + ((p.z - s.partyZ) / d) * go;
    // A sliver thinner than the way was checked at is stepped over
    for (let over = 0.1; over < 0.45 && go + over <= d && !ok(x, z); over += 0.1) { x = s.partyX + ((p.x - s.partyX) / d) * (go + over); z = s.partyZ + ((p.z - s.partyZ) / d) * (go + over); }
    // Standing off the passable ground already (an old save, a landing), any step out of it is allowed
    if (!ok(x, z) && ok(s.partyX, s.partyZ)) return halt('blocked');
    s.partyX = stood.x = x;
    s.partyZ = stood.z = z;
    left -= go;
  }
  return halt(route.short ? 'blocked' : 'arrived');
}
