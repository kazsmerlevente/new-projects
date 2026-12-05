// The game's view: the 2D city map while travelling and the 3D scene of the place the player is at.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { buildScene, disposeScene, lightScene } from './local3d.js';
import { skyHDR } from './assets.js';
import * as MAP from './map2d.js';

let renderer, mapCanvas, container, onPick, raycaster, pointer, mode = 'map', sky = null, onMove = null;
export function onUserMove(f) { onMove = f; }
const L = { scene: null, camera: null, controls: null, sun: null, hemi: null, sc: null, key: '' };

export function initMap(cont, layer, pick, geo) {
  onPick = pick; container = cont;
  if (layer) layer.style.display = 'none';
  mapCanvas = document.createElement('canvas'); mapCanvas.className = 'map2d'; container.appendChild(mapCanvas);
  if (geo) MAP.useData(geo.base, geo.roads, geo.bld);
  if (geo && geo.hu) MAP.useCountry(geo.hu.hu, geo.hu.roads, geo.hu.index);
  MAP.init(mapCanvas, pick);
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.domElement.className = 'place3d';
  container.appendChild(renderer.domElement);
  L.scene = new THREE.Scene(); L.scene.background = new THREE.Color('#a9cbe8'); L.scene.fog = new THREE.Fog('#c9d6e2', 70, 190);
  skyHDR(renderer).then(s => { sky = s; L.scene.environment = s.env; }).catch(() => {});
  L.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 400);
  L.controls = new OrbitControls(L.camera, renderer.domElement);
  Object.assign(L.controls, { enableDamping: true, dampingFactor: 0.08, minDistance: 3, maxDistance: 60, maxPolarAngle: 1.45, screenSpacePanning: false, zoomToCursor: true, rotateSpeed: 0.7, panSpeed: 1.1 });
  L.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
  L.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  L.controls.addEventListener('start', () => { L.moved = true; L.tw = null; });
  renderer.domElement.addEventListener('wheel', () => { if (onMove) onMove(); }, { passive: true });
  L.hemi = new THREE.HemisphereLight('#ffffff', '#6b6a55', 0.35); L.scene.add(L.hemi);
  L.sun = new THREE.DirectionalLight('#fff3dc', 2.6); L.sun.castShadow = true; L.sun.shadow.mapSize.set(2048, 2048); L.sun.shadow.bias = -0.0003; L.sun.shadow.normalBias = 0.02;
  Object.assign(L.sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 160 });
  L.scene.add(L.sun, L.sun.target);
  raycaster = new THREE.Raycaster(); pointer = new THREE.Vector2();
  const setPointer = e => { const r = renderer.domElement.getBoundingClientRect(); pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };
  let down = null;
  renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; down.moved = false; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6 || !L.sc) return;
    setPointer(e); raycaster.setFromCamera(pointer, L.camera);
    const hit = raycaster.intersectObjects(L.sc.picks, true)[0];
    if (hit) { let o = hit.object; while (o && !o.userData.pick) o = o.parent; if (o) onPick(o.userData.pick); }
  });
  renderer.domElement.addEventListener('pointermove', e => {
    if (e.buttons && down && !down.moved && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8) { down.moved = true; if (onMove) onMove(); }
    if (!L.sc || e.buttons) return;
    setPointer(e); raycaster.setFromCamera(pointer, L.camera);
    renderer.domElement.style.cursor = raycaster.intersectObjects(L.sc.picks, true).length ? 'pointer' : '';
  });
  const ro = new ResizeObserver(() => { const w = container.clientWidth, h = container.clientHeight; renderer.setSize(w, h); L.camera.aspect = w / h; L.camera.updateProjectionMatrix(); if (L.sc && !L.moved) aimLocal(); });
  ro.observe(container);
  setMode('map');
}

// ---------- modes ----------
export const getMode = () => mode;
export function setMode(m) {
  if (m === 'local' && !L.sc) m = 'map';
  mode = m;
  mapCanvas.style.display = m === 'map' ? '' : 'none';
  renderer.domElement.style.display = m === 'local' ? '' : 'none';
  L.controls.enabled = m === 'local';
}
function aimLocal() {
  L.moved = false; L.want = 0;
  const f = L.sc.focus, t = new THREE.Vector3(...f.target);
  const narrow = L.camera.aspect < 1, dist = f.dist * Math.min(2.1, Math.max(1, 1.3 / L.camera.aspect));
  if (narrow) t.y -= 1.5; // the panel covers the lower half on phones
  L.controls.target.copy(t);
  const th = narrow && f.thetaNarrow !== undefined ? f.thetaNarrow : f.theta, d2 = L.sc.maxDist ? Math.min(dist, L.sc.maxDist) : dist;
  L.camera.position.set(t.x + d2 * Math.sin(f.phi) * Math.sin(th), t.y + d2 * Math.cos(f.phi), t.z + d2 * Math.sin(f.phi) * Math.cos(th));
}
// spec: see local3d.buildScene; spec.place identifies the place (camera is kept while it stays). key: rebuild only when it changes.
export function setLocal(spec, key) {
  if (L.key === key && L.sc) return false;
  const keepCam = L.sc && L.place === spec.place;
  if (L.sc) { highlight(null); L.scene.remove(L.sc.root); disposeScene(L.sc); }
  L.sc = buildScene(spec); L.key = key; L.place = spec.place; if (!keepCam) L.tw = null;
  L.solids = []; L.sc.root.traverse(o => { if (o.isMesh && o.userData.solid) L.solids.push(o); }); L.want = 0; L.lastCam = '';
  L.scene.add(L.sc.root);
  L.controls.maxDistance = L.sc.maxDist || Math.max(30, L.sc.bounds * 1.4);
  if (!keepCam) aimLocal();
  return true;
}
// The car being looked at: a pulsing orange ring on the ground around it.
let HL = null;
export function highlight(pick) {
  const obj = pick && L.sc ? L.sc.picks.find(o => { const q = o.userData.pick || {}; return (pick.listing && q.listing === pick.listing) || (pick.car && q.car === pick.car); }) : null;
  if (HL && HL.obj === obj) return !!obj;
  if (HL) { L.scene.remove(HL.grp); HL.grp.traverse(o => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } }); HL = null; }
  if (!obj) return false;
  const box = new THREE.Box3().setFromObject(obj), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  const grp = new THREE.Group();
  // an ellipse hugging the car's footprint, so it marks this one car even in a tight row
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.84, 1, 64), new THREE.MeshBasicMaterial({ color: '#FF7A1A', transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.scale.set(sz.x / 2 + 0.55, sz.z / 2 + 0.55, 1); ring.position.set(c.x, box.min.y + 0.05, c.z); ring.renderOrder = 5;
  grp.add(ring); L.scene.add(grp);
  HL = { obj, grp, ring, c, size: Math.max(sz.x, sz.z) };
  return true;
}
// Bring the camera to the car being looked at.
export function focusPick() {
  if (!HL || mode !== 'local') return false;
  if (L.tw) stepTween(1);
  const t0 = L.controls.target.clone(), p0 = L.camera.position.clone(), off = p0.clone().sub(t0);
  const d = Math.max(L.controls.minDistance, Math.min(L.controls.maxDistance, HL.size * 1.7 + 3.5 / Math.min(1, L.camera.aspect)));
  off.y = Math.max(off.y, off.length() * 0.45); off.setLength(d);
  L.controls.target.set(HL.c.x, Math.max(0.6, HL.c.y), HL.c.z); L.camera.position.copy(L.controls.target).add(off);
  L.moved = true; clampTarget(); tweenTo(t0, p0);
  return true;
}
export function resetLocalCam() { if (!L.sc) return; const t = L.controls.target.clone(), p = L.camera.position.clone(); aimLocal(); tweenTo(t, p); }
// animate from the given target and camera position to the ones now set (the camera keeps its distance curve, no cut through the scene)
function tweenTo(t0, p0) {
  const t1 = L.controls.target.clone(), p1 = L.camera.position.clone();
  L.tw = { t0, o0: p0.clone().sub(t0), t1, o1: p1.clone().sub(t1), s: performance.now(), d: 320 }; L.want = 0;
  L.controls.target.copy(t0); L.camera.position.copy(p0);
}
// on-screen buttons and keys in the 3D view: zoom, turn and move the view
const UP = new THREE.Vector3(0, 1, 0);
export function nudge3d(c) {
  if (!L.sc) return;
  if (L.tw) stepTween(1);
  const t = L.controls.target.clone(), p = L.camera.position.clone(), off = p.clone().sub(t);
  if (c === 'home') { resetLocalCam(); return; }
  L.moved = true;
  const t1 = t.clone(), o1 = off.clone();
  if (c === 'in' || c === 'out') o1.setLength(Math.max(L.controls.minDistance, Math.min(L.controls.maxDistance, off.length() * (c === 'in' ? 0.72 : 1.38))));
  else if (c === 'rl' || c === 'rr') o1.applyAxisAngle(UP, c === 'rl' ? -Math.PI / 6 : Math.PI / 6);
  else {
    const fw = new THREE.Vector3(-off.x, 0, -off.z).normalize(), rt = new THREE.Vector3().crossVectors(fw, UP), st = Math.max(2.5, off.length() * 0.28);
    if (c === 'up') t1.addScaledVector(fw, st); if (c === 'down') t1.addScaledVector(fw, -st);
    if (c === 'right') t1.addScaledVector(rt, st); if (c === 'left') t1.addScaledVector(rt, -st);
  }
  L.controls.target.copy(t1); L.camera.position.copy(t1).add(o1); clampTarget();
  tweenTo(t, p);
}
function stepTween(k) {
  const w = L.tw, e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
  const o = w.o0.clone().lerp(w.o1, e).setLength(w.o0.length() + (w.o1.length() - w.o0.length()) * e);
  L.controls.target.copy(w.t0).lerp(w.t1, e); L.camera.position.copy(L.controls.target).add(o);
  if (k >= 1) L.tw = null;
}
// Walls stop the camera: it may not pass into a building. A ray from the point looked at to the camera; if a wall, roof or
// shop window is in the way, the camera stays just in front of it (and goes back out when the view turns away from it).
const wallRay = new THREE.Raycaster();
function collide() {
  const t = L.controls.target, off = L.camera.position.clone().sub(t), d = off.length();
  L.want = d;
  if (!L.solids || !L.solids.length || d < 0.5) return;
  const key = `${t.x.toFixed(2)},${t.y.toFixed(2)},${t.z.toFixed(2)},${off.x.toFixed(2)},${off.y.toFixed(2)},${off.z.toFixed(2)}`;
  if (key === L.lastCam) { if (L.cut) L.camera.position.copy(L.cut); return; }
  L.lastCam = key; L.cut = null;
  // a view point inside a building (a showroom, a service bay) is looked at from outside over its roof: no walls then
  wallRay.set(t, UP); wallRay.far = 30; if (wallRay.intersectObjects(L.solids, false).length) return; // a roof over it
  wallRay.set(t, off.clone().divideScalar(d)); wallRay.far = d + 0.3;
  const hit = wallRay.intersectObjects(L.solids, false)[0];
  if (!hit) return;
  const keep = Math.max(0.4, hit.distance - 0.45);
  if (keep < d) { L.camera.position.copy(t).addScaledVector(off.divideScalar(d), keep); L.cut = L.camera.position.clone(); }
}
// keep the view over the place: the target may not wander off beyond the scene
function clampTarget() {
  const f = L.sc.focus.target, b = Math.max(12, L.sc.bounds * 0.55), t = L.controls.target;
  const dx = Math.max(f[0] - b, Math.min(f[0] + b, t.x)) - t.x, dz = Math.max(f[2] - b, Math.min(f[2] + b, t.z)) - t.z, dy = Math.max(0, Math.min(8, t.y)) - t.y;
  if (dx || dz || dy) { t.x += dx; t.z += dz; t.y += dy; L.camera.position.x += dx; L.camera.position.z += dz; L.camera.position.y += dy; }
}

// game units (100 m) in, as the rest of the game uses them
export function nudge(c) { if (mode === 'local') nudge3d(c); else if (c === 'home') return false; else MAP.nudge(c); return true; }
export function focus(x, z, dist = 40) { MAP.focus(x * 100, z * 100, dist / 14); }
export function syncMap(S, PROPERTIES, SHOP, selected) { MAP.sync(S, PROPERTIES, SHOP, selected, syncMap.staff); }
export function syncStaff(list) { syncMap.staff = list; }

// Direction toward the sun (unit vector; south = +z, east = +x) for Budapest (47.5 N, 19 E) at a local date and time.
function sunDir(d) {
  const doy = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5), rad = Math.PI / 180;
  const dst = d.getMonth() > 2 && d.getMonth() < 10 ? 1 : 0; // summer time, roughly April to October
  const solar = d.getHours() + d.getMinutes() / 60 + 16 / 60 - 1 - dst; // 19 E is 16 min ahead of the CET meridian
  const dec = 23.44 * rad * Math.sin(2 * Math.PI * (284 + doy) / 365), lat = 47.5 * rad, ha = (solar - 12) * 15 * rad;
  const el = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ha));
  const az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(lat) - Math.tan(dec) * Math.cos(lat)); // from south, + toward west
  // the light itself stays a little higher than the real sun (a winter sun under 20 degrees, and any low sun, would leave every street in
  // the shade of the houses across it): the shadows still turn with the hour and grow long in winter and at dusk
  const e = 0.55 + 0.5 * Math.max(el, 0);
  return { x: -Math.sin(az) * Math.cos(e), y: Math.sin(e), z: Math.cos(az) * Math.cos(e), el };
}
function dayK(h) { return Math.max(0, Math.min(1, Math.sin((h - 6) / 12 * Math.PI) + 0.25)); }
const nightSky = new THREE.Color('#0d1430'), daySky = new THREE.Color('#a9c6e2'), dusk = new THREE.Color('#e7a172');

export function frame(S, playerAt) {
  const now = performance.now(), d = new Date(S.t), h = d.getHours() + d.getMinutes() / 60, k = dayK(h);
  if (mode === 'map') { MAP.setPlayerAt(playerAt); MAP.frame(1 - Math.min(1, k * 1.6), now); return; }
  if (!L.sc) return;
  const night = lightScene(L.sc, h, now);
  if (sky && k > 0.35) { L.scene.background = sky.bg; L.scene.backgroundIntensity = 0.35 + k * 0.65; }
  else { if (!(L.scene.background instanceof THREE.Color)) L.scene.background = new THREE.Color(); L.scene.background.copy(nightSky).lerp(daySky, k); if ((h > 6 && h < 8.5) || (h > 17 && h < 19.5)) L.scene.background.lerp(dusk, 0.3); }
  L.scene.fog.color.copy(nightSky).lerp(new THREE.Color('#c9d6e2'), k);
  L.scene.environmentIntensity = 0.05 + k * 0.95; // at night the street lamps light the scene
  L.sun.intensity = k * 2.8; L.hemi.intensity = 0.05 + k * 0.53;
  L.sun.color.set(h < 8.5 || h > 17 ? '#ffd2a1' : '#fff3dc');
  // the real sun over Budapest for the date and hour: low and long shadows in winter, short ones at a summer noon
  const sd = sunDir(d), t0 = L.controls.target;
  L.sun.intensity *= Math.min(1, Math.max(0, sd.el / 0.12));
  L.sun.position.set(t0.x + sd.x * 80, sd.y * 80, t0.z + sd.z * 80); L.sun.target.position.set(t0.x, 0, t0.z);
  renderer.toneMappingExposure = 1.0 + night * 0.25;
  if (L.tw) stepTween(Math.min(1, (now - L.tw.s) / L.tw.d));
  else if (L.want) { const o = L.camera.position.clone().sub(L.controls.target); if (o.lengthSq() > 1e-6) L.camera.position.copy(L.controls.target).addScaledVector(o.normalize(), L.want); } // the distance the player chose, before walls shortened it
  if (HL) { HL.ring.material.opacity = 0.75 + 0.25 * Math.sin(now / 260); }
  L.controls.update(); clampTarget(); collide();
  renderer.render(L.scene, L.camera);
}
// for checks: where the 3D camera is and what it looks at
export const camInfo = () => ({ p: L.camera.position.toArray().map(v => +v.toFixed(2)), t: L.controls.target.toArray().map(v => +v.toFixed(2)) });
