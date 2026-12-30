/** Frame pacing on phones of different strength, and every synthesised sound. */
import { FramePacer } from '../src/game/FramePacer';
import fs from 'fs';
import { pickDroid } from '../src/audio/voices';
import { RECIPES, render } from '../src/audio/synth';

let bad = 0;
const ok = (good: boolean, what: string): void => { if (!good) bad++; console.log(`${good ? 'OK  ' : 'FAIL'} ${what}`); };

/** 90 seconds on a phone whose frame costs a fixed part and a part for every pixel. */
function phone(fixed: number, perPixel: number, script: number, target = 60, refresh = 60): { fps: number; ratio: number; shed: number; changes: number } {
  const p = new FramePacer(target, 2, 1.2);
  const vsync = 1000 / refresh;
  const tail: number[] = [];
  let now = 0;
  let last = 0;
  let changes = 0;
  while (now < 90000) {
    const k = [1, 0.82, 0.68, 0.55][p.shed];
    const cpu = script * k;
    now += Math.max(vsync, Math.ceil(Math.max((fixed + perPixel * p.ratio ** 2) * k, cpu) / vsync - 0.05) * vsync);
    if (p.early(now - last)) continue;
    const ms = now - last;
    last = now;
    if (p.note(ms, cpu, now)) changes++;
    if (now > 60000) tail.push(ms);
  }
  return { fps: Math.round(1000 / (tail.reduce((a, b) => a + b, 0) / tail.length)), ratio: p.ratio, shed: p.shed, changes };
}
const strong = phone(3, 2, 5);
ok(strong.fps === 60 && strong.ratio === 2 && !strong.changes, `strong phone keeps full sharpness at ${strong.fps} fps`);
const mid = phone(5, 5, 8);
ok(mid.fps >= 55 && mid.ratio >= 1.4 && mid.changes < 10, `middling phone: ${mid.fps} fps at ratio ${mid.ratio}, ${mid.changes} changes in 90 s`);
const weak = phone(8, 8, 10);
ok(weak.fps >= 55 && weak.ratio >= 1.4, `weak phone: ${weak.fps} fps at ratio ${weak.ratio}, shed ${weak.shed}`);
const slowest = phone(16, 12, 14);
ok(slowest.fps >= 30 && slowest.ratio >= 1.2, `slowest phone: ${slowest.fps} fps at ratio ${slowest.ratio}`);
const thinker = phone(4, 2, 24);
ok(thinker.fps >= 55 && thinker.ratio === 2, `script-bound phone sheds work, not sharpness: ${thinker.fps} fps`);
ok(phone(3, 2, 5, 60, 120).fps === 60, '120 Hz screen held to 60');
ok(phone(8, 6, 10, 30, 60).fps === 30, 'a target of 30 is kept');

const flaws: string[] = [];
let seconds = 0;
RECIPES.forEach((r, i) => {
  const { data } = render(i);
  seconds += data.length / 32000;
  let peak = 0;
  for (const v of data) { if (!Number.isFinite(v)) { flaws.push(`${r.name}: not a number`); break; } peak = Math.max(peak, Math.abs(v)); }
  if (peak < 0.3 || peak > 1) flaws.push(`${r.name}: peak ${peak.toFixed(2)}`);
  if (Math.abs(data[0]) > 0.35) flaws.push(`${r.name}: starts with a crack`);
});
ok(!flaws.length, `${RECIPES.length} sounds, ${seconds.toFixed(0)} s, all clean ${flaws.join('; ')}`);

// Every sound the game asks for by name must exist, recorded or worked out
const field = JSON.parse(fs.readFileSync('src/assets/audio/field.json', 'utf8')) as { rate: number; takes: [string, number, number, number][] };
const known = new Set([...field.takes.map((x) => x[0]), ...RECIPES.map((x) => x.name)]);
const asked = new Set<string>();
for (const f of ['src/core/audio.ts', 'src/game/SolmarEngine.ts', 'src/App.tsx']) for (const m of fs.readFileSync(f, 'utf8').matchAll(/(?:fx|around)\(([^;]*?)[,)]\s*(?:\{|vol|Math|r |0)/g)) for (const n of m[1].matchAll(/'([a-z]+)'/g)) asked.add(n[1]);
const missing = [...asked].filter((n) => !known.has(n));
ok(asked.size > 20 && !missing.length, `${asked.size} sounds asked for by name all exist ${missing.join(' ')}`);
const size = fs.statSync('src/assets/audio/field.ogg').size;
ok(field.takes.every(([, at, len], i) => len > 1000 && (!i || at >= field.takes[i - 1][1] + field.takes[i - 1][2])) && size < 1.5e6, `${field.takes.length} recordings lie in order, ${(size / 1024).toFixed(0)} KB`);

// The phone's own voices: the right sex where one is known, bent where not
const google = ['idc', 'idd', 'ide', 'dfz'].map((x) => ({ name: `id-id-x-${x}-local`, lang: 'id-ID', quality: 400 }));
const man = pickDroid('id', 'male_deep', 5, google);
const woman = pickDroid('id', 'female_warm', 5, google);
ok(/ide|dfz/.test(man!.voice.name) && /idc|idd/.test(woman!.voice.name) && man!.bend === 1, 'Indonesian men and women speak with their own voices');
const plain = pickDroid('id', 'male_deep', 5, [{ name: 'xyz', lang: 'id-ID', quality: 300 }]);
ok(plain!.bend < 0.85 && pickDroid('id', 'male_deep', 5, []) === null, 'a phone with one voice lowers it for men; without any, the line stays silent');
console.log(bad ? `\n${bad} FAILED` : '\nALL PASSED');
process.exit(bad ? 1 : 0);
