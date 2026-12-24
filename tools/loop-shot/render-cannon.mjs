// Renders the cannon (cannon.browser.js) into games/loop-shot/img/cannon.webp.
//   node tools/loop-shot/render-cannon.mjs <folder of the npm package three>
// Needs Playwright.
import http from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const three = process.argv[2], here = new URL('.', import.meta.url);
const srv = http.createServer(async (q, res) => {
  try {
    if (q.url === '/') return res.writeHead(200, { 'content-type': 'text/html' }).end('<script type="importmap">{"imports":{"three":"/build/three.module.js","three/addons/":"/examples/jsm/"}}</script><script type="module" src="/cannon.js"></script>');
    const body = q.url === '/cannon.js' ? await readFile(new URL('cannon.browser.js', here)) : await readFile(join(three, new URL(q.url, 'http://x').pathname));
    res.writeHead(200, { 'content-type': 'text/javascript' }).end(body);
  } catch { res.writeHead(404).end(); }
}).listen(0, '127.0.0.1');
await new Promise((ok) => srv.once('listening', ok));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage();
p.on('pageerror', (e) => console.log(e.message));
p.on('console', (m) => m.type() === 'error' && console.log(m.text()));
await p.goto(`http://127.0.0.1:${srv.address().port}/`);
await p.waitForFunction(() => window.renderCannon);
const url = await p.evaluate(() => renderCannon()), buf = Buffer.from(url.split(',')[1], 'base64');
await mkdir(new URL('../../games/loop-shot/img/', here), { recursive: true });
await writeFile(new URL('../../games/loop-shot/img/cannon.webp', here), buf);
console.log(`cannon.webp: ${Math.round(buf.length / 1024)} KB`);
await b.close();
srv.close();
