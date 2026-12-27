// Draws every scene (see scenes.mjs) as blocks, tidies the colours, and
// writes pictures.json, which make-levels.mjs builds the levels from.
//   node tools/loop-shot/draw.mjs <folder with the two icon sets>
// The folder needs fluent.json and noto.json: icons.json out of the npm
// packages @iconify-json/fluent-emoji-flat and @iconify-json/noto.
// Needs Playwright. Also writes a contact sheet if --sheet file.png is given.

import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { PALETTE } from '../../games/loop-shot/js/palette.js';
import { SCENES } from './scenes.mjs';
import { reduce } from './tidy.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const here = new URL('.', import.meta.url);
const dir = process.argv[2], at = process.argv.indexOf('--sheet'), sheet = at > 0 ? process.argv[at + 1] : null;
const sets = { f: JSON.parse(await readFile(join(dir, 'fluent.json'))), n: JSON.parse(await readFile(join(dir, 'noto.json'))) };
function svgOf(id) {
  const [k, name] = id.split(':'), set = sets[k], ic = set.icons[name];
  if (!ic) throw new Error(`no artwork called ${id}`);
  const w = ic.width || set.width, h = ic.height || set.height, z = Math.round(400 / w);
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w * z}" height="${h * z}" viewBox="0 0 ${w} ${h}">${ic.body}</svg>`;
}

const browser = await chromium.launch();
const code = await readFile(new URL('paint.browser.js', here), 'utf8');
const TABS = 4, out = new Array(SCENES.length);
let next = 0, gaps = null;
await Promise.all(Array.from({ length: TABS }, async (_, tab) => {
  const page = await browser.newPage();
  await page.addScriptTag({ content: code });
  if (!tab) gaps = await page.evaluate((P) => P.map((a, i) => P.map((b, j) => (a && b && i !== j ? colourGap(P, i, j) : 0))), PALETTE);
  while (next < SCENES.length) {
    const i = next++, sc = SCENES[i];
    const svgs = Object.fromEntries((sc.items || []).filter((t) => t.e).map((t) => [t.e, svgOf(t.e)]));
    out[i] = await page.evaluate(([s, v, P]) => paintScene(s, v, P), [sc, svgs, PALETTE]);
  }
}));
const pics = out.map((p, i) => ({ name: SCENES[i].name, ...reduce(p, SCENES[i], gaps) }));
await writeFile(new URL('pictures.json', here), `[\n${pics.map((p) => JSON.stringify({ name: p.name, w: p.w, h: p.h, cells: p.cells.map((c) => c.toString(36)).join('') })).join(',\n')}\n]\n`);
console.log(`${pics.length} pictures`);
if (sheet) {
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  await page.evaluate(([o, P]) => {
    document.body.style.cssText = 'margin:6px;background:#4a4668;display:flex;flex-wrap:wrap;gap:8px;font:11px sans-serif;color:#fff';
    o.forEach((q, n) => { const z = 7, d = document.createElement('div'), c = document.createElement('canvas'); c.width = q.w * z; c.height = q.h * z; const g = c.getContext('2d'); q.cells.forEach((v, i) => { if (v) { g.fillStyle = P[v]; g.fillRect((i % q.w) * z, Math.floor(i / q.w) * z, z - 1, z - 1); } }); d.append(c, document.createElement('br'), `${n} ${q.name} ${new Set(q.cells.filter((v) => v)).size}c ${q.cells.filter((v) => v).length}`); document.body.append(d); });
  }, [pics, PALETTE]);
  await page.screenshot({ path: sheet, fullPage: true });
}
await browser.close();
