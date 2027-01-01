import { ITEM_NAMES } from '../data/items';
import { TROOP_NAMES, TROOP_WEAPON_NAMES } from '../data/troops';
import { CONTENT } from './content';
import { register, type Table } from './core';
import { GUIDE_TEXT } from './guideText';
import { STORY } from './story';
import { UI } from './ui';
import { WORLD_TEXT } from './world';
import { REALM_TEXT } from './realm';
import { COURT_TEXT } from './court';
import { STREET_TEXT } from './street';
import { SCREEN_TEXT } from './screens';
import { WAR_TEXT } from './war';

const prefixed = (prefix: string, table: Record<string, readonly [string, string]>): Table =>
  Object.fromEntries(Object.entries(table).map(([k, v]) => [`${prefix}.${k}`, v]));

/** Bilingual by construction: every entry is an [English, Indonesian] pair. */
register(UI);
register(CONTENT);
register(STORY);
register(GUIDE_TEXT);
register(WORLD_TEXT); register(REALM_TEXT);
register(WAR_TEXT); register(SCREEN_TEXT);
register(COURT_TEXT); register(STREET_TEXT);
register(prefixed('item', ITEM_NAMES));
register(prefixed('troop', TROOP_NAMES));
register(prefixed('tweapon', TROOP_WEAPON_NAMES));

export * from './core';
export { useLanguage } from './useLanguage';
