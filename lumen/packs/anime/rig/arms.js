// Arms, hands and gesture layers drawn over the torso.
import { f, path, circle } from '../../../core/svg.js';

function sleeveStroke(d, cols, w = 54, hi = '') {
  let s = path(d, { fill: 'none', stroke: cols.outfitDark, 'stroke-width': w + 9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  s += path(d, { fill: 'none', stroke: cols.outfit, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  s += path(d, { fill: 'none', stroke: cols.outfitDeep, 'stroke-width': Math.max(6, w * 0.24), opacity: 0.42, 'stroke-linecap': 'round', transform: 'translate(6 8)' });
  s += path(d, { fill: 'none', stroke: cols.outfitLight, 'stroke-width': Math.max(3, w * 0.14), opacity: 0.5, 'stroke-linecap': 'round', transform: 'translate(7 -6)' });
  if (hi) s += hi;
  return s;
}

function hand(cols, cx, cy, r = 24, rot = 0, point = false) {
  let s = `<g transform="rotate(${f(rot, 1)} ${f(cx)} ${f(cy)})">`;
  if (point) {
    // curled fist + long extended index finger + thumb
    s += path(`M ${f(cx + r * 0.2)} ${f(cy - r * 0.38)} L ${f(cx + r * 2.15)} ${f(cy - r * 0.5)}`, { fill: 'none', stroke: cols.skin, 'stroke-width': r * 0.5, 'stroke-linecap': 'round' });
    s += path(`M ${f(cx + r * 0.2)} ${f(cy - r * 0.5)} L ${f(cx + r * 2.1)} ${f(cy - r * 0.62)}`, { fill: 'none', stroke: cols.skinLight, 'stroke-width': r * 0.16, opacity: 0.55, 'stroke-linecap': 'round' });
    s += circle(cx, cy, r, { fill: cols.skin, stroke: cols.skinShade, 'stroke-width': 2.2 });
    s += path(`M ${f(cx - r * 0.5)} ${f(cy + r * 0.1)} C ${f(cx - r * 0.2)} ${f(cy + r * 0.9)} ${f(cx + r * 0.5)} ${f(cy + r * 0.8)} ${f(cx + r * 0.72)} ${f(cy + r * 0.1)} Z`, { fill: cols.skinShade, opacity: 0.42 });
    for (const k of [-0.1, 0.22, 0.5]) {
      s += path(`M ${f(cx + r * 0.28)} ${f(cy + r * k)} C ${f(cx + r * 0.55)} ${f(cy + r * (k + 0.02))} ${f(cx + r * 0.64)} ${f(cy + r * (k - 0.14))} ${f(cx + r * 0.58)} ${f(cy + r * (k + 0.2))}`, { fill: 'none', stroke: cols.skinShade, 'stroke-width': 2.2, opacity: 0.6, 'stroke-linecap': 'round' });
    }
    s += path(`M ${f(cx - r * 0.1)} ${f(cy - r * 0.62)} C ${f(cx + r * 0.1)} ${f(cy - r * 1.12)} ${f(cx + r * 0.5)} ${f(cy - r * 1.14)} ${f(cx + r * 0.7)} ${f(cy - r * 0.82)}`, { fill: 'none', stroke: cols.skin, 'stroke-width': r * 0.42, 'stroke-linecap': 'round' });
  } else {
    // open hand: palm + four fanned fingers + thumb, all tapered with a lit edge
    const fingers = [[-1.16, 1.52, 0.8], [-0.8, 1.72, 0.9], [-0.44, 1.64, 0.86], [-0.1, 1.4, 0.76]];
    for (const [a, len, wf] of fingers) {
      const bx = cx + Math.cos(a + 0.35) * r * 0.55, by = cy + Math.sin(a + 0.35) * r * 0.55;
      const tx = cx + Math.cos(a) * r * len, ty = cy + Math.sin(a) * r * len;
      s += path(`M ${f(bx)} ${f(by)} Q ${f((bx + tx) / 2 + Math.cos(a + 1.57) * r * 0.08)} ${f((by + ty) / 2 + Math.sin(a + 1.57) * r * 0.08)} ${f(tx)} ${f(ty)}`, { fill: 'none', stroke: cols.skin, 'stroke-width': r * 0.36 * wf, 'stroke-linecap': 'round' });
    }
    s += circle(cx, cy, r, { fill: cols.skin, stroke: cols.skinShade, 'stroke-width': 2 });
    s += path(`M ${f(cx - r * 0.55)} ${f(cy + r * 0.15)} C ${f(cx - r * 0.3)} ${f(cy + r * 0.9)} ${f(cx + r * 0.45)} ${f(cy + r * 0.85)} ${f(cx + r * 0.72)} ${f(cy + r * 0.18)} Z`, { fill: cols.skinShade, opacity: 0.42 });
    // thumb on the lower side of the palm
    s += path(`M ${f(cx - r * 0.28)} ${f(cy + r * 0.32)} Q ${f(cx - r * 0.86)} ${f(cy + r * 0.76)} ${f(cx - r * 0.96)} ${f(cy + r * 1.22)}`, { fill: 'none', stroke: cols.skin, 'stroke-width': r * 0.4, 'stroke-linecap': 'round' });
    s += path(`M ${f(cx - r * 0.32)} ${f(cy + r * 0.42)} Q ${f(cx - r * 0.74)} ${f(cy + r * 0.78)} ${f(cx - r * 0.84)} ${f(cy + r * 1.06)}`, { fill: 'none', stroke: cols.skinLight, 'stroke-width': r * 0.12, opacity: 0.5, 'stroke-linecap': 'round' });
    for (const k of [-0.72, -0.38, -0.04]) {
      s += path(`M ${f(cx + Math.cos(k) * r * 0.5)} ${f(cy + Math.sin(k) * r * 0.5)} L ${f(cx + Math.cos(k) * r * 0.9)} ${f(cy + Math.sin(k) * r * 0.9)}`, { fill: 'none', stroke: cols.skinShade, 'stroke-width': 1.8, opacity: 0.42, 'stroke-linecap': 'round' });
    }
  }
  s += '</g>';
  return s;
}

function reachArm(cols, ang) {
  const sleeve = 'M -140 236 C -182 198 -220 150 -236 94';
  let s = `<g transform="rotate(${f(ang, 2)} -140 236)">`;
  s += sleeveStroke(sleeve, cols, 56);
  s += circle(-236, 94, 29, { fill: cols.outfitLight, stroke: cols.outfitDark, 'stroke-width': 2.4 });
  s += circle(-236, 94, 21, { fill: cols.outfit, opacity: 0.5 });
  s += hand(cols, -240, 56, 25, -105);
  s += '</g>';
  return s;
}

function pointArm(cols) {
  const sleeve = 'M 156 236 C 218 222 276 208 326 202';
  let s = sleeveStroke(sleeve, cols, 54);
  s += circle(330, 200, 28, { fill: cols.outfitLight, stroke: cols.outfitDark, 'stroke-width': 2.4 });
  s += circle(330, 200, 19, { fill: cols.outfit, opacity: 0.45 });
  s += hand(cols, 360, 198, 24, 0, true);
  return s;
}

export function armForPose(pose, cols, sway) {
  if (pose === 'reach') return reachArm(cols, sway * 1.6);
  if (pose === 'point') return pointArm(cols);
  if (pose === 'run') {
    const sleeve = 'M 156 236 C 206 252 226 300 202 342';
    let s = sleeveStroke(sleeve, cols, 54);
    s += circle(200, 346, 28, { fill: cols.outfitLight, stroke: cols.outfitDark, 'stroke-width': 2.4 });
    s += hand(cols, 186, 378, 26, 128);
    return s;
  }
  return '';
}

// Hand/arm gesture layers, drawn over the torso after the pose arm and before the face.
export function gestureLayer(gesture, cols, tg, seed, pose, sway) {
  if (!gesture || gesture === 'none') return '';
  if (gesture === 'wave') {
    const ang = Math.sin(tg * 7.2 + seed * 6.28) * 14;
    const sleeve = 'M 156 236 C 198 206 232 164 246 110';
    let s = `<g transform="rotate(${f(ang, 2)} 156 236)">`;
    s += sleeveStroke(sleeve, cols, 54);
    s += circle(246, 104, 28, { fill: cols.outfitLight, stroke: cols.outfitDark, 'stroke-width': 2.4 });
    s += hand(cols, 254, 62, 26, -62);
    s += '</g>';
    return s;
  }
  if (gesture === 'point') return pose === 'point' ? '' : pointArm(cols);
  if (gesture === 'handOnHip') {
    const upper = 'M 156 236 C 208 246 246 282 246 326';
    const fore = 'M 244 326 C 234 366 198 392 162 398';
    let s = '';
    s += path(upper, { fill: 'none', stroke: cols.outfitDark, 'stroke-width': 63, 'stroke-linecap': 'round' });
    s += path(upper, { fill: 'none', stroke: cols.outfit, 'stroke-width': 54, 'stroke-linecap': 'round' });
    s += path(upper, { fill: 'none', stroke: cols.outfitDeep, 'stroke-width': 14, opacity: 0.34, 'stroke-linecap': 'round', transform: 'translate(6 8)' });
    s += path(fore, { fill: 'none', stroke: cols.outfitDark, 'stroke-width': 58, 'stroke-linecap': 'round' });
    s += path(fore, { fill: 'none', stroke: cols.outfit, 'stroke-width': 49, 'stroke-linecap': 'round' });
    s += path(fore, { fill: 'none', stroke: cols.outfitLight, 'stroke-width': 10, opacity: 0.36, 'stroke-linecap': 'round', transform: 'translate(5 -7)' });
    s += circle(160, 400, 24, { fill: cols.skin, stroke: cols.skinShade, 'stroke-width': 2.2 });
    s += path('M 142 396 C 146 414 164 420 178 410', { fill: 'none', stroke: cols.skinShade, 'stroke-width': 4, opacity: 0.5, 'stroke-linecap': 'round' });
    return s;
  }
  if (gesture === 'bothArms') {
    const ang = sway * 1.2;
    return reachArm(cols, ang) + `<g transform="scale(-1 1)">${reachArm(cols, ang)}</g>`;
  }
  if (gesture === 'handToHeart') {
    const upper = 'M 156 236 C 186 294 132 330 62 310';
    const fore = 'M 62 310 C 44 302 30 294 16 286';
    let s = sleeveStroke(upper, cols, 54);
    s += path(fore, { fill: 'none', stroke: cols.outfitDark, 'stroke-width': 50, 'stroke-linecap': 'round' });
    s += path(fore, { fill: 'none', stroke: cols.outfit, 'stroke-width': 42, 'stroke-linecap': 'round' });
    s += path(fore, { fill: 'none', stroke: cols.outfitLight, 'stroke-width': 9, opacity: 0.4, 'stroke-linecap': 'round', transform: 'translate(4 -6)' });
    s += hand(cols, 4, 280, 25, 165);
    return s;
  }
  return '';
}
