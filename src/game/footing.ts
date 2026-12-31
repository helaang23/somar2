import * as THREE from 'three';

/** Outline of something that stands on the ground: a rectangle, or a disc when `r` is given. */
export interface Foot { x: number; z: number; w?: number; d?: number; r?: number; yaw?: number }

/**
 * The shade that gathers where walls meet earth: one mesh and one draw call for a whole scene, darkest at the
 * foot, gone a pace away. It stands in for ambient occlusion, which phones cannot afford.
 */
export function buildFooting(feet: Foot[], height: (x: number, z: number) => number, o: { reach?: number; strength?: number; lift?: number; tint?: number } = {}): THREE.Mesh {
  const { reach = 1.3, strength = 0.62, lift = 0.02, tint = 0x120d08 } = o;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color(tint);
  const bands: [number, number][] = [[-0.12, strength], [reach * 0.22, strength * 0.55], [reach * 0.55, strength * 0.2], [reach, 0]];
  feet.forEach((f) => {
    // Points round the outline, each with the way it faces
    const rim: [number, number, number, number][] = [];
    if (f.r !== undefined) for (let k = 0; k < 28; k++) { const a = (k / 28) * Math.PI * 2; rim.push([Math.cos(a) * f.r, Math.sin(a) * f.r, Math.cos(a), Math.sin(a)]); }
    else {
      const [hw, hd] = [(f.w ?? 1) / 2, (f.d ?? 1) / 2];
      const corner: [number, number][] = [[hw, hd], [-hw, hd], [-hw, -hd], [hw, -hd]];
      corner.forEach(([x, z], k) => {
        for (let i = 0; i <= 2; i++) { const a = Math.PI * (0.5 * k + i * 0.25); rim.push([x, z, Math.cos(a), Math.sin(a)]); }
        const [x1, z1] = corner[(k + 1) % 4];
        const n = Math.floor(Math.hypot(x1 - x, z1 - z) / 2.5);
        const a = Math.PI * (0.5 * k + 0.5);
        for (let i = 1; i <= n; i++) rim.push([x + ((x1 - x) * i) / (n + 1), z + ((z1 - z) * i) / (n + 1), Math.cos(a), Math.sin(a)]);
      });
    }
    const [cy, sy] = [Math.cos(f.yaw ?? 0), Math.sin(f.yaw ?? 0)];
    const first = pos.length / 3;
    bands.forEach(([out, alpha]) => rim.forEach(([x, z, nx, nz]) => {
      const [px, pz] = [x + nx * out, z + nz * out];
      const [wx, wz] = [f.x + px * cy + pz * sy, f.z - px * sy + pz * cy];
      pos.push(wx, height(wx, wz) + lift, wz);
      col.push(c.r, c.g, c.b, alpha);
    }));
    const n = rim.length;
    for (let b = 0; b < bands.length - 1; b++) for (let k = 0; k < n; k++) {
      const [p, q] = [first + b * n + k, first + b * n + ((k + 1) % n)];
      idx.push(p, q, p + n, q, q + n, p + n);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.name = 'footing';
  m.renderOrder = 1;
  return m;
}
