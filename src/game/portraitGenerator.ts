import * as THREE from 'three';
import { AT_REST, CharacterRigManager, type SoldierOptions } from './CharacterRigManager';
import { bakedSize, createCharacterSurfaces } from './SurfaceArrays';
import { studioRoom } from './lighting';
import { IS_SOFTWARE_GL } from './lighting';

const W = 176;
const H = 208;

/**
 * Paints head-and-shoulders portraits from the same rigs the world uses. One small off-screen
 * renderer serves every screen; finished pictures are cached as data URLs.
 */
class PortraitStudio {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(22, W / H, 0.1, 20);
  private readonly rigs: CharacterRigManager;

  constructor() {
    const k = IS_SOFTWARE_GL ? 1 : 2;
    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(W * k, H * k, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    this.rigs = new CharacterRigManager(this.renderer, createCharacterSurfaces(4, bakedSize()), { physical: false, nearDistance: 99, forceProcedural: true }, () => undefined, () => undefined);
    const key = new THREE.DirectionalLight(0xffdfb4, 3.4);
    key.position.set(2.2, 3.4, 4);
    const rim = new THREE.DirectionalLight(0x9db8d8, 2.2);
    rim.position.set(-3, 2.5, -3);
    this.scene.add(key, rim, new THREE.HemisphereLight(0xcfc4b4, 0x3a2c20, 0.55));
    this.scene.environment = studioRoom(this.renderer);
    this.scene.environmentIntensity = 0.62;
  }

  public paint(look: SoldierOptions, close: boolean): string {
    const rig = this.rigs.createSoldier({ ...look, mounted: false, detailedPortrait: true, unarmed: true, hasShield: false });
    this.scene.add(rig.root);
    rig.root.rotation.y = 0.34;
    rig.update(0.05, { ...AT_REST, distance: 1 });
    rig.root.updateMatrixWorld(true);
    const s = rig.root.scale.x;
    const head = rig.headPosition(new THREE.Vector3());
    // Helmets and tall hair need a little more sky
    const tall = look.helmetStyle && look.helmetStyle !== 'none' ? 0.035 : 0;
    const y = head.y + ((close ? 0.062 : -0.02) + tall) * s;
    this.camera.position.set(0.04, y + 0.03, ((close ? 1.08 : 1.6) + tall * 4) * s);
    this.camera.lookAt(head.x * 0.4, y, 0);
    this.renderer.render(this.scene, this.camera);
    const url = this.renderer.domElement.toDataURL('image/webp', 0.9);
    rig.dispose();
    this.rigs.clear();
    return url;
  }
}

let studio: PortraitStudio | null = null;
let broken = false;
const cache = new Map<string, string>();
const waiting = new Map<string, { look: SoldierOptions; close: boolean; done: ((url: string | null) => void)[] }>();
let running = false;

function pump(): void {
  const next = waiting.entries().next();
  if (next.done) {
    running = false;
    return;
  }
  const [key, job] = next.value;
  waiting.delete(key);
  let url: string | null = null;
  try {
    studio ??= new PortraitStudio();
    url = studio.paint(job.look, job.close);
    cache.set(key, url);
  } catch {
    // No second WebGL context on this device: callers keep showing the heraldic fallback
    broken = true;
  }
  job.done.forEach((f) => f(url));
  setTimeout(pump, 0);
}

export const portraitKey = (look: SoldierOptions, close = true): string => `${close}|${JSON.stringify(look)}`;
export const cachedPortrait = (key: string): string | undefined => cache.get(key);

/** Queues a portrait; one is painted per task so screens stay responsive. */
export function requestPortrait(look: SoldierOptions, close = true): Promise<string | null> {
  const key = portraitKey(look, close);
  const hit = cache.get(key);
  if (hit) return Promise.resolve(hit);
  if (broken) return Promise.resolve(null);
  return new Promise((resolve) => {
    const job = waiting.get(key);
    if (job) job.done.push(resolve);
    else waiting.set(key, { look, close, done: [resolve] });
    if (!running) {
      running = true;
      setTimeout(pump, 0);
    }
  });
}
