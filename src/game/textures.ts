import * as THREE from 'three';
import type { BannerConfig } from '../data/types';
import { clamp01, fbm, smoothstep, valueNoise } from './noise';

export interface ProceduralTextureSet {
  chainmailMap: THREE.CanvasTexture;
  chainmailBump: THREE.CanvasTexture;
  lamellarMap: THREE.CanvasTexture;
  lamellarBump: THREE.CanvasTexture;
  steelMap: THREE.CanvasTexture;
  brassMap: THREE.CanvasTexture;
  leatherMap: THREE.CanvasTexture;
  leatherBump: THREE.CanvasTexture;
  oakMap: THREE.CanvasTexture;
  oakBump: THREE.CanvasTexture;
  stoneMap: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  sandstoneMap: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  sparkSprite: THREE.CanvasTexture;
  /** Tangent-space water ripple normals. */
  waterNormal: THREE.CanvasTexture;
  /** Tangent-space normals and roughness derived from each surface's relief. */
  stoneNormal: THREE.CanvasTexture;
  stoneRough: THREE.CanvasTexture;
  oakNormal: THREE.CanvasTexture;
  oakRough: THREE.CanvasTexture;
  leatherNormal: THREE.CanvasTexture;
  leatherRough: THREE.CanvasTexture;
  roofMap: THREE.CanvasTexture;
  roofNormal: THREE.CanvasTexture;
  roofRough: THREE.CanvasTexture;
  /** Street setts: colour, normals, and a mask of height (r), roughness (g) and a tone per stone (b). */
  paveMap: THREE.CanvasTexture;
  paveNormal: THREE.CanvasTexture;
  paveMask: THREE.CanvasTexture;
  strawMap: THREE.CanvasTexture;
  steelNormal: THREE.CanvasTexture;
  steelRough: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finishTex(canvas: HTMLCanvasElement, isColor: boolean, repeat = 1, maxAniso = 4): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = Math.min(8, maxAniso);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/** Wrapping Sobel filter: greyscale relief to a tangent-space normal map. */
function reliefToNormal(src: HTMLCanvasElement, strength: number): HTMLCanvasElement {
  const { width: w, height: h } = src;
  const inp = src.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h).data;
  const [out, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const at = (x: number, y: number): number => inp[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1) - at(x + 1, y - 1) - 2 * at(x + 1, y) - at(x + 1, y + 1)) * strength;
      // Canvas rows run downwards while V runs upwards
      const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1)) * strength;
      const inv = 1 / Math.hypot(dx, dy, 1);
      const o = (y * w + x) * 4;
      img.data[o] = (dx * inv * 0.5 + 0.5) * 255;
      img.data[o + 1] = (dy * inv * 0.5 + 0.5) * 255;
      img.data[o + 2] = (inv * 0.5 + 0.5) * 255;
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

/** Low relief (mortar, cracks, grain) reads rougher than worn high points. */
function reliefToRoughness(src: HTMLCanvasElement, low: number, high: number): HTMLCanvasElement {
  const { width: w, height: h } = src;
  const inp = src.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h).data;
  const [out, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const v = Math.max(0, Math.min(1, high + (low - high) * (inp[i * 4] / 255))) * 255;
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

export function createProceduralTextures(maxAniso = 4): ProceduralTextureSet {
  // 1. Interlocking Chainmail weave
  const [cmC, cmCtx] = makeCanvas(256, 256);
  const [cmB, cmBCtx] = makeCanvas(256, 256);
  cmCtx.fillStyle = '#2A2C30';
  cmCtx.fillRect(0, 0, 256, 256);
  cmBCtx.fillStyle = '#181818';
  cmBCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 16; col++) {
      const cx = col * 16 + (row % 2 === 0 ? 4 : 12);
      const cy = row * 16 + 8;
      cmCtx.strokeStyle = (row + col) % 2 === 0 ? '#9AA0A8' : '#7C828C';
      cmCtx.lineWidth = 3.2;
      cmCtx.beginPath();
      cmCtx.ellipse(cx, cy, 7.5, 6.0, row % 2 === 0 ? 0.25 : -0.25, 0, Math.PI * 2);
      cmCtx.stroke();

      cmBCtx.strokeStyle = '#E0E0E0';
      cmBCtx.lineWidth = 3.5;
      cmBCtx.beginPath();
      cmBCtx.ellipse(cx, cy, 7.5, 6.0, row % 2 === 0 ? 0.25 : -0.25, 0, Math.PI * 2);
      cmBCtx.stroke();
    }
  }
  const chainmailMap = finishTex(cmC, true, 2, maxAniso);
  const chainmailBump = finishTex(cmB, false, 2, maxAniso);

  // 2. Riveted Brigandine / Lamellar Plates
  const [lmC, lmCtx] = makeCanvas(256, 256);
  const [lmB, lmBCtx] = makeCanvas(256, 256);
  lmCtx.fillStyle = '#2D2722';
  lmCtx.fillRect(0, 0, 256, 256);
  lmBCtx.fillStyle = '#303030';
  lmBCtx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const x = c * 32 + (r % 2 === 0 ? 0 : 16) - 8;
      const y = r * 32;
      const grad = lmCtx.createLinearGradient(x, y, x, y + 29);
      grad.addColorStop(0, '#8A8F96');
      grad.addColorStop(0.5, '#62666E');
      grad.addColorStop(1, '#3E4146');
      lmCtx.fillStyle = grad;
      lmCtx.fillRect(x + 2, y + 2, 28, 28);
      lmCtx.strokeStyle = '#1E1A16';
      lmCtx.lineWidth = 2;
      lmCtx.strokeRect(x + 2, y + 2, 28, 28);
      // Rivets
      lmCtx.fillStyle = '#C9A45C';
      lmCtx.fillRect(x + 6, y + 6, 3, 3);
      lmCtx.fillRect(x + 23, y + 6, 3, 3);

      lmBCtx.fillStyle = '#CCCCCC';
      lmBCtx.fillRect(x + 3, y + 3, 26, 26);
      lmBCtx.fillStyle = '#FFFFFF';
      lmBCtx.fillRect(x + 6, y + 6, 3, 3);
      lmBCtx.fillRect(x + 23, y + 6, 3, 3);
    }
  }
  const lamellarMap = finishTex(lmC, true, 1.5, maxAniso);
  const lamellarBump = finishTex(lmB, false, 1.5, maxAniso);

  // 3. Brushed Forged Steel
  const [stC, stCtx] = makeCanvas(256, 256);
  stCtx.fillStyle = '#B8BEC6';
  stCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 600; i++) {
    const y = Math.random() * 256;
    const shade = 155 + Math.floor(Math.random() * 75);
    stCtx.fillStyle = `rgba(${shade},${shade + 4},${shade + 8},0.22)`;
    stCtx.fillRect(0, y, 256, 1 + Math.random() * 1.5);
  }
  // subtle forging hammer marks
  for (let i = 0; i < 40; i++) {
    const cx = Math.random() * 256;
    const cy = Math.random() * 256;
    stCtx.fillStyle = 'rgba(255,255,255,0.08)';
    stCtx.beginPath();
    stCtx.arc(cx, cy, 4 + Math.random() * 8, 0, Math.PI * 2);
    stCtx.fill();
  }
  const steelMap = finishTex(stC, true, 1, maxAniso);

  // 4. Burnished Brass
  const [brC, brCtx] = makeCanvas(128, 128);
  brCtx.fillStyle = '#B89248';
  brCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 240; i++) {
    const y = Math.random() * 128;
    const g = 140 + Math.floor(Math.random() * 60);
    brCtx.fillStyle = `rgba(${g + 40},${g},70,0.2)`;
    brCtx.fillRect(0, y, 128, 1);
  }
  const brassMap = finishTex(brC, true, 1, maxAniso);

  // 5. Stitched Weathered Leather
  const [ltC, ltCtx] = makeCanvas(256, 256);
  const [ltB, ltBCtx] = makeCanvas(256, 256);
  ltCtx.fillStyle = '#4B3220';
  ltCtx.fillRect(0, 0, 256, 256);
  ltBCtx.fillStyle = '#808080';
  ltBCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2000; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = Math.random() > 0.5 ? 20 : -18;
    ltCtx.fillStyle = `rgba(${75 + v},${50 + v},${32 + v},0.25)`;
    ltCtx.fillRect(x, y, 2, 2);
    ltBCtx.fillStyle = Math.random() > 0.5 ? '#A8A8A8' : '#585858';
    ltBCtx.fillRect(x, y, 2, 2);
  }
  // Stitch seams
  ltCtx.strokeStyle = '#9E825A';
  ltCtx.setLineDash([5, 5]);
  ltCtx.lineWidth = 1.5;
  ltCtx.strokeRect(8, 8, 240, 240);
  const leatherMap = finishTex(ltC, true, 1, maxAniso);
  const leatherBump = finishTex(ltB, false, 1, maxAniso);

  // 6. Aged Oak Wood
  const [okC, okCtx] = makeCanvas(256, 256);
  const [okB, okBCtx] = makeCanvas(256, 256);
  okCtx.fillStyle = '#5A3E28';
  okCtx.fillRect(0, 0, 256, 256);
  okBCtx.fillStyle = '#7A7A7A';
  okBCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 64) {
    okCtx.fillStyle = y % 128 === 0 ? '#5E412A' : '#4E3522';
    okCtx.fillRect(0, y, 256, 62);
    okCtx.fillStyle = '#24160C';
    okCtx.fillRect(0, y + 62, 256, 2);
    okBCtx.fillStyle = '#202020';
    okBCtx.fillRect(0, y + 62, 256, 2);
  }
  for (let i = 0; i < 420; i++) {
    const y = Math.random() * 256;
    okCtx.fillStyle = Math.random() > 0.5 ? 'rgba(110,78,48,0.28)' : 'rgba(35,22,12,0.28)';
    okCtx.fillRect(0, y, 256, 1 + Math.random() * 2);
    okBCtx.fillStyle = Math.random() > 0.5 ? 'rgba(165,165,165,0.25)' : 'rgba(75,75,75,0.25)';
    okBCtx.fillRect(0, y, 256, 1);
  }
  const oakMap = finishTex(okC, true, 2, maxAniso);
  const oakBump = finishTex(okB, false, 2, maxAniso);

  // 7. Rough Castle Masonry Stone: irregular dressed blocks with weathered faces
  const SN = 512;
  const [snC, snCtx] = makeCanvas(SN, SN);
  const [snB, snBCtx] = makeCanvas(SN, SN);
  const snImg = snCtx.createImageData(SN, SN);
  const snRelief = snBCtx.createImageData(SN, SN);
  const courses = 8;
  const rowPx = SN / courses;
  for (let y = 0; y < SN; y++) {
    const row = Math.floor(y / rowPx);
    const perRow = 5 + (row % 2);
    for (let x = 0; x < SN; x++) {
      const u = x / SN;
      const v = y / SN;
      const wob = (fbm(u * 10, v * 10, 3, 81, 10) - 0.5) * 0.09;
      const bx = (u + (row % 2) * 0.07 + wob * 0.18) * perRow;
      const col = ((Math.floor(bx) % perRow) + perRow) % perRow;
      const fx = bx - Math.floor(bx);
      const fy = y / rowPx - row + wob;
      const edge = Math.min(fx * 1.25, (1 - fx) * 1.25, fy, 1 - fy);
      const face = smoothstep(0.02, 0.11, edge);
      const block = valueNoise(col * 7.3 + 0.5, row * 3.1 + 0.5, 83);
      const grain = fbm(u * 28, v * 28, 4, 82, 28);
      const stain = fbm(u * 4, v * 4, 3, 84, 4);
      const lum = (0.4 + block * 0.17 + grain * 0.16 - (1 - face) * 0.22) * (0.8 + stain * 0.32);
      const warm = 0.02 + block * 0.035;
      const o = (y * SN + x) * 4;
      snImg.data[o] = (lum + warm) * 255;
      snImg.data[o + 1] = (lum + warm * 0.35) * 255;
      snImg.data[o + 2] = (lum - warm * 0.9) * 255;
      snImg.data[o + 3] = 255;
      const relief = (face * (0.62 + block * 0.16) + grain * 0.22) * 255;
      snRelief.data[o] = relief;
      snRelief.data[o + 1] = relief;
      snRelief.data[o + 2] = relief;
      snRelief.data[o + 3] = 255;
    }
  }
  snCtx.putImageData(snImg, 0, 0);
  snBCtx.putImageData(snRelief, 0, 0);
  const stoneMap = finishTex(snC, true, 3, maxAniso);
  const stoneBump = finishTex(snB, false, 3, maxAniso);
  const stoneNormal = finishTex(reliefToNormal(snB, 1.5), false, 3, maxAniso);
  const stoneRough = finishTex(reliefToRoughness(snB, 0.76, 1), false, 3, maxAniso);
  const oakNormal = finishTex(reliefToNormal(okB, 0.9), false, 2, maxAniso);
  const oakRough = finishTex(reliefToRoughness(okB, 0.66, 0.98), false, 2, maxAniso);
  const leatherNormal = finishTex(reliefToNormal(ltB, 0.6), false, 1, maxAniso);
  const leatherRough = finishTex(reliefToRoughness(ltB, 0.62, 0.92), false, 1, maxAniso);
  const steelNormal = finishTex(reliefToNormal(stC, 0.35), false, 1, maxAniso);
  const steelRough = finishTex(reliefToRoughness(stC, 0.62, 1), false, 1, maxAniso);

  // Overlapping clay / slate roof tiles (tinted by the roof material colour)
  const RF = 256;
  const [rfC, rfCtx] = makeCanvas(RF, RF);
  const [rfB, rfBCtx] = makeCanvas(RF, RF);
  const rfImg = rfCtx.createImageData(RF, RF);
  const rfRelief = rfBCtx.createImageData(RF, RF);
  for (let y = 0; y < RF; y++) {
    const row = Math.floor((y / RF) * 8);
    for (let x = 0; x < RF; x++) {
      const fx = ((x / RF) * 8 + (row % 2) * 0.5) % 1;
      const col = Math.floor((x / RF) * 8 + (row % 2) * 0.5) % 8;
      const fy = (y / RF) * 8 - row;
      const round = Math.sqrt(Math.max(0, 1 - Math.pow((fx - 0.5) * 2, 2)));
      const g = fbm((x / RF) * 16, (y / RF) * 16, 3, 91, 16);
      const hgt = clamp01(round * 0.55 + fy * 0.4) * (fy > 0.94 ? 0.3 : 1);
      const lum = (0.62 + valueNoise(col + 0.5, row + 0.5, 93) * 0.28 + g * 0.14) * (0.45 + 0.55 * smoothstep(0, 0.35, hgt));
      const o = (y * RF + x) * 4;
      for (let k = 0; k < 3; k++) {
        rfImg.data[o + k] = lum * 255;
        rfRelief.data[o + k] = (hgt * 0.88 + g * 0.12) * 255;
      }
      rfImg.data[o + 3] = 255;
      rfRelief.data[o + 3] = 255;
    }
  }
  rfCtx.putImageData(rfImg, 0, 0);
  rfBCtx.putImageData(rfRelief, 0, 0);
  const roofMap = finishTex(rfC, true, 1, maxAniso);
  const roofNormal = finishTex(reliefToNormal(rfB, 1.4), false, 1, maxAniso);
  const roofRough = finishTex(reliefToRoughness(rfB, 0.7, 0.98), false, 1, maxAniso);

  // Street setts: uneven rows of worn stones, wrapped so the sheet repeats without a seam
  const PV = 512;
  const [pvC, pvCtx] = makeCanvas(PV, PV);
  const [pvB, pvBCtx] = makeCanvas(PV, PV);
  const [pvM, pvMCtx] = makeCanvas(PV, PV);
  const pvImg = pvCtx.createImageData(PV, PV);
  const pvRelief = pvBCtx.createImageData(PV, PV);
  const pvMask = pvMCtx.createImageData(PV, PV);
  const LANES = 10;
  const lanes = Array.from({ length: LANES }, (_, r) => {
    const n = 7 + Math.floor(valueNoise(r + 0.5, 3.5, 61) * 3);
    const shift = valueNoise(r + 0.5, 8.5, 62);
    const cuts = Array.from({ length: n }, (__, i) => (i + (valueNoise(i + 0.5, r * 5.1, 63) - 0.5) * 0.6 + shift) / n);
    return { n, cuts };
  });
  for (let y = 0; y < PV; y++) {
    for (let x = 0; x < PV; x++) {
      const u = x / PV;
      const v = y / PV;
      const wx = (valueNoise(u * 12, v * 12, 64, 12) - 0.5) * 0.022;
      const wy = (valueNoise(u * 6, v * 6, 65, 6) - 0.5) * 0.5;
      const ly = (v * LANES + wy + LANES) % LANES;
      const row = Math.floor(ly);
      const { n, cuts } = lanes[row];
      const lx = (u + wx + 1) % 1;
      let col = n - 1;
      for (let i = 0; i < n; i++) if (lx >= cuts[i]) col = i;
      if (lx < cuts[0]) col = n - 1;
      const from = cuts[col];
      const to = col + 1 < n ? cuts[col + 1] : cuts[0] + 1;
      const at = lx < from ? lx + 1 : lx;
      const w = (to - from) * LANES;
      // Rounded-box distance in lane heights, so every stone has soft shoulders
      const dx = Math.abs(((at - from) / (to - from) - 0.5) * w) - w / 2 + 0.2;
      const dy = Math.abs(ly - row - 0.5) - 0.5 + 0.2;
      const d = Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - 0.2;
      const face = smoothstep(-0.015, -0.12, d);
      const id = valueNoise(col * 3.7 + 0.5, row * 5.3 + 0.5, 66);
      const grain = fbm(u * 32, v * 32, 3, 67, 32);
      const lum = (0.3 + id * 0.16 + grain * 0.24) * (0.52 + 0.48 * face);
      const o = (y * PV + x) * 4;
      const h = face * (0.68 + id * 0.16) + grain * 0.16;
      pvImg.data[o] = lum * 262;
      pvImg.data[o + 1] = lum * 252;
      pvImg.data[o + 2] = lum * 236;
      for (let k = 0; k < 3; k++) pvRelief.data[o + k] = h * 255;
      pvMask.data[o] = h * 255;
      pvMask.data[o + 1] = (0.97 - face * 0.2 + (grain - 0.5) * 0.14) * 255;
      pvMask.data[o + 2] = id * 255;
      pvImg.data[o + 3] = pvRelief.data[o + 3] = pvMask.data[o + 3] = 255;
    }
  }
  pvCtx.putImageData(pvImg, 0, 0);
  pvBCtx.putImageData(pvRelief, 0, 0);
  pvMCtx.putImageData(pvMask, 0, 0);
  const paveMap = finishTex(pvC, true, 1, maxAniso);
  const paveNormal = finishTex(reliefToNormal(pvB, 1.5), false, 1, maxAniso);
  const paveMask = finishTex(pvM, false, 1, maxAniso);

  // Straw: stalks along v over near-black gaps
  const [swC, swCtx] = makeCanvas(128, 128);
  swCtx.fillStyle = '#3a2c18';
  swCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 460; i++) {
    const k = i / 460;
    const x = valueNoise(i + 0.5, 1.5, 72) * 150 - 11;
    const y = valueNoise(i + 0.5, 9.5, 73) * 128;
    const l = 26 + valueNoise(i + 0.5, 4.5, 74) * 46;
    const lean = (valueNoise(i + 0.5, 6.5, 75) - 0.5) * 16;
    const t = 0.3 + k * 0.62 + (valueNoise(i + 0.5, 2.5, 76) - 0.5) * 0.25;
    swCtx.strokeStyle = `rgb(${Math.round(255 * t)},${Math.round(246 * t)},${Math.round(224 * t)})`;
    swCtx.lineWidth = 1 + valueNoise(i + 0.5, 7.5, 77) * 1.2;
    swCtx.beginPath();
    [-128, 0, 128].forEach((dy) => { swCtx.moveTo(x, y + dy - l / 2); swCtx.lineTo(x + lean, y + dy + l / 2); });
    swCtx.stroke();
  }
  const strawMap = finishTex(swC, true, 1, maxAniso);

  // Sandstone variant
  const [ssC, ssCtx] = makeCanvas(256, 256);
  ssCtx.drawImage(snC, 0, 0, 256, 256);
  ssCtx.globalCompositeOperation = 'multiply';
  ssCtx.fillStyle = '#E6C896';
  ssCtx.fillRect(0, 0, 256, 256);
  ssCtx.globalCompositeOperation = 'source-over';
  const sandstoneMap = finishTex(ssC, true, 3, maxAniso);

  // 8. Soft Radial Contact Shadow
  const [shC, shCtx] = makeCanvas(128, 128);
  const shGrad = shCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  shGrad.addColorStop(0, 'rgba(0,0,0,0.52)');
  shGrad.addColorStop(0.55, 'rgba(0,0,0,0.25)');
  shGrad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shC);

  // 9. Metallic Spark Sprite
  const [spC, spCtx] = makeCanvas(64, 64);
  const spGrad = spCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  spGrad.addColorStop(0, 'rgba(255,250,220,1)');
  spGrad.addColorStop(0.35, 'rgba(255,190,90,0.85)');
  spGrad.addColorStop(1, 'rgba(255,120,20,0)');
  spCtx.fillStyle = spGrad;
  spCtx.fillRect(0, 0, 64, 64);
  const sparkSprite = new THREE.CanvasTexture(spC);

  // 10. Water ripple normals: tileable multi-octave swell and chop
  const WN = 256;
  const [wC, wCtx] = makeCanvas(WN, WN);
  const wImg = wCtx.createImageData(WN, WN);
  for (let y = 0; y < WN; y++) {
    for (let x = 0; x < WN; x++) {
      const u = x / WN;
      const v = y / WN;
      const warp = fbm(u * 4, v * 4, 3, 95, 4);
      const ridge = 1 - Math.abs(fbm(u * 6 + warp * 0.6, v * 6, 4, 96, 6) * 2 - 1);
      const val = (ridge * 0.6 + fbm(u * 12, v * 12, 3, 97, 12) * 0.4) * 255;
      const o = (y * WN + x) * 4;
      wImg.data[o] = val;
      wImg.data[o + 1] = val;
      wImg.data[o + 2] = val;
      wImg.data[o + 3] = 255;
    }
  }
  wCtx.putImageData(wImg, 0, 0);
  const waterNormal = finishTex(reliefToNormal(wC, 1.1), false, 1, maxAniso);

  const all = [
    chainmailMap, chainmailBump, lamellarMap, lamellarBump,
    steelMap, brassMap, leatherMap, leatherBump, oakMap, oakBump,
    stoneMap, stoneBump, sandstoneMap, contactShadow, sparkSprite, waterNormal,
    stoneNormal, stoneRough, oakNormal, oakRough, leatherNormal, leatherRough,
    roofMap, roofNormal, roofRough, steelNormal, steelRough, paveMap, paveNormal, paveMask, strawMap,
  ];

  return {
    chainmailMap, chainmailBump, lamellarMap, lamellarBump,
    steelMap, brassMap, leatherMap, leatherBump, oakMap, oakBump,
    stoneMap, stoneBump, sandstoneMap, contactShadow, sparkSprite, waterNormal,
    stoneNormal, stoneRough, oakNormal, oakRough, leatherNormal, leatherRough,
    roofMap, roofNormal, roofRough, steelNormal, steelRough, paveMap, paveNormal, paveMask, strawMap,
    dispose: () => all.forEach((t) => t.dispose()),
  };
}

export function createBannerTexture(banner: BannerConfig): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 192);
  ctx.fillStyle = banner.primaryColor;
  ctx.fillRect(0, 0, 128, 192);

  ctx.fillStyle = banner.secondaryColor;
  if (banner.pattern === 'halved') {
    ctx.fillRect(64, 0, 64, 192);
  } else if (banner.pattern === 'quartered') {
    ctx.fillRect(64, 0, 64, 96);
    ctx.fillRect(0, 96, 64, 96);
  } else if (banner.pattern === 'chevron') {
    ctx.beginPath();
    ctx.moveTo(0, 192);
    ctx.lineTo(64, 96);
    ctx.lineTo(128, 192);
    ctx.closePath();
    ctx.fill();
  } else if (banner.pattern === 'cross') {
    ctx.fillRect(52, 0, 24, 192);
    ctx.fillRect(0, 74, 128, 24);
  } else if (banner.pattern === 'sunburst') {
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo(64, 88);
      const a1 = (i / 8) * Math.PI * 2;
      const a2 = a1 + Math.PI / 14;
      ctx.lineTo(64 + Math.cos(a1) * 140, 88 + Math.sin(a1) * 140);
      ctx.lineTo(64 + Math.cos(a2) * 140, 88 + Math.sin(a2) * 140);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Subtle parchment border
  ctx.strokeStyle = banner.emblemColor;
  ctx.lineWidth = 4;
  ctx.strokeRect(5, 5, 118, 182);

  // Emblem shape
  ctx.fillStyle = banner.emblemColor;
  ctx.save();
  ctx.translate(64, 88);
  // A dark hem lets one charge sit on both halves of a split cloth
  ctx.shadowColor = 'rgba(20,14,10,.75)';
  ctx.shadowBlur = 7;
  if (banner.emblem === 'sun') {
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 12; i++) {
      ctx.save();
      ctx.rotate((i / 12) * Math.PI * 2);
      ctx.fillRect(-2.5, -34, 5, 11);
      ctx.restore();
    }
  } else if (banner.emblem === 'crown') {
    ctx.beginPath();
    ctx.moveTo(-28, 18);
    ctx.lineTo(-28, -10);
    ctx.lineTo(-10, 4);
    ctx.lineTo(0, -18);
    ctx.lineTo(10, 4);
    ctx.lineTo(28, -10);
    ctx.lineTo(28, 18);
    ctx.closePath();
    ctx.fill();
  } else if (banner.emblem === 'crescent') {
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = banner.primaryColor;
    ctx.beginPath();
    ctx.arc(10, -4, 19, 0, Math.PI * 2);
    ctx.fill();
  } else if (banner.emblem === 'shield' || banner.emblem === 'tower') {
    ctx.beginPath();
    ctx.moveTo(-22, -22);
    ctx.lineTo(22, -22);
    ctx.lineTo(22, 6);
    ctx.lineTo(0, 28);
    ctx.lineTo(-22, 6);
    ctx.closePath();
    ctx.fill();
  } else {
    // Stylized crest diamond / winged emblem
    ctx.beginPath();
    ctx.moveTo(0, -28);
    ctx.lineTo(24, -4);
    ctx.lineTo(14, 24);
    ctx.lineTo(0, 12);
    ctx.lineTo(-14, 24);
    ctx.lineTo(-24, -4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
