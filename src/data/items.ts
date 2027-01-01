import DB from './db/items.json';
import SHOPS from './db/workshops.json';
import { HAND_ITEMS, HAND_NAMES } from './handItems';
import type { ItemDef, SmithingOrder, SmithingPart, WorkshopType } from './types';

type Bi = readonly [en: string, id: string];
/** English and Indonesian names, merged into the translation table. */
export const ITEM_NAMES: Record<string, Bi> = { ...HAND_NAMES };
export const ITEMS: Record<string, ItemDef> = { ...HAND_ITEMS };
(DB as unknown as (ItemDef & { en: string; ind: string })[]).forEach(({ en, ind, ...def }) => {
  ITEMS[def.id] = { ...def, name: en };
  ITEM_NAMES[def.id] = [en, ind];
});
export const ITEM_LIST: ItemDef[] = Object.values(ITEMS);
/** Wares every market trades in, as opposed to gear a smith makes one by one. */
export const WARES: ItemDef[] = ITEM_LIST.filter((i) => i.category === 'goods' || i.category === 'material');
export const GEAR: ItemDef[] = ITEM_LIST.filter((i) => i.category !== 'goods' && i.category !== 'material');

export const FOOD_IDS = ['good_grain', 'good_fish', 'good_meat', 'good_butter', 'good_olives', 'good_dates', 'good_cheese', 'good_wine', 'good_beer'] as const;

export const SMITHING_PARTS: SmithingPart[] = [
  // Blades
  { id: 'bl_spathion_t1', slot: 'blade', name: 'Iron Spathion Blade', tier: 1, weight: 0.9, reach: 72, damage: 23, speed: 94, handling: 92, cost: { iron: 2, steel: 0, fine_steel: 0, oak: 0, charcoal: 1 } },
  { id: 'bl_curved_t2', slot: 'blade', name: 'Sahrani Curved Blade', tier: 2, weight: 0.85, reach: 78, damage: 31, speed: 98, handling: 96, cost: { iron: 1, steel: 2, fine_steel: 0, oak: 0, charcoal: 1 } },
  { id: 'bl_broad_t3', slot: 'blade', name: 'Aurelmont Fuller Blade', tier: 3, weight: 1.15, reach: 88, damage: 41, speed: 88, handling: 86, cost: { iron: 0, steel: 3, fine_steel: 0, oak: 0, charcoal: 2 } },
  { id: 'bl_falx_t4', slot: 'blade', name: 'Highland War Falx', tier: 4, weight: 1.35, reach: 96, damage: 52, speed: 82, handling: 79, cost: { iron: 0, steel: 2, fine_steel: 2, oak: 0, charcoal: 2 } },
  { id: 'bl_sunsplit_t5', slot: 'blade', name: 'Twin-Sun Imperial Blade', tier: 5, weight: 1.1, reach: 94, damage: 60, speed: 94, handling: 92, cost: { iron: 0, steel: 1, fine_steel: 4, oak: 0, charcoal: 3 } },
  { id: 'bl_leaf_t2', slot: 'blade', name: 'Jernhand Leaf Blade', tier: 2, weight: 1.0, reach: 74, damage: 33, speed: 90, handling: 90, cost: { iron: 2, steel: 1, fine_steel: 0, oak: 0, charcoal: 1 } },
  // Guards
  { id: 'gd_bronze_t1', slot: 'guard', name: 'Simple Iron Crossguard', tier: 1, weight: 0.25, reach: 2, damage: 0, speed: 2, handling: 4, cost: { iron: 1, steel: 0, fine_steel: 0, oak: 0, charcoal: 0 } },
  { id: 'gd_winged_t3', slot: 'guard', name: 'Winged Brass Guard', tier: 3, weight: 0.3, reach: 3, damage: 1, speed: 4, handling: 8, cost: { iron: 0, steel: 1, fine_steel: 0, oak: 0, charcoal: 1 } },
  { id: 'gd_aurelia_t5', slot: 'guard', name: 'Sunsplit Eagle Guard', tier: 5, weight: 0.28, reach: 4, damage: 3, speed: 6, handling: 11, cost: { iron: 0, steel: 0, fine_steel: 2, oak: 0, charcoal: 1 } },
  { id: 'gd_disc_t2', slot: 'guard', name: 'Sahrani Disc Guard', tier: 2, weight: 0.27, reach: 2, damage: 0, speed: 3, handling: 6, cost: { iron: 2, steel: 0, fine_steel: 0, oak: 0, charcoal: 0 } },
  { id: 'gd_spiral_t4', slot: 'guard', name: 'Highland Spiral Guard', tier: 4, weight: 0.29, reach: 3, damage: 2, speed: 5, handling: 9, cost: { iron: 0, steel: 2, fine_steel: 0, oak: 0, charcoal: 1 } },
  // Grips
  { id: 'gr_oak_t1', slot: 'grip', name: 'Stitched Oak Grip', tier: 1, weight: 0.2, reach: 16, damage: 0, speed: 2, handling: 5, cost: { iron: 0, steel: 0, fine_steel: 0, oak: 1, charcoal: 0 } },
  { id: 'gr_bastard_t3', slot: 'grip', name: 'Wrapped Bastard Grip', tier: 3, weight: 0.3, reach: 24, damage: 2, speed: 0, handling: 9, cost: { iron: 1, steel: 0, fine_steel: 0, oak: 1, charcoal: 0 } },
  { id: 'gr_imperial_t5', slot: 'grip', name: 'Gilded Wire Grip', tier: 5, weight: 0.25, reach: 22, damage: 3, speed: 5, handling: 12, cost: { iron: 0, steel: 1, fine_steel: 1, oak: 1, charcoal: 1 } },
  { id: 'gr_leather_t2', slot: 'grip', name: 'Leather Wrapped Grip', tier: 2, weight: 0.22, reach: 18, damage: 1, speed: 3, handling: 7, cost: { iron: 0, steel: 0, fine_steel: 0, oak: 1, charcoal: 0 } },
  { id: 'gr_horn_t4', slot: 'grip', name: 'Carved Horn Grip', tier: 4, weight: 0.24, reach: 21, damage: 2, speed: 4, handling: 10, cost: { iron: 0, steel: 1, fine_steel: 0, oak: 1, charcoal: 0 } },
  // Pommels
  { id: 'pm_disc_t1', slot: 'pommel', name: 'Iron Wheel Pommel', tier: 1, weight: 0.18, reach: 2, damage: 0, speed: 2, handling: 5, cost: { iron: 1, steel: 0, fine_steel: 0, oak: 0, charcoal: 0 } },
  { id: 'pm_lion_t3', slot: 'pommel', name: 'Burnished Brass Pommel', tier: 3, weight: 0.2, reach: 3, damage: 1, speed: 4, handling: 8, cost: { iron: 0, steel: 1, fine_steel: 0, oak: 0, charcoal: 0 } },
  { id: 'pm_ring_t2', slot: 'pommel', name: 'Steppe Ring Pommel', tier: 2, weight: 0.17, reach: 2, damage: 0, speed: 3, handling: 6, cost: { iron: 1, steel: 0, fine_steel: 0, oak: 0, charcoal: 0 } },
  { id: 'pm_star_t4', slot: 'pommel', name: 'Nordic Star Pommel', tier: 4, weight: 0.21, reach: 3, damage: 2, speed: 5, handling: 10, cost: { iron: 0, steel: 1, fine_steel: 0, oak: 0, charcoal: 1 } },
  { id: 'pm_crown_t5', slot: 'pommel', name: 'Split-Crown Relic Pommel', tier: 5, weight: 0.18, reach: 4, damage: 3, speed: 7, handling: 12, cost: { iron: 0, steel: 0, fine_steel: 1, oak: 0, charcoal: 1 } },
];

export const INITIAL_SMITHING_ORDERS: SmithingOrder[] = [
  { id: 'ord_1', clientName: 'Tribune Cassius', weaponType: 'sword', targetDamage: 35, targetReach: 94, targetHandling: 86, difficulty: 42, rewardDenar: 1360, completed: false },
  { id: 'ord_2', clientName: 'Baron Roland de Meroc', weaponType: 'sword', targetDamage: 45, targetReach: 108, targetHandling: 90, difficulty: 78, rewardDenar: 2900, completed: false },
  { id: 'ord_3', clientName: 'Emira Yasmin Banu-Hulyan', weaponType: 'sword', targetDamage: 50, targetReach: 102, targetHandling: 98, difficulty: 115, rewardDenar: 4800, completed: false },
];

export interface WorkshopSpec { type: WorkshopType; en: string; ind: string; raw: string; out: string[]; baseProfit: number; cost: number }
export const WORKSHOP_TYPES = (SHOPS as WorkshopSpec[]).map((w) => ({ ...w, name: w.en, rawMaterial: w.raw }));
