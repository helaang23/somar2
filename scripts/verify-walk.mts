/** Floor plans on foot: everybody stands on open floor and every person and door can be reached. */
import { blocked, castOf, districtsOf, planOf, slide } from '../src/core/walk';
import { createInitialHero, createNewCampaign } from '../src/core/setup';
import { RULE_PRESETS } from '../src/core/rules';
import { appearanceOf, defaultFace } from '../src/three/faceDna';

const hero = createInitialHero('Tes', 'aurelia', [], appearanceOf(defaultFace('male')), { pattern: 'sunburst', primaryColor: '#7A2D3A', secondaryColor: '#D9CDB0', emblem: 'sun', emblemColor: '#EBC266', motto: '' });
const s = createNewCampaign(hero, RULE_PRESETS.bannerlord);
const bad: string[] = [];
let places = 0;
let people = 0;
const seen = new Map<string, number>();
for (const f of s.settlements) for (const id of districtsOf(f)) {
  const p = planOf(id, f);
  places++;
  const at = `${f.id}/${id}`;
  if (blocked(p, p.spawn.x, p.spawn.z)) bad.push(`${at}: spawn blocked`);
  // Flood the floor from the spawn on a quarter-metre grid
  const step = 0.25;
  const key = (x: number, z: number): string => `${Math.round(x / step)},${Math.round(z / step)}`;
  const open: [number, number][] = [[p.spawn.x, p.spawn.z]];
  const got = new Set([key(p.spawn.x, p.spawn.z)]);
  while (open.length) {
    const [x, z] = open.pop()!;
    for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
      const n = slide(p, x, z, dx, dz);
      if (n.x === x && n.z === z) continue;
      const k = key(n.x, n.z);
      if (!got.has(k)) { got.add(k); open.push([n.x, n.z]); }
    }
  }
  const cells = [...got].map((k) => k.split(',').map((v) => Number(v) * step) as [number, number]);
  const near = (x: number, z: number, r: number): boolean => cells.some(([a, b]) => Math.hypot(a - x, b - z) < r);
  p.doors.forEach((d) => { if (!near(d.x, d.z, 2)) bad.push(`${at}: door ${d.to} out of reach`); });
  const cast = castOf(s, f, id);
  if (!cast.length) bad.push(`${at}: empty`);
  cast.forEach((c) => {
    people++;
    seen.set(c.role, (seen.get(c.role) ?? 0) + 1);
    if (!near(c.spot.x, c.spot.z, 2.4)) bad.push(`${at}: ${c.role} out of reach`);
    if (c.role !== 'prisoner' && c.role !== 'keeper' && blocked(p, c.spot.x, c.spot.z, 0.2)) bad.push(`${at}: ${c.role} stands inside something`);
  });
  p.routes.forEach((r, i) => r.forEach((a, j) => { const b = r[(j + 1) % r.length]; for (let t = 0; t <= 1; t += 0.02) if (blocked(p, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, 0.2)) { bad.push(`${at}: route ${i} leg ${j} blocked`); return; } }));
}
const uniq = [...new Set(bad.map((b) => b.replace(/^[^/]*\//, '')))];
console.log(`districts ${places}, people ${people}`);
console.log([...seen].map(([k, v]) => `${k} ${v}`).join(', '));
console.log(uniq.length ? `FAILED\n${uniq.join('\n')}` : 'ALL PASSED');
process.exit(uniq.length ? 1 : 0);
