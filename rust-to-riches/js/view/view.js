// The game's view: the 2D city map while travelling and the 3D scene of the place the player is at.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { buildScene, disposeScene, lightScene } from './local3d.js';
import { skyHDR } from './assets.js';
import * as MAP from './map2d.js';

let renderer, mapCanvas, container, onPick, raycaster, pointer, mode = 'map', sky = null;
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
  Object.assign(L.controls, { enableDamping: true, dampingFactor: 0.08, minDistance: 3, maxDistance: 60, maxPolarAngle: 1.62, screenSpacePanning: false });
  L.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
  L.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  L.controls.addEventListener('start', () => { L.moved = true; });
  L.hemi = new THREE.HemisphereLight('#ffffff', '#6b6a55', 0.35); L.scene.add(L.hemi);
  L.sun = new THREE.DirectionalLight('#fff3dc', 2.6); L.sun.castShadow = true; L.sun.shadow.mapSize.set(2048, 2048); L.sun.shadow.bias = -0.0003; L.sun.shadow.normalBias = 0.02;
  Object.assign(L.sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 160 });
  L.scene.add(L.sun, L.sun.target);
  raycaster = new THREE.Raycaster(); pointer = new THREE.Vector2();
  const setPointer = e => { const r = renderer.domElement.getBoundingClientRect(); pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };
  let down = null;
  renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6 || !L.sc) return;
    setPointer(e); raycaster.setFromCamera(pointer, L.camera);
    const hit = raycaster.intersectObjects(L.sc.picks, true)[0];
    if (hit) { let o = hit.object; while (o && !o.userData.pick) o = o.parent; if (o) onPick(o.userData.pick); }
  });
  renderer.domElement.addEventListener('pointermove', e => {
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
  L.moved = false;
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
  if (L.sc) { L.scene.remove(L.sc.root); disposeScene(L.sc); }
  L.sc = buildScene(spec); L.key = key; L.place = spec.place;
  L.scene.add(L.sc.root);
  L.controls.maxDistance = L.sc.maxDist || Math.max(30, L.sc.bounds * 1.4);
  if (!keepCam) aimLocal();
  return true;
}
export function resetLocalCam() { if (L.sc) aimLocal(); }

// game units (100 m) in, as the rest of the game uses them
export function focus(x, z, dist = 40) { MAP.focus(x * 100, z * 100, dist / 14); }
export function syncMap(S, PROPERTIES, SHOP, selected) { MAP.sync(S, PROPERTIES, SHOP, selected, syncMap.staff); }
export function syncStaff(list) { syncMap.staff = list; }

function dayK(h) { return Math.max(0, Math.min(1, Math.sin((h - 6) / 12 * Math.PI) + 0.25)); }
const nightSky = new THREE.Color('#0d1430'), daySky = new THREE.Color('#a9c6e2'), dusk = new THREE.Color('#e7a172');

export function frame(S, playerAt) {
  const now = performance.now(), d = new Date(S.t), h = d.getHours() + d.getMinutes() / 60, k = dayK(h);
  if (mode === 'map') { MAP.setPlayerAt(playerAt); MAP.frame(1 - Math.min(1, k * 1.6), now); return; }
  if (!L.sc) return;
  const a = (h - 6) / 12 * Math.PI;
  const night = lightScene(L.sc, h, now);
  if (sky && k > 0.35) { L.scene.background = sky.bg; L.scene.backgroundIntensity = 0.35 + k * 0.65; }
  else { if (!(L.scene.background instanceof THREE.Color)) L.scene.background = new THREE.Color(); L.scene.background.copy(nightSky).lerp(daySky, k); if ((h > 6 && h < 8.5) || (h > 17 && h < 19.5)) L.scene.background.lerp(dusk, 0.3); }
  L.scene.fog.color.copy(nightSky).lerp(new THREE.Color('#c9d6e2'), k);
  L.scene.environmentIntensity = 0.12 + k * 0.88;
  L.sun.intensity = k * 2.8; L.hemi.intensity = 0.08 + k * 0.3;
  L.sun.color.set(h < 8.5 || h > 17 ? '#ffd2a1' : '#fff3dc');
  L.sun.position.set(Math.cos(a) * 40, 12 + Math.sin(Math.max(0.25, a)) * 45, 26); L.sun.target.position.set(0, 0, 0);
  renderer.toneMappingExposure = 1.0 + night * 0.25;
  L.controls.update();
  renderer.render(L.scene, L.camera);
}
