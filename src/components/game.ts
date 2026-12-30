import { createContext, useContext } from 'react';
import type { SolmarEngine } from '../game/SolmarEngine';
import type { TutorialEvent } from '../core/tutorial';
import type { ActiveBattleSetup, CampaignState, GameSettings, Msg } from '../data/types';

/** Everything the player can open from the map or a settlement. */
export type Panel =
  | 'town' | 'market' | 'inventory' | 'notables' | 'tavern' | 'arena' | 'forge' | 'keep' | 'port' | 'quarter' | 'walk'
  | 'character' | 'party' | 'clan' | 'kingdom' | 'dynasty' | 'quests' | 'encyclopedia';
export type HelpTopic = 'map' | 'town' | 'battle' | 'siege' | 'naval' | 'inventory' | 'character' | 'party' | 'clan' | 'kingdom' | 'dynasty' | 'forge' | 'arena' | 'dialogue' | 'port' | 'notables' | 'tavern' | 'quests' | 'encyclopedia' | 'creation' | 'walk' | 'keep' | 'quarter' | 'settings';
export type FightKind = 'encounter' | 'siege' | 'practice' | 'tournament' | 'duel' | 'brawl' | 'yard' | 'alley' | 'prison' | 'boss' | 'quick';

/** Notoriety earned by an open fight for a captive; a silent rescue costs a third of it. */
export const RESCUE_CRIME = 24;

export interface Game {
  s: CampaignState;
  engine: SolmarEngine | null;
  settings: GameSettings;
  setSettings: (patch: Partial<GameSettings>) => void;
  /** Changes a private copy of the campaign; a returned message is shown, and an `err.` one means nothing was done. */
  act: (fn: (d: CampaignState) => Msg | null | undefined | void, done?: Msg) => boolean;
  tut: (e: TutorialEvent, n?: number) => void;
  panel: Panel | null;
  arg: string | null;
  open: (p: Panel | null, arg?: string) => void;
  back: () => void;
  say: (m: Msg, tone?: 'good' | 'bad' | 'info') => void;
  help: (topic: HelpTopic) => void;
  talk: (heroId: string, ctx?: { partyId?: string; settlementId?: string; forced?: boolean }) => void;
  fight: (setup: ActiveBattleSetup, kind: FightKind, extra?: { heroId?: string; bet?: number; odds?: number }) => void;
  /** Lends the 3D stage to a tab of a screen that otherwise stands over the map. */
  studio: (on: boolean) => void;
  system: () => void;
  quickSave: () => void;
  /** Runs one day of the world on a draft. */
  passDay: (d: CampaignState) => void;
  /** Opens the training yard of the guided opening. */
  yard: () => void;
  /** A fight is running, so nothing else may start. */
  busy: boolean;
}
export const GameContext = createContext<Game | null>(null);
export const useGame = (): Game => useContext(GameContext)!;
