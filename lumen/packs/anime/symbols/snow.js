// Six-armed crystalline snowflake insert symbol.
import { f, circle, line } from '../../../core/svg.js';

export function snow(t, p) {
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
