// Places the player cannot buy, only use: repair shops, tyre shops, scrapyards, parts stores, commercial-vehicle yards.
// h: [opens, closes on weekdays, closes on Saturday (0: closed)]. Sunday is closed everywhere.
// Map units: 1 = 100 m, x east, z south, Deák tér at 0,0.

// Repair shop tiers: price factor, hours factor, booking wait (days, busy-week chance and wait), chance a job goes wrong,
// and what a small shop does not take on.
export const TIERS = {
  kis:     { name: 'Kisebb műhely', price: 0.8, speed: 1.25, wait: 4, busy: [0.25, 8], botch: 0.12, note: 'Olcsó, de lassú, nem vállal mindent, és néha nem sikerül rendesen a javítás.' },
  kozepes: { name: 'Közepes szerviz', price: 1.0, speed: 1.0, wait: 3, busy: [0.2, 7], botch: 0.04, note: 'Megbízható, átlagos árak és várakozás.' },
  nagy:    { name: 'Nagy, profi szerviz', price: 1.35, speed: 0.75, wait: 1, busy: [0.15, 2], botch: 0, note: 'Drága, de gyorsan fogad, gyorsan és hibátlanul dolgozik, mindent megcsinál.' },
};
// Faults a small shop does not take on (engine and gearbox swaps, heavy body work, airbags, chassis).
export const SMALL_NO = ['hengerfej', 'motorhiba', 'valtohiba', 'automata', 'hibridakku', 'legzsak', 'eleje2', 'eleje3', 'hatul2', 'hatul3', 'oldal2', 'oldal3', 'alvaz', 'futoser', 'turbo'];
export const SMALL_NO_COMP = ['motor', 'valto'];

export const TYPES = {
  szerviz:   { name: 'Autószerviz', glyph: 'wrench', col: '#b4472a' },
  gumis:     { name: 'Gumiszerviz', glyph: 'tyre', col: '#4b5563' },
  bonto:     { name: 'Autóbontó', glyph: 'scrap', col: '#7c5a2b' },
  alkatresz: { name: 'Autóalkatrész-bolt', glyph: 'parts', col: '#1f6fb2' },
  haszon:    { name: 'Haszonjármű-értékesítés és -bérlés', glyph: 'truck', col: '#2e7d32' },
  vizsga:    { name: 'Műszaki vizsgaállomás', glyph: 'check', col: '#6a4c93' },
  kozmetika: { name: 'Autókozmetika', glyph: 'sparkle', col: '#0e8f9a' },
  aukcio:    { name: 'Autóaukció', glyph: 'gavel', col: '#a8323e' },
};
// The weekly auction: day of week (3: Wednesday) and hour.
export const AUCTION_DAY = 3, AUCTION_HOUR = 10;

const BP = [
  // repair shops
  { id: 'kovacs', type: 'szerviz', tier: 'kozepes', name: 'Kovács és Fia Autójavító', d: 'XIV.', x: 37.4, z: -14.0, street: 'Szugló utca', h: [8, 17, 12] },
  { id: 'szerviz-xi', type: 'szerviz', tier: 'nagy', name: 'Prémium Autószerviz Zrt.', d: 'XI.', x: -14.2, z: 36.5, street: 'Hengermalom út', h: [7, 19, 14] },
  { id: 'szerviz-iv', type: 'szerviz', tier: 'nagy', name: 'Újpest Autócentrum Szerviz', d: 'IV.', x: 24.6, z: -80.2, street: 'Váci út', h: [7, 18, 13] },
  { id: 'szerviz-iii', type: 'szerviz', tier: 'kozepes', name: 'Óbudai Autójavító Kft.', d: 'III.', x: -24.8, z: -69.5, street: 'Bécsi út', h: [7, 17, 12] },
  { id: 'szerviz-xxi', type: 'szerviz', tier: 'kis', name: 'Csepeli Autójavító Bt.', d: 'XXI.', x: 12.4, z: 78.2, street: 'Kossuth Lajos utca', h: [8, 16, 0] },
  { id: 'szerviz-xix', type: 'szerviz', tier: 'kis', name: 'Pityu Autószerelő Műhelye', d: 'XIX.', x: 62.0, z: 55.3, street: 'Üllői út', h: [8, 16, 12] },
  // tyre shops
  { id: 'gumi-xiii', type: 'gumis', name: 'Gumi Expressz', d: 'XIII.', x: 16.4, z: -40.1, street: 'Fáy utca', h: [8, 18, 13] },
  { id: 'gumi-xi', type: 'gumis', name: 'Kelenföldi Gumiszerviz', d: 'XI.', x: -22.3, z: 50.4, street: 'Fehérvári út', h: [8, 17, 12] },
  { id: 'gumi-x', type: 'gumis', name: 'Kőbányai Gumicentrum', d: 'X.', x: 55.2, z: 12.3, street: 'Kőbányai út', h: [7, 18, 14] },
  { id: 'gumi-xviii', type: 'gumis', name: 'Lőrinci Gumiszerviz', d: 'XVIII.', x: 95.4, z: 55.0, street: 'Gyömrői út', h: [8, 17, 12] },
  // scrapyards
  { id: 'bonto-xvii', type: 'bonto', name: 'Rákosmenti Autóbontó', d: 'XVII.', x: 150.2, z: 40.6, street: 'Pesti út', h: [7, 16, 12], pay: 0.55 },
  { id: 'bonto-xxiii', type: 'bonto', name: 'Soroksári Autóbontó és Vastelep', d: 'XXIII.', x: 75.1, z: 125.3, street: 'Haraszti út', h: [8, 16, 12], pay: 0.5 },
  { id: 'bonto-xv', type: 'bonto', name: 'Palotai Bontó és Használt Alkatrész', d: 'XV.', x: 75.4, z: -60.2, street: 'Szentmihályi út', h: [7, 17, 0], pay: 0.45 },
  // parts stores
  { id: 'alk-viii', type: 'alkatresz', name: 'AutóPont Alkatrész', d: 'VIII.', x: 30.2, z: 15.1, street: 'Könyves Kálmán körút', h: [7, 19, 14], price: 1.0, deliver: 15 },
  { id: 'alk-iii', type: 'alkatresz', name: 'Motorház Alkatrészbolt', d: 'III.', x: -15.3, z: -60.4, street: 'Szentendrei út', h: [8, 18, 13], price: 0.95, deliver: 20 },
  { id: 'alk-xiv', type: 'alkatresz', name: 'Alkatrész Center Zugló', d: 'XIV.', x: 50.3, z: -25.2, street: 'Hungária körút', h: [7, 18, 13], price: 1.04, deliver: 10 },
  // commercial vehicles
  { id: 'haszon-x', type: 'haszon', name: 'Pest Haszonjármű Centrum', d: 'X.', x: 95.0, z: 1.2, street: 'Jászberényi út', h: [8, 17, 12] },
  { id: 'haszon-xx', type: 'haszon', name: 'Kisteher-Bérlő Kft.', d: 'XX.', x: 50.4, z: 80.1, street: 'Határ út', h: [7, 18, 12] },
  // technical inspection stations
  { id: 'vizsga-xi', type: 'vizsga', name: 'Budafoki Vizsgaállomás', d: 'XI.', x: -8.6, z: 58.2, street: 'Budafoki út', h: [7, 17, 12] },
  { id: 'vizsga-xiv', type: 'vizsga', name: 'Zuglói Műszaki Vizsgaközpont', d: 'XIV.', x: 66.1, z: -38.4, street: 'Mogyoródi út', h: [7, 18, 0] },
  { id: 'vizsga-iv', type: 'vizsga', name: 'Megyeri Vizsgabázis', d: 'IV.', x: 30.3, z: -95.6, street: 'Megyeri út', h: [8, 17, 12] },
  // detailing
  { id: 'kozm-ii', type: 'kozmetika', name: 'Fényes Autókozmetika', d: 'II.', x: -31.4, z: -24.8, street: 'Szilágyi Erzsébet fasor', h: [8, 18, 14] },
  { id: 'kozm-ix', type: 'kozmetika', name: 'Ferencvárosi Autóápoló Stúdió', d: 'IX.', x: 26.2, z: 31.5, street: 'Soroksári út', h: [8, 19, 15] },
  { id: 'kozm-xiii', type: 'kozmetika', name: 'Polír Pont', d: 'XIII.', x: 9.1, z: -52.3, street: 'Váci út', h: [9, 18, 13] },
  // auction
  { id: 'aukcio-xviii', type: 'aukcio', name: 'Pesti Autóaukció', d: 'XVIII.', x: 121.5, z: 68.4, street: 'Gyömrői út', h: [8, 17, 0] },
];

// The bigger towns: centre and a few main roads; shops are spread around the centre.
const TOWNS = [
  { town: 'Debrecen', pre: 'Cívis', x: 1933.9, z: -37.5, big: true, roads: ['Kishegyesi út', 'Böszörményi út', 'Mikepércsi út'] },
  { town: 'Győr', pre: 'Rába', x: -1068.2, z: -205.6, big: true, roads: ['Mészáros Lőrinc utca', 'Fehérvári út', 'Szentiváni út'] },
  { town: 'Szeged', pre: 'Tisza', x: 822.8, z: 1373.9, big: true, roads: ['Dorozsmai út', 'Budapesti út', 'Bajai út'] },
  { town: 'Miskolc', pre: 'Avas', x: 1305.2, z: -669.4, big: true, roads: ['Szentpéteri kapu', 'Zsolcai kapu', 'Pesti út'] },
  { town: 'Pécs', pre: 'Mecsek', x: -621.7, z: 1570.8, big: true, roads: ['Megyeri út', 'Siklósi út', 'Budai külváros'] },
  { town: 'Eger', pre: 'Bükk', x: 992.6, z: -443.8, roads: ['Kistályai út', 'Rákóczi út'] },
  { town: 'Kecskemét', pre: 'Hírös', x: 479.6, z: 652.1, roads: ['Izsáki út', 'Kiskőrösi út'] },
  { town: 'Székesfehérvár', pre: 'Alba', x: -484.2, z: 338.8, roads: ['Berényi út', 'Balatoni út'] },
  { town: 'Nyíregyháza', pre: 'Nyírség', x: 2002.3, z: -506.6, roads: ['Debreceni út', 'Tokaji út'] },
];
const OFF = [[12, 6], [-10, 9], [8, -12], [-14, -6], [4, 15], [-6, -14], [15, -4], [-17, 3], [3, -18], [18, 11], [-9, 17]];
function townVenues() {
  const out = [];
  for (const t of TOWNS) {
    const key = t.town.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s/g, '');
    let k = 0;
    const add = (type, name, extra) => { const [dx, dz] = OFF[k % OFF.length]; out.push({ id: `${type}-${key}-${k}`, type, name, town: t.town, x: +(t.x + dx).toFixed(1), z: +(t.z + dz).toFixed(1), street: t.roads[k % t.roads.length], ...extra }); k++; };
    if (t.big) {
      add('szerviz', `${t.pre} Prémium Autószerviz`, { tier: 'nagy', h: [7, 18, 13] });
      add('szerviz', `${t.pre} Autójavító Bt.`, { tier: 'kis', h: [8, 16, 0] });
      add('gumis', `${t.pre} Gumiszerviz`, { h: [8, 17, 12] });
      add('gumis', `Gumi-Pont ${t.town}`, { h: [7, 18, 13] });
    } else {
      add('szerviz', `${t.pre} Autószerviz Kft.`, { tier: 'kozepes', h: [7, 17, 12] });
      add('gumis', `${t.pre} Gumiszerviz`, { h: [8, 17, 12] });
    }
    add('alkatresz', `AutóPont Alkatrész ${t.town}`, { h: [7, 18, 13], price: 1.02, deliver: 15 });
    add('vizsga', `${t.pre} Vizsgaállomás`, { h: [7, 17, 12] });
    add('kozmetika', `${t.pre} Autókozmetika`, { h: [8, 18, 13] });
    if (t.town === 'Győr') add('aukcio', 'Nyugat-dunántúli Autóaukció', { h: [8, 17, 0] });
  }
  return out;
}

export const VENUES = Object.fromEntries([...BP, ...townVenues()].map(v => [v.id, v]));
for (const v of Object.values(VENUES)) { v.locShort = v.town || `${v.d} ker.`; }

// ---------- opening hours ----------
const hm = t => { const d = new Date(t); return { dow: d.getDay(), h: d.getHours() + d.getMinutes() / 60 }; };
export const closesAt = (v, dow) => dow === 0 ? 0 : dow === 6 ? v.h[2] : v.h[1];
export function isOpen(v, t) { const { dow, h } = hm(t), c = closesAt(v, dow); return !!c && h >= v.h[0] && h < c; }
// The next moment it opens (or t itself if open).
export function nextOpen(v, t) {
  if (isOpen(v, t)) return t;
  const d = new Date(t);
  for (let i = 0; i < 8; i++) {
    const c = closesAt(v, d.getDay()), h = d.getHours() + d.getMinutes() / 60;
    if (c && h < v.h[0]) { d.setHours(v.h[0], 0, 0, 0); return d.getTime(); }
    d.setDate(d.getDate() + 1); d.setHours(0, 0, 0, 0);
  }
  return t;
}
export const hoursText = v => `H–P ${v.h[0]}–${v.h[1]}${v.h[2] ? `, Szo ${v.h[0]}–${v.h[2]}` : ', Szo zárva'}, V zárva`;
// Work time: adds working hours within the opening hours.
export function addOpenHours(v, t, hours) {
  let left = hours * 60, cur = t;
  for (let guard = 0; left > 0 && guard < 400; guard++) {
    if (isOpen(v, cur)) {
      const d = new Date(cur), close = new Date(cur); close.setHours(closesAt(v, d.getDay()), 0, 0, 0);
      const use = Math.min((close - cur) / 60000, left); cur += use * 60000; left -= use;
    } else cur = nextOpen(v, cur + 1);
  }
  return cur;
}
