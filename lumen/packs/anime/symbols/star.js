// Shooting star insert symbol with trailing mini-stars.
import { f, path, ellipse, circle, polygon, shade } from '../../../core/svg.js';

export function star(t, p, accent) {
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
