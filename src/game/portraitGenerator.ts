import { formKey } from '../data/forms';
import type { ItemDef } from '../data/types';
import { buildGearGeometry } from './CharacterGeometry';
import { HB } from './CharacterSkeleton';
import { bodyOf, capeOf, handsOf, helmetOf, legsOf } from './characterEquipmentSync';
import * as THREE from 'three';
import { AT_REST, CharacterRigManager, type SoldierOptions } from './CharacterRigManager';
import { bakedSize, createCharacterSurfaces } from './SurfaceArrays';
import { studioRoom } from './lighting';
import { IS_SOFTWARE_GL } from './lighting';

interface Tint { cloth: string; trim: string }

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

  /** A piece of gear as it really looks in the world: arms and shields alone, worn pieces on a figure, close up. */
  public paintItem(it: ItemDef, tint: Tint): string {
    const key = formKey(it);
    const culture = it.culture ?? 'aurelia';
    const root = new THREE.Group();
    let own: THREE.BufferGeometry | null = null;
    // Middle of the picture, and how many metres it spans
    const at = new THREE.Vector3();
    let span = 1;
    if (it.category === 'weapon' || it.category === 'shield') {
      const kind = it.weaponKind === 'shield' || !it.weaponKind ? 'sword_1h' : it.weaponKind;
      own = buildGearGeometry(it.category === 'shield' ? 'shield' : kind === 'bow' ? 'bow' : 'weapon', {
        culture, helmet: 'none', weapon: kind, shield: true, tier: it.tier, skin: 0, lod: 0, fine: true,
        look: { body: 'tunic', cape: 'none', hands: 'bare', legs: 'shoes', slung: [] }, forms: { arm: key, shield: key },
      });
      if (kind === 'bow') {
        // At rest no arrow lies on the string
        const joint = own.getAttribute('skinIndex');
        const index = own.getIndex()!;
        const keep: number[] = [];
        for (let i = 0; i < index.count; i += 3) if (joint.getX(index.getX(i)) !== HB.arrow) keep.push(index.getX(i), index.getX(i + 1), index.getX(i + 2));
        own.setIndex(keep);
        const pos = own.getAttribute('position');
        for (let i = 0; i < pos.count; i++) if (joint.getX(i) === HB.arrow) pos.setXYZ(i, 0, 0, 0);
      }
      own.computeBoundingBox();
      const box = own.boundingBox!;
      const size = box.getSize(new THREE.Vector3());
      const mid = box.getCenter(new THREE.Vector3());
      const shafted = /spear|lance|polearm|javelin/.test(kind);
      const long = Math.max(size.x, size.y, size.z);
      // Of a shaft only the business end tells one from another
      span = shafted ? Math.min(long, 0.95) : long;
      if (shafted) mid.y = box.max.y - span / 2;
      own.translate(-mid.x, -mid.y, -mid.z);
      const mesh = new THREE.Mesh(own, this.rigs.materials(tint, true, false));
      mesh.rotation.y = it.category === 'shield' ? 0.42 : size.z > size.x ? Math.PI / 2 - 0.35 : 0.35;
      root.add(mesh);
      if (it.category !== 'shield' && kind !== 'crossbow') root.rotation.z = -0.7;
      span *= it.category === 'shield' ? 1.12 : kind === 'crossbow' ? 1.15 : shafted ? 0.74 : 0.86;
    } else if (it.category === 'mount' || it.category === 'harness') {
      const body = this.rigs.createSoldier({ culture, clothColor: tint.cloth, secondaryColor: tint.trim, mounted: true, unarmed: true, detailedPortrait: true, breed: 'rouncy', tack: it.category === 'mount' ? 'none' : 'barding', forms: it.category === 'mount' ? { mount: key } : { mount: 'rouncy.1', bard: key } });
      body.update(0.05, { ...AT_REST, distance: 1 });
      body.body.root.visible = false;
      body.root.rotation.y = 0.95;
      root.add(body.root);
      at.set(0.12, 1.16, 0);
      span = 2.95;
    } else {
      const slot = it.category;
      const body = this.rigs.createSoldier({
        culture, clothColor: tint.cloth, secondaryColor: tint.trim, helmetStyle: slot === 'head' ? helmetOf(it) : 'none', unarmed: true, detailedPortrait: true, armorTier: 1, skinToneIdx: 0,
        look: { body: slot === 'body' ? bodyOf(it) : 'tunic', cape: slot === 'cape' ? capeOf(it) : 'none', hands: slot === 'hands' ? handsOf(it) : 'bare', legs: slot === 'legs' ? legsOf(it) : 'bare', slung: [] },
        forms: { helm: slot === 'head' ? key : undefined, body: slot === 'body' ? key : 'tunic.0', cape: slot === 'cape' ? key : undefined, hands: slot === 'hands' ? key : undefined, legs: slot === 'legs' ? key : undefined },
      });
      body.update(0.05, { ...AT_REST, distance: 1 });
      body.root.rotation.y = slot === 'cape' ? (/shoulders|spaulders|pauldron|bishop|mantle_/.test(it.id) ? 0.5 : 2.6) : slot === 'hands' ? -0.95 : 0.5;
      root.add(body.root);
      body.root.updateMatrixWorld(true);
      const head = body.headPosition(new THREE.Vector3());
      const [y, wide] = ({ head: [head.y + 0.03, 0.52], body: [head.y * 0.64, 1.18], cape: [head.y * 0.68, 1.12], hands: [head.y * 0.545, 0.4], legs: [0.27, 0.66] } as Record<string, [number, number]>)[slot] ?? [1, 1.8];
      const fist = slot === 'hands' ? body.root.localToWorld(new THREE.Vector3(0.3, 0, 0.05)) : null;
      at.set(fist?.x ?? head.x * 0.5, y, fist?.z ?? 0);
      span = wide;
    }
    this.scene.add(root);
    const px = IS_SOFTWARE_GL ? 96 : 144;
    this.renderer.setSize(px, px, false);
    this.camera.aspect = 1;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(at.x, at.y + span * 0.12, at.z + span / 2 / Math.tan((11 * Math.PI) / 180));
    this.camera.lookAt(at);
    this.renderer.render(this.scene, this.camera);
    const url = this.renderer.domElement.toDataURL('image/webp', 0.86);
    this.scene.remove(root);
    own?.dispose();
    this.rigs.clear();
    return url;
  }

  public paint(look: SoldierOptions, close: boolean): string {
    const k = IS_SOFTWARE_GL ? 1 : 2;
    this.renderer.setSize(W * k, H * k, false);
    this.camera.aspect = W / H;
    this.camera.updateProjectionMatrix();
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
interface Job { paint: (s: PortraitStudio) => string; wanted?: number; done: ((url: string | null) => void)[] }
/** Faces first: a list of people waits on them, while an icon has a drawn stand-in. */
const waiting = new Map<string, Job>();
const icons = new Map<string, Job>();
let running = false;

function pump(): void {
  const queue = waiting.size ? waiting : icons;
  const next = queue.entries().next();
  if (next.done) {
    running = false;
    return;
  }
  const [key, job] = next.value;
  queue.delete(key);
  let url: string | null = null;
  try {
    studio ??= new PortraitStudio();
    url = job.paint(studio);
    cache.set(key, url);
  } catch (e) {
    if (studio) console.error('portrait', key, e);
    // No second WebGL context on this device: callers keep showing the heraldic fallback
    broken = !studio;
  }
  job.done.forEach((f) => f(url));
  // Icons leave room for a frame between one another
  setTimeout(pump, waiting.size ? 0 : 24);
}

export const portraitKey = (look: SoldierOptions, close = true): string => `${close}|${JSON.stringify(look)}`;
export const cachedPortrait = (key: string): string | undefined => cache.get(key);

function ask(queue: Map<string, Job>, key: string, paint: Job['paint']): Promise<string | null> {
  const hit = cache.get(key);
  if (hit) return Promise.resolve(hit);
  if (broken) return Promise.resolve(null);
  return new Promise((resolve) => {
    const job = queue.get(key);
    if (job) job.done.push(resolve);
    else queue.set(key, { paint, done: [resolve] });
    if (!running) {
      running = true;
      setTimeout(pump, 0);
    }
  });
}
/** Queues a portrait; one is painted per task so screens stay responsive. */
export const requestPortrait = (look: SoldierOptions, close = true): Promise<string | null> => ask(waiting, portraitKey(look, close), (s) => s.paint(look, close));

/** One picture serves every rank that shares a shape, a finish and a dye; null for goods, which are drawn by hand. */
export function itemPictureKey(it: ItemDef, tint: Tint): string | null {
  const form = formKey(it);
  return form ? `barang|${it.category}|${form}|${it.weaponKind ?? ''}|${it.culture ?? ''}|${tint.cloth}|${tint.trim}` : null;
}
/** Asks for a picture; the returned call withdraws it, so nothing is painted for a tile that has left the screen. */
export function requestItemPicture(it: ItemDef, tint: Tint, done: (url: string | null) => void): () => void {
  const key = itemPictureKey(it, tint);
  if (!key) return () => undefined;
  void ask(icons, key, (s) => s.paintItem(it, tint)).then(done);
  const job = icons.get(key);
  if (job) job.wanted = (job.wanted ?? 0) + 1;
  return () => {
    const j = icons.get(key);
    if (j && j === job && !(j.wanted = (j.wanted ?? 1) - 1)) icons.delete(key);
  };
}
