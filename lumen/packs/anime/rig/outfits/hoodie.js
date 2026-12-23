// Hoodie: neckline, hood folds, drawstrings, kangaroo pocket and ribbed hem.
import { path, circle, rect, line } from '../../../../core/svg.js';

export function hoodieOutfit(cols) {
  const dk = cols.outfitDark, dp = cols.outfitDeep, lt = cols.outfitLight;
  const ac = cols.accent, acD = cols.accentDark, skin = cols.skin, skinSh = cols.skinShade;
  const ink = cols.line;
  let s = '';
    // neckline opening skin
    s += path('M -40 148 C -34 190 -18 208 0 210 C 18 208 34 190 40 148 Z', { fill: skin });
    s += path('M -34 152 C -26 182 -12 196 0 198 L -10 152 Z', { fill: skinSh, opacity: 0.65 });
    // hood ring (outer fold + inner shadow + rolled edge)
    s += path('M -104 204 C -128 160 -94 116 -40 112 C -20 110 -8 118 -4 132 L -30 156 C -58 154 -70 170 -54 198 Z', { fill: dk, stroke: ink, 'stroke-width': 2.4, 'stroke-opacity': 0.5, 'stroke-linejoin': 'round' });
    s += path('M 104 204 C 128 160 94 116 40 112 C 20 110 8 118 4 132 L 30 156 C 58 154 70 170 54 198 Z', { fill: dk, stroke: ink, 'stroke-width': 2.4, 'stroke-opacity': 0.5, 'stroke-linejoin': 'round' });
    s += path('M -88 190 C -102 158 -78 130 -40 128 C -26 128 -16 134 -14 146', { fill: 'none', stroke: lt, 'stroke-width': 4, opacity: 0.42, 'stroke-linecap': 'round' });
    s += path('M 88 190 C 102 158 78 130 40 128 C 26 128 16 134 14 146', { fill: 'none', stroke: lt, 'stroke-width': 4, opacity: 0.5, 'stroke-linecap': 'round' });
    s += path('M -46 196 C -28 214 28 214 46 196', { fill: 'none', stroke: dp, 'stroke-width': 5, opacity: 0.6, 'stroke-linecap': 'round' });
    // drawstrings
    s += path('M -18 166 C -24 206 -22 246 -16 288', { fill: 'none', stroke: lt, 'stroke-width': 5, 'stroke-linecap': 'round' });
    s += path('M 18 166 C 24 206 22 246 16 288', { fill: 'none', stroke: lt, 'stroke-width': 5, 'stroke-linecap': 'round' });
    s += path('M -18 164 C -24 204 -22 244 -16 286', { fill: 'none', stroke: dp, 'stroke-width': 1.8, opacity: 0.4, 'stroke-linecap': 'round' });
    s += path('M 18 164 C 24 204 22 244 16 286', { fill: 'none', stroke: dp, 'stroke-width': 1.8, opacity: 0.4, 'stroke-linecap': 'round' });
    s += circle(-16, 290, 5, { fill: ac, stroke: acD, 'stroke-width': 1.8 }) + circle(16, 290, 5, { fill: ac, stroke: acD, 'stroke-width': 1.8 });
    // kangaroo pocket
    s += path('M -128 342 L 128 342 L 150 414 L -150 414 Z', { fill: dk, opacity: 0.45 });
    s += path('M -128 342 L 128 342', { fill: 'none', stroke: dp, 'stroke-width': 4, opacity: 0.65, 'stroke-linecap': 'round' });
    s += path('M -128 342 L -92 372 L -150 414', { fill: 'none', stroke: dp, 'stroke-width': 3.6, opacity: 0.6, 'stroke-linejoin': 'round' });
    s += path('M 128 342 L 92 372 L 150 414', { fill: 'none', stroke: dp, 'stroke-width': 3.6, opacity: 0.6, 'stroke-linejoin': 'round' });
    s += path('M -122 350 L 122 350', { fill: 'none', stroke: lt, 'stroke-width': 2.4, opacity: 0.35, 'stroke-linecap': 'round' });
    // ribbed hem
    s += rect(-230, 408, 460, 30, { fill: dk, opacity: 0.75 });
    for (let x = -206; x <= 206; x += 26) s += line(x, 410, x, 434, { stroke: dp, 'stroke-width': 2.4, opacity: 0.36 });
    // folds
    s += path('M -126 246 C -116 274 -102 294 -82 308', { fill: 'none', stroke: dp, 'stroke-width': 3.4, opacity: 0.42, 'stroke-linecap': 'round' });
    s += path('M 128 256 C 116 282 100 300 80 312', { fill: 'none', stroke: dp, 'stroke-width': 3.2, opacity: 0.36, 'stroke-linecap': 'round' });
    s += path('M 60 252 C 78 274 84 300 80 324', { fill: 'none', stroke: dk, 'stroke-width': 3, opacity: 0.5, 'stroke-linecap': 'round' });
  return s;
}
