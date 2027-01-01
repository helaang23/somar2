import type { BannerConfig, CultureId, TroopDef } from './types';
import { CULTURES, INITIAL_KINGDOMS } from './cultures';
import { TROOPS } from './troops';

export interface Livery { cloth: string; trim: string }

const rgb = (c: string): number[] => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const hex = (v: number[]): string => `#${v.map((x) => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, '0')).join('')}`;
const lum = (v: number[]): number => v[0] * 0.3 + v[1] * 0.59 + v[2] * 0.11;
/** The same dye, washed out by weather and years. */
export const faded = (c: string, k: number): string => { const v = rgb(c); const l = lum(v); return hex(v.map((x) => x + (l * 1.02 + 6 - x) * k)); };
/** Two dyes a man can tell apart across a field. */
const apart = (a: string, b: string): boolean => { const [p, q] = [rgb(a), rgb(b)]; return Math.hypot(...p.map((x, i) => x - q[i])) > 88; };

/** Second colour of those who follow no crown: earth, iron and old linen, never a bright dye. */
const COMPANY: Record<string, string> = {
  mc_zahir: '#8F7A56', mc_briar: '#5C6650', mc_taring: '#A08A58', mc_eleuth: '#6E5C6A', mc_bara: '#4A4643', mc_lesnik: '#5F6A5C', mc_ghulami: '#4E5E68', mc_sunyi: '#3C3E46',
  mc_kafilah: '#9A8468', mc_qara: '#38383A', mc_ozerki: '#5A6E72', mc_ketujuh: '#87584A', mc_hrafn: '#454C54', mc_culann: '#6E6A48',
  bandit_looter: '#8A7A5E', bandit_mountain: '#7A5546', bandit_forest: '#5E6650', bandit_desert: '#9A8260', bandit_steppe: '#5C5C58', bandit_deserter: '#7C6A56', bandit_corsair: '#58686A', bandit_sea: '#5F6C74',
};
const company = (id: string): string | undefined => COMPANY[id] ?? COMPANY[id.replace(/_\d+$/, '')];
/** What outlaws wear when no banner claims them. */
export const OUTLAW_CLOTH = '#5E5142';

const realmOf = (cloth: string): BannerConfig | undefined => INITIAL_KINGDOMS.find((k) => k.banner.primaryColor.toLowerCase() === cloth.toLowerCase())?.banner;
/** Arms flown by whoever fields this colour. */
export const armsOf = (cloth: string): BannerConfig => realmOf(cloth) ?? { pattern: 'halved', primaryColor: cloth, secondaryColor: '#8A7A5E', emblem: 'axe', emblemColor: '#D8C8A2', motto: '' };

const seen = new Map<string, Livery>();
/** Dyes of one soldier: his side's colour first, then his house's or his company's own. */
export function liveryOf(def: Pick<TroopDef, 'id' | 'culture' | 'branch'>, side?: string, second?: string): Livery {
  const key = `${def.id}|${side}|${second}`;
  let l = seen.get(key);
  if (l) return l;
  const own = company(def.id);
  const pal = CULTURES[def.culture as CultureId]?.palette ?? { clothTint: OUTLAW_CLOTH, secondary: '#8A7A5E' };
  if (own) l = { cloth: side ? faded(side, 0.42) : faded(OUTLAW_CLOTH, 0.2), trim: own };
  else l = { cloth: side ?? pal.clothTint, trim: second ?? (side ? realmOf(side)?.secondaryColor : undefined) ?? pal.secondary };
  if (!apart(l.cloth, l.trim)) l = { ...l, trim: lum(rgb(l.cloth)) > 105 ? '#2E2A28' : own ? '#B5A88C' : '#DCCFAE' };
  seen.set(key, l);
  return l;
}
/** Split cloth of a free company: its muted second colour beside a washed-out one of its people. */
export const companyBanner = (id: string, culture: CultureId): BannerConfig => {
  const field = company(id) ?? '#5C5144';
  const other = faded(CULTURES[culture].palette.clothTint, 0.5);
  const e: BannerConfig['emblem'][] = ['wolf', 'axe', 'raven', 'shield', 'stag', 'crescent', 'tower'];
  return { pattern: 'halved', primaryColor: field, secondaryColor: apart(field, other) ? other : '#B5A88C', emblem: e[Object.keys(COMPANY).indexOf(id) % e.length] ?? 'axe', emblemColor: '#E6DABB', motto: '' };
};
export const freeTroops = (): string[] => Object.keys(TROOPS).filter((id) => company(id));
