// Added in v1.0: technical inspection stations, detailing studios, car auctions and online registration of bought cars.
import * as G from './game.js';
import { PROPERTIES, hooks, eur, fmtDate } from './game.js';
import { value, carName, faultName, generateCar, overall, rustOf, RUST_MOT } from './cars.js';
import { FAULT, MAKES, MODEL } from '../data/catalog.js';
import { VENUES, isOpen, nextOpen, hoursText, addOpenHours, AUCTION_DAY, AUCTION_HOUR } from '../data/venues.js';
import { route } from './world.js';
import { leastLoaded, errRate, staffSlip } from './biz.js';

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR, YEAR = 365 * DAY;
const S = () => G.S, R = () => G.R();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const cls = c => MAKES[MODEL[c.model].make].cls;

// ---------- Technical inspection (műszaki vizsga) ----------
// A day as '2028. szept. 5' (callers add the ending: '.', '-ig').
const MON = ['jan.', 'febr.', 'márc.', 'ápr.', 'máj.', 'jún.', 'júl.', 'aug.', 'szept.', 'okt.', 'nov.', 'dec.'];
export const dayText = t => { const d = new Date(t); return `${d.getFullYear()}. ${MON[d.getMonth()]} ${d.getDate()}`; };
// Faults a car fails the inspection on: brakes, suspension, tyres, rust, airbags, chassis, emissions, heavy damage.
export const MOT_FAIL = ['fektarcsa', 'fekcso', 'lengcsill', 'lengo', 'futoser', 'gumik', 'legzsak', 'alvaz', 'dpf', 'eleje2', 'eleje3', 'hatul2', 'hatul3', 'oldal2', 'oldal3', 'motorhiba', 'valtohiba'];
export const MOT_FEE = 120, MOT_YEARS = 2;
// 'lejárt', 'hamarosan lejár' (within 60 days), 'érvényes' or null (unknown, old saves)
export const motState = c => c.mot == null ? null : c.mot < S().t ? 'lejárt' : c.mot - S().t < 60 * DAY ? 'hamarosan lejár' : 'érvényes';
// A made-up but plausible expiry for a car that has just appeared in the world.
function initMot(c) {
  if (c.mot != null) return;
  const t = S().t, age = G.nowYear() - c.year;
  if (c.isNew) { c.mot = t + 4 * YEAR; return; }
  if (age < 4) { c.mot = t + (4 - age) * YEAR - Math.floor(R() * 330) * DAY; if (c.mot > t) return; }
  // cars with a broken engine or heavy damage often stand with an expired inspection
  const bad = c.faults.some(f => !f.fixed && FAULT[f.id].nodrive);
  c.mot = R() < (bad ? 0.5 : 0.12) ? t - Math.floor(R() * 400 + 1) * DAY : t + Math.floor(R() * 720 + 5) * DAY;
}
hooks.carMade.push(initMot);
hooks.load.push(s => {
  for (const c of s.cars) if (c.mot == null) initMot(c);
  for (const l of s.listings) if (l.car.mot == null) initMot(l.car);
});

// What a failed inspection would be about, with what is known now.
export const motFaults = c => c.faults.filter(f => !f.fixed && f.known && MOT_FAIL.includes(f.id));

// ---------- Detailing (autókozmetika) ----------
export const kozmCost = c => Math.round((140 + 70 * cls(c) + (c.faults.some(f => f.id === 'kopottbel' && !f.fixed) ? 120 : 0)) / 10) * 10;
export const KOZM_HOURS = 6;

// ---------- Booking an outside service: inspection or detailing ----------
export const SVC_NAME = { mot: 'műszaki vizsga', ered: 'eredetiségvizsgálat', kozm: 'autókozmetika' };
export const svcType = svc => svc === 'kozm' ? 'kozmetika' : 'vizsga';
const svcVenue = (svc, id) => { const v = VENUES[id]; return v && v.type === svcType(svc) ? v : null; };
export function svcDate(v) {
  const d = new Date(S().t + DAY); d.setHours(0, 0, 0, 0);
  // inspection stations are booked a day or two ahead, detailing studios take the car the next morning
  if (v.type === 'vizsga' && S().vwait && S().vwait[v.id]) d.setDate(d.getDate() + S().vwait[v.id]);
  return nextOpen(v, d.getTime());
}
// The station fee is about the same everywhere (a few euros either way): a far station only costs more by its transport.
export function stationFee(v, base) {
  let h = 0; for (const ch of v.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return base + (h % 5) * 5 - 10;
}
export function svcQuote(c, svc, venueId) {
  const v = svcVenue(svc, venueId); if (!v) return null;
  return { v, cost: svc === 'mot' ? stationFee(v, MOT_FEE) : svc === 'ered' ? stationFee(v, ORIGIN_FEE) : kozmCost(c), pickup: G.pickupFee(v, c), at: svcDate(v), hours: svc === 'mot' ? 1.5 : svc === 'ered' ? 1 : KOZM_HOURS };
}
// Places of a type nearest to the car (or the player).
export function nearest(type, c, n = 6) {
  const at = c && c.place.kind === 'prop' ? PROPERTIES[c.place.id] : G.playerPos();
  return Object.values(VENUES).filter(v => v.type === type).sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z)).slice(0, n);
}
export function bookSvc(carId, svc, venueId) {
  const c = G.car(carId); if (!c || c.place.kind !== 'prop') return { err: 'Az autónak az egyik helyeden kell állnia.' };
  if (c.booking || c.svc) return { err: 'Erre az autóra már van időpontod.' };
  if (svc === 'kozm' && c.kozm) return { err: 'Ez az autó már járt autókozmetikában.' };
  if (svc === 'ered' && originOk(c)) return { err: 'Ennek az autónak érvényes eredetiségvizsgálata van.' };
  const q = svcQuote(c, svc, venueId); if (!q) return { err: 'Nincs ilyen hely.' };
  c.svc = { svc, at: q.at, venue: q.v.id };
  G.log(`Időpont: ${q.v.name}, ${fmtDate(q.at)}, ${carName(c)}. Akkor jönnek érte; ${eur(q.cost + q.pickup)} (szállítással) akkor fizetendő.`);
  G.emit('cars'); return { ok: true, at: q.at };
}
export function cancelSvc(carId) { const c = G.car(carId); if (c && c.svc) { c.svc = null; G.log(`Lemondtad az időpontot: ${carName(c)}.`); G.emit('cars'); } return { ok: true }; }
function startSvc(c) {
  const b = c.svc, v = VENUES[b.venue];
  if (c.place.kind === 'transit') return;
  c.svc = null;
  const drop = why => G.log(`Elmaradt az időpont (${v.name}, ${carName(c)}): ${why}`, 'warn', { open: { car: c.id } });
  if (c.place.kind !== 'prop') return drop('az autó nem volt a helyén.');
  if (G.saleOf(c.id)) return drop('az autó meg van hirdetve.');
  const q = svcQuote(c, b.svc, v.id);
  if (S().money < q.cost + q.pickup) return drop(`nem volt elég pénzed (${eur(q.cost + q.pickup)} kellett volna).`);
  G.pay(q.cost + q.pickup, `${v.name}: ${carName(c)} (${SVC_NAME[b.svc]}, szállítással)`); c.spent = (c.spent || 0) + q.cost + q.pickup;
  const until = addOpenHours(v, S().t + HOUR, q.hours);
  c.place = { kind: 'shop', until, back: c.place.id, work: [], venue: v.id, svc: b.svc };
  G.log(`Elvitték ide: ${v.name}, ${carName(c)}. Visszahozzák: ${fmtDate(until)}.`, 'info', { open: { car: c.id } });
  G.emit('cars');
}
G.shopDone.mot = c => {
  const v = VENUES[c.place.venue];
  c.place = { kind: 'prop', id: c.place.back };
  // the station checks the identity numbers (eredetiségvizsgálat): a stolen car is reported to the police on the spot
  if (c.stolen) { G.confiscate(c, `A vizsgaállomáson (${v.name}) kiderült, hogy az autót lopták: az alvázszám körözött járműé.`); return; }
  // the inspectors look underneath: what would fail the car comes out
  for (const f of c.faults) if (!f.fixed && !f.known && MOT_FAIL.includes(f.id) && R() < 0.85) f.known = true;
  const fails = motFaults(c).map(faultName);
  if (c.comps.fek < 35 && !fails.length) fails.push('gyenge fékhatás');
  if (c.comps.gumi < 25 && !c.faults.some(f => f.id === 'gumik' && !f.fixed)) fails.push('elkopott gumik');
  // rust: the inspectors fail a car whose sills, arches or seams have rusted past the limit
  const rr = rustOf(c); if (rr >= RUST_MOT) { fails.push(`átrozsdásodott karosszéria (${Math.round(rr)}%, a határ ${RUST_MOT}%)`); const f = c.faults.find(x => x.id === 'rozsda' && !x.fixed); if (f) f.known = true; }
  if (fails.length) {
    c.history.push({ t: S().t, text: `Műszaki vizsga: nem felelt meg (${fails.join(', ')})` });
    G.log(`Nem ment át a műszaki vizsgán (${v.name}): ${carName(c)}. Ok: ${fails.join(', ')}. Javítsd meg, és vidd újra.`, 'bad', { open: { car: c.id } });
  } else {
    c.mot = S().t + MOT_YEARS * YEAR;
    c.history.push({ t: S().t, text: `Műszaki vizsga: megfelelt, érvényes ${dayText(c.mot)}-ig` });
    G.log(`Átment a műszaki vizsgán: ${carName(c)}. Két évig érvényes, ez az árán is meglátszik.`, 'good', { open: { car: c.id } });
  }
};
// ---------- Originality check (eredetiségvizsgálat) ----------
// Needed for the registration, valid for 60 days. A careful buyer has it done before the sale, with the seller: a stolen
// car is then found before any money changes hands (a thief usually finds an excuse not to go). Done after the purchase,
// a stolen car is taken by the police and the price is lost.
export const ORIGIN_FEE = 80, ORIGIN_DAYS = 60;
export const originOk = c => !!(c.origin && c.origin + ORIGIN_DAYS * DAY > S().t);
G.shopDone.ered = c => {
  const v = VENUES[c.place.venue];
  c.place = { kind: 'prop', id: c.place.back };
  if (c.stolen) { G.confiscate(c, `Az eredetiségvizsgálaton (${v.name}) kiderült, hogy az autót lopták: az alvázszám körözött járműé.`); return; }
  c.origin = S().t; c.history.push({ t: S().t, text: `Eredetiségvizsgálat: rendben (${v.name})` });
  G.log(`Eredetiségvizsgálat rendben: ${carName(c)}. Most már átírható.`, 'good', { open: { car: c.id } });
};
export function originCheckListing(id) {
  const l = G.listing(id), at = S().player.at;
  if (!l || at.kind !== 'listing' || at.id !== id || G.busy()) return { err: 'Ehhez az eladónál kell lenned.' };
  if (l.car.origin || l.checkRefused) return { err: 'Ezt már megkérdezted.' };
  if (S().money < ORIGIN_FEE) return { err: 'Nincs rá elég pénzed.' };
  // a thief nearly always finds an excuse; now and then an honest private seller just cannot be bothered either
  if (R() < (l.car.stolen ? 0.75 : l.seller.dealer ? 0 : 0.08)) {
    l.checkRefused = true;
    G.log(`${l.seller.name} kitér előle: „Most nem érek rá vizsgára menni, és amúgy is minden papír rendben van.” Gyanús.`, 'warn', { open: { listing: id } });
    G.emit('cars'); return { ok: true, refused: true };
  }
  G.pay(ORIGIN_FEE, `Eredetiségvizsgálat vétel előtt: ${carName(l.car)}`);
  S().player.task = { type: 'wait', end: S().t + 2 * HOUR, label: 'Eredetiségvizsgálat az eladóval' };
  if (l.car.stolen) {
    S().listings = S().listings.filter(x => x !== l);
    S().player.at = { kind: 'listing', id: null, x: l.x, z: l.z };
    G.log(`Az eredetiségvizsgálaton kiderült, hogy az autót lopták. A vizsgaállomás értesítette a rendőrséget, az eladót előállították. Szerencsére még nem fizettél: csak a vizsga díja (${eur(ORIGIN_FEE)}) és az időd ment rá. Keress másik autót!`, 'bad');
  } else {
    l.car.origin = S().t;
    G.log(`Eredetiségvizsgálat rendben: ${carName(l.car)}. Ha megveszed, ${ORIGIN_DAYS} napig érvényes az átíráshoz.`, 'good', { open: { listing: id } });
  }
  G.emit('cars'); return { ok: true };
}

G.shopDone.kozm = c => {
  const v = VENUES[c.place.venue];
  c.place = { kind: 'prop', id: c.place.back };
  c.kozm = true; c.detailed = true;
  c.comps.karossz = Math.max(c.comps.karossz, Math.min(88, c.comps.karossz + 12));
  c.comps.belter = Math.max(c.comps.belter, Math.min(90, c.comps.belter + 15));
  const kb = c.faults.find(f => f.id === 'kopottbel' && !f.fixed);
  if (kb) { kb.fixed = true; kb.known = true; c.comps.belter = Math.min(100, c.comps.belter + FAULT.kopottbel.hit); }
  c.history.push({ t: S().t, text: `Autókozmetika: polírozás, kárpittisztítás (${v.name})` });
  G.log(`Elkészült az autókozmetika (${v.name}): ${carName(c)}. Fényesebb és tisztább, mint valaha.`, 'good', { open: { car: c.id } });
};

// ---------- Registration (átírás) ----------
// A bought car must be registered to the buyer within 15 days. It is done online: by the player (half an hour of their
// time) or by an employee, one at a time or every new car automatically. A business with a dealer permit takes cars into
// its trading stock instead, no registration needed.
export const REG_DAYS = 15, REG_FINE = 150, REG_ADMIN = 30;
export const regFee = c => clamp(Math.round(value(c, G.nowYear()) * 0.03 / 10) * 10, 60, 900) + REG_ADMIN;
export const dealerStock = () => S().props.some(p => p.dealer === 'open');
hooks.bought.push(c => {
  if (dealerStock()) { c.reg = true; c.history.push({ t: S().t, text: 'Kereskedői készletbe véve, nem kell átírni' }); return; }
  c.reg = false; c.regDue = S().t + REG_DAYS * DAY;
  const auto = regAutoEmp(); if (auto) c.regBy = auto.id;
});
export const unregistered = () => S().cars.filter(c => c.reg === false);
function doRegister(c, who) {
  if (!originOk(c)) return { err: 'Az átíráshoz érvényes eredetiségvizsgálat kell: vidd el egy vizsgaállomásra.' };
  const fee = regFee(c);
  if (S().money < fee) return { err: `Nincs elég pénzed (${eur(fee)}).` };
  G.pay(fee, `Átírás online (vagyonszerzési illeték, ügyintézés): ${carName(c)}`); c.spent = (c.spent || 0) + fee;
  c.reg = true; c.regDue = null; c.regBy = null;
  c.history.push({ t: S().t, text: who ? `A cég nevére íratva (${who})` : 'A nevedre íratva' });
  G.log(`${who ? `${who} átíratta` : 'Átírtad'} a cég nevére: ${carName(c)} (${eur(fee)}). Mostantól eladható.`, 'good', { open: { car: c.id } });
  G.emit('cars'); return { ok: true };
}
// The player does it online: half an hour at the computer or the phone, wherever they are.
export function register(carId) {
  const c = G.car(carId); if (!c || c.reg !== false) return { err: 'Ezt az autót nem kell átírni.' };
  if (G.busy()) return { err: 'Most nem érsz rá.' };
  const r = doRegister(c); if (r.err) return r;
  S().player.task = { type: 'wait', end: S().t + 30 * MIN, label: `Online ügyintézés: ${carName(c)} átírása` };
  return r;
}
// Hand it to an employee (empId null: take it back). They do it in working hours, between their other jobs.
export function assignReg(carId, empId) {
  const c = G.car(carId); if (!c || c.reg !== false) return { err: 'Ezt az autót nem kell átírni.' };
  if (empId && !S().staff.some(e => e.id === empId)) return { err: 'Nincs ilyen alkalmazottad.' };
  c.regBy = empId || null; G.emit('cars');
  return { ok: true, msg: empId ? `${S().staff.find(e => e.id === empId).name} intézi az átírást.` : 'Visszavetted a feladatot.' };
}
// Every new car's registration goes to this employee, or with 'any' to whoever has the least work (null: none).
const regAutoEmp = () => { const a = S().regAuto; return !a ? null : a === 'any' ? leastLoaded() : S().staff.find(e => e.id === a) || null; };
export function setRegAuto(empId) {
  S().regAuto = empId || null;
  for (const c of unregistered()) if (!c.regBy) { const e = regAutoEmp(); if (e) c.regBy = e.id; }
  G.emit('cars'); return { ok: true };
}
const officeHours = t => { const d = new Date(t), h = d.getHours(); return d.getDay() >= 1 && d.getDay() <= 5 && h >= 8 && h < 17; };
function staffRegistrations() {
  const s = S();
  if (s.regAuto && s.regAuto !== 'any' && !s.staff.some(e => e.id === s.regAuto)) s.regAuto = null;
  if (!officeHours(s.t)) return;
  for (const c of unregistered()) {
    if (!c.regBy) continue;
    const e = s.staff.find(x => x.id === c.regBy);
    if (!e) { c.regBy = null; G.log(`Az átírás (${carName(c)}) gazdátlan maradt: a munkatárs már nem dolgozik nálad.`, 'warn', { open: { car: c.id } }); continue; }
    if (e.trip || e.busyUntil > s.t) continue;
    // without an originality check they book one first, at the nearest station
    if (!originOk(c)) {
      if (!c.svc && !c.booking && c.place.kind === 'prop' && !(c.place.kind === 'shop')) { const v = nearest('vizsga', c, 1)[0]; const r = bookSvc(c.id, 'ered', v.id); if (r.ok) { e.busyUntil = s.t + 15 * MIN; G.log(`${e.name} időpontot foglalt eredetiségvizsgálatra: ${carName(c)}, ${fmtDate(r.at)}.`); } }
      continue;
    }
    // an overloaded employee puts it off, or gets the form wrong and has to submit it again
    if (R() < errRate(e)) {
      staffSlip(e);
      if (R() < 0.35) { G.pay(REG_ADMIN, `Hibás adatlap, újra beadva: ${carName(c)}`); G.log(`${e.name} elrontotta az átírási adatlapot (${carName(c)}), újra be kellett adni: ${eur(REG_ADMIN)}.`, 'warn', { open: { car: c.id } }); }
      e.busyUntil = s.t + 30 * MIN; continue;
    }
    const r = doRegister(c, e.name);
    if (r.err) { G.log(`${e.name} nem tudta átíratni: ${carName(c)}. ${r.err}`, 'warn'); continue; }
    e.busyUntil = s.t + 30 * MIN; e.busyLabel = `Online ügyintézés: ${carName(c)} átírása`;
  }
}
hooks.daily.push(() => {
  const s = S();
  if (dealerStock()) for (const c of unregistered()) { c.reg = true; c.history.push({ t: s.t, text: 'Kereskedői készletbe véve, nem kell átírni' }); }
  for (const c of unregistered()) if (!c.regFined && c.regDue < s.t) {
    c.regFined = true; G.pay(REG_FINE, `Mulasztási bírság (késedelmes átírás): ${carName(c)}`);
    G.log(`Lejárt az átírási határidő: ${carName(c)}. A kormányhivatal ${eur(REG_FINE)} bírságot szabott ki. Írasd át mielőbb!`, 'bad', { open: { car: c.id } });
  }
  // inspection stations are sometimes booked up for a few days
  for (const v of Object.values(VENUES)) if (v.type === 'vizsga') { s.vwait ||= {}; if (R() < 0.2) s.vwait[v.id] = 1 + Math.floor(R() * 3); }
});

// ---------- Car auction (autóaukció) ----------
// Every Wednesday at 10:00, 8-12 cars (fleet returns, trade-ins, insurance write-offs) go under the hammer. The player
// bids online in advance with a maximum; the car goes to the highest bidder at one step above the runner-up.
export const AUC_FEE = 0.06, AUC_STEP = 50;
export const AUCTIONS = () => Object.values(VENUES).filter(v => v.type === 'aukcio');
function nextAuction(t) {
  const d = new Date(t); d.setHours(AUCTION_HOUR, 0, 0, 0);
  while (d.getDay() !== AUCTION_DAY || d.getTime() <= t) { d.setDate(d.getDate() + 1); d.setHours(AUCTION_HOUR, 0, 0, 0); }
  return d.getTime();
}
const SOURCES = ['lízingből visszavett flottaautó', 'cégautó-flotta', 'beszámított autó egy márkakereskedésből', 'biztosítótól: totálkáros', 'hagyatéki árverés', 'bérautó-flotta'];
function makeLots(v) {
  const y = G.nowYear(), n = 8 + Math.floor(R() * 5), lots = [];
  for (let i = 0; i < n; i++) {
    const src = SOURCES[Math.floor(R() * SOURCES.length)];
    const damage = src.includes('totálkáros') ? (R() < 0.5 ? 'total' : 'crash') : R() < 0.08 ? 'crash' : null;
    const fleet = src.includes('flotta') || src.includes('lízing');
    const c = generateCar(G.R, y, { damage, ...(fleet ? { year: y - 2 - Math.floor(R() * 4) } : {}) });
    if (fleet) c.km = Math.round(c.km * 1.5 / 100) * 100;
    initMot(c);
    // the auction house's condition report shows what is not well hidden
    for (const f of c.faults) if (FAULT[f.id].hide < 0.6 || FAULT[f.id].zone) f.known = true;
    lots.push({ id: `${v.id}-${S().t}-${i}`, car: c, src, est: Math.round(value(c, y) / 50) * 50 });
  }
  return lots;
}
export function auctionOf(id) {
  S().auc ||= {};
  let a = S().auc[id];
  if (!a || a.at <= S().t) a = S().auc[id] = { at: nextAuction(S().t), lots: makeLots(VENUES[id]) };
  return a;
}
// A maximum bid; 0 withdraws it. dest: where the car goes if the player wins it.
export function setBid(venueId, lotId, max, dest) {
  const a = auctionOf(venueId), lot = a.lots.find(l => l.id === lotId); if (!lot) return { err: 'Ez a tétel már nincs meg.' };
  if (!max) { lot.bid = null; G.emit('cars'); return { ok: true, msg: 'Visszavontad a licitet.' }; }
  if (!(max >= 100)) return { err: 'Adj meg egy maximális összeget.' };
  if (!G.prop(dest)) return { err: 'Válaszd ki, hová szállítsák.' };
  lot.bid = { max: Math.round(max / 50) * 50, dest };
  G.emit('cars');
  return { ok: true, msg: `Licit leadva: legfeljebb ${eur(lot.bid.max)}. Az árverés ${fmtDate(a.at)}-kor kezdődik.` };
}
function runAuction(v, a) {
  const y = G.nowYear(), won = [], lost = [];
  for (const lot of a.lots) {
    if (!lot.bid) continue;
    const c = lot.car, rival = Math.round(value(c, y, { includeHidden: true }) * (0.75 + R() * 0.25) / 50) * 50;
    if (lot.bid.max < rival + AUC_STEP) { lost.push(`${carName(c)}: ${eur(rival + AUC_STEP)} fölött kelt el`); continue; }
    const price = rival + AUC_STEP, fee = Math.round(price * AUC_FEE / 10) * 10;
    let dest = lot.bid.dest; if (!G.prop(dest) || G.freeSlots(dest) <= 0) dest = (S().props.find(p => G.freeSlots(p.id) > 0) || {}).id;
    const tow = dest ? G.towCost(route(v, PROPERTIES[dest]).km) : 0;
    if (!dest || S().money < price + fee + tow) { lost.push(`${carName(c)}: megnyerted volna, de ${dest ? 'nem volt rá elég pénzed' : 'nem volt hová vinni'}, így a következő licitálóé lett`); continue; }
    G.pay(price + fee, `Autóaukció (${v.name}): ${carName(c)} (${c.year}), ${AUC_FEE * 100}% jutalékkal`);
    G.pay(tow, `Trélerszállítás: ${carName(c)}`);
    c.paid = price + fee; c.spent = tow; c.boughtAt = S().t; c.history.push({ t: S().t, text: `Árverésen megvéve ${eur(price)} összegért (${v.name}, ${lot.src})` });
    c.place = { kind: 'transit', to: dest, until: S().t + (3 + Math.floor(R() * 5)) * HOUR, from: { x: v.x, z: v.z } };
    S().cars.push(c); S().stats.bought++;
    hooks.bought.forEach(f => f(c));
    won.push(`${carName(c)} (${c.year}): ${eur(price)} + ${eur(fee)} jutalék, ide szállítják: ${PROPERTIES[dest].name}`);
  }
  if (won.length || lost.length) G.log(`Árverés (${v.name}): ${won.length ? 'megnyerted: ' + won.join('; ') + '.' : ''}${lost.length ? ' Nem nyert: ' + lost.join('; ') + '.' : ''}`, won.length ? 'good' : 'warn', { open: { venue: v.id } });
  G.emit('cars');
}
hooks.hourly.push(() => {
  const s = S();
  for (const c of s.cars) if (c.svc && c.svc.at <= s.t) startSvc(c);
  staffRegistrations();
  s.auc ||= {};
  for (const v of AUCTIONS()) { const a = s.auc[v.id]; if (a && a.at <= s.t) { runAuction(v, a); delete s.auc[v.id]; } auctionOf(v.id); }
});
hooks.load.push(s => { s.auc ||= {}; });
