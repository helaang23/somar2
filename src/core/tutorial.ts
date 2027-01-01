import type { CampaignState } from '../data/types';
import { gainRenown, grantHeroXp, log } from './gameState';

/** Things the player can do that the guided opening listens for. */
export type TutorialEvent = 'swing' | 'block' | 'camera' | 'sparWon' | 'enterPlace' | 'openMarket' | 'buyFood' | 'recruit' | 'winBandits' | 'claimLoot' | 'equip' | 'sell' | 'tavern' | 'clanScreen';
export interface TutorialStep {
  id: string;
  /** Each goal: event and how often. All must be met, unless `any` says one is enough. */
  goals: { on: TutorialEvent; n: number }[];
  any?: boolean;
  reward: { gold: number; renown: number; xp: number };
  /** `data-tut` names of the controls to ring, first visible one wins. */
  highlight: string[];
}
export const TUTORIAL: TutorialStep[] = [
  { id: 'yard', goals: [{ on: 'swing', n: 2 }, { on: 'block', n: 1 }, { on: 'camera', n: 1 }], reward: { gold: 40, renown: 1, xp: 40 }, highlight: ['tut-yard'] },
  { id: 'market', goals: [{ on: 'enterPlace', n: 1 }, { on: 'openMarket', n: 1 }, { on: 'buyFood', n: 1 }], reward: { gold: 40, renown: 1, xp: 30 }, highlight: ['buy-food', 'open-market', 'enter-near'] },
  { id: 'recruit', goals: [{ on: 'recruit', n: 3 }], reward: { gold: 60, renown: 1, xp: 40 }, highlight: ['hire', 'open-recruit', 'enter-near'] },
  { id: 'hunt', goals: [{ on: 'winBandits', n: 1 }, { on: 'claimLoot', n: 1 }], reward: { gold: 80, renown: 3, xp: 80 }, highlight: ['claim-loot', 'attack-party', 'hunt-near', 'leave-town'] },
  { id: 'gear', goals: [{ on: 'equip', n: 1 }, { on: 'sell', n: 1 }], reward: { gold: 60, renown: 1, xp: 40 }, highlight: ['equip', 'sell', 'open-inventory', 'enter-near'] },
  { id: 'clan', goals: [{ on: 'tavern', n: 1 }, { on: 'clanScreen', n: 1 }], reward: { gold: 100, renown: 4, xp: 80 }, highlight: ['open-tavern', 'open-clan', 'enter-near'] },
];
export const goalDone = (s: CampaignState, g: { on: TutorialEvent; n: number }): boolean => (s.tutorial.flags[g.on] ?? 0) >= g.n;
export const stepDone = (s: CampaignState, i: number): boolean => { const st = TUTORIAL[i]; return !!st && (st.any ? st.goals.some((g) => goalDone(s, g)) : st.goals.every((g) => goalDone(s, g))); };
/** Winning the bout covers everything the yard teaches. */
export function tutorialEvent(s: CampaignState, e: TutorialEvent, n = 1): boolean {
  const t = s.tutorial;
  if (!t.active || t.step >= TUTORIAL.length) return false;
  t.flags[e] = (t.flags[e] ?? 0) + n;
  if (e === 'sparWon' && t.step === 0) TUTORIAL[0].goals.forEach((g) => { t.flags[g.on] = g.n; });
  let moved = false;
  while (t.step < TUTORIAL.length && stepDone(s, t.step)) {
    const r = TUTORIAL[t.step].reward;
    s.hero.gold += r.gold;
    gainRenown(s, r.renown);
    grantHeroXp(s, r.xp);
    log(s, 'log.tutorial', { n: t.step + 1, g: r.gold });
    t.done.push(t.step);
    t.step++;
    moved = true;
  }
  if (t.step >= TUTORIAL.length) t.active = false;
  return moved;
}
export function skipTutorial(s: CampaignState): void { s.tutorial.active = false; }
export function restartTutorial(s: CampaignState): void { s.tutorial = { active: true, step: 0, collapsed: false, flags: {}, done: [] }; }
