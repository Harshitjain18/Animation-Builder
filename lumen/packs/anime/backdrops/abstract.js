// Abstract insert setting: giant disc, rings, bands, halftone and floating shards.
import { f, path, ellipse, circle, rect, polygon, hash } from '../../../core/svg.js';
import { fullRect } from './shared.js';
import { birds } from './sky.js';

export function abstractBg(t, p, time, opt = {}) {
  let s = fullRect(`url(#an-sky-${time})`);
  // giant disc
  s += ellipse(930, 252, 430, 430, { fill: `url(#an-sunglow-${time})`, opacity: 0.85 });
  s += circle(930, 252, 172, { fill: p.sun, opacity: time === 'night' ? 0.9 : 0.86 });
  s += circle(930, 252, 206, { fill: 'none', stroke: p.rim, 'stroke-width': 3, opacity: 0.35 });
  s += circle(930, 252, 250, { fill: 'none', stroke: p.rim, 'stroke-width': 2, opacity: 0.16 });
  // concentric rings lower-left
  for (let i = 0; i < 5; i++) {
    s += circle(170, 660, 120 + i * 74, { fill: 'none', stroke: i % 2 ? p.sunGlow : p.rim, 'stroke-width': 2.5, opacity: 0.22 - i * 0.03 });
  }
  // diagonal bands
  s += polygon('-420,840 560,-160 790,-160 -420,1120', { fill: p.mid, opacity: 0.5 });
  s += polygon('1000,-160 1700,560 1700,760 760,-160', { fill: p.skyLow, opacity: 0.3 });
  // horizon band
  s += rect(-420, 566, 2120, 600, { fill: p.near, opacity: 0.66 });
  s += path('M -420 566 C 100 540 380 580 640 566 C 920 550 1180 590 1700 560 L 1700 1200 L -420 1200 Z', { fill: p.near, opacity: 0.55 });
  // halftone dots bottom-right
  for (let r = 0; r < 6; r++) for (let c = 0; c < 8; c++) {
    s += circle(980 + c * 34 + (r % 2) * 17, 590 + r * 26, 3.5 - r * 0.35, { fill: p.rim, opacity: 0.22 });
  }
  // floating shards
  for (let i = 0; i < 9; i++) {
    const sx = 120 + hash(i * 4.7 + 1) * 1040;
    const sy = 120 + hash(i * 6.3 + 2) * 480 + Math.sin(t * 0.7 + i * 1.4) * 16;
    const sz = 12 + hash(i * 2.9 + 3) * 22;
    const rot = t * (10 + hash(i) * 20) + i * 47;
    const kind = i % 3;
    const fill = kind === 0 ? p.skyLow : kind === 1 ? p.rim : p.sunGlow;
    if (kind === 0) s += polygon(`${-sz},0 0,${-sz * 1.3} ${sz},0 0,${sz * 1.3}`, { fill, opacity: 0.28, transform: `translate(${f(sx)} ${f(sy)}) rotate(${f(rot, 1)})` });
    else if (kind === 1) s += circle(sx, sy, sz * 0.8, { fill: 'none', stroke: fill, 'stroke-width': 3, opacity: 0.3 });
    else s += polygon(`0,${-sz} ${sz},${sz * 0.8} ${-sz},${sz * 0.8}`, { fill, opacity: 0.22, transform: `translate(${f(sx)} ${f(sy)}) rotate(${f(rot, 1)})` });
  }
  if (time !== 'night') s += birds(t, p, 190, 5);
  return s;
}
