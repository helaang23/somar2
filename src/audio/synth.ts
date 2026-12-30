/**
 * Every sound of the game, worked out by arithmetic: struck metal, wood, hooves, voices and an
 * orchestra. Each is computed once into a short recording and then simply played back, which costs a
 * phone next to nothing and allows far richer sounds than live oscillators.
 * Pure: no browser objects, so it runs in a worker and in tests.
 */
export const RATE = 32000;

export interface Sample {
  name: string;
  data: Float32Array;
  /** Pitch it was recorded at, for instruments. */
  midi?: number;
  /** Seconds between which a held note repeats. */
  loop?: [number, number];
}

const TAU = Math.PI * 2;
type Rnd = () => number;
const dice = (seed: number): Rnd => {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};
const hz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);
const make = (sec: number): Float32Array => new Float32Array(Math.ceil(sec * RATE));

/** Two-pole filter whose centre may move; adds its output to nothing, returns a new signal. */
function filter(x: Float32Array, kind: 'low' | 'band' | 'high', f: number | ((t: number) => number), q = 0.8): Float32Array {
  const out = new Float32Array(x.length);
  let lo = 0;
  let bd = 0;
  let g = 0;
  const d = 1 / q;
  for (let i = 0; i < x.length; i++) {
    if (i % 16 === 0) g = 2 * Math.sin(Math.PI * Math.min(0.16, (typeof f === 'number' ? f : f(i / RATE)) / RATE));
    lo += g * bd;
    const hi = x[i] - lo - d * bd;
    bd += g * hi;
    out[i] = kind === 'low' ? lo : kind === 'band' ? bd * d : hi;
  }
  return out;
}
function noise(sec: number, rnd: Rnd): Float32Array {
  const x = make(sec);
  for (let i = 0; i < x.length; i++) x[i] = rnd() * 2 - 1;
  return x;
}
/** Multiplies by an attack and an exponential fall to -60 dB at `sec`. */
function shape(x: Float32Array, attack: number, sec: number, from = 0): Float32Array {
  const a = Math.max(1, attack * RATE);
  const s = from * RATE;
  for (let i = 0; i < x.length; i++) {
    const n = i - s;
    x[i] *= n < 0 ? 0 : n < a ? n / a : Math.exp((-6.9 * (n - a)) / (sec * RATE));
  }
  return x;
}
function add(to: Float32Array, x: Float32Array, k = 1, at = 0): Float32Array {
  const o = Math.round(at * RATE);
  for (let i = 0; i < x.length && i + o < to.length; i++) to[i + o] += x[i] * k;
  return to;
}
/** Evens the loudness, rounds off the ends and softly limits. */
function finish(x: Float32Array, peak = 0.9, drive = 1): Float32Array {
  let m = 1e-6;
  for (let i = 0; i < x.length; i++) { if (drive !== 1) x[i] = Math.tanh(x[i] * drive); m = Math.max(m, Math.abs(x[i])); }
  const tail = Math.min(x.length, Math.floor(0.012 * RATE));
  for (let i = 0; i < x.length; i++) x[i] *= (peak / m) * Math.min(1, (x.length - 1 - i) / tail, (i + 1) / 24);
  return x;
}
/** Something solid struck: each partial [frequency, strength, seconds] rings by itself. */
function struck(sec: number, partials: [number, number, number][], rnd: Rnd): Float32Array {
  const x = make(sec);
  partials.forEach(([f, k, d]) => {
    const w = (TAU * f) / RATE;
    const fall = Math.exp(-6.9 / (d * RATE));
    let e = k;
    let p = rnd() * TAU;
    for (let i = 0; i < x.length && e > 1e-4; i++) { x[i] += Math.sin(p) * e; p += w; e *= fall; }
  });
  return x;
}
function thump(sec: number, from: number, to: number, fall: number): Float32Array {
  const x = make(sec);
  let p = 0;
  for (let i = 0; i < x.length; i++) { const t = i / RATE; p += (TAU * (to + (from - to) * Math.exp(-t * 28))) / RATE; x[i] = Math.sin(p) * Math.exp((-6.9 * t) / fall); }
  return x;
}

// ==================== STEEL, WOOD, STRINGS, HOOVES ====================
function blade(rnd: Rnd, base: number, ring: number, bite: number): Float32Array {
  const parts: [number, number, number][] = [1, 1.51, 2.09, 2.74, 3.63, 4.42, 5.9].map((r, i) => [base * r * (0.97 + rnd() * 0.06), 0.9 / (1 + i * 0.45), ring * (1 - i * 0.09) * (0.7 + rnd() * 0.6)]);
  // Two blades beat against each other
  parts.push([base * 1.012, 0.55, ring * 0.8]);
  const x = struck(ring * 1.1, parts, rnd);
  add(x, shape(filter(noise(0.06, rnd), 'high', 3800), 0.0005, 0.045), bite);
  add(x, thump(0.09, 420, 150, 0.08), 0.7);
  // Scrape as the edges part
  if (rnd() < 0.6) add(x, shape(filter(noise(0.16, rnd), 'band', (t) => 3200 + t * 9000, 3), 0.03, 0.12), 0.35, 0.03);
  return finish(x, 0.9, 1.3);
}
function plate(rnd: Rnd): Float32Array {
  const f = 300 + rnd() * 160;
  const x = struck(0.32, [[f, 1, 0.1], [f * 1.9, 0.8, 0.13], [f * 3.2, 0.6, 0.16], [f * 5.3, 0.4, 0.12], [f * 7.9, 0.25, 0.08]], rnd);
  add(x, thump(0.16, 190, 70, 0.13), 1.5);
  add(x, shape(filter(noise(0.08, rnd), 'band', 2300, 1.2), 0.0005, 0.06), 1.1);
  return finish(x, 0.9, 1.5);
}
function mail(rnd: Rnd): Float32Array {
  const x = add(make(0.3), thump(0.18, 160, 62, 0.14), 1.6);
  for (let i = 0; i < 9; i++) add(x, struck(0.06, [[2600 + rnd() * 3800, 0.2, 0.04]], rnd), 1, rnd() * 0.09);
  add(x, shape(filter(noise(0.12, rnd), 'band', 3400, 1), 0.001, 0.09), 0.9);
  return finish(x, 0.85, 1.3);
}
function cloth(rnd: Rnd): Float32Array {
  const x = add(make(0.24), thump(0.2, 150, 52, 0.17), 1.5);
  add(x, shape(filter(noise(0.12, rnd), 'low', 900 + rnd() * 500), 0.001, 0.09), 1.5);
  return finish(x, 0.85, 1.4);
}
function wood(rnd: Rnd): Float32Array {
  const f = 170 + rnd() * 70;
  const x = struck(0.34, [[f, 1, 0.16], [f * 2.3, 0.8, 0.1], [f * 3.9, 0.55, 0.06], [f * 6.1, 0.3, 0.035]], rnd);
  add(x, thump(0.2, 210, 74, 0.16), 1.2);
  add(x, shape(filter(noise(0.05, rnd), 'low', 2600), 0.0005, 0.03), 1.3);
  if (rnd() < 0.5) add(x, struck(0.2, [[1900 + rnd() * 700, 0.24, 0.16], [3300, 0.12, 0.1]], rnd));
  return finish(x, 0.9, 1.5);
}
function whoosh(rnd: Rnd, sec: number, low: number, high: number): Float32Array {
  const x = filter(noise(sec, rnd), 'band', (t) => low + (high - low) * Math.sin(Math.min(1, t / sec) * Math.PI), 2.2);
  for (let i = 0; i < x.length; i++) x[i] *= Math.pow(Math.sin((i / x.length) * Math.PI), 1.8);
  return finish(x, 0.8);
}
function bow(rnd: Rnd): Float32Array {
  const f = 96 + rnd() * 26;
  const x = struck(0.36, [[f, 1, 0.22], [f * 2.02, 0.7, 0.16], [f * 3.05, 0.5, 0.1], [f * 5.1, 0.3, 0.06]], rnd);
  add(x, shape(filter(noise(0.03, rnd), 'high', 1800), 0.0005, 0.02), 1.1);
  add(x, whoosh(rnd, 0.22, 900, 2600), 0.35, 0.02);
  return finish(x, 0.85, 1.2);
}
function crossbow(rnd: Rnd): Float32Array {
  const x = add(add(make(0.3), wood(rnd), 0.7), thump(0.1, 330, 110, 0.08), 0.9);
  add(x, struck(0.2, [[1450, 0.3, 0.08], [2380, 0.2, 0.06]], rnd));
  return finish(x, 0.9, 1.4);
}
function stick(rnd: Rnd): Float32Array {
  const f = 260 + rnd() * 120;
  const x = struck(0.26, [[f, 1, 0.05], [f * 2.6, 0.5, 0.035]], rnd);
  // The shaft shivers
  for (let i = 0; i < x.length; i++) { const t = i / RATE; x[i] += Math.sin(TAU * 62 * t) * Math.sin(TAU * 240 * t) * 0.3 * Math.exp(-t * 16); }
  add(x, shape(filter(noise(0.03, rnd), 'low', 3000), 0.0005, 0.018), 1.1);
  return finish(x, 0.85);
}
function hoof(rnd: Rnd): Float32Array {
  const x = add(make(0.2), thump(0.16, 150 + rnd() * 50, 58, 0.12), 1.4);
  add(x, struck(0.05, [[620 + rnd() * 260, 0.4, 0.03]], rnd));
  add(x, shape(filter(noise(0.12, rnd), 'band', 700, 0.8), 0.002, 0.08), 0.9);
  return finish(x, 0.85);
}
function step(rnd: Rnd): Float32Array {
  const x = add(make(0.16), shape(filter(noise(0.14, rnd), 'band', 1300 + rnd() * 900, 0.7), 0.012, 0.09), 1);
  add(x, thump(0.09, 120, 60, 0.07), 0.7);
  if (rnd() < 0.6) add(x, struck(0.05, [[3800 + rnd() * 1500, 0.12, 0.04]], rnd), 1, 0.02);
  return finish(x, 0.6);
}
function crash(rnd: Rnd): Float32Array {
  const x = add(make(1.1), thump(0.7, 120, 34, 0.55), 1.8);
  add(x, shape(filter(noise(0.9, rnd), 'low', 700), 0.002, 0.6), 1.6);
  for (let i = 0; i < 8; i++) add(x, wood(rnd), 0.35 * rnd(), rnd() * 0.45);
  return finish(x, 0.95, 1.6);
}
function hammer(rnd: Rnd): Float32Array {
  const f = 780 + rnd() * 120;
  const x = struck(0.9, [[f, 0.9, 0.7], [f * 2.71, 0.7, 0.5], [f * 4.9, 0.35, 0.3], [f * 7.3, 0.2, 0.18]], rnd);
  add(x, thump(0.16, 240, 80, 0.12), 1.4);
  add(x, shape(filter(noise(0.03, rnd), 'high', 3000), 0.0003, 0.02), 1);
  return finish(x, 0.9, 1.3);
}

// ==================== VOICES ====================
/** Many throats at once: buzzing pitches shaped by the resonances of an open mouth. */
function throats(sec: number, people: number, low: number, high: number, bend: (t: number) => number, vowel: [number, number, number], rnd: Rnd): Float32Array {
  const raw = make(sec);
  for (let p = 0; p < people; p++) {
    const f = low * Math.pow(high / low, rnd());
    const late = rnd() * 0.09;
    const wob = 4 + rnd() * 3;
    let ph = rnd();
    for (let i = Math.floor(late * RATE); i < raw.length; i++) {
      const t = i / RATE;
      ph += (f * bend(t / sec) * (1 + 0.012 * Math.sin(TAU * wob * t + p))) / RATE;
      ph -= Math.floor(ph);
      raw[i] += (ph < 0.3 ? 1 - ph / 0.15 : -1 + (ph - 0.3) * 1.43) + (rnd() - 0.5) * 0.9;
    }
  }
  const x = make(sec);
  add(x, filter(raw, 'band', vowel[0], 5), 1);
  add(x, filter(raw, 'band', vowel[1], 7), 0.7);
  add(x, filter(raw, 'band', vowel[2], 8), 0.35);
  return x;
}
function cry(rnd: Rnd, people: number): Float32Array {
  const sec = 1.5 + rnd() * 0.4;
  const x = throats(sec, people, 120, 250, (k) => 0.82 + 0.3 * Math.sin(Math.min(1, k * 1.5) * Math.PI * 0.75), [720, 1150, 2500], rnd);
  for (let i = 0; i < x.length; i++) { const k = i / x.length; x[i] *= Math.min(1, k * 9) * Math.pow(1 - k, 1.1); }
  return finish(x, 0.85, 1.5);
}
function grunt(rnd: Rnd): Float32Array {
  const x = throats(0.28, 1, 105, 155, (k) => 1.25 - 0.5 * k, [560 + rnd() * 160, 1050, 2400], rnd);
  for (let i = 0; i < x.length; i++) { const k = i / x.length; x[i] *= Math.min(1, k * 14) * Math.pow(1 - k, 1.6); }
  return finish(x, 0.75, 1.3);
}
/** The tail is folded into the start, so the recording can go round for ever. */
function round(x: Float32Array, over: number): Float32Array {
  const n = Math.floor(over * RATE);
  const len = x.length - n;
  const out = x.slice(0, len);
  for (let i = 0; i < n; i++) { const k = i / n; out[i] = x[i] * Math.sqrt(k) + x[len + i] * Math.sqrt(1 - k); }
  return out;
}
function warfare(rnd: Rnd): Float32Array {
  const x = make(9);
  add(x, filter(noise(9, rnd), 'band', 380, 0.7), 0.16);
  const far: Float32Array[] = [blade(rnd, 1250, 0.5, 0.6), blade(rnd, 930, 0.6, 0.6), plate(rnd), wood(rnd), cry(rnd, 6), cry(rnd, 9), hoof(rnd)].map((s) => filter(s, 'low', 1700));
  for (let i = 0; i < 95; i++) add(x, far[Math.floor(rnd() * rnd() * far.length)], 0.1 + rnd() * 0.3, rnd() * 8.4);
  return finish(round(x, 1.2), 0.8);
}
function murmur(rnd: Rnd, loud: boolean): Float32Array {
  const x = make(8);
  const v = throats(0.34, 1, 110, 210, (k) => 1.1 - 0.2 * k, [520, 1200, 2400], rnd);
  const w = throats(0.26, 1, 170, 280, (k) => 0.95 + 0.2 * k, [680, 1500, 2600], rnd);
  [v, w].forEach((s) => { for (let i = 0; i < s.length; i++) s[i] *= Math.sin((i / s.length) * Math.PI); });
  for (let i = 0; i < (loud ? 230 : 120); i++) add(x, rnd() < 0.55 ? v : w, 0.15 + rnd() * 0.5, rnd() * 7.6);
  add(x, filter(noise(8, rnd), 'band', 560, 0.8), loud ? 0.9 : 0.3);
  if (!loud) for (let i = 0; i < 9; i++) add(x, struck(0.3, [[2100 + rnd() * 1400, 0.5, 0.2], [4300 + rnd() * 900, 0.3, 0.12]], rnd), 2.5 + rnd() * 2, rnd() * 7);
  return finish(round(x, 1), 0.7);
}
function sea(rnd: Rnd): Float32Array {
  const x = filter(noise(11, rnd), 'low', (t) => 330 + 420 * Math.pow(Math.sin((t / 5.5) * Math.PI) ** 2, 2));
  for (let i = 0; i < x.length; i++) x[i] *= 0.35 + 0.65 * Math.sin((i / RATE / 5.5) * Math.PI) ** 2;
  return finish(round(x, 1), 0.7);
}
function wind(rnd: Rnd): Float32Array {
  const x = filter(noise(12, rnd), 'band', (t) => 300 + 130 * Math.sin(t * 0.9) + 90 * Math.sin(t * 2.3 + 1), 1.6);
  for (let i = 0; i < x.length; i++) { const t = i / RATE; x[i] *= 0.55 + 0.3 * Math.sin(t * 0.7) + 0.15 * Math.sin(t * 1.9 + 2); }
  return finish(round(x, 1.5), 0.6);
}
function fire(rnd: Rnd): Float32Array {
  const x = add(make(7), filter(noise(7, rnd), 'low', 320), 0.5);
  for (let i = 0; i < 90; i++) add(x, shape(filter(noise(0.03, rnd), 'band', 1200 + rnd() * 3600, 1.4), 0.0005, 0.008 + rnd() * 0.02), rnd() * rnd() * 3, rnd() * 6.8);
  return finish(round(x, 0.6), 0.7);
}
function bird(rnd: Rnd): Float32Array {
  const x = make(0.9);
  const f = 2300 + rnd() * 1500;
  let p = 0;
  const calls = 2 + Math.floor(rnd() * 3);
  for (let i = 0; i < x.length; i++) {
    const t = i / RATE;
    const k = (t / 0.9) * calls;
    const in1 = k - Math.floor(k);
    p += (TAU * f * (1 + 0.22 * Math.sin(in1 * Math.PI * 1.6) - 0.03 * Math.floor(k))) / RATE;
    x[i] = Math.sin(p) * Math.pow(Math.max(0, Math.sin(Math.min(1, in1 * 1.7) * Math.PI)), 1.4);
  }
  return finish(x, 0.5);
}

// ==================== ORCHESTRA ====================
/** Karplus-Strong: a burst of noise running round a string of the right length. */
function string(midi: number, sec: number, bright: number, rnd: Rnd): Float32Array {
  const f = hz(midi);
  const span = RATE / f;
  const n = Math.floor(span - 0.5);
  const frac = span - 0.5 - n;
  const line = new Float32Array(n + 1);
  let last = 0;
  for (let i = 0; i <= n; i++) { last += (rnd() * 2 - 1 - last) * bright; line[i] = last; }
  const x = make(sec);
  const keep = Math.pow(0.001, 1 / (f * sec * 0.9));
  let at = 0;
  let old = 0;
  for (let i = 0; i < x.length; i++) {
    const a = line[at];
    const b = line[(at + 1) % (n + 1)];
    const v = b + (a - b) * frac;
    x[i] = v;
    line[at] = (v * 0.5 + old * 0.5) * keep;
    old = v;
    at = (at + 1) % (n + 1);
  }
  // Wooden body
  add(x, filter(x, 'band', 210, 1.5), 0.6);
  return finish(x, 0.9);
}
/** A section of players on one note, held in a loop. */
function section(midi: number, sec: number, players: number, spread: number, harm: (n: number, t: number) => number, air: number, rnd: Rnd): Float32Array {
  const f = hz(midi);
  const x = make(sec);
  const top = Math.min(18, Math.floor((RATE * 0.32) / f));
  // One wave cycle for the soft and one for the bright tone, mixed over time
  const size = 1024;
  const soft = new Float32Array(size + 1);
  const hard = new Float32Array(size + 1);
  for (let h = 1; h <= top; h++) {
    const p = rnd() * TAU;
    for (let i = 0; i <= size; i++) { const s = Math.sin((TAU * h * i) / size + p); soft[i] += s * harm(h, 0); hard[i] += s * harm(h, 1); }
  }
  for (let k = 0; k < players; k++) {
    const tune = f * Math.pow(2, ((rnd() - 0.5) * spread) / 1200);
    const vib = 4.6 + rnd() * 1.2;
    const wide = 0.0022 + rnd() * 0.0022;
    let ph = rnd();
    const lag = rnd() * TAU;
    for (let i = 0; i < x.length; i++) {
      const t = i / RATE;
      ph += (tune * (1 + wide * Math.min(1, t * 2) * Math.sin(TAU * vib * t + lag))) / RATE;
      ph -= Math.floor(ph);
      const at = (ph * size) | 0;
      const open = Math.min(1, t * 3);
      x[i] += soft[at] + (hard[at] - soft[at]) * open;
    }
  }
  if (air) add(x, filter(noise(sec, rnd), 'band', Math.min(5000, f * 3), 1.2), air * players);
  return x;
}
const HOLD: [number, number] = [0.7, 2.7];
/** Folds the end of the loop into what comes before its start, so the turn cannot be heard. */
function held(x: Float32Array): Float32Array {
  const [a, b] = HOLD.map((t) => Math.floor(t * RATE));
  const n = Math.floor(0.45 * RATE);
  for (let i = 0; i < n; i++) { const k = i / n; x[b - n + i] = x[b - n + i] * Math.cos((k * Math.PI) / 2) + x[a - n + i] * Math.sin((k * Math.PI) / 2); }
  let m = 1e-6;
  for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]));
  for (let i = 0; i < x.length; i++) x[i] *= (0.9 / m) * Math.min(1, i / 96);
  return x.slice(0, b + 64);
}
const strings = (midi: number, rnd: Rnd): Float32Array => held(section(midi, 2.72, 5, 17, (n, t) => Math.pow(n, t ? -1.05 : -1.7) * (n % 5 === 0 ? 0.6 : 1), 0.004, rnd));
const brass = (midi: number, rnd: Rnd): Float32Array => held(section(midi, 2.72, 3, 9, (n, t) => (t ? Math.exp(-n * 0.17) * (n === 1 ? 0.8 : 1) : Math.exp(-n * 0.6)), 0.002, rnd));
const flute = (midi: number, rnd: Rnd): Float32Array => held(section(midi, 2.72, 1, 0, (n) => [0, 1, 0.34, 0.12, 0.05][n] ?? 0, 0.05, rnd));
function choir(midi: number, rnd: Rnd): Float32Array {
  // Resonances of a sung "ah", darker for the men
  const f = hz(midi);
  const men = midi < 57;
  const at = (h: number): number => { const y = h * f; const peak = (c: number, w: number, k: number): number => k * Math.exp(-(((y - c) / w) ** 2)); return 0.05 / h + peak(men ? 560 : 740, 170, 1) + peak(men ? 980 : 1180, 190, 0.55) + peak(2600, 330, 0.16); };
  return held(section(midi, 2.72, 7, 32, (n) => at(n) / Math.sqrt(n), 0.012, rnd));
}
function spiccato(midi: number, rnd: Rnd): Float32Array {
  const x = section(midi, 0.42, 4, 14, (n) => Math.pow(n, -0.95), 0.02, rnd);
  add(x, shape(filter(noise(0.04, rnd), 'band', 2600, 1), 0.001, 0.025), 1.2);
  return finish(shape(x, 0.006, 0.36));
}
function warDrum(rnd: Rnd): Float32Array {
  const x = add(make(1.5), thump(1.1, 170, 62, 0.8), 1.3);
  // Skin and shell: what a small loudspeaker can still tell of a big drum
  add(x, struck(0.7, [[124, 0.9, 0.6], [186, 0.7, 0.42], [262, 0.5, 0.3], [371, 0.3, 0.2], [540, 0.16, 0.12]], rnd));
  add(x, shape(filter(noise(0.12, rnd), 'band', 760, 0.7), 0.0008, 0.08), 2.2);
  return finish(x, 0.95, 1.5);
}
function frameDrum(rnd: Rnd): Float32Array {
  const f = 176 + rnd() * 20;
  const x = struck(0.4, [[f, 1, 0.3], [f * 1.59, 0.55, 0.2], [f * 2.14, 0.4, 0.14], [f * 2.65, 0.25, 0.1]], rnd);
  add(x, shape(filter(noise(0.05, rnd), 'band', 1900, 0.8), 0.0006, 0.035), 1);
  return finish(x, 0.85, 1.2);
}
function snare(rnd: Rnd): Float32Array {
  const x = struck(0.3, [[196, 0.8, 0.14], [332, 0.4, 0.09]], rnd);
  add(x, shape(filter(noise(0.26, rnd), 'high', 1700), 0.0008, 0.16), 0.7);
  return finish(x, 0.8, 1.2);
}
function cymbal(rnd: Rnd): Float32Array {
  const parts: [number, number, number][] = Array.from({ length: 26 }, () => [900 + rnd() * rnd() * 9500, 0.1 + rnd() * 0.12, 0.7 + rnd() * 1.6]);
  const x = struck(2.4, parts, rnd);
  add(x, shape(filter(noise(2.2, rnd), 'high', 4200), 0.003, 1.5), 0.55);
  return finish(x, 0.75);
}
function swell(rnd: Rnd): Float32Array {
  const x = cymbal(rnd);
  for (let i = 0, j = x.length - 1; i < j; i++, j--) [x[i], x[j]] = [x[j], x[i]];
  return finish(x, 0.6);
}
function bell(rnd: Rnd): Float32Array {
  const f = hz(57);
  return finish(struck(3.2, [[f * 0.5, 0.5, 3], [f, 1, 2.6], [f * 1.19, 0.6, 1.9], [f * 1.5, 0.4, 1.5], [f * 2, 0.55, 1.3], [f * 2.66, 0.3, 0.8], [f * 4.2, 0.16, 0.5]], rnd), 0.85);
}

export interface Recipe { name: string; midi?: number; loop?: [number, number]; run: (rnd: Rnd) => Float32Array }
const many = (name: string, n: number, run: (r: Rnd, i: number) => Float32Array): Recipe[] => Array.from({ length: n }, (_, i) => ({ name, run: (r: Rnd) => run(r, i) }));
const tuned = (name: string, pitches: number[], run: (m: number, r: Rnd) => Float32Array, loop?: [number, number]): Recipe[] => pitches.map((midi) => ({ name, midi, loop, run: (r: Rnd) => run(midi, r) }));

/** In the order they are needed: buttons and the menu's instruments first, the din of battle last. */
export const RECIPES: Recipe[] = [
  ...many('click', 3, (r, i) => finish(add(struck(0.07, [[430 + i * 60, 1, 0.035], [1120 + i * 90, 0.35, 0.02]], r), shape(filter(noise(0.02, r), 'low', 2400), 0.0005, 0.012), 0.8), 0.6)),
  ...tuned('harp', [50, 62, 74], (m, r) => string(m, 2.4, 0.42, r)),
  ...tuned('strings', [38, 50, 62], strings, HOLD),
  ...tuned('flute', [69], flute, HOLD),
  ...tuned('choir', [48, 60], choir, HOLD),
  ...tuned('horn', [41, 53, 65], brass, HOLD),
  ...tuned('lute', [48, 60, 72], (m, r) => string(m, 1.7, 0.85, r)),
  ...many('frame', 2, frameDrum),
  ...many('taiko', 2, warDrum),
  ...many('wind', 1, wind),
  ...many('bird', 4, bird),
  ...many('coin', 3, (r) => finish(add(struck(0.4, [[2350 + r() * 500, 1, 0.26], [3900 + r() * 600, 0.6, 0.2], [6100, 0.3, 0.1]], r), struck(0.3, [[2900 + r() * 500, 0.8, 0.22]], r), 1, 0.05), 0.6)),
  ...tuned('spiccato', [43, 55, 67], spiccato),
  ...many('swing', 4, (r, i) => whoosh(r, 0.24 + i * 0.04, 260, 1500 - i * 220)),
  ...many('blade', 5, (r) => blade(r, 760 + r() * 620, 0.42 + r() * 0.3, 1)),
  ...many('parry', 2, (r) => blade(r, 1500 + r() * 300, 1, 1.4)),
  ...many('plate', 4, plate), ...many('mail', 3, mail), ...many('cloth', 3, cloth), ...many('wood', 4, wood),
  ...many('hoof', 4, hoof), ...many('step', 4, step), ...many('bow', 3, bow), ...many('crossbow', 2, crossbow),
  ...many('whiz', 3, (r) => whoosh(r, 0.3, 1500, 3300)), ...many('stick', 3, stick), ...many('grunt', 5, grunt),
  ...many('cymbal', 1, cymbal), ...many('snare', 2, snare), ...many('swell', 1, swell),
  ...many('crash', 2, crash), ...many('heart', 1, () => finish(add(add(make(0.6), thump(0.25, 74, 42, 0.2)), thump(0.25, 66, 38, 0.2), 0.75, 0.2), 0.9)),
  ...many('cry', 3, (r, i) => cry(r, 10 + i * 5)), ...many('hammer', 3, hammer), ...many('bell', 1, bell),
  ...many('war', 1, warfare), ...many('crowd', 1, (r) => murmur(r, true)), ...many('tavern', 1, (r) => murmur(r, false)), ...many('fire', 1, fire), ...many('sea', 1, sea),
];

export function render(index: number): Sample {
  const r = RECIPES[index];
  return { name: r.name, midi: r.midi, loop: r.loop, data: r.run(dice(7919 * (index + 1))) };
}
