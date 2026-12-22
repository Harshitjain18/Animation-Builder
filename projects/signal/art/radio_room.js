// Shot 1 — "radioRoom": night watch at Relay Station Nine.
// Interior, storm window, operator at the desk (lip-synced from the voice envelope),
// rack, transceiver, desk lamp, logbook and mug. Warm tungsten vs. cold storm light.
import {
  TAU, clamp, lerp, smoothstep, window01, pulse, ease, f,
  circle, ellipse, rect, path, line, polygon, g, text, hash, noise1, seededArray, strikeCurve, mulberry32,
} from '../../../lumen/core/svg.js';
import { speechAt, blinkAt, fadeOverlay, camLocal, rainLayer, lightning } from './common.js';

const WIN = { x: 72, y: 68, w: 392, h: 352 };
const HEAD_X = 598, HEAD_Y = 316;

const WIN_CLOUDS = seededArray(4421, 12, (r) => ({
  x: r(), y: 0.1 + r() * 0.45, w: 70 + r() * 110, h: 22 + r() * 30, sp: 0.35 + r() * 0.5, op: 0.4 + r() * 0.4, seed: r(),
}));
const DROPS = seededArray(5512, 22, (r, i) => ({
  x: 82 + r() * 372, y: 82 + r() * 320, len: 6 + r() * 18, w: 1.2 + r() * 1.6, sp: 0.35 + r() * 0.5, ph: r() * TAU,
}));

function windowView(t, flash) {
  const { x: wx, y: wy, w: ww, h: wh } = WIN;
  let s = rect(wx, wy, ww, wh, { fill: 'url(#sig-window-sky)' });
  if (flash > 0.02) {
    s += rect(wx, wy, ww, wh, { fill: '#bfd7ff', opacity: f(flash * 0.34, 3), style: 'mix-blend-mode:screen' });
    s += ellipse(wx + 250, wy + 110, 230, 150, { fill: '#dfeaff', opacity: f(flash * 0.34, 3), filter: 'url(#sig-blur-big)' });
  }
  // far cloud bank
  for (const c of WIN_CLOUDS) {
    const span = ww + 220;
    const px = wx + ((((c.x * span + t * (12 + c.sp * 14)) % span) + span) % span) - 110;
    const py = wy + c.y * wh;
    s += ellipse(px, py, c.w, c.h, { fill: c.seed > 0.5 ? '#1d3154' : '#2a4067', opacity: f(c.op, 3) });
    if (flash > 0.02) s += ellipse(px - c.w * 0.15, py - c.h * 0.35, c.w * 0.55, c.h * 0.3, { fill: '#a9c2ee', opacity: f(flash * 0.22, 3) });
  }
  // horizon storm sea
  const hz = wy + 258;
  s += rect(wx - 4, hz - 4, ww + 8, 130, { fill: '#0d1d36' });
  for (let i = 0; i < 5; i++) {
    const yy = hz + i * 13;
    const d = `M ${wx - 10} ${yy} ` + Array.from({ length: 14 }, (_, k) => `L ${f(wx - 10 + (k + 1) * (ww + 20) / 14)} ${f(yy + Math.sin(k * 1.3 + t * (0.6 + i * 0.15) + i * 1.8) * (1.5 + i * 0.7))}`).join(' ');
    s += path(d, { fill: 'none', stroke: i < 2 ? '#6f9fc8' : '#4a7ba8', 'stroke-width': f(1.2 + i * 0.25, 2), opacity: f(0.24 + i * 0.05, 3) });
  }
  // far cliff + relay mast silhouette outside
  s += path(`M ${wx - 5} ${wy + wh + 5} L ${wx - 5} ${wy + 300} C ${wx + 50} ${wy + 286} ${wx + 120} ${wy + 300} ${wx + 190} ${wy + 322} L ${wx + 210} ${wy + wh + 5} Z`, { fill: '#081221', opacity: 0.94 });
  const mx = 372, mBase = wy + 274, mTop = wy + 68;
  let mast = line(mx - 9, mBase, mx - 1, mTop + 10, { stroke: '#050b15', 'stroke-width': 3 }) + line(mx + 9, mBase, mx + 3, mTop + 10, { stroke: '#050b15', 'stroke-width': 3 });
  for (let i = 0; i < 8; i++) {
    const u0 = i / 8, u1 = (i + 1) / 8;
    const y0 = lerp(mBase, mTop, u0), y1 = lerp(mBase, mTop, u1);
    const w0 = lerp(9, 3, u0), w1 = lerp(9, 3, u1);
    mast += i % 2 === 0
      ? line(mx - w0, y0, mx + w1, y1, { stroke: '#050b15', 'stroke-width': 1.8 })
      : line(mx + w0, y0, mx - w1, y1, { stroke: '#050b15', 'stroke-width': 1.8 });
  }
  mast += line(mx - 24, mTop + 54, mx + 24, mTop + 54, { stroke: '#050b15', 'stroke-width': 3 }) + line(mx - 30, mTop + 96, mx + 30, mTop + 96, { stroke: '#050b15', 'stroke-width': 2.4 });
  mast += line(mx + 2, mTop + 10, mx + 2, mTop - 14, { stroke: '#050b15', 'stroke-width': 2 });
  s += mast;
  // red beacon + glow
  const blink = 0.55 + 0.45 * Math.sin(t * 2.7);
  s += ellipse(mx + 2, mTop - 14, 22, 22, { fill: 'url(#sig-glow-red)', opacity: f(0.55 + 0.35 * blink, 3) });
  s += circle(mx + 2, mTop - 14, 3.2, { fill: '#ff6e5e', opacity: f(0.7 + 0.3 * blink, 3) });
  // lightning
  s += lightning(t, [
    { at: 2.75, x: 292, seed: 4111, intensity: 1.0 },
    { at: 6.7, x: 194, seed: 4222, intensity: 0.82 },
  ], { yTop: wy + 8, yBot: hz + 30, spread: 62, boltOpacity: 0.95 });
  // rain inside the window
  s += rainLayer(t, { x0: wx, y0: wy, x1: wx + ww, y1: wy + wh, count: 46, speed: 720, angle: -12, color: '#d3e9ff', opacity: 0.55, seed: 3, lenScale: 0.72 });
  // droplets sliding on glass
  for (const d of DROPS) {
    const yy = wy + ((d.y - wy + t * d.sp * 26) % wh + wh) % wh;
    const xx = d.x + Math.sin(t * 0.7 + d.ph) * 1.5;
    s += line(xx, yy, xx - 0.5, yy + d.len, { stroke: '#d9ecff', 'stroke-width': f(d.w, 2), 'stroke-linecap': 'round', opacity: 0.2 });
    s += circle(xx, yy + d.len, d.w * 1.1, { fill: '#e6f4ff', opacity: 0.26 });
  }
  // glass diagonal sheen
  s += path(`M ${wx + 20} ${wy + 200} L ${wx + 180} ${wy + 10} L ${wx + 250} ${wy + 10} L ${wx + 40} ${wy + 250} Z`, { fill: '#dfefff', opacity: 0.055 });
  s += path(`M ${wx + 260} ${wy + 340} L ${wx + 380} ${wy + 160} L ${wx + 392} ${wy + 190} L ${wx + 300} ${wy + 340} Z`, { fill: '#dfefff', opacity: 0.04 });
  return s;
}

function drawWindow(t, flash, W, H) {
  const { x: wx, y: wy, w: ww, h: wh } = WIN;
  let s = '';
  // frame shadow + outer frame
  s += rect(wx - 26, wy - 26, ww + 52, wh + 52, { rx: 16, fill: '#050b13', opacity: 0.75, filter: 'url(#sig-blur-soft)' });
  s += rect(wx - 17, wy - 17, ww + 34, wh + 34, { rx: 12, fill: 'url(#sig-metal-dark)', stroke: '#2a3d4e', 'stroke-width': 2 });
  s += rect(wx - 7, wy - 7, ww + 14, wh + 14, { rx: 6, fill: '#0a1522' });
  s += g('', windowView(t, flash), { 'clip-path': 'url(#sig-win-clip)' });
  // cool glass edge glow
  s += rect(wx, wy, ww, wh, { rx: 5, fill: 'none', stroke: '#8fc4ec', 'stroke-width': 1.5, opacity: f(0.16 + flash * 0.4, 3) });
  // mullions
  s += rect(wx + ww / 2 - 5, wy, 10, wh, { fill: '#142333' }) + rect(wx + ww / 2 - 5, wy, 2.5, wh, { fill: '#314b62', opacity: 0.55 });
  s += rect(wx, wy + 158, ww, 9, { fill: '#142333' }) + rect(wx, wy + 158, ww, 2.5, { fill: '#314b62', opacity: 0.5 });
  // sill
  s += rect(wx - 30, wy + wh + 15, ww + 60, 16, { rx: 4, fill: '#263847' });
  s += rect(wx - 30, wy + wh + 15, ww + 60, 4, { rx: 2, fill: '#5f7f96', opacity: 0.55 });
  s += rect(wx - 22, wy + wh + 31, ww + 44, 10, { fill: '#040910', opacity: 0.7 });
  return s;
}

function drawWall(t, flash) {
  const W = 1280, H = 720;
  let s = rect(-80, -80, W + 160, H + 160, { fill: 'url(#sig-wall)' });
  // wall panels + seams
  for (let x = 40; x < W; x += 176) s += line(x, -20, x, 500, { stroke: '#7ea3c4', 'stroke-width': 1.2, opacity: 0.05 });
  s += line(-20, 86, W + 20, 86, { stroke: '#000', 'stroke-width': 5, opacity: 0.28 }) + line(-20, 88, W + 20, 88, { stroke: '#7ea3c4', 'stroke-width': 1.2, opacity: 0.07 });
  // wainscot rail
  s += rect(-20, 440, W + 40, 66, { fill: '#081521', opacity: 0.72 });
  s += line(-20, 440, W + 20, 440, { stroke: '#3e5f7a', 'stroke-width': 2, opacity: 0.32 }) + line(-20, 506, W + 20, 506, { stroke: '#02060c', 'stroke-width': 4, opacity: 0.65 });
  // cool window spill on wall / warm lamp spill
  s += ellipse(250, 270, 380, 330, { fill: 'url(#sig-glow-cool)', opacity: f(0.3 + flash * 0.25, 3), style: 'mix-blend-mode:screen' });
  s += ellipse(1050, 370, 470, 340, { fill: 'url(#sig-glow-warm)', opacity: 0.38, style: 'mix-blend-mode:screen' });
  // band plan chart on the wall
  let chart = rect(498, 62, 194, 104, { rx: 3, fill: '#b8ad96', stroke: '#5f5a52', 'stroke-width': 1.5 });
  chart += rect(504, 68, 182, 92, { fill: 'none', stroke: '#6e675d', 'stroke-width': 1, opacity: 0.55 });
  chart += text(595, 84, 'BAND PLAN', { 'font-family': "'DejaVu Sans Mono', monospace", 'font-size': 10, 'font-weight': 700, 'letter-spacing': 1.6, 'text-anchor': 'middle', fill: '#2b3440' });
  chart += line(512, 90, 678, 90, { stroke: '#4a5158', 'stroke-width': 1, opacity: 0.6 });
  const bands = [[0, 46, '#3f6f7c'], [24, 62, '#7a5a3a'], [42, 56, '#3f6f7c'], [58, 34, '#7a5a3a'], [74, 50, '#3f6f7c']];
  bands.forEach(([y, w, c], i) => {
    chart += text(512, 103 + i * 12, `${i + 1}`, { 'font-family': "'DejaVu Sans Mono', monospace", 'font-size': 7.5, fill: '#3b404d' });
    chart += rect(522, 96 + i * 12, w, 5, { rx: 1, fill: c, opacity: 0.8 });
    chart += line(522, 103.5 + i * 12, 676, 103.5 + i * 12, { stroke: '#5d5e62', 'stroke-width': 0.6, opacity: 0.4 });
  });
  chart += circle(498, 62, 3, { fill: '#3d4852' }) + circle(692, 62, 3, { fill: '#3d4852' }) + circle(498, 166, 3, { fill: '#3d4852' }) + circle(692, 166, 3, { fill: '#3d4852' });
  s += g('rotate(-1.1 595 114)', chart) + rect(500, 178, 190, 7, { fill: '#02070d', opacity: 0.35 });
  return s;
}

function meterDial(cx, cy, r, needleAngle, color = '#ffc46b') {
  let s = circle(cx, cy, r, { fill: '#061016', stroke: '#2b4350', 'stroke-width': 1.5 });
  s += path(`M ${f(cx - r * 0.72)} ${f(cy + r * 0.2)} Q ${f(cx)} ${f(cy - r * 0.95)} ${f(cx + r * 0.72)} ${f(cy + r * 0.2)}`, { fill: 'none', stroke: '#4c8b8b', 'stroke-width': 1.4, opacity: 0.7 });
  for (let k = 0; k < 5; k++) {
    const a = (-155 + k * 32.5) * Math.PI / 180;
    s += line(cx + Math.cos(a) * r * 0.62, cy + r * 0.18 + Math.sin(a) * r * 0.62, cx + Math.cos(a) * r * 0.8, cy + r * 0.18 + Math.sin(a) * r * 0.8, { stroke: '#8fb0b8', 'stroke-width': 1, opacity: 0.6 });
  }
  const a = (needleAngle * Math.PI) / 180;
  s += line(cx, cy + r * 0.28, cx + Math.cos(a) * r * 0.82, cy + r * 0.28 + Math.sin(a) * r * 0.82, { stroke: color, 'stroke-width': 1.8, 'stroke-linecap': 'round' });
  s += circle(cx, cy + r * 0.28, 2.2, { fill: '#d7e5ea' });
  s += path(`M ${f(cx - r * 0.65)} ${f(cy - r * 0.25)} L ${f(cx + r * 0.15)} ${f(cy - r * 0.65)} L ${f(cx + r * 0.45)} ${f(cy - r * 0.4)} Z`, { fill: '#ffffff', opacity: 0.06 });
  return s;
}

function drawRack(t, level) {
  let s = '';
  s += rect(792, 64, 224, 294, { rx: 10, fill: 'url(#sig-rack)', stroke: '#294052', 'stroke-width': 2 });
  s += rect(800, 72, 208, 278, { rx: 6, fill: '#0b1722', stroke: '#1c3040', 'stroke-width': 1.4 });
  s += line(806, 72, 806, 350, { stroke: '#42627a', 'stroke-width': 1, opacity: 0.35 });
  s += text(902, 82, '', {});
  // unit rows
  const rows = [80, 140, 200, 262];
  rows.forEach((y, i) => {
    s += rect(812, y, 184, 52, { rx: 4, fill: '#122130', stroke: '#2a4256', 'stroke-width': 1.2 });
    s += line(816, y + 1, 992, y + 1, { stroke: '#5f8098', 'stroke-width': 1, opacity: 0.28 });
  });
  // row 1: mini scope + knobs
  s += rect(820, 86, 62, 38, { rx: 3, fill: '#041114', stroke: '#2c4d52' });
  let tr = '';
  for (let k = 0; k <= 20; k++) {
    const u = k / 20, xx = 824 + u * 54, yy = 105 + Math.sin(u * 16 + t * 3.6) * 7 * (0.5 + 0.5 * Math.sin(u * 3.1 + t * 1.2)) + Math.sin(u * 31 - t * 2) * 1.6;
    tr += `${k === 0 ? 'M' : 'L'} ${f(xx)} ${f(yy)} `;
  }
  s += path(tr, { fill: 'none', stroke: '#7df0dc', 'stroke-width': 1.6, opacity: 0.85 });
  [906, 926, 946].forEach((cx, k) => {
    s += circle(cx, 104, 8.5, { fill: '#0a151e', stroke: '#446173', 'stroke-width': 1.5 });
    const a = (-90 + k * 55 + 20 * Math.sin(t * 0.8 + k)) * Math.PI / 180;
    s += line(cx, 104, cx + Math.cos(a) * 6, 104 + Math.sin(a) * 6, { stroke: '#ffd07a', 'stroke-width': 1.6, 'stroke-linecap': 'round' });
  });
  s += circle(974, 102, 3, { fill: '#ffbc5c', opacity: 0.9 }) + circle(984, 102, 3, { fill: '#62e6cf', opacity: f(0.5 + 0.5 * level, 3) });
  s += text(838, 129, 'RX', { 'font-family': "'DejaVu Sans Mono', monospace", 'font-size': 6.5, 'text-anchor': 'middle', fill: '#7595a8', opacity: 0.8 });
  // row 2: two meters + LEDs
  s += meterDial(852, 178, 16, -20 + level * 70) + meterDial(894, 178, 16, -12 + level * 62 + Math.sin(t * 5.1) * 3, '#7df0dc');
  [928, 940, 952].forEach((cx, k) => {
    const on = k < Math.round(1 + level * 2);
    s += circle(cx, 166, 2.8, { fill: on ? '#ffc46b' : '#2c3b46', opacity: on ? 0.95 : 0.7 });
    s += rect(cx - 3.5, 174 + k * 6, 7, 3.5, { rx: 1, fill: k === 0 ? '#4b2f25' : '#1a2c3a', stroke: '#395366', 'stroke-width': 0.6 });
  });
  s += text(980, 166, 'SIG', { 'font-family': "'DejaVu Sans Mono', monospace", 'font-size': 6.5, 'text-anchor': 'middle', fill: '#7595a8', opacity: 0.8 });
  // row 3: toggle switches
  [828, 850, 872, 894, 916, 938, 960].forEach((x, k) => {
    s += rect(x - 8, 214, 16, 10, { rx: 3, fill: '#07111a', stroke: '#2b4355', 'stroke-width': 1 });
    s += circle(x + (k % 2 ? 3 : -3), 219, 3.2, { fill: k % 3 === 0 ? '#ffc46b' : '#7a94a3' });
    s += circle(x, 234, 2.4, { fill: k % 2 ? '#5fe6d0' : '#ff9f6b', opacity: 0.78 });
  });
  s += text(980, 238, 'MON', { 'font-family': "'DejaVu Sans Mono', monospace", 'font-size': 6.5, 'text-anchor': 'middle', fill: '#7595a8', opacity: 0.8 });
  // row 4: sliders / faders
  [832, 860, 888, 916, 944].forEach((x, k) => {
    s += line(x, 272, x, 306, { stroke: '#07111a', 'stroke-width': 3, 'stroke-linecap': 'round' });
    const pos = 0.34 + 0.3 * Math.sin(t * (0.6 + k * 0.21) + k * 1.7) * 0.5 + (k === 2 ? level * 0.22 : 0);
    const yy = 272 + clamp(pos, 0, 1) * 34;
    s += rect(x - 7, yy - 3, 14, 7, { rx: 2, fill: '#3f586a', stroke: '#86a3b5', 'stroke-width': 0.8 });
  });
  s += circle(980, 282, 5, { fill: '#132531', stroke: '#4c697c', 'stroke-width': 1.3 }) + line(980, 282, 983, 278, { stroke: '#ffd18c', 'stroke-width': 1.5 });
  s += circle(980, 300, 4, { fill: '#ffc46b', opacity: f(0.5 + 0.5 * Math.sin(t * 2.2), 3) });
  // top shadow + brand
  s += rect(792, 64, 224, 9, { rx: 4, fill: '#050b12', opacity: 0.5 });
  s += text(902, 352, 'RELAY STATION 9   ·   RX / TX', { 'font-family': "'DejaVu Sans Mono', monospace", 'font-size': 6.5, 'letter-spacing': 1.1, 'text-anchor': 'middle', fill: '#69869a', opacity: 0.75 });
  return s;
}

function drawShelf() {
  let s = '';
  s += rect(1064, 164, 182, 7, { rx: 2, fill: '#3c2a26' }) + rect(1064, 164, 182, 2, { fill: '#7a5944', opacity: 0.55 });
  s += rect(1064, 284, 182, 7, { rx: 2, fill: '#3c2a26' }) + rect(1064, 284, 182, 2, { fill: '#7a5944', opacity: 0.55 });
  s += rect(1086, 170, 10, 24, { fill: '#0b1621' }) + rect(1214, 170, 10, 24, { fill: '#0b1621' });
  // binders
  const books = [[1080, 18, 70, '#7b4839'], [1100, 16, 62, '#3d6b62'], [1118, 20, 74, '#a17d45'], [1140, 15, 64, '#43547c'], [1157, 19, 68, '#6a3f55'], [1178, 17, 58, '#2f5f6b']];
  books.forEach(([x, w, h, c], i) => {
    s += rect(x, 164 - h, w, h, { rx: 2, fill: c, stroke: '#0a1119', 'stroke-width': 1 });
    s += rect(x + 3, 164 - h + 10, w - 6, h * 0.42, { rx: 1, fill: '#d5c8a8', opacity: 0.5 });
    s += line(x + w / 2, 164 - h + 14, x + w / 2, 164 - h + 14 + h * 0.32, { stroke: '#3a322c', 'stroke-width': 1.2, opacity: 0.55 });
  });
  // lower shelf: radio parts, tins, small plant
  s += rect(1084, 250, 44, 34, { rx: 3, fill: '#1b3140', stroke: '#39566a', 'stroke-width': 1.2 }) + circle(1112, 264, 6, { fill: '#0a151e', stroke: '#7c9aad', 'stroke-width': 1.2 });
  s += rect(1142, 256, 32, 28, { rx: 3, fill: '#7a5a3a', opacity: 0.85 }) + rect(1146, 260, 24, 8, { rx: 1, fill: '#e0cfa8', opacity: 0.45 });
  // small potted plant
  s += path('M 1196,284 L 1192,258 L 1224,258 L 1220,284 Z', { fill: '#6e4a3d' });
  s += path('M 1208,258 C 1192,244 1184,226 1188,214 C 1200,224 1206,240 1208,258 Z', { fill: '#2f5e56' });
  s += path('M 1208,258 C 1210,238 1220,222 1234,214 C 1232,232 1222,248 1208,258 Z', { fill: '#3b7668' });
  s += path('M 1208,258 C 1204,240 1204,222 1210,206 C 1218,224 1216,242 1208,258 Z', { fill: '#4a8874' });
  return s;
}

function operatorHead(ctx, talk, t) {
  const bob = Math.sin(t * 1.35) * 1.7 + (talk.talking ? -talk.amp * 1.8 : 0);
  const tilt = Math.sin(t * 0.8 + 0.5) * 1.1 + (talk.talking ? Math.sin(t * 3.1) * 0.8 : 0);
  const blink = blinkAt(t, 4, 3.9);
  const lookX = 2.2 + Math.sin(t * 0.45) * 0.8;
  const smile = talk.talking ? 0.15 : 0.28;
  let h = '';
  // back hair
  h += path('M -58,-26 C -70,-86 -36,-118 2,-116 C 46,-114 74,-72 62,-12 C 66,26 58,62 40,76 L -40,76 C -58,60 -64,24 -58,-26 Z', { fill: '#201722' });
  // ears
  h += ellipse(-47, 8, 9, 12, { fill: '#c58e72' }) + ellipse(47, 8, 9, 12, { fill: '#d19a7a' });
  // face
  h += path('M -46,-18 C -46,-64 -24,-86 2,-86 C 28,-86 48,-62 46,-18 C 45,26 30,60 0,66 C -30,60 -45,26 -46,-18 Z', { fill: 'url(#sig-skin)' });
  // warm lamp rim + cool window rim + cheek warmth
  h += path('M 44,-26 C 47,8 38,42 20,60', { fill: 'none', stroke: '#ffcc86', 'stroke-width': 3.2, 'stroke-linecap': 'round', opacity: 0.55 });
  h += path('M -45,-24 C -47,6 -40,34 -26,52', { fill: 'none', stroke: '#9bdcff', 'stroke-width': 2.4, 'stroke-linecap': 'round', opacity: 0.32 });
  h += ellipse(27, 24, 13, 7, { fill: '#e9897a', opacity: 0.22 }) + ellipse(-27, 24, 12, 7, { fill: '#e9897a', opacity: 0.18 });
  // chin / under-nose shadow
  h += path('M -15,44 C -6,52 10,52 17,44 C 9,56 -8,56 -15,44 Z', { fill: '#a96e58', opacity: 0.32 });
  // eyes
  const eyeY = -17, lx = lookX;
  for (const sx of [-21, 21]) {
    if (blink < 0.2) {
      h += path(`M ${sx - 10},${eyeY + 2} Q ${sx},${eyeY + 6} ${sx + 10},${eyeY + 2}`, { fill: 'none', stroke: '#2b1c24', 'stroke-width': 2.8, 'stroke-linecap': 'round' });
    } else {
      h += ellipse(sx, eyeY, 9.5, 6.4 * blink, { fill: '#f8f0e6', stroke: '#3a2930', 'stroke-width': 1.4 });
      h += circle(sx + lx, eyeY - 0.2, 4.1, { fill: '#3d6a68' });
      h += circle(sx + lx, eyeY - 0.2, 2.2, { fill: '#141018' });
      h += circle(sx + lx - 1.6, eyeY - 2, 1.3, { fill: '#fff', opacity: 0.85 });
      h += path(`M ${sx - 11},${eyeY - 3} Q ${sx},${eyeY - 11} ${sx + 11},${eyeY - 3.5}`, { fill: 'none', stroke: '#2b1c24', 'stroke-width': 2.6, 'stroke-linecap': 'round' });
    }
  }
  // brows
  const browRaise = talk.talking ? 2.2 + talk.amp * 1.2 : 0;
  h += path(`M -34,${-36 - browRaise} Q -21,${-42 - browRaise} -8,${-36 - browRaise}`, { fill: 'none', stroke: '#2c1d25', 'stroke-width': 3, 'stroke-linecap': 'round' });
  h += path(`M 8,${-36 - browRaise} Q 21,${-42 - browRaise} 34,${-36 - browRaise}`, { fill: 'none', stroke: '#2c1d25', 'stroke-width': 3, 'stroke-linecap': 'round' });
  // nose
  h += path('M 2,-14 Q 7,-2 2,3 Q 0,5 -3,3', { fill: 'none', stroke: '#a96b55', 'stroke-width': 2.6, 'stroke-linecap': 'round' });
  // mouth: 0 = closed line, active = viseme-shaped open mouth
  const my = 28;
  if (talk.talking) {
    const a = clamp(talk.amp, 0.12, 1);
    const spec = { A: [14, 15], E: [16, 9.5], O: [9.5, 14], U: [8, 10.5], F: [13.5, 6.5], M: [11, 3.4] }[talk.shape] || [13.5, 11];
    const w = spec[0] * (0.72 + 0.34 * a);
    const hh = spec[1] * (0.5 + 0.62 * a);
    if (talk.shape === 'M' || hh < 4.6) {
      h += ellipse(0, my, w, Math.max(2, hh * 0.7), { fill: '#4a1c26' });
      h += path(`M ${-w},${my} Q 0,${my + 5} ${w},${my}`, { fill: 'none', stroke: '#7d3a40', 'stroke-width': 2.2, 'stroke-linecap': 'round' });
    } else {
      h += path(`M ${-w},${my - 1} Q 0,${my - 4.5} ${w},${my - 1} Q ${w * 0.86},${my + hh} 0,${my + hh + 2} Q ${-w * 0.86},${my + hh} ${-w},${my - 1} Z`, { fill: '#40151f', stroke: '#6d2d36', 'stroke-width': 1.8, 'stroke-linejoin': 'round' });
      if (hh > 8) {
        h += ellipse(0, my + hh * 0.72, w * 0.48, hh * 0.24, { fill: '#d96b70', opacity: 0.9 });
        h += path(`M ${-w * 0.74},${my - 0.8} Q 0,${my + 2.4} ${w * 0.74},${my - 0.8} L ${w * 0.62},${my + 2.8} Q 0,${my + 4.8} ${-w * 0.62},${my + 2.8} Z`, { fill: '#fff3e4', opacity: 0.92 });
      }
    }
  } else {
    const s = clamp(smile, -1, 1);
    h += path(`M -13,${my - 1} Q 0,${my + 5 + s * 4} 13,${my - 1}`, { fill: 'none', stroke: '#7d3a40', 'stroke-width': 3, 'stroke-linecap': 'round' });
    h += path(`M -7,${my + 5 + s * 3} Q 0,${my + 8 + s * 3} 7,${my + 5 + s * 3}`, { fill: 'none', stroke: '#b46a67', 'stroke-width': 1.4, 'stroke-linecap': 'round', opacity: 0.55 });
  }
  // front hair / swept fringe
  h += path('M -47,-28 C -45,-70 -22,-90 4,-88 C 32,-86 50,-62 48,-26 C 40,-46 26,-57 10,-63 C -8,-52 -30,-48 -47,-28 Z', { fill: '#241a24' });
  h += path('M -40,-45 C -34,-70 -15,-82 6,-83', { fill: 'none', stroke: '#5c3c47', 'stroke-width': 3.6, 'stroke-linecap': 'round', opacity: 0.55 });
  h += path('M 14,-84 C 30,-79 41,-68 45,-50', { fill: 'none', stroke: '#6b4650', 'stroke-width': 2.6, 'stroke-linecap': 'round', opacity: 0.45 });
  // headphones
  h += path('M -52,-22 C -48,-92 50,-92 54,-22', { fill: 'none', stroke: '#223445', 'stroke-width': 11, 'stroke-linecap': 'round' });
  h += path('M -52,-22 C -48,-92 50,-92 54,-22', { fill: 'none', stroke: '#5f8098', 'stroke-width': 2.4, 'stroke-linecap': 'round', opacity: 0.7 });
  for (const sx of [-54, 54]) {
    h += rect(sx - 12, -10, 24, 56, { rx: 11, fill: '#203243', stroke: '#476377', 'stroke-width': 1.8 });
    h += rect(sx - 6, 0, 12, 32, { rx: 5, fill: '#142330', stroke: '#2f485b', 'stroke-width': 1 });
    h += circle(sx, 16, 2.6, { fill: '#ffc46b', opacity: 0.85 });
  }
  return g(`translate(${f(HEAD_X)} ${f(HEAD_Y + bob)}) rotate(${f(tilt, 2)})`, h);
}

function drawOperatorBody(t) {
  const x = HEAD_X;
  let s = '';
  // neck
  s += rect(x - 16, 350, 32, 62, { fill: '#c0886c' });
  s += path(`M ${x - 16} 352 Q ${x} 386 ${x + 16} 352 L ${x + 16} 366 Q ${x} 396 ${x - 16} 366 Z`, { fill: '#9c6955', opacity: 0.55 });
  // jacket shoulders
  s += path(`M ${x - 158} 520 C ${x - 150} 454 ${x - 108} 420 ${x - 44} 402 L ${x - 28} 378 L ${x + 28} 378 L ${x + 44} 402 C ${x + 108} 420 ${x + 150} 454 ${x + 158} 520 Z`, { fill: 'url(#sig-jacket)' });
  // warm rim + cool rim on shoulders
  s += path(`M ${x + 44} 402 C ${x + 108} 420 ${x + 150} 454 ${x + 158} 520`, { fill: 'none', stroke: '#ffc27a', 'stroke-width': 4, 'stroke-linecap': 'round', opacity: 0.34 });
  s += path(`M ${x - 44} 402 C ${x - 108} 420 ${x - 150} 454 ${x - 158} 520`, { fill: 'none', stroke: '#8fd8ff', 'stroke-width': 3, 'stroke-linecap': 'round', opacity: 0.22 });
  // collar
  s += path(`M ${x - 34} 378 L ${x - 2} 396 L ${x - 24} 414 L ${x - 56} 388 Z`, { fill: '#1d4d58' });
  s += path(`M ${x + 34} 378 L ${x + 2} 396 L ${x + 24} 414 L ${x + 56} 388 Z`, { fill: '#15404b' });
  // zip + seams
  s += line(x + 1, 398, x - 1, 512, { stroke: '#0b252e', 'stroke-width': 3, opacity: 0.85 });
  s += path(`M ${x - 58} 424 C ${x - 66} 452 ${x - 72} 480 ${x - 76} 510`, { fill: 'none', stroke: '#0a2029', 'stroke-width': 2.4, opacity: 0.6 });
  s += path(`M ${x + 62} 428 C ${x + 74} 456 ${x + 82} 482 ${x + 86} 510`, { fill: 'none', stroke: '#0a2029', 'stroke-width': 2.4, opacity: 0.55 });
  // chest patch
  s += rect(x - 112, 448, 48, 28, { rx: 4, fill: '#0d2932', stroke: '#d6a35c', 'stroke-width': 1.4 });
  s += text(x - 88, 458, 'RS-9', { 'font-family': "'DejaVu Sans Mono', monospace", 'font-size': 10, 'font-weight': 700, 'text-anchor': 'middle', fill: '#ffd18c' });
  s += line(x - 104, 468, x - 72, 468, { stroke: '#d6a35c', 'stroke-width': 1.2, opacity: 0.65 });
  // microphone pin
  s += circle(x + 86, 462, 5, { fill: '#0d2932', stroke: '#7fe3d4', 'stroke-width': 1.2 }) + circle(x + 86, 462, 1.8, { fill: '#7fe3d4' });
  return s;
}

function drawDesk(t, level) {
  let s = '';
  // silhouette / shadow above desk
  s += rect(-20, 496, 1320, 30, { fill: '#02060c', opacity: 0.5, filter: 'url(#sig-blur-soft)' });
  // desktop surface
  s += path('M -30 498 C 200 490 1060 486 1310 492 L 1310 574 C 1000 582 300 584 -30 578 Z', { fill: 'url(#sig-desk)' });
  // surface sheen + wood grain hints
  s += path('M -20 500 C 300 494 980 491 1300 495', { fill: 'none', stroke: '#c08d66', 'stroke-width': 1.6, opacity: 0.35 });
  for (let i = 0; i < 5; i++) {
    const yy = 518 + i * 11;
    s += path(`M ${-10 + i * 90} ${yy} C 360 ${yy - 4} 760 ${yy + 3} ${1290 - i * 70} ${yy - 1}`, { fill: 'none', stroke: '#1a1114', 'stroke-width': 1.2, opacity: 0.22 });
  }
  // front face
  s += rect(-20, 572, 1320, 170, { fill: 'url(#sig-desk-front)' });
  s += line(-20, 573, 1300, 573, { stroke: '#c39066', 'stroke-width': 2, opacity: 0.32 });
  s += line(-20, 579, 1300, 579, { stroke: '#000', 'stroke-width': 5, opacity: 0.4 });
  // drawer seams + brass pulls
  s += line(940, 574, 936, 740, { stroke: '#000', 'stroke-width': 3, opacity: 0.45 }) + line(942, 574, 938, 740, { stroke: '#8f6a4a', 'stroke-width': 1, opacity: 0.2 });
  s += line(1100, 574, 1098, 740, { stroke: '#000', 'stroke-width': 3, opacity: 0.4 }) + line(1102, 574, 1100, 740, { stroke: '#8f6a4a', 'stroke-width': 1, opacity: 0.18 });
  for (const cx of [1020, 1186]) {
    s += rect(cx - 28, 610, 56, 8, { rx: 4, fill: 'url(#sig-brass)' }) + ellipse(cx, 622, 28, 5, { fill: '#000', opacity: 0.35 });
  }
  return s;
}

function drawRadio(t, level) {
  let s = '';
  s += ellipse(903, 512, 120, 9, { fill: '#020509', opacity: 0.6 });
  s += rect(794, 408, 218, 102, { rx: 9, fill: 'url(#sig-metal)', stroke: '#0b141c', 'stroke-width': 2.2 });
  s += rect(798, 411, 210, 4, { rx: 2, fill: '#a7c0d1', opacity: 0.25 });
  // speaker grille
  s += rect(802, 420, 50, 78, { rx: 4, fill: '#091218', stroke: '#31495b', 'stroke-width': 1 });
  for (let i = 0; i < 6; i++) for (let j = 0; j < 9; j++) s += circle(809 + i * 7.2, 428 + j * 7.4, 1.7, { fill: '#1b2c38', opacity: 0.95 });
  // VU meter
  s += rect(858, 420, 48, 42, { rx: 4, fill: '#061015', stroke: '#31495b', 'stroke-width': 1 });
  s += path('M 866 450 Q 882 424 898 450', { fill: 'none', stroke: '#5c9a94', 'stroke-width': 1.4, opacity: 0.75 });
  const va = (-132 + 68 * clamp(level, 0, 1.2)) * Math.PI / 180;
  s += line(882, 456, 882 + Math.cos(va) * 22, 456 + Math.sin(va) * 22, { stroke: '#ffce7e', 'stroke-width': 1.6, 'stroke-linecap': 'round' });
  s += circle(882, 456, 2, { fill: '#dbe8ec' });
  s += text(864, 430, 'VU', { 'font-family': "'DejaVu Sans Mono', monospace", 'font-size': 6.5, fill: '#8baab8', opacity: 0.85 });
  // frequency display
  s += rect(912, 420, 92, 42, { rx: 4, fill: '#031013', stroke: '#31495b', 'stroke-width': 1 });
  s += text(955, 445, '07.125', { 'font-family': "'DejaVu Sans Mono', monospace", 'font-size': 15, 'font-weight': 700, 'letter-spacing': 1.2, 'text-anchor': 'middle', fill: '#ffd27a', opacity: 0.95 });
  s += text(955, 456, 'MHz', { 'font-family': "'DejaVu Sans Mono', monospace", 'font-size': 6.5, 'text-anchor': 'middle', fill: '#b08b54', opacity: 0.8 });
  for (let k = 0; k < 4; k++) {
    const on = k < 1 + Math.round(clamp(level, 0, 1) * 3);
    s += rect(988, 449 - k * 4, 4, 3, { fill: on ? '#7df0dc' : '#1d3640', opacity: on ? 0.9 : 0.7 });
  }
  // knobs
  [868, 898, 928, 958].forEach((cx, k) => {
    s += circle(cx, 482, 11, { fill: '#10202c', stroke: '#456073', 'stroke-width': 1.5 });
    const a = (-120 + k * 38 + 24 * Math.sin(t * 0.7 + k * 1.3)) * Math.PI / 180;
    s += line(cx, 482, cx + Math.cos(a) * 8, 482 + Math.sin(a) * 8, { stroke: '#ffce7e', 'stroke-width': 1.6, 'stroke-linecap': 'round' });
  });
  s += circle(988, 478, 4.2, { fill: '#ffbc5c', opacity: f(0.6 + 0.4 * Math.sin(t * 3.2), 3) });
  s += line(992, 486, 996, 493, { stroke: '#7f9cae', 'stroke-width': 2, 'stroke-linecap': 'round' });
  // top glass reflection
  s += path('M 800 420 L 842 420 L 812 452 L 800 452 Z', { fill: '#ffffff', opacity: 0.035 });
  return s;
}

function drawLamp(t) {
  let s = '';
  // warm cone behind items (soft wash)
  s += path('M 1038 350 L 1164 356 L 1110 560 L 860 548 Z', { fill: 'url(#sig-lamp-cone)', style: 'mix-blend-mode:screen' });
  // base + arm
  s += ellipse(1130, 504, 48, 10, { fill: '#0a131b' }) + ellipse(1130, 500, 45, 8, { fill: '#1d2f3c', stroke: '#405a6d', 'stroke-width': 1.4 });
  s += path('M 1130 496 C 1144 428 1168 372 1128 326', { fill: 'none', stroke: 'url(#sig-brass)', 'stroke-width': 8, 'stroke-linecap': 'round' });
  s += circle(1128, 326, 8, { fill: '#b98643', stroke: '#4d3318', 'stroke-width': 1.5 });
  s += path('M 1138 446 L 1166 374', { fill: 'none', stroke: '#ffdf9f', 'stroke-width': 1.6, opacity: 0.4 });
  // shade
  s += path('M 1032 350 L 1070 292 L 1134 294 L 1168 356 Z', { fill: 'url(#sig-lamp-shade)', stroke: '#3d5862', 'stroke-width': 2, 'stroke-linejoin': 'round' });
  s += path('M 1070 292 L 1134 294', { fill: 'none', stroke: '#6d8c92', 'stroke-width': 1.5, opacity: 0.55 });
  s += ellipse(1098, 353, 66, 7, { fill: '#ffe2ad', opacity: 0.88, filter: 'url(#sig-blur-tiny)' });
  s += path('M 1036 350 L 1164 354', { fill: 'none', stroke: '#ffd48a', 'stroke-width': 3, opacity: 0.85 });
  // bulb glow
  s += ellipse(1056, 388, 300, 235, { fill: 'url(#sig-glow-warm)', opacity: 0.5, style: 'mix-blend-mode:screen' });
  return s;
}

function drawDeskProps(t, level) {
  let s = '';
  // steam from mug
  for (let k = 0; k < 2; k++) {
    const sx = 376 + k * 11;
    const d = `M ${sx} 456 C ${sx - 9} 440 ${sx + 9} 430 ${sx - 2} 412 C ${sx - 8} 402 ${sx + 4} 394 ${sx + 1} 384`;
    s += path(d, { fill: 'none', stroke: '#fff3e0', 'stroke-width': 2.4, 'stroke-linecap': 'round', opacity: f(0.1 + 0.05 * Math.sin(t * 1.3 + k), 3), filter: 'url(#sig-blur-tiny)' });
  }
  // mug shadow + body
  s += ellipse(382, 501, 26, 6, { fill: '#020509', opacity: 0.45 });
  s += path('M 401 472 C 417 470 419 494 397 494', { fill: 'none', stroke: '#cfc6b5', 'stroke-width': 5.5, 'stroke-linecap': 'round' });
  s += path('M 361 464 L 364 497 C 366 505 398 505 400 497 L 403 464 Z', { fill: '#d4cbbb', stroke: '#8f877a', 'stroke-width': 1.2 });
  s += ellipse(382, 464, 21, 5.4, { fill: '#20140f', stroke: '#e6ddcc', 'stroke-width': 1.6 });
  s += path('M 365 472 L 366 494', { fill: 'none', stroke: '#fff6e8', 'stroke-width': 2.4, opacity: 0.4 });
  // open logbook
  let book = '';
  book += path('M 132 506 L 234 502 L 240 544 L 138 548 Z', { fill: '#c6baa2', stroke: '#6e6558', 'stroke-width': 1.2 });
  book += path('M 234 502 L 336 508 L 330 548 L 240 544 Z', { fill: '#d3c8b1', stroke: '#6e6558', 'stroke-width': 1.2 });
  book += line(234, 502, 240, 544, { stroke: '#5c5348', 'stroke-width': 2, opacity: 0.7 });
  for (let k = 0; k < 6; k++) {
    book += line(146, 514 + k * 5.2, 224, 511 + k * 5.2, { stroke: '#6a6258', 'stroke-width': 0.8, opacity: 0.35 });
    book += line(250, 512 + k * 5.2, 320, 516 + k * 5.2, { stroke: '#6a6258', 'stroke-width': 0.8, opacity: 0.35 });
  }
  for (let k = 0; k < 7; k++) {
    const lx = 152 + k * 10, ly = 513 + k * 4.6; // rough handwritten scribbles
    book += path(`M ${lx} ${ly} q 3 -2.5 6 0 t 5 -1 t 4 1`, { fill: 'none', stroke: '#3d3c46', 'stroke-width': 1.4, 'stroke-linecap': 'round', opacity: 0.6 });
  }
  for (let k = 0; k < 4; k++) {
    const lx = 256 + k * 11, ly = 514 + k * 4.8;
    book += path(`M ${lx} ${ly} q 3 -2 6 0 t 5 -1`, { fill: 'none', stroke: '#3d3c46', 'stroke-width': 1.4, 'stroke-linecap': 'round', opacity: 0.55 });
  }
  book += line(292, 524, 346, 514, { stroke: '#c79952', 'stroke-width': 3.2, 'stroke-linecap': 'round' });
  book += line(346, 514, 351, 512.5, { stroke: '#1d1a1a', 'stroke-width': 2.2, 'stroke-linecap': 'round' });
  s += g('rotate(-1.2 240 524)', book);
  // desk microphone
  s += ellipse(474, 502, 24, 6, { fill: '#020509', opacity: 0.45 });
  s += ellipse(474, 498, 22, 5.5, { fill: '#13212d', stroke: '#3d586a', 'stroke-width': 1.2 });
  s += line(474, 496, 476, 438, { stroke: '#385368', 'stroke-width': 4, 'stroke-linecap': 'round' });
  s += g('rotate(-12 476 424)', rect(460, 402, 30, 48, { rx: 14, fill: 'url(#sig-metal)', stroke: '#5d7a8f', 'stroke-width': 1.5 }) +
    line(467, 410, 467, 442, { stroke: '#0d1720', 'stroke-width': 1.4, opacity: 0.7 }) + line(476, 408, 476, 444, { stroke: '#0d1720', 'stroke-width': 1.4, opacity: 0.7 }) + line(485, 410, 485, 442, { stroke: '#0d1720', 'stroke-width': 1.4, opacity: 0.7 }) +
    rect(465, 420, 20, 5, { rx: 2, fill: '#ffc46b', opacity: 0.8 }));
  // stray pencil + cable from radio
  s += path('M 1008 506 C 1064 520 1124 512 1188 540 C 1232 560 1262 580 1310 590', { fill: 'none', stroke: '#0b131a', 'stroke-width': 4, 'stroke-linecap': 'round' });
  s += path('M 1008 504 C 1064 518 1124 510 1188 538 C 1232 558 1262 578 1310 588', { fill: 'none', stroke: '#3d5668', 'stroke-width': 1.2, 'stroke-linecap': 'round', opacity: 0.55 });
  return s;
}

export function radioRoom(ctx) {
  const { t, dur, W, H } = ctx;
  const talk = speechAt(ctx, 'operator');
  const level = talk.talking ? clamp(0.25 + talk.amp * 0.95, 0, 1) : 0.2 + 0.07 * Math.sin(t * 1.2);
  const timerFlicker = 0.5 + 0.5 * Math.sin(t * 21) * Math.sin(t * 3.1);
  const flash = strikeCurve(t, [2.75, 6.7], 0.92);

  let w = '';
  w += drawWall(t, flash);
  w += drawWindow(t, flash, W, H);
  w += drawShelf();
  w += drawRack(t, level);

  // operator (behind desk)
  w += drawOperatorBody(t);
  w += operatorHead(ctx, talk, t);

  // desk and props
  w += drawDesk(t, level);
  w += drawRadio(t, level);
  w += drawLamp(t);
  w += drawDeskProps(t, level);

  // operator's right arm reaching to the transceiver top edge
  const handY = 441 + Math.sin(t * 1.9) * 1.4;
  w += path(`M 714 424 C 740 427 766 435 790 ${f(handY - 2)} L 786 ${f(handY + 20)} C 760 456 732 453 706 451 Z`, { fill: '#194752', stroke: '#0b252e', 'stroke-width': 1.4 });
  w += path(`M 756 432 C 770 437 780 442 788 ${f(handY - 1)}`, { fill: 'none', stroke: '#ffc27a', 'stroke-width': 2.2, opacity: 0.35 });
  w += ellipse(797, handY + 7, 16, 10.5, { fill: '#d9a07e', stroke: '#9c6955', 'stroke-width': 1.2 });
  for (let k = 0; k < 3; k++) w += path(`M ${f(796 + k * 5)} ${f(handY + 1)} q 3 4 5 7`, { fill: 'none', stroke: '#9c6955', 'stroke-width': 1.2, 'stroke-linecap': 'round', opacity: 0.7 });

  // minute amber dust in the lamp light
  for (let i = 0; i < 16; i++) {
    const px = 760 + ((hash(i * 3.1 + 1) * 380 + t * (4 + hash(i) * 6)) % 380);
    const py = 300 + ((hash(i * 7.7 + 2) * 220 + Math.sin(t * 0.4 + i) * 18 - t * 3) % 220 + 220) % 220;
    const tw = 0.4 + 0.6 * Math.sin(t * (0.6 + hash(i) * 0.7) + i * 2);
    w += circle(px, py, 1 + hash(i * 2.2) * 1.4, { fill: '#ffe0a8', opacity: f(clamp(0.25 * tw, 0, 1), 3) });
  }

  // storm flash washes the room cold, warm lamp stays on top
  if (flash > 0.02) w += rect(-80, -80, W + 160, H + 160, { fill: '#94b9ff', opacity: f(flash * 0.1, 3), style: 'mix-blend-mode:screen' });
  w += ellipse(1088, 372, 210, 150, { fill: 'url(#sig-glow-warm)', opacity: f(0.25 + 0.025 * Math.sin(t * 5.2) + 0.02 * timerFlicker, 3), style: 'mix-blend-mode:screen' });

  // slow handheld-style push-in
  const push = ease('inOutSine', clamp(t / dur));
  let out = camLocal(w, { W, H, cx: 638 + 12 * push, cy: 352 - 4 * push, zoom: 1.015 + 0.035 * push, t, seed: 2 });
  out += fadeOverlay(t, dur, 0.55, 0.4, W, H);
  return out;
}
