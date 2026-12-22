// The lighthouse: a reusable vector asset with an unlit/lit state and a rotating beam rig.
import { TAU, clamp, lerp, f, circle, ellipse, rect, path, line, polygon, g, lg, rg, clipPath, txy, noise1, hash } from '../engine/core.js';
import { star4 } from './atmosphere.js';

export function lighthouseDefs() {
  return [
    lg('lh-cream', [[0, '#f3ecdd'], [0.55, '#ded6c6'], [1, '#a9a7a8']], { x1: 0, y1: 0, x2: 1, y2: 0.2 }),
    lg('lh-red', [[0, '#d4544c'], [0.55, '#b43a3e'], [1, '#7d2b39']], { x1: 0, y1: 0, x2: 1, y2: 0.1 }),
    lg('lh-glass-lit', [[0, '#fff9dc'], [0.5, '#ffe38e'], [1, '#ffb347']], { x1: 0, y1: 0, x2: 1, y2: 0 }),
    lg('lh-glass-dark', [[0, '#31527a'], [0.5, '#1a3255'], [1, '#0e1e3a']], { x1: 0, y1: 0, x2: 1, y2: 0 }),
    lg('lh-beam', [[0, '#fff3c2', 0.62], [0.18, '#ffe08a', 0.36], [0.55, '#ffcf66', 0.13], [1, '#ffcf66', 0]], { x1: 0, y1: 0, x2: 1, y2: 0, gradUnits: 'userSpaceOnUse' }),
    lg('lh-beam-core', [[0, '#fffbe8', 0.9], [0.3, '#ffe9a8', 0.42], [1, '#ffe08a', 0]], { x1: 0, y1: 0, x2: 1, y2: 0, gradUnits: 'userSpaceOnUse' }),
  ].join('');
}

// Rotating beacon beam. (cx, cy) is the lantern centre in scene coordinates.
export function drawBeam({ cx, cy, angle = 0, length = 1900, spread = 0.085, opacity = 1, width = 1, color = 'warm', t = 0, scale = 1, uid = 'b1' }) {
  if (opacity <= 0.001) return '';
  const gradId = `lh-beam-${uid}`;
  const coreId = `lh-beam-core-${uid}`;
  const len = length;
  const w0 = 12 * width;
  const w1 = len * spread;
  const pulse = 0.9 + 0.1 * Math.sin(t * 3.1);
  const cone = (dir) => {
    const d = `M 0,${f(-w0)} L ${f(len)},${f(-w1)} L ${f(len)},${f(w1)} L 0,${f(w0)} Z`;
    const core = `M 0,${f(-w0 * 0.45)} L ${f(len)},${f(-w1 * 0.34)} L ${f(len)},${f(w1 * 0.34)} L 0,${f(w0 * 0.45)} Z`;
    return g(dir ? 'rotate(180)' : '',
      path(d, { fill: `url(#${gradId})` }) + path(core, { fill: `url(#${coreId})` })
    );
  };
  return `<linearGradient id="lh-beam-${uid}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${f(len)}" y2="0"><stop offset="0" stop-color="#fff3c2" stop-opacity="${f(0.62 * width, 3)}"/><stop offset="0.18" stop-color="#ffe08a" stop-opacity="${f(0.36 * width, 3)}"/><stop offset="0.55" stop-color="#ffcf66" stop-opacity="${f(0.13 * width, 3)}"/><stop offset="1" stop-color="#ffcf66" stop-opacity="0"/></linearGradient>` +
    `<linearGradient id="lh-beam-core-${uid}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${f(len)}" y2="0"><stop offset="0" stop-color="#fffbe8" stop-opacity="${f(0.9 * width, 3)}"/><stop offset="0.3" stop-color="#ffe9a8" stop-opacity="${f(0.42 * width, 3)}"/><stop offset="1" stop-color="#ffe08a" stop-opacity="0"/></linearGradient>` +
    g(`translate(${f(cx)} ${f(cy)}) rotate(${f(angle, 2)}) scale(${f(scale, 4)})`,
      g('', cone(false) + cone(true), { opacity: f(clamp(opacity * pulse, 0, 1), 3), style: 'mix-blend-mode:screen' })
    );
}

export function drawLighthouse(opt = {}) {
  const {
    x = 1400, y = 640, height = 460, lit = 0, litGlow = null, uid = 'lh', t = 0,
    windows = true, damage = 0, detail = 1, silhouette = false, doorWarm = true, beams = true,
  } = opt;
  const s = height / 460;
  const L = clamp(lit);
  const glow = litGlow === null ? L : clamp(litGlow);
  const litCol = { fill: `url(#lh-glass-lit)`, opacity: L };
  // local coords: base at (0,0), lantern centre around (0,-372)
  const towerD = 'M -62,0 L -37,-334 L 37,-334 L 62,0 Z';
  const defs = clipPath(`lh-tower-clip-${uid}`, path(towerD));

  const stripes = g('',
    path('M -62,-90 L 62,-90 L 62,-150 L -62,-150 Z', { fill: 'url(#lh-red)' }) +
    path('M -62,-232 L 62,-232 L 62,-284 L -62,-284 Z', { fill: 'url(#lh-red)' }) +
    // stripe highlights and shadows
    path('M -58,-150 L -44,-150 L -44,-90 L -58,-90 Z', { fill: '#000', opacity: 0.16 }) +
    path('M 38,-150 L 62,-150 L 62,-90 L 38,-90 Z', { fill: '#000', opacity: 0.18 }) +
    path('M -58,-284 L -46,-284 L -45,-232 L -58,-232 Z', { fill: '#000', opacity: 0.16 }) +
    path('M 34,-284 L 62,-284 L 62,-232 L 32,-232 Z', { fill: '#000', opacity: 0.18 })
  );

  const tower = path(towerD, { fill: silhouette ? '#0c1428' : 'url(#lh-cream)' }) +
    (silhouette ? '' : g('', stripes, { 'clip-path': `url(#lh-tower-clip-${uid})` })) +
    // vertical shading
    (silhouette ? '' : path('M 22,-334 L 37,-334 L 62,0 L 32,0 Z', { fill: '#1a2744', opacity: 0.24 }) +
      path('M -48,-320 L -40,-320 L -58,-16 L -64,-16 Z', { fill: '#ffffff', opacity: 0.14 })) +
    // masonry hints
    (detail > 0.5 && !silhouette ? g('', [
      path('M -42,-190 L 42,-190', { stroke: '#000', 'stroke-width': 1.5, opacity: 0.08 }),
      path('M -45,-210 L 45,-210', { stroke: '#000', 'stroke-width': 1.5, opacity: 0.06 }),
    ].join('')) : '');

  // windows and door
  let features = '';
  if (silhouette) {
    features += rect(-13, -58, 26, 58, { rx: 13, fill: '#060b18' });
  } else {
    // door
    features += path('M -15,0 L -15,-44 Q -15,-60 0,-60 Q 15,-60 15,-44 L 15,0 Z', { fill: '#26344c', stroke: '#131f35', 'stroke-width': 3 }) +
      rect(-11, -44, 22, 20, { rx: 3, fill: doorWarm ? '#ffcf74' : '#1a2a44', opacity: doorWarm ? 0.85 : 1 }) +
      path('M -11,-24 L 11,-24', { stroke: '#131f35', 'stroke-width': 3.5 });
    // tiny windows: one above each stripe
    for (const [wy, ww, wh] of [[-190, 16, 30], [-306, 14, 24]]) {
      features += rect(-ww / 2, wy - wh / 2, ww, wh, { rx: ww / 2, fill: wy === -190 && lit > 0.3 ? '#ffd883' : '#1b2c49', stroke: '#16233b', 'stroke-width': 2.8 });
      features += line(0, wy - wh / 2, 0, wy + wh / 2, { stroke: '#16233b', 'stroke-width': 2 });
      features += line(-ww / 2, wy, ww / 2, wy, { stroke: '#16233b', 'stroke-width': 2 });
    }
    // stone plinth
    features += rect(-70, -14, 140, 20, { rx: 3, fill: '#25334a' }) + rect(-76, -4, 152, 10, { rx: 3, fill: '#1a263c' });
    // little stones
    for (let i = 0; i < 5; i++) {
      features += rect(-60 + i * 27, -10, 16 + (i % 2) * 5, 5, { rx: 2, fill: '#3a4d6b', opacity: 0.55 });
    }
  }

  // gallery
  const gallery = silhouette
    ? rect(-58, -348, 116, 14, { rx: 3, fill: '#0b1428' }) + rect(-54, -378, 108, 6, { fill: '#0b1428' })
    : rect(-58, -348, 116, 14, { rx: 3, fill: '#25324a' }) + rect(-60, -350, 120, 6, { rx: 2, fill: '#3c4e6c' }) +
      // brackets
      path('M -44,-334 L -58,-348 M 44,-334 L 58,-348 M -22,-334 L -30,-348 M 22,-334 L 30,-348', { stroke: '#1d2a40', 'stroke-width': 5, 'stroke-linecap': 'round' });
  // railing
  let railing = '';
  for (let i = -5; i <= 5; i++) {
    const rx = i * 10.4;
    railing += line(rx, -348, rx, -382, { stroke: silhouette ? '#0b1428' : '#203047', 'stroke-width': 2.8 });
  }
  railing += path('M -56,-382 L 56,-382', { stroke: silhouette ? '#0b1428' : '#243551', 'stroke-width': 4, 'stroke-linecap': 'round' }) +
    path('M -56,-370 L 56,-370', { stroke: silhouette ? '#0b1428' : '#243551', 'stroke-width': 2, opacity: 0.8 });

  // lantern room
  let lantern = '';
  // light halo behind glass
  if (glow > 0.01) {
    lantern += circle(0, -384, 210, { fill: 'url(#glow-gold)', opacity: f(clamp(glow * 0.9, 0, 1), 3), style: 'mix-blend-mode:screen' });
    lantern += circle(0, -384, 95, { fill: 'url(#glow-gold)', opacity: f(clamp(glow, 0, 1), 3) });
  }
  // glass body
  lantern += path('M -31,-342 L -28,-410 L 28,-410 L 31,-342 Z', { fill: 'url(#lh-glass-dark)' });
  if (L > 0.01) {
    lantern += g('', path('M -31,-342 L -28,-410 L 28,-410 L 31,-342 Z', { fill: 'url(#lh-glass-lit)' }) +
      // glowing lamp core
      circle(0, -378, 17, { fill: '#fffbe8' }) +
      circle(0, -378, 30, { fill: 'url(#glow-gold)' }) +
      // rays out of the glass
      path('M -26,-378 L -56,-396 L -56,-360 Z M 26,-378 L 56,-396 L 56,-360 Z', { fill: '#fff2bd', opacity: 0.42, filter: 'url(#blur-tiny)' }), { opacity: f(L, 3) });
  } else if (!silhouette) {
    lantern += circle(0, -378, 11, { fill: '#27476e', opacity: 0.75 });
  }
  // mullions
  const frameCol = silhouette ? '#0a1226' : '#22324c';
  lantern += path('M -31,-342 L -28,-410 L 28,-410 L 31,-342 Z', { fill: 'none', stroke: frameCol, 'stroke-width': 4 });
  for (const bx of [-13, 0, 13]) {
    const topX = bx * 0.9;
    lantern += line(topX, -410, bx, -342, { stroke: frameCol, 'stroke-width': 3.2 });
  }
  lantern += line(-31, -376, 31, -376, { stroke: frameCol, 'stroke-width': 3.2 }) + line(-30, -360, 30, -360, { stroke: frameCol, 'stroke-width': 2, opacity: 0.8 });
  // roof
  lantern += path('M -44,-408 Q 0,-462 44,-408 Z', { fill: silhouette ? '#0a1226' : 'url(#lh-red)', stroke: silhouette ? 'none' : '#70263a', 'stroke-width': 2.5 }) +
    (silhouette ? '' : path('M -28,-418 Q 0,-450 26,-418', { fill: 'none', stroke: '#ff9a8e', 'stroke-width': 3, 'stroke-linecap': 'round', opacity: 0.35 })) +
    line(0, -440, 0, -466, { stroke: frameCol, 'stroke-width': 4.5, 'stroke-linecap': 'round' }) +
    circle(0, -468, 5.5, { fill: silhouette ? frameCol : '#c9a45a' });
  // roof eave ring
  lantern += rect(-45, -413, 90, 7, { rx: 3, fill: frameCol });

  let inner = tower + features + gallery + railing + lantern;
  return `<defs>${defs}</defs>` + g(`translate(${f(x)} ${f(y)}) scale(${f(s, 5)})`, inner);
}

// World-space lantern centre helper: (x, y - 384 * height/460)
export function lanternCentre(x, y, height) {
  return { x, y: y - 384 * (height / 460), s: height / 460 };
}
