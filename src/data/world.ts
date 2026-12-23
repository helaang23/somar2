import type { BiomeType, CompanionDef, QuestDef, SettlementDef } from './types';

// World map dimensions: -140..+140 on X and Z (sea around perimeter)
export const WORLD_HALF_SIZE = 140;
export const SEA_LEVEL = 0.0;

/**
 * Deterministic terrain height function for Benua Solmar campaign map.
 * Central highlands + Aurelian basin + southern Qazari desert + western Brevand valleys
 * + northern Volgrad snow plains + northeastern Khorgan steppe + northwestern Skarheim fjords.
 */
export function getCampaignHeight(x: number, z: number): number {
  const r = Math.hypot(x * 0.92, z * 1.05);
  // Continent falloff into sea
  const coastEdge = 112 + Math.sin(x * 0.065) * 8 + Math.cos(z * 0.075) * 7 + Math.sin((x + z) * 0.04) * 5;
  if (r > coastEdge + 12) return -3.2;

  const landMask = Math.max(0, Math.min(1, (coastEdge + 6 - r) / 18));

  // Cut a scenic inland sea/bay between Aurelia South and Qazari
  const bayDist = Math.hypot((x - 4) * 0.85, (z - 54) * 1.25);
  const bayCarve = Math.max(0, 1 - bayDist / 26) * 5.2;

  // Northern fjord inlets near Skarheim
  const fjordCarve =
    x < -25 && z < -48
      ? Math.max(0, Math.sin(x * 0.22 + z * 0.14) * 2.2) * Math.max(0, (-z - 48) / 36)
      : 0;

  // Base undulating topography
  const hills =
    Math.sin(x * 0.055) * Math.cos(z * 0.055) * 2.2 +
    Math.sin(x * 0.12 + 1.2) * Math.cos(z * 0.09 - 0.5) * 1.1 +
    Math.sin((x - z) * 0.045) * 1.6;

  // Mountain spine between Gaeloc/Brevand and Aurelia/Volgrad
  const ridge1 = Math.exp(-Math.pow((x + 26 + Math.sin(z * 0.08) * 6) / 10, 2)) * Math.exp(-Math.pow((z + 8) / 42, 2)) * 9.5;
  const ridge2 = Math.exp(-Math.pow((x - 40 + Math.cos(z * 0.07) * 5) / 12, 2)) * Math.exp(-Math.pow((z + 18) / 34, 2)) * 8.0;
  const ridge3 = Math.exp(-Math.pow((x + 6) / 28, 2)) * Math.exp(-Math.pow((z + 40) / 8, 2)) * 7.5;

  const h = (1.6 + hills * 0.85 + ridge1 + ridge2 + ridge3) * landMask - (1 - landMask) * 3.0 - bayCarve - fjordCarve;
  return h;
}

export function getCampaignBiome(x: number, z: number): BiomeType {
  const h = getCampaignHeight(x, z);
  if (h < SEA_LEVEL + 0.15) return 'sea';
  if (h < SEA_LEVEL + 0.9) return 'coast';
  if (h > 5.8) return 'mountain';
  if (z < -38 && x > -28) return 'snow';
  if (z > 42 && x > -18) return 'desert';
  if (x < -30 && z > -24 && z < 34) return 'forest';
  return 'meadow';
}

export function getBattleTerrainHeight(x: number, z: number, biome: BiomeType): number {
  const gentle =
    Math.sin(x * 0.045) * Math.cos(z * 0.05) * (biome === 'mountain' ? 2.4 : biome === 'desert' ? 1.3 : 1.0) +
    Math.sin((x + z) * 0.025) * 0.8;
  const valleyBowl = Math.max(0, (Math.hypot(x, z) - 55) * 0.08);
  return gentle + valleyBowl;
}

export const INITIAL_SETTLEMENTS: SettlementDef[] = [
  // Northern Aurelia
  {
    id: 'town_ostia', name: 'Ostia Forum', formerNames: [], type: 'town',
    ownerKingdom: 'aurelia_north', originalCulture: 'aurelia', biome: 'meadow',
    x: 4, z: -18, prosperity: 5400, garrison: 280, militia: 185, food: 18, security: 74, loyalty: 68,
    taxLevel: 'normal', shipyardLevel: 0, boundVillageIds: ['vil_ostia_1', 'vil_ostia_2'],
    localGoods: ['Olives', 'Grain', 'Iron Ore'],
    buildings: [
      { id: 'walls', name: 'Curtain Walls', level: 2, maxLevel: 3 },
      { id: 'granary', name: 'Granary', level: 2, maxLevel: 3 },
      { id: 'forum', name: 'Senate Forum', level: 2, maxLevel: 3 },
      { id: 'barracks', name: 'Legion Barracks', level: 2, maxLevel: 3 },
    ],
    notables: [
      { id: 'not_ostia_1', name: 'Senator Lucius', role: 'Archon', power: 240, relation: 12 },
      { id: 'not_ostia_2', name: 'Master Corvus', role: 'Artisan', power: 145, relation: 6 },
      { id: 'not_ostia_3', name: 'Aemilia Trade-Wise', role: 'Merchant', power: 180, relation: 15 },
    ],
    governorName: 'Senator Lucius',
  },
  {
    id: 'vil_ostia_1', name: 'Valeriana', formerNames: [], type: 'village',
    ownerKingdom: 'aurelia_north', originalCulture: 'aurelia', biome: 'meadow',
    x: -6, z: -24, prosperity: 480, garrison: 0, militia: 45, food: 12, security: 65, loyalty: 70,
    taxLevel: 'normal', shipyardLevel: 0, boundVillageIds: [], parentSettlementId: 'town_ostia',
    localGoods: ['Grain'], buildings: [], notables: [{ id: 'not_vo1', name: 'Elder Marcus', role: 'Headman', power: 90, relation: 8 }],
  },
  {
    id: 'vil_ostia_2', name: 'Oliveto', formerNames: [], type: 'village',
    ownerKingdom: 'aurelia_north', originalCulture: 'aurelia', biome: 'meadow',
    x: 16, z: -12, prosperity: 510, garrison: 0, militia: 42, food: 14, security: 66, loyalty: 68,
    taxLevel: 'normal', shipyardLevel: 0, boundVillageIds: [], parentSettlementId: 'town_ostia',
    localGoods: ['Olives'], buildings: [], notables: [{ id: 'not_vo2', name: 'Headman Gaius', role: 'Headman', power: 85, relation: 5 }],
  },

  // Southern Aurelia (Port!)
  {
    id: 'town_pethra', name: 'Pethra Harbor', formerNames: [], type: 'port',
    ownerKingdom: 'aurelia_south', originalCulture: 'aurelia', biome: 'coast',
    x: 10, z: 24, prosperity: 6150, garrison: 310, militia: 210, food: 21, security: 78, loyalty: 74,
    taxLevel: 'normal', shipyardLevel: 3, boundVillageIds: ['vil_pethra_1'],
    localGoods: ['Olives', 'Amber Silk', 'Fish'],
    buildings: [
      { id: 'walls', name: 'Sea Walls', level: 3, maxLevel: 3 },
      { id: 'granary', name: 'Granary', level: 2, maxLevel: 3 },
      { id: 'shipyard', name: 'Imperial Shipyard', level: 3, maxLevel: 3 },
      { id: 'market', name: 'Harbor Market', level: 2, maxLevel: 3 },
    ],
    notables: [
      { id: 'not_pethra_1', name: 'Admiral Octavia', role: 'Port Warden', power: 260, relation: 14 },
      { id: 'not_pethra_2', name: 'Merchant Darius', role: 'Merchant', power: 195, relation: 10 },
      { id: 'not_pethra_3', name: 'Lady Sabina', role: 'Notable', power: 165, relation: 18 },
    ],
    governorName: 'Admiral Octavia',
  },
  {
    id: 'vil_pethra_1', name: 'Solmaris Quay', formerNames: [], type: 'village',
    ownerKingdom: 'aurelia_south', originalCulture: 'aurelia', biome: 'coast',
    x: 24, z: 28, prosperity: 540, garrison: 0, militia: 48, food: 16, security: 70, loyalty: 75,
    taxLevel: 'normal', shipyardLevel: 0, boundVillageIds: [], parentSettlementId: 'town_pethra',
    localGoods: ['Fish'], buildings: [], notables: [{ id: 'not_vp1', name: 'Fisher Flavio', role: 'Headman', power: 82, relation: 10 }],
  },

  // Western Aurelia
  {
    id: 'town_voren', name: 'Voren Citadel', formerNames: [], type: 'castle',
    ownerKingdom: 'aurelia_west', originalCulture: 'aurelia', biome: 'meadow',
    x: -18, z: 12, prosperity: 3800, garrison: 240, militia: 150, food: 15, security: 72, loyalty: 66,
    taxLevel: 'normal', shipyardLevel: 0, boundVillageIds: ['vil_voren_1'],
    localGoods: ['Iron Ore', 'Grain'],
    buildings: [
      { id: 'walls', name: 'Keep Walls', level: 2, maxLevel: 3 },
      { id: 'barracks', name: 'Veteran Barracks', level: 3, maxLevel: 3 },
      { id: 'granary', name: 'Granary', level: 1, maxLevel: 3 },
    ],
    notables: [
      { id: 'not_voren_1', name: 'Tribune Sextus', role: 'Commander', power: 210, relation: 10 },
      { id: 'not_voren_2', name: 'Smith Valeria', role: 'Artisan', power: 135, relation: 16 },
    ],
  },
  {
    id: 'vil_voren_1', name: 'Ferro Camp', formerNames: [], type: 'village',
    ownerKingdom: 'aurelia_west', originalCulture: 'aurelia', biome: 'mountain',
    x: -28, z: 18, prosperity: 440, garrison: 0, militia: 38, food: 11, security: 60, loyalty: 64,
    taxLevel: 'normal', shipyardLevel: 0, boundVillageIds: [], parentSettlementId: 'town_voren',
    localGoods: ['Iron Ore'], buildings: [], notables: [{ id: 'not_vv1', name: 'Foreman Titus', role: 'Headman', power: 78, relation: 4 }],
    hasBanditHideoutNearby: true,
  },

  // Brevand
  {
    id: 'town_meroc', name: 'Meroc Keep', formerNames: [], type: 'port',
    ownerKingdom: 'brevand', originalCulture: 'brevand', biome: 'meadow',
    x: -64, z: 22, prosperity: 5820, garrison: 295, militia: 190, food: 20, security: 76, loyalty: 71,
    taxLevel: 'normal', shipyardLevel: 2, boundVillageIds: ['vil_meroc_1'],
    localGoods: ['Grain', 'Hides', 'Iron Ore'],
    buildings: [
      { id: 'walls', name: 'Stone Ramparts', level: 2, maxLevel: 3 },
      { id: 'shipyard', name: 'Roundship Yard', level: 2, maxLevel: 3 },
      { id: 'fairground', name: 'Tournament Grounds', level: 2, maxLevel: 3 },
    ],
    notables: [
      { id: 'not_meroc_1', name: 'Baron Bertrand', role: 'Noble', power: 230, relation: 8 },
      { id: 'not_meroc_2', name: 'Lady Isolde', role: 'Lady', power: 185, relation: 18 },
      { id: 'not_meroc_3', name: 'Guildmaster Henri', role: 'Merchant', power: 165, relation: 12 },
    ],
  },
  {
    id: 'vil_meroc_1', name: 'Alden Mill', formerNames: [], type: 'village',
    ownerKingdom: 'brevand', originalCulture: 'brevand', biome: 'meadow',
    x: -54, z: 32, prosperity: 520, garrison: 0, militia: 46, food: 15, security: 69, loyalty: 74,
    taxLevel: 'normal', shipyardLevel: 0, boundVillageIds: [], parentSettlementId: 'town_meroc',
    localGoods: ['Grain'], buildings: [], notables: [{ id: 'not_vm1', name: 'Miller Geoff', role: 'Headman', power: 88, relation: 9 }],
  },

  // Qazari (Desert Port!)
  {
    id: 'town_qazar', name: 'Al-Qazar Bazaar', formerNames: [], type: 'port',
    ownerKingdom: 'qazari', originalCulture: 'qazari', biome: 'desert',
    x: 42, z: 58, prosperity: 6600, garrison: 270, militia: 175, food: 19, security: 80, loyalty: 75,
    taxLevel: 'normal', shipyardLevel: 3, boundVillageIds: ['vil_qazar_1'],
    localGoods: ['Amber Silk', 'Olives', 'Fish'],
    buildings: [
      { id: 'bazaar', name: 'Grand Bazaar', level: 3, maxLevel: 3 },
      { id: 'shipyard', name: 'Lateen Shipyard', level: 3, maxLevel: 3 },
      { id: 'walls', name: 'Sandstone Bastion', level: 2, maxLevel: 3 },
    ],
    notables: [
      { id: 'not_qaz_1', name: 'Emir Salim', role: 'Merchant Prince', power: 255, relation: 14 },
      { id: 'not_qaz_2', name: 'Sultana Layla', role: 'Court Scholar', power: 220, relation: 20 },
      { id: 'not_qaz_3', name: 'Master Farid', role: 'Artisan', power: 155, relation: 11 },
    ],
  },
  {
    id: 'vil_qazar_1', name: 'Oasis Zahir', formerNames: [], type: 'village',
    ownerKingdom: 'qazari', originalCulture: 'qazari', biome: 'desert',
    x: 56, z: 48, prosperity: 560, garrison: 0, militia: 40, food: 15, security: 72, loyalty: 76,
    taxLevel: 'normal', shipyardLevel: 0, boundVillageIds: [], parentSettlementId: 'town_qazar',
    localGoods: ['Amber Silk'], buildings: [], notables: [{ id: 'not_vq1', name: 'Sheikh Omar', role: 'Headman', power: 92, relation: 12 }],
  },

  // Gaeloc
  {
    id: 'town_dorn', name: 'Dun-Dorn', formerNames: [], type: 'town',
    ownerKingdom: 'gaeloc', originalCulture: 'gaeloc', biome: 'forest',
    x: -54, z: -12, prosperity: 5100, garrison: 250, militia: 210, food: 17, security: 72, loyalty: 76,
    taxLevel: 'normal', shipyardLevel: 1, boundVillageIds: ['vil_dorn_1'],
    localGoods: ['Timber', 'Wool', 'Hides'],
    buildings: [
      { id: 'walls', name: 'Cedar Palisade', level: 2, maxLevel: 3 },
      { id: 'fletcher', name: 'Longbow Hall', level: 3, maxLevel: 3 },
      { id: 'granary', name: 'Granary', level: 2, maxLevel: 3 },
    ],
    notables: [
      { id: 'not_dorn_1', name: 'Chieftain Torin', role: 'Highland Lord', power: 215, relation: 11 },
      { id: 'not_dorn_2', name: 'Lady Maeve', role: 'Seer', power: 190, relation: 16 },
    ],
  },
  {
    id: 'vil_dorn_1', name: 'Rowan Glade', formerNames: [], type: 'village',
    ownerKingdom: 'gaeloc', originalCulture: 'gaeloc', biome: 'forest',
    x: -44, z: -24, prosperity: 490, garrison: 0, militia: 54, food: 13, security: 68, loyalty: 79,
    taxLevel: 'normal', shipyardLevel: 0, boundVillageIds: [], parentSettlementId: 'town_dorn',
    localGoods: ['Timber'], buildings: [], notables: [{ id: 'not_vd1', name: 'Elder Ronan', role: 'Headman', power: 86, relation: 12 }],
    hasBanditHideoutNearby: true,
  },

  // Volgrad
  {
    id: 'town_volgrad', name: 'Volgrad Hold', formerNames: [], type: 'port',
    ownerKingdom: 'volgrad', originalCulture: 'volgrad', biome: 'snow',
    x: 18, z: -60, prosperity: 4950, garrison: 300, militia: 195, food: 22, security: 75, loyalty: 70,
    taxLevel: 'normal', shipyardLevel: 2, boundVillageIds: ['vil_vol_1'],
    localGoods: ['Grain', 'Timber', 'Hides'],
    buildings: [
      { id: 'walls', name: 'Frost Bastion', level: 3, maxLevel: 3 },
      { id: 'shipyard', name: 'Ice-Lodya Dock', level: 2, maxLevel: 3 },
      { id: 'granary', name: 'Winter Granary', level: 3, maxLevel: 3 },
    ],
    notables: [
      { id: 'not_vol_1', name: 'Boyar Yuri', role: 'Druzhina Chief', power: 235, relation: 8 },
      { id: 'not_vol_2', name: 'Boyarina Katya', role: 'Notable', power: 180, relation: 14 },
    ],
  },
  {
    id: 'vil_vol_1', name: 'Belov Timber', formerNames: [], type: 'village',
    ownerKingdom: 'volgrad', originalCulture: 'volgrad', biome: 'snow',
    x: 6, z: -52, prosperity: 465, garrison: 0, militia: 46, food: 18, security: 67, loyalty: 72,
    taxLevel: 'normal', shipyardLevel: 0, boundVillageIds: [], parentSettlementId: 'town_volgrad',
    localGoods: ['Grain'], buildings: [], notables: [{ id: 'not_vv2', name: 'Elder Oleg', role: 'Headman', power: 82, relation: 7 }],
  },

  // Khorgan
  {
    id: 'town_urkhun', name: 'Urkhun Ordu', formerNames: [], type: 'town',
    ownerKingdom: 'khorgan', originalCulture: 'khorgan', biome: 'meadow',
    x: 66, z: -12, prosperity: 5300, garrison: 265, militia: 170, food: 18, security: 71, loyalty: 69,
    taxLevel: 'normal', shipyardLevel: 0, boundVillageIds: ['vil_urk_1'],
    localGoods: ['Wool', 'Hides', 'Amber Silk'],
    buildings: [
      { id: 'walls', name: 'Earthwork Ramparts', level: 2, maxLevel: 3 },
      { id: 'stables', name: 'Royal Steppe Stables', level: 3, maxLevel: 3 },
      { id: 'market', name: 'Horse Bazaar', level: 2, maxLevel: 3 },
    ],
    notables: [
      { id: 'not_urk_1', name: 'Noyan Batu', role: 'Tumen Leader', power: 225, relation: 9 },
      { id: 'not_urk_2', name: 'Begum Alana', role: 'Noble', power: 190, relation: 17 },
    ],
  },
  {
    id: 'vil_urk_1', name: 'Altai Pasture', formerNames: [], type: 'village',
    ownerKingdom: 'khorgan', originalCulture: 'khorgan', biome: 'meadow',
    x: 78, z: -26, prosperity: 510, garrison: 0, militia: 42, food: 16, security: 64, loyalty: 68,
    taxLevel: 'normal', shipyardLevel: 0, boundVillageIds: [], parentSettlementId: 'town_urkhun',
    localGoods: ['Wool'], buildings: [], notables: [{ id: 'not_vu1', name: 'Elder Qadan', role: 'Headman', power: 86, relation: 10 }],
  },

  // Skarheim (Naval stronghold!)
  {
    id: 'town_skarheim', name: 'Skarheim Fjord', formerNames: [], type: 'port',
    ownerKingdom: 'skarheim', originalCulture: 'skarheim', biome: 'snow',
    x: -48, z: -60, prosperity: 5250, garrison: 290, militia: 205, food: 19, security: 73, loyalty: 74,
    taxLevel: 'normal', shipyardLevel: 3, boundVillageIds: ['vil_skar_1'],
    localGoods: ['Fish', 'Timber', 'Iron Ore'],
    buildings: [
      { id: 'shipyard', name: 'Raven Drakkar Yard', level: 3, maxLevel: 3 },
      { id: 'walls', name: 'Timber Sea-Fort', level: 2, maxLevel: 3 },
      { id: 'hall', name: 'Mead Longhall', level: 3, maxLevel: 3 },
    ],
    notables: [
      { id: 'not_skar_1', name: 'Jarl Bjorn', role: 'Fleet Captain', power: 245, relation: 10 },
      { id: 'not_skar_2', name: 'Shieldmaiden Freya', role: 'Jarlina', power: 200, relation: 18 },
    ],
  },
  {
    id: 'vil_skar_1', name: 'Hrafn Cove', formerNames: [], type: 'village',
    ownerKingdom: 'skarheim', originalCulture: 'skarheim', biome: 'coast',
    x: -64, z: -52, prosperity: 475, garrison: 0, militia: 50, food: 16, security: 68, loyalty: 76,
    taxLevel: 'normal', shipyardLevel: 0, boundVillageIds: [], parentSettlementId: 'town_skarheim',
    localGoods: ['Fish'], buildings: [], notables: [{ id: 'not_vs1', name: 'Oarsman Leif', role: 'Headman', power: 84, relation: 11 }],
  },
];

export const INITIAL_COMPANIONS: CompanionDef[] = [
  {
    id: 'cmp_lyra', name: 'Lyra', epithet: 'the Willow', culture: 'gaeloc', gender: 'female',
    cost: 420, role: null, recruited: false, level: 8,
    skills: { medicine: 82, scouting: 54, bow: 68, charm: 48 },
    bio: 'A former highland healer who knows every herb and hidden forest trail from Dun-Dorn to Ostia.',
    leadingSubParty: false, relation: 15,
    loadout: { body: 'body_brigandine', head: 'helm_nasal', weapon0: 'bow_yew', weapon1: 'dagger_imperial' },
  },
  {
    id: 'cmp_marius', name: 'Marius', epithet: 'the Ledger', culture: 'aurelia', gender: 'male',
    cost: 480, role: null, recruited: false, level: 9,
    skills: { steward: 88, trade: 72, one_handed: 56, leadership: 62 },
    bio: 'Once chief clerk to Emperor Aurelius V. No one stretches Denars or rations further.',
    leadingSubParty: false, relation: 12,
    loadout: { body: 'body_hauberk', head: 'helm_nasal', weapon0: 'spathion_plain', weapon1: 'shield_heater' },
  },
  {
    id: 'cmp_zayd', name: 'Zayd', epithet: 'of the Dunes', culture: 'qazari', gender: 'male',
    cost: 540, role: null, recruited: false, level: 10,
    skills: { scouting: 86, riding: 78, throwing: 74, tactics: 64 },
    bio: 'Caravan outrider who outran three corsair ambushes along Qazar Bay.',
    leadingSubParty: false, relation: 10,
    loadout: { body: 'body_brigandine', head: 'helm_turban', weapon0: 'scimitar_qazari', weapon1: 'javelin_qazari' },
  },
  {
    id: 'cmp_ingrid', name: 'Ingrid', epithet: 'the Plank-Wright', culture: 'skarheim', gender: 'female',
    cost: 580, role: null, recruited: false, level: 10,
    skills: { engineering: 84, smithing: 72, one_handed: 70, athletics: 66 },
    bio: 'Master builder of raven-prowed drakkars, battering rams, and reinforced siege towers.',
    leadingSubParty: false, relation: 14,
    loadout: { body: 'body_hauberk', head: 'helm_spangen', weapon0: 'axe_skarheim', weapon1: 'shield_raven' },
  },
  {
    id: 'cmp_kadan', name: 'Qadan', epithet: 'the Swift-String', culture: 'khorgan', gender: 'male',
    cost: 620, role: null, recruited: false, level: 11,
    skills: { bow: 86, riding: 88, tactics: 70, roguery: 58 },
    bio: 'An exiled steppe hunter seeking a banner bold enough to challenge the Great Khan.',
    leadingSubParty: false, relation: 8,
    loadout: { body: 'body_brigandine', head: 'helm_nasal', weapon0: 'bow_steppe', weapon1: 'scimitar_qazari' },
  },
];

export const INITIAL_QUESTS: QuestDef[] = [
  {
    id: 'qst_hideout_1',
    title: 'Clear the Red-Hill Hideout',
    giverName: 'Tribune Sextus',
    settlementId: 'town_voren',
    type: 'hideout',
    description: 'Bandits near Ferro Camp raid iron wagons bound for Voren Citadel. Defeat their patrol or storm their camp.',
    targetX: -28,
    targetZ: 18,
    progress: 0,
    goal: 1,
    rewardDenar: 1200,
    rewardRenown: 28,
    rewardInfluence: 18,
    completed: false,
    daysLeft: 21,
  },
  {
    id: 'qst_tourney_1',
    title: 'Claim Glory in the Arena',
    giverName: 'Baron Bertrand',
    settlementId: 'town_meroc',
    type: 'tournament',
    description: 'Win a 4-round Arena Tournament in any town or Quick Arena to prove your martial renown.',
    progress: 0,
    goal: 1,
    rewardDenar: 950,
    rewardRenown: 35,
    rewardInfluence: 20,
    completed: false,
    daysLeft: 30,
  },
  {
    id: 'qst_diplomacy_1',
    title: 'Parley With a Ruler or Noble',
    giverName: 'Senator Lucius',
    settlementId: 'town_ostia',
    type: 'diplomacy',
    description: 'Open the Keep in any major town and negotiate with a noble to establish your standing in Solmar.',
    progress: 0,
    goal: 1,
    rewardDenar: 650,
    rewardRenown: 15,
    rewardInfluence: 24,
    completed: false,
    daysLeft: 28,
  },
];
