import type {
  AttributeId,
  BackgroundChoice,
  ClanRoleId,
  SkillDef,
  SkillId,
  TraitId,
} from './types';

export const ATTRIBUTES: { id: AttributeId; name: string; fullName: string; desc: string }[] = [
  { id: 'vig', name: 'VIG', fullName: 'Vigor', desc: 'Melee weapon power and close-quarters control.' },
  { id: 'ctr', name: 'CTR', fullName: 'Control', desc: 'Ranged precision with bows, crossbows, and thrown arms.' },
  { id: 'end', name: 'END', fullName: 'Endurance', desc: 'Stamina, mounted mastery, athletics, and forge craft.' },
  { id: 'cng', name: 'CNG', fullName: 'Cunning', desc: 'Awareness, battlefield tactics, and clever subterfuge.' },
  { id: 'soc', name: 'SOC', fullName: 'Social', desc: 'Persuasion, army morale, and profitable trade.' },
  { id: 'int', name: 'INT', fullName: 'Intelligence', desc: 'Logistics, healing, and siege engineering.' },
];

export const SKILLS: SkillDef[] = [
  {
    id: 'one_handed',
    attribute: 'vig',
    name: 'One-Handed',
    description: 'Mastery of spathions, swords, maces, and axes wielded with a shield.',
    passiveLabel: 'Melee Damage',
    passivePerPoint: '+0.4% dmg / lvl',
    icon: 'sword',
    perks: [
      { id: 'oh_25', skill: 'one_handed', levelReq: 25, name: 'Deflecting Parry', role: 'Personal', bonusText: '+10% shield absorb', statKey: 'shield_absorb', value: 0.1 },
      { id: 'oh_50', skill: 'one_handed', levelReq: 50, name: 'Swift Riposte', role: 'Personal', bonusText: '+8% swing speed', statKey: 'swing_speed', value: 0.08 },
      { id: 'oh_75', skill: 'one_handed', levelReq: 75, name: 'Shieldwall Drill', role: 'Captain', bonusText: 'Infantry +12% armor', statKey: 'inf_armor', value: 0.12 },
      { id: 'oh_100', skill: 'one_handed', levelReq: 100, name: 'Trainer of Blades', role: 'Governor', bonusText: '+2 daily militia XP', statKey: 'militia_xp', value: 2 },
      { id: 'oh_150', skill: 'one_handed', levelReq: 150, name: 'Imperial Duelist', role: 'Personal', bonusText: '+15% 1H damage', statKey: 'dmg_1h', value: 0.15 },
    ],
  },
  {
    id: 'two_handed',
    attribute: 'vig',
    name: 'Two-Handed',
    description: 'Cleaving power with bardiches, falxes, and great bastard swords.',
    passiveLabel: 'Heavy Swing',
    passivePerPoint: '+0.5% dmg / lvl',
    icon: 'greatsword',
    perks: [
      { id: 'th_25', skill: 'two_handed', levelReq: 25, name: 'Timber Cleaver', role: 'Personal', bonusText: '+25% dmg vs shields', statKey: 'shield_dmg', value: 0.25 },
      { id: 'th_50', skill: 'two_handed', levelReq: 50, name: 'Strong Back', role: 'Personal', bonusText: '+8 max HP', statKey: 'max_hp', value: 8 },
      { id: 'th_75', skill: 'two_handed', levelReq: 75, name: 'Shockwave', role: 'Captain', bonusText: 'Infantry +10% knockback', statKey: 'inf_kb', value: 0.1 },
      { id: 'th_100', skill: 'two_handed', levelReq: 100, name: 'Iron Garrison', role: 'Governor', bonusText: '+15% garrison morale', statKey: 'gar_morale', value: 0.15 },
      { id: 'th_150', skill: 'two_handed', levelReq: 150, name: 'Sunderer', role: 'Personal', bonusText: '+18% armor pierce', statKey: 'armor_pierce', value: 0.18 },
    ],
  },
  {
    id: 'polearms',
    attribute: 'vig',
    name: 'Polearms',
    description: 'Spears, pikes, menavlions, and couched cavalry lances.',
    passiveLabel: 'Reach Thrust',
    passivePerPoint: '+0.5% thrust / lvl',
    icon: 'spear',
    perks: [
      { id: 'pl_25', skill: 'polearms', levelReq: 25, name: 'Cavalry Brace', role: 'Personal', bonusText: '+20% dmg vs mounts', statKey: 'anti_cav', value: 0.2 },
      { id: 'pl_50', skill: 'polearms', levelReq: 50, name: 'Couched Mastery', role: 'Personal', bonusText: '+15% lance charge', statKey: 'lance_dmg', value: 0.15 },
      { id: 'pl_75', skill: 'polearms', levelReq: 75, name: 'Phalanx Spacing', role: 'Captain', bonusText: 'Polearm troops +10% HP', statKey: 'pole_hp', value: 0.1 },
      { id: 'pl_100', skill: 'polearms', levelReq: 100, name: 'Gate Wardens', role: 'Governor', bonusText: '+2 daily militia', statKey: 'militia_day', value: 2 },
      { id: 'pl_150', skill: 'polearms', levelReq: 150, name: 'Spear of Solmar', role: 'Personal', bonusText: '+14% reach speed', statKey: 'pole_speed', value: 0.14 },
    ],
  },
  {
    id: 'bow',
    attribute: 'ctr',
    name: 'Bow',
    description: 'Precision archery on foot or at full gallop.',
    passiveLabel: 'Arrow Accuracy',
    passivePerPoint: '+0.5% draw / lvl',
    icon: 'bow',
    perks: [
      { id: 'bw_25', skill: 'bow', levelReq: 25, name: 'Deep Quiver', role: 'Personal', bonusText: '+4 arrows per battle', statKey: 'ammo_bow', value: 4 },
      { id: 'bw_50', skill: 'bow', levelReq: 50, name: 'Bodkin Tip', role: 'Personal', bonusText: '+12% armor pierce', statKey: 'bow_pierce', value: 0.12 },
      { id: 'bw_75', skill: 'bow', levelReq: 75, name: 'Volley Discipline', role: 'Captain', bonusText: 'Archers +12% reload', statKey: 'arc_reload', value: 0.12 },
      { id: 'bw_100', skill: 'bow', levelReq: 100, name: 'Fletcher Guild', role: 'Governor', bonusText: '+10% security', statKey: 'sec_bonus', value: 0.1 },
      { id: 'bw_150', skill: 'bow', levelReq: 150, name: 'Eye of Gaeloc', role: 'Personal', bonusText: '+20% head-shot dmg', statKey: 'bow_head', value: 0.2 },
    ],
  },
  {
    id: 'crossbow',
    attribute: 'ctr',
    name: 'Crossbow',
    description: 'Heavy mechanical bolts built to punch through plate armor.',
    passiveLabel: 'Bolt Reload',
    passivePerPoint: '+0.5% reload / lvl',
    icon: 'crossbow',
    perks: [
      { id: 'xb_25', skill: 'crossbow', levelReq: 25, name: 'Marksman Stand', role: 'Personal', bonusText: '+12% bolt speed', statKey: 'bolt_speed', value: 0.12 },
      { id: 'xb_50', skill: 'crossbow', levelReq: 50, name: 'Steady Winch', role: 'Personal', bonusText: '+15% reload speed', statKey: 'xb_reload', value: 0.15 },
      { id: 'xb_75', skill: 'crossbow', levelReq: 75, name: 'Pavise Wall', role: 'Captain', bonusText: 'Crossbows +15% shield', statKey: 'xb_shield', value: 0.15 },
      { id: 'xb_100', skill: 'crossbow', levelReq: 100, name: 'Rampart Watch', role: 'Governor', bonusText: '-10% garrison wages', statKey: 'gar_wage', value: -0.1 },
      { id: 'xb_150', skill: 'crossbow', levelReq: 150, name: 'Siege Arbalest', role: 'Personal', bonusText: '+20% bolt damage', statKey: 'xb_dmg', value: 0.2 },
    ],
  },
  {
    id: 'throwing',
    attribute: 'ctr',
    name: 'Throwing',
    description: 'Javelins, throwing axes, knives, and sling stones.',
    passiveLabel: 'Throw Force',
    passivePerPoint: '+0.5% force / lvl',
    icon: 'javelin',
    perks: [
      { id: 'tr_25', skill: 'throwing', levelReq: 25, name: 'Extra Strap', role: 'Personal', bonusText: '+2 thrown weapons', statKey: 'ammo_throw', value: 2 },
      { id: 'tr_50', skill: 'throwing', levelReq: 50, name: 'Shield Splitter', role: 'Personal', bonusText: '+30% dmg vs shields', statKey: 'throw_shield', value: 0.3 },
      { id: 'tr_75', skill: 'throwing', levelReq: 75, name: 'Skirmish Screen', role: 'Captain', bonusText: 'Skirmishers +10% speed', statKey: 'skirm_spd', value: 0.1 },
      { id: 'tr_100', skill: 'throwing', levelReq: 100, name: 'Coastal Volley', role: 'Governor', bonusText: '+10% port defense', statKey: 'port_def', value: 0.1 },
      { id: 'tr_150', skill: 'throwing', levelReq: 150, name: 'Armor Piercer', role: 'Personal', bonusText: '+22% thrown dmg', statKey: 'throw_dmg', value: 0.22 },
    ],
  },
  {
    id: 'riding',
    attribute: 'end',
    name: 'Riding',
    description: 'Mount agility, charge impact, and campaign party travel speed.',
    passiveLabel: 'Party & Mount Speed',
    passivePerPoint: '+0.4% speed / lvl',
    icon: 'horse',
    perks: [
      { id: 'rd_25', skill: 'riding', levelReq: 25, name: 'Nomadic Saddle', role: 'Personal', bonusText: '+8% mount speed', statKey: 'mount_spd', value: 0.08 },
      { id: 'rd_50', skill: 'riding', levelReq: 50, name: 'Iron Stirrups', role: 'Personal', bonusText: '+20 mount HP', statKey: 'mount_hp', value: 20 },
      { id: 'rd_75', skill: 'riding', levelReq: 75, name: 'Thunder Charge', role: 'Captain', bonusText: 'Cavalry +15% charge', statKey: 'cav_charge', value: 0.15 },
      { id: 'rd_100', skill: 'riding', levelReq: 100, name: 'Royal Stables', role: 'Governor', bonusText: '+15% trade speed', statKey: 'trade_spd', value: 0.15 },
      { id: 'rd_150', skill: 'riding', levelReq: 150, name: 'Rider of Winds', role: 'Personal', bonusText: '+0.6 campaign speed', statKey: 'map_spd', value: 0.6 },
    ],
  },
  {
    id: 'athletics',
    attribute: 'end',
    name: 'Athletics',
    description: 'Foot speed, endurance, bash recovery, and raw health.',
    passiveLabel: 'Sprint & HP',
    passivePerPoint: '+0.3% speed / lvl',
    icon: 'boots',
    perks: [
      { id: 'at_25', skill: 'athletics', levelReq: 25, name: 'Morning March', role: 'Personal', bonusText: '+6 max HP', statKey: 'max_hp', value: 6 },
      { id: 'at_50', skill: 'athletics', levelReq: 50, name: 'Iron Lungs', role: 'Personal', bonusText: '+15% bash force', statKey: 'bash_force', value: 0.15 },
      { id: 'at_75', skill: 'athletics', levelReq: 75, name: 'Forced March', role: 'Captain', bonusText: 'Infantry +8% speed', statKey: 'inf_spd', value: 0.08 },
      { id: 'at_100', skill: 'athletics', levelReq: 100, name: 'Hardened Builder', role: 'Governor', bonusText: '+10% build rate', statKey: 'build_rate', value: 0.1 },
      { id: 'at_150', skill: 'athletics', levelReq: 150, name: 'Titan Vitality', role: 'Personal', bonusText: '+20 max HP', statKey: 'max_hp', value: 20 },
    ],
  },
  {
    id: 'smithing',
    attribute: 'end',
    name: 'Smithing',
    description: 'Smelt ores, refine Solmar steel, and forge custom heirloom blades.',
    passiveLabel: 'Forge Quality',
    passivePerPoint: '+0.5% quality / lvl',
    icon: 'anvil',
    perks: [
      { id: 'sm_25', skill: 'smithing', levelReq: 25, name: 'Charcoal Maker', role: 'Personal', bonusText: '+1 charcoal per refine', statKey: 'charcoal_bonus', value: 1 },
      { id: 'sm_50', skill: 'smithing', levelReq: 50, name: 'Curious Smelter', role: 'Personal', bonusText: '+25% part unlock', statKey: 'part_unlock', value: 0.25 },
      { id: 'sm_75', skill: 'smithing', levelReq: 75, name: 'Steel Temper', role: 'Personal', bonusText: '+12% forged damage', statKey: 'forge_dmg', value: 0.12 },
      { id: 'sm_100', skill: 'smithing', levelReq: 100, name: 'Artisan Forge', role: 'Governor', bonusText: '+10% town prosperity', statKey: 'prosperity', value: 0.1 },
      { id: 'sm_150', skill: 'smithing', levelReq: 150, name: 'Masterwork Smith', role: 'Personal', bonusText: '+20% heirloom chance', statKey: 'masterwork', value: 0.2 },
    ],
  },
  {
    id: 'scouting',
    attribute: 'cng',
    name: 'Scouting',
    description: 'Spot distant bandit hideouts, tracks, and move swiftly over rough ground.',
    passiveLabel: 'Sight & Tracking',
    passivePerPoint: '+0.6% sight / lvl',
    icon: 'compass',
    perks: [
      { id: 'sc_25', skill: 'scouting', levelReq: 25, name: 'Daylight Eyes', role: 'Personal', bonusText: '+15% sight radius', statKey: 'sight', value: 0.15 },
      { id: 'sc_50', skill: 'scouting', levelReq: 50, name: 'Forest Runner', role: 'Captain', bonusText: '-25% forest penalty', statKey: 'forest_pen', value: -0.25 },
      { id: 'sc_75', skill: 'scouting', levelReq: 75, name: 'Pathfinder', role: 'Personal', bonusText: '+0.3 campaign speed', statKey: 'map_spd', value: 0.3 },
      { id: 'sc_100', skill: 'scouting', levelReq: 100, name: 'Border Watch', role: 'Governor', bonusText: '+12% security', statKey: 'sec_bonus', value: 0.12 },
      { id: 'sc_150', skill: 'scouting', levelReq: 150, name: 'Ranger Lord', role: 'Personal', bonusText: '+25% hideout loot', statKey: 'hideout_loot', value: 0.25 },
    ],
  },
  {
    id: 'tactics',
    attribute: 'cng',
    name: 'Tactics',
    description: 'Battlefield formations, reinforcement timing, and auto-resolve strength.',
    passiveLabel: 'Command Edge',
    passivePerPoint: '+0.5% power / lvl',
    icon: 'banner',
    perks: [
      { id: 'tc_25', skill: 'tactics', levelReq: 25, name: 'Tight Ranks', role: 'Captain', bonusText: '+10% formation defense', statKey: 'form_def', value: 0.1 },
      { id: 'tc_50', skill: 'tactics', levelReq: 50, name: 'Clean Retreat', role: 'Personal', bonusText: '-25% retreat losses', statKey: 'retreat_save', value: 0.25 },
      { id: 'tc_75', skill: 'tactics', levelReq: 75, name: 'Ambush Sense', role: 'Captain', bonusText: '+12% starting morale', statKey: 'battle_morale', value: 0.12 },
      { id: 'tc_100', skill: 'tactics', levelReq: 100, name: 'Siege Marshal', role: 'Governor', bonusText: '+15% defense power', statKey: 'def_power', value: 0.15 },
      { id: 'tc_150', skill: 'tactics', levelReq: 150, name: 'Grand Tactician', role: 'Personal', bonusText: '+15% army damage', statKey: 'army_dmg', value: 0.15 },
    ],
  },
  {
    id: 'roguery',
    attribute: 'cng',
    name: 'Roguery',
    description: 'Loot recovery, caravan raiding, and ransom bargaining.',
    passiveLabel: 'Loot & Ransom',
    passivePerPoint: '+0.5% loot / lvl',
    icon: 'dagger',
    perks: [
      { id: 'rg_25', skill: 'roguery', levelReq: 25, name: 'Deep Pockets', role: 'Personal', bonusText: '+15% battle loot', statKey: 'loot_mult', value: 0.15 },
      { id: 'rg_50', skill: 'roguery', levelReq: 50, name: 'Silver Knots', role: 'Personal', bonusText: '+20% ransom value', statKey: 'ransom_mult', value: 0.2 },
      { id: 'rg_75', skill: 'roguery', levelReq: 75, name: 'Bandit Tongue', role: 'Captain', bonusText: 'Recruit defeated bandits', statKey: 'bandit_rec', value: 1 },
      { id: 'rg_100', skill: 'roguery', levelReq: 100, name: 'Street Network', role: 'Governor', bonusText: '+10% tax from alleys', statKey: 'tax_bonus', value: 0.1 },
      { id: 'rg_150', skill: 'roguery', levelReq: 150, name: 'Shadow Broker', role: 'Personal', bonusText: '+25% trade margin', statKey: 'trade_bonus', value: 0.25 },
    ],
  },
  {
    id: 'charm',
    attribute: 'soc',
    name: 'Charm',
    description: 'Influence nobles, court a spouse, and earn deeper relations.',
    passiveLabel: 'Relation Gain',
    passivePerPoint: '+0.5% charm / lvl',
    icon: 'crown',
    perks: [
      { id: 'ch_25', skill: 'charm', levelReq: 25, name: 'Warm Greetings', role: 'Personal', bonusText: '+20% relation gain', statKey: 'rel_gain', value: 0.2 },
      { id: 'ch_50', skill: 'charm', levelReq: 50, name: 'Courtly Grace', role: 'Personal', bonusText: '+15% courtship success', statKey: 'court_bonus', value: 0.15 },
      { id: 'ch_75', skill: 'charm', levelReq: 75, name: 'Inspiring Envoy', role: 'Captain', bonusText: '+1 daily influence', statKey: 'inf_day', value: 1 },
      { id: 'ch_100', skill: 'charm', levelReq: 100, name: 'Beloved Ruler', role: 'Governor', bonusText: '+1.5 daily loyalty', statKey: 'loyalty_day', value: 1.5 },
      { id: 'ch_150', skill: 'charm', levelReq: 150, name: 'Voice of Solmar', role: 'Personal', bonusText: '-20% council vote cost', statKey: 'vote_cost', value: -0.2 },
    ],
  },
  {
    id: 'leadership',
    attribute: 'soc',
    name: 'Leadership',
    description: 'Boost party size, battlefield morale, and veteran troop discipline.',
    passiveLabel: 'Party Size & Morale',
    passivePerPoint: '+0.5 morale / lvl',
    icon: 'star',
    perks: [
      { id: 'ld_25', skill: 'leadership', levelReq: 25, name: 'Raise the Banner', role: 'Personal', bonusText: '+10 party capacity', statKey: 'party_cap', value: 10 },
      { id: 'ld_50', skill: 'leadership', levelReq: 50, name: 'Veteran Spirit', role: 'Captain', bonusText: '+15% troop XP gain', statKey: 'troop_xp', value: 0.15 },
      { id: 'ld_75', skill: 'leadership', levelReq: 75, name: 'Golden Standard', role: 'Personal', bonusText: '+12% renown gain', statKey: 'renown_mult', value: 0.12 },
      { id: 'ld_100', skill: 'leadership', levelReq: 100, name: 'Firm Hand', role: 'Governor', bonusText: '+1 loyalty & +1 security', statKey: 'loy_sec', value: 1 },
      { id: 'ld_150', skill: 'leadership', levelReq: 150, name: 'Legend of War', role: 'Personal', bonusText: '+25 party capacity', statKey: 'party_cap', value: 25 },
    ],
  },
  {
    id: 'trade',
    attribute: 'soc',
    name: 'Trade',
    description: 'Profit from regional supply gaps, workshops, and sea caravans.',
    passiveLabel: 'Market Margin',
    passivePerPoint: '+0.4% price / lvl',
    icon: 'coins',
    perks: [
      { id: 'td_25', skill: 'trade', levelReq: 25, name: 'Appraiser', role: 'Personal', bonusText: 'Better buy/sell spread', statKey: 'trade_spread', value: 0.08 },
      { id: 'td_50', skill: 'trade', levelReq: 50, name: 'Caravan Master', role: 'Personal', bonusText: '+20% caravan profit', statKey: 'caravan_profit', value: 0.2 },
      { id: 'td_75', skill: 'trade', levelReq: 75, name: 'Artisan Broker', role: 'Governor', bonusText: '+20% workshop income', statKey: 'workshop_profit', value: 0.2 },
      { id: 'td_100', skill: 'trade', levelReq: 100, name: 'Spice Charter', role: 'Personal', bonusText: '-15% trade penalty', statKey: 'trade_pen', value: -0.15 },
      { id: 'td_150', skill: 'trade', levelReq: 150, name: 'Merchant Prince', role: 'Personal', bonusText: '+15% settlement tax', statKey: 'tax_bonus', value: 0.15 },
    ],
  },
  {
    id: 'steward',
    attribute: 'int',
    name: 'Steward',
    description: 'Expand party capacity, govern towns, and trim army wages.',
    passiveLabel: 'Logistics Cap',
    passivePerPoint: '+0.5 cap / lvl',
    icon: 'scales',
    perks: [
      { id: 'st_25', skill: 'steward', levelReq: 25, name: 'Frugal Quartermaster', role: 'Personal', bonusText: '-10% troop wages', statKey: 'wage_mult', value: -0.1 },
      { id: 'st_50', skill: 'steward', levelReq: 50, name: 'Full Granary', role: 'Captain', bonusText: '+25% food efficiency', statKey: 'food_save', value: 0.25 },
      { id: 'st_75', skill: 'steward', levelReq: 75, name: 'Efficient Ledger', role: 'Governor', bonusText: '+15% town prosperity', statKey: 'prosperity', value: 0.15 },
      { id: 'st_100', skill: 'steward', levelReq: 100, name: 'Logistics Master', role: 'Personal', bonusText: '+20 party capacity', statKey: 'party_cap', value: 20 },
      { id: 'st_150', skill: 'steward', levelReq: 150, name: 'Golden Treasury', role: 'Governor', bonusText: '+25% fief revenue', statKey: 'fief_rev', value: 0.25 },
    ],
  },
  {
    id: 'medicine',
    attribute: 'int',
    name: 'Medicine',
    description: 'Faster recovery from unconsciousness and lower troop losses.',
    passiveLabel: 'Recovery Rate',
    passivePerPoint: '+0.5% heal / lvl',
    icon: 'chalice',
    perks: [
      { id: 'md_25', skill: 'medicine', levelReq: 25, name: 'Preventive Care', role: 'Captain', bonusText: '+20% wound recovery', statKey: 'heal_rate', value: 0.2 },
      { id: 'md_50', skill: 'medicine', levelReq: 50, name: 'Triage Tent', role: 'Captain', bonusText: '+15% knocked-out survival', statKey: 'save_rate', value: 0.15 },
      { id: 'md_75', skill: 'medicine', levelReq: 75, name: 'Clean Water', role: 'Governor', bonusText: '+10% village growth', statKey: 'village_growth', value: 0.1 },
      { id: 'md_100', skill: 'medicine', levelReq: 100, name: 'Battle Surgeon', role: 'Personal', bonusText: '+15 max HP', statKey: 'max_hp', value: 15 },
      { id: 'md_150', skill: 'medicine', levelReq: 150, name: 'Healer of Realms', role: 'Captain', bonusText: '+30% daily healing', statKey: 'heal_rate', value: 0.3 },
    ],
  },
  {
    id: 'engineering',
    attribute: 'int',
    name: 'Engineering',
    description: 'Siege rams, towers, naval ballistas, and rapid town building.',
    passiveLabel: 'Siege & Build',
    passivePerPoint: '+0.6% build / lvl',
    icon: 'siege',
    perks: [
      { id: 'en_25', skill: 'engineering', levelReq: 25, name: 'Timber Framing', role: 'Personal', bonusText: '+20% ram & tower HP', statKey: 'siege_hp', value: 0.2 },
      { id: 'en_50', skill: 'engineering', levelReq: 50, name: 'Gate Breaker', role: 'Captain', bonusText: '+25% dmg to gates', statKey: 'gate_dmg', value: 0.25 },
      { id: 'en_75', skill: 'engineering', levelReq: 75, name: 'Naval Carpenter', role: 'Personal', bonusText: '+20% ship hull HP', statKey: 'ship_hp', value: 0.2 },
      { id: 'en_100', skill: 'engineering', levelReq: 100, name: 'Master Mason', role: 'Governor', bonusText: '+25% build speed', statKey: 'build_rate', value: 0.25 },
      { id: 'en_150', skill: 'engineering', levelReq: 150, name: 'Sunsplit Architect', role: 'Governor', bonusText: '+15% wall defense', statKey: 'wall_def', value: 0.15 },
    ],
  },
];

export const SKILL_MAP: Record<SkillId, SkillDef> = SKILLS.reduce((acc, s) => {
  acc[s.id] = s;
  return acc;
}, {} as Record<SkillId, SkillDef>);

export const TRAIT_DEFS: { id: TraitId; name: string; posLabel: string; negLabel: string }[] = [
  { id: 'honor', name: 'Honor', posLabel: 'Honorable', negLabel: 'Devious' },
  { id: 'mercy', name: 'Mercy', posLabel: 'Merciful', negLabel: 'Stern' },
  { id: 'valor', name: 'Valor', posLabel: 'Daring', negLabel: 'Cautious' },
  { id: 'generosity', name: 'Generosity', posLabel: 'Generous', negLabel: 'Closefisted' },
  { id: 'calculating', name: 'Calculating', posLabel: 'Calculating', negLabel: 'Impulsive' },
];

export const CLAN_ROLES: { id: ClanRoleId; label: string; skill: SkillId; effect: string }[] = [
  { id: 'quartermaster', label: 'Quartermaster', skill: 'steward', effect: 'Raises party capacity and lowers wages' },
  { id: 'surgeon', label: 'Surgeon', skill: 'medicine', effect: 'Accelerates recovery after battles' },
  { id: 'scout', label: 'Scout', skill: 'scouting', effect: 'Boosts map speed and sight radius' },
  { id: 'engineer', label: 'Engineer', skill: 'engineering', effect: 'Strengthens rams, towers, and ships' },
];

export const BACKGROUND_STAGES: { stage: number; title: string; choices: BackgroundChoice[] }[] = [
  {
    stage: 0,
    title: 'Family Lineage',
    choices: [
      { id: 'bg0_noble', stage: 0, label: 'Minor Noble House', summary: 'Raised with ledgers, heraldry, and riding lessons.', attrBonus: { soc: 1 }, skillBonus: { leadership: 15, riding: 15 }, traitBonus: { honor: 1 }, denarBonus: 450 },
      { id: 'bg0_merchant', stage: 0, label: 'Caravan Merchants', summary: 'Traveled the amber roads between ports and bazaars.', attrBonus: { soc: 1 }, skillBonus: { trade: 20, steward: 10 }, traitBonus: { calculating: 1 }, denarBonus: 650 },
      { id: 'bg0_yeoman', stage: 0, label: 'Borderland Wardens', summary: 'Hardened by watching passes, timber walls, and flocks.', attrBonus: { end: 1 }, skillBonus: { bow: 15, scouting: 15 }, traitBonus: { valor: 1 }, denarBonus: 250 },
    ],
  },
  {
    stage: 1,
    title: 'Childhood',
    choices: [
      { id: 'bg1_sharp', stage: 1, label: 'Attention to Detail', summary: 'You studied maps, armor joints, and coin weights.', attrBonus: { int: 1 }, skillBonus: { engineering: 12, scouting: 12 }, traitBonus: { calculating: 1 } },
      { id: 'bg1_strong', stage: 1, label: 'Strong & Tireless', summary: 'Always first to lift timber beams and wooden swords.', attrBonus: { vig: 1 }, skillBonus: { one_handed: 14, athletics: 12 }, traitBonus: { valor: 1 } },
      { id: 'bg1_kind', stage: 1, label: 'Way With People', summary: 'Townsfolk and stable-hands alike listened when you spoke.', attrBonus: { soc: 1 }, skillBonus: { charm: 16, trade: 10 }, traitBonus: { mercy: 1 } },
    ],
  },
  {
    stage: 2,
    title: 'Youth',
    choices: [
      { id: 'bg2_squire', stage: 2, label: 'Trained With the Guard', summary: 'Drilled in shield-wall timing and horsemanship.', attrBonus: { vig: 1 }, skillBonus: { polearms: 15, riding: 12 }, traitBonus: { honor: 1 } },
      { id: 'bg2_hunter', stage: 2, label: 'Hunted the Wilds', summary: 'Tracked deer and raiders through mist and snow.', attrBonus: { ctr: 1 }, skillBonus: { bow: 15, throwing: 12 }, traitBonus: { valor: 1 } },
      { id: 'bg2_smith', stage: 2, label: 'Apprenticed at the Forge', summary: 'Learned the glow of tempered Solmar steel.', attrBonus: { end: 1 }, skillBonus: { smithing: 20, two_handed: 10 }, traitBonus: { generosity: 1 } },
    ],
  },
  {
    stage: 3,
    title: 'Adulthood',
    choices: [
      { id: 'bg3_escort', stage: 3, label: 'Escorted Sea Caravans', summary: 'Guarded merchants on rivers and coastal lanes.', attrBonus: { cng: 1 }, skillBonus: { tactics: 15, crossbow: 12 }, traitBonus: { calculating: 1 }, denarBonus: 300 },
      { id: 'bg3_tended', stage: 3, label: 'Led Village Militia', summary: 'Defended your home valley against scattered looters.', attrBonus: { int: 1 }, skillBonus: { leadership: 15, medicine: 12 }, traitBonus: { mercy: 1 }, denarBonus: 200 },
      { id: 'bg3_duelist', stage: 3, label: 'Fought in Tourneys', summary: 'Won purse after purse on the golden arena sands.', attrBonus: { vig: 1 }, skillBonus: { one_handed: 18, two_handed: 12 }, traitBonus: { valor: 1 }, denarBonus: 350 },
    ],
  },
  {
    stage: 4,
    title: 'Turning Point',
    choices: [
      { id: 'bg4_oath', stage: 4, label: 'Kept a Broken Oath', summary: 'Stood by allies when banners fell across Aurelia.', attrBonus: {}, skillBonus: { charm: 15, leadership: 10 }, traitBonus: { honor: 1, generosity: 1 } },
      { id: 'bg4_salvage', stage: 4, label: 'Salvaged a Sunken Hull', summary: 'Recovered coin and timber after a coastal storm.', attrBonus: {}, skillBonus: { roguery: 15, trade: 12 }, traitBonus: { calculating: 1 }, denarBonus: 400 },
      { id: 'bg4_defend', stage: 4, label: 'Broke a Bandit Siege', summary: 'Held the timber gate through dusk until dawn.', attrBonus: {}, skillBonus: { tactics: 15, engineering: 12 }, traitBonus: { valor: 1 } },
    ],
  },
  {
    stage: 5,
    title: 'Calling in Solmar',
    choices: [
      { id: 'bg5_crown', stage: 5, label: 'Claim the Split Crown', summary: 'Seek allies, fiefs, and a kingdom under your own sun.', attrBonus: { soc: 1 }, skillBonus: { leadership: 15, tactics: 10 }, traitBonus: { valor: 1 }, denarBonus: 300 },
      { id: 'bg5_guild', stage: 5, label: 'Forge a Trading House', summary: 'Amass workshops, caravans, and masterwork blades.', attrBonus: { int: 1 }, skillBonus: { trade: 15, smithing: 15 }, traitBonus: { generosity: 1 }, denarBonus: 550 },
      { id: 'bg5_merc', stage: 5, label: 'Ride as Free Captain', summary: 'Sell your banner to whichever realm pays best.', attrBonus: { end: 1 }, skillBonus: { athletics: 15, riding: 15 }, traitBonus: { honor: -1 }, denarBonus: 400 },
    ],
  },
];

export function xpForNextSkillLevel(level: number): number {
  return Math.floor(80 + level * level * 0.45 + level * 12);
}

export function learningRateForSkill(attr: number, focus: number, level: number): number {
  const cap = attr * 18 + focus * 32 + 25;
  if (level >= cap) return 0.1;
  const raw = 0.8 + attr * 0.25 + focus * 0.9 - level * 0.015;
  return Math.max(0.25, Math.min(8.5, Math.round(raw * 10) / 10));
}
