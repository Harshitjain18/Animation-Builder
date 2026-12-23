// Street setting: perspective facades, skyline gap, crosswalk, lamps and vending machine.
import { clamp, lerp, shade, f, path, ellipse, rect, line, polygon, hash } from '../../../core/svg.js';
import { weatherVeil } from './shared.js';
import { sky } from './sky.js';
import { skyline } from './skyline.js';

function facade(side, p, time, t) {
  // side = -1 (left) or +1 (right); inner edge x = 640 + side*170 at y 300..560
  const dir = side;
  const xIn = 640 + dir * 170;
  const xOut = 640 + dir * 940;
  const topIn = 286, topOut = -260, botIn = 562, botOut = 1080;
  const quad = (u0, u1, v0, v1) => {
    const X = (u) => 640 + dir * (170 + u * 940);
    const topY = (u) => lerp(topIn, topOut, u);
    const botY = (u) => lerp(botIn, botOut, u);
    const Y = (u, v) => lerp(topY(u), botY(u), v);
    return `${f(X(u0))},${f(Y(u0, v0))} ${f(X(u1))},${f(Y(u1, v0))} ${f(X(u1))},${f(Y(u1, v1))} ${f(X(u0))},${f(Y(u0, v1))}`;
  };
  let s = polygon(quad(0, 1, 0, 1), { fill: side < 0 ? p.mid : shade(p.mid, -0.06) });
  // roofline + edge trim
  s += line(640 + dir * 170, topIn, 640 + dir * 1110, topOut, { stroke: p.rim, 'stroke-width': 4, opacity: 0.22 });
  s += line(xIn, botIn, xIn, topIn, { stroke: p.rim, 'stroke-width': 4, opacity: 0.18 });
  // windows on a perspective grid
  const cols = 6, rows = 5;
  for (let c = 0; c < cols; c++) {
    const u0 = 0.08 + c * 0.15, u1 = u0 + 0.088;
    for (let r = 0; r < rows; r++) {
      const v0 = 0.08 + r * 0.17, v1 = v0 + 0.1;
      const lit = hash(c * 17.3 + r * 5.9 + (side < 0 ? 3.1 : 9.7)) > (time === 'day' ? 0.75 : 0.4);
      const flick = 0.55 + 0.35 * Math.sin(t * (0.4 + hash(c + r) * 0.8) + c * 1.3 + r);
      s += polygon(quad(u0, u1, v0, v1), { fill: lit ? p.window : shade(p.mid, -0.34), opacity: lit ? f(clamp(flick, 0.35, 0.92), 2) : 0.8 });
    }
  }
  // ground floor glow band
  s += polygon(quad(0, 1, 0.88, 1), { fill: p.ink, opacity: 0.45 });
  if (time !== 'day') {
    for (let i = 0; i < 4; i++) {
      const u = 0.14 + i * 0.22;
      s += polygon(quad(u, u + 0.1, 0.9, 0.98), { fill: p.window, opacity: 0.55 });
    }
  }
  return s;
}

function lampPost(p, time, x, baseY, topY, dir = 1) {
  let s = line(x, baseY, x, topY, { stroke: p.rail, 'stroke-width': 10, 'stroke-linecap': 'round' });
  s += path(`M ${x} ${topY} Q ${x} ${topY - 34} ${x + dir * 46} ${topY - 34}`, { fill: 'none', stroke: p.rail, 'stroke-width': 9, 'stroke-linecap': 'round' });
  const lx = x + dir * 52, ly = topY - 26;
  s += rect(lx - 20, ly - 6, 40, 14, { rx: 6, fill: p.rail });
  const on = time !== 'day';
  if (on) {
    s += ellipse(lx, ly + 22, 150, 130, { fill: `url(#an-windowglow-${time})`, opacity: 0.7 });
    s += polygon(`${lx - 14},${ly + 8} ${lx + 14},${ly + 8} ${lx + 70},${baseY} ${lx - 70},${baseY}`, { fill: p.window, opacity: 0.1 });
    s += ellipse(lx, ly + 6, 16, 8, { fill: p.window, opacity: 0.9 });
  } else {
    s += ellipse(lx, ly + 6, 14, 7, { fill: p.cloud, opacity: 0.8 });
  }
  return { svg: s, lx, ly };
}

export function street(t, p, time, weather) {
  let s = sky(t, p, time, 690, time === 'day' ? 72 : 150);
  s += weatherVeil(weather, p);
  // distant buildings in the gap
  s += skyline(t, p, time, 560);
  // road
  s += polygon('430,560 850,560 1570,1050 -290,1050', { fill: `url(#an-ground-${time})` });
  // crosswalk stripes (horizontal bars widening toward viewer)
  for (let i = 0; i < 7; i++) {
    const y = 606 + i * 24 + i * i * 0.8;
    const h = 9 + i * 1.6;
    const cx = 640;
    const half = 178 + i * 36;
    s += polygon(`${cx - half},${f(y)} ${cx + half},${f(y)} ${cx + half + 8},${f(y + h)} ${cx - half - 8},${f(y + h)}`, { fill: p.cloud, opacity: 0.34 + i * 0.02 });
  }
  // lane dash
  for (let i = 0; i < 6; i++) {
    const y = 590 + i * 52 + i * i * 4;
    const w = 4 + i * 2.4;
    s += rect(640 - w / 2, y, w, 18 + i * 8, { fill: p.window, opacity: 0.4 });
  }
  // facades
  s += facade(-1, p, time, t);
  s += facade(1, p, time, t);
  // curb lines
  s += line(470, 566, -250, 1040, { stroke: p.rail, 'stroke-width': 9, opacity: 0.6 });
  s += line(810, 566, 1530, 1040, { stroke: p.rail, 'stroke-width': 9, opacity: 0.6 });

  // wet reflections
  if (weather === 'rain' || weather === 'storm') {
    s += polygon('430,560 850,560 1570,1040 -290,1040', { fill: '#a9cdf5', opacity: 0.07 });
    for (let i = 0; i < 8; i++) {
      const rx = 200 + hash(i * 8.3 + 2) * 880;
      const ry = 640 + hash(i * 3.7 + 5) * 260;
      s += ellipse(rx, ry, 60 + hash(i) * 90, 8 + hash(i + 4) * 6, { fill: p.window, opacity: 0.1 });
    }
  }

  // vending machine on the right sidewalk
  const vx = 838, vy = 432;
  s += rect(vx, vy, 96, 128, { rx: 5, fill: shade(p.mid, -0.2), stroke: p.rail, 'stroke-width': 3 });
  s += rect(vx + 8, vy + 10, 80, 62, { rx: 3, fill: p.window, opacity: 0.88 });
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
    s += rect(vx + 13 + c * 18, vy + 16 + r * 18, 11, 12, { rx: 1.5, fill: r === 1 ? '#ff7b6e' : r === 2 ? '#6fc7ff' : '#ffd27a', opacity: 0.85 });
  }
  s += rect(vx + 8, vy + 80, 80, 34, { rx: 3, fill: shade(p.mid, -0.4) });
  s += rect(vx + 66, vy + 92, 12, 16, { rx: 2, fill: p.rim, opacity: 0.5 });
  s += ellipse(vx + 48, vy + 70, 120, 110, { fill: `url(#an-windowglow-${time})`, opacity: time === 'day' ? 0.3 : 0.7 });

  // street lamps
  const L1 = lampPost(p, time, 372, 650, 288, 1);
  const L2 = lampPost(p, time, 936, 664, 300, -1);
  s += L1.svg + L2.svg;
  // vertical sign on the left facade
  s += rect(430, 196, 44, 158, { rx: 5, fill: shade(p.mid, -0.25), stroke: p.rim, 'stroke-width': 2, opacity: 0.95 });
  for (let i = 0; i < 4; i++) {
    s += rect(440, 208 + i * 34, 24, 22, { rx: 3, fill: i % 2 ? p.window : p.rim, opacity: 0.8 });
    s += line(446, 214 + i * 34, 458, 214 + i * 34, { stroke: p.ink, 'stroke-width': 2.5, opacity: 0.5 });
    s += line(452, 208 + i * 34, 452, 228 + i * 34, { stroke: p.ink, 'stroke-width': 2.5, opacity: 0.5 });
  }
  s += ellipse(452, 270, 80, 130, { fill: `url(#an-windowglow-${time})`, opacity: 0.32 });

  // utility pole + wires on the right
  s += rect(1012, 46, 12, 690, { fill: p.rail });
  s += rect(974, 88, 88, 8, { fill: p.rail }) + rect(982, 128, 72, 7, { fill: p.rail });
  s += path('M 1018 96 Q 800 150 468 128', { fill: 'none', stroke: p.ink, 'stroke-width': 2.5, opacity: 0.55 });
  s += path('M 1018 108 Q 810 190 470 176', { fill: 'none', stroke: p.ink, 'stroke-width': 2.5, opacity: 0.45 });
  s += path('M 1012 130 Q 1120 190 1400 170', { fill: 'none', stroke: p.ink, 'stroke-width': 2.5, opacity: 0.45 });

  // atmospheric haze at the vanishing point
  s += ellipse(640, 520, 260, 120, { fill: `url(#an-sunglow-${time})`, opacity: 0.35 });
  return s;
}
