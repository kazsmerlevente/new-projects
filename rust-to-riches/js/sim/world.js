// Budapest from OpenStreetMap data (© OpenStreetMap contributors, ODbL).
// 1 map unit = 100 m. x grows east, z grows south, (0,0) is near Deák tér (47.4975 N, 19.0546 E).
// Routing runs on the real road network once the view hands it over (setRoadNet); before that a straight line is used.

// District centres from the real boundaries; r: radius of a circle of the same area; w: how many cars are sold there.
export const DISTRICTS = [
  { n: 'I.', name: 'Budavár', x: -15.3, z: 0.6, r: 10.4, w: 2.4, buda: true },
  { n: 'II.', name: 'Pasarét', x: -61.4, z: -49.7, r: 33.9, w: 8.9, buda: true },
  { n: 'III.', name: 'Óbuda', x: -20.3, z: -78.7, r: 35.2, w: 13, buda: true },
  { n: 'IV.', name: 'Újpest', x: 29, z: -88.7, r: 24.9, w: 10 },
  { n: 'V.', name: 'Belváros', x: -4.2, z: -3.1, r: 9.1, w: 2.6 },
  { n: 'VI.', name: 'Terézváros', x: 7.4, z: -11.7, r: 8.7, w: 3.9 },
  { n: 'VII.', name: 'Erzsébetváros', x: 17, z: -5.7, r: 8.2, w: 5.2 },
  { n: 'VIII.', name: 'Józsefváros', x: 23.7, z: 9.6, r: 14.7, w: 7.6 },
  { n: 'IX.', name: 'Ferencváros', x: 31.7, z: 36, r: 19.9, w: 6 },
  { n: 'X.', name: 'Kőbánya', x: 78.6, z: 16.5, r: 32, w: 7.8 },
  { n: 'XI.', name: 'Újbuda', x: -25, z: 43.3, r: 32.5, w: 14.5, buda: true },
  { n: 'XII.', name: 'Hegyvidék', x: -54, z: -8.1, r: 29, w: 5.7, buda: true },
  { n: 'XIII.', name: 'Angyalföld', x: 14.6, z: -43.1, r: 19.4, w: 12 },
  { n: 'XIV.', name: 'Zugló', x: 44.9, z: -28, r: 23.9, w: 12.5 },
  { n: 'XV.', name: 'Rákospalota', x: 64.4, z: -72.1, r: 29.3, w: 8 },
  { n: 'XVI.', name: 'Mátyásföld', x: 112.5, z: -22.9, r: 32.6, w: 7.3 },
  { n: 'XVII.', name: 'Rákosmente', x: 161.1, z: 24, r: 41.6, w: 8.9 },
  { n: 'XVIII.', name: 'Pestszentlőrinc', x: 114.4, z: 78.8, r: 35, w: 10.3 },
  { n: 'XIX.', name: 'Kispest', x: 65.4, z: 57.4, r: 17.2, w: 6 },
  { n: 'XX.', name: 'Pesterzsébet', x: 48.3, z: 71.2, r: 19.6, w: 6.3 },
  { n: 'XXI.', name: 'Csepel', x: 11, z: 80.9, r: 28.8, w: 7.6 },
  { n: 'XXII.', name: 'Budafok', x: -40.4, z: 96.2, r: 32.6, w: 5.6, buda: true },
  { n: 'XXIII.', name: 'Soroksár', x: 72.2, z: 120.5, r: 35.8, w: 2.3 },
];
export const DISTRICT = Object.fromEntries(DISTRICTS.map(d => [d.n, d]));
export const DANUBE_BRIDGES = ['Megyeri híd', 'Árpád híd', 'Margit híd', 'Széchenyi lánchíd', 'Erzsébet híd', 'Szabadság híd', 'Petőfi híd', 'Rákóczi híd', 'Deák Ferenc híd'];

// ---------- road network ----------
const SPEED = [80, 60, 45, 40, 34, 24, 12, 5]; // km/h by road class
let NET = null;
export const hasRoadNet = () => !!NET;
export const roadNet = () => NET;

function decodeRing(flat) { const out = []; let x = 0, z = 0; for (let i = 0; i < flat.length; i += 2) { x += flat[i]; z += flat[i + 1]; out.push([x, z]); } return out; }
function inRing(x, z, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, zi] = ring[i], [xj, zj] = ring[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; }
  return c;
}
// roads: roads.json; districts: base.json districts (name, poly). All in metres.
export function setRoadNet(roads, districts) {
  const nN = roads.nodes.length / 2, nx = new Float64Array(nN), nz = new Float64Array(nN);
  for (let i = 0, x = 0, z = 0; i < nN; i++) { x += roads.nodes[2 * i]; z += roads.nodes[2 * i + 1]; nx[i] = x; nz[i] = z; }
  const E = roads.edges, cls = new Uint8Array(nN).fill(9);
  const deg = new Uint32Array(nN + 1);
  for (const e of E) { if (e[2] > 5) continue; deg[e[0]]++; if (!(e[4] & 4)) deg[e[1]]++; cls[e[0]] = Math.min(cls[e[0]], e[2]); cls[e[1]] = Math.min(cls[e[1]], e[2]); }
  const start = new Uint32Array(nN + 1); for (let i = 0; i < nN; i++) start[i + 1] = start[i] + deg[i];
  const fill = start.slice(0, nN), to = new Uint32Array(start[nN]), eid = new Int32Array(start[nN]), w = new Float32Array(start[nN]);
  E.forEach((e, k) => {
    if (e[2] > 5) return;
    const t = Math.max(1, e[5]) / (SPEED[e[2]] / 3.6);
    let p = fill[e[0]]++; to[p] = e[1]; eid[p] = k; w[p] = t;
    if (!(e[4] & 4)) { p = fill[e[1]]++; to[p] = e[0]; eid[p] = -k - 1; w[p] = t; }
  });
  // spatial grid of drivable nodes
  const CELL = 250, grid = new Map();
  for (let i = 0; i < nN; i++) if (cls[i] <= 5) { const k = Math.floor(nx[i] / CELL) * 100000 + Math.floor(nz[i] / CELL); (grid.get(k) || grid.set(k, []).get(k)).push(i); }
  // residential nodes of each district: listings and sellers live there
  const polys = (districts || []).map(d => ({ n: d.name.split(' ')[0], rings: d.poly.map(p => decodeRing(p[0])) }))
    .map(d => { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const r of d.rings) for (const [x, z] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return { ...d, bb: [x0, z0, x1, z1] }; });
  const homes = {};
  for (let i = 0; i < nN; i++) {
    if (cls[i] !== 5 || deg[i] === 0) continue;
    for (const d of polys) { const [x0, z0, x1, z1] = d.bb; if (nx[i] < x0 || nx[i] > x1 || nz[i] < z0 || nz[i] > z1) continue; if (d.rings.some(r => inRing(nx[i], nz[i], r))) { (homes[d.n] ||= []).push(i); break; } }
  }
  NET = { nN, nx, nz, cls, start, to, eid, w, grid, CELL, edges: E, names: roads.names, homes, polys, cache: new Map(), vmax: 25,
    dist: new Float64Array(nN), prev: new Int32Array(nN), stamp: new Uint32Array(nN), run: 0 };
  return NET;
}

function nearestNode(x, z, N = NET) { // metres
  const { grid, CELL, nx, nz } = N; let best = -1, bd = Infinity, found = -1;
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  for (let r = 0; r < 12; r++) {
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
      for (const n of grid.get((cx + i) * 100000 + cz + j) || []) { const d = (nx[n] - x) ** 2 + (nz[n] - z) ** 2; if (d < bd) { bd = d; best = n; } }
    }
    if (best >= 0 && found < 0) found = r;
    if (found >= 0 && r >= found + 1) break;
  }
  return best;
}

// Dijkstra by travel time. Returns the list of signed edge ids, or null.
function shortest(a, b, N = NET) {
  N.run++; const { start, to, eid, w, dist, prev, stamp, nx, nz } = N, run = N.run;
  const heap = [], hk = [];
  const push = (n, d) => { heap.push(n); hk.push(d); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= hk[i]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; [hk[p], hk[i]] = [hk[i], hk[p]]; i = p; } };
  const pop = () => { const n = heap[0], last = heap.pop(), lk = hk.pop(); if (heap.length) { heap[0] = last; hk[0] = lk; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && hk[l] < hk[m]) m = l; if (r < heap.length && hk[r] < hk[m]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; [hk[m], hk[i]] = [hk[i], hk[m]]; i = m; } } return n; };
  stamp[a] = run; dist[a] = 0; prev[a] = 0x7fffffff; push(a, 0);
  const bx = nx[b], bz = nz[b];
  while (heap.length) {
    const u = pop(); if (u === b) break;
    const du = dist[u];
    for (let p = start[u]; p < start[u + 1]; p++) {
      const v = to[p], nd = du + w[p];
      if (stamp[v] !== run || nd < dist[v]) { stamp[v] = run; dist[v] = nd; prev[v] = p; push(v, nd + Math.hypot(nx[v] - bx, nz[v] - bz) / N.vmax); }
    }
  }
  if (stamp[b] !== run) return null;
  const path = []; let v = b;
  while (v !== a) { const p = prev[v]; path.push(eid[p]); const e = N.edges[eid[p] >= 0 ? eid[p] : -eid[p] - 1]; v = eid[p] >= 0 ? e[0] : e[1]; }
  return path.reverse();
}
function edgePts(k, N = NET) { // metres, from e[0] to e[1]
  const e = N.edges[k], pts = [[N.nx[e[0]], N.nz[e[0]]]];
  let x = pts[0][0], z = pts[0][1]; const g = e[6];
  for (let i = 0; i < g.length; i += 2) { x += g[i]; z += g[i + 1]; pts.push([x, z]); }
  pts.push([N.nx[e[1]], N.nz[e[1]]]);
  return pts;
}
function simplify(pts, tol) { // Douglas-Peucker on {x,z}
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const st = [[0, pts.length - 1]];
  while (st.length) {
    const [i, j] = st.pop(); const a = pts[i], b = pts[j], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1e-9;
    let md = 0, mi = -1;
    for (let k = i + 1; k < j; k++) { const d = Math.abs((pts[k].x - a.x) * dz - (pts[k].z - a.z) * dx) / L; if (d > md) { md = d; mi = k; } }
    if (md > tol) { keep[mi] = 1; st.push([i, mi], [mi, j]); }
  }
  return pts.filter((_, i) => keep[i]);
}

// Route between two points (map units). Returns { pts, km, bridge }.
export function route(a, b) {
  if (CNET && !(inBudapest(a) && inBudapest(b) && NET)) { const r = countryRoute(a, b); if (r) return r; }
  if (NET) {
    const na = nearestNode(a.x * 100, a.z * 100), nb = nearestNode(b.x * 100, b.z * 100);
    if (na >= 0 && nb >= 0) {
      const key = na + '|' + nb;
      let r = NET.cache.get(key);
      if (!r) {
        const path = na === nb ? [] : shortest(na, nb);
        if (path) {
          let pts = [{ x: NET.nx[na] / 100, z: NET.nz[na] / 100 }], m = 0, bridge = null;
          for (const s of path) {
            const k = s >= 0 ? s : -s - 1, e = NET.edges[k]; let ep = edgePts(k); if (s < 0) ep = ep.reverse();
            for (let i = 1; i < ep.length; i++) pts.push({ x: ep[i][0] / 100, z: ep[i][1] / 100 });
            m += e[5];
            if (!bridge && e[4] & 1 && DANUBE_BRIDGES.includes(NET.names[e[3]])) bridge = NET.names[e[3]];
          }
          r = { pts: simplify(pts, 0.12), m, bridge };
          NET.cache.set(key, r); if (NET.cache.size > 400) NET.cache.delete(NET.cache.keys().next().value);
        }
      }
      if (r) {
        const first = r.pts[0], last = r.pts[r.pts.length - 1];
        const pts = [{ x: a.x, z: a.z }, ...r.pts, { x: b.x, z: b.z }];
        const extra = Math.hypot(first.x - a.x, first.z - a.z) + Math.hypot(last.x - b.x, last.z - b.z);
        return { pts, km: Math.max(0.3, (r.m / 100 + extra) * 0.1), bridge: r.bridge };
      }
    }
  }
  const pts = [{ x: a.x, z: a.z }, { x: b.x, z: b.z }];
  return { pts, km: Math.max(0.5, Math.hypot(a.x - b.x, a.z - b.z) * 0.1 * 1.35), bridge: null };
}

// ---------- the whole country ----------
// The detailed Budapest network covers this box (map units); anything leaving it is routed on the national network.
const BP = { x0: -101.2, z0: -129.9, x1: 214.7, z1: 168.6 };
export const inBudapest = p => p.x >= BP.x0 && p.x <= BP.x1 && p.z >= BP.z0 && p.z <= BP.z1;
const CSPEED = [115, 85, 70, 62, 52]; // km/h on national roads by class (towns on the way included)
let CNET = null, PLACES = [];
export const hasCountry = () => !!CNET;
export function setCountryNet(roads, places) {
  const nN = roads.nodes.length / 2, nx = new Float64Array(nN), nz = new Float64Array(nN);
  for (let i = 0, x = 0, z = 0; i < nN; i++) { x += roads.nodes[2 * i]; z += roads.nodes[2 * i + 1]; nx[i] = x; nz[i] = z; }
  const E = roads.edges, deg = new Uint32Array(nN + 1);
  for (const e of E) { deg[e[0]]++; if (!(e[4] & 4)) deg[e[1]]++; }
  const start = new Uint32Array(nN + 1); for (let i = 0; i < nN; i++) start[i + 1] = start[i] + deg[i];
  const fill = start.slice(0, nN), to = new Uint32Array(start[nN]), eid = new Int32Array(start[nN]), w = new Float32Array(start[nN]);
  E.forEach((e, k) => {
    const t = Math.max(1, e[5]) / (CSPEED[e[2]] / 3.6);
    let p = fill[e[0]]++; to[p] = e[1]; eid[p] = k; w[p] = t;
    if (!(e[4] & 4)) { p = fill[e[1]]++; to[p] = e[0]; eid[p] = -k - 1; w[p] = t; }
  });
  const CELL = 1500, grid = new Map();
  for (let i = 0; i < nN; i++) if (deg[i] > 0) { const k = Math.floor(nx[i] / CELL) * 100000 + Math.floor(nz[i] / CELL); (grid.get(k) || grid.set(k, []).get(k)).push(i); }
  CNET = { nN, nx, nz, start, to, eid, w, grid, CELL, edges: E, names: roads.names, cache: new Map(), vmax: 32,
    dist: new Float64Array(nN), prev: new Int32Array(nN), stamp: new Uint32Array(nN), run: 0 };
  PLACES = (places || []).filter(p => !inBudapest({ x: p[0] / 100, z: p[1] / 100 })).map(([x, z, name, kind, pop]) => ({ x: x / 100, z: z / 100, name, kind, pop: pop || (kind === 'city' ? 40000 : kind === 'town' ? 8000 : 900) }));
  return CNET;
}
function countryRoute(a, b) {
  const N = CNET, na = nearestNode(a.x * 100, a.z * 100, N), nb = nearestNode(b.x * 100, b.z * 100, N);
  if (na < 0 || nb < 0) return null;
  const key = na + '|' + nb;
  let r = N.cache.get(key);
  if (!r) {
    const path = na === nb ? [] : shortest(na, nb, N); if (!path) return null;
    let pts = [{ x: N.nx[na] / 100, z: N.nz[na] / 100 }], m = 0, roads = new Map();
    for (const s of path) {
      const k = s >= 0 ? s : -s - 1, e = N.edges[k]; let ep = edgePts(k, N); if (s < 0) ep = ep.reverse();
      for (let i = 1; i < ep.length; i++) pts.push({ x: ep[i][0] / 100, z: ep[i][1] / 100 });
      m += e[5]; if (e[2] <= 2) { const nm = N.names[e[3]]; if (nm) roads.set(nm, (roads.get(nm) || 0) + e[5]); }
    }
    const via = [...roads.entries()].sort((x, y) => y[1] - x[1]).slice(0, 2).map(x => x[0]);
    r = { pts: simplify(pts, 0.4), m, via };
    N.cache.set(key, r); if (N.cache.size > 200) N.cache.delete(N.cache.keys().next().value);
  }
  const first = r.pts[0], last = r.pts[r.pts.length - 1];
  const extra = Math.hypot(first.x - a.x, first.z - a.z) + Math.hypot(last.x - b.x, last.z - b.z);
  return { pts: [{ x: a.x, z: a.z }, ...r.pts, { x: b.x, z: b.z }], km: Math.max(0.3, (r.m / 100 + extra * 1.3) * 0.1), bridge: null, via: r.via };
}
// Settlements outside Budapest (map units, population).
export const places = () => PLACES;
export function townAt(x, z) {
  let best = null, bd = Infinity;
  for (const p of PLACES) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = p; } }
  return best;
}
// A spot in a settlement: a point on a road near its centre.
export function spotInTown(p, rnd) {
  const r = (p.pop > 50000 ? 25 : p.pop > 10000 ? 12 : 5) * Math.sqrt(rnd()), a = rnd() * Math.PI * 2;
  const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
  if (CNET) { const n = nearestNode(x * 100, z * 100, CNET); if (n >= 0 && Math.hypot(CNET.nx[n] / 100 - x, CNET.nz[n] / 100 - z) < 12) return { x: +((CNET.nx[n] / 100 + x) / 2).toFixed(2), z: +((CNET.nz[n] / 100 + z) / 2).toFixed(2) }; }
  return { x: +x.toFixed(2), z: +z.toFixed(2) };
}
// Name of a national road near a point (for addresses outside Budapest).
export function roadNameAt(x, z) {
  if (!CNET) return '';
  const n = nearestNode(x * 100, z * 100, CNET); if (n < 0) return '';
  for (let p = CNET.start[n]; p < CNET.start[n + 1]; p++) { const s = CNET.eid[p], e = CNET.edges[s >= 0 ? s : -s - 1], nm = CNET.names[e[3]]; if (nm && !/^(\d|M\d)/.test(nm)) return nm.replace(/ \(.*\)$/, ''); }
  return '';
}

// A random street address in a district.
export function spotIn(d, rnd) {
  const list = NET && NET.homes[d.n];
  if (list && list.length) { const n = list[Math.floor(rnd() * list.length)]; return { x: +(NET.nx[n] / 100).toFixed(2), z: +(NET.nz[n] / 100).toFixed(2) }; }
  const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * d.r * 0.6;
  return { x: +(d.x + Math.cos(a) * r).toFixed(1), z: +(d.z + Math.sin(a) * r).toFixed(1) };
}

export function nearestDistrict(x, z) {
  if (NET) for (const d of NET.polys) if (d.rings.some(r => inRing(x * 100, z * 100, r))) return DISTRICT[d.n] || DISTRICTS[0];
  let best = DISTRICTS[0], bd = Infinity;
  for (const d of DISTRICTS) { const q = (d.x - x) ** 2 + (d.z - z) ** 2; if (q < bd) { bd = q; best = d; } }
  return best;
}
// Name of the street nearest to a point, for addresses.
export function streetAt(x, z) {
  if (!NET) return '';
  const n = nearestNode(x * 100, z * 100); if (n < 0) return '';
  for (let p = NET.start[n]; p < NET.start[n + 1]; p++) { const s = NET.eid[p], e = NET.edges[s >= 0 ? s : -s - 1], nm = NET.names[e[3]]; if (nm) return nm; }
  return '';
}

// Position along a route, t in 0..1.
export function along(pts, t) {
  const seg = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); seg.push(l); total += l; }
  let d = Math.min(1, Math.max(0, t)) * total;
  for (let i = 0; i < seg.length; i++) {
    if (d <= seg[i] || i === seg.length - 1) {
      const k = seg[i] ? d / seg[i] : 1, p = pts[i], q = pts[i + 1];
      return { x: p.x + (q.x - p.x) * k, z: p.z + (q.z - p.z) * k, dir: Math.atan2(q.x - p.x, q.z - p.z) };
    }
    d -= seg[i];
  }
  return { ...pts[pts.length - 1], dir: 0 };
}

// Transport modes: speed km/h, fixed wait in minutes, cost per trip / per km.
// far: speed outside the city; longKm/longPerKm: intercity train or coach instead of the city's public transport.
export const MODES = {
  car: { name: 'Saját autóval', kmh: 26, far: 78, wait: 5, fixed: 0, perKm: 0.13 },
  bkv: { name: 'Tömegközlekedéssel', farName: 'Vonattal, busszal', kmh: 15, far: 48, wait: 12, farWait: 35, fixed: 1.2, perKm: 0, longPerKm: 0.045 },
  taxi: { name: 'Taxival', kmh: 28, far: 80, wait: 10, fixed: 3.5, perKm: 1.05 },
};
const CITY_KM = 14;
export const tripMinutes = (km, mode) => { const M = MODES[mode], city = Math.min(km, CITY_KM), rest = km - city; return Math.round((rest > 0 && M.farWait ? M.farWait : M.wait) + city / M.kmh * 60 + rest / M.far * 60); };
export const tripCost = (km, mode) => { const M = MODES[mode]; return +(M.fixed + km * M.perKm + (M.longPerKm && km > CITY_KM ? (km - CITY_KM) * M.longPerKm : 0)).toFixed(2); };
export const modeName = (mode, km) => km > CITY_KM && MODES[mode].farName ? MODES[mode].farName : MODES[mode].name;
