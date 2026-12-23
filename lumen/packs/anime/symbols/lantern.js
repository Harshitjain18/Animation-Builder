// Paper lantern trio insert symbol with warm glow.
import { f, path, ellipse, circle, rect, line } from '../../../core/svg.js';

export function lantern(t, p, accent) {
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
