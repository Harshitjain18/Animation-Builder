// Outfit base silhouette shading and common contour/falloff finish.
import { path, rect } from '../../../../core/svg.js';
import { BODY } from '../constants.js';

export function outfitBase(cols, uid) {
  const base = cols.outfit, dk = cols.outfitDark, dp = cols.outfitDeep, lt = cols.outfitLight, warm = cols.outfitWarm;
  let s = '';
  // base silhouette + clipped form shading (key light upper right, plum/indigo shade left)
  s += `<g clip-path="url(#an-body-${uid})">`;
  s += path(BODY, { fill: base });
  s += path('M -44 150 C -90 154 -140 172 -176 204 C -198 236 -210 320 -226 430 L -112 430 C -108 336 -102 254 -76 206 C -62 180 -52 162 -44 150 Z', { fill: dk, opacity: 0.62 });
  s += path('M -170 196 C -192 220 -204 282 -220 430 L -186 430 C -176 320 -166 244 -150 212 Z', { fill: dp, opacity: 0.4 });
  s += path('M 58 164 C 112 170 158 190 184 222 C 200 244 208 292 216 354 C 198 296 176 250 144 222 C 118 200 88 182 58 164 Z', { fill: lt, opacity: 0.55 });
  s += path('M 188 226 C 200 248 208 292 216 344 C 210 300 202 260 188 236 Z', { fill: warm, opacity: 0.4 });
  s += path('M 186 218 C 198 246 206 292 214 354 L 222 430 L 208 430 C 202 356 196 286 180 232 Z', { fill: cols.rim, opacity: 0.18 });
  // arm / torso seam shadows
  s += path('M -146 286 C -154 330 -160 380 -164 430', { fill: 'none', stroke: dp, 'stroke-width': 5, opacity: 0.34, 'stroke-linecap': 'round' });
  s += path('M 146 286 C 154 330 160 380 164 430', { fill: 'none', stroke: dp, 'stroke-width': 5, opacity: 0.3, 'stroke-linecap': 'round' });
  s += '</g>';
  return s;
}

export function outfitFinish(cols) {
  const ink = cols.line, dp = cols.outfitDeep;
  let s = '';
  // crisp body contour in plum ink
  s += path(BODY, { fill: 'none', stroke: ink, 'stroke-width': 3, opacity: 0.55 });
  // bottom shadow falloff so the bust grounds into the frame
  s += rect(-230, 404, 460, 40, { fill: dp, opacity: 0.16 });
  return s;
}
