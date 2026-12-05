// Own service workshop: equipment, mechanics, repairs at parts price and paid outside jobs.
import * as G from './game.js';
import { PROPERTIES, hooks, eur, fmtDate } from './game.js';
import { carName, newId, pick } from './cars.js';
import { FAULT, LAST_NAMES } from '../data/catalog.js';
import { mail, getMail, EMPLOYER_TAX, mailHandlers } from './biz.js';

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const S = () => G.S, R = () => G.R();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r50 = n => Math.round(n / 50) * 50;
const gauss = () => (R() + R() + R() - 1.5) / 1.5;

// One-time purchases per workshop. perBay: price is per working bay.
export const EQUIPMENT = {
  alap:    { name: 'Emelők és alapszerszámok', price: 7500, perBay: true, note: 'Kétoszlopos emelő, szerszámkocsi, kompresszor, olajcsere-felszerelés. Enélkül nem lehet dolgozni.' },
  diag:    { name: 'Diagnosztikai műszer és szoftver', price: 4800, monthly: 60, note: 'Hibakódolvasó és gyári szoftverlicenc (60 €/hó). Elektromos munkákhoz kell.' },
  gumi:    { name: 'Gumiszerelő és centírozó gép', price: 3600, note: 'Gumicseréhez és -javításhoz.' },
  fenyezo: { name: 'Fényezőkabin', price: 34000, note: 'Karosszéria-felújításhoz (fényezés) kell. Karosszérialakatos és fényező dolgozik benne.' },
};
export const PERMIT = { cost: 1200, monthly: 90, name: 'Szerviztevékenység bejelentése és veszélyes hulladék szerződés' };
export const MECH_AD = { cost: 60, days: 14 };
export const MECHS_PER_BAY = 2;
export const OUT_RATE = 26;        // €/hour labour rate outside customers pay in Budapest
export const OUT_NET = 0.75;       // what is left after consumables and the parts margin evens out
export const BAY_UPKEEP = 250;     // energy, heating, compressed air, small tools per bay per month
export const PARTS_SHARE = 0.5;    // of an outside shop's price, what the parts cost
export const TRANSFER = 40;

// Monthly gross salaries in Budapest, 2026 (employer pays 13% on top).
export const ROLES = {
  seged:   { name: 'Betanított szerelő', base: 1000, comps: ['gumi', 'belter', 'fek'], slow: { fek: 0.6 }, prev: ['gumiszerelő', 'autómosó', 'raktáros', 'betanított szerelő'] },
  szerelo: { name: 'Autószerelő', base: 1450, comps: ['motor', 'valto', 'futomu', 'fek', 'gumi', 'belter'], prev: ['autószerelő márkaszervizben', 'autószerelő kisműhelyben', 'flottaszerviz szerelője', 'gyorsszerviz szerelője'] },
  villany: { name: 'Autóvillamossági szerelő és diagnoszta', base: 1750, comps: ['elektr', 'motor'], slow: { motor: 0.5 }, prev: ['autóvillamossági szerelő', 'márkaszerviz diagnosztája', 'járműelektronikai műszerész'] },
  lakatos: { name: 'Karosszérialakatos', base: 1500, comps: ['karossz'], prev: ['karosszérialakatos', 'karosszériajavító műhely lakatosa', 'kárszakértői műhely lakatosa'] },
  fenyezo: { name: 'Autófényező', base: 1600, comps: ['karossz'], prev: ['autófényező', 'fényezőüzem fényezője', 'karosszéria-javító fényezője'] },
  vezeto:  { name: 'Műhelyvezető', base: 2300, comps: [], prev: ['márkaszerviz műhelyvezetője', 'szervizvezető', 'flottaszerviz vezetője'] },
};
const NEEDS = { elektr: 'diag', gumi: 'gumi' };

export const isWorkshop = id => G.baysOf(id) > 0;
export const ws = id => G.prop(id);
export const mechsAt = id => S().mechs.filter(m => m.base === id);
export const myWorkshops = () => S().props.filter(p => isWorkshop(p.id)).map(p => p.id);
export const ready = id => { const p = G.prop(id); return !!(p && p.equip && p.equip.alap && p.svcPermit); };
export const mechSeats = id => G.baysOf(id) * MECHS_PER_BAY;

hooks.load.push(s => { s.mechs ||= []; s.mechAd ||= null; for (const p of s.props) p.equip ||= {}; });
hooks.newGame.push(s => { s.mechs = []; });

export function equipCost(id, k) { const e = EQUIPMENT[k]; return e.perBay ? e.price * G.baysOf(id) : e.price; }
export function buyEquip(id, k) {
  const p = G.prop(id); if (!p || !isWorkshop(id)) return { err: 'Ez nem a te műhelyed.' };
  if (p.equip[k]) return { err: 'Ez már megvan.' };
  const cost = equipCost(id, k);
  if (S().money < cost) return { err: `Nincs elég pénzed (${eur(cost)}).` };
  G.pay(cost, `Műhelyfelszerelés: ${EQUIPMENT[k].name} (${PROPERTIES[id].name})`);
  p.equip[k] = S().t;
  G.log(`Beszerelték: ${EQUIPMENT[k].name}.`, 'good');
  return { ok: true };
}
export function applyPermit(id) {
  const p = G.prop(id); if (!p || !isWorkshop(id)) return { err: 'Ez nem a te műhelyed.' };
  if (p.svcPermit) return { err: 'Már megvan.' };
  if (S().money < PERMIT.cost) return { err: `Nincs elég pénzed (${eur(PERMIT.cost)}).` };
  G.pay(PERMIT.cost, `${PERMIT.name}: ${PROPERTIES[id].name}`);
  p.svcPermit = S().t;
  mail('Budapest Főváros Kormányhivatala', 'Bejelentés nyilvántartásba véve: gépjárműjavítás', [`A ${PROPERTIES[id].name} (${PROPERTIES[id].d} ker.) telephelyen a gépjárműjavító tevékenységet nyilvántartásba vettük.`, `A veszélyes hulladék (fáradt olaj, akkumulátor, szűrők) elszállítására kötött szerződés havi díja ${eur(PERMIT.monthly)}.`], { kind: 'good' });
  return { ok: true };
}

// ---------- workshops built on a yard ----------
// Not for sale or rent on their own: only built next to a medium or large yard, equipment included.
export const YARD_WS = {
  muhely:  { name: 'Kis műhely', bays: 4, cost: 40000, upkeep: 650, days: 21, equip: ['alap', 'gumi'], note: '4 állás, emelők, szerszámok és gumiszerelő gép. Fenntartás 650 €/hó.' },
  csarnok: { name: 'Szervizcsarnok', bays: 8, cost: 100000, upkeep: 1600, days: 45, equip: ['alap', 'gumi', 'diag'], note: '8 állás, emelők, szerszámok, gumiszerelő gép és diagnosztikai műszer. Fenntartás 1600 €/hó.' },
};
export const WS_UPGRADE = 70000; // a small workshop extended into a hall
export function wsOptions(id) {
  const p = G.prop(id), d = PROPERTIES[id];
  if (!p || !d.ws || p.wsBuild) return [];
  return d.ws.filter(k => k !== p.ws && !(p.ws === 'csarnok')).map(k => ({ k, ...YARD_WS[k], price: p.ws === 'muhely' && k === 'csarnok' ? WS_UPGRADE : YARD_WS[k].cost }));
}
export function buildWs(id, k) {
  const o = wsOptions(id).find(x => x.k === k);
  if (!o) return { err: 'Ez itt nem építhető.' };
  if (S().money < o.price) return { err: `Nincs elég pénzed (${eur(o.price)}).` };
  const p = G.prop(id), d = PROPERTIES[id];
  G.pay(o.price, `${p.ws ? 'Bővítés szervizcsarnokká' : o.name + ' építése'}: ${d.name}`);
  p.wsBuild = { k, until: S().t + o.days * DAY };
  mail('Csarnokép Kft.', `Szerződés: ${o.name.toLowerCase()} építése`, [`Köszönjük a megbízást! A ${d.name} (${d.d} ker.) telephelyen megkezdjük a munkát.`, `Várható átadás: ${fmtDate(p.wsBuild.until)}, a gépeket beüzemelve adjuk át.`, p.ws ? 'Az építkezés alatt a régi műhely tovább működik.' : 'Dolgozni a szerviztevékenység bejelentése után lehet benne.']);
  return { ok: true };
}
hooks.daily.push(() => {
  for (const p of S().props) if (p.wsBuild && p.wsBuild.until <= S().t) {
    const w = YARD_WS[p.wsBuild.k]; delete p.wsBuild;
    p.ws = Object.keys(YARD_WS).find(k => YARD_WS[k] === w); p.bays = w.bays;
    for (const e of w.equip) p.equip[e] ||= S().t;
    G.log(`Elkészült: ${w.name.toLowerCase()} (${PROPERTIES[p.id].name}).`, 'good');
    mail('Csarnokép Kft.', `Átadás: ${w.name.toLowerCase()}`, [`Átadtuk itt: ${PROPERTIES[p.id].name}.`, `${w.bays} állás, beüzemelt gépekkel. ${p.svcPermit ? 'Szerelőket felvehetsz.' : 'A munkához még be kell jelenteni a szerviztevékenységet.'}`], { kind: 'good' });
  }
});

// ---------- hiring mechanics ----------
export function postMechAd(id, role) {
  if (!ROLES[role]) return { err: 'Válassz munkakört.' };
  const p = G.prop(id); if (!p || !isWorkshop(id)) return { err: 'Szerelőt csak saját műhelybe vehetsz fel.' };
  if (mechsAt(id).length >= mechSeats(id)) return { err: 'A műhelyben nincs több hely szerelőnek.' };
  if (S().mechAd && S().mechAd.until > S().t) return { err: 'Már fut egy szerelői álláshirdetésed.' };
  if (S().money < MECH_AD.cost) return { err: 'Nincs elég pénzed.' };
  G.pay(MECH_AD.cost, `Álláshirdetés: ${ROLES[role].name}`);
  S().mechAd = { until: S().t + MECH_AD.days * DAY, base: id, role };
  G.log(`Feladtad az álláshirdetést (${ROLES[role].name}). A jelentkezések e-mailben jönnek.`, 'good');
  return { ok: true };
}
function mechCandidate(role) {
  const r = ROLES[role], junior = R() < 0.3;
  const age = junior ? 18 + Math.floor(R() * 6) : 23 + Math.floor(R() * 38);
  const exp = junior ? Math.floor(R() * 2) : Math.max(1, Math.round((age - 19) * (0.6 + R() * 0.4)));
  const skill = Math.round(clamp(30 + exp * 2.6 + gauss() * 15 + (junior ? R() * 10 : 0), 10, 97));
  const demand = r50(r.base * (0.82 + Math.min(exp, 25) * 0.014 + (skill - 50) / 400) + R() * 80);
  const female = R() < (role === 'fenyezo' || role === 'vezeto' ? 0.15 : 0.06);
  const fn = female ? pick(R, ['Krisztina', 'Andrea', 'Dóra', 'Zsófia', 'Edit', 'Judit', 'Eszter', 'Réka']) : pick(R, ['Gábor', 'Zoltán', 'László', 'Péter', 'Tamás', 'Attila', 'Balázs', 'Norbert', 'Csaba', 'Roland', 'Sándor', 'Imre', 'Dávid']);
  const motto = junior ? pick(R, ['Most végeztem a szakmunkásképzőben, szeretnék sokat tanulni.', 'Gyakornokként már dolgoztam műhelyben, szeretnék maradni a szakmában.'])
    : exp > 15 ? pick(R, ['Hallásból megmondom, mi baja a motornak.', 'Sok fiatal szerelőt tanítottam már be, rám lehet bízni a műhelyt.', 'Precízen és gyorsan dolgozom, a reklamáció nálam ritka.'])
      : pick(R, ['Megbízható vagyok, szombaton is vállalok munkát.', 'Közelebb szeretnék dolgozni az otthonomhoz.', 'Jobb felszereltségű műhelybe szeretnék váltani.']);
  return { name: `${pick(R, LAST_NAMES)} ${fn}`, age, exp, skill, demand, role, junior, prev: junior ? null : pick(R, r.prev), motto };
}
hooks.hourly.push(h => {
  const ad = S().mechAd; if (!ad) return;
  if (ad.until < S().t) { S().mechAd = null; G.log('Lejárt a szerelői álláshirdetésed.'); return; }
  if (h < 8 || h > 19 || R() > 0.1) return;
  const c = mechCandidate(ad.role), r = ROLES[ad.role];
  mail(c.name, `Jelentkezés: ${r.name}${c.junior ? ' (pályakezdő)' : ''}`, ['Tisztelt Cím!', `A(z) ${r.name.toLowerCase()} állásra jelentkezem.`, `Életkor: ${c.age} év${c.junior ? ' · pályakezdő' : ` · ${c.exp} év szakmai tapasztalat, legutóbb: ${c.prev}`}`, `„${c.motto}”`, `Fizetési igényem: bruttó ${eur(c.demand)}/hó.`, `Üdvözlettel: ${c.name}`],
    { kind: 'cv', data: { mech: c, base: ad.base }, actions: [{ a: 'hiremech', label: 'Felveszem', input: c.demand, inputLabel: 'Ajánlott bruttó fizetés (€/hó)' }, { a: 'reject', label: 'Elutasítom' }] });
});
mailHandlers.hiremech = (id, input) => {
  const m = getMail(id); if (!m || m.done) return { err: 'Ez a jelentkezés már nem él.' };
  const c = m.data.mech, base = m.data.base;
  if (!G.prop(base)) return { err: 'Ez a műhely már nem a tiéd.' };
  if (mechsAt(base).length >= mechSeats(base)) return { err: 'A műhelyben nincs több hely.' };
  const salary = Math.round(input); if (!(salary > 0)) return { err: 'Adj meg egy fizetést.' };
  m.done = true;
  if (salary < c.demand && R() > clamp((salary / c.demand - 0.85) / 0.15, 0, 1)) { mail(c.name, 'Re: ajánlat', [`Köszönöm, de ${eur(salary)} nekem kevés. Sok sikert!`, c.name]); return { ok: true, msg: `${c.name} nem fogadta el.` }; }
  S().mechs.push({ id: newId('m'), ...c, salary, base, hired: S().t, morale: clamp(65 + (salary - c.demand) / 15, 20, 100), worked: 0 });
  mail(c.name, 'Re: ajánlat', [`Köszönöm, holnap reggel kezdek itt: ${PROPERTIES[base].name}.`, c.name], { kind: 'good' });
  G.log(`Felvetted: ${c.name} (${ROLES[c.role].name}), bruttó ${eur(salary)}/hó.`, 'good');
  return { ok: true };
};
export function fireMech(id) {
  const m = S().mechs.find(x => x.id === id); if (!m) return { err: 'Nincs ilyen szerelő.' };
  const sev = Math.round(m.salary * (1 + EMPLOYER_TAX));
  G.pay(sev, `Végkielégítés: ${m.name}`);
  S().mechs = S().mechs.filter(x => x !== m);
  G.log(`Elbocsátottad: ${m.name} (végkielégítés ${eur(sev)}).`, 'warn');
  return { ok: true };
}

// ---------- repairs in the own workshop ----------
function canDo(wsId, comp) {
  const p = G.prop(wsId), why = [];
  if (NEEDS[comp] && !p.equip[NEEDS[comp]]) why.push(EQUIPMENT[NEEDS[comp]].name);
  if (comp === 'karossz' && !p.equip.fenyezo) why.push(EQUIPMENT.fenyezo.name);
  if (!mechsAt(wsId).some(m => ROLES[m.role].comps.includes(comp))) why.push(`szakember: ${Object.values(ROLES).filter(r => r.comps.includes(comp)).map(r => r.name.toLowerCase()).join(' vagy ')}`);
  return why;
}
export function ownQuote(wsId, c, items) {
  const lines = [];
  let parts = 0, hours = 0;
  for (const it of items) {
    const q = it.type === 'fault' ? G.repairQuote(c, it.idx) : G.refurbQuote(c, it.comp); if (!q) continue;
    const comp = it.type === 'fault' ? FAULT[c.faults[it.idx].id].comp : it.comp;
    const missing = canDo(wsId, comp);
    parts += Math.round(q.cost * PARTS_SHARE / 10) * 10; hours += q.hours;
    lines.push({ it, comp, hours: q.hours, parts: Math.round(q.cost * PARTS_SHARE / 10) * 10, missing });
  }
  const transfer = c.place.kind === 'prop' && c.place.id === wsId ? 0 : TRANSFER;
  return { lines, parts, hours, transfer, total: parts + transfer, missing: [...new Set(lines.flatMap(l => l.missing))] };
}
export function sendToOwn(wsId, carId, items) {
  const c = G.car(carId);
  if (!c || c.place.kind !== 'prop') return { err: 'Az autónak az egyik telephelyeden kell állnia.' };
  if (G.saleOf(c.id)) return { err: 'Előbb vond vissza a hirdetést.' };
  if (!ready(wsId)) return { err: 'A műhely még nem működik: kell alapfelszerelés és bejelentés.' };
  if (!items.length) return { err: 'Válassz legalább egy munkát.' };
  const q = ownQuote(wsId, c, items);
  if (q.missing.length) return { err: `Ehhez a műhelyedből hiányzik: ${q.missing.join(', ')}.` };
  if (S().money < q.total) return { err: `Nincs elég pénzed (${eur(q.total)}).` };
  G.pay(q.total, `Alkatrészek${q.transfer ? ' és szállítás' : ''}: ${carName(c)} (saját műhely)`); c.spent = (c.spent || 0) + q.total;
  const work = q.lines.map(l => {
    const w = { ...l.it, comp: l.comp, left: l.hours, hours: l.hours };
    if (w.type === 'comp') w.target = G.refurbQuote(c, w.comp).target;
    return w;
  });
  c.booking = null; // the own workshop takes it instead of the outside shop
  c.place = { kind: 'shop', ws: wsId, until: 9e15, back: c.place.id, work, since: S().t };
  if (c.id === S().player.carId) G.log('A saját autód a műhelyben van, addig tömegközlekedéssel jársz.', 'warn');
  G.log(`${carName(c)} bekerült a saját műhelyedbe (${q.hours} munkaóra).`);
  G.emit('cars');
  return { ok: true };
}
export const jobsAt = wsId => S().cars.filter(c => c.place.kind === 'shop' && c.place.ws === wsId).sort((a, b) => a.place.since - b.place.since);
export function jobProgress(c) { const w = c.place.work; const tot = w.reduce((a, x) => a + x.hours, 0), left = w.reduce((a, x) => a + Math.max(0, x.left), 0); return tot ? 1 - left / tot : 1; }

const openHour = t => { const d = new Date(t), h = d.getHours(), w = d.getDay(); return w !== 0 && h >= 8 && h < (w === 6 ? 12 : 17); };
hooks.hourly.push(() => {
  const s = S(); if (!openHour(s.t - 1)) return; // the hour that just passed
  for (const wsId of myWorkshops()) {
    const p = G.prop(wsId); if (!ready(wsId)) continue;
    const mechs = mechsAt(wsId).filter(m => s.t - m.hired > 12 * HOUR); if (!mechs.length) continue;
    const boss = mechs.some(m => m.role === 'vezeto') ? 1.12 : 1;
    const jobs = jobsAt(wsId).slice(0, G.baysOf(wsId));
    let idle = 0;
    for (const m of mechs) {
      const r = ROLES[m.role], sp = (0.6 + m.skill / 140) * boss;
      const job = jobs.find(c => c.place.work.some(w => w.left > 0 && r.comps.includes(w.comp)));
      if (!job) { if (m.role !== 'vezeto') idle += sp; continue; }
      const w = job.place.work.find(x => x.left > 0 && r.comps.includes(x.comp));
      w.left -= sp * ((r.slow && r.slow[w.comp]) || 1);
      if (m.skill < 55 && R() < 0.02) w.botch = (w.botch || 0) + 1;
      m.worked++;
    }
    for (const c of jobs) if (c.place.work.every(w => w.left <= 0)) {
      for (const w of c.place.work) if (w.botch && w.type === 'comp') w.target -= 6 * w.botch;
      c.place.until = s.t;
    }
    const fill = 0.35 + (mechs.some(m => m.role === 'vezeto') ? 0.15 : 0) + (p.dealer === 'open' ? 0.1 : 0);
    p.outRev = (p.outRev || 0) + idle * OUT_RATE * fill * OUT_NET;
  }
});
hooks.daily.push(() => {
  for (const wsId of myWorkshops()) {
    const p = G.prop(wsId); const v = Math.round(p.outRev || 0); p.outRev = 0;
    if (v > 0) { G.earn(v, `Külső ügyfelek szervizmunkái: ${PROPERTIES[wsId].name}`); p.outMonth = (p.outMonth || 0) + v; }
  }
});
hooks.monthly.push(charge => {
  const s = S();
  for (const m of s.mechs) {
    const frac = clamp((s.t - m.hired) / (30 * DAY), 0, 1); if (frac <= 0) continue;
    charge(Math.round(m.salary * frac * (1 + EMPLOYER_TAX)), `Bér és járulék: ${m.name} (${ROLES[m.role].name.toLowerCase()})${frac < 1 ? ', töredékhónap' : ''}`);
  }
  for (const wsId of myWorkshops()) {
    const p = G.prop(wsId);
    if (p.ws) charge(YARD_WS[p.ws].upkeep, `${YARD_WS[p.ws].name} fenntartása (energia, fűtés, karbantartás): ${PROPERTIES[wsId].name}`);
    else if (p.equip.alap) charge(BAY_UPKEEP * G.baysOf(wsId), `Műhely rezsije (energia, fűtés, sűrített levegő): ${PROPERTIES[wsId].name}`);
    if (p.svcPermit) charge(PERMIT.monthly, `Veszélyes hulladék elszállítása: ${PROPERTIES[wsId].name}`);
    if (p.equip.diag) charge(EQUIPMENT.diag.monthly, `Diagnosztikai szoftverlicenc: ${PROPERTIES[wsId].name}`);
  }
});
hooks.monthlyDone.push(() => {
  const s = S();
  for (const wsId of myWorkshops()) { const p = G.prop(wsId); if (p.outMonth) { mail('Könyvelés', `Műhely havi bevétele: ${PROPERTIES[wsId].name}`, [`Külső ügyfelek szervizmunkáiból az elmúlt hónapban ${eur(p.outMonth)} bevétel folyt be.`, 'Ha a szerelőidnek nincs saját autód, külső munkát végeznek. Műhelyvezetővel és kereskedéssel több ügyfél jön.'], { kind: 'good' }); p.outMonth = 0; } }
  for (const m of [...s.mechs]) {
    m.morale = clamp(m.morale + (m.salary - m.demand) / 60 + (m.worked > 20 ? 1 : 0), 0, 100); m.worked = 0;
    if (m.morale < 25 && R() < 0.4) { s.mechs = s.mechs.filter(x => x !== m); mail(m.name, 'Felmondás', ['Felmondok, máshol többet fizetnek.', m.name], { kind: 'bad' }); }
  }
});
