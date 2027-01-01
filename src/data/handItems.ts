/** The first, hand-made pieces. The generated catalogue counts them towards its totals. */
import type { ArmorMaterial, CultureId, DamageType, ItemCategory, ItemDef, ItemQuality, WeaponKind } from './types';

type Bi = readonly [en: string, id: string];
/** English and Indonesian names, merged into the translation table. */
export const HAND_NAMES: Record<string, Bi> = {};
export const HAND_ITEMS: Record<string, ItemDef> = {};

function add(id: string, en: string, ind: string, category: ItemCategory, tier: number, quality: ItemQuality, weight: number, value: number, rest: Partial<ItemDef> = {}): void {
  HAND_ITEMS[id] = { id, name: en, category, tier, quality, weight, value, ...rest };
  HAND_NAMES[id] = [en, ind];
}
const arm = (id: string, en: string, ind: string, kind: WeaponKind, type: DamageType, damage: number, reach: number, speed: number, weight: number, value: number, tier: number, quality: ItemQuality, rest: Partial<ItemDef> = {}): void =>
  add(id, en, ind, 'weapon', tier, quality, weight, value, { weaponKind: kind, damageType: type, damage, reach, speed, handling: Math.round(speed * 0.98), ...rest });
const wear = (id: string, en: string, ind: string, category: ItemCategory, armor: number, armorMaterial: ArmorMaterial, weight: number, value: number, tier: number, quality: ItemQuality, rest: Partial<ItemDef> = {}): void =>
  add(id, en, ind, category, tier, quality, weight, value, { armor, armorMaterial, ...rest });
const c = (culture: CultureId): Partial<ItemDef> => ({ culture });

// Damage follows the same tier ladder as soldiers' arms: 22 / 28 / 36 / 46 / 58 / 72 before handling.
// ---- Swords
arm('sword_rusty', 'Rusty Shortsword', 'Pedang Pendek Berkarat', 'sword_1h', 'cut', 20, 78, 92, 1.3, 55, 1, 'rusty');
arm('sword_militia', 'Militia Sword', 'Pedang Milisi', 'sword_1h', 'cut', 27, 90, 92, 1.4, 170, 2, 'plain');
arm('spathion_plain', 'Valtaran Spathion', 'Spathion Valtara', 'sword_1h', 'cut', 36, 96, 95, 1.4, 620, 3, 'plain', { ...c('aurelia'), civilianAllowed: true });
arm('scimitar_qazari', 'Sahrani Scimitar', 'Skimitar Sahrani', 'sword_1h', 'cut', 38, 95, 98, 1.25, 760, 3, 'fine', { ...c('qazari'), civilianAllowed: true });
arm('spathion_fine', 'Fine Arsantara Spathion', 'Spathion Arsantara Halus', 'sword_1h', 'cut', 47, 100, 97, 1.35, 1950, 4, 'fine', { ...c('aurelia'), civilianAllowed: true });
arm('broadsword_brevand', 'Aurelmont Bastard Sword', 'Pedang Bastard Aurelmont', 'sword_bastard', 'cut', 50, 112, 88, 1.9, 2100, 4, 'fine', { ...c('brevand'), toggleableBastard: true });
arm('sword_noble', 'Sunsteel Noble Sword', 'Pedang Bangsawan Baja Surya', 'sword_1h', 'cut', 59, 102, 98, 1.3, 5400, 5, 'lordly');
arm('sword_twin_sun', 'Twin-Sun Blade', 'Bilah Surya Kembar', 'sword_1h', 'cut', 73, 104, 100, 1.3, 14500, 6, 'legendary', c('aurelia'));
arm('falx_gaeloc', 'Highland Falx', 'Falx Dataran Tinggi', 'sword_2h', 'cut', 78, 128, 80, 2.3, 5900, 5, 'lordly', { ...c('gaeloc'), twoHandedOnly: true, bonusVsShield: 1.25 });
arm('dagger_imperial', 'Imperial Dagger', 'Belati Kekaisaran', 'dagger', 'pierce', 16, 54, 108, 0.45, 60, 1, 'plain', { civilianAllowed: true });
// ---- Axes and maces
arm('club_oak', 'Oak Cudgel', 'Pentungan Kayu Ek', 'mace_1h', 'blunt', 17, 74, 94, 1.4, 20, 1, 'rusty', { nonLethal: true });
arm('axe_hatchet', 'Woodsman Hatchet', 'Kapak Penebang', 'axe_1h', 'cut', 22, 66, 90, 1.2, 48, 1, 'rusty', { bonusVsShield: 1.35 });
arm('axe_skarheim', 'Bearded Raven Axe', 'Kapak Janggut Gagak', 'axe_1h', 'cut', 39, 82, 89, 1.65, 690, 3, 'fine', { ...c('skarheim'), bonusVsShield: 1.5 });
arm('axe_great', 'Timber Great Axe', 'Kapak Besar Penebang', 'axe_2h', 'cut', 46, 118, 76, 2.7, 540, 3, 'plain', { twoHandedOnly: true, bonusVsShield: 1.5 });
arm('bardiche_volgrad', 'Jernhand Great Bardiche', 'Bardiche Agung Jernhand', 'axe_2h', 'cut', 80, 136, 76, 2.8, 6100, 5, 'lordly', { ...c('volgrad'), twoHandedOnly: true, bonusVsShield: 1.6 });
arm('mace_flanged', 'Flanged Mace', 'Gada Bersirip', 'mace_1h', 'blunt', 30, 76, 92, 1.5, 560, 3, 'plain', { nonLethal: true });
arm('mace_steel', 'Steel War Mace', 'Gada Perang Baja', 'mace_1h', 'blunt', 44, 80, 92, 1.7, 3900, 5, 'fine', { nonLethal: true });
arm('maul_2h', 'Oak War-Maul', 'Palu Perang Ek', 'mace_2h', 'blunt', 52, 104, 70, 3.1, 1300, 4, 'plain', { twoHandedOnly: true, nonLethal: true });
// ---- Polearms
arm('spear_ash', 'Ash Spear', 'Tombak Kayu Abu', 'spear', 'pierce', 22, 162, 86, 1.8, 65, 1, 'plain');
arm('spear_war', 'Broadleaf War Spear', 'Tombak Perang Daun Lebar', 'spear', 'pierce', 34, 170, 88, 1.9, 520, 3, 'plain');
arm('menavlion_solmar', 'Menavlion of Arsantara', 'Menavlion Arsantara', 'polearm_2h', 'cut', 61, 178, 78, 2.4, 2300, 4, 'fine', { ...c('aurelia'), twoHandedOnly: true });
arm('glaive_steppe', 'Horizon Glaive', 'Glaive Cakrawala', 'polearm_2h', 'cut', 74, 186, 80, 2.3, 5600, 5, 'lordly', { ...c('khorgan'), twoHandedOnly: true });
arm('lance_militia', 'Militia Lance', 'Tombak Kavaleri Milisi', 'lance', 'pierce', 28, 220, 74, 2.4, 240, 2, 'plain');
arm('lance_chivalric', 'Aurelmont Couching Lance', 'Tombak Dekap Aurelmont', 'lance', 'pierce', 48, 240, 74, 2.6, 2050, 4, 'fine', c('brevand'));
// ---- Missiles
arm('bow_hunting', 'Hunting Bow', 'Busur Berburu', 'bow', 'pierce', 20, 100, 88, 0.8, 90, 1, 'plain', { ammo: 18 });
arm('bow_yew', 'Brennoc Yew Longbow', 'Busur Panjang Yew Brennoc', 'bow', 'pierce', 44, 100, 84, 1.1, 2400, 4, 'fine', { ...c('gaeloc'), ammo: 24 });
arm('bow_steppe', 'Orghun Composite Bow', 'Busur Komposit Orghun', 'bow', 'pierce', 50, 100, 94, 0.9, 5200, 5, 'lordly', { ...c('khorgan'), ammo: 28 });
arm('crossbow_light', 'Light Crossbow', 'Busur Silang Ringan', 'crossbow', 'pierce', 30, 100, 62, 2.2, 260, 2, 'plain', { ammo: 14 });
arm('crossbow_arbalest', 'Steel Arbalest', 'Arbalest Baja', 'crossbow', 'pierce', 60, 100, 56, 2.8, 2700, 4, 'fine', { ...c('brevand'), ammo: 18 });
arm('sling_leather', 'Shepherd Sling', 'Umban Gembala', 'sling', 'blunt', 14, 80, 92, 0.3, 18, 1, 'rusty', { ammo: 24, nonLethal: true });
arm('javelin_plain', 'Hunting Javelins', 'Lembing Berburu', 'javelin', 'pierce', 26, 90, 88, 1.5, 75, 1, 'plain', { ammo: 3, bonusVsShield: 1.2 });
arm('javelin_qazari', 'Sahrani Javelins', 'Lembing Sahrani', 'javelin', 'pierce', 45, 90, 88, 1.8, 720, 3, 'fine', { ...c('qazari'), ammo: 5, bonusVsShield: 1.35 });
arm('throwing_axe_north', 'Fjord Throwing Axes', 'Kapak Lempar Fjord', 'throwing_axe', 'cut', 41, 75, 92, 1.5, 590, 3, 'plain', { ...c('skarheim'), ammo: 4, bonusVsShield: 1.5 });
arm('throwing_knife', 'Throwing Knives', 'Pisau Lempar', 'throwing_knife', 'pierce', 20, 60, 104, 0.7, 130, 2, 'plain', { ammo: 8, civilianAllowed: true });
arm('stones_pouch', 'River Stones', 'Batu Sungai', 'stones', 'blunt', 9, 45, 96, 1, 6, 1, 'rusty', { ammo: 15, nonLethal: true, civilianAllowed: true });
// ---- Shields
const shield = (id: string, en: string, ind: string, shieldHp: number, speed: number, weight: number, value: number, tier: number, quality: ItemQuality, rest: Partial<ItemDef> = {}): void =>
  add(id, en, ind, 'shield', tier, quality, weight, value, { weaponKind: 'shield', shieldHp, handling: speed, speed, ...rest });
shield('shield_plank', 'Cracked Plank Shield', 'Perisai Papan Retak', 40, 90, 2.4, 30, 1, 'rusty');
shield('shield_heater', 'Bronze-Rimmed Shield', 'Perisai Tepi Perunggu', 115, 90, 2.6, 520, 3, 'fine');
shield('shield_raven', 'Raven Round Shield', 'Perisai Bundar Gagak', 155, 92, 2.4, 1500, 4, 'lordly', c('skarheim'));
shield('shield_kite', 'Jernhand Kite Shield', 'Perisai Layang Jernhand', 195, 80, 3.5, 3100, 5, 'fine', c('volgrad'));
// ---- Head
wear('head_cap', 'Wool Cap', 'Topi Wol', 'head', 2, 'cloth', 0.2, 14, 1, 'plain', { civilianAllowed: true });
wear('helm_padded', 'Padded Coif', 'Penutup Kepala Berlapis', 'head', 8, 'cloth', 0.6, 90, 2, 'plain');
wear('helm_nasal', 'Iron Nasal Helm', 'Helm Hidung Besi', 'head', 18, 'mail', 1.8, 460, 3, 'plain');
wear('helm_turban', 'Gilded Mail Turban', 'Sorban Rantai Emas', 'head', 28, 'mail', 1.7, 1350, 4, 'fine', c('qazari'));
wear('helm_spangen', 'Riveted Spangenhelm', 'Spangenhelm Berpaku', 'head', 31, 'scale', 2.1, 1500, 4, 'fine');
wear('helm_aurelia_plume', 'Imperial Plumed Helm', 'Helm Berjambul Kekaisaran', 'head', 43, 'plate', 2.4, 4700, 5, 'lordly', c('aurelia'));
wear('helm_great', 'Aurelmont Great Helm', 'Helm Agung Aurelmont', 'head', 52, 'plate', 3, 10500, 6, 'legendary', c('brevand'));
// ---- Shoulders
wear('cape_wool', 'Weathered Cloak', 'Jubah Usang', 'cape', 1, 'cloth', 0.9, 20, 1, 'plain', { civilianAllowed: true });
wear('cape_mail_mantle', 'Mail Mantle', 'Mantel Rantai', 'cape', 14, 'mail', 2.4, 860, 4, 'fine');
wear('cape_gold_pauldron', 'Brass Pauldrons', 'Pelindung Bahu Kuningan', 'cape', 24, 'lamellar', 2.8, 3400, 5, 'lordly', c('aurelia'));
// ---- Body
wear('body_tunic', 'Linen Tunic', 'Tunik Linen', 'body', 7, 'cloth', 1.4, 22, 1, 'plain', { civilianAllowed: true });
wear('body_padded', 'Padded Gambeson', 'Gambeson Berlapis', 'body', 16, 'cloth', 3.2, 210, 2, 'plain');
wear('body_brigandine', 'Riveted Brigandine', 'Brigandin Berpaku', 'body', 32, 'leather', 5.5, 920, 3, 'plain');
wear('body_hauberk', 'Arsantara Mail Hauberk', 'Hauberk Rantai Arsantara', 'body', 48, 'mail', 8.2, 2600, 4, 'fine');
wear('body_lamellar', 'Imperial Lamellar', 'Lamelar Kekaisaran', 'body', 66, 'lamellar', 9.8, 7200, 5, 'lordly', c('aurelia'));
wear('body_plate', 'Sovereign Plate', 'Zirah Pelat Penguasa', 'body', 78, 'plate', 12.2, 16000, 6, 'legendary');
// ---- Hands and legs
wear('hands_wraps', 'Linen Hand Wraps', 'Balutan Tangan Linen', 'hands', 1, 'cloth', 0.1, 8, 1, 'plain', { civilianAllowed: true });
wear('hands_leather', 'Riding Gloves', 'Sarung Tangan Berkuda', 'hands', 5, 'leather', 0.4, 95, 2, 'plain', { civilianAllowed: true });
wear('hands_gauntlets', 'Steel Gauntlets', 'Sarung Tangan Baja', 'hands', 20, 'plate', 1.2, 1700, 4, 'fine');
wear('legs_shoes', 'Worn Shoes', 'Sepatu Usang', 'legs', 3, 'leather', 0.6, 14, 1, 'plain', { civilianAllowed: true });
wear('legs_boots', 'Leather Boots', 'Sepatu Bot Kulit', 'legs', 8, 'leather', 1.2, 150, 2, 'plain', { civilianAllowed: true });
wear('legs_greaves', 'Mail Greaves', 'Pelindung Kaki Rantai', 'legs', 24, 'plate', 2.5, 1800, 4, 'fine');
// ---- Mounts
const mount = (id: string, en: string, ind: string, mountSpeed: number, mountHp: number, mountCharge: number, value: number, tier: number, quality: ItemQuality, rest: Partial<ItemDef> = {}): void =>
  add(id, en, ind, 'mount', tier, quality, 0, value, { mountSpeed, mountHp, mountCharge, ...rest });
mount('mount_mule', 'Old Pack Mule', 'Bagal Tua', 30, 85, 5, 140, 1, 'rusty');
mount('mount_rouncy', 'Arsantara Rouncy', 'Kuda Rouncy Arsantara', 38, 120, 12, 480, 2, 'plain');
mount('mount_steppe', 'Orghun Wind-Runner', 'Pelari Angin Orghun', 50, 160, 16, 2600, 4, 'lordly', c('khorgan'));
mount('mount_destrier', 'Aurelmont Destrier', 'Kuda Perang Aurelmont', 42, 240, 26, 5200, 5, 'fine', c('brevand'));
wear('harness_leather', 'Leather Saddle', 'Pelana Kulit', 'harness', 6, 'leather', 4, 160, 2, 'plain');
wear('harness_mail', 'Mail Barding', 'Zirah Rantai Kuda', 'harness', 34, 'mail', 14, 2400, 4, 'fine');
// ---- Food and trade goods
const good = (id: string, en: string, ind: string, weight: number, value: number, tier = 1): void => add(id, en, ind, 'goods', tier, 'plain', weight, value);
good('good_grain', 'Grain', 'Gandum', 4, 12);
good('good_fish', 'Fish', 'Ikan', 3, 18);
good('good_meat', 'Meat', 'Daging', 3, 32);
good('good_butter', 'Butter', 'Mentega', 2, 44);
good('good_olives', 'Olives', 'Zaitun', 3, 28);
good('good_dates', 'Dates', 'Kurma', 2, 38);
good('good_cheese', 'Cheese', 'Keju', 2, 48);
good('good_wine', 'Wine', 'Anggur', 4, 62, 2);
good('good_beer', 'Beer', 'Bir', 4, 36);
good('good_wool', 'Wool', 'Wol', 4, 46, 2);
good('good_timber', 'Timber', 'Kayu', 6, 30);
good('good_hides', 'Hides', 'Kulit Samak', 3, 58, 2);
good('good_amber', 'Amber', 'Ambar', 2, 175, 4);
good('good_salt', 'Salt', 'Garam', 3, 42);
add('good_iron_ore', 'Iron Ore', 'Bijih Besi', 'material', 1, 'plain', 3, 40, { smithingMaterial: 'ore' });
add('good_charcoal', 'Charcoal', 'Arang', 'material', 1, 'plain', 2, 24, { smithingMaterial: 'charcoal' });

