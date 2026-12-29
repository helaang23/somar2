import * as THREE from 'three';
import { worldUniforms } from './materials';

const vertexShader = /* glsl */ `
  attribute vec4 aData; // size, life 0..1, seed, heat
  attribute vec3 aTint;
  uniform float uScale;
  varying float vLife, vSeed, vHeat;
  varying vec3 vTint;
  #include <fog_pars_vertex>
  void main() {
    vLife = aData.y; vSeed = aData.z; vHeat = aData.w; vTint = aTint;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = aData.y > 0.0 ? min(aData.x * uScale / max(0.1, -mvPosition.z), 320.0) : 0.0;
    #include <fog_vertex>
  }
`;

const sparkFragment = /* glsl */ `
  varying float vLife, vSeed, vHeat;
  varying vec3 vTint;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float core = smoothstep(1.0, 0.0, d);
    // Above 1.0 on purpose: hot metal is what the bloom pass is for
    vec3 c = mix(vTint, vec3(1.0, 0.95, 0.82), core * core) * core * core * vHeat * min(1.0, vLife * 2.2);
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const dustFragment = /* glsl */ `
  uniform vec3 uSunTint;
  varying float vLife, vSeed, vHeat;
  varying vec3 vTint;
  #include <fog_pars_fragment>
  void main() {
    vec2 p = (gl_PointCoord - 0.5) * 2.0;
    float a = vSeed * 6.283;
    p = mat2(cos(a), -sin(a), sin(a), cos(a)) * p;
    float lump = 0.72 + 0.28 * sin(p.x * 4.0 + vSeed * 20.0) * cos(p.y * 5.0 + vSeed * 9.0);
    float d = smoothstep(1.0, 0.1, length(p) / lump);
    float shade = 0.72 + 0.28 * -p.y;
    gl_FragColor = vec4(vTint * uSunTint * shade, d * vHeat * smoothstep(0.0, 0.45, vLife) * smoothstep(1.0, 0.86, vLife));
    if (gl_FragColor.a < 0.004) discard;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

interface EmitOptions {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  size: number; grow: number; life: number; heat: number;
  gravity: number; drag: number; tint: THREE.Color;
}

/** Fixed-size particle ring. Emitting never allocates; the oldest particle is overwritten. */
class ParticlePool {
  public readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly n: number;
  private readonly pos: Float32Array;
  private readonly data: Float32Array;
  private readonly tint: Float32Array;
  private readonly vel: Float32Array;
  /** life left, total life, growth, gravity, drag */
  private readonly sim: Float32Array;
  private head = 0;
  private alive = 0;

  constructor(n: number, fragmentShader: string, additive: boolean) {
    this.n = n;
    this.pos = new Float32Array(n * 3);
    this.data = new Float32Array(n * 4);
    this.tint = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.sim = new Float32Array(n * 5);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aData', new THREE.BufferAttribute(this.data, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aTint', new THREE.BufferAttribute(this.tint, 3).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      fog: true,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uScale: { value: 600 }, uSunTint: worldUniforms.uSunTint },
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.points.renderOrder = additive ? 6 : 5;
  }

  public emit(o: EmitOptions): void {
    const i = this.head;
    this.head = (this.head + 1) % this.n;
    this.pos.set([o.x, o.y, o.z], i * 3);
    this.vel.set([o.vx, o.vy, o.vz], i * 3);
    this.data.set([o.size, 1, Math.random(), o.heat], i * 4);
    this.tint.set([o.tint.r, o.tint.g, o.tint.b], i * 3);
    this.sim.set([o.life, o.life, o.grow, o.gravity, o.drag], i * 5);
    this.alive = Math.max(this.alive, 1);
    this.points.visible = true;
  }

  public update(dt: number, viewportHeight: number, fov: number): void {
    if (this.alive === 0) return;
    this.points.material.uniforms.uScale.value = viewportHeight / (2 * Math.tan((fov * Math.PI) / 360));
    let alive = 0;
    for (let i = 0; i < this.n; i++) {
      const s = i * 5;
      if (this.sim[s] <= 0) continue;
      this.sim[s] -= dt;
      const v = i * 3;
      const k = Math.exp(-this.sim[s + 4] * dt);
      this.vel[v] *= k;
      this.vel[v + 1] = this.vel[v + 1] * k - this.sim[s + 3] * dt;
      this.vel[v + 2] *= k;
      this.pos[v] += this.vel[v] * dt;
      this.pos[v + 1] += this.vel[v + 1] * dt;
      this.pos[v + 2] += this.vel[v + 2] * dt;
      this.data[i * 4] += this.sim[s + 2] * dt;
      this.data[i * 4 + 1] = Math.max(0, this.sim[s] / this.sim[s + 1]);
      if (this.sim[s] > 0) alive++;
    }
    this.alive = alive;
    this.points.visible = alive > 0;
    const a = this.points.geometry.attributes;
    a.position.needsUpdate = true;
    a.aData.needsUpdate = true;
    a.aTint.needsUpdate = true;
  }

  public clear(): void {
    this.sim.fill(0);
    for (let i = 0; i < this.n; i++) this.data[i * 4 + 1] = 0;
    this.alive = 0;
    this.points.visible = false;
    this.points.geometry.attributes.aData.needsUpdate = true;
  }

  public dispose(): void {
    this.points.removeFromParent();
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}

/** Clean combat feedback: impact sparks, shield flashes and dust. Never blood. */
export class CombatParticles {
  private readonly hot = new ParticlePool(420, sparkFragment, true);
  private readonly dust = new ParticlePool(260, dustFragment, false);
  private readonly ember = new THREE.Color(1, 0.5, 0.16);
  private readonly flash = new THREE.Color(1, 0.82, 0.55);
  private readonly soil = new THREE.Color(0xa08a66);

  constructor(scene: THREE.Scene) {
    scene.add(this.hot.points, this.dust.points);
  }

  public setSoil(color: THREE.ColorRepresentation): void {
    this.soil.set(color);
  }

  public sparks(x: number, y: number, z: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.hot.emit({
        x, y, z,
        vx: (Math.random() - 0.5) * 6.5, vy: 1.2 + Math.random() * 3.6, vz: (Math.random() - 0.5) * 6.5,
        size: 0.022 + Math.random() * 0.03, grow: -0.04, life: 0.16 + Math.random() * 0.26, heat: 2.6 + Math.random() * 2.6,
        gravity: 9.5, drag: 1.2, tint: this.ember,
      });
    }
  }

  public shieldFlash(x: number, y: number, z: number): void {
    this.hot.emit({ x, y, z, vx: 0, vy: 0, vz: 0, size: 0.5, grow: 4.5, life: 0.13, heat: 2.6, gravity: 0, drag: 0, tint: this.flash });
    this.sparks(x, y, z, 6);
  }

  public puff(x: number, y: number, z: number, power: number, count = 1): void {
    for (let i = 0; i < count; i++) {
      this.dust.emit({
        x: x + (Math.random() - 0.5) * 0.4, y: y + 0.08, z: z + (Math.random() - 0.5) * 0.4,
        vx: (Math.random() - 0.5) * 1.3 * power, vy: 0.35 + Math.random() * 0.7 * power, vz: (Math.random() - 0.5) * 1.3 * power,
        size: 0.32 + 0.35 * power, grow: 0.85 * power + 0.3, life: 0.7 + Math.random() * 0.7, heat: 0.26 + 0.12 * power,
        gravity: 0.15, drag: 1.8, tint: this.soil,
      });
    }
  }

  public update(dt: number, viewportHeight: number, fov: number): void {
    this.hot.update(dt, viewportHeight, fov);
    this.dust.update(dt, viewportHeight, fov);
  }

  public clear(): void {
    this.hot.clear();
    this.dust.clear();
  }

  public dispose(): void {
    this.hot.dispose();
    this.dust.dispose();
  }
}

/** Sunlit motes in a box that wraps around the camera; animated entirely on the GPU. */
export function createDustMotes(count: number, box: number, color: THREE.ColorRepresentation, gain = 1): THREE.Points {
  const arr = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    arr.set([Math.random() * box, Math.random() * box * 0.45, Math.random() * box], i * 3);
    seed[i] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: worldUniforms.uTime, uWind: worldUniforms.uWind, uWindDir: worldUniforms.uWindDir,
      uSunView: worldUniforms.uSunView, uSunTint: worldUniforms.uSunTint,
      uColor: { value: new THREE.Color(color) }, uBox: { value: box }, uGain: { value: gain }, uScale: { value: 1 },
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      uniform float uTime, uWind, uBox, uScale;
      uniform vec2 uWindDir;
      uniform vec3 uSunView;
      varying float vA;
      void main() {
        vec3 b = vec3(uBox, uBox * 0.45, uBox);
        vec3 p = position;
        p.xz += uWindDir * uTime * (0.25 + aSeed * 0.5) * (0.3 + uWind);
        p.x += sin(uTime * 0.5 + aSeed * 40.0) * 0.6;
        p.y += sin(uTime * 0.33 + aSeed * 70.0) * 0.8;
        vec3 o = cameraPosition - vec3(0.5, 0.35, 0.5) * b;
        p = o + mod(p - o, b);
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = -mv.z;
        gl_PointSize = clamp(uScale * (0.02 + aSeed * 0.03) / max(d, 0.2), 1.0, 14.0);
        // Motes flare when they hang between the eye and the sun
        float s = pow(max(dot(normalize(mv.xyz), uSunView), 0.0), 4.0);
        vA = (0.1 + 0.9 * s) * smoothstep(0.5, 2.5, d) * smoothstep(uBox * 0.5, uBox * 0.25, d) * (0.55 + 0.45 * sin(uTime * (1.0 + aSeed) + aSeed * 50.0));
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor, uSunTint;
      uniform float uGain;
      varying float vA;
      void main() {
        float d = smoothstep(1.0, 0.0, length(gl_PointCoord - 0.5) * 2.0);
        gl_FragColor = vec4(uColor * uSunTint * d * vA * uGain, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 7;
  pts.name = 'dustMotes';
  return pts;
}
