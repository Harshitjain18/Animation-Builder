// Layered cherry-petal rosette insert symbol.
import { f, path, ellipse } from '../../../core/svg.js';

export function petal(t, p) {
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
