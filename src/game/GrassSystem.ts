import * as THREE from 'three';
import { mulberry32 } from './noise';
import { KEEP_NORMAL, bindWorldUniforms, patchMaterial } from './materials';

export const MAX_BENDERS = 8;
const MAP_SIZE = 256;

export interface GrassField {
  /** Half extent of the area covered by the height map. */
  half: number;
  height: (x: number, z: number) => number;
  /** 0 = bare, 1 = full meadow. */
  density: (x: number, z: number) => number;
  base: THREE.ColorRepresentation;
  tip: THREE.ColorRepresentation;
  /** Blade height in metres. */
  blade: number;
}

/** Anything that treads grass down: the player and nearby horses. */
export interface GrassBender {
  id: number;
  x: number;
  z: number;
  radius: number;
}

interface BenderSlot {
  id: number;
  trail: THREE.Vector2;
  strength: number;
  seen: boolean;
}

/**
 * Interactive meadow. One shared set of blade instances is drawn as InstancedMesh tiles around
 * the camera. Tiles are placed by moving meshes; height and density come from a baked texture in
 * the vertex shader, so walking costs no per-blade CPU work.
 */
export class GrassSystem {
  public readonly group = new THREE.Group();
  private readonly material: THREE.MeshLambertMaterial;
  private readonly geometry: THREE.BufferGeometry;
  private readonly map: THREE.DataTexture;
  private readonly matrices: THREE.InstancedBufferAttribute;
  private readonly tiles: THREE.InstancedMesh[] = [];
  private readonly slots: BenderSlot[] = [];
  private readonly field: GrassField;
  private readonly radius: number;
  private readonly rings: number[] = [];
  private centreX = Number.NaN;
  private centreZ = Number.NaN;
  private readonly uniforms = {
    tGround: { value: null as THREE.Texture | null },
    uHalf: { value: 1 },
    uRadius: { value: 20 },
    uBlade: { value: 0.5 },
    uEye: { value: new THREE.Vector2() },
    uRoot: { value: new THREE.Color() },
    uTip: { value: new THREE.Color() },
    // xy = current position, zw = where the pressure still lingers
    uBenders: { value: Array.from({ length: MAX_BENDERS }, () => new THREE.Vector4()) },
    uBendPower: { value: Array.from({ length: MAX_BENDERS }, () => new THREE.Vector2(0.001, 0)) },
  };

  /** `span` is the side of one tile in metres: bigger tiles mean fewer draw calls. */
  constructor(field: GrassField, blades: number, radius: number, private readonly span = 7) {
    const TILE = span;
    this.field = field;
    this.radius = radius;
    this.group.name = 'grass';
    this.map = this.bakeGround(field);
    const u = this.uniforms;
    u.tGround.value = this.map;
    u.uHalf.value = field.half;
    u.uRadius.value = radius;
    u.uBlade.value = field.blade;
    // Roots meet the ground in its own light, not as black stubble
    u.uRoot.value.set(field.base).lerp(u.uTip.value.set(field.tip), 0.42);
    u.uTip.value.set(field.tip);

    // Spread the blade budget over the tiles, denser near the camera
    const reach = Math.ceil(radius / TILE);
    const offsets: { x: number; z: number; w: number }[] = [];
    for (let z = -reach; z <= reach; z++) {
      for (let x = -reach; x <= reach; x++) {
        const d = Math.hypot(x, z) * TILE;
        if (d > radius + TILE * 0.4) continue;
        offsets.push({ x, z, w: 1 / (1 + Math.pow(d / (radius * 0.42), 2)) });
      }
    }
    const totalW = offsets.reduce((s, o) => s + o.w, 0);
    const maxPerTile = Math.max(1, Math.ceil((blades * Math.max(...offsets.map((o) => o.w))) / totalW));

    this.geometry = this.buildBlade();
    const rng = mulberry32(977);
    const arr = new Float32Array(maxPerTile * 16);
    const rand = new Float32Array(maxPerTile * 4);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    let cx = 0;
    let cz = 0;
    for (let i = 0; i < maxPerTile; i++) {
      // Blades grow in loose tufts; because instances are shuffled, any prefix is an even LOD
      if (i % 3 === 0) {
        cx = (rng() - 0.5) * TILE;
        cz = (rng() - 0.5) * TILE;
      }
      p.set(cx + (rng() - 0.5) * 0.5, 0, cz + (rng() - 0.5) * 0.5);
      q.setFromAxisAngle(up, rng() * Math.PI * 2);
      const hgt = 0.62 + rng() * 0.75;
      s.set(0.75 + rng() * 0.6, hgt, 1);
      m.compose(p, q, s).toArray(arr, i * 16);
      rand.set([rng(), rng(), rng(), rng()], i * 4);
    }
    this.matrices = new THREE.InstancedBufferAttribute(arr, 16);
    this.geometry.setAttribute('aRand', new THREE.InstancedBufferAttribute(rand, 4));

    this.material = this.buildMaterial();
    offsets.forEach((o) => {
      const n = Math.max(1, Math.round((blades * o.w) / totalW));
      const tile = new THREE.InstancedMesh(this.geometry, this.material, 1);
      tile.instanceMatrix = this.matrices;
      tile.count = Math.min(n, maxPerTile);
      tile.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.3, 0), TILE * 0.78 + 1);
      tile.receiveShadow = true;
      tile.castShadow = false;
      tile.userData.offset = o;
      tile.name = 'grassTile';
      this.tiles.push(tile);
      this.rings.push(o.w);
      this.group.add(tile);
    });
    for (let i = 0; i < MAX_BENDERS; i++) this.slots.push({ id: -1, trail: new THREE.Vector2(), strength: 0, seen: false });
  }

  /** Blades currently allocated around the camera, for the debug read-out. */
  public get bladeCount(): number {
    return this.tiles.reduce((s, t) => s + t.count, 0);
  }

  private bakeGround(f: GrassField): THREE.DataTexture {
    const data = new Uint16Array(MAP_SIZE * MAP_SIZE * 4);
    const half = THREE.DataUtils.toHalfFloat;
    for (let j = 0; j < MAP_SIZE; j++) {
      const z = ((j + 0.5) / MAP_SIZE) * 2 * f.half - f.half;
      for (let i = 0; i < MAP_SIZE; i++) {
        const x = ((i + 0.5) / MAP_SIZE) * 2 * f.half - f.half;
        const o = (j * MAP_SIZE + i) * 4;
        data[o] = half(f.height(x, z));
        data[o + 1] = half(f.density(x, z));
        data[o + 3] = half(1);
      }
    }
    const tex = new THREE.DataTexture(data, MAP_SIZE, MAP_SIZE, THREE.RGBAFormat, THREE.HalfFloatType);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }

  /** Four height segments narrowing to a single tip vertex. */
  private buildBlade(): THREE.BufferGeometry {
    const segs = 4;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i < segs; i++) {
      const t = i / segs;
      const w = 0.5 * Math.pow(1 - t, 0.7);
      pos.push(-w, t, 0, w, t, 0);
      uv.push(0, t, 1, t);
    }
    pos.push(0, 1, 0);
    uv.push(0.5, 1);
    for (let i = 0; i < segs - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const l = (segs - 1) * 2;
    idx.push(l, l + 1, l + 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length / 3).fill([0, 1, 0]).flat(), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  }

  private buildMaterial(): THREE.MeshLambertMaterial {
    const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    return patchMaterial(mat, 'grass', (shader) => {
      bindWorldUniforms(shader);
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          /* glsl */ `#include <common>
          #define MAX_BENDERS ${MAX_BENDERS}
          attribute vec4 aRand;
          uniform sampler2D tGround;
          uniform float uHalf, uRadius, uBlade, uTime, uWind;
          uniform vec2 uEye, uWindDir;
          uniform vec4 uBenders[MAX_BENDERS];
          uniform vec2 uBendPower[MAX_BENDERS];
          varying float vTip;
          varying vec2 vHue;`
        )
        .replace(
          '#include <beginnormal_vertex>',
          /* glsl */ `
          vec3 gRoot = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          vec4 ground = texture2D(tGround, gRoot.xz / (2.0 * uHalf) + 0.5);
          gRoot.y = ground.r;
          float far = distance(gRoot.xz, uEye);
          float inField = step(max(abs(gRoot.x), abs(gRoot.z)), uHalf - 0.5);
          float keep = inField * step(aRand.w, ground.g) * (1.0 - smoothstep(uRadius * 0.62, uRadius, far));
          vec3 gSide = normalize((modelMatrix * instanceMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
          vec3 gFace = vec3(-gSide.z, 0.0, gSide.x);
          float y = position.y, y2 = uv.y * uv.y;
          float bladeH = uBlade * length(instanceMatrix[1].xyz) * mix(0.55, 1.0, ground.g) * keep;
          float bladeW = 0.038 * length(instanceMatrix[0].xyz) * (1.0 + far * 0.055) * step(0.001, keep);

          // Two octaves: broad gusts rolling across the meadow, plus fast flutter of each blade
          float along = dot(gRoot.xz, uWindDir);
          float gust = 0.5 + 0.5 * sin(along * 0.16 - uTime * 1.25 + 1.4 * sin(dot(gRoot.xz, vec2(-uWindDir.y, uWindDir.x)) * 0.07 + uTime * 0.23));
          float flutter = sin(uTime * (5.2 + aRand.x * 2.4) + aRand.y * 6.283 + along * 1.9);
          vec2 lean = uWindDir * (0.1 + gust * gust * 0.62 + flutter * 0.085) * uWind;
          lean += gFace.xz * (0.16 + aRand.z * 0.34);

          // Hooves and boots push blades outward along the segment from where they were to where they are
          float crush = 0.0;
          for (int i = 0; i < MAX_BENDERS; i++) {
            vec2 a = uBenders[i].zw, b = uBenders[i].xy, ab = b - a;
            float t = clamp(dot(gRoot.xz - a, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
            vec2 away = gRoot.xz - (a + ab * t);
            float d = length(away);
            float r = uBendPower[i].x;
            float f = (1.0 - smoothstep(r * 0.25, r, d)) * uBendPower[i].y * mix(0.25, 1.0, t);
            lean += away / max(d, 0.05) * f * 1.35;
            crush = max(crush, f);
          }
          float bend = min(length(lean), 1.6);
          lean = bend > 0.0 ? normalize(lean + 1e-5) * bend : lean;
          // Roots stay locked; a deeply bent blade loses height so its length holds
          float drop = 1.0 - 0.3 * min(bend * bend, 1.0) * uv.y - 0.55 * crush * uv.y;
          vec3 gWorld = gRoot + gSide * position.x * bladeW + vec3(lean.x * y2, y * drop, lean.y * y2) * bladeH;
          vec3 faceN = normalize(vec3(gFace.x, 0.0, gFace.z) - vec3(0.0, dot(gFace.xz, lean) * uv.y, 0.0) + gSide * position.x * 1.3);
          faceN *= sign(dot(faceN, cameraPosition - gRoot) + 1e-4);
          vec3 worldN = normalize(mix(faceN, vec3(0.0, 1.0, 0.0), 0.72));
          vec3 objectNormal = worldN;
          vTip = uv.y;
          vHue = vec2(aRand.x, texture2D(tGround, gRoot.xz / (2.0 * uHalf) + 0.5).g);
          `
        )
        .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = (viewMatrix * vec4(worldN, 0.0)).xyz;')
        .replace('#include <begin_vertex>', 'vec3 transformed = gWorld;')
        .replace('#include <project_vertex>', 'vec4 mvPosition = viewMatrix * vec4(gWorld, 1.0);\ngl_Position = projectionMatrix * mvPosition;')
        .replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4(gWorld, 1.0);');
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          /* glsl */ `#include <common>
          uniform vec3 uRoot, uTip, uSunView, uSunTint;
          varying float vTip;
          varying vec2 vHue;`
        )
        .replace(
          '#include <map_fragment>',
          /* glsl */ `
          vec3 blade = mix(uRoot, uTip, smoothstep(0.05, 0.95, vTip));
          blade *= mix(vec3(0.82, 0.92, 0.8), vec3(1.2, 1.08, 0.86), vHue.x);
          blade = mix(blade * vec3(1.25, 1.08, 0.72), blade, vHue.y);
          // Little light reaches the roots
          float occ = mix(0.3, 1.0, smoothstep(0.0, 0.55, vTip));
          diffuseColor.rgb = blade * occ;`
        )
        .replace('#include <normal_fragment_begin>', KEEP_NORMAL)
        .replace(
          '#include <opaque_fragment>',
          /* glsl */ `
          {
            vec3 toEye = normalize(vViewPosition);
            float back = pow(saturate(dot(-toEye, uSunView)), 3.0);
            float lit = saturate(dot(reflectedLight.directDiffuse, vec3(0.5)) * 5.0);
            // Subsurface glow through thin tips when looking towards the sun
            outgoingLight += uTip * vec3(1.25, 1.1, 0.5) * uSunTint * back * vTip * lit * 0.55;
          }
          #include <opaque_fragment>`
        );
    });
  }

  public update(dt: number, camera: THREE.Camera, focus: THREE.Vector3, benders: readonly GrassBender[]): void {
    const TILE = this.span;
    // Bias the patch ahead of the lens: blades behind the camera are wasted
    const e = camera.matrixWorld.elements;
    const fx = -e[8];
    const fz = -e[10];
    const fl = Math.max(0.2, Math.hypot(fx, fz));
    const ex = focus.x + (fx / fl) * this.radius * 0.42;
    const ez = focus.z + (fz / fl) * this.radius * 0.42;
    this.uniforms.uEye.value.set(ex, ez);
    const tx = Math.round(ex / TILE);
    const tz = Math.round(ez / TILE);
    if (tx !== this.centreX || tz !== this.centreZ) {
      this.centreX = tx;
      this.centreZ = tz;
      this.tiles.forEach((t) => {
        const o = t.userData.offset as { x: number; z: number };
        const gx = tx + o.x;
        const gz = tz + o.z;
        const x = gx * TILE;
        const z = gz * TILE;
        t.position.set(x, this.field.height(x, z), z);
        // Quarter turns break up the repeat; keyed to the cell, so tiles never pop
        t.rotation.y = (((gx * 73856093) ^ (gz * 19349663)) & 3) * (Math.PI / 2);
        t.visible = Math.max(Math.abs(x), Math.abs(z)) < this.field.half + TILE;
        t.updateMatrixWorld();
      });
    }
    this.updateBenders(dt, benders);
  }

  private updateBenders(dt: number, benders: readonly GrassBender[]): void {
    this.slots.forEach((s) => { s.seen = false; });
    for (let i = 0; i < benders.length && i < MAX_BENDERS; i++) {
      const b = benders[i];
      let slot = this.slots.find((s) => s.id === b.id);
      if (!slot) {
        // Reuse the weakest slot, letting an old trail finish springing back first
        slot = this.slots.reduce((a, s) => (!s.seen && (a.seen || s.strength < a.strength) ? s : a), this.slots[0]);
        if (slot.seen) continue;
        slot.id = b.id;
        slot.strength = 0;
        slot.trail.set(b.x, b.z);
      }
      slot.seen = true;
      slot.strength = THREE.MathUtils.damp(slot.strength, 1, 10, dt);
      slot.trail.x = THREE.MathUtils.damp(slot.trail.x, b.x, 2.6, dt);
      slot.trail.y = THREE.MathUtils.damp(slot.trail.y, b.z, 2.6, dt);
      const k = this.slots.indexOf(slot);
      this.uniforms.uBenders.value[k].set(b.x, b.z, slot.trail.x, slot.trail.y);
      this.uniforms.uBendPower.value[k].set(b.radius, slot.strength);
    }
    this.slots.forEach((s, k) => {
      if (s.seen) return;
      s.strength = THREE.MathUtils.damp(s.strength, 0, 2.4, dt);
      if (s.strength < 0.01) s.id = -1;
      this.uniforms.uBendPower.value[k].y = s.strength;
    });
  }

  public dispose(): void {
    this.group.removeFromParent();
    this.tiles.forEach((t) => t.dispose());
    this.tiles.length = 0;
    this.geometry.dispose();
    this.material.dispose();
    this.map.dispose();
  }
}
