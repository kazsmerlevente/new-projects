// Stylised Budapest. 1 map unit = 100 m. x grows east, z grows south, (0,0) is near Deák tér.

// The Danube's centreline as (z, x) points, north to south.
export const RIVER = [[-160, -34], [-120, -26], [-85, -20], [-55, -17], [-30, -14], [-10, -12], [5, -10], [20, -8], [40, -4], [60, 0], [85, 2], [110, -2], [160, -10]];
export const RIVER_W = 4.2;

export function riverX(z) {
  if (z <= RIVER[0][0]) return RIVER[0][1];
  for (let i = 1; i < RIVER.length; i++) {
    const [z1, x1] = RIVER[i];
    if (z <= z1) { const [z0, x0] = RIVER[i - 1]; return x0 + (x1 - x0) * (z - z0) / (z1 - z0); }
  }
  return RIVER[RIVER.length - 1][1];
}
export const isBuda = (x, z) => x < riverX(z);

export const BRIDGES = [
  { name: 'Megyeri híd', z: -78 }, { name: 'Árpád híd', z: -40 }, { name: 'Margit híd', z: -20 },
  { name: 'Lánchíd', z: -3 }, { name: 'Erzsébet híd', z: 5 }, { name: 'Szabadság híd', z: 13 },
  { name: 'Petőfi híd', z: 26 }, { name: 'Rákóczi híd', z: 37 }, { name: 'M0 híd', z: 100 },
];

export const DISTRICTS = [
  { n: 'I.', name: 'Budavár', x: -20, z: -4, r: 6 },
  { n: 'II.', name: 'Pasarét', x: -38, z: -26, r: 14 },
  { n: 'III.', name: 'Óbuda', x: -34, z: -62, r: 16 },
  { n: 'IV.', name: 'Újpest', x: 8, z: -78, r: 13 },
  { n: 'V.', name: 'Belváros', x: -4, z: 0, r: 4 },
  { n: 'VI.', name: 'Terézváros', x: 4, z: -8, r: 4 },
  { n: 'VII.', name: 'Erzsébetváros', x: 9, z: 1, r: 4 },
  { n: 'VIII.', name: 'Józsefváros', x: 13, z: 12, r: 6 },
  { n: 'IX.', name: 'Ferencváros', x: 9, z: 28, r: 8 },
  { n: 'X.', name: 'Kőbánya', x: 42, z: 16, r: 12 },
  { n: 'XI.', name: 'Újbuda', x: -27, z: 26, r: 12 },
  { n: 'XII.', name: 'Hegyvidék', x: -50, z: 2, r: 12 },
  { n: 'XIII.', name: 'Angyalföld', x: 4, z: -34, r: 9 },
  { n: 'XIV.', name: 'Zugló', x: 32, z: -16, r: 11 },
  { n: 'XV.', name: 'Rákospalota', x: 42, z: -56, r: 12 },
  { n: 'XVI.', name: 'Mátyásföld', x: 74, z: -30, r: 14 },
  { n: 'XVII.', name: 'Rákosmente', x: 100, z: 12, r: 16 },
  { n: 'XVIII.', name: 'Pestszentlőrinc', x: 66, z: 48, r: 15 },
  { n: 'XIX.', name: 'Kispest', x: 40, z: 40, r: 8 },
  { n: 'XX.', name: 'Pesterzsébet', x: 26, z: 58, r: 8 },
  { n: 'XXI.', name: 'Csepel', x: 14, z: 80, r: 12 },
  { n: 'XXII.', name: 'Budafok', x: -24, z: 72, r: 11 },
  { n: 'XXIII.', name: 'Soroksár', x: 38, z: 88, r: 12 },
];
export const DISTRICT = Object.fromEntries(DISTRICTS.map(d => [d.n, d]));

// A random spot in a district, kept off the river.
export function spotIn(d, rnd) {
  for (let i = 0; i < 20; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * d.r;
    const x = d.x + Math.cos(a) * r, z = d.z + Math.sin(a) * r;
    if (Math.abs(x - riverX(z)) > RIVER_W + 2 && isBuda(x, z) === isBuda(d.x, d.z)) return { x: +x.toFixed(1), z: +z.toFixed(1) };
  }
  return { x: d.x, z: d.z };
}

export function nearestDistrict(x, z) {
  let best = DISTRICTS[0], bd = Infinity;
  for (const d of DISTRICTS) { const q = (d.x - x) ** 2 + (d.z - z) ** 2; if (q < bd) { bd = q; best = d; } }
  return best;
}

// Route between two points; crosses the river on the best bridge. Returns points and length in km.
export function route(a, b) {
  const pts = [{ x: a.x, z: a.z }];
  if (isBuda(a.x, a.z) !== isBuda(b.x, b.z)) {
    let best = null, bl = Infinity;
    for (const br of BRIDGES) {
      const bx = riverX(br.z);
      const l = Math.hypot(a.x - bx, a.z - br.z) + Math.hypot(b.x - bx, b.z - br.z);
      if (l < bl) { bl = l; best = br; }
    }
    const bx = riverX(best.z), side = isBuda(a.x, a.z) ? -1 : 1;
    pts.push({ x: bx + side * (RIVER_W + 1.5), z: best.z }, { x: bx - side * (RIVER_W + 1.5), z: best.z });
    pts.bridge = best.name;
  }
  pts.push({ x: b.x, z: b.z });
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  return { pts, km: Math.max(0.5, len * 0.1 * 1.3), bridge: pts.bridge };
}

// Position along a route, t in 0..1.
export function along(pts, t) {
  const seg = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); seg.push(l); total += l; }
  let d = Math.min(1, Math.max(0, t)) * total;
  for (let i = 0; i < seg.length; i++) {
    if (d <= seg[i] || i === seg.length - 1) {
      const k = seg[i] ? d / seg[i] : 1, p = pts[i], q = pts[i + 1];
      return { x: p.x + (q.x - p.x) * k, z: p.z + (q.z - p.z) * k, dir: Math.atan2(q.x - p.x, q.z - p.z) };
    }
    d -= seg[i];
  }
  return { ...pts[pts.length - 1], dir: 0 };
}

// Transport modes: speed km/h, fixed wait in minutes, cost per trip / per km.
export const MODES = {
  car: { name: 'Saját autóval', kmh: 26, wait: 5, fixed: 0, perKm: 0.13 },
  bkv: { name: 'Tömegközlekedéssel', kmh: 15, wait: 12, fixed: 1.2, perKm: 0 },
  taxi: { name: 'Taxival', kmh: 28, wait: 10, fixed: 3.5, perKm: 1.05 },
};
export const tripMinutes = (km, mode) => Math.round(MODES[mode].wait + km / MODES[mode].kmh * 60);
export const tripCost = (km, mode) => +(MODES[mode].fixed + km * MODES[mode].perKm).toFixed(2);
