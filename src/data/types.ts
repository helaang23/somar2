// Core TypeScript schema for Sunsplit: Realms of Solmar

export type CultureId =
  | 'aurelia'
  | 'brevand'
  | 'qazari'
  | 'gaeloc'
  | 'volgrad'
  | 'khorgan'
  | 'skarheim';

export type KingdomId =
  | 'aurelia_north'
  | 'aurelia_south'
  | 'aurelia_west'
  | 'brevand'
  | 'qazari'
  | 'gaeloc'
  | 'volgrad'
  | 'khorgan'
  | 'skarheim'
  | 'player_kingdom';

export type BiomeType =
  | 'meadow'
  | 'forest'
  | 'mountain'
  | 'desert'
  | 'steppe'
  | 'snow'
  | 'coast'
  | 'sea';

export type TimeMood = 'daylight' | 'golden' | 'sunset' | 'night' | 'dawn';

export type QualityPreset = 'auto' | 'low' | 'medium' | 'high' | 'ultra';

export type CameraMode = '1p' | '3p' | 'overhead';

export type GameScreen =
  | 'menu'
  | 'creation'
  | 'campaign'
  | 'town'
  | 'battle'
  | 'inventory'
  | 'character'
  | 'forge'
  | 'arena'
  | 'dialogue'
  | 'kingdom'
  | 'encyclopedia'
  | 'party'
  | 'clan'
  | 'quests'
  | 'settings';

export type SiegeEngineKind = 'ram' | 'tower' | 'ballista' | 'fire_ballista' | 'onager' | 'fire_onager' | 'trebuchet';
export type BattleType = 'field' | 'siege' | 'arena' | 'naval';

/** A translatable sentence: a key plus parameters. Parameters starting with "@" are keys themselves. */
export interface Msg {
  k: string;
  p?: Record<string, string | number>;
}

export type Language = 'id' | 'en';

export type HitZone = 'head' | 'body' | 'arms' | 'legs' | 'mount';

export interface ZoneArmor {
  head: number;
  body: number;
  arms: number;
  legs: number;
}

export type TroopArchetype =
  | 'recruit' | 'footman' | 'marksman' | 'shield' | 'shock' | 'archer' | 'crossbow'
  | 'skirmisher' | 'cavalry' | 'horse_archer' | 'mariner' | 'noble_foot' | 'noble_archer';

export type RulePreset = 'freebooter' | 'warrior' | 'bannerlord' | 'custom';

export interface CampaignRules {
  preset: RulePreset;
  damageToPlayer: 1 | 0.75 | 0.5 | 0.25;
  damageToFriends: 1 | 0.75 | 0.5;
  combatAI: 'normal' | 'veteran' | 'master';
  blocking: 'manual' | 'auto';
  friendlyFire: 0 | 0.5 | 1;
  recruitment: 'hard' | 'medium' | 'easy';
  mapSpeedBonus: 0 | 0.05 | 0.1;
  heroDeath: 'disabled' | 'reduced' | 'realistic';
  ironman: boolean;
}

export type AttackDir = 'up' | 'down' | 'left' | 'right';

export type DamageType = 'cut' | 'pierce' | 'blunt';

export type WeaponKind =
  | 'sword_1h'
  | 'sword_2h'
  | 'sword_bastard'
  | 'axe_1h'
  | 'axe_2h'
  | 'mace_1h'
  | 'mace_2h'
  | 'spear'
  | 'lance'
  | 'polearm_2h'
  | 'dagger'
  | 'bow'
  | 'crossbow'
  | 'sling'
  | 'javelin'
  | 'throwing_axe'
  | 'throwing_knife'
  | 'stones'
  | 'shield';

export type ArmorMaterial = 'cloth' | 'leather' | 'mail' | 'scale' | 'lamellar' | 'plate';

export type ItemQuality = 'rusty' | 'plain' | 'fine' | 'lordly' | 'legendary';

export type ItemCategory =
  | 'weapon'
  | 'shield'
  | 'head'
  | 'cape'
  | 'body'
  | 'hands'
  | 'legs'
  | 'mount'
  | 'harness'
  | 'ammo'
  | 'banner'
  | 'goods'
  | 'material';

export type EquipSlot =
  | 'head'
  | 'cape'
  | 'body'
  | 'hands'
  | 'legs'
  | 'mount'
  | 'harness'
  | 'weapon0'
  | 'weapon1'
  | 'weapon2'
  | 'weapon3'
  | 'banner';

export type WorkshopType = 'brewery' | 'linen_weavery' | 'olive_press' | 'pottery' | 'silversmith' | 'smithy' | 'tannery' | 'velvet_weavery' | 'wine_press' | 'carpenter' | 'weaver';

export type LoadoutType = 'battle' | 'civilian' | 'stealth';

export type AttributeId = 'vig' | 'ctr' | 'end' | 'cng' | 'soc' | 'int';

export type SkillId =
  | 'one_handed'
  | 'two_handed'
  | 'polearms'
  | 'bow'
  | 'crossbow'
  | 'throwing'
  | 'riding'
  | 'athletics'
  | 'smithing'
  | 'scouting'
  | 'tactics'
  | 'roguery'
  | 'charm'
  | 'leadership'
  | 'trade'
  | 'steward'
  | 'medicine'
  | 'engineering'
  | 'mariner'
  | 'boatswain'
  | 'shipmaster';

export type TraitId = 'honor' | 'mercy' | 'valor' | 'generosity' | 'calculating';

export type ClanRoleId = 'quartermaster' | 'surgeon' | 'scout' | 'engineer' | 'navigator' | 'first_mate';

export type SquadGroup = 'all' | 'infantry' | 'archers' | 'cavalry' | 'horse_archers' | 'skirmishers' | 'guard' | 'left' | 'right';
/** How the weapon in hand is being used. */
export type GripMode = 'swing' | 'thrust' | 'brace' | 'couch' | '1h' | '2h' | 'throw' | 'melee';

export type FormationType =
  | 'line'
  | 'shield_wall'
  | 'loose'
  | 'circle'
  | 'square'
  | 'skein'
  | 'column'
  | 'scatter';

export type OrderType =
  | 'move'
  | 'follow'
  | 'charge'
  /** Everyone at the enemy division the commander points out. */
  | 'focus'
  /** A ring of men around the commander, wherever he goes. */
  | 'guard'
  /** Wide around the enemy's side, then in. */
  | 'flank'
  | 'advance'
  | 'fallback'
  | 'stop'
  | 'retreat'
  | 'face'
  | 'hold_fire'
  | 'fire_at_will'
  | 'mount'
  | 'dismount'
  | 'delegate';

export interface BannerConfig {
  pattern: 'plain' | 'halved' | 'quartered' | 'chevron' | 'cross' | 'sunburst';
  primaryColor: string;
  secondaryColor: string;
  emblem: 'sun' | 'crown' | 'eagle' | 'stag' | 'wolf' | 'crescent' | 'raven' | 'axe' | 'shield' | 'tower';
  emblemColor: string;
  motto: string;
}

export interface CharacterAppearance {
  gender: 'male' | 'female';
  skinTone: number;
  build: number; // 0.85..1.18
  hairStyle: number;
  beardStyle: number;
  hairColor: string;
  age: number;
  /** Full face description; the fields above are derived from it. */
  dna: FaceDNA;
}

/** Every slider is 0..1 with 0.5 = average unless noted. */
export interface FaceDNA {
  gender: 'male' | 'female';
  height: number; build: number; muscle: number;
  /** Years, 18..75. */
  age: number;
  skinTone: number;
  faceWidth: number; jawWidth: number; jawAngle: number; chinLength: number; chinWidth: number; chinProtrusion: number;
  cheekHeight: number; cheekDepth: number; foreheadHeight: number;
  eyeSize: number; eyeWidth: number; eyeSpacing: number; eyeHeight: number; eyeTilt: number; eyeDepth: number; eyelid: number;
  irisColor: number; sclera: number;
  browStyle: number; browHeight: number; browTilt: number; browThickness: number; browSpacing: number; browColor: number;
  noseLength: number; noseWidth: number; noseBridge: number; noseTip: number; nostril: number; noseAngle: number;
  mouthWidth: number; mouthHeight: number; upperLip: number; lowerLip: number; mouthCorner: number;
  earSize: number; earAngle: number; earHeight: number;
  hairStyle: number; hairColor: number; beardStyle: number; beardColor: number;
  marking: number; markingOpacity: number;
  voicePitch: number; voiceArchetype: VoiceArchetype;
}

export type VoiceArchetype = 'male_deep' | 'male_young' | 'male_elder' | 'female_noble' | 'female_warm' | 'gruff_bandit';

export interface CultureFeat {
  label: string;
  positive: boolean;
  key: string;
  value: number;
}

export interface CultureDef {
  id: CultureId;
  name: string;
  subtitle: string;
  description: string;
  surnamePrefix: string[];
  surnameSuffix: string[];
  maleNames: string[];
  femaleNames: string[];
  rulingTitle: { male: string; female: string };
  nobleTitle: { male: string; female: string };
  militaryTitle: string;
  exonyms: Record<CultureId, string>;
  shipName: string;
  shipType: 'dromon' | 'roundship' | 'ghurab' | 'birlinn' | 'lodya' | 'none' | 'drakkar';
  signatureWeapons: string[];
  feats: CultureFeat[];
  palette: {
    primary: string;
    secondary: string;
    accent: string;
    clothTint: string;
  };
  hasMariner: boolean;
  allMariners?: boolean;
}

export interface TroopDef {
  id: string;
  name: string;
  culture: CultureId;
  tier: number;
  branch: 'common' | 'noble' | 'mariner' | 'bandit' | 'villager' | 'militia' | 'caravan' | 'minor' | 'mercenary';
  /** Minor clan the unit serves. */
  clan?: string;
  archetype: TroopArchetype;
  role: 'infantry' | 'archer' | 'cavalry' | 'horse_archer';
  isMariner: boolean;
  requiresHorse: boolean;
  hp: number;
  /** Sum of all zones; see `zones` for what a blow actually meets. */
  armor: number;
  zones: ZoneArmor;
  /** Main weapon skill. */
  skill: number;
  mountHp: number;
  mountArmor: number;
  /** Seconds-independent handling rating, 100 = average. */
  weaponSpeed: number;
  reach: number;
  ammo: number;
  /** Side-arm raw damage for marksmen once ammunition or distance runs out. */
  meleeDamage: number;
  weaponName: string;
  weaponKind: WeaponKind;
  damage: number;
  damageType: DamageType;
  hasShield: boolean;
  shieldHp: number;
  mounted: boolean;
  speed: number;
  wage: number;
  upgradeCost: number;
  upgradeTo: string[];
  helmetStyle: 'conical' | 'nasal' | 'great' | 'spangen' | 'turban' | 'hood' | 'winged' | 'cap' | 'coif' | 'wrap' | 'veil' | 'furhat' | 'none';
  skills: {
    riding: number;
    athletics: number;
    bow: number;
    oneHanded: number;
    throwing: number;
    polearm: number;
    twoHanded: number;
    crossbow: number;
  };
}

export interface KingdomDef {
  id: KingdomId;
  name: string;
  shortName: string;
  culture: CultureId;
  rulerName: string;
  rulerGender: 'male' | 'female';
  clanName: string;
  banner: BannerConfig;
  lore: string;
  homeSettlementId: string;
  allies?: KingdomId[];
  atWarWith: KingdomId[];
  policies: string[];
  tribute: Partial<Record<KingdomId, number>>;
}

export interface MinorClanDef {
  id: string;
  name: string;
  culture: CultureId;
  leader: string;
  specialty: string;
  feePerDay: number;
  troopId: string;
  strength: number;
  hiredBy: KingdomId | null;
}

export interface BanditFactionDef {
  id: string;
  name: string;
  biome: BiomeType;
  isNaval: boolean;
  leaderTitle: string;
  troopId: string;
  baseSize: number;
}

export interface ItemDef {
  id: string;
  name: string;
  category: ItemCategory;
  weaponKind?: WeaponKind;
  damageType?: DamageType;
  damage?: number;
  reach?: number;
  speed?: number;
  handling?: number;
  ammo?: number;
  shieldHp?: number;
  armor?: number;
  armorMaterial?: ArmorMaterial;
  mountSpeed?: number;
  mountHp?: number;
  mountCharge?: number;
  weight: number;
  value: number;
  tier: number;
  quality: ItemQuality;
  culture?: CultureId;
  twoHandedOnly?: boolean;
  toggleableBastard?: boolean;
  bonusVsShield?: number;
  nonLethal?: boolean;
  civilianAllowed?: boolean;
  customHeirloom?: boolean;
  /** Thrown to draw a guard away. */
  distraction?: boolean;
  crouchShot?: boolean;
  mountedReload?: boolean;
  couchable?: boolean;
  braceable?: boolean;
  mountClass?: 'pack' | 'riding' | 'war' | 'noble';
  mountManeuver?: number;
  /** Arrows, bolts and shot feed the launcher carried in another slot. */
  ammoFor?: 'arrow' | 'bolt' | 'sling_stone';
  livestock?: boolean;
  bannerEffect?: string;
  bannerPower?: number;
  smithingMaterial?: 'crude' | 'iron' | 'steel' | 'fine_steel' | 'solmar_steel' | 'oak' | 'charcoal' | 'ore';
}

export interface InventoryItem {
  uid: string;
  itemId: string;
  customItem?: ItemDef;
  count: number;
  locked?: boolean;
}

export interface PerkDef {
  id: string;
  skill: SkillId;
  levelReq: number;
  name: string;
  /** Which of the two paths of its rung. */
  pick: 'a' | 'b';
  role: 'Personal' | 'Captain' | 'Governor' | 'Leader' | 'Role';
  statKey: string;
  value: number;
  row?: number;
}

export interface SkillDef {
  id: SkillId;
  attribute: AttributeId;
  name: string;
  description: string;
  passiveLabel: string;
  passivePerPoint: string;
  icon: string;
  perks: PerkDef[];
}

export interface SkillState {
  level: number;
  xp: number;
  focus: number; // 0..5
  unlockedPerks: string[];
}

export interface BackgroundChoice {
  id: string;
  stage: number; // 0..5
  label: string;
  summary: string;
  attrBonus: Partial<Record<AttributeId, number>>;
  skillBonus: Partial<Record<SkillId, number>>;
  traitBonus: Partial<Record<TraitId, number>>;
  denarBonus?: number;
}

export interface SettlementDef {
  id: string;
  name: string;
  /** Names it bore before, oldest first. */
  formerNames: string[];
  /** People whose tongue the present name belongs to. */
  nameCulture?: CultureId;
  /** Absolute day a foreign ruler took it, while the old name still holds. */
  takenDay?: number;
  type: 'town' | 'castle' | 'port' | 'village';
  ownerKingdom: KingdomId;
  originalCulture: CultureId;
  biome: BiomeType;
  x: number;
  z: number;
  prosperity: number;
  garrison: number;
  militia: number;
  food: number;
  security: number;
  loyalty: number;
  taxLevel: 'low' | 'normal' | 'high';
  shipyardLevel: number; // 0 if inland, 1..3 if port
  boundVillageIds: string[];
  parentSettlementId?: string;
  localGoods: string[];
  buildings: { id: string; name: string; level: number; maxLevel: number }[];
  /** Works in hand, first in line first; `left` counts work units. */
  queue?: { id: string; left: number; total: number }[];
  /** Coin set aside to hurry the works. */
  reserve?: number;
  notables: { id: string; name: string; role: string; power: number; relation: number; gender?: 'male' | 'female' }[];
  governorName?: string;
  /** Running siege: attacking party and hours elapsed. */
  siege?: { by: string; hours: number } | null;
  /** Absolute hour envoys will next be heard. */
  parleyUntil?: number;
  /** Villages: hours of smoke left after a raid. */
  raidedHours?: number;
  autoRecruit?: boolean;
  /** Clan holding the fief; 'player' for the hero's own. */
  ownerClanId?: string;
  /** Denars per day the clan allows for this garrison. */
  wageBudget?: number;
  /** Last visit's volunteer refresh day. */
  volunteers?: { notableId: string; troopId: string }[];
  bannedUntil?: number;
  hasBanditHideoutNearby?: boolean;
  continuousProject?: 'irrigation' | 'festival' | 'militia' | 'housing';
  garrisonWageCap?: number;
}

export interface HeroCharacter {
  id: string;
  name: string;
  title: string;
  culture: CultureId;
  kingdom: KingdomId;
  appearance: CharacterAppearance;
  banner: BannerConfig;
  level: number;
  xp: number;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  attributePoints: number;
  focusPoints: number;
  attributes: Record<AttributeId, number>;
  background: string[];
  skills: Record<SkillId, SkillState>;
  traits: Record<TraitId, number>; // -2..+2
  /** Slots hold the uid of an inventory entry's item id; equipped pieces live only here, never in the pack. */
  loadouts: Record<LoadoutType, Partial<Record<EquipSlot, string>>>;
  activeLoadout: LoadoutType;
  focusBonus?: number;
  renown: number;
  /** Counted deeds that shape bynames: seaWins, defended, executions, oathbreak and the like. */
  deeds?: Record<string, number>;
  /** Houses that hold a death against the hero. */
  bloodDebt?: string[];
  influence: number;
  gold: number;
  /** Whole household, the hero excluded. */
  family: FamilyMember[];
  heirId: string | null;
  spouseId: string | null;
}

export type EducationFocus = 'none' | 'warrior' | 'steward' | 'envoy' | 'scholar';

export interface FamilyMember {
  id: string;
  name: string;
  relation: 'grandfather' | 'grandmother' | 'father' | 'mother' | 'sibling' | 'spouse' | 'child';
  gender: 'male' | 'female';
  culture: CultureId;
  /** Second half of a blended heritage. */
  culture2?: CultureId;
  age: number;
  seed: number;
  alive: boolean;
  education: EducationFocus;
  /** Years spent under each tutor. */
  schooling?: Partial<Record<EducationFocus, number>>;
  role: 'none' | 'companion' | 'party_leader' | 'governor';
  governorOf?: string;
  bond: number;
  traits: Record<TraitId, number>;
}

export interface TutorialState {
  active: boolean;
  step: number;
  collapsed: boolean;
  /** Counters reached inside the current step. */
  flags: Record<string, number>;
  done: number[];
}

export interface CompanionDef {
  id: string;
  name: string;
  epithet: string;
  culture: CultureId;
  gender: 'male' | 'female';
  cost: number;
  role: ClanRoleId | null;
  recruited: boolean;
  level: number;
  skills: Partial<Record<SkillId, number>>;
  bio: string;
  leadingSubParty: boolean;
  /** Absolute day a wound taken in battle has healed. */
  hurtUntil?: number;
  /** Drinks only in harbour towns, and only when the sea is open. */
  naval?: boolean;
  relation: number;
  loadout: Partial<Record<EquipSlot, string>>;
}

export interface PartyTroopStack {
  troopId: string;
  count: number;
  wounded: number;
  /** Experience pooled by the stack, spent on upgrades. */
  xp?: number;
}

export interface MapParty {
  id: string;
  name: string;
  kind: 'bandit' | 'lord' | 'caravan' | 'companion' | 'naval_raider' | 'villager';
  kingdom?: KingdomId;
  factionId?: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  speed: number;
  size: number;
  troops: PartyTroopStack[];
  isNaval: boolean;
  targetSettlementId?: string;
  homeSettlementId?: string;
  leaderName: string;
  relation: number;
  patrolAngle: number;
  heroId?: string;
  /** What the party is doing right now, for tooltips. */
  goal?: 'patrol' | 'chase' | 'flee' | 'siege' | 'raid' | 'travel' | 'follow' | 'escort';
  wealth?: number;
  /** Absolute hour until which the party avoids fights. */
  restUntil?: number;
  /** Map hour (`mapHour`) of the next change of plan. */
  thinkAt?: number;
  armyId?: string;
  /** A bandit camp: never moves, and feeds the bands of its region until it is cleared. */
  hideout?: boolean;
  /** Locked in a running battle on the map. */
  battleId?: string;
  /** Map hour a clan fleet makes land again. */
  sailUntil?: number;
}

export interface NpcHero {
  id: string;
  name: string;
  culture: CultureId;
  gender: 'male' | 'female';
  kingdom: KingdomId | null;
  clanId: string;
  role: 'ruler' | 'lord' | 'lady' | 'notable' | 'companion' | 'merchant' | 'bandit';
  age: number;
  relation: number;
  traits: Record<TraitId, number>;
  married: boolean;
  spouseId?: string | null;
  parentId?: string | null;
  /** 0..100 romance progress with the player. */
  romance: number;
  captiveOf?: string | null;
  fallen?: boolean;
  seed: number;
  /** Deadline, in absolute days, until a failed persuasion can be retried. */
  persuadeAgain?: number;
  /** Last day the hero spoke with them through the bars. */
  visitedDay?: number;
}

export interface NobleClan {
  id: string;
  name: string;
  leaderId: string;
  culture: CultureId;
  kingdom: KingdomId;
  tier: number;
  strength: number;
  fiefIds: string[];
  relation: number;
  color: string;
  influence: number;
}

export interface ArmyState {
  id: string;
  leaderPartyId: string;
  memberPartyIds: string[];
  cohesion: number;
  kingdom?: KingdomId;
  /** Absolute hour by which the called hosts should have come in. */
  gatherUntil?: number;
  targetId?: string;
}

/** Two hosts at blows on the map; anyone near enough may still join. */
export interface FieldBattle { id: string; x: number; z: number; a: string[]; b: string[]; start: { a: number; b: number }; until: number }
export type ChronicleKind = 'war' | 'peace' | 'siege' | 'capture' | 'marriage' | 'tournament' | 'battle' | 'realm' | 'death';
export interface ChronicleEntry { id: number; day: number; year: number; season: number; kind: ChronicleKind; msg: Msg; mine?: boolean }
/** Standing orders for parties led by the clan's own people. */
export interface ClanOrders { raid: boolean; donate: boolean; join: boolean; naval: boolean }

export interface ServiceState {
  kind: 'none' | 'mercenary' | 'vassal' | 'ruler';
  kingdom: KingdomId | null;
  /** Absolute day the mercenary contract ends. */
  until: number;
  /** Denars paid per influence earned while under contract. */
  payPerInfluence: number;
}

export interface EncounterState {
  partyId: string;
  allyCount: number;
  enemyCount: number;
  allyPower: number;
  enemyPower: number;
  hostile: boolean;
  /** Set when the other side forced the meeting. */
  attackedByThem: boolean;
  /** Hosts near enough to take a side. */
  allyJoin?: { name: string; count: number }[];
  enemyJoin?: { name: string; count: number }[];
}

export interface BattleReport {
  outcome: 'victory' | 'defeat' | 'retreat';
  /** Head counts at the start, and a stage of a longer siege. */
  ours?: number;
  theirs?: number;
  phases?: number;
  stage?: SiegeStage;
  hostLosses?: { name: string; side: 'ally' | 'enemy'; down: number; of: number }[];
  type: BattleType;
  enemyName: string;
  autoResolved: boolean;
  playerKills: number;
  enemyWounded: number;
  enemyFallen: number;
  allyWounded: PartyTroopStack[];
  allyFallen: PartyTroopStack[];
  prisoners: PartyTroopStack[];
  loot: { itemId: string; count: number }[];
  gold: number;
  renown: number;
  influence: number;
  morale: number;
  xp: number;
  /** Lord taken captive, if any. */
  capturedHeroId?: string;
  playerWounded: boolean;
}

export interface WorkshopDef {
  id: string;
  settlementId: string;
  type: WorkshopType;
  name: string;
  rawMaterial: string;
  dailyProfit: number;
  cost: number;
}

export interface CaravanDef {
  id: string;
  leaderName: string;
  companionId?: string;
  originSettlementId: string;
  targetSettlementId: string;
  dailyProfit: number;
  escortSize: number;
  /** Never enters realms at war with the hero's side. */
  avoidWar?: boolean;
  /** Keeps to one road when set, else follows the best prices. */
  routeId?: string | null;
  x: number;
  z: number;
}

export interface QuestDef {
  id: string;
  title: Msg;
  giverId: string;
  giverName: string;
  settlementId: string;
  type: 'hideout' | 'escort' | 'delivery' | 'tournament' | 'diplomacy' | 'ambush' | 'poachers' | 'train' | 'dispute' | 'captives';
  /** Party on the map this task is about. */
  partyId?: string;
  description: Msg;
  targetX?: number;
  targetZ?: number;
  progress: number;
  goal: number;
  rewardDenar: number;
  rewardRenown: number;
  rewardInfluence: number;
  completed: boolean;
  daysLeft: number;
  accepted?: boolean;
  failed?: boolean;
  /** Goal met but reward not yet collected. */
  ready?: boolean;
  targetSettlementId?: string;
  targetItemId?: string;
}

export interface CouncilVote {
  id: string;
  type: 'policy' | 'fief' | 'war' | 'peace' | 'expel' | 'ruler';
  /** Who gains by it: the clan named for a fief or a crown. */
  candidate?: string;
  overridden?: boolean;
  /** Policy id, settlement id or kingdom id the vote is about. */
  subject: string;
  /** Policy votes: enact or repeal. */
  repeal?: boolean;
  supportPct: number;
  supporters: string[];
  opponents: string[];
  costInfluence: number;
  /** Percent weight the hero staked, and on which side. */
  stake?: 0 | 30 | 70;
  against?: boolean;
  resolved: boolean;
}

export interface SmithingPart {
  id: string;
  slot: 'blade' | 'guard' | 'grip' | 'pommel';
  name: string;
  tier: number;
  weight: number;
  reach: number;
  damage: number;
  speed: number;
  handling: number;
  cost: { iron: number; steel: number; fine_steel: number; oak: number; charcoal: number };
  weaponType?: 'sword' | 'axe' | 'mace' | 'polearm' | 'javelin';
}

export interface SmithingOrder {
  id: string;
  clientName: string;
  weaponType: 'sword' | 'axe' | 'mace' | 'polearm';
  targetDamage: number;
  targetReach: number;
  targetHandling: number;
  difficulty: number;
  rewardDenar: number;
  completed: boolean;
}

export interface MarketPriceEntry {
  itemId: string;
  stock: number;
  priceMult: number;
}

export interface MobileHudElementConfig {
  x: number; // % from left/right edge
  y: number; // % from bottom
  scale: number; // 0.7..1.4
  opacity: number; // 0.3..1.0
}

export interface GameSettings {
  quality: QualityPreset;
  fpsTarget: 30 | 60;
  /** 1 = as painted; the player may lift or lower the whole picture. */
  brightness: number;
  timeMood: TimeMood;
  autoTimeCycle: boolean;
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  ambienceVolume: number;
  voiceVolume: number;
  npcVoice: boolean;
  autoAdvance: boolean;
  showMusicBadge: boolean;
  muted: boolean;
  forceMobileHud: boolean;
  leftHanded: boolean;
  /** 0.4..2, how far the view turns for one stroke of mouse or thumb. */
  lookSensitivity: number;
  simpleTapAttack: boolean;
  showSquadBanners: boolean;
  showTelemetry: boolean;
  warSailsNaval: boolean;
  /** Cascaded sun shadows; off falls back to one small camera-following map. */
  csmShadows: boolean;
  /** 0..1.5 multiplier on the preset's blade budget. */
  grassDensity: number;
  /** 0..2 multiplier for grass, foliage, cloth and motes. */
  windStrength: number;
  dustMotes: boolean;
  /** Ignore public/models/*.glb and always use the built-in articulated rigs. */
  forceProcedural: boolean;
  planarReflections: boolean;
  /** Exactly one curve is ever applied. */
  toneCurve: 'aces' | 'filmic';
  bloom: boolean;
  volumetricLight: boolean;
  colorGrading: boolean;
  hudElements: Record<string, MobileHudElementConfig>;
  /** Men on the field at once; 0 picks one for the device. */
  battleSize: 0 | 40 | 60 | 80 | 100 | 200 | 300 | 500 | 750 | 1000;
  waveRule: WaveRule;
  spawnPriority: SpawnPriority;
  /** Draw the lines up before the horn. */
  orderOfBattle: boolean;
}

export interface WorldClock {
  day: number; // 1..21 per season
  season: 0 | 1 | 2 | 3; // Spring, Summer, Autumn, Winter (84 days/year)
  year: number;
  hour: number; // 0..24
  speed: 0 | 1 | 2;
}

export interface ArenaState {
  active: boolean;
  round: number; // 1..4 (4v4v4v4, 2v2, 1v1, Champion)
  betAmount: number;
  odds: number;
  wins: number;
  totalPot: number;
  mode: 'town' | 'quick';
  settlementName: string;
  prizeItemId: string;
}

/** One lord's men, the garrison or the militia: losses are paid by whoever brought them. */
export interface HostParty {
  /** 'player', a map party id, 'garrison' or 'militia'. */
  id: string;
  name: string;
  troops: PartyTroopStack[];
  /** Bearing from the battlefield to where they came from on the map. */
  yaw?: number;
}
export type WaveRule = 3 | 4 | 5 | 'unlimited';
export type SpawnPriority = 'balanced' | 'high' | 'low' | 'proportional';
/** Parts of a siege: the wall, the last stand at the keep, and fights in the open before the gate. */
export type SiegeStage = 'walls' | 'keep' | 'sally' | 'relief';

export interface ActiveBattleSetup {
  type: BattleType;
  /** Translatable names. */
  title: Msg;
  enemyName: string;
  enemyKingdom: KingdomId | 'bandit';
  playerTroops: PartyTroopStack[];
  enemyTroops: PartyTroopStack[];
  biome: BiomeType;
  isSiegeAttacker?: boolean;
  arenaRound?: number;
  shipType?: CultureDef['shipType'];
  settlementId?: string;
  partyId?: string;
  /** Extra allied hosts fighting beside the player. */
  allyTroops?: PartyTroopStack[];
  allyHosts?: HostParty[];
  enemyHosts?: HostParty[];
  stage?: SiegeStage;
  /** A running battle on the map this fight decides. */
  battleId?: string;
  /** Won, the place is plundered. */
  raid?: boolean;
  crowd?: boolean;
  /** Small fights away from the lists: a paved lane, a castle yard, an outlaw camp. */
  ground?: 'street' | 'yard' | 'lair';
}

export interface BattleTelemetryEvent {
  id: number;
  msg: Msg;
  tone: 'neutral' | 'positive' | 'negative' | 'gold';
}

export interface BattleKillFeedItem {
  id: number;
  attacker: string;
  victim: string;
  weapon: string;
  side: 'ally' | 'enemy';
  outcome: 'wounded' | 'unconscious' | 'unhorsed';
  byPlayer?: boolean;
}

export interface BattleSnapshot {
  running: boolean;
  type: BattleType;
  title: Msg;
  /** Summed calculateUnitPower of everyone still standing. */
  allyPower: number;
  enemyPower: number;
  phase: 'setup' | 'clash' | 'standoff' | 'dominance';
  weapons: { name: string; ammo: number; maxAmmo: number; kind: string }[];
  allyMorale: number;
  enemyMorale: number;
  blockDir?: AttackDir;
  heading: number;
  blips: { x: number; z: number; side: 'ally' | 'enemy' }[];
  casualties: { ally: PartyTroopStack[]; enemy: PartyTroopStack[] };
  crosshairHit?: 'hit' | 'head' | 'glance' | 'block' | 'parry';
  allyTotal: number;
  allyAlive: number;
  allyReserve: number;
  enemyTotal: number;
  enemyAlive: number;
  enemyReserve: number;
  /** Which wave of the battle this is, starting at 1. */
  stagePhase: number;
  battleSize: number;
  wave: { phase: number; ally: number; enemy: number; until: number } | null;
  deploying: boolean;
  stage?: SiegeStage;
  innerHp?: number;
  /** The gate on the field is ours to hold. */
  gateMine?: boolean;
  divisions?: { squad: Exclude<SquadGroup, 'all'>; count: number; formation: FormationType; captain: string | null; troops: { troopId: string; count: number }[] }[];
  playerHp: number;
  playerMaxHp: number;
  mountHp: number;
  mountMaxHp: number;
  isMounted: boolean;
  shieldHp: number;
  shieldMaxHp: number;
  ammo: number;
  maxAmmo: number;
  activeWeaponSlot: number;
  activeWeaponName: string;
  weaponMode: string;
  cameraMode: CameraMode;
  selectedSquad: SquadGroup;
  /** Every division under command right now; all of them when none is singled out. */
  picked: Exclude<SquadGroup, 'all'>[];
  delegated: Exclude<SquadGroup, 'all'>[];
  /** Men in each division on the field. */
  squadSize: Partial<Record<Exclude<SquadGroup, 'all'>, number>>;
  mode: GripMode;
  modes: number;
  locked: boolean;
  walking: boolean;
  crouching: boolean;
  sheathed: boolean;
  fast: boolean;
  names: boolean;
  /** What the use key would do here. */
  use: Msg | null;
  /** Seconds until the engine the hero is serving can shoot again; undefined away from one. */
  serving?: number;
  currentOrder: string;
  /** What each division that still has men is doing. */
  orders?: Partial<Record<Exclude<SquadGroup, 'all'>, OrderType>>;
  currentFormation: FormationType;
  slowMo: boolean;
  commanding: boolean;
  paused: boolean;
  wind: { x: number; z: number };
  playerDown: boolean;
  spectatingName: string;
  gateHp?: number;
  gateMaxHp?: number;
  shipSpeedPct?: number;
  shipSailMode?: 'furl' | 'half' | 'full' | 'oars';
  enemyShipHp?: number;
  playerShipHp?: number;
  killFeed: BattleKillFeedItem[];
  telemetry: BattleTelemetryEvent[];
  outcome: 'ongoing' | 'victory' | 'defeat' | 'retreat';
  playerKills: number;
  activeUnitCount: number;
  fps: number;
  drawCalls: number;
  rangedSpread?: number;
  isDrawingRanged?: boolean;
  attackDir?: AttackDir;
  isCouchedLance?: boolean;
  isBlocking?: boolean;
  targetName?: string;
  targetSide?: 'ally' | 'enemy';
  targetDistance?: number;
  damagePopups?: { id: number; amount: number; type: DamageType; absorbed: number; zone: HitZone; glancing: boolean; mine: boolean; sx: number; sy: number }[];
  /** Side the nearest attacker is winding up from. */
  incomingDir?: AttackDir;
  holdFire?: boolean;
  targetHp?: number;
  playerShipMax?: number;
  /** Seconds until the deck engine can fire again. */
  volleyIn?: number;
}

export interface ProjectedMarker {
  id: string;
  kind: 'squad' | 'town' | 'castle' | 'port' | 'village' | 'player' | 'party' | 'battle' | 'quest';
  x: number;
  y: number;
  visible: boolean;
  label?: string;
  count?: number;
  color?: string;
  emblemColor?: string;
  isEnemy?: boolean;
  banditNearby?: boolean;
  /** Owner's realm, for the colour of the plate. */
  kingdom?: string;
  siege?: boolean;
  raided?: boolean;
}

export type Expression = 'neutral' | 'smile' | 'angry' | 'stern' | 'suspicious';

export interface DialogueChoice {
  id: string;
  label: Msg;
  hint?: Msg;
  disabled?: boolean;
  tone?: 'good' | 'bad' | 'gold';
}

export interface DialogueState {
  heroId: string;
  node: string;
  speech: Msg;
  expression: Expression;
  mood: 'peace' | 'court' | 'hostile';
  choices: DialogueChoice[];
  partyId?: string;
  settlementId?: string;
  persuasion?: { goal: string; pips: number; tries: number; options: { trait: TraitId | 'charm'; chance: number; key: string }[] };
}

export interface ShipState { hp: number; modules: Record<string, string>; roof: string | null }
export interface RelicDef { id: string; name: string; itemId: string; culture: CultureId; holder: string; day: number }
export interface CampaignState {
  version: number;
  slotName: string;
  savedAt: number;
  clock: WorldClock;
  hero: HeroCharacter;
  partyX: number;
  partyZ: number;
  partyTargetX: number | null;
  partyTargetZ: number | null;
  partyOnShip: boolean;
  currentShipType: string;
  /** False while the party only hires passage on a round ship. */
  ownsShip?: boolean;
  /** Condition and fittings of the hero's own hull. */
  ship?: ShipState;
  /** Finished hulls waiting in each harbour. */
  yards?: Record<string, string[]>;
  /** Named things of legend and who has them. */
  relics?: RelicDef[];
  /** Tournament wins by name, for the board outside the arena. */
  champions?: Record<string, number>;
  /** Five-day spell in which a town's free company was last hired. */
  mercWeek?: Record<string, number>;
  /** Day the hero last bought the house a round. */
  roundDay?: number;
  morale: number;
  foodDays: number;
  partySpeed: number;
  troops: PartyTroopStack[];
  captives: PartyTroopStack[];
  inventory: InventoryItem[];
  companions: CompanionDef[];
  /** Definitions of hand-forged pieces, worn or packed. */
  customItems: Record<string, ItemDef>;
  settlements: SettlementDef[];
  kingdoms: KingdomDef[];
  minorClans: MinorClanDef[];
  rules: CampaignRules;
  tutorial: TutorialState;
  clanName: string;
  crime: Partial<Record<KingdomId, number>>;
  service: ServiceState;
  heroes: NpcHero[];
  /** Stock per settlement and item; price follows stock. */
  market: Record<string, Record<string, number>>;
  /** How many hours of marching the map is ahead of the calendar; see `mapHour`. */
  mapLead?: number;
  /** Map hours. */
  disorganizedUntil: number;
  unpaidDays: number;
  moraleEvents: { k: string; value: number; days: number }[];
  weather: 'clear' | 'rain' | 'storm' | 'snow';
  /** Map hour until which hostile parties leave the hero alone after a fight. */
  graceUntil: number;
  /** Rolling seed for everything random on the map. */
  rngSeed: number;
  /** Absolute day of the last tournament won or lost per settlement. */
  tournaments: Record<string, number>;
  /** Absolute hour the party camps until. */
  waitingUntil: number;
  battleReport?: BattleReport | null;
  /** Realms at war with the hero's clan while it serves no crown. */
  clanWars: KingdomId[];
  /** Absolute day a sworn truce lasts until. */
  truces: Record<string, number>;
  fieldBattles: FieldBattle[];
  /** A running battle or siege the hero has ridden up to. */
  meeting: { kind: 'battle' | 'siege'; id: string; assault?: boolean } | null;
  chronicle: ChronicleEntry[];
  clanOrders: ClanOrders;
  /** Back streets under the clan's thumb, by settlement. */
  alleys: string[];
  /** Quarters already seen, so they can be reached at once: `town:district`. */
  known: string[];
  /** Times the guards have warned the hero during this visit. */
  guardWarnings: number;
  /** Absolute hour prisoners can next be asked to join. */
  unlockCaptiveAt?: number;
  smuggled: number;
  /** Part-eaten sack carried into tomorrow. */
  foodDebt: number;
  gameOver?: boolean;
  seenGuides?: string[];
  mapParties: MapParty[];
  workshops: WorkshopDef[];
  caravans: CaravanDef[];
  quests: QuestDef[];
  councilVotes: CouncilVote[];
  smithingOrders: SmithingOrder[];
  smithingMaterials: {
    ore: number;
    iron: number;
    steel: number;
    fine_steel: number;
    /** Slag-heavy first melt, and the star-bright last one. */
    crude: number;
    solmar: number;
    oak: number;
    charcoal: number;
  };
  unlockedSmithParts: string[];
  currentSettlementId: string | null;
  relations: Record<string, number>;
  logs: { day: number; msg: Msg }[];
  battleSizeCap?: number;
  encounter?: EncounterState | null;
  siegePrep?: {
    settlementId: string;
    name: string;
    wallsLevel: number;
    defenderCount: number;
    militiaCount: number;
    foodDays: number;
    ramBuilt: boolean;
    towers: number;
    /** 100 is whole; below 45 one breach opens, below 15 a second. */
    wallHp: number;
    hours: number;
    works: { kind: SiegeEngineKind; left: number }[];
    /** Finished artillery. At most four stand on the line, the rest wait in the park. */
    engines: { id: number; kind: SiegeEngineKind; hp: number; out: boolean }[];
    /** What is left of each engine on the walls. */
    guns: number[];
    /** Set once the walls are taken: who still holds the keep. */
    keep: PartyTroopStack[] | null;
    news: Msg[];
  } | null;
  favoriteEncyclopediaIds?: string[];
  nobleClans: NobleClan[];
  armies: ArmyState[];
}
