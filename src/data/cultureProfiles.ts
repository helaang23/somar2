import type { BEARD_STYLES, BROW_STYLES, HAIR_STYLES, MARKINGS } from '../three/faceDna';
import type { CultureId, TroopDef } from './types';

/**
 * Who lives in each realm: heights, builds, complexions, features, hair and names, as spreads and
 * weights rather than one look. Peoples overlap on purpose: neighbours share most of their range, and
 * any single face could belong to several of them. `faceFromSeed` draws every townsman, soldier and
 * noble from here, so a face is never stored, only its seed.
 */
export type Climate = 'arid' | 'temperate' | 'steppe' | 'highland' | 'snow';
export type Undertone = 'warm' | 'olive' | 'cool' | 'neutral';
type Pair = readonly [en: string, id: string];
type Weighted<T> = readonly (readonly [value: T, weight: number])[];
export interface Bell { mean: number; stdDev: number; min: number; max: number }
/** Shift from the default face and its spread, on the 0..1 slider scale. */
export interface MorphRange { shift: number; stdDev: number }
export type MorphKey = 'noseBridge' | 'noseLength' | 'noseWidth' | 'noseAngle' | 'browThickness' | 'browTilt' | 'browHeight' | 'jawWidth' | 'jawAngle' | 'chinWidth' | 'upperLip' | 'lowerLip' | 'cheekHeight' | 'cheekDepth' | 'faceWidth' | 'eyeWidth' | 'eyeTilt' | 'eyelid' | 'eyeDepth';
type HairStyle = (typeof HAIR_STYLES)[number];
type BeardStyle = (typeof BEARD_STYLES)[number];
export type Headwear = NonNullable<TroopDef['helmetStyle']>;

export interface CultureProfile {
  id: CultureId;
  displayName: Pair;
  /** Where the look was studied; the realm itself is invented. */
  inspirationRegion: Pair;
  climate: Climate;
  heightRangeCm: { male: Bell; female: Bell };
  buildWeights: { lean: number; athletic: number; sturdy: number };
  /** Index into `SKIN_PALETTE`. */
  skinTonePalette: readonly { tone: number; undertone: Undertone; weight: number }[];
  hairAndEyePalettes: {
    /** Index into `HAIR_PALETTE`. */
    hair: Weighted<number>;
    /** Share of people wholly grey or white by seventy; it grows from forty on. */
    greyWeight: number;
    /** Index into `IRIS_PALETTE`. */
    eyes: Weighted<number>;
  };
  facialMorphRanges: { [K in MorphKey]?: MorphRange };
  hairAndBeardStyles: { male: Weighted<HairStyle>; female: Weighted<HairStyle>; beards: Weighted<BeardStyle>; brows: Weighted<(typeof BROW_STYLES)[number]>; markings: Weighted<(typeof MARKINGS)[number]>; headwear: { male: Weighted<Headwear>; female: Weighted<Headwear> }; longRobes: number };
  namingPool: { male: readonly string[]; female: readonly string[]; familyRule: Pair };
}

const m = (shift: number, stdDev = 0.14): MorphRange => ({ shift, stdDev });
const bell = (mean: number, stdDev: number, min: number, max: number): Bell => ({ mean, stdDev, min, max });

export const CULTURE_PROFILES: Record<CultureId, CultureProfile> = {
  qazari: {
    id: 'qazari', displayName: ['Qazari Sultanate', 'Kesultanan Qazari'], inspirationRegion: ['Medieval Arabia, the Levant and North Africa', 'Arab, Levant, dan Afrika Utara abad pertengahan'], climate: 'arid',
    heightRangeCm: { male: bell(170, 5.6, 158, 186), female: bell(157, 5, 146, 170) },
    buildWeights: { lean: 0.42, athletic: 0.43, sturdy: 0.15 },
    skinTonePalette: [{ tone: 12, undertone: 'olive', weight: 9 }, { tone: 13, undertone: 'olive', weight: 18 }, { tone: 14, undertone: 'olive', weight: 22 }, { tone: 15, undertone: 'olive', weight: 18 }, { tone: 16, undertone: 'warm', weight: 14 }, { tone: 8, undertone: 'neutral', weight: 8 }, { tone: 17, undertone: 'warm', weight: 7 }, { tone: 18, undertone: 'warm', weight: 4 }],
    hairAndEyePalettes: { hair: [[0, 52], [1, 34], [2, 14]], greyWeight: 0.55, eyes: [[0, 46], [1, 28], [9, 12], [2, 9], [3, 3], [7, 2]] },
    facialMorphRanges: { noseBridge: m(0.12, 0.15), noseLength: m(0.05), noseAngle: m(-0.05), browThickness: m(0.1), browTilt: m(0.03), jawWidth: m(0.03), jawAngle: m(0.03), upperLip: m(0.05), lowerLip: m(0.06), cheekHeight: m(0.05), cheekDepth: m(0.06), eyeDepth: m(0.05) },
    hairAndBeardStyles: {
      male: [['short', 34], ['wavy', 24], ['curly', 28], ['slicked', 14]], female: [['long', 34], ['wavy', 30], ['braided', 18], ['bun', 18]],
      beards: [['short', 30], ['full', 26], ['goatee', 12], ['moustache', 12], ['stubble', 14], ['none', 6]], brows: [['arched', 26], ['thick', 28], ['straight', 24], ['bushy', 10], ['furrowed', 12]], markings: [['none', 90], ['scar_brow', 5], ['scar_cheek', 5]],
      headwear: { male: [['wrap', 40], ['veil', 28], ['none', 32]], female: [['veil', 48], ['none', 52]] }, longRobes: 0.72,
    },
    namingPool: { male: ['Tariq', 'Salim', 'Kamil', 'Nasir', 'Omar', 'Farid', 'Zayd', 'Hakim', 'Idris', 'Yusuf', 'Rashid', 'Jabir', 'Munir', 'Khalil', 'Suhayl', 'Harith'], female: ['Layla', 'Yasmin', 'Soraya', 'Nadia', 'Amina', 'Zara', 'Hana', 'Samira', 'Safiya', 'Maryam', 'Rayya', 'Zubayda', 'Salma', 'Nura', 'Widad', 'Ghada'], familyRule: ['bin / bint + the father\'s name', 'bin / bint + nama ayah'] },
  },
  aurelia: {
    id: 'aurelia', displayName: ['Realms of Aurelia', 'Tiga Kekaisaran Aurelia'], inspirationRegion: ['The late Roman and Byzantine Mediterranean', 'Mediterania Romawi akhir dan Bizantium'], climate: 'temperate',
    heightRangeCm: { male: bell(171, 5.8, 157, 188), female: bell(159, 5.2, 146, 173) },
    buildWeights: { lean: 0.28, athletic: 0.5, sturdy: 0.22 },
    skinTonePalette: [{ tone: 1, undertone: 'warm', weight: 10 }, { tone: 12, undertone: 'olive', weight: 18 }, { tone: 2, undertone: 'neutral', weight: 16 }, { tone: 13, undertone: 'olive', weight: 20 }, { tone: 3, undertone: 'warm', weight: 13 }, { tone: 14, undertone: 'olive', weight: 13 }, { tone: 5, undertone: 'warm', weight: 7 }, { tone: 17, undertone: 'warm', weight: 3 }],
    hairAndEyePalettes: { hair: [[0, 18], [1, 30], [2, 28], [3, 17], [4, 5], [7, 2]], greyWeight: 0.6, eyes: [[0, 30], [1, 32], [2, 16], [3, 10], [4, 4], [5, 6], [7, 2]] },
    facialMorphRanges: { noseBridge: m(0.08), noseLength: m(0.04), browThickness: m(0.05), jawWidth: m(0.02), upperLip: m(0.02), lowerLip: m(0.02), cheekHeight: m(0.01) },
    hairAndBeardStyles: {
      male: [['short', 40], ['slicked', 16], ['curly', 24], ['bowl', 10], ['wavy', 10]], female: [['bun', 34], ['braided', 24], ['wavy', 22], ['long', 20]],
      beards: [['none', 40], ['stubble', 22], ['short', 24], ['full', 9], ['goatee', 5]], brows: [['straight', 34], ['arched', 26], ['thick', 20], ['furrowed', 12], ['thin', 8]], markings: [['none', 91], ['scar_brow', 4], ['scar_cheek', 3], ['scar_nose', 2]],
      headwear: { male: [['none', 82], ['cap', 10], ['hood', 8]], female: [['none', 78], ['veil', 14], ['hood', 8]] }, longRobes: 0.34,
    },
    namingPool: { male: ['Cassian', 'Marcus', 'Lucius', 'Tiber', 'Sextus', 'Darius', 'Octav', 'Gaius', 'Valens', 'Severin', 'Quintus', 'Corvin', 'Leontius', 'Aurelio', 'Fabian', 'Petron'], female: ['Helena', 'Livia', 'Octavia', 'Sabina', 'Aurelia', 'Flavia', 'Camilla', 'Valeria', 'Domitia', 'Theodra', 'Junia', 'Serena', 'Cassia', 'Aemilia', 'Pulcheria', 'Vita'], familyRule: ['Latin house names in -us / -ia', 'Nama keluarga Latin berakhiran -us / -ia'] },
  },
  brevand: {
    id: 'brevand', displayName: ['Kingdom of Brevand', 'Kerajaan Brevand'], inspirationRegion: ['Feudal France, Normandy and the Rhineland', 'Prancis feodal, Normandia, dan Rhineland'], climate: 'temperate',
    heightRangeCm: { male: bell(174, 6, 159, 192), female: bell(162, 5.4, 149, 177) },
    buildWeights: { lean: 0.2, athletic: 0.48, sturdy: 0.32 },
    skinTonePalette: [{ tone: 0, undertone: 'neutral', weight: 16 }, { tone: 19, undertone: 'cool', weight: 14 }, { tone: 20, undertone: 'cool', weight: 18 }, { tone: 1, undertone: 'warm', weight: 22 }, { tone: 2, undertone: 'neutral', weight: 15 }, { tone: 12, undertone: 'olive', weight: 8 }, { tone: 3, undertone: 'warm', weight: 7 }],
    hairAndEyePalettes: { hair: [[1, 14], [2, 28], [3, 25], [4, 15], [5, 10], [7, 5], [8, 3]], greyWeight: 0.6, eyes: [[1, 28], [2, 15], [3, 15], [5, 17], [6, 14], [7, 7], [0, 4]] },
    facialMorphRanges: { noseBridge: m(0.02), noseLength: m(0.03), jawWidth: m(0.06), jawAngle: m(0.02), chinWidth: m(0.05), browThickness: m(0.01), upperLip: m(-0.03), cheekHeight: m(-0.01) },
    hairAndBeardStyles: {
      male: [['short', 30], ['bowl', 24], ['wavy', 20], ['long', 12], ['curly', 14]], female: [['braided', 32], ['bun', 26], ['long', 22], ['wavy', 20]],
      beards: [['none', 32], ['stubble', 20], ['short', 20], ['moustache', 10], ['full', 14], ['sideburns', 4]], brows: [['straight', 34], ['arched', 20], ['thick', 20], ['furrowed', 14], ['thin', 12]], markings: [['none', 91], ['scar_brow', 3], ['scar_cheek', 4], ['scar_nose', 2]],
      headwear: { male: [['none', 56], ['cap', 24], ['coif', 12], ['hood', 8]], female: [['none', 58], ['veil', 26], ['hood', 16]] }, longRobes: 0.18,
    },
    namingPool: { male: ['Alaric', 'Roland', 'Gawain', 'Bertrand', 'Henri', 'Cedric', 'Geoff', 'Lothar', 'Aubrey', 'Thibault', 'Renaud', 'Guiscard', 'Emeric', 'Odo', 'Gilles', 'Armand'], female: ['Isolde', 'Elise', 'Blanche', 'Margot', 'Claire', 'Adeline', 'Giselle', 'Odette', 'Mathilde', 'Rosamund', 'Heloise', 'Aveline', 'Yvette', 'Clemence', 'Jehanne', 'Sibylle'], familyRule: ['de / du / of + an estate', 'de / du / of + nama tanah'] },
  },
  gaeloc: {
    id: 'gaeloc', displayName: ['Gaeloc Clans', 'Klan Gaeloc'], inspirationRegion: ['The Gaelic and Brythonic highlands', 'Dataran tinggi Gael dan Briton'], climate: 'highland',
    heightRangeCm: { male: bell(174, 6.2, 158, 192), female: bell(162, 5.5, 148, 177) },
    buildWeights: { lean: 0.32, athletic: 0.46, sturdy: 0.22 },
    skinTonePalette: [{ tone: 19, undertone: 'cool', weight: 24 }, { tone: 0, undertone: 'neutral', weight: 24 }, { tone: 20, undertone: 'cool', weight: 22 }, { tone: 1, undertone: 'warm', weight: 16 }, { tone: 2, undertone: 'neutral', weight: 9 }, { tone: 3, undertone: 'warm', weight: 5 }],
    hairAndEyePalettes: { hair: [[0, 6], [1, 15], [2, 24], [3, 24], [7, 14], [8, 11], [4, 6]], greyWeight: 0.62, eyes: [[5, 20], [6, 18], [4, 17], [3, 16], [1, 14], [7, 10], [2, 5]] },
    facialMorphRanges: { noseBridge: m(-0.03), noseLength: m(-0.02), faceWidth: m(-0.02), jawWidth: m(0.01), cheekHeight: m(0.04), browThickness: m(0.03), upperLip: m(-0.03), eyeDepth: m(0.03) },
    hairAndBeardStyles: {
      male: [['wavy', 26], ['long', 22], ['warrior_braids', 14], ['short', 20], ['curly', 18]], female: [['long', 30], ['wavy', 30], ['braided', 24], ['warrior_braids', 16]],
      beards: [['none', 24], ['stubble', 20], ['short', 18], ['full', 18], ['moustache', 14], ['braided', 6]], brows: [['bushy', 18], ['thick', 24], ['straight', 24], ['arched', 22], ['furrowed', 12]], markings: [['none', 80], ['tattoo_spiral', 8], ['scar_brow', 4], ['scar_cheek', 4], ['paint_band', 4]],
      headwear: { male: [['none', 62], ['hood', 26], ['cap', 12]], female: [['none', 72], ['hood', 28]] }, longRobes: 0.1,
    },
    namingPool: { male: ['Caelan', 'Torin', 'Ronan', 'Bran', 'Callum', 'Ewan', 'Niall', 'Fionn', 'Diarmad', 'Lorcan', 'Oisin', 'Artair', 'Cormac', 'Donal', 'Tadhg', 'Aodhan'], female: ['Maeve', 'Siobhan', 'Brigid', 'Fiona', 'Aisling', 'Niamh', 'Rowan', 'Sorcha', 'Eilidh', 'Grainne', 'Muirne', 'Catrin', 'Isla', 'Orla', 'Deirdre', 'Bronach'], familyRule: ['mac / nic + an ancestor', 'mac / nic + nama leluhur'] },
  },
  volgrad: {
    id: 'volgrad', displayName: ['Principality of Volgrad', 'Kepangeranan Volgrad'], inspirationRegion: ['Kievan Rus and the northern river towns', 'Rus Kiev dan kota-kota sungai utara'], climate: 'snow',
    heightRangeCm: { male: bell(175, 6, 160, 194), female: bell(163, 5.4, 150, 178) },
    buildWeights: { lean: 0.16, athletic: 0.46, sturdy: 0.38 },
    skinTonePalette: [{ tone: 0, undertone: 'neutral', weight: 24 }, { tone: 19, undertone: 'cool', weight: 20 }, { tone: 20, undertone: 'cool', weight: 20 }, { tone: 1, undertone: 'warm', weight: 18 }, { tone: 2, undertone: 'neutral', weight: 11 }, { tone: 3, undertone: 'warm', weight: 7 }],
    hairAndEyePalettes: { hair: [[1, 10], [2, 22], [3, 24], [4, 20], [5, 14], [6, 8], [8, 2]], greyWeight: 0.65, eyes: [[5, 22], [7, 18], [6, 18], [1, 18], [2, 10], [3, 9], [8, 5]] },
    facialMorphRanges: { noseBridge: m(-0.03), noseWidth: m(0.03), faceWidth: m(0.05), cheekHeight: m(0.06), jawWidth: m(0.05), chinWidth: m(0.03), upperLip: m(-0.02), eyelid: m(0.03) },
    hairAndBeardStyles: {
      male: [['short', 30], ['bowl', 28], ['long', 18], ['wavy', 18], ['bald', 6]], female: [['braided', 44], ['long', 24], ['bun', 20], ['wavy', 12]],
      beards: [['full', 32], ['short', 24], ['stubble', 14], ['none', 12], ['forked', 8], ['moustache', 10]], brows: [['straight', 28], ['bushy', 18], ['thick', 22], ['arched', 18], ['furrowed', 14]], markings: [['none', 91], ['scar_brow', 4], ['scar_cheek', 3], ['scar_nose', 2]],
      headwear: { male: [['furhat', 48], ['none', 36], ['hood', 16]], female: [['veil', 28], ['furhat', 24], ['none', 48]] }, longRobes: 0.4,
    },
    namingPool: { male: ['Dmitri', 'Yuri', 'Bogdan', 'Soren', 'Ilya', 'Marek', 'Vasili', 'Oleg', 'Radomir', 'Svyat', 'Borislav', 'Gleb', 'Mstivoy', 'Yaropolk', 'Danilo', 'Vsevar'], female: ['Katya', 'Svetla', 'Anastas', 'Milena', 'Daria', 'Vespera', 'Irina', 'Yana', 'Lyudmila', 'Zorya', 'Vasilisa', 'Predslava', 'Olga', 'Dobrava', 'Yelena', 'Militsa'], familyRule: ['patronymics in -ovich / -ovna', 'Patronimik berakhiran -ovich / -ovna'] },
  },
  khorgan: {
    id: 'khorgan', displayName: ['Khorgan Khaganate', 'Kekhanan Khorgan'], inspirationRegion: ['The Mongolian and Turkic steppe', 'Stepa Mongolia dan Turk'], climate: 'steppe',
    heightRangeCm: { male: bell(169, 5.6, 156, 185), female: bell(157, 5, 145, 170) },
    buildWeights: { lean: 0.26, athletic: 0.46, sturdy: 0.28 },
    skinTonePalette: [{ tone: 1, undertone: 'warm', weight: 12 }, { tone: 2, undertone: 'neutral', weight: 17 }, { tone: 13, undertone: 'olive', weight: 17 }, { tone: 3, undertone: 'warm', weight: 20 }, { tone: 4, undertone: 'neutral', weight: 14 }, { tone: 14, undertone: 'olive', weight: 10 }, { tone: 5, undertone: 'warm', weight: 7 }, { tone: 16, undertone: 'warm', weight: 3 }],
    hairAndEyePalettes: { hair: [[0, 58], [1, 30], [2, 10], [3, 2]], greyWeight: 0.42, eyes: [[0, 56], [1, 30], [9, 6], [2, 6], [3, 2]] },
    facialMorphRanges: { noseBridge: m(-0.07), noseWidth: m(0.03), faceWidth: m(0.08), cheekHeight: m(0.09), cheekDepth: m(-0.03), browThickness: m(-0.04), eyeTilt: m(0.05), eyelid: m(0.08), eyeDepth: m(-0.07), jawWidth: m(0.03) },
    hairAndBeardStyles: {
      male: [['topknot', 22], ['warrior_braids', 22], ['shaved_sides', 14], ['short', 24], ['slicked', 18]], female: [['braided', 44], ['long', 26], ['bun', 18], ['warrior_braids', 12]],
      beards: [['moustache', 26], ['none', 26], ['stubble', 18], ['goatee', 20], ['short', 10]], brows: [['straight', 36], ['arched', 24], ['thin', 18], ['furrowed', 12], ['thick', 10]], markings: [['none', 90], ['scar_brow', 4], ['scar_cheek', 6]],
      headwear: { male: [['furhat', 46], ['none', 42], ['cap', 12]], female: [['furhat', 30], ['none', 70]] }, longRobes: 0.55,
    },
    namingPool: { male: ['Temur', 'Batu', 'Altan', 'Chagan', 'Qadan', 'Noyan', 'Subut', 'Kesar', 'Arslan', 'Toghan', 'Bayan', 'Jochar', 'Ogedei', 'Munkh', 'Tarkhan', 'Kitan'], female: ['Alana', 'Sorkha', 'Manduk', 'Borte', 'Yesui', 'Torena', 'Altani', 'Khori', 'Saran', 'Oyun', 'Checheg', 'Tuya', 'Khulan', 'Aybike', 'Naran', 'Erdene'], familyRule: ['tribe names in -tai / -un', 'Nama suku berakhiran -tai / -un'] },
  },
  skarheim: {
    id: 'skarheim', displayName: ['Skarheim Sea-Realm', 'Kerajaan Laut Skarheim'], inspirationRegion: ['Viking-age Scandinavia', 'Skandinavia zaman Viking'], climate: 'snow',
    heightRangeCm: { male: bell(176, 6.2, 160, 195), female: bell(164, 5.6, 150, 180) },
    buildWeights: { lean: 0.2, athletic: 0.48, sturdy: 0.32 },
    skinTonePalette: [{ tone: 19, undertone: 'cool', weight: 26 }, { tone: 0, undertone: 'neutral', weight: 25 }, { tone: 20, undertone: 'cool', weight: 21 }, { tone: 1, undertone: 'warm', weight: 16 }, { tone: 2, undertone: 'neutral', weight: 8 }, { tone: 3, undertone: 'warm', weight: 4 }],
    hairAndEyePalettes: { hair: [[1, 7], [2, 14], [3, 20], [4, 20], [5, 17], [6, 14], [7, 8]], greyWeight: 0.62, eyes: [[6, 25], [5, 22], [7, 17], [4, 10], [1, 13], [3, 8], [8, 5]] },
    facialMorphRanges: { noseLength: m(0.02), jawWidth: m(0.07), jawAngle: m(0.03), chinWidth: m(0.04), browThickness: m(0.01), upperLip: m(-0.05), lowerLip: m(-0.02), cheekHeight: m(0.03), eyeDepth: m(0.05) },
    hairAndBeardStyles: {
      male: [['long', 24], ['warrior_braids', 20], ['shaved_sides', 14], ['short', 22], ['wavy', 20]], female: [['braided', 34], ['long', 30], ['warrior_braids', 16], ['wavy', 20]],
      beards: [['full', 28], ['braided', 12], ['forked', 10], ['short', 20], ['stubble', 14], ['none', 12], ['moustache', 4]], brows: [['straight', 28], ['thick', 24], ['bushy', 14], ['furrowed', 18], ['arched', 16]], markings: [['none', 83], ['tattoo_lines', 8], ['scar_brow', 4], ['scar_cheek', 5]],
      headwear: { male: [['none', 58], ['hood', 20], ['furhat', 22]], female: [['none', 66], ['hood', 22], ['veil', 12]] }, longRobes: 0.12,
    },
    namingPool: { male: ['Haldor', 'Bjorn', 'Soren', 'Eirik', 'Torvald', 'Leif', 'Ivar', 'Knut', 'Asmund', 'Ketil', 'Hrafn', 'Sigurd', 'Orm', 'Gunnar', 'Skarde', 'Vagn'], female: ['Freya', 'Astrid', 'Sigrid', 'Ingrid', 'Lagertha', 'Thyra', 'Solveig', 'Runa', 'Gudrun', 'Ylva', 'Ragna', 'Hild', 'Signy', 'Alva', 'Jorunn', 'Dagny'], familyRule: ['the father\'s name + -son / -dottir', 'Nama ayah + -son / -dottir'] },
  },
};

// ---- Drawing from the spreads ---------------------------------------------------------------

export function weighted<T>(list: Weighted<T>, u: number): T {
  let left = u * list.reduce((a, [, w]) => a + w, 0);
  for (const [v, w] of list) { left -= w; if (left < 0) return v; }
  return list[list.length - 1][0];
}
/** The commonest entry: what a preset starts from. */
export const mostly = <T>(list: Weighted<T>): T => list.reduce((a, b) => (b[1] > a[1] ? b : a))[0];
/** One normal draw; tails beyond the limits are drawn again so nobody piles up at the edge. */
export function draw(b: Bell, r: () => number): number {
  for (let i = 0; i < 8; i++) {
    const v = b.mean + b.stdDev * Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
    if (v >= b.min && v <= b.max) return v;
  }
  return b.mean;
}
