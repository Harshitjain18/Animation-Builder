// Seaside setting: headlands, sun glitter path, rolling wave rows, beach and breakwater.
import { clamp, mix, shade, f, path, ellipse, rect, line, hash } from '../../../core/svg.js';
import { weatherVeil } from './shared.js';
import { sky, birds } from './sky.js';

export function seaside(t, p, time, weather) {
  const horizon = 396;
  let s = sky(t, p, time, 860, time === 'day' ? 120 : 296);
  s += weatherVeil(weather, p);
  // distant islands / headlands
  s += path('M -420 404 C -140 372 60 368 250 398 C 330 410 420 408 520 400 L 520 420 L -420 420 Z', { fill: p.hillFar, opacity: 0.8 });
  s += path('M 1010 400 C 1120 368 1280 356 1700 390 L 1700 420 L 1010 420 Z', { fill: p.hillFar, opacity: 0.75 });
  // sea
  s += rect(-420, horizon, 2120, 660, { fill: mix(p.skyLow, p.skyMid, 0.45) });
  s += rect(-420, horizon, 2120, 660, { fill: `url(#an-ground-${time})`, opacity: 0.28 });
  // sun/moon glitter path
  const gx = 860;
  for (let i = 0; i < 18; i++) {
    const gy = horizon + 12 + i * 13;
    const gw = 24 + i * 9 + Math.sin(t * 2.2 + i * 1.3) * 10;
    const gxp = gx + Math.sin(t * 1.1 + i * 0.9) * (8 + i * 1.4);
    s += line(gxp - gw, gy, gxp + gw, gy, { stroke: time === 'day' ? '#ffffff' : p.rim, 'stroke-width': f(2.2 + i * 0.16, 2), opacity: f(clamp((time === 'night' ? 0.5 : 0.42) - i * 0.016, 0.08, 0.5), 2), 'stroke-linecap': 'round' });
  }
  // rolling wave rows
  for (let row = 0; row < 7; row++) {
    const wy = horizon + 26 + row * row * 12 + row * 26;
    const amp = 5 + row * 2.6;
    const seg = 190 - row * 12;
    const shift = ((t * (28 + row * 16)) % seg + seg) % seg;
    let d = '';
    for (let x = -360 - seg + shift; x < 1740; x += seg) {
      d += `M ${f(x)} ${f(wy)} q ${f(seg * 0.25)} ${f(-amp)} ${f(seg * 0.5)} 0 t ${f(seg * 0.5)} 0 `;
    }
    s += path(d, { fill: 'none', stroke: row % 2 ? p.cloud : p.rim, 'stroke-width': f(2.4 + row * 0.5, 2), opacity: f(0.16 + row * 0.035, 2), 'stroke-linecap': 'round' });
    if (row > 1) {
      const fx = (((t * (24 + row * 10) + row * 320) % 1500) + 1500) % 1500 - 220;
      s += path(`M ${f(fx)} ${f(wy + 10)} q 60 ${f(-amp - 5)} 130 0`, { fill: 'none', stroke: '#ffffff', 'stroke-width': 4, opacity: 0.3, 'stroke-linecap': 'round' });
    }
  }
  // beach
  const sand = mix('#e6cfa6', p.ground, time === 'night' ? 0.62 : 0.26);
  s += path('M -420 652 C -60 618 260 648 560 676 C 860 704 1200 640 1700 662 L 1700 1200 L -420 1200 Z', { fill: sand });
  s += path('M -420 652 C -60 618 260 648 560 676 C 860 704 1200 640 1700 662 L 1700 690 C 1200 668 860 730 560 704 C 260 678 -60 648 -420 682 Z', { fill: '#ffffff', opacity: 0.36 });
  s += path('M -420 740 C 120 700 420 742 720 770 C 1020 798 1360 736 1700 754 L 1700 1200 L -420 1200 Z', { fill: shade(sand, -0.14) });
  if (weather === 'rain' || weather === 'storm') s += rect(-420, horizon, 2120, 700, { fill: '#a9cdf5', opacity: 0.06 });
  // rocks + grass tufts
  for (const [rx, ry, rr] of [[92, 700, 56], [176, 726, 38], [1140, 704, 62], [1238, 722, 40]]) {
    s += ellipse(rx, ry, rr, rr * 0.62, { fill: mix(p.near, p.mid, 0.3) });
    s += ellipse(rx - rr * 0.2, ry - rr * 0.18, rr * 0.55, rr * 0.28, { fill: p.rim, opacity: 0.14 });
  }
  for (let i = 0; i < 26; i++) {
    const gxp = -200 + hash(i * 4.7 + 3) * 1680;
    const gyp = 710 + hash(i * 6.1 + 5) * 130;
    const gh = 22 + hash(i * 2.3 + 1) * 28;
    const sw = Math.sin(t * 1.8 + i * 0.7) * 8;
    s += path(`M ${f(gxp)} ${f(gyp)} Q ${f(gxp + sw * 0.4)} ${f(gyp - gh * 0.6)} ${f(gxp + sw)} ${f(gyp - gh)}`, { fill: 'none', stroke: mix(p.foliage, p.hill, 0.35), 'stroke-width': 2.6, opacity: 0.75, 'stroke-linecap': 'round' });
  }
  // breakwater posts on the right
  for (let i = 0; i < 4; i++) s += rect(1030 + i * 54, 470 + i * 12, 16, 80 + i * 8, { fill: p.rail, opacity: 0.8 });
  if (time !== 'night' && weather === 'none') s += birds(t, p, 240, 3);
  return s;
}
