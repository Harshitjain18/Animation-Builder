// Hair: sculpted back mass/tails, side falls and layered front fringe + ahoge.
import { mix, f, path, ellipse } from '../../../core/svg.js';

// ---------------------------------------------------------------- hair
export function hairBack(style, cols, tailAng = 0) {
  const h = cols.hair, sh = cols.hairDeep, hi = cols.hairHi, ln = cols.line;
  if (style === 'bob') {
    // rounded bob: deep inner mass, two outer shells, curled tips, gloss
    let s = path('M -120 -54 C -152 -8 -154 72 -130 122 C -114 154 -82 166 -54 150 C -42 140 -36 128 -32 114 L 32 114 C 36 128 42 140 54 150 C 82 166 114 154 130 122 C 154 72 152 -8 120 -54 Z', { fill: sh });
    s += path('M -114 -52 C -142 -8 -144 64 -124 110 C -112 136 -88 148 -64 140 C -76 116 -80 86 -78 50 C -78 8 -84 -28 -96 -52 Z', { fill: h });
    s += path('M 114 -52 C 142 -8 144 64 124 110 C 112 136 88 148 64 140 C 76 116 80 86 78 50 C 78 8 84 -28 96 -52 Z', { fill: h });
    s += path('M -114 -40 C -134 -2 -136 48 -122 88 C -126 44 -124 2 -104 -34 Z', { fill: hi, opacity: 0.2 });
    s += path('M -98 46 C -96 86 -86 116 -66 136 C -82 116 -88 86 -88 48 Z', { fill: sh, opacity: 0.6 });
    s += path('M 98 46 C 96 86 86 116 66 136 C 82 116 88 86 88 48 Z', { fill: sh, opacity: 0.6 });
    s += path('M -114 -52 C -142 -8 -144 64 -124 110 C -112 136 -88 148 -64 140', { fill: 'none', stroke: ln, 'stroke-width': 2.4, opacity: 0.35, 'stroke-linecap': 'round' });
    return s;
  }
  if (style === 'short') {
    let s = path('M -112 -62 C -140 -14 -134 54 -108 92 C -90 108 -64 96 -52 70 L 52 70 C 64 96 90 108 108 92 C 134 54 140 -14 112 -62 Z', { fill: sh });
    s += path('M -110 -58 C -132 -16 -128 40 -106 76 C -94 92 -76 94 -62 82 C -72 60 -76 28 -72 -4 C -68 -28 -66 -46 -60 -60 Z', { fill: h });
    s += path('M 110 -58 C 132 -16 128 40 106 76 C 94 92 76 94 62 82 C 72 60 76 28 72 -4 C 68 -28 66 -46 60 -60 Z', { fill: h });
    // nape wisps
    s += path('M -102 66 C -108 90 -104 108 -94 118 C -94 100 -90 86 -82 74 Z', { fill: h });
    s += path('M 102 66 C 108 90 104 108 94 118 C 94 100 90 86 82 74 Z', { fill: h });
    s += path('M -108 -42 C -122 -6 -122 34 -110 62 C -114 30 -112 -2 -98 -36 Z', { fill: hi, opacity: 0.22 });
    s += path('M -104 -60 C -128 -16 -124 40 -104 74', { fill: 'none', stroke: ln, 'stroke-width': 2.4, opacity: 0.32, 'stroke-linecap': 'round' });
    return s;
  }
  // long / ponytail / twin share a layered flowing back mass
  let s = path('M -114 -62 C -152 -16 -162 66 -158 146 C -155 212 -162 270 -144 318 C -132 348 -104 352 -84 328 C -70 348 -46 344 -38 314 L 38 314 C 46 344 70 348 84 328 C 104 352 132 348 144 318 C 162 270 155 212 158 146 C 162 66 152 -16 114 -62 Z', { fill: sh });
  s += path('M -108 -60 C -144 -14 -152 62 -146 140 C -142 200 -146 256 -130 298 C -118 326 -98 330 -82 310 C -70 286 -66 246 -68 200 C -70 138 -76 70 -86 -12 C -88 -30 -92 -48 -98 -60 Z', { fill: h });
  s += path('M 108 -60 C 144 -14 152 62 146 140 C 142 200 146 256 130 298 C 118 326 98 330 82 310 C 70 286 66 246 68 200 C 70 138 76 70 86 -12 C 88 -30 92 -48 98 -60 Z', { fill: h });
  // inner shadow folds + highlights + strand lines
  s += path('M -64 70 C -72 140 -70 224 -52 292 C -46 232 -48 154 -52 82 Z', { fill: sh, opacity: 0.7 });
  s += path('M 64 70 C 72 140 70 224 52 292 C 46 232 48 154 52 82 Z', { fill: sh, opacity: 0.7 });
  s += path('M -132 20 C -136 86 -132 160 -118 232 C -126 160 -126 84 -116 16 Z', { fill: hi, opacity: 0.26 });
  s += path('M 116 16 C 126 84 126 160 118 232 C 132 160 136 86 132 20 Z', { fill: hi, opacity: 0.3 });
  s += path('M -94 110 C -92 174 -86 240 -72 296', { fill: 'none', stroke: sh, 'stroke-width': 3.5, opacity: 0.55, 'stroke-linecap': 'round' });
  s += path('M 94 110 C 92 174 86 240 72 296', { fill: 'none', stroke: sh, 'stroke-width': 3.5, opacity: 0.55, 'stroke-linecap': 'round' });
  s += path('M -146 60 C -154 150 -150 240 -136 304', { fill: 'none', stroke: ln, 'stroke-width': 2.4, opacity: 0.32, 'stroke-linecap': 'round' });
  s += path('M 146 60 C 154 150 150 240 136 304', { fill: 'none', stroke: ln, 'stroke-width': 2.4, opacity: 0.32, 'stroke-linecap': 'round' });
  if (style === 'ponytail') {
    // high side tail sweeping over the right shoulder with tie ribbon
    s += `<g transform="rotate(${f(tailAng, 2)} 88 -74)">`;
    s += path('M 78 -96 C 138 -132 204 -96 222 -28 C 238 38 228 128 198 214 C 186 166 190 110 176 64 C 160 16 124 -16 84 -36 Z', { fill: sh });
    s += path('M 82 -92 C 134 -122 192 -88 208 -28 C 222 34 212 118 190 188 C 180 140 182 92 170 54 C 156 10 122 -20 86 -40 Z', { fill: h });
    s += path('M 196 8 C 214 70 206 134 188 188 C 206 138 216 78 206 18 Z', { fill: hi, opacity: 0.42 });
    s += path('M 110 -72 C 150 -60 176 -28 186 16', { fill: 'none', stroke: sh, 'stroke-width': 4, opacity: 0.6, 'stroke-linecap': 'round' });
    s += path('M 190 -4 C 210 66 202 136 184 196', { fill: 'none', stroke: ln, 'stroke-width': 2.4, opacity: 0.34, 'stroke-linecap': 'round' });
    s += ellipse(84, -74, 17, 26, { fill: cols.accent, stroke: cols.accentDark, 'stroke-width': 2.6, transform: 'rotate(32 84 -74)' });
    s += path('M 70 -90 C 80 -96 92 -92 98 -82 C 88 -86 78 -84 70 -76 Z', { fill: cols.accentLight, opacity: 0.65 });
    s += '</g>';
  } else if (style === 'twin') {
    // two lower twin tails with scrunchies; drawn in front view & back view alike
    const tail = path('M -86 -76 C -148 -112 -196 -58 -204 18 C -210 96 -190 184 -158 252 C -156 186 -166 118 -156 60 C -146 10 -118 -22 -80 -34 Z', { fill: sh }) +
      path('M -88 -80 C -144 -108 -186 -58 -194 16 C -198 88 -182 164 -154 224 C -152 162 -160 102 -150 52 C -140 8 -114 -24 -82 -38 Z', { fill: h }) +
      path('M -184 60 C -184 114 -172 164 -156 204', { fill: 'none', stroke: cols.hairHi, 'stroke-width': 5, opacity: 0.36, 'stroke-linecap': 'round' }) +
      path('M -160 -44 C -180 -6 -184 40 -178 92', { fill: 'none', stroke: sh, 'stroke-width': 4, opacity: 0.55, 'stroke-linecap': 'round' });
    s += `<g transform="rotate(${f(tailAng, 2)} -86 -64)">${tail}</g>`;
    s += `<g transform="scale(-1 1)"><g transform="rotate(${f(tailAng * 0.9, 2)} -86 -64)">${tail}</g></g>`;
    for (const sx of [-1, 1]) {
      s += ellipse(88 * sx, -68, 18, 24, { fill: cols.accent, stroke: cols.accentDark, 'stroke-width': 2.4, transform: `rotate(${26 * sx} ${88 * sx} -68)` });
      s += path(`M ${80 * sx} -84 C ${88 * sx} -90 ${98 * sx} -86 ${102 * sx} -78`, { fill: 'none', stroke: cols.accentLight, 'stroke-width': 3, opacity: 0.6, 'stroke-linecap': 'round' });
    }
  }
  return s;
}

export function sideFalls(style, cols, sway) {
  const h = cols.hair, hi = cols.hairHi, sh = cols.hairDeep, ln = cols.line;
  let s = '';
  if (style === 'long' || style === 'ponytail' || style === 'twin') {
    const len = style === 'long' ? 1 : 0.58;
    const tipY = 350 * len + 40;
    const lock = path(`M -94 -44 C -114 14 -128 100 -122 ${f(184 * len)} C -118 ${f(246 * len)} -104 ${f(292 * len)} -86 ${f(tipY)} C -72 ${f(288 * len)} -74 ${f(214 * len)} -72 ${f(150 * len)} C -70 ${f(82 * len + 10)} -74 18 -66 -26 C -76 -42 -86 -46 -94 -44 Z`, { fill: sh }) +
      path(`M -92 -44 C -110 12 -122 96 -116 ${f(178 * len)} C -112 ${f(238 * len)} -100 ${f(280 * len)} -86 ${f(tipY - 6)} C -76 ${f(282 * len)} -78 ${f(212 * len)} -76 ${f(148 * len)} C -74 ${f(84 * len + 10)} -78 16 -70 -26 C -78 -40 -86 -44 -92 -44 Z`, { fill: h }) +
      path(`M -104 ${f(36 * len + 4)} C -112 ${f(92 * len + 10)} -114 ${f(152 * len + 20)} -106 ${f(216 * len + 20)}`, { fill: 'none', stroke: hi, 'stroke-width': 4.5, opacity: 0.36, 'stroke-linecap': 'round' }) +
      path(`M -90 10 C -96 ${f(80 * len + 12)} -98 ${f(144 * len + 24)} -92 ${f(206 * len + 24)}`, { fill: 'none', stroke: sh, 'stroke-width': 3, opacity: 0.65, 'stroke-linecap': 'round' }) +
      path(`M -96 -40 C -116 16 -130 104 -124 ${f(188 * len)}`, { fill: 'none', stroke: ln, 'stroke-width': 2.2, opacity: 0.32, 'stroke-linecap': 'round' });
    s += `<g transform="rotate(${f(sway * 0.6, 2)} -90 -40)">${lock}</g>`;
    s += `<g transform="scale(-1 1) rotate(${f(sway * 0.5, 2)} -90 -40)">${lock}</g>`;
  } else if (style === 'bob') {
    const lock = path('M -96 -42 C -116 6 -122 68 -106 112 C -96 134 -78 144 -66 130 C -76 98 -80 52 -72 10 C -80 -18 -88 -34 -96 -42 Z', { fill: sh }) +
      path('M -96 -42 C -113 6 -118 64 -103 106 C -94 126 -80 134 -70 122 C -78 94 -82 50 -74 10 C -80 -16 -88 -32 -96 -42 Z', { fill: h }) +
      path('M -106 8 C -112 48 -108 88 -96 112', { fill: 'none', stroke: hi, 'stroke-width': 4, opacity: 0.32, 'stroke-linecap': 'round' }) +
      path('M -98 -38 C -116 8 -120 66 -106 108', { fill: 'none', stroke: ln, 'stroke-width': 2.2, opacity: 0.3, 'stroke-linecap': 'round' });
    s += `<g transform="rotate(${f(sway * 0.4, 2)} -90 -40)">${lock}</g>`;
    s += `<g transform="scale(-1 1) rotate(${f(sway * 0.4, 2)} -90 -40)">${lock}</g>`;
  } else {
    // short: wispy sideburn lock + cheek-hugging tuft
    const lock = path('M -98 -38 C -114 -4 -112 40 -98 68 C -92 80 -82 84 -76 74 C -84 48 -82 12 -74 -16 C -80 -30 -90 -36 -98 -38 Z', { fill: h }) +
      path('M -102 0 C -106 26 -100 52 -88 70', { fill: 'none', stroke: hi, 'stroke-width': 3.4, opacity: 0.3, 'stroke-linecap': 'round' });
    s += `<g transform="rotate(${f(sway * 0.4, 2)} -92 -40)">${lock}</g>`;
    s += `<g transform="scale(-1 1) rotate(${f(sway * 0.4, 2)} -92 -40)">${lock}</g>`;
  }
  return s;
}

// Front hair: sculpted dome + layered tapered fringe locks + gloss band + ahoge.
export function hairFront(style, cols, ahoge, sway) {
  const h = cols.hair, hi = cols.hairHi, sh = cols.hairDeep, ln = cols.line;
  const templeY = style === 'short' ? 48 : style === 'bob' ? 64 : 74;
  let s = '';
  // dome silhouette
  s += path('M -110 -8 C -122 -60 -102 -118 -56 -144 C -26 -162 26 -162 56 -144 C 102 -118 122 -60 110 -8 C 106 -22 100 -36 90 -46 C 64 -60 34 -66 0 -66 C -34 -66 -64 -60 -90 -46 C -100 -36 -106 -22 -110 -8 Z', { fill: h });
  // dome cel shading: cool shadow on the left, warm light on the right
  s += path('M -108 -14 C -118 -60 -98 -114 -58 -140 C -82 -112 -96 -68 -92 -28 C -92 -20 -94 -14 -96 -8 Z', { fill: sh, opacity: 0.55 });
  s += path('M 54 -144 C 96 -120 116 -68 108 -18 C 104 -54 86 -92 48 -118 Z', { fill: cols.hairTint || h, opacity: 0.5 });
  // outer ink contour
  s += path('M -110 -8 C -122 -60 -102 -118 -56 -144 C -26 -162 26 -162 56 -144 C 102 -118 122 -60 110 -8', { fill: 'none', stroke: ln, 'stroke-width': 2.4, opacity: 0.34, 'stroke-linecap': 'round' });
  // deep under-layer peeks between locks
  s += path('M -104 -44 C -114 -8 -110 28 -98 66 C -102 30 -102 -6 -92 -42 Z', { fill: sh, opacity: 0.8 });
  s += path('M -58 -74 C -54 -48 -46 -30 -38 -22 C -42 -44 -44 -62 -42 -78 Z', { fill: sh, opacity: 0.7 });
  s += path('M 40 -80 C 50 -56 56 -38 54 -24 C 60 -44 62 -64 56 -78 Z', { fill: sh, opacity: 0.7 });
  s += path('M 80 -62 C 100 -32 108 4 104 42 C 110 4 104 -36 88 -68 Z', { fill: sh, opacity: 0.65 });
  // tapered fringe locks (roots at the crown line, tips above the eyes / in the eye gap)
  const locks = [
    `M -104 -48 C -118 -12 -114 34 -96 ${templeY} C -96 38 -90 2 -78 -30 C -74 -44 -78 -58 -86 -68 Z`,
    'M -86 -68 C -86 -42 -78 -24 -62 -22 C -66 -38 -66 -58 -62 -76 Z',
    'M -64 -76 C -62 -48 -52 -28 -38 -24 C -42 -40 -42 -62 -36 -80 Z',
    'M -40 -82 C -34 -48 -22 -18 -4 0 C -8 -26 -12 -56 -8 -84 Z',
    'M -10 -84 C 0 -56 6 -36 14 -24 C 14 -44 20 -64 30 -82 Z',
    'M 28 -82 C 36 -58 42 -36 48 -24 C 50 -42 56 -62 66 -74 Z',
    'M 62 -74 C 76 -44 96 -10 98 64 C 104 22 106 -18 88 -58 Z',
  ];
  const lockShadow = mix(h, cols.hairDeep, 0.55);
  for (let i = 0; i < locks.length; i++) {
    s += path(locks[i], { fill: i < 3 ? lockShadow : h });
  }
  // soft lit crescents on the right-side locks (organic gloss, not alternating blocks)
  s += path('M 30 -80 C 36 -58 42 -38 46 -26 C 48 -40 52 -58 58 -72 Z', { fill: cols.hairTint, opacity: 0.42 });
  s += path('M 64 -72 C 74 -46 86 -16 92 34 C 94 -4 88 -40 76 -66 Z', { fill: cols.hairTint, opacity: 0.36 });
  s += path('M -4 -82 C 2 -58 8 -40 14 -26 C 16 -42 20 -62 24 -80 Z', { fill: cols.hairTint, opacity: 0.22 });
  // lock separation ink lines at the tips (thicker on shadow side)
  s += path('M -64 -76 C -60 -50 -50 -30 -38 -24', { fill: 'none', stroke: ln, 'stroke-width': 2, opacity: 0.4, 'stroke-linecap': 'round' });
  s += path('M -40 -82 C -32 -48 -20 -18 -4 0', { fill: 'none', stroke: ln, 'stroke-width': 2.2, opacity: 0.42, 'stroke-linecap': 'round' });
  s += path('M 28 -82 C 36 -58 42 -36 48 -24', { fill: 'none', stroke: ln, 'stroke-width': 2, opacity: 0.36, 'stroke-linecap': 'round' });
  s += path('M 62 -74 C 78 -42 96 -8 98 64', { fill: 'none', stroke: ln, 'stroke-width': 2.2, opacity: 0.34, 'stroke-linecap': 'round' });
  // lock tip shadows (undersides)
  s += path('M -86 -40 C -82 -28 -72 -22 -62 -22 C -68 -30 -74 -38 -78 -48 Z', { fill: sh, opacity: 0.5 });
  s += path('M -64 -52 C -60 -38 -50 -28 -38 -24 C -44 -34 -50 -46 -52 -58 Z', { fill: sh, opacity: 0.5 });
  s += path('M 30 -58 C 38 -44 44 -32 48 -24 C 50 -36 52 -50 50 -62 Z', { fill: sh, opacity: 0.45 });
  // crown gloss: two tapered swooshes broken across the dome (never a headband)
  s += path('M -84 -92 C -64 -114 -34 -132 -4 -136 C -28 -124 -54 -108 -76 -86 Z', { fill: hi, opacity: 0.42 });
  s += path('M 10 -138 C 42 -138 76 -120 96 -92 C 74 -108 46 -122 14 -126 Z', { fill: hi, opacity: 0.5 });
  s += path('M -70 -104 C -50 -120 -24 -130 2 -132 C -22 -124 -46 -114 -62 -102 Z', { fill: '#ffffff', opacity: 0.24 });
  s += path('M 36 -130 C 56 -124 74 -112 86 -98 C 70 -108 52 -118 32 -122 Z', { fill: '#ffffff', opacity: 0.22 });
  // focal glints on the locks
  s += path('M -82 -62 C -80 -46 -76 -34 -70 -26 C -76 -38 -78 -50 -76 -64 Z', { fill: hi, opacity: 0.5 });
  s += path('M -58 -74 C -56 -54 -48 -36 -42 -28 C -46 -42 -48 -58 -46 -76 Z', { fill: hi, opacity: 0.42 });
  s += path('M -32 -80 C -26 -56 -18 -34 -10 -16 C -18 -34 -24 -54 -24 -80 Z', { fill: hi, opacity: 0.38 });
  s += path('M 4 -82 C 10 -60 12 -42 14 -30 C 18 -44 22 -62 22 -80 Z', { fill: hi, opacity: 0.44 });
  s += path('M 42 -80 C 48 -58 50 -42 48 -28 C 54 -42 56 -60 54 -76 Z', { fill: hi, opacity: 0.42 });
  s += path('M 76 -66 C 88 -44 96 -16 96 24 C 98 -10 92 -44 82 -66 Z', { fill: hi, opacity: 0.36 });
  // thin flyaway strands
  s += path('M -24 -138 C -36 -154 -52 -158 -66 -152', { fill: 'none', stroke: h, 'stroke-width': 4, 'stroke-linecap': 'round' });
  s += path('M 22 -140 C 36 -158 54 -162 68 -154', { fill: 'none', stroke: h, 'stroke-width': 4, 'stroke-linecap': 'round' });
  if (ahoge) {
    s += `<g transform="rotate(${f(sway * 2.2, 2)} 0 -138)">` +
      path('M -6 -140 C -16 -178 4 -208 36 -196 C 18 -194 6 -176 10 -140 Z', { fill: h }) +
      path('M 2 -158 C 2 -178 14 -192 28 -192', { fill: 'none', stroke: hi, 'stroke-width': 3.4, opacity: 0.62, 'stroke-linecap': 'round' }) +
      path('M -6 -140 C -16 -178 4 -208 36 -196', { fill: 'none', stroke: ln, 'stroke-width': 2, opacity: 0.34, 'stroke-linecap': 'round' }) +
      '</g>';
  }
  return s;
}
