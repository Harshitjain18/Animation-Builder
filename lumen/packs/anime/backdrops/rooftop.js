// Rooftop setting: railing, water tank, antenna and wet-roof sheen.
import { lerp, f, path, ellipse, circle, rect, line, hash } from '../../../core/svg.js';
import { weatherVeil } from './shared.js';
import { sky } from './sky.js';
import { skyline } from './skyline.js';

function waterTank(p, x, baseY, time) {
  let s = '';
  const rail = p.rail;
  for (const lx of [x + 34, x + 138]) s += rect(lx, baseY - 66, 12, 110, { fill: rail });
  s += line(x + 40, baseY - 6, x + 144, baseY - 62, { stroke: rail, 'stroke-width': 7 }) + line(x + 144, baseY - 6, x + 40, baseY - 62, { stroke: rail, 'stroke-width': 7 });
  s += rect(x, baseY - 200, 184, 140, { rx: 20, fill: p.near });
  s += path(`M ${x + 6} ${baseY - 196} L ${x + 92} ${baseY - 240} L ${x + 178} ${baseY - 196} Z`, { fill: p.mid });
  s += rect(x + 8, baseY - 190, 168, 8, { fill: p.rim, opacity: 0.2 });
  s += rect(x + 20, baseY - 130, 144, 4, { fill: rail, opacity: 0.6 }) + rect(x + 20, baseY - 86, 144, 4, { fill: rail, opacity: 0.6 });
  if (time === 'night') s += rect(x + 58, baseY - 178, 20, 10, { fill: p.window, opacity: 0.5 });
  return s;
}

function antenna(t, p, x, baseY, topY) {
  let s = line(x, baseY, x, topY, { stroke: p.rail, 'stroke-width': 8 });
  const len = baseY - topY;
  for (let i = 0; i < 4; i++) {
    const y = topY + 30 + i * (len * 0.16);
    const w = lerp(26, 62, i / 3);
    s += line(x - w, y, x + w, y, { stroke: p.rail, 'stroke-width': 6 });
    s += line(x - w, y, x, y - 20, { stroke: p.rail, 'stroke-width': 3.5 }) + line(x + w, y, x, y - 20, { stroke: p.rail, 'stroke-width': 3.5 });
  }
  const blink = 0.5 + 0.5 * Math.sin(t * 2.6);
  s += circle(x, topY, 18, { fill: p.sunGlow, opacity: f(0.25 + 0.3 * blink, 2) });
  s += circle(x, topY, 6, { fill: '#ff6e5e', opacity: f(0.65 + 0.35 * blink, 2) });
  return s;
}

export function rooftop(t, p, time, weather) {
  const hz = 430;
  let s = sky(t, p, time, 880, time === 'day' ? 130 : 368);
  s += weatherVeil(weather, p);
  s += skyline(t, p, time, 540);
  s += ellipse(880, hz, 640, 160, { fill: `url(#an-sunglow-${time})`, opacity: 0.48 });
  s += rect(-420, 558, 2120, 900, { fill: `url(#an-ground-${time})` });
  s += rect(-420, 554, 2120, 10, { fill: p.rail, opacity: 0.85 });
  for (let i = -6; i <= 6; i++) s += line(640 + i * 44, 564, 640 + i * 200, 1100, { stroke: p.rail, 'stroke-width': 2.5, opacity: 0.22 });
  for (const yy of [650, 768, 900]) s += line(-420, yy, 1700, yy, { stroke: p.rail, 'stroke-width': 2.5, opacity: 0.16 });

  // roof structures behind the railing
  s += waterTank(p, 1040, 552, time);
  s += antenna(t, p, 168, 552, 122);

  // railing: posts, rails, vertical bars
  const railTop = 412, railBot = 556, x0 = -260, x1 = 1540;
  let bars = '';
  for (let x = x0 + 18; x < x1; x += 34) bars += rect(x, railTop + 8, 5, railBot - railTop - 8, { fill: p.rail, opacity: 0.82 });
  s += bars;
  for (let x = x0; x <= x1; x += 176) {
    s += rect(x - 7, railTop - 6, 16, railBot - railTop + 12, { fill: p.rail });
    s += rect(x - 7, railTop - 6, 4, railBot - railTop + 12, { fill: p.rim, opacity: 0.18 });
  }
  s += rect(x0, railTop, x1 - x0, 13, { rx: 5, fill: p.rail }) + rect(x0, railTop, x1 - x0, 4, { rx: 2, fill: p.rim, opacity: 0.28 });
  s += rect(x0, 472, x1 - x0, 8, { rx: 3, fill: p.rail });
  s += rect(x0, railBot - 5, x1 - x0, 9, { fill: p.rail });

  // warm/cool roof glow + wet sheen when raining
  if (time !== 'day') s += ellipse(640, 668, 720, 90, { fill: `url(#an-windowglow-${time})`, opacity: 0.16 });
  if (weather === 'rain' || weather === 'storm') {
    s += rect(-420, 556, 2120, 900, { fill: '#9fc4ef', opacity: 0.05 });
    for (let i = 0; i < 7; i++) {
      const px = 120 + hash(i * 9.3 + 4) * 1040;
      const py = 640 + hash(i * 5.7 + 1) * 240;
      s += ellipse(px, py, 60 + hash(i) * 80, 9 + hash(i + 3) * 7, { fill: p.cloud, opacity: 0.12 });
      s += ellipse(px, py, 40 + hash(i) * 50, 5, { fill: 'none', stroke: p.rim, 'stroke-width': 2, opacity: 0.16 });
    }
  }
  return s;
}
