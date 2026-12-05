// The built-up surroundings of the places: city blocks in several styles (old tenements, modern blocks of flats, detached
// villas), housing-estate panel blocks, family houses from Kádár cubes to modern villas, and the commercial buildings
// (warehouses, offices, shops, a petrol station, storage yards) around the lots, showrooms and services.
// Every builder faces +z with its front at the given z; real scale in metres.
import * as THREE from 'three';
import { put } from './assets.js';
import { mats, Bld, prism, hipRoof, textSign, tenement, winBucket, shutter, chainFence, PLASTER } from './local3d.js';

// ---------- extra materials ----------
const T = {};
export function tmats() {
  if (T.leaf) return T;
  const m = mats();
  Object.assign(T, {
    leaf: new THREE.MeshStandardMaterial({ color: '#4c6b34', roughness: 0.95, flatShading: true }),
    leafDark: new THREE.MeshStandardMaterial({ color: '#2f4a2a', roughness: 0.95, flatShading: true }),
    hedge: new THREE.MeshStandardMaterial({ color: '#46663a', roughness: 1, flatShading: true }),
    trunk: new THREE.MeshStandardMaterial({ color: '#4a3a2c', roughness: 0.9 }),
    anth: new THREE.MeshStandardMaterial({ color: '#34373c', roughness: 0.55, metalness: 0.25 }),
    anthRoof: new THREE.MeshStandardMaterial({ color: '#2d3034', roughness: 0.7, metalness: 0.2 }),
    wood: new THREE.MeshStandardMaterial({ color: '#8a5d3b', roughness: 0.7 }),
    woodLight: new THREE.MeshStandardMaterial({ color: '#b98a5e', roughness: 0.7 }),
    red: new THREE.MeshStandardMaterial({ color: '#8d3a2a', roughness: 0.7 }),
    pebble: c => m.stucco(c),
    sectional: new THREE.MeshStandardMaterial({ color: '#6a6f75', roughness: 0.5, metalness: 0.4 }),
    whiteWin: new THREE.MeshStandardMaterial({ color: '#f2f2ee', roughness: 0.4 }),
    concrete: m.concWall,
    cont: ['#8a3324', '#2f5c8a', '#3f6e45', '#a8742c', '#6b6f75'].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0.4 })),
    stripe: (() => { // yellow and black hazard stripes
      const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
      g.fillStyle = '#e8c33a'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#1a1a1a';
      for (let k = -64; k < 128; k += 32) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 16, 0); g.lineTo(k + 16 + 64, 64); g.lineTo(k + 64, 64); g.fill(); }
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(2.5, 2.5);
      return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 });
    })(),
  });
  return T;
}
const pick = (rnd, a) => a[Math.floor(rnd() * a.length)];

// Words painted on the ground (a parking bay label), white on transparent.
export function groundText(text, w, h, col = '#f4f4f0') {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); const g = c.getContext('2d');
  g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle';
  let fs = c.height * 0.7; g.font = `700 ${fs}px Barlow, Arial, sans-serif`;
  while (g.measureText(text).width > c.width * 0.94) { fs *= 0.92; g.font = `700 ${fs}px Barlow, Arial, sans-serif`; }
  g.fillText(text, c.width / 2, c.height / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  mesh.rotation.x = -Math.PI / 2; mesh.userData.noShadow = true; return mesh;
}

// ---------- greenery ----------
export function bush(b, x, z, r, rnd, dark) {
  const t = tmats(), mat = dark ? t.leafDark : t.leaf;
  for (let k = 0; k < 3; k++) {
    const rr = r * (0.65 + rnd() * 0.4), g = new THREE.IcosahedronGeometry(rr, 1);
    g.scale(1, 0.75 + rnd() * 0.25, 1); g.rotateY(rnd() * 6);
    g.translate(x + (rnd() - 0.5) * r * 0.9, rr * 0.6, z + (rnd() - 0.5) * r * 0.9); b.add(g, mat);
  }
}
// a thuja or a small conifer
export function conifer(b, x, z, h, rnd) {
  const t = tmats(), r = h * (0.18 + rnd() * 0.08);
  b.cyl(0.08, 0.4, t.trunk, x, 0, z, 6);
  const g = new THREE.CylinderGeometry(0.05, r, h, 9, 3); g.translate(x, 0.3 + h / 2, z); b.add(g, t.leafDark);
}
export function hedge(b, x0, z0, x1, z1, h = 1.4, w = 0.8) {
  const t = tmats(), len = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(z1 - z0, x1 - x0);
  b.box(len, h, w, t.hedge, (x0 + x1) / 2, 0, (z0 + z1) / 2, -a);
}
export function tree(root, x, z, rnd, s = 1) { put(root, 'tree_small_02', null, x, 0, z, rnd() * 6, (1.2 + rnd() * 0.5) * s); }

// A gable roof whose ridge runs along z (the gable faces the street).
export function gableZ(b, W, D, h, mat, x, y, z) {
  const hw = W / 2, hd = D / 2, v = [[-hw, 0, -hd], [-hw, 0, hd], [0, h, hd], [-hw, 0, -hd], [0, h, hd], [0, h, -hd], [hw, 0, hd], [hw, 0, -hd], [0, h, -hd], [hw, 0, hd], [0, h, -hd], [0, h, hd],
    [-hw, 0, hd], [hw, 0, hd], [0, h, hd], [hw, 0, -hd], [-hw, 0, -hd], [0, h, -hd]];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(v.length * 2).fill(0), 2));
  g.computeVertexNormals(); g.translate(x, y, z); b.add(g, mat);
}

// A window set into a wall face at z (facing +z): glass, frame, sill.
function win(b, x, y, z, w, h, fr, lit, nightWins, rnd) {
  const m = mats();
  const g = lit && nightWins && rnd() < 0.35 ? (nightWins.count++, m.glassLitB[winBucket(rnd())]) : m.glass;
  b.box(w, h, 0.05, g, x, y, z - 0.06);
  b.box(w + 0.1, 0.07, 0.1, fr, x, y, z); b.box(w + 0.1, 0.07, 0.1, fr, x, y + h - 0.07, z);
  for (const s of [-1, 1]) b.box(0.07, h, 0.1, fr, x + s * w / 2, y, z);
}

// ---------- city buildings ----------
// A modern block of flats (társasház): rendered panels, big windows, staggered balconies with glass rails, a set-back top floor.
export function modernBlock(root, b, x0, z0, W, floors, rnd, nightWins) {
  const m = mats(), t = tmats();
  const wall = m.stucco(pick(rnd, ['#ecebe6', '#e3e1da', '#d5d6d3', '#e8e0d0'])), acc = rnd() < 0.5 ? t.anth : t.wood;
  const h0 = 4.0, hf = 3.05, H = h0 + floors * hf, D = 13, cx = x0 + W / 2, bays = Math.max(3, Math.round(W / 2.8)), bw = W / bays;
  b.box(W, H, D - 0.4, wall, cx, 0, z0 - 0.4 - (D - 0.4) / 2);
  // ground floor: a shop or office front in glass, the entrance in the middle
  b.box(W - 0.8, h0 - 0.7, 0.05, m.shopGlass, cx, 0.3, z0 - 0.3);
  for (let k = 0; k <= bays; k++) b.box(0.12, h0 - 0.7, 0.14, m.iron, x0 + 0.4 + k * (W - 0.8) / bays, 0.3, z0 - 0.26);
  b.box(W, 0.3, 0.3, m.plinth, cx, 0, z0 - 0.25);
  b.box(W, 0.45, 0.7, acc, cx, h0 - 0.45, z0 - 0.05); // band over the ground floor
  b.box(2.2, 2.4, 0.06, m.door, cx, 0.3, z0 - 0.2);
  // upper floors
  const accBay = Math.floor(rnd() * bays);
  for (let f = 0; f < floors; f++) {
    const y0 = h0 + f * hf;
    for (let k = 0; k < bays; k++) {
      const x = x0 + (k + 0.5) * bw, ww = bw * 0.62;
      if (k === accBay) b.box(bw, hf, 0.12, acc, x, y0, z0 - 0.32);
      win(b, x, y0 + 0.5, z0 - 0.3, ww, 2.2, m.iron, true, nightWins, rnd);
      // staggered balconies with glass rails
      if ((k + f) % 3 === 0 && k !== accBay) {
        b.box(bw * 1.4, 0.18, 1.5, wall, x, y0 - 0.02, z0 + 0.35);
        b.box(bw * 1.4, 1.0, 0.03, m.clearGlass, x, y0 + 0.16, z0 + 1.08);
        b.box(bw * 1.4, 0.05, 0.06, m.alu, x, y0 + 1.16, z0 + 1.08);
      }
    }
    b.box(W, 0.12, 0.08, wall, cx, y0 - 0.06, z0 - 0.36);
  }
  // set-back top floor and a thin parapet
  b.box(W + 0.1, 0.5, D + 0.1, wall, cx, H, z0 - D / 2 - 0.2);
  b.box(W - 5, hf - 0.2, D - 4, acc === t.anth ? t.anth : wall, cx + 1, H + 0.5, z0 - D / 2 - 1.6);
  b.box(W - 5.4, 2.2, 0.05, m.glass, cx + 1, H + 0.8, z0 - 2.58);
  b.box(W + 0.2, 0.1, 0.06, m.alu, cx, H + 1.5, z0 - 0.15); // railing of the roof terrace
  b.box(W - 4.6, 0.25, D - 3.6, t.anthRoof, cx + 1, H + hf + 0.3, z0 - D / 2 - 1.6);
  return H;
}

// An older detached town villa (polgári villa) of 2–3 floors with a hipped roof.
export function townVilla(root, b, x0, z0, W, floors, rnd, nightWins) {
  const m = mats(), wall = m.stucco(pick(rnd, PLASTER)), fr = rnd() < 0.5 ? m.frame : m.frameWood;
  const D = 12, hf = 3.4, H = 0.9 + floors * hf, cx = x0 + W / 2, n = Math.max(3, Math.round(W / 3));
  b.box(W, 0.9, D, m.plinth, cx, 0, z0 - D / 2);
  b.box(W, H - 0.9, D, wall, cx, 0.9, z0 - D / 2);
  for (let f = 0; f < floors; f++) {
    const y0 = 0.9 + f * hf;
    for (let k = 0; k < n; k++) {
      const x = x0 + (k + 0.5) * W / n;
      if (f === 0 && k === Math.floor(n / 2)) { // the door with steps
        b.box(1.3, 2.5, 0.08, m.door, x, y0 - 0.2, z0 + 0.02); b.box(1.8, 0.2, 0.12, m.trim, x, y0 + 2.35, z0 + 0.06);
        for (let s = 0; s < 3; s++) b.box(2.0, 0.3, 0.4 + (2 - s) * 0.35, m.plinth, x, s * 0.3, z0 + 0.2 + (2 - s) * 0.17);
        continue;
      }
      win(b, x, y0 + 0.8, z0 + 0.02, 1.2, 1.8, fr, true, nightWins, rnd);
      b.box(1.6, 0.12, 0.18, m.trim, x, y0 + 2.7, z0 + 0.06); b.box(1.5, 0.07, 0.2, m.trim, x, y0 + 0.74, z0 + 0.1);
    }
    b.box(W + 0.1, 0.16, 0.14, m.trim, cx, y0 + hf - 0.2, z0 + 0.06);
  }
  b.box(W + 0.5, 0.3, D + 0.5, m.trim, cx, H, z0 - D / 2);
  hipRoof(b, W + 0.8, D + 0.8, 3.6, rnd() < 0.6 ? m.tiles : m.tin, cx, H + 0.3, z0 - D / 2);
  b.box(0.6, 1.3, 0.6, m.brick, cx + W / 4, H + 2.4, z0 - D / 2);
  return H;
}

// A prefab panel block (panelház) of a housing estate, 10 floors.
export function panelBlock(root, b, x0, z0, W, floors, rnd, nightWins) {
  const m = mats(), col = pick(rnd, ['#d9d5c9', '#cfd6d9', '#e0d6c2', '#d2d0cb']), wall = m.stucco(col), stripe = m.stucco(pick(rnd, ['#c9824f', '#6f8fae', '#8fa36b', '#b9a063']));
  const hf = 2.8, H = 1.2 + floors * hf, D = 12, cx = x0 + W / 2, mods = Math.max(4, Math.round(W / 3.6)), mw = W / mods;
  b.box(W, H, D, wall, cx, 0, z0 - D / 2);
  b.box(W, 1.2, 0.1, m.plinth, cx, 0, z0 + 0.02);
  for (let f = 0; f < floors; f++) {
    const y0 = 1.2 + f * hf;
    for (let k = 0; k < mods; k++) {
      const x = x0 + (k + 0.5) * mw;
      if (k % 4 === 1) { // loggia strip
        b.box(mw - 0.2, hf - 0.1, 0.05, stripe, x, y0, z0 + 0.01);
        b.box(mw - 0.6, 1.4, 0.05, m.glass, x, y0 + 1.0, z0 + 0.04);
      } else win(b, x, y0 + 0.9, z0 + 0.02, mw * 0.55, 1.4, m.white, true, nightWins, rnd);
    }
    b.box(W, 0.06, 0.06, m.plinth, cx, y0 - 0.03, z0 + 0.04); // panel joints
  }
  for (let k = 0; k <= mods; k++) b.box(0.05, H - 1.2, 0.05, m.plinth, x0 + k * mw, 1.2, z0 + 0.04);
  b.box(W + 0.2, 0.6, D + 0.2, m.plinth, cx, H, z0 - D / 2);
  b.box(3, 2.4, 4, wall, cx - W / 4, H + 0.6, z0 - D / 2); // lift machine rooms
  b.box(3, 2.4, 4, wall, cx + W / 4, H + 0.6, z0 - D / 2);
  b.box(2.4, 2.4, 0.3, m.shopGlass, cx, 0, z0 + 0.12); b.box(3.2, 0.2, 1.6, m.plinth, cx, 2.5, z0 + 0.7); // entrance
  return H;
}

// ---------- a city street front ----------
// Fills x from xFrom to xTo with buildings whose front is at z0. The first one is centred on centreX (our house).
// style: 'classic' tenements, 'mixed' tenements and modern blocks, 'detached' separate villas and blocks with gardens between.
export function cityRow(root, b, xFrom, xTo, z0, style, rnd, nightWins, centreX = 0) {
  const m = mats(), segs = [];
  const make = first => {
    if (style === 'classic') return { type: 'ten', w: 16 + Math.floor(rnd() * 9), gap: 0 };
    if (style === 'mixed') return rnd() < (first ? 0.5 : 0.4) ? { type: 'mod', w: 15 + Math.floor(rnd() * 8), gap: 0 } : { type: 'ten', w: 16 + Math.floor(rnd() * 8), gap: 0 };
    const r = rnd();
    return r < 0.45 ? { type: 'villa', w: 11 + Math.floor(rnd() * 5), gap: 3 + rnd() * 4 } : r < 0.8 ? { type: 'mod', w: 13 + Math.floor(rnd() * 6), gap: 3 + rnd() * 4 } : { type: 'ten', w: 14 + Math.floor(rnd() * 5), gap: 3 + rnd() * 3 };
  };
  const first = make(true); segs.push({ ...first, x: centreX - first.w / 2 });
  let x = centreX + first.w / 2 + first.gap;
  while (x < xTo) { const s = make(); segs.push({ ...s, x }); x += s.w + s.gap; }
  x = centreX - first.w / 2;
  while (x > xFrom) { const s = make(); x -= s.gap + s.w; segs.push({ ...s, x }); }
  segs.sort((a, c) => a.x - c.x);
  for (const s of segs) {
    if (s.type === 'ten') tenement(root, b, s.x, z0, s.w, 3 + Math.floor(rnd() * 3), rnd, nightWins);
    else if (s.type === 'mod') modernBlock(root, b, s.x, z0, s.w, 3 + Math.floor(rnd() * 4), rnd, nightWins);
    else townVilla(root, b, s.x, z0, s.w, 2 + Math.floor(rnd() * 2), rnd, nightWins);
  }
  // gardens between detached buildings: a low wall with railings on the street line, a gate, trees and bushes behind
  for (let i = 0; i < segs.length - 1; i++) {
    const a = segs[i].x + segs[i].w, c = segs[i + 1].x, w = c - a; if (w < 1) continue;
    b.box(w, 0.5, 0.3, m.plinth, (a + c) / 2, 0, z0 - 0.15);
    for (let k = 0; k <= Math.round(w / 0.16); k++) b.cyl(0.012, 1.1, m.iron, a + k * w / Math.round(w / 0.16), 0.5, z0 - 0.15, 4);
    b.box(w, 0.05, 0.05, m.iron, (a + c) / 2, 1.58, z0 - 0.15);
    if (w > 4.5) tree(root, (a + c) / 2, z0 - 3.5, rnd, 1);
    bush(b, a + 0.9, z0 - 1.2, 0.8, rnd); bush(b, c - 0.9, z0 - 1.4, 0.7, rnd, true);
  }
  return segs;
}

// ---------- family houses ----------
// A house on a plot of width plotW centred at cx; the house front is at zf, the street fence at fz (> zf).
// type: 'kocka' (a 1970s cube house), 'old' (a long village house, gable to the street), 'modern' (flat roofs, big glass),
// 'barn' (a modern gable house in black and white), 'villa' (a big two-storey house with a double garage).
// Returns the car places on the plot: [x, y, z, ry], the first one by the gate.
export const HOUSE_TYPES = ['kocka', 'old', 'modern', 'barn', 'villa'];
export function suburbHouse(root, b, cx, zf, fz, plotW, type, rnd, nightWins) {
  const m = mats(), t = tmats(), spots = [], dx = cx + plotW / 2 - 3.2; // the driveway on the right
  const glassWin = (x, y, z, w, h, fr = m.frame) => win(b, x, y, z, w, h, fr, true, nightWins, rnd);
  const fence = style => {
    const xl = cx - plotW / 2 + 0.2, xr = cx + plotW / 2 - 0.2, gl = dx - 1.9, gr = dx + 1.9; // gate gap for the driveway
    const seg = (a, c) => {
      if (c - a < 0.2) return;
      if (style === 'hedge') return hedge(b, a, fz, c, fz, 1.5, 0.7);
      if (style === 'slat') { b.box(c - a, 0.4, 0.25, m.plinth, (a + c) / 2, 0, fz); for (let y = 0.5; y < 1.7; y += 0.18) b.box(c - a, 0.1, 0.05, t.anth, (a + c) / 2, y, fz); return; }
      if (style === 'picket') { b.box(c - a, 0.06, 0.04, t.woodLight, (a + c) / 2, 0.3, fz); b.box(c - a, 0.06, 0.04, t.woodLight, (a + c) / 2, 0.9, fz); for (let x = a; x < c; x += 0.14) b.box(0.08, 1.15, 0.02, t.woodLight, x, 0, fz + 0.03); return; }
      if (style === 'wire') return chainFence(b, [[a, fz], [c, fz]], 1.3);
      b.box(c - a, 0.45, 0.25, m.plinth, (a + c) / 2, 0, fz); // iron bars on a low wall
      for (let x = a + 0.1; x < c; x += 0.14) b.box(0.025, 0.85, 0.025, m.iron, x, 0.45, fz);
      b.box(c - a, 0.04, 0.05, m.iron, (a + c) / 2, 1.28, fz);
    };
    seg(xl, gl); seg(gr, xr);
    if (style !== 'hedge') for (const px of [gl, gr]) b.box(0.35, 1.5, 0.35, style === 'slat' ? t.anth : m.plinth, px, 0, fz);
    b.plane(3.6, fz - zf + 1, m.pavers, dx, 0.03, (zf + fz) / 2 - 0.5); // driveway
  };
  const ry = -Math.PI / 2;
  if (type === 'kocka') {
    const w = 9.6, d = 9.6, hx = cx - 2.2, h = 3.0, wall = m.stucco(pick(rnd, ['#cfc8b8', '#d8cdb5', '#bcb6a8', '#e0d3b0', '#c4bfae']));
    b.box(w, 1.0, d, m.plinth, hx, 0, zf - d / 2); b.box(w, h, d, wall, hx, 1.0, zf - d / 2);
    for (const x of [hx - 2.6, hx, hx + 2.6]) { glassWin(x, 1.9, zf + 0.02, 1.3, 1.4, m.white); b.box(1.5, 0.22, 0.18, m.white, x, 3.35, zf + 0.09); }
    hipRoof(b, w + 0.8, d + 0.8, 3.4, rnd() < 0.6 ? m.tiles : t.anthRoof, hx, 1.0 + h, zf - d / 2);
    b.box(0.6, 1.4, 0.6, m.brick, hx + 2, h + 3.0, zf - d / 2 - 1);
    b.box(1.0, 2.1, 0.06, m.door, hx + w / 2 + 0.01, 1.0, zf - 2.5, Math.PI / 2); // side entrance with steps
    for (let s = 0; s < 3; s++) b.box(0.6 + s * 0.35, 0.33, 1.4, m.plinth, hx + w / 2 + 0.3 + s * 0.17, (2 - s) * 0.33, zf - 2.5);
    fence(rnd() < 0.5 ? 'iron' : 'wire');
    spots.push([dx, 0.03, zf + 2.4, ry]);
  } else if (type === 'old') {
    const w = 7.4, d = 17, hx = cx - 3.2, h = 3.1, wall = m.stucco(pick(rnd, ['#f0e6cf', '#e9d9a8', '#f2efe6', '#e5d2b2']));
    b.box(w, 0.6, d, m.plinth, hx, 0, zf - d / 2); b.box(w, h - 0.6, d, wall, hx, 0.6, zf - d / 2);
    for (const x of [hx - 1.6, hx + 1.6]) { glassWin(x, 1.1, zf + 0.02, 1.0, 1.4, m.frameWood); b.box(1.25, 1.65, 0.04, t.wood, x - 1.2, 1.0, zf + 0.02); }
    gableZ(b, w + 0.6, d + 0.6, 3.6, m.tiles, hx, h, zf - d / 2);
    b.box(w, 3.4, 0.05, wall, hx, h, zf + 0.02); // gable wall (covered by the roof triangle)
    b.box(0.5, 0.6, 0.05, t.wood, hx, h + 1.3, zf + 0.05);
    // porch (tornác) along the side
    for (let k = 0; k < 5; k++) b.box(0.3, h - 0.6, 0.3, m.trim, hx + w / 2 + 1.1, 0.6, zf - 2 - k * 3.2);
    b.box(1.6, 0.6, d - 2, m.plinth, hx + w / 2 + 0.8, 0, zf - d / 2 - 1);
    fence(rnd() < 0.6 ? 'picket' : 'iron');
    tree(root, cx - plotW / 2 + 2, zf - 8, rnd, 1.1);
    spots.push([dx, 0.03, zf + 2.2, ry]);
  } else if (type === 'modern') {
    const w = 12, d = 10, hx = dx - w / 2 + 1.8, white = m.stucco('#f2f1ec'); // the garage door opens onto the driveway
    b.box(w, 0.3, d, m.plinth, hx, 0, zf - d / 2); b.box(w, 3.1, d, white, hx, 0.3, zf - d / 2);
    b.box(w * 0.45, 2.6, 0.05, m.shopGlass, hx - w * 0.22, 0.35, zf + 0.02); // big glass
    for (let k = 0; k <= 3; k++) b.box(0.06, 2.6, 0.08, t.anth, hx - w * 0.45 + k * w * 0.15, 0.35, zf + 0.04);
    b.box(3.0, 2.3, 0.08, t.sectional, hx + w / 2 - 1.8, 0.3, zf + 0.02); // garage door
    for (let k = 1; k < 5; k++) b.box(3.0, 0.03, 0.1, m.iron, hx + w / 2 - 1.8, 0.3 + k * 0.46, zf + 0.06);
    const up = rnd() < 0.5 ? t.anth : t.wood;
    b.box(w * 0.75, 3.0, d - 1, up, hx - 0.8, 3.4, zf - d / 2 - 0.2);
    b.box(w * 0.5, 1.6, 0.05, m.glass, hx - 1.5, 4.1, zf - 0.68); b.box(1.2, 1.6, 0.05, m.glass, hx + 2.4, 4.1, zf - 0.68);
    b.box(w + 0.1, 0.2, d + 0.1, white, hx, 3.4, zf - d / 2); b.box(w * 0.75 + 0.1, 0.25, d - 0.9, white, hx - 0.8, 6.4, zf - d / 2 - 0.2);
    b.box(1.1, 2.3, 0.06, t.anth, hx + 1.2, 0.3, zf + 0.02);
    fence(rnd() < 0.6 ? 'slat' : 'hedge');
    for (let k = 0; k < 3; k++) put(root, 'planter_box_02', 'planter_box_02', hx - w / 2 + 1 + k * 1.5, 0.03, zf + 0.6, 0, 1);
    spots.push([dx, 0.03, zf + 2.75, ry]);
    if (rnd() < 0.7) { spots.push([dx - 2.9, 0.03, zf + 2.75, ry]); b.plane(2.8, fz - zf, m.pavers, dx - 2.9, 0.03, (zf + fz) / 2); }
  } else if (type === 'barn') {
    const w = 8.6, d = 13, hx = cx - 3.6, white = m.stucco('#f4f4f0');
    b.box(w, 0.3, d, m.plinth, hx, 0, zf - d / 2); b.box(w, 3.0, d, white, hx, 0.3, zf - d / 2);
    gableZ(b, w + 0.1, d + 0.1, 3.4, t.anthRoof, hx, 3.3, zf - d / 2);
    b.box(w - 0.1, 3.38, 0.05, white, hx, 3.3, zf + 0.0); // gable wall
    b.box(3.4, 5.2, 0.05, m.shopGlass, hx - 1.2, 0.4, zf + 0.04); // full-height gable window
    b.box(3.5, 0.08, 0.1, t.anth, hx - 1.2, 3.25, zf + 0.06);
    glassWin(hx + 2.6, 1.0, zf + 0.04, 1.0, 1.8, t.anth);
    // a carport beside the house
    const px = dx + 0.2;
    for (const sx of [-1.6, 1.6]) for (const sz of [0.5, 5.5]) b.box(0.14, 2.5, 0.14, t.anth, px + sx, 0, zf - 1 + sz);
    b.box(3.8, 0.18, 6, t.anth, px, 2.5, zf + 2);
    fence(rnd() < 0.5 ? 'slat' : 'hedge');
    spots.push([px, 0.03, zf + 2.2, ry]);
  } else { // villa
    const w = 15, d = 12, hx = cx - 3.6, wall = m.stucco(pick(rnd, ['#f3eee3', '#ece4d6', '#f6f4ef'])), H = 6.6;
    b.box(w, 0.6, d, m.plinth, hx, 0, zf - d / 2); b.box(w, H, d, wall, hx, 0.6, zf - d / 2);
    for (const fl of [0, 1]) for (const x of [hx - 5.5, hx - 2.8, hx + 2.8, hx + 5.5]) { glassWin(x, 1.2 + fl * 3.3, zf + 0.02, 1.4, 2.0, m.white); b.box(1.7, 0.12, 0.16, m.trim, x, 3.3 + fl * 3.3, zf + 0.08); }
    // portico with columns and a balcony above
    for (const sx of [-1.6, 1.6]) b.cyl(0.22, 3.3, m.trim, hx + sx, 0.6, zf + 1.6, 12);
    b.box(4.2, 0.3, 2.4, m.trim, hx, 3.9, zf + 1.0); for (let k = 0; k <= 12; k++) b.cyl(0.04, 0.9, m.trim, hx - 2 + k * 4 / 12, 4.2, zf + 2.1, 6);
    b.box(4.2, 0.12, 0.18, m.trim, hx, 5.1, zf + 2.1);
    b.box(1.6, 2.6, 0.06, m.door, hx, 0.6, zf + 0.02); b.box(2.8, 3.0, 0.05, m.glass, hx, 4.2, zf + 0.02);
    for (let s = 0; s < 3; s++) b.box(4.2, 0.2, 0.9 + (2 - s) * 0.5, m.plinth, hx, s * 0.2, zf + 0.5 + (2 - s) * 0.25);
    b.box(w + 0.3, 0.35, d + 0.3, m.trim, hx, H + 0.6, zf - d / 2);
    hipRoof(b, w + 1.0, d + 1.0, 3.2, rnd() < 0.5 ? t.anthRoof : m.tiles, hx, H + 0.95, zf - d / 2);
    // double garage on the right
    const gx = hx + w / 2 + 3.4;
    b.box(6.6, 3.0, 7, wall, gx, 0, zf - 3.5); b.box(6.8, 0.25, 7.2, m.trim, gx, 3.0, zf - 3.5);
    for (const sx of [-1.6, 1.6]) { b.box(2.6, 2.3, 0.06, t.sectional, gx + sx, 0, zf + 0.01); for (let k = 1; k < 5; k++) b.box(2.6, 0.03, 0.1, m.iron, gx + sx, k * 0.46, zf + 0.05); }
    b.plane(6.6, fz - zf + 1, m.pavers, gx, 0.03, (zf + fz) / 2 - 0.5);
    hedge(b, cx - plotW / 2 + 0.4, fz, gx - 3.5, fz, 1.6, 0.8); hedge(b, gx + 3.5, fz, cx + plotW / 2 - 0.2, fz, 1.6, 0.8);
    for (const sx of [-1, 1]) { b.box(0.5, 1.8, 0.5, m.plinth, gx + sx * 3.6, 0, fz); put(root, 'security_light', 'security_light', gx + sx * 3.6, 1.8, fz + 0.1, 0, 0.8); }
    conifer(b, cx - plotW / 2 + 1.5, zf + 1.5, 4.5, rnd); conifer(b, hx - w / 2 + 1, zf + 1.5, 3.8, rnd);
    spots.push([gx - 1.6, 0.03, zf + 2.75, ry], [gx + 1.6, 0.03, zf + 2.75, ry]);
  }
  // a few garden things
  if (type !== 'villa' && rnd() < 0.6) bush(b, cx - plotW / 2 + 1.5, fz - 1.4, 0.8, rnd);
  if (type === 'kocka' || type === 'old') { if (rnd() < 0.4) put(root, 'garden_gnome', 'garden_gnome', cx - plotW / 2 + 3, 0, fz - 1.5, rnd() * 6, 1); if (rnd() < 0.5) conifer(b, cx - plotW / 2 + 1.2, zf - 1, 3 + rnd() * 2, rnd); }
  if (rnd() < 0.5) put(root, 'outdoor_table_chair_set_01', null, cx - plotW / 2 + 3.5, 0, zf - 1.5 + (type === 'villa' ? 3 : 0), rnd() * 6, 1);
  return spots;
}

// ---------- commercial buildings ----------
const FIRMS = ['Duna Logisztika', 'Pannon Csomag', 'Kőbányai Raktárház', 'Fém-Profil Kft.', 'Mátra Bútor', 'Csepeli Acél', 'Tisza Hűtéstechnika', 'Rába Szerszám', 'Hegyalja Nyomda', 'Vértes Építőanyag', 'Zemplén Fuvar', 'Balaton Papír'];
const SHOPS = [['Barkács Center', 'Szerszám · Kert · Építés'], ['Kert-Ház', 'Kertészet · Barkács'], ['Fürge Bútor', 'Bútoráruház'], ['Napfény Csempe', 'Csempe · Szaniter'], ['Villany Pont', 'Villamossági nagyker'], ['Festék Pláza', 'Festék · Tapéta']];
const OFFICES = [['Ipari Park Iroda', 'Irodaház'], ['Galvani Center', 'Irodák · Bemutatóterem'], ['Rákos Office', 'Irodaház'], ['Lánchíd Park', 'Irodák']];
// One business building on a plot from x to x + w, its front toward the street at zf. Returns parking places in front.
export function bizBuilding(root, b, x, w, zf, type, rnd, nightWins, lights) {
  const m = mats(), t = tmats(), cx = x + w / 2, park = [];
  const sign = (text, sub, sw, sh, px, py, pz, col) => { const s = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), textSign(text, sub, sw, sh, col)); s.position.set(px, py, pz); root.add(s); };
  const parkRow = (x0, x1, z) => { for (let px = x0 + 1.4; px < x1 - 1.3; px += 2.7) { park.push([px, 0.02, z, -Math.PI / 2]); } for (let px = x0; px <= x1 - 1.2; px += 2.7) b.plane(0.1, 4.6, m.white, px, 0.035, z); };
  if (type === 'warehouse') {
    const W = w - 4, D = 20, H = 7 + rnd() * 2, z0 = zf - 10;
    b.box(W, H, D, m.corrugated, cx, 0, z0 - D / 2);
    prism(b, W + 0.4, D + 0.4, 1.4, m.tin, cx, H, z0 - D / 2);
    const nd = Math.max(1, Math.floor((W - 8) / 5));
    for (let k = 0; k < nd; k++) { const dx = cx - W / 2 + 8 + k * 5 + 2; shutter(b, dx, z0 + 0.05, 3.6, 4.2, false, rnd); b.box(4.4, 1.2, 1.6, m.plinth, dx, 0, z0 + 0.8); }
    // office cube on the left corner
    b.box(7, 6, 6, m.panel, cx - W / 2 + 3.6, 0, z0 + 0.5); for (const fl of [0, 1]) b.box(6.4, 1.3, 0.05, m.glass, cx - W / 2 + 3.6, 1.2 + fl * 3, z0 + 3.52);
    sign(pick(rnd, FIRMS), '', Math.min(9, W - 2), 1.1, cx + 2, H - 1.4, z0 + 0.06);
    b.plane(W, 10, m.asphalt2, cx, 0.025, z0 + 5);
    for (let k = 0; k < 3; k++) put(root, 'wooden_crate_01', null, cx + W / 2 - 1.5, 0.02 + k * 0.36, z0 + 2.5, rnd(), 1);
    put(root, 'Barrel_02', 'Barrel_02', cx + W / 2 - 3, 0.02, z0 + 1.2, 0, 1); put(root, 'Barrel_02', 'Barrel_02', cx + W / 2 - 3.6, 0.02, z0 + 1.4, 0, 1);
    if (rnd() < 0.6) { b.box(6, 2.6, 2.4, pick(rnd, t.cont), cx + W / 2 - 4, 0.02, z0 + 7, 0); }
  } else if (type === 'office') {
    const W = Math.min(w - 4, 22), D = 14, fl = 3 + Math.floor(rnd() * 3), hf = 3.5, H = fl * hf + 0.6, z0 = zf - 12, band = rnd() < 0.5 ? m.panel : m.stucco('#e6e7e9');
    b.box(W, H, D, band, cx, 0, z0 - D / 2);
    for (let f = 0; f < fl; f++) {
      const g = nightWins && rnd() < 0.5 ? m.glassLitB[winBucket(rnd())] : m.glass;
      b.box(W + 0.04, 1.9, D + 0.04, g, cx, 0.6 + f * hf + 0.8, z0 - D / 2);
      for (let k = 0; k <= Math.round(W / 1.6); k++) b.box(0.06, 1.9, 0.1, m.alu, cx - W / 2 + k * W / Math.round(W / 1.6), 0.6 + f * hf + 0.8, z0 + 0.03);
    }
    b.box(W + 0.3, 0.5, D + 0.3, t.anth, cx, H, z0 - D / 2);
    b.box(5, 0.25, 2.6, t.anth, cx, 3.2, z0 + 1.3); b.box(2.4, 2.5, 0.06, m.shopGlass, cx, 0.6, z0 + 0.05);
    const [n, s] = pick(rnd, OFFICES); sign(n, s, 6, 0.9, cx + W / 2 - 3.5, H - 0.6, z0 + 0.06);
    b.plane(W + 2, 11, m.asphalt2, cx, 0.025, z0 + 5.5); parkRow(cx - W / 2, cx + W / 2, z0 + 4.2);
    for (const sx of [-1, 1]) put(root, 'planter_box_02', 'planter_box_02', cx + sx * 3.4, 0.03, z0 + 0.8, 0, 1.2);
  } else if (type === 'retail') {
    const W = w - 4, D = 18, H = 6.5, z0 = zf - 16, col = pick(rnd, ['#2f6fdc', '#c23b22', '#2b8a4b', '#e08a1e']);
    b.box(W, H, D, m.panel, cx, 0, z0 - D / 2); b.box(W + 0.4, 0.6, D + 0.4, m.tin, cx, H, z0 - D / 2);
    b.box(W * 0.5, 3.6, 0.06, m.shopGlass, cx - W * 0.15, 0.1, z0 + 0.04);
    b.box(W + 0.5, 1.3, 0.2, new THREE.MeshStandardMaterial({ color: col, roughness: 0.4 }), cx, H - 1.3, z0 + 0.12);
    const [n, s] = pick(rnd, SHOPS); sign(n, s, Math.min(12, W - 3), 1.1, cx, H - 0.7, z0 + 0.24, col);
    b.box(6, 0.2, 3, t.anth, cx - W * 0.15, 3.8, z0 + 1.5);
    b.plane(W + 2, 15, m.asphalt2, cx, 0.025, z0 + 7.5); parkRow(cx - W / 2, cx + W / 2, z0 + 6); parkRow(cx - W / 2, cx + W / 2, z0 + 12);
    put(root, 'metal_trash_can', 'metal_trash_can', cx - W * 0.15 + 4, 0.02, z0 + 1, 0);
  } else if (type === 'fuel') {
    const z0 = zf - 6, red = new THREE.MeshStandardMaterial({ color: '#d0451b', roughness: 0.4 });
    b.plane(w, 18, m.asphalt, cx, 0.02, zf - 9);
    for (const sx of [-5, 5]) for (const sz of [-2.5, 2.5]) b.box(0.5, 5, 0.5, m.white, cx + sx, 0, z0 + sz);
    b.box(14, 0.9, 9, m.white, cx, 5, z0); b.box(14.1, 0.5, 9.1, red, cx, 5.25, z0);
    for (let k = 0; k < 6; k++) b.box(0.8, 0.05, 0.8, m.bulbOn, cx - 5 + k * 2, 4.98, z0);
    for (const sx of [-2.5, 2.5]) { b.box(1.2, 0.25, 4, m.plinth, cx + sx, 0, z0); b.box(0.8, 1.8, 0.5, m.white, cx + sx, 0.25, z0); b.box(0.82, 0.3, 0.52, red, cx + sx, 1.6, z0); }
    b.box(12, 4, 7, m.white, cx, 0, z0 - 10); b.box(10, 2.5, 0.06, m.shopGlass, cx, 0.3, z0 - 6.47); b.box(12.2, 0.6, 7.2, red, cx, 4, z0 - 10);
    sign('Vulkán', 'Üzemanyag · Shop · Autómosó', 6, 1.1, cx, 4.3, z0 - 6.28, '#d0451b');
    b.box(1.6, 6, 0.5, red, x + w - 1.5, 0, zf - 1); sign('Vulkán', '95 · Diesel', 1.4, 2.4, x + w - 1.5, 3.6, zf - 0.74, '#d0451b');
    park.push([cx - 4.4, 0.02, z0, -Math.PI / 2], [cx + 4.4, 0.02, z0, Math.PI / 2]);
    const l = new THREE.PointLight('#ffffff', 0, 20, 1.3); l.position.set(cx, 4.6, z0); root.add(l); lights.push({ l, max: 30 });
  } else { // a fenced storage yard with containers
    const z0 = zf - 2, D = 18;
    b.plane(w - 2, D, m.asphalt2, cx, 0.025, z0 - D / 2);
    chainFence(b, [[x + 1, z0], [x + 1, z0 - D], [x + w - 1, z0 - D], [x + w - 1, z0], [cx + 3, z0]], 2.2); chainFence(b, [[cx - 3, z0], [x + 1, z0]], 2.2);
    for (let k = 0; k < Math.floor((w - 4) / 6.5); k++) {
      const px = x + 4.5 + k * 6.5;
      b.box(2.44, 2.6, 6.06, pick(rnd, t.cont), px, 0.02, z0 - D + 4); if (rnd() < 0.5) b.box(2.44, 2.6, 6.06, pick(rnd, t.cont), px, 2.62, z0 - D + 4);
    }
    for (let k = 0; k < 4; k++) put(root, 'Barrel_01', 'Barrel_01', cx - 2 + k * 0.7, 0.02, z0 - 4, rnd() * 6, 0.9);
    sign(pick(rnd, FIRMS), 'Telephely', 3, 0.7, cx + 4.5, 1.6, z0 + 0.05);
  }
  return park;
}

// A row of business plots from xFrom to xTo along a street whose kerb is at zf (fronts face +z).
export function bizRow(root, b, xFrom, xTo, zf, rnd, nightWins, lights, types = ['warehouse', 'office', 'retail', 'yard', 'warehouse']) {
  const park = []; let x = xFrom, used = new Set();
  while (x < xTo - 14) {
    let type = pick(rnd, types); if (type === 'fuel' && used.has('fuel')) type = 'office'; used.add(type);
    const w = type === 'fuel' ? 22 : type === 'yard' ? 22 + Math.floor(rnd() * 8) : type === 'office' ? 24 + Math.floor(rnd() * 6) : 28 + Math.floor(rnd() * 10);
    if (x + w > xTo + 6) break;
    park.push(...bizBuilding(root, b, x, w, zf, type, rnd, nightWins, lights));
    x += w + 2 + rnd() * 3;
  }
  return park;
}

// Halls and sheds far behind, to close the horizon: lower toward the front, with skylights, window bands and doors,
// a row of trees in front of them.
export function backdrop(b, xFrom, xTo, zBack, rnd, root) {
  const m = mats(), t = tmats(); let x = xFrom;
  const cols = ['#c9ced3', '#b8c0c8', '#d6d2c8', '#a9b4ae', '#c7b9a6'];
  while (x < xTo) {
    const w = 22 + rnd() * 22, d = 18 + rnd() * 16, h = 6 + rnd() * 5, z = zBack - 8 - rnd() * 10 - d / 2;
    const mat = rnd() < 0.6 ? pbr0(m, cols[Math.floor(rnd() * cols.length)]) : m.panel;
    b.box(w, h, d, mat, x + w / 2, 0, z);
    if (rnd() < 0.5) prism(b, w + 0.3, d + 0.3, 1.4, m.tin, x + w / 2, h, z); else b.box(w + 0.3, 0.4, d + 0.3, t.anth, x + w / 2, h, z);
    b.box(w - 2, 0.9, 0.06, m.glass, x + w / 2, h - 1.8, z + d / 2 + 0.02); // window band
    for (let k = 0; k < Math.floor(w / 9); k++) shutter(b, x + 4 + k * 9, z + d / 2 + 0.05, 4, 4.2, false, rnd);
    if (root && rnd() < 0.7) tree(root, x + w + 2, zBack - 4, rnd, 1.2);
    x += w + 5 + rnd() * 8;
  }
}
const pbrCache = {};
function pbr0(m, col) { return pbrCache[col] ||= m.corrugatedTint ? m.corrugatedTint(col) : m.corrugated; }

// Builds something facing +z at z = 0 in its own group, then turns it round to face -z with its front at zLine.
// fn(b, group) returns place lists; mirror() maps such places into the scene.
export function across(root, zLine, fn) {
  const g = new THREE.Group(), bb = new Bld(); const out = fn(bb, g); bb.build(g);
  g.rotation.y = Math.PI; g.position.z = zLine; root.add(g);
  const map = p => [-p[0], p[1], zLine - p[2], (p[3] || 0) + Math.PI, p[4]];
  return Array.isArray(out) ? out.map(map) : out;
}
