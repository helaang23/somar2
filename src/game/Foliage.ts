import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm, mulberry32 } from './noise';
import { bindWorldUniforms, KEEP_NORMAL, lean, matte, patchMaterial, TRANSLUCENCY } from './materials';
import type { ProceduralTextureSet } from './textures';

export type TreeKind = 'pine' | 'oak';

/** A prop placed by the scatter: position, uniform scale, yaw. */
export interface Placement {
  x: number;
  y: number;
  z: number;
  s: number;
  r: number;
}

function canvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return [c, c.getContext('2d')!];
}

/** Alpha-cut leaf spray (oak, bush) or needle bough (pine), painted once per engine. */
function paintLeaves(kind: TreeKind): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = canvas(size);
  const rng = mulberry32(kind === 'pine' ? 5 : 11);
  if (kind === 'pine') {
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#5d4a34';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(size / 2, size - 6);
    ctx.lineTo(size / 2, 18);
    ctx.stroke();
    for (let b = 0; b < 26; b++) {
      const y = size - 14 - b * 8.8;
      const span = 26 + 88 * Math.sin((b / 26) * Math.PI * 0.78 + 0.5);
      for (const side of [-1, 1]) {
        const tipX = size / 2 + side * span;
        const tipY = y - span * 0.34;
        for (let n = 0; n < 15; n++) {
          const t = n / 15;
          const bx = size / 2 + (tipX - size / 2) * t;
          const by = y + (tipY - y) * t;
          const l = 13 + rng() * 9;
          const g = 105 + rng() * 90;
          ctx.strokeStyle = `rgb(${g * 0.72},${g},${g * 0.6})`;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + side * l * 0.7, by - l);
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + side * l, by + l * 0.55);
          ctx.stroke();
        }
      }
    }
  } else {
    for (let i = 0; i < 190; i++) {
      const a = rng() * Math.PI * 2;
      const d = Math.sqrt(rng()) * size * 0.41;
      const x = size / 2 + Math.cos(a) * d;
      const y = size / 2 + Math.sin(a) * d;
      const g = 120 + rng() * 100;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rng() * Math.PI * 2);
      ctx.fillStyle = `rgb(${g * 0.86},${g},${g * 0.55})`;
      ctx.beginPath();
      ctx.moveTo(0, -15);
      ctx.quadraticCurveTo(10, -4, 0, 15);
      ctx.quadraticCurveTo(-10, -4, 0, -15);
      ctx.fill();
      ctx.strokeStyle = 'rgba(40,46,20,0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(0, 12);
      ctx.stroke();
      ctx.restore();
    }
  }
  // Bleed colour under the transparent texels so mipmaps do not grow dark fringes
  const img = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    if (img.data[i + 3] < 8) {
      img.data[i] = kind === 'pine' ? 92 : 128;
      img.data[i + 1] = kind === 'pine' ? 126 : 150;
      img.data[i + 2] = kind === 'pine' ? 76 : 82;
      img.data[i + 3] = 1;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** One leaf card, with normals radiating from the crown centre for soft volumetric shading. */
function leafCard(centre: THREE.Vector3, size: number, euler: THREE.Euler, crown: THREE.Vector3): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(size, size);
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(euler).setPosition(centre));
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).sub(crown);
    v.y += size * 0.35;
    v.normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

function buildCrown(kind: TreeKind): THREE.BufferGeometry {
  const rng = mulberry32(kind === 'pine' ? 301 : 302);
  const parts: THREE.BufferGeometry[] = [];
  if (kind === 'pine') {
    const tiers = 8;
    for (let t = 0; t < tiers; t++) {
      const f = t / (tiers - 1);
      const y = 1.3 + f * 4.5;
      const r = 1.75 * Math.pow(1 - f, 0.8) + 0.2;
      const n = t > 5 ? 4 : 7;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + t * 0.7 + rng() * 0.35;
        const g = new THREE.PlaneGeometry(r * 1.15, r * 1.3);
        // Lay the bough outwards from the trunk and let its tip droop
        g.translate(0, r * 0.62, 0);
        g.rotateX(Math.PI / 2 + 0.38 + rng() * 0.18);
        g.rotateY(a);
        g.translate(0, y, 0);
        const p = g.attributes.position;
        const nn = g.attributes.normal;
        const v = new THREE.Vector3();
        for (let i = 0; i < p.count; i++) {
          v.set(p.getX(i), (p.getY(i) - y) * 0.6 + 0.55, p.getZ(i)).normalize();
          nn.setXYZ(i, v.x, v.y, v.z);
        }
        parts.push(g);
      }
    }
  } else {
    const crown = new THREE.Vector3(0, 3.7, 0);
    const blobs: [number, number, number, number][] = [[0, 4.3, 0, 1.35], [1.15, 3.7, 0.3, 1.05], [-1.0, 3.6, 0.55, 1.05], [0.2, 3.5, -1.15, 1.05], [-0.2, 3.3, 1.15, 0.95]];
    blobs.forEach(([bx, by, bz, br]) => {
      for (let i = 0; i < 12; i++) {
        const u = rng() * 2 - 1;
        const a = rng() * Math.PI * 2;
        const h = Math.sqrt(1 - u * u);
        const c = new THREE.Vector3(bx + Math.cos(a) * h * br * 0.82, by + u * br * 0.7, bz + Math.sin(a) * h * br * 0.82);
        parts.push(leafCard(c, 1.45 + rng() * 0.5, new THREE.Euler(rng() * 3, rng() * 6, rng() * 3), crown));
      }
    });
  }
  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return g;
}

function buildTrunk(kind: TreeKind): THREE.BufferGeometry {
  if (kind === 'pine') {
    const g = new THREE.CylinderGeometry(0.05, 0.2, 5.6, 7, 3);
    g.translate(0, 2.7, 0);
    return g;
  }
  const parts: THREE.BufferGeometry[] = [];
  const trunk = new THREE.CylinderGeometry(0.17, 0.32, 3, 8, 3);
  trunk.translate(0, 1.4, 0);
  parts.push(trunk);
  ([[0.75, 0.3, 0.55], [-0.7, 2.4, 0.6], [0.65, 4.4, 0.5]] as const).forEach(([tilt, yaw, len]) => {
    const b = new THREE.CylinderGeometry(0.05, 0.12, 1.7, 5);
    b.translate(0, 0.8 * len + 0.3, 0);
    b.rotateZ(tilt);
    b.rotateY(yaw);
    b.translate(0, 2.4, 0);
    parts.push(b);
  });
  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return g;
}

function buildRock(seed: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 3);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = fbm(v.x * 1.3 + 9 + seed, v.y * 1.3 + v.z * 1.7 + 9, 4, seed);
    // Quantising the radius shears flat fracture planes into the boulder
    const r = 0.62 + Math.round(n * 5) * 0.11 + n * 0.16;
    v.multiplyScalar(r);
    v.y *= 0.68;
    p.setXYZ(i, v.x, v.y, v.z);
    uv.setXY(i, v.x * 0.45 + v.z * 0.3, v.y * 0.6 + v.z * 0.2);
  }
  g.computeVertexNormals();
  return g;
}

function createLeafMaterial(map: THREE.Texture, sway: number, height: number): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.88, metalness: 0 });
  return patchMaterial(matte(mat), `leaf-${sway}-${height}`, (shader) => {
    bindWorldUniforms(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime, uWind;\nuniform vec2 uWindDir;')
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        #ifdef USE_INSTANCING
        {
          vec3 o = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          float hgt = clamp(position.y / ${height.toFixed(2)}, 0.0, 1.0);
          float ph = dot(o.xz, uWindDir) * 0.16 - uTime * 1.25;
          float trunkSway = (0.35 + 0.65 * sin(ph)) * hgt * hgt * ${sway.toFixed(3)} * uWind;
          float rustle = sin(uTime * 4.1 + position.x * 5.0 + position.z * 4.0 + o.x) * 0.035 * uWind * hgt;
          vec2 local = (transpose(mat3(instanceMatrix)) * vec3(uWindDir.x, 0.0, uWindDir.y)).xz;
          transformed.xz += normalize(local) * trunkSway + rustle;
          transformed.y += rustle * 0.7;
        }
        #endif`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uSunView, uSunTint;\n#define TRANSLUCENT_GAIN 0.8')
      .replace('#include <normal_fragment_begin>', KEEP_NORMAL)
      .replace('#include <opaque_fragment>', TRANSLUCENCY);
  });
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _c = new THREE.Color();

function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, items: readonly Placement[], opts: { cast?: boolean; tint?: (i: number, out: THREE.Color) => void; sink?: number } = {}): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  items.forEach((it, i) => {
    _p.set(it.x, it.y - (opts.sink ?? 0) * it.s, it.z);
    _q.setFromAxisAngle(_up, it.r);
    _s.setScalar(it.s);
    mesh.setMatrixAt(i, _m.compose(_p, _q, _s));
    if (opts.tint) {
      opts.tint(i, _c);
      mesh.setColorAt(i, _c);
    }
  });
  mesh.castShadow = opts.cast ?? true;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

/** Splits placements into world cells so off-screen groves are frustum culled as a unit. */
function cells(items: readonly Placement[], span: number): Placement[][] {
  // Every cell is a draw call or two; phones would rather push a few more trees than ask more often
  const size = lean.on ? span * 2.2 : span;
  const map = new Map<string, Placement[]>();
  items.forEach((it) => {
    const k = `${Math.floor(it.x / size)}|${Math.floor(it.z / size)}`;
    const list = map.get(k);
    if (list) list.push(it);
    else map.set(k, [it]);
  });
  return [...map.values()];
}

/** Seeded jittered-grid scatter with a noise mask, so groves clump like real woodland. */
export function scatter(
  opts: { half: number; count: number; seed: number; clump?: number; minScale: number; maxScale: number },
  sampleY: (x: number, z: number) => number | null
): Placement[] {
  const rng = mulberry32(opts.seed);
  const out: Placement[] = [];
  for (let i = 0; i < opts.count * 8 && out.length < opts.count; i++) {
    const x = (rng() - 0.5) * 2 * opts.half;
    const z = (rng() - 0.5) * 2 * opts.half;
    if (opts.clump && fbm(x * opts.clump + 50, z * opts.clump + 50, 3, opts.seed) < 0.34 + rng() * 0.26) continue;
    const y = sampleY(x, z);
    if (y === null) continue;
    out.push({ x, y, z, s: opts.minScale + rng() * (opts.maxScale - opts.minScale), r: rng() * Math.PI * 2 });
  }
  return out;
}

/** Shared foliage assets plus factories for the instanced props built from them. */
export class FoliageLibrary {
  private readonly leaves: Record<TreeKind, THREE.CanvasTexture>;
  private readonly tex: ProceduralTextureSet;
  /** Optional replacement for the procedural pine, loaded from tree_pine.glb. */
  public pineOverride: { geometry: THREE.BufferGeometry; material: THREE.Material }[] | null = null;

  constructor(tex: ProceduralTextureSet) {
    this.tex = tex;
    this.leaves = { pine: paintLeaves('pine'), oak: paintLeaves('oak') };
  }

  public addTrees(parent: THREE.Object3D, kind: TreeKind, items: Placement[], opts: { snow?: boolean; cell?: number } = {}): void {
    if (items.length === 0) return;
    const rng = mulberry32(items.length * 31 + (kind === 'pine' ? 1 : 2));
    const cell = opts.cell ?? 46;
    if (kind === 'pine' && this.pineOverride) {
      // The GLB is owned by the asset cache; clones keep scene disposal from touching it
      const parts = this.pineOverride.map((p) => ({ g: p.geometry.clone(), m: p.material.clone() }));
      cells(items, cell).forEach((c) => parts.forEach((p) => parent.add(instanced(p.g, p.m, c))));
      return;
    }
    const trunkGeo = buildTrunk(kind);
    const crownGeo = buildCrown(kind);
    const trunkMat = matte(new THREE.MeshStandardMaterial({ map: this.tex.oakMap, normalMap: lean.on ? null : this.tex.oakNormal, roughness: 0.95, metalness: 0, color: kind === 'pine' ? 0x9a7c62 : 0x8c7a66 }));
    const leafMat = createLeafMaterial(this.leaves[kind], kind === 'pine' ? 0.32 : 0.4, 6);
    const base = opts.snow ? 0xaebcc0 : kind === 'pine' ? 0x54693e : 0x7f8a48;
    cells(items, cell).forEach((c) => {
      parent.add(instanced(trunkGeo, trunkMat, c, { sink: 0.12 }));
      parent.add(
        instanced(crownGeo, leafMat, c, {
          sink: 0.12,
          tint: (_i, out) => out.setHex(base).offsetHSL((rng() - 0.5) * 0.05, (rng() - 0.5) * 0.08, (rng() - 0.5) * 0.09),
        })
      );
    });
  }

  /** Low scrub reusing the oak leaf spray. */
  public addBushes(parent: THREE.Object3D, items: Placement[], color: THREE.ColorRepresentation): void {
    if (items.length === 0) return;
    const rng = mulberry32(items.length * 7 + 3);
    const parts: THREE.BufferGeometry[] = [];
    const crown = new THREE.Vector3(0, 0, 0);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      parts.push(leafCard(new THREE.Vector3(Math.cos(a) * 0.32, 0.34 + rng() * 0.2, Math.sin(a) * 0.32), 0.9 + rng() * 0.3, new THREE.Euler((rng() - 0.5) * 0.9, rng() * 6, (rng() - 0.5) * 0.6), crown));
    }
    const geo = mergeGeometries(parts)!;
    parts.forEach((p) => p.dispose());
    const mat = createLeafMaterial(this.leaves.oak, 0.1, 1);
    cells(items, 46).forEach((c) =>
      parent.add(instanced(geo, mat, c, { sink: 0.1, tint: (_i, out) => out.set(color).offsetHSL((rng() - 0.5) * 0.05, 0, (rng() - 0.5) * 0.1) }))
    );
  }

  public addRocks(parent: THREE.Object3D, items: Placement[], color: THREE.ColorRepresentation): void {
    if (items.length === 0) return;
    const mat = matte(new THREE.MeshStandardMaterial({ map: this.tex.leatherRough, normalMap: this.tex.leatherNormal, normalScale: new THREE.Vector2(1.6, 1.6), roughness: 0.93, metalness: 0 }));
    for (let v = 0; v < 3; v++) {
      const mine = items.filter((_, i) => i % 3 === v);
      if (mine.length === 0) continue;
      const rng = mulberry32(v * 77 + 5);
      parent.add(instanced(buildRock(v * 13 + 4), mat, mine, { sink: 0.22, tint: (_i, out) => out.set(color).offsetHSL(0, 0, (rng() - 0.5) * 0.1) }));
    }
  }

  /** Standing spectators for the arena stands: one draw call, idle bobbing in the shader. */
  public addCrowd(parent: THREE.Object3D, items: Placement[]): void {
    // A long tunic that reaches the step, so nobody hovers above the seating
    const body = new THREE.LatheGeometry([[0.27, -0.12], [0.22, 0.5], [0.25, 0.92], [0.17, 1.1], [0.06, 1.19]].map(([r, y]) => new THREE.Vector2(r, y)), 8);
    body.scale(1, 1, 0.78);
    const head = new THREE.SphereGeometry(0.125, 8, 6);
    head.translate(0, 1.3, 0);
    const skin = new Float32Array(body.attributes.position.count).fill(0);
    const skinH = new Float32Array(head.attributes.position.count).fill(1);
    body.setAttribute('aSkin', new THREE.BufferAttribute(skin, 1));
    head.setAttribute('aSkin', new THREE.BufferAttribute(skinH, 1));
    const geo = mergeGeometries([body, head])!;
    body.dispose();
    head.dispose();
    const mat = patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 }), 'crowd', (shader) => {
      bindWorldUniforms(shader);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aSkin;\nvarying float vSkin;\nuniform float uTime;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vSkin = aSkin;
          #ifdef USE_INSTANCING
            float cp = instanceMatrix[3].x * 3.1 + instanceMatrix[3].z * 5.7;
            transformed.y += max(0.0, sin(uTime * (2.2 + fract(cp) * 2.0) + cp)) * 0.09;
            transformed.x += sin(uTime * 1.1 + cp) * 0.03 * position.y;
          #endif`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vSkin;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.56, 0.36, 0.24), vSkin);');
    });
    const rng = mulberry32(91);
    const cloths = [0x6e3a30, 0x3a4a5e, 0x7a6a44, 0x55603a, 0x8a7a62, 0x4a3a34, 0x9a8a6a];
    parent.add(instanced(geo, mat, items, { cast: false, tint: (_i, out) => out.setHex(cloths[Math.floor(rng() * cloths.length)]) }));
  }

  public dispose(): void {
    this.leaves.pine.dispose();
    this.leaves.oak.dispose();
  }
}

/** Instances one geometry at many transforms (merlons, posts, stakes). */
export function instanceAt(geo: THREE.BufferGeometry, mat: THREE.Material, items: readonly Placement[]): THREE.InstancedMesh {
  return instanced(geo, mat, items);
}

const _nrm = new THREE.Vector3();

/**
 * Collapses a static prop built from many small meshes into one mesh per material.
 * Children named in `keep` (animated flags, boats, gates) stay separate. Materials carrying
 * `userData.worldUV` are box-projected, so masonry keeps its scale on every wall size.
 */
export function mergeStatic(group: THREE.Group, keep: (name: string) => boolean = () => false): THREE.Group {
  group.updateMatrixWorld(true);
  const inv = group.matrixWorld.clone().invert();
  const buckets = new Map<THREE.Material, { geos: THREE.BufferGeometry[]; cast: boolean }>();
  const consumed: THREE.Mesh[] = [];
  const visit = (o: THREE.Object3D): void => {
    if (o !== group && keep(o.name)) return;
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && !(mesh as unknown as THREE.InstancedMesh).isInstancedMesh && !Array.isArray(mesh.material)) {
      const tinted = mesh.material.vertexColors;
      const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      Object.keys(src.attributes).forEach((a) => {
        if (a !== 'position' && a !== 'normal' && a !== 'uv' && !(a === 'color' && tinted)) src.deleteAttribute(a);
      });
      if (tinted && !src.attributes.color) src.setAttribute('color', new THREE.BufferAttribute(new Float32Array(src.attributes.position.count * 3).fill(1), 3));
      src.applyMatrix4(_m.multiplyMatrices(inv, mesh.matrixWorld));
      const density = mesh.material.userData.worldUV as number | undefined;
      if (density) projectUV(src, density / Math.max(0.001, (mesh.material as THREE.MeshStandardMaterial).map?.repeat.x ?? 1));
      const b = buckets.get(mesh.material) ?? { geos: [], cast: false };
      b.geos.push(src);
      b.cast = b.cast || mesh.castShadow;
      buckets.set(mesh.material, b);
      consumed.push(mesh);
    }
    [...o.children].forEach(visit);
  };
  visit(group);
  consumed.forEach((m) => {
    m.geometry.dispose();
    m.removeFromParent();
  });
  buckets.forEach(({ geos, cast }, mat) => {
    const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos)!;
    if (geos.length > 1) geos.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    group.add(mesh);
  });
  return group;
}

/** Box projection. The density is per metre of the final texture repeat. */
function projectUV(g: THREE.BufferGeometry, density: number): void {
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 3) {
    // Decide the axis per triangle so no face is smeared across two projections
    _nrm.set(0, 0, 0);
    for (let k = 0; k < 3; k++) _nrm.add(_s.fromBufferAttribute(n, i + k));
    const ax = Math.abs(_nrm.x);
    const ay = Math.abs(_nrm.y);
    const az = Math.abs(_nrm.z);
    for (let k = 0; k < 3; k++) {
      const j = i + k;
      const x = p.getX(j);
      const y = p.getY(j);
      const z = p.getZ(j);
      if (ay > ax && ay > az && ay > 1.8) uv.set([x * density, z * density], j * 2);
      else if (ax > az) uv.set([z * density, y * density], j * 2);
      else uv.set([x * density, y * density], j * 2);
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
