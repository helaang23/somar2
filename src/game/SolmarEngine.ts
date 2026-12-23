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
import {
  IS_SOFTWARE_GL,
  createLightRig,
  getQualitySpec,
  setupStudioEnvironment,
  type SceneLightRig,
} from './lighting';
import {
  buildHumanoidRig,
  buildSettlementMiniature,
  buildShipMesh,
  buildSmithyWeaponPreview,
  type ArticulatedSoldier,
} from './models';
import { createBannerTexture, createProceduralTextures, type ProceduralTextureSet } from './textures';

export type EngineMode = 'menu' | 'studio' | 'dialogue' | 'forge' | 'campaign' | 'battle';

interface BattleUnit {
  id: number;
  name: string;
  side: 'ally' | 'enemy';
  isPlayer: boolean;
  troopDef: TroopDef;
  squad: Exclude<SquadGroup, 'all'>;
  rig: ArticulatedSoldier;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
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
  attackTimer: number;
  attackCooldown: number;
  hitFlash: number;
  order: OrderType;
  targetX: number;
  targetZ: number;
  targetUnitId: number | null;
}

interface SparkParticle {
  mesh: THREE.Sprite;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface Projectile {
  mesh: THREE.Mesh;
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

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _m1 = new THREE.Matrix4();
const _q1 = new THREE.Quaternion();
const _euler = new THREE.Euler();

export class SolmarEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private lightRig: SceneLightRig;
  private textures: ProceduralTextureSet;
  public input: InputManager;

  private mode: EngineMode = 'menu';
  private settings: GameSettings;
  private frameId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private liveFps = 60;
  private snapshotTimer = 0;

  private modeRoot = new THREE.Group();
  private disposableMeshes: THREE.Object3D[] = [];
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private campaignGroundMesh: THREE.Mesh | null = null;
  private resizeObserver: ResizeObserver;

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
  private forgeWeaponScale = 1.0;

  // Campaign mode refs
  private campaignState: CampaignState | null = null;
  private campaignPlayerPawn: THREE.Group | null = null;
  private campaignPlayerShip: THREE.Group | null = null;
  private campaignTargetMarker: THREE.Mesh | null = null;
  private campaignPartyMeshes = new Map<string, THREE.Group>();
  private campaignSettlementGroups = new Map<string, THREE.Group>();
  private campaignWaterMesh: THREE.Mesh | null = null;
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
  private battleRunning = false;
  private battleOutcome: BattleSnapshot['outcome'] = 'ongoing';
  private battleCamMode: CameraMode = '3p';
  private battleCamYaw = Math.PI;
  private battleCamPitch = 0.25;
  private battleShake = 0;
  private hitstopTimer = 0;
  private selectedSquad: SquadGroup = 'all';
  private currentFormation: FormationType = 'line';
  private currentOrder: OrderType = 'charge';
  private slowMo = false;
  private playerUnitId = 0;
  private activeWeaponSlot = 0;
  private weaponModeAlt = false;
  private battleKillFeed: BattleKillFeedItem[] = [];
  private battleTelemetry: BattleTelemetryEvent[] = [];
  private nextEventId = 1;
  private playerKills = 0;
  private captivesTaken = 0;
  private lootGold = 0;
  private xpEarned = 0;
  private sparks: SparkParticle[] = [];
  private projectiles: Projectile[] = [];
  private battleDustPoints: THREE.Points | null = null;

  // Siege specific
  private siegeGateMesh: THREE.Mesh | null = null;
  private siegeRamMesh: THREE.Group | null = null;
  private siegeGateHp = 0;
  private siegeGateMaxHp = 500;
  private siegeRamZ = 34;

  // Naval specific
  private navalPlayerShip: THREE.Group | null = null;
  private navalEnemyShip: THREE.Group | null = null;
  private navalWaterMesh: THREE.Mesh | null = null;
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

    const spec = getQualitySpec(settings.quality);
    this.renderer = new THREE.WebGLRenderer({
      antialias: !IS_SOFTWARE_GL,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(spec.dpr);
    this.renderer.shadowMap.enabled = !IS_SOFTWARE_GL;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    setupStudioEnvironment(this.renderer, this.scene);

    this.camera = new THREE.PerspectiveCamera(
      52,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.2,
      460
    );

    this.lightRig = createLightRig(this.scene, spec.shadowSize);
    this.lightRig.applyMood(settings.timeMood, this.scene, this.renderer, spec.fogDensity);

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.scene.add(this.modeRoot);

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

  public updateSettings(settings: GameSettings): void {
    this.settings = settings;
    const spec = getQualitySpec(settings.quality);
    this.renderer.setPixelRatio(spec.dpr);
    if (this.mode !== 'forge' && this.mode !== 'dialogue') {
      this.lightRig.applyMood(settings.timeMood, this.scene, this.renderer, spec.fogDensity);
    }
  }

  public getStats(): { fps: number; drawCalls: number; activeUnits: number } {
    return {
      fps: Math.round(this.liveFps),
      drawCalls: this.renderer.info.render.calls,
      activeUnits: this.battleUnits.filter((u) => u.alive).length,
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

  private clearModeScene(): void {
    this.modeRoot.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material?.dispose();
        }
      }
    });
    this.modeRoot.clear();
    this.disposableMeshes = [];
    this.campaignGroundMesh = null;
    this.campaignPlayerPawn = null;
    this.campaignPlayerShip = null;
    this.campaignTargetMarker = null;
    this.campaignWaterMesh = null;
    this.campaignPartyMeshes.clear();
    this.campaignSettlementGroups.clear();
    this.studioHeroGroup = null;
    this.forgeWeaponGroup = null;
    this.forgeEmberLight = null;
    this.battleUnits = [];
    this.sparks = [];
    this.projectiles = [];
    this.battleDustPoints = null;
    this.siegeGateMesh = null;
    this.siegeRamMesh = null;
    this.navalPlayerShip = null;
    this.navalEnemyShip = null;
    this.navalWaterMesh = null;
  }

  // ==================== 1. MENU SCENE ====================
  public buildMenuScene(): void {
    this.mode = 'menu';
    this.battleRunning = false;
    this.clearModeScene();
    const spec = getQualitySpec(this.settings.quality);
    this.lightRig.applyMood('golden', this.scene, this.renderer, spec.fogDensity);
    audio.setAmbientMode('wind');

    // Rolling sunlit ridge ground
    const groundGeo = new THREE.PlaneGeometry(180, 180, 36, 36);
    groundGeo.rotateX(-Math.PI / 2);
    const pos = groundGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, Math.sin(x * 0.04) * Math.cos(z * 0.045) * 1.4 - (Math.hypot(x, z) > 40 ? 0.8 : 0));
    }
    groundGeo.computeVertexNormals();
    const ground = new THREE.Mesh(
      groundGeo,
      new THREE.MeshStandardMaterial({ color: 0x5D633A, roughness: 0.92, metalness: 0.02 })
    );
    ground.receiveShadow = true;
    this.modeRoot.add(ground);

    // Distant stone citadel bastion
    const stoneMat = new THREE.MeshStandardMaterial({ map: this.textures.stoneMap, bumpMap: this.textures.stoneBump, bumpScale: 0.06, roughness: 0.85 });
    const wall = new THREE.Mesh(new THREE.BoxGeometry(28, 7.5, 4), stoneMat);
    wall.position.set(0, 3.6, -18);
    wall.castShadow = true;
    wall.receiveShadow = true;
    this.modeRoot.add(wall);
    [-12, 0, 12].forEach((tx, idx) => {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.0, idx === 1 ? 15 : 11, 10), stoneMat);
      tower.position.set(tx, idx === 1 ? 7.2 : 5.2, -18);
      tower.castShadow = true;
      this.modeRoot.add(tower);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(3.2, 3.2, 10), new THREE.MeshStandardMaterial({ color: 0x5E2A25, roughness: 0.78 }));
      roof.position.set(tx, idx === 1 ? 16.3 : 12.3, -18);
      this.modeRoot.add(roof);
    });

    // Pine silhouettes framing valley
    this.scatterTrees(this.modeRoot, 44, (x, z) => (Math.hypot(x, z + 10) > 18 ? Math.sin(x * 0.04) * Math.cos(z * 0.045) * 1.4 - (Math.hypot(x, z) > 40 ? 0.8 : 0) : null));

    // Prominent fractured-sun imperial banner in foreground
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 6.2, 8), new THREE.MeshStandardMaterial({ map: this.textures.oakMap, roughness: 0.8 }));
    pole.position.set(2.4, 3.1, -2.5);
    pole.castShadow = true;
    this.modeRoot.add(pole);

    const sunBanner: BannerConfig = {
      pattern: 'sunburst',
      primaryColor: '#7A2D2A',
      secondaryColor: '#3C1614',
      emblem: 'sun',
      emblemColor: '#EBC266',
      motto: 'Claim the Split Sun',
    };
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(1.85, 3.0, 4, 6),
      new THREE.MeshStandardMaterial({ map: createBannerTexture(sunBanner), roughness: 0.85, side: THREE.DoubleSide })
    );
    flag.position.set(3.4, 4.5, -2.5);
    flag.name = 'menuFlag';
    this.modeRoot.add(flag);

    // Hero commander + flanked escort + mounted knight
    const commander = buildHumanoidRig(this.textures, { culture: 'aurelia', helmetStyle: 'winged', weaponKind: 'sword_1h', armorTier: 5, clothColor: '#7A2D2A' });
    commander.root.position.set(1.2, 0.15, -1.8);
    commander.root.rotation.y = -0.35;
    this.modeRoot.add(commander.root);

    const cav = buildHumanoidRig(this.textures, { culture: 'brevand', helmetStyle: 'great', weaponKind: 'lance', mounted: true, armorTier: 5, clothColor: '#8C2D23' });
    cav.root.position.set(-2.6, 0.1, -4.6);
    cav.root.rotation.y = 0.45;
    this.modeRoot.add(cav.root);

    const guard = buildHumanoidRig(this.textures, { culture: 'aurelia', helmetStyle: 'spangen', weaponKind: 'spear', armorTier: 4, clothColor: '#6E2A2A' });
    guard.root.position.set(4.5, 0.1, -3.5);
    guard.root.rotation.y = -0.5;
    this.modeRoot.add(guard.root);

    this.addDustMotes(this.modeRoot, 120, 40);
  }

  // ==================== 2. STUDIO PREVIEW (Creation / Inventory / Character) ====================
  public buildStudioScene(culture: CultureId, clothColor?: string, helmetStyle: TroopDef['helmetStyle'] = 'spangen', weaponKind: TroopDef['weaponKind'] = 'sword_1h', mounted = false): void {
    this.mode = 'studio';
    this.battleRunning = false;
    this.clearModeScene();
    this.lightRig.applyMood('golden', this.scene, this.renderer, 0.025);
    this.scene.background = new THREE.Color(0x1C1611);
    this.scene.fog = new THREE.FogExp2(0x1C1611, 0.04);

    // Engraved bronze-stone pedestal
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 1.85, 0.28, 24),
      new THREE.MeshStandardMaterial({ map: this.textures.stoneMap, color: 0x4A3E32, roughness: 0.72, metalness: 0.15 })
    );
    plinth.position.y = -0.14;
    plinth.receiveShadow = true;
    this.modeRoot.add(plinth);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.56, 0.04, 8, 36),
      new THREE.MeshStandardMaterial({ map: this.textures.brassMap, roughness: 0.28, metalness: 0.88 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.0;
    this.modeRoot.add(ring);

    const rig = buildHumanoidRig(this.textures, {
      culture,
      clothColor: clothColor || CULTURES[culture].palette.clothTint,
      helmetStyle,
      weaponKind,
      mounted,
      armorTier: 4,
    });
    this.studioHeroGroup = rig.root;
    this.studioYaw = 0.32;
    this.modeRoot.add(rig.root);

    this.camera.position.set(0, mounted ? 1.9 : 1.35, mounted ? 5.2 : 3.65);
    this.camera.lookAt(0, mounted ? 1.35 : 0.96, 0);
  }

  // ==================== 3. DIALOGUE CLOSE-UP (Leader + 2 Guards) ====================
  public buildDialogueScene(culture: CultureId, clothColor?: string): void {
    this.mode = 'dialogue';
    this.battleRunning = false;
    this.clearModeScene();
    this.scene.background = new THREE.Color(0x201A15);
    this.scene.fog = new THREE.FogExp2(0x201A15, 0.055);
    this.lightRig.key.color.setHex(0xFFD292);
    this.lightRig.key.intensity = 2.8;
    this.lightRig.key.position.set(-8, 12, 10);
    this.lightRig.hemi.intensity = 0.72;
    this.lightRig.rim.color.setHex(0xB89870);
    this.lightRig.rim.intensity = 0.85;

    // Dark rocky cliff backdrop
    const cliff = new THREE.Mesh(
      new THREE.PlaneGeometry(42, 22),
      new THREE.MeshStandardMaterial({ map: this.textures.stoneMap, color: 0x3A322A, roughness: 0.94 })
    );
    cliff.position.set(0, 5, -9);
    this.modeRoot.add(cliff);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.MeshStandardMaterial({ map: this.textures.stoneMap, color: 0x4A4035, roughness: 0.9 })
    );
    floor.rotation.x = -Math.PI / 2;
    this.modeRoot.add(floor);

    const leader = buildHumanoidRig(this.textures, {
      culture,
      clothColor: clothColor || CULTURES[culture].palette.clothTint,
      helmetStyle: 'winged',
      weaponKind: 'sword_1h',
      armorTier: 5,
    });
    leader.root.position.set(0, 0, 0);
    this.modeRoot.add(leader.root);

    [-1.45, 1.45].forEach((gx) => {
      const guard = buildHumanoidRig(this.textures, {
        culture,
        clothColor: clothColor || CULTURES[culture].palette.clothTint,
        helmetStyle: 'spangen',
        weaponKind: 'spear',
        armorTier: 4,
      });
      guard.root.position.set(gx, 0, -1.35);
      guard.root.rotation.y = gx > 0 ? -0.25 : 0.25;
      this.modeRoot.add(guard.root);
    });

    this.camera.position.set(0, 1.62, 2.75);
    this.camera.lookAt(0, 1.32, 0);
  }

  // ==================== 4. 3D SMITHING FORGE ====================
  public buildForgeScene(sizeScale = 1.0): void {
    this.mode = 'forge';
    this.battleRunning = false;
    this.forgeWeaponScale = sizeScale;
    this.clearModeScene();
    audio.setAmbientMode('forge');

    this.scene.background = new THREE.Color(0x140E0A);
    this.scene.fog = new THREE.FogExp2(0x140E0A, 0.045);
    this.lightRig.key.color.setHex(0xDCE8FF); // cool-white diagonal blade sheen
    this.lightRig.key.intensity = 2.4;
    this.lightRig.key.position.set(9, 10, 8);
    this.lightRig.hemi.color.setHex(0x524034);
    this.lightRig.hemi.groundColor.setHex(0x3B1D0E);
    this.lightRig.hemi.intensity = 0.65;
    this.lightRig.rim.color.setHex(0xFF7B2C);
    this.lightRig.rim.intensity = 1.5;

    // Dramatic ember hearth glow from below-center
    const emberLight = new THREE.PointLight(0xFF6B1E, 26, 22, 1.6);
    emberLight.position.set(0, -1.4, 1.2);
    this.modeRoot.add(emberLight);
    this.forgeEmberLight = emberLight;

    // Stone smithy interior backdrop wall & hearth
    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 18),
      new THREE.MeshStandardMaterial({ map: this.textures.stoneMap, color: 0x352D26, roughness: 0.92 })
    );
    wall.position.set(0, 2, -6);
    this.modeRoot.add(wall);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 24),
      new THREE.MeshStandardMaterial({ map: this.textures.oakMap, color: 0x2F221A, roughness: 0.88 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -2.1;
    this.modeRoot.add(floor);

    // Ember bed & barrels
    const hearth = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.65, 1.8),
      new THREE.MeshStandardMaterial({ color: 0xFF5511, emissive: 0xFF4408, emissiveIntensity: 2.2, roughness: 0.9 })
    );
    hearth.position.set(0, -1.85, -1.5);
    this.modeRoot.add(hearth);

    [-3.6, 3.8].forEach((bx) => {
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.65, 0.7, 1.45, 12),
        new THREE.MeshStandardMaterial({ map: this.textures.oakMap, roughness: 0.84 })
      );
      barrel.position.set(bx, -1.35, -2.5);
      this.modeRoot.add(barrel);
    });

    // Floating oversized diagonal steel weapon preview
    const blade = buildSmithyWeaponPreview(this.textures, sizeScale * 1.15);
    blade.position.set(-0.35, 0.2, 0.5);
    blade.rotation.set(0.08, 0.35, -0.78);
    this.forgeWeaponGroup = blade;
    this.modeRoot.add(blade);

    this.addDustMotes(this.modeRoot, 65, 10, 0xFF9E44);
    this.camera.position.set(0, 0.35, 5.2);
    this.camera.lookAt(-0.2, 0.1, 0);
  }

  public setForgeWeaponScale(scale: number): void {
    this.forgeWeaponScale = scale;
    if (this.forgeWeaponGroup) {
      this.forgeWeaponGroup.scale.setScalar(scale * 1.15);
    }
  }

  // ==================== 5. CAMPAIGN 3D WORLD MAP ====================
  public buildCampaignScene(state: CampaignState): void {
    this.mode = 'campaign';
    this.battleRunning = false;
    this.campaignState = state;
    this.clearModeScene();
    const spec = getQualitySpec(this.settings.quality);
    this.lightRig.applyMood(this.settings.timeMood, this.scene, this.renderer, spec.fogDensity * 0.65);
    audio.setAmbientMode('wind');

    // Organic continent terrain mesh with vertex-color biome blending
    const segs = 112;
    const size = WORLD_HALF_SIZE * 2;
    const tGeo = new THREE.PlaneGeometry(size, size, segs, segs);
    tGeo.rotateX(-Math.PI / 2);
    const pos = tGeo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cTemp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = getCampaignHeight(x, z);
      pos.setY(i, h);
      const biome = getCampaignBiome(x, z);
      if (biome === 'sea') cTemp.setHex(0x8D7E5C);
      else if (biome === 'coast') cTemp.setHex(0xCBB788); // cream sandy shores
      else if (biome === 'mountain') cTemp.setHex(h > 7.8 ? 0xD2D4D6 : 0x9C9282);
      else if (biome === 'snow') cTemp.setHex(0xCBD4DC);
      else if (biome === 'desert') cTemp.setHex(0xC9A86A);
      else if (biome === 'forest') cTemp.setHex(0x425C36);
      else {
        // Olive meadow blending with subtle ochre trade-road streaks
        const roadWave = Math.abs(Math.sin(x * 0.045 + z * 0.02)) < 0.09 || Math.abs(Math.cos(z * 0.05 - x * 0.015)) < 0.08;
        cTemp.setHex(roadWave ? 0x9B8454 : 0x62733C);
      }
      // Gentle height shade
      cTemp.offsetHSL(0, 0, Math.min(0.08, Math.max(-0.08, (h - 2.0) * 0.012)));
      colors[i * 3] = cTemp.r;
      colors[i * 3 + 1] = cTemp.g;
      colors[i * 3 + 2] = cTemp.b;
    }
    tGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    tGeo.computeVertexNormals();

    const terrain = new THREE.Mesh(
      tGeo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.02 })
    );
    terrain.receiveShadow = true;
    terrain.name = 'campaignGround';
    this.campaignGroundMesh = terrain;
    this.modeRoot.add(terrain);

    // Clear steel-blue sea with animated ripple
    const seaGeo = new THREE.PlaneGeometry(size * 1.4, size * 1.4, 24, 24);
    seaGeo.rotateX(-Math.PI / 2);
    const seaMat = new THREE.MeshPhysicalMaterial({
      color: 0x2B5B78,
      bumpMap: this.textures.waterNormal,
      bumpScale: 0.12,
      roughness: 0.22,
      metalness: 0.25,
      clearcoat: 0.65,
      transparent: true,
      opacity: 0.9,
    });
    const sea = new THREE.Mesh(seaGeo, seaMat);
    sea.position.y = SEA_LEVEL;
    this.campaignWaterMesh = sea;
    this.modeRoot.add(sea);

    // Dense dark-pine InstancedMesh groves across mainland
    this.scatterTrees(this.modeRoot, 360, (x, z) => {
      const b = getCampaignBiome(x, z);
      if (b !== 'forest' && b !== 'meadow') return null;
      const nearTown = state.settlements.some((s) => Math.hypot(s.x - x, s.z - z) < 9);
      if (nearTown) return null;
      if (b === 'meadow' && Math.random() > 0.35) return null;
      return getCampaignHeight(x, z);
    });

    // Miniature walled stone towns/castles/ports/villages with vertical faction banners
    state.settlements.forEach((s) => {
      const k = state.kingdoms.find((kg) => kg.id === s.ownerKingdom);
      const banner = k?.banner || state.hero.banner;
      const mini = buildSettlementMiniature(this.textures, s, banner);
      const y = Math.max(SEA_LEVEL + 0.15, getCampaignHeight(s.x, s.z));
      mini.position.set(s.x, y, s.z);
      mini.userData = { settlementId: s.id };
      this.campaignSettlementGroups.set(s.id, mini);
      this.modeRoot.add(mini);
    });

    // Player pawn (mounted commander) + coastal ship pawn
    const pawn = buildHumanoidRig(this.textures, {
      culture: state.hero.culture,
      clothColor: state.hero.banner.primaryColor,
      helmetStyle: 'winged',
      mounted: true,
      armorTier: 5,
      scale: 1.55,
    });
    this.campaignPlayerPawn = pawn.root;
    this.modeRoot.add(pawn.root);

    const pShip = buildShipMesh(this.textures, state.currentShipType === 'none' ? 'roundship' : state.currentShipType, state.hero.banner.primaryColor);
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
    this.campaignCamFocus.set(state.partyX, 1.5, state.partyZ);
    this.orbitDist = 42;
    this.orbitPitch = 0.72;
  }

  public syncCampaignState(state: CampaignState): void {
    this.campaignState = state;
    if (this.mode !== 'campaign') return;

    const py = state.partyOnShip ? SEA_LEVEL + 0.15 : Math.max(SEA_LEVEL + 0.2, getCampaignHeight(state.partyX, state.partyZ));
    if (this.campaignPlayerPawn) {
      this.campaignPlayerPawn.visible = !state.partyOnShip;
      this.campaignPlayerPawn.position.set(state.partyX, py, state.partyZ);
    }
    if (this.campaignPlayerShip) {
      this.campaignPlayerShip.visible = state.partyOnShip;
      this.campaignPlayerShip.position.set(state.partyX, SEA_LEVEL + 0.1, state.partyZ);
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
    for (const [id, mesh] of this.campaignPartyMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.modeRoot.remove(mesh);
        this.campaignPartyMeshes.delete(id);
      }
    }

    state.mapParties.forEach((p) => {
      let mesh = this.campaignPartyMeshes.get(p.id);
      if (!mesh) {
        if (p.isNaval) {
          mesh = buildShipMesh(this.textures, 'ghurab', '#4A2424');
          mesh.scale.setScalar(0.42);
        } else {
          const isLord = p.kind === 'lord';
          const k = state.kingdoms.find((kg) => kg.id === p.kingdom);
          const rig = buildHumanoidRig(this.textures, {
            culture: k?.culture || 'aurelia',
            clothColor: isLord ? k?.banner.primaryColor : '#3A2D28',
            helmetStyle: isLord ? 'spangen' : 'hood',
            mounted: isLord,
            armorTier: isLord ? 4 : 2,
            scale: isLord ? 1.35 : 1.15,
          });
          mesh = rig.root;
        }
        mesh.userData = { partyId: p.id };
        this.campaignPartyMeshes.set(p.id, mesh);
        this.modeRoot.add(mesh);
      }
      const y = p.isNaval ? SEA_LEVEL + 0.1 : Math.max(SEA_LEVEL + 0.2, getCampaignHeight(p.x, p.z));
      mesh.position.set(p.x, y, p.z);
      if (Math.abs(p.vx) + Math.abs(p.vz) > 0.05) {
        mesh.rotation.y = Math.atan2(p.vx, p.vz);
      }
    });
  }

  // ==================== 6. BATTLE / SIEGE / ARENA / NAVAL ====================
  public startBattleScene(setup: ActiveBattleSetup, heroCulture: CultureId, heroBanner: BannerConfig): void {
    this.mode = 'battle';
    this.battleSetup = setup;
    this.battleRunning = true;
    this.battleOutcome = 'ongoing';
    this.battleKillFeed = [];
    this.battleTelemetry = [];
    this.playerKills = 0;
    this.captivesTaken = 0;
    this.lootGold = 0;
    this.xpEarned = 0;
    this.slowMo = false;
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

    this.clearModeScene();
    const spec = getQualitySpec(this.settings.quality);
    const mood: TimeMood = setup.type === 'arena' ? 'golden' : this.settings.timeMood;
    this.lightRig.applyMood(mood, this.scene, this.renderer, spec.fogDensity * (setup.type === 'naval' ? 0.55 : 0.9));
    audio.setAmbientMode('battle');
    audio.playHorn();

    // Build terrain / arena / siege / naval environment
    if (setup.type === 'naval') {
      this.buildNavalEnvironment(setup, heroBanner.primaryColor);
    } else if (setup.type === 'arena') {
      this.buildArenaEnvironment();
    } else {
      this.buildFieldTerrain(setup.biome);
      if (setup.type === 'siege') {
        this.buildSiegeCastle();
      }
    }

    this.addDustMotes(this.modeRoot, 140, 65);

    // Pre-allocate pooled projectiles (arrows/bolts/javelins)
    const boltGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.85, 5);
    boltGeo.rotateX(Math.PI / 2);
    const boltMat = new THREE.MeshStandardMaterial({ color: 0xD2C4A0, roughness: 0.7 });
    for (let i = 0; i < 42; i++) {
      const m = new THREE.Mesh(boltGeo, boltMat);
      m.visible = false;
      this.modeRoot.add(m);
      this.projectiles.push({ mesh: m, active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, side: 'ally', damage: 24, life: 0, ownerName: '' });
    }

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
    pUnit.yaw = Math.PI;

    // Initial wave spawns up to quality cap
    const halfCap = Math.max(8, Math.floor((spec.maxActiveUnits - 2) / 2));
    this.spawnWave('ally', halfCap, setup.enemyKingdom === 'bandit' ? '#3A2D28' : undefined, heroBanner.primaryColor);
    this.spawnWave('enemy', halfCap, '#4A2622', heroBanner.primaryColor);

    this.pushTelemetry(`Battle engaged: ${setup.title}. Orders ready (F1–F3).`, 'gold');
    this.emitBattleSnapshot();
  }

  private buildFieldTerrain(biome: BiomeType): void {
    const groundColor =
      biome === 'desert' ? 0xC4A264 :
      biome === 'snow' ? 0xC6CED6 :
      biome === 'forest' ? 0x455834 :
      biome === 'mountain' ? 0x7A7462 :
      0x68723E;
    const geo = new THREE.PlaneGeometry(180, 180, 48, 48);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, getBattleTerrainHeight(pos.getX(i), pos.getZ(i), biome));
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: groundColor, roughness: 0.94, metalness: 0.02 }));
    mesh.receiveShadow = true;
    this.modeRoot.add(mesh);

    // Scatter trees & boulders beyond battle corridor
    this.scatterTrees(this.modeRoot, biome === 'desert' ? 16 : 64, (x, z) => {
      if (Math.abs(x) < 28 && Math.abs(z) < 42) return null;
      return getBattleTerrainHeight(x, z, biome);
    });
  }

  private buildSiegeCastle(): void {
    const stoneMat = new THREE.MeshStandardMaterial({ map: this.textures.stoneMap, bumpMap: this.textures.stoneBump, bumpScale: 0.06, roughness: 0.86 });
    const oakMat = new THREE.MeshStandardMaterial({ map: this.textures.oakMap, bumpMap: this.textures.oakBump, bumpScale: 0.04, roughness: 0.82 });

    // Left & right curtain walls + towers
    [-19, 19].forEach((wx) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(28, 8.5, 4.2), stoneMat);
      wall.position.set(wx, 4.2, -14);
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.modeRoot.add(wall);
    });
    [-32, -6.5, 6.5, 32].forEach((tx) => {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(5.5, 11.5, 5.8), stoneMat);
      tower.position.set(tx, 5.6, -14);
      tower.castShadow = true;
      this.modeRoot.add(tower);
    });

    // Destructible timber gate
    const gate = new THREE.Mesh(new THREE.BoxGeometry(7.2, 5.8, 0.9), oakMat);
    gate.position.set(0, 2.9, -13.6);
    gate.castShadow = true;
    this.siegeGateMesh = gate;
    this.modeRoot.add(gate);

    // Battering ram pushed by attackers
    const ram = new THREE.Group();
    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.35, 6.8), oakMat);
    roof.position.y = 3.2;
    ram.add(roof);
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 7.6, 8), oakMat);
    log.rotation.x = Math.PI / 2;
    log.position.y = 1.65;
    ram.add(log);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.9, 6), new THREE.MeshStandardMaterial({ map: this.textures.brassMap, metalness: 0.85, roughness: 0.3 }));
    cap.rotation.x = -Math.PI / 2;
    cap.position.set(0, 1.65, -4.1);
    ram.add(cap);
    ram.position.set(0, 0, this.siegeRamZ);
    this.siegeRamMesh = ram;
    this.modeRoot.add(ram);

    // Scaling ladders leaning against walls
    [-16, 16].forEach((lx) => {
      const ladder = new THREE.Mesh(new THREE.BoxGeometry(1.4, 9.2, 0.25), oakMat);
      ladder.position.set(lx, 4.1, -9.8);
      ladder.rotation.x = -0.35;
      this.modeRoot.add(ladder);
    });
  }

  private buildArenaEnvironment(): void {
    const sand = new THREE.Mesh(
      new THREE.CircleGeometry(30, 40),
      new THREE.MeshStandardMaterial({ color: 0xCBB17D, roughness: 0.95 })
    );
    sand.rotation.x = -Math.PI / 2;
    sand.receiveShadow = true;
    this.modeRoot.add(sand);

    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(30.5, 31.2, 4.8, 36, 1, true),
      new THREE.MeshStandardMaterial({ map: this.textures.sandstoneMap, side: THREE.DoubleSide, roughness: 0.86 })
    );
    wall.position.y = 2.4;
    this.modeRoot.add(wall);

    // Crowd spectator banners around rim
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 7.5, 6), new THREE.MeshStandardMaterial({ map: this.textures.oakMap }));
      post.position.set(Math.cos(a) * 30, 3.7, Math.sin(a) * 30);
      this.modeRoot.add(post);
      const b = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.4), new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0x7A2D2A : 0x2B4263, side: THREE.DoubleSide }));
      b.position.set(Math.cos(a) * 29.2, 6.2, Math.sin(a) * 29.2);
      b.lookAt(0, 6.2, 0);
      this.modeRoot.add(b);
    }
  }

  private buildNavalEnvironment(setup: ActiveBattleSetup, allyColor: string): void {
    const seaGeo = new THREE.PlaneGeometry(360, 360, 32, 32);
    seaGeo.rotateX(-Math.PI / 2);
    const seaMat = new THREE.MeshPhysicalMaterial({
      color: 0x1E4D6B,
      bumpMap: this.textures.waterNormal,
      bumpScale: 0.22,
      roughness: 0.2,
      metalness: 0.3,
      clearcoat: 0.72,
    });
    const sea = new THREE.Mesh(seaGeo, seaMat);
    sea.position.y = 0;
    this.navalWaterMesh = sea;
    this.modeRoot.add(sea);

    const playerShip = buildShipMesh(this.textures, setup.shipType || 'dromon', allyColor);
    playerShip.position.set(0, 0.1, 14);
    playerShip.rotation.y = Math.PI;
    this.navalPlayerShip = playerShip;
    this.modeRoot.add(playerShip);

    const enemyShip = buildShipMesh(this.textures, 'ghurab', '#4A2220');
    enemyShip.position.set(0, 0.1, -18);
    this.navalEnemyShip = enemyShip;
    this.modeRoot.add(enemyShip);
  }

  private spawnWave(side: 'ally' | 'enemy', count: number, enemyCloth = '#4A2622', allyCloth = '#7A2D2A'): void {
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
      this.spawnBattleUnit(def, side, false, sx, sz, side === 'ally' ? allyCloth : enemyCloth);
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

    const rig = buildHumanoidRig(this.textures, {
      culture: def.culture,
      clothColor,
      helmetStyle: def.helmetStyle,
      weaponKind: def.weaponKind,
      hasShield: def.hasShield,
      mounted: def.mounted && this.battleSetup?.type !== 'naval',
      armorTier: Math.min(5, Math.max(1, def.tier)),
      scale: isPlayer ? 1.06 : 1.0,
    });
    const y = this.sampleBattleY(x, z);
    rig.root.position.set(x, y, z);
    this.modeRoot.add(rig.root);

    const id = this.nextEventId++;
    const unit: BattleUnit = {
      id,
      name: isPlayer ? 'You' : def.name,
      side,
      isPlayer,
      troopDef: def,
      squad,
      rig,
      x,
      y,
      z,
      vx: 0,
      vz: 0,
      yaw: side === 'ally' ? Math.PI : 0,
      hp: def.hp,
      maxHp: def.hp,
      mountHp: def.mounted ? 110 : 0,
      mountMaxHp: def.mounted ? 110 : 0,
      shieldHp: def.shieldHp,
      shieldMaxHp: def.shieldHp,
      ammo: def.weaponKind === 'bow' || def.weaponKind === 'crossbow' ? 18 : def.weaponKind === 'javelin' ? 5 : 0,
      maxAmmo: def.weaponKind === 'bow' || def.weaponKind === 'crossbow' ? 18 : def.weaponKind === 'javelin' ? 5 : 0,
      alive: true,
      stunTimer: 0,
      attackTimer: 0,
      attackCooldown: 0,
      hitFlash: 0,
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
    if (this.battleSetup.type === 'naval') return 1.35;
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
    this.spawnSparks(this.navalEnemyShip.position.x, 2.2, this.navalEnemyShip.position.z, 10);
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

  // ==================== SPARKS & PROJECTILES ====================
  private spawnSparks(x: number, y: number, z: number, count = 8): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.textures.sparkSprite,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.position.set(x, y, z);
      const scale = 0.14 + Math.random() * 0.16;
      sp.scale.set(scale, scale, 1);
      this.modeRoot.add(sp);
      this.sparks.push({
        mesh: sp,
        vx: (Math.random() - 0.5) * 5.2,
        vy: 1.8 + Math.random() * 3.8,
        vz: (Math.random() - 0.5) * 5.2,
        life: 0.28 + Math.random() * 0.18,
        maxLife: 0.45,
      });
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
    p.vy = (dy / dist) * spd + dist * 0.08;
    p.vz = (dz / dist) * spd;
    p.side = side;
    p.damage = dmg;
    p.life = 2.4;
    p.ownerName = ownerName;
    p.mesh.visible = true;
    p.mesh.position.set(sx, sy, sz);
  }

  private scatterTrees(parent: THREE.Group, count: number, sampleY: (x: number, z: number) => number | null): void {
    const positions: [number, number, number, number][] = [];
    for (let i = 0; i < count * 3 && positions.length < count; i++) {
      const x = (Math.random() - 0.5) * 200;
      const z = (Math.random() - 0.5) * 200;
      const y = sampleY(x, z);
      if (y === null) continue;
      positions.push([x, y, z, 0.78 + Math.random() * 0.55]);
    }
    if (positions.length === 0) return;

    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 2.2, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ map: this.textures.oakMap, roughness: 0.9 });
    const leafGeo = new THREE.ConeGeometry(1.45, 3.8, 7);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2E4A2C, roughness: 0.88 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, positions.length);
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, positions.length);
    trunks.castShadow = !IS_SOFTWARE_GL;
    leaves.castShadow = !IS_SOFTWARE_GL;
    const col = new THREE.Color();

    positions.forEach(([x, y, z, s], i) => {
      _v1.set(x, y + 1.0 * s, z);
      _q1.identity();
      _v2.set(s, s, s);
      _m1.compose(_v1, _q1, _v2);
      trunks.setMatrixAt(i, _m1);

      _v1.set(x, y + 3.2 * s, z);
      _m1.compose(_v1, _q1, _v2);
      leaves.setMatrixAt(i, _m1);
      col.setHex(0x28472A).offsetHSL((Math.random() - 0.5) * 0.04, 0, (Math.random() - 0.5) * 0.06);
      leaves.setColorAt(i, col);
    });
    trunks.computeBoundingSphere();
    leaves.computeBoundingSphere();
    parent.add(trunks, leaves);
  }

  private addDustMotes(parent: THREE.Group, count: number, spread: number, color = 0xEED8AA): void {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (Math.random() - 0.5) * spread;
      arr[i * 3 + 1] = 0.6 + Math.random() * 6.5;
      arr[i * 3 + 2] = (Math.random() - 0.5) * spread;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const mat = new THREE.PointsMaterial({ color, size: 0.14, transparent: true, opacity: 0.52, depthWrite: false });
    const pts = new THREE.Points(geo, mat);
    this.battleDustPoints = pts;
    parent.add(pts);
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
      const partyRoots = Array.from(this.campaignPartyMeshes.values());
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

    if (this.mode === 'menu') {
      const ang = this.elapsed * 0.14;
      this.camera.position.set(Math.sin(ang) * 9.5 + 1.5, 3.8 + Math.sin(ang * 0.7) * 0.5, Math.cos(ang) * 9.5 + 2.5);
      this.camera.lookAt(0.5, 2.2, -3.5);
      const fl = this.modeRoot.getObjectByName('menuFlag');
      if (fl) fl.rotation.y = Math.sin(this.elapsed * 2.2) * 0.12;
    } else if (this.mode === 'studio' && this.studioHeroGroup) {
      if (!this.dragging) this.studioYaw += dt * 0.42;
      this.studioHeroGroup.rotation.y = this.studioYaw;
    } else if (this.mode === 'forge') {
      if (this.forgeWeaponGroup && !this.dragging) {
        this.forgeWeaponGroup.rotation.y += dt * 0.28;
        this.forgeWeaponGroup.position.y = 0.2 + Math.sin(this.elapsed * 1.4) * 0.08;
      }
      if (this.forgeEmberLight) {
        this.forgeEmberLight.intensity = 24 + Math.sin(this.elapsed * 7.5) * 4.5 + Math.cos(this.elapsed * 13) * 2.2;
      }
    } else if (this.mode === 'campaign' && this.campaignState) {
      this.tickCampaignCamera(dt, inp.moveX, inp.moveZ, inp.camRotate);
    } else if (this.mode === 'battle' && this.battleRunning) {
      const simDt = this.hitstopTimer > 0 ? 0 : dt * (this.slowMo ? 0.15 : 1);
      if (this.hitstopTimer > 0) this.hitstopTimer -= dt;
      this.tickBattle(simDt, dt, inp);
    }

    if (this.battleDustPoints) {
      this.battleDustPoints.position.y = Math.sin(this.elapsed * 0.4) * 0.25;
      this.battleDustPoints.rotation.y += dt * 0.015;
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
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
    this.camera.position.set(
      this.campaignCamFocus.x + Math.sin(this.orbitYaw) * horiz,
      vert + 2,
      this.campaignCamFocus.z + Math.cos(this.orbitYaw) * horiz
    );
    this.camera.lookAt(this.campaignCamFocus.x, 0.8, this.campaignCamFocus.z);

    if (this.campaignWaterMesh) {
      const mat = this.campaignWaterMesh.material as THREE.MeshPhysicalMaterial;
      if (mat.bumpMap) {
        mat.bumpMap.offset.x += dt * 0.02;
        mat.bumpMap.offset.y += dt * 0.015;
      }
    }
    this.campaignSettlementGroups.forEach((grp) => {
      const fl = grp.getObjectByName('floatingBanner');
      if (fl) fl.rotation.y = this.orbitYaw + Math.sin(this.elapsed * 2 + grp.position.x) * 0.08;
    });
  }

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

    // Naval steering & hull ramming
    if (this.battleSetup?.type === 'naval' && this.navalPlayerShip && this.navalEnemyShip) {
      if (this.navalWaterMesh) {
        const wm = this.navalWaterMesh.material as THREE.MeshPhysicalMaterial;
        if (wm.bumpMap) wm.bumpMap.offset.y += realDt * 0.04;
      }
      const targetSpd = this.navalSailMode === 'full' ? 8.5 : this.navalSailMode === 'half' ? 5.0 : this.navalSailMode === 'oars' ? 3.8 : 0;
      this.navalShipSpeed = THREE.MathUtils.damp(this.navalShipSpeed, targetSpd, 1.8, simDt);
      if (!this.navalBoarded) {
        this.navalPlayerShip.rotation.y -= inp.moveX * simDt * 0.7;
        this.navalPlayerShip.position.x += Math.sin(this.navalPlayerShip.rotation.y) * this.navalShipSpeed * simDt;
        this.navalPlayerShip.position.z += Math.cos(this.navalPlayerShip.rotation.y) * this.navalShipSpeed * simDt;
        const distShips = this.navalPlayerShip.position.distanceTo(this.navalEnemyShip.position);
        if (distShips < 9.5 && this.navalShipSpeed > 3.5) {
          this.navalEnemyHp = Math.max(0, this.navalEnemyHp - 65);
          this.navalShipSpeed = 0;
          this.navalBoarded = true;
          this.battleShake = 0.65;
          audio.playGateThud();
          this.spawnSparks(this.navalEnemyShip.position.x, 1.6, this.navalEnemyShip.position.z, 18);
          this.pushTelemetry('Hull Ram Impact! (-65 enemy ship HP) Boarding underway!', 'gold');
        }
      }
      this.navalPlayerShip.rotation.z = Math.sin(this.elapsed * 1.6) * 0.035;
      this.navalEnemyShip.rotation.z = Math.cos(this.elapsed * 1.4) * 0.035;
    }

    // Siege battering ram advance toward gate
    if (this.battleSetup?.type === 'siege' && this.siegeRamMesh && this.siegeGateMesh && this.siegeGateHp > 0) {
      if (this.siegeRamZ > -9.2) {
        this.siegeRamZ -= simDt * 1.65;
        this.siegeRamMesh.position.z = this.siegeRamZ;
      } else if (Math.sin(this.elapsed * 2.5) > 0.96) {
        this.siegeGateHp = Math.max(0, this.siegeGateHp - 42);
        this.battleShake = 0.35;
        audio.playGateThud();
        this.spawnSparks(0, 2.2, -13.2, 10);
        if (this.siegeGateHp <= 0) {
          this.siegeGateMesh.visible = false;
          this.pushTelemetry('Castle Gate breached! All squads charge!', 'gold');
        }
      }
    }

    // Player movement & combat
    if (player && player.alive && !player.isPlayer) {
      // Troop takeover keeps AI camera anchor intact
    } else if (player && player.alive) {
      const fwdX = Math.sin(this.battleCamYaw);
      const fwdZ = Math.cos(this.battleCamYaw);
      const rightX = -Math.cos(this.battleCamYaw);
      const rightZ = Math.sin(this.battleCamYaw);
      const moveSpd = (player.troopDef.speed * (inp.sprint ? 1.25 : 1.0));
      player.vx = (fwdX * inp.moveZ + rightX * inp.moveX) * moveSpd;
      player.vz = (fwdZ * inp.moveZ + rightZ * inp.moveX) * moveSpd;
      player.x = THREE.MathUtils.clamp(player.x + player.vx * simDt, -65, 65);
      player.z = THREE.MathUtils.clamp(player.z + player.vz * simDt, -65, 65);
      player.y = this.sampleBattleY(player.x, player.z);
      player.yaw = this.battleCamYaw;

      if (inp.justMount) {
        this.pushTelemetry(player.troopDef.mounted ? 'Spurs ready — charge momentum active.' : 'No mount nearby.', 'neutral');
      }

      if (inp.justKick && player.attackCooldown <= 0) {
        player.attackCooldown = 0.65;
        audio.playShieldBlock();
        this.performPlayerBash(player);
      }

      if (inp.justAttackDir && player.attackCooldown <= 0) {
        this.performPlayerAttack(player, inp.justAttackDir);
      }

      this.animateRig(player, simDt, inp.blocking, Math.hypot(player.vx, player.vz));
    }

    // Update all AI units
    const aliveAllies = this.battleUnits.filter((u) => u.side === 'ally' && u.alive);
    const aliveEnemies = this.battleUnits.filter((u) => u.side === 'enemy' && u.alive);

    this.battleUnits.forEach((u) => {
      if (!u.alive || u.id === this.playerUnitId) return;
      u.stunTimer = Math.max(0, u.stunTimer - simDt);
      u.attackCooldown = Math.max(0, u.attackCooldown - simDt);
      u.attackTimer = Math.max(0, u.attackTimer - simDt);
      if (u.stunTimer > 0) return;

      const foes = u.side === 'ally' ? aliveEnemies : aliveAllies;
      let nearest: BattleUnit | null = null;
      let bestDist = Infinity;
      for (const f of foes) {
        const d = Math.hypot(f.x - u.x, f.z - u.z);
        if (d < bestDist) {
          bestDist = d;
          nearest = f;
        }
      }

      if (!nearest) return;
      const dx = nearest.x - u.x;
      const dz = nearest.z - u.z;
      const dist = Math.max(0.01, Math.hypot(dx, dz));
      u.yaw = Math.atan2(dx, dz);

      const isRanged = u.troopDef.role === 'archer' || u.troopDef.role === 'horse_archer';
      const engageRange = isRanged && u.ammo > 0 ? 22 : u.troopDef.mounted ? 3.2 : 2.3;

      if (u.order === 'stop' || u.order === 'fallback') {
        const mult = u.order === 'fallback' ? -0.7 : 0;
        u.vx = (dx / dist) * u.troopDef.speed * mult;
        u.vz = (dz / dist) * u.troopDef.speed * mult;
      } else if (dist > engageRange) {
        u.vx = (dx / dist) * u.troopDef.speed;
        u.vz = (dz / dist) * u.troopDef.speed;
      } else {
        u.vx *= 0.6;
        u.vz *= 0.6;
        if (u.attackCooldown <= 0) {
          if (isRanged && u.ammo > 0) {
            u.ammo -= 1;
            u.attackCooldown = 2.1 + Math.random() * 0.8;
            this.spawnProjectile(u.x, u.y + 1.5, u.z, nearest.x, nearest.y + 1.1, nearest.z, u.side, u.troopDef.damage, u.name);
            audio.playBowTwang();
          } else {
            u.attackTimer = 0.28;
            u.attackCooldown = 1.05 + Math.random() * 0.45;
            this.resolveMeleeHit(u, nearest, u.troopDef.damage, 1.0);
          }
        }
      }

      // Mild separation so crowds never stack into one blob
      u.x += u.vx * simDt;
      u.z += u.vz * simDt;
      if (this.battleSetup?.type === 'arena') {
        const r = Math.hypot(u.x, u.z);
        if (r > 28) {
          u.x = (u.x / r) * 28;
          u.z = (u.z / r) * 28;
        }
      }
      u.y = this.sampleBattleY(u.x, u.z);
      this.animateRig(u, simDt, false, Math.hypot(u.vx, u.vz));
    });

    // Update projectiles
    this.projectiles.forEach((p) => {
      if (!p.active) return;
      p.life -= simDt;
      p.vy -= 9.8 * simDt;
      p.x += p.vx * simDt;
      p.y += p.vy * simDt;
      p.z += p.vz * simDt;
      p.mesh.position.set(p.x, p.y, p.z);
      if (p.y < this.sampleBattleY(p.x, p.z) || p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        return;
      }
      const targets = p.side === 'ally' ? aliveEnemies : aliveAllies;
      for (const t of targets) {
        if (Math.hypot(t.x - p.x, t.z - p.z) < 0.85 && Math.abs(t.y + 1.1 - p.y) < 1.2) {
          this.applyDamage(t, p.damage, p.ownerName, 'Arrow', p.side);
          p.active = false;
          p.mesh.visible = false;
          break;
        }
      }
    });

    // Update sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= realDt;
      s.vy -= 9.5 * realDt;
      s.mesh.position.x += s.vx * realDt;
      s.mesh.position.y += s.vy * realDt;
      s.mesh.position.z += s.vz * realDt;
      (s.mesh.material as THREE.SpriteMaterial).opacity = Math.max(0, s.life / s.maxLife);
      if (s.life <= 0) {
        this.modeRoot.remove(s.mesh);
        s.mesh.material.dispose();
        this.sparks.splice(i, 1);
      }
    }

    // Automatic reinforcement waves when casualties drop active crowd
    if (aliveAllies.length < 8 && this.allyQueue.length > 0) {
      this.spawnWave('ally', 4);
      this.pushTelemetry('Allied reinforcement wave arrived!', 'positive');
    }
    if (aliveEnemies.length < 8 && this.enemyQueue.length > 0) {
      this.spawnWave('enemy', 4);
    }

    // Troop Take-Over if player is knocked unconscious
    if (player && !player.alive && aliveAllies.length > 0) {
      const nextHost = aliveAllies[0];
      this.playerUnitId = nextHost.id;
      this.pushTelemetry(`Taking command over ${nextHost.name} (Troop Take-Over)!`, 'gold');
    }

    // Check victory / defeat
    const remAllies = aliveAllies.length + this.allyQueue.length;
    const remEnemies = aliveEnemies.length + this.enemyQueue.length;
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

    // Camera follow (1P / 3P / Overhead Tac-Cam)
    this.updateBattleCamera(realDt, player);

    this.snapshotTimer += realDt;
    if (this.snapshotTimer >= 0.14) {
      this.snapshotTimer = 0;
      this.emitBattleSnapshot();
    }
  }

  private performPlayerAttack(player: BattleUnit, dir: AttackDir): void {
    player.attackTimer = 0.28;
    player.attackCooldown = 0.42;
    audio.playSwordSwing();
    const speedBonus = 1 + Math.min(0.65, Math.hypot(player.vx, player.vz) * 0.08);
    const dirMult = dir === 'up' ? 1.15 : dir === 'down' ? 1.05 : 1.0;

    // Ranged attack when slot 2
    if (this.activeWeaponSlot === 2 && player.ammo > 0) {
      player.ammo -= 1;
      const fx = Math.sin(this.battleCamYaw);
      const fz = Math.cos(this.battleCamYaw);
      this.spawnProjectile(player.x, player.y + 1.55, player.z, player.x + fx * 30, player.y + 1.4, player.z + fz * 30, 'ally', 48, 'You');
      audio.playBowTwang();
      this.xpEarned += 14;
      return;
    }

    // Melee hit check against nearest enemies in front arc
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
  }

  private performPlayerBash(player: BattleUnit): void {
    this.battleUnits.forEach((t) => {
      if (t.side === 'ally' || !t.alive) return;
      const d = Math.hypot(t.x - player.x, t.z - player.z);
      if (d < 2.8) {
        t.stunTimer = 1.1;
        const nx = (t.x - player.x) / Math.max(0.1, d);
        const nz = (t.z - player.z) / Math.max(0.1, d);
        t.x += nx * 1.4;
        t.z += nz * 1.4;
        this.spawnSparks(t.x, t.y + 1.2, t.z, 8);
        this.pushTelemetry(`Shield Bash stunned ${t.name}!`, 'positive');
      }
    });
  }

  private resolveMeleeHit(attacker: BattleUnit, defender: BattleUnit, rawDmg: number, speedMult: number): void {
    const blocked = defender.shieldHp > 0 && Math.random() < (defender.isPlayer && this.settings.autoBlockAssist ? 0.52 : 0.28);
    if (blocked) {
      defender.shieldHp = Math.max(0, defender.shieldHp - rawDmg * 0.65);
      audio.playShieldBlock();
      this.spawnSparks(defender.x, defender.y + 1.25, defender.z, 9);
      if (attacker.isPlayer || defender.isPlayer) {
        this.pushTelemetry(`Shield deflect! (${Math.round(rawDmg * 0.65)} absorbed) · Speed ${(speedMult * 4.5).toFixed(1)} m/s`, 'neutral');
      }
      return;
    }
    this.applyDamage(defender, rawDmg, attacker.name, attacker.troopDef.weaponName, attacker.side);
  }

  private applyDamage(target: BattleUnit, rawDmg: number, attackerName: string, weaponName: string, side: 'ally' | 'enemy'): void {
    const absorbed = Math.min(rawDmg * 0.48, target.troopDef.armor * 0.35);
    const finalDmg = Math.max(5, Math.round(rawDmg - absorbed));
    target.hp = Math.max(0, target.hp - finalDmg);
    target.hitFlash = 0.2;
    target.stunTimer = Math.max(target.stunTimer, 0.16);
    audio.playMetalClang(0.8);
    this.spawnSparks(target.x, target.y + 1.25, target.z, 7);

    if (side === 'ally' && attackerName === 'You') {
      this.pushTelemetry(`Hit ${target.name} for ${finalDmg} (${Math.round(absorbed)} absorbed by armor) +12 XP`, 'positive');
    } else if (target.isPlayer) {
      this.pushTelemetry(`Glancing blow: -${finalDmg} HP (${Math.round(absorbed)} armor absorb)`, 'negative');
    }

    if (target.hp <= 0 && target.alive) {
      target.alive = false;
      target.rig.root.rotation.x = Math.PI / 2;
      target.rig.root.position.y = target.y + 0.18;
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

  private animateRig(u: BattleUnit, dt: number, blocking: boolean, moveSpeed: number): void {
    u.rig.root.position.set(u.x, u.y, u.z);
    u.rig.root.rotation.y = u.yaw;

    const gait = moveSpeed > 0.3 ? Math.sin(this.elapsed * (u.troopDef.mounted ? 11 : 8) + u.id) * 0.45 : 0;
    u.rig.leftLeg.rotation.x = gait;
    u.rig.rightLeg.rotation.x = -gait;
    if (u.rig.horseLegs) {
      u.rig.horseLegs[0].rotation.x = gait;
      u.rig.horseLegs[1].rotation.x = -gait;
      u.rig.horseLegs[2].rotation.x = -gait;
      u.rig.horseLegs[3].rotation.x = gait;
    }

    // Swing animation vs resting / block
    if (u.attackTimer > 0) {
      u.rig.rightArm.rotation.x = THREE.MathUtils.damp(u.rig.rightArm.rotation.x, -1.65, 16, dt);
      u.rig.rightArm.rotation.z = THREE.MathUtils.damp(u.rig.rightArm.rotation.z, 0.35, 14, dt);
    } else {
      u.rig.rightArm.rotation.x = THREE.MathUtils.damp(u.rig.rightArm.rotation.x, -0.35, 8, dt);
      u.rig.rightArm.rotation.z = THREE.MathUtils.damp(u.rig.rightArm.rotation.z, 0, 8, dt);
    }
    u.rig.leftArm.rotation.x = blocking ? -0.95 : -0.25;
    u.rig.cape.rotation.x = 0.14 + Math.min(0.45, moveSpeed * 0.06) + Math.sin(this.elapsed * 3.5 + u.id) * 0.05;
  }

  private updateBattleCamera(dt: number, player?: BattleUnit): void {
    this.battleShake = Math.max(0, this.battleShake - dt * 2.2);
    const sx = (Math.random() - 0.5) * this.battleShake;
    const sy = (Math.random() - 0.5) * this.battleShake;

    if (!player) return;
    if (this.battleCamMode === '1p') {
      const eyeH = player.troopDef.mounted ? 2.55 : 1.72;
      this.camera.position.set(player.x + sx, player.y + eyeH + sy, player.z);
      this.camera.lookAt(
        player.x + Math.sin(this.battleCamYaw) * 14,
        player.y + eyeH - Math.sin(this.battleCamPitch) * 6,
        player.z + Math.cos(this.battleCamYaw) * 14
      );
    } else if (this.battleCamMode === 'overhead') {
      this.camera.position.set(player.x, player.y + 38, player.z + 24);
      this.camera.lookAt(player.x, player.y, player.z - 4);
    } else {
      const dist = player.troopDef.mounted ? 7.6 : 5.8;
      const height = player.troopDef.mounted ? 3.8 : 2.9;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, player.x - Math.sin(this.battleCamYaw) * dist + sx, 8, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, player.y + height + this.battleCamPitch * 4 + sy, 8, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, player.z - Math.cos(this.battleCamYaw) * dist, 8, dt);
      this.camera.lookAt(player.x + Math.sin(this.battleCamYaw) * 3, player.y + 1.4, player.z + Math.cos(this.battleCamYaw) * 3);
    }
  }

  private pushTelemetry(text: string, tone: BattleTelemetryEvent['tone']): void {
    this.battleTelemetry.unshift({ id: this.nextEventId++, text, tone });
    if (this.battleTelemetry.length > 5) this.battleTelemetry.pop();
  }

  private emitBattleSnapshot(): void {
    if (!this.onBattleSnapshot || !this.battleSetup) return;
    const player = this.battleUnits.find((u) => u.id === this.playerUnitId);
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
      drawCalls: this.renderer.info.render.calls,
    });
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
    this.textures.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
