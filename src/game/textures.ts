import * as THREE from 'three';
import type { BannerConfig } from '../data/types';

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
  waterNormal: THREE.CanvasTexture;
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

  // 7. Rough Castle Masonry Stone
  const [snC, snCtx] = makeCanvas(256, 256);
  const [snB, snBCtx] = makeCanvas(256, 256);
  snCtx.fillStyle = '#3B3630';
  snCtx.fillRect(0, 0, 256, 256);
  snBCtx.fillStyle = '#222222';
  snBCtx.fillRect(0, 0, 256, 256);
  const rowH = 32;
  for (let r = 0; r < 8; r++) {
    const offset = (r % 2) * 28;
    for (let c = -1; c < 6; c++) {
      const bx = c * 52 + offset;
      const by = r * rowH;
      const tone = 112 + Math.floor(Math.random() * 38);
      const warm = Math.floor(Math.random() * 14);
      snCtx.fillStyle = `rgb(${tone + warm},${tone + 4},${tone - 4})`;
      snCtx.fillRect(bx + 2, by + 2, 48, rowH - 4);
      snBCtx.fillStyle = `rgb(${160 + Math.floor(Math.random() * 60)},${160 + Math.floor(Math.random() * 60)},${160 + Math.floor(Math.random() * 60)})`;
      snBCtx.fillRect(bx + 2, by + 2, 48, rowH - 4);
      // subtle speckle
      for (let s = 0; s < 14; s++) {
        snCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,248,230,0.09)' : 'rgba(20,18,16,0.12)';
        snCtx.fillRect(bx + 4 + Math.random() * 44, by + 4 + Math.random() * (rowH - 8), 3, 2);
      }
    }
  }
  const stoneMap = finishTex(snC, true, 3, maxAniso);
  const stoneBump = finishTex(snB, false, 3, maxAniso);

  // Sandstone variant
  const [ssC, ssCtx] = makeCanvas(256, 256);
  ssCtx.drawImage(snC, 0, 0);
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

  // 10. Water Ripple Bump Map
  const [wC, wCtx] = makeCanvas(256, 256);
  wCtx.fillStyle = '#808080';
  wCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 180; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 10 + Math.random() * 26;
    const g = wCtx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(220,220,220,0.22)');
    g.addColorStop(0.5, 'rgba(70,70,70,0.18)');
    g.addColorStop(1, 'rgba(128,128,128,0)');
    wCtx.fillStyle = g;
    wCtx.beginPath();
    wCtx.arc(x, y, r, 0, Math.PI * 2);
    wCtx.fill();
  }
  const waterNormal = finishTex(wC, false, 14, maxAniso);

  const all = [
    chainmailMap, chainmailBump, lamellarMap, lamellarBump,
    steelMap, brassMap, leatherMap, leatherBump, oakMap, oakBump,
    stoneMap, stoneBump, sandstoneMap, contactShadow, sparkSprite, waterNormal,
  ];

  return {
    chainmailMap, chainmailBump, lamellarMap, lamellarBump,
    steelMap, brassMap, leatherMap, leatherBump, oakMap, oakBump,
    stoneMap, stoneBump, sandstoneMap, contactShadow, sparkSprite, waterNormal,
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
