#!/usr/bin/env python3
"""Build the game's map of the whole of Hungary from an OpenStreetMap extract (.osm.pbf).

Usage: python3 -I build_country.py hungary.osm.pbf ../../assets/map/hu
Data: (c) OpenStreetMap contributors, ODbL. Source: download.bbbike.org/osm/planet/sub-planet-daily/europe-east.osm.pbf,
cut to Hungary with `osmium extract --strategy simple -b 16.0,45.68,23.0,48.65`.

Same projection as build_map.py (metres, x east, z south, origin near Deák tér). Output:
  hu.json       border, counties, lakes, rivers, forests, built-up areas, railways, settlements (with population)
  roads.json    the national road network (motorway .. tertiary) split at junctions, for routing and drawing
  st/<i>_<j>.json.txt  town streets (residential, unclassified, living street) per 10 km chunk, outside Budapest
  bld/<i>_<j>.bin.txt  buildings per 5 km chunk outside Budapest, same Int16 format as the Budapest map
"""
import sys, os, json, math, struct, base64
from collections import defaultdict
import osmium
from shapely.geometry import Polygon, MultiPolygon, LineString, Point, box
from shapely.ops import unary_union, transform
from shapely.prepared import prep
from shapely import wkb

LAT0, LON0 = 47.4975, 19.0546
KX = math.cos(math.radians(LAT0)) * 111320.0
KZ = 110540.0
def proj(lon, lat): return ((lon - LON0) * KX, -(lat - LAT0) * KZ)
BS, BW, BN, BE = 47.345, 18.92, 47.615, 19.34          # the detailed Budapest map covers this
BX0, BZ1 = proj(BW, BS); BX1, BZ0 = proj(BE, BN)
def in_bp(x, z): return BX0 <= x <= BX1 and BZ0 <= z <= BZ1
ROAD = {'motorway': 0, 'motorway_link': 0, 'trunk': 1, 'trunk_link': 1, 'primary': 2, 'primary_link': 2,
        'secondary': 3, 'secondary_link': 3, 'tertiary': 4, 'tertiary_link': 4}
STREET = {'residential', 'unclassified', 'living_street'}
STC, BLC = 10000, 5000
def q(v): return int(round(v))

def enc(coords):
    pts = [(q(x), q(z)) for x, z in coords]
    if len(pts) > 1 and pts[0] == pts[-1]: pts = pts[:-1]
    flat, px, pz = [], 0, 0
    for x, z in pts: flat += [x - px, z - pz]; px, pz = x, z
    return flat

def polys_of(g):
    if isinstance(g, Polygon): return [g]
    return [p for p in getattr(g, 'geoms', []) if isinstance(p, Polygon)]

def rings(g, tol, minarea, clip=None):
    out = []
    if clip is not None: g = g.intersection(clip)
    g = g.simplify(tol, preserve_topology=True)
    for p in polys_of(g):
        if p.area < minarea: continue
        out.append([enc(p.exterior.coords)] + [enc(r.coords) for r in p.interiors if Polygon(r).area > minarea])
    return out

def dp(pts, tol):
    if len(pts) < 3: return pts
    return list(LineString(pts).simplify(tol, preserve_topology=False).coords)

class H(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.fab = osmium.geom.WKBFactory()
        self.border = None; self.counties = []; self.water = []; self.forest = []; self.urban = []
        self.rivers = []; self.rail = []; self.places = []; self.ways = []; self.nodeuse = defaultdict(int)
        self.streets = defaultdict(list); self.bld = defaultdict(list)

    def node(self, n):
        t = n.tags.get('place')
        if t in ('city', 'town', 'village') and 'name' in n.tags:
            x, z = proj(n.location.lon, n.location.lat)
            try: pop = int(str(n.tags.get('population', '0')).replace(' ', '').split(';')[0])
            except ValueError: pop = 0
            self.places.append([q(x), q(z), n.tags['name'], t, pop])

    def way(self, w):
        hw = w.tags.get('highway')
        if hw in ROAD or hw in STREET:
            try: pts = [proj(n.location.lon, n.location.lat) for n in w.nodes]; ids = [n.ref for n in w.nodes]
            except osmium.InvalidLocationError: return
            if len(pts) < 2: return
            if hw in STREET:
                if in_bp(*pts[0]) and in_bp(*pts[-1]): return
                g = dp(pts, 4)
                i, j = int(g[0][0] // STC), int(g[0][1] // STC)
                self.streets[(i, j)].append((w.tags.get('name', ''), g))
                return
            flags = (1 if w.tags.get('bridge') not in (None, 'no') else 0) | (2 if w.tags.get('tunnel') not in (None, 'no') else 0) \
                | (4 if w.tags.get('oneway') == 'yes' or hw in ('motorway', 'motorway_link') or w.tags.get('junction') == 'roundabout' else 0)
            name = w.tags.get('name', '') or w.tags.get('ref', '')
            ref = w.tags.get('ref', '')
            self.ways.append((ROAD[hw], name, ref, flags, ids, pts))
            for i in ids: self.nodeuse[i] += 1
            self.nodeuse[ids[0]] += 1; self.nodeuse[ids[-1]] += 1
            return
        ww = w.tags.get('waterway')
        if ww in ('river', 'canal') and w.tags.get('tunnel') in (None, 'no'):
            try: pts = [proj(n.location.lon, n.location.lat) for n in w.nodes]
            except osmium.InvalidLocationError: return
            self.rivers.append((1 if ww == 'river' else 0, w.tags.get('name', ''), pts))
            return
        if w.tags.get('railway') == 'rail' and w.tags.get('usage') in ('main', 'branch', None) and w.tags.get('service') is None:
            try: pts = [proj(n.location.lon, n.location.lat) for n in w.nodes]
            except osmium.InvalidLocationError: return
            self.rail.append(pts)

    def area(self, a):
        t = a.tags
        if 'building' in t and t.get('building') != 'no':
            try: ring = next(iter(a.outer_rings()))
            except StopIteration: return
            pts = [proj(n.lon, n.lat) for n in ring]
            if len(pts) < 4: return
            cx = sum(p[0] for p in pts) / len(pts); cz = sum(p[1] for p in pts) / len(pts)
            if in_bp(cx, cz): return
            self.bld[(int(cx // BLC), int(cz // BLC))].append(pts[:-1])
            return
        kind = None
        if t.get('boundary') == 'administrative' and t.get('admin_level') in ('2', '6'): kind = 'adm'
        elif t.get('natural') == 'water' or t.get('landuse') in ('reservoir', 'basin'): kind = 'w'
        elif t.get('landuse') == 'forest' or t.get('natural') == 'wood': kind = 'f'
        elif t.get('landuse') in ('residential', 'industrial', 'commercial', 'retail'): kind = 'u'
        if not kind: return
        try: g = wkb.loads(self.fab.create_multipolygon(a), hex=True)
        except Exception: return
        g = transform(lambda x, y, z=None: proj(x, y), g)
        if not g.is_valid: g = g.buffer(0)
        if kind == 'adm':
            name = t.get('name', '')
            if t.get('admin_level') == '2' and name in ('Magyarország', 'Hungary'): self.border = g
            elif t.get('admin_level') == '6' and 'megye' in name or name == 'Budapest': self.counties.append((name, g))
            return
        if kind == 'w' and g.area > 150000: self.water.append(g)
        elif kind == 'f' and g.area > 250000: self.forest.append(g.simplify(40))
        elif kind == 'u' and g.area > 8000:
            c = g.representative_point()
            if not in_bp(c.x, c.y): self.urban.append(g.simplify(12))

def main(src, out):
    os.makedirs(os.path.join(out, 'st'), exist_ok=True); os.makedirs(os.path.join(out, 'bld'), exist_ok=True)
    h = H()
    h.apply_file(src, locations=True, idx='flex_mem')
    print('ways', len(h.ways), 'places', len(h.places), 'border', h.border is not None, 'counties', len(h.counties), file=sys.stderr)
    HU = h.border
    near = prep(HU.buffer(4000)); far = HU.buffer(30000)
    inside = lambda x, z: near.contains(Point(x, z))

    # ---- national roads ----
    names, nidx = [''], {'': 0}
    nodes, nodeid, edges = [], {}, []
    def nid(osm, p):
        if osm not in nodeid: nodeid[osm] = len(nodes); nodes.append((q(p[0]), q(p[1])))
        return nodeid[osm]
    for cls, name, ref, flags, ids, pts in h.ways:
        label = name if not ref or name == ref else f'{name} ({ref})'
        if label not in nidx: nidx[label] = len(names); names.append(label)
        start = 0
        for i in range(1, len(ids)):
            if i == len(ids) - 1 or h.nodeuse[ids[i]] > 1:
                seg = pts[start:i + 1]
                if inside(*seg[0]) or inside(*seg[-1]):
                    a, b = nid(ids[start], pts[start]), nid(ids[i], pts[i])
                    if a != b or len(seg) > 2:
                        g = dp(seg, 6)
                        L = sum(math.hypot(g[k][0] - g[k - 1][0], g[k][1] - g[k - 1][1]) for k in range(1, len(g)))
                        mid = enc(g[1:-1]) if len(g) > 2 else []
                        if mid: mid[0] -= nodes[a][0]; mid[1] -= nodes[a][1]
                        edges.append([a, b, cls, nidx[label], flags, q(L), mid])
                start = i
    flatn, px, pz = [], 0, 0
    for x, z in nodes: flatn += [x - px, z - pz]; px, pz = x, z
    with open(os.path.join(out, 'roads.json'), 'w') as f:
        json.dump({'names': names, 'nodes': flatn, 'edges': edges}, f, separators=(',', ':'), ensure_ascii=False)
    print('roads', len(nodes), 'nodes', len(edges), 'edges', file=sys.stderr)

    # ---- layers ----
    hu = {'origin': [LAT0, LON0], 'attribution': '© OpenStreetMap-közreműködők (ODbL)'}
    hu['border'] = rings(HU, 60, 1e6)
    b = HU.bounds; hu['bbox'] = [q(b[0]), q(b[1]), q(b[2]), q(b[3])]
    hu['counties'] = [{'name': n, 'poly': rings(g, 150, 1e7), 'x': q(g.representative_point().x), 'z': q(g.representative_point().y)} for n, g in h.counties if HU.contains(g.representative_point())]
    hu['water'] = rings(unary_union(h.water), 30, 150000, far)
    hu['forest'] = rings(unary_union(h.forest), 80, 400000, far)
    hu['urban'] = rings(unary_union(h.urban), 15, 6000, far)
    rv = []
    for big, name, pts in h.rivers:
        g = dp(pts, 25)
        if len(g) > 1 and (inside(*g[0]) or inside(*g[-1])): rv.append([big, name, enc(g)])
    hu['rivers'] = rv
    hu['rail'] = [enc(dp(p, 25)) for p in h.rail if inside(*p[0]) or inside(*p[-1])]
    hu['places'] = sorted([p for p in h.places if HU.contains(Point(p[0], p[1]))], key=lambda p: -p[4])
    with open(os.path.join(out, 'hu.json'), 'w') as f: json.dump(hu, f, separators=(',', ':'), ensure_ascii=False)

    # ---- town streets per chunk ----
    sidx = []
    for (i, j), lst in h.streets.items():
        nm, ni, ls = [''], {'': 0}, []
        for name, g in lst:
            if not (inside(*g[0]) or inside(*g[-1])): continue
            if name not in ni: ni[name] = len(nm); nm.append(name)
            ls.append([ni[name]] + enc(g))
        if not ls: continue
        with open(os.path.join(out, 'st', f'{i}_{j}.json.txt'), 'w') as f: json.dump({'names': nm, 'lines': ls}, f, separators=(',', ':'), ensure_ascii=False)
        sidx.append([i, j, len(ls)])
    # ---- buildings per chunk ----
    bidx = []
    for (i, j), ps in h.bld.items():
        ox, oz = i * BLC, j * BLC
        arr = [0]
        for pts in ps:
            if len(pts) > 6:
                pts = list(Polygon(pts).simplify(0.8).exterior.coords)[:-1] if Polygon(pts).is_valid else pts
            ip = [(q(x - ox), q(z - oz)) for x, z in pts]
            if len(ip) < 3 or len(ip) > 400 or any(abs(v) > 32000 for xy in ip for v in xy): continue
            if not inside(ip[0][0] + ox, ip[0][1] + oz): continue
            arr.append(len(ip)); px, pz = 0, 0
            for x, z in ip: arr += [x - px, z - pz]; px, pz = x, z
            arr[0] += 1
            if arr[0] >= 32767: break
        if arr[0] == 0: continue
        with open(os.path.join(out, 'bld', f'{i}_{j}.bin.txt'), 'w') as f: f.write(base64.b64encode(struct.pack(f'<{len(arr)}h', *arr)).decode())
        bidx.append([i, j, arr[0]])
    with open(os.path.join(out, 'index.json'), 'w') as f: json.dump({'st': STC, 'stChunks': sidx, 'bld': BLC, 'bldChunks': bidx}, f, separators=(',', ':'))
    print('street chunks', len(sidx), 'building chunks', len(bidx), 'buildings', sum(c[2] for c in bidx), file=sys.stderr)

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
