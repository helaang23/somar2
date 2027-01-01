import PLACES from './db/settlements.json';
import ROAMERS from './db/wanderers.json';
import type { CompanionDef, CultureId, EquipSlot, KingdomId, SettlementDef } from './types';

export * from './terrain';

interface PlaceRow { id: string; name: string; type: SettlementDef['type']; realm: string; culture: string; biome: string; x: number; z: number; parent?: string; goods: string[]; yard: number; prosperity: number; notables: { name: string; gender: 'male' | 'female'; role: string }[] }
const built = (ids: [string, number][]): SettlementDef['buildings'] => ids.map(([id, level]) => ({ id, name: id, level, maxLevel: 3 }));
const CIVIC: Record<CultureId, string> = { aurelia: 'forum', brevand: 'stables', qazari: 'bazaar', gaeloc: 'fletcher', volgrad: 'hall', khorgan: 'stables', skarheim: 'hall' };
/** Fiefs start from their size: a rich town has better walls, a deeper garrison and more to govern. */
function expand(p: PlaceRow, i: number): SettlementDef {
  const culture = p.culture as CultureId;
  const rich = Math.max(0, Math.min(1, (p.prosperity - 3200) / 2400));
  const town = p.type === 'town' || p.type === 'port';
  return {
    id: p.id, name: p.name, formerNames: [], type: p.type, ownerKingdom: p.realm as KingdomId, originalCulture: culture, biome: p.biome as SettlementDef['biome'], x: p.x, z: p.z, prosperity: p.prosperity,
    garrison: town ? Math.round(390 + rich * 190) : p.type === 'castle' ? 170 + (i % 5) * 14 : 0, militia: town ? Math.round(130 + rich * 80) : p.type === 'castle' ? 70 : 40, food: town ? 100 : 60, security: town ? 66 + (i % 9) : 70, loyalty: 68 + (i % 7), taxLevel: 'normal', shipyardLevel: p.yard,
    boundVillageIds: (PLACES as PlaceRow[]).filter((v) => v.parent === p.id).map((v) => v.id), ...(p.parent ? { parentSettlementId: p.parent } : {}), localGoods: [...p.goods],
    buildings: p.type === 'village' ? [] : built(town
      ? [['walls', 1 + Math.round(rich * 2)], ['barracks', 1 + Math.round(rich)], ['militia_grounds', i % 3 ? 1 : 0], ['granary', 1 + Math.round(rich)], [CIVIC[culture], 1], ['market', Math.round(rich * 2)], ['fairground', i % 2], ['aqueduct', i % 3 === 1 ? 1 : 0], ['waterworks', i % 4 === 2 ? 1 : 0], ...(p.yard ? [['shipyard', p.yard] as [string, number]] : [])]
      : [['walls', 1 + (i % 3 === 0 ? 1 : 0)], ['barracks', 1], ['militia_grounds', i % 2], ['granary', 1], ['waterworks', 0], ...(p.yard ? [['shipyard', p.yard] as [string, number]] : [])]),
    notables: p.notables.map((n, k) => ({ id: `not_${p.id}_${k + 1}`, name: n.name, role: n.role, power: (town ? 130 : 60) + ((i * 37 + k * 53) % 90), relation: 0, gender: n.gender })),
  };
}
export const INITIAL_SETTLEMENTS: SettlementDef[] = (PLACES as PlaceRow[]).map(expand);

const FIRST_FIVE: CompanionDef[] = [
  {
    id: 'cmp_lyra', name: 'Lyra', epithet: 'the Willow', culture: 'gaeloc', gender: 'female',
    cost: 420, role: null, recruited: false, level: 8,
    skills: { medicine: 82, scouting: 54, bow: 68, charm: 48 },
    bio: 'A former highland healer who knows every herb and hidden forest trail from Dun Cairn to Valtaris.',
    leadingSubParty: false, relation: 0,
    loadout: { body: 'body_brigandine', head: 'helm_nasal', weapon0: 'bow_yew', weapon1: 'dagger_imperial' },
  },
  {
    id: 'cmp_marius', name: 'Marius', epithet: 'the Ledger', culture: 'aurelia', gender: 'male',
    cost: 480, role: null, recruited: false, level: 9,
    skills: { steward: 88, trade: 72, one_handed: 56, leadership: 62 },
    bio: 'Once chief clerk to Emperor Valerius V. No one stretches Denars or rations further.',
    leadingSubParty: false, relation: 0,
    loadout: { body: 'body_hauberk', head: 'helm_nasal', weapon0: 'spathion_plain', weapon1: 'shield_heater' },
  },
  {
    id: 'cmp_zayd', name: 'Zayd', epithet: 'of the Dunes', culture: 'qazari', gender: 'male',
    cost: 540, role: null, recruited: false, level: 10,
    skills: { scouting: 86, riding: 78, throwing: 74, tactics: 64 },
    bio: 'Caravan outrider who outran three corsair ambushes along Sahran Bay.',
    leadingSubParty: false, relation: 0,
    loadout: { body: 'body_brigandine', head: 'helm_turban', weapon0: 'scimitar_qazari', weapon1: 'javelin_qazari' },
  },
  {
    id: 'cmp_ingrid', name: 'Ingrid', epithet: 'the Plank-Wright', culture: 'skarheim', gender: 'female',
    cost: 580, role: null, recruited: false, level: 10,
    skills: { engineering: 84, smithing: 72, one_handed: 70, athletics: 66 },
    bio: 'Master builder of raven-prowed drakkars, battering rams, and reinforced siege towers.',
    leadingSubParty: false, relation: 0,
    loadout: { body: 'body_hauberk', head: 'helm_spangen', weapon0: 'axe_skarheim', weapon1: 'shield_raven' },
  },
  {
    id: 'cmp_kadan', name: 'Qadan', epithet: 'the Swift-String', culture: 'khorgan', gender: 'male',
    cost: 620, role: null, recruited: false, level: 11,
    skills: { bow: 86, riding: 88, tactics: 70, roguery: 58 },
    bio: 'An exiled steppe hunter seeking a banner bold enough to challenge the Great Khan.',
    leadingSubParty: false, relation: 0,
    loadout: { body: 'body_brigandine', head: 'helm_nasal', weapon0: 'bow_steppe', weapon1: 'scimitar_qazari' },
  },
];

interface RoamerRow { id: string; name: string; gender: string; culture: string; epithet: string[]; bio: string[]; level: number; naval: boolean; skills: Record<string, number>; cost: number; loadout: Record<string, string> }
/** Seventy-eight wanderers: the five who were always here, sixty-two more by land, eleven by sea. */
export const INITIAL_COMPANIONS: CompanionDef[] = [...FIRST_FIVE, ...(ROAMERS as unknown as RoamerRow[]).map((w): CompanionDef => ({
  id: w.id, name: w.name, epithet: w.epithet[0], culture: w.culture as CultureId, gender: w.gender as 'male' | 'female', cost: w.cost, role: null, recruited: false, level: w.level, skills: w.skills as CompanionDef['skills'], bio: w.bio[0], leadingSubParty: false, relation: 0,
  loadout: w.loadout as Partial<Record<EquipSlot, string>>, ...(w.naval ? { naval: true } : {}),
}))];
/** Bynames and words of every wanderer, for the translation table. */
export const WANDERER_TEXT: Record<string, readonly [string, string]> = Object.fromEntries((ROAMERS as unknown as RoamerRow[]).flatMap((w) => [[`companion.epithet.${w.id}`, [w.epithet[0], w.epithet[1]] as const], [`companion.bio.${w.id}`, [w.bio[0], w.bio[1]] as const]]));
