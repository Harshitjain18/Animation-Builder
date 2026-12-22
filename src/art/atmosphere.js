// Atmosphere: skies, stars, moon, aurora, clouds, rain, lightning, floating particles.
// All geometry is deterministic and precomputed from seeds at module load.
import {
  W, H, TAU, clamp, lerp, remap, smoothstep, f, attrs, circle, ellipse, rect, path, line, g,
  lg, rg, clipPath, mask, mulberry32, seededArray, hash, noise1, strikeCurve, txy,
} from '../engine/core.js';

// ---------------------------------------------------------------- shared gradients
export function atmosphereDefs() {
  return [
    lg('sky-storm', [[0, '#070c1c'], [0.42, '#13203e'], [0.78, '#2b3a5e'], [1, '#574b70']]),
    lg('sky-storm-sea', [[0, '#070c1c'], [0.45, '#111f3c'], [0.8, '#283b5e'], [1, '#4a4e76']]),
    lg('sky-night', [[0, '#030617'], [0.35, '#081532'], [0.66, '#142a56'], [0.88, '#2e4a7d'], [1, '#4d6596']]),
    lg('sky-dawn', [[0, '#141d52'], [0.24, '#3a3980'], [0.46, '#9c5a91'], [0.64, '#ef8778'], [0.82, '#ffc079'], [1, '#ffe4ad']]),
    lg('sky-dawn-sea', [[0, '#ffd59a'], [0.25, '#f39b82'], [0.55, '#9a5f8f'], [0.82, '#3f3f84'], [1, '#1c245c']]),
    lg('moon-grad', [[0, '#fffdf2'], [0.55, '#f6efd2'], [1, '#d8cda6']], { x1: 0.2, y1: 0.1, x2: 0.9, y2: 0.95 }),
    rg('moon-halo', [[0, '#fff6d8', 0.65], [0.35, '#ffe9b0', 0.24], [1, '#ffe9b0', 0]]),
    rg('sun-halo', [[0, '#fff7cf', 0.95], [0.25, '#ffd27a', 0.55], [0.6, '#ff9d67', 0.18], [1, '#ff9d67', 0]]),
    lg('aurora-a', [[0, '#4ff5d0', 0.0], [0.25, '#4ff5d0', 0.55], [0.6, '#6f8cff', 0.42], [1, '#b06cff', 0.0]]),
    lg('aurora-b', [[0, '#7dfbe0', 0.0], [0.3, '#62d9ff', 0.42], [0.68, '#aa7bff', 0.36], [1, '#ff7ad9', 0.0]]),
    lg('aurora-c', [[0, '#ff9fe0', 0.0], [0.4, '#b07bff', 0.32], [0.75, '#52c7ff', 0.3], [1, '#4ff5d0', 0.0]]),
    rg('glow-gold', [[0, '#fff4c8', 0.95], [0.28, '#ffd36e', 0.62], [0.62, '#ff9f43', 0.2], [1, '#ff9f43', 0]]),
    rg('glow-cyan', [[0, '#e6fdff', 0.95], [0.3, '#62e8ff', 0.55], [0.65, '#4c8dff', 0.16], [1, '#4c8dff', 0]]),
    rg('glow-violet', [[0, '#f2e9ff', 0.9], [0.3, '#b291ff', 0.5], [0.65, '#6d5cff', 0.16], [1, '#6d5cff', 0]]),
    `<filter id="blur-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="10"/></filter>`,
    `<filter id="blur-med" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="22"/></filter>`,
    `<filter id="blur-tiny" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3"/></filter>`,
    `<filter id="blur-glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="7" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`,
  ].join('');
}

// ---------------------------------------------------------------- stars
const STARS = seededArray(1977, 260, (r, i) => ({
  x: r() * W,
  y: r() * 760,
  r: 0.7 + Math.pow(r(), 2.2) * 2.5,
  phase: r() * TAU,
  speed: 0.5 + r() * 2.2,
  base: 0.35 + r() * 0.6,
  warm: r() > 0.82,
}));
const BIG_STARS = seededArray(4242, 18, (r) => ({
  x: 60 + r() * (W - 120),
  y: 40 + r() * 520,
  r: 8 + r() * 8,
  phase: r() * TAU,
  speed: 0.3 + r() * 0.8,
}));

export function star4(x, y, r, rot = 0, fill = '#ffffff', opacity = 1, glow = true) {
  // four-point sparkle with concave sides
  const d = `M 0 ${-r} Q ${r * 0.16} ${-r * 0.16} ${r} 0 Q ${r * 0.16} ${r * 0.16} 0 ${r} Q ${-r * 0.16} ${r * 0.16} ${-r} 0 Q ${-r * 0.16} ${-r * 0.16} 0 ${-r} Z`;
  return g(
    `translate(${f(x)} ${f(y)}) rotate(${f(rot)})`,
    path(d, { fill, opacity, ...(glow ? { filter: 'url(#blur-glow)' } : {}) })
  );
}

export function starField({ t = 0, opacity = 1, maxY = 760, count = 260, warm = true, bright = 1, drift = 0 }) {
  if (opacity <= 0.001) return '';
  let s = '';
  for (let i = 0; i < Math.min(count, STARS.length); i++) {
    const st = STARS[i];
    if (st.y > maxY) continue;
    const tw = 0.62 + 0.38 * Math.sin(t * st.speed + st.phase);
    const op = clamp(st.base * tw * opacity, 0, 1);
    const col = st.warm && warm ? '#ffe9c4' : '#d8ebff';
    let x = st.x - drift * (0.3 + (st.r / 3) * 0.7);
    x = ((x % W) + W) % W;
    s += circle(x, st.y, st.r * (0.85 + 0.3 * bright), { fill: col, opacity: f(op, 3) });
    if (st.r > 2.3) s += circle(x, st.y, st.r * 3.4, { fill: col, opacity: f(op * 0.1, 3), filter: 'url(#blur-glow)' });
  }
  for (let i = 0; i < BIG_STARS.length; i++) {
    const b = BIG_STARS[i];
    if (b.y > maxY * 0.8) continue;
    const tw = 0.55 + 0.45 * Math.sin(t * b.speed + b.phase);
    const op = opacity * tw;
    if (op < 0.05) continue;
    let x = ((b.x - drift * 0.2) % W + W) % W;
    s += star4(x, b.y, b.r * (0.8 + 0.35 * tw * bright), 0, '#fff6dc', op * 0.85, true);
  }
  return s;
}

export function moon({ x, y, r = 95, opacity = 1, glow = 1, crescent = false }) {
  if (opacity <= 0) return '';
  let s = circle(x, y, r * 4.2 * (0.7 + glow * 0.3), { fill: 'url(#moon-halo)', opacity: f(opacity * glow, 3) });
  if (crescent) {
    // crescent via mask-like overlay of sky colour is background dependent; use a soft shadow circle
    s += circle(x, y, r, { fill: 'url(#moon-grad)', opacity: f(opacity, 3) });
    s += circle(x + r * 0.42, y - r * 0.18, r * 0.95, { fill: 'url(#sky-night)', opacity: f(opacity, 3) });
  } else {
    s += circle(x, y, r, { fill: 'url(#moon-grad)', opacity: f(opacity, 3) });
    const craters = [
      [-0.3, -0.22, 0.17], [0.22, 0.1, 0.22], [-0.12, 0.38, 0.12],
      [0.42, -0.32, 0.09], [-0.46, 0.2, 0.08], [0.05, -0.5, 0.07],
    ];
    for (const [dx, dy, cr] of craters) {
      s += circle(x + dx * r, y + dy * r, cr * r, { fill: '#c9bd92', opacity: f(opacity * 0.32, 3) });
      s += circle(x + dx * r - cr * r * 0.2, y + dy * r - cr * r * 0.2, cr * r * 0.72, { fill: '#fff9e3', opacity: f(opacity * 0.28, 3) });
    }
    s += circle(x, y, r, { fill: 'none', stroke: '#fff8df', 'stroke-width': 2, opacity: f(opacity * 0.35, 3) });
  }
  return s;
}

// ---------------------------------------------------------------- aurora
function ribbonPath(t, { y, x0 = -80, x1 = W + 80, amp = 46, thick = 130, seed = 0, speed = 0.35, phase = 0 }) {
  const pts = 34;
  let top = '';
  let bot = '';
  for (let i = 0; i <= pts; i++) {
    const u = i / pts;
    const x = lerp(x0, x1, u);
    const wave = Math.sin(u * 5.2 + t * speed + seed * 1.7 + phase) * amp
      + Math.sin(u * 11.5 - t * speed * 0.63 + seed) * amp * 0.32
      + Math.sin(u * 2.1 + t * 0.17 + seed * 0.5) * amp * 0.55;
    const cy = y + wave;
    const th = thick * (0.55 + 0.45 * Math.sin(u * 7.3 + t * 0.22 + seed * 2.1 + phase));
    const ty = cy - th * 0.55;
    const by = cy + th * (0.55 + 0.12 * Math.sin(u * 4.1 + t * 0.3 + seed));
    top += `${i === 0 ? 'M' : 'L'} ${f(x)} ${f(ty)} `;
    bot = `L ${f(x)} ${f(by)} ` + bot;
  }
  return `${top}${bot}Z`;
}

export function aurora({ t = 0, opacity = 1, y = 170, scale = 1 }) {
  if (opacity <= 0.001) return '';
  const specs = [
    { y: y, amp: 52 * scale, thick: 150 * scale, seed: 1.2, speed: 0.32, phase: 0.4, grad: 'aurora-a', op: 0.9, dx: -60 },
    { y: y + 76 * scale, amp: 40 * scale, thick: 118 * scale, seed: 3.4, speed: 0.26, phase: 1.7, grad: 'aurora-b', op: 0.72, dx: 40 },
    { y: y + 158 * scale, amp: 34 * scale, thick: 92 * scale, seed: 5.7, speed: 0.2, phase: 3.1, grad: 'aurora-c', op: 0.5, dx: -20 },
  ];
  let blur = '';
  let crisp = '';
  for (const sp of specs) {
    const d = ribbonPath(t, sp);
    const tr = `translate(${sp.dx} 0)`;
    blur += g(tr, path(d, { fill: `url(#${sp.grad})`, opacity: f(sp.op * 0.8, 3) }));
    crisp += g(tr, path(d, { fill: `url(#${sp.grad})`, opacity: f(sp.op * 0.36, 3) }));
  }
  return g(`translate(0 0)`, g('', blur, { filter: 'url(#blur-med)', opacity: f(opacity, 3) }) + g('', crisp, { opacity: f(opacity, 3) }));
}

export function auroraRibbonLite({ t = 0, opacity = 1, y = 170, scale = 1 }) {
  // cheaper blurred-ribbon fallback / secondary layer
  if (opacity <= 0.001) return '';
  const specs = [
    { y, amp: 50 * scale, thick: 140 * scale, seed: 1.2, speed: 0.32, phase: 0.4, grad: 'aurora-a', op: 0.85, dx: -60 },
    { y: y + 85 * scale, amp: 38 * scale, thick: 110 * scale, seed: 3.4, speed: 0.26, phase: 1.7, grad: 'aurora-b', op: 0.65, dx: 40 },
  ];
  let s = '';
  for (const sp of specs) {
    s += g(`translate(${sp.dx} 0)`, path(ribbonPath(t, sp), { fill: `url(#${sp.grad})`, opacity: f(sp.op, 3) }));
  }
  return g('', s, { filter: 'url(#blur-soft)', opacity: f(opacity, 3) });
}

export function shootingStar({ t = 0, x = 300, y = 160, dx = 420, dy = 140, period = 6, start = 1, seed = 0 }) {
  const u = (t - start) / (period * 0.22);
  if (u < 0 || u > 1) return '';
  const uu = clamp(u);
  const px = x + dx * uu;
  const py = y + dy * uu;
  const len = 120 * Math.sin(Math.PI * uu);
  const ang = Math.atan2(dy, dx);
  const tx = px - Math.cos(ang) * len;
  const ty = py - Math.sin(ang) * len;
  const op = Math.sin(Math.PI * uu);
  return g(
    '',
    line(px, py, tx, ty, { stroke: '#fff3cf', 'stroke-width': 3, 'stroke-linecap': 'round', opacity: f(op, 3) }) +
      line(px, py, tx, ty, { stroke: '#bfe6ff', 'stroke-width': 9, 'stroke-linecap': 'round', opacity: f(op * 0.3, 3), filter: 'url(#blur-tiny)' }) +
      circle(px, py, 4, { fill: '#fff9e8', opacity: f(op, 3) }),
    { filter: 'none' }
  );
}

// ---------------------------------------------------------------- clouds
const CLOUD_R = mulberry32(99117);
function makeCloud(seed, w, h) {
  const r = mulberry32(seed);
  const n = 5 + Math.floor(r() * 3);
  const blobs = [];
  for (let i = 0; i < n; i++) {
    const u = n === 1 ? 0.5 : i / (n - 1);
    const cx = (u - 0.5) * w * 0.82 + (r() - 0.5) * w * 0.08;
    const mid = 1 - Math.abs(u - 0.5) * 1.25;
    const rx = w * (0.11 + r() * 0.09) * (0.75 + mid * 0.45);
    const ry = h * (0.28 + r() * 0.2) * (0.65 + mid * 0.6);
    const cy = -ry * (0.45 + r() * 0.25);
    blobs.push({ cx, cy, rx, ry });
  }
  return { blobs, w, h };
}

const CLOUD_CACHE = new Map();
function cloudShape(w, h, seed) {
  const k = `${w}|${h}|${seed}`;
  if (CLOUD_CACHE.has(k)) return CLOUD_CACHE.get(k);
  const c = makeCloud(seed, w, h);
  let s = '';
  // base body
  s += rect(-w * 0.5, -h * 0.36, w, h * 0.36, { rx: h * 0.18 });
  for (const b of c.blobs) s += ellipse(b.cx, b.cy, b.rx, b.ry);
  CLOUD_CACHE.set(k, { base: s, blobs: c.blobs });
  return CLOUD_CACHE.get(k);
}

function cloud(w, h, seed, fill, opacity = 1, hi = null, hiOp = 0.25) {
  const c = cloudShape(w, h, seed);
  let s = g('', c.base, { fill, opacity: f(opacity, 3) });
  if (hi) {
    let hh = '';
    for (let i = 0; i < Math.min(3, c.blobs.length); i++) {
      const b = c.blobs[Math.floor((i + 1) * c.blobs.length / 4)];
      hh += ellipse(b.cx + b.rx * 0.15, b.cy - b.ry * 0.42, b.rx * 0.62, b.ry * 0.34, { fill: hi, opacity: f(hiOp, 3) });
    }
    s += g('', hh);
  }
  return s;
}

// precomputed storm cloud bank definitions
const STORM_LAYERS = [
  {
    speed: 7, color: '#33446c', opacity: 0.55, hi: '#5d6f9c', hiOp: 0.28,
    clouds: seededArray(11, 9, (r, i) => ({ x: i * 250 + r() * 120 - 60, y: 150 + r() * 230, w: 420 + r() * 240, h: 110 + r() * 60, seed: 100 + i })),
  },
  {
    speed: 14, color: '#1f2e4d', opacity: 0.88, hi: '#44577f', hiOp: 0.3,
    clouds: seededArray(22, 9, (r, i) => ({ x: i * 260 + r() * 130 - 100, y: 70 + r() * 270, w: 500 + r() * 300, h: 150 + r() * 70, seed: 200 + i })),
  },
  {
    speed: 24, color: '#0e172b', opacity: 0.96, hi: '#2e4066', hiOp: 0.32,
    clouds: seededArray(33, 8, (r, i) => ({ x: i * 300 + r() * 160 - 140, y: -40 + r() * 220, w: 520 + r() * 360, h: 170 + r() * 90, seed: 300 + i })),
  },
];

export function stormClouds({ t = 0, opacity = 1, yShift = 0, layerMask = null, tint = 0 }) {
  if (opacity <= 0.001) return '';
  let s = '';
  for (let li = 0; li < STORM_LAYERS.length; li++) {
    const L = STORM_LAYERS[li];
    const span = W + 700;
    const off = (((t * L.speed + li * 260) % span) + span) % span - 350;
    for (let copy = 0; copy < 2; copy++) {
      let inner = '';
      for (const c of L.clouds) {
        inner += g(txy(c.x - off + copy * span, c.y + yShift), cloud(c.w, c.h, c.seed, L.color, L.opacity, L.hi, L.hiOp));
      }
      s += inner;
    }
    if (tint > 0 && li === 2) {
      s += rect(-200, -200, W + 400, 780, { fill: '#5b7bd6', opacity: f(tint * 0.08, 3), style: 'mix-blend-mode:screen' });
    }
  }
  return g('', s, { opacity: f(opacity, 3) });
}

// soft, fair-weather cloud clusters
export function softClouds({ t = 0, seed = 5, count = 6, y0 = 520, y1 = 760, color = '#7c8fc2', hi = '#dfe8ff', opacity = 0.5, speed = 5, xShift = 0, scale = 1 }) {
  if (opacity <= 0.001) return '';
  const defs = seededArray(seed, count, (r, i) => ({
    x: r() * (W + 500), y: lerp(y0, y1, r()), w: (240 + r() * 260) * scale, h: (60 + r() * 50) * scale, sd: seed * 100 + i,
  }));
  let s = '';
  for (const c of defs) {
    for (let copy = 0; copy < 2; copy++) {
      let x = ((c.x + t * speed - xShift) % (W + 500) + (W + 500)) % (W + 500) - 250 + copy * (W + 500);
      s += g(txy(x, c.y), cloud(c.w, c.h, c.sd, color, 1, hi, 0.35));
    }
  }
  return g('', s, { opacity: f(opacity, 3) });
}

// ---------------------------------------------------------------- rain, motes, sparkles
const RAIN = seededArray(818, 240, (r) => ({
  x: r(), y: r(), len: 18 + r() * 34, w: 1 + r() * 1.8, op: 0.16 + r() * 0.36, sp: 0.75 + r() * 0.55,
}));

export function rain({ t = 0, intensity = 1, count = 170, angle = -15, color = '#c2ddff', opacity = 0.5, speed = 1500, xShift = 0, yMax = H + 100, seed = 0, width = W }) {
  if (intensity <= 0.01) return '';
  const n = Math.min(count, RAIN.length);
  const ang = (angle * Math.PI) / 180;
  const sx = Math.sin(ang);
  const cy = Math.cos(ang);
  let s = '';
  for (let i = 0; i < n; i++) {
    const d = RAIN[i];
    const sp = speed * d.sp;
    const spanX = width + 300;
    const spanY = yMax + 200;
    const yy = ((d.y * spanY + t * sp + seed * 37) % spanY + spanY) % spanY - 120;
    const xx = ((d.x * spanX + t * sp * (sx / Math.max(cy, 0.2)) + t * 160 + seed * 53) % spanX + spanX) % spanX - 150 + xShift * d.sp;
    const L = d.len * (0.8 + intensity * 0.5);
    s += line(xx, yy, xx + sx * L, yy + cy * L, {
      stroke: color, 'stroke-width': f(d.w, 2), 'stroke-linecap': 'round', opacity: f(d.op * opacity * intensity, 3),
    });
  }
  return g('', s);
}

const MOTES = seededArray(5150, 46, (r) => ({ x: r(), y: r(), r: 1.2 + r() * 2.6, ph: r() * TAU, sp: 0.2 + r() * 0.5, drift: 20 + r() * 50 }));

export function dustMotes({ t = 0, x = 0, y = 0, w = W, h = H, count = 34, color = '#ffe4a8', opacity = 0.5, seed = 0 }) {
  if (opacity <= 0.001) return '';
  let s = '';
  for (let i = 0; i < Math.min(count, MOTES.length); i++) {
    const m = MOTES[(i + seed * 7) % MOTES.length];
    const px = x + ((m.x * w + Math.sin(t * m.sp + m.ph) * m.drift + t * 6) % w + w) % w;
    const py = y + ((m.y * h + Math.cos(t * m.sp * 0.8 + m.ph * 1.3) * m.drift * 0.6 - t * 7 * m.sp) % h + h) % h;
    const tw = 0.45 + 0.55 * Math.sin(t * (0.7 + m.sp) + m.ph);
    s += circle(px, py, m.r * (0.7 + 0.3 * tw), { fill: color, opacity: f(clamp(opacity * tw, 0, 1), 3) });
    if (m.r > 2.6) s += circle(px, py, m.r * 3.2, { fill: color, opacity: f(opacity * 0.14, 3), filter: 'url(#blur-tiny)' });
  }
  return s;
}

export function sparkleBurst({ t = 0, x, y, r = 120, count = 14, color = '#ffe9a8', seed = 1, opacity = 1, t0 = 0, life = 1.6, speed = 1 }) {
  const lt = t - t0;
  if (opacity <= 0.001 || lt < 0 || lt > life) return '';
  const u = lt / life;
  const fade = Math.sin(Math.PI * Math.pow(u, 0.7)) * opacity;
  const rr = mulberry32(seed * 733 + 7);
  let s = circle(x, y, r * (0.3 + 0.7 * Math.sin(Math.PI * u)), { fill: `url(#glow-gold)`, opacity: f(fade * 0.5, 3) });
  for (let i = 0; i < count; i++) {
    const a = rr() * TAU;
    const dist = r * (0.25 + rr() * 0.85) * Math.pow(u, 0.55) * speed;
    const px = x + Math.cos(a) * dist;
    const py = y + Math.sin(a) * dist - 22 * u;
    const sz = (4 + rr() * 9) * (1 - u * 0.5);
    const tw = 0.5 + 0.5 * Math.sin(lt * 14 + i * 2.7);
    s += star4(px, py, sz, lt * 60 + i * 30, i % 3 === 0 ? '#ffffff' : color, f(clamp(fade * (0.5 + 0.5 * tw), 0, 1), 3), false);
    s += circle(px, py, sz * 0.9, { fill: color, opacity: f(fade * 0.18, 3), filter: 'url(#blur-tiny)' });
  }
  return g('', s);
}

// ---------------------------------------------------------------- lightning
export function makeBolt(seed, x, yTop, yBot, spread = 150) {
  const r = mulberry32(seed);
  const main = [{ x, y: yTop }];
  const steps = 9;
  let cx = x;
  for (let i = 1; i <= steps; i++) {
    const u = i / steps;
    cx += (r() - 0.5) * spread * (0.6 + 0.8 * Math.sin(u * Math.PI));
    main.push({ x: cx, y: lerp(yTop, yBot, u + (r() - 0.5) * 0.04) });
  }
  const branches = [];
  for (let b = 0; b < 3; b++) {
    let idx = 2 + Math.floor(r() * 5);
    let p = main[idx];
    const dir = r() > 0.5 ? 1 : -1;
    const pts = [p];
    const n = 2 + Math.floor(r() * 3);
    let bx = p.x;
    let by = p.y;
    for (let k = 0; k < n; k++) {
      bx += dir * (28 + r() * 70);
      by += 34 + r() * 55;
      pts.push({ x: bx, y: by });
    }
    branches.push(pts);
  }
  return { main, branches };
}
const _boltCache = new Map();
function getBolt(seed, x, yTop, yBot, spread) {
  const k = `${seed}|${Math.round(x)}|${Math.round(yTop)}|${Math.round(yBot)}`;
  if (!_boltCache.has(k)) _boltCache.set(k, makeBolt(seed, x, yTop, yBot, spread));
  return _boltCache.get(k);
}
export function boltPoly(pts) {
  return pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${f(p.x)} ${f(p.y)}`).join(' ');
}

// Draw an active lightning flash from a scheduled strike list.
export function lightning({ t, strikes, yTop = 60, yBot = 620, seed = 1, spread = 150 }) {
  let s = '';
  for (let i = 0; i < strikes.length; i++) {
    const st = strikes[i];
    const dt = t - st.at;
    if (dt < 0 || dt > 0.42) continue;
    const env = clamp(Math.exp(-dt * 9) + (dt > 0.09 && dt < 0.17 ? 0.55 : 0) + (dt > 0.22 && dt < 0.3 ? 0.22 : 0));
    if (env < 0.04) continue;
    const bolt = getBolt(st.seed ?? seed + i * 17, st.x ?? 600 + i * 531, yTop, st.yBot ?? yBot, spread);
    let d = boltPoly(bolt.main);
    let bd = '';
    for (const br of bolt.branches) bd += boltPoly(br) + ' ';
    const core = path(d, { fill: 'none', stroke: '#f4f7ff', 'stroke-width': 5.5, 'stroke-linejoin': 'miter', 'stroke-linecap': 'round' });
    const halo = path(d + ' ' + bd, { fill: 'none', stroke: '#8fb4ff', 'stroke-width': 16, 'stroke-linejoin': 'miter', opacity: 0.55 });
    const faint = path(d, { fill: 'none', stroke: '#cfdcff', 'stroke-width': 2.2, opacity: 0.8 });
    s += g('', halo, { filter: 'url(#blur-tiny)' }) + core + path(bd, { fill: 'none', stroke: '#e9f0ff', 'stroke-width': 2.4, opacity: 0.75, 'stroke-linecap': 'round' }) + faint;
    s = g('', s, { opacity: f(env * (st.intensity ?? 1), 3) });
    // only render strongest active strike; typically one at a time
    break;
  }
  return s;
}
