// Lumen Engine — core deterministic math, easing, color and SVG helpers.
// Everything here is pure and runs identically in Node and the browser.

export const W = 1920;
export const H = 1080;
export const TAU = Math.PI * 2;

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, x) => (a === b ? 0 : (x - a) / (b - a));
export const remap = (x, a, b, c, d, clampOut = true) => {
  const t = invLerp(a, b, x);
  return lerp(c, d, clampOut ? clamp(t) : t);
};
export const smoothstep = (a, b, x) => {
  const t = clamp(invLerp(a, b, x));
  return t * t * (3 - 2 * t);
};
// 0 → 1 → 0 trapezoid-ish envelope with smooth edges
export const window01 = (t, a, b, fade = 0.25) =>
  smoothstep(a, a + fade, t) * (1 - smoothstep(b - fade, b, t));
export const pulse = (t, center, width) => {
  const x = (t - center) / width;
  return Math.exp(-x * x * 4);
};
// gentle deterministic wobble
export const wobble = (t, freq = 1, phase = 0, amp = 1) => Math.sin(t * TAU * freq + phase) * amp;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

// Smooth 1-D value noise, deterministic & periodic-free
export function noise1(x) {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return lerp(hash(i), hash(i + 1), u);
}

export function fbm1(x, oct = 4) {
  let v = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < oct; i++) {
    v += noise1(x * freq + i * 17.13) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return v / norm;
}

// ---------------------------------------------------------------- easing
const EASES = {
  linear: (t) => t,
  inQuad: (t) => t * t,
  outQuad: (t) => 1 - (1 - t) * (1 - t),
  inOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  inCubic: (t) => t * t * t,
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  inQuart: (t) => t * t * t * t,
  outQuart: (t) => 1 - Math.pow(1 - t, 4),
  inOutQuart: (t) => (t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2),
  inOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  outSine: (t) => Math.sin((t * Math.PI) / 2),
  inSine: (t) => 1 - Math.cos((t * Math.PI) / 2),
  outExpo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  inExpo: (t) => (t <= 0 ? 0 : Math.pow(2, 10 * t - 10)),
  outBack: (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
  outElastic: (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
  },
};
export function ease(name, t) {
  if (typeof name === 'function') return name(clamp(t));
  return (EASES[name] || EASES.linear)(clamp(t));
}

// ---------------------------------------------------------------- color
export function hexToRgb(hex) {
  let h = String(hex).replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgbToHex(r, g, b) {
  const f = (x) => Math.round(clamp(x, 0, 255)).toString(16).padStart(2, '0');
  return `#${f(r)}${f(g)}${f(b)}`;
}
export function mix(hexA, hexB, t) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));
}
export function rgba(hex, alpha = 1) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${clamp(alpha).toFixed(3)})`;
}
// amount > 0 lightens, < 0 darkens
export function shade(hex, amount) {
  return amount >= 0 ? mix(hex, '#ffffff', amount) : mix(hex, '#000000', -amount);
}

// ---------------------------------------------------------------- SVG string helpers
export const f = (n, p = 2) => {
  const v = Number(n);
  if (!Number.isFinite(v)) return '0';
  const s = v.toFixed(p);
  return s.replace(/\.?0+$/, '') || '0';
};
export const esc = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export function attrs(o = {}) {
  return Object.entries(o)
    .filter(([, v]) => v !== undefined && v !== null && v !== false)
    .map(([k, v]) => `${k}="${typeof v === 'number' ? f(v, 3) : esc(v)}"`)
    .join(' ');
}
export const el = (tag, a = {}, inner = '') =>
  inner === '' || inner === undefined || inner === null
    ? `<${tag} ${attrs(a)}/>`
    : `<${tag} ${attrs(a)}>${inner}</${tag}>`;

export const path = (d, a = {}) => el('path', { d, ...a });
export const circle = (cx, cy, r, a = {}) => el('circle', { cx, cy, r, ...a });
export const ellipse = (cx, cy, rx, ry, a = {}) => el('ellipse', { cx, cy, rx, ry, ...a });
export const rect = (x, y, width, height, a = {}) => el('rect', { x, y, width, height, ...a });
export const line = (x1, y1, x2, y2, a = {}) => el('line', { x1, y1, x2, y2, ...a });
export const polygon = (points, a = {}) => el('polygon', { points, ...a });
export const g = (transform, inner, a = {}) => {
  const aa = { ...a };
  if (transform) aa.transform = transform;
  return el('g', aa, inner);
};
export const txy = (x, y) => `translate(${f(x)} ${f(y)})`;
export const tform = (x, y, s = 1, rot = 0) =>
  `translate(${f(x)} ${f(y)})${rot ? ` rotate(${f(rot)})` : ''}${s !== 1 ? ` scale(${f(s, 4)})` : ''}`;

export function text(x, y, str, a = {}) {
  const base = {
    x,
    y,
    'font-family': "'Lato', 'DejaVu Sans', sans-serif",
    'font-size': 32,
    fill: '#ffffff',
    ...a,
  };
  return el('text', base, str);
}

export function lg(id, stops, opt = {}) {
  const { x1 = 0, y1 = 0, x2 = 0, y2 = 1, gradUnits = 'objectBoundingBox', spread } = opt;
  const a = { id, x1, y1, x2, y2, gradientUnits: gradUnits };
  if (spread) a.spreadMethod = spread;
  const body = stops
    .map(
      ([o, c, op]) =>
        `<stop offset="${f(o, 3)}" stop-color="${c}"${op !== undefined ? ` stop-opacity="${f(op, 3)}"` : ''}/>`
    )
    .join('');
  return `<linearGradient ${attrs(a)}>${body}</linearGradient>`;
}

export function rg(id, stops, opt = {}) {
  const { cx = '50%', cy = '50%', r = '50%', fx, fy, gradUnits = 'objectBoundingBox', spread } = opt;
  const a = { id, cx, cy, r, gradientUnits: gradUnits };
  if (fx !== undefined) a.fx = fx;
  if (fy !== undefined) a.fy = fy;
  if (spread) a.spreadMethod = spread;
  const body = stops
    .map(
      ([o, c, op]) =>
        `<stop offset="${f(o, 3)}" stop-color="${c}"${op !== undefined ? ` stop-opacity="${f(op, 3)}"` : ''}/>`
    )
    .join('');
  return `<radialGradient ${attrs(a)}>${body}</radialGradient>`;
}

export function clipPath(id, inner, opt = {}) {
  return `<clipPath ${attrs({ id, ...opt })}>${inner}</clipPath>`;
}
export function mask(id, inner, opt = {}) {
  const a = { id, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: W, height: H, ...opt };
  return `<mask ${attrs(a)}>${inner}</mask>`;
}

// deterministic data helpers
export function seededArray(seed, n, fn) {
  const r = mulberry32(seed);
  const out = [];
  for (let i = 0; i < n; i++) out.push(fn(r, i));
  return out;
}

// camera: puts world point (cx, cy) at screen centre + (dx,dy), scaled by zoom
export function camera(content, opt = {}) {
  const { cx = W / 2, cy = H / 2, zoom = 1, dx = 0, dy = 0, rot = 0, shake = 0, seed = 1, t = 0 } = opt;
  let sx = 0;
  let sy = 0;
  if (shake > 0) {
    sx = (noise1(t * 21 + seed * 13.7) - 0.5) * 2 * shake;
    sy = (noise1(t * 19 + seed * 7.3 + 50) - 0.5) * 2 * shake;
  }
  return `<g transform="translate(${f(W / 2 + dx + sx)} ${f(H / 2 + dy + sy)}) rotate(${f(rot, 3)}) scale(${f(zoom, 5)}) translate(${f(-cx)} ${f(-cy)})">${content}</g>`;
}

// localized lightning / light flicker curve from a list of strike times
export function strikeCurve(t, times, spread = 0.35) {
  let v = 0;
  for (const st of times) {
    const dt = t - st;
    if (dt < -0.02 || dt > 1.2) continue;
    const main = dt >= 0 ? Math.exp(-dt * 5.5) : 0;
    const flicker = dt > 0.08 && dt < 0.2 ? 0.55 * (1 - Math.abs(dt - 0.14) / 0.06) : 0;
    const flicker2 = dt > 0.26 && dt < 0.34 ? 0.3 : 0;
    v = Math.max(v, main + flicker + flicker2);
  }
  return clamp(v * spread, 0, 1.5);
}

export function wrapText(str, maxChars) {
  const words = str.split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > maxChars) {
      if (cur) lines.push(cur);
      cur = w;
    } else cur = (cur + ' ' + w).trim();
  }
  if (cur) lines.push(cur);
  return lines;
}

// mix two hex colours and return a css gradient stop list quickly
export function palette(stops) {
  return stops.map(([o, c, op]) => `${c}${op !== undefined ? '' : ''}`).join('');
}

// A reusable, deterministic point sampler for smooth wave lines.
export function waveLine(x0, x1, y, fn, step = 24) {
  let d = `M ${f(x0)} ${f(y)}`;
  for (let x = x0 + step; x <= x1 + step; x += step) {
    d += ` L ${f(x)} ${f(y + fn(x))}`;
  }
  return d;
}
