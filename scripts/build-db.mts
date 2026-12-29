/** Writes src/data/db/*.json. Run `npm run db` after changing anything in scripts/db. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { buildItems } from './db/items.mts';
import { HOUSES, SYLLABLES, TITLES } from './db/names.mts';
import { buildPerks } from './db/perks.mts';
import { COSMETICS, LAWS, WORKSHOPS, buildModules, buildShips, buildTroops } from './db/rest.mts';
import { CRAFTS, buildWanderers } from './db/wanderers.mts';
import { buildWorld } from './db/world.mts';
import { HAND_ITEMS } from '../src/data/handItems';

const dir = new URL('../src/data/db/', import.meta.url).pathname;
mkdirSync(dir, { recursive: true });
const have: Record<string, number> = {};
const groupOf = (i: { category: string; weaponKind?: string }): string => i.category !== 'weapon' ? i.category : /_1h|dagger/.test(i.weaponKind!) ? 'one' : /sword_bastard|sword_2h|axe_2h|mace_2h/.test(i.weaponKind!) ? 'two' : /spear|lance|polearm/.test(i.weaponKind!) ? 'pole' : i.weaponKind === 'bow' ? 'bow' : i.weaponKind === 'crossbow' ? 'crossbow' : 'thrown';
Object.values(HAND_ITEMS).forEach((i) => { const g = groupOf(i); have[g] = (have[g] ?? 0) + 1; });
const items = buildItems(have);
const world = buildWorld();
const wanderers = buildWanderers().map((w) => {
  // A wanderer's own gear: the people's make where there is one, two tiers below what a lord would wear
  const tier = w.level >= 12 ? 4 : w.level >= 9 ? 3 : 2;
  const find = (test: (i: (typeof items)[number]) => boolean): string | undefined => { const all = items.filter((i) => test(i) && i.tier <= tier && i.tier >= tier - 1); return (all.filter((i) => i.culture === w.culture)[0] ?? all.filter((i) => !i.culture)[0] ?? all[0])?.id; };
  const [a, b] = CRAFTS[w.craft].arm;
  const kind = (k: string) => (i: (typeof items)[number]): boolean => (k === 'shield' ? i.category === 'shield' : i.weaponKind === k);
  const mount = ['lancer', 'rider', 'scout'].includes(w.craft) ? find((i) => i.category === 'mount' && i.mountClass !== 'pack') : undefined;
  const loadout = Object.fromEntries(Object.entries({ weapon0: find(kind(a)), weapon1: find(kind(b)), body: find((i) => i.category === 'body'), head: find((i) => i.category === 'head'), legs: find((i) => i.category === 'legs'), mount }).filter(([, v]) => v));
  return { ...w, cost: 180 + w.level * 42 + (w.role ? 60 : 0), loadout };
});
const save = (name: string, data: unknown): void => { writeFileSync(`${dir}${name}.json`, Array.isArray(data) ? `[\n${data.map((x) => JSON.stringify(x)).join(',\n')}\n]\n` : `${JSON.stringify(data, null, 1)}\n`); };
save('items', items); save('settlements', world); save('troops', buildTroops()); save('ships', buildShips()); save('ship_modules', buildModules()); save('ship_cosmetics', COSMETICS);
save('workshops', WORKSHOPS); save('policies', LAWS); save('wanderers', wanderers); save('perks', buildPerks()); save('names', SYLLABLES); save('titles', TITLES); save('houses', HOUSES);
console.log(JSON.stringify({ items: items.length, places: world.length, wanderers: wanderers.length }));
