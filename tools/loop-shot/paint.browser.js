// Runs in a browser page: draws a scene large, then boils it down to blocks.
// window.paintScene(scene, svgs, palette) -> { w, h, cells }
(() => {
  const K = 14; // drawn at this many pixels to a block
  const TAU = Math.PI * 2;
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  function lab(r, g, b) {
    r = lin(r); g = lin(g); b = lin(b);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  }
  // Colour counts for more than lightness: a shaded red should stay red.
  const gap = (a, b) => Math.sqrt(0.75 * (a[0] - b[0]) ** 2 + 1.7 * (a[1] - b[1]) ** 2 + 1.7 * (a[2] - b[2]) ** 2);
  const imgs = new Map();
  function load(name, svg) {
    if (!imgs.has(name)) imgs.set(name, new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('bad picture ' + name)); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); }));
    return imgs.get(name);
  }
  // A steady random number for a pair of whole numbers.
  const noise = (x, y, k = 0) => { let n = Math.imul(x + 31 * k + 7, 374761393) ^ Math.imul(y + 13 * k + 3, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };

  // Backgrounds, block by block: (x, y, w, h, colours, options) -> colour number (0 = open floor).
  const BACK = {
    open: () => 0,
    plain: (x, y, w, h, c) => c[0],
    // One colour giving way to the next in a scatter of specks.
    fade: (x, y, w, h, c, o) => { const k = (o.dir === 'h' ? (x + 0.5) / w : (y + 0.5) / h) * c.length - 0.5, i = Math.floor(k), t = (k - i - 0.5) * 1.5 + 0.5; return c[Math.max(0, Math.min(c.length - 1, i + (noise(x, y, 21) < t ? 1 : 0)))]; },
    // Bands of sky, each edge stepped so it isn't a ruler line.
    bands: (x, y, w, h, c, o) => { const wob = Math.round(1.3 * Math.sin((x + (o.phase || 0)) * (o.freq || 0.55)) + 0.7 * Math.sin(x * 1.3 + 2)); const v = (y + wob + 0.5) / h; let i = 0; const at = o.at || c.map((_, k) => (k + 1) / c.length); while (i < c.length - 1 && v > at[i]) i++; return c[i]; },
    rays: (x, y, w, h, c, o) => { const cx = (o.cx ?? 0.5) * w, cy = (o.cy ?? 0.5) * h, n = o.n || 12; let a = Math.atan2(y + 0.5 - cy, x + 0.5 - cx) / TAU + 1 + (o.turn || 0) / n; return c[Math.floor(a * n + 1e-6) % c.length]; },
    checks: (x, y, w, h, c, o) => { const s = o.s || 4; return c[(Math.floor((x + (o.dx || 0)) / s) + Math.floor((y + (o.dy || 0)) / s)) % c.length]; },
    stripes: (x, y, w, h, c, o) => { const s = o.s || 3, k = o.dir === 'v' ? x : o.dir === 'h' ? y : o.dir === '/' ? x + y : x - y + 400; return c[Math.floor(k / s) % c.length]; },
    zig: (x, y, w, h, c, o) => { const p = o.p || 6, s = o.s || 3; const t = Math.abs(((x + 1) % (2 * p)) - p); return c[Math.floor((y + t + 60) / s) % c.length]; },
    diamonds: (x, y, w, h, c, o) => { const p = o.p || 8; const a = (x + (o.dx || 0)) % p - (p - 1) / 2, b = (y + (o.dy || 0)) % p - (p - 1) / 2; return Math.abs(a) + Math.abs(b) < p * 0.36 ? c[1 + (Math.floor((x + (o.dx || 0)) / p) + Math.floor((y + (o.dy || 0)) / p)) % (c.length - 1)] : c[0]; },
    dots: (x, y, w, h, c, o) => { const p = o.p || 6, row = Math.floor(y / p), xx = x + (row % 2 ? p >> 1 : 0), a = xx % p - (p - 1) / 2, b = y % p - (p - 1) / 2; return a * a + b * b < (o.r || 1.7) ** 2 ? c[1 + (Math.floor(xx / p) + row * 2) % (c.length - 1)] : c[0]; },
    plus: (x, y, w, h, c, o) => { const p = o.p || 7, row = Math.floor(y / p), xx = x + (row % 2 ? p >> 1 : 0), a = xx % p - (p >> 1), b = y % p - (p >> 1); return Math.abs(a) + Math.abs(b) <= 1 ? c[1 + (Math.floor(xx / p) + row) % (c.length - 1)] : c[0]; },
    gingham: (x, y, w, h, c, o) => { const s = o.s || 3, a = Math.floor(x / s) % 2, b = Math.floor(y / s) % 2; return a && b ? c[2] : a || b ? c[1] : c[0]; },
    waves: (x, y, w, h, c, o) => { const s = o.s || 4; return c[Math.floor((y + 1.6 * Math.sin((x + (o.phase || 0)) * 0.7) + 40) / s) % c.length]; },
    scales: (x, y, w, h, c, o) => { const p = o.p || 6, r = p * 0.58; for (let k = Math.floor(y / (p / 2)) + 2; k >= 0; k--) { const cy = k * (p / 2), cx = (k % 2 ? p / 2 : 0); const a = ((x + 0.5 - cx) % p + p) % p - p / 2; const b = y + 0.5 - cy; if (b <= 0 && a * a + b * b < r * r) return c[k % c.length]; } return c[0]; },
    bricks: (x, y, w, h, c, o) => { const row = Math.floor(y / 3), xx = x + (row % 2) * 3; return y % 3 === 2 || xx % 6 === 5 ? c[0] : c[1 + Math.floor(noise(Math.floor(xx / 6), row, 5) * (c.length - 1))]; },
    rings: (x, y, w, h, c, o) => { const a = x + 0.5 - (o.cx ?? 0.5) * w, b = y + 0.5 - (o.cy ?? 0.5) * h; return c[Math.floor(Math.sqrt(a * a + b * b) / (o.s || 3)) % c.length]; },
    swirl: (x, y, w, h, c, o) => { const a = x + 0.5 - (o.cx ?? 0.5) * w, b = y + 0.5 - (o.cy ?? 0.5) * h, d = Math.sqrt(a * a + b * b); return c[Math.floor(((Math.atan2(b, a) / TAU + 1 + d * (o.k || 0.035)) * (o.n || 6)) + 60) % c.length]; },
    camo: (x, y, w, h, c, o) => { const s = o.s || 0.5; const v = Math.sin(x * s + 1.7 * Math.sin(y * s * 0.7 + 1)) + Math.sin(y * s * 1.1 + 1.3 * Math.sin(x * s * 0.8 + 2)); return c[v > 0.65 ? 0 : v > -0.6 ? 1 : 2 % c.length]; },
    confetti: (x, y) => { const k = noise(x >> 1, y >> 1, 9); return k < 0.16 ? 3 : k < 0.32 ? 5 : k < 0.46 ? 8 : k < 0.58 ? 14 : 1; },
    quilt: (x, y, w, h, c, o) => { const s = o.s || 6, i = Math.floor(x / s), j = Math.floor(y / s), a = x % s, b = y % s, k = (i + j) % 2; return (k ? a + b < s - 0.5 : a > b) ? c[(i * 2 + j) % c.length] : c[(i + j * 2 + 1 + (c.length > 2 ? 1 : 0)) % c.length]; },
  };

  // Shapes laid over the background, sizes in blocks (x, y from the top left).
  function shape(g, s, W, H, P) {
    const col = typeof s.c === 'number' ? P[s.c] : s.c;
    g.fillStyle = col; g.strokeStyle = col;
    g.beginPath();
    if (s.t === 'disc') g.arc(s.x, s.y, s.r, 0, TAU);
    else if (s.t === 'ell') g.ellipse(s.x, s.y, s.rx, s.ry, s.a || 0, 0, TAU);
    else if (s.t === 'rect') g.rect(s.x, s.y, s.w, s.h);
    else if (s.t === 'poly') s.p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    else if (s.t === 'cloud') { g.arc(s.x, s.y, s.r, 0, TAU); g.moveTo(s.x + s.r, s.y); g.arc(s.x + s.r * 1.1, s.y - s.r * 0.55, s.r * 1.15, 0, TAU); g.moveTo(s.x + s.r * 3, s.y); g.arc(s.x + s.r * 2.3, s.y, s.r, 0, TAU); g.rect(s.x, s.y - 0.2, s.r * 2.3, s.r + 0.2); }
    else if (s.t === 'hill') { g.moveTo(-1, H + 1); for (let x = -1; x <= W + 1; x += 0.5) g.lineTo(x, s.y + s.amp * Math.sin(x * s.f + (s.ph || 0)) + (s.amp2 || 0) * Math.sin(x * s.f * 2.3 + 1)); g.lineTo(W + 1, H + 1); }
    else if (s.t === 'peak') { g.moveTo(s.x - s.w / 2, s.y); g.lineTo(s.x, s.y - s.h); g.lineTo(s.x + s.w / 2, s.y); }
    else if (s.t === 'star') { g.rect(Math.floor(s.x), Math.floor(s.y) - 1, 1, 3); g.rect(Math.floor(s.x) - 1, Math.floor(s.y), 3, 1); }
    else if (s.t === 'bits') s.rows.forEach((row, j) => [...row].forEach((q, i) => { if (q === 'x') g.rect(Math.floor(s.x) + i, Math.floor(s.y) + j, 1, 1); }));
    else if (s.t === 'dot') g.rect(Math.floor(s.x), Math.floor(s.y), s.s || 1, s.s || 1);
    if (s.t === 'line') { g.lineWidth = s.lw; g.lineCap = 'round'; g.moveTo(s.p[0][0], s.p[0][1]); for (const q of s.p.slice(1)) g.lineTo(q[0], q[1]); g.stroke(); } else g.fill();
    if (s.t === 'star') { g.fillStyle = P[s.mid || s.c]; g.fillRect(Math.floor(s.x), Math.floor(s.y), 1, 1); }
  }

  window.paintScene = async (scene, svgs, P) => {
    const { w, h } = scene, cv = document.createElement('canvas');
    cv.width = w * K; cv.height = h * K;
    const g = cv.getContext('2d', { willReadFrequently: true });
    const labs = P.map((c) => c && lab(parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)));
    const cells = new Uint8Array(w * h);
    const [bk, bc, bo] = scene.back || ['open'];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cells[y * w + x] = BACK[bk](x, y, w, h, bc || [], bo || {});
    // Each thing in turn is drawn by itself and boiled down, so its edges
    // are its own and don't blur into what's behind.
    const cache = new Map();
    const nearest = (r, gg, b, only) => {
      const key = (r >> 2) << 12 | (gg >> 2) << 6 | (b >> 2);
      let v = only ? undefined : cache.get(key);
      if (v === undefined) { const l = lab(r, gg, b); let best = 1e9; for (let i = 1; i < P.length; i++) { if (only && !only.includes(i)) continue; const d = gap(l, labs[i]); if (d < best) { best = d; v = i; } } if (!only) cache.set(key, v); }
      return v;
    };
    for (const it of scene.items || []) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, cv.width, cv.height);
      if (it.e) {
        const img = await load(it.e, svgs[it.e]);
        g.translate(it.x * K, it.y * K);
        if (it.a) g.rotate((it.a * Math.PI) / 180);
        if (it.flip) g.scale(-1, 1);
        const s = it.s * K, sh = (it.sh || it.s) * K;
        g.drawImage(img, -s / 2, -sh / 2, s, sh);
      } else { g.scale(K, K); shape(g, it, w, h, P); }
      g.setTransform(1, 0, 0, 1, 0, 0);
      const d = g.getImageData(0, 0, cv.width, cv.height).data, votes = new Float32Array(P.length), solid = new Uint8Array(w * h), now = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        votes.fill(0);
        let cover = 0;
        for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) {
          const p = ((y * K + j) * w * K + x * K + i) * 4, a = d[p + 3];
          if (a < 128) continue;
          cover++;
          let c = nearest(d[p], d[p + 1], d[p + 2], it.only);
          if (it.map && it.map[c]) c = it.map[c];
          votes[c] += it.boost && it.boost[c] ? it.boost[c] : 1;
        }
        if (cover < K * K * (it.cover || 0.5)) continue;
        let top = 0;
        for (let c = 1; c < P.length; c++) if (votes[c] > votes[top]) top = c;
        now[y * w + x] = top;
        solid[y * w + x] = 1;
      }
      for (let i = 0; i < now.length; i++) if (solid[i]) cells[i] = now[i];
      // An outline round it, so it stands out from what's behind.
      if (it.line) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (solid[y * w + x]) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h && solid[yy * w + xx]) { cells[y * w + x] = it.line; break; } }
      }
    }
    // Light and shade: [colour, shade, how deep] turns that much of a colour's
    // lower right edge, where it meets bare floor, into the shade. A depth
    // below zero does the upper left edge, for the light.
    for (const [c, to, deep] of scene.shade || []) {
      const was = cells.slice(), step = deep < 0 ? -1 : 1, bare = (x, y) => x < 0 || y < 0 || x >= w || y >= h || !was[y * w + x];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (was[y * w + x] !== c) continue;
        for (let k = 1; k <= Math.abs(deep); k++) {
          if (bare(x + k * step, y + k * step) || (k <= Math.abs(deep) * 0.7 && (bare(x + k * step, y) || bare(x, y + k * step)))) { cells[y * w + x] = to; break; }
        }
      }
    }
    return { w, h, cells: Array.from(cells) };
  };
  window.colourGap = (P, a, b) => { const f = (c) => lab(parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)); return gap(f(P[a]), f(P[b])); };
})();
