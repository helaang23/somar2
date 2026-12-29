import type { CampaignState, GameSettings } from '../data/types';

const SAVE_VERSION = 1;
const SETTINGS_KEY = 'solmar_settings_v1';
const SLOT_PREFIX = 'solmar_save_slot_';

export const DEFAULT_HUD_ELEMENTS: GameSettings['hudElements'] = {
  joystick: { x: 14, y: 18, scale: 1, opacity: 0.72 },
  attack: { x: 14, y: 20, scale: 1.05, opacity: 0.85 },
  block: { x: 26, y: 14, scale: 0.95, opacity: 0.8 },
  jump: { x: 10, y: 36, scale: 0.85, opacity: 0.75 },
  kick: { x: 24, y: 30, scale: 0.85, opacity: 0.75 },
  weaponArc: { x: 16, y: 44, scale: 0.9, opacity: 0.8 },
  command: { x: 50, y: 12, scale: 0.95, opacity: 0.85 },
};

export const DEFAULT_SETTINGS: GameSettings = {
  quality: 'auto',
  fpsTarget: 60,
  timeMood: 'golden',
  autoTimeCycle: false,
  masterVolume: 0.75,
  sfxVolume: 0.85,
  musicVolume: 0.45,
  muted: false,
  autoBlockAssist: true,
  forceMobileHud: false,
  leftHanded: false,
  simpleTapAttack: true,
  showSquadBanners: true,
  showTelemetry: true,
  warSailsNaval: true,
  csmShadows: true,
  grassDensity: 1,
  windStrength: 1,
  dustMotes: true,
  forceProcedural: false,
  planarReflections: true,
  bloom: true,
  volumetricLight: true,
  colorGrading: true,
  hudElements: DEFAULT_HUD_ELEMENTS,
};

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS, hudElements: { ...DEFAULT_HUD_ELEMENTS } };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      hudElements: { ...DEFAULT_HUD_ELEMENTS, ...(parsed.hudElements || {}) },
    };
  } catch {
    return { ...DEFAULT_SETTINGS, hudElements: { ...DEFAULT_HUD_ELEMENTS } };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage quota or privacy mode fallback
  }
}

export interface SaveSlotSummary {
  slot: number;
  empty: boolean;
  heroName?: string;
  slotName?: string;
  day?: number;
  season?: number;
  year?: number;
  gold?: number;
  savedAt?: number;
}

export function saveCampaignSlot(slot: number, state: CampaignState): boolean {
  try {
    const payload: CampaignState = {
      ...state,
      version: SAVE_VERSION,
      savedAt: Date.now(),
    };
    localStorage.setItem(`${SLOT_PREFIX}${slot}`, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function loadCampaignSlot(slot: number): CampaignState | null {
  try {
    const raw = localStorage.getItem(`${SLOT_PREFIX}${slot}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CampaignState;
    if (!parsed || parsed.version !== SAVE_VERSION || !parsed.hero) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function listSaveSlots(): SaveSlotSummary[] {
  const slots: SaveSlotSummary[] = [];
  for (let i = 0; i < 4; i++) {
    const data = loadCampaignSlot(i);
    if (!data) {
      slots.push({ slot: i, empty: true });
    } else {
      slots.push({
        slot: i,
        empty: false,
        heroName: data.hero.name,
        slotName: data.slotName || (i === 0 ? 'Auto-Save' : `Campaign ${i}`),
        day: data.clock.day,
        season: data.clock.season,
        year: data.clock.year,
        gold: data.hero.gold,
        savedAt: data.savedAt,
      });
    }
  }
  return slots;
}

export function hasAnySave(): boolean {
  return listSaveSlots().some((s) => !s.empty);
}

export function deleteSaveSlot(slot: number): void {
  try {
    localStorage.removeItem(`${SLOT_PREFIX}${slot}`);
  } catch {
    // ignore
  }
}
