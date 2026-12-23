// Hero bird with far flock and animated wings insert symbol.
import { f, path, ellipse, circle, mix } from '../../../core/svg.js';

export function birdSymbol(t, p, accent) {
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
