import type { CultureId, ItemDef, TroopDef } from './types';
import type { VisualSpec } from './schema';

/**
 * Shape of every family of gear, as numbers and named parts. Nothing here is a mesh or a picture:
 * the game bends a handful of shared base shapes by these entries, and the shop, the pack and the
 * battlefield all read the same entry, so an icon can never disagree with the thing in the hand.
 */
export type Metal = 'iron' | 'steel' | 'bright' | 'dark' | 'bronze' | 'brass' | 'gilt' | 'silver';
export type Culture = CultureId | '';

export interface WeaponForm {
  c: Culture;
  /** Blade, or head of a spear: length against the usual for its kind, half width in metres. */
  len?: number; w?: number;
  tip?: 'taper' | 'leaf' | 'broad' | 'round' | 'flare' | 'clip';
  /** Sweep of the blade in metres at the point; positive bends the back, negative the edge. */
  curve?: number;
  /** One cutting edge with a flat back. */
  single?: boolean;
  guard?: 'cross' | 'down' | 'disc' | 'stub' | 'lobes' | 'none' | 'ess' | 'horn';
  pommel?: 'ball' | 'wheel' | 'lobes' | 'crescent' | 'beak' | 'cap' | 'ring' | 'tee' | 'none';
  fit?: Metal;
  grip?: number;
  head?: 'hatchet' | 'bearded' | 'broad' | 'crescent' | 'bardiche' | 'voulge' | 'club' | 'flanged' | 'star' | 'ball' | 'knob' | 'hammer' | 'ribbed' | 'maul';
  /** Point of a shaft. */
  point?: 'leaf' | 'diamond' | 'needle' | 'lugs' | 'broad' | 'glaive' | 'barbed' | 'falx';
  haft?: number; color?: number;
  deco?: 'pennon' | 'triangle' | 'swallow' | 'tuft' | 'fur' | 'langets' | 'bands';
  /** Bow: half length, how far the limbs reach back, how far the tips turn forward, and lashings. */
  bow?: [half: number, set: number, recurve: number, thick: number]; lash?: number;
  prod?: number;
}
const FULL = { guard: 'cross', pommel: 'ball' } as const;
export const WEAPON_FORMS: Record<string, WeaponForm> = {
  // Swords, one hand
  shortsword: { c: '', len: 0.78, w: 0.024, guard: 'stub', pommel: 'ball', fit: 'iron' },
  noble_sword: { c: '', len: 0.98, w: 0.025, guard: 'cross', pommel: 'wheel', fit: 'gilt' },
  spathion: { c: 'aurelia', len: 1.06, w: 0.023, tip: 'taper', guard: 'stub', pommel: 'ball', fit: 'bronze' },
  gladius: { c: 'aurelia', len: 0.72, w: 0.031, tip: 'leaf', guard: 'lobes', pommel: 'ball', fit: 'brass' },
  twin_sun: { c: 'aurelia', len: 1.08, w: 0.027, tip: 'taper', guard: 'horn', pommel: 'lobes', fit: 'gilt' },
  arming_sword: { c: 'brevand', len: 1.02, w: 0.0245, tip: 'taper', guard: 'cross', pommel: 'wheel', fit: 'steel' },
  saif: { c: 'qazari', len: 1.04, w: 0.0225, tip: 'round', curve: 0.13, single: true, guard: 'down', pommel: 'beak', fit: 'brass' },
  scimitar: { c: 'qazari', len: 0.96, w: 0.027, tip: 'flare', curve: 0.15, single: true, guard: 'cross', pommel: 'cap', fit: 'brass' },
  leaf_sword: { c: 'gaeloc', len: 0.84, w: 0.029, tip: 'leaf', guard: 'ess', pommel: 'ring', fit: 'bronze' },
  river_sword: { c: 'volgrad', len: 0.98, w: 0.029, tip: 'round', guard: 'down', pommel: 'lobes', fit: 'dark' },
  sabre: { c: 'khorgan', len: 1.0, w: 0.021, tip: 'clip', curve: 0.1, single: true, guard: 'cross', pommel: 'cap', fit: 'dark' },
  fjord_sword: { c: 'skarheim', len: 0.94, w: 0.0295, tip: 'round', guard: 'stub', pommel: 'lobes', fit: 'silver' },
  // Swords for two hands
  bastard_sword: { c: '', len: 1.0, w: 0.026, tip: 'taper', ...FULL, pommel: 'wheel', fit: 'steel' },
  broadsword: { c: 'brevand', len: 1.02, w: 0.031, tip: 'broad', guard: 'cross', pommel: 'wheel', fit: 'gilt' },
  greatsword: { c: 'brevand', len: 1.08, w: 0.03, tip: 'taper', guard: 'cross', pommel: 'wheel', fit: 'steel' },
  tribune_greatsword: { c: 'aurelia', len: 1.0, w: 0.034, tip: 'broad', guard: 'lobes', pommel: 'ball', fit: 'brass' },
  falx: { c: 'gaeloc', len: 0.92, w: 0.029, tip: 'clip', curve: -0.3, single: true, guard: 'none', pommel: 'ring', fit: 'bronze' },
  rhomphaia: { c: 'gaeloc', len: 1.1, w: 0.023, tip: 'clip', curve: -0.13, single: true, guard: 'none', pommel: 'cap', fit: 'dark' },
  // Daggers
  knife: { c: '', len: 0.75, w: 0.018, tip: 'clip', single: true, guard: 'none', pommel: 'cap', fit: 'iron' },
  imperial_dagger: { c: '', len: 1.05, w: 0.018, guard: 'cross', pommel: 'ball', fit: 'gilt' },
  pugio: { c: 'aurelia', len: 0.92, w: 0.027, tip: 'leaf', guard: 'stub', pommel: 'lobes', fit: 'brass' },
  jambiya: { c: 'qazari', len: 0.95, w: 0.026, curve: -0.09, tip: 'taper', guard: 'horn', pommel: 'tee', fit: 'gilt' },
  mist_dagger: { c: 'gaeloc', len: 1.2, w: 0.0165, tip: 'leaf', guard: 'ess', pommel: 'ring', fit: 'silver' },
  seax: { c: 'skarheim', len: 1.42, w: 0.022, tip: 'clip', single: true, guard: 'none', pommel: 'cap', fit: 'bronze' },
  // Axes
  hatchet: { c: '', head: 'hatchet', haft: 0.9 }, sergeant_axe: { c: 'brevand', head: 'broad', haft: 1, fit: 'steel', deco: 'langets' },
  clan_axe: { c: 'gaeloc', head: 'crescent', haft: 0.92, fit: 'bronze', deco: 'bands' }, skeggox: { c: 'volgrad', head: 'bearded', haft: 1.06, w: 1.18, fit: 'dark', deco: 'fur' },
  bearded_axe: { c: 'skarheim', head: 'bearded', haft: 1.1, w: 0.95, fit: 'silver', deco: 'bands' },
  great_axe: { c: '', head: 'hatchet', haft: 1, w: 1.4 }, bardiche: { c: 'volgrad', head: 'bardiche', haft: 1.06, fit: 'dark' }, dane_axe: { c: 'skarheim', head: 'crescent', haft: 1.12, w: 1.15, fit: 'silver', deco: 'bands' },
  // Maces
  club: { c: '', head: 'club' }, cudgel: { c: '', head: 'knob', haft: 0.95 }, flanged: { c: '', head: 'flanged', fit: 'steel' },
  legion_mace: { c: 'aurelia', head: 'ribbed', fit: 'bronze', color: 0x6b4a30 }, flanged_mace: { c: 'brevand', head: 'flanged', w: 1.16, fit: 'steel', color: 0x4a3526, deco: 'langets' },
  star_mace: { c: 'qazari', head: 'star', fit: 'brass', color: 0x3c2a1e, deco: 'bands' }, bear_mace: { c: 'volgrad', head: 'hammer', fit: 'dark', deco: 'fur' }, round_mace: { c: 'khorgan', head: 'ball', fit: 'dark', color: 0x7a2f22, deco: 'tuft' },
  war_hammer: { c: '', head: 'maul' }, palace_maul: { c: 'qazari', head: 'star', w: 1.7, fit: 'gilt', color: 0x3c2a1e, deco: 'bands' },
  // Shafted
  spear: { c: '', point: 'leaf' }, war_spear: { c: '', point: 'leaf', len: 1.25, w: 0.032, deco: 'langets' }, pike: { c: '', point: 'needle', haft: 1.5 },
  boar_spear: { c: 'gaeloc', point: 'broad', len: 1.2, w: 0.044, fit: 'bronze', deco: 'bands' }, bear_spear: { c: 'volgrad', point: 'lugs', len: 1.25, w: 0.04, fit: 'dark', deco: 'fur' }, winged_spear: { c: 'skarheim', point: 'lugs', len: 1.4, w: 0.029, fit: 'silver' },
  lancer_pike: { c: 'khorgan', point: 'diamond', haft: 1.24, fit: 'dark', color: 0x5c2f24, deco: 'tuft' },
  menavlion: { c: 'aurelia', point: 'broad', len: 1.9, w: 0.036, fit: 'bronze', color: 0x6b4a30, deco: 'langets' }, steppe_glaive: { c: 'khorgan', point: 'glaive', len: 1.7, w: 0.04, curve: 0.1, fit: 'dark', color: 0x7a2f22, deco: 'tuft' },
  voulge: { c: 'brevand', head: 'voulge', point: 'needle', fit: 'steel', deco: 'langets' }, desert_glaive: { c: 'qazari', point: 'glaive', len: 1.5, w: 0.032, curve: 0.18, fit: 'brass', color: 0x3c2a1e, deco: 'triangle' },
  lance: { c: '', point: 'leaf' }, banner_lance: { c: 'brevand', point: 'needle', color: 0x6d5238, deco: 'pennon' }, contus: { c: 'aurelia', point: 'diamond', len: 1.4, fit: 'bronze', haft: 1.05, deco: 'bands' },
  reed_lance: { c: 'qazari', point: 'leaf', len: 0.9, w: 0.022, color: 0xb39358, fit: 'brass', haft: 1.06, deco: 'triangle' }, boyar_lance: { c: 'volgrad', point: 'broad', w: 0.032, fit: 'dark', deco: 'swallow' }, horseman_lance: { c: 'khorgan', point: 'barbed', color: 0x5c2f24, fit: 'dark', deco: 'tuft' },
  // Bows
  hunting_bow: { c: '', bow: [0.56, 0.17, 0.0, 1] }, short_bow: { c: '', bow: [0.5, 0.15, 0.03, 1.05], lash: 0x4a3526 }, yew_longbow: { c: 'gaeloc', bow: [0.86, 0.24, 0.0, 0.95], color: 0xa9793f, lash: 0x3f6b4a },
  steppe_bow: { c: 'khorgan', bow: [0.52, 0.27, 0.19, 1.25], color: 0x4a2f1e, lash: 0x7a2f22 }, desert_bow: { c: 'qazari', bow: [0.56, 0.25, 0.13, 1.1], color: 0x3c2a1e, lash: 0xb88f48 }, taiga_bow: { c: 'volgrad', bow: [0.7, 0.22, 0.05, 1.2], color: 0xc4b089, lash: 0x3a322a },
  light_crossbow: { c: '', prod: 0.85 }, arbalest: { c: 'aurelia', prod: 1.05, fit: 'bronze', deco: 'bands' }, heavy_arbalest: { c: 'brevand', prod: 1.22, fit: 'steel', color: 0x4a3526, deco: 'langets' },
  // Thrown
  sling: { c: '' }, stones: { c: '' }, javelin: { c: '', point: 'leaf' }, jarid: { c: 'qazari', point: 'needle', color: 0xb39358, fit: 'brass', deco: 'tuft' }, pilum: { c: 'aurelia', point: 'needle', len: 1.9, fit: 'dark', deco: 'bands' },
  crag_javelin: { c: 'gaeloc', point: 'barbed', fit: 'bronze' }, taiga_javelin: { c: 'volgrad', point: 'broad', w: 0.032, fit: 'dark', deco: 'fur' },
  throwing_axe: { c: 'skarheim', head: 'bearded', haft: 1, w: 0.9, fit: 'silver' }, throwing_knife: { c: '', len: 0.62, w: 0.015, tip: 'leaf', guard: 'none', pommel: 'ring', fit: 'steel' },
  // Lines each realm makes for itself
  cohort_bow: { c: 'aurelia', bow: [0.62, 0.21, 0.08, 1.15], color: 0x6b4a30, lash: 0x7a2a26 }, hasta: { c: 'aurelia', point: 'leaf', len: 1.45, w: 0.03, fit: 'bronze', color: 0x6b4a30, deco: 'bands' }, dolabra: { c: 'aurelia', head: 'broad', haft: 0.96, w: 0.86, fit: 'bronze', color: 0x6b4a30, deco: 'bands' }, scout_lance: { c: 'aurelia', point: 'leaf', len: 1.1, w: 0.026, fit: 'bronze', color: 0x8a6844, deco: 'triangle' },
  footman_spear: { c: 'brevand', point: 'diamond', len: 1.35, w: 0.03, fit: 'steel', color: 0x6d5238, deco: 'langets' }, elm_bow: { c: 'brevand', bow: [0.76, 0.2, 0.02, 1.1], color: 0x7d5a38, lash: 0x2c3f63 }, levy_darts: { c: 'brevand', point: 'diamond', len: 0.9, fit: 'steel', color: 0x6d5238, deco: 'langets' }, hunting_crossbow: { c: 'brevand', prod: 0.92, color: 0x8a6844, deco: 'bands' },
  squire_lance: { c: 'brevand', point: 'diamond', color: 0x6d5238, fit: 'steel', deco: 'triangle' }, falchion: { c: 'brevand', len: 0.84, w: 0.034, tip: 'clip', curve: 0.05, single: true, guard: 'cross', pommel: 'wheel', fit: 'steel' }, rondel_dagger: { c: 'brevand', len: 1.12, w: 0.0135, tip: 'taper', guard: 'disc', pommel: 'wheel', fit: 'steel' },
  palm_spear: { c: 'qazari', point: 'broad', len: 1.3, w: 0.028, fit: 'brass', color: 0xb39358, deco: 'tuft' }, tabar: { c: 'qazari', head: 'crescent', haft: 1, w: 0.94, fit: 'brass', color: 0x3c2a1e, deco: 'langets' }, great_saif: { c: 'qazari', len: 1.06, w: 0.031, tip: 'flare', curve: 0.2, single: true, guard: 'down', pommel: 'beak', fit: 'gilt' },
  stag_lance: { c: 'gaeloc', point: 'barbed', len: 1.2, fit: 'bronze', color: 0x6a4a30, deco: 'fur' }, blackthorn_club: { c: 'gaeloc', head: 'star', w: 0.82, fit: 'dark', color: 0x2e2018, deco: 'bands' },
  woodcutter_axe: { c: 'volgrad', head: 'hatchet', haft: 1.04, w: 1.18, fit: 'dark', color: 0xb09a72 }, hunter_selfbow: { c: 'volgrad', bow: [0.62, 0.16, 0.0, 1.15], color: 0x8a6f4c, lash: 0xc4b089 },
  steppe_darts: { c: 'khorgan', point: 'barbed', len: 0.85, fit: 'dark', color: 0x7a2f22, deco: 'tuft' }, camp_spear: { c: 'khorgan', point: 'diamond', len: 1.1, w: 0.026, fit: 'dark', color: 0x5c2f24, deco: 'fur' },
  ship_bow: { c: 'skarheim', bow: [0.72, 0.19, 0.04, 1.1], color: 0x9a7a50, lash: 0x46525c }, raven_lance: { c: 'skarheim', point: 'lugs', len: 1.2, w: 0.026, fit: 'silver', color: 0x5a4632, deco: 'swallow' }, iron_bound_club: { c: 'skarheim', head: 'ribbed', w: 1.12, fit: 'dark', color: 0x5a4632, deco: 'bands' }, fjord_greatsword: { c: 'skarheim', len: 1.04, w: 0.034, tip: 'round', guard: 'stub', pommel: 'lobes', fit: 'silver' },
};

export type ShieldOutline = 'round' | 'broad' | 'heater' | 'kite' | 'tower' | 'plank' | 'pavise';
export interface ShieldForm {
  c: Culture; shape: ShieldOutline; size?: number; dome?: number;
  /** Painted or tooled face. */
  face: 'pale' | 'plain' | 'rings' | 'rays' | 'quarters' | 'chevron' | 'spiral' | 'cross' | 'cane' | 'hide' | 'gyron' | 'studs' | 'sun';
  /** Undyed base, when the face does not carry the bearer's colours. */
  color?: number; accent?: number; rim: Metal | 'leather' | 'rope'; boss: 'dome' | 'cone' | 'flat' | 'none' | 'four' | 'long'; metal?: Metal; tassels?: boolean;
}
export const SHIELD_FORMS: Record<string, ShieldForm> = {
  plank: { c: '', shape: 'plank', face: 'plain', color: 0x94724c, rim: 'dark', boss: 'dome', metal: 'dark' }, buckler: { c: '', shape: 'round', size: 0.6, dome: 0.8, face: 'studs', color: 0x6e757c, rim: 'steel', boss: 'cone' },
  scutum: { c: 'aurelia', shape: 'tower', face: 'sun', rim: 'brass', boss: 'long', metal: 'brass' }, parma: { c: 'aurelia', shape: 'round', size: 1.02, face: 'sun', rim: 'brass', boss: 'flat', metal: 'bronze' },
  heater: { c: 'brevand', shape: 'heater', face: 'chevron', rim: 'steel', boss: 'none' }, pavise: { c: 'brevand', shape: 'pavise', size: 1.06, face: 'quarters', rim: 'dark', boss: 'none' }, plain_heater: { c: '', shape: 'heater', face: 'pale', rim: 'dark', boss: 'dome' },
  bronze_round: { c: 'qazari', shape: 'round', size: 0.96, dome: 1.5, face: 'rings', accent: 0xc89a4c, rim: 'brass', boss: 'four', metal: 'brass', tassels: true }, cane: { c: 'qazari', shape: 'round', size: 1.06, dome: 1.2, face: 'cane', color: 0xb39358, rim: 'leather', boss: 'cone', metal: 'brass', tassels: true },
  targe: { c: 'gaeloc', shape: 'round', size: 0.82, face: 'spiral', color: 0x6a4a30, accent: 0xb87a45, rim: 'leather', boss: 'cone', metal: 'bronze' },
  tall_kite: { c: 'volgrad', shape: 'kite', size: 1.08, face: 'cross', rim: 'dark', boss: 'dome', metal: 'steel' }, river_round: { c: 'volgrad', shape: 'broad', size: 0.95, face: 'gyron', rim: 'dark', boss: 'dome', metal: 'dark' },
  steppe_round: { c: 'khorgan', shape: 'round', size: 0.86, dome: 1.3, face: 'hide', color: 0x54351f, accent: 0x8a2f22, rim: 'rope', boss: 'four', metal: 'dark', tassels: true },
  raven: { c: 'skarheim', shape: 'broad', size: 1.03, face: 'spiral', rim: 'leather', boss: 'dome', metal: 'steel' }, linden: { c: 'skarheim', shape: 'broad', face: 'quarters', rim: 'leather', boss: 'dome', metal: 'silver' },
  // Lines each realm makes for itself
  boss_round: { c: 'brevand', shape: 'round', size: 1, dome: 0.9, face: 'quarters', rim: 'steel', boss: 'dome', metal: 'bright' }, adarga: { c: 'qazari', shape: 'kite', size: 0.86, dome: 1.2, face: 'hide', color: 0xa07c4c, accent: 0x2d3560, rim: 'leather', boss: 'four', metal: 'brass', tassels: true },
  war_board: { c: 'gaeloc', shape: 'tower', size: 0.98, face: 'spiral', rim: 'leather', boss: 'long', metal: 'bronze' }, shore_board: { c: 'skarheim', shape: 'kite', size: 1, face: 'gyron', rim: 'leather', boss: 'dome', metal: 'steel' },
};

type HelmStyle = NonNullable<TroopDef['helmetStyle']>;
export interface HelmForm {
  c: Culture;
  /** How it sits on the head, which decides what hair shows; pure cloth pieces are this shape and nothing more. */
  style: HelmStyle;
  skull?: 'bowl' | 'cone' | 'onion' | 'spire' | 'flat' | 'sugar' | 'bascinet' | 'kettle' | 'ridge' | 'cap' | 'straw' | 'coif';
  metal?: Metal; color?: number; bands?: Metal; rim?: Metal | 'fur' | 'leather';
  face?: 'nasal' | 'spectacle' | 'cheeks' | 'mask' | 'visor' | 'goggle';
  curtain?: 'mail' | 'lamellar' | 'scale' | 'quilt' | 'leather' | 'fur' | 'cloth';
  top?: 'crest' | 'cross_crest' | 'plume' | 'horsetail' | 'antlers' | 'boar' | 'finial' | 'tassels' | 'ears' | 'laurel' | 'knot';
  /** Cloth wound round the bowl. */
  wrap?: boolean;
}
export const HELM_FORMS: Record<string, HelmForm> = {
  wool_cap: { c: '', style: 'cap' }, felt_cap: { c: '', style: 'cap', skull: 'cap', color: 0x7a6a52, rim: 'leather' }, padded_coif: { c: '', style: 'coif' }, mail_coif: { c: '', style: 'coif', skull: 'coif', curtain: 'mail' }, nasal: { c: '', style: 'nasal', skull: 'cone', metal: 'iron', face: 'nasal' },
  spangen: { c: '', style: 'spangen', skull: 'bowl', metal: 'steel', bands: 'brass', face: 'nasal', curtain: 'mail' }, kettle_hat: { c: '', style: 'nasal', skull: 'kettle', metal: 'steel' },
  imperial_plume: { c: 'aurelia', style: 'winged', skull: 'ridge', metal: 'gilt', bands: 'steel', face: 'cheeks', top: 'crest', curtain: 'mail' }, ridge_helm: { c: 'aurelia', style: 'winged', skull: 'ridge', metal: 'steel', bands: 'bronze', face: 'cheeks' },
  cheek_guard: { c: 'aurelia', style: 'winged', skull: 'bowl', metal: 'bronze', rim: 'brass', face: 'cheeks', curtain: 'mail' }, crested_helm: { c: 'aurelia', style: 'winged', skull: 'ridge', metal: 'bronze', face: 'cheeks', top: 'cross_crest', curtain: 'lamellar' },
  laurel_hood: { c: 'aurelia', style: 'cap', skull: 'cap', color: 0xb9a57c, top: 'laurel' }, lamellar_coif: { c: 'aurelia', style: 'coif', skull: 'coif', curtain: 'lamellar', metal: 'bronze' }, road_cap: { c: 'aurelia', style: 'cap', skull: 'cap', color: 0x6a4a30, rim: 'leather', curtain: 'leather' },
  masked_helm: { c: 'aurelia', style: 'great', skull: 'ridge', metal: 'silver', bands: 'gilt', face: 'mask', curtain: 'lamellar' },
  great_helm: { c: 'brevand', style: 'great', skull: 'flat', metal: 'steel', bands: 'brass', face: 'visor' }, bascinet: { c: 'brevand', style: 'spangen', skull: 'bascinet', metal: 'bright', curtain: 'mail' }, sugarloaf: { c: 'brevand', style: 'great', skull: 'sugar', metal: 'steel', bands: 'steel', face: 'visor' },
  brevand_nasal: { c: 'brevand', style: 'nasal', skull: 'cone', metal: 'steel', bands: 'steel', face: 'nasal', curtain: 'mail' }, arming_cap: { c: 'brevand', style: 'coif' }, aventail_helm: { c: 'brevand', style: 'spangen', skull: 'bascinet', metal: 'steel', rim: 'brass', face: 'nasal', curtain: 'mail' }, straw_hat: { c: 'brevand', style: 'cap', skull: 'straw', color: 0xc2a25c },
  turban_helm: { c: 'qazari', style: 'turban', skull: 'onion', metal: 'steel', bands: 'brass', wrap: true, curtain: 'mail', top: 'finial' }, wrapped_turban: { c: 'qazari', style: 'wrap' }, bowl_helm: { c: 'qazari', style: 'conical', skull: 'onion', metal: 'bright', rim: 'brass', face: 'nasal', curtain: 'mail', top: 'plume' },
  desert_veil: { c: 'qazari', style: 'veil' }, bronze_skullcap: { c: 'qazari', style: 'conical', skull: 'bowl', metal: 'bronze', rim: 'brass', top: 'finial', curtain: 'cloth' }, mail_veil: { c: 'qazari', style: 'coif', skull: 'coif', curtain: 'mail', wrap: true }, tasselled_helm: { c: 'qazari', style: 'conical', skull: 'spire', metal: 'brass', bands: 'steel', top: 'tassels', curtain: 'lamellar' },
  deerhide_hood: { c: 'gaeloc', style: 'hood', color: 0x8a6844 }, bronze_cap: { c: 'gaeloc', style: 'nasal', skull: 'bowl', metal: 'bronze', rim: 'bronze', top: 'knot' }, antler_helm: { c: 'gaeloc', style: 'nasal', skull: 'bowl', metal: 'dark', bands: 'bronze', top: 'antlers', curtain: 'fur' }, woven_bonnet: { c: 'gaeloc', style: 'cap', skull: 'cap', color: 0x3f6b4a, rim: 'leather', top: 'knot' },
  scale_cap: { c: 'gaeloc', style: 'coif', skull: 'coif', curtain: 'scale', metal: 'bronze' }, wolfskin_hood: { c: 'gaeloc', style: 'furhat', skull: 'cap', color: 0x5c564e, rim: 'fur', top: 'ears', curtain: 'fur' }, knotwork_helm: { c: 'gaeloc', style: 'nasal', skull: 'cone', metal: 'steel', bands: 'bronze', rim: 'bronze', face: 'cheeks', curtain: 'leather' },
  spangenhelm: { c: 'volgrad', style: 'spangen', skull: 'cone', metal: 'dark', bands: 'brass', face: 'nasal', curtain: 'mail' }, spired_helm: { c: 'volgrad', style: 'conical', skull: 'spire', metal: 'steel', rim: 'gilt', curtain: 'mail', top: 'finial' }, fur_hat: { c: 'volgrad', style: 'furhat' }, mail_hung_helm: { c: 'volgrad', style: 'conical', skull: 'spire', metal: 'dark', rim: 'steel', face: 'nasal', curtain: 'mail' },
  bearskin_cap: { c: 'volgrad', style: 'furhat', skull: 'cap', color: 0x3a2a1e, rim: 'fur', top: 'ears', curtain: 'fur' }, goggle_helm: { c: 'volgrad', style: 'spangen', skull: 'spire', metal: 'steel', bands: 'gilt', face: 'goggle', curtain: 'mail' }, quilted_hood: { c: 'volgrad', style: 'coif' },
  leather_cap: { c: 'khorgan', style: 'cap', skull: 'cone', color: 0x5a3a24, rim: 'steel', curtain: 'leather' }, horsetail: { c: 'khorgan', style: 'conical', skull: 'cone', metal: 'dark', bands: 'brass', top: 'horsetail', curtain: 'lamellar' }, fox_hat: { c: 'khorgan', style: 'furhat' }, steppe_conical: { c: 'khorgan', style: 'conical', skull: 'cone', metal: 'steel', rim: 'fur', top: 'finial', curtain: 'leather' },
  lacquered: { c: 'khorgan', style: 'conical', skull: 'bowl', color: 0x7a2018, bands: 'brass', top: 'horsetail', curtain: 'lamellar' }, neck_guard: { c: 'khorgan', style: 'conical', skull: 'bowl', metal: 'steel', rim: 'brass', curtain: 'scale', top: 'plume' }, rider_hood: { c: 'khorgan', style: 'hood', color: 0x5a3a24 },
  spectacle: { c: 'skarheim', style: 'spangen', skull: 'bowl', metal: 'steel', bands: 'steel', face: 'spectacle' }, sealskin_cap: { c: 'skarheim', style: 'cap', skull: 'cap', color: 0x4e5358, rim: 'fur' }, brass_browed: { c: 'skarheim', style: 'spangen', skull: 'bowl', metal: 'dark', bands: 'brass', rim: 'brass', face: 'spectacle', curtain: 'mail' },
  iron_cap: { c: 'skarheim', style: 'nasal', skull: 'bowl', metal: 'iron', bands: 'iron', face: 'nasal' }, wool_hood: { c: 'skarheim', style: 'hood', color: 0x4e5b66 }, mail_curtain: { c: 'skarheim', style: 'spangen', skull: 'cone', metal: 'steel', face: 'spectacle', curtain: 'mail' }, boar_crest: { c: 'skarheim', style: 'spangen', skull: 'bowl', metal: 'steel', bands: 'gilt', face: 'spectacle', top: 'boar', curtain: 'mail' },
  // Lines each realm makes for itself
  pileus: { c: 'aurelia', style: 'cap', skull: 'cone', color: 0x8a5a3c, rim: 'leather' }, felt_kulah: { c: 'qazari', style: 'cap', skull: 'cone', color: 0x6e3a28, wrap: true }, war_cap: { c: 'gaeloc', style: 'cap', skull: 'bowl', color: 0x6a4a30, bands: 'bronze', rim: 'leather', curtain: 'leather' },
};

type BodyBase = 'tunic' | 'robe' | 'gambeson' | 'leather' | 'mail' | 'lamellar' | 'plate' | 'gilded';
export interface BodyForm {
  c: Culture; base: BodyBase; color?: number; metal?: Metal; hem?: 'short' | 'knee' | 'long' | 'ankle';
  /** Pieces laid over the base. */
  add?: readonly ('mirror' | 'segments' | 'straps' | 'collar' | 'furcollar' | 'studs' | 'toga' | 'sash' | 'stripes' | 'plaid' | 'surcoat' | 'plates' | 'rivets' | 'overlap' | 'muscle' | 'pteruges' | 'spaulders' | 'waves')[];
}
export const BODY_FORMS: Record<string, BodyForm> = {
  tunic: { c: '', base: 'tunic' }, linen_tunic: { c: '', base: 'tunic', color: 0xb9a57c, add: ['sash'] }, padded: { c: '', base: 'gambeson' }, quilted_jack: { c: '', base: 'gambeson', color: 0x6b5a42, hem: 'short' }, jerkin: { c: '', base: 'leather' }, brigandine: { c: '', base: 'leather', color: 0x4a3526, add: ['rivets'] }, mail_shirt: { c: '', base: 'mail', hem: 'short' }, hauberk: { c: '', base: 'mail', hem: 'knee' }, plate: { c: '', base: 'plate' },
  segmented: { c: 'aurelia', base: 'plate', add: ['segments', 'pteruges'] }, imperial_lamellar: { c: 'aurelia', base: 'lamellar', metal: 'bronze', hem: 'knee', add: ['pteruges', 'collar'] }, toga: { c: 'aurelia', base: 'tunic', color: 0xd8ccb0, hem: 'long', add: ['toga'] }, muscled: { c: 'aurelia', base: 'plate', metal: 'bronze', add: ['muscle', 'pteruges'] },
  legion_hauberk: { c: 'aurelia', base: 'mail', add: ['straps', 'pteruges'] }, subarmalis: { c: 'aurelia', base: 'leather', color: 0x7a5236, add: ['studs', 'pteruges'] }, eagle_scale: { c: 'aurelia', base: 'lamellar', metal: 'steel', add: ['overlap', 'pteruges', 'collar'] },
  aketon: { c: 'brevand', base: 'gambeson', color: 0xb5a684, hem: 'knee', add: ['collar'] }, smock: { c: 'brevand', base: 'tunic', color: 0x6c7a5a, hem: 'knee' }, surcoat: { c: 'brevand', base: 'mail', hem: 'long', add: ['surcoat'] }, coat_of_plates: { c: 'brevand', base: 'plate', add: ['plates', 'surcoat'] }, brevand_brigandine: { c: 'brevand', base: 'leather', color: 0x3a3a40, add: ['rivets', 'spaulders'] }, tabard: { c: 'brevand', base: 'mail', hem: 'knee', add: ['surcoat', 'collar'] }, breastplate: { c: 'brevand', base: 'plate', add: ['spaulders'] },
  caftan: { c: 'qazari', base: 'robe', hem: 'ankle', add: ['stripes', 'sash'] }, bronze_lamellar: { c: 'qazari', base: 'lamellar', metal: 'brass', hem: 'long', add: ['stripes', 'sash'] }, mirror: { c: 'qazari', base: 'mail', hem: 'long', add: ['mirror', 'stripes'] }, desert_mail: { c: 'qazari', base: 'mail', hem: 'long', add: ['stripes', 'sash'] }, camel_coat: { c: 'qazari', base: 'leather', color: 0xa07c4c, hem: 'long', add: ['overlap', 'sash'] }, scaled_khalat: { c: 'qazari', base: 'lamellar', metal: 'steel', hem: 'long', add: ['overlap', 'stripes'] }, quilted_khalat: { c: 'qazari', base: 'gambeson', color: 0x8a5a38, hem: 'long', add: ['stripes', 'sash'] },
  tooled_cuirass: { c: 'gaeloc', base: 'leather', color: 0x5f4027, add: ['waves', 'plaid'] }, scale_shirt: { c: 'gaeloc', base: 'lamellar', metal: 'bronze', hem: 'short', add: ['plaid'] }, tartan: { c: 'gaeloc', base: 'tunic', color: 0x8c7a58, add: ['plaid'] }, stag_vest: { c: 'gaeloc', base: 'leather', color: 0x8a6844, hem: 'short', add: ['furcollar'] }, bronze_studs: { c: 'gaeloc', base: 'leather', color: 0x4a4a32, add: ['studs', 'plaid'] }, ringed_jerkin: { c: 'gaeloc', base: 'mail', metal: 'dark', hem: 'short', add: ['plaid'] }, mist_cuirass: { c: 'gaeloc', base: 'lamellar', metal: 'silver', add: ['waves', 'plaid'] },
  knee_hauberk: { c: 'volgrad', base: 'mail', hem: 'long', add: ['furcollar'] }, dark_lamellar: { c: 'volgrad', base: 'lamellar', metal: 'dark', hem: 'knee', add: ['collar'] }, fur_coat: { c: 'volgrad', base: 'gambeson', color: 0x5b4a3c, hem: 'long', add: ['furcollar', 'overlap'] }, birch_jack: { c: 'volgrad', base: 'leather', color: 0xb09a72, add: ['overlap'] }, plated_mail: { c: 'volgrad', base: 'mail', hem: 'knee', add: ['plates', 'collar'] }, river_scale: { c: 'volgrad', base: 'lamellar', metal: 'steel', hem: 'knee', add: ['furcollar'] }, kaftan_mail: { c: 'volgrad', base: 'mail', hem: 'long', add: ['overlap', 'sash'] },
  lacquered_lamellar: { c: 'khorgan', base: 'lamellar', color: 0x7a2018, hem: 'knee', add: ['spaulders', 'sash'] }, deel: { c: 'khorgan', base: 'robe', hem: 'long', add: ['overlap', 'sash'] }, steppe_coat: { c: 'khorgan', base: 'leather', color: 0x5a3a24, hem: 'long', add: ['rivets', 'overlap'] }, steel_lamellar: { c: 'khorgan', base: 'lamellar', metal: 'steel', hem: 'long', add: ['spaulders', 'sash'] }, herder_coat: { c: 'khorgan', base: 'leather', color: 0x8a6a44, hem: 'long', add: ['furcollar', 'overlap'] }, horn_scale: { c: 'khorgan', base: 'lamellar', color: 0x8f8060, hem: 'knee', add: ['sash'] }, rider_mail: { c: 'khorgan', base: 'mail', hem: 'knee', add: ['spaulders', 'sash'] },
  long_hauberk: { c: 'skarheim', base: 'mail', hem: 'knee', add: ['straps'] }, cross_straps: { c: 'skarheim', base: 'mail', metal: 'dark', add: ['straps', 'furcollar'] }, kirtle: { c: 'skarheim', base: 'tunic', color: 0x5a6a74, add: ['collar'] }, seal_coat: { c: 'skarheim', base: 'leather', color: 0x4e5358, hem: 'knee', add: ['furcollar'] }, plated_byrnie: { c: 'skarheim', base: 'mail', add: ['plates', 'straps'] }, raven_lamellar: { c: 'skarheim', base: 'lamellar', metal: 'dark', add: ['straps', 'furcollar'] }, tarred_jack: { c: 'skarheim', base: 'gambeson', color: 0x2e2a26, add: ['straps'] },
  // Lines each realm makes for itself
  linothorax: { c: 'aurelia', base: 'gambeson', color: 0xcabb98, hem: 'short', add: ['pteruges', 'straps'] }, jack_of_plates: { c: 'brevand', base: 'leather', color: 0x5a4a38, hem: 'knee', add: ['plates', 'rivets', 'collar'] },
};

export interface CapeForm { c: Culture; base: 'none' | 'wool' | 'mail' | 'pauldrons' | 'fur'; color?: number; dyed?: boolean; len?: number; metal?: Metal; pattern?: 'plain' | 'stripes' | 'border' | 'plaid' | 'halves'; shoulder?: 'lames' | 'horn' | 'leather' | 'lamellar' | 'segments' | 'round' }
export const CAPE_FORMS: Record<string, CapeForm> = {
  wool_cloak: { c: '', base: 'wool' }, travel_cloak: { c: '', base: 'wool', color: 0x6c6248, len: 0.78 }, leather_shoulders: { c: '', base: 'none', shoulder: 'leather' }, mail_mantle: { c: '', base: 'mail' },
  gold_pauldrons: { c: 'aurelia', base: 'pauldrons', metal: 'gilt', shoulder: 'round' }, paludament: { c: 'aurelia', base: 'wool', color: 0x5b2a52, len: 0.92, pattern: 'border' }, segmented_shoulders: { c: 'aurelia', base: 'none', metal: 'steel', shoulder: 'segments' },
  knight_mantle: { c: 'brevand', base: 'wool', dyed: true, len: 0.92, pattern: 'halves' }, steel_spaulders: { c: 'brevand', base: 'none', metal: 'bright', shoulder: 'round' }, silk_cape: { c: 'qazari', base: 'wool', dyed: true, len: 0.8, pattern: 'stripes' }, lamellar_shoulders: { c: 'qazari', base: 'none', metal: 'brass', shoulder: 'lamellar' },
  pelt_mantle: { c: 'gaeloc', base: 'fur', color: 0x7a6248, len: 0.5 }, brooch_cloak: { c: 'gaeloc', base: 'wool', color: 0x4e6a48, len: 0.85, pattern: 'plaid' }, mail_bishop: { c: 'volgrad', base: 'mail', metal: 'dark' }, white_fox: { c: 'volgrad', base: 'fur', color: 0xc9c2b4, len: 0.88 },
  wind_cape: { c: 'khorgan', base: 'wool', dyed: true, len: 0.66, pattern: 'border' }, horn_shoulders: { c: 'khorgan', base: 'none', color: 0x8f8060, shoulder: 'horn' }, wool_sea_cape: { c: 'skarheim', base: 'wool', color: 0x46525c, len: 0.84, pattern: 'border' }, bear_mantle: { c: 'skarheim', base: 'fur', color: 0x3e2e22, len: 0.8 },
  // Lines each realm makes for itself
  sagum: { c: 'aurelia', base: 'wool', color: 0x7a4a34, len: 0.62, pattern: 'border' }, burnous: { c: 'qazari', base: 'wool', color: 0xcdbb98, len: 0.94, pattern: 'border' }, antler_shoulders: { c: 'gaeloc', base: 'fur', color: 0x5f4a34, len: 0.42, shoulder: 'horn' },
};
export interface HandForm { c: Culture; base: 'bare' | 'wraps' | 'leather' | 'plate'; metal?: Metal; color?: number; add?: 'fur' | 'splints' | 'lamellar' | 'mail' | 'laces' }
export const HAND_FORMS: Record<string, HandForm> = {
  wraps: { c: '', base: 'wraps' }, gloves: { c: '', base: 'leather' }, gauntlets: { c: '', base: 'plate' }, mail_mittens: { c: 'brevand', base: 'plate', add: 'mail' }, plate_gauntlets: { c: 'brevand', base: 'plate', metal: 'bright' }, splint_bracers: { c: 'aurelia', base: 'leather', metal: 'bronze', add: 'splints' },
  lamellar_bracers: { c: 'khorgan', base: 'leather', metal: 'dark', color: 0x5c2c20, add: 'lamellar' }, bronze_vambraces: { c: 'qazari', base: 'plate', metal: 'brass' }, archer_bracers: { c: 'gaeloc', base: 'leather', color: 0x7a5432, add: 'laces' }, fur_gauntlets: { c: 'volgrad', base: 'leather', color: 0x4a3828, add: 'fur' }, ringed_gloves: { c: 'skarheim', base: 'leather', metal: 'steel', add: 'mail' },
  // Lines each realm makes for itself
  manica: { c: 'aurelia', base: 'plate', metal: 'bronze', add: 'splints' }, padded_mittens: { c: 'brevand', base: 'leather', color: 0xb5a684, add: 'laces' }, bazuband: { c: 'qazari', base: 'leather', metal: 'brass', color: 0x6a4a30, add: 'lamellar' }, bound_bracers: { c: 'gaeloc', base: 'leather', metal: 'bronze', color: 0x5f4027, add: 'splints' },
  mail_backed: { c: 'volgrad', base: 'leather', metal: 'dark', color: 0x4a3828, add: 'mail' }, walrus_gloves: { c: 'skarheim', base: 'leather', color: 0x6a5f54, add: 'fur' },
};
export interface LegForm { c: Culture; base: 'bare' | 'shoes' | 'boots' | 'greaves'; metal?: Metal; color?: number; add?: 'curl' | 'laces' | 'fur' | 'splints' | 'wool' | 'lamellar' | 'mail' }
export const LEG_FORMS: Record<string, LegForm> = {
  shoes: { c: '', base: 'shoes' }, worn_boots: { c: '', base: 'boots', color: 0x54443a }, riding_boots: { c: '', base: 'boots' }, greaves: { c: '', base: 'greaves' }, caligae: { c: 'aurelia', base: 'shoes', color: 0x7a5236, add: 'laces' }, bronze_greaves: { c: 'aurelia', base: 'greaves', metal: 'bronze' }, chausses: { c: 'brevand', base: 'greaves', add: 'mail' }, plate_greaves: { c: 'brevand', base: 'greaves', metal: 'bright' },
  slippers: { c: 'qazari', base: 'shoes', color: 0x6e4230, add: 'curl' }, lamellar_boots: { c: 'qazari', base: 'boots', metal: 'brass', color: 0x6a4a30, add: 'lamellar' }, wool_leggings: { c: 'gaeloc', base: 'shoes', color: 0x5f5238, add: 'wool' }, laced_boots: { c: 'gaeloc', base: 'boots', color: 0x6d4c30, metal: 'bronze', add: 'laces' }, felt_boots: { c: 'volgrad', base: 'boots', color: 0x7a7064 }, splinted_boots: { c: 'volgrad', base: 'boots', metal: 'dark', add: 'splints' },
  steppe_boots: { c: 'khorgan', base: 'boots', color: 0x4a3024, add: 'curl' }, sealskin_boots: { c: 'skarheim', base: 'boots', color: 0x4e5358, add: 'fur' }, mail_boots: { c: 'skarheim', base: 'boots', metal: 'steel', add: 'mail' },
  // Lines each realm makes for itself
  marching_boots: { c: 'aurelia', base: 'boots', color: 0x7a5236, metal: 'bronze', add: 'laces' }, quilted_hose: { c: 'brevand', base: 'shoes', color: 0xb5a684, add: 'wool' }, splint_greaves: { c: 'brevand', base: 'boots', metal: 'steel', color: 0x4a3526, add: 'splints' }, sandals: { c: 'qazari', base: 'shoes', color: 0x9a7448, add: 'laces' }, mail_topped: { c: 'qazari', base: 'boots', metal: 'bright', color: 0x6e4230, add: 'mail' },
  hide_boots: { c: 'gaeloc', base: 'boots', color: 0x7a5f42, add: 'fur' }, bast_shoes: { c: 'volgrad', base: 'shoes', color: 0xb8a070, add: 'laces' }, scale_greaves: { c: 'volgrad', base: 'boots', metal: 'steel', color: 0x4a3828, add: 'lamellar' }, lamellar_riding: { c: 'khorgan', base: 'boots', metal: 'dark', color: 0x5c2c20, add: 'lamellar' }, leg_bindings: { c: 'skarheim', base: 'shoes', color: 0x5a6a74, add: 'wool' },
};

export interface MountForm {
  c: Culture; coat: number; bulk: number; size: number; legs?: number; neck?: number; mane?: 'fall' | 'roach' | 'long' | 'none'; tail?: 'high' | 'full'; head?: 'dish' | 'straight' | 'roman';
  ears?: 'mule'; camel?: 'riding' | 'war' | 'pack'; humps?: 2; feather?: boolean; blaze?: boolean; socks?: number; dapple?: boolean; pack?: boolean; hair?: number;
}
export const MOUNT_FORMS: Record<string, MountForm> = {
  mule: { c: '', coat: 0x6b6056, bulk: 0.9, size: 0.95, ears: 'mule', mane: 'roach', pack: true }, pack_mule: { c: '', coat: 0x57483c, bulk: 0.92, size: 0.94, ears: 'mule', mane: 'roach', pack: true }, sumpter: { c: '', coat: 0x7a5a3a, bulk: 1.08, size: 0.98, pack: true, feather: true }, rouncy: { c: '', coat: 0x7a5232, bulk: 1, size: 1 },
  courier: { c: 'aurelia', coat: 0x8a4e2a, bulk: 0.95, size: 1.01, socks: 2, blaze: true }, clibanarius: { c: 'aurelia', coat: 0xb8b0a2, bulk: 1.08, size: 1.03, head: 'roman', mane: 'roach', hair: 0x8a8478 }, destrier: { c: 'brevand', coat: 0x241f1d, bulk: 1.14, size: 1.05, neck: 0.03, feather: true, mane: 'long' }, courser: { c: 'brevand', coat: 0x5a3420, bulk: 1, size: 1.03, socks: 4, blaze: true },
  desert_barb: { c: 'qazari', coat: 0x8a6f52, bulk: 0.88, size: 0.98, legs: 0.9, neck: 0.05, head: 'dish', tail: 'high' }, sand_runner: { c: 'qazari', coat: 0xd2c8b6, bulk: 0.88, size: 1, legs: 0.88, neck: 0.06, head: 'dish', tail: 'high', hair: 0xb5aa96 },
  dromedary: { c: 'qazari', coat: 0xb48a56, bulk: 0.95, size: 1.06, camel: 'war' }, riding_camel: { c: 'qazari', coat: 0xc7a878, bulk: 0.86, size: 1.05, camel: 'riding' }, pack_camel: { c: 'qazari', coat: 0x8f6b42, bulk: 1.04, size: 1.02, camel: 'pack', pack: true },
  hill_pony: { c: 'gaeloc', coat: 0x4e3a2a, bulk: 1, size: 0.9, mane: 'long', feather: true }, moor_horse: { c: 'gaeloc', coat: 0x6f675c, bulk: 1.04, size: 0.97, mane: 'long', dapple: true }, taiga_horse: { c: 'volgrad', coat: 0x5c4630, bulk: 1.06, size: 0.96, mane: 'long', feather: true }, druzhina: { c: 'volgrad', coat: 0x33261e, bulk: 1.1, size: 1.02, neck: 0.02, socks: 2, blaze: true },
  steppe: { c: 'khorgan', coat: 0xb08a58, bulk: 0.96, size: 0.93, mane: 'roach' }, wind_horse: { c: 'khorgan', coat: 0x8a5a30, bulk: 0.98, size: 0.96, mane: 'roach', socks: 4 }, sky_stallion: { c: 'khorgan', coat: 0x9aa0a4, bulk: 1, size: 0.99, neck: 0.04, dapple: true, tail: 'high' }, fjord: { c: 'skarheim', coat: 0xc2a678, bulk: 1.08, size: 0.93, mane: 'roach', hair: 0x2a2018, feather: true }, jarl_grey: { c: 'skarheim', coat: 0x8b8f92, bulk: 1.1, size: 1, dapple: true, mane: 'long', hair: 0xcfc8bc },
  // Lines each realm makes for itself
  palatine_white: { c: 'aurelia', coat: 0xddd6c8, bulk: 1, size: 1.03, neck: 0.04, tail: 'full', mane: 'long', hair: 0xe6dfd0 }, supply_mule: { c: 'aurelia', coat: 0x6e4a32, bulk: 0.95, size: 0.97, ears: 'mule', mane: 'roach', pack: true, socks: 2 }, palfrey: { c: 'brevand', coat: 0x6b2f1c, bulk: 1.02, size: 1.03, neck: 0.04, mane: 'long', tail: 'full', socks: 4, blaze: true, hair: 0xb8955c }, cart_horse: { c: 'brevand', coat: 0x4a3426, bulk: 1.18, size: 1.01, feather: true, blaze: true, pack: true },
  mist_mare: { c: 'gaeloc', coat: 0xa9aba8, bulk: 0.98, size: 0.99, neck: 0.03, dapple: true, mane: 'long', tail: 'full', hair: 0xd8d4ca, feather: true }, peat_pony: { c: 'gaeloc', coat: 0x33271f, bulk: 1.08, size: 0.88, mane: 'long', feather: true, pack: true }, frost_stallion: { c: 'volgrad', coat: 0xd3d4d2, bulk: 1.08, size: 1.03, neck: 0.03, mane: 'long', tail: 'full', feather: true, hair: 0x9a9c9e }, sledge_horse: { c: 'volgrad', coat: 0x7a6248, bulk: 1.16, size: 0.96, mane: 'roach', feather: true, pack: true },
  shaggy_camel: { c: 'khorgan', coat: 0x5f4630, bulk: 1.12, size: 0.98, camel: 'pack', humps: 2, pack: true, hair: 0x2e2018 }, storm_mane: { c: 'skarheim', coat: 0x3a3d42, bulk: 1.08, size: 1, neck: 0.03, mane: 'long', tail: 'full', feather: true, hair: 0xc8c4ba }, turf_pony: { c: 'skarheim', coat: 0x9a7a50, bulk: 1.1, size: 0.88, mane: 'roach', feather: true, pack: true, hair: 0x4a3828 },
};
export interface BardForm { c: Culture; cover: 'saddle' | 'blanket' | 'trapper' | 'lames' | 'mail' | 'scale' | 'hide' | 'straps'; metal?: Metal; color?: number; pattern?: 'plain' | 'stripes' | 'quarters' | 'border'; tassels?: boolean; chanfron?: Metal; fur?: boolean }
export const BARD_FORMS: Record<string, BardForm> = {
  leather_tack: { c: '', cover: 'saddle' }, blanket: { c: '', cover: 'blanket', color: 0x7a5a3a, pattern: 'border' }, mail: { c: '', cover: 'mail', chanfron: 'steel' }, segmented: { c: 'aurelia', cover: 'lames', metal: 'bronze', chanfron: 'bronze', pattern: 'border' }, caparison: { c: 'brevand', cover: 'trapper', pattern: 'quarters' }, mail_barding: { c: 'brevand', cover: 'mail', chanfron: 'bright', pattern: 'border' },
  tasselled: { c: 'qazari', cover: 'scale', metal: 'brass', pattern: 'stripes', tassels: true, chanfron: 'brass' }, scale_barding: { c: 'volgrad', cover: 'scale', metal: 'dark', chanfron: 'dark', fur: true }, hide: { c: 'gaeloc', cover: 'hide', color: 0x6a4a30, fur: true }, steppe_lamellar: { c: 'khorgan', cover: 'lames', color: 0x7a2018, metal: 'dark', chanfron: 'dark', tassels: true }, northern: { c: 'skarheim', cover: 'straps', color: 0x4a3526, metal: 'steel', fur: true },
  // Lines each realm makes for itself
  silk_trapper: { c: 'qazari', cover: 'trapper', pattern: 'stripes', tassels: true }, knotwork: { c: 'gaeloc', cover: 'scale', metal: 'bronze', chanfron: 'bronze', fur: true, pattern: 'border' }, horse_rug: { c: 'volgrad', cover: 'blanket', color: 0x6b7f92, pattern: 'stripes', fur: true }, ring_barding: { c: 'skarheim', cover: 'mail', metal: 'dark', chanfron: 'steel', fur: true },
};

/** Family of an item: what is left of its id once people, tier and copy are taken off. */
export const familyOf = (it: Pick<ItemDef, 'id'>): string => it.id.replace(/_t\d[a-c]?$/, '').replace(/^(arm|head|body|cape|hands|legs|harness|shield|mount)_(sol|aur|bre|qaz|gae|vol|kho|ska)_/, '');

/** Families whose shape goes by another name than their own. */
const ALIAS: Record<string, string> = {
  shire_spear: 'footman_spear', light_lance: 'squire_lance', splitting_axe: 'woodcutter_axe', selfbow: 'hunter_selfbow', hide_adarga: 'adarga', oval_war_board: 'war_board', leather_war_cap: 'war_cap', banded_manica: 'manica', bronze_bound_bracers: 'bound_bracers', mail_backed_gauntlets: 'mail_backed', walrus_hide_gloves: 'walrus_gloves', mail_topped_boots: 'mail_topped', lamellar_riding_boots: 'lamellar_riding', wool_leg_bindings: 'leg_bindings',
  golden_palfrey: 'palfrey', white_parade_horse: 'palatine_white', racing_camel: 'riding_camel', snow_stallion: 'frost_stallion', rampart_bow: 'cohort_bow', shaggy_pack_camel: 'shaggy_camel', storm_mane_stallion: 'storm_mane', knotwork_barding: 'knotwork', felt_horse_rug: 'horse_rug', ring_mail_barding: 'ring_barding',
  sword_rusty: 'shortsword', sword_militia: 'shortsword', sword_noble: 'noble_sword', spathion_plain: 'spathion', spathion_fine: 'spathion', sword_twin_sun: 'twin_sun', scimitar_qazari: 'scimitar', broadsword_brevand: 'broadsword', falx_gaeloc: 'falx', dagger_imperial: 'imperial_dagger',
  club_oak: 'club', mace_flanged: 'flanged', mace_steel: 'flanged', axe_hatchet: 'hatchet', axe_skarheim: 'bearded_axe', axe_great: 'great_axe', bardiche_volgrad: 'bardiche', maul_2h: 'war_hammer', spear_ash: 'spear', spear_war: 'war_spear', menavlion_solmar: 'menavlion', glaive_steppe: 'steppe_glaive',
  lance_militia: 'lance', lance_chivalric: 'banner_lance', contus_lance: 'contus', horseman_s_lance: 'horseman_lance', bow_hunting: 'hunting_bow', bow_yew: 'yew_longbow', bow_steppe: 'steppe_bow', steppe_horse_bow: 'steppe_bow', composite_desert_bow: 'desert_bow', crossbow_light: 'light_crossbow', crossbow_arbalest: 'heavy_arbalest',
  sling_leather: 'sling', war_sling: 'sling', javelin_plain: 'javelin', javelin_qazari: 'jarid', crag_javelins: 'crag_javelin', taiga_javelins: 'taiga_javelin', throwing_axe_north: 'throwing_axe', skegg_throwing_axes: 'throwing_axe', throwing_knives: 'throwing_knife', stones_pouch: 'stones', stone_bag: 'stones',
  shield_plank: 'plank', plank_shield: 'plank', shield_heater: 'plain_heater', shield_raven: 'raven', linden_round: 'linden', shield_kite: 'tall_kite', tall_kite_shield: 'tall_kite', oval_scutum: 'scutum', round_parma: 'parma', heater_shield: 'heater', cane_shield: 'cane', hide_targe: 'targe',
  head_cap: 'wool_cap', helm_padded: 'padded_coif', helm_nasal: 'nasal', helm_spangen: 'spangen', helm_turban: 'turban_helm', helm_aurelia_plume: 'imperial_plume', cheek_guard_helm: 'cheek_guard', helm_great: 'great_helm', sugarloaf_helm: 'sugarloaf', nasal_helm: 'brevand_nasal', bronze_cap_helm: 'bronze_cap', rimmed_leather_cap: 'leather_cap', horsetail_helm: 'horsetail', steppe_conical_helm: 'steppe_conical', lacquered_helm: 'lacquered', neck_guard_helm: 'neck_guard', rider_s_hood: 'rider_hood', spectacle_helm: 'spectacle', brass_browed_helm: 'brass_browed', mail_curtain_helm: 'mail_curtain', boar_crest_helm: 'boar_crest',
  body_tunic: 'tunic', body_padded: 'padded', body_brigandine: 'brigandine', body_hauberk: 'hauberk', body_plate: 'plate', leather_jerkin: 'jerkin', body_lamellar: 'imperial_lamellar', segmented_cuirass: 'segmented', lamellar_coat: 'imperial_lamellar', forum_toga: 'toga', muscled_breastplate: 'muscled', studded_subarmalis: 'subarmalis', eagle_scale_coat: 'eagle_scale', village_smock: 'smock', surcoat_hauberk: 'surcoat', tabarded_mail: 'tabard', breast_and_pauldrons: 'breastplate',
  silk_caftan: 'caftan', mirror_armour: 'mirror', camel_hide_coat: 'camel_coat', tooled_leather_cuirass: 'tooled_cuirass', short_scale_shirt: 'scale_shirt', tartan_wrap: 'tartan', stag_hide_vest: 'stag_vest', bronze_studded_coat: 'bronze_studs', knee_length_hauberk: 'knee_hauberk', fur_lined_coat: 'fur_coat', deel_robe: 'deel', riveted_steppe_coat: 'steppe_coat', herder_s_coat: 'herder_coat', rider_s_mail: 'rider_mail', cross_strapped_mail: 'cross_straps', wool_kirtle: 'kirtle', seal_leather_coat: 'seal_coat',
  cape_wool: 'wool_cloak', cape_mail_mantle: 'mail_mantle', cape_gold_pauldron: 'gold_pauldrons', purple_paludament: 'paludament', knight_s_mantle: 'knight_mantle', silk_shoulder_cape: 'silk_cape', white_fox_cape: 'white_fox', horn_shoulder_plates: 'horn_shoulders', waterproof_wool_cape: 'wool_sea_cape',
  hands_wraps: 'wraps', hand_wraps: 'wraps', hands_leather: 'gloves', leather_gloves: 'gloves', hands_gauntlets: 'gauntlets', archer_s_bracers: 'archer_bracers', legs_shoes: 'shoes', legs_boots: 'riding_boots', legs_greaves: 'greaves', hobnailed_caligae: 'caligae', mail_chausses: 'chausses', curled_slippers: 'slippers', bound_wool_leggings: 'wool_leggings', bronze_laced_boots: 'laced_boots', mail_hung_boots: 'mail_boots',
  mount_mule: 'mule', mount_rouncy: 'rouncy', mount_steppe: 'steppe', mount_destrier: 'destrier', sumpter_horse: 'sumpter', clibanarius_charger: 'clibanarius', steppe_pony: 'steppe', druzhina_charger: 'druzhina', fjord_horse: 'fjord', jarl_s_grey: 'jarl_grey',
  harness_leather: 'leather_tack', harness_mail: 'mail', saddle_blanket: 'blanket', segmented_barding: 'segmented', heraldic_caparison: 'caparison', tasselled_barding: 'tasselled', hide_barding: 'hide', steppe_lamellar_barding: 'steppe_lamellar', northern_harness: 'northern',
};
/** Named bodies whose family name is taken by another piece. */
const BODY_ALIAS: Record<string, string> = { brigandine: 'brevand_brigandine' };

const TABLES = { weapon: WEAPON_FORMS, shield: SHIELD_FORMS, head: HELM_FORMS, body: BODY_FORMS, cape: CAPE_FORMS, hands: HAND_FORMS, legs: LEG_FORMS, mount: MOUNT_FORMS, harness: BARD_FORMS } as const;
export type FormKind = keyof typeof TABLES;
export const FORM_KINDS = Object.keys(TABLES) as FormKind[];

/** Finish by tier: 0 worn iron and bare wood, 1 sound work, 2 gilded and set with stones. */
export type Grade = 0 | 1 | 2;
export const gradeOf = (tier: number): Grade => (tier <= 2 ? 0 : tier <= 4 ? 1 : 2);

/** Shape of an item, or null for goods that are not worn, wielded or ridden. */
export function formId(it: Pick<ItemDef, 'id' | 'category'>): string | null {
  const table = TABLES[it.category as FormKind] as Record<string, unknown> | undefined;
  if (!table) return null;
  const fam = familyOf(it);
  const id = it.category === 'body' && !it.id.startsWith('body_brig') && BODY_ALIAS[fam] ? BODY_ALIAS[fam] : ALIAS[fam] ?? fam;
  return table[id] ? id : null;
}
/** What travels to the mesh and picture builders: shape and finish, e.g. `saif.2`. */
export const formKey = (it: Pick<ItemDef, 'id' | 'category' | 'tier'>): string | undefined => { const id = formId(it); return id ? `${id}.${gradeOf(it.tier)}` : undefined; };
export function readForm<T>(table: Record<string, T>, key: string | undefined): { id: string; form: T; grade: Grade } | null {
  if (!key) return null;
  const [id, g] = key.split('.');
  const form = table[id];
  return form ? { id, form, grade: Number(g ?? 1) as Grade } : null;
}

/** How a helmet sits decides what hair shows, so the piece itself has the last word. */
export const helmStyle = (key: string | undefined, or: TroopDef['helmetStyle']): TroopDef['helmetStyle'] => readForm(HELM_FORMS, key)?.form.style ?? or;

const PARTS = ['tip', 'guard', 'pommel', 'head', 'point', 'deco', 'face', 'curtain', 'top', 'pattern', 'boss', 'rim', 'bands', 'cover', 'shoulder', 'camel', 'mane', 'hem'] as const;
/** The schema's own record of an item's looks, read from the same tables the meshes are built from. */
export function visualOf(it: ItemDef): VisualSpec | undefined {
  const id = formId(it);
  if (!id) {
    const kind = it.ammoFor ?? it.bannerEffect;
    return kind ? { base: `${it.category}.${kind}`, material: `${it.category === 'banner' ? 'cloth' : 'iron'}.${gradeOf(it.tier)}`, parts: [], palette: it.culture ?? 'neutral' } : undefined;
  }
  const f = TABLES[it.category as FormKind][id as never] as Record<string, unknown> & { c: Culture };
  const add = (f.add === undefined ? [] : Array.isArray(f.add) ? f.add : [f.add]) as string[];
  const metal = (f.fit ?? f.metal ?? it.armorMaterial ?? (it.category === 'mount' ? 'coat' : 'steel')) as string;
  return { base: `${it.category}.${id}`, material: `${metal}.${gradeOf(it.tier)}`, parts: [...PARTS.flatMap((k) => (typeof f[k] === 'string' ? [`${k}.${f[k] as string}`] : [])), ...(f.wrap ? ['wrap'] : []), ...(f.tassels ? ['tassels'] : []), ...add], palette: f.c || 'neutral' };
}
