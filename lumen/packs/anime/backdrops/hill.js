// Hill setting: layered ridges, swaying tree, grass blades and night fireflies.
import { mix, shade, f, path, ellipse, circle, hash } from '../../../core/svg.js';
import { weatherVeil } from './shared.js';
import { sky } from './sky.js';

function tree(p, t, x, baseY, seed = 1) {
  let s = '';
  const sway = Math.sin(t * 0.9 + seed) * 1.2;
  let trunk = path(`M ${x - 20} ${baseY} C ${x - 14} ${baseY - 70} ${x - 22} ${baseY - 130} ${x - 8} ${baseY - 196} L ${x + 14} ${baseY - 196} C ${x + 22} ${baseY - 120} ${x + 18} ${baseY - 60} ${x + 26} ${baseY} Z`, { fill: mix(p.ink, p.foliage, 0.35) });
  trunk += path(`M ${x - 4} ${baseY - 140} C ${x + 28} ${baseY - 176} ${x + 58} ${baseY - 188} ${x + 80} ${baseY - 206}`, { fill: 'none', stroke: mix(p.ink, p.foliage, 0.35), 'stroke-width': 12, 'stroke-linecap': 'round' });
  trunk += path(`M ${x - 6} ${baseY - 168} C ${x - 40} ${baseY - 196} ${x - 62} ${baseY - 220} ${x - 78} ${baseY - 242}`, { fill: 'none', stroke: mix(p.ink, p.foliage, 0.35), 'stroke-width': 9, 'stroke-linecap': 'round' });
  s += trunk;
  const blobs = [
    [-74, -250, 62, 50], [-18, -292, 76, 58], [42, -280, 74, 56], [86, -242, 58, 46],
    [-40, -226, 68, 46], [16, -238, 72, 48], [0, -332, 54, 40], [-92, -210, 46, 36], [96, -208, 44, 34],
  ];
  let crown = '';
  for (const [bx, by, rx, ry] of blobs) crown += ellipse(bx, by, rx, ry, { fill: p.foliage });
  crown += ellipse(-18, -312, 46, 30, { fill: shade(p.foliage, 0.16), opacity: 0.75 });
  crown += ellipse(52, -300, 40, 26, { fill: shade(p.foliage, 0.12), opacity: 0.6 });
  crown += ellipse(8, -210, 72, 30, { fill: shade(p.foliage, -0.28), opacity: 0.7 });
  s += `<g transform="rotate(${f(sway, 2)} ${x} ${baseY - 190})">${crown}</g>`;
  return s;
}

export function hill(t, p, time, weather, opt = {}) {
  let s = sky(t, p, time, 870, time === 'day' ? 140 : 356);
  s += weatherVeil(weather, p);
  s += path('M -420 462 C 40 424 220 404 460 448 C 590 472 700 470 820 438 C 980 398 1140 412 1700 460 L 1700 1200 L -420 1200 Z', { fill: p.hillFar, opacity: 0.88 });
  s += path('M -420 506 C 0 474 250 488 520 512 C 760 534 980 500 1200 474 C 1340 460 1460 470 1700 490 L 1700 1200 L -420 1200 Z', { fill: p.hill, opacity: 0.94 });
  s += path('M -420 562 C 60 530 260 556 520 590 C 720 616 920 580 1150 548 C 1330 524 1480 534 1700 558 L 1700 1200 L -420 1200 Z', { fill: p.foliage, opacity: 0.92 });
  s += ellipse(870, 440, 620, 130, { fill: `url(#an-sunglow-${time})`, opacity: 0.42 });
  const treeX = opt.treeX ?? 1100;
  s += tree(p, t, treeX, 600, 1.7);
  if (time === 'night' || time === 'dusk') {
    for (let i = 0; i < 12; i++) {
      const lx = 840 + hash(i * 4.1) * 260;
      const ly = 470 + hash(i * 7.3 + 2) * 36;
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 0.9 + i * 1.5));
      s += circle(lx, ly, 1.6 + hash(i) * 1.4, { fill: p.window, opacity: f(tw * 0.8, 2) });
    }
  }
  s += path('M -420 668 C 160 622 480 644 760 672 C 1000 696 1300 654 1700 672 L 1700 1200 L -420 1200 Z', { fill: p.near });
  // grass blades
  for (let i = 0; i < 58; i++) {
    const gx = -160 + hash(i * 3.17 + 5) * 1600;
    const gy = 696 + hash(i * 7.41 + 1) * 200;
    const gh = 30 + hash(i * 1.37 + 4) * 46;
    const sw = Math.sin(t * 1.8 + i * 0.73) * 11;
    const col = i % 3 === 0 ? mix(p.foliage, p.hillFar, 0.42) : i % 3 === 1 ? p.foliage : shade(p.foliage, -0.16);
    s += path(`M ${f(gx)} ${f(gy)} Q ${f(gx + sw * 0.3)} ${f(gy - gh * 0.6)} ${f(gx + sw)} ${f(gy - gh)}`, { fill: 'none', stroke: col, 'stroke-width': f(2.4 + hash(i) * 1.6, 2), 'stroke-linecap': 'round', opacity: 0.85 });
    if (time !== 'night' && i % 7 === 0) s += circle(gx + sw, gy - gh, 3.4, { fill: i % 14 === 0 ? p.sun : p.cloud, opacity: 0.9 });
  }
  if (time === 'night') {
    for (let i = 0; i < 16; i++) {
      const fx = 60 + hash(i * 5.3 + 9) * 1160;
      const fy = 560 + hash(i * 2.9 + 3) * 160 + Math.sin(t * 0.9 + i * 1.2) * 14;
      const pulse = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.4 + i * 2.1));
      s += circle(fx, fy, 9, { fill: '#fdf6a8', opacity: f(pulse * 0.22, 2) });
      s += circle(fx, fy, 2.8, { fill: '#fffbd0', opacity: f(pulse, 2) });
    }
  }
  return s;
}
