// Dress: sweetheart neckline, lace trim, puff sleeves, waist sash and pleated skirt.
import { path, ellipse, circle } from '../../../../core/svg.js';

export function dressOutfit(cols) {
  const base = cols.outfit, dk = cols.outfitDark, dp = cols.outfitDeep, lt = cols.outfitLight;
  const ac = cols.accent, acD = cols.accentDark, acL = cols.accentLight;
  const skin = cols.skin, skinSh = cols.skinShade, skinDp = cols.skinDeep, ink = cols.line;
  let s = '';
    // sweetheart neckline skin patch + collarbones
    s += path('M -124 190 C -92 166 -52 152 -36 146 L 0 208 L 36 146 C 52 152 92 166 124 190 C 98 220 62 228 34 220 L 0 254 L -34 220 C -62 228 -98 220 -124 190 Z', { fill: skin });
    s += path('M -112 190 C -82 170 -50 158 -36 150 L -20 186 C -48 184 -80 190 -102 202 Z', { fill: skinSh, opacity: 0.72 });
    s += path('M -52 178 C -34 190 -16 194 -2 190', { fill: 'none', stroke: skinDp, 'stroke-width': 2.2, opacity: 0.55, 'stroke-linecap': 'round' });
    s += path('M 52 178 C 34 190 16 194 2 190', { fill: 'none', stroke: skinDp, 'stroke-width': 2.2, opacity: 0.45, 'stroke-linecap': 'round' });
    s += path('M 0 196 L 0 246', { fill: 'none', stroke: skinSh, 'stroke-width': 3, opacity: 0.42, 'stroke-linecap': 'round' });
    // bodice edge + lace trim
    s += path('M -124 190 C -98 220 -62 228 -34 220 L 0 254 L 34 220 C 62 228 98 220 124 190', { fill: 'none', stroke: ink, 'stroke-width': 2.8, opacity: 0.55, 'stroke-linejoin': 'round' });
    for (let i = 0; i < 9; i++) {
      const lx = -100 + i * 25;
      const ly = 204 + Math.abs(i - 4) * -4 + (i > 4 ? (i - 4) * 4 : 0);
      s += circle(lx, ly + Math.abs(i - 4) * 2, 5.2, { fill: lt, opacity: 0.72 });
    }
    s += path('M 0 254 L 0 340', { fill: 'none', stroke: dp, 'stroke-width': 3.2, opacity: 0.45 });
    // bodice darts/folds
    s += path('M -78 252 C -66 280 -56 306 -52 334', { fill: 'none', stroke: dk, 'stroke-width': 3.2, opacity: 0.45, 'stroke-linecap': 'round' });
    s += path('M 78 252 C 66 280 56 306 52 334', { fill: 'none', stroke: dk, 'stroke-width': 2.8, opacity: 0.36, 'stroke-linecap': 'round' });
    // puff sleeves
    for (const sx of [-1, 1]) {
      const cx2 = 148 * sx, cy2 = 208;
      s += ellipse(cx2, cy2, 58, 54, { fill: base });
      s += path(`M ${cx2 - 54 * sx} ${cy2 + 8} C ${cx2 - 30 * sx} ${cy2 + 46} ${cx2 + 30 * sx} ${cy2 + 46} ${cx2 + 54 * sx} ${cy2 + 8} C ${cx2 + 32 * sx} ${cy2 + 30} ${cx2 - 32 * sx} ${cy2 + 30} ${cx2 - 54 * sx} ${cy2 + 8} Z`, { fill: dk, opacity: 0.68 });
      s += ellipse(cx2 + 16 * sx, cy2 - 18, 28, 18, { fill: lt, opacity: 0.5, transform: `rotate(${-22 * sx} ${cx2 + 16 * sx} ${cy2 - 18})` });
      s += path(`M ${cx2 - 28 * sx} ${cy2 - 34} C ${cx2 - 12 * sx} ${cy2 - 8} ${cx2 - 10 * sx} ${cy2 + 18} ${cx2 - 24 * sx} ${cy2 + 38}`, { fill: 'none', stroke: dk, 'stroke-width': 3, opacity: 0.45, 'stroke-linecap': 'round' });
      s += path(`M ${cx2 + 22 * sx} ${cy2 - 30} C ${cx2 + 12 * sx} ${cy2 - 4} ${cx2 + 10 * sx} ${cy2 + 14} ${cx2 + 18 * sx} ${cy2 + 34}`, { fill: 'none', stroke: dk, 'stroke-width': 2.6, opacity: 0.35, 'stroke-linecap': 'round' });
      s += ellipse(cx2, cy2, 58, 54, { fill: 'none', stroke: ink, 'stroke-width': 2.6, opacity: 0.5 });
      s += path(`M ${cx2 - 42 * sx} ${cy2 + 36} C ${cx2 - 16 * sx} ${cy2 + 52} ${cx2 + 16 * sx} ${cy2 + 52} ${cx2 + 42 * sx} ${cy2 + 36}`, { fill: 'none', stroke: ac, 'stroke-width': 8, opacity: 0.85, 'stroke-linecap': 'round' });
    }
    // waist sash + bow
    s += path('M -196 338 C -96 352 96 352 196 338 L 202 364 C 96 378 -96 378 -202 364 Z', { fill: ac, stroke: acD, 'stroke-width': 2.6 });
    s += path('M -180 344 C -90 356 90 356 180 344', { fill: 'none', stroke: acL, 'stroke-width': 3.4, opacity: 0.6, 'stroke-linecap': 'round' });
    // skirt flare pleats
    s += path('M -156 368 C -190 390 -216 412 -234 430 L 234 430 C 216 412 190 390 156 368 C 90 380 -90 380 -156 368 Z', { fill: base });
    s += path('M -156 368 C -88 380 -30 380 0 378 L 0 430 L -234 430 C -216 412 -190 390 -156 368 Z', { fill: dk, opacity: 0.42 });
    s += path('M -112 378 C -136 398 -158 416 -172 432', { fill: 'none', stroke: dp, 'stroke-width': 3.4, opacity: 0.45, 'stroke-linecap': 'round' });
    s += path('M 112 378 C 136 398 158 416 172 432', { fill: 'none', stroke: dp, 'stroke-width': 3, opacity: 0.36, 'stroke-linecap': 'round' });
    s += path('M -54 380 C -68 400 -78 416 -84 432', { fill: 'none', stroke: dp, 'stroke-width': 3, opacity: 0.36, 'stroke-linecap': 'round' });
    s += path('M 54 380 C 68 400 78 416 84 432', { fill: 'none', stroke: dp, 'stroke-width': 2.6, opacity: 0.3, 'stroke-linecap': 'round' });
    // small front bow
    const by2 = 352;
    s += path(`M 0 ${by2} C -4 ${by2 + 26} -10 ${by2 + 46} -16 ${by2 + 64} L -4 ${by2 + 56} L 0 ${by2 + 66} C 2 ${by2 + 44} 2 ${by2 + 22} 4 ${by2} Z`, { fill: ac, stroke: acD, 'stroke-width': 2 });
    s += path(`M -4 ${by2} C -24 ${by2 - 20} -42 ${by2 - 12} -36 ${by2 + 6} C -30 ${by2 + 20} -12 ${by2 + 14} -4 ${by2 + 4} Z`, { fill: ac, stroke: acD, 'stroke-width': 2.4 });
    s += path(`M 4 ${by2} C 24 ${by2 - 20} 42 ${by2 - 12} 36 ${by2 + 6} C 30 ${by2 + 20} 12 ${by2 + 14} 4 ${by2 + 4} Z`, { fill: ac, stroke: acD, 'stroke-width': 2.4 });
    s += ellipse(0, by2 + 2, 8, 10, { fill: ac, stroke: acD, 'stroke-width': 2.4 });
    s += ellipse(-2, by2 - 1, 3, 4, { fill: acL, opacity: 0.65 });
  return s;
}
