// The 3D view. Two modes share one renderer:
//  - 'local': the place where the player is (room, garage, lot, seller, workshop), built by local3d.js
//  - 'map':   stylised Budapest, shown while travelling or when the player opens it
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { RIVER_W, riverX, isBuda, BRIDGES, DISTRICTS, along } from '../sim/world.js';
import { buildCar, disposeCar } from './cars3d.js';
import { PROPERTIES, SHOP } from '../sim/game.js';
import { buildScene, disposeScene, lightScene } from './local3d.js';

const SIZE = 300;
let renderer, scene, camera, controls, sun, hemi, raycaster, pointer, onPick, container;
let markers = new Map(), propMeshes = new Map(), playerObj, shopObj, transitObjs = new Map();
let labelLayer, labels = [], groundMesh, winMat, riverTex, traffic;
let mode = 'map';
const L = { scene: null, camera: null, controls: null, sun: null, hemi: null, sc: null, key: '' };

function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

// ---------- roads ----------
const ringPts = (r, a0, a1, cx = -6, cz = 2) => { const p = []; for (let a = a0; a <= a1 + 1e-6; a += 0.08) p.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r * 1.15]); return p; };
const ROADS = [
  { w: 0.9, pts: ringPts(7, -1.6, 1.6, -8, 2) },   // Kiskörút
  { w: 1.1, pts: ringPts(14, -1.6, 1.6) },           // Nagykörút
  { w: 1.3, pts: ringPts(28, -1.5, 1.5, -6, 4) },    // Hungária körút
  ...[-1.2, -0.7, -0.25, 0.2, 0.6, 1.0, 1.35].map(a => ({ w: 1.2, pts: [[0, 0], [Math.cos(a) * 140, Math.sin(a) * 140]] })),
  ...[2.3, 2.8, 3.3, 3.8].map(a => ({ w: 1, pts: [[-16, 0], [-16 + Math.cos(a) * 130, Math.sin(a) * 130]] })),
  { w: 0.9, pts: Array.from({ length: 61 }, (_, i) => { const z = -150 + i * 5; return [riverX(z) - RIVER_W - 1.2, z]; }) }, // Buda quay
  { w: 0.9, pts: Array.from({ length: 61 }, (_, i) => { const z = -150 + i * 5; return [riverX(z) + RIVER_W + 1.2, z]; }) }, // Pest quay
];
for (const b of BRIDGES) ROADS.push({ w: 0.8, bridge: true, pts: [[riverX(b.z) - RIVER_W - 1.5, b.z], [riverX(b.z) + RIVER_W + 1.5, b.z]] });
const inRiver = (x, z) => Math.abs(x - riverX(z)) < RIVER_W + 0.6;

function ribbon(pts, w, y) {
  const pos = [], uv = [], idx = []; let len = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i], [nx, nz] = pts[Math.min(i + 1, pts.length - 1)], [px, pz] = pts[Math.max(i - 1, 0)];
    let dx = nx - px, dz = nz - pz; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    if (i) len += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
    pos.push(x - dz * w / 2, y, z + dx * w / 2, x + dz * w / 2, y, z - dx * w / 2); uv.push(0, len / 2, 1, len / 2);
    if (i) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function roadTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#4a4d55'; g.fillRect(0, 0, 64, 128); g.fillStyle = '#d9d4c4'; g.fillRect(0, 0, 4, 128); g.fillRect(60, 0, 4, 128);
  g.fillStyle = '#e8e2cf'; g.fillRect(30, 0, 4, 60);
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.08})`; g.fillRect(Math.random() * 64, Math.random() * 128, 2, 2); }
  const t = new THREE.CanvasTexture(c); t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function roadMeshes() {
  const grp = new THREE.Group(), m = new THREE.MeshStandardMaterial({ map: roadTexture(), roughness: 0.9, side: THREE.DoubleSide });
  for (const r of ROADS) {
    let seg = [];
    const flush = () => { if (seg.length > 1) { const me = new THREE.Mesh(ribbon(seg, r.w, r.bridge ? 0.56 : 0.04), m); me.receiveShadow = true; grp.add(me); } seg = []; };
    const dense = []; for (let i = 0; i < r.pts.length - 1; i++) { const [x0, z0] = r.pts[i], [x1, z1] = r.pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 3)); for (let k = 0; k < n; k++) dense.push([x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n]); }
    dense.push(r.pts[r.pts.length - 1]);
    for (const p of dense) { if (Math.abs(p[0]) > 148 || Math.abs(p[1]) > 148 || (!r.bridge && inRiver(p[0], p[1]))) flush(); else seg.push(p); }
    flush();
  }
  return grp;
}

function groundTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 2048;
  const g = c.getContext('2d'), k = 2048 / SIZE, X = x => (x + SIZE / 2) * k, Z = z => (z + SIZE / 2) * k;
  g.fillStyle = '#c4bead'; g.fillRect(0, 0, 2048, 2048);
  g.fillStyle = '#a3b48a'; g.beginPath(); g.moveTo(0, 0);
  for (let z = -150; z <= 150; z += 5) g.lineTo(X(riverX(z)), Z(z));
  g.lineTo(0, 2048); g.closePath(); g.fill();
  const grd = g.createRadialGradient(X(5), Z(0), 40 * k, X(5), Z(0), 140 * k);
  grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(160,180,125,.6)');
  g.fillStyle = grd; g.fillRect(X(riverX(0)), 0, 2048, 2048);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '40,50,30'},${Math.random() * 0.06})`; g.fillRect(Math.random() * 2048, Math.random() * 2048, 3, 3); }
  g.fillStyle = '#7fa267';
  [[22, -12, 6, 4], [-46, 8, 9, 7], [-60, -30, 16, 12], [20, 42, 5, 4], [72, 44, 14, 10], [-30, -80, 12, 9], [-18, 20, 5, 4]].forEach(([x, z, a, b]) => { g.beginPath(); g.ellipse(X(x), Z(z), a * k, b * k, 0.3, 0, 7); g.fill(); });
  g.strokeStyle = 'rgba(120,118,112,.55)'; g.lineWidth = 0.35 * k;
  for (let x = -6; x < 80; x += 4) { g.beginPath(); g.moveTo(X(x), Z(-70)); g.lineTo(X(x), Z(70)); g.stroke(); }
  for (let z = -70; z < 70; z += 4) { g.beginPath(); g.moveTo(X(riverX(z) + 5), Z(z)); g.lineTo(X(80), Z(z)); g.stroke(); }
  g.strokeStyle = '#a8a192'; g.lineWidth = 1.4 * k;
  for (const s of [-1, 1]) { g.beginPath(); for (let z = -150; z <= 150; z += 4) g.lineTo(X(riverX(z) + s * (RIVER_W + 0.4)), Z(z)); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function riverMesh() {
  const pos = [], uv = [], idx = [];
  let i = 0;
  for (let z = -150; z <= 150; z += 2.5, i++) { const x = riverX(z); pos.push(x - RIVER_W, 0.05, z, x + RIVER_W, 0.05, z); uv.push(0, z / 8, 1, z / 8); if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#41708f'; x.fillRect(0, 0, 64, 256);
  for (let k = 0; k < 220; k++) { x.fillStyle = `rgba(200,225,240,${0.05 + Math.random() * 0.15})`; x.fillRect(Math.random() * 64, Math.random() * 256, 4 + Math.random() * 10, 1); }
  riverTex = new THREE.CanvasTexture(c); riverTex.wrapS = riverTex.wrapT = THREE.RepeatWrapping; riverTex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: riverTex, roughness: 0.25, metalness: 0.2, side: THREE.DoubleSide }));
  m.receiveShadow = true;
  return m;
}

function windowTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d');
  const e = document.createElement('canvas'); e.width = 64; e.height = 64; const h = e.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64); h.fillStyle = '#000'; h.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    g.fillStyle = '#3b4250'; g.fillRect(4 + x * 16, 4 + y * 16, 8, 9);
    if (Math.random() < 0.45) { h.fillStyle = Math.random() < 0.7 ? '#ffd27a' : '#cfe0ff'; h.fillRect(4 + x * 16, 4 + y * 16, 8, 9); }
  }
  const t = new THREE.CanvasTexture(c), te = new THREE.CanvasTexture(e);
  for (const tt of [t, te]) { tt.wrapS = tt.wrapT = THREE.RepeatWrapping; tt.colorSpace = THREE.SRGBColorSpace; }
  return [t, te];
}

// ---------- buildings ----------
function buildings() {
  const r = rng(42), group = new THREE.Group();
  const [wt, we] = windowTexture();
  winMat = new THREE.MeshStandardMaterial({ map: wt, emissiveMap: we, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.85 });
  const roofFlat = new THREE.MeshStandardMaterial({ color: '#8b8478', roughness: 0.95 });
  const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
  const mats = [winMat, winMat, roofFlat, roofFlat, winMat, winMat];
  const boxes = [], houses = [];
  const pal = ['#e8dcc6', '#d9c9ad', '#cfc6b8', '#e6e1d6', '#c9b99d', '#d7cfc0', '#e3cfb2', '#c8bfae'];
  const keep = [...Object.values(PROPERTIES), SHOP];
  const nearPlace = (x, z, r) => keep.some(k => Math.hypot(x - k.x, z - k.z) < r);
  const onRoad = (x, z, pad) => ROADS.some(rd => { for (let i = 0; i < rd.pts.length - 1; i++) { const [x0, z0] = rd.pts[i], [x1, z1] = rd.pts[i + 1]; const dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / l2)); if (Math.hypot(x - x0 - dx * t, z - z0 - dz * t) < rd.w / 2 + pad) return true; } return false; });
  // inner Pest: perimeter blocks with courtyards
  for (let gx = -6; gx < 44; gx += 4) for (let gz = -44; gz < 44; gz += 4) {
    const cx = gx + 2, cz = gz + 2, dc = Math.hypot(cx - 2, cz);
    if (dc > 40 || isBuda(cx - 2.5, cz) || Math.abs(cx - riverX(cz)) < RIVER_W + 2.5 || onRoad(cx, cz, 1.6) || nearPlace(cx, cz, 6.5)) continue;
    if (r() < 0.06) continue;
    const h = 1.6 + r() * 1.4 - dc * 0.012, s = 3.1, t = 0.85, col = pal[Math.floor(r() * pal.length)];
    boxes.push([cx, cz - s / 2 + t / 2, s, h, t, col], [cx, cz + s / 2 - t / 2, s, h * (0.9 + r() * 0.2), t, col], [cx - s / 2 + t / 2, cz, t, h, s - 2 * t, col], [cx + s / 2 - t / 2, cz, t, h * (0.9 + r() * 0.2), s - 2 * t, col]);
  }
  // outer areas: housing estates, mid-rise, family houses
  const estates = [[4, -34], [44, 16], [42, -56], [8, -78], [-27, 30], [26, 58], [40, 40], [-34, -62]];
  let tries = 0;
  while (tries++ < 9000) {
    const x = (r() - 0.5) * 280, z = (r() - 0.5) * 280, buda = isBuda(x, z), dc = Math.hypot(x - 2, z);
    if (Math.abs(x - riverX(z)) < RIVER_W + 1.8 || (!buda && dc < 41) || onRoad(x, z, 0.9) || nearPlace(x, z, 6)) continue;
    const est = estates.find(([ex, ez]) => Math.hypot(x - ex, z - ez) < 7);
    if (est && r() < 0.5) { const rot = r() < 0.5; boxes.push([x, z, rot ? 0.8 : 4, 3 + r() * 2, rot ? 4 : 0.8, '#dad7cf']); continue; }
    const dens = buda ? 0.3 * Math.exp(-dc / 70) + 0.08 : Math.exp(-(dc - 40) / 35) * 0.55 + 0.1;
    if (r() > dens) continue;
    if (dc < 75 && !buda && r() < 0.45) { boxes.push([x, z, 1.2 + r() * 1.5, 0.9 + r() * 1.4 + (r() < 0.04 ? 3 : 0), 1.2 + r() * 1.5, pal[Math.floor(r() * pal.length)]]); continue; }
    houses.push([x, z, 0.7 + r() * 0.5, r() * Math.PI]);
  }
  const inst = new THREE.InstancedMesh(geo, mats, boxes.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
  boxes.forEach(([x, z, w, h, d, c], i) => { m.compose(p.set(x, 0, z), q.identity(), s.set(w, h, d)); inst.setMatrixAt(i, m); inst.setColorAt(i, col.set(c)); });
  inst.castShadow = inst.receiveShadow = true; group.add(inst);
  const hg = new THREE.BoxGeometry(1, 0.55, 0.8); hg.translate(0, 0.275, 0);
  const rg = new THREE.ConeGeometry(0.78, 0.45, 4); rg.rotateY(Math.PI / 4); rg.scale(1, 1, 0.82); rg.translate(0, 0.55 + 0.225, 0);
  const hm = new THREE.InstancedMesh(hg, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 }), houses.length);
  const rm = new THREE.InstancedMesh(rg, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8, flatShading: true }), houses.length);
  const roofs = ['#9b4a32', '#8a3f2c', '#6e6a66', '#a5583b', '#5b4a42'], walls = ['#efe6d6', '#e6d7bd', '#dfe3da', '#f1e2d0', '#d8cdbb'];
  houses.forEach(([x, z, sc, rot], i) => { m.compose(p.set(x, 0, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot), s.set(sc, sc, sc)); hm.setMatrixAt(i, m); rm.setMatrixAt(i, m); hm.setColorAt(i, col.set(walls[i % 5])); rm.setColorAt(i, col.set(roofs[(i * 7) % 5])); });
  hm.castShadow = rm.castShadow = true; hm.receiveShadow = true; group.add(hm, rm);
  const hill = new THREE.MeshStandardMaterial({ color: '#7f9c69', flatShading: true, roughness: 1 });
  [[-60, -30, 18, 5], [-48, 4, 12, 4], [-70, 10, 16, 6], [-40, -50, 12, 3.5], [-75, -60, 14, 4], [-35, 45, 10, 2.5]].forEach(([x, z, rad, h]) => {
    const g = new THREE.ConeGeometry(rad, h, 9, 2); const mm = new THREE.Mesh(g, hill); mm.position.set(x, h / 2 - 0.05, z); mm.receiveShadow = mm.castShadow = true; group.add(mm);
  });
  const N = 1400, tg = new THREE.CylinderGeometry(0.06, 0.09, 0.6, 5); tg.translate(0, 0.3, 0);
  const cg = new THREE.IcosahedronGeometry(0.45, 0); cg.translate(0, 0.85, 0);
  const trunks = new THREE.InstancedMesh(tg, new THREE.MeshStandardMaterial({ color: '#5a4030' }), N);
  const crowns = new THREE.InstancedMesh(cg, new THREE.MeshStandardMaterial({ color: '#ffffff', flatShading: true, roughness: 0.9 }), N);
  const greens = ['#4f7a45', '#5d8a4a', '#45703e', '#6a924f'];
  for (let i = 0; i < N; i++) {
    let x, z, k = 0; do { x = (r() - 0.5) * 280; z = (r() - 0.5) * 280; k++; } while (k < 40 && (Math.abs(x - riverX(z)) < RIVER_W + 1 || (!isBuda(x, z) && Math.hypot(x - 2, z) < 40 && r() < 0.9) || onRoad(x, z, 0.5)));
    const sc = 0.8 + r() * 0.9; m.compose(p.set(x, 0, z), q.identity(), s.set(sc, sc, sc)); trunks.setMatrixAt(i, m); crowns.setMatrixAt(i, m); crowns.setColorAt(i, col.set(greens[i % 4]));
  }
  trunks.castShadow = crowns.castShadow = true; group.add(trunks, crowns);
  return group;
}

// ---------- landmarks ----------
function landmarks() {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: '#e9e0cc', flatShading: true, roughness: 0.8 });
  const steel = new THREE.MeshStandardMaterial({ color: '#7d8590', roughness: 0.5, metalness: 0.4 });
  const B = (w, h, d, m, x, y, z, parent = g) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y + h / 2, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
  for (const b of BRIDGES) {
    const x = riverX(b.z), len = RIVER_W * 2 + 3;
    const col = b.name === 'Szabadság híd' ? '#4f7a5a' : b.name === 'Erzsébet híd' || b.name === 'Megyeri híd' ? '#eceae4' : '#7d8590';
    const m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.5, metalness: 0.3 });
    B(len, 0.25, 1.1, m, x, 0.3, b.z);
    for (let k = -2; k <= 2; k++) if (k) B(0.4, 0.4, 0.8, stone, x + k * RIVER_W / 2.5, 0, b.z);
    if (['Lánchíd', 'Erzsébet híd', 'Szabadság híd', 'Megyeri híd'].includes(b.name)) {
      const tw = b.name === 'Lánchíd' ? stone : m, th = b.name === 'Megyeri híd' ? 4 : 2.4;
      for (const dx of [-RIVER_W * 0.55, RIVER_W * 0.55]) { B(0.55, th, 0.35, tw, x + dx, 0.3, b.z - 0.45); B(0.55, th, 0.35, tw, x + dx, 0.3, b.z + 0.45); B(0.55, 0.3, 1.25, tw, x + dx, th, b.z); }
      for (const dz of [-0.45, 0.45]) {
        const pts = [], half = RIVER_W * 0.55;
        for (let i = 0; i <= 24; i++) { const xx = x - len / 2 + i / 24 * len, ax = Math.abs(xx - x); const yy = ax < half ? 0.6 + (th - 0.3) * (ax / half) ** 2 : 0.6 + (th - 0.3) * (1 - (ax - half) / (len / 2 - half)); pts.push(new THREE.Vector3(xx, yy + 0.3, b.z + dz)); }
        g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.05, 4), steel));
      }
    } else if (b.name === 'Margit híd' || b.name === 'Petőfi híd') {
      for (const dz of [-0.5, 0.5]) for (const sx of [-1, 1]) { const arc = new THREE.Mesh(new THREE.TorusGeometry(RIVER_W * 0.42, 0.08, 4, 16, Math.PI), m); arc.position.set(x + sx * RIVER_W * 0.42, 0.3, b.z + dz); arc.rotation.x = Math.PI; arc.scale.y = 0.25; g.add(arc); }
    }
  }
  // Parliament on the Pest bank
  const P = new THREE.Group(); P.position.set(riverX(-12) + RIVER_W + 2.2, 0, -12); g.add(P);
  B(2.2, 1.3, 8, stone, 0, 0, 0, P); B(1.4, 1.8, 2.4, stone, 0, 0, 0, P);
  const red = new THREE.MeshStandardMaterial({ color: '#a2583f', flatShading: true });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), red); dome.position.y = 1.8; P.add(dome);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.25, 1.6, 8), red); spire.position.y = 3.3; P.add(spire);
  for (let i = -3; i <= 3; i++) if (i) for (const sx of [-1.05, 1.05]) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.9, 6), stone); t.position.set(sx, 1.75, i * 1.1); P.add(t); }
  for (const z of [-3.6, 3.6]) B(1, 2.2, 0.6, stone, 0, 0, z, P);
  // Buda Castle on its hill
  const C = new THREE.Group(); C.position.set(riverX(0) - RIVER_W - 6, 0, 0); g.add(C);
  const hillM = new THREE.MeshStandardMaterial({ color: '#7f9c69', flatShading: true });
  const hill = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 4.2, 1.6, 9), hillM); hill.position.y = 0.8; hill.scale.z = 2.4; hill.castShadow = hill.receiveShadow = true; C.add(hill);
  B(2.2, 1.2, 4.5, stone, 0, 1.6, 0.4, C);
  const cd = new THREE.Mesh(new THREE.SphereGeometry(0.65, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#4f7a6a', flatShading: true })); cd.position.set(0, 2.8, 0.4); C.add(cd);
  B(0.5, 2.2, 0.5, stone, 0.2, 1.6, -3, C); const mt = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.2, 6), new THREE.MeshStandardMaterial({ color: '#8a7a6a' })); mt.position.set(0.2, 4.4, -3); C.add(mt);
  // Gellért Hill with the Liberty Statue
  const GH = new THREE.Mesh(new THREE.ConeGeometry(5, 2.6, 10, 2), new THREE.MeshStandardMaterial({ color: '#6f8f5c', flatShading: true })); GH.position.set(riverX(10) - RIVER_W - 5.5, 1.3, 10); GH.castShadow = GH.receiveShadow = true; g.add(GH);
  B(0.2, 1.4, 0.2, stone, GH.position.x, 2.6, 10);
  // St Stephen's Basilica
  const BZ = new THREE.Group(); BZ.position.set(2, 0, -5); g.add(BZ);
  B(2, 1.4, 2.6, stone, 0, 0, 0, BZ);
  const bd = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#4a5f58', flatShading: true })); bd.position.y = 1.9; bd.scale.y = 1.3; BZ.add(bd);
  B(0.35, 0.5, 0.35, stone, 0, 1.4, 0, BZ); for (const sx of [-0.8, 0.8]) B(0.45, 2.2, 0.45, stone, sx, 0, 1.1, BZ);
  // Margaret Island
  const mi = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.2, 16), new THREE.MeshStandardMaterial({ color: '#6f9a58' })); mi.scale.set(1.5, 1, 8); mi.position.set(riverX(-30), 0.08, -30); mi.rotation.y = -0.12; mi.receiveShadow = true; g.add(mi);
  const leaf = new THREE.MeshStandardMaterial({ color: '#4f7a45', flatShading: true });
  for (let i = 0; i < 14; i++) { const t = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 0), leaf); t.position.set(riverX(-30 + (i - 7)) + (i % 3 - 1) * 0.5, 0.6, -30 + (i - 7)); t.castShadow = true; g.add(t); }
  // Puskás Aréna
  const ar = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.9, 1.3, 24, 1, true), new THREE.MeshStandardMaterial({ color: '#d7d9dd', side: THREE.DoubleSide, metalness: 0.3 })); ar.scale.z = 0.75; ar.position.set(30, 0.65, 4); ar.castShadow = true; g.add(ar);
  const pitch = new THREE.Mesh(new THREE.CircleGeometry(2.3, 24), new THREE.MeshStandardMaterial({ color: '#3e8a3a' })); pitch.rotation.x = -Math.PI / 2; pitch.scale.y = 0.75; pitch.position.set(30, 0.06, 4); g.add(pitch);
  // City Park lake
  const lake = new THREE.Mesh(new THREE.CircleGeometry(1.6, 16), new THREE.MeshStandardMaterial({ color: '#5a8ab0', roughness: 0.3 })); lake.rotation.x = -Math.PI / 2; lake.position.set(22, 0.06, -12); g.add(lake);
  return g;
}

// ---------- traffic ----------
function makeTraffic() {
  const paths = ROADS.filter(r => !r.bridge).map(r => r.pts.filter(([x, z]) => !inRiver(x, z) && Math.abs(x) < 145 && Math.abs(z) < 145)).filter(p => p.length > 1);
  for (const b of BRIDGES) paths.push([[riverX(b.z) - RIVER_W - 6, b.z], [riverX(b.z) + RIVER_W + 6, b.z]]);
  // straight radial roads are 2 points long: densify so the river test applies
  const lens = paths.map(p => { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return l; });
  const N = 220, geo = new THREE.BoxGeometry(0.32, 0.22, 0.7); geo.translate(0, 0.16, 0);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4, metalness: 0.3 }), N);
  const lg = new THREE.BoxGeometry(0.3, 0.06, 0.06); lg.translate(0, 0.2, 0.36);
  const lights = new THREE.InstancedMesh(lg, new THREE.MeshBasicMaterial({ color: '#fff2c0', transparent: true, opacity: 0 }), N);
  const cols = ['#e9ebee', '#1d1f24', '#aeb4bc', '#5f666f', '#2f5ea8', '#b3262a', '#c8b48e', '#e0b22a'];
  const r = rng(9), cars = [];
  for (let i = 0; i < N; i++) { const pi = Math.floor(r() * paths.length); cars.push({ pi, d: r() * lens[pi], v: (0.8 + r() * 0.6) * (r() < 0.5 ? 1 : -1) }); mesh.setColorAt(i, new THREE.Color(cols[i % cols.length])); }
  mesh.castShadow = true;
  return { mesh, lights, paths, lens, cars };
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1), _up = new THREE.Vector3(0, 1, 0);
function stepTraffic(dt, night) {
  const T = traffic;
  T.cars.forEach((c, i) => {
    const pts = T.paths[c.pi], Ln = T.lens[c.pi];
    c.d = ((c.d + c.v * dt) % Ln + Ln) % Ln;
    let d = c.d, k = 1;
    while (k < pts.length - 1) { const l = Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); if (d <= l) break; d -= l; k++; }
    const [x0, z0] = pts[k - 1], [x1, z1] = pts[k], l = Math.hypot(x1 - x0, z1 - z0) || 1, t = Math.min(1, d / l);
    const dx = (x1 - x0) / l, dz = (z1 - z0) / l, side = c.v > 0 ? 1 : -1;
    const x = x0 + (x1 - x0) * t - dz * 0.22 * side, z = z0 + (z1 - z0) * t + dx * 0.22 * side;
    _p.set(x, inRiver(x, z) ? 0.6 : 0.04, z);
    _q.setFromAxisAngle(_up, Math.atan2(dx * side, dz * side));
    _m.compose(_p, _q, _one); T.mesh.setMatrixAt(i, _m); T.lights.setMatrixAt(i, _m);
  });
  T.mesh.instanceMatrix.needsUpdate = true; T.lights.instanceMatrix.needsUpdate = true;
  T.lights.material.opacity = night;
}

// ---------- markers and properties ----------
function carIcon(car, scale) { const g = buildCar(car, { lod: 'low' }); g.scale.setScalar(scale); return g; }

function propMesh(def, owned, st = {}) {
  const g = new THREE.Group();
  const lotMat = new THREE.MeshStandardMaterial({ color: '#5a5f6a', roughness: 1 });
  const w = def.kind === 'telephely' ? 7 : def.kind === 'garázs' ? 3.2 : 2.6, d = def.kind === 'telephely' ? 5 : 2.4;
  const lot = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), lotMat); lot.position.y = 0.06; lot.receiveShadow = true; g.add(lot);
  if (def.kind === 'garázs') {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w * 0.95, 0.8, 1.0), new THREE.MeshStandardMaterial({ color: '#b9b2a6', flatShading: true })); b.position.set(0, 0.4, -d / 2 + 0.5); b.castShadow = true; g.add(b);
    const dm = new THREE.MeshStandardMaterial({ color: '#7f8893', metalness: 0.5 });
    for (let i = 0; i < def.slots; i++) { const door = new THREE.Mesh(new THREE.BoxGeometry(w * 0.95 / def.slots - 0.15, 0.6, 0.02), dm); door.position.set(-w * 0.95 / 2 + (i + 0.5) * w * 0.95 / def.slots, 0.32, -d / 2 + 1.01); g.add(door); }
  } else if (def.kind === 'telephely') {
    const fm = new THREE.MeshStandardMaterial({ color: '#2b2f38' });
    for (const [x, z, ww, dd] of [[0, -d / 2, w, 0.05], [-w / 2, 0, 0.05, d], [w / 2, 0, 0.05, d]]) { const f = new THREE.Mesh(new THREE.BoxGeometry(ww, 0.35, dd), fm); f.position.set(x, 0.2, z); g.add(f); }
    if (def.office || st.office) { const hh = def.office ? 1.2 : 0.8; const oc = new THREE.Mesh(new THREE.BoxGeometry(def.office ? 2.4 : 1.6, hh, 1.2), new THREE.MeshStandardMaterial({ color: def.office ? '#e9e3d6' : '#d7dde8', flatShading: true })); oc.position.set(-w / 2 + 1.4, hh / 2 + 0.1, -d / 2 + 0.8); oc.castShadow = true; g.add(oc); }
  } else {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, 1.8, 1.0), new THREE.MeshStandardMaterial({ color: '#d8c7a6', flatShading: true })); b.position.set(0, 0.9, -d / 2 + 0.2); b.castShadow = true; g.add(b);
  }
  const ring = new THREE.Mesh(new THREE.RingGeometry(Math.max(w, d) * 0.62, Math.max(w, d) * 0.62 + 0.35, 40), new THREE.MeshBasicMaterial({ color: owned ? '#E9B54A' : '#718DC1', transparent: true, opacity: 0.9 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.12; g.add(ring);
  if (st.dealer === 'open') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3, 6), new THREE.MeshStandardMaterial({ color: '#2b2f38' })); pole.position.set(w / 2 - 0.3, 1.5, d / 2 - 0.3); g.add(pole);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.8, 0.12), new THREE.MeshStandardMaterial({ color: '#E9B54A', emissive: '#7a5410', emissiveIntensity: 0.6 })); sign.position.set(w / 2 - 0.3, 3.1, d / 2 - 0.3); sign.castShadow = true; g.add(sign);
  }
  g.userData.slots = [];
  const n = def.slots;
  for (let i = 0; i < n; i++) {
    const cols = def.kind === 'telephely' ? Math.min(n, 4) : n;
    const cx = def.kind === 'telephely' ? -w / 2 + 3.2 + (i % cols) * 1.0 : -w / 2 + 0.7 + (n > 1 ? i * (w - 1.4) / (n - 1) : (w - 1.4) / 2);
    const cz = def.kind === 'telephely' ? -d / 2 + 1.5 + Math.floor(i / cols) * 1.8 : 0.55;
    g.userData.slots.push([cx, cz]);
  }
  return g;
}

function addLabel(text, cls, getPos) {
  const el = document.createElement('div'); el.className = 'lbl ' + cls; el.textContent = text; labelLayer.appendChild(el);
  const Lb = { el, getPos }; labels.push(Lb); return Lb;
}

export function initMap(cont, layer, pick) {
  onPick = pick; labelLayer = layer; container = cont;
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  container.appendChild(renderer.domElement);
  scene = new THREE.Scene();
  scene.background = new THREE.Color('#9ec3e6');
  scene.fog = new THREE.Fog('#9ec3e6', 160, 330);
  camera = new THREE.PerspectiveCamera(40, 1, 0.5, 900);
  camera.position.set(30, 70, 85);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(8, 0, 0);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.minDistance = 6; controls.maxDistance = 220; controls.maxPolarAngle = 1.25;
  controls.screenSpacePanning = false;
  controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
  hemi = new THREE.HemisphereLight('#ffffff', '#6b6a55', 1.0); scene.add(hemi);
  sun = new THREE.DirectionalLight('#fff3dc', 2.2); sun.position.set(60, 110, 40); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -150, right: 150, top: 150, bottom: -150, near: 10, far: 400 });
  scene.add(sun);
  groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), new THREE.MeshStandardMaterial({ map: groundTexture(), roughness: 1 }));
  groundMesh.rotation.x = -Math.PI / 2; groundMesh.receiveShadow = true; scene.add(groundMesh);
  traffic = makeTraffic();
  scene.add(riverMesh(), roadMeshes(), buildings(), landmarks(), traffic.mesh, traffic.lights);
  for (const d of DISTRICTS) addLabel(`${d.n} ${d.name}`, 'dist', () => new THREE.Vector3(d.x, 3, d.z));
  addLabel('Duna', 'river', () => new THREE.Vector3(riverX(48), 1, 48));
  playerObj = new THREE.Group();
  const pin = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.8, 4), new THREE.MeshStandardMaterial({ color: '#E9B54A', emissive: '#6a4a10' }));
  pin.rotation.x = Math.PI; pin.position.y = 3.2; playerObj.add(pin); playerObj.userData.pin = pin;
  scene.add(playerObj);
  // the local scene shell
  L.scene = new THREE.Scene(); L.scene.background = new THREE.Color('#a9cbe8'); L.scene.fog = new THREE.Fog('#a9cbe8', 45, 110);
  L.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 300);
  L.controls = new OrbitControls(L.camera, renderer.domElement);
  Object.assign(L.controls, { enableDamping: true, dampingFactor: 0.08, minDistance: 3, maxDistance: 45, maxPolarAngle: 1.38, screenSpacePanning: false });
  L.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
  L.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  L.controls.enabled = false;
  L.controls.addEventListener('start', () => { L.moved = true; });
  L.hemi = new THREE.HemisphereLight('#ffffff', '#6b6a55', 1); L.scene.add(L.hemi);
  L.sun = new THREE.DirectionalLight('#fff3dc', 2.2); L.sun.castShadow = true; L.sun.shadow.mapSize.set(2048, 2048); L.sun.shadow.bias = -0.0004;
  Object.assign(L.sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 120 });
  L.scene.add(L.sun, L.sun.target);
  raycaster = new THREE.Raycaster(); pointer = new THREE.Vector2();
  const setPointer = e => { const r = renderer.domElement.getBoundingClientRect(); pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };
  let down = null;
  renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    setPointer(e);
    const local = mode === 'local' && L.sc;
    raycaster.setFromCamera(pointer, local ? L.camera : camera);
    const objs = local ? L.sc.picks : [...markers.values(), ...propMeshes.values()];
    const hit = raycaster.intersectObjects(objs, true)[0];
    if (hit) { let o = hit.object; while (o && !o.userData.pick) o = o.parent; if (o) onPick(o.userData.pick); }
  });
  renderer.domElement.addEventListener('pointermove', e => {
    if (mode !== 'local' || !L.sc || e.buttons) return;
    setPointer(e); raycaster.setFromCamera(pointer, L.camera);
    renderer.domElement.style.cursor = raycaster.intersectObjects(L.sc.picks, true).length ? 'pointer' : '';
  });
  const ro = new ResizeObserver(() => { const w = container.clientWidth, h = container.clientHeight; renderer.setSize(w, h); for (const c of [camera, L.camera]) { c.aspect = w / h; c.updateProjectionMatrix(); } if (L.sc && !L.moved) aimLocal(); });
  ro.observe(container);
}

// ---------- modes ----------
export const getMode = () => mode;
export function setMode(m) {
  if (m === 'local' && !L.sc) m = 'map';
  mode = m;
  controls.enabled = m === 'map'; L.controls.enabled = m === 'local';
  labelLayer.style.display = m === 'map' ? '' : 'none';
  renderer.domElement.style.cursor = '';
}
function aimLocal() {
  L.moved = false;
  const f = L.sc.focus, t = new THREE.Vector3(...f.target);
  const narrow = L.camera.aspect < 1, dist = f.dist * Math.min(2, Math.max(1, 1.25 / L.camera.aspect));
  if (narrow) t.y -= 1.5; // the panel covers the lower half on phones
  L.controls.target.copy(t);
  L.camera.position.set(t.x + dist * Math.sin(f.phi) * Math.sin(f.theta), t.y + dist * Math.cos(f.phi), t.z + dist * Math.sin(f.phi) * Math.cos(f.theta));
}
// spec: see local3d.buildScene; spec.place identifies the place (camera is kept while it stays). key: rebuild only when it changes.
export function setLocal(spec, key) {
  if (L.key === key && L.sc) return false;
  const keepCam = L.sc && L.place === spec.place;
  if (L.sc) { L.scene.remove(L.sc.root); disposeScene(L.sc); }
  L.sc = buildScene(spec); L.key = key; L.place = spec.place;
  L.scene.add(L.sc.root);
  L.controls.maxDistance = Math.max(25, L.sc.bounds * 1.6);
  if (!keepCam) aimLocal();
  return true;
}
export function resetLocalCam() { if (L.sc) aimLocal(); }

// Sync markers with the state.
export function syncMap(S, PROPERTIES, SHOP, selected) {
  const seen = new Set();
  for (const l of S.listings) {
    seen.add(l.id);
    let m = markers.get(l.id);
    if (!m) {
      m = new THREE.Group();
      const c = carIcon(l.car, 0.55); c.position.y = 0.15; m.add(c);
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.15, 20), new THREE.MeshStandardMaterial({ color: '#ffffff' })); ped.position.y = 0.08; m.add(ped);
      m.position.set(l.x, 0, l.z); m.rotation.y = (l.x * 7 + l.z * 3) % 6.28;
      m.userData.pick = { listing: l.id }; m.userData.ped = ped; m.userData.car = c;
      scene.add(m); markers.set(l.id, m);
    }
    m.userData.ped.material.color.set(l.id === selected ? '#E9B54A' : l.urgent ? '#e6795c' : '#ffffff');
    m.scale.setScalar(l.id === selected ? 1.35 : 1);
  }
  for (const [id, m] of markers) if (!seen.has(id)) { scene.remove(m); disposeCar(m.userData.car); markers.delete(id); }
  for (const id in PROPERTIES) {
    const def = PROPERTIES[id], st = S.props.find(p => p.id === id) || {}, owned = !!st.id;
    const skey = `${owned}${st.office || 0}${st.dealer || ''}`;
    let m = propMeshes.get(id);
    if (!m || m.userData.skey !== skey) {
      if (m) { scene.remove(m); m.userData.label.el.remove(); labels = labels.filter(x => x !== m.userData.label); }
      m = propMesh(def, owned, st); m.position.set(def.x, 0, def.z); m.userData.pick = { prop: id }; m.userData.owned = owned; m.userData.skey = skey;
      m.userData.label = addLabel(def.name, owned ? 'own' : 'avail', () => new THREE.Vector3(def.x, 2.5, def.z));
      m.userData.cars = new THREE.Group(); m.add(m.userData.cars);
      scene.add(m); propMeshes.set(id, m);
    }
    m.visible = owned || selected === 'props' || selected === id;
    m.userData.label.el.style.display = m.visible ? '' : 'none';
    const parked = S.cars.filter(c => c.place.kind === 'prop' && c.place.id === id);
    const key = parked.map(c => c.id + c.color + c.comps.karossz).join();
    if (m.userData.key !== key) {
      m.userData.key = key; m.userData.cars.children.forEach(disposeCar); m.userData.cars.clear();
      parked.forEach((c, i) => { const s = m.userData.slots[i]; if (!s) return; const cm = carIcon(c, 0.22); cm.rotation.y = -Math.PI / 2; cm.position.set(s[0], 0.1, s[1]); m.userData.cars.add(cm); });
    }
  }
  if (!shopObj) {
    shopObj = new THREE.Group();
    const b = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.4, 2.4), new THREE.MeshStandardMaterial({ color: '#c75b39', flatShading: true })); b.position.y = 0.7; b.castShadow = true; shopObj.add(b);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1, 0.1), new THREE.MeshStandardMaterial({ color: '#2b2f38' })); door.position.set(0, 0.5, 1.22); shopObj.add(door);
    shopObj.position.set(SHOP.x, 0, SHOP.z); scene.add(shopObj);
    addLabel(SHOP.name, 'shop', () => new THREE.Vector3(SHOP.x, 2.5, SHOP.z));
  }
  const tseen = new Set();
  for (const c of S.cars) if (c.place.kind === 'transit') {
    tseen.add(c.id);
    if (!transitObjs.has(c.id)) {
      const g = new THREE.Group(), ym = new THREE.MeshStandardMaterial({ color: '#e0b22a' });
      const bed = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.25, 2.6), ym); bed.position.y = 0.3; g.add(bed);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.7), ym); cab.position.set(0, 0.55, 1.6); g.add(cab);
      const cm = carIcon(c, 0.42); cm.rotation.y = -Math.PI / 2; cm.position.y = 0.43; g.add(cm); g.userData.car = cm;
      scene.add(g); transitObjs.set(c.id, { m: g, c });
    }
    transitObjs.get(c.id).c = c;
  }
  for (const [id, o] of transitObjs) if (!tseen.has(id)) { scene.remove(o.m); disposeCar(o.m.userData.car); transitObjs.delete(id); }
}

export function focus(x, z, dist = 40) {
  const off = camera.position.clone().sub(controls.target).setLength(dist);
  controls.target.set(x, 0, z); camera.position.set(x + off.x, Math.max(off.y, dist * 0.55), z + off.z);
}

const staffObjs = new Map();
export function syncStaff(list) {
  const seen = new Set();
  for (const e of list) {
    seen.add(e.id);
    let o = staffObjs.get(e.id);
    if (!o) {
      o = new THREE.Group();
      const pin = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.3, 4), new THREE.MeshStandardMaterial({ color: '#8FA6D6', emissive: '#22335a' }));
      pin.rotation.x = Math.PI; pin.position.y = 2.4; o.add(pin);
      const bus = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 2.4), new THREE.MeshStandardMaterial({ color: '#1e5fae', flatShading: true })); bus.position.y = 0.5; o.add(bus); o.userData.bus = bus;
      scene.add(o); staffObjs.set(e.id, o);
    }
    o.position.set(e.x, 0, e.z); if (e.dir !== undefined) o.rotation.y = e.dir;
    o.userData.bus.visible = !!e.moving;
  }
  for (const [id, o] of staffObjs) if (!seen.has(id)) { scene.remove(o); staffObjs.delete(id); }
}

function skyFor(h) {
  const dayK = Math.max(0, Math.min(1, Math.sin((h - 6) / 12 * Math.PI) + 0.25));
  const sky = new THREE.Color('#0e1530').lerp(new THREE.Color('#9ec3e6'), dayK);
  if (h > 6 && h < 8 || h > 17 && h < 19.5) sky.lerp(new THREE.Color('#e7a172'), 0.35 * (1 - Math.abs(dayK - 0.5) * 2));
  return { dayK, sky };
}

// Per-frame: time of day, player, traffic, labels.
let lastT = performance.now();
export function frame(S, playerAt, PROPERTIES) {
  const now = performance.now(), dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
  const d = new Date(S.t), h = d.getHours() + d.getMinutes() / 60;
  const { dayK, sky } = skyFor(h);
  const a = (h - 6) / 12 * Math.PI;
  if (mode === 'local' && L.sc) {
    L.scene.background.copy(sky); L.scene.fog.color.copy(sky);
    L.sun.intensity = 0.05 + dayK * 2.4; L.hemi.intensity = 0.3 + dayK * 0.8;
    L.sun.position.set(Math.cos(a) * 30, 8 + Math.sin(Math.max(0.2, a)) * 28, 18);
    lightScene(L.sc, h, now);
    L.controls.update();
    renderer.render(L.scene, L.camera);
    return;
  }
  scene.background.copy(sky); scene.fog.color.copy(sky);
  sun.intensity = 0.15 + dayK * 2.1; hemi.intensity = 0.35 + dayK * 0.8;
  sun.position.set(Math.cos(a) * 120, 30 + Math.sin(Math.max(0.15, a)) * 100, 40);
  const night = 1 - Math.min(1, dayK * 1.6);
  winMat.emissiveIntensity = night * 1.1;
  riverTex.offset.y = (now / 40000) % 1;
  stepTraffic(dt * Math.max(1, S.speed || 0), night);
  const task = S.player.task;
  let pos;
  if (task && task.type === 'trip') { const p = along(task.pts, (S.t - task.start) / (task.end - task.start)); pos = p; playerObj.rotation.y = p.dir; }
  else pos = playerAt;
  playerObj.position.set(pos.x, 0, pos.z);
  const pin = playerObj.userData.pin; pin.position.y = 3.2 + Math.sin(now / 300) * 0.3;
  const drv = task && task.type === 'trip' && task.drivingId ? S.cars.find(c => c.id === task.drivingId) : null;
  const want = drv ? drv.id + drv.color : task && task.type === 'trip' ? 'bkv' : '';
  if (playerObj.userData.key !== want) {
    if (playerObj.userData.veh) { playerObj.remove(playerObj.userData.veh); if (playerObj.userData.veh.userData.dims) disposeCar(playerObj.userData.veh); }
    playerObj.userData.veh = null; playerObj.userData.key = want;
    if (drv) { const v = carIcon(drv, 0.5); v.rotation.y = -Math.PI / 2; playerObj.userData.veh = v; playerObj.add(v); }
    else if (want === 'bkv') { const bus = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 2.8), new THREE.MeshStandardMaterial({ color: '#1e5fae', flatShading: true })); bus.position.y = 0.55; bus.castShadow = true; playerObj.userData.veh = bus; playerObj.add(bus); }
  }
  for (const [, o] of transitObjs) {
    const pl = o.c.place, total = pl.until - (pl.started || (pl.started = S.t)), to = PROPERTIES[pl.to];
    const k = Math.min(1, (S.t - pl.started) / Math.max(1, total));
    const from = pl.from || to;
    o.m.position.set(from.x + (to.x - from.x) * k, 0.05, from.z + (to.z - from.z) * k);
    o.m.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
  }
  controls.update();
  renderer.render(scene, camera);
  const w = renderer.domElement.clientWidth, hh = renderer.domElement.clientHeight;
  const dist = camera.position.distanceTo(controls.target);
  for (const Lb of labels) {
    if (Lb.el.style.display === 'none' && !Lb.el.classList.contains('dist') && !Lb.el.classList.contains('river') && !Lb.el.classList.contains('shop')) continue;
    const v = Lb.getPos().project(camera);
    const vis = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
    const hideDist = Lb.el.classList.contains('dist') && dist < 18;
    Lb.el.style.visibility = vis && !hideDist ? 'visible' : 'hidden';
    if (vis) Lb.el.style.transform = `translate(${(v.x + 1) / 2 * w}px,${(1 - v.y) / 2 * hh}px) translate(-50%,-50%)`;
  }
}
