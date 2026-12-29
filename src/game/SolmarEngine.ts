import * as THREE from 'three';
import { audio } from '../core/audio';
import { InputManager, cycleCameraMode } from '../core/inputManager';
import { CULTURES, TROOPS } from '../data/cultures';
import type {
  ActiveBattleSetup,
  AttackDir,
  BannerConfig,
  BattleKillFeedItem,
  BattleSnapshot,
  BattleTelemetryEvent,
  BiomeType,
  CameraMode,
  CampaignState,
  CultureId,
  FormationType,
  GameSettings,
  OrderType,
  SquadGroup,
  TimeMood,
  TroopDef,
} from '../data/types';
import {
  SEA_LEVEL,
  WORLD_HALF_SIZE,
  getBattleTerrainHeight,
  getCampaignBiome,
  getCampaignHeight,
} from '../data/world';
import { AT_REST, CharacterRigManager, type CharacterRig, type Motion, type SoldierOptions, type StrayHorse } from './CharacterRigManager';
import { FoliageLibrary, mergeStatic, scatter, type Placement } from './Foliage';
import type { GlbLibrary } from './GlbAssets';
import { GrassSystem, MAX_BENDERS, type GrassBender, type GrassField } from './GrassSystem';
import { IS_SOFTWARE_GL, SceneLighting, resolveGraphics, type QualitySpec } from './lighting';
import { worldUniforms } from './materials';
import {
  PropKit,
  buildArenaStands,
  buildCitadel,
  buildSettlementMiniature,
  buildShipMesh,
  buildSiegeCastle,
  buildSmithyInterior,
  buildSmithyWeaponPreview,
  buildStandard,
} from './models';
import { fbm, smoothstep } from './noise';
import { CombatParticles, createDustMotes } from './Particles';
import { PostPipeline } from './PostPipeline';
import { createCharacterSurfaceArray, createTerrainArrays, type TerrainArrays } from './SurfaceArrays';
import { buildTerrainGeometry, createTerrainMaterial } from './TerrainMaterial';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import { WaterSurface } from './WaterSurface';

export type EngineMode = 'menu' | 'studio' | 'dialogue' | 'forge' | 'campaign' | 'battle';

interface BattleUnit {
  id: number;
  name: string;
  side: 'ally' | 'enemy';
  isPlayer: boolean;
  troopDef: TroopDef;
  squad: Exclude<SquadGroup, 'all'>;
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
  mountHp: number;
  mountMaxHp: number;
  shieldHp: number;
  shieldMaxHp: number;
  ammo: number;
  maxAmmo: number;
  alive: boolean;
  stunTimer: number;
  attackCooldown: number;
  /** Blow or shot released when the animation reaches its active moment. */
  pending: { t: number; release: () => void } | null;
  /** Keeps the shield raised briefly after a deflection. */
  guardTimer: number;
  pushX: number;
  pushZ: number;
  gaitPhase: number;
  fallTimer: number;
  order: OrderType;
  targetX: number;
  targetZ: number;
  targetUnitId: number | null;
}

interface Projectile {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  side: 'ally' | 'enemy';
  damage: number;
  life: number;
  ownerName: string;
}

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
const _forward = new THREE.Vector3(0, 0, 1);
const _one = new THREE.Vector3(1, 1, 1);
const _size = new THREE.Vector2();

const PROJECTILES = 48;
/** Lamps, windows and torches: how strongly they burn at each hour. */
const LAMP_GLOW: Record<TimeMood, number> = { daylight: 0.1, golden: 0.6, sunset: 2.6, night: 6, dawn: 1.4 };
const NEAR_DISTANCE: Record<QualitySpec['tier'], number> = { low: 8, medium: 12, high: 17, ultra: 25 };
/** Hull centre distance at which the bows meet. */
/** Mast position along the hull, as built in buildShipMesh. */
const MAST_Z = 0.3;
const RAM_DISTANCE = 11.6;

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
const LOOK: Record<'meadow' | 'forest' | 'desert' | 'snow' | 'mountain' | 'coast', BiomeLook> = {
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

export class SolmarEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  private surfaces: THREE.Texture;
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
  private dragDist = 0;
  private orbitYaw = 0.6;
  private orbitPitch = 0.55;
  private orbitDist = 38;
  private studioYaw = 0.35;
  private studioHeroGroup: THREE.Group | null = null;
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

  // Battle mode state
  private battleSetup: ActiveBattleSetup | null = null;
  private battleUnits: BattleUnit[] = [];
  private allyQueue: TroopDef[] = [];
  private enemyQueue: TroopDef[] = [];
  private allyCloth = '#7A2D2A';
  private enemyCloth = '#4A2622';
  private strays: Stray[] = [];
  private fallenMeshes: THREE.Object3D[] = [];
  private battleRunning = false;
  private battleOutcome: BattleSnapshot['outcome'] = 'ongoing';
  private battleCamMode: CameraMode = '3p';
  private battleCamYaw = Math.PI;
  private battleCamPitch = 0.25;
  private battleShake = 0;
  private hitstopTimer = 0;
  private jumpTimer = 0;
  private selectedSquad: SquadGroup = 'all';
  private currentFormation: FormationType = 'line';
  private currentOrder: OrderType = 'charge';
  private slowMo = false;
  private playerUnitId = 0;
  private activeWeaponSlot = 0;
  private weaponModeAlt = false;
  private lastAttackDir: AttackDir | null = null;
  private lastAttackTimer = 0;
  private playerBlocking = false;
  private battleKillFeed: BattleKillFeedItem[] = [];
  private battleTelemetry: BattleTelemetryEvent[] = [];
  private damagePopups: { id: number; amount: number; label: string; isMount?: boolean; until: number }[] = [];
  private nextEventId = 1;
  private playerKills = 0;
  private captivesTaken = 0;
  private lootGold = 0;
  private xpEarned = 0;
  private projectiles: Projectile[] = [];
  private arrowMesh: THREE.InstancedMesh | null = null;

  // Siege specific
  private siegeGateMesh: THREE.Object3D | null = null;
  private siegeRamMesh: THREE.Group | null = null;
  private siegeRamLog: THREE.Object3D | null = null;
  private siegeGateHp = 0;
  private siegeGateMaxHp = 500;
  private siegeRamZ = 34;

  // Naval specific
  private navalPlayerShip: THREE.Group | null = null;
  private navalEnemyShip: THREE.Group | null = null;
  private navalPlayerHp = 320;
  private navalEnemyHp = 300;
  private navalSailMode: 'furl' | 'half' | 'full' | 'oars' = 'half';
  private navalShipSpeed = 0;
  private navalBoarded = false;

  // Bound event listeners
  private onPointerDownB: (e: PointerEvent) => void;
  private onPointerMoveB: (e: PointerEvent) => void;
  private onPointerUpB: (e: PointerEvent) => void;
  private onWheelB: (e: WheelEvent) => void;
  private onContextMenuB: (e: MouseEvent) => void;
  private onContextLostB: (e: Event) => void;
  private onContextRestoredB: () => void;

  public contextLost = false;
  private disposed = false;

  constructor(container: HTMLElement, settings: GameSettings) {
    this.container = container;
    this.settings = settings;
    this.input = new InputManager();
    this.spec = resolveGraphics(settings);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !IS_SOFTWARE_GL,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.setPixelRatio(this.spec.dpr);
    this.renderer.shadowMap.enabled = !IS_SOFTWARE_GL;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      52,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.2,
      460
    );

    const aniso = IS_SOFTWARE_GL ? 1 : Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.textures = createProceduralTextures(aniso);
    this.surfaces = createCharacterSurfaceArray(aniso);
    this.terrainArrays = createTerrainArrays(aniso);
    this.kit = new PropKit(this.textures, this.spec.physical);
    this.foliage = new FoliageLibrary(this.textures);
    this.lighting = new SceneLighting(this.renderer, this.scene, this.camera);
    this.particles = new CombatParticles(this.scene);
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
    this.onWheelB = (e) => this.handleWheel(e);
    this.onContextMenuB = (e) => { e.preventDefault(); };
    this.onContextLostB = (e) => { e.preventDefault(); this.contextLost = true; };
    this.onContextRestoredB = () => { this.contextLost = false; };

    const dom = this.renderer.domElement;
    dom.style.touchAction = 'none';
    dom.addEventListener('pointerdown', this.onPointerDownB);
    window.addEventListener('pointermove', this.onPointerMoveB);
    window.addEventListener('pointerup', this.onPointerUpB);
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
  }): void {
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
    this.renderer.setPixelRatio(this.spec.dpr);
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
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  // ==================== GRAPHICS CONFIGURATION ====================
  private rigOptions(): { physical: boolean; nearDistance: number; forceProcedural: boolean } {
    return { physical: this.spec.physical, nearDistance: NEAR_DISTANCE[this.spec.tier], forceProcedural: this.settings.forceProcedural };
  }

  private configurePost(): void {
    const s = this.settings;
    const wanted = this.spec.post && (s.bloom || s.volumetricLight || s.colorGrading);
    const key = wanted ? `${this.spec.msaa}|${this.spec.raySteps}` : '';
    if (key === this.postKey) return;
    this.postKey = key;
    this.post?.dispose();
    this.post = wanted ? new PostPipeline(this.renderer, this.spec.msaa, this.spec.raySteps) : null;
  }

  private configureShadows(): void {
    this.lighting.configure(this.spec.cascades, this.spec.shadowSize, this.spec.shadowFar * this.shadowReach);
  }

  private setMood(mood: TimeMood, fogScale: number): void {
    this.sceneMood = mood;
    this.fogScale = fogScale;
    this.lighting.applyMood(mood, this.renderer, this.spec.fogDensity * fogScale);
    this.setLamps(mood);
  }

  private setLamps(mood: TimeMood): void {
    this.kit.glow.emissiveIntensity = LAMP_GLOW[mood];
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
    this.battleUnits = [];
    this.strays = [];
    this.fallenMeshes = [];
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
    this.renderer.renderLists.dispose();
    this.motes = null;
    this.blobs = null;
    this.campaignGroundMesh = null;
    this.campaignPlayerPawn = null;
    this.campaignPlayerShip = null;
    this.campaignTargetMarker = null;
    this.campaignPartyMeshes.clear();
    this.campaignSettlementGroups.clear();
    this.studioHeroGroup = null;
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
    this.battleRunning = mode === 'battle';
    this.clearModeScene();
    this.outdoor = outdoor;
    this.shadowReach = shadowReach;
    this.configureShadows();
  }

  /** Common end: every lit material joins the cascades, then shaders compile up front. */
  private finishScene(): void {
    if (!this.lighting.castsShadows) {
      const mat = new THREE.MeshBasicMaterial({ map: this.textures.contactShadow, transparent: true, depthWrite: false, opacity: 0.75, polygonOffset: true, polygonOffsetFactor: -2 });
      const geo = new THREE.PlaneGeometry(1, 1);
      geo.rotateX(-Math.PI / 2);
      this.blobs = new THREE.InstancedMesh(geo, mat, 128);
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
    this.grass = new GrassSystem(this.grassField, grassBlades, grassRadius);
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
    audio.setAmbientMode('wind');
    const path = (x: number, z: number): number => 1 - smoothstep(0.9, 2.6, Math.abs(x + 0.3 - Math.sin(z * 0.16) * 1.6));

    const ground = new THREE.Mesh(
      buildTerrainGeometry(190, this.spec.richTerrain ? 130 : 90, 1.7, menuGround, (x, z, _y, out) => {
        const d = Math.hypot(x, z);
        out[0] = 0;
        out[1] = 0;
        out[2] = smoothstep(22, 44, d) * 0.75;
        out[3] = z > -17 ? path(x, z) : 0;
      }),
      createTerrainMaterial(this.terrainArrays, { rich: this.spec.richTerrain, snowLine: 900, tile: 0.27 })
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

  // ==================== 2. STUDIO PREVIEW (Creation / Inventory / Character) ====================
  public buildStudioScene(culture: CultureId, clothColor?: string, helmetStyle: TroopDef['helmetStyle'] = 'spangen', weaponKind: TroopDef['weaponKind'] = 'sword_1h', mounted = false): void {
    this.beginScene('studio', false, 0.14);
    this.setMood('golden', 1);
    this.lighting.useInterior(0x1c1611, 0.09, 0.55);
    this.lighting.setSun(0xffd9a4, 3.6, [6, 8, 8]);
    this.lighting.rim.color.setHex(0xffb878);
    this.lighting.rim.intensity = 1.5;
    this.lighting.rim.position.set(-6, 6, -8);

    const { stone, brass } = this.kit.mats;
    const set = new THREE.Group();
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, y: number): THREE.Mesh => {
      const m = new THREE.Mesh(geo, mat);
      m.position.y = y;
      m.castShadow = true;
      set.add(m);
      return m;
    };
    const r = mounted ? 2.3 : 1.55;
    add(new THREE.CylinderGeometry(r, r + 0.12, 0.2, 48), stone, -0.1);
    add(new THREE.CylinderGeometry(r + 0.3, r + 0.45, 0.24, 48), stone, -0.32);
    add(new THREE.TorusGeometry(r + 0.02, 0.028, 10, 72), brass, -0.01).rotation.x = Math.PI / 2;
    add(new THREE.CircleGeometry(26, 40), stone, -0.44).rotation.x = -Math.PI / 2;
    this.modeRoot.add(mergeStatic(set));

    const hero = this.addActor({
      culture,
      clothColor: clothColor || CULTURES[culture].palette.clothTint,
      helmetStyle,
      weaponKind,
      mounted,
      armorTier: 4,
      skinToneIdx: 1,
      detailedPortrait: true,
    }, 0, 0, 0, 0.32);
    this.studioHeroGroup = hero.rig.root;
    this.studioYaw = 0.32;

    this.camera.position.set(0, mounted ? 1.9 : 1.35, mounted ? 5.2 : 3.65);
    this.camera.lookAt(0, mounted ? 1.35 : 0.96, 0);
    this.addMotes(90, 9, 0xffd9a0, 0.6);
    this.finishScene();
  }

  // ==================== 3. DIALOGUE CLOSE-UP (Leader + 2 Guards) ====================
  public buildDialogueScene(culture: CultureId, clothColor?: string): void {
    this.beginScene('dialogue', false, 0.14);
    this.setMood('golden', 1);
    this.lighting.useInterior(0x201a15, 0.05, 0.6);
    this.lighting.setSun(0xffd292, 3.7, [-8, 10, 11]);
    this.lighting.hemi.intensity = 0.5;
    this.lighting.rim.color.setHex(0xffc48a);
    this.lighting.rim.intensity = 1.3;
    this.lighting.rim.position.set(9, 7, -9);
    this.sceneMood = 'sunset';

    // Hall: rough stone wall, flagged floor, columns and hanging cloths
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
    const tint = clothColor || CULTURES[culture].palette.clothTint;
    [-1.7, 1.7].forEach((x) => {
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 4.2, 6, 12), this.kit.plainCloth(tint, 0.03));
      cloth.position.set(x, 2.95, -5.9);
      cloth.receiveShadow = true;
      this.modeRoot.add(cloth);
    });
    this.addFlames([new THREE.Vector3(-2.9, 2.9, -3.3), new THREE.Vector3(2.9, 2.9, -3.3)], 8);

    this.addActor({ culture, clothColor: tint, helmetStyle: 'winged', weaponKind: 'sword_1h', armorTier: 5, skinToneIdx: 1, detailedPortrait: true }, 0, 0, 0, 0.06);
    [-1.45, 1.45].forEach((gx, i) => {
      this.addActor({ culture, clothColor: tint, helmetStyle: 'spangen', weaponKind: 'spear', armorTier: 4, skinToneIdx: i, detailedPortrait: true }, gx, 0, -1.35, gx > 0 ? -0.25 : 0.25);
    });

    this.camera.position.set(0, 1.62, 2.75);
    this.camera.lookAt(0, 1.32, 0);
    this.addMotes(80, 9, 0xffd9a0, 0.6);
    this.finishScene();
    this.flames.forEach((f) => { f.base = 7; });
  }

  // ==================== 4. 3D SMITHING FORGE ====================
  public buildForgeScene(sizeScale = 1.0): void {
    this.beginScene('forge', false, 0.2);
    audio.setAmbientMode('forge');
    this.setMood('sunset', 1);
    this.lighting.useInterior(0x140e0a, 0.035, 0.42);
    // Cool window light rakes the blade, the hearth warms everything else
    this.lighting.setSun(0xdce8ff, 2.4, [9, 10, 8]);
    this.lighting.hemi.color.setHex(0x524034);
    this.lighting.hemi.groundColor.setHex(0x3b1d0e);
    this.lighting.hemi.intensity = 0.65;
    this.lighting.rim.color.setHex(0xff7b2c);
    this.lighting.rim.intensity = 1.5;
    this.lighting.rim.position.set(-4, -3, -8);

    const emberLight = new THREE.PointLight(0xff6b1e, 26, 22, 1.6);
    emberLight.position.set(0, -0.2, -1.9);
    this.modeRoot.add(emberLight);
    this.forgeEmberLight = emberLight;
    this.modeRoot.add(buildSmithyInterior(this.kit));

    const blade = buildSmithyWeaponPreview(this.kit, sizeScale * 1.15);
    blade.position.set(-0.35, 0.2, 0.5);
    blade.rotation.set(0.08, 0.35, -0.78);
    this.forgeWeaponGroup = blade;
    this.modeRoot.add(blade);

    this.addMotes(160, 9, 0xff8a34, 2.2);
    this.camera.position.set(0, 0.35, 5.2);
    this.camera.lookAt(-0.2, 0.1, 0);
    this.finishScene();
  }

  public setForgeWeaponScale(scale: number): void {
    if (this.forgeWeaponGroup) {
      this.forgeWeaponGroup.scale.setScalar(scale * 1.15);
    }
  }

  // ==================== 5. CAMPAIGN 3D WORLD MAP ====================
  public buildCampaignScene(state: CampaignState): void {
    this.beginScene('campaign', true, 1.5);
    this.campaignState = state;
    this.setMood(this.settings.timeMood, 0.65);
    audio.setAmbientMode('wind');

    // Splat-mapped continent
    const terrain = new THREE.Mesh(
      buildTerrainGeometry(WORLD_HALF_SIZE, this.spec.richTerrain ? 190 : 120, 1, getCampaignHeight, (x, z, y, out) => {
        const biome = getCampaignBiome(x, z);
        const road = Math.abs(Math.sin(x * 0.045 + z * 0.02)) < 0.09 || Math.abs(Math.cos(z * 0.05 - x * 0.015)) < 0.08;
        out[0] = biome === 'sea' || biome === 'coast' || biome === 'desert' ? 1 : 0;
        out[1] = biome === 'snow' ? 1 : 0;
        out[2] = biome === 'forest' ? 1 : 0;
        out[3] = biome === 'meadow' && road ? 0.9 : biome === 'mountain' ? 0.35 + (y > 5 ? 0.1 : 0) : 0;
      }),
      createTerrainMaterial(this.terrainArrays, { rich: this.spec.richTerrain, snowLine: 7.6, tile: 0.16 })
    );
    terrain.receiveShadow = true;
    terrain.castShadow = true;
    terrain.name = 'campaignGround';
    this.campaignGroundMesh = terrain;
    this.modeRoot.add(terrain);

    this.water = new WaterSurface({
      half: WORLD_HALF_SIZE * 1.5,
      segments: 150,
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
        if (state.settlements.some((s) => Math.hypot(s.x - x, s.z - z) < 7.5)) return null;
        const y = getCampaignHeight(x, z);
        return y > SEA_LEVEL + 0.25 ? y : null;
      });
    this.addPines(grove(31, 900, 0.34, 0.62, (b) => b === 'forest'), { cell: 70 });
    this.addPines(grove(32, 180, 0.34, 0.6, (b) => b === 'snow'), { snow: true, cell: 90 });
    this.addPines(grove(33, 110, 0.3, 0.5, (b) => b === 'mountain'), { cell: 90 });
    this.foliage.addTrees(this.modeRoot, 'oak', grove(34, 330, 0.32, 0.55, (b) => b === 'meadow'), { cell: 70 });
    this.foliage.addRocks(this.modeRoot, grove(35, 160, 0.4, 1.2, (b) => b === 'mountain' || b === 'desert' || b === 'coast'), 0x9c9484);

    // Miniature walled towns, castles, ports and villages with faction banners
    state.settlements.forEach((s) => {
      const k = state.kingdoms.find((kg) => kg.id === s.ownerKingdom);
      const banner = k?.banner || state.hero.banner;
      const mini = buildSettlementMiniature(this.kit, s, banner);
      const y = Math.max(SEA_LEVEL + 0.15, getCampaignHeight(s.x, s.z));
      mini.position.set(s.x, y, s.z);
      mini.userData = { settlementId: s.id };
      this.campaignSettlementGroups.set(s.id, mini);
      this.modeRoot.add(mini);
    });

    // Player pawn (mounted commander) + coastal ship pawn
    this.campaignPlayerPawn = this.addActor({
      culture: state.hero.culture,
      clothColor: state.hero.banner.primaryColor,
      helmetStyle: 'winged',
      mounted: true,
      armorTier: 5,
      scale: 1.55,
      skinToneIdx: 1,
    }, state.partyX, 0, state.partyZ, 0);

    const pShip = buildShipMesh(this.kit, state.currentShipType === 'none' ? 'roundship' : state.currentShipType, state.hero.banner.primaryColor);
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

    this.syncCampaignState(state);
    this.actors.forEach((a) => { if (a.goal) a.rig.root.position.copy(a.goal); });
    this.campaignCamFocus.set(state.partyX, 1.5, state.partyZ);
    this.orbitDist = 42;
    this.orbitPitch = 0.72;
    this.finishScene();
  }

  public syncCampaignState(state: CampaignState): void {
    this.campaignState = state;
    if (this.mode !== 'campaign') return;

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

    // Sync AI party pawns (lords, bandits, naval corsairs)
    const activeIds = new Set(state.mapParties.map((p) => p.id));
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
      if (!party) {
        if (p.isNaval) {
          const root = buildShipMesh(this.kit, 'ghurab', '#4A2424');
          root.scale.setScalar(0.42);
          root.position.set(p.x, y, p.z);
          this.modeRoot.add(root);
          this.lighting.adopt(root);
          party = { root, actor: null };
        } else {
          const isLord = p.kind === 'lord';
          const k = state.kingdoms.find((kg) => kg.id === p.kingdom);
          const actor = this.addActor({
            culture: k?.culture || 'aurelia',
            clothColor: isLord ? k?.banner.primaryColor : '#3A2D28',
            helmetStyle: isLord ? 'spangen' : 'hood',
            mounted: isLord,
            armorTier: isLord ? 4 : 2,
            scale: isLord ? 1.35 : 1.15,
          }, p.x, y, p.z, 0);
          party = { root: actor.rig.root, actor };
        }
        party.root.userData = { partyId: p.id };
        this.campaignPartyMeshes.set(p.id, party);
      }
      if (party.actor) {
        (party.actor.goal ??= new THREE.Vector3()).set(p.x, y, p.z);
      } else {
        party.root.position.set(p.x, y, p.z);
        if (Math.abs(p.vx) + Math.abs(p.vz) > 0.05) party.root.rotation.y = Math.atan2(p.vx, p.vz);
      }
    });
  }

  // ==================== 6. BATTLE / SIEGE / ARENA / NAVAL ====================
  public startBattleScene(setup: ActiveBattleSetup, heroCulture: CultureId, heroBanner: BannerConfig): void {
    this.battleSetup = setup;
    this.beginScene('battle', true, 1);
    this.battleOutcome = 'ongoing';
    this.battleKillFeed = [];
    this.battleTelemetry = [];
    this.damagePopups = [];
    this.playerKills = 0;
    this.captivesTaken = 0;
    this.lootGold = 0;
    this.xpEarned = 0;
    this.slowMo = false;
    this.hitstopTimer = 0;
    this.jumpTimer = 0;
    this.lastAttackDir = null;
    this.navalBoarded = false;
    this.navalSailMode = 'half';
    this.navalShipSpeed = 0;
    this.navalPlayerHp = 320;
    this.navalEnemyHp = 300;
    this.siegeGateHp = 500;
    this.siegeGateMaxHp = 500;
    this.siegeRamZ = 34;
    this.selectedSquad = 'all';
    this.currentOrder = setup.type === 'siege' ? 'advance' : 'charge';
    this.currentFormation = 'line';
    this.battleCamMode = '3p';
    this.battleCamYaw = Math.PI;
    this.battleCamPitch = 0.22;

    this.setMood(setup.type === 'arena' ? 'golden' : this.settings.timeMood, setup.type === 'naval' ? 0.55 : 0.9);
    audio.setAmbientMode('battle');
    audio.playHorn();

    // Build terrain / arena / siege / naval environment
    if (setup.type === 'naval') {
      this.buildNavalEnvironment(setup, heroBanner.primaryColor);
    } else if (setup.type === 'arena') {
      this.buildArenaEnvironment();
    } else {
      this.buildFieldTerrain(setup.biome, setup.type === 'siege');
      if (setup.type === 'siege') this.buildSiegeEnvironment(setup.biome);
      else {
        const y = (x: number, z: number): number => getBattleTerrainHeight(x, z, setup.biome);
        this.addLanternPosts([[-7, 24], [8, 17], [-9, -8], [9, -20]], y);
        const standard = buildStandard(this.kit, heroBanner, 5.4, 1.7);
        standard.position.set(-4.5, y(-4.5, 33) - 0.1, 33);
        this.modeRoot.add(standard);
      }
    }
    this.particles.setSoil(setup.type === 'naval' ? 0xcfdcdc : setup.type === 'arena' ? 0xcbb17d : lookOf(setup.biome).soil);
    this.addMotes(setup.type === 'naval' ? 140 : 420, 34);
    this.buildArrows();

    // Build unit queues for reinforcement waves respecting Quality cap
    this.allyQueue = [];
    setup.playerTroops.forEach((stack) => {
      const td = TROOPS[stack.troopId] || TROOPS.aurelia_t2_inf;
      const cnt = Math.max(0, stack.count - stack.wounded);
      for (let i = 0; i < cnt; i++) this.allyQueue.push(td);
    });
    this.enemyQueue = [];
    setup.enemyTroops.forEach((stack) => {
      const td = TROOPS[stack.troopId] || TROOPS.bandit_looter;
      const cnt = Math.max(0, stack.count - stack.wounded);
      for (let i = 0; i < cnt; i++) this.enemyQueue.push(td);
    });

    // Spawn player commander unit
    const playerDef: TroopDef = {
      id: 'hero',
      name: 'Commander',
      culture: heroCulture,
      tier: 5,
      branch: 'noble',
      role: setup.type === 'arena' ? 'infantry' : 'cavalry',
      isMariner: setup.type === 'naval',
      requiresHorse: false,
      hp: 150,
      armor: 52,
      weaponName: 'Solmar Spathion',
      weaponKind: 'sword_1h',
      damage: 46,
      damageType: 'cut',
      hasShield: true,
      shieldHp: 160,
      mounted: setup.type === 'field',
      speed: setup.type === 'field' ? 8.8 : 5.6,
      wage: 0,
      upgradeCost: 0,
      upgradeTo: [],
      helmetStyle: 'winged',
    };
    const pSpawnZ = setup.type === 'naval' ? 14 : setup.type === 'arena' ? 16 : setup.type === 'siege' ? 38 : 28;
    const pUnit = this.spawnBattleUnit(playerDef, 'ally', true, 0, pSpawnZ, heroBanner.primaryColor);
    this.playerUnitId = pUnit.id;

    // Initial wave spawns up to quality cap
    this.allyCloth = heroBanner.primaryColor;
    this.enemyCloth = '#4A2622';
    const halfCap = Math.max(8, Math.floor((this.spec.maxActiveUnits - 2) / 2));
    this.spawnWave('ally', halfCap);
    this.spawnWave('enemy', halfCap);
    const behind = pUnit.troopDef.mounted ? 7.6 : 5.8;
    this.camera.position.set(pUnit.x, pUnit.y + 4, pUnit.z + behind);

    this.finishScene();
    this.pushTelemetry(`Battle engaged: ${setup.title}. Orders ready (F1–F3).`, 'gold');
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
      createTerrainMaterial(this.terrainArrays, { rich: this.spec.richTerrain, snowLine: 900, tile: 0.27, grassTint: look.tint })
    );
    ground.receiveShadow = true;
    this.modeRoot.add(ground);
    this.setGrass({
      half: 90,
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

  private buildSiegeEnvironment(biome: BiomeType): void {
    const defender: BannerConfig = { pattern: 'halved', primaryColor: '#4A2622', secondaryColor: '#2A1C18', emblem: 'sun', emblemColor: '#C9A25A', motto: '' };
    const castle = buildSiegeCastle(this.kit, defender, biome === 'desert');
    castle.ram.position.set(0, this.sampleBattleY(0, this.siegeRamZ), this.siegeRamZ);
    this.siegeGateMesh = castle.gate;
    this.siegeRamMesh = castle.ram;
    this.siegeRamLog = castle.log;
    this.modeRoot.add(castle.root);
    this.addFlames([...castle.torches, new THREE.Vector3(-9, 2.4, 22), new THREE.Vector3(9, 2.4, 22)], 20);
  }

  private buildArenaEnvironment(): void {
    const sand = new THREE.Mesh(
      buildTerrainGeometry(31, 24, 1, () => 0, (x, z, _y, out) => {
        out[0] = 1;
        out[1] = 0;
        out[2] = 0;
        out[3] = 0.25 + 0.35 * smoothstep(14, 4, Math.hypot(x, z));
      }),
      createTerrainMaterial(this.terrainArrays, { rich: this.spec.richTerrain, snowLine: 900, tile: 0.3 })
    );
    sand.receiveShadow = true;
    this.modeRoot.add(sand);
    const arena = buildArenaStands(this.kit);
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

  private spawnWave(side: 'ally' | 'enemy', count: number): void {
    const queue = side === 'ally' ? this.allyQueue : this.enemyQueue;
    const toSpawn = Math.min(count, queue.length);
    const isSiege = this.battleSetup?.type === 'siege';
    const isNaval = this.battleSetup?.type === 'naval';

    for (let i = 0; i < toSpawn; i++) {
      const def = queue.shift()!;
      const col = (i % 8) - 3.5;
      const row = Math.floor(i / 8);
      const sx = col * (isNaval ? 0.9 : 2.1) + (Math.random() - 0.5) * 0.4;
      const sz =
        isNaval
          ? side === 'ally' ? 14 + row * 1.1 : -18 - row * 1.1
          : isSiege
          ? side === 'ally' ? 28 + row * 2.2 : -18 - row * 2.2
          : side === 'ally' ? 24 + row * 2.5 : -24 - row * 2.5;
      this.spawnBattleUnit(def, side, false, sx, sz, side === 'ally' ? this.allyCloth : this.enemyCloth);
    }
  }

  private spawnBattleUnit(
    def: TroopDef,
    side: 'ally' | 'enemy',
    isPlayer: boolean,
    x: number,
    z: number,
    clothColor: string
  ): BattleUnit {
    const squad: Exclude<SquadGroup, 'all'> =
      def.role === 'archer' ? 'archers' :
      def.role === 'cavalry' ? 'cavalry' :
      def.role === 'horse_archer' ? 'horse_archers' :
      'infantry';

    const id = this.nextEventId++;
    const rig = this.rigs.createSoldier({
      culture: def.culture,
      clothColor,
      helmetStyle: def.helmetStyle,
      weaponKind: def.weaponKind,
      hasShield: def.hasShield,
      mounted: def.mounted && this.battleSetup?.type !== 'naval',
      armorTier: Math.min(5, Math.max(1, def.tier)),
      scale: isPlayer ? 1.03 : 0.97 + Math.random() * 0.06,
      skinToneIdx: isPlayer ? 1 : id % 3,
    });
    const y = this.sampleBattleY(x, z);
    const yaw = side === 'ally' ? Math.PI : 0;
    rig.root.position.set(x, y, z);
    rig.root.rotation.y = yaw;
    this.modeRoot.add(rig.root);

    const shots = def.weaponKind === 'bow' || def.weaponKind === 'crossbow' ? 18 : def.weaponKind === 'javelin' ? 5 : 0;
    const unit: BattleUnit = {
      id,
      name: isPlayer ? 'You' : def.name,
      side,
      isPlayer,
      troopDef: def,
      squad,
      rig,
      motion: { ...AT_REST },
      x,
      y,
      z,
      vx: 0,
      vz: 0,
      yaw,
      lastYaw: yaw,
      hp: def.hp,
      maxHp: def.hp,
      mountHp: def.mounted ? 110 : 0,
      mountMaxHp: def.mounted ? 110 : 0,
      shieldHp: def.shieldHp,
      shieldMaxHp: def.shieldHp,
      ammo: shots,
      maxAmmo: shots,
      alive: true,
      stunTimer: 0,
      attackCooldown: 0,
      pending: null,
      guardTimer: 0,
      pushX: 0,
      pushZ: 0,
      gaitPhase: 0,
      fallTimer: 0,
      order: side === 'ally' ? this.currentOrder : 'charge',
      targetX: x,
      targetZ: z,
      targetUnitId: null,
    };
    this.battleUnits.push(unit);
    return unit;
  }

  private sampleBattleY(x: number, z: number): number {
    if (!this.battleSetup) return 0;
    if (this.battleSetup.type === 'naval') return 1.35; // deck height
    if (this.battleSetup.type === 'arena') return 0;
    return getBattleTerrainHeight(x, z, this.battleSetup.biome);
  }

  // ==================== TACTICAL COMMANDS ====================
  public issueOrder(order: OrderType): void {
    this.currentOrder = order;
    audio.playHorn();
    this.battleUnits.forEach((u) => {
      if (u.side === 'ally' && !u.isPlayer && u.alive) {
        if (this.selectedSquad === 'all' || u.squad === this.selectedSquad) {
          u.order = order;
        }
      }
    });
    this.pushTelemetry(`Order [${this.selectedSquad.toUpperCase()}]: ${order.replace('_', ' ')}`, 'gold');
    this.emitBattleSnapshot();
  }

  public issueFormation(form: FormationType): void {
    this.currentFormation = form;
    audio.playClick();
    this.pushTelemetry(`Formation set: ${form.replace('_', ' ')}`, 'gold');
    this.emitBattleSnapshot();
  }

  public selectSquad(squad: SquadGroup): void {
    this.selectedSquad = squad;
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
    if (this.mode !== 'battle' || this.battleSetup?.type !== 'naval') return;
    if (!this.navalPlayerShip || !this.navalEnemyShip) return;
    audio.playBowTwang();
    for (let i = 0; i < 6; i++) {
      this.spawnProjectile(
        this.navalPlayerShip.position.x + (i - 2.5) * 0.6,
        3.2,
        this.navalPlayerShip.position.z,
        this.navalEnemyShip.position.x + (Math.random() - 0.5) * 4,
        2.0,
        this.navalEnemyShip.position.z + (Math.random() - 0.5) * 4,
        'ally',
        26,
        'Deck Ballista'
      );
    }
    this.navalEnemyHp = Math.max(0, this.navalEnemyHp - 24);
    this.particles.sparks(this.navalEnemyShip.position.x, 2.2, this.navalEnemyShip.position.z, 10);
    this.pushTelemetry('Deck ballista volley struck enemy hull (-24 HP).', 'positive');
    if (this.navalEnemyHp <= 0 && !this.navalBoarded) {
      this.navalBoarded = true;
      this.pushTelemetry('Enemy vessel disabled! Boarding crew charging!', 'gold');
    }
    this.emitBattleSnapshot();
  }

  public cycleBattleCamera(): void {
    this.battleCamMode = cycleCameraMode(this.battleCamMode);
    this.emitBattleSnapshot();
  }

  public retreatFromBattle(): void {
    if (!this.battleRunning) return;
    this.battleRunning = false;
    this.battleOutcome = 'retreat';
    this.emitBattleSnapshot();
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
    for (let i = 0; i < PROJECTILES; i++) {
      this.projectiles.push({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, side: 'ally', damage: 24, life: 0, ownerName: '' });
    }
  }

  private spawnProjectile(sx: number, sy: number, sz: number, tx: number, ty: number, tz: number, side: 'ally' | 'enemy', dmg: number, ownerName: string): void {
    const p = this.projectiles.find((pr) => !pr.active);
    if (!p) return;
    const dx = tx - sx;
    const dy = ty - sy;
    const dz = tz - sz;
    const dist = Math.max(1, Math.hypot(dx, dy, dz));
    const spd = 28;
    p.active = true;
    p.x = sx; p.y = sy; p.z = sz;
    p.vx = (dx / dist) * spd;
    // Lob enough to counter gravity over the flight time
    p.vy = (dy / dist) * spd + (4.9 * dist) / spd;
    p.vz = (dz / dist) * spd;
    p.side = side;
    p.damage = dmg;
    p.life = 2.4;
    p.ownerName = ownerName;
  }

  private tickProjectiles(dt: number, allies: BattleUnit[], enemies: BattleUnit[]): void {
    let n = 0;
    this.projectiles.forEach((p) => {
      if (!p.active) return;
      p.life -= dt;
      p.vy -= 9.8 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < this.sampleBattleY(p.x, p.z) - (this.battleSetup?.type === 'naval' ? 1.35 : 0) || p.life <= 0) {
        p.active = false;
        if (p.life > 0) this.particles.puff(p.x, p.y + 0.1, p.z, 0.25);
        return;
      }
      const targets = p.side === 'ally' ? enemies : allies;
      for (const t of targets) {
        if (t.alive && Math.hypot(t.x - p.x, t.z - p.z) < 0.85 && Math.abs(t.y + 1.1 - p.y) < 1.2) {
          this.applyDamage(t, p.damage, p.ownerName, 'Arrow', p.side, t.x - p.vx, t.z - p.vz);
          p.active = false;
          return;
        }
      }
      _v1.set(p.vx, p.vy, p.vz).normalize();
      _m1.compose(_v2.set(p.x, p.y, p.z), _q1.setFromUnitVectors(_forward, _v1), _one);
      this.arrowMesh?.setMatrixAt(n++, _m1);
    });
    if (this.arrowMesh) {
      this.arrowMesh.count = n;
      this.arrowMesh.instanceMatrix.needsUpdate = true;
    }
  }

  // ==================== POINTER & RAYCAST ====================
  private handlePointerDown(e: PointerEvent): void {
    audio.unlock();
    this.dragging = true;
    this.dragDist = 0;
    this.lastPx = e.clientX;
    this.lastPy = e.clientY;
    if (this.mode === 'battle') {
      if (e.button === 0) this.input.setMouseAttack(true);
      if (e.button === 2) this.input.setRightBlock(true);
    }
  }

  private handlePointerMove(e: PointerEvent): void {
    if (!this.dragging) return;
    const dx = e.clientX - this.lastPx;
    const dy = e.clientY - this.lastPy;
    this.lastPx = e.clientX;
    this.lastPy = e.clientY;
    this.dragDist += Math.hypot(dx, dy);

    if (this.mode === 'studio') {
      this.studioYaw += dx * 0.012;
    } else if (this.mode === 'forge' && this.forgeWeaponGroup) {
      this.forgeWeaponGroup.rotation.y += dx * 0.014;
      this.forgeWeaponGroup.rotation.x += dy * 0.008;
    } else if (this.mode === 'campaign') {
      this.orbitYaw -= dx * 0.006;
      this.orbitPitch = Math.max(0.32, Math.min(1.22, this.orbitPitch + dy * 0.005));
    } else if (this.mode === 'battle') {
      this.input.addLookDelta(dx, dy);
      this.battleCamYaw -= dx * 0.005;
      this.battleCamPitch = Math.max(-0.1, Math.min(0.85, this.battleCamPitch + dy * 0.004));
    }
  }

  private handlePointerUp(e: PointerEvent): void {
    const wasClick = this.dragDist < 8;
    this.dragging = false;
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
      const partyRoots = Array.from(this.campaignPartyMeshes.values(), (p) => p.root);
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
        const onWater = getCampaignBiome(clampedX, clampedZ) === 'sea';
        audio.playClick();
        this.onCampaignMoveTarget?.(clampedX, clampedZ, onWater);
      }
    }
  }

  private handleWheel(e: WheelEvent): void {
    if (this.mode === 'campaign') {
      this.orbitDist = Math.max(16, Math.min(92, this.orbitDist + e.deltaY * 0.035));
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
    let visualDt = dt;

    if (this.mode === 'menu') {
      const ang = this.elapsed * 0.14;
      const x = Math.sin(ang) * 9.5 + 1.5;
      const z = Math.cos(ang) * 9.5 + 2.5;
      this.camera.position.set(x, Math.max(3.8 + Math.sin(ang * 0.7) * 0.5, menuGround(x, z) + 1.2), z);
      this.camera.lookAt(0.5, 2.2, -3.5);
    } else if (this.mode === 'studio' && this.studioHeroGroup) {
      if (!this.dragging) this.studioYaw += dt * 0.42;
      this.studioHeroGroup.rotation.y = this.studioYaw;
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
      this.tickCampaignCamera(dt, inp.moveX, inp.moveZ, inp.camRotate);
    } else if (this.mode === 'battle') {
      visualDt = this.hitstopTimer > 0 ? 0 : dt * (this.slowMo ? 0.15 : 1);
      if (this.hitstopTimer > 0) this.hitstopTimer -= dt;
      if (this.battleRunning) this.tickBattle(visualDt, dt, inp);
      else this.tickAftermath(dt);
    }

    this.tickActors(dt);
    this.renderFrame(dt, visualDt);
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
    const focus = player ? _v1.set(player.x, player.y, player.z) : this.mode === 'campaign' ? _v1.copy(this.campaignCamFocus) : _v1.set(0, 0, 0);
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

    if (this.post) {
      this.post.render(
        this.scene,
        cam,
        this.lighting.mood,
        { dir: this.lighting.sunDir, color: this.lighting.sunColor, outdoor: this.outdoor },
        { bloom: this.settings.bloom, volumetric: this.settings.volumetricLight, grading: this.settings.colorGrading },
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
    if (this.mode !== 'battle') {
      return this.actors.slice(0, MAX_BENDERS).map((a, i) => ({ id: i + 1, x: a.rig.root.position.x, z: a.rig.root.position.z, radius: a.rig.mounted ? 1.15 : 0.5 }));
    }
    const cam = this.camera.position;
    const near: { d: number; b: GrassBender }[] = [];
    const push = (id: number, x: number, z: number, horse: boolean, first: boolean): void => {
      const d = Math.hypot(x - cam.x, z - cam.z);
      if (d < this.spec.grassRadius * 1.5) near.push({ d: first ? -1 : horse ? d * 0.5 : d, b: { id, x, z, radius: horse ? 1.15 : 0.5 } });
    };
    this.battleUnits.forEach((u) => { if (u.alive) push(u.id, u.x, u.z, !!u.rig?.mounted, u === player); });
    this.strays.forEach((s, i) => push(-1 - i, s.horse.root.position.x, s.horse.root.position.z, true, false));
    return near.sort((a, b) => a.d - b.d).slice(0, MAX_BENDERS).map((n) => n.b);
  }

  /** Soft contact shadows, only where the renderer cannot afford real ones. */
  private updateBlobs(): void {
    if (!this.blobs) return;
    let n = 0;
    const put = (root: THREE.Object3D, mounted: boolean): void => {
      if (n >= 128 || !root.visible) return;
      const s = root.scale.x;
      _m1.compose(_v2.set(root.position.x, root.position.y + 0.03, root.position.z), _q1.setFromAxisAngle(_v1.set(0, 1, 0), root.rotation.y), _v1.set((mounted ? 1.5 : 1.15) * s, 1, (mounted ? 3 : 1.15) * s));
      this.blobs!.setMatrixAt(n++, _m1);
    };
    this.actors.forEach((a) => put(a.rig.root, a.rig.mounted));
    this.battleUnits.forEach((u) => { if (u.alive && u.rig) put(u.rig.root, u.rig.mounted); });
    this.blobs.count = n;
    this.blobs.instanceMatrix.needsUpdate = true;
  }

  private tickCampaignCamera(dt: number, mx: number, mz: number, rot: number): void {
    this.orbitYaw += rot * dt * 1.6;
    const fwdX = -Math.sin(this.orbitYaw);
    const fwdZ = -Math.cos(this.orbitYaw);
    const rightX = Math.cos(this.orbitYaw);
    const rightZ = -Math.sin(this.orbitYaw);

    if (Math.abs(mx) > 0.05 || Math.abs(mz) > 0.05) {
      const panSpd = this.orbitDist * 0.85 * dt;
      this.campaignCamFocus.x += (fwdX * mz + rightX * mx) * panSpd;
      this.campaignCamFocus.z += (fwdZ * mz + rightZ * mx) * panSpd;
    } else if (this.campaignState) {
      this.campaignCamFocus.x = THREE.MathUtils.damp(this.campaignCamFocus.x, this.campaignState.partyX, 3.2, dt);
      this.campaignCamFocus.z = THREE.MathUtils.damp(this.campaignCamFocus.z, this.campaignState.partyZ, 3.2, dt);
    }

    const horiz = Math.cos(this.orbitPitch) * this.orbitDist;
    const vert = Math.sin(this.orbitPitch) * this.orbitDist;
    const x = this.campaignCamFocus.x + Math.sin(this.orbitYaw) * horiz;
    const z = this.campaignCamFocus.z + Math.cos(this.orbitYaw) * horiz;
    this.camera.position.set(x, Math.max(vert + 2, getCampaignHeight(x, z) + 1.5), z);
    this.camera.lookAt(this.campaignCamFocus.x, 0.8, this.campaignCamFocus.z);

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
  private tickBattle(simDt: number, realDt: number, inp: ReturnType<InputManager['consume']>): void {
    if (inp.justCycleCamera) this.cycleBattleCamera();
    if (inp.justCommandWheel) this.toggleSlowMo();
    if (inp.justSquad) this.selectSquad(inp.justSquad);
    if (inp.justOrder) this.issueOrder(inp.justOrder);
    if (inp.justFormation) this.issueFormation(inp.justFormation);
    if (inp.justToggleWeaponMode) {
      this.weaponModeAlt = !this.weaponModeAlt;
      this.pushTelemetry(`Weapon stance: ${this.weaponModeAlt ? 'Alternate (2H / Thrust)' : 'Standard'}`, 'neutral');
    }
    if (inp.justSlot !== null) {
      this.activeWeaponSlot = inp.justSlot;
    }

    const player = this.battleUnits.find((u) => u.id === this.playerUnitId);

    if (this.battleSetup?.type === 'naval') this.tickNaval(simDt, inp.moveX);
    if (this.battleSetup?.type === 'siege') this.tickRam(simDt);

    this.battleUnits.forEach((u) => {
      u.stunTimer = Math.max(0, u.stunTimer - simDt);
      u.attackCooldown = Math.max(0, u.attackCooldown - simDt);
      u.guardTimer = Math.max(0, u.guardTimer - simDt);
      if (u.pending && u.alive) {
        u.pending.t -= simDt;
        if (u.pending.t <= 0) {
          const { release } = u.pending;
          u.pending = null;
          release();
        }
      }
    });

    if (player && player.alive && player.isPlayer) this.tickPlayer(player, simDt, inp);

    const aliveAllies = this.battleUnits.filter((u) => u.side === 'ally' && u.alive);
    const aliveEnemies = this.battleUnits.filter((u) => u.side === 'enemy' && u.alive);

    this.battleUnits.forEach((u) => {
      if (!u.alive || u.isPlayer) return;
      this.tickTroop(u, u.side === 'ally' ? aliveEnemies : aliveAllies, simDt);
    });
    this.separate(aliveAllies, simDt);
    this.separate(aliveEnemies, simDt);
    this.battleUnits.forEach((u) => this.poseUnit(u, simDt));
    this.tickFallen(simDt);
    this.tickProjectiles(simDt, aliveAllies, aliveEnemies);

    // Automatic reinforcement waves when casualties drop active crowd
    if (aliveAllies.length < 8 && this.allyQueue.length > 0) {
      this.spawnWave('ally', 4);
      this.pushTelemetry('Allied reinforcement wave arrived!', 'positive');
    }
    if (aliveEnemies.length < 8 && this.enemyQueue.length > 0) {
      this.spawnWave('enemy', 4);
    }

    // Troop Take-Over if player is knocked unconscious
    if (player && !player.alive) {
      const nextHost = aliveAllies.find((u) => u.alive);
      if (nextHost) {
        this.playerUnitId = nextHost.id;
        this.pushTelemetry(`Taking command over ${nextHost.name} (Troop Take-Over)!`, 'gold');
      }
    }

    // Check victory / defeat
    const remAllies = this.battleUnits.filter((u) => u.side === 'ally' && u.alive).length + this.allyQueue.length;
    const remEnemies = this.battleUnits.filter((u) => u.side === 'enemy' && u.alive).length + this.enemyQueue.length;
    if (remEnemies === 0) {
      this.battleRunning = false;
      this.battleOutcome = 'victory';
      this.lootGold = Math.round(180 + this.playerKills * 45 + this.captivesTaken * 30);
      audio.playVictoryFanfare();
      this.emitBattleSnapshot();
    } else if (remAllies === 0) {
      this.battleRunning = false;
      this.battleOutcome = 'defeat';
      this.emitBattleSnapshot();
    }

    this.updateBattleCamera(realDt, player);

    this.snapshotTimer += realDt;
    if (this.snapshotTimer >= 0.14) {
      this.snapshotTimer = 0;
      this.emitBattleSnapshot();
    }
  }

  /** After the last blow: bodies finish falling and the winners raise their arms. */
  private tickAftermath(dt: number): void {
    const won = this.battleOutcome === 'victory' ? 'ally' : this.battleOutcome === 'defeat' ? 'enemy' : null;
    this.battleUnits.forEach((u) => {
      u.vx = 0;
      u.vz = 0;
      u.pending = null;
      this.poseUnit(u, dt, u.side === won);
    });
    this.tickFallen(dt);
    this.tickProjectiles(dt, [], []);
    this.updateBattleCamera(dt, this.battleUnits.find((u) => u.id === this.playerUnitId));
  }

  private tickPlayer(player: BattleUnit, dt: number, inp: ReturnType<InputManager['consume']>): void {
    const fwdX = Math.sin(this.battleCamYaw);
    const fwdZ = Math.cos(this.battleCamYaw);
    const rightX = -Math.cos(this.battleCamYaw);
    const rightZ = Math.sin(this.battleCamYaw);
    const mounted = !!player.rig?.mounted;
    const crouch = inp.crouch && !mounted;
    const moveSpd = player.troopDef.speed * (crouch ? 0.32 : inp.sprint ? 1.25 : 1.0);
    // Weight: momentum builds and bleeds off instead of snapping
    const grip = mounted ? 3.6 : 11;
    player.vx = THREE.MathUtils.damp(player.vx, (fwdX * inp.moveZ + rightX * inp.moveX) * moveSpd, grip, dt);
    player.vz = THREE.MathUtils.damp(player.vz, (fwdZ * inp.moveZ + rightZ * inp.moveX) * moveSpd, grip, dt);
    player.x = THREE.MathUtils.clamp(player.x + player.vx * dt, -65, 65);
    player.z = THREE.MathUtils.clamp(player.z + player.vz * dt, -65, 65);
    this.confine(player);
    if (inp.justJump && this.jumpTimer <= 0) this.jumpTimer = 0.72;
    this.jumpTimer = Math.max(0, this.jumpTimer - dt);
    player.yaw = this.battleCamYaw;
    player.motion.crouching = crouch;
    player.motion.aimPitch = this.battleCamPitch - 0.2;
    this.playerBlocking = inp.blocking;

    if (inp.justMount) {
      this.pushTelemetry(player.troopDef.mounted ? 'Spurs ready — charge momentum active.' : 'No mount nearby.', 'neutral');
    }

    if (inp.justKick && player.attackCooldown <= 0) {
      player.attackCooldown = 0.65;
      audio.playShieldBlock();
      const delay = player.rig?.bash(0.5) ?? 0;
      player.pending = { t: delay, release: () => this.performPlayerBash(player) };
    }

    if (inp.justAttackDir && player.attackCooldown <= 0) {
      this.performPlayerAttack(player, inp.justAttackDir);
    }
    this.lastAttackTimer = Math.max(0, this.lastAttackTimer - dt);
  }

  private tickTroop(u: BattleUnit, foes: BattleUnit[], dt: number): void {
    if (u.stunTimer > 0) {
      u.vx = THREE.MathUtils.damp(u.vx, 0, 8, dt);
      u.vz = THREE.MathUtils.damp(u.vz, 0, 8, dt);
      return;
    }
    let nearest: BattleUnit | null = null;
    let bestDist = Infinity;
    for (const f of foes) {
      if (!f.alive) continue;
      const d = Math.hypot(f.x - u.x, f.z - u.z);
      if (d < bestDist) {
        bestDist = d;
        nearest = f;
      }
    }
    if (!nearest) {
      u.vx = THREE.MathUtils.damp(u.vx, 0, 5, dt);
      u.vz = THREE.MathUtils.damp(u.vz, 0, 5, dt);
      return;
    }

    const foe = nearest;
    const dx = foe.x - u.x;
    const dz = foe.z - u.z;
    const dist = Math.max(0.01, Math.hypot(dx, dz));
    const want = Math.atan2(dx, dz);
    u.yaw += Math.atan2(Math.sin(want - u.yaw), Math.cos(want - u.yaw)) * (1 - Math.exp(-dt * 9));

    const isRanged = u.troopDef.role === 'archer' || u.troopDef.role === 'horse_archer';
    const engageRange = isRanged && u.ammo > 0 ? 22 : u.troopDef.mounted ? 3.2 : 2.3;
    const heldAtSea = this.battleSetup?.type === 'naval' && !this.shipsLocked();
    let tx = 0;
    let tz = 0;

    if (u.order === 'stop' || u.order === 'fallback') {
      const mult = u.order === 'fallback' ? -0.7 : 0;
      tx = (dx / dist) * u.troopDef.speed * mult;
      tz = (dz / dist) * u.troopDef.speed * mult;
    } else if (dist > engageRange) {
      if (!heldAtSea) {
        tx = (dx / dist) * u.troopDef.speed;
        tz = (dz / dist) * u.troopDef.speed;
      }
    } else if (u.attackCooldown <= 0 && !u.pending) {
      if (isRanged && u.ammo > 0) {
        u.ammo -= 1;
        u.attackCooldown = 2.1 + Math.random() * 0.8;
        const throwing = u.troopDef.weaponKind === 'javelin';
        const delay = (throwing ? u.rig?.strike('up', 0.8, true) : u.rig?.shoot(1.25)) ?? 0;
        u.pending = {
          t: delay,
          release: () => {
            this.spawnProjectile(u.x + Math.sin(u.yaw) * 0.6, u.y + (u.rig?.mounted ? 2.3 : 1.5), u.z + Math.cos(u.yaw) * 0.6, foe.x, foe.y + 1.1, foe.z, u.side, u.troopDef.damage, u.name);
            audio.playBowTwang();
          },
        };
      } else {
        u.attackCooldown = 1.05 + Math.random() * 0.45;
        const dirs: AttackDir[] = ['up', 'left', 'right', 'down'];
        const delay = u.rig?.strike(dirs[Math.floor(Math.random() * 4)], 0.7) ?? 0;
        u.pending = {
          t: delay,
          release: () => {
            if (foe.alive && Math.hypot(foe.x - u.x, foe.z - u.z) < engageRange + 1.3) this.resolveMeleeHit(u, foe, u.troopDef.damage, 1.0);
          },
        };
      }
    }
    // Lancers level their points for the last stretch of a charge
    u.motion.couched = u.troopDef.weaponKind === 'lance' && !!u.rig?.mounted && dist < 16 && dist > engageRange && Math.hypot(u.vx, u.vz) > 4;
    const grip = u.troopDef.mounted ? 3.2 : 7;
    u.vx = THREE.MathUtils.damp(u.vx, tx, grip, dt);
    u.vz = THREE.MathUtils.damp(u.vz, tz, grip, dt);
    u.x += u.vx * dt;
    u.z += u.vz * dt;
    this.confine(u);
  }

  /** Mild separation so crowds never stack into one blob. */
  private separate(units: BattleUnit[], dt: number): void {
    const k = Math.min(1, dt * 6);
    for (let i = 0; i < units.length; i++) {
      const a = units[i];
      for (let j = i + 1; j < units.length; j++) {
        const b = units[j];
        const gap = (a.rig?.mounted ? 1.05 : 0.5) + (b.rig?.mounted ? 1.05 : 0.5);
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > gap * gap || d2 < 1e-6) continue;
        const d = Math.sqrt(d2);
        const push = ((gap - d) / d) * 0.5 * k;
        if (!a.isPlayer) { a.x -= dx * push; a.z -= dz * push; }
        if (!b.isPlayer) { b.x += dx * push; b.z += dz * push; }
      }
    }
  }

  /** Arena ring, or the decks the crews stand on. */
  private confine(u: BattleUnit): void {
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
    const ship = this.navalPlayerShip;
    const foe = this.navalEnemyShip;
    if (!ship || !foe) return;
    const targetSpd = this.navalSailMode === 'full' ? 8.5 : this.navalSailMode === 'half' ? 5.0 : this.navalSailMode === 'oars' ? 3.8 : 0;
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
        this.navalEnemyHp = Math.max(0, this.navalEnemyHp - 65);
        this.navalShipSpeed = 0;
        this.navalBoarded = true;
        this.battleShake = 0.65;
        audio.playGateThud();
        const mx = (ship.position.x + foe.position.x) / 2;
        const mz = (ship.position.z + foe.position.z) / 2;
        this.particles.sparks(mx, 1.6, mz, 18);
        this.particles.puff(mx, 0.6, mz, 1.6, 6);
        this.pushTelemetry('Hull Ram Impact! (-65 enemy ship HP) Boarding underway!', 'gold');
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

  /** Siege battering ram advance toward gate */
  private tickRam(dt: number): void {
    if (!this.siegeRamMesh || !this.siegeGateMesh || this.siegeGateHp <= 0) return;
    if (this.siegeRamZ > -9.2) {
      this.siegeRamZ -= dt * 1.65;
      this.siegeRamMesh.position.set(0, this.sampleBattleY(0, this.siegeRamZ), this.siegeRamZ);
      return;
    }
    const swing = Math.sin(this.elapsed * 2.5);
    if (this.siegeRamLog) this.siegeRamLog.position.z = -swing * 0.95;
    if (swing > 0.96 && dt > 0) {
      this.siegeGateHp = Math.max(0, this.siegeGateHp - 42);
      this.battleShake = 0.35;
      audio.playGateThud();
      this.particles.sparks(0, 2.2, -13.0, 10);
      this.particles.puff(0, 0.4, -13, 1.2, 2);
      if (this.siegeGateHp <= 0) {
        this.siegeGateMesh.visible = false;
        this.particles.puff(0, 1.4, -13.4, 2, 14);
        this.pushTelemetry('Castle Gate breached! All squads charge!', 'gold');
      }
    }
  }

  private performPlayerAttack(player: BattleUnit, dir: AttackDir): void {
    player.attackCooldown = 0.42;
    this.lastAttackDir = dir;
    this.lastAttackTimer = 0.5;
    const speedBonus = 1 + Math.min(0.65, Math.hypot(player.vx, player.vz) * 0.08);
    const dirMult = dir === 'up' ? 1.15 : dir === 'down' ? 1.05 : 1.0;

    // Ranged attack when slot 2
    if (this.activeWeaponSlot === 2 && player.ammo > 0) {
      player.ammo -= 1;
      const delay = player.rig?.shoot(0.6) ?? 0;
      player.pending = {
        t: delay,
        release: () => {
          const fx = Math.sin(this.battleCamYaw);
          const fz = Math.cos(this.battleCamYaw);
          this.spawnProjectile(player.x, player.y + 1.55, player.z, player.x + fx * 30, player.y + 1.4, player.z + fz * 30, 'ally', 48, 'You');
          audio.playBowTwang();
        },
      };
      this.xpEarned += 14;
      return;
    }

    audio.playSwordSwing();
    const delay = player.rig?.strike(dir, 0.62) ?? 0;
    player.pending = {
      t: delay,
      release: () => {
        const reach = player.troopDef.mounted ? 3.8 : 3.2;
        let hitAny = false;
        this.battleUnits.forEach((t) => {
          if (t.side === 'ally' || !t.alive) return;
          const d = Math.hypot(t.x - player.x, t.z - player.z);
          if (d <= reach) {
            const dmg = Math.round(player.troopDef.damage * speedBonus * dirMult);
            this.resolveMeleeHit(player, t, dmg, speedBonus);
            hitAny = true;
          }
        });
        if (hitAny) {
          this.hitstopTimer = 0.045;
          this.battleShake = 0.26;
          this.xpEarned += 18;
        }
      },
    };
  }

  private performPlayerBash(player: BattleUnit): void {
    this.battleUnits.forEach((t) => {
      if (t.side === 'ally' || !t.alive) return;
      const d = Math.hypot(t.x - player.x, t.z - player.z);
      if (d < 2.8) {
        t.stunTimer = 1.1;
        t.pending = null;
        // Same 1.4 m shove as before, spread over a few frames
        t.pushX += ((t.x - player.x) / Math.max(0.1, d)) * 1.4;
        t.pushZ += ((t.z - player.z) / Math.max(0.1, d)) * 1.4;
        t.rig?.jolt(1);
        this.particles.shieldFlash(t.x, t.y + 1.2, t.z);
        this.particles.puff(t.x, t.y, t.z, 0.6, 2);
        this.pushTelemetry(`Shield Bash stunned ${t.name}!`, 'positive');
      }
    });
  }

  private resolveMeleeHit(attacker: BattleUnit, defender: BattleUnit, rawDmg: number, speedMult: number): void {
    const blocked = defender.shieldHp > 0 && Math.random() < (defender.isPlayer && this.settings.autoBlockAssist ? 0.52 : 0.28);
    if (blocked) {
      defender.shieldHp = Math.max(0, defender.shieldHp - rawDmg * 0.65);
      defender.guardTimer = 0.55;
      defender.rig?.jolt(0.45);
      audio.playShieldBlock();
      this.particles.shieldFlash(
        defender.x + (attacker.x - defender.x) * 0.3,
        defender.y + (defender.rig?.mounted ? 2 : 1.3),
        defender.z + (attacker.z - defender.z) * 0.3
      );
      if (attacker.isPlayer || defender.isPlayer) {
        this.pushTelemetry(`Shield deflect! (${Math.round(rawDmg * 0.65)} absorbed) · Speed ${(speedMult * 4.5).toFixed(1)} m/s`, 'neutral');
      }
      return;
    }
    this.applyDamage(defender, rawDmg, attacker.name, attacker.troopDef.weaponName, attacker.side, attacker.x, attacker.z);
  }

  private applyDamage(target: BattleUnit, rawDmg: number, attackerName: string, weaponName: string, side: 'ally' | 'enemy', fromX: number, fromZ: number): void {
    const absorbed = Math.min(rawDmg * 0.48, target.troopDef.armor * 0.35);
    const finalDmg = Math.max(5, Math.round(rawDmg - absorbed));
    target.hp = Math.max(0, target.hp - finalDmg);
    target.stunTimer = Math.max(target.stunTimer, 0.16);
    audio.playMetalClang(0.8);

    const dx = target.x - fromX;
    const dz = target.z - fromZ;
    const d = Math.max(0.1, Math.hypot(dx, dz));
    const front = -(dx * Math.sin(target.yaw) + dz * Math.cos(target.yaw)) / d;
    const side01 = (dx * Math.cos(target.yaw) - dz * Math.sin(target.yaw)) / d;
    const chestY = target.y + (target.rig?.mounted ? 2 : 1.25);
    this.particles.sparks(target.x - (dx / d) * 0.25, chestY, target.z - (dz / d) * 0.25, 7);
    target.rig?.jolt(0.5 + Math.min(0.5, finalDmg / 60), side01);
    if (!target.rig?.mounted) {
      target.pushX += (dx / d) * 0.22;
      target.pushZ += (dz / d) * 0.22;
    }

    if (side === 'ally' && attackerName === 'You') {
      this.pushTelemetry(`Hit ${target.name} for ${finalDmg} (${Math.round(absorbed)} absorbed by armor) +12 XP`, 'positive');
      this.damagePopups.push({ id: this.nextEventId++, amount: finalDmg, label: target.hp <= 0 ? 'Knocked down' : 'Hit', isMount: !!target.rig?.mounted, until: this.elapsed + 1.1 });
    } else if (target.isPlayer) {
      this.pushTelemetry(`Glancing blow: -${finalDmg} HP (${Math.round(absorbed)} armor absorb)`, 'negative');
    }

    if (target.hp <= 0 && target.alive) {
      target.alive = false;
      target.pending = null;
      if (target.rig) {
        target.rig.root.position.set(target.x, target.y, target.z);
        const { settle, horse } = target.rig.fall(front > 0);
        target.fallTimer = settle + 0.15;
        if (this.battleSetup?.type !== 'naval') this.particles.puff(target.x, target.y, target.z, 0.8, 3);
        if (horse) {
          this.modeRoot.add(horse.root);
          this.strays.push({ horse, yaw: horse.root.rotation.y, speed: Math.max(4, Math.hypot(target.vx, target.vz)), t: 0 });
        }
      }
      const isBlunt = weaponName.toLowerCase().includes('mace') || weaponName.toLowerCase().includes('club');
      const outcome: BattleKillFeedItem['outcome'] = isBlunt ? 'Unconscious' : Math.random() < 0.45 ? 'Knocked Out' : 'Defeated';
      if (side === 'ally') {
        if (attackerName === 'You') this.playerKills += 1;
        if (outcome === 'Unconscious' || outcome === 'Knocked Out') this.captivesTaken += 1;
      }
      this.battleKillFeed.unshift({
        id: this.nextEventId++,
        attacker: attackerName,
        victim: target.name,
        weapon: weaponName,
        side,
        outcome,
      });
      if (this.battleKillFeed.length > 6) this.battleKillFeed.pop();
    }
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
    if (!rig) return;
    if (u.pushX !== 0 || u.pushZ !== 0) {
      const k = 1 - Math.exp(-dt * 12);
      u.x += u.pushX * k;
      u.z += u.pushZ * k;
      u.pushX *= 1 - k;
      u.pushZ *= 1 - k;
      if (Math.abs(u.pushX) + Math.abs(u.pushZ) < 0.01) { u.pushX = 0; u.pushZ = 0; }
      this.confine(u);
    }
    const ground = this.sampleBattleY(u.x, u.z);
    const hop = u.isPlayer && this.jumpTimer > 0 ? this.jumpTimer / 0.72 : 0;
    u.y = ground;
    const m = u.motion;
    m.distance = Math.hypot(this.camera.position.x - u.x, this.camera.position.y - u.y, this.camera.position.z - u.z);
    if (u.alive) {
      rig.root.position.set(u.x, ground + 4 * hop * (1 - hop) * (rig.mounted ? 0.85 : 0.6), u.z);
      rig.root.rotation.y = u.yaw;
      const fwd = u.vx * Math.sin(u.yaw) + u.vz * Math.cos(u.yaw);
      const left = u.vx * Math.cos(u.yaw) - u.vz * Math.sin(u.yaw);
      m.speed = Math.hypot(u.vx, u.vz) / rig.root.scale.x;
      m.angle = Math.atan2(left, fwd);
      if (dt > 0) m.yawRate = THREE.MathUtils.damp(m.yawRate, Math.atan2(Math.sin(u.yaw - u.lastYaw), Math.cos(u.yaw - u.lastYaw)) / dt, 12, dt);
      u.lastYaw = u.yaw;
      m.blocking = (u.isPlayer && this.playerBlocking && this.battleRunning) || u.guardTimer > 0;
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

  /** Settled bodies become static meshes; loose horses run off, slow down and are frozen too. */
  private tickFallen(dt: number): void {
    this.battleUnits.forEach((u) => {
      if (u.alive || !u.rig) return;
      u.fallTimer -= dt;
      if (u.fallTimer > 0) return;
      this.keepFallen(u.rig.bake());
      u.rig.dispose();
      u.rig = null;
    });
    this.battleUnits = this.battleUnits.filter((u) => u.alive || u.rig || u.id === this.playerUnitId);
    for (let i = this.strays.length - 1; i >= 0; i--) {
      const s = this.strays[i];
      s.t += dt;
      const p = s.horse.root.position;
      s.speed = s.t < 2.2 ? THREE.MathUtils.damp(s.speed, 7.5, 1.5, dt) : THREE.MathUtils.damp(s.speed, 0, 0.9, dt);
      if (s.speed < 0.3) s.speed = 0;
      // Curve away from the press of bodies
      s.yaw += (p.x > 0 ? 0.35 : -0.35) * Math.min(1, s.speed / 4) * dt;
      p.x += Math.sin(s.yaw) * s.speed * dt;
      p.z += Math.cos(s.yaw) * s.speed * dt;
      p.y = this.sampleBattleY(p.x, p.z);
      s.horse.root.rotation.y = s.yaw;
      s.horse.update(dt, s.speed, this.slopeAt(p.x, p.z, s.yaw));
      if (s.speed === 0 && s.t > 8) {
        this.keepFallen(s.horse.bake());
        s.horse.dispose();
        this.strays.splice(i, 1);
      }
    }
  }

  private keepFallen(mesh: THREE.Object3D): void {
    this.modeRoot.add(mesh);
    this.lighting.adopt(mesh);
    this.fallenMeshes.push(mesh);
    while (this.fallenMeshes.length > this.spec.maxFallen) {
      const old = this.fallenMeshes.shift()!;
      this.disposeTree(old);
      old.removeFromParent();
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
    const sx = (Math.random() - 0.5) * this.battleShake;
    const sy = (Math.random() - 0.5) * this.battleShake;

    if (!player) return;
    const firstPerson = this.battleCamMode === '1p' && player.alive;
    this.battleUnits.forEach((u) => { if (u.rig && u.alive) u.rig.setFirstPerson(firstPerson && u === player); });
    const yaw = player.isPlayer ? this.battleCamYaw : player.yaw;
    if (firstPerson) {
      const eyeH = player.rig?.mounted ? 2.55 : 1.72;
      if (player.rig) player.rig.headPosition(_v1);
      else _v1.set(player.x, player.y + eyeH, player.z);
      this.camera.position.set(_v1.x + Math.sin(yaw) * 0.12 + sx, _v1.y + 0.12 + sy, _v1.z + Math.cos(yaw) * 0.12);
      this.camera.lookAt(
        _v1.x + Math.sin(yaw) * 14,
        _v1.y - Math.sin(this.battleCamPitch - 0.12) * 14,
        _v1.z + Math.cos(yaw) * 14
      );
    } else if (this.battleCamMode === 'overhead') {
      this.camera.position.set(player.x, player.y + 38, player.z + 24);
      this.camera.lookAt(player.x, player.y, player.z - 4);
    } else {
      const mounted = !!player.troopDef.mounted;
      const dist = mounted ? 7.6 : 5.8;
      const height = mounted ? 3.8 : 2.9;
      const side = this.mastSidestep(player, yaw, dist);
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, player.x - Math.sin(yaw) * dist - Math.cos(yaw) * side + sx, 8, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, player.y + height + this.battleCamPitch * 4 + sy, 8, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, player.z - Math.cos(yaw) * dist + Math.sin(yaw) * side, 8, dt);
      if (this.battleSetup?.type !== 'naval') this.camera.position.y = Math.max(this.camera.position.y, this.sampleBattleY(this.camera.position.x, this.camera.position.z) + 0.6);
      this.camera.lookAt(player.x + Math.sin(yaw) * 3, player.y + 1.4, player.z + Math.cos(yaw) * 3);
    }
  }

  private pushTelemetry(text: string, tone: BattleTelemetryEvent['tone']): void {
    this.battleTelemetry.unshift({ id: this.nextEventId++, text, tone });
    if (this.battleTelemetry.length > 5) this.battleTelemetry.pop();
  }

  private emitBattleSnapshot(): void {
    if (!this.onBattleSnapshot || !this.battleSetup) return;
    const player = this.battleUnits.find((u) => u.id === this.playerUnitId);
    this.damagePopups = this.damagePopups.filter((d) => d.until > this.elapsed);
    const aim = player ? this.enemyInSight(player) : null;
    const allyAlive = this.battleUnits.filter((u) => u.side === 'ally' && u.alive).length;
    const enemyAlive = this.battleUnits.filter((u) => u.side === 'enemy' && u.alive).length;
    this.onBattleSnapshot({
      running: this.battleRunning,
      type: this.battleSetup.type,
      title: this.battleSetup.title,
      allyTotal: allyAlive + this.allyQueue.length,
      allyAlive,
      allyReserve: this.allyQueue.length,
      enemyTotal: enemyAlive + this.enemyQueue.length,
      enemyAlive,
      enemyReserve: this.enemyQueue.length,
      playerHp: player?.hp ?? 0,
      playerMaxHp: player?.maxHp ?? 100,
      mountHp: player?.mountHp ?? 0,
      mountMaxHp: player?.mountMaxHp ?? 0,
      isMounted: !!player?.troopDef.mounted && this.battleSetup.type !== 'naval',
      shieldHp: player?.shieldHp ?? 0,
      shieldMaxHp: player?.shieldMaxHp ?? 0,
      ammo: player?.ammo ?? 0,
      maxAmmo: player?.maxAmmo ?? 0,
      activeWeaponSlot: this.activeWeaponSlot,
      activeWeaponName: this.activeWeaponSlot === 2 ? 'Bow / Javelin' : (player?.troopDef.weaponName || 'Spathion'),
      weaponMode: this.weaponModeAlt ? '2H / Alt' : 'Standard',
      cameraMode: this.battleCamMode,
      selectedSquad: this.selectedSquad,
      currentOrder: this.currentOrder,
      currentFormation: this.currentFormation,
      slowMo: this.slowMo,
      playerDown: !!player && !player.alive,
      spectatingName: player?.name || 'Commander',
      gateHp: this.battleSetup.type === 'siege' ? this.siegeGateHp : undefined,
      gateMaxHp: this.battleSetup.type === 'siege' ? this.siegeGateMaxHp : undefined,
      shipSpeedPct: this.battleSetup.type === 'naval' ? Math.round((this.navalShipSpeed / 8.5) * 100) : undefined,
      shipSailMode: this.battleSetup.type === 'naval' ? this.navalSailMode : undefined,
      enemyShipHp: this.battleSetup.type === 'naval' ? this.navalEnemyHp : undefined,
      playerShipHp: this.battleSetup.type === 'naval' ? this.navalPlayerHp : undefined,
      killFeed: [...this.battleKillFeed],
      telemetry: [...this.battleTelemetry],
      outcome: this.battleOutcome,
      playerKills: this.playerKills,
      captivesTaken: this.captivesTaken,
      lootGold: this.lootGold,
      renownEarned: this.battleOutcome === 'victory' ? 12 + this.playerKills * 2 : 0,
      xpEarned: this.xpEarned,
      activeUnitCount: allyAlive + enemyAlive,
      fps: Math.round(this.liveFps),
      drawCalls: this.drawCalls,
      attackDir: this.lastAttackTimer > 0 ? this.lastAttackDir ?? undefined : undefined,
      isBlocking: !!player?.isPlayer && this.playerBlocking,
      targetName: aim?.name,
      targetDistance: aim?.distance,
      damagePopups: this.damagePopups.map(({ until: _until, ...d }) => d),
    });
  }

  /** Closest living enemy inside a narrow cone ahead of the camera. */
  private enemyInSight(player: BattleUnit): { name: string; distance: number } | null {
    let best: { name: string; distance: number } | null = null;
    this.battleUnits.forEach((u) => {
      if (u.side === 'ally' || !u.alive) return;
      const dx = u.x - player.x;
      const dz = u.z - player.z;
      const d = Math.hypot(dx, dz);
      const facing = (dx * Math.sin(this.battleCamYaw) + dz * Math.cos(this.battleCamYaw)) / Math.max(0.1, d);
      if (d < 40 && facing > 0.94 && (!best || d < best.distance)) best = { name: u.name, distance: d };
    });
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
    this.surfaces.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
