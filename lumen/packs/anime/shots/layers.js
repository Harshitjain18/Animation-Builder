// Screen-space and action layers: speed lines, impact flash, captions, cards, motes.
import { TAU, f, hash, smoothstep, circle, rect, line, polygon, text } from '../../../core/svg.js';

export function speedLines(t, seed) {
  let s = '';
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * TAU + hash(i * 3.1 + seed * 9) * 0.12;
    const ca = Math.cos(a), sa = Math.sin(a);
    const r0 = 300 + hash(i * 7.3 + 2) * 140 + Math.sin(t * 12 + i) * 14;
    const r1 = r0 + 170 + hash(i * 2.7 + 4) * 230;
    const w = 2 + hash(i * 5.1) * 6;
    s += line(640 + ca * r0 * 1.25, 360 + sa * r0 * 0.85, 640 + ca * r1 * 1.25, 360 + sa * r1 * 0.85, {
      stroke: i % 5 === 0 ? '#ffffff' : '#0b0d18', 'stroke-width': f(w, 2),
      opacity: f(0.12 + hash(i + 3) * 0.18, 2), 'stroke-linecap': 'round',
    });
  }
  return s;
}

export function impactLayer(tm, W, H, p, time, seed, focusX, focusY) {
  if (!tm.active || tm.phase !== 'impact' || !tm.flash) return '';
  const white = tm.flash.color === 'white';
  const decay = tm.flash.decay;
  const bg = white ? '#f8f9ff' : (time === 'day' ? '#0a0d18' : p.ink);
  const lineCol = white ? '#0b0c14' : '#ffffff';
  const op = (white ? 0.82 : 0.92) * (0.5 + 0.5 * decay);
  let s = rect(0, 0, W, H, { fill: bg, opacity: f(op, 3) });
  const cx = focusX ?? W * 0.5 + (seed - 0.5) * W * 0.12;
  const cy = focusY ?? H * 0.46;
  const R = Math.hypot(W, H);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * TAU + (hash(i * 3.7 + seed * 11) - 0.5) * 0.12;
    const r0 = (0.14 + hash(i * 5.3 + 1) * 0.16) * Math.min(W, H);
    const r1 = r0 + (0.4 + hash(i * 2.9 + 4) * 0.55) * R * 0.6;
    const w = 2 + hash(i * 7.1 + 2) * 6;
    s += line(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, cx + Math.cos(a) * r1, cy + Math.sin(a) * r1, {
      stroke: lineCol, 'stroke-width': f(w * (0.7 + 0.6 * decay), 2),
      opacity: f(0.4 + 0.45 * decay, 2), 'stroke-linecap': 'round',
    });
  }
  s += circle(cx, cy, Math.min(W, H) * (0.12 + 0.1 * (1 - tm.hit)), {
    fill: 'none', stroke: lineCol, 'stroke-width': f(4 * (0.6 + decay), 2), opacity: f(0.35 + 0.35 * decay, 2),
  });
  return s;
}

export function captionLayer(caption, t, dur, W, H, p, time) {
  if (!caption) return '';
  const k = H / 720;
  const fin = smoothstep(0, 0.55, t);
  const fout = 1 - smoothstep(dur - 0.45, dur - 0.05, t);
  const a = fin * fout;
  if (a <= 0.01) return '';
  const x = Math.round(48 * k);
  const y = Math.round(58 * k);
  const fs = Math.round(14 * k);
  const col = time === 'day' ? p.ink : p.rim;
  const slide = (1 - fin) * -14 * k;
  return `<g opacity="${f(a, 3)}" transform="translate(${f(slide)} 0)">` +
    rect(x, y - 14 * k, 3 * k, 34 * k, { fill: col, opacity: 0.85 }) +
    text(x + 14 * k, y, caption.toUpperCase(), {
      'font-family': "'Lato', 'DejaVu Sans', sans-serif", 'font-size': fs, 'font-weight': 700,
      'letter-spacing': 3.2 * k, fill: col, opacity: 0.92,
    }) +
    line(x + 14 * k, y + 10 * k, x + 14 * k + Math.min(260 * k, 34 + caption.length * fs * 0.72), y + 10 * k, { stroke: col, 'stroke-width': 1.4, opacity: 0.45 }) +
    '</g>';
}

export function cardLayer(card, t, dur, W, H, p, time) {
  if (!card) return '';
  const k = Math.min(W / 1280, H / 720);
  const e = smoothstep(0, 0.65, t);
  const out = 1 - smoothstep(dur - 0.3, dur - 0.02, t) * 0.0;
  const a = e * out;
  if (a <= 0.01) return '';
  const dark = time === 'day' ? '#0c1222' : p.ink;
  const light = time === 'night' ? '#f4f6ff' : '#fff8ec';
  const cx = W / 2;
  const cy = H / 2;
  const titleSize = Math.round(58 * k);
  const subSize = Math.round(17 * k);
  const ruleW = Math.min(W * 0.32, 360 * k) * (0.5 + 0.5 * e);
  let s = rect(0, 0, W, H, { fill: dark, opacity: f(0.62 * a, 3) });
  s += `<g opacity="${f(a, 3)}" transform="translate(0 ${f((1 - e) * 16 * k)})">`;
  s += text(cx, cy - 4 * k, String(card.text), {
    'text-anchor': 'middle', 'font-family': "'Lato', 'DejaVu Sans', sans-serif", 'font-size': titleSize,
    'font-weight': 700, 'letter-spacing': 7 * k, fill: light,
  });
  s += line(cx - ruleW / 2, cy + 26 * k, cx + ruleW / 2, cy + 26 * k, { stroke: light, 'stroke-width': 1.6, opacity: 0.6 });
  const dx = cx, dy = cy + 26 * k;
  s += polygon(`${dx},${dy - 5 * k} ${dx + 5 * k},${dy} ${dx},${dy + 5 * k} ${dx - 5 * k},${dy}`, { fill: light, opacity: 0.8 });
  if (card.sub) {
    s += text(cx, cy + 62 * k, String(card.sub), {
      'text-anchor': 'middle', 'font-family': "'Lato', 'DejaVu Sans', sans-serif", 'font-size': subSize,
      'font-weight': 400, 'letter-spacing': 4.5 * k, fill: light, opacity: 0.85,
    });
  }
  s += '</g>';
  return s;
}

export const INTERIOR_SETTINGS = ['room', 'classroom', 'train'];

export function motes(t, p, time, setting) {
  if (time === 'night') return '';
  let s = '';
  for (let i = 0; i < 16; i++) {
    const x = 80 + hash(i * 3.7 + 2) * 1120 + Math.sin(t * 0.4 + i * 1.3) * 16;
    const y = 140 + hash(i * 7.1 + 5) * 480 - ((t * (7 + (i % 4) * 3) + i * 53) % 420);
    const r = 1.2 + hash(i * 2.3) * 2.2;
    s += circle(x, y, r, { fill: p.rim, opacity: f(0.1 + hash(i + 4) * 0.16, 2) });
  }
  return s;
}
