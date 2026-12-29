/**
 * Coastal travel, kept apart from land rules so either can change alone. The map asks these
 * functions where ships may go; land parties never call them.
 */
import ROOFS from './db/ship_cosmetics.json';
import MODULES from './db/ship_modules.json';
import HULLS from './db/ships.json';
import type { CampaignState, CultureDef, CultureId, SettlementDef } from './types';
import { SEA_LEVEL, getCampaignHeight } from './world';

export interface ShipSpec {
  id: string; en: string; ind: string; den: string; did: string;
  culture: CultureId;
  cls: 'light' | 'medium' | 'heavy';
  /** Which of the drawn hulls she wears. */
  model: CultureDef['shipType'];
  speed: number; hull: number; crew: number; cargo: number; price: number;
  /** Shipyard level that can build her. */
  yard: number;
  ram: boolean;
  ballista: number;
  /** Only ever taken at sea. */
  loot?: boolean;
}
export interface ShipModule { id: string; en: string; ind: string; slot: string; key: string; grade: number; value: number; price: number }
export interface ShipRoof { id: string; en: string; ind: string; color: string }
export const SHIP_LIST = HULLS as ShipSpec[];
export const SHIPS: Record<string, ShipSpec> = Object.fromEntries(SHIP_LIST.map((h) => [h.id, h]));
export const SHIP_MODULES = MODULES as ShipModule[];
export const MODULE_MAP: Record<string, ShipModule> = Object.fromEntries(SHIP_MODULES.map((m) => [m.id, m]));
export const SHIP_ROOFS = ROOFS as ShipRoof[];
export const shipOf = (id: string): ShipSpec => SHIPS[id] ?? SHIPS.roundship;
/** A yard's slipways: heavier hulls and more of them as it grows. */
export const YARD_STOCK = [0, 9, 12, 15] as const;
export const SHIP_TEXT: Record<string, readonly [string, string]> = Object.fromEntries([
  ...SHIP_LIST.flatMap((h) => [[`ship.${h.id}`, [h.en, h.ind]], [`ship.${h.id}.d`, [h.den, h.did]]]), ...SHIP_MODULES.map((m) => [`shipmod.${m.id}`, [m.en, m.ind]]), ...SHIP_ROOFS.map((r) => [`roof.${r.id}`, [r.en, r.ind]]),
]);
export const navigable = (x: number, z: number): boolean => getCampaignHeight(x, z) < SEA_LEVEL + 0.6;
export const walkable = (x: number, z: number): boolean => getCampaignHeight(x, z) > SEA_LEVEL - 0.35;
export const isHarbour = (s: SettlementDef): boolean => s.shipyardLevel > 0;
export const EMBARK_FEE = 40;
/** Nearest open water to a quay, or null when the coast is too far. */
export function launchPoint(s: SettlementDef): { x: number; z: number } | null {
  for (let r = 2; r < 60; r += 2) for (let a = 0; a < 24; a++) {
    const x = s.x + Math.cos((a / 12) * Math.PI) * r;
    const z = s.z + Math.sin((a / 12) * Math.PI) * r;
    if (getCampaignHeight(x, z) < SEA_LEVEL - 0.6) return { x, z };
  }
  return null;
}
export const canEmbark = (state: Pick<CampaignState, 'currentSettlementId' | 'settlements' | 'partyOnShip'>): boolean => {
  const s = state.settlements.find((x) => x.id === state.currentSettlementId);
  return !!s && isHarbour(s) && launchPoint(s) !== null;
};
