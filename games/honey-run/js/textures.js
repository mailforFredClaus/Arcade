// Honey Run: everything painted. The surfaces (gravel, bricks, leaves, house
// fronts, graffiti...), the sheet of little pictures the sprites use, the
// clouds and the skyline are all drawn here, once, when the game opens, so
// there isn't an image file in it.
//
// A surface is painted twice: in colour, and as a mask that says how much of
// the colour underneath shows through (white: all of it, so the same bricks
// can be any colour; black: none, for things like windows and posters that
// are already the colour they should be).
//
// (The worker that builds the countryside only needs the lists of names, so
// nothing here touches the page until paintAll() is called.)

export const T = Object.fromEntries([
  'PLAIN', 'GRAVEL', 'GRASS', 'SNOW', 'BRICK', 'STONE', 'WOOD', 'PLASTER', 'ROOF', 'LEAF', 'CORR', 'PAVE', 'PANEL', 'FUR', 'GLASS', 'WATER', 'FIELD',
  'HOUSE', 'FLAT', 'SHOP', 'GRAF', 'GRAF2', 'SIGNS', 'TILES', 'CLOTH',
].map((name, k) => [name, k]));
// How many metres one repeat of each covers.
export const TILE = { [T.GRAVEL]: 2.4, [T.GRASS]: 5, [T.SNOW]: 6, [T.BRICK]: 2, [T.STONE]: 3, [T.WOOD]: 1.6, [T.PLASTER]: 4, [T.ROOF]: 2.4, [T.LEAF]: 1.7, [T.CORR]: 2.2, [T.PAVE]: 2.4, [T.PANEL]: 2.8, [T.FUR]: 0.6, [T.WATER]: 9, [T.FIELD]: 6, [T.HOUSE]: 3, [T.FLAT]: 3, [T.SHOP]: 4, [T.TILES]: 1.6, [T.CLOTH]: 0.5 };
// Where each sign is on the SIGNS surface: [u0, v0, u1, v1].
const cellAt = (k) => [(k % 4) / 4 + 0.004, 1 - (Math.floor(k / 4) + 1) / 4 + 0.004, (k % 4) / 4 + 0.246, 1 - Math.floor(k / 4) / 4 - 0.004];
export const SIGN = { honey: cellAt(0), bakery: cellAt(1), cafe: cellAt(2), books: cellAt(3), flowers: cellAt(4), toys: cellAt(5), wanted: cellAt(6), show: cellAt(7), juice: cellAt(8), arrow: cellAt(9), hive: cellAt(10), face: cellAt(11), clock: cellAt(12), hex: cellAt(13), lit: cellAt(14), sale: cellAt(15) };
export const SHOPS = ['honey', 'bakery', 'cafe', 'books', 'flowers', 'toys', 'juice'];
// The sprites' little pictures.
export const S = { GLOW: 0, TWINKLE: 1, RING: 2, DUST: 3, PETAL: 4, LEAF: 5, FLAKE: 6, BLOB: 7, STREAK: 8, STAR: 9, HEX: 10, NOTE: 11, BOX: 12, SPARK: 13, BANG: 14, RAYS: 15 };

const SIZE = 512, TAU = Math.PI * 2;

export function paintAll() {
  // Dice of its own, so it's painted the same every time.
  let seed = 7;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const between = (a, b) => a + rnd() * (b - a);
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const canvas = (w, h = w) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c.getContext('2d', { willReadFrequently: w === SIZE && h === SIZE });
  };
  const grey = (v, a = 1) => `rgba(${v},${v},${v},${a})`;

  // Soft blotches that join up at the edges, to take the flatness off.
  const cloud = new Float32Array(SIZE * SIZE);
  for (const [cells, amp] of [[4, 0.5], [9, 0.28], [22, 0.14], [64, 0.08]]) {
    const g = Array.from({ length: cells * cells }, rnd);
    for (let y = 0; y < SIZE; y++) {
      const fy = (y / SIZE) * cells, y0 = Math.floor(fy), ky = fy - y0, wy = ky * ky * (3 - 2 * ky), ra = y0 * cells, rb = ((y0 + 1) % cells) * cells;
      for (let x = 0; x < SIZE; x++) {
        const fx = (x / SIZE) * cells, x0 = Math.floor(fx), kx = fx - x0, wx = kx * kx * (3 - 2 * kx), x1 = (x0 + 1) % cells;
        const a = g[ra + x0] + (g[ra + x1] - g[ra + x0]) * wx, b = g[rb + x0] + (g[rb + x1] - g[rb + x0]) * wx;
        cloud[y * SIZE + x] += (a + (b - a) * wy) * amp;
      }
    }
  }

  const layers = [];
  const ctx = canvas(SIZE), mask = canvas(SIZE);
  // Paints surface k. blotch: how uneven it is. (Rows are stored bottom up.)
  function surface(k, blotch, paint) {
    for (const c of [ctx, mask]) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = 1;
      c.fillStyle = '#fff';
      c.fillRect(0, 0, SIZE, SIZE);
    }
    paint(ctx, mask);
    const a = ctx.getImageData(0, 0, SIZE, SIZE).data, b = mask.getImageData(0, 0, SIZE, SIZE).data;
    const out = new Uint8Array(SIZE * SIZE * 4);
    for (let y = 0; y < SIZE; y++) {
      let i = y * SIZE * 4, o = (SIZE - 1 - y) * SIZE * 4;
      for (let x = 0; x < SIZE; x++, i += 4, o += 4) {
        const f = 1 + (cloud[y * SIZE + x] - 0.5) * blotch;
        out[o] = Math.min(255, a[i] * f);
        out[o + 1] = Math.min(255, a[i + 1] * f);
        out[o + 2] = Math.min(255, a[i + 2] * f);
        out[o + 3] = b[i];
      }
    }
    layers[k] = out;
  }
  // Draws something near (x, y) again on the far side, where it runs off an edge.
  function wrap(c, x, y, r, fn) {
    for (const dx of [-SIZE, 0, SIZE]) {
      for (const dy of [-SIZE, 0, SIZE]) {
        if (x + dx < -r || x + dx > SIZE + r || y + dy < -r || y + dy > SIZE + r) continue;
        c.save();
        c.translate(x + dx, y + dy);
        fn(c);
        c.restore();
      }
    }
  }
  const box = (c, x, y, w, h, r, fill) => { c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
  // Paints something in its own colour: on both the picture and the mask.
  const own = (c, m, x, y, w, h, r, fill) => { box(c, x, y, w, h, r, fill); box(m, x, y, w, h, r, '#000'); };
  const wash = (c, x0, y0, x1, y1, ...stops) => {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
    return g;
  };
  const hexagon = (c, x, y, r, turn = Math.PI / 6) => {
    c.beginPath();
    for (let i = 0; i < 6; i++) c.lineTo(x + Math.cos(turn + (i * TAU) / 6) * r, y + Math.sin(turn + (i * TAU) / 6) * r);
    c.closePath();
  };

  surface(T.PLAIN, 0, () => {});

  // Pebbles: each with a lit top edge and a shadow beneath.
  surface(T.GRAVEL, 0.35, (c) => {
    c.fillStyle = grey(160);
    c.fillRect(0, 0, SIZE, SIZE);
    for (let k = 0; k < 950; k++) {
      const r = between(8, 21), v = between(165, 245), sides = 5 + Math.floor(rnd() * 3), turn = rnd() * TAU, wob = Array.from({ length: sides }, () => between(0.75, 1.1));
      const shape = (q, s) => {
        q.beginPath();
        for (let i = 0; i <= sides; i++) {
          const a = turn + (i * TAU) / sides, a2 = turn + ((i - 0.5) * TAU) / sides, w = wob[i % sides] * r * s;
          if (!i) q.moveTo(Math.cos(a) * w, Math.sin(a) * w * 0.8);
          else q.quadraticCurveTo(Math.cos(a2) * w * 1.12, Math.sin(a2) * w * 0.9, Math.cos(a) * w, Math.sin(a) * w * 0.8);
        }
        q.fill();
      };
      wrap(c, rnd() * SIZE, rnd() * SIZE, 30, (q) => {
        q.fillStyle = grey(96, 0.5); q.translate(1.5, 4); shape(q, 1.06); q.translate(-1.5, -4);
        q.fillStyle = grey(v * 0.8); shape(q, 1);
        q.fillStyle = grey(Math.min(255, v * 1.08)); q.translate(-0.6, -2); shape(q, 0.78);
      });
    }
  });

  // Grass: thousands of short blades, and tufts.
  surface(T.GRASS, 0.42, (c) => {
    c.fillStyle = grey(222);
    c.fillRect(0, 0, SIZE, SIZE);
    c.lineCap = 'round';
    for (let k = 0; k < 5200; k++) {
      const l = between(6, 17), lean = between(-6, 6), v = pick([190, 204, 236, 250, 255]);
      wrap(c, rnd() * SIZE, rnd() * SIZE, 20, (q) => {
        q.strokeStyle = grey(v, 0.55);
        q.lineWidth = between(1.4, 3);
        q.beginPath(); q.moveTo(0, 0); q.quadraticCurveTo(0, -l * 0.6, lean, -l); q.stroke();
      });
    }
    for (let k = 0; k < 26; k++) {
      wrap(c, rnd() * SIZE, rnd() * SIZE, 40, (q) => {
        for (let i = -4; i <= 4; i++) {
          q.strokeStyle = grey(i % 2 ? 168 : 255, 0.8); q.lineWidth = 3;
          q.beginPath(); q.moveTo(i * 1.6, 0); q.quadraticCurveTo(i * 2, -12, i * 4.4, -22 + Math.abs(i) * 2); q.stroke();
        }
      });
    }
  });

  surface(T.SNOW, 0.12, (c) => {
    for (let k = 0; k < 40; k++) {
      const r = between(30, 90);
      wrap(c, rnd() * SIZE, rnd() * SIZE, 100, (q) => {
        const g = q.createLinearGradient(0, -r * 0.3, 0, r * 0.3);
        g.addColorStop(0, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(196,212,240,.35)');
        q.fillStyle = g; q.beginPath(); q.ellipse(0, 0, r, r * 0.3, 0, 0, TAU); q.fill();
      });
    }
    for (let k = 0; k < 260; k++) { c.fillStyle = pick(['rgba(255,255,255,.95)', 'rgba(170,195,235,.5)']); c.fillRect(rnd() * SIZE, rnd() * SIZE, 2.5, 2.5); }
  });

  // Bricks: 8 courses of 4, each its own shade, with a lit top edge.
  surface(T.BRICK, 0.22, (c) => {
    c.fillStyle = grey(150);
    c.fillRect(0, 0, SIZE, SIZE);
    const h = SIZE / 10, w = SIZE / 5;
    for (let y = 0; y < 10; y++) for (let x = -1; x < 5; x++) {
      if (y % 2 === 0 && x < 0) continue;
      const v = y % 2 && (x === -1 || x === 4) ? 226 : between(200, 246), x0 = x * w + (y % 2 ? w / 2 : 0);
      box(c, x0 + 3, y * h + 3, w - 6, h - 6, 5, grey(v * 0.86));
      box(c, x0 + 3, y * h + 3, w - 6, h - 11, 5, grey(v));
      c.fillStyle = grey(255, 0.3); c.fillRect(x0 + 8, y * h + 5, w - 18, 3);
      if (rnd() < 0.3) box(c, x0 + between(10, w - 40), y * h + between(12, 28), between(10, 26), 7, 4, grey(v * 0.88));
    }
  });

  // Big cut stones.
  surface(T.STONE, 0.35, (c) => {
    c.fillStyle = grey(140);
    c.fillRect(0, 0, SIZE, SIZE);
    for (const [y, h, xs] of [[0, 128, [0, 200, 330]], [128, 110, [70, 250, 420]], [238, 146, [0, 170, 360]], [384, 128, [100, 290, 400]]]) {
      xs.forEach((x, i) => {
        const x1 = i < xs.length - 1 ? xs[i + 1] : SIZE + xs[0], v = between(206, 240);
        for (const dx of x1 > SIZE ? [0, -SIZE] : [0]) {
          box(c, x + dx + 4, y + 4, x1 - x - 8, h - 8, 12, grey(v * 0.8));
          box(c, x + dx + 4, y + 4, x1 - x - 10, h - 16, 12, grey(v));
          c.strokeStyle = grey(255, 0.45); c.lineWidth = 4;
          c.beginPath(); c.moveTo(x + dx + 16, y + 8); c.lineTo(x1 + dx - 18, y + 8); c.stroke();
        }
      });
    }
    for (let k = 0; k < 70; k++) wrap(c, rnd() * SIZE, rnd() * SIZE, 14, (q) => { q.fillStyle = grey(pick([150, 255]), 0.28); q.beginPath(); q.ellipse(0, 0, between(3, 11), between(2, 6), rnd() * 3, 0, TAU); q.fill(); });
  });

  // Four planks, running along u, with grain, knots and nails.
  surface(T.WOOD, 0.2, (c) => {
    for (let p = 0; p < 4; p++) {
      const y = p * 128, v = [232, 212, 244, 220][p];
      c.fillStyle = grey(v); c.fillRect(0, y, SIZE, 128);
      for (let k = 0; k < 13; k++) {
        const yy = y + 8 + k * 9 + between(-3, 3), a = between(2, 5), ph = rnd() * TAU, n = 1 + Math.floor(rnd() * 2);
        c.strokeStyle = grey(pick([150, 170, 255]), between(0.25, 0.55)); c.lineWidth = between(1.5, 4);
        c.beginPath();
        for (let x = 0; x <= SIZE; x += 16) c.lineTo(x, yy + Math.sin((x / SIZE) * TAU * n + ph) * a);
        c.stroke();
      }
      const kx = between(80, 430);
      for (let r = 16; r > 2; r -= 5) { c.strokeStyle = grey(140, 0.6); c.lineWidth = 2.5; c.beginPath(); c.ellipse(kx, y + 64, r * 1.7, r, 0, 0, TAU); c.stroke(); }
      c.fillStyle = grey(255, 0.5); c.fillRect(0, y + 4, SIZE, 4);
      c.fillStyle = grey(88, 0.85); c.fillRect(0, y + 122, SIZE, 6);
      for (const x of [20, 490]) for (const dy of [34, 94]) { c.fillStyle = grey(95); c.beginPath(); c.arc(x, y + dy, 5, 0, TAU); c.fill(); }
    }
  });

  surface(T.PLASTER, 0.22, (c) => {
    for (let k = 0; k < 90; k++) wrap(c, rnd() * SIZE, rnd() * SIZE, 60, (q) => { q.fillStyle = grey(pick([215, 232]), 0.4); q.beginPath(); q.ellipse(0, 0, between(8, 50), between(4, 18), rnd() * 0.6, 0, TAU); q.fill(); });
  });

  // Roof tiles: overlapping scallops, painted from the eaves up.
  surface(T.ROOF, 0.18, (c) => {
    const n = 8, w = SIZE / n, h = SIZE / 8;
    for (let y = 8; y >= -1; y--) for (let x = -1; x <= n; x++) {
      const x0 = x * w + (y & 1 ? w / 2 : 0), y0 = y * h, v = 205 + ((((x + n) % n) * 37 + ((y + 8) % 8) * 53) % 45);
      c.fillStyle = grey(96); c.beginPath(); c.roundRect(x0, y0 - 20, w, h + 24, [0, 0, 30, 30]); c.fill();
      c.fillStyle = wash(c, 0, y0 - 10, 0, y0 + h, grey(v * 0.72), grey(v), grey(255)); c.beginPath(); c.roundRect(x0 + 2, y0 - 20, w - 4, h + 17, [0, 0, 28, 28]); c.fill();
    }
  });

  // Leaves: dabs from dark underneath to light on top.
  surface(T.LEAF, 0.25, (c) => {
    c.fillStyle = grey(138);
    c.fillRect(0, 0, SIZE, SIZE);
    for (const [n, v, r] of [[260, 170, 26], [260, 208, 23], [210, 238, 20], [110, 255, 16]]) {
      for (let k = 0; k < n; k++) {
        const s = r * between(0.7, 1.15), a = rnd() * TAU;
        wrap(c, rnd() * SIZE, rnd() * SIZE, 34, (q) => {
          q.rotate(a);
          q.fillStyle = grey(90, 0.35); q.beginPath(); q.ellipse(2, 4, s, s * 0.55, 0, 0, TAU); q.fill();
          q.fillStyle = grey(v); q.beginPath(); q.moveTo(-s, 0); q.quadraticCurveTo(0, -s * 0.8, s, 0); q.quadraticCurveTo(0, s * 0.8, -s, 0); q.fill();
          q.strokeStyle = grey(120, 0.3); q.lineWidth = 2; q.beginPath(); q.moveTo(-s * 0.8, 0); q.lineTo(s * 0.8, 0); q.stroke();
        });
      }
    }
  });

  // Corrugated steel: ridges, with a little rust and wear.
  surface(T.CORR, 0.2, (c) => {
    const w = SIZE / 8;
    for (let k = 0; k < 8; k++) {
      c.fillStyle = wash(c, k * w, 0, (k + 1) * w, 0, grey(150), grey(200), grey(255), grey(246), grey(240), grey(190), grey(150));
      c.fillRect(k * w, 0, w + 1, SIZE);
    }
    for (let k = 0; k < 26; k++) wrap(c, rnd() * SIZE, rnd() * SIZE, 40, (q) => { q.fillStyle = 'rgba(150,84,40,.3)'; q.beginPath(); q.ellipse(0, 0, between(2, 8), between(5, 30), 0, 0, TAU); q.fill(); });
  });

  surface(T.PAVE, 0.25, (c) => {
    c.fillStyle = grey(168);
    c.fillRect(0, 0, SIZE, SIZE);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const v = between(222, 250);
      box(c, x * 128 + 3, y * 128 + 3, 122, 122, 7, grey(v * 0.9));
      box(c, x * 128 + 3, y * 128 + 3, 119, 118, 7, grey(v));
      if (rnd() < 0.25) { c.strokeStyle = grey(150, 0.6); c.lineWidth = 2; c.beginPath(); c.moveTo(x * 128 + between(10, 110), y * 128 + 4); c.lineTo(x * 128 + between(10, 110), y * 128 + 60); c.lineTo(x * 128 + between(10, 110), y * 128 + 122); c.stroke(); }
    }
  });

  // Painted steel: panel lines, rivets, a sheen along the top and grime below.
  const panel = (c, dark = 1) => {
    c.fillStyle = grey(240); c.fillRect(0, 0, SIZE, SIZE);
    for (const x of [0, 256]) {
      c.fillStyle = grey(140, 0.6 * dark); c.fillRect(x, 0, 4, SIZE);
      c.fillStyle = grey(255, 0.8); c.fillRect(x + 4, 0, 3, SIZE);
      for (let y = 18; y < SIZE; y += 36.6) { c.fillStyle = grey(130, 0.7 * dark); c.beginPath(); c.arc(x + 16, y + 1.5, 4, 0, TAU); c.fill(); c.fillStyle = grey(255); c.beginPath(); c.arc(x + 15, y, 3, 0, TAU); c.fill(); }
    }
    for (let k = 0; k < 40; k++) { c.strokeStyle = grey(pick([170, 255]), 0.35); c.lineWidth = 2; const x = rnd() * SIZE, y = rnd() * SIZE; c.beginPath(); c.moveTo(x, y); c.lineTo(x + between(-14, 14), y + between(10, 50)); c.stroke(); }
  };
  surface(T.PANEL, 0.16, (c) => panel(c));

  surface(T.FUR, 0.16, (c) => {
    c.fillStyle = grey(232); c.fillRect(0, 0, SIZE, SIZE);
    c.lineCap = 'round';
    for (let k = 0; k < 2600; k++) {
      const l = between(16, 34), v = pick([205, 218, 246, 255]);
      wrap(c, rnd() * SIZE, rnd() * SIZE, 40, (q) => { q.strokeStyle = grey(v, 0.5); q.lineWidth = between(2, 5); q.beginPath(); q.moveTo(0, 0); q.quadraticCurveTo(between(-4, 4), l * 0.5, between(-9, 9), l); q.stroke(); });
    }
  });

  // One pane, with the sky and a streak of light in it.
  surface(T.GLASS, 0, (c, m) => {
    m.fillStyle = grey(90); m.fillRect(0, 0, SIZE, SIZE);
    c.fillStyle = wash(c, 0, 0, 0, SIZE, '#9fd8ff', '#4f8fcb', '#28507f', '#1f3b62'); c.fillRect(0, 0, SIZE, SIZE);
    c.fillStyle = 'rgba(255,255,255,.34)';
    for (const [a, b] of [[60, 190], [230, 275]]) { c.beginPath(); c.moveTo(a + 160, 0); c.lineTo(b + 160, 0); c.lineTo(b - 100, SIZE); c.lineTo(a - 100, SIZE); c.fill(); }
    c.strokeStyle = 'rgba(12,24,48,.75)'; c.lineWidth = 26; c.strokeRect(0, 0, SIZE, SIZE);
  });

  surface(T.WATER, 0.3, (c) => {
    c.fillStyle = grey(206); c.fillRect(0, 0, SIZE, SIZE);
    c.lineCap = 'round';
    for (let k = 0; k < 130; k++) {
      const l = between(18, 70), v = pick([178, 236, 255, 255]);
      wrap(c, rnd() * SIZE, rnd() * SIZE, 80, (q) => { q.strokeStyle = grey(v, 0.7); q.lineWidth = between(3, 7); q.beginPath(); q.moveTo(-l, 0); q.quadraticCurveTo(-l / 2, -11, 0, 0); q.quadraticCurveTo(l / 2, 11, l, 0); q.stroke(); });
    }
  });

  // A field: rows of crops running along v.
  surface(T.FIELD, 0.3, (c) => {
    for (let k = 0; k < 8; k++) {
      c.fillStyle = grey(150); c.fillRect(k * 64, 0, 64, SIZE);
      for (let y = 0; y < SIZE; y += 13) wrap(c, k * 64 + 32 + between(-3, 3), y, 30, (q) => { q.fillStyle = grey(pick([215, 236, 255])); q.beginPath(); q.ellipse(0, 0, 23, 11, between(-0.3, 0.3), 0, TAU); q.fill(); q.fillStyle = grey(120, 0.35); q.beginPath(); q.ellipse(0, 8, 21, 4, 0, 0, TAU); q.fill(); });
    }
  });

  // A house front, one window to a repeat: a sash window with a frame, a
  // sill, shutters and a box of flowers.
  const paneFill = (c, x, y, w, h) => {
    c.fillStyle = wash(c, x, y, x, y + h, '#a9dcfb', '#5b97cd', '#33608f'); c.fillRect(x, y, w, h);
    c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.moveTo(x + w * 0.55, y); c.lineTo(x + w * 0.85, y); c.lineTo(x + w * 0.3, y + h); c.lineTo(x, y + h); c.lineTo(x, y + h * 0.9); c.fill();
  };
  surface(T.HOUSE, 0.14, (c, m) => {
    c.fillStyle = grey(244); c.fillRect(0, 0, SIZE, SIZE);
    // (Lines of render, faintly.)
    for (let y = 0; y < SIZE; y += 64) { c.fillStyle = grey(205, 0.5); c.fillRect(0, y, SIZE, 3); }
    // A band between the floors.
    box(c, 0, 486, SIZE, 26, 0, grey(255)); c.fillStyle = grey(165); c.fillRect(0, 508, SIZE, 4); c.fillRect(0, 482, SIZE, 4);
    const x = 156, y = 96, w = 200, h = 290;
    c.fillStyle = grey(120, 0.3); c.fillRect(x - 14, y + 10, w + 44, h + 50);
    // Shutters take the wall's colour, but darker.
    for (const sx of [x - 92, x + w + 14]) {
      box(c, sx, y - 4, 78, h + 14, 6, grey(116));
      for (let k = 0; k < 11; k++) { box(c, sx + 9, y + 8 + k * 25.5, 60, 15, 3, grey(150)); }
    }
    own(c, m, x - 16, y - 18, w + 32, h + 34, 8, '#fffdf6');
    paneFill(c, x, y, w, h);
    // A curtain each side.
    c.fillStyle = 'rgba(255,248,235,.9)';
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + 74, y); c.quadraticCurveTo(x + 58, y + 120, x, y + 190); c.fill();
    c.beginPath(); c.moveTo(x + w, y); c.lineTo(x + w - 74, y); c.quadraticCurveTo(x + w - 58, y + 120, x + w, y + 190); c.fill();
    c.fillStyle = '#fffdf6'; c.fillRect(x + w / 2 - 6, y, 12, h); c.fillRect(x, y + h * 0.42, w, 12);
    c.fillStyle = 'rgba(20,40,80,.3)'; c.fillRect(x, y, w, 10);
    // The window box.
    own(c, m, x - 26, y + h + 12, w + 52, 34, 6, '#a8683a');
    c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(x - 26, y + h + 38, w + 52, 8);
    for (let k = 0; k < 34; k++) {
      const fx = x - 16 + rnd() * (w + 32), fy = y + h + 12 - between(-6, 26), r = between(8, 14), col = k < 18 ? pick(['#3f9a45', '#5cb84f']) : pick(['#ff5f7e', '#ffd23f', '#ff8fb8', '#ffffff']);
      for (const [q, f] of [[c, col], [m, '#000']]) { q.fillStyle = f; q.beginPath(); q.arc(fx, fy, r, 0, TAU); q.fill(); }
    }
  });

  // A taller, plainer block of flats: a wide window and a little balcony rail.
  surface(T.FLAT, 0.14, (c, m) => {
    c.fillStyle = grey(240); c.fillRect(0, 0, SIZE, SIZE);
    c.fillStyle = grey(255); c.fillRect(0, 0, 34, SIZE); c.fillRect(SIZE - 34, 0, 34, SIZE);
    c.fillStyle = grey(175); c.fillRect(34, 0, 5, SIZE); c.fillRect(SIZE - 39, 0, 5, SIZE);
    c.fillStyle = grey(180); c.fillRect(0, 494, SIZE, 18);
    c.fillStyle = grey(110, 0.35); c.fillRect(82, 96, 366, 330);
    own(c, m, 74, 78, 364, 330, 10, '#f4f6fa');
    for (const [x, w] of [[90, 156], [266, 156]]) { paneFill(c, x, 94, w, 298); c.fillStyle = 'rgba(20,40,80,.32)'; c.fillRect(x, 94, w, 14); }
    c.fillStyle = 'rgba(255,214,140,.9)'; c.fillRect(90, 94, 156, 74);
    c.fillStyle = 'rgba(190,130,60,.5)'; for (let k = 0; k < 6; k++) c.fillRect(90, 104 + k * 12, 156, 3);
    own(c, m, 56, 400, 400, 16, 4, '#3a4663');
    for (let x = 62; x < 452; x += 26) own(c, m, x, 330, 7, 78, 2, '#3a4663');
    own(c, m, 56, 322, 400, 12, 4, '#4d5b7e');
  });

  // A shop front: a door between two lit windows. (Its awning and sign are
  // built on in front.)
  surface(T.SHOP, 0.1, (c, m) => {
    c.fillStyle = grey(236); c.fillRect(0, 0, SIZE, SIZE);
    c.fillStyle = grey(150); c.fillRect(0, 440, SIZE, 72);
    c.fillStyle = grey(200); for (const x of [16, 356]) box(c, x, 452, 140, 46, 5, grey(200));
    const lit = (x, y, w, h) => {
      own(c, m, x - 12, y - 12, w + 24, h + 24, 8, '#fffaf0');
      c.fillStyle = wash(c, 0, y, 0, y + h, '#ffe9b0', '#ffcf7a', '#c98a4a'); c.fillRect(x, y, w, h);
    };
    lit(28, 90, 130, 330); lit(354, 90, 130, 330); lit(192, 60, 128, 440);
    // Things on the shelves.
    for (const x of [28, 354]) for (const y of [190, 296, 412]) {
      c.fillStyle = '#9a5d30'; c.fillRect(x, y, 130, 9);
      for (let k = 0; k < 4; k++) { const col = pick(['#e5533b', '#ffb52e', '#3b9dff', '#5cb84f', '#ff8fb8', '#ffffff', '#8a5fd6']), h = between(26, 56); box(c, x + 8 + k * 31, y - h, 23, h, 7, col); c.fillStyle = 'rgba(255,255,255,.45)'; c.fillRect(x + 12 + k * 31, y - h + 6, 5, h - 14); }
    }
    c.fillStyle = 'rgba(255,255,255,.28)';
    for (const x of [28, 354]) { c.beginPath(); c.moveTo(x + 70, 90); c.lineTo(x + 120, 90); c.lineTo(x + 40, 420); c.lineTo(x, 420); c.lineTo(x, 380); c.fill(); }
    // The door.
    box(c, 192, 60, 128, 440, 0, '#7a4a2a');
    c.fillStyle = wash(c, 0, 84, 0, 360, '#bfe6ff', '#5d95c6'); c.fillRect(212, 84, 88, 250);
    c.fillStyle = 'rgba(255,255,255,.4)'; c.beginPath(); c.moveTo(270, 84); c.lineTo(300, 84); c.lineTo(236, 334); c.lineTo(212, 334); c.fill();
    box(c, 212, 356, 88, 120, 6, '#925a34'); box(c, 296, 344, 14, 34, 6, '#ffd23f'); box(c, 228, 170, 56, 40, 6, '#fffaf0');
    c.fillStyle = '#e5383b'; c.font = '900 22px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('OPEN', 256, 198);
  });

  // Graffiti, on the same painted steel as the wagons, so that the paint
  // round the letters disappears into the wagon's side. Two to a surface.
  const letters = (c, m, text, x, y, size, turn, fill, line, halo) => {
    for (const q of [c, m]) {
      const on = q === c;
      q.save();
      q.translate(x, y); q.rotate(turn); q.textAlign = 'center'; q.textBaseline = 'middle'; q.lineJoin = 'round';
      q.font = `${size}px "Lilita One", Impact, sans-serif`;
      q.lineWidth = size * 0.34; q.strokeStyle = on ? halo : '#000'; q.strokeText(text, 0, 0);
      q.lineWidth = size * 0.17; q.strokeStyle = on ? line : '#000';
      for (let d = 8; d >= 0; d -= 2) q.strokeText(text, d, d);
      q.fillStyle = on ? fill : '#000'; q.fillText(text, 0, 0);
      if (on) { q.globalCompositeOperation = 'source-atop'; q.fillStyle = 'rgba(255,255,255,.35)'; q.save(); q.beginPath(); q.rect(-400, -size * 0.42, 800, size * 0.3); q.clip(); q.fillText(text, 0, 0); q.restore(); }
      q.restore();
    }
  };
  const drips = (c, m, x0, x1, y, col) => { for (let k = 0; k < 7; k++) own(c, m, between(x0, x1), y, between(5, 9), between(16, 60), 4, col); };
  const spray = (c, m, x, y, r, col) => {
    for (const [q, k] of [[c, 1], [m, 0]]) for (let i = 0; i < 3; i++) { q.fillStyle = k ? col : '#000'; q.globalAlpha = 0.5; q.beginPath(); q.arc(x + (i - 1) * r * 0.5, y + (i % 2) * r * 0.2, r * (1 - i * 0.18), 0, TAU); q.fill(); q.globalAlpha = 1; }
  };
  const beeArt = (c, m, x, y, s) => {
    for (const [q, on] of [[c, 1], [m, 0]]) {
      const f = (col) => (on ? col : '#000');
      q.save(); q.translate(x, y); q.scale(s, s); q.rotate(-0.15);
      q.lineWidth = 7; q.strokeStyle = f('#2a1c12');
      for (const [wx, a] of [[-4, -0.5], [16, 0.2]]) { q.fillStyle = f('#e9f7ff'); q.beginPath(); q.ellipse(wx, -34, 14, 25, a, 0, TAU); q.fill(); q.stroke(); }
      q.fillStyle = f('#ffd23f'); q.beginPath(); q.ellipse(0, 0, 42, 29, 0, 0, TAU); q.fill();
      if (on) { q.save(); q.clip(); q.fillStyle = '#2a1c12'; q.fillRect(-2, -40, 13, 80); q.fillRect(22, -40, 12, 80); q.restore(); }
      q.beginPath(); q.ellipse(0, 0, 42, 29, 0, 0, TAU); q.stroke();
      q.fillStyle = f('#fff'); q.beginPath(); q.arc(-22, -6, 10, 0, TAU); q.fill();
      q.fillStyle = f('#2a1c12'); q.beginPath(); q.arc(-24, -5, 5, 0, TAU); q.fill();
      q.lineWidth = 5; q.beginPath(); q.arc(-20, 6, 8, 0.4, 2.4); q.stroke();
      q.restore();
    }
  };
  const bearArt = (c, m, x, y, s) => {
    for (const [q, on] of [[c, 1], [m, 0]]) {
      const f = (col) => (on ? col : '#000');
      const dot = (dx, dy, rx, ry, col, line = 0) => { q.beginPath(); q.ellipse(dx, dy, rx, ry, 0, 0, TAU); if (line) { q.lineWidth = line; q.strokeStyle = f('#fff'); q.stroke(); } q.fillStyle = f(col); q.fill(); };
      q.save(); q.translate(x, y); q.scale(s, s);
      for (const line of [26, 0]) { dot(-52, -52, 24, 24, '#c9803f', line); dot(52, -52, 24, 24, '#c9803f', line); dot(0, 0, 76, 68, '#c9803f', line); }
      dot(-52, -52, 12, 12, '#8f5527'); dot(52, -52, 12, 12, '#8f5527');
      dot(0, 24, 36, 26, '#f3d3a2'); dot(0, 12, 13, 9, '#2a1c12');
      dot(-28, -12, 11, 14, '#fff'); dot(28, -12, 11, 14, '#fff'); dot(-26, -10, 6, 9, '#2a1c12'); dot(30, -10, 6, 9, '#2a1c12');
      q.lineWidth = 6; q.strokeStyle = f('#2a1c12'); q.lineCap = 'round'; q.beginPath(); q.arc(0, 22, 15, 0.3, 2.8); q.stroke();
      q.restore();
    }
  };
  surface(T.GRAF, 0.1, (c, m) => {
    panel(c, 0.7);
    spray(c, m, 250, 130, 104, '#ff5fa8');
    letters(c, m, 'HONEY', 256, 132, 150, -0.06, wash(c, 0, -60, 0, 60, '#fff27a', '#ffb300', '#ff7a1c'), '#5b1d8f', '#ffffff');
    drips(c, m, 80, 430, 190, '#5b1d8f');
    beeArt(c, m, 452, 52, 0.95);
    spray(c, m, 330, 390, 90, '#25d0c0');
    letters(c, m, 'BUZZ!', 322, 392, 142, 0.05, wash(c, 0, -60, 0, 60, '#9affef', '#2fb6ff', '#2a5fe6'), '#1b1f55', '#ffe14d');
    bearArt(c, m, 82, 392, 0.86);
  });
  surface(T.GRAF2, 0.1, (c, m) => {
    panel(c, 0.7);
    spray(c, m, 240, 126, 100, '#7a3cff');
    letters(c, m, 'BEAR', 200, 128, 168, 0.04, wash(c, 0, -60, 0, 60, '#ffd0f0', '#ff4f9e', '#c81f7a'), '#2b0f52', '#8dffcf');
    drips(c, m, 60, 330, 190, '#2b0f52');
    bearArt(c, m, 434, 140, 0.84);
    // Honeycomb, dripping.
    for (let y = 0; y < 4; y++) for (let x = 0; x < 9; x++) {
      if ((x + y * 3) % 5 === 0) continue;
      const hx = 40 + x * 55, hy = 300 + y * 48 + (x % 2 ? 24 : 0);
      for (const [q, a, b] of [[c, pick(['#ffc928', '#ffb000', '#ffe06a']), '#a45a00'], [m, '#000', '#000']]) { hexagon(q, hx, hy, 30, 0); q.fillStyle = a; q.fill(); q.lineWidth = 7; q.strokeStyle = b; q.stroke(); }
    }
    letters(c, m, 'RUN', 256, 392, 170, -0.05, '#ffffff', '#e0245e', '#2a1c12');
  });

  // Signs and posters: 4 x 4 of them, 128 dots square.
  surface(T.SIGNS, 0, (c, m) => {
    m.fillStyle = '#000'; m.fillRect(0, 0, SIZE, SIZE);
    const sign = (k, bg, fn) => {
      c.save(); c.translate((k % 4) * 128, Math.floor(k / 4) * 128);
      c.beginPath(); c.rect(0, 0, 128, 128); c.clip();
      c.fillStyle = bg; c.fillRect(0, 0, 128, 128);
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
      fn(); c.restore();
    };
    const word = (t, y, size, col, line = null, w = 8) => { c.font = `${size}px "Lilita One", Impact, sans-serif`; if (line) { c.lineWidth = w; c.strokeStyle = line; c.strokeText(t, 64, y); } c.fillStyle = col; c.fillText(t, 64, y); };
    // (Shop signs are stretched wide: a word, and dots along the edges.)
    const shop = (k, t, bg, col, line) => sign(k, bg, () => {
      c.strokeStyle = col; c.lineWidth = 5; c.strokeRect(6, 9, 116, 110);
      c.save(); c.translate(64, 66); c.scale(1, 3.1); c.translate(-64, 0); word(t, 0, t.length > 5 ? 25 : 31, col, line, 5); c.restore();
    });
    shop(0, 'HONEY', '#ffb300', '#fffbe6', '#7a3d00');
    shop(1, 'BAKERY', '#e5533b', '#fff3d6', '#7a1f10');
    shop(2, 'CAFE', '#2f8f7a', '#fffbe6', '#0f4a3e');
    shop(3, 'BOOKS', '#3b6fd6', '#fffbe6', '#152f6e');
    shop(4, 'BLOOMS', '#e0569a', '#fff', '#7a1548');
    shop(5, 'TOYS', '#8a5fd6', '#ffe14d', '#3a1a78');
    sign(6, '#f3e0b5', () => {
      c.fillStyle = 'rgba(120,80,30,.25)'; for (let k = 0; k < 30; k++) c.fillRect(rnd() * 128, rnd() * 128, 5, 2);
      word('WANTED', 17, 27, '#5a2f12'); c.fillStyle = '#d9bd84'; c.fillRect(22, 32, 84, 66);
      c.save(); c.translate(64, 70); c.scale(0.36, 0.36);
      for (const [x, y, rx, ry, col] of [[-52, -52, 24, 24, '#a8683a'], [52, -52, 24, 24, '#a8683a'], [0, 0, 76, 68, '#c9803f'], [0, 24, 36, 26, '#f3d3a2'], [0, 12, 13, 9, '#2a1c12'], [-28, -12, 10, 13, '#2a1c12'], [28, -12, 10, 13, '#2a1c12']]) { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill(); }
      c.restore(); word('HONEY THIEF', 111, 18, '#8a2a18');
    });
    sign(7, '#2a1f6b', () => {
      for (let k = 0; k < 12; k++) { c.fillStyle = k % 2 ? '#ff5f7e' : '#ffd23f'; c.beginPath(); c.moveTo(64, 70); c.arc(64, 70, 110, (k * TAU) / 12, ((k + 1) * TAU) / 12); c.fill(); }
      word('BEE', 44, 50, '#fff', '#2a1f6b'); word('SHOW', 90, 44, '#fff', '#2a1f6b');
    });
    shop(8, 'JUICE', '#ff8a1c', '#fff', '#8a3a00');
    sign(9, '#ffd23f', () => { c.fillStyle = '#2b2f3a'; c.beginPath(); c.moveTo(20, 46); c.lineTo(66, 46); c.lineTo(66, 20); c.lineTo(112, 64); c.lineTo(66, 108); c.lineTo(66, 82); c.lineTo(20, 82); c.fill(); });
    sign(10, '#1f8fd0', () => { word('STARLING', 40, 25, '#fff'); word('JUNCTION', 70, 25, '#fff'); c.fillStyle = '#ffd23f'; c.fillRect(10, 92, 108, 8); });
    sign(11, '#fff6dc', () => { hexagon(c, 64, 64, 56, 0); c.fillStyle = '#ffb300'; c.fill(); hexagon(c, 64, 64, 42, 0); c.fillStyle = '#ffe06a'; c.fill(); word('100%', 52, 27, '#7a3d00'); word('HONEY', 80, 24, '#7a3d00'); });
    sign(12, '#ffffff', () => {
      c.strokeStyle = '#22304f'; c.lineWidth = 10; c.beginPath(); c.arc(64, 64, 56, 0, TAU); c.stroke();
      for (let k = 0; k < 12; k++) { const a = (k * TAU) / 12; c.lineWidth = k % 3 ? 3 : 7; c.beginPath(); c.moveTo(64 + Math.cos(a) * 40, 64 + Math.sin(a) * 40); c.lineTo(64 + Math.cos(a) * 48, 64 + Math.sin(a) * 48); c.stroke(); }
      c.lineCap = 'round'; c.lineWidth = 8; c.beginPath(); c.moveTo(64, 64); c.lineTo(46, 40); c.stroke(); c.lineWidth = 6; c.beginPath(); c.moveTo(64, 64); c.lineTo(92, 48); c.stroke();
    });
    sign(13, '#ffc928', () => { for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) { hexagon(c, x * 32, y * 37 + (x % 2 ? 18 : 0), 19, 0); c.fillStyle = (x + y) % 3 ? '#ffb300' : '#ffe06a'; c.fill(); c.lineWidth = 4; c.strokeStyle = '#d98a00'; c.stroke(); } });
    // A lit window, for the night.
    sign(14, '#ffd98a', () => { c.fillStyle = wash(c, 0, 0, 0, 128, '#fff2c0', '#ffc65c'); c.fillRect(0, 0, 128, 128); c.fillStyle = 'rgba(190,110,40,.5)'; c.fillRect(0, 0, 30, 128); c.fillRect(98, 0, 30, 128); c.fillStyle = '#fffdf6'; c.fillRect(60, 0, 8, 128); c.fillRect(0, 54, 128, 8); });
    sign(15, '#e0245e', () => { word('FRESH', 44, 40, '#fff'); word('JARS', 88, 48, '#ffe14d'); });
  });

  // Glazed tiles, for tunnels.
  surface(T.TILES, 0.12, (c) => {
    c.fillStyle = grey(150); c.fillRect(0, 0, SIZE, SIZE);
    for (let y = 0; y < 8; y++) for (let x = -1; x < 4; x++) {
      if (y % 2 === 0 && x < 0) continue;
      const x0 = x * 128 + (y % 2 ? 64 : 0), v = y % 2 && (x < 0 || x === 3) ? 236 : between(222, 250);
      c.fillStyle = wash(c, 0, y * 64, 0, y * 64 + 64, grey(255), grey(v), grey(v * 0.86)); c.beginPath(); c.roundRect(x0 + 2, y * 64 + 2, 124, 60, 6); c.fill();
      c.fillStyle = grey(255, 0.7); c.fillRect(x0 + 12, y * 64 + 9, 60, 6);
    }
  });

  surface(T.CLOTH, 0.12, (c) => {
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { c.fillStyle = grey((x + y) % 2 ? 236 : 255); c.fillRect(x * 16, y * 16, 16, 16); c.fillStyle = grey(210, 0.5); c.fillRect(x * 16, y * 16 + 13, 16, 3); }
  });

  // ---- the sprites' pictures -------------------------------------------------------------

  const sheet = canvas(512).canvas, sc = sheet.getContext('2d');
  sc.clearRect(0, 0, 512, 512);
  const sprite = (k, fn) => { sc.save(); sc.translate((k % 4) * 128 + 64, Math.floor(k / 4) * 128 + 64); sc.beginPath(); sc.rect(-64, -64, 128, 128); sc.clip(); fn(sc); sc.restore(); };
  const halo = (c, r, ...stops) => { const g = c.createRadialGradient(0, 0, 0, 0, 0, r); stops.forEach(([at, col]) => g.addColorStop(at, col)); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); };
  const white = (a) => `rgba(255,255,255,${a})`;
  const starPath = (c, n, r, q, turn = -Math.PI / 2) => { c.beginPath(); for (let k = 0; k < n * 2; k++) { const a = turn + (k * Math.PI) / n, d = k % 2 ? q : r; c.lineTo(Math.cos(a) * d, Math.sin(a) * d); } c.closePath(); };
  sprite(S.GLOW, (c) => halo(c, 62, [0, white(1)], [0.15, white(0.62)], [0.4, white(0.24)], [0.7, white(0.06)], [1, white(0)]));
  sprite(S.TWINKLE, (c) => { c.fillStyle = '#fff'; c.beginPath(); for (let k = 0; k < 4; k++) { const a = (k * TAU) / 4; c.lineTo(Math.cos(a) * 60, Math.sin(a) * 60); c.quadraticCurveTo(0, 0, Math.cos(a + TAU / 4) * 60, Math.sin(a + TAU / 4) * 60); } c.fill(); halo(c, 30, [0, white(1)], [1, white(0)]); });
  sprite(S.RING, (c) => halo(c, 62, [0, white(0)], [0.68, white(0.02)], [0.84, white(0.9)], [0.9, white(0.9)], [1, white(0)]));
  sprite(S.DUST, (c) => { for (const [x, y, r] of [[-18, 8, 30], [16, 12, 32], [0, -14, 32], [24, -10, 22], [-24, -12, 22]]) { c.save(); c.translate(x, y); halo(c, r, [0, white(0.9)], [0.6, white(0.62)], [1, white(0)]); c.restore(); } });
  sprite(S.PETAL, (c) => { c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, 48); c.bezierCurveTo(-46, 16, -34, -44, -8, -44); c.lineTo(0, -30); c.lineTo(8, -44); c.bezierCurveTo(34, -44, 46, 16, 0, 48); c.fill(); });
  sprite(S.LEAF, (c) => { c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -52); c.quadraticCurveTo(44, -8, 0, 44); c.quadraticCurveTo(-44, -8, 0, -52); c.fill(); c.strokeStyle = 'rgba(120,120,120,1)'; c.lineWidth = 4; c.beginPath(); c.moveTo(0, -40); c.lineTo(0, 58); c.stroke(); });
  sprite(S.FLAKE, (c) => { halo(c, 40, [0, white(1)], [0.5, white(0.85)], [1, white(0)]); });
  sprite(S.BLOB, (c) => halo(c, 63, [0, 'rgba(255,255,255,1)'], [0.45, white(0.8)], [0.8, white(0.25)], [1, white(0)]));
  sprite(S.STREAK, (c) => { const g = c.createLinearGradient(0, -62, 0, 62); g.addColorStop(0, white(0)); g.addColorStop(0.5, white(1)); g.addColorStop(1, white(0)); c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, 12, 62, 0, 0, TAU); c.fill(); });
  sprite(S.STAR, (c) => { c.lineJoin = 'round'; starPath(c, 5, 46, 22); c.strokeStyle = 'rgba(150,80,0,1)'; c.lineWidth = 14; c.stroke(); c.fillStyle = '#fff'; c.fill(); });
  sprite(S.HEX, (c) => { hexagon(c, 0, 0, 54, 0); c.lineWidth = 12; c.strokeStyle = '#fff'; c.stroke(); });
  sprite(S.NOTE, (c) => { c.fillStyle = '#fff'; c.beginPath(); c.ellipse(-16, 34, 20, 15, -0.3, 0, TAU); c.fill(); c.fillRect(-2, -42, 8, 76); c.beginPath(); c.moveTo(2, -44); c.quadraticCurveTo(38, -30, 30, 4); c.quadraticCurveTo(26, -16, 2, -18); c.fill(); });
  // The soft dark patch under a wagon: a blurred box.
  sprite(S.BOX, (c) => { c.fillStyle = '#fff'; for (let k = 0; k < 24; k++) { c.globalAlpha = 0.09; const d = k * 1.6; c.beginPath(); c.roundRect(-62 + d, -62 + d, 124 - d * 2, 124 - d * 2, 26 - d * 0.5); c.fill(); } c.globalAlpha = 1; });
  sprite(S.SPARK, (c) => { c.fillStyle = '#fff'; hexagon(c, 0, 0, 34, 0); c.fill(); });
  sprite(S.BANG, (c) => { c.lineJoin = 'round'; starPath(c, 9, 60, 36, 0.2); c.fillStyle = '#fff'; c.fill(); });
  sprite(S.RAYS, (c) => { for (let k = 0; k < 9; k++) { const a = (k * TAU) / 9; const g = c.createRadialGradient(0, 0, 4, 0, 0, 62); g.addColorStop(0, white(0.9)); g.addColorStop(1, white(0)); c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 62, a, a + 0.32); c.fill(); } });

  // ---- the sky ------------------------------------------------------------------------------

  // Red: how light each part of a cloud is. Green: where there is cloud.
  // Blue: stars. (Joined up at its left and right edges.)
  const CW = 1024, CH = 512, clouds = canvas(CW, CH).canvas, cc = clouds.getContext('2d');
  cc.fillStyle = '#000'; cc.fillRect(0, 0, CW, CH);
  cc.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 200; k++) { cc.fillStyle = `rgba(0,0,255,${between(0.3, 1)})`; cc.beginPath(); cc.arc(rnd() * CW, rnd() * CH, between(0.6, 1.7), 0, TAU); cc.fill(); }
  cc.globalCompositeOperation = 'source-over';
  const heap = (x, y, s) => {
    const puffs = [], n = 7 + Math.floor(rnd() * 5);
    for (let k = 0; k < n; k++) { const f = k / (n - 1), bump = Math.sin(f * Math.PI); puffs.push([(f - 0.5) * 210 * s + between(-8, 8), -bump * between(8, 40) * s, (17 + bump * between(16, 32)) * s]); }
    for (const dx of [-CW, 0, CW]) {
      if (x + dx < -260 || x + dx > CW + 260) continue;
      cc.save(); cc.translate(x + dx, y);
      cc.beginPath(); cc.rect(-300, -300, 600, 300 + 17 * s); cc.clip(); // flat underneath
      for (const [px, py, r] of puffs) { cc.fillStyle = 'rgb(40,255,0)'; cc.beginPath(); cc.arc(px, py, r + 1.5, 0, TAU); cc.fill(); }
      for (const [px, py, r] of puffs) { const g = cc.createLinearGradient(0, py - r, 0, py + r); g.addColorStop(0, 'rgb(255,255,0)'); g.addColorStop(0.5, 'rgb(225,255,0)'); g.addColorStop(1, 'rgba(50,255,0,0)'); cc.fillStyle = g; cc.beginPath(); cc.arc(px - r * 0.05, py - r * 0.06, r * 0.95, 0, TAU); cc.fill(); }
      cc.restore();
    }
  };
  for (const [x, y, s] of [[90, 452, 0.45], [330, 440, 0.55], [560, 455, 0.4], [780, 436, 0.6], [960, 460, 0.38], [210, 350, 0.95], [640, 330, 1.15], [900, 300, 0.8], [430, 220, 1.2], [60, 190, 1.05], [800, 150, 1.25]]) heap(x, y, s);

  // Red: far hills. Green: nearer ones, with trees and roofs. Blue: windows.
  const RW = 2048, RH = 128, ridge = canvas(RW, RH).canvas, rc = ridge.getContext('2d');
  rc.fillStyle = '#000'; rc.fillRect(0, 0, RW, RH);
  rc.globalCompositeOperation = 'lighter';
  const hills = (col, base, parts) => {
    rc.fillStyle = col; rc.beginPath(); rc.moveTo(0, RH);
    for (let x = 0; x <= RW; x += 4) { let y = base; for (const [n, a, p] of parts) y += Math.sin((x / RW) * TAU * n + p) * a; rc.lineTo(x, RH - y); }
    rc.lineTo(RW, RH); rc.fill();
  };
  hills('#f00', 62, [[3, 20, 1], [7, 13, 2.2], [13, 7, 0.4], [29, 3, 0]]);
  hills('#0f0', 24, [[5, 9, 0.3], [11, 5, 1.2]]);
  rc.globalCompositeOperation = 'source-over';
  // (Only green is painted now, leaving the far hills behind as they are.)
  rc.globalCompositeOperation = 'lighter';
  rc.fillStyle = '#0f0';
  for (let k = 0; k < 170; k++) { const x = between(20, RW - 20), r = between(5, 13); rc.beginPath(); rc.arc(x, RH - between(22, 36), r, 0, TAU); rc.fill(); }
  for (let k = 0; k < 74; k++) {
    const x = between(20, RW - 60), w = between(12, 30), h = between(36, 74);
    rc.fillStyle = '#0f0'; rc.fillRect(x, RH - h, w, h);
    if (rnd() < 0.6) { rc.beginPath(); rc.moveTo(x - 2, RH - h); rc.lineTo(x + w / 2, RH - h - between(8, 18)); rc.lineTo(x + w + 2, RH - h); rc.fill(); }
    rc.fillStyle = '#00f';
    for (let y = RH - h + 6; y < RH - 26; y += 8) for (let q = x + 3; q < x + w - 4; q += 7) if (rnd() < 0.5) rc.fillRect(q, y, 3, 4);
  }

  return { layers, size: SIZE, sheet, clouds, ridge };
}
