// Shot 3 — "antennaField": storm night on the headland, the relay mast and dish firing
// luminous signal rings while the operator raises a handheld radio to answer.
import {
  TAU, clamp, lerp, smoothstep, window01, pulse, ease, f,
  circle, ellipse, rect, path, line, polygon, g, text, hash, noise1, seededArray, strikeCurve, mulberry32,
} from '../../../lumen/core/svg.js';
import { speechAt, fadeOverlay, camLocal, stormClouds, rainLayer, lightning, stormSea, softGlow } from './common.js';

const FEED = { x: 747, y: 282 };
const PULSES = [
  { at: 0.22, strength: 1.0, color: '#ffc46b' }, // the thirty-year signal arrives
  { at: 5.55, strength: 0.85, color: '#8ff0df' }, // the operator answers
  { at: 6.85, strength: 0.42, color: '#ffc46b' },
];

const RIDGE = [[-90, 742], [-20, 690], [40, 658], [100, 634], [160, 618], [205, 612], [255, 614], [305, 626], [360, 648], [414, 672], [466, 698], [520, 738], [580, 790]];
function ridgeY(x) {
  if (x <= RIDGE[0][0]) return RIDGE[0][1];
  for (let i = 0; i < RIDGE.length - 1; i++) {
    const a = RIDGE[i], b = RIDGE[i + 1];
    if (x <= b[0]) return lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]));
  }
  return RIDGE[RIDGE.length - 1][1];
}

const GRASS = seededArray(9123, 48, (r) => ({
  x: -10 + r() * 520, h: 9 + r() * 22, lean: (r() - 0.5) * 10, ph: r() * TAU, w: 1.5 + r() * 1.6, warm: r() > 0.7,
}));

function grassLine(t, warmBoost = 0) {
  let s = '';
  for (const b of GRASS) {
    const by = ridgeY(b.x) + 2;
    const sway = Math.sin(t * 2.6 + b.x * 0.045 + b.ph) * (4 + b.h * 0.24) + 5;
    const tx = b.x + b.lean + sway;
    const ty = by - b.h;
    s += path(`M ${f(b.x)} ${f(by)} Q ${f(b.x + sway * 0.25)} ${f(by - b.h * 0.6)} ${f(tx)} ${f(ty)}`, {
      fill: 'none', stroke: b.warm ? '#a06a40' : '#040a13', 'stroke-width': f(b.w, 2), 'stroke-linecap': 'round', opacity: b.warm ? f(0.38 + warmBoost, 3) : 0.95,
    });
  }
  return s;
}

function signalRings(t) {
  let s = '';
  for (const ev of PULSES) {
    for (let q = 0; q < 3; q++) {
      const dt = t - ev.at - q * 0.24;
      if (dt <= 0 || dt >= 2.8) continue;
      const u = dt / 2.8;
      const r = 24 + u * 560;
      const op = Math.pow(1 - u, 1.8) * ev.strength * (q === 0 ? 0.82 : q === 1 ? 0.5 : 0.3);
      if (op < 0.015) continue;
      s += circle(FEED.x, FEED.y, r, { fill: 'none', stroke: ev.color, 'stroke-width': f(8 - 4 * u, 2), opacity: f(op * 0.24, 3), filter: 'url(#sig-blur-tiny)' });
      s += circle(FEED.x, FEED.y, r, { fill: 'none', stroke: ev.color, 'stroke-width': f(3 - 1.4 * u, 2), opacity: f(op, 3) });
    }
  }
  return s;
}

function drawLatticeMast() {
  const top = 126, base = 520, topHw = 4, botHw = 24;
  let s = '';
  // guy wires
  s += line(903, 160, 762, 518, { stroke: '#294463', 'stroke-width': 1.3, opacity: 0.55 });
  s += line(907, 160, 1052, 514, { stroke: '#294463', 'stroke-width': 1.3, opacity: 0.55 });
  s += line(905, 250, 695, 520, { stroke: '#1c3049', 'stroke-width': 1, opacity: 0.4 });
  // legs
  s += line(905 - botHw, base, 905 - topHw, top, { stroke: '#091320', 'stroke-width': 4.6, 'stroke-linecap': 'round' });
  s += line(905 + botHw, base, 905 + topHw, top, { stroke: '#091320', 'stroke-width': 4.6, 'stroke-linecap': 'round' });
  s += line(905 + botHw - 1.5, base, 905 + topHw - 1, top + 2, { stroke: '#3b5f84', 'stroke-width': 1.3, opacity: 0.5 });
  // lattice X braces
  const levels = 11;
  for (let i = 0; i < levels; i++) {
    const u0 = i / levels, u1 = (i + 1) / levels;
    const y0 = lerp(base, top, u0), y1 = lerp(base, top, u1);
    const w0 = lerp(botHw, topHw, u0), w1 = lerp(botHw, topHw, u1);
    if (i % 2 === 0) s += line(905 - w0, y0, 905 + w1, y1, { stroke: '#0b1727', 'stroke-width': 2.4 });
    else s += line(905 + w0, y0, 905 - w1, y1, { stroke: '#0b1727', 'stroke-width': 2.4 });
    s += line(905 - w1, y1, 905 + w1, y1, { stroke: '#0b1727', 'stroke-width': 2 });
  }
  // cross arms + dipoles
  s += line(859, 184, 951, 184, { stroke: '#0a1523', 'stroke-width': 4, 'stroke-linecap': 'round' });
  s += line(869, 230, 941, 230, { stroke: '#0a1523', 'stroke-width': 3.6, 'stroke-linecap': 'round' });
  s += line(850, 184, 850, 174, { stroke: '#162b42', 'stroke-width': 2.4, 'stroke-linecap': 'round' });
  s += line(960, 184, 960, 174, { stroke: '#162b42', 'stroke-width': 2.4, 'stroke-linecap': 'round' });
  s += line(866, 230, 866, 221, { stroke: '#162b42', 'stroke-width': 2.2, 'stroke-linecap': 'round' });
  s += line(944, 230, 944, 221, { stroke: '#162b42', 'stroke-width': 2.2, 'stroke-linecap': 'round' });
  // obliques to arm tips
  s += line(871, 184, 860, 164, { stroke: '#0a1523', 'stroke-width': 1.8 });
  s += line(939, 184, 950, 164, { stroke: '#0a1523', 'stroke-width': 1.8 });
  // top spike
  s += line(905, 128, 905, 88, { stroke: '#0a1523', 'stroke-width': 2.6, 'stroke-linecap': 'round' });
  s += line(899, 104, 911, 104, { stroke: '#0a1523', 'stroke-width': 2 });
  return s;
}

function drawDish(t, glow) {
  let s = '';
  // bracket arm from mast
  s += path('M 901 332 L 848 320', { fill: 'none', stroke: '#0c1829', 'stroke-width': 9, 'stroke-linecap': 'round' });
  s += path('M 899 329 L 850 318', { fill: 'none', stroke: '#456687', 'stroke-width': 1.6, 'stroke-linecap': 'round', opacity: 0.55 });
  s += circle(896, 332, 6.5, { fill: '#122238', stroke: '#37546f', 'stroke-width': 1.4 });
  // dish (tilted up-left)
  let d = '';
  d += ellipse(0, 0, 76, 102, { fill: 'url(#sig-dish-night)', stroke: '#4f7192', 'stroke-width': 2.2 });
  d += ellipse(0, 0, 58, 80, { fill: '#08121f', stroke: '#2c4864', 'stroke-width': 1.4 });
  d += ellipse(0, 0, 39, 56, { fill: '#0c1a2c', stroke: '#1e3850', 'stroke-width': 1 });
  for (let k = 0; k < 6; k++) {
    const a = (k * 60 * Math.PI) / 180;
    d += line(Math.cos(a) * 12, Math.sin(a) * 16, Math.cos(a) * 56, Math.sin(a) * 79, { stroke: '#365575', 'stroke-width': 1.1, opacity: 0.45 });
  }
  d += ellipse(0, 0, 12, 16, { fill: '#152840', stroke: '#3e5d7c', 'stroke-width': 1.2 });
  // rim highlight on the sky-facing side
  d += path('M -45 -78 Q -75 -42 -75 2 Q -74 44 -48 78', { fill: 'none', stroke: '#a9d1f2', 'stroke-width': 2.6, 'stroke-linecap': 'round', opacity: 0.58 });
  // feed arm + receiver
  d += line(10, 26, -82, 2, { stroke: '#31506e', 'stroke-width': 4, 'stroke-linecap': 'round' });
  d += line(-70, -32, -84, -1, { stroke: '#3f6082', 'stroke-width': 1.8, opacity: 0.8 });
  d += line(-70, 32, -84, -1, { stroke: '#3f6082', 'stroke-width': 1.8, opacity: 0.8 });
  d += circle(-84, 0, 7, { fill: '#1a2f47', stroke: '#7ea6c8', 'stroke-width': 1.4 });
  d += ellipse(-84, 0, 18, 18, { fill: 'url(#sig-glow-amber)', opacity: f(clamp(glow, 0, 1), 3) });
  d += circle(-84, 0, 3.6, { fill: '#ffe2a8', opacity: f(clamp(0.55 + glow * 0.45, 0, 1), 3) });
  s += g('translate(824 316) rotate(24)', d);
  return s;
}

function drawStation(t, voiceAmp) {
  let s = '';
  // signal rings (behind station silhouette)
  s += signalRings(t);
  // warm hut window glow onto air
  s += softGlow(646, 492, 120, 86, 'url(#sig-glow-amber)', 0.5, 'mix-blend-mode:screen');
  // hut
  s += path('M 592 520 L 592 470 L 690 466 L 690 520 Z', { fill: '#0b1626', stroke: '#223a54', 'stroke-width': 2 });
  s += path('M 580 472 L 640 442 L 704 468 L 692 478 L 592 480 Z', { fill: '#15263e', stroke: '#35567a', 'stroke-width': 2, 'stroke-linejoin': 'round' });
  s += path('M 594 472 L 640 448 L 692 468', { fill: 'none', stroke: '#7fa7cc', 'stroke-width': 1.4, opacity: 0.35 });
  s += rect(658, 434, 8, 32, { fill: '#08111e', stroke: '#2b4662', 'stroke-width': 1.4 });
  s += rect(604, 488, 18, 32, { fill: '#050c15', stroke: '#1d3248', 'stroke-width': 1.2 });
  s += circle(617, 504, 1.6, { fill: '#ffc46b', opacity: 0.8 });
  // lit window
  s += rect(634, 483, 30, 23, { rx: 2, fill: '#ffd07a', stroke: '#4e3824', 'stroke-width': 2 });
  s += line(649, 483, 649, 506, { stroke: '#4e3824', 'stroke-width': 1.8 }) + line(634, 494.5, 664, 494.5, { stroke: '#4e3824', 'stroke-width': 1.8 });
  s += ellipse(649, 494, 43, 34, { fill: 'url(#sig-glow-amber)', opacity: 0.55, style: 'mix-blend-mode:screen' });
  // small sign
  s += rect(600, 476, 28, 9, { rx: 1.5, fill: '#0a1522', stroke: '#314e6b', 'stroke-width': 0.8 });
  s += text(614, 483, 'RS-9', { 'font-family': "'DejaVu Sans Mono', monospace", 'font-size': 5.6, 'text-anchor': 'middle', fill: '#ffd18c', opacity: 0.85 });
  // generator box beside hut
  s += rect(696, 496, 34, 24, { rx: 3, fill: '#0a1524', stroke: '#263f59', 'stroke-width': 1.6 });
  for (let k = 0; k < 4; k++) s += line(702 + k * 7, 501, 702 + k * 7, 514, { stroke: '#2a425b', 'stroke-width': 1.4, opacity: 0.7 });
  s += circle(724, 500, 2, { fill: '#7fe3d4', opacity: f(0.5 + 0.5 * Math.sin(t * 4.2), 3) });

  // secondary slim mast (right)
  s += line(1112, 510, 1112, 262, { stroke: '#0a1524', 'stroke-width': 3.2, 'stroke-linecap': 'round' });
  for (const [yy, hw] of [[300, 22], [336, 16], [372, 12]]) {
    s += line(1112 - hw, yy, 1112 + hw, yy, { stroke: '#0a1524', 'stroke-width': 2.4, 'stroke-linecap': 'round' });
    s += line(1112 - hw, yy, 1112 - hw, yy - 8, { stroke: '#18304a', 'stroke-width': 1.8 });
    s += line(1112 + hw, yy, 1112 + hw, yy - 8, { stroke: '#18304a', 'stroke-width': 1.8 });
  }
  s += line(1112, 264, 1112, 242, { stroke: '#0a1524', 'stroke-width': 2 });
  s += circle(1112, 240, 2.8, { fill: '#ff6a5a', opacity: 0.85 });

  // main lattice mast
  s += drawLatticeMast();
  // dish
  const glow = 0.5 + 0.28 * Math.sin(t * 3.2) + 0.35 * clamp(voiceAmp, 0, 1);
  s += drawDish(t, glow);
  // beacon
  const blink = 0.55 + 0.45 * Math.sin(t * 2.7);
  s += ellipse(905, 86, 38, 38, { fill: 'url(#sig-glow-red)', opacity: f(0.55 + 0.35 * blink, 3) });
  s += circle(905, 86, 5.6, { fill: '#ff6a5a', opacity: f(0.75 + 0.25 * blink, 3) });
  s += circle(903.6, 84.4, 1.8, { fill: '#ffd7c8', opacity: 0.85 });
  // ground glow at hut base
  s += ellipse(646, 523, 100, 12, { fill: 'url(#sig-glow-amber)', opacity: 0.4 });
  // foreground rock / plateau edge highlights
  s += path('M 628 538 C 668 514 728 518 790 516 L 1100 508 C 1170 504 1230 496 1340 490', { fill: 'none', stroke: '#5b83ab', 'stroke-width': 2, opacity: 0.3 });
  return s;
}

function drawCliff() {
  let s = '';
  s += path('M 470 790 L 520 700 C 550 636 580 570 628 538 C 668 514 728 518 790 516 L 1100 508 C 1170 504 1230 496 1340 490 L 1340 800 Z', { fill: 'url(#sig-cliff)' });
  // lit top plane
  s += path('M 628 538 C 668 514 728 518 790 516 L 1100 508 C 1170 504 1230 496 1340 490 L 1340 526 L 1110 536 L 800 552 C 730 552 672 548 632 556 Z', { fill: '#1a2e4a', opacity: 0.55 });
  // rock facets
  s += path('M 600 596 L 668 560 L 702 616 L 646 672 Z', { fill: '#0a1526', opacity: 0.7 });
  s += path('M 720 566 L 812 552 L 844 620 L 760 672 Z', { fill: '#091322', opacity: 0.6 });
  s += path('M 870 548 L 980 540 L 1010 616 L 906 684 Z', { fill: '#08111f', opacity: 0.62 });
  s += path('M 1050 534 L 1180 522 L 1240 610 L 1120 680 Z', { fill: '#07101c', opacity: 0.62 });
  s += path('M 560 630 L 620 602 L 640 700 L 560 760 Z', { fill: '#060e1a', opacity: 0.55 });
  // strata lines
  for (let k = 0; k < 5; k++) {
    const yy = 596 + k * 34;
    s += path(`M ${540 + k * 30} ${yy} C ${700 + k * 28} ${yy - 12} ${940 + k * 20} ${yy - 18} ${1280} ${yy - 26}`, { fill: 'none', stroke: '#2b4668', 'stroke-width': 1.2, opacity: 0.22 });
  }
  return s;
}

function drawOperator(t) {
  const ox = 205, foot = 612;
  const raise = smoothstep(5.02, 5.52, t) * (1 - smoothstep(7.16, 7.8, t));
  const sway = Math.sin(t * 1.9) * 1.4;
  let s = '';
  // soft contact shadow on ridge
  s += ellipse(ox + 4, foot + 2, 54, 9, { fill: '#02060c', opacity: 0.65 });
  // backpack/bag
  s += rect(ox - 42, foot - 126, 30, 72, { rx: 10, fill: '#081521', stroke: '#1d3349', 'stroke-width': 1.5 });
  s += line(ox - 34, foot - 122, ox - 34, foot - 60, { stroke: '#284763', 'stroke-width': 1.4, opacity: 0.5 });
  // long coat silhouette
  s += path(`M ${ox - 33 + sway} ${foot} C ${ox - 32} ${foot - 52} ${ox - 27} ${foot - 96} ${ox - 19} ${foot - 122} C ${ox - 15} ${foot - 138} ${ox - 8} ${foot - 146} ${ox} ${foot - 150} C ${ox + 9} ${foot - 146} ${ox + 16} ${foot - 138} ${ox + 20} ${foot - 122} C ${ox + 28} ${foot - 96} ${ox + 33} ${foot - 52} ${ox + 35} ${foot} Z`, { fill: '#06101b' });
  // warm and cold rim lights on the coat
  s += path(`M ${ox + 20} ${foot - 122} C ${ox + 28} ${foot - 96} ${ox + 33} ${foot - 52} ${ox + 35} ${foot}`, { fill: 'none', stroke: '#ffc27a', 'stroke-width': 3, 'stroke-linecap': 'round', opacity: 0.38 });
  s += path(`M ${ox - 19} ${foot - 122} C ${ox - 27} ${foot - 96} ${ox - 32} ${foot - 52} ${ox - 33} ${foot}`, { fill: 'none', stroke: '#8fc8ff', 'stroke-width': 2.4, 'stroke-linecap': 'round', opacity: 0.3 });
  // collar / scarf
  s += path(`M ${ox - 19} ${foot - 146} Q ${ox} ${foot - 134} ${ox + 19} ${foot - 146} L ${ox + 21} ${foot - 132} Q ${ox} ${foot - 120} ${ox - 21} ${foot - 132} Z`, { fill: '#12323b' });
  // head from behind + headphones
  s += circle(ox, foot - 168, 22, { fill: '#07111b' });
  s += path(`M ${ox - 21} ${foot - 170} C ${ox - 20} ${foot - 196} ${ox + 20} ${foot - 196} ${ox + 21} ${foot - 170}`, { fill: 'none', stroke: '#08131e', 'stroke-width': 7, 'stroke-linecap': 'round' });
  s += path(`M ${ox - 18} ${foot - 176} C ${ox - 16} ${foot - 192} ${ox + 16} ${foot - 192} ${ox + 18} ${foot - 176}`, { fill: 'none', stroke: '#42617c', 'stroke-width': 1.4, 'stroke-linecap': 'round', opacity: 0.45 });
  s += rect(ox - 25, foot - 178, 10, 22, { rx: 5, fill: '#0c1a28', stroke: '#2e4a63', 'stroke-width': 1.2 });
  s += rect(ox + 15, foot - 178, 10, 22, { rx: 5, fill: '#0c1a28', stroke: '#2e4a63', 'stroke-width': 1.2 });
  s += circle(ox + 22, foot - 168, 1.6, { fill: '#ffc46b', opacity: 0.8 });
  // right arm raising handheld radio
  const restX = ox + 30, restY = foot - 72;
  const upX = ox + 19, upY = foot - 150;
  const hx = lerp(restX, upX, raise), hy = lerp(restY, upY, raise);
  const ex = lerp(ox + 44, ox + 43, raise), ey = lerp(foot - 104, foot - 122, raise);
  s += path(`M ${ox + 16} ${foot - 128} Q ${f(ex)} ${f(ey)} ${f(hx)} ${f(hy)}`, { fill: 'none', stroke: '#0a1c29', 'stroke-width': 17, 'stroke-linecap': 'round' });
  s += path(`M ${ox + 16} ${foot - 128} Q ${f(ex)} ${f(ey)} ${f(hx)} ${f(hy)}`, { fill: 'none', stroke: '#2d506e', 'stroke-width': 2.2, 'stroke-linecap': 'round', opacity: 0.5, transform: 'translate(3 -1)' });
  // hand
  s += ellipse(hx + 2, hy, 8, 7, { fill: '#0a1724', stroke: '#3b5b78', 'stroke-width': 1.2 });
  if (raise > 0.04) {
    const rx = hx + 4, ry = hy - 6;
    const radio = rect(-5, -16, 10, 27, { rx: 2.5, fill: '#0b1725', stroke: '#3d5d7b', 'stroke-width': 1.3 }) +
      line(2, -16, 4, -28, { stroke: '#1c3249', 'stroke-width': 1.8, 'stroke-linecap': 'round' }) +
      circle(0, -9, 1.8, { fill: '#7fe3d4', opacity: 0.9 });
    s += ellipse(rx, ry, 24, 24, { fill: 'url(#sig-glow-teal)', opacity: f(0.32 * raise, 3) });
    s += g(`translate(${f(rx)} ${f(ry)}) rotate(${f(lerp(12, -14, raise), 2)})`, radio, { opacity: f(raise, 3) });
  }
  // wisps of scarf tail blowing right
  const tail = Math.sin(t * 4.2) * 6;
  s += path(`M ${ox + 12} ${foot - 136} C ${ox + 34} ${foot - 134 + tail} ${ox + 48} ${foot - 126 - tail} ${ox + 64} ${foot - 132 + tail}`, { fill: 'none', stroke: '#143640', 'stroke-width': 6, 'stroke-linecap': 'round' });
  s += path(`M ${ox + 12} ${foot - 136} C ${ox + 34} ${foot - 134 + tail} ${ox + 48} ${foot - 126 - tail} ${ox + 64} ${foot - 132 + tail}`, { fill: 'none', stroke: '#ffc27a', 'stroke-width': 1.4, 'stroke-linecap': 'round', opacity: 0.3 });
  return s;
}

function drawRidge(t) {
  let s = '';
  s += path('M -90 800 L -90 742 L -20 690 C 20 668 62 648 100 634 C 126 624 144 620 160 618 C 176 613 190 611 205 612 C 224 610 240 612 255 614 C 274 618 290 622 305 626 C 326 634 344 642 360 648 C 380 658 398 666 414 672 C 434 682 452 690 466 698 C 488 712 504 724 520 738 C 540 758 560 778 580 800 Z', { fill: '#040a13' });
  // texture + subtle top rim
  s += path('M -90 742 L -20 690 C 20 668 62 648 100 634 C 126 624 144 620 160 618 C 176 613 190 611 205 612 C 224 610 240 612 255 614 C 274 618 290 622 305 626 C 326 634 344 642 360 648 C 380 658 398 666 414 672 C 434 682 452 690 466 698 C 488 712 504 724 520 738 C 540 758 560 778 580 800', { fill: 'none', stroke: '#4d7499', 'stroke-width': 1.8, opacity: 0.34 });
  s += path('M 40 676 C 120 656 210 646 300 660 C 360 670 420 696 474 728', { fill: 'none', stroke: '#1b3148', 'stroke-width': 1.4, opacity: 0.5 });
  s += path('M 90 700 C 170 678 250 676 330 694 C 380 706 420 726 448 746', { fill: 'none', stroke: '#13253a', 'stroke-width': 1.2, opacity: 0.5 });
  // small rocks
  s += path('M 60 680 L 88 660 L 112 666 L 122 684 Z', { fill: '#08121f' }) + path('M 314 650 L 340 640 L 360 654 L 352 668 Z', { fill: '#07101b' });
  s += grassLine(t);
  return s;
}

export function antennaField(ctx) {
  const { t, dur, W, H } = ctx;
  const distant = speechAt(ctx, 'distant');
  const voiceAmp = distant.talking ? distant.amp : 0;
  const strikes = [
    { at: 2.72, x: 270, seed: 5201, intensity: 1.0 },
    { at: 4.55, x: 986, seed: 5202, intensity: 0.9 },
  ];
  const flash = strikeCurve(t, strikes.map((s) => s.at), 0.95);

  let w = '';
  // sky
  w += rect(-100, -100, W + 200, H + 200, { fill: 'url(#sig-sky-storm)' });
  w += ellipse(640, 500, 760, 200, { fill: '#7d6a95', opacity: 0.16, filter: 'url(#sig-blur-big)' });
  // deep storm haze behind the cloud decks so gaps between blobs read as overcast,
  // not as sharp wedges of night sky
  w += ellipse(420, 200, 620, 210, { fill: '#0d1c38', opacity: 0.86, filter: 'url(#sig-blur-big)' });
  w += ellipse(960, 150, 520, 170, { fill: '#0b1830', opacity: 0.78, filter: 'url(#sig-blur-big)' });
  w += stormClouds(t, { W, opacity: 1, tint: flash });
  if (flash > 0.02) w += rect(-100, -100, W + 200, 540, { fill: '#9db9f0', opacity: f(flash * 0.09, 3), style: 'mix-blend-mode:screen' });
  // bolts
  w += lightning(t, strikes, { yTop: 18, yBot: 506, spread: 150, boltOpacity: 1 });
  // sea + distant islands
  w += stormSea(t, { horizon: 512, flash, W });
  w += path('M -80 520 C 10 504 76 488 150 490 C 226 492 286 504 366 522 L -80 522 Z', { fill: '#0e1a2e', opacity: 0.9 });
  w += path('M 1040 516 C 1110 502 1170 494 1240 496 C 1280 497 1320 504 1370 514 L 1370 522 L 1040 522 Z', { fill: '#0d182b', opacity: 0.85 });
  // distant rain veil
  w += rainLayer(t, { x0: 0, y0: 0, x1: W, y1: 560, count: 46, speed: 900, angle: -16, color: '#b7d4f4', opacity: 0.26, seed: 11, lenScale: 0.8 });

  // main cliff + relay station
  w += drawCliff();
  w += drawStation(t, voiceAmp);
  // sea mist along cliff foot
  w += ellipse(500, 640, 260, 60, { fill: '#7093bd', opacity: 0.14, filter: 'url(#sig-blur-big)' });
  w += ellipse(420, 560, 190, 34, { fill: '#93b4dc', opacity: 0.1, filter: 'url(#sig-blur-big)' });

  // foreground ridge, grass and operator
  w += drawRidge(t);
  w += drawOperator(t);
  // a few front grass blades overlapping the operator's feet
  for (let k = 0; k < 8; k++) {
    const bx = 154 + k * 13, by = ridgeY(bx) + 8, hh = 18 + hash(k * 3.3) * 14;
    const sw = Math.sin(t * 2.7 + k * 0.7) * 6 + 5;
    w += path(`M ${bx} ${f(by)} Q ${f(bx + sw * 0.3)} ${f(by - hh * 0.6)} ${f(bx + sw)} ${f(by - hh)}`, { fill: 'none', stroke: '#03080f', 'stroke-width': 2.6, 'stroke-linecap': 'round' });
  }

  // rain foreground
  w += rainLayer(t, { x0: -60, y0: -40, x1: W + 60, y1: H + 40, count: 62, speed: 1500, angle: -17, color: '#d7e9ff', opacity: 0.36, seed: 17, lenScale: 1.05 });
  w += rainLayer(t, { x0: -60, y0: -40, x1: W + 60, y1: H + 40, count: 26, speed: 2100, angle: -21, color: '#eef7ff', opacity: 0.28, seed: 23, lenScale: 1.25 });

  // lightning full-frame flash wash
  if (flash > 0.02) w += rect(-100, -100, W + 200, H + 200, { fill: '#a9c4ff', opacity: f(flash * 0.08, 3), style: 'mix-blend-mode:screen' });

  const push = ease('inOutSine', clamp(t / dur));
  const shake = flash * 7 + 0.7 + 0.5 * Math.sin(t * 1.1);
  let out = camLocal(w, { W, H, cx: 638 + 22 * push, cy: 358 - 6 * push, zoom: 1.025 + 0.05 * push, t, shake, seed: 7 });
  out += fadeOverlay(t, dur, 0.45, 0.38, W, H);
  return out;
}
