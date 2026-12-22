// Shot 4 — "dawnDish": the storm has cleared. Sunrise over the headland, the relay dish
// resting in warm light, a small figure watching the sea, and the end-card title.
import {
  TAU, clamp, lerp, smoothstep, window01, pulse, ease, f,
  circle, ellipse, rect, path, line, polygon, g, text, hash, noise1, seededArray, mulberry32,
} from '../../../lumen/core/svg.js';
import { fadeOverlay, camLocal, waveBandPath, waveCrestPath, softGlow, star4 } from './common.js';

const HORIZON = 512;
const SUN_X = 908, SUN_R = 52;
const HILL = [[-100, 566], [10, 542], [96, 526], [190, 519], [290, 513], [400, 514], [484, 520], [536, 524], [580, 532], [618, 547], [648, 560], [666, 582], [680, 612], [702, 690], [718, 800]];
function hillY(x) {
  if (x <= HILL[0][0]) return HILL[0][1];
  for (let i = 0; i < HILL.length - 1; i++) {
    const a = HILL[i], b = HILL[i + 1];
    if (x <= b[0]) return lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]));
  }
  return HILL[HILL.length - 1][1];
}

const STARS = seededArray(6101, 40, (r) => ({ x: 20 + r() * 1240, y: 12 + Math.pow(r(), 1.25) * 250, r: 0.6 + r() * 1.5, ph: r() * TAU, base: 0.35 + r() * 0.6, warm: r() > 0.55 }));
const CLOUDS_FAR = seededArray(6201, 7, (r, i) => ({ x: i * 210 + r() * 130 - 90, y: 140 + r() * 130, w: 240 + r() * 230, h: 18 + r() * 22, dark: 0.26 + r() * 0.16, hi: 0.28 + r() * 0.22, sp: 3 + r() * 4 }));
const CLOUDS_NEAR = seededArray(6302, 6, (r, i) => ({ x: i * 270 + r() * 170 - 140, y: 228 + r() * 138, w: 300 + r() * 260, h: 20 + r() * 24, dark: 0.24 + r() * 0.16, hi: 0.3 + r() * 0.25, sp: 6 + r() * 5 }));
const GRASS = seededArray(6403, 44, (r) => ({ x: 2 + r() * 664, h: 7 + r() * 15, ph: r() * TAU, lean: (r() - 0.5) * 8, warm: r() > 0.45, w: 1.2 + r() * 1.2 }));
const FOAM = seededArray(6504, 16, (r) => ({ u: r(), ph: r() * TAU, w: 14 + r() * 26, sp: 0.5 + r() * 0.7 }));

const BIRDS = [
  { oy: -18, dx: 0, sz: 7.4, ph: 0.2 },
  { oy: 8, dx: -42, sz: 6.0, ph: 1.7 },
  { oy: 34, dx: -86, sz: 8.2, ph: 3.1 },
  { oy: -42, dx: -128, sz: 5.2, ph: 4.4 },
  { oy: 58, dx: -176, sz: 6.6, ph: 2.6 },
];

function dawnClouds(t, W, sunX, sunY) {
  let s = '';
  const layers = [{ list: CLOUDS_FAR, span: W + 500, pad: 250 }, { list: CLOUDS_NEAR, span: W + 600, pad: 300 }];
  for (const L of layers) {
    for (const c of L.list) {
      const x = ((((c.x + t * c.sp) % L.span) + L.span) % L.span) - L.pad;
      const nearSun = clamp(1 - Math.abs(x - sunX) / 420, 0, 1);
      // body: 3 overlapping ellipses
      s += g('', ellipse(x, c.y, c.w * 0.5, c.h, { fill: '#41396f', opacity: f(c.dark, 3) }) +
        ellipse(x - c.w * 0.22, c.y - c.h * 0.28, c.w * 0.28, c.h * 0.7, { fill: '#3a3367', opacity: f(c.dark * 0.85, 3) }) +
        ellipse(x + c.w * 0.26, c.y - c.h * 0.2, c.w * 0.24, c.h * 0.6, { fill: '#4a3b72', opacity: f(c.dark * 0.8, 3) }), { filter: 'url(#sig-blur-soft)' });
      // warm underside catching sunrise
      const hiCol = nearSun > 0.45 ? '#ffd199' : '#ffb292';
      s += ellipse(x + c.w * 0.05, c.y + c.h * 0.55, c.w * 0.42, c.h * 0.52, { fill: hiCol, opacity: f(c.hi * (0.5 + 0.55 * nearSun), 3), filter: 'url(#sig-blur-soft)' });
    }
  }
  // a lingering storm veil on the upper left
  s += g('', ellipse(175, 112, 240, 50, { fill: '#2f2b5c', opacity: 0.42 }) + ellipse(90, 152, 170, 38, { fill: '#383069', opacity: 0.34 }), { filter: 'url(#sig-blur-big)' });
  s += g('', ellipse(250, 156, 150, 16, { fill: '#ffae92', opacity: 0.28 }), { filter: 'url(#sig-blur-soft)' });
  return s;
}

function sunRays(t, cx, cy, sunY) {
  let s = '';
  for (let k = 0; k < 7; k++) {
    const a = (204 + k * 22 + Math.sin(t * 0.3 + k) * 2.5) * Math.PI / 180;
    const w = 0.032 + 0.012 * Math.sin(k * 1.8);
    const len = 520 + 70 * Math.sin(t * 0.45 + k * 1.3);
    const p1 = `${f(cx)},${f(cy)} ${f(cx + Math.cos(a - w) * len)},${f(cy + Math.sin(a - w) * len)} ${f(cx + Math.cos(a + w) * len)},${f(cy + Math.sin(a + w) * len)}`;
    s += polygon(p1, { fill: '#ffe1ab', opacity: f(0.05 + 0.018 * Math.sin(t * 0.6 + k), 3), style: 'mix-blend-mode:screen' });
  }
  return s;
}

function sea(t, W, H, sunY, sunGlow) {
  let s = '';
  const hz = HORIZON;
  // horizon haze
  s += rect(-100, hz - 24, W + 200, 56, { fill: '#ffd9a4', opacity: f(0.36 * sunGlow, 3), filter: 'url(#sig-blur-soft)' });
  const bands = [
    { dy: 2, amp: 2.6, freq: 0.006, speed: 0.32, fill: 'url(#sig-sea-dawn-a)', top: '#ffe9c0', hiOp: 0.68 },
    { dy: 30, amp: 4.5, freq: 0.0056, speed: 0.42, fill: 'url(#sig-sea-dawn-b)', top: '#ffd49f', hiOp: 0.55 },
    { dy: 74, amp: 7, freq: 0.005, speed: 0.52, fill: 'url(#sig-sea-dawn-c)', top: '#f3b0a8', hiOp: 0.45 },
    { dy: 132, amp: 10, freq: 0.0046, speed: 0.62, fill: 'url(#sig-sea-dawn-d)', top: '#c59bc7', hiOp: 0.36 },
    { dy: 204, amp: 13, freq: 0.0042, speed: 0.72, fill: 'url(#sig-sea-dawn-e)', top: '#9b95d0', hiOp: 0.3 },
    { dy: 292, amp: 16, freq: 0.0038, speed: 0.82, fill: 'url(#sig-sea-dawn-f)', top: '#8e92cf', hiOp: 0.24 },
  ];
  // dark reflection of the headland on the left
  s += ellipse(300, hz + 84, 330, 62, { fill: '#2c2456', opacity: 0.25, filter: 'url(#sig-blur-big)' });
  bands.forEach((b, i) => {
    const o = { y: hz + b.dy, amp: b.amp, freq: b.freq, speed: b.speed, phase: i * 0.82, step: 42, bottom: 820 / 1 };
    s += path(waveBandPath(t, o), { fill: b.fill });
    s += path(waveCrestPath(t, { ...o, step: 28 }), { fill: 'none', stroke: b.top, 'stroke-width': f(i < 2 ? 1.8 : 2.3, 2), 'stroke-linecap': 'round', opacity: f(b.hiOp * (0.72 + 0.28 * Math.sin(t * b.speed * 2 + i)), 3) });
    s += path(waveCrestPath(t, { ...o, y: o.y + o.amp * 1.6, phase: o.phase + 2.3, step: 44 }), { fill: 'none', stroke: '#2a2f7a', 'stroke-width': f(2.6 + i * 0.4, 2), opacity: 0.16 });
  });
  // golden sun road
  s += ellipse(SUN_X, hz + 3, 250, 17, { fill: '#fff2c6', opacity: f(0.62 * sunGlow, 3), filter: 'url(#sig-blur-tiny)' });
  s += ellipse(SUN_X, hz + 10, 128, 14, { fill: '#fffbe8', opacity: f(0.84 * sunGlow, 3) });
  for (let i = 0; i < 27; i++) {
    const u = i / 26;
    const yy = hz + 22 + Math.pow(u, 1.45) * 335;
    const spread = 84 + u * 340;
    const ww = (24 + u * 118) * (0.52 + 0.48 * Math.sin(t * 1.3 + i * 1.9) ** 2);
    const xx = SUN_X + Math.sin(t * 0.72 + i * 1.7) * (9 + u * 26) + Math.sin(i * 2.4) * spread * 0.18;
    s += rect(xx - ww / 2, yy, ww, 2.8 + u * 4.2, { rx: 2, fill: i % 3 === 0 ? '#fffbe6' : '#ffe3a0', opacity: f((0.75 - u * 0.45) * sunGlow * (0.7 + 0.3 * Math.sin(t * 1.8 + i)), 3) });
  }
  // warm glints scattered off the sun road
  for (let i = 0; i < 16; i++) {
    const u = hash(i * 3.1 + 0.7);
    const yy = hz + 26 + u * 320;
    const xx = SUN_X + (hash(i * 7.3 + 2.1) - 0.5) * (110 + u * 380) + Math.sin(t * 0.9 + i) * 10;
    const ww = 8 + hash(i * 1.9) * 26;
    s += rect(xx - ww / 2, yy, ww, 2, { rx: 1, fill: '#fff6d8', opacity: f((0.28 + 0.3 * Math.sin(t * 1.5 + i * 2) ** 2) * (1 - u * 0.45), 3) });
  }
  return s;
}

function birds(t) {
  if (t < 0.8) return '';
  const tt = t - 0.8;
  let s = '';
  for (let i = 0; i < BIRDS.length; i++) {
    const b = BIRDS[i];
    const bx = 1090 - tt * (56 + i * 2.5) - i * 26 + b.dx * 0.4;
    const by = 252 + b.oy + Math.sin(t * 0.85 + i * 1.3) * 6 - tt * (3.5 + i * 0.4);
    if (bx < 250 || bx > 1320) continue;
    const sz = b.sz;
    const wing = 0.3 + 0.62 * (0.5 + 0.5 * Math.sin(t * 4.9 + b.ph + i));
    const d = `M ${f(bx - sz)} ${f(by)} Q ${f(bx - sz * 0.42)} ${f(by - sz * wing)} ${f(bx)} ${f(by)} Q ${f(bx + sz * 0.42)} ${f(by - sz * wing)} ${f(bx + sz)} ${f(by)}`;
    s += path(d, { fill: 'none', stroke: '#261e42', 'stroke-width': f(1.7 + sz * 0.06, 2), 'stroke-linecap': 'round', opacity: f(0.55 + 0.25 * Math.sin(t * 0.7 + i), 3) });
  }
  return s;
}

function drawDish() {
  let s = '';
  // contact shadow + pedestal
  s += ellipse(302, 522, 58, 8, { fill: '#040410', opacity: 0.5 });
  s += path('M 268 523 L 278 505 L 324 505 L 334 523 Z', { fill: '#141330', stroke: '#2e274f', 'stroke-width': 1.6 });
  s += path('M 286 507 L 292 452 L 308 452 L 314 507 Z', { fill: '#171632', stroke: '#322b54', 'stroke-width': 1.4 });
  s += path('M 310 504 L 305 456', { fill: 'none', stroke: '#ffc394', 'stroke-width': 1.6, opacity: 0.4 });
  // yoke arm
  s += path('M 300 454 L 300 388', { fill: 'none', stroke: '#191735', 'stroke-width': 14, 'stroke-linecap': 'round' });
  s += path('M 306 450 L 306 392', { fill: 'none', stroke: '#ffc394', 'stroke-width': 2, 'stroke-linecap': 'round', opacity: 0.42 });
  s += circle(300, 446, 18, { fill: '#161532', stroke: '#3d335f', 'stroke-width': 2 });
  s += circle(300, 446, 6, { fill: '#0e0d24', stroke: '#6a557f', 'stroke-width': 1.4 });

  // dish bowl
  let d = '';
  d += ellipse(0, 0, 88, 118, { fill: 'url(#sig-dish-dawn)', stroke: '#80698f', 'stroke-width': 2.2 });
  d += ellipse(0, 0, 67, 94, { fill: '#151430', stroke: '#3d335f', 'stroke-width': 1.6 });
  d += ellipse(0, 0, 45, 66, { fill: '#0d0d22', stroke: '#2c274e', 'stroke-width': 1.2 });
  for (let k = 0; k < 8; k++) {
    const a = (k * 45 * Math.PI) / 180;
    d += line(Math.cos(a) * 13, Math.sin(a) * 18, Math.cos(a) * 65, Math.sin(a) * 92, { stroke: '#4d3c68', 'stroke-width': 1.1, opacity: 0.45 });
  }
  d += ellipse(0, 0, 14, 19, { fill: '#24203f', stroke: '#6d5887', 'stroke-width': 1.3 });
  // sun-facing rim glow
  d += path('M 30 -108 Q 84 -60 87 0 Q 84 54 38 106', { fill: 'none', stroke: '#ffd3a2', 'stroke-width': 3, 'stroke-linecap': 'round', opacity: 0.66 });
  d += path('M 18 -88 Q 64 -48 65 0 Q 63 44 24 86', { fill: 'none', stroke: '#ffb78c', 'stroke-width': 1.8, 'stroke-linecap': 'round', opacity: 0.42 });
  // feed struts and receiver
  d += line(62, -76, 88, 0, { stroke: '#604d78', 'stroke-width': 2 }) + line(62, 76, 88, 0, { stroke: '#604d78', 'stroke-width': 2 });
  d += line(-16, 26, 86, 2, { stroke: '#3d3359', 'stroke-width': 4.4, 'stroke-linecap': 'round' });
  d += ellipse(90, 0, 19, 19, { fill: 'url(#sig-glow-amber)', opacity: 0.6 });
  d += circle(89, 0, 6.5, { fill: '#1c1b38', stroke: '#ffcf9d', 'stroke-width': 1.6 });
  d += circle(87.4, -1.4, 1.8, { fill: '#fff1d8', opacity: 0.85 });
  s += g('translate(300 344) rotate(-22)', d);
  return s;
}

function drawMast(t) {
  let s = '';
  const x = 152, top = 244, base = 522;
  // guy wires
  s += line(x, 276, 46, 536, { stroke: '#252344', 'stroke-width': 1.2, opacity: 0.5 });
  s += line(x, 276, 258, 519, { stroke: '#252344', 'stroke-width': 1.2, opacity: 0.5 });
  // legs
  s += line(x - 14, base, x - 2.5, top, { stroke: '#12112a', 'stroke-width': 3.4, 'stroke-linecap': 'round' });
  s += line(x + 14, base, x + 2.5, top, { stroke: '#12112a', 'stroke-width': 3.4, 'stroke-linecap': 'round' });
  s += line(x + 12.4, base, x + 1.6, top + 3, { stroke: '#ffc394', 'stroke-width': 1.1, opacity: 0.35 });
  const levels = 9;
  for (let i = 0; i < levels; i++) {
    const u0 = i / levels, u1 = (i + 1) / levels;
    const y0 = lerp(base, top, u0), y1 = lerp(base, top, u1);
    const w0 = lerp(14, 2.5, u0), w1 = lerp(14, 2.5, u1);
    const brace = { stroke: '#161532', 'stroke-width': 1.8, opacity: 0.85 };
    s += i % 2 ? line(x + w0, y0, x - w1, y1, brace) : line(x - w0, y0, x + w1, y1, brace);
    s += line(x - w1, y1, x + w1, y1, brace);
  }
  s += line(x - 32, 286, x + 32, 286, { stroke: '#12112a', 'stroke-width': 3, 'stroke-linecap': 'round' });
  s += line(x - 23, 326, x + 23, 326, { stroke: '#12112a', 'stroke-width': 2.6, 'stroke-linecap': 'round' });
  s += line(x - 32, 286, x - 32, 276, { stroke: '#1b1a3a', 'stroke-width': 2 }) + line(x + 32, 286, x + 32, 276, { stroke: '#1b1a3a', 'stroke-width': 2 });
  s += line(x, 244, x, 220, { stroke: '#12112a', 'stroke-width': 2.2, 'stroke-linecap': 'round' });
  // beacon
  const bl = 0.5 + 0.3 * Math.sin(t * 2.0);
  s += ellipse(x, 218, 26, 26, { fill: 'url(#sig-glow-red)', opacity: f(bl, 3) });
  s += circle(x, 218, 4.2, { fill: '#ff8a6e', opacity: f(0.7 + 0.3 * Math.sin(t * 2.0), 3) });
  return s;
}

function drawHut(t) {
  let s = '';
  s += path('M 418 521 L 418 474 L 496 471 L 496 521 Z', { fill: '#151430', stroke: '#3b3259', 'stroke-width': 2 });
  s += path('M 404 477 L 456 447 L 508 473 L 497 483 L 418 483 Z', { fill: '#241e45', stroke: '#6b527c', 'stroke-width': 2, 'stroke-linejoin': 'round' });
  s += path('M 452 452 L 500 474', { fill: 'none', stroke: '#ffc495', 'stroke-width': 2, opacity: 0.52 });
  s += rect(470, 438, 7, 26, { fill: '#13122c', stroke: '#3d335f', 'stroke-width': 1.2 });
  // warm window
  s += ellipse(452, 496, 58, 46, { fill: 'url(#sig-glow-amber)', opacity: 0.5, style: 'mix-blend-mode:screen' });
  s += rect(438, 486, 28, 21, { rx: 2, fill: '#ffd38a', stroke: '#5a3a28', 'stroke-width': 2 });
  s += line(452, 486, 452, 507, { stroke: '#5a3a28', 'stroke-width': 1.7 }) + line(438, 496.5, 466, 496.5, { stroke: '#5a3a28', 'stroke-width': 1.7 });
  // vent / door
  s += rect(424, 490, 9, 31, { fill: '#0c0b22', stroke: '#2e2850', 'stroke-width': 1.2 });
  s += circle(431, 505, 1.4, { fill: '#ffcf9a', opacity: 0.8 });
  // cables to the dish
  s += path('M 418 476 C 376 474 340 462 300 446', { fill: 'none', stroke: '#262144', 'stroke-width': 1.4, opacity: 0.7 });
  s += path('M 496 474 C 430 486 360 472 312 450', { fill: 'none', stroke: '#221e3e', 'stroke-width': 1.2, opacity: 0.55 });
  return s;
}

function drawHeadland(t) {
  let s = '';
  // headland body
  s += path('M -100 800 L -100 566 L 10 542 C 60 532 130 523 190 519 C 250 515 330 512 400 514 C 440 515 466 517 484 520 C 516 523 552 526 580 532 C 598 537 610 543 618 547 C 636 552 650 556 666 582 C 678 602 684 628 690 652 C 700 690 710 740 718 800 Z', { fill: 'url(#sig-hill)' });
  // sun-warmed ridge line
  s += path('M 400 514 C 440 515 466 517 484 520 C 516 523 552 526 580 532 C 598 537 610 543 618 547 C 636 552 650 556 666 582', { fill: 'none', stroke: '#ffbe92', 'stroke-width': 2.6, 'stroke-linecap': 'round', opacity: 0.48 });
  s += path('M -100 566 L 10 542 C 60 532 130 523 190 519 C 250 515 330 512 400 514', { fill: 'none', stroke: '#8a6fa0', 'stroke-width': 1.6, 'stroke-linecap': 'round', opacity: 0.28 });
  // rock facets
  s += path('M 560 562 L 612 550 L 640 598 L 580 640 Z', { fill: '#1b1738', opacity: 0.65 });
  s += path('M 500 574 L 560 562 L 580 642 L 516 676 Z', { fill: '#141230', opacity: 0.55 });
  s += path('M 632 594 L 668 584 L 692 660 L 644 690 Z', { fill: '#0f0e28', opacity: 0.65 });
  s += path('M 590 638 C 620 660 650 700 666 762 L 590 762 Z', { fill: '#09091c', opacity: 0.5 });

  // thin mist / spray where sea meets the cliff
  s += ellipse(672, 630, 74, 26, { fill: '#ffd7bd', opacity: 0.18, filter: 'url(#sig-blur-soft)' });
  s += ellipse(610, 670, 90, 22, { fill: '#f4b6b0', opacity: 0.13, filter: 'url(#sig-blur-soft)' });
  // lapping foam at the cliff foot
  for (const f0 of FOAM) {
    const yy = 612 + f0.u * 96;
    const xx = 662 + f0.u * 34 + Math.sin(t * f0.sp + f0.ph) * 12;
    const op = 0.1 + 0.24 * Math.abs(Math.sin(t * f0.sp * 1.2 + f0.ph));
    s += ellipse(xx, yy, f0.w * (0.6 + 0.4 * Math.sin(t * 0.8 + f0.ph)), 2.2, { fill: '#ffe9dc', opacity: f(op, 3) });
  }

  // grass behind objects
  for (const b of GRASS) {
    if (b.x > 392 && b.x < 520) continue;
    const by = hillY(b.x) + 2;
    const sway = Math.sin(t * 1.9 + b.x * 0.06 + b.ph) * 4 + 3.5;
    const tx = b.x + b.lean + sway, ty = by - b.h;
    s += path(`M ${f(b.x)} ${f(by)} Q ${f(b.x + sway * 0.3)} ${f(by - b.h * 0.6)} ${f(tx)} ${f(ty)}`, { fill: 'none', stroke: b.warm ? '#e5a071' : '#0b0a1e', 'stroke-width': f(b.w, 2), 'stroke-linecap': 'round', opacity: b.warm ? 0.55 : 0.95 });
  }

  // relay hardware
  s += drawMast(t);
  s += drawDish();
  s += drawHut(t);

  // small operator silhouette watching the sunrise (long coat, headphones, scarf in the wind)
  const ox = 556, foot = hillY(ox) + 1;
  const sway = Math.sin(t * 1.3) * 1.0;
  const s2 = Math.sin(t * 3.1) * 3.4 + Math.sin(t * 5.3 + 1.2) * 1.5;
  const rim = '#ffc697';
  s += ellipse(ox + 3, foot + 1, 21, 3.6, { fill: '#050512', opacity: 0.55 });
  // boots (toes toward the sunrise)
  s += path(`M ${ox - 9} ${foot} L ${ox - 8} ${foot - 27} L ${ox - 2} ${foot - 27} L ${ox - 1} ${foot - 5} L ${ox + 2} ${foot - 1.5} L ${ox + 2} ${foot} Z`, { fill: '#080816' });
  s += path(`M ${ox + 2} ${foot} L ${ox + 3} ${foot - 27} L ${ox + 9} ${foot - 27} L ${ox + 9} ${foot - 5} L ${ox + 13} ${foot - 1.5} L ${ox + 13} ${foot} Z`, { fill: '#0b0b1c' });
  // long coat: shoulders -> flaring, wind-nudged hem
  s += path(`M ${ox - 10} ${foot - 62} C ${ox - 15} ${foot - 52} ${ox - 17} ${foot - 40} ${ox - 18 - sway} ${foot - 27} C ${ox - 10} ${foot - 25} ${ox + 8} ${foot - 25} ${ox + 17 - sway} ${foot - 28} C ${ox + 15} ${foot - 42} ${ox + 12} ${foot - 54} ${ox + 9} ${foot - 62} C ${ox + 5} ${foot - 68} ${ox - 5} ${foot - 68} ${ox - 10} ${foot - 62} Z`, { fill: '#0a0a1e' });
  // warm rim light on the sunrise side + arm seam and hand
  s += path(`M ${ox + 9} ${foot - 62} C ${ox + 12} ${foot - 54} ${ox + 15} ${foot - 42} ${ox + 17 - sway} ${foot - 28}`, { fill: 'none', stroke: rim, 'stroke-width': 2.2, 'stroke-linecap': 'round', opacity: 0.6 });
  s += path(`M ${ox + 3} ${foot - 58} C ${ox + 6} ${foot - 49} ${ox + 7} ${foot - 41} ${ox + 5} ${foot - 34}`, { fill: 'none', stroke: '#1e1e42', 'stroke-width': 1.8, 'stroke-linecap': 'round', opacity: 0.75 });
  s += ellipse(ox + 5.4, foot - 31.5, 3.2, 4.4, { fill: '#0e0e24', stroke: rim, 'stroke-width': 0.8, 'stroke-opacity': 0.35 });
  // satchel on the back
  s += rect(ox - 19, foot - 51, 9, 15, { rx: 3, fill: '#0c0c22', stroke: '#25234a', 'stroke-width': 1 });
  // scarf tail streaming left off the back of the neck
  const tail = `M ${ox - 7} ${foot - 62} C ${ox - 15} ${foot - 61 + s2 * 0.6} ${ox - 23} ${foot - 65 - s2} ${ox - 31} ${foot - 62 + s2 * 0.8} C ${ox - 36} ${foot - 60 + s2 * 0.5} ${ox - 38} ${foot - 63 - s2 * 0.4} ${ox - 41} ${foot - 62.5 + s2 * 0.7}`;
  s += path(tail, { fill: 'none', stroke: '#3b3a68', 'stroke-width': 3.8, 'stroke-linecap': 'round' });
  s += path(tail, { fill: 'none', stroke: rim, 'stroke-width': 1.1, 'stroke-linecap': 'round', opacity: 0.42 });
  // scarf wrap at the collar
  s += path(`M ${ox - 9} ${foot - 62} Q ${ox} ${foot - 58.5} ${ox + 9} ${foot - 62} L ${ox + 8} ${foot - 66} Q ${ox} ${foot - 63} ${ox - 8} ${foot - 66} Z`, { fill: '#26254c' });
  // neck + head
  s += rect(ox - 2.6, foot - 72, 5.2, 8, { fill: '#0c0c22' });
  s += ellipse(ox + 0.8, foot - 78.5, 7.6, 8.8, { fill: '#0b0b20' });
  s += path(`M ${ox - 6} ${foot - 82} C ${ox - 9} ${foot - 89} ${ox - 2} ${foot - 92} ${ox + 3} ${foot - 89} C ${ox + 5} ${foot - 87} ${ox + 5} ${foot - 84} ${ox + 4} ${foot - 82} Z`, { fill: '#11112a' });
  s += path(`M ${ox + 5.4} ${foot - 86} C ${ox + 8.5} ${foot - 83} ${ox + 8.8} ${foot - 76} ${ox + 5} ${foot - 71}`, { fill: 'none', stroke: rim, 'stroke-width': 1.8, 'stroke-linecap': 'round', opacity: 0.65 });
  // headphones
  s += path(`M ${ox - 6} ${foot - 79} C ${ox - 5} ${foot - 90} ${ox + 6} ${foot - 90} ${ox + 7} ${foot - 79}`, { fill: 'none', stroke: '#0d0d26', 'stroke-width': 2.6, 'stroke-linecap': 'round' });
  s += rect(ox - 8.6, foot - 82, 4.6, 8.4, { rx: 2, fill: '#1c1a3c', stroke: rim, 'stroke-width': 0.7, 'stroke-opacity': 0.35 });
  s += circle(ox - 6.3, foot - 77.8, 0.9, { fill: '#ffcf9d', opacity: 0.8 });
  // foreground grass around the figure
  for (let k = 0; k < 10; k++) {
    const bx = 514 + k * 11, by = hillY(bx) + 4, hh = 9 + hash(k * 4.1) * 9;
    const sw = Math.sin(t * 1.9 + k * 0.8) * 3 + 3;
    s += path(`M ${f(bx)} ${f(by)} Q ${f(bx + sw * 0.3)} ${f(by - hh * 0.6)} ${f(bx + sw)} ${f(by - hh)}`, { fill: 'none', stroke: k % 3 === 0 ? '#e5a071' : '#0b0a1e', 'stroke-width': 1.8, 'stroke-linecap': 'round', opacity: k % 3 === 0 ? 0.5 : 0.95 });
  }
  return s;
}

function endTitle(t) {
  const a = smoothstep(3.75, 4.5, t);
  if (a <= 0.005) return '';
  const rise = (1 - ease('outCubic', clamp((t - 3.75) / 1.3))) * 18;
  const sp = lerp(24, 30, ease('outCubic', clamp((t - 3.75) / 2.6)));
  const tx = 640 + sp * 0.5;
  let inner = '';
  // overline
  inner += line(440, 118, 514, 118, { stroke: '#f2d5a2', 'stroke-width': 1.4, opacity: 0.62 });
  inner += line(766, 118, 840, 118, { stroke: '#f2d5a2', 'stroke-width': 1.4, opacity: 0.62 });
  inner += text(645, 122.5, 'LUMEN PRESENTS', { 'font-family': "'Lato', 'DejaVu Sans', sans-serif", 'font-size': 12.5, 'font-weight': 600, 'letter-spacing': 7.5, 'text-anchor': 'middle', fill: '#f8e7c6', opacity: 0.92 });
  // title halo + crisp gold
  inner += text(tx, 219, 'SIGNAL', { 'font-family': "'C059', 'Liberation Serif', serif", 'font-size': 94, 'font-weight': 700, 'letter-spacing': sp, 'text-anchor': 'middle', fill: '#ffc87a', opacity: 0.42, filter: 'url(#sig-blur-soft)' });
  inner += text(tx, 219, 'SIGNAL', { 'font-family': "'C059', 'Liberation Serif', serif", 'font-size': 94, 'font-weight': 700, 'letter-spacing': sp, 'text-anchor': 'middle', fill: 'url(#sig-title-gold)', filter: 'url(#sig-title-shadow)' });
  // divider
  inner += line(548, 248, 618, 248, { stroke: '#f2d19b', 'stroke-width': 1.4, opacity: 0.66 });
  inner += line(662, 248, 732, 248, { stroke: '#f2d19b', 'stroke-width': 1.4, opacity: 0.66 });
  inner += star4(640, 248, 10, 0, '#ffe5b4', 0.96);
  inner += circle(619, 248, 2, { fill: '#ffe5b4', opacity: 0.8 }) + circle(661, 248, 2, { fill: '#ffe5b4', opacity: 0.8 });
  // tagline
  inner += text(643.5, 286, 'A CODE-MADE SHORT FILM', { 'font-family': "'Lato', 'DejaVu Sans', sans-serif", 'font-size': 14, 'font-weight': 600, 'letter-spacing': 5.6, 'text-anchor': 'middle', fill: '#f8ecd8', opacity: 0.95, filter: 'url(#sig-title-shadow)' });
  return g(`translate(0 ${f(rise, 2)})`, inner, { opacity: f(a, 3) });
}

export function dawnDish(ctx) {
  const { t, dur, W, H } = ctx;
  const rise = ease('outSine', clamp(t / 6.8));
  const sunY = lerp(500, 448, rise);
  const sunGlow = 0.72 + 0.28 * ease('outCubic', clamp(t / 5.2));

  let w = '';
  // sky
  w += rect(-120, -120, W + 240, H + 240, { fill: 'url(#sig-sky-dawn)' });
  // fading stars
  const starA = (1 - smoothstep(0, 4.4, t)) * 0.62 + 0.08;
  for (const st of STARS) {
    const tw = 0.55 + 0.45 * Math.sin(t * (0.6 + st.base) + st.ph);
    w += circle(st.x, st.y, st.r, { fill: st.warm ? '#ffeacb' : '#dbe9ff', opacity: f(clamp(starA * st.base * tw, 0, 1), 3) });
  }
  // sun bloom + disc
  w += ellipse(SUN_X, sunY, 340, 300, { fill: 'url(#sig-glow-amber)', opacity: f(0.62 * sunGlow, 3), style: 'mix-blend-mode:screen' });
  w += ellipse(SUN_X, sunY, 150, 140, { fill: 'url(#sig-glow-warm)', opacity: f(0.85 * sunGlow, 3) });
  w += circle(SUN_X, sunY, SUN_R, { fill: '#fff4cf', opacity: 0.97 });
  w += circle(SUN_X, sunY, SUN_R * 0.82, { fill: '#fffbe9', opacity: 0.9 });
  // sun rays (behind clouds)
  w += sunRays(t, SUN_X, sunY, sunY);
  // warm horizon belt
  w += ellipse(SUN_X, HORIZON - 10, 420, 74, { fill: '#ffd7a0', opacity: f(0.32 * sunGlow, 3), filter: 'url(#sig-blur-big)' });

  // clouds + birds
  w += dawnClouds(t, W, SUN_X, sunY);
  w += birds(t);

  // sea (covers the bottom of the sun below the horizon)
  w += sea(t, W, H, sunY, sunGlow);

  // headland and station
  w += drawHeadland(t);
  // warm colour bloom from the sunrise side, subtle film grade
  w += ellipse(SUN_X, sunY + 10, 520, 360, { fill: 'url(#sig-glow-warm)', opacity: 0.28, style: 'mix-blend-mode:screen' });
  w += rect(-120, -120, W + 240, H + 240, { fill: '#ff9f73', opacity: 0.045, style: 'mix-blend-mode:soft-light' });
  // tiny drifting motes / spray in the dawn air
  for (let i = 0; i < 14; i++) {
    const px = 640 + ((hash(i * 3.3 + 1.4) * 560 + t * (5 + hash(i) * 7)) % 560);
    const py = 320 + ((hash(i * 6.1 + 0.7) * 260 - t * (2 + hash(i * 1.7) * 3)) % 260 + 260) % 260;
    const tw = 0.4 + 0.6 * Math.sin(t * (0.7 + hash(i * 2.3) * 0.6) + i * 1.9) ** 2;
    w += circle(px, py, 0.9 + hash(i * 2.2) * 1.5, { fill: '#fff2d8', opacity: f(0.22 * tw, 3) });
  }

  // gentle camera drift; title stays fixed on the frame
  const push = ease('inOutSine', clamp(t / dur));
  let out = camLocal(w, { W, H, cx: 640 - 8 * push, cy: 360 - 10 * push, zoom: 1.02 + 0.035 * push, t, seed: 11 });
  out += endTitle(t);
  out += fadeOverlay(t, dur, 0.72, 0.5, W, H);
  return out;
}
