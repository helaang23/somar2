import * as THREE from 'three';
import { liveryOf } from '../data/liveries';
import { CULTURES } from '../data/cultures';
import { TROOPS } from '../data/troops';
import { SHIELD_FORMS, helmStyle } from '../data/forms';
import { troopForms } from '../data/styleGuides';
import type { CultureId, TroopDef, WeaponKind } from '../data/types';
import { AT_REST, CharacterRigManager, type SoldierOptions } from '../game/CharacterRigManager';
import { buildGearGeometry, type HumanSpec } from '../game/CharacterGeometry';
import { loadKits } from '../game/KitLibrary';
import { studioRoom } from '../game/lighting';
import { createCharacterSurfaces } from '../game/SurfaceArrays';

type View = 'depan' | 'serong' | 'samping' | 'belakang' | 'dekat';
interface Cell { label: string; make: () => THREE.Object3D; view: View; tall?: number }

const SHIELDS = Object.keys(SHIELD_FORMS);
const ARMS: WeaponKind[] = ['sword_1h', 'sword_bastard', 'sword_2h', 'dagger', 'axe_1h', 'axe_2h', 'mace_1h', 'mace_2h', 'spear', 'polearm_2h', 'lance', 'javelin', 'throwing_axe', 'throwing_knife', 'bow', 'crossbow', 'sling', 'stones'];
const TURN: Record<View, number> = { depan: 0, serong: 0.72, samping: Math.PI / 2, belakang: Math.PI, dekat: 0.45 };

/**
 * `?debug=pameran&set=tingkat&budaya=brevand`: the same soldiers the game fields, turned round under
 * studio light. Sets: tingkat (tiers of one realm), budaya (every realm at one tier), berkuda,
 * perisai, senjata, id (comma separated troop ids in `id`). `gaya` picks views, `kolom` the columns.
 */
export async function mountShowcase(host: HTMLElement): Promise<void> {
  await loadKits(new URLSearchParams(location.search).has('kecil') ? 1024 : 2048, 4);
  const q = new URLSearchParams(location.search);
  const realm = (q.get('budaya') ?? 'aurelia') as CultureId;
  const views = (q.get('gaya') ?? 'depan,serong,belakang').split(',') as View[];
  host.innerHTML = '<canvas style="position:fixed;inset:0"></canvas>';
  const W = window.innerWidth;
  const H = window.innerHeight;
  const gl = new THREE.WebGLRenderer({ canvas: host.querySelector('canvas')!, antialias: true, preserveDrawingBuffer: true });
  gl.setPixelRatio(window.devicePixelRatio);
  gl.setSize(W, H);
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = 0.95;
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFShadowMap;
  gl.setScissorTest(true);
  const rigs = new CharacterRigManager(gl, createCharacterSurfaces(4, 256), { physical: false, nearDistance: q.has('jauh') ? 0 : 99, forceProcedural: true }, () => undefined, () => undefined);
  const room = studioRoom(gl);

  const cloth = (c: CultureId): string => CULTURES[c]?.palette.clothTint ?? '#5a5248';
  const soldier = (d: TroopDef, i: number): THREE.Object3D => {
    const o: SoldierOptions = { culture: d.culture, clothColor: liveryOf(d, q.get('warna') ? `#${q.get('warna')}` : undefined).cloth, secondaryColor: liveryOf(d, q.get('warna') ? `#${q.get('warna')}` : undefined).trim, helmetStyle: helmStyle(troopForms(d).helm, d.helmetStyle), forms: troopForms(d), weaponKind: d.weaponKind, hasShield: d.hasShield, mounted: d.mounted, armorTier: Math.min(6, Math.max(1, d.tier)), detailedPortrait: !q.has('jauh'), skinToneIdx: i % 3 };
    const rig = rigs.createSoldier(o);
    for (let k = 0; k < 30; k++) rig.update(0.05, { ...AT_REST, distance: q.has('jauh') ? 30 : 1 });
    return rig.root;
  };
  const gear = (part: 'weapon' | 'bow' | 'shield', weapon: WeaponKind, shield: string): THREE.Object3D => {
    const spec = { culture: realm, helmet: 'none', weapon, shield: true, tier: 4, skin: 0, lod: 0, fine: true, look: { body: 'tunic', cape: 'none', hands: 'bare', legs: 'shoes', slung: [] }, forms: { shield: `${shield}.1` } } as HumanSpec;
    const g = buildGearGeometry(part, spec);
    g.computeBoundingBox();
    const c = g.boundingBox!.getCenter(new THREE.Vector3());
    g.translate(-c.x, -c.y, -c.z);
    const m = new THREE.Mesh(g, rigs.materials({ cloth: cloth(realm), trim: CULTURES[realm].palette.secondary }, true, false));
    const box = new THREE.Group();
    box.add(m);
    return box;
  };

  const all = Object.values(TROOPS);
  const line = (list: TroopDef[]): Cell[] => list.flatMap((d, i) => views.map((view) => ({ label: `${d.name} · T${d.tier} · ${view}`, make: () => soldier(d, i), view, tall: d.mounted ? 2.75 : undefined })));
  const ids = (q.get('id') ?? '').split(',').filter(Boolean);
  const tiers = (q.get('tier') ?? '1,3,5,6').split(',').map(Number);
  const set = q.get('set') ?? 'tingkat';
  const foot = (c: string, t: number): TroopDef | undefined => all.find((d) => d.culture === c && d.tier === t && !d.mounted && d.hasShield) ?? all.find((d) => d.culture === c && d.tier === t && !d.mounted) ?? all.find((d) => d.culture === c && d.tier === t);
  const cells: Cell[] =
    set === 'perisai' ? SHIELDS.flatMap((s) => views.map((view) => ({ label: `${s} · ${view}`, make: () => gear('shield', 'sword_1h', s), view, tall: ['pavise', 'tower', 'kite'].includes(SHIELD_FORMS[s].shape) ? 1.35 : 1.05 })))
      : set === 'senjata' ? ARMS.flatMap((w) => views.map((view) => ({ label: w, make: () => gear(w === 'bow' ? 'bow' : 'weapon', w, 'round'), view, tall: 0 })))
        : set === 'id' ? line(ids.map((i) => TROOPS[i]).filter(Boolean))
          : set === 'berkuda' ? line(all.filter((d) => d.culture === realm && d.mounted && tiers.includes(d.tier)).slice(0, 4))
            : set === 'budaya' ? line(Object.keys(CULTURES).map((c) => foot(c, tiers[0])).filter((d): d is TroopDef => !!d))
              : line(tiers.map((t) => foot(realm, t)).filter((d): d is TroopDef => !!d));
  const cols = Number(q.get('kolom') ?? Math.min(cells.length, views.length * 2));
  const rows = Math.ceil(cells.length / cols);
  const w = W / cols;
  const h = H / rows;
  const tally: string[] = [];
  cells.forEach((cell, i) => {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x4a4c4b);
    scene.environment = room;
    scene.environmentIntensity = 0.5;
    const sun = new THREE.DirectionalLight(0xffe2bd, 3.1);
    sun.position.set(2.4, 4.2, 3.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.normalBias = 0.02;
    Object.assign(sun.shadow.camera, { left: -2.2, right: 2.2, top: 2.6, bottom: -1.4, near: 0.5, far: 12 });
    const back = new THREE.DirectionalLight(0xa9bdd6, 1.1);
    back.position.set(-3, 2.6, -3.4);
    scene.add(sun, back);
    const model = cell.make();
    model.rotation.y = TURN[cell.view];
    scene.add(model);
    model.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    model.updateMatrixWorld(true);
    const loose = set === 'perisai' || set === 'senjata';
    let tall = cell.tall || 2.12;
    let mid = tall / 2 - 0.1;
    if (loose) {
      const b = new THREE.Box3().setFromObject(model);
      if (!cell.tall) tall = Math.max(b.max.y - b.min.y, ((b.max.x - b.min.x) * h) / w) * 1.12;
      mid = 0;
    } else {
      const floor = new THREE.Mesh(new THREE.CircleGeometry(4, 40), new THREE.MeshStandardMaterial({ color: 0x5b5348, roughness: 1 }));
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      scene.add(floor);
      if (cell.view === 'dekat') { tall = 0.95; mid = cell.tall ? 2.35 : 1.42; }
    }
    const cam = new THREE.PerspectiveCamera(16, w / h, 0.1, 60);
    const far = tall / 2 / Math.tan((8 * Math.PI) / 180) * Math.max(1, (0.62 * h) / w * (cell.tall ? 1.55 : 1));
    cam.position.set(0, mid + (loose ? 0 : far * 0.05), far);
    cam.lookAt(0, mid, 0);
    const x = (i % cols) * w;
    const y = (rows - 1 - Math.floor(i / cols)) * h;
    gl.setViewport(x, y, w, h);
    gl.setScissor(x, y, w, h);
    gl.render(scene, cam);
    let tris = 0;
    model.traverseVisible((o) => { const m = o as THREE.Mesh; if (m.isMesh) tris += (m.geometry.index?.count ?? 0) / 3; });
    tally.push(`${cell.label}: ${Math.round(tris)}`);
    if (!q.has('polos')) {
      const tag = document.createElement('div');
      tag.style.cssText = `position:fixed;left:${x + 5}px;bottom:${y + 3}px;width:${w - 8}px;font:11px system-ui;color:#ede3cd;text-shadow:0 1px 2px #000`;
      tag.textContent = cell.label;
      host.append(tag);
    }
  });
  Object.assign(window, { __segitiga: tally });
  document.body.dataset.ready = '1';
}
