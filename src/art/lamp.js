// Interior set: the lighthouse lamp room + the great Fresnel lamp apparatus.
import {
  W, H, TAU, clamp, lerp, remap, smoothstep, f, circle, ellipse, rect, path, line, polygon, g, lg, rg, clipPath, txy, noise1, hash, strikeCurve,
} from '../engine/core.js';
import { stormClouds, lightning, dustMotes, star4 } from './atmosphere.js';
import { stormSea } from './ocean.js';

const WIN_D = 'M 180,830 L 180,360 C 180,178 386,86 690,86 C 994,86 1200,178 1200,360 L 1200,830 Z';
const LAMP_X = 1565;
const LAMP_Y = 942;

export function lampRoomDefs() {
  return [
    lg('lr-wall', [[0, '#0a1c2f'], [0.55, '#102a40'], [1, '#0b1e32']]),
    lg('lr-wainscot', [[0, '#173349'], [1, '#0f2438']]),
    lg('lr-floor', [[0, '#553a38'], [0.45, '#402a2f'], [1, '#241823']]),
    lg('lr-beam', [[0, '#071422'], [1, '#10253a']]),
    lg('lr-frame', [[0, '#3b5d7d'], [0.5, '#1c354e'], [1, '#102338']], { x1: 0, y1: 0, x2: 0, y2: 1 }),
    rg('lr-window-flash', [[0, '#dfeaff', 0.85], [0.5, '#9db9ff', 0.3], [1, '#9db9ff', 0]]),
    lg('lr-shaft', [[0, '#c6e4ff', 0.11], [1, '#c6e4ff', 0]]),
    lg('lr-brass', [[0, '#f3cf86'], [0.35, '#c7954d'], [0.7, '#8a5c2b'], [1, '#5c3a1c']], { x1: 0, y1: 0, x2: 1, y2: 0.4 }),
    lg('lr-iron', [[0, '#3a5f79'], [0.5, '#1d3a52'], [1, '#0c1e31']], { x1: 0, y1: 0, x2: 1, y2: 0.3 }),
    lg('lr-glass', [[0, '#b8ecf6', 0.5], [0.35, '#4b96b8', 0.25], [0.75, '#1d4f72', 0.32], [1, '#0c2a45', 0.52]], { x1: 0, y1: 0, x2: 0.9, y2: 0.8 }),
    lg('lr-crystal-dark', [[0, '#2c5d7c'], [0.5, '#153550'], [1, '#0a1d33']], { x1: 0, y1: 0, x2: 0.8, y2: 1 }),
    lg('lr-crystal-lit', [[0, '#fffef4'], [0.35, '#ffe890'], [0.72, '#ffb347'], [1, '#ff8a3c']], { x1: 0, y1: 0, x2: 0.8, y2: 1 }),
    rg('lr-warm-pool', [[0, '#ffcf7a', 0.42], [0.45, '#ffb45a', 0.16], [1, '#ffb45a', 0]]),
    rg('lr-cool-pool', [[0, '#9fcfff', 0.3], [0.55, '#6ba6e0', 0.1], [1, '#6ba6e0', 0]]),
  ].join('');
}

function archToothBolts() {
  let s = '';
  const pts = [[180, 830], [180, 620], [180, 440], [250, 250], [370, 152], [520, 104], [690, 86], [860, 104], [1010, 152], [1130, 250], [1200, 440], [1200, 620], [1200, 830]];
  for (const [x, y] of pts) s += circle(x, y, 5, { fill: '#54799b' }) + circle(x - 1.5, y - 1.5, 2, { fill: '#9cc3e0', opacity: 0.6 });
  return s;
}

function gear(cx, cy, r, teeth, rot, fill, dark, edge) {
  let s = circle(0, 0, r, { fill, stroke: edge, 'stroke-width': r * 0.12 });
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * 360;
    s += g(`rotate(${f(a, 2)})`, rect(-r * 0.14, -r * 1.19, r * 0.28, r * 0.34, { rx: r * 0.05, fill, stroke: edge, 'stroke-width': r * 0.08 }));
  }
  s += circle(0, 0, r * 0.66, { fill: dark, stroke: edge, 'stroke-width': r * 0.08 });
  for (let i = 0; i < 4; i++) {
    s += g(`rotate(${f(i * 45, 1)})`, rect(-r * 0.08, -r * 0.6, r * 0.16, r * 1.2, { rx: r * 0.05, fill }));
  }
  s += circle(0, 0, r * 0.24, { fill, stroke: edge, 'stroke-width': r * 0.06 }) + circle(0, 0, r * 0.1, { fill: dark });
  return g(`translate(${f(cx)} ${f(cy)}) rotate(${f(rot, 2)})`, s);
}

// The great Fresnel lamp. Base sits at (x, y), extends upward ~610 units.
export function drawLamp({ x = LAMP_X, y = LAMP_Y, scale = 1, t = 0, lit = 0, luma = 0, uid = 'lamp', gearRot = null }) {
  const gr = gearRot === null ? t * 14 : gearRot;
  const L = clamp(lit);
  const lum = clamp(luma);
  const power = clamp(L + lum * 0.9);
  const crystalPulse = 0.9 + 0.1 * Math.sin(t * 5.2);
  const ringSpin = Math.sin(t * 0.4) * 14;
  const defs = [
    clipPath(`lamp-glass-clip-${uid}`, path('M -104,-300 C -138,-350 -140,-470 -104,-520 C -60,-552 60,-552 104,-520 C 140,-470 138,-350 104,-300 C 60,-272 -60,-272 -104,-300 Z')),
  ];
  let s = '';

  // ---- halo wheel behind the lens
  s += circle(0, -404, 156, { fill: 'none', stroke: '#0a1c2e', 'stroke-width': 18, opacity: 0.9 });
  s += circle(0, -404, 156, { fill: 'none', stroke: 'url(#lr-brass)', 'stroke-width': 9 });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU + (ringSpin * Math.PI) / 180;
    s += circle(Math.cos(a) * 156, -404 + Math.sin(a) * 156, 5, { fill: '#e3bb72', stroke: '#6f4a23', 'stroke-width': 2 });
  }
  // spokes from wheel down to pedestal
  s += path('M -116,-340 L -64,-220 M 116,-340 L 64,-220', { stroke: '#1a344a', 'stroke-width': 10, 'stroke-linecap': 'round' });

  // ---- pedestal
  s += path('M -138,0 L 138,0 L 122,-18 L -122,-18 Z', { fill: '#16293d', stroke: '#0b1726', 'stroke-width': 3 }) +
    rect(-108, -38, 216, 22, { rx: 4, fill: 'url(#lr-iron)', stroke: '#0a1828', 'stroke-width': 3 }) +
    rect(-90, -56, 180, 20, { rx: 4, fill: 'url(#lr-brass)', stroke: '#5a3a1c', 'stroke-width': 2.5 });
  for (let i = -4; i <= 4; i++) s += circle(i * 19, -46, 3.2, { fill: '#fff0c4', opacity: 0.45 });
  s += path('M -64,-54 L -42,-170 L 42,-170 L 64,-54 Z', { fill: 'url(#lr-iron)', stroke: '#0b1a2b', 'stroke-width': 3 });
  s += path('M -18,-54 L -12,-170 M 18,-54 L 12,-170', { stroke: '#0a1828', 'stroke-width': 2.5, opacity: 0.5 });
  s += rect(-70, -78, 140, 13, { rx: 3, fill: 'url(#lr-brass)', stroke: '#5a3a1c', 'stroke-width': 2 });
  s += rect(-52, -164, 104, 12, { rx: 3, fill: 'url(#lr-brass)', stroke: '#5a3a1c', 'stroke-width': 2 });
  // front gear on pedestal
  s += gear(0, -112, 33, 12, gr, '#b58242', '#13283b', '#5d3d1c');
  // pressure gauge to the side
  s += g('translate(-76 -120)',
    circle(0, 0, 19, { fill: 'url(#lr-brass)', stroke: '#59391b', 'stroke-width': 2.5 }) +
    circle(0, 0, 13.5, { fill: '#efe2c2' }) +
    line(0, 0, Math.cos((-120 + Math.sin(t * 0.8) * 12) * Math.PI / 180) * 10, Math.sin((-120 + Math.sin(t * 0.8) * 12) * Math.PI / 180) * 10, { stroke: '#8f2f2f', 'stroke-width': 2.2, 'stroke-linecap': 'round' }) +
    circle(0, 0, 2.2, { fill: '#3a2a1c' })
  );
  // side copper pipe curling from pedestal
  s += path('M 58,-70 C 100,-76 110,-112 96,-142', { fill: 'none', stroke: '#b0763e', 'stroke-width': 10, 'stroke-linecap': 'round' }) +
    path('M 58,-70 C 100,-76 110,-112 96,-142', { fill: 'none', stroke: '#ffd58c', 'stroke-width': 3, 'stroke-linecap': 'round', opacity: 0.4 }) +
    circle(96, -144, 8, { fill: '#c9954d', stroke: '#5c3b1c', 'stroke-width': 2.5 });
  // central brass post with coils
  s += rect(-15, -294, 30, 132, { fill: 'url(#lr-brass)', stroke: '#5b3b1c', 'stroke-width': 2.5 });
  for (let i = 0; i < 3; i++) s += ellipse(0, -196 - i * 30, 23, 8, { fill: 'none', stroke: '#d9ae66', 'stroke-width': 5 });

  // ---- lens barrel
  // bottom & top collars
  s += ellipse(0, -292, 112, 22, { fill: 'url(#lr-brass)', stroke: '#5a3a1c', 'stroke-width': 3 });
  s += ellipse(0, -534, 114, 22, { fill: 'url(#lr-brass)', stroke: '#5a3a1c', 'stroke-width': 3 });
  // outer dark casing sides
  s += path('M -112,-292 C -152,-350 -154,-476 -112,-534', { fill: 'none', stroke: '#172f46', 'stroke-width': 20, 'stroke-linecap': 'round' }) +
    path('M 112,-292 C 152,-350 154,-476 112,-534', { fill: 'none', stroke: '#12283d', 'stroke-width': 20, 'stroke-linecap': 'round' });
  // glass body
  const glassD = 'M -104,-300 C -138,-350 -140,-470 -104,-520 C -60,-552 60,-552 104,-520 C 140,-470 138,-350 104,-300 C 60,-272 -60,-272 -104,-300 Z';
  s += path(glassD, { fill: 'url(#lr-glass)', stroke: '#8ec6de', 'stroke-width': 4 });
  // Fresnel rings + inner glass details (clipped)
  let glassInner = '';
  // warm fill when powered
  if (power > 0.01) {
    glassInner += path(glassD, { fill: 'url(#glow-gold)', opacity: f(power * 0.85, 3) });
    glassInner += path(glassD, { fill: '#ffe7a3', opacity: f(power * 0.4, 3) });
  }
  // vertical fluted lens strips
  for (let i = -4; i <= 4; i++) {
    glassInner += path(`M ${i * 22},-290 C ${i * 26},-360 ${i * 26},-460 ${i * 20},-536`, { fill: 'none', stroke: '#d1f2fb', 'stroke-width': i % 2 === 0 ? 3 : 1.8, opacity: 0.22 });
  }
  // horizontal Fresnel prisms
  for (let i = 0; i < 9; i++) {
    const yy = -506 + i * 25;
    const rx = 106 + Math.sin((i / 8) * Math.PI) * 16;
    glassInner += path(`M ${-rx},${yy} Q 0,${yy + 30} ${rx},${yy}`, { fill: 'none', stroke: '#c9f1ff', 'stroke-width': 3.2, opacity: 0.3 + 0.12 * Math.sin((i / 8) * Math.PI) });
    glassInner += path(`M ${-rx},${yy + 7} Q 0,${yy + 37} ${rx},${yy + 7}`, { fill: 'none', stroke: '#081b30', 'stroke-width': 2.2, opacity: 0.25 });
  }
  // big glass highlights
  glassInner += path('M -84,-340 C -108,-386 -108,-462 -82,-500', { fill: 'none', stroke: '#ffffff', 'stroke-width': 9, 'stroke-linecap': 'round', opacity: 0.2 });
  glassInner += path('M 84,-332 C 102,-374 104,-440 92,-476', { fill: 'none', stroke: '#d4f5ff', 'stroke-width': 5, 'stroke-linecap': 'round', opacity: 0.16 });
  // rim reflection of the room
  glassInner += path('M -60,-536 C -10,-548 30,-548 74,-532', { fill: 'none', stroke: '#ffffff', 'stroke-width': 5, 'stroke-linecap': 'round', opacity: 0.22 });
  s += g('', glassInner, { 'clip-path': `url(#lamp-glass-clip-${uid})` });

  // ---- crystal heart at (0,-404)
  const cy = -404;
  const cp = power > 0.01 ? 1 + 0.04 * Math.sin(t * 5.2) : 1;
  // glow behind crystal if luma / lit
  if (power > 0.01) {
    s += circle(0, cy, 190, { fill: 'url(#glow-gold)', opacity: f(clamp(power, 0, 1) * 0.95, 3), style: 'mix-blend-mode:screen' });
    s += circle(0, cy, 92, { fill: 'url(#glow-gold)', opacity: f(clamp(power, 0, 1), 3) });
    // rays
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + t * 0.25;
      const r1 = 46 * cp;
      const r2 = (78 + 22 * Math.sin(t * 3 + i * 1.7)) * cp;
      s += line(Math.cos(a) * r1, cy + Math.sin(a) * r1, Math.cos(a) * r2, cy + Math.sin(a) * r2, {
        stroke: '#fff3c4', 'stroke-width': 3, 'stroke-linecap': 'round', opacity: f(0.55 * clamp(power), 3),
      });
    }
  }
  // inner housing disc + crystal
  s += circle(0, cy, 64, { fill: '#0b1d31', stroke: 'url(#lr-brass)', 'stroke-width': 9 });
  s += circle(0, cy, 55, { fill: 'none', stroke: '#e1b66c', 'stroke-width': 2, opacity: 0.45, 'stroke-dasharray': '4 7' });
  const crystalD = 'M 0,-460 L 26,-432 L 34,-404 L 18,-368 L 0,-352 L -18,-368 L -34,-404 L -26,-432 Z';
  s += g(`translate(0 ${cy}) scale(${f(cp, 4)}) translate(0 ${-cy})`,
    path(crystalD, { fill: power > 0.01 ? 'url(#lr-crystal-lit)' : 'url(#lr-crystal-dark)', stroke: power > 0.01 ? '#fff7d8' : '#76b5d3', 'stroke-width': 3 }) +
    // facets
    path('M 0,-460 L -10,-414 L 0,-352 L -18,-368 L -34,-404 L -26,-432 Z', { fill: '#ffffff', opacity: power > 0.01 ? 0.32 : 0.08 }) +
    path('M 0,-460 L 10,-414 L 0,-352 M -34,-404 L 10,-414 L 34,-404 M -26,-432 L 10,-414 L 26,-432', { fill: 'none', stroke: '#ffffff', 'stroke-width': 2, opacity: power > 0.01 ? 0.55 : 0.25 }) +
    (power > 0.01 ? star4(0, cy - 6, 24 * crystalPulse, 0, '#fffdf2', clamp(power), true) : circle(0, cy - 8, 9, { fill: '#9fd8f0', opacity: 0.4 }))
  );
  // brass ring on top of crystal edge
  s += circle(0, cy, 64, { fill: 'none', stroke: '#d8aa60', 'stroke-width': 4, opacity: 0.8 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + Math.PI / 8;
    s += circle(Math.cos(a) * 64, cy + Math.sin(a) * 64, 3.4, { fill: '#f0cf8f', stroke: '#5a3a1c', 'stroke-width': 1.5 });
  }

  // frame ribs over glass
  s += path('M -104,-300 C -138,-350 -140,-470 -104,-520 M 104,-300 C 138,-350 140,-470 104,-520', { fill: 'none', stroke: '#d6aa62', 'stroke-width': 8, 'stroke-linecap': 'round', opacity: 0.85 });
  s += path('M -104,-300 C -138,-350 -140,-470 -104,-520 M 104,-300 C 138,-350 140,-470 104,-520', { fill: 'none', stroke: '#5a3a1c', 'stroke-width': 2.5, 'stroke-linecap': 'round', opacity: 0.55 });

  // side decorative gears
  s += gear(-104, -286, 24, 10, -gr * 1.3, '#a9793d', '#13283b', '#5a3a1c') + gear(104, -286, 24, 10, gr * 1.3, '#a9793d', '#13283b', '#5a3a1c');

  // ---- crown
  s += rect(-50, -560, 100, 24, { rx: 5, fill: 'url(#lr-iron)', stroke: '#0a1828', 'stroke-width': 3 }) +
    path('M -62,-558 Q 0,-606 62,-558 Z', { fill: 'url(#lr-brass)', stroke: '#5a3a1c', 'stroke-width': 3 }) +
    path('M -34,-568 Q 0,-592 32,-570', { fill: 'none', stroke: '#ffe6ad', 'stroke-width': 3.5, 'stroke-linecap': 'round', opacity: 0.4 }) +
    circle(0, -604, 9, { fill: 'url(#lr-brass)', stroke: '#5a3a1c', 'stroke-width': 2.5 });
  // pipe from crown into wall
  s += path('M 36,-576 C 88,-596 128,-566 168,-590 L 196,-606', { fill: 'none', stroke: '#8f6032', 'stroke-width': 13, 'stroke-linecap': 'round' }) +
    path('M 36,-576 C 88,-596 128,-566 168,-590 L 196,-606', { fill: 'none', stroke: '#e8ba70', 'stroke-width': 4, 'stroke-linecap': 'round', opacity: 0.45 }) +
    circle(90, -585, 8, { fill: '#c9954d', stroke: '#5a3a1c', 'stroke-width': 2.5 });

  // ---- front warm wash
  if (L > 0.01) {
    s += circle(0, -404, 330, { fill: 'url(#lr-warm-pool)', opacity: f(L * 0.9, 3), style: 'mix-blend-mode:screen' });
  }

  return `<defs>${defs.join('')}</defs>` + g(`translate(${f(x)} ${f(y)}) scale(${f(scale, 4)})`, s);
}

function hangingLantern(x, y, t) {
  const fl = 0.86 + 0.14 * Math.sin(t * 6.3) + 0.05 * Math.sin(t * 13.1);
  return g('',
    line(x, 0, x, y - 52, { stroke: '#0d1d2e', 'stroke-width': 5 }) +
    circle(x, y, 330, { fill: 'url(#lr-warm-pool)', opacity: 0.85 }) +
    path(`M ${x - 26},${y - 40} Q ${x},${y - 76} ${x + 26},${y - 40} Z`, { fill: 'url(#lr-brass)', stroke: '#5a3a1c', 'stroke-width': 2.5 }) +
    path(`M ${x - 20},${y - 40} L ${x - 15},${y + 28} Q ${x},${y + 42} ${x + 15},${y + 28} L ${x + 20},${y - 40} Z`, { fill: '#ffdf8e', opacity: 0.82, stroke: '#a9763a', 'stroke-width': 3 }) +
    path(`M ${x - 14},${y - 38} L ${x - 11},${y + 24}`, { stroke: '#fff8de', 'stroke-width': 4, 'stroke-linecap': 'round', opacity: 0.55 }) +
    ellipse(x, y + 2, 7, 13 * fl, { fill: '#fffdf0' }) +
    ellipse(x, y + 2, 14, 24 * fl, { fill: '#fff3c8', opacity: 0.4 }) +
    path(`M ${x - 14},${y + 28} L ${x + 14},${y + 28} L ${x + 9},${y + 38} L ${x - 9},${y + 38} Z`, { fill: '#7d5328' }) +
    line(x, y + 38, x, y + 52, { stroke: '#5a3a1c', 'stroke-width': 3.5 })
  );
}

function wallSconce(x, y, t) {
  const fl = 0.88 + 0.12 * Math.sin(t * 5.4 + 1);
  return g('',
    circle(x, y, 300, { fill: 'url(#lr-warm-pool)', opacity: 0.8 }) +
    path(`M ${x - 18},${y - 28} L ${x - 26},${y + 32} L ${x + 26},${y + 32} L ${x + 18},${y - 28} Z`, { fill: '#ffda88', opacity: 0.8, stroke: '#a9763a', 'stroke-width': 3 }) +
    rect(x - 24, y - 38, 48, 12, { rx: 4, fill: 'url(#lr-brass)', stroke: '#5a3a1c', 'stroke-width': 2.5 }) +
    rect(x - 28, y + 30, 56, 11, { rx: 4, fill: 'url(#lr-brass)', stroke: '#5a3a1c', 'stroke-width': 2.5 }) +
    path(`M ${x - 20},${y - 28} L ${x - 25},${y + 28} L ${x + 25},${y + 28} L ${x + 20},${y - 28} Z`, { fill: 'none', stroke: '#7a5228', 'stroke-width': 2.5, opacity: 0.65 }) +
    ellipse(x, y + 6, 6, 12 * fl, { fill: '#fffdf2' }) +
    circle(x, y, 70, { fill: 'url(#lr-warm-pool)', opacity: 0.75 }) +
    path(`M ${x - 22},${y + 2} L ${x - 64},${y + 2}`, { stroke: '#9a6b38', 'stroke-width': 5, 'stroke-linecap': 'round' })
  );
}

// Room background + props + lamp. Characters are composed by the shot renderer.
export function drawLampRoom({ t = 0, strikes = [], lampLit = 0, luma = 0, lampPower = undefined, characters = '', zoom = 1, flashOverride = null }) {
  const wflash = flashOverride === null ? strikeCurve(t, strikes, 0.9) : flashOverride;
  const power = lampPower === undefined ? lampLit : lampPower;

  // ---------- window view (clipped)
  const win = `<defs><clipPath id="lr-winclip"><path d="${WIN_D}"/></clipPath></defs>` + g('', 
    rect(150, 60, 1080, 800, { fill: 'url(#sky-storm-sea)' }) +
    stormClouds({ t: t + 30, opacity: 0.92, yShift: 70, tint: wflash }) +
    (wflash > 0.02 ? rect(150, 60, 1080, 800, { fill: '#a9c3ff', opacity: f(wflash * 0.22, 3), style: 'mix-blend-mode:screen' }) : '') +
    // distant horizon glow
    rect(150, 610, 1080, 130, { fill: '#3d6287', opacity: 0.4, filter: 'url(#blur-soft)' }) +
    // sea within window: shift horizon
    g('translate(0 -12)', stormSea({ t: t + 12, horizon: 662, intensity: 0.5, flash: 0, yShift: -78, uid: 'winsea' })) +
    lightning({ t, strikes, yTop: 110, yBot: 620, spread: 90 }) +
    // rain inside the window
    (() => {
      let r = '';
      for (let i = 0; i < 90; i++) {
        const h1 = hash(i * 13.7 + 2);
        const h2 = hash(i * 7.3 + 9);
        const sp = 900 + h1 * 500;
        const yy = ((h2 * 900 + t * sp) % 900) + 60;
        const xx = 160 + ((h1 * 1120 - t * 170) % 1080 + 1080) % 1080;
        r += line(xx, yy, xx - 8, yy + 32, { stroke: '#c3defc', 'stroke-width': 1.8, 'stroke-linecap': 'round', opacity: 0.2 + h2 * 0.25 });
      }
      return r;
    })() +
    // glass reflections
    path('M 250,300 L 390,160 L 440,160 L 300,300 Z', { fill: '#cfe7ff', opacity: 0.06 }) +
    path('M 690,560 L 860,330 L 905,330 L 735,560 Z', { fill: '#cfe7ff', opacity: 0.045 }) +
    // window mullions
    g('', 
      [435, 690, 945].map((x) => line(x, 60, x, 840, { stroke: '#122a40', 'stroke-width': 18 }) + line(x - 5, 60, x - 5, 840, { stroke: '#456c8f', 'stroke-width': 3, opacity: 0.5 })).join('') +
      line(150, 520, 1230, 520, { stroke: '#122a40', 'stroke-width': 16 }) + line(150, 515, 1230, 515, { stroke: '#456c8f', 'stroke-width': 3, opacity: 0.45 })
    ),
    { 'clip-path': 'url(#lr-winclip)' }
  );

  // ---------- wall & ceiling
  const wall = rect(0, 0, W, 930, { fill: 'url(#lr-wall)' });
  // subtle wall panels around window
  let panels = '';
  for (let x = -120; x < 2000; x += 380) {
    panels += rect(x + 10, 70, 350, 720, { fill: 'none', stroke: '#1b3c55', 'stroke-width': 3, opacity: 0.3, rx: 8 });
  }
  const beams = rect(0, 0, W, 64, { fill: 'url(#lr-beam)' }) + rect(0, 60, W, 12, { fill: '#1b344b' }) +
    [120, 480, 900, 1360, 1760].map((x) => g('', circle(x, 30, 6, { fill: '#2f5270' }) + circle(x - 2, 28, 2.4, { fill: '#7da6c8', opacity: 0.6 }))).join('') +
    // exposed pipes along ceiling right side
    path('M 1200,46 C 1340,70 1500,40 1920,54', { fill: 'none', stroke: '#8c5e34', 'stroke-width': 14, opacity: 0.75 }) +
    path('M 1200,42 C 1340,66 1500,36 1920,50', { fill: 'none', stroke: '#e2b26c', 'stroke-width': 3.5, opacity: 0.4 });

  // wainscot + trim
  let wainscot = rect(0, 806, W, 104, { fill: 'url(#lr-wainscot)' });
  for (let x = 60; x < W; x += 170) {
    wainscot += rect(x, 826, 132, 62, { rx: 6, fill: 'none', stroke: '#0d2134', 'stroke-width': 3, opacity: 0.7 }) + rect(x + 6, 832, 120, 50, { rx: 4, fill: 'none', stroke: '#2a5270', 'stroke-width': 2, opacity: 0.45 });
  }
  const trim = rect(0, 794, W, 16, { fill: '#23445e' }) + rect(0, 800, W, 4, { fill: '#4f7796', opacity: 0.5 }) + rect(0, 908, W, 14, { fill: '#1a141f' });

  // window frame (drawn over wall + window edges)
  const frame = path(WIN_D, { fill: 'none', stroke: 'url(#lr-frame)', 'stroke-width': 38 }) +
    path(WIN_D, { fill: 'none', stroke: '#0b1a2b', 'stroke-width': 8, opacity: 0.6 }) +
    path('M 180,830 L 180,360 C 180,178 386,86 690,86 C 994,86 1200,178 1200,360 L 1200,830', { fill: 'none', stroke: '#567ea0', 'stroke-width': 4, opacity: 0.55 }) +
    path('M 160,830 L 1220,830', { stroke: '#2d506e', 'stroke-width': 22, 'stroke-linecap': 'round' }) +
    archToothBolts() +
    // sill
    rect(140, 834, 1100, 22, { rx: 4, fill: '#22405b' }) + rect(140, 834, 1100, 7, { rx: 3, fill: '#52799b', opacity: 0.65 }) +
    // window sill props: a small plant pot & a mug on left sill
    g('translate(245 834)',
      path('M -16,0 L -12,-26 L 12,-26 L 16,0 Z', { fill: '#a35b3d' }) +
      path('M 0,-26 C 0,-46 -10,-54 -22,-58 M 0,-26 C 2,-48 12,-56 22,-50 M 0,-26 C -2,-44 2,-58 6,-68', { fill: 'none', stroke: '#3f7d67', 'stroke-width': 4, 'stroke-linecap': 'round' }) +
      ellipse(-22, -58, 11, 5, { fill: '#4f9a7a', transform: 'rotate(-28 -22 -58)' }) + ellipse(22, -50, 11, 5, { fill: '#4f9a7a', transform: 'rotate(22 22 -50)' })
    )
  ;

  // left wall clock
  const clock = g('translate(86 330)',
    circle(0, 0, 52, { fill: '#152b41', stroke: 'url(#lr-brass)', 'stroke-width': 9 }) +
    circle(0, 0, 40, { fill: '#e7d8b5' }) +
    (() => {
      let ticks = '';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        ticks += line(Math.cos(a) * 32, Math.sin(a) * 32, Math.cos(a) * 37, Math.sin(a) * 37, { stroke: '#3d3024', 'stroke-width': i % 3 === 0 ? 4 : 2.2 });
      }
      return ticks;
    })() +
    line(0, 0, Math.cos((-60 + t * 2.4) * Math.PI / 180) * 21, Math.sin((-60 + t * 2.4) * Math.PI / 180) * 21, { stroke: '#2a211b', 'stroke-width': 4.5, 'stroke-linecap': 'round' }) +
    line(0, 0, Math.cos((30 + t * 0.21) * Math.PI / 180) * 29, Math.sin((30 + t * 0.21) * Math.PI / 180) * 29, { stroke: '#2a211b', 'stroke-width': 3.2, 'stroke-linecap': 'round' }) +
    circle(0, 0, 4.5, { fill: '#b38244' }) +
    path('M -10,-52 Q 0,-64 10,-52', { fill: 'none', stroke: '#c9954d', 'stroke-width': 4 })
  );

  // right wall star chart + shelf
  const chart = g('translate(1362 350) rotate(-2.5)',
    rect(-74, -104, 148, 208, { rx: 4, fill: '#10293e', stroke: '#b58a52', 'stroke-width': 5 }) +
    rect(-64, -94, 128, 188, { rx: 2, fill: 'none', stroke: '#2f5674', 'stroke-width': 2 }) +
    // constellation doodle
    path('M -44,42 L -20,18 L 6,28 L 22,-10 L 44,-34 M 6,28 L 26,54 M -20,18 L -36,-18 L -10,-34 L 22,-10', { fill: 'none', stroke: '#e2bf72', 'stroke-width': 2, opacity: 0.7 }) +
    [[-44, 42], [-20, 18], [6, 28], [22, -10], [44, -34], [26, 54], [-36, -18], [-10, -34]].map(([x, y]) => star4(x, y, 6, 0, '#ffe4a1', 0.9, true)).join('') +
    circle(16, -62, 19, { fill: 'none', stroke: '#e2bf72', 'stroke-width': 2.5, opacity: 0.75 }) + circle(16, -62, 10, { fill: '#e2bf72', opacity: 0.55 }) +
    path('M -50,78 L 50,78 M -50,88 L 24,88', { stroke: '#7ba4c3', 'stroke-width': 2.5, opacity: 0.5 }) +
    circle(-62, -92, 4.5, { fill: '#c9954d' }) + circle(62, -92, 4.5, { fill: '#c9954d' }) +
    circle(-62, 92, 4.5, { fill: '#c9954d' }) + circle(62, 92, 4.5, { fill: '#c9954d' })
  );
  const shelf = g('translate(1318 676)',
    rect(0, 0, 176, 12, { rx: 3, fill: '#2c4d68' }) + rect(0, 0, 176, 4, { fill: '#6388a8', opacity: 0.55 }) +
    path('M 16,12 L 16,34 L 26,12 M 160,12 L 160,34 L 150,12', { fill: 'none', stroke: '#1a3249', 'stroke-width': 6, 'stroke-linecap': 'round' }) +
    // books
    rect(22, -52, 16, 52, { rx: 2, fill: '#b04a45' }) + rect(40, -44, 14, 44, { rx: 2, fill: '#d6a24e' }) + rect(56, -56, 18, 56, { rx: 2, fill: '#3f7c8c' }) +
    // jars
    rect(104, -32, 26, 32, { rx: 6, fill: '#bfe6f2', opacity: 0.45, stroke: '#8bb9cc', 'stroke-width': 2 }) + rect(108, -38, 18, 8, { rx: 2, fill: '#c9954d' }) +
    circle(117, -12, 5, { fill: '#ffe38a', opacity: 0.9 }) +
    rect(138, -24, 20, 24, { rx: 5, fill: '#bfe6f2', opacity: 0.4, stroke: '#8bb9cc', 'stroke-width': 2 }) + rect(142, -30, 12, 7, { rx: 2, fill: '#c9954d' })
  );

  // ---------- floor
  const floor = rect(0, 918, W, 170, { fill: 'url(#lr-floor)' });
  let planks = '';
  for (let i = -10; i <= 14; i++) {
    const bx = 960 + i * 170;
    planks += line(960 + i * 20, 560, bx, 1090, { stroke: '#1d121c', 'stroke-width': 3, opacity: 0.45 });
  }
  planks += line(0, 972, W, 972, { stroke: '#1d121c', 'stroke-width': 3, opacity: 0.5 }) + line(0, 1034, W, 1034, { stroke: '#1d121c', 'stroke-width': 3.5, opacity: 0.5 });
  const floorClip = `<clipPath id="lr-floorclip"><rect x="0" y="918" width="${W}" height="170"/></clipPath>`;

  // rug
  const rug = g('translate(790 968)',
    ellipse(0, 0, 505, 72, { fill: '#143443', opacity: 0.95 }) +
    ellipse(0, 0, 505, 72, { fill: 'none', stroke: '#c3914d', 'stroke-width': 6 }) +
    ellipse(0, 0, 452, 58, { fill: 'none', stroke: '#2d6574', 'stroke-width': 4 }) +
    ellipse(0, 0, 405, 47, { fill: '#1d4757' }) +
    // zigzag diamonds
    (() => {
      let d = '';
      for (let i = -5; i <= 5; i++) {
        d += path('M 0,-17 L 26,0 L 0,17 L -26,0 Z', { fill: 'none', stroke: i % 2 === 0 ? '#dba65d' : '#4b93a1', 'stroke-width': 3 })
          .replace('<path ', `<path transform="translate(${i * 68} ${Math.abs(i) % 2 ? 6 : -4})" `);
      }
      return d;
    })() +
    ellipse(0, 0, 405, 47, { fill: 'none', stroke: '#0d2533', 'stroke-width': 4, opacity: 0.6 })
  );

  // window light shafts
  const shafts = path('M 450,540 L 620,540 L 340,1090 L 30,1090 Z', { fill: 'url(#lr-shaft)', opacity: 0.9, style: 'mix-blend-mode:screen' }) +
    path('M 705,540 L 880,540 L 680,1090 L 420,1090 Z', { fill: 'url(#lr-shaft)', opacity: 0.75, style: 'mix-blend-mode:screen' }) +
    path('M 960,540 L 1130,540 L 1240,1090 L 990,1090 Z', { fill: 'url(#lr-shaft)', opacity: 0.55, style: 'mix-blend-mode:screen' });

  // static set
  const set = wall + panels + beams + wainscot + trim + win + frame + clock + chart + shelf + floor +
    `<defs>${floorClip}</defs>` + g('', planks, { 'clip-path': 'url(#lr-floorclip)' }) + rug + shafts;

  // lamp
  const lamp = drawLamp({ x: LAMP_X, y: LAMP_Y, scale: 1, t, lit: lampLit, luma, uid: 'lamp' });

  // warm lights + character layer + dust + pools
  const lights =
    hangingLantern(116, 292, t) + wallSconce(1806, 258, t) +
    // contact pools on floor
    ellipse(700, 962, 470, 74, { fill: 'url(#lr-warm-pool)', opacity: 0.5, style: 'mix-blend-mode:screen' }) +
    // cool window light pool
    ellipse(740, 970, 520, 60, { fill: 'url(#lr-cool-pool)', opacity: 0.5, style: 'mix-blend-mode:screen' });

  const dynLampGlow = (lampLit + luma > 0.01)
    ? circle(LAMP_X, LAMP_Y - 404, 760, { fill: 'url(#lr-warm-pool)', opacity: f(clamp(lampLit + luma * 0.8, 0, 1) * 1.1, 3), style: 'mix-blend-mode:screen' })
    : '';

  const motes = dustMotes({ t, x: 250, y: 150, w: 1150, h: 720, count: 36, color: '#ffe7b3', opacity: 0.35 });
  const flashWash = wflash > 0.02 ? rect(170, 70, 1070, 790, { fill: '#bcd4ff', opacity: f(wflash * 0.12, 3), style: 'mix-blend-mode:screen' }) : '';

  return set + dynLampGlow + lamp + lights + flashWash + motes + characters;
}

export const LAMP_ROOM = { lampX: LAMP_X, lampY: LAMP_Y, lampCenterY: LAMP_Y - 404 };
