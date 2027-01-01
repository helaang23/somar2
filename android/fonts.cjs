// Makes a built page load its fonts from the app instead of the web, and stops the page from scrolling or zooming.
const fs = require('fs'); const w = process.argv[2];
const NAMES = { cinzel: 'Cinzel', 'eb-garamond': 'EB Garamond', 'alegreya-sans': 'Alegreya Sans' };
const css = fs.readdirSync(`${w}/fonts`).filter((f) => f.endsWith('.woff2')).map((f) => {
  const [, fam, weight, style] = f.match(/^(.*)-latin-(\d+)-(\w+)\.woff2$/);
  return `@font-face{font-family:"${NAMES[fam]}";font-weight:${weight};font-style:${style};font-display:block;src:url(/fonts/${f}) format("woff2")}`;
}).join('');
const html = fs.readFileSync(`${w}/index.html`, 'utf8').replace(/\s*<link[^>]*fonts\.(googleapis|gstatic)\.com[^>]*>/g, '')
  .replace('</head>', `<style>${css}html,body{overscroll-behavior:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}</style></head>`);
if (/fonts\.g/.test(html)) throw Error('web fonts left in index.html');
fs.writeFileSync(`${w}/index.html`, html);
