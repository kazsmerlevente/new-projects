// Places in 3D: the street of the rented flat, a garage row, a lot with an office, a seller's home, the workshop.
// Real-scale (metres), PBR textures and props from Poly Haven (CC0), no people.
// spec: { kind: home|garage|lot|seller|shop, slots, office, builtOffice, dealer, company, cars[], car, ownCar, listingId, seed, urban, nowYear }
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildCar, disposeCar } from './cars3d.js';
import { generateCar, makeRng, value } from '../sim/cars.js';
import { tmats, groundText, bush, conifer, hedge, tree, cityRow, panelBlock, suburbHouse, HOUSE_TYPES, bizRow, bizBuilding, backdrop, across } from './town3d.js';
import { pbr, uvBox, put } from './assets.js';

// ---------- materials ----------
const M = {};
export function mats() {
  if (M.asphalt) return M;
  Object.assign(M, {
    asphalt: pbr('asphalt_02', { size: 5 }), asphalt2: pbr('asphalt_04', { size: 4 }),
    pavers: pbr('concrete_pavers', { size: 1.6 }), curb: pbr('concrete_wall_008', { size: 1.5, color: '#d4d2cc' }),
    grass: pbr('leafy_grass', { size: 2.5, color: '#a9c98a' }), garageFloor: pbr('concrete_floor_02', { size: 3, color: '#b8b4ac' }), concFloor: pbr('concrete_floor_02', { size: 3 }),
    stucco: c => pbr('white_stucco', { size: 3, color: c }), yellow: pbr('yellow_plaster', { size: 3 }),
    trim: pbr('white_stucco', { size: 2, color: '#f1ece2' }), plinth: pbr('concrete_wall_008', { size: 2, color: '#9b968c' }),
    tiles: pbr('clay_roof_tiles_02', { size: 2 }), corrugated: pbr('corrugated_iron_02', { size: 2, metal: true, color: '#c9ced3' }),
    container: pbr('container_side', { size: 2.4 }), shutter: pbr('painted_metal_shutter', { size: 2 }),
    brick: pbr('brick_wall_02', { size: 2 }), panel: pbr('rectangular_facade_tiles', { size: 3, color: '#d8dbe0' }),
    concWall: pbr('concrete_wall_008', { size: 2.5 }),
    corrugatedTint: c => pbr('corrugated_iron_02', { size: 2, metal: true, color: c }),
    tin: new THREE.MeshStandardMaterial({ color: '#5a6066', roughness: 0.55, metalness: 0.6 }),
    frame: new THREE.MeshStandardMaterial({ color: '#efeee9', roughness: 0.45 }),
    frameWood: new THREE.MeshStandardMaterial({ color: '#5b3b26', roughness: 0.6 }),
    iron: new THREE.MeshStandardMaterial({ color: '#1c1d20', roughness: 0.45, metalness: 0.7 }),
    steel: new THREE.MeshStandardMaterial({ color: '#a7adb4', roughness: 0.35, metalness: 0.9 }),
    galv: new THREE.MeshStandardMaterial({ color: '#b9bec4', roughness: 0.5, metalness: 0.85 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#1b2229', roughness: 0.04, metalness: 0.2, clearcoat: 1, envMapIntensity: 1.4 }),
    glassLit: new THREE.MeshStandardMaterial({ color: '#2a2418', emissive: '#ffcf8a', emissiveIntensity: 0, roughness: 0.15 }),
    // flats lit in the evening go dark one by one (see WIN_OFF); the last one is a dim warm night light that stays on
    glassLitB: [0, 1, 2, 3, 4, 5, 6, 7].map(i => new THREE.MeshStandardMaterial({ color: '#2a2418', emissive: i === 7 ? '#ff9c52' : '#ffcf8a', emissiveIntensity: 0, roughness: 0.15 })),
    shopGlass: new THREE.MeshPhysicalMaterial({ color: '#1d242c', roughness: 0.03, metalness: 0.2, clearcoat: 1, envMapIntensity: 1.6 }),
    door: new THREE.MeshStandardMaterial({ color: '#4a2f1e', roughness: 0.55 }),
    dark: new THREE.MeshStandardMaterial({ color: '#0d0e10', roughness: 0.9 }),
    white: new THREE.MeshStandardMaterial({ color: '#f4f4f0', roughness: 0.5 }),
    showFloor: new THREE.MeshPhysicalMaterial({ color: '#e9e7e2', roughness: 0.12, clearcoat: 0.6 }),
    clearGlass: new THREE.MeshPhysicalMaterial({ color: '#dfe9ef', roughness: 0.02, metalness: 0, transparent: true, opacity: 0.22, envMapIntensity: 1.4, depthWrite: false }),
    alu: new THREE.MeshStandardMaterial({ color: '#c7ccd1', roughness: 0.35, metalness: 0.9 }),
    bulbOn: new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 1.6 }),
    paint: new THREE.MeshStandardMaterial({ color: '#f2f0e6', roughness: 0.6 }),
    yellowPaint: new THREE.MeshStandardMaterial({ color: '#e8c33a', roughness: 0.6 }),
    bulb: new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff3d6', emissiveIntensity: 0 }),
    red: new THREE.MeshStandardMaterial({ color: '#a8261d', roughness: 0.5, metalness: 0.3 }),
    blueLift: new THREE.MeshStandardMaterial({ color: '#2759a8', roughness: 0.4, metalness: 0.4 }),
    chain: chainLinkMat(),
  });
  return M;
}
function chainLinkMat() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.strokeStyle = '#fff'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, 32); g.lineTo(32, 0); g.lineTo(64, 32); g.lineTo(32, 64); g.closePath(); g.stroke();
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 0.06, 1 / 0.06);
  return new THREE.MeshStandardMaterial({ color: '#9da3a9', alphaMap: t, transparent: false, alphaTest: 0.4, side: THREE.DoubleSide, metalness: 0.8, roughness: 0.45 });
}

// ---------- geometry builder: collects pieces per material and merges them ----------
export class Bld {
  constructor() { this.map = new Map(); }
  add(geo, mat) { uvBox(geo); const g = geo.index ? geo.toNonIndexed() : geo; if (!g.attributes.uv) return; (this.map.get(mat) || this.map.set(mat, []).get(mat)).push(g); return g; }
  box(w, h, d, mat, x, y, z, ry = 0, rx = 0) { const g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); g.translate(x, y + h / 2, z); return this.add(g, mat); }
  cyl(r, h, mat, x, y, z, seg = 10) { const g = new THREE.CylinderGeometry(r, r, h, seg); g.translate(x, y + h / 2, z); return this.add(g, mat); }
  plane(w, d, mat, x, y, z) { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); g.translate(x, y, z); return this.add(g, mat); }
  build(parent, opts = {}) {
    for (const [m, gs] of this.map) {
      const geo = mergeGeometries(gs, false); if (!geo) continue;
      const mesh = new THREE.Mesh(geo, m); mesh.castShadow = opts.shadow !== false; mesh.receiveShadow = true; mesh.userData.solid = opts.solid !== false; parent.add(mesh);
    }
    this.map.clear();
  }
}
export function prism(b, W, D, h, mat, x, y, z) { // ridge roof along x
  const g = new THREE.BufferGeometry(), hw = W / 2, hd = D / 2;
  const v = [[-hw, 0, hd], [hw, 0, hd], [hw, h, 0], [-hw, 0, hd], [hw, h, 0], [-hw, h, 0], [hw, 0, -hd], [-hw, 0, -hd], [-hw, h, 0], [hw, 0, -hd], [-hw, h, 0], [hw, h, 0], [-hw, 0, -hd], [-hw, 0, hd], [-hw, h, 0], [hw, 0, hd], [hw, 0, -hd], [hw, h, 0]];
  g.setAttribute('position', new THREE.Float32BufferAttribute(v.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(v.length * 2).fill(0), 2));
  g.computeVertexNormals(); g.translate(x, y, z); b.add(g, mat);
}
export function hipRoof(b, W, D, h, mat, x, y, z) {
  const hw = W / 2, hd = D / 2, r = Math.max(0, hw - hd);
  const A = [-hw, 0, hd], B = [hw, 0, hd], C = [hw, 0, -hd], Dd = [-hw, 0, -hd], R1 = [-r, h, 0], R2 = [r, h, 0];
  const v = [A, B, R2, A, R2, R1, C, Dd, R1, C, R1, R2, Dd, A, R1, B, C, R2];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(v.length * 2).fill(0), 2));
  g.computeVertexNormals(); g.translate(x, y, z); b.add(g, mat);
}

// ---------- signs ----------
const BRAND_COL = { volkner: '#0f2f6b', skodia: '#0e6b3a', opal: '#20252c', fordan: '#16306d', suzuka: '#16357a', toyoda: '#8c1218', renaud: '#2a2a2a', dacio: '#2f3b45', peugo: '#141b33', fiato: '#7d1420', hyundo: '#0e2b52', kiara: '#1b1b1f', hondo: '#2a2d31', mazdo: '#3a3a3e', bavarra: '#0c4c8c', mercedor: '#1c1f24', audex: '#1a1a1a', teslo: '#2a0c0e', citroan: '#8a1420', seato: '#2a2a2a', nissano: '#3a3a3e', volvar: '#14284b', minni: '#141414', alfa: '#7a1018', jeepo: '#2d3a26', landrovar: '#0f3b2a', lexor: '#1c1c1c', porscha: '#2a2420', mgx: '#7a1a1a', byda: '#1f3f6b' };
const brandMats = {};
function brandMat(col) { return brandMats[col] ||= new THREE.MeshStandardMaterial({ color: col, roughness: 0.35, metalness: 0.3 }); }
export function textSign(text, sub, w = 4, h = 1, bg = '#141416') {
  const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w);
  const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
  const grd = g.createLinearGradient(0, 0, c.width, 0); grd.addColorStop(0, '#FF7A1A'); grd.addColorStop(1, '#FF9F4A');
  g.fillStyle = grd; g.fillRect(0, c.height - c.height * 0.08, c.width, c.height * 0.08);
  g.fillStyle = '#FF9F4A'; g.textAlign = 'center'; g.textBaseline = 'middle';
  let fs = c.height * (sub ? 0.4 : 0.52); const font = s => `700 ${s}px "Space Grotesk", "Arial Black", sans-serif`; g.font = font(fs);
  while (g.measureText(text).width > c.width * 0.9) { fs *= 0.92; g.font = font(fs); }
  g.fillText(text, c.width / 2, c.height * (sub ? 0.38 : 0.47));
  if (sub) { g.fillStyle = '#ffffff'; g.font = `600 ${c.height * 0.16}px Barlow, Arial, sans-serif`; g.fillText(sub, c.width / 2, c.height * 0.72); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.25, roughness: 0.4 });
}
function plate(text, w = 0.5, h = 0.11) { // street name plate / house number style
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); const g = c.getContext('2d');
  g.fillStyle = '#1c3f8f'; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(8, 8, c.width - 16, c.height - 16);
  g.fillStyle = '#fff'; g.font = `600 ${c.height * 0.5}px Barlow, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, c.width / 2, c.height / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.4 });
}

// ---------- building blocks ----------
export const PLASTER = ['#e7d3a5', '#d9c6a8', '#c9b79a', '#e3d9c6', '#cdb08a', '#d8c9b6', '#bfae96', '#e2c9a0', '#c7c2b6'];
// An old Budapest apartment block (bérház). Facade faces +z at z = z0, from x0 to x0 + W.
// Lit flats at night. Bucket i goes dark at WIN_OFF[i] (hours after 18:00: 4 = 22:00, 6.5 = 0:30); bucket 6 is a night
// owl until 2:00, bucket 7 a dim night light all night. Buckets 0–2 are early risers: lit again from 5:30.
const WIN_OFF = [4, 4.5, 5, 5.5, 6, 6.5, 8, 99];
const WIN_SHARE = [0.16, 0.16, 0.15, 0.14, 0.12, 0.10, 0.025, 0.145];
export function winBucket(r) { for (let i = 0; i < WIN_SHARE.length; i++) { r -= WIN_SHARE[i]; if (r < 0) return i; } return 0; }
export function tenement(root, b, x0, z0, W, floors, rnd, nightWins) {
  const m = mats(), wall = m.stucco(PLASTER[Math.floor(rnd() * PLASTER.length)]);
  const h0 = 4.4, hf = 3.6, H = h0 + floors * hf, D = 14, fr = rnd() < 0.5 ? m.frame : m.frameWood;
  const bays = Math.max(3, Math.round(W / 3.3)), bw = W / bays, cx = x0 + W / 2, gate = Math.floor(bays / 2);
  b.box(W, H, D - 0.3, wall, cx, 0, z0 - 0.3 - (D - 0.3) / 2); // body behind the facade layer
  // ground floor: rusticated stone look, gateway, shop windows / barred windows
  b.box(W, 0.7, 0.32, m.plinth, cx, 0, z0 - 0.14);
  for (let k = 0; k < bays; k++) {
    const x = x0 + (k + 0.5) * bw;
    if (k === gate) {
      b.box(2.7, 3.7, 0.1, m.dark, x, 0.0, z0 - 0.26);
      for (const s of [-1, 1]) { b.box(1.24, 3.5, 0.08, m.door, x + s * 0.63, 0.1, z0 - 0.2); for (let j = 0; j < 3; j++) b.box(0.9, 0.85, 0.05, m.door, x + s * 0.63, 0.35 + j * 1.05, z0 - 0.14); b.box(0.04, 0.3, 0.06, m.steel, x + s * 0.08, 1.4, z0 - 0.12); }
      b.box(2.9, 0.35, 0.36, m.trim, x, 3.65, z0 - 0.15);
      b.box(0.6, 0.25, 0.03, m.frame, x + 1.7, 2.3, z0 + 0.02);
    } else if (rnd() < 0.55) { // a shop window
      b.box(bw - 0.9, 2.9, 0.05, m.shopGlass, x, 0.75, z0 - 0.3); b.box(bw - 0.9, 0.08, 0.1, m.iron, x, 0.7, z0 - 0.28); b.box(bw - 0.9, 0.08, 0.1, m.iron, x, 3.62, z0 - 0.28);
      b.box(0.08, 2.9, 0.1, m.iron, x, 0.75, z0 - 0.28);
      b.box(bw - 0.7, 0.55, 0.12, m.dark, x, 3.75, z0 - 0.05);
    } else {
      b.box(1.3, 2.0, 0.05, m.glass, x, 1.5, z0 - 0.3);
      for (let j = 0; j < 7; j++) b.cyl(0.015, 2.0, m.iron, x - 0.6 + j * 0.2, 1.5, z0 - 0.12, 5);
      b.box(1.5, 0.08, 0.3, m.trim, x, 1.45, z0);
    }
  }
  // ground floor piers + bands
  for (let k = 0; k <= bays; k++) b.box(0.45, h0, 0.3, m.trim, x0 + k * bw, 0, z0 - 0.15);
  for (let k = 0; k <= bays; k++) for (let y = 0.9; y < h0 - 0.5; y += 0.55) b.box(0.5, 0.04, 0.33, m.plinth, x0 + k * bw, y, z0 - 0.15);
  b.box(W + 0.1, 0.4, 0.45, m.trim, cx, h0 - 0.4, z0 - 0.1);
  // upper floors: a 0.3 m thick facade layer with real window recesses
  for (let f = 0; f < floors; f++) {
    const y0 = h0 + f * hf, wh = f === 0 ? 2.3 : 2.1, ww = 1.3, sill = 0.85, top = y0 + sill + wh;
    b.box(W, sill, 0.3, wall, cx, y0, z0 - 0.15);
    b.box(W, hf - sill - wh, 0.3, wall, cx, top, z0 - 0.15);
    for (let k = 0; k <= bays; k++) { const xl = k === 0 ? x0 : x0 + (k - 0.5) * bw + ww / 2, xr = k === bays ? x0 + W : x0 + (k + 0.5) * bw - ww / 2; if (xr > xl) b.box(xr - xl, wh, 0.3, wall, (xl + xr) / 2, y0 + sill, z0 - 0.15); }
    for (let k = 0; k < bays; k++) {
      const x = x0 + (k + 0.5) * bw, lit = rnd() < 0.35;
      b.box(ww, wh, 0.04, lit ? m.glassLitB[winBucket(rnd())] : m.glass, x, y0 + sill, z0 - 0.26);
      if (lit) nightWins.count++;
      // frame: outer, mullion, transom
      b.box(ww, 0.07, 0.08, fr, x, y0 + sill, z0 - 0.22); b.box(ww, 0.07, 0.08, fr, x, top - 0.07, z0 - 0.22);
      b.box(0.07, wh, 0.08, fr, x - ww / 2 + 0.035, y0 + sill, z0 - 0.22); b.box(0.07, wh, 0.08, fr, x + ww / 2 - 0.035, y0 + sill, z0 - 0.22);
      b.box(0.06, wh * 0.7, 0.07, fr, x, y0 + sill, z0 - 0.22); b.box(ww, 0.06, 0.07, fr, x, y0 + sill + wh * 0.7, z0 - 0.22);
      // sill and decorated lintel
      b.box(ww + 0.3, 0.07, 0.22, m.trim, x, y0 + sill - 0.07, z0 + 0.03);
      b.box(ww + 0.25, 0.08, 0.06, m.trim, x, y0 + sill - 0.22, z0 + 0.01);
      if (f === 0) { b.box(ww + 0.5, 0.18, 0.16, m.trim, x, top + 0.05, z0 + 0.03); b.box(ww + 0.3, 0.3, 0.1, m.trim, x, top + 0.23, z0); b.box(ww + 0.6, 0.1, 0.2, m.trim, x, top + 0.53, z0 + 0.04); }
      else b.box(ww + 0.35, 0.16, 0.12, m.trim, x, top + 0.06, z0 + 0.02);
      for (const s of [-1, 1]) b.box(0.12, wh, 0.05, m.trim, x + s * (ww / 2 + 0.08), y0 + sill, z0 + 0.01);
    }
    b.box(W, 0.22, 0.2, m.trim, cx, y0 - 0.02, z0 + 0.04); // floor band
    // balconies on the first floor
    if (f === 0 || (f === 2 && rnd() < 0.5)) for (const k of [gate - 1, gate + 1]) {
      if (k < 0 || k >= bays) continue;
      const x = x0 + (k + 0.5) * bw, by = y0 + 0.02;
      b.box(ww + 1.1, 0.16, 1.0, m.trim, x, by, z0 + 0.5);
      for (const s of [-1, 1]) b.box(0.18, 0.45, 0.8, m.trim, x + s * (ww / 2 + 0.3), by - 0.45, z0 + 0.4);
      b.box(ww + 1.1, 0.04, 0.04, m.iron, x, by + 1.0, z0 + 0.98); b.box(0.04, 0.04, 1.0, m.iron, x - (ww + 1.1) / 2, by + 1.0, z0 + 0.5); b.box(0.04, 0.04, 1.0, m.iron, x + (ww + 1.1) / 2, by + 1.0, z0 + 0.5);
      for (let j = 0; j <= 16; j++) b.cyl(0.012, 0.85, m.iron, x - (ww + 1.0) / 2 + j * (ww + 1.0) / 16, by + 0.16, z0 + 0.97, 4);
    }
  }
  // main cornice, attic and roof
  b.box(W + 0.2, 0.25, 0.5, m.trim, cx, H - 0.05, z0 + 0.1); b.box(W + 0.4, 0.35, 0.75, m.trim, cx, H + 0.2, z0 + 0.2);
  for (let k = 0; k < bays * 3; k++) b.box(0.12, 0.18, 0.3, m.trim, x0 + (k + 0.5) * W / (bays * 3), H - 0.22, z0 + 0.15);
  b.box(W, 0.6, 0.35, wall, cx, H + 0.55, z0 - 0.05);
  prism(b, W, D, 3.4, m.tin, cx, H + 0.55, z0 - D / 2);
  for (let k = 0; k < Math.max(2, Math.round(W / 8)); k++) b.box(0.7, 1.6, 0.5, m.brick, x0 + 2 + k * (W - 4) / Math.max(1, Math.round(W / 8) - 1), H + 2.2, z0 - D / 2 - 1.5 + rnd());
  b.box(W, 0.12, 0.12, m.tin, cx, H + 0.53, z0 + 0.55); // gutter
  return H;
}
// A simple family house with a hipped tile roof, centred at x, facing +z with its front at z.
function familyHouse(b, x, z, w, d, rnd) {
  const m = mats(), wall = m.stucco(['#efe4cf', '#e6d6b9', '#dfe2d9', '#f0dfd0', '#e9e0c9'][Math.floor(rnd() * 5)]), h = 3.1;
  b.box(w, 0.5, d, m.plinth, x, 0, z - d / 2);
  b.box(w, h - 0.5, d, wall, x, 0.5, z - d / 2);
  for (const [dx, ww, hh, yy] of [[-w / 4, 1.5, 1.5, 0.95], [w / 4 - 0.3, 1.5, 1.5, 0.95]]) {
    b.box(ww, hh, 0.05, m.glass, x + dx, yy, z + 0.01); b.box(ww + 0.12, 0.06, 0.1, m.frame, x + dx, yy, z + 0.03); b.box(ww + 0.12, 0.06, 0.1, m.frame, x + dx, yy + hh, z + 0.03);
    for (const s of [-1, 1]) b.box(0.06, hh, 0.1, m.frame, x + dx + s * ww / 2, yy, z + 0.03);
    b.box(0.06, hh, 0.08, m.frame, x + dx, yy, z + 0.03);
    b.box(ww + 0.2, 0.22, 0.2, m.white, x + dx, yy + hh + 0.06, z + 0.08); // roller blind box
    b.box(ww + 0.25, 0.06, 0.25, m.trim, x + dx, yy - 0.06, z + 0.1);
  }
  b.box(1.0, 2.1, 0.06, m.door, x + 0.2, 0.5, z + 0.02); b.box(1.6, 0.12, 1.2, m.trim, x + 0.2, 0.38, z + 0.6); b.box(1.6, 0.38, 1.2, m.plinth, x + 0.2, 0, z + 0.6);
  hipRoof(b, w + 0.9, d + 0.9, 2.6, m.tiles, x, h, z - d / 2);
  b.box(w + 0.9, 0.12, 0.12, m.tin, x, h - 0.05, z + 0.45);
  b.box(0.55, 1.4, 0.55, m.brick, x + w / 4, h + 1.2, z - d / 2 - 0.6);
}
function treePit(b, x, z) { const m = mats(); b.box(1.2, 0.04, 1.2, m.iron, x, 0.11, z); }
// A street lamp: the lantern (3.1–3.5 m) glows after dark and throws a warm pool of light on the pavement and the road.
let glowTex = null;
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,225,170,1)'); r.addColorStop(0.25, 'rgba(255,200,130,.55)'); r.addColorStop(1, 'rgba(255,180,100,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64); glowTex = new THREE.CanvasTexture(c); glowTex.colorSpace = THREE.SRGBColorSpace; return glowTex;
}
function streetLamp(root, x, z, ry, lights) {
  put(root, 'street_lamp_01', null, x, 0.12, z, ry);
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.24), mats().bulb); core.position.set(x, 3.45, z); core.userData.noShadow = true; root.add(core);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.set(2.2, 2.2, 1); halo.position.set(x, 3.45, z); root.add(halo);
  const l = new THREE.SpotLight('#ffcf8c', 0, 24, 1.2, 0.65, 1.3); l.position.set(x, 3.3, z); l.target.position.set(x, 0, z); root.add(l, l.target);
  lights.push({ l, max: 60, glow: halo.material });
}
// A tall city street light: an 8.5 m mast with an arm reaching over the road and a wide, bright light that lights the whole
// street, facades included. dir: +1 if the road is toward +z from the mast, -1 if toward -z.
function tallLamp(root, x, z, dir, lights) {
  const m = mats(), H = 8.5, A = 2.2, g = new THREE.Group();
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.15, H, 12), m.galv); mast.position.set(x, H / 2 + 0.12, z);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.6, 12), m.galv); foot.position.set(x, 0.42, z);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, A, 8), m.galv); arm.rotation.x = Math.PI / 2 - dir * 0.12; arm.position.set(x, H + 0.05, z + dir * A / 2);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.95), m.galv); head.position.set(x, H + 0.12, z + dir * (A + 0.2));
  const lens = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.03, 0.8), m.bulb); lens.position.set(x, H + 0.04, z + dir * (A + 0.2)); lens.userData.noShadow = true;
  g.add(mast, foot, arm, head, lens); root.add(g);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.set(3.4, 3.4, 1); halo.position.set(x, H - 0.1, z + dir * (A + 0.2)); root.add(halo);
  // a cone of about 100 degrees: a lit band on the road and the pavement under each mast, with dimmer stretches between them
  const l = new THREE.SpotLight('#ffdcae', 0, 34, 0.9, 0.3, 1.5); l.position.set(x, H - 0.05, z + dir * (A + 0.2)); l.target.position.set(x, 0, z + dir * 4.5); root.add(l, l.target);
  lights.push({ l, max: 115, glow: halo.material });
}
export function chainFence(b, pts, h = 2) {
  const m = mats();
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], len = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(z1 - z0, x1 - x0);
    const g = new THREE.PlaneGeometry(len, h - 0.1); g.rotateY(-a); g.translate((x0 + x1) / 2, h / 2, (z0 + z1) / 2); b.add(g, m.chain);
    const n = Math.max(1, Math.round(len / 2.5));
    for (let k = 0; k <= n; k++) b.cyl(0.03, h + 0.05, m.galv, x0 + (x1 - x0) * k / n, 0, z0 + (z1 - z0) * k / n, 8);
    const top = new THREE.CylinderGeometry(0.02, 0.02, len, 6); top.rotateZ(Math.PI / 2); top.rotateY(-a); top.translate((x0 + x1) / 2, h, (z0 + z1) / 2); b.add(top, m.galv);
  }
}


// A roller shutter in an opening of width w and height h, facing +z (dir 1) or -z (dir -1).
const SHUT = ['#c9ccd0', '#8f9aa6', '#a3876a', '#6f7c70'];
export function shutter(b, x, z, w, h, open, rnd, dir = 1) {
  const m = mats(), col = SHUT[Math.floor(rnd() * SHUT.length)], sm = pbr('painted_metal_shutter', { size: 2, color: col });
  if (!open) b.box(w, h, 0.05, sm, x, 0, z - dir * 0.05);
  b.box(w + 0.16, 0.38, 0.36, m.galv, x, h, z - dir * 0.12);
  for (const s of [-1, 1]) b.box(0.07, h, 0.1, m.galv, x + s * (w / 2 + 0.03), 0, z - dir * 0.05);
  if (!open) b.box(0.3, 0.05, 0.06, m.steel, x, 0.35, z + dir * 0.0);
}

// Parked strangers' cars: deterministic per place. lvl 1: a newer car, 2: a new and expensive one (a rich house, a manager).
function strangerCar(rnd, nowYear, lvl = 0) {
  const seed = Math.floor(rnd() * 1e9);
  let c = generateCar(makeRng(seed), nowYear);
  if (lvl) {
    let best = null, bv = -1;
    for (let k = 0; k < (lvl > 1 ? 7 : 3); k++) {
      const r2 = makeRng(seed + k * 7717), x = generateCar(r2, nowYear, { year: nowYear - Math.floor(r2() * (lvl > 1 ? 4 : 9)) }), v = value(x, nowYear);
      if (v > bv) { best = x; bv = v; }
    }
    c = best;
  }
  c.id = 'x' + seed; c.faults.forEach(f => (f.known = true)); return c;
}

// ---------- scenes ----------
export function buildScene(spec) {
  const m = mats();
  const root = new THREE.Group(), lights = [], slots = [], picks = [], b = new Bld();
  const rnd = makeRng((spec.seed || 7) * 7919 + spec.kind.length);
  const nightWins = { count: 0 };
  let focus = { target: [0, 2, 0], dist: 22, theta: 0.5, phi: 1.05 }, bounds = 40, maxDist = 0;
  const others = [];
  let arrive = null; // where the car the player came with stands
  const nowYear = spec.nowYear;

  const street = (zFront, zBack, x0, x1) => { // sidewalk at zFront.., road, far sidewalk; returns lane z values
    const L = x1 - x0, cx = (x0 + x1) / 2;
    b.plane(L, 3.2, m.pavers, cx, 0.13, zFront + 1.6); b.box(L, 0.13, 0.25, m.curb, cx, 0, zFront + 3.3);
    b.plane(L, zBack - zFront - 6.9, m.asphalt, cx, 0.0, (zFront + zBack) / 2);
    b.box(L, 0.13, 0.25, m.curb, cx, 0, zBack - 3.3); b.plane(L, 3.2, m.pavers, cx, 0.13, zBack - 1.6);
    const mid = (zFront + zBack) / 2;
    for (let x = x0 + 1; x < x1 - 2; x += 6) b.plane(3, 0.13, m.white, x + 1.5, 0.012, mid);
    const spots = []; // parking bays: the middle between two painted lines
    for (let x = x0 + 4; x < x1; x += 5.6) { b.plane(0.1, 2.1, m.white, x, 0.012, zFront + 4.5); b.plane(0.1, 2.1, m.white, x, 0.012, zBack - 4.5); if (x + 5.6 < x1) spots.push(x + 2.8); }
    return { near: zFront + 4.5, far: zBack - 4.5, spots };
  };
  const parked = (x, z, lvl) => [x + (rnd() - 0.5) * 0.25, 0, z + (rnd() - 0.5) * 0.12, (rnd() < 0.5 ? 0 : Math.PI) + (rnd() - 0.5) * 0.03, lvl];
  // a service hall with roller doors facing +z; returns the bay positions
  const serviceHall = (sx, z0, D, n, col, sub, wallMat = m.panel) => {
    const SW = n * 5.5, SH = 5.2, out = [];
    b.box(SW, SH, 0.3, wallMat, sx, 0, z0 - D / 2 + 0.15); b.box(0.3, SH, D, wallMat, sx + SW / 2 - 0.15, 0, z0); b.box(0.3, SH, D, wallMat, sx - SW / 2 + 0.15, 0, z0);
    b.box(SW + 0.5, 0.45, D + 0.5, m.tin, sx, SH, z0);
    b.plane(SW, D, m.garageFloor, sx, 0.02, z0);
    b.box(SW, SH - 4.2, 0.3, wallMat, sx, 4.2, z0 + D / 2 - 0.15);
    for (let k = 0; k < n; k++) {
      const dx = sx - SW / 2 + 2.75 + k * 5.5; shutter(b, dx, z0 + D / 2, 3.6, 4.2, true, rnd);
      for (let q = 0; q <= 1; q++) { const xl = q ? dx + 1.8 : dx - 2.75, xr = q ? dx + 2.75 : dx - 1.8; b.box(xr - xl, 4.2, 0.3, wallMat, (xl + xr) / 2, 0, z0 + D / 2 - 0.15); }
      for (const sd of [-1, 1]) b.box(0.35, 3.8, 0.35, m.blueLift, dx + sd * 1.6, 0, z0);
      out.push([dx, 0.02, z0, -Math.PI / 2]);
      if (k % 2 === 0) { const l = new THREE.PointLight('#eaf2ff', 0, 14, 1.4); l.position.set(dx + 2.75, SH - 1, z0); root.add(l); lights.push({ l, max: 11, inside: true, always: true }); }
    }
    const sw = Math.min(SW - 1, 8), ss = new THREE.Mesh(new THREE.PlaneGeometry(sw, 0.9), textSign('SZERVIZ', sub, sw, 0.9, col)); ss.position.set(sx, 4.65, z0 + D / 2 + 0.02); root.add(ss);
    return out;
  };

  if (spec.kind === 'home' || (spec.kind === 'seller' && spec.urban)) {
    // A city street; our cars park in front of our building. The street is lined with old tenements, or tenements and
    // modern blocks, or detached villas and smaller blocks with gardens between them.
    const z0 = 0, zB = 23, style = ['classic', 'mixed', 'detached'][(spec.seed || 0) % 3];
    cityRow(root, b, -48, 48, z0, style, rnd, nightWins, -1);
    const styleB = rnd() < 0.5 ? style : ['classic', 'mixed', 'detached'][Math.floor(rnd() * 3)];
    across(root, zB, (bb, g) => { cityRow(g, bb, -48, 48, 0, styleB, rnd, nightWins, 0); });
    const lanes = street(z0, zB, -46, 46);
    // trees, lamps, street furniture
    for (let tx = -40; tx < 44; tx += 13) { treePit(b, tx, 2.6); put(root, 'tree_small_02', null, tx, 0.13, 2.6, rnd() * 6, 1.15 + rnd() * 0.3); treePit(b, tx + 6, zB - 2.6); put(root, 'tree_small_02', null, tx + 6, 0.13, zB - 2.6, rnd() * 6, 1.1 + rnd() * 0.3); }
    for (let lx = -36; lx < 44; lx += 24) { tallLamp(root, lx, 3.0, 1, lights); tallLamp(root, lx + 12, zB - 3.0, -1, lights); } // the inner city: tall masts light the whole street
    put(root, 'fire_hydrant', 'fire_hydrant_aged', 7.5, 0.13, 2.8, 0); put(root, 'metal_trash_can', 'metal_trash_can_rust', -9, 0.13, 0.7, 0.3);
    put(root, 'utility_box_01', 'utility_box_01_box', 12.5, 0.13, 0.5, 0);
    put(root, 'painted_wooden_bench', null, -16.5, 0.13, 2.2, Math.PI, 1.1); put(root, 'painted_wooden_bench', null, 21.5, 0.13, zB - 2.2, 0, 1.1);
    put(root, 'planter_box_01', 'planter_box_01', 4.2, 0.13, 0.6, 0, 1.3); put(root, 'water_manhole_cover', null, 3, 0.01, 11.5, 0, 1);
    put(root, 'trashbag', null, -8.4, 0.13, 0.5, 1, 1); put(root, 'utility_box_02', 'utility_box_02', -27, 0.13, zB - 0.5, Math.PI, 1);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.15), plate(spec.street || 'Bérkocsis utca')); sign.position.set(-0.5, 3.3, 0.04); root.add(sign);
    // parking: own cars on the near side in front of the gate, strangers elsewhere, each in its bay
    const own = spec.kind === 'home' ? spec.cars || [] : [];
    const spots = lanes.spots.slice().sort((a, c) => Math.abs(a + 1) - Math.abs(c + 1));
    spots.forEach((px, i) => {
      if (i < Math.max(own.length, spec.kind === 'seller' ? 1 : 0)) slots.push([px, 0, lanes.near, 0]);
      else if (rnd() < 0.7) others.push(parked(px, lanes.near));
    });
    for (const px of lanes.spots) if (rnd() < 0.75) others.push(parked(px, lanes.far));
    focus = { target: [1, 4.8, 3], dist: 16.5, theta: 0.5, phi: 1.38, thetaNarrow: 1.15 }; bounds = 40; maxDist = 34;
  } else if (spec.kind === 'garage') {
    // A row of lock-up garages in a housing estate; ours are open. Two looks: brick garages with a concrete slab, or
    // prefab concrete ones with coloured tin doors. Panel blocks stand behind both rows.
    const prefab = (spec.seed || 0) % 2 === 1, t = tmats();
    const n = Math.max(1, spec.slots), total = Math.max(7, n + 4), gw = 3.3, D = 6.2, H = 2.75, x0 = -total * gw / 2, first = Math.floor((total - n) / 2);
    const wallM = prefab ? m.concWall : m.brick, roofM = prefab ? m.tin : m.concWall;
    b.plane(110, 90, m.asphalt2, 0, 0, 8);
    b.box(total * gw + 0.4, 0.25, D + 0.5, roofM, 0, H, -D / 2 + 0.1); // roof slab
    b.box(total * gw + 0.4, 0.4, 0.3, roofM, 0, H - 0.15, 0.1);
    b.box(total * gw, H, 0.25, wallM, 0, 0, -D); // back wall
    for (let k = 0; k <= total; k++) b.box(0.3, H, D, wallM, x0 + k * gw, 0, -D / 2);
    const tinDoor = k => new THREE.MeshStandardMaterial({ color: ['#6f7f5c', '#7d6a55', '#5d7488', '#8a8f94', '#8c5a44'][k % 5], roughness: 0.6, metalness: 0.4 });
    for (let k = 0; k < total; k++) {
      const x = x0 + (k + 0.5) * gw, ours = k >= first && k < first + n;
      if (ours) {
        b.plane(gw - 0.3, D, m.garageFloor, x, 0.02, -D / 2);
        b.box(gw - 0.3, 0.02, D - 0.2, m.paint, x, H - 0.02, -D / 2); // ceiling
        shutter(b, x, 0.15, gw - 0.3, H - 0.4, true, rnd);
        put(root, 'mounted_fluorescent_lights', 'mounted_fluorescent_lights_a', x, H - 0.12, -D / 2, 0, 1);
        const l = new THREE.PointLight('#eaf2ff', 0, 9, 1.5); l.position.set(x, H - 0.4, -D / 2); root.add(l); lights.push({ l, max: 7, inside: true });
        slots.push([x, 0.02, -D / 2 + 0.25, -Math.PI / 2]);
        if (k === first) { put(root, 'metal_tool_chest', 'metal_tool_chest_chest', x - gw / 2 + 0.55, 0.02, -D + 0.6, 0); put(root, 'old_tyre', 'old_tyre', x + gw / 2 - 0.5, 0.02, -D + 0.6, 0); put(root, 'old_tyre', 'old_tyre', x + gw / 2 - 0.5, 0.24, -D + 0.6, 0.4); }
        if (k === first + n - 1) { put(root, 'metal_toolbox', 'metal_toolbox', x + gw / 2 - 0.5, 0.02, -1, 1.2); put(root, 'Barrel_01', 'Barrel_01', x - gw / 2 + 0.5, 0.02, -D + 0.6, 0, 0.8); put(root, 'metal_jerrycan', null, x + gw / 2 - 0.45, 0.02, -D + 1.3, 1.5, 1); }
        // shelf on the back wall
        b.box(gw - 0.6, 0.04, 0.4, m.steel, x, 1.2, -D + 0.35); b.box(gw - 0.6, 0.04, 0.4, m.steel, x, 1.8, -D + 0.35);
        put(root, 'cardboard_box_01', null, x - 0.6, 1.24, -D + 0.35, 0.2, 1);
      } else if (prefab) {
        b.box(gw - 0.3, H - 0.4, 0.05, tinDoor(k + (spec.seed || 0)), x, 0.15, 0.1);
        for (let j = 1; j < 6; j++) b.box(gw - 0.3, 0.03, 0.08, m.galv, x, 0.15 + j * (H - 0.4) / 6, 0.12);
        b.box(0.05, 0.25, 0.08, m.steel, x + 0.4, 1.1, 0.14);
      } else shutter(b, x, 0.15, gw - 0.3, H - 0.4, false, rnd);
      const nm = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.14), plate(String(k + 11), 0.22, 0.14)); nm.position.set(x, H - 0.15, 0.27); root.add(nm);
    }
    // the second row opposite
    b.box(total * gw + 0.4, H, D, prefab ? m.concWall : m.concWall, 0, 0, 22 + D / 2); b.box(total * gw + 0.6, 0.25, D + 0.4, roofM, 0, H, 22 + D / 2);
    for (let k = 0; k < total; k++) { const x = x0 + (k + 0.5) * gw; if (prefab) b.box(gw - 0.3, H - 0.4, 0.05, tinDoor(k * 3 + 1), x, 0.15, 21.9); else shutter(b, x, 21.85, gw - 0.3, H - 0.4, false, rnd, -1); }
    for (let k = 0; k <= total; k++) b.box(0.3, H, 0.3, wallM, x0 + k * gw, 0, 21.85);
    // the housing estate: panel blocks behind both rows and on one side, grass and trees between
    b.plane(160, 30, m.grass, 0, 0.005, -D - 16); b.plane(160, 26, m.grass, 0, 0.005, 22 + D + 14);
    panelBlock(root, b, -38, -D - 20, 46 + rnd() * 10, 10, rnd, nightWins);
    across(root, 22 + D + 24, (bb, g) => { panelBlock(g, bb, -30, 0, 52, rnd() < 0.5 ? 10 : 4, rnd, nightWins); });
    chainFence(b, [[x0 - 6, -D - 2], [x0 - 6, 25]]); chainFence(b, [[-x0 + 6, -D - 2], [-x0 + 6, 25]]);
    for (const tx of [x0 - 3, -x0 + 3]) for (const tz of [-4, 6, 16]) put(root, 'tree_small_02', null, tx, 0, tz, rnd() * 6, 1.3);
    for (let i = 0; i < 6; i++) tree(root, -40 + i * 16 + rnd() * 4, -D - 7 - rnd() * 3, rnd, 1.1);
    for (let i = 0; i < 4; i++) bush(b, -30 + i * 19, 22 + D + 3, 1, rnd);
    // waste containers and a bench by the path
    for (let i = 0; i < 3; i++) { b.box(1.3, 1.25, 1.0, [t.leafDark, m.galv, t.cont[1]][i], -x0 + 2.2 + i * 1.45, 0.1, 9.5); b.box(1.35, 0.08, 1.05, m.iron, -x0 + 2.2 + i * 1.45, 1.35, 9.5); }
    put(root, 'painted_wooden_bench', null, x0 - 2.5, 0, 10, Math.PI / 2, 1.1);
    streetLamp(root, x0 - 1.5, 3, Math.PI / 2, lights); streetLamp(root, -x0 + 1.5, 15, -Math.PI / 2, lights);
    // the car the player came with, on the apron in front of our garage; strangers in front of other garages
    arrive = [x0 + (first + 0.5) * gw + (n > 1 ? 0 : 0.2), 0.02, 4.4, Math.PI / 2];
    for (let k = 0; k < total; k++) if ((k < first || k >= first + n) && rnd() < 0.25) others.push([x0 + (k + 0.5) * gw, 0, rnd() < 0.5 ? 3.6 : 18.2, Math.PI / 2 + (rnd() - 0.5) * 0.04]);
    focus = { target: [0, 1.3, -1.5], dist: 13, theta: 0.18, phi: 1.2 }; bounds = 28;
  } else if (spec.kind === 'lot') {
    // The lot is as big as its car places and no bigger: a small lot is a tight yard where 8 cars just fit.
    // Only the large lot has painted bays and wheel stops; the others are bare asphalt.
    const n = spec.slots, big = n >= 24, rows = n <= 16 ? 2 : 3, cols = Math.ceil(n / rows);
    const bayW = big ? 2.8 : 2.45, bayD = big ? 5.4 : 4.9, aisle = big ? 5.5 : 3.8, front = big ? 5 : 2.8;
    const strip = spec.builtOffice ? 14 : 7.6; // room for the office at the left
    const lotW = strip + cols * bayW + 1, lotD = 0.8 + rows * bayD + (rows - 1) * aisle + front, hw = lotW / 2, hd = lotD / 2;
    const gate = Math.min(6, (cols * bayW) / 2 - 0.5), gx = -hw + strip + (cols * bayW) / 2; // gate in front of the cars
    b.plane(260, 200, m.grass, 0, -0.01, -20);
    b.plane(lotW, lotD, m.asphalt2, 0, 0.02, 0);
    b.plane(220, 8, m.asphalt, 0, 0.0, hd + 6); b.box(220, 0.13, 0.25, m.curb, 0, 0, hd + 2); b.plane(220, 2.2, m.pavers, 0, 0.13, hd + 0.9);
    b.box(220, 0.13, 0.25, m.curb, 0, 0, hd + 10); b.plane(220, 2.2, m.pavers, 0, 0.13, hd + 11.1);
    for (let x = -108; x < 108; x += 6) b.plane(3, 0.13, m.white, x, 0.012, hd + 6);
    const x0 = -hw + strip;
    for (let i = 0; i < n; i++) {
      const c = i % cols, r = Math.floor(i / cols), x = x0 + c * bayW + bayW / 2, z = -hd + 0.8 + r * (bayD + aisle) + bayD / 2;
      slots.push([x, 0.02, z, -Math.PI / 2]);
      if (big) {
        b.plane(0.1, bayD, m.white, x - bayW / 2, 0.03, z); if (c === cols - 1 || i === n - 1) b.plane(0.1, bayD, m.white, x + bayW / 2, 0.03, z);
        b.box(1.6, 0.12, 0.15, m.yellowPaint, x, 0.02, z - bayD / 2 + 0.2); // wheel stop
      }
    }
    chainFence(b, [[-hw, hd], [-hw, -hd], [hw, -hd], [hw, hd], [gx + gate, hd]], 2.0); chainFence(b, [[gx - gate, hd], [-hw, hd]], 2.0);
    for (const s of [-1, 1]) { b.cyl(0.07, 2.3, m.galv, gx + s * gate, 0, hd); }
    // office: built building or container
    const ox = -hw + (spec.builtOffice ? 5.5 : 3.8), oz = -hd + (spec.builtOffice ? 5 : 2.2);
    if (spec.builtOffice) {
      const W = 12, Dd = 8, Hh = 4.6, bx = ox + 1.5;
      b.box(W, 0.3, Dd, m.plinth, bx, 0, oz);
      b.box(W, Hh, 0.3, m.panel, bx, 0.3, oz - Dd / 2 + 0.15); b.box(0.3, Hh, Dd, m.panel, bx - W / 2 + 0.15, 0.3, oz); b.box(0.3, Hh, Dd, m.panel, bx + W / 2 - 0.15, 0.3, oz);
      b.box(W, 0.9, Dd, m.panel, bx, 0.3 + Hh, oz); // attic band / roof
      b.box(W - 0.6, Hh - 0.1, 0.06, m.shopGlass, bx, 0.35, oz + Dd / 2 - 0.2);
      for (let k = 0; k <= 6; k++) b.box(0.08, Hh, 0.14, m.iron, bx - (W - 0.6) / 2 + k * (W - 0.6) / 6, 0.3, oz + Dd / 2 - 0.15);
      b.box(W - 0.6, 0.08, 0.14, m.iron, bx, 0.3 + Hh * 0.62, oz + Dd / 2 - 0.15);
      b.box(4, 0.2, 2.2, m.iron, bx + 2, 3.2, oz + Dd / 2 + 1.0); // entrance canopy
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(7, 0.8), textSign(spec.company || 'Autókereskedés', null, 7, 0.8)); sg.position.set(bx, 0.3 + Hh + 0.45, oz + Dd / 2 + 0.02); root.add(sg);
      const inner = new THREE.PointLight('#fff2dc', 0, 14, 1.5); inner.position.set(bx, 3.5, oz); root.add(inner); lights.push({ l: inner, max: 10, inside: true });
      put(root, 'exterior_aircon_unit', 'exterior_aircon_unit', bx + W / 2 + 0.25, 1.4, oz - 1, Math.PI / 2);
      if (spec.officeType === 'bővített') { // the added upper floor
        const y1 = 0.3 + Hh + 0.9;
        b.box(W, 3.4, Dd, m.panel, bx, y1, oz); b.box(W - 1, 1.7, 0.06, m.shopGlass, bx, y1 + 0.9, oz + Dd / 2 + 0.01);
        b.box(W + 0.3, 0.35, Dd + 0.3, m.tin, bx, y1 + 3.4, oz);
        const l2 = new THREE.PointLight('#fff2dc', 0, 12, 1.5); l2.position.set(bx, y1 + 2.4, oz); root.add(l2); lights.push({ l: l2, max: 8, inside: true });
      }
    } else {
      // a 20-foot office container on concrete blocks
      const cw = 6.06, cd = 2.44, ch = 2.59, cy = 0.3, cxx = ox, czz = oz;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.4, cy, 0.4, m.plinth, cxx + sx * (cw / 2 - 0.3), 0, czz + sz * (cd / 2 - 0.3));
      b.box(cw, ch, cd, m.container, cxx, cy, czz);
      // corner posts and rails
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.16, ch + 0.02, 0.16, m.iron, cxx + sx * (cw / 2 - 0.07), cy, czz + sz * (cd / 2 - 0.07));
      for (const yy of [cy, cy + ch - 0.14]) for (const sz of [-1, 1]) b.box(cw, 0.14, 0.12, m.iron, cxx, yy, czz + sz * (cd / 2 - 0.05));
      // door with window, two windows with bars
      const fz = czz + cd / 2 + 0.01;
      b.box(0.95, 2.05, 0.05, m.steel, cxx + 1.7, cy + 0.15, fz); b.box(0.5, 0.6, 0.02, m.glass, cxx + 1.7, cy + 1.3, fz + 0.03); b.box(0.06, 0.06, 0.08, m.iron, cxx + 1.35, cy + 1.1, fz + 0.04);
      for (const wx of [-1.7, 0]) { b.box(1.2, 1.0, 0.03, m.glass, cxx + wx, cy + 1.15, fz); b.box(1.3, 0.06, 0.08, m.white, cxx + wx, cy + 1.12, fz + 0.02); b.box(1.3, 0.06, 0.08, m.white, cxx + wx, cy + 2.15, fz + 0.02); for (let j = 0; j < 6; j++) b.cyl(0.01, 1.0, m.iron, cxx + wx - 0.5 + j * 0.2, cy + 1.15, fz + 0.06, 4); }
      // steps and a little canopy
      b.box(1.2, 0.15, 0.9, m.galv, cxx + 1.7, cy - 0.15, fz + 0.5); b.box(1.2, 0.15, 0.6, m.galv, cxx + 1.7, 0.0, fz + 1.05);
      b.box(1.4, 0.06, 0.8, m.galv, cxx + 1.7, cy + 2.4, fz + 0.4);
      put(root, 'exterior_aircon_unit', 'exterior_aircon_unit', cxx - cw / 2 - 0.22, cy + 1.3, czz, -Math.PI / 2);
      put(root, 'security_light', 'security_light', cxx + 1.7, cy + 2.55, fz + 0.05, Math.PI);
      const l = new THREE.PointLight('#fff1d0', 0, 12, 1.6); l.position.set(cxx + 1.7, cy + 2.2, fz + 0.6); root.add(l); lights.push({ l, max: 8 });
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.45), textSign(spec.company || 'Iroda', null, 2.4, 0.45)); sg.position.set(cxx - 0.85, cy + 2.32, fz + 0.03); root.add(sg);
      put(root, 'utility_box_01', 'utility_box_01_box', cxx + cw / 2 + 0.6, 0.02, czz - 0.5, 0);
    }
    if (spec.dealer === 'open') {
      const sx = Math.min(9, hw - 2.8), sz = hd + 0.6;
      b.box(0.3, 6, 0.3, m.iron, sx - 2.4, 0, sz); b.box(0.3, 6, 0.3, m.iron, sx + 2.4, 0, sz);
      const mat = textSign(spec.company || 'Autókereskedés', 'Használtautó-kereskedés', 5, 1.4);
      const sg = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.5, 0.25), [m.iron, m.iron, m.iron, m.iron, mat, mat]); sg.position.set(sx, 5.3, sz); sg.castShadow = true; root.add(sg);
      const fc = ['#E9B54A', '#B4471C', '#718DC1'];
      for (let i = 0; i < 6; i++) { const fx = -hw + 3 + i * (lotW - 6) / 5; b.cyl(0.04, 5.5, m.galv, fx, 0, hd - 0.6); const f = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 2.2), new THREE.MeshStandardMaterial({ color: fc[i % 3], side: THREE.DoubleSide, roughness: 0.8 })); f.position.set(fx + 0.38, 4.2, hd - 0.6); f.userData.flag = i; root.add(f); }
    } else if (spec.dealer === 'pending') {
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.9), textSign('Hamarosan nyitunk', spec.company, 3.2, 0.9)); sg.position.set(Math.min(9, hw - 2), 1.2, hd + 0.05); root.add(sg);
    }
    // flood light poles
    for (const [px, pz] of [[-hw + 0.6, hd - 0.6], [hw - 0.6, hd - 0.6], [hw - 0.6, -hd + 0.6]]) {
      b.cyl(0.09, 7, m.galv, px, 0, pz, 10); b.box(0.9, 0.1, 0.1, m.galv, px, 6.9, pz);
      put(root, 'security_light', 'security_light', px, 6.85, pz, 0, 1.4);
      const l = new THREE.PointLight('#f4f2ea', 0, 28, 1.4); l.position.set(px * 0.92, 6.4, pz * 0.92); root.add(l); lights.push({ l, max: 40 });
    }
    // own workshop or service hall next to the lot
    let wsBays = [], nx = hw + 16;
    if (spec.bays) {
      const SW = spec.bays * 5.5, D = 14, sx = hw + 2 + SW / 2, z0 = -hd + 1 + D / 2;
      b.plane(SW + 4, hd - z0 + D / 2 + 1, m.concFloor, sx, 0.015, (z0 - D / 2 + hd) / 2 + 0.5);
      wsBays = serviceHall(sx, z0, D, spec.bays, '#FF7A1A', spec.bays > 4 ? 'Szervizcsarnok' : 'Javítás · Karbantartás', m.corrugated);
      nx = hw + 4 + SW + 14;
    }
    // the neighbourhood: business plots on both sides and across the road, big halls behind, a row of trees on the left
    const nb = [];
    nb.push(...bizRow(root, b, nx - 12, nx + 70, hd + 1.8, rnd, nightWins, lights));
    nb.push(...bizRow(root, b, -hw - 78, -hw - 9, hd + 1.8, rnd, nightWins, lights, ['warehouse', 'yard', 'office', 'fuel']));
    nb.push(...across(root, hd + 12.2, (bb, g) => bizRow(g, bb, -90, 90, 0, rnd, nightWins, lights, ['retail', 'office', 'warehouse', 'fuel', 'yard'])));
    backdrop(b, -110, 110, -Math.max(hd, 12) - 14, rnd, root);
    for (const p of nb) if (rnd() < 0.4) others.push(p);
    for (let i = 0; i < 7; i++) put(root, 'tree_small_02', null, -hw - 4 - (i % 2) * 3, 0, -hd + i * lotD / 6, rnd() * 6, 1.4 + rnd() * 0.4);
    for (let lx = -60; lx < 80; lx += 26) streetLamp(root, lx, hd + 9.6, Math.PI, lights);
    put(root, 'concrete_road_barrier', 'concrete_road_barrier', hw + 3, 0, hd - 1, 0);
    put(root, 'security_camera_01', null, -hw + 0.6, 6.4, hd - 0.6, Math.PI * 0.75, 1.4);
    put(root, 'industrial_pastic_container', null, -hw + 7.5, 0.02, -hd + 1.0, 0, 1.2);
    // the car the player came with stands by the office, apart from the cars of the lot
    arrive = spec.builtOffice ? [-hw + 4.2, 0.02, -hd + 12.4, -Math.PI / 2] : [-hw + 2.6, 0.02, -hd + 7.4, -Math.PI / 2];
    slots.unshift(...wsBays.slice(0, spec.repairN || 0));
    const extra = spec.bays ? spec.bays * 5.5 + 4 : 0;
    focus = { target: [extra / 2, 1.2, 0], dist: Math.max(24, (lotW + extra) * 1.05), theta: 0.42, phi: 1.0 }; bounds = lotW + extra + 30; maxDist = Math.max(60, (lotW + extra) * 1.6);
  } else if (spec.kind === 'showroom') {
    // a car showroom: glass-fronted hall, service hall, pylon, display rows. Each building has its own look.
    const L = spec.look || { wall: 'panel', col: '#1d2b4f', roof: 'flat', pylon: 'tall' };
    const col = BRAND_COL[spec.brandKey] || L.col, big = (spec.display || 6) > 6;
    const wall = L.wall === 'brick' ? m.brick : L.wall === 'white' ? m.stucco('#f1f1ec') : L.wall === 'dark' ? brandMat('#2b2d33') : m.panel;
    const W = big ? 36 : 24, D = big ? 20 : 15, H = L.upper ? 8.6 : 6.5, x0 = big ? -12 : -10, z0 = -4 - D / 2, zf = z0 + D / 2;
    const SW = (spec.bays || 0) * 5.5, hallR = x0 + W / 2 + (SW ? SW + 0.3 : 0);
    const cols = 8, frontN = big ? 8 : 6, lotN = Math.max(8, (spec.slots || 30) + 4 - (spec.display || 6) - frontN), rows = Math.ceil(lotN / cols);
    const lotR = x0 - W / 2 - 4, lotL = lotR - cols * 2.8, xL = lotL - 8;
    // staff parking on the right of the building: a row for the management, a row for the employees
    const xs0 = (SW ? hallR : x0 + W / 2) + 3, nA = 3, nB = 7, xR = xs0 + nB * 2.6 + 6;
    b.plane(xR - xL + 200, 200 + rows * 6, m.grass, (xL + xR) / 2, -0.01, -rows * 3 - 20);
    const lanes = street(12, 26, xL - 100, xR + 100);
    b.plane(xR - xL, 16, m.pavers, (xL + xR) / 2, 0.02, 4);
    // floor, walls, roof, coloured fascia
    b.box(W, 0.25, D, m.plinth, x0, 0, z0);
    b.plane(W - 0.6, D - 0.6, m.showFloor, x0, 0.26, z0);
    b.box(W, H, 0.35, wall, x0, 0.25, z0 - D / 2 + 0.17);
    b.box(0.35, H, D, wall, x0 - W / 2 + 0.17, 0.25, z0);
    if (!SW) b.box(0.35, H, D, wall, x0 + W / 2 - 0.17, 0.25, z0);
    b.box(W + 0.8, 0.5, D + 0.8, m.tin, x0, H + 0.25, z0);
    b.box(W + 0.9, 1.1, 0.12, brandMat(col), x0, H - 0.35, zf + 0.45);
    b.box(0.12, 1.1, D + 0.9, brandMat(col), x0 - W / 2 - 0.45, H - 0.35, z0);
    // glass curtain wall with mullions
    const nm = Math.round(W / 2.5);
    b.box(W - 0.5, H - 0.2, 0.06, m.clearGlass, x0, 0.3, zf - 0.1);
    for (let k = 0; k <= nm; k++) b.box(0.09, H - 0.2, 0.16, m.alu, x0 - (W - 0.5) / 2 + k * (W - 0.5) / nm, 0.3, zf - 0.08);
    b.box(W - 0.5, 0.09, 0.16, m.alu, x0, 3.0, zf - 0.08);
    if (L.upper) { // mezzanine with offices at the back, a floor band across the glass
      b.box(W - 0.8, 0.3, D * 0.38, m.white, x0, 4.1, z0 - D / 2 + D * 0.19 + 0.2);
      b.box(W - 0.8, 1.0, 0.05, m.clearGlass, x0, 4.4, z0 - D / 2 + D * 0.38 + 0.2);
      b.box(W - 0.5, 0.35, 0.18, wall, x0, 4.1, zf - 0.05);
    }
    // roof forms
    if (L.roof === 'canopy') {
      b.box(W + 2.4, 0.45, 5, L.wall === 'white' ? m.white : brandMat('#2b2d33'), x0, H + 0.05, zf + 2.4);
      b.box(W + 2.4, 0.2, 0.1, brandMat(col), x0, H + 0.2, zf + 4.95);
      for (let k = 0; k < Math.round(W / 4); k++) b.box(0.6, 0.04, 0.6, m.bulbOn, x0 - W / 2 + 2 + k * 4, H, zf + 2.4);
    } else if (L.roof === 'saw') {
      const nT = Math.max(3, Math.round(D / 4)), tz = D / nT, rise = 1.7, ang = Math.atan2(rise, tz), len = Math.hypot(rise, tz);
      for (let k = 0; k < nT; k++) {
        const zc = z0 - D / 2 + (k + 0.5) * tz;
        b.box(W + 0.6, 0.12, len, m.tin, x0, H + 0.5 + rise / 2 - 0.06, zc, 0, ang);
        b.box(W + 0.6, rise, 0.08, m.glass, x0, H + 0.5, zc + tz / 2 - 0.04);
      }
    } else if (L.roof === 'curve') {
      const r = D / 2 + 0.6, vault = new THREE.Mesh(new THREE.CylinderGeometry(r, r, W + 0.8, 28, 1, true, 0, Math.PI), new THREE.MeshStandardMaterial({ color: '#c9ced3', roughness: 0.4, metalness: 0.7, side: THREE.DoubleSide }));
      vault.rotation.z = Math.PI / 2; vault.scale.set(0.32, 1, 1); vault.position.set(x0, H + 0.7, z0); vault.castShadow = true; root.add(vault);
      for (const sx of [-1, 1]) { const cap = new THREE.Mesh(new THREE.CircleGeometry(r, 28, 0, Math.PI), wall); cap.rotation.y = Math.PI / 2; cap.scale.set(1, 0.32, 1); cap.position.set(x0 + sx * (W / 2 + 0.4), H + 0.7, z0); root.add(cap); }
    }
    if (L.tower) { // glass entrance tower with a coloured crown
      const tx = x0 - W / 2 + 3.5, tz = zf + 1.2, TH = H + 4;
      b.box(5, TH, 5, wall, tx, 0, tz); b.box(4.2, TH - 1.6, 0.06, m.shopGlass, tx, 0.3, tz + 2.53);
      b.box(5.3, 1.3, 5.3, brandMat(col), tx, TH, tz);
      const ts = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.1), textSign(spec.brand ? spec.brand : spec.company, '', 4.4, 1.1, col)); ts.position.set(tx, TH + 0.65, tz + 2.67); root.add(ts);
    } else b.box(3.2, 0.12, 2.4, m.alu, x0 + 4, 3.2, zf + 1.1); // entrance canopy
    // ceiling light strips and lights inside
    for (let r = 0; r < (big ? 4 : 3); r++) b.box(W - 4, 0.06, 0.25, m.bulbOn, x0, H - 0.05, z0 - D / 2 + 3 + r * (D - 5) / (big ? 3 : 2));
    for (let i = 0; i < (big ? 4 : 3); i++) { const l = new THREE.PointLight('#fff6ea', 0, 22, 1.2); l.position.set(x0 - W / 2 + (i + 0.5) * W / (big ? 4 : 3), H - 0.6, z0); root.add(l); lights.push({ l, max: 26, inside: true, always: true }); }
    // reception desk and lounge in the back corner
    b.box(3, 1.1, 0.8, m.white, x0 - W / 2 + 2.5, 0.26, z0 - D / 2 + 1.3); b.box(3.1, 0.06, 0.9, brandMat(col), x0 - W / 2 + 2.5, 1.36, z0 - D / 2 + 1.3);
    for (let i = 0; i < 3; i++) b.box(0.9, 0.45, 0.9, m.iron, x0 - W / 2 + 1.4, 0.26, z0 - D / 2 + 3.2 + i * 1.3);
    // the display: 6 or 12 cars inside
    const inside = [], ic = big ? 4 : 3, ir = big ? 3 : 2, ix0 = x0 - W / 2 + 4.5, iw = (W - 6) / ic, iz0 = z0 - D / 2 + 2.6, id = (D - 5) / ir;
    for (let r = 0; r < ir; r++) for (let c = 0; c < ic; c++) inside.push([ix0 + (c + 0.5) * iw, 0.26, iz0 + (r + 0.5) * id, -Math.PI / 2 + ((r + c) % 2 ? 0.45 : -0.45)]);
    // service hall on the right
    const bays = SW ? serviceHall(x0 + W / 2 + SW / 2 + 0.3, z0, D, spec.bays, col, spec.brand ? `${spec.brand} márkaszerviz` : 'Javítás · Karbantartás') : [];
    // main sign and the pylons by the street
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(12, 1.0), textSign(spec.brand || spec.company, spec.brand ? spec.company : spec.dealer === 'open' ? 'Autókereskedés' : 'Autószalon', 12, 1.0, col)); sg.position.set(x0 + (L.tower ? 3 : 0), H - 0.35, zf + 0.53); root.add(sg);
    const pylon = px => {
      b.box(1.8, 7.5, 0.6, brandMat(col), px, 0.02, 9); b.box(2.0, 0.3, 0.8, m.alu, px, 0, 9);
      const py = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), textSign(spec.brand ? spec.brand.slice(0, 1) : (spec.company || 'A').slice(0, 1), '', 1.6, 1.6, col)); py.position.set(px, 6.2, 9.31); root.add(py);
      const py2 = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 3), textSign(spec.brand || spec.company, spec.brand ? 'Új autók · Szerviz' : 'Használt autók', 1.6, 3, col)); py2.position.set(px, 2.6, 9.31); root.add(py2);
    };
    if (L.pylon === 'low') {
      b.box(5, 1.9, 0.6, brandMat(col), x0 + W / 2 - 3, 0.02, 9.2);
      const ls = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.5), textSign(spec.brand || spec.company, spec.brand ? 'Új autók · Szerviz' : 'Autószalon', 4.6, 1.5, col)); ls.position.set(x0 + W / 2 - 3, 1.0, 9.51); root.add(ls);
    } else if (L.pylon === 'twin') { pylon(lotR + 1); pylon(hallR - 2); } else pylon(hallR - 2);
    // flags, kerb planting, lamps
    for (let i = 0; i < 6; i++) { const fx = lotL + i * 6; b.cyl(0.05, 6, m.galv, fx, 0, 10.2); const f = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 2.6), new THREE.MeshStandardMaterial({ color: i % 2 ? col : '#f4f4f0', side: THREE.DoubleSide, roughness: 0.8 })); f.position.set(fx + 0.43, 4.5, 10.2); f.userData.flag = i; root.add(f); }
    b.box(xR - xL, 0.35, 1.2, m.plinth, (xL + xR) / 2, 0, 11.2); b.plane(xR - xL - 0.4, 1.0, m.grass, (xL + xR) / 2, 0.36, 11.2);
    for (let i = 0; i < 5; i++) put(root, 'tree_small_02', null, xL + 2 + i * 2.6, 0, -24 - rows * 2 + (i % 2) * 2, rnd() * 6, 1.4 + rnd() * 0.4);
    for (let lx = xL + 6; lx < xR; lx += 22) streetLamp(root, lx, 12.4, 0, lights);
    // display row in front, then the stock lot on the left
    const front = []; for (let i = 0; i < frontN; i++) front.push([x0 - W / 2 + 2 + i * 3.1, 0.02, 4.5, -Math.PI / 2 + 0.35]);
    const lot = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) lot.push([lotL + 1.4 + c * 2.8, 0.02, -2 - r * 6, -Math.PI / 2]);
    b.plane(cols * 2.8 + 3, rows * 6 + 2, m.asphalt2, lotL + cols * 1.4, 0.03, -2 - (rows - 1) * 3);
    for (let r = 0; r < rows; r++) for (let c = 0; c <= cols; c++) b.plane(0.1, 4.6, m.white, lotL + c * 2.8, 0.035, -2 - r * 6);
    slots.push(...bays.slice(0, spec.repairN || 0), ...inside, ...front, ...lot);
    b.plane(nB * 2.6 + 2, 17, m.asphalt2, xs0 + nB * 1.3, 0.03, -1.5);
    const staffA = [], staffB = [];
    for (let i = 0; i < nA; i++) { const x = xs0 + 1.3 + i * 2.6; staffA.push([x, 0.02, 3.6, Math.PI / 2]); const tx = groundText('VEZETŐSÉG', 2.1, 0.42); tx.position.set(x, 0.045, 1.6); root.add(tx); }
    for (let i = 0; i < nB; i++) { const x = xs0 + 1.3 + i * 2.6; staffB.push([x, 0.02, -6.4, -Math.PI / 2]); const tx = groundText('ALKALMAZOTT', 2.1, 0.38); tx.position.set(x, 0.045, -4.3); root.add(tx); }
    for (let i = 0; i <= nA; i++) b.plane(0.1, 5, m.white, xs0 + i * 2.6, 0.04, 3.6);
    for (let i = 0; i <= nB; i++) b.plane(0.1, 5, m.white, xs0 + i * 2.6, 0.04, -6.4);
    const ps = (text, x, z, ry) => { b.cyl(0.04, 2.2, m.galv, x, 0, z, 6); const sg2 = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.6), textSign('P', text, 0.9, 0.6, '#1c3f8f')); sg2.position.set(x, 1.9, z + 0.05); sg2.rotation.y = ry; root.add(sg2); };
    ps('Vezetőség', xs0 + nA * 2.6 + 0.6, 5.6, 0); ps('Alkalmazottak', xs0 + nB * 2.6 - 0.6, -3.4, 0);
    const mineSr = !!spec.mine, staffN = mineSr ? Math.min(nB + nA - 1, spec.staffN || 0) : 0;
    staffA.forEach((p, i) => { if (mineSr ? i === 0 ? (arrive = p, false) : i <= Math.min(nA - 1, Math.floor(staffN / 4)) : rnd() < 0.75) others.push([...p, 2]); });
    staffB.forEach((p, i) => { if (mineSr ? i < staffN - Math.min(nA - 1, Math.floor(staffN / 4)) : rnd() < 0.6) others.push([...p, rnd() < 0.4 ? 1 : 0]); });
    // the neighbourhood: business plots both sides and across the road, halls behind, cars parked along the street
    const nb = [...bizRow(root, b, xL - 90, xL - 3, 11.6, rnd, nightWins, lights, ['retail', 'office', 'fuel', 'warehouse']), ...bizRow(root, b, xR + 3, xR + 90, 11.6, rnd, nightWins, lights, ['office', 'retail', 'warehouse', 'yard'])];
    nb.push(...across(root, 26.4, (bb, g) => bizRow(g, bb, -xR - 90, -xL + 90, 0, rnd, nightWins, lights, ['retail', 'office', 'warehouse', 'fuel'])));
    backdrop(b, xL - 100, xR + 100, -12 - rows * 6, rnd, root);
    for (const p of nb) if (rnd() < 0.45) others.push(p);
    for (const px of lanes.spots) { if (px > xL - 6 && px < xR + 6 && rnd() < 0.6) continue; if (rnd() < 0.35) others.push(parked(px, lanes.near)); if (rnd() < 0.4) others.push(parked(px, lanes.far)); }
    put(root, 'painted_wooden_bench', null, x0 - 3, 0.02, 9.6, Math.PI, 1.1); put(root, 'metal_trash_can', 'metal_trash_can', x0 - 1.8, 0.02, 9.7, 0);
    for (const k of [0, 1]) put(root, 'planter_box_02', 'planter_box_02', x0 + 1.5 + k * 2, 0.02, zf + 0.8, 0, 1.3);
    put(root, 'security_camera_01', null, x0 + W / 2 - 0.4, H - 0.6, zf + 0.3, -Math.PI * 0.75, 1.3);
    focus = { target: [x0 + W * 0.15, 2.4, z0 + 3], dist: big ? 50 : 40, theta: 0.42, phi: 1.12 }; bounds = (xR - xL) / 2 + 30; maxDist = big ? 110 : 80;
  } else if ((spec.kind === 'seller' && spec.dealerName)) {
    // a used-car dealer: showroom, a lot full of cars for sale, the listed car in front. showroom: the player's own.
    const mine = spec.kind === 'showroom', stockSl = [], put2 = mine ? slots : spec.stock ? stockSl : others;
    if (mine) slots.push([-2, 0.02, 3.2, -0.35]);
    b.plane(260, 200, m.grass, 0, -0.01, -20);
    const lanesD = street(8, 22, -110, 110);
    const lotW = 40, lotD = 22;
    b.plane(lotW, lotD, m.asphalt2, 0, 0.02, -3);
    const W2 = 16, D2 = 10, H2 = 5.2, sx0 = -8, sz0 = -11;
    b.box(W2, 0.3, D2, m.plinth, sx0, 0, sz0);
    b.box(W2, H2, 0.3, m.panel, sx0, 0.3, sz0 - D2 / 2 + 0.15); b.box(0.3, H2, D2, m.panel, sx0 - W2 / 2 + 0.15, 0.3, sz0); b.box(0.3, H2, D2, m.panel, sx0 + W2 / 2 - 0.15, 0.3, sz0);
    b.box(W2 + 0.4, 0.8, D2 + 0.4, m.panel, sx0, 0.3 + H2, sz0);
    b.box(W2 - 0.6, H2 - 0.1, 0.06, m.shopGlass, sx0, 0.35, sz0 + D2 / 2 - 0.2);
    for (let k = 0; k <= 8; k++) b.box(0.07, H2, 0.12, m.iron, sx0 - (W2 - 0.6) / 2 + k * (W2 - 0.6) / 8, 0.3, sz0 + D2 / 2 - 0.15);
    b.plane(W2 - 0.6, D2 - 0.6, m.white, sx0, 0.32, sz0);
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.0), textSign(mine ? (spec.brand || spec.company) : spec.dealerName, mine ? (spec.brand ? `Márkakereskedés és szerviz · ${spec.company}` : spec.dealer === 'open' ? 'Autókereskedés' : 'Autószalon') : 'Használtautó-kereskedés', 10, 1.0)); sg.position.set(sx0, 0.3 + H2 + 0.4, sz0 + D2 / 2 + 0.22); root.add(sg);
    const inner = new THREE.PointLight('#fff4e0', 0, 18, 1.4); inner.position.set(sx0, 4, sz0); root.add(inner); lights.push({ l: inner, max: 14, inside: true });
    for (let i = 0; i < 2; i++) put2.push([sx0 - 3.5 + i * 7, 0.32, sz0 + 0.5, -Math.PI / 2 + 0.5]);
    // rows of cars for sale with price boards
    for (let r = 0; r < 2; r++) for (let c = 0; c < 6; c++) {
      const x = 3 + c * 2.9, z = -9.5 + r * 6.5; if (x > 19) continue;
      put2.push([x, 0.02, z, -Math.PI / 2]);
      if (!mine) b.box(0.5, 0.32, 0.03, m.white, x, 1.25, z + 2.55);
    }
    const fc = ['#E9B54A', '#B4471C', '#718DC1'];
    for (let i = 0; i < 8; i++) { const fx = -19 + i * 5.4; b.cyl(0.04, 5.5, m.galv, fx, 0, 7.4); const f = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 2.2), new THREE.MeshStandardMaterial({ color: fc[i % 3], side: THREE.DoubleSide, roughness: 0.8 })); f.position.set(fx + 0.38, 4.2, 7.4); f.userData.flag = i; root.add(f); }
    chainFence(b, [[-lotW / 2, 7.5], [-lotW / 2, -14], [lotW / 2, -14], [lotW / 2, 7.5]], 1.6);
    for (const [px, pz] of [[-lotW / 2 + 0.5, 7], [lotW / 2 - 0.5, 7]]) { b.cyl(0.09, 7, m.galv, px, 0, pz, 10); put(root, 'security_light', 'security_light', px, 6.85, pz, Math.PI, 1.4); const l = new THREE.PointLight('#f4f2ea', 0, 30, 1.4); l.position.set(px * 0.9, 6.4, pz - 1); root.add(l); lights.push({ l, max: 40 }); }
    for (let i = 0; i < 6; i++) put(root, 'tree_small_02', null, -26 - (i % 2) * 3, 0, -14 + i * 4.5, rnd() * 6, 1.3 + rnd() * 0.4);
    for (const lx of [-36, -24, -12, 0, 12, 24, 36]) streetLamp(root, lx, 8.4, 0, lights);
    if (!mine) slots.push([-2, 0.02, 3.2, -0.35], ...stockSl);
    for (const px of lanesD.spots) { if (rnd() < 0.3) others.push(parked(px, lanesD.far)); if (Math.abs(px) > 24 && rnd() < 0.3) others.push(parked(px, lanesD.near)); }
    const nb = [...bizRow(root, b, -112, -31, 7.6, rnd, nightWins, lights, ['warehouse', 'yard', 'retail', 'fuel']), ...bizRow(root, b, 25, 112, 7.6, rnd, nightWins, lights, ['office', 'warehouse', 'retail'])];
    nb.push(...across(root, 22.4, (bb, g) => bizRow(g, bb, -110, 110, 0, rnd, nightWins, lights, ['retail', 'warehouse', 'office', 'yard'])));
    backdrop(b, -120, 120, -22, rnd, root);
    for (const p of nb) if (rnd() < 0.4) others.push(p);
    focus = { target: [-1, 1.6, 0], dist: 21, theta: 0.35, phi: 1.15 }; bounds = 40;
  } else if (spec.kind === 'seller') {
    // a suburban street of family houses; the seller's house goes with the car: an old cheap car stands in front of a
    // Kádár cube or an old village house, a new expensive one at a modern house or a villa. Neighbours are alike.
    b.plane(260, 200, m.grass, 0, -0.01, 0);
    const lanes = street(4, 18, -70, 70);
    const car = spec.car, age = car ? nowYear - car.year : 10, v = car ? value(car, nowYear) : 6000;
    const pk = a => a[Math.floor(rnd() * a.length)];
    const type = v > 30000 && age <= 6 ? pk(['villa', 'villa', 'modern']) : v > 14000 && age <= 8 ? pk(['modern', 'barn', 'villa', 'kocka']) : age >= 15 ? pk(['kocka', 'old', 'kocka', 'barn']) : pk(['kocka', 'old', 'modern', 'barn']);
    const rich = type === 'villa' || type === 'modern', nTypes = rich ? ['villa', 'modern', 'barn', 'kocka', 'modern'] : ['kocka', 'old', 'kocka', 'modern', 'barn', 'old'];
    const lvlOf = t => t === 'villa' ? 2 : t === 'modern' || t === 'barn' ? 1 : 0;
    const PW = 22, ours = suburbHouse(root, b, 0, -1.5, 3.9, PW, type, rnd, nightWins);
    slots.push(ours[0]);
    ours.slice(1).forEach(p => { if (rnd() < 0.6) others.push([p[0], 0, p[2], p[3], lvlOf(type)]); });
    for (const cx of [-66, -44, -22, 22, 44, 66]) {
      const t = pk(nTypes), sp = suburbHouse(root, b, cx, -1.5, 3.9, PW, t, rnd, nightWins);
      sp.forEach((p, i) => { if (rnd() < (i ? 0.55 : 0.75)) others.push([p[0], 0, p[2], p[3] + (rnd() - 0.5) * 0.06, lvlOf(t)]); });
    }
    const opp = across(root, 22, (bb, g) => {
      const out = [];
      for (const cx of [-55, -33, -11, 11, 33, 55]) { const t = pk(nTypes), sp = suburbHouse(g, bb, cx, -1.5, 3.9, PW, t, rnd, nightWins); sp.forEach((p, i) => { if (rnd() < (i ? 0.5 : 0.7)) out.push([p[0], 0, p[2], p[3], lvlOf(t)]); }); }
      return out;
    });
    others.push(...opp);
    // street trees and lamps, a bin by the gate
    for (let lx = -60; lx <= 60; lx += 16) streetLamp(root, lx, 4.4, 0, lights);
    for (let tx = -58; tx < 60; tx += 23) { put(root, 'tree_small_02', null, tx + 8, 0.13, 16.6, rnd() * 6, 1.1 + rnd() * 0.3); }
    put(root, 'metal_trash_can', 'metal_trash_can', 6.6, 0.13, 4.6, 0);
    for (const px of lanes.spots) { if (Math.abs(px - 8) < 3) { arrive = [px, 0, lanes.near, 0]; continue; } if (rnd() < 0.25) others.push(parked(px, rnd() < 0.5 ? lanes.near : lanes.far)); }
    focus = { target: [2, 1.6, -0.5], dist: 19, theta: 0.5, phi: 1.12 }; bounds = 40;
  } else { // shop: the outside repair shop, or the player's own workshop
    // Each kind looks different: an old stucco workshop with a pitched roof, a steel hall with an office annex, a modern
    // service centre with a glass reception, a detailing studio with a wash canopy, an inspection station with drive-through
    // lanes, a tyre shop, a parts store, a scrapyard. All stand on a street among other businesses.
    const own = spec.kind === 'workshop', eq = (spec.equip || '').split(','), t = tmats();
    const style = own ? 'own' : spec.style || 'old', bays = own ? spec.bays : spec.bays || 3;
    const fasc = { modern: '#1f5fa8', wash: '#18a0c8', inspect: '#1c3f8f', store: '#d0451b', tyre: '#2b2d33', own: '#FF7A1A', auction: '#2b2d33' }[style] || '#5a6066';
    const shopW = style === 'store' ? 10 : 0; // the parts store has a shop front left of its one door
    const W = bays * 6 + shopW, D = style === 'inspect' ? 16 : 12, H = style === 'hall' || style === 'scrap' ? 6.2 : 5.5;
    const wall = style === 'hall' || style === 'scrap' ? pbr('corrugated_iron_02', { size: 2, metal: true, color: spec.wall || '#c9ced3' }) : style === 'modern' || style === 'inspect' || style === 'auction' ? pbr('rectangular_facade_tiles', { size: 3, color: spec.wall || '#d8dbe0' }) : m.stucco(own ? '#cfd3d6' : spec.wall || '#d9cdb8');
    const xs = -W / 2 + shopW; // the doors start here
    b.plane(280, 220, m.grass, 0, -0.01, 0);
    b.plane(W + 22, 36, m.asphalt2, 1, 0.005, 4);
    b.box(W, H, 0.3, wall, 0, 0, -D); b.box(0.3, H, D, wall, -W / 2, 0, -D / 2); b.box(0.3, H, D, wall, W / 2, 0, -D / 2);
    const doors = []; for (let k = 0; k < bays; k++) doors.push(xs + 3 + k * 6);
    b.box(W - shopW, H - 4, 0.3, wall, shopW / 2, 4, 0);
    for (let k = 0; k <= bays; k++) { const xl = k === 0 ? xs : doors[k - 1] + 1.7, xr = k === bays ? W / 2 : doors[k] - 1.7; if (xr > xl) b.box(xr - xl, 4, 0.3, wall, (xl + xr) / 2, 0, 0); }
    b.plane(W, D, m.garageFloor, 0, 0.02, -D / 2);
    // roofs
    if (style === 'old' || style === 'tyre') { b.box(W + 0.6, 0.3, D + 0.6, m.trim, 0, H, -D / 2); prism(b, W + 1.2, D + 1.2, 2.2, style === 'old' && rnd() < 0.5 ? m.tiles : m.tin, 0, H + 0.3, -D / 2); }
    else if (style === 'hall' || style === 'scrap') { b.box(W + 0.4, 0.2, D + 0.4, m.tin, 0, H, -D / 2); prism(b, W + 0.8, D + 0.8, 1.4, m.tin, 0, H + 0.2, -D / 2); }
    else { b.box(W + 0.6, 0.5, D + 0.6, m.tin, 0, H, -D / 2); b.box(W + 0.7, 0.9, 0.12, brandMat(fasc), 0, H - 0.3, 0.36); }
    const lifts = !own || eq.includes('alap');
    doors.forEach((dx, k) => {
      const open = own ? true : style === 'inspect' ? true : k !== 2;
      shutter(b, dx, 0.2, 3.4, 3.6, open, rnd);
      if (style === 'inspect') { shutter(b, dx, -D + 0.1, 3.4, 3.6, false, rnd, -1); for (const sd of [-1, 1]) b.box(0.25, 3.8, 0.34, t.stripe, dx + sd * 1.85, 0, 0.05); b.plane(0.9, D - 1, t.cont[3], dx, 0.025, -D / 2); b.box(0.12, 0.1, D - 1, m.yellowPaint, dx - 1.2, 0.02, -D / 2); b.box(0.12, 0.1, D - 1, m.yellowPaint, dx + 1.2, 0.02, -D / 2); }
      if (open) slots.push([dx, 0.02, -D / 2, -Math.PI / 2]);
      if (lifts && style !== 'inspect' && (own || k === 0 || style === 'modern')) for (const sd of [-1, 1]) { b.box(0.35, 3.8, 0.35, m.blueLift, dx + sd * 1.6, 0, -D / 2); b.box(0.12, 0.12, 1.6, m.blueLift, dx + sd * 1.2, 0.5, -D / 2); }
      put(root, 'mounted_fluorescent_lights', 'mounted_fluorescent_lights_a', dx, H - 0.6, -D / 2, 0, 1.2);
      const l = new THREE.PointLight('#eaf2ff', 0, 12, 1.4); l.position.set(dx, H - 1, -D / 2); root.add(l); lights.push({ l, max: 9, inside: true, always: true });
    });
    // inside: tool chests, carts, a welding cart
    if (!own || lifts) { put(root, 'metal_tool_chest', 'metal_tool_chest_chest', W / 2 - 0.7, 0.02, -D + 0.8, 0); put(root, 'hand_truck', 'hand_truck', W / 2 - 1.2, 0.02, -1.2, 0.4); put(root, 'tool_cart', null, doors[0] + 2.3, 0.02, -D / 2 + 1.5, Math.PI / 2, 1); }
    if (style === 'modern' || style === 'hall' || (own && eq.includes('alap'))) put(root, 'portable_welding_cart', null, doors[doors.length - 1] + 2.4, 0.02, -D + 1.2, 0, 1);
    if (spec.tyres) for (let i = 0; i < 14; i++) put(root, 'old_tyre', 'old_tyre', -W / 2 + 1 + (i % 7) * 0.75, 0.02 + Math.floor(i / 7) * 0.22, -D + 0.6, i);
    if (!own || eq.includes('gumi')) { put(root, 'old_tyre', 'old_tyre', W / 2 - 0.8, 0.02, -2.6, 0); put(root, 'old_tyre', 'old_tyre', W / 2 - 0.8, 0.22, -2.6, 0.5); put(root, 'rusted_wheel_rim_01', 'rusted_wheel_rim_01', W / 2 - 1.6, 0.02, -2.2, 0); }
    if (own && eq.includes('fenyezo')) { // paint booth annex on the side
      const bx = W / 2 + 4.5; b.box(8, 4.2, 10, m.panel, bx, 0, -D / 2); b.box(8.3, 0.25, 10.3, m.tin, bx, 4.2, -D / 2);
      b.box(0.9, 1.4, 0.9, m.galv, bx, 4.45, -D / 2 - 2); b.cyl(0.25, 2.2, m.galv, bx + 2, 4.45, -D / 2 + 2);
      const sb = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.6), textSign('FÉNYEZŐ', '', 4.2, 0.6)); sb.position.set(bx, 3.3, -D / 2 + 5.17); root.add(sb);
    }
    // the annexes of each kind
    let xRight = W / 2 + (own && eq.includes('fenyezo') ? 9 : 0), xLeft = -W / 2;
    if (style === 'modern' || style === 'auction') { // a glass reception box on the left
      const rx = -W / 2 - 4.5; xLeft = rx - 4.5;
      b.box(9, 0.25, D, m.plinth, rx, 0, -D / 2); b.box(9, 4.4, 0.3, wall, rx, 0.25, -D + 0.15); b.box(0.3, 4.4, D, wall, rx - 4.35, 0.25, -D / 2);
      b.box(8.6, 4.2, 0.06, m.shopGlass, rx + 0.1, 0.3, -0.05); for (let k = 0; k <= 5; k++) b.box(0.08, 4.2, 0.14, m.alu, rx - 4.2 + k * 8.5 / 5, 0.3, 0);
      b.box(9.4, 0.5, D + 0.4, m.tin, rx, 4.65, -D / 2); b.box(9.5, 0.8, 0.12, brandMat(fasc), rx, 4.45, 0.24);
      b.box(2.4, 1.0, 0.7, m.white, rx - 1, 0.25, -D + 2); for (let i = 0; i < 3; i++) b.box(0.8, 0.45, 0.8, m.iron, rx + 2 + i * 0.9, 0.25, -3);
      const l = new THREE.PointLight('#fff6ea', 0, 14, 1.3); l.position.set(rx, 3.6, -D / 2); root.add(l); lights.push({ l, max: 12, inside: true, always: true });
      for (const k of [0, 1, 2]) put(root, 'planter_box_02', 'planter_box_02', rx - 3 + k * 2.4, 0.02, 1.0, 0, 1.2);
    } else if (style === 'hall' || style === 'scrap') { // a two-storey office annex
      const rx = -W / 2 - 3.5; xLeft = rx - 3.5;
      b.box(7, 6.4, 8, m.panel, rx, 0, -4.5); b.box(7.3, 0.3, 8.3, m.tin, rx, 6.4, -4.5);
      for (const fl of [0, 1]) for (const wx of [-1.8, 1.2]) b.box(1.6, 1.3, 0.05, m.glass, rx + wx, 1.2 + fl * 3.1, -0.48);
      b.box(1.0, 2.2, 0.06, m.door, rx + 2.6, 0, -0.47);
    } else if (style === 'wash') { // an open wash canopy with three places on the right
      const cx0 = W / 2 + 1; xRight = cx0 + 15.5;
      for (let k = 0; k <= 3; k++) for (const pz of [-0.5, -9.5]) b.box(0.3, 4.2, 0.3, m.white, cx0 + k * 5, 0, pz);
      b.box(15.6, 0.5, 10, m.white, cx0 + 7.5, 4.2, -5); b.box(15.7, 0.7, 0.12, brandMat(fasc), cx0 + 7.5, 4.15, 0.05);
      b.plane(15, 9.6, m.garageFloor, cx0 + 7.5, 0.025, -5);
      for (let k = 0; k < 3; k++) { slots.unshift([cx0 + 2.5 + k * 5, 0.03, -5, -Math.PI / 2]); put(root, 'WetFloorSign_01', null, cx0 + 0.8 + k * 5, 0.03, -0.9, rnd(), 1.1); b.box(0.5, 1.2, 0.5, m.yellowPaint, cx0 + 4.4 + k * 5, 0, -9); b.cyl(0.03, 1.4, m.iron, cx0 + 4.4 + k * 5, 1.2, -9, 5); }
      const cs = new THREE.Mesh(new THREE.PlaneGeometry(7, 0.6), textSign('KÉZI MOSÁS · POLÍROZÁS', '', 7, 0.6, fasc)); cs.position.set(cx0 + 7.5, 4.45, 0.13); root.add(cs);
      b.box(W - 1, 2.6, 0.06, m.shopGlass, 0, 1.0, 0.18);
    } else if (style === 'inspect') { // a flagpole, a waiting room and the lane markings on the yard
      const rx = -W / 2 - 4; xLeft = rx - 4;
      b.box(8, 3.6, 7, m.stucco('#eef0f2'), rx, 0, -3.5); b.box(8.3, 0.3, 7.3, m.tin, rx, 3.6, -3.5); b.box(6, 1.6, 0.05, m.glass, rx, 1.0, 0.03);
      for (const dx of doors) for (let k = 0; k < 4; k++) b.plane(0.4, 1.6, m.yellowPaint, dx, 0.03, 3 + k * 3);
      for (const fx of [-2, 0, 2]) { b.cyl(0.05, 8, m.galv, rx + fx, 0, 4); const f = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.9), new THREE.MeshStandardMaterial({ color: ['#c8102e', '#ffffff', '#477050'][fx / 2 + 1], side: THREE.DoubleSide, roughness: 0.8 })); f.position.set(rx + fx + 0.7, 7.4, 4); f.userData.flag = fx + 5; root.add(f); }
    } else if (style === 'tyre') { // tyre stacks and a rack in front
      for (let s2 = 0; s2 < 6; s2++) for (let k = 0; k < 4 + (s2 % 3); k++) put(root, 'old_tyre', 'old_tyre', -W / 2 + 1 + s2 * 0.8, 0.02 + k * 0.22, 1.2, s2 + k, 1);
      b.box(4, 0.06, 0.6, m.steel, W / 2 - 2.5, 1.0, 1.0); b.box(4, 0.06, 0.6, m.steel, W / 2 - 2.5, 1.8, 1.0);
      for (let k = 0; k < 5; k++) put(root, 'rusted_wheel_rim_02', null, W / 2 - 4.2 + k * 0.85, 1.25, 1.0, 0, 1.8);
      put(root, 'tire_pump', null, doors[0] - 2.2, 0.02, 0.8, 0, 1);
    } else if (style === 'store') { // a shop front with a display window
      b.box(shopW, 3.4, 0.06, m.shopGlass, -W / 2 + shopW / 2, 0.3, 0.05); for (let k = 0; k <= 4; k++) b.box(0.09, 3.4, 0.14, m.alu, -W / 2 + k * shopW / 4, 0.3, 0.06);
      b.box(shopW, 1.6, 0.3, wall, -W / 2 + shopW / 2, 3.7, 0); b.box(2.2, 2.4, 0.07, m.door, -W / 2 + shopW / 2, 0.3, 0.1);
      for (let k = 0; k < 4; k++) put(root, 'cardboard_box_01', null, -W / 2 + 1.5 + k * 0.5, 0.02, -2, k, 1.3);
      const l = new THREE.PointLight('#fff6ea', 0, 14, 1.3); l.position.set(-W / 2 + shopW / 2, 3.4, -D / 2); root.add(l); lights.push({ l, max: 12, inside: true, always: true });
    }
    const name = own ? spec.company || 'Saját szerviz' : spec.sign || 'Kovács és Fia', sub = own ? 'Autójavító műhely · Szerviz' : spec.sub || 'Autójavító · Szerviz · Műszaki vizsga';
    const sgw = Math.min(10, W - 2), sg = new THREE.Mesh(new THREE.PlaneGeometry(sgw, 1.2), textSign(name, sub, sgw, 1.2, style === 'old' || style === 'own' || style === 'hall' || style === 'scrap' ? undefined : fasc));
    sg.position.set(style === 'store' ? -W / 2 + shopW / 2 : 0, 4.6, 0.17 + (style === 'modern' || style === 'wash' || style === 'inspect' || style === 'auction' ? 0.25 : 0)); root.add(sg);
    put(root, 'industrial_wall_lamp', 'industrial_wall_lamp', -W / 2 + 2, 4.3, 0.17, 0); put(root, 'industrial_wall_lamp', 'industrial_wall_lamp', W / 2 - 2, 4.3, 0.17, 0);
    put(root, 'security_camera_01', null, W / 2 - 0.3, H - 0.5, 0.3, -Math.PI * 0.75, 1.2);
    // the yard: a chain fence, or corrugated sheets round a scrapyard
    const fx0 = xLeft - 4, fx1 = xRight + 6;
    if (style === 'scrap') { for (const [x0f, z0f, x1f, z1f] of [[fx0, 2, fx0, 22], [fx1, 2, fx1, 22], [fx0, 22, -3, 22], [3, 22, fx1, 22]]) { const len = Math.hypot(x1f - x0f, z1f - z0f); b.box(len, 2.4, 0.08, pbr('corrugated_iron_02', { size: 2, metal: true, color: '#8f8a80' }), (x0f + x1f) / 2, 0, (z0f + z1f) / 2, -Math.atan2(z1f - z0f, x1f - x0f)); } }
    else { chainFence(b, [[fx0, 2], [fx0, 22], [-3, 22]]); chainFence(b, [[3, 22], [fx1, 22], [fx1, 2]]); }
    const yard = []; for (let i = 0; i < Math.max(4, Math.floor((fx1 - fx0 - 4) / 3)); i++) yard.push([fx0 + 3 + i * 3, 0.02, 9, -Math.PI / 2]);
    for (let i = 0; i <= yard.length; i++) if (style !== 'scrap') b.plane(0.1, 4.8, m.white, fx0 + 1.5 + i * 3, 0.03, 9);
    if (own) slots.push(...yard); else { slots.push(...yard); for (const p of yard.slice(4)) if (rnd() < 0.55) others.push([p[0], 0, p[2], p[3] + (rnd() - 0.5) * 0.04]); }
    if (style === 'scrap' || spec.wrecks) { // wrecks in rows, some stacked two high
      for (let i = 0; i < 10; i++) { const x = fx0 + 3 + (i % 5) * 3.2, z = 14.5 + Math.floor(i / 5) * 5; others.push([x, 0, z, -Math.PI / 2 + (rnd() - 0.5) * 0.3]); if (rnd() < 0.5) others.push([x + (rnd() - 0.5) * 0.3, 1.45, z, -Math.PI / 2 + (rnd() - 0.5) * 0.4]); }
      for (let k = 0; k < 2; k++) b.box(2.44, 2.6, 6.06, t.cont[k], fx1 - 3 - k * 3, 0.02, 14);
      for (let k = 0; k < 4; k++) put(root, 'Barrel_02', 'Barrel_02', fx1 - 9 + k * 0.6, 0.02, 19.5, rnd() * 6, 1);
    }
    if (style === 'auction') { // a covered parking canopy over the yard
      for (let k = 0; k <= 4; k++) b.box(0.25, 3.4, 0.25, m.galv, fx0 + 2 + k * (fx1 - fx0 - 4) / 4, 0, 6.2);
      b.box(fx1 - fx0 - 3, 0.2, 6.4, m.tin, (fx0 + fx1) / 2, 3.4, 9);
    }
    put(root, 'Barrel_02', 'Barrel_02', xRight - 0.7, 0.02, -D - 0.8, 0, 1); put(root, 'propane_tank', null, xRight + 0.6, 0.02, -2, 0, 1.2);
    // the street and the neighbourhood
    const lanes = street(23, 37, -120, 120);
    for (let lx = -60; lx <= 60; lx += 24) streetLamp(root, lx, 23.4, 0, lights);
    const nb = [...bizRow(root, b, -120, fx0 - 3, 21.8, rnd, nightWins, lights), ...bizRow(root, b, fx1 + 3, 120, 21.8, rnd, nightWins, lights, ['office', 'retail', 'yard', 'warehouse', 'fuel'])];
    nb.push(...across(root, 37.4, (bb, g) => bizRow(g, bb, -120, 120, 0, rnd, nightWins, lights, ['retail', 'warehouse', 'office', 'yard', 'fuel'])));
    backdrop(b, -130, 130, -D - 16, rnd, root);
    for (const p of nb) if (rnd() < 0.4) others.push(p);
    for (const px of lanes.spots) { if (Math.abs(px) < 4) continue; if (rnd() < 0.3) others.push(parked(px, lanes.near)); if (rnd() < 0.3) others.push(parked(px, lanes.far)); }
    put(root, 'tree_small_02', null, fx1 + 1.6, 0, 18, 1, 1.4); put(root, 'tree_small_02', null, fx0 - 1.6, 0, 6, 2, 1.3);
    // the car the player came with, inside the gate
    arrive = [fx0 + 2.6, 0.02, 18.5, -Math.PI / 2];
    const cxF = (xLeft + xRight) / 2;
    focus = { target: [cxF, 1.6, -2], dist: 16 + (xRight - xLeft) * 0.7, theta: 0.3, phi: 1.12, thetaNarrow: 0.5 }; bounds = 40 + W; maxDist = 40 + (xRight - xLeft) * 1.5;
  }
  b.build(root);

  // cars: ours (clickable) on their slots, strangers' parked around
  if (spec.stock) { // a dealer's yard: every car of its stock stands here and opens its ad; empty places get strangers' cars
    spec.stock.forEach((x, i) => {
      const s = slots[i]; if (!s) return;
      const car = buildCar(x.car, { nowYear }); car.position.set(s[0], s[1], s[2]); car.rotation.y = s[3];
      car.userData.pick = { listing: x.id }; root.add(car); picks.push(car);
    });
    for (const s of slots.slice(spec.stock.length + 1)) if (rnd() < 0.5) others.push(s);
  }
  const own = spec.stock ? [] : spec.kind === 'seller' ? [spec.car || null] : spec.cars || [];
  own.forEach((c, i) => {
    const s = slots[i]; if (!s || !c) return;
    const car = buildCar(c, { nowYear }); car.position.set(s[0], s[1], s[2]); car.rotation.y = s[3];
    car.userData.pick = spec.kind === 'seller' ? { listing: spec.listingId } : { car: c.id };
    root.add(car); picks.push(car);
  });
  if (spec.ownCar) { // the car the player came with: on the street, or by the office, in front of the garage, in the staff car park
    const car = buildCar(spec.ownCar, { nowYear }); const p = arrive || others.shift() || [-10, 0, 8.5, 0];
    car.position.set(p[0], p[1] || 0, p[2]); car.rotation.y = arrive ? p[3] : 0; car.userData.pick = { car: spec.ownCar.id }; root.add(car); picks.push(car);
  }
  for (const [x, y, z, ry, lvl] of others) { const car = buildCar(strangerCar(rnd, nowYear, lvl || 0), { nowYear }); car.position.set(x, y, z); car.rotation.y = ry; root.add(car); }

  root.traverse(o => { if (o.isMesh && !o.userData.noShadow) { o.castShadow = true; o.receiveShadow = true; } });
  return { root, lights, picks, focus, bounds, slots, maxDist };
}

export function disposeScene(sc) {
  sc.root.traverse(o => { if (o.userData.dims) disposeCar(o); });
  sc.root.traverse(o => { if (o.geometry) o.geometry.dispose(); });
}

// Lights for the hour: street, flood and interior lights fade in at dusk; window glow at night.
export function lightScene(sc, h, t) {
  const night = h < 6.5 || h > 19.5 ? 1 : h < 8 ? (8 - h) / 1.5 : h > 18 ? (h - 18) / 1.5 : 0;
  for (const L of sc.lights) { L.l.intensity = L.max * (L.always ? 0.4 + night * 0.6 : L.inside ? 0.25 + night * 0.75 : night); if (L.glow) L.glow.opacity = night * 0.9; }
  const m = mats(); m.glassLit.emissiveIntensity = night * 1.6;
  const after6 = (h - 18 + 24) % 24; // hours since 18:00
  m.glassLitB.forEach((g, i) => {
    const on = after6 < WIN_OFF[i] || (i <= 2 && h >= 5.5 && h < 12);
    // a light goes out over a few minutes of game time, not all at once
    const fade = Math.max(0, Math.min(1, (WIN_OFF[i] - after6) * 4));
    g.emissiveIntensity = i === 7 ? night * 0.38 : night * 1.6 * (on ? (after6 < WIN_OFF[i] ? fade : 1) : 0);
  }); m.bulb.emissiveIntensity = night * 3;
  sc.root.traverse(o => { if (o.userData.flag !== undefined) o.rotation.y = Math.sin(t / 500 + o.userData.flag) * 0.25; });
  return night;
}
