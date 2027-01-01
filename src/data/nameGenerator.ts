import HOUSES from './db/houses.json';
import STOCK from './db/names.json';
import TITLE_DB from './db/titles.json';
import { CULTURE_PROFILES } from './cultureProfiles';
import type { CampaignState, CultureId, HeroCharacter, KingdomId, Msg, NpcHero, SettlementDef, TraitId } from './types';

interface Sounds { syllables_prefix: string[]; syllables_mid?: string[]; syllables_suffix: string[] }
type Stock = Record<CultureId, { place: Required<Sounds>; keep: Sounds; male: Sounds; female: Sounds; house: Sounds }>;
export const SYLLABLES = STOCK as Stock;
type Gender = 'male' | 'female';
interface TitleSet { surname: string; ruler: string[]; consort: string[]; heir: string[]; land: string[][]; military: string[]; navy: string; captain: string }
const TITLES = TITLE_DB as Record<string, TitleSet>;
/** Ruling house first; every house with its words in both tongues. */
export const HOUSE_LIST = HOUSES as unknown as Record<string, [name: string, en: string, ind: string, culture?: string][]>;
export const HOUSE_WORDS: Record<string, readonly [string, string]> = Object.fromEntries(Object.entries(HOUSE_LIST).flatMap(([k, l]) => l.map((h, i) => [`words.clan_${k}_${i}`, [h[1], h[2]] as const])));

const at = <T,>(a: readonly T[], r: () => number): T => a[Math.floor(r() * a.length) % a.length];
/** No tripled letters, no pile of consonants, no doubled long vowels. */
export function pronounceable(n: string): boolean {
  const w = n.toLowerCase().replace(/[^a-zðæí]/g, ' ');
  return !/(.)\1\1|[bcdfghjklmnpqrstvwxz]{5}|[aeiou]{4}|aa|ii|uu|^.{0,2}$/.test(w);
}
const join = (a: string, b: string): string => (a.slice(-1).toLowerCase() === b[0]?.toLowerCase() && !/[- ]$/.test(a) ? a + b.slice(1) : a + b);
function sound(s: Sounds, r: () => number, mid = false): string {
  for (let i = 0; i < 40; i++) {
    const head = join(at(s.syllables_prefix, r), mid && s.syllables_mid ? at(s.syllables_mid, r) : '');
    const n = join(head, at(s.syllables_suffix, r));
    if (pronounceable(n)) return n;
  }
  return s.syllables_prefix[0] + s.syllables_suffix[0];
}
const seeded = (seed: number) => (): number => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

/** A given name: the known names of the people half the time, a new one of the same sound otherwise. */
export function firstName(culture: CultureId, gender: Gender, r: () => number): string {
  const known = CULTURE_PROFILES[culture].namingPool[gender];
  return r() < 0.5 ? at(known, r) : sound(SYLLABLES[culture][gender], r);
}
/** Commoners' family names, spelled the way each people spells kinship. */
export function familyName(culture: CultureId, gender: Gender, r: () => number): string {
  const stem = sound(SYLLABLES[culture].male, r);
  switch (culture) {
    case 'aurelia': return join(at(['Cors', 'Mar', 'Sab', 'Vit', 'Nerv', 'Flav'], r), gender === 'male' ? at(['us', 'an'], r) : at(['ia', 'a'], r));
    case 'brevand': return `${at(['de', 'du', 'of'], r)} ${sound(SYLLABLES.brevand.house, r)}`;
    case 'qazari': return `${gender === 'male' ? 'bin' : 'bint'} ${stem}`;
    case 'gaeloc': return `${gender === 'male' ? 'mac' : 'nic'}-${stem}`;
    case 'volgrad': return `${stem.replace(/[aeiou]$/, '')}${gender === 'male' ? at(['ovich', 'in'], r) : at(['ovna', 'ina'], r)}`;
    case 'khorgan': return join(at(['Bork', 'Jal', 'Oir', 'Merk', 'Naim'], r), gender === 'male' ? at(['tai', 'qan'], r) : at(['un', 'beki'], r));
    default: return `${stem.replace(/[aeiou]$/, '')}${gender === 'male' ? 'son' : 'dottir'}`;
  }
}
export function generatePersonName(culture: CultureId, gender: Gender, seed?: number): string {
  const r = seed === undefined ? Math.random : seeded(Math.abs(seed) + 1);
  return `${firstName(culture, gender, r)} ${familyName(culture, gender, r)}`;
}
/** Child of two peoples: named in the tongue of the birthplace, counted to the clan of its head. */
export function childName(birthCulture: CultureId, gender: Gender, clan: string, r: () => number): string {
  return `${firstName(birthCulture, gender, r)} ${clan}`;
}

// ---------------------------------------------------------------------------------------------
// Dignities
// ---------------------------------------------------------------------------------------------

const setFor = (k: string | null, culture: CultureId): TitleSet => TITLES[k ?? ''] ?? TITLES[culture];
export const houseName = (realm: KingdomId | null, culture: CultureId, name: string): string => setFor(realm, culture).surname.replace('{n}', name);
export const captainTitle = (c: CultureId): string => TITLES[c].captain;
const g = (pair: string[], gender: Gender): string => pair[gender === 'male' ? 0 : 1];

/** 0 for three towns or more, 1 for a town, 2 for a castle, 3 for a name and nothing else. */
export function landRank(s: Pick<CampaignState, 'settlements'>, clanId: string): 0 | 1 | 2 | 3 {
  let towns = 0;
  let castles = 0;
  s.settlements.forEach((f) => { if (f.ownerClanId === clanId) { if (f.type === 'castle') castles++; else if (f.type !== 'village') towns++; } });
  return towns >= 3 ? 0 : towns ? 1 : castles ? 2 : 3;
}
type Court = Pick<CampaignState, 'settlements' | 'kingdoms' | 'nobleClans' | 'heroes'>;
/** Dignity by birth and land; it moves when fiefs do. */
export function titleOf(s: Court, h: NpcHero): string {
  if (!h.kingdom || !['ruler', 'lord', 'lady'].includes(h.role)) return '';
  const k = s.kingdoms.find((x) => x.id === h.kingdom);
  const set = setFor(k?.id ?? null, k?.culture ?? h.culture);
  if (h.role === 'ruler') return g(set.ruler, h.gender);
  const clan = s.nobleClans.find((c) => c.id === h.clanId);
  const head = clan ? s.heroes.find((x) => x.id === clan.leaderId) : undefined;
  if (head?.role === 'ruler') {
    if (h.spouseId === head.id) return g(set.consort, h.gender);
    const heir = s.heroes.filter((x) => x.parentId === head.id && !x.fallen).sort((a, b) => b.age - a.age)[0];
    if (heir?.id === h.id) return g(set.heir, h.gender);
  }
  const rank = head?.id === h.id || head?.spouseId === h.id ? landRank(s, h.clanId) : 3;
  return g(set.land[rank], h.gender);
}
/** The three strongest houses hold the great offices of war; a harbour lord holds the fleet. */
export function officeOf(s: Court, h: NpcHero): string {
  const k = s.kingdoms.find((x) => x.id === h.kingdom);
  const clan = s.nobleClans.find((c) => c.leaderId === h.id);
  if (!k || !clan || h.role === 'ruler') return '';
  const set = setFor(k.id, k.culture);
  const line = s.nobleClans.filter((c) => c.kingdom === k.id && s.heroes.find((x) => x.id === c.leaderId)?.role !== 'ruler').sort((a, b) => b.tier - a.tier || b.influence - a.influence);
  const i = line.indexOf(clan);
  if (i === 0) return set.military[0];
  if (s.settlements.some((f) => f.ownerClanId === clan.id && f.shipyardLevel > 0)) return set.navy;
  return i > 0 && i < 3 ? set.military[i] : '';
}
/** `Duke Alaric de Meroc, High Marshal of Aurelmont`: for dialogue, votes and the encyclopedia. */
export function fullName(s: Court, h: NpcHero): Msg {
  const title = titleOf(s, h);
  const office = officeOf(s, h);
  return office ? { k: 'name.office', p: { title, name: h.name, office, realm: `@kingdom.${h.kingdom}` } } : { k: 'name.titled', p: { title, name: h.name } };
}
/** `Duke Alaric`: for the map and above heads. */
export const shortName = (s: Court, h: NpcHero): string => `${titleOf(s, h)} ${h.name.split(' ')[0]}`.trim();

// ---------------------------------------------------------------------------------------------
// Bynames, exonyms and layered place names
// ---------------------------------------------------------------------------------------------

type Deeds = Pick<HeroCharacter, 'traits' | 'renown' | 'skills'> & { deeds?: Partial<Record<string, number>> };
/** What the roads call the hero, the strongest reason first. Deeds outrank temper. */
export function generateDynamicEpithet(hero: Deeds): string {
  const d = (k: string): number => hero.deeds?.[k] ?? 0;
  if (d('oathbreak') > 0 || d('executions') > 0) return 'epithet.oathbreaker';
  if (d('seaWins') >= 5) return 'epithet.bay';
  if (d('defended') >= 3) return 'epithet.gate';
  if (hero.traits.valor >= 2) return 'epithet.ironhand';
  if (hero.skills.trade.level >= 150) return 'epithet.silk';
  if (hero.renown >= 2350) return 'epithet.sun';
  if (hero.skills.smithing.level >= 150) return 'epithet.forge';
  if (hero.skills.bow.level >= 150) return 'epithet.hawk';
  const top = (Object.entries(hero.traits) as [TraitId, number][]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
  if (top && top[1] >= 2) return `epithet.${top[0]}`;
  if (top && top[1] <= -2) return top[0] === 'honor' ? 'epithet.red' : 'epithet.stern';
  return 'epithet.none';
}
/** What one people calls another when it is not being polite. */
export const EXONYMS: Record<string, readonly [string, string]> = {
  'exo.aurelia.skarheim': ['the Wave Dogs', 'Anjing Ombak'], 'exo.aurelia.khorgan': ['the Eastern Dust', 'Debu Timur'], 'exo.gaeloc.aurelia': ['the Stone-Wall Folk', 'Bangsa Tembok Batu'], 'exo.brevand.qazari': ['the Caravan Princes', 'Pangeran Karavan'], 'exo.skarheim.volgrad': ['the River Cousins', 'Sepupu Sungai'],
  'exo.aurelia.brevand': ['the Iron Farmers', 'Petani Besi'], 'exo.aurelia.gaeloc': ['the Painted Hills', 'Bukit Bercat'], 'exo.aurelia.qazari': ['the Salt Merchants', 'Saudagar Garam'], 'exo.aurelia.volgrad': ['the Fur Coats', 'Si Mantel Bulu'], 'exo.brevand.aurelia': ['the Toga Wearers', 'Pemakai Toga'], 'exo.brevand.gaeloc': ['the Hedge Archers', 'Pemanah Semak'], 'exo.brevand.volgrad': ['the Snow Axes', 'Kapak Salju'], 'exo.brevand.khorgan': ['the Horse Eaters', 'Pemakan Kuda'], 'exo.brevand.skarheim': ['the Beach Thieves', 'Pencuri Pantai'],
  'exo.qazari.aurelia': ['the Marble People', 'Bangsa Pualam'], 'exo.qazari.brevand': ['the Boiled Knights', 'Ksatria Rebus'], 'exo.qazari.gaeloc': ['the Wet Folk', 'Kaum Basah'], 'exo.qazari.volgrad': ['the Ice Beards', 'Janggut Es'], 'exo.qazari.khorgan': ['the Grass Sea', 'Lautan Rumput'], 'exo.qazari.skarheim': ['the Pale Corsairs', 'Korsair Pucat'],
  'exo.gaeloc.brevand': ['the Tin Lords', 'Tuan Kaleng'], 'exo.gaeloc.qazari': ['the Sun Traders', 'Pedagang Matahari'], 'exo.gaeloc.volgrad': ['the Winter Neighbours', 'Tetangga Musim Dingin'], 'exo.gaeloc.khorgan': ['the Hoof Thunder', 'Guntur Tapak'], 'exo.gaeloc.skarheim': ['the Oar Thieves', 'Pencuri Dayung'],
  'exo.volgrad.aurelia': ['the Quarrelling Crowns', 'Mahkota yang Bertengkar'], 'exo.volgrad.brevand': ['the Clanking West', 'Barat yang Berdentang'], 'exo.volgrad.qazari': ['the Silk Bellies', 'Perut Sutra'], 'exo.volgrad.gaeloc': ['the Whistling Woods', 'Hutan Bersiul'], 'exo.volgrad.khorgan': ['the Arrow Rain', 'Hujan Panah'], 'exo.volgrad.skarheim': ['the Sea Brothers', 'Saudara Laut'],
  'exo.khorgan.aurelia': ['the Wall Sleepers', 'Penidur di Balik Tembok'], 'exo.khorgan.brevand': ['the Heavy Horses', 'Si Kuda Berat'], 'exo.khorgan.qazari': ['the Camel Cousins', 'Sepupu Unta'], 'exo.khorgan.gaeloc': ['the Tree Hiders', 'Yang Bersembunyi di Pohon'], 'exo.khorgan.volgrad': ['the Log Cutters', 'Pemotong Balok'], 'exo.khorgan.skarheim': ['the Horseless', 'Kaum Tanpa Kuda'],
  'exo.skarheim.aurelia': ['the Fat Harbours', 'Pelabuhan Gemuk'], 'exo.skarheim.brevand': ['the Slow Hulls', 'Lambung Lambat'], 'exo.skarheim.qazari': ['the Spice Bay', 'Teluk Rempah'], 'exo.skarheim.gaeloc': ['the Leather Boats', 'Perahu Kulit'], 'exo.skarheim.khorgan': ['the Dry Riders', 'Penunggang Kering'],
};
export const exonym = (speaker: CultureId, target: CultureId): string => (speaker !== target && EXONYMS[`exo.${speaker}.${target}`] ? `exo.${speaker}.${target}` : `culture.${target}`);

const DAYS = 84;
export const LAYER_YEARS = 10;
/**
 * A conquered place keeps its name for ten years; then its new people start to use their own. The old name is
 * remembered, and comes back if the first people return and hold it as long.
 */
export function relabel(f: SettlementDef, ruler: CultureId, day: number, r: () => number): boolean {
  const spoken = f.nameCulture ?? f.originalCulture;
  if (ruler === spoken) { f.takenDay = undefined; return false; }
  if (f.takenDay === undefined) { f.takenDay = day; return false; }
  if (day - f.takenDay <= LAYER_YEARS * DAYS) return false;
  const back = ruler === f.originalCulture ? f.formerNames[0] : undefined;
  const next = back ?? sound(f.type === 'castle' ? SYLLABLES[ruler].keep : SYLLABLES[ruler].place, r);
  f.formerNames = [...f.formerNames.filter((n) => n !== next), f.name];
  f.name = next;
  f.nameCulture = ruler;
  f.takenDay = undefined;
  return true;
}
/** `[adjective] [emblem]` for a hull or blade that has earned a name. */
const RELIC: Record<CultureId, [string[], string[]]> = {
  aurelia: [['Fajar', 'Mahkota', 'Taring'], ['Badai', 'Valtaris', 'Elang']], brevand: [['Fajar', 'Sumpah', 'Besi'], ['Meroc', 'Ek', 'Singa']], qazari: [['Bulan', 'Angin', 'Pedang'], ['Sahran', 'Ambar', 'Surya']], gaeloc: [['Kabut', 'Akar', 'Tanduk'], ['Dorn', 'Rusa', 'Sunyi']], volgrad: [['Es', 'Kapak', 'Malam'], ['Volna', 'Beruang', 'Putih']], khorgan: [['Langit', 'Derap', 'Panah'], ['Tengri', 'Serigala', 'Cakrawala']], skarheim: [['Ombak', 'Sayap', 'Taring'], ['Kelabu', 'Gagak', 'Fjord']],
};
export const relicName = (c: CultureId, r: () => number): string => `${at(RELIC[c][0], r)} ${at(RELIC[c][1], r)}`;
