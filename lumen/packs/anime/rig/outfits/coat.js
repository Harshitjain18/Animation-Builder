// Coat uniform: scarf, shirt V, wide lapels, epaulettes, buttons and belt.
import { path, circle, rect } from '../../../../core/svg.js';

export function coatOutfit(cols) {
  const dk = cols.outfitDark, dp = cols.outfitDeep, lt = cols.outfitLight, warm = cols.outfitWarm;
  const ac = cols.accent, acD = cols.accentDark, acL = cols.accentLight;
  const skin = cols.skin, skinSh = cols.skinShade, ink = cols.line;
  let s = '';
    // high scarf + shirt V + wide lapels + double-breasted buttons + belt
    s += path('M -40 146 L 0 258 L 40 146 Z', { fill: lt });
    s += path('M -26 150 L 0 214 L 26 150 Z', { fill: skin });
    s += path('M -26 150 L 0 214 L 0 180 L -16 150 Z', { fill: skinSh, opacity: 0.7 });
    // scarf wrap
    s += path('M -46 142 C -26 132 26 132 46 142 L 54 170 C 28 184 -28 184 -54 170 Z', { fill: ac, stroke: acD, 'stroke-width': 2.6 });
    s += path('M -38 148 C -14 142 16 142 36 148', { fill: 'none', stroke: acL, 'stroke-width': 4, opacity: 0.65, 'stroke-linecap': 'round' });
    s += path('M -44 162 C -18 170 18 170 46 162', { fill: 'none', stroke: acD, 'stroke-width': 3, opacity: 0.6, 'stroke-linecap': 'round' });
    s += path('M 22 176 C 36 212 42 250 36 292 C 30 274 22 260 12 250 C 16 224 12 198 4 176 Z', { fill: acD, stroke: acD, 'stroke-width': 2 });
    s += path('M 20 184 C 28 214 32 244 30 272', { fill: 'none', stroke: acL, 'stroke-width': 2.6, opacity: 0.4, 'stroke-linecap': 'round' });
    // lapels
    const lapL = 'M -42 148 L -118 178 L -64 266 L -6 318 L -22 216 Z';
    const lapR = 'M 42 148 L 118 178 L 64 266 L 6 318 L 22 216 Z';
    s += path(lapL, { fill: lt });
    s += path(lapR, { fill: lt });
    s += path('M -42 148 L -118 178 L -104 206 L -34 170 Z', { fill: warm, opacity: 0.45 });
    s += path('M -118 178 L -64 266 L -46 282 L -96 190 Z', { fill: dk, opacity: 0.45 });
    s += path(lapL, { fill: 'none', stroke: ink, 'stroke-width': 2.6, opacity: 0.55, 'stroke-linejoin': 'round' });
    s += path(lapR, { fill: 'none', stroke: ink, 'stroke-width': 2.6, opacity: 0.55, 'stroke-linejoin': 'round' });
    s += path('M -88 196 L -104 198 L -78 242', { fill: 'none', stroke: dk, 'stroke-width': 2.6, opacity: 0.6, 'stroke-linejoin': 'round' });
    s += path('M 88 196 L 104 198 L 78 242', { fill: 'none', stroke: dk, 'stroke-width': 2.6, opacity: 0.6, 'stroke-linejoin': 'round' });
    // placket + buttons
    s += path('M 0 318 L 0 430', { fill: 'none', stroke: dp, 'stroke-width': 4, opacity: 0.55 });
    for (const [bx, by2] of [[-28, 344], [28, 344], [-28, 392], [28, 392]]) {
      s += circle(bx, by2, 8.5, { fill: acD, stroke: ink, 'stroke-width': 2, opacity: 0.95 });
      s += circle(bx - 2, by2 - 2, 2.6, { fill: acL, opacity: 0.65 });
    }
    // epaulettes
    s += path('M -124 182 L -64 164 L -58 178 L -120 198 Z', { fill: dk, stroke: ink, 'stroke-width': 2, opacity: 0.85, 'stroke-linejoin': 'round' });
    s += path('M 124 182 L 64 164 L 58 178 L 120 198 Z', { fill: dk, stroke: ink, 'stroke-width': 2, opacity: 0.85, 'stroke-linejoin': 'round' });
    s += circle(-112, 186, 4, { fill: acD }) + circle(112, 186, 4, { fill: acD });
    // belt band
    s += path('M -200 402 C -100 412 100 412 200 402 L 204 426 C 100 436 -100 436 -204 426 Z', { fill: dp, opacity: 0.85 });
    s += path('M -198 406 C -100 416 100 416 198 406', { fill: 'none', stroke: lt, 'stroke-width': 2.2, opacity: 0.3 });
    s += rect(-22, 404, 44, 26, { rx: 4, fill: ac, stroke: acD, 'stroke-width': 3 });
    s += rect(-11, 411, 22, 12, { rx: 2, fill: acD, opacity: 0.85 });
    // folds / pocket lines
    s += path('M -132 300 C -118 328 -100 346 -78 358', { fill: 'none', stroke: dp, 'stroke-width': 3.4, opacity: 0.42, 'stroke-linecap': 'round' });
    s += path('M 128 312 C 116 336 100 352 78 362', { fill: 'none', stroke: dp, 'stroke-width': 3, opacity: 0.34, 'stroke-linecap': 'round' });
    s += path('M 64 300 L 132 294 L 134 332 L 72 340 Z', { fill: 'none', stroke: dp, 'stroke-width': 2.6, opacity: 0.45, 'stroke-linejoin': 'round' });
  return s;
}
