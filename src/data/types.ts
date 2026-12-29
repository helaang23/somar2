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
  | 'settings';

export type BattleType = 'field' | 'siege' | 'arena' | 'naval';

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
  | 'weapon3';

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
  | 'engineering';

export type TraitId = 'honor' | 'mercy' | 'valor' | 'generosity' | 'calculating';

export type ClanRoleId = 'quartermaster' | 'surgeon' | 'scout' | 'engineer';

export type SquadGroup = 'all' | 'infantry' | 'archers' | 'cavalry' | 'horse_archers';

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
  skinTone: number; // 0..4
  build: number; // 0.85..1.18
  hairStyle: number; // 0..4
  beardStyle: number; // 0..4
  hairColor: string;
  age: number;
}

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
  branch: 'regular' | 'noble' | 'mariner' | 'bandit' | 'merc';
  role: 'infantry' | 'archer' | 'cavalry' | 'horse_archer';
  isMariner: boolean;
  requiresHorse: boolean;
  hp: number;
  armor: number;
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
  helmetStyle: 'conical' | 'nasal' | 'great' | 'spangen' | 'turban' | 'hood' | 'winged' | 'none';
  skills?: {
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
  smithingMaterial?: 'iron' | 'steel' | 'fine_steel' | 'solmar_steel' | 'oak' | 'charcoal' | 'ore';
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
  role: 'Personal' | 'Captain' | 'Governor';
  bonusText: string;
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
  formerNames: string[];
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
  notables: { id: string; name: string; role: string; power: number; relation: number }[];
  governorName?: string;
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
  skills: Record<SkillId, SkillState>;
  traits: Record<TraitId, number>; // -2..+2
  loadouts: Record<LoadoutType, Partial<Record<EquipSlot, string>>>;
  activeLoadout: LoadoutType;
  renown: number;
  influence: number;
  gold: number;
  spouseId?: string;
  fatherName?: string;
  motherName?: string;
  children: { id: string; name: string; age: number; gender: 'male' | 'female'; culture: CultureId; twin?: boolean }[];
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
  relation: number;
  loadout: Partial<Record<EquipSlot, string>>;
}

export interface PartyTroopStack {
  troopId: string;
  count: number;
  wounded: number;
}

export interface MapParty {
  id: string;
  name: string;
  kind: 'bandit' | 'lord' | 'caravan' | 'companion' | 'naval_raider';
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
}

export interface WorkshopDef {
  id: string;
  settlementId: string;
  type: 'smithy' | 'brewery' | 'weaver' | 'tannery' | 'olive_press' | 'carpenter';
  name: string;
  rawMaterial: string;
  dailyProfit: number;
  cost: number;
}

export interface CaravanDef {
  id: string;
  leaderName: string;
  originSettlementId: string;
  targetSettlementId: string;
  dailyProfit: number;
  escortSize: number;
  x: number;
  z: number;
}

export interface QuestDef {
  id: string;
  title: string;
  giverName: string;
  settlementId: string;
  type: 'hideout' | 'escort' | 'delivery' | 'tournament' | 'diplomacy';
  description: string;
  targetX?: number;
  targetZ?: number;
  progress: number;
  goal: number;
  rewardDenar: number;
  rewardRenown: number;
  rewardInfluence: number;
  completed: boolean;
  daysLeft: number;
}

export interface CouncilVote {
  id: string;
  title: string;
  type: 'policy' | 'fief' | 'war' | 'peace';
  options: { label: string; supportPct: number; supporterNames: string[] }[];
  resolved: boolean;
  costInfluence: number;
  targetKingdom?: KingdomId;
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
  timeMood: TimeMood;
  autoTimeCycle: boolean;
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  muted: boolean;
  autoBlockAssist: boolean;
  forceMobileHud: boolean;
  leftHanded: boolean;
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
  bloom: boolean;
  volumetricLight: boolean;
  colorGrading: boolean;
  hudElements: Record<string, MobileHudElementConfig>;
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

export interface ActiveBattleSetup {
  type: BattleType;
  title: string;
  enemyName: string;
  enemyKingdom: KingdomId | 'bandit';
  playerTroops: PartyTroopStack[];
  enemyTroops: PartyTroopStack[];
  biome: BiomeType;
  isSiegeAttacker?: boolean;
  arenaRound?: number;
  shipType?: CultureDef['shipType'];
  settlementId?: string;
}

export interface BattleTelemetryEvent {
  id: number;
  text: string;
  tone: 'neutral' | 'positive' | 'negative' | 'gold';
}

export interface BattleKillFeedItem {
  id: number;
  attacker: string;
  victim: string;
  weapon: string;
  side: 'ally' | 'enemy';
  outcome: 'Defeated' | 'Knocked Out' | 'Unconscious';
}

export interface BattleSnapshot {
  running: boolean;
  type: BattleType;
  title: string;
  allyTotal: number;
  allyAlive: number;
  allyReserve: number;
  enemyTotal: number;
  enemyAlive: number;
  enemyReserve: number;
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
  currentOrder: string;
  currentFormation: FormationType;
  slowMo: boolean;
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
  captivesTaken: number;
  lootGold: number;
  renownEarned: number;
  xpEarned: number;
  activeUnitCount: number;
  fps: number;
  drawCalls: number;
  rangedSpread?: number;
  isDrawingRanged?: boolean;
  attackDir?: AttackDir;
  commanderName?: string;
  commanderOrderText?: string;
  activeWaveNum?: number;
  maxActiveCap?: number;
  isCouchedLance?: boolean;
  isBlocking?: boolean;
  targetName?: string;
  targetDistance?: number;
  damagePopups?: { id: number; amount: number; label: string; isHead?: boolean; isMount?: boolean }[];
}

export interface ProjectedMarker {
  id: string;
  kind: 'squad' | 'town' | 'castle' | 'port' | 'village' | 'player' | 'party';
  x: number;
  y: number;
  visible: boolean;
  label?: string;
  count?: number;
  color?: string;
  emblemColor?: string;
  isEnemy?: boolean;
  banditNearby?: boolean;
}

export interface DialogueState {
  speakerName: string;
  speakerTitle: string;
  culture: CultureId;
  kingdom: KingdomId;
  relation: number;
  speech: string;
  isCourting?: boolean;
  isNoble?: boolean;
  courtshipProgress?: number;
  choices: {
    id: string;
    label: string;
    hint?: string;
    disabled?: boolean;
  }[];
  contextId?: string;
}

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
  currentShipType: CultureDef['shipType'];
  morale: number;
  foodDays: number;
  partySpeed: number;
  troops: PartyTroopStack[];
  captives: PartyTroopStack[];
  inventory: InventoryItem[];
  companions: CompanionDef[];
  settlements: SettlementDef[];
  kingdoms: KingdomDef[];
  minorClans: MinorClanDef[];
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
    oak: number;
    charcoal: number;
  };
  unlockedSmithParts: string[];
  currentSettlementId: string | null;
  relations: Record<string, number>;
  logs: { day: number; text: string }[];
  retired?: boolean;
  battleSizeCap?: number;
  encounter?: {
    partyId: string;
    name: string;
    leaderName: string;
    allyCount: number;
    enemyCount: number;
    allyPower: number;
    enemyPower: number;
  } | null;
  siegePrep?: {
    settlementId: string;
    name: string;
    wallsLevel: number;
    defenderCount: number;
    militiaCount: number;
    foodDays: number;
    ramBuilt: boolean;
    towerBuilt: boolean;
    trebuchets: number;
    onagers: number;
  } | null;
  favoriteEncyclopediaIds?: string[];
  nobleClans?: {
    id: string;
    name: string;
    leaderName: string;
    culture: CultureId;
    kingdom: KingdomId;
    tier: number;
    strength: number;
    fiefIds: string[];
    relation: number;
    color: string;
  }[];
  prisonerRecruitPool?: number;
  armies?: {
    id: string;
    name: string;
    totalTroops: number;
    cohesion: number;
    isPlayerArmy?: boolean;
  }[];
}
