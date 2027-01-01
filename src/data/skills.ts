import PERKS from './db/perks.json';
import type {
  AttributeId,
  BackgroundChoice,
  ClanRoleId,
  PerkDef,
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

const CRAFTS: Omit<SkillDef, 'perks'>[] = [
  {
    id: 'one_handed',
    attribute: 'vig',
    name: 'One-Handed',
    description: 'Mastery of spathions, swords, maces, and axes wielded with a shield.',
    passiveLabel: 'Melee Damage',
    passivePerPoint: '+0.4% dmg / lvl',
    icon: 'sword',
  },
  {
    id: 'two_handed',
    attribute: 'vig',
    name: 'Two-Handed',
    description: 'Cleaving power with bardiches, falxes, and great bastard swords.',
    passiveLabel: 'Heavy Swing',
    passivePerPoint: '+0.5% dmg / lvl',
    icon: 'greatsword',
  },
  {
    id: 'polearms',
    attribute: 'vig',
    name: 'Polearms',
    description: 'Spears, pikes, menavlions, and couched cavalry lances.',
    passiveLabel: 'Reach Thrust',
    passivePerPoint: '+0.5% thrust / lvl',
    icon: 'spear',
  },
  {
    id: 'bow',
    attribute: 'ctr',
    name: 'Bow',
    description: 'Precision archery on foot or at full gallop.',
    passiveLabel: 'Arrow Accuracy',
    passivePerPoint: '+0.5% draw / lvl',
    icon: 'bow',
  },
  {
    id: 'crossbow',
    attribute: 'ctr',
    name: 'Crossbow',
    description: 'Heavy mechanical bolts built to punch through plate armor.',
    passiveLabel: 'Bolt Reload',
    passivePerPoint: '+0.5% reload / lvl',
    icon: 'crossbow',
  },
  {
    id: 'throwing',
    attribute: 'ctr',
    name: 'Throwing',
    description: 'Javelins, throwing axes, knives, and sling stones.',
    passiveLabel: 'Throw Force',
    passivePerPoint: '+0.5% force / lvl',
    icon: 'javelin',
  },
  {
    id: 'riding',
    attribute: 'end',
    name: 'Riding',
    description: 'Mount agility, charge impact, and campaign party travel speed.',
    passiveLabel: 'Party & Mount Speed',
    passivePerPoint: '+0.4% speed / lvl',
    icon: 'horse',
  },
  {
    id: 'athletics',
    attribute: 'end',
    name: 'Athletics',
    description: 'Foot speed, endurance, bash recovery, and raw health.',
    passiveLabel: 'Sprint & HP',
    passivePerPoint: '+0.3% speed / lvl',
    icon: 'boots',
  },
  {
    id: 'smithing',
    attribute: 'end',
    name: 'Smithing',
    description: 'Smelt ores, refine Arsantara steel, and forge custom heirloom blades.',
    passiveLabel: 'Forge Quality',
    passivePerPoint: '+0.5% quality / lvl',
    icon: 'anvil',
  },
  {
    id: 'scouting',
    attribute: 'cng',
    name: 'Scouting',
    description: 'Spot distant bandit hideouts, tracks, and move swiftly over rough ground.',
    passiveLabel: 'Sight & Tracking',
    passivePerPoint: '+0.6% sight / lvl',
    icon: 'compass',
  },
  {
    id: 'tactics',
    attribute: 'cng',
    name: 'Tactics',
    description: 'Battlefield formations, reinforcement timing, and auto-resolve strength.',
    passiveLabel: 'Command Edge',
    passivePerPoint: '+0.5% power / lvl',
    icon: 'banner',
  },
  {
    id: 'roguery',
    attribute: 'cng',
    name: 'Roguery',
    description: 'Loot recovery, caravan raiding, and ransom bargaining.',
    passiveLabel: 'Loot & Ransom',
    passivePerPoint: '+0.5% loot / lvl',
    icon: 'dagger',
  },
  {
    id: 'charm',
    attribute: 'soc',
    name: 'Charm',
    description: 'Influence nobles, court a spouse, and earn deeper relations.',
    passiveLabel: 'Relation Gain',
    passivePerPoint: '+0.5% charm / lvl',
    icon: 'crown',
  },
  {
    id: 'leadership',
    attribute: 'soc',
    name: 'Leadership',
    description: 'Boost party size, battlefield morale, and veteran troop discipline.',
    passiveLabel: 'Party Size & Morale',
    passivePerPoint: '+0.5 morale / lvl',
    icon: 'star',
  },
  {
    id: 'trade',
    attribute: 'soc',
    name: 'Trade',
    description: 'Profit from regional supply gaps, workshops, and sea caravans.',
    passiveLabel: 'Market Margin',
    passivePerPoint: '+0.4% price / lvl',
    icon: 'coins',
  },
  {
    id: 'steward',
    attribute: 'int',
    name: 'Steward',
    description: 'Expand party capacity, govern towns, and trim army wages.',
    passiveLabel: 'Logistics Cap',
    passivePerPoint: '+0.5 cap / lvl',
    icon: 'scales',
  },
  {
    id: 'medicine',
    attribute: 'int',
    name: 'Medicine',
    description: 'Faster recovery from unconsciousness and lower troop losses.',
    passiveLabel: 'Recovery Rate',
    passivePerPoint: '+0.5% heal / lvl',
    icon: 'chalice',
  },
  {
    id: 'engineering',
    attribute: 'int',
    name: 'Engineering',
    description: 'Siege rams, towers, naval ballistas, and rapid town building.',
    passiveLabel: 'Siege & Build',
    passivePerPoint: '+0.6% build / lvl',
    icon: 'siege',
  },
  { id: 'mariner', attribute: 'cng', name: 'Mariner', description: 'Fighting on wet planks: boarding, balance and the first step over the rail.', passiveLabel: 'Deck Combat', passivePerPoint: '+0.2% deck damage / lvl', icon: 'anchor' },
  { id: 'boatswain', attribute: 'soc', name: 'Boatswain', description: 'Keeping crews cheerful and hulls whole.', passiveLabel: 'Hull Care', passivePerPoint: '-0.25% hull damage / lvl', icon: 'hull' },
  { id: 'shipmaster', attribute: 'int', name: 'Shipmaster', description: 'Reading wind, current and coast.', passiveLabel: 'Sail Speed', passivePerPoint: '+0.05% sail speed / lvl', icon: 'helm' },
];
interface PerkRow { id: string; skill: string; levelReq: number; pick: 'a' | 'b'; en: string; ind: string; role: PerkDef['role']; statKey: string; value: number }
/** Eleven rungs of two paths each; taking one closes the other. */
export const PERK_LIST: PerkDef[] = (PERKS as PerkRow[]).map((p) => ({ id: p.id, skill: p.skill as SkillId, levelReq: p.levelReq, pick: p.pick, name: p.en, role: p.role, statKey: p.statKey, value: p.value }));
export const PERK_TEXT: Record<string, readonly [string, string]> = Object.fromEntries((PERKS as PerkRow[]).map((p) => [p.id, [p.en, p.ind] as const]));
export const PERK_MAP: Record<string, PerkDef> = Object.fromEntries(PERK_LIST.map((p) => [p.id, p]));
export const SKILLS: SkillDef[] = CRAFTS.map((c) => ({ ...c, perks: PERK_LIST.filter((p) => p.skill === c.id) }));
/** Skills of the sea. In a fight afloat every other personal perk counts for half. */
export const SEA_SKILLS: SkillId[] = ['mariner', 'boatswain', 'shipmaster'];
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
  { id: 'navigator', label: 'Navigator', skill: 'shipmaster', effect: 'Raises sail speed' },
  { id: 'first_mate', label: 'First Mate', skill: 'boatswain', effect: 'Spares the hull and lifts the crew' },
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
      { id: 'bg2_smith', stage: 2, label: 'Apprenticed at the Forge', summary: 'Learned the glow of tempered Arsantara steel.', attrBonus: { end: 1 }, skillBonus: { smithing: 20, two_handed: 10 }, traitBonus: { generosity: 1 } },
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
      { id: 'bg4_oath', stage: 4, label: 'Kept a Broken Oath', summary: 'Stood by allies when banners fell across Valtara.', attrBonus: {}, skillBonus: { charm: 15, leadership: 10 }, traitBonus: { honor: 1, generosity: 1 } },
      { id: 'bg4_salvage', stage: 4, label: 'Salvaged a Sunken Hull', summary: 'Recovered coin and timber after a coastal storm.', attrBonus: {}, skillBonus: { roguery: 15, trade: 12 }, traitBonus: { calculating: 1 }, denarBonus: 400 },
      { id: 'bg4_defend', stage: 4, label: 'Broke a Bandit Siege', summary: 'Held the timber gate through dusk until dawn.', attrBonus: {}, skillBonus: { tactics: 15, engineering: 12 }, traitBonus: { valor: 1 } },
    ],
  },
  {
    stage: 5,
    title: 'Calling in Arsantara',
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
