// Shirt + tie: collar flaps, placket buttons, pocket, tie and cuffs.
import { path, circle, line } from '../../../../core/svg.js';

export function shirtOutfit(cols) {
  const dk = cols.outfitDark, dp = cols.outfitDeep, lt = cols.outfitLight;
  const ac = cols.accent, acD = cols.accentDark, acL = cols.accentLight;
  const skin = cols.skin, skinSh = cols.skinShade;
  let s = '';
    // shirt + tie
    s += path('M -34 148 L 0 202 L 34 148 Z', { fill: skin });
    s += path('M -34 148 L 0 202 L 0 174 L -22 148 Z', { fill: skinSh, opacity: 0.65 });
    // collar flaps
    s += path('M -34 148 L -76 164 L -42 214 L -4 192 Z', { fill: lt, stroke: dk, 'stroke-width': 2.4, 'stroke-linejoin': 'round' });
    s += path('M 34 148 L 76 164 L 42 214 L 4 192 Z', { fill: lt, stroke: dk, 'stroke-width': 2.4, 'stroke-linejoin': 'round' });
    s += path('M -34 148 L -76 164 L -68 178 L -30 160 Z', { fill: dk, opacity: 0.45 });
    s += path('M 34 148 L 76 164 L 68 178 L 30 160 Z', { fill: dk, opacity: 0.4 });
    // placket + buttons
    s += path('M -13 198 L -13 430 L 13 430 L 13 198 Z', { fill: lt, opacity: 0.5 });
    s += line(-13, 198, -13, 430, { stroke: dk, 'stroke-width': 2, opacity: 0.5 });
    s += line(13, 198, 13, 430, { stroke: dk, 'stroke-width': 2, opacity: 0.5 });
    for (const by2 of [236, 290, 344, 398]) {
      s += circle(0, by2, 6, { fill: lt, stroke: dk, 'stroke-width': 2 });
      s += circle(-1.5, by2 - 1.5, 1.8, { fill: dp, opacity: 0.55 });
    }
    // chest pocket (viewer left)
    s += path('M -112 246 L -58 242 L -56 302 L -108 306 Z', { fill: lt, opacity: 0.4, stroke: dk, 'stroke-width': 2.2, 'stroke-opacity': 0.65, 'stroke-linejoin': 'round' });
    s += line(-110, 258, -58, 254, { stroke: dk, 'stroke-width': 2, opacity: 0.45 });
    // tie
    s += path('M -15 188 L 0 180 L 15 188 L 10 216 L -10 216 Z', { fill: ac, stroke: acD, 'stroke-width': 2.4, 'stroke-linejoin': 'round' });
    s += path('M -10 214 L 10 214 L 20 320 L 0 344 L -20 320 Z', { fill: ac, stroke: acD, 'stroke-width': 2.6, 'stroke-linejoin': 'round' });
    s += path('M -10 214 L 0 216 L 0 340 L -20 320 Z', { fill: acD, opacity: 0.4 });
    s += path('M 4 226 L 12 316', { fill: 'none', stroke: acL, 'stroke-width': 3, opacity: 0.55, 'stroke-linecap': 'round' });
    s += path('M -8 246 L 12 262 M -11 276 L 14 294', { fill: 'none', stroke: acD, 'stroke-width': 2.6, opacity: 0.5 });
    // cuffs + folds
    s += path('M -196 386 C -200 400 -204 414 -206 428', { fill: 'none', stroke: dk, 'stroke-width': 12, opacity: 0.65, 'stroke-linecap': 'round' });
    s += path('M 196 386 C 200 400 204 414 206 428', { fill: 'none', stroke: dk, 'stroke-width': 12, opacity: 0.65, 'stroke-linecap': 'round' });
    s += path('M -122 276 C -112 308 -98 332 -80 348', { fill: 'none', stroke: dk, 'stroke-width': 3.4, opacity: 0.42, 'stroke-linecap': 'round' });
    s += path('M 124 284 C 114 312 100 334 82 350', { fill: 'none', stroke: dk, 'stroke-width': 3, opacity: 0.36, 'stroke-linecap': 'round' });
    s += path('M -76 376 C -50 390 -22 396 4 396', { fill: 'none', stroke: dk, 'stroke-width': 3, opacity: 0.3, 'stroke-linecap': 'round' });
  return s;
}
