import { weathered } from './SurfaceFx';
import * as THREE from 'three';
import type { BannerConfig, CultureDef, SettlementDef, SiegeEngineKind } from '../data/types';
import { mergeStatic, type Placement } from './Foliage';
import { createClothMaterial, createPavingMaterial, createStructureMaterials, type StructureMaterials } from './materials';
import { mulberry32 } from './noise';
import { createBannerTexture, type ProceduralTextureSet } from './textures';

/** Engine-lifetime PBR materials shared by every building, ship and prop. */
export class PropKit {
  public readonly mats: StructureMaterials;
  /** Windows, lanterns and torches; the engine raises the glow after dark. */
  public readonly glow: THREE.MeshStandardMaterial;
  public readonly ember: THREE.MeshStandardMaterial;
  private readonly roofs = new Map<string, THREE.MeshStandardMaterial>();
  public readonly shared = new Set<THREE.Material>();

  /** Finer courses for walls and paving seen from a man's height. */
  public readonly ashlar: THREE.MeshStandardMaterial;
  public readonly dryAshlar: THREE.MeshStandardMaterial;
  public readonly plaster: THREE.MeshStandardMaterial;
  /** Street materials that take a tint per vertex, so a row of unlike houses is still one draw call. */
  public readonly tile: THREE.MeshStandardMaterial;
  public readonly daub: THREE.MeshStandardMaterial;
  public readonly straw: THREE.MeshStandardMaterial;
  public readonly paving: THREE.MeshStandardMaterial;

  constructor(public readonly tex: ProceduralTextureSet, public readonly physical: boolean) {
    this.mats = createStructureMaterials(tex);
    weathered(this.mats.stone, 'stone', tex.stoneBump);
    weathered(this.mats.sandstone, 'stone', tex.stoneBump);
    weathered(this.mats.oak, 'wood');
    weathered(this.mats.darkOak, 'wood');
    weathered(this.mats.steel, 'metal');
    this.glow = new THREE.MeshStandardMaterial({ color: 0x2a2018, emissive: 0xffa24a, emissiveIntensity: 0, roughness: 0.7 });
    this.ember = new THREE.MeshStandardMaterial({ color: 0x2a120a, emissive: 0xff5a14, emissiveIntensity: 5, roughness: 0.9 });
    Object.values(this.mats).forEach((m) => { if (m instanceof THREE.Material) this.shared.add(m); });
    const fine = (m: THREE.MeshStandardMaterial, uv: number, tint: number): THREE.MeshStandardMaterial => { const c = weathered(m.clone(), 'stone', tex.stoneBump); c.userData = { ...m.userData, worldUV: uv }; c.color.setHex(tint); return c; };
    this.ashlar = fine(this.mats.stone, 0.42, 0xf2ece0);
    this.dryAshlar = fine(this.mats.sandstone, 0.42, 0xffe9c4);
    this.plaster = new THREE.MeshStandardMaterial({ color: 0xcdbb98, normalMap: tex.leatherNormal, normalScale: new THREE.Vector2(0.35, 0.35), roughnessMap: tex.stoneRough, roughness: 1 });
    this.plaster.userData.worldUV = 0.3;
    weathered(this.plaster, 'plaster');
    const roofing = this.mats.roof(0xffffff);
    delete roofing.userData.worldUV;
    roofing.vertexColors = true;
    this.tile = weathered(roofing, 'roof');
    this.daub = this.plaster.clone();
    this.daub.color.setHex(0xffffff);
    this.daub.vertexColors = true;
    this.daub.userData = { worldUV: 0.3 };
    weathered(this.daub, 'plaster');
    this.straw = new THREE.MeshStandardMaterial({ map: tex.strawMap, roughness: 1, vertexColors: true });
    this.paving = createPavingMaterial(tex);
    this.shared.add(this.tile).add(this.daub).add(this.straw).add(this.paving);
    this.shared.add(this.glow).add(this.ember).add(this.ashlar).add(this.dryAshlar).add(this.plaster);
  }

  private normalMaps = true;
  private readonly bumps = new Map<THREE.Texture, THREE.Texture>();
  private readonly normals = new Map<THREE.MeshStandardMaterial, THREE.Texture>();
  /** Low swaps each normal map for the relief it was made from, read as a one-channel bump. */
  public setNormalMaps(on: boolean): void {
    if (on === this.normalMaps) return;
    this.normalMaps = on;
    this.shared.forEach((m) => this.relief(m as THREE.MeshStandardMaterial));
  }
  private relief(m: THREE.MeshStandardMaterial): void {
    if (!this.bumps.size) ([[this.tex.stoneNormal, this.tex.stoneBump], [this.tex.oakNormal, this.tex.oakBump], [this.tex.leatherNormal, this.tex.leatherBump], [this.tex.roofNormal, this.tex.roofRough], [this.tex.paveNormal, this.tex.paveMask]] as const).forEach(([n, b]) => this.bumps.set(n, b));
    const n = this.normals.get(m) ?? m.normalMap;
    const b = n && this.bumps.get(n);
    if (!n || !b) return;
    this.normals.set(m, n);
    m.normalMap = this.normalMaps ? n : null;
    m.bumpMap = this.normalMaps ? null : b;
    m.bumpScale = 1.4;
    m.needsUpdate = true;
  }

  public roof(color: THREE.ColorRepresentation): THREE.MeshStandardMaterial {
    const key = new THREE.Color(color).getHexString();
    let m = this.roofs.get(key);
    if (!m) {
      m = weathered(this.mats.roof(color), 'roof');
      if (!this.normalMaps) this.relief(m);
      this.roofs.set(key, m);
      this.shared.add(m);
    }
    return m;
  }

  /** Cloth owns its texture; scene teardown disposes both. */
  public banner(cfg: BannerConfig, amplitude = 0.12, anchor: 'left' | 'top' = 'left'): THREE.MeshStandardMaterial {
    const m = createClothMaterial({ map: createBannerTexture(cfg), anchor, amplitude, physical: this.physical });
    m.userData.ownMap = true;
    return m;
  }

  public plainCloth(color: THREE.ColorRepresentation, amplitude = 0.12, anchor: 'left' | 'top' = 'top'): THREE.MeshStandardMaterial {
    return createClothMaterial({ color, anchor, amplitude, physical: this.physical });
  }

  public dispose(): void {
    this.shared.forEach((m) => m.dispose());
    this.shared.clear();
    this.roofs.clear();
  }
}

export function put(g: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  return m;
}

export const box = (w: number, h: number, d: number): THREE.BoxGeometry => new THREE.BoxGeometry(w, h, d);
export const cyl = (a: number, b: number, h: number, n = 10): THREE.CylinderGeometry => new THREE.CylinderGeometry(a, b, h, n);

/** Merlons along a straight parapet, as part of the wall's own merged mesh. */
export function crenels(g: THREE.Object3D, mat: THREE.Material, x0: number, z0: number, x1: number, z1: number, y: number, w: number, h: number, d: number): void {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(2, Math.round(len / (w * 1.9)));
  const yaw = Math.atan2(-(z1 - z0), x1 - x0);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    put(g, box(w, h, d), mat, x0 + (x1 - x0) * t, y + h / 2, z0 + (z1 - z0) * t, 0, yaw);
  }
}

function ringCrenels(g: THREE.Object3D, mat: THREE.Material, x: number, z: number, r: number, y: number, w: number, h: number): void {
  const n = Math.max(6, Math.round((r * Math.PI * 2) / (w * 2)));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    put(g, box(w, h, w * 0.6), mat, x + Math.sin(a) * r, y + h / 2, z + Math.cos(a) * r, 0, a);
  }
}

/** Pitched roof with eaves; ridge along local Z. */
export function gable(w: number, h: number, d: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(0, h);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2 - w * 0.06, -h * 0.02);
  s.lineTo(-w / 2 + w * 0.06, -h * 0.02);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
  g.translate(0, 0, -d / 2);
  return g;
}

// ==================== SHIPS ====================

interface HullSpec { len: number; beam: number; depth: number; rail: number; rise: number; fore: number; aft: number }

const HULLS: Record<string, HullSpec> = {
  dromon: { len: 13.5, beam: 3.7, depth: 1.3, rail: 0.6, rise: 0.9, fore: 2.3, aft: 3.2 },
  roundship: { len: 11.5, beam: 4.6, depth: 1.6, rail: 0.75, rise: 1.3, fore: 2.8, aft: 3.4 },
  ghurab: { len: 11.8, beam: 3.7, depth: 1.3, rail: 0.6, rise: 1.0, fore: 2.0, aft: 3.4 },
  birlinn: { len: 10.6, beam: 3.3, depth: 1.1, rail: 0.5, rise: 1.4, fore: 2.0, aft: 2.2 },
  lodya: { len: 10.4, beam: 3.4, depth: 1.1, rail: 0.5, rise: 1.1, fore: 2.1, aft: 2.3 },
  drakkar: { len: 13, beam: 3.3, depth: 1.05, rail: 0.45, rise: 1.7, fore: 1.7, aft: 1.8 },
};

const DECK_Y = 1.25;

function hullShape(h: HullSpec): { half: (t: number) => number; top: (t: number) => number } {
  return {
    half: (t) => (h.beam / 2) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), t > 0 ? h.fore : h.aft)), 0.8) + 0.03,
    top: (t) => DECK_Y + h.rail + h.rise * Math.pow(Math.abs(t), 3.2),
  };
}

/** Planked hull lofted from bow to stern; `inner` builds the bulwark's inside face. */
function loftHull(h: HullSpec, inner: boolean): THREE.BufferGeometry {
  const { half, top } = hullShape(h);
  const N = 26;
  const M = inner ? 3 : 8;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const inset = inner ? 0.09 : 0;
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * 2 - 1;
    const z = (t * h.len) / 2;
    const w = Math.max(0.02, half(t) - inset);
    const y1 = top(t);
    const keel = DECK_Y - h.depth - 0.35 + Math.pow(Math.abs(t), 4) * h.depth * 0.9;
    for (let j = 0; j <= M; j++) {
      const v = j / M;
      if (inner) {
        pos.push(w, THREE.MathUtils.lerp(DECK_Y - 0.03, y1, v), z);
      } else {
        // Round bilge below, near-vertical topsides above
        const a = Math.min(1, v * 1.55) * (Math.PI / 2);
        pos.push(w * Math.pow(Math.sin(a), 0.75) * (1 + 0.06 * v), THREE.MathUtils.lerp(keel, y1, Math.pow(v, 1.25)), z);
      }
      uv.push(z * 0.24, v * 1.1);
    }
  }
  const row = M + 1;
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < M; j++) {
      const a = i * row + j;
      const b = a + row;
      if (inner) idx.push(a, a + 1, b, b, a + 1, b + 1);
      else idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  // Mirror to port side with flipped winding
  const n = pos.length / 3;
  for (let i = 0; i < n; i++) {
    pos.push(-pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    uv.push(uv[i * 2], uv[i * 2 + 1]);
  }
  const tri = idx.length;
  for (let i = 0; i < tri; i += 3) idx.push(idx[i] + n, idx[i + 2] + n, idx[i + 1] + n);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function deckGeometry(h: HullSpec): THREE.BufferGeometry {
  const { half } = hullShape(h);
  const N = 22;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= N; i++) {
    const t = ((i / N) * 2 - 1) * 0.97;
    const z = (t * h.len) / 2;
    const w = Math.max(0.02, half(t) - 0.05);
    pos.push(-w, DECK_Y, z, w, DECK_Y, z);
    uv.push(z * 0.24, -w * 0.24, z * 0.24, w * 0.24);
    if (i < N) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Vertical cloths sewn into a sail, with the faction colour in broad stripes and reef lines. */
function sailTexture(color: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const x = c.getContext('2d')!;
  x.fillStyle = '#d9ccb0';
  x.fillRect(0, 0, 256, 256);
  x.fillStyle = color;
  for (let i = 0; i < 4; i++) x.fillRect(i * 64 + 16, 0, 32, 256);
  x.globalAlpha = 0.16;
  x.fillStyle = '#2a2018';
  for (let i = 0; i <= 16; i++) x.fillRect(i * 16, 0, 1, 256);
  [70, 140, 206].forEach((y) => x.fillRect(0, y, 256, 3));
  const rng = mulberry32(9);
  x.globalAlpha = 0.05;
  for (let i = 0; i < 300; i++) x.fillRect(rng() * 256, rng() * 256, 6 + rng() * 26, 3 + rng() * 22);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function buildShipMesh(kit: PropKit, shipType: CultureDef['shipType'], bannerColor = '#7A2D2A'): THREE.Group {
  const g = new THREE.Group();
  const type = shipType === 'none' ? 'roundship' : shipType;
  const h = HULLS[type] ?? HULLS.roundship;
  const { oak, darkOak, brass } = kit.mats;
  const { half, top } = hullShape(h);

  put(g, loftHull(h, false), darkOak);
  put(g, loftHull(h, true), oak);
  put(g, deckGeometry(h), oak);

  // Gunwale, wales and curved stem and stern posts
  const line = (y: (t: number) => number, off: number, r: number, mat: THREE.Material, side: number): void => {
    const pts = Array.from({ length: 19 }, (_, i) => {
      const t = ((i / 18) * 2 - 1) * 0.985;
      return new THREE.Vector3(side * (half(t) + off), y(t), (t * h.len) / 2);
    });
    put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 36, r, 5), mat);
  };
  [-1, 1].forEach((s) => {
    line((t) => top(t), 0.02, 0.075, oak, s);
    line((t) => top(t) - 0.62, 0.05, 0.05, oak, s);
  });
  const L = h.len / 2;
  const post = (dir: number, curl: number): void => {
    const y0 = top(1);
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, DECK_Y - h.depth, dir * L * 0.86),
      new THREE.Vector3(0, DECK_Y, dir * L * 1.0),
      new THREE.Vector3(0, y0, dir * L * 1.04),
      new THREE.Vector3(0, y0 + curl, dir * L * 1.05),
      new THREE.Vector3(0, y0 + curl * 1.35, dir * L * 0.98),
    ]);
    put(g, new THREE.TubeGeometry(c, 20, 0.13, 6), darkOak);
  };
  const curl = type === 'drakkar' ? 1.5 : type === 'birlinn' || type === 'lodya' ? 0.8 : 0.35;
  post(1, curl);
  post(-1, curl * 0.9);
  if (type === 'drakkar') {
    // Carved beast head looking over the bow
    put(g, new THREE.SphereGeometry(0.24, 10, 8), darkOak, 0, top(1) + curl * 1.36, L * 0.98).scale.set(0.75, 0.9, 1.2);
    put(g, new THREE.ConeGeometry(0.16, 0.62, 6), darkOak, 0, top(1) + curl * 1.28, L * 0.98 + 0.42, Math.PI / 2);
    [-1, 1].forEach((s) => put(g, new THREE.ConeGeometry(0.05, 0.34, 5), brass, s * 0.12, top(1) + curl * 1.36 + 0.24, L * 0.98 - 0.12, -0.5));
  }
  if (type === 'dromon' || type === 'ghurab') {
    put(g, new THREE.ConeGeometry(0.24, 2.1, 8), brass, 0, 0.42, L + 1.15, Math.PI / 2);
    put(g, cyl(0.26, 0.3, 0.5, 8), brass, 0, 0.42, L + 0.05, Math.PI / 2);
  }
  if (type !== 'drakkar' && type !== 'birlinn') {
    // Raised stern castle
    const w = h.beam * 0.62;
    put(g, box(w, 0.1, 2.1), oak, 0, DECK_Y + 1.15, -L * 0.7);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => put(g, box(0.12, 1.9, 0.12), darkOak, (sx * w) / 2, DECK_Y + 0.9, -L * 0.7 + sz));
    [-1, 1].forEach((s) => put(g, box(0.07, 0.5, 2.1), darkOak, (s * w) / 2, DECK_Y + 1.5, -L * 0.7));
    put(g, box(w, 0.5, 0.07), darkOak, 0, DECK_Y + 1.5, -L * 0.7 - 1);
  }
  put(g, box(0.09, 1.7, 0.5), darkOak, half(-0.86) + 0.14, 0.9, -L * 0.86);

  const accent = new THREE.MeshStandardMaterial({ color: bannerColor, roughness: 0.82, metalness: 0 });
  const warship = type !== 'roundship' && type !== 'ghurab';
  for (let i = -4; i <= 4; i++) {
    const t = i * 0.15;
    [-1, 1].forEach((s) => {
      const x = s * (half(t) + 0.1);
      const z = t * L;
      if (warship) {
        put(g, cyl(0.36, 0.36, 0.05, 14), (i + 8) % 2 === 0 ? accent : oak, x + s * 0.04, top(t) - 0.08, z, 0, 0, Math.PI / 2);
        put(g, new THREE.SphereGeometry(0.09, 8, 6), brass, x + s * 0.08, top(t) - 0.08, z);
      }
      if (type !== 'roundship' && i % 2 === 0) put(g, cyl(0.035, 0.045, 4.4, 5), oak, x + s * 1.7, 0.42, z - 0.3, 0.12, 0, s * 1.16);
    });
  }

  // Rigging: mast, yard, stays and ratlines
  const mastH = type === 'roundship' ? 9 : 8.2;
  put(g, cyl(0.1, 0.17, mastH, 10), darkOak, 0, DECK_Y + mastH / 2, 0.3);
  put(g, new THREE.SphereGeometry(0.13, 8, 6), brass, 0, DECK_Y + mastH + 0.05, 0.3);
  const rope = (a: THREE.Vector3, b: THREE.Vector3): void => {
    const d = b.clone().sub(a);
    const m = put(g, cyl(0.016, 0.016, d.length(), 4), darkOak);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    m.castShadow = false;
  };
  const head = new THREE.Vector3(0, DECK_Y + mastH - 0.3, 0.3);
  rope(head, new THREE.Vector3(0, top(1), L * 0.98));
  rope(head, new THREE.Vector3(0, top(-1), -L * 0.98));
  [-1, 1].forEach((s) => [-0.12, -0.02, 0.08].forEach((t) => rope(head, new THREE.Vector3(s * half(t), top(t), t * L))));

  const sailMat = createClothMaterial({ map: sailTexture(bannerColor), anchor: 'top', amplitude: 0.1, physical: kit.physical });
  sailMat.userData.ownMap = true;
  let sail: THREE.Mesh;
  if (type === 'ghurab') {
    // Lateen: a long slanted yard with a triangular sail
    const yard = put(g, cyl(0.05, 0.09, 9.4, 7), darkOak, 0, DECK_Y + 5.5, 0.6, 0.62);
    yard.name = 'yard';
    const geo = new THREE.PlaneGeometry(1, 1, 14, 12);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) + 0.5;
      const v = p.getY(i) + 0.5;
      const along = -4.2 + u * 8.4;
      const reach = (1 - v) * 5.4 * (0.12 + 0.88 * (1 - u)) ;
      const y = DECK_Y + 5.5 + Math.cos(0.62) * -along - reach * 0.86;
      const z = 0.6 - Math.sin(0.62) * along - reach * 0.12;
      p.setXYZ(i, Math.sin(u * Math.PI) * Math.sin((1 - v) * Math.PI) * 0.75 + 0.12, y, z);
    }
    geo.computeVertexNormals();
    sail = new THREE.Mesh(geo, sailMat);
    sail.userData.lateen = true;
  } else {
    const w = h.beam * 1.65;
    const sh = mastH * 0.56;
    put(g, cyl(0.06, 0.06, w + 0.7, 7), darkOak, 0, DECK_Y + mastH - 1, 0.55, 0, 0, Math.PI / 2);
    const geo = new THREE.PlaneGeometry(w, sh, 16, 14);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / w + 0.5;
      const v = p.getY(i) / sh + 0.5;
      // Wind-filled belly, slack at the clews
      p.setZ(i, Math.sin(u * Math.PI) * Math.sin((1 - v) * 2.4) * 1.05);
      p.setX(i, p.getX(i) * (1 - (1 - v) * 0.1));
    }
    geo.computeVertexNormals();
    // Hung from the yard, so scaling Y hauls it up
    geo.translate(0, -sh / 2, 0);
    sail = new THREE.Mesh(geo, sailMat);
    sail.position.set(0, DECK_Y + mastH - 1, 0.6);
  }
  sail.name = 'sail';
  sail.castShadow = true;
  // The billow lives in the vertex shader, so a self-shadow would stripe the cloth
  sail.receiveShadow = false;
  g.add(sail);
  const pennant = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.36, 12, 2), kit.plainCloth(bannerColor, 0.14, 'left'));
  pennant.position.set(0.86, DECK_Y + mastH - 0.12, 0.3);
  pennant.name = 'pennant';
  g.add(pennant);
  const lamp = put(g, box(0.2, 0.28, 0.2), kit.glow, 0, top(-1) + 0.3, -L * 0.9);
  lamp.castShadow = false;
  return mergeStatic(g, (n) => n === 'sail' || n === 'pennant');
}

// ==================== SETTLEMENTS (campaign miniatures) ====================

export function buildSettlementMiniature(kit: PropKit, settlement: SettlementDef, banner: BannerConfig): THREE.Group {
  const g = new THREE.Group();
  const desert = settlement.biome === 'desert';
  const stone = desert ? kit.mats.sandstone : kit.mats.stone;
  const roofA = kit.roof(settlement.biome === 'snow' ? 0x8a96a2 : desert ? 0xc6a26e : 0xa85c42);
  const roofB = kit.roof(settlement.biome === 'snow' ? 0x74828e : new THREE.Color(banner.primaryColor).lerp(new THREE.Color(0x9a6a50), 0.35));
  const { oak, darkOak } = kit.mats;
  const castle = settlement.type === 'castle';
  const port = settlement.type === 'port';
  const village = settlement.type === 'village';
  const k = castle ? 0.78 : port ? 1.15 : village ? 0.9 : 1.05;
  const R = 3.2 * k;
  const rng = mulberry32(settlement.id.split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7) >>> 0);

  const house = (x: number, z: number, w: number, h: number, d: number, yaw: number, roof: THREE.Material): void => {
    const u = new THREE.Group();
    u.position.set(x, 0, z);
    u.rotation.y = yaw;
    put(u, box(w, h + 0.3, d), stone, 0, h / 2 - 0.15);
    if (desert) {
      put(u, box(w * 1.04, 0.1, d * 1.04), stone, 0, h + 0.05);
      if (rng() > 0.6) put(u, new THREE.SphereGeometry(w * 0.32, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), roof, 0, h + 0.08);
    } else {
      put(u, gable(w * 1.24, w * 0.62, d * 1.16), roof, 0, h);
      put(u, box(0.12, 0.42, 0.12), stone, w * 0.26, h + w * 0.46, d * 0.22);
    }
    put(u, box(w * 0.18, h * 0.42, 0.03), darkOak, 0, h * 0.21, d / 2 + 0.01);
    [-1, 1].forEach((s) => put(u, box(0.1, 0.13, 0.03), kit.glow, s * w * 0.3, h * 0.62, d / 2 + 0.01));
    g.add(u);
  };

  if (village) {
    // Open hamlet: cottages, a hall and a wattle fence round the fold
    [[-1.7, -1.1], [1.5, -1.5], [-1.9, 1.3], [1.9, 0.9], [0.2, 2.0], [-0.2, -2.3]].forEach(([x, z], i) =>
      house(x * k, z * k, (0.95 + rng() * 0.35) * k, (0.62 + rng() * 0.18) * k, (1.15 + rng() * 0.3) * k, rng() * 3, i % 3 === 0 ? roofB : roofA)
    );
    house(0, 0, 1.35 * k, 0.95 * k, 1.9 * k, 0.4, roofB);
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      if (i % 11 < 2) continue;
      put(g, box(0.78 * k, 0.3, 0.05), oak, Math.sin(a) * 2.95 * k, 0.12, Math.cos(a) * 2.95 * k, 0, a);
    }
  } else {
    const H = (castle ? 2.1 : 1.8) * k;
    const T = 0.5 * k;
    const corners: [number, number][] = [[-R, -R], [R, -R], [R, R], [-R, R]];
    corners.forEach(([x0, z0], i) => {
      const [x1, z1] = corners[(i + 1) % 4];
      const len = Math.hypot(x1 - x0, z1 - z0);
      const yaw = Math.atan2(-(z1 - z0), x1 - x0);
      put(g, box(len, H + 0.8, T), stone, (x0 + x1) / 2, H / 2 - 0.4, (z0 + z1) / 2, 0, yaw);
      const o = (T / 2) * 0.86;
      const nx = Math.sin(yaw) * o;
      const nz = Math.cos(yaw) * o;
      crenels(g, stone, x0 + nx, z0 + nz, x1 + nx, z1 + nz, H, 0.2 * k, 0.22 * k, 0.12 * k);
    });
    corners.forEach(([x, z]) => {
      put(g, cyl(0.68 * k, 0.8 * k, 3.6 * k, 12), stone, x, 1.4 * k, z);
      put(g, cyl(0.8 * k, 0.7 * k, 0.24 * k, 12), stone, x, 3.24 * k, z);
      ringCrenels(g, stone, x, z, 0.72 * k, 3.34 * k, 0.2 * k, 0.24 * k);
      if (!castle && !desert) put(g, new THREE.ConeGeometry(0.72 * k, 1.05 * k, 12), roofB, x, 3.9 * k, z);
    });
    // Gatehouse facing south
    [-1, 1].forEach((s) => {
      put(g, cyl(0.42 * k, 0.48 * k, 3.1 * k, 10), stone, s * 0.72 * k, 1.2 * k, R + 0.08);
      ringCrenels(g, stone, s * 0.72 * k, R + 0.08, 0.4 * k, 2.74 * k, 0.15 * k, 0.2 * k);
    });
    put(g, box(1.1 * k, 0.8 * k, 0.8 * k), stone, 0, 2.0 * k, R + 0.05);
    put(g, box(0.8 * k, 1.5 * k, 0.12), darkOak, 0, 0.75 * k, R + T / 2 + 0.03);
    if (!castle) {
      const spots: [number, number][] = [[-1.9, -1.9], [-0.6, -2.0], [0.8, -2.1], [2.0, -1.7], [-2.1, -0.5], [2.1, -0.4], [-2.0, 0.9], [2.1, 1.0], [-1.7, 2.1], [-0.5, 2.0], [0.7, 2.05], [1.9, 2.1], [-1.0, 1.0], [1.1, 0.9]];
      spots.forEach(([x, z], i) => house(x * k, z * k, (0.72 + rng() * 0.25) * k, (0.8 + rng() * 0.55) * k, (0.85 + rng() * 0.3) * k, Math.round(rng() * 4) * (Math.PI / 2) + (rng() - 0.5) * 0.3, i % 3 === 0 ? roofB : roofA));
    }
    // Keep
    const kh = (castle ? 4.4 : 3.7) * k;
    const kw = (castle ? 2.3 : 1.7) * k;
    const kz = -0.5 * k;
    put(g, box(kw, kh, kw), stone, 0, kh / 2, kz);
    put(g, box(kw * 1.1, 0.2 * k, kw * 1.1), stone, 0, kh, kz);
    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dx, dz]) => {
      const e = kw * 0.52;
      crenels(g, stone, dx ? dx * e : -e, kz + (dz ? dz * e : -e), dx ? dx * e : e, kz + (dz ? dz * e : e), kh + 0.1 * k, 0.2 * k, 0.24 * k, 0.12 * k);
      put(g, cyl(0.24 * k, 0.24 * k, kh * 1.12, 8), stone, (dx - dz) * e, kh * 0.56, kz + (dx + dz) * e);
    });
    [0.35, 0.6, 0.82].forEach((v) => [-0.25, 0.25].forEach((u) => {
      put(g, box(0.1 * k, 0.24 * k, 0.04), kit.glow, u * kw, v * kh, kz + kw / 2 + 0.01);
    }));
    if (!desert) put(g, new THREE.ConeGeometry(kw * 0.62, 1.1 * k, 4), roofB, 0, kh + 0.7 * k, kz, 0, Math.PI / 4);
  }

  if (port) {
    put(g, box(1.6, 0.18, 5.8), oak, 0, 0.32, R + 3.2);
    for (let i = 0; i < 5; i++) [-0.75, 0.75].forEach((x) => put(g, cyl(0.07, 0.09, 1.6, 6), darkOak, x, -0.1, R + 1 + i * 1.2));
    [[-0.4, 1.6], [0.35, 1.9], [0.3, 3.6]].forEach(([x, z]) => put(g, box(0.34, 0.34, 0.34), oak, x, 0.58, R + z, 0, x * 3));
    [-1.55, 1.6].forEach((bx, bi) => {
      const boat = new THREE.Group();
      const small: HullSpec = { len: 9, beam: 3.2, depth: 1.1, rail: 0.45, rise: 0.9, fore: 2, aft: 2.4 };
      put(boat, loftHull(small, false), darkOak);
      put(boat, loftHull(small, true), oak);
      put(boat, deckGeometry(small), oak);
      put(boat, cyl(0.1, 0.14, 6, 6), darkOak, 0, 4, 0);
      put(boat, cyl(0.16, 0.16, 3.6, 6), kit.mats.leather, 0, 6, 0.1, 0, 0, Math.PI / 2);
      boat.scale.setScalar(0.23);
      boat.position.set(bx, -0.12, R + 3.0 + bi * 1.1);
      boat.rotation.y = bi === 0 ? 0.25 : -0.18;
      boat.name = `mooredBoat_${bi}`;
      mergeStatic(boat);
      g.add(boat);
    });
  }

  const poleH = castle ? 6.6 : village ? 4.4 : 7.4;
  put(g, cyl(0.05, 0.07, poleH, 6), darkOak, 0, poleH / 2, village ? 0 : -0.5 * k);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.0, 10, 8), kit.banner(banner, 0.1));
  flag.geometry.translate(0.65, 0, 0);
  flag.position.set(0.04, poleH - 1.05, village ? 0 : -0.5 * k);
  flag.castShadow = true;
  flag.name = 'floatingBanner';
  g.add(flag);
  return mergeStatic(g, (n) => n === 'floatingBanner' || n.startsWith('mooredBoat'));
}

// ==================== MENU CITADEL, SIEGE CASTLE, ARENA ====================

/** Hill citadel closing the valley behind the title screen. */
export function buildCitadel(kit: PropKit): THREE.Group {
  const g = new THREE.Group();
  const { stone, darkOak } = kit.mats;
  const roof = kit.roof(0x9a5242);
  put(g, box(30, 10, 3.4), stone, 0, 2.8);
  crenels(g, stone, -15, 1.5, 15, 1.5, 7.8, 0.75, 0.85, 0.5);
  put(g, box(30, 0.35, 3.9), stone, 0, 7.55);
  [-13, 13].forEach((x) => {
    put(g, cyl(2.5, 2.9, 14, 18), stone, x, 4.8);
    put(g, cyl(2.9, 2.55, 0.8, 18), stone, x, 11.6);
    ringCrenels(g, stone, x, 0, 2.7, 12, 0.7, 0.8);
    put(g, new THREE.ConeGeometry(2.55, 3.4, 18), roof, x, 13.9);
  });
  [-3.1, 3.1].forEach((x) => {
    put(g, box(3, 13.4, 5.2), stone, x, 4.6, 0.6);
    crenels(g, stone, x - 1.5, 3.1, x + 1.5, 3.1, 11.3, 0.6, 0.8, 0.5);
    put(g, box(0.28, 1.2, 0.1), kit.glow, x, 7.4, 3.22);
  });
  put(g, box(3.4, 5.4, 4), stone, 0, 8.2, 0.2);
  put(g, box(3.2, 5.2, 0.4), darkOak, 0, 3, 1.6);
  put(g, box(7, 17, 7), stone, 4.5, 7, -8);
  put(g, new THREE.ConeGeometry(5.2, 4.4, 4), roof, 4.5, 17.6, -8, 0, Math.PI / 4);
  put(g, box(5, 13, 5), stone, -6, 5, -7);
  crenels(g, stone, -8.5, -4.6, -3.5, -4.6, 11.5, 0.6, 0.8, 0.5);
  [[4.5, 11], [4.5, 7.5], [-6, 8]].forEach(([x, y]) => put(g, box(0.5, 1.3, 0.1), kit.glow, x, y, -4.48));
  return mergeStatic(g);
}

export interface SiegeCastle {
  root: THREE.Group;
  gate: THREE.Group;
  ram: THREE.Group;
  log: THREE.Object3D;
  torches: THREE.Vector3[];
  innerGate: THREE.Group;
}

/** Curtain wall, towers and gatehouse on the line z = -14, with the attackers' ram and ladders. */
export function buildSiegeCastle(kit: PropKit, banner: BannerConfig, desert: boolean, works: { towers: number[]; breaches: number[]; innerZ: number } = { towers: [], breaches: [], innerZ: -27 }): SiegeCastle {
  const root = new THREE.Group();
  const g = new THREE.Group();
  const stone = desert ? kit.mats.sandstone : kit.mats.stone;
  const { oak, darkOak, steel, leather } = kit.mats;
  const Z = -14;
  const curtain = (a: number, b: number): void => {
    const x = (a + b) / 2;
    const w = b - a;
    put(g, box(w, 11, 3.6), stone, x, 3, Z);
    put(g, box(w, 1.6, 4.6), stone, x, -0.6, Z);
    put(g, box(w, 0.35, 4.3), stone, x, 8.4, Z + 0.1);
    crenels(g, stone, a, Z + 1.95, b, Z + 1.95, 8.5, 0.95, 1.15, 0.5);
    crenels(g, stone, a, Z - 1.6, b, Z - 1.6, 8.5, 0.95, 0.6, 0.4);
    for (let v = a + 2; v < b - 1; v += 4.6) put(g, box(0.18, 1.5, 0.12), darkOak, v, 5, Z + 1.82);
  };
  const rubble = mulberry32(17);
  [-19, 19].forEach((x) => {
    const gap = works.breaches.find((v) => Math.abs(v - x) < 12);
    if (gap === undefined) { curtain(x - 12, x + 12); return; }
    curtain(x - 12, gap - 3.1);
    if (x + 12 - gap - 3.1 > 0.6) curtain(gap + 3.1, x + 12);
    // Broken teeth of masonry and a slope of fallen stone men can climb
    [-1, 1].forEach((e) => [0, 1, 2].forEach((k) => put(g, box(1.5, 1.6, 3.2), stone, gap + e * (3.2 - k * 0.25), 1 + k * 1.9, Z, 0, 0, e * 0.08 * k)));
    for (let k = 0; k < 34; k++) put(g, new THREE.DodecahedronGeometry(0.22 + rubble() * 0.42), stone, gap + (rubble() - 0.5) * 6.4, 0.05 + rubble() * 0.22, Z + (rubble() - 0.5) * 9, rubble() * 3, rubble() * 3);
  });
  // Siege towers already run up against the wall, bridge down
  works.towers.forEach((x) => {
    [[-1.7, 3], [1.7, 3], [-1.7, 6.6], [1.7, 6.6]].forEach(([a, b]) => put(g, box(0.34, 12.4, 0.34), darkOak, x + a, 5.6, Z + b));
    [2.4, 5.4, 8.4].forEach((y) => put(g, box(3.7, 0.22, 3.9), oak, x, y, Z + 4.8));
    [-1.78, 1.78].forEach((a) => put(g, box(0.12, 11, 3.8), leather, x + a, 6, Z + 4.8));
    put(g, box(3.6, 8, 0.12), leather, x, 5.2, Z + 6.75);
    put(g, box(3, 0.2, 2.4), oak, x, 8.62, Z + 2.2);
    put(g, gable(4.4, 1.7, 4.6), leather, x, 11.6, Z + 4.8);
    [[-2, 3.4], [2, 3.4], [-2, 6.2], [2, 6.2]].forEach(([a, b]) => put(g, cyl(0.8, 0.8, 0.3, 14), darkOak, x + a, 0.75, Z + b, 0, 0, Math.PI / 2));
    // Stair inside
    for (let k = 0; k < 10; k++) put(g, box(1.2, 0.12, 0.5), oak, x, 0.4 + k * 0.8, Z + 6.2 - k * 0.32);
  });
  // Second wall across the courtyard, with a gate of its own
  [-17.3, 17.3].forEach((x) => {
    put(g, box(29.4, 7, 1.8), stone, x, 1.8, works.innerZ);
    crenels(g, stone, x - 14.7, works.innerZ + 0.6, x + 14.7, works.innerZ + 0.6, 5.3, 0.85, 0.9, 0.45);
  });
  [-3.6, 3.6].forEach((x) => { put(g, box(2, 9.4, 3), stone, x, 2.6, works.innerZ); crenels(g, stone, x - 1, works.innerZ + 1.3, x + 1, works.innerZ + 1.3, 7.3, 0.6, 0.8, 0.4); });
  put(g, box(5.4, 2, 2), stone, 0, 6.1, works.innerZ);
  [-32, -6.5, 6.5, 32].forEach((x) => {
    put(g, box(5.3, 15, 5.8), stone, x, 4.6, Z);
    put(g, box(5.9, 1.6, 6.4), stone, x, -0.6, Z);
    put(g, box(5.9, 0.5, 6.4), stone, x, 11.8, Z);
    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dx, dz]) => {
      const ex = 2.75;
      const ez = 3;
      crenels(g, stone, x + (dx ? dx * ex : -ex), Z + (dz ? dz * ez : -ez), x + (dx ? dx * ex : ex), Z + (dz ? dz * ez : ez), 12, 0.85, 1.1, 0.5);
    });
    [4.6, 8.6].forEach((y) => put(g, box(0.22, 1.5, 0.12), darkOak, x, y, Z + 2.92));
  });
  put(g, box(8, 3.6, 4.4), stone, 0, 7.8, Z);
  put(g, box(8, 0.4, 5), stone, 0, 9.7, Z);
  crenels(g, stone, -3.9, Z + 2.2, 3.9, Z + 2.2, 9.9, 0.85, 1.1, 0.5);
  // Machicolation corbels over the gate
  for (let i = -3; i <= 3; i++) put(g, box(0.4, 0.7, 0.8), stone, i * 1.05, 5.75, Z + 2.4);
  // Inner bailey: keep and halls behind the wall
  put(g, box(11, 19, 10), stone, 4, 7.5, -44);
  [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dx, dz]) =>
    crenels(g, stone, 4 + (dx ? dx * 5.4 : -5.4), -44 + (dz ? dz * 4.9 : -4.9), 4 + (dx ? dx * 5.4 : 5.4), -44 + (dz ? dz * 4.9 : 4.9), 17, 1, 1.2, 0.5)
  );
  const roof = kit.roof(desert ? 0xc6a26e : 0x9a5a44);
  [[-18, -38, 0.3], [22, -36, -0.4], [-30, -32, 1.4]].forEach(([x, z, yaw]) => {
    put(g, box(8, 6, 11), stone, x, 2.2, z, 0, yaw);
    put(g, gable(9.4, 3.6, 12), roof, x, 5.2, z, 0, yaw);
  });
  [[2.4, 10], [6, 10], [4.2, 13.6]].forEach(([x, y]) => put(g, box(0.5, 1.4, 0.1), kit.glow, x, y, -38.98));
  // Sharpened stakes in front of the wall
  for (let i = 0; i < 30; i++) {
    const x = -31 + i * 2.1;
    if (Math.abs(x) < 6 || Math.abs(Math.abs(x) - 16) < 2) continue;
    put(g, new THREE.ConeGeometry(0.1, 1.9, 5), darkOak, x, 0.7, Z + 7.2, 0.75);
  }
  const torches: THREE.Vector3[] = [];
  [-4.1, 4.1].forEach((x) => {
    put(g, cyl(0.04, 0.05, 0.9, 5), darkOak, x, 4.4, Z + 3.25, 0.5);
    const cup = put(g, cyl(0.16, 0.09, 0.24, 8), kit.glow, x, 4.9, Z + 3.46);
    cup.castShadow = false;
    torches.push(new THREE.Vector3(x, 5.2, Z + 3.8));
  });
  mergeStatic(g);
  root.add(g);

  [-6.5, 6.5].forEach((x) => {
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 4.4, 8, 12), kit.banner(banner, 0.07, 'top'));
    flag.position.set(x, 7.4, Z + 3.05);
    flag.castShadow = true;
    root.add(flag);
  });

  // Gate leaf: planks, iron straps and studs collapsed to one breakable object
  const gateGroup = new THREE.Group();
  for (let i = 0; i < 9; i++) put(gateGroup, box(0.78, 6, 0.32 + (i % 2) * 0.05), i % 2 ? oak : darkOak, -3.2 + i * 0.8, 0);
  [-2.1, 0, 2.1].forEach((y) => put(gateGroup, box(7.2, 0.3, 0.52), steel, 0, y));
  mergeStatic(gateGroup);
  const gate = new THREE.Group();
  gate.add(...gateGroup.children.slice());
  gate.position.set(0, 2.9, Z + 0.6);
  root.add(gate);

  const leaf = new THREE.Group();
  for (let i = 0; i < 7; i++) put(leaf, box(0.76, 5.2, 0.26), i % 2 ? darkOak : oak, -2.28 + i * 0.76, 0);
  [-1.6, 0.2, 1.8].forEach((y) => put(leaf, box(5.2, 0.24, 0.4), steel, 0, y));
  mergeStatic(leaf);
  const innerGate = new THREE.Group();
  innerGate.add(...leaf.children.slice());
  innerGate.position.set(0, 2.5, works.innerZ + 0.3);
  root.add(innerGate);

  const ram = new THREE.Group();
  const frame = new THREE.Group();
  put(frame, gable(4.8, 1.5, 7), leather, 0, 2.75);
  [-1, 1].forEach((s) => {
    put(frame, box(0.24, 0.24, 7), darkOak, s * 1.9, 2.7);
    put(frame, box(0.26, 0.26, 7), darkOak, s * 1.9, 0.75);
    [-3, 0, 3].forEach((z) => put(frame, box(0.22, 2.2, 0.22), oak, s * 1.9, 1.7, z));
    [-2.4, 2.4].forEach((z) => {
      put(frame, cyl(0.68, 0.68, 0.2, 16), oak, s * 2.2, 0.68, z, 0, 0, Math.PI / 2);
      put(frame, cyl(0.18, 0.18, 0.3, 10), steel, s * 2.24, 0.68, z, 0, 0, Math.PI / 2);
    });
  });
  mergeStatic(frame);
  ram.add(frame);
  const log = new THREE.Group();
  put(log, cyl(0.38, 0.42, 7.8, 12), oak, 0, 0, 0, Math.PI / 2);
  put(log, new THREE.ConeGeometry(0.48, 1.1, 10), steel, 0, 0, -4.35, -Math.PI / 2);
  [-3.6, -1.4, 1.4].forEach((z) => put(log, cyl(0.45, 0.45, 0.2, 12), steel, 0, 0, z, Math.PI / 2));
  mergeStatic(log);
  log.position.y = 1.65;
  ram.add(log);
  root.add(ram);

  const ladders = new THREE.Group();
  [-16, 16].forEach((x) => {
    const l = new THREE.Group();
    [-0.55, 0.55].forEach((s) => put(l, box(0.13, 11, 0.13), darkOak, s, 0));
    for (let i = 0; i < 17; i++) put(l, cyl(0.045, 0.045, 1.2, 5), oak, 0, -5 + i * 0.62, 0, 0, 0, Math.PI / 2);
    l.position.set(x, 4.2, -9.9);
    l.rotation.x = -0.34;
    ladders.add(l);
  });
  mergeStatic(ladders);
  root.add(ladders);
  return { root, gate, ram, log, torches, innerGate };
}

/** The lord's hall: flagged floor, two rows of columns, hearth, long tables along the walls and a high seat. */
export function buildGreatHall(kit: PropKit, banner: BannerConfig, half: { x: number; z: number }, feast = false): { root: THREE.Group; torches: THREE.Vector3[]; seat: THREE.Vector3 } {
  const root = new THREE.Group();
  const g = new THREE.Group();
  const { stone, oak, darkOak, steel } = kit.mats;
  const { x: hx, z: hz } = half;
  put(g, box(hx * 2 + 2, 0.4, hz * 2 + 2), stone, 0, -0.2, 0);
  [-1, 1].forEach((s) => {
    put(g, box(0.8, 9, hz * 2 + 2), stone, s * (hx + 0.6), 4.2, 0);
    put(g, box(0.3, 0.5, hz * 2), darkOak, s * (hx + 0.1), 1.2, 0);
  });
  put(g, box(hx * 2 + 2, 9, 0.8), stone, 0, 4.2, -hz - 0.6);
  // Doorway end
  [-1, 1].forEach((s) => put(g, box(hx - 1, 9, 0.8), stone, s * (hx / 2 + 1.5), 4.2, hz + 0.6));
  put(g, box(4.4, 4.6, 0.8), stone, 0, 6.4, hz + 0.6);
  put(g, box(3.9, 4.2, 0.2), darkOak, 0, 2.05, hz + 0.5);
  const torches: THREE.Vector3[] = [];
  for (let z = -hz + 5; z <= hz - 4; z += 7.4) [-1, 1].forEach((s) => {
    const x = s * hx * 0.62;
    put(g, cyl(0.42, 0.5, 7.6, 14), stone, x, 3.8, z);
    put(g, box(1.3, 0.35, 1.3), stone, x, 0.17, z);
    put(g, box(1.3, 0.4, 1.3), stone, x, 7.5, z);
    put(g, cyl(0.12, 0.07, 0.26, 8), kit.glow, x - s * 0.62, 2.6, z).castShadow = false;
    if (torches.length < 8) torches.push(new THREE.Vector3(x - s * 0.62, 2.95, z));
  });
  for (let z = -hz + 5; z <= hz - 4; z += 7.4) put(g, box(hx * 2, 0.5, 0.5), darkOak, 0, 8, z);
  // Dais and high seat
  put(g, box(hx * 1.1, 0.3, 4), stone, 0, 0.15, -hz + 2.2);
  put(g, box(1.5, 0.6, 1), oak, 0, 0.6, -hz + 1.7);
  put(g, box(1.6, 2.7, 0.24), darkOak, 0, 1.6, -hz + 1.2);
  [-0.8, 0.8].forEach((x) => { put(g, box(0.16, 1, 1), darkOak, x, 0.95, -hz + 1.7); put(g, new THREE.SphereGeometry(0.13, 8, 6), steel, x, 3.05, -hz + 1.2); });
  if (feast) [-1, 1].forEach((s) => {
    const x = s * hx * 0.84;
    put(g, box(1.1, 0.1, 9), oak, x, 0.86, 1);
    [-3.6, 0, 3.6].forEach((z) => put(g, box(0.8, 0.8, 0.14), darkOak, x, 0.42, 1 + z));
    put(g, box(0.4, 0.1, 9), darkOak, x - s * 0.95, 0.46, 1);
    for (let i = 0; i < 8; i++) { put(g, cyl(0.2, 0.14, 0.05, 10), i % 2 ? steel : oak, x, 0.94, -2.8 + i * 1.05); put(g, cyl(0.05, 0.04, 0.16, 8), steel, x + 0.3, 0.98, -2.5 + i * 1.05); }
  });
  mergeStatic(g);
  root.add(g);
  const long = kit.banner(banner, 0.03, 'top');
  const flag = (x: number, y: number, z: number, w: number, h: number, yaw: number): void => { const f = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 6, 10), long); f.position.set(x, y, z); f.rotation.y = yaw; f.receiveShadow = true; root.add(f); };
  flag(-3.4, 4.8, -hz - 0.12, 1.9, 4.6, 0);
  flag(3.4, 4.8, -hz - 0.12, 1.9, 4.6, 0);
  [-1, 1].forEach((s) => [-hz * 0.45, hz * 0.2, hz * 0.7].forEach((z) => flag(s * (hx + 0.12), 5, z, 1.7, 3.6, -s * Math.PI / 2)));
  return { root, torches, seat: new THREE.Vector3(0, 0.3, -hz + 2.6) };
}

export interface ArenaSet {
  root: THREE.Group;
  crowd: Placement[];
  torches: THREE.Vector3[];
}

/** Sandstone amphitheatre around a 30 m ring. */
export function buildArenaStands(kit: PropKit): ArenaSet {
  const root = new THREE.Group();
  const g = new THREE.Group();
  const { sandstone, darkOak } = kit.mats;
  const crowd: Placement[] = [];
  const rng = mulberry32(17);
  const wall = new THREE.CylinderGeometry(30.4, 30.4, 3.4, 56, 1, true);
  // Ring walls face inwards
  wall.index!.array.forEach((_, i, a) => { if (i % 3 === 0) { const x = a[i]; a[i] = a[i + 1]; a[i + 1] = x; } });
  const n = wall.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  put(g, wall, sandstone, 0, 1.6);
  for (let t = 0; t < 5; t++) {
    const r0 = 30.3 + t * 1.7;
    const y = 3.2 + t * 0.85;
    const prof = [new THREE.Vector2(r0, y - 0.9), new THREE.Vector2(r0, y), new THREE.Vector2(r0 + 1.8, y)];
    const tier = new THREE.LatheGeometry(prof, 56).toNonIndexed();
    // Lathe winding faces the arena once reversed
    const p = tier.attributes.position.array as Float32Array;
    for (let i = 0; i < p.length; i += 9) for (let c = 0; c < 3; c++) { const s = p[i + c]; p[i + c] = p[i + 3 + c]; p[i + 3 + c] = s; }
    tier.computeVertexNormals();
    put(g, tier, sandstone);
    const seats = Math.round(r0 * 7);
    for (let i = 0; i < seats; i++) {
      if (rng() < 0.26) continue;
      const a = ((i + rng() * 0.5) / seats) * Math.PI * 2;
      crowd.push({ x: Math.sin(a) * (r0 + 0.8), y, z: Math.cos(a) * (r0 + 0.8), s: 0.92 + rng() * 0.2, r: a + Math.PI + (rng() - 0.5) * 0.7 });
    }
  }
  const torches: THREE.Vector3[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const x = Math.sin(a);
    const z = Math.cos(a);
    put(g, box(1.1, 10.4, 1.1), sandstone, x * 39.4, 4.6, z * 39.4, 0, a);
    // Lintel and back wall span the whole bay between two pillars
    const b = a + Math.PI / 16;
    put(g, box(15.6, 1, 0.9), sandstone, Math.sin(b) * 38.6, 9.4, Math.cos(b) * 38.6, 0, b);
    put(g, box(15.6, 2.4, 0.5), sandstone, Math.sin(b) * 38.7, 7, Math.cos(b) * 38.7, 0, b);
    if (i % 4 === 1) {
      put(g, cyl(0.24, 0.12, 0.4, 8), kit.glow, x * 30.1, 3.6, z * 30.1).castShadow = false;
      torches.push(new THREE.Vector3(x * 29.6, 4.1, z * 29.6));
    }
    if (i % 2 === 0) put(g, cyl(0.07, 0.09, 6.6, 6), darkOak, x * 30.2, 6.2, z * 30.2);
  }
  mergeStatic(g);
  root.add(g);
  const cloths = [0x7a2d2a, 0x2b4263].map((c) => kit.plainCloth(c, 0.08, 'top'));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const b = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 3, 6, 10), cloths[i % 2]);
    b.position.set(Math.sin(a) * 29.95, 7.6, Math.cos(a) * 29.95);
    b.rotation.y = a + Math.PI;
    b.castShadow = true;
    root.add(b);
  }
  return { root, crowd, torches };
}

/** Pole-mounted standard for the menu and the battle lines. */
export function buildStandard(kit: PropKit, banner: BannerConfig, height: number, width: number): THREE.Group {
  const g = new THREE.Group();
  const p = new THREE.Group();
  put(p, cyl(0.045, 0.06, height, 8), kit.mats.darkOak, 0, height / 2);
  put(p, new THREE.ConeGeometry(0.07, 0.3, 8), kit.mats.brass, 0, height + 0.15);
  put(p, new THREE.SphereGeometry(0.075, 10, 8), kit.mats.brass, 0, height);
  mergeStatic(p);
  g.add(p);
  const h = width * 1.55;
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(width, h, 18, 14), kit.banner(banner, 0.16));
  flag.geometry.translate(width / 2, 0, 0);
  flag.position.set(0.05, height - h / 2 - 0.12, 0);
  flag.castShadow = true;
  flag.name = 'flag';
  g.add(flag);
  return g;
}

/** An outlaw camp for the campaign map: patched tents, a stake fence and a watch fire. */
export function buildHideout(kit: PropKit, desert: boolean): THREE.Group {
  const g = new THREE.Group();
  const solid = new THREE.Group();
  const hide = kit.roof(desert ? '#8A6A42' : '#5E4A34');
  const dark = kit.roof('#33261C');
  [[-1.3, 0.5, 0.5, 1], [1.25, 0.2, -0.6, 1.15], [0.1, -1.35, 0, 0.9]].forEach(([x, z, ry, k]) => {
    put(solid, new THREE.ConeGeometry(0.85 * k, 1.35 * k, 6), hide, x, 0.67 * k, z, 0, ry);
    put(solid, box(0.34 * k, 0.6 * k, 0.1), dark, x + Math.sin(ry) * 0.62 * k, 0.28 * k, z + Math.cos(ry) * 0.62 * k, -0.3, ry);
    put(solid, cyl(0.03, 0.03, 0.5, 5), kit.mats.darkOak, x, 1.45 * k, z, 0.2, ry);
  });
  for (let i = 0; i < 15; i++) {
    const a = (i / 18) * Math.PI * 2 + 0.6;
    put(solid, cyl(0.02, 0.09, 1.05 + (i % 3) * 0.14, 5), kit.mats.darkOak, Math.sin(a) * 2.5, 0.5, Math.cos(a) * 2.5, 0.12 * Math.cos(a), 0, -0.12 * Math.sin(a));
  }
  [0, 1.05, 2.1].forEach((a) => put(solid, cyl(0.07, 0.07, 0.7, 6), kit.mats.darkOak, 0, 0.1, 0.35, Math.PI / 2, a));
  put(solid, new THREE.ConeGeometry(0.2, 0.5, 7), kit.ember, 0, 0.35, 0.35);
  put(solid, cyl(0.05, 0.06, 2.6, 6), kit.mats.darkOak, -2, 1.3, -1.3);
  put(solid, box(0.7, 0.55, 0.03), dark, -1.65, 2.25, -1.3);
  mergeStatic(solid);
  g.add(solid);
  return g;
}

/** Barrels, hearth, anvil and tool wall behind the smithing preview. */
export function buildSmithyInterior(kit: PropKit): THREE.Group {
  const g = new THREE.Group();
  const { stone, oak, darkOak, steel, leather } = kit.mats;
  put(g, box(34, 18, 0.6), stone, 0, 4, -6.3);
  put(g, box(34, 0.3, 24), stone, 0, -2.25, 0);
  // Hearth with hood and chimney
  put(g, box(4.4, 1.1, 2.2), stone, 0, -1.6, -3.4);
  put(g, box(3.4, 0.16, 1.5), kit.ember, 0, -1.02, -3.4);
  const rng = mulberry32(4);
  for (let i = 0; i < 26; i++) put(g, new THREE.DodecahedronGeometry(0.1 + rng() * 0.1), i % 3 ? darkOak : kit.ember, (rng() - 0.5) * 3, -0.92, -3.4 + (rng() - 0.5) * 1.2, rng() * 3, rng() * 3);
  [-2.1, 2.1].forEach((x) => put(g, box(0.5, 3.2, 1.8), stone, x, 0, -3.8));
  put(g, cyl(1.1, 3.1, 2.2, 4), stone, 0, 2.7, -4.2, 0, Math.PI / 4);
  put(g, box(1.6, 5, 1.4), stone, 0, 6, -4.3);
  [-4.3, 4.6].forEach((x, k) => {
    put(g, cyl(0.62, 0.62, 1.5, 16), oak, x, -1.35, -3.2);
    [-0.5, 0.5].forEach((y) => put(g, cyl(0.65, 0.65, 0.1, 16), steel, x, -1.35 + y, -3.2));
    if (k) for (let i = 0; i < 5; i++) put(g, cyl(0.035, 0.035, 2, 5), oak, x + (rng() - 0.5) * 0.7, -0.3, -3.2 + (rng() - 0.5) * 0.6, (rng() - 0.5) * 0.3, 0, (rng() - 0.5) * 0.3);
  });
  // Anvil on its stump
  put(g, cyl(0.5, 0.58, 0.9, 12), darkOak, 2.7, -1.65, -1.6);
  put(g, box(0.5, 0.3, 0.4), steel, 2.7, -1.06, -1.6);
  put(g, box(1.15, 0.28, 0.46), steel, 2.7, -0.78, -1.6);
  put(g, new THREE.ConeGeometry(0.19, 0.6, 10), steel, 2.7 - 0.86, -0.76, -1.6, 0, 0, Math.PI / 2);
  // Tool rack
  put(g, box(5, 0.16, 0.2), darkOak, -6, 2.4, -5.9);
  for (let i = 0; i < 6; i++) {
    const x = -8 + i * 0.8;
    put(g, cyl(0.04, 0.05, 1.5, 6), i % 2 ? oak : steel, x, 1.6, -5.8);
    put(g, i % 2 ? box(0.42, 0.22, 0.2) : box(0.16, 0.5, 0.06), steel, x, 0.85, -5.8);
  }
  put(g, box(1.6, 2.2, 0.08), leather, 6.4, 1.4, -5.9);
  [-1, 1].forEach((s) => put(g, box(0.5, 9, 0.5), darkOak, s * 9.5, 2, -5.4));
  put(g, box(34, 0.5, 0.5), darkOak, 0, 5.6, -5.2);
  return mergeStatic(g);
}

export function buildSmithyWeaponPreview(
  kit: PropKit,
  scaleMult = 1,
  design: { blade: string; guard: string; grip: string; pommel: string; size?: number }
): THREE.Group {
  const g = new THREE.Group();
  const { tex } = kit;
  const steel = new THREE.MeshPhysicalMaterial({
    map: tex.steelMap, normalMap: tex.steelNormal, normalScale: new THREE.Vector2(0.35, 0.35), color: 0xdfe6ec, roughness: 0.24, metalness: 0.95, anisotropy: 0.6, anisotropyRotation: Math.PI / 2,
  });
  const dark = new THREE.MeshPhysicalMaterial({ map: tex.steelMap, color: 0x8e979f, roughness: 0.34, metalness: 0.92 });
  const { brass, oak, leather } = kit.mats;
  const extrude = (s: THREE.Shape, depth: number, bevel: number): THREE.ExtrudeGeometry =>
    new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 16 });

  // Blade: half-width, length, tip height and how far the back sweeps sideways
  const B: Record<string, { w: number; len: number; tip: number; bend: number; belly: number; gilt?: boolean }> = {
    bl_spathion_t1: { w: 0.09, len: 2.3, tip: 0.3, bend: 0, belly: 0 }, bl_leaf_t2: { w: 0.075, len: 2.2, tip: 0.55, bend: 0, belly: 0.055 }, bl_curved_t2: { w: 0.075, len: 2.4, tip: 0.35, bend: 0.42, belly: 0.03 },
    bl_broad_t3: { w: 0.125, len: 2.55, tip: 0.3, bend: 0, belly: -0.02 }, bl_falx_t4: { w: 0.1, len: 2.6, tip: 0.2, bend: -0.62, belly: 0.05 }, bl_sunsplit_t5: { w: 0.1, len: 2.7, tip: 0.5, bend: 0, belly: 0.015, gilt: true },
  };
  const form = B[design.blade] ?? B.bl_spathion_t1;
  const size = design.size ?? 1;
  const b = { ...form, len: form.len * size, w: form.w * (0.6 + size * 0.4) };
  const left: THREE.Vector2[] = [];
  const right: THREE.Vector2[] = [];
  for (let i = 0; i <= 22; i++) {
    const k = i / 22;
    const y = k * b.len;
    const taper = y > b.len - b.tip ? Math.sqrt(Math.max(0, (b.len - y) / b.tip)) : 1;
    const w = (b.w * (1 - k * 0.28) + b.belly * Math.sin(k * Math.PI * 1.15)) * taper;
    const cx = b.bend * k * k;
    left.push(new THREE.Vector2(cx - w, y));
    right.unshift(new THREE.Vector2(cx + w, y));
  }
  put(g, extrude(new THREE.Shape([...left, ...right]), 0.008, 0.022), steel, 0, -0.32, -0.004);
  if (b.bend === 0) [-1, 1].forEach((k) => put(g, box(b.w * 0.5, b.len * 0.64, 0.004), b.gilt ? brass : dark, 0, b.len * 0.32 - 0.26, k * 0.0275));

  const gy = -0.38;
  if (design.guard === 'gd_disc_t2') {
    put(g, cyl(0.2, 0.2, 0.04, 28), dark, 0, gy);
    put(g, new THREE.TorusGeometry(0.2, 0.02, 8, 32), brass, 0, gy, 0, Math.PI / 2);
  } else {
    const span = design.guard === 'gd_bronze_t1' ? 0.34 : 0.42;
    const lift = ({ gd_bronze_t1: 0, gd_winged_t3: 0.55, gd_spiral_t4: -0.5, gd_aurelia_t5: 0.9 } as Record<string, number>)[design.guard] ?? 0.45;
    const metal = design.guard === 'gd_bronze_t1' ? dark : brass;
    const curve = new THREE.CatmullRomCurve3([-1, -0.5, 0, 0.5, 1].map((x) => new THREE.Vector3(x * span, x * x * span * lift * 0.5, 0)));
    put(g, new THREE.TubeGeometry(curve, 24, 0.042, 10), metal, 0, gy);
    put(g, box(0.17, 0.14, 0.12), metal, 0, gy);
    [-1, 1].forEach((k) => {
      const y = gy + span * lift * 0.5;
      if (design.guard === 'gd_spiral_t4') put(g, new THREE.TorusGeometry(0.075, 0.026, 8, 20), metal, k * span, y);
      else if (design.guard === 'gd_aurelia_t5' || design.guard === 'gd_winged_t3') {
        const n = design.guard === 'gd_aurelia_t5' ? 3 : 2;
        for (let i = 0; i < n; i++) put(g, box(0.035, 0.2 - i * 0.045, 0.03), metal, k * (span - i * 0.075), y + 0.07 - i * 0.02).rotation.z = -k * 0.35;
      } else put(g, new THREE.SphereGeometry(0.056, 14, 10), metal, k * span, y);
    });
  }

  const longGrip = design.grip === 'gr_bastard_t3' ? 0.78 : design.grip === 'gr_oak_t1' ? 0.5 : 0.58;
  const horn = new THREE.MeshStandardMaterial({ color: 0xd8c39a, roughness: 0.45 });
  const gripMat = design.grip === 'gr_oak_t1' ? oak : design.grip === 'gr_horn_t4' ? horn : leather;
  put(g, cyl(0.044, 0.054, longGrip, 14), gripMat, 0, gy - 0.06 - longGrip / 2);
  const rings = design.grip === 'gr_oak_t1' ? 2 : design.grip === 'gr_horn_t4' ? 3 : design.grip === 'gr_imperial_t5' ? 12 : 7;
  for (let i = 0; i < rings; i++) put(g, new THREE.TorusGeometry(0.052, design.grip === 'gr_imperial_t5' ? 0.008 : 0.006, 5, 16), design.grip === 'gr_leather_t2' ? dark : brass, 0, gy - 0.1 - (i / Math.max(1, rings - 1)) * (longGrip - 0.08), 0, Math.PI / 2 + 0.2);

  const py = gy - 0.12 - longGrip;
  if (design.pommel === 'pm_ring_t2') put(g, new THREE.TorusGeometry(0.1, 0.03, 10, 28), dark, 0, py - 0.03);
  else if (design.pommel === 'pm_star_t4') {
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; put(g, new THREE.ConeGeometry(0.05, 0.13, 6), steel, Math.sin(a) * 0.08, py + Math.cos(a) * 0.08).rotation.z = -a; }
    put(g, new THREE.SphereGeometry(0.075, 14, 10), steel, 0, py);
  } else if (design.pommel === 'pm_crown_t5') {
    put(g, cyl(0.1, 0.07, 0.1, 20), brass, 0, py);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; put(g, new THREE.ConeGeometry(0.026, 0.09, 6), brass, Math.sin(a) * 0.085, py - 0.09, Math.cos(a) * 0.085).rotation.x = Math.PI; }
  } else {
    const metal = design.pommel === 'pm_lion_t3' ? brass : dark;
    put(g, cyl(0.12, 0.12, 0.09, 24), metal, 0, py, 0, Math.PI / 2);
    put(g, new THREE.SphereGeometry(design.pommel === 'pm_lion_t3' ? 0.07 : 0.05, 14, 10), metal === brass ? steel : brass, 0, py, 0.045);
  }
  g.scale.setScalar(scaleMult);
  return g;
}


/** A war engine in timber and iron. `arm` pivots on X as it winds back and throws. The machine faces +Z. */
export function buildWarEngine(kit: PropKit, kind: SiegeEngineKind): { root: THREE.Group; arm: THREE.Group } {
  const { oak, darkOak, steel, leather, stone } = kit.mats;
  const root = new THREE.Group();
  const frame = new THREE.Group();
  const arm = new THREE.Group();
  const beam = new THREE.Group();
  if (kind === 'ballista' || kind === 'fire_ballista') {
    [[-0.7, 0.5], [0.7, 0.5], [0, -0.9]].forEach(([x, z]) => put(frame, cyl(0.08, 0.1, 1.5, 6), darkOak, x * 0.6, 0.65, z * 0.6, z > 0 ? -0.3 : 0.45, 0, -x * 0.35));
    put(beam, box(0.26, 0.2, 2.6), oak, 0, 0, 0.1);
    put(beam, box(1.1, 0.42, 0.3), darkOak, 0, 0.12, 1);
    [-1, 1].forEach((s) => { put(beam, cyl(0.11, 0.11, 0.6, 8), steel, s * 0.46, 0.14, 1); put(beam, box(1.1, 0.09, 0.12), oak, s * 1.02, 0.14, 0.82, 0, s * 0.36); put(beam, box(0.02, 0.02, 1.7), leather, s * 0.78, 0.14, -0.12, 0, s * 1.08); });
    put(beam, cyl(0.03, 0.03, 1.9, 5), steel, 0, 0.18, 0.5, Math.PI / 2);
    arm.position.y = 1.4;
  } else {
    const big = kind === 'trebuchet';
    const k = big ? 1.7 : 1;
    [-1, 1].forEach((s) => {
      put(frame, box(0.24 * k, 0.26 * k, 3.4 * k), oak, s * 0.9 * k, 0.4 * k, 0);
      put(frame, box(0.18 * k, 2.5 * k, 0.2 * k), darkOak, s * 0.9 * k, 1.5 * k, 0.55 * k, -0.42);
      put(frame, box(0.18 * k, 2.5 * k, 0.2 * k), darkOak, s * 0.9 * k, 1.5 * k, -0.35 * k, 0.42);
      if (!big) [-1.2, 1.2].forEach((z) => put(frame, cyl(0.42, 0.42, 0.16, 12), darkOak, s * 1.1, 0.42, z, 0, 0, Math.PI / 2));
    });
    [-1.4, 1.4].forEach((z) => put(frame, box(2 * k, 0.2 * k, 0.2 * k), oak, 0, 0.4 * k, z * k));
    put(frame, cyl(0.1 * k, 0.1 * k, 2 * k, 8), steel, 0, 2.55 * k, 0.1 * k, 0, 0, Math.PI / 2);
    // The arm: throwing end to the rear (-Z) at rest, the weight or skein in front
    put(beam, box(0.18 * k, 0.18 * k, 3.6 * k), oak, 0, 0, -1 * k);
    put(beam, big ? box(1.2, 1.2, 1) : box(0.5, 0.3, 0.5), big ? stone : leather, 0, big ? -0.6 : 0, (big ? 0.95 : 0.6) * k);
    put(beam, new THREE.SphereGeometry(0.26 * k, 8, 6), stone, 0, 0.2 * k, -2.7 * k);
    arm.position.set(0, 2.55 * k, 0.1 * k);
  }
  mergeStatic(frame);
  mergeStatic(beam);
  arm.add(beam);
  root.add(frame, arm);
  return { root, arm };
}
