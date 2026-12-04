// Brand design language: headlight, tail light and grille shapes per make and generation.
// A make that has an entry here is drawn with these shapes; the others still use the generic shapes in cars3d.js.
// Makes are added one by one as they are checked against photos of the real cars (see README).
//
// Lamp shapes are drawn on the car's front / rear face. u runs from the inner end of the lamp (0, toward the
// grille or the middle of the car) to the outer corner (1); v is the height in metres from the lamp's centre line.
//   o     outline                          w      lamp width in metres (along the face)
//   lens  'old' (yellowish 1990s glass), 'clear' (clear glass over chrome reflectors), 'dark' (modern dark housing)
//   refl  chrome reflector bowls [u, v, rx, ry]      proj  projector lenses [u, v, r]
//   drl   daytime running light strip(s), each a list of [u, v]      wrap  how far the lamp runs back onto the side (m)
// Tail lamps: o / w / wrap as above, plus
//   tone  'red' (plain red), 'smoke' (dark smoked red)     white  reverse-light boxes [u0, v0, u1, v1]
//   amber indicator boxes      rings  round lamp rings [u, v, r]      led  glowing LED strips      split  u of the tailgate cut

export const FRONT = {
  // Volkner (VW-like)
  vw3: { w: 0.4, lens: 'old', o: [[0, -0.065], [1, -0.065], [1, 0.065], [0, 0.065]], refl: [[0.28, 0, 0.07, 0.055], [0.7, 0, 0.09, 0.055]], wrap: 0.12 },
  vw4: { w: 0.42, lens: 'clear', o: [[0, -0.05], [0.06, -0.065], [0.94, -0.065], [1, -0.045], [1, 0.06], [0.94, 0.07], [0.06, 0.07], [0, 0.055]], refl: [[0.3, 0.002, 0.058, 0.052], [0.71, 0.002, 0.075, 0.062]], wrap: 0.18 },
  vw5: { w: 0.45, lens: 'clear', o: [[0, -0.03], [0.4, -0.058], [0.86, -0.068], [1, -0.045], [1, 0.075], [0.7, 0.072], [0.25, 0.052], [0, 0.035]], refl: [[0.33, 0.0, 0.055, 0.048], [0.69, 0.004, 0.068, 0.058]], wrap: 0.3 },
  vw6: { w: 0.47, lens: 'clear', tint: 1, o: [[0, -0.018], [0.14, -0.056], [1, -0.06], [1, 0.062], [0, 0.05]], refl: [[0.31, 0.002, 0.05, 0.046], [0.64, 0.002, 0.062, 0.052]], wrap: 0.32 },
  vw7: { w: 0.5, lens: 'dark', o: [[0, -0.02], [0.08, -0.042], [0.55, -0.05], [1, -0.035], [1, 0.062], [0, 0.044]], proj: [[0.3, 0.012, 0.032], [0.62, 0.012, 0.03]], drl: [[[0.97, -0.02], [0.55, -0.034], [0.1, -0.026], [0.05, 0.018]]], wrap: 0.42 },
  vw8: { w: 0.5, lens: 'dark', o: [[0, 0.002], [0.15, -0.024], [1, -0.03], [1, 0.042], [0, 0.03]], proj: [[0.42, 0.006, 0.017], [0.56, 0.006, 0.017], [0.7, 0.006, 0.017]], drl: [[[0.02, 0.018], [0.5, 0.024], [0.96, 0.022]]], wrap: 0.42 },
  vwid: { w: 0.46, lens: 'dark', o: [[0, -0.01], [0.2, -0.03], [1, -0.032], [1, 0.035], [0, 0.03]], proj: [[0.55, 0.004, 0.02], [0.75, 0.004, 0.02]], drl: [[[0.03, 0.017], [0.6, 0.022], [0.96, 0.02]]], wrap: 0.38 },
  vwsuv: { w: 0.48, lens: 'dark', o: [[0, -0.03], [0.1, -0.05], [1, -0.05], [1, 0.06], [0, 0.05]], proj: [[0.32, 0.008, 0.032], [0.64, 0.008, 0.032]], drl: [[[0.96, -0.032], [0.15, -0.034], [0.08, 0.03]]], wrap: 0.36 },
};

export const REAR = {
  vwr3: { w: 0.36, tone: 'red', o: [[0, -0.07], [1, -0.07], [1, 0.08], [0, 0.08]], amber: [[0.0, -0.07, 0.3, 0.005]], white: [[0.0, 0.005, 0.3, 0.08]], wrap: 0.06 },
  vwr4: { w: 0.38, tone: 'red', o: [[0, -0.06], [1, -0.07], [1, 0.08], [0, 0.07]], white: [[0.04, -0.035, 0.55, -0.0]], wrap: 0.14 },
  vwr5: { w: 0.4, tone: 'red', o: [[0, -0.05], [0.5, -0.075], [1, -0.08], [1, 0.08], [0.4, 0.075], [0, 0.06]], rings: [[0.35, 0.0, 0.05], [0.72, 0.0, 0.055]], white: [[0.3, -0.07, 0.45, -0.05]], wrap: 0.22 },
  vwr6: { w: 0.42, tone: 'smoke', o: [[0, -0.03], [1, -0.075], [1, 0.08], [0, 0.055]], led: [[[0.08, 0.035], [0.94, 0.055]], [[0.08, -0.012], [0.94, -0.03]]], white: [[0.12, -0.02, 0.3, 0.0]], wrap: 0.3 },
  vwr7: { w: 0.5, tone: 'smoke', split: 0.48, o: [[0, -0.005], [1, -0.075], [1, 0.085], [0, 0.055]], led: [[[0.06, 0.04], [0.96, 0.06], [0.96, -0.05]], [[0.1, 0.012], [0.48, 0.0]]], white: [[0.55, -0.045, 0.69, -0.012]], wrap: 0.34 },
  vwr8: { w: 0.52, tone: 'smoke', split: 0.45, o: [[0, 0.0], [1, -0.05], [1, 0.07], [0, 0.04]], led: [[[0.04, 0.028], [0.6, 0.045], [0.96, 0.05], [0.96, -0.03]], [[0.15, 0.004], [0.85, -0.01]]], white: [[0.5, -0.03, 0.62, -0.005]], wrap: 0.36 },
  vwrwagon: { w: 0.42, tone: 'smoke', split: 0.3, o: [[0, -0.01], [1, -0.07], [1, 0.08], [0, 0.05]], led: [[[0.05, 0.036], [0.96, 0.058], [0.96, -0.05]]], white: [[0.34, -0.04, 0.48, -0.01]], wrap: 0.4 },
};

// Per make: which shapes each design period uses. A generation's own tweaks (hl, tl, gr in gens.js) win.
// y0 is the year the generation starts.
const MAKE = {
  volkner: (era, y0, t) => era === 0 ? { hl: 'vw3', tl: 'vwr3', gr: 'vw3' }
    : y0 < 2003 ? { hl: 'vw4', tl: 'vwr4', gr: 'vw4' }
    : y0 < 2008 ? { hl: 'vw5', tl: 'vwr5', gr: 'vw5' }
    : y0 < 2012 ? { hl: 'vw6', tl: 'vwr6', gr: 'vw6' }
    : y0 < 2019 ? { hl: t === 'suv' ? 'vwsuv' : 'vw7', tl: t === 'wagon' || t === 'suv' ? 'vwrwagon' : 'vwr7', gr: 'vw7' }
    : { hl: 'vw8', tl: t === 'wagon' || t === 'suv' ? 'vwrwagon' : 'vwr8', gr: 'vw8' },
};

export function designOf(make, era, y0, t, G) {
  const f = MAKE[make];
  if (!f) return null;
  const d = { ...f(era, y0, t) };
  for (const k of ['hl', 'tl', 'gr']) if (G[k]) d[k] = G[k];
  return d;
}
