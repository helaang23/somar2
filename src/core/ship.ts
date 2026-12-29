import { MODULE_MAP, SHIPS, SHIP_LIST, YARD_STOCK, shipOf, type ShipSpec } from '../data/naval';
import type { CampaignState, SettlementDef, ShipState } from '../data/types';
import { hashSeed } from '../three/faceDna';
import { absDay } from './clock';
import { grantSkillXp, roll } from './gameState';
import { err, type Result } from './kingdom';
import { partyPerk, partySkill } from './perks';

export const HIRED: ShipState = { hp: 100, modules: {}, roof: null };
export const shipState = (s: CampaignState): ShipState => (s.ownsShip ? s.ship ?? HIRED : HIRED);

export interface ShipStats { spec: ShipSpec; speed: number; hull: number; crew: number; cargo: number; boarding: number; storm: number; ram: number; volley: number; cover: number; archery: number; morale: number; grapple: number; damageTaken: number; sight: number }
/** Hull, fittings, officers and perks in one place; the map, the yard and the sea fight all read this. */
export function shipStats(s: CampaignState): ShipStats {
  const spec = shipOf(s.currentShipType);
  const fit = (k: string): number => Object.values(shipState(s).modules).reduce((v, id) => v + (MODULE_MAP[id]?.key === k ? MODULE_MAP[id].value : 0), 0);
  const perk = partyPerk(s, true);
  const nav = partySkill(s, 'navigator');
  const mate = partySkill(s, 'first_mate');
  return {
    spec, speed: spec.speed * (1 + fit('speed') + nav * 0.0005 + perk('sail_speed')), hull: Math.round(spec.hull * (1 + fit('hull') + perk('ship_hp'))), crew: Math.round(spec.crew * (1 + fit('crew')) + perk('crew_cap')), cargo: Math.round(spec.cargo * (1 + fit('cargo') + perk('ship_cargo'))),
    boarding: 1 + fit('boarding') + perk('boarding'), storm: Math.max(0.2, 1 - fit('storm') - perk('storm_guard')), ram: (spec.ram ? 1 : 0.35) * (1 + fit('ram') + perk('ram_force')), volley: spec.ballista + fit('volley') * 4 + fit('fire') * 4,
    cover: fit('cover'), archery: 1 + fit('archery'), morale: fit('morale') * 20 + perk('sea_morale') + mate * 0.02, grapple: 1 + fit('grapple'), damageTaken: Math.max(0.3, (1 - mate * 0.0025) * (1 - perk('hull_guard'))), sight: 1 + perk('sea_sight'),
  };
}

const CLASS_LEVEL: Record<string, number> = { light: 1, medium: 2, heavy: 3 };
/** Hulls a yard may lay down. The people who built the yard decide the pattern, whoever rules it now. */
export function yardPool(f: SettlementDef): ShipSpec[] {
  const ok = SHIP_LIST.filter((h) => !h.loot && (CLASS_LEVEL[h.cls] ?? h.yard) <= f.shipyardLevel);
  const own = ok.filter((h) => h.culture === f.originalCulture);
  return own.length ? [...own, ...own, ...ok.filter((h) => !h.culture || h.culture !== f.originalCulture)] : ok;
}
export const yardCap = (f: SettlementDef): number => YARD_STOCK[Math.min(3, f.shipyardLevel)];
export function yardStock(s: CampaignState, f: SettlementDef): string[] {
  s.yards ??= {};
  if (!s.yards[f.id]) {
    const pool = yardPool(f);
    s.yards[f.id] = Array.from({ length: Math.ceil(yardCap(f) * 0.6) }, (_, i) => pool[hashSeed(`${f.id}${i}`) % pool.length].id);
  }
  return s.yards[f.id];
}
/** Half the slipways launch something each day, unless the harbour is closed by a siege. */
export function yardDay(s: CampaignState): void {
  const perk = partyPerk(s);
  s.settlements.forEach((f) => {
    if (!f.shipyardLevel || f.siege || !s.yards?.[f.id]) return;
    const list = s.yards[f.id];
    if (list.length < yardCap(f) && roll(s) < 0.5 * (1 + (f.ownerClanId === 'player' ? perk('yard_speed') : 0))) { const p = yardPool(f); list.push(p[Math.floor(roll(s) * p.length)].id); }
  });
}
export const shipPrice = (s: CampaignState, id: string): number => {
  const old = s.ownsShip ? Math.round(shipOf(s.currentShipType).price * 0.45 * (shipState(s).hp / 100)) : 0;
  return Math.max(0, SHIPS[id].price - old);
};
export function buyShip(s: CampaignState, f: SettlementDef, id: string): Result {
  const list = yardStock(s, f);
  const i = list.indexOf(id);
  if (i < 0) return err('noStock');
  const cost = shipPrice(s, id);
  if (s.hero.gold < cost) return err('needGold', { n: cost });
  s.hero.gold -= cost;
  list.splice(i, 1);
  s.currentShipType = id;
  s.ownsShip = true;
  s.ship = { hp: 100, modules: {}, roof: null };
  return { k: 'ok.ship', p: { ship: `@ship.${id}` } };
}
export function fitModule(s: CampaignState, f: SettlementDef, id: string): Result {
  const m = MODULE_MAP[id];
  if (!s.ownsShip || !s.ship) return err('needOwnShip');
  if (!m || m.grade > f.shipyardLevel + 1) return err('yardTooSmall');
  if (s.ship.modules[m.slot] === id) return err('alreadyFitted');
  if (s.hero.gold < m.price) return err('needGold', { n: m.price });
  s.hero.gold -= m.price;
  s.ship.modules[m.slot] = id;
  return { k: 'ok.fitted', p: { what: `@shipmod.${id}` } };
}
export function paintRoof(s: CampaignState, id: string): Result {
  if (!s.ownsShip || !s.ship) return err('needOwnShip');
  if (s.hero.gold < 200) return err('needGold', { n: 200 });
  s.hero.gold -= 200;
  s.ship.roof = id;
  return null;
}
export const repairCost = (s: CampaignState): number => Math.round((100 - shipState(s).hp) * shipOf(s.currentShipType).price * 0.003);
/** A dock mends everything for coin; the crew mends a little each day for free. Either way the boatswain learns. */
export function repairShip(s: CampaignState): Result {
  if (!s.ownsShip || !s.ship) return err('needOwnShip');
  const n = repairCost(s);
  if (s.hero.gold < n) return err('needGold', { n });
  s.hero.gold -= n;
  grantSkillXp(s, 'boatswain', (100 - s.ship.hp) * 4);
  s.ship.hp = 100;
  return null;
}
/** A day afloat or alongside: planks are patched, storms bite, and a cheerful crew teaches its boatswain. */
export function shipDay(s: CampaignState): void {
  yardDay(s);
  if (s.ship && s.ownsShip && s.ship.hp < 100) {
    const fix = Math.min(100 - s.ship.hp, (s.currentSettlementId ? 6 : 2) * (1 + partyPerk(s, true)('ship_repair')) + partySkill(s, 'first_mate') * 0.02);
    s.ship.hp += fix;
    grantSkillXp(s, 'boatswain', fix * 3);
  }
  if (!s.partyOnShip) return;
  grantSkillXp(s, 'shipmaster', 45);
  if (s.morale >= 60) grantSkillXp(s, 'boatswain', (s.morale - 50) * 1.2);
  if (s.weather === 'storm' && s.ship && s.ownsShip) s.ship.hp = Math.max(10, s.ship.hp - 8 * shipStats(s).storm);
}
export const sailing = (s: CampaignState): boolean => s.partyOnShip;
export const yardWeek = (s: CampaignState): number => Math.floor(absDay(s.clock) / 7);
