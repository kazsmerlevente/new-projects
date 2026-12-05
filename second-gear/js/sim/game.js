// Game state, time and every player action. No DOM in here.
import { MODEL, MAKES, FIRST_NAMES, LAST_NAMES, FAULT, COMPONENTS, DIY } from '../data/catalog.js';
import { ageRust, rustOf, makeRng, pick, wpick, generateCar, value, overall, sellerClaim, addFault, newId, setNextId, getNextId, carName, hiddenFaults, faultName, modelOf, drivable, damageKind, baseValue, setClock } from './cars.js';
import { VENUES, TIERS, TYPES, SMALL_NO, SMALL_NO_COMP, isOpen, nextOpen, addOpenHours, hoursText } from '../data/venues.js';
import { DISTRICTS, DISTRICT, spotIn, route, tripMinutes, tripCost, MODES, streetAt, places, spotInTown, roadNameAt, modeName } from './world.js';

export const SAVE_KEY = 'sg-save';
// Saves from when the game was called Rust to Riches move over to the new key.
try { const old = localStorage.getItem('r2r-save'); if (old && !localStorage.getItem(SAVE_KEY)) localStorage.setItem(SAVE_KEY, old); if (old) localStorage.removeItem('r2r-save'); } catch (e) { /* storage may be unavailable */ }
export const BASE_RATE = 10;          // game minutes per real minute at "1×"
export const SPEEDS = [0, 1, 2, 5, 10];
export const LIVING_COST = 600;       // monthly living costs, EUR
export const CAR_FEE = 18;            // monthly insurance + tax per owned car
export const AD_FEE = 15;
const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;

export const PROPERTIES = {
  'lakas-viii': { name: 'Albérelt lakás, utcai parkolás', d: 'VIII.', x: 16.0, z: 3.2, street: 'Auróra utca', slots: 2, rent: 0, buy: null, kind: 'utca', note: 'A lakás bérleti díja a megélhetési költségben van.' },
  'garazs-xiii': { name: 'Garázs (2 autó)', d: 'XIII.', x: 15.1, z: -47.3, street: 'Rozsnyay utca', slots: 2, rent: 300, buy: 46000, kind: 'garázs' },
  'telep-x': { name: 'Kis telephely (8 autó)', d: 'X.', x: 70.6, z: 19.5, street: 'Szlávy utca', slots: 8, rent: 2000, buy: 310000, kind: 'telephely', size: 1, dealerReady: true, office: 1, officeType: 'konténer', note: 'Irodakonténer 1 munkahellyel. Műhely ide nem fér el.' },
  'garazs-xi': { name: 'Garázs (1 autó)', d: 'XI.', x: -24.5, z: 35.2, street: 'Etele tér', slots: 1, rent: 160, buy: 24000, kind: 'garázs' },
  'garazs-xiv': { name: 'Garázssor (4 autó)', d: 'XIV.', x: 48.1, z: -20.4, street: 'Benkő utca', slots: 4, rent: 520, buy: 82000, kind: 'garázs' },
  'telep-iv': { name: 'Közepes telephely (16 autó)', d: 'IV.', x: 21.1, z: -69.0, street: 'Temesvári utca', slots: 16, rent: 2900, buy: 420000, kind: 'telephely', size: 2, dealerReady: true, office: 2, officeType: 'konténer',
    officeUp: { type: 'épület', seats: 3, cost: 25000, days: 30, name: 'Kisebb irodaépület' }, ws: ['muhely'], note: 'Irodakonténer 2 munkahellyel. Helye van egy kisebb irodaépületnek és egy kis műhelynek.' },
  'telep-xvii': { name: 'Nagy telephely (24 autó)', d: 'XVII.', x: 142.9, z: 19.1, street: 'Újlak köz', slots: 24, rent: 3600, buy: 520000, kind: 'telephely', size: 3, dealerReady: true, office: 5, officeType: 'épület',
    officeUp: { type: 'bővített', seats: 8, cost: 30000, days: 30, name: 'Az irodaépület emeletráépítése' }, ws: ['muhely', 'csarnok'], note: 'Kisebb irodaépület 5 munkahellyel, később bővíthető. Kis műhely vagy szervizcsarnok építhető hozzá.' },
  // Old stand-alone workshops: no longer on the market, kept for saves that already have one.
  'muhely-xv': { name: 'Szervizműhely (2 állás)', d: 'XV.', x: 71.8, z: -66.9, street: 'Városkapu utca', slots: 4, rent: 1600, buy: 240000, kind: 'műhely', bays: 2, legacy: true },
  'muhely-xxi': { name: 'Szervizcsarnok (4 állás)', d: 'XXI.', x: 14.2, z: 75.7, street: 'Ív utca', slots: 8, rent: 3100, buy: 450000, kind: 'műhely', bays: 4, legacy: true },
  // Car showrooms: all in use by other businesses. Now and then one comes up for rent or sale (see biz.js, market).
  'szalon-xiii': { name: 'Autószalon (Váci út)', d: 'XIII.', x: 11.6, z: -50.8, street: 'Váci út', slots: 40, rent: 7600, buy: 1320000, kind: 'szalon', market: 'kis', occupant: 'Duna Autóház', dealerReady: true, office: 6, showroom: true, display: 6, bays: 4,
    look: { wall: 'panel', col: '#2F6FDC', roof: 'flat', pylon: 'tall' }, note: 'Üvegfalú bemutatóterem 6 autónak, iroda és négyállásos műhely.' },
  'szalon-iii': { name: 'Autószalon (Szentendrei út)', d: 'III.', x: -10.8, z: -63.5, street: 'Szentendrei út', slots: 40, rent: 7200, buy: 1240000, kind: 'szalon', market: 'kis', occupant: 'Óbuda Motors', dealerReady: true, office: 6, showroom: true, display: 6, bays: 4,
    look: { wall: 'brick', col: '#8C2A1C', roof: 'saw', pylon: 'low' }, note: 'Felújított téglacsarnok fűrészfogas tetővel, bemutatóterem 6 autónak, négyállásos műhely.' },
  'szalon-xix': { name: 'Autószalon (Gyömrői út)', d: 'XIX.', x: 75.8, z: 47.7, street: 'Gyömrői út', slots: 40, rent: 6800, buy: 1150000, kind: 'szalon', market: 'kis', occupant: 'Kelet-Pest Autó', dealerReady: true, office: 6, showroom: true, display: 6, bays: 4,
    look: { wall: 'white', col: '#1E8A6E', roof: 'canopy', pylon: 'tall' }, note: 'Fehér, kiugró előtetős szalon 6 autónak, négyállásos műhely.' },
  'szalon-xi': { name: 'Nagy autószalon (Budaörsi út)', d: 'XI.', x: -47.1, z: 39.2, street: 'Budaörsi út', slots: 60, rent: 11600, buy: 2000000, kind: 'szalon', market: 'nagy', occupant: 'Buda Autópark', dealerReady: true, office: 8, showroom: true, display: 12, bays: 8,
    look: { wall: 'panel', col: '#1d2b4f', roof: 'flat', upper: true, pylon: 'tall' }, note: 'Kétszintes szalon a kereskedések utcájában: 12 autós bemutatóterem és szervizcsarnok 8 állással.' },
  'szalon-ix': { name: 'Nagy autószalon (Soroksári út)', d: 'IX.', x: 23.1, z: 47.7, street: 'Soroksári út', slots: 60, rent: 11200, buy: 1920000, kind: 'szalon', market: 'nagy', occupant: 'Ferencvárosi Autócentrum', dealerReady: true, office: 8, showroom: true, display: 12, bays: 8,
    look: { wall: 'dark', col: '#FF7A1A', roof: 'canopy', tower: true, pylon: 'twin' }, note: 'Sötét homlokzat, üvegtorony a bejáratnál, 12 autós bemutatóterem, szervizcsarnok 8 állással.' },
  'szalon-xviii': { name: 'Nagy autószalon (Üllői út)', d: 'XVIII.', x: 102.0, z: 73.3, street: 'Üllői út', slots: 60, rent: 10400, buy: 1800000, kind: 'szalon', market: 'nagy', occupant: 'Reptér Autóház', dealerReady: true, office: 8, showroom: true, display: 12, bays: 8,
    look: { wall: 'white', col: '#C0392B', roof: 'curve', pylon: 'tall' }, note: 'Íves tetős szalon a reptéri út mellett, 12 autós bemutatóterem, szervizcsarnok 8 állással.' },
  'szalon-x': { name: 'Nagy autószalon (Kerepesi út)', d: 'X.', x: 75.6, z: -8.0, street: 'Kerepesi út', slots: 60, rent: 10800, buy: 1860000, kind: 'szalon', market: 'nagy', occupant: 'Pólus Autóház', dealerReady: true, office: 8, showroom: true, display: 12, bays: 8,
    look: { wall: 'panel', col: '#6B4FA0', roof: 'saw', upper: true, pylon: 'low' }, note: 'Fűrészfogas tetős csarnokszalon emeleti irodákkal, 12 autós bemutatóterem, szervizcsarnok 8 állással.' },
  'szalon-iv': { name: 'Nagy autószalon (Megyeri út)', d: 'IV.', x: 29.1, z: -96.9, street: 'Megyeri út', slots: 60, rent: 10000, buy: 1720000, kind: 'szalon', market: 'nagy', occupant: 'Újpesti Autóváros', dealerReady: true, office: 8, showroom: true, display: 12, bays: 8,
    look: { wall: 'dark', col: '#2E9CCA', roof: 'flat', tower: true, upper: true, pylon: 'twin' }, note: 'Modern, sötét üvegkocka emelettel és toronnyal, 12 autós bemutatóterem, szervizcsarnok 8 állással.' },
  // Showrooms in the bigger towns, same rules as in Budapest.
  'szalon-debrecen': { name: 'Nagy autószalon (Debrecen, Kishegyesi út)', town: 'Debrecen', county: 'Hajdú-Bihar', x: 1918.9, z: -22.5, street: 'Kishegyesi út', slots: 60, rent: 8400, buy: 1450000, kind: 'szalon', market: 'nagy', occupant: 'Cívis Autóház', dealerReady: true, office: 8, showroom: true, display: 12, bays: 8,
    look: { wall: 'white', col: '#0E6B8C', roof: 'canopy', upper: true, pylon: 'tall' }, note: 'Kétszintes szalon a város déli kivezető útján: 12 autós bemutatóterem, szervizcsarnok 8 állással.' },
  'szalon-gyor': { name: 'Nagy autószalon (Győr, Mészáros Lőrinc utca)', town: 'Győr', county: 'Győr-Moson-Sopron', x: -1048.2, z: -190.6, street: 'Mészáros Lőrinc utca', slots: 60, rent: 8800, buy: 1520000, kind: 'szalon', market: 'nagy', occupant: 'Rába Autócentrum', dealerReady: true, office: 8, showroom: true, display: 12, bays: 8,
    look: { wall: 'dark', col: '#C8102E', roof: 'flat', tower: true, pylon: 'twin' }, note: 'Sötét homlokzatú szalon üvegtoronnyal az ipari park mellett: 12 autós bemutatóterem, szervizcsarnok 8 állással.' },
  'szalon-szeged': { name: 'Nagy autószalon (Szeged, Dorozsmai út)', town: 'Szeged', county: 'Csongrád-Csanád', x: 797.8, z: 1363.9, street: 'Dorozsmai út', slots: 60, rent: 8200, buy: 1400000, kind: 'szalon', market: 'nagy', occupant: 'Tisza Autópark', dealerReady: true, office: 8, showroom: true, display: 12, bays: 8,
    look: { wall: 'panel', col: '#D9A21B', roof: 'curve', pylon: 'tall' }, note: 'Íves tetős szalon az autópálya-bekötő mellett: 12 autós bemutatóterem, szervizcsarnok 8 állással.' },
  'szalon-miskolc': { name: 'Nagy autószalon (Miskolc, Szentpéteri kapu)', town: 'Miskolc', county: 'Borsod-Abaúj-Zemplén', x: 1305.2, z: -684.4, street: 'Szentpéteri kapu', slots: 60, rent: 7600, buy: 1300000, kind: 'szalon', market: 'nagy', occupant: 'Avas Autóház', dealerReady: true, office: 8, showroom: true, display: 12, bays: 8,
    look: { wall: 'brick', col: '#5B2A86', roof: 'saw', upper: true, pylon: 'low' }, note: 'Felújított téglacsarnok emelettel: 12 autós bemutatóterem, szervizcsarnok 8 állással.' },
  'szalon-pecs': { name: 'Nagy autószalon (Pécs, Megyeri út)', town: 'Pécs', county: 'Baranya', x: -631.7, z: 1585.8, street: 'Megyeri út', slots: 60, rent: 7800, buy: 1340000, kind: 'szalon', market: 'nagy', occupant: 'Mecsek Autócentrum', dealerReady: true, office: 8, showroom: true, display: 12, bays: 8,
    look: { wall: 'white', col: '#2E7D32', roof: 'flat', tower: true, pylon: 'tall' }, note: 'Fehér szalon bejárati toronnyal: 12 autós bemutatóterem, szervizcsarnok 8 állással.' },
  'szalon-eger': { name: 'Autószalon (Eger, Kistályai út)', town: 'Eger', county: 'Heves', x: 1002.6, z: -428.8, street: 'Kistályai út', slots: 40, rent: 4600, buy: 780000, kind: 'szalon', market: 'kis', occupant: 'Bükk Autó', dealerReady: true, office: 6, showroom: true, display: 6, bays: 4,
    look: { wall: 'brick', col: '#7B1E3A', roof: 'flat', pylon: 'low' }, note: 'Téglahomlokzatú kis szalon 6 autónak, négyállásos műhely.' },
  'szalon-kecskemet': { name: 'Autószalon (Kecskemét, Izsáki út)', town: 'Kecskemét', county: 'Bács-Kiskun', x: 464.6, z: 667.1, street: 'Izsáki út', slots: 40, rent: 5200, buy: 880000, kind: 'szalon', market: 'kis', occupant: 'Hírös Autóház', dealerReady: true, office: 6, showroom: true, display: 6, bays: 4,
    look: { wall: 'panel', col: '#E05A1B', roof: 'canopy', pylon: 'tall' }, note: 'Előtetős szalon a gyár közelében, bemutatóterem 6 autónak, négyállásos műhely.' },
  'szalon-fehervar': { name: 'Autószalon (Székesfehérvár, Berényi út)', town: 'Székesfehérvár', county: 'Fejér', x: -479.2, z: 318.8, street: 'Berényi út', slots: 40, rent: 5000, buy: 850000, kind: 'szalon', market: 'kis', occupant: 'Alba Motors', dealerReady: true, office: 6, showroom: true, display: 6, bays: 4,
    look: { wall: 'dark', col: '#1F6FB2', roof: 'saw', pylon: 'tall' }, note: 'Fűrészfogas tetős szalon 6 autónak, négyállásos műhely.' },
  'szalon-nyiregyhaza': { name: 'Autószalon (Nyíregyháza, Debreceni út)', town: 'Nyíregyháza', county: 'Szabolcs-Szatmár-Bereg', x: 2002.2, z: -486.6, street: 'Debreceni út', slots: 40, rent: 4400, buy: 760000, kind: 'szalon', market: 'kis', occupant: 'Nyírség Autó', dealerReady: true, office: 6, showroom: true, display: 6, bays: 4,
    look: { wall: 'white', col: '#3A7D44', roof: 'curve', pylon: 'low' }, note: 'Íves tetős kis szalon 6 autónak, négyállásos műhely.' },
};
// Where a property is, for texts: a district in Budapest or a town.
for (const d of Object.values(PROPERTIES)) {
  d.loc = d.town ? d.town : `${d.d} ${DISTRICT[d.d] ? DISTRICT[d.d].name : ''}`;
  d.locShort = d.town ? d.town : `${d.d} ker.`;
  d.gov = d.county ? `${d.county} Vármegyei Kormányhivatal` : 'Budapest Főváros Kormányhivatala';
}
export const SHOP = VENUES.kovacs; // the default repair shop, for old saves
export { VENUES, TIERS, TYPES, isOpen, nextOpen, hoursText };

export const DIFFICULTIES = {
  hard: { name: 'Nehéz', money: 2000, home: 'lakas-viii', props: ['lakas-viii'],
    car: { model: 'opal-astro', age: 25, cond: 44 }, stock: [] },
  medium: { name: 'Közepes', money: 6000, home: 'garazs-xiii', props: ['garazs-xiii'],
    car: { model: 'skodia-octavio', age: 12, cond: 63 }, stock: [] },
  easy: { name: 'Könnyű', money: 20000, home: 'telep-x', props: ['telep-x'],
    car: { model: 'toyoda-corollo', age: 3, cond: 90 }, stock: [{ model: 'volkner-golfo', age: 10, cond: 66 }] },
};

const listeners = new Set();
export const on = fn => listeners.add(fn);
export const emit = (type, data) => listeners.forEach(fn => fn(type, data));
// Other modules (business, staff, bank) plug in here.
export const hooks = { hourly: [], daily: [], monthly: [], monthlyDone: [], load: [], newGame: [], offerMod: [], offerMade: [], sold: [], bought: [], carMade: [] };
// Finishers for outside services other than repairs (technical inspection, detailing), keyed by c.place.svc.
export const shopDone = {};

export let S = null;          // the live state
let rnd = Math.random;
export const R = () => rnd();

const yearOf = t => new Date(t).getFullYear();
export const now = () => S.t;
export const nowYear = () => yearOf(S.t);
const hourOf = t => new Date(t).getHours();
const eur = n => `${Math.round(n).toLocaleString('hu-HU')} €`;

export function log(text, kind = 'info', extra) {
  S.log.unshift({ t: S.t, text, kind });
  if (S.log.length > 200) S.log.length = 200;
  emit('log', { text, kind, ...extra });
}
export function pay(amount, desc) {
  S.money -= amount;
  S.ledger.unshift({ t: S.t, desc, amount: -amount });
  if (S.ledger.length > 300) S.ledger.length = 300;
}
export function earn(amount, desc) {
  S.money += amount;
  S.ledger.unshift({ t: S.t, desc, amount });
}

// ---------- New game / save ----------
export function newGame(diffKey, company) {
  const seed = (Math.random() * 2 ** 31) | 0;
  rnd = makeRng(seed);
  setNextId(1);
  const d = DIFFICULTIES[diffKey];
  const start = new Date(); start.setHours(8, 0, 0, 0);
  S = {
    v: 1, geo: 2, seed, rngCalls: 0, diff: diffKey, company: company || 'Saját vállalkozás',
    t: start.getTime(), speed: 1, money: d.money, cars: [], listings: [], sales: [], jobs: [],
    props: d.props.map(id => ({ id, own: id === 'lakas-viii' ? 'lakás' : 'bérelt', since: start.getTime() })),
    player: { at: { kind: 'prop', id: d.home }, task: null, carId: null, xp: 0 },
    log: [], ledger: [], arrears: 0, over: false, stats: { bought: 0, sold: 0, profit: 0 },
  };
  const y = start.getFullYear(); setClock(S.t);
  const pc = generateCar(rnd, y, { model: d.car.model, year: y - d.car.age, cond: d.car.cond });
  hooks.carMade.forEach(f => f(pc));
  pc.place = { kind: 'prop', id: d.home }; pc.paid = 0; pc.boughtAt = S.t; pc.personal = true;
  pc.faults.forEach(f => { f.known = rnd() < 0.5 || f.known; });
  S.cars.push(pc); S.player.carId = pc.id;
  for (const st of d.stock) {
    const c = generateCar(rnd, y, { model: st.model, year: y - st.age, cond: st.cond });
    hooks.carMade.forEach(f => f(c));
    c.place = { kind: 'prop', id: d.home }; c.paid = Math.round(value(c, y) * 0.85); c.boughtAt = S.t;
    S.cars.push(c);
  }
  // the market opens with well over a hundred cars: every dealer's yard holds a handful, plus private sellers
  for (const dl of dealers()) { const n = 2 + Math.floor(rnd() * 5); for (let i = 0; i < n; i++) spawnListing(true, dl); }
  for (let i = 0; i < 60; i++) spawnListing(true, 'private');
  hooks.load.forEach(f => f(S));
  hooks.newGame.forEach(f => f(S));
  log(`Új vállalkozás indult: ${S.company.replace(/\.$/, "")}. Kezdőtőke: ${eur(d.money)}.`, 'good');
  log('Tipp: nézz körül a Piacon! Egy autót csak személyesen, a helyszínen vehetsz meg.', 'tip');
  save();
  emit('reset');
  return S;
}

export function save() {
  if (!S) return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ ...S, nextId: getNextId(), rs: (rnd.state && rnd.state()) })); } catch (e) { /* storage may be unavailable */ }
}
export function hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } }
export function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY); if (!raw) return null;
    const s = JSON.parse(raw); setNextId(s.nextId || 1000); delete s.nextId; delete s.rs;
    S = s; rnd = makeRng(s.seed ^ (s.t / 60000)); setClock(S.t);
    if (!S.geo) migrateGeo();
    dropRemovedModels(S);
    hooks.load.forEach(f => f(S));
    emit('reset'); return S;
  } catch (e) { return null; }
}

// Models taken out of the game: their listings go, cars already owned or ordered become the nearest model of the same make.
const REMOVED = { 'fiato-dukato': y => (y <= 2018 ? 'fiato-punta' : 'fiato-tippo') };
function dropRemovedModels(s) {
  s.listings = s.listings.filter(l => !REMOVED[l.car.model]);
  for (const c of s.cars) if (REMOVED[c.model]) c.model = REMOVED[c.model](c.year);
  for (const o of s.newOrders || []) if (REMOVED[o.model]) o.model = REMOVED[o.model](new Date(s.t).getFullYear());
}

// Saves from before the real map: move every position onto real Budapest.
function migrateGeo() {
  const posOf = d => d.kind === 'prop' ? PROPERTIES[d.id] : d.kind === 'venue' ? VENUES[d.id] : d.kind === 'shop' ? SHOP : d.kind === 'listing' && listing(d.id) ? listing(d.id) : PROPERTIES[S.props[0].id];
  for (const l of S.listings) { if (l.town) continue; const sp = spotIn(DISTRICT[l.district] || DISTRICTS[4], rnd); l.x = sp.x; l.z = sp.z; l.street = streetAt(sp.x, sp.z); }
  const t = S.player.task;
  if (t && t.type === 'trip') { const p = posOf(t.dest); t.pts = [{ x: p.x, z: p.z }, { x: p.x, z: p.z }]; S.player.at = { kind: 'travel', x: p.x, z: p.z }; }
  else if (S.player.at.kind === 'listing') { const p = posOf(S.player.at); S.player.at.x = p.x; S.player.at.z = p.z; }
  else if (S.player.at.kind === 'travel') S.player.at = { kind: 'prop', id: S.props[0].id };
  for (const c of S.cars) if (c.place.kind === 'transit') { const p = PROPERTIES[c.place.to]; c.place.from = { x: p.x, z: p.z }; }
  for (const e of S.staff || []) {
    const home = PROPERTIES[e.base] || PROPERTIES[S.props[0].id];
    e.pos = { x: home.x, z: home.z };
    if (e.trip) { const l = typeof e.trip.data === 'string' && listing(e.trip.data), p = e.trip.purpose === 'back' || !l ? home : l; e.trip.pts = [{ x: p.x, z: p.z }, { x: p.x, z: p.z }]; }
  }
  S.geo = 2;
}

// ---------- Queries ----------
export const car = id => S.cars.find(c => c.id === id);
export const listing = id => S.listings.find(l => l.id === id);
export const prop = id => S.props.find(p => p.id === id);
export const personalCar = () => S.player.carId && car(S.player.carId);
export const carsAt = propId => S.cars.filter(c => (c.place.kind === 'prop' && c.place.id === propId) || (c.place.kind === 'transit' && c.place.to === propId) || (c.place.kind === 'shop' && c.place.back === propId));
export const freeSlots = propId => PROPERTIES[propId].slots - carsAt(propId).length;
export const saleOf = carId => S.sales.find(s => s.carId === carId);
export const busy = () => !!S.player.task;
export const marketValue = c => value(c, nowYear());
export function playerPos() {
  const a = S.player.at;
  if (a.kind === 'prop') return PROPERTIES[a.id];
  if (a.kind === 'listing') { const l = listing(a.id); return l ? { x: l.x, z: l.z } : { x: a.x, z: a.z }; }
  if (a.kind === 'venue') return VENUES[a.id];
  if (a.kind === 'shop') return SHOP;
  return { x: a.x, z: a.z };
}
export function placeName(at) {
  if (at.kind === 'prop') return `${PROPERTIES[at.id].name}, ${PROPERTIES[at.id].town || PROPERTIES[at.id].d + ' kerület'}`;
  if (at.kind === 'listing' && at.dealer) { const dl = dealerById(at.dealer); return `${dl.name}, ${dl.street ? dl.street + ', ' : ''}${dl.town || dl.district + ' kerület'}`; }
  if (at.kind === 'listing') { const l = listing(at.id); return l ? `${l.seller.name}, ${l.street ? l.street + ', ' : ''}${l.town || l.district + ' kerület'}` : 'Eladó címe'; }
  if (at.kind === 'venue') { const v = VENUES[at.id]; return `${v.name}, ${v.street}, ${v.locShort}`; }
  return 'Úton';
}
// Is the personal car where the player is?
export function carHere() {
  const pc = personalCar(); if (!pc) return false;
  const a = S.player.at;
  if (pc.place.kind === 'player') return true;
  return a.kind === 'prop' && pc.place.kind === 'prop' && pc.place.id === a.id;
}
export function sellerOpen(t) { const h = hourOf(t); return h >= 8 && h < 20; }

// ---------- Market ----------
export const COUNTRY_SHARE = 0.26;
// Where a listing is, for people: "VIII. Józsefváros" or "Kecskemét".
export const whereOf = l => l.town ? l.town : `${l.district} ${DISTRICT[l.district] ? DISTRICT[l.district].name : ''}`;
export const whereShort = l => l.town ? l.town : `${l.district} ker.`;
// What the seller writes first about a damaged car
const DAMAGE_AD = {
  'sérült': c => drivable(c) ? 'Kisebb törés, menetképes, a képeken látható állapotban.' : 'Törött, nem menetképes, csak trélerrel vihető.',
  'totálkáros': () => 'Totálkáros, a biztosító leírta. Javításra vagy alkatrésznek.',
  'motorhibás': () => 'Motorhibás, nem indul. Motorcserével újra jó autó lehet.',
  'váltóhibás': () => 'Váltóhibás, nem kapcsol rendesen, így nem vezethető.',
};
// ---------- Sellers' reputation ----------
// Dealers are a fixed set of businesses with a rating built on many reviews: the better rated ones are more honest,
// disclose more of a car's faults, and ask more for the same car. Some private sellers have sold cars before and have
// a few reviews too.
const DEALER_FORM = ['Autó Kft.', 'Autóház', 'Autócentrum Kft.', 'Használtautó Kft.', 'és Társa Autókereskedés', 'Autókereskedés Bt.'];
export function dealers() {
  if (!S.dealers) {
    S.dealers = [];
    const used = new Set();
    while (S.dealers.length < 22) {
      const name = `${pick(rnd, LAST_NAMES)} ${pick(rnd, DEALER_FORM)}`; if (used.has(name)) continue; used.add(name);
      const honesty = Math.min(1, Math.max(0.15, 0.2 + rnd() * 0.85));
      S.dealers.push({ id: 'd' + S.dealers.length, name, honesty, rating: Math.round(Math.min(5, Math.max(1, 1.6 + honesty * 3.4 + (rnd() - 0.5) * 0.6)) * 10) / 10, reviews: 8 + Math.floor(rnd() * rnd() * 400) });
    }
  }
  return S.dealers;
}
export const dealerOf = l => l.seller.dealerId && dealers().find(d => d.id === l.seller.dealerId);
export const dealerById = id => dealers().find(d => d.id === id);
// Every dealer has its own yard: all of its cars stand there, and the market shows all of them.
export const DEALER_CAP = 12;
function dealerSpot(dl) {
  if (dl.x != null) return dl;
  const towns = places();
  if (towns.length && rnd() < 0.28) {
    const town = wpick(rnd, towns, p => Math.pow(p.pop, 0.85) / Math.pow(1 + Math.hypot(p.x, p.z) / 600, 1.6)), sp = spotInTown(town, rnd);
    Object.assign(dl, { town: town.name, townPop: town.pop, district: '', x: sp.x, z: sp.z, street: roadNameAt(sp.x, sp.z) });
  } else { const d = wpick(rnd, DISTRICTS), sp = spotIn(d, rnd); Object.assign(dl, { town: null, townPop: 0, district: d.n, x: sp.x, z: sp.z, street: streetAt(sp.x, sp.z) }); }
  return dl;
}
export const dealerStock = id => S.listings.filter(l => l.seller.dealerId === id);
// Cars sold out of hand fast: priced under the market, or simply wanted by many.
export const hotText = 'Kapós: sokan érdeklődnek iránta, gyorsan elkelhet.';
// Stars as text: '★ 4,3 (27 értékelés)'
export const ratingText = s => s.reviews ? `★ ${s.rating.toFixed(1).replace('.', ',')} (${s.reviews} értékelés)` : 'még nincs értékelése';
// Stolen cars: rare, and almost only older or damaged cars from private sellers who are not what they seem.
export const STOLEN_BASE = 0.004;

function spawnListing(initial = false, who = null) {
  const y = nowYear();
  // about one ad in six is a damaged car: crashed (some of them write-offs), a blown engine or a broken gearbox
  const dr = rnd(), damage = dr < 0.075 ? 'crash' : dr < 0.105 ? 'total' : dr < 0.135 ? 'motorhiba' : dr < 0.155 ? 'valtohiba' : null;
  const c = generateCar(rnd, y, { damage });
  hooks.carMade.forEach(f => f(c));
  let dl = who && who !== 'private' ? dealerSpot(who) : null;
  if (!who && rnd() < (damage ? 0.15 : 0.5)) {
    const room = dealers().filter(d => dealerStock(d.id).length < DEALER_CAP);
    if (room.length) dl = dealerSpot(pick(rnd, room));
  }
  const dealer = !!dl;
  let honesty = dl ? dl.honesty : Math.min(1, Math.max(0, rnd() * 0.9 + (rnd() < 0.3 ? 0.3 : 0)));
  // a well-rated dealer tells the buyer about more of the faults up front
  if (dl && dl.rating >= 3.5) for (const f of c.faults) if (!f.known && !f.fixed && rnd() < (dl.rating - 3.5) * 0.5) f.known = true;
  // a private seller who has sold cars before has a few reviews
  const pRated = !dealer && rnd() < 0.35;
  let stolen = false;
  if (!dealer) {
    const age = y - c.year, p = STOLEN_BASE * (age >= 12 ? 2.5 : 0.6) * (damage ? 2.5 : 1) * (honesty < 0.35 ? 2 : 0.5);
    if (rnd() < p) { stolen = true; c.stolen = true; honesty = Math.min(honesty, 0.3); }
  }
  const pRev = pRated && !(stolen && rnd() < 0.85) ? 1 + Math.floor(rnd() * 7) : 0;
  const pRating = pRev ? Math.round(Math.min(5, Math.max(1, 1.8 + honesty * 3 + (rnd() - 0.5) * 1.2)) * 10) / 10 : 0;
  const claim = sellerClaim(c, dealer ? Math.min(honesty, 0.6) : honesty, rnd);
  const dk = damageKind(c);
  if (dk) claim.text = `${DAMAGE_AD[dk](c)} ${claim.text}`;
  // Price from what the seller claims, not from the truth.
  const shown = JSON.parse(JSON.stringify(c));
  for (const k in shown.comps) shown.comps[k] = Math.max(shown.comps[k], Math.min(98, shown.comps[k] + (claim.claimed - overall(c.comps))));
  shown.faults = shown.faults.filter(f => f.known);
  const urgent = rnd() < 0.1;
  // dealers price by their reputation: a top-rated one asks clearly more than a poorly rated one for the same car
  const repF = dl ? 1 + (dl.rating - 2.5) * 0.06 + rnd() * 0.08 : 0.93 + rnd() * 0.2 + (pRating >= 4.5 ? 0.03 : 0);
  let ask = value(shown, y) * (dk ? (0.88 + rnd() * 0.2) * (dl ? 1 + (dl.rating - 3) * 0.04 : 1) : repF) * (urgent ? 0.8 : 1) * (stolen ? 0.9 : 1); // a damaged car must be priced to go
  ask = Math.max(dk ? 250 : 400, Math.round(ask / 50) * 50);
  const truth = value(c, y, { includeHidden: true });
  let floor = Math.max(Math.round(ask * (urgent ? 0.82 : 0.86 + rnd() * 0.1) / 10) * 10, Math.round(Math.min(ask, truth * 0.8) / 10) * 10);
  // About a quarter of the ads are from the rest of the country: bigger towns and nearer places more often.
  const towns = places();
  let d = null, town = null, spot;
  if (dl) { spot = { x: dl.x, z: dl.z }; if (dl.town) town = { name: dl.town, pop: dl.townPop }; else d = DISTRICT[dl.district] || { n: dl.district }; }
  else if (towns.length && rnd() < COUNTRY_SHARE) {
    town = wpick(rnd, towns, p => Math.pow(p.pop, 0.85) / Math.pow(1 + Math.hypot(p.x, p.z) / 600, 1.6));
    spot = spotInTown(town, rnd);
    ask = Math.max(400, Math.round(ask * (0.93 + rnd() * 0.04) / 50) * 50); // a little cheaper than in Budapest
  } else { d = wpick(rnd, DISTRICTS); spot = spotIn(d, rnd); }
  if (town) floor = Math.min(floor, Math.round(ask * 0.95 / 10) * 10);
  const posted = initial ? S.t - Math.floor(rnd() * (dl ? 20 : 6)) * DAY : S.t;
  const hot = !dk && (ask < value(shown, y) * 0.96 ? rnd() < 0.55 : rnd() < 0.07);
  const l = {
    id: newId('l'), car: c, ask, floor, urgent, hot, posted, expires: posted + (dl ? 25 + Math.floor(rnd() * 50) : 4 + Math.floor(rnd() * 15)) * DAY,
    seller: dl ? { name: dl.name, dealer, honesty, dealerId: dl.id } : { name: `${pick(rnd, LAST_NAMES)} ${pick(rnd, FIRST_NAMES)}`, dealer, honesty, rating: pRating, reviews: pRev },
    claim, district: d ? d.n : '', town: town ? town.name : null, townPop: town ? town.pop : 0, x: spot.x, z: spot.z, street: dl ? dl.street : town ? roadNameAt(spot.x, spot.z) : streetAt(spot.x, spot.z), visited: false, looked: false, inspected: false, tries: 0, agreed: null, reservedUntil: 0,
  };
  S.listings.push(l);
  return l;
}

// What the player knows about a listed car (component values shown or hidden).
export function listingView(l) {
  const c = l.car;
  const visible = ['karossz', 'belter', 'gumi'];
  const comps = {};
  for (const k in COMPONENTS) comps[k] = (l.inspected || (l.visited && visible.includes(k)) || (l.looked && k !== 'motor' && k !== 'valto')) ? c.comps[k] : null;
  return { comps, faults: c.faults.filter(f => f.known), km: c.km };
}

// ---------- Travel ----------
export function travelOptions(dest) {
  const from = playerPos();
  const r = route(from, dest);
  const opts = {};
  const pc = personalCar(), withMe = pc && pc.place.kind === 'player';
  for (const m of Object.keys(MODES)) {
    if (m === 'car' && !carHere()) continue;
    if (m !== 'car' && withMe) continue;
    opts[m] = { mode: m, name: modeName(m, r.km), min: tripMinutes(r.km, m), cost: tripCost(r.km, m), km: r.km };
  }
  return { route: r, opts };
}

function startTrip(dest, mode, purpose, extra = {}) {
  const from = playerPos();
  const r = route(from, dest);
  const min = tripMinutes(r.km, mode), cost = tripCost(r.km, mode);
  if (cost > 0) pay(cost, mode === 'car' ? `Üzemanyag (${r.km.toFixed(1)} km)` : `${modeName(mode, r.km)} (${r.km.toFixed(1)} km)`);
  const driving = mode === 'car' ? personalCar() : extra.driveCarId ? car(extra.driveCarId) : null;
  if (driving) { driving.place = { kind: 'player' }; driving.km += Math.round(r.km); if (driving.realKm) driving.realKm += Math.round(r.km); }
  S.player.task = { type: 'trip', mode, pts: r.pts, start: S.t, end: S.t + min * MIN, dest: purpose, drivingId: driving ? driving.id : null, bridge: r.bridge };
  S.player.at = { kind: 'travel', x: from.x, z: from.z };
  emit('trip');
  return min;
}

export function goToListing(id, mode) {
  const l = listing(id); if (!l || busy()) return { err: 'Most nem indulhatsz el.' };
  const { opts } = travelOptions(l); if (!opts[mode]) return { err: 'Ez a közlekedési mód most nem elérhető.' };
  const arrive = S.t + opts[mode].min * MIN;
  if (!sellerOpen(arrive)) return { err: 'Az eladó 8:00 és 20:00 között fogad. Erre az időre nem érnél oda.' };
  l.reservedUntil = Math.max(l.reservedUntil || 0, arrive + 3 * HOUR);
  const m = startTrip(l, mode, { kind: 'listing', id, dealer: l.seller.dealerId || null });
  log(`Felhívtad ${l.seller.name} eladót, megbeszéltétek a megtekintést. Indulás: ${opts[mode].name.toLowerCase()}, kb. ${m >= 90 ? Math.floor(m / 60) + ' óra ' + (m % 60) + ' perc' : m + ' perc'}.`);
  return { ok: true };
}

export function goToProp(id, mode, driveCarId) {
  if (busy()) return { err: 'Most nem indulhatsz el.' };
  const p = PROPERTIES[id];
  if (driveCarId) {
    const { route: r } = travelOptions(p);
    const min = tripMinutes(r.km, 'car'), cost = tripCost(r.km, 'car');
    pay(cost, `Üzemanyag (${r.km.toFixed(1)} km)`);
    const c = car(driveCarId); c.place = { kind: 'player' }; c.km += Math.round(r.km);
    S.player.task = { type: 'trip', mode: 'car', pts: r.pts, start: S.t, end: S.t + min * MIN, dest: { kind: 'prop', id }, drivingId: c.id, bridge: r.bridge };
    S.player.at = { kind: 'travel', ...playerPosRaw() };
    emit('trip');
    log(`Hazavezeted: ${carName(c)}. Kb. ${min} perc.`);
    return { ok: true };
  }
  const { opts } = travelOptions(p); if (!opts[mode]) return { err: 'Ez a közlekedési mód most nem elérhető.' };
  const m = startTrip(p, mode, { kind: 'prop', id });
  log(`Elindultál ide: ${p.name} (${p.locShort}). Kb. ${m} perc.`);
  return { ok: true };
}
export function goToVenue(id, mode) {
  if (busy()) return { err: 'Most nem indulhatsz el.' };
  const v = VENUES[id]; if (!v) return { err: 'Nincs ilyen hely.' };
  const { opts } = travelOptions(v); if (!opts[mode]) return { err: 'Ez a közlekedési mód most nem elérhető.' };
  const m = startTrip(v, mode, { kind: 'venue', id });
  log(`Elindultál ide: ${v.name} (${v.locShort}). Kb. ${m} perc.${isOpen(v, S.t + m * MIN) ? '' : ' Figyelem: mire odaérsz, zárva lesz.'}`);
  return { ok: true };
}
export const atVenue = type => { const a = S.player.at; return a.kind === 'venue' && !busy() && (!type || VENUES[a.id].type === type) ? VENUES[a.id] : null; };
function playerPosRaw() { const p = playerPos(); return { x: p.x, z: p.z }; }

function arrive(task) {
  const dest = task.dest;
  const drv = task.drivingId && car(task.drivingId);
  // on a trailer, a tow truck or a car transporter
  const carried = [task.carried, ...(task.carriedIds || [])].filter(Boolean).map(car).filter(Boolean);
  if (dest.kind === 'prop') for (const x of carried) x.place = { kind: 'prop', id: dest.id };
  if (dest.kind === 'prop') {
    S.player.at = { kind: 'prop', id: dest.id };
    if (drv) drv.place = { kind: 'prop', id: dest.id };
    log(`Megérkeztél: ${PROPERTIES[dest.id].name}.`);
    if (drv && !drv.personal && hiddenFaults(drv).length && rnd() < 0.3) revealRandom(drv, 'Útközben');
  } else if (dest.kind === 'venue') {
    const v = VENUES[dest.id];
    S.player.at = { kind: 'venue', id: dest.id };
    log(isOpen(v, S.t) ? `Megérkeztél: ${v.name}.` : `Megérkeztél: ${v.name}, de most zárva van. Nyitvatartás: ${hoursText(v)}.`, isOpen(v, S.t) ? 'info' : 'warn', { open: { venue: v.id } });
  } else if (dest.kind === 'listing') {
    const l = listing(dest.id);
    const last = task.pts[task.pts.length - 1];
    const dId = l ? l.seller.dealerId || null : dest.dealer || null;
    S.player.at = { kind: 'listing', id: l ? dest.id : null, dealer: dId, x: last.x, z: last.z };
    if (dId && !l) { log(`Megérkeztél: ${dealerById(dId).name}. Amit nézni jöttél, közben elkelt, de a többi autójukat megnézheted.`, 'warn'); }
    for (const x of dId ? dealerStock(dId) : l ? [l] : []) {
      x.visited = true;
      // Visible condition: faults that cannot hide show up on arrival.
      x.car.faults.forEach(f => { if (!f.known && FAULT[f.id].hide < 0.15) f.known = true; });
    }
    if (l) {
      log(dId ? `Megérkeztél: ${l.seller.name}. Nézd meg az autót: ${carName(l.car)}. A kereskedés többi autóját is megnézheted, rájuk kattintva.` : `Megérkeztél ${l.seller.name} eladóhoz. Nézd meg az autót: ${carName(l.car)}.`, 'good', { open: { listing: l.id } });
    } else if (!dId) log('Megérkeztél, de az autót közben eladták.', 'bad');
  }
  S.player.task = null;
  emit('arrive', dest);
}

// ---------- At the seller ----------
// At the seller's: the car itself, or any car of the dealer whose yard the player is at.
const here = id => { const a = S.player.at; if (a.kind !== 'listing' || busy()) return false; if (a.id === id) return true; const l = a.dealer && listing(id); return !!l && l.seller.dealerId === a.dealer; };
export const atListing = here;

export function lookAround(id) {
  const l = listing(id); if (!l || !here(id) || l.looked) return { err: 'Nem lehetséges.' };
  l.looked = true;
  let found = 0;
  for (const f of l.car.faults) if (!f.known && !f.fixed && rnd() < (1 - FAULT[f.id].hide) + 0.25) { f.known = true; found++; }
  S.player.task = { type: 'wait', end: S.t + 30 * MIN, label: 'Átnézed az autót' };
  log(found ? `Alaposan körbenézted az autót: ${found} hibát találtál.` : 'Alaposan körbenézted az autót, szemmel nem láttál hibát.', found ? 'warn' : 'info', { open: { listing: id } });
  return { ok: true };
}

export const inspectCost = c => Math.round(90 * MAKES[MODEL[c.model].make].cls / 5) * 5;
export function inspect(id) {
  const l = listing(id); if (!l || !here(id) || l.inspected) return { err: 'Nem lehetséges.' };
  const van = hasVehicle('szerelo'), cost = van ? 0 : inspectCost(l.car);
  if (S.money < cost) return { err: 'Nincs rá elég pénzed.' };
  if (cost) pay(cost, `Szervizes átvizsgálás: ${carName(l.car)}`);
  l.inspected = true; l.looked = true;
  let found = 0;
  for (const f of l.car.faults) if (!f.known && !f.fixed && rnd() < (FAULT[f.id].odo ? 0.65 : 0.9)) { f.known = true; found++; }
  S.player.task = { type: 'wait', end: S.t + (van ? 1.5 : 2) * HOUR, label: van ? 'Diagnosztika a szerelőautóval' : 'Szervizes átvizsgálás' };
  log(found ? `Az átvizsgálás ${found} rejtett hibát tárt fel.` : 'Az átvizsgálás nem talált rejtett hibát.', found ? 'warn' : 'good', { open: { listing: id } });
  return { ok: true };
}

// A deposit (foglaló) holds a car for 3 days at the price it stands at now; it counts toward the price, and is lost if
// the player does not buy the car in time. It can be sent from anywhere after a phone call.
export const CAR_HOLD_DAYS = 3;
export const carDeposit = l => Math.max(100, Math.round((l.agreed || l.ask) * 0.1 / 50) * 50);
export const lockedPrice = l => l.agreed || (l.tries >= 3 && l.counter) || l.ask;
export function depositListing(id) {
  const l = listing(id); if (!l) return { err: 'Ez a hirdetés már nem elérhető.' };
  if (l.dep) return { err: 'Ezt az autót már lefoglaltad.' };
  const amt = carDeposit(l); if (S.money < amt) return { err: 'Nincs elég pénzed a foglalóra.' };
  pay(amt, `Foglaló: ${carName(l.car)} (${l.seller.name})`);
  l.agreed = lockedPrice(l); l.dep = amt; l.depUntil = S.t + CAR_HOLD_DAYS * DAY;
  log(`Lefoglaltad: ${carName(l.car)}, ${eur(amt)} foglalóval, ${fmtDate(l.depUntil)}-ig. Az ár ${eur(l.agreed)}, a foglalót beszámítják.`, 'good', { open: { listing: id } });
  emit('listing'); return { ok: true };
}
export function haggle(id, amount) {
  const l = listing(id); if (!l || !here(id)) return { err: 'Csak a helyszínen alkudhatsz.' };
  if (l.agreed) return { err: 'Már megegyeztetek.' };
  if (l.tries >= 3) return { err: 'Az eladó már nem hajlandó tovább alkudni.' };
  amount = Math.round(amount);
  l.tries++;
  // Known faults give the buyer leverage.
  const leverage = l.car.faults.filter(f => f.known && !f.fixed && !f.declared).reduce((s, f) => s + f.cost * 0.6, 0); // what the ad already said is in the price
  const floor = Math.max(250, Math.round((l.floor - leverage * (l.seller.honesty > 0.5 ? 0.8 : 0.5)) / 10) * 10);
  if (amount >= floor) { l.agreed = Math.min(amount, l.ask); return { ok: true, msg: `Az eladó elfogadta: ${eur(l.agreed)}.`, accepted: true }; }
  if (l.tries >= 3) return { ok: true, msg: 'Ennyiért nem adja. Ez volt az utolsó ajánlatod, az eladó nem alkuszik tovább.' };
  const counter = Math.round(Math.max(floor, (floor + Math.min(l.ask, amount * 1.25)) / 2) / 50) * 50;
  l.counter = Math.min(l.ask, counter);
  return { ok: true, msg: amount < floor * 0.8 ? `Az eladó kinevette az ajánlatot. Legfeljebb ${eur(l.counter)} körül engedne.` : `Az eladó ellenajánlata: ${eur(l.counter)}.` };
}

export function buyOptions(id) {
  const l = listing(id);
  const props = S.props.map(p => { const r = route(l, PROPERTIES[p.id]); return { id: p.id, name: PROPERTIES[p.id].name, free: freeSlots(p.id), km: r.km, tow: towCost(r.km) }; });
  return { props, canDrive: !carHere() && drivable(l.car, true), broken: !drivable(l.car, true), own: ownTransport() };
}
// Own transport for a bought car: a tow truck (if the player did not come by their own car) or a trailer behind it.
export function ownTransport() {
  if (carHere() && hasVehicle('utanfuto')) return { type: 'utanfuto', name: 'Utánfutóval, a saját autóddal húzva', slow: 1.2, perKm: 0.28 };
  if (!carHere() && hasVehicle('mento')) return { type: 'mento', name: 'Saját autómentővel', slow: 1.15, perKm: 0.35 };
  if (!carHere() && hasVehicle('plato')) return { type: 'plato', name: 'Saját autószállító teherautóval', slow: 1.25, perKm: 0.5 };
  return null;
}
export const towCost = km => Math.round(55 + km * 2.4);

// how: 'drive' (player drives it to destPropId) or 'tow' (trailer delivers it)
export function buy(id, price, how, destPropId) {
  const l = listing(id); if (!l || !here(id)) return { err: 'Csak a helyszínen veheted meg.' };
  price = l.agreed || price || l.ask;
  if (price < l.ask && !l.agreed && !(l.counter && price >= l.counter)) return { err: 'Előbb egyezz meg az árban.' };
  if (S.money < price - (l.dep || 0)) return { err: 'Nincs elég pénzed.' };
  if (freeSlots(destPropId) <= 0) return { err: 'Nincs szabad hely ott, ahová vinnéd.' };
  if (how === 'own' && !ownTransport()) return { err: 'Nincs autómentőd vagy utánfutód ehhez.' };
  if (how === 'drive' && carHere()) return { err: 'A saját autóddal jöttél: az új autót trélerrel kell elvinni.' };
  if (how === 'drive' && !drivable(l.car, true)) return { err: 'Ez az autó nem menetképes, csak trélerrel vihető el.' };
  const c = l.car;
  if (S.money < price - (l.dep || 0)) return { err: 'Nincs elég pénzed.' };
  pay(price - (l.dep || 0), `Autóvásárlás: ${carName(c)} (${c.year})${l.dep ? `, a ${eur(l.dep)} foglaló beszámítva` : ''}`);
  c.paid = price; c.boughtAt = S.t; c.history.push({ t: S.t, text: `Megvásárolva ${eur(price)} összegért` });
  S.listings = S.listings.filter(x => x.id !== id);
  S.cars.push(c);
  S.stats.bought++;
  hooks.bought.forEach(f => f(c));
  log(`Megvetted: ${carName(c)} (${c.year}) ${eur(price)} összegért.`, 'good');
  if (how === 'own') {
    const o = ownTransport(); if (!o) return { err: 'Nincs autómentőd vagy utánfutód ehhez.' };
    const r = route(l, PROPERTIES[destPropId]), min = Math.round(tripMinutes(r.km, 'car') * o.slow), cost = Math.round(r.km * o.perKm);
    if (cost) pay(cost, `Üzemanyag (${o.name.toLowerCase()}, ${r.km.toFixed(1)} km)`);
    const pc = carHere() ? personalCar() : null;
    if (pc) { pc.place = { kind: 'player' }; pc.km += Math.round(r.km); }
    c.place = { kind: 'player' };
    S.player.task = { type: 'trip', mode: 'car', pts: r.pts, start: S.t, end: S.t + min * MIN, dest: { kind: 'prop', id: destPropId }, drivingId: pc ? pc.id : null, carried: c.id, bridge: r.bridge };
    S.player.at = { kind: 'travel', x: l.x, z: l.z };
    log(`${o.name} viszed: ${carName(c)}. Kb. ${min} perc.`);
    emit('trip');
  } else if (how === 'tow') {
    const r = route(l, PROPERTIES[destPropId]);
    const cost = towCost(r.km);
    pay(cost, `Trélerszállítás: ${carName(c)}`); c.spent = (c.spent || 0) + cost;
    c.place = { kind: 'transit', to: destPropId, until: S.t + (2 + Math.floor(rnd() * 4)) * HOUR, from: { x: l.x, z: l.z } };
    log(`Trélert rendeltél (${eur(cost)}). Pár órán belül odaér ide: ${PROPERTIES[destPropId].name}.`);
    S.player.at = { kind: 'listing', id: null, x: l.x, z: l.z };
  } else {
    c.place = { kind: 'player' };
    S.player.at = { kind: 'listing', id: null, x: l.x, z: l.z };
    goToProp(destPropId, 'car', c.id);
  }
  emit('cars');
  return { ok: true };
}

// ---------- Owned cars: repair and care ----------
function addWorkHours(t, hours) {
  let left = hours * 60, cur = t;
  while (left > 0) {
    const d = new Date(cur), h = d.getHours() + d.getMinutes() / 60, dow = d.getDay();
    const open = dow !== 0 && h >= 8 && h < (dow === 6 ? 12 : 17);
    if (open) {
      const close = new Date(cur); close.setHours(dow === 6 ? 12 : 17, 0, 0, 0);
      const can = (close - cur) / MIN;
      const use = Math.min(can, left); cur += use * MIN; left -= use;
    } else {
      const nx = new Date(cur); if (h >= 8) nx.setDate(nx.getDate() + 1); nx.setHours(8, 0, 0, 0); cur = nx.getTime();
    }
  }
  return cur;
}

export function repairQuote(c, faultIdx) {
  const f = c.faults[faultIdx];
  return { cost: f.cost, hours: Math.max(2, Math.round(2 + f.cost / 140)) };
}
export function refurbQuote(c, comp) {
  const cls = MAKES[MODEL[c.model].make].cls, cur = c.comps[comp], target = 88;
  if (cur >= target - 2) return null;
  const k = { motor: 26, valto: 20, futomu: 11, fek: 6, karossz: 16, belter: 9, elektr: 10, gumi: 7 }[comp];
  return { cost: Math.round((target - cur) * k * cls / 10) * 10, hours: Math.max(2, Math.round((target - cur) / 7)), target };
}

function canWorkOn(c) {
  if (!c || c.place.kind !== 'prop') return 'Az autónak az egyik telephelyeden kell állnia.';
  if (saleOf(c.id)) return 'Előbb vond vissza a hirdetést.';
  return null;
}

// Outside repair shops and tyre shops. Each has opening hours, a price level, a waiting list, and the small ones
// do not take on everything and sometimes botch a job.
export const SHOP_PICKUP = 40;
export const shopTier = v => v.type === 'gumis' ? { name: 'Gumiszerviz', price: 0.8, speed: 0.6, botch: 0.02 } : TIERS[v.tier];
const isTyreJob = (c, it) => it.type === 'comp' ? it.comp === 'gumi' : FAULT[c.faults[it.idx].id].comp === 'gumi';
// null if this shop does the job, otherwise why not
export function shopRefuses(v, c, it) {
  if (v.type === 'gumis') return isTyreJob(c, it) ? null : 'csak gumis munkát vállal';
  if (v.type !== 'szerviz') return 'nem szerviz';
  if (v.tier === 'kis') {
    if (it.type === 'fault' && c.faults[it.idx].id === 'rozsda') return 'nincs fényezőjük';
    if (it.type === 'fault' && SMALL_NO.includes(c.faults[it.idx].id)) return 'ezt nem vállalja';
    if (it.type === 'comp' && SMALL_NO_COMP.includes(it.comp)) return 'ezt nem vállalja';
  }
  return null;
}
const kmBetween = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) * 0.13;
// Collecting and returning the car: free-ish in town, more from far away.
export function pickupFee(v, c) {
  const from = c.place.kind === 'prop' ? PROPERTIES[c.place.id] : v, km = kmBetween(from, v);
  return Math.round(((v.type === 'gumis' ? 25 : SHOP_PICKUP) + Math.max(0, km - 15) * 1.6) / 5) * 5;
}
export function shopDate(v = SHOP) {
  const tr = shopTier(v);
  if (v.type === 'gumis') return nextOpen(v, Math.max(S.t + 2 * HOUR, (S.vwait && S.vwait[v.id]) ? S.t + DAY : 0));
  const days = (S.vwait && S.vwait[v.id]) || tr.wait;
  const d = new Date(S.t); d.setDate(d.getDate() + days); d.setHours(0, 0, 0, 0);
  return nextOpen(v, d.getTime());
}
function shopWork(c, items, v = SHOP) {
  const tr = shopTier(v);
  let cost = 0, hours = 0; const work = [];
  for (const it of items) {
    if (it.type === 'fault') { const f = c.faults[it.idx]; if (!f || f.fixed) continue; const q = repairQuote(c, it.idx); cost += q.cost; hours += q.hours; work.push(it); }
    else { const q = refurbQuote(c, it.comp); if (q) { cost += q.cost; hours += q.hours; work.push({ ...it, target: q.target }); } }
  }
  return { cost: Math.round(cost * tr.price / 10) * 10, hours: Math.max(1, Math.round(hours * tr.speed)), work };
}
export function shopQuote(c, items, venueId) {
  const v = VENUES[venueId] || SHOP, no = items.map(it => shopRefuses(v, c, it)).filter(Boolean);
  const { cost, hours } = shopWork(c, items, v);
  return { v, cost, hours, pickup: pickupFee(v, c), at: shopDate(v), refused: items.filter(it => shopRefuses(v, c, it)), no };
}
// items: [{type:'fault', idx}|{type:'comp', comp}]. Books the first free date; the shop collects the car then and
// is paid when it collects it.
export function sendToShop(carId, items, venueId = 'kovacs') {
  const c = car(carId); const why = canWorkOn(c); if (why) return { err: why };
  const v = VENUES[venueId]; if (!v) return { err: 'Nincs ilyen szerviz.' };
  if (c.booking) return { err: `Erre az autóra már van szervizidőpontod: ${fmtDate(c.booking.at)}.` };
  if (!items.length) return { err: 'Válassz legalább egy munkát.' };
  const bad = items.filter(it => shopRefuses(v, c, it));
  if (bad.length) return { err: `${v.name}: ${bad.length} kiválasztott munkát nem vállal (${shopRefuses(v, c, bad[0])}). Válassz másik szervizt, vagy vedd ki ezeket.` };
  const { cost, work } = shopWork(c, items, v), at = shopDate(v), fee = pickupFee(v, c);
  c.booking = { at, venue: v.id, items: work.map(w => (w.type === 'fault' ? { type: 'fault', idx: w.idx } : { type: 'comp', comp: w.comp })) };
  log(`Szervizidőpont: ${v.name}, ${fmtDate(at)}, ${carName(c)}. Akkor jönnek érte; a javítás (kb. ${eur(cost + fee)} szállítással) akkor fizetendő.`);
  emit('cars');
  return { ok: true, at };
}
export function cancelBooking(carId) { const c = car(carId); if (c && c.booking) { c.booking = null; log(`Lemondtad a szervizidőpontot: ${carName(c)}.`); emit('cars'); } return { ok: true }; }
function startShop(c) {
  const b = c.booking, v = VENUES[b.venue] || SHOP;
  if (c.place.kind === 'transit') return; // they wait until it arrives
  c.booking = null;
  const drop = why => log(`Elmaradt a szervizidőpont (${carName(c)}): ${why}`, 'warn', { open: { car: c.id } });
  if (c.place.kind !== 'prop') return drop('az autó nem volt a helyén.');
  if (saleOf(c.id)) return drop('az autó meg van hirdetve.');
  const { cost, hours, work } = shopWork(c, b.items, v), fee = pickupFee(v, c);
  if (!work.length) return drop('már nincs rajta elvégezni való munka.');
  if (S.money < cost + fee) return drop(`nem volt elég pénzed (${eur(cost + fee)} kellett volna).`);
  pay(cost + fee, `${v.name}: ${carName(c)} (${work.length} tétel, szállítással)`); c.spent = (c.spent || 0) + cost + fee;
  const tr = shopTier(v);
  for (const w of work) w.botch = rnd() < tr.botch;
  const until = addOpenHours(v, S.t + HOUR, hours);
  c.place = { kind: 'shop', until, back: c.place.id, work, venue: v.id };
  if (c.id === S.player.carId) log('Figyelem: a saját autód szervizben van, addig tömegközlekedéssel jársz.', 'warn');
  log(`Elvitték ide: ${v.name}, ${carName(c)}. Elkészül: ${fmtDate(until)}.`, 'info', { open: { car: c.id } });
  emit('cars');
}

function finishShop(c) {
  if (c.place.svc && shopDone[c.place.svc]) return shopDone[c.place.svc](c);
  const w = c.place.work, back = c.place.back, v = VENUES[c.place.venue] || SHOP, bad = [];
  for (const it of w) {
    if (it.type === 'fault') {
      const f = c.faults[it.idx]; if (!f || f.fixed) continue;
      if (it.botch) { f.known = true; bad.push(faultName(f)); continue; }
      f.fixed = true; f.known = true; c.comps[FAULT[f.id].comp] = Math.min(100, c.comps[FAULT[f.id].comp] + FAULT[f.id].hit); c.history.push({ t: S.t, text: `Javítva: ${faultName(f)}` });
    } else {
      const target = it.botch ? it.target - 12 : it.target;
      c.comps[it.comp] = Math.max(c.comps[it.comp], target); c.history.push({ t: S.t, text: `Felújítva: ${COMPONENTS[it.comp].name}` });
      if (it.botch) bad.push(`${COMPONENTS[it.comp].name} felújítása (gyengébb lett a vártnál)`);
    }
  }
  // Mechanics sometimes find more while the car is on the lift.
  const hid = hiddenFaults(c);
  if (v.type === 'szerviz' && hid.length && rnd() < (v.tier === 'nagy' ? 0.85 : v.tier === 'kis' ? 0.5 : 0.7)) { const f = pick(rnd, hid); f.known = true; log(`A szerelő (${v.name}) talált egy újabb hibát a(z) ${carName(c)} autón: ${faultName(f)} (kb. ${eur(f.cost)}).`, 'warn', { open: { car: c.id } }); }
  c.place = { kind: 'prop', id: back };
  if (bad.length) log(`Visszahozták, de nem lett rendesen megcsinálva (${v.name}): ${bad.join(', ')}. ${carName(c)}`, 'bad', { open: { car: c.id } });
  else log(`Elkészült és visszaszállították: ${carName(c)} (${v.name}).`, 'good', { open: { car: c.id } });
}

export function detail(carId) {
  const c = car(carId); const why = canWorkOn(c); if (why) return { err: why };
  if (busy()) return { err: 'Most nem érsz rá.' };
  if (!(S.player.at.kind === 'prop' && S.player.at.id === c.place.id)) return { err: 'Ott kell lenned, ahol az autó áll.' };
  if (c.detailed) return { err: 'Ezt az autót már kitakarítottad.' };
  pay(25, `Tisztítószerek: ${carName(c)}`); c.spent = (c.spent || 0) + 25;
  c.detailed = true;
  c.comps.belter = Math.min(78, Math.max(c.comps.belter, c.comps.belter + 9));
  c.comps.karossz = Math.min(78, Math.max(c.comps.karossz, c.comps.karossz + 5));
  S.player.task = { type: 'wait', end: S.t + 4 * HOUR, label: `Takarítás és polírozás: ${carName(c)}` };
  log(`Nekiálltál kitakarítani és polírozni: ${carName(c)} (4 óra).`);
  return { ok: true };
}

// ---------- Own hands: repairs and dismantling in a garage of one's own ----------
// Experience is hours of own work. It makes the player faster, lets them take on harder jobs and botch fewer of them.
export const DIY_LEVELS = [
  { name: 'Kezdő', xp: 0, speed: 1.3 },
  { name: 'Haladó', xp: 50, speed: 1.1 },
  { name: 'Gyakorlott', xp: 200, speed: 0.95 },
  { name: 'Mester', xp: 500, speed: 0.8 },
];
const BOTCH = [0.15, 0.2, 0.26, 0.32];          // the chance to botch a job of that difficulty at just the level it needs
const BOTCH_SKILL = [1, 0.45, 0.2, 0.08];       // ... and with one, two, three levels to spare
export const diyXp = () => S.player.xp || 0;
export const diyLevel = (xp = diyXp()) => DIY_LEVELS.reduce((l, L, i) => (xp >= L.xp ? i : l), 0);
// No work on the street: it is forbidden and there is no room. A garage, a yard, a workshop or a showroom will do.
export const canDiyAt = propId => !!PROPERTIES[propId] && PROPERTIES[propId].kind !== 'utca';
const hasLift = propId => { const p = prop(propId); return !!(p && p.equip && p.equip.alap); };
const workHours = (h, propId) => Math.max(1, Math.round(h * DIY_LEVELS[diyLevel()].speed * (hasLift(propId) ? 0.8 : 1) * (hasVehicle('szerelo') ? 0.9 : 1) * 2) / 2);
export const NO_STREET = 'Az utcán nem szerelhetsz. Ehhez garázs, telephely vagy műhely kell, vagy vidd szervizbe.';

// A job on a known fault: parts (about half a shop's price, less what a botched try left usable), hours, the level it
// needs and the chance to botch it. null: not a job for the player.
export function diyQuote(c, idx) {
  const f = c.faults[idx], d = f && !f.fixed && f.known && DIY[f.id]; if (!d) return null;
  const [h0, need] = d, lvl = diyLevel(), h = f.id === 'rozsda' ? Math.round(5 + rustOf(c) / 6) : h0; // rust: grinding, welding, filler and paint, longer when it has spread
  const parts = partsPrice(c, idx);
  const used = f.parts && f.parts.src === 'bontott';
  const botch = lvl < need ? null : Math.min(0.6, BOTCH[need] * BOTCH_SKILL[Math.min(3, lvl - need)] + (used ? 0.05 : 0));
  return { parts, have: partsReady(f), coming: f.parts && !partsReady(f) ? f.parts.at : 0, used, hours: workHours(h, c.place.id), need, locked: lvl < need, botch, place: c.place.kind === 'prop' && canDiyAt(c.place.id) };
}

// ---------- Parts for the player's own work ----------
// New parts from a parts store (in person, or delivered for a fee), used ones from a scrapyard (cheaper, a little riskier).
// Big parts can only be carried home in a van.
export const USED_PARTS = 0.55;
export const partsReady = f => !!(f && f.parts && (!f.parts.at || f.parts.at <= S.t));
export const bulky = f => f.id !== 'rozsda' && f.cost >= 700 || (['motor', 'valto', 'karossz'].includes(FAULT[f.id].comp) && f.cost >= 400);
export function partsPrice(c, idx, v) {
  const f = c.faults[idx], k = v ? (v.type === 'bonto' ? USED_PARTS : v.price || 1) : 1;
  return Math.max(0, Math.round((f.cost * 0.5 * k - (f.diyCredit || 0)) / 10) * 10);
}
// Known faults on the player's cars the player could fix, with no parts yet.
export function partsNeeded() {
  const out = [];
  for (const c of S.cars) c.faults.forEach((f, i) => { if (f.known && !f.fixed && DIY[f.id] && !f.parts) out.push({ c, i, f }); });
  return out;
}
const deliverAt = v => { const d = new Date(S.t); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return addOpenHours(v, nextOpen(v, d.getTime()), 2); };
export const deliverFee = (v, c) => Math.round(((v.deliver || 15) + (c.place.kind === 'prop' ? Math.max(0, kmBetween(v, PROPERTIES[c.place.id]) - 20) * 0.6 : 0)) / 5) * 5;
// The nearest parts store that delivers to where the car is.
export function nearestStore(c) {
  const at = c.place.kind === 'prop' ? PROPERTIES[c.place.id] : playerPos();
  return Object.values(VENUES).filter(v => v.type === 'alkatresz').sort((a, b) => kmBetween(a, at) - kmBetween(b, at))[0];
}
export function orderParts(carId, idx, storeId) {
  const c = car(carId), f = c && c.faults[idx]; if (!f || f.fixed || !DIY[f.id]) return { err: 'Ehhez nincs mit rendelni.' };
  if (f.parts) return { err: 'Az alkatrész már megvan vagy úton van.' };
  const v = VENUES[storeId] || nearestStore(c), price = partsPrice(c, idx, v), fee = deliverFee(v, c);
  if (S.money < price + fee) return { err: `Nincs elég pénzed (${eur(price + fee)}).` };
  pay(price + fee, `Alkatrész-rendelés (${v.name}): ${carName(c)}, ${FAULT[f.id].name.toLowerCase()}`); c.spent = (c.spent || 0) + price + fee;
  f.parts = { src: 'új', paid: price, at: deliverAt(v) }; f.diyCredit = 0;
  log(`Megrendelted az alkatrészt (${v.name}). Kiszállítás: ${fmtDate(f.parts.at)}, oda, ahol az autó áll.`);
  emit('cars'); return { ok: true };
}
export function buyPartsHere(carId, idx) {
  const v = atVenue(); if (!v || (v.type !== 'alkatresz' && v.type !== 'bonto')) return { err: 'Alkatrészt boltban vagy bontóban vehetsz.' };
  if (!isOpen(v, S.t)) return { err: `Zárva van. Nyitvatartás: ${hoursText(v)}.` };
  const c = car(carId), f = c && c.faults[idx]; if (!f || f.fixed || !DIY[f.id]) return { err: 'Ehhez nincs mit venni.' };
  if (f.parts) return { err: 'Ez már megvan.' };
  if (v.type === 'bonto' && ['elektr'].includes(FAULT[f.id].comp)) return { err: 'Ilyet a bontóban nem találnak.' };
  if (bulky(f) && !canCarryBulky()) return { err: 'Ez nagy, nehéz alkatrész: csak furgonnal vagy teherautóval viheted el. Bérelj egyet, vagy kérj házhoz szállítást.' };
  const price = partsPrice(c, idx, v);
  if (S.money < price) return { err: `Nincs elég pénzed (${eur(price)}).` };
  pay(price, `${v.type === 'bonto' ? 'Bontott alkatrész' : 'Alkatrész'} (${v.name}): ${carName(c)}, ${FAULT[f.id].name.toLowerCase()}`); c.spent = (c.spent || 0) + price;
  f.parts = { src: v.type === 'bonto' ? 'bontott' : 'új', paid: price }; f.diyCredit = 0;
  log(`Megvetted: ${FAULT[f.id].name.toLowerCase()} alkatrészei (${carName(c)}), ${eur(price)}.`, 'good');
  emit('cars'); return { ok: true };
}

// ---------- Commercial vehicles: bought or rented ----------
export const FLEET = {
  furgon:   { name: 'Furgon (kisteherautó)', buy: 9500, rent: 45, monthly: 70, note: 'Nagy alkatrészeket (motor, váltó, karosszériaelemek) magad hozhatsz el a boltból vagy a bontóból.' },
  mento:    { name: 'Autómentő (platós)', buy: 32000, rent: 130, monthly: 220, note: 'Megvett autót magad szállíthatsz el akkor is, ha nem menetképes: csak üzemanyag kell. Akkor használható, ha nem a saját autóddal mentél.' },
  utanfuto: { name: 'Autószállító utánfutó', buy: 2900, rent: 35, monthly: 20, note: 'A saját autóddal húzva elhozhatsz egy megvett autót (nem menetképeset is), ha a saját autóddal mentél.' },
  plato:    { name: 'Platós autószállító teherautó (3 autó)', buy: 58000, rent: 180, monthly: 350, cap: 3, note: 'Egyszerre 3 autót vihetsz a helyeid között, és a megvett autót is elhozhatod vele (ha nem a saját autóddal mentél).' },
  szerelo:  { name: 'Mobil szerelőautó', buy: 24000, rent: 90, monthly: 160, note: 'Teljes diagnosztika és szerszámkészlet: az eladónál ingyen, gyorsabban átvizsgálhatod az autót, a saját helyeiden pedig 10%-kal gyorsabban szerelsz. Az utcán ezzel sem javíthatsz.' },
  emelo:    { name: 'Emelőhátfalas teherautó', buy: 38000, rent: 140, monthly: 250, note: 'Nagy alkatrészeket hozhatsz vele, a bontott alkatrészeidet magad szállítod a vevőknek (átlag 7 nap alatt kelnek el 12 helyett), és a bontónak is jobb áron adod le a maradékot.' },
};
// How many cars a vehicle can carry between the player's places.
export const CARRY = { plato: 3, mento: 1, utanfuto: 1 };
export const canCarryBulky = () => hasVehicle('furgon') || hasVehicle('emelo');
export const hasVehicle = type => (S.fleet || []).some(f => f.type === type && (f.own === 'saját' || f.until > S.t));
export function fleetPrice(v, type, what) { const F = FLEET[type]; return what === 'buy' ? Math.round(F.buy * (v.id === 'haszon-x' ? 0.95 : 1) / 50) * 50 : Math.round(F.rent * (v.id === 'haszon-xx' ? 0.9 : 1)); }
export function rentVehicle(type, days) {
  const v = atVenue('haszon'); if (!v) return { err: 'Ehhez a haszonjármű-telepen kell lenned.' };
  if (!isOpen(v, S.t)) return { err: `Zárva van. Nyitvatartás: ${hoursText(v)}.` };
  if (!FLEET[type] || !(days > 0)) return { err: 'Válassz járművet és időtartamot.' };
  S.fleet ||= [];
  const cur = S.fleet.find(f => f.type === type);
  if (cur && cur.own === 'saját') return { err: 'Ilyen járműved már van.' };
  const cost = fleetPrice(v, type, 'rent') * days;
  if (S.money < cost) return { err: `Nincs elég pénzed (${eur(cost)}).` };
  pay(cost, `Bérlés (${v.name}): ${FLEET[type].name}, ${days} nap`);
  if (cur && cur.until > S.t) cur.until += days * DAY; else { S.fleet = S.fleet.filter(f => f !== cur); S.fleet.push({ type, own: 'bérelt', until: S.t + days * DAY }); }
  log(`Kibérelted: ${FLEET[type].name}, ${fmtDate(S.fleet.find(f => f.type === type).until)}-ig.`, 'good');
  emit('props'); return { ok: true };
}
export function buyVehicle(type) {
  const v = atVenue('haszon'); if (!v) return { err: 'Ehhez a haszonjármű-telepen kell lenned.' };
  if (!isOpen(v, S.t)) return { err: `Zárva van. Nyitvatartás: ${hoursText(v)}.` };
  S.fleet ||= [];
  if (S.fleet.some(f => f.type === type && f.own === 'saját')) return { err: 'Ilyen járműved már van.' };
  const cost = fleetPrice(v, type, 'buy'); if (S.money < cost) return { err: `Nincs elég pénzed (${eur(cost)}).` };
  pay(cost, `Vásárlás (${v.name}): ${FLEET[type].name}`);
  S.fleet = S.fleet.filter(f => f.type !== type); S.fleet.push({ type, own: 'saját', since: S.t, paid: cost });
  log(`Megvetted: ${FLEET[type].name}. Havi fenntartás (biztosítás, adó, szerviz): ${eur(FLEET[type].monthly)}.`, 'good');
  emit('props'); return { ok: true };
}
export function sellVehicle(type) {
  const v = atVenue('haszon'); if (!v) return { err: 'Eladni a haszonjármű-telepen tudod.' };
  const f = (S.fleet || []).find(x => x.type === type && x.own === 'saját'); if (!f) return { err: 'Ilyen saját járműved nincs.' };
  const back = Math.round(f.paid * Math.max(0.4, 0.75 - (S.t - f.since) / (365 * DAY) * 0.12) / 50) * 50;
  earn(back, `Eladva (${v.name}): ${FLEET[type].name}`); S.fleet = S.fleet.filter(x => x !== f);
  log(`Eladtad: ${FLEET[type].name}, ${eur(back)}.`); emit('props'); return { ok: true, back };
}
function startOwnWork(c) {
  const why = canWorkOn(c); if (why) return why;
  if (busy()) return 'Most nem érsz rá.';
  if (!canDiyAt(c.place.id)) return NO_STREET;
  if (!(S.player.at.kind === 'prop' && S.player.at.id === c.place.id)) return 'Ott kell lenned, ahol az autó áll.';
  return null;
}
export function diyRepair(carId, idx) {
  const c = car(carId), why = startOwnWork(c); if (why) return { err: why };
  const q = diyQuote(c, idx); if (!q) return { err: 'Ezt a munkát nem tudod magad elvégezni.' };
  if (q.locked) return { err: `Ehhez még kevés a tapasztalatod: ${DIY_LEVELS[q.need].name.toLowerCase()} szint kell.` };
  const f = c.faults[idx];
  if (!q.have) return { err: q.coming ? `Az alkatrész még úton van: ${fmtDate(q.coming)}.` : 'Előbb szerezd be az alkatrészt: rendeld meg házhoz, vagy vedd meg egy alkatrészboltban vagy bontóban.' };
  const paid = f.parts.paid || 0; f.parts = null;
  // the outcome is decided now but the player learns it when the work is done
  S.player.task = { type: 'diy', end: S.t + q.hours * HOUR, label: `Szerelés: ${carName(c)}`, carId, idx, hours: q.hours, need: q.need, ok: rnd() >= q.botch, parts: paid };
  log(`Nekiálltál: ${faultName(f)} (${q.hours} óra).`);
  emit('cars');
  return { ok: true };
}
function gainXp(h) {
  const before = diyLevel(); S.player.xp = Math.round((diyXp() + h) * 10) / 10;
  const after = diyLevel();
  if (after > before) log(`Egyre jobban megy a szerelés: ${DIY_LEVELS[after].name.toLowerCase()} szintre léptél. Gyorsabban dolgozol, ritkábban rontasz el valamit${after >= 1 ? ', és nehezebb munkákba is belefoghatsz' : ''}.`, 'good');
}
function finishDiy(t) {
  const c = car(t.carId), f = c && c.faults[t.idx];
  gainXp(t.hours * (1 + 0.3 * t.need) * (t.ok ? 1 : 0.7));
  if (!f || f.fixed) return;
  const F = FAULT[f.id];
  if (t.ok) {
    f.fixed = true; c.comps[F.comp] = Math.min(100, c.comps[F.comp] + F.hit);
    c.history.push({ t: S.t, text: `Saját kezűleg javítva: ${faultName(f)}` });
    log(`Kész vagy: ${faultName(f)} megjavítva (${carName(c)}).`, 'good', { open: { car: c.id } });
  } else {
    f.diyCredit = Math.round(t.parts * 0.5 / 10) * 10;
    log(`Nem sikerült: ${faultName(f)} (${carName(c)}). A hiba megmaradt, az alkatrészek fele még használható. Próbáld újra, vagy vidd szervizbe.`, 'bad', { open: { car: c.id } });
  }
  emit('cars');
}

// Dismantling. What the parts of a car fetch one by one: healthy components sell, wrecked ones are scrap. Old cars'
// parts are in more demand, relative to what the car is worth.
const PART_SHARE = { motor: 0.2, valto: 0.09, futomu: 0.07, fek: 0.03, karossz: 0.17, belter: 0.09, elektr: 0.1, gumi: 0.04 };
const PART_NAME = { motor: 'motor és tartozékai', valto: 'váltó', futomu: 'futómű-alkatrészek', fek: 'fékalkatrészek', karossz: 'karosszériaelemek és lámpák', belter: 'ülések és kárpitok', elektr: 'vezérlőegységek, műszerfal, klíma', gumi: 'kerekek gumival' };
export function partsOf(c) {
  const y = nowYear(), clean = baseValue(modelOf(c), c.year, y), demand = Math.min(1.35, 0.75 + (y - c.year) * 0.03);
  return Object.entries(PART_SHARE).map(([k, sh]) => ({ comp: k, name: PART_NAME[k], value: Math.round(clean * sh * demand * 0.58 * Math.pow(c.comps[k] / 100, 1.3) / 10) * 10 })).filter(p => p.value >= 20);
}
export const scrapValue = c => Math.round((90 + 40 * MAKES[modelOf(c).make].cls) / 10) * 10;
export const yardPrice = c => Math.round((partsOf(c).reduce((s, p) => s + p.value, 0) * 0.5 + scrapValue(c)) / 10) * 10;
export const dismantleHours = c => workHours(10 + 3 * MAKES[modelOf(c).make].cls, c.place.id);
export const PART_SALE_DAYS = 12; // on average, one part's ad finds a buyer in this many days
export const partSaleDays = () => hasVehicle('emelo') ? 7 : PART_SALE_DAYS; // faster if the player delivers them
export const partsYardPrice = () => { const ps = S.parts || []; if (!ps.length) return 0; const best = Math.max(...YARDS().map(y => y.pay)) * (hasVehicle('emelo') ? 1.15 : 1); return Math.round(ps.reduce((s, p) => s + p.value, 0) * best / 10) * 10; };

// A scrapyard buys it whole, wherever it stands, and tows it away.
export const YARDS = () => Object.values(VENUES).filter(v => v.type === 'bonto');
// What a scrapyard pays: its share of the parts' value plus the scrap, less towing from far away.
export function yardOffer(c, v) {
  const from = c.place.kind === 'prop' ? PROPERTIES[c.place.id] : v, tow = Math.round(Math.max(0, kmBetween(from, v) - 25) * 1.8 / 10) * 10;
  return Math.max(0, Math.round((partsOf(c).reduce((s, p) => s + p.value, 0) * v.pay + scrapValue(c)) / 10) * 10 - tow);
}
export const bestYard = c => YARDS().map(v => ({ v, price: yardOffer(c, v) })).sort((a, b) => b.price - a.price)[0];
export function sellToYard(carId, yardId) {
  const c = car(carId); if (!c || c.place.kind !== 'prop') return { err: 'Az autónak az egyik helyeden kell állnia.' };
  if (c.id === S.player.carId) return { err: 'Ezzel az autóval jársz. Előbb válassz másikat.' };
  const v = VENUES[yardId] || bestYard(c).v;
  sellCar(c, yardOffer(c, v), `Eladva bontónak (${v.name})`);
  return { ok: true };
}
// The player takes it apart; the parts go on sale one by one, the shell to the scrap merchant.
export function dismantle(carId) {
  const c = car(carId), why = startOwnWork(c); if (why) return { err: why };
  if (c.id === S.player.carId) return { err: 'Ezzel az autóval jársz. Előbb válassz másikat.' };
  const h = dismantleHours(c), parts = partsOf(c).map(p => ({ id: newId('p'), name: `${carName(c)} (${c.year}): ${p.name}`, value: p.value })), scrap = scrapValue(c);
  S.cars = S.cars.filter(x => x.id !== c.id); S.sales = S.sales.filter(s => s.carId !== c.id);
  S.stats.profit -= (c.paid || 0) + (c.spent || 0);
  S.player.task = { type: 'bont', end: S.t + h * HOUR, label: `Bontás: ${carName(c)}`, hours: h, parts, scrap, name: carName(c) };
  log(`Nekiálltál szétszedni: ${carName(c)} (${h} óra).`);
  emit('cars');
  return { ok: true };
}
function finishDismantle(t) {
  gainXp(t.hours * 0.5);
  S.parts ||= []; for (const p of t.parts) S.parts.push({ ...p, since: S.t });
  earn(t.scrap, `Vasátvevő: ${t.name} kasznija`); S.stats.profit += t.scrap;
  log(`Szétszedted: ${t.name}. ${t.parts.length} alkatrészcsomag került meghirdetésre (összesen kb. ${eur(t.parts.reduce((s, p) => s + p.value, 0))}), a kaszniért ${eur(t.scrap)} járt.`, 'good');
  emit('cars');
}
function sellParts() {
  for (const p of [...(S.parts || [])]) {
    if (rnd() > 1 / partSaleDays()) continue;
    const price = Math.round(p.value * (0.85 + rnd() * 0.25) / 5) * 5;
    earn(price, `Alkatrész eladva: ${p.name}`); S.stats.profit += price;
    S.parts = S.parts.filter(x => x !== p);
    log(`Elkelt egy alkatrész: ${p.name}, ${eur(price)}.`, 'good');
  }
}
export function sellPartsToYard() {
  const ps = S.parts || []; if (!ps.length) return { err: 'Nincs eladó alkatrészed.' };
  const v = partsYardPrice();
  earn(v, `Megmaradt alkatrészek bontónak (${ps.length} tétel)`); S.stats.profit += v; S.parts = [];
  log(`A megmaradt alkatrészeket elvitte a bontó: ${eur(v)}.`);
  return { ok: true };
}

export function setPersonal(carId) {
  const c = car(carId); if (!c || c.place.kind !== 'prop') return { err: 'Az autónak a telephelyen kell állnia.' };
  if (saleOf(carId)) return { err: 'Hirdetett autót nem használhatsz.' };
  if (!drivable(c, true)) return { err: 'Ez az autó nem menetképes.' };
  const old = personalCar(); if (old) old.personal = false;
  c.personal = true; S.player.carId = c.id;
  log(`Mostantól ezzel jársz: ${carName(c)}.`);
  return { ok: true };
}

// ---------- Selling ----------
export function listForSale(carId, ask) {
  const c = car(carId); if (!c || c.place.kind !== 'prop') return { err: 'Az autónak a telephelyen kell állnia.' };
  if (saleOf(carId)) return { err: 'Már meg van hirdetve.' };
  if (c.id === S.player.carId) return { err: 'Ezzel az autóval jársz. Előbb válassz másikat, vagy használd a tömegközlekedést.', personal: true };
  if (c.reg === false) return { err: `Előbb írasd át a cég nevére (online, az autó lapján; határidő: ${fmtDate(c.regDue)}). Átírás nélkül nem hirdetheted meg.` };
  const atDealer = prop(c.place.id) && prop(c.place.id).dealer === 'open';
  if (!atDealer) pay(AD_FEE, `Hirdetés: ${carName(c)}`);
  S.sales.push({ carId, ask: Math.round(ask), listed: S.t, until: S.t + 21 * DAY, offers: [] });
  log(`Meghirdetted: ${carName(c)}, ${eur(ask)}.`);
  emit('cars');
  return { ok: true };
}
export function unlist(carId) { S.sales = S.sales.filter(s => s.carId !== carId); emit('cars'); return { ok: true }; }
export function setAsk(carId, ask) { const s = saleOf(carId); if (s) s.ask = Math.round(ask); return { ok: true }; }

function makeOffers() {
  const h = hourOf(S.t); if (h < 8 || h > 21) return;
  for (const s of S.sales) {
    const c = car(s.carId); if (!c) continue;
    s.offers = s.offers.filter(o => o.expires > S.t);
    if (s.offers.length >= 3) continue;
    const v = marketValue(c), ratio = s.ask / v;
    const mod = { freq: 1, price: 1 };
    const pr = c.place.kind === 'prop' && prop(c.place.id);
    if (pr && pr.dealer === 'open') { mod.freq *= 1.5; mod.price *= 1.04; }
    hooks.offerMod.forEach(f => f(s, c, mod));
    const p = 0.045 * mod.freq * Math.exp(-(ratio - 0.95) * 5.5) * (1 + (overall(c.comps) - 60) / 120);
    if (rnd() > Math.min(0.5, p)) continue;
    const buyer = `${pick(rnd, LAST_NAMES)} ${pick(rnd, FIRST_NAMES)}`;
    let max = v * (0.9 + rnd() * 0.18) * mod.price;
    let note = '';
    // Some buyers bring a mechanic.
    if (rnd() < 0.3) {
      const hid = hiddenFaults(c);
      if (hid.length) { const f = pick(rnd, hid); f.known = true; max -= f.cost; note = `A vevő szerelője talált egy hibát: ${faultName(f)}.`; }
    }
    if (c.realKm && rnd() < 0.25) { const f = c.faults.find(x => x.id === 'kmora'); if (f && !f.known) { f.known = true; max *= 0.8; note = 'A vevő lekérdezte az autó előéletét: a kilométeróra vissza volt tekerve!'; } }
    const amount = s.ask <= max ? (rnd() < 0.45 ? s.ask : Math.round(s.ask * (0.94 + rnd() * 0.05) / 50) * 50) : Math.round(max * (0.88 + rnd() * 0.08) / 50) * 50;
    if (amount < 200) continue;
    const o = { id: newId('o'), buyer, amount, max: Math.round(max), expires: S.t + (18 + Math.floor(rnd() * 30)) * HOUR, note };
    if (hooks.offerMade.some(f => f(s, c, o))) continue;
    s.offers.push(o);
    log(`Ajánlat érkezett: ${buyer} ${eur(amount)} összeget adna a(z) ${carName(c)} autóért.${note ? ' ' + note : ''}`, 'offer', { open: { car: c.id } });
  }
}

export function acceptOffer(carId, offerId, amountOverride) {
  const s = saleOf(carId), c = car(carId); if (!s || !c) return { err: 'Nem található.' };
  const o = s.offers.find(x => x.id === offerId); if (!o) return { err: 'Az ajánlat már nem él.' };
  const price = amountOverride || o.amount;
  sellCar(c, price, `Eladva ${o.buyer} részére`);
  return { ok: true, price };
}
export function counterOffer(carId, offerId, amount) {
  const s = saleOf(carId); if (!s) return { err: 'Nem található.' };
  const o = s.offers.find(x => x.id === offerId); if (!o) return { err: 'Az ajánlat már nem él.' };
  if (o.countered) return { err: 'Erre az ajánlatra már válaszoltál.' };
  o.countered = true;
  if (amount <= o.max) { const r = acceptOffer(carId, offerId, Math.round(amount)); return { ...r, msg: `${o.buyer} elfogadta: ${eur(amount)}.` }; }
  if (rnd() < 0.5) { s.offers = s.offers.filter(x => x !== o); return { ok: true, msg: `${o.buyer} nem fogadta el, és visszalépett.` }; }
  o.amount = Math.min(Math.round((o.amount + Math.min(amount, o.max)) / 2 / 50) * 50, o.max);
  return { ok: true, msg: `${o.buyer} nem megy fel ennyire, de ${eur(o.amount)} összeget még kifizetne.` };
}
export function rejectOffer(carId, offerId) { const s = saleOf(carId); if (s) s.offers = s.offers.filter(o => o.id !== offerId); return { ok: true }; }

export const traderPrice = c => Math.round(value(c, nowYear(), { includeHidden: true }) * 0.68 / 10) * 10;
export function sellToTrader(carId) {
  const c = car(carId); if (!c || c.place.kind !== 'prop') return { err: 'Az autónak a telephelyen kell állnia.' };
  if (c.id === S.player.carId) return { err: 'Ezzel az autóval jársz. Előbb válassz másikat.' };
  sellCar(c, traderPrice(c), 'Eladva felvásárlónak');
  return { ok: true };
}

export function sellCar(c, price, how) {
  earn(price, `${how}: ${carName(c)} (${c.year})`);
  hooks.sold.forEach(f => f(c, price));
  const profit = price - (c.paid || 0) - (c.spent || 0);
  S.stats.sold++; S.stats.profit += profit;
  S.sales = S.sales.filter(s => s.carId !== c.id);
  S.cars = S.cars.filter(x => x.id !== c.id);
  if (S.player.carId === c.id) S.player.carId = null;
  log(`${how}: ${carName(c)}, ${eur(price)}.`, 'good');
  emit('cars');
}

// A car the police take away (it was stolen): the money spent on it is lost.
export function confiscate(c, why) {
  const lost = (c.paid || 0) + (c.spent || 0);
  S.stats.profit -= lost;
  S.sales = S.sales.filter(s => s.carId !== c.id);
  S.cars = S.cars.filter(x => x.id !== c.id);
  if (S.player.carId === c.id) S.player.carId = null;
  log(`${why} A rendőrség lefoglalta: ${carName(c)} (${c.year}). Az eljárást ők folytatják, neked nincs vele több dolgod, de az autóra költött ${eur(lost)} elveszett.`, 'bad');
  emit('cars');
  return lost;
}

// ---------- Moving cars between the player's places ----------
// With an own vehicle (the player drives, only fuel) or by ordering a tow truck for each car.
export function transferOptions(fromId) {
  const own = [];
  const pc = personalCar(), pcHere = pc && pc.place.kind === 'prop' && pc.place.id === fromId && drivable(pc, true);
  if (hasVehicle('plato')) own.push({ type: 'plato', cap: 3, slow: 1.25, perKm: 0.5, name: FLEET.plato.name });
  if (hasVehicle('mento')) own.push({ type: 'mento', cap: 1, slow: 1.15, perKm: 0.35, name: FLEET.mento.name });
  if (hasVehicle('utanfuto') && pcHere) own.push({ type: 'utanfuto', cap: 1, slow: 1.2, perKm: 0.28, name: `${FLEET.utanfuto.name} (a saját autóddal húzva)` });
  return own;
}
export function transferCars(fromId, toId, ids, how) {
  if (busy()) return { err: 'Most nem érsz rá.' };
  if (fromId === toId || !prop(toId)) return { err: 'Válassz másik helyet, ahová vinnéd.' };
  const cars = ids.map(car).filter(c => c && c.place.kind === 'prop' && c.place.id === fromId);
  if (!cars.length) return { err: 'Válassz ki legalább egy autót.' };
  if (cars.some(c => saleOf(c.id))) return { err: 'Hirdetett autót nem vihetsz el: előbb vond vissza a hirdetést.' };
  if (cars.some(c => c.booking)) return { err: 'Az egyik autóra szervizidőpont van: előbb mondd le.' };
  if (freeSlots(toId) < cars.length) return { err: `Ott nincs elég szabad hely (${Math.max(0, freeSlots(toId))}).` };
  const r = route(PROPERTIES[fromId], PROPERTIES[toId]);
  if (how === 'tow') {
    const cost = cars.length * towCost(r.km);
    if (S.money < cost) return { err: `Nincs elég pénzed (${eur(cost)}).` };
    for (const c of cars) {
      pay(towCost(r.km), `Trélerszállítás: ${carName(c)}`); c.spent = (c.spent || 0) + towCost(r.km);
      c.place = { kind: 'transit', to: toId, until: S.t + (2 + Math.floor(rnd() * 4)) * HOUR, from: { x: PROPERTIES[fromId].x, z: PROPERTIES[fromId].z } };
    }
    log(`Trélert rendeltél ${cars.length} autóhoz (${eur(cost)}). Pár órán belül odaérnek ide: ${PROPERTIES[toId].name}.`);
    emit('cars'); return { ok: true };
  }
  if (!(S.player.at.kind === 'prop' && S.player.at.id === fromId)) return { err: 'A saját járművel ott kell lenned, ahol az autók állnak.' };
  const o = transferOptions(fromId).find(x => x.type === how); if (!o) return { err: 'Ehhez nincs megfelelő járműved.' };
  if (cars.length > o.cap) return { err: `Ezzel egyszerre ${o.cap} autót vihetsz.` };
  const pc = personalCar();
  if (how === 'utanfuto' && cars.includes(pc)) return { err: 'A saját autódat nem teheted a saját utánfutódra.' };
  const min = Math.round(tripMinutes(r.km, 'car') * o.slow), cost = Math.round(r.km * o.perKm);
  if (cost) pay(cost, `Üzemanyag (${o.name.toLowerCase()}, ${r.km.toFixed(1)} km)`);
  const driving = how === 'utanfuto' ? pc : null;
  if (driving) { driving.place = { kind: 'player' }; driving.km += Math.round(r.km); }
  for (const c of cars) c.place = { kind: 'player' };
  S.player.task = { type: 'trip', mode: 'car', pts: r.pts, start: S.t, end: S.t + min * MIN, dest: { kind: 'prop', id: toId }, drivingId: driving ? driving.id : null, carriedIds: cars.map(c => c.id), bridge: r.bridge };
  S.player.at = { kind: 'travel', x: PROPERTIES[fromId].x, z: PROPERTIES[fromId].z };
  log(`Átviszed ide (${PROPERTIES[toId].name}): ${cars.map(carName).join(', ')}. Kb. ${min} perc.`);
  emit('trip'); emit('cars');
  return { ok: true };
}

// ---------- Properties ----------
// Working bays: salons have them built in, yards get them when a workshop is built there.
export const baysOf = id => { const p = prop(id); return (p && p.bays) || PROPERTIES[id].bays || 0; };
// Showrooms are in use; one is on the market only for a while. mode: 'kiadó' | 'eladó' | 'mindkettő'.
export const SALONS = Object.keys(PROPERTIES).filter(id => PROPERTIES[id].market);
export const marketOf = id => { const m = S.market && S.market[id]; return m && m.until > S.t ? m : null; };
export const forRent = id => { const d = PROPERTIES[id]; if (d.legacy || !d.buy && !d.rent) return false; if (!d.market) return true; const m = marketOf(id); return !!m && m.mode !== 'eladó'; };
export const forSale = id => { const d = PROPERTIES[id]; if (d.legacy || !d.buy) return false; if (!d.market || (prop(id) && prop(id).own === 'bérelt')) return true; const m = marketOf(id); return !!m && m.mode !== 'kiadó'; };
export const onMarket = id => !prop(id) && (forRent(id) || forSale(id));
const newProp = (id, own, extra) => { const d = PROPERTIES[id]; return { id, own, since: S.t, office: d.office || 0, officeType: d.officeType || (d.office ? 'épület' : null), dealer: null, equip: {}, ...extra }; };
const taken = id => { if (S.market) delete S.market[id]; };
// Showrooms on the market go to the first serious party: the player holds one with a deposit (foglaló), then signs
// within the deadline (the deposit counts toward the deal) or loses it.
export const PROP_HOLD_DAYS = { buy: 30, rent: 14 };
export const propDeposit = (id, how) => how === 'buy' ? Math.round(PROPERTIES[id].buy * 0.1 / 100) * 100 : PROPERTIES[id].rent;
export const needsHold = id => !!PROPERTIES[id].market && !prop(id);
export function reserveProp(id, how) {
  const m = marketOf(id); if (!m || prop(id)) return { err: 'Ez most nincs a piacon.' };
  if (m.res) return { err: 'Már lefoglaltad.' };
  if (how === 'buy' ? !forSale(id) : !forRent(id)) return { err: how === 'buy' ? 'Ez nem eladó.' : 'Ez nem kiadó.' };
  const amt = propDeposit(id, how); if (S.money < amt) return { err: `A foglaló ${eur(amt)}. Nincs rá elég pénzed.` };
  pay(amt, `Foglaló (${how === 'buy' ? 'vétel' : 'bérlés'}): ${PROPERTIES[id].name}`);
  m.res = { how, amt, until: S.t + PROP_HOLD_DAYS[how] * DAY };
  log(`Lefoglaltad: ${PROPERTIES[id].name}, ${eur(amt)} foglalóval. ${fmtDate(m.res.until)}-ig kell aláírnod a ${how === 'buy' ? 'vételi' : 'bérleti'} szerződést, különben a foglaló elvész.`, 'good', { open: { prop: id } });
  emit('props'); return { ok: true };
}
const heldCredit = (id, how) => { const m = marketOf(id); return m && m.res && m.res.how === how ? m.res.amt : 0; };
export function rentProp(id) {
  if (prop(id)) return { err: 'Ez már a tiéd.' };
  if (!forRent(id)) return { err: 'Ez most nem kiadó.' };
  if (needsHold(id) && !heldCredit(id, 'rent')) return { err: 'Előbb foglalót kell tenned a bérlésre.' };
  const p = PROPERTIES[id], dep = p.rent * 2, cr = heldCredit(id, 'rent');
  if (S.money < dep + p.rent - cr) return { err: `Kaució és első havi díj: ${eur(dep + p.rent - cr)}. Nincs rá elég pénzed.` };
  pay(dep - cr, `Kaució: ${p.name}${cr ? ` (a ${eur(cr)} foglaló beszámítva)` : ''}`); pay(p.rent, `Első havi bérleti díj: ${p.name}`);
  S.props.push(newProp(id, 'bérelt', { deposit: dep })); taken(id);
  log(`Kibérelted: ${p.name} (${p.locShort}).`, 'good');
  emit('props'); return { ok: true };
}
export function buyProp(id) {
  const p = PROPERTIES[id]; if (!forSale(id)) return { err: 'Ez most nem eladó.' };
  if (needsHold(id) && !heldCredit(id, 'buy')) return { err: 'Előbb foglalót kell tenned a vételre.' };
  const cr = heldCredit(id, 'buy'), total = Math.round(p.buy * 1.04) - cr;
  if (S.money < total) return { err: `A vételár illetékkel és ügyvédi díjjal${cr ? ', a foglalón felül' : ''} ${eur(total)}. Nincs rá elég pénzed.` };
  pay(total, `Ingatlanvásárlás: ${p.name} (illetékkel${cr ? `, a ${eur(cr)} foglaló beszámítva` : ''})`);
  const ex = prop(id);
  if (ex) { if (ex.deposit) earn(ex.deposit, `Kaució visszajár: ${p.name}`); ex.own = 'saját'; ex.deposit = 0; }
  else S.props.push(newProp(id, 'saját'));
  taken(id);
  log(`Megvásároltad: ${p.name}. Nincs több bérleti díj!`, 'good');
  emit('props'); return { ok: true };
}
export function endLease(id) {
  const pr = prop(id); if (!pr || pr.own !== 'bérelt') return { err: 'Nem bérlemény.' };
  if (carsAt(id).length) return { err: 'Előbb vidd el innen az autókat.' };
  if (S.player.at.kind === 'prop' && S.player.at.id === id && S.props.length === 1) return { err: 'Ez az egyetlen helyed.' };
  if (S.props.length === 1) return { err: 'Ez az egyetlen helyed.' };
  if (pr.deposit) earn(pr.deposit, `Kaució visszajár: ${PROPERTIES[id].name}`);
  S.props = S.props.filter(x => x.id !== id);
  log(`Felmondtad a bérletet: ${PROPERTIES[id].name}.`);
  emit('props'); return { ok: true };
}

// ---------- Time ----------
function revealRandom(c, where) {
  const hid = hiddenFaults(c); if (!hid.length) return;
  const f = pick(rnd, hid); f.known = true;
  const msgs = { motor: 'furcsa hangot ad a motor', valto: 'rángat a váltó', futomu: 'kopog a futómű', fek: 'húz a fék', karossz: 'rozsdát vettél észre', belter: 'dohos szagot érzel', elektr: 'kigyulladt egy hibajelző', gumi: 'kopottak a gumik' };
  const comp = FAULT[f.id].comp;
  log(`${where} kiderült: ${msgs[comp]}. ${carName(c)}: ${faultName(f)} (javítás kb. ${eur(f.cost)}).`, 'bad', { open: { car: c.id } });
}

function hourly() {
  const h = hourOf(S.t);
  // New listings during the day.
  if (h >= 7 && h <= 22) { if (rnd() < 0.92) spawnListing(); if (rnd() < 0.15) spawnListing(); }
  // A deposit that ran out is lost; the car goes back on the market.
  for (const l of S.listings) if (l.dep && l.depUntil <= S.t) { log(`Lejárt a foglalás, a ${eur(l.dep)} foglaló elveszett: ${carName(l.car)}.`, 'bad'); l.dep = 0; l.depUntil = 0; }
  // Old listings disappear; someone else may buy a car. Dealers keep their cars longer; wanted cars go fast.
  const at = S.player.at;
  S.listings = S.listings.filter(l => {
    if (l.reservedUntil > S.t || l.depUntil > S.t || (at.kind === 'listing' && (at.id === l.id || (at.dealer && at.dealer === l.seller.dealerId)))) return true;
    if (l.expires < S.t) return false;
    return rnd() > (l.urgent ? 0.012 : l.seller.dealerId ? 0.0028 : 0.004) * (l.ask < value(l.car, nowYear()) ? 2.5 : 1) * (l.hot ? 3 : 1);
  });
  makeOffers();
  hooks.hourly.forEach(f => f(h));
  for (const s of S.sales) if (s.until < S.t) { log(`Lejárt a hirdetés: ${carName(car(s.carId))}.`); }
  S.sales = S.sales.filter(s => s.until >= S.t);
}

// An ageing car kept for long: rust spreads, and now and then a new wear fault develops (hidden until it shows).
function ageOwned(c) {
  const y = nowYear(), age = y - c.year, cls = MAKES[modelOf(c).make].cls;
  if (ageRust(c, y, rnd, cls)) log(`Rozsdásodni kezdett: ${carName(c)}. A kerékíveken és a küszöbökön már ${Math.round(c.rust)}% (javítás kb. ${eur(c.faults.find(f => f.id === 'rozsda').cost)}).`, 'bad', { open: { car: c.id } });
  if (age >= 8 && rnd() < 0.0009 * age) {
    const pool = Object.values(FAULT).filter(f => !f.special && !f.odo && f.id !== 'rozsda' && age >= f.age && !c.faults.some(x => x.id === f.id && !x.fixed) && (f.id !== 'automata' || c.gearbox === 'automata') && (f.id !== 'hibridakku' || /hibrid/.test(c.fuel)));
    if (pool.length) addFault(c, pick(rnd, pool).id, cls, rnd, false);
  }
}
function daily() {
  for (const c of S.cars) {
    if (c.place.kind !== 'prop' && c.place.kind !== 'shop') continue;
    ageOwned(c);
    if (c.place.kind !== 'prop') continue;
    if (rnd() < 0.05 * hiddenFaults(c).length) revealRandom(c, 'Ma');
    // Standing cars still age a little.
    if (rnd() < 0.15) c.comps.gumi = Math.max(5, c.comps.gumi - 1);
  }
  sellParts();
  for (const f of [...(S.fleet || [])]) if (f.own === 'bérelt' && f.until <= S.t) { S.fleet = S.fleet.filter(x => x !== f); log(`Lejárt a bérlés, visszavitték: ${FLEET[f.type].name}.`); }
  // how booked up each outside shop is today
  S.vwait = {};
  for (const v of Object.values(VENUES)) {
    if (v.type === 'szerviz') { const tr = TIERS[v.tier]; if (rnd() < tr.busy[0]) S.vwait[v.id] = tr.busy[1]; }
    else if (v.type === 'gumis' && rnd() < 0.3) S.vwait[v.id] = 1;
  }
  hooks.daily.forEach(f => f());
  save();
}

function monthly() {
  const lines = [];
  const charge = (amount, desc) => { if (amount > 0) { pay(amount, desc); lines.push({ desc, amount }); } };
  for (const p of S.props) { const d = PROPERTIES[p.id]; if (p.own === 'bérelt' && d.rent) charge(d.rent, `Bérleti díj: ${d.name}`); }
  charge(LIVING_COST, 'Megélhetési költségek');
  charge(S.cars.length * CAR_FEE, `Biztosítás és adó (${S.cars.length} autó)`);
  for (const f of S.fleet || []) if (f.own === 'saját') charge(FLEET[f.type].monthly, `Fenntartás (biztosítás, adó, szerviz): ${FLEET[f.type].name}`);
  hooks.monthly.forEach(f => f(charge));
  const total = lines.reduce((a, l) => a + l.amount, 0);
  log(`Havi költségek levonva: ${eur(total)}.`, 'warn');
  hooks.monthlyDone.forEach(f => f(lines, total));
  if (S.money < 0) {
    S.arrears++;
    if (S.arrears >= 2) { S.over = true; log('Csőd: két egymást követő hónapban sem tudtad kifizetni a számláidat.', 'bad'); emit('over'); }
    else log('Mínuszban vagy! Ha a következő hónap elejére sem rendezed, csődbe mész. Adj el gyorsan egy autót!', 'bad');
  } else S.arrears = 0;
}

export function advance(minutes) {
  if (!S || S.over) return;
  let left = minutes;
  while (left > 0) {
    const t0 = S.t;
    const nextHour = Math.floor(t0 / HOUR + 1) * HOUR;
    const step = Math.min(left * MIN, nextHour - t0);
    S.t = t0 + step; left -= step / MIN; setClock(S.t);
    // finish tasks
    const task = S.player.task;
    if (task && task.end <= S.t) {
      if (task.type === 'trip') arrive(task);
      else { S.player.task = null; if (task.type === 'diy') finishDiy(task); if (task.type === 'bont') finishDismantle(task); emit('arrive', null); }
    }
    for (const c of S.cars) {
      if (c.place.kind === 'transit' && c.place.until <= S.t) { c.place = { kind: 'prop', id: c.place.to }; log(`A tréler leszállította: ${carName(c)}.`, 'good', { open: { car: c.id } }); emit('cars'); if (hiddenFaults(c).length && rnd() < 0.2) revealRandom(c, 'Lerakodáskor'); }
      if (c.place.kind === 'shop' && c.place.until <= S.t) { finishShop(c); emit('cars'); }
      if (c.booking && c.booking.at <= S.t) startShop(c);
    }
    if (S.t === nextHour) {
      const d0 = new Date(t0), d1 = new Date(S.t);
      hourly();
      if (d1.getDate() !== d0.getDate()) {
        daily();
        if (d1.getMonth() !== d0.getMonth()) monthly();
      }
      if (S.over) return;
    }
  }
}

export function sleepUntilMorning() {
  if (busy()) return { err: 'Most nem pihenhetsz.' };
  const d = new Date(S.t), h = d.getHours();
  if (h >= 7 && h < 19) return { err: 'Még nincs este.' };
  const target = new Date(S.t); if (h >= 7) target.setDate(target.getDate() + 1); target.setHours(7, 0, 0, 0);
  advance((target - S.t) / MIN);
  log('Kipihented magad. Jó reggelt!');
  return { ok: true };
}

export function fmtDate(t) {
  const d = new Date(t);
  return `${d.toLocaleDateString('hu-HU', { month: 'short', day: 'numeric' })} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
export { eur };
