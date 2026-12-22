// Shared deterministic drawing helpers + gradients for the Signal visual pack.
import {
  TAU, clamp, lerp, smoothstep, window01, pulse, ease, f,
  circle, ellipse, rect, path, line, polygon, g, lg, rg, text, esc,
  txy, hash, noise1, seededArray, mulberry32, strikeCurve, mix, clipPath,
} from '../../../lumen/core/svg.js';

// ------------------------------------------------------------ performance + timing
export function speechAt(ctx, speaker) {
  const { shot, tg } = ctx;
  for (const c of shot.dialogue || []) {
    if (c.speaker !== speaker) continue;
    const dur = c.envelope ? c.envelope.length / (c.envRate || 30) : 0;
    if (!c.envelope || tg < c.start - 0.04 || tg > c.start + dur + 0.06) continue;
    const lt = tg - c.start;
    const fi = clamp(lt * (c.envRate || 30), 0, c.envelope.length - 1);
    const i0 = Math.floor(fi);
    const i1 = Math.min(c.envelope.length - 1, i0 + 1);
    const amp = lerp(c.envelope[i0] ?? 0, c.envelope[i1] ?? 0, fi - i0);
    let shape = null;
    if (c.words) {
      for (const w of c.words) {
        if (lt >= w.start - 0.01 && lt <= w.end + 0.035) {
          const p = clamp((lt - w.start) / Math.max(0.04, w.end - w.start));
          for (const seg of w.vis || []) {
            if (p >= seg[1] - 0.001 && p <= seg[2] + 0.001) { shape = seg[0]; break; }
          }
          if (!shape && w.vis && w.vis.length) shape = w.vis[Math.min(w.vis.length - 1, Math.floor(p * w.vis.length))][0];
          break;
        }
      }
    }
    return { talking: amp > 0.07, amp, shape: shape || 'A', cue: c, lt, dur };
  }
  return { talking: false, amp: 0, shape: null, cue: null, lt: 0, dur: 0 };
}

export function blinkAt(t, seed = 1, period = 4.1) {
  const p = period + hash(seed * 3.71 + 0.3) * 1.4;
  const off = hash(seed * 9.13 + 1.7) * p;
  const u = (((t + off) % p) + p) % p;
  const d = 0.13;
  if (u < d) return 1 - 0.94 * Math.sin((u / d) * Math.PI);
  return 1;
}

// Local camera (the core camera() is fixed to 1920x1080; Lumen projects may use any size).
export function camLocal(content, opt = {}) {
  const { W = 1280, H = 720, cx = W / 2, cy = H / 2, zoom = 1, dx = 0, dy = 0, rot = 0, shake = 0, seed = 1, t = 0 } = opt;
  let sx = 0, sy = 0;
  if (shake > 0) {
    sx = (noise1(t * 21 + seed * 13.7) - 0.5) * 2 * shake;
    sy = (noise1(t * 19 + seed * 7.3 + 50) - 0.5) * 2 * shake;
  }
  return `<g transform="translate(${f(W / 2 + dx + sx)} ${f(H / 2 + dy + sy)}) rotate(${f(rot, 3)}) scale(${f(zoom, 5)}) translate(${f(-cx)} ${f(-cy)})">${content}</g>`;
}

export function fadeOverlay(t, dur, inDur = 0.45, outDur = 0.4, W = 1280, H = 720) {
  let s = '';
  const a = 1 - smoothstep(0, inDur, t);
  if (a > 0.002) s += rect(-20, -20, W + 40, H + 40, { fill: '#01030a', opacity: f(a, 3) });
  const b = smoothstep(dur - outDur, dur - 0.02, t);
  if (b > 0.002) s += rect(-20, -20, W + 40, H + 40, { fill: '#01030a', opacity: f(b, 3) });
  return s;
}

// 4-point sparkle
export function star4(x, y, r, rot = 0, fill = '#ffffff', opacity = 1) {
  const d = `M 0 ${-r} Q ${r * 0.16} ${-r * 0.16} ${r} 0 Q ${r * 0.16} ${r * 0.16} 0 ${r} Q ${-r * 0.16} ${r * 0.16} ${-r} 0 Q ${-r * 0.16} ${-r * 0.16} 0 ${-r} Z`;
  return g(`translate(${f(x)} ${f(y)}) rotate(${f(rot)})`, path(d, { fill, opacity }));
}

// ------------------------------------------------------------ defs
export function packDefs() {
  return [
    // skies and sea
    lg('sig-sky-night', [[0, '#02050f'], [0.45, '#08142b'], [0.78, '#15294b'], [1, '#34466e']]),
    lg('sig-sky-storm', [[0, '#030611'], [0.38, '#08152d'], [0.7, '#172b50'], [0.9, '#3a4c78'], [1, '#685b82']]),
    lg('sig-sky-dawn', [[0, '#10194c'], [0.2, '#2a3278'], [0.4, '#744c97'], [0.57, '#d47690'], [0.72, '#f6a47a'], [0.86, '#ffcf8e'], [1, '#ffe9bd']]),
    lg('sig-window-sky', [[0, '#030816'], [0.45, '#0b1d3d'], [0.8, '#213b64'], [1, '#4b5479']]),
    lg('sig-sea-storm-a', [[0, '#2a4468'], [1, '#1a3152']]),
    lg('sig-sea-storm-b', [[0, '#1d365a'], [1, '#112743']]),
    lg('sig-sea-storm-c', [[0, '#132948'], [1, '#0a1b31']]),
    lg('sig-sea-storm-d', [[0, '#0a1a31'], [1, '#06111f']]),
    lg('sig-sea-dawn-a', [[0, '#ffdca8'], [1, '#f4a892']]),
    lg('sig-sea-dawn-b', [[0, '#f7b097'], [1, '#d481a1']]),
    lg('sig-sea-dawn-c', [[0, '#d48cab'], [1, '#a678b8']]),
    lg('sig-sea-dawn-d', [[0, '#a57dbb'], [1, '#7270be']]),
    lg('sig-sea-dawn-e', [[0, '#6d74c0'], [1, '#4256a2']]),
    lg('sig-sea-dawn-f', [[0, '#3e57a0'], [1, '#21397c']]),
    lg('sig-warm-sky', [[0, '#ffc46b', 0], [1, '#ffc46b', 0.22]]),

    // radio room
    lg('sig-wall', [[0, '#0d1d30'], [0.55, '#091626'], [1, '#040b14']], { x1: 0, y1: 0, x2: 0.15, y2: 1 }),
    lg('sig-desk', [[0, '#5a3b30'], [0.45, '#3d2826'], [1, '#241a20']]),
    lg('sig-desk-front', [[0, '#1d151a'], [0.5, '#120e14'], [1, '#07070c']]),
    lg('sig-metal', [[0, '#42596b'], [0.28, '#283b4b'], [0.72, '#182633'], [1, '#0c151e']], { x1: 0, y1: 0, x2: 0.25, y2: 1 }),
    lg('sig-metal-dark', [[0, '#243646'], [0.5, '#152330'], [1, '#09111a']], { x1: 0, y1: 0, x2: 0.2, y2: 1 }),
    lg('sig-rack', [[0, '#1b2c3a'], [0.5, '#101d29'], [1, '#08111a']], { x1: 0, y1: 0, x2: 1, y2: 1 }),
    lg('sig-brass', [[0, '#ffe0a3'], [0.4, '#d6a052'], [0.75, '#8a5b28'], [1, '#4a3016']], { x1: 0, y1: 0, x2: 1, y2: 0.3 }),
    lg('sig-lamp-shade', [[0, '#2f4a4e'], [0.55, '#1b3036'], [1, '#0e1b22']], { x1: 0, y1: 0, x2: 1, y2: 1 }),
    lg('sig-lamp-cone', [[0, '#ffe2a8', 0.38], [0.55, '#ffc46b', 0.13], [1, '#ffc46b', 0]], { x1: 0, y1: 0, x2: 0.2, y2: 1 }),
    lg('sig-skin', [[0, '#f3c4a2'], [0.55, '#dba07f'], [1, '#b37660']], { x1: 0, y1: 0, x2: 1, y2: 1 }),
    lg('sig-jacket', [[0, '#21535e'], [0.45, '#143640'], [1, '#0a1f29']], { x1: 0, y1: 0, x2: 0.8, y2: 1 }),
    rg('sig-glow-warm', [[0, '#ffd38c', 0.85], [0.3, '#ffb05e', 0.42], [0.65, '#ff9440', 0.12], [1, '#ff9440', 0]]),
    rg('sig-glow-cool', [[0, '#8fe9ff', 0.7], [0.35, '#4ea8e8', 0.3], [0.7, '#3159b8', 0.08], [1, '#3159b8', 0]]),
    rg('sig-glow-teal', [[0, '#9ff7e6', 0.75], [0.36, '#38c7bd', 0.34], [0.72, '#16616c', 0.08], [1, '#16616c', 0]]),
    rg('sig-glow-amber', [[0, '#ffe4ae', 0.95], [0.3, '#ffbe6a', 0.55], [0.66, '#ff923f', 0.14], [1, '#ff923f', 0]]),
    rg('sig-glow-red', [[0, '#ffb0a0', 0.95], [0.3, '#ff5d50', 0.6], [0.65, '#c22b2b', 0.14], [1, '#c22b2b', 0]]),
    rg('sig-skin-light', [[0, '#ffd9b8', 0.5], [0.65, '#ffc086', 0.12], [1, '#ffc086', 0]]),

    // scope
    lg('sig-desk-bg', [[0, '#07131d'], [0.5, '#0b1a28'], [1, '#04090f']], { x1: 0, y1: 0, x2: 1, y2: 1 }),
    rg('sig-scope-bg', [[0, '#0c3132'], [0.45, '#072022'], [0.82, '#031012'], [1, '#01080a']]),
    lg('sig-bezel', [[0, '#3b5568'], [0.25, '#22374a'], [0.6, '#132332'], [0.85, '#1e3245'], [1, '#0a141e']], { x1: 0, y1: 0, x2: 0.6, y2: 1 }),
    lg('sig-knob', [[0, '#3a5062'], [0.45, '#1c2d3c'], [1, '#0a131c']], { x1: 0, y1: 0, x2: 0.6, y2: 1 }),

    // dish / exterior / dawn
    lg('sig-cliff', [[0, '#172943'], [0.45, '#0d1a2e'], [1, '#040911']], { x1: 0, y1: 0, x2: 0.2, y2: 1 }),
    lg('sig-hill', [[0, '#2b2549'], [0.35, '#1a1836'], [0.75, '#0c0d22'], [1, '#070814']], { x1: 0, y1: 0, x2: 0.3, y2: 1 }),
    lg('sig-dish-night', [[0, '#36506d'], [0.35, '#1c3048'], [0.75, '#0e1c2f'], [1, '#070f1a']], { x1: 0, y1: 0, x2: 1, y2: 1 }),
    lg('sig-dish-dawn', [[0, '#4c3c68'], [0.35, '#2a2448'], [0.7, '#171632'], [1, '#0c0c20']], { x1: 0, y1: 0, x2: 1, y2: 1 }),
    lg('sig-title-gold', [[0, '#fff8e6'], [0.45, '#ffe1a4'], [1, '#f2b25c']], { x1: 0, y1: 0, x2: 0, y2: 1 }),

    // filters
    '<filter id="sig-blur-soft" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="8"/></filter>',
    '<filter id="sig-blur-big" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="22"/></filter>',
    '<filter id="sig-blur-tiny" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="2.4"/></filter>',
    '<filter id="sig-glow-filter" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="4.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>',
    '<filter id="sig-title-shadow" x="-30%" y="-60%" width="160%" height="220%"><feDropShadow dx="0" dy="5" stdDeviation="9" flood-color="#0a0616" flood-opacity="0.6"/></filter>',
    '<clipPath id="sig-win-clip"><rect x="72" y="68" width="392" height="352" rx="5"/></clipPath>',
    '<clipPath id="sig-scope-clip"><circle cx="560" cy="318" r="222"/></clipPath>',
  ].join('\n');
}

// ------------------------------------------------------------ clouds
const STORM_LAYERS = [
  {
    speed: 6, color: '#3a4e78', hi: '#7189b8', op: 0.5, hiOp: 0.22,
    clouds: seededArray(7101, 6, (r, i) => ({ x: i * 290 + r() * 140 - 80, y: 180 + r() * 130, w: 420 + r() * 240, h: 95 + r() * 55, seed: 710 + i })),
  },
  {
    speed: 13, color: '#22365b', hi: '#4d6394', op: 0.82, hiOp: 0.26,
    clouds: seededArray(7202, 6, (r, i) => ({ x: i * 310 + r() * 150 - 120, y: 90 + r() * 150, w: 500 + r() * 260, h: 120 + r() * 60, seed: 720 + i })),
  },
  {
    speed: 21, color: '#0d1930', hi: '#2c426c', op: 0.95, hiOp: 0.28,
    clouds: seededArray(7303, 6, (r, i) => ({ x: i * 330 + r() * 170 - 150, y: -10 + r() * 140, w: 540 + r() * 300, h: 140 + r() * 75, seed: 730 + i })),
  },
];

function cloudBlobs(seed, w, h) {
  const r = mulberry32(seed);
  let body = ellipse(0, 0, w * 0.5, h * 0.3);
  const n = 5 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) {
    const u = n === 1 ? 0.5 : i / (n - 1);
    const cx = (u - 0.5) * w * 0.82 + (r() - 0.5) * w * 0.06;
    const mid = 1 - Math.abs(u - 0.5) * 1.2;
    const rx = w * (0.1 + r() * 0.085) * (0.75 + mid * 0.4);
    const ry = h * (0.26 + r() * 0.2) * (0.65 + mid * 0.55);
    const cy = -ry * (0.4 + r() * 0.25);
    body += ellipse(cx, cy, rx, ry);
  }
  return body;
}

export function stormClouds(t, opt = {}) {
  const { W = 1280, opacity = 1, yShift = 0, tint = 0, spanPad = 700 } = opt;
  if (opacity <= 0.001) return '';
  let s = '';
  for (let li = 0; li < STORM_LAYERS.length; li++) {
    const L = STORM_LAYERS[li];
    const span = W + spanPad;
    const off = (((t * L.speed + li * 240) % span) + span) % span - spanPad * 0.5;
    for (let copy = 0; copy < 2; copy++) {
      let body = '';
      let hi = '';
      for (const c of L.clouds) {
        const px = c.x - off + copy * span;
        const py = c.y + yShift;
        body += g(txy(px, py), cloudBlobs(c.seed, c.w, c.h));
        hi += g(txy(px, py), ellipse(-c.w * 0.1, -c.h * 0.28, c.w * 0.2, c.h * 0.08));
      }
      s += g('', body, { fill: L.color, opacity: f(L.op, 3), filter: 'url(#sig-blur-tiny)' });
      s += g('', hi, { fill: L.hi, opacity: f(L.hiOp, 3), filter: 'url(#sig-blur-tiny)' });
    }
  }
  if (tint > 0.02) s += rect(-100, -100, W + 200, 620, { fill: '#7d9de6', opacity: f(tint * 0.1, 3), style: 'mix-blend-mode:screen' });
  return g('', s, { opacity: f(opacity, 3) });
}

// ------------------------------------------------------------ rain
const RAIN = seededArray(8813, 110, (r) => ({
  x: r(), y: r(), len: 16 + r() * 32, w: 0.8 + r() * 1.5, op: 0.14 + r() * 0.34, sp: 0.75 + r() * 0.55,
}));

export function rainLayer(t, opt = {}) {
  const {
    x0 = 0, y0 = 0, x1 = 1280, y1 = 720, count = 70, speed = 1050, angle = -14,
    color = '#cfe6ff', opacity = 0.5, seed = 0, lenScale = 1,
  } = opt;
  if (opacity <= 0.005) return '';
  const w = x1 - x0, h = y1 - y0;
  const ang = (angle * Math.PI) / 180;
  const tx = Math.sin(ang) / Math.max(0.2, Math.cos(ang));
  const n = Math.min(count, RAIN.length);
  let s = '';
  for (let i = 0; i < n; i++) {
    const d = RAIN[i];
    const sp = speed * d.sp;
    const yy = y0 + ((((d.y * h + t * sp + seed * 37) % h) + h) % h);
    const L = d.len * lenScale;
    // drift horizontally with the fall and wrap inside the rect
    const xx = x0 + ((((d.x * w + (yy - y0) * tx + seed * 53) % w) + w) % w);
    const y2 = yy + Math.cos(ang) * L;
    const x2 = xx + Math.sin(ang) * L;
    if (yy > y1 || xx < x0 || xx > x1) continue;
    s += line(xx, yy, x2, y2, { stroke: color, 'stroke-width': f(d.w, 2), 'stroke-linecap': 'round', opacity: f(clamp(d.op * opacity, 0, 1), 3) });
  }
  return g('', s);
}

// ------------------------------------------------------------ sea bands
export function waveBandPath(t, { y = 520, amp = 10, freq = 0.008, speed = 0.8, phase = 0, x0 = -80, x1 = 1360, bottom = 760, step = 40, fn = null }) {
  let top = '';
  for (let x = x0; x <= x1 + 0.1; x += step) {
    const yy = y + Math.sin(x * freq + t * speed + phase) * amp + Math.sin(x * freq * 0.43 - t * speed * 0.62 + phase * 1.9 + 1.1) * amp * 0.42 + (fn ? fn(x) : 0);
    top += `${x === x0 ? 'M' : 'L'} ${f(x)} ${f(yy)} `;
  }
  return `${top}L ${f(x1)} ${f(bottom)} L ${f(x0)} ${f(bottom)} Z`;
}

export function waveCrestPath(t, { y = 520, amp = 10, freq = 0.008, speed = 0.8, phase = 0, x0 = -80, x1 = 1360, step = 30, fn = null }) {
  let top = '';
  for (let x = x0; x <= x1 + 0.1; x += step) {
    const yy = y + Math.sin(x * freq + t * speed + phase) * amp + Math.sin(x * freq * 0.43 - t * speed * 0.62 + phase * 1.9 + 1.1) * amp * 0.42 + (fn ? fn(x) : 0);
    top += `${x === x0 ? 'M' : 'L'} ${f(x)} ${f(yy)} `;
  }
  return top;
}

export function stormSea(t, opt = {}) {
  const { horizon = 512, flash = 0, W = 1280, intensity = 0.85 } = opt;
  const hz = horizon;
  let s = '';
  s += rect(-80, hz - 16, W + 160, 40, { fill: '#3b5580', opacity: 0.35, filter: 'url(#sig-blur-soft)' });
  const bands = [
    { dy: 2, amp: 4, freq: 0.0088, speed: 0.45, fill: 'url(#sig-sea-storm-a)', hi: '#86b6d8', hiOp: 0.32 },
    { dy: 26, amp: 7, freq: 0.008, speed: 0.62, fill: 'url(#sig-sea-storm-b)', hi: '#7fb0d4', hiOp: 0.3 },
    { dy: 62, amp: 11, freq: 0.007, speed: 0.8, fill: 'url(#sig-sea-storm-b)', hi: '#8fc2e2', hiOp: 0.28 },
    { dy: 108, amp: 15, freq: 0.0062, speed: 0.98, fill: 'url(#sig-sea-storm-c)', hi: '#9bd0ee', hiOp: 0.26 },
    { dy: 164, amp: 20, freq: 0.0056, speed: 1.12, fill: 'url(#sig-sea-storm-c)', hi: '#a4d8f4', hiOp: 0.24 },
    { dy: 232, amp: 25, freq: 0.005, speed: 1.28, fill: 'url(#sig-sea-storm-d)', hi: '#a9ddf6', hiOp: 0.2 },
  ];
  const ak = 0.72 + intensity * 0.4;
  bands.forEach((b, i) => {
    const o = { y: hz + b.dy, amp: b.amp * ak, freq: b.freq, speed: b.speed, phase: i * 1.27, step: 40, bottom: 800 };
    s += path(waveBandPath(t, o), { fill: b.fill });
    s += path(waveCrestPath(t, { ...o, step: 26 }), { fill: 'none', stroke: b.hi, 'stroke-width': f(2 + i * 0.3, 2), 'stroke-linecap': 'round', opacity: f(b.hiOp * (0.72 + 0.28 * Math.sin(t * b.speed + i)), 3) });
    s += path(waveCrestPath(t, { ...o, y: o.y + o.amp * 0.9, phase: o.phase + 2.2, step: 42 }), { fill: 'none', stroke: '#020913', 'stroke-width': 3, opacity: 0.25 });
  });
  // foam flecks
  for (let i = 0; i < 22; i++) {
    const u = hash(i * 3.7 + 0.4);
    const yy = hz + 70 + u * 170 + Math.sin(t * 1.4 + i) * 4;
    const xx = ((hash(i * 7.1 + 2.2) * (W + 200) + Math.sin(t * 0.8 + i * 1.7) * 50 + t * 10) % (W + 200)) - 100;
    const op = 0.08 + 0.22 * Math.abs(Math.sin(t * 1.1 + i * 1.3));
    s += ellipse(xx, yy, 12 + hash(i * 5.3) * 32, 1.8 + hash(i) * 1.5, { fill: '#d4ecff', opacity: f(op * intensity, 3) });
  }
  if (flash > 0.02) s += rect(-80, hz - 20, W + 160, 800 - hz, { fill: '#a9c7ff', opacity: f(flash * 0.14, 3), style: 'mix-blend-mode:screen' });
  return s;
}

// ------------------------------------------------------------ lightning
function makeBolt(seed, x, yTop, yBot, spread = 110) {
  const r = mulberry32(seed);
  const pts = [[x, yTop]];
  let cx = x;
  const steps = 9;
  for (let i = 1; i <= steps; i++) {
    const u = i / steps;
    cx += (r() - 0.5) * spread * (0.4 + 0.9 * Math.sin(u * Math.PI));
    pts.push([cx, lerp(yTop, yBot, u + (r() - 0.5) * 0.03)]);
  }
  let d = `M ${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 1; i < pts.length; i++) d += ` L ${f(pts[i][0])} ${f(pts[i][1])}`;
  let br = '';
  for (let b = 0; b < 3; b++) {
    const idx = 2 + Math.floor(r() * 5);
    const p = pts[idx];
    const dir = r() > 0.5 ? 1 : -1;
    let bx = p[0], by = p[1];
    let bd = `M ${f(bx)} ${f(by)}`;
    const n = 2 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      bx += dir * (14 + r() * 36);
      by += 18 + r() * 34;
      bd += ` L ${f(bx)} ${f(by)}`;
    }
    br += bd + ' ';
  }
  return { d, br };
}

export function lightning(t, strikes, opt = {}) {
  const { yTop = 30, yBot = 500, W = 1280, spread = 125, boltOpacity = 1 } = opt;
  let s = '';
  for (const st of strikes) {
    const dt = t - st.at;
    if (dt < 0 || dt > 0.62) continue;
    const flick = dt < 0.1 ? 1 : dt < 0.18 ? 0.45 : dt < 0.26 ? 0.85 : Math.exp(-(dt - 0.26) * 9);
    const op = clamp(flick * (st.intensity ?? 1) * boltOpacity, 0, 1);
    if (op < 0.03) continue;
    const { d, br } = makeBolt(st.seed, st.x, yTop, yBot, spread);
    const g1 = g('', path(d, { fill: 'none', stroke: '#cfe4ff', 'stroke-width': 13, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: f(op * 0.32, 3), filter: 'url(#sig-blur-soft)' }) + path(br, { fill: 'none', stroke: '#cfe4ff', 'stroke-width': 7, 'stroke-linecap': 'round', opacity: f(op * 0.22, 3), filter: 'url(#sig-blur-tiny)' }));
    const g2 = path(d, { fill: 'none', stroke: '#f4f9ff', 'stroke-width': 3.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: f(op, 3) }) +
      path(br, { fill: 'none', stroke: '#e1eeff', 'stroke-width': 1.8, 'stroke-linecap': 'round', opacity: f(op * 0.75, 3) });
    s += g1 + g2;
    s += ellipse(st.x, yTop + 70, 280, 150, { fill: 'url(#sig-glow-cool)', opacity: f(op * 0.4, 3), style: 'mix-blend-mode:screen' });
  }
  return s;
}

// ------------------------------------------------------------ misc
export function arcPath(cx, cy, r, a0, a1, steps = 24) {
  let d = '';
  for (let i = 0; i <= steps; i++) {
    const a = ((lerp(a0, a1, i / steps)) * Math.PI) / 180;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    d += `${i === 0 ? 'M' : 'L'} ${f(x)} ${f(y)} `;
  }
  return d.trim();
}

export function softGlow(cx, cy, rx, ry, fill, opacity = 1, style = undefined) {
  return ellipse(cx, cy, rx, ry, { fill, opacity: f(opacity, 3), ...(style ? { style } : {}) });
}
