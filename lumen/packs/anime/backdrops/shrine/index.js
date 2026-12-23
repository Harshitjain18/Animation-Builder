// Shrine setting: layered forest approach, hall, steps, flanking lanterns and torii gate.
import { mix, shade, f, path, ellipse, rect, hash } from '../../../../core/svg.js';
import { weatherVeil } from '../shared.js';
import { sky, birds } from '../sky.js';
import { forestMass, shrineLantern } from './props.js';
import { shrineHall } from './hall.js';
import { shrineGate } from './gate.js';

export function shrine(t, p, time, weather) {
  let s = sky(t, p, time, 840, time === 'day' ? 120 : 332);
  s += weatherVeil(weather, p);
  // distant ridges + mist band
  s += path('M -420 414 C -180 356 60 344 286 386 C 430 412 520 388 660 380 C 860 368 980 332 1180 360 C 1380 388 1520 348 1700 372 L 1700 1200 L -420 1200 Z', { fill: mix(p.hillFar, p.skyMid, 0.24), opacity: 0.82 });
  s += path('M -420 452 C -120 404 180 426 460 448 C 720 468 930 424 1160 402 C 1350 384 1520 404 1700 426 L 1700 1200 L -420 1200 Z', { fill: p.hillFar, opacity: 0.9 });
  s += rect(-420, 442, 2120, 118, { fill: `url(#an-haze-${time})`, opacity: 0.8 });
  // mid forested ridge
  s += path('M -420 520 C 40 472 280 492 540 512 C 780 530 1010 478 1250 488 C 1430 496 1560 508 1700 500 L 1700 1200 L -420 1200 Z', { fill: p.foliage, opacity: 0.95 });
  // tree-mass edges framing the approach
  s += forestMass(p, -48, 470, 190, 250, 1, time);
  s += forestMass(p, 110, 570, 160, 200, 2, time);
  s += forestMass(p, 1340, 470, 196, 252, 3, time);
  s += forestMass(p, 1176, 584, 156, 190, 4, time);

  // shrine hall visible through the gate (behind the torii)
  s += shrineHall(p, time);

  // stone approach + layered steps
  s += path('M 640 606 L 760 606 L 1010 1050 L 270 1050 Z', { fill: p.stone });
  s += path('M 640 606 L 682 606 L 880 1050 L 600 1050 Z', { fill: shade(p.stone, 0.1), opacity: 0.55 });
  // ground plaza either side of the approach
  s += path('M -420 652 C 80 620 360 646 640 650 C 940 654 1280 616 1700 640 L 1700 1200 L -420 1200 Z', { fill: p.near });
  s += rect(-420, 652, 2120, 20, { fill: p.ink, opacity: 0.22 });
  s += path('M 270 1050 L 1010 1050 L 1700 1200 L -420 1200 Z', { fill: `url(#an-ground-${time})` });
  // steps: five stone bands, each with lit top lip and dark riser
  for (let i = 0; i < 6; i++) {
    const sy = 612 + i * 24;
    const halfTop = 154 + i * 34;
    const halfBot = halfTop + 26;
    s += path(`M ${640 - halfTop} ${sy} L ${640 + halfTop} ${sy} L ${640 + halfBot} ${sy + 24} L ${640 - halfBot} ${sy + 24} Z`, { fill: i % 2 ? shade(p.stone, 0.06) : p.stone });
    s += rect(640 - halfTop, sy, halfTop * 2, 4, { fill: p.rim, opacity: 0.3 });
    s += rect(640 - halfBot, sy + 20, halfBot * 2, 5, { fill: p.stoneShade, opacity: 0.82 });
    // central runner slab shadow + side moss
    s += path(`M ${640 - halfTop * 0.42} ${sy + 4} L ${640 + halfTop * 0.42} ${sy + 4} L ${640 + halfBot * 0.42} ${sy + 20} L ${640 - halfBot * 0.42} ${sy + 20} Z`, { fill: p.stoneShade, opacity: 0.22 });
    for (const sx of [-1, 1]) {
      const mx = 640 + sx * (halfTop - 18);
      s += ellipse(mx, sy + 10, 24 + (i % 2) * 6, 6, { fill: p.foliage, opacity: 0.56 });
    }
  }
  // lantern pools on the steps
  if (time !== 'day') {
    s += ellipse(640, 742, 250, 56, { fill: p.window, opacity: 0.08 });
    s += ellipse(640, 792, 310, 40, { fill: p.window, opacity: 0.06 });
  }

  // stone lanterns flanking the approach
  s += shrineLantern(p, 190, 702, time, 1.36);
  s += shrineLantern(p, 1090, 702, time, 1.36);

  // torii gate
  s += shrineGate(t, p, time);

  // foreground grass tufts + puddle reflections on the plaza
  for (let i = 0; i < 20; i++) {
    const gx = -240 + hash(i * 4.1 + 2) * 1660;
    const gy = 760 + hash(i * 6.7 + 3) * 190;
    const gh = 14 + hash(i * 2.3 + 1) * 22;
    const sw = Math.sin(t * 1.7 + i * 0.8) * 6;
    s += path(`M ${f(gx)} ${f(gy)} Q ${f(gx + sw * 0.4)} ${f(gy - gh * 0.6)} ${f(gx + sw)} ${f(gy - gh)}`, { fill: 'none', stroke: i % 3 ? p.foliage : mix(p.foliage, p.hillFar, 0.3), 'stroke-width': 2.6, opacity: 0.8, 'stroke-linecap': 'round' });
  }
  if (weather === 'rain' || weather === 'storm') {
    s += ellipse(640, 806, 300, 46, { fill: p.window, opacity: 0.1 });
    s += ellipse(640, 836, 220, 24, { fill: p.rim, opacity: 0.08 });
    for (let i = 0; i < 7; i++) {
      const rx = 250 + hash(i * 5.1 + 3) * 780;
      const ry = 748 + hash(i * 3.3 + 7) * 120;
      s += ellipse(rx, ry, 36 + hash(i) * 52, 5 + hash(i + 2) * 4, { fill: 'none', stroke: p.rim, 'stroke-width': 2, opacity: 0.18 });
    }
  }
  if (time !== 'night' && time !== 'dusk') s += birds(t, p, 224, 3);
  return s;
}
