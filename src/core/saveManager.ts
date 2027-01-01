import { INITIAL_KINGDOMS } from '../data/cultures';
import LZ from 'lz-string';
import { ITEMS } from '../data/items';
import { LEGACY_TROOPS, TROOPS } from '../data/troops';
import type { CampaignState, CharacterAppearance, CompanionDef, CultureId, GameSettings, HeroCharacter, SkillId } from '../data/types';
import { appearanceOf, defaultFace } from '../three/faceDna';
import { START_YEAR } from './clock';
import { addItem } from './economy';
import { refresh } from './gameState';
import { RULE_PRESETS } from './rules';
import { SAVE_VERSION, WAR_DEFAULTS, createInitialHero, createNewCampaign } from './setup';

const SETTINGS_KEY = 'solmar_settings_v1';
const SLOT_PREFIX = 'solmar_save_slot_';
const CREATOR_KEY = 'solmar_creator_draft';
export const AUTO_SLOT = 0;
const SLOTS = 4;

export const DEFAULT_HUD_ELEMENTS: GameSettings['hudElements'] = {
  joystick: { x: 14, y: 18, scale: 1, opacity: 0.72 },
  attack: { x: 14, y: 20, scale: 1.05, opacity: 0.85 },
  block: { x: 26, y: 14, scale: 0.95, opacity: 0.8 },
  jump: { x: 6, y: 42, scale: 0.85, opacity: 0.75 },
  kick: { x: 24, y: 30, scale: 0.85, opacity: 0.75 },
  weaponArc: { x: 16, y: 44, scale: 0.9, opacity: 0.8 },
  command: { x: 50, y: 12, scale: 0.95, opacity: 0.85 },
};

export const DEFAULT_SETTINGS: GameSettings = {
  quality: 'auto', fpsTarget: 60, brightness: 1, timeMood: 'golden', autoTimeCycle: true,
  masterVolume: 0.75, sfxVolume: 0.85, musicVolume: 0.5, ambienceVolume: 0.6, muted: false,
  showMusicBadge: false,
  forceMobileHud: false, leftHanded: false, lookSensitivity: 1, simpleTapAttack: true, showSquadBanners: true, showTelemetry: true, warSailsNaval: true,
  csmShadows: true, grassDensity: 1, windStrength: 1, dustMotes: true, forceProcedural: false, planarReflections: true, toneCurve: 'aces', bloom: true, volumetricLight: true, colorGrading: true,
  battleSize: 0, waveRule: 'unlimited', spawnPriority: 'balanced', orderOfBattle: true,
  hudElements: DEFAULT_HUD_ELEMENTS,
};

export function loadSettings(): GameSettings {
  let parsed: Partial<GameSettings> = {};
  try {
    parsed = (JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') ?? {}) as Partial<GameSettings>;
  } catch {
    // Unreadable settings fall back to defaults
  }
  return { ...DEFAULT_SETTINGS, ...parsed, hudElements: { ...DEFAULT_HUD_ELEMENTS, ...(parsed.hudElements ?? {}) } };
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage full or blocked: the session still runs with the chosen settings
  }
}

/** The face being edited survives a reload of the creation screen. */
export function saveCreatorDraft(a: CharacterAppearance): void {
  try { localStorage.setItem(CREATOR_KEY, JSON.stringify(a)); } catch { /* storage blocked */ }
}
export function loadCreatorDraft(): CharacterAppearance | null {
  try {
    const a = JSON.parse(localStorage.getItem(CREATOR_KEY) ?? 'null') as CharacterAppearance | null;
    return a?.dna ? appearanceOf({ ...defaultFace(a.dna.gender), ...a.dna }) : null;
  } catch {
    return null;
  }
}

export interface SaveSlotSummary {
  slot: number;
  empty: boolean;
  heroName?: string;
  clanName?: string;
  culture?: CultureId;
  appearance?: CharacterAppearance;
  day?: number;
  season?: number;
  year?: number;
  gold?: number;
  renown?: number;
  ironman?: boolean;
  savedAt?: number;
}

export function saveCampaignSlot(slot: number, state: CampaignState): boolean {
  try {
    localStorage.setItem(`${SLOT_PREFIX}${slot}`, LZ.compressToUTF16(JSON.stringify({ ...state, version: SAVE_VERSION, savedAt: Date.now() })));
    writeSummary(slot, state);
    return true;
  } catch {
    return false;
  }
}

/** Versions 1 to 3 were played on other maps. Hero, purse, men, pack, companions and renown move into a fresh realm; walls and wars start anew. */
function migrateOld(old: Record<string, any>): CampaignState | null {
  const h = old.hero;
  if (!h?.name || !h.culture) return null;
  const gender = h.appearance?.gender === 'female' ? 'female' : 'male';
  const face = old.version === 1
    ? { ...defaultFace(gender), ...(h.appearance?.dna ?? {}), skinTone: Math.max(0, Math.min(11, Math.round((h.appearance?.skinTone ?? 1) * 2 + 1))), age: h.appearance?.age ?? 26 }
    : { ...defaultFace(gender), ...(h.appearance?.dna ?? {}) };
  const hero = createInitialHero(h.name, h.culture, [], appearanceOf(face), h.banner);
  (Object.keys(hero.skills) as SkillId[]).forEach((id) => {
    const o = h.skills?.[id];
    hero.skills[id].level = Math.max(hero.skills[id].level, Math.round(o?.level ?? 0));
    hero.skills[id].focus = Math.max(0, Math.min(5, o?.focus ?? 0));
  });
  hero.gold = Math.max(0, Math.round(h.gold ?? 0));
  hero.renown = Math.max(0, h.renown ?? 0);
  hero.influence = Math.max(0, h.influence ?? 0);
  hero.level = Math.max(1, h.level ?? 1);
  if (old.version >= 2) {
    Object.assign(hero, { attributes: { ...hero.attributes, ...h.attributes }, traits: { ...hero.traits, ...h.traits }, attributePoints: h.attributePoints ?? 0, focusPoints: h.focusPoints ?? 0, xp: h.xp ?? 0 });
    // Bonds of blood stay; a spouse from a house of the old world is remembered as family only
    if (Array.isArray(h.family)) hero.family = h.family.map((m: HeroCharacter['family'][number]) => ({ ...m, governorOf: undefined, role: m.role === 'governor' ? 'idle' : m.role }));
    if (h.loadouts) (Object.keys(hero.loadouts) as (keyof typeof hero.loadouts)[]).forEach((k) => { const l = h.loadouts[k]; if (l) hero.loadouts[k] = Object.fromEntries(Object.entries(l).filter(([, id]) => typeof id === 'string' && ITEMS[id])) as typeof hero.loadouts[typeof k]; });
  }
  const s = createNewCampaign(hero, { ...RULE_PRESETS.warrior, ...(old.version >= 2 ? old.rules : {}) }, { tutorial: false });
  s.clock = { ...s.clock, ...(old.clock ?? {}), speed: 0 };
  // The calendar of Arsantara starts in 412; older worlds began in 1084
  if (s.clock.year >= 1084) s.clock.year -= 1084 - START_YEAR;
  if (old.clanName) s.clanName = old.clanName;
  s.troops = ((old.troops ?? []) as { troopId: string; count: number; wounded: number }[])
    .map((t) => ({ ...t, troopId: LEGACY_TROOPS[t.troopId] ?? t.troopId, xp: 0 })).filter((t) => TROOPS[t.troopId] && t.count > 0);
  ((old.inventory ?? []) as { itemId: string; count: number }[]).forEach((x) => { if (ITEMS[x.itemId]) s.inventory = addItem(s.inventory, x.itemId, x.count, ITEMS[x.itemId]); });
  ((old.companions ?? []) as { id: string; recruited: boolean; skills: CompanionDef['skills']; level: number }[]).forEach((c) => {
    const now = s.companions.find((x) => x.id === c.id);
    if (now && c.recruited) Object.assign(now, { recruited: true, level: c.level, skills: { ...now.skills, ...c.skills } });
  });
  refresh(s);
  return s;
}

/** Realms fly the arms this version gives them; a realm founded in play keeps its own. */
const repaint = (list: CampaignState['kingdoms']): CampaignState['kingdoms'] => list.map((k) => { const now = INITIAL_KINGDOMS.find((x) => x.id === k.id); return now ? { ...k, banner: { ...now.banner } } : k; });

export function parseSave(raw: string | null): CampaignState | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw[0] === '{' ? raw : LZ.decompressFromUTF16(raw) || 'null');
    if (!p?.hero) return null;
    if (p.version === SAVE_VERSION) return { ...WAR_DEFAULTS(), ...p, kingdoms: repaint(p.kingdoms), siegePrep: p.siegePrep?.guns ? p.siegePrep : null } as CampaignState;
    return p.version >= 1 && p.version < SAVE_VERSION ? migrateOld(p) : null;
  } catch {
    return null;
  }
}

const NOTE_PREFIX = 'solmar_save_note_';
const summarise = (slot: number, d: CampaignState): SaveSlotSummary => ({
  slot, empty: false, heroName: d.hero.name, clanName: d.clanName, culture: d.hero.culture, appearance: d.hero.appearance, day: d.clock.day, season: d.clock.season, year: d.clock.year,
  gold: d.hero.gold, renown: d.hero.renown, ironman: d.rules.ironman, savedAt: d.savedAt,
});
/** A slip beside each save, so the menu need not open the whole world to show a name. */
function writeSummary(slot: number, s: CampaignState): void {
  localStorage.setItem(`${NOTE_PREFIX}${slot}`, JSON.stringify({ ...summarise(slot, s), savedAt: Date.now() }));
}

export function loadCampaignSlot(slot: number): CampaignState | null {
  try {
    return parseSave(localStorage.getItem(`${SLOT_PREFIX}${slot}`));
  } catch {
    return null;
  }
}

export function listSaveSlots(): SaveSlotSummary[] {
  return Array.from({ length: SLOTS }, (_, slot) => {
    try {
      if (!localStorage.getItem(`${SLOT_PREFIX}${slot}`)) return { slot, empty: true };
      const note = JSON.parse(localStorage.getItem(`${NOTE_PREFIX}${slot}`) ?? 'null') as SaveSlotSummary | null;
      if (note?.heroName) return note;
    } catch { return { slot, empty: true }; }
    const d = loadCampaignSlot(slot);
    return d ? summarise(slot, d) : { slot, empty: true };
  });
}

/** Most recently written save, for Continue. */
export function latestSlot(): number | null {
  const best = listSaveSlots().filter((s) => !s.empty).sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0))[0];
  return best ? best.slot : null;
}

export function deleteSaveSlot(slot: number): void {
  try { localStorage.removeItem(`${SLOT_PREFIX}${slot}`); localStorage.removeItem(`${NOTE_PREFIX}${slot}`); } catch { /* storage blocked */ }
}
