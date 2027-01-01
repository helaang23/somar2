import type { CultureId } from '../data/types';

/** Three tavern games, one for each family of peoples. Pure rules plus a modest opponent. */
export type BoardId = 'spears' | 'pits' | 'king';
export const boardOf = (c: CultureId): BoardId => (c === 'qazari' || c === 'khorgan' ? 'pits' : c === 'skarheim' || c === 'volgrad' || c === 'gaeloc' ? 'king' : 'spears');

// ---- Caravan pits: sow the seeds, keep what falls in your store ----------------------------
/** 0–5 the player's pits, 6 their store, 7–12 the rival's pits, 13 the rival's store. */
export interface Pits { p: number[]; turn: 0 | 1; over: boolean }
export const newPits = (): Pits => ({ p: [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0], turn: 0, over: false });
export const pitMoves = (g: Pits): number[] => (g.over ? [] : [0, 1, 2, 3, 4, 5].map((i) => i + (g.turn ? 7 : 0)).filter((i) => g.p[i] > 0));
export function sow(g: Pits, from: number): Pits {
  const p = [...g.p];
  const own = g.turn ? 13 : 6;
  const other = g.turn ? 6 : 13;
  let n = p[from];
  let at = from;
  p[from] = 0;
  while (n) { at = (at + 1) % 14; if (at === other) continue; p[at]++; n--; }
  const home = g.turn ? at >= 7 && at < 13 : at < 6;
  if (home && p[at] === 1 && p[12 - at] > 0) { p[own] += p[12 - at] + 1; p[at] = 0; p[12 - at] = 0; }
  const a = p.slice(0, 6).reduce((x, y) => x + y, 0);
  const b = p.slice(7, 13).reduce((x, y) => x + y, 0);
  if (!a || !b) return { p: p.map((v, i) => (i === 6 ? v + a : i === 13 ? v + b : 0)), turn: 0, over: true };
  return { p, turn: at === own ? g.turn : g.turn ? 0 : 1, over: false };
}
function pitValue(g: Pits, depth: number): number {
  if (g.over || !depth) return g.p[13] - g.p[6];
  const v = pitMoves(g).map((m) => pitValue(sow(g, m), depth - 1));
  return g.turn ? Math.max(...v) : Math.min(...v);
}
export const pitReply = (g: Pits, rnd: () => number): number => pitMoves(g).map((m) => ({ m, v: pitValue(sow(g, m), 3) + rnd() * 3 })).sort((a, b) => b.v - a.v)[0].m;

// ---- Winter king: the king in the middle must reach a corner -------------------------------
export const SIDE = 7;
/** 0 empty, 1 guard, 2 raider, 3 king. */
export interface Hall { c: number[]; turn: 0 | 1; won: 0 | 1 | 2; ply: number }
const CORNERS = [0, 6, 42, 48];
const THRONE = 24;
export const newHall = (): Hall => {
  const c: number[] = Array(49).fill(0);
  c[THRONE] = 3;
  [17, 23, 25, 31].forEach((i) => { c[i] = 1; });
  [3, 10, 21, 22, 26, 27, 38, 45].forEach((i) => { c[i] = 2; });
  return { c, turn: 0, won: 0, ply: 0 };
};
const step = (i: number, d: number): number => {
  const x = (i % SIDE) + [1, -1, 0, 0][d];
  const y = Math.floor(i / SIDE) + [0, 0, 1, -1][d];
  return x < 0 || y < 0 || x >= SIDE || y >= SIDE ? -1 : y * SIDE + x;
};
export function hallMoves(g: Hall, from: number): number[] {
  const me = g.c[from];
  const out: number[] = [];
  for (let d = 0; d < 4; d++) for (let i = step(from, d); i >= 0 && !g.c[i]; i = step(i, d)) if (me === 3 || (!CORNERS.includes(i) && i !== THRONE)) out.push(i);
  return out;
}
const sideOf = (v: number): 0 | 1 | -1 => (v === 2 ? 1 : v ? 0 : -1);
export const hallAll = (g: Hall): [number, number][] => (g.won ? [] : g.c.flatMap((v, i) => (sideOf(v) === g.turn ? hallMoves(g, i).map((j): [number, number] => [i, j]) : [])));
export function slidePiece(g: Hall, from: number, to: number): Hall {
  const c = [...g.c];
  c[to] = c[from];
  c[from] = 0;
  const me = sideOf(c[to]);
  for (let d = 0; d < 4; d++) {
    const foe = step(to, d);
    if (foe < 0 || !c[foe] || sideOf(c[foe]) === me || c[foe] === 3) continue;
    const far = step(foe, d);
    if (far >= 0 && (sideOf(c[far]) === me || CORNERS.includes(far))) c[foe] = 0;
  }
  const king = c.indexOf(3);
  let won: Hall['won'] = CORNERS.includes(king) ? 1 : 0;
  // Raiders, the empty throne and the wall itself hem the king in
  if (!won && me === 1 && [0, 1, 2, 3].every((d) => { const i = step(king, d); return i < 0 || c[i] === 2 || (i === THRONE && !c[i]); })) won = 2;
  const next: Hall = { c, turn: g.turn ? 0 : 1, won, ply: g.ply + 1 };
  if (!won && !hallAll(next).length) next.won = me === 1 ? 2 : 1;
  return next;
}
/** Good for the raiders when high: few open roads to a corner, the king hemmed in, more men left. */
function hallValue(g: Hall): number {
  if (g.won) return g.won === 2 ? 1000 : -1000;
  const king = g.c.indexOf(3);
  const reach = hallMoves(g, king);
  const near = [0, 1, 2, 3].filter((d) => { const i = step(king, d); return i < 0 || g.c[i] === 2; }).length;
  return g.c.filter((v) => v === 2).length * 4 - g.c.filter((v) => v === 1).length * 5 + near * 6 - reach.length * 1.2 - reach.filter((i) => CORNERS.includes(i)).length * 200;
}
export function hallReply(g: Hall, rnd: () => number): [number, number] {
  return hallAll(g).map((m) => {
    const n = slidePiece(g, m[0], m[1]);
    const v = n.won ? hallValue(n) : Math.min(...hallAll(n).map((r) => hallValue(slidePiece(n, r[0], r[1]))));
    return { m, v: v + rnd() * 5 };
  }).sort((a, b) => b.v - a.v)[0].m;
}
