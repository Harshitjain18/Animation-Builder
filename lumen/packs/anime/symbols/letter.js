// Sealed folded letter insert symbol with warm halo.
import { f, path, ellipse, circle, rect, line } from '../../../core/svg.js';

export function letter(t, p) {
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
