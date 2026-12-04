#!/usr/bin/env python3
"""Build the game's 2D Budapest map from an OpenStreetMap extract (.osm.pbf).

Usage: python3 build_map.py Budapest.osm.pbf ../../assets/map
Data: (c) OpenStreetMap contributors, ODbL. Source extract: download.bbbike.org/osm/bbbike/Budapest/

Output (coordinates in metres, x east, z south, origin near Deák tér):
  base.json   water, green, landuse, rail polylines, districts, place labels, bridges
  roads.json  road network split at junctions: nodes + edges (class, name, flags, geometry)
  bld/<i>_<j>.bin.txt  (base64 text, so any static host serves it) building footprints per 3 km chunk, Int16 little-endian:
                   [count, (n, x0, z0, dx1, dz1, ...)*] relative to the chunk corner
"""
import base64
import sys, os, json, math, struct
from collections import defaultdict
import osmium
from shapely.geometry import Polygon, MultiPolygon, LineString, box
from shapely.ops import unary_union
from shapely import wkb

LAT0, LON0 = 47.4975, 19.0546
KX = math.cos(math.radians(LAT0)) * 111320.0
KZ = 110540.0
S, W, N, E = 47.345, 18.92, 47.615, 19.34
def proj(lon, lat): return ((lon - LON0) * KX, -(lat - LAT0) * KZ)
X0, Z1 = proj(W, S); X1, Z0 = proj(E, N)
CLIP = box(X0, Z0, X1, Z1)
CH = 3000  # building chunk size (m)

ROAD = {'motorway': 0, 'motorway_link': 0, 'trunk': 1, 'trunk_link': 1, 'primary': 2, 'primary_link': 2,
        'secondary': 3, 'secondary_link': 3, 'tertiary': 4, 'tertiary_link': 4,
        'residential': 5, 'unclassified': 5, 'living_street': 5, 'road': 5, 'service': 6, 'pedestrian': 7}
GREEN = {('leisure', 'park'): 'park', ('leisure', 'garden'): 'park', ('leisure', 'golf_course'): 'park', ('leisure', 'pitch'): 'pitch',
         ('leisure', 'stadium'): 'pitch', ('landuse', 'forest'): 'wood', ('natural', 'wood'): 'wood', ('natural', 'scrub'): 'wood',
         ('landuse', 'grass'): 'grass', ('landuse', 'meadow'): 'grass', ('natural', 'grassland'): 'grass', ('landuse', 'recreation_ground'): 'park',
         ('landuse', 'cemetery'): 'cemetery', ('amenity', 'grave_yard'): 'cemetery', ('landuse', 'allotments'): 'grass',
         ('landuse', 'farmland'): 'farm', ('landuse', 'orchard'): 'farm', ('landuse', 'vineyard'): 'farm', ('natural', 'heath'): 'grass'}
LANDUSE = {'residential': 'res', 'industrial': 'ind', 'commercial': 'com', 'retail': 'com', 'railway': 'rail', 'construction': 'ind',
           'brownfield': 'ind', 'garages': 'ind', 'military': 'ind'}

def q(v): return int(round(v))

class H(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.water, self.green, self.land, self.bld = [], defaultdict(list), defaultdict(list), []
        self.ways = []  # roads: (cls, name, flags, [node ids], [coords])
        self.rail = []; self.places = []; self.districts = []; self.bridges = defaultdict(list)
        self.nodeuse = defaultdict(int)
        self.fab = osmium.geom.WKBFactory()

    def node(self, n):
        t = n.tags.get('place')
        if t in ('suburb', 'quarter', 'neighbourhood', 'island') and 'name' in n.tags:
            x, z = proj(n.location.lon, n.location.lat)
            if CLIP.contains(LineString([(x, z), (x + 1, z)])): self.places.append([q(x), q(z), n.tags['name'], t])

    def way(self, w):
        hw = w.tags.get('highway')
        if hw in ROAD:
            if hw == 'service' and w.tags.get('service') in ('parking_aisle', 'driveway', 'drive-through'): return
            if w.tags.get('access') in ('private', 'no') and hw == 'service': return
            try: pts = [proj(n.location.lon, n.location.lat) for n in w.nodes]; ids = [n.ref for n in w.nodes]
            except osmium.InvalidLocationError: return
            flags = (1 if w.tags.get('bridge') not in (None, 'no') else 0) | (2 if w.tags.get('tunnel') not in (None, 'no') else 0) \
                | (4 if w.tags.get('oneway') == 'yes' or hw in ('motorway', 'motorway_link') or w.tags.get('junction') == 'roundabout' else 0)
            name = w.tags.get('name', '')
            self.ways.append((ROAD[hw], name, flags, ids, pts))
            for i in ids: self.nodeuse[i] += 1
            self.nodeuse[ids[0]] += 1; self.nodeuse[ids[-1]] += 1
            if flags & 1 and name and ('híd' in name.lower()): self.bridges[name] += pts
            return
        rw = w.tags.get('railway')
        if rw in ('rail', 'tram', 'light_rail', 'narrow_gauge') and w.tags.get('tunnel') in (None, 'no'):
            try: pts = [proj(n.location.lon, n.location.lat) for n in w.nodes]
            except osmium.InvalidLocationError: return
            self.rail.append((0 if rw != 'tram' else 1, pts))

    def area(self, a):
        tags = a.tags
        kind = None
        if 'building' in tags and tags.get('building') != 'no': kind = ('b', None)
        elif tags.get('natural') == 'water' or tags.get('waterway') == 'riverbank' or tags.get('landuse') in ('reservoir', 'basin') or tags.get('leisure') == 'swimming_pool' and False: kind = ('w', None)
        else:
            for k in ('leisure', 'landuse', 'natural', 'amenity'):
                v = tags.get(k)
                if (k, v) in GREEN: kind = ('g', GREEN[(k, v)]); break
            if not kind and tags.get('landuse') in LANDUSE: kind = ('l', LANDUSE[tags['landuse']])
            if not kind and tags.get('boundary') == 'administrative' and tags.get('admin_level') == '9': kind = ('d', None)
        if not kind: return
        try: g = wkb.loads(self.fab.create_multipolygon(a), hex=True)
        except Exception: return
        g = proj_geom(g)
        if not g.is_valid: g = g.buffer(0)
        if not g.intersects(CLIP): return
        if kind[0] == 'b': self.bld.append(g)
        elif kind[0] == 'w': self.water.append(g)
        elif kind[0] == 'g': self.green[kind[1]].append(g)
        elif kind[0] == 'l': self.land[kind[1]].append(g)
        else: self.districts.append((tags.get('name', ''), g))

def proj_geom(g):
    from shapely.ops import transform
    return transform(lambda x, y, z=None: proj(x, y), g)

def rings(g, tol, minarea):
    """Polygons -> list of [outer, holes...] rings as flat int lists (delta-encoded)."""
    out = []
    g = g.intersection(CLIP).simplify(tol, preserve_topology=True)
    polys = [g] if isinstance(g, Polygon) else [p for p in getattr(g, 'geoms', []) if isinstance(p, Polygon)]
    for p in polys:
        if p.area < minarea: continue
        rs = [enc(p.exterior.coords)] + [enc(r.coords) for r in p.interiors if Polygon(r).area > minarea]
        out.append(rs)
    return out

def enc(coords):
    pts = [(q(x), q(z)) for x, z in coords]
    if len(pts) > 1 and pts[0] == pts[-1]: pts = pts[:-1]
    flat, px, pz = [], 0, 0
    for x, z in pts: flat += [x - px, z - pz]; px, pz = x, z
    return flat

def merged(gs, tol, minarea):
    if not gs: return []
    u = unary_union([g.buffer(0) for g in gs])
    return rings(u, tol, minarea)

def dp_line(pts, tol):
    if len(pts) < 3: return pts
    ls = LineString(pts).simplify(tol, preserve_topology=False)
    return list(ls.coords)

def main(src, out):
    os.makedirs(os.path.join(out, 'bld'), exist_ok=True)
    h = H()
    h.apply_file(src, locations=True, idx='flex_mem')
    print('ways', len(h.ways), 'bld', len(h.bld), 'water', len(h.water), 'districts', len(h.districts), file=sys.stderr)

    # ---- roads: split at junctions, keep edges inside the clip box ----
    names, nidx = [''], {'': 0}
    nodes, nodeid = [], {}
    edges = []
    def nid(osm, p):
        if osm not in nodeid: nodeid[osm] = len(nodes); nodes.append((q(p[0]), q(p[1])))
        return nodeid[osm]
    for cls, name, flags, ids, pts in h.ways:
        if name not in nidx: nidx[name] = len(names); names.append(name)
        start = 0
        for i in range(1, len(ids)):
            if i == len(ids) - 1 or h.nodeuse[ids[i]] > 1:
                seg = pts[start:i + 1]
                if any(X0 <= x <= X1 and Z0 <= z <= Z1 for x, z in seg):
                    a, b = nid(ids[start], pts[start]), nid(ids[i], pts[i])
                    if a != b or len(seg) > 2:
                        g = dp_line(seg, 1.5)
                        L = sum(math.hypot(g[k][0] - g[k - 1][0], g[k][1] - g[k - 1][1]) for k in range(1, len(g)))
                        mid = enc(g[1:-1]) if len(g) > 2 else []
                        if mid: mid[0] -= nodes[a][0]; mid[1] -= nodes[a][1]
                        edges.append([a, b, cls, nidx[name], flags, q(L), mid])
                start = i
    flatn = []
    px = pz = 0
    for x, z in nodes: flatn += [x - px, z - pz]; px, pz = x, z
    with open(os.path.join(out, 'roads.json'), 'w') as f:
        json.dump({'names': names, 'nodes': flatn, 'edges': edges}, f, separators=(',', ':'), ensure_ascii=False)
    print('roads', len(nodes), 'nodes', len(edges), 'edges', file=sys.stderr)

    # ---- base layers ----
    base = {'origin': [LAT0, LON0], 'bbox': [q(X0), q(Z0), q(X1), q(Z1)], 'attribution': '© OpenStreetMap contributors (ODbL)'}
    base['water'] = merged(h.water, 2, 400)
    base['green'] = {k: merged(v, 3, 600) for k, v in h.green.items()}
    base['land'] = {k: merged(v, 4, 2000) for k, v in h.land.items()}
    base['rail'] = [[t, enc(dp_line(p, 2))] for t, p in h.rail if any(X0 <= x <= X1 and Z0 <= z <= Z1 for x, z in p)]
    ds = []
    for name, g in h.districts:
        if 'kerület' not in name: continue
        c = g.representative_point()
        ds.append({'name': name, 'x': q(c.x), 'z': q(c.y), 'area': q(g.area / 1e6 * 10) / 10, 'poly': rings(g, 8, 1e5)})
    base['districts'] = ds
    base['places'] = h.places
    br = []
    for name, pts in h.bridges.items():
        xs = [p[0] for p in pts]; zs = [p[1] for p in pts]
        br.append({'name': name, 'x': q(sum(xs) / len(xs)), 'z': q(sum(zs) / len(zs))})
    base['bridges'] = br
    with open(os.path.join(out, 'base.json'), 'w') as f: json.dump(base, f, separators=(',', ':'), ensure_ascii=False)

    # ---- buildings per chunk ----
    chunks = defaultdict(list)
    for g in h.bld:
        polys = [g] if isinstance(g, Polygon) else list(getattr(g, 'geoms', []))
        for p in polys:
            if not isinstance(p, Polygon) or p.area < 6: continue
            p = p.simplify(0.7, preserve_topology=True)
            if not isinstance(p, Polygon) or p.is_empty: continue
            c = p.representative_point()
            if not (X0 <= c.x <= X1 and Z0 <= c.y <= Z1): continue
            i, j = int((c.x - X0) // CH), int((c.y - Z0) // CH)
            chunks[(i, j)].append(list(p.exterior.coords)[:-1])
    index = []
    for (i, j), ps in chunks.items():
        ox, oz = X0 + i * CH, Z0 + j * CH
        arr = [0]
        for pts in ps:
            ip = [(q(x - ox), q(z - oz)) for x, z in pts]
            if any(abs(v) > 32000 for xy in ip for v in xy) or len(ip) < 3 or len(ip) > 2000: continue
            arr.append(len(ip)); px, pz = 0, 0
            for x, z in ip: arr += [x - px, z - pz]; px, pz = x, z
            arr[0] += 1
        if arr[0] > 32767: raise SystemExit('chunk too big')
        with open(os.path.join(out, 'bld', f'{i}_{j}.bin.txt'), 'w') as f: f.write(base64.b64encode(struct.pack(f'<{len(arr)}h', *arr)).decode())
        index.append([i, j, arr[0]])
    meta = {'chunk': CH, 'x0': q(X0), 'z0': q(Z0), 'chunks': index}
    with open(os.path.join(out, 'bld', 'index.json'), 'w') as f: json.dump(meta, f, separators=(',', ':'))
    print('buildings', sum(c[2] for c in index), 'in', len(index), 'chunks', file=sys.stderr)

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
