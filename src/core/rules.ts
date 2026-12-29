import type { CampaignRules, RulePreset } from '../data/types';

export const RULE_PRESETS: Record<Exclude<RulePreset, 'custom'>, CampaignRules> = {
  freebooter: { preset: 'freebooter', damageToPlayer: 0.25, damageToFriends: 0.5, combatAI: 'normal', blocking: 'auto', friendlyFire: 0, recruitment: 'easy', mapSpeedBonus: 0.1, heroDeath: 'disabled', ironman: false },
  warrior: { preset: 'warrior', damageToPlayer: 0.5, damageToFriends: 0.75, combatAI: 'veteran', blocking: 'auto', friendlyFire: 0.5, recruitment: 'medium', mapSpeedBonus: 0.05, heroDeath: 'reduced', ironman: false },
  bannerlord: { preset: 'bannerlord', damageToPlayer: 1, damageToFriends: 1, combatAI: 'master', blocking: 'manual', friendlyFire: 1, recruitment: 'hard', mapSpeedBonus: 0, heroDeath: 'realistic', ironman: false },
};

/** Changing any single rule leaves the preset; matching one again returns to it. */
export function withRule<K extends keyof CampaignRules>(rules: CampaignRules, key: K, value: CampaignRules[K]): CampaignRules {
  const next: CampaignRules = { ...rules, [key]: value };
  const same = (Object.values(RULE_PRESETS) as CampaignRules[]).find((p) =>
    (Object.keys(p) as (keyof CampaignRules)[]).every((k) => k === 'preset' || k === 'ironman' || p[k] === next[k])
  );
  next.preset = same ? same.preset : 'custom';
  return next;
}
