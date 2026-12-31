import * as THREE from 'three';
import { shipOf } from '../data/naval';
import { audio } from '../core/audio';
import { InputManager, cycleCameraMode, type UnifiedInputState } from '../core/inputManager';
import { blocked, ringPlan, sees, slide, type Plan, type Spot } from '../core/walk';
import type { ShipStats } from '../core/ship';
import { shortName } from '../data/nameGenerator';
import type { MapParty } from '../data/types';
import { drillTroop, seaLegs, type FightResult } from '../core/battleOutcome';
import { sightRadius } from '../core/gameState';
import { questTargets } from '../core/quests';
import { CULTURES, TROOPS } from '../data/cultures';
import { ITEMS } from '../data/items';
import { helmStyle } from '../data/forms';
import { troopForms } from '../data/styleGuides';
import { armsOf, liveryOf, OUTLAW_CLOTH } from '../data/liveries';
import type {
  ActiveBattleSetup,
  AttackDir,
  BannerConfig,
  BattleKillFeedItem,
  BattleSnapshot,
  BattleTelemetryEvent,
  BiomeType,
  CameraMode,
  CampaignRules,
  CampaignState,
  DamageType,
  Expression as FaceMood,
  FormationType,
  GameSettings,
  HeroCharacter,
  HitZone,
  ItemDef,
  Msg,
  OrderType,
  PartyTroopStack,
  ProjectedMarker,
  SkillId,
  SquadGroup, GripMode, SiegeEngineKind,
  TimeMood,
  TroopDef,
  WeaponKind,
} from '../data/types';
import {
  SEA_LEVEL,
  WORLD_HALF_SIZE,
  getBattleTerrainHeight,
  getCampaignBiome,
  getCampaignHeight,
} from '../data/world';
import { voice } from '../audio/voiceEngine';
import {
  FORMATION_RULES, ROUT_AT, SQUADS, captainDrill, commanderPlan, hostMorale, slotAt, slotOffset, type Squad, type SquadState, fightsFreely, flankStep, guardOffset, strayCost } from './battleTactics';
import { heroLook, npcLook } from './characterEquipmentSync';
import { HEADS, hashSeed, soldierScale } from '../three/faceDna';
import { BACKSTAB,
  ACTIVE_WINDOW, AI_SKILL, BACK_SHIELD_ARMOR, PARRY_WINDOW, aiPause, applyDifficulty, blockChance, calculateUnitPower, guardStops, heroProfile, missileSpread, profilePower, reloadTime, resolveBlow, rollZone, speedFactor, sweepHits, swingTime, troopProfile, zoneAt, zoneHeight,
  type BlowResult, type FighterProfile, type WeaponProfile,
} from './combatMath';
import { AT_REST, CharacterRigManager, type CharacterRig, type Motion, type SoldierOptions, type StrayHorse } from './CharacterRigManager';
import { ACTION_TIMING, ATTACK_CLIP } from './CharacterClips';
import { CrowdRenderer, crowdLoco, gaitStep, type CrowdAct, type CrowdMan } from './CrowdRenderer';
import { WaveEngine, arrivalPoint, defaultBattleSize, fieldHalf, hostsOf, muster, type ReserveMan } from './battleScaleEngine';
import { FALL, FallenField, fallenShade, fallenY } from './Fallen';
import { SpatialGrid } from './spatialGrid';
import { CLIP, LENS } from './GraphicsProfile';
import { bakeOcclusion, createSunShafts, setSurfaceProfile } from './SurfaceFx';
import { FoliageLibrary, mergeStatic, scatter, type Placement } from './Foliage';
import type { GlbLibrary } from './GlbAssets';
import { GrassSystem, MAX_BENDERS, type GrassBender, type GrassField } from './GrassSystem';
import { music } from '../audio/musicEngine';
import { FramePacer, type Pace } from './FramePacer';
import { IS_SOFTWARE_GL, SceneLighting, isMobileViewport, resolveGraphics, type QualitySpec } from './lighting';
import { worldUniforms, lean } from './materials';
import {
  PropKit,
  buildArenaStands,
  buildCitadel,
  buildSettlementMiniature,
  buildShipMesh,
  buildSiegeCastle, buildWarEngine,
  buildGreatHall,
  buildSmithyInterior,
  buildSmithyWeaponPreview,
  buildStandard,
  buildHideout, box, cyl, gable, put,
} from './models';
import { buildStreet, type StreetStyle } from './streets';
import { FieldBadges } from './FieldBadges';
import { fbm, smoothstep } from './noise';
import { CombatParticles, createDustMotes } from './Particles';
import { PostPipeline } from './PostPipeline';
import { createCharacterSurfaces, createTerrainArrays, type CharacterSurfaces, type TerrainArrays } from './SurfaceArrays';
import { buildFooting } from './footing';
import { buildTerrainGeometry, createTerrainMaterial, tileMesh } from './TerrainMaterial';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import { WaterSurface } from './WaterSurface';

export type EngineMode = 'menu' | 'studio' | 'dialogue' | 'forge' | 'campaign' | 'walk' | 'battle';

type Side = 'ally' | 'enemy';
export const squadOf = (d: TroopDef): Squad => (d.role === 'cavalry' ? 'cavalry' : d.role === 'horse_archer' ? 'horse_archers' : d.archetype === 'skirmisher' ? 'skirmishers' : d.role === 'archer' ? 'archers' : 'infantry');
/** A companion who fights in the line and may lead a division. */
export interface Captain { id: string; name: string; culture: TroopDef['culture']; skill: Partial<Record<SkillId, number>> }

/** Everything a fight needs to know about the hero, the rules and the day. */
export interface BattleStart {
  setup: ActiveBattleSetup;
  hero: HeroCharacter;
  rules: CampaignRules;
  find: (id: string) => ItemDef | undefined;
  perk: (key: string) => number;
  /** Party morale going in, 0..100. */
  morale: number;
  /** A seafaring people's edge in blows struck afloat; 1 = none. */
  sea?: number;
  prep?: CampaignState['siegePrep'];
  enemyColor?: string;
  mood?: TimeMood;
  /** Thicker air in rain and storm. */
  fog?: number;
  captains?: Captain[];
  /** Draw the lines up before the horn. */
  deploy?: boolean;
  /** The hero's hull with all it carries, for a fight at sea. */
  ship?: ShipStats & { hp: number };
}

interface BattleUnit {
  id: number;
  name: string;
  side: Side;
  /** Under the player's hand right now. */
  isPlayer: boolean;
  isHero: boolean;
  /** One of the hero's own men, as opposed to an allied lord's. */
  own: boolean;
  /** Whose man he is; his loss is charged there. */
  host: string;
  captain?: string;
  mode?: GripMode;
  /** The weapon as the chosen grip makes it. */
  alt?: WeaponProfile | null;
  /** Stepping out of the ranks to chase off a lone tormentor. */
  bait?: number;
  /** The same soldier as drawn in the instanced ranks. */
  man: CrowdMan;
  act: { name: CrowdAct; t: number; len: number } | null;
  /** Metres above the ground: on a wall-walk, ladder or siege tower. */
  lift: number;
  seat: number;
  /** Fresh men close up at a rallying point before they join the line. */
  rally: { x: number; z: number; until: number } | null;
  def: TroopDef | null;
  profile: FighterProfile;
  look: SoldierOptions;
  squad: Squad;
  /** Null once a fallen body has been frozen into a static mesh. */
  rig: CharacterRig | null;
  motion: Motion;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  lastYaw: number;
  hp: number;
  maxHp: number;
  mounted: boolean;
  mountHp: number;
  mountMaxHp: number;
  shieldHp: number;
  shieldMaxHp: number;
  /** Index into `profile.weapons`, with rounds left for each. */
  weapon: number;
  ammo: number[];
  alive: boolean;
  fled: boolean;
  fleeing: boolean;
  stunTimer: number;
  attackCooldown: number;
  /** Blow or shot released when the animation reaches its active moment. */
  pending: { t: number; release: () => void } | null;
  /** The live edge of a blow in flight. */
  sweep: Sweep | null;
  /** A horse gathered back on its hocks. */
  rear: number;
  /** Direction an onlooker reads from the wind-up. */
  telegraph: AttackDir | null;
  /** Keeps the shield raised briefly after a deflection. */
  guardTimer: number;
  guard: AttackDir | null;
  guardAt: number;
  pushX: number;
  pushZ: number;
  gaitPhase: number;
  target: BattleUnit | null;
  thinkAt: number;
  /** Where a horseman rides out to after his blow. */
  pass: { x: number; z: number; until: number } | null;
  chargeAt: number;
  power: number;
  /** Foes pressing this man. */
  crowd: number;
  /** Place in the formation. */
  slotX: number;
  slotZ: number;
  slotYaw: number;
  /** Distance used when full bodies are handed out. */
  rank: number;
}

interface Sweep { t: number; dir: AttackDir; w: WeaponProfile; aimY: number; scale: number; left: number; hit: Set<number>; foe: BattleUnit | null; landed: boolean; edge: boolean }

interface Shot {
  owner: BattleUnit | null;
  side: Side;
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  speed: number;
  raw: number;
  type: DamageType;
  kind: WeaponKind;
  weapon: string;
  headBonus: number;
  shieldBonus: number;
  /** Radius of the shock where a siege stone lands. */
  splash?: number;
}
/** A war engine on the field: it shoots by itself while its crew lives, or at the hero's word. */
interface Piece {
  side: Side;
  kind: SiegeEngineKind;
  x: number;
  y: number;
  z: number;
  ready: number;
  mesh: THREE.Group;
  arm: THREE.Object3D;
}
interface Projectile {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  shot: Shot | null;
}
const MISSILE_SPEED: Partial<Record<WeaponKind, number>> = { bow: 38, crossbow: 46, sling: 30, javelin: 24, throwing_axe: 21, throwing_knife: 24, stones: 18 };
const MISSILE_RANGE: Partial<Record<WeaponKind, number>> = { bow: 36, crossbow: 38, sling: 26, javelin: 17, throwing_axe: 13, throwing_knife: 12, stones: 12 };
/** Skill that a weapon trains. */
const SKILL_OF = (k: WeaponKind): SkillId => (k === 'bow' || k === 'crossbow' ? k : ['sling', 'javelin', 'throwing_axe', 'throwing_knife', 'stones'].includes(k) ? 'throwing' : ['spear', 'lance', 'polearm_2h'].includes(k) ? 'polearms' : /2h/.test(k) ? 'two_handed' : 'one_handed');
/** Radians a second a horse can wheel: on the spot when standing, a wide arc at the gallop. */
const turnRate = (speed: number): number => 3.4 / (1 + speed * 0.26);
/** Siege: line of the curtain wall and where the tower's bridge comes down. */
const WALL_Z = -13;
const INNER_Z = -27;
const TOWER_X = 9;
const LADDER_X = 16;
const BREACH_X = 24;
const WALK_Y = 8.55;
interface Pass { x: number; half: number; climb: boolean; every: number; ready: number }

export type StudioShot = 'full' | 'face' | 'portrait' | 'side';

/** A character outside battle: menu, dialogue, studio or map pawn. */
interface Actor {
  rig: CharacterRig;
  motion: Motion;
  /** Map pawns glide between simulation steps. */
  goal: THREE.Vector3 | null;
}

interface Stray {
  horse: StrayHorse;
  yaw: number;
  speed: number;
  t: number;
}

interface FlameLight {
  light: THREE.PointLight;
  base: number;
  seed: number;
}

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _m1 = new THREE.Matrix4();
const _q1 = new THREE.Quaternion();
const _e1 = new THREE.Euler(0, 0, 0, 'YXZ');
const _aim = new THREE.Vector3();
const _forward = new THREE.Vector3(0, 0, 1);
const _one = new THREE.Vector3(1, 1, 1);
const _ball = new THREE.Sphere(new THREE.Vector3(), 3.4);
const GATEWAY: Pass = { x: 0, half: 2.2, climb: false, every: 0, ready: 0 };
/** Half-size of the great hall where a garrison makes its last stand. */
/** Metres at which a person can be spoken to, and what a guard on his round takes in. */
/** Half extents of the floor a street scuffle is fought on. */
const SCUFFLE = { x: 12, z: 18 };
const TALK_REACH = 2.7;
const WATCH_REACH = 6.5;
const WATCH_ANGLE = 0.62;
const HALL = { x: 11, z: 21 };
const _size = new THREE.Vector2();

const PROJECTILES = 420;
const FOOTPRINTS = 420;
/** Full rigs stand no farther out than this; beyond it men are drawn from the instanced ranks. */
const RIG_RANGE = 35;
const SILHOUETTE_AT = 95;
/** Lamps, windows and torches: how strongly they burn at each hour. */
const LAMP_GLOW: Record<TimeMood, number> = { daylight: 0.1, golden: 0.6, sunset: 2.6, night: 6, dawn: 1.4 };
const NEAR_DISTANCE: Record<QualitySpec['tier'], number> = { low: 8, medium: 12, high: 17, ultra: 25 };
/** Hull centre distance at which the bows meet. */
/** Mast position along the hull, as built in buildShipMesh. */
const MAST_Z = 0.3;
const RAM_DISTANCE = 11.6;
/** War engines on the field: seconds to load, stone or bolt, and how close is too close. */
const PIECE: Partial<Record<SiegeEngineKind, { load: number; raw: number; speed: number; splash: number; near: number; scatter: number; lift: number }>> = {
  ballista: { load: 6, raw: 95, speed: 44, splash: 0, near: 8, scatter: 1.4, lift: 1.5 },
  onager: { load: 10, raw: 70, speed: 25, splash: 3, near: 16, scatter: 5, lift: 3 },
  fire_ballista: { load: 7, raw: 105, speed: 44, splash: 1.6, near: 8, scatter: 1.6, lift: 1.5 },
  fire_onager: { load: 12, raw: 82, speed: 25, splash: 4, near: 18, scatter: 6, lift: 3 },
  trebuchet: { load: 16, raw: 100, speed: 30, splash: 4, near: 24, scatter: 7, lift: 6 },
};

interface BiomeLook {
  grass: { base: number; tip: number; blade: number; density: number };
  soil: number;
  tint: number;
  pines: number;
  oaks: number;
  bushes: number;
  rocks: number;
  rock: number;
  bush: number;
}
const LOOK: Record<'meadow' | 'forest' | 'desert' | 'snow' | 'mountain' | 'coast' | 'steppe', BiomeLook> = {
  steppe: { grass: { base: 0x5e5526, tip: 0xcdb668, blade: 0.52, density: 0.95 }, soil: 0xa88e5e, tint: 0xf6e6b4, pines: 0, oaks: 5, bushes: 34, rocks: 26, rock: 0x9a8e76, bush: 0x8f8a4a },
  meadow: { grass: { base: 0x39451c, tip: 0xa3a052, blade: 0.44, density: 1 }, soil: 0x9a835c, tint: 0xffffff, pines: 34, oaks: 34, bushes: 60, rocks: 24, rock: 0x8d8778, bush: 0x76853e },
  forest: { grass: { base: 0x2e3d1c, tip: 0x7f8f46, blade: 0.38, density: 0.8 }, soil: 0x6e5c42, tint: 0xd8e4c8, pines: 90, oaks: 40, bushes: 110, rocks: 26, rock: 0x7c7a6c, bush: 0x5c7236 },
  desert: { grass: { base: 0x6e5a30, tip: 0xc9b06c, blade: 0.36, density: 0.1 }, soil: 0xc9a86e, tint: 0xe8d8a8, pines: 0, oaks: 7, bushes: 46, rocks: 48, rock: 0xb09468, bush: 0x8d8750 },
  snow: { grass: { base: 0x5c5a44, tip: 0xb8ad84, blade: 0.34, density: 0.16 }, soil: 0xd4dbe2, tint: 0xd8dcd0, pines: 78, oaks: 0, bushes: 12, rocks: 30, rock: 0x8f949a, bush: 0x7d8070 },
  mountain: { grass: { base: 0x474a28, tip: 0xa09a5c, blade: 0.32, density: 0.55 }, soil: 0x8f826a, tint: 0xe6e0cc, pines: 52, oaks: 6, bushes: 40, rocks: 90, rock: 0x918a7c, bush: 0x6e7440 },
  coast: { grass: { base: 0x555424, tip: 0xb8ad66, blade: 0.42, density: 0.6 }, soil: 0xc2ad80, tint: 0xf4ecd0, pines: 10, oaks: 22, bushes: 54, rocks: 40, rock: 0xa39c8a, bush: 0x84894a },
};
const lookOf = (b: BiomeType): BiomeLook => LOOK[b as keyof typeof LOOK] ?? LOOK.meadow;

const menuGround = (x: number, z: number): number =>
  Math.sin(x * 0.04) * Math.cos(z * 0.045) * 1.4 - smoothstep(34, 46, Math.hypot(x, z)) * 0.8 + smoothstep(55, 130, Math.hypot(x, z)) * 11 * (0.5 + 0.7 * fbm(x * 0.02 + 9, z * 0.02 + 9, 3, 5));

/** What a walk through a district needs to begin. */
export interface WalkStart {
  plan: Plan;
  style: StreetStyle;
  hero: SoldierOptions;
  people: { key: string; look: SoldierOptions; spot: Spot; route?: number; guard?: boolean; still?: boolean; mood?: 'spar' }[];
  mood: TimeMood;
  at?: Spot;
  /** Set for a prison break: how fast the watch grows sure of an intruder. */
  stealth?: number;
}
export interface WalkFeed {
  /** Person within reach, or null. */
  near: string | null;
  door: string | null;
  tags: { key: string; x: number; y: number; d: number }[];
  /** 0..1, how sure the watch is. */
  alarm: number;
  /** A guard stands within earshot, on screen or not. */
  watched: boolean;
}
interface Walker { key: string; actor: Actor; home: Spot; route?: { x: number; z: number }[]; leg: number; guard: boolean; still: boolean; swing: number; spar: boolean }
interface WalkState { start: WalkStart; hero: Actor; people: Walker[]; x: number; z: number; yaw: number; speed: number; alarm: number; feedIn: number; cones: THREE.Mesh[] }

const lordLabel = (s: CampaignState, p: MapParty): string => { const h = p.heroId ? s.heroes.find((x) => x.id === p.heroId) : undefined; return h ? shortName(s, h) : p.name; };

export class SolmarEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  private surfaces: CharacterSurfaces;
  private terrainArrays: TerrainArrays;
  private kit: PropKit;
  private foliage: FoliageLibrary;
  private lighting: SceneLighting;
  private rigs: CharacterRigManager;
  private particles: CombatParticles;
  private post: PostPipeline | null = null;
  private postKey = '';
  private spec: QualitySpec;
  public input: InputManager;

  private mode: EngineMode = 'menu';
  private settings: GameSettings;
  private frameId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private liveFps = 60;
  private drawCalls = 0;
  private snapshotTimer = 0;

  private modeRoot = new THREE.Group();
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private campaignGroundMesh: THREE.Mesh | null = null;
  private resizeObserver: ResizeObserver;

  // Per-scene systems
  private actors: Actor[] = [];
  private water: WaterSurface | null = null;
  private grass: GrassSystem | null = null;
  private grassField: GrassField | null = null;
  private grassKey = '';
  private motes: THREE.Points | null = null;
  private flames: FlameLight[] = [];
  private pineSets: { root: THREE.Group; items: Placement[]; opts: { snow?: boolean; cell?: number } }[] = [];
  private blobs: THREE.InstancedMesh | null = null;
  private outdoor = true;
  private shadowReach = 1;
  private fogScale = 1;
  private sceneMood: TimeMood = 'golden';
  private wind = 1;

  // Interactive pointer / orbit state
  private dragging = false;
  private lastPx = 0;
  private lastPy = 0;
  /** Fingers now on the canvas; two of them zoom instead of turning. */
  private fingers = new Map<number, { x: number; y: number }>();
  private spread = 0;
  private wasLocked = false;
  private dragDist = 0;
  private orbitYaw = 0.6;
  private orbitPitch = 0.55;
  private orbitDist = 38;
  private studioYaw = 0.35;
  private studioHeroGroup: THREE.Group | null = null;
  private studioHero: Actor | null = null;
  private studioShot: StudioShot = 'full';
  private studioZoom = 1;
  private studioSpin = true;
  private studioSnap = true;
  private studioLookY = 1;
  private stage: { x0: number; x1: number; y0: number; y1: number } | null = null;
  private speaker: Actor | null = null;
  private speakerMood: FaceMood = 'neutral';
  private dialogueSway = 0;
  private dialogueGround = 0;
  private forgeWeaponGroup: THREE.Group | null = null;
  private forgeEmberLight: THREE.PointLight | null = null;

  // Campaign mode refs
  private campaignState: CampaignState | null = null;
  private campaignPlayerPawn: Actor | null = null;
  private campaignPlayerShip: THREE.Group | null = null;
  private campaignTargetMarker: THREE.Mesh | null = null;
  private campaignPartyMeshes = new Map<string, { root: THREE.Group; actor: Actor | null }>();
  private campaignSettlementGroups = new Map<string, THREE.Group>();
  private campaignCamFocus = new THREE.Vector3(0, 0, 0);
  private onCampaignSettlementClick?: (id: string) => void;
  private onCampaignMoveTarget?: (x: number, z: number, onWater: boolean) => void;
  private onCampaignPartyEngage?: (partyId: string) => void;
  private onBattleSnapshot?: (snap: BattleSnapshot) => void;
  private onMarkers?: (m: ProjectedMarker[]) => void;
  private markerTimer = 0;

  // Battle mode state
  private battleSetup: ActiveBattleSetup | null = null;
  private battleStart: BattleStart | null = null;
  private battleUnits: BattleUnit[] = [];
  private squads!: Record<Side, Record<Squad, SquadState>>;
  private waves = new WaveEngine([], [], 100, 'unlimited', 'balanced');
  private grids: Record<Side, SpatialGrid<BattleUnit>> = { ally: new SpatialGrid(70, 4), enemy: new SpatialGrid(70, 4) };
  private crowd: CrowdRenderer | null = null;
  /** Men who are down: a handful at most, each on his way back to the pool. */
  private fallen = new FallenField<BattleUnit>(10, (u) => this.retire(u));
  /** Unit records waiting to be used again, with the time they left the field. */
  private readonly benched: { u: BattleUnit; at: number }[] = [];
  private readonly sides: Record<Side, BattleUnit[]> = { ally: [], enemy: [] };
  private readonly nearest: BattleUnit[] = [];
  private readonly warmQueue: (() => void)[] = [];
  /** Soldiers whose close-up body has been built, and the time of the last build during play. */
  private readonly warmed = new Set<string>();
  private warmAt = 0;
  private frustum = new THREE.Frustum();
  private rankTimer = 0;
  private frameNo = 0;
  private half = 65;
  /** Which end of the field each host calls its own: +1 is the far south, -1 the north. */
  private home: Record<Side, 1 | -1> = { ally: 1, enemy: -1 };
  private seats: Record<Side, Partial<Record<Squad, { n: number; key: string }>>> = { ally: {}, enemy: {} };
  private power = { ally: 0, enemy: 0, at: -1 };
  private wave: BattleSnapshot['wave'] = null;
  private heart = { ally: 0, enemy: 0 };
  private deploying = false;
  private divisions = new Map<string, Squad>();
  private captains: Partial<Record<Squad, string>> = {};
  private passes: Pass[][] = [[], []];
  private innerHp = 0;
  private innerGate: THREE.Object3D | null = null;
  private losses = new Map<string, number>();
  private startCount = { ally: 1, enemy: 1 };
  private morale = { ally: 60, enemy: 60 };
  private broken = { ally: false, enemy: false };
  private flanking = false;
  private commandTimer = 0;
  private battleTime = 0;
  /** Crosswind that carries arrows, metres per second squared. */
  private windX = 0;
  private windZ = 0;
  private lastContact = 0;
  private phase: BattleSnapshot['phase'] = 'setup';
  private downed = { own: new Map<string, number>(), enemy: new Map<string, number>() };
  private hostDown = 0;
  private blunted = 0;
  private heroHp = 100;
  private heroDown = false;
  private allyCloth = '#7A2D2A';
  private allyTrim = '#D2A552';
  private enemyCloth = OUTLAW_CLOTH;
  private strays: Stray[] = [];
  private battleRunning = false;
  private battleOutcome: BattleSnapshot['outcome'] = 'ongoing';
  private battleCamMode: CameraMode = '3p';
  private battleCamYaw = Math.PI;
  private battleCamPitch = 0.16;
  private battleShake = 0;
  private hitstopTimer = 0;
  private jumpTimer = 0;
  private selectedSquad: SquadGroup = 'all';
  private picked = new Set<Squad>();
  private delegated = new Set<Squad>();
  private lockId: number | null = null;
  private sheathed = false;
  private showNames = true;
  /** Round badges over the field; the HUD lends the elements. */
  public readonly badges = new FieldBadges();
  private badgeTimer = 0;
  private readonly nearMen: BattleUnit[] = [];
  private readonly stands = (['ally', 'enemy'] as const).flatMap((side) => SQUADS.map((q) => ({ key: `${side}-${q}`, n: 0, gone: 0, sx: 0, sy: 0, sz: 0, x: NaN, y: 0, z: 0 })));
  /** The man the hero looks at; his name plate follows him every frame. */
  private watched: BattleUnit | null = null;
  private fast = false;
  private walking = false;
  private crouching = false;
  private loot: { x: number; z: number; w: WeaponProfile; ammo: number; mesh: THREE.Mesh }[] = [];
  private pieces: Piece[] = [];
  private serving: Piece | null = null;
  private stonesReady = 0;
  private fireHeld = false;
  private slowMo = false;
  /** Multiplies battle time; eases towards 0.15 while orders are given and 0 while paused. */
  private timeScale = 1;
  private paused = false;
  private commanding = false;
  private previewForm: FormationType | null = null;
  private drag: { ax: number; az: number; bx: number; bz: number } | null = null;
  private footprints: THREE.InstancedMesh | null = null;
  private kick = { yaw: 0, pitch: 0 };
  private camBlend = 1;
  private camFrom = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
  private mountedHeading = 0;
  private playerUnitId = 0;
  private lastAttackDir: AttackDir | null = null;
  private lastAttackTimer = 0;
  private playerBlocking = false;
  /** Null while the rules let every guard cover every side. */
  private playerGuard: AttackDir | null = null;
  private riposteUntil = 0;
  private drawTime = 0;
  private hitmark: { kind: NonNullable<BattleSnapshot['crosshairHit']>; until: number } | null = null;
  private battleKillFeed: BattleKillFeedItem[] = [];
  private battleTelemetry: BattleTelemetryEvent[] = [];
  private damagePopups: (NonNullable<BattleSnapshot['damagePopups']>[number] & { until: number })[] = [];
  private nextEventId = 1;
  private playerKills = 0;
  private onBattleAction?: (e: 'swing' | 'block' | 'camera', dir?: AttackDir) => void;
  private onBattleMenu?: (open: 'order' | 'formation' | null, pick: number | null) => void;
  private projectiles: Projectile[] = [];
  private shotCursor = 0;
  private arrowMesh: THREE.InstancedMesh | null = null;

  // Siege specific
  private siegeGateMesh: THREE.Object3D | null = null;
  private siegeRamMesh: THREE.Group | null = null;
  private siegeRamLog: THREE.Object3D | null = null;
  private siegeGateHp = 0;
  private siegeGateMaxHp = 500;
  private siegeRamZ = 25;

  // Naval specific
  private navalPlayerShip: THREE.Group | null = null;
  private navalEnemyShip: THREE.Group | null = null;
  private navalPlayerHp = 320;
  private navalPlayerMax = 320;
  private navalVolley = 5;
  private volleyReady = 0;
  private ramSwung = false;
  private navalEnemyHp = 300;
  private navalSailMode: 'furl' | 'half' | 'full' | 'oars' = 'half';
  private navalShipSpeed = 0;
  private navalBoarded = false;

  // Bound event listeners
  private onPointerDownB: (e: PointerEvent) => void;
  private onPointerMoveB: (e: PointerEvent) => void;
  private onPointerCancelB: (e: PointerEvent) => void;
  private onPointerUpB: (e: PointerEvent) => void;
  private onWheelB: (e: WheelEvent) => void;
  private onContextMenuB: (e: MouseEvent) => void;
  private onContextLostB: (e: Event) => void;
  private onContextRestoredB: () => void;

  private shafts: THREE.InstancedMesh | null = null;
  public contextLost = false;
  private disposed = false;

  constructor(container: HTMLElement, settings: GameSettings) {
    this.container = container;
    this.settings = settings;
    this.input = new InputManager();
    this.spec = resolveGraphics(settings);
    lean.on = this.spec.pocket;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !IS_SOFTWARE_GL,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.setTone();
    this.pacer = new FramePacer(settings.fpsTarget, this.spec.dpr, this.spec.dprFloor, this.spec.dprStart);
    this.renderer.setPixelRatio(this.pacer.ratio);
    this.renderer.shadowMap.enabled = !IS_SOFTWARE_GL;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      52,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      CLIP.menu[0],
      CLIP.menu[1]
    );

    const aniso = IS_SOFTWARE_GL ? 1 : Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.textures = createProceduralTextures(aniso);
    this.surfaces = createCharacterSurfaces(aniso, this.spec.tier === 'low' ? 128 : 256);
    this.terrainArrays = createTerrainArrays(aniso);
    setSurfaceProfile(this.spec.fx);
    this.kit = new PropKit(this.textures, this.spec.physical);
    this.kit.setNormalMaps(this.spec.fx.normalMaps);
    this.foliage = new FoliageLibrary(this.textures);
    this.lighting = new SceneLighting(this.renderer, this.scene, this.camera);
    this.setTone();
    this.particles = new CombatParticles(this.scene);
    this.particles.setBudget(this.spec.air.particles);
    this.rigs = new CharacterRigManager(
      this.renderer,
      this.surfaces,
      this.rigOptions(),
      (root) => this.lighting.adopt(root),
      (lib) => this.onGlbLibrary(lib)
    );
    this.scene.add(this.modeRoot);
    this.configurePost();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.onPointerDownB = (e) => this.handlePointerDown(e);
    this.onPointerMoveB = (e) => this.handlePointerMove(e);
    this.onPointerUpB = (e) => this.handlePointerUp(e);
    this.onPointerCancelB = (e) => this.handlePointerUp(e, true);
    this.onWheelB = (e) => this.handleWheel(e);
    this.onContextMenuB = (e) => { e.preventDefault(); };
    this.onContextLostB = (e) => { e.preventDefault(); this.contextLost = true; };
    this.onContextRestoredB = () => { this.contextLost = false; this.wakeUp(); };

    const dom = this.renderer.domElement;
    dom.style.touchAction = 'none';
    dom.addEventListener('pointerdown', this.onPointerDownB);
    window.addEventListener('pointermove', this.onPointerMoveB);
    window.addEventListener('pointerup', this.onPointerUpB);
    window.addEventListener('pointercancel', this.onPointerCancelB);
    dom.addEventListener('wheel', this.onWheelB, { passive: true });
    dom.addEventListener('contextmenu', this.onContextMenuB);
    dom.addEventListener('webglcontextlost', this.onContextLostB);
    dom.addEventListener('webglcontextrestored', this.onContextRestoredB);

    this.buildMenuScene();
    this.lastTime = performance.now();
    this.scheduleNextTick();
  }

  public setCallbacks(cbs: {
    onCampaignSettlementClick?: (id: string) => void;
    onCampaignMoveTarget?: (x: number, z: number, onWater: boolean) => void;
    onCampaignPartyEngage?: (partyId: string) => void;
    onBattleSnapshot?: (snap: BattleSnapshot) => void;
    onBattleAction?: (e: 'swing' | 'block' | 'camera', dir?: AttackDir) => void;
    onBattleMenu?: (open: 'order' | 'formation' | null, pick: number | null) => void;
    onMarkers?: (m: ProjectedMarker[]) => void;
  }): void {
    this.onBattleAction = cbs.onBattleAction;
    this.onBattleMenu = cbs.onBattleMenu;
    this.onMarkers = cbs.onMarkers;
    this.onCampaignSettlementClick = cbs.onCampaignSettlementClick;
    this.onCampaignMoveTarget = cbs.onCampaignMoveTarget;
    this.onCampaignPartyEngage = cbs.onCampaignPartyEngage;
    this.onBattleSnapshot = cbs.onBattleSnapshot;
  }

  /** Applies graphics changes to the running scene without rebuilding it. */
  public updateSettings(settings: GameSettings): void {
    const moodChanged = settings.timeMood !== this.settings.timeMood;
    this.settings = settings;
    this.spec = resolveGraphics(settings);
    if (this.pacer.configure(settings.fpsTarget, this.spec.dpr, this.spec.dprFloor)) this.resumePace();
    this.renderer.setPixelRatio(this.pacer.ratio);
    this.shedLoad();
    this.setTone();
    setSurfaceProfile(this.spec.fx);
    this.kit.setNormalMaps(this.spec.fx.normalMaps);
    this.particles.setBudget(this.spec.air.particles);
    this.configurePost();
    this.configureShadows();
    this.rigs.configure(this.rigOptions());
    this.water?.setReflection(this.spec.reflectionScale, this.spec.reflectionInterval);
    if (this.motes) this.motes.visible = settings.dustMotes;
    this.rebuildGrass();
    if (this.mode === 'menu' || this.mode === 'campaign' || this.mode === 'battle') {
      const fixed = this.mode === 'battle' && this.battleSetup?.type === 'arena';
      this.setMood(moodChanged && !fixed ? settings.timeMood : this.sceneMood, this.fogScale);
    }
    this.lighting.adopt(this.scene);
  }

  public getStats(): { fps: number; drawCalls: number; activeUnits: number; models: string; grassBlades: number; cascades: number } {
    return {
      fps: Math.round(this.liveFps),
      drawCalls: this.drawCalls,
      activeUnits: this.battleUnits.filter((u) => u.alive).length,
      models: this.rigs.status,
      grassBlades: this.grass?.bladeCount ?? 0,
      cascades: this.lighting.hasCascades ? this.spec.cascades : this.lighting.castsShadows ? 1 : 0,
    };
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.applyStage();
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  // ==================== GRAPHICS CONFIGURATION ====================
  private readonly pacer: FramePacer;
  private shadowTick = 0;
  private paceDue = false;
  /** Frames drawn since the scene was built. */
  private sceneFrame = 0;
  /** What this device managed in each kind of scene, so the next visit starts there instead of stuttering its way down again. */
  private paces: Record<string, Pace> = {};
  private get paceKey(): string { return `${this.settings.quality}|${this.settings.fpsTarget}|${this.spec.dpr}`; }
  private resumePace(): void {
    if (!this.spec.pocket) return;
    try {
      const kept = JSON.parse(localStorage.getItem('solmar_pace') ?? 'null') as { key: string; paces: Record<string, Pace> } | null;
      this.paces = kept?.key === this.paceKey ? kept.paces : {};
    } catch { this.paces = {}; }
    this.pacer.resume(this.paces[this.mode]);
  }
  private keepPace(): void {
    if (!this.spec.pocket) return;
    this.paces[this.mode] = this.pacer.pace;
    try { localStorage.setItem('solmar_pace', JSON.stringify({ key: this.paceKey, paces: this.paces })); } catch { /* a full store only means learning it again */ }
  }
  /** The frame rate asked for a softer or sharper picture, or for less to draw. */
  private applyPace(): void {
    this.keepPace();
    if (this.renderer.getPixelRatio() !== this.pacer.ratio) this.renderer.setPixelRatio(this.pacer.ratio);
    if (this.shedLoad()) { this.configureShadows(); this.rebuildGrass(); }
  }
  /** Trims the preset by what the pacer had to give up; true when something changed. */
  private shedLoad(): boolean {
    const base = resolveGraphics(this.settings);
    const k = this.pacer.shed;
    const before = `${this.spec.grassBlades}|${this.spec.shadowSize}|${this.spec.maxActiveUnits}|${this.spec.shadowEvery}`;
    this.spec = !k ? base : {
      ...base, grassBlades: Math.round(base.grassBlades * (k > 2 ? 0.25 : k > 1 ? 0.45 : 0.7)), maxActiveUnits: Math.max(6, Math.round(base.maxActiveUnits * (k > 1 ? 0.5 : 0.75))),
      shadowEvery: base.shadowEvery + k, shadowSize: k > 1 ? Math.min(1024, base.shadowSize) : base.shadowSize, cascades: k > 2 ? Math.min(1, base.cascades) : base.cascades,
    };
    return before !== `${this.spec.grassBlades}|${this.spec.shadowSize}|${this.spec.maxActiveUnits}|${this.spec.shadowEvery}`;
  }
  /** Android takes the graphics memory of an app in the background; whatever was only drawn, never loaded, has to be drawn again. */
  private wakeUp(): void {
    this.lighting.sky.forget();
    const inside = this.scene.background;
    const { environmentIntensity } = this.scene;
    const { hemi } = this.lighting;
    const fill = [hemi.color.getHex(), hemi.groundColor.getHex(), hemi.intensity];
    this.setMood(this.sceneMood, this.fogScale);
    [hemi.intensity] = [fill[2]]; hemi.color.setHex(fill[0]); hemi.groundColor.setHex(fill[1]);
    if (inside) { this.lighting.useInterior((inside as THREE.Color).getHex(), (this.scene.fog as THREE.FogExp2).density, 1); this.scene.environmentIntensity = environmentIntensity; };
    this.renderer.shadowMap.needsUpdate = true;
    this.lastTime = performance.now();
  }

  private rigOptions(): { physical: boolean; nearDistance: number; forceProcedural: boolean } {
    return { physical: this.spec.physical, nearDistance: NEAR_DISTANCE[this.spec.tier], forceProcedural: this.settings.forceProcedural };
  }

  /** One tone curve at a time; the final pass of the HDR chain follows the same choice. */
  private setTone(): void {
    this.lighting?.sky.setDetail(this.spec.pocket ? 3 : 5);
    this.renderer.toneMapping = this.spec.pocket ? THREE.CineonToneMapping : this.settings.toneCurve === 'filmic' ? THREE.CustomToneMapping : THREE.ACESFilmicToneMapping;
  }

  private configurePost(): void {
    const s = this.settings;
    const wanted = this.spec.post && (s.bloom || s.volumetricLight || s.colorGrading);
    const key = wanted ? `${this.spec.tier}|${this.spec.msaa}|${this.spec.raySteps}` : '';
    if (key === this.postKey) return;
    this.postKey = key;
    this.post?.dispose();
    this.post = wanted ? new PostPipeline(this.renderer, this.spec.msaa, this.spec.raySteps, this.spec.air) : null;
  }

  private configureShadows(): void {
    // The map is seen from above at one distance: the extra near slices would redraw every town for nothing
    this.lighting.configure(this.mode === 'campaign' ? Math.min(2, this.spec.cascades) : this.spec.cascades, this.spec.shadowSize, this.spec.shadowFar * (this.spec.pocket ? Math.min(1.1, this.shadowReach) : this.shadowReach));
  }

  private setMood(mood: TimeMood, fogScale: number): void {
    this.sceneMood = mood;
    this.fogScale = fogScale;
    this.lighting.applyMood(mood, this.renderer, this.spec.fogDensity * fogScale, this.spec.air.scatter);
    this.renderer.toneMappingExposure *= this.settings.brightness;
    this.setLamps(mood);
    this.placeShafts();
  }

  /** Slanting planes of light under a low sun, only where the tier has no light march. */
  private placeShafts(): void {
    if (this.shafts) { this.shafts.removeFromParent(); this.shafts.geometry.dispose(); (this.shafts.material as THREE.Material).dispose(); this.shafts.dispose(); this.shafts = null; }
    const { volumetric } = this.lighting.mood;
    const place = this.mode === 'menu' || (this.mode === 'battle' && this.battleSetup?.type !== 'naval') || this.mode === 'walk';
    if (!this.outdoor || !place || !this.spec.air.shafts || !this.settings.volumetricLight || volumetric < 0.9) return;
    this.shafts = createSunShafts(this.spec.air.shafts, this.lighting.sunDir, this.lighting.sunColor, 0.05 * volumetric);
    this.modeRoot.add(this.shafts);
  }

  private setLamps(mood: TimeMood): void {
    // Seen from the street by day, a window is dark glass
    this.kit.glow.emissiveIntensity = LAMP_GLOW[mood] * (this.mode === 'walk' && this.outdoor ? (mood === 'daylight' ? 0.06 : mood === 'golden' || mood === 'dawn' ? 0.35 : 1) : 1);
    const lit = mood === 'night' || mood === 'sunset';
    this.flames.forEach((f) => { f.light.visible = lit; f.base = mood === 'night' ? 34 : 14; });
  }

  private onGlbLibrary(lib: GlbLibrary | null): void {
    const pine = lib?.pine ?? null;
    if (pine === this.foliage.pineOverride) return;
    this.foliage.pineOverride = pine;
    this.pineSets.forEach((set) => {
      this.disposeTree(set.root);
      set.root.clear();
      this.foliage.addTrees(set.root, 'pine', set.items, set.opts);
      this.lighting.adopt(set.root);
    });
  }

  /** Frees geometry and scene-owned materials; shared kits and rig caches look after themselves. */
  private disposeTree(root: THREE.Object3D): void {
    root.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh && !(obj as THREE.Points).isPoints) return;
      m.geometry?.dispose();
      if ((m as unknown as THREE.InstancedMesh).isInstancedMesh) (m as unknown as THREE.InstancedMesh).dispose();
      if (m.userData.sharedMaterial) return;
      (Array.isArray(m.material) ? m.material : [m.material]).forEach((mat) => {
        if (!mat || this.kit.shared.has(mat)) return;
        if (mat.userData.ownMap) (mat as THREE.MeshStandardMaterial).map?.dispose();
        mat.dispose();
      });
    });
  }

  private clearModeScene(): void {
    this.fallen.clear();
    this.battleUnits = [];
    this.strays = [];
    this.warmed.clear();
    this.warmAt = 0;
    this.benched.length = this.nearest.length = this.warmQueue.length = this.sides.ally.length = this.sides.enemy.length = 0;
    this.crowd?.dispose();
    this.crowd = null;
    this.innerGate = null;
    this.actors = [];
    this.rigs.clear();
    this.grass?.dispose();
    this.grass = null;
    this.grassField = null;
    this.grassKey = '';
    this.water?.dispose();
    this.water = null;
    this.particles.clear();
    this.flames.forEach((f) => f.light.dispose());
    this.flames = [];
    this.pineSets = [];
    this.disposeTree(this.modeRoot);
    this.modeRoot.clear();
    this.shafts = null;
    this.renderer.renderLists.dispose();
    this.motes = null;
    this.blobs = null;
    this.campaignGroundMesh = null;
    this.campaignPlayerPawn = null;
    this.campaignPlayerShip = null;
    this.campaignTargetMarker = null;
    this.farTowns = null;
    this.campaignPartyMeshes.clear();
    this.campaignSettlementGroups.clear();
    this.studioHeroGroup = null;
    this.studioHero = null;
    this.speaker = null;
    this.walk = null;
    this.forgeWeaponGroup = null;
    this.forgeEmberLight?.dispose();
    this.forgeEmberLight = null;
    this.projectiles = [];
    this.arrowMesh = null;
    this.siegeGateMesh = null;
    this.siegeRamMesh = null;
    this.siegeRamLog = null;
    this.navalPlayerShip = null;
    this.navalEnemyShip = null;
  }

  /** Common start of every scene: free the old one, then set shadow reach for the new one. */
  private beginScene(mode: EngineMode, outdoor: boolean, shadowReach: number): void {
    this.mode = mode;
    this.input.setMode(mode === 'campaign' ? 'map' : mode === 'battle' || mode === 'walk' ? mode : 'none');
    this.camera.clearViewOffset();
    this.camera.fov = LENS.foot;
    const clip = CLIP[mode === 'campaign' || mode === 'battle' || mode === 'menu' ? mode : mode === 'walk' ? (outdoor ? 'walk' : 'indoor') : mode === 'studio' ? 'studio' : outdoor ? 'walk' : 'indoor'];
    [this.camera.near, this.camera.far] = clip;
    this.camera.updateProjectionMatrix();
    if (document.pointerLockElement) document.exitPointerLock();
    this.battleRunning = mode === 'battle';
    this.clearModeScene();
    this.outdoor = outdoor;
    this.shadowReach = shadowReach;
    this.sceneFrame = 0;
    if (mode === 'battle') this.frameNo = 0;
    if (this.spec.pocket) {
      this.resumePace();
      this.paceDue = false;
      if (this.renderer.getPixelRatio() !== this.pacer.ratio) this.renderer.setPixelRatio(this.pacer.ratio);
      this.shedLoad();
    }
    this.configureShadows();
  }

  /** Common end: every lit material joins the cascades, then shaders compile up front. */
  private get blobMen(): boolean { return this.mode === 'battle' && this.spec.tier !== 'ultra'; }
  private finishScene(): void {
    if (!this.lighting.castsShadows || this.blobMen) {
      const mat = new THREE.MeshBasicMaterial({ map: this.textures.contactShadow, transparent: true, depthWrite: false, opacity: 1, polygonOffset: true, polygonOffsetFactor: -2 });
      const geo = new THREE.PlaneGeometry(1, 1);
      geo.rotateX(-Math.PI / 2);
      this.blobs = new THREE.InstancedMesh(geo, mat, 512);
      this.blobs.count = 0;
      this.blobs.frustumCulled = false;
      this.modeRoot.add(this.blobs);
    }
    this.setLamps(this.sceneMood);
    this.lighting.adopt(this.scene);
  }

  // ==================== SHARED SCENE PIECES ====================
  private addActor(options: SoldierOptions, x: number, y: number, z: number, yaw: number): Actor {
    const rig = this.rigs.createSoldier(options);
    rig.root.position.set(x, y, z);
    rig.root.rotation.y = yaw;
    this.modeRoot.add(rig.root);
    const actor: Actor = { rig, motion: { ...AT_REST }, goal: null };
    this.actors.push(actor);
    return actor;
  }

  private setGrass(field: GrassField): void {
    this.grassField = field;
    this.rebuildGrass();
  }

  private rebuildGrass(): void {
    if (!this.grassField) return;
    const { grassBlades, grassRadius } = this.spec;
    const key = `${grassBlades}|${grassRadius}`;
    if (key === this.grassKey) return;
    this.grassKey = key;
    this.grass?.dispose();
    this.grass = null;
    if (grassBlades < 100) return;
    this.grass = new GrassSystem(this.grassField, grassBlades, grassRadius, this.spec.pocket ? 14 : 7);
    this.scene.add(this.grass.group);
    this.lighting.adopt(this.grass.group);
  }

  private addPines(items: Placement[], opts: { snow?: boolean; cell?: number } = {}): void {
    if (items.length === 0) return;
    const root = new THREE.Group();
    this.modeRoot.add(root);
    this.pineSets.push({ root, items, opts });
    this.foliage.addTrees(root, 'pine', items, opts);
  }

  private addMotes(count: number, boxSize: number, color = 0xffe2b0, gain = 1): void {
    this.motes = createDustMotes(Math.max(8, Math.round(count * this.spec.dustMotes)), boxSize, color, gain);
    this.motes.frustumCulled = false;
    this.motes.visible = this.settings.dustMotes;
    this.modeRoot.add(this.motes);
  }

  private addFlames(points: THREE.Vector3[], distance = 17): void {
    points.slice(0, 4).forEach((p, i) => {
      const light = new THREE.PointLight(0xff9a48, 0, distance, 1.7);
      light.position.copy(p);
      this.modeRoot.add(light);
      this.flames.push({ light, base: 0, seed: i * 7.3 });
    });
  }

  /** Lantern posts that throw warm pools across a night field. */
  private addLanternPosts(spots: [number, number][], y: (x: number, z: number) => number): void {
    const { darkOak } = this.kit.mats;
    const points = spots.map(([x, z]) => {
      const g = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.7, 7), darkOak);
      post.position.y = 1.2;
      const armBar = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.06, 0.06), darkOak);
      armBar.position.set(0.24, 2.45, 0);
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.3, 6), this.kit.glow);
      lamp.position.set(0.48, 2.22, 0);
      post.castShadow = true;
      g.add(post, armBar, lamp);
      g.position.set(x, y(x, z), z);
      this.modeRoot.add(g);
      return new THREE.Vector3(x + 0.48, y(x, z) + 2.2, z + 0.25);
    });
    this.addFlames(points);
  }

  // ==================== 1. MENU SCENE ====================
  public buildMenuScene(): void {
    this.beginScene('menu', true, 1);
    this.setMood('golden', 0.8);
    const path = (x: number, z: number): number => 1 - smoothstep(0.9, 2.6, Math.abs(x + 0.3 - Math.sin(z * 0.16) * 1.6));

    const ground = new THREE.Mesh(
      buildTerrainGeometry(190, this.spec.richTerrain ? 130 : 90, 1.7, menuGround, (x, z, _y, out) => {
        const d = Math.hypot(x, z);
        out[0] = 0;
        out[1] = 0;
        out[2] = smoothstep(22, 44, d) * 0.75;
        out[3] = z > -17 ? path(x, z) : 0;
      }),
      createTerrainMaterial(this.terrainArrays, { rich: this.spec.richTerrain, pocket: this.spec.pocket, snowLine: 900, tile: 0.27 })
    );
    ground.receiveShadow = true;
    this.modeRoot.add(ground);
    this.setGrass({
      half: 60,
      height: menuGround,
      density: (x, z) => (1 - path(x, z)) * (z < -15.5 && Math.abs(x) < 17 ? 0 : 1) * (0.55 + 0.9 * fbm(x * 0.12 + 3, z * 0.12 + 7, 2, 21)),
      base: LOOK.meadow.grass.base,
      tip: LOOK.meadow.grass.tip,
      blade: LOOK.meadow.grass.blade,
    });

    const citadel = buildCitadel(this.kit);
    citadel.position.set(0, -0.2, -20);
    this.modeRoot.add(citadel);
    this.modeRoot.add(buildFooting([{ x: 0, z: -20, w: 30, d: 3.6 }, { x: -13, z: -20, r: 2.9 }, { x: 13, z: -20, r: 2.9 }, { x: 0, z: -19.4, w: 9.2, d: 5.2 }], menuGround, { reach: 1.9 }));

    const trees = (seed: number, count: number, lo: number, hi: number): Placement[] =>
      scatter({ half: 105, count: Math.round(count * this.spec.treeCount), seed, clump: 0.03, minScale: lo, maxScale: hi }, (x, z) =>
        Math.hypot(x, z + 10) > 20 && Math.hypot(x - 1.5, z - 2.5) > 17 && !(Math.abs(x) < 20 && z < -10 && z > -34) ? menuGround(x, z) : null
      );
    this.addPines(trees(11, 150, 0.9, 1.7));
    this.foliage.addTrees(this.modeRoot, 'oak', trees(12, 60, 0.8, 1.3));
    this.foliage.addBushes(this.modeRoot, trees(13, 70, 0.7, 1.4), LOOK.meadow.bush);
    this.foliage.addRocks(this.modeRoot, scatter({ half: 40, count: 22, seed: 14, minScale: 0.3, maxScale: 1.1 }, (x, z) => (Math.hypot(x - 1, z) > 8 ? menuGround(x, z) : null)), LOOK.meadow.rock);

    // Fractured-sun imperial banner beside the commander
    const sunBanner: BannerConfig = {
      pattern: 'sunburst',
      primaryColor: '#7A2D2A',
      secondaryColor: '#3C1614',
      emblem: 'sun',
      emblemColor: '#EBC266',
      motto: 'Claim the Split Sun',
    };
    const standard = buildStandard(this.kit, sunBanner, 6.2, 1.95);
    standard.position.set(2.4, menuGround(2.4, -2.5) - 0.1, -2.5);
    this.modeRoot.add(standard);

    const at = (o: SoldierOptions, x: number, z: number, yaw: number): void => { this.addActor({ ...o, detailedPortrait: true }, x, menuGround(x, z), z, yaw); };
    at({ culture: 'aurelia', helmetStyle: 'winged', weaponKind: 'sword_1h', armorTier: 5, clothColor: '#7A2D2A', skinToneIdx: 1 }, 1.2, -1.8, -0.35);
    at({ culture: 'brevand', helmetStyle: 'great', weaponKind: 'lance', mounted: true, armorTier: 5, clothColor: '#8C2D23', skinToneIdx: 0 }, -2.6, -4.6, 0.45);
    at({ culture: 'aurelia', helmetStyle: 'spangen', weaponKind: 'spear', armorTier: 4, clothColor: '#6E2A2A', skinToneIdx: 2 }, 4.5, -3.5, -0.5);

    this.addMotes(300, 26);
    this.finishScene();
  }

  // ==================== 2. STUDIO STAGE (creation, inventory, character) ====================
  /** Pedestal scene for one figure. Rebuild only on entry; everything else goes through `updateStudio`. */
  public buildStudioScene(look: SoldierOptions, light: 'studio' | 'torch' = 'studio'): void {
    this.beginScene('studio', false, 0.14);
    this.camera.fov = 34;
    const { stone, brass } = this.kit.mats;
    const set = new THREE.Group();
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, y: number): THREE.Mesh => {
      const m = new THREE.Mesh(geo, mat);
      m.position.y = y;
      m.castShadow = true;
      set.add(m);
      return m;
    };
    add(new THREE.CylinderGeometry(1.45, 1.57, 0.2, 48), stone, -0.1);
    add(new THREE.CylinderGeometry(1.75, 1.9, 0.24, 48), stone, -0.32);
    add(new THREE.TorusGeometry(1.47, 0.028, 10, 72), brass, -0.01).rotation.x = Math.PI / 2;
    add(new THREE.CircleGeometry(26, 40), stone, -0.44).rotation.x = -Math.PI / 2;
    this.modeRoot.add(mergeStatic(set));
    this.studioYaw = 0.32;
    this.studioSpin = true;
    this.studioZoom = 1;
    this.studioShot = 'full';
    this.studioHero = this.addActor({ ...look, detailedPortrait: true }, 0, 0, 0, this.studioYaw);
    this.studioHeroGroup = this.studioHero.rig.root;
    this.addMotes(90, 9, 0xffd9a0, 0.6);
    this.addFlames([new THREE.Vector3(-1.9, 2.1, 1.4), new THREE.Vector3(1.9, 1.9, 1.1)], 9);
    this.setStudioLight(light);
    this.studioSnap = true;
    this.finishScene();
    this.setStudioLight(light);
    this.applyStage();
  }

  /** Swaps clothes, arms, mount or features on the standing figure without touching the scene. */
  public updateStudio(look: SoldierOptions): void {
    if (this.mode !== 'studio' || !this.studioHero) return;
    this.studioHero.rig.outfit({ ...look, detailedPortrait: true });
    this.rigs.sweepFaces();
    this.lighting.adopt(this.studioHero.rig.root);
  }

  public setStudioLight(light: 'studio' | 'torch'): void {
    const torch = light === 'torch';
    this.setMood(torch ? 'night' : 'golden', 1);
    this.lighting.useInterior(torch ? 0x100b08 : 0x1c1611, 0.09, torch ? 0.3 : 0.55);
    this.lighting.setSun(torch ? 0xff9c55 : 0xffd9a4, torch ? 1.5 : 3.4, torch ? [-7, 5, 6] : [6, 8, 8]);
    this.lighting.rim.color.setHex(torch ? 0xff7a35 : 0xffb878);
    this.lighting.rim.intensity = torch ? 2.2 : 1.5;
    this.lighting.rim.position.set(-6, 6, -8);
    this.flames.forEach((f) => { f.light.visible = torch; f.base = torch ? 5 : 0; });
  }

  public studioCamera(shot: StudioShot, yaw?: number): void {
    this.studioShot = shot;
    this.studioZoom = 1;
    this.studioSpin = shot === 'full';
    this.studioYaw = shot === 'face' ? 0.05 : shot === 'portrait' ? 0.62 : shot === 'side' ? Math.PI / 2 : 0.32;
    if (yaw === undefined) return;
    this.studioYaw = yaw;
    this.studioSpin = false;
  }
  public zoomStudio(delta: number): void {
    this.studioZoom = THREE.MathUtils.clamp(this.studioZoom + delta, 0.45, 1.6);
  }
  public turnStudio(delta: number): void {
    this.studioYaw += delta;
    this.studioSpin = false;
  }
  /** The part of the screen left clear for the figure, as fractions of width and height. */
  public setStage(area: { x0: number; x1: number; y0: number; y1: number } | null): void {
    this.stage = area;
    this.applyStage();
    this.camera.updateProjectionMatrix();
  }
  private applyStage(): void {
    const a = this.stage;
    if (!a || (this.mode !== 'studio' && this.mode !== 'dialogue' && this.mode !== 'forge')) { this.camera.clearViewOffset(); return; }
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.setViewOffset(w, h, (0.5 - (a.x0 + a.x1) / 2) * w, (0.5 - (a.y0 + a.y1) / 2) * h, w, h);
  }

  private tickStudioCamera(dt: number): void {
    const hero = this.studioHero;
    if (!hero) return;
    const k = hero.rig.root.scale.y;
    const mounted = hero.rig.mounted;
    const seat = mounted ? 0.95 : 0;
    const close = this.studioShot === 'face' || this.studioShot === 'side';
    const y = (close ? 1.63 : this.studioShot === 'portrait' ? 1.45 : 0.98) * k + (this.studioShot === 'full' ? seat * 0.45 : seat);
    const span = close ? 0.5 : this.studioShot === 'portrait' ? 1.0 : mounted ? 3.1 : 2.3;
    // Fit the figure to the clear area, whichever of its sides is tighter
    const a = this.stage ?? { x0: 0, x1: 1, y0: 0, y1: 1 };
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const high = span / (2 * tan * Math.max(0.2, a.y1 - a.y0));
    const wide = (span * (mounted && !close ? 0.95 : 0.5)) / (2 * tan * this.camera.aspect * Math.max(0.12, a.x1 - a.x0));
    const dist = Math.max(high, wide) * this.studioZoom;
    const head = hero.rig.headPosition(_v2);
    const tx = close || this.studioShot === 'portrait' ? head.x : 0;
    const to = _v1.set(tx, y + dist * 0.03, dist + (close ? head.z : 0));
    const g = this.studioSnap ? 1 : 1 - Math.exp(-dt * 7);
    this.studioSnap = false;
    this.camera.position.lerp(to, g);
    this.studioLookY += (y - this.studioLookY) * g;
    this.camera.lookAt(this.camera.position.x, this.studioLookY, 0);
  }

  // ==================== 3. DIALOGUE CLOSE-UP ====================
  /** Face to face with one person: in their hall, or on the road where two parties met. */
  public buildDialogueScene(o: { look: SoldierOptions; guards?: SoldierOptions | null; cloth: string; venue: 'hall' | 'field'; biome?: BiomeType; mounted?: boolean; mood?: TimeMood }): void {
    const field = o.venue === 'field';
    this.beginScene('dialogue', field, field ? 0.4 : 0.14);
    this.camera.fov = 36;
    let ground = 0;
    if (field) {
      this.setMood(o.mood ?? this.settings.timeMood, 0.9);
      const biome = o.biome === 'sea' || !o.biome ? 'coast' : o.biome;
      this.buildFieldTerrain(biome, false);
      ground = getBattleTerrainHeight(0, 0, biome);
    } else {
      this.setMood('golden', 1);
      this.lighting.useInterior(0x201a15, 0.05, 0.6);
      this.lighting.setSun(0xffd292, 3.7, [-8, 10, 11]);
      this.lighting.hemi.intensity = 0.95;
      this.lighting.rim.color.setHex(0xffc48a);
      this.lighting.rim.intensity = 1.3;
      this.lighting.rim.position.set(9, 7, -9);
      this.sceneMood = 'sunset';
      this.buildHall(o.cloth);
    }
    this.speaker = this.addActor({ ...o.look, detailedPortrait: true }, 0, ground, 0, 0.06);
    if (o.guards) {
      const guards = o.guards;
      [-1.45, 1.45].forEach((gx, i) => {
        const z = -1.5;
        this.addActor({ ...guards, skinToneIdx: i }, gx, field ? getBattleTerrainHeight(gx, z, o.biome === 'sea' || !o.biome ? 'coast' : o.biome) : 0, z, gx > 0 ? -0.25 : 0.25);
      });
    }
    this.dialogueSway = 0;
    this.dialogueGround = ground;
    this.addMotes(80, 9, 0xffd9a0, 0.6);
    this.finishScene();
    if (!field) this.flames.forEach((f) => { f.base = 7; });
    this.applyStage();
    this.tickDialogue(0);
  }

  public setSpeakerMood(mood: FaceMood): void {
    this.speakerMood = mood;
  }

  /** Lips follow the voice, the brow follows the mood, and the eyes wander a little like anybody's. */
  private tickDialogue(dt: number): void {
    const a = this.speaker;
    if (!a) return;
    const jaw = voice.jaw();
    const face: Record<FaceMood, [smile: number, frown: number, brow: number]> = { neutral: [0.08, 0, 0], smile: [0.75, 0, 0.25], angry: [0, 0.75, -0.9], stern: [0, 0.35, -0.5], suspicious: [0.1, 0.2, 0.7] };
    const [smile, frown, brow] = face[this.speakerMood];
    a.rig.express({ jaw, smile: smile * (1 - jaw * 0.4), frown, brow: brow + jaw * 0.18 });
    const t = this.elapsed;
    a.rig.gaze = { yaw: Math.sin(t * 0.43) * 0.07 + this.dialogueSway * 0.25, pitch: Math.sin(t * 0.61 + 1) * 0.035 + jaw * 0.045 };
    const k = a.rig.root.scale.y;
    const y = this.dialogueGround + 1.55 * k + (a.rig.mounted ? 0.95 : 0);
    const sway = this.dialogueSway;
    const r = 1.95 + (this.camera.aspect < 1 ? 0.8 : 0);
    const to = _v1.set(Math.sin(sway) * r + 0.02 * Math.sin(t * 0.3), y + 0.06, Math.cos(sway) * r);
    if (dt === 0) this.camera.position.copy(to);
    else this.camera.position.lerp(to, 1 - Math.exp(-dt * 5));
    this.camera.lookAt(0, y - 0.1, 0);
  }

  /** Rough stone wall, flagged floor, columns and hanging cloths. */
  private buildHall(tint: string): void {
    const { stone, darkOak } = this.kit.mats;
    const hall = new THREE.Group();
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      hall.add(m);
      return m;
    };
    add(new THREE.PlaneGeometry(30, 14, 1, 1), stone, 0, 5, -6.5);
    add(new THREE.PlaneGeometry(24, 24), stone, 0, 0, 0).rotation.x = -Math.PI / 2;
    [-3.4, 3.4].forEach((x) => {
      add(new THREE.CylinderGeometry(0.42, 0.48, 7, 18), stone, x, 3.5, -4.2);
      add(new THREE.CylinderGeometry(0.62, 0.62, 0.3, 18), stone, x, 0.15, -4.2);
      add(new THREE.CylinderGeometry(0.13, 0.07, 0.26, 8), this.kit.glow, x * 0.86, 2.5, -3.85);
    });
    add(new THREE.BoxGeometry(12, 0.4, 0.4), darkOak, 0, 5.2, -4.4);
    this.modeRoot.add(mergeStatic(hall));
    [-1.7, 1.7].forEach((x) => {
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 4.2, 6, 12), this.kit.plainCloth(tint, 0.03));
      cloth.position.set(x, 2.95, -5.9);
      cloth.receiveShadow = true;
      this.modeRoot.add(cloth);
    });
    this.addFlames([new THREE.Vector3(-2.9, 2.9, -3.3), new THREE.Vector3(2.9, 2.9, -3.3)], 8);
  }

  // ==================== 3b. ON FOOT IN A SETTLEMENT ====================
  private walk: WalkState | null = null;
  public onStroll: ((w: WalkFeed) => void) | null = null;
  /** True while a window is open: people go on with their day, the hero stands still. */
  public walkHold = false;
  /** The same for help and settings, which live above the street. */
  public walkPause = false;

  public buildWalkScene(o: WalkStart): void {
    const { plan, style } = o;
    this.beginScene('walk', !plan.indoor, plan.indoor ? 0.25 : 0.45);
    this.camera.fov = 55;
    this.camera.updateProjectionMatrix();
    const biome = style.biome === 'sea' ? 'coast' : style.biome;
    const set = buildStreet(this.kit, plan, style);
    bakeOcclusion(set.root);
    if (plan.indoor) {
      const cell = plan.id === 'dungeon';
      this.setMood(cell ? 'night' : 'golden', 1);
      this.lighting.useInterior(cell ? 0x0d0c0e : 0x1a120c, cell ? 0.035 : 0.015, cell ? 0.4 : 0.62);
      this.lighting.setSun(cell ? 0x8fa2c4 : 0xffc98a, cell ? 0.5 : 1.1, [4, 12, 7]);
      this.lighting.hemi.intensity = cell ? 1.2 : 1.8;
      this.lighting.rim.intensity = 0.5;
    } else {
      // Haze deep enough to swallow the rim of the ground, whatever the tier's own density
      this.setMood(o.mood, (plan.id === 'alley' ? 0.0125 : 0.0098) / this.spec.fogDensity);
      this.lighting.fillStreet(o.mood);
      const look = lookOf(biome);
      const green = plan.id === 'green';
      const { x: hx, z: hz } = plan.half;
      // Trodden earth and paving inside, open country beyond the roofs
      const trod = (x: number, z: number): number => {
        const edge = Math.max(Math.abs(x) - hx, Math.abs(z) - hz);
        if (!green) return 1 - smoothstep(4, 16, edge);
        return Math.max(1 - smoothstep(0.8, 2.8, Math.abs(x + Math.sin(z * 0.2))), 1 - smoothstep(3, 7, Math.hypot(x, z)), 1 - smoothstep(0.8, 2.4, Math.abs(z + 1)) * 1) * (1 - smoothstep(4, 30, edge));
      };
      const height = (x: number, z: number): number => { const d = Math.max(Math.abs(x) - hx - 12, Math.abs(z) - hz - 12, 0); return d ? (fbm(x * 0.03 + 4, z * 0.03 + 4, 3, 5) - 0.3) * Math.min(7, d * 0.12) : 0; };
      const ground = new THREE.Mesh(
        buildTerrainGeometry(130, this.spec.richTerrain ? 120 : 80, 1.6, (x, z) => (set.water && x > hx + 0.4 ? -3 : height(x, z)), (x, z, _y, out) => {
          out[0] = biome === 'desert' ? 1 : biome === 'coast' ? 0.35 : 0;
          out[1] = biome === 'snow' ? 1 - trod(x, z) * 0.55 : 0;
          out[2] = 0;
          out[3] = trod(x, z);
        }),
        createTerrainMaterial(this.terrainArrays, { rich: this.spec.richTerrain, pocket: this.spec.pocket, snowLine: 900, tile: 0.3, grassTint: look.tint })
      );
      ground.receiveShadow = true;
      this.modeRoot.add(ground);
      if (green) this.setGrass({ half: 40, height, density: (x, z) => (blocked(plan, x, z, 0) && Math.abs(x) < hx && Math.abs(z) < hz ? 0 : look.grass.density * (1 - trod(x, z)) * 0.8), base: look.grass.base, tip: look.grass.tip, blade: look.grass.blade * 0.8 });
      const far = (seed: number, count: number, lo: number, hi: number): Placement[] => scatter({ half: 100, count: Math.round(count * this.spec.treeCount), seed, clump: 0.03, minScale: lo, maxScale: hi }, (x, z) => (Math.max(Math.abs(x) - hx, Math.abs(z) - hz) > (green ? 5 : 16) && !(set.water && x > hx) ? height(x, z) : null));
      this.addPines(far(61, look.pines, 0.9, 1.6), { snow: biome === 'snow' });
      this.foliage.addTrees(this.modeRoot, 'oak', far(62, look.oaks, 0.8, 1.3));
      if (green) this.foliage.addBushes(this.modeRoot, far(63, look.bushes, 0.6, 1.3), look.bush);
      if (style.rank === 'town' && plan.id !== 'gate') { const keep = buildCitadel(this.kit); keep.position.set(set.water ? -16 : 8, 0, -hz - 34); this.modeRoot.add(keep); }
      if (set.water) { this.water = new WaterSurface({ half: 180, segments: 1, level: -1.1, normalMap: this.textures.waterNormal, ripple: 0.16 }); this.water.mesh.position.x = 180 + hx + 0.6; this.water.setReflection(this.spec.reflectionScale, this.spec.reflectionInterval); this.scene.add(this.water.mesh); }
    }
    this.modeRoot.add(set.root);
    this.modeRoot.add(buildFooting(plan.boxes, () => 0, { reach: plan.indoor ? 0.7 : 1.1, strength: 0.5, lift: 0.012 }));
    this.addFlames(set.torches, plan.indoor ? 15 : 12);
    const from = o.at ?? plan.spawn;
    const hero = this.addActor(o.hero, from.x, 0, from.z, from.yaw);
    const people = o.people.map((p): Walker => ({
      key: p.key, home: p.spot, route: p.route === undefined ? undefined : plan.routes[p.route], leg: 1, guard: !!p.guard, still: !!p.still, swing: Math.random() * 2, spar: p.mood === 'spar',
      actor: this.addActor(p.look, p.spot.x, 0, p.spot.z, p.spot.yaw),
    }));
    this.walk = { start: o, hero, people, x: from.x, z: from.z, yaw: from.yaw, speed: 0, alarm: 0, feedIn: 0, cones: [] };
    if (o.stealth) {
      const fan = new THREE.CircleGeometry(WATCH_REACH, 14, -WATCH_ANGLE - Math.PI / 2, WATCH_ANGLE * 2);
      fan.rotateX(-Math.PI / 2);
      this.walk.cones = people.filter((p) => p.guard).map((p) => {
        const m = new THREE.Mesh(fan, new THREE.MeshBasicMaterial({ color: 0xe8b04a, transparent: true, opacity: 0.16, depthWrite: false }));
        m.position.y = 0.04;
        p.actor.rig.root.add(m);
        return m;
      });
    }
    this.battleCamYaw = from.yaw;
    this.battleCamPitch = 0.16;
    this.walkHold = false;
    this.addMotes(plan.indoor ? 120 : 60, plan.indoor ? 16 : 26, 0xffd9a0, 0.6);
    this.finishScene();
    this.tickWalkCamera(1);
  }

  public walkPose(): Spot | null { const w = this.walk; return w ? { x: w.x, z: w.z, yaw: w.yaw } : null; }
  public walkOutfit(look: SoldierOptions): void { const w = this.walk; if (w) { w.hero.rig.outfit(look); this.lighting.adopt(w.hero.rig.root); } }
  /** Takes somebody off the floor: a captive who slipped away behind the hero. */
  public walkHide(key: string): void {
    const w = this.walk;
    const p = w?.people.find((q) => q.key === key);
    if (!w || !p) return;
    p.actor.rig.root.visible = false;
    w.people = w.people.filter((q) => q !== p);
  }
  /** Sets the hero down elsewhere on the same floor, such as before a door. */
  public walkTo(key: string): void {
    const w = this.walk;
    const p = w?.people.find((q) => q.key === key);
    if (!w || !p) return;
    const r = p.actor.rig.root;
    for (const reach of [1.6, 2.2, 2.6]) for (let i = 0; i < 12; i++) {
      const a = r.rotation.y + ((i % 2 ? -1 : 1) * Math.ceil(i / 2) * Math.PI) / 6;
      const x = r.position.x + Math.sin(a) * reach;
      const z = r.position.z + Math.cos(a) * reach;
      if (blocked(w.start.plan, x, z)) continue;
      w.x = x; w.z = z; w.yaw = a + Math.PI; this.battleCamYaw = w.yaw;
      return;
    }
  }

  private tickWalk(dt: number, inp: UnifiedInputState): void {
    const w = this.walk;
    if (!w) return;
    const { plan } = w.start;
    const held = this.walkHold || this.walkPause;
    const push = held ? 0 : Math.min(1, Math.hypot(inp.moveX, inp.moveZ));
    const soft = inp.crouch || !!w.start.stealth;
    const want = push * (inp.sprint && !soft ? 5.2 : soft ? (inp.sprint ? 3 : 1.7) : 2.9);
    w.speed = THREE.MathUtils.damp(w.speed, want, 10, dt);
    if (push > 0.05) {
      // Screen up is away from the lens; the hero turns into the way he goes
      const go = this.battleCamYaw - Math.atan2(inp.moveX, inp.moveZ);
      w.yaw += Math.atan2(Math.sin(go - w.yaw), Math.cos(go - w.yaw)) * (1 - Math.exp(-dt * 11));
    }
    if (w.speed > 0.05) {
      const to = slide(plan, w.x, w.z, Math.sin(w.yaw) * w.speed * dt, Math.cos(w.yaw) * w.speed * dt);
      const block = w.people.some((p) => { const r = p.actor.rig.root.position; const d = Math.hypot(r.x - to.x, r.z - to.z); return d < 0.62 && d < Math.hypot(r.x - w.x, r.z - w.z); });
      if (!block) { w.x = to.x; w.z = to.z; } else w.speed *= 0.5;
    }
    const hero = w.hero.rig.root;
    hero.position.set(w.x, 0, w.z);
    hero.rotation.y = w.yaw;
    w.hero.motion.speed = w.speed;
    w.hero.motion.crouching = soft;

    let near: string | null = null;
    let best = TALK_REACH;
    let seen = 0;
    w.people.forEach((p, i) => {
      const r = p.actor.rig.root;
      const dx = w.x - r.position.x;
      const dz = w.z - r.position.z;
      const d = Math.hypot(dx, dz);
      let face = p.home.yaw;
      let speed = 0;
      if (p.route) {
        const goal = p.route[p.leg % p.route.length];
        const gx = goal.x - r.position.x;
        const gz = goal.z - r.position.z;
        const gd = Math.hypot(gx, gz);
        face = Math.atan2(gx, gz);
        if (gd < 0.25) p.leg++;
        // Nobody walks through the hero, nor on while being spoken to
        const ahead = d < 1.3 && (dx * gx + dz * gz) / Math.max(0.01, gd * d) > 0.2;
        if (!ahead && !(held && d < 3)) speed = w.start.stealth ? 1.5 : 1.15 + (i % 3) * 0.15;
        r.position.x += (gx / Math.max(gd, 0.01)) * Math.min(gd, speed * dt);
        r.position.z += (gz / Math.max(gd, 0.01)) * Math.min(gd, speed * dt);
      } else if (!p.still && !p.spar && d < 3.4 && !w.start.stealth) face = Math.atan2(dx, dz);
      const turn = Math.atan2(Math.sin(face - r.rotation.y), Math.cos(face - r.rotation.y));
      r.rotation.y += turn * (1 - Math.exp(-dt * 5));
      p.actor.motion.speed = THREE.MathUtils.damp(p.actor.motion.speed, speed, 8, dt);
      if (p.spar) { p.swing -= dt; if (p.swing <= 0) { p.swing = 1.5 + Math.random() * 1.8; p.actor.rig.strike((['left', 'right', 'up'] as const)[Math.floor(Math.random() * 3)], 0.9); } }
      if (d < best) { best = d; near = p.key; }
      if (w.start.stealth && p.guard && !held && d < WATCH_REACH) {
        const off = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - r.rotation.y), Math.cos(Math.atan2(dx, dz) - r.rotation.y)));
        if ((off < WATCH_ANGLE || d < 1.2) && sees(plan, r.position.x, r.position.z, w.x, w.z)) seen = Math.max(seen, (1.5 - d / WATCH_REACH) * (w.speed > 2 ? 1.5 : 1));
      }
    });
    if (w.start.stealth && !held) {
      w.alarm = THREE.MathUtils.clamp(w.alarm + (seen ? seen * w.start.stealth * 0.95 : -0.35) * dt, 0, 1);
      w.cones.forEach((c) => { const m = c.material as THREE.MeshBasicMaterial; m.color.setHex(w.alarm > 0.55 ? 0xe0584a : 0xe8b04a); m.opacity = 0.13 + w.alarm * 0.2; });
    }
    this.tickWalkCamera(dt);
    w.feedIn -= dt;
    if (w.feedIn > 0 || !this.onStroll) return;
    w.feedIn = 0.05;
    const door = plan.doors.find((q) => Math.hypot(q.x - w.x, q.z - w.z) < 2.3);
    const cw = this.container.clientWidth;
    const ch = this.container.clientHeight;
    const tags: WalkFeed['tags'] = [];
    const tag = (key: string, x: number, y: number, z: number, reach: number): void => {
      const d = Math.hypot(x - w.x, z - w.z);
      if (d > reach) return;
      _v1.set(x, y, z).project(this.camera);
      if (_v1.z > 1 || Math.abs(_v1.x) > 1 || Math.abs(_v1.y) > 1) return;
      tags.push({ key, x: ((_v1.x + 1) / 2) * cw, y: ((1 - _v1.y) / 2) * ch, d });
    };
    w.people.forEach((p) => { const r = p.actor.rig.root.position; tag(p.key, r.x, 2.12, r.z, 12); });
    plan.doors.forEach((q) => tag(`@${q.to}`, q.x, 2.7, q.z, 40));
    this.onStroll({ near, door: door ? door.to : null, tags, alarm: w.alarm, watched: w.people.some((p) => p.guard && Math.hypot(p.actor.rig.root.position.x - w.x, p.actor.rig.root.position.z - w.z) < 12) });
  }

  /** Length of the arm the camera hangs on, eased. */
  private boom = 3.9;
  private readonly pivot = { y: NaN, side: 0.62 };
  /** Over the shoulder, pulled in whenever a wall or a stack of goods would come between. */
  private tickWalkCamera(dt: number): void {
    const w = this.walk;
    if (!w) return;
    const { plan } = w.start;
    const pitch = THREE.MathUtils.clamp(this.battleCamPitch, plan.indoor ? -0.25 : -0.3, plan.indoor ? 0.6 : 0.8);
    const yaw = this.battleCamYaw;
    const dx = Math.sin(yaw) * Math.cos(pitch);
    const dy = -Math.sin(pitch);
    const dz = Math.cos(yaw) * Math.cos(pitch);
    const side = 0.45;
    const tx = w.x - Math.cos(yaw) * side;
    const tz = w.z + Math.sin(yaw) * side;
    const ty = 1.66;
    const roof = plan.id === 'keep' ? 7 : plan.id === 'tavern' ? 3.7 : plan.id === 'dungeon' ? 3.3 : 40;
    const full = plan.indoor ? 3.1 : 3.9;
    let dist = 0.5;
    for (let k = 0.5; k <= full; k += 0.2) {
      const x = tx - dx * k;
      const y = ty - dy * k;
      const z = tz - dz * k;
      if (Math.abs(x) > plan.half.x - 0.12 || Math.abs(z) > plan.half.z - 0.12 || y > roof || y < 0.25) break;
      if (plan.boxes.some((b) => (b.tall || y < 1.4) && Math.abs(x - b.x) < b.w / 2 + 0.2 && Math.abs(z - b.z) < b.d / 2 + 0.2)) break;
      dist = k;
    }
    const cam = this.camera.position;
    // The lens turns about the hero as one piece; only its distance is eased, quick to close and slow to open
    this.boom = dt >= 1 ? dist : THREE.MathUtils.damp(this.boom, dist, dist < this.boom ? 16 : 5, dt);
    cam.set(tx - dx * this.boom, ty - dy * this.boom, tz - dz * this.boom);
    this.camera.lookAt(cam.x + dx * 10, cam.y + dy * 10, cam.z + dz * 10);
  }

  // ==================== 4. 3D SMITHING FORGE ====================
  public buildForgeScene(design: { blade: string; guard: string; grip: string; pommel: string; size?: number }): void {
    this.beginScene('forge', false, 0.2);
    this.setMood('sunset', 1);
    this.lighting.useInterior(0x140e0a, 0.035, 0.42);
    // Cool window light rakes the blade, the hearth warms everything else
    this.lighting.setSun(0xdce8ff, 2.4, [9, 10, 8]);
    this.lighting.hemi.color.setHex(0x524034);
    this.lighting.hemi.groundColor.setHex(0x3b1d0e);
    this.lighting.hemi.intensity = 1.05;
    this.lighting.rim.color.setHex(0xff7b2c);
    this.lighting.rim.intensity = 1.5;
    this.lighting.rim.position.set(-4, -3, -8);

    const emberLight = new THREE.PointLight(0xff6b1e, 26, 22, 1.6);
    emberLight.position.set(0, -0.2, -1.9);
    this.modeRoot.add(emberLight);
    this.forgeEmberLight = emberLight;
    this.modeRoot.add(buildSmithyInterior(this.kit));

    this.setForgeDesign(design);

    this.addMotes(160, 9, 0xff8a34, 2.2);
    this.camera.position.set(0, 0.35, 5.2);
    this.camera.lookAt(-0.2, 0.1, 0);
    this.finishScene();
    this.applyStage();
  }

  /** Rebuilds the blade on the anvil from its four parts, keeping the turn the player gave it. */
  public setForgeDesign(design: { blade: string; guard: string; grip: string; pommel: string; size?: number }): void {
    if (this.mode !== 'forge') return;
    const old = this.forgeWeaponGroup;
    const blade = buildSmithyWeaponPreview(this.kit, 1.15, design);
    blade.position.set(-0.35, 0.2, 0.5);
    blade.rotation.set(0.08, 0.35, -0.78);
    if (old) {
      blade.rotation.copy(old.rotation);
      this.disposeTree(old);
      old.removeFromParent();
    }
    this.forgeWeaponGroup = blade;
    this.modeRoot.add(blade);
    this.lighting.adopt(blade);
  }

  // ==================== 5. CAMPAIGN 3D WORLD MAP ====================
  public buildCampaignScene(state: CampaignState): void {
    this.beginScene('campaign', true, 1.5);
    this.campaignState = state;
    this.setMapSky(state, true);

    // Splat-mapped continent
    const terrain = new THREE.Mesh(
      buildTerrainGeometry(WORLD_HALF_SIZE, this.spec.pocket ? 210 : this.spec.richTerrain ? 280 : 180, 1, getCampaignHeight, (x, z, y, out) => {
        const biome = getCampaignBiome(x, z);
        const road = Math.abs(Math.sin(x * 0.045 + z * 0.02)) < 0.09 || Math.abs(Math.cos(z * 0.05 - x * 0.015)) < 0.08;
        const ford = y < SEA_LEVEL + 0.12 && biome !== 'sea';
        out[0] = biome === 'sea' || biome === 'coast' || biome === 'desert' || ford ? 1 : biome === 'steppe' ? 0.38 : 0;
        out[1] = biome === 'snow' ? 1 : 0;
        out[2] = biome === 'forest' ? 1 : 0;
        out[3] = biome === 'meadow' && road ? 0.9 : biome === 'mountain' ? 0.35 + (y > 5 ? 0.1 : 0) : 0;
      }),
      createTerrainMaterial(this.terrainArrays, { rich: this.spec.richTerrain, pocket: this.spec.pocket, snowLine: 7.6, tile: 0.16 })
    );
    terrain.receiveShadow = true;
    terrain.castShadow = !this.spec.pocket;
    terrain.name = 'campaignGround';
    this.campaignGroundMesh = terrain;
    this.modeRoot.add(terrain);
    if (this.spec.pocket) tileMesh(terrain, 6, this.modeRoot);
    this.modeRoot.add(buildFooting(state.settlements.map((f) => (f.type === 'village' ? { x: f.x, z: f.z, r: 2.5 } : { x: f.x, z: f.z, w: 6.4 * (f.type === 'castle' ? 0.82 : f.type === 'port' ? 1.2 : 1.1), d: 6.4 * (f.type === 'castle' ? 0.82 : f.type === 'port' ? 1.2 : 1.1) })), (x, z) => Math.max(SEA_LEVEL + 0.12, getCampaignHeight(x, z)), { reach: 1.5, strength: 0.5, lift: 0.05 }));

    this.water = new WaterSurface({
      rings: false,
      half: WORLD_HALF_SIZE * 1.5,
      segments: this.spec.pocket ? 110 : 200,
      level: SEA_LEVEL,
      normalMap: this.textures.waterNormal,
      ripple: 0.2,
      depthAt: (x, z) => (Math.max(Math.abs(x), Math.abs(z)) > WORLD_HALF_SIZE ? 20 : SEA_LEVEL - getCampaignHeight(x, z)),
    });
    this.water.setReflection(this.spec.reflectionScale, this.spec.reflectionInterval);
    this.scene.add(this.water.mesh);

    // Woodland by biome, clear of settlements
    const grove = (seed: number, count: number, lo: number, hi: number, wants: (b: BiomeType, x: number, z: number) => boolean): Placement[] =>
      scatter({ half: WORLD_HALF_SIZE - 6, count: Math.round(count * this.spec.treeCount), seed, clump: 0.05, minScale: lo, maxScale: hi }, (x, z) => {
        const b = getCampaignBiome(x, z);
        if (!wants(b, x, z)) return null;
        if (state.settlements.some((s) => Math.abs(s.x - x) < 6.5 && Math.abs(s.z - z) < 6.5)) return null;
        const y = getCampaignHeight(x, z);
        return y > SEA_LEVEL + 0.25 ? y : null;
      });
    this.addPines(grove(31, 2600, 0.34, 0.62, (b) => b === 'forest'), { cell: 70 });
    this.addPines(grove(32, 620, 0.34, 0.6, (b) => b === 'snow'), { snow: true, cell: 90 });
    this.addPines(grove(33, 260, 0.3, 0.5, (b) => b === 'mountain'), { cell: 90 });
    this.foliage.addTrees(this.modeRoot, 'oak', grove(34, 1100, 0.32, 0.55, (b) => b === 'meadow'), { cell: 70 });
    this.foliage.addRocks(this.modeRoot, grove(35, 460, 0.4, 1.2, (b) => b === 'mountain' || b === 'desert' || b === 'coast' || b === 'steppe'), 0x9c9484);
    this.foliage.addBushes(this.modeRoot, grove(36, 700, 0.3, 0.6, (b) => b === 'steppe' || b === 'meadow'), 0x8f8a4a);

    // Distant places are drawn as one shared set of blocks; the detailed miniatures are raised as the party nears
    this.raiseFarTowns(state);
    this.stockAt = -1;

    // Player pawn (mounted commander) + coastal ship pawn
    this.campaignPlayerPawn = this.addActor(this.pawnLook(state), state.partyX, 0, state.partyZ, 0);
    this.pawnKey = this.pawnSignature(state);

    const pShip = buildShipMesh(this.kit, shipOf(state.currentShipType).model, state.hero.banner.primaryColor);
    pShip.scale.setScalar(0.52);
    pShip.visible = state.partyOnShip;
    this.campaignPlayerShip = pShip;
    this.modeRoot.add(pShip);

    // Move target ring
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.55, 24),
      new THREE.MeshBasicMaterial({ color: 0xEBC266, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.visible = false;
    this.campaignTargetMarker = ring;
    this.modeRoot.add(ring);

    this.campaignCamFocus.set(state.partyX, 1.5, state.partyZ);
    this.stockTowns(99);
    this.syncCampaignState(state);
    this.actors.forEach((a) => { if (a.goal) a.rig.root.position.copy(a.goal); });
    this.campaignCamFocus.set(state.partyX, 1.5, state.partyZ);
    this.orbitDist = 42;
    this.orbitPitch = 0.72;
    this.mapFree = false;
    this.mapEye.y = NaN;
    this.finishScene();
  }

  // ---- Settlements on the map ----
  private farTowns: THREE.InstancedMesh | null = null;
  private farIndex: CampaignState['settlements'] = [];
  private stockAt = -1;
  private raiseFarTowns(state: CampaignState): void {
    const body = new THREE.BoxGeometry(1, 1, 1);
    body.translate(0, 0.5, 0);
    const far = new THREE.InstancedMesh(body, new THREE.MeshStandardMaterial({ roughness: 0.95 }), state.settlements.length * 3);
    far.frustumCulled = false;
    this.farIndex = state.settlements;
    this.farTowns = far;
    this.modeRoot.add(far);
  }
  /** Raises up to `most` miniatures near the camera, lowers those left behind, and redraws the far blocks. */
  private stockTowns(most: number): void {
    const s = this.campaignState;
    const far = this.farTowns;
    if (!s || !far) return;
    const R = this.spec.pocket ? 60 : this.spec.tier === 'low' ? 62 : 86;
    const { x: cx, z: cz } = this.campaignCamFocus;
    const near = s.settlements.map((f) => ({ f, d: Math.hypot(f.x - cx, f.z - cz) })).filter((x) => x.d < R).sort((a, b) => a.d - b.d);
    const keep = new Set(near.map((x) => x.f.id));
    let changed = this.stockAt < 0;
    this.campaignSettlementGroups.forEach((g, id) => {
      if (keep.has(id)) return;
      const f = this.farIndex.find((x) => x.id === id);
      if (f && Math.hypot(f.x - cx, f.z - cz) < R + 14) return;
      this.disposeTree(g);
      this.modeRoot.remove(g);
      this.campaignSettlementGroups.delete(id);
      changed = true;
    });
    for (const { f } of near) {
      const has = this.campaignSettlementGroups.get(f.id);
      if (has && has.userData.owner === f.ownerKingdom) continue;
      if (most-- <= 0) break;
      if (has) { this.disposeTree(has); this.modeRoot.remove(has); }
      const mini = buildSettlementMiniature(this.kit, f, s.kingdoms.find((k) => k.id === f.ownerKingdom)?.banner ?? s.hero.banner);
      mini.position.set(f.x, Math.max(SEA_LEVEL + 0.15, getCampaignHeight(f.x, f.z)), f.z);
      mini.userData = { settlementId: f.id, owner: f.ownerKingdom };
      mini.traverse((o) => {
        o.updateMatrix();
        o.matrixAutoUpdate = false;
        // Doors, windows and flags throw no shadow anyone would miss from up here
        const m = (o as THREE.Mesh).material as THREE.Material | undefined;
        if (this.spec.pocket && m && (m === this.kit.glow || m === this.kit.mats.oak || m === this.kit.mats.darkOak || o.name === 'floatingBanner')) o.castShadow = false;
      });
      this.campaignSettlementGroups.set(f.id, mini);
      this.modeRoot.add(mini);
      this.lighting.adopt(mini);
      changed = true;
    }
    if (!changed) return;
    let n = 0;
    const c = new THREE.Color();
    s.settlements.forEach((f) => {
      if (this.campaignSettlementGroups.has(f.id)) return;
      const y = Math.max(SEA_LEVEL + 0.1, getCampaignHeight(f.x, f.z));
      const town = f.type === 'village' ? 0 : f.type === 'castle' ? 1 : 2;
      const block = (dx: number, dz: number, w: number, h: number, hex: number | string): void => { _m1.makeScale(w, h, w).setPosition(f.x + dx, y, f.z + dz); far.setMatrixAt(n, _m1); far.setColorAt(n++, c.set(hex)); };
      const wall = f.biome === 'desert' ? 0xc9ab78 : 0x9a9284;
      if (town) block(0, 0, town === 2 ? 6 : 4.4, 1.7, wall);
      block(0, town ? -0.4 : 0, town ? 1.9 : 1.5, town ? 4.2 : 0.9, town ? wall : 0x8a6a4c);
      block(1.5, 1.2, 1.1, town ? 2 : 0.7, f.biome === 'snow' ? 0x8a96a2 : 0xa85c42);
    });
    far.count = n;
    far.instanceMatrix.needsUpdate = true;
    if (far.instanceColor) far.instanceColor.needsUpdate = true;
    this.stockAt = this.elapsed;
    this.setLamps(this.sceneMood);
  }

  private pawnLook(state: CampaignState): SoldierOptions {
    const find = (id: string): ItemDef | undefined => ITEMS[id] ?? state.customItems[id];
    return { ...heroLook(state.hero, find, { colors: { cloth: state.hero.banner.primaryColor, trim: state.hero.banner.secondaryColor } }), scale: 1.55 };
  }
  private pawnKey = '';
  private pawnSignature(s: CampaignState): string {
    return JSON.stringify([s.hero.loadouts[s.hero.activeLoadout], s.hero.banner.primaryColor, s.hero.appearance]);
  }

  /** Sun and air follow the calendar: dawn, noon, dusk and night, thicker in rain or snow. */
  private setMapSky(state: CampaignState, force = false): void {
    const h = state.clock.hour;
    const mood: TimeMood = !this.settings.autoTimeCycle ? this.settings.timeMood : h < 5 || h >= 21 ? 'night' : h < 7.5 ? 'dawn' : h < 16 ? 'daylight' : h < 19 ? 'golden' : 'sunset';
    const fog = 0.65 * ({ clear: 1, rain: 1.9, storm: 2.6, snow: 2.1 } as const)[state.weather];
    if (force || mood !== this.sceneMood || fog !== this.fogScale) this.setMood(mood, fog);
  }

  private emitMarkers(): void {
    const s = this.campaignState;
    if (!this.onMarkers || !s) return;
    const out: ProjectedMarker[] = [];
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const put = (m: Omit<ProjectedMarker, 'x' | 'y' | 'visible'>, x: number, y: number, z: number): void => {
      _v1.set(x, y, z).project(this.camera);
      if (_v1.z > 1 || Math.abs(_v1.x) > 1.05 || Math.abs(_v1.y) > 1.05) return;
      out.push({ ...m, x: ((_v1.x + 1) / 2) * w, y: ((1 - _v1.y) / 2) * h, visible: true });
    };
    s.settlements.forEach((f) => {
      const g = this.campaignSettlementGroups.get(f.id);
      if (g) put({ id: f.id, kind: f.type, label: f.name, kingdom: f.ownerClanId === 'player' ? 'player' : f.ownerKingdom, siege: !!f.siege, raided: (f.raidedHours ?? 0) > 0, banditNearby: f.hasBanditHideoutNearby }, f.x, g.position.y + (f.type === 'village' ? 2.6 : 5.6), f.z);
    });
    this.campaignPartyMeshes.forEach((m, id) => {
      const p = s.mapParties.find((x) => x.id === id);
      if (p && m.root.visible) put({ id, kind: 'party', label: p.hideout ? `@lair.${p.factionId}` : p.factionId ? `@bandit.${p.factionId}` : p.kind === 'caravan' ? '@party.caravan' : lordLabel(s, p), count: p.size, kingdom: p.kingdom }, m.root.position.x, m.root.position.y + 4.2, m.root.position.z);
    });
    s.fieldBattles.forEach((b) => {
      if (Math.hypot(b.x - s.partyX, b.z - s.partyZ) > sightRadius(s) + 10) return;
      put({ id: b.id, kind: 'battle', count: b.a.concat(b.b).reduce((v, id) => v + (s.mapParties.find((p) => p.id === id)?.size ?? 0), 0) }, b.x, getCampaignHeight(b.x, b.z) + 6, b.z);
    });
    questTargets(s).forEach(({ x, z, q }) => put({ id: q.id, kind: 'quest', isEnemy: !q.ready }, x, Math.max(0, getCampaignHeight(x, z)) + 8.5, z));
    this.onMarkers(out);
  }

  public syncCampaignState(state: CampaignState): void {
    this.campaignState = state;
    if (this.mode !== 'campaign') return;
    this.setMapSky(state);
    const key = this.pawnSignature(state);
    if (this.campaignPlayerPawn && key !== this.pawnKey) {
      this.pawnKey = key;
      this.campaignPlayerPawn.rig.outfit(this.pawnLook(state));
      this.lighting.adopt(this.campaignPlayerPawn.rig.root);
    }

    const py = state.partyOnShip ? SEA_LEVEL + 0.15 : Math.max(SEA_LEVEL + 0.2, getCampaignHeight(state.partyX, state.partyZ));
    if (this.campaignPlayerPawn) {
      this.campaignPlayerPawn.rig.root.visible = !state.partyOnShip;
      (this.campaignPlayerPawn.goal ??= new THREE.Vector3()).set(state.partyX, py, state.partyZ);
    }
    if (this.campaignPlayerShip) {
      const s = this.campaignPlayerShip;
      s.visible = state.partyOnShip;
      const dx = state.partyX - s.position.x;
      const dz = state.partyZ - s.position.z;
      if (Math.hypot(dx, dz) > 0.02) s.rotation.y = Math.atan2(dx, dz);
      s.position.set(state.partyX, SEA_LEVEL - 0.05, state.partyZ);
    }
    if (this.campaignTargetMarker) {
      if (state.partyTargetX !== null && state.partyTargetZ !== null) {
        const ty = Math.max(SEA_LEVEL + 0.18, getCampaignHeight(state.partyTargetX, state.partyTargetZ) + 0.18);
        this.campaignTargetMarker.position.set(state.partyTargetX, ty, state.partyTargetZ);
        this.campaignTargetMarker.visible = true;
      } else {
        this.campaignTargetMarker.visible = false;
      }
    }

    const sight = sightRadius(state);
    // Sync AI party pawns (lords, bandits, naval corsairs)
    const seen = (p: { x: number; z: number }, slack = 0): boolean => Math.hypot(p.x - state.partyX, p.z - state.partyZ) < sight + slack;
    const activeIds = new Set(state.mapParties.filter((p) => seen(p, 12)).map((p) => p.id));
    for (const [id, party] of this.campaignPartyMeshes.entries()) {
      if (activeIds.has(id)) continue;
      if (party.actor) {
        const gone = party.actor;
        this.actors = this.actors.filter((a) => a !== gone);
        gone.rig.dispose();
      } else {
        this.disposeTree(party.root);
        this.modeRoot.remove(party.root);
      }
      this.campaignPartyMeshes.delete(id);
    }

    state.mapParties.forEach((p) => {
      const y = p.isNaval ? SEA_LEVEL - 0.05 : Math.max(SEA_LEVEL + 0.2, getCampaignHeight(p.x, p.z));
      let party = this.campaignPartyMeshes.get(p.id);
      if (!party && !seen(p)) return;
      if (!party) {
        if (p.isNaval) {
          const root = buildShipMesh(this.kit, 'ghurab', '#4A2424');
          root.scale.setScalar(0.42);
          root.position.set(p.x, y, p.z);
          this.modeRoot.add(root);
          this.lighting.adopt(root);
          party = { root, actor: null };
        } else if (p.hideout) {
          const root = buildHideout(this.kit, p.factionId === 'bnd_karavan');
          root.position.set(p.x, y, p.z);
          this.modeRoot.add(root);
          this.lighting.adopt(root);
          party = { root, actor: null };
        } else {
          const isLord = p.kind === 'lord';
          const k = state.kingdoms.find((kg) => kg.id === p.kingdom);
          const lord = isLord ? state.heroes.find((h) => h.id === p.heroId) : undefined;
          const troop = TROOPS[p.troops[0]?.troopId ?? ''];
          const actor = this.addActor(
            lord
              ? { ...npcLook(lord, k ? { cloth: k.banner.primaryColor, trim: k.banner.secondaryColor } : undefined), unarmed: false, weaponKind: 'sword_1h', mounted: true, breed: 'destrier', tack: 'barding', scale: 1.35 }
              : { culture: k?.culture ?? troop?.culture ?? 'aurelia', ...(troop && p.kind !== 'caravan' ? { clothColor: liveryOf(troop, k?.banner.primaryColor).cloth, secondaryColor: liveryOf(troop, k?.banner.primaryColor).trim, forms: troopForms(troop) } : { clothColor: k?.banner.primaryColor ?? '#3A2D28', secondaryColor: k?.banner.secondaryColor }), helmetStyle: troop?.helmetStyle ?? 'hood', weaponKind: troop?.weaponKind, hasShield: troop?.hasShield, mounted: p.kind === 'caravan' || troop?.mounted, breed: p.kind === 'caravan' ? 'mule' : undefined, armorTier: Math.min(3, troop?.tier ?? 1), scale: 1.15 },
            p.x, y, p.z, 0,
          );
          party = { root: actor.rig.root, actor };
        }
        party.root.userData = { partyId: p.id };
        this.campaignPartyMeshes.set(p.id, party);
      }
      party.root.visible = seen(p);
      if (party.actor) {
        (party.actor.goal ??= new THREE.Vector3()).set(p.x, y, p.z);
      } else {
        party.root.position.set(p.x, y, p.z);
        if (Math.abs(p.vx) + Math.abs(p.vz) > 0.05) party.root.rotation.y = Math.atan2(p.vx, p.vz);
      }
    });
  }

  // ==================== 6. BATTLE / SIEGE / ARENA / NAVAL ====================
  public startBattleScene(start: BattleStart): void {
    const { setup, hero, rules } = start;
    this.battleSetup = setup;
    this.battleStart = start;
    this.beginScene('battle', true, 1);
    this.input.setMode('battle');
    this.battleOutcome = 'ongoing';
    this.battleKillFeed = [];
    this.battleTelemetry = [];
    this.damagePopups = [];
    this.playerKills = 0;
    this.hostDown = 0;
    this.downed = { own: new Map(), enemy: new Map() };
    this.blunted = 0;
    this.deeds = {};
    this.heroHp = hero.hp;
    this.heroDown = false;
    this.slowMo = false;
    const blow = Math.random() * Math.PI * 2;
    const gale = (0.3 + Math.random() * 1.1) * this.settings.windStrength * (setup.type === 'arena' ? 0.1 : 1);
    this.windX = Math.sin(blow) * gale;
    this.windZ = Math.cos(blow) * gale;
    this.paused = false;
    this.commanding = false;
    this.timeScale = 1;
    this.drag = null;
    this.previewForm = null;
    this.footprints = null;
    this.camBlend = 1;
    this.hitstopTimer = 0;
    this.jumpTimer = 0;
    this.battleTime = 0;
    this.lastContact = 0;
    this.phase = 'setup';
    this.broken = { ally: false, enemy: false };
    this.drawTime = 0;
    this.riposteUntil = 0;
    this.lastAttackDir = null;
    this.navalBoarded = false;
    this.navalSailMode = 'half';
    this.navalShipSpeed = 0;
    this.navalPlayerMax = Math.round((start.ship?.hull ?? 420) * 0.75);
    this.navalPlayerHp = Math.max(40, Math.round((this.navalPlayerMax * (start.ship?.hp ?? 100)) / 100));
    this.navalEnemyHp = 300;
    this.navalVolley = 5;
    const prep = start.prep;
    const walls = setup.type === 'siege' && (setup.stage ?? 'walls') === 'walls';
    const storming = setup.isSiegeAttacker !== false;
    this.home = walls && !storming ? { ally: -1, enemy: 1 } : { ally: 1, enemy: -1 };
    const face = (side: Side): number => (this.home[side] > 0 ? Math.PI : 0);
    this.siegeGateMaxHp = 500;
    // Walls already battered in the bombardment give way sooner
    this.siegeGateHp = walls ? Math.round(500 * Math.max(0.3, storming ? (prep?.wallHp ?? 100) / 100 : 1)) : 0;
    this.innerHp = walls ? 340 : 0;
    this.siegeRamZ = 25;
    const pass = (x: number, half: number, climb: boolean, every = 0): Pass => ({ x, half, climb, every, ready: 0 });
    this.passes = [[], []];
    if (walls) {
      const towers = storming ? Math.min(2, prep?.towers ?? 0) : 2;
      this.passes[0] = [
        pass(-LADDER_X, 1.2, true, 1.5), pass(LADDER_X, 1.2, true, 1.5), ...Array.from({ length: towers }, (_, i) => pass(i ? -TOWER_X : TOWER_X, 1.6, true, 0.35)),
        ...((prep?.wallHp ?? 100) < 45 ? [pass(-BREACH_X, 3, false)] : []), ...((prep?.wallHp ?? 100) < 15 ? [pass(BREACH_X, 3, false)] : []),
      ];
    }
    this.ramSwung = false;
    this.selectedSquad = 'all';
    this.picked.clear();
    this.delegated.clear();
    this.lockId = null;
    this.sheathed = false;
    this.showNames = this.settings.showSquadBanners;
    this.fast = false;
    this.loot = [];
    this.pieces = [];
    this.serving = null;
    this.stonesReady = 0;
    this.input.walking = false;
    this.input.touchCrouch = false;
    this.fireHeld = false;
    this.battleCamMode = '3p';
    this.battleCamYaw = face('ally');
    this.battleCamPitch = 0.16;

    this.setMood(setup.type === 'arena' && !setup.ground ? 'golden' : start.mood ?? this.settings.timeMood, (setup.type === 'naval' ? 0.55 : 0.9) * (start.fog ?? 1));
    audio.playHorn();

    if (setup.type === 'naval') {
      this.buildNavalEnvironment(setup, hero.banner.primaryColor);
    } else if (setup.stage === 'keep') {
      this.buildHallEnvironment(start.enemyColor ?? OUTLAW_CLOTH);
    } else if (setup.type === 'arena') {
      if (setup.ground) this.buildScuffleGround(setup, hero.banner);
      else this.buildArenaEnvironment();
    } else {
      this.buildFieldTerrain(setup.biome, walls);
      if (walls) {
        this.buildSiegeEnvironment(setup.biome, start.enemyColor);
        if (this.siegeRamMesh) this.siegeRamMesh.visible = !storming || !!prep?.ramBuilt;
        this.placeEngines(storming, prep);
      } else {
        const y = (x: number, z: number): number => getBattleTerrainHeight(x, z, setup.biome);
        this.addLanternPosts([[-7, 24], [8, 17], [-9, -8], [9, -20]], y);
        const standard = buildStandard(this.kit, hero.banner, 5.4, 1.7);
        standard.position.set(-4.5, y(-4.5, 33) - 0.1, 33);
        this.modeRoot.add(standard);
      }
    }
    this.particles.setSoil(setup.type === 'naval' ? 0xcfdcdc : setup.type === 'arena' && !setup.ground ? 0xcbb17d : lookOf(setup.biome).soil);
    this.addMotes(setup.type === 'naval' ? 140 : 420, 34);
    this.buildArrows();

    const small = setup.type === 'naval' || setup.type === 'arena' || setup.stage === 'keep';
    const wanted = this.settings.battleSize || defaultBattleSize(isMobileViewport());
    const size = Math.max(2, setup.type === 'naval' ? 36 : setup.stage === 'keep' ? 60 : wanted);
    const hosts = hostsOf(setup);
    const captains = (start.captains ?? []).slice(0, Math.max(0, size - 2));
    this.roll.clear();
    this.waves = new WaveEngine(muster(hosts.ally), muster(hosts.enemy), size, this.settings.waveRule, this.settings.spawnPriority, 1 + captains.length);
    const { ally, enemy } = this.waves.sides;
    this.startCount = { ally: ally.total + 1 + captains.length, enemy: enemy.total };
    this.half = small ? 65 : fieldHalf(Math.min(size, ally.total + enemy.total));
    this.grids = { ally: new SpatialGrid(this.half + 6, 4), enemy: new SpatialGrid(this.half + 6, 4) };
    this.seats = { ally: {}, enemy: {} };
    this.power.at = -1;
    this.wave = null;
    this.heart = { ally: 0, enemy: 0 };
    this.losses = new Map();
    this.divisions = new Map();
    this.captains = {};
    this.deploying = false;
    this.crowd = new CrowdRenderer(this.modeRoot, this.surfaces, this.lighting.castsShadows && !this.blobMen, SILHOUETTE_AT, (o) => this.lighting.adopt(o));

    const gap = walls ? 24 : Math.max(24, this.half * 0.4);
    const startZ = setup.type === 'naval' ? 14 : setup.type === 'arena' ? 14 : setup.stage === 'keep' ? 15 : this.home.ally * (walls && !storming ? 19 : gap);
    const foeZ = setup.type === 'naval' ? -19 : setup.type === 'arena' ? -12 : setup.stage === 'keep' ? -12 : this.home.enemy * (walls ? (storming ? 19 : 34) : gap);
    const squad = (x: number, z: number, yaw: number, order: OrderType, width?: number): SquadState => ({ order, formation: 'line', x, z, yaw, holdFire: false, width });
    const open: OrderType = small || !ally.total ? 'charge' : 'stop';
    // Bowmen of the garrison line the wall-walk
    const wing = Math.max(20, Math.min(this.half - 14, 12 + size * 0.04));
    const line = (side: Side, z: number, order: OrderType): Record<Squad, SquadState> => {
      const h = this.home[side];
      const yaw = face(side);
      const manned = walls && (side === 'ally') !== storming;
      return {
        infantry: squad(0, z, yaw, order, manned ? 22 : undefined), skirmishers: squad(0, manned ? z : z - h * 6, yaw, order, manned ? 22 : undefined), archers: squad(0, manned ? WALL_Z - 0.3 : z + h * 9, yaw, order, manned ? 60 : undefined),
        cavalry: squad(manned ? 8 : -h * wing, z + h * 2, yaw, order), horse_archers: squad(manned ? -8 : h * wing, z + h * 2, yaw, order),
        guard: squad(0, z + h * 13, yaw, order), left: squad(-h * wing * 0.6, z + h * 1, yaw, order), right: squad(h * wing * 0.6, z + h * 1, yaw, order),
      };
    };
    this.squads = { ally: line('ally', startZ, open), enemy: line('enemy', foeZ, 'stop') };

    this.allyCloth = hero.banner.primaryColor;
    this.allyTrim = hero.banner.secondaryColor;
    this.enemyCloth = start.enemyColor ?? OUTLAW_CLOTH;
    const mounted = setup.type === 'field';
    const profile = seaLegs(heroProfile(hero, start.find, start.perk, mounted), start.sea ?? 1);
    const pz = setup.type === 'naval' ? 14 : setup.type === 'arena' ? 12 : setup.stage === 'keep' ? 17 : walls ? (storming ? 36 : WALL_Z - 0.3) : this.home.ally * (gap + 3);
    const first = profile.weapons.findIndex((w) => !w.ranged);
    const player = this.spawnUnit({
      name: hero.name, side: 'ally', isPlayer: true, isHero: true, def: null, own: true, host: 'player', profile, x: walls && !storming ? 14 : 0, z: pz, weapon: Math.max(0, first),
      look: { ...heroLook(hero, start.find, { onFoot: !mounted, colors: { cloth: hero.banner.primaryColor, trim: hero.banner.secondaryColor } }), scale: 1 },
    });
    this.playerUnitId = player.id;
    this.rigs.pooling = true;
    this.fallen = new FallenField<BattleUnit>(this.spec.maxFallen, (u) => this.retire(u));
    this.atop = walls && !storming;

    this.raise(player);
    captains.forEach((c, i) => this.spawnCaptain(c, (i % 2 ? -1 : 1) * (2 + Math.floor(i / 2) * 1.6), (this.atop ? -20 : pz) + this.home.ally * 0.5));
    this.spawnWave('ally', this.waves.open('ally'));
    this.spawnWave('enemy', this.waves.open('enemy'));
    this.deploying = !!start.deploy && !small && ally.total >= 4;
    if (this.deploying) this.commanding = true;
    this.rankTimer = 0;
    this.camera.position.set(player.x, player.y + 4, player.z + this.home.ally * (mounted ? 7.6 : 5.8));

    this.warmBattle();
    this.finishScene();
    this.pushTelemetry(setup.title.k, setup.title.p, 'gold');
    this.emitBattleSnapshot();
  }

  private buildFieldTerrain(biome: BiomeType, siege: boolean): void {
    const look = lookOf(biome);
    const height = (x: number, z: number): number => getBattleTerrainHeight(x, z, biome);
    // A worn track runs down the line of advance, wider and churned at a siege
    const path = (x: number, z: number): number => 1 - smoothstep(siege ? 2 : 1, siege ? 5.5 : 3.4, Math.abs(x - (siege ? 0 : Math.sin(z * 0.06) * 4)));
    const ground = new THREE.Mesh(
      buildTerrainGeometry(190, this.spec.richTerrain ? 150 : 100, 1.55, height, (x, z, _y, out) => {
        out[0] = biome === 'desert' ? 1 : biome === 'coast' ? 0.5 : 0;
        out[1] = biome === 'snow' ? 1 : 0;
        out[2] = biome === 'forest' ? 0.85 : smoothstep(40, 70, Math.hypot(x, z)) * (biome === 'meadow' ? 0.6 : 0.2);
        out[3] = Math.max(path(x, z), biome === 'mountain' ? 0.3 : 0, siege && z > -16 && z < -4 && Math.abs(x) < 36 ? 0.75 : 0);
      }),
      createTerrainMaterial(this.terrainArrays, { rich: this.spec.richTerrain, pocket: this.spec.pocket, snowLine: 900, tile: 0.27, grassTint: look.tint })
    );
    ground.receiveShadow = true;
    this.modeRoot.add(ground);
    if (this.spec.pocket) tileMesh(ground, 5, this.modeRoot);
    this.setGrass({
      half: Math.max(90, this.half + 20),
      height,
      density: (x, z) => {
        if (siege && z < -9 && Math.abs(x) < 38) return 0;
        return look.grass.density * (1 - path(x, z)) * (0.5 + fbm(x * 0.11 + 5, z * 0.11 + 9, 2, 33));
      },
      base: look.grass.base,
      tip: look.grass.tip,
      blade: look.grass.blade,
    });

    const free = (x: number, z: number): boolean => !(Math.abs(x) < 28 && Math.abs(z) < 42) && !(siege && z < -4 && z > -62 && Math.abs(x) < 44);
    const place = (seed: number, count: number, lo: number, hi: number, half = 112): Placement[] =>
      scatter({ half, count: Math.round(count * this.spec.treeCount), seed, clump: 0.03, minScale: lo, maxScale: hi }, (x, z) => (free(x, z) ? height(x, z) : null));
    this.addPines(place(51, look.pines * 1.6, 0.95, 1.8), { snow: biome === 'snow' });
    this.foliage.addTrees(this.modeRoot, 'oak', place(52, look.oaks * 1.5, 0.8, 1.35));
    this.foliage.addBushes(this.modeRoot, place(53, look.bushes, 0.6, 1.5, 80), look.bush);
    this.foliage.addRocks(this.modeRoot, place(54, look.rocks, 0.5, 2.2, 90), look.rock);
  }

  private buildSiegeEnvironment(biome: BiomeType, colour = OUTLAW_CLOTH): void {
    const defender = armsOf(colour);
    const outer = this.passes[0];
    const castle = buildSiegeCastle(this.kit, defender, biome === 'desert', { towers: outer.filter((p) => p.climb && Math.abs(p.x) === TOWER_X).map((p) => p.x), breaches: outer.filter((p) => !p.climb).map((p) => p.x), innerZ: INNER_Z });
    this.innerGate = castle.innerGate;
    castle.ram.position.set(0, this.sampleBattleY(0, this.siegeRamZ), this.siegeRamZ);
    this.siegeGateMesh = castle.gate;
    this.siegeRamMesh = castle.ram;
    this.siegeRamLog = castle.log;
    this.modeRoot.add(castle.root);
    const Z = -14;
    this.modeRoot.add(buildFooting([...[-19, 19].map((x) => ({ x, z: Z, w: 24, d: 4.6 })), ...[-32, -6.5, 6.5, 32].map((x) => ({ x, z: Z, w: 5.9, d: 6.4 })), ...[-17.3, 17.3].map((x) => ({ x, z: INNER_Z, w: 29.4, d: 1.8 })), { x: 4, z: -44, w: 11, d: 10 }], (x, z) => this.sampleBattleY(x, z), { reach: 1.8 }));
    this.addFlames([...castle.torches, new THREE.Vector3(-9, 2.4, 22), new THREE.Vector3(9, 2.4, 22)], 20);
  }

  /** The garrison's last stand: indoors, by torchlight. */
  private buildHallEnvironment(colour: string): void {
    const hall = buildGreatHall(this.kit, armsOf(colour), HALL);
    this.modeRoot.add(hall.root);
    this.lighting.useInterior(0x140e0a, 0.02, 0.5);
    this.lighting.hemi.intensity = 1.7;
    this.addFlames(hall.torches, 16);
  }

  /** A lane between houses, a castle yard, or an outlaw camp behind its palisade. */
  private buildScuffleGround(setup: ActiveBattleSetup, banner: BannerConfig): void {
    const lair = setup.ground === 'lair';
    const look = lookOf(setup.biome);
    const { x: hx, z: hz } = SCUFFLE;
    const floor = new THREE.Mesh(
      buildTerrainGeometry(60, 40, 1.4, (x, z) => (lair ? Math.max(0, Math.hypot(x, z) - 24) * 0.16 : 0), (x, z, _y, out) => {
        out[0] = setup.biome === 'desert' ? 1 : 0;
        out[1] = setup.biome === 'snow' ? 0.7 : 0;
        out[2] = 0;
        out[3] = lair ? 1 - smoothstep(9, 20, Math.hypot(x, z)) * 0.8 : 1;
      }),
      createTerrainMaterial(this.terrainArrays, { rich: this.spec.richTerrain, pocket: this.spec.pocket, snowLine: 900, tile: 0.3, grassTint: look.tint })
    );
    floor.receiveShadow = true;
    this.modeRoot.add(floor);
    if (!lair) {
      const set = buildStreet(this.kit, ringPlan(), { culture: setup.enemyTroops[0] ? TROOPS[setup.enemyTroops[0].troopId].culture : 'aurelia', biome: setup.biome, banner, seed: 71, port: false, rank: setup.ground === 'yard' ? 'castle' : 'town' });
      bakeOcclusion(set.root);
      this.modeRoot.add(set.root);
      this.addFlames(set.torches, 12);
      return;
    }
    const camp = new THREE.Group();
    const { oak, darkOak, stone } = this.kit.mats;
    for (let i = 0; i < 92; i++) {
      const a = (i / 92) * Math.PI * 2;
      const h = 2.7 + ((i * 7) % 5) * 0.13;
      put(camp, cyl(0.08, 0.24, h, 7), i % 3 ? oak : darkOak, Math.sin(a) * (hx + 4), h / 2, Math.cos(a) * (hz + 4), Math.cos(a) * -0.06, 0, Math.sin(a) * 0.06);
    }
    [[-10.5, -11, 0.7], [10.5, -10, -0.8], [-11.5, 5, 1.5], [11.5, 6, -1.6]].forEach(([x, z, yaw]) => { const t = put(camp, gable(3, 2.1, 3.8), this.kit.roof(0x7a6244), x, 0, z); t.rotation.y = yaw; });
    [-8, 8].forEach((x) => { for (let i = 0; i < 9; i++) put(camp, box(0.35, 0.24, 0.3), stone, x + Math.sin(i * 0.7) * 0.75, 0.1, -13.5 + Math.cos(i * 0.7) * 0.75, 0, i * 0.7); });
    this.modeRoot.add(camp);
    this.addFlames([new THREE.Vector3(-8, 0.4, -13.5), new THREE.Vector3(8, 0.4, -13.5)], 14);
    this.addPines(scatter({ half: 55, count: Math.round((look.pines + 30) * this.spec.treeCount), seed: 88, clump: 0.03, minScale: 0.8, maxScale: 1.5 }, (x, z) => (Math.hypot(x, z) > 27 ? (Math.hypot(x, z) - 24) * 0.16 - 0.1 : null)), { snow: setup.biome === 'snow' });
  }

  private buildArenaEnvironment(): void {
    const sand = new THREE.Mesh(
      buildTerrainGeometry(31, 24, 1, () => 0, (x, z, _y, out) => {
        out[0] = 1;
        out[1] = 0;
        out[2] = 0;
        out[3] = 0.25 + 0.35 * smoothstep(14, 4, Math.hypot(x, z));
      }),
      createTerrainMaterial(this.terrainArrays, { rich: this.spec.richTerrain, pocket: this.spec.pocket, snowLine: 900, tile: 0.3 })
    );
    sand.receiveShadow = true;
    this.modeRoot.add(sand);
    const arena = buildArenaStands(this.kit);
    bakeOcclusion(arena.root);
    this.modeRoot.add(arena.root);
    this.foliage.addCrowd(this.modeRoot, arena.crowd);
    this.addFlames(arena.torches, 22);
  }

  private buildNavalEnvironment(setup: ActiveBattleSetup, allyColor: string): void {
    this.water = new WaterSurface({ half: 420, segments: 1, level: 0, normalMap: this.textures.waterNormal, ripple: 0.34 });
    this.water.setReflection(this.spec.reflectionScale, this.spec.reflectionInterval);
    this.scene.add(this.water.mesh);

    const playerShip = buildShipMesh(this.kit, setup.shipType || 'dromon', allyColor);
    playerShip.position.set(0, 0.1, 14);
    playerShip.rotation.y = Math.PI;
    this.navalPlayerShip = playerShip;
    this.modeRoot.add(playerShip);

    const enemyShip = buildShipMesh(this.kit, 'ghurab', '#4A2220');
    enemyShip.position.set(0, 0.1, -18);
    this.navalEnemyShip = enemyShip;
    this.modeRoot.add(enemyShip);

    // Sea stacks on the horizon give the haze something to swallow
    const stacks = scatter({ half: 190, count: 16, seed: 71, minScale: 5, maxScale: 15 }, (x, z) => (Math.hypot(x, z) > 95 ? -1.5 : null));
    this.foliage.addRocks(this.modeRoot, stacks, 0x7d7a70);
  }

  private lookFor(def: TroopDef, side: Side): SoldierOptions {
    const dye = liveryOf(def, side === 'ally' ? this.allyCloth : this.enemyCloth, side === 'ally' ? this.allyTrim : undefined);
    return {
      culture: def.culture, clothColor: dye.cloth, secondaryColor: dye.trim, helmetStyle: helmStyle(troopForms(def).helm, def.helmetStyle), weaponKind: def.weaponKind, hasShield: def.hasShield,
      mounted: def.mounted && this.battleSetup?.type === 'field', armorTier: Math.min(6, Math.max(1, def.tier)), forms: troopForms(def),
    };
  }
  private divisionOf(def: TroopDef, side: Side): Squad { return (side === 'ally' && this.divisions.get(def.id)) || squadOf(def); }

  /** Puts men on the field: in their lines at the start, later in fresh ranks at the edge by the road they came. */
  private spawnWave(side: Side, wave: ReserveMan[]): void {
    const late = this.battleTime > 1;
    const type = this.battleSetup?.type;
    if (type === 'naval' || !late) {
      const seat: Partial<Record<Squad, number>> = {};
      const total: Partial<Record<Squad, number>> = {};
      wave.forEach((r) => { const q = this.divisionOf(r.def, side); total[q] = (total[q] ?? 0) + 1; });
      wave.forEach((r, i) => {
        const squad = this.divisionOf(r.def, side);
        const at = this.squads[side][squad];
        const k = (seat[squad] = (seat[squad] ?? -1) + 1);
        const p = type === 'naval'
          ? { x: ((i % 3) - 1) * 0.9, z: side === 'ally' ? 14 + (Math.floor(i / 3) % 9) * 0.9 - 3 : -18 - (Math.floor(i / 3) % 9) * 0.9 + 3 }
          : slotAt(at, slotOffset('line', k, total[squad]!, r.def.mounted, at.width));
        this.spawnTroop(r, side, p.x, p.z);
      });
      return;
    }
    // Each lord's men arrive together, along the bearing he marched from
    const groups = new Map<number, ReserveMan[]>();
    wave.forEach((r) => { const k = r.yaw ?? 0; groups.set(k, [...(groups.get(k) ?? []), r]); });
    const inside = this.walls && (this.home[side] < 0);
    const foes = this.battleUnits.filter((u) => u.alive && u.side !== side);
    const me = this.playerUnit();
    groups.forEach((men, bearing) => {
      const home = (this.home[side] > 0 ? 0 : Math.PI) + THREE.MathUtils.clamp(bearing, -1.1, 1.1);
      const at = inside ? { x: (this.waves.phase % 2 ? -1 : 1) * 3, z: INNER_Z - 9, yaw: 0 } : this.battleSetup?.stage === 'keep' ? { x: 0, z: this.home[side] * 19, yaw: this.home[side] > 0 ? Math.PI : 0 } : arrivalPoint(home, foes, this.half - 5, me?.alive ? me : null);
      men.sort((a, b) => Number(b.def.hasShield) - Number(a.def.hasShield) || Number(a.def.mounted) - Number(b.def.mounted));
      const front = inside ? 12 : Math.max(10, Math.min(34, Math.sqrt(men.length) * 2.6));
      const on = this.battleSetup?.stage === 'keep' ? 4 : inside ? 6 : 16;
      men.forEach((r, i) => {
        const o = slotOffset('shield_wall', i, men.length, r.def.mounted && type === 'field', front);
        const p = slotAt(at, o);
        const u = this.spawnTroop(r, side, THREE.MathUtils.clamp(p.x, -this.half + 1, this.half - 1), THREE.MathUtils.clamp(p.z, -this.half + 1, this.half - 1));
        const to = slotAt(at, { side: o.side, ahead: o.ahead + on });
        u.yaw = u.lastYaw = at.yaw;
        u.rally = { x: to.x, z: to.z, until: this.battleTime + 9 };
      });
    });
  }
  private spawnTroop(r: ReserveMan, side: Side, x: number, z: number): BattleUnit {
    return this.spawnUnit({ name: `@troop.${r.def.id}`, side, isPlayer: false, isHero: false, def: r.def, own: r.own, host: r.host, profile: this.profileFor(r, side), x, z, weapon: 0, look: this.lookFor(r.def, side) });
  }
  /** Companions ride with the party and fight under their own names. */
  private spawnCaptain(c: Captain, x: number, z: number): void {
    const def = TROOPS[`${c.culture}_t5_shield`] ?? TROOPS[`${c.culture}_t4_shield`] ?? Object.values(TROOPS).find((d) => d.culture === c.culture && d.tier >= 4)!;
    const u = this.spawnUnit({ name: c.name, side: 'ally', isPlayer: false, isHero: false, def, own: true, host: 'companion', profile: troopProfile(def), x, z, weapon: 0, look: this.lookFor(def, 'ally') });
    u.captain = c.id;
  }

  private profileFor(r: Pick<ReserveMan, 'def' | 'own'>, side: Side): FighterProfile {
    const base = troopProfile(r.def);
    if (side !== 'ally' || !r.own || !this.battleStart) return base;
    // The hero's perks teach the hero's own men; a captain adds what they know to the division they lead
    const p = seaLegs(drillTroop(base, r.def.id, this.battleStart.perk, this.battleStart.ship), this.battleStart.sea ?? 1);
    const c = this.battleStart.captains?.find((x) => x.id === this.captains[this.divisionOf(r.def, side)]);
    return c ? captainDrill(p, c.skill, this.divisionOf(r.def, side)) : p;
  }

  private readonly roll = new Map<string, number>();
  private spawnUnit(o: { name: string; side: Side; isPlayer: boolean; isHero: boolean; def: TroopDef | null; own: boolean; host: string; profile: FighterProfile; look: SoldierOptions; x: number; z: number; weapon: number }): BattleUnit {
    const id = this.nextEventId++;
    // Head and height come from the man's place in the roll, so the same army looks the same every time
    const roll = `${o.def?.id ?? o.name}|${o.side}`;
    const nth = this.roll.get(roll) ?? 0;
    this.roll.set(roll, nth + 1);
    const seed = hashSeed(`${roll}|${nth}`);
    const look = { skinToneIdx: seed % HEADS, ...(o.def ? { scale: soldierScale(o.look.culture, seed) } : {}), ...o.look };
    const y = this.sampleBattleY(o.x, o.z);
    const yaw = this.home[o.side] > 0 ? Math.PI : 0;
    const p = o.profile;
    const mounted = !!look.mounted;
    const fresh: BattleUnit = {
      captain: undefined, mode: undefined, alt: null, bait: undefined,
      id, name: o.name, side: o.side, isPlayer: o.isPlayer, isHero: o.isHero, own: o.own, host: o.host, act: null, lift: 0, seat: -1, rally: null, def: o.def, profile: p, look, squad: o.def ? this.divisionOf(o.def, o.side) : 'infantry', rig: null,
      man: { def: (o.def ?? TROOPS[`${look.culture}_t3_shield`] ?? Object.values(TROOPS)[0]), mounted, seed: id, x: o.x, y, z: o.z, yaw, pitch: 0, scale: look.scale ?? 1, loco: 'Idle', phase: Math.random(), act: null, at: 0, weight: 0, fall: undefined, roll: 0, head: look.skinToneIdx }, motion: { ...AT_REST },
      x: o.x, y, z: o.z, vx: 0, vz: 0, yaw, lastYaw: yaw, hp: p.hp, maxHp: o.isHero ? this.battleStart?.hero.maxHp ?? 100 : p.hp, mounted, mountHp: mounted ? p.mountHp : 0, mountMaxHp: p.mountHp, shieldHp: p.shieldHp, shieldMaxHp: p.shieldHp,
      weapon: o.weapon, ammo: p.weapons.map((w) => w.ammo), alive: true, fled: false, fleeing: false, stunTimer: 0, attackCooldown: 0.4 + Math.random() * 0.9, pending: null, guardTimer: 0, guard: null, guardAt: 0, telegraph: null,
      pushX: 0, pushZ: 0, gaitPhase: 0, target: null, thinkAt: 0, pass: null, chargeAt: 0, sweep: null, rear: 0, power: o.def ? calculateUnitPower(o.def) : profilePower(p), crowd: 0, slotX: o.x, slotZ: o.z, slotYaw: yaw, rank: 0,
    };
    // Every field above is written again, so nothing of the last man lives on in the record
    const unit = this.benched.length && this.elapsed - this.benched[0].at > 8 ? Object.assign(this.benched.shift()!.u, fresh) : fresh;
    this.battleUnits.push(unit);
    return unit;
  }
  /** Gives a fallen or fled man's body back to the pool and puts his record on the bench. */
  private retire(u: BattleUnit): void {
    u.rig?.dispose();
    u.rig = null;
    if (u.id === this.playerUnitId || this.mode !== 'battle') return;
    this.battleUnits.forEach((o) => { if (o.target === u) o.target = null; });
    this.projectiles.forEach((p) => { if (p.shot?.owner === u) p.shot.owner = null; });
    this.benched.push({ u, at: this.elapsed });
  }
  /** Everything the opening ranks need is built now; reserves and sidearms follow one per frame. */
  private warmBattle(): void {
    const seen = new Set<string>();
    const need = (def: TroopDef, side: Side, skin: number, kind?: WeaponKind, shield?: boolean): void => {
      const look = { ...this.lookFor(def, side), skinToneIdx: skin, ...(kind ? { weaponKind: kind, hasShield: shield } : {}) };
      const key = `${def.id}|${side}|${skin}|${look.weaponKind}|${look.hasShield}`;
      if (seen.has(key)) return;
      seen.add(key);
      this.warmed.add(key);
      this.warmQueue.push(() => { this.rigs.warm(look); });
    };
    const mounted = this.battleSetup?.type === 'field';
    const kinds = new Map<string, { def: TroopDef; side: Side }>();
    const onField = this.battleUnits.filter((u) => u.def);
    onField.forEach((u) => { need(u.def!, u.side, u.look.skinToneIdx ?? 0); kinds.set(`${u.def!.id}|${u.side}`, { def: u.def!, side: u.side }); });
    const first = Math.min(this.warmQueue.length, 48);
    // A phone cannot build a body in the middle of a fight without stumbling: there the rest wait until they are needed
    if (this.spec.pocket) { kinds.forEach(({ def }) => this.crowd?.warm(def, def.mounted && mounted)); this.warmQueue.splice(0).forEach((run) => run()); return; }
    (['ally', 'enemy'] as const).forEach((side) => this.waves.sides[side].queue.forEach((m) => kinds.set(`${m.def.id}|${side}`, { def: m.def, side })));
    kinds.forEach(({ def, side }) => {
      this.crowd?.warm(def, def.mounted && mounted);
      for (let skin = 0; skin < HEADS; skin++) need(def, side, skin);
      troopProfile(def).weapons.forEach((w) => { for (let skin = 0; skin < HEADS; skin++) { need(def, side, skin, w.kind, def.hasShield && !w.twoHanded); if (def.hasShield) need(def, side, skin, w.kind, false); } });
    });
    this.warmQueue.splice(0, first).forEach((run) => run());
  }

  // ---- Levels of detail: a few full rigs close by, instanced ranks for everyone else ----
  private raise(u: BattleUnit): void {
    if (u.rig) return;
    u.rig = this.rigs.createSoldier(u.look);
    u.rig.root.position.set(u.x, u.y, u.z);
    u.rig.root.rotation.y = u.yaw;
    this.modeRoot.add(u.rig.root);
    if (this.blobMen) u.rig.setShadows(false);
    this.lighting.adopt(u.rig.root);
  }
  /** On a phone a man whose body is not built yet stays in the ranks for a moment instead of holding up the frame. */
  private bodyReady(u: BattleUnit): boolean {
    if (!this.spec.pocket || !u.def || this.frameNo < 2) return true;
    const key = `${u.def.id}|${u.side}|${u.look.skinToneIdx ?? 0}|${u.look.weaponKind}|${u.look.hasShield}`;
    if (this.warmed.has(key)) return true;
    if (this.elapsed - this.warmAt < 0.6) return false;
    this.warmAt = this.elapsed;
    this.warmed.add(key);
    return true;
  }
  /** Hands full rigs to the men nearest the lens, a few per frame so the change never costs a hitch. */
  private pickRigs(dt: number): void {
    this.rankTimer -= dt;
    const cam = this.camera.position;
    const cap = this.spec.maxActiveUnits;
    const first = this.frameNo < 2;
    if (this.rankTimer > 0 && !first) return;
    this.rankTimer = 0.12;
    const near = this.nearest;
    near.length = 0;
    this.battleUnits.forEach((u) => {
      if (!u.alive || u.isPlayer) return;
      const d = Math.hypot(u.x - cam.x, u.z - cam.z, u.y - cam.y);
      u.rank = d - (u.rig ? 3 : 0);
      if (d < RIG_RANGE + 6) near.push(u);
      else if (u.rig) { u.rig.dispose(); u.rig = null; }
    });
    near.sort((a, b) => a.rank - b.rank);
    let budget = first ? cap : 5;
    // Those who lose their place hand it over before anyone new asks for a body
    for (let i = cap; i < near.length; i++) { const u = near[i]; if (u.rig) { u.rig.dispose(); u.rig = null; } }
    for (let i = 0; i < Math.min(cap, near.length); i++) {
      const u = near[i];
      if (!u.rig && budget > 0 && u.rank < RIG_RANGE) { if (!this.bodyReady(u)) continue; budget--; this.raise(u); }
      else if (u.rig && u.rank > RIG_RANGE + 3) { u.rig.dispose(); u.rig = null; }
    }
  }
  /** Starts an action on whichever body the man wears and returns the delay to its active moment. */
  private perform(u: BattleUnit, name: Extract<CrowdAct, `Attack${string}` | 'Shoot' | 'Throw'> | 'ShieldBash', length: number, dir: AttackDir = 'up'): number {
    u.act = { name: name === 'ShieldBash' ? 'ShieldBlock' : name, t: 0, len: length };
    if (u.rig) { if (name === 'Shoot') u.rig.shoot(length); else if (name === 'ShieldBash') u.rig.bash(length); else u.rig.strike(dir, length, name === 'Throw'); }
    return ACTION_TIMING[name].hit * length;
  }
  private strikeWith(u: BattleUnit, dir: AttackDir, length: number, throwing = false): number { return this.perform(u, throwing ? 'Throw' : (ATTACK_CLIP[dir] as 'AttackUp'), length, dir); }
  private get walls(): boolean { return this.battleSetup?.type === 'siege' && (this.battleSetup.stage ?? 'walls') === 'walls'; }
  private get stormer(): Side { return this.home.ally > 0 ? 'ally' : 'enemy'; }

  private sampleBattleY(x: number, z: number): number {
    if (!this.battleSetup) return 0;
    if (this.battleSetup.type === 'naval') return 1.35; // deck height
    if (this.battleSetup.type === 'arena' || this.battleSetup.stage === 'keep') return 0;
    return getBattleTerrainHeight(x, z, this.battleSetup.biome);
  }

  // ==================== TACTICAL COMMANDS ====================
  private commanded(): Squad[] {
    return this.picked.size ? SQUADS.filter((q) => this.picked.has(q)) : SQUADS;
  }

  public issueOrder(order: OrderType): void {
    if (!this.battleRunning) return;
    if (order === 'hold_fire' || order === 'fire_at_will') { this.setHoldFire(order === 'hold_fire'); return; }
    const player = this.playerUnit();
    const mark = order === 'focus' ? this.pointedAt() : null;
    if (order === 'focus' && !mark) { this.pushTelemetry('tel.noMark', undefined, 'neutral'); return; }
    this.commanded().forEach((q) => {
      const men = this.battleUnits.filter((u) => u.side === 'ally' && u.alive && !u.isPlayer && u.squad === q);
      const s = this.squads.ally[q];
      this.delegated.delete(q);
      if (order === 'mount' || order === 'dismount') {
        men.forEach((u) => { if (order === 'dismount' ? u.mounted : !u.mounted && u.mountHp > 0) this.setMounted(u, order === 'mount'); });
        return;
      }
      if (order === 'face') { s.yaw = this.battleCamYaw; if (fightsFreely(s.order)) s.order = 'stop'; return; }
      if (men.length) {
        s.x = men.reduce((v, u) => v + u.x, 0) / men.length;
        s.z = men.reduce((v, u) => v + u.z, 0) / men.length;
      }
      s.yaw = this.battleCamYaw;
      if (fightsFreely(order) || order === 'follow' || order === 'guard' || order === 'flank') s.width = undefined;
      s.mark = mark;
      // Each division goes round the side it already stands on; footmen between two wings split themselves
      if (order === 'flank') { const side = player ? (s.x - player.x) * -Math.cos(s.yaw) + (s.z - player.z) * Math.sin(s.yaw) : 0; s.wing = q === 'left' ? -1 : q === 'right' ? 1 : Math.abs(side) > 2 ? (side > 0 ? 1 : -1) : q === 'horse_archers' ? -1 : 1; }
      if (order === 'move' && player) {
        // To the ground the commander is looking at
        const lane = q === 'cavalry' ? 9 : q === 'horse_archers' ? -9 : 0;
        const at = slotAt({ x: player.x, z: player.z, yaw: s.yaw }, { side: lane, ahead: q === 'archers' ? 12 : 18 });
        s.x = THREE.MathUtils.clamp(at.x, -this.half + 5, this.half - 5);
        s.z = THREE.MathUtils.clamp(at.z, -this.half + 5, this.half - 5);
      }
      s.order = order;
    });
    audio.playHorn(fightsFreely(order) || order === 'advance' || order === 'flank' ? 'charge' : 'halt');
    if (fightsFreely(order)) this.shout('ally', 0.8);
    this.battleUnits.forEach((u) => { if (u.side === 'ally') u.pass = null; });
    this.pushTelemetry('tel.order', { squad: `@squad.${this.selectedSquad}`, order: `@order.${order}` }, 'gold');
    this.emitBattleSnapshot();
  }

  /** The enemy the commander means: the one he watches, else whoever stands nearest the middle of his view. */
  private pointedAt(): BattleUnit | null {
    const held = this.lockId === null ? null : this.battleUnits.find((u) => u.id === this.lockId && u.alive);
    if (held) return held;
    const from = this.playerUnit() ?? { x: this.camera.position.x, z: this.camera.position.z };
    let best: BattleUnit | null = null;
    let low = Infinity;
    for (const f of this.battleUnits) {
      if (f.side !== 'enemy' || !f.alive || f.fleeing) continue;
      const d = Math.hypot(f.x - from.x, f.z - from.z);
      const a = Math.atan2(f.x - from.x, f.z - from.z) - this.battleCamYaw;
      const off = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      const c = off * 60 + d * 0.35;
      if (c < low) { low = c; best = f; }
    }
    return best;
  }

  public issueFormation(form: FormationType): void {
    if (!this.battleRunning) return;
    this.commanded().forEach((q) => {
      const s = this.squads.ally[q];
      s.formation = form;
      const men = this.battleUnits.filter((u) => u.side === 'ally' && u.alive && !u.isPlayer && u.squad === q);
      if ((fightsFreely(s.order) || s.order === 'guard') && men.length) {
        // A formation is something men stand in: they draw up where they are
        s.x = men.reduce((v, u) => v + u.x, 0) / men.length;
        s.z = men.reduce((v, u) => v + u.z, 0) / men.length;
        s.yaw = this.battleCamYaw;
        s.order = 'stop';
      }
    });
    audio.playClick();
    this.pushTelemetry('tel.form', { form: `@form.${form}` }, 'gold');
    this.emitBattleSnapshot();
  }

  public setHoldFire(on = !this.fireHeld): void {
    this.fireHeld = on;
    this.commanded().forEach((q) => { this.squads.ally[q].holdFire = on; });
    audio.playClick();
    this.pushTelemetry(on ? 'tel.hold' : 'tel.fire', undefined, 'gold');
    this.emitBattleSnapshot();
  }
  /** The chosen divisions fight on their own captains' judgement until the next order. */
  public delegate(): void {
    if (!this.battleRunning) return;
    const list = this.commanded();
    const on = list.some((q) => !this.delegated.has(q));
    list.forEach((q) => { if (on) this.delegated.add(q); else { this.delegated.delete(q); this.squads.ally[q].order = 'stop'; } });
    this.commandTimer = 0;
    audio.playHorn(on ? 'charge' : 'halt');
    this.pushTelemetry(on ? 'tel.delegate' : 'tel.order', on ? { squad: `@squad.${this.selectedSquad}` } : { squad: `@squad.${this.selectedSquad}`, order: '@order.stop' }, 'gold');
    this.emitBattleSnapshot();
  }
  /** Half the men of the chosen divisions march over to another one. */
  public transfer(to: Squad): void {
    if (!this.battleRunning) return;
    let n = 0;
    this.commanded().filter((q) => q !== to).forEach((q) => {
      const men = this.battleUnits.filter((u) => u.side === 'ally' && u.alive && !u.isPlayer && !u.captain && u.squad === q);
      men.forEach((u, i) => { if (i % 2 === 0) { u.squad = to; u.seat = -1; n++; } });
    });
    const s = this.squads.ally[to];
    if (n && this.battleUnits.filter((u) => u.side === 'ally' && u.alive && u.squad === to).length === n) {
      const men = this.battleUnits.filter((u) => u.side === 'ally' && u.alive && u.squad === to);
      Object.assign(s, { x: men.reduce((v, u) => v + u.x, 0) / n, z: men.reduce((v, u) => v + u.z, 0) / n, yaw: this.battleCamYaw, order: 'stop', width: undefined });
    }
    this.seats.ally = {};
    audio.playClick();
    this.pushTelemetry('tel.transfer', { n, squad: `@squad.${to}` }, 'gold');
    this.emitBattleSnapshot();
  }
  public toggleNames(): void { this.showNames = !this.showNames; this.emitBattleSnapshot(); }
  /** After the hero falls: watch at speed, or step into the next man's boots. */
  public setFast(on: boolean): void { this.fast = on && this.heroDown; this.emitBattleSnapshot(); }
  public swapSoldier(): void {
    const now = this.playerUnit();
    if (!this.battleRunning || !this.heroDown || !now) return;
    const men = this.battleUnits.filter((u) => u.side === 'ally' && u.alive && !u.fleeing);
    if (men.length < 2) return;
    const next = men[(men.indexOf(now) + 1) % men.length];
    now.isPlayer = false;
    now.alt = null;
    now.mode = undefined;
    this.takeOver(next);
  }

  // ---- Grips, dropped arms and the locked eye ----
  private grips(u: BattleUnit): GripMode[] {
    const w = u.profile.weapons[u.weapon] ?? u.profile.weapons[0];
    const it = w.itemId ? this.battleStart?.find(w.itemId) : undefined;
    if (['javelin', 'throwing_axe', 'throwing_knife'].includes(w.kind)) return ['throw', 'melee'];
    if (u.mounted && (it?.couchable ?? w.kind === 'lance')) return ['couch', 'thrust'];
    if (it?.toggleableBastard) return ['1h', '2h'];
    if (w.kind === 'spear' || w.kind === 'polearm_2h' || w.kind === 'lance') return (it?.braceable ?? w.kind !== 'lance') && !u.mounted ? ['thrust', 'swing', 'brace'] : ['thrust', 'swing'];
    return ['swing'];
  }
  private gripOf(u: BattleUnit): GripMode { return u.mode ?? this.grips(u)[0]; }
  private cycleGrip(u: BattleUnit): void {
    const list = this.grips(u);
    if (list.length < 2) return;
    const mode = list[(list.indexOf(this.gripOf(u)) + 1) % list.length];
    const w = u.profile.weapons[u.weapon];
    u.mode = mode;
    u.alt = mode === '2h' ? { ...w, twoHanded: true, raw: w.raw * 1.2, speed: w.speed * 0.95 }
      : mode === 'melee' ? { ...w, ranged: false, raw: w.raw * 0.55, reach: w.kind === 'javelin' ? 2 : 1.4 }
      : mode === 'swing' && list[0] !== 'swing' ? { ...w, raw: w.raw * 0.8, type: 'blunt', speed: w.speed * 1.05 } : null;
    this.dress(u);
    audio.playClick();
    this.pushTelemetry('tel.mode', { mode: `@mode.${mode}` }, 'neutral');
  }
  private sheathe(u: BattleUnit, on = !this.sheathed): void {
    this.sheathed = on;
    u.attackCooldown = Math.max(u.attackCooldown, 0.35);
    this.dress(u);
  }
  private dropWeapon(u: BattleUnit): void {
    const w = u.profile.weapons[u.weapon];
    if (u.profile.weapons.length < 2 || !w) return;
    const name = this.weaponName(u, w);
    this.layDown(u.x + Math.sin(u.yaw) * 0.9, u.z + Math.cos(u.yaw) * 0.9, w, u.ammo[u.weapon] ?? 0);
    u.profile = { ...u.profile, weapons: u.profile.weapons.filter((_, i) => i !== u.weapon) };
    u.ammo = u.ammo.filter((_, i) => i !== u.weapon);
    u.weapon = 0;
    u.alt = null;
    u.mode = undefined;
    this.dress(u);
    this.pushTelemetry('tel.dropped', { name }, 'neutral');
  }
  private layDown(x: number, z: number, w: WeaponProfile, ammo: number): void {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, THREE.MathUtils.clamp(w.reach - 0.9, 0.4, 2.4)), this.kit.mats.steel);
    mesh.position.set(x, this.sampleBattleY(x, z) + 0.05, z);
    mesh.rotation.y = Math.random() * Math.PI;
    this.modeRoot.add(mesh);
    this.loot.push({ x, z, w, ammo, mesh });
    if (this.loot.length > 24) { const old = this.loot.shift()!; this.modeRoot.remove(old.mesh); old.mesh.geometry.dispose(); }
  }
  /** What stands within arm's reach: a fallen weapon, an engine to serve, stones over the gate, or the horse. */
  private useOf(u: BattleUnit): { what: Msg; run: () => void } | null {
    if (this.serving) return { what: { k: 'use.leave' }, run: () => { this.serving = null; } };
    const l = u.mounted ? undefined : this.loot.find((i) => Math.hypot(i.x - u.x, i.z - u.z) < 1.9);
    if (l) return { what: { k: 'use.pick', p: { name: l.w.itemId ? this.weaponName(u, l.w) : `@wk.${l.w.kind}` } }, run: () => {
      this.loot.splice(this.loot.indexOf(l), 1);
      this.modeRoot.remove(l.mesh);
      l.mesh.geometry.dispose();
      u.profile = { ...u.profile, weapons: [...u.profile.weapons, l.w] };
      u.ammo = [...u.ammo, l.ammo];
      this.drawWeapon(u, u.profile.weapons.length - 1);
    } };
    const e = u.mounted ? undefined : this.pieces.find((i) => i.side === u.side && Math.hypot(i.x - u.x, i.z - u.z) < 3.4);
    if (e) return { what: { k: 'use.serve', p: { name: `@siege.${e.kind}` } }, run: () => { this.serving = e; this.sheathed = false; u.vx = u.vz = 0; } };
    if (this.walls && this.stormer !== u.side && this.siegeGateHp > 0 && Math.abs(u.x) < 5 && u.z < WALL_Z && u.z > WALL_Z - 6) return { what: { k: 'use.stones' }, run: () => this.dropStones() };
    if (this.walls && this.stormer !== u.side && !u.mounted) {
      if (this.onWalk(u)) return { what: { k: 'use.down' }, run: () => { this.atop = false; u.z = WALL_Z - 4.2; } };
      if (u.z < WALL_Z && u.z > WALL_Z - 9 && Math.abs(u.x) < 30) return { what: { k: 'use.up' }, run: () => { this.atop = true; u.z = WALL_Z - 0.3; } };
    }
    if (u.mounted) return { what: { k: 'use.dismount' }, run: () => this.toggleMount(u) };
    if (u.mountHp > 0 && this.battleSetup?.type === 'field') return { what: { k: 'use.mount' }, run: () => this.toggleMount(u) };
    return null;
  }
  private useHere(u: BattleUnit): void {
    const use = this.useOf(u);
    if (use) use.run();
    else this.toggleMount(u);
  }
  private toggleLock(u: BattleUnit): void {
    if (this.lockId !== null) { this.lockId = null; return; }
    let best: BattleUnit | null = null;
    let low = Infinity;
    this.grids.enemy.near(u.x, u.z, 26, (f) => {
      if (!f.alive) return;
      const d = Math.hypot(f.x - u.x, f.z - u.z);
      const off = Math.abs(Math.atan2(Math.sin(Math.atan2(f.x - u.x, f.z - u.z) - this.battleCamYaw), Math.cos(Math.atan2(f.x - u.x, f.z - u.z) - this.battleCamYaw)));
      const c = d + off * 14;
      if (off < 1.2 && c < low) { low = c; best = f; }
    });
    if (!best) return;
    this.lockId = (best as BattleUnit).id;
    this.pushTelemetry('tel.lock', undefined, 'neutral');
  }
  /** The eye follows the chosen man until he falls or gets away. */
  private trackLock(u: BattleUnit, dt: number): void {
    if (this.lockId === null) return;
    const f = this.battleUnits.find((i) => i.id === this.lockId);
    const d = f ? Math.hypot(f.x - u.x, f.z - u.z) : Infinity;
    if (!f?.alive || d > 34) { this.lockId = null; return; }
    const want = Math.atan2(f.x - u.x, f.z - u.z);
    this.battleCamYaw += Math.atan2(Math.sin(want - this.battleCamYaw), Math.cos(want - this.battleCamYaw)) * (1 - Math.exp(-dt * 9));
    this.battleCamPitch = THREE.MathUtils.damp(this.battleCamPitch, 0.14, 4, dt);
  }

  // ---- War engines ----
  private placeEngines(storming: boolean, prep: BattleStart['prep']): void {
    const add = (side: Side, kind: SiegeEngineKind, x: number, y: number, z: number, yaw: number): void => {
      const { root, arm } = buildWarEngine(this.kit, kind);
      root.position.set(x, y, z);
      root.rotation.y = yaw;
      this.modeRoot.add(root);
      this.pieces.push({ side, kind, x, y, z, ready: 4 + Math.random() * 6, mesh: root, arm });
    };
    const outside: Side = storming ? 'ally' : 'enemy';
    const line: SiegeEngineKind[] = storming ? (prep?.engines ?? []).filter((e) => e.out && e.hp > 0).map((e) => e.kind) : ['onager', 'ballista'];
    line.slice(0, 4).forEach((k, i) => { const x = [-15, 15, -24, 24][i]; add(outside, k, x, this.sampleBattleY(x, 33), 33, Math.PI); });
    const guns = storming ? (prep?.guns ?? [100, 100]).filter((h) => h > 0).length : 2;
    [-32, 32, -6.5].slice(0, guns).forEach((x) => add(storming ? 'enemy' : 'ally', 'ballista', x, 12.05, -14, 0));
  }
  private tickEngines(): void {
    this.pieces.forEach((e) => {
      const back = Math.max(0, Math.min(1, (e.ready - this.battleTime) / PIECE[e.kind]!.load));
      e.arm.rotation.x = e.kind.endsWith('ballista') ? 0 : -1.15 + back * 0.95;
      if (e === this.serving || this.battleTime < e.ready) return;
      const spec = PIECE[e.kind]!;
      const foes = this.grids[e.side === 'ally' ? 'enemy' : 'ally'];
      const t = foes.best(e.x, e.z, 95, spec.near, (f) => Math.random() * 40 + (Math.hypot(f.x - e.x, f.z - e.z) < spec.near ? 999 : 0));
      if (!t || Math.hypot(t.x - e.x, t.z - e.z) < spec.near) { e.ready = this.battleTime + 1.5; return; }
      this.firePiece(e, new THREE.Vector3(t.x + (Math.random() - 0.5) * spec.scatter, t.y + 0.8, t.z + (Math.random() - 0.5) * spec.scatter));
    });
    // Whoever holds the gatehouse lets stones fall on the men at the ram
    if (this.siegeGateHp > 0 && this.battleTime >= this.stonesReady && this.stormer !== 'enemy') this.dropStones();
  }
  private firePiece(e: Piece, at: THREE.Vector3): void {
    if (this.battleTime < e.ready) return;
    const spec = PIECE[e.kind]!;
    e.ready = this.battleTime + spec.load;
    this.launch({ owner: e === this.serving ? this.playerUnit() ?? null : null, side: e.side, x: e.x, y: e.y + spec.lift, z: e.z + (e.y > 6 ? 1.6 : -1.2), tx: at.x, ty: at.y, tz: at.z, speed: spec.speed, raw: spec.raw, type: spec.splash ? 'blunt' : 'pierce', kind: spec.splash ? 'stones' : 'crossbow', weapon: `@siege.${e.kind}`, headBonus: 0, shieldBonus: 4, splash: spec.splash || undefined });
    if (e === this.serving) this.learn(this.playerUnit()!, 'engineering', 12);
    audio.playGateThud();
  }
  private dropStones(): void {
    if (this.battleTime < this.stonesReady) return;
    this.stonesReady = this.battleTime + 7;
    const foe: Side = this.stormer;
    let near = 0;
    this.grids[foe].near(0, WALL_Z + 3.5, 3.6, (t) => { if (t.alive) near++; });
    if (!near) { this.stonesReady = this.battleTime + 1.5; return; }
    this.shock({ owner: null, side: foe === 'ally' ? 'enemy' : 'ally', x: 0, y: 6, z: WALL_Z + 3.5, tx: 0, ty: 0, tz: 0, speed: 0, raw: 34, type: 'blunt', kind: 'stones', weapon: '@siege.stones', headBonus: 0, shieldBonus: 2, splash: 2.6 }, (Math.random() - 0.5) * 3, WALL_Z + 3.4);
  }
  /** A heavy stone lands: dust, and men thrown off their feet. */
  private shock(s: Shot, x: number, z: number): void {
    const r = s.splash ?? 2;
    this.particles.puff(x, this.sampleBattleY(x, z) + 0.3, z, 1.8, 10);
    audio.playGateThud(x, z);
    const me = this.playerUnit();
    if (me && Math.hypot(me.x - x, me.z - z) < 14) this.battleShake = Math.max(this.battleShake, 0.25);
    const struck: BattleUnit[] = [];
    this.grids[s.side === 'ally' ? 'enemy' : 'ally'].near(x, z, r, (t) => { if (t.alive && Math.hypot(t.x - x, t.z - z) < r && t.lift < 4) struck.push(t); });
    struck.forEach((t) => {
      const d = Math.max(0.2, Math.hypot(t.x - x, t.z - z));
      this.applyBlow(s.owner, t, { raw: s.raw * (1 - (d / r) * 0.55), type: 'blunt', zone: 'body', extraArmor: 0, heavy: true }, s.weapon, x - t.x, z - t.z);
      t.stunTimer = Math.max(t.stunTimer, 0.9);
      t.pushX += ((t.x - x) / d) * 1.4;
      t.pushZ += ((t.z - z) / d) * 1.4;
    });
  }

  private squadSizes(): BattleSnapshot['squadSize'] {
    const n: BattleSnapshot['squadSize'] = {};
    this.battleUnits.forEach((u) => { if (u.side === 'ally' && u.alive && !u.isPlayer) n[u.squad] = (n[u.squad] ?? 0) + 1; });
    return n;
  }
  /** One badge over every division, small ones over the men close by, and one where the fight has to go next. */
  private tickBadges(dt: number): void {
    const { badges, camera: cam, stands } = this;
    if (!badges.ready) return;
    const player = this.playerUnit();
    if (!player || this.deploying || this.commanding || !this.battleRunning) { badges.clear(); return; }
    const near = this.nearMen;
    const show = this.showNames && this.battleSetup?.type !== 'arena';
    this.badgeTimer -= dt;
    if (this.badgeTimer <= 0) {
      this.badgeTimer = 0.2;
      near.length = 0;
      for (const t of stands) t.n = t.sx = t.sy = t.sz = t.gone = 0;
      if (show) for (const u of this.battleUnits) {
        if (!u.alive || u.isPlayer) continue;
        const t = stands[SQUADS.indexOf(u.squad) + (u.side === 'ally' ? 0 : SQUADS.length)];
        t.n++; t.sx += u.x; t.sy += u.y; t.sz += u.z;
        if (u.fleeing) t.gone++;
        if (u.side === 'ally' && Math.abs(u.x - player.x) < 26 && Math.abs(u.z - player.z) < 26) near.push(u);
      }
      near.sort((p, q) => Number(!!q.captain) - Number(!!p.captain) || Math.hypot(p.x - player.x, p.z - player.z) - Math.hypot(q.x - player.x, q.z - player.z));
      if (near.length > 10) near.length = 10;
    }
    if (!badges.begin(cam, this.container.clientWidth, this.container.clientHeight, this.timeScale < 0.01)) return;
    if (show) {
      // First come, first placed: the gate badge stays on the gate
      if (this.walls && (this.siegeGateHp > 0 || this.innerHp > 0)) {
        const z = this.siegeGateHp > 0 ? WALL_Z : INNER_Z;
        badges.put(cam, 'gate', 'neutral', 'gate', 0, 7, z, 0.95, 0.9, `${Math.round(Math.hypot(player.x, z - player.z))} m`, true);
      }
      stands.forEach((t, i) => {
        if (t.n < 2) { t.x = NaN; return; }
        const gx = t.sx / t.n; const gy = t.sy / t.n; const gz = t.sz / t.n;
        const k = Number.isNaN(t.x) ? 1 : 1 - Math.exp(-dt * 6);
        if (k === 1) { t.x = gx; t.y = gy; t.z = gz; } else { t.x += (gx - t.x) * k; t.y += (gy - t.y) * k; t.z += (gz - t.z) * k; }
        const d = Math.hypot(t.x - player.x, t.z - player.z);
        const ally = i < SQUADS.length;
        badges.put(cam, t.key, t.gone > t.n / 2 ? 'neutral' : ally ? 'ally' : 'enemy', ally ? 'ally' : 'enemy', t.x, t.y + 4.2, t.z, THREE.MathUtils.clamp(1.12 - d / 170, 0.55, 1), (0.25 + 0.75 * smoothstep(5, 14, d)) * (1 - 0.6 * smoothstep(60, 180, d)), String(t.n), true);
      });
      for (const u of near) {
        if (!u.alive || u.isPlayer) continue;
        const d = Math.hypot(u.x - player.x, u.z - player.z);
        badges.put(cam, `u${u.id}`, u.fleeing ? 'neutral' : 'ally', 'ally', u.x, u.y + (u.mounted ? 3.05 : 2.2), u.z, THREE.MathUtils.clamp(0.56 - d / 80, 0.3, 0.5), smoothstep(2.6, 5, d) * (1 - smoothstep(16, 26, d)) * 0.9, u.captain ? u.name : '');
      }
    }
    const m = this.watched;
    if (m?.alive) badges.putPlate(cam, m.x, m.y + (m.mounted ? 2.95 : 2.12), m.z);
    badges.end();
  }

  /** Turns the chosen divisions towards the enemy, or along the commander's own gaze. */
  public face(to: 'foe' | 'look'): void {
    if (to === 'look') { this.issueOrder('face'); return; }
    const foes = this.battleUnits.filter((u) => u.side === 'enemy' && u.alive);
    if (!foes.length) return;
    const x = foes.reduce((v, u) => v + u.x, 0) / foes.length;
    const z = foes.reduce((v, u) => v + u.z, 0) / foes.length;
    this.commanded().forEach((q) => { const s = this.squads.ally[q]; this.delegated.delete(q); s.yaw = Math.atan2(x - s.x, z - s.z); if (fightsFreely(s.order)) s.order = 'stop'; });
    this.pushTelemetry('tel.order', { squad: `@squad.${this.selectedSquad}`, order: '@cmd.faceFoe' }, 'gold');
    this.emitBattleSnapshot();
  }
  /** F4: riders get down, or back up when they are already on foot. */
  public toggleDismount(): void {
    const riders = this.battleUnits.some((u) => u.side === 'ally' && u.alive && !u.isPlayer && u.mounted && (this.selectedSquad === 'all' || u.squad === this.selectedSquad));
    this.issueOrder(riders ? 'dismount' : 'mount');
  }

  /** Picks one division, or adds it to (and takes it from) those already chosen. */
  public selectSquad(squad: SquadGroup, add = false): void {
    if (squad === 'all') this.picked.clear();
    else if (!add) { this.picked.clear(); this.picked.add(squad); }
    else if (!this.picked.delete(squad)) this.picked.add(squad);
    this.selectedSquad = this.picked.size === 1 ? [...this.picked][0] : 'all';
    audio.playClick();
    this.emitBattleSnapshot();
  }

  public toggleSlowMo(force?: boolean): void {
    this.slowMo = force !== undefined ? force : !this.slowMo;
    this.emitBattleSnapshot();
  }

  public setSailMode(mode: 'furl' | 'half' | 'full' | 'oars'): void {
    this.navalSailMode = mode;
    audio.playClick();
    this.emitBattleSnapshot();
  }

  public fireNavalVolley(): void {
    if (!this.battleRunning || this.battleSetup?.type !== 'naval' || !this.navalPlayerShip || !this.navalEnemyShip || this.elapsed < this.volleyReady) return;
    this.volleyReady = this.elapsed + 4;
    this.deckVolley(this.navalPlayerShip, this.navalEnemyShip, 'ally');
    const bite = Math.round(18 + (this.battleStart?.ship?.volley ?? 1) * 6);
    this.navalEnemyHp = Math.max(0, this.navalEnemyHp - bite);
    this.pushTelemetry('tel.ballista', { n: bite }, 'positive');
    if (this.navalEnemyHp <= 0 && !this.navalBoarded) {
      this.navalBoarded = true;
      this.pushTelemetry('tel.disabled', undefined, 'gold');
    }
    this.emitBattleSnapshot();
  }
  private deckVolley(from: THREE.Object3D, to: THREE.Object3D, side: Side): void {
    [0, 0.07, 0.16].forEach((delay) => audio.fx('bow', { vol: 0.5, x: from.position.x, z: from.position.z, delay }));
    for (let i = 0; i < 5; i++) {
      this.launch({ owner: null, side, x: from.position.x + (i - 2) * 0.6, y: 3.2, z: from.position.z, tx: to.position.x + (Math.random() - 0.5) * 4, ty: 1.9, tz: to.position.z + (Math.random() - 0.5) * 5, speed: 30, raw: 26, type: 'pierce', kind: 'crossbow', weapon: '@hud.ballista', headBonus: 0, shieldBonus: 1 });
    }
    this.particles.sparks(to.position.x, 2.2, to.position.z, 10);
  }

  public cycleBattleCamera(): void {
    this.camFrom.p.copy(this.camera.position);
    this.camFrom.q.copy(this.camera.quaternion);
    this.camBlend = 0;
    this.battleCamMode = cycleCameraMode(this.battleCamMode);
    this.onBattleAction?.('camera');
    this.emitBattleSnapshot();
  }

  /** Turns the view from a control outside the canvas, such as a held aim button. */
  public look(dx: number, dy: number): void {
    this.input.addLookDelta(dx, dy);
    const k = 0.005 * this.settings.lookSensitivity;
    this.turn(-dx * k, dy * k * 0.8);
  }

  public setPaused(on: boolean): void {
    this.paused = on;
    if (on && document.pointerLockElement === this.renderer.domElement) document.exitPointerLock?.();
    if (on) this.input.clearHeld();
  }
  /** Opens the commander's view: time crawls, the ground shows where men will stand, and a drag lays out the line. */
  public setCommanding(on: boolean): void {
    if (on === this.commanding || (this.deploying && !on)) return;
    this.commanding = on;
    this.input.menuOpen = on;
    this.drag = null;
    this.previewForm = null;
    if (on && document.pointerLockElement === this.renderer.domElement) document.exitPointerLock?.();
    this.emitBattleSnapshot();
  }
  public previewFormation(form: FormationType | null): void { this.previewForm = form; }

  /** Ground under a screen point, found by walking the ray over the real terrain. */
  private groundAt(e: PointerEvent): { x: number; z: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const { origin: o, direction: d } = this.raycaster.ray;
    for (let r = 1; r < 260; r += r < 30 ? 0.5 : 1.5) {
      const x = o.x + d.x * r;
      const z = o.z + d.z * r;
      if (o.y + d.y * r <= this.sampleBattleY(x, z)) {
        const e = this.half - 5;
        const own = this.home.ally;
        // Before the horn nobody may be posted beyond the middle of the field
        const cz = this.deploying ? own * THREE.MathUtils.clamp(z * own, 8, e) : THREE.MathUtils.clamp(z, -e, e);
        return { x: THREE.MathUtils.clamp(x, -e, e), z: this.deploying && this.walls && own < 0 ? Math.min(cz, WALL_Z - 2) : cz };
      }
    }
    return null;
  }
  /** Anchor, facing and width drawn by the current drag. */
  private dragPlan(): { x: number; z: number; yaw: number; width?: number } | null {
    const d = this.drag;
    if (!d) return null;
    const dx = d.bx - d.ax;
    const dz = d.bz - d.az;
    const len = Math.hypot(dx, dz);
    if (len < 1.6) return { x: d.ax, z: d.az, yaw: this.battleCamYaw };
    // The line faces away from the commander, whichever way it was drawn
    let yaw = Math.atan2(dz, -dx);
    if (Math.cos(yaw - this.battleCamYaw) < 0) yaw += Math.PI;
    return { x: (d.ax + d.bx) / 2, z: (d.az + d.bz) / 2, yaw, width: len };
  }
  /** Lays each commanded squad on the drawn line: foot in the middle, shot behind, horse on the wings. */
  private layOut(plan: { x: number; z: number; yaw: number; width?: number }): Partial<Record<Squad, { x: number; z: number; yaw: number; width?: number }>> {
    const squads = this.commanded().filter((q) => this.battleUnits.some((u) => u.side === 'ally' && u.alive && !u.isPlayer && u.squad === q));
    const half = (plan.width ?? 14) / 2;
    const spot: Record<Squad, { side: number; ahead: number }> = { infantry: { side: 0, ahead: 0 }, skirmishers: { side: 0, ahead: 6 }, archers: { side: 0, ahead: -7 }, cavalry: { side: half + 7, ahead: -1 }, horse_archers: { side: -half - 7, ahead: -1 }, guard: { side: 0, ahead: -12 }, left: { side: -half / 2, ahead: 1 }, right: { side: half / 2, ahead: 1 } };
    return Object.fromEntries(squads.map((q) => [q, squads.length === 1 ? { ...plan } : { ...slotAt(plan, spot[q]), yaw: plan.yaw, width: q === 'infantry' || q === 'archers' || q === 'skirmishers' ? plan.width : undefined }]));
  }
  private commitDrag(): void {
    const plan = this.dragPlan();
    this.drag = null;
    if (!plan) return;
    Object.entries(this.layOut(plan)).forEach(([q, at]) => { Object.assign(this.squads.ally[q as Squad], at, { width: at!.width, order: 'move' }); if (this.previewForm) this.squads.ally[q as Squad].formation = this.previewForm; });
    audio.playHorn();
    this.battleUnits.forEach((u) => { if (u.side === 'ally') u.pass = null; });
    this.pushTelemetry('tel.order', { squad: `@squad.${this.selectedSquad}`, order: '@order.move' }, 'gold');
    this.emitBattleSnapshot();
  }

  /** Glowing marks on the grass, one per man, plus a wedge that shows the facing. */
  private drawFootprints(): void {
    if (!this.commanding || !this.battleRunning || this.battleSetup?.type === 'naval') { if (this.footprints) this.footprints.count = 0; return; }
    if (!this.footprints) {
      const ring = new THREE.RingGeometry(0.3, 0.46, 20);
      ring.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ color: 0xffc95a, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false, side: THREE.DoubleSide });
      this.footprints = new THREE.InstancedMesh(ring, mat, FOOTPRINTS);
      this.footprints.frustumCulled = false;
      this.footprints.renderOrder = 5;
      this.modeRoot.add(this.footprints);
    }
    const mesh = this.footprints;
    (mesh.material as THREE.MeshBasicMaterial).opacity = 0.7 + Math.sin(this.elapsed * 5) * 0.2;
    const plan = this.dragPlan();
    const drawn = plan ? this.layOut(plan) : null;
    let n = 0;
    const mark = (x: number, z: number, yaw: number, size: number): void => {
      if (n >= FOOTPRINTS) return;
      _m1.compose(_v2.set(x, this.sampleBattleY(x, z) + 0.09, z), _q1.setFromAxisAngle(_v1.set(0, 1, 0), yaw), _v1.set(size, 1, size));
      mesh.setMatrixAt(n++, _m1);
    };
    this.commanded().forEach((q) => {
      const men = this.battleUnits.filter((u) => u.side === 'ally' && u.alive && !u.isPlayer && u.squad === q);
      if (!men.length) return;
      const s = this.squads.ally[q];
      const at = drawn?.[q] ?? (fightsFreely(s.order) ? { x: men.reduce((v, u) => v + u.x, 0) / men.length, z: men.reduce((v, u) => v + u.z, 0) / men.length, yaw: this.battleCamYaw, width: s.width } : s);
      const form = this.previewForm ?? s.formation;
      men.forEach((u, i) => { const o = slotAt(at, slotOffset(form, i, men.length, u.mounted, at.width)); mark(o.x, o.z, at.yaw, u.mounted ? 1.7 : 1); });
      for (let i = 0; i < 6; i++) { const o = slotAt(at, { side: ((i % 3) - 1) * 0.55 * (i < 3 ? 0.5 : 1), ahead: 3.2 - Math.abs((i % 3) - 1) * 0.7 - (i < 3 ? 0 : 0.6) }); mark(o.x, o.z, at.yaw, 0.38); }
    });
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
  }

  public retreatFromBattle(): void {
    if (this.battleRunning) this.endBattle('retreat');
  }

  private endBattle(outcome: BattleSnapshot['outcome']): void {
    this.battleRunning = false;
    this.battleOutcome = outcome;
    this.input.setMode('none');
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock();
    if (outcome === 'victory') audio.playVictoryFanfare(); else audio.playHorn('far');
    this.emitBattleSnapshot();
  }

  private deeds: Partial<Record<SkillId, number>> = {};
  private learn(u: BattleUnit | null | undefined, skill: SkillId, xp: number): void {
    if (u?.isHero) this.deeds[skill] = (this.deeds[skill] ?? 0) + xp;
  }

  /** What the campaign needs to know once the field falls quiet. */
  public fightResult(): FightResult {
    const list = (m: Map<string, number>): PartyTroopStack[] => [...m].map(([troopId, count]) => ({ troopId, count, wounded: 0 }));
    const enemyDown = [...this.downed.enemy.values()].reduce((a, b) => a + b, 0);
    return {
      outcome: this.battleOutcome === 'ongoing' ? 'retreat' : this.battleOutcome, allyDown: list(this.downed.own), allyHostDown: this.hostDown, enemyDown: list(this.downed.enemy), playerKills: this.playerKills,
      losses: [...this.losses].map(([k, count]) => { const [side, host, troopId] = k.split('|'); return { side: side as Side, host, troopId, count }; }), playerHp: Math.max(0, Math.round(this.heroHp)), playerDown: this.heroDown, stunnedShare: enemyDown ? this.blunted / enemyDown : 0, auto: false, deeds: Object.fromEntries(Object.entries(this.deeds).map(([k, v]) => [k, Math.round(v ?? 0)])),
    };
  }

  // ==================== PROJECTILES ====================
  /** Every arrow, bolt and javelin in flight is one instanced draw call. */
  private buildArrows(): void {
    const shaft = new THREE.CylinderGeometry(0.012, 0.012, 0.8, 5);
    shaft.rotateX(Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ color: 0xcdb98e, roughness: 0.75, metalness: 0 });
    const mesh = new THREE.InstancedMesh(shaft, mat, PROJECTILES);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    this.arrowMesh = mesh;
    this.modeRoot.add(mesh);
    this.projectiles = Array.from({ length: PROJECTILES }, () => ({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, shot: null }));
  }

  private launch(s: Shot): void {
    let p: Projectile | null = null;
    for (let i = 0; i < PROJECTILES && !p; i++) { this.shotCursor = (this.shotCursor + 1) % PROJECTILES; if (!this.projectiles[this.shotCursor].active) p = this.projectiles[this.shotCursor]; }
    if (!p) return;
    const dx = s.tx - s.x;
    const dy = s.ty - s.y;
    const dz = s.tz - s.z;
    const dist = Math.max(1, Math.hypot(dx, dy, dz));
    p.active = true;
    p.x = s.x; p.y = s.y; p.z = s.z;
    p.vx = (dx / dist) * s.speed;
    // Lob enough to counter gravity over the flight time
    p.vy = (dy / dist) * s.speed + (4.9 * dist) / s.speed;
    p.vz = (dz / dist) * s.speed;
    p.life = s.splash ? 9 : 3;
    p.shot = s;
  }

  /** Looses the active missile of `u` at a point, scattered by skill, movement and how steady the aim is. */
  private shoot(u: BattleUnit, w: WeaponProfile, tx: number, ty: number, tz: number, steady = 1): void {
    if (u.ammo[u.weapon] <= 0) return;
    u.ammo[u.weapon] -= 1;
    const speed = MISSILE_SPEED[w.kind] ?? 26;
    const moving = Math.hypot(u.vx, u.vz) > 1.2;
    const sigma = missileSpread(w.skill, moving, u.mounted) * steady;
    const dist = Math.hypot(tx - u.x, tz - u.z);
    const g = (): number => (Math.random() + Math.random() + Math.random() - 1.5) * 1.15;
    const across = g() * sigma * dist;
    const along = Math.atan2(tx - u.x, tz - u.z);
    const boost = w.kind === 'crossbow' && u.isHero ? 1 + (this.battleStart?.perk('bolt_speed') ?? 0) : 1;
    this.launch({
      owner: u, side: u.side, x: u.x + Math.sin(along) * 0.6, y: u.y + (u.mounted ? 2.35 : 1.5), z: u.z + Math.cos(along) * 0.6, tx: tx + Math.cos(along) * across, ty: ty + g() * sigma * dist * 0.7, tz: tz - Math.sin(along) * across,
      speed: speed * boost, raw: w.raw, type: w.type, kind: w.kind, weapon: this.weaponName(u, w), headBonus: w.kind === 'bow' && u.isHero ? this.battleStart?.perk('bow_head') ?? 0 : 0, shieldBonus: w.shieldBonus,
    });
    if (w.kind !== 'bow' && w.kind !== 'crossbow') audio.playSwordSwing(false, u.x, u.z); else audio.playBowTwang(u.x, u.z, w.kind === 'crossbow');
  }

  private tickProjectiles(dt: number): void {
    let n = 0;
    const ff = this.battleStart?.rules.friendlyFire ?? 0;
    this.projectiles.forEach((p) => {
      if (!p.active || !p.shot) return;
      const s = p.shot;
      p.life -= dt;
      p.vy -= 9.8 * dt;
      const drift = s.kind === 'crossbow' ? 0.35 : s.kind === 'bow' ? 0.8 : 0.45;
      p.vx += this.windX * drift * dt;
      p.vz += this.windZ * drift * dt;
      const ox = p.x;
      const oy = p.y;
      const oz = p.z;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < this.sampleBattleY(p.x, p.z) - (this.battleSetup?.type === 'naval' ? 1.35 : 0) || p.life <= 0) {
        p.active = false;
        if (p.life > 0) { if (s.splash) this.shock(s, p.x, p.z); else { this.particles.puff(p.x, p.y + 0.1, p.z, 0.25); audio.fx('stick', { vol: 0.3, x: p.x, z: p.z }); } }
        return;
      }
      const sx = p.x - ox;
      const sz = p.z - oz;
      const len2 = Math.max(1e-6, sx * sx + sz * sz);
      const strike = (t: BattleUnit): boolean => {
        if (!p.active || !t.alive || t === s.owner) return false;
        const friend = t.side === s.side;
        // Friends right beside the archer are shot past, and spared entirely when the rules say so
        if (friend && (ff === 0 || !s.owner || Math.hypot(t.x - s.owner.x, t.z - s.owner.z) < 4)) return false;
        const k = THREE.MathUtils.clamp(((t.x - ox) * sx + (t.z - oz) * sz) / len2, 0, 1);
        const hx = ox + sx * k;
        const hz = oz + sz * k;
        if (Math.hypot(t.x - hx, t.z - hz) > (t.mounted ? 0.75 : 0.4)) return false;
        const rel = oy + (p.y - oy) * k - t.y - (t.mounted ? 0.95 : 0);
        if (rel > 1.95 || rel < (t.mounted ? -0.75 : 0)) return false;
        p.active = false;
        if (s.splash) { this.shock(s, t.x, t.z); return true; }
        this.missileHit(s, t, rel, p.vx, p.vz, friend ? ff : 1);
        return true;
      };
      const r = Math.sqrt(len2) / 2 + 0.8;
      this.grids[s.side === 'ally' ? 'enemy' : 'ally'].near((ox + p.x) / 2, (oz + p.z) / 2, r, strike);
      if (p.active && ff > 0 && s.owner) this.grids[s.side].near((ox + p.x) / 2, (oz + p.z) / 2, r, strike);
      if (!p.active) return;
      _v1.set(p.vx, p.vy, p.vz).normalize();
      _m1.compose(_v2.set(p.x, p.y, p.z), _q1.setFromUnitVectors(_forward, _v1), _one);
      this.arrowMesh?.setMatrixAt(n++, _m1);
    });
    if (this.arrowMesh) {
      this.arrowMesh.count = n;
      this.arrowMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private missileHit(s: Shot, t: BattleUnit, rel: number, vx: number, vz: number, scale: number): void {
    const v = Math.max(0.1, Math.hypot(vx, vz));
    const front = -(vx * Math.sin(t.yaw) + vz * Math.cos(t.yaw)) / v;
    const owner = s.owner;
    if (t.mounted && rel < 0.1) { this.hurtMount(t, s.raw * scale, s.type, owner, s.weapon); return; }
    if (t.shieldHp > 0 && front > 0.3 && t.stunTimer <= 0) {
      const raised = t.isPlayer ? this.playerBlocking : t.guardTimer > 0 || Math.random() < FORMATION_RULES[this.squads[t.side][t.squad].formation].cover;
      if (raised) { this.shieldTakes(t, s.raw * scale * s.shieldBonus, owner, false); return; }
    }
    const zone: HitZone = rel > 1.5 ? 'head' : rel > 0.85 ? (Math.random() < 0.24 ? 'arms' : 'body') : 'legs';
    // A shield slung on the back still turns some of it
    const back = front < -0.3 && t.shieldMaxHp > 0 ? BACK_SHIELD_ARMOR : 0;
    const closing = ((t.vx - 0) * -vx + (t.vz - 0) * -vz) / v;
    this.applyBlow(owner, t, { raw: s.raw * scale * (1 - (t.profile.cover ?? 0)) * speedFactor(closing, 'missile') * (zone === 'head' ? 1 + s.headBonus : 1), type: s.type, zone, extraArmor: back, heavy: false }, s.weapon, -vx, -vz);
  }

  // ==================== POINTER & RAYCAST ====================
  private handlePointerDown(e: PointerEvent): void {
    audio.unlock();
    if (e.pointerType === 'touch') {
      this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.fingers.size === 2) { this.spread = this.fingerSpread(); this.twist = this.fingerAngle(); this.pinchAt = this.fingerMiddle(); return; }
      // The finger already turning the view keeps it
      if (this.fingers.size > 2 || (this.dragging && this.fingers.has(this.lookId))) return;
    }
    this.lookId = e.pointerId;
    this.dragging = true;
    this.dragDist = 0;
    this.downX = e.clientX;
    this.downY = e.clientY;
    this.lastPx = e.clientX;
    this.lastPy = e.clientY;
    if (this.mode === 'battle' && this.commanding) {
      const g = this.groundAt(e);
      if (g) this.drag = { ax: g.x, az: g.z, bx: g.x, bz: g.z };
      return;
    }
    if (this.mode === 'battle') {
      // A mouse steers freely once captured; Escape gives the cursor back
      if (e.pointerType === 'mouse' && this.battleRunning && document.pointerLockElement !== this.renderer.domElement) {
        try { void Promise.resolve(this.renderer.domElement.requestPointerLock?.()).catch(() => undefined); } catch { /* drag to look instead */ }
      }
      // A thumb on the field only looks around; blows have their own button
      if (e.pointerType !== 'mouse') return;
      if (e.button === 0) this.input.setMouseAttack(true);
      if (e.button === 2) this.input.setRightBlock(true);
    }
  }
  /** The pointer that turns the view. The other thumb, on the stick, must never be taken for it. */
  private lookId = -1;
  private downX = 0;
  private downY = 0;
  private pinchAt = { x: 0, y: 0 };
  private fingerMiddle(): { x: number; y: number } {
    const [a, b] = [...this.fingers.values()];
    return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : { x: 0, y: 0 };
  }

  /** Turning still owed to the view, in radians. Paid out over a few frames, so uneven touch reports look even. */
  private readonly owed = { yaw: 0, pitch: 0 };
  private turn(yaw: number, pitch: number): void { this.owed.yaw += yaw; this.owed.pitch += pitch; }
  private payTurn(dt: number): void {
    const o = this.owed;
    if (!o.yaw && !o.pitch) return;
    const rate = document.pointerLockElement === this.renderer.domElement ? 60 : this.mode === 'campaign' || this.mode === 'studio' ? 13 : 24;
    const k = Math.abs(o.yaw) + Math.abs(o.pitch) < 0.0004 ? 1 : 1 - Math.exp(-dt * rate);
    const yaw = o.yaw * k;
    const pitch = o.pitch * k;
    o.yaw -= yaw;
    o.pitch -= pitch;
    if (this.mode === 'campaign') {
      this.orbitYaw += yaw;
      this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + pitch, 0.32, 1.22);
    } else if (this.mode === 'studio') this.studioYaw += yaw;
    else if (this.mode === 'walk' || this.mode === 'battle') {
      this.battleCamYaw += yaw;
      this.battleCamPitch = THREE.MathUtils.clamp(this.battleCamPitch + pitch, this.mode === 'walk' ? -0.3 : -0.5, this.mode === 'walk' ? 0.8 : 0.85);
    } else o.yaw = o.pitch = 0;
  }

  private twist = 0;
  private fingerAngle(): number {
    const [a, b] = [...this.fingers.values()];
    return b ? Math.atan2(b.y - a.y, b.x - a.x) : 0;
  }
  private fingerSpread(): number {
    const [a, b] = [...this.fingers.values()];
    return b ? Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) : 0;
  }

  private handlePointerMove(e: PointerEvent): void {
    const finger = this.fingers.get(e.pointerId);
    if (finger) { finger.x = e.clientX; finger.y = e.clientY; }
    if (this.spread && this.fingers.size > 1 && this.mode !== 'battle' && this.mode !== 'walk') {
      if (!finger) return;
      const now = this.fingerSpread();
      const by = Math.log(this.spread / now);
      this.spread = now;
      const angle = this.fingerAngle();
      const turn = Math.atan2(Math.sin(angle - this.twist), Math.cos(angle - this.twist));
      this.twist = angle;
      const mid = this.fingerMiddle();
      if (this.mode === 'campaign') {
        this.turn(turn, 0);
        this.panMap(mid.x - this.pinchAt.x, mid.y - this.pinchAt.y);
      }
      this.pinchAt = mid;
      if (this.mode === 'campaign') this.orbitDist = Math.max(16, Math.min(110, this.orbitDist * Math.exp(by)));
      if (this.mode === 'studio') this.zoomStudio(by * 1.2);
      return;
    }
    const locked = this.mode === 'battle' && document.pointerLockElement === this.renderer.domElement;
    if (!locked && (!this.dragging || e.pointerId !== this.lookId)) return;
    // Browsers report one wild jump when the pointer is captured
    const jump = locked && !this.wasLocked;
    this.wasLocked = locked;
    if (jump) { this.lastPx = e.clientX; this.lastPy = e.clientY; return; }
    const cap = (v: number): number => Math.max(-160, Math.min(160, v));
    const dx = locked ? cap(e.movementX) : e.clientX - this.lastPx;
    const dy = locked ? cap(e.movementY) : e.clientY - this.lastPy;
    this.lastPx = e.clientX;
    this.lastPy = e.clientY;
    // How far from where it landed, not how much it trembled on the way
    this.dragDist = Math.max(this.dragDist, Math.hypot(e.clientX - this.downX, e.clientY - this.downY));
    if (this.mode === 'battle' && this.commanding) {
      const g = this.drag ? this.groundAt(e) : null;
      if (g && this.drag) { this.drag.bx = g.x; this.drag.bz = g.z; }
      return;
    }

    if (this.mode === 'studio') {
      this.turn(dx * 0.012, 0);
      this.studioSpin = false;
    } else if (this.mode === 'forge' && this.forgeWeaponGroup) {
      this.forgeWeaponGroup.rotation.y += dx * 0.014;
      this.forgeWeaponGroup.rotation.x += dy * 0.008;
    } else if (this.mode === 'dialogue') {
      this.dialogueSway = THREE.MathUtils.clamp(this.dialogueSway + dx * 0.004, -0.5, 0.5);
    } else if (this.mode === 'campaign') {
      if (this.dragDist >= this.slop(e)) this.turn(-dx * 0.006, dy * 0.005);
    } else if (this.mode === 'walk') {
      const k = 0.0055 * this.settings.lookSensitivity;
      this.turn(-dx * k, dy * k * 0.7);
    } else if (this.mode === 'battle') {
      this.input.addLookDelta(dx, dy);
      const k = (locked ? 0.0026 : 0.005) * this.settings.lookSensitivity;
      this.turn(-dx * k, dy * k * 0.8);
    }
  }

  /** A fingertip rolls as it lifts; a mouse does not. */
  private slop(e: PointerEvent): number { return e.pointerType === 'mouse' ? 6 : 14; }

  private handlePointerUp(e: PointerEvent, cancelled = false): void {
    const mineToo = this.fingers.delete(e.pointerId);
    const pinched = this.spread > 0;
    if (this.fingers.size < 2) this.spread = 0;
    if (pinched && this.fingers.size === 1 && this.mode !== 'battle' && this.mode !== 'walk') {
      // The finger left behind takes over from where it is, and no longer counts as a tap
      const [[id, at]] = [...this.fingers];
      this.lookId = id; this.lastPx = at.x; this.lastPy = at.y; this.dragging = true; this.dragDist = 999;
      return;
    }
    // Another thumb lifting (off the stick, say) does not end the turn
    if (this.dragging && e.pointerId !== this.lookId) return;
    if (!this.dragging && !mineToo && e.pointerType !== 'mouse') return;
    // A press that began on a button or panel is never a click on the world
    const wasClick = this.dragging && !cancelled && !pinched && this.dragDist < this.slop(e);
    this.dragging = false;
    if (this.mode === 'battle' && this.commanding) { if (this.drag) this.commitDrag(); return; }
    if (this.mode === 'battle') {
      if (e.button === 0) this.input.setMouseAttack(false);
      if (e.button === 2) this.input.setRightBlock(false);
      return;
    }
    if (this.mode === 'campaign' && wasClick && this.campaignGroundMesh) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);

      // Check settlement click first
      const settlementRoots = Array.from(this.campaignSettlementGroups.values());
      const sHits = this.raycaster.intersectObjects(settlementRoots, true);
      if (sHits.length > 0) {
        let obj: THREE.Object3D | null = sHits[0].object;
        while (obj && !obj.userData.settlementId) obj = obj.parent;
        if (obj?.userData.settlementId) {
          audio.playClick();
          this.onCampaignSettlementClick?.(obj.userData.settlementId);
          return;
        }
      }

      // Check party pawn click
      const partyRoots = Array.from(this.campaignPartyMeshes.values(), (p) => p.root).filter((g) => g.visible);
      const pHits = this.raycaster.intersectObjects(partyRoots, true);
      if (pHits.length > 0) {
        let obj: THREE.Object3D | null = pHits[0].object;
        while (obj && !obj.userData.partyId) obj = obj.parent;
        if (obj?.userData.partyId) {
          audio.playClick();
          this.onCampaignPartyEngage?.(obj.userData.partyId);
          return;
        }
      }

      // Otherwise click-to-move on terrain or sea
      const gHits = this.raycaster.intersectObject(this.campaignGroundMesh);
      if (gHits.length > 0) {
        const pt = gHits[0].point;
        const clampedX = Math.max(-WORLD_HALF_SIZE + 8, Math.min(WORLD_HALF_SIZE - 8, pt.x));
        const clampedZ = Math.max(-WORLD_HALF_SIZE + 8, Math.min(WORLD_HALF_SIZE - 8, pt.z));
        this.mapFree = false;
        const onWater = getCampaignBiome(clampedX, clampedZ) === 'sea';
        audio.playClick();
        this.onCampaignMoveTarget?.(clampedX, clampedZ, onWater);
      }
    }
  }

  private handleWheel(e: WheelEvent): void {
    if (this.mode === 'studio') this.zoomStudio(e.deltaY * 0.0011);
    if (this.mode === 'battle') this.input.triggerCycleWeapon(e.deltaY > 0 ? 1 : -1);
    if (this.mode === 'campaign') {
      this.orbitDist = Math.max(16, Math.min(110, this.orbitDist + e.deltaY * 0.035));
    }
  }

  // ==================== MAIN TICK LOOP ====================
  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (IS_SOFTWARE_GL) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush?.();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(() => this.tick(), 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.disposed || this.contextLost) {
      this.scheduleNextTick();
      return;
    }
    const now = performance.now();
    if (this.pacer.early(now - this.lastTime)) { this.scheduleNextTick(); return; }
    // Resizing wipes the canvas, so it is done just before the next picture and never after one
    if (this.paceDue) { this.paceDue = false; this.applyPace(); }
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(rawDt, 0.05);
    this.elapsed += dt;

    this.fpsAccum += rawDt;
    this.fpsFrames += 1;
    if (this.fpsAccum >= 0.45) {
      this.liveFps = this.fpsFrames / Math.max(0.01, this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    const inp = this.input.consume();
    this.payTurn(dt);
    let visualDt = dt;

    if (this.mode === 'menu') {
      const ang = this.elapsed * 0.14;
      const x = Math.sin(ang) * 9.5 + 1.5;
      const z = Math.cos(ang) * 9.5 + 2.5;
      this.camera.position.set(x, Math.max(3.8 + Math.sin(ang * 0.7) * 0.5, menuGround(x, z) + 1.2), z);
      this.camera.lookAt(0.5, 2.2, -3.5);
    } else if (this.mode === 'studio' && this.studioHeroGroup) {
      if (!this.dragging && this.studioSpin) this.studioYaw += dt * 0.32;
      this.studioHeroGroup.rotation.y = this.studioYaw;
      this.tickStudioCamera(dt);
    } else if (this.mode === 'dialogue') {
      this.tickDialogue(dt);
    } else if (this.mode === 'walk') {
      this.tickWalk(dt, inp);
    } else if (this.mode === 'forge') {
      if (this.forgeWeaponGroup && !this.dragging) {
        this.forgeWeaponGroup.rotation.y += dt * 0.28;
        this.forgeWeaponGroup.position.y = 0.2 + Math.sin(this.elapsed * 1.4) * 0.08;
      }
      if (this.forgeEmberLight) {
        const flicker = Math.sin(this.elapsed * 7.5) * 4.5 + Math.cos(this.elapsed * 13) * 2.2;
        this.forgeEmberLight.intensity = 24 + flicker;
        this.kit.ember.emissiveIntensity = 5 + flicker * 0.18;
      }
    } else if (this.mode === 'campaign' && this.campaignState) {
      this.tickCampaignCamera(dt, inp.moveX, inp.moveZ);
      this.markerTimer -= dt;
      if (this.markerTimer <= 0) { this.markerTimer = 0.05; this.emitMarkers(); }
    } else if (this.mode === 'battle') {
      this.timeScale = THREE.MathUtils.damp(this.timeScale, this.paused ? 0 : this.slowMo || (this.commanding && !this.deploying) ? 0.15 : this.fast ? 3 : 1, this.paused ? 30 : 9, dt);
      if (this.paused) this.timeScale = 0;
      visualDt = this.hitstopTimer > 0 ? 0 : dt * this.timeScale;
      if (this.hitstopTimer > 0) this.hitstopTimer -= dt;
      if (this.battleRunning) this.tickBattle(visualDt, dt, inp);
      else this.tickAftermath(visualDt);
      this.drawFootprints();
    }

    this.tickActors(dt);
    this.renderFrame(dt, visualDt);
    if (this.mode === 'battle') { this.tickBadges(dt); if (this.battleRunning && !this.paused) this.tickSounds(dt); }
    else if (this.mode !== 'campaign') { const e = this.camera.matrixWorld.elements; audio.listen(this.camera.position.x, this.camera.position.z, e[0], e[2]); }
    if (!IS_SOFTWARE_GL && this.pacer.note(rawDt * 1000, performance.now() - now, now)) this.paceDue = true;
    this.scheduleNextTick();
  }

  /** Characters outside battle, including map pawns gliding towards their simulated position. */
  private tickActors(dt: number): void {
    this.actors.forEach((a) => {
      const root = a.rig.root;
      a.motion.distance = this.camera.position.distanceTo(root.position) / root.scale.x;
      if (a.goal) {
        const px = root.position.x;
        const pz = root.position.z;
        if (root.position.distanceTo(a.goal) > 12) root.position.copy(a.goal);
        const k = 1 - Math.exp(-dt * 7);
        root.position.lerp(a.goal, k);
        const dx = root.position.x - px;
        const dz = root.position.z - pz;
        const speed = Math.hypot(dx, dz) / Math.max(dt, 0.001) / root.scale.x;
        a.motion.speed = THREE.MathUtils.damp(a.motion.speed, speed, 6, dt);
        a.motion.yawRate = 0;
        if (speed > 0.25) {
          const want = Math.atan2(dx, dz);
          const delta = Math.atan2(Math.sin(want - root.rotation.y), Math.cos(want - root.rotation.y));
          root.rotation.y += delta * (1 - Math.exp(-dt * 6));
          a.motion.yawRate = delta * 2;
        }
      }
      a.rig.update(dt, a.motion);
    });
  }

  private renderFrame(dt: number, visualDt: number): void {
    const cam = this.camera;
    cam.updateMatrixWorld();
    const sunK = Math.min(1.1, this.lighting.sunIntensity / 3.5);
    this.wind = THREE.MathUtils.damp(this.wind, this.settings.windStrength * (0.85 + 0.25 * Math.sin(this.elapsed * 0.21)), 2, dt);
    worldUniforms.uTime.value = this.elapsed;
    worldUniforms.uWind.value = this.wind;
    worldUniforms.uSunView.value.copy(this.lighting.sunDir).transformDirection(cam.matrixWorldInverse);
    worldUniforms.uSunTint.value.copy(this.lighting.sunColor).multiplyScalar(sunK);

    const player = this.mode === 'battle' ? this.battleUnits.find((u) => u.id === this.playerUnitId) : undefined;
    const focus = player ? _v1.set(player.x, player.y, player.z) : this.mode === 'campaign' ? _v1.copy(this.campaignCamFocus) : this.walk ? _v1.set(this.walk.x, 0, this.walk.z) : _v1.set(0, 0, 0);
    this.lighting.update(this.elapsed, focus);
    if (this.grass) {
      const eye = this.battleCamMode === 'overhead' && this.mode === 'battle' ? focus : _v2.copy(cam.position);
      this.grass.update(visualDt, cam, eye, this.collectBenders(player));
    }
    this.flames.forEach((f) => { f.light.intensity = f.base * (0.86 + 0.1 * Math.sin(this.elapsed * 9 + f.seed) + 0.07 * Math.sin(this.elapsed * 17 + f.seed * 2)); });
    this.updateBlobs();

    const h = this.renderer.getDrawingBufferSize(_size).y;
    this.particles.update(visualDt, h, cam.fov);
    if (this.motes) (this.motes.material as THREE.ShaderMaterial).uniforms.uScale.value = h / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)));

    // On phones the sun shadow is redrawn every few frames; the light only moves in whole steps anyway
    const lazy = this.spec.shadowEvery > 1;
    this.renderer.shadowMap.autoUpdate = !lazy;
    // Nothing on the map moves fast enough to need more than a dozen a second
    const every = this.spec.shadowEvery + (this.mode === 'campaign' ? 2 : 0);
    if (lazy && (this.shadowTick++ % every === 0 || this.sceneFrame < 3)) this.renderer.shadowMap.needsUpdate = true;
    this.sceneFrame++;

    if (this.post) {
      this.post.render(
        this.scene,
        cam,
        this.lighting.mood,
        { dir: this.lighting.sunDir, color: this.lighting.sunColor, outdoor: this.outdoor },
        { bloom: this.settings.bloom, volumetric: this.settings.volumetricLight, grading: this.settings.colorGrading, tone: this.settings.toneCurve },
        this.elapsed
      );
    } else {
      this.renderer.render(this.scene, cam);
    }
    this.drawCalls = this.renderer.info.render.calls;
    if (this.water) {
      const hidden: THREE.Object3D[] = [];
      if (this.grass) hidden.push(this.grass.group);
      if (this.motes) hidden.push(this.motes);
      this.water.renderReflection(this.renderer, this.scene, cam, hidden);
    }
  }

  /** The player first, then the nearest horses, then the nearest boots. */
  private collectBenders(player: BattleUnit | undefined): GrassBender[] {
    const list = this.benders;
    list.length = 0;
    this.actors.forEach((a, i) => this.bend(i + 1, a.rig.root.position.x, a.rig.root.position.z, a.rig.mounted, i));
    if (this.mode !== 'battle') return list;
    for (const u of this.battleUnits) if (u.alive) this.bend(u.id, u.x, u.z, !!u.rig?.mounted, u === player ? -1 : undefined);
    this.strays.forEach((s, i) => this.bend(-1 - i, s.horse.root.position.x, s.horse.root.position.z, true));
    return list;
  }
  /** Keeps the few nearest feet in order, on records that live as long as the engine. */
  private readonly swept: { t: BattleUnit; d: number; y: number; edge: boolean }[] = [];
  private readonly benders: (GrassBender & { d: number })[] = [];
  private readonly benderStore = Array.from({ length: MAX_BENDERS }, () => ({ id: 0, x: 0, z: 0, radius: 0.5, d: 0 }));
  private bend(id: number, x: number, z: number, horse: boolean, first?: number): void {
    const far = Math.hypot(x - this.camera.position.x, z - this.camera.position.z);
    if (first === undefined && far >= this.spec.grassRadius * 1.5) return;
    const d = first ?? (horse ? far * 0.5 : far);
    const list = this.benders;
    const full = list.length === MAX_BENDERS;
    if (full && d >= list[MAX_BENDERS - 1].d) return;
    const b = full ? list.pop()! : this.benderStore.find((o) => !list.includes(o))!;
    b.id = id; b.x = x; b.z = z; b.radius = horse ? 1.15 : 0.5; b.d = d;
    let i = list.length;
    list.push(b);
    while (i > 0 && list[i - 1].d > d) { list[i] = list[i - 1]; i--; }
    list[i] = b;
  }

  /** Soft contact shadows, only where the renderer cannot afford real ones. */
  private updateBlobs(): void {
    if (!this.blobs) return;
    let n = 0;
    const put = (root: THREE.Object3D, mounted: boolean): void => { if (root.visible) shade(root.position.x, root.position.y, root.position.z, root.rotation.y, (mounted ? 1.7 : 1.35) * root.scale.x, (mounted ? 3.2 : 1.35) * root.scale.x, false); };
    // Laid along the ground underneath, so it neither cuts into a slope nor hangs over it
    const shade = (x: number, y: number, z: number, yaw: number, wide: number, long: number, near: boolean): void => {
      if (n >= 512) return;
      _e1.set(near ? -this.slopeAt(x, z, yaw) : 0, yaw, near ? this.slopeAt(x, z, yaw + Math.PI / 2) : 0);
      _m1.compose(_v2.set(x, y + 0.03, z), _q1.setFromEuler(_e1), _v1.set(wide, 1, long));
      this.blobs!.setMatrixAt(n++, _m1);
    };
    this.actors.forEach((a) => put(a.rig.root, a.rig.mounted));
    this.battleUnits.forEach((u) => {
      if (!u.alive || u.motion.distance > 70) return;
      shade(u.x, u.y, u.z, u.yaw, u.mounted ? 1.5 : 1.15, u.mounted ? 3 : 1.15, u.lift < 0.1 && u.motion.distance < 34);
    });
    this.fallen.list.forEach((f) => { const k = fallenShade(f); if (k > 0) shade(f.x, f.groundY, f.z, f.body.yaw, 1.25 * k, 2.1 * k, true); });
    this.strays.forEach((h) => put(h.horse.root, true));
    this.blobs.count = n;
    this.blobs.instanceMatrix.needsUpdate = true;
  }

  private stockTick = 0;
  /** Set while the player looks elsewhere than at the own party; a new order brings the view back. */
  private mapFree = false;
  private readonly mapEye = { y: NaN };
  /** Two fingers drag the land along with them. */
  private panMap(dx: number, dy: number): void {
    const k = (this.orbitDist * 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / Math.max(200, this.renderer.domElement.clientHeight);
    const away = (dy * k) / Math.max(0.45, Math.sin(this.orbitPitch));
    const { orbitYaw: a, campaignCamFocus: f } = this;
    f.x += -Math.cos(a) * dx * k - Math.sin(a) * away;
    f.z += Math.sin(a) * dx * k - Math.cos(a) * away;
    if (Math.abs(dx) + Math.abs(dy) > 0.5) this.mapFree = true;
  }
  private tickCampaignCamera(dt: number, mx: number, mz: number): void {
    const f = this.campaignCamFocus;
    const sin = Math.sin(this.orbitYaw);
    const cos = Math.cos(this.orbitYaw);
    if (Math.abs(mx) > 0.05 || Math.abs(mz) > 0.05) {
      const go = this.orbitDist * 0.85 * dt;
      f.x += (-sin * mz + cos * mx) * go;
      f.z += (-cos * mz - sin * mx) * go;
      this.mapFree = true;
    } else if (this.campaignState && !this.mapFree) {
      // Follows the figure as drawn, which glides, and not the map position, which moves in steps
      const s = this.campaignState;
      const at = s.partyOnShip ? this.campaignPlayerShip?.position : this.campaignPlayerPawn?.rig.root.position;
      f.x = THREE.MathUtils.damp(f.x, at?.x ?? s.partyX, 5, dt);
      f.z = THREE.MathUtils.damp(f.z, at?.z ?? s.partyZ, 5, dt);
    }

    const edge = WORLD_HALF_SIZE - 10;
    f.x = THREE.MathUtils.clamp(f.x, -edge, edge);
    f.z = THREE.MathUtils.clamp(f.z, -edge, edge);
    const horiz = Math.cos(this.orbitPitch) * this.orbitDist;
    const vert = Math.sin(this.orbitPitch) * this.orbitDist;
    const x = f.x + sin * horiz;
    const z = f.z + cos * horiz;
    // Rises ahead of a hill and sinks slowly behind it, instead of riding every bump
    const e = this.mapEye;
    const floor = Math.max(getCampaignHeight(x, z), getCampaignHeight(x + sin * 3, z + cos * 3), getCampaignHeight(x - sin * 3, z - cos * 3)) + 1.8;
    const want = Math.max(vert + 2, floor);
    e.y = Number.isNaN(e.y) || Math.abs(e.y - want) > 60 ? want : THREE.MathUtils.damp(e.y, want, want > e.y ? 14 : 8, dt);
    this.camera.position.set(x, Math.max(e.y, getCampaignHeight(x, z) + 0.8), z);
    this.camera.lookAt(f.x, 0.8, f.z);

    if (this.elapsed - this.stockTick > 0.18) { this.stockTick = this.elapsed; this.stockTowns(1); }
    this.campaignSettlementGroups.forEach((grp) => {
      const fl = grp.getObjectByName('floatingBanner');
      if (fl) fl.rotation.y = this.orbitYaw + Math.sin(this.elapsed * 2 + grp.position.x) * 0.08;
      for (let i = 0; i < 2; i++) {
        const boat = grp.getObjectByName(`mooredBoat_${i}`);
        if (boat) boat.rotation.z = Math.sin(this.elapsed * 1.5 + i * 2) * 0.05;
      }
    });
    if (this.campaignPlayerShip) this.campaignPlayerShip.rotation.z = Math.sin(this.elapsed * 1.3) * 0.04;
  }

  // ==================== BATTLE SIMULATION ====================
  private playerUnit(): BattleUnit | undefined { return this.battleUnits.find((u) => u.id === this.playerUnitId); }
  /** Summed worth of everyone still in the fight; counted at most three times a second. */
  private powerOf(side: Side): number {
    const p = this.power;
    if (p.at < 0 || this.elapsed - p.at > 0.3) {
      p.at = this.elapsed;
      p.ally = this.waves.power('ally');
      p.enemy = this.waves.power('enemy');
      this.battleUnits.forEach((u) => { if (u.alive && !u.fleeing) p[u.side] += u.power * (0.4 + 0.6 * (u.hp / u.maxHp)); });
    }
    return p[side];
  }
  private weaponOf(u: BattleUnit): WeaponProfile { return u.alt ?? u.profile.weapons[u.weapon] ?? u.profile.weapons[0]; }
  private weaponName(u: BattleUnit, w: WeaponProfile): string {
    if (w.itemId) return this.battleStart?.find(w.itemId)?.customHeirloom ? this.battleStart.find(w.itemId)!.name : `@item.${w.itemId}`;
    if (u.def && u.weapon === 0) return `@tweapon.${u.def.id}`;
    return u.def ? '@hud.sidearm' : '@hud.fists';
  }

  private tickBattle(simDt: number, realDt: number, inp: ReturnType<InputManager['consume']>): void {
    this.frameNo++;
    if (this.deploying) { this.tickDeploy(realDt, inp); return; }
    this.battleTime += simDt;
    if (inp.justCycleCamera) this.cycleBattleCamera();
    if (inp.justSquad) this.selectSquad(inp.justSquad, inp.addSquad);
    if (inp.justNames) this.toggleNames();
    if (inp.justOrder) this.issueOrder(inp.justOrder);
    if (inp.justFormation) this.issueFormation(inp.justFormation);
    if (inp.justToggleFire) this.setHoldFire();
    if (inp.justDismountOrder) this.toggleDismount();
    if (inp.justMenu) this.onBattleMenu?.(inp.justMenu, null);
    if (inp.justPick !== null) this.onBattleMenu?.(null, inp.justPick);

    if (this.battleSetup?.type === 'naval') this.tickNaval(simDt, inp.moveX);
    if (this.walls) { this.tickGate(simDt); this.tickEngines(); }

    this.battleUnits.forEach((u) => {
      u.stunTimer = Math.max(0, u.stunTimer - simDt);
      u.attackCooldown = Math.max(0, u.attackCooldown - simDt);
      u.guardTimer = Math.max(0, u.guardTimer - simDt);
      u.crowd = 0;
      if (u.pending && u.alive) {
        u.pending.t -= simDt;
        if (u.pending.t <= 0) {
          const { release } = u.pending;
          u.pending = null;
          u.telegraph = null;
          release();
        }
      }
    });
    this.battleUnits.forEach((u) => { if (u.alive && u.target?.alive && Math.hypot(u.target.x - u.x, u.target.z - u.z) < 4) u.target.crowd++; });
    this.fillGrids();

    this.battleUnits.forEach((u) => { if (u.sweep) this.tickSweep(u, simDt); });

    const player = this.playerUnit();
    if (player?.alive && player.isPlayer) this.tickPlayer(player, simDt, realDt, inp);

    const { ally: allies, enemy: enemies } = this.muster();
    this.tickCommand(simDt, allies, enemies, player);
    this.placeSquads('ally', allies);
    this.placeSquads('enemy', enemies);
    // Men near the player decide every frame; far ones about ten times a second, and only walk in between
    const stride = Math.max(1, Math.min(6, Math.round(0.1 / Math.max(0.008, simDt))));
    this.battleUnits.forEach((u) => {
      if (!u.alive || u.isPlayer) return;
      if (stride > 1 && !u.pending && !u.sweep && (u.id + this.frameNo) % stride && player && Math.hypot(u.x - player.x, u.z - player.z) > 32) { this.advance(u, simDt); return; }
      const far = stride > 1 && !!player && Math.hypot(u.x - player.x, u.z - player.z) > 32;
      this.tickTroop(u, far ? simDt * stride : simDt, simDt);
    });
    this.fillGrids();
    this.separate(simDt);
    this.poseAll(simDt);
    this.tickFallen(simDt);
    this.tickProjectiles(simDt);
    this.reinforce('ally', allies.length);
    this.reinforce('enemy', enemies.length);
    this.passCommand(allies);
    this.checkEnd();

    this.updateBattleCamera(realDt, this.playerUnit());
    this.snapshotTimer += realDt;
    if (this.snapshotTimer >= 0.12) {
      this.snapshotTimer = 0;
      this.emitBattleSnapshot();
    }
  }

  /** Living men by side, in lists that are refilled rather than remade. */
  private muster(): Record<Side, BattleUnit[]> {
    this.sides.ally.length = this.sides.enemy.length = 0;
    for (const u of this.battleUnits) if (u.alive) this.sides[u.side].push(u);
    return this.sides;
  }
  private fillGrids(): void {
    const live = this.muster();
    this.grids.ally.rebuild(live.ally);
    this.grids.enemy.rebuild(live.enemy);
  }

  private poseAll(dt: number, winner: Side | null = null): void {
    this.pickRigs(dt || 0.016);
    this.crowd?.begin();
    _m1.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(_m1);
    this.battleUnits.forEach((u) => this.poseUnit(u, dt, !!winner && u.side === winner));
    this.poseFallen(dt);
    this.crowd?.commit();
  }
  private drawMan(m: CrowdMan, side: Side): void {
    _ball.center.set(m.x, m.y + 1.1, m.z);
    // A little slack keeps the shadows of men just out of view
    if (!this.frustum.intersectsSphere(_ball)) return;
    const c = this.camera.position;
    this.crowd!.add(m, liveryOf(m.def, side === 'ally' ? this.allyCloth : this.enemyCloth, side === 'ally' ? this.allyTrim : undefined), Math.hypot(m.x - c.x, m.y - c.y, m.z - c.z));
  }

  /** The next phase of the battle: a horn, a banner, and fresh men on the road they came by. */
  private reinforce(side: Side, alive: number): void {
    let actors = 0;
    if (this.waves.waiting(side)) this.battleUnits.forEach((u) => { if (u.alive && u.side === side) actors += u.mounted ? 2 : 1; });
    const men = this.waves.next(side, alive, actors);
    if (!men) return;
    this.spawnWave(side, men);
    this.power.at = -1;
    // Fresh banners on the ridge put heart into everyone who sees them
    this.heart[side] = Math.min(16, this.heart[side] + 7);
    const was = this.wave && this.wave.until > this.elapsed && this.wave.phase === this.waves.phase ? this.wave : null;
    this.wave = { phase: this.waves.phase, ally: (was?.ally ?? 0) + (side === 'ally' ? men.length : 0), enemy: (was?.enemy ?? 0) + (side === 'enemy' ? men.length : 0), until: this.elapsed + 5 };
    audio.playHorn(side === 'ally' ? 'charge' : 'far');
    this.shout(side, 0.7);
    this.pushTelemetry(side === 'ally' ? 'tel.reinforce' : 'tel.foeWave', { n: men.length }, side === 'ally' ? 'positive' : 'negative');
  }

  // ---- Order of Battle ----
  private tickDeploy(dt: number, inp: ReturnType<InputManager['consume']>): void {
    if (inp.justSquad) this.selectSquad(inp.justSquad, inp.addSquad);
    if (inp.justFormation) this.issueFormation(inp.justFormation);
    const player = this.playerUnit();
    this.placeSquads('ally', this.battleUnits.filter((u) => u.side === 'ally' && u.alive));
    this.battleUnits.forEach((u) => {
      if (u.isPlayer || u.side !== 'ally') return;
      const dx = u.slotX - u.x;
      const dz = u.slotZ - u.z;
      const d = Math.hypot(dx, dz);
      const v = Math.min(14, d * 5);
      u.vx = d > 0.05 ? (dx / d) * v : 0;
      u.vz = d > 0.05 ? (dz / d) * v : 0;
      u.x += u.vx * dt;
      u.z += u.vz * dt;
      const want = d > 0.6 ? Math.atan2(dx, dz) : u.slotYaw;
      u.yaw += Math.atan2(Math.sin(want - u.yaw), Math.cos(want - u.yaw)) * (1 - Math.exp(-dt * 9));
    });
    if (player && !this.atop) { const s = this.squads.ally.infantry; player.x = THREE.MathUtils.damp(player.x, s.x, 4, dt); player.z = THREE.MathUtils.damp(player.z, s.z + this.home.ally * 7, 4, dt); }
    this.poseAll(dt);
    this.updateDeployCamera(dt);
    this.snapshotTimer += dt;
    if (this.snapshotTimer >= 0.12) { this.snapshotTimer = 0; this.emitBattleSnapshot(); }
  }
  private updateDeployCamera(dt: number): void {
    const h = this.home.ally;
    const mid = this.squads.ally.infantry.z;
    const cam = this.camera;
    const far = Math.min(1.5, Math.max(1, 1.5 / cam.aspect + 0.15));
    const k = this.frameNo < 3 ? 1 : 1 - Math.exp(-dt * 3);
    cam.position.lerp(_v1.set(0, 40 * far + this.half * 0.1, mid * 0.85 + h * (36 * far)), k);
    if (Math.abs(cam.fov - 50) > 0.1) { cam.fov = 50; cam.updateProjectionMatrix(); }
    cam.lookAt(0, 0, mid * 0.85 + h * 5 * far);
  }
  /** Moves every man of one kind into another division. */
  public assignDivision(troopId: string, squad: Squad): void {
    if (!this.deploying) return;
    this.divisions.set(troopId, squad);
    this.battleUnits.forEach((u) => { if (u.side === 'ally' && u.def?.id === troopId && !u.isPlayer) u.squad = squad; });
    this.seats.ally = {};
    this.drillAll();
    this.emitBattleSnapshot();
  }
  /** Puts a companion at the head of a division; what they know steadies everyone in it. */
  public assignCaptain(squad: Squad, id: string | null): void {
    if (!this.deploying) return;
    SQUADS.forEach((q) => { if (id && this.captains[q] === id) delete this.captains[q]; });
    if (id) this.captains[squad] = id;
    else delete this.captains[squad];
    this.battleUnits.forEach((u) => { if (id && u.captain === id) u.squad = squad; });
    this.seats.ally = {};
    this.drillAll();
    audio.playClick();
    this.emitBattleSnapshot();
  }
  private drillAll(): void {
    this.battleUnits.forEach((u) => {
      if (u.side !== 'ally' || !u.def || u.captain || !u.own) return;
      const p = this.profileFor({ def: u.def, own: true }, 'ally');
      u.profile = p; u.hp = u.maxHp = p.hp; u.shieldHp = u.shieldMaxHp = p.shieldHp;
    });
  }
  public beginBattle(): void {
    if (!this.deploying) return;
    this.deploying = false;
    this.setCommanding(false);
    this.camFrom.p.copy(this.camera.position);
    this.camFrom.q.copy(this.camera.quaternion);
    this.camBlend = 0;
    this.battleUnits.forEach((u) => { u.vx = u.vz = 0; });
    audio.playHorn('charge');
    this.shout('ally', 1);
    this.shout('enemy', 0.8, 1.6);
    this.pushTelemetry('tel.begin', undefined, 'gold');
    this.emitBattleSnapshot();
  }

  /** When the hero falls the nearest of their men steps up, fully under the player's hand. */
  private passCommand(allies: BattleUnit[]): void {
    const p = this.playerUnit();
    if (p?.alive) return;
    const next = allies.filter((u) => u.alive && !u.fleeing).sort((a, b) => Number(b.own) - Number(a.own) || b.power - a.power)[0];
    if (!next || next.isPlayer) return;
    this.takeOver(next);
  }
  private takeOver(next: BattleUnit): void {
    this.serving = null;
    this.sheathed = false;
    this.lockId = null;
    this.atop = this.onWalk(next);
    next.isPlayer = true;
    this.raise(next);
    next.pending = null;
    next.telegraph = null;
    this.playerUnitId = next.id;
    this.battleCamYaw = next.yaw;
    this.pushTelemetry('tel.takeover', { name: next.name }, 'gold');
  }

  private checkEnd(): void {
    const left = (side: Side): number => this.battleUnits.reduce((v, u) => v + (u.side === side && u.alive ? 1 : 0), 0) + this.waves.waiting(side);
    if (left('enemy') === 0) this.endBattle('victory');
    else if (left('ally') === 0) this.endBattle('defeat');
  }

  /** Morale, the phase of the fight, and the enemy commander's standing orders. */
  private tickCommand(dt: number, allies: BattleUnit[], enemies: BattleUnit[], player: BattleUnit | undefined): void {
    this.commandTimer -= dt;
    if (this.commandTimer > 0 || !this.battleSetup || !this.battleStart) return;
    this.commandTimer = 0.4;
    const setup = this.battleSetup;
    const pa = this.powerOf('ally');
    const pe = this.powerOf('enemy');
    const share = pa / Math.max(1, pa + pe);
    const lost = (side: Side): number => {
      const now = side === 'ally' ? allies.filter((u) => !u.fleeing).length + this.waves.waiting('ally') : enemies.filter((u) => !u.fleeing).length + this.waves.waiting('enemy');
      return 1 - now / Math.max(1, this.startCount[side]);
    };
    const la = lost('ally');
    const le = lost('enemy');
    const start = this.battleStart.morale * (1 + this.battleStart.perk('battle_morale'));
    this.heart.ally *= 0.985;
    this.heart.enemy *= 0.985;
    // Men behind a standing wall hold where men in the open would run
    const nerve = (side: Side): number => (this.walls && this.stormer !== side ? (this.siegeGateHp > 0 ? 24 : this.innerHp > 0 ? 12 : 0) : 0) + (side === 'ally' ? this.battleStart!.perk('ban_nerve') * 100 : 0) + this.heart[side];
    this.morale = { ally: Math.min(100, hostMorale(38 + start * 0.45, la, le, share) + nerve('ally')), enemy: Math.min(100, hostMorale(62, le, la, 1 - share) + nerve('enemy')) };
    if (setup.type === 'field' || this.walls) {
      (['ally', 'enemy'] as const).forEach((side) => {
        if (this.broken[side] || this.morale[side] > ROUT_AT || this.startCount[side] < 3) return;
        this.broken[side] = true;
        this.waves.close(side);
        this.power.at = -1;
        this.battleUnits.forEach((u) => { if (u.side === side && u.alive && !u.isPlayer) { u.fleeing = true; u.pending = null; } });
        this.pushTelemetry(side === 'ally' ? 'tel.selfRout' : 'tel.rout', undefined, side === 'ally' ? 'negative' : 'gold');
      });
    }

    let gap = Infinity;
    // A sample of the line is enough to know how far apart the hosts stand
    const few = allies.length < enemies.length ? allies : enemies;
    const other = this.grids[few === allies ? 'enemy' : 'ally'];
    for (let i = 0; i < few.length; i += Math.max(1, Math.ceil(few.length / 40))) {
      const a = few[i];
      const e = other.best(a.x, a.z, this.half * 2.9, 0, (f) => Math.hypot(f.x - a.x, f.z - a.z));
      if (e) gap = Math.min(gap, Math.hypot(e.x - a.x, e.z - a.z));
    }
    const quiet = this.battleTime - this.lastContact;
    this.phase = this.lastContact === 0 && gap > 12 ? 'setup' : (share > 0.74 || share < 0.27) && this.lastContact > 0 ? 'dominance' : quiet > 9 ? 'standoff' : 'clash';

    if (this.delegated.size && (setup.type === 'field' || this.walls)) {
      const mine = {
        gap, foePower: pe, myPower: pa, foeCount: enemies.length, myCount: allies.length,
        foeArchers: enemies.filter((u) => u.profile.weapons[0].ranged).length, myArchers: allies.filter((u) => u.profile.weapons[0].ranged).length, myShields: allies.filter((u) => u.shieldHp > 0).length,
      };
      this.delegated.forEach((q) => { const plan = commanderPlan(q, mine, 'veteran', this.walls && this.stormer === 'enemy' && this.siegeGateHp > 0); Object.assign(this.squads.ally[q], { order: plan.order, formation: plan.formation, width: undefined }); });
    }

    // A man in sight of a drawn enemy does not stand and wait to be told
    if (setup.type === 'arena' || setup.type === 'naval' || setup.stage === 'keep') {
      SQUADS.forEach((q) => { this.squads.enemy[q].order = 'charge'; });
      return;
    }
    const view = {
      gap, foePower: pa, myPower: pe, foeCount: allies.length, myCount: enemies.length,
      foeArchers: allies.filter((u) => u.profile.weapons[0].ranged).length, myArchers: enemies.filter((u) => u.profile.weapons[0].ranged).length, myShields: enemies.filter((u) => u.shieldHp > 0).length,
    };
    const manned = this.walls && this.stormer === 'ally';
    const holdWalls = manned && this.siegeGateHp > 0 && !allies.some((u) => u.z < WALL_Z - 1);
    if (this.walls && !manned) { SQUADS.forEach((q) => { Object.assign(this.squads.enemy[q], { order: q === 'archers' && gap > 7 ? 'advance' : 'charge', formation: 'line' }); }); return; }
    // The gate is down: the defenders pack the breach shoulder to shoulder and let the attackers come to them
    const plug = manned && this.siegeGateHp <= 0 && gap > 3.5 && enemies.length > 5;
    if (plug) {
      Object.assign(this.squads.enemy.infantry, { order: 'stop', formation: 'shield_wall', x: 0, z: WALL_Z - 5, yaw: 0, width: 7 });
      return;
    }
    SQUADS.forEach((q) => {
      const plan = commanderPlan(q, view, this.battleStart!.rules.combatAI, holdWalls);
      const s = this.squads.enemy[q];
      if (holdWalls) { s.order = 'stop'; s.formation = q === 'archers' ? 'line' : plan.formation; return; }
      if (manned && q === 'archers' && this.innerHp > 0 && enemies.length > 12) return;
      s.order = this.waves.waiting('enemy') + enemies.length < 7 ? 'charge' : plan.order;
      s.formation = plan.formation;
      this.flanking = plan.flank || this.flanking;
      if (player) s.yaw = Math.atan2(player.x - s.x, player.z - s.z);
    });
  }

  /** Moves each formation's anchor by its order and gives every man his place in it. */
  private placeSquads(side: Side, units: BattleUnit[]): void {
    const player = this.playerUnit();
    const by: Record<Squad, BattleUnit[]> = { infantry: [], archers: [], cavalry: [], horse_archers: [], skirmishers: [], guard: [], left: [], right: [] };
    units.forEach((u) => { if (!u.isPlayer) by[u.squad].push(u); });
    let foe: { x: number; z: number } | null | undefined;
    let ring = 0;
    const middle = (list: BattleUnit[]): { x: number; z: number } => { let x = 0; let z = 0; for (const u of list) { x += u.x; z += u.z; } return { x: x / list.length, z: z / list.length }; };
    SQUADS.forEach((q) => {
      const s = this.squads[side][q];
      const men = by[q];
      if (!men.length) return;
      if (side === 'ally' && s.order === 'follow' && player) {
        const at = slotAt({ x: player.x, z: player.z, yaw: this.battleCamYaw }, { side: q === 'cavalry' ? 8 : q === 'horse_archers' ? -8 : 0, ahead: q === 'archers' ? -8 : q === 'skirmishers' ? -6 : -4 });
        s.x = at.x; s.z = at.z; s.yaw = this.battleCamYaw;
      }
      let guarding = -1;
      if (side === 'ally' && s.order === 'guard' && player) {
        s.x = player.x; s.z = player.z; s.yaw = this.battleCamYaw;
        guarding = ring++;
      }
      if (s.mark && !s.mark.alive) {
        // He is down: on to whoever stands nearest to where he fell, and once that division is spent every man fights as he likes
        const { x, z } = s.mark;
        s.mark = this.grids[side === 'ally' ? 'enemy' : 'ally'].best(x, z, 16, 0, (f) => (f.alive ? Math.hypot(f.x - x, f.z - z) : Infinity));
        if (s.mark && Math.hypot(s.mark.x - x, s.mark.z - z) > 14) s.mark = null;
        if (!s.mark && s.order === 'focus') s.order = 'charge';
      }
      if (s.order === 'advance' || s.order === 'fallback' || s.order === 'flank') {
        if (foe === undefined) { const f = this.battleUnits.filter((u) => u.alive && u.side !== side); foe = f.length ? middle(f) : null; }
        if (foe && s.order === 'flank') {
          const c = middle(men);
          // The enemy faces us: his flank lies square to the line between the hosts
          const to = flankStep(c, foe, this.home[side] > 0 ? Math.PI : 0, (s.wing ?? 1), this.half);
          s.x = to.x; s.z = to.z;
          s.yaw = Math.atan2(to.x - c.x, to.z - c.z);
          if (to.ready || men.some((u) => u.target?.alive && Math.hypot(u.target.x - u.x, u.target.z - u.z) < 5)) { s.order = 'charge'; s.mark = null; }
        } else if (foe) {
          const c = middle(men);
          const d = Math.max(1, Math.hypot(foe.x - c.x, foe.z - c.z));
          const step = s.order === 'advance' ? Math.min(4, d) : -4;
          s.yaw = Math.atan2(foe.x - c.x, foe.z - c.z);
          s.x = THREE.MathUtils.clamp(c.x + ((foe.x - c.x) / d) * step, -this.half + 5, this.half - 5);
          s.z = THREE.MathUtils.clamp(c.z + ((foe.z - c.z) / d) * step, -this.half + 5, this.half - 5);
        }
      }
      // Files close up only once gaps are worth closing, so one man down does not set the whole line shuffling
      const key = `${s.formation}|${s.width ?? 0}`;
      let hold = this.seats[side][q];
      if (!hold || hold.key !== key || men.length < hold.n * 0.85 || men.some((u) => u.seat < 0)) {
        hold = { n: men.length, key };
        this.seats[side][q] = hold;
        men.forEach((u, i) => { u.seat = i; });
      }
      const rule = FORMATION_RULES[s.formation];
      const n = hold.n;
      men.forEach((u) => {
        const at = slotAt(s, guarding >= 0 ? guardOffset(Math.min(u.seat, n - 1), n, u.mounted, guarding) : slotOffset(s.formation, Math.min(u.seat, n - 1), n, u.mounted, s.width));
        u.slotX = THREE.MathUtils.clamp(at.x, -this.half + 2, this.half - 2);
        u.slotZ = THREE.MathUtils.clamp(at.z, -this.half + 2, this.half - 2);
        u.slotYaw = rule.outward || guarding >= 0 ? Math.atan2(at.x - s.x, at.z - s.z) : s.yaw;
      });
    });
  }

  /** After the last blow: bodies finish falling and the winners raise their arms. */
  private tickAftermath(dt: number): void {
    const won = this.battleOutcome === 'victory' ? 'ally' : this.battleOutcome === 'defeat' ? 'enemy' : null;
    this.battleUnits.forEach((u) => {
      u.vx = 0;
      u.vz = 0;
      u.pending = null;
    });
    this.poseAll(dt, won);
    this.tickFallen(dt);
    this.tickProjectiles(dt);
    this.updateBattleCamera(dt, this.playerUnit());
  }

  // ---- The player ----
  private tickPlayer(player: BattleUnit, dt: number, realDt: number, inp: ReturnType<InputManager['consume']>): void {
    const fwdX = Math.sin(this.battleCamYaw);
    const fwdZ = Math.cos(this.battleCamYaw);
    const rightX = -Math.cos(this.battleCamYaw);
    const rightZ = Math.sin(this.battleCamYaw);
    const crouch = inp.crouch && !player.mounted;
    this.crouching = crouch;
    this.walking = inp.walk;
    if (inp.justDrop) this.dropWeapon(player);
    if (inp.justSheathe) { this.sheathe(player); audio.fx('draw', { vol: 0.5 }); }
    if (inp.justToggleGrip) this.cycleGrip(player);
    if (inp.justLock) this.toggleLock(player);
    this.trackLock(player, realDt);
    const weapon = this.weaponOf(player);
    if (this.sheathed && (inp.justAttackDir || inp.aiming || inp.blocking)) this.sheathe(player, false);
    this.playerBlocking = inp.blocking && player.stunTimer <= 0 && !(weapon.ranged && player.shieldHp <= 0);
    if (this.playerBlocking) {
      const auto = this.battleStart?.rules.blocking === 'auto';
      const guard = auto ? null : inp.stance;
      if (player.guard === null || guard !== this.playerGuard) player.guardAt = this.battleTime;
      this.playerGuard = guard;
      player.guard = guard ?? 'up';
    } else {
      player.guard = null;
      this.playerGuard = null;
    }
    const base = player.mounted ? player.profile.mountSpeed : player.profile.footSpeed;
    const spd = (this.serving ? 0 : base) * (this.sheathed ? 1.1 : 1) * (crouch ? 0.4 : this.playerBlocking ? 0.55 : inp.walk ? 0.42 : player.mode === 'brace' && !player.mounted ? 0.3 : inp.sprint ? 1.12 : player.mounted ? 1 : 0.92) * (player.stunTimer > 0 ? 0.25 : 1);
    // Weight: momentum builds and bleeds off instead of snapping
    if (player.mounted) this.rideTowards(player, fwdX * inp.moveZ + rightX * inp.moveX, fwdZ * inp.moveZ + rightZ * inp.moveX, spd, inp.moveZ < -0.5, dt);
    else {
      player.vx = THREE.MathUtils.damp(player.vx, (fwdX * inp.moveZ + rightX * inp.moveX) * spd, 11, dt);
      player.vz = THREE.MathUtils.damp(player.vz, (fwdZ * inp.moveZ + rightZ * inp.moveX) * spd, 11, dt);
      this.mountedHeading = this.battleCamYaw;
    }
    this.learn(player, player.mounted ? 'riding' : 'athletics', Math.hypot(player.vx, player.vz) * dt * (player.mounted ? 0.12 : 0.22));
    this.advance(player, dt);
    if (inp.justJump && this.jumpTimer <= 0) this.jumpTimer = 0.72;
    this.jumpTimer = Math.max(0, this.jumpTimer - dt);
    // On horseback the mount keeps its own heading while the rider looks and strikes elsewhere
    player.yaw = this.battleCamYaw;
    player.motion.crouching = crouch;
    player.motion.aimPitch = this.battleCamPitch - 0.1;
    const couch = (weapon.kind === 'lance' || weapon.kind === 'spear') && player.mounted && Math.hypot(player.vx, player.vz) > 5.5 && player.mode !== 'thrust';
    player.motion.couched = couch && !player.pending;
    if (couch) this.trample(player, true);
    else if (player.mounted) this.trample(player, false);

    if (inp.justMount) this.useHere(player);
    if (inp.justSlot !== null) this.drawWeapon(player, inp.justSlot);
    if (inp.justCycleWeapon) this.drawWeapon(player, (player.weapon + inp.justCycleWeapon + player.profile.weapons.length) % player.profile.weapons.length);
    if (player.stunTimer > 0) { this.drawTime = 0; return; }
    if (this.serving) {
      this.drawTime = 0;
      if (inp.justAttackDir || inp.justReleaseRanged) this.firePiece(this.serving, this.aimPoint(player));
      return;
    }

    if (inp.justKick && player.attackCooldown <= 0) {
      player.attackCooldown = 0.9;
      audio.playShieldBlock();
      player.pending = { t: this.perform(player, 'ShieldBash', 0.5), release: () => this.performPlayerBash(player) };
    }
    if (weapon.ranged) {
      const ready = player.attackCooldown <= 0 && player.ammo[player.weapon] > 0;
      if (inp.aiming && ready) this.drawTime += realDt;
      else if (this.drawTime > 0.18 && ready) {
        const steady = this.aimSteady();
        this.drawTime = 0;
        player.attackCooldown = reloadTime(weapon.kind, weapon.skill) * 0.62;
        const thrown = weapon.kind !== 'bow' && weapon.kind !== 'crossbow';
        const delay = thrown ? this.strikeWith(player, 'up', 0.6, true) : this.perform(player, 'Shoot', 0.5);
        player.pending = { t: delay * 0.6, release: () => { const a = this.aimPoint(player); this.shoot(player, weapon, a.x, a.y, a.z, steady); } };
      } else if (!inp.aiming) this.drawTime = 0;
      if (inp.justAttackDir && player.ammo[player.weapon] <= 0) this.pushTelemetry('tel.noAmmo', undefined, 'negative');
    } else {
      this.drawTime = 0;
      if (inp.justAttackDir && player.attackCooldown <= 0) this.performPlayerAttack(player, weapon, inp.justAttackDir);
    }
    this.lastAttackTimer = Math.max(0, this.lastAttackTimer - dt);
  }

  /** Momentum on horseback: speed builds slowly, the turning circle widens with it, and a hard stop rears. */
  private rideTowards(u: BattleUnit, wx: number, wz: number, top: number, brake: boolean, dt: number): void {
    const want = Math.hypot(wx, wz);
    const speed = Math.hypot(u.vx, u.vz);
    if (speed > 0.6) this.mountedHeading = Math.atan2(u.vx, u.vz);
    if (brake && speed > 5.5 && u.rear <= 0) {
      u.rear = 0.85;
      this.particles.puff(u.x, u.y, u.z, 0.9, 4);
      this.kick.pitch -= 0.02;
    }
    const hold = brake && speed > 0.8;
    const v = THREE.MathUtils.damp(speed, hold || u.rear > 0 ? 0 : Math.min(1, want) * top, hold || u.rear > 0 ? 3.2 : want > 0.05 ? 1.15 : 0.9, dt);
    let head = this.mountedHeading;
    if (want > 0.05 && !hold) {
      const aim = Math.atan2(wx, wz);
      const turn = Math.atan2(Math.sin(aim - head), Math.cos(aim - head));
      const rate = turnRate(speed) * dt;
      head += THREE.MathUtils.clamp(turn, -rate, rate);
    }
    this.mountedHeading = head;
    u.vx = Math.sin(head) * v;
    u.vz = Math.cos(head) * v;
  }

  /** Spread multiplier while drawing: settles over a second, tires after three. */
  private aimSteady(): number {
    return this.drawTime < 0.9 ? 2.6 - this.drawTime * 1.8 : 1 + Math.max(0, this.drawTime - 3) * 0.6;
  }
  private aimPoint(player: BattleUnit): THREE.Vector3 {
    const seen = this.enemyInSight(player);
    const range = seen ? seen.distance + this.camera.position.distanceTo(_v2.set(player.x, player.y + 1.4, player.z)) * 0.6 : 45;
    this.camera.getWorldDirection(_v1);
    return _aim.copy(this.camera.position).addScaledVector(_v1, range);
  }

  private drawWeapon(u: BattleUnit, slot: number): void {
    if (slot === u.weapon || !u.profile.weapons[slot]) return;
    u.weapon = slot;
    u.alt = null;
    u.mode = undefined;
    if (u.isPlayer) this.sheathed = false;
    u.attackCooldown = Math.max(u.attackCooldown, 0.45);
    u.pending = null;
    this.dress(u);
    if (u.isPlayer) { audio.playClick(); this.pushTelemetry('tel.weapon', { name: this.weaponName(u, this.weaponOf(u)) }, 'neutral'); }
  }
  /** Rebuilds the figure after a weapon, shield or horse changes. */
  private dress(u: BattleUnit): void {
    if (!u.rig) return;
    const w = this.weaponOf(u);
    if (u.isHero && this.battleStart) {
      const { hero, find } = this.battleStart;
      const kit = hero.loadouts[hero.activeLoadout];
      const slot = (['weapon0', 'weapon1', 'weapon2', 'weapon3'] as const).findIndex((k) => kit[k] === w.itemId);
      const look = heroLook(hero, find, { drawn: slot, onFoot: !u.mounted, colors: { cloth: hero.banner.primaryColor, trim: hero.banner.secondaryColor } });
      if (u.shieldHp <= 0) { look.hasShield = false; if (look.look) look.look = { ...look.look, shieldOnBack: false }; }
      if (u.isPlayer && this.sheathed) {
        // Put away means carried: blade in the scabbard or haft through the belt, shield on the back
        const stowed = !w.twoHanded || w.kind.startsWith('sword') ? [w.kind] : [];
        if (look.look) look.look = { ...look.look, slung: [...stowed, ...look.look.slung], shieldOnBack: !!look.forms?.shield && u.shieldHp > 0 };
        look.unarmed = true;
        look.hasShield = false;
      }
      u.look = { ...look, scale: 1 };
    } else {
      u.look = { ...u.look, weaponKind: w.kind, mounted: u.mounted, hasShield: u.shieldHp > 0 && !w.twoHanded };
    }
    u.rig.rearm(u.look);
    this.lighting.adopt(u.rig.root);
  }
  private setMounted(u: BattleUnit, on: boolean): void {
    u.mounted = on;
    u.pass = null;
    u.attackCooldown = Math.max(u.attackCooldown, 0.8);
    this.dress(u);
  }
  private toggleMount(u: BattleUnit): void {
    if (u.mounted) this.setMounted(u, false);
    else if (u.mountHp > 0 && this.battleSetup?.type === 'field') { this.setMounted(u, true); this.pushTelemetry('tel.whistle', undefined, 'neutral'); }
    else this.pushTelemetry('tel.noMount', undefined, 'neutral');
  }

  private performPlayerAttack(player: BattleUnit, w: WeaponProfile, dir: AttackDir): void {
    const time = swingTime(w.speed, w.skill);
    player.attackCooldown = time * 0.72;
    this.lastAttackDir = dir;
    this.lastAttackTimer = 0.5;
    this.onBattleAction?.('swing', dir);
    audio.playSwordSwing(w.speed < 80);
    const riposte = this.elapsed < this.riposteUntil ? 1.25 : 1;
    this.riposteUntil = 0;
    // The crosshair picks the height: look up for the helm, down for the legs
    const eye = player.mounted ? 2.05 : 1.18;
    const lift = -Math.tan(this.battleCamPitch - 0.16) * 2;
    const aimY = player.y + THREE.MathUtils.clamp(eye + (dir === 'up' ? 0.25 : 0) + lift + (player.mounted ? -0.65 : 0), 0.3, player.mounted ? 2.6 : 1.8);
    player.pending = {
      t: Math.max(0, this.strikeWith(player, dir, time * 0.72) - ACTIVE_WINDOW / 2),
      release: () => {
        player.sweep = { t: 0, dir, w, aimY, scale: riposte, left: (dir === 'left' || dir === 'right') ? (w.twoHanded ? 3 : 2) : 1, hit: new Set(), foe: null, landed: false, edge: false };
      },
    };
  }

  /** Carries the edge along its arc and lands it on whatever it really crosses. */
  private tickSweep(u: BattleUnit, dt: number): void {
    const s = u.sweep!;
    // Time stands still during a hit-stop: the edge must not land again on the same instant
    if (dt <= 0) return;
    if (!u.alive || u.stunTimer > 0.4) { u.sweep = null; return; }
    const k0 = s.t / ACTIVE_WINDOW;
    s.t += dt;
    const k1 = Math.min(1, s.t / ACTIVE_WINDOW);
    const reach = s.w.reach + (u.mounted ? 0.9 : u.isPlayer ? 0.45 : 0.6);
    const ff = this.battleStart?.rules.friendlyFire ?? 0;
    const near = this.swept;
    near.length = 0;
    const cross = (t: BattleUnit): void => {
      if (!t.alive || t === u || s.hit.has(t.id)) return;
      const friend = t.side === u.side;
      const dx = t.x - u.x;
      const dz = t.z - u.z;
      const d = Math.hypot(dx, dz);
      if (d > reach + 1 || (friend && d > 1.4)) return;
      const bearing = Math.atan2(Math.sin(Math.atan2(dx, dz) - u.yaw), Math.cos(Math.atan2(dx, dz) - u.yaw));
      const radius = t.mounted ? 0.72 : 0.42;
      const hit = sweepHits(s.dir, k0, k1, s.aimY, reach, { bearing, d: Math.max(0.05, d), radius, base: t.y, height: t.mounted ? 2.85 : 1.9 });
      if (hit) near.push({ t, d, y: hit.y, edge: Math.abs(bearing) > 0.24 && s.dir !== 'up' });
    };
    this.grids[u.side === 'ally' ? 'enemy' : 'ally'].near(u.x, u.z, reach + 1, cross);
    // Men make room for their own; only a careless hero can clip a friend
    if (u.isPlayer && ff > 0) this.grids[u.side].near(u.x, u.z, 1.4, cross);
    near.sort((a, b) => a.d - b.d);
    const before = s.left;
    for (const h of near) {
      if (s.left <= 0) break;
      s.hit.add(h.t.id);
      s.left--;
      const first = !s.landed;
      s.landed = true;
      const rel = h.y - h.t.y - (h.t.mounted ? 0.95 : 0);
      this.meleeHit(u, h.t, s.w, s.dir, s.scale * (first ? 1 : 0.6) * (h.t.side === u.side ? ff : 1), undefined, rel, h.edge);
    }
    if (s.left < before && u.isPlayer) {
      const heavy = s.w.twoHanded || u.mounted;
      this.hitstopTimer = heavy ? 0.055 : 0.04;
      this.battleShake = heavy ? 0.26 : 0.16;
      const side = s.dir === 'left' ? 1 : s.dir === 'right' ? -1 : 0;
      this.kick.yaw += side * 0.022;
      this.kick.pitch += s.dir === 'up' ? 0.028 : s.dir === 'down' ? -0.016 : 0;
    }
    if (s.t < ACTIVE_WINDOW) return;
    if (!s.landed && this.walls && u.side === this.stormer) this.strikeGate(u, s.w);
    u.sweep = null;
  }

  private performPlayerBash(player: BattleUnit): void {
    const force = 1 + (this.battleStart?.perk('bash_force') ?? 0);
    this.grids.enemy.near(player.x, player.z, 2.4, (t) => {
      if (!t.alive || t.mounted) return;
      const d = Math.hypot(t.x - player.x, t.z - player.z);
      if (d > 2.3 || this.facing(player, t) < 0.6) return;
      t.stunTimer = 0.95 * force;
      t.pending = null;
      t.telegraph = null;
      t.pushX += ((t.x - player.x) / Math.max(0.1, d)) * 1.1 * force;
      t.pushZ += ((t.z - player.z) / Math.max(0.1, d)) * 1.1 * force;
      t.rig?.jolt(1);
      this.lastContact = this.battleTime;
      this.particles.shieldFlash(t.x, t.y + 1.2, t.z);
      this.particles.puff(t.x, t.y, t.z, 0.6, 2);
      this.pushTelemetry('tel.bash', { name: t.name }, 'positive');
    });
  }

  // ---- Soldiers ----
  private facing(a: BattleUnit, b: BattleUnit): number {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    return (dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw)) / Math.max(0.1, Math.hypot(dx, dz));
  }

  private advance(u: BattleUnit, dt: number): void {
    const oz = u.z;
    const ox = u.x;
    const e = this.half;
    u.x = THREE.MathUtils.clamp(u.x + u.vx * dt, -e, e);
    u.z = THREE.MathUtils.clamp(u.z + u.vz * dt, -e, e);
    if (this.walls) {
      for (let i = 0; i < 2; i++) {
        const line = i ? INNER_Z : WALL_Z;
        const crosses = (oz - line) * (u.z - line) <= 0 || Math.abs(u.z - line) < 1;
        if (!crosses) continue;
        // The garrison comes and goes by its own inner gate
        if (i && this.home[u.side] < 0 && Math.abs(u.x) < 3) { u.x = THREE.MathUtils.clamp(u.x, -2.4, 2.4); continue; }
        if (!i && this.onWalk(u)) { if (Math.abs(u.z - WALL_Z) > 0.7) u.z = WALL_Z + Math.sign(u.z - WALL_Z) * 0.7; if (u.isPlayer) u.x = Math.sign(u.x || 1) * THREE.MathUtils.clamp(Math.abs(u.x), 9.7, 28.8); continue; }
        const p = this.openings(i).find((o) => Math.abs(u.x - o.x) < o.half + 0.2 && (o.ready <= this.battleTime || Math.abs(oz - line) < 1.2 || u.isPlayer));
        if (!p) { u.z = oz >= line ? Math.max(oz, line + 1) : Math.min(oz, line - 1); u.vz = 0; continue; }
        if (p.every && Math.abs(oz - line) >= 1 && Math.abs(u.z - line) < 1) p.ready = this.battleTime + p.every;
        u.x = p.climb && !u.isPlayer ? ox : THREE.MathUtils.clamp(u.x, p.x - p.half, p.x + p.half);
      }
    }
    this.confine(u);
  }
  /** The man under the player's hand stands on the wall-walk. */
  private atop = false;
  /** A defender on the wall-walk: a bowman at his post, or the player once up there. */
  private onWalk(u: BattleUnit): boolean { return u.isPlayer ? this.atop && u.alive && Math.abs(u.z - WALL_Z) < 1.8 : u.squad === 'archers' && !u.fleeing && this.home[u.side] < 0 && this.squads[u.side].archers.order !== 'charge' && Math.abs(u.z - WALL_Z) < 1.8; }
  /** Every way through a wall that is open now: the gate once down, breaches, towers and ladders. */
  private openings(i: number): Pass[] {
    const down = i ? this.innerHp <= 0 : this.siegeGateHp <= 0;
    return down ? [GATEWAY, ...this.passes[i]] : this.passes[i];
  }
  /** Height above the ground from ladders, tower bridges and the wall-walk itself. */
  private liftOf(u: BattleUnit): number {
    if (!this.walls) return 0;
    if (this.onWalk(u)) {
      // Gate roof, tower tops and the plain walk between them stand at different heights
      const ax = Math.abs(u.x);
      return ax < 3.9 ? 9.95 : ax < 9.2 || ax > 29.3 ? 12.05 : WALK_Y;
    }
    const d = Math.abs(u.z - WALL_Z);
    if (d > 6.5) return 0;
    const p = this.passes[0].find((o) => o.climb && Math.abs(u.x - o.x) < o.half + 0.4);
    return p ? WALK_Y * (1 - smoothstep(2.2, 6.4, d)) : 0;
  }

  /** `dt` is the time since his last decision, `walk` the time since he last moved. */
  private tickTroop(u: BattleUnit, dt: number, walk = dt): void {
    const others = this.grids[u.side === 'ally' ? 'enemy' : 'ally'];
    const slow = (k: number): void => {
      u.vx = THREE.MathUtils.damp(u.vx, 0, k, dt);
      u.vz = THREE.MathUtils.damp(u.vz, 0, k, dt);
      this.advance(u, walk);
    };
    const turn = (want: number, k = 9): void => { u.yaw += Math.atan2(Math.sin(want - u.yaw), Math.cos(want - u.yaw)) * (1 - Math.exp(-dt * k)); };
    if (u.stunTimer > 0) { slow(8); return; }
    const squad = this.squads[u.side][u.squad];
    const rule = FORMATION_RULES[squad.formation];
    const top = u.mounted ? u.profile.mountSpeed : u.profile.footSpeed;
    const go = (tx: number, tz: number, pace: number): void => {
      const dx = tx - u.x;
      const dz = tz - u.z;
      const d = Math.max(0.01, Math.hypot(dx, dz));
      const v = top * pace * Math.min(1, d / (u.mounted ? 3 : 0.8));
      if (u.mounted) {
        const now = Math.hypot(u.vx, u.vz);
        const head = now > 0.6 ? Math.atan2(u.vx, u.vz) : u.yaw;
        const want = Math.atan2(dx, dz);
        const rate = turnRate(now) * dt;
        const h = head + THREE.MathUtils.clamp(Math.atan2(Math.sin(want - head), Math.cos(want - head)), -rate, rate);
        const s = THREE.MathUtils.damp(now, v, 1.7, dt);
        u.vx = Math.sin(h) * s;
        u.vz = Math.cos(h) * s;
      } else {
        u.vx = THREE.MathUtils.damp(u.vx, (dx / d) * v, 7, dt);
        u.vz = THREE.MathUtils.damp(u.vz, (dz / d) * v, 7, dt);
      }
      this.advance(u, walk);
    };

    if (u.fleeing || squad.order === 'retreat') {
      // Off the field by the nearest edge on their own side; a garrison falls back into the keep
      const h = this.home[u.side];
      turn(h > 0 ? 0 : Math.PI, 5);
      if (this.walls && h < 0) { go(Math.abs(u.z - INNER_Z) < 8 && u.z > INNER_Z ? THREE.MathUtils.clamp(u.x, -2, 2) : u.x, -44, 1.08); if (u.z < -41) { u.alive = false; u.fled = true; } return; }
      go(u.x * 1.02, h * this.half, 1.08);
      if (Math.abs(u.z) > this.half - 4 || Math.abs(u.x) > this.half - 2) { u.alive = false; u.fled = true; }
      return;
    }

    // Choose a foe a few times a second, and stay with him unless somebody is much closer
    if (this.battleTime >= u.thinkAt || !u.target?.alive) {
      u.thinkAt = this.battleTime + 0.45 + Math.random() * 0.3;
      const flank = this.flanking && u.side === 'enemy' && u.squad === 'cavalry';
      const level = this.walls && u.lift > 4;
      u.target = others.best(u.x, u.z, this.half * 2.9, flank ? 16 : 2, (f) => Math.hypot(f.x - u.x, f.z - u.z) + f.crowd * 0.9 + (f === u.target ? -2 : 0) + (squad.mark ? strayCost(squad.mark, f.x, f.z) : 0) + (f.fleeing ? 6 : 0) - (flank && f.profile.weapons[0].ranged ? 14 : 0) + (this.walls && !u.profile.weapons[0].ranged && Math.abs(f.lift - u.lift) > 4 && !level ? 12 : 0));
    }
    const foe = u.target;
    if (!foe) {
      if (fightsFreely(squad.order)) slow(5);
      else { go(u.slotX, u.slotZ, 0.6); turn(u.slotYaw, 4); }
      return;
    }

    const dx = foe.x - u.x;
    const dz = foe.z - u.z;
    const dist = Math.max(0.01, Math.hypot(dx, dz));
    if (u.rally) {
      if (this.battleTime > u.rally.until || dist < 13 || Math.hypot(u.rally.x - u.x, u.rally.z - u.z) < 1) u.rally = null;
      else { go(u.rally.x, u.rally.z, 0.72); turn(Math.atan2(u.rally.x - u.x, u.rally.z - u.z), 5); return; }
    }
    const ai = this.battleStart!.rules.combatAI;
    const missiles = u.profile.weapons.findIndex((w, i) => w.ranged && u.ammo[i] > 0);
    const wantsBow = missiles >= 0 && !squad.holdFire && (dist > 4.5 || u.mounted);
    const melee = u.profile.weapons.findIndex((w) => !w.ranged);
    const slot = wantsBow ? missiles : melee >= 0 ? melee : 0;
    if (slot !== u.weapon && !u.pending) this.drawWeapon(u, slot);
    const w = this.weaponOf(u);
    const free = fightsFreely(squad.order) || this.battleSetup?.type === 'arena';
    const heldAtSea = this.battleSetup?.type === 'naval' && !this.shipsLocked();
    // The first wall between this man and his mark, if any
    const outside = this.home[u.side] > 0;
    const parted = (l: number): boolean => (u.z - l) * (foe.z - l) < 0;
    const wallAt = !this.walls || this.onWalk(u) ? -1 : outside ? (parted(WALL_Z) ? 0 : parted(INNER_Z) ? 1 : -1) : parted(INNER_Z) ? 1 : parted(WALL_Z) ? 0 : -1;
    const walled = wallAt >= 0;
    const reach = w.reach + (u.mounted ? 0.8 : 0.35) + (foe.mounted ? 0.4 : 0);
    turn(Math.atan2(dx, dz));

    // --- Archery ---
    if (w.ranged && u.ammo[u.weapon] > 0) {
      const range = MISSILE_RANGE[w.kind] ?? 14;
      if (dist < range && u.attackCooldown <= 0 && !u.pending) {
        u.attackCooldown = reloadTime(w.kind, w.skill) * (0.95 + Math.random() * 0.25);
        const thrown = w.kind !== 'bow' && w.kind !== 'crossbow';
        u.pending = {
          t: thrown ? this.strikeWith(u, 'up', 0.8, true) : this.perform(u, 'Shoot', 1.1),
          release: () => {
            // Better archers shoot where the man will be
            const flight = Math.hypot(foe.x - u.x, foe.z - u.z) / (MISSILE_SPEED[w.kind] ?? 26);
            const lead = AI_SKILL[ai].lead * flight;
            this.shoot(u, w, foe.x + foe.vx * lead, foe.y + (foe.mounted ? 2 : 1.2), foe.z + foe.vz * lead);
          },
        };
      }
      if (heldAtSea) { slow(5); return; }
      if (u.mounted && free) {
        // Horse archers ride a ring around their mark
        const a = Math.atan2(u.x - foe.x, u.z - foe.z) + 0.5;
        go(foe.x + Math.sin(a) * 17, foe.z + Math.cos(a) * 17, 0.9);
      } else if (!free) go(u.slotX, u.slotZ, rule.pace);
      else if (dist > range * 0.85) go(foe.x, foe.z, 0.85);
      // Skirmishers give ground to anything coming at them, while they still have arrows
      else if (dist < 9 && !foe.profile.weapons[0].ranged && AI_SKILL[ai].flank > 0 && this.battleSetup?.type === 'field') go(u.x - (dx / dist) * 5 + (u.id % 2 ? 1.5 : -1.5), u.z - (dz / dist) * 5, 0.8);
      else slow(7);
      u.motion.couched = false;
      return;
    }

    // --- Melee ---
    const inReach = dist <= reach && !walled;
    if (inReach && u.attackCooldown <= 0 && !u.pending && this.facing(u, foe) > 0.6) this.soldierStrike(u, foe, w, ai);
    const lancer = u.mounted && (w.kind === 'lance' || w.kind === 'spear');
    const speed = Math.hypot(u.vx, u.vz);
    u.motion.couched = lancer && dist < 16 && dist > reach && speed > 4.5;
    if (u.mounted) this.trample(u, u.motion.couched);
    if (heldAtSea) { slow(5); return; }
    if (walled) {
      const line = wallAt ? INNER_Z : WALL_Z;
      const from = u.z > line ? 1 : -1;
      const ways = wallAt && !outside ? [GATEWAY] : this.openings(wallAt);
      if (!free) { go(u.slotX, u.slotZ, rule.pace); return; }
      // Spread the assault over everything that is open, nearest first
      let way: Pass | null = null;
      let low = Infinity;
      ways.forEach((p, i) => { const c = Math.abs(p.x - u.x) + (p.ready > this.battleTime ? 6 : 0) + ((u.id + i) % 3) * 4; if (c < low) { low = c; way = p; } });
      const gate = outside ? (wallAt ? this.innerHp > 0 : this.siegeGateHp > 0) : false;
      const ram = !!this.siegeRamMesh?.visible;
      if (way && (!gate || (u.id % 5 < 2 || !ways.length))) {
        const p = way as Pass;
        const lined = Math.abs(u.x - p.x) < p.half + 0.1;
        go(lined ? p.x : p.x, lined ? line - from * 5 : line + from * (p.climb ? 6 : 3), 1);
      } else if (gate && (!ram || wallAt) && Math.abs(u.id % 7) < 5) {
        go((u.id % 5) - 2, line + 1.4, 1);
        if (u.attackCooldown <= 0 && !u.pending && u.z < line + 2.6 && Math.abs(u.x) < 3) { u.attackCooldown = 1.4; u.pending = { t: this.strikeWith(u, 'up', 0.7), release: () => this.strikeGate(u, w) }; }
      } else go(outside ? (u.id % 15) * 1.4 - 9.8 : u.slotX, outside ? line + 9 + (u.id % 6) : u.slotZ, 0.8);
      return;
    }
    if (!free) {
      // Men in formation strike what comes to them and never leave their place by more than a pace or two
      const strayed = Math.hypot(u.slotX - u.x, u.slotZ - u.z);
      if (this.battleTime >= (u.bait ?? 0)) {
        // Two or three step out after a man who comes alone to tease the line; the rest hold
        let friends = 0;
        if (dist < 13 && squad.formation !== 'shield_wall' && u.seat % 5 === 0 && foe.crowd < 3) others.near(foe.x, foe.z, 7, (f) => { if (f !== foe && f.alive) friends++; return friends > 1; });
        else friends = 9;
        u.bait = this.battleTime + (friends <= 1 ? -1 : 1.5);
      }
      if ((u.bait ?? 0) < this.battleTime && dist < 15 && strayed < 14) { if (dist > reach * 0.85) go(foe.x, foe.z, 1); else slow(8); return; }
      if (dist < reach + 1.6 && strayed < 3.5) { if (dist > reach * 0.85) go(foe.x, foe.z, 0.6); else slow(9); }
      else { go(u.slotX, u.slotZ, strayed > 7 ? 1 : rule.pace); if (dist > 14) turn(u.slotYaw, 5); }
      return;
    }
    if (u.mounted) {
      // Horsemen ride through, wheel, and come again
      if (u.pass) {
        const left = Math.hypot(u.pass.x - u.x, u.pass.z - u.z);
        turn(Math.atan2(u.pass.x - u.x, u.pass.z - u.z), 4);
        go(u.pass.x, u.pass.z, 1);
        if (left < 4 || this.battleTime > u.pass.until) u.pass = null;
        return;
      }
      if (dist < reach * 0.9 && speed > 3) {
        u.pass = { x: THREE.MathUtils.clamp(u.x + (u.vx / speed) * 17, -this.half + 7, this.half - 7), z: THREE.MathUtils.clamp(u.z + (u.vz / speed) * 17, -this.half + 7, this.half - 7), until: this.battleTime + 2.8 };
        return;
      }
      const wide = this.flanking && u.side === 'enemy' && dist > 24 ? (u.id % 2 ? 24 : -24) : 0;
      go(foe.x + wide, foe.z, 1);
      return;
    }
    if (dist > reach * 0.85) go(foe.x, foe.z, dist > 14 ? 0.9 : 1);
    else if (dist < reach * 0.45) go(u.x - dx, u.z - dz, 0.5);
    else slow(8);
  }

  private soldierStrike(u: BattleUnit, foe: BattleUnit, w: WeaponProfile, ai: CampaignRules['combatAI']): void {
    const time = swingTime(w.speed, w.skill);
    u.attackCooldown = time + aiPause(w.skill, ai) * (0.8 + Math.random() * 0.4);
    const thrusts = w.kind === 'spear' || w.kind === 'lance';
    const roll = (): AttackDir => (thrusts && Math.random() < 0.7 ? 'down' : (['up', 'left', 'right', 'down'] as const)[Math.floor(Math.random() * 4)]);
    const dir = roll();
    const wind = Math.max(0.1, this.strikeWith(u, dir, time) - ACTIVE_WINDOW / 2) + 0.06;
    // Skilled fighters show one side and strike the other
    const feint = foe.isPlayer && Math.random() < AI_SKILL[ai].feint;
    u.telegraph = feint ? roll() : dir;
    if (feint) window.setTimeout(() => { if (u.pending) u.telegraph = dir; }, wind * 550);
    u.pending = {
      t: wind,
      release: () => {
        const zone = rollZone(dir, Math.random, (u.mounted ? 1 : 0) - (foe.mounted ? 1 : 0));
        u.sweep = { t: 0, dir, w, aimY: foe.y + (foe.mounted ? (Math.random() < 0.38 && !u.mounted ? 0 : 0.95) : 0) + zoneHeight(zone), scale: 1, left: 1, hit: new Set(), foe, landed: false, edge: false };
      },
    };
  }

  /** Horses knock men down in passing; a levelled lance does far worse. Braced spears answer in kind. */
  private trample(u: BattleUnit, couched: boolean): void {
    const speed = Math.hypot(u.vx, u.vz);
    if (speed < 4.5 || this.battleTime < u.chargeAt) return;
    const w = this.weaponOf(u);
    const shock = 1 + FORMATION_RULES[this.squads[u.side][u.squad].formation].shock;
    let done = false;
    this.grids[u.side === 'ally' ? 'enemy' : 'ally'].near(u.x, u.z, couched ? w.reach + 1 : 1.5, (t) => {
      if (!t.alive || done) return;
      const dx = t.x - u.x;
      const dz = t.z - u.z;
      const d = Math.max(0.1, Math.hypot(dx, dz));
      const ahead = (dx * u.vx + dz * u.vz) / (d * speed);
      if (ahead < 0.72 || d > (couched ? w.reach + 1 : 1.5)) return;
      done = true;
      const closing = speed - (t.vx * u.vx + t.vz * u.vz) / speed;
      const spear = this.weaponOf(t);
      const braced = !t.mounted && (!t.isPlayer || t.mode === 'brace') && t.stunTimer <= 0 && ['spear', 'polearm_2h'].includes(spear.kind) && this.facing(t, u) > 0.6 && this.squads[t.side][t.squad].order !== 'charge';
      if (braced) {
        const own = t.own ? 1 + (this.battleStart?.perk('anti_cav') ?? 0) : 1;
        this.hurtMount(u, spear.raw * speedFactor(closing, 'couched') * own, 'pierce', t, this.weaponName(t, spear));
        u.vx *= 0.25;
        u.vz *= 0.25;
        u.chargeAt = this.battleTime + 1.6;
        return;
      }
      u.chargeAt = this.battleTime + (couched ? 1.5 : 0.9);
      if (couched) this.meleeHit(u, t, w, 'down', shock, speedFactor(closing, 'couched'));
      else if (!t.mounted) {
        this.applyBlow(u, t, { raw: 7 * (speed / 6) * shock, type: 'blunt', zone: 'body', extraArmor: 0, heavy: true }, '@hud.trample', u.x - t.x, u.z - t.z);
        if (t.alive) { t.stunTimer = Math.max(t.stunTimer, 0.7); t.pending = null; t.telegraph = null; }
        t.pushX += (dx / d) * 1.1;
        t.pushZ += (dz / d) * 1.1;
        this.particles.puff(t.x, t.y, t.z, 0.7, 2);
      }
      return true;
    });
  }

  // ---- Blows ----
  private meleeHit(a: BattleUnit, t: BattleUnit, w: WeaponProfile, dir: AttackDir, scale: number, momentum?: number, rel?: number, edge = false): void {
    this.lastContact = this.battleTime;
    const dx = t.x - a.x;
    const dz = t.z - a.z;
    const d = Math.max(0.1, Math.hypot(dx, dz));
    const closing = ((a.vx - t.vx) * dx + (a.vz - t.vz) * dz) / d;
    const stab = w.kind === 'dagger' && !t.mounted && momentum === undefined && this.facing(t, a) < -0.3;
    const raw = w.raw * scale * (momentum ?? speedFactor(closing)) * (stab ? BACKSTAB : 1);
    if (stab && a.isPlayer) this.pushTelemetry('tel.backstab', { name: t.name }, 'gold');
    if (this.defended(a, t, w, dir, raw)) return;
    const height = (a.mounted ? 1 : 0) - (t.mounted ? 1 : 0);
    if (t.mounted && momentum === undefined && rel !== undefined && rel < 0.12) { this.hurtMount(t, raw, w.type, a, this.weaponName(a, w)); return; }
    this.applyBlow(a, t, { raw, type: w.type, zone: rel === undefined ? rollZone(dir, Math.random, height) : zoneAt(rel, edge), extraArmor: 0, heavy: w.twoHanded || w.kind === 'mace_1h' }, this.weaponName(a, w), a.x - t.x, a.z - t.z);
  }

  /** True when the blow was stopped by shield or steel. */
  private defended(a: BattleUnit, t: BattleUnit, w: WeaponProfile, dir: AttackDir, raw: number): boolean {
    if (t.stunTimer > 0 || this.facing(t, a) < 0.2) return false;
    const mine = this.weaponOf(t);
    const shield = t.shieldHp > 0 && !mine.twoHanded;
    if (t.isPlayer) {
      if (!this.playerBlocking) return false;
      const right = this.playerGuard === null || guardStops(this.playerGuard, dir);
      if (!shield && !right) return false;
      const timed = right && this.battleTime - t.guardAt < PARRY_WINDOW;
      if (timed) {
        a.stunTimer = Math.max(a.stunTimer, 0.75);
        a.pending = null;
        this.riposteUntil = this.elapsed + 1.2;
        this.hitmark = { kind: 'parry', until: this.elapsed + 0.3 };
        this.pushTelemetry('tel.parry', undefined, 'gold');
      } else if (!shield && w.twoHanded && dir === 'up' && Math.random() < 0.3) return false;
      if (shield) this.shieldTakes(t, raw * w.shieldBonus * (right ? 1 : 1.6) * (timed ? 0 : 1), a, timed);
      else this.clash(t, a);
      this.learn(t, SKILL_OF(mine.kind), timed ? 8 : 4);
      this.onBattleAction?.('block');
      return true;
    }
    const ai = this.battleStart!.rules.combatAI;
    const rule = FORMATION_RULES[this.squads[t.side][t.squad].formation];
    const busy = t.pending ? 0.45 : 1;
    const chance = (blockChance(mine.ranged ? 15 : mine.skill, w.skill, shield, t.crowd, ai) + (this.squads[t.side][t.squad].order === 'charge' ? 0 : rule.guard)) * busy;
    if (Math.random() > chance) return false;
    if (shield) this.shieldTakes(t, raw * w.shieldBonus, a, false);
    else this.clash(t, a);
    if (a.isPlayer) this.hitmark = { kind: 'block', until: this.elapsed + 0.25 };
    this.recoil(a, shield ? 0.45 : 0.3);
    return true;
  }
  /** Steel that stops dead throws the arm back and costs the striker a beat. */
  private recoil(a: BattleUnit, power: number): void {
    a.rig?.jolt(power);
    a.attackCooldown += 0.12 + power * 0.25;
    if (a.isPlayer) this.kick.pitch += power * 0.04;
  }
  private clash(t: BattleUnit, a: BattleUnit): void {
    t.guardTimer = 0.4;
    t.rig?.jolt(0.35);
    if (t.isPlayer || a.isPlayer) audio.fx('parry', { vol: 0.42, x: t.x, z: t.z });
    audio.playMetalClang(0.9, t.x, t.z);
    this.particles.sparks((t.x + a.x) / 2, t.y + (t.mounted ? 2 : 1.4), (t.z + a.z) / 2, 9);
  }
  private shieldTakes(t: BattleUnit, force: number, from: BattleUnit | null, clean: boolean): void {
    this.lastContact = this.battleTime;
    t.guardTimer = 0.55;
    t.rig?.jolt(0.4);
    audio.playShieldBlock(t.x, t.z);
    const k = from ? 0.3 : 0;
    this.particles.shieldFlash(t.x + ((from?.x ?? t.x) - t.x) * k, t.y + (t.mounted ? 2 : 1.3), t.z + ((from?.z ?? t.z) - t.z) * k);
    if (clean) return;
    const n = Math.max(1, force * 0.6);
    t.shieldHp = Math.max(0, t.shieldHp - n);
    if (t.isPlayer) this.pushTelemetry('tel.shield', { n: Math.round(n), left: Math.round(t.shieldHp) }, 'neutral');
    if (t.shieldHp > 0) return;
    this.particles.puff(t.x, t.y + 1.1, t.z, 0.7, 5);
    audio.fx('crash', { vol: 0.5, rate: 1.7, x: t.x, z: t.z });
    this.dress(t);
    if (t.isPlayer || from?.isPlayer) this.pushTelemetry(t.isPlayer ? 'tel.shieldLost' : 'tel.shieldBroke', { name: t.name }, t.isPlayer ? 'negative' : 'positive');
  }

  private hurtMount(t: BattleUnit, raw: number, type: DamageType, from: BattleUnit | null, weapon: string): void {
    this.lastContact = this.battleTime;
    const r = resolveBlow({ raw, type, zone: 'mount', armor: t.profile.mountArmor });
    t.mountHp = Math.max(0, t.mountHp - this.eased(r.damage, t));
    this.particles.sparks(t.x, t.y + 1.1, t.z, 5);
    t.rig?.jolt(0.3);
    if (from?.isPlayer) this.popup(t, r, type, 'mount');
    if (t.mountHp > 0) return;
    // Thrown, winded, and on foot for the rest of the fight
    this.setMounted(t, false);
    t.stunTimer = 1.2;
    t.vx = t.vz = 0;
    this.particles.puff(t.x, t.y, t.z, 1.1, 6);
    this.feed(from, t, weapon, 'unhorsed');
    if (t.isPlayer) this.pushTelemetry('tel.mountDown', undefined, 'negative');
  }
  private eased(damage: number, t: BattleUnit): number {
    return applyDifficulty(damage, t.isPlayer ? 'player' : t.side === 'ally' ? 'friend' : 'other', this.battleStart!.rules);
  }
  /** Screen share, 0..1, of a point in the world. */
  private project(x: number, y: number, z: number): { sx: number; sy: number } {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { sx: v.z < 1 ? THREE.MathUtils.clamp(v.x * 0.5 + 0.5, 0.08, 0.92) : 0.5, sy: v.z < 1 ? THREE.MathUtils.clamp(0.5 - v.y * 0.5, 0.12, 0.8) : 0.4 };
  }
  private popup(t: BattleUnit, r: BlowResult, type: DamageType, zone: HitZone): void {
    this.damagePopups.push({ id: this.nextEventId++, amount: r.shown, type, absorbed: r.absorbed, zone, glancing: r.glancing, mine: true, until: this.elapsed + 1.1, ...this.project(t.x, t.y + (t.mounted ? 2.9 : 1.95), t.z) });
    this.hitmark = { kind: r.glancing ? 'glance' : zone === 'head' ? 'head' : 'hit', until: this.elapsed + 0.25 };
    this.pushTelemetry(r.glancing ? 'tel.glance' : 'tel.hit', { name: t.name, n: r.shown, type: `@dmg.${type}`, armor: r.absorbed, zone: `@zone.${zone}` }, r.glancing ? 'neutral' : 'positive');
  }

  private applyBlow(a: BattleUnit | null, t: BattleUnit, b: { raw: number; type: DamageType; zone: HitZone; extraArmor: number; heavy: boolean }, weapon: string, fromX: number, fromZ: number): void {
    this.lastContact = this.battleTime;
    const armor = (b.zone === 'mount' ? t.profile.mountArmor : t.profile.zones[b.zone]) + b.extraArmor;
    const r = resolveBlow({ raw: b.raw, type: b.type, zone: b.zone, armor, heavy: b.heavy });
    if (r.glancing && a && !['bow', 'crossbow'].includes(this.weaponOf(a).kind)) this.recoil(a, 0.35);
    const dealt = this.eased(r.damage, t);
    t.hp = Math.max(0, t.hp - dealt);
    if (t.isHero) this.heroHp = t.hp;
    this.blowSound(t, armor, r.glancing, b.heavy, !!a?.isPlayer || t.isPlayer);
    const d = Math.max(0.1, Math.hypot(fromX, fromZ));
    const fx = fromX / d;
    const fz = fromZ / d;
    const front = fx * Math.sin(t.yaw) + fz * Math.cos(t.yaw);
    const side01 = -(fx * Math.cos(t.yaw) - fz * Math.sin(t.yaw));
    const y = t.y + (t.mounted ? 0.95 : 0) + (b.zone === 'head' ? 1.65 : b.zone === 'legs' ? 0.55 : 1.25);
    this.particles.sparks(t.x + fx * 0.25, y, t.z + fz * 0.25, r.glancing ? 12 : 6);
    if (r.stagger) {
      t.stunTimer = Math.max(t.stunTimer, 0.3);
      if (!t.isPlayer || dealt > 12) { t.pending = null; t.telegraph = null; }
      t.rig?.jolt(0.5 + Math.min(0.5, r.damage / 60), side01);
      if (!t.mounted) {
        const kick = 0.2 * (a?.own ? 1 + (this.battleStart?.perk('inf_kb') ?? 0) * 2 : 1);
        t.pushX -= fx * kick;
        t.pushZ -= fz * kick;
      }
    } else t.rig?.jolt(0.18, side01);

    if (a?.isHero && a.side !== t.side) {
      this.learn(a, SKILL_OF(this.weaponOf(a).kind), 4 + r.damage * 0.5);
      if (a.mounted) this.learn(a, 'riding', 3);
    }
    if (a?.isPlayer) this.popup(t, r, b.type, b.zone);
    else if (t.isPlayer) this.pushTelemetry(r.glancing ? 'tel.hurtGlance' : 'tel.hurt', { n: Math.max(1, Math.round(dealt)), type: `@dmg.${b.type}`, armor: r.absorbed, zone: `@zone.${b.zone}` }, 'negative');
    if (t.hp <= 0 && t.alive) this.knockOut(a, t, weapon, b.type === 'blunt', front > 0);
  }

  private knockOut(a: BattleUnit | null, t: BattleUnit, weapon: string, blunt: boolean, front: boolean): void {
    t.alive = false;
    this.badgeTimer = 0;
    t.pending = null;
    t.telegraph = null;
    if (t.isHero) this.heroDown = true;
    // From here on he thinks, collides and is aimed at no more; only the fall is left
    t.target = null;
    t.sweep = null;
    t.act = null;
    const pace = Math.hypot(t.vx, t.vz);
    t.crowd = t.vx = t.vz = t.pushX = t.pushZ = 0;
    let fromY = t.y;
    if (t.mounted) {
      if (t.rig) t.rig.root.position.set(t.x, t.y, t.z);
      fromY += 0.85;
    }
    const steed = t.rig ? t.rig.fall(front).horse : null;
    if (t.mounted) {
      // He comes off to the side of his horse, and the ground is read there
      t.x += Math.cos(t.yaw) * 0.8 - Math.sin(t.yaw) * 0.2;
      t.z += -Math.sin(t.yaw) * 0.8 - Math.cos(t.yaw) * 0.2;
    }
    if (steed) {
      if (this.blobMen) steed.setShadows(false);
      this.modeRoot.add(steed.root);
      this.strays.push({ horse: steed, yaw: steed.root.rotation.y, speed: Math.max(4, pace), t: 0 });
    }
    const ground = this.restY(t);
    const roll = t.lift > 1 ? 0 : this.slopeAt(t.x, t.z, t.yaw + Math.PI / 2);
    const pitch = t.lift > 1 ? 0 : -this.slopeAt(t.x, t.z, t.yaw);
    Object.assign(t.man, { x: t.x, y: fromY, z: t.z, yaw: t.yaw, mounted: false, pitch, roll, act: null, weight: 0, fall: { back: front, at: 0 } });
    this.fallen.add(t, t.x, fromY, t.z, ground);
    if (this.battleSetup?.type !== 'naval') this.particles.puff(t.x, ground, t.z, 0.8, 3);
    if (t.def) {
      const key = `${t.side}|${t.host}|${t.captain ?? t.def.id}`;
      this.losses.set(key, (this.losses.get(key) ?? 0) + 1);
      if (t.captain) { /* named: written down above, never counted as a rank-and-file loss */ }
      else if (t.side === 'enemy') {
        this.downed.enemy.set(t.def.id, (this.downed.enemy.get(t.def.id) ?? 0) + 1);
        if (blunt) this.blunted++;
      } else if (t.own) this.downed.own.set(t.def.id, (this.downed.own.get(t.def.id) ?? 0) + 1);
      else this.hostDown++;
    }
    if (a?.isPlayer && t.side === 'enemy') this.playerKills += 1;
    this.feed(a, t, weapon, blunt ? 'unconscious' : 'wounded');
  }
  /** The surface under a man, read once when he goes down: the wall-walk if he stood on it, else the ground. */
  private restY(t: BattleUnit): number {
    const up = this.liftOf(t);
    return this.sampleBattleY(t.x, t.z) + (up >= WALK_Y - 0.01 ? up : 0);
  }
  private poseFallen(dt: number): void {
    this.fallen.update(dt);
    for (const f of this.fallen.list) {
      const u = f.body;
      const y = fallenY(f);
      const lean = Math.min(1, f.t / FALL.drop);
      if (u.rig) {
        const r = u.rig.root;
        r.position.set(f.x, y, f.z);
        r.rotation.set(u.man.pitch * lean, u.yaw, (u.man.roll ?? 0) * lean, 'YXZ');
        // Once he lies still not even his clips are advanced
        if (f.t < FALL.drop + 0.15) { u.motion.distance = Math.min(30, u.motion.distance); u.motion.speed = 0; u.rig.update(dt, u.motion); }
      } else {
        u.man.y = y;
        u.man.fall!.at = lean;
        this.drawMan(u.man, u.side);
      }
    }
  }
  /** What a blow sounds like depends on what it lands on. */
  private blowSound(t: BattleUnit, armor: number, glancing: boolean, heavy: boolean, mine: boolean): void {
    const at = { x: t.x, z: t.z };
    const k = mine ? 1 : 0.72;
    if (glancing) audio.playMetalClang(0.6 * k, t.x, t.z);
    else audio.fx(armor >= 26 ? 'plate' : armor >= 11 ? 'mail' : 'cloth', { ...at, vol: 0.8 * k, rate: heavy ? 0.82 : 1 });
    // The hero feels the weight of a blow under the ring of it
    if (mine && !glancing) audio.fx('cloth', { ...at, vol: heavy ? 0.6 : 0.4, rate: 0.8 });
    if (!glancing && Math.random() < (mine ? 0.4 : 0.14)) audio.fx('grunt', { ...at, vol: 0.45 * k, delay: 0.05 });
  }
  /** A host raises its voice; the more men, the deeper the roar. */
  private shout(side: Side, vol: number, delay = 0.7): void {
    const men = this.battleUnits.filter((u) => u.alive && u.side === side);
    if (men.length < 5) return;
    const x = men.reduce((n, u) => n + u.x, 0) / men.length;
    const z = men.reduce((n, u) => n + u.z, 0) / men.length;
    const size = Math.min(1, men.length / 70);
    // Heard over the whole field, so the distance is only hinted at
    const { x: cx, z: cz } = this.camera.position;
    audio.fx('cry', { vol: vol * (0.45 + size * 0.5), rate: 1.06 - size * 0.2, x: cx + (x - cx) * 0.22, z: cz + (z - cz) * 0.22, delay });
  }

  private soundAt = 0;
  private strideLeft = 0;
  private beatAt = 0;
  private roarAt = 0;
  /** Hooves, steps, a racing heart, and how hot the fight is, which the music follows. */
  private tickSounds(dt: number): void {
    const e = this.camera.matrixWorld.elements;
    audio.listen(this.camera.position.x, this.camera.position.z, e[0], e[2]);
    const me = this.playerUnit();
    if (me?.alive) {
      const v = Math.hypot(me.vx, me.vz);
      this.strideLeft -= v * dt;
      if (v > 0.8 && this.strideLeft <= 0) {
        if (me.mounted) {
          this.strideLeft = v > 6 ? 4.6 : 2.2;
          (v > 6 ? [0, 0.1, 0.2] : [0, 0.2]).forEach((delay) => audio.fx('hoof', { vol: 0.34, delay }));
        } else { this.strideLeft = v > 4 ? 2.1 : 1.35; audio.fx('step', { vol: 0.24 }); }
      }
      if (me.hp < me.maxHp * 0.28 && this.elapsed > this.beatAt) { this.beatAt = this.elapsed + 0.75 + (me.hp / me.maxHp) * 1.4; audio.fx('heart', { vol: 0.7 }); }
    }
    if (this.elapsed < this.soundAt) return;
    this.soundAt = this.elapsed + 0.3;
    let near = 0;
    let busy = 0;
    let riders = 0;
    const { x, z } = me ?? this.camera.position;
    for (const u of this.battleUnits) {
      if (!u.alive) continue;
      const d = Math.hypot(u.x - x, u.z - z);
      if (u.target?.alive && Math.hypot(u.target.x - u.x, u.target.z - u.z) < 4) { busy++; if (d < 16) near++; }
      if (u.mounted && !u.isPlayer && d < 30 && riders < 4 && Math.hypot(u.vx, u.vz) > 3) { riders++; audio.fx('hoof', { vol: 0.34, x: u.x, z: u.z, delay: riders * 0.055 }); audio.fx('hoof', { vol: 0.28, x: u.x, z: u.z, delay: 0.12 + riders * 0.055 }); }
    }
    const fresh = Math.max(0, 1 - (this.battleTime - this.lastContact) / 7);
    const fear = me?.alive ? Math.max(0, 1 - me.hp / me.maxHp / 0.45) * 0.25 : 0;
    const heat = this.deploying ? 0.1 : Math.min(1, 0.16 + fresh * 0.26 + Math.min(0.42, near * 0.09) + Math.min(0.2, busy / 90) + riders * 0.03 + fear);
    music.heat = heat;
    audio.setDin(Math.min(1, busy / 40) * (0.35 + fresh * 0.65));
    // Now and then a line in the thick of it roars
    if (busy > 14 && this.elapsed > this.roarAt) { this.roarAt = this.elapsed + 11 + Math.random() * 14; this.shout(Math.random() < 0.5 ? 'ally' : 'enemy', 0.42, 0); }
  }

  private feed(a: BattleUnit | null, t: BattleUnit, weapon: string, outcome: BattleKillFeedItem['outcome']): void {
    if (outcome !== 'unhorsed') {
      audio.fx('fall', { vol: 0.62, x: t.x, z: t.z, delay: 0.32 });
      if (Math.random() < 0.5) audio.fx('grunt', { vol: 0.5, rate: 0.9, x: t.x, z: t.z });
      if (t.isHero && !t.isPlayer) { music.sting(t.side === 'enemy'); this.shout(t.side === 'enemy' ? 'ally' : 'enemy', 0.8, 0.5); }
    } else { audio.fx('neigh', { vol: 0.6, x: t.x, z: t.z }); audio.fx('fall', { vol: 0.7, rate: 0.85, x: t.x, z: t.z, delay: 0.25 }); }
    this.battleKillFeed.unshift({ id: this.nextEventId++, attacker: a?.name ?? '@hud.ballista', victim: t.name, weapon, side: t.side === 'enemy' ? 'ally' : 'enemy', outcome, byPlayer: !!a?.isPlayer });
    if (this.battleKillFeed.length > 6) this.battleKillFeed.pop();
  }

  /** Mild separation so crowds never stack into one blob. */
  private separate(dt: number): void {
    const k = Math.min(1, dt * 6);
    for (const a of this.battleUnits) {
      if (!a.alive) continue;
      const push = (b: BattleUnit): void => {
        if (b.id <= a.id || !b.alive || Math.abs(a.lift - b.lift) > 2.5) return;
        const gap = (a.mounted ? 1.05 : 0.5) + (b.mounted ? 1.05 : 0.5);
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > gap * gap || d2 < 1e-6) return;
        const d = Math.sqrt(d2);
        const f = ((gap - d) / d) * 0.5 * k;
        if (!a.isPlayer) { a.x -= dx * f; a.z -= dz * f; }
        if (!b.isPlayer) { b.x += dx * f; b.z += dz * f; }
      };
      const r = a.mounted ? 2.1 : 1.6;
      this.grids.ally.near(a.x, a.z, r, push);
      this.grids.enemy.near(a.x, a.z, r, push);
    }
  }

  /** Arena ring, or the decks the crews stand on. */
  private confine(u: BattleUnit): void {
    if (this.battleSetup?.stage === 'keep') { u.x = THREE.MathUtils.clamp(u.x, -HALL.x + 1, HALL.x - 1); u.z = THREE.MathUtils.clamp(u.z, -HALL.z + 1, HALL.z - 1); return; }
    if (this.battleSetup?.ground) { u.x = THREE.MathUtils.clamp(u.x, -SCUFFLE.x + 0.6, SCUFFLE.x - 0.6); u.z = THREE.MathUtils.clamp(u.z, -SCUFFLE.z + 0.6, SCUFFLE.z - 0.6); return; }
    if (this.battleSetup?.type === 'arena') {
      const r = Math.hypot(u.x, u.z);
      if (r > 28) {
        u.x = (u.x / r) * 28;
        u.z = (u.z / r) * 28;
      }
      return;
    }
    if (this.battleSetup?.type !== 'naval' || !this.navalPlayerShip || !this.navalEnemyShip) return;
    const own = u.side === 'ally' ? this.navalPlayerShip : this.navalEnemyShip;
    const clampTo = (ship: THREE.Object3D): { x: number; z: number; d: number } => {
      const c = Math.cos(ship.rotation.y);
      const s = Math.sin(ship.rotation.y);
      const rx = u.x - ship.position.x;
      const rz = u.z - ship.position.z;
      const lz = THREE.MathUtils.clamp(rx * s + rz * c, -5.2, 5.8);
      const half = 1.45 * (1 - Math.pow(Math.abs(lz) / 7.2, 2.4));
      const lx = THREE.MathUtils.clamp(rx * c - rz * s, -half, half);
      const x = ship.position.x + lx * c + lz * s;
      const z = ship.position.z - lx * s + lz * c;
      return { x, z, d: Math.hypot(x - u.x, z - u.z) };
    };
    let best = clampTo(own);
    if (this.shipsLocked()) {
      const other = clampTo(own === this.navalPlayerShip ? this.navalEnemyShip : this.navalPlayerShip);
      if (other.d < best.d) best = other;
    }
    u.x = best.x;
    u.z = best.z;
  }

  private shipsLocked(): boolean {
    return this.navalBoarded && !!this.navalPlayerShip && !!this.navalEnemyShip && this.navalPlayerShip.position.distanceTo(this.navalEnemyShip.position) < RAM_DISTANCE + 0.4;
  }

  /** Naval steering, hull ramming, and closing the gap for boarders. The crew rides along. */
  private tickNaval(dt: number, steer: number): void {
    if (!this.navalBoarded && this.navalPlayerShip && this.navalEnemyShip) {
      this.navalVolley -= dt;
      if (this.navalVolley <= 0) {
        this.navalVolley = 6;
        this.deckVolley(this.navalEnemyShip, this.navalPlayerShip, 'enemy');
        const hurt = Math.max(4, Math.round(16 * (this.battleStart?.ship?.damageTaken ?? 1)));
        this.navalPlayerHp = Math.max(0, this.navalPlayerHp - hurt);
        this.pushTelemetry('tel.hullHit', { n: hurt }, 'negative');
        // A crippled hull cannot run: the enemy closes and boards
        if (this.navalPlayerHp <= 0) { this.navalBoarded = true; this.pushTelemetry('tel.crippled', undefined, 'negative'); }
      }
    }
    const ship = this.navalPlayerShip;
    const foe = this.navalEnemyShip;
    if (!ship || !foe) return;
    const swift = THREE.MathUtils.clamp((this.battleStart?.ship?.speed ?? 6) / 6, 0.7, 1.5);
    const targetSpd = (this.navalSailMode === 'full' ? 8.5 : this.navalSailMode === 'half' ? 5.0 : this.navalSailMode === 'oars' ? 3.8 : 0) * swift;
    this.navalShipSpeed = THREE.MathUtils.damp(this.navalShipSpeed, targetSpd, 1.8, dt);
    const px = ship.position.x;
    const pz = ship.position.z;
    const yaw0 = ship.rotation.y;
    const dist = ship.position.distanceTo(foe.position);
    if (!this.navalBoarded) {
      ship.rotation.y -= steer * dt * 0.7;
      ship.position.x += Math.sin(ship.rotation.y) * this.navalShipSpeed * dt;
      ship.position.z += Math.cos(ship.rotation.y) * this.navalShipSpeed * dt;
      if (dist < RAM_DISTANCE && this.navalShipSpeed > 3.5) {
        const blow = Math.round(65 * (this.battleStart?.ship?.ram ?? 1));
        this.navalEnemyHp = Math.max(0, this.navalEnemyHp - blow);
        this.navalShipSpeed = 0;
        this.navalBoarded = true;
        this.battleShake = 0.65;
        audio.playGateThud();
        const mx = (ship.position.x + foe.position.x) / 2;
        const mz = (ship.position.z + foe.position.z) / 2;
        this.particles.sparks(mx, 1.6, mz, 18);
        this.particles.puff(mx, 0.6, mz, 1.6, 6);
        this.lastContact = this.battleTime;
        this.pushTelemetry('tel.ram', { n: blow }, 'gold');
      }
    } else {
      this.navalShipSpeed = 0;
      if (dist > RAM_DISTANCE) {
        // A crippled enemy is grappled and hauled in before the crews cross
        const want = Math.atan2(foe.position.x - px, foe.position.z - pz);
        ship.rotation.y += Math.atan2(Math.sin(want - ship.rotation.y), Math.cos(want - ship.rotation.y)) * (1 - Math.exp(-dt * 2));
        ship.position.x += ((foe.position.x - px) / dist) * 4.5 * dt;
        ship.position.z += ((foe.position.z - pz) / dist) * 4.5 * dt;
      }
    }
    // Canvas set: hauled up to the yard for oars, furling and boarding, so the deck stays in view
    const set = this.navalBoarded ? 0.14 : this.navalSailMode === 'full' ? 1 : this.navalSailMode === 'half' ? 0.45 : 0.14;
    [ship, foe].forEach((s, i) => {
      const sail = s.getObjectByName('sail');
      const want = i === 0 || this.navalBoarded ? set : 1;
      if (sail?.userData.lateen) sail.visible = want > 0.2;
      else if (sail) sail.scale.y = THREE.MathUtils.damp(sail.scale.y, want, 2.5, dt);
    });
    const turn = ship.rotation.y - yaw0;
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    this.battleUnits.forEach((u) => {
      if (u.side !== 'ally' || !u.alive || this.shipsLocked()) return;
      const rx = u.x - px;
      const rz = u.z - pz;
      u.x = ship.position.x + rx * c + rz * s;
      u.z = ship.position.z - rx * s + rz * c;
    });
    ship.rotation.z = Math.sin(this.elapsed * 1.6) * 0.022;
    foe.rotation.z = Math.cos(this.elapsed * 1.4) * 0.022;
    // Bow wave
    if (this.navalShipSpeed > 1.5 && Math.random() < dt * 14) {
      const f = 6.6;
      this.particles.puff(ship.position.x + Math.sin(ship.rotation.y) * f, 0.1, ship.position.z + Math.cos(ship.rotation.y) * f, 0.7);
    }
  }

  /** The ram rolls to the gate and works it down; without one the gate falls only to axes and engines. */
  private tickGate(dt: number): void {
    if (!this.siegeRamMesh?.visible || (this.siegeGateHp <= 0 && this.innerHp <= 0)) return;
    // Outer gate first, then on across the courtyard to the inner one
    const stop = (this.siegeGateHp > 0 ? WALL_Z : INNER_Z) + 3.8;
    if (this.siegeRamZ > stop) {
      // It rolls only while there are men about to push it
      const crew = this.battleUnits.some((u) => u.alive && u.side === this.stormer && !u.fleeing && Math.hypot(u.x, u.z - this.siegeRamZ) < 14) || this.siegeRamZ > 5;
      if (crew) this.siegeRamZ -= dt * 1.65;
      this.siegeRamMesh.position.set(0, this.sampleBattleY(0, this.siegeRamZ), this.siegeRamZ);
      return;
    }
    const swing = Math.sin(this.elapsed * 2.5);
    if (this.siegeRamLog) this.siegeRamLog.position.z = -swing * 0.95;
    if (swing > 0.96 && !this.ramSwung) this.hurtGate(42 * (1 + (this.stormer === 'ally' ? this.battleStart?.perk('siege_hp') ?? 0 : 0)));
    this.ramSwung = swing > 0.96;
  }
  private strikeGate(u: BattleUnit, w: WeaponProfile): void {
    const line = this.siegeGateHp > 0 ? WALL_Z : INNER_Z;
    if ((this.siegeGateHp <= 0 && this.innerHp <= 0) || Math.abs(u.x) > 3.4 || u.z > line + 3.4 || u.z < line) return;
    this.hurtGate(w.raw * 0.12 * w.shieldBonus);
  }
  private hurtGate(n: number): void {
    const outer = this.siegeGateHp > 0;
    if (!this.siegeGateMesh || (!outer && this.innerHp <= 0)) return;
    this.lastContact = this.battleTime;
    const dealt = n * (1 + (this.stormer === 'ally' ? this.battleStart?.perk('gate_dmg') ?? 0 : 0));
    const z = outer ? WALL_Z : INNER_Z;
    const left = Math.max(0, (outer ? this.siegeGateHp : this.innerHp) - dealt);
    if (outer) this.siegeGateHp = left;
    else this.innerHp = left;
    this.battleShake = Math.max(this.battleShake, n > 20 ? 0.3 : 0.05);
    audio.playGateThud(0, z);
    if (!left) music.sting(this.home.ally > 0);
    this.particles.sparks(0, 2.2, z, n > 20 ? 10 : 3);
    if (left > 0) return;
    if (outer) this.siegeGateMesh.visible = false;
    else if (this.innerGate) this.innerGate.visible = false;
    this.particles.puff(0, 1.4, z, 2, 14);
    this.pushTelemetry(outer ? 'tel.breach' : 'tel.innerDown', undefined, this.stormer === 'ally' ? 'gold' : 'negative');
  }

  // ==================== POSING ====================
  private slopeAt(x: number, z: number, yaw: number): number {
    const fx = Math.sin(yaw) * 0.7;
    const fz = Math.cos(yaw) * 0.7;
    return Math.atan2(this.sampleBattleY(x + fx, z + fz) - this.sampleBattleY(x - fx, z - fz), 1.4);
  }

  /** Hands the simulated state to the rig: foot speed, facing, guard, slope and level of detail. */
  private poseUnit(u: BattleUnit, dt: number, cheering = false): void {
    const rig = u.rig;
    if (!u.alive) return;
    if (u.act) { u.act.t += dt; if (u.act.t >= u.act.len) u.act = null; }
    if (u.pushX !== 0 || u.pushZ !== 0) {
      const k = 1 - Math.exp(-dt * 12);
      u.x += u.pushX * k;
      u.z += u.pushZ * k;
      u.pushX *= 1 - k;
      u.pushZ *= 1 - k;
      if (Math.abs(u.pushX) + Math.abs(u.pushZ) < 0.01) { u.pushX = 0; u.pushZ = 0; }
      this.confine(u);
    }
    u.lift = THREE.MathUtils.damp(u.lift, this.liftOf(u), 7, dt || 0.016);
    if (this.frameNo < 3) u.lift = this.liftOf(u);
    const ground = this.sampleBattleY(u.x, u.z) + u.lift;
    const hop = u.isPlayer && this.jumpTimer > 0 ? this.jumpTimer / 0.72 : 0;
    u.y = ground;
    const m = u.motion;
    m.distance = Math.hypot(this.camera.position.x - u.x, this.camera.position.y - u.y, this.camera.position.z - u.z);
    if (!rig) { this.poseRanker(u, dt, cheering); return; }
    if (u.alive) {
      rig.root.position.set(u.x, ground + 4 * hop * (1 - hop) * (rig.mounted ? 0.85 : 0.6), u.z);
      u.rear = Math.max(0, u.rear - dt);
      rig.root.rotation.set(rig.mounted ? -Math.sin(Math.min(1, u.rear / 0.85) * Math.PI) * 0.42 : 0, u.yaw, 0, 'YXZ');
      const fwd = u.vx * Math.sin(u.yaw) + u.vz * Math.cos(u.yaw);
      const left = u.vx * Math.cos(u.yaw) - u.vz * Math.sin(u.yaw);
      m.speed = Math.hypot(u.vx, u.vz) / rig.root.scale.x;
      m.angle = Math.atan2(left, fwd);
      if (dt > 0) m.yawRate = THREE.MathUtils.damp(m.yawRate, Math.atan2(Math.sin(u.yaw - u.lastYaw), Math.cos(u.yaw - u.lastYaw)) / dt, 12, dt);
      u.lastYaw = u.yaw;
      m.blocking = (u.isPlayer && this.playerBlocking && this.battleRunning) || u.guardTimer > 0 || (!u.isPlayer && this.battleRunning && !u.pending && u.shieldHp > 0 && this.squads[u.side][u.squad].formation === 'shield_wall' && this.squads[u.side][u.squad].order !== 'charge');
      m.stunned = u.stunTimer > 0.3;
      m.airborne = hop > 0;
      m.cheering = cheering;
      m.slope = m.distance < 45 ? this.slopeAt(u.x, u.z, u.yaw) : 0;
    }
    rig.update(dt, m);

    // Hoof and boot dust, timed to the footfalls
    if (u.alive && this.battleSetup?.type !== 'naval' && m.distance < 55) {
      const phase = rig.gaitPhase;
      const beat = Math.floor(phase * 2);
      if (beat !== u.gaitPhase && m.speed > (rig.mounted ? 3 : 4.6)) {
        const back = rig.mounted ? 0.7 : 0.15;
        this.particles.puff(u.x - Math.sin(u.yaw) * back, ground, u.z - Math.cos(u.yaw) * back, rig.mounted ? Math.min(1, m.speed / 9) : 0.28);
      }
      u.gaitPhase = beat;
    }
  }

  /** The same state, written for the instanced ranks. */
  private poseRanker(u: BattleUnit, dt: number, cheering: boolean): void {
    const m = u.man;
    const speed = Math.hypot(u.vx, u.vz);
    const far = u.motion.distance;
    m.x = u.x; m.y = u.y; m.z = u.z; m.yaw = u.yaw;
    m.mounted = u.mounted;
    m.loco = crowdLoco(speed, u.mounted);
    m.phase += gaitStep(m.loco, speed, dt) * (Math.cos(Math.atan2(u.vx, u.vz) - u.yaw) < -0.2 ? -1 : 1);
    m.pitch = u.mounted && far < 60 ? -this.slopeAt(u.x, u.z, u.yaw) : 0;
    const wall = u.shieldHp > 0 && this.squads[u.side][u.squad].formation === 'shield_wall' && this.squads[u.side][u.squad].order !== 'charge';
    const act: CrowdAct | null = cheering ? 'Cheer' : u.act ? u.act.name : u.motion.couched ? 'Couch' : u.guardTimer > 0 || wall ? 'ShieldBlock' : null;
    m.weight = THREE.MathUtils.damp(m.weight, act ? 1 : 0, act ? 16 : 9, dt);
    if (act) { m.act = act; m.at = cheering ? this.elapsed * 0.9 + (u.id % 10) / 10 : u.act ? Math.min(1, u.act.t / u.act.len) : 0.5; }
    else if (m.weight < 0.03) { m.act = null; m.weight = 0; }
    this.drawMan(m, u.side);
    if (u.mounted && speed > 3 && far < 70 && Math.random() < dt * 2.2) this.particles.puff(u.x, u.y, u.z, 0.6);
  }

  /** Takes the fallen and fled off the roll at once, and lets loose horses run clear of the fight. */
  private tickFallen(dt: number): void {
    const list = this.battleUnits;
    let n = 0;
    for (let i = 0; i < list.length; i++) {
      const u = list[i];
      if (u.alive || u.id === this.playerUnitId) { list[n++] = u; continue; }
      if (u.fled) this.retire(u);
    }
    list.length = n;
    if (this.warmQueue.length) this.warmQueue.shift()!();
    const cam = this.camera.position;
    for (let i = this.strays.length - 1; i >= 0; i--) {
      const s = this.strays[i];
      s.t += dt;
      const p = s.horse.root.position;
      s.speed = THREE.MathUtils.damp(s.speed, s.t < 2.2 ? 7.5 : 5, 1.5, dt);
      // Curve away from the press of bodies, towards the open edge of the field
      const out = Math.atan2(p.x || 1, p.z);
      s.yaw += THREE.MathUtils.clamp(Math.atan2(Math.sin(out - s.yaw), Math.cos(out - s.yaw)), -1, 1) * 0.8 * dt;
      p.x += Math.sin(s.yaw) * s.speed * dt;
      p.z += Math.cos(s.yaw) * s.speed * dt;
      p.y = this.sampleBattleY(p.x, p.z);
      s.horse.root.rotation.y = s.yaw;
      s.horse.update(dt, s.speed, this.slopeAt(p.x, p.z, s.yaw));
      const away = Math.hypot(p.x - cam.x, p.z - cam.z);
      _ball.center.set(p.x, p.y + 1.1, p.z);
      // Gone once he is far off, past the edge, or simply out of sight; never more than six at once
      const gone = away > 75 || Math.max(Math.abs(p.x), Math.abs(p.z)) > this.half + 14 || (s.t > 5 && !this.frustum.intersectsSphere(_ball)) || i < this.strays.length - 6;
      if (gone) { s.horse.dispose(); this.strays.splice(i, 1); }
    }
  }

  /** How far the chase camera steps aside so no ship's mast stands between it and the player. */
  private mastSidestep(player: BattleUnit, yaw: number, dist: number): number {
    if (this.battleSetup?.type !== 'naval') return 0;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    let side = 0;
    [this.navalPlayerShip, this.navalEnemyShip].forEach((ship) => {
      if (!ship) return;
      const dx = ship.position.x + Math.sin(ship.rotation.y) * MAST_Z - player.x;
      const dz = ship.position.z + Math.cos(ship.rotation.y) * MAST_Z - player.z;
      const behind = -(dx * sin + dz * cos);
      const across = -(dx * cos - dz * sin);
      if (behind < -0.4 || behind > dist + 1.5 || Math.abs(across) > 1.5) return;
      side = across > 0 ? -1.9 : 1.9;
    });
    return side;
  }

  private updateBattleCamera(dt: number, player?: BattleUnit): void {
    this.battleShake = Math.max(0, this.battleShake - dt * 2.2);
    this.kick.yaw = THREE.MathUtils.damp(this.kick.yaw, 0, 9, dt);
    this.kick.pitch = THREE.MathUtils.damp(this.kick.pitch, 0, 9, dt);
    const sx = (Math.random() - 0.5) * this.battleShake;
    const sy = (Math.random() - 0.5) * this.battleShake;
    if (!player) return;
    const firstPerson = this.battleCamMode === '1p' && player.alive;
    // The head is hidden only once the glide into the eyes is nearly done
    this.battleUnits.forEach((u) => { if (u.rig && u.alive) u.rig.setFirstPerson(firstPerson && u === player && this.camBlend > 0.75); });
    const yaw = this.battleCamYaw + this.kick.yaw;
    const pitch = this.battleCamPitch - this.kick.pitch;
    const dx = Math.sin(yaw) * Math.cos(pitch);
    const dy = -Math.sin(pitch);
    const dz = Math.cos(yaw) * Math.cos(pitch);
    const speed = Math.hypot(player.vx, player.vz);
    const cam = this.camera;
    const over = this.battleCamMode === 'overhead';
    const want = over ? LENS.overhead : LENS.foot + (player.mounted ? LENS.saddle : 0) + Math.min(LENS.rushMax, Math.max(0, speed - 4) * LENS.rushGain) + (this.drawTime > 0 ? LENS.aim : 0);
    if (Math.abs(cam.fov - want) > 0.05) { cam.fov = THREE.MathUtils.damp(cam.fov, want, LENS.damp, dt); cam.updateProjectionMatrix(); }
    const settled = this.camBlend >= 1;
    if (firstPerson) {
      if (player.rig) player.rig.headPosition(_v1);
      else _v1.set(player.x, player.y + 1.72, player.z);
      cam.position.set(_v1.x + Math.sin(yaw) * 0.12 + sx, _v1.y + 0.12 + sy, _v1.z + Math.cos(yaw) * 0.12);
      cam.lookAt(cam.position.x + dx * 10, cam.position.y + dy * 10, cam.position.z + dz * 10);
    } else if (over) {
      cam.position.set(player.x - Math.sin(yaw) * 24, player.y + 36, player.z - Math.cos(yaw) * 24);
      cam.lookAt(player.x + Math.sin(yaw) * 6, player.y, player.z + Math.cos(yaw) * 6);
    } else {
      // Over the right shoulder, so the crosshair stays clear of the hero's back
      const p = this.pivot;
      const wantSide = 0.62 + this.mastSidestep(player, yaw, 3.9);
      const wantY = player.y + (player.mounted ? 2.75 : 1.95);
      const jump = !settled || Number.isNaN(p.y) || Math.abs(p.y - wantY) > 3;
      p.side = jump ? wantSide : THREE.MathUtils.damp(p.side, wantSide, 7, dt);
      p.y = jump ? wantY : THREE.MathUtils.damp(p.y, wantY, 12, dt);
      const { side, y: ty } = p;
      const full = (player.mounted ? 5.6 : 3.9) * (this.drawTime > 0 ? 0.72 : 1);
      const at = (k: number): THREE.Vector3 => _v1.set(player.x - dx * k - Math.cos(yaw) * side + sx, ty - dy * k + sy, player.z - dz * k + Math.sin(yaw) * side);
      const dist = this.clearDistance(player, at, full);
      this.boom = settled ? THREE.MathUtils.damp(this.boom, dist, dist < this.boom ? 16 : 5, dt) : dist;
      cam.position.copy(at(this.boom));
      if (this.battleSetup?.type !== 'naval') cam.position.y = Math.max(cam.position.y, this.sampleBattleY(cam.position.x, cam.position.z) + 0.5);
      cam.lookAt(cam.position.x + dx * 10, cam.position.y + dy * 10, cam.position.z + dz * 10);
    }
    if (settled) return;
    // Glide between viewpoints instead of cutting
    this.camBlend = Math.min(1, this.camBlend + dt / 0.55);
    const e = this.camBlend * this.camBlend * (3 - 2 * this.camBlend);
    _v2.copy(cam.position);
    _q1.copy(cam.quaternion);
    cam.position.lerpVectors(this.camFrom.p, _v2, e);
    cam.quaternion.slerpQuaternions(this.camFrom.q, _q1, e);
  }
  /** Shortens the boom until neither hill nor curtain wall stands between the lens and the player. */
  private clearDistance(player: BattleUnit, at: (k: number) => THREE.Vector3, full: number): number {
    const type = this.battleSetup?.type;
    if (type === 'naval') return full;
    const up = this.onWalk(player);
    for (let k = 0.8; k <= full; k += 0.4) {
      const p = at(k);
      const hill = p.y < this.sampleBattleY(p.x, p.z) + 0.25;
      const behind = (line: number): boolean => (player.z > line ? p.z < line + 1.3 : p.z > line - 1.3);
      const wall = type === 'siege' && Math.abs(p.x) < 40 && !up && p.y < player.y + 7 && (behind(WALL_Z) || (this.home.ally < 0 && behind(INNER_Z)));
      const ring = type === 'arena' && (this.battleSetup?.ground ? Math.abs(p.x) > SCUFFLE.x + 2.6 || Math.abs(p.z) > SCUFFLE.z + 2.6 : Math.hypot(p.x, p.z) > 30.5);
      if (hill || wall || ring) return Math.max(0.7, k - 0.5);
    }
    return full;
  }

  private pushTelemetry(k: string, p: Msg['p'], tone: BattleTelemetryEvent['tone']): void {
    this.battleTelemetry.unshift({ id: this.nextEventId++, msg: { k, p }, tone });
    if (this.battleTelemetry.length > 6) this.battleTelemetry.pop();
  }

  private emitBattleSnapshot(): void {
    if (!this.onBattleSnapshot || !this.battleSetup) return;
    const player = this.battleUnits.find((u) => u.id === this.playerUnitId);
    this.damagePopups = this.damagePopups.filter((d) => d.until > this.elapsed);
    const aim = player ? this.enemyInSight(player) : null;
    this.watched = aim?.unit ?? (player ? this.friendInSight(player) : null);
    const seen = this.watched;
    const allyAlive = this.battleUnits.filter((u) => u.side === 'ally' && u.alive).length;
    const enemyAlive = this.battleUnits.filter((u) => u.side === 'enemy' && u.alive).length;
    const setup = this.battleSetup;
    const naval = setup.type === 'naval';
    const siege = setup.type === 'siege';
    const w = player ? this.weaponOf(player) : null;
    const lead = player ? this.squads.ally[this.selectedSquad === 'all' ? 'infantry' : this.selectedSquad] : null;
    const incoming = player ? this.battleUnits.find((u) => u.alive && u.telegraph && u.target === player && Math.hypot(u.x - player.x, u.z - player.z) < 4.5) : undefined;
    const list = (m: Map<string, number>): PartyTroopStack[] => [...m].map(([troopId, count]) => ({ troopId, count, wounded: 0 }));
    this.onBattleSnapshot({
      running: this.battleRunning, type: setup.type, title: setup.title, outcome: this.battleOutcome,
      allyPower: Math.round(this.powerOf('ally')), enemyPower: Math.round(this.powerOf('enemy')), phase: this.phase, allyMorale: Math.round(this.morale.ally), enemyMorale: Math.round(this.morale.enemy),
      weapons: player ? player.profile.weapons.map((x, i) => ({ name: this.weaponName({ ...player, weapon: i }, x), ammo: player.ammo[i], maxAmmo: x.ammo, kind: x.kind })) : [],
      heading: this.battleCamYaw,
      blips: this.battleUnits.filter((u, i, l) => u.alive && u !== player && (l.length < 260 || i % Math.ceil(l.length / 200) === 0)).map((u) => ({ x: u.x - (player?.x ?? 0), z: u.z - (player?.z ?? 0), side: u.side })),
      casualties: { ally: list(this.downed.own), enemy: list(this.downed.enemy) },
      allyTotal: allyAlive + this.waves.waiting('ally'), allyAlive, allyReserve: this.waves.waiting('ally'), enemyTotal: enemyAlive + this.waves.waiting('enemy'), enemyAlive, enemyReserve: this.waves.waiting('enemy'),
      stagePhase: this.waves.phase, battleSize: this.waves.size, wave: this.wave && this.wave.until > this.elapsed ? this.wave : null, deploying: this.deploying, stage: setup.type === 'siege' ? setup.stage ?? 'walls' : setup.stage,
      divisions: this.deploying ? this.divisionTable() : undefined, innerHp: this.walls ? Math.round(this.innerHp) : undefined, gateMine: this.walls && this.stormer === 'enemy',
      playerHp: player?.hp ?? 0, playerMaxHp: player?.maxHp ?? 100, mountHp: player?.mountHp ?? 0, mountMaxHp: player?.mountMaxHp ?? 0, isMounted: !!player?.mounted, shieldHp: player?.shieldHp ?? 0, shieldMaxHp: player?.shieldMaxHp ?? 0,
      ammo: player ? player.ammo[player.weapon] ?? 0 : 0, maxAmmo: w?.ammo ?? 0, activeWeaponSlot: player?.weapon ?? 0, activeWeaponName: player && w ? this.weaponName(player, w) : '', weaponMode: w?.twoHanded ? '2h' : '1h',
      cameraMode: this.battleCamMode, selectedSquad: this.selectedSquad, currentOrder: lead?.order ?? 'charge', currentFormation: lead?.formation ?? 'line', slowMo: this.slowMo, wind: { x: this.windX, z: this.windZ }, commanding: this.commanding, paused: this.paused,
      orders: Object.fromEntries(SQUADS.map((q) => [q, this.squads.ally[q].order])), picked: [...this.picked], delegated: [...this.delegated], squadSize: this.squadSizes(), mode: player ? this.gripOf(player) : 'swing', modes: player ? this.grips(player).length : 1, locked: this.lockId !== null, walking: this.walking, crouching: this.crouching, sheathed: this.sheathed, fast: this.fast,
      names: this.showNames, use: player?.alive ? this.useOf(player)?.what ?? null : null, serving: this.serving ? Math.max(0, this.serving.ready - this.battleTime) : undefined,
      playerDown: this.heroDown, spectatingName: player?.name ?? '', holdFire: this.fireHeld,
      gateHp: siege ? Math.round(this.siegeGateHp) : undefined, gateMaxHp: siege ? this.siegeGateMaxHp : undefined,
      shipSpeedPct: naval ? Math.round((this.navalShipSpeed / 8.5) * 100) : undefined, shipSailMode: naval ? this.navalSailMode : undefined, enemyShipHp: naval ? this.navalEnemyHp : undefined, playerShipHp: naval ? this.navalPlayerHp : undefined, playerShipMax: naval ? this.navalPlayerMax : undefined, volleyIn: naval ? Math.max(0, this.volleyReady - this.elapsed) : undefined,
      killFeed: [...this.battleKillFeed], telemetry: [...this.battleTelemetry], playerKills: this.playerKills, activeUnitCount: allyAlive + enemyAlive, fps: Math.round(this.liveFps), drawCalls: this.drawCalls,
      attackDir: this.lastAttackTimer > 0 ? this.lastAttackDir ?? undefined : undefined, isBlocking: this.playerBlocking, blockDir: this.playerBlocking ? this.playerGuard ?? 'up' : undefined, incomingDir: incoming?.telegraph ?? undefined,
      crosshairHit: this.hitmark && this.hitmark.until > this.elapsed ? this.hitmark.kind : undefined, isCouchedLance: !!player?.motion.couched,
      isDrawingRanged: this.drawTime > 0, rangedSpread: w?.ranged && player ? missileSpread(w.skill, Math.hypot(player.vx, player.vz) > 1.2, player.mounted) * (this.drawTime > 0 ? this.aimSteady() : 2.6) : undefined,
      targetName: seen?.name, targetSide: seen?.side, targetDistance: seen && player ? Math.hypot(seen.x - player.x, seen.z - player.z) : undefined, targetHp: seen ? seen.hp / seen.maxHp : undefined, damagePopups: this.damagePopups.map(({ until: _until, ...d }) => d),
    });
  }

  private divisionTable(): NonNullable<BattleSnapshot['divisions']> {
    const all = [...this.battleUnits.filter((u) => u.side === 'ally' && u.def && !u.isPlayer && !u.captain).map((u) => u.def!), ...this.waves.sides.ally.queue.map((m) => m.def)];
    return SQUADS.map((q) => {
      const troops = new Map<string, number>();
      all.forEach((d) => { if (this.divisionOf(d, 'ally') === q) troops.set(d.id, (troops.get(d.id) ?? 0) + 1); });
      return { squad: q, count: [...troops.values()].reduce((a, b) => a + b, 0), formation: this.squads.ally[q].formation, captain: this.captains[q] ?? null, troops: [...troops].map(([troopId, count]) => ({ troopId, count })) };
    });
  }

  /** Closest living enemy inside a narrow cone ahead of the camera. */
  private enemyInSight(player: BattleUnit): { unit: BattleUnit; distance: number } | null {
    let best: { unit: BattleUnit; distance: number } | null = null;
    this.battleUnits.forEach((u) => {
      if (u.side === 'ally' || !u.alive) return;
      const dx = u.x - player.x;
      const dz = u.z - player.z;
      const d = Math.hypot(dx, dz);
      const facing = (dx * Math.sin(this.battleCamYaw) + dz * Math.cos(this.battleCamYaw)) / Math.max(0.1, d);
      if (d < 40 && facing > 0.965 && (!best || d < best.distance)) best = { unit: u, distance: d };
    });
    return best;
  }

  /** With no enemy before him, the comrade the hero is plainly looking at. */
  private friendInSight(player: BattleUnit): BattleUnit | null {
    let best: BattleUnit | null = null;
    let near = 14;
    const sin = Math.sin(this.battleCamYaw);
    const cos = Math.cos(this.battleCamYaw);
    for (const u of this.battleUnits) {
      if (u.side !== 'ally' || !u.alive || u === player) continue;
      const dx = u.x - player.x;
      const dz = u.z - player.z;
      const d = Math.hypot(dx, dz);
      if (d < near && d > 1 && (dx * sin + dz * cos) / d > 0.985) { best = u; near = d; }
    }
    return best;
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.input.dispose();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDownB);
    window.removeEventListener('pointermove', this.onPointerMoveB);
    window.removeEventListener('pointerup', this.onPointerUpB);
    window.removeEventListener('pointercancel', this.onPointerCancelB);
    dom.removeEventListener('wheel', this.onWheelB);
    dom.removeEventListener('contextmenu', this.onContextMenuB);
    dom.removeEventListener('webglcontextlost', this.onContextLostB);
    dom.removeEventListener('webglcontextrestored', this.onContextRestoredB);
    this.clearModeScene();
    this.rigs.dispose();
    this.particles.dispose();
    this.post?.dispose();
    this.lighting.dispose();
    this.foliage.dispose();
    this.kit.dispose();
    this.terrainArrays.albedo.dispose();
    this.terrainArrays.detail.dispose();
    this.surfaces.detail.dispose();
    this.surfaces.albedo.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
