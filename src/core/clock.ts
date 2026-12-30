import type { CampaignState, WorldClock } from '../data/types';
export const START_YEAR = 1084;
export const DAYS_PER_SEASON = 21;
/** Whole days since the campaign calendar began. */
export const absDay = (c: WorldClock): number => (c.year - START_YEAR) * 4 * DAYS_PER_SEASON + c.season * DAYS_PER_SEASON + c.day - 1;
export const absHour = (c: WorldClock): number => absDay(c) * 24 + c.hour;
export const isNight = (c: WorldClock): boolean => c.hour < 5 || c.hour > 21;

/** The calendar at normal speed: one hour a minute, so a day lasts twenty-four. */
export const CLOCK_PER_SECOND = 1 / 60;
/** Hours of marching done in a second at normal speed. Camping runs the calendar at this rate too. */
export const MARCH_PER_SECOND = 1.26;
/**
 * Hours as the roads count them. Parties cover ground far faster than the calendar turns, so whatever is
 * measured in steps (chases, plans, a head start) is timed by this, and whatever is measured in days
 * (sieges, rest, bans, trade) by `absHour`. The two run together while the hero camps.
 */
export const mapHour = (s: Pick<CampaignState, 'clock' | 'mapLead'>): number => absHour(s.clock) + (s.mapLead ?? 0);
