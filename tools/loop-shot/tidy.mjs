// Boiling a picture's colours down.

// How far apart two colours must be to share a picture (as measured by
// colourGap in paint.browser.js): cannons and blocks of different colours
// must never be mistaken for each other.
export const APART = 0.13;

// Fewer colours: any with only a few blocks, any two too alike, and any past
// the picture's allowance are painted over in the nearest colour that stays.
// (A tiny splash that stands out, like an eye, is kept if it can be.)
export function reduce(p, scene, gaps) {
  const cells = p.cells.slice(), max = scene.max || 8;
  const count = () => { const m = new Map(); for (const c of cells) if (c) m.set(c, (m.get(c) || 0) + 1); return m; };
  const swap = (a, b) => { for (let i = 0; i < cells.length; i++) if (cells[i] === a) cells[i] = b; };
  for (;;) {
    const m = count(), all = [...m.keys()];
    if (all.length < 2) break;
    // The pair it would hurt least to join: close in colour, and few blocks to change.
    let best = null, low = Infinity;
    for (const a of all) for (const b of all) {
      if (a === b || m.get(a) > m.get(b)) continue;
      const close = gaps[a][b] < APART, few = m.get(a) < 6;
      const cost = gaps[a][b] * Math.sqrt(m.get(a)) - (close ? 100 : 0) - (few ? 50 : 0);
      if ((close || few || all.length > max) && cost < low) { low = cost; best = [a, b]; }
    }
    if (!best) break;
    swap(...best);
  }
  // Trim empty edges.
  let x0 = p.w, x1 = -1, y0 = p.h, y1 = -1;
  cells.forEach((c, i) => { if (!c) return; const x = i % p.w, y = (i - x) / p.w; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
  const w = x1 - x0 + 1, h = y1 - y0 + 1, out = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push(cells[y * p.w + x]);
  return { w, h, cells: out };
}
