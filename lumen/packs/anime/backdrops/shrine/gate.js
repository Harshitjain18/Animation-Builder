// Vermilion torii gate: pillars, tie beams, curved lintel, plaque, rope, shide and lanterns.
import { mix, shade, f, path, ellipse, rect, line } from '../../../../core/svg.js';

export function shrineGate(t, p, time) {
  const red = mix('#c9463c', p.skyMid, time === 'night' ? 0.3 : time === 'day' ? 0.06 : 0.12);
  const redDk = shade(red, -0.3);
  const redDeep = mix(redDk, p.ink, 0.35);
  const redHi = mix(red, p.rim, 0.35);
  let o = '';
  // soft contact shadow + warm bounce under the gate
  o += ellipse(640, 634, 340, 26, { fill: p.ink, opacity: 0.36 });
  // pillar stone pedestals
  for (const px of [412, 868]) {
    o += path(`M ${px - 42} 648 L ${px + 42} 648 L ${px + 32} 610 L ${px - 32} 610 Z`, { fill: p.stoneShade });
    o += rect(px - 32, 604, 64, 14, { rx: 3, fill: p.stone });
    o += rect(px - 42, 640, 84, 8, { rx: 2, fill: p.ink, opacity: 0.36 });
    o += rect(px - 26, 606, 52, 4, { fill: p.rim, opacity: 0.24 });
  }
  // pillars: slight inward taper, shaded side + lit key-side strip + base/upper bands
  for (const px of [412, 868]) {
    o += path(`M ${px - 22} 610 L ${px - 16} 264 L ${px + 16} 264 L ${px + 22} 610 Z`, { fill: red });
    o += path(`M ${px - 22} 610 L ${px - 16} 264 L ${px - 4} 264 L ${px - 8} 610 Z`, { fill: redDeep, opacity: 0.55 });
    o += path(`M ${px + 8} 610 L ${px + 5} 268 L ${px + 15} 268 L ${px + 19} 610 Z`, { fill: redHi, opacity: 0.42 });
    o += path(`M ${px + 16} 610 L ${px + 13} 270`, { fill: 'none', stroke: p.rim, 'stroke-width': 2.6, opacity: 0.4, 'stroke-linecap': 'round' });
    o += rect(px - 22, 590, 44, 20, { fill: redDeep });
    o += rect(px - 20, 590, 40, 4, { fill: redHi, opacity: 0.38 });
    o += rect(px - 17, 264, 34, 18, { fill: redDk });
    o += rect(px - 17, 264, 34, 4, { fill: redHi, opacity: 0.4 });
    // vertical wood seam
    o += line(px, 286, px, 586, { stroke: p.ink, 'stroke-width': 2, opacity: 0.22 });
  }
  // lower tie beam (nuki), protrudes past pillars
  o += path('M 340 500 L 940 500 L 940 524 L 340 524 Z', { fill: red });
  o += rect(340, 500, 600, 5, { fill: redHi, opacity: 0.5 });
  o += rect(340, 518, 600, 8, { fill: redDeep, opacity: 0.88 });
  o += rect(324, 496, 20, 32, { rx: 3, fill: redDeep }) + rect(936, 496, 20, 32, { rx: 3, fill: redDeep });
  o += rect(326, 497, 16, 4, { fill: redHi, opacity: 0.45 }) + rect(938, 497, 16, 4, { fill: redHi, opacity: 0.45 });
  // wedges under the tie beam at each pillar
  for (const px of [412, 868]) {
    o += path(`M ${px - 24} 494 L ${px + 24} 494 L ${px + 19} 480 L ${px - 19} 480 Z`, { fill: redDk });
    o += rect(px - 22, 492, 44, 4, { fill: redHi, opacity: 0.35 });
  }
  // secondary shimaki beam below the curved lintel
  o += path('M 356 272 C 470 252 810 252 924 272 L 916 290 C 810 272 470 272 364 290 Z', { fill: redDk });
  o += path('M 360 273 C 474 254 806 254 920 273', { fill: 'none', stroke: redHi, 'stroke-width': 3.4, opacity: 0.42, 'stroke-linecap': 'round' });
  o += path('M 366 286 C 478 270 802 270 914 286', { fill: 'none', stroke: p.ink, 'stroke-width': 3, opacity: 0.35, 'stroke-linecap': 'round' });
  // curved kasagi lintel: dark roof cap + vermilion body + upturned tips
  o += path('M 300 208 C 420 174 860 174 980 208 C 968 220 956 230 942 236 C 842 210 438 210 338 236 C 324 230 312 220 300 208 Z', { fill: redDeep });
  o += path('M 316 226 C 436 194 844 194 964 226 L 950 250 C 838 222 442 222 330 250 Z', { fill: red });
  o += path('M 326 231 C 444 202 836 202 954 231', { fill: 'none', stroke: redHi, 'stroke-width': 4.2, opacity: 0.5, 'stroke-linecap': 'round' });
  o += path('M 334 246 C 444 220 836 220 946 246', { fill: 'none', stroke: redDk, 'stroke-width': 5.5, opacity: 0.72, 'stroke-linecap': 'round' });
  o += path('M 300 208 C 304 202 312 198 322 196 C 314 204 310 212 312 220 Z', { fill: redDk });
  o += path('M 980 208 C 976 202 968 198 958 196 C 966 204 970 212 968 220 Z', { fill: redDk });
  o += rect(288, 206, 22, 14, { rx: 3, fill: redDeep }) + rect(970, 206, 22, 14, { rx: 3, fill: redDeep });
  // plaque (gakuzuka) with gilt frame + brush glyph strokes
  o += rect(594, 262, 92, 102, { rx: 5, fill: shade(p.wood, -0.34), stroke: '#d9b36a', 'stroke-width': 4 });
  o += rect(604, 272, 72, 82, { rx: 2, fill: mix(p.ink, p.skyDeep, 0.3), stroke: '#8a6a3a', 'stroke-width': 2 });
  const gold = mix('#e5c07a', p.rim, 0.25);
  o += line(640, 282, 640, 344, { stroke: gold, 'stroke-width': 5, opacity: 0.82, 'stroke-linecap': 'round' });
  o += line(618, 296, 662, 296, { stroke: gold, 'stroke-width': 4, opacity: 0.76, 'stroke-linecap': 'round' });
  o += line(620, 318, 660, 318, { stroke: gold, 'stroke-width': 4, opacity: 0.76, 'stroke-linecap': 'round' });
  o += line(624, 338, 656, 338, { stroke: gold, 'stroke-width': 4, opacity: 0.7, 'stroke-linecap': 'round' });
  o += rect(600, 268, 80, 3, { fill: redHi, opacity: 0.45 });
  // shimenawa rope swag with paper shide
  const ropeY = 394;
  o += path(`M 420 ${ropeY} C 486 ${ropeY + 34} 566 ${ropeY + 40} 640 ${ropeY + 24} C 714 ${ropeY + 40} 794 ${ropeY + 34} 860 ${ropeY}`, { fill: 'none', stroke: mix('#d9c08a', p.wood, 0.35), 'stroke-width': 11, 'stroke-linecap': 'round' });
  o += path(`M 424 ${ropeY - 2} C 490 ${ropeY + 26} 566 ${ropeY + 32} 640 ${ropeY + 16} C 714 ${ropeY + 32} 790 ${ropeY + 26} 856 ${ropeY - 2}`, { fill: 'none', stroke: p.ink, 'stroke-width': 2.4, opacity: 0.35, 'stroke-dasharray': '10 12' });
  for (const sx of [490, 556, 628, 700, 764]) {
    const swaySh = Math.sin(t * 2.1 + sx) * 2.2;
    const sy = ropeY + 22 + Math.abs(sx - 640) * 0.04;
    o += `<g transform="rotate(${f(swaySh, 2)} ${sx} ${f(sy)})">` +
      line(sx, sy, sx, sy + 12, { stroke: '#d9c08a', 'stroke-width': 3 }) +
      path(`M ${sx} ${sy + 10} L ${sx + 14} ${sy + 10} L ${sx + 8} ${sy + 24} L ${sx + 20} ${sy + 24} L ${sx + 12} ${sy + 40} L ${sx + 2} ${sy + 30} Z`, { fill: '#f6f1e2', stroke: p.ink, 'stroke-width': 1.6, 'stroke-opacity': 0.3, 'stroke-linejoin': 'round' }) +
      '</g>';
  }
  // hanging paper lanterns from the rope (warm focal lights)
  for (const [lx, ly] of [[532, 430], [748, 430]]) {
    const sw = Math.sin(t * 1.6 + lx * 0.03) * 4.6;
    o += `<g transform="rotate(${f(sw, 2)} ${lx} ${ly})">`;
    o += line(lx, ly - 20, lx, ly + 8, { stroke: p.ink, 'stroke-width': 2.4, opacity: 0.5 });
    o += ellipse(lx, ly + 36, 86, 96, { fill: `url(#an-windowglow-${time})`, opacity: time === 'day' ? 0.3 : 0.86 });
    o += rect(lx - 11, ly + 6, 22, 7, { rx: 2, fill: redDeep });
    o += ellipse(lx, ly + 38, 22, 30, { fill: p.window, stroke: redDk, 'stroke-width': 3 });
    o += path(`M ${lx - 18} ${ly + 22} C ${lx - 8} ${ly + 16} ${lx + 8} ${ly + 16} ${lx + 18} ${ly + 22}`, { fill: 'none', stroke: redDk, 'stroke-width': 2, opacity: 0.55 });
    o += path(`M ${lx - 20} ${ly + 54} C ${lx - 8} ${ly + 60} ${lx + 8} ${ly + 60} ${lx + 20} ${ly + 54}`, { fill: 'none', stroke: redDk, 'stroke-width': 2, opacity: 0.55 });
    for (const rx of [-10, 0, 10]) o += line(lx + rx, ly + 13, lx + rx, ly + 64, { stroke: redDk, 'stroke-width': 1.4, opacity: 0.26 });
    o += rect(lx - 9, ly + 66, 18, 6, { rx: 2, fill: redDeep });
    o += line(lx, ly + 72, lx, ly + 88, { stroke: '#d9b36a', 'stroke-width': 3, opacity: 0.8 });
    o += ellipse(lx, ly + 30, 12, 8, { fill: '#fff6d8', opacity: 0.55 });
    o += '</g>';
  }
  return o;
}
