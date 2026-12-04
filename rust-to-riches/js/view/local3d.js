// Local scenes: the rented room with street parking, a garage, a lot with an office, a seller's street, the workshop.
// Each scene has a computer (pick {pc:true}) and the player's cars on their slots (pick {car:id}).
import * as THREE from 'three';
import { buildCar, disposeCar } from './cars3d.js';

const tex = {};
function canvasTex(key, w, h, draw, rep = [1, 1]) {
  const k = key + rep.join('x');
  if (tex[k]) return tex[k];
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); t.anisotropy = 4;
  return (tex[k] = t);
}
const noise = (g, w, h, n, col, a = 0.08, s = 2) => { for (let i = 0; i < n; i++) { g.fillStyle = col.replace('A', (Math.random() * a).toFixed(3)); g.fillRect(Math.random() * w, Math.random() * h, s, s); } };
const T = {
  wood: rep => canvasTex('wood', 256, 256, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = `hsl(${28 + Math.random() * 6},${38 + Math.random() * 10}%,${36 + Math.random() * 10}%)`; g.fillRect(0, i * 32, w, 32); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, i * 32, w, 1.5); g.fillRect((i * 97) % w, i * 32, 1.5, 32); } noise(g, w, h, 3000, 'rgba(40,20,5,A)', 0.15, 1.5); }, rep),
  concrete: rep => canvasTex('conc', 256, 256, (g, w, h) => { g.fillStyle = '#8f8d88'; g.fillRect(0, 0, w, h); noise(g, w, h, 6000, 'rgba(0,0,0,A)', 0.12, 2); noise(g, w, h, 3000, 'rgba(255,255,255,A)', 0.1, 2); for (let i = 0; i < 4; i++) { const x = Math.random() * w, y = Math.random() * h, r = 10 + Math.random() * 30, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(30,25,20,.35)'); gr.addColorStop(1, 'rgba(30,25,20,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); } }, rep),
  asphalt: rep => canvasTex('asph', 256, 256, (g, w, h) => { g.fillStyle = '#45474c'; g.fillRect(0, 0, w, h); noise(g, w, h, 9000, 'rgba(255,255,255,A)', 0.12, 1.5); noise(g, w, h, 5000, 'rgba(0,0,0,A)', 0.2, 2); }, rep),
  paving: rep => canvasTex('pave', 128, 128, (g, w, h) => { g.fillStyle = '#a9a49a'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(60,55,50,.45)'; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(0, i * 32); g.lineTo(w, i * 32); g.stroke(); g.beginPath(); g.moveTo(i * 32 + (i % 2) * 16, 0); g.lineTo(i * 32 + (i % 2) * 16, h); g.stroke(); } noise(g, w, h, 1500, 'rgba(0,0,0,A)', 0.1, 1.5); }, rep),
  grass: rep => canvasTex('grass', 128, 128, (g, w, h) => { g.fillStyle = '#5f8247'; g.fillRect(0, 0, w, h); noise(g, w, h, 4000, 'rgba(20,50,10,A)', 0.3, 2); noise(g, w, h, 2000, 'rgba(160,190,90,A)', 0.25, 1.5); }, rep),
  wall: (rep, col = '#e7dcc8') => canvasTex('wall' + col, 128, 128, (g, w, h) => { g.fillStyle = col; g.fillRect(0, 0, w, h); noise(g, w, h, 2500, 'rgba(0,0,0,A)', 0.05, 2); }, rep),
  tiles: rep => canvasTex('tiles', 128, 128, (g, w, h) => { g.fillStyle = '#cfd3d6'; g.fillRect(0, 0, w, h); g.strokeStyle = '#9aa0a6'; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(0, i * 32); g.lineTo(w, i * 32); g.moveTo(i * 32, 0); g.lineTo(i * 32, h); g.stroke(); } }, rep),
  facade: (rep, col) => canvasTex('fac' + col, 256, 256, (g, w, h) => { g.fillStyle = col; g.fillRect(0, 0, w, h); noise(g, w, h, 3000, 'rgba(0,0,0,A)', 0.06, 2); for (let y = 0; y < 2; y++) for (let x = 0; x < 3; x++) { const X = 24 + x * 80, Y = 30 + y * 128; g.fillStyle = 'rgba(0,0,0,.15)'; g.fillRect(X - 6, Y - 6, 52, 88); g.fillStyle = '#2b3440'; g.fillRect(X, Y, 40, 76); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(X + 2, Y + 2, 16, 72); g.fillStyle = col; g.fillRect(X + 19, Y, 2, 76); g.fillRect(X, Y + 30, 40, 2); } }, rep),
};

const M = {};
const mat = (k, o) => M[k] || (M[k] = new THREE.MeshStandardMaterial(o));
const std = {
  dark: () => mat('dark', { color: '#26282d', roughness: 0.7 }),
  metal: () => mat('metal', { color: '#9aa1aa', roughness: 0.4, metalness: 0.7 }),
  red: () => mat('red', { color: '#b0332b', roughness: 0.5, metalness: 0.2 }),
  blue: () => mat('blue', { color: '#3b5f9a', roughness: 0.6 }),
  white: () => mat('white', { color: '#f1efe9', roughness: 0.6 }),
  wood: () => mat('woodf', { color: '#8a5a35', roughness: 0.7 }),
  light: () => mat('light', { color: '#ffffff', emissive: '#fff6dc', emissiveIntensity: 1.2 }),
  screen: () => mat('screen', { color: '#0e1a2e', emissive: '#4a78c2', emissiveIntensity: 1.1, roughness: 0.2 }),
  skin: () => mat('skin', { color: '#e0b394', roughness: 0.8 }),
  leaf: () => mat('leaf', { color: '#4c7a3c', roughness: 0.9, flatShading: true }),
  bark: () => mat('bark', { color: '#5a4030', roughness: 1 }),
  glass: () => mat('glassw', { color: '#a9c4d8', roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.35 }),
};
function box(w, h, d, m, x = 0, y = 0, z = 0, parent) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y + h / 2, z); o.castShadow = o.receiveShadow = true; if (parent) parent.add(o); return o; }
function plane(w, d, m, y = 0, parent) { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); o.rotation.x = -Math.PI / 2; o.position.y = y; o.receiveShadow = true; if (parent) parent.add(o); return o; }
function texMat(t, o = {}) { return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, ...o }); }

// ---------- props ----------
function computer(parent, x, y, z, rot = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rot;
  box(0.55, 0.34, 0.03, std.dark(), 0, 0.12, 0, g);
  const scr = box(0.5, 0.29, 0.005, std.screen(), 0, 0.145, 0.018, g); g.userData.screen = scr;
  box(0.05, 0.12, 0.05, std.dark(), 0, 0, -0.02, g); box(0.2, 0.01, 0.14, std.dark(), 0, 0, -0.02, g);
  box(0.42, 0.015, 0.14, std.dark(), 0, 0, 0.25, g); box(0.06, 0.02, 0.09, std.dark(), 0.3, 0, 0.26, g);
  box(0.18, 0.4, 0.42, std.dark(), 0.5, -0.0, -0.05, g);
  g.userData.pick = { pc: true };
  // glow and a hint ring
  const glow = new THREE.PointLight('#7aa2e8', 0.6, 2.2, 2); glow.position.set(0, 0.25, 0.35); g.add(glow);
  parent.add(g); return g;
}
function desk(parent, x, z, rot = 0, w = 1.4) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot;
  box(w, 0.04, 0.7, std.wood(), 0, 0.72, 0, g);
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(0.05, 0.72, 0.05, std.dark(), dx * (w / 2 - 0.05), 0, dz * 0.3, g);
  // chair
  const ch = new THREE.Group(); ch.position.set(0, 0, 0.65); g.add(ch);
  box(0.48, 0.07, 0.46, std.dark(), 0, 0.45, 0, ch); box(0.46, 0.55, 0.06, std.dark(), 0, 0.52, 0.22, ch); box(0.05, 0.45, 0.05, std.metal(), 0, 0, 0, ch); box(0.55, 0.03, 0.55, std.metal(), 0, 0, 0, ch);
  const pc = computer(g, 0, 0.76, -0.12);
  box(0.12, 0.1, 0.08, mat('mug', { color: '#c7462c' }), -w / 2 + 0.2, 0.76, 0.1, g);
  box(0.3, 0.03, 0.22, std.white(), w / 2 - 0.25, 0.76, 0.05, g);
  parent.add(g); return { g, pc };
}
function person(color = '#718DC1', pants = '#2a2f3a') {
  const g = new THREE.Group(), cm = new THREE.MeshStandardMaterial({ color, roughness: 0.8 }), pm = new THREE.MeshStandardMaterial({ color: pants, roughness: 0.9 });
  for (const s of [-1, 1]) { const l = box(0.14, 0.82, 0.16, pm, s * 0.1, 0, 0, g); l.userData.leg = s; }
  box(0.44, 0.6, 0.24, cm, 0, 0.82, 0, g);
  for (const s of [-1, 1]) box(0.1, 0.56, 0.12, cm, s * 0.28, 0.86, 0, g);
  box(0.08, 0.08, 0.08, std.skin(), 0, 1.42, 0, g);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), std.skin()); head.position.y = 1.62; head.castShadow = true; g.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 8, 0, Math.PI * 2, 0, 1.3), mat('hair', { color: '#3a2a1e' })); hair.position.y = 1.64; g.add(hair);
  return g;
}
function tree(parent, x, z, s = 1) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s);
  const t = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 2.4, 7), std.bark()); t.position.y = 1.2; t.castShadow = true; g.add(t);
  for (const [dx, dy, dz, r] of [[0, 3.1, 0, 1.2], [0.5, 2.7, 0.3, 0.8], [-0.5, 2.8, -0.2, 0.85], [0.1, 3.7, -0.2, 0.7]]) { const c = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), std.leaf()); c.position.set(dx, dy, dz); c.castShadow = true; g.add(c); }
  parent.add(g); return g;
}
function lamp(parent, x, z, h = 5, lights) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, h, 8), std.dark()); p.position.y = h / 2; p.castShadow = true; g.add(p);
  box(0.6, 0.08, 0.2, std.dark(), 0.25, h, 0, g); const bulb = box(0.4, 0.03, 0.15, std.light(), 0.3, h - 0.03, 0, g);
  const l = new THREE.PointLight('#ffd9a0', 0, h * 4, 1.2); l.position.set(0.3, h - 0.3, 0); g.add(l); lights.push({ l, max: h * 4, bulb });
  parent.add(g); return g;
}
function textSign(text, sub, w = 4, h = 1, bg = '#0c1230', fg = '#E9B54A') {
  const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w);
  const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
  const grd = g.createLinearGradient(0, 0, c.width, 0); grd.addColorStop(0, '#B4471C'); grd.addColorStop(1, '#E9B54A');
  g.fillStyle = grd; g.fillRect(0, c.height - 14, c.width, 14);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  let fs = c.height * (sub ? 0.42 : 0.55); g.font = `bold ${fs}px Anton, Impact, sans-serif`;
  while (g.measureText(text).width > c.width * 0.92) { fs *= 0.92; g.font = `bold ${fs}px Anton, Impact, sans-serif`; }
  g.fillText(text.toUpperCase(), c.width / 2, c.height * (sub ? 0.4 : 0.48));
  if (sub) { g.fillStyle = '#ffffff'; g.font = `600 ${c.height * 0.17}px Barlow, Arial, sans-serif`; g.fillText(sub, c.width / 2, c.height * 0.74); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.35, roughness: 0.5 });
}
function shelfWithTires(parent, x, z, rot = 0) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot;
  for (const y of [0.05, 0.9, 1.75]) box(2, 0.04, 0.6, std.metal(), 0, y, 0, g);
  for (const dx of [-1, 1]) for (const dz of [-1, 1]) box(0.05, 2.1, 0.05, mat('shelfpost', { color: '#c2512f', metalness: 0.4, roughness: 0.5 }), dx * 0.97, 0, dz * 0.27, g);
  const tg = new THREE.TorusGeometry(0.24, 0.1, 8, 16);
  for (let i = 0; i < 6; i++) { const t = new THREE.Mesh(tg, mat('tire', { color: '#1b1c1f', roughness: 0.95 })); t.rotation.y = Math.PI / 2; t.position.set(-0.7 + (i % 3) * 0.7, (i < 3 ? 0.4 : 1.25), 0); t.castShadow = true; g.add(t); }
  parent.add(g); return g;
}
function workbench(parent, x, z, rot = 0) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot;
  box(2.2, 0.08, 0.7, std.wood(), 0, 0.9, 0, g); box(2.2, 0.85, 0.65, std.red(), 0, 0.04, 0, g);
  for (let i = 0; i < 4; i++) box(0.5, 0.02, 0.6, std.dark(), -0.8 + i * 0.53, 0.45, 0.335, g);
  box(2.2, 1.1, 0.04, mat('pegboard', { color: '#cdb48a', roughness: 0.9 }), 0, 1.15, -0.33, g);
  for (let i = 0; i < 9; i++) box(0.04, 0.22 + (i % 3) * 0.06, 0.03, std.metal(), -0.9 + i * 0.22, 1.5, -0.3, g);
  box(0.4, 0.25, 0.3, std.red(), 0.6, 0.98, 0, g);
  parent.add(g); return g;
}
function fence(parent, x0, z0, x1, z1, h = 2) {
  const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 2.5)), a = Math.atan2(z1 - z0, x1 - x0);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(len, h), mat('fencemesh', { color: '#5d6470', transparent: true, opacity: 0.35, side: THREE.DoubleSide, metalness: 0.5 }));
  mesh.position.set((x0 + x1) / 2, h / 2, (z0 + z1) / 2); mesh.rotation.y = -a; parent.add(mesh);
  for (let i = 0; i <= n; i++) { const t = i / n; box(0.07, h + 0.1, 0.07, std.dark(), x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t, parent); }
  const top = box(len, 0.05, 0.05, std.dark(), (x0 + x1) / 2, h, (z0 + z1) / 2, parent); top.rotation.y = -a;
}
function bay(parent, x, z, w, d) {
  const lm = mat('bayline', { color: '#e9e6dc', roughness: 0.6 });
  for (const s of [-1, 1]) { const l = plane(0.1, d, lm, 0.035, parent); l.position.x = x + s * w / 2; l.position.z = z; }
}

// ---------- scenes ----------
// spec: { kind: room|garage|lot|seller|shop, slots, office (seats), builtOffice, dealer (open|pending|''), company, cars[], car (listing), sellerName, nowYear }
export function buildScene(spec) {
  const root = new THREE.Group(), lights = [], slots = [], picks = [];
  let focus = { target: [0, 0.8, 0], dist: 13, theta: 0.7, phi: 1.0 }, pcObj = null, playerSpot = [0, 0, 0], bounds = 22;
  const groundMat = (t, r) => texMat(t, { roughness: r ?? 0.95 });
  if (spec.kind === 'room') {
    // A ground-floor flat in an old Józsefváros building, cut open, with the street in front.
    plane(60, 60, groundMat(T.paving([30, 30])), 0, root);
    const road = plane(60, 7, groundMat(T.asphalt([20, 3])), 0.01, root); road.position.z = 6.2;
    for (let x = -28; x < 30; x += 4) { const dsh = plane(1.8, 0.12, std.white(), 0.02, root); dsh.position.set(x, 0.02, 6.2); }
    box(60, 0.15, 0.25, mat('curb', { color: '#b9b4aa' }), 0, 0, 2.65, root);
    // room interior
    const fl = plane(5.6, 4.4, groundMat(T.wood([2, 2]), 0.6), 0.16, root); fl.position.set(-3.2, 0.16, -1.2);
    box(60, 0.16, 7, mat('plinth', { color: '#a7a091' }), 0, 0, -4.3, root).position.y = 0.0;
    const wm = texMat(T.wall([2, 1]), { roughness: 0.95 }), facade = texMat(T.facade([6, 1], '#d8c7a6'));
    box(5.6, 3.1, 0.2, wm, -3.2, 0.16, -3.5, root); // back wall
    box(0.2, 3.1, 4.4, wm, -6.1, 0.16, -1.2, root); // left wall
    box(0.2, 1.0, 4.4, wm, -0.3, 0.16, -1.2, root); // low cut wall to the right
    // building around the cut room
    box(24, 9, 6, facade, 11.6, 0, -4, root); box(16, 9, 6, facade, -14, 0, -4, root); box(5.8, 6, 6, facade, -3.2, 3.26, -4, root);
    box(60, 0.5, 6.4, mat('cornice', { color: '#bfae8f' }), 0, 9, -4, root);
    // window in the back wall
    box(1.4, 1.4, 0.05, std.glass(), -3.6, 1.3, -3.38, root); box(1.5, 0.08, 0.25, std.white(), -3.6, 1.22, -3.3, root);
    // furniture
    const bed = new THREE.Group(); bed.position.set(-4.9, 0.16, -1.9); root.add(bed);
    box(1.6, 0.35, 2.1, std.wood(), 0, 0, 0, bed); box(1.5, 0.2, 2, std.white(), 0, 0.35, 0, bed); box(1.52, 0.12, 1.3, mat('blanket', { color: '#6a4e8a', roughness: 0.95 }), 0, 0.5, 0.35, bed); box(0.6, 0.14, 0.4, std.white(), 0.35, 0.55, -0.75, bed); box(0.6, 0.14, 0.4, std.white(), -0.35, 0.55, -0.75, bed); box(1.6, 0.8, 0.08, std.wood(), 0, 0, -1.05, bed);
    const wr = box(1.2, 2.2, 0.6, mat('wardrobe', { color: '#d5c3a1', roughness: 0.7 }), -5.6, 0.16, 0.4, root); wr.rotation.y = Math.PI / 2;
    const rug = plane(1.8, 1.3, mat('rug', { color: '#9c3f33', roughness: 1 }), 0.17, root); rug.position.set(-2.8, 0.17, -0.8);
    const dk = desk(root, -2.2, -2.9, 0, 1.3); dk.g.position.y = 0.16; pcObj = dk.pc;
    const fridge = box(0.6, 1.4, 0.6, std.white(), -1, 0.16, -3.05, root);
    const pot = box(0.3, 0.35, 0.3, mat('pot', { color: '#b0603c' }), -0.7, 0.16, 0.6, root); const pl = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 0), std.leaf()); pl.position.set(-0.7, 0.75, 0.6); root.add(pl);
    const ceil = new THREE.PointLight('#ffd8a0', 0, 9, 1.5); ceil.position.set(-3.2, 2.9, -1.2); root.add(ceil); lights.push({ l: ceil, max: 5, inside: true });
    const desklamp = new THREE.PointLight('#ffe2b0', 0, 4, 2); desklamp.position.set(-2.8, 1.6, -2.7); root.add(desklamp); lights.push({ l: desklamp, max: 2.2, inside: true });
    // street furniture
    for (const x of [-12, 2, 14]) tree(root, x, 2.2, 0.9);
    for (const x of [-16, 6, 22]) lamp(root, x, 2.45, 5, lights);
    // parked strangers and facades across the street
    box(60, 9, 6, texMat(T.facade([6, 1], '#c9b896')), 0, 0, 16, root);
    plane(60, 3, groundMat(T.paving([30, 2])), 0.02, root).position.z = 11.3;
    for (let i = 0; i < spec.slots; i++) slots.push([-4 + i * 5.6, 0, 4.0, 0]);
    playerSpot = [-2.2, 0.16, -1.85]; focus = { target: [-1.2, 1, 0.6], dist: 13, theta: 0.55, phi: 0.95 }; bounds = 20;
  } else if (spec.kind === 'garage' || spec.kind === 'shop') {
    const shop = spec.kind === 'shop', n = shop ? 3 : Math.max(1, spec.slots), W = n * 3.4 + (shop ? 4 : 2.6), D = 7.5;
    plane(80, 80, groundMat(T.asphalt([30, 30])), 0, root);
    const apron = plane(W + 6, 6, groundMat(T.concrete([4, 2])), 0.01, root); apron.position.z = D / 2 + 3;
    const fl = plane(W, D, groundMat(T.concrete([W / 3, D / 3]), 0.8), 0.02, root);
    const wm = shop ? texMat(T.wall([3, 1], '#c4683f')) : texMat(T.wall([3, 1], '#b9b4aa'));
    box(W, 3.2, 0.25, wm, 0, 0, -D / 2, root);
    box(0.25, 3.2, D, wm, -W / 2, 0, 0, root);
    box(0.25, 1.1, D, wm, W / 2, 0, 0, root);
    // front header beam with door rolls (doors open)
    for (let i = 0; i < n; i++) {
      const x = -W / 2 + (shop ? 1.4 : 1.3) + 1.7 + i * 3.4;
      if (!shop || i < 2) slots.push([x, 0.02, 0.2, -Math.PI / 2]);
      if (!shop) bay(root, x, 0.2, 3, 5.6);
    }
    // ceiling beams + fluorescent tubes (roof cut away)
    for (let i = 0; i < n; i++) { const x = -W / 2 + 3 + i * 3.4; box(0.12, 0.06, 1.6, std.light(), x, 2.9, 0, root); const l = new THREE.PointLight('#e8f0ff', 0, 10, 1.4); l.position.set(x, 2.7, 0); root.add(l); lights.push({ l, max: 4, inside: true, always: true }); }
    workbench(root, -W / 2 + 1.6, -D / 2 + 0.5);
    shelfWithTires(root, W / 2 - 1.3, -D / 2 + 0.45);
    const dk = desk(root, -W / 2 + 0.6, -0.6, Math.PI / 2, 1.2); pcObj = dk.pc;
    box(0.5, 0.9, 0.5, std.red(), -W / 2 + 0.5, 0, 1.6, root); // toolbox cabinet
    for (let i = 0; i < 3; i++) box(0.35, 0.5, 0.35, mat('canister', { color: ['#2e6b3a', '#c13b2c', '#2d4f9a'][i] }), W / 2 - 0.5, 0, 1 + i * 0.5, root);
    if (shop) {
      // a two-post lift with a car in service
      const lx = -W / 2 + 1.3 + 1.7 + 2 * 3.4;
      for (const s of [-1, 1]) box(0.3, 3, 0.3, mat('lift', { color: '#2f63b8', metalness: 0.4 }), lx + s * 1.5, 0, 0.2, root);
      slots.push([lx, 1.4, 0.2, -Math.PI / 2]);
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.1), textSign('Kovács és Fia', 'Autójavító · Szerviz', 6, 1.1)); sg.position.set(0, 3.6, D / 2 + 0.02); root.add(sg);
      box(W, 0.5, 0.3, wm, 0, 3.2, D / 2, root);
    }
    // neighbouring garages in the row
    const nm = texMat(T.wall([3, 1], '#a9a399'));
    for (const s of [-1, 1]) { const ng = box(7, 3.2, D, nm, s * (W / 2 + 3.6), 0, 0, root); for (let k = -1; k <= 1; k += 2) box(2.6, 2.4, 0.05, mat('door', { color: '#7f8893', metalness: 0.5, roughness: 0.4 }), s * (W / 2 + 3.6) + k * 1.6, 0, D / 2 + 0.01, root); }
    for (const x of [-W / 2 - 9, W / 2 + 9]) tree(root, x, D / 2 + 6, 1);
    lamp(root, W / 2 + 1, D / 2 + 4, 4.5, lights);
    playerSpot = [-W / 2 + 1.5, 0.02, 0.5]; focus = { target: [0, 1, 0.5], dist: Math.max(11, W * 1.25), theta: 0.45, phi: 0.95 }; bounds = W + 12;
  } else if (spec.kind === 'lot') {
    const n = spec.slots, cols = Math.min(n, 6), rows = Math.ceil(n / cols);
    const lotW = Math.max(cols * 3 + 10, 18), lotD = rows * 6.2 + 6.5;
    plane(120, 120, groundMat(T.grass([40, 40])), 0, root);
    const as = plane(lotW, lotD, groundMat(T.asphalt([lotW / 4, lotD / 4]), 0.9), 0.02, root);
    const road = plane(120, 7, groundMat(T.asphalt([40, 3])), 0.015, root); road.position.z = lotD / 2 + 5;
    for (let x = -56; x < 60; x += 4) { const d = plane(1.8, 0.12, std.white(), 0.025, root); d.position.set(x, 0.025, lotD / 2 + 5); }
    const x0 = -lotW / 2 + 9;
    for (let i = 0; i < n; i++) { const c = i % cols, r = Math.floor(i / cols); const x = x0 + c * 3, z = -lotD / 2 + 3.4 + r * 6.2; slots.push([x, 0.02, z, -Math.PI / 2]); bay(root, x, z, 3, 5.4); }
    // fence with a gate opening at the front
    const hw = lotW / 2, hd = lotD / 2;
    fence(root, -hw, -hd, hw, -hd); fence(root, -hw, -hd, -hw, hd); fence(root, hw, -hd, hw, hd);
    fence(root, -hw, hd, -3, hd); fence(root, 4, hd, hw, hd);
    // office: a built office (building) or a container, or a guard booth if nothing yet
    const ox = -hw + 4, oz = -hd + 4.2;
    if (spec.builtOffice) {
      const B = new THREE.Group(); B.position.set(ox, 0, oz); root.add(B);
      const wm = texMat(T.wall([2, 1], '#e9e3d6'));
      plane(6.6, 6, groundMat(T.tiles([5, 4]), 0.5), 0.05, B);
      box(6.6, 3, 0.2, wm, 0, 0, -3, B); box(0.2, 3, 6, wm, -3.3, 0, 0, B);
      box(0.2, 1, 6, wm, 3.3, 0, 0, B); box(6.6, 1, 0.2, wm, 0, 0, 3, B);
      box(5, 1.8, 0.05, std.glass(), 0, 1, 3, B);
      const dk = desk(B, -1.2, -1.8, 0, 1.6); pcObj = dk.pc;
      for (let i = 1; i < Math.min(spec.office || 1, 4); i++) { const d2 = desk(B, 1.6, -1.8 + (i - 1) * 1.7, -Math.PI / 2, 1.3); }
      box(0.5, 1.8, 2, mat('cabinet', { color: '#d6d9de', metalness: 0.3 }), -3, 0, 1.2, B);
      const sofa = box(2, 0.45, 0.8, mat('sofa', { color: '#3b4a6b' }), -1, 0, 2.2, B); box(2, 0.5, 0.2, mat('sofa', {}), -1, 0.45, 2.55, B);
      const l = new THREE.PointLight('#fff1d6', 0, 10, 1.5); l.position.set(0, 2.8, 0); B.add(l); lights.push({ l, max: 5, inside: true, always: true });
    } else if (spec.office) {
      const B = new THREE.Group(); B.position.set(ox, 0, oz); root.add(B);
      const cm = mat('container', { color: '#d7dde8', roughness: 0.6, metalness: 0.3 });
      plane(6, 2.6, groundMat(T.tiles([4, 2]), 0.5), 0.12, B);
      box(6.2, 0.12, 2.6, std.dark(), 0, 0, 0, B);
      box(6.2, 2.6, 0.08, cm, 0, 0.12, -1.3, B); box(0.08, 2.6, 2.6, cm, -3.1, 0.12, 0, B); box(0.08, 2.6, 2.6, cm, 3.1, 0.12, 0, B);
      box(6.2, 0.9, 0.08, cm, 0, 0.12, 1.3, B); box(4, 1.2, 0.04, std.glass(), -0.5, 1.02, 1.3, B);
      for (let x = -3; x <= 3; x += 0.4) box(0.03, 2.6, 0.03, mat('rib', { color: '#c3cad6', metalness: 0.4 }), x, 0.12, -1.35, B);
      const dk = desk(B, -1.6, -0.7, 0, 1.4); dk.g.position.y = 0.12; pcObj = dk.pc;
      if ((spec.office || 0) > 1) { const d2 = desk(B, 1.3, -0.7, 0, 1.3); d2.g.position.y = 0.12; }
      const l = new THREE.PointLight('#fff1d6', 0, 8, 1.5); l.position.set(0, 2.4, 0); B.add(l); lights.push({ l, max: 4, inside: true, always: true });
    } else {
      const B = new THREE.Group(); B.position.set(ox - 1, 0, oz - 1); root.add(B);
      const cm = mat('booth', { color: '#e3d9c4', roughness: 0.8 });
      plane(2.4, 2.4, groundMat(T.tiles([2, 2]), 0.5), 0.06, B);
      box(2.4, 2.4, 0.08, cm, 0, 0, -1.2, B); box(0.08, 2.4, 2.4, cm, -1.2, 0, 0, B); box(0.08, 1, 2.4, cm, 1.2, 0, 0, B);
      const tb = box(1.2, 0.05, 0.6, std.wood(), -0.3, 0.75, -0.8, B); for (const s of [-1, 1]) box(0.05, 0.75, 0.5, std.dark(), -0.3 + s * 0.55, 0, -0.8, B);
      pcObj = computer(B, -0.3, 0.8, -0.85);
      box(0.4, 0.45, 0.4, std.dark(), -0.3, 0, -0.1, B);
      const l = new THREE.PointLight('#fff1d6', 0, 5, 1.5); l.position.set(0, 2.2, 0); B.add(l); lights.push({ l, max: 2.5, inside: true, always: true });
    }
    // dealer sign, flags
    if (spec.dealer === 'open') {
      const sx = 7, sz = hd + 1.2;
      box(0.25, 5, 0.25, std.dark(), sx - 2, 0, sz, root); box(0.25, 5, 0.25, std.dark(), sx + 2, 0, sz, root);
      const sg = new THREE.Mesh(new THREE.BoxGeometry(5, 1.3, 0.2), [std.dark(), std.dark(), std.dark(), std.dark(), textSign(spec.company || 'Autókereskedés', 'Használtautó-kereskedés', 5, 1.3), textSign(spec.company || 'Autókereskedés', 'Használtautó-kereskedés', 5, 1.3)]);
      sg.position.set(sx, 4.9, sz); sg.castShadow = true; root.add(sg);
      const fc = ['#E9B54A', '#B4471C', '#718DC1'];
      for (let i = 0; i < 5; i++) { const fx = -hw + 2 + i * (lotW - 4) / 4; const p = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 5, 6), std.metal()); p.position.set(fx, 2.5, hd - 0.4); root.add(p); const f = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 1.8), mat('flag' + i % 3, { color: fc[i % 3], side: THREE.DoubleSide })); f.position.set(fx + 0.32, 4, hd - 0.4); f.userData.flag = i; root.add(f); }
    } else if (spec.dealer === 'pending') {
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.8), textSign('Hamarosan nyitunk', spec.company, 3, 0.8)); sg.position.set(7, 2.3, hd + 0.05); root.add(sg);
      box(0.1, 2, 0.1, std.dark(), 5.6, 0, hd + 0.02, root); box(0.1, 2, 0.1, std.dark(), 8.4, 0, hd + 0.02, root);
    }
    for (const [x, z] of [[-hw, hd], [hw, hd], [hw, -hd], [0, -hd]]) lamp(root, x * 0.98, z * 0.98, 6, lights);
    for (let i = 0; i < 6; i++) tree(root, -hw - 4 + (i % 2) * 2, -hd + i * lotD / 5, 1.1);
    // neighbouring warehouse
    box(16, 6, 12, texMat(T.wall([4, 2], '#bdc3c9')), hw + 12, 0, -2, root);
    playerSpot = [ox - 0.3, 0.1, oz - 0.2]; focus = { target: [0, 1, 0], dist: Math.max(15, lotW * 0.9), theta: 0.5, phi: 0.95 }; bounds = lotW + 20;
  } else { // seller: a suburban street with a family house and driveway
    plane(80, 80, groundMat(T.grass([30, 30])), 0, root);
    const road = plane(80, 7, groundMat(T.asphalt([30, 3])), 0.01, root); road.position.z = 7;
    const walk = plane(80, 2, groundMat(T.paving([40, 1])), 0.015, root); walk.position.z = 2.6;
    const drive = plane(3.4, 7, groundMat(T.paving([2, 4])), 0.02, root); drive.position.set(3, 0.02, -1.6);
    const hc = ['#e8dcc4', '#d9c3a0', '#cfd6c8', '#e3cfc3'][(spec.seed || 0) % 4];
    const H = new THREE.Group(); H.position.set(-3, 0, -6); root.add(H);
    box(8, 3, 6, texMat(T.wall([3, 1], hc)), 0, 0, 0, H);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(6.2, 2.6, 4), mat('roof', { color: '#9b4a32', roughness: 0.8, flatShading: true })); roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 0.75); roof.position.y = 4.3; roof.castShadow = true; H.add(roof);
    box(1, 2.1, 0.08, std.wood(), 1.5, 0, 3.01, H);
    for (const x of [-2.4, -0.4]) box(1.2, 1.1, 0.06, std.glass(), x, 1.1, 3.02, H);
    for (let x = -12; x <= 12; x += 1) if (Math.abs(x - 3) > 2) box(0.08, 1, 0.08, std.white(), x, 0, 1.4, root);
    box(10, 0.06, 0.06, std.white(), -7, 0.8, 1.4, root); box(9, 0.06, 0.06, std.white(), 9, 0.8, 1.4, root);
    tree(root, -9, -2, 1.1); tree(root, 9, -4, 0.9);
    lamp(root, 8, 3.3, 5, lights);
    for (const x of [-20, 18]) { const nh = box(7, 3, 6, texMat(T.wall([3, 1], '#dcd2bf')), x, 0, -6, root); }
    slots.push([3, 0.02, -0.8, -Math.PI / 2], [-6, 0.01, 5.2, 0]);
    const sp = person('#6b7a52', '#3b3a36'); sp.position.set(4.9, 0.02, 0.6); sp.rotation.y = -2.2; root.add(sp);
    playerSpot = [6.6, 0.02, 2.4]; focus = { target: [2, 0.8, -1], dist: 12, theta: 0.6, phi: 0.95 }; bounds = 22;
  }
  // cars on slots
  const cars = spec.kind === 'seller' ? [spec.car || null, spec.ownCar || null] : spec.kind === 'room' ? [...(spec.cars || [])] : spec.cars || [];
  cars.forEach((c, i) => {
    const s = slots[i]; if (!s || !c) return;
    const m = buildCar(c, { nowYear: spec.nowYear });
    m.position.set(s[0], s[1], s[2]); m.rotation.y = s[3];
    m.userData.pick = spec.kind === 'seller' && i === 0 ? { listing: spec.listingId } : { car: c.id };
    root.add(m); picks.push(m);
  });
  if (pcObj) picks.push(pcObj);
  // the player
  const pl = person(); pl.position.set(...playerSpot); if (spec.kind === 'room') pl.rotation.y = Math.PI; root.add(pl);
  if (spec.kind === 'garage' || spec.kind === 'shop') pl.rotation.y = -Math.PI / 2;
  if (spec.kind === 'lot') pl.rotation.y = Math.PI;
  if (spec.kind === 'seller') pl.rotation.y = -0.9;
  // a marker over the computer
  let pcMark = null;
  if (pcObj) {
    pcMark = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), mat('pcmark', { color: '#E9B54A', emissive: '#E9B54A', emissiveIntensity: 0.8 }));
    pcObj.add(pcMark); pcMark.position.set(0, 0.7, 0);
  }
  root.traverse(o => { if (o.isMesh && o.castShadow === false && !o.material.transparent) o.receiveShadow = true; });
  return { root, lights, picks, focus, bounds, pcObj, pcMark, slots, player: pl };
}

export function disposeScene(sc) {
  sc.root.traverse(o => { if (o.userData.dims) disposeCar(o); });
  sc.root.traverse(o => { if (o.geometry) o.geometry.dispose(); });
}

// Lighting for the hour (0..24); returns sky colour. Interior and street lights fade in at dusk.
export function lightScene(sc, h, t) {
  const night = h < 6.5 || h > 19.5 ? 1 : h < 8 ? (8 - h) / 1.5 : h > 18 ? (h - 18) / 1.5 : 0;
  for (const L of sc.lights) {
    L.l.intensity = L.max * (L.always ? 0.35 + night * 0.65 : L.inside ? 0.15 + night * 0.85 : night);
    if (L.bulb) L.bulb.material = night > 0.3 ? std.light() : std.white();
  }
  if (sc.pcMark) { sc.pcMark.position.y = 0.7 + Math.sin(t / 300) * 0.06; sc.pcMark.rotation.y = t / 600; }
  sc.root.traverse(o => { if (o.userData.flag !== undefined) o.rotation.y = Math.sin(t / 500 + o.userData.flag) * 0.25; });
  return night;
}
