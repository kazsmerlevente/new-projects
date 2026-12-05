import { VENUES, TYPES } from '../data/venues.js';
// Top-down 2D map of Hungary, with Budapest in full detail, drawn from OpenStreetMap data (© OpenStreetMap contributors, ODbL).
// Static layers are rendered into cached tiles; markers, routes and labels are drawn on top every frame.
// World coordinates here are metres (game units × 100): x east, z south.
import { along, route } from '../sim/world.js';
import { binBuffer } from './assets.js';

const base = new URL('../../assets/map/', import.meta.url).href;
const TS = 512;                                  // tile size in device pixels
const C = {
  land: '#f1eee8', res: '#ebe6de', ind: '#e4dfe6', com: '#efe3df', rail: '#e2dedb',
  park: '#cde8b8', wood: '#b9d8a3', grass: '#d6ecc4', pitch: '#bfe2c4', cemetery: '#cadcc1', farm: '#efeddb',
  water: '#a7d0ef', waterEdge: '#8fbfe6', bld: '#ddd5ca', bldEdge: '#cbc1b4', dist: '#9c8cc0',
  outside: '#dedbd5', urban: '#e8e2d8', border: '#8a6fae', county: '#a99bc4',
};
const ROAD = [ // casing, fill, width (m), min px (device), visible up to level
  ['#d08a2c', '#f6bd5f', 24, 3.2, 9], ['#d59a45', '#f9d17f', 19, 2.8, 9], ['#d3b26a', '#fde3a0', 16, 2.4, 9], ['#c9c1b3', '#ffffff', 13, 2.0, 7],
  ['#cdc6b9', '#ffffff', 11, 1.6, 6], ['#d3ccc0', '#ffffff', 8, 1.1, 5], ['#d8d2c8', '#fbfaf7', 4.5, 0.8, 2], ['#d8d2c8', '#f5f1ea', 4, 0.7, 2],
];

let D = null;          // decoded map data (Budapest)
let DC = null;         // the rest of the country
let cv, ctx, dpr = 1, W = 0, H = 0, onPick = null;
const view = { x: 1200, z: 600, mpp: 6 };       // metres per CSS pixel
let anim = null, tiles = new Map(), tileQueue = [], labelCache = null, viewKey = '';
const bldChunks = new Map(), cChunks = new Map();
const MAXLV = 13;

// ---------- data ----------
function decodePolys(list) { // [[ring, hole...]...] delta-encoded -> {rings:[Float32Array], bb}
  return list.map(poly => {
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    const rings = poly.map(r => { const a = new Float32Array(r.length); let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; z += r[i + 1]; a[i] = x; a[i + 1] = z; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } return a; });
    return { rings, bb: [x0, z0, x1, z1] };
  });
}
export function useData(baseJson, roads, bldIndex) {
  const nN = roads.nodes.length / 2, nx = new Float32Array(nN), nz = new Float32Array(nN);
  for (let i = 0, x = 0, z = 0; i < nN; i++) { x += roads.nodes[2 * i]; z += roads.nodes[2 * i + 1]; nx[i] = x; nz[i] = z; }
  const edges = roads.edges.map(e => {
    const n = 2 + e[6].length / 2, a = new Float32Array(n * 2); a[0] = nx[e[0]]; a[1] = nz[e[0]];
    let x = a[0], z = a[1];
    for (let i = 0; i < e[6].length; i += 2) { x += e[6][i]; z += e[6][i + 1]; a[2 + i] = x; a[3 + i] = z; }
    a[n * 2 - 2] = nx[e[1]]; a[n * 2 - 1] = nz[e[1]];
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < a.length; i += 2) { x0 = Math.min(x0, a[i]); x1 = Math.max(x1, a[i]); z0 = Math.min(z0, a[i + 1]); z1 = Math.max(z1, a[i + 1]); }
    return { pts: a, cls: e[2], name: roads.names[e[3]], flags: e[4], len: e[5], bb: [x0, z0, x1, z1] };
  });
  const CELL = 1000, grid = new Map();
  edges.forEach((e, i) => { for (let gx = Math.floor(e.bb[0] / CELL); gx <= Math.floor(e.bb[2] / CELL); gx++) for (let gz = Math.floor(e.bb[1] / CELL); gz <= Math.floor(e.bb[3] / CELL); gz++) { const k = gx * 1000 + gz; (grid.get(k) || grid.set(k, []).get(k)).push(i); } });
  D = {
    bbox: baseJson.bbox, water: decodePolys(baseJson.water),
    green: Object.entries(baseJson.green).map(([k, v]) => [k, decodePolys(v)]), land: Object.entries(baseJson.land).map(([k, v]) => [k, decodePolys(v)]),
    rail: baseJson.rail.map(([t, r]) => { const a = new Float32Array(r.length); let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; z += r[i + 1]; a[i] = x; a[i + 1] = z; } return { t, pts: a }; }),
    districts: baseJson.districts.map(d => ({ ...d, polys: decodePolys(d.poly) })), places: baseJson.places,
    edges, grid, CELL, bld: bldIndex,
  };
}

const decodeLine = r => { const a = new Float32Array(r.length); let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; z += r[i + 1]; a[i] = x; a[i + 1] = z; } return a; };
const lineBB = a => { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < a.length; i += 2) { x0 = Math.min(x0, a[i]); x1 = Math.max(x1, a[i]); z0 = Math.min(z0, a[i + 1]); z1 = Math.max(z1, a[i + 1]); } return [x0, z0, x1, z1]; };
export function useCountry(hu, roads, index) {
  const nN = roads.nodes.length / 2, nx = new Float32Array(nN), nz = new Float32Array(nN);
  for (let i = 0, x = 0, z = 0; i < nN; i++) { x += roads.nodes[2 * i]; z += roads.nodes[2 * i + 1]; nx[i] = x; nz[i] = z; }
  const edges = roads.edges.map(e => {
    const n = 2 + e[6].length / 2, a = new Float32Array(n * 2); a[0] = nx[e[0]]; a[1] = nz[e[0]];
    let x = a[0], z = a[1];
    for (let i = 0; i < e[6].length; i += 2) { x += e[6][i]; z += e[6][i + 1]; a[2 + i] = x; a[3 + i] = z; }
    a[n * 2 - 2] = nx[e[1]]; a[n * 2 - 1] = nz[e[1]];
    return { pts: a, cls: e[2], name: roads.names[e[3]], flags: e[4], len: e[5], bb: lineBB(a) };
  });
  const CELL = 5000, grid = new Map();
  edges.forEach((e, i) => { for (let gx = Math.floor(e.bb[0] / CELL); gx <= Math.floor(e.bb[2] / CELL); gx++) for (let gz = Math.floor(e.bb[1] / CELL); gz <= Math.floor(e.bb[3] / CELL); gz++) { const k = gx * 1000 + gz; (grid.get(k) || grid.set(k, []).get(k)).push(i); } });
  DC = {
    bbox: hu.bbox, border: decodePolys(hu.border), counties: hu.counties.map(c => ({ ...c, polys: decodePolys(c.poly) })),
    water: decodePolys(hu.water), forest: decodePolys(hu.forest), urban: decodePolys(hu.urban),
    rivers: hu.rivers.map(([big, name, r]) => { const pts = decodeLine(r); return { big, name, pts, bb: lineBB(pts) }; }),
    rail: hu.rail.map(r => { const pts = decodeLine(r); return { pts, bb: lineBB(pts) }; }),
    places: hu.places, edges, grid, CELL, index,
  };
  tiles.clear(); tileQueue = []; labelCache = null;
}
const inBP = bb => D && bb[0] >= D.bbox[0] && bb[2] <= D.bbox[2] && bb[1] >= D.bbox[1] && bb[3] <= D.bbox[3];
// 30 km packs, each holding the street and building chunks inside it
const packs = new Map();
const packFor = (a, b) => { const k = a + '_' + b; if (!packs.has(k)) packs.set(k, fetch(base + 'hu/pk/' + k + '.json').then(r => r.json())); return packs.get(k); };
// town streets (10 km chunks) and buildings (5 km chunks) outside Budapest
function cChunk(kind, i, j) {
  const key = kind + i + '_' + j;
  if (cChunks.has(key)) return cChunks.get(key);
  const entry = { ready: false, list: [] }; cChunks.set(key, entry);
  const has = (kind === 'st' ? DC.index.stChunks : DC.index.bldChunks).some(c => c[0] === i && c[1] === j);
  if (!has) { entry.ready = true; return entry; }
  const done = () => { entry.ready = true; for (const [k, t] of tiles) if (t.missing && t.missing.includes(key)) tiles.delete(k); labelCache = null; };
  const ch = kind === 'st' ? DC.index.st : DC.index.bld, P = DC.index.pack;
  packFor(Math.floor(i * ch / P), Math.floor(j * ch / P)).then(pk => {
    const k = i + '_' + j;
    if (kind === 'st') {
      const js = pk.st[k];
      if (js) for (const l of js.lines) { const pts = decodeLine(l.slice(1)); entry.list.push({ name: js.names[l[0]], pts, bb: lineBB(pts), cls: 5, len: 0 }); }
    } else if (pk.bld[k]) {
      const bin = atob(pk.bld[k]), u8 = new Uint8Array(bin.length);
      for (let q = 0; q < bin.length; q++) u8[q] = bin.charCodeAt(q);
      const a = new Int16Array(u8.buffer), ox = i * DC.index.bld, oz = j * DC.index.bld, cnt = a[0]; let p = 1;
      for (let b = 0; b < cnt; b++) { const n = a[p++], pts = new Float32Array(n * 2); let x = 0, z = 0; for (let q = 0; q < n; q++) { x += a[p++]; z += a[p++]; pts[2 * q] = ox + x; pts[2 * q + 1] = oz + z; } entry.list.push(pts); }
    }
    done();
  }).catch(done);
  return entry;
}

// buildings: one binary file per 3 km chunk, fetched when a tile needs it
function chunkFor(i, j) {
  const key = i + '_' + j;
  if (bldChunks.has(key)) return bldChunks.get(key);
  const entry = { ready: false, list: [] }; bldChunks.set(key, entry);
  if (!D.bld.chunks.some(c => c[0] === i && c[1] === j)) { entry.ready = true; return entry; }
  binBuffer(base + 'bld/' + key + '.bin').then(buf => {
    const a = new Int16Array(buf), ox = D.bld.x0 + i * D.bld.chunk, oz = D.bld.z0 + j * D.bld.chunk, cnt = a[0];
    let p = 1;
    for (let b = 0; b < cnt; b++) { const n = a[p++], pts = new Float32Array(n * 2); let x = 0, z = 0; for (let k = 0; k < n; k++) { x += a[p++]; z += a[p++]; pts[2 * k] = ox + x; pts[2 * k + 1] = oz + z; } entry.list.push(pts); }
    entry.ready = true;
    // tiles drawn without these buildings get redrawn
    for (const [k, t] of tiles) if (t.missing && t.missing.includes(key)) tiles.delete(k);
  }).catch(() => { entry.ready = true; });
  return entry;
}

// ---------- tile rendering ----------
const lvlOf = mpp => Math.max(0, Math.min(MAXLV, Math.ceil(Math.log2(mpp / dpr * 4) - 1e-6)));
const mppOfLvl = lv => Math.pow(2, lv) / 4;    // metres per device pixel
function drawTile(lv, tx, tz) {
  const m = mppOfLvl(lv), x0 = tx * TS * m, z0 = tz * TS * m, x1 = x0 + TS * m, z1 = z0 + TS * m;
  const c = document.createElement('canvas'); c.width = c.height = TS; const g = c.getContext('2d');
  const P = (x, z) => [(x - x0) / m, (z - z0) / m];
  const inBox = bb => !(bb[2] < x0 || bb[0] > x1 || bb[3] < z0 || bb[1] > z1);
  const tooSmall = bb => (bb[2] - bb[0]) / m < 1.2 && (bb[3] - bb[1]) / m < 1.2;
  const ring = a => { g.moveTo((a[0] - x0) / m, (a[1] - z0) / m); for (let i = 2; i < a.length; i += 2) g.lineTo((a[i] - x0) / m, (a[i + 1] - z0) / m); g.closePath(); };
  const fillPolys = (list, col, edge) => { g.fillStyle = col; g.beginPath(); for (const p of list) if (inBox(p.bb) && !tooSmall(p.bb)) for (const r of p.rings) ring(r); g.fill('evenodd'); if (edge) { g.strokeStyle = edge; g.lineWidth = 1; g.stroke(); } };
  const strokeLines = (list, col, wpx) => { g.strokeStyle = col; g.lineWidth = wpx; g.beginPath(); for (const r of list) { if (!inBox(r.bb)) continue; const a = r.pts; g.moveTo((a[0] - x0) / m, (a[1] - z0) / m); for (let i = 2; i < a.length; i += 2) g.lineTo((a[i] - x0) / m, (a[i + 1] - z0) / m); } g.stroke(); };
  const missing = [];
  const bpTile = inBox(D.bbox);
  if (DC) {
    g.fillStyle = C.outside; g.fillRect(0, 0, TS, TS);
    g.fillStyle = C.land; g.beginPath(); for (const p of DC.border) if (inBox(p.bb)) for (const r of p.rings) ring(r); g.fill('evenodd');
    fillPolys(DC.forest, C.wood);
    fillPolys(DC.urban, lv >= 8 ? '#e2d9cb' : C.urban);
    fillPolys(DC.water, C.water);
    g.lineCap = 'round'; g.lineJoin = 'round';
    strokeLines(DC.rivers.filter(r => r.big || lv <= 8), C.water, lv >= 11 ? 1.2 : lv >= 8 ? 1.8 : Math.max(2, 40 / m));
    if (lv <= 4) { // buildings of towns
      const BC = DC.index.bld;
      for (let i = Math.floor(x0 / BC); i <= Math.floor(x1 / BC); i++) for (let j = Math.floor(z0 / BC); j <= Math.floor(z1 / BC); j++) {
        const ch = cChunk('bld', i, j); if (!ch.ready) { missing.push('bld' + i + '_' + j); continue; }
        g.beginPath(); for (const a of ch.list) { if (a[0] < x0 - 200 || a[0] > x1 + 200 || a[1] < z0 - 200 || a[1] > z1 + 200) continue; ring(a); }
        g.fillStyle = C.bld; g.fill(); if (lv <= 2) { g.strokeStyle = C.bldEdge; g.lineWidth = 1; g.stroke(); }
      }
    }
    if (lv >= 5 && lv <= 10) { g.setLineDash([5, 4]); strokeLines(DC.rail, '#a39d97', 1.2); g.setLineDash([]); }
  } else { g.fillStyle = C.land; g.fillRect(0, 0, TS, TS); }
  if (bpTile) {
  for (const [k, list] of D.land) fillPolys(list, C[k] || C.res);
  for (const [k, list] of D.green) if (k !== 'park' && k !== 'pitch') fillPolys(list, C[k] || C.grass);
  for (const [k, list] of D.green) if (k === 'park' || k === 'pitch') fillPolys(list, C[k]);
  fillPolys(D.water, C.water, lv <= 4 ? C.waterEdge : null);
  }
  // buildings
  if (lv <= 4 && bpTile) {
    const CH = D.bld.chunk;
    for (let i = Math.floor((x0 - D.bld.x0) / CH); i <= Math.floor((x1 - D.bld.x0) / CH); i++) for (let j = Math.floor((z0 - D.bld.z0) / CH); j <= Math.floor((z1 - D.bld.z0) / CH); j++) {
      const ch = chunkFor(i, j); if (!ch.ready) { missing.push(i + '_' + j); continue; }
      g.beginPath();
      for (const a of ch.list) { const x = a[0], z = a[1]; if (x < x0 - 300 || x > x1 + 300 || z < z0 - 300 || z > z1 + 300) continue; ring(a); }
      g.fillStyle = C.bld; g.fill();
      if (lv <= 2) { g.strokeStyle = C.bldEdge; g.lineWidth = 1; g.stroke(); }
    }
  }
  // rail
  if (lv <= 7 && bpTile) {
    g.setLineDash(lv <= 3 ? [6, 5] : []); g.lineCap = 'butt';
    for (const r of D.rail) { if (r.t === 1 && lv > 4) continue; g.strokeStyle = r.t ? '#b9a9a0' : '#a39d97'; g.lineWidth = r.t ? 1 : Math.max(1.2, 4 / m); g.beginPath(); const a = r.pts; g.moveTo(...P(a[0], a[1])); for (let i = 2; i < a.length; i += 2) g.lineTo(...P(a[i], a[i + 1])); g.stroke(); }
    g.setLineDash([]);
  }
  // roads of the country: towns' streets when zoomed in, the national network always
  if (DC) {
    const list = [[], [], [], [], [], []];
    if (lv <= 5) {
      const SC = DC.index.st;
      for (let i = Math.floor(x0 / SC); i <= Math.floor(x1 / SC); i++) for (let j = Math.floor(z0 / SC); j <= Math.floor(z1 / SC); j++) {
        const ch = cChunk('st', i, j); if (!ch.ready) { missing.push('st' + i + '_' + j); continue; }
        for (const e of ch.list) if (inBox(e.bb)) list[5].push(e);
      }
    }
    const seen = new Set();
    for (let gx = Math.floor(x0 / DC.CELL); gx <= Math.floor(x1 / DC.CELL); gx++) for (let gz = Math.floor(z0 / DC.CELL); gz <= Math.floor(z1 / DC.CELL); gz++) for (const i of DC.grid.get(gx * 1000 + gz) || []) {
      if (seen.has(i)) continue; seen.add(i); const e = DC.edges[i];
      if (!inBox(e.bb) || (lv <= 9 && inBP(e.bb))) continue;
      if ((e.cls === 3 && lv > 11) || (e.cls === 4 && lv > 9) || (e.cls === 2 && lv > 12)) continue;
      list[e.cls].push(e);
    }
    g.lineCap = 'round'; g.lineJoin = 'round';
    const k2 = lv >= 10 ? 0.55 : lv >= 8 ? 0.8 : 1;
    const st = (l, cls, casing) => { if (!l.length) return; const R = ROAD[cls], wpx = Math.max(R[3] * k2, R[2] / m); g.strokeStyle = casing ? R[0] : R[1]; g.lineWidth = casing ? wpx + Math.max(1, wpx * 0.25) : wpx; g.beginPath(); for (const e of l) { const a = e.pts; g.moveTo((a[0] - x0) / m, (a[1] - z0) / m); for (let i = 2; i < a.length; i += 2) g.lineTo((a[i] - x0) / m, (a[i + 1] - z0) / m); } g.stroke(); };
    for (let k = 5; k >= 0; k--) if (lv <= 9 || k <= 2) st(list[k], k, true);
    for (let k = 5; k >= 0; k--) st(list[k], k, false);
    // county and country borders
    if (lv >= 9) { g.strokeStyle = C.county; g.setLineDash([6, 5]); g.lineWidth = 1.2; g.beginPath(); for (const c of DC.counties) for (const p of c.polys) if (inBox(p.bb)) for (const r of p.rings) ring(r); g.stroke(); g.setLineDash([]); }
    g.strokeStyle = C.border; g.lineWidth = lv >= 9 ? 2.2 : 3; g.globalAlpha = 0.8; g.beginPath(); for (const p of DC.border) if (inBox(p.bb)) for (const r of p.rings) ring(r); g.stroke(); g.globalAlpha = 1;
  }
  // roads: casings then fills, minor first; bridges last with a darker casing
  const ids = new Set(), CELL = D.CELL;
  if (bpTile && lv <= 9)
  for (let gx = Math.floor((x0 - 50) / CELL); gx <= Math.floor((x1 + 50) / CELL); gx++) for (let gz = Math.floor((z0 - 50) / CELL); gz <= Math.floor((z1 + 50) / CELL); gz++) for (const i of D.grid.get(gx * 1000 + gz) || []) ids.add(i);
  const byCls = [[], [], [], [], [], [], [], []], bridges = [];
  for (const i of ids) { const e = D.edges[i]; if (ROAD[e.cls][4] < lv) continue; if (e.flags & 2 && lv > 3) continue; (e.flags & 1 ? bridges : byCls[e.cls]).push(e); }
  g.lineCap = 'round'; g.lineJoin = 'round';
  const stroke = (list, cls, casing, extra = 0) => {
    if (!list.length) return; const R = ROAD[cls], wpx = Math.max(R[3], R[2] / m);
    g.strokeStyle = casing ? R[0] : R[1]; g.lineWidth = casing ? wpx + Math.max(1.2, wpx * 0.25) + extra : wpx;
    g.beginPath(); for (const e of list) { const a = e.pts; g.moveTo((a[0] - x0) / m, (a[1] - z0) / m); for (let i = 2; i < a.length; i += 2) g.lineTo((a[i] - x0) / m, (a[i + 1] - z0) / m); } g.stroke();
  };
  for (let k = 7; k >= 0; k--) stroke(byCls[k], k, true);
  for (let k = 7; k >= 0; k--) { g.globalAlpha = 1; stroke(byCls[k], k, false); }
  const bc = [[], [], [], [], [], [], [], []]; for (const e of bridges) bc[e.cls].push(e);
  for (let k = 7; k >= 0; k--) if (bc[k].length) { const R = ROAD[k], wpx = Math.max(R[3], R[2] / m); g.strokeStyle = '#7c776f'; g.lineWidth = wpx + 3; g.lineCap = 'butt'; g.beginPath(); for (const e of bc[k]) { const a = e.pts; g.moveTo(...P(a[0], a[1])); for (let i = 2; i < a.length; i += 2) g.lineTo(...P(a[i], a[i + 1])); } g.stroke(); g.lineCap = 'round'; stroke(bc[k], k, false); }
  // district borders at city scale
  if (lv >= 5 && lv <= 9 && bpTile) { g.strokeStyle = C.dist; g.setLineDash([7, 5]); g.lineWidth = 1.5; g.globalAlpha = 0.7; g.beginPath(); for (const d of D.districts) for (const p of d.polys) if (inBox(p.bb)) for (const r of p.rings) ring(r); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
  return { c, missing: missing.length ? missing : null };
}
function tile(lv, tx, tz) {
  const k = lv + '/' + tx + '/' + tz; let t = tiles.get(k);
  if (t) { tiles.delete(k); tiles.set(k, t); return t; } // LRU order
  return null;
}
function want(lv, tx, tz) { const k = lv + '/' + tx + '/' + tz; if (!tiles.has(k) && !tileQueue.some(q => q.k === k)) tileQueue.push({ k, lv, tx, tz }); }
function pumpTiles(budget = 12) {
  const t0 = performance.now();
  while (tileQueue.length && performance.now() - t0 < budget) {
    const q = tileQueue.shift(); if (tiles.has(q.k)) continue;
    tiles.set(q.k, drawTile(q.lv, q.tx, q.tz));
    while (tiles.size > 90) tiles.delete(tiles.keys().next().value);
  }
}

// ---------- view ----------
export const toScreen = (x, z) => [(x - view.x) / view.mpp + W / 2, (z - view.z) / view.mpp + H / 2];
export const toWorld = (sx, sy) => [(sx - W / 2) * view.mpp + view.x, (sy - H / 2) * view.mpp + view.z];
export function focus(x, z, mpp) { anim = { x0: view.x, z0: view.z, m0: view.mpp, x1: x, z1: z, m1: mpp || view.mpp, t0: performance.now(), d: 650 }; }
const MAXMPP = () => DC ? 2500 : 60;
const clampView = () => { view.mpp = Math.max(0.35, Math.min(MAXMPP(), view.mpp)); const b = DC ? DC.bbox : D ? D.bbox : [-12000, -14000, 22000, 18000]; view.x = Math.max(b[0], Math.min(b[2], view.x)); view.z = Math.max(b[1], Math.min(b[3], view.z)); };

export function init(canvas, pick) {
  cv = canvas; ctx = cv.getContext('2d'); onPick = pick;
  const resize = () => { dpr = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); tiles.clear(); tileQueue = []; labelCache = null; };
  new ResizeObserver(resize).observe(cv); resize();
  const ptrs = new Map(); let downAt = null, pinch = null, moved = false;
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]); downAt = [e.clientX, e.clientY]; moved = false; anim = null; if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), m: view.mpp }; } });
  cv.addEventListener('pointermove', e => {
    const r = cv.getBoundingClientRect();
    if (!ptrs.has(e.pointerId)) { const hit = pickAt(e.clientX - r.left, e.clientY - r.top); cv.style.cursor = hit ? 'pointer' : 'grab'; return; }
    const prev = ptrs.get(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) moved = true;
    if (ptrs.size === 1) { view.x -= (e.clientX - prev[0]) * view.mpp; view.z -= (e.clientY - prev[1]) * view.mpp; cv.style.cursor = 'grabbing'; }
    else if (ptrs.size === 2 && pinch) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); const cx = (a[0] + b[0]) / 2 - r.left, cy = (a[1] + b[1]) / 2 - r.top; zoomAt(cx, cy, pinch.m * pinch.d / Math.max(10, d)); }
    clampView();
  });
  const up = e => {
    const r = cv.getBoundingClientRect();
    if (ptrs.size === 1 && !moved && downAt) { const hit = pickAt(e.clientX - r.left, e.clientY - r.top); if (hit && onPick) onPick(hit.pick); }
    ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null;
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); pinch = null; });
  cv.addEventListener('wheel', e => { e.preventDefault(); const r = cv.getBoundingClientRect(); anim = null; zoomAt(e.clientX - r.left, e.clientY - r.top, view.mpp * Math.pow(1.0018, e.deltaY)); clampView(); }, { passive: false });
}
function zoomAt(sx, sy, mpp) { const [wx, wz] = toWorld(sx, sy); view.mpp = Math.max(0.35, Math.min(MAXMPP(), mpp)); view.x = wx - (sx - W / 2) * view.mpp; view.z = wz - (sy - H / 2) * view.mpp; }
export const getView = () => ({ ...view });
// on-screen buttons and keys: zoom in/out around the centre, or move by a third of the screen
export function nudge(c) {
  const v = anim ? { x: anim.x1, z: anim.z1, mpp: anim.m1 } : view, step = Math.min(W, H) * 0.33 * v.mpp;
  let { x, z, mpp } = v;
  if (c === 'in') mpp = Math.max(0.35, mpp / 1.7); else if (c === 'out') mpp = Math.min(MAXMPP(), mpp * 1.7);
  else if (c === 'up') z -= step; else if (c === 'down') z += step; else if (c === 'left') x -= step; else if (c === 'right') x += step;
  anim = { x0: view.x, z0: view.z, m0: view.mpp, x1: x, z1: z, m1: mpp, t0: performance.now(), d: 280 };
}

// ---------- markers ----------
let marks = [];   // {x, z, r, pick, draw}
function pickAt(sx, sy) {
  let best = null, bd = 1e9;
  for (const m of marks) { if (!m.pick) continue; const [px, py] = toScreen(m.x, m.z), cy = m.kind === 'pin' ? py - m.r * 1.06 : py; const d = Math.hypot(px - sx, cy - sy) - (m.sel ? 6 : 0); if (d < m.r + 8 && d < bd) { bd = d; best = m; } }
  return best;
}
const ICON = {};
function icon(kind, col) {
  const key = kind + col; if (ICON[key]) return ICON[key];
  const s = 64, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d');
  g.fillStyle = col; g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 6; g.shadowOffsetY = 2;
  if (kind === 'pin') { g.beginPath(); g.arc(32, 26, 20, Math.PI * 0.8, Math.PI * 2.2); g.lineTo(32, 60); g.closePath(); g.fill(); g.shadowColor = 'transparent'; g.stroke(); }
  else if (kind === 'sq') { g.beginPath(); g.roundRect(8, 8, 48, 48, 12); g.fill(); g.shadowColor = 'transparent'; g.stroke(); }
  else { g.beginPath(); g.arc(32, 32, 22, 0, 7); g.fill(); g.shadowColor = 'transparent'; g.stroke(); }
  g.shadowColor = 'transparent'; g.fillStyle = '#ffffff'; g.strokeStyle = '#ffffff';
  const glyph = kind === 'pin' ? [32, 26] : [32, 32];
  const [cx, cy] = glyph;
  if (col.glyph) {}
  ICON[key] = c; c.glyphAt = glyph; return c;
}
function glyph(g, type, x, y, s) { // simple white symbols
  g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineWidth = 1.6; g.lineJoin = 'round';
  if (type === 'car') { g.beginPath(); g.moveTo(-8, 2); g.lineTo(-7, -2); g.lineTo(-4, -5); g.lineTo(4, -5); g.lineTo(7, -2); g.lineTo(8, 2); g.lineTo(8, 4); g.lineTo(-8, 4); g.closePath(); g.fill(); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(-4, -4, 3.5, 2.5); g.fillRect(0.8, -4, 3.5, 2.5); g.fillStyle = '#222'; g.beginPath(); g.arc(-4.5, 4.5, 2, 0, 7); g.arc(4.5, 4.5, 2, 0, 7); g.fill(); }
  else if (type === 'home') { g.beginPath(); g.moveTo(-8, 0); g.lineTo(0, -8); g.lineTo(8, 0); g.lineTo(6, 0); g.lineTo(6, 8); g.lineTo(-6, 8); g.lineTo(-6, 0); g.closePath(); g.fill(); }
  else if (type === 'garage') { g.beginPath(); g.moveTo(-9, -2); g.lineTo(0, -8); g.lineTo(9, -2); g.lineTo(9, 8); g.lineTo(-9, 8); g.closePath(); g.fill(); g.fillStyle = 'rgba(0,0,0,.35)'; for (let i = 0; i < 3; i++) g.fillRect(-6, -1 + i * 3, 12, 1.6); }
  else if (type === 'lot') { g.fillRect(-9, -7, 18, 15); g.fillStyle = 'rgba(0,0,0,.35)'; for (let i = 0; i < 3; i++) g.fillRect(-7 + i * 6, -5, 1.2, 11); }
  else if (type === 'wrench') { g.rotate(-0.7); g.fillRect(-1.8, -3, 3.6, 12); g.beginPath(); g.arc(0, -5, 5, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(-1.5, -10, 3, 5); }
  else if (type === 'truck') { g.fillRect(-9, -3, 12, 7); g.fillRect(3, -1, 6, 5); g.fillStyle = '#222'; g.beginPath(); g.arc(-5, 5, 2, 0, 7); g.arc(5, 5, 2, 0, 7); g.fill(); }
  else if (type === 'tyre') { g.lineWidth = 3.2; g.beginPath(); g.arc(0, 0, 6.5, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, 2, 0, 7); g.fill(); }
  else if (type === 'parts') { g.beginPath(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, r = i % 2 ? 6 : 8.5; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.arc(0, 0, 2.6, 0, 7); g.fill(); }
  else if (type === 'scrap') { g.beginPath(); g.moveTo(-9, 6); g.lineTo(-6, -2); g.lineTo(-1, 0); g.lineTo(2, -6); g.lineTo(9, -3); g.lineTo(8, 6); g.closePath(); g.fill(); }
  else if (type === 'check') { g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(-7, 0); g.lineTo(-2, 5); g.lineTo(8, -6); g.stroke(); }
  else if (type === 'sparkle') { g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, r = i % 2 ? 2.6 : 9; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); }
  else if (type === 'gavel') { g.rotate(-0.7); g.fillRect(-7, -6, 14, 6); g.fillRect(-1.4, 0, 2.8, 10); }
  else if (type === 'person') { g.beginPath(); g.arc(0, -4, 3.2, 0, 7); g.fill(); g.beginPath(); g.arc(0, 6, 6, Math.PI, 0); g.fill(); }
  g.restore();
}

// state from the game, refreshed a few times a second
let ST = null;
export function sync(S, PROPERTIES, SHOP, selected, staff) { ST = { S, PROPERTIES, SHOP, selected, staff }; }

// ---------- per frame ----------
export function frame(night, now) {
  if (!D || !W) return;
  if (anim) {
    const k = Math.min(1, (now - anim.t0) / anim.d), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    const lm = Math.log(anim.m0) + (Math.log(anim.m1) - Math.log(anim.m0)) * e;
    view.x = anim.x0 + (anim.x1 - anim.x0) * e; view.z = anim.z0 + (anim.z1 - anim.z0) * e; view.mpp = Math.exp(lm);
    if (k >= 1) anim = null;
  }
  clampView();
  const g = ctx; g.setTransform(1, 0, 0, 1, 0, 0);
  // tiles: the level drawn is at least as sharp as the screen; a coarser level fills in while tiles render
  const lv = lvlOf(view.mpp), mD = view.mpp / dpr; // metres per device pixel now
  const draw = (L, request) => {
    const m = mppOfLvl(L), span = TS * m;
    const x0 = view.x - W / 2 * view.mpp, z0 = view.z - H / 2 * view.mpp, x1 = view.x + W / 2 * view.mpp, z1 = view.z + H / 2 * view.mpp;
    let complete = true;
    for (let tx = Math.floor(x0 / span); tx <= Math.floor(x1 / span); tx++) for (let tz = Math.floor(z0 / span); tz <= Math.floor(z1 / span); tz++) {
      const t = tile(L, tx, tz);
      if (!t) { complete = false; if (request) want(L, tx, tz); continue; }
      const sx = (tx * span - view.x) / mD + cv.width / 2, sy = (tz * span - view.z) / mD + cv.height / 2, sz = span / mD;
      g.drawImage(t.c, sx, sy, sz + 0.5, sz + 0.5);
    }
    return complete;
  };
  g.fillStyle = C.land; g.fillRect(0, 0, cv.width, cv.height);
  g.imageSmoothingEnabled = true;
  g.fillStyle = DC ? C.outside : C.land; g.fillRect(0, 0, cv.width, cv.height);
  if (!draw(lv, false)) { for (let L2 = Math.min(MAXLV, lv + 1); L2 <= Math.min(MAXLV, lv + 3); L2++) if (draw(L2, L2 === Math.min(MAXLV, lv + 2))) break; draw(lv, true); }
  pumpTiles();
  if (night > 0) { g.fillStyle = `rgba(14,22,52,${night * 0.38})`; g.fillRect(0, 0, cv.width, cv.height); }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  labels(g);
  markers(g, now);
  // attribution (required by the ODbL)
  g.font = '11px Barlow, Arial, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'bottom';
  const t = '© OpenStreetMap-közreműködők'; const tw = g.measureText(t).width;
  g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(4, H - 18, tw + 8, 15); g.fillStyle = '#333'; g.fillText(t, 8, H - 5);
  // scale bar
  const target = 120 * view.mpp, pow = Math.pow(10, Math.floor(Math.log10(target))), nice = [1, 2, 5].map(k => k * pow).filter(v => v <= target).pop() || pow, bw = nice / view.mpp;
  g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(tw + 18, H - 18, bw + 50, 15);
  g.strokeStyle = '#333'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(tw + 22, H - 8); g.lineTo(tw + 22, H - 5); g.lineTo(tw + 22 + bw, H - 5); g.lineTo(tw + 22 + bw, H - 8); g.stroke();
  g.fillStyle = '#333'; g.fillText(nice >= 1000 ? nice / 1000 + ' km' : nice + ' m', tw + 27 + bw, H - 4);
}

// street, place and district names, placed without overlaps; recomputed when the view settles
function labels(g) {
  const key = `${Math.round(view.x / (view.mpp * 40))}|${Math.round(view.z / (view.mpp * 40))}|${view.mpp.toFixed(3)}|${W}|${H}`;
  if (key !== viewKey) { viewKey = key; labelCache = null; labels.t = performance.now(); }
  if (!labelCache && performance.now() - (labels.t || 0) > 120) labelCache = layoutLabels();
  if (!labelCache) return;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const L of labelCache) {
    const [sx, sy] = toScreen(L.x, L.z);
    g.save(); g.translate(sx, sy); if (L.rot) g.rotate(L.rot);
    if (L.dot) { g.fillStyle = '#4b4740'; g.beginPath(); g.arc(0, 0, 2.6, 0, 7); g.fill(); g.translate(0, -11); }
    g.font = L.font; g.lineWidth = L.halo; g.strokeStyle = L.haloCol || 'rgba(255,255,255,.92)'; g.lineJoin = 'round'; g.strokeText(L.text, 0, 0); g.fillStyle = L.col; g.fillText(L.text, 0, 0);
    g.restore();
  }
}
function layoutLabels() {
  const out = [], boxes = [], mp = view.mpp;
  const x0 = view.x - W / 2 * mp, z0 = view.z - H / 2 * mp, x1 = view.x + W / 2 * mp, z1 = view.z + H / 2 * mp;
  const free = (sx, sy, w, h) => { const b = [sx - w / 2 - 4, sy - h / 2 - 3, sx + w / 2 + 4, sy + h / 2 + 3]; if (b[0] < 0 || b[1] < 0 || b[2] > W || b[3] > H) return false; for (const o of boxes) if (!(b[2] < o[0] || b[0] > o[2] || b[3] < o[1] || b[1] > o[3])) return false; boxes.push(b); return true; };
  const meas = (font, t) => { ctx.font = font; return ctx.measureText(t).width; };
  // reserve marker spots
  for (const m of marks) { const [sx, sy] = toScreen(m.x, m.z); boxes.push([sx - m.r, sy - m.r * 1.6, sx + m.r, sy + m.r]); }
  if (DC) {
    if (mp > 14) { const font = `800 ${mp > 300 ? 15 : 18}px Barlow, Arial, sans-serif`, [sx, sy] = toScreen(1000, -500); if (free(sx, sy, meas(font, 'Budapest'), 20)) out.push({ x: 1000, z: -500, text: 'Budapest', font, col: '#2c2a3e', halo: 4 }); }
    if (mp > 260) for (const c of DC.counties) { if (c.name === 'Budapest') continue; const text = c.name.replace(' vármegye', '').replace(' megye', ''), font = 'italic 600 12px Barlow, Arial, sans-serif'; const [sx, sy] = toScreen(c.x, c.z); if (free(sx, sy, meas(font, text), 14)) out.push({ x: c.x, z: c.z, text, font, col: '#7a6aa0', halo: 3 }); }
    const minPop = mp > 700 ? 60000 : mp > 300 ? 20000 : mp > 120 ? 7000 : mp > 50 ? 2500 : mp > 20 ? 600 : 0;
    for (const [x, z, name, kind, pop] of DC.places) {
      if (x < x0 || x > x1 || z < z0 || z > z1) continue;
      const p2 = pop || (kind === 'city' ? 40000 : kind === 'town' ? 8000 : 900); if (p2 < minPop) continue;
      if (D && x > D.bbox[0] && x < D.bbox[2] && z > D.bbox[1] && z < D.bbox[3] && mp < 40) continue;
      const big = p2 > 90000 ? 16 : p2 > 25000 ? 14 : p2 > 6000 ? 12.5 : 11.5;
      const font = `${p2 > 25000 ? 800 : 600} ${big}px Barlow, Arial, sans-serif`;
      const [sx, sy] = toScreen(x, z); if (free(sx, sy, meas(font, name), big + 2)) out.push({ x, z, text: name, font, col: p2 > 25000 ? '#2c2a3e' : '#4b4740', halo: 3.5, dot: mp > 20 });
    }
    if (mp < 5) { // street names of towns
      const SC = DC.index.st, cand = [];
      for (let i = Math.floor(x0 / SC); i <= Math.floor(x1 / SC); i++) for (let j = Math.floor(z0 / SC); j <= Math.floor(z1 / SC); j++) { const ch = cChunks.get('st' + i + '_' + j); if (ch && ch.ready) for (const e of ch.list) if (e.name && !(e.bb[2] < x0 || e.bb[0] > x1 || e.bb[3] < z0 || e.bb[1] > z1)) cand.push(e); }
      streetLabels(cand, out, free, meas, mp, x0, z0, x1, z1);
    }
  }
  const bpView = !(x1 < D.bbox[0] || x0 > D.bbox[2] || z1 < D.bbox[1] || z0 > D.bbox[3]);
  if (!bpView || mp > 60) return out;
  if (mp > 9) for (const d of D.districts) {
    const text = d.name.replace(' kerület', '. ker.').replace('.. ', '. '), font = `700 ${mp > 25 ? 12 : 14}px Barlow, Arial, sans-serif`;
    const [sx, sy] = toScreen(d.x, d.z); if (free(sx, sy, meas(font, text), 16)) out.push({ x: d.x, z: d.z, text, font, col: '#5b4b86', halo: 4 });
  }
  if (mp > 3.5) { const font = 'italic 600 15px Barlow, Arial, sans-serif'; for (const [x, z] of [[-150, -9000], [180, 2600], [700, 9600]]) { const [sx, sy] = toScreen(x, z); if (free(sx, sy, 40, 16)) out.push({ x, z, text: 'Duna', font, col: '#2f6fae', halo: 3, haloCol: 'rgba(200,228,250,.9)' }); } }
  if (mp < 14 && mp > 1.2) for (const [x, z, name, kind] of D.places) {
    if (x < x0 || x > x1 || z < z0 || z > z1) continue;
    if (kind === 'neighbourhood' && mp > 5) continue;
    const font = `600 ${kind === 'suburb' ? 13 : 11.5}px Barlow, Arial, sans-serif`;
    const [sx, sy] = toScreen(x, z); if (free(sx, sy, meas(font, name), 14)) out.push({ x, z, text: name, font, col: '#5d5a55', halo: 3.5 });
  }
  if (mp < 6) { // street names along long, named segments
    const seen = new Set(), cand = [];
    for (let gx = Math.floor(x0 / D.CELL); gx <= Math.floor(x1 / D.CELL); gx++) for (let gz = Math.floor(z0 / D.CELL); gz <= Math.floor(z1 / D.CELL); gz++) for (const i of D.grid.get(gx * 1000 + gz) || []) {
      const e = D.edges[i]; if (!e.name || e.cls > 5 || seen.has(i)) continue; seen.add(i);
      if (e.cls === 5 && mp > 2.2) continue; if (e.cls === 4 && mp > 4) continue;
      cand.push(e);
    }
    streetLabels(cand, out, free, meas, mp, x0, z0, x1, z1);
  }
  return out;
}

function streetLabels(cand, out, free, meas, mp, x0, z0, x1, z1) {
  cand.sort((a, b) => a.cls - b.cls || b.len - a.len);
    const used = new Map();
    for (const e of cand.slice(0, 600)) {
      if ((used.get(e.name) || 0) >= 2) continue;
      const font = `600 ${e.cls <= 2 ? 12 : 11}px Barlow, Arial, sans-serif`, tw = meas(font, e.name);
      // the longest straight piece of the edge
      const a = e.pts; let best = -1, bl = 0;
      for (let k = 0; k < a.length - 2; k += 2) { const l = Math.hypot(a[k + 2] - a[k], a[k + 3] - a[k + 1]) / mp; if (l > bl) { bl = l; best = k; } }
      if (bl < tw + 16) continue;
      const mx = (a[best] + a[best + 2]) / 2, mz = (a[best + 1] + a[best + 3]) / 2;
      if (mx < x0 || mx > x1 || mz < z0 || mz > z1) continue;
      let rot = Math.atan2(a[best + 3] - a[best + 1], a[best + 2] - a[best]); if (rot > Math.PI / 2) rot -= Math.PI; if (rot < -Math.PI / 2) rot += Math.PI;
      const [sx, sy] = toScreen(mx, mz), c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot));
      if (!free(sx, sy, tw * c + 13 * s, tw * s + 13 * c)) continue;
      used.set(e.name, (used.get(e.name) || 0) + 1);
      out.push({ x: mx, z: mz, rot, text: e.name, font, col: '#3e3b37', halo: 3 });
    }
}

const routeCache = new Map();
function markers(g, now) {
  marks = [];
  if (!ST) return;
  const { S, PROPERTIES, SHOP, selected, staff } = ST, mp = view.mpp;
  const U = 100; // game unit -> metres
  const put = (x, z, kind, col, gl, size, pick, label, labelCol) => marks.push({ x: x * U, z: z * U, kind, col, gl, r: size / 2, pick, label, labelCol, sel: !!pick && (pick.listing || pick.prop || pick.venue) === selected });
  // trip route of the player
  const task = S.player.task;
  if (task && task.type === 'trip') {
    const k = (S.t - task.start) / (task.end - task.start);
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [col, w] of [['rgba(30,70,160,.35)', 9], ['#2f6fdc', 4.5]]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); task.pts.forEach((p, i) => { const [sx, sy] = toScreen(p.x * U, p.z * U); i ? g.lineTo(sx, sy) : g.moveTo(sx, sy); }); g.stroke(); }
    const p = along(task.pts, k); put(p.x, p.z, 'player', '#E9B54A', task.drivingId ? 'car' : 'person', 30, null);
  }
  // listings
  for (const l of S.listings) {
    const sel = l.id === selected;
    put(l.x, l.z, 'pin', sel ? '#E9B54A' : l.urgent ? '#e0673f' : '#3c5ea8', 'car', sel ? 40 : mp < 3 ? 30 : 24, { listing: l.id });
  }
  for (const id in PROPERTIES) {
    const d = PROPERTIES[id], owned = S.props.some(p => p.id === id);
    const m = d.market && S.market && S.market[id], offer = !owned && m && m.until > S.t;
    if (!owned && (d.legacy || (d.market && !offer))) continue; // showrooms in use are not on the map
    if (!owned && !offer && selected !== 'props' && selected !== id) continue;
    put(d.x, d.z, 'sq', owned ? '#d39b2a' : offer ? '#FF7A1A' : '#5a5a63', d.kind === 'utca' ? 'home' : d.kind === 'garázs' ? 'garage' : 'lot', selected === id ? 38 : 30, { prop: id }, offer ? `${d.name}: ${m.mode === 'eladó' ? 'eladó' : m.mode === 'kiadó' ? 'kiadó' : 'kiadó/eladó'}` : d.name, owned ? '#7a4f05' : offer ? '#a34a06' : '#2e3f6e');
  }
  // usable places: zoomed in, or when the places list or one of them is open
  for (const v of Object.values(VENUES)) {
    const sel = selected === v.id;
    if (!sel && selected !== 'places' && mp > 9) continue;
    const T = TYPES[v.type]; put(v.x, v.z, 'circle', T.col, T.glyph, sel ? 34 : 24, { venue: v.id }, sel || mp < 4 ? v.name : null, '#333');
  }
  for (const c of S.cars) if (c.place.kind === 'transit') {
    const pl = c.place, to = PROPERTIES[pl.to], from = pl.from || to, key = c.id + '|' + from.x + '|' + from.z;
    if (!routeCache.has(key)) routeCache.set(key, route(from, to).pts);
    const k = Math.min(1, (S.t - (pl.started || (pl.started = S.t))) / Math.max(1, pl.until - pl.started));
    const p = along(routeCache.get(key), k); put(p.x, p.z, 'circle', '#d8a21c', 'truck', 22, { car: c.id });
  }
  for (const e of staff || []) put(e.x, e.z, 'circle', '#6f86c4', e.moving ? 'person' : 'person', 18, null);
  if (!task || task.type !== 'trip') { const p = ST.playerAt; if (p) put(p.x, p.z, 'player', '#E9B54A', 'person', 30, null); }
  // draw: the player above the others, the place being looked at on the very top; the player steps aside when on the same spot
  const rank = m => m.sel ? 2 : m.kind === 'player' ? 1 : 0;
  marks.sort((a, b) => rank(a) - rank(b) || a.z - b.z);
  for (const m of marks) {
    let [sx, sy] = toScreen(m.x, m.z), s = m.r * 2;
    if (m.kind === 'player' && marks.some(o => o.pick && Math.hypot((o.x - m.x) / mp, (o.z - m.z) / mp) < 26)) { sx -= 20; sy += 12; s = 22; }
    if (m.sel) { // pulsing halo around the one being looked at
      const pulse = 0.5 + 0.5 * Math.sin(now / 240), cy = m.kind === 'pin' ? sy - s * 0.53 : sy;
      g.strokeStyle = `rgba(255,122,26,${0.9 - pulse * 0.5})`; g.lineWidth = 3; g.beginPath(); g.arc(sx, cy, s * (0.62 + pulse * 0.22), 0, 7); g.stroke();
    }
    if (sx < -60 || sy < -60 || sx > W + 60 || sy > H + 60) continue;
    if (m.kind === 'player') {
      const pulse = 1 + 0.25 * Math.sin(now / 260);
      g.fillStyle = 'rgba(233,181,74,.25)'; g.beginPath(); g.arc(sx, sy, s * 0.75 * pulse, 0, 7); g.fill();
      g.drawImage(icon('circle', m.col), sx - s / 2, sy - s / 2, s, s); glyph(g, m.gl, sx, sy, s / 40);
      continue;
    }
    const ic = icon(m.kind === 'pin' ? 'pin' : m.kind === 'sq' ? 'sq' : 'circle', m.col);
    const ox = sx - s / 2, oy = m.kind === 'pin' ? sy - s * 0.94 : sy - s / 2;
    g.drawImage(ic, ox, oy, s, s);
    glyph(g, m.gl, sx, m.kind === 'pin' ? sy - s * 0.53 : sy, s / 44);
    if (m.label && mp < 18 || (m.sel && m.kind === 'pin')) {
      if (!m.label) m.label = 'Megtekintett autó', m.labelCol = '#c2540a';
      g.font = '700 12px Barlow, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'top';
      g.lineWidth = 3.5; g.strokeStyle = 'rgba(255,255,255,.95)'; g.strokeText(m.label, sx, sy + s / 2 + 2); g.fillStyle = m.labelCol; g.fillText(m.label, sx, sy + s / 2 + 2);
    }
  }
}
export function setPlayerAt(p) { if (ST) ST.playerAt = p; }
