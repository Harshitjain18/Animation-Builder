// Sailor uniform: chest V, collar wings with piping, cuff bands, folds and bow.
import { mix, path, ellipse, line } from '../../../../core/svg.js';

export function sailorOutfit(cols) {
  const dk = cols.outfitDark, lt = cols.outfitLight;
  const ac = cols.accent, acD = cols.accentDark, acL = cols.accentLight;
  const skin = cols.skin, skinSh = cols.skinShade, skinDp = cols.skinDeep;
  let s = '';
    const collar = mix(cols.outfit, cols.line, 0.72);
    const collarSh = mix(collar, cols.line, 0.42);
    const collarHi = mix(collar, cols.rim, 0.24);
    // chest V opening
    s += path('M -42 148 L 0 276 L 42 148 Z', { fill: skin });
    s += path('M -42 148 L 0 276 L 0 240 L -30 148 Z', { fill: skinSh, opacity: 0.7 });
    s += path('M -38 148 L 38 148 L 30 160 L -30 160 Z', { fill: skinSh, opacity: 0.5 });
    s += path('M -24 172 C -18 178 -10 183 -2 185', { fill: 'none', stroke: skinDp, 'stroke-width': 2, opacity: 0.45, 'stroke-linecap': 'round' });
    s += path('M 24 172 C 18 178 10 183 2 185', { fill: 'none', stroke: skinDp, 'stroke-width': 2, opacity: 0.36, 'stroke-linecap': 'round' });
    s += line(0, 196, 0, 248, { stroke: skinSh, 'stroke-width': 2.4, opacity: 0.34, 'stroke-linecap': 'round' });
    // sailor collar wings
    const wingL = 'M -44 148 L -166 194 L -114 266 L 0 304 L -36 158 Z';
    const wingR = 'M 44 148 L 166 194 L 114 266 L 0 304 L 36 158 Z';
    s += path(wingL, { fill: collar });
    s += path(wingR, { fill: collar });
    s += path('M -44 148 L -166 194 L -146 214 C -108 194 -74 178 -44 166 Z', { fill: collarHi, opacity: 0.32 });
    s += path('M -44 160 L -150 202 L -112 256 L -4 292 Z', { fill: collarSh, opacity: 0.38 });
    // white piping along the wing edge + inner edge
    s += path('M -52 160 L -154 199 L -110 256 L -8 290', { fill: 'none', stroke: lt, 'stroke-width': 4.5, opacity: 0.9, 'stroke-linejoin': 'round' });
    s += path('M 52 160 L 154 199 L 110 256 L 8 290', { fill: 'none', stroke: lt, 'stroke-width': 4.5, opacity: 0.9, 'stroke-linejoin': 'round' });
    s += path('M -60 172 L -142 203 L -105 243 L -12 274', { fill: 'none', stroke: lt, 'stroke-width': 2.2, opacity: 0.55, 'stroke-linejoin': 'round' });
    s += path('M 60 172 L 142 203 L 105 243 L 12 274', { fill: 'none', stroke: lt, 'stroke-width': 2.2, opacity: 0.55, 'stroke-linejoin': 'round' });
    s += path(wingL, { fill: 'none', stroke: cols.line, 'stroke-width': 2.6, opacity: 0.5, 'stroke-linejoin': 'round' });
    s += path(wingR, { fill: 'none', stroke: cols.line, 'stroke-width': 2.6, opacity: 0.5, 'stroke-linejoin': 'round' });
    // sleeve cuff bands
    s += path('M -186 356 C -198 374 -206 394 -210 414', { fill: 'none', stroke: collar, 'stroke-width': 10, opacity: 0.85, 'stroke-linecap': 'round' });
    s += path('M 186 356 C 198 374 206 394 210 414', { fill: 'none', stroke: collar, 'stroke-width': 10, opacity: 0.85, 'stroke-linecap': 'round' });
    s += path('M -186 350 C -198 368 -206 388 -211 406', { fill: 'none', stroke: lt, 'stroke-width': 2.4, opacity: 0.6, 'stroke-linecap': 'round' });
    s += path('M 186 350 C 198 368 206 388 211 406', { fill: 'none', stroke: lt, 'stroke-width': 2.4, opacity: 0.6, 'stroke-linecap': 'round' });
    // cloth folds
    s += path('M -122 300 C -108 326 -92 344 -70 356', { fill: 'none', stroke: dk, 'stroke-width': 3.4, opacity: 0.42, 'stroke-linecap': 'round' });
    s += path('M 120 316 C 106 338 90 352 68 362', { fill: 'none', stroke: dk, 'stroke-width': 3, opacity: 0.34, 'stroke-linecap': 'round' });
    s += path('M -84 390 C -58 402 -26 408 6 408', { fill: 'none', stroke: dk, 'stroke-width': 3, opacity: 0.3, 'stroke-linecap': 'round' });
    // ribbon bow
    const by = 300;
    s += path(`M -6 ${by + 6} C -20 ${by + 38} -30 ${by + 66} -34 ${by + 96} L -18 ${by + 84} L -10 ${by + 98} C -8 ${by + 68} -2 ${by + 36} 2 ${by + 8} Z`, { fill: ac, stroke: acD, 'stroke-width': 2.4, 'stroke-linejoin': 'round' });
    s += path(`M 6 ${by + 6} C 20 ${by + 38} 30 ${by + 66} 34 ${by + 96} L 18 ${by + 84} L 10 ${by + 98} C 8 ${by + 68} 2 ${by + 36} -2 ${by + 8} Z`, { fill: ac, stroke: acD, 'stroke-width': 2.4, 'stroke-linejoin': 'round' });
    s += path(`M -8 ${by + 18} C -16 ${by + 44} -22 ${by + 66} -24 ${by + 86}`, { fill: 'none', stroke: acL, 'stroke-width': 3, opacity: 0.55, 'stroke-linecap': 'round' });
    s += path(`M -4 ${by} C -26 ${by - 26} -52 ${by - 18} -46 ${by + 6} C -40 ${by + 26} -18 ${by + 22} -4 ${by + 6} Z`, { fill: ac, stroke: acD, 'stroke-width': 2.6, 'stroke-linejoin': 'round' });
    s += path(`M 4 ${by} C 26 ${by - 26} 52 ${by - 18} 46 ${by + 6} C 40 ${by + 26} 18 ${by + 22} 4 ${by + 6} Z`, { fill: ac, stroke: acD, 'stroke-width': 2.6, 'stroke-linejoin': 'round' });
    s += path(`M -40 ${by - 4} C -34 ${by - 14} -22 ${by - 14} -16 ${by - 6}`, { fill: 'none', stroke: acL, 'stroke-width': 3.4, opacity: 0.7, 'stroke-linecap': 'round' });
    s += path(`M 40 ${by - 4} C 34 ${by - 14} 22 ${by - 14} 16 ${by - 6}`, { fill: 'none', stroke: acL, 'stroke-width': 3.4, opacity: 0.7, 'stroke-linecap': 'round' });
    s += path(`M -22 ${by + 4} C -14 ${by + 10} -8 ${by + 12} -4 ${by + 8}`, { fill: 'none', stroke: acD, 'stroke-width': 2.4, opacity: 0.6, 'stroke-linecap': 'round' });
    s += path(`M 22 ${by + 4} C 14 ${by + 10} 8 ${by + 12} 4 ${by + 8}`, { fill: 'none', stroke: acD, 'stroke-width': 2.4, opacity: 0.6, 'stroke-linecap': 'round' });
    s += ellipse(0, by + 2, 9.5, 11.5, { fill: ac, stroke: acD, 'stroke-width': 2.6 });
    s += ellipse(-2, by - 1, 3.2, 4.4, { fill: acL, opacity: 0.7 });
  return s;
}
