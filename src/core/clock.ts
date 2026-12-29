import type { WorldClock } from '../data/types';
export const START_YEAR = 1084;
export const DAYS_PER_SEASON = 21;
/** Whole days since the campaign calendar began. */
export const absDay = (c: WorldClock): number => (c.year - START_YEAR) * 4 * DAYS_PER_SEASON + c.season * DAYS_PER_SEASON + c.day - 1;
export const absHour = (c: WorldClock): number => absDay(c) * 24 + c.hour;
export const isNight = (c: WorldClock): boolean => c.hour < 5 || c.hour > 21;
