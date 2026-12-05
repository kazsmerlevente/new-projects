// Brand dealerships: a contract with a make's importer. The dealer pays an entry fee, fits out the
// showroom to the brand's look, pays a monthly partner fee and a share of every new-car sale,
// and in return buys new cars below list price.
import * as G from './game.js';
import { PROPERTIES, hooks, eur, fmtDate } from './game.js';
import { generateCar, carName, newId, value } from './cars.js';
import { MAKES, MODELS, MODEL } from '../data/catalog.js';
import { mail, getMail, mailHandlers, debt, staffAt } from './biz.js';
import { mechsAt, ready } from './service.js';

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const S = () => G.S, R = () => G.R();

export const TIERS = {
  volumen: { name: 'tömegmárka', entry: 40000, fitout: 90000, fitDays: 45, monthly: 1200, discount: 0.085, royalty: 0.02, equity: 150000, target: 40, sales: 2, mechs: 2 },
  premium: { name: 'prémium márka', entry: 150000, fitout: 280000, fitDays: 60, monthly: 3500, discount: 0.11, royalty: 0.03, equity: 500000, target: 25, sales: 3, mechs: 3 },
};
export const DIRECT_ONLY = ['teslo']; // sells online, no dealer network
export const tierOf = make => MAKES[make].cls >= 1.6 ? 'premium' : 'volumen';
export const importer = make => `${MAKES[make].name} Hungária Kft.`;

hooks.load.push(s => { s.franchises ||= []; s.newOrders ||= []; });
hooks.newGame.push(s => { s.franchises = []; s.newOrders = []; });

export const contractOf = make => S().franchises.find(f => f.make === make);
export const contractAt = propId => S().franchises.find(f => f.prop === propId && f.state !== 'ended');
export const activeMakes = () => S().franchises.filter(f => f.state === 'open').map(f => f.make);

export function equity() {
  const s = S(), y = G.nowYear();
  return Math.round(s.money + s.props.filter(p => p.own === 'saját').reduce((a, p) => a + (PROPERTIES[p.id].buy || 0), 0) + s.cars.reduce((a, c) => a + value(c, y), 0) - debt());
}

// What the importer checks. Returns a list of {ok, text}.
export function requirements(make, propId) {
  const t = TIERS[tierOf(make)], d = propId && PROPERTIES[propId], p = propId && G.prop(propId);
  const sellers = propId ? staffAt(propId).filter(e => e.sell).length : 0;
  const mechs = propId ? mechsAt(propId).length : 0;
  return [
    { ok: !!(d && d.showroom), text: 'Autószalon (bemutatóterem) kereskedésre alkalmas telephelyen' },
    { ok: !!(p && p.dealer === 'open'), text: 'Kereskedési engedély ezen a telephelyen' },
    { ok: sellers >= t.sales, text: `Legalább ${t.sales} értékesítő ezen a telephelyen (most: ${sellers})` },
    { ok: !!(propId && ready(propId)) && mechs >= t.mechs, text: `Saját szerviz a telephelyen, legalább ${t.mechs} szerelővel (most: ${mechs})` },
    { ok: equity() >= t.equity, text: `Saját tőke legalább ${eur(t.equity)} (most: ${eur(equity())})` },
  ];
}

export function apply(make, propId) {
  if (DIRECT_ONLY.includes(make)) return { err: 'Ez a márka csak közvetlenül, online értékesít, nem szerződik kereskedőkkel.' };
  const f = contractOf(make); if (f && f.state !== 'ended') return { err: 'Ezzel a márkával már tárgyalsz vagy szerződésben vagy.' };
  if (contractAt(propId)) return { err: 'Ezen a telephelyen már másik márka van.' };
  const miss = requirements(make, propId).filter(r => !r.ok);
  if (miss.length) return { err: `Nem teljesül: ${miss.map(r => r.text).join('; ')}.` };
  S().franchises = S().franchises.filter(x => x.make !== make);
  S().franchises.push({ id: newId('f'), make, prop: propId, state: 'review', at: S().t + (21 + Math.floor(R() * 15)) * DAY, sold: 0, yearStart: S().t });
  mail(importer(make), 'Partneri jelentkezés beérkezett', [`Köszönjük, hogy a ${MAKES[make].name} márkakereskedői hálózatához szeretne csatlakozni.`, 'A telephelyet munkatársunk a következő hetekben megtekinti, és megvizsgáljuk a cég pénzügyi helyzetét. A döntésről 3–5 héten belül értesítjük.']);
  return { ok: true };
}

hooks.daily.push(() => {
  const s = S();
  for (const f of s.franchises) {
    const t = TIERS[tierOf(f.make)], name = MAKES[f.make].name;
    if (f.state === 'review' && f.at <= s.t) {
      const miss = requirements(f.make, f.prop).filter(r => !r.ok);
      if (miss.length || R() < 0.15) {
        f.state = 'ended';
        mail(importer(f.make), 'Partneri jelentkezés: elutasítva', ['Sajnálattal értesítjük, hogy jelentkezését most nem tudjuk elfogadni.', miss.length ? `Indok: ${miss.map(r => r.text.toLowerCase()).join('; ')}.` : 'A régióban egyelőre nem bővítjük a hálózatot. Fél év múlva újra jelentkezhet.'], { kind: 'bad' });
      } else {
        f.state = 'offer'; f.at = s.t + 14 * DAY;
        mail(importer(f.make), `Szerződésajánlat: ${name} márkakereskedés`, [
          `Örömmel értesítjük, hogy a ${PROPERTIES[f.prop].name} telephelyen szívesen látnánk ${name} márkakereskedésként.`,
          'A szerződés feltételei:',
          `• Egyszeri partnerdíj: ${eur(t.entry)}`,
          `• Arculati kialakítás (bemutatóterem, homlokzat, reklámpylon, ügyféltér): ${eur(t.fitout)}, ${t.fitDays} nap`,
          `• Havi partnerdíj: ${eur(t.monthly)}`,
          `• Az új autókat a listaár alatt ${(t.discount * 100).toFixed(1).replace('.', ',')}%-kal kapja`,
          `• Minden eladott új autó árából ${(t.royalty * 100).toFixed(0)}% jutalékot kérünk`,
          `• Éves eladási cél: ${t.target} új autó. Ha nagyon elmarad, a szerződést felbonthatjuk.`,
          'Az ajánlat 14 napig érvényes.'],
          { kind: 'offer', data: { fr: f.id }, actions: [{ a: 'frYes', label: `Aláírom (${eur(t.entry + t.fitout)})` }, { a: 'frNo', label: 'Nem kérem' }] });
      }
    }
    if (f.state === 'offer' && f.at <= s.t) { f.state = 'ended'; mail(importer(f.make), 'Az ajánlat lejárt', ['Az ajánlatunkra nem érkezett válasz, ezért azt visszavontuk.']); }
    if (f.state === 'fitout' && f.at <= s.t) {
      f.state = 'open'; f.yearStart = s.t; f.sold = 0;
      mail(importer(f.make), `Megnyílt a ${name} márkakereskedés`, [`Elkészült a ${name} arculat a ${PROPERTIES[f.prop].name} telephelyen. Mostantól rendelhet új autókat a számítógép Márkák alkalmazásában.`, 'Az új autókat a listaáron árulhatja, a vevők jobban bíznak a márkakereskedésben.'], { kind: 'good' });
    }
    if (f.state === 'open' && s.t - f.yearStart >= 365 * DAY) {
      if (f.sold < t.target * 0.6) { f.state = 'ended'; mail(importer(f.make), 'A szerződés felmondása', [`Az elmúlt évben ${f.sold} új autót adott el, a cél ${t.target} volt. A partnerszerződést 30 napos határidővel felmondjuk.`], { kind: 'bad' }); }
      else { mail(importer(f.make), 'Éves értékelés', [`Az elmúlt évben ${f.sold} új autót adott el (cél: ${t.target}). Köszönjük a munkáját!`], { kind: 'good' }); }
      f.yearStart = s.t; f.sold = 0;
    }
  }
  // new car deliveries
  for (const o of [...s.newOrders]) if (o.at <= s.t) {
    const f = s.franchises.find(x => x.id === o.fr), y = G.nowYear();
    const c = generateCar(G.R, y, { model: o.model, year: y, cond: 100 });
    for (const k in c.comps) c.comps[k] = 100;
    c.faults = []; c.km = 5 + Math.floor(R() * 25); c.isNew = true; c.color = o.color || c.color; c.mot = s.t + 4 * 365 * 86400000;
    c.paid = o.cost; c.spent = 0; c.boughtAt = s.t; c.history.push({ t: s.t, text: `Új autó, gyári rendelés (${importer(o.make)})` });
    c.place = { kind: 'prop', id: f ? f.prop : o.prop };
    s.cars.push(c); s.newOrders = s.newOrders.filter(x => x !== o);
    G.log(`Megérkezett az új autó: ${carName(c)}.`, 'good', { open: { car: c.id } });
    G.emit('cars');
  }
});

mailHandlers.frYes = id => {
  const m = getMail(id), f = m && S().franchises.find(x => x.id === m.data.fr);
  if (!f || f.state !== 'offer') { if (m) m.done = true; return { err: 'Ez az ajánlat már nem él.' }; }
  const t = TIERS[tierOf(f.make)];
  if (S().money < t.entry + t.fitout) return { err: `Nincs elég pénzed (${eur(t.entry + t.fitout)}). A bank hitelt adhat.` };
  G.pay(t.entry, `Partnerdíj: ${importer(f.make)}`); G.pay(t.fitout, `Arculati kialakítás: ${MAKES[f.make].name}`);
  f.state = 'fitout'; f.at = S().t + t.fitDays * DAY; m.done = true;
  G.log(`Aláírtad a ${MAKES[f.make].name} partnerszerződést. Az arculat ${fmtDate(f.at)}-ra készül el.`, 'good');
  return { ok: true };
};
mailHandlers.frNo = id => { const m = getMail(id), f = m && S().franchises.find(x => x.id === m.data.fr); if (f) f.state = 'ended'; if (m) m.done = true; return { ok: true }; };

export function quitContract(make) {
  const f = contractOf(make); if (!f || f.state === 'ended') return { err: 'Nincs ilyen szerződésed.' };
  f.state = 'ended';
  mail(importer(make), 'Szerződés megszűnése', ['Tudomásul vettük a felmondását. A már megrendelt autókat leszállítjuk.']);
  return { ok: true };
}

// ---------- ordering new cars ----------
export const orderable = make => MODELS.filter(m => m.make === make && m.to >= G.nowYear() && m.from <= G.nowYear());
export const dealerCost = modelId => { const m = MODEL[modelId]; return Math.round(m.price * (1 - TIERS[tierOf(m.make)].discount) / 10) * 10; };
export function order(modelId, n = 1, color) {
  const m = MODEL[modelId], f = contractOf(m.make);
  if (!f || f.state !== 'open') return { err: 'Ennek a márkának nem vagy a kereskedője.' };
  const pending = S().newOrders.filter(o => o.prop === f.prop).length;
  if (G.freeSlots(f.prop) - pending < n) return { err: 'Nincs elég hely a szalonban az új autóknak.' };
  const cost = dealerCost(modelId) * n;
  if (S().money < cost) return { err: `Nincs elég pénzed (${eur(cost)}).` };
  G.pay(cost, `Új autó rendelése: ${n} db ${MAKES[m.make].name} ${m.name}`);
  for (let i = 0; i < n; i++) S().newOrders.push({ id: newId('n'), fr: f.id, prop: f.prop, make: m.make, model: modelId, cost: dealerCost(modelId), color, at: S().t + (14 + Math.floor(R() * 29)) * DAY });
  G.log(`Megrendelve: ${n} db ${MAKES[m.make].name} ${m.name}. Szállítás 2–6 hét.`, 'good');
  return { ok: true };
}

hooks.sold.push((c, price) => {
  if (!c.isNew) return;
  const f = contractOf(modelOfId(c.model)); if (!f) return;
  const t = TIERS[tierOf(f.make)], fee = Math.round(price * t.royalty);
  G.pay(fee, `Márkajutalék (${(t.royalty * 100).toFixed(0)}%): ${importer(f.make)}`);
  if (f.state === 'open') f.sold++;
});
const modelOfId = id => MODEL[id].make;

hooks.offerMod.push((sale, c, mod) => { if (c.isNew && c.place.kind === 'prop' && contractAt(c.place.id)) { mod.freq *= 2.2; } });

hooks.monthly.push(charge => {
  for (const f of S().franchises) if (f.state === 'open' || f.state === 'fitout') charge(TIERS[tierOf(f.make)].monthly, `Havi partnerdíj: ${importer(f.make)}`);
});
