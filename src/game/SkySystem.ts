import * as THREE from 'three';
import type { TimeMood } from '../data/types';

export interface SkyPalette {
  zenith: number;
  mid: number;
  horizon: number;
  ground: number;
  /** Sun (or moon) disc colour. */
  disc: number;
  /** HDR strength of the disc core; above 1 feeds the bloom pass. */
  discPower: number;
  /** Forward (Mie) scattering glow around the disc. */
  mie: number;
  cloud: number;
  stars: number;
}

const skyVertex = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0);
    gl_Position = p.xyww;
  }
`;

const skyFragment = /* glsl */ `
  uniform vec3 uZenith, uMid, uHorizon, uGround, uDisc, uSunDir;
  uniform sampler2D tScatter;
  uniform float uScatter;
  uniform float uDiscPower, uMie, uCloud, uStars, uTime, uClampMax;
  varying vec3 vDir;

  float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
  }
  float fbmSky(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < OCTAVES; i++) { s += vn(p) * a; p = p * 2.03 + 17.1; a *= 0.5; } return s; }

  void main() {
    vec3 d = normalize(vDir);
    float up = max(d.y, 0.0);
    // Rayleigh-like optical depth: the long path near the horizon desaturates and brightens
    float depth = 1.0 / (up + 0.13) - 1.0 / 1.13;
    float hz = clamp(1.0 - exp(-depth * 0.42), 0.0, 1.0);
    vec3 col = mix(uZenith, uMid, smoothstep(0.0, 0.62, hz));
    col = mix(col, uHorizon, smoothstep(0.5, 0.99, hz));

    float mu = dot(d, uSunDir);
    if (uScatter > 0.0) {
      // Rayleigh and Mie tints from the table, carried at the painted sky's own brightness
      vec3 air = texture2D(tScatter, vec2(acos(clamp(mu, -1.0, 1.0)) / 3.14159, sqrt(up))).rgb;
      float want = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(col, air * want / max(0.02, dot(air, vec3(0.2126, 0.7152, 0.0722))), uScatter);
    }
    // Henyey-Greenstein forward lobes, wide haze plus a tight aureole
    float g1 = 0.76, g2 = 0.93;
    float hg1 = (1.0 - g1 * g1) / pow(1.0 + g1 * g1 - 2.0 * g1 * mu, 1.5);
    float hg2 = (1.0 - g2 * g2) / pow(1.0 + g2 * g2 - 2.0 * g2 * mu, 1.5);
    vec3 glow = uDisc * uMie * (hg1 * 0.035 + hg2 * 0.012) * (0.35 + 0.65 * hz);
    col += glow;

    if (d.y > 0.015) {
      vec2 uv = d.xz / (d.y + 0.16) * 1.25 + uTime * vec2(0.004, 0.0016);
      float n = fbmSky(uv + fbmSky(uv * 0.7) * 0.55);
      float c = smoothstep(0.5, 0.78, n) * uCloud * smoothstep(0.015, 0.2, d.y);
      float rim = smoothstep(0.78, 0.5, n);
      vec3 lit = mix(uHorizon * 1.12, uDisc, 0.32) + uDisc * pow(max(mu, 0.0), 6.0) * rim * 0.55 * uMie;
      col = mix(col, mix(mix(uMid, uHorizon, 0.55) * 0.86, lit, 0.35 + rim * 0.65), c * 0.82);
    }
    if (uStars > 0.0) {
      vec2 sp = vec2(atan(d.z, d.x) * 58.0, d.y * 92.0);
      float s = step(0.991, h21(floor(sp))) * smoothstep(0.42, 0.0, length(fract(sp) - 0.5));
      col += vec3(0.75, 0.86, 1.0) * s * uStars * smoothstep(0.08, 0.4, d.y);
    }
    float disc = smoothstep(0.99935, 0.99975, mu);
    col += uDisc * uDiscPower * disc;
    // Below the horizon the dome turns to bounced ground light, which IBL needs
    col = mix(col, uGround, smoothstep(0.0, -0.22, d.y));
    gl_FragColor = vec4(min(col, vec3(uClampMax)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Single scattering through a round atmosphere: across, the angle to the sun; up, the root of the
 * height above the horizon. Worked out once per time of day, then a single lookup per pixel.
 */
export function scatterTable(sunDir: THREE.Vector3): THREE.DataTexture {
  const W = 48;
  const H = 32;
  const EARTH = 6360;
  const TOP = 6460;
  const RAY = [0.0058, 0.0135, 0.0331];
  const MIE = 0.006;
  const reach = (y: number, up: number): number => { const b = y * up; return -b + Math.sqrt(Math.max(0, b * b - y * y + TOP * TOP)); };
  const depth = (y0: number, up: number, len: number, n: number): [number, number] => {
    let r = 0;
    let m = 0;
    for (let i = 0; i < n; i++) {
      const s = ((i + 0.5) / n) * len;
      const h = Math.sqrt(y0 * y0 + s * s + 2 * y0 * s * up) - EARTH;
      r += Math.exp(-h / 8) * (len / n);
      m += Math.exp(-h / 1.2) * (len / n);
    }
    return [r, m];
  };
  const data = new Uint16Array(W * H * 4);
  const sunUp = Math.max(0.05, sunDir.y);
  const y0 = EARTH + 0.2;
  for (let j = 0; j < H; j++) {
    const up = ((j + 0.5) / H) ** 2;
    const len = reach(y0, up);
    const steps = 12;
    const sums = [[0, 0, 0], [0, 0, 0]];
    let dr = 0;
    let dm = 0;
    for (let i = 0; i < steps; i++) {
      const s = ((i + 0.5) / steps) * len;
      const y = Math.sqrt(y0 * y0 + s * s + 2 * y0 * s * up);
      const h = y - EARTH;
      const a = Math.exp(-h / 8) * (len / steps);
      const b = Math.exp(-h / 1.2) * (len / steps);
      dr += a;
      dm += b;
      const [sr, sm] = depth(y, sunUp, reach(y, sunUp), 6);
      for (let k = 0; k < 3; k++) { const t = Math.exp(-RAY[k] * (dr + sr) - MIE * 1.1 * (dm + sm)); sums[0][k] += t * a * RAY[k]; sums[1][k] += t * b * MIE; }
    }
    for (let i = 0; i < W; i++) {
      const mu = Math.cos(((i + 0.5) / W) * Math.PI);
      const pr = 0.0597 * (1 + mu * mu);
      const g = 0.76;
      const pm = (0.1194 * (1 - g * g) * (1 + mu * mu)) / ((2 + g * g) * (1 + g * g - 2 * g * mu) ** 1.5);
      const o = (j * W + i) * 4;
      for (let k = 0; k < 3; k++) data[o + k] = THREE.DataUtils.toHalfFloat(20 * (sums[0][k] * pr + sums[1][k] * pm));
      data[o + 3] = THREE.DataUtils.toHalfFloat(1);
    }
  }
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/**
 * Procedural sky dome. The same shader is drawn as the backdrop and baked through
 * PMREMGenerator, so metal and water reflect exactly the sky the player sees.
 */
export class SkySystem {
  public readonly mesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly bakeScene = new THREE.Scene();
  private readonly baked = new Map<string, THREE.WebGLRenderTarget>();
  private readonly tables = new Map<TimeMood, THREE.DataTexture>();

  constructor(renderer: THREE.WebGLRenderer) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    const mat = new THREE.ShaderMaterial({
      vertexShader: skyVertex,
      fragmentShader: skyFragment,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      defines: { OCTAVES: 5 },
      uniforms: {
        uZenith: { value: new THREE.Color() },
        uMid: { value: new THREE.Color() },
        uHorizon: { value: new THREE.Color() },
        uGround: { value: new THREE.Color() },
        uDisc: { value: new THREE.Color() },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uDiscPower: { value: 1 },
        uMie: { value: 1 },
        uCloud: { value: 0.5 },
        uStars: { value: 0 },
        uTime: { value: 0 },
        uClampMax: { value: 60 },
        tScatter: { value: null },
        uScatter: { value: 0 },
      },
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat);
    this.mesh.name = 'skyDome';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1000;
  }

  /** Fewer layers of cloud detail for small GPUs. */
  public setDetail(octaves: number): void {
    const { material } = this.mesh;
    if (material.defines.OCTAVES === octaves) return;
    material.defines.OCTAVES = octaves;
    material.needsUpdate = true;
  }

  /** The graphics driver lost everything it was holding: the baked reflections must be drawn anew. */
  public forget(): void {
    this.baked.forEach((rt) => rt.dispose());
    this.baked.clear();
  }

  /** Applies a palette and returns the matching (cached) prefiltered environment map. */
  public apply(mood: TimeMood, p: SkyPalette, sunDir: THREE.Vector3, scatter = 0): THREE.Texture {
    const u = this.mesh.material.uniforms;
    (u.uZenith.value as THREE.Color).setHex(p.zenith);
    (u.uMid.value as THREE.Color).setHex(p.mid);
    (u.uHorizon.value as THREE.Color).setHex(p.horizon);
    (u.uGround.value as THREE.Color).setHex(p.ground);
    (u.uDisc.value as THREE.Color).setHex(p.disc);
    (u.uSunDir.value as THREE.Vector3).copy(sunDir);
    u.uDiscPower.value = p.discPower;
    u.uMie.value = p.mie;
    u.uCloud.value = p.cloud;
    u.uStars.value = p.stars;

    u.uScatter.value = mood === 'night' ? 0 : scatter;
    if (u.uScatter.value > 0) {
      let table = this.tables.get(mood);
      if (!table) { table = scatterTable(sunDir); this.tables.set(mood, table); }
      u.tScatter.value = table;
    }

    const key = `${mood}${scatter}`;
    let rt = this.baked.get(key);
    if (!rt) {
      const parent = this.mesh.parent;
      const visible = this.mesh.visible;
      this.mesh.visible = true;
      this.bakeScene.add(this.mesh);
      // The analytic sun light already supplies the disc highlight; a raw disc here would
      // only add fireflies to rough materials.
      u.uClampMax.value = 5;
      rt = this.pmrem.fromScene(this.bakeScene, 0.012, 0.1, 10);
      u.uClampMax.value = 60;
      this.bakeScene.remove(this.mesh);
      this.mesh.visible = visible;
      parent?.add(this.mesh);
      this.baked.set(key, rt);
    }
    return rt.texture;
  }

  public update(elapsed: number): void {
    this.mesh.material.uniforms.uTime.value = elapsed;
  }

  public dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.baked.forEach((rt) => rt.dispose());
    this.baked.clear();
    this.tables.forEach((t) => t.dispose());
    this.pmrem.dispose();
  }
}
