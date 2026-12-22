// Exterior tower gallery set for the storm climb sequence.
import {
  W, H, TAU, clamp, lerp, f, circle, ellipse, rect, path, line, g, lg, rg, clipPath, txy, noise1, hash, strikeCurve,
} from '../engine/core.js';
import { stormClouds, lightning, rain as rainFn, star4 } from './atmosphere.js';
import { stormCliff, stormSea } from './ocean.js';
import { drawLamp } from './lamp.js';
import { drawBeam } from './lighthouse.js';

export function galleryDefs() {
  return [
    lg('gal-roof', [[0, '#b34a45'], [0.45, '#82303c'], [1, '#421b2d']], { x1: 0.2, y1: 0, x2: 0.7, y2: 1 }),
    lg('gal-deck', [[0, '#1c344c'], [0.35, '#102236'], [1, '#060e1b']], { x1: 0, y1: 0, x2: 0, y2: 1 }),
    lg('gal-glass', [[0, '#39688c', 0.28], [0.5, '#132c45', 0.45], [1, '#07182b', 0.62]], { x1: 0, y1: 0, x2: 0.8, y2: 1 }),
    rg('gal-puddle-gold', [[0, '#ffe3a1', 0.55], [0.55, '#ffb85a', 0.16], [1, '#ffb85a', 0]]),
    rg('gal-puddle-cyan', [[0, '#9fdcff', 0.35], [0.55, '#4f8fd0', 0.12], [1, '#4f8fd0', 0]]),
  ].join('');
}

function railY(x, y0, y1, y2) {
  const t = x / W;
  return (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * y1 + t * t * y2;
}

export function windStreaks({ t = 0, intensity = 0, count = 14, color = '#d3ebff', opacity = 0.28 }) {
  if (intensity <= 0.01) return '';
  let s = '';
  for (let i = 0; i < count; i++) {
    const h1 = hash(i * 17.3 + 4);
    const h2 = hash(i * 5.9 + 11);
    const y0 = 180 + h1 * 760;
    const speed = 900 + h2 * 700;
    const x0 = ((t * speed + h1 * 2600) % 2500) - 400;
    const len = 160 + h2 * 260;
    const amp = 14 + h1 * 26;
    const yy = y0 + Math.sin(t * 3 + i) * 16;
    const d = `M ${f(x0)},${f(yy)} C ${f(x0 + len * 0.3)},${f(yy - amp)} ${f(x0 + len * 0.6)},${f(yy + amp)} ${f(x0 + len)},${f(yy - amp * 0.3)}`;
    s += path(d, { fill: 'none', stroke: color, 'stroke-width': 2 + h2 * 2.5, 'stroke-linecap': 'round', opacity: f(opacity * intensity * (0.4 + h2 * 0.6), 3) });
  }
  return s;
}

export function swirlLines({ x, y, t, radius = 120, intensity = 1, color = '#d7efff' }) {
  if (intensity <= 0.01) return '';
  let s = '';
  for (let i = 0; i < 5; i++) {
    const a0 = t * 6.5 + (i / 5) * TAU;
    const r = radius * (0.65 + 0.35 * Math.sin(t * 3 + i));
    const x1 = x + Math.cos(a0) * r;
    const y1 = y + Math.sin(a0) * r;
    const a1 = a0 + 1.3;
    const x2 = x + Math.cos(a1) * r * 1.15;
    const y2 = y + Math.sin(a1) * r * 1.15;
    const mx = x + Math.cos(a0 + 0.65) * r * 0.7;
    const my = y + Math.sin(a0 + 0.65) * r * 0.7;
    s += path(`M ${f(x1)},${f(y1)} Q ${f(mx)},${f(my)} ${f(x2)},${f(y2)}`, { fill: 'none', stroke: color, 'stroke-width': 3.2, 'stroke-linecap': 'round', opacity: f(0.42 * intensity, 3) });
  }
  return s;
}

// Draws sky, storm sea, the lantern-room facade, railing and deck.
export function galleryBackground({ t = 0, strikes = [], lampLit = 0, luma = 0, beamAngle = -140, beamOpacity = 0, flashOverride = null }) {
  const flash = flashOverride === null ? strikeCurve(t, strikes, 0.85) : flashOverride;

  // --- sky + clouds
  let s = rect(0, 0, W, H, { fill: 'url(#sky-storm-sea)' });
  s += rect(0, 0, W, 280, { fill: '#060b1a', opacity: 0.45 });
  s += stormClouds({ t: t + 5, opacity: 0.96, yShift: 40, tint: flash });
  if (flash > 0.02) s += rect(0, 0, W, H, { fill: '#9ebcff', opacity: f(flash * 0.2, 3), style: 'mix-blend-mode:screen' });

  // --- far sea below (horizon around 770)
  s += g('', stormSea({ t, horizon: 768, intensity: 0.95, flash, uid: 'galsea' }));
  // distant lightning bolts
  s += lightning({ t, strikes, yTop: 80, yBot: 760, spread: 170 });

  // --- lantern room facade (centre around x=760)
  const lx = 760;
  const lampY = 660;
  const lampS = 0.72;
  // dark interior backing behind glass
  s += rect(432, 152, 656, 550, { fill: '#08182b', opacity: 0.86 });
  // storm-tinted glass backdrop behind lamp
  s += rect(432, 152, 656, 550, { fill: 'url(#gal-glass)' });
  // interior warm glow from lamp state
  const glowAmt = clamp(lampLit + luma * 0.65, 0, 1);
  if (glowAmt > 0.01) {
    s += ellipse(lx, 390, 380, 320, { fill: 'url(#glow-gold)', opacity: f(glowAmt * 0.85, 3), style: 'mix-blend-mode:screen' });
  }
  // the lamp
  s += drawLamp({ x: lx, y: lampY, scale: lampS, t: t + 3, lit: lampLit, luma, uid: 'gal' });
  // glass reflections
  s += path('M 470,200 L 590,160 L 610,160 L 490,260 Z', { fill: '#d3ecff', opacity: 0.1 }) +
    path('M 900,560 L 1040,300 L 1062,300 L 922,560 Z', { fill: '#d3ecff', opacity: 0.07 }) +
    path('M 640,150 L 690,150 L 560,700 L 510,700 Z', { fill: '#cfe9ff', opacity: 0.045 });
  // window mullions
  s += [652, 868].map((x) => rect(x - 9, 150, 18, 560, { fill: '#0d1c2e' }) + rect(x - 9, 150, 3, 560, { fill: '#3d6488', opacity: 0.45 })).join('');
  s += rect(700, 520, 120, 12, { fill: '#0d1c2e' }) + rect(700, 520, 120, 3, { fill: '#3d6488', opacity: 0.4 });
  // vertical side columns
  s += rect(398, 128, 44, 610, { fill: '#132a40', stroke: '#081524', 'stroke-width': 3 }) + rect(1080, 128, 44, 610, { fill: '#10253a', stroke: '#081524', 'stroke-width': 3 });
  s += rect(404, 136, 6, 590, { fill: '#456c8f', opacity: 0.45 }) + rect(1086, 136, 6, 590, { fill: '#456c8f', opacity: 0.35 });
  // horizontal beams
  s += rect(432, 144, 656, 26, { fill: '#102338', stroke: '#07131f', 'stroke-width': 3 }) + rect(432, 148, 656, 5, { fill: '#456c8f', opacity: 0.5 });
  s += rect(432, 556, 656, 18, { fill: '#0e2035' }) + rect(432, 560, 656, 4, { fill: '#3c6488', opacity: 0.4 });
  // beams from the lamp when lit
  if (beamOpacity > 0.01) {
    s += drawBeam({ cx: lx, cy: 390, angle: beamAngle, length: 1800, spread: 0.07, opacity: beamOpacity, width: 1.1, uid: 'gal', scale: 1.2 });
  }
  // roof: overhanging copper dome
  s += path('M 352,146 C 396,86 540,26 760,16 C 980,26 1124,86 1168,146 Z', { fill: 'url(#gal-roof)', stroke: '#2c1524', 'stroke-width': 4 });
  s += path('M 396,118 C 470,70 590,38 760,30 C 930,38 1050,70 1124,118', { fill: 'none', stroke: '#ffb09c', 'stroke-width': 4, 'stroke-linecap': 'round', opacity: 0.28 });
  s += path('M 470,140 C 520,82 630,44 760,34 M 760,18 C 752,70 752,110 760,146 M 1050,140 C 1000,82 890,44 760,34', { fill: 'none', stroke: '#3a1828', 'stroke-width': 3.5, opacity: 0.55 });
  s += rect(350, 140, 820, 20, { rx: 5, fill: '#172d44', stroke: '#081524', 'stroke-width': 3 }) + rect(350, 142, 820, 5, { rx: 2, fill: '#567ea0', opacity: 0.55 });
  for (let x = 400; x < 1150; x += 75) s += circle(x, 154, 4, { fill: '#6b8fae', opacity: 0.55 });
  // finial + lightning rod
  s += line(760, 18, 760, -14, { stroke: '#132a40', 'stroke-width': 7, 'stroke-linecap': 'round' }) + circle(760, 16, 12, { fill: '#c79c55', stroke: '#5e411f', 'stroke-width': 3 });
  // rain on glass
  for (let i = 0; i < 22; i++) {
    const hx = hash(i * 9.1 + 3);
    const hy = hash(i * 4.7 + 8);
    const xx = 446 + hx * 620;
    const yy = 172 + ((hy * 500 + t * (24 + hx * 50)) % 500);
    s += line(xx, yy, xx - 2, yy + 22 + hx * 20, { stroke: '#cfe8ff', 'stroke-width': 2, 'stroke-linecap': 'round', opacity: 0.26 });
  }

  // --- railing (behind the characters)
  let rail = '';
  // vertical posts
  for (let x = 30; x <= W; x += 92) {
    const yb = railY(x, 884, 838, 884) - 4;
    const yt = railY(x, 720, 666, 720) - 10;
    rail += line(x, yb, x, yt, { stroke: '#0c1b2e', 'stroke-width': 7, 'stroke-linecap': 'round' });
    rail += line(x - 2, yb, x - 2, yt, { stroke: '#3d6488', 'stroke-width': 2, 'stroke-linecap': 'round', opacity: 0.55 });
  }
  rail += path('M 0,776 Q 960,722 1920,776', { fill: 'none', stroke: '#0c1b2e', 'stroke-width': 7 }) +
    path('M 0,776 Q 960,722 1920,776', { fill: 'none', stroke: '#3d6488', 'stroke-width': 2, opacity: 0.45 }) +
    path('M 0,720 Q 960,666 1920,720', { fill: 'none', stroke: '#0b192b', 'stroke-width': 12, 'stroke-linecap': 'round' }) +
    path('M 0,717 Q 960,663 1920,717', { fill: 'none', stroke: '#547ea3', 'stroke-width': 3, 'stroke-linecap': 'round', opacity: 0.65 }) +
    path('M 0,884 Q 960,838 1920,884', { fill: 'none', stroke: '#0a1728', 'stroke-width': 12 });
  s += rail;

  // --- deck
  const deckD = 'M 0,884 Q 960,838 1920,884 L 1920,1080 L 0,1080 Z';
  s += path(deckD, { fill: 'url(#gal-deck)' });
  s += path('M 0,884 Q 960,838 1920,884', { fill: 'none', stroke: '#5e87aa', 'stroke-width': 5, opacity: 0.55 });
  const deckClip = `<clipPath id="gal-deck-clip"><path d="${deckD}"/></clipPath>`;
  let deckDetail = '';
  // plate seams
  for (let i = 1; i < 6; i++) {
    const x = i * 320;
    deckDetail += path(`M ${x},${f(railY(x, 884, 838, 884))} L ${x - 60},1080`, { stroke: '#030913', 'stroke-width': 4, opacity: 0.5 });
  }
  deckDetail += path('M 0,960 Q 960,914 1920,960', { fill: 'none', stroke: '#030913', 'stroke-width': 3.5, opacity: 0.45 }) +
    path('M 0,958 Q 960,912 1920,958', { fill: 'none', stroke: '#3f6688', 'stroke-width': 2, opacity: 0.25 });
  // puddles reflecting warm lamp + cool storm
  deckDetail += ellipse(860, 965, 300, 32, { fill: 'url(#gal-puddle-gold)', opacity: f(clamp(lampLit + luma * 0.7, 0, 1) * 0.95, 3) }) +
    ellipse(430, 1002, 260, 28, { fill: 'url(#gal-puddle-cyan)', opacity: 0.7 }) +
    ellipse(1420, 980, 280, 30, { fill: 'url(#gal-puddle-gold)', opacity: f(clamp(lampLit + luma * 0.5, 0, 1) * 0.55, 3) }) +
    ellipse(1120, 1035, 340, 26, { fill: 'url(#gal-puddle-cyan)', opacity: 0.55 });
  // rain ripple rings in puddles
  for (let i = 0; i < 10; i++) {
    const h1 = hash(i * 33.1 + 5);
    const h2 = hash(i * 8.3 + 2);
    const cyc = ((t * (0.5 + h2 * 0.4) + h1) % 1);
    const px = 150 + h1 * 1620;
    const py = 930 + h2 * 110;
    deckDetail += ellipse(px, py, 6 + cyc * 26, 2 + cyc * 7, { fill: 'none', stroke: '#bfe2ff', 'stroke-width': 2, opacity: f((1 - cyc) * 0.35, 3) });
  }
  s += `<defs>${deckClip}</defs>` + g('', deckDetail, { 'clip-path': 'url(#gal-deck-clip)' });
  // wet rim glow along the deck edge (front)
  s += path('M 0,884 Q 960,838 1920,884', { fill: 'none', stroke: '#9fd0f2', 'stroke-width': 2, opacity: 0.35 });

  return s;
}
