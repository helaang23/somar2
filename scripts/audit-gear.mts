/**
 * Counts the armoury against the reference totals, finds empty shelves and broken troop lines, and
 * runs every entry through the schemas. Writes docs/audit-item.md. Run: npm run audit
 * With --strict it fails when a critical gap or a schema fault remains.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { pickDraw } from '../src/components/ItemIcon';
import { CULTURES } from '../src/data/cultures';
import { GEAR, ITEM_LIST, ITEM_NAMES } from '../src/data/items';
import { ItemSchema, TroopTreeSchema, balanceFaults, statsOf, type Fault, type ItemRecord, type SpawnSource } from '../src/data/schema';
import { TROOPS } from '../src/data/troops';
import type { CultureId, ItemDef, TroopDef, WeaponKind } from '../src/data/types';
import { SHIELD_FORMS, formKey, readForm } from '../src/data/forms';
import { BREEDS, bodyOf, capeOf, handsOf, helmetOf, legsOf } from '../src/game/characterEquipmentSync';

const PEOPLES = Object.keys(CULTURES) as CultureId[];
const TIERS = [1, 2, 3, 4, 5, 6];
const out: string[] = [];
const say = (s = ''): void => { out.push(s); };
const table = (head: string[], rows: (string | number)[][]): void => { say(`| ${head.join(' | ')} |`); say(`|${head.map((_, i) => (i ? '---:' : '---')).join('|')}|`); rows.forEach((r) => say(`| ${r.join(' | ')} |`)); say(); };
const diff = (have: number, want: number): string => (have === want ? '0 (pas)' : have > want ? `+${have - want} (lebih)` : `kurang ${want - have}`);

// ---- 1. Totals per category
const kinds = (re: RegExp) => (i: ItemDef): boolean => i.category === 'weapon' && re.test(i.weaponKind ?? '');
const GOALS: [string, number, (i: ItemDef) => boolean][] = [
  ['Helm / kepala', 256, (i) => i.category === 'head'], ['Badan', 243, (i) => i.category === 'body'], ['Jubah / bahu', 91, (i) => i.category === 'cape'], ['Kaki', 39, (i) => i.category === 'legs'], ['Tangan', 35, (i) => i.category === 'hands'],
  ['Satu tangan', 153, kinds(/_1h$|^dagger$/)], ['Dua tangan', 46, kinds(/^(sword|axe|mace)_2h$|^sword_bastard$/)], ['Senjata galah', 69, kinds(/^(spear|lance|polearm_2h)$/)], ['Perisai', 82, (i) => i.category === 'shield'],
  ['Senjata lempar', 34, kinds(/^(javelin|throwing_\w+|stones)$/)], ['Busur', 21, kinds(/^bow$/)], ['Busur silang', 10, kinds(/^crossbow$/)], ['Umban', 3, kinds(/^sling$/)],
  ['Anak panah', 15, (i) => i.ammoFor === 'arrow'], ['Baut', 6, (i) => i.ammoFor === 'bolt'], ['Peluru umban', 3, (i) => i.ammoFor === 'sling_stone'], ['Panji', 45, (i) => i.category === 'banner'],
  ['Tunggangan', 50, (i) => i.category === 'mount'], ['Zirah kuda', 34, (i) => i.category === 'harness'], ['Ternak', 4, (i) => !!i.livestock],
];
say('# Audit item, tunggangan, dan pohon pasukan Solmar'); say(); say('Dibuat otomatis oleh `npm run audit`. Tolok ukur: angka yang diberikan pemilik proyek.'); say();
say('## 1. Jumlah per kategori'); say();
const totals = GOALS.map(([n, want, test]) => ({ n, want, have: ITEM_LIST.filter(test).length }));
table(['Kategori', 'Solmar', 'Target', 'Selisih'], [...totals.map((t) => [t.n, t.have, t.want, diff(t.have, t.want)]), ['**Total**', totals.reduce((a, t) => a + t.have, 0), totals.reduce((a, t) => a + t.want, 0), diff(totals.reduce((a, t) => a + t.have, 0), totals.reduce((a, t) => a + t.want, 0))]]);

// ---- 2. Per tier and per people
const TIER_GOAL = [0, 184, 180, 171, 190, 132, 185];
const wares = GEAR;
say('## 2. Sebaran tier'); say();
table(['Tier', 'Solmar', 'Target', 'Selisih'], TIERS.map((t) => { const n = wares.filter((i) => i.tier === t).length; return [`T${t}`, n, TIER_GOAL[t], diff(n, TIER_GOAL[t])]; }));
// Skarheim has no figure of its own in the brief, so it borrows the nearest northern one
const CULTURE_GOAL: Record<CultureId, [string, number]> = { aurelia: ['Empire', 195], qazari: ['Aserai', 197], brevand: ['Vlandia', 194], gaeloc: ['Battania', 176], volgrad: ['Sturgia', 156], khorgan: ['Khuzait', 137], skarheim: ['Nord, tanpa angka; disamakan dengan Sturgia', 156] };
const own = (c: CultureId): ItemDef[] => wares.filter((i) => i.culture === c);
say('## 3. Item khas per kerajaan'); say();
table(['Kerajaan (padanan)', ...TIERS.map((t) => `T${t}`), 'Total', 'Target', 'Selisih'], PEOPLES.map((c) => { const l = own(c); return [`${CULTURES[c].name} (${CULTURE_GOAL[c][0]})`, ...TIERS.map((t) => l.filter((i) => i.tier === t).length), l.length, CULTURE_GOAL[c][1], diff(l.length, CULTURE_GOAL[c][1])]; }));
say(`Item netral yang dipakai semua kerajaan: ${wares.filter((i) => !i.culture).length} (termasuk 45 panji).`); say();

// ---- 3. Empty shelves
interface Gap { culture: CultureId; grade: 'kritis' | 'sedang' | 'ringan'; text: string }
const gaps: Gap[] = [];
const span = (l: number[]): string => l.map((t) => `T${t}`).join(', ');
const SLOTS: [ItemDef['category'], string, number[], Gap['grade']][] = [['head', 'helm', TIERS, 'kritis'], ['body', 'zirah badan', TIERS, 'kritis'], ['weapon', 'senjata', TIERS, 'kritis'], ['shield', 'perisai', TIERS, 'kritis'], ['cape', 'jubah/bahu', [2, 3, 4, 5, 6], 'ringan'], ['hands', 'pelindung tangan', [2, 3, 4, 5, 6], 'ringan'], ['legs', 'pelindung kaki', TIERS, 'ringan'], ['harness', 'zirah kuda', [3, 4, 5, 6], 'ringan']];
say('## 4. Slot kosong per kerajaan'); say(); say('Angka = jumlah item khas T1/T2/T3/T4/T5/T6.'); say();
table(['Kerajaan', ...SLOTS.map((s) => s[1])], PEOPLES.map((c) => [CULTURES[c].name, ...SLOTS.map(([cat]) => TIERS.map((t) => own(c).filter((i) => i.category === cat && i.tier === t).length).join('/'))]));
PEOPLES.forEach((c) => SLOTS.forEach(([cat, name, tiers, grade]) => {
  const none = tiers.filter((t) => !own(c).some((i) => i.category === cat && i.tier === t));
  if (none.length) gaps.push({ culture: c, grade, text: `tidak ada ${name} khas ${span(none)}` });
}));

// ---- 4. Mounts
const mounts = (c: CultureId | undefined, cls: string): ItemDef[] => wares.filter((i) => i.category === 'mount' && i.culture === c && (i.mountClass ?? 'riding') === cls);
const cell = (l: ItemDef[]): string => (l.length ? `${l.length} (${span([...new Set(l.map((i) => i.tier))].sort())})` : '**0**');
const camel = (i: ItemDef): boolean => /dromedar|camel/.test(i.id);
say('## 5. Tunggangan'); say();
table(['Kerajaan', 'Beban', 'Biasa', 'Perang', 'Bangsawan', 'Unta'], [...PEOPLES.map((c) => [CULTURES[c].name, ...['pack', 'riding', 'war', 'noble'].map((k) => cell(mounts(c, k))), cell(wares.filter((i) => i.category === 'mount' && i.culture === c && camel(i)))]), ['Netral', ...['pack', 'riding', 'war', 'noble'].map((k) => cell(mounts(undefined, k))), '-']]);
const unlabelled = wares.filter((i) => i.category === 'mount' && !i.mountClass);
if (unlabelled.length) say(`Belum punya \`mountClass\`: ${unlabelled.map((i) => i.id).join(', ')}.`), say();
PEOPLES.forEach((c) => {
  const war = mounts(c, 'war'); const fine = [...war, ...mounts(c, 'noble')];
  const none = [4, 5, 6].filter((t) => !fine.some((i) => i.tier === t));
  if (none.length) gaps.push({ culture: c, grade: 'kritis', text: `tidak ada kuda perang/bangsawan khas ${span(none)}` });
  if (!mounts(c, 'noble').length) gaps.push({ culture: c, grade: 'sedang', text: 'tidak punya kategori Noble Mount T5–T6' });
  if (!mounts(c, 'pack').length) gaps.push({ culture: c, grade: 'sedang', text: c === 'qazari' ? 'tidak ada unta beban; hanya bagal dan kuda beban netral' : 'tidak ada hewan beban khas; memakai yang netral' });
});

// ---- 5. Troop lines and whether their own smiths can arm them
const troops = Object.values(TROOPS) as TroopDef[];
say('## 6. Pohon pasukan'); say();
const lines = (c: CultureId, b: TroopDef['branch']): TroopDef[] => troops.filter((t) => t.culture === c && t.branch === b);
const peakOf = (l: TroopDef[]): string => (l.length ? `T${Math.min(...l.map((t) => t.tier))}–T${Math.max(...l.map((t) => t.tier))}` : '-');
table(['Kerajaan', 'Reguler', 'Cabang reguler di puncak', 'Bangsawan', 'Mariner', 'Milisi/warga/karavan', 'Faksi minor', 'Tentara bayaran', 'Bandit'], PEOPLES.map((c) => { const n = (b: TroopDef['branch']): number => lines(c, b).length; return [CULTURES[c].name, `${n('common')} (${peakOf(lines(c, 'common'))})`, lines(c, 'common').filter((t) => !t.upgradeTo.length).map((t) => t.archetype).join(', '), `${n('noble')} (${peakOf(lines(c, 'noble'))})`, `${n('mariner')} (${peakOf(lines(c, 'mariner'))})`, n('militia') + n('villager') + n('caravan'), n('minor'), n('mercenary'), n('bandit')]; }));
const treeFaults = TroopTreeSchema.check(troops, PEOPLES);
treeFaults.forEach((f) => gaps.push({ culture: TROOPS[f.id]?.culture ?? (f.id as CultureId), grade: 'kritis', text: `${f.id}: ${f.note}` }));
const KIND: Partial<Record<WeaponKind, string>> = { bow: 'busur', crossbow: 'busur silang', spear: 'tombak', lance: 'tombak kavaleri', javelin: 'lembing', sword_1h: 'pedang satu tangan', axe_1h: 'kapak satu tangan', axe_2h: 'kapak dua tangan', sword_2h: 'pedang dua tangan', polearm_2h: 'senjata galah', mace_1h: 'gada', throwing_axe: 'kapak lempar' };
PEOPLES.forEach((c) => {
  const want = new Map<WeaponKind, TroopDef[]>();
  troops.filter((t) => t.culture === c && t.tier > 0 && !['bandit', 'mercenary', 'minor'].includes(t.branch)).forEach((t) => want.set(t.weaponKind, [...(want.get(t.weaponKind) ?? []), t]));
  want.forEach((men, k) => {
    const made = own(c).filter((i) => i.weaponKind === k);
    if (!made.length) gaps.push({ culture: c, grade: 'kritis', text: `tidak membuat ${KIND[k] ?? k} sendiri, padahal dipakai ${men.length} prajurit (${span([...new Set(men.map((t) => t.tier))].sort())})` });
    else { const none = [...new Set(men.map((t) => t.tier))].sort().filter((t) => !made.some((i) => i.tier === t || i.tier === t - 1)); if (none.length) gaps.push({ culture: c, grade: 'sedang', text: `${KIND[k] ?? k} khas bolong untuk prajurit ${span(none)}` }); }
  });
});

// ---- 6. Distinct looks
const familyOf = (i: ItemDef): string => (/_t\d[abc]$/.test(i.id) ? i.id.replace(/_t\d[abc]$/, '') : `tangan:${i.id}`);
const formOf = (i: ItemDef): string => {
  switch (i.category) {
    case 'head': return helmetOf(i); case 'body': return bodyOf(i); case 'cape': return capeOf(i) ?? 'none'; case 'hands': return handsOf(i) ?? 'bare'; case 'legs': return legsOf(i) ?? 'bare';
    case 'shield': return readForm(SHIELD_FORMS, formKey(i))?.form.shape ?? 'round'; case 'mount': return BREEDS[i.id] ?? 'rouncy'; case 'harness': return i.armorMaterial === 'leather' ? 'saddle' : 'barding';
    case 'weapon': return i.id === 'club_oak' ? 'club' : i.weaponKind ?? ''; default: return i.category;
  }
};
say('## 7. Keragaman bentuk saat ini'); say(); say('Keluarga = rancangan berbeda di data. Mesh = bentuk 3D yang benar-benar dibedakan saat dipakai. Ikon = gambar berbeda di toko dan tas.'); say();
const CATS: ItemDef['category'][] = ['weapon', 'shield', 'head', 'body', 'cape', 'hands', 'legs', 'mount', 'harness'];
table(['Kategori', 'Item', 'Keluarga', 'Mesh 3D', 'Ikon'], CATS.map((c) => { const l = wares.filter((i) => i.category === c); return [c, l.length, new Set(l.map(familyOf)).size, new Set(l.map(formOf)).size, new Set(l.map(pickDraw)).size]; }));

// ---- 7. Schema
const spawnOf = (i: ItemDef): SpawnSource[] => [...(i.livestock ? [] : ['shop' as const]), ...(['mount', 'banner'].includes(i.category) ? [] : ['loot' as const])];
const faults: Fault[] = wares.flatMap((i) => ItemSchema.check({ id: i.id, name: ITEM_NAMES[i.id] as ItemRecord['name'], cultureId: i.culture ?? 'neutral', tier: i.tier, stats: statsOf(i), value: i.value, weight: i.weight, visualSpec: undefined, spawn: spawnOf(i) }));
const balance = balanceFaults(wares.filter((i) => i.category !== 'banner'), familyOf);
const byRule = (l: Fault[]): [string, number, string][] => [...new Set(l.map((f) => f.rule))].map((r) => { const x = l.filter((f) => f.rule === r); return [r, x.length, x.slice(0, 3).map((f) => `${f.id} ${f.note}`).join('; ')]; });
say('## 8. Validasi skema'); say();
table(['Aturan', 'Temuan', 'Contoh'], [...byRule(faults), ...byRule(balance), ['pohon pasukan', treeFaults.length, treeFaults.slice(0, 3).map((f) => f.note).join('; ') || '-']]);

say('## 9. Kekurangan yang ditemukan'); say();
(['kritis', 'sedang', 'ringan'] as const).forEach((g) => { say(`### ${g[0].toUpperCase()}${g.slice(1)} (${gaps.filter((x) => x.grade === g).length})`); say(); PEOPLES.forEach((c) => { const l = gaps.filter((x) => x.grade === g && x.culture === c); if (l.length) say(`- **${CULTURES[c].name}**: ${l.map((x) => x.text).join('; ')}.`); }); say(); });

const text = `${out.join('\n').trimEnd()}\n`;
mkdirSync(new URL('../docs/', import.meta.url), { recursive: true });
writeFileSync(new URL('../docs/audit-item.md', import.meta.url), text);
console.log(text);
const stop = gaps.filter((g) => g.grade === 'kritis').length + faults.length + treeFaults.length;
if (process.argv.includes('--strict') && stop) { console.log(`${stop} FAILED`); process.exit(1); }
