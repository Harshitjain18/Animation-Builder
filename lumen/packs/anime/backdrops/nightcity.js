// Night city setting: neon towers, storefronts, wet street reflections, signal and cables.
import { clamp, shade, f, path, ellipse, circle, rect, polygon, hash } from '../../../core/svg.js';
import { weatherVeil } from './shared.js';
import { sky } from './sky.js';
import { skyline } from './skyline.js';

export function nightcity(t, p, time, weather) {
  let s = sky(t, p, time, 340, time === 'day' ? 110 : 300);
  s += weatherVeil(weather, p);
  s += skyline(t, p, time, 552);
  const signs = ['#ff5f8f', '#58d6ff', '#ffc95c', '#b88cff'];
  const towers = [
    [120, 286, 152, 420, 0], [300, 214, 132, 500, 1], [466, 318, 158, 380, 2],
    [652, 236, 148, 470, 3], [832, 296, 150, 400, 0], [1012, 200, 136, 510, 1], [1174, 300, 140, 390, 2],
  ];
  for (let ti = 0; ti < towers.length; ti++) {
    const [bx, by, bw, bh, ci] = towers[ti];
    const tint = signs[ci];
    s += rect(bx, by, bw, bh, { fill: shade(p.near, -0.06 + (ti % 2) * 0.1) });
    s += rect(bx, by, bw, 5, { fill: tint, opacity: 0.5 });
    s += rect(bx, by + 5, 4, bh, { fill: p.rim, opacity: 0.12 });
    const cols = Math.floor((bw - 24) / 26);
    const rows = Math.min(8, Math.floor((560 - by - 34) / 34));
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      if (hash(ti * 17.3 + c * 5.9 + r * 3.1 + 1) < 0.46) continue;
      const flick = 0.55 + 0.32 * Math.sin(t * (0.5 + hash(ti + c + r) * 0.9) + c * 1.2 + r * 1.8);
      s += rect(bx + 14 + c * 26, by + 24 + r * 34, 12, 18, { fill: (ti + c * 3 + r) % 5 === 0 ? tint : p.window, opacity: f(clamp(flick, 0.3, 0.92), 2) });
    }
    const left = ti % 2 === 0;
    const sx = left ? bx + 10 : bx + bw - 34;
    const on = Math.sin(t * (1.7 + ti * 0.43) + ti * 2.3) > -0.78;
    if (on) {
      s += rect(sx - 9, by + 54, 42, 108, { rx: 6, fill: tint, opacity: 0.16 });
      s += rect(sx, by + 64, 24, 88, { rx: 5, fill: tint, opacity: 0.82 });
      for (let k = 0; k < 3; k++) s += rect(sx + 5, by + 74 + k * 24, 14, 12, { rx: 2, fill: '#14162a', opacity: 0.6 });
      s += ellipse(sx + 12, by + 108, 74, 92, { fill: `url(#an-windowglow-${time})`, opacity: 0.34 });
    }
  }
  // street-level glowing storefronts with awnings
  const storeCols = ['#ffb45e', '#5fe0d0', '#ff86a8', '#e8d48b', '#8ab6ff'];
  for (let i = 0; i < 10; i++) {
    const sx = -60 + i * 152;
    const sh = 36 + hash(i * 4.7 + 2) * 26;
    const col = storeCols[i % storeCols.length];
    const fl = 0.7 + 0.22 * Math.sin(t * (0.8 + hash(i) * 1.1) + i);
    s += rect(sx, 590 - sh, 104, sh, { rx: 4, fill: shade(p.mid, -0.14) });
    s += rect(sx + 8, 598 - sh, 88, sh - 18, { rx: 3, fill: col, opacity: f(fl * 0.62, 2) });
    s += ellipse(sx + 52, 606, 104, 82, { fill: `url(#an-windowglow-${time})`, opacity: 0.2 });
    s += polygon(`${sx - 4},${590 - sh} ${sx + 108},${590 - sh} ${sx + 96},${576 - sh} ${sx + 8},${576 - sh}`, { fill: i % 2 ? signs[i % signs.length] : shade(p.rail, 0.1) });
  }
  // wet street + neon reflections
  s += rect(-420, 600, 2120, 720, { fill: `url(#an-ground-${time})` });
  s += rect(-420, 600, 2120, 8, { fill: p.rail, opacity: 0.9 });
  if (weather === 'rain' || weather === 'storm' || time === 'night') {
    for (let i = 0; i < 14; i++) {
      const rx = 40 + hash(i * 7.3 + 4) * 1200;
      const ry = 636 + hash(i * 4.1 + 2) * 240;
      const col = i % 3 === 0 ? signs[i % signs.length] : p.window;
      const rw = 46 + hash(i * 2.9 + 1) * 80;
      s += ellipse(rx, ry, rw, 7 + hash(i + 3) * 6, { fill: col, opacity: 0.13 });
      s += ellipse(rx, ry, rw * 0.6, 3.5, { fill: col, opacity: 0.1 });
    }
  }
  // traffic light + overhead cables
  s += rect(636, 380, 8, 222, { fill: p.rail });
  s += rect(614, 352, 52, 22, { rx: 7, fill: p.rail });
  const tl = Math.floor(t / 2.6) % 2;
  s += circle(628, 363, 5.5, { fill: '#ff5a5a', opacity: tl === 0 ? 0.95 : 0.2 });
  s += circle(652, 363, 5.5, { fill: '#5cff9d', opacity: tl === 1 ? 0.95 : 0.2 });
  s += path('M -420 188 Q 300 250 740 196 Q 1120 150 1700 214', { fill: 'none', stroke: p.ink, 'stroke-width': 3, opacity: 0.6 });
  s += path('M -420 226 Q 380 292 820 232 Q 1180 190 1700 252', { fill: 'none', stroke: p.ink, 'stroke-width': 2.4, opacity: 0.45 });
  return s;
}
