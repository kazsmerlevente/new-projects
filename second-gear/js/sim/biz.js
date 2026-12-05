// Business layer: office, dealership permit, e-mail, hiring, staff work and bank loans.
import * as G from './game.js';
import { PROPERTIES, hooks, eur, fmtDate } from './game.js';
import { value, carName, newId, pick, faultName, overall, condLabel, hiddenFaults } from './cars.js';
import { FIRST_NAMES, LAST_NAMES, FAULT, MODEL } from '../data/catalog.js';
import { route, along, tripMinutes } from './world.js';

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const R = () => G.R();
const gauss = () => (R() + R() + R() - 1.5) / 1.5;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r50 = n => Math.round(n / 50) * 50;
const S = () => G.S;

export const DEALER_PERMIT = { cost: 3000 };
export const JOB_AD = { cost: 80, days: 14 };
export const EMPLOYER_TAX = 0.13;
export const SEVERANCE_MONTHS = 1;

// ---------- Save migration ----------
hooks.load.push(s => {
  s.mail ||= []; s.staff ||= []; s.loans ||= []; s.jobAd ||= null; s.bankReq ||= null;
  s.market ||= {};
  for (const p of s.props) {
    const d = PROPERTIES[p.id];
    if (p.office === undefined) p.office = d.office || 0;
    if (p.dealer === undefined) p.dealer = null;
    // v0.8: every yard comes with an office; the old container order is no longer needed
    if (d.kind === 'telephely' && !p.officeType) {
      delete p.officeUntil;
      p.office = Math.max(p.office || 0, d.office);
      p.officeType = p.office > d.office && d.officeUp ? d.officeUp.type : d.officeType;
    }
    if (!p.officeType && p.office) p.officeType = 'épület';
  }
  s.v = 3;
});

// ---------- E-mail ----------
export function mail(from, subject, body, opts = {}) {
  const m = { id: newId('m'), t: S().t, from, subject, body, read: false, actions: opts.actions || [], data: opts.data || {}, done: false, kind: opts.kind || 'info' };
  S().mail.unshift(m);
  if (S().mail.length > 300) S().mail.length = 300;
  G.log(`Új e-mail: ${subject}`, 'mail', { open: { mail: m.id } });
  return m;
}
export const unread = () => S().mail.filter(m => !m.read).length;
export const getMail = id => S().mail.find(m => m.id === id);
export function readMail(id) { const m = getMail(id); if (m) m.read = true; }

hooks.newGame.push(s => {
  mail('Budapesti Vállalkozói Központ', 'Üdvözöljük, vállalkozó!',
    [`Gratulálunk, elindult a vállalkozása: ${s.company}.`,
      'Minden hivatalos ügy ezen a számítógépen, e-mailben érkezik: hatósági engedélyek, banki döntések, álláspályázatok, az alkalmazottai jelentései és a havi elszámolás.',
      'Minden telephelyen van iroda (a kisebbeken konténer). Iroda nélkül nem vehet fel alkalmazottat, és kereskedési engedélyt sem kaphat.',
      `Budapesten és a nagyobb vidéki városokban ${G.SALONS.length} autószalon működik. Most is van, amelyik kiadó vagy eladó, a többi foglalt, de időnként felszabadul egy-egy: erről értesítést kap.`,
      'A Bank alkalmazásban hitelt igényelhet. Sok sikert!']);
});

hooks.monthlyDone.push((lines, total) => {
  mail('Könyvelés', `Havi elszámolás: ${new Date(S().t).toLocaleDateString('hu-HU', { year: 'numeric', month: 'long' })}`,
    ['A hónap elején levont tételek:', ...lines.map(l => `• ${l.desc}: ${eur(l.amount)}`), `Összesen: ${eur(total)}.`, `Egyenleg a levonás után: ${eur(S().money)}.`], { kind: 'bill' });
});

// ---------- Office and dealership ----------
export const propState = id => G.prop(id);
export const officeUp = id => { const p = G.prop(id), u = PROPERTIES[id].officeUp; return p && u && p.officeType !== u.type ? u : null; };
export function upgradeOffice(id) {
  const p = G.prop(id), d = PROPERTIES[id], u = officeUp(id);
  if (!p) return { err: 'Ez nem a te telephelyed.' };
  if (!u) return { err: 'Ezt az irodát nem lehet tovább bővíteni.' };
  if (p.officeUntil) return { err: 'Az építkezés már folyik.' };
  if (S().money < u.cost) return { err: `Nincs elég pénzed (${eur(u.cost)}).` };
  G.pay(u.cost, `${u.name}: ${d.name}`);
  p.officeUntil = S().t + u.days * DAY;
  mail('Gyors-Ép Építőipari Kft.', `Szerződés: ${u.name.toLowerCase()}`, [`Köszönjük a megbízást! A ${d.name} (${d.locShort}) telephelyen megkezdjük a munkát.`, `Várható átadás: ${fmtDate(p.officeUntil)}.`, `Elkészülte után az iroda ${u.seats} munkahelyes lesz. Az építkezés alatt a régi iroda használható.`]);
  return { ok: true };
}

export function applyDealer(id) {
  const p = G.prop(id), d = PROPERTIES[id];
  if (!p || !d.dealerReady) return { err: 'Ez a hely nem alakítható kereskedéssé.' };
  if (!p.office) return { err: 'Az engedélyhez iroda kell a telephelyen.' };
  if (p.dealer) return { err: 'Az engedély már folyamatban van, vagy megvan.' };
  if (S().money < DEALER_PERMIT.cost) return { err: `Nincs elég pénzed (${eur(DEALER_PERMIT.cost)}).` };
  G.pay(DEALER_PERMIT.cost, `Kereskedési engedély és ügyintézés: ${d.name}`);
  p.dealer = 'pending'; p.dealerAt = S().t + (14 + Math.floor(R() * 8)) * DAY;
  mail(d.gov, 'Kérelem befogadva: gépjármű-kereskedelmi tevékenység', [
    `Tisztelt ${S().company}!`, `Gépjármű-kereskedelmi tevékenység bejelentésére irányuló kérelmét (telephely: ${d.name}, ${d.town || d.d + ' kerület'}) befogadtuk.`,
    'Az ügyintézési határidő 14–21 nap. A döntésről e-mailben értesítjük.', 'Tisztelettel: Hatósági Főosztály']);
  return { ok: true };
}

hooks.daily.push(() => {
  const s = S();
  for (const p of s.props) {
    const d = PROPERTIES[p.id];
    if (p.officeUntil && p.officeUntil <= s.t) {
      const u = d.officeUp; delete p.officeUntil;
      if (u) { p.office = Math.max(p.office, u.seats); p.officeType = u.type; G.log(`Elkészült: ${u.name.toLowerCase()} (${d.name}).`, 'good');
        mail('Gyors-Ép Építőipari Kft.', 'Átadás: elkészült az iroda', [`Átadtuk itt: ${d.name}.`, `Az iroda most ${u.seats} munkahelyes, internet és fűtés bekötve.`], { kind: 'good' }); }
    }
    if (p.dealer === 'pending' && p.dealerAt <= s.t) {
      p.dealer = 'open';
      mail(d.gov, 'Határozat: engedély megadva', [`Tisztelt ${s.company}!`, `A ${d.name} telephelyen a gépjármű-kereskedelmi tevékenységet nyilvántartásba vettük. A tevékenység megkezdhető.`,
        'Az itt álló autókat hirdetési díj nélkül árulhatja, és a kereskedésbe betérő vevők miatt több ajánlatra számíthat.'], { kind: 'good' });
    }
  }
});

// ---------- Showroom market ----------
// All showrooms are run by other businesses. Every 1–3 months one of them comes up for rent or sale for a few weeks.
// An employee hears it first; without staff, the property-alert service the company subscribes to sends it.
export const MARKET_MODE = { 'kiadó': 'kiadó', 'eladó': 'eladó', 'mindkettő': 'kiadó vagy eladó' };
const notifier = () => { const e = S().staff[0]; return e ? { from: e.name, hi: 'Szia!', bye: e.name.split(' ').pop() } : { from: 'Ipari Ingatlanfigyelő', hi: 'Tisztelt Előfizetőnk!', bye: 'Ipari Ingatlanfigyelő, ingatlanriasztás' }; };
function announce(id) {
  const d = PROPERTIES[id], m = S().market[id], n = notifier(), big = d.market === 'nagy';
  const deal = [m.mode !== 'eladó' ? `bérleti díj ${eur(d.rent)}/hó` : '', m.mode !== 'kiadó' ? `vételár ${eur(d.buy)}` : ''].filter(Boolean).join(', ');
  mail(n.from, `${MARKET_MODE[m.mode][0].toUpperCase() + MARKET_MODE[m.mode].slice(1)} lett egy ${big ? 'nagy ' : ''}autószalon: ${d.town || d.street}`, [n.hi,
    `${S().staff[0] ? 'Hallottam, hogy a' : 'Új hirdetés: a'} ${d.occupant} kiköltözik a szalonjából (${d.street}, ${d.locShort}), az épület ${MARKET_MODE[m.mode]}.`,
    `${d.note} Az autóknak ${d.slots} hely van a telephelyen.`, `Feltételek: ${deal}.`,
    `Nem tudni, meddig marad szabad: van, amit hónapokig hirdetnek, és van, amit pár napon belül elvisz valaki. Ha komolyan érdekel, foglalóval biztosíthatod magadnak. Most megjelent a térképen, és az Ingatlanok között is megtalálod.`, n.bye], { kind: 'good' });
}
export function marketTick() {
  const s = S(); s.market ||= {};
  for (const id of Object.keys(s.market)) {
    const m = s.market[id]; if (G.prop(id)) { delete s.market[id]; continue; }
    if (!m.rate) { m.rate = marketRate(); m.until = s.t + 20 * 365 * DAY; } // saves from before
    if (m.res) { // held by the player's deposit: nobody else can take it until the deadline
      if (m.res.until > s.t) continue;
      G.log(`Lejárt a foglalás, nem írtad alá a szerződést: ${PROPERTIES[id].name}. A ${eur(m.res.amt)} foglaló elveszett.`, 'bad');
      delete m.res;
    }
    if (R() < m.rate) {
      delete s.market[id];
      G.log(`Az autószalont (${PROPERTIES[id].street}, ${PROPERTIES[id].locShort}) más vitte el.`);
    }
  }
  if (!s.marketNext) s.marketNext = s.t + (20 + Math.floor(R() * 40)) * DAY;
  if (s.t < s.marketNext) return;
  s.marketNext = s.t + (30 + Math.floor(R() * 60)) * DAY;
  const free = G.SALONS.filter(id => !G.prop(id) && !s.market[id]);
  if (!free.length || Object.keys(s.market).length >= 3) return;
  return offer(pick(R, free));
}
// How long one stays on the market is not knowable: each offer gets its own daily chance of being taken, from about one in
// 150 (it may sit there for half a year) to one in 2.5 (gone in a few days); a typical one goes in two or three weeks.
const marketRate = () => Math.exp(Math.log(1 / 150) + R() * (Math.log(1 / 2.5) - Math.log(1 / 150)));
function offer(id) {
  const s = S();
  s.market[id] = { mode: pick(R, ['kiadó', 'kiadó', 'eladó', 'mindkettő', 'mindkettő']), since: s.t, until: s.t + 20 * 365 * DAY, rate: marketRate() };
  announce(id);
  return id;
}
// From the start, one small and one large showroom are on the market.
hooks.newGame.push(s => {
  s.market = {}; s.marketNext = s.t + (20 + Math.floor(R() * 40)) * DAY;
  for (const size of ['kis', 'nagy']) offer(pick(R, G.SALONS.filter(id => PROPERTIES[id].market === size)));
});
hooks.daily.push(marketTick);

// ---------- Hiring ----------
export const seats = id => { const p = G.prop(id); return p ? p.office || 0 : 0; };
export const staffAt = id => S().staff.filter(e => e.base === id);
export const officeProps = () => S().props.filter(p => p.office > 0).map(p => p.id);
export const freeSeat = () => officeProps().find(id => staffAt(id).length < seats(id));

export function postJobAd() {
  const base = freeSeat();
  if (!officeProps().length) return { err: 'Alkalmazottat csak irodával rendelkező telephelyre vehetsz fel.' };
  if (!base) return { err: 'Nincs szabad munkahely az irodádban.' };
  if (S().jobAd && S().jobAd.until > S().t) return { err: 'Már fut egy álláshirdetésed.' };
  if (S().money < JOB_AD.cost) return { err: 'Nincs elég pénzed.' };
  G.pay(JOB_AD.cost, 'Álláshirdetés: autóbeszerző és értékesítő');
  S().jobAd = { until: S().t + JOB_AD.days * DAY, base };
  G.log('Feladtad az álláshirdetést. A jelentkezők önéletrajza e-mailben érkezik.', 'good');
  return { ok: true };
}

const PREV_ROLE = ['autókereskedés értékesítője', 'márkakereskedés használtautó-részlegének munkatársa', 'autóbehozatallal foglalkozó cég beszerzője', 'lízingcég remarketing-ügyintézője', 'autókereskedés telephelyvezetője'];
const PREV_OTHER = ['bolti eladó', 'raktáros', 'ügyfélszolgálati munkatárs', 'futár', 'szervizrecepciós', 'biztosítási tanácsadó', 'ingatlanértékesítő', 'pincér'];
const EDU = ['gépjárműtechnikus', 'közgazdász (BA)', 'érettségi', 'kereskedelmi szakképzés', 'gépészmérnök (BSc)', 'autószerelő szakmunkás'];

function candidate() {
  const junior = R() < 0.32;
  const age = junior ? 19 + Math.floor(R() * 7) : 24 + Math.floor(R() * 34);
  const exp = junior ? Math.floor(R() * 2) : Math.max(1, Math.round((age - 20) * (0.5 + R() * 0.45)));
  const roleExp = junior ? 0 : Math.min(exp, Math.round(exp * R() * (R() < 0.6 ? 1 : 0.3)));
  const skill = Math.round(clamp(28 + roleExp * 4.5 + exp * 1.1 + gauss() * 16 + (junior ? R() * 12 : 0), 8, 95));
  const demand = Math.min(2900, r50(1150 + roleExp * 80 + exp * 14 + (skill - 50) * 2.5 + R() * 150));
  const female = R() < 0.4;
  const fn = female ? pick(R, ['Krisztina', 'Andrea', 'Dóra', 'Zsófia', 'Edit', 'Judit', 'Eszter', 'Réka', 'Nóra']) : pick(R, ['Gábor', 'Zoltán', 'László', 'Péter', 'Tamás', 'Attila', 'Balázs', 'Márk', 'Bence', 'Dániel', 'Ádám']);
  const name = `${pick(R, LAST_NAMES)} ${fn}`;
  const roles = [];
  if (roleExp) roles.push(`${roleExp} év: ${pick(R, PREV_ROLE)}`);
  if (exp - roleExp > 0) roles.push(`${exp - roleExp} év: ${pick(R, PREV_OTHER)}`);
  const motto = junior ? pick(R, ['Most végeztem, nagyon érdekelnek az autók, gyorsan tanulok.', 'Első munkahelyet keresek, hétvégén is szívesen dolgozom.', 'Gyerekkorom óta autóbolond vagyok, szeretnék ebben a szakmában elindulni.'])
    : roleExp >= 5 ? pick(R, ['Ismerem a piacot, sok magáneladóval és kereskedővel vagyok kapcsolatban.', 'Ránézésre megmondom egy autóról, mennyit ér, és ritkán tévedek.', 'Több száz autót adtam már el, a vevők visszajárnak hozzám.'])
      : pick(R, ['Váltani szeretnék, a kereskedelem mindig is érdekelt.', 'Precíz vagyok és megbízható, a tárgyalás az erősségem.', 'Szeretnék egy kisebb, fejlődő csapatban dolgozni.']);
  return { name, age, exp, roleExp, skill, demand, edu: pick(R, EDU), roles, motto, junior };
}

hooks.hourly.push(h => {
  const ad = S().jobAd;
  if (!ad) return;
  if (ad.until < S().t) { S().jobAd = null; G.log('Lejárt az álláshirdetésed.'); return; }
  if (h < 9 || h > 18 || R() > 0.11) return;
  const c = candidate();
  const lines = [`Tisztelt Cím!`, `Az autóbeszerző és értékesítő pozícióra jelentkezem.`, `Életkor: ${c.age} év · Végzettség: ${c.edu} · B kategóriás jogosítvány`,
    c.roles.length ? `Munkatapasztalat összesen ${c.exp} év:` : 'Pályakezdő vagyok, munkatapasztalatom még nincs.', ...c.roles.map(r => `• ${r}`),
    `„${c.motto}”`, `Fizetési igényem: bruttó ${eur(c.demand)}/hó.`, `Üdvözlettel: ${c.name}`];
  mail(c.name, `Jelentkezés: autóbeszerző és értékesítő${c.junior ? ' (pályakezdő)' : ''}`, lines, { kind: 'cv', data: { cand: c }, actions: [{ a: 'hire', label: 'Felveszem', input: c.demand, inputLabel: 'Ajánlott bruttó fizetés (€/hó)' }, { a: 'reject', label: 'Elutasítom' }] });
});

export function hire(mailId, salary) {
  const m = getMail(mailId); if (!m || m.done) return { err: 'Ez a jelentkezés már nem él.' };
  const c = m.data.cand, base = freeSeat();
  if (!base) return { err: 'Nincs szabad munkahely az irodádban.' };
  salary = Math.round(salary);
  if (!(salary > 0)) return { err: 'Adj meg egy fizetést.' };
  m.done = true;
  if (salary < c.demand) {
    const p = clamp((salary / c.demand - 0.82) / 0.18, 0, 1);
    if (R() > p) { mail(c.name, 'Re: ajánlat', [`Köszönöm az ajánlatot, de ${eur(salary)} nekem kevés. Sok sikert a továbbiakban!`, c.name]); return { ok: true, msg: `${c.name} nem fogadta el az ajánlatot.` }; }
  }
  const p = PROPERTIES[base];
  const e = { id: newId('e'), ...c, salary, base, hired: S().t, bonusPct: 0, morale: clamp(65 + (salary - c.demand) / 15, 20, 100), search: null, sell: false, queue: [], trip: null, busyUntil: 0, pos: { x: p.x, z: p.z }, seen: [], stats: { found: 0, viewed: 0, bought: 0, sold: 0, bonus: 0 } };
  S().staff.push(e);
  mail(c.name, 'Re: ajánlat', [`Köszönöm, örömmel elfogadom! Holnap reggel kezdhetek itt: ${p.name}.`, 'Mondja meg, milyen autókat keressek, és ha eladásra is számít rám, azt is.', c.name], { kind: 'good' });
  G.log(`Felvetted: ${c.name}, bruttó ${eur(salary)}/hó.`, 'good');
  return { ok: true };
}
export function reject(mailId) { const m = getMail(mailId); if (m) m.done = true; return { ok: true }; }

export function fire(id) {
  const e = S().staff.find(x => x.id === id); if (!e) return { err: 'Nincs ilyen munkatárs.' };
  const sev = Math.round(e.salary * SEVERANCE_MONTHS * (1 + EMPLOYER_TAX));
  G.pay(sev, `Végkielégítés: ${e.name}`);
  S().staff = S().staff.filter(x => x !== e);
  G.log(`Elbocsátottad: ${e.name} (végkielégítés ${eur(sev)}).`, 'warn');
  return { ok: true };
}

export function setSearch(id, crit) { const e = S().staff.find(x => x.id === id); if (!e) return { err: 'Nincs ilyen munkatárs.' }; e.search = crit; return { ok: true }; }
export function setSell(id, on) { const e = S().staff.find(x => x.id === id); if (!e) return { err: 'Nincs ilyen munkatárs.' }; e.sell = !!on; return { ok: true }; }
export function setBonus(id, pct) { const e = S().staff.find(x => x.id === id); if (!e) return { err: 'Nincs ilyen munkatárs.' }; e.bonusPct = clamp(Math.round(pct), 0, 30); return { ok: true }; }

// ---------- Workload ----------
// Every job an office employee has takes a share of their working time (100% = a full working week). Above 100% they
// are overloaded: work gets slower and sloppier, stress builds up day by day, and a stressed employee loses heart and may
// quit. Shared work (paperwork for the cars and the places, cars on sale at a place) is split among the staff, so a
// second employee halves it. Until then the player can keep jobs for themselves.
export const LOAD = { search: 30, sellBase: 8, sellCar: 5, view: 18, reg: 10, adminCar: 1.5, adminProp: 5 };
export function loadOf(e) {
  const s = S(), parts = [], add = (name, pct) => { if (pct > 0.5) parts.push({ name, pct: Math.round(pct) }); };
  if (e.search) add('autókeresés a piacon', LOAD.search);
  if (e.sell) {
    const sellers = s.staff.filter(x => x.sell && x.base === e.base).length;
    const onSale = s.sales.filter(x => { const c = G.car(x.carId); return c && c.place.kind === 'prop' && c.place.id === e.base; }).length;
    add(`értékesítés (${onSale} meghirdetett autó${sellers > 1 ? `, ${sellers} értékesítő között` : ''})`, (LOAD.sellBase + onSale * LOAD.sellCar) / sellers);
  }
  const views = e.queue.filter(q => q.type === 'view').length + (e.trip && e.trip.purpose === 'view' || e.pending ? 1 : 0);
  add(`autómegtekintés (${views})`, views * LOAD.view);
  const regs = s.cars.filter(c => c.reg === false && c.regBy === e.id).length;
  add(`átírások (${regs})`, regs * LOAD.reg);
  const n = s.staff.length || 1;
  add(`adminisztráció: ${s.cars.length} autó, ${s.props.length} hely${n > 1 ? ` (${n} munkatárs között)` : ''}`, (s.cars.length * LOAD.adminCar + s.props.length * LOAD.adminProp) / n);
  return { total: Math.round(parts.reduce((a, p) => a + p.pct, 0)), parts };
}
export const overload = e => Math.max(0, loadOf(e).total - 100);
// The chance of a slip in a task, and the skill an overloaded or stressed employee actually works with.
export const errRate = e => clamp(overload(e) / 300 + (e.stress || 0) / 300, 0, 0.5);
export const effSkill = e => Math.round(e.skill * (1 - errRate(e)));
export const leastLoaded = () => S().staff.map(e => ({ e, l: loadOf(e).total })).sort((a, b) => a.l - b.l)[0]?.e || null;
export const stressLabel = st => st >= 75 ? 'kiégés szélén' : st >= 50 ? 'nagyon feszült' : st >= 25 ? 'feszült' : 'nyugodt';
function slip(e) { e.stats.errors = (e.stats.errors || 0) + 1; }
export { slip as staffSlip };

hooks.daily.push(() => {
  const s = S();
  for (const e of [...s.staff]) {
    const L = loadOf(e).total;
    e.stress = e.stress || 0;
    e.stress = L > 100 ? Math.min(100, e.stress + (L - 100) / 6) : Math.max(0, e.stress - (L < 70 ? 8 : 4));
    e.loadLog = [...(e.loadLog || []), L].slice(-30);
    if (e.stress > 40) e.morale = clamp(e.morale - (e.stress - 40) / 20, 0, 100);
    if (e.stress >= 60 && !e.warned) {
      e.warned = true;
      mail(e.name, 'Túl sok a munka', [`Szeretnék szólni: már napok óta nem bírom a munkát egyedül (a terhelésem kb. ${L}%).`, 'Ha így marad, hibázni fogok, és nem tudom, meddig bírom. Vegyél fel valakit mellém, vagy vegyél át tőlem feladatokat (keresés, értékesítés, átírások).', e.name], { kind: 'bad' });
    } else if (e.stress < 30) e.warned = false;
    if (e.stress >= 75 && R() < (e.stress - 70) / 600) {
      s.staff = s.staff.filter(x => x !== e);
      for (const c of s.cars) if (c.regBy === e.id) c.regBy = null;
      mail(e.name, 'Felmondás', ['Felmondok. Hónapok óta egyedül csinálok mindent, ezt nem lehet bírni. Egészségesebb munkahelyet keresek.', e.name], { kind: 'bad' });
      G.log(`${e.name} felmondott: túlterhelt volt.`, 'bad');
    }
  }
});

// ---------- Staff work ----------
const workHours = t => { const d = new Date(t), h = d.getHours(), w = d.getDay(); return w !== 0 && h >= 8 && h < (w === 6 ? 13 : 18); };
export function staffPos(e) {
  if (e.trip) { const p = along(e.trip.pts, (S().t - e.trip.start) / (e.trip.end - e.trip.start)); return p; }
  return e.pos;
}
export function staffStatus(e) {
  if (e.trip) return e.trip.purpose === 'back' ? 'Úton vissza az irodába' : `Úton egy eladóhoz (${fmtDate(e.trip.end).split(' ').pop()})`;
  if (e.busyUntil > S().t) return e.busyLabel || 'Dolgozik';
  if (e.queue.length) return `${e.queue.length} feladat vár rá`;
  if (!workHours(S().t)) return 'Nincs munkaidőben';
  return e.search ? 'Autókat keres a piacon' : e.sell ? 'Értékesít az irodában' : 'Nincs feladata';
}

function estimate(e, l) {
  const y = G.nowYear();
  const naive = value(l.car, y), truth = value(l.car, y, { includeHidden: true });
  const k = effSkill(e) / 100;
  return Math.round((naive + (truth - naive) * k) * (1 + gauss() * (1 - k) * 0.16) / 50) * 50;
}

function startTrip(e, dest, purpose, data) {
  const r = route(staffPos(e), dest);
  const min = tripMinutes(r.km, 'bkv');
  G.pay(1.2, `BKV-jegy: ${e.name}`);
  e.trip = { pts: r.pts, start: S().t, end: S().t + min * MIN, purpose, data };
  return min;
}

function dailySearch(e) {
  const c = e.search, y = G.nowYear();
  let pool = S().listings.filter(l => !e.seen.includes(l.id) && l.ask <= c.max && (y - l.car.year) <= c.maxAge && (!c.seg || MODEL[l.car.model].seg.includes(c.seg)));
  // He can only go through so many ads a day.
  if (R() < errRate(e) * 0.8) { slip(e); if (R() < 0.4) mail(e.name, 'Ma nem jutottam a hirdetésekhez', ['Bocs, ma annyi minden volt, hogy nem jutott időm átnézni a hirdetéseket. Holnap pótolom.', e.name]); return; }
  pool = pool.sort(() => R() - 0.5).slice(0, Math.round((18 + effSkill(e) / 2) * (1 - errRate(e))));
  const scored = pool.map(l => ({ l, est: estimate(e, l) })).map(x => ({ ...x, deal: x.est / x.l.ask })).filter(x => x.deal > 1.02).sort((a, b) => b.deal - a.deal);
  const n = 1 + Math.floor(effSkill(e) / 40);
  const picks = scored.slice(0, n);
  pool.forEach(l => e.seen.push(l.id)); if (e.seen.length > 400) e.seen = e.seen.slice(-400);
  if (!picks.length) { e.dry = (e.dry || 0) + 1; if (e.dry % 5 === 0) mail(e.name, 'Heti keresés', ['Napok óta nézem a hirdetéseket, de nem találtam olyat, ami a feltételeidnek megfelel és jó áron van. Ha lazítasz a feltételeken (ár, kor, kategória), többet találok.', e.name]); return; }
  e.dry = 0;
  e.stats.found += picks.length;
  const lines = ['Szia! Ezeket találtam ma, szerintem jó áron vannak:'];
  const actions = [];
  for (const { l, est } of picks) {
    lines.push(`• ${carName(l.car)} (${l.car.year}, ${l.car.km.toLocaleString('hu-HU')} km, ${G.whereShort(l)}): ${eur(l.ask)}. Szerintem kb. ${eur(est)} lehet az értéke.`);
    actions.push({ a: 'view', label: `Megnézem neked: ${carName(l.car)}`, ref: l.id }, { a: 'open', label: `Magam nézem meg: ${carName(l.car)}`, ref: l.id });
  }
  lines.push('Ha szeretnéd, elmegyek és megnézem őket, alkuszom is. Megvenni csak akkor veszem meg, ha szólsz.', e.name);
  mail(e.name, `Autóajánlatok (${picks.length})`, lines, { kind: 'staff', data: { emp: e.id }, actions });
}

export function staffView(mailId, listingId) {
  const m = getMail(mailId), e = m && S().staff.find(x => x.id === m.data.emp);
  if (!e) return { err: 'Ez a munkatárs már nem dolgozik nálad.' };
  if (!G.listing(listingId)) return { err: 'Ezt az autót közben eladták.' };
  if (e.queue.some(q => q.listing === listingId)) return { err: 'Ez már a feladatai között van.' };
  e.queue.push({ type: 'view', listing: listingId });
  m.actions = m.actions.filter(a => a.ref !== listingId);
  return { ok: true, msg: `${e.name} megnézi az autót, amint tud.` };
}

function report(e, l) {
  const c = l.car, k = effSkill(e) / 100;
  if (k < e.skill / 100 - 0.05) slip(e);
  let found = [];
  for (const f of c.faults) if (!f.known && !f.fixed && R() < (1 - FAULT[f.id].hide) + 0.15 + k * 0.45) { f.known = true; found.push(f); }
  l.visited = true; l.looked = true;
  const known = c.faults.filter(f => f.known && !f.fixed);
  const leverage = known.reduce((a, f) => a + f.cost * 0.6, 0) * (l.seller.honesty > 0.5 ? 0.8 : 0.5);
  const floor = Math.max(250, l.floor - leverage);
  const price = Math.max(floor, r50(floor + (l.ask - floor) * (1 - k) * 0.9 + gauss() * 100));
  const deal = Math.min(l.ask, price);
  l.staffDeal = { price: deal, emp: e.id, until: S().t + 36 * HOUR };
  l.reservedUntil = S().t + 36 * HOUR;
  e.stats.viewed++;
  const est = estimate(e, l);
  const lines = [`Megnéztem: ${carName(c)} (${c.year}, ${c.km.toLocaleString('hu-HU')} km), ${l.seller.name}, ${l.town || l.district + ' kerület'}.`,
    `Szerintem az állapota ${condLabel(overall(c.comps))}.`,
    known.length ? 'Ezeket a hibákat láttam rajta:' : 'Hibát nem láttam rajta.', ...known.map(f => `• ${faultName(f)} (javítás kb. ${eur(f.cost)})`),
    `A hirdetési ár ${eur(l.ask)} volt, lealkudtam ${eur(deal)}-ra. Szerintem kb. ${eur(est)} az értéke.`,
    'Az eladó holnap estig vár a válaszunkra. Ha megveszed, trélerrel hozatom a telephelyre.', e.name];
  mail(e.name, `Megnéztem: ${carName(c)}`, lines, { kind: 'staff', data: { emp: e.id, listing: l.id }, actions: [{ a: 'buy', label: `Vedd meg ${eur(deal)}-ért`, ref: l.id }, { a: 'pass', label: 'Hagyjuk' }] });
}

export function staffBuy(mailId) {
  const m = getMail(mailId); if (!m || m.done) return { err: 'Ez már nem aktuális.' };
  const l = G.listing(m.data.listing), e = S().staff.find(x => x.id === m.data.emp);
  if (!l || !l.staffDeal || l.staffDeal.until < S().t) { m.done = true; return { err: 'Lejárt: az eladó már nem vár, vagy eladta az autót.' }; }
  const dest = [e && e.base, ...S().props.map(p => p.id)].find(id => id && G.freeSlots(id) > 0);
  if (!dest) return { err: 'Nincs szabad helyed az autónak.' };
  const r = route(l, PROPERTIES[dest]), tow = G.towCost(r.km);
  const price = l.staffDeal.price;
  if (S().money < price + tow) return { err: `Nincs elég pénzed (${eur(price + tow)} kellene).` };
  const c = l.car;
  G.pay(price, `Autóvásárlás (${e ? e.name : 'munkatárs'}): ${carName(c)} (${c.year})`);
  G.pay(tow, `Trélerszállítás: ${carName(c)}`);
  c.paid = price; c.spent = tow; c.boughtAt = S().t; c.history.push({ t: S().t, text: `Megvásárolva ${eur(price)} összegért (${e ? e.name : 'munkatárs'})` });
  c.place = { kind: 'transit', to: dest, until: S().t + (3 + Math.floor(R() * 4)) * HOUR, from: { x: l.x, z: l.z } };
  S().listings = S().listings.filter(x => x !== l);
  S().cars.push(c); S().stats.bought++;
  G.hooks.bought.forEach(f => f(c));
  if (e) e.stats.bought++;
  m.done = true;
  G.log(`Megvetted: ${carName(c)} ${eur(price)} összegért. A tréler ide hozza: ${PROPERTIES[dest].name}.`, 'good');
  G.emit('cars');
  return { ok: true };
}

hooks.hourly.push(h => {
  const s = S();
  for (const e of s.staff) {
    // trips finish
    if (e.trip && e.trip.end <= s.t) {
      const t = e.trip; e.trip = null; e.pos = { ...t.pts[t.pts.length - 1] };
      if (t.purpose === 'view') {
        const l = G.listing(t.data);
        if (!l) { mail(e.name, 'Elkelt az autó', ['Mire odaértem, az autót már eladták. Visszamegyek az irodába.', e.name]); }
        else { e.busyUntil = s.t + Math.round(HOUR * (1 + overload(e) / 100)); e.busyLabel = `Autót néz: ${carName(l.car)}`; e.pending = l.id; }
      }
    }
    if (e.pending && e.busyUntil <= s.t) {
      const l = G.listing(e.pending); e.pending = null;
      if (l) report(e, l);
      startTrip(e, PROPERTIES[e.base], 'back');
    }
    if (e.trip || e.busyUntil > s.t || !workHours(s.t)) continue;
    // next queued task
    const q = e.queue.shift();
    if (q && q.type === 'view') {
      const l = G.listing(q.listing);
      if (!l) { mail(e.name, 'Elkelt az autó', ['Az egyik autót, amit kértél, közben eladták.', e.name]); continue; }
      const min = startTrip(e, l, 'view', l.id);
      l.reservedUntil = Math.max(l.reservedUntil, s.t + (min + 120) * MIN);
      continue;
    }
    if (h === 9 && e.search) dailySearch(e);
  }
});

// Salespeople lift offers and close deals above the minimum the owner set.
const sellerFor = c => c.place.kind === 'prop' && S().staff.filter(e => e.sell && e.base === c.place.id).sort((a, b) => b.skill - a.skill)[0];
hooks.offerMod.push((sale, c, mod) => { const e = sellerFor(c); if (e) { const k = effSkill(e); mod.freq *= (1 + k / 150) * (1 - errRate(e) * 0.6); mod.price *= 1 + k / 2500; } });
hooks.offerMade.push((sale, c, o) => {
  const e = sellerFor(c); if (!e) return false;
  o.amount = Math.min(o.max, r50(o.amount + (sale.ask - o.amount) * effSkill(e) / 140));
  o.note = (o.note ? o.note + ' ' : '') + `${e.name} már tárgyalt vele.`;
  if (sale.min && o.amount >= sale.min) {
    const profit = o.amount - (c.paid || 0) - (c.spent || 0);
    G.sellCar(c, o.amount, `${e.name} eladta ${o.buyer} részére`);
    const bonus = Math.round(Math.max(0, profit) * e.bonusPct / 100);
    if (bonus) { G.pay(bonus, `Jutalék: ${e.name}`); e.stats.bonus += bonus; e.morale = clamp(e.morale + 3, 0, 100); }
    e.stats.sold++;
    mail(e.name, `Eladtam: ${carName(c)}`, [`Eladtam a(z) ${carName(c)} autót ${o.buyer} részére ${eur(o.amount)}-ért (a minimum, amit megadtál: ${eur(sale.min)}).`,
      `Haszon a vételárhoz és a ráfordításokhoz képest: ${eur(profit)}.${bonus ? ` A jutalékom: ${eur(bonus)}.` : ''}`, e.name], { kind: 'good' });
    return true;
  }
  return false;
});
export function setMinPrice(carId, min) { const s = G.saleOf(carId); if (s) s.min = Math.round(min) || null; return { ok: true }; }
export const hasSeller = c => !!sellerFor(c);

hooks.monthly.push(charge => {
  const s = S(), monthStart = s.t;
  for (const e of s.staff) {
    const frac = clamp((monthStart - e.hired) / (30 * DAY), 0, 1);
    if (frac <= 0) continue;
    charge(Math.round(e.salary * frac * (1 + EMPLOYER_TAX)), `Bér és járulék: ${e.name}${frac < 1 ? ' (töredékhónap)' : ''}`);
  }
  // loans
  for (const L of s.loans) {
    const interest = L.left * L.rate / 12;
    const pay = Math.min(L.payment, L.left + interest);
    L.left = Math.max(0, L.left + interest - pay); L.paid++;
    charge(Math.round(pay), `Hiteltörlesztés (${L.paid}/${L.months}. részlet)`);
    if (L.left < 1) { L.closed = true; mail('Pannon Kereskedelmi Bank', 'Hitele lezárult', ['Az utolsó részlet beérkezett, a hitelszerződés megszűnt. Köszönjük, hogy minket választott!'], { kind: 'good' }); }
  }
  s.loans = s.loans.filter(L => !L.closed);
});

hooks.monthlyDone.push(() => {
  const s = S();
  for (const e of [...s.staff]) {
    const months = (s.t - e.hired) / (30 * DAY);
    e.morale = clamp(e.morale + (e.salary - e.demand) / 60 + (e.stats.sold ? 1 : -1) + (months > 6 && e.salary <= e.demand ? -3 : 0), 0, 100);
    if (e.morale < 25 && R() < 0.45) {
      s.staff = s.staff.filter(x => x !== e);
      mail(e.name, 'Felmondás', ['Sajnos felmondok. Máshol jobb ajánlatot kaptam, és itt nem érzem, hogy megbecsülnek.', e.name], { kind: 'bad' });
    } else if (months > 5 && e.salary < e.demand * 1.08 && e.morale < 55 && R() < 0.25) {
      mail(e.name, 'Fizetésemelés', [`Fél éve dolgozom itt, és szeretnék fizetésemelést kérni: bruttó ${eur(r50(e.salary * 1.1))}/hó lenne az igényem.`, e.name], { kind: 'staff', data: { emp: e.id, raise: r50(e.salary * 1.1) }, actions: [{ a: 'raise', label: 'Megadom' }, { a: 'noraise', label: 'Most nem' }] });
    }
  }
});

export function answerRaise(mailId, yes) {
  const m = getMail(mailId); if (!m || m.done) return { err: 'Ez már nem aktuális.' };
  const e = S().staff.find(x => x.id === m.data.emp); m.done = true;
  if (!e) return { err: 'Ez a munkatárs már nem dolgozik nálad.' };
  if (yes) { e.salary = m.data.raise; e.demand = Math.max(e.demand, e.salary); e.morale = clamp(e.morale + 20, 0, 100); return { ok: true, msg: `${e.name} fizetése mostantól ${eur(e.salary)}.` }; }
  e.morale = clamp(e.morale - 12, 0, 100); return { ok: true, msg: `${e.name} csalódott.` };
}

// ---------- Bank ----------
export const BANK = 'Pannon Kereskedelmi Bank';
export const debt = () => S().loans.reduce((a, L) => a + L.left, 0);
export function creditLimit() {
  const s = S(), y = G.nowYear();
  if (s.arrears) return 0;
  const cars = s.cars.reduce((a, c) => a + value(c, y), 0);
  const props = s.props.reduce((a, p) => a + (p.own === 'saját' ? (PROPERTIES[p.id].buy || 0) * 0.7 : 0), 0);
  const dealer = s.props.some(p => p.dealer === 'open') ? 15000 : 0;
  return Math.max(0, Math.floor((2000 + cars * 0.5 + props + dealer + s.stats.sold * 300 - debt()) / 500) * 500);
}
export function loanRate() {
  const s = S();
  return +(0.119 + (s.diff === 'hard' ? 0.02 : 0) - (s.props.some(p => p.dealer === 'open') ? 0.015 : 0) - Math.min(0.02, s.stats.sold * 0.001)).toFixed(4);
}
export const annuity = (P, rate, n) => { const i = rate / 12; return Math.round(P * i / (1 - Math.pow(1 + i, -n))); };

export function applyLoan(amount, months) {
  amount = Math.round(amount);
  if (S().bankReq) return { err: 'Már van elbírálás alatt álló kérelmed.' };
  if (!(amount >= 1000)) return { err: 'Legalább 1 000 € hitelt igényelhetsz.' };
  if (![12, 24, 36, 60].includes(months)) return { err: 'Válassz futamidőt.' };
  S().bankReq = { amount, months, at: S().t + (20 + Math.floor(R() * 20)) * HOUR };
  mail(BANK, 'Hitelkérelmét befogadtuk', [`Köszönjük, ${eur(amount)} összegű, ${months} hónapos hitelkérelmét befogadtuk.`, 'Elbírálás 1–2 munkanapon belül.']);
  return { ok: true };
}
hooks.hourly.push(() => {
  const q = S().bankReq; if (!q || q.at > S().t) return;
  S().bankReq = null;
  const lim = creditLimit(), rate = loanRate();
  if (q.amount <= lim) {
    const pay = annuity(q.amount, rate, q.months);
    mail(BANK, 'Hitelkérelmét jóváhagytuk', [`Örömmel értesítjük, hogy ${eur(q.amount)} összegű hitelkérelmét jóváhagytuk.`, `Futamidő: ${q.months} hónap · Kamat: ${(rate * 100).toFixed(1)}% évente · Havi törlesztő: ${eur(pay)}, minden hónap 1-jén.`,
      `Teljes visszafizetés: ${eur(pay * q.months)}. Előtörlesztés bármikor lehetséges 1% díj ellenében.`, 'Az ajánlat 7 napig érvényes. Az elfogadás után a pénzt azonnal folyósítjuk.'],
      { kind: 'bank', data: { amount: q.amount, months: q.months, rate, payment: pay, until: S().t + 7 * DAY }, actions: [{ a: 'loanyes', label: 'Elfogadom és aláírom' }, { a: 'loanno', label: 'Nem kérem' }] });
  } else {
    mail(BANK, 'Hitelkérelmét elutasítottuk', [`Sajnáljuk, ${eur(q.amount)} összegű kérelmét most nem tudjuk teljesíteni.`, lim ? `Jelenlegi helyzete alapján legfeljebb ${eur(lim)} hitelt tudnánk nyújtani.` : 'Jelenleg nem tudunk hitelt nyújtani. Tartozás mellett nem hitelezünk.', 'Ha nő a vállalkozása értéke vagy eredménye, kérjük, próbálja újra.'], { kind: 'bad' });
  }
});
export function acceptLoan(mailId) {
  const m = getMail(mailId); if (!m || m.done) return { err: 'Ez az ajánlat már nem él.' };
  const d = m.data; m.done = true;
  if (d.until < S().t) return { err: 'Az ajánlat lejárt.' };
  S().loans.push({ id: newId('h'), principal: d.amount, left: d.amount, rate: d.rate, months: d.months, payment: d.payment, paid: 0, start: S().t });
  G.earn(d.amount, `Hitel folyósítása (${BANK})`);
  G.log(`Megkaptad a hitelt: ${eur(d.amount)}. Havi törlesztő: ${eur(d.payment)}.`, 'good');
  return { ok: true };
}
export function repayLoan(id) {
  const L = S().loans.find(x => x.id === id); if (!L) return { err: 'Nincs ilyen hitel.' };
  const total = Math.round(L.left * 1.01);
  if (S().money < total) return { err: `Az előtörlesztéshez ${eur(total)} kell.` };
  G.pay(total, 'Hitel előtörlesztése (1% díjjal)');
  S().loans = S().loans.filter(x => x !== L);
  mail(BANK, 'Előtörlesztés teljesítve', [`Hitelét ${eur(total)} befizetésével lezártuk.`], { kind: 'good' });
  return { ok: true };
}

// One entry point for buttons inside e-mails.
export const mailHandlers = {};
export function mailAction(id, a, ref, input) {
  const m = getMail(id); if (!m) return { err: 'Nem található.' };
  switch (a) {
    case 'hire': return hire(id, input);
    case 'reject': return reject(id);
    case 'view': return staffView(id, ref);
    case 'buy': return staffBuy(id);
    case 'pass': { m.done = true; const l = G.listing(m.data.listing); if (l) { l.staffDeal = null; l.reservedUntil = 0; } return { ok: true }; }
    case 'loanyes': return acceptLoan(id);
    case 'loanno': m.done = true; return { ok: true };
    case 'raise': return answerRaise(id, true);
    case 'noraise': return answerRaise(id, false);
  }
  if (mailHandlers[a]) return mailHandlers[a](id, input, ref);
  return { err: 'Ismeretlen művelet.' };
}
