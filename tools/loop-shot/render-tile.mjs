// Draws the arcade's picture for Loop Shot out of the game's own blocks and frogs.
// With `node tools/serve.mjs` running: node tools/loop-shot/render-tile.mjs
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
const { chromium } = createRequire(`${execSync('npm root -g').toString().trim()}/`)('playwright');
const b = await chromium.launch(), p = await b.newPage();
await p.goto('http://localhost:8080/games/loop-shot/style.css');
const url = await p.evaluate(async () => {
  const { block, drawFrog, loadFrogs, glow, LIFT } = await import('/games/loop-shot/js/look.js');
  await loadFrogs();
  const Z = 3, k = document.createElement('canvas'), g = k.getContext('2d');
  k.width = k.height = 112 * Z;
  g.scale(Z, Z);
  const sky = g.createLinearGradient(0, 0, 0, 112);
  sky.addColorStop(0, '#8d7ff0'); sky.addColorStop(1, '#4a3a9c');
  g.fillStyle = sky; g.fillRect(0, 0, 112, 112);
  const ring = (d, w, c) => { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.roundRect(d, d, 112 - 2 * d, 112 - 2 * d, 25 - d * 0.55); g.stroke(); };
  ring(15, 21, '#5a4eaa'); ring(15, 13, '#6358b6');
  for (const d of [4.5, 25.5]) { ring(d, 4.4, '#4436a0'); ring(d, 3, '#a79bff'); g.save(); g.translate(-0.3, -0.6); ring(d, 0.9, '#efeaff'); g.restore(); }
  g.fillStyle = '#54499c'; g.beginPath(); g.roundRect(27.5, 27.5, 57, 57, 8); g.fill();
  // A little sunset over the sea.
  const rows = ['ppppnn', 'ppnyyn', 'nnyyyy', 'ooyyyy', 'bbssbb', ' bbbb '], C = { p: 12, n: 14, y: 5, o: 4, b: 10, s: 9 }, s = 8.6;
  rows.forEach((r, j) => [...r].forEach((c, i) => { if (C[c]) g.drawImage(block(C[c], 60), 30.4 + i * s, 29 + j * s, s, s * (1 + LIFT)); }));
  g.drawImage(glow('120, 200, 255'), 59, 76, 18, 18);
  g.fillStyle = '#fff'; g.beginPath(); g.arc(68, 85, 2.6, 0, 7); g.fill();
  drawFrog(g, 68, 95, 37, 10, { label: 10 });
  drawFrog(g, 97, 45, 33, 5, { label: 20, ang: Math.PI });
  return k.toDataURL('image/webp', 0.9);
});
await b.close();
await writeFile(new URL('../../games/loop-shot/img/tile.webp', import.meta.url), Buffer.from(url.split(',')[1], 'base64'));
