#!/usr/bin/env python3
"""First Chair: turns open map data into the resort files the game skis on.

  python3 tools/first-chair/build-data.py WORKDIR [resort ...]

WORKDIR holds runs.geojson and lifts.geojson from https://openskimap.org
(tiles.openskimap.org/geojson/...), and keeps downloads between goes. Needs
numpy, pillow, rasterio, shapely and duckdb. Each resort becomes one file in
games/first-chair/resorts/, plus index.js, which lists them all.

Where it all comes from:
  trails and lifts   OpenSkiMap / OpenStreetMap contributors (ODbL)
  the ground         Terrain Tiles on AWS (in the US: USGS 3DEP)
  where trees stand  ESA WorldCover 2021 (CC BY 4.0)
  buildings          Overture Maps (ODbL)

A resort file is deflated (raw). Inside: a 4-byte length, that much JSON, then
numbers: the fine heights, the coarse heights, the fine ground cover and the
coarse ground cover. Heights are in quarter metres (coarse: whole metres), each
stored as the difference from what its neighbours suggest, low bytes then high.
"""
import io, json, math, os, re, struct, sys, zlib
from concurrent.futures import ThreadPoolExecutor
from collections import defaultdict
import urllib.request
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../games/first-chair/resorts')
STEP = 12          # metres between fine heights
MARGIN = 420       # metres of fine ground beyond the outermost trail
FAR, FAR_STEP = 44000, 176   # the backdrop: this wide, this coarse

# id: (OpenSkiMap ids, name, town, state)
RESORTS = {
    'gore': (['e1f84d1d'], 'Gore Mountain', 'North Creek', 'NY'),
    'abasin': (['1e281ff3'], 'Arapahoe Basin', 'Dillon', 'CO'),
    'copper': (['0bab3102'], 'Copper Mountain', 'Frisco', 'CO'),
    'eldora': (['a2909bf2'], 'Eldora', 'Nederland', 'CO'),
    'palisades': (['fa7bea0b', '01fc9176'], 'Palisades Tahoe', 'Olympic Valley', 'CA'),
    'heavenly': (['3f61859b'], 'Heavenly', 'South Lake Tahoe', 'CA'),
    'mammoth': (['ba4944ec'], 'Mammoth Mountain', 'Mammoth Lakes', 'CA'),
    'bachelor': (['df0ebcea'], 'Mt. Bachelor', 'Bend', 'OR'),
    'hood': (['482cba0a', 'effda1f2', '4edeb68c', '5e705498'], 'Mt. Hood', 'Government Camp', 'OR'),
    'crystal': (['89f555b5'], 'Crystal Mountain', 'Enumclaw', 'WA'),
    'alyeska': (['aacaa8c5'], 'Alyeska', 'Girdwood', 'AK'),
    'sunvalley': (['b9ec1edd'], 'Sun Valley', 'Ketchum', 'ID'),
    'jackson': (['2b812055'], 'Jackson Hole', 'Teton Village', 'WY'),
    'bigsky': (['d4086b2e'], 'Big Sky', 'Big Sky', 'MT'),
    'snowbird': (['8cbbb46c', '317407e2'], 'Snowbird & Alta', 'Little Cottonwood', 'UT'),
    'parkcity': (['3dad9d62'], 'Park City', 'Park City', 'UT'),
    'vail': (['88a22ba2'], 'Vail', 'Vail', 'CO'),
    'breck': (['27206747'], 'Breckenridge', 'Breckenridge', 'CO'),
    'telluride': (['c036edc5'], 'Telluride', 'Telluride', 'CO'),
    'highlands': (['04694631'], 'Aspen Highlands', 'Aspen', 'CO'),
    'taos': (['8faa21d5'], 'Taos Ski Valley', 'Taos', 'NM'),
    'lutsen': (['952dd748'], 'Lutsen Mountains', 'Lutsen', 'MN'),
    'boyne': (['449aa402'], 'Boyne Mountain', 'Boyne Falls', 'MI'),
    'snowshoe': (['1facaf3d'], 'Snowshoe', 'Snowshoe', 'WV'),
    'camelback': (['f34b05b6'], 'Camelback', 'Tannersville', 'PA'),
    'whiteface': (['d8b3d7d4'], 'Whiteface', 'Wilmington', 'NY'),
    'killington': (['ac774efd'], 'Killington', 'Killington', 'VT'),
    'stowe': (['250dde22'], 'Stowe', 'Stowe', 'VT'),
    'cannon': (['fc60aa08'], 'Cannon Mountain', 'Franconia', 'NH'),
    'sugarloaf': (['ba6f009c'], 'Sugarloaf', 'Carrabassett Valley', 'ME'),
}
# A mountain with several resorts on it: what to call each, in the order above.
AREAS = {'hood': ['Timberline', 'Mt. Hood Meadows', 'Skibowl', 'Cooper Spur']}
# Other places on it worth finding: name, longitude, latitude, metres across / 2.
ALSO = {'hood': [('Summit Pass', -121.7432, 45.3059, 650), ('The summit', -121.7016, 45.3675, 900)]}
# Where runs that belong to no resort count too (west, south, east, north).
LOOSE = {'hood': (-121.80, 45.28, -121.60, 45.42)}
LEVEL = {'novice': 0, 'easy': 0, 'intermediate': 1, 'advanced': 2, 'expert': 3, 'extreme': 3, 'freeride': 3}
NOT_SKI = re.compile(r'hike|hiking|bike|trailhead|walk\b|access road|view trail|uphill|skin ?track|tubing|sledding|snowshoe trail', re.I)
LIFT = {'gondola': 'gondola', 'cable_car': 'tram', 'mixed_lift': 'gondola', 'chair_lift': 'chair', 'funicular': 'tram',
        't-bar': 'drag', 'j-bar': 'drag', 'platter': 'drag', 'drag_lift': 'drag', 'rope_tow': 'drag'}


def lines(path):
    with open(path) as f:
        for line in f:
            if '"iso3166_1Alpha2":"US"' in line:
                yield line.strip().rstrip(',')


def gather(work):
    """Every trail and lift of the chosen resorts, kept in WORKDIR once found."""
    path = os.path.join(work, 'chosen.json')
    had = json.load(open(path)) if os.path.exists(path) else {}
    want = {i: r for r, v in RESORTS.items() if r not in had for i in v[0]}
    if not want:
        return had
    got = had | {r: {'runs': [], 'lifts': []} for r in want.values()}
    loose = {r: b for r, b in LOOSE.items() if r in want.values()}
    for kind in ('runs', 'lifts'):
        for line in lines(os.path.join(work, f'{kind}.geojson')):
            free = loose and kind == 'runs' and '"skiAreas":[]' in line
            if not free and not any(i in line for i in want):
                continue
            f = json.loads(line)
            p = f['properties']
            ids = [a['properties']['id'][:8] for a in p.get('skiAreas') or []]
            if free:
                c = f['geometry']['coordinates']
                while isinstance(c[0], list):
                    c = c[0]
                rs = {r for r, (w, s, e, n) in loose.items() if w < c[0] < e and s < c[1] < n}
            else:
                rs = {want.get(i) for i in ids} - {None}
            for r in rs:
                got[r][kind].append({'g': f['geometry'], 'name': p.get('name'), 'ref': p.get('ref'), 'status': p.get('status'),
                                     'd': p.get('difficulty'), 'uses': p.get('uses'), 'groom': p.get('grooming'), 'glade': p.get('gladed'),
                                     'type': p.get('liftType'), 'occ': p.get('occupancy'), 'in': next((i for i in ids if i in want), None)})
    json.dump(got, open(path, 'w'))
    return got


# ---- the ground -----------------------------------------------------------------

def fetch(url, path):
    if not os.path.exists(path):
        for n in range(4):
            try:
                data = urllib.request.urlopen(url, timeout=40).read()
                break
            except Exception:
                if n == 3:
                    raise
        with open(path + '.part', 'wb') as f:
            f.write(data)
        os.replace(path + '.part', path)
    return path


def merc(lon, lat, z):
    n = 256 * 2 ** z
    return (lon + 180) / 360 * n, (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n


def heights(work, lon, lat, z):
    """The height at every lon/lat (2-D arrays), from terrain tiles at zoom z."""
    px, py = merc(lon, lat, z)
    px, py = px - .5, py - .5
    x0, x1, y0, y1 = (int(v) // 256 for v in (px.min(), px.max() + 1, py.min(), py.max() + 1))
    os.makedirs(os.path.join(work, 'tiles'), exist_ok=True)
    todo = [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]
    with ThreadPoolExecutor(12) as pool:
        paths = list(pool.map(lambda t: fetch(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{t[0]}/{t[1]}.png',
                                              os.path.join(work, 'tiles', f'{z}-{t[0]}-{t[1]}.png')), todo))
    big = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256))
    for (x, y), p in zip(todo, paths):
        a = np.asarray(Image.open(p).convert('RGB')).astype(float)
        big[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    # Average over about a sample's width first, so nothing in between is missed.
    u, v = px - x0 * 256, py - y0 * 256
    wide = max(1, int(round(np.median(np.abs(np.diff(u, axis=1))))))
    if wide > 1:
        c = np.pad(big.cumsum(0).cumsum(1), ((1, 0), (1, 0)))
        h = wide // 2
        yy, xx = np.arange(big.shape[0]), np.arange(big.shape[1])
        t, b = np.clip(yy - h, 0, None), np.clip(yy + h + 1, None, big.shape[0])
        l, r = np.clip(xx - h, 0, None), np.clip(xx + h + 1, None, big.shape[1])
        big = (c[b][:, r] - c[t][:, r] - c[b][:, l] + c[t][:, l]) / ((b - t)[:, None] * (r - l)[None])
    i, j = np.floor(v).astype(int), np.floor(u).astype(int)
    fy, fx = v - i, u - j
    i1, j1 = np.minimum(i + 1, big.shape[0] - 1), np.minimum(j + 1, big.shape[1] - 1)
    return (big[i, j] * (1 - fx) + big[i, j1] * fx) * (1 - fy) + (big[i1, j] * (1 - fx) + big[i1, j1] * fx) * fy


def cover(lon, lat):
    """What covers the ground: 0 open, 1 trees, 2 water (from space, at 10 m)."""
    import rasterio
    from rasterio.windows import Window
    out = np.zeros(lon.shape, np.uint8)
    la0, lo0 = np.floor(lat / 3).astype(int) * 3, np.floor(lon / 3).astype(int) * 3
    for a, o in sorted(set(zip(la0.ravel().tolist(), lo0.ravel().tolist()))):
        name = f"{'N' if a >= 0 else 'S'}{abs(a):02d}{'E' if o >= 0 else 'W'}{abs(o):03d}"
        url = f'/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{name}_Map.tif'
        m = (la0 == a) & (lo0 == o)
        with rasterio.open(url) as src:
            inv = ~src.transform
            c, r = inv.a * lon[m] + inv.c, inv.e * lat[m] + inv.f
            c, r = np.clip(c.astype(int), 0, src.width - 1), np.clip(r.astype(int), 0, src.height - 1)
            c0, r0 = c.min(), r.min()
            w, h = c.max() - c0 + 1, r.max() - r0 + 1
            shrink = max(1, int(max(w, h) // 3000))      # the backdrop doesn't need every pixel
            a2 = src.read(1, window=Window(c0, r0, w, h), out_shape=(h // shrink, w // shrink))
            v = a2[np.minimum((r - r0) // shrink, a2.shape[0] - 1), np.minimum((c - c0) // shrink, a2.shape[1] - 1)]
        out[m] = np.where(v == 10, 1, np.where(v == 80, 2, 0))
    return out


def buildings(work, rid, box):
    path = os.path.join(work, f'buildings-{rid}.json')
    if os.path.exists(path):
        return json.load(open(path))
    import duckdb
    from shapely import wkb
    from shapely.geometry import Polygon
    for k in [k for k in os.environ if k.startswith('AWS_') and 'BUNDLE' not in k]:
        del os.environ[k]      # a public bucket: ask without signing
    db = duckdb.connect()
    db.execute("INSTALL httpfs; LOAD httpfs; INSTALL spatial; LOAD spatial; SET s3_region='us-west-2'; SET threads=8; SET http_retries=6;")
    w, s, e, n = box
    rel = os.environ.get('OVERTURE', '2026-12-16.0')
    rows = db.execute(f"""SELECT ST_AsWKB(geometry), height, num_floors, names.primary
        FROM read_parquet('s3://overturemaps-us-west-2/release/{rel}/theme=buildings/type=building/*')
        WHERE bbox.xmin > {w} AND bbox.xmax < {e} AND bbox.ymin > {s} AND bbox.ymax < {n}""").fetchall()
    out = []
    for g, h, fl, name in rows:
        p = wkb.loads(bytes(g))
        if p.geom_type == 'MultiPolygon':
            p = max(p.geoms, key=lambda q: q.area)
        r = p.minimum_rotated_rectangle
        if r.geom_type == 'Polygon':
            out.append([list(r.exterior.coords)[:4], h, fl, name])
    json.dump(out, open(path, 'w'))
    return out


# ---- trails ---------------------------------------------------------------------

def thin(pts, tol):
    """Douglas-Peucker on (x, z)."""
    if len(pts) < 3:
        return pts
    (ax, az), (bx, bz) = pts[0], pts[-1]
    dx, dz = bx - ax, bz - az
    l2 = dx * dx + dz * dz
    far, at = 0, 0
    for i in range(1, len(pts) - 1):
        px, pz = pts[i][0] - ax, pts[i][1] - az
        t = max(0, min(1, (px * dx + pz * dz) / l2)) if l2 else 0
        d = math.hypot(px - t * dx, pz - t * dz)
        if d > far:
            far, at = d, i
    if far <= tol:
        return [pts[0], pts[-1]]
    return thin(pts[:at + 1], tol)[:-1] + thin(pts[at:], tol)


def join(parts):
    """Pieces of one trail put end to end wherever one starts where another stops."""
    parts = [list(p) for p in parts]
    near = lambda a, b: math.hypot(a[0] - b[0], a[1] - b[1]) < 22
    going = True
    while going:
        going = False
        for i in range(len(parts)):
            js = [j for j in range(len(parts)) if j != i and near(parts[i][-1], parts[j][0])]
            if js:
                j = max(js, key=lambda k: len(parts[k]))
                parts[i] = parts[i] + parts[j][1:]
                parts.pop(j)
                going = True
                break
    return parts


def pack16(a):
    """Heights as differences from what the neighbours suggest, low bytes then high."""
    a = a.astype(np.int64)
    p = np.zeros_like(a)
    p[1:, 1:] = a[1:, :-1] + a[:-1, 1:] - a[:-1, :-1]
    p[0, 1:] = a[0, :-1]
    p[1:, 0] = a[:-1, 0]
    d = a - p
    z = np.where(d >= 0, d * 2, -d * 2 - 1).astype('<u2').ravel()
    return (z & 255).astype(np.uint8).tobytes() + (z >> 8).astype(np.uint8).tobytes()


def build(work, rid, got):
    ids, name, town, state = RESORTS[rid]
    runs, areas, lifts = [], [], []
    seen = set()
    for r in got['runs']:
        nm = (r['name'] or '').strip()
        if r['status'] != 'operating' or 'downhill' not in (r['uses'] or []) or NOT_SKI.search(nm):
            continue
        key = json.dumps(r['g']['coordinates'][:2])
        if key in seen:
            continue
        seen.add(key)
        (runs if r['g']['type'] == 'LineString' else areas).append(r)
    for l in got['lifts']:
        if l['status'] == 'operating' and l['g']['type'] == 'LineString' and l['type'] in LIFT:
            lifts.append(l)
    pts = np.array([c[:2] for f in runs + lifts for c in f['g']['coordinates']])
    lo, hi = pts.min(0), pts.max(0)
    lon0, lat0 = (lo + hi) / 2
    # Some are down under two names at once: keep the one another piece uses.
    names = {(r['name'] or '').strip() for r in runs}
    for r in runs if rid in AREAS else []:
        last = (r['name'] or '').split(', ')[-1].strip()
        if ', ' in (r['name'] or '') and last in names:
            r['name'] = last
    # A name that two of the resorts both use says which one it means.
    if rid in AREAS:
        whose = defaultdict(set)
        for r in runs:
            if r.get('in') and r['name']:
                whose[r['name'].strip()].add(r['in'])
        for r in runs:
            if len(whose[(r['name'] or '').strip()]) > 1 and r.get('in'):
                r['name'] = f"{r['name'].strip()} ({AREAS[rid][ids.index(r['in'])].replace('Mt. Hood ', '')})"
    kx, kz = 111320 * math.cos(math.radians(lat0)), 110990
    W = (hi[0] - lo[0]) * kx + 2 * MARGIN
    D = (hi[1] - lo[1]) * kz + 2 * MARGIN
    nx, nz = int(W // STEP) + 1, int(D // STEP) + 1
    X, Z = np.meshgrid((np.arange(nx) - (nx - 1) / 2) * STEP, (np.arange(nz) - (nz - 1) / 2) * STEP)
    lon, lat = lon0 + X / kx, lat0 - Z / kz
    H = heights(work, lon, lat, 14)
    C = cover(lon, lat)
    fn = FAR // FAR_STEP + 1
    fx, fz = np.meshgrid((np.arange(fn) - (fn - 1) / 2) * FAR_STEP, (np.arange(fn) - (fn - 1) / 2) * FAR_STEP)
    FH = heights(work, lon0 + fx / kx, lat0 - fz / kz, 11)
    FC = cover(lon0 + fx / kx, lat0 - fz / kz)
    base = float(math.floor(min(H.min(), FH.min())))

    def at(x, z):
        u, v = x / STEP + (nx - 1) / 2, z / STEP + (nz - 1) / 2
        i, j = min(max(int(u), 0), nx - 2), min(max(int(v), 0), nz - 2)
        a, b = u - i, v - j
        return (H[j, i] * (1 - a) + H[j, i + 1] * a) * (1 - b) + (H[j + 1, i] * (1 - a) + H[j + 1, i + 1] * a) * b
    xz = lambda c: ((c[0] - lon0) * kx, -(c[1] - lat0) * kz)

    # Trails: pieces of the same name and level put together, drawn downhill.
    groups = defaultdict(list)
    for r in runs:
        p = [xz(c) for c in r['g']['coordinates']]
        if at(*p[0]) < at(*p[-1]) - 3:
            p.reverse()
        nm = (r['name'] or '').strip()
        groups[(nm, LEVEL.get(r['d'], 1) if nm == '' else None)].append((p, r))
    out = []
    for (nm, _), items in groups.items():
        # A name keeps the level most of its length has.
        by = defaultdict(float)
        for p, r in items:
            by[LEVEL.get(r['d'], 1)] += len(p)
        lv = max(by, key=by.get)
        glade = any(r['glade'] for _, r in items) or bool(re.search(r'glade(?! trail)|trees|woods|forest\b', nm, re.I))
        groom = any((r['groom'] or '') not in ('', 'backcountry', 'mogul') for _, r in items)
        mogul = any((r['groom'] or '') == 'mogul' for _, r in items)
        for p in join([p for p, _ in items]):
            q = thin(p, 2.5)
            length = sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(q, q[1:]))
            if length < 25:
                continue
            out.append({'n': nm, 'd': lv, 'f': (1 if glade else 0) | (2 if groom else 0) | (4 if mogul else 0),
                        'p': [round(v) for c in q for v in c]})
    out.sort(key=lambda r: (r['n'] == '', r['n'], -len(r['p'])))

    ls = []
    for l in lifts:
        p = [xz(c) for c in l['g']['coordinates']]
        if at(*p[0]) > at(*p[-1]):
            p.reverse()
        q = thin(p, 1.5)
        if sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(q, q[1:])) < 90:
            continue
        ls.append({'n': (l['name'] or '').strip() or 'Lift', 'k': LIFT[l['type']], 'o': l['occ'] or 0, 'p': [round(v, 1) for c in q for v in c]})
    ls.sort(key=lambda l: l['n'])

    # Buildings near a trail or a lift, biggest first, as boxes.
    near = np.array([(r['p'][i], r['p'][i + 1]) for r in out for i in range(0, len(r['p']), 2)] + [(l['p'][i], l['p'][i + 1]) for l in ls for i in range(0, len(l['p']), 2)], float)
    bs = []
    box = (lon0 - (W / 2 - 40) / kx, lat0 - (D / 2 - 40) / kz, lon0 + (W / 2 - 40) / kx, lat0 + (D / 2 - 40) / kz)
    for ring, h, fl, bn in buildings(work, rid, box):
        c = [xz(p) for p in ring]
        cx, cz = sum(p[0] for p in c) / 4, sum(p[1] for p in c) / 4
        a, b = math.hypot(c[1][0] - c[0][0], c[1][1] - c[0][1]), math.hypot(c[2][0] - c[1][0], c[2][1] - c[1][1])
        turn = math.atan2(c[1][1] - c[0][1], c[1][0] - c[0][0])
        if a < b:
            a, b, turn = b, a, turn + math.pi / 2
        if b < 4 or a * b < 45:
            continue
        d = np.hypot(near[:, 0] - cx, near[:, 1] - cz).min()
        if d > 420:
            continue
        tall = h or (fl * 3.2 if fl else 0) or (5 if a * b < 160 else 8 if a * b < 500 else 12)
        bs.append((a * b / (1 + d / 120), [round(cx), round(cz), round(a), round(b), round(math.degrees(turn) % 180), round(min(tall, 34))]))
    bs = [b for _, b in sorted(bs, key=lambda t: -t[0])[:420]]

    top = max(max(at(r['p'][i], r['p'][i + 1]) for i in range(0, len(r['p']), 2)) for r in out)
    low = min(min(at(r['p'][i], r['p'][i + 1]) for i in range(0, len(r['p']), 2)) for r in out)
    miles = lambda r: sum(math.hypot(r['p'][i + 2] - r['p'][i], r['p'][i + 3] - r['p'][i + 1]) for i in range(0, len(r['p']) - 2, 2))
    head = {'id': rid, 'name': name, 'town': town, 'state': state, 'lat': round(float(lat0), 5), 'lon': round(float(lon0), 5),
            'step': STEP, 'nx': nx, 'nz': nz, 'base': base, 'far': FAR_STEP, 'fn': fn, 'top': round(top), 'low': round(low),
            'runs': out, 'lifts': ls, 'homes': bs}
    if rid in AREAS:
        # The middle of each resort on the mountain, and how far it reaches.
        head['areas'] = []
        also = [(n, *xz((o, a)), r) for n, o, a, r in ALSO.get(rid, [])]
        for i, an in zip(ids, AREAS[rid]):
            c = np.array([xz(c) for f in lifts if f.get('in') == i for c in f['g']['coordinates']])
            c = np.array([p for p in c if all(math.hypot(p[0] - x, p[1] - z) > r for _, x, z, r in also)])
            a, b = c.min(0), c.max(0)
            head['areas'].append({'n': an, 'x': round(float(a[0] + b[0]) / 2), 'z': round(float(a[1] + b[1]) / 2), 'r': round(max(500, float(np.hypot(*(b - a))) / 2))})
        head['areas'] += [{'n': n, 'x': round(x), 'z': round(z), 'r': r} for n, x, z, r in also]
    js = json.dumps(head, separators=(',', ':'), ensure_ascii=False).encode()
    raw = struct.pack('<I', len(js)) + js + pack16(np.round((H - base) * 4)) + pack16(np.round(FH - base)) + C.tobytes() + FC.tobytes()
    z = zlib.compressobj(9, zlib.DEFLATED, -15, 9)
    data = z.compress(raw) + z.flush()
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, f'{rid}.bin'), 'wb') as f:
        f.write(data)
    named = len({r['n'] for r in out if r['n']})
    print(f"{rid:11} {nx}x{nz} {len(data) // 1024:4} KB  trails {named} ({len(out)} lines) lifts {len(ls)} homes {len(bs)} top {top:.0f} vert {top - low:.0f} trees {(C == 1).mean():.0%}", flush=True)
    return {k: head[k] for k in ('id', 'name', 'town', 'state', 'lat', 'lon', 'top', 'low')} | {
        'trails': named, 'lifts': len(ls), 'km': round(sum(miles(r) for r in out if r['n']) / 1000),
        'mix': [len({r['n'] for r in out if r['n'] and r['d'] == d}) for d in range(4)], 'kb': len(data) // 1024}


def main():
    work = sys.argv[1]
    pick = sys.argv[2:] or list(RESORTS)
    got = gather(work)
    note = lambda r: os.path.join(work, f'index-{r}.json')     # one each, so several can be built at once
    for rid in pick:
        row = build(work, rid, got[rid])
        json.dump(row, open(note(rid), 'w'))
    rows = [json.load(open(note(r))) for r in RESORTS if os.path.exists(note(r))]
    with open(os.path.join(OUT, 'index.js'), 'w') as f:
        f.write('// Every resort in the game. Written by tools/first-chair/build-data.py.\n')
        f.write('export const RESORTS = [\n' + ''.join('  ' + json.dumps(r, ensure_ascii=False) + ',\n' for r in rows) + '];\n')
    print('total', sum(r['kb'] for r in rows), 'KB')


main()
