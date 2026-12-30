import * as THREE from 'three';
import { CULTURE_PROFILES } from '../data/cultureProfiles';
import { CULTURES } from '../data/cultures';
import { TROOPS } from '../data/troops';
import type { CultureId } from '../data/types';
import { AT_REST, CharacterRigManager, type SoldierOptions } from '../game/CharacterRigManager';
import { civilDress } from '../game/characterEquipmentSync';
import { createCharacterSurfaceArray } from '../game/SurfaceArrays';
import { faceFromSeed, heightCm, soldierScale } from '../three/faceDna';

/** `?debug=rakyat&budaya=qazari&wajah=1`: townsfolk and soldiers of one realm in a row, drawn from its profile. */
export function mountPopulationView(host: HTMLElement): void {
  const q = new URLSearchParams(location.search);
  const c = (Object.keys(CULTURES).includes(q.get('budaya') ?? '') ? q.get('budaya') : 'qazari') as CultureId;
  const close = q.has('wajah');
  const first = Number(q.get('mulai') ?? 0);
  host.innerHTML = '<canvas style="position:fixed;inset:0"></canvas>';
  const gl = new THREE.WebGLRenderer({ canvas: host.querySelector('canvas')!, antialias: true, preserveDrawingBuffer: true });
  const W = window.innerWidth;
  const H = window.innerHeight;
  gl.setPixelRatio(Math.min(2, window.devicePixelRatio));
  gl.setSize(W, H);
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.setScissorTest(true);
  const rigs = new CharacterRigManager(gl, createCharacterSurfaceArray(1), { physical: false, nearDistance: 99, forceProcedural: true }, () => undefined, () => undefined);
  const dyes = ['#7a5a3a', '#5f6b46', '#7d4a38', '#4c5f70', '#8a7448', '#6a4a5c', '#565248'];
  const folk: { o: SoldierOptions; cm: number }[] = Array.from({ length: close ? 14 : 9 }, (_, n) => {
    const i = n + first;
    const seed = i * 7919 + 13;
    const gender = i % 5 < 3 ? 'male' as const : 'female' as const;
    const face = faceFromSeed(seed, c, gender);
    const dress = civilDress({ seed, culture: c, gender, age: face.age });
    return { cm: heightCm(face), o: { culture: c, face, unarmed: true, detailedPortrait: true, helmetStyle: close && i % 2 ? 'none' : dress.helmetStyle, armorTier: 1, clothColor: dyes[i % dyes.length], secondaryColor: '#b59a68', look: { body: dress.body, cape: 'none', hands: 'bare', legs: 'boots', slung: [] } } };
  });
  if (!close) Object.values(TROOPS).filter((d) => d.culture === c && [`${c}_t2_foot`, `${c}_t3_shield`, `${c}_t5_shield`].includes(d.id)).forEach((d, i) => folk.push({ cm: soldierScale(c, i + 3) * 179.9, o: { culture: c, clothColor: CULTURES[c].palette.clothTint, helmetStyle: d.helmetStyle, weaponKind: d.weaponKind, hasShield: d.hasShield, armorTier: d.tier, skinToneIdx: i, scale: soldierScale(c, i + 3) } }));
  const rows = close ? 2 : 1;
  const per = Math.ceil(folk.length / rows);
  const w = W / per;
  const h = H / rows;
  folk.forEach(({ o, cm }, i) => {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x3a3d3f);
    const sun = new THREE.DirectionalLight(0xffe6c4, 3);
    sun.position.set(2.2, 3.4, 3.4);
    scene.add(sun, new THREE.HemisphereLight(0xcfd6e0, 0x4a3c30, 1.7));
    const rig = rigs.createSoldier(o);
    rig.root.rotation.y = close ? 0.35 : 0.2;
    for (let k = 0; k < 20; k++) rig.update(0.05, { ...AT_REST, distance: 1 });
    scene.add(rig.root);
    const tall = close ? 0.42 : 2.2;
    const cam = new THREE.OrthographicCamera((-tall * w) / h / 2, (tall * w) / h / 2, tall / 2, -tall / 2, 0.1, 20);
    cam.position.set(0, close ? (cm / 100) * 0.925 : 1.02, 6);
    const x = (i % per) * w;
    const y = (rows - 1 - Math.floor(i / per)) * h;
    gl.setViewport(x, y, w, h);
    gl.setScissor(x, y, w, h);
    gl.render(scene, cam);
    const tag = document.createElement('div');
    tag.style.cssText = `position:fixed;left:${x + 6}px;bottom:${y + 4}px;font:12px system-ui;color:#ede3cd`;
    tag.textContent = `${Math.round(cm)} cm`;
    host.append(tag);
  });
  const name = document.createElement('div');
  name.style.cssText = 'position:fixed;left:8px;top:6px;font:600 15px system-ui;color:#e8c98a';
  name.textContent = CULTURE_PROFILES[c].displayName[1];
  host.append(name);
  document.body.dataset.ready = '1';
}
