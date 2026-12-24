// First Chair: how the trees are made. A fir is a trunk with a few dozen
// boughs on it, and every bough is a picture of needles and settled snow,
// painted here. The whole tree is then photographed from the side, with which
// way each bit of it faces, and from any distance it's that picture you see,
// lit as if it were solid. Bare trees are grown twig by twig.

const rng = (s) => () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return (s >>> 0) / 4294967296; };

// One bough from above, the trunk at the bottom: how light each needle is in
// red, where snow lies in green, and what's needle at all in alpha.
export function bough(S = 256) {
  const R = rng(5), make = () => { const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d', { willReadFrequently: true }); g.scale(S, S); g.lineCap = 'round'; return [c, g]; };
  const [, g] = make(), [, w] = make();
  const spray = (x, y, a, len, n) => {
    const tx = x + Math.sin(a) * len, ty = y - Math.cos(a) * len;
    for (let i = 0; i < n; i++) {
      const t = i / n, px = x + (tx - x) * t, py = y + (ty - y) * t;
      for (const k of [-1, 1]) { const b = a + k * (.55 + R() * .5), l = .05 * (1 - t * .45) * (.7 + R() * .6), v = 70 + R() * 130 + t * 40; g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = .0062 + R() * .004; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.sin(b) * l, py - Math.cos(b) * l); g.stroke(); }
    }
    g.strokeStyle = 'rgb(60,60,60)'; g.lineWidth = .006; g.beginPath(); g.moveTo(x, y); g.lineTo(tx, ty); g.stroke();
  };
  const twigs = [];
  for (let i = 0; i < 26; i++) { const t = .03 + i / 26 * .86, k = i % 2 ? 1 : -1, l = (.43 * Math.sin(Math.min(1, t * 2.6 + .35) * 1.571) * (1 - t * .78) + .05) * (.8 + R() * .35); twigs.push([.5, 1 - t, k * (1.12 - t * .42 + (R() - .5) * .25), l]); }
  for (const [x, y, a, l] of twigs) { spray(x, y, a, l, Math.ceil(l * 90)); for (let q = .3; q < .9; q += .24) for (const k of [-1, 1]) spray(x + Math.sin(a) * l * q, y - Math.cos(a) * l * q, a + k * .62, l * (1 - q) * .55, Math.ceil(l * 34)); }
  spray(.5, 1, 0, .97, 90);
  // Snow sits along the tops of the twigs in soft lumps.
  for (const [x, y, a, l] of [...twigs, [.5, 1, 0, .9]]) for (let q = .06; q < .86; q += .05) {
    const r = (.012 + .024 * R()) * (1.15 - q * .5), v = 120 + R() * 135; w.fillStyle = `rgba(${v},${v},${v},.8)`;
    w.beginPath(); w.ellipse(x + Math.sin(a) * l * q + (R() - .5) * .02, y - Math.cos(a) * l * q + (R() - .5) * .02, r, r * 1.5, a, 0, 7); w.fill();
  }
  const A = g.getImageData(0, 0, S, S), B = w.getImageData(0, 0, S, S).data, D = A.data, o = new Uint8Array(S * S * 4);
  for (let i = 0; i < D.length; i += 4) { const lump = B[i] * B[i + 3] / 255; o[i] = D[i + 3] > 20 ? D[i] : 120; o[i + 1] = lump; o[i + 3] = Math.max(D[i + 3], lump > 60 ? 255 : lump * 3); }
  return o;
}

// Trees stand one metre tall. Where a colour would go they carry the place on
// the picture of a bough, how deep in the shade a point is, and (last) whether
// it's bough or bark.
class Tree {
  constructor() { this.v = []; this.i = []; }
  leaf(p, n, u, v, ao) { this.v.push({ p, n, c: [u, v, ao], t: 1 }); return this.v.length - 1; }
  bark(a, b, r1, r2, n, dark = .7) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, y = d.map((v) => v / l), x0 = Math.abs(y[1]) > .9 ? [1, 0, 0] : [y[2], 0, -y[0]], xl = Math.hypot(...x0), x = x0.map((v) => v / xl), z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], g = [];
    for (let i = 0; i <= n; i++) { const q = i / n * 6.2832, s = Math.sin(q), c = Math.cos(q), m = [0, 1, 2].map((k) => x[k] * s + z[k] * c); for (const [e, r] of [[a, r1], [b, r2]]) { this.v.push({ p: e.map((v, k) => v + m[k] * r), n: m, c: [i / n, e[1], dark], t: 0 }); g.push(this.v.length - 1); } }
    for (let i = 0; i < n; i++) { const k = i * 2; this.i.push(g[k], g[k + 2], g[k + 1], g[k + 2], g[k + 3], g[k + 1]); }
  }
}

function fir(seed, wide, gaps) {
  const s = new Tree(), R = rng(seed), rows = 17;
  s.bark([0, 0, 0], [0, .97, 0], .013, .002, 5);
  for (let j = 0; j < rows; j++) {
    const t = j / (rows - 1), y = .07 + .9 * t ** .92, n = t > .9 ? 3 : t > .7 ? 4 : t > .4 ? 5 : 6, spin = R() * 6.28;
    for (let i = 0; i < n; i++) {
      if (R() < gaps) continue;
      const a = spin + (i + (R() - .5) * .5) / n * 6.2832, reach = (wide * (1 - t) ** .82 + .018) * (.76 + R() * .42), w = reach * (.62 + .1 * R()) + .012;
      const rise = .30 * t * t - .34 + .1 * R(), sa = Math.sin(a), ca = Math.cos(a), sag = reach * (.26 - .2 * t), fold = w * (.42 + .2 * R());
      // Along the middle of the bough, and along its two edges, which hang.
      const P = (q, side) => { const d = reach * q, k = Math.abs(side), h = y + d * rise - sag * q * q - fold * k * (.5 + .5 * q); return [sa * d + ca * w * side, h, ca * d - sa * w * side]; };
      const N = (q, side) => { const m = [sa * (.5 + .4 * q) + ca * side * .75, .62, ca * (.5 + .4 * q) - sa * side * .75], l = Math.hypot(...m); return m.map((v) => v / l); };
      const ao = (q) => .26 + .74 * q ** .8 * (.72 + .28 * t), cuts = t < .75 ? [0, .52, 1] : [0, 1];
      for (const side of [-1, 1]) for (let c = 0; c < cuts.length - 1; c++) {
        const [q0, q1] = [cuts[c], cuts[c + 1]], v = [[q0, 0], [q1, 0], [q1, side], [q0, side]].map(([q, e]) => s.leaf(P(q, e), N(q, e), .5 + e * .5, 1 - q, ao(q) * (1 - Math.abs(e) * .16)));
        s.i.push(v[0], v[1], v[2], v[0], v[2], v[3]);
      }
    }
  }
  // The leader, right at the top.
  for (const a of [0, 1.05, 2.1]) { const c = Math.cos(a) * .02, z = Math.sin(a) * .02, v = [[-1, .9, 1], [1, .9, 1], [1, 1, 0], [-1, 1, 0]].map(([k, y, q]) => s.leaf([c * k * (q ? 1 : .15), y, z * k * (q ? 1 : .15)], [0, .8, .6], .5 + k * .2, q * .7, .95)); s.i.push(v[0], v[1], v[2], v[0], v[2], v[3]); }
  return s;
}

// Aspens and birches: a pale trunk, and branches off branches.
function bare(seed, aspen) {
  const s = new Tree(), R = rng(seed);
  const grow = (p, a, tilt, len, r, deep) => {
    const e = [p[0] + Math.sin(a) * Math.sin(tilt) * len, p[1] + Math.cos(tilt) * len, p[2] + Math.cos(a) * Math.sin(tilt) * len];
    s.bark(p, e, r, r * .55, deep ? 3 : 5, deep > 1 ? .5 : .85);
    if (deep > 2) return;
    const n = deep === 0 ? 0 : deep === 1 ? 5 : 3;
    for (let i = 0; i < n; i++) { const q = .3 + .7 * (i + R() * .6) / n, at = p.map((v, k) => v + (e[k] - v) * q); grow(at, a + (i % 2 ? 1 : -1) * (.5 + R() * .7), Math.max(.12, tilt + (R() - .62) * .7), len * (.5 + R() * .16) * (1.05 - q * .45), r * .5, deep + 1); }
  };
  let p = [0, 0, 0];
  const top = [];
  for (let k = 0; k < 6; k++) { const e = [p[0] + (R() - .5) * .02, (k + 1) / 6 * .93, p[2] + (R() - .5) * .02], r = .0125 * (1 - k / 6.6); s.bark(p, e, r, .0125 * (1 - (k + 1) / 6.6), 5, 1); top.push([p, e]); p = e; }
  const n = 24;
  for (let i = 0; i < n; i++) { const y = (aspen ? .44 : .3) + (i / n) * (aspen ? .52 : .66), k = Math.min(5, Math.floor(y / .93 * 6)), [a, b] = top[k], f = (y - a[1]) / (b[1] - a[1]), at = a.map((v, q) => v + (b[q] - v) * f), l = (.25 * (1 - ((y - .3) / .7) ** 1.6) + .05) * (.75 + R() * .5); grow(at, i * 2.4 + R(), .95 - y * .45 + R() * .2, l, .0052 * (1.15 - y), 1); }
  return s;
}

export const TREES = 3;        // two shapes of fir, and bare ones
export function buildTrees(stage, east) {
  const gl = stage.gl;
  if (!stage.bough) {
    stage.bough = stage.texture(null, 256, 256, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bough(), true);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    stage.addShape('tree0', fir(3, .185, .03)); stage.addShape('tree1', fir(11, .145, .07));
    stage.addShape('tree2w', bare(7, true)); stage.addShape('tree2e', bare(19, false));
  }
  stage.shapes.tree2 = stage.shapes[east ? 'tree2e' : 'tree2w'];
  if (stage.shot === east) return;
  stage.shot = east;
  photograph(stage);
}

// Eight pictures side by side, 256 by 512: each fir from three sides, bare
// trees from two. One sheet for what it's made of and one for which way it faces.
function photograph(stage) {
  const gl = stage.gl, W = 2048, H = 512, u0 = 1.6;
  const fb = gl.createFramebuffer(), rb = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, W, H);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
  gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST);
  const { p, u } = stage.need('shoot');
  for (const sheet of [0, 1]) {
    const t = stage.texture(stage.shots?.[sheet], W, H, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, null, true);
    (stage.shots ||= [])[sheet] = t;
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.viewport(0, 0, W, H);
    sheet ? gl.clearColor(.5, .62, .9, .7) : gl.clearColor(.42, .2, 1, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, stage.bough);
    gl.uniform1i(u.uBough, 0); gl.uniform1f(u.uSheet, sheet);
    for (let c = 0; c < 8; c++) {
      const s = stage.shapes['tree' + (c < 3 ? 0 : c < 6 ? 1 : 2)];
      gl.viewport(c * 256, 0, 256, 512);
      gl.uniform1f(u.uTurn, c * 2.1 + u0);
      gl.bindVertexArray(s.vao);
      gl.drawElements(gl.TRIANGLES, s.n, gl.UNSIGNED_SHORT, 0);
    }
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  }
  gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(fb); gl.deleteRenderbuffer(rb);
  gl.enable(gl.CULL_FACE);
}
