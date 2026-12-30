/** Draws a crowd from every culture profile and checks that it is varied, bounded and repeatable. */
import { CULTURE_PROFILES } from '../src/data/cultureProfiles';
import { CULTURES } from '../src/data/cultures';
import type { CultureId, FaceDNA } from '../src/data/types';
import { BEARD_STYLES, FACE_SLIDERS, HAIR_PALETTE, IRIS_PALETTE, SKIN_PALETTE, faceFromSeed, heightCm, presetFace, rebase, soldierFace, soldierScale } from '../src/three/faceDna';

let bad = 0;
const ok = (name: string, pass: boolean, info = ''): void => { if (!pass) bad++; console.log(`${pass ? 'OK  ' : 'FAIL'} ${name}${info ? `: ${info}` : ''}`); };
const N = 3000;
const mean = (l: number[]): number => l.reduce((a, b) => a + b, 0) / l.length;
const sd = (l: number[]): number => { const m = mean(l); return Math.sqrt(mean(l.map((x) => (x - m) ** 2))); };
const ids = Object.keys(CULTURES) as CultureId[];
const crowds = new Map<CultureId, FaceDNA[]>();
ok('every culture has a profile', ids.every((c) => CULTURE_PROFILES[c]?.id === c), `${ids.length}`);
ids.forEach((c) => {
  const p = CULTURE_PROFILES[c];
  const info: string[] = [];
  let fine = p.skinTonePalette.length >= 6 && p.skinTonePalette.every((x) => SKIN_PALETTE[x.tone] !== undefined) && p.hairAndEyePalettes.hair.every(([h]) => HAIR_PALETTE[h] !== undefined) && p.hairAndEyePalettes.eyes.every(([e]) => IRIS_PALETTE[e] !== undefined);
  (['male', 'female'] as const).forEach((g) => {
    const b = p.heightRangeCm[g];
    const men = Array.from({ length: N }, (_, i) => faceFromSeed(i * 7919 + 13, c, g));
    if (g === 'male') crowds.set(c, men);
    const cm = men.map(heightCm);
    fine &&= Math.abs(mean(cm) - b.mean) < 0.6 && Math.abs(sd(cm) - b.stdDev) < 0.7 && Math.min(...cm) >= b.min - 0.01 && Math.max(...cm) <= b.max + 0.01;
    info.push(`${g === 'male' ? 'pria' : 'wanita'} ${mean(cm).toFixed(1)}±${sd(cm).toFixed(1)} cm (${Math.min(...cm).toFixed(0)}–${Math.max(...cm).toFixed(0)})`);
    fine &&= men.every((d) => Object.values(FACE_SLIDERS).flat().every((k) => k === 'age' || (d[k] >= 0 && d[k] <= 1)));
  });
  const men = crowds.get(c)!;
  const used = new Set(men.map((d) => d.skinTone)).size;
  fine &&= used === p.skinTonePalette.length && new Set(men.map((d) => d.beardStyle)).size === p.hairAndBeardStyles.beards.length;
  ok(c, fine, `${info.join(', ')}, ${used} rona kulit`);
});
ok('same seed, same face', ids.every((c) => JSON.stringify(faceFromSeed(99, c, 'female', 40)) === JSON.stringify(faceFromSeed(99, c, 'female', 40))));
ok('no twins in 3000', ids.every((c) => new Set(crowds.get(c)!.map((d) => JSON.stringify(d))).size === N));
// Peoples share most of their range: no feature may split two of them cleanly
const worst = Object.values(FACE_SLIDERS).flat().filter((k) => !['age', 'height', 'markingOpacity', 'voicePitch'].includes(k)).map((k) => { const m = ids.map((c) => mean(crowds.get(c)!.map((d) => d[k]))); return { k, gap: (Math.max(...m) - Math.min(...m)) / mean(ids.map((c) => sd(crowds.get(c)!.map((d) => d[k])))) }; }).sort((a, b) => b.gap - a.gap)[0];
ok('features overlap between peoples', worst.gap < 1.6, `widest gap ${worst.gap.toFixed(2)} sd (${worst.k})`);
const old = Array.from({ length: 2000 }, (_, i) => faceFromSeed(i, 'qazari', 'male', 68)).filter((d) => d.hairColor >= 9 && d.hairColor <= 10).length / 2000;
const young = Array.from({ length: 2000 }, (_, i) => faceFromSeed(i, 'qazari', 'male', 28)).filter((d) => d.hairColor >= 9 && d.hairColor <= 10).length;
ok('grey comes with age', old > 0.35 && old < 0.7 && young === 0, `${Math.round(old * 100)}% at 68, ${young} at 28`);
const q = presetFace('qazari', 'male');
const touched = { ...presetFace('aurelia', 'male'), noseWidth: 0.9 };
const moved = rebase(touched, presetFace('aurelia', 'male'), q);
ok('homeland preset keeps the player\'s own edits', moved.noseWidth === 0.9 && moved.skinTone === q.skinTone && moved.height === q.height && BEARD_STYLES[moved.beardStyle] === 'short');
ok('soldiers are repeatable', ids.every((c) => soldierScale(c, 5) === soldierScale(c, 5) && JSON.stringify(soldierFace(c, 'x', 1)) === JSON.stringify(soldierFace(c, 'x', 1))));
ok('three heads, three complexions', ids.every((c) => new Set([0, 1, 2].map((h) => soldierFace(c, 't4', h).skinTone)).size >= 2));
console.log(bad ? `\n${bad} FAILED` : '\nALL PASSED');
process.exit(bad ? 1 : 0);
