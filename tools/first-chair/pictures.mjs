// Takes each resort's portrait for the home screen, using the game itself.
//   node tools/serve.mjs --port 8123 &
//   node tools/first-chair/pictures.mjs <folder for the PNGs> [resort ids]
// then shrink them to 640 x 360 WebP in games/first-chair/pictures/.
// Needs Playwright, which the arcade itself doesn't.
import { createRequire } from 'node:module';
import { RESORTS } from '../../games/first-chair/resorts/index.js';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');

const [, , out, ...ids] = process.argv, list = ids.length ? RESORTS.filter((r) => ids.includes(r.id)) : RESORTS;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
await p.route(/open-meteo/, (r) => r.fulfill({ status: 503, body: '' }));
await p.goto('http://localhost:8123/games/first-chair/');
await p.waitForFunction('window.firstChair && document.querySelector("#wait.off")');
await p.addStyleTag({ content: 'section, #over, .toast, .wait { display: none !important; }' });
for (const r of list) {
  await p.evaluate(async (r) => {
    const f = window.firstChair;
    Object.assign(f.S.opt, { time: ['abasin', 'crystal', 'telluride'].includes(r.id) ? 'sunset' : 'noon', sky: 'clear', seenMap: true });
    await f.enter(r);
    const m = f.map, view = m.view.bind(m), c = m.cam;
    m.lines = []; m.cables = []; m.free = () => [innerWidth, innerHeight];
    m.home(); m.lines = []; m.cables = [];
    m.go = m.cam = { ...m.cam, pitch: .36, dist: Math.min(5200, m.cam.dist * .8) };
    m.view = (dt) => ({ ...view(dt), map: false, trees: true, eager: true, shift: [0, -.28], fov: .8 });
    f.stage.farTrees = 3200;
    f.stage.light.density *= .5;
  }, r);
  await p.waitForTimeout(2600);
  await p.screenshot({ path: `${out}/${r.id}.png` });
}
await b.close();
