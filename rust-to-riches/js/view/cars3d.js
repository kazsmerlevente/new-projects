// Detailed low-poly cars whose look follows type, age and condition, plus a "photo" renderer.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';
import { MODEL, MAKES, COLORS, FAULT } from '../data/catalog.js';

const hexOf = name => (COLORS.find(c => c.name === name) || COLORS[0]).hex;
function rng(seed) { let s = 0; for (const ch of String(seed)) s = (s * 31 + ch.charCodeAt(0)) | 0; s = Math.abs(s) % 2147483646 + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

// Side profiles (x: rear → front, y: up). Values in metres.
const DIMS = {
  hatch: { L: 4.05, W: 1.76, gc: 0.15, r: 0.31, belt: 0.95, roof: 1.47 },
  sedan: { L: 4.65, W: 1.80, gc: 0.14, r: 0.32, belt: 0.94, roof: 1.44 },
  wagon: { L: 4.70, W: 1.80, gc: 0.15, r: 0.32, belt: 0.96, roof: 1.49 },
  suv:   { L: 4.50, W: 1.85, gc: 0.22, r: 0.37, belt: 1.10, roof: 1.70 },
};

function bodyShape(t, d) {
  const { L, gc, belt } = d, h = L / 2, s = new THREE.Shape();
  const hood = belt - 0.06, nose = gc + 0.62 + (t === 'suv' ? 0.12 : 0);
  s.moveTo(-h + 0.12, gc + 0.04);
  s.lineTo(h - 0.18, gc + 0.04);
  s.quadraticCurveTo(h + 0.02, gc + 0.06, h, gc + 0.3);
  s.lineTo(h - 0.02, nose);
  s.quadraticCurveTo(h - 0.1, hood - 0.02, h - 0.5, hood);
  const ws = t === 'suv' ? h - 1.05 : t === 'hatch' ? h - 1.15 : h - 1.35;
  s.lineTo(ws, belt);
  const back = t === 'sedan' ? -h + 0.05 : -h + 0.02;
  if (t === 'sedan') { s.lineTo(-h + 1.05, belt + 0.02); s.quadraticCurveTo(-h + 0.12, belt + 0.03, back, belt - 0.12); }
  else s.lineTo(-h + 0.08, belt + 0.01);
  s.lineTo(back, gc + 0.32);
  s.quadraticCurveTo(-h - 0.01, gc + 0.05, -h + 0.12, gc + 0.04);
  return { s, ws };
}
function cabinShape(t, d, ws, inset = 0) {
  const { L, belt, roof } = d, h = L / 2, s = new THREE.Shape(), i = inset;
  const rf = t === 'suv' ? ws - 0.6 : ws - 0.88;
  const rr = t === 'sedan' ? -h + 1.6 : t === 'hatch' ? -h + 0.55 : -h + 0.16;
  const rb = t === 'sedan' ? -h + 0.95 : t === 'hatch' ? -h + 0.1 : -h + 0.07;
  s.moveTo(ws - i * 1.6, belt + i * 0.6);
  s.quadraticCurveTo(rf + 0.1, roof - 0.02 - i, rf - 0.05, roof - i);
  s.lineTo(rr + i * 0.6, roof - i * 1.1);
  if (t === 'suv' || t === 'wagon') s.quadraticCurveTo(rb + 0.04, roof - 0.06, rb + i * 1.2, belt + i * 0.6);
  else s.quadraticCurveTo(rr - 0.12, roof - 0.03, rb + i * 1.2, belt + i * 0.6);
  s.lineTo(ws - i * 1.6, belt + i * 0.6);
  return { s, rf, rr };
}

// Paint texture: base colour, rust, scratches, dirt, a mismatched panel.
function paintTexture(car, d, base, rnd, cond) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 200;
  const g = c.getContext('2d'), X = x => (x / d.L + 0.5) * 512, Y = y => 200 - y / 1.8 * 200;
  g.fillStyle = base; g.fillRect(0, 0, 512, 200);
  // subtle panel lines
  g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1.5;
  for (const x of [0.32, -0.25, -0.9]) { g.beginPath(); g.moveTo(X(x * d.L / 2.2), Y(d.gc + 0.1)); g.lineTo(X(x * d.L / 2.2), Y(d.belt)); g.stroke(); }
  const k = cond.karossz / 100;
  if (car.faults.some(f => f.id === 'baleset' && f.known && !f.fixed) || (k < 0.55 && rnd() < 0.4)) {
    const tint = new THREE.Color(base).offsetHSL(0, -0.05, rnd() < 0.5 ? 0.06 : -0.06).getStyle();
    g.fillStyle = tint; g.fillRect(X(-0.25 * d.L / 2.2), Y(d.belt), X(0.32 * d.L / 2.2) - X(-0.25 * d.L / 2.2), Y(d.gc + 0.1) - Y(d.belt));
  }
  // fading: top paler
  if (k < 0.7) { const gr = g.createLinearGradient(0, 0, 0, 200); gr.addColorStop(0, `rgba(235,235,230,${(0.7 - k) * 0.45})`); gr.addColorStop(0.6, 'rgba(235,235,230,0)'); g.fillStyle = gr; g.fillRect(0, 0, 512, 200); }
  // scratches
  g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1;
  for (let i = 0; i < (1 - k) * 22; i++) { const x = rnd() * 512, y = 60 + rnd() * 110; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 10 + rnd() * 30, y + (rnd() - 0.5) * 6); g.stroke(); }
  // rust along sills and arches
  const rusty = car.faults.some(f => f.id === 'rozsda' && !f.fixed);
  const nRust = Math.round((rusty ? 26 : 0) + Math.max(0, 0.6 - k) * 40);
  for (let i = 0; i < nRust; i++) {
    const nearArch = rnd() < 0.5, ax = nearArch ? (rnd() < 0.5 ? d.L / 2 - 0.85 : -d.L / 2 + 0.85) : (rnd() - 0.5) * d.L * 0.8;
    const x = X(ax + (rnd() - 0.5) * 0.7), y = Y(d.gc + 0.08 + rnd() * (nearArch ? 0.55 : 0.18));
    const rad = 3 + rnd() * 12;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(92,40,14,.95)'); gr.addColorStop(0.55, 'rgba(150,70,25,.8)'); gr.addColorStop(1, 'rgba(150,70,25,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
  }
  // dirt
  if (!car.detailed) { const dirt = Math.max(0, 0.75 - k) * 0.7 + 0.08; const gr = g.createLinearGradient(0, 200, 0, 110); gr.addColorStop(0, `rgba(95,80,60,${dirt})`); gr.addColorStop(1, 'rgba(95,80,60,0)'); g.fillStyle = gr; g.fillRect(0, 0, 512, 200); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.repeat.set(1 / d.L, 1 / 1.8); t.offset.set(0.5, 0); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

const shared = {};
function mats() {
  if (shared.glass) return shared;
  shared.glass = new THREE.MeshPhysicalMaterial({ color: '#141a24', roughness: 0.05, metalness: 0.2, clearcoat: 1, transparent: true, opacity: 0.92 });
  shared.tire = new THREE.MeshStandardMaterial({ color: '#17181b', roughness: 0.92 });
  shared.tireWorn = new THREE.MeshStandardMaterial({ color: '#3a3b3e', roughness: 1 });
  shared.alloy = new THREE.MeshStandardMaterial({ color: '#c9ced6', roughness: 0.25, metalness: 0.9 });
  shared.steel = new THREE.MeshStandardMaterial({ color: '#2a2c30', roughness: 0.6, metalness: 0.5 });
  shared.trim = new THREE.MeshStandardMaterial({ color: '#16171a', roughness: 0.7 });
  shared.arch = new THREE.MeshBasicMaterial({ color: '#08090b' });
  shared.head = new THREE.MeshStandardMaterial({ color: '#f4f6ff', emissive: '#fffbe8', emissiveIntensity: 0.25, roughness: 0.1, metalness: 0.3 });
  shared.headOld = new THREE.MeshStandardMaterial({ color: '#d8cc98', emissive: '#6b6235', emissiveIntensity: 0.2, roughness: 0.6 });
  shared.tail = new THREE.MeshStandardMaterial({ color: '#b3121b', emissive: '#5a0509', emissiveIntensity: 0.6, roughness: 0.3 });
  shared.plate = new THREE.MeshStandardMaterial({ color: '#f2f2ee', roughness: 0.5 });
  shared.chrome = new THREE.MeshStandardMaterial({ color: '#dfe3e8', roughness: 0.15, metalness: 1 });
  return shared;
}

function wheel(d, alloy, worn, flat) {
  const m = mats(), g = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(d.r, d.r, 0.23, 22), worn ? m.tireWorn : m.tire);
  tire.rotation.x = Math.PI / 2; g.add(tire);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(d.r * 0.64, d.r * 0.64, 0.235, 18), alloy ? m.alloy : m.steel);
  rim.rotation.x = Math.PI / 2; g.add(rim);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(d.r * 0.16, d.r * 0.16, 0.25, 10), m.trim); hub.rotation.x = Math.PI / 2; g.add(hub);
  if (alloy) for (let i = 0; i < 5; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.05, d.r * 1.05, 0.02), m.trim); sp.rotation.z = i / 5 * Math.PI * 2; sp.position.z = 0.12; g.add(sp); const sp2 = sp.clone(); sp2.position.z = -0.12; g.add(sp2); }
  if (flat) g.scale.y = 0.9;
  return g;
}

// car: a game car object. opts.lod: 'low' for map markers.
export function buildCar(car, opts = {}) {
  const m = mats(), model = MODEL[car.model], make = model.make;
  const t = model.body, d = { ...DIMS[t] };
  if (model.seg.includes('kisautó') && t === 'hatch') { d.L = 3.85; d.roof = 1.49; }
  if (model.seg.includes('felső')) d.L += 0.25;
  const year = opts.nowYear || new Date().getFullYear(), age = year - car.year;
  const rnd = rng(car.id + car.model);
  const cond = car.comps, k = cond.karossz / 100;
  const base = hexOf(car.color);
  const low = opts.lod === 'low';
  const g = new THREE.Group();
  // paint
  const paint = new THREE.MeshPhysicalMaterial({
    map: low ? null : paintTexture(car, d, base, rnd, cond), color: low ? base : '#ffffff',
    roughness: 0.18 + (1 - k) * 0.55, metalness: ['ezüst', 'szürke', 'kék', 'bordó', 'sötétzöld'].includes(car.color) ? 0.55 : 0.25,
    clearcoat: Math.max(0, k * 1.1 - 0.1), clearcoatRoughness: 0.08 + (1 - k) * 0.4,
  });
  const { s, ws } = bodyShape(t, d);
  const bevel = { depth: d.W - 0.12, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: low ? 1 : 3, curveSegments: low ? 4 : 10 };
  const bg = new THREE.ExtrudeGeometry(s, bevel); bg.translate(0, 0, -(d.W - 0.12) / 2);
  // dents on bad bodies: a deterministic field so faces stay joined
  if (!low && k < 0.75) {
    const dents = Array.from({ length: Math.round((0.75 - k) * 10) }, () => ({ x: (rnd() - 0.5) * d.L * 0.8, y: d.gc + 0.2 + rnd() * 0.55, side: rnd() < 0.5 ? -1 : 1, a: 0.015 + rnd() * 0.035 }));
    const p = bg.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (Math.abs(z) < d.W / 2 - 0.15) continue;
      let dz = 0; for (const dn of dents) if (Math.sign(z) === dn.side) dz += dn.a * Math.exp(-((x - dn.x) ** 2 + (y - dn.y) ** 2) / 0.05);
      p.setZ(i, z - Math.sign(z) * dz);
    }
    bg.computeVertexNormals();
  }
  const plain = low ? paint : paint.clone(); if (!low) { plain.map = null; plain.color.set(base).lerp(new THREE.Color('#d8d6cc'), Math.max(0, 0.7 - k) * 0.35); }
  const body = new THREE.Mesh(bg, low ? paint : [paint, plain]); g.add(body);
  // cabin: painted frame + glass
  const cab = cabinShape(t, d, ws);
  const cg = new THREE.ExtrudeGeometry(cab.s, { depth: d.W - 0.36, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: low ? 1 : 2, curveSegments: low ? 3 : 8 });
  cg.translate(0, 0, -(d.W - 0.36) / 2);
  g.add(new THREE.Mesh(cg, low ? paint : m.glass));
  if (!low) {
    // roof panel and pillars in paint
    const roofW = d.W - 0.34, rl = cab.rf - cab.rr - 0.08;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(rl, 0.05, roofW), plain); roof.position.set((cab.rf + cab.rr) / 2, d.roof + 0.02, 0); g.add(roof);
    const bp = new THREE.Mesh(new THREE.BoxGeometry(0.09, d.roof - d.belt, d.W - 0.3), m.trim); bp.position.set((cab.rf + cab.rr) / 2 + 0.05, (d.roof + d.belt) / 2, 0); g.add(bp);
    if (t !== 'hatch') { const cp = bp.clone(); cp.position.x = cab.rr + 0.35; g.add(cp); }
    // trim, bumpers, lights, plates, mirrors
    const h = d.L / 2;
    const sill = new THREE.Mesh(new THREE.BoxGeometry(d.L * 0.62, 0.08, d.W + 0.02), m.trim); sill.position.set(0, d.gc + 0.08, 0); g.add(sill);
    const fb = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, d.W - 0.06), age > 18 ? m.trim : plain); fb.position.set(h + 0.04, d.gc + 0.2, 0); g.add(fb);
    const rb = fb.clone(); rb.position.x = -h - 0.04; g.add(rb);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, d.W - 0.3), m.trim); lip.position.set(h + 0.06, d.gc + 0.1, 0); g.add(lip);
    const hl = age > 14 && k < 0.75 ? m.headOld : m.head;
    const nose = d.gc + 0.55 + (t === 'suv' ? 0.12 : 0);
    for (const z of [-1, 1]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.34), hl); l.position.set(h + 0.02, nose - 0.06, z * (d.W / 2 - 0.3)); l.rotation.z = -0.35; g.add(l);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.32), m.tail); tl.position.set(-h - 0.03 + (t === 'sedan' ? 0.03 : 0), d.belt - 0.14, z * (d.W / 2 - 0.25)); g.add(tl);
      const mi = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.14), plain); mi.position.set(ws - 0.08, d.belt + 0.08, z * (d.W / 2 + 0.03)); g.add(mi);
    }
    // grille by make
    const gz = d.gc + 0.38 + (t === 'suv' ? 0.1 : 0);
    if (make === 'bavarra') for (const z of [-0.13, 0.13]) { const k2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.2), m.chrome); k2.position.set(h + 0.06, gz + 0.06, z); g.add(k2); }
    else if (make === 'audex') { const gr = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.62), m.trim); gr.position.set(h + 0.05, gz, 0); g.add(gr); }
    else if (make === 'mercedor') { const gr = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.7), m.trim); gr.position.set(h + 0.05, gz + 0.04, 0); g.add(gr); const bar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.03, 0.66), m.chrome); bar.position.set(h + 0.07, gz + 0.04, 0); g.add(bar); }
    else if (!model.ev) { const gr = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.7), m.trim); gr.position.set(h + 0.05, gz + 0.06, 0); g.add(gr); }
    const pl = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.11, 0.52), m.plate); pl.position.set(h + 0.11, d.gc + 0.22, 0); g.add(pl);
    const pr = pl.clone(); pr.position.x = -h - 0.1; pr.position.y = d.gc + 0.42; g.add(pr);
    if (t === 'suv' || t === 'wagon') for (const z of [-1, 1]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(cab.rf - cab.rr - 0.3, 0.04, 0.04), m.trim); rail.position.set((cab.rf + cab.rr) / 2, d.roof + 0.07, z * (d.W / 2 - 0.25)); g.add(rail); }
  }
  // wheels and arches
  const alloy = !(age > 15 || (model.seg.includes('kisautó') && rnd() < 0.5));
  const worn = cond.gumi < 45, flat = cond.gumi < 20;
  const wx = [d.L / 2 - 0.82, -d.L / 2 + 0.78];
  for (const x of wx) for (const z of [-1, 1]) {
    if (!low) { const a = new THREE.Mesh(new THREE.CircleGeometry(d.r + 0.07, 20, 0, Math.PI), m.arch); a.position.set(x, d.r + 0.02, z * (d.W / 2 + 0.005)); if (z < 0) a.rotation.y = Math.PI; g.add(a); }
    const w = wheel(d, alloy, worn, flat && x === wx[1] && z === 1); w.position.set(x, d.r * (flat && x === wx[1] && z === 1 ? 0.92 : 1), z * (d.W / 2 - 0.1)); g.add(w);
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = !low; } });
  g.userData.dims = d;
  return g;
}

// ---------- Photo studio ----------
let studio = null;
function initStudio() {
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: false });
  r.setSize(480, 300); r.setPixelRatio(1); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
  const sc = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(r); sc.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  const bg = document.createElement('canvas'); bg.width = 2; bg.height = 256; const gx = bg.getContext('2d'); const gr = gx.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#d9dde6'); gr.addColorStop(1, '#8a91a3'); gx.fillStyle = gr; gx.fillRect(0, 0, 2, 256);
  sc.background = new THREE.CanvasTexture(bg); sc.background.colorSpace = THREE.SRGBColorSpace;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 48), new THREE.MeshStandardMaterial({ color: '#9aa0ad', roughness: 0.55 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);
  const key = new THREE.DirectionalLight('#ffffff', 2.2); key.position.set(4, 7, 5); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 }); key.shadow.radius = 4; sc.add(key);
  sc.add(new THREE.HemisphereLight('#ffffff', '#55596a', 0.6));
  const cam = new THREE.PerspectiveCamera(30, 480 / 300, 0.1, 50); cam.position.set(5.0, 2.0, 5.2); cam.lookAt(0, 0.62, 0);
  studio = { r, sc, cam };
}
const cache = new Map(), queue = [];
export const photoKey = c => `${c.id}|${c.comps.karossz}|${c.comps.gumi}|${c.detailed ? 1 : 0}|${c.faults.filter(f => f.known && !f.fixed).map(f => f.id).join()}`;
export function photo(car) {
  const key = photoKey(car);
  if (cache.has(key)) return cache.get(key);
  // newest requests first: they are the ones on screen now
  const i = queue.findIndex(q => q.key === key);
  if (i >= 0) queue.splice(i, 1);
  queue.unshift({ key, car });
  if (queue.length > 80) queue.length = 80;
  return null;
}
// Render a few queued photos per call; returns keys that became ready.
export function pumpPhotos(budgetMs = 10) {
  const done = [], t0 = performance.now();
  while (queue.length && (!done.length || performance.now() - t0 < budgetMs)) {
    const { key, car } = queue.shift();
    if (!studio) initStudio();
    const m = buildCar(car); m.rotation.y = -0.35;
    studio.sc.add(m);
    studio.r.render(studio.sc, studio.cam);
    cache.set(key, studio.r.domElement.toDataURL('image/jpeg', 0.86));
    studio.sc.remove(m); disposeCar(m);
    done.push(key);
  }
  return done;
}

export function disposeCar(m) {
  m.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    for (const mt of [].concat(o.material || [])) if (!Object.values(shared).includes(mt)) { if (mt.map) mt.map.dispose(); mt.dispose(); }
  });
}
