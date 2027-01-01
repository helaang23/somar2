// Draws the launcher icon from icon.svg into android/res; needs Playwright. Run only after changing the drawing.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const pt = (a, r) => [54 + Math.sin(a) * r, 54 - Math.cos(a) * r].map((v) => v.toFixed(2)).join(' ');
let rays = '', bg = '';
for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; if (i % 8 === 0) continue; const long = i % 2 === 0; rays += `<path d="M${pt(a - 0.085, 23)}L${pt(a, long ? 33.5 : 29)}L${pt(a + 0.085, 23)}Z"/>`; }
for (let i = 0; i < 24; i++) { const a = ((i + 0.5) / 24) * Math.PI * 2; bg += `<path d="M${pt(a, 20)}L${pt(a, 90)}"/>`; }
const svg = fs.readFileSync(path.join(__dirname, 'icon.svg'), 'utf8').replace('RAYS_BG', bg).replace('RAYS', rays);
const res = path.join(__dirname, '../res');
const part = (hide) => svg.replace(`<g id="${hide}">`, `<g id="${hide}" display="none">`);
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const shot = async (file, body, px, view = '0 0 108 108', clip = '') => {
    await p.setViewportSize({ width: px, height: px });
    await p.setContent(`<style>*{margin:0}body{background:none}svg{display:block;width:${px}px;height:${px}px;${clip}}</style>${body.replace('viewBox="0 0 108 108"', `viewBox="${view}"`)}`);
    fs.mkdirSync(path.dirname(file), { recursive: true }); await p.screenshot({ path: file, omitBackground: true });
  };
  for (const [d, k] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) {
    await shot(`${res}/mipmap-${d}/ic_front.png`, part('back'), 108 * k); await shot(`${res}/mipmap-${d}/ic_back.png`, part('front'), 108 * k);
  }
  await shot(path.join(__dirname, 'solmar-512.png'), svg, 512, '15 15 78 78', 'border-radius:22%');
  await b.close();
})();
