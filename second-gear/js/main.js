// Boot sequence, menus, HUD, side panel and the game loop.
import { genLabel, bodyOf } from './data/gens.js';
import * as G from './sim/game.js';
import { PROPERTIES, SHOP, DIFFICULTIES, SPEEDS, BASE_RATE, LIVING_COST, CAR_FEE, AD_FEE, eur, fmtDate } from './sim/game.js';
import { MODEL, MAKES, COMPONENTS, FAULT } from './data/catalog.js';
import { rustOf, rustLabel, RUST_MOT, carName, overall, condLabel, value, knownFaults, faultName, modelOf, damageKind, drivable } from './sim/cars.js';
import { DISTRICT, MODES, setRoadNet, setCountryNet } from './sim/world.js';

// Map data (OpenStreetMap): the sim routes on the road network, the view draws the city from it.
const mapBase = new URL('../assets/map/', import.meta.url).href;
const GEO = Promise.all(['base.json', 'roads.json', 'bld/index.json'].map(f => fetch(mapBase + f).then(r => { if (!r.ok) throw new Error(f); return r.json(); })))
  .then(async ([base, roads, bld]) => {
    setRoadNet(roads, base.districts);
    // Whole of Hungary: border, towns, the national road network.
    const hu = await Promise.all(['hu/hu.json', 'hu/roads.json', 'hu/index.json'].map(f => fetch(mapBase + f).then(r => { if (!r.ok) throw new Error(f); return r.json(); })))
      .then(([h, r, i]) => { setCountryNet(r, h.places); return { hu: h, roads: r, index: i }; })
      .catch(e => { console.error('Országtérkép nem tölthető be', e); return null; });
    return { base, roads, bld, hu };
  })
  .catch(e => { console.error('Térképadat nem tölthető be', e); return null; });
const withGeo = fn => async () => { const b = document.activeElement; if (b && b.tagName === 'BUTTON') b.disabled = true; await GEO; if (b && b.tagName === 'BUTTON') b.disabled = false; fn(); };
import * as B from './sim/biz.js';
import * as SV from './sim/service.js';
import * as FR from './sim/franchise.js';
import * as X from './sim/extras.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const km = n => `${Math.round(n).toLocaleString('hu-HU')} km`;
const DAYS = ['vasárnap', 'hétfő', 'kedd', 'szerda', 'csütörtök', 'péntek', 'szombat'];

// ---------- Boot: studio ident, then title ----------
{
  const ident = $('ident'), title = $('title');
  let shown = false;
  const showTitle = () => { if (shown) return; shown = true; ident.classList.add('hide'); title.classList.remove('hide'); setTimeout(() => { ident.classList.add('gone'); $('newGame').focus({ preventScroll: true }); }, 800); };
  setTimeout(showTitle, 3600);
  ident.addEventListener('click', showTitle);
  addEventListener('keydown', showTitle, { once: true });
  if (G.hasSave()) $('cont').disabled = false;
}

// ---------- New game setup ----------
let diffSel = null;
{
  const info = {
    hard: ['2 000 €', ['Egy 25 éves autó, amivel jársz (el is adhatod)', 'Albérlet a VIII. kerületben, utcai parkolás 2 autónak', 'Nincs garázs, nincs telephely']],
    medium: ['6 000 €', ['Egy 10–15 éves autó', 'Bérelt garázs 2 autónak a XIII. kerületben (300 €/hó)']],
    easy: ['20 000 €', ['Egy 3 éves autó', 'Bérelt kis telephely a X. kerületben, 5 autónak (2 000 €/hó)', 'A telephelyen már áll egy 10 éves autó', 'A telephely engedélyekkel kereskedéssé alakítható']],
  };
  $('diffs').innerHTML = Object.entries(DIFFICULTIES).map(([k, d]) => `<button class="dcard ${k}" data-d="${k}"><h3>${d.name}</h3><div class="m">${info[k][0]}</div><ul>${info[k][1].map(x => `<li>${x}</li>`).join('')}<li>Megélhetés: ${LIVING_COST} €/hó</li></ul></button>`).join('');
  $('diffs').addEventListener('click', e => { const b = e.target.closest('.dcard'); if (!b) return; diffSel = b.dataset.d; document.querySelectorAll('.dcard').forEach(x => x.classList.toggle('sel', x === b)); $('start').disabled = false; });
  $('newGame').addEventListener('click', () => { $('titleMain').classList.add('gone'); $('setup').classList.remove('gone'); $('company').focus(); });
  $('backTitle').addEventListener('click', () => { $('setup').classList.add('gone'); $('titleMain').classList.remove('gone'); });
  $('start').addEventListener('click', withGeo(() => {
    if (!diffSel) return;
    if (G.hasSave()) { confirmDlg('Új játék', 'A korábbi mentésed felülíródik. Biztosan új játékot kezdesz?', 'Új játék', () => { G.newGame(diffSel, $('company').value.trim()); enterGame(); }); return; }
    G.newGame(diffSel, $('company').value.trim()); enterGame();
  }));
  $('cont').addEventListener('click', withGeo(() => { if (G.load()) enterGame(); else $('note').textContent = 'A mentés nem tölthető be.'; }));
}

// ---------- In game ----------
let M = null, C = null; // 3D view modules, loaded on demand
const ui = { tab: 'market', view: null, f: newFilter(), dirty: true, lastMin: -1, sheetMin: false };
const TABS = [['market', 'Piac'], ['cars', 'Autóim'], ['staff', 'Csapat'], ['props', 'Ingatlanok'], ['places', 'Helyek'], ['money', 'Pénzügyek'], ['log', 'Napló']];

async function enterGame() {
  $('title').classList.add('hide');
  setTimeout(() => $('title').classList.add('gone'), 800);
  $('game').classList.remove('gone');
  if (!M) {
    [M, C] = await Promise.all([import('./view/view.js'), import('./view/cars3d.js')]);
    M.initMap($('map'), $('labels'), pick => {
      if (pick.pc) openPC('mail');
      else if (pick.car) open({ car: pick.car }, 'cars');
      else if (pick.listing) open({ listing: pick.listing }, 'market');
      else if (pick.prop) open({ prop: pick.prop }, 'props');
      else if (pick.venue) open({ venue: pick.venue }, 'places');
    }, await GEO);
    M.onUserMove(() => { if (ui.mode === 'local') panelAway(true); });
    requestAnimationFrame(loop);
  }
  const p = G.playerPos(); M.focus(p.x, p.z, 45);
  ui.wasTrip = null; syncPlace();
  ui.tab = 'market'; ui.view = null; ui.dirty = true;
  renderSpeed();
}

G.on((type, d) => {
  ui.dirty = true;
  if (type === 'log') { toast(d.text, d.kind, d.open); if (d.kind === 'mail') renderPcBtn(); }
  if (type === 'over') gameOver();
  if (type === 'arrive' && d && d.kind === 'listing') open({ listing: d.id }, 'market');
});

// ---------- Place / map view ----------
// The local scene of where the player is: the rented room, a garage, a lot, a seller's street or the workshop.
function placeSpec() {
  const S = G.S, pv = ui.preview, at = pv ? pv.at : S.player.at, y = G.nowYear();
  const ck = cs => cs.map(c => `${c.id}${c.color}${c.comps.karossz}.${c.comps.gumi}${c.detailed ? 'd' : ''}`).join();
  if (!pv && S.player.task && S.player.task.type === 'trip') return null;
  if (at.kind === 'prop') {
    const d = PROPERTIES[at.id], p = G.prop(at.id) || {};
    const kind = d.kind === 'utca' ? 'home' : d.kind === 'garázs' ? 'garage' : d.kind === 'műhely' ? 'workshop' : d.kind === 'szalon' ? 'showroom' : 'lot';
    // the player's own everyday car stands apart (by the office, in front of the garage, in the staff car park)
    const pc = kind !== 'home' && G.personalCar(), ownCar = pc && pc.place.kind === 'prop' && pc.place.id === at.id ? pc : null;
    const cars = S.cars.filter(c => c.place.kind === 'prop' && c.place.id === at.id && c !== ownCar);
    const fr = FR.contractAt(at.id), brand = fr && fr.state === 'open' ? MAKES[fr.make].name : '';
    const bays = G.baysOf(at.id);
    if (bays) cars.unshift(...S.cars.filter(c => c.place.kind === 'shop' && c.place.ws === at.id));
    const spec = { kind, place: at.id, bays, look: d.look, display: d.display || 0, officeType: p.officeType || '', brand, brandKey: fr && fr.state === 'open' ? fr.make : '', repairN: cars.filter(c => c.place.kind === 'shop').length, equip: Object.keys(p.equip || {}).join(), street: d.street, seed: at.id.length * 31 + d.slots, slots: d.slots, office: p.office || 0, builtOffice: !!p.officeType && p.officeType !== 'konténer', dealer: p.dealer || '', company: G.prop(at.id) ? S.company : (d.occupant || (d.market && G.marketOf(at.id) && G.marketOf(at.id).mode === 'eladó' ? 'Eladó' : 'Kiadó')), cars, ownCar, mine: !!G.prop(at.id), staffN: (S.staff || []).length, nowYear: y };
    return [spec, `${kind}|${at.id}|${spec.office}|${spec.officeType}|${bays}|${spec.dealer}|${brand}|${spec.equip}|${ck(cars)}|${ownCar ? ck([ownCar]) : ''}|${spec.staffN}`];
  }
  if (at.kind === 'listing') {
    const l = at.id && G.listing(at.id), own = pv ? null : S.cars.find(c => c.place.kind === 'player');
    const seed = Math.abs(Math.round((at.x || 0) * 7 + (at.z || 0) * 13));
    const dId = at.dealer || (l && l.seller.dealerId) || null;
    const stock = dId ? [l, ...G.dealerStock(dId).filter(x => x !== l)].filter(Boolean).map(x => ({ car: x.car, id: x.id })) : null;
    if (dId) return [{ kind: 'seller', place: 'd' + dId, stock, seed: +dId.slice(1) * 37 + 11, nowYear: y, ownCar: own, dealerName: G.dealerById(dId).name, street: l && l.street }, `dealer|${dId}|${stock.map(x => x.id + ck([x.car])).join()}|${own ? ck([own]) : ''}`];
    return [{ kind: 'seller', place: 'l' + at.id, car: l ? l.car : null, listingId: at.id, ownCar: own, seed, nowYear: y, street: l && l.street, dealerName: l && l.seller.dealer ? l.seller.name : null, urban: !!(l && (['V.', 'VI.', 'VII.', 'VIII.', 'IX.', 'XIII.', 'I.'].includes(l.district) || (l.town && l.townPop > 60000 && (l.x * 7 + l.z) % 3 < 1.6))) }, `seller|${at.id}|${l ? ck([l.car]) : ''}|${own ? ck([own]) : ''}`];
  }
  if (at.kind === 'venue') {
    const v = G.VENUES[at.id], cars = S.cars.filter(c => c.place.kind === 'shop' && c.place.venue === at.id), ownCar = pv ? null : S.cars.find(c => c.place.kind === 'player');
    const look = { szerviz: { style: { kis: 'old', kozepes: 'hall', nagy: 'modern' }[v.tier], bays: { kis: 2, kozepes: 3, nagy: 5 }[v.tier], sub: v.tier === 'nagy' ? 'Szerviz · Diagnosztika · Karosszéria' : 'Autójavító · Szerviz', wall: v.tier === 'nagy' ? '#e4e6e9' : '#d9cdb8' },
      gumis: { style: 'tyre', bays: 2, sub: 'Gumiszerviz · Centírozás', wall: '#d8d4cc', tyres: true }, alkatresz: { style: 'store', bays: 1, sub: 'Autóalkatrész · Olaj · Akkumulátor', wall: '#e7e1d6' },
      bonto: { style: 'scrap', bays: 2, sub: 'Autóbontó · Használt alkatrész', wall: '#bfb6a6', wrecks: true }, haszon: { style: 'hall', bays: 3, sub: 'Haszonjármű · Értékesítés · Bérlés', wall: '#dfe3e6' },
      vizsga: { style: 'inspect', bays: 2, sub: 'Műszaki vizsga · Eredetiségvizsgálat', wall: '#e2e5ea' }, kozmetika: { style: 'wash', bays: 2, sub: 'Autókozmetika · Polírozás · Kárpittisztítás', wall: '#eef0f2' },
      aukcio: { style: 'auction', bays: 4, sub: 'Autóaukció · Flotta- és lízingautók', wall: '#d6d9de' } }[v.type];
    if (v.type === 'aukcio') cars.push(...X.auctionOf(v.id).lots.slice(0, 4).map(l => l.car));
    return [{ kind: 'shop', place: 'v' + at.id, sign: v.name, ...look, cars, ownCar, seed: at.id.length * 13 + Math.round(v.x), nowYear: y }, `venue|${at.id}|${ck(cars)}|${ownCar ? ck([ownCar]) : ''}`];
  }
  if (at.kind === 'shop') {
    const cars = S.cars.filter(c => c.place.kind === 'shop' && !c.place.ws), ownCar = S.cars.find(c => c.place.kind === 'player');
    return [{ kind: 'shop', place: 'shop', style: 'old', cars, ownCar, nowYear: y }, `shop|${ck(cars)}|${ownCar ? ck([ownCar]) : ''}`];
  }
  return null;
}
const onTrip = () => !!(G.S.player.task && G.S.player.task.type === 'trip');
function setView(m) {
  M.setMode(m); ui.mode = m = M.getMode();
  const can3d = !!ui.preview || !onTrip();
  for (const b of $('viewSeg').children) { const on = b.dataset.v === m; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
  const b3 = $('viewSeg').querySelector('[data-v=local]');
  b3.disabled = !can3d; b3.title = can3d ? (ui.preview ? 'A megtekintett hely 3D nézete' : 'A helyszín 3D nézete') : 'Úton vagy: a helyszín 3D nézete megérkezéskor nyílik. Más helyet a „Megtekintés” gombbal nézhetsz meg.';
  const hb = $('homeBtn'); hb.title = hb.ariaLabel = m === 'local' ? 'Alapnézet' : 'Hol vagyok?';
  document.body.classList.toggle('local', m === 'local');
  ui.statusHtml = null; renderStatus();
}
// Look at a place in 3D without going there: a salon for sale, a lot, a service, a seller's street.
// The car to mark in the 3D view: the one open in the panel, or else the seller's car on the street being visited or looked at.
function viewedPick() {
  const v = ui.view || {}, at = ui.preview ? ui.preview.at : G.S.player.at;
  if (v.listing) return { listing: v.listing };
  return at.kind === 'listing' && at.id && !at.dealer ? { listing: at.id } : null;
}
function findViewed() {
  if (ui.mode === 'local') { M.focusPick(); panelAway(true); return; }
  const p = viewedPick(), l = p && p.listing && G.listing(p.listing); if (l) M.focus(l.x, l.z, 22);
}
function previewPlace(kind, id) {
  const d = kind === 'prop' ? PROPERTIES[id] : kind === 'venue' ? G.VENUES[id] : G.listing(id);
  if (!d) return;
  const at = kind === 'listing' ? { kind, id, x: d.x, z: d.z } : { kind, id };
  const mine = G.S.player.at;
  if (!onTrip() && mine.kind === kind && mine.id === id) { ui.preview = null; syncPlace(); setView('local'); panelAway(true); return; }
  ui.preview = { at, kind, id, name: kind === 'listing' ? carName(d.car) + ' · ' + (d.town || d.district + ' kerület') : d.name };
  const ps = placeSpec(); if (!ps) { ui.preview = null; return; }
  M.setLocal(ps[0], ps[1]); setView('local'); panelAway(true);
}
function endPreview() {
  if (!ui.preview) return;
  ui.preview = null; ui.statusHtml = null;
  const ps = placeSpec(); if (ps) M.setLocal(ps[0], ps[1]);
  if (onTrip()) { setView('map'); focusTrip(); } else setView('local');
}
// Long trips: show the whole route; short ones: zoom to the player.
function focusTrip() {
  const t = G.S.player.task, p = G.playerPos();
  if (!t || !t.pts || t.pts.length < 2) { M.focus(p.x, p.z, 45); return; }
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (const q of t.pts) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); }
  // the side panel covers the right of the map on wide screens
  const el = $('map'), pr = $('panel').getBoundingClientRect(), side = pr.left > innerWidth * 0.4 ? innerWidth - pr.left : 0;
  const w = Math.max(300, el.clientWidth - side - 120), h = Math.max(240, el.clientHeight - 160);
  const mpp = Math.max((x1 - x0) * 100 / w, (z1 - z0) * 100 / h);
  if (mpp < 3.2) { M.focus(p.x, p.z, 45); return; }
  M.focus((x0 + x1) / 2 + side / 2 * mpp / 100, (z0 + z1) / 2, mpp * 14);
}
function syncPlace() {
  const trip = onTrip();
  if (trip !== ui.wasTrip && ui.wasTrip != null) ui.preview = null; // setting off or arriving ends a preview
  const ps = placeSpec(); if (ps) M.setLocal(ps[0], ps[1]);
  if (trip !== ui.wasTrip) {
    if (trip) { setView('map'); focusTrip(); }
    else setView('local');
    ui.wasTrip = trip;
  }
}
$('viewSeg').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled || b.dataset.v === ui.mode) return;
  if (b.dataset.v === 'local') { setView('local'); panelAway(true); }
  else { setView('map'); const p = ui.preview ? ui.preview.at : null, q = p && p.x == null ? (p.kind === 'prop' ? PROPERTIES[p.id] : G.VENUES[p.id]) : p; const f = q || G.playerPos(); M.focus(f.x, f.z, q ? 30 : 45); }
});
// Zoom, move and turn buttons (and keys) for both the map and the 3D view.
function ctl(c) {
  if (!M) return;
  if (!M.nudge(c)) { const p = G.playerPos(); M.focus(p.x, p.z, 35); }
}
$('ctl').addEventListener('click', e => { const b = e.target.closest('button'); if (b) ctl(b.dataset.c); });
// On short phone screens only zoom and "where am I" fit between the top bar and the panel.
function fitCtl() {
  if (innerWidth > 820) { document.body.classList.remove('ctlc'); return; }
  const free = $('panel').getBoundingClientRect().top - document.querySelector('.hud').getBoundingClientRect().bottom;
  document.body.classList.toggle('ctlc', free < 270);
}

// Car photos: <img data-pk> placeholders get their picture once the studio has rendered it.
const photoCars = new Map();
function pimg(car, cls = 'thumb') {
  if (!C) return '';
  const key = C.photoKey(car); photoCars.set(key, car); C.photo(car);
  return `<img class="${cls}" data-pk="${esc(key)}" alt="">`;
}
function fillPhotos() {
  for (const im of document.querySelectorAll('img[data-pk]:not([src])')) { const car = photoCars.get(im.dataset.pk); const url = car && C.photo(car); if (url) im.src = url; }
}

// Phone layout: the panel is a bottom sheet. Drag its grip to any height, tap it to fold it down to the tabs or open it again.
const PH_MIN = 72, phMax = () => innerHeight - 150, phDef = () => Math.min(innerHeight * 0.46, 400);
let phLast = null;
function setPH(px, keep = true) {
  px = Math.round(Math.max(PH_MIN, Math.min(phMax(), px)));
  document.documentElement.style.setProperty('--ph', px + 'px');
  const min = px <= PH_MIN + 6; $('panel').classList.toggle('min', min);
  if (!min) phLast = px;
  if (keep) try { localStorage.setItem('sg-ph', px); } catch (e) { /* storage may be unavailable */ }
}
const panelH = () => $('panel').getBoundingClientRect().height;
function togglePanel() { setPH(panelH() <= PH_MIN + 6 ? (phLast || phDef()) : PH_MIN); }
function unminPanel() { panelAway(false); }
// Move the panel out of the way of the 3D view: down to its tabs on phones, off to the right on wider screens.
function panelAway(on) {
  if (innerWidth <= 820) {
    if (on && panelH() > PH_MIN + 6) setPH(PH_MIN, false);
    else if (!on && panelH() <= PH_MIN + 6) setPH(phLast || phDef());
    return;
  }
  $('panel').classList.toggle('away', on); document.body.classList.toggle('paway', on);
  const b = $('phide'); b.textContent = on ? '‹' : '›'; b.title = b.ariaLabel = on ? 'Panel megnyitása' : 'Panel elrejtése';
}
$('phide').addEventListener('click', () => panelAway(!$('panel').classList.contains('away')));
(() => {
  const g = $('grip'); let y0 = null, h0 = 0, moved = false;
  g.addEventListener('pointerdown', e => { y0 = e.clientY; h0 = panelH(); moved = false; g.setPointerCapture(e.pointerId); $('panel').classList.add('drag'); });
  g.addEventListener('pointermove', e => { if (y0 == null) return; const d = y0 - e.clientY; if (Math.abs(d) > 6) moved = true; if (moved) setPH(h0 + d, false); });
  const end = () => { if (y0 == null) return; y0 = null; $('panel').classList.remove('drag'); if (moved) setPH(panelH()); else togglePanel(); };
  g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
  g.addEventListener('keydown', e => { if (e.key === 'ArrowUp') setPH(panelH() + 60); if (e.key === 'ArrowDown') setPH(panelH() - 60); });
  try { const v = +localStorage.getItem('sg-ph'); if (v) setPH(v, false); } catch (e) { /* storage may be unavailable */ }
  addEventListener('resize', () => { const h = panelH(); if (innerWidth <= 820 && h > 0) setPH(h, false); });
})();
function open(view, tab) { ui.view = view; if (tab) ui.tab = tab; ui.dirty = true; unminPanel(); renderPanel(true); }

// ---------- HUD ----------
function renderSpeed() {
  const S = G.S;
  $('speed').innerHTML = SPEEDS.map(s => `<button data-s="${s}" class="${S.speed === s ? 'on' : ''}" aria-pressed="${S.speed === s}" title="${s ? s + '× sebesség' : 'Szünet'}">${s ? s + '×' : '❚❚'}</button>`).join('');
}
$('speed').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; G.S.speed = +b.dataset.s; renderSpeed(); });
addEventListener('keydown', e => {
  if (!G.S || $('game').classList.contains('gone') || e.target.matches('input,select,textarea')) return;
  if (e.code === 'Space') { e.preventDefault(); G.S.speed = G.S.speed ? 0 : (ui.prevSpeed || 1); if (G.S.speed) ui.prevSpeed = G.S.speed; renderSpeed(); }
  const k = { Digit1: 1, Digit2: 2, Digit3: 5, Digit4: 10 }[e.code]; if (k) { G.S.speed = k; ui.prevSpeed = k; renderSpeed(); }
  if (document.querySelector('#modalRoot .modal') || e.ctrlKey || e.metaKey || e.altKey) return;
  const c = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', Equal: 'in', NumpadAdd: 'in', Minus: 'out', NumpadSubtract: 'out', KeyQ: 'rl', KeyE: 'rr', KeyH: 'home' }[e.code];
  if (c && !e.target.closest('.panel,.grip')) { e.preventDefault(); if ((c === 'rl' || c === 'rr') && ui.mode !== 'local') return; ctl(c); }
  if (e.code === 'KeyM' && !e.target.closest('.panel')) $('viewSeg').querySelector(`[data-v=${ui.mode === 'map' ? 'local' : 'map'}]`).click();
  if (e.code === 'Escape' && ui.preview) endPreview();
  if (e.code === 'KeyF' && !e.target.closest('.panel')) findViewed();
});

function renderHud() {
  const S = G.S, d = new Date(S.t);
  $('hCo').textContent = S.company;
  $('hDiff').textContent = `${DIFFICULTIES[S.diff].name} · Budapest`;
  $('hTime').textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  $('hDate').textContent = `${d.getFullYear()}. ${d.toLocaleDateString('hu-HU', { month: 'long', day: 'numeric' })}, ${DAYS[d.getDay()]}`;
  $('hMoney').textContent = eur(S.money);
  $('hMoney').classList.toggle('neg', S.money < 0);
}

function renderStatus() {
  const S = G.S, t = S.player.task;
  let html;
  if (ui.preview && ui.mode === 'local') {
    html = `<div class="chip">Megtekintés: <b>${esc(ui.preview.name)}</b></div><button class="btn sm" id="pvEnd">${t && t.type === 'trip' ? 'Vissza az útvonalhoz' : 'Vissza oda, ahol vagy'}</button>`;
  } else if (t && t.type === 'trip') {
    const left = Math.max(0, Math.round((t.end - S.t) / 60000));
    html = `<div class="chip">Úton ${t.mode === 'bkv' ? 'BKV-val' : t.mode === 'taxi' ? 'taxival' : 'autóval'}${t.bridge ? ' a ' + esc(t.bridge) + 'on át' : ''} · érkezés <b>${left} perc</b> múlva</div>`;
  } else if (t) {
    html = `<div class="chip">${esc(t.label)} · kész: <b>${fmtDate(t.end).split(' ').pop()}</b></div>`;
  } else {
    html = `<div class="chip">Itt vagy: <b>${esc(G.placeName(S.player.at))}</b></div>`;
    const h = new Date(S.t).getHours();
    if (h >= 19 || h < 7) html += `<button class="btn sm" id="sleepBtn">Pihenés reggelig</button>`;
  }
  const vp = viewedPick();
  if ((ui.hl && ui.mode === 'local') || (ui.mode === 'map' && vp && vp.listing && G.listing(vp.listing))) html += `<button class="btn sm hlbtn" id="hlBtn">⌖ Megtekintett autó</button>`;
  if (ui.statusHtml !== html) { ui.statusHtml = html; $('status').innerHTML = html; const pe = $('pvEnd'); if (pe) pe.onclick = endPreview; const hb = $('hlBtn'); if (hb) hb.onclick = findViewed; const sb = $('sleepBtn'); if (sb) sb.onclick = () => { const r = G.sleepUntilMorning(); if (r.err) toast(r.err, 'warn'); ui.dirty = true; }; }
}
$('status').addEventListener('click', e => { if (e.target.closest('.chip')) { if (ui.mode === 'local') { M.resetLocalCam(); return; } const p = G.playerPos(); M.focus(p.x, p.z, 35); } });
$('menuBtn').addEventListener('click', () => {
  modal(`<h2>Menü</h2><p class="hint">A játék magától is ment minden nap végén.</p>
  <button class="btn" data-a="save">Mentés most</button><button class="btn" data-a="title">Kilépés a főmenübe</button><button class="btn" data-a="close">Vissza a játékba</button>
  <p class="hint">Nézetváltás: a jobb alsó „Térkép | 3D” kapcsolóval vagy az M billentyűvel. Bármely ingatlant, szolgáltatót és eladót megnézhetsz 3D-ben az adatlapján a „Megtekintés 3D-ben” gombbal, odautazás nélkül. 3D-ben: húzással forgatod, jobb egérgombbal vagy két ujjal mozgatod, görgővel vagy csippentéssel nagyítasz; a panel ilyenkor félrehúzódik. A számítógépre, az autókra és az eladó autójára kattintva megnyílnak. Térképen: húzással mozgatod, görgővel vagy két ujjal nagyítasz. A gombok és billentyűk mindkét nézetben működnek: + / − nagyítás, nyilak vagy WASD mozgatás, Q / E forgatás (3D), ⌖ vagy H: hol vagyok / alapnézet. Szóköz: szünet, 1–4: sebesség.</p>`, (a, close) => {
    if (a === 'save') { G.save(); toast('Elmentve.', 'good'); close(); }
    if (a === 'title') { G.save(); location.reload(); }
    if (a === 'close') close();
  });
  ui.menu = true; // only the menu stops the clock
});

// ---------- Panel ----------
$('tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (ui.tab === b.dataset.t && !ui.view && innerWidth <= 820) { togglePanel(); return; } unminPanel(); ui.tab = b.dataset.t; ui.view = null; ui.dirty = true; renderPanel(true); });

function renderTabs() {
  const S = G.S;
  const offers = S.sales.reduce((n, s) => n + s.offers.length, 0);
  $('tabs').innerHTML = TABS.map(([k, n]) => `<button data-t="${k}" class="${ui.tab === k ? 'on' : ''}">${n}${k === 'cars' && offers ? `<span class="n">${offers}</span>` : ''}</button>`).join('');
}

function renderPanel(force) {
  const body = $('pbody');
  const ae = document.activeElement;
  if (!force && ae && body.contains(ae) && ae.matches('input,select')) return;
  const st = body.scrollTop;
  const tabs = TABS.map(x => x[0]).join() + ui.tab + G.S.sales.reduce((n, s) => n + s.offers.length, 0);
  if (tabs !== ui.lastTabs) { ui.lastTabs = tabs; renderTabs(); }
  let html = '';
  const v = ui.view;
  if (v && v.listing) html = viewListing(v.listing);
  else if (v && v.car) html = viewCar(v.car);
  else if (v && v.prop) html = viewProp(v.prop);
  else if (v && v.venue) html = viewVenue(v.venue);
  else html = { market: viewMarket, cars: viewCars, props: viewProps, places: viewPlaces, money: viewMoney, log: viewLog, staff: viewStaff }[ui.tab]();
  ui.dirty = false;
  if (!force && html === ui.lastHtml) return;
  ui.lastHtml = html;
  body.innerHTML = html;
  fillPhotos();
  if (!force) body.scrollTop = st; else body.scrollTop = 0;
  ui.dirty = false;
  const fq = $('fq'); if (fq && ui.refocus) { fq.focus(); fq.setSelectionRange(fq.value.length, fq.value.length); ui.refocus = false; }
}

const bar = (v, label) => {
  if (v == null) return `<div class="brow"><span>${label}</span><div class="tr"></div><em>?</em></div>`;
  const c = v >= 75 ? '#6fcf97' : v >= 55 ? '#E9B54A' : v >= 35 ? '#e8924a' : '#ef7a62';
  return `<div class="brow"><span>${label}</span><div class="tr"><i style="width:${v}%;background:${c}"></i></div><em>${v}</em></div>`;
};
const bars = comps => `<div class="bars">${Object.entries(COMPONENTS).map(([k, c]) => bar(comps[k], c.name)).join('')}</div>`;
const faultList = (fs, emptyText) => fs.length ? `<ul class="faults">${fs.map(f => `<li class="${f.fixed ? 'fixed' : ''}"><span>${esc(faultName(f))}${f.fixed ? ' (javítva)' : ''}</span><b>${FAULT[f.id].odo ? 'értékcsökkentő' : (f.fixed ? '' : 'kb. ' + eur(f.cost))}</b></li>`).join('')}</ul>` : `<p class="muted">${emptyText}</p>`;
const dmgTag = c => { const dk = damageKind(c); return dk ? `<span class="tag b">${dk === 'sérült' ? (drivable(c, true) ? 'Sérült' : 'Törött, nem menetképes') : dk[0].toUpperCase() + dk.slice(1)}</span>` : c.salvage ? '<span class="tag w">Totálkáros előélet</span>' : ''; };
const dmgBox = c => { const dk = damageKind(c), nd = !drivable(c, true);
  return dk || nd || c.salvage ? `<div class="box warnbox">${dk ? `<b>${dk === 'sérült' ? 'Sérült autó' : dk === 'totálkáros' ? 'Totálkáros autó' : dk === 'motorhibás' ? 'Motorhibás autó' : 'Váltóhibás autó'}</b>` : ''}${nd ? '<span class="hint">Nem menetképes: csak trélerrel szállítható, és amíg meg nem javítod, nem járhatsz vele.</span>' : ''}${c.salvage ? '<span class="hint">Totálkárként van nyilvántartva: javítás után is kb. 15%-kal kevesebbet ér, mint ép társai, mert a vevők lekérdezik az előéletét.</span>' : ''}</div>` : ''; };
const rustRow = (c, seen) => { if (G.nowYear() - c.year < 15 && !c.rust) return ''; const r = Math.round(rustOf(c)); return `<div><span>Rozsda</span>${!seen ? '<small>a helyszínen látszik</small>' : `${r}% · ${rustLabel(r)}${r >= RUST_MOT ? ' <b style="color:var(--bad)">(nem megy át a vizsgán)</b>' : ''}${c.restored && r < 12 ? ' · felújított' : ''}`}</div>`; };
const specs = (c, seen = true) => `<div class="specs"><div><span>Évjárat</span>${c.year}${genLabel(c.model, c.year) ? ` <small>· ${genLabel(c.model, c.year)}</small>` : ''}</div><div><span>Kilométer</span>${km(c.km)}</div><div><span>Üzemanyag</span>${c.fuel}</div><div><span>Váltó</span>${c.gearbox}</div><div><span>Kategória</span>${modelOf(c).seg}</div><div><span>Karosszéria</span>${(b => `${b.doors} ajtós ${b.name}`)(bodyOf(c, modelOf(c).body))}</div><div><span>Szín</span>${c.color}</div>${c.mot != null ? `<div><span>Műszaki vizsga</span>${motText(c)}</div>` : ''}${rustRow(c, seen)}</div>`;
const motText = c => { const st = X.motState(c), d = X.dayText(c.mot); return st === 'lejárt' ? `<b style="color:var(--bad)">lejárt (${d}.)</b>` : st === 'hamarosan lejár' ? `<b style="color:var(--warn)">${d}-ig</b>` : `${d}-ig`; };

// ---- Market search: detailed filters (each with from / to limits) and sorting either way ----
function refilter() { const b = $('pbody'), st = b.scrollTop; renderPanel(true); b.scrollTop = st; } // keeps the scroll position while filtering
function newFilter() {
  return { q: '', make: '', model: '', body: [], fuel: [], gear: [], seg: [], seller: '', rMin: '', dmg: '', urgent: false, unseen: false,
    yMin: '', yMax: '', pMin: '', pMax: '', kmMin: '', kmMax: '', cMin: '', cMax: '', dMax: '', age: '', sort: 'posted', dir: 'desc', open: false };
}
const COND_STEPS = [['rossz', 0], ['gyenge', 40], ['átlagos', 55], ['jó', 70], ['kiváló', 85]]; // seller-stated condition, lower limits
const BODY_KEY = b => (b === 'fast' ? 'hatch' : b);
const BODIES = [['hatch', 'ferdehátú'], ['sedan', 'szedán'], ['wagon', 'kombi'], ['suv', 'SUV'], ['mpv', 'egyterű'], ['coupe', 'kupé'], ['pickup', 'pickup']];
const SORTS = [['posted', 'Feladás ideje', 'desc'], ['ask', 'Ár', 'asc'], ['year', 'Évjárat', 'desc'], ['km', 'Kilométer', 'asc'], ['cond', 'Állapot (hirdetés szerint)', 'desc'], ['dist', 'Távolság', 'asc'], ['name', 'Név (ABC)', 'asc'], ['value', 'Ár a piaci értékhez képest', 'asc']];
const SEGS = [['small', 'kisautó', /kisautó|kis SUV|roadster/], ['compact', 'kompakt', /kompakt/], ['mid', 'közép / felső / nagy', /közép|felső|nagy/], ['lux', 'luxus', /luxus/], ['prem', 'prémium', /prémium/], ['sport', 'sportos', /sport|roadster/], ['hyb', 'hibrid', null, c => /hibrid/.test(c.fuel)]]; // the catalog's many segments in a few groups
const num = v => (v === '' || v == null ? null : +v);
// The seller's rating, from the dealer's record or the private seller's few reviews.
const sellerRep = l => G.dealerOf(l) || l.seller;
const sellerStars = l => { const r = sellerRep(l); return r.reviews ? `<span class="tag ${r.rating >= 4 ? 'g' : r.rating < 3 ? 'w' : ''}">★ ${r.rating.toFixed(1).replace('.', ',')}</span>` : ''; };
function marketRows() {
  const S = G.S, f = ui.f, p = G.playerPos(), now = S.t;
  const distKm = l => Math.hypot(l.x - p.x, l.z - p.z) / 10; // map units are 100 m
  const inRange = (v, a, b) => (num(a) == null || v >= num(a)) && (num(b) == null || v <= num(b));
  const ls = S.listings.filter(l => {
    const c = l.car, m = modelOf(c);
    if (f.q) { const q = f.q.toLowerCase(); if (!(carName(c).toLowerCase().includes(q) || G.whereOf(l).toLowerCase().includes(q))) return false; }
    if (f.make && m.make !== f.make) return false;
    if (f.model && c.model !== f.model) return false;
    if (f.body.length && !f.body.includes(BODY_KEY(bodyOf(c, m.body).body))) return false;
    if (f.fuel.length && !f.fuel.includes(c.fuel)) return false;
    if (f.gear.length && !f.gear.includes(c.gearbox)) return false;
    if (f.seg.length && !SEGS.some(([k, , re, fn]) => f.seg.includes(k) && (fn ? fn(c) : re.test(m.seg)))) return false;
    if (f.seller === 'dealer' && !l.seller.dealer) return false;
    if (f.seller === 'private' && l.seller.dealer) return false;
    if (f.rMin && !((sellerRep(l).reviews || 0) && sellerRep(l).rating >= +f.rMin)) return false;
    if (f.dmg) { const dk = damageKind(c); if (f.dmg === 'ep' ? dk : f.dmg === 'any' ? !dk : f.dmg === 'mech' ? !/hibás/.test(dk || '') : dk !== f.dmg) return false; }
    if (f.urgent && !l.urgent) return false;
    if (f.unseen && l.visited) return false;
    if (!inRange(c.year, f.yMin, f.yMax) || !inRange(l.ask, f.pMin, f.pMax) || !inRange(c.km, f.kmMin, f.kmMax)) return false;
    if (f.cMin !== '' && l.claim.claimed < +f.cMin) return false;
    if (f.cMax !== '') { const i = COND_STEPS.findIndex(x => x[1] === +f.cMax), top = i + 1 < COND_STEPS.length ? COND_STEPS[i + 1][1] : 101; if (l.claim.claimed >= top) return false; }
    if (num(f.dMax) != null && distKm(l) > +f.dMax) return false;
    if (num(f.age) != null && now - l.posted > +f.age * 86400000) return false;
    return true;
  });
  const key = { posted: l => l.posted, ask: l => l.ask, year: l => l.car.year, km: l => l.car.km, cond: l => l.claim.claimed, dist: distKm, name: l => carName(l.car), value: l => l.ask / Math.max(1, value(l.car)) }[f.sort] || (l => l.posted);
  const sg = f.dir === 'asc' ? 1 : -1;
  ls.sort((a, b) => { const x = key(a), y = key(b); return (typeof x === 'string' ? x.localeCompare(y, 'hu') : x - y) * sg; });
  return { ls, distKm };
}
function activeFilters() {
  const f = ui.f, d = newFilter();
  return Object.keys(d).filter(k => !['sort', 'dir', 'open', 'q'].includes(k) && JSON.stringify(f[k]) !== JSON.stringify(d[k])).length;
}
function viewMarket() {
  const S = G.S, f = ui.f, { ls, distKm } = marketRows(), n = activeFilters();
  const opt = (list, cur, none) => `<option value="">${none}</option>` + list.map(([v, t]) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('');
  const chips = (key, list) => `<div class="fchips">${list.map(([v, t]) => `<button class="fchip ${f[key].includes(v) ? 'on' : ''}" data-fchip="${key}|${esc(v)}" aria-pressed="${f[key].includes(v)}">${esc(t)}</button>`).join('')}</div>`;
  const range = (label, a, b, unit, step, ph) => `<div class="rng"><span>${label}</span><input type="number" data-f="${a}" value="${esc(f[a])}" placeholder="${ph[0]}" step="${step}" min="0" inputmode="numeric" aria-label="${label} ettől"><i>–</i><input type="number" data-f="${b}" value="${esc(f[b])}" placeholder="${ph[1]}" step="${step}" min="0" inputmode="numeric" aria-label="${label} eddig"><em>${unit}</em></div>`;
  const makes = Object.entries(MAKES).sort((a, b) => a[1].name.localeCompare(b[1].name, 'hu')).map(([k, m]) => [k, m.name]);
  const models = f.make ? Object.values(MODEL).filter(m => m.make === f.make).map(m => [m.id, m.name]) : [];
  const fuels = ['benzin', 'dízel', 'hibrid', 'plug-in hibrid', 'elektromos'].map(x => [x, x]);
  const ys = S.listings.map(l => l.car.year), y0 = ys.length ? Math.min(...ys) : 1995, y1 = ys.length ? Math.max(...ys) : G.nowYear();
  const so = SORTS.find(x => x[0] === f.sort) || SORTS[0];
  const adv = `<div class="adv">
    <div class="two"><label>Márka<select data-f="make">${opt(makes, f.make, 'Összes márka')}</select></label>
    <label>Típus<select data-f="model" ${f.make ? '' : 'disabled'}>${opt(models, f.model, f.make ? 'Összes típus' : 'Válassz márkát')}</select></label></div>
    <b>Karosszéria</b>${chips('body', BODIES)}
    <b>Kategória</b>${chips('seg', SEGS)}
    <b>Üzemanyag</b>${chips('fuel', fuels)}
    <b>Váltó</b>${chips('gear', [['manuális', 'manuális'], ['automata', 'automata']])}
    ${range('Évjárat', 'yMin', 'yMax', '', 1, [y0, y1])}
    ${range('Ár', 'pMin', 'pMax', '€', 100, ['min', 'max'])}
    ${range('Kilométer', 'kmMin', 'kmMax', 'km', 1000, ['min', 'max'])}
    <div class="rng"><span>Állapot</span><select data-f="cMin" aria-label="Állapot legalább">${opt(COND_STEPS.map(([t, v]) => [v, t]), f.cMin, 'bármilyen')}</select><i>–</i><select data-f="cMax" aria-label="Állapot legfeljebb">${opt(COND_STEPS.map(([t, v]) => [v, t]), f.cMax, 'bármilyen')}</select><em></em></div>
    <div class="rng one"><span>Távolság</span><input type="number" data-f="dMax" value="${esc(f.dMax)}" placeholder="max" step="5" min="0" inputmode="numeric" aria-label="Legnagyobb távolság"><em>km-en belül (légvonalban)</em></div>
    <div class="two"><label>Feladva<select data-f="age">${opt([[1, 'az elmúlt 1 napban'], [3, 'az elmúlt 3 napban'], [7, 'az elmúlt héten']], f.age, 'bármikor')}</select></label>
    <label>Eladó<select data-f="seller">${opt([['private', 'magánszemély'], ['dealer', 'kereskedő']], f.seller, 'bárki')}</select></label></div>
    <div class="two"><label>Sérülés, nagy hiba<select data-f="dmg">${opt([['ep', 'csak ép, működő autók'], ['any', 'csak sérült vagy hibás'], ['sérült', 'törött (nem totálkáros)'], ['totálkáros', 'totálkáros'], ['mech', 'motor- vagy váltóhibás']], f.dmg, 'mindegy')}</select></label>
    <label>Eladó értékelése<select data-f="rMin">${opt([['3', 'legalább 3 csillag'], ['4', 'legalább 4 csillag'], ['4.5', 'legalább 4,5 csillag']], f.rMin, 'mindegy')}</select></label></div>
    <div class="row"><label class="ck"><input type="checkbox" data-f="urgent" ${f.urgent ? 'checked' : ''}> Csak sürgős</label><label class="ck"><input type="checkbox" data-f="unseen" ${f.unseen ? 'checked' : ''}> Amit még nem néztem meg</label></div>
    <p class="hint">Az állapot az eladó szerinti állapot. A valóságot csak a helyszínen, átnézéssel vagy szervizes átvizsgálással tudod meg.</p>
  </div>`;
  return `<h2>Használtautó-piac</h2><p class="muted">${S.listings.length} hirdetés Budapesten és vidéken. Az autót csak a helyszínen, személyesen veheted meg.</p>
  <div class="filters"><input type="text" id="fq" placeholder="Keresés: márka, típus, település, kerület" value="${esc(f.q)}" aria-label="Keresés" style="grid-column:1/-1">
  <select data-f="sort" aria-label="Rendezés">${SORTS.map(([k, t]) => `<option value="${k}" ${f.sort === k ? 'selected' : ''}>Rendezés: ${t}</option>`).join('')}</select>
  <button class="btn sm" data-fdir title="Sorrend megfordítása">${f.dir === 'asc' ? '▲ Növekvő' : '▼ Csökkenő'}</button></div>
  <div class="advbar"><button class="btn sm ${f.open ? 'main' : ''}" data-fadv aria-expanded="${f.open}">Részletes keresés${n ? ` (${n})` : ''} ${f.open ? '▴' : '▾'}</button>${n ? '<button class="btn sm" data-fclear>Szűrők törlése</button>' : ''}<span class="muted">${ls.length} találat</span></div>
  ${f.open ? adv : ''}
  <div class="list">${ls.map(l => `<button class="item ph" data-open-listing="${l.id}">${pimg(l.car)}<span class="t">${esc(carName(l.car))}</span><span class="p">${eur(l.ask)}</span><span class="s">${dmgTag(l.car)}${l.urgent ? '<span class="tag u">Sürgős</span>' : ''}${l.hot ? '<span class="tag u">Kapós</span>' : ''}${l.dep ? '<span class="tag g">Lefoglaltad</span>' : ''}${l.seller.dealer ? '<span class="tag d">Kereskedő</span>' : ''}${sellerStars(l)}${l.visited ? '<span class="tag g">Megnézted</span>' : ''}${l.car.year} · ${km(l.car.km)} · ${l.car.fuel} · ${l.car.gearbox} · ${esc(G.whereOf(l))} (${Math.round(distKm(l))} km) · hirdetés szerint ${l.claim.label}</span></button>`).join('') || '<p class="muted">Nincs a szűrésnek megfelelő hirdetés.</p>'}</div>`;
}

// "Megtekintés": see the place in 3D from anywhere, and where it is on the map.
const lookRow = (kind, id) => `<div class="row"><button class="btn sm" data-look="${kind}:${id}">Megtekintés 3D-ben</button><button class="btn sm" data-onmap="${kind}:${id}">Térképen</button></div>`;
function travelBox(dest, kind, id) {
  const S = G.S;
  if (G.busy()) return `<div class="box"><span class="muted">Most nem indulhatsz el: ${S.player.task.type === 'trip' ? 'éppen úton vagy' : 'éppen dolgozol'}.</span></div>`;
  const { opts, route } = G.travelOptions(dest);
  const rows = Object.values(opts).map(o => `<button class="btn opt" data-go="${kind}:${id}:${o.mode}"><span>${o.name}<br><small>${o.min} perc · ${o.km.toFixed(1)} km${route.bridge ? ' · ' + esc(route.bridge) : ''}</small></span><b>${o.cost ? eur(o.cost) : 'ingyen'}</b></button>`).join('');
  return `<div class="box"><b>Odamegyek</b>${rows}${!opts.car && G.personalCar() && G.personalCar().place.kind === 'prop' ? '<span class="hint">Az autód máshol áll, ezért most csak tömegközlekedéssel vagy taxival mehetsz.</span>' : ''}</div>`;
}

function originRow(l) {
  if (l.car.origin) return `<span class="hint" style="color:var(--good)">✔ Eredetiségvizsgálat: rendben (${X.ORIGIN_DAYS} napig érvényes az átíráshoz).</span>`;
  if (l.checkRefused) return `<span class="hint" style="color:var(--warn)">Az eladó nem akart eredetiségvizsgálatra menni. Gyanús: lehet, hogy az autóval valami nincs rendben (bár néha a becsületes eladó is csak lusta elmenni).</span>`;
  return `<div class="row"><button class="btn sm" data-a="origin">Eredetiségvizsgálat az eladóval (${eur(X.ORIGIN_FEE)}, 2 óra)</button></div><span class="hint">Az átíráshoz amúgy is kell. Ha vétel előtt csináltatod, egy lopott autó még azelőtt kiderül, hogy fizetnél.</span>`;
}
function repBox(l) {
  const r = sellerRep(l), d = G.dealerOf(l);
  const txt = d ? (d.rating >= 4.3 ? 'Jó hírű kereskedés: a vevők szerint korrekt, a hibákat általában elmondja, de az árai magasabbak.' : d.rating >= 3.3 ? 'Átlagos megítélésű kereskedés.' : 'Rossz hírű kereskedés: olcsóbb, de a vevők gyakran panaszkodnak eltitkolt hibákra.')
    : r.reviews ? `Eladott már autót: ${r.reviews} vevő értékelte.` : 'Magánszemély, még nem adott el autót, nincs értékelése. Ez nem jelent bajt, de nincs, ami alapján megbízz benne.';
  return `<div class="box"><b>Eladó: ${esc(G.ratingText(r))}</b><span class="hint">${txt}</span></div>`;
}
function viewListing(id) {
  const S = G.S, l = G.listing(id);
  if (!l) return `<button class="back" data-back>‹ Vissza a piacra</button><p class="muted">Ez a hirdetés már nem elérhető: valaki más megvette, vagy lejárt.</p>`;
  const c = l.car, v = G.listingView(l), here = G.atListing(id), dl = G.dealerOf(l);
  let act = '';
  if (!here) act = lookRow('listing', id) + travelBox(l, 'listing', id) + `<p class="hint">Az eladó 8:00 és 20:00 között fogad. Indulás előtt telefonon megbeszéled a megtekintést, addig nem adja el másnak.</p>`;
  else {
    const price = l.agreed || l.ask;
    const bo = G.buyOptions(id);
    act = `<div class="box"><b>Az eladónál vagy</b>
      <div class="row">${!l.looked ? `<button class="btn sm" data-a="look">Körbenézem (30 perc, ingyen)</button>` : ''}${!l.inspected ? `<button class="btn sm" data-a="inspect">${G.hasVehicle('szerelo') ? 'Diagnosztika a szerelőautóval (ingyen, 1,5 óra)' : `Szervizes átvizsgálás (${eur(G.inspectCost(c))}, 2 óra)`}</button>` : ''}</div>
      ${originRow(l)}
      ${l.agreed ? `<p>Megegyeztetek: <b>${eur(l.agreed)}</b></p>` : l.tries >= 3 ? `<p class="muted">Az eladó nem alkuszik tovább. Ár: ${eur(l.counter || l.ask)}</p>` : `<div class="row"><input type="number" id="offerIn" placeholder="Ajánlatod (€)" value="${l.counter || Math.round(l.ask * 0.88 / 50) * 50}" style="flex:1" inputmode="numeric" aria-label="Ajánlatod"><button class="btn sm" data-a="haggle">Ajánlatot teszek</button></div><span class="hint">Még ${3 - l.tries} ajánlatot tehetsz. A talált hibákkal érvelhetsz az ár ellen.</span>`}
      <button class="btn main" data-a="buy">Megveszem ${eur(l.agreed || (l.tries >= 3 && l.counter) || l.ask)} összegért${l.dep ? ` (még ${eur(G.lockedPrice(l) - l.dep)})` : ''}</button>
      ${S.money < price ? `<span class="hint" style="color:var(--bad)">Nincs elég pénzed.</span>` : ''}</div>`;
  }
  // deposit: hold the car for a few days at today's price
  act += l.dep ? `<div class="box"><b>Lefoglaltad: ${fmtDate(l.depUntil)}-ig</b><span class="hint">Foglaló: ${eur(l.dep)}, a ${eur(G.lockedPrice(l))} vételárba beszámítják. Ha addig nem veszed meg, a foglaló elvész.</span></div>`
    : `<div class="box"><b>Foglaló</b><span class="hint">${l.hot ? G.hotText + ' ' : ''}${eur(G.carDeposit(l))} foglalóval ${G.CAR_HOLD_DAYS} napra lefoglalhatod${here ? '' : ' telefonon, átutalással'}: addig másnak nem adja el, az ár ${eur(G.lockedPrice(l))} marad, és a foglalót beszámítják. Ha nem veszed meg, a foglaló elvész.${here ? '' : ' Vigyázz: így látatlanban foglalsz.'}</span><button class="btn sm" data-a="deposit">Lefoglalom (${eur(G.carDeposit(l))})</button></div>`;
  // a dealer: all of its cars stand at its yard
  const more = dl ? G.dealerStock(dl.id).filter(x => x.id !== id) : [];
  if (more.length) act += `<h3>${esc(dl.name)} további autói (${more.length})</h3><span class="hint">${here ? 'Itt állnak a telepen: a 3D nézetben rájuk kattintva is megnyílnak.' : 'Mind ugyanazon a telepen áll, egy úttal mindet megnézheted.'}</span><div class="list">${more.map(x => `<button class="item ph" data-open-listing="${x.id}">${pimg(x.car)}<span class="t">${esc(carName(x.car))}</span><span class="p">${eur(x.ask)}</span><span class="s">${dmgTag(x.car)}${x.hot ? '<span class="tag u">Kapós</span>' : ''}${x.dep ? '<span class="tag g">Lefoglalva</span>' : ''}${x.car.year} · ${km(x.car.km)}</span></button>`).join('')}</div>`;
  const cnt = Object.values(v.comps).filter(x => x == null).length;
  const age = Math.floor((S.t - l.posted) / 864e5);
  return `<button class="back" data-back>‹ Vissza a piacra</button>
  ${pimg(c, 'photo')}
  <h2>${esc(carName(c))}</h2>
  <div class="price">${eur(l.ask)}</div>
  <p class="muted">${dmgTag(c)}${l.urgent ? '<span class="tag u">Sürgős</span>' : ''}${l.hot ? '<span class="tag u">Kapós</span>' : ''}${l.dep ? '<span class="tag g">Lefoglaltad</span>' : ''}${esc(l.seller.name)}${l.seller.dealer ? ' (kereskedő)' : ' (magánszemély)'} · ${esc(G.ratingText(sellerRep(l)))} · ${esc(G.whereOf(l))} · ${age ? `${age} napja hirdetik` : 'ma adták fel'}</p>
  ${specs(c, l.visited)}
  ${dmgBox(c)}
  ${repBox(l)}
  <div class="quote">„${esc(l.claim.text)}”<br><small>A hirdetés szerint az állapota: ${l.claim.label}.</small></div>
  <h3>Állapot</h3>${bars(v.comps)}
  ${cnt ? `<p class="hint">${l.visited ? 'A motort és a váltót csak átvizsgálással lehet megítélni.' : 'Az állapotot csak a helyszínen ítélheted meg.'}</p>` : ''}
  <h3>Ismert hibák</h3>${faultList(v.faults, l.inspected ? 'Az átvizsgálás nem talált hibát.' : 'Egyelőre nem tudsz hibáról.')}
  ${act}`;
}

function carStatus(c) {
  const S = G.S, pl = c.place;
  if (pl.kind === 'prop') return `${PROPERTIES[pl.id].name}${c.booking ? `, szervizidőpont: ${fmtDate(c.booking.at)} (${esc((G.VENUES[c.booking.venue] || SHOP).name)})` : ''}${c.svc ? `, időpont: ${fmtDate(c.svc.at)} (${esc(G.VENUES[c.svc.venue].name)})` : ''}`;
  if (pl.kind === 'shop' && pl.svc) return `${{ mot: 'Műszaki vizsgán', ered: 'Eredetiségvizsgálaton', kozm: 'Autókozmetikában' }[pl.svc]} (${esc(G.VENUES[pl.venue].name)}), visszahozzák: ${fmtDate(pl.until)}`;
  if (pl.kind === 'shop' && pl.ws) return `Saját műhelyben (${PROPERTIES[pl.ws].name}), ${Math.round(SV.jobProgress(c) * 100)}% kész`;
  if (pl.kind === 'shop') return `Szervizben (${esc((G.VENUES[pl.venue] || SHOP).name)}), kész: ${fmtDate(pl.until)}`;
  if (pl.kind === 'transit') return `Tréleren, érkezik: ${fmtDate(pl.until)}`;
  if (pl.kind === 'player') return S.player.task ? 'Úton veled' : 'Veled van';
  return '';
}

function viewCars() {
  const S = G.S, y = G.nowYear();
  if (!S.cars.length) return `<h2>Autóim</h2>${partsStock()}<p class="muted">Nincs autód. Nézz szét a Piacon!</p>`;
  return `<h2>Autóim</h2>${partsStock()}<p class="muted">${S.cars.length} autó · becsült érték összesen ${eur(S.cars.reduce((s, c) => s + value(c, y), 0))}</p><div class="list">${S.cars.map(c => {
    const sale = G.saleOf(c.id);
    return `<button class="item ph" data-open-car="${c.id}">${pimg(c)}<span class="t">${esc(carName(c))}</span><span class="p">${eur(value(c, y))}</span><span class="s">${c.id === S.player.carId ? '<span class="tag g">Ezzel jársz</span>' : ''}${sale ? `<span class="tag w">Hirdetve ${eur(sale.ask)}</span>` : ''}${sale && sale.offers.length ? `<span class="tag u">${sale.offers.length} ajánlat</span>` : ''}${knownFaults(c).length ? `<span class="tag b">${knownFaults(c).length} ismert hiba</span>` : ''}${c.year} · ${km(c.km)} · állapot ${overall(c.comps)} · ${esc(carStatus(c))}</span></button>`;
  }).join('')}</div>`;
}

function viewCar(id) {
  const S = G.S, c = G.car(id), y = G.nowYear();
  if (!c) return `<button class="back" data-back>‹ Vissza</button><p class="muted">Ez az autó már nem a tiéd.</p>`;
  const val = value(c, y), sale = G.saleOf(id), atProp = c.place.kind === 'prop';
  const invest = (c.paid || 0) + (c.spent || 0);
  let act = '';
  if (sale) {
    act += `<div class="box"><b>Hirdetve: ${eur(sale.ask)}</b><span class="hint">Lejár: ${fmtDate(sale.until)}. Becsült piaci érték: ${eur(val)}.</span>
      <div class="row"><input type="number" id="askIn" value="${sale.ask}" style="flex:1" inputmode="numeric" aria-label="Új ár"><button class="btn sm" data-a="setask">Árat módosítok</button></div>
      ${sale.offers.length ? sale.offers.map(o => `<div class="box" style="margin:0"><b>${esc(o.buyer)}: ${eur(o.amount)}</b>${o.note ? `<span class="hint">${esc(o.note)}</span>` : ''}<span class="hint">Az ajánlat él: ${fmtDate(o.expires)}-ig</span>
        <div class="row"><button class="btn sm main" data-offer="acc:${o.id}">Elfogadom</button>${!o.countered ? `<input type="number" id="ct_${o.id}" value="${Math.round((o.amount + sale.ask) / 2 / 50) * 50}" style="width:110px" inputmode="numeric" aria-label="Ellenajánlat"><button class="btn sm" data-offer="ctr:${o.id}">Ellenajánlat</button>` : ''}<button class="btn sm danger" data-offer="rej:${o.id}">Elutasítom</button></div></div>`).join('') : '<span class="muted">Még nem jött ajánlat. Ha az ár a piaci érték fölött van, ritkábban jelentkeznek vevők.</span>'}
      ${B.hasSeller(c) ? `<div class="box" style="margin:0"><b>Értékesítő kezeli</b><span class="hint">Az értékesítőd tárgyal a vevőkkel. Ha megadsz minimum árat, az e fölötti ajánlatot magától elfogadhatja. ${sale.min ? 'Most: ' + eur(sale.min) : 'Most nincs minimum ár, minden ajánlatról te döntesz.'}</span><div class="row"><input type="number" id="minIn" value="${sale.min || Math.round(val / 50) * 50}" style="flex:1" inputmode="numeric" aria-label="Minimum ár"><button class="btn sm" data-a="setmin">Minimum ár</button>${sale.min ? '<button class="btn sm" data-a="clrmin">Törlés</button>' : ''}</div></div>` : ''}
      <button class="btn sm danger" data-a="unlist">Hirdetés visszavonása</button></div>`;
  } else if (atProp) {
    if (c.reg === false) act += regBox(c);
    const suggested = Math.round(val * 1.08 / 50) * 50;
    act += `<div class="box"><b>Eladás</b>
      <div class="row"><input type="number" id="askIn" value="${suggested}" style="flex:1" inputmode="numeric" aria-label="Eladási ár"><button class="btn sm main" data-a="list">${G.prop(c.place.id) && G.prop(c.place.id).dealer === 'open' ? 'Kiállítom a kereskedésben (ingyen)' : `Meghirdetem (${AD_FEE} €)`}</button></div>
      <span class="hint">Becsült piaci érték: ${eur(val)}. Magasabb árnál kevesebb vevő jelentkezik, de alkudni mindig fognak.</span>
      <button class="btn sm" data-a="trader">Azonnal eladom felvásárlónak: ${eur(G.traderPrice(c))}</button></div>`;
    if (c.svc) act += `<div class="box"><b>${{ mot: 'Műszaki vizsga', ered: 'Eredetiségvizsgálat', kozm: 'Autókozmetika' }[c.svc.svc]}: ${fmtDate(c.svc.at)}, ${esc(G.VENUES[c.svc.venue].name)}</b><span class="hint">Akkor jönnek érte, és akkor kell fizetni.</span><button class="btn sm danger" data-a="unsvc">Időpont lemondása</button></div>`;
    else act += `<div class="box"><b>Vizsga és kozmetika</b><div class="row"><button class="btn sm" data-a="mot">Műszaki vizsgára viszem…</button><button class="btn sm" data-a="kozm" ${c.kozm ? 'disabled' : ''}>${c.kozm ? 'Már járt kozmetikában' : 'Autókozmetikába viszem…'}</button></div><span class="hint">A friss (legalább másfél évig érvényes) műszaki vizsga kb. 3%-kal emeli az árat, a lejárt kb. 6%-kal csökkenti. A kozmetika polírozással, kárpittisztítással a karosszérián és a belső téren javít, többet, mint a saját takarítás.</span></div>`;
    if (c.booking) act += `<div class="box"><b>Szervizidőpont: ${fmtDate(c.booking.at)}, ${esc((G.VENUES[c.booking.venue] || SHOP).name)}</b><span class="hint">Akkor jönnek érte, és akkor kell fizetni. Ha addig meghirdeted vagy elviszed máshová, az időpont elmarad.</span><button class="btn sm danger" data-a="unbook">Időpont lemondása</button></div>`;
    act += `<div class="box"><b>Javítás és felújítás</b><div class="row"><button class="btn sm" data-a="shop">Szervizbe viszem…</button><button class="btn sm" data-a="detail" ${c.detailed ? 'disabled' : ''}>${c.detailed ? 'Már kitakarítottad' : 'Kitakarítom magam (4 óra, 25 €)'}</button></div><span class="hint">Szerviz: ${esc(SHOP.name)}, ${SHOP.d} ker. Hétköznap 8–17, szombaton 8–12. Elszállítják és visszahozzák (40 €). Első szabad időpont: ${fmtDate(G.shopDate())}.</span></div>`;
    if (c.id !== S.player.carId) act += `<button class="btn sm" data-a="personal">Mostantól ezzel járok</button>`;
  }
  const profit = val - invest;
  return `<button class="back" data-back>‹ Vissza az autóimhoz</button>
  ${pimg(c, 'photo')}
  <h2>${esc(carName(c))}</h2>
  <div class="price">${eur(val)}</div><p class="muted">${dmgTag(c)}Becsült piaci érték · ${esc(carStatus(c))}</p>
  ${dmgBox(c)}
  <div class="kpis"><div class="kpi"><span>Vételár</span><b>${eur(c.paid || 0)}</b></div><div class="kpi"><span>Ráköltve</span><b>${eur(c.spent || 0)}</b></div></div>
  <p class="muted">Ha most piaci áron eladnád: <b style="color:${profit >= 0 ? 'var(--good)' : 'var(--bad)'}">${profit >= 0 ? '+' : ''}${eur(profit)}</b></p>
  ${specs(c)}
  <h3>Állapot: ${overall(c.comps)} (${condLabel(overall(c.comps))})</h3>${bars(c.comps)}
  <h3>Ismert hibák</h3>${faultList(c.faults.filter(f => f.known), 'Nem tudsz hibáról. Ez nem jelenti azt, hogy nincs.')}
  ${atProp && !sale ? diyBox(c) + partsBox(c) : ''}
  ${act}
  ${c.history.length ? `<h3>Előélet</h3><div class="ledger">${c.history.slice().reverse().map(h => `<div><span>${fmtDate(h.t)}</span><span>${esc(h.text)}</span><b></b></div>`).join('')}</div>` : ''}`;
}

// Jobs the player can do alone: only in a garage, yard or workshop of their own, never on the street
const pct = p => `${Math.max(1, Math.round(p * 100))}%`;
const skillLine = () => { const L = G.DIY_LEVELS, l = G.diyLevel(), xp = G.diyXp(); return `Tapasztalatod: <b>${L[l].name.toLowerCase()}</b> (${Math.floor(xp)} munkaóra${l < 3 ? `, ${L[l + 1].name.toLowerCase()} szint ${L[l + 1].xp} óránál` : ''})`; };
// Getting the parts for a job: delivery from the nearest store, or in person at a store or scrapyard.
function partsRow(c, i, f) {
  const st = G.nearestStore(c), price = G.partsPrice(c, i, st), fee = G.deliverFee(st, c);
  return `<div class="row" style="margin:-2px 0 8px"><button class="btn sm" data-order="${i}">Megrendelem házhoz: ${eur(price + fee)}</button><span class="hint">${esc(st.name)}, szállítás ${eur(fee)}, másnap ér oda. Boltban ${eur(price)}, bontóban kb. ${eur(G.partsPrice(c, i, { type: 'bonto' }))}${G.bulky(f) ? ' (nagy alkatrész: magadnak furgon vagy teherautó kell hozzá)' : ''}.</span></div>`;
}
function diyBox(c) {
  const jobs = c.faults.map((f, i) => [f, i, G.diyQuote(c, i)]).filter(x => x[2]);
  if (!jobs.length) return '';
  const place = G.canDiyAt(c.place.id), there = G.S.player.at.kind === 'prop' && G.S.player.at.id === c.place.id;
  const why = !place ? G.NO_STREET : !there ? 'Ehhez oda kell menned, ahol az autó áll.' : '';
  return `<div class="box"><b>Magam is megcsinálhatom</b><span class="hint">Csak az alkatrészt fizeted (kb. a szervizár fele, bontottan még kevesebb), amit előbb be kell szerezned: rendeld meg, vagy vedd meg egy alkatrészboltban vagy bontóban (a Helyek fülön). A munka a te idődet viszi, és el is ronthatod: akkor a hiba megmarad, az alkatrész fele kárba vész. A szervizben nem rontják el. ${skillLine()}.</span>${why ? `<span class="hint" style="color:var(--warn)">${why}</span>` : ''}
    ${jobs.map(([f, i, q]) => `<button class="btn opt" data-diy="${i}" ${place && there && !q.locked && !G.busy() ? '' : 'disabled'}><span>${esc(faultName(f))}<br><small>${q.locked ? `${G.DIY_LEVELS[q.need].name} szint kell` : `${q.hours} óra · rontás esélye ${pct(q.botch)}`} · a szervizben ${eur(f.cost)}${f.diyCredit ? ' · az előző próbálkozás alkatrészei beszámítva' : ''}</small></span><b>${q.have ? (q.used ? 'bontott alk.' : 'alk. megvan') : q.coming ? 'úton' : 'nincs alk.'}</b></button>${!q.have && !q.coming && !q.locked ? partsRow(c, i, f) : ''}`).join('')}</div>`;
}
// Parting out a wreck: whole to a scrapyard, or piece by piece by the player
function partsBox(c) {
  if (!(damageKind(c) || c.salvage || !drivable(c, true) || value(c, G.nowYear()) < 1500)) return '';
  const ps = G.partsOf(c), sum = ps.reduce((s, p) => s + p.value, 0), place = G.canDiyAt(c.place.id), there = G.S.player.at.kind === 'prop' && G.S.player.at.id === c.place.id;
  const mine = c.id === G.S.player.carId;
  return `<div class="box"><b>Bontás</b><span class="hint">Ha nem éri meg megjavítani, alkatrésznek is eladhatod. Az ép alkatrészek egyenként kb. ${eur(sum)} összeget hoznak (átlag ${G.partSaleDays()} nap alatt kelnek el darabonként), a kaszniért a vasátvevő ${eur(G.scrapValue(c))} összeget fizet.</span>
    ${!place ? `<span class="hint" style="color:var(--warn)">Az utcán nem bonthatsz, ehhez garázs vagy telephely kell.</span>` : !there ? '<span class="hint">A saját bontáshoz oda kell menned, ahol az autó áll.</span>' : ''}
    <div class="row"><button class="btn sm" data-a="yard" ${mine ? 'disabled' : ''}>Eladom bontónak: ${eur(G.bestYard(c).price)}</button><button class="btn sm" data-a="dismantle" ${place && there && !mine && !G.busy() ? '' : 'disabled'}>Magam szedem szét (${G.dismantleHours(c)} óra)</button></div></div>`;
}
function partsStock() {
  const ps = G.S.parts || []; if (!ps.length) return '';
  const sum = ps.reduce((s, p) => s + p.value, 0);
  return `<div class="box"><b>Meghirdetett alkatrészek: ${ps.length} tétel, kb. ${eur(sum)}</b><span class="hint">Egyenként kelnek el, átlagosan ${G.partSaleDays()} nap alatt. ${ps.slice(0, 6).map(p => esc(p.name)).join(' · ')}${ps.length > 6 ? ' …' : ''}</span><button class="btn sm" data-a="partsyard">A maradékot most elviszi a bontó: ${eur(G.partsYardPrice())}</button></div>`;
}

const OFFICE_NAME = { 'konténer': 'irodakonténer', 'épület': 'irodaépület', 'bővített': 'emeletes irodaépület' };
const modeTag = m => `<span class="tag g">${esc(B.MARKET_MODE[m.mode])}</span> ${fmtDate(m.until)}-ig`;
function viewProps() {
  const S = G.S;
  const mine = S.props.map(p => {
    const d = PROPERTIES[p.id], used = G.carsAt(p.id).length, bays = G.baysOf(p.id);
    return `<button class="item" data-open-prop="${p.id}"><span class="t">${esc(d.name)}</span><span class="p">${used}/${d.slots} hely</span><span class="s"><span class="tag ${p.own === 'saját' ? 'g' : 'w'}">${p.own}</span>${esc(d.loc)}${p.own === 'bérelt' ? ` · ${eur(d.rent)}/hó` : ''}${p.dealer === 'open' ? ' · kereskedés' : d.dealerReady ? ' · kereskedéssé alakítható' : ''}${p.office ? ` · ${OFFICE_NAME[p.officeType] || 'iroda'} (${p.office} hely)` : ''}${bays ? ` · műhely (${bays} állás)` : ''}</span></button>`;
  }).join('');
  const avail = Object.entries(PROPERTIES).filter(([id, d]) => !d.market && G.onMarket(id) && d.buy).map(([id, d]) => `<button class="item" data-open-prop="${id}"><span class="t">${esc(d.name)}</span><span class="p">${eur(d.rent)}/hó</span><span class="s">${esc(d.loc)} · vétel: ${eur(d.buy)}${d.dealerReady ? ' · kereskedéssé alakítható' : ''}</span></button>`).join('');
  const salon = id => {
    const d = PROPERTIES[id], m = G.marketOf(id), own = G.prop(id), kind = d.market === 'nagy' ? 'nagy szalon' : 'kis szalon';
    if (own) return '';
    if (m) return `<button class="item" data-open-prop="${id}"><span class="t">${esc(d.name)}</span><span class="p">${m.mode === 'eladó' ? eur(d.buy) : eur(d.rent) + '/hó'}</span><span class="s">${modeTag(m)} · ${esc(d.loc)} · ${kind}, ${d.slots} autó, bemutatóterem ${d.display} autónak</span></button>`;
    return `<div class="item off"><span class="t">${esc(d.street)}, ${esc(d.locShort)}</span><span class="p">foglalt</span><span class="s">${kind} · most itt: ${esc(d.occupant)}</span></div>`;
  };
  const salons = [...G.SALONS].sort((x, y) => !!G.marketOf(y) - !!G.marketOf(x)).map(salon).join('');
  return `<h2>Ingatlanok</h2><p class="muted">Ahol az autóidat tartod. A bérleti díjat minden hónap 1-jén vonják le.</p><div class="list">${mine}</div><h3>Kiadó és eladó helyek</h3><div class="list">${avail}</div>
  <h3>Autószalonok</h3><p class="muted">Budapesten és a nagyobb vidéki városokban ${G.SALONS.filter(id => PROPERTIES[id].market === 'kis').length} kisebb (40 autó, bemutatóterem 6 autónak, 4 állásos műhely) és ${G.SALONS.filter(id => PROPERTIES[id].market === 'nagy').length} nagy szalon (60 autó, bemutatóterem 12 autónak, 8 állásos szervizcsarnok) működik. A legtöbb foglalt, de időnként egy-egy kiadó vagy eladó lesz kb. egy hónapra: ilyenkor értesítést kapsz, és megjelenik a térképen.</p><div class="list">${salons}</div>`;
}

// ---------- Places the player can use: shops, tyre shops, scrapyards, parts stores, commercial-vehicle yards ----------
const VT_ORDER = ['szerviz', 'gumis', 'alkatresz', 'bonto', 'haszon', 'vizsga', 'kozmetika', 'aukcio'];
const tierName = v => v.type === 'szerviz' ? G.TIERS[v.tier].name.toLowerCase() : '';
function viewPlaces() {
  const S = G.S, me = G.playerPos(), f = ui.pf ||= { city: 'Budapest', type: '' };
  const all = Object.values(G.VENUES), cities = ['Budapest', ...new Set(all.filter(v => v.town).map(v => v.town))];
  const list = all.filter(v => (f.city === 'Budapest' ? !v.town : v.town === f.city) && (!f.type || v.type === f.type))
    .sort((a, b) => VT_ORDER.indexOf(a.type) - VT_ORDER.indexOf(b.type) || Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z));
  const row = v => { const open = G.isOpen(v, S.t), km = Math.hypot(v.x - me.x, v.z - me.z) * 0.13;
    return `<button class="item" data-open-venue="${v.id}"><span class="t">${esc(v.name)}</span><span class="p"><span class="tag ${open ? 'g' : 'w'}">${open ? 'nyitva' : 'zárva'}</span></span><span class="s">${esc(G.TYPES[v.type].name)}${tierName(v) ? ' · ' + tierName(v) : ''} · ${esc(v.street)}, ${esc(v.locShort)} · ${km < 10 ? km.toFixed(1) : Math.round(km)} km</span></button>`; };
  const fleet = (S.fleet || []).map(x => `${esc(G.FLEET[x.type].name)} (${x.own === 'saját' ? 'saját' : `bérelt, ${fmtDate(x.until)}-ig`})`).join(', ');
  return `<h2>Helyek</h2><p class="muted">Szervizek, gumisok, alkatrészboltok, bontók, haszonjármű-telepek, vizsgaállomások, autókozmetikák és aukciós házak. Nem a tieid, de használhatod őket, mindegyiknek saját nyitvatartása van.</p>
  <div class="row"><select data-pf="city" aria-label="Város">${cities.map(c => `<option ${f.city === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
  <select data-pf="type" aria-label="Típus"><option value="">Minden típus</option>${VT_ORDER.map(k => `<option value="${k}" ${f.type === k ? 'selected' : ''}>${esc(G.TYPES[k].name)}</option>`).join('')}</select></div>
  ${fleet ? `<div class="box"><b>Járműveid</b><span class="hint">${fleet}</span></div>` : ''}
  <div class="list">${list.map(row).join('') || '<p class="muted">Itt nincs ilyen hely.</p>'}</div>`;
}
function viewVenue(id) {
  const S = G.S, v = G.VENUES[id], here = G.atVenue() === v, open = G.isOpen(v, S.t);
  let act = here ? '' : lookRow('venue', id) + travelBox(v, 'venue', id);
  const closed = here && !open ? `<div class="box warnbox"><b>Most zárva</b><span class="hint">Nyitás: ${fmtDate(G.nextOpen(v, S.t))}.</span></div>` : '';
  if (v.type === 'szerviz' || v.type === 'gumis') {
    const tr = G.shopTier(v), mine = S.cars.filter(c => (c.place.kind === 'shop' && c.place.venue === id) || (c.booking && c.booking.venue === id));
    act += `<div class="box"><b>${esc(tr.name)} · árszint ${Math.round(tr.price * 100)}%</b><span class="hint">${esc(tr.note || 'Gumicsere, gumijavítás, centírozás. Gyorsan fogad, gyakran még aznap.')} Első szabad időpont most: ${fmtDate(G.shopDate(v))}. Autót az autó lapjáról, a „Szervizbe viszem” gombbal küldhetsz ide: elhozzák és visszaviszik.</span>
    ${mine.length ? `<span class="hint">Autóid itt: ${mine.map(c => esc(carName(c))).join(', ')}.</span>` : ''}</div>`;
  }
  if (v.type === 'alkatresz' || v.type === 'bonto') {
    const need = G.partsNeeded();
    const rows = need.map(({ c, i, f }) => { const ok = v.type !== 'bonto' || FAULT[f.id].comp !== 'elektr', price = G.partsPrice(c, i, v), big = G.bulky(f) && !G.canCarryBulky();
      return `<div class="specs1"><b>${esc(FAULT[f.id].name)}</b> · ${esc(carName(c))} ${ok ? `<button class="btn sm" data-pbuy="${c.id}:${i}" ${here && open && !big ? '' : 'disabled'}>Megveszem: ${eur(price)}</button>${big ? '<span class="hint">Nagy alkatrész: furgon vagy teherautó kell, vagy rendeld házhoz.</span>' : ''}` : '<span class="hint">ilyet itt nem találni</span>'}</div>`; }).join('');
    act += `<div class="box"><b>${v.type === 'bonto' ? `Bontott alkatrészek: az új ár kb. ${Math.round(G.USED_PARTS * 100)}%-áért` : `Új alkatrészek · árszint ${Math.round((v.price || 1) * 100)}%`}</b><span class="hint">${v.type === 'bonto' ? 'Olcsóbb, de használt: a szerelés kicsit nagyobb eséllyel nem sikerül. Ez a bontó a roncsokért is fizet (az autó lapján „Eladom bontónak”).' : `Házhoz szállítás: ${eur(v.deliver || 15)}-tól, másnapra.`} A saját kezű javításhoz szükséges alkatrészek, amik még hiányoznak:</span>${rows || '<p class="muted">Most nincs hiányzó alkatrész. Ha egy autódon van saját kezűleg javítható ismert hiba, itt jelenik meg.</p>'}${here ? '' : '<span class="hint">Vásárolni a helyszínen tudsz.</span>'}</div>`;
  }
  if (v.type === 'vizsga' || v.type === 'kozmetika') {
    const mot = v.type === 'vizsga', mine = S.cars.filter(c => (c.place.kind === 'shop' && c.place.venue === id) || (c.svc && c.svc.venue === id));
    act += `<div class="box"><b>${mot ? `Műszaki vizsga: ${eur(X.stationFee(v, X.MOT_FEE))} + szállítás` : 'Polírozás, kárpittisztítás: kb. 200–320 €, kategóriától függően'}</b><span class="hint">${mot
      ? `Elhozzák az autót, megvizsgálják, és visszaviszik. Megbukik, ha fék-, futómű- vagy gumihibája, súlyos karosszériahibája van, vagy a rozsda eléri a ${RUST_MOT}%-ot; a vizsgán a rejtett ilyen hibák is kiderülnek. Ha átmegy, ${X.MOT_YEARS} évig érvényes. Eredetiségvizsgálatot is végeznek (${eur(X.stationFee(v, X.ORIGIN_FEE))}), ez az átíráshoz kell: a lopott autó itt derül ki.`
      : `Egy nap alatt végeznek: a karosszéria és a belső tér is szebb lesz, a kopott kárpitot is rendbe hozzák. Autónként egyszer van értelme.`} Első szabad időpont: ${fmtDate(X.svcDate(v))}. Az autó lapjáról küldheted ide.</span>
    ${mine.length ? `<span class="hint">Autóid itt: ${mine.map(c => esc(carName(c))).join(', ')}.</span>` : ''}</div>`;
  }
  if (v.type === 'aukcio') {
    const a = X.auctionOf(id), y = G.nowYear(), dests = S.props.map(p => `<option value="${p.id}">${esc(PROPERTIES[p.id].name)} (${G.freeSlots(p.id)} hely)</option>`).join('');
    act += `<div class="box"><b>Következő árverés: ${fmtDate(a.at)} · ${a.lots.length} tétel</b><span class="hint">Minden szerdán ${10}:00-kor. Licitálni bárhonnan lehet, előre: add meg, legfeljebb mennyit adnál, és hová szállítsák. Ha a te ajánlatod a legmagasabb, egy lépcsővel (${eur(X.AUC_STEP)}) a második legjobb ajánlat fölött kapod meg. Jutalék: ${X.AUC_FEE * 100}%, a trélert is neked kell fizetni. Az állapotlap a jól látható hibákat mutatja, a rejtetteket nem.</span></div>
    <div class="list">${a.lots.map(l => { const c = l.car, kf = c.faults.filter(f => f.known && !f.fixed);
      return `<div class="box"><b>${esc(carName(c))} (${c.year}) · ${km(c.km)} · ${c.fuel}, ${c.gearbox}</b><span class="hint">${esc(l.src)} · állapot: ${overall(c.comps)} (${condLabel(overall(c.comps))}) · műszaki: ${c.mot < S.t ? 'lejárt' : X.dayText(c.mot) + '-ig'} · becsült piaci érték: ${eur(l.est)}</span>
      <span class="hint">${kf.length ? 'Hibák az állapotlap szerint: ' + kf.map(f => esc(faultName(f))).join(', ') : 'Az állapotlap nem jelez hibát.'}</span>
      <div class="row"><input type="number" id="bid_${l.id}" value="${l.bid ? l.bid.max : Math.round(l.est * 0.8 / 50) * 50}" style="width:110px" inputmode="numeric" aria-label="Maximális licit"><select id="bd_${l.id}" aria-label="Hová szállítsák">${dests}</select><button class="btn sm ${l.bid ? '' : 'main'}" data-bid="${l.id}">${l.bid ? 'Licit módosítása' : 'Licitálok'}</button>${l.bid ? `<button class="btn sm danger" data-unbid="${l.id}">Visszavonom</button>` : ''}</div>
      ${l.bid ? `<span class="tag g">A licited: legfeljebb ${eur(l.bid.max)} → ${esc(PROPERTIES[l.bid.dest].name)}</span>` : ''}</div>`; }).join('')}</div>`;
  }
  if (v.type === 'haszon') {
    act += `<div class="box"><b>Járművek</b><span class="hint">Vásárolni, bérelni a helyszínen lehet, nyitvatartási időben.</span>${Object.entries(G.FLEET).map(([k, F]) => { const own = (S.fleet || []).find(x => x.type === k);
      return `<div class="specs1"><b>${esc(F.name)}</b> ${own ? `<span class="tag g">${own.own === 'saját' ? 'saját' : 'bérelt, ' + fmtDate(own.until) + '-ig'}</span>` : ''}<span class="hint">${esc(F.note)} Vétel ${eur(G.fleetPrice(v, k, 'buy'))} (utána ${eur(F.monthly)}/hó fenntartás), bérlés ${eur(G.fleetPrice(v, k, 'rent'))}/nap.</span>
      <div class="row">${[1, 3, 7].map(d => `<button class="btn sm" data-vrent="${k}:${d}" ${here && open && !(own && own.own === 'saját') ? '' : 'disabled'}>${d} nap: ${eur(G.fleetPrice(v, k, 'rent') * d)}</button>`).join('')}
      ${own && own.own === 'saját' ? `<button class="btn sm" data-vsell="${k}" ${here ? '' : 'disabled'}>Eladom</button>` : `<button class="btn sm" data-vbuy="${k}" ${here && open ? '' : 'disabled'}>Megveszem</button>`}</div></div>`; }).join('')}</div>`;
  }
  return `<button class="back" data-back>‹ Vissza a helyekhez</button><h2>${esc(v.name)}</h2>
  <p class="muted">${esc(G.TYPES[v.type].name)}${tierName(v) ? ' · ' + tierName(v) : ''} · ${esc(v.street)}, ${esc(v.town || v.d + ' kerület')} · ${esc(G.hoursText(v))} · <span class="tag ${open ? 'g' : 'w'}">${open ? 'most nyitva' : 'most zárva'}</span></p>${closed}${act}`;
}

function viewProp(id) {
  const S = G.S, d = PROPERTIES[id], p = G.prop(id), here = S.player.at.kind === 'prop' && S.player.at.id === id;
  const cars = G.carsAt(id);
  let act = '';
  if (!here) act += lookRow('prop', id) + travelBox(d, 'prop', id);
  const mk = d.market && G.marketOf(id);
  if (d.market && !p) act += mk ? `<div class="box"><b>${esc(d.occupant)} kiköltözik, az épület ${esc(B.MARKET_MODE[mk.mode])}</b><span class="hint">${mk.res ? `Lefoglaltad (${mk.res.how === 'buy' ? 'vétel' : 'bérlés'}), ${eur(mk.res.amt)} foglalóval. ${fmtDate(mk.res.until)}-ig írd alá a szerződést, különben a foglaló elvész.` : 'Nem tudni, meddig marad szabad: lehet, hogy hónapokig hirdetik, de az is lehet, hogy pár napon belül elviszi más. Bérelni vagy venni csak foglaló után lehet: azzal a tiéd marad, amíg aláírod a szerződést.'}</span>${mk.res ? '' : `<div class="row">${G.forRent(id) ? `<button class="btn sm" data-a="holdrent">Foglaló bérlésre (${eur(G.propDeposit(id, 'rent'))})</button>` : ''}${G.forSale(id) ? `<button class="btn sm" data-a="holdbuy">Foglaló vételre (${eur(G.propDeposit(id, 'buy'))})</button>` : ''}</div>`}</div>`
    : `<div class="box"><b>Foglalt</b><span class="hint">Most itt működik: ${esc(d.occupant)}. Ha kiadó vagy eladó lesz, értesítést kapsz.</span></div>`;
  const held = how => !G.needsHold(id) || (mk && mk.res && mk.res.how === how), cr = how => mk && mk.res && mk.res.how === how ? mk.res.amt : 0;
  if (!p && G.forRent(id)) act += `<div class="box"><b>Bérlés: ${eur(d.rent)}/hó</b><span class="hint">Kaució: ${eur(d.rent * 2)} (visszajár) + első havi díj.${cr('rent') ? ` A ${eur(cr('rent'))} foglalót beszámítják.` : ''}</span>${held('rent') ? `<button class="btn sm" data-a="rent">${G.needsHold(id) ? 'Aláírom a bérleti szerződést' : 'Kibérelem'}</button>` : '<span class="hint">Előbb foglalót kell tenned.</span>'}</div>`;
  if (G.forSale(id) && (!p || p.own === 'bérelt')) act += `<div class="box"><b>Vásárlás: ${eur(d.buy)}</b><span class="hint">Illetékkel és ügyvédi díjjal: ${eur(Math.round(d.buy * 1.04))}${cr('buy') ? `, ebből a ${eur(cr('buy'))} foglalót már kifizetted` : ''}. Utána nincs bérleti díj.</span>${held('buy') ? `<button class="btn sm" data-a="buyprop">${G.needsHold(id) ? 'Aláírom az adásvételi szerződést' : 'Megveszem'}</button>` : '<span class="hint">Előbb foglalót kell tenned.</span>'}</div>`;
  if (p && p.own === 'bérelt' && S.props.length > 1) act += `<button class="btn sm danger" data-a="endlease">Bérlet felmondása</button>`;
  if (p && (d.kind === 'telephely' || d.kind === 'szalon')) {
    const up = B.officeUp(id);
    act += `<div class="box"><b>${OFFICE_NAME[p.officeType] ? OFFICE_NAME[p.officeType][0].toUpperCase() + OFFICE_NAME[p.officeType].slice(1) : 'Iroda'}: ${p.office} munkahely</b><span class="hint">Itt dolgozik: ${B.staffAt(id).map(e => esc(e.name)).join(', ') || 'még senki'}.</span>${B.staffAt(id).length < p.office ? '<button class="btn sm" data-a="hireOpen">Alkalmazott felvétele…</button>' : ''}</div>`;
    if (p.officeUntil) act += `<div class="box"><b>Építkezés: ${esc(up ? up.name.toLowerCase() : 'iroda')}</b><span class="hint">Átadás: ${fmtDate(p.officeUntil)}. Addig a régi iroda használható.</span></div>`;
    else if (up) act += `<div class="box"><b>${esc(up.name)}</b><span class="hint">${up.seats} munkahely, ${up.days} nap alatt épül.${p.own === 'bérelt' ? ' Bérleményben a bérbeadóé marad, ha felmondod.' : ''}</span><button class="btn sm" data-a="officeup">Megrendelem (${eur(up.cost)})</button></div>`;
  }
  if (p && d.ws) {
    if (p.wsBuild) act += `<div class="box"><b>Építkezés: ${esc(SV.YARD_WS[p.wsBuild.k].name.toLowerCase())}</b><span class="hint">Átadás: ${fmtDate(p.wsBuild.until)}.</span></div>`;
    else act += SV.wsOptions(id).map(o => `<div class="box"><b>${p.ws ? 'Bővítés szervizcsarnokká' : esc(o.name) + ' építése'}</b><span class="hint">${esc(o.note)} ${o.days} nap alatt épül. Bérelni nem lehet, csak a telephely mellé építeni.${p.own === 'bérelt' ? ' Bérleményben a bérbeadóé marad, ha felmondod.' : ''}</span><button class="btn sm" data-ws="${o.k}">Megépíttetem (${eur(o.price)})</button></div>`).join('');
  } else if (p && d.kind === 'telephely' && d.size === 1) act += `<div class="box"><b>Műhely</b><span class="hint">A kis telephelyre nem fér műhely. Kis műhely a közepes és a nagy telephely mellé építhető, szervizcsarnok csak a nagy mellé.</span></div>`;
  if (p && d.dealerReady) act += p.dealer === 'open' ? `<div class="box"><b>Kereskedés: nyitva</b><span class="hint">Az itt álló autókat hirdetési díj nélkül árulhatod, és több vevő tér be.</span></div>`
    : p.dealer === 'pending' ? `<div class="box"><b>Kereskedési engedély: elbírálás alatt</b><span class="hint">A Kormányhivatal 14–21 napon belül dönt, e-mailben értesít.</span></div>`
      : `<div class="box"><b>Kereskedés nyitása</b><span class="hint">Engedély és ügyintézés: ${eur(B.DEALER_PERMIT.cost)}, elbírálás 14–21 nap. Feltétel: iroda a telephelyen.${p.office ? '' : ' Előbb alakíts ki irodát.'}</span><button class="btn sm" data-a="dealer" ${p.office ? '' : 'disabled'}>Engedélyt kérek</button></div>`;
  if (p && cars.length && S.props.length > 1) act += transferBox(id, cars, here);
  if (p && G.baysOf(id)) act += workshopBox(id);
  if (p && d.showroom) act += franchiseBox(id);
  return `<button class="back" data-back>‹ Vissza az ingatlanokhoz</button><h2>${esc(d.name)}</h2>
  <p class="muted">${esc(d.loc)} · ${d.slots} autó fér el${d.display ? ` · bemutatóterem ${d.display} autónak` : ''} · ${p ? p.own : 'nem a tiéd'}${d.note ? ' · ' + esc(d.note) : ''}</p>
  ${p ? `<h3>Itt álló autók (${cars.length}/${d.slots})</h3><div class="list">${cars.map(c => `<button class="item ph" data-open-car="${c.id}">${pimg(c)}<span class="t">${esc(carName(c))}</span><span class="p">${eur(value(c, G.nowYear()))}</span><span class="s">${esc(carStatus(c))}</span></button>`).join('') || '<p class="muted">Üres.</p>'}</div>` : ''}
  ${act}`;
}

// Moving cars to another of the player's places: own vehicle (up to 3 cars on a car transporter) or a tow truck each.
function transferBox(id, cars, here) {
  const S = G.S, own = G.transferOptions(id), movable = cars.filter(c => c.place.kind === 'prop' && !G.saleOf(c.id) && !c.booking && !c.svc && c.id !== S.player.carId);
  if (!movable.length) return '';
  const others = S.props.filter(p => p.id !== id);
  const tow = G.towCost(Math.hypot(PROPERTIES[others[0].id].x - PROPERTIES[id].x, PROPERTIES[others[0].id].z - PROPERTIES[id].z) * 0.13 * 1.3);
  return `<div class="box"><b>Autók átszállítása</b><span class="hint">Jelöld ki, melyiket vinnéd, és hová. Saját járművel csak üzemanyag kell, de neked kell vezetned${own.length ? '' : ' (platós autószállítót, autómentőt vagy utánfutót a haszonjármű-telepeken vehetsz vagy bérelhetsz)'}; trélerrel autónként fizetsz (kb. ${eur(tow)}-tól).</span>
    ${movable.map(c => `<label class="specs1"><input type="checkbox" data-tr="${c.id}"> ${esc(carName(c))} (${c.year})</label>`).join('')}
    <div class="row"><select id="trDest" aria-label="Hová">${others.map(p => `<option value="${p.id}">${esc(PROPERTIES[p.id].name)} (${G.freeSlots(p.id)} szabad hely)</option>`).join('')}</select></div>
    <div class="row">${own.map(o => `<button class="btn sm" data-trh="${o.type}" ${here && !G.busy() ? '' : 'disabled'}>${esc(o.name)}: max. ${o.cap}</button>`).join('')}<button class="btn sm" data-trh="tow">Trélert rendelek</button></div>
    ${own.length && !here ? '<span class="hint">Saját járművel csak akkor viheted, ha itt vagy.</span>' : ''}</div>`;
}
function workshopBox(id) {
  const p = G.prop(id), mechs = SV.mechsAt(id), jobs = SV.jobsAt(id), bays = G.baysOf(id);
  const eq = Object.entries(SV.EQUIPMENT).map(([k, e]) => `<div class="specs1"><b>${esc(e.name)}</b> ${p.equip[k] ? '<span class="tag g">megvan</span>' : `<button class="btn sm" data-eq="${k}">Megveszem: ${eur(SV.equipCost(id, k))}</button>`}<span class="hint">${esc(e.note)}${e.perBay ? ` (${bays} állás × ${eur(e.price)})` : ''}</span></div>`).join('');
  return `<div class="box"><b>Saját szerviz: ${bays} állás ${SV.ready(id) ? '<span class="tag g">működik</span>' : '<span class="tag w">még nem működik</span>'}</b>
  <span class="hint">A saját műhelyben csak az alkatrészt fizeted (a külső szerviz árának kb. fele), a munkát a szerelőid végzik. Ha nincs saját munka, külső ügyfelek autóit javítják (${SV.OUT_RATE} €/óra munkadíj, de nem mindig van ügyfél). ${p.ws ? `Fenntartás: ${eur(SV.YARD_WS[p.ws].upkeep)}/hó.` : `Rezsi: ${eur(SV.BAY_UPKEEP)}/állás/hó.`}</span>
  <div class="specs1"><b>${esc(SV.PERMIT.name)}</b> ${p.svcPermit ? '<span class="tag g">megvan</span>' : `<button class="btn sm" data-eq="permit">Intézem: ${eur(SV.PERMIT.cost)}</button>`}<span class="hint">Utána ${eur(SV.PERMIT.monthly)}/hó hulladékszállítás.</span></div>
  ${eq}
  <h3>Szerelők (${mechs.length}/${SV.mechSeats(id)})</h3>
  ${mechs.map(m => `<div class="specs1"><b>${esc(m.name)}</b> · ${esc(SV.ROLES[m.role].name)} · ${m.junior ? 'pályakezdő' : m.exp + ' év'} · bruttó ${eur(m.salary)}/hó <button class="btn sm danger" data-fm="${m.id}">Elbocsátás</button></div>`).join('') || '<p class="muted">Még nincs szerelőd.</p>'}
  ${mechs.length < SV.mechSeats(id) ? `<div class="row"><select id="mrole" aria-label="Munkakör">${Object.entries(SV.ROLES).map(([k, r]) => `<option value="${k}">${esc(r.name)} (kb. ${eur(r.base)}/hó)</option>`).join('')}</select><button class="btn sm" data-a="mechad">Álláshirdetés (${eur(SV.MECH_AD.cost)})</button></div>` : ''}
  ${S_mechAd(id)}
  ${jobs.length ? `<h3>Munkák a műhelyben</h3>${jobs.map(c => `<div class="specs1">${esc(carName(c))}: ${Math.round(SV.jobProgress(c) * 100)}% kész</div>`).join('')}` : ''}</div>`;
}
const S_mechAd = id => { const a = G.S.mechAd; return a && a.until > G.S.t && a.base === id ? `<span class="hint">Álláshirdetés fut (${esc(SV.ROLES[a.role].name)}) ${fmtDate(a.until)}-ig. A jelentkezések e-mailben jönnek.</span>` : ''; };
function franchiseBox(id) {
  const f = FR.contractAt(id);
  if (f) {
    const t = FR.TIERS[FR.tierOf(f.make)], n = MAKES[f.make].name;
    const st = { review: 'a jelentkezést vizsgálják', offer: 'szerződésajánlat vár rád a leveleid között', fitout: `arculat épül, kész: ${fmtDate(f.at)}`, open: `nyitva · idén eladva ${f.sold}/${t.target} új autó` }[f.state];
    return `<div class="box"><b>Márkakereskedés: ${esc(n)}</b><span class="hint">${st}</span><button class="btn sm" data-pc="brands">Márkák és rendelés…</button></div>`;
  }
  return `<div class="box"><b>Márkakereskedés</b><span class="hint">Ez a szalon alkalmas márkakereskedésnek. Egy márka importőrével kell szerződnöd: partnerdíj, arculati kialakítás és havi díj ellenében olcsóbban kapod az új autókat, de minden eladás után jutalékot kérnek.</span><button class="btn sm" data-pc="brands">Márkák és feltételek…</button></div>`;
}

function viewMoney() {
  const S = G.S;
  const rent = S.props.reduce((s, p) => s + (p.own === 'bérelt' ? PROPERTIES[p.id].rent : 0), 0);
  const wages = S.staff.reduce((a, e) => a + e.salary * (1 + B.EMPLOYER_TAX), 0), loans = S.loans.reduce((a, L) => a + L.payment, 0);
  const monthly = rent + LIVING_COST + S.cars.length * CAR_FEE + wages + loans;
  const stock = S.cars.reduce((s, c) => s + value(c, G.nowYear()), 0);
  return `<h2>Pénzügyek</h2>
  <div class="kpis"><div class="kpi"><span>Készpénz</span><b>${eur(S.money)}</b></div><div class="kpi"><span>Autók értéke</span><b>${eur(stock)}</b></div>
  <div class="kpi"><span>Havi fix költség</span><b>${eur(monthly)}</b></div><div class="kpi"><span>Eddigi haszon</span><b style="color:${S.stats.profit >= 0 ? 'var(--good)' : 'var(--bad)'}">${eur(S.stats.profit)}</b></div>
  <div class="kpi"><span>Vett autók</span><b>${S.stats.bought}</b></div><div class="kpi"><span>Eladott autók</span><b>${S.stats.sold}</b></div>
  <div class="kpi"><span>Szerelési tapasztalat</span><b>${G.DIY_LEVELS[G.diyLevel()].name}</b></div><div class="kpi"><span>Saját munkaórák</span><b>${Math.floor(G.diyXp())}</b></div></div>
  <p class="muted">Havonta: bérleti díj ${eur(rent)}, megélhetés ${eur(LIVING_COST)}, biztosítás és adó ${eur(S.cars.length * CAR_FEE)} (${CAR_FEE} €/autó)${wages ? `, bérek járulékkal ${eur(wages)}` : ''}${loans ? `, hiteltörlesztés ${eur(loans)}` : ''}. ${S.arrears ? '<b style="color:var(--bad)">Tartozásod van! Ha a következő hónap elejére sem rendezed, csődbe mész.</b>' : ''}</p>
  <div class="box"><b>Hitelek: ${B.debt() ? eur(B.debt()) + ' tartozás' : 'nincs'}</b><span class="hint">Hitelt a számítógépen, a Bank alkalmazásban igényelhetsz. Jelenlegi hitelkeret: ${eur(B.creditLimit())}.</span><button class="btn sm" data-pc="bank">Bank megnyitása</button></div>
  <h3>Könyvelés</h3><div class="ledger">${S.ledger.slice(0, 120).map(e => `<div><span>${fmtDate(e.t)}</span><span>${esc(e.desc)}</span><b class="${e.amount >= 0 ? 'plus' : 'minus'}">${e.amount >= 0 ? '+' : ''}${eur(e.amount)}</b></div>`).join('') || '<p class="muted">Még nincs tétel.</p>'}</div>`;
}

function viewLog() {
  return `<h2>Napló</h2><div class="log">${G.S.log.slice(0, 120).map(e => `<div class="${e.kind}"><time>${fmtDate(e.t)}</time>${esc(e.text)}</div>`).join('')}</div>`;
}

// Panel interactions
$('pbody').addEventListener('input', e => {
  if (e.target.id === 'fq') { ui.f.q = e.target.value; ui.refocus = true; renderPanel(true); }
});
$('pbody').addEventListener('change', e => {
  const pk = e.target.dataset && e.target.dataset.pf;
  if (pk) { (ui.pf ||= {})[pk] = e.target.value; renderPanel(true); return; }
  const fk = e.target.dataset && e.target.dataset.f;
  if (fk) { // market search fields: numbers apply when you leave the field or press Enter
    const f = ui.f;
    f[fk] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    if (fk === 'make') f.model = '';
    if (fk === 'sort') f.dir = (SORTS.find(x => x[0] === f.sort) || SORTS[0])[2]; // each sort starts in its natural direction
    refilter();
  }
});
$('pbody').addEventListener('click', e => {
  const ch = e.target.closest('[data-fchip]'), fb = e.target.closest('[data-fdir],[data-fadv],[data-fclear]');
  if (ch) { const [k, v] = ch.dataset.fchip.split('|'), a = ui.f[k]; ui.f[k] = a.includes(v) ? a.filter(x => x !== v) : [...a, v]; refilter(); return; }
  if (fb) {
    if (fb.hasAttribute('data-fdir')) ui.f.dir = ui.f.dir === 'asc' ? 'desc' : 'asc';
    if (fb.hasAttribute('data-fadv')) ui.f.open = !ui.f.open;
    if (fb.hasAttribute('data-fclear')) ui.f = { ...newFilter(), q: ui.f.q, sort: ui.f.sort, dir: ui.f.dir, open: ui.f.open };
    refilter(); return;
  }
  const t = e.target.closest('button'); if (!t) return;
  const S = G.S, v = ui.view || {};
  if (t.dataset.openListing) { open({ listing: t.dataset.openListing }); const l = G.listing(t.dataset.openListing); if (l) M.focus(l.x, l.z, 30); return; }
  if (t.dataset.openCar) { open({ car: t.dataset.openCar }, 'cars'); return; }
  if (t.dataset.openProp) { open({ prop: t.dataset.openProp }, 'props'); const d = PROPERTIES[t.dataset.openProp]; M.focus(d.x, d.z, 30); return; }
  if (t.dataset.openVenue) { open({ venue: t.dataset.openVenue }, 'places'); const d = G.VENUES[t.dataset.openVenue]; M.focus(d.x, d.z, 30); return; }
  if (t.hasAttribute('data-back')) { ui.view = null; renderPanel(true); return; }
  if (t.dataset.pc) { openPC(t.dataset.pc); return; }
  if (t.dataset.st) { staffAction(t.dataset.st, t.dataset.id); return; }
  if (t.dataset.look) { const [k, id] = t.dataset.look.split(':'); previewPlace(k, id); return; }
  if (t.dataset.onmap) { const [k, id] = t.dataset.onmap.split(':'), d = k === 'prop' ? PROPERTIES[id] : k === 'venue' ? G.VENUES[id] : G.listing(id); if (ui.preview) endPreview(); setView('map'); if (d) M.focus(d.x, d.z, 30); return; }
  if (t.dataset.go) {
    const [kind, id, mode] = t.dataset.go.split(':');
    const r = kind === 'listing' ? G.goToListing(id, mode) : kind === 'venue' ? G.goToVenue(id, mode) : G.goToProp(id, mode);
    if (r.err) toast(r.err, 'warn'); else if (!S.speed) { S.speed = 1; renderSpeed(); }
    renderPanel(); return;
  }
  const a = t.dataset.a, res = r => { if (r && r.err) toast(r.err, 'warn'); else if (r && r.msg) toast(r.msg, r.accepted ? 'good' : 'info'); renderPanel(true); };
  if (a === 'partsyard') { confirmDlg('Alkatrészek a bontónak', 'A bontó elviszi az összes még el nem kelt alkatrészt, nagyjából a becsült értékük feléért.', 'Eladom', () => res(G.sellPartsToYard())); return; }
  if (v.listing) {
    const id = v.listing, l = G.listing(id);
    if (a === 'deposit') { confirmDlg('Foglaló', `${carName(l.car)}: ${eur(G.carDeposit(l))} foglaló, ${G.CAR_HOLD_DAYS} napig a tiéd ${eur(G.lockedPrice(l))} áron. Ha addig nem veszed meg, a foglaló elvész.`, 'Lefoglalom', () => res(G.depositListing(id))); return; }
    if (a === 'look') res(G.lookAround(id));
    if (a === 'inspect') res(G.inspect(id));
    if (a === 'origin') res(X.originCheckListing(id));
    if (a === 'haggle') res(G.haggle(id, +$('offerIn').value));
    if (a === 'buy') buyDialog(id);
    return;
  }
  if (v.car) {
    const id = v.car, c = G.car(id);
    if (a === 'list') res(G.listForSale(id, +$('askIn').value));
    if (a === 'setask') { res(G.setAsk(id, +$('askIn').value)); toast('Az ár módosult.', 'good'); }
    if (a === 'unlist') res(G.unlist(id));
    if (a === 'setmin') res(B.setMinPrice(id, +$('minIn').value));
    if (a === 'clrmin') res(B.setMinPrice(id, 0));
    if (a === 'trader') confirmDlg('Eladás felvásárlónak', `A felvásárló azonnal fizet, de csak ${eur(G.traderPrice(c))} összeget ad érte.`, 'Eladom', () => { res(G.sellToTrader(id)); ui.view = null; renderPanel(true); });
    if (a === 'detail') res(G.detail(id));
    if (t.dataset.order) { const st = G.nearestStore(c), i = +t.dataset.order; confirmDlg('Alkatrész-rendelés', `${esc(st.name)}: ${eur(G.partsPrice(c, i, st))} + szállítás ${eur(G.deliverFee(st, c))}. Másnap kiszállítják oda, ahol az autó áll.`, 'Megrendelem', () => res(G.orderParts(id, i, st.id))); }
    if (t.dataset.diy) { const q = G.diyQuote(c, +t.dataset.diy); confirmDlg('Saját kezű javítás', `${faultName(c.faults[+t.dataset.diy])}: ${q.hours} óra munka, ennyi eséllyel rontod el: ${pct(q.botch)}. Ezalatt nem mehetsz sehová.`, 'Nekiállok', () => res(G.diyRepair(id, +t.dataset.diy))); }
    if (a === 'yard') yardDialog(c);
    if (a === 'dismantle') confirmDlg('Bontás', `${G.dismantleHours(c)} óra munka, ezalatt nem mehetsz sehová. Az ép alkatrészeket egyenként meghirdeted, a kaszni a vasátvevőé.`, 'Szétszedem', () => { const r = G.dismantle(id); if (r.err) toast(r.err, 'warn'); else { ui.view = null; renderPanel(true); } });
    if (a === 'personal') res(G.setPersonal(id));
    if (a === 'shop') shopDialog(id);
    if (a === 'unbook') res(G.cancelBooking(id));
    if (a === 'unsvc') res(X.cancelSvc(id));
    if (a === 'mot' || a === 'kozm' || a === 'ered') svcDialog(c, a);
    if (a === 'reg') confirmDlg('Átírás online', `${carName(c)}: ${eur(X.regFee(c))} illeték és díj, fél óra ügyintézés.`, 'Intézem', () => res(X.register(id)));
    if (a === 'regby') { const v = $('regEmp').value; res(X.assignReg(id, v === 'any' ? (B.leastLoaded() || {}).id : v)); }
    if (a === 'unregby') res(X.assignReg(id, null));
    if (a === 'regauto') res(X.setRegAuto($('regEmp').value));
    if (t.dataset.offer) {
      const [k, oid] = t.dataset.offer.split(':');
      if (k === 'acc') { res(G.acceptOffer(id, oid)); ui.view = null; renderPanel(true); }
      if (k === 'rej') res(G.rejectOffer(id, oid));
      if (k === 'ctr') { const r = G.counterOffer(id, oid, +$('ct_' + oid).value); res(r); if (!G.car(id)) { ui.view = null; renderPanel(true); } }
    }
    return;
  }
  if (v.venue) {
    const rr = r => { if (r && r.err) toast(r.err, 'warn'); renderPanel(true); };
    if (t.dataset.pbuy) { const [cid, i] = t.dataset.pbuy.split(':'); rr(G.buyPartsHere(cid, +i)); }
    if (t.dataset.vrent) { const [k, d] = t.dataset.vrent.split(':'); confirmDlg('Bérlés', `${G.FLEET[k].name}, ${d} nap.`, 'Kibérelem', () => rr(G.rentVehicle(k, +d))); }
    if (t.dataset.vbuy) { const k = t.dataset.vbuy; confirmDlg('Vásárlás', `${G.FLEET[k].name}: ${eur(G.fleetPrice(G.VENUES[v.venue], k, 'buy'))}, utána ${eur(G.FLEET[k].monthly)}/hó fenntartás.`, 'Megveszem', () => rr(G.buyVehicle(k))); }
    if (t.dataset.vsell) rr(G.sellVehicle(t.dataset.vsell));
    if (t.dataset.bid) { const lid = t.dataset.bid, r = X.setBid(v.venue, lid, +$('bid_' + lid).value, $('bd_' + lid).value); if (r.msg) toast(r.msg, 'good'); rr(r); }
    if (t.dataset.unbid) { const r = X.setBid(v.venue, t.dataset.unbid, 0); rr(r); }
  }
  if (v.prop) {
    const id = v.prop, d = PROPERTIES[id];
    if (a === 'holdrent' || a === 'holdbuy') { const how = a === 'holdbuy' ? 'buy' : 'rent'; confirmDlg('Foglaló', `${d.name}: ${eur(G.propDeposit(id, how))} foglaló. ${G.PROP_HOLD_DAYS[how]} napod lesz aláírni a ${how === 'buy' ? 'vételi' : 'bérleti'} szerződést; addig másnak nem adják ki. A foglalót beszámítják, de ha nem írod alá, elvész.`, 'Foglalót teszek', () => res(G.reserveProp(id, how))); return; }
    if (a === 'rent') confirmDlg('Bérlés', `${d.name}: kaució ${eur(d.rent * 2)} és első havi díj ${eur(d.rent)}. Utána havonta ${eur(d.rent)}.`, 'Kibérelem', () => res(G.rentProp(id)));
    if (a === 'buyprop') confirmDlg('Ingatlanvásárlás', `${d.name}: ${eur(Math.round(d.buy * 1.04) - (G.marketOf(id) && G.marketOf(id).res ? G.marketOf(id).res.amt : 0))} illetékkel együtt${G.marketOf(id) && G.marketOf(id).res ? ', a foglalón felül' : ''}.`, 'Megveszem', () => res(G.buyProp(id)));
    if (t.dataset.trh) { const ids = [...document.querySelectorAll('[data-tr]:checked')].map(x => x.dataset.tr); res(G.transferCars(id, $('trDest').value, ids, t.dataset.trh)); }
    if (a === 'officeup') { const u = B.officeUp(id); confirmDlg(u.name, `${u.seats} munkahely: ${eur(u.cost)}, ${u.days} nap.`, 'Megrendelem', () => res(B.upgradeOffice(id))); }
    if (t.dataset.ws) { const o = SV.wsOptions(id).find(x => x.k === t.dataset.ws); if (o) confirmDlg(o.name, `${o.note} Ár: ${eur(o.price)}, ${o.days} nap.`, 'Megépíttetem', () => res(SV.buildWs(id, o.k))); }
    if (a === 'dealer') confirmDlg('Kereskedési engedély', `Engedély és ügyintézés: ${eur(B.DEALER_PERMIT.cost)}. Elbírálás 14–21 nap.`, 'Beadom', () => res(B.applyDealer(id)));
    if (a === 'hireOpen') openPC('jobs');
    if (a === 'mechad') res(SV.postMechAd(id, $('mrole').value));
    if (t.dataset.eq === 'permit') confirmDlg('Szerviz bejelentése', `${SV.PERMIT.name}: ${eur(SV.PERMIT.cost)}, utána ${eur(SV.PERMIT.monthly)}/hó.`, 'Intézem', () => res(SV.applyPermit(id)));
    else if (t.dataset.eq) res(SV.buyEquip(id, t.dataset.eq));
    if (t.dataset.fm) { const m = G.S.mechs.find(x => x.id === t.dataset.fm); confirmDlg('Elbocsátás', `${m.name} egy havi bért és járulékot kap végkielégítésként.`, 'Elbocsátom', () => res(SV.fireMech(t.dataset.fm))); }
    if (a === 'endlease') { const pp = G.prop(id), built = pp.ws || pp.wsBuild || (pp.officeType && pp.officeType !== d.officeType); confirmDlg('Bérlet felmondása', `A kauciót visszakapod.${built ? ' Amit építtettél (műhely, iroda), a bérbeadóé marad.' : ''} Biztosan felmondod?`, 'Felmondom', () => { res(G.endLease(id)); ui.view = null; renderPanel(true); }); }
  }
});

// ---------- Dialogs ----------
function modal(html, onAction) {
  const root = $('modalRoot');
  root.innerHTML = `<div class="modal"><div class="dlg" role="dialog" aria-modal="true">${html}</div></div>`;
  const close = () => { root.innerHTML = ''; ui.menu = false; };
  root.querySelector('.modal').addEventListener('click', e => {
    if (e.target.classList.contains('modal')) return close();
    const b = e.target.closest('[data-a]'); if (b) onAction(b.dataset.a, close, root);
  });
  const f = root.querySelector('button,input,select'); if (f) f.focus();
  root.querySelector('.modal').addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
}
function confirmDlg(title, text, ok, fn) {
  modal(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="row" style="justify-content:flex-end"><button class="btn" data-a="no">Mégse</button><button class="btn main" data-a="yes">${esc(ok)}</button></div>`, (a, close) => { close(); if (a === 'yes') fn(); });
}

// Registration of a bought car: online, by the player or an employee.
function regBox(c) {
  const S = G.S, by = c.regBy && S.staff.find(e => e.id === c.regBy);
  const orig = X.originOk(c) ? '<span class="hint" style="color:var(--good)">✔ Eredetiségvizsgálat megvan.</span>'
    : `<span class="hint">Előbb eredetiségvizsgálat kell (${eur(X.ORIGIN_FEE)} + szállítás, vizsgaállomáson)${by ? `: ${esc(by.name)} ezt is lefoglalja` : ''}.</span>${c.svc && c.svc.svc === 'ered' ? '' : '<div class="row"><button class="btn sm" data-a="ered">Eredetiségvizsgálatra viszem…</button></div>'}`;
  return `<div class="box warnbox"><b>Át kell írni a cég nevére: ${fmtDate(c.regDue)}-ig</b>${orig}<span class="hint">Amíg nincs átírva, nem hirdetheted meg. Online intézhető: kb. ${eur(X.regFee(c))} illeték és díj.${c.regFined ? ' A határidő lejárt, a bírságot már kiszabták.' : ` Határidő után ${eur(X.REG_FINE)} bírság jár.`} Kereskedési engedéllyel nem kell átírni: az autó a kereskedői készletbe kerül.</span>
    ${by ? `<span class="hint">${esc(by.name)} intézi, munkaidőben (H–P 8–17).</span><div class="row"><button class="btn sm" data-a="unregby">Visszaveszem</button><button class="btn sm main" data-a="reg" ${G.busy() || !X.originOk(c) ? 'disabled' : ''}>Inkább most magam intézem</button></div>`
      : `<div class="row"><button class="btn sm main" data-a="reg" ${G.busy() || !X.originOk(c) ? 'disabled' : ''}>Átíratom online (fél óra)</button></div>
    ${S.staff.length ? `<div class="row"><select id="regEmp" aria-label="Munkatárs">${S.staff.map(e => `<option value="${e.id}">${esc(e.name)} (leterheltség ${B.loadOf(e).total}%)</option>`).join('')}${S.staff.length > 1 ? '<option value="any">Mindig a legkevésbé leterhelt munkatárs</option>' : ''}</select><button class="btn sm" data-a="regby">Rábízom</button><button class="btn sm" data-a="regauto">Mindig így legyen</button></div>` : '<span class="hint">Ha lesz alkalmazottad, rábízhatod.</span>'}`}
    ${S.regAuto ? `<span class="hint">Az új autók átírását automatikusan ${S.regAuto === 'any' ? 'a legkevésbé leterhelt munkatárs' : esc((S.staff.find(e => e.id === S.regAuto) || {}).name || '')} intézi.</span>` : ''}</div>`;
}
// Technical inspection or detailing: the nearest places, the price and the first free date.
function svcDialog(c, svc) {
  const type = X.svcType(svc), qs = X.nearest(type, c).map(v => X.svcQuote(c, svc, v.id)), nm = X.SVC_NAME[svc];
  modal(`<h2>${nm[0].toUpperCase() + nm.slice(1)}</h2><p class="hint">${esc(carName(c))}. Az időpontban elviszik, és ${svc === 'kozm' ? 'elkészülés után' : 'a vizsga után'} visszahozzák. Fizetni az elszállításkor kell.${svc === 'mot' && X.motFaults(c).length ? ` Figyelem: ismert hibái miatt most megbukna (${X.motFaults(c).map(f => esc(faultName(f))).join(', ')}).` : ''}</p>
  ${qs.map(q => `<button class="btn opt" data-a="v:${q.v.id}"><span>${esc(q.v.name)}<br><small>${esc(q.v.locShort)} · első időpont: ${fmtDate(q.at)} · díj ${eur(q.cost)} + szállítás ${eur(q.pickup)}</small></span><b>${eur(q.cost + q.pickup)}</b></button>`).join('')}
  <button class="btn" data-a="no">Mégse</button>`, (a, close) => {
    close(); if (!a.startsWith('v:')) return;
    const r = X.bookSvc(c.id, svc, a.slice(2)); if (r.err) toast(r.err, 'warn'); else toast(`Időpont: ${fmtDate(r.at)}.`, 'good'); renderPanel(true);
  });
}

function buyDialog(id) {
  const l = G.listing(id), bo = G.buyOptions(id);
  const price = l.agreed || (l.tries >= 3 && l.counter) || l.ask;
  if (G.S.money < price - (l.dep || 0)) { toast('Nincs elég pénzed.', 'warn'); return; }
  const props = bo.props.filter(p => p.free > 0);
  if (!props.length) { toast('Nincs szabad helyed, ahová az autót vihetnéd. Adj el egy autót, vagy bérelj helyet.', 'warn'); return; }
  modal(`<h2>${esc(carName(l.car))}: ${eur(price)}</h2>
  <label class="hint" for="dest">Hová viszed?</label><select id="dest">${props.map(p => `<option value="${p.id}">${esc(p.name)} (${p.free} szabad hely, ${p.km.toFixed(1)} km)</option>`).join('')}</select>
  ${bo.broken ? `<p class="hint">Ez az autó nem menetképes, csak trélerrel viheted el.</p>` : ''}${bo.canDrive ? `<button class="btn opt" data-a="drive"><span>Hazavezetem<br><small>Üzemanyag kb. ${eur(props[0].km * MODES.car.perKm)}. Útközben kiderülhet egy rejtett hiba.</small></span><b>Vezetek</b></button>` : bo.broken ? '' : `<p class="hint">A saját autóddal jöttél, így az újat trélerrel kell elvinni.</p>`}
  ${bo.own ? `<button class="btn opt" data-a="own"><span>${esc(bo.own.name)}<br><small>Csak üzemanyag, kb. ${eur(props[0].km * bo.own.perKm)}. Te viszed, lassabban.</small></span><b>Viszem</b></button>` : ''}
  <button class="btn opt" data-a="tow"><span>Trélert rendelek<br><small>Pár órán belül odaér.</small></span><b id="towp">${eur(props[0].tow)}</b></button>
  <button class="btn" data-a="no">Mégse</button>`, (a, close, root) => {
    const dest = root.querySelector('#dest').value;
    if (a === 'no') return close();
    if (a === 'drive' || a === 'tow' || a === 'own') { close(); const r = G.buy(id, price, a, dest); if (r.err) toast(r.err, 'warn'); else { ui.view = null; ui.tab = 'cars'; if (!G.S.speed) { G.S.speed = 1; renderSpeed(); } } renderPanel(true); }
  });
  const sel = $('dest'); sel.addEventListener('change', () => { const p = props.find(x => x.id === sel.value); $('towp').textContent = eur(p.tow); });
}

function yardDialog(c) {
  const ys = G.YARDS().map(v => ({ v, price: G.yardOffer(c, v) })).sort((a, b) => b.price - a.price);
  modal(`<h2>Eladás bontónak: ${esc(carName(c))}</h2><p class="hint">A bontó elszállítja az autót. Mindegyik másképp fizet, a messzebbiek levonják a szállítást.</p>
  ${ys.map(y => `<button class="btn opt" data-a="y:${y.v.id}"><span>${esc(y.v.name)}<br><small>${esc(y.v.locShort)} · ${esc(G.hoursText(y.v))}</small></span><b>${eur(y.price)}</b></button>`).join('')}
  <button class="btn" data-a="no">Mégse</button>`, (a, close) => {
    close(); if (a.startsWith('y:')) { const r = G.sellToYard(c.id, a.slice(2)); if (r.err) toast(r.err, 'warn'); ui.view = null; renderPanel(true); }
  });
}

function shopDialog(id) {
  const c = G.car(id);
  const items = [];
  c.faults.forEach((f, i) => { if (f.known && !f.fixed && f.cost > 0) { const q = G.repairQuote(c, i); items.push({ key: `f${i}`, it: { type: 'fault', idx: i }, name: f.id === 'rozsda' ? `Rozsdajavítás és fényezés (${Math.round(rustOf(c))}%, kerékívek, küszöb)` : `Javítás: ${faultName(f)}`, ...q }); } });
  for (const k in COMPONENTS) { const q = G.refurbQuote(c, k); if (q) items.push({ key: `c${k}`, it: { type: 'comp', comp: k }, name: `Felújítás: ${COMPONENTS[k].name} (${c.comps[k]} → ${q.target})`, ...q }); }
  if (!items.length) { toast('Nincs mit javítani ezen az autón.', 'info'); return; }
  const own = SV.myWorkshops().filter(SV.ready);
  // outside shops sorted by distance from the car; tyre shops only matter for tyre jobs
  const from = PROPERTIES[c.place.id] || G.playerPos();
  const ext = Object.values(G.VENUES).filter(v => v.type === 'szerviz' || v.type === 'gumis').sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z)).slice(0, 10);
  const where = () => { const el = $('modalRoot').querySelector('#shopWhere'); return el ? el.value : ext[0].id; };
  const sum = () => {
    const sel = [...$('modalRoot').querySelectorAll('input:checked')].map(i => items.find(x => x.key === i.value).it), w = where();
    if (!w.startsWith('own:')) {
      const q = G.shopQuote(c, sel, w), tr = G.shopTier(q.v);
      return { text: sel.length ? `Összesen: ${eur(q.cost + q.pickup)}` : 'Válassz munkát.', hint: `(${q.cost ? eur(q.cost) + ' munka, ' : ''}${eur(q.pickup)} szállítás) · ${q.hours} munkaóra · első szabad időpont: ${fmtDate(q.at)}, akkor jönnek az autóért és akkor fizetsz. ${tr.name}: ${tr.note || 'csak gumis munkát vállal, gyorsan.'} Nyitva: ${G.hoursText(q.v)}.${q.no.length ? ` Nem vállal ${q.no.length} kiválasztott munkát.` : ''}` };
    }
    const q = SV.ownQuote(w.slice(4), c, sel);
    return { text: `Alkatrész${q.transfer ? ' és szállítás' : ''}: ${eur(q.total)} · ${q.hours} munkaóra`, hint: q.missing.length ? `Hiányzik: ${q.missing.join(', ')}` : 'A munkát a szerelőid végzik.' };
  };
  const upd = () => { const r = sum(); $('shopSum').textContent = r.text; $('shopHint').textContent = r.hint; };
  const tierTag = v => v.type === 'gumis' ? 'gumis' : { kis: 'olcsó, kisebb', kozepes: 'közepes', nagy: 'drága, profi' }[v.tier];
  modal(`<h2>Szerviz: ${esc(carName(c))}</h2>
  <label class="hint" for="shopWhere">Hol javítsák?</label><select id="shopWhere">${own.map(w => `<option value="own:${w}" selected>Saját műhely: ${esc(PROPERTIES[w].name)}</option>`).join('')}${ext.map((v, i) => `<option value="${v.id}" ${!own.length && i === 0 ? 'selected' : ''}>${esc(v.name)} (${tierTag(v)}, ${esc(v.locShort)})</option>`).join('')}</select>
  <p class="hint">Válaszd ki a munkákat. Az ismeretlen hibákra a szerelő is rátalálhat. Az árak egy átlagos szerviz árai; a drágább szerviz többet kér, a kisebb kevesebbet.</p>
  <div>${items.map(x => `<label class="check"><input type="checkbox" value="${x.key}"><span>${esc(x.name)}<br><small class="muted">kb. ${x.hours} munkaóra</small></span><b>${eur(x.cost)}</b></label>`).join('')}</div>
  <p><b id="shopSum"></b> <span class="hint" id="shopHint"></span></p>
  <div class="row" style="justify-content:flex-end"><button class="btn" data-a="no">Mégse</button><button class="btn main" data-a="go">Megrendelem</button></div>`, (a, close, root) => {
    if (a === 'no') return close();
    const sel = [...root.querySelectorAll('input:checked')].map(i => items.find(x => x.key === i.value).it), w = where();
    const r = w.startsWith('own:') ? SV.sendToOwn(w.slice(4), id, sel) : G.sendToShop(id, sel, w); if (r.err) { toast(r.err, 'warn'); return; }
    close(); renderPanel(true);
  });
  upd();
  $('modalRoot').addEventListener('change', upd);
}

function gameOver() {
  G.S.speed = 0; renderSpeed();
  modal(`<h2>Csőd</h2><p>Két hónapig nem tudtad kifizetni a számláidat, a vállalkozásod megszűnt. A második esélyhez is kell egy kis kitartás: próbáld újra!</p><p class="hint">Vett autók: ${G.S.stats.bought} · eladott: ${G.S.stats.sold} · haszon: ${eur(G.S.stats.profit)}</p><button class="btn main" data-a="t">Vissza a főmenübe</button>`, () => { try { localStorage.removeItem(G.SAVE_KEY); } catch (e) { } location.reload(); });
}

// ---------- Toasts ----------
function toast(text, kind = 'info', openRef) {
  const el = document.createElement('div'); el.className = `toast ${kind}`;
  el.innerHTML = `<p>${esc(text)}</p>${openRef ? '<button>Megnyitás</button>' : ''}`;
  if (openRef) el.querySelector('button').onclick = () => { if (openRef.listing) open({ listing: openRef.listing }, 'market'); if (openRef.car) open({ car: openRef.car }, 'cars'); if (openRef.mail) openPC('mail', openRef.mail); el.remove(); };
  const box = $('toasts'); box.prepend(el);
  while (box.children.length > 4) box.lastChild.remove();
  setTimeout(() => { el.style.transition = 'opacity .4s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 450); }, kind === 'offer' || kind === 'bad' ? 9000 : 6000);
}

// ---------- Loop ----------
let last = performance.now(), lastPanel = 0, lastSync = 0;
function loop(now) {
  const S = G.S;
  const dt = Math.min(0.25, (now - last) / 1000); last = now;
  if (S && !$('game').classList.contains('gone')) {
    if (S.speed && !S.over && !ui.menu) G.advance(dt * BASE_RATE / 60 * S.speed);
    const min = Math.floor(S.t / 60000);
    if (min !== ui.lastMin) { ui.lastMin = min; renderHud(); renderStatus(); pcTick(); }
    if (ui.dirty || now - lastPanel > 2500) { lastPanel = now; renderPanel(false); }
    if (now - lastSync > 300) { lastSync = now; fitCtl(); const v = ui.view || {}, at = S.player.at; M.syncMap(S, PROPERTIES, SHOP, v.listing || v.prop || v.venue || (at.kind === 'listing' && !(S.player.task && S.player.task.type === 'trip') ? at.id : null) || (ui.tab === 'props' ? 'props' : ui.tab === 'places' ? 'places' : null)); syncPlace(); ui.hl = M.highlight(viewedPick()); renderStatus(); }
    if (C.pumpPhotos(8).length) fillPhotos();
    M.syncStaff(S.staff.map(e => ({ id: e.id, ...B.staffPos(e), moving: !!e.trip })));
    M.frame(S, G.playerPos());
  }
  requestAnimationFrame(loop);
}
addEventListener('visibilitychange', () => { if (document.hidden && G.S) G.save(); });
addEventListener('pagehide', () => { if (G.S) G.save(); });
window.SG = G; // handy for debugging from the browser console

// ---------- Team ----------
const stars = n => '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n);
function viewStaff() {
  const S = G.S;
  const offices = B.officeProps();
  let html = `<h2>Csapat</h2>`;
  if (S.mechs.length) html += `<h3>Szerelők</h3><div class="list">${S.mechs.map(m => `<button class="item" data-open-prop="${m.base}"><span class="t">${esc(m.name)}</span><span class="p">${eur(m.salary)}/hó</span><span class="s">${esc(SV.ROLES[m.role].name)} · ${esc(PROPERTIES[m.base].name)} · ${m.morale >= 45 ? 'elégedett' : 'elégedetlen'}</span></button>`).join('')}</div><h3>Iroda</h3>`;
  if (!offices.length) return html + `<p class="muted">Még nincs alkalmazottad. Ahhoz, hogy felvehess valakit, kell egy saját vagy bérelt telephely, rajta irodával. Ezt az Ingatlanok fülön intézheted.</p><button class="btn sm" data-t-go="props">Ingatlanok megnyitása</button>`;
  const total = offices.reduce((a, id) => a + B.seats(id), 0);
  html += `<p class="muted">${S.staff.length}/${total} munkahely foglalt. ${S.jobAd && S.jobAd.until > S.t ? `Álláshirdetésed fut: ${fmtDate(S.jobAd.until)}-ig.` : ''}</p><button class="btn sm" data-pc="jobs">Toborzás a számítógépen…</button>`;
  html += S.staff.map(e => {
    const months = Math.max(0, (S.t - e.hired) / (30 * 864e5));
    const rated = months >= 1;
    const sc = e.search || { max: Math.min(8000, Math.max(1500, Math.round(S.money / 2 / 500) * 500)), maxAge: 15, seg: '' };
    return `<div class="box"><b>${esc(e.name)}</b>${loadBox(e)}<span class="hint">Autóbeszerző és értékesítő · ${e.age} éves · ${e.junior ? 'pályakezdő' : `${e.exp} év tapasztalat, ebből ${e.roleExp} év hasonló munkakörben`} · ${esc(PROPERTIES[e.base].name)}</span>
    <div class="specs"><div><span>Fizetés (bruttó)</span>${eur(e.salary)}/hó</div><div><span>Teljesítmény</span>${rated ? stars(Math.max(1, Math.round(e.skill / 20))) : 'Egy hónap után derül ki'}</div><div><span>Hangulat</span>${e.morale >= 70 ? 'elégedett' : e.morale >= 45 ? 'rendben van' : e.morale >= 25 ? 'elégedetlen' : 'felmondani készül'}</div><div><span>Most</span>${esc(B.staffStatus(e))}</div>
    <div><span>Talált / megnézett</span>${e.stats.found} / ${e.stats.viewed}</div><div><span>Vett / eladott</span>${e.stats.bought} / ${e.stats.sold}</div></div>
    <label class="check"><input type="checkbox" data-st="search" data-id="${e.id}" ${e.search ? 'checked' : ''}><span>Keressen jó áron megvehető autókat (naponta jelent e-mailben)</span></label>
    <div class="filters"><label class="lf">Max. ár (€)<input type="number" id="smax_${e.id}" value="${sc.max}" inputmode="numeric"></label><label class="lf">Max. kor (év)<input type="number" id="sage_${e.id}" value="${sc.maxAge}" inputmode="numeric"></label>
    <select id="sseg_${e.id}" aria-label="Kategória">${[['', 'Bármilyen kategória'], ['kisautó', 'Kisautó'], ['kompakt', 'Kompakt'], ['közép', 'Középkategória'], ['SUV', 'SUV'], ['prémium', 'Prémium'], ['elektromos', 'Elektromos']].map(([k, n]) => `<option value="${k}" ${sc.seg === k ? 'selected' : ''}>${n}</option>`).join('')}</select><button class="btn sm" data-st="crit" data-id="${e.id}">Feltételek mentése</button></div>
    <span class="hint">Döntést nem hoz helyetted: csak ajánl, megnéz és alkuszik. Megvenni csak akkor veszi meg, ha szólsz.</span>
    <label class="check"><input type="checkbox" data-st="sell" data-id="${e.id}" ${e.sell ? 'checked' : ''}><span>Értékesítsen: tárgyaljon a vevőkkel a(z) ${esc(PROPERTIES[e.base].name)} autóinál</span></label>
    <div class="row"><input type="number" id="bon_${e.id}" value="${e.bonusPct}" style="width:90px" inputmode="numeric" aria-label="Jutalék százalék"><button class="btn sm" data-st="bonus" data-id="${e.id}">Jutalék a haszonból (%)</button></div>
    <span class="hint">Eddig kifizetett jutalék: ${eur(e.stats.bonus)}. A jutalék javítja a hangulatát.</span>
    <button class="btn sm danger" data-st="fire" data-id="${e.id}">Elbocsátás (végkielégítés: ${eur(Math.round(e.salary * (1 + B.EMPLOYER_TAX)))})</button></div>`;
  }).join('');
  return html;
}
// Workload scale: 0-200%, a mark at 100%; green, then orange, then red. Stress and slips below it.
const loadCol = L => L > 130 ? 'var(--bad)' : L > 100 ? 'var(--rust)' : L > 80 ? 'var(--warn)' : 'var(--good)';
function loadBox(e) {
  const { total: L, parts } = B.loadOf(e), st = Math.round(e.stress || 0), er = Math.round(B.errRate(e) * 100);
  return `<div class="load"><div class="lh"><span>Leterheltség</span><b style="color:${loadCol(L)}">${L}%${L > 100 ? ' · túlterhelt' : ''}</b></div>
    <div class="lbar"><i style="width:${Math.min(100, L / 2)}%;background:${loadCol(L)}"></i><u></u></div>
    <span class="hint">${parts.length ? parts.map(p => `${esc(p.name)}: ${p.pct}%`).join(' · ') : 'Nincs feladata.'}</span>
    <span class="hint">Stressz: <b style="color:${st >= 50 ? 'var(--bad)' : st >= 25 ? 'var(--warn)' : 'var(--good)'}">${st}/100, ${B.stressLabel(st)}</b>${er ? ` · hibázási esély: ${er}%` : ''}${e.stats.errors ? ` · eddigi hibák: ${e.stats.errors}` : ''}${L > 100 ? '. Ha sokáig így marad, egyre többet hibázik, és felmondhat. Vegyél fel még valakit, vagy vegyél át tőle feladatot.' : ''}</span></div>`;
}
function staffAction(a, id) {
  const S = G.S, e = S.staff.find(x => x.id === id); if (!e) return;
  const res = r => { if (r && r.err) toast(r.err, 'warn'); else if (r && r.msg) toast(r.msg, 'info'); renderPanel(true); };
  const crit = () => ({ max: +$('smax_' + id).value || 5000, maxAge: +$('sage_' + id).value || 15, seg: $('sseg_' + id).value });
  if (a === 'search') res(B.setSearch(id, e.search ? null : crit()));
  if (a === 'crit') { res(B.setSearch(id, crit())); toast(`${e.name} mostantól ezek szerint keres.`, 'good'); }
  if (a === 'sell') res(B.setSell(id, !e.sell));
  if (a === 'bonus') { res(B.setBonus(id, +$('bon_' + id).value)); toast('Jutalék beállítva.', 'good'); }
  if (a === 'fire') confirmDlg('Elbocsátás', `${e.name} egy havi bért és járulékot kap végkielégítésként.`, 'Elbocsátom', () => res(B.fire(id)));
}
$('pbody').addEventListener('click', e => { const b = e.target.closest('[data-t-go]'); if (b) { ui.tab = b.dataset.tGo; ui.view = null; renderPanel(true); } });

// ---------- Computer: mail, bank, jobs ----------
function renderPcBtn() { const n = G.S ? B.unread() : 0; $('pcN').textContent = n ? n : ''; $('pcN').className = n ? 'n' : ''; }
$('pcBtn').addEventListener('click', () => openPC('mail'));
function openPC(app = 'mail', mailId = null) {
  ui.pc = { app, mail: mailId }; ui.menu = false;
  if (mailId) B.readMail(mailId);
  const root = $('modalRoot');
  root.innerHTML = `<div class="modal"><div class="dlg pc" role="dialog" aria-modal="true" aria-label="Üzenetek"></div></div>`;
  const close = () => { root.innerHTML = ''; ui.pc = null; renderPcBtn(); ui.dirty = true; };
  root.querySelector('.modal').addEventListener('click', e => {
    if (e.target.classList.contains('modal')) return close();
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.close !== undefined) return close();
    if (d.app) { ui.pc.app = d.app; ui.pc.mail = null; }
    if (d.mail) { ui.pc.mail = d.mail; B.readMail(d.mail); }
    if (d.listback !== undefined) ui.pc.mail = null;
    if (d.ma) {
      const inp = root.querySelector('#mailIn');
      const r = B.mailAction(ui.pc.mail, d.ma, d.ref, inp ? +inp.value : undefined);
      if (r.err) toast(r.err, 'warn'); else if (r.msg) toast(r.msg, 'good');
      if (d.ma === 'open' && G.listing(d.ref)) { close(); open({ listing: d.ref }, 'market'); const l = G.listing(d.ref); M.focus(l.x, l.z, 30); return; }
      if (d.ma === 'open') toast('Ezt az autót közben eladták.', 'warn');
    }
    if (d.bank === 'apply') { const r = B.applyLoan(+root.querySelector('#loanAmt').value, +root.querySelector('#loanM').value); if (r.err) toast(r.err, 'warn'); else toast('Kérelem beadva. A bank e-mailben válaszol.', 'good'); }
    if (d.repay) confirmDlgInPc(() => { const r = B.repayLoan(d.repay); if (r.err) toast(r.err, 'warn'); });
    if (d.job === 'post') { const r = B.postJobAd(); if (r.err) toast(r.err, 'warn'); }
    if (d.fr) { const sel = root.querySelector('#frProp'); const r = FR.apply(d.fr, sel ? sel.value : null); if (r.err) toast(r.err, 'warn'); else toast('Jelentkezés elküldve. Az importőr e-mailben válaszol.', 'good'); }
    if (d.frq) { const r = FR.quitContract(d.frq); if (r.err) toast(r.err, 'warn'); }
    if (d.ord) { const r = FR.order(d.ord, +(root.querySelector('#on_' + d.ord) || {}).value || 1); if (r.err) toast(r.err, 'warn'); else toast('Megrendelve.', 'good'); }
    if (d.brand !== undefined) ui.pc.brand = d.brand || null;
    renderPC();
  });
  root.querySelector('.modal').addEventListener('input', e => { if (e.target.id === 'loanAmt' || e.target.id === 'loanM') loanPreview(); });
  root.querySelector('.modal').addEventListener('change', e => { if (e.target.id === 'loanM') loanPreview(); if (e.target.id === 'frProp') { ui.pc.frProp = e.target.value; renderPC(); } });
  root.querySelector('.modal').addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  renderPC();
}
function confirmDlgInPc(fn) { fn(); }
function brandsApp() {
  const S = G.S, sel = ui.pc.brand;
  const salons = S.props.filter(p => PROPERTIES[p.id].showroom).map(p => p.id);
  if (sel) {
    const mk = MAKES[sel], tier = FR.TIERS[FR.tierOf(sel)], f = FR.contractOf(sel), live = f && f.state !== 'ended';
    let h = `<button class="back" data-brand="">‹ Vissza a márkákhoz</button><h2>${esc(mk.name)} (${esc(mk.origin)}, ${tier.name})</h2><p class="hint">Importőr: ${esc(FR.importer(sel))}</p>`;
    if (FR.DIRECT_ONLY.includes(sel)) return h + '<p class="muted">Ez a márka csak közvetlenül, online értékesít, kereskedőkkel nem szerződik.</p>';
    h += `<div class="specs"><div><span>Egyszeri partnerdíj</span>${eur(tier.entry)}</div><div><span>Arculati kialakítás</span>${eur(tier.fitout)} · ${tier.fitDays} nap</div><div><span>Havi partnerdíj</span>${eur(tier.monthly)}</div><div><span>Kedvezmény a listaárból</span>${(tier.discount * 100).toFixed(1).replace('.', ',')}%</div><div><span>Jutalék eladásonként</span>${(tier.royalty * 100).toFixed(0)}% az eladási árból</div><div><span>Éves eladási cél</span>${tier.target} új autó</div></div>`;
    if (f && f.state === 'open') {
      h += `<h3>Új autó rendelése</h3><p class="hint">Szállítás 2–6 hét, a szalonba (${esc(PROPERTIES[f.prop].name)}, szabad hely: ${G.freeSlots(f.prop)}). Fizetés rendeléskor. Idén eladva: ${f.sold}/${tier.target}.</p>
      ${FR.orderable(sel).map(m => `<div class="box"><b>${esc(mk.name)} ${esc(m.name)}</b><span class="hint">${esc(m.seg)} · listaár ${eur(m.price)} · a te árad ${eur(FR.dealerCost(m.id))} · haszon a listaáron, jutalék után kb. ${eur(m.price - FR.dealerCost(m.id) - Math.round(m.price * tier.royalty))}</span><div class="row"><input type="number" id="on_${m.id}" value="1" min="1" max="10" style="width:70px" inputmode="numeric" aria-label="Darab"><button class="btn sm main" data-ord="${m.id}">Megrendelem</button></div></div>`).join('')}
      ${S.newOrders.filter(o => o.make === sel).length ? `<h3>Úton lévő rendelések</h3>${S.newOrders.filter(o => o.make === sel).map(o => `<div class="specs1">${esc(mk.name)} ${esc(MODEL[o.model].name)} · érkezik ${fmtDate(o.at)}</div>`).join('')}` : ''}
      <button class="btn sm danger" data-frq="${sel}">Szerződés felmondása</button>`;
      return h;
    }
    if (live) return h + `<p class="muted">${f.state === 'review' ? 'A jelentkezésedet vizsgálják.' : f.state === 'offer' ? 'A szerződésajánlat a leveleid között vár.' : `Az arculat épül, kész: ${fmtDate(f.at)}.`}</p>`;
    h += `<h3>Feltételek</h3>`;
    if (!salons.length) return h + `<p class="muted">Ehhez autószalon kell (Ingatlanok fül: a Váci úti vagy a Budaörsi úti szalon), kereskedési engedéllyel, értékesítőkkel és saját szervizzel.</p>${FR.requirements(sel, null).map(r => `<div class="specs1">${r.ok ? '✔' : '✘'} ${esc(r.text)}</div>`).join('')}`;
    const pid = ui.pc.frProp && salons.includes(ui.pc.frProp) ? ui.pc.frProp : salons[0];
    h += `<label class="hint" for="frProp">Telephely</label><select id="frProp">${salons.map(id => `<option value="${id}" ${id === pid ? 'selected' : ''}>${esc(PROPERTIES[id].name)}</option>`).join('')}</select>`;
    h += FR.requirements(sel, pid).map(r => `<div class="specs1" style="color:${r.ok ? 'var(--good)' : 'var(--bad)'}">${r.ok ? '✔' : '✘'} ${esc(r.text)}</div>`).join('');
    return h + `<button class="btn sm main" data-fr="${sel}">Jelentkezem partnernek</button>`;
  }
  return `<h2>Márkák</h2><p class="hint">Márkakereskedéshez sok pénz, autószalon, engedély, értékesítők és saját szerviz kell, és az importőr is jóvá kell hagyja. Cserébe az új autókat a listaár alatt kapod. Saját tőkéd most: ${eur(FR.equity())}.</p>
  <div class="mails">${Object.entries(MAKES).map(([k, mk]) => { const f = FR.contractOf(k), t = FR.TIERS[FR.tierOf(k)]; return `<button class="mrow" data-brand="${k}"><span class="mf">${esc(mk.name)}</span><span class="mt">${f && f.state !== 'ended' ? { review: 'elbírálás', offer: 'ajánlat', fitout: 'épül', open: 'partner' }[f.state] : FR.DIRECT_ONLY.includes(k) ? 'nincs kereskedő' : eur(t.entry + t.fitout)}</span><span class="ms">${esc(mk.origin)} · ${t.name}</span></button>`; }).join('')}</div>`;
}
function loanPreview() { const a = +$('loanAmt').value, m = +$('loanM').value; const el = $('loanPrev'); if (el) el.textContent = a >= 1000 ? `Havi törlesztő kb. ${eur(B.annuity(a, B.loanRate(), m))}, összesen ${eur(B.annuity(a, B.loanRate(), m) * m)}.` : ''; }

function renderPC() {
  const S = G.S, root = $('modalRoot').querySelector('.pc'); if (!root) return;
  const app = ui.pc.app, n = B.unread();
  const apps = [['mail', `Levelezés${n ? ` (${n})` : ''}`], ['bank', 'Bank'], ['jobs', 'Toborzás'], ['brands', 'Márkák']];
  let body = '';
  if (app === 'mail') {
    const m = ui.pc.mail && B.getMail(ui.pc.mail);
    if (m) {
      body = `<button class="back" data-listback>‹ Vissza a levelekhez</button><h2>${esc(m.subject)}</h2><p class="hint">Feladó: ${esc(m.from)} · ${fmtDate(m.t)}</p><div class="mailbody">${m.body.map(l => `<p>${esc(l)}</p>`).join('')}</div>
      ${m.actions.length && !m.done ? `<div class="box">${m.actions.some(a => a.input) ? `<label class="hint" for="mailIn">${esc(m.actions.find(a => a.input).inputLabel)}</label><input type="number" id="mailIn" value="${m.actions.find(a => a.input).input}" inputmode="numeric">` : ''}${m.actions.map(a => `<button class="btn sm ${a.a === 'hire' || a.a === 'hiremech' || a.a === 'frYes' || a.a === 'buy' || a.a === 'loanyes' || a.a === 'raise' ? 'main' : ''}" data-ma="${a.a}" data-ref="${a.ref || ''}">${esc(a.label)}</button>`).join('')}</div>` : m.done && m.actions.length ? '<p class="hint">Erre a levélre már válaszoltál.</p>' : ''}`;
    } else {
      body = `<h2>Levelezés</h2><div class="mails">${S.mail.map(x => `<button class="mrow ${x.read ? '' : 'unread'}" data-mail="${x.id}"><span class="mf">${esc(x.from)}</span><span class="mt">${fmtDate(x.t)}</span><span class="ms">${esc(x.subject)}</span></button>`).join('') || '<p class="muted">Nincs levél.</p>'}</div>`;
    }
  } else if (app === 'bank') {
    const lim = B.creditLimit(), rate = B.loanRate();
    body = `<h2>${B.BANK}</h2><div class="kpis"><div class="kpi"><span>Hitelkeret</span><b>${eur(lim)}</b></div><div class="kpi"><span>Éves kamat</span><b>${(rate * 100).toFixed(1)}%</b></div></div>
    <p class="hint">A keret az autóid értékétől, a saját ingatlanaidtól, az eladásaidtól és attól függ, van-e kereskedésed. Tartozás mellett nem hiteleznek.</p>
    ${S.loans.length ? `<h3>Futó hitelek</h3>${S.loans.map(L => `<div class="box"><b>${eur(L.principal)} · ${L.months} hónap · ${(L.rate * 100).toFixed(1)}%</b><span class="hint">Havi törlesztő: ${eur(L.payment)} · Befizetve: ${L.paid}/${L.months} · Hátralék: ${eur(L.left)}</span><button class="btn sm" data-repay="${L.id}">Előtörlesztés: ${eur(Math.round(L.left * 1.01))}</button></div>`).join('')}` : ''}
    <h3>Hitelkérelem</h3>${S.bankReq ? '<p class="muted">Egy kérelmed elbírálás alatt van.</p>' : `<div class="box"><label class="hint" for="loanAmt">Összeg (€)</label><input type="number" id="loanAmt" value="${Math.min(lim, 5000) || 1000}" inputmode="numeric"><label class="hint" for="loanM">Futamidő</label><select id="loanM">${[12, 24, 36, 60].map(m => `<option value="${m}" ${m === 24 ? 'selected' : ''}>${m} hónap</option>`).join('')}</select><span class="hint" id="loanPrev"></span><button class="btn sm main" data-bank="apply">Kérelem beadása</button></div>`}`;
  } else if (app === 'jobs') {
    const offices = B.officeProps(), free = B.freeSeat();
    const open = S.mail.filter(m => m.kind === 'cv' && !m.done);
    body = `<h2>Toborzás</h2>${!offices.length ? '<p class="muted">Alkalmazottat csak irodával rendelkező telephelyre vehetsz fel. Bérelj telephelyet, és alakíts ki rajta irodát.</p>' : `<p class="muted">Munkahelyek: ${offices.map(id => `${esc(PROPERTIES[id].name)} ${B.staffAt(id).length}/${B.seats(id)}`).join(' · ')}</p>
    ${S.jobAd && S.jobAd.until > S.t ? `<div class="box"><b>Álláshirdetés fut</b><span class="hint">Autóbeszerző és értékesítő · lejár: ${fmtDate(S.jobAd.until)}. A jelentkezések e-mailben jönnek.</span></div>` : `<div class="box"><b>Autóbeszerző és értékesítő</b><span class="hint">Jó áron megvehető autókat keres, megnézi és lealkudja őket, eladáskor tárgyal a vevőkkel. Hirdetés ${B.JOB_AD.days} napra: ${eur(B.JOB_AD.cost)}. Bér mellett 13% munkáltatói járulék is fizetendő.</span><button class="btn sm main" data-job="post" ${free ? '' : 'disabled'}>Álláshirdetés feladása</button>${free ? '' : '<span class="hint">Nincs szabad munkahely.</span>'}</div>`}
    <h3>Beérkezett jelentkezések (${open.length})</h3>${open.map(m => { const c = m.data.cand; return `<button class="mrow ${m.read ? '' : 'unread'}" data-app="mail" data-mail="${m.id}"><span class="mf">${esc(c.name)}, ${c.age}</span><span class="mt">${eur(c.demand)}/hó</span><span class="ms">${c.junior ? 'Pályakezdő' : `${c.exp} év tapasztalat, ${c.roleExp} év hasonló munkakörben`}</span></button>`; }).join('') || '<p class="muted">Még nincs jelentkező.</p>'}`}`;
  }
  else if (app === 'brands') body = brandsApp();
  root.innerHTML = `<div class="pcbar"><b>Üzenetek</b><span class="hint">${esc(S.company)} · <span id="pcClock">${pcClock()}</span></span><button class="btn sm" data-close>Bezárás</button></div><div class="pcwrap"><nav class="pcapps">${apps.map(([k, n]) => `<button class="${app === k ? 'on' : ''}" data-app="${k}">${n}</button>`).join('')}</nav><div class="pcmain">${body}</div></div>`;
  if (app === 'bank') loanPreview();
  ui.pc.n = S.mail.length;
}
// While the messages are open the game runs on: the clock in the bar ticks, and new mail shows up in the lists.
const pcClock = () => `${fmtDate(G.S.t)}${G.S.speed ? '' : ' · szünet'}`;
function pcTick() {
  if (!ui.pc || !$('modalRoot').querySelector('.pc')) return;
  const el = $('pcClock'); if (el) el.textContent = pcClock();
  if (G.S.mail.length !== ui.pc.n && !ui.pc.mail && (ui.pc.app === 'mail' || ui.pc.app === 'jobs')) { const m = $('modalRoot').querySelector('.pcmain'), st = m ? m.scrollTop : 0; renderPC(); const m2 = $('modalRoot').querySelector('.pcmain'); if (m2) m2.scrollTop = st; }
}
