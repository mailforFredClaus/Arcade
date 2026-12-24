// First Chair: opens a resort file (see tools/first-chair/build-data.py, which
// writes them). Heights come out in metres above the resort's own zero.

function heights(b, at, n, w, scale) {
  const out = new Float32Array(n), v = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const z = b[at + i] | (b[at + n + i] << 8);
    let p = z & 1 ? -((z + 1) >> 1) : z >> 1;
    const x = i % w;
    if (i >= w && x) p += v[i - 1] + v[i - w] - v[i - w - 1];
    else if (x) p += v[i - 1];
    else if (i >= w) p += v[i - w];
    v[i] = p;
    out[i] = p * scale;
  }
  return out;
}

export function unpack(buf) {
  const b = new Uint8Array(buf);
  const len = new DataView(b.buffer, b.byteOffset).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + len)));
  const n = head.nx * head.nz, f = head.fn * head.fn;
  let at = 4 + len;
  const H = heights(b, at, n, head.nx, 0.25);
  const FH = heights(b, (at += 2 * n), f, head.fn, 1);
  const C = b.slice((at += 2 * f), at + n);
  const FC = b.slice(at + n, at + n + f);
  return { ...head, H, FH, C, FC };
}

export async function loadResort(id) {
  const res = await fetch(new URL(`../resorts/${id}.bin`, import.meta.url));
  if (!res.ok) throw new Error(`Couldn't open ${id}`);
  const open = res.body.pipeThrough(new DecompressionStream('deflate-raw'));
  return unpack(await new Response(open).arrayBuffer());
}
