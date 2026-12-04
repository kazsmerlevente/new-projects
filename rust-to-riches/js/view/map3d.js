// Low-poly Budapest in Three.js: ground, Danube, bridges, buildings, markers, moving player.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { RIVER, RIVER_W, riverX, isBuda, BRIDGES, DISTRICTS, along } from '../sim/world.js';
import { COLORS, MODEL } from '../data/catalog.js';

const SIZE = 300;
let renderer, scene, camera, controls, sun, hemi, raycaster, pointer, onPick;
let markers = new Map(), propMeshes = new Map(), playerObj, shopObj, transitObjs = new Map();
let labelLayer, labels = [], winMat, groundMesh;
const colorHex = name => (COLORS.find(c => c.name === name) || COLORS[0]).hex;

function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

function groundTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 2048;
  const g = c.getContext('2d'), k = 2048 / SIZE, X = x => (x + SIZE / 2) * k, Z = z => (z + SIZE / 2) * k;
  g.fillStyle = '#c9c3b2'; g.fillRect(0, 0, 2048, 2048);
  // Buda: greener, hilly
  g.fillStyle = '#a9b98f'; g.beginPath(); g.moveTo(0, 0);
  for (let z = -150; z <= 150; z += 5) g.lineTo(X(riverX(z)), Z(z));
  g.lineTo(0, 2048); g.closePath(); g.fill();
  // Outer Pest: lighter, suburban
  const grd = g.createRadialGradient(X(5), Z(0), 40 * k, X(5), Z(0), 140 * k);
  grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(176,190,140,.55)');
  g.fillStyle = grd; g.fillRect(X(riverX(0)), 0, 2048, 2048);
  // Parks
  g.fillStyle = '#8fae74';
  [[22, -12, 6, 4], [-46, 8, 9, 7], [-60, -30, 16, 12], [20, 42, 5, 4], [72, 44, 14, 10], [-30, -80, 12, 9]].forEach(([x, z, a, b]) => { g.beginPath(); g.ellipse(X(x), Z(z), a * k, b * k, 0.3, 0, 7); g.fill(); });
  // Roads: boulevards and radial roads
  g.strokeStyle = '#ece6d6'; g.lineCap = 'round';
  const road = (w, pts) => { g.lineWidth = w * k; g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.stroke(); };
  const ring = (r, a0, a1, cx = -6, cz = 2, w = 1.1) => { const p = []; for (let a = a0; a <= a1; a += 0.1) p.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r * 1.15]); road(w, p); };
  ring(7, -1.6, 1.6, -8, 2, 0.9); ring(14, -1.6, 1.6); ring(28, -1.5, 1.5, -6, 4, 1.3);
  for (const a of [-1.2, -0.7, -0.25, 0.2, 0.6, 1.0, 1.35]) road(1.2, [[0, 0], [Math.cos(a) * 140, Math.sin(a) * 140]]);
  for (const a of [2.3, 2.8, 3.3, 3.8]) road(1, [[-16, 0], [-16 + Math.cos(a) * 130, Math.sin(a) * 130]]);
  // minor grid in Pest
  g.strokeStyle = 'rgba(236,230,214,.55)';
  for (let x = -6; x < 70; x += 4) road(0.35, [[x, -60], [x, 60]]);
  for (let z = -60; z < 60; z += 4) road(0.35, [[riverX(z) + 5, z], [70, z]]);
  // Margit-sziget
  g.fillStyle = '#7fa267'; g.beginPath(); g.ellipse(X(riverX(-28)), Z(-28), 1.4 * k, 8 * k, -0.15, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function riverMesh() {
  const left = [], right = [];
  for (let z = -150; z <= 150; z += 2.5) { const x = riverX(z); left.push(new THREE.Vector3(x - RIVER_W, 0.05, z)); right.push(new THREE.Vector3(x + RIVER_W, 0.05, z)); }
  const pos = [], idx = [];
  left.forEach((p, i) => { pos.push(p.x, p.y, p.z, right[i].x, right[i].y, right[i].z); if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#4f7ea8', roughness: 0.35, metalness: 0.1, side: THREE.DoubleSide }));
  m.receiveShadow = true;
  return m;
}

function buildings() {
  const r = rng(42), group = new THREE.Group();
  const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, flatShading: true });
  const N = 2600, inst = new THREE.InstancedMesh(geo, mat, N);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
  const pal = ['#e8dcc6', '#d9c9ad', '#cfc6b8', '#e6e1d6', '#c9b99d', '#d7cfc0', '#bfae94'];
  let n = 0;
  while (n < N) {
    const x = (r() - 0.5) * 260, z = (r() - 0.5) * 270;
    const buda = isBuda(x, z);
    if (Math.abs(x - riverX(z)) < RIVER_W + 1.6) continue;
    const dc = Math.hypot(x - 2, z);
    const dens = buda ? 0.35 * Math.exp(-dc / 60) + 0.05 : Math.exp(-dc / 45) * 0.9 + 0.07;
    if (r() > dens) continue;
    // keep main roads mostly clear: snap to a grid in the inner city
    const inner = !buda && dc < 45;
    const px = inner ? Math.round(x / 4) * 4 + 2 : x, pz = inner ? Math.round(z / 4) * 4 + 2 : z;
    const h = inner ? 1.6 + r() * 2.2 : (buda ? 0.6 + r() * 0.9 : (dc < 70 ? 0.8 + r() * 1.6 + (r() < 0.06 ? 4 : 0) : 0.5 + r() * 0.7));
    const w = inner ? 3 + r() * 0.6 : 0.9 + r() * 1.6, d = inner ? 3 + r() * 0.6 : 0.9 + r() * 1.6;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), inner ? 0 : r() * Math.PI);
    m.compose(p.set(px, 0, pz), q, s.set(w, h, d));
    inst.setMatrixAt(n, m); inst.setColorAt(n, col.set(pal[Math.floor(r() * pal.length)]));
    n++;
  }
  inst.castShadow = true; inst.receiveShadow = true;
  group.add(inst);
  // Buda hills
  const hill = new THREE.MeshStandardMaterial({ color: '#8fa877', flatShading: true, roughness: 1 });
  [[-60, -30, 18, 5], [-48, 4, 12, 4], [-70, 10, 16, 6], [-40, -50, 12, 3.5], [-20, -6, 4, 1.4], [-24, 10, 4, 2.2], [-75, -60, 14, 4], [-35, 45, 10, 2.5]].forEach(([x, z, rad, h]) => {
    const g = new THREE.ConeGeometry(rad, h, 7, 1); const mm = new THREE.Mesh(g, hill); mm.position.set(x, h / 2 - 0.05, z); mm.receiveShadow = true; mm.castShadow = true; group.add(mm);
  });
  // Trees
  const tg = new THREE.ConeGeometry(0.5, 1.4, 5); tg.translate(0, 0.7, 0);
  const trees = new THREE.InstancedMesh(tg, new THREE.MeshStandardMaterial({ color: '#4f7a45', flatShading: true }), 900);
  for (let i = 0; i < 900; i++) {
    let x, z; do { x = (r() - 0.5) * 260; z = (r() - 0.5) * 270; } while (Math.abs(x - riverX(z)) < RIVER_W + 1 || (!isBuda(x, z) && r() < 0.7));
    const sc = 0.7 + r() * 0.9; q.identity(); m.compose(p.set(x, 0, z), q, s.set(sc, sc, sc)); trees.setMatrixAt(i, m);
  }
  trees.castShadow = true; group.add(trees);
  return group;
}

function bridgeMeshes() {
  const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: '#7d8590', roughness: 0.6 });
  for (const b of BRIDGES) {
    const x = riverX(b.z), len = RIVER_W * 2 + 3;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(len, 0.35, 1.1), mat); deck.position.set(x, 0.35, b.z); deck.castShadow = true; g.add(deck);
    if (['Lánchíd', 'Margit híd', 'Erzsébet híd', 'Szabadság híd'].includes(b.name)) {
      for (const dx of [-RIVER_W * 0.5, RIVER_W * 0.5]) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.2, 1.3), mat); t.position.set(x + dx, 1.3, b.z); t.castShadow = true; g.add(t); }
    }
  }
  // Parliament, a small landmark on the Pest bank
  const parl = new THREE.Group(), pm = new THREE.MeshStandardMaterial({ color: '#e9e0cc', flatShading: true });
  const body = new THREE.Mesh(new THREE.BoxGeometry(2, 1.4, 7), pm); body.position.y = 0.7; parl.add(body);
  const dome = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.4, 8), new THREE.MeshStandardMaterial({ color: '#9c4b3a', flatShading: true })); dome.position.y = 2.6; parl.add(dome);
  parl.position.set(riverX(-12) + RIVER_W + 2, 0, -12); parl.traverse(o => { o.castShadow = true; }); g.add(parl);
  return g;
}

// A low-poly car. body: hatch | sedan | wagon | suv
export function carMesh(colorName, body = 'hatch', scale = 1) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: colorHex(colorName), roughness: 0.4, metalness: 0.3, flatShading: true });
  const glass = new THREE.MeshStandardMaterial({ color: '#1c2433', roughness: 0.2, metalness: 0.5 });
  const tire = new THREE.MeshStandardMaterial({ color: '#15171b', roughness: 0.9 });
  const L = body === 'hatch' ? 3.9 : 4.6, H = body === 'suv' ? 0.85 : 0.65, W = 1.8;
  const base = new THREE.Mesh(new THREE.BoxGeometry(W, H, L), paint); base.position.y = 0.35 + H / 2; g.add(base);
  const cabL = body === 'sedan' ? L * 0.48 : body === 'hatch' ? L * 0.55 : L * 0.62;
  const cabZ = body === 'sedan' ? -0.1 : body === 'hatch' ? -0.35 : -0.45;
  const cab = new THREE.Mesh(new THREE.BoxGeometry(W * 0.9, 0.55, cabL), glass); cab.position.set(0, 0.35 + H + 0.27, cabZ); g.add(cab);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.08, cabL * 0.92), paint); roof.position.set(0, 0.35 + H + 0.58, cabZ); g.add(roof);
  const wg = new THREE.CylinderGeometry(0.36, 0.36, 0.3, 10); wg.rotateZ(Math.PI / 2);
  for (const [x, z] of [[-W / 2, L * 0.32], [W / 2, L * 0.32], [-W / 2, -L * 0.32], [W / 2, -L * 0.32]]) { const w = new THREE.Mesh(wg, tire); w.position.set(x, 0.36, z); g.add(w); }
  g.scale.setScalar(scale * 0.42);
  g.traverse(o => { o.castShadow = true; });
  return g;
}

function propMesh(def, owned, st = {}) {
  const g = new THREE.Group();
  const lotMat = new THREE.MeshStandardMaterial({ color: '#5a5f6a', roughness: 1 });
  const w = def.kind === 'telephely' ? 7 : def.kind === 'garázs' ? 3.2 : 2.6, d = def.kind === 'telephely' ? 5 : 2.4;
  const lot = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), lotMat); lot.position.y = 0.06; lot.receiveShadow = true; g.add(lot);
  if (def.kind !== 'utca') {
    const bm = new THREE.MeshStandardMaterial({ color: def.kind === 'telephely' ? '#e9e3d6' : '#b9b2a6', flatShading: true });
    const b = new THREE.Mesh(new THREE.BoxGeometry(def.kind === 'telephely' ? 2.6 : w * 0.9, def.kind === 'telephely' ? 1.6 : 0.9, 1.4), bm);
    b.position.set(def.kind === 'telephely' ? -w / 2 + 1.4 : 0, def.kind === 'telephely' ? 0.8 : 0.45, -d / 2 + 0.7); b.castShadow = true; g.add(b);
  }
  const ring = new THREE.Mesh(new THREE.RingGeometry(Math.max(w, d) * 0.62, Math.max(w, d) * 0.62 + 0.35, 40), new THREE.MeshBasicMaterial({ color: owned ? '#E9B54A' : '#718DC1', transparent: true, opacity: 0.9 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.12; g.add(ring);
  if (st.office && def.kind === 'telephely' && !def.office) {
    const oc = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 0.9), new THREE.MeshStandardMaterial({ color: '#d7dde8', flatShading: true }));
    oc.position.set(w / 2 - 1.1, 0.45, -d / 2 + 0.6); oc.castShadow = true; g.add(oc);
  }
  if (st.dealer === 'open') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3, 6), new THREE.MeshStandardMaterial({ color: '#2b2f38' })); pole.position.set(w / 2 - 0.3, 1.5, d / 2 - 0.3); g.add(pole);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.8, 0.12), new THREE.MeshStandardMaterial({ color: '#E9B54A', emissive: '#7a5410', emissiveIntensity: 0.6 })); sign.position.set(w / 2 - 0.3, 3.1, d / 2 - 0.3); sign.castShadow = true; g.add(sign);
  }
  g.userData.slots = [];
  const n = def.slots;
  for (let i = 0; i < n; i++) {
    const cols = def.kind === 'telephely' ? Math.min(n, 4) : n;
    const cx = def.kind === 'telephely' ? -w / 2 + 3.2 + (i % cols) * 1.1 : -w / 2 + 0.7 + i * 1.1;
    const cz = def.kind === 'telephely' ? -d / 2 + 1.2 + Math.floor(i / cols) * 2.1 : 0.3;
    g.userData.slots.push([cx, cz]);
  }
  return g;
}

function addLabel(text, cls, getPos) {
  const el = document.createElement('div'); el.className = 'lbl ' + cls; el.textContent = text; labelLayer.appendChild(el);
  const L = { el, getPos }; labels.push(L); return L;
}

export function initMap(container, layer, pick) {
  onPick = pick; labelLayer = layer;
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);
  scene = new THREE.Scene();
  scene.background = new THREE.Color('#9ec3e6');
  scene.fog = new THREE.Fog('#9ec3e6', 160, 330);
  camera = new THREE.PerspectiveCamera(40, 1, 0.5, 900);
  camera.position.set(30, 70, 85);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(8, 0, 0);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.minDistance = 8; controls.maxDistance = 220; controls.maxPolarAngle = 1.25;
  controls.screenSpacePanning = false;
  controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
  hemi = new THREE.HemisphereLight('#ffffff', '#6b6a55', 1.1); scene.add(hemi);
  sun = new THREE.DirectionalLight('#fff3dc', 2.2); sun.position.set(60, 110, 40); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -150, right: 150, top: 150, bottom: -150, near: 10, far: 400 });
  scene.add(sun);
  groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), new THREE.MeshStandardMaterial({ map: groundTexture(), roughness: 1 }));
  groundMesh.rotation.x = -Math.PI / 2; groundMesh.receiveShadow = true; scene.add(groundMesh);
  scene.add(riverMesh(), buildings(), bridgeMeshes());
  for (const d of DISTRICTS) addLabel(`${d.n} ${d.name}`, 'dist', () => new THREE.Vector3(d.x, 3, d.z));
  addLabel('Duna', 'river', () => new THREE.Vector3(riverX(48), 1, 48));
  playerObj = new THREE.Group();
  const pin = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.8, 4), new THREE.MeshStandardMaterial({ color: '#E9B54A', emissive: '#6a4a10' }));
  pin.rotation.x = Math.PI; pin.position.y = 3.2; playerObj.add(pin); playerObj.userData.pin = pin;
  scene.add(playerObj);
  raycaster = new THREE.Raycaster(); pointer = new THREE.Vector2();
  let down = null;
  renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const r = renderer.domElement.getBoundingClientRect();
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const objs = [...markers.values(), ...propMeshes.values()];
    const hit = raycaster.intersectObjects(objs, true)[0];
    if (hit) { let o = hit.object; while (o && !o.userData.pick) o = o.parent; if (o) onPick(o.userData.pick); }
  });
  const ro = new ResizeObserver(() => { const w = container.clientWidth, h = container.clientHeight; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); });
  ro.observe(container);
}

// Sync markers with the state.
export function syncMap(S, PROPERTIES, SHOP, selected) {
  // listings
  const seen = new Set();
  for (const l of S.listings) {
    seen.add(l.id);
    let m = markers.get(l.id);
    if (!m) {
      m = new THREE.Group();
      const c = carMesh(l.car.color, MODEL[l.car.model].body, 1.6); m.add(c);
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.15, 16), new THREE.MeshStandardMaterial({ color: '#ffffff' })); ped.position.y = 0.08; m.add(ped);
      m.position.set(l.x, 0, l.z); m.rotation.y = (l.x * 7 + l.z * 3) % 6.28;
      m.userData.pick = { listing: l.id }; m.userData.ped = ped;
      scene.add(m); markers.set(l.id, m);
    }
    m.userData.ped.material.color.set(l.id === selected ? '#E9B54A' : l.urgent ? '#e6795c' : '#ffffff');
    m.scale.setScalar(l.id === selected ? 1.35 : 1);
  }
  for (const [id, m] of markers) if (!seen.has(id)) { scene.remove(m); markers.delete(id); }
  // properties: owned + available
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
    // parked cars
    const parked = S.cars.filter(c => c.place.kind === 'prop' && c.place.id === id);
    const key = parked.map(c => c.id + c.color).join();
    if (m.userData.key !== key) {
      m.userData.key = key; m.userData.cars.clear();
      parked.forEach((c, i) => { const s = m.userData.slots[i]; if (!s) return; const cm = carMesh(c.color, MODEL[c.model].body, 1.5); cm.position.set(s[0], 0.1, s[1]); m.userData.cars.add(cm); });
    }
  }
  if (!shopObj) {
    shopObj = new THREE.Group();
    const b = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.4, 2.4), new THREE.MeshStandardMaterial({ color: '#c75b39', flatShading: true })); b.position.y = 0.7; b.castShadow = true; shopObj.add(b);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1, 0.1), new THREE.MeshStandardMaterial({ color: '#2b2f38' })); door.position.set(0, 0.5, 1.22); shopObj.add(door);
    shopObj.position.set(SHOP.x, 0, SHOP.z); scene.add(shopObj);
    addLabel(SHOP.name, 'shop', () => new THREE.Vector3(SHOP.x, 2.5, SHOP.z));
  }
  // cars on a trailer
  const tseen = new Set();
  for (const c of S.cars) if (c.place.kind === 'transit') {
    tseen.add(c.id);
    if (!transitObjs.has(c.id)) { const cm = carMesh(c.color, MODEL[c.model].body, 1.5); scene.add(cm); transitObjs.set(c.id, { m: cm, c }); }
    transitObjs.get(c.id).c = c;
  }
  for (const [id, o] of transitObjs) if (!tseen.has(id)) { scene.remove(o.m); transitObjs.delete(id); }
}

export function focus(x, z, dist = 40) {
  const off = camera.position.clone().sub(controls.target).setLength(dist);
  controls.target.set(x, 0, z); camera.position.set(x + off.x, Math.max(off.y, dist * 0.55), z + off.z);
}

// Employees: small blue pins that walk or ride between the office and sellers.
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

// Per-frame: time of day, player position, labels.
export function frame(S, playerAt, PROPERTIES, carMeshFor) {
  const d = new Date(S.t), h = d.getHours() + d.getMinutes() / 60;
  const dayK = Math.max(0, Math.min(1, (Math.sin((h - 6) / 12 * Math.PI) + 0.25) / 1.0));
  const sky = new THREE.Color('#0e1530').lerp(new THREE.Color('#9ec3e6'), dayK);
  if (h > 6 && h < 8 || h > 17 && h < 19.5) sky.lerp(new THREE.Color('#e7a172'), 0.35 * (1 - Math.abs(dayK - 0.5) * 2));
  scene.background.copy(sky); scene.fog.color.copy(sky);
  sun.intensity = 0.15 + dayK * 2.1; hemi.intensity = 0.35 + dayK * 0.8;
  const a = (h - 6) / 12 * Math.PI; sun.position.set(Math.cos(a) * 120, 30 + Math.sin(Math.max(0.15, a)) * 100, 40);
  // player
  const task = S.player.task;
  let pos;
  if (task && task.type === 'trip') {
    const p = along(task.pts, (S.t - task.start) / (task.end - task.start)); pos = p;
    playerObj.rotation.y = p.dir;
  } else pos = playerAt;
  playerObj.position.set(pos.x, 0, pos.z);
  const pin = playerObj.userData.pin; pin.position.y = 3.2 + Math.sin(performance.now() / 300) * 0.3;
  // vehicle under the pin while driving
  const drv = task && task.type === 'trip' && task.drivingId ? S.cars.find(c => c.id === task.drivingId) : null;
  const want = drv ? drv.id + drv.color : task && task.type === 'trip' ? 'bkv' : '';
  if (playerObj.userData.key !== want) {
    if (playerObj.userData.veh) playerObj.remove(playerObj.userData.veh);
    playerObj.userData.veh = null; playerObj.userData.key = want;
    if (drv) { playerObj.userData.veh = carMesh(drv.color, MODEL[drv.model].body, 1.8); playerObj.add(playerObj.userData.veh); }
    else if (want === 'bkv') { const bus = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 2.8), new THREE.MeshStandardMaterial({ color: '#1e5fae', flatShading: true })); bus.position.y = 0.55; bus.castShadow = true; playerObj.userData.veh = bus; playerObj.add(bus); }
  }
  for (const [, o] of transitObjs) {
    const pl = o.c.place, total = pl.until - (pl.started || (pl.started = S.t)), to = PROPERTIES[pl.to];
    const k = Math.min(1, (S.t - pl.started) / Math.max(1, total));
    const from = pl.from || to;
    o.m.position.set(from.x + (to.x - from.x) * k, 0.3, from.z + (to.z - from.z) * k);
    o.m.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
  }
  controls.update();
  renderer.render(scene, camera);
  // labels
  const w = renderer.domElement.clientWidth, hh = renderer.domElement.clientHeight;
  const dist = camera.position.distanceTo(controls.target);
  for (const L of labels) {
    if (L.el.style.display === 'none' && !L.el.classList.contains('dist') && !L.el.classList.contains('river') && !L.el.classList.contains('shop')) continue;
    const v = L.getPos().project(camera);
    const vis = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
    const hideDist = L.el.classList.contains('dist') && dist < 18;
    L.el.style.visibility = vis && !hideDist ? 'visible' : 'hidden';
    if (vis) L.el.style.transform = `translate(${(v.x + 1) / 2 * w}px,${(1 - v.y) / 2 * hh}px) translate(-50%,-50%)`;
  }
}
