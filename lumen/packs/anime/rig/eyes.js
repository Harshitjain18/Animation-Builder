// Layered cel-shaded eye renderer (sclera, clipped iris stack, highlights, lashes).
import { clamp, f, path, ellipse, circle, line } from '../../../core/svg.js';

// Layered cel eye: almond sclera, gradient iris clipped to an ellipse (the clip group's
// first child is the iris ellipse so gaze offsets stay inspectable), limbal ring, pupil,
// lower inner glow, radial streaks, twin highlights, tapered lash with flicks, crease.
export function drawEye(uid, side, mood, blink, cols, look, lidMode = 'auto') {
  const lidK = lidMode === 'half' ? 0.72 : 1;
  const er = clamp(mood.eye * blink * lidK * (lidMode === 'wide' ? 1.04 : 1), 0, 1.3);
  const isc = (mood.irisScale || 1) * (lidMode === 'wide' ? 1.06 : 1);
  const lx = side === 'r' ? look.x : -look.x;
  const ix = lx * 5;
  const iy = look.y * 5;
  const clipId = `an-eye-${uid}-${side}`;
  const mirror = side === 'l' ? ' scale(-1 1)' : '';
  const cx = side === 'r' ? 42 : -42;
  const ln = cols.line;
  if (er < 0.18) {
    // closed / blink frame: relaxed lash arc with an outer flick and lid hint
    return `<g transform="translate(${cx} 14)${mirror}">` +
      path('M -27 -2 C -15 12 8 16 28 4', { fill: 'none', stroke: ln, 'stroke-width': 5.2, 'stroke-linecap': 'round' }) +
      path('M 23 8 C 30 8 35 5 38 1 C 33 3 28 4 22 4 Z', { fill: ln }) +
      path('M -19 16 C -7 22 9 22 19 17', { fill: 'none', stroke: ln, 'stroke-width': 2, opacity: 0.42, 'stroke-linecap': 'round' }) +
      path('M -12 -24 C -2 -29 12 -29 22 -23', { fill: 'none', stroke: ln, 'stroke-width': 2, opacity: 0.34, 'stroke-linecap': 'round' }) +
      '</g>';
  }
  const rx = 22.5 * isc, ry = 26.5 * isc;
  const lash = cols.lash || ln;
  const sclera = 'M -30 -2 C -22 -24 -4 -33 12 -30 C 23 -28 31 -20 33 -8 C 30 10 18 27 -1 32 C -16 33 -27 20 -30 -2 Z';
  let s = `<g transform="translate(${cx} 14)${mirror}"><g transform="scale(1 ${f(er, 3)})">`;
  // sclera + soft lid shadow inside it
  s += path(sclera, { fill: '#fffcf8' });
  s += path('M -30 -2 C -22 -24 -4 -33 12 -30 C 23 -28 31 -20 33 -8 C 21 -19 5 -24 -10 -22 C -20 -20 -27 -12 -30 -2 Z', { fill: cols.lidShade || '#cfc4dc', opacity: 0.55 });
  // clipped iris stack: FIRST child must be the gaze-offset ellipse
  s += `<g clip-path="url(#${clipId})">`;
  s += ellipse(ix, 2 + iy, rx, ry, { fill: `url(#an-iris-${uid}-${side})` });
  s += ellipse(ix, -13 + iy * 0.6, rx * 1.02, ry * 0.46, { fill: cols.eyeDeep, opacity: 0.5 });
  s += ellipse(ix, 2 + iy, rx, ry, { fill: 'none', stroke: cols.eyeRing, 'stroke-width': 2.6, opacity: 0.9 });
  // radial streaks low in the iris
  for (let k = -3; k <= 3; k++) {
    const a = (k / 4.2) * Math.PI * 0.5 + Math.PI * 0.25;
    s += line(ix + Math.cos(a) * rx * 0.42, 6 + iy + Math.sin(a) * ry * 0.42, ix + Math.cos(a) * rx * 0.82, 6 + iy + Math.sin(a) * ry * 0.82, {
      stroke: cols.eyeDeep, 'stroke-width': 1.5, opacity: 0.42, 'stroke-linecap': 'round',
    });
  }
  s += ellipse(ix, 14 + iy, rx * 0.62, ry * 0.34, { fill: cols.eyeGlow, opacity: 0.72 });
  s += ellipse(ix, 18 + iy, rx * 0.3, ry * 0.14, { fill: '#ffffff', opacity: 0.55 });
  s += ellipse(ix, 1 + iy, 8.4 * isc, 11.8 * isc, { fill: '#1a1226' });
  s += ellipse(ix, 4 + iy, 4.4 * isc, 6.2 * isc, { fill: '#0d0a16', opacity: 0.7 });
  s += circle(ix - 8.5 * isc, -10.5 + iy, 6.4 * isc, { fill: '#ffffff', opacity: 0.97 });
  s += circle(ix + 8.5 * isc, 9 + iy, 3.3 * isc, { fill: '#ffffff', opacity: 0.86 });
  s += circle(ix + 10.5 * isc, -7 + iy, 1.7 * isc, { fill: '#ffffff', opacity: 0.72 });
  s += '</g>';
  // upper lash mass: tapered arc, thicker toward the outer corner
  s += path('M -33 -4 C -27 -25 -10 -37 9 -36 C 23 -35 33 -26 39 -12 C 34 -17 28 -21 20 -23 C 6 -27 -10 -25 -22 -15 C -27 -11 -30 -8 -33 -4 Z', { fill: lash });
  s += path('M 29 -24 C 36 -27 41 -33 44 -40 C 38 -34 33 -30 26 -27 Z', { fill: lash });
  s += path('M 34 -14 C 39 -16 43 -20 45 -25 C 41 -20 37 -17 32 -15 Z', { fill: lash });
  // crease + lower lash + corner accent
  s += path('M -24 -31 C -11 -44 11 -46 28 -36', { fill: 'none', stroke: ln, 'stroke-width': 2, opacity: 0.3, 'stroke-linecap': 'round' });
  s += path('M -22 25 C -10 34 8 34 21 26', { fill: 'none', stroke: ln, 'stroke-width': 2.1, opacity: 0.46, 'stroke-linecap': 'round' });
  s += path('M 25 21 L 31 27 L 27 17 Z', { fill: ln, opacity: 0.55 });
  s += '</g>';
  if (lidMode === 'narrow') {
    s += path('M -22 24 C -10 30 10 30 22 24', { fill: 'none', stroke: ln, 'stroke-width': 3, opacity: 0.8, 'stroke-linecap': 'round' });
  }
  s += '</g>';
  return s;
}
