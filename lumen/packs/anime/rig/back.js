// Back-of-head view for over-the-shoulder staging (no face).
import { mix, f, path, ellipse, circle, rect, line } from '../../../core/svg.js';
import { hairBack } from './hair.js';

// Back-of-head view for over-the-shoulder staging: hair, shoulders and outfit from
// behind (no face). Shares the sway/tail motion so it sits naturally in the scene.
export function backView(hairStyle, char, cols, outfit, sway, seed, tg, p, time) {
  let s = '';
  const body = 'M -46 148 C -94 154 -150 176 -178 214 C -196 240 -206 320 -214 430 L 214 430 C 206 320 196 240 178 214 C 150 176 94 154 46 148 Z';
  // back silhouette with clipped form shading
  s += path(body, { fill: cols.outfit });
  s += path('M 46 148 C 94 154 150 176 178 214 C 196 240 206 320 214 430 L 126 430 C 136 320 124 230 92 186 C 74 162 60 152 46 148 Z', { fill: cols.outfitDark, opacity: 0.58 });
  s += path('M -150 182 C -176 200 -192 232 -200 286 C -188 240 -168 210 -138 190 Z', { fill: cols.outfitDeep, opacity: 0.5 });
  s += path('M 138 192 C 172 208 192 238 200 282 C 188 240 168 212 130 196 Z', { fill: p.rim, opacity: 0.4 });
  const rimOp = time === 'night' ? 0.6 : time === 'day' ? 0.32 : 0.5;
  if (outfit === 'sailor' || outfit === 'coat') {
    // sailor collar square flap / coat storm flap across the shoulders
    if (outfit === 'sailor') {
      s += path('M -84 160 C -52 148 -24 152 0 168 C 24 152 52 148 84 160 L 104 238 C 56 254 -56 254 -104 238 Z', { fill: mix(cols.outfit, cols.line, 0.72) });
      s += path('M -92 226 C -52 242 52 242 92 226', { fill: 'none', stroke: cols.outfitLight, 'stroke-width': 5, opacity: 0.75, 'stroke-linecap': 'round' });
      s += path('M -80 212 C -44 226 44 226 80 212', { fill: 'none', stroke: cols.outfitLight, 'stroke-width': 2.4, opacity: 0.5, 'stroke-linecap': 'round' });
    } else {
      s += path('M -80 158 C -46 146 -22 150 0 164 C 22 150 46 146 80 158 L 112 250 C 60 266 -60 266 -112 250 Z', { fill: cols.outfitDeep, opacity: 0.82 });
      s += path('M -100 242 C -56 256 56 256 100 242', { fill: 'none', stroke: cols.outfitLight, 'stroke-width': 3.2, opacity: 0.45, 'stroke-linecap': 'round' });
      s += path('M 0 170 L 0 262', { fill: 'none', stroke: cols.line, 'stroke-width': 2.6, opacity: 0.5 });
      for (const bx of [-22, 22]) { s += circle(bx, 254, 6, { fill: cols.accentDark, opacity: 0.85 }); }
    }
  } else if (outfit === 'hoodie') {
    // hood resting on the shoulders with rim + inner shadow
    s += path('M -76 162 C -96 106 -48 84 0 92 C 48 84 96 106 76 162 C 42 184 -42 184 -76 162 Z', { fill: cols.outfitDeep });
    s += path('M -64 154 C -78 116 -42 98 0 104 C 42 98 78 116 64 154 C 34 166 -34 166 -64 154 Z', { fill: cols.outfitDark });
    s += path('M -50 142 C -56 116 -28 108 0 112 C 28 108 56 116 50 142 C 26 148 -26 148 -50 142 Z', { fill: cols.outfit, opacity: 0.65 });
    s += path('M 56 112 C 82 122 94 144 86 164', { fill: 'none', stroke: p.rim, 'stroke-width': 4, opacity: rimOp * 0.7, 'stroke-linecap': 'round' });
    s += path('M -130 286 C -120 312 -104 328 -82 338', { fill: 'none', stroke: cols.outfitDeep, 'stroke-width': 4, opacity: 0.5, 'stroke-linecap': 'round' });
    s += rect(-230, 408, 460, 30, { fill: cols.outfitDark, opacity: 0.7 });
  } else if (outfit === 'dress') {
    s += path('M -64 158 C -32 196 32 196 64 158 L 46 142 L -46 142 Z', { fill: cols.skinShade, opacity: 0.9 });
    s += path('M -72 174 C -34 200 34 200 72 174', { fill: 'none', stroke: cols.outfitDark, 'stroke-width': 4, opacity: 0.6, 'stroke-linecap': 'round' });
    s += path('M -150 202 C -172 226 -188 270 -198 334', { fill: 'none', stroke: cols.outfitDark, 'stroke-width': 4, opacity: 0.45, 'stroke-linecap': 'round' });
    s += path('M 150 202 C 172 226 188 270 198 334', { fill: 'none', stroke: cols.outfitLight, 'stroke-width': 4, opacity: 0.35, 'stroke-linecap': 'round' });
    s += path('M -196 338 C -96 352 96 352 196 338 L 202 364 C 96 378 -96 378 -202 364 Z', { fill: cols.accent, stroke: cols.accentDark, 'stroke-width': 2.4 });
  } else {
    // shirt yoke + centered box pleat
    s += path('M -62 158 C -32 148 32 148 62 158 L 78 222 C 34 238 -34 238 -78 222 Z', { fill: cols.outfitLight, opacity: 0.72 });
    s += path('M -78 222 C -34 238 34 238 78 222', { fill: 'none', stroke: cols.outfitDark, 'stroke-width': 3.2, opacity: 0.5, 'stroke-linecap': 'round' });
    s += line(0, 176, 0, 430, { stroke: cols.outfitDark, 'stroke-width': 2.6, opacity: 0.45 });
    s += path('M -118 268 C -108 304 -94 330 -74 348', { fill: 'none', stroke: cols.outfitDark, 'stroke-width': 3.6, opacity: 0.42, 'stroke-linecap': 'round' });
    s += path('M 118 268 C 108 304 94 330 74 348', { fill: 'none', stroke: cols.outfitDark, 'stroke-width': 3, opacity: 0.34, 'stroke-linecap': 'round' });
  }
  s += path(body, { fill: 'none', stroke: cols.line, 'stroke-width': 3, opacity: 0.55 });
  // neck + nape shadow
  s += path('M -27 96 L -34 172 C -14 184 14 184 34 172 L 27 96 Z', { fill: cols.skin });
  s += path('M -27 100 Q 0 128 27 100 L 27 94 L -27 94 Z', { fill: cols.skinDeep, opacity: 0.55 });
  s += path('M 10 104 C 20 112 26 124 26 138 C 30 122 28 108 22 98 Z', { fill: cols.skinShade, opacity: 0.5 });
  // hair falling over the back (shared sway) + crown seen from behind
  const tailAng = 2.8 * Math.sin(tg * 1.9 + seed * 5);
  s += `<g transform="rotate(${f(sway * 0.5, 2)} 0 -70)">`;
  s += hairBack(hairStyle, cols, tailAng);
  s += path('M -116 -6 C -124 -88 -76 -148 0 -150 C 76 -148 124 -88 116 -6 C 112 56 72 98 0 102 C -72 98 -112 56 -116 -6 Z', { fill: cols.hair });
  // cels: lit right side, cool left shadow, deep nape shadow under the crown
  s += path('M -114 -8 C -120 -82 -82 -136 -20 -146 C -62 -122 -88 -78 -90 -22 C -92 22 -80 62 -56 88 C -88 68 -110 34 -114 -8 Z', { fill: cols.hairDeep, opacity: 0.66 });
  s += path('M 46 -142 C 90 -124 114 -78 114 -14 C 110 -52 94 -88 64 -112 C 30 -136 -12 -140 -46 -134 C -10 -146 22 -148 46 -142 Z', { fill: cols.hairHi, opacity: 0.38 });
  s += path('M -78 -84 C -42 -122 42 -124 82 -88 C 44 -108 -40 -106 -78 -84 Z', { fill: cols.hairHi, opacity: 0.55 });
  s += path('M -92 -64 C -84 -82 -70 -96 -52 -106 C -72 -88 -82 -70 -86 -50 Z', { fill: '#ffffff', opacity: 0.3 });
  for (const [x0, x1] of [[-58, -46], [-20, -16], [20, 16], [58, 46]]) {
    s += path(`M ${x0} -50 C ${x0 + 6} 2 ${x1 - 4} 46 ${x1} 88`, { fill: 'none', stroke: cols.hairSh, 'stroke-width': 4, opacity: 0.45, 'stroke-linecap': 'round' });
  }
  for (const [x0, x1] of [[-34, -28], [34, 28]]) {
    s += path(`M ${x0} -30 C ${x0 + 4} 10 ${x1 - 2} 40 ${x1} 66`, { fill: 'none', stroke: cols.hairHi, 'stroke-width': 2.6, opacity: 0.36, 'stroke-linecap': 'round' });
  }
  // scrunchies sit on top of the hair when styled
  if (hairStyle === 'ponytail') {
    s += ellipse(86, -66, 16, 24, { fill: cols.accent, stroke: cols.accentDark, 'stroke-width': 2.4, transform: 'rotate(30 86 -66)' });
    s += path('M 78 -76 C 84 -82 92 -80 96 -74', { fill: 'none', stroke: cols.accentLight, 'stroke-width': 3, opacity: 0.6, 'stroke-linecap': 'round' });
  } else if (hairStyle === 'twin') {
    for (const sx of [-1, 1]) {
      s += ellipse(92 * sx, -64, 16, 22, { fill: cols.accent, stroke: cols.accentDark, 'stroke-width': 2.4, transform: `rotate(${28 * sx} ${92 * sx} -64)` });
      s += path(`M ${82 * sx} -76 C ${88 * sx} -82 ${96 * sx} -80 ${100 * sx} -74`, { fill: 'none', stroke: cols.accentLight, 'stroke-width': 3, opacity: 0.6, 'stroke-linecap': 'round' });
    }
  }
  s += '</g>';
  if (char.ahoge) {
    s += `<g transform="rotate(${f(sway * 2.2, 2)} 0 -138)">` +
      path('M -6 -140 C -16 -178 4 -208 36 -196 C 18 -194 6 -176 10 -140 Z', { fill: cols.hair }) +
      path('M 2 -158 C 2 -178 14 -192 28 -192', { fill: 'none', stroke: cols.hairHi, 'stroke-width': 3.4, opacity: 0.62, 'stroke-linecap': 'round' }) +
      path('M -6 -140 C -16 -178 4 -208 36 -196', { fill: 'none', stroke: cols.line, 'stroke-width': 2, opacity: 0.34, 'stroke-linecap': 'round' }) +
      '</g>';
  }
  // crown + shoulder rim light from the key side
  s += path('M 70 -136 C 106 -114 124 -76 126 -30 C 120 -76 100 -110 64 -132 Z', { fill: p.rim, opacity: rimOp });
  s += path('M 98 26 C 110 52 114 82 108 110 C 104 82 98 58 88 36 Z', { fill: p.rim, opacity: rimOp * 0.55 });
  s += path('M 142 192 C 176 208 194 238 202 282 C 190 240 170 212 130 196 Z', { fill: p.rim, opacity: rimOp * 0.75 });
  s += path('M 196 338 C 204 356 208 384 210 414 C 204 382 198 358 188 342 Z', { fill: p.rim, opacity: rimOp * 0.4 });
  return s;
}
