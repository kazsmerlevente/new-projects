// Procedural cars: a smooth lofted body built from each model's real dimensions, a painted texture atlas
// (lights, grille, plates, panel gaps, wear) and detailed wheels. Look follows make, model, year and condition.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';
import { MODEL, COLORS, FAULT } from '../data/catalog.js';
import { genOf, bodyOf } from '../data/gens.js';
import { FRONT, REAR, GRILLE, BADGE, designOf } from './design.js';
import { studioHDR } from './assets.js';

const hexOf = name => (COLORS.find(c => c.name === name) || COLORS[0]).hex;
function rng(seed) { let s = 0; for (const ch of String(seed)) s = (s * 31 + ch.charCodeAt(0)) | 0; s = Math.abs(s) % 2147483646 + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Real-world size of the cars each model stands for: length, width (no mirrors), height, wheelbase, wheel radius.
const SPEC = {
  'volkner-pollo': [4.05, 1.75, 1.46, 2.56, 0.31], 'volkner-golfo': [4.28, 1.79, 1.46, 2.63, 0.32], 'volkner-passant': [4.77, 1.83, 1.51, 2.79, 0.33],
  'volkner-tiguro': [4.51, 1.84, 1.67, 2.68, 0.36], 'skodia-fabio': [4.0, 1.73, 1.47, 2.47, 0.31], 'skodia-octavio': [4.69, 1.81, 1.47, 2.68, 0.32],
  'skodia-superbo': [4.86, 1.86, 1.47, 2.84, 0.33], 'opal-korsa': [4.02, 1.74, 1.48, 2.51, 0.31], 'opal-astro': [4.37, 1.81, 1.48, 2.66, 0.32],
  'opal-insigno': [4.83, 1.86, 1.46, 2.83, 0.33], 'fordan-fiest': [4.04, 1.73, 1.48, 2.49, 0.31], 'fordan-fokus': [4.36, 1.82, 1.47, 2.65, 0.32],
  'fordan-mondeon': [4.87, 1.85, 1.5, 2.85, 0.33], 'suzuka-swifty': [3.84, 1.73, 1.5, 2.45, 0.3], 'suzuka-vitarra': [4.17, 1.78, 1.61, 2.5, 0.34],
  'suzuka-ignes': [3.7, 1.66, 1.6, 2.43, 0.31], 'toyoda-yarin': [3.94, 1.7, 1.5, 2.51, 0.3], 'toyoda-corollo': [4.63, 1.78, 1.44, 2.7, 0.32],
  'toyoda-rav5': [4.6, 1.85, 1.69, 2.69, 0.36], 'renaud-clion': [4.05, 1.73, 1.44, 2.58, 0.31], 'renaud-megano': [4.36, 1.81, 1.45, 2.67, 0.32],
  'dacio-sandor': [4.07, 1.73, 1.52, 2.59, 0.31], 'dacio-daster': [4.34, 1.8, 1.69, 2.67, 0.36], 'peugo-280': [4.05, 1.75, 1.43, 2.54, 0.31],
  'peugo-380': [4.25, 1.82, 1.46, 2.62, 0.32], 'peugo-3800': [4.45, 1.84, 1.62, 2.68, 0.35], 'fiato-pandino': [3.65, 1.64, 1.55, 2.3, 0.29],
  'fiato-cinque': [3.57, 1.63, 1.49, 2.3, 0.29], 'hyundo-i33': [4.34, 1.79, 1.46, 2.65, 0.32], 'hyundo-tucsan': [4.48, 1.85, 1.65, 2.67, 0.36],
  'kiara-cido': [4.31, 1.8, 1.47, 2.65, 0.32], 'kiara-sportaga': [4.48, 1.86, 1.65, 2.67, 0.36], 'hondo-civix': [4.52, 1.8, 1.43, 2.7, 0.32],
  'hondo-crw': [4.6, 1.86, 1.68, 2.66, 0.36], 'mazdo-3': [4.46, 1.8, 1.44, 2.73, 0.33], 'mazdo-cx50': [4.55, 1.84, 1.68, 2.7, 0.36],
  'bavarra-b3': [4.71, 1.83, 1.44, 2.85, 0.33], 'bavarra-b5': [4.96, 1.87, 1.48, 2.98, 0.34], 'bavarra-bx5': [4.92, 2.0, 1.75, 2.98, 0.38],
  'mercedor-c': [4.75, 1.82, 1.44, 2.86, 0.33], 'mercedor-e': [4.95, 1.85, 1.47, 2.94, 0.34], 'mercedor-glx': [4.66, 1.89, 1.7, 2.87, 0.37],
  'audex-ax3': [4.34, 1.81, 1.43, 2.64, 0.32], 'audex-ax4': [4.76, 1.84, 1.43, 2.82, 0.33], 'audex-ax6': [4.94, 1.89, 1.46, 2.92, 0.34],
  'audex-qx5': [4.66, 1.89, 1.66, 2.82, 0.37], 'teslo-t3': [4.69, 1.85, 1.44, 2.88, 0.34], 'teslo-ty': [4.75, 1.92, 1.62, 2.89, 0.37],
  'volkner-touro': [4.53, 1.83, 1.66, 2.79, 0.33],
  'volkner-jetto': [4.64, 1.78, 1.45, 2.65, 0.32],
  'volkner-tuareg': [4.88, 1.98, 1.72, 2.9, 0.38],
  'volkner-idtres': [4.26, 1.81, 1.57, 2.77, 0.34],
  'volkner-idsiete': [4.96, 1.86, 1.54, 2.97, 0.35],
  'skodia-rapido': [4.48, 1.71, 1.46, 2.6, 0.31],
  'skodia-yetto': [4.22, 1.79, 1.69, 2.58, 0.33],
  'skodia-karoko': [4.38, 1.84, 1.6, 2.64, 0.35],
  'skodia-kodiako': [4.7, 1.88, 1.68, 2.79, 0.36],
  'skodia-scalo': [4.36, 1.79, 1.47, 2.65, 0.32],
  'skodia-kamico': [4.24, 1.79, 1.53, 2.65, 0.33],
  'skodia-enyako': [4.65, 1.88, 1.62, 2.77, 0.37],
  'opal-zafiro': [4.66, 1.88, 1.66, 2.76, 0.33],
  'opal-mokko': [4.15, 1.79, 1.53, 2.56, 0.33],
  'fordan-cmaxo': [4.38, 1.83, 1.61, 2.65, 0.32],
  'fordan-kugo': [4.61, 1.88, 1.67, 2.71, 0.36],
  'fordan-pumo': [4.21, 1.81, 1.54, 2.59, 0.34],
  'suzuka-sx5': [4.3, 1.79, 1.59, 2.6, 0.33],
  'suzuka-altro': [3.5, 1.6, 1.47, 2.36, 0.28],
  'toyoda-aygon': [3.47, 1.62, 1.46, 2.34, 0.28],
  'toyoda-auriso': [4.33, 1.76, 1.48, 2.6, 0.32],
  'toyoda-avensa': [4.82, 1.81, 1.48, 2.7, 0.32],
  'toyoda-chq': [4.39, 1.8, 1.56, 2.64, 0.35], 'toyoda-camro': [4.89, 1.84, 1.45, 2.83, 0.33],
  'toyoda-priuso': [4.6, 1.76, 1.47, 2.75, 0.32],
  'toyoda-hilo': [5.33, 1.86, 1.82, 3.09, 0.38],
  'fordan-rangero': [5.36, 1.86, 1.82, 3.22, 0.38], 'nissano-navaro': [5.33, 1.85, 1.80, 3.15, 0.38], 'volkner-amaro': [5.25, 1.94, 1.83, 3.10, 0.38],
  'renaud-twingon': [3.6, 1.65, 1.55, 2.49, 0.29],
  'renaud-zoey': [4.09, 1.73, 1.56, 2.59, 0.31],
  'dacio-logano': [4.4, 1.73, 1.52, 2.63, 0.31],
  'peugo-260': [3.84, 1.67, 1.43, 2.44, 0.3],
  'peugo-2800': [4.3, 1.77, 1.55, 2.6, 0.33],
  'peugo-580': [4.75, 1.86, 1.4, 2.79, 0.33],
  'citroan-z3': [4.0, 1.75, 1.47, 2.54, 0.31],
  'citroan-z4': [4.33, 1.8, 1.5, 2.67, 0.32],
  'citroan-xsaro': [4.19, 1.71, 1.4, 2.54, 0.3],
  'citroan-picasa': [4.43, 1.83, 1.62, 2.79, 0.32],
  'fiato-punta': [4.06, 1.69, 1.49, 2.51, 0.3],
  'fiato-tippo': [4.37, 1.79, 1.5, 2.64, 0.32],
  'seato-ibizo': [4.06, 1.78, 1.44, 2.56, 0.31],
  'seato-leono': [4.37, 1.8, 1.45, 2.69, 0.32],
  'seato-ateco': [4.38, 1.84, 1.6, 2.64, 0.35],
  'hyundo-i22': [4.04, 1.78, 1.45, 2.58, 0.31],
  'hyundo-ix36': [4.41, 1.82, 1.66, 2.64, 0.35],
  'hyundo-konna': [4.2, 1.8, 1.57, 2.6, 0.34],
  'kiara-piccano': [3.6, 1.6, 1.49, 2.4, 0.28],
  'kiara-nirro': [4.42, 1.83, 1.55, 2.72, 0.34],
  'kiara-sorrenta': [4.81, 1.9, 1.7, 2.82, 0.37],
  'nissano-mikro': [3.82, 1.66, 1.52, 2.43, 0.3],
  'nissano-qashqo': [4.42, 1.84, 1.62, 2.67, 0.35],
  'nissano-juko': [4.21, 1.8, 1.6, 2.64, 0.34],
  'nissano-leafo': [4.49, 1.79, 1.54, 2.7, 0.32],
  'hondo-accordo': [4.73, 1.84, 1.44, 2.7, 0.33],
  'mazdo-6': [4.87, 1.84, 1.45, 2.83, 0.33],
  'mazdo-mx6': [3.92, 1.74, 1.23, 2.31, 0.31],
  'bavarra-bx3': [4.71, 1.89, 1.68, 2.86, 0.37],
  'bavarra-b7': [5.26, 1.9, 1.48, 3.21, 0.35],
  'bavarra-bi3': [4.01, 1.78, 1.6, 2.57, 0.36],
  'mercedor-a': [4.42, 1.8, 1.44, 2.73, 0.32],
  'mercedor-b': [4.42, 1.8, 1.56, 2.73, 0.33],
  'mercedor-s': [5.18, 1.92, 1.5, 3.11, 0.35],
  'audex-qx3': [4.48, 1.86, 1.6, 2.68, 0.35],
  'audex-qx7': [5.06, 1.97, 1.74, 3.0, 0.38],
  'audex-ttx': [4.18, 1.83, 1.37, 2.5, 0.33],
  'audex-qx4e': [4.59, 1.87, 1.61, 2.76, 0.37],
  'audex-etrona': [4.9, 1.94, 1.63, 2.93, 0.38],
  'audex-etronagt': [4.99, 1.96, 1.4, 2.9, 0.36],
  'teslo-ts': [4.97, 1.96, 1.45, 2.96, 0.35],
  'teslo-tx': [5.04, 2.0, 1.68, 2.97, 0.37],
  'volvar-v77': [4.82, 1.86, 1.55, 2.82, 0.33],
  'volvar-xz60': [4.69, 1.9, 1.66, 2.87, 0.37],
  'volvar-s44': [4.37, 1.8, 1.42, 2.65, 0.32],
  'volvar-s66': [4.76, 1.85, 1.43, 2.87, 0.33],
  'minni-hatch': [3.88, 1.73, 1.41, 2.5, 0.3],
  'minni-countryo': [4.3, 1.82, 1.56, 2.67, 0.34],
  'alfa-158': [4.43, 1.75, 1.41, 2.6, 0.31],
  'alfa-giuletto': [4.35, 1.8, 1.47, 2.63, 0.32],
  'alfa-stelvo': [4.69, 1.9, 1.67, 2.82, 0.37],
  'jeepo-compasso': [4.4, 1.82, 1.63, 2.64, 0.35],
  'landrovar-freelando': [4.5, 1.91, 1.74, 2.66, 0.37],
  'landrovar-discovera': [4.96, 2.0, 1.89, 2.92, 0.39],
  'landrovar-range': [5.0, 2.05, 1.87, 3.0, 0.4],
  'lexor-iz': [4.71, 1.84, 1.43, 2.8, 0.33],
  'lexor-nz': [4.66, 1.87, 1.66, 2.69, 0.36],
  'lexor-cz': [4.35, 1.77, 1.46, 2.6, 0.32],
  'porscha-caymo': [4.93, 1.98, 1.7, 2.9, 0.38],
  'porscha-macano': [4.73, 1.92, 1.62, 2.81, 0.37],
  'porscha-919': [4.52, 1.85, 1.3, 2.45, 0.34],
  'mgx-xs': [4.32, 1.81, 1.65, 2.59, 0.33],
  'mgx-x4': [4.29, 1.84, 1.5, 2.71, 0.33],
  'mgx-hx': [4.67, 1.89, 1.66, 2.76, 0.36],
  'byda-atta3': [4.46, 1.88, 1.62, 2.72, 0.35],
  'byda-dolfino': [4.29, 1.77, 1.57, 2.7, 0.32],
  'byda-sealo': [4.8, 1.88, 1.46, 2.92, 0.35],
};
// Front-end design language per make.
const STYLE = {
  volkner: { grille: 'bars', hl: 'slim', wheel: 5 }, skodia: { grille: 'butterfly', hl: 'sharp', wheel: 10 }, opal: { grille: 'wing', hl: 'wing', wheel: 5 },
  fordan: { grille: 'trapez', hl: 'swept', wheel: 10 }, suzuka: { grille: 'slim', hl: 'round', wheel: 5 }, toyoda: { grille: 'slim', hl: 'swept', wheel: 10 },
  renaud: { grille: 'slim', hl: 'cshape', wheel: 5 }, dacio: { grille: 'dacio', hl: 'sharp', wheel: 'steel' }, peugo: { grille: 'wide', hl: 'fang', wheel: 10 },
  fiato: { grille: 'small', hl: 'round', wheel: 'steel' }, hyundo: { grille: 'cascade', hl: 'swept', wheel: 5 }, kiara: { grille: 'tiger', hl: 'swept', wheel: 5 },
  hondo: { grille: 'slim', hl: 'sharp', wheel: 10 }, mazdo: { grille: 'shield', hl: 'slim', wheel: 10 }, bavarra: { grille: 'kidney', hl: 'twin', wheel: 'multi' },
  mercedor: { grille: 'star', hl: 'sharp', wheel: 'multi' }, audex: { grille: 'frame', hl: 'slim', wheel: 'multi' }, teslo: { grille: 'none', hl: 'slim', wheel: 'aero' },
  citroan: { grille: 'wing', hl: 'slim', wheel: 10 }, seato: { grille: 'trapez', hl: 'sharp', wheel: 5 }, nissano: { grille: 'shield', hl: 'swept', wheel: 10 },
  volvar: { grille: 'frame', hl: 'sharp', wheel: 'multi' }, minni: { grille: 'small', hl: 'round', wheel: 'multi' }, alfa: { grille: 'shield', hl: 'slim', wheel: 'multi' },
  jeepo: { grille: 'bars', hl: 'round', wheel: 5 }, landrovar: { grille: 'bars', hl: 'slim', wheel: 'multi' }, lexor: { grille: 'cascade', hl: 'sharp', wheel: 'multi' },
  porscha: { grille: 'none', hl: 'round', wheel: 'multi' }, mgx: { grille: 'wide', hl: 'swept', wheel: 10 }, byda: { grille: 'none', hl: 'slim', wheel: 'aero' },
};
// the make as written on the car where a design spells it out instead of a badge
const MAKE_WORD = { skodia: 'SKODIA' };
const FAST = new Set(['skodia-superbo', 'teslo-t3', 'opal-insigno', 'audex-ax6', 'toyoda-priuso', 'audex-etronagt', 'teslo-ts', 'byda-sealo']);

// Monotone cubic interpolation (no overshoot) through sorted points.
function pchip(pts) {
  const n = pts.length, xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 3 * (d[i - 1] + d[i]) / ((2 * d[i] + d[i - 1]) / d[i - 1] + (d[i] + 2 * d[i - 1]) / d[i]);
  return x => {
    if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

// Everything about the shape of one car, in metres. x: rear -> front, y up, z right side positive.
export function carShape(car, year) {
  // the generation this car's year belongs to: its own size, design era and profile tweaks (js/data/gens.js)
  const model = MODEL[car.model], gen = genOf(model.id, car.year), G = (gen && gen.s) || {};
  const base = SPEC[model.id] || [4.4, 1.8, 1.47, 2.65, 0.32], s = gen ? [...gen.d, base[4]] : base;
  // mpv and van share the wagon profile (their real sizes do the rest); pickups are a double cab and an open bed with suv
  // heights; coupes are fastbacks with two doors
  const body = G.body || model.body;
  const era = gen && gen.era != null ? gen.era : car.year < 2002 ? 0 : car.year < 2012 ? 1 : 2, t = { mpv: 'wagon', van: 'wagon', coupe: 'hatch', fast: 'hatch' }[body] || body, suv = t === 'suv' || t === 'pickup';
  // without generation data, older cars are scaled down a little from today's size
  const k = gen ? 1 : [0.95, 0.98, 1][era];
  const L = s[0] * k, W = s[1] * (gen || era ? 1 : 0.96), H = s[2] * (gen || era ? 1 : 1.01), wb = s[3] * k;
  const r = s[4] + (body === 'wagon' ? [0, 0.006, 0.015][era] : 0) - [0.025, 0.01, 0][era] - (gen ? clamp((base[3] - s[3]) * 0.06, 0, 0.03) : 0);
  const hw = W / 2 - 0.015, xf = L / 2, xr = -L / 2, ohF = (L - wb) * 0.54, xaf = xf - ohF, xar = xaf - wb;
  const gc = suv ? 0.2 : 0.135, small = L < 4.1;
  let belt = [0.86, 0.93, 0.97][era] + (suv ? 0.16 : 0) + (small ? 0.02 : 0) + (t === 'pickup' ? 0.04 : 0) + (body === 'wagon' ? [0, 0.03, 0.055][era] : 0) + (G.belt || 0); // newer estates: a high waist, a slim glasshouse
  belt = Math.min(belt, H - 0.43);
  const wagB = body === 'wagon';
  const hoodF = [0.72, 0.79, 0.83][era] + (wagB ? [0, 0.01, 0.025][era] : 0) + (suv ? 0.16 : 0) + (small ? 0.03 : 0) + (t === 'pickup' ? 0.09 : 0) + (G.hood || 0); // pickups: a tall, blunt nose
  const rake = ((G.rake || [33, 29, 26][era] + (suv ? 5 : 0) + (small ? 3 : 0)) * Math.PI) / 180;
  const xw0 = xaf - [0.32, 0.17, 0.12][era] - (wagB ? [0, 0.05, 0.11][era] : 0) + (small ? 0.1 : 0) + (G.aw || 0), xw1 = xw0 - (H - belt - 0.03) / Math.tan(rake);
  const fast = body === 'fast' || body === 'coupe' || (!G.body && FAST.has(model.id));
  const nose = hoodF - (era === 0 ? 0.08 : 0.085) + (G.nose || 0);
  // rd: how rounded the body is (0 = crisp, 1 = soft like a Golf V-VIII): rounder corners seen from above, sides that tuck in
  // below the waist, a more arched roof and softer windscreen and tailgate edges
  const rd = G.round != null ? G.round : era === 0 ? 0 : 0.35;
  // the top line from the front bumper over the hood, roof and down the back
  // old cars: low, flat hood rising at the scuttle; newer ones: a tall, blunt front and a straight, gently crowned hood up to the windscreen
  const P = era === 0 ? [[xf, nose], [xf - 0.1, hoodF - 0.03], [xf - 0.25, hoodF], ...[0.35, 0.7].map(u => [lerp(xf - 0.25, xw0, u), lerp(hoodF, belt + 0.03, u)]), [xw0, belt + 0.03], [xw1, H - 0.035]]
    : [[xf, nose], [xf - 0.05, hoodF - 0.03], [xf - 0.18, hoodF], ...[0.3, 0.55, 0.8].map(u => [lerp(xf - 0.18, xw0, u), lerp(hoodF, belt + 0.04, u)]), [xw0, belt + 0.04], [lerp(xw0, xw1, 0.5), lerp(belt + 0.04, H - 0.02, 0.5)], [xw1, H - 0.02]];
  // straight hood and windscreen (no bumps): every point between the ends lies on the straight line
  let xr1, xCs, deck = null, xc = null, xdk = null;
  if (t === 'pickup') {
    // double cab: the roof ends in an almost upright back window a little ahead of the rear axle, then the bed runs flat
    // at the waist to the tailgate
    xc = xar + 0.36 + (G.cab || 0); xr1 = xc + 0.1; deck = belt + 0.02;
    P.push([(xw1 + xr1) / 2, H], [xr1, H - 0.03], [xc + 0.03, deck + 0.06], [xc, deck + 0.02], [xc - 0.08, deck], [xr + 0.06, deck], [xr + 0.015, deck - 0.05], [xr, deck - 0.28]);
    xCs = xr1 - 0.03;
  } else if (t === 'sedan' && !fast) {
    // three boxes: the roof ends over the rear door, a long rear window falls at about 25 degrees (more upright on old
    // cars) to a short, flat boot lid
    xr1 = xar + [0.42, 0.55, 0.62][era] + (G.rr || 0); deck = belt + 0.06 + (era === 2 ? 0.03 : 0);
    const xr0 = Math.min(xr1 - 0.45, xr + [0.8, 0.7, 0.62][era] + (G.dk || 0)); xdk = xr0;
    P.push([(xw1 + xr1) / 2, H], [xr1, H - 0.04], [lerp(xr1, xr0, 0.5), lerp(H - 0.04, deck + 0.03, 0.5) + 0.025], [xr0 + 0.05, deck + 0.03], [xr0, deck + 0.01], [xr + 0.18, deck], [xr + 0.06, deck - 0.015], [xr + 0.02, deck - 0.1], [xr, deck - 0.24]); // a crisp boot lid edge over an upright tail panel
    xCs = lerp(xr1, xr0, era === 0 ? 0.2 : 0.3); // the side glass runs on under the falling roof line, into the C-pillar
  } else if (fast) {
    // fastback: one clean arc (a parabola) from the windscreen top over the roof down to a short boot lid; the roof proper
    // ends (xr1) where the arc has fallen 0.13 m and the long rear glass begins
    deck = belt + 0.08 + (G.deck || 0);
    const xd = xr + (G.tail || 0.3), df = 0.02, dr = H - deck - 0.02, q = Math.sqrt(dr / df), xp = (xd + q * xw1) / (1 + q), kq = df / ((xw1 - xp) * (xw1 - xp));
    for (const u of [0.12, 0.25, 0.38, 0.5, 0.62, 0.73, 0.83, 0.92]) { const x = lerp(xw1, xd, u); P.push([x, H - kq * (x - xp) * (x - xp)]); }
    xr1 = xp - Math.sqrt(0.13 / kq);
    P.push([xd, deck + 0.02], [xr + 0.1, deck], [xr + 0.055, deck - 0.012], [xr + 0.018, deck - 0.1], [xr, deck - 0.26]);
    xCs = xr1 - 0.2 + (G.cp || 0);
  } else if (t === 'hatch') {
    xr1 = xr + (G.tail || 0.32); // how far forward the roof ends: larger = more sloping tailgate
    // the roof is one clean arc (a parabola) from the windscreen top over its peak down to the spoiler edge, then the
    // tailgate glass runs in a straight line down to the lamps: crisp lines, no bumps
    const df = era ? 0.02 : 0.035, dr = era ? 0.11 + 0.02 * rd : 0.09, q = Math.sqrt(dr / df), xp = (xr1 + q * xw1) / (1 + q), kq = df / ((xw1 - xp) * (xw1 - xp));
    for (const u of [0.15, 0.3, 0.45, 0.6, 0.75, 0.88]) { const x = lerp(xw1, xr1, u); P.push([x, H - kq * (x - xp) * (x - xp)]); }
    const gx = xr + 0.1, gy = belt + 0.07; // bottom of the tailgate glass
    P.push([xr1, H - dr], ...[0.33, 0.66].map(u => [lerp(xr1, gx, u), lerp(H - dr, gy, u)]), [gx, gy], [xr + 0.04, belt - 0.05], [xr, belt - 0.3]);
    xCs = xar + (G.cp != null ? G.cp : era === 0 ? 0.25 : 0.1); // where the side glass ends (m ahead of the rear axle)
  } else { // wagon, suv
    // estates: the roof falls a little toward the back and the tailgate leans forward (more on newer cars), so they do not
    // read as vans; suvs and mpvs stay upright
    const wag = body === 'wagon';
    xr1 = xr + (G.tail || (wag ? [0.3, 0.42, 0.52][era] : 0.3));
    // the roof is one clean arc that falls a little toward the back; the tailgate runs straight down to the lamps
    const df = 0.02, dr = (suv ? 0.035 : wag ? [0.05, 0.075, 0.1][era] : 0.05) + 0.025 * rd, q = Math.sqrt(dr / df), xp = (xr1 + q * xw1) / (1 + q), kq = df / ((xw1 - xp) * (xw1 - xp));
    for (const u of [0.15, 0.3, 0.45, 0.6, 0.75, 0.88]) { const x = lerp(xw1, xr1, u); P.push([x, H - kq * (x - xp) * (x - xp)]); }
    const gx = xr + Math.min(0.1, (G.tail || 0.3) - 0.08), gy = belt + 0.05;
    P.push([xr1, H - dr], [lerp(xr1, gx, 0.5), lerp(H - dr, gy, 0.5)], [gx, gy], [xr + 0.03, belt - 0.05], [xr, belt - 0.3]);
    xCs = xr + (suv ? 0.42 : wag ? (G.tail || [0.3, 0.42, 0.52][era]) + 0.05 : 0.33);
  }
  P.sort((a, b) => a[0] - b[0]);
  const top = pchip(P);
  const xB = xw0 - 0.05 - (body === 'coupe' || bodyOf(car, model.body).doors === 3 ? 1.25 + (L - 4) * 0.12 : 1.02); // B-pillar: behind the one long door of a 3-door car
  // the window line rises toward the back; newer hatches kick it up over the rear wheel (thick C-pillar)
  const kick = t === 'hatch' && era ? 0.045 : body === 'wagon' && era ? 0.025 : 0; // the window line kicks up toward the back
  const beltAt = x => belt + 0.045 * clamp((xw0 - x) / (xw0 - xr), 0, 1) + kick * sstep(xar + 0.55, xar - 0.05, x);
  const bottom = x => gc + 0.03 + sstep(xaf + r * 0.8, xf, x) * (era === 0 ? 0.11 : 0.07) + sstep(xar - r * 0.8, xr, x) * 0.07;
  // plan view: rounded corners front and back
  const cf = [0.3, 0.33, 0.33][era] + 0.18 * rd, cr = [0.24, 0.28, 0.3][era] + 0.12 * rd, pf = [3, 2.5, 2.5][era] - 0.75 * rd, pr = [3.2, 2.6, 2.4][era] - 0.6 * rd;
  const plan = x => { if (x > xf - cf) { const u = (x - xf + cf) / cf; return Math.pow(Math.max(0, 1 - Math.pow(u, pf)), 1 / pf); } if (x < xr + cr) { const u = (xr + cr - x) / cr; return Math.pow(Math.max(0, 1 - Math.pow(u, pr)), 1 / pr); } return 1; };
  return { rd, gs: G, y0: gen ? gen.y0 : car.year, model, t, era, suv, xc, xdk, small, fast, L, W, H, wb, r, hw, xf, xr, xaf, xar, gc, belt, hoodF, nose, rake, xw0, xw1, xr1, xCs, xB, deck, top, beltAt, bottom, plan,
    doors: body === 'coupe' || bodyOf(car, model.body).doors === 3 ? 3 : 5, tw: 0.19 + (W - 1.62) * 0.25 + (suv ? 0.02 : 0) };
}

// ---------- body mesh ----------
const NJ = 17; // points on half a cross section
function section(S, x) {
  const g = S.plan(x), hw = S.hw * g, yb = S.bottom(x), yt = S.top(x);
  const cab = x < S.xw0 + 0.05 && x > S.xr + 0.02 && yt > S.beltAt(x) + 0.12;
  const rd = S.rd, crown = (cab ? 0.03 : 0.045) + 0.03 * rd, edgeY = yt - crown;
  const yS = Math.max(yb + 0.17, Math.min(S.beltAt(x), edgeY) - 0.13);
  let bt = Math.max(Math.min(S.beltAt(x), edgeY - 0.008), yS + 0.03);
  const ey = Math.max(edgeY, bt + 0.006), gh = ey - bt;
  // roof width: how much the side glass leans in; newer cars pull the glass in further over the rear wheels (wide shoulders)
  const rearIn = S.era === 0 ? 0 : sstep(S.xar + 0.6, S.xar - 0.3, x) * (S.suv ? 0.05 : 0.11);
  const sh = rearIn * 0.8; // the glass also starts further in, leaving a broad shoulder on top of the rear wing
  const wr = hw * lerp(0.93 - sh, (S.suv ? 0.85 : S.era === 0 ? 0.8 : 0.83) - rearIn, sstep(0.03, 0.3, gh));
  const z6 = hw * (0.975 - sh);
  const p = [[0, yb], [hw * (0.62 - 0.06 * rd), yb], [hw * (0.9 - 0.06 * rd), yb + 0.03 + 0.015 * rd], [hw * (0.968 - 0.045 * rd), yb + 0.14], [hw * 0.995, (yb + 0.14 + yS) / 2], [hw * 1.005, yS], [z6, bt]];
  for (const s of [0.06, 0.3, 0.62, 0.88]) p.push([lerp(z6 * 0.99, wr, Math.pow(s, 1.15 - 0.35 * rd)), bt + gh * s]);
  p.push([wr, ey]);
  for (const f of [0.84, 0.62, 0.36, 0.12, 0]) p.push([wr * f, ey + crown * (1 - f * f)]);
  return { p, bt, ey, gh, wr, hw, yb };
}
function sampleX(S) {
  const xs = [], { xf, xr } = S;
  const add = x => xs.push(x);
  for (let k = 0; k <= 8; k++) add(xr + 0.0004 * Math.pow(2.1, k) - 0.0004);
  for (let x = xr + 0.1; x < xf - 0.1; x += x > xr + 0.5 && x < xf - 0.7 ? 0.04 : 0.018) add(x);
  for (let k = 8; k >= 0; k--) add(xf - 0.0004 * Math.pow(2.1, k) + 0.0004);
  // the wheel arches: a clean vertical cut at both ends, no jagged black wedges
  const R = S.r + 0.065;
  for (const xa of [S.xaf, S.xar]) {
    for (const sd of [-1, 1]) { add(xa + sd * (R - 0.004)); add(xa + sd * (R + 0.004)); }
  }
  return xs.filter(x => x > xr && x < xf).concat([xr, xf]).sort((a, b) => a - b).filter((x, i, a) => i === 0 || x - a[i - 1] > 1e-4);
}

// Accident damage still on the car (js/data/catalog.js FAULTS with a zone): the worst hit at the front, at the back, and on
// each side, with the side an offset front or rear crash came from. null if the car is not crashed.
export function crashOf(car) {
  const o = { front: null, rear: null, left: null, right: null, wheel: 0 }; let any = false;
  for (const f of car.faults) {
    if (f.fixed) continue; const F = FAULT[f.id]; if (!F) continue;
    if (f.id === 'futoser') o.wheel = f.side || 1;
    if (!F.zone) continue; any = true;
    const key = F.zone === 'side' ? ((f.side || 1) > 0 ? 'left' : 'right') : F.zone;
    if (!o[key] || o[key].sev < F.sev) o[key] = { sev: F.sev, side: f.side || 1 };
  }
  return any ? o : null;
}
// Crumple the body where it was hit. Works on one vertex (x, y, z); returns the moved [x, y, z].
function crumple(S, cr, x, y, z) {
  const nz = z / S.hw, wob = (a, b) => Math.sin(x * a + y * b + z * 7.3) * Math.sin(x * 3.1 - z * b * 0.7); // wrinkles
  for (const [key, end, dir] of [['front', S.xf, 1], ['rear', S.xr, -1]]) {
    const c = cr[key]; if (!c) continue;
    const D = [0, 0.05, 0.17, 0.42][c.sev], reach = D * 2.4 + 0.12, u = clamp((x - end) * dir / reach + 1, 0, 1); if (u <= 0) continue;
    const lat = clamp(0.55 + (c.sev < 3 ? 0.65 : 0.3) * c.side * nz, 0.15, 1.2); // an offset crash: one corner takes most of it
    const e = u * u * (3 - 2 * u);
    x -= dir * D * e * lat;
    y += (c.sev >= 2 ? 0.035 * c.sev : 0.006) * e * lat * wob(23, 17) - (c.sev === 3 ? 0.06 * e * e * lat : 0); // a buckled hood or boot lid, a sagging nose
    z -= Math.sign(z) * 0.05 * c.sev * e * e * Math.max(0, c.side * nz) + 0.012 * c.sev * e * wob(31, 13);
  }
  for (const [key, sd] of [['left', 1], ['right', -1]]) {
    const c = cr[key]; if (!c || Math.sign(z) !== sd) continue;
    const A = [0, 0.05, 0.13, 0.26][c.sev], Lx = [0, 0.35, 0.6, 0.75][c.sev], xc = (S.xaf + S.xar) / 2 + (c.sev === 1 ? 0.3 : 0), yc = S.belt - 0.28;
    const k = Math.exp(-(((x - xc) / Lx) ** 2) - ((y - yc) / 0.34) ** 2);
    z -= sd * A * k * (1 + 0.3 * Math.sin((y - yc) * 11) * Math.min(1, c.sev - 1) + 0.2 * wob(14, 25)); // caved in and crumpled, with a fold along the door
    if (c.sev >= 2) y -= 0.03 * c.sev * k * Math.max(0, (y - S.belt) / 0.4); // the roof edge pushed down over the door
  }
  return [x, y, z];
}

function bodyGeometry(S, rnd, dents, cr) {
  const xs = sampleX(S), ring = 2 * NJ - 2, pos = [], info = [], opos = [];
  const R = S.r + 0.065, axles = [S.xaf, S.xar];
  for (const x of xs) {
    const sec = section(S, x);
    const half = sec.p;
    const pts = half.concat(half.slice(1, NJ - 1).reverse().map(([z, y]) => [-z, y]));
    for (let j = 0; j < ring; j++) {
      let [z, y] = pts[j], jj = j < NJ ? j : ring - j;
      // wheel arches: push the lower side up onto the arch circle
      if (jj >= 2 && jj <= 5) for (const xa of axles) { const dx = x - xa; if (Math.abs(dx) < R) { const ya = S.r + Math.sqrt(R * R - dx * dx); if (y < ya) y = ya; } }
      if (dents.length && jj >= 3 && jj <= 6) for (const d of dents) if (Math.sign(z) === d.side) { const k = d.a * Math.exp(-((x - d.x) ** 2 + (y - d.y) ** 2) / 0.045); z -= Math.sign(z) * k; }
      opos.push(x, y, z);
      if (cr) { const q = crumple(S, cr, x, y, z); pos.push(q[0], q[1], q[2]); } else pos.push(x, y, z);
    }
    info.push(sec);
  }
  const idx = [];
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ring; j++) {
    const a = i * ring + j, b = i * ring + (j + 1) % ring, c = (i + 1) * ring + j, d = (i + 1) * ring + (j + 1) % ring;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  g.userData.opos = opos; // the undamaged shape: paint, glass and the texture stay where they belong on a crumpled body
  return g;
}

// Split the smooth body into paint / glass / black trim / dark liner, and give each face an atlas UV.
const ATL = { sx: 2.6, sz: 1.06, sy: 2.0 };
function uvFor(kind, x, y, z) {
  if (kind === 0) return [0.75 * (x + ATL.sx) / (2 * ATL.sx), 0.5 * y / ATL.sy];                    // side
  if (kind === 1) return [0.75 + 0.25 * (ATL.sz - z) / (2 * ATL.sz), 0.5 * y / ATL.sy];              // front
  if (kind === 2) return [0.75 + 0.25 * (z + ATL.sz) / (2 * ATL.sz), 0.5 + 0.5 * y / ATL.sy];        // rear
  return [0.75 * (x + ATL.sx) / (2 * ATL.sx), 0.5 + 0.5 * (z + ATL.sz) / (2 * ATL.sz)];              // top
}
function splitBody(S, g, opts) {
  const P = g.attributes.position, N = g.attributes.normal, I = g.index.array, O = g.userData.opos, dv = new THREE.Vector3();
  const out = [[], [], [], []].map(() => ({ p: [], n: [], uv: [] }));
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3();
  const R = S.r + 0.065, tanR = Math.tan(S.rake);
  for (let f = 0; f < I.length; f += 3) {
    if (O) { a.fromArray(O, I[f] * 3); b.fromArray(O, I[f + 1] * 3); c.fromArray(O, I[f + 2] * 3); }
    else { a.fromBufferAttribute(P, I[f]); b.fromBufferAttribute(P, I[f + 1]); c.fromBufferAttribute(P, I[f + 2]); }
    e1.subVectors(b, a); e2.subVectors(c, a); fn.crossVectors(e1, e2); const area = fn.length(); if (area < 1e-10) continue; fn.divideScalar(area);
    const cx = (a.x + b.x + c.x) / 3, cy = (a.y + b.y + c.y) / 3, cz = (a.z + b.z + c.z) / 3, az = Math.abs(cz);
    let m = 0;
    const sec = section(S, cx);
    if (fn.y < -0.8) m = 3;
    else if (S.t === 'pickup' && fn.y > 0.7 && cx < S.xc - 0.07 && cx > S.xr + 0.07 && az < section(S, cx).hw * 0.88) m = 3; // the open load bed
    else if ((az < sec.hw * 0.96 || Math.abs(fn.z) < 0.5) && [S.xaf, S.xar].some(xa => Math.abs(cx - xa) < R - 0.002 && Math.hypot(cx - xa, cy - S.r) < R + 0.012) && cy < S.r + R) m = 3;
    const ax = Math.abs(fn.x), azz = Math.abs(fn.z);
    let kind = fn.y > Math.max(ax, azz) ? 3 : azz >= ax ? 0 : fn.x > 0 ? 1 : 2;
    // a raked hatchback tailgate is drawn from behind as one piece, so its glass has no stripes where faces lean either way
    if (kind === 3 && S.t === 'hatch' && cx < S.xr1 - 0.01 && fn.x < -0.3) kind = 2;
    // a fastback's long rear glass is painted from above; keep its steeper lower part on that same map
    if (kind === 2 && S.fast && cx > S.xr + (S.gs.tail || 0.3) + 0.02 && cx < S.xr1 && cy > S.deck + 0.03) kind = 3;
    // the windscreen is real glass, a part of its own: a soft, even reflection, not the paint's sharp one
    if (m === 0 && fn.y > 0.2 && cx > S.xw1 + 0.01 && cx < S.xw0 - 0.01 && Math.max(Math.abs(a.z), Math.abs(b.z), Math.abs(c.z)) < section(S, cx).wr * 0.9 && cy > S.beltAt(cx) + 0.04) m = 1; // whole faces up to the row next to the pillars: a clean edge
    const o = out[m];
    for (const [v, vi] of [[a, I[f]], [b, I[f + 1]], [c, I[f + 2]]]) {
      dv.fromBufferAttribute(P, vi); o.p.push(dv.x, dv.y, dv.z); o.n.push(N.getX(vi), N.getY(vi), N.getZ(vi));
      const uv = uvFor(kind, v.x, v.y, kind === 0 ? v.z : v.z); o.uv.push(uv[0], uv[1]);
    }
  }
  return out.map(o => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2)); return geo; });
}

// ---------- texture atlas ----------
function plateText(id) {
  const r = rng('plate' + id), L = 'ABCDEFGHIJKLMNOPRSTUVWXYZ';
  const l = () => L[Math.floor(r() * L.length)], d = () => Math.floor(r() * 10);
  return r() < 0.35 ? `AA ${l()}${l()}-${d()}${d()}${d()}` : `${['N', 'P', 'R', 'S', 'M', 'L', 'K'][Math.floor(r() * 7)]}${l()}${l()}-${d()}${d()}${d()}`;
}
// ---------- make badges ----------
// Drawn through a set of helpers H = { both, ell, poly, rect, line, word, chrome } and a map from metres (a, b) to pixels, so
// the same code paints them onto a car's texture and onto logo pictures (logoCanvas) for buildings, flags and contracts.
function drawBadge(H, make, map, y, k) {
  const { both, ell, poly, rect, line, word, chrome } = H;
  if (!BADGE[make]) { if (make === 'skodia') wingBadge(H, map, y); else plainBadge(H, map, y, make); return; }
  const B = BADGE[make], w = B.w * k, h = (B.h || B.w) * k, met = B.col || chrome;
  switch (B.k) {
    case 'oval': both(ell(map, 0, y, w, h), met, 0.1, 1); both(ell(map, 0, y, w * 0.85, h * 0.78), B.bg || '#1b3f8f', 0.15, 0.3); line(map, [[-w * 0.45, y - h * 0.1], [0, y + h * 0.25], [w * 0.45, y - h * 0.1]], met, 1.4); break;
    case 'circle': both(ell(map, 0, y, w, w), met, 0.1, 1); both(ell(map, 0, y, w * 0.8, w * 0.8), B.bg || '#14171b', 0.2, 0.3); if (B.inner) line(map, B.inner.map(([a, b]) => [a * w, y + b * w]), B.ic || met, 1.6); break;
    case 'quarters': both(ell(map, 0, y, w, w), '#1a1c20', 0.2, 0.3); for (let q = 0; q < 4; q++) both((ctx, s) => { const [x0, y0] = map(0, y), [x1] = map(w * 0.72, y); ctx.beginPath(); ctx.moveTo(x0 * s, y0 * s); ctx.arc(x0 * s, y0 * s, Math.abs(x1 - x0) * s, q * Math.PI / 2, (q + 1) * Math.PI / 2); ctx.closePath(); ctx.fill(); }, q % 2 ? '#e8ecf0' : '#2d6fc0', 0.15, 0.2); line(map, [[-w, y], [w, y]], met, 0.6); break;
    case 'rings': for (let i = 0; i < 4; i++) { const zc = (i - 1.5) * w * 0.72; const q = []; for (let a = 0; a <= 24; a++) q.push([zc + w * 0.48 * Math.cos(a / 12 * Math.PI), y + w * 0.48 * Math.sin(a / 12 * Math.PI)]); line(map, q, met, 2); } break;
    case 'diamond': { const q = [[0, y + h], [w, y], [0, y - h], [-w, y], [0, y + h]]; line(map, q, met, 3.2); line(map, [[0, y + h * 0.55], [w * 0.55, y], [0, y - h * 0.55], [-w * 0.55, y], [0, y + h * 0.55]], met, 1.6); break; }
    case 'chev': for (const d of [0.25, -0.35]) line(map, [[-w, y + h * (d - 0.35)], [0, y + h * (d + 0.25)], [w, y + h * (d - 0.35)]], met, 3); break;
    case 'shield': { const q = [[-w, y + h], [w, y + h], [w, y - h * 0.2], [0, y - h], [-w, y - h * 0.2]]; both(poly(map, q), B.bg || met, 0.15, 0.5); line(map, [...q, q[0]], met, 1.6); break; }
    case 'star': { both(ell(map, 0, y, w, w), met, 0.1, 1); both(ell(map, 0, y, w * 0.86, w * 0.86), '#1d1f22', 0.3, 0.5); for (const a of [90, 210, 330]) line(map, [[0, y], [Math.cos(a * Math.PI / 180) * w * 0.84, y + Math.sin(a * Math.PI / 180) * w * 0.84]], met, 2.2); break; }
    case 'ellipses': both(ell(map, 0, y, w, h), met, 0.1, 1); both(ell(map, 0, y, w * 0.86, h * 0.8), '#202328', 0.2, 0.4); line(map, (() => { const q = []; for (let a = 0; a <= 24; a++) q.push([w * 0.6 * Math.cos(a / 12 * Math.PI), y + h * 0.18 + h * 0.4 * Math.sin(a / 12 * Math.PI)]); return q; })(), met, 1.6); line(map, [[0, y + h * 0.55], [0, y - h * 0.7]], met, 2); break;
    case 'bolt': both(ell(map, 0, y, w, w), met, 0.1, 1); both(ell(map, 0, y, w * 0.82, w * 0.82), '#191b1f', 0.2, 0.3); line(map, [[-w * 0.95, y + w * 0.08], [w * 0.15, y + w * 0.08], [-w * 0.15, y - w * 0.08], [w * 0.95, y - w * 0.08]], met, 2.2); break;
    case 'h': both(rect(map, -w, y - h, w, y + h), met, 0.1, 1); both(rect(map, -w * 0.82, y - h * 0.8, w * 0.82, y + h * 0.8), '#17191c', 0.2, 0.3); line(map, [[-w * 0.45, y - h * 0.6], [-w * 0.45, y + h * 0.6]], met, 2.2); line(map, [[w * 0.45, y - h * 0.6], [w * 0.45, y + h * 0.6]], met, 2.2); line(map, [[-w * 0.45, y], [w * 0.45, y]], met, 2.2); break;
    case 'wing': both(ell(map, 0, y, w, h), met, 0.1, 1); both(ell(map, 0, y, w * 0.86, h * 0.82), '#191b1f', 0.2, 0.3); line(map, [[-w * 0.7, y - h * 0.3], [0, y + h * 0.45], [w * 0.7, y - h * 0.3]], met, 2); break;
    case 'lion': { // a lion rampant facing left: raised forepaws, mane, curled tail
      const L = [[-0.62, 0.78], [-0.4, 0.9], [-0.2, 0.98], [0, 1], [0.08, 0.9], [0.22, 0.94], [0.24, 0.8], [0.36, 0.78], [0.32, 0.62], [0.42, 0.52], [0.32, 0.42], [0.38, 0.2], [0.46, 0],
        [0.56, -0.2], [0.58, -0.42], [0.5, -0.6], [0.58, -0.88], [0.66, -0.98], [0.28, -0.98], [0.36, -0.86], [0.3, -0.62], [0.18, -0.46], [0.02, -0.58], [-0.1, -0.86], [-0.02, -0.98],
        [-0.38, -0.98], [-0.26, -0.86], [-0.16, -0.5], [-0.04, -0.2], [-0.06, 0.06], [-0.36, 0.06], [-0.6, -0.02], [-0.7, -0.12], [-0.74, -0.02], [-0.82, -0.06], [-0.78, 0.06], [-0.6, 0.16],
        [-0.3, 0.24], [-0.2, 0.32], [-0.48, 0.38], [-0.72, 0.34], [-0.8, 0.26], [-0.86, 0.36], [-0.8, 0.46], [-0.54, 0.52], [-0.3, 0.48], [-0.3, 0.56], [-0.5, 0.6], [-0.6, 0.66], [-0.44, 0.68], [-0.66, 0.72]];
      const M = q => q.map(([a, b]) => [a * w, y + b * h]);
      both(poly(map, M(L)), met, 0.1, 1);
      line(map, M([[0.5, -0.1], [0.78, -0.02], [0.86, 0.3], [0.78, 0.52]]), met, 1.6); both(ell(map, 0.8 * w, y + 0.6 * h, 0.09 * w, 0.1 * h), met, 0.1, 1); // the tail and its tuft
      for (const l of [[[-0.36, 0.82], [-0.28, 0.82]], [[-0.1, 0.88], [0.02, 0.62], [-0.02, 0.42]], [[0.12, -0.08], [0.34, -0.28], [0.36, -0.5]]]) line(map, M(l), '#3a3e44', 0.7); // eye, mane, haunch
      break;
    }
    case 'cross': both(ell(map, 0, y, w, w), met, 0.1, 1); both(ell(map, 0, y, w * 0.82, w * 0.82), B.bg || '#e9ecef', 0.2, 0.3); both(rect(map, -w * 0.6, y - w * 0.12, 0, y + w * 0.12), '#b01820', 0.2, 0); both(rect(map, -w * 0.36, y - w * 0.5, -w * 0.12, y + w * 0.5), '#b01820', 0.2, 0); both(ell(map, w * 0.32, y, w * 0.3, w * 0.4), '#2c6a3a', 0.2, 0); break;
    case 'word': word(map, y, h, met); break;
    case 'poly': if (B.disc) { both(ell(map, 0, y, w, h), B.disc, 0.15, 0.4); } if (B.ring) { const q = []; for (let i = 0; i <= 32; i++) q.push([w * Math.cos(i / 16 * Math.PI), y + h * Math.sin(i / 16 * Math.PI)]); line(map, q, met, B.lw || 2.2); } for (const l of B.pts) line(map, l.map(([a, b]) => [a * w, y + b * h]), met, B.lw || 2.2); break;
    default: both(ell(map, 0, y, w, h), met, 0.1, 1); both(ell(map, 0, y, w * 0.8, h * 0.78), B.bg || '#2a3a6a', 0.2, 0.3);
  }
}
function wingBadge({ both, ell, line, chrome }, map, y) {
  both(ell(map, 0, y, 0.034, 0.034), chrome, 0.1, 1); both(ell(map, 0, y, 0.027, 0.027), '#121a14', 0.2, 0.3);
  line(map, [[-0.016, y + 0.006], [0.004, y - 0.002], [0.017, y + 0.004]], '#7dbb4a', 2);
}
function plainBadge({ both, ell, line, chrome }, map, y, make) {
  if (make === 'volkner') { // Volkner: a round badge, a W on a dark blue disc
    both(ell(map, 0, y, 0.042, 0.042), chrome, 0.1, 1); both(ell(map, 0, y, 0.034, 0.034), '#2a3a6a', 0.2, 0.3);
    line(map, [[-0.024, y + 0.017], [-0.012, y - 0.02], [0, y + 0.006], [0.012, y - 0.02], [0.024, y + 0.017]], chrome, 2); return;
  }
  both(ell(map, 0, y, 0.055, 0.04), chrome, 0.1, 1); both(ell(map, 0, y, 0.04, 0.028), '#2a3a6a', 0.2, 0.3);
}
// A make's badge as a picture: size x size pixels, transparent background (opts.bg fills it), the badge filling about 80%.
// The make written out (Jeepo, Byda) comes out as its name. Usable as a texture (new THREE.CanvasTexture) or an image.
export function logoCanvas(make, size = 512, opts = {}) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
  if (opts.bg) { g.fillStyle = opts.bg; g.fillRect(0, 0, size, size); }
  const B = BADGE[make] || (make === 'skodia' ? { w: 0.034 } : make === 'volkner' ? { w: 0.042 } : { w: 0.055, h: 0.04 });
  const ext = B.k === 'rings' ? B.w * 1.56 : B.k === 'word' ? B.w * 3.2 : Math.max(B.w, B.h || B.w) * Math.max(1, ...(B.inner || []).map(([a]) => Math.abs(a))); // half the badge's width
  const s = size * 0.37 / ext, lw = s / (1024 / 2 / ATL.sy); // pixels per metre; line widths as on a 2048 texture, scaled
  const map = (a, b) => [size / 2 + a * s, size / 2 - b * s];
  const both = (fn, col) => { g.fillStyle = col; fn(g, 1); };
  const poly = (m, pts) => ctx => { ctx.beginPath(); pts.forEach(([a, b], i) => { const [x, y] = m(a, b); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.closePath(); ctx.fill(); };
  const rect = (m, a0, b0, a1, b1) => poly(m, [[a0, b0], [a1, b0], [a1, b1], [a0, b1]]);
  const ell = (m, a, b, ra, rb) => ctx => { const [x, y] = m(a, b), [x2, y2] = m(a + ra, b + rb); ctx.beginPath(); ctx.ellipse(x, y, Math.abs(x2 - x), Math.abs(y2 - y), 0, 0, 7); ctx.fill(); };
  const line = (m, pts, col, w) => { g.strokeStyle = col; g.lineWidth = w * lw; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach(([a, b], i) => { const [x, y] = m(a, b); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); };
  const word = (m, y, h, col) => { const txt = MAKE_WORD[make] || make.toUpperCase(); let fs = h * 2.4 * s; g.font = `bold ${fs}px Arial`; const wd = g.measureText(txt).width * 1.3; if (wd > size * 0.9) fs *= size * 0.9 / wd;
    g.fillStyle = col; g.font = `bold ${fs}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; const [x, yy] = m(0, y); if (g.letterSpacing !== undefined) g.letterSpacing = `${fs * 0.2}px`; g.fillText(txt, x, yy); };
  drawBadge({ both, ell, poly, rect, line, word, chrome: opts.chrome || '#d9dde2' }, make, map, 0, 1);
  return c;
}
function drawAtlas(S, car, size, rnd) {
  const CW = size, CH = size / 2;
  const c = document.createElement('canvas'); c.width = CW; c.height = CH; const g = c.getContext('2d');
  const rc = document.createElement('canvas'); rc.width = CW / 2; rc.height = CH / 2; const rg = rc.getContext('2d');
  // specular strength (alpha channel): full on paint, low on the side glass so studio lights do not wash it out
  // emissive map (half resolution): daytime running lights and LED tail graphics glow, so a make's light signature reads
  const ec = document.createElement('canvas'); ec.width = CW / 2; ec.height = CH / 2; const eg = ec.getContext('2d'); eg.fillStyle = '#000'; eg.fillRect(0, 0, ec.width, ec.height); eg.lineCap = eg.lineJoin = 'round';
  const sp = document.createElement('canvas'); sp.width = CW / 4; sp.height = CH / 4; const sg = sp.getContext('2d'); sg.fillStyle = '#fff'; sg.fillRect(0, 0, sp.width, sp.height);
  const base = hexOf(car.color), metallic = ['ezüst', 'szürke', 'kék', 'bordó', 'sötétzöld', 'fekete'].includes(car.color);
  const cond = car.comps, k = Math.min(1, (cond.karossz + car.faults.reduce((a, f) => a + (!f.fixed && FAULT[f.id] && FAULT[f.id].zone ? FAULT[f.id].hit : 0), 0)) / 100), model = S.model, st = STYLE[model.make] || STYLE.volkner, era = S.era;
  const px = (u, v) => [u * CW, (1 - v) * CH];
  const SX = (x, y) => px(0.75 * (x + ATL.sx) / (2 * ATL.sx), 0.5 * y / ATL.sy);
  const FR = (z, y) => px(0.75 + 0.25 * (ATL.sz - z) / (2 * ATL.sz), 0.5 * y / ATL.sy);
  const RE = (z, y) => px(0.75 + 0.25 * (z + ATL.sz) / (2 * ATL.sz), 0.5 + 0.5 * y / ATL.sy);
  const TP = (x, z) => px(0.75 * (x + ATL.sx) / (2 * ATL.sx), 0.5 + 0.5 * (z + ATL.sz) / (2 * ATL.sz));
  const sc = CW / 2048, mpx = CH / 2 / ATL.sy; // pixels per metre (vertical)
  // roughness/metalness map at half resolution: G = roughness, B = metalness
  const RM = (rough, metal, cc = 1) => `rgb(${Math.round(cc * 255)},${Math.round(rough * 255)},${Math.round(metal * 255)})`; // R = clearcoat
  const both = (fn, col, rough, metal, cc = rough >= 0.3 && metal < 0.3 ? 0 : 1) => { g.fillStyle = col; fn(g, 1); rg.fillStyle = RM(rough, metal, cc); fn(rg, 0.5); }; // matte parts (plastic, side glass) get no clearcoat
  const poly = (map, pts) => (ctx, s) => { ctx.beginPath(); pts.forEach(([a, b], i) => { const [x, y] = map(a, b); i ? ctx.lineTo(x * s, y * s) : ctx.moveTo(x * s, y * s); }); ctx.closePath(); ctx.fill(); };
  const rect = (map, a0, b0, a1, b1) => poly(map, [[a0, b0], [a1, b0], [a1, b1], [a0, b1]]);
  const ell = (map, a, b, ra, rb) => (ctx, s) => { const [x, y] = map(a, b), [x2, y2] = map(a + ra, b + rb); ctx.beginPath(); ctx.ellipse(x * s, y * s, Math.abs(x2 - x) * s, Math.abs(y2 - y) * s, 0, 0, 7); ctx.fill(); };
  // rounds an outline through its points (Catmull-Rom); a point written [a, b, 1] stays a sharp corner
  const smooth = (pts, closed) => {
    const N = pts.length, out = [], P = i => pts[closed ? (i + N) % N : Math.max(0, Math.min(N - 1, i))];
    const m = i => P(i)[2] ? [0, 0] : [(P(i + 1)[0] - P(i - 1)[0]) / 2, (P(i + 1)[1] - P(i - 1)[1]) / 2];
    for (let i = 0; i < (closed ? N : N - 1); i++) {
      const a = P(i), b = P(i + 1), ma = m(i), mb = m(i + 1);
      for (let k = 0; k < 8; k++) { const t = k / 8, t2 = t * t, t3 = t2 * t, h0 = 2 * t3 - 3 * t2 + 1, h1 = t3 - 2 * t2 + t, h2 = -2 * t3 + 3 * t2, h3 = t3 - t2; out.push([h0 * a[0] + h1 * ma[0] + h2 * b[0] + h3 * mb[0], h0 * a[1] + h1 * ma[1] + h2 * b[1] + h3 * mb[1]]); }
    }
    if (!closed) out.push(P(N - 1));
    return out;
  };
  const line = (map, pts, col, w) => { g.strokeStyle = col; g.lineWidth = w * sc; g.beginPath(); pts.forEach(([a, b], i) => { const [x, y] = map(a, b); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); };

  // base paint
  g.fillStyle = base; g.fillRect(0, 0, CW, CH);
  rg.fillStyle = RM(0.32 + (1 - k) * 0.4, metallic ? 0.55 : 0.08); rg.fillRect(0, 0, CW, CH);
  const plastic = '#1b1c1f', chrome = '#d9dde2', darkPaint = new THREE.Color(base).multiplyScalar(0.8).getStyle();
  const blackBumper = era === 0 && (S.small || car.year < 1998);
  const hw = S.hw, yb = S.bottom(0), yb0 = yb;
  let hl = era === 0 ? S.hoodF - 0.085 : S.nose - 0.035; // headlight centre height: on newer cars the lamp's top meets the hood edge // headlight centre height: on newer cars the lamp's top meets the hood edge

  // ---- side ----
  const xf = S.xf, xr = S.xr, R = S.r + 0.065;
  // lower cladding (SUVs, black bumpers), sill
  if (S.suv || blackBumper) { both(rect(SX, xr - 0.1, 0, xf + 0.1, yb + (S.suv ? 0.2 : 0.14)), plastic, 0.75, 0); for (const xa of [S.xaf, S.xar]) both(ell(SX, xa, S.r, R + 0.07, R + 0.07), plastic, 0.75, 0); }
  if (blackBumper) { both(rect(SX, xf - 0.45, 0, xf + 0.1, S.nose - 0.05), plastic, 0.75, 0); both(rect(SX, xr - 0.1, 0, xr + 0.35, S.belt - 0.3), plastic, 0.75, 0); }
  if (era === 0 && !S.suv) both(rect(SX, xr + 0.3, 0.5, xf - 0.4, 0.56), plastic, 0.6, 0); // rubbing strip
  both(rect(SX, S.xar + R * 0.7, 0, S.xaf - R * 0.7, yb + 0.05), plastic, 0.7, 0);
  // panel gaps
  const gap = 'rgba(0,0,0,0.55)', hi = 'rgba(255,255,255,0.18)', bt = S.beltAt(0) - 0.01;
  const dx0 = S.xw0 - 0.02, dB = S.xB, dC = S.doors > 3 ? S.xar + R + 0.04 : dB;
  const doorLines = S.doors > 3 ? [dx0, dB, dC] : [dx0, dB];
  for (const x of doorLines) { line(SX, [[x, yb + 0.06], [x - 0.02, bt]], gap, 2.2); line(SX, [[x + 0.006, yb + 0.06], [x - 0.014, bt]], hi, 1); }
  line(SX, [[dC, yb + 0.06], [dx0, yb + 0.06]], gap, 2);
  line(SX, [[xf - 0.25, S.nose - 0.02], [S.xaf + R + 0.05, S.nose - 0.06], [S.xaf + R + 0.02, yb + 0.05]], gap, 1.6); // front bumper
  line(SX, [[xr + 0.25, S.belt - 0.3], [S.xar - R - 0.05, S.belt - 0.35], [S.xar - R - 0.02, yb + 0.05]], gap, 1.6); // rear bumper
  // handles
  for (const x of S.doors > 3 ? [dB + 0.15, dC + 0.15] : [dB + 0.15]) {
    const y = bt - 0.11;
    both(rect(SX, x, y - 0.018, x + 0.17, y + 0.018), era === 0 ? plastic : (k > 0.6 && (model.make === 'bavarra' || model.make === 'mercedor') ? chrome : darkPaint), era === 0 ? 0.6 : 0.3, era === 0 ? 0 : 0.6);
    line(SX, [[x + 0.01, y - 0.022], [x + 0.16, y - 0.022]], 'rgba(0,0,0,.5)', 1.2);
  }
  // indicator repeater, fuel flap
  if (era < 2) both(rect(SX, S.xaf + R + 0.08, S.nose - 0.12, S.xaf + R + 0.15, S.nose - 0.09), '#e08a1c', 0.2, 0);
  line(SX, [[S.xar + 0.1, bt - 0.2], [S.xar - 0.07, bt - 0.2], [S.xar - 0.07, bt - 0.05], [S.xar + 0.1, bt - 0.05], [S.xar + 0.1, bt - 0.2]], 'rgba(0,0,0,.35)', 1.2);
  // light wrap-arounds on the side
  const hlCol = g.createLinearGradient(...SX(xf - 0.3, hl + 0.05), ...SX(xf, hl - 0.06)); hlCol.addColorStop(0, '#2a2d33'); hlCol.addColorStop(0.5, '#cfd5dc'); hlCol.addColorStop(1, '#f2f4f7');
  const tlY = S.deck ? S.deck - 0.1 : S.beltAt(xr) - 0.06;
  // modern lamps (2011 on): dark housings, LED light guides, long swept-back shapes
  const modern = era === 2;
  const eline = (map, pts, col, w) => { eg.strokeStyle = col; eg.lineWidth = w * sc * 0.5; eg.beginPath(); pts.forEach(([a, b], i) => { const [x, y] = map(a, b); i ? eg.lineTo(x / 2, y / 2) : eg.moveTo(x / 2, y / 2); }); eg.stroke(); };
  // LED light lines: drawn about 2 cm wide with a soft halo, and glowing (emissive), so C-shapes, claws and hammers read from afar
  const ledGlow = (map, pts, col, glow, w) => { w *= 2.1; g.lineCap = g.lineJoin = 'round'; line(map, pts, glow, w * 2.6); line(map, pts, col, w); eline(map, pts, glow, w * 2.2); eline(map, pts, col, w); g.lineCap = 'butt'; g.lineJoin = 'miter'; };
  const darkLamp = (x0, y0, x1, y1) => { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, '#2a2e35'); gr.addColorStop(0.45, '#7c838e'); gr.addColorStop(0.7, '#3a3f47'); gr.addColorStop(1, '#a3aab3'); return gr; };
  const redLamp = (x0, y0, x1, y1) => { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, '#2a0306'); gr.addColorStop(0.5, '#7a0b12'); gr.addColorStop(1, '#3d0408'); return gr; };
  // the make's own lamp and grille shapes (design.js), where that make has been done
  const D = designOf(model.make, era, S.y0, S.t, S.gs), FL = D && FRONT[D.hl], RL = D && REAR[D.tl];
  if (FL) hl = S.nose - Math.max(...FL.o.map(p => p[1])) - 0.004; // the lamp's top sits just under the hood edge
  const lensFill = (sh, map, a, b, c, d) => {
    if (sh.lens === 'dark') return darkLamp(...map(a, b), ...map(c, d));
    const gr = g.createLinearGradient(...map(a, b), ...map(c, d));
    if (sh.lens === 'clear') { const t = sh.tint ? 0.75 : 1, c2 = x => new THREE.Color(x).multiplyScalar(t).getStyle(); gr.addColorStop(0, c2('#5e6670')); gr.addColorStop(0.35, c2('#dfe5ec')); gr.addColorStop(0.65, c2('#7d8792')); gr.addColorStop(1, c2('#c9d0d8')); }
    else { gr.addColorStop(0, k < 0.6 ? '#c9c2a0' : '#e6ebf0'); gr.addColorStop(0.6, '#9ea7b2'); gr.addColorStop(1, '#f5f7fa'); }
    return gr;
  };
  const redFill = (sh, map, a, b, c, d) => { if (sh.tone === 'smoke') return redLamp(...map(a, b), ...map(c, d)); const gr = g.createLinearGradient(...map(a, b), ...map(c, d)); gr.addColorStop(0, '#8e0d15'); gr.addColorStop(0.5, '#d0161f'); gr.addColorStop(1, '#9a0f17'); return gr; };
  const tailOn = fn => { eg.fillStyle = RL && RL.tone === 'smoke' ? '#4a050a' : '#9a0a14'; fn(eg, 0.5); }; // tail lamps lit (a soft red glow)
  // a lamp's outline pulled in toward its middle by about d metres: modern lamps without their own LED drawing get an LED
  // contour that follows the lamp's own shape, so every make still shows its own light signature
  const inset = (pts, d) => {
    const zs = pts.map(p => p[0]), ys = pts.map(p => p[1]), cz = (Math.min(...zs) + Math.max(...zs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const fz = Math.max(0.3, 1 - 2 * d / Math.max(0.01, Math.max(...zs) - Math.min(...zs))), fy = Math.max(0.3, 1 - 2 * d / Math.max(0.01, Math.max(...ys) - Math.min(...ys)));
    const q = pts.map(([z, y]) => [cz + (z - cz) * fz, cy + (y - cy) * fy]); return [...q, q[0]];
  };
  const edgeV = sh => { const um = Math.max(...sh.o.map(p => p[0])), vs = sh.o.filter(p => p[0] > Math.min(0.97, um - 0.12)).map(p => p[1]); return [Math.min(...vs), Math.max(...vs)]; }; // the lamp's outer edge
  if (FL && FL.wrap) { // headlight running back onto the fender
    const [v0, v1] = edgeV(FL), w = FL.wrap;
    both(poly(SX, [[xf + 0.05, hl + v1 + 0.01], [xf - w, hl + v1 - 0.005], [xf - w * 0.55, hl + v0 + 0.02], [xf + 0.05, hl + v0]]), lensFill(FL, SX, xf - w, hl + v1, xf, hl + v0), 0.05, 0.5, 1);
    if (FL.drl) ledGlow(SX, [[xf - w * 0.5, hl + v0 + 0.025], [xf + 0.05, hl + v0 + 0.012]], '#f4f8ff', 'rgba(210,230,255,0.35)', 2.4);
  } else if (FL) both(poly(SX, [[xf - 0.1, hl + 0.05], [xf + 0.05, hl + 0.06], [xf + 0.05, hl - 0.05], [xf - 0.06, hl - 0.04]]), lensFill(FL, SX, xf - 0.1, hl, xf, hl), 0.08, 0.5);
  if (RL) { // tail lamp running forward onto the rear wing
    const [v0, v1] = edgeV(RL), w = RL.wrap || 0.1;
    both(poly(SX, [[xr - 0.05, tlY + v1], [xr + w, tlY + v1 - 0.012], [xr + w * 0.7, tlY + v0 + 0.02], [xr - 0.05, tlY + v0]]), redFill(RL, SX, xr, tlY + v1, xr + w, tlY + v0), 0.05, 0, 1); tailOn(poly(SX, [[xr - 0.05, tlY + v1], [xr + w, tlY + v1 - 0.012], [xr + w * 0.7, tlY + v0 + 0.02], [xr - 0.05, tlY + v0]]));
    for (const l of RL.led || []) if (l[l.length - 1][0] > 0.9 || l[0][0] > 0.9) { ledGlow(SX, [[xr - 0.05, tlY + (v1 - 0.025)], [xr + w * 0.85, tlY + (v1 - 0.03)]], '#ff3a44', 'rgba(255,40,50,0.35)', 2.2); break; }
  }
  if (FL || RL) { /* done above */ }
  else if (modern) {
    const pts = [[xf - 0.46, hl + 0.075], [xf + 0.05, hl + 0.085], [xf + 0.05, hl - 0.035], [xf - 0.22, hl + 0.01]];
    both(poly(SX, pts), darkLamp(...SX(xf - 0.46, hl + 0.08), ...SX(xf, hl - 0.03)), 0.04, 0.5, 1);
    ledGlow(SX, [[xf - 0.2, hl + 0.018], [xf + 0.05, hl - 0.022]], '#f4f8ff', 'rgba(210,230,255,0.35)', 2.4);
    const rp = [[xr - 0.05, tlY + 0.085], [xr + (S.deck ? 0.42 : 0.34), tlY + 0.07], [xr + (S.deck ? 0.3 : 0.24), tlY - 0.02], [xr - 0.05, tlY - 0.07]];
    both(poly(SX, rp), redLamp(...SX(xr, tlY + 0.08), ...SX(xr + 0.3, tlY - 0.05)), 0.04, 0, 1);
    ledGlow(SX, [[xr - 0.05, tlY + 0.045], [xr + (S.deck ? 0.36 : 0.28), tlY + 0.045]], '#ff3a44', 'rgba(255,40,50,0.35)', 2.2);
  } else {
    both(poly(SX, [[xf - 0.28, hl + 0.055], [xf + 0.05, hl + 0.07], [xf + 0.05, hl - 0.05], [xf - 0.16, hl - 0.03]]), hlCol, 0.08, 0.5);
    both(poly(SX, [[xr - 0.05, tlY + 0.09], [xr + (S.deck ? 0.3 : 0.18), tlY + 0.08], [xr + (S.deck ? 0.26 : 0.14), tlY - 0.06], [xr - 0.05, tlY - 0.07]]), '#a5141c', 0.12, 0);
  }
  if (S.t === 'hatch' || S.t === 'suv' || S.t === 'wagon') line(SX, [[xr + 0.02, tlY - 0.22], [xr + 0.08, S.H - 0.15]], gap, 1.5);

  if (era > 0) { // shoulder crease along the side (light edge above, shade below), and two creases on the hood
    const cy = x => S.beltAt(x) - (era === 2 ? 0.1 : 0.14), xs = [xf - 0.35, S.xaf, (S.xaf + S.xar) / 2, S.xar, xr + 0.12];
    const ck = 1 - 0.45 * S.rd; // rounder bodies have a softer crease
    line(SX, xs.map(x => [x, cy(x) + 0.006]), `rgba(255,255,255,${0.38 * ck})`, 2.2); line(SX, xs.map(x => [x, cy(x) - 0.012]), `rgba(0,0,0,${0.16 * ck})`, 5 + 3 * S.rd);
    line(SX, xs.map(x => [x, cy(x) - 0.03]), 'rgba(0,0,0,0.07)', 8);
    // a softer crease low on the doors, between the wheel arches
    const ly = S.bottom(0) + 0.2, xl = [S.xaf - S.r - 0.12, S.xar + S.r + 0.12];
    line(SX, [[xl[0], ly + 0.02], [xl[1], ly]], 'rgba(255,255,255,0.22)', 1.8); line(SX, [[xl[0], ly + 0.034], [xl[1], ly + 0.014]], 'rgba(0,0,0,0.09)', 4);
  }

  // ---- front ----
  const fy = y => y; // heights as is
  if (blackBumper) both(rect(FR, -hw - 0.1, yb - 0.1, hw + 0.1, S.nose - 0.05), plastic, 0.7, 0);
  // lower intake
  const lw = { frame: 0.62, shield: 0.55, none: 0.5 }[st.grille] || 0.58, ybF = S.bottom(S.xf - 0.04);
  if (modern) {
    // modern bumper: wide lower grille under the plate, black corner vents with LED fog lamps, a crease under the lamps
    both(poly(FR, [[-hw * 0.6, ybF + 0.04], [hw * 0.6, ybF + 0.04], [hw * 0.68, ybF + 0.19], [-hw * 0.68, ybF + 0.19]]), '#121316', 0.7, 0);
    for (let i = 0; i < 5; i++) line(FR, [[-hw * 0.62, ybF + 0.065 + i * 0.028], [hw * 0.62, ybF + 0.065 + i * 0.028]], 'rgba(255,255,255,.09)', 1.2);
    line(FR, [[-hw * 0.68, ybF + 0.19], [hw * 0.68, ybF + 0.19]], st.grille === 'none' ? '#2a2d31' : '#8f959c', 2);
    for (const sgn of [-1, 1]) {
      both(poly(FR, [[sgn * (hw * 0.7), ybF + 0.06], [sgn * (hw - 0.04), ybF + 0.08], [sgn * (hw + 0.02), ybF + 0.3], [sgn * (hw * 0.77), ybF + 0.25]]), '#141518', 0.7, 0);
      ledGlow(FR, [[sgn * (hw * 0.76), ybF + 0.12], [sgn * (hw - 0.06), ybF + 0.14]], '#e9f0fa', 'rgba(210,230,255,0.25)', 1.8);
    }
    line(FR, [[-hw * 0.85, hl - 0.1], [-hw * 0.3, hl - 0.085], [hw * 0.3, hl - 0.085], [hw * 0.85, hl - 0.1]], 'rgba(255,255,255,0.2)', 1.4);
    line(FR, [[-hw * 0.85, hl - 0.108], [-hw * 0.3, hl - 0.093], [hw * 0.3, hl - 0.093], [hw * 0.85, hl - 0.108]], 'rgba(0,0,0,0.18)', 1.6);
  } else {
  const yb = era === 1 ? ybF - 0.02 : yb0; // 2000s cars: the intake sits on the bumper face
  both(poly(FR, [[-hw * lw, yb + 0.06], [hw * lw, yb + 0.06], [hw * lw * 0.92, yb + 0.22], [-hw * lw * 0.92, yb + 0.22]]), plastic, 0.7, 0);
  for (let i = 0; i < 6; i++) line(FR, [[-hw * lw * 0.9, yb + 0.08 + i * 0.025], [hw * lw * 0.9, yb + 0.08 + i * 0.025]], 'rgba(255,255,255,.07)', 1);
  if (era > 0 && st.grille !== 'none') for (const sgn of [-1, 1]) both(ell(FR, sgn * (hw - 0.22), yb + 0.16, 0.06, 0.04), '#3a3e45', 0.15, 0.5); // fog lights
  }
  // headlights
  const hlShape = (sgn) => {
    const zi = sgn * (hw - [0.5, 0.5, 0.5][era]), zo = sgn * (hw + 0.02), t = hl;
    if (st.hl === 'round' && S.model.id === 'fiato-cinque') return [ell(FR, sgn * (hw - 0.27), t, 0.12, 0.1)];
    if (era === 0 || st.hl === 'round') return [poly(FR, [[zi, t - 0.07], [zo, t - 0.07], [zo, t + 0.07], [zi, t + 0.075]])];
    if (st.hl === 'slim' && era === 2) return [poly(FR, [[zi, t - 0.04], [zo, t - 0.075], [zo, t + 0.07], [zi, t + 0.045]])];
    if (st.hl === 'fang') return [poly(FR, [[zi, t - 0.04], [zo, t - 0.08], [zo, t + 0.05], [zi, t + 0.06]])];
    if (st.hl === 'twin') return [poly(FR, [[zi, t - 0.05], [zo, t - 0.07], [zo, t + 0.06], [zi, t + 0.06]])];
    return [poly(FR, [[zi, t - 0.045], [zo, t - 0.085], [zo, t + 0.06], [zi, t + 0.055]])];
  };
  if (FL) for (const sgn of [-1, 1]) {
    const zi = sgn * (hw - FL.w), zo = sgn * (hw + 0.02), Z = u => zi + (zo - zi) * u, at = o => { const q = o.map(([u, v, c]) => [Z(u), hl + v, c]); return FL.cv ? smooth(q, true) : q; }, pts = at(FL.o);
    both(poly(FR, pts), lensFill(FL, FR, zi, hl + 0.06, zo, hl - 0.05), 0.05, 0.5, 1);
    for (const o of FL.o2 || []) { const q = at(o); both(poly(FR, q), lensFill(FL, FR, zi, hl + 0.06, zo, hl - 0.05), 0.05, 0.5, 1); line(FR, [...q, q[0]], FL.lens === 'dark' ? '#5d636c' : '#232529', 1.4); }
    for (const [u, v, rx, ry] of FL.refl || []) { both(ell(FR, Z(u), hl + v, rx, ry), '#7d8690', 0.05, 0.9, 1); both(ell(FR, Z(u), hl + v, rx * 0.78, ry * 0.78), '#cfd5dc', 0.05, 0.9, 1); both(ell(FR, Z(u), hl + v, rx * 0.4, ry * 0.4), '#9aa3ad', 0.05, 0.9, 1); both(ell(FR, Z(u), hl + v, rx * 0.18, ry * 0.18), '#ffffff', 0.02, 0.3, 1); }
    for (const [u0, v0, u1, v1] of FL.amber || []) both(rect(FR, Z(u0), hl + v0, Z(u1), hl + v1), '#e58a1f', 0.08, 0.2, 1); // amber indicator in the lamp
    line(FR, [...pts, pts[0]], FL.lens === 'dark' ? '#5d636c' : '#232529', FL.lens === 'dark' ? 1.4 : 2.4);
    for (const [u, v, r] of FL.proj || []) { const zc = Z(u); both(ell(FR, zc, hl + v, r, r * 0.9), '#0c0e11', 0.05, 0.3, 1); both(ell(FR, zc, hl + v, r * 0.55, r * 0.5), '#c9d3df', 0.03, 0.9, 1); both(ell(FR, zc - sgn * 0.004, hl + v + 0.005, r * 0.18, r * 0.16), '#ffffff', 0.02, 0.2, 1); }
    for (const d of FL.drl || []) { const q = d.map(([u, v, c]) => [Z(u), hl + v, c]); ledGlow(FR, FL.cv ? smooth(q, false) : q, '#f6faff', 'rgba(210,230,255,0.32)', 2.6); }
    if (!FL.drl && !FL.rings && S.y0 >= 2011 && FL.lens !== 'old') ledGlow(FR, inset(pts, 0.014), '#f6faff', 'rgba(210,230,255,0.3)', 1.5); // LED contour
    for (const [u, v, r, ry] of FL.rings || []) { const q = []; for (let i = 0; i <= 32; i++) q.push([Z(u) + r * Math.cos(i / 16 * Math.PI), hl + v + (ry || r) * Math.sin(i / 16 * Math.PI)]); ledGlow(FR, q, '#f6faff', 'rgba(210,230,255,0.3)', 2); } // halo rings
    if (era > 0) both(rect(FR, Z(0.9), hl + edgeV(FL)[0] + 0.008, Z(0.99), hl + edgeV(FL)[0] + 0.03), FL.lens === 'dark' ? '#3a3125' : '#d8a050', 0.08, 0.2, 1); // indicator
  }
  else if (modern) for (const sgn of [-1, 1]) {
    // narrow lamp whose top follows the hood edge; inner end tapers into the grille band
    const zi = sgn * (hw - 0.5), zo = sgn * (hw + 0.02), shp = st.hl === 'round' ? 0.03 : st.hl === 'fang' ? -0.02 : 0;
    const sl = S.gs.lamp === 'slim' ? 0.55 : 1; // slim: the thin LED lamps of the newest designs
    const P0 = [[zi, hl - 0.03 * sl + shp], [sgn * (hw - 0.2), hl - 0.045 * sl], [zo, hl - 0.03 * sl], [zo, hl + 0.06 * sl], [zi, hl + 0.045 * sl]];
    both(poly(FR, P0), darkLamp(...FR(zi, hl + 0.05), ...FR(zo, hl - 0.04)), 0.04, 0.5, 1);
    line(FR, [...P0, P0[0]], '#5d636c', 1.4); // chrome bezel
    // two LED projector modules
    for (const [dz, rr0] of [[0.13, 0.034], [0.27, 0.03]]) { const rr = rr0 * (sl < 1 ? 0.7 : 1); const zc = sgn * (hw - dz); both(ell(FR, zc, hl + 0.012, rr, rr * 0.9), '#0c0e11', 0.05, 0.3, 1); both(ell(FR, zc, hl + 0.012, rr * 0.55, rr * 0.5), '#c9d3df', 0.03, 0.9, 1); both(ell(FR, zc - sgn * 0.006, hl + 0.018, rr * 0.18, rr * 0.16), '#ffffff', 0.02, 0.2, 1); }
    // daytime running light: a bright strip along the lower edge, turning up at the inner end
    ledGlow(FR, [[sgn * (hw - 0.02), hl - 0.018 * sl], [sgn * (hw - 0.2), hl - 0.032 * sl], [sgn * (hw - 0.44), hl - 0.016 * sl], [sgn * (hw - 0.47), hl + 0.03 * sl]], '#f6faff', 'rgba(210,230,255,0.32)', 2.6);
  }
  else for (const sgn of [-1, 1]) {
    const gr = g.createLinearGradient(...FR(sgn * (hw - 0.45), hl + 0.06), ...FR(sgn * hw, hl - 0.08));
    if (era === 1) { gr.addColorStop(0, '#5e6670'); gr.addColorStop(0.35, '#dfe5ec'); gr.addColorStop(0.65, '#7d8792'); gr.addColorStop(1, '#c9d0d8'); } // 2000s clear glass over chrome reflectors
    else { gr.addColorStop(0, era === 0 && k < 0.6 ? '#c9c2a0' : '#e6ebf0'); gr.addColorStop(0.6, '#9ea7b2'); gr.addColorStop(1, '#f5f7fa'); }
    for (const f of hlShape(sgn)) both(f, gr, 0.06, 0.6, era === 1 ? 1 : undefined);
    if (era === 1) { const zi = sgn * (hw - 0.5), zo = sgn * (hw + 0.02); line(FR, [[zi, hl - 0.045], [zo, hl - 0.08], [zo, hl + 0.055], [zi, hl + 0.05], [zi, hl - 0.045]], '#4a5058', 1.6); both(ell(FR, sgn * (hw - 0.36), hl - 0.005, 0.05, 0.045), '#aeb6c0', 0.05, 0.9, 1); }
    // projector / reflector details
    const zc = sgn * (hw - 0.24);
    if (era === 0) { both(ell(FR, zc + sgn * 0.06, hl, 0.06, 0.055), '#f3f5f8', 0.05, 0.8); both(ell(FR, zc - sgn * 0.1, hl, 0.045, 0.045), '#dfe4ea', 0.05, 0.8); }
    else { both(ell(FR, zc, hl, 0.045, 0.04), '#2c3038', 0.1, 0.4); both(ell(FR, zc, hl, 0.022, 0.02), '#f8fbff', 0.05, 0.8); }
  }
  // grille by make
  // a grille described in design.js (GRILLE): the right half of its outline, mirrored, with slats, bars and a badge height
  function drawGrille(G) {
    const sx = G.rel ? gIn : 1, Y = y => hl + y, half = G.o.map(([z, y, c]) => [z * sx, Y(y), c]);
    const shapes = G.two ? [half, half.map(([z, y, c]) => [-z, y, c])] : [[...half, ...half.slice().reverse().map(([z, y, c]) => [-z, y, c])]];
    const frameCol = { chrome, black: "#0d0e10", gloss: "#16181b", body: base, dark: "#2b2f35" }[G.frame] || G.frame;
    for (let sh of shapes) {
      if (G.cv) sh = smooth(sh, true);
      both(poly(FR, sh), G.fill || '#15171a', G.fill ? 0.12 : 0.6, G.fill ? 0.3 : 0.1);
      g.save(); g.beginPath(); sh.forEach(([a, b], i) => { const [x, y] = FR(a, b); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); g.clip();
      const zs = sh.map(p => p[0]), ys = sh.map(p => p[1]), z0 = Math.min(...zs), z1 = Math.max(...zs), y0 = Math.min(...ys), y1 = Math.max(...ys), sc2 = G.slat || '#8a9097';
      if (G.h) for (let y = y0 + G.h / 2; y < y1; y += G.h) line(FR, [[z0, y], [z1, y]], sc2, G.hw || 1.6);
      if (G.v) for (let z = Math.ceil(z0 / G.v) * G.v; z < z1; z += G.v) line(FR, [[z, y0], [z, y1]], sc2, G.vw || 1.6);
      if (G.hex) for (let y = y0, r = 0; y < y1; y += G.hex * 0.87, r++) for (let z = z0 + (r % 2) * G.hex / 2; z < z1; z += G.hex) both(ell(FR, z, y, G.hex * 0.3, G.hex * 0.26), sc2, 0.4, 0.6);
      g.restore();
      if (frameCol) line(FR, [...sh, sh[0]], frameCol, G.fw || 2.6);
    }
    for (const b of G.bars || []) { const q = b.map(([z, y, c]) => [z * sx, Y(y), c]); for (const m of [1, -1]) line(FR, (G.cv ? smooth(q, false) : q).map(([z, y]) => [m * z, y]), G.barCol ? ({ chrome, body: base }[G.barCol] || G.barCol) : chrome, G.bw || 3); }
    for (const b of G.led || []) { const q = b.map(([z, y]) => [z * sx, Y(y)]); for (const m of [1, -1]) ledGlow(FR, q.map(([z, y]) => [m * z, y]), '#f6faff', 'rgba(210,230,255,0.3)', 2); }
    if (G.low) drawGrille(G.low);
    return G.badge === 'none' ? -2 : G.badge === 'word' ? -1 : Y(G.badge != null ? G.badge : 0.005);
  }
  const gy0 = hl - 0.11, gy1 = Math.min(hl + 0.06, S.nose + 0.08), gwid = hw - 0.5;
  const mesh = (fn, col = '#15171a') => { both(fn, col, 0.6, 0.1); };
  const gIn = FL ? hw - FL.w : gwid; // grille reaches the inner ends of the lamps
  let skBadge = null; // Skodia: height of the round badge above the grille (-1: the make is written out instead)
  const GD = D && GRILLE[D.gr];
  if (GD) skBadge = drawGrille(GD);
  switch (GD ? '' : D ? (D.gr === 'vw3' ? 'old' : D.gr) : era === 0 && st.grille !== 'kidney' && st.grille !== 'star' ? 'old' : st.grille) {
    // Volkner: black slatted grille (1997-2003), a big V-shaped shield (2003-2008), then a horizontal band joining the lamps
    case 'vw4': mesh(rect(FR, -gIn, hl - 0.055, gIn, hl + 0.06)); for (let i = 0; i < 4; i++) line(FR, [[-gIn, hl - 0.035 + i * 0.03], [gIn, hl - 0.035 + i * 0.03]], '#3d4248', 2); break;
    case 'vw5': mesh(rect(FR, -gIn, hl - 0.015, gIn, hl + 0.05)); mesh(poly(FR, [[-0.4, hl - 0.045], [0.4, hl - 0.045], [0.31, ybF + 0.12], [-0.31, ybF + 0.12]]), '#141518');
      for (let i = 0; i < 7; i++) line(FR, [[-0.38 + i * 0.012, hl - 0.06 - i * 0.045], [0.38 - i * 0.012, hl - 0.06 - i * 0.045]], '#2c3036', 1.4);
      if (S.t !== 'hatch') line(FR, [[-0.4, hl - 0.045], [0.4, hl - 0.045], [0.31, ybF + 0.12], [-0.31, ybF + 0.12], [-0.4, hl - 0.045]], chrome, 3); break;
    case 'vw6': mesh(rect(FR, -gIn, hl - 0.05, gIn, hl + 0.05)); line(FR, [[-gIn, hl + 0.004], [gIn, hl + 0.004]], chrome, 2.4); for (let i = 0; i < 3; i++) line(FR, [[-gIn, hl - 0.03 + i * 0.03], [gIn, hl - 0.03 + i * 0.03]], '#3a3e44', 1.4); break;
    case 'vw7': mesh(rect(FR, -gIn, hl - 0.035, gIn, hl + 0.045)); line(FR, [[-gIn - 0.06, hl + 0.014], [gIn + 0.06, hl + 0.014]], chrome, 2.6);
      if (S.t !== 'hatch') for (const dy of [-0.012, 0.036]) line(FR, [[-gIn, hl + dy], [gIn, hl + dy]], chrome, 1.8); break;
    case 'vw8': mesh(rect(FR, -gIn, hl - 0.02, gIn, hl + 0.03)); break;
    case 'vwid': both(rect(FR, -gIn, hl - 0.025, gIn, hl + 0.03), '#0d0e10', 0.08, 0.2, 1); break;
    // Skodia: chrome-framed grille with vertical slats under the badge; wider and sharper with every design period
    case 'sk1': case 'sk2': case 'sk3': {
      const a = { sk1: 0.27, sk2: 0.3, sk3: Math.min(gIn + 0.01, 0.37) }[D.gr], b = a - (D.gr === 'sk3' ? 0.06 : 0.05), yT = hl + (D.gr === 'sk3' ? 0.045 : 0.055), yB = hl - (D.gr === 'sk1' ? 0.075 : D.gr === 'sk2' ? 0.1 : 0.085);
      const pk = D.gr === 'sk2' ? 0.025 : 0.014, gp = [[-b, yB], [b, yB], [a, yT], [0.07, yT + pk * 0.6], [0, yT + pk], [-0.07, yT + pk * 0.6], [-a, yT]];
      mesh(poly(FR, gp));
      const n = Math.round(a / 0.034), dbl = D.gr === 'sk3';
      for (let i = -n + 1; i < n; i++) for (const d of dbl ? [-0.006, 0.006] : [0]) line(FR, [[i * 0.034 * b / a + d, yB + 0.008], [i * 0.034 + d, yT - 0.004]], '#a7adb4', dbl ? 1.3 : 2);
      line(FR, [...gp, gp[0]], chrome, D.gr === 'sk1' ? 3.2 : 2.6); skBadge = yT + pk + 0.03; break;
    }
    case 'sk4': case 'skev': {
      const a = gIn + 0.012, yT = hl + 0.03, gp = [[-a, yT], [a, yT], [a + 0.012, hl - 0.025], [a - 0.08, hl - 0.105], [-(a - 0.08), hl - 0.105], [-(a + 0.012), hl - 0.025]];
      mesh(poly(FR, gp), D.gr === 'skev' ? '#0f1113' : '#15171a');
      for (let z = -a + 0.035; z < a - 0.02; z += 0.032) {
        const y0 = hl - 0.095 + Math.max(0, Math.abs(z) - (a - 0.09)) * 0.9;
        if (D.gr === 'skev') ledGlow(FR, [[z, y0], [z, yT - 0.006]], '#dfe8f5', 'rgba(200,220,255,0.18)', 1.1);
        else for (const d of [-0.006, 0.006]) line(FR, [[z + d, y0], [z + d, yT - 0.006]], '#80868e', 1.2);
      }
      line(FR, [...gp, gp[0]], chrome, 2.2); skBadge = yT + 0.035; break;
    }
    case 'sk5': { // 2024: a dark, glossy face between the slim lamps and the make written above it
      const a = gIn + 0.01, gp = [[-a, hl + 0.025], [a, hl + 0.025], [a - 0.03, hl - 0.07], [-(a - 0.03), hl - 0.07]];
      both(poly(FR, gp), '#0e0f11', 0.08, 0.2, 1); for (let z = -a + 0.05; z < a - 0.04; z += 0.05) line(FR, [[z, hl - 0.062], [z, hl + 0.018]], '#262a2f', 1.2);
      skBadge = -1; break;
    }
    case 'old': mesh(rect(FR, -gwid, hl - 0.06, gwid, hl + 0.06)); for (let i = 0; i < 4; i++) line(FR, [[-gwid, hl - 0.045 + i * 0.03], [gwid, hl - 0.045 + i * 0.03]], '#55595f', 2); break;
    case 'bars': mesh(rect(FR, -gwid, hl - 0.04, gwid, hl + 0.05)); line(FR, [[-gwid, hl + 0.005], [gwid, hl + 0.005]], chrome, 3); break;
    case 'butterfly': mesh(poly(FR, [[-0.32, gy0], [0.32, gy0], [0.36, hl + 0.05], [0, hl + 0.08], [-0.36, hl + 0.05]])); for (let i = -7; i <= 7; i++) line(FR, [[i * 0.042, gy0 + 0.01], [i * 0.045, hl + 0.05]], '#8a9097', 2); line(FR, [[-0.32, gy0], [0.32, gy0], [0.36, hl + 0.05], [0, hl + 0.08], [-0.36, hl + 0.05], [-0.32, gy0]], chrome, 3); break;
    case 'wing': mesh(poly(FR, [[-0.34, gy0], [0.34, gy0], [0.37, hl + 0.04], [-0.37, hl + 0.04]])); line(FR, [[-0.36, hl - 0.02], [0, hl + 0.0], [0.36, hl - 0.02]], chrome, 5); break;
    case 'trapez': mesh(poly(FR, [[-0.3, yb + 0.25], [0.3, yb + 0.25], [0.42, hl + 0.04], [-0.42, hl + 0.04]])); for (let i = 0; i < 6; i++) line(FR, [[-0.4, yb + 0.28 + i * 0.05], [0.4, yb + 0.28 + i * 0.05]], '#3b3f45', 1.5); break;
    case 'kidney': for (const s of [-1, 1]) { mesh(poly(FR, [[s * 0.04, gy0], [s * 0.23, gy0 + 0.01], [s * 0.25, hl + 0.06], [s * 0.05, hl + 0.07]])); line(FR, [[s * 0.04, gy0], [s * 0.23, gy0 + 0.01], [s * 0.25, hl + 0.06], [s * 0.05, hl + 0.07], [s * 0.04, gy0]], chrome, 4); for (let i = 1; i < 7; i++) line(FR, [[s * (0.04 + i * 0.03), gy0 + 0.01], [s * (0.045 + i * 0.03), hl + 0.065]], '#9aa0a7', 1.6); } break;
    case 'star': mesh(poly(FR, [[-0.42, gy0 - 0.03], [0.42, gy0 - 0.03], [0.44, hl + 0.06], [-0.44, hl + 0.06]])); line(FR, [[-0.42, hl - 0.03], [0.42, hl - 0.03]], chrome, 5); line(FR, [[-0.42, hl + 0.02], [0.42, hl + 0.02]], chrome, 3); both(ell(FR, 0, hl - 0.01, 0.1, 0.1), chrome, 0.1, 1); both(ell(FR, 0, hl - 0.01, 0.075, 0.075), '#1d1f22', 0.3, 0.5); line(FR, [[0, hl + 0.06], [0, hl - 0.01], [-0.06, hl - 0.05]], chrome, 3); line(FR, [[0, hl - 0.01], [0.06, hl - 0.05]], chrome, 3); break;
    case 'frame': mesh(poly(FR, [[-0.3, yb + 0.12], [0.3, yb + 0.12], [0.42, yb + 0.3], [0.38, hl + 0.06], [-0.38, hl + 0.06], [-0.42, yb + 0.3]])); line(FR, [[-0.3, yb + 0.12], [0.3, yb + 0.12], [0.42, yb + 0.3], [0.38, hl + 0.06], [-0.38, hl + 0.06], [-0.42, yb + 0.3], [-0.3, yb + 0.12]], '#8d939a', 3); for (let i = 0; i < 9; i++) line(FR, [[-0.38, yb + 0.16 + i * 0.045], [0.38, yb + 0.16 + i * 0.045]], '#30343a', 1.6); break;
    case 'shield': mesh(poly(FR, [[-0.25, yb + 0.15], [0.25, yb + 0.15], [0.42, hl - 0.04], [0.34, hl + 0.06], [-0.34, hl + 0.06], [-0.42, hl - 0.04]])); line(FR, [[-0.42, hl - 0.04], [-0.25, yb + 0.15], [0.25, yb + 0.15], [0.42, hl - 0.04]], chrome, 3); break;
    case 'cascade': mesh(poly(FR, [[-0.28, yb + 0.18], [0.28, yb + 0.18], [0.44, hl + 0.05], [-0.44, hl + 0.05]])); for (let i = 0; i < 7; i++) for (let j = -6; j <= 6; j++) both(rect(FR, j * 0.06 - 0.02, yb + 0.22 + i * 0.05, j * 0.06 + 0.02, yb + 0.25 + i * 0.05), '#3e434a', 0.4, 0.4); break;
    case 'tiger': mesh(poly(FR, [[-0.36, gy0], [-0.06, gy0 + 0.02], [0, gy0 - 0.01], [0.06, gy0 + 0.02], [0.36, gy0], [0.38, hl + 0.05], [0.06, hl + 0.04], [0, hl + 0.06], [-0.06, hl + 0.04], [-0.38, hl + 0.05]])); line(FR, [[-0.38, hl + 0.05], [-0.06, hl + 0.04], [0, hl + 0.06], [0.06, hl + 0.04], [0.38, hl + 0.05]], chrome, 3); break;
    case 'dacio': mesh(rect(FR, -0.4, hl - 0.06, 0.4, hl + 0.05)); for (let i = 0; i < 3; i++) line(FR, [[-0.4, hl - 0.04 + i * 0.035], [0.4, hl - 0.04 + i * 0.035]], chrome, 3); break;
    case 'wide': mesh(poly(FR, [[-0.5, yb + 0.2], [0.5, yb + 0.2], [0.46, hl + 0.03], [-0.46, hl + 0.03]])); for (let i = 0; i < 7; i++) line(FR, [[-0.48, yb + 0.23 + i * 0.04], [0.48, yb + 0.23 + i * 0.04]], '#3b4047', 1.5); break;
    case 'slim': mesh(rect(FR, -gwid, hl - 0.03, gwid, hl + 0.04)); line(FR, [[-gwid, hl + 0.04], [gwid, hl + 0.04]], chrome, 2.5); break;
    case 'small': mesh(rect(FR, -0.25, hl - 0.02, 0.25, hl + 0.02)); break;
    case 'none': mesh(rect(FR, -0.5, yb + 0.06, 0.5, yb + 0.12)); break;
  }
  if (modern && S.gs.bar) ledGlow(FR, [[-(hw - 0.48), hl + 0.03 * (S.gs.lamp === 'slim' ? 0.55 : 1)], [hw - 0.48, hl + 0.03 * (S.gs.lamp === 'slim' ? 0.55 : 1)]], '#f6faff', 'rgba(210,230,255,0.3)', 1.8); // light bar across the grille
  const word = (map, y, h, col) => { g.fillStyle = col; g.font = `bold ${h * mpx}px Arial`; g.textAlign = 'center'; const [x, yy] = map(0, y); if (g.letterSpacing !== undefined) g.letterSpacing = `${h * mpx * 0.45}px`; g.fillText(MAKE_WORD[model.make] || model.make.toUpperCase(), x, yy); if (g.letterSpacing !== undefined) g.letterSpacing = '0px'; };
  // make badges (design.js BADGE): simple shapes in the spirit of the real ones; drawn by drawBadge (also used for logos)
  const H = { both, ell, poly, rect, line, word, chrome };
  const badge = (map, y, k) => drawBadge(H, model.make, map, y, k);
  if (skBadge === -1) word(FR, hl + (GD && GD.wordY != null ? GD.wordY : 0.045), 0.028, '#d5d9de');
  else if (skBadge === -2) { /* no badge */ }
  else if (skBadge != null && BADGE[model.make]) badge(FR, skBadge, (GD && GD.bs) || 1);
  else if (skBadge != null) wingBadge(H, FR, skBadge); // round badge: chrome ring, black disc, green winged arrow
  else if (st.grille !== 'none') plainBadge(H, FR, hl + 0.005, model.make);
  // plates
  const plate = (map, z, y) => {
    both(rect(map, z - 0.26, y - 0.055, z + 0.26, y + 0.055), '#f4f4ef', 0.5, 0);
    const [x0, y0] = map(z + 0.26, y + 0.055), [x1, y1] = map(z - 0.26, y - 0.055), L = Math.min(x0, x1), T = Math.min(y0, y1), Wp = Math.abs(x1 - x0), Hp = Math.abs(y1 - y0);
    g.fillStyle = '#1d3f9c'; g.fillRect(L, T, Wp * 0.085, Hp);
    g.fillStyle = '#ffd94a'; g.font = `${Hp * 0.28}px Arial`; g.textAlign = 'center'; g.fillText('H', L + Wp * 0.042, T + Hp * 0.86);
    g.fillStyle = '#111'; g.font = `bold ${Hp * 0.72}px "DIN Alternate", "Arial Narrow", Arial, sans-serif`; g.textBaseline = 'middle'; g.fillText(plateText(car.id), L + Wp * 0.54, T + Hp * 0.55);
    g.strokeStyle = '#222'; g.lineWidth = 1.5 * sc; g.strokeRect(L, T, Wp, Hp);
  };
  plate(FR, (GD && GD.plateZ) || 0, modern ? ybF + 0.265 : era === 1 ? ybF + 0.2 : yb + 0.2);

  // ---- rear ----
  if (blackBumper) both(rect(RE, -hw - 0.1, yb - 0.1, hw + 0.1, S.belt - 0.32), plastic, 0.7, 0);
  const ybR = era > 0 ? S.bottom(S.xr + 0.04) : yb;
  both(rect(RE, -hw * 0.6, ybR + 0.02, hw * 0.6, ybR + 0.1), plastic, 0.7, 0); // diffuser
  if (S.deck && S.t !== 'pickup') { // three-box cars: the boot lid's shut line between the lamps and the bumper's top edge
    const zl = hw - (RL ? RL.w : 0.42) + 0.02, yl = tlY - 0.075;
    line(RE, [[-zl, S.deck + 0.02], [-zl, yl], [zl, yl], [zl, S.deck + 0.02]], gap, 1.6);
    line(RE, [[-hw * 0.97, ybR + 0.36], [hw * 0.97, ybR + 0.36]], 'rgba(0,0,0,0.22)', 2.2);
    line(RE, [[-hw * 0.97, ybR + 0.355], [hw * 0.97, ybR + 0.355]], 'rgba(255,255,255,0.18)', 1);
  }
  if (RL) for (const sgn of [-1, 1]) {
    const zi = sgn * (hw - RL.w), zo = sgn * (hw + 0.02), Z = u => zi + (zo - zi) * u, at = o => { const q = o.map(([u, v, c]) => [Z(u), tlY + v, c]); return RL.cv ? smooth(q, true) : q; }, pts = at(RL.o);
    both(poly(RE, pts), redFill(RL, RE, zi, tlY + 0.05, zo, tlY - 0.06), 0.05, 0, 1); tailOn(poly(RE, pts));
    for (const o of RL.o2 || []) { const q = at(o); both(poly(RE, q), redFill(RL, RE, zi, tlY + 0.05, zo, tlY - 0.06), 0.05, 0, 1); tailOn(poly(RE, q)); line(RE, [...q, q[0]], '#3a0a0d', 1.2); }
    for (const [u0, v0, u1, v1] of RL.amber || []) both(rect(RE, Z(u0), tlY + v0, Z(u1), tlY + v1), '#e58a1f', 0.08, 0, 1);
    for (const [u0, v0, u1, v1] of RL.white || []) both(rect(RE, Z(u0), tlY + v0, Z(u1), tlY + v1), '#e3e6ea', 0.08, 0.2, 1);
    for (const [u, v, r] of RL.rings || []) { both(ell(RE, Z(u), tlY + v, r, r), '#ff3a44', 0.08, 0, 1); both(ell(RE, Z(u), tlY + v, r * 0.68, r * 0.68), RL.tone === 'smoke' ? '#4a060a' : '#a0101a', 0.08, 0, 1); }
    for (const l of RL.led || []) { const q = l.map(([u, v, c]) => [Z(u), tlY + v, c]); ledGlow(RE, RL.cv ? smooth(q, false) : q, '#ff3542', 'rgba(255,40,55,0.38)', 2.2); }
    if (!RL.led && !RL.rings && S.y0 >= 2008) ledGlow(RE, inset(pts, 0.013), '#ff3542', 'rgba(255,40,55,0.4)', 1.6); // LED contour
    line(RE, [...pts, pts[0]], '#16030a', 2.4); // a dark rim, so the lamp stands out even on a red car
    if (RL.split) line(RE, [[Z(RL.split), tlY - 0.1], [Z(RL.split), tlY + 0.1]], gap, 1.6); // tailgate cut through the lamp
    both(rect(RE, sgn * (hw - 0.3), ybR + 0.14, sgn * (hw - 0.12), ybR + 0.16), '#7a0c10', 0.2, 0);
  }
  else if (modern) for (const sgn of [-1, 1]) {
    // wide, low lamp split between body and tailgate / boot lid; smoked red with LED light guides
    const zi = sgn * (hw - (S.deck ? 0.56 : 0.5)), zo = sgn * (hw + 0.02), zs = sgn * (hw - 0.26);
    const P0 = [[zi, tlY - 0.005], [zo, tlY - 0.075], [zo, tlY + 0.085], [zi, tlY + 0.055]];
    both(poly(RE, P0), redLamp(...RE(zi, tlY + 0.05), ...RE(zo, tlY - 0.06)), 0.04, 0, 1);
    line(RE, [...P0, P0[0]], '#3a0a0d', 1.2);
    ledGlow(RE, [[zi + sgn * 0.03, tlY + 0.04], [zo - sgn * 0.02, tlY + 0.06], [zo - sgn * 0.02, tlY - 0.05]], '#ff3542', 'rgba(255,40,55,0.38)', 2.4);
    ledGlow(RE, [[zi + sgn * 0.05, tlY + 0.012], [zs, tlY + 0.0]], '#ff5a63', 'rgba(255,40,55,0.3)', 1.6);
    both(rect(RE, zs + sgn * 0.03, tlY - 0.045, zs + sgn * 0.1, tlY - 0.012), '#d9dde3', 0.08, 0.3, 1); // reverse light
    line(RE, [[zs, tlY - 0.09], [zs, tlY + 0.1]], gap, 1.6); // tailgate cut through the lamp
    both(rect(RE, sgn * (hw - 0.3), ybR + 0.14, sgn * (hw - 0.12), ybR + 0.16), '#7a0c10', 0.2, 0);
  }
  else for (const sgn of [-1, 1]) {
    const zi = sgn * (hw - (S.deck ? 0.48 : 0.34)), zo = sgn * (hw + 0.02);
    const gr = g.createLinearGradient(...RE(zi, tlY), ...RE(zo, tlY)); gr.addColorStop(0, '#6d0c12'); gr.addColorStop(0.5, '#c8111d'); gr.addColorStop(1, '#8a0e16');
    both(poly(RE, [[zi, tlY - 0.06], [zo, tlY - 0.07], [zo, tlY + 0.09], [zi, tlY + 0.07]]), gr, 0.1, 0);
    if (era === 0) both(rect(RE, zi, tlY - 0.06, zi + sgn * 0.1, tlY + 0.0), '#e7922c', 0.1, 0);
    both(rect(RE, zi + sgn * 0.04, tlY - 0.02, zi + sgn * 0.11, tlY + 0.03), '#eceff2', 0.1, 0.2); // reverse light
    both(rect(RE, sgn * (hw - 0.3), yb + 0.14, sgn * (hw - 0.12), yb + 0.17), '#7a0c10', 0.2, 0); // reflectors
  }
  if (RL && RL.bar != null) { // light bar right across the tailgate, joining the lamps
    const zb = hw - RL.w + 0.01, v = RL.bar;
    both(rect(RE, -zb, tlY + v - 0.014, zb, tlY + v + 0.014), RL.tone === 'smoke' ? '#2a0508' : '#6a0a10', 0.05, 0, 1);
    ledGlow(RE, [[-zb, tlY + v], [zb, tlY + v]], '#ff3542', 'rgba(255,40,55,0.45)', 2.4);
  }
  else if (S.deck && era === 2 && !RL) both(rect(RE, -hw + 0.46, tlY + 0.02, hw - 0.46, tlY + 0.035), '#8a0e16', 0.1, 0);
  const plY = S.deck ? yb + 0.32 : S.beltAt(xr) - 0.3;
  plate(RE, 0, plY);
  line(RE, [[-hw + 0.05, S.deck ? S.deck - 0.2 : tlY - 0.12], [hw - 0.05, S.deck ? S.deck - 0.2 : tlY - 0.12]], gap, 1.6); // tailgate / boot lid
  if (D && D.letters) word(RE, plY + 0.135, 0.05, '#3a3e44'); else if (BADGE[model.make]) badge(RE, S.deck && S.t !== 'pickup' ? tlY - 0.02 : plY + 0.13, 1.2); // on a boot lid: up between the lamps
  else if (model.make === 'volkner') plainBadge(H, RE, S.deck && S.t !== 'pickup' ? tlY - 0.02 : plY + 0.13, 'volkner');
  g.fillStyle = chrome; g.font = `bold ${0.045 * mpx}px Arial`; g.textAlign = 'center'; { const [x, y] = RE(hw - 0.45, plY + 0.1); g.fillText(model.name, x, y); }
  if (/hibrid/.test(car.fuel) && model.fuel !== 'hibrid') { g.font = `${0.036 * mpx}px Arial`; const [x, y] = RE(-(hw - 0.45), plY + 0.1); g.fillText(car.fuel === 'hibrid' ? 'hybrid' : 'plug-in hybrid', x, y); } // the hybrid version's script, on the other side from the model name

  // ---- top: hood gaps ----
  // hood shut line: straight along both fender tops, then across the nose just above the lamps
  { const hp = [[S.xw0 + 0.02, -hw * 0.87], [xf - 0.22, -hw * 0.88], [xf - 0.08, -hw * 0.8], [xf - 0.05, -hw * 0.4], [xf - 0.045, 0]]; line(TP, hp.concat(hp.slice(0, -1).reverse().map(([a, b]) => [a, -b])), gap, 1.6); }
  if (S.deck) line(TP, [[xr + 0.12, -hw * 0.8], [xr + 0.12, hw * 0.8]], gap, 1.6);
  if (model.make === 'bavarra' || model.make === 'mercedor' || model.make === 'audex') if (rnd() < 0.5) both(rect(TP, S.xw1 - 0.75, -0.38, S.xw1 - 0.1, 0.38), '#0e1013', 0.05, 0.2);


  // ---- glass: side windows, windscreen, rear window (crisp edges, low roughness) ----
  const glassCol = (x0, y0, x1, y1) => { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, '#2b3442'); gr.addColorStop(0.5, '#0e1218'); gr.addColorStop(1, '#151b24'); return gr; };
  const tanR = Math.tan(S.rake), seal = era === 0 || k < 0.5 || !(model.make === 'bavarra' || model.make === 'mercedor' || model.make === 'audex' || model.make === 'skodia') ? '#121316' : chrome;
  const dimSpec = (fn, a) => { sg.globalCompositeOperation = 'destination-out'; sg.fillStyle = `rgba(0,0,0,${a})`; fn(sg, 0.25); sg.globalCompositeOperation = 'source-over'; }; // weaker reflections on glass
  const gB = era ? 0.018 : 0.03, gT = era ? 0.028 : 0.04; // side glass: margin above the waist and below the roof edge
  const sideWin = (xa, xb, slantB = 0) => { // window between xa (rear) and xb (front limit), following the roof and the A-pillar
    const pts = [];
    for (let x = xa; x <= xb + 1e-6; x += 0.02) { const sec = section(S, x), yb2 = S.beltAt(x) + gB; let yt = Math.min(sec.ey - gT, S.beltAt(x) + (S.xw0 - 0.07 - x) * tanR); if (x < xa + slantB) yt = Math.min(yt, yb2 + (sec.ey - gT - yb2) * (x - xa) / slantB); pts.push([x, Math.max(yb2, yt)]); }
    for (let x = xb; x >= xa - 1e-6; x -= 0.02) pts.push([x, S.beltAt(x) + gB]);
    const [gx0, gy0] = SX(xa, S.belt), [gx1, gy1] = SX(xb, S.H); both(poly(SX, pts), glassCol(gx0, gy1, gx1, gy0), 0.14, 0, 0.1);
    dimSpec(poly(SX, pts), 0.93);
  };
  const xFront = S.xw0 - 0.07;
  if (S.t === 'wagon' || (S.suv && S.t !== 'pickup')) { sideWin(S.xar + 0.04, xFront); sideWin(S.xCs, S.xar - 0.04, model.body === 'wagon' || S.gs.body === 'wagon' ? (era ? 0.3 : 0.16) : era ? 0.14 : 0.05); both(rect(SX, S.xar - 0.045, S.belt, S.xar + 0.045, S.H), '#121316', 0.4, 0); }
  else sideWin(S.xCs, xFront, S.t === 'hatch' ? (S.gs.cps || 0.22) : S.t === 'pickup' ? 0.05 : S.deck ? 0.3 : 0.1);
  if (S.doors > 3) both(rect(SX, S.xB - 0.045, S.belt, S.xB + 0.045, S.H), era === 0 ? darkPaint : '#121316', 0.4, 0);
  else if (S.xB > S.xCs + 0.2) { // 3 doors: a slim pillar between the long door's window and the fixed rear side window
    const yb3 = S.beltAt(S.xB) + 0.03; both(poly(SX, [[S.xB - 0.03, yb3], [S.xB + 0.03, yb3], [S.xB + 0.03 - (S.gs.cps || 0.22) * 0.25, S.H], [S.xB - 0.03 - (S.gs.cps || 0.22) * 0.25, S.H]]), era === 0 ? darkPaint : '#121316', 0.4, 0);
  }
  line(SX, [[S.xCs, S.beltAt(S.xCs) + gB], [xFront, S.beltAt(xFront) + gB]], seal, 3);
  // windscreen and rear glass seen from above
  const top = [], bot = [];
  for (let x = S.xw1 - 0.02; x <= S.xw0 - 0.01; x += 0.02) { const w2 = section(S, x).wr - 0.065; top.push([x, w2]); bot.push([x, -w2]); }
  const wsGlass = () => { both(poly(TP, top.concat(bot.reverse())), '#10141a', 0.4, 0, 0); dimSpec(poly(TP, top.concat(bot.reverse())), 0.95); }; // plain dark glass like the rear window
  wsGlass();
  const rx0 = S.t === 'pickup' ? S.xc + 0.01 : S.deck ? S.xr + (S.fast ? (S.gs.tail || 0.3) + 0.01 : S.xdk - S.xr + 0.04) : S.xr + 0.04, rx1 = S.xr1 + 0.03;
  const rt = [], rb = [];
  for (let x = rx0; x <= rx1; x += 0.02) { const w2 = section(S, x).wr - (!S.deck ? 0.02 : 0.07); rt.push([x, w2]); rb.push([x, -w2]); }
  const rgGlass = () => { if (rt.length > 1) { both(poly(TP, rt.concat(rb.reverse())), '#10141a', 0.06, 0, 0.15); dimSpec(poly(TP, rt.concat(rb.reverse())), 0.75); } };
  rgGlass();
  if (S.t === 'pickup') { // the back window of the cab, seen from behind over the bed
    const wr0 = section(S, S.xc + 0.05).wr, rq = poly(RE, [[-wr0 * 0.78, S.deck + 0.14], [wr0 * 0.78, S.deck + 0.14], [wr0 * 0.72, S.H - 0.09], [-wr0 * 0.72, S.H - 0.09]]);
    both(rq, '#10141a', 0.06, 0, 0.15); dimSpec(rq, 0.75);
  }
  if (!S.deck) { const hx = !S.deck, wr0 = section(S, S.xr + 0.1).wr - (hx ? 0 : 0.08), y0 = S.beltAt(S.xr) + (S.t === 'hatch' && era ? 0.015 : era ? 0.03 : 0.06), f0 = hx ? 1.05 : 0.96, f1 = hx ? 1.05 : 0.88; const rq = poly(RE, [[-wr0 * f0, y0], [wr0 * f0, y0], [wr0 * f1, S.H - 0.08], [-wr0 * f1, S.H - 0.08]]); both(rq, '#10141a', 0.06, 0, 0.15); dimSpec(rq, 0.75); }

  // ---- wear ----
  const allRust = car.faults.some(f => f.id === 'rozsda' && !f.fixed);
  if (car.faults.some(f => f.id === 'baleset' && f.known && !f.fixed) || (k < 0.55 && rnd() < 0.4)) {
    g.fillStyle = new THREE.Color(base).offsetHSL(0, -0.04, rnd() < 0.5 ? 0.05 : -0.05).getStyle();
    const [x0, y0] = SX(dB, bt), [x1, y1] = SX(dx0, yb + 0.06); g.fillRect(x0, y0, x1 - x0, y1 - y0);
  }
  if (k < 0.72) { // faded clear coat on top surfaces
    g.fillStyle = `rgba(240,240,236,${(0.72 - k) * 0.5})`; g.fillRect(0, 0, CW * 0.75, CH * 0.5);
    rg.fillStyle = `rgba(0,230,0,${(0.72 - k) * 0.9})`; rg.fillRect(0, 0, CW * 0.375, CH * 0.25);
    wsGlass(); rgGlass(); // the paint fades, the glass does not
  }
  g.lineWidth = 1 * sc;
  for (let i = 0; i < (1 - k) * 30; i++) { g.strokeStyle = `rgba(255,255,255,${0.2 + rnd() * 0.25})`; const [x, y] = SX(xr + rnd() * S.L, yb + 0.15 + rnd() * 0.65); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (10 + rnd() * 40) * sc, y + (rnd() - 0.5) * 6 * sc); g.stroke(); }
  // rust (car.rust, 0–100): small spots only where cars really rust — along the wheel-arch lips, on the sills under the
  // doors, at the bottom of the door seams and at the lower corners of the bumpers; more and slightly larger as it spreads
  const rustLvl = car.faults.some(f => f.id === 'rozsda' && f.fixed && !f.cut) ? 3 : car.rust ?? (allRust ? 35 : 0);
  const nRust = rustLvl >= 5 ? Math.round(4 + rustLvl * 0.55) : Math.round(rustLvl * 0.6), grow = 1.2 + rustLvl / 110; // even light rust shows a few spots, so it can be seen on a small screen
  const sillA = Math.min(S.xar, S.xaf) + R + 0.05, sillB = Math.max(S.xar, S.xaf) - R - 0.05;
  const seams = S.doors > 3 ? [S.xw0 - 0.02, S.xB, S.xar + R + 0.04] : [S.xw0 - 0.02, S.xB];
  const spot = (map, x, y, rx, ry, rot) => {
    const [cx, cy] = map(x, y);
    g.save(); g.translate(cx, cy); g.rotate(rot); g.scale(1, ry / rx);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx); gr.addColorStop(0, 'rgba(84,40,16,.95)'); gr.addColorStop(0.55, 'rgba(140,72,30,.72)'); gr.addColorStop(1, 'rgba(150,92,50,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx, 0, 7); g.fill(); g.restore();
    for (let q = 0; q < 2; q++) { g.fillStyle = 'rgba(110,58,26,.55)'; g.beginPath(); g.arc(cx + (rnd() - 0.5) * rx * 2.4, cy + (rnd() - 0.5) * ry * 2.4, (0.5 + rnd() * 0.8) * sc, 0, 7); g.fill(); } // paint bubbling around it
    rg.fillStyle = RM(0.92, 0); rg.beginPath(); rg.ellipse(cx / 2, cy / 2, rx / 2 * 0.7, ry / 2 * 0.7, rot, 0, 7); rg.fill();
  };
  for (let i = 0; i < nRust; i++) {
    const r0 = rnd(), rx = (3.6 + rnd() * 5) * sc * grow;
    if (r0 < 0.42) { // the arch lip, mostly its lower front and rear ends
      const xa = rnd() < 0.5 ? S.xaf : S.xar, a = rnd() < 0.6 ? (rnd() < 0.5 ? 0.15 + rnd() * 0.5 : Math.PI - 0.15 - rnd() * 0.5) : 0.6 + rnd() * 1.9;
      spot(SX, xa + Math.cos(a) * (R + 0.025), S.r + Math.sin(a) * (R + 0.025), rx, rx * 0.45, -a + Math.PI / 2);
    } else if (r0 < 0.72) { // the sill under the doors
      if (sillB > sillA) spot(SX, sillA + rnd() * (sillB - sillA), yb + 0.015 + rnd() * 0.04, rx * 1.2, rx * 0.4, 0);
    } else if (r0 < 0.86) { // the bottom of a door seam
      spot(SX, seams[Math.floor(rnd() * seams.length)] + (rnd() - 0.5) * 0.05, yb + 0.05 + rnd() * 0.07, rx * 0.6, rx * 0.9, 0);
    } else { // the lower corners of a bumper
      const rear = rnd() < 0.55, sd = rnd() < 0.5 ? -1 : 1;
      spot(rear ? RE : FR, sd * hw * (0.72 + rnd() * 0.22), (rear ? ybR : yb) + 0.02 + rnd() * 0.06, rx * 0.9, rx * 0.5, (rnd() - 0.5) * 0.4);
    }
  }
  if (!car.detailed) { // road dirt on the lower parts of every view
    const dirt = Math.max(0, 0.8 - k) * 0.65 + 0.07;
    for (const [v0, v1, u0, u1] of [[0, 0.5, 0, 1], [0.5, 1, 0.75, 1]]) {
      const [, ya] = px(0, v0), [, yb2] = px(0, v0 + 0.12);
      const gr = g.createLinearGradient(0, ya, 0, yb2); gr.addColorStop(0, `rgba(92,78,58,${dirt})`); gr.addColorStop(1, 'rgba(92,78,58,0)');
      g.fillStyle = gr; g.fillRect(u0 * CW, yb2, (u1 - u0) * CW, ya - yb2);
    }
  }
  // accident damage: smashed lamps (a dark hole with shards and cracks, no light), scraped paint and bare metal
  const CR = crashOf(car);
  if (CR) {
    const shatter = (map, z, y, w, h) => {
      both(ell(map, z, y, w * 0.5, h * 0.55), '#0a0b0d', 0.7, 0.1, 0);
      for (let i = 0; i < 9; i++) { const a = rnd() * 6.28, q = 0.35 + rnd() * 0.65; line(map, [[z + (rnd() - 0.5) * w * 0.2, y + (rnd() - 0.5) * h * 0.2], [z + Math.cos(a) * w * 0.5 * q, y + Math.sin(a) * h * 0.55 * q]], rnd() < 0.5 ? '#d7dde4' : '#7d858e', 0.9 + rnd()); }
      const [x0, y0] = map(z - w * 0.6, y + h * 0.75), [x1, y1] = map(z + w * 0.6, y - h * 0.75); eg.fillStyle = '#000'; eg.fillRect(Math.min(x0, x1) / 2, Math.min(y0, y1) / 2, Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2);
    };
    const scrape = (map, z0, z1, y0, y1, n, metal) => { for (let i = 0; i < n; i++) { const z = z0 + rnd() * (z1 - z0), y = y0 + rnd() * (y1 - y0), l = 0.05 + rnd() * 0.22; line(map, [[z, y], [z + l * (rnd() < 0.5 ? -1 : 1), y + (rnd() - 0.5) * 0.05]], metal && rnd() < 0.45 ? '#9aa0a7' : 'rgba(240,240,240,0.5)', 0.8 + rnd() * 1.8); } };
    const fw = FL ? FL.w : 0.42, rw = RL ? RL.w : 0.42;
    for (const [key, map, y, w, yLo] of [['front', FR, hl, fw, yb + 0.04], ['rear', RE, tlY, rw, ybR + 0.04]]) {
      const c = CR[key]; if (!c) continue;
      if (c.sev >= 2) for (const sd of c.sev === 3 ? [-1, 1] : [c.side]) shatter(map, sd * (hw - w / 2), y, w, 0.13);
      const zc = c.side * hw * (c.sev === 3 ? 0.2 : 0.45);
      scrape(map, zc - hw * 0.6, zc + hw * 0.6, yLo, y - 0.02, 5 + c.sev * 7, c.sev > 1);
    }
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const rmap = new THREE.CanvasTexture(rc), smap = new THREE.CanvasTexture(sp);
  const emap = new THREE.CanvasTexture(ec); emap.colorSpace = THREE.SRGBColorSpace;
  for (const t of [rmap, smap, emap]) t.anisotropy = 8; // sharp at grazing angles too
  return { map, rmap, smap, emap };
}

// ---------- shared parts ----------
const shared = {}, geoCache = new Map();
function mats() {
  if (shared.glass) return shared;
  shared.screen = new THREE.MeshPhysicalMaterial({ color: '#0c1016', roughness: 0.22, metalness: 0, specularIntensity: 0.55, envMapIntensity: 0.9 }); // the windscreen
  shared.glass = new THREE.MeshPhysicalMaterial({ color: '#0b0e12', roughness: 0.04, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.6 });
  shared.trim = new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.55, metalness: 0.1 });
  shared.liner = new THREE.MeshStandardMaterial({ color: '#08090a', roughness: 0.95 });
  shared.tire = new THREE.MeshStandardMaterial({ color: '#1a1b1d', roughness: 0.88 });
  shared.tireWorn = new THREE.MeshStandardMaterial({ color: '#2c2d30', roughness: 0.95 });
  shared.alloy = new THREE.MeshStandardMaterial({ color: '#c6ccd3', roughness: 0.22, metalness: 0.95 });
  shared.alloyDark = new THREE.MeshStandardMaterial({ color: '#3b3f45', roughness: 0.3, metalness: 0.9 });
  shared.alloyDull = new THREE.MeshStandardMaterial({ color: '#8f949a', roughness: 0.55, metalness: 0.8 });
  shared.steel = new THREE.MeshStandardMaterial({ color: '#25272b', roughness: 0.55, metalness: 0.4 });
  shared.cap = new THREE.MeshStandardMaterial({ color: '#b9bec5', roughness: 0.35, metalness: 0.6 });
  shared.disc = new THREE.MeshStandardMaterial({ color: '#6e6a66', roughness: 0.45, metalness: 0.9 });
  shared.discRust = new THREE.MeshStandardMaterial({ color: '#6b4a34', roughness: 0.9, metalness: 0.3 });
  shared.caliper = new THREE.MeshStandardMaterial({ color: '#2a2c30', roughness: 0.5, metalness: 0.4 });
  shared.caliperRed = new THREE.MeshStandardMaterial({ color: '#a3161c', roughness: 0.35, metalness: 0.2 });
  shared.barrel = new THREE.MeshStandardMaterial({ color: '#4a4d52', roughness: 0.5, metalness: 0.7, side: THREE.BackSide });
  shared.wellIn = new THREE.MeshStandardMaterial({ color: '#08090a', roughness: 0.95, side: THREE.BackSide });
  shared.chrome = new THREE.MeshStandardMaterial({ color: '#e6e9ed', roughness: 0.08, metalness: 1 });
  shared.shadow = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.42, depthWrite: false, alphaMap: shadowTex() });
  for (const m of Object.values(shared)) m.userData.shared = true;
  return shared;
}
function shadowTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 32, 6, 64, 32, 64); gr.addColorStop(0, '#fff'); gr.addColorStop(0.55, '#999'); gr.addColorStop(1, '#000');
  g.save(); g.scale(1, 0.5); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); g.restore();
  return new THREE.CanvasTexture(c);
}
function cached(key, make) { if (!geoCache.has(key)) { const g = make(); g.userData.shared = true; geoCache.set(key, g); } return geoCache.get(key); }

// A rim face with spoke openings, extruded; axis along +z (outward).
function rimGeo(style, rr) {
  return cached(`rim|${style}|${rr.toFixed(3)}`, () => {
    const s = new THREE.Shape(); s.absarc(0, 0, rr, 0, Math.PI * 2, false);
    const hole = (a0, a1, r0, r1) => { const h = new THREE.Path(); h.absarc(0, 0, r1, a0, a1, false); h.absarc(0, 0, r0, a1, a0, true); h.closePath(); s.holes.push(h); };
    if (style === 5) for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; hole(a + 0.2, a + Math.PI * 2 / 5 - 0.2, rr * 0.3, rr * 0.86); }
    else if (style === 10) for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5; hole(a + 0.09, a + Math.PI / 5 - 0.09, rr * 0.34, rr * 0.87); }
    else if (style === 'multi') for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; hole(a + 0.08, a + 0.55, rr * 0.3, rr * 0.88); hole(a + 0.7, a + Math.PI * 2 / 5 - 0.08, rr * 0.3, rr * 0.88); }
    else if (style === 'aero') for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; hole(a + 0.45, a + Math.PI * 2 / 5 - 0.2, rr * 0.62, rr * 0.86); }
    else if (style === 'steel') for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.2; const h = new THREE.Path(); h.absellipse(Math.cos(a) * rr * 0.62, Math.sin(a) * rr * 0.62, rr * 0.08, rr * 0.08, 0, Math.PI * 2, true); s.holes.push(h); }
    else if (style === 'cap') for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; hole(a + 0.06, a + Math.PI / 6 - 0.06, rr * 0.55, rr * 0.82); }
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.025, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.008, bevelSegments: 2, curveSegments: 40 });
    // dish the spokes: centre further out than the lip
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getY(i)) / rr; p.setZ(i, p.getZ(i) + (1 - r) * (style === 'steel' ? 0.01 : 0.04)); }
    g.computeVertexNormals(); return g;
  });
}
function tireGeo(r, w, rr) {
  return cached(`tire|${r.toFixed(3)}|${w.toFixed(3)}|${rr.toFixed(3)}`, () => {
    const h = w / 2, pts = [[rr - 0.005, -h + 0.03], [rr + 0.012, -h], [r - 0.05, -h - 0.008], [r - 0.018, -h + 0.012], [r - 0.003, -h + 0.04], [r, -h + 0.07], [r, h - 0.07], [r - 0.003, h - 0.04], [r - 0.018, h - 0.012], [r - 0.05, h + 0.008], [rr + 0.012, h], [rr - 0.005, h - 0.03]];
    const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 56); g.rotateX(Math.PI / 2); return g;
  });
}

function wheel(S, car, rnd, k) {
  const m = mats(), st = STYLE[S.model.make] || STYLE.volkner, g = new THREE.Group();
  const r = S.r, w = S.tw, rr = r * (S.era === 2 ? 0.66 : S.era === 1 ? 0.6 : 0.55);
  let style = st.wheel;
  const cheap = S.era === 0 || (S.small && rnd() < 0.45) || style === 'steel';
  if (cheap && !(S.model.make === 'bavarra' || S.model.make === 'mercedor' || S.model.make === 'audex')) style = rnd() < 0.6 ? 'cap' : 'steel';
  const worn = car.comps.gumi < 45;
  g.add(new THREE.Mesh(tireGeo(r, w, rr), worn ? m.tireWorn : m.tire));
  // barrel and brake
  const barrel = new THREE.Mesh(cached(`barrel|${rr.toFixed(3)}|${w.toFixed(3)}`, () => new THREE.CylinderGeometry(rr, rr, w - 0.03, 32, 1, true).rotateX(Math.PI / 2)), m.barrel); g.add(barrel);
  const disc = new THREE.Mesh(cached(`disc|${rr.toFixed(3)}`, () => new THREE.CylinderGeometry(rr * 0.82, rr * 0.82, 0.025, 32).rotateX(Math.PI / 2)), car.comps.fek < 45 ? m.discRust : m.disc); disc.position.z = w * 0.05; g.add(disc);
  const cal = new THREE.Mesh(cached('caliper', () => new THREE.BoxGeometry(0.09, 0.16, 0.06)), S.model.make === 'bavarra' || S.model.make === 'audex' && rnd() < 0.5 ? m.caliperRed : m.caliper); cal.position.set(-rr * 0.62, rr * 0.25, w * 0.1); g.add(cal);
  // face
  const faceMat = style === 'steel' ? m.steel : style === 'cap' ? m.cap : style === 'multi' && rnd() < 0.3 ? m.alloyDark : k < 0.5 ? m.alloyDull : m.alloy;
  const face = new THREE.Mesh(rimGeo(style, rr * (style === 'cap' ? 1.02 : 1)), faceMat); face.position.z = w / 2 - 0.06; g.add(face);
  if (style !== 'cap' && style !== 'aero') { const hub = new THREE.Mesh(cached('hub', () => new THREE.CylinderGeometry(0.035, 0.035, 0.03, 20).rotateX(Math.PI / 2)), m.chrome); hub.position.z = w / 2 - 0.0; g.add(hub); }
  const out = new THREE.Group(); out.add(g); out.userData.wheel = true;
  return out;
}

// ---------- the car ----------
export function buildCar(car, opts = {}) {
  const m = mats(), year = opts.nowYear || new Date().getFullYear();
  const S = carShape(car, year), rnd = rng(car.id + car.model), cr = crashOf(car);
  // crash damage is modelled on its own: its hit on the body's condition does not add random dents and scratches
  const k = Math.min(1, (car.comps.karossz + car.faults.reduce((a, f) => a + (!f.fixed && FAULT[f.id] && FAULT[f.id].zone ? FAULT[f.id].hit : 0), 0)) / 100);
  const dents = k < 0.78 ? Array.from({ length: Math.round((0.78 - k) * 11) }, () => ({ x: S.xr + 0.4 + rnd() * (S.L - 0.8), y: S.r + 0.1 + rnd() * 0.45, side: rnd() < 0.5 ? -1 : 1, a: 0.012 + rnd() * 0.03 })) : [];
  const g = new THREE.Group();
  const { map, rmap, smap, emap } = drawAtlas(S, car, opts.hi ? 4096 : opts.far ? 512 : 1024, rnd);
  const metallic = ['ezüst', 'szürke', 'kék', 'bordó', 'sötétzöld', 'fekete'].includes(car.color);
  const paint = new THREE.MeshPhysicalMaterial({ map, emissive: '#ffffff', emissiveMap: emap, emissiveIntensity: 0.9, roughnessMap: rmap, metalnessMap: rmap, roughness: 1, metalness: 1, clearcoatMap: rmap, specularIntensityMap: smap, clearcoat: clamp(k * 1.15 - 0.15, 0, 1), clearcoatRoughness: 0.04 + (1 - k) * 0.35, envMapIntensity: 1.1 });
  if (metallic) paint.sheen = 0;
  const parts = splitBody(S, bodyGeometry(S, rnd, dents, cr), { pano: S.model.make === 'teslo' });
  [paint, m.screen, m.trim, m.liner].forEach((mt, i) => { if (parts[i].attributes.position.count) g.add(new THREE.Mesh(parts[i], mt)); });
  // wheel wells
  const plain = new THREE.MeshStandardMaterial({ color: hexOf(car.color), roughness: 0.35, metalness: metallic ? 0.5 : 0.1 });
  for (const xa of [S.xaf, S.xar]) {
    const well = new THREE.Mesh(cached(`well|${S.r.toFixed(3)}|${S.hw.toFixed(3)}`, () => new THREE.CylinderGeometry(S.r + 0.06, S.r + 0.06, S.hw * 2 - 0.1, 24, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2)), m.wellIn);
    well.position.set(xa, S.r, 0); g.add(well); // the upper half only, seen from inside: nothing hangs below the wheels
  }
  // mirrors, wipers, aerial, rails, exhaust
  const mirrorBody = cached('mirror', () => new THREE.SphereGeometry(1, 16, 10));
  const mirrorMat = S.era === 0 || (S.model.make === 'dacio' && rnd() < 0.5) ? m.trim : plain;
  for (const s of [-1, 1]) {
    const y = S.beltAt(S.xw0) + 0.08, z = s * (S.hw + 0.06);
    const mm = new THREE.Mesh(mirrorBody, mirrorMat); mm.scale.set(S.era ? 0.1 : 0.075, S.era ? 0.07 : 0.06, S.era ? 0.12 : 0.1); mm.position.set(S.xw0 - 0.3, y, z); g.add(mm);
    const glassM = new THREE.Mesh(cached('mglass', () => new THREE.CircleGeometry(1, 16)), m.chrome); glassM.scale.set(0.09, 0.05, 1); glassM.rotation.y = Math.PI / 2; glassM.position.set(S.xw0 - 0.372, y, z); g.add(glassM);
    const arm = new THREE.Mesh(cached('marm', () => new THREE.BoxGeometry(0.08, 0.04, 0.1)), m.trim); arm.position.set(S.xw0 - 0.27, y - 0.03, s * (S.hw - 0.01)); g.add(arm);
  }
  const wip = cached('wiper', () => new THREE.BoxGeometry(0.02, 0.012, 0.55));
  for (const z of [-0.3, 0.32]) { const w = new THREE.Mesh(wip, m.trim); w.position.set(S.xw0 - 0.05, S.top(S.xw0 - 0.05) + 0.01, z); w.rotation.set(0, -0.12, -S.rake); g.add(w); }
  if (S.t !== 'sedan' && S.t !== 'pickup' && !S.fast) { const w = new THREE.Mesh(cached('rwiper', () => new THREE.BoxGeometry(0.02, 0.012, 0.36)), m.trim); const wx = S.xr + 0.14, sl = Math.atan2(S.top(wx + 0.06) - S.top(wx - 0.06), 0.12); w.position.set(wx, S.top(wx) + 0.012, 0.05); w.rotation.set(0.7, 0, sl); g.add(w); } // the rear wiper lies on the tailgate glass
  if (S.era === 2) { const fin = new THREE.Mesh(mirrorBody, S.model.make === 'teslo' ? m.glass : plain); fin.scale.set(0.1, 0.045, 0.03); fin.position.set(S.xr1 + 0.3, S.top(S.xr1 + 0.3) + 0.012, 0); g.add(fin); }
  else { const ant = new THREE.Mesh(cached('ant', () => new THREE.CylinderGeometry(0.003, 0.004, 0.42, 5)), m.trim); ant.position.set(S.xr1 + 0.15, S.H + 0.17, 0); ant.rotation.z = 0.45; g.add(ant); }
  const railP = S.t === 'pickup' ? 0 : S.suv ? (S.era ? 0.85 : 0.6) : S.model.body === 'mpv' ? 0.35 : S.t === 'wagon' ? [0.6, 0.55, 0.4][S.era] : 0; // not every car has roof rails
  if (rng('rails' + car.id)() < railP) for (const s of [-1, 1]) {
    const len = (S.xw1 - S.xr1) * 0.72, rail = new THREE.Mesh(cached(`rail|${len.toFixed(2)}`, () => new THREE.BoxGeometry(len, 0.035, 0.035)), S.model.make === 'bavarra' || S.model.make === 'audex' ? m.chrome : m.trim);
    const xm = (S.xw1 + S.xr1) / 2 - 0.02, sec = section(S, xm), x0 = xm - len / 2, x1 = xm + len / 2; const ry = x => { const e = section(S, x).ey; return e + 0.29 * (S.top(x) - e) + 0.012; }; rail.position.set(xm, (ry(x0) + ry(x1)) / 2, s * sec.wr * 0.84); rail.rotation.z = Math.atan2(ry(x1) - ry(x0), len); g.add(rail); // follows the roof line, sitting on its curved edge
  }
  if (!S.model.ev) { const ex = new THREE.Mesh(cached('exh', () => new THREE.CylinderGeometry(0.035, 0.035, 0.12, 14, 1, true).rotateZ(Math.PI / 2)), m.chrome); ex.material = S.era === 0 ? m.trim : m.chrome; ex.position.set(S.xr + 0.06, S.bottom(S.xr + 0.1) + 0.06, -S.hw * 0.55); g.add(ex); }
  // wheels
  const flatOne = car.comps.gumi < 20;
  for (const xa of [S.xaf, S.xar]) for (const s of [-1, 1]) {
    const w = wheel(S, car, rng(car.id + 'w'), k), flat = flatOne && xa === S.xar && s === 1;
    w.position.set(xa, S.r * (flat ? 0.9 : 1), s * (S.hw - S.tw / 2 - 0.02)); if (s < 0) w.rotation.y = Math.PI;
    if (flat) w.scale.y = 0.93;
    // a wheel knocked out of line in the crash: leaning and turned
    if (cr && xa === S.xaf && ((cr.wheel && cr.wheel === s) || (cr.front && cr.front.sev === 3 && cr.front.side === s) || (s > 0 ? cr.left : cr.right)?.sev === 3)) { w.rotation.x = s * 0.16; w.rotation.y += 0.22; w.position.z -= s * 0.05; }
    g.add(w);
  }
  // soft contact shadow
  const sh = new THREE.Mesh(cached('shadowPlane', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), m.shadow); sh.scale.set(S.L + 0.5, 1, S.W + 0.5); sh.position.y = 0.012; sh.renderOrder = -1; sh.userData.noShadow = true; g.add(sh);
  g.traverse(o => { if (o.isMesh && o !== sh) { o.castShadow = true; o.receiveShadow = true; } });
  sh.castShadow = false; sh.receiveShadow = false;
  g.userData.dims = { L: S.L, W: S.W, H: S.H };
  g.userData.own = [paint, plain, map, rmap, smap];
  return g;
}

// ---------- photo studio ----------
let studio = null, studioReady = false;
function initStudio() {
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: false });
  r.setSize(640, 400); r.setPixelRatio(2); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; // rendered at twice the size: crisp on phones and high-dpi screens
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
  const sc = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(r); sc.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  studioHDR(r).then(env => { sc.environment = env; studioReady = true; }).catch(() => { studioReady = true; });
  setTimeout(() => { studioReady = true; }, 4000);
  const bg = document.createElement('canvas'); bg.width = 2; bg.height = 256; const gx = bg.getContext('2d'); const gr = gx.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#e4e7ec'); gr.addColorStop(0.62, '#c3c8d1'); gr.addColorStop(1, '#8d93a0'); gx.fillStyle = gr; gx.fillRect(0, 0, 2, 256);
  sc.background = new THREE.CanvasTexture(bg); sc.background.colorSpace = THREE.SRGBColorSpace;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 64), new THREE.MeshStandardMaterial({ color: '#c4c8d0', roughness: 0.55, metalness: 0 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);
  const key = new THREE.DirectionalLight('#ffffff', 2.0); key.position.set(2, 10, 3); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; // from almost overhead: the shadow sits under the car like in a photo studio Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 }); key.shadow.radius = 5; sc.add(key);
  const cam = new THREE.PerspectiveCamera(28, 640 / 400, 0.1, 60); cam.position.set(6.2, 1.9, 6.0); cam.lookAt(0, 0.6, 0);
  // a soft, wide studio shadow under the car (the car's own contact shadow stays on top of it)
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.7, depthWrite: false, alphaMap: shadowTex() }));
  blob.position.y = 0.006; blob.renderOrder = -2; sc.add(blob);
  studio = { r, sc, cam, blob };
}
const cache = new Map(), queue = [];
export const photoKey = c => `${c.id}|${Math.round((c.rust || 0) / 5)}|${c.comps.karossz}|${c.comps.gumi}|${c.detailed ? 1 : 0}|${c.faults.filter(f => f.known && !f.fixed).map(f => f.id).join()}`;
export function photo(car) {
  const key = photoKey(car);
  if (cache.has(key)) return cache.get(key);
  const i = queue.findIndex(q => q.key === key);
  if (i >= 0) queue.splice(i, 1);
  queue.unshift({ key, car });
  if (queue.length > 80) queue.length = 80;
  return null;
}
// Render a few queued photos per call; returns keys that became ready.
export function pumpPhotos(budgetMs = 10) {
  const done = [], t0 = performance.now();
  if (!studio) initStudio();
  if (!studioReady) return done;
  while (queue.length && (!done.length || performance.now() - t0 < budgetMs)) {
    const { key, car } = queue.shift();
    const m = buildCar(car, { hi: true }); m.rotation.y = 0.02; // about 45° front three-quarter view, like a classified-ad photo
    // step back for long or tall vehicles (vans, big SUVs) so the whole car fits the frame
    const sz = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()), f = Math.max(1, sz.y / 1.75, Math.max(sz.x, sz.z) / 5.0);
    studio.cam.position.set(6.2 * f, 1.9 * f, 6.0 * f); studio.cam.lookAt(0, 0.6 * Math.min(f, 1.5), 0);
    studio.blob.scale.set(m.userData.dims.L + 0.9, 1, m.userData.dims.W + 0.8);
    studio.sc.add(m);
    studio.r.render(studio.sc, studio.cam);
    cache.set(key, studio.r.domElement.toDataURL('image/jpeg', 0.92));
    studio.sc.remove(m); disposeCar(m);
    done.push(key);
  }
  return done;
}

export function disposeCar(m) {
  m.traverse(o => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); });
  for (const x of m.userData.own || []) x.dispose();
}
