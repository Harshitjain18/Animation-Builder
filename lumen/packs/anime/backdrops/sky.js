// Layered sky, sun/moon, hard cel-shaded cumulus, rays and bird flecks.
import { TAU, clamp, mix, f, path, ellipse, circle, line, polygon, hash, seededArray } from '../../../core/svg.js';
import { fullRect } from './shared.js';

export function starField(t, p) {
  if (p.star <= 0.02) return '';
  const n = Math.round(110 * p.star);
  let s = '';
  for (let i = 0; i < n; i++) {
    const x = -200 + hash(i * 7.13 + 11) * 1680;
    const y = -200 + hash(i * 3.71 + 23) * 660;
    const big = i % 11 === 0;
    const r = (big ? 2.2 : 0.8) + hash(i * 5.17 + 2) * (big ? 1.5 : 1.6);
    const tw = 0.55 + 0.45 * Math.sin(t * (0.8 + hash(i) * 2.2) + i * 1.9);
    const op = f(clamp((0.34 + 0.66 * tw) * p.star, 0, 1), 2);
    const col = i % 4 === 0 ? p.rim : i % 7 === 0 ? p.window : '#ffffff';
    s += circle(x, y, r, { fill: col, opacity: op });
    if (big) {
      const L = 8 + hash(i * 2.1) * 9;
      s += line(x - L, y, x + L, y, { stroke: col, 'stroke-width': 1.5, opacity: f(op * 0.7, 2), 'stroke-linecap': 'round' });
      s += line(x, y - L, x, y + L, { stroke: col, 'stroke-width': 1.5, opacity: f(op * 0.7, 2), 'stroke-linecap': 'round' });
      s += circle(x, y, r * 2.6, { fill: col, opacity: f(op * 0.16, 2) });
    }
  }
  // thin moonlit veil of high cloud across the lower sky
  s += ellipse(640, 420, 900, 120, { fill: p.cloudShade, opacity: 0.16 });
  return s;
}

function sunMoon(t, p, time, x, y) {
  if (time === 'night') {
    // layered moon halo + crisp terminator crescent + soft craters + wispy cloud bars
    let s = ellipse(x, y, 310, 310, { fill: `url(#an-sunglow-${time})`, opacity: 0.72 });
    s += circle(x, y, 84, { fill: '#dbe8ff', opacity: 0.1 });
    s += circle(x, y, 60, { fill: '#e8f0ff', opacity: 0.14 });
    s += circle(x, y, 47, { fill: p.sun });
    s += path(`M ${x - 44} ${y - 14} A 47 47 0 0 1 ${x + 20} ${y - 42} A 41 41 0 0 0 ${x - 35} ${y + 18} Z`, { fill: '#fff8e8', opacity: 0.5 });
    s += circle(x - 16, y - 10, 10, { fill: p.cloudShade, opacity: 0.26 });
    s += circle(x + 14, y + 14, 13, { fill: p.cloudShade, opacity: 0.22 });
    s += circle(x + 7, y - 22, 6, { fill: p.cloudShade, opacity: 0.2 });
    s += circle(x - 20, y + 20, 5, { fill: p.cloudShade, opacity: 0.18 });
    s += path(`M ${x - 110} ${y + 26} C ${x - 60} ${y + 14} ${x - 10} ${y + 30} ${x + 44} ${y + 22} C ${x + 74} ${y + 18} ${x + 104} ${y + 24} ${x + 132} ${y + 36} C ${x + 86} ${y + 32} ${x + 40} ${y + 40} ${x - 4} ${y + 36} C ${x - 44} ${y + 32} ${x - 80} ${y + 38} ${x - 110} ${y + 26} Z`, { fill: p.cloud, opacity: 0.34 });
    s += path(`M ${x - 82} ${y - 28} C ${x - 48} ${y - 40} ${x - 20} ${y - 30} ${x + 6} ${y - 36} C ${x - 22} ${y - 22} ${x - 52} ${y - 24} ${x - 82} ${y - 28} Z`, { fill: p.cloud, opacity: 0.22 });
    return s;
  }
  const day = time === 'day';
  const r = day ? 38 : 50;
  let s = ellipse(x, y, day ? 270 : 360, day ? 270 : 360, { fill: `url(#an-sunglow-${time})`, opacity: day ? 0.55 : 0.95 });
  s += circle(x, y, r + 44, { fill: p.sunGlow, opacity: 0.16 });
  s += circle(x, y, r + 20, { fill: p.sun, opacity: 0.22 });
  s += circle(x, y, r, { fill: p.sun, opacity: 0.98 });
  s += circle(x - r * 0.26, y - r * 0.28, r * 0.34, { fill: '#ffffff', opacity: 0.6 });
  if (day) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.2;
      s += line(x + Math.cos(a) * (r + 22), y + Math.sin(a) * (r + 22), x + Math.cos(a) * (r + 54), y + Math.sin(a) * (r + 54), { stroke: p.sunGlow, 'stroke-width': 5, opacity: 0.24, 'stroke-linecap': 'round' });
    }
  } else {
    s += circle(x, y, r + 42, { fill: 'none', stroke: p.rim, 'stroke-width': 2.5, opacity: 0.26 });
  }
  return s;
}

// Hard cel-shaded cumulus: a row of lumpy puffs casts a crisp shadow silhouette down-
// left, the lit body sits up-right, then a deep underbelly crescent + top glints sell
// the volume. Works at every scale (sky layers and window mini-skies).
const CLOUD_PUFFS = [
  [-0.36, 0.14, 0.22, 0.30], [-0.20, -0.10, 0.24, 0.42], [0.02, -0.26, 0.27, 0.50],
  [0.25, -0.08, 0.24, 0.40], [0.39, 0.14, 0.19, 0.29], [0.04, 0.17, 0.35, 0.26],
  [-0.12, 0.20, 0.27, 0.23], [-0.47, 0.18, 0.14, 0.20], [0.49, 0.18, 0.13, 0.19],
];
export function cloudShape(c, p, time, sway) {
  const { x, y, w, h } = c;
  const sx = sway * 0.35;
  const body = (cx, cy) => {
    let d = '';
    for (const [ox, oy, rw, rh] of CLOUD_PUFFS) {
      d += ellipse(cx + ox * w, cy + oy * h, rw * w, rh * h, { fill: p.cloud });
    }
    return d;
  };
  // 1) hard cast shadow (offset down-left, deeper core at the bottom)
  let s = `<g opacity="0.9">`;
  for (const [ox, oy, rw, rh] of CLOUD_PUFFS) {
    s += ellipse(x + sx + ox * w + w * 0.035, y + oy * h + h * 0.17, rw * w * 1.01, rh * h * 1.01, { fill: mix(p.cloudShade, p.ink, 0.12) });
  }
  s += '</g>';
  // 2) extra deep band peeking beneath the belly
  s += ellipse(x + sx - w * 0.02, y + h * 0.36, w * 0.46, h * 0.2, { fill: mix(p.cloudShade, p.ink, 0.18), opacity: 0.75 });
  // 3) lit body (sits up-right of the shadow => crescent on lower-left)
  s += body(x + sx - w * 0.018, y - h * 0.09);
  // 4) underbelly cel shadow inside the body (cool, crisp)
  s += ellipse(x + sx - w * 0.16, y + h * 0.18, w * 0.28, h * 0.17, { fill: p.cloudShade, opacity: 0.72 });
  s += ellipse(x + sx + w * 0.14, y + h * 0.23, w * 0.3, h * 0.14, { fill: mix(p.cloudShade, p.skyMid, 0.18), opacity: 0.6 });
  s += ellipse(x + sx - w * 0.34, y + h * 0.02, w * 0.13, h * 0.22, { fill: p.cloudShade, opacity: 0.5 });
  // 5) lit crown puffs / top glints + warm sun-side kiss
  s += ellipse(x + sx + w * 0.07, y - h * 0.34, w * 0.2, h * 0.25, { fill: p.cloudHi, opacity: 0.78 });
  s += ellipse(x + sx + w * 0.25, y - h * 0.16, w * 0.13, h * 0.18, { fill: p.cloudHi, opacity: 0.64 });
  s += ellipse(x + sx - w * 0.22, y - h * 0.2, w * 0.12, h * 0.16, { fill: p.cloudHi, opacity: 0.46 });
  s += path(`M ${f(x + sx + w * 0.04)} ${f(y - h * 0.5)} C ${f(x + sx + w * 0.18)} ${f(y - h * 0.5)} ${f(x + sx + w * 0.29)} ${f(y - h * 0.36)} ${f(x + sx + w * 0.33)} ${f(y - h * 0.18)}`, { fill: 'none', stroke: p.rim, 'stroke-width': f(Math.max(2, h * 0.06), 2), opacity: 0.42, 'stroke-linecap': 'round' });
  if (time === 'dawn' || time === 'dusk') {
    s += ellipse(x + sx + w * 0.02, y + h * 0.28, w * 0.4, h * 0.1, { fill: p.horizon, opacity: 0.4 });
    s += ellipse(x + sx + w * 0.2, y - h * 0.3, w * 0.12, h * 0.14, { fill: p.sunGlow, opacity: 0.45 });
  }
  return s;
}

function clouds(t, p, time, layer = 0) {
  const defs = layer === 0
    ? seededArray(8101, 6, (r, i) => ({ x: r(), y: 0.14 + r() * 0.22, w: 170 + r() * 150, h: 34 + r() * 26, sp: 5 + r() * 6, seed: 300 + i }))
    : seededArray(8202, 5, (r, i) => ({ x: r(), y: 0.3 + r() * 0.24, w: 240 + r() * 240, h: 46 + r() * 40, sp: 10 + r() * 12, seed: 400 + i }));
  let s = '';
  const span = 1900;
  for (const c of defs) {
    const x = ((((c.x * span + t * c.sp + layer * 300) % span) + span) % span) - 320;
    const y = -80 + c.y * 560;
    const sway = Math.sin(t * 0.3 + c.seed) * 6;
    s += `<g opacity="${layer === 0 ? 0.62 : 0.9}">${cloudShape({ x, y, w: c.w, h: c.h }, p, time, sway)}</g>`;
  }
  return s;
}

function sunRays(t, p, time, x, y) {
  if (time === 'night') return '';
  let s = '';
  const dir = x < 640 ? 1 : -1;
  for (let i = 0; i < 5; i++) {
    const baseX = x - dir * (180 + i * 170);
    const w = 50 + (i % 2) * 34;
    const sway = Math.sin(t * 0.25 + i * 1.3) * 16;
    s += polygon(`${f(x)},${f(y)} ${f(baseX + sway)},${f(y + 900)} ${f(baseX + w + sway)},${f(y + 900)}`, { fill: p.beam, opacity: 0.045 });
  }
  return s;
}

export function birds(t, p, y = 250, n = 4) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const bx = ((((t * (14 + i * 3) + i * 310 + 120) % 1700) + 1700) % 1700) - 180;
    const by = y - i * 17 + Math.sin(t * 0.9 + i * 1.3) * 8;
    const flap = 8 + Math.sin(t * 5.2 + i * 1.7) * 5;
    s += path(`M ${f(bx - 16)} ${f(by)} Q ${f(bx - 6)} ${f(by - flap)} ${f(bx)} ${f(by)} Q ${f(bx + 6)} ${f(by - flap)} ${f(bx + 16)} ${f(by)}`, { fill: 'none', stroke: p.ink, 'stroke-width': 2.4, opacity: 0.5, 'stroke-linecap': 'round' });
  }
  return s;
}

export function sky(t, p, time, sunX, sunY) {
  let s = fullRect(`url(#an-sky-${time})`);
  s += starField(t, p);
  s += sunMoon(t, p, time, sunX, sunY);
  s += clouds(t, p, time, 0);
  s += sunRays(t, p, time, sunX, sunY);
  s += clouds(t, p, time, 1);
  if (time !== 'night') s += birds(t, p, 210);
  return s;
}

