// Insert / accent symbols for the anime pack: snow, petal, letter, star, bird, lantern.
// Pure SVG, drawn around local origin (0,0); callers scale/position with a transform.
import { TAU, f, path, ellipse, circle, rect, line, polygon, mix, shade, esc, text, hash } from '../../core/svg.js';

function snow(t, p) {
  const rot = t * 14;
  const col = '#f4fbff';
  let arms = '';
  for (let i = 0; i < 6; i++) {
    const a = i * 60;
    arms += `<g transform="rotate(${a})">` +
      line(0, 0, 0, -88, { stroke: col, 'stroke-width': 7, 'stroke-linecap': 'round' }) +
      line(0, -56, -20, -74, { stroke: col, 'stroke-width': 5, 'stroke-linecap': 'round' }) +
      line(0, -56, 20, -74, { stroke: col, 'stroke-width': 5, 'stroke-linecap': 'round' }) +
      line(0, -76, -12, -90, { stroke: col, 'stroke-width': 4, 'stroke-linecap': 'round' }) +
      line(0, -76, 12, -90, { stroke: col, 'stroke-width': 4, 'stroke-linecap': 'round' }) +
      circle(0, -88, 5, { fill: '#ffffff' }) +
      '</g>';
  }
  return `<g transform="rotate(${f(rot, 2)})">` +
    circle(0, 0, 126, { fill: col, opacity: 0.12 }) +
    `<g opacity="0.32" transform="scale(1.12)">${arms}</g>` +
    arms +
    circle(0, 0, 20, { fill: 'none', stroke: col, 'stroke-width': 6 }) +
    circle(0, 0, 9, { fill: '#ffffff' }) +
    '</g>';
}

function petal(t, p) {
  const col = p ? '#ffc2d4' : '#ffc2d4';
  const rot = Math.sin(t * 0.9) * 12;
  const y = Math.sin(t * 1.3) * 10;
  const shape = 'M 0 96 C -16 76 -62 52 -58 8 C -54 -38 -22 -72 -4 -80 L 0 -62 L 4 -80 C 22 -72 54 -38 58 8 C 62 52 16 76 0 96 Z';
  let s = ellipse(0, 8, 130, 124, { fill: '#ffd9e4', opacity: 0.14 });
  s += `<g transform="translate(0 ${f(y)}) rotate(${f(rot, 2)})">`;
  for (let i = 0; i < 5; i++) {
    const a = i * 72 + t * 12;
    const sc = 0.42 + (i % 2) * 0.12;
    s += `<g transform="rotate(${f(a, 1)}) translate(0 -66) scale(${sc})">` +
      path(shape, { fill: col, opacity: 0.75, transform: 'translate(0 -60)' }) + '</g>';
  }
  for (let i = 0; i < 7; i++) {
    const a = i * 51.4 + t * 20;
    const r = 64 + (i % 3) * 26;
    s += path('M 0 -6 C 6 -8 9 -2 5 3 C 0 5 -6 3 -6 -1 Z', { fill: col, opacity: 0.7, transform: `rotate(${f(a, 1)}) translate(0 ${-r})` });
  }
  s += `<g transform="scale(1.25)">` +
    path(shape, { fill: col }) +
    path('M 0 88 C -10 66 -40 42 -36 6 C -34 -26 -16 -52 -3 -62', { fill: 'none', stroke: '#ffffff', 'stroke-width': 4, opacity: 0.55, 'stroke-linecap': 'round' }) +
    path('M 0 60 C 12 42 30 24 32 0', { fill: 'none', stroke: '#ffffff', 'stroke-width': 3, opacity: 0.4, 'stroke-linecap': 'round' }) +
    '</g>';
  s += '</g>';
  return s;
}

function letter(t, p) {
  const y = Math.sin(t * 1.2) * 10;
  const rot = -8 + Math.sin(t * 0.8) * 3;
  const cream = '#fff6e2';
  let s = ellipse(0, 12, 150, 120, { fill: p ? p.sunGlow : '#ffcf8e', opacity: 0.16 });
  s += `<g transform="translate(0 ${f(y)}) rotate(${f(rot, 2)})">`;
  s += `<g transform="rotate(7) translate(10 -18)">` +
    rect(-76, -92, 152, 190, { rx: 6, fill: '#fffaf0', stroke: '#e3cfa8', 'stroke-width': 2 }) +
    [0, 1, 2, 3, 4].map((i) => line(-52, -62 + i * 22, 42 - (i % 3) * 22, -62 + i * 22, { stroke: '#b9a583', 'stroke-width': 4, opacity: 0.5, 'stroke-linecap': 'round' })).join('') +
    '</g>';
  s += rect(-92, -58, 184, 124, { rx: 8, fill: cream, stroke: '#e3cfa8', 'stroke-width': 2.5 });
  s += path('M -92 -56 L 0 16 L 92 -56', { fill: 'none', stroke: '#c9b389', 'stroke-width': 4, 'stroke-linejoin': 'round' });
  s += path('M -92 64 L -26 0 M 92 64 L 26 0', { fill: 'none', stroke: '#c9b389', 'stroke-width': 3, opacity: 0.6 });
  const seal = p ? p.accent || '#e2607a' : '#e2607a';
  s += circle(0, 18, 20, { fill: seal, opacity: 0.95 });
  s += path('M 0 29 C -12 20 -15 11 -8 6 C -3 3 0 8 0 12 C 0 8 3 3 8 6 C 15 11 12 20 0 29 Z', { fill: '#fff6e2', opacity: 0.92 });
  s += '</g>';
  return s;
}

function star(t, p, accent) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const r = i % 2 === 0 ? 96 : 42;
    pts.push(`${f(Math.cos(a) * r)},${f(Math.sin(a) * r)}`);
  }
  const col = p ? p.window : '#ffe6a6';
  const y = Math.sin(t * 1.5) * 8;
  let s = ellipse(0, 0, 150, 150, { fill: p ? p.sun : '#fff6dc', opacity: 0.18 });
  // shooting trail
  s += path('M 96 -70 L 360 -160 L 330 -110 Z', { fill: col, opacity: 0.22 });
  s += path('M 80 -56 L 250 -104', { fill: 'none', stroke: col, 'stroke-width': 5, opacity: 0.35, 'stroke-linecap': 'round' });
  for (let i = 0; i < 5; i++) {
    const sx = 130 + i * 48 + Math.sin(t * 2 + i) * 8;
    const sy = -44 - i * 22 + Math.cos(t * 1.8 + i) * 6;
    s += polygon(starPoints(8 - i * 0.6), { fill: col, opacity: f(0.7 - i * 0.1, 2), transform: `translate(${f(sx)} ${f(sy)}) rotate(${f(t * 40 + i * 18, 1)})` });
  }
  s += `<g transform="translate(0 ${f(y)}) rotate(${f(Math.sin(t * 0.7) * 6, 2)})">` +
    polygon(pts.join(' '), { fill: col, stroke: shade(col, 0.35), 'stroke-width': 4, 'stroke-linejoin': 'round' }) +
    polygon(starPoints(44), { fill: '#ffffff', opacity: 0.35, transform: 'translate(-14 -18)' }) +
    circle(26, 22, 8, { fill: '#ffffff', opacity: 0.55 }) +
    '</g>';
  return s;
}

function starPoints(r) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const rr = i % 2 === 0 ? r : r * 0.44;
    pts.push(`${f(Math.cos(a) * rr)},${f(Math.sin(a) * rr)}`);
  }
  return pts.join(' ');
}

function birdSymbol(t, p, accent) {
  const col = p ? mix(p.ink, p.mid, 0.25) : '#1b2338';
  const light = p ? p.cloud : '#ffffff';
  let s = ellipse(0, 24, 170, 140, { fill: p ? p.sun : '#ffe6a6', opacity: 0.16 });
  // far flock
  for (let i = 0; i < 7; i++) {
    const bx = -110 + i * 42 + Math.sin(t * 0.7 + i) * 10;
    const by = -86 - (i % 3) * 26 + Math.cos(t * 0.9 + i * 1.3) * 6;
    const fl = 7 + Math.sin(t * 5 + i * 1.4) * 4;
    s += path(`M ${f(bx - 13)} ${f(by)} Q ${f(bx - 5)} ${f(by - fl)} ${f(bx)} ${f(by)} Q ${f(bx + 5)} ${f(by - fl)} ${f(bx + 13)} ${f(by)}`, { fill: 'none', stroke: col, 'stroke-width': 2.6, opacity: 0.45, 'stroke-linecap': 'round' });
  }
  // hero bird with animated wings
  const y = Math.sin(t * 1.6) * 8;
  const flap = Math.sin(t * 4.2) * 22;
  s += `<g transform="translate(0 ${f(y)})">` +
    path(`M 0 -8 C -30 -66 -86 -74 -116 ${-40 - flap} C -76 -52 -42 -34 -10 4 Z`, { fill: col }) +
    path(`M 0 -8 C 30 -66 86 -74 116 ${-40 - flap} C 76 -52 42 -34 10 4 Z`, { fill: col }) +
    ellipse(0, 8, 34, 44, { fill: col }) +
    path('M -20 44 L 0 96 L 20 44 Z', { fill: col, opacity: 0.85 }) +
    circle(-10, -4, 4, { fill: light, opacity: 0.9 }) + circle(10, -4, 4, { fill: light, opacity: 0.9 }) +
    `<g transform="rotate(${f(flap * 0.9, 1)} -116 -40)">` +
    path('M -116 -40 C -150 -52 -172 -40 -178 -24 C -160 -30 -140 -28 -120 -22 Z', { fill: col, opacity: 0.75 }) + '</g>' +
    '</g>';
  return s;
}

function lantern(t, p, accent) {
  const warm = '#ffd27f';
  const deep = '#c86a3a';
  const glow = p ? p.sunGlow : '#ffb56e';
  function one(x, y, sc, phase, op) {
    const bob = Math.sin(t * 1.1 + phase) * 8;
    return `<g transform="translate(${f(x)} ${f(y + bob)}) scale(${f(sc, 2)})" opacity="${op}">` +
      ellipse(0, 0, 84, 110, { fill: glow, opacity: 0.26 }) +
      line(0, -98, 0, -72, { stroke: deep, 'stroke-width': 4 }) +
      rect(-20, -74, 40, 12, { rx: 3, fill: deep }) +
      rect(-42, -62, 84, 124, { rx: 34, fill: warm }) +
      rect(-42, -62, 84, 124, { rx: 34, fill: 'none', stroke: deep, 'stroke-width': 4, opacity: 0.55 }) +
      [-24, -8, 8, 24].map((rx) => path(`M ${rx} -58 C ${rx * 1.16} -16 ${rx * 1.16} 24 ${rx} 58`, { fill: 'none', stroke: deep, 'stroke-width': 2.5, opacity: 0.4 })).join('') +
      rect(-20, 62, 40, 12, { rx: 3, fill: deep }) +
      line(0, 74, 0, 96, { stroke: deep, 'stroke-width': 4 }) +
      path('M -8 96 L 8 96 L 4 122 L -4 122 Z', { fill: deep, opacity: 0.85 }) +
      circle(0, -4, 26, { fill: '#fff6cf', opacity: 0.75 }) +
      '</g>';
  }
  let s = one(92, 18, 0.52, 2.1, 0.75) + one(-96, 34, 0.42, 1.2, 0.55);
  s += one(0, Math.sin(t * 1.1) * 8, 1.05, 0, 1);
  return s;
}

export function symbolSvg(name, t, palette, accent) {
  switch (name) {
    case 'snow': return snow(t, palette);
    case 'letter': return letter(t, palette);
    case 'star': return star(t, palette, accent);
    case 'bird': return birdSymbol(t, palette, accent);
    case 'lantern': return lantern(t, palette, accent);
    case 'petal':
    default: return petal(t, palette);
  }
}

export const SYMBOL_NAMES = ['snow', 'petal', 'letter', 'star', 'bird', 'lantern'];
