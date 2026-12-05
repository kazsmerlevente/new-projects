// Loading and caching of the CC0 assets from Poly Haven (assets/ph): PBR textures, glTF props and the sky HDRI.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

const base = new URL('../../assets/ph/', import.meta.url).href;
const texLoader = new THREE.TextureLoader(), gltfLoader = new GLTFLoader();
// Binary assets are stored as base64 text (<file>.txt) so that every host serves them; this returns a blob URL of the bytes.
export function binURL(url) {
  return fetch(url + '.txt').then(r => { if (!r.ok) throw new Error(url); return r.text(); })
    .then(b => fetch('data:application/octet-stream;base64,' + b.trim())).then(r => r.blob()).then(b => URL.createObjectURL(b));
}
export function binBuffer(url) {
  return fetch(url + '.txt').then(r => { if (!r.ok) throw new Error(url); return r.text(); })
    .then(b => fetch('data:application/octet-stream;base64,' + b.trim())).then(r => r.arrayBuffer());
}
const texCache = new Map(), modelCache = new Map(), matCache = new Map();

function loadTex(file, srgb) {
  if (texCache.has(file)) return texCache.get(file);
  const t = texLoader.load(base + 'tex/' + file);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(file, t); return t;
}

// A PBR material from a texture set. size: metres covered by one texture repeat.
// The returned material uses world-scale UVs set by uvBox / uvPlane below.
export function pbr(name, o = {}) {
  const key = name + JSON.stringify(o);
  if (matCache.has(key)) return matCache.get(key);
  const set = (f, srgb) => { const t = loadTex(f, srgb).clone(); t.needsUpdate = true; t.repeat.set(1 / (o.size || 2), 1 / (o.size || 2)); return t; };
  const arm = set(`${name}_arm.webp`);
  const m = new THREE.MeshStandardMaterial({
    map: set(`${name}_diff.webp`, true), normalMap: set(`${name}_nor.webp`), roughnessMap: arm, metalnessMap: o.metal ? arm : null, aoMap: arm,
    color: o.color || '#ffffff', roughness: o.roughness ?? 1, metalness: o.metal ? 1 : 0, normalScale: new THREE.Vector2(o.normal ?? 1, o.normal ?? 1),
  });
  if (o.aoIntensity !== undefined) m.aoMapIntensity = o.aoIntensity;
  matCache.set(key, m); return m;
}

// World-space UVs so textures keep their real size whatever the box or plane size.
export function uvBox(geo) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  geo.computeBoundingBox();
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (ay >= ax && ay >= az) uv.setXY(i, x, z); else if (ax >= az) uv.setXY(i, z, y); else uv.setXY(i, x, y);
  }
  uv.needsUpdate = true; return geo;
}

// Load a glTF once; returns a promise of a fresh clone. part: name of a top-level node to keep.
export function model(name, part) {
  if (!modelCache.has(name)) modelCache.set(name, binURL(base + 'models/' + name + '.glb').then(u => gltfLoader.loadAsync(u)).then(g => { g.scene.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } }); return g.scene; }));
  return modelCache.get(name).then(sc => {
    let src = sc;
    if (part) { src = sc.children.find(c => c.name === part) || sc; }
    const c = src.clone(true);
    if (part) c.position.set(0, c.position.y, 0);
    return c;
  });
}
// Place a model when it is loaded.
export function put(parent, name, part, x, y, z, ry = 0, s = 1) {
  const holder = new THREE.Group(); holder.position.set(x, y, z); holder.rotation.y = ry; holder.scale.setScalar(s); parent.add(holder);
  model(name, part).then(m => holder.add(m)).catch(() => {});
  return holder;
}

let envPromise = null;
export function skyHDR(renderer) {
  if (!envPromise) envPromise = binURL(base + 'hdri/kloofendal_48d_partly_cloudy_puresky.hdr').then(u => new RGBELoader().loadAsync(u)).then(t => {
    t.mapping = THREE.EquirectangularReflectionMapping;
    const pm = new THREE.PMREMGenerator(renderer);
    return { bg: t, env: pm.fromEquirectangular(t).texture };
  });
  return envPromise;
}
let studioPromise = null;
export function studioHDR(renderer) {
  if (!studioPromise) studioPromise = binURL(base + 'hdri/studio_small_08.hdr').then(u => new RGBELoader().loadAsync(u)).then(t => {
    t.mapping = THREE.EquirectangularReflectionMapping;
    const pm = new THREE.PMREMGenerator(renderer);
    return pm.fromEquirectangular(t).texture;
  });
  return studioPromise;
}
