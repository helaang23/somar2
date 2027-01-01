import { useSyncExternalStore } from 'react';
import type { Language } from '../data/types';
import { getLanguage, setLanguage, subscribe } from './core';

/** Re-renders the caller whenever the language changes. */
export function useLanguage(): [Language, (l: Language) => void] {
  return [useSyncExternalStore(subscribe, getLanguage, getLanguage), setLanguage];
}
