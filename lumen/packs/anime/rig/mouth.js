// Deterministic mouth shapes: Rhubarb visemes + expression mouths.
import { clamp, f, path, ellipse, line, rect } from '../../../core/svg.js';

export function drawMouth(expression, speech, cols) {
  const lip = cols.line;
  const inner = '#5a2438';
  const tongue = '#d96a7e';
  if (speech && speech.talking) {
    const op = 0.55 + 0.45 * clamp(speech.amp, 0, 1);
    const shape = speech.shape || 'C';
    const open = (rx, ry) => {
      const h = ry * op;
      let s = ellipse(0, 80 + h * 0.25, rx, h, { fill: inner, stroke: lip, 'stroke-width': 3 });
      if (h > 6) s += ellipse(0, 82 + h * 0.55, rx * 0.62, h * 0.38, { fill: tongue, opacity: 0.85 });
      return s;
    };
    // Rhubarb-style mouth shapes (A-H, X rest).
    if (shape === 'A') {
      return path('M -16 80 Q 0 82 16 80', { fill: 'none', stroke: lip, 'stroke-width': 4.2, 'stroke-linecap': 'round' }) +
        path('M -10 75 Q 0 77 10 75', { fill: 'none', stroke: lip, 'stroke-width': 2, opacity: 0.45, 'stroke-linecap': 'round' });
    }
    if (shape === 'B') {
      const h = 3 + 3 * op;
      return path(`M -18 ${f(80 - h)} Q 0 ${f(77 - h)} 18 ${f(80 - h)} L 17 ${f(80 + h)} Q 0 ${f(83 + h)} -17 ${f(80 + h)} Z`, { fill: '#fffdf8', stroke: lip, 'stroke-width': 2.6, 'stroke-linejoin': 'round' }) +
        line(-13, 81, 13, 81, { stroke: lip, 'stroke-width': 1.3, opacity: 0.4 }) +
        line(-13, 82 + h * 0.35, 13, 82 + h * 0.35, { stroke: lip, 'stroke-width': 1.2, opacity: 0.28 });
    }
    if (shape === 'C') return open(15, 11);
    if (shape === 'D') return open(19, 16);
    if (shape === 'E') return open(12.5, 14);
    if (shape === 'F') return open(8.5, 10);
    if (shape === 'G') {
      return path('M -14 74 L 14 74 L 11 87 Q 0 91 -11 87 Z', { fill: inner, stroke: lip, 'stroke-width': 3 }) +
        rect(-10, 74.5, 20, 5, { rx: 1.5, fill: '#fffdf8' });
    }
    if (shape === 'H') {
      const h = 11 + 3 * op;
      let s = ellipse(0, 80 + h * 0.25, 18, h, { fill: inner, stroke: lip, 'stroke-width': 3 });
      s += ellipse(0, 77 + h * 0.8, 10, h * 0.42, { fill: tongue, opacity: 0.9 });
      s += line(-7, 71 + h * 0.9, -1, 76 + h * 0.9, { stroke: '#fffdf8', 'stroke-width': 1.6, opacity: 0.5, 'stroke-linecap': 'round' });
      return s;
    }
    return path('M -13 80 Q 0 83 13 80', { fill: 'none', stroke: lip, 'stroke-width': 3.6, 'stroke-linecap': 'round' });
  }
  switch (expression) {
    case 'smile':
      return path('M -20 75 Q 0 96 20 75 Q 0 85 -20 75 Z', { fill: inner, stroke: lip, 'stroke-width': 3, 'stroke-linejoin': 'round' });
    case 'soft':
      return path('M -12 77 Q 0 85 12 77', { fill: 'none', stroke: lip, 'stroke-width': 3.4, 'stroke-linecap': 'round' });
    case 'sad':
      return path('M -11 84 Q 0 77 11 84', { fill: 'none', stroke: lip, 'stroke-width': 3.2, 'stroke-linecap': 'round' });
    case 'surprise':
      return ellipse(0, 82, 7, 9, { fill: inner, stroke: lip, 'stroke-width': 3 });
    case 'angry':
      return path('M -14 83 Q 0 75 14 83', { fill: 'none', stroke: lip, 'stroke-width': 3.6, 'stroke-linecap': 'round' });
    case 'resolve':
      return path('M -13 80 L 13 79', { fill: 'none', stroke: lip, 'stroke-width': 4, 'stroke-linecap': 'round' });
    default:
      return path('M -12 79 Q 0 84 12 79', { fill: 'none', stroke: lip, 'stroke-width': 3.4, 'stroke-linecap': 'round' });
  }
}
