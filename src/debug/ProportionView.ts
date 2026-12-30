import * as THREE from 'three';
import { AT_REST, CharacterRigManager, type SoldierOptions } from '../game/CharacterRigManager';
import { headScale } from '../game/MeshBuilder';
import { createCharacterSurfaceArray } from '../game/SurfaceArrays';
import { FaceShape } from '../three/characterMeshBuilder';
import { bodyScale, defaultFace } from '../three/faceDna';

const COLOURS = { mahkota: '#e8d8b0', mata: '#7fd0ff', hidung: '#ffb27f', dagu: '#ff7f7f', dada: '#b7e07a', pusar: '#7fe0c0', selangkangan: '#d08cff', lutut: '#ffe07f', lantai: '#e8d8b0' };

/** Heights of the guide lines for one figure, in metres; body lines are whole heads below the chin. */
function guides(gender: 'male' | 'female'): Record<keyof typeof COLOURS, number> {
  const d = defaultFace(gender);
  const f = new FaceShape(d);
  const k = bodyScale(d);
  const y = (v: number): number => headScale(new THREE.Vector3(0, 1.7 + v, 0)).y;
  const crown = y(0.118);
  const chin = y(f.chinY - 0.009);
  const H = crown - chin;
  const at = { mahkota: crown, mata: y(f.eyeY), hidung: y(f.noseY - 0.0135), dagu: chin, dada: chin - H, pusar: chin - 2 * H, selangkangan: chin - 3 * H, lutut: 0.48, lantai: 0 };
  return Object.fromEntries(Object.entries(at).map(([n, v]) => [n, v * k])) as Record<keyof typeof COLOURS, number>;
}

/** `?debug=proporsi`: man and woman side by side from the front, three-quarter and side, with guide lines. */
export function mountProportionView(host: HTMLElement): void {
  host.innerHTML = '<div style="position:fixed;inset:0;background:#3a3d3f;color:#eee;font:12px system-ui;overflow:auto"><canvas></canvas><button style="position:fixed;right:12px;top:12px;min-height:44px;padding:0 16px;background:#2a2620;border:1px solid #8c7654;color:#ede3cd">Garis bantu</button></div>';
  const canvas = host.querySelector('canvas')!;
  const button = host.querySelector('button')!;
  const W = Math.max(960, window.innerWidth);
  const H = Math.max(480, window.innerHeight);
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  gl.setPixelRatio(Math.min(2, window.devicePixelRatio));
  gl.setSize(W, H);
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.setScissorTest(true);
  const rigs = new CharacterRigManager(gl, createCharacterSurfaceArray(1), { physical: false, nearDistance: 99, forceProcedural: true }, () => undefined, () => undefined);
  const look: SoldierOptions['look'] = { body: 'tunic', cape: 'none', hands: 'bare', legs: 'shoes', slung: [] };
  const cells = (['male', 'female'] as const).flatMap((g) => [0, Math.PI / 4, Math.PI / 2].map((yaw) => {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x3a3d3f);
    const sun = new THREE.DirectionalLight(0xffe6c4, 3);
    sun.position.set(2.2, 3.4, 3.4);
    scene.add(sun, new THREE.HemisphereLight(0xcfd6e0, 0x4a3c30, 1.7));
    const rig = rigs.createSoldier({ culture: 'aurelia', helmetStyle: 'none', unarmed: true, hasShield: false, detailedPortrait: true, look, face: { ...defaultFace(g), hairStyle: g === 'male' ? 1 : 5 } } as SoldierOptions);
    rig.root.rotation.y = yaw;
    for (let i = 0; i < 20; i++) rig.update(0.05, { ...AT_REST, distance: 1 });
    scene.add(rig.root);
    const lines = new THREE.Group();
    Object.entries(guides(g)).forEach(([name, y]) => {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.5, y, 0.6), new THREE.Vector3(0.5, y, 0.6)]);
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: COLOURS[name as keyof typeof COLOURS], depthTest: false }));
      const label = document.createElement('canvas');
      label.width = 256; label.height = 48;
      const c = label.getContext('2d')!;
      c.font = '30px system-ui';
      c.fillStyle = COLOURS[name as keyof typeof COLOURS];
      c.fillText(`${name} ${y.toFixed(2)}`, 4, 34);
      const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(label), depthTest: false }));
      tag.scale.set(0.2, 0.0375, 1);
      // The eye, nose and chin lines crowd together, so their labels take turns
      const half = (2.05 * W) / 6 / H / 2;
      tag.position.set((half - 0.1) * (name === 'hidung' || name === 'mahkota' ? 1 : -1), y + 0.018, 0.6);
      lines.add(line, tag);
    });
    scene.add(lines);
    return { scene, lines };
  }));
  const camera = new THREE.OrthographicCamera(-0.55, 0.55, 1.95, -0.1, 0.1, 20);
  camera.position.set(0, 0, 6);
  const draw = (): void => {
    const w = W / cells.length;
    const half = ((2.05 * w) / H) / 2;
    camera.left = -half; camera.right = half;
    camera.updateProjectionMatrix();
    cells.forEach(({ scene }, i) => { gl.setViewport(i * w, 0, w, H); gl.setScissor(i * w, 0, w, H); gl.render(scene, camera); });
  };
  button.onclick = () => { cells.forEach((c) => { c.lines.visible = !c.lines.visible; }); draw(); };
  draw();
  document.title = 'Proporsi';
}
