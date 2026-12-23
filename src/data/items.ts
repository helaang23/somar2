import type { ItemDef, SmithingOrder, SmithingPart } from './types';

export const ITEMS: Record<string, ItemDef> = {
  // Swords (1H, 2H, Bastard)
  spathion_plain: { id: 'spathion_plain', name: 'Aurelian Spathion', category: 'weapon', weaponKind: 'sword_1h', damageType: 'cut', damage: 46, reach: 96, speed: 94, handling: 92, weight: 1.4, value: 420, tier: 3, quality: 'plain', culture: 'aurelia', civilianAllowed: true },
  spathion_fine: { id: 'spathion_fine', name: 'Fine Solmar Spathion', category: 'weapon', weaponKind: 'sword_1h', damageType: 'cut', damage: 58, reach: 100, speed: 97, handling: 95, weight: 1.35, value: 1180, tier: 4, quality: 'fine', culture: 'aurelia', civilianAllowed: true },
  broadsword_brevand: { id: 'broadsword_brevand', name: 'Brevand Bastard Sword', category: 'weapon', weaponKind: 'sword_bastard', damageType: 'cut', damage: 62, reach: 112, speed: 88, handling: 84, weight: 1.9, value: 890, tier: 4, quality: 'fine', culture: 'brevand', toggleableBastard: true, civilianAllowed: true },
  scimitar_qazari: { id: 'scimitar_qazari', name: 'Qazari Curved Scimitar', category: 'weapon', weaponKind: 'sword_1h', damageType: 'cut', damage: 54, reach: 95, speed: 98, handling: 96, weight: 1.25, value: 720, tier: 3, quality: 'fine', culture: 'qazari', civilianAllowed: true },
  falx_gaeloc: { id: 'falx_gaeloc', name: 'Highland Two-Handed Falx', category: 'weapon', weaponKind: 'sword_2h', damageType: 'cut', damage: 82, reach: 128, speed: 82, handling: 76, weight: 2.3, value: 1320, tier: 5, quality: 'lordly', culture: 'gaeloc', twoHandedOnly: true, bonusVsShield: 1.25 },
  dagger_imperial: { id: 'dagger_imperial', name: 'Imperial Pugio Dagger', category: 'weapon', weaponKind: 'dagger', damageType: 'pierce', damage: 24, reach: 54, speed: 108, handling: 105, weight: 0.45, value: 120, tier: 1, quality: 'plain', civilianAllowed: true },
  // Axes & Maces
  axe_skarheim: { id: 'axe_skarheim', name: 'Bearded Raven Axe', category: 'weapon', weaponKind: 'axe_1h', damageType: 'cut', damage: 56, reach: 82, speed: 89, handling: 86, weight: 1.65, value: 640, tier: 3, quality: 'fine', culture: 'skarheim', bonusVsShield: 1.45 },
  bardiche_volgrad: { id: 'bardiche_volgrad', name: 'Volgrad Great Bardiche', category: 'weapon', weaponKind: 'axe_2h', damageType: 'cut', damage: 88, reach: 136, speed: 78, handling: 74, weight: 2.8, value: 1450, tier: 5, quality: 'lordly', culture: 'volgrad', twoHandedOnly: true, bonusVsShield: 1.6 },
  mace_flanged: { id: 'mace_flanged', name: 'Iron Flanged Mace', category: 'weapon', weaponKind: 'mace_1h', damageType: 'blunt', damage: 44, reach: 76, speed: 92, handling: 90, weight: 1.5, value: 520, tier: 3, quality: 'plain', nonLethal: true },
  maul_2h: { id: 'maul_2h', name: 'Heavy Oak War-Maul', category: 'weapon', weaponKind: 'mace_2h', damageType: 'blunt', damage: 76, reach: 104, speed: 74, handling: 72, weight: 3.1, value: 780, tier: 4, quality: 'plain', twoHandedOnly: true, nonLethal: true },
  // Polearms & Spears
  menavlion_solmar: { id: 'menavlion_solmar', name: 'Menavlion Solmar', category: 'weapon', weaponKind: 'polearm_2h', damageType: 'cut', damage: 74, reach: 178, speed: 80, handling: 72, weight: 2.4, value: 1240, tier: 4, quality: 'fine', culture: 'aurelia', twoHandedOnly: true },
  lance_chivalric: { id: 'lance_chivalric', name: 'Brevand Couching Lance', category: 'weapon', weaponKind: 'lance', damageType: 'pierce', damage: 70, reach: 240, speed: 72, handling: 64, weight: 2.6, value: 1120, tier: 4, quality: 'fine', culture: 'brevand' },
  spear_ash: { id: 'spear_ash', name: 'Ash Leaf Spear', category: 'weapon', weaponKind: 'spear', damageType: 'pierce', damage: 40, reach: 162, speed: 86, handling: 82, weight: 1.8, value: 260, tier: 2, quality: 'plain' },
  // Ranged & Thrown
  bow_yew: { id: 'bow_yew', name: 'Gaeloc Yew Longbow', category: 'weapon', weaponKind: 'bow', damageType: 'pierce', damage: 64, reach: 100, speed: 84, handling: 82, ammo: 24, weight: 1.1, value: 980, tier: 4, quality: 'fine', culture: 'gaeloc' },
  bow_steppe: { id: 'bow_steppe', name: 'Khorgan Composite Bow', category: 'weapon', weaponKind: 'bow', damageType: 'pierce', damage: 58, reach: 100, speed: 92, handling: 94, ammo: 28, weight: 0.9, value: 1150, tier: 5, quality: 'lordly', culture: 'khorgan' },
  crossbow_arbalest: { id: 'crossbow_arbalest', name: 'Steel Siege Arbalest', category: 'weapon', weaponKind: 'crossbow', damageType: 'pierce', damage: 82, reach: 100, speed: 58, handling: 76, ammo: 20, weight: 2.8, value: 1280, tier: 4, quality: 'fine', culture: 'brevand' },
  sling_leather: { id: 'sling_leather', name: 'Shepherd Sling', category: 'weapon', weaponKind: 'sling', damageType: 'blunt', damage: 24, reach: 80, speed: 92, handling: 90, ammo: 30, weight: 0.3, value: 65, tier: 1, quality: 'rusty', nonLethal: true },
  javelin_qazari: { id: 'javelin_qazari', name: 'Qazari Harpoon Javelins', category: 'weapon', weaponKind: 'javelin', damageType: 'pierce', damage: 68, reach: 90, speed: 88, handling: 85, ammo: 6, weight: 1.8, value: 640, tier: 3, quality: 'fine', culture: 'qazari', bonusVsShield: 1.35 },
  throwing_axe_north: { id: 'throwing_axe_north', name: 'Fjord Throwing Axes', category: 'weapon', weaponKind: 'throwing_axe', damageType: 'cut', damage: 52, reach: 75, speed: 92, handling: 88, ammo: 5, weight: 1.5, value: 480, tier: 3, quality: 'plain', culture: 'skarheim', bonusVsShield: 1.3 },
  throwing_knife: { id: 'throwing_knife', name: 'Silent Throwing Knives', category: 'weapon', weaponKind: 'throwing_knife', damageType: 'pierce', damage: 36, reach: 60, speed: 104, handling: 102, ammo: 8, weight: 0.7, value: 290, tier: 2, quality: 'plain', civilianAllowed: true },
  stones_pouch: { id: 'stones_pouch', name: 'River Stones', category: 'weapon', weaponKind: 'stones', damageType: 'blunt', damage: 14, reach: 45, speed: 96, handling: 96, ammo: 15, weight: 1.0, value: 12, tier: 1, quality: 'rusty', nonLethal: true, civilianAllowed: true },
  // Shields
  shield_heater: { id: 'shield_heater', name: 'Bronze-Rimmed Heater Shield', category: 'shield', weaponKind: 'shield', shieldHp: 140, handling: 92, speed: 90, weight: 2.6, value: 460, tier: 3, quality: 'fine' },
  shield_raven: { id: 'shield_raven', name: 'Raven Round Shield', category: 'shield', weaponKind: 'shield', shieldHp: 165, handling: 94, speed: 92, weight: 2.4, value: 690, tier: 4, quality: 'lordly', culture: 'skarheim' },
  shield_kite: { id: 'shield_kite', name: 'Volgrad Kite Shield', category: 'shield', weaponKind: 'shield', shieldHp: 195, handling: 84, speed: 80, weight: 3.5, value: 820, tier: 4, quality: 'fine', culture: 'volgrad' },
  // Head Armor
  helm_nasal: { id: 'helm_nasal', name: 'Iron Nasal Helm', category: 'head', armor: 24, armorMaterial: 'mail', weight: 1.8, value: 380, tier: 2, quality: 'plain' },
  helm_spangen: { id: 'helm_spangen', name: 'Riveted Spangenhelm', category: 'head', armor: 36, armorMaterial: 'scale', weight: 2.1, value: 940, tier: 4, quality: 'fine' },
  helm_aurelia_plume: { id: 'helm_aurelia_plume', name: 'Imperial Plumed Galea', category: 'head', armor: 46, armorMaterial: 'plate', weight: 2.4, value: 2150, tier: 5, quality: 'lordly', culture: 'aurelia' },
  helm_turban: { id: 'helm_turban', name: 'Gilded Mail Turban', category: 'head', armor: 34, armorMaterial: 'mail', weight: 1.7, value: 880, tier: 4, quality: 'fine', culture: 'qazari' },
  helm_great: { id: 'helm_great', name: 'Brevand Great Helm', category: 'head', armor: 52, armorMaterial: 'plate', weight: 3.0, value: 2650, tier: 6, quality: 'legendary', culture: 'brevand' },
  // Cape / Shoulders
  cape_wool: { id: 'cape_wool', name: 'Weathered Travel Cloak', category: 'cape', armor: 6, armorMaterial: 'cloth', weight: 0.9, value: 110, tier: 1, quality: 'plain', civilianAllowed: true },
  cape_mail_mantle: { id: 'cape_mail_mantle', name: 'Interlocking Mail Mantle', category: 'cape', armor: 18, armorMaterial: 'mail', weight: 2.4, value: 760, tier: 4, quality: 'fine' },
  cape_gold_pauldron: { id: 'cape_gold_pauldron', name: 'Brass Legion Pauldrons', category: 'cape', armor: 26, armorMaterial: 'lamellar', weight: 2.8, value: 1580, tier: 5, quality: 'lordly', culture: 'aurelia' },
  // Body Armor
  body_tunic: { id: 'body_tunic', name: 'Stitched Linen Tunic', category: 'body', armor: 8, armorMaterial: 'cloth', weight: 1.4, value: 90, tier: 1, quality: 'plain', civilianAllowed: true },
  body_brigandine: { id: 'body_brigandine', name: 'Riveted Leather Brigandine', category: 'body', armor: 32, armorMaterial: 'leather', weight: 5.5, value: 840, tier: 3, quality: 'plain' },
  body_hauberk: { id: 'body_hauberk', name: 'Solmar Mail Hauberk', category: 'body', armor: 42, armorMaterial: 'mail', weight: 8.2, value: 1620, tier: 4, quality: 'fine' },
  body_lamellar: { id: 'body_lamellar', name: 'Imperial Lamellar Cuirass', category: 'body', armor: 54, armorMaterial: 'lamellar', weight: 9.8, value: 3250, tier: 5, quality: 'lordly', culture: 'aurelia' },
  body_plate: { id: 'body_plate', name: 'Sunsplit Sovereign Plate', category: 'body', armor: 66, armorMaterial: 'plate', weight: 12.2, value: 5800, tier: 6, quality: 'legendary' },
  // Hands & Legs
  hands_leather: { id: 'hands_leather', name: 'Stitched Riding Gloves', category: 'hands', armor: 6, armorMaterial: 'leather', weight: 0.4, value: 120, tier: 1, quality: 'plain', civilianAllowed: true },
  hands_gauntlets: { id: 'hands_gauntlets', name: 'Articulated Steel Gauntlets', category: 'hands', armor: 20, armorMaterial: 'plate', weight: 1.2, value: 940, tier: 4, quality: 'fine' },
  legs_boots: { id: 'legs_boots', name: 'Aged Leather Boots', category: 'legs', armor: 10, armorMaterial: 'leather', weight: 1.2, value: 160, tier: 1, quality: 'plain', civilianAllowed: true },
  legs_greaves: { id: 'legs_greaves', name: 'Reinforced Mail Greaves', category: 'legs', armor: 26, armorMaterial: 'plate', weight: 2.5, value: 1120, tier: 4, quality: 'fine' },
  // Mounts & Harnesses
  mount_rouncy: { id: 'mount_rouncy', name: 'Solmar Rouncy', category: 'mount', mountSpeed: 38, mountHp: 110, mountCharge: 12, weight: 0, value: 420, tier: 2, quality: 'plain' },
  mount_destrier: { id: 'mount_destrier', name: 'Brevand War Destrier', category: 'mount', mountSpeed: 42, mountHp: 165, mountCharge: 26, weight: 0, value: 1850, tier: 4, quality: 'fine', culture: 'brevand' },
  mount_steppe: { id: 'mount_steppe', name: 'Khorgan Wind-Runner', category: 'mount', mountSpeed: 50, mountHp: 135, mountCharge: 16, weight: 0, value: 1620, tier: 5, quality: 'lordly', culture: 'khorgan' },
  harness_leather: { id: 'harness_leather', name: 'Leather Saddle & Blanket', category: 'harness', armor: 12, armorMaterial: 'leather', weight: 4, value: 240, tier: 2, quality: 'plain' },
  harness_mail: { id: 'harness_mail', name: 'Mail Horse Barding', category: 'harness', armor: 38, armorMaterial: 'mail', weight: 14, value: 1420, tier: 4, quality: 'fine' },
  // Trade Goods
  good_grain: { id: 'good_grain', name: 'Sack of Golden Grain', category: 'goods', weight: 4, value: 18, tier: 1, quality: 'plain' },
  good_fish: { id: 'good_fish', name: 'Salted Fjord Fish', category: 'goods', weight: 3, value: 24, tier: 1, quality: 'plain' },
  good_olives: { id: 'good_olives', name: 'Aurelian Olives', category: 'goods', weight: 3, value: 32, tier: 1, quality: 'plain' },
  good_wool: { id: 'good_wool', name: 'Highland Wool Bale', category: 'goods', weight: 4, value: 46, tier: 2, quality: 'plain' },
  good_timber: { id: 'good_timber', name: 'Seasoned Oak Timber', category: 'goods', weight: 6, value: 38, tier: 1, quality: 'plain' },
  good_hides: { id: 'good_hides', name: 'Cured Hides', category: 'goods', weight: 3, value: 52, tier: 2, quality: 'plain' },
  good_amber: { id: 'good_amber', name: 'Qazari Amber Silk', category: 'goods', weight: 2, value: 165, tier: 4, quality: 'fine' },
  good_iron_ore: { id: 'good_iron_ore', name: 'Iron Ore', category: 'material', weight: 3, value: 42, tier: 1, quality: 'plain', smithingMaterial: 'ore' },
  good_charcoal: { id: 'good_charcoal', name: 'Hardwood Charcoal', category: 'material', weight: 2, value: 28, tier: 1, quality: 'plain', smithingMaterial: 'charcoal' },
};

export const SMITHING_PARTS: SmithingPart[] = [
  // Blades
  { id: 'bl_spathion_t1', slot: 'blade', name: 'Iron Spathion Blade', tier: 1, weight: 0.9, reach: 72, damage: 34, speed: 94, handling: 92, cost: { iron: 2, steel: 0, fine_steel: 0, oak: 0, charcoal: 1 } },
  { id: 'bl_curved_t2', slot: 'blade', name: 'Qazari Curved Blade', tier: 2, weight: 0.85, reach: 78, damage: 46, speed: 98, handling: 96, cost: { iron: 1, steel: 2, fine_steel: 0, oak: 0, charcoal: 1 } },
  { id: 'bl_broad_t3', slot: 'blade', name: 'Brevand Fuller Blade', tier: 3, weight: 1.15, reach: 88, damage: 60, speed: 88, handling: 86, cost: { iron: 0, steel: 3, fine_steel: 0, oak: 0, charcoal: 2 } },
  { id: 'bl_falx_t4', slot: 'blade', name: 'Highland War Falx', tier: 4, weight: 1.35, reach: 96, damage: 76, speed: 82, handling: 79, cost: { iron: 0, steel: 2, fine_steel: 2, oak: 0, charcoal: 2 } },
  { id: 'bl_sunsplit_t5', slot: 'blade', name: 'Twin-Sun Imperial Blade', tier: 5, weight: 1.1, reach: 94, damage: 88, speed: 94, handling: 92, cost: { iron: 0, steel: 1, fine_steel: 4, oak: 0, charcoal: 3 } },
  // Guards
  { id: 'gd_bronze_t1', slot: 'guard', name: 'Simple Iron Crossguard', tier: 1, weight: 0.25, reach: 2, damage: 0, speed: 2, handling: 4, cost: { iron: 1, steel: 0, fine_steel: 0, oak: 0, charcoal: 0 } },
  { id: 'gd_winged_t3', slot: 'guard', name: 'Winged Brass Guard', tier: 3, weight: 0.3, reach: 3, damage: 2, speed: 4, handling: 8, cost: { iron: 0, steel: 1, fine_steel: 0, oak: 0, charcoal: 1 } },
  { id: 'gd_aurelia_t5', slot: 'guard', name: 'Sunsplit Eagle Guard', tier: 5, weight: 0.28, reach: 4, damage: 4, speed: 6, handling: 11, cost: { iron: 0, steel: 0, fine_steel: 2, oak: 0, charcoal: 1 } },
  // Grips
  { id: 'gr_oak_t1', slot: 'grip', name: 'Stitched Oak Grip', tier: 1, weight: 0.2, reach: 16, damage: 0, speed: 2, handling: 5, cost: { iron: 0, steel: 0, fine_steel: 0, oak: 1, charcoal: 0 } },
  { id: 'gr_bastard_t3', slot: 'grip', name: 'Wrapped Bastard Grip', tier: 3, weight: 0.3, reach: 24, damage: 3, speed: 0, handling: 9, cost: { iron: 1, steel: 0, fine_steel: 0, oak: 1, charcoal: 0 } },
  { id: 'gr_imperial_t5', slot: 'grip', name: 'Gilded Wire Grip', tier: 5, weight: 0.25, reach: 22, damage: 4, speed: 5, handling: 12, cost: { iron: 0, steel: 1, fine_steel: 1, oak: 1, charcoal: 1 } },
  // Pommels
  { id: 'pm_disc_t1', slot: 'pommel', name: 'Iron Wheel Pommel', tier: 1, weight: 0.18, reach: 2, damage: 0, speed: 2, handling: 5, cost: { iron: 1, steel: 0, fine_steel: 0, oak: 0, charcoal: 0 } },
  { id: 'pm_lion_t3', slot: 'pommel', name: 'Burnished Brass Pommel', tier: 3, weight: 0.2, reach: 3, damage: 2, speed: 4, handling: 8, cost: { iron: 0, steel: 1, fine_steel: 0, oak: 0, charcoal: 0 } },
  { id: 'pm_crown_t5', slot: 'pommel', name: 'Split-Crown Relic Pommel', tier: 5, weight: 0.18, reach: 4, damage: 4, speed: 7, handling: 12, cost: { iron: 0, steel: 0, fine_steel: 1, oak: 0, charcoal: 1 } },
];

export const INITIAL_SMITHING_ORDERS: SmithingOrder[] = [
  { id: 'ord_1', clientName: 'Tribune Cassius', weaponType: 'sword', targetDamage: 52, targetReach: 94, targetHandling: 86, difficulty: 42, rewardDenar: 680, completed: false },
  { id: 'ord_2', clientName: 'Baron Roland de Meroc', weaponType: 'sword', targetDamage: 66, targetReach: 108, targetHandling: 90, difficulty: 78, rewardDenar: 1450, completed: false },
  { id: 'ord_3', clientName: 'Emira Yasmin Banu-Hulyan', weaponType: 'sword', targetDamage: 74, targetReach: 102, targetHandling: 98, difficulty: 115, rewardDenar: 2400, completed: false },
];

export const WORKSHOP_TYPES = [
  { type: 'smithy' as const, name: 'Iron Smithy', rawMaterial: 'Iron Ore', baseProfit: 180, cost: 2400 },
  { type: 'brewery' as const, name: 'Grain Brewery', rawMaterial: 'Grain', baseProfit: 145, cost: 1800 },
  { type: 'weaver' as const, name: 'Wool Weavery', rawMaterial: 'Wool', baseProfit: 160, cost: 2050 },
  { type: 'tannery' as const, name: 'Hide Tannery', rawMaterial: 'Hides', baseProfit: 155, cost: 1950 },
  { type: 'olive_press' as const, name: 'Olive Press', rawMaterial: 'Olives', baseProfit: 170, cost: 2200 },
  { type: 'carpenter' as const, name: 'Shipwright Carpenter', rawMaterial: 'Timber', baseProfit: 195, cost: 2600 },
];
