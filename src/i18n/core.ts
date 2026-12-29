import type { Language, Msg } from '../data/types';

/** English first, Indonesian second. A key without both cannot be written down. */
export type Pair = readonly [en: string, id: string];
export type Table = Record<string, Pair>;

const KEY = 'solmar_language';
const table: Record<string, Pair> = {};
const listeners = new Set<() => void>();
/** Keys asked for but absent; the audit script expects this to stay empty. */
export const missing = new Set<string>();

function initial(): Language {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'id' || v === 'en') return v;
    return navigator.language?.toLowerCase().startsWith('id') || navigator.language?.toLowerCase().startsWith('ms') ? 'id' : 'en';
  } catch {
    return 'id';
  }
}
let lang: Language = initial();

export function register(t: Table): void { Object.assign(table, t); }
export const getLanguage = (): Language => lang;
export const localeOf = (l: Language = lang): string => (l === 'id' ? 'id-ID' : 'en-US');
export function setLanguage(l: Language): void {
  if (l === lang) return;
  lang = l;
  try { localStorage.setItem(KEY, l); } catch { /* private mode: the choice lasts for this visit */ }
  if (typeof document !== 'undefined') document.documentElement.lang = l;
  listeners.forEach((f) => f());
}
export function subscribe(f: () => void): () => void {
  listeners.add(f);
  return () => { listeners.delete(f); };
}
export const has = (k: string): boolean => k in table;
export const allKeys = (): Readonly<Record<string, Pair>> => table;

export const num = (n: number, digits = 0): string => n.toLocaleString(localeOf(), { maximumFractionDigits: digits });
export const signed = (n: number, digits = 1): string => `${n > 0 ? '+' : n < 0 ? '−' : ''}${num(Math.abs(n), digits)}`;

const HOUSE: Record<string, Pair> = { Wangsa: ['House', 'Wangsa'], House: ['House', 'Wangsa'], Klan: ['Clan', 'Klan'] };
/** Family names are proper nouns, but the word for "house" before them follows the player's language. */
export const house = (n: string, l: Language = lang): string => n.replace(/^(Wangsa|House|Klan) /, (_, w: string) => `${HOUSE[w][l === 'en' ? 0 : 1]} `);

/** Parameters that start with "@" are keys themselves, so names inside sentences change language too. */
export function t(k: string, p?: Msg['p'], l: Language = lang): string {
  const pair = table[k];
  if (!pair) {
    missing.add(k);
    return k;
  }
  const text = pair[l === 'en' ? 0 : 1];
  if (!text.includes('{')) return text;
  return text.replace(/\{(\w+)\}/g, (_, name: string) => {
    const v = p?.[name];
    if (v === undefined) return '';
    if (typeof v === 'number') return num(v, 1);
    return v.startsWith('@') ? t(v.slice(1), undefined, l) : house(v, l);
  });
}
export const msg = (m: Msg, l: Language = lang): string => t(m.k, m.p, l);
/** Shows a value that may be a key ("@…") or a proper name. */
export const label = (v: string): string => (v.startsWith('@') ? t(v.slice(1)) : house(v));
