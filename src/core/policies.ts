import LAWS from '../data/db/policies.json';
import type { KingdomDef, SettlementDef } from '../data/types';

export interface PolicyEffect {
  /** Points per day. */
  loyalty: number;
  security: number;
  militia: number;
  prosperity: number;
  /** Influence per day by standing. */
  influenceRuler: number;
  influenceClan: number;
  /** Multipliers as fractions, 0.05 = +5%. */
  tax: number;
  wages: number;
  garrisonWages: number;
  partySize: number;
  production: number;
  armyCost: number;
  /** Denars per day straight to the crown. */
  crownGold: number;
}

export const NO_EFFECT: PolicyEffect = {
  loyalty: 0, security: 0, militia: 0, prosperity: 0, influenceRuler: 0, influenceClan: 0, tax: 0, wages: 0, garrisonWages: 0, partySize: 0, production: 0, armyCost: 0, crownGold: 0,
};

export interface PolicyDef {
  id: string;
  /** -1..1 pull along each axis of rule. */
  authority: number;
  oligarchy: number;
  equality: number;
  effect: Partial<PolicyEffect>;
}

/** Thirty-four laws. Every number here is applied by the daily tick; none is decoration. */
export const POLICIES: PolicyDef[] = [
  { id: 'bailiffs', authority: 0.5, oligarchy: 0.2, equality: -0.3, effect: { security: 1, tax: -0.05, influenceClan: 0.2 } },
  { id: 'crown_duty', authority: 0.8, oligarchy: -0.3, equality: -0.3, effect: { crownGold: 120, tax: 0.05, loyalty: -0.5, security: -0.5 } },
  { id: 'debasement', authority: 0.6, oligarchy: 0, equality: -0.6, effect: { crownGold: 260, prosperity: -3, loyalty: -1 } },
  { id: 'feudal_inheritance', authority: -0.4, oligarchy: 0.9, equality: -0.4, effect: { influenceClan: 0.6, influenceRuler: -0.5, armyCost: 0.1 } },
  { id: 'imperial_towns', authority: 0.7, oligarchy: -0.4, equality: 0.1, effect: { prosperity: 2, loyalty: 0.5, influenceClan: -0.3 } },
  { id: 'magistrates', authority: 0.2, oligarchy: 0.3, equality: 0.4, effect: { security: 1, tax: -0.05 } },
  { id: 'marshals', authority: 0.4, oligarchy: 0.3, equality: -0.1, effect: { armyCost: -0.1, influenceRuler: -0.5, partySize: 0.05 } },
  { id: 'military_coronae', authority: 0, oligarchy: 0.6, equality: 0.1, effect: { influenceClan: 0.4, wages: 0.05, partySize: 0.05 } },
  { id: 'noble_retinues', authority: -0.2, oligarchy: 0.9, equality: -0.5, effect: { partySize: 0.12, influenceClan: -0.4, militia: -0.5 } },
  { id: 'sacred_majesty', authority: 1, oligarchy: -0.6, equality: -0.5, effect: { influenceRuler: 3, influenceClan: -0.5, loyalty: 0.3 } },
  { id: 'senate', authority: -0.6, oligarchy: 1, equality: 0, effect: { influenceClan: 1, influenceRuler: -1 } },
  { id: 'serfdom', authority: 0.4, oligarchy: 0.7, equality: -1, effect: { militia: -1, security: 1, tax: 0.05, loyalty: -1, influenceClan: 0.3 } },
  { id: 'state_monopolies', authority: 0.6, oligarchy: 0.1, equality: -0.2, effect: { crownGold: 180, production: -0.1 } },
  { id: 'war_taxes', authority: 0.7, oligarchy: 0.1, equality: -0.6, effect: { tax: 0.1, prosperity: -2, loyalty: -0.5 } },
  { id: 'trial_by_jury', authority: -0.5, oligarchy: -0.2, equality: 1, effect: { loyalty: 1, security: -0.5, influenceRuler: -0.5 } },
  { id: 'land_grants', authority: -0.2, oligarchy: -0.2, equality: 0.8, effect: { militia: 2, tax: -0.05, garrisonWages: -0.05 } },
  ...LAWS.map((l): PolicyDef => ({ id: l.id, authority: l.a, oligarchy: l.o, equality: l.e, effect: l.fx as Partial<PolicyEffect> })),
];

export const POLICY_MAP: Record<string, PolicyDef> = Object.fromEntries(POLICIES.map((p) => [p.id, p]));

export function policyEffects(kingdom: Pick<KingdomDef, 'policies'> | undefined): PolicyEffect {
  const out = { ...NO_EFFECT };
  kingdom?.policies.forEach((id) => {
    const e = POLICY_MAP[id]?.effect;
    if (e) (Object.keys(e) as (keyof PolicyEffect)[]).forEach((k) => { out[k] += e[k] ?? 0; });
  });
  return out;
}

/** Where a realm stands between crown, council and commons, -1..1 on each axis. */
export function realmAxes(kingdom: Pick<KingdomDef, 'policies'>): { authority: number; oligarchy: number; equality: number } {
  const ps = kingdom.policies.map((id) => POLICY_MAP[id]).filter(Boolean);
  const mean = (k: 'authority' | 'oligarchy' | 'equality'): number => (ps.length ? ps.reduce((s, p) => s + p[k], 0) / ps.length : 0);
  return { authority: mean('authority'), oligarchy: mean('oligarchy'), equality: mean('equality') };
}

export const TAX_RATE: Record<SettlementDef['taxLevel'], { tax: number; loyalty: number; prosperity: number }> = {
  low: { tax: 0.6, loyalty: 1, prosperity: 2 },
  normal: { tax: 1, loyalty: 0, prosperity: 0 },
  high: { tax: 1.45, loyalty: -1.5, prosperity: -3 },
};
