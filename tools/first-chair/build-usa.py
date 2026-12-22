#!/usr/bin/env python3
"""First Chair: the map of the country on the first screen.

  python3 tools/first-chair/build-usa.py states-albers-10m.json

Takes the state outlines from the us-atlas package (US Census Bureau, public
domain), already laid flat with Alaska tucked in below California, makes them
simpler, and writes games/first-chair/js/usa.js along with where each resort
in resorts/index.js goes on the same map."""
import json, math, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.join(HERE, '../../games/first-chair')

t = json.load(open(sys.argv[1]))
(sx, sy), (tx, ty) = t['transform']['scale'], t['transform']['translate']
arcs = []
for a in t['arcs']:
    x = y = 0
    out = []
    for dx, dy in a:
        x += dx; y += dy
        out.append((x * sx + tx, y * sy + ty))
    arcs.append(out)


def thin(p, tol):
    if len(p) < 3:
        return p
    (ax, ay), (bx, by) = p[0], p[-1]
    dx, dy, far, at = bx - ax, by - ay, 0, 0
    l2 = dx * dx + dy * dy
    for i in range(1, len(p) - 1):
        k = max(0, min(1, ((p[i][0] - ax) * dx + (p[i][1] - ay) * dy) / l2)) if l2 else 0
        d = math.hypot(p[i][0] - ax - k * dx, p[i][1] - ay - k * dy)
        if d > far:
            far, at = d, i
    return [p[0], p[-1]] if far <= tol else thin(p[:at + 1], tol)[:-1] + thin(p[at:], tol)


arcs = [thin(a, .55) for a in arcs]          # neighbours share arcs, so borders still meet
states = []
for g in t['objects']['states']['geometries']:
    rings = []
    for poly in (g['arcs'] if g['type'] == 'MultiPolygon' else [g['arcs']]):
        ring = []
        for i in poly[0]:
            a = arcs[i] if i >= 0 else arcs[~i][::-1]
            ring += a[1:] if ring else a
        area = abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1]))) / 2
        if area > 3:
            rings.append([round(v, 1) for p in ring for v in p])
    if rings:
        states.append([g['properties']['name'], rings])


def conic(lon, lat, lon0, lat0, p1, p2, k, x0, y0):
    r = math.radians
    n = (math.sin(r(p1)) + math.sin(r(p2))) / 2
    c = math.cos(r(p1)) ** 2 + 2 * n * math.sin(r(p1))
    rho = lambda a: math.sqrt(c - 2 * n * math.sin(r(a))) / n
    th = n * r(((lon - lon0 + 540) % 360) - 180)
    return x0 + k * rho(lat) * math.sin(th), y0 - k * (rho(lat0) - rho(lat) * math.cos(th))


pins = {}
src = open(os.path.join(GAME, 'resorts/index.js')).read()
for m in re.finditer(r'\{"id".*?\}(?=,\n)', src):
    d = json.loads(m.group(0))
    K = 1300
    if d['state'] == 'AK':
        # Alaska has its own small map; its middle is moved below California.
        x, y = conic(d['lon'], d['lat'], -154, 58.5, 55, 65, K * .35, 487.5 - .307 * K, 305 + .201 * K)
        x0, _ = conic(-156, 58.5, -154, 58.5, 55, 65, K * .35, 0, 0)
        x -= x0
    else:
        x, y = conic(d['lon'], d['lat'], -96, 37.5, 29.5, 45.5, K, 487.5, 305)
        dx, dy = conic(-96.6, 38.7, -96, 37.5, 29.5, 45.5, K, 0, 0)
        x -= dx; y -= dy
    pins[d['id']] = [round(x, 1), round(y, 1)]
with open(os.path.join(GAME, 'js/usa.js'), 'w') as f:
    f.write('// The states, 975 wide and 610 high, and where each resort is on them.\n// Written by tools/first-chair/build-usa.py; outlines from the US Census Bureau.\n')
    f.write('export const STATES = ' + json.dumps(states, separators=(',', ':')) + ';\n')
    f.write('export const PINS = ' + json.dumps(pins, separators=(',', ':')) + ';\n')
print(len(states), 'states', os.path.getsize(os.path.join(GAME, 'js/usa.js')) // 1024, 'KB', pins)
