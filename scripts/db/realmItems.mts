/**
 * What each realm's own smiths, weavers and breeders were still missing. Every line is a new family with a
 * shape of its own in src/data/forms.ts, or a rank that an older family skipped. Listed rank by rank rather
 * than spread by rule, so an existing item never changes when a line is added here.
 */
import type { Bi } from './items.mts';

type C = 'aurelia' | 'brevand' | 'qazari' | 'gaeloc' | 'volgrad' | 'khorgan' | 'skarheim';
type Mat = 'cloth' | 'leather' | 'mail' | 'scale' | 'lamellar' | 'plate';
type Extra = Record<string, unknown>;
interface Base { n: Bi; c: C; at: number[]; /** Which of the realm's words for the rank to use; the first unless it would repeat the name. */ g?: number }
export interface WearLine extends Base { cat: 'head' | 'body' | 'cape' | 'hands' | 'legs' | 'harness'; mat: Mat; k: number }
export interface ArmLine extends Base { cat: 'weapon'; kind: string; k: number; reach: number; speed: number; w: number; x: Extra }
export interface ShieldLine extends Base { cat: 'shield'; k: number; speed: number; w: number }
export interface MountLine extends Base { cat: 'mount'; cls: 'pack' | 'riding' | 'war' | 'noble'; lo: number; s: number; hp: number; ch: number }
export type Line = WearLine | ArmLine | ShieldLine | MountLine;

const of = (c: C) => ({
  wear: (cat: WearLine['cat'], en: string, ind: string, at: number[], mat: Mat, k = 1): Line => ({ cat, n: [en, ind], c, at, mat, k }),
  arm: (kind: string, en: string, ind: string, at: number[], k: number, reach: number, speed: number, w: number, x: Extra = {}): Line => ({ cat: 'weapon', kind, n: [en, ind], c, at, k, reach, speed, w, x }),
  shield: (en: string, ind: string, at: number[], k: number, speed: number, w: number): Line => ({ cat: 'shield', n: [en, ind], c, at, k, speed, w }),
  mount: (cls: MountLine['cls'], en: string, ind: string, at: number[], lo: number, s: number, hp: number, ch: number): Line => ({ cat: 'mount', cls, n: [en, ind], c, at, lo, s, hp, ch }),
});
const VS = (n: number): Extra => ({ bonusVsShield: n });
const COUCH = { couchable: true };
const A = of('aurelia'); const B = of('brevand'); const Q = of('qazari'); const G = of('gaeloc'); const V = of('volgrad'); const K = of('khorgan'); const S = of('skarheim');

export const REALM_LINES: Line[] = [
  // Valtara, 33
  A.arm('bow', 'Rampart Bow', 'Busur Benteng', [2, 3, 4, 5, 6], 0.93, 100, 92, 0.9, { crouchShot: true, ammo: 22 }),
  A.arm('spear', 'Hasta', 'Hasta', [1, 2, 3, 4], 0.98, 172, 87, 1.8),
  A.arm('axe_1h', 'Dolabra', 'Dolabra', [2, 3, 4, 5], 1.03, 74, 90, 1.5, VS(1.4)),
  A.arm('lance', 'Scout Lance', 'Tombak Pengintai', [2, 3, 4], 1, 222, 79, 2.1, COUCH),
  A.wear('hands', 'Banded Manica', 'Manika Berlapis', [3, 4, 5], 'plate', 1.02), A.wear('legs', 'Marching Boots', 'Bot Baris', [2, 3], 'leather', 1.04),
  A.mount('noble', 'White Parade Horse', 'Kuda Pawai Putih', [5, 6], 5, 50, 178, 18), A.mount('pack', 'Supply Mule', 'Bagal Perbekalan', [1, 2], 1, 31, 96, 4),
  A.wear('head', 'Pileus', 'Pileus', [1, 2], 'cloth', 1.04), A.wear('body', 'Linothorax', 'Linotoraks', [1, 2, 3], 'cloth', 1.16), A.wear('cape', 'Sagum', 'Sagum', [1, 2, 3], 'cloth', 1.25),
  // Aurelmont, 45
  B.arm('spear', 'Shire Spear', 'Tombak Desa', [1, 2, 3, 4], 0.99, 178, 85, 1.9),
  B.arm('bow', 'Elm Bow', 'Busur Elm', [2, 3, 4, 5], 0.95, 100, 87, 1, { ammo: 22 }),
  B.arm('javelin', 'Levy Darts', 'Lembing Pendek', [2, 3, 4, 5], 1.12, 84, 92, 1.3, { ammo: 5, ...VS(1.25) }),
  B.arm('crossbow', 'Hunting Crossbow', 'Busur Silang Berburu', [1, 2, 3], 1.04, 100, 68, 1.9, { ammo: 14, mountedReload: true }),
  B.arm('lance', 'Light Lance', 'Tombak Kavaleri Ringan', [2, 3], 1.01, 230, 76, 2.3, COUCH),
  B.arm('sword_1h', 'Falchion', 'Falchion', [1, 2, 3, 4, 5], 1.04, 82, 91, 1.5), B.arm('dagger', 'Rondel Dagger', 'Belati Rondel', [3, 4, 5, 6], 0.79, 44, 110, 0.5, { civilianAllowed: true }),
  B.shield('Boss Round', 'Perisai Bundar Bertombol', [1, 2, 3, 4], 0.9, 93, 2.3),
  B.wear('hands', 'Padded Mittens', 'Sarung Tangan Berlapis', [1, 2, 3], 'cloth', 1.12), B.wear('legs', 'Quilted Hose', 'Celana Jahit', [1, 2], 'cloth', 1.18), B.wear('legs', 'Splint Greaves', 'Pelindung Kaki Bilah', [3, 4], 'plate', 0.94),
  B.mount('noble', 'Golden Palfrey', 'Palfrey Emas', [5, 6], 5, 49, 188, 19), B.mount('pack', 'Cart Horse', 'Kuda Pedati', [1, 2], 1, 31, 118, 7),
  B.wear('body', 'Jack of Plates', 'Jaket Bilah Besi', [2, 3, 4, 5], 'leather', 1.16),
  // Sahrani, 38
  Q.arm('spear', 'Palm Spear', 'Tombak Palem', [1, 2, 3, 4], 0.95, 176, 91, 1.6), Q.arm('axe_1h', 'Tabar', 'Tabar', [2, 3, 4, 5, 6], 1.04, 76, 92, 1.5, VS(1.4)),
  Q.arm('sword_2h', 'Great Saif', 'Saif Agung', [3, 4, 5, 6], 1.27, 122, 86, 2.1, { twoHandedOnly: true }), Q.shield('Hide Adarga', 'Adarga Kulit', [2, 3, 4, 5], 0.88, 99, 1.8),
  Q.wear('hands', 'Bazuband', 'Bazuband', [4, 5, 6], 'lamellar'), Q.wear('legs', 'Sandals', 'Sandal', [1, 2], 'leather', 0.92), Q.wear('legs', 'Mail-Topped Boots', 'Bot Berlapis Rantai', [4, 5], 'mail', 1.04),
  Q.mount('pack', 'Pack Camel', 'Unta Beban', [1, 2], 1, 31, 128, 6), Q.mount('riding', 'Racing Camel', 'Unta Pacu', [3, 4], 3, 45, 138, 11),
  Q.wear('harness', 'Silk Trapper', 'Kain Kuda Sutra', [3, 4, 5], 'cloth', 1.5), Q.wear('head', 'Felt Kulah', 'Kulah Felt', [1, 2, 3], 'cloth', 1.02), Q.wear('cape', 'Burnous', 'Burnus', [1, 2, 3, 4], 'cloth', 1.22),
  // Brennoc, 30
  G.arm('lance', 'Stag Lance', 'Galah Rusa', [2, 3, 4, 5], 1.02, 224, 77, 2.2, COUCH), G.mount('noble', 'Mist Mare', 'Kuda Betina Kabut', [5, 6], 5, 50, 172, 17), G.mount('pack', 'Peat Pony', 'Poni Gambut', [1, 2], 1, 30, 104, 5),
  G.wear('hands', 'Bronze-Bound Bracers', 'Pelindung Lengan Berikat Perunggu', [2, 3, 4, 6], 'leather', 1.18), G.wear('legs', 'Hide Boots', 'Bot Kulit Berbulu', [2, 3], 'leather', 1.04), G.wear('harness', 'Knotwork Barding', 'Zirah Kuda Ukiran Simpul', [5, 6], 'scale', 0.94),
  G.arm('mace_1h', 'Blackthorn Club', 'Gada Duri Hitam', [1, 2, 3, 4], 0.8, 78, 94, 1.4, { nonLethal: true }), G.shield('Oval War Board', 'Perisai Perang Lonjong', [2, 3, 4, 5, 6], 1.06, 84, 3.1),
  G.wear('cape', 'Antler Shoulders', 'Bahu Tanduk', [4, 5, 6], 'leather', 1.16), G.wear('head', 'Leather War Cap', 'Topi Perang Kulit', [1, 2], 'leather', 1.08),
  // Jernhand, 16
  V.arm('axe_1h', 'Splitting Axe', 'Kapak Belah', [1, 2, 3], 1.01, 70, 88, 1.6, VS(1.4)), V.arm('bow', 'Selfbow', 'Busur Satu Kayu', [1, 2], 0.92, 100, 90, 0.9, { ammo: 20 }),
  V.wear('hands', 'Mail-Backed Gauntlets', 'Sarung Tangan Punggung Rantai', [2, 3, 6], 'mail', 1.02), V.wear('legs', 'Bast Shoes', 'Sepatu Kulit Pohon', [1], 'cloth', 1.1), V.wear('legs', 'Scale Greaves', 'Pelindung Kaki Sisik', [4, 5], 'scale'),
  V.mount('noble', 'Snow Stallion', 'Kuda Jantan Salju', [5, 6], 5, 48, 196, 21), V.mount('pack', 'Sledge Horse', 'Kuda Kereta Salju', [1, 2], 1, 30, 122, 7), V.wear('harness', 'Felt Horse Rug', 'Selimut Kuda Felt', [2], 'cloth', 1.3),
  // Orghun, 11
  K.mount('war', 'Wind Horse', 'Kuda Angin', [4], 3, 48, 165, 17), K.arm('javelin', 'Steppe Darts', 'Lembing Stepa', [3, 4], 1.13, 86, 94, 1.3, { ammo: 5, ...VS(1.25) }), K.mount('pack', 'Shaggy Pack Camel', 'Unta Beban Berbulu', [1], 1, 30, 126, 6),
  K.arm('spear', 'Camp Spear', 'Tombak Tenda', [1], 0.97, 170, 89, 1.7), K.arm('bow', 'Steppe Horse Bow', 'Busur Kuda Stepa', [2], 0.9, 100, 97, 0.7, { crouchShot: true, ammo: 26 }),
  K.wear('hands', 'Lamellar Bracers', 'Pelindung Lengan Lamelar', [5], 'lamellar'), K.wear('harness', 'Steppe Lamellar Barding', 'Zirah Kuda Lamelar Stepa', [3], 'lamellar', 0.96), K.wear('legs', 'Lamellar Riding Boots', 'Bot Berkuda Lamelar', [4, 5, 6], 'lamellar', 0.98),
  // Hravnir, 34
  S.arm('bow', 'Ship Bow', 'Busur Kapal', [1, 2, 3, 4, 5], 0.95, 100, 89, 0.9, { ammo: 22 }), S.arm('lance', 'Raven Lance', 'Tombak Gagak', [2, 3, 4, 5], 1.03, 226, 76, 2.3, COUCH),
  S.mount('war', 'Jarl\'s Grey', 'Kelabu Jarl', [4], 5, 42, 200, 22), { ...S.mount('war', 'Jarl\'s Grey', 'Kelabu Jarl', [6], 5, 42, 200, 22), g: 1 }, S.mount('noble', 'Storm-Mane Stallion', 'Kuda Jantan Surai Badai', [5, 6], 5, 48, 186, 19), S.mount('pack', 'Turf Pony', 'Poni Rumput', [1, 2], 1, 30, 108, 5),
  S.wear('hands', 'Walrus-Hide Gloves', 'Sarung Tangan Kulit Walrus', [1, 2, 4], 'leather', 1.08), S.wear('legs', 'Wool Leg Bindings', 'Lilitan Kaki Wol', [1, 2, 3], 'cloth', 1.2), S.wear('legs', 'Mail-Hung Boots', 'Bot Berjurai Rantai', [6], 'mail', 1.04),
  S.wear('harness', 'Ring-Mail Barding', 'Zirah Kuda Cincin', [3, 5, 6], 'mail'), S.arm('mace_1h', 'Iron-Bound Club', 'Gada Berikat Besi', [1, 2, 3], 0.81, 76, 90, 1.7, { nonLethal: true }),
  S.arm('sword_2h', 'Fjord Greatsword', 'Pedang Agung Fjord', [4, 5, 6], 1.29, 124, 81, 2.4, { twoHandedOnly: true }), S.shield('Shore Board', 'Perisai Pantai', [1, 3, 5], 1.04, 86, 2.9),
];
