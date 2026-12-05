// Car generation, condition and valuation.
import { MODELS, MODEL, MAKES, COLORS, COMPONENTS, FAULTS, FAULT } from '../data/catalog.js';

export function makeRng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const pick = (rnd, arr) => arr[Math.floor(rnd() * arr.length)];
export function wpick(rnd, arr, wf = a => a.w) {
  const tot = arr.reduce((s, a) => s + wf(a), 0);
  let r = rnd() * tot;
  for (const a of arr) { r -= wf(a); if (r <= 0) return a; }
  return arr[arr.length - 1];
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const gauss = rnd => (rnd() + rnd() + rnd() - 1.5) / 1.5;

export const modelOf = car => MODEL[car.model];
export const makeOf = car => MAKES[MODEL[car.model].make];
export const carName = car => `${makeOf(car).name} ${modelOf(car).name}`;
export const ageOf = (car, year) => Math.max(0, year - car.year);

// Value of a car in perfect average condition with average mileage.
export function baseValue(model, year, nowYear) {
  const newThen = model.price * Math.pow(0.978, nowYear - year);
  const age = nowYear - year;
  const dep = age <= 0 ? 0.92 : 0.85 * Math.pow(0.91, age - 1);
  return Math.max(450, newThen * dep);
}

export function overall(comps) {
  let s = 0;
  for (const k in COMPONENTS) s += comps[k] * COMPONENTS[k].w;
  return Math.round(s);
}

// Faults count fully if known; unknown faults are what a buyer cannot see.
// The game clock, for what depends on the date and not just the year (the technical inspection's expiry).
let CLOCK = 0;
export const setClock = t => { CLOCK = t; };
const DAY_MS = 86400000;
export function value(car, nowYear, { includeHidden = false } = {}) {
  const m = modelOf(car), age = ageOf(car, nowYear);
  // hybrid versions of a model cost more new and keep part of that premium (a plug-in loses more of it)
  const hyF = m.fuel === 'hibrid' ? 1 : car.fuel === 'hibrid' ? 1.08 : car.fuel === 'plug-in hibrid' ? 1.05 : 1;
  if (car.isNew) return Math.round(m.price * (car.fuel === 'plug-in hibrid' ? 1.14 : hyF) / 100) * 100; // a new car from a franchise dealer sells at list price
  let v = baseValue(m, car.year, nowYear) * hyF;
  const expected = Math.max(1, age) * 15000;
  const odo = car.km;
  const kmF = clamp(1 - (odo - expected) / expected * 0.16, 0.72, 1.12);
  v *= kmF;
  // accident damage and major failures are priced through their repair bill below, so their hit on the condition does
  // not count twice
  const comps = { ...car.comps };
  for (const f of car.faults) if (!f.fixed && FAULT[f.id].special && (f.known || includeHidden)) comps[FAULT[f.id].comp] = Math.min(100, comps[FAULT[f.id].comp] + FAULT[f.id].hit);
  const cond = overall(comps);
  v *= 0.55 + 0.65 * cond / 100;
  // a car that was a write-off stays one in the registry: buyers pay less for it even when it is perfectly repaired
  if (car.salvage) v *= 0.85;
  // the technical inspection: an expired one puts buyers off, a fresh one (18+ months left) is worth a little extra
  if (car.mot != null && CLOCK) v *= car.mot < CLOCK ? 0.94 : car.mot - CLOCK >= 540 * DAY_MS ? 1.03 : 1;
  const clean = v;
  for (const f of car.faults) {
    if (f.fixed || (!f.known && !includeHidden)) continue;
    const F = FAULT[f.id];
    v -= f.cost * (F.big ? 1.1 : 0.85); // a big job: buyers add a margin for what else may be broken
    if (F.odo) v *= 0.82;
  }
  if (!drivable(car, !includeHidden)) v *= 0.96; // towing, and nobody can try it
  return Math.max(250, Math.round(Math.max(v, clean * 0.14) / 10) * 10); // a wreck is still worth its parts
}

// Can it be driven? known: only faults the owner knows about count.
export const drivable = (car, known = false) => !car.faults.some(f => !f.fixed && FAULT[f.id].nodrive && (!known || f.known));
export const crashFaults = car => car.faults.filter(f => !f.fixed && FAULT[f.id].zone);
// What kind of damaged car this is (for ads and search): null, 'sérült', 'totálkáros', 'motorhibás', 'váltóhibás'
export function damageKind(car) {
  if (car.salvage && crashFaults(car).length) return 'totálkáros';
  if (car.faults.some(f => !f.fixed && f.id === 'motorhiba')) return 'motorhibás';
  if (car.faults.some(f => !f.fixed && f.id === 'valtohiba')) return 'váltóhibás';
  if (crashFaults(car).length) return 'sérült';
  return null;
}

// An accident: one zone hit (sometimes a second, lighter one), with the hidden damage that tends to come with it.
// total: a heavy crash, the car becomes a write-off. Returns the faults added.
export function addCrash(car, rnd, total = false, nowYear = car.year + 10) {
  // older cars are mended with used and aftermarket parts: the bill shrinks with age
  const cls = MAKES[modelOf(car).make].cls * partsAge(car, nowYear), out = [];
  const add = (id, extra = {}) => { const f = addFault(car, id, cls, rnd, rnd() > FAULT[id].hide); if (f) { Object.assign(f, extra); out.push(f); } return f; };
  const zone = rnd() < 0.45 ? 'front' : rnd() < 0.45 ? 'rear' : 'side', side = rnd() < 0.5 ? -1 : 1;
  const sev = total ? 3 : rnd() < 0.55 ? 1 : 2;
  const id = { front: 'eleje', rear: 'hatul', side: 'oldal' }[zone] + sev;
  add(id, { side, declared: true });
  if (sev >= 2 && zone !== 'rear' && rnd() < (sev === 3 ? 0.75 : 0.35)) add('futoser', { side });
  if (sev === 3 && zone !== 'rear' && rnd() < 0.85) add('legzsak', { declared: true });
  if (sev === 3 && rnd() < (zone === 'rear' ? 0.45 : 0.6)) add('alvaz');
  if (sev >= 2 && zone === 'front' && rnd() < 0.15) add('legzsak', { declared: true });
  if (total && rnd() < 0.35) { const z2 = zone === 'side' ? (rnd() < 0.5 ? 'eleje' : 'hatul') : 'oldal'; add(z2 + (rnd() < 0.6 ? 1 : 2), { side: -side, declared: true }); }
  // a write-off: the repair costs most of what the car would be worth undamaged
  const cost = crashOnly(car).reduce((s, f) => s + f.cost, 0), cleanV = baseValue(modelOf(car), car.year, nowYear);
  if (total || cost > cleanV * 0.7) car.salvage = true;
  return out;
}
const partsAge = (car, nowYear) => clamp(1 - (nowYear - car.year) * 0.035, 0.45, 1);
const crashOnly = car => car.faults.filter(f => !f.fixed && FAULT[f.id].special && f.id !== 'motorhiba' && f.id !== 'valtohiba');
// A blown engine or a broken gearbox (an automatic costs more).
export function addMajor(car, rnd, id, nowYear = car.year + 10) {
  const f = addFault(car, id, MAKES[modelOf(car).make].cls * partsAge(car, nowYear) * (id === 'valtohiba' && car.gearbox === 'automata' ? 1.7 : 1), rnd, true);
  if (f) f.declared = true;
  return f;
}

let nextId = 1;
export const setNextId = n => { nextId = n; };
export const getNextId = () => nextId;
export const newId = p => `${p}${nextId++}`;

// Build a used car. opts: model, year, cond (0..100 target), honesty affects nothing here.
export function generateCar(rnd, nowYear, opts = {}) {
  const avail = MODELS.filter(m => m.to >= nowYear - 30 && m.from <= nowYear);
  const model = opts.model ? MODEL[opts.model] : wpick(rnd, avail, m => m.pop);
  const minY = Math.max(model.from, nowYear - 30), maxY = Math.min(model.to, nowYear);
  // Most used cars on sale are 4-18 years old.
  let year = opts.year ?? Math.round(clamp(nowYear - (5 + Math.abs(gauss(rnd)) * 12 + rnd() * 4), minY, maxY));
  year = clamp(year, minY, maxY);
  const age = nowYear - year;
  const kmPerYear = (8000 + rnd() * 11000 + (model.seg.includes('felső') ? 4000 : 0)) * (age > 12 ? 0.8 : 1);
  let km = Math.round((age + rnd() * 0.8) * kmPerYear / 100) * 100;
  if (age === 0) km = Math.round(rnd() * 6000 / 100) * 100;
  const baseCond = opts.cond ?? clamp(92 - age * 2.4 + gauss(rnd) * 14, 18, 98);
  const comps = {};
  for (const k in COMPONENTS) comps[k] = Math.round(clamp(baseCond + gauss(rnd) * 10, 10, 100));
  // hybrid versions of newer cars: the share of that year's cars that are full or plug-in hybrids
  const share = st => { let p = 0; for (const [y, q] of st || []) if (year >= y) p = q; return p; };
  const hyb = model.ev ? null : rnd() < share(model.ph) ? 'plug-in hibrid' : rnd() < share(model.hy) ? 'hibrid' : null;
  const fuel = model.ev ? 'elektromos' : hyb || (model.fuel ? model.fuel : (model.seg.includes('kisautó') ? (rnd() < 0.8 ? 'benzin' : 'dízel') : (rnd() < 0.5 ? 'benzin' : 'dízel')));
  const car = {
    id: newId('c'), model: model.id, year, km, color: wpick(rnd, COLORS).name,
    fuel,
    gearbox: model.ev || /hibrid/.test(fuel) ? 'automata' : (rnd() < (model.seg.includes('prémium') ? 0.7 : 0.25) ? 'automata' : 'manuális'),
    comps, faults: [], history: [],
  };
  // Faults: more likely on old and tired cars.
  const cls = MAKES[model.make].cls;
  const chance = clamp(0.05 + age * 0.018 + (100 - baseCond) * 0.006, 0.03, 0.75);
  for (const f of FAULTS) {
    if (f.special || age < f.age || f.id === 'rozsda') continue; // rust has its own model below
    if (f.id === 'automata' && car.gearbox !== 'automata') continue;
    if (f.id === 'hibridakku' && !/hibrid/.test(car.fuel)) continue;
    if (/hibrid/.test(car.fuel) && ['kuplung', 'kettos'].includes(f.id)) continue;
    if ((f.id === 'dpf' || f.id === 'turbo' || f.id === 'injektor') && car.fuel !== 'dízel' && rnd() < 0.6) continue;
    if (model.ev && ['olajcsere', 'vezerles', 'olajfogy', 'hengerfej', 'turbo', 'injektor', 'dpf', 'kettos', 'kuplung'].includes(f.id)) continue;
    const p = f.odo ? chance * 0.25 : chance * (f.cost > 1000 ? 0.35 : 0.6);
    if (rnd() < p) addFault(car, f.id, cls, rnd, rnd() > f.hide);
  }
  setRust(car, rnd, age, cls);
  // Damaged cars on sale: a crash (or a write-off), a blown engine or a broken gearbox
  if (opts.damage === 'crash' || opts.damage === 'total') addCrash(car, rnd, opts.damage === 'total', nowYear);
  else if (opts.damage === 'motorhiba' || opts.damage === 'valtohiba') addMajor(car, rnd, opts.damage, nowYear);
  // Odometer fraud: real mileage is higher than shown.
  const odo = car.faults.find(f => f.id === 'kmora');
  if (odo) { car.realKm = Math.round(car.km * (1.4 + rnd() * 0.6) / 100) * 100; }
  return car;
}

export function addFault(car, id, cls, rnd, known = false) {
  if (car.faults.some(f => f.id === id && !f.fixed)) return null;
  const f = FAULT[id];
  const cost = Math.round(f.cost * cls * (0.8 + rnd() * 0.45) / 10) * 10;
  const fault = { id, cost, known, fixed: false };
  car.faults.push(fault);
  car.comps[f.comp] = clamp(car.comps[f.comp] - f.hit, 5, 100);
  return fault;
}

// ---------- Rust ----------
// car.rust: 0–100, how far rust has eaten into the body. Under 15 years a car does not rust. Older ones rust more with age,
// and far more when the body has been neglected, but an old car can be a looked-after or restored one with hardly any.
// It shows only where cars really rust: wheel arches, sills under the doors, panel seams and the bottom of the bumpers.
// RUST_FIX: from here the rust is a fault on the sheet a painter (or a skilled player) can cut out and repaint
export const RUST_AGE = 15, RUST_FIX = 6, RUST_FAULT = 22, RUST_MOT = 30;
export function setRust(car, rnd, age, cls = 1) {
  car.rust = 0;
  if (age < RUST_AGE) return;
  if (rnd() < (age >= 20 ? 0.14 : 0.05)) { car.restored = true; car.comps.karossz = Math.max(car.comps.karossz, 78 + Math.round(rnd() * 15)); return; } // restored, rust cut out
  const body = car.comps.karossz, care = body > 80 ? 0.25 : body > 65 ? 0.6 : 1;
  car.rust = Math.round(clamp(((age - RUST_AGE + 1) * 2.2 + (100 - body) * 0.55) * (0.45 + rnd() * 0.8) * care, 0, 90));
  car.comps.karossz = clamp(Math.min(body, 100 - Math.round(car.rust * 0.7)), 5, 100);
  if (car.rust >= RUST_FIX) rustFault(car, rnd, cls, car.rust >= 30 || rnd() < (car.rust >= 12 ? 0.6 : 0.35));
}
export const rustCost = (rust, cls = 1) => Math.round((260 + rust * 24) * cls / 10) * 10;
function rustFault(car, rnd, cls, known) {
  let f = car.faults.find(x => x.id === 'rozsda');
  if (f && !f.fixed) return f;
  if (f) { f.fixed = false; f.cut = false; f.known = known; } else f = addFault(car, 'rozsda', cls, rnd, known);
  if (f) f.cost = rustCost(car.rust, cls);
  return f;
}
// The rust level now: a repaired rust fault means it was cut out and the body painted; saves from before have no level.
export function rustOf(c) {
  const f = c.faults.find(x => x.id === 'rozsda');
  if (c.rust == null) c.rust = f && !f.fixed ? 35 : 0;
  if (f && f.fixed && !f.cut) { c.rust = Math.min(c.rust, 3); f.cut = true; } // once, when the repair is done
  return c.rust;
}
export const rustLabel = r => r < 3 ? 'nincs' : r < 12 ? 'apró foltok' : r < RUST_FAULT ? 'enyhe' : r < RUST_MOT ? 'közepes' : r < 55 ? 'erős' : 'súlyos, átrozsdásodott';
// A day in the player's hands: an old car keeps rusting (slower when its body is in good shape); past the limit it
// becomes a fault to fix. Returns true when a new rust fault appeared.
export function ageRust(car, nowYear, rnd, cls = 1) {
  const age = nowYear - car.year, r = rustOf(car);
  if (age < RUST_AGE - 1) return false;
  const rate = (age - RUST_AGE + 2) * 0.0035 * (1.35 - car.comps.karossz / 100) * (car.restored ? 0.5 : 1);
  car.rust = Math.min(95, r + rate * (0.5 + rnd()));
  const f = car.faults.find(x => x.id === 'rozsda');
  if (car.rust >= RUST_FIX && (!f || f.fixed)) { rustFault(car, rnd, cls, true); return true; }
  if (f && !f.fixed) f.cost = Math.max(f.cost, rustCost(Math.round(car.rust), cls));
  return false;
}
export const knownFaults = car => car.faults.filter(f => f.known && !f.fixed);
export const hiddenFaults = car => car.faults.filter(f => !f.known && !f.fixed);
export const faultName = f => FAULT[f.id].name;

export const condLabel = c => c >= 85 ? 'kiváló' : c >= 70 ? 'jó' : c >= 55 ? 'átlagos' : c >= 40 ? 'gyenge' : 'rossz';

// What a seller claims about the car. Dishonest sellers round up.
export function sellerClaim(car, honesty, rnd) {
  const real = overall(car.comps);
  const lift = (1 - honesty) * (8 + rnd() * 18);
  const claimed = clamp(Math.round(real + lift), 10, 98);
  const lines = [];
  const g = condLabel(claimed);
  lines.push(claimed >= 80 ? 'Megkímélt, szép állapotú autó.' : claimed >= 60 ? 'Korának megfelelő állapotban.' : 'Hibáival együtt eladó, felújításra szorul.');
  if (honesty > 0.7 && car.faults.some(f => !f.known && !f.fixed && rnd() < 0.5)) lines.push('Kisebb hibái vannak, megtekintéskor megmutatom.');
  if (honesty < 0.4) lines.push(pick(rnd, ['Nem kell rá költeni semmit!', 'Garázsban tartott, nem dohányzó.', 'Friss műszaki, azonnal vihető.', 'Hölgy tulajdonostól.']));
  if (car.history.length === 0 && rnd() < 0.5) lines.push(pick(rnd, ['Vezetett szervizkönyv.', 'Két kulccsal.', 'Téli gumik is járnak hozzá.', 'Csere nem érdekel.', 'Sürgősen eladó, költözés miatt.']));
  return { claimed, label: g, text: lines.join(' ') };
}
