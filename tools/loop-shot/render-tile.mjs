// Draws the arcade's picture for Loop Shot out of the game's own blocks and cannons.
// With `node tools/serve.mjs` running: node tools/loop-shot/render-tile.mjs
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
const { chromium } = createRequire(`${execSync('npm root -g').toString().trim()}/`)('playwright');
const b = await chromium.launch(), p = await b.newPage();
await p.goto('http://localhost:8080/games/loop-shot/style.css');
const url = await p.evaluate(async () => {
  const { block, drawCannon, loadCannons, glow, LIFT } = await import('/games/loop-shot/js/look.js');
  await loadCannons();
  const Z = 3, k = document.createElement('canvas'), g = k.getContext('2d');
  k.width = k.height = 112 * Z;
  g.scale(Z, Z);
  const sky = g.createLinearGradient(0, 0, 0, 112);
  sky.addColorStop(0, '#6d668f'); sky.addColorStop(1, '#38314f');
  g.fillStyle = sky; g.fillRect(0, 0, 112, 112);
  const ring = (d, w, c) => { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.roundRect(d, d, 112 - 2 * d, 112 - 2 * d, 25 - d * 0.55); g.stroke(); };
  ring(15, 21, '#5a4eaa'); ring(15, 13, '#6358b6');
  for (const d of [4.5, 25.5]) { ring(d, 4.4, '#4436a0'); ring(d, 3, '#a79bff'); g.save(); g.translate(-0.3, -0.6); ring(d, 0.9, '#efeaff'); g.restore(); }
  g.fillStyle = '#3d3954'; g.beginPath(); g.roundRect(27.5, 27.5, 57, 57, 8); g.fill();
  // A little toadstool, with nothing behind it.
  const rows = [' rrrr ', 'rwrrwr', 'rrrwrr', 'mwrrrm', '  cc  ', ' gccg '], C = { r: 3, w: 1, m: 19, c: 20, g: 6 }, s = 8.6;
  rows.forEach((r, j) => [...r].forEach((c, i) => { if (C[c]) g.drawImage(block(C[c], 60), 30.4 + i * s, 29 + j * s, s, s * (1 + LIFT)); }));
  g.drawImage(glow('120, 200, 255'), 59, 76, 18, 18);
  g.fillStyle = '#fff'; g.beginPath(); g.arc(68, 85, 2.6, 0, 7); g.fill();
  drawCannon(g, 68, 95, 37, 10, { label: 10 });
  drawCannon(g, 97, 45, 33, 5, { label: 20, ang: Math.PI });
  return k.toDataURL('image/webp', 0.9);
});
await b.close();
await writeFile(new URL('../../games/loop-shot/img/tile.webp', import.meta.url), Buffer.from(url.split(',')[1], 'base64'));
