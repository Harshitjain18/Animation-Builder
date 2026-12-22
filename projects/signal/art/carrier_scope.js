// Shot 2 — "carrierScope": macro of the R-9 receiver as static resolves into a voice.
// CRT oscilloscope (noise → clean modulated carrier), scrambling frequency readout that
// locks at t=1.98s, S-meter, tuning/gain knobs and an amber-on-teal hardware palette.
import {
  TAU, clamp, lerp, smoothstep, window01, pulse, ease, f,
  circle, ellipse, rect, path, line, polygon, g, text, hash, noise1, seededArray, mix,
} from '../../../lumen/core/svg.js';
import { speechAt, fadeOverlay, camLocal, arcPath, softGlow } from './common.js';

const SX = 560, SY = 318, SR = 222;
const LOCK_T = 1.98;
const PX = 1040, PY = 362; // S-meter pivot

function scopeTicks() {
  let s = '';
  for (let k = 0; k < 36; k++) {
    const a = (k * 10 * Math.PI) / 180;
    const r0 = k % 3 === 0 ? 208 : 214;
    s += line(SX + Math.cos(a) * r0, SY + Math.sin(a) * r0, SX + Math.cos(a) * (SR - 3), SY + Math.sin(a) * (SR - 3), { stroke: '#7fd6ce', 'stroke-width': k % 3 === 0 ? 1.4 : 0.9, opacity: 0.22 });
  }
  return s;
}

function scopeGrid() {
  let s = '';
  for (let x = 338; x <= 784; x += 37) {
    const mid = Math.abs(x - SX) < 2;
    s += line(x, 92, x, 548, { stroke: '#6cc2ba', 'stroke-width': mid ? 1.4 : 1, opacity: mid ? 0.24 : 0.105 });
  }
  for (let y = 96; y <= 542; y += 37) {
    const mid = Math.abs(y - SY) < 2;
    s += line(334, y, 788, y, { stroke: '#6cc2ba', 'stroke-width': mid ? 1.4 : 1, opacity: mid ? 0.24 : 0.105 });
  }
  // fine sub-grid
  for (let x = 338 + 18.5; x < 784; x += 37) s += line(x, 96, x, 542, { stroke: '#5cb0a9', 'stroke-width': 0.8, opacity: 0.045 });
  for (let y = 96 + 18.5; y < 542; y += 37) s += line(338, y, 782, y, { stroke: '#5cb0a9', 'stroke-width': 0.8, opacity: 0.045 });
  return s + scopeTicks();
}

function scopeWaves(t, distantAmp, lock) {
  const N = 150;
  const frame = Math.floor(t * 24);
  let noiseD = '', cleanD = '', jitterD = '';
  for (let k = 0; k <= N; k++) {
    const u = k / N;
    const x = SX - 214 + u * 428;
    // static: smooth + white-ish jitter with spiky bursts
    const n1 = noise1(k * 0.31 + frame * 1.71 + 3.1) - 0.5;
    const n2 = hash(k * 1.31 + frame * 3.7 + 0.5) - 0.5;
    const spike = hash(k * 2.33 + frame * 7.13 + 4.7) > 0.93 ? (hash(k * 4.7 + frame * 2.1) - 0.5) * 150 : 0;
    const yN = (n1 * 150 + n2 * 110 + spike) * (0.55 + 0.45 * Math.sin(u * Math.PI));
    // clean carrier, amplitude-modulated by the distant voice envelope
    const amp = 27 + 56 * clamp(distantAmp * 1.35, 0, 1);
    const win = 0.52 + 0.48 * Math.pow(Math.sin(clamp(u, 0.0001, 0.9999) * Math.PI), 0.32);
    const ph = t * 8.6;
    const yC = (Math.sin(u * 31 + ph) * 0.58 + Math.sin(u * 64 - ph * 0.45 + 0.7) * 0.16 + Math.sin(u * 9.5 + t * 1.9) * 0.26) * amp * win;
    noiseD += `${k === 0 ? 'M' : 'L'} ${f(x)} ${f(SY + yN)} `;
    cleanD += `${k === 0 ? 'M' : 'L'} ${f(x)} ${f(SY + yC)} `;
    if (k > 0) {
      const jn = (hash(k * 5.3 + frame * 9.7) - 0.5) * 80 * Math.sin(u * Math.PI);
      jitterD += `${k === 1 ? 'M' : 'L'} ${f(x)} ${f(SY + jn)} `;
    }
  }
  const col = mix('#79ded6', '#ffd27a', lock);
  let s = '';
  // static layer (fades as the carrier locks)
  s += path(noiseD, { fill: 'none', stroke: '#8fe4dc', 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: f(0.72 * (1 - lock) + 0.06, 3) });
  s += path(jitterD, { fill: 'none', stroke: '#b4f0e8', 'stroke-width': 1.2, opacity: f(0.4 * (1 - lock), 3) });
  // clean carrier: soft halo + crisp trace
  s += path(cleanD, { fill: 'none', stroke: col, 'stroke-width': 11, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: f(0.18 + 0.16 * lock, 3), filter: 'url(#sig-blur-tiny)' });
  s += path(cleanD, { fill: 'none', stroke: col, 'stroke-width': 3.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: f(0.25 + 0.7 * lock, 3) });
  // faint echo trace while locked
  s += path(cleanD, { fill: 'none', stroke: '#fff1cf', 'stroke-width': 1.1, 'stroke-linecap': 'round', opacity: f(0.3 * lock, 3), transform: 'translate(0 1.6)' });
  return s;
}

function scopeContent(ctx, t) {
  const distant = speechAt(ctx, 'distant');
  const distantAmp = distant.talking ? clamp(distant.amp, 0, 1) : 0;
  const lock = smoothstep(LOCK_T - 0.22, LOCK_T + 0.28, t);
  const lockPulse = t >= LOCK_T ? Math.exp(-(t - LOCK_T) * 2.9) : 0;
  const ringU = t >= LOCK_T ? clamp((t - LOCK_T) / 0.95, 0, 1) : 0;
  const hudCol = mix('#8be6de', '#ffd27a', lock);

  let s = '';
  // raster glow + screen depth
  s += circle(SX, SY, SR, { fill: 'url(#sig-scope-bg)' });
  s += scopeGrid();
  // phosphor centre glow
  s += softGlow(SX, SY, 190, 150, 'url(#sig-glow-teal)', 0.2 + 0.12 * lock);
  s += scopeWaves(t, distantAmp, lock);

  // lock event: expanding ring + horizontal sweep flash
  if (t >= LOCK_T) {
    const rr = 34 + ringU * 250;
    s += circle(SX, SY, rr, { fill: 'none', stroke: '#ffe0a0', 'stroke-width': 3.2, opacity: f((1 - ringU) * (1 - ringU) * 0.75, 3) });
    s += circle(SX, SY, rr * 0.72, { fill: 'none', stroke: '#ffd27a', 'stroke-width': 1.4, opacity: f((1 - ringU) * (1 - ringU) * 0.4, 3) });
  }
  if (lockPulse > 0.01) {
    s += rect(SX - 230, SY - 1.4, 460, 2.8, { fill: '#ffe6b8', opacity: f(lockPulse * 0.75, 3) });
    s += rect(SX - 230, 88, 460, 460, { fill: '#ffe2b0', opacity: f(lockPulse * 0.07, 3) });
  }
  // scanline shimmer
  for (let i = 0; i < 7; i++) {
    const yy = SY - 180 + ((i * 61 + t * 26) % 360);
    s += rect(SX - 214, yy, 428, 1.2, { fill: '#c8fff4', opacity: 0.035 });
  }
  // HUD text
  const status = lock > 0.55 ? (distant.talking ? 'VOICE DETECTED' : 'CARRIER LOCKED') : 'SEARCHING';
  s += text(SX, 134, status, { 'font-family': "'DejaVu Sans Mono', monospace", 'font-size': 13.5, 'font-weight': 700, 'letter-spacing': 2.6, 'text-anchor': 'middle', fill: hudCol, opacity: 0.9 });
  s += text(SX, 149, 'RX-9  ·  7.125 MHz  ·  USB', { 'font-family': "'DejaVu Sans Mono', monospace", 'font-size': 8.5, 'letter-spacing': 1.5, 'text-anchor': 'middle', fill: '#9fd6d2', opacity: 0.58 });
  s += text(SX, 514, '2 ms / div', { 'font-family': "'DejaVu Sans Mono', monospace", 'font-size': 8.5, 'letter-spacing': 1.2, 'text-anchor': 'middle', fill: '#9fd6d2', opacity: 0.48 });
  // corner brackets etched on the CRT
  s += path(`M ${SX - 184} 176 L ${SX - 184} 156 L ${SX - 160} 156`, { fill: 'none', stroke: '#8fe4dc', 'stroke-width': 1.4, opacity: 0.28 });
  s += path(`M ${SX + 184} 176 L ${SX + 184} 156 L ${SX + 160} 156`, { fill: 'none', stroke: '#8fe4dc', 'stroke-width': 1.4, opacity: 0.28 });
  s += path(`M ${SX - 184} 460 L ${SX - 184} 480 L ${SX - 160} 480`, { fill: 'none', stroke: '#8fe4dc', 'stroke-width': 1.4, opacity: 0.28 });
  s += path(`M ${SX + 184} 460 L ${SX + 184} 480 L ${SX + 160} 480`, { fill: 'none', stroke: '#8fe4dc', 'stroke-width': 1.4, opacity: 0.28 });
  return { svg: s, lock, distantAmp, lockPulse };
}

function drawScope(ctx, t) {
  let s = '';
  // ambient bloom behind the instrument
  s += softGlow(SX, SY + 4, 400, 370, 'url(#sig-glow-teal)', 0.33 + 0.05 * Math.sin(t * 0.9));
  // stand / foot
  s += path('M 458 548 L 662 548 L 720 644 L 400 644 Z', { fill: 'url(#sig-metal-dark)', stroke: '#24394c', 'stroke-width': 2 });
  s += path('M 500 560 L 620 560', { fill: 'none', stroke: '#6a8a9f', 'stroke-width': 1.4, opacity: 0.25 });
  // outer housing ring
  s += circle(SX, SY, 272, { fill: '#071019', stroke: '#1c2d3d', 'stroke-width': 2.5 });
  s += circle(SX, SY, 257, { fill: 'url(#sig-bezel)', stroke: '#54748b', 'stroke-width': 2 });
  // bevel highlights
  s += path(arcPath(SX, SY, 255, 188, 310, 34), { fill: 'none', stroke: '#b3d0e2', 'stroke-width': 2.2, 'stroke-linecap': 'round', opacity: 0.35 });
  s += path(arcPath(SX, SY, 255, 20, 130, 24), { fill: 'none', stroke: '#02060b', 'stroke-width': 4, 'stroke-linecap': 'round', opacity: 0.5 });
  // mounting screws on the bezel
  for (let k = 0; k < 8; k++) {
    const a = ((22.5 + k * 45) * Math.PI) / 180;
    const x = SX + Math.cos(a) * 264, y = SY + Math.sin(a) * 264;
    s += circle(x, y, 5, { fill: '#1c2e3e', stroke: '#050b11', 'stroke-width': 1.2 });
    s += line(x - 2.6, y - 2.6, x + 2.6, y + 2.6, { stroke: '#7b98ac', 'stroke-width': 1.4, opacity: 0.5 });
  }
  // inner shadow well
  s += circle(SX, SY, 238, { fill: '#03080d', stroke: '#000', 'stroke-width': 3 });
  s += circle(SX, SY, 226, { fill: '#041012', stroke: '#35595c', 'stroke-width': 2 });
  // clipped CRT content
  const sc = scopeContent(ctx, t);
  s += `<g clip-path="url(#sig-scope-clip)">${sc.svg}</g>`;
  // glass edge darkening + reflections
  s += circle(SX, SY, SR, { fill: 'none', stroke: '#000', 'stroke-width': 7, opacity: 0.42 });
  s += path('M 382 202 C 420 146 486 112 560 110', { fill: 'none', stroke: '#e8fbff', 'stroke-width': 12, 'stroke-linecap': 'round', opacity: 0.065 });
  s += path('M 374 230 C 390 192 414 160 444 136', { fill: 'none', stroke: '#e8fbff', 'stroke-width': 4, 'stroke-linecap': 'round', opacity: 0.06 });
  s += ellipse(438, 180, 26, 8, { fill: '#ffffff', opacity: 0.055, transform: 'rotate(-40 438 180)' });
  // small label plate under the scope
  s += ellipse(560, 664, 260, 12, { fill: '#000', opacity: 0.5, filter: 'url(#sig-blur-tiny)' });
  s += rect(324, 614, 472, 48, { rx: 8, fill: 'url(#sig-metal-dark)', stroke: '#2b4356', 'stroke-width': 2 });
  s += rect(332, 620, 456, 3, { rx: 1.5, fill: '#9fbfd2', opacity: 0.24 });
  s += text(560, 643, 'CARRIER MONITOR   ·   MODEL R-9', { 'font-family': "'Lato', 'DejaVu Sans', sans-serif", 'font-size': 14, 'font-weight': 600, 'letter-spacing': 3.2, 'text-anchor': 'middle', fill: '#b9cad8' });
  for (const x of [342, 778]) {
    s += circle(x, 638, 4.2, { fill: '#1a2b3a', stroke: '#4a657a', 'stroke-width': 1 });
    s += line(x - 2, yslot(638), x + 2, yslot(638) + 1.5, { stroke: '#7f9cb0', 'stroke-width': 1.2, opacity: 0.6 });
  }
  return { svg: s, ...sc };
}

function yslot(v) { return v - 0.75; }

function drawFrequency(t, lock) {
  let freq;
  if (t >= LOCK_T + 0.06) freq = '07.125';
  else {
    const sweep = ease('inOutSine', clamp((t - 0.55) / 1.4));
    const base = 7.02 + 0.115 * sweep + (hash(Math.floor(t * 13) * 1.7 + 2.3) - 0.5) * 0.03 * (1 - sweep * 0.5);
    freq = base.toFixed(3).padStart(6, '0');
  }
  const locked = t >= LOCK_T + 0.06;
  const col = locked ? '#ffd27a' : '#ffb27a';
  let s = '';
  s += rect(886, 116, 308, 110, { rx: 9, fill: '#020c0e', stroke: '#2d484c', 'stroke-width': 1.8 });
  s += rect(890, 120, 300, 102, { rx: 6, fill: 'none', stroke: '#000', 'stroke-width': 2, opacity: 0.6 });
  // scanline glass sheen
  s += path('M 890 160 L 1060 120 L 1110 120 L 902 180 Z', { fill: '#bfe6e0', opacity: 0.045 });
  s += text(900, 136, 'FREQUENCY', { 'font-family': "'DejaVu Sans Mono', monospace", 'font-size': 8.5, 'letter-spacing': 1.6, fill: '#77a4ab', opacity: 0.75 });
  s += text(1178, 136, locked ? 'LOCKED' : 'SEARCH', { 'font-family': "'DejaVu Sans Mono', monospace", 'font-size': 8.5, 'letter-spacing': 1.6, 'text-anchor': 'end', fill: locked ? '#ffd27a' : '#ff9d7a', opacity: 0.88 });
  // blurred glow copy + crisp readout
  s += text(1036, 189, freq, { 'font-family': "'DejaVu Sans Mono', monospace", 'font-size': 56, 'font-weight': 700, 'letter-spacing': 2.4, 'text-anchor': 'middle', fill: col, opacity: f(0.55 + 0.1 * lock, 3), filter: 'url(#sig-blur-tiny)' });
  s += text(1036, 189, freq, { 'font-family': "'DejaVu Sans Mono', monospace", 'font-size': 56, 'font-weight': 700, 'letter-spacing': 2.4, 'text-anchor': 'middle', fill: col, opacity: 0.97 });
  s += text(1114, 211, 'MHz', { 'font-family': "'DejaVu Sans Mono', monospace", 'font-size': 11, 'letter-spacing': 1.2, fill: '#b0935f', opacity: 0.85 });
  s += text(900, 211, 'BAND 7  ·  USB', { 'font-family': "'DejaVu Sans Mono', monospace", 'font-size': 8.5, 'letter-spacing': 1.2, fill: '#77a4ab', opacity: 0.6 });
  return s;
}

function drawSMeter(t, lock, distantAmp) {
  const val = lerp(0.12 + 0.028 * Math.sin(t * 8.3), 0.43 + 0.34 * clamp(distantAmp * 1.25, 0, 1) + 0.035 * Math.sin(t * 2.2), lock);
  const a0 = 200, a1 = 340, span = a1 - a0;
  const ang = a0 + span * clamp(val, 0, 1);
  let s = '';
  s += rect(886, 238, 308, 146, { rx: 9, fill: '#07141c', stroke: '#253c4d', 'stroke-width': 1.8 });
  s += rect(890, 242, 300, 138, { rx: 6, fill: '#051017', stroke: '#122330', 'stroke-width': 1 });
  s += path('M 892 244 L 1080 244 L 960 282 L 892 282 Z', { fill: '#bfe6f0', opacity: 0.035 });
  s += text(902, 260, 'SIGNAL', { 'font-family': "'DejaVu Sans Mono', monospace", 'font-size': 8.5, 'letter-spacing': 1.8, fill: '#82a6b4', opacity: 0.8 });
  s += text(1178, 260, 'S-UNITS', { 'font-family': "'DejaVu Sans Mono', monospace", 'font-size': 8.5, 'letter-spacing': 1.8, 'text-anchor': 'end', fill: '#82a6b4', opacity: 0.65 });
  // gauge arc track + active arc
  s += path(arcPath(PX, PY, 94, a0, a1, 32), { fill: 'none', stroke: '#1d3a44', 'stroke-width': 6, 'stroke-linecap': 'round' });
  s += path(arcPath(PX, PY, 94, a0, ang, 28), { fill: 'none', stroke: '#ffc46b', 'stroke-width': 5, 'stroke-linecap': 'round' });
  s += path(arcPath(PX, PY, 94, a0, Math.min(ang, a0 + span * 0.78), 24), { fill: 'none', stroke: '#7fe3d4', 'stroke-width': 2, 'stroke-linecap': 'round', opacity: 0.6 });
  // ticks + labels
  for (let k = 0; k <= 10; k++) {
    const a = (a0 + (span * k) / 10) * Math.PI / 180;
    const major = k % 2 === 0;
    s += line(PX + Math.cos(a) * (major ? 83 : 87), PY + Math.sin(a) * (major ? 83 : 87), PX + Math.cos(a) * 101, PY + Math.sin(a) * 101, { stroke: major ? '#c6d4db' : '#66818f', 'stroke-width': major ? 1.8 : 1.2, opacity: 0.8 });
  }
  const labels = ['S1', 'S3', 'S5', 'S7', 'S9', '+20'];
  labels.forEach((lb, i) => {
    const a = (a0 + (span * i * 2) / 10) * Math.PI / 180;
    const x = PX + Math.cos(a) * 114, y = PY + Math.sin(a) * 114 + 3;
    s += text(x, y, lb, { 'font-family': "'DejaVu Sans Mono', monospace", 'font-size': 8.2, 'text-anchor': 'middle', fill: i >= 4 ? '#ffcd85' : '#92aab7', opacity: 0.82 });
  });
  // needle + hub
  const na = (ang * Math.PI) / 180;
  s += line(PX - Math.cos(na) * 12, PY - Math.sin(na) * 12, PX + Math.cos(na) * 83, PY + Math.sin(na) * 83, { stroke: '#ffd48a', 'stroke-width': 3, 'stroke-linecap': 'round' });
  s += line(PX - Math.cos(na) * 12, PY - Math.sin(na) * 12, PX - Math.cos(na) * 22, PY - Math.sin(na) * 22, { stroke: '#ffd48a', 'stroke-width': 3, 'stroke-linecap': 'round' });
  s += circle(PX, PY, 9, { fill: '#1a2d3b', stroke: '#5f7d90', 'stroke-width': 1.5 }) + circle(PX, PY, 3.4, { fill: '#ffd48a' });
  // glow at pivot
  s += softGlow(PX, PY - 24, 110, 40, 'url(#sig-glow-amber)', 0.14 + 0.15 * clamp(distantAmp, 0, 1));
  return s;
}

function drawKnob(cx, cy, R, angDeg, label, sub) {
  let s = '';
  // scale ticks around the upper arc
  for (let k = 0; k <= 10; k++) {
    const a = (-150 + k * 12) * Math.PI / 180;
    const major = k % 5 === 0;
    s += line(cx + Math.cos(a) * (R + 8), cy + Math.sin(a) * (R + 8), cx + Math.cos(a) * (R + (major ? 17 : 13)), cy + Math.sin(a) * (R + (major ? 17 : 13)), { stroke: major ? '#9cb6c7' : '#536f83', 'stroke-width': major ? 2 : 1.2, opacity: 0.75 });
  }
  s += circle(cx, cy + 2, R + 5, { fill: '#02070c', opacity: 0.55 });
  s += circle(cx, cy, R, { fill: 'url(#sig-knob)', stroke: '#4e6a7e', 'stroke-width': 2 });
  // knurled rim
  for (let k = 0; k < 24; k++) {
    const a = (k * 15 * Math.PI) / 180;
    s += line(cx + Math.cos(a) * (R - 6), cy + Math.sin(a) * (R - 6), cx + Math.cos(a) * (R - 1.6), cy + Math.sin(a) * (R - 1.6), { stroke: '#6f8ea3', 'stroke-width': 1.3, opacity: 0.32 });
  }
  s += circle(cx, cy, R * 0.68, { fill: '#132331', stroke: '#2f485b', 'stroke-width': 1.6 });
  s += circle(cx - R * 0.2, cy - R * 0.25, R * 0.28, { fill: '#7b9cb4', opacity: 0.1 });
  // pointer
  const a = (angDeg * Math.PI) / 180;
  s += line(cx + Math.cos(a) * R * 0.24, cy + Math.sin(a) * R * 0.24, cx + Math.cos(a) * (R - 4), cy + Math.sin(a) * (R - 4), { stroke: '#ffd28a', 'stroke-width': 3.4, 'stroke-linecap': 'round' });
  s += circle(cx, cy, 3, { fill: '#ffd28a' });
  s += text(cx, cy + R + 25, label, { 'font-family': "'DejaVu Sans Mono', monospace", 'font-size': 10.5, 'letter-spacing': 2.2, 'text-anchor': 'middle', fill: '#a9c0cf' });
  if (sub) s += text(cx, cy + R + 37, sub, { 'font-family': "'DejaVu Sans Mono', monospace", 'font-size': 7.5, 'letter-spacing': 1.1, 'text-anchor': 'middle', fill: '#638095', opacity: 0.8 });
  return s;
}

function drawPanel(ctx, t, lock, distantAmp) {
  let s = '';
  s += ellipse(1040, 640, 230, 22, { fill: '#000', opacity: 0.55, filter: 'url(#sig-blur-soft)' });
  s += rect(852, 62, 376, 562, { rx: 16, fill: 'url(#sig-metal)', stroke: '#2c4255', 'stroke-width': 2.5 });
  s += rect(866, 76, 348, 534, { rx: 9, fill: '#0a1723', stroke: '#1b3041', 'stroke-width': 1.5 });
  s += path('M 868 78 L 1212 78 L 1212 82 L 868 82 Z', { fill: '#a9c8dc', opacity: 0.18 });
  // header
  s += text(886, 103, 'RECEIVER  /  R-9', { 'font-family': "'DejaVu Sans Mono', monospace", 'font-size': 12, 'font-weight': 700, 'letter-spacing': 2.4, fill: '#9bb4c5' });
  const ledCol = lock > 0.5 ? '#ffc46b' : '#ff6a5c';
  s += circle(1176, 99, 6, { fill: ledCol, opacity: 0.95 });
  s += circle(1176, 99, 15, { fill: ledCol, opacity: 0.24, filter: 'url(#sig-blur-tiny)' });
  s += text(1162, 102, lock > 0.5 ? 'LOCK' : 'SCAN', { 'font-family': "'DejaVu Sans Mono', monospace", 'font-size': 8.5, 'letter-spacing': 1.4, 'text-anchor': 'end', fill: ledCol, opacity: 0.9 });
  s += drawFrequency(t, lock);
  s += drawSMeter(t, lock, distantAmp);

  // tuning + gain knobs
  const sweep = smoothstep(0.55, 1.96, t);
  const tuneAng = lerp(-132, 30, ease('inOutCubic', sweep)) + (1 - lock) * Math.sin(t * 4.4) * 2.5;
  const gainAng = -58 + 32 * lock + 16 * clamp(distantAmp, 0, 1) + 2 * Math.sin(t * 0.8);
  s += drawKnob(946, 468, 40, tuneAng, 'TUNE', 'MHz');
  s += drawKnob(1104, 468, 40, gainAng, 'GAIN', 'RF');

  // central LED ladder
  for (let k = 0; k < 5; k++) {
    const lvl = lock * (0.38 + 0.5 * clamp(distantAmp, 0, 1));
    const on = (4 - k) / 4 <= lvl;
    const col = k < 2 ? '#7fe3d4' : k < 4 ? '#ffc46b' : '#ff8d6b';
    s += rect(1014, 432 + k * 11, 22, 6, { rx: 3, fill: '#081119', stroke: '#263c4e', 'stroke-width': 1 });
    s += rect(1016, 434 + k * 11, 18 * (on ? 1 : 0.12), 2, { rx: 1, fill: col, opacity: on ? 0.95 : 0.25 });
  }
  s += text(1025, 506, 'SIG', { 'font-family': "'DejaVu Sans Mono', monospace", 'font-size': 7.5, 'letter-spacing': 1.4, 'text-anchor': 'middle', fill: '#638095', opacity: 0.8 });

  // bottom strip
  s += line(886, 552, 1194, 552, { stroke: '#263e50', 'stroke-width': 1.4 });
  s += line(886, 553.5, 1194, 553.5, { stroke: '#000', 'stroke-width': 1, opacity: 0.5 });
  s += text(1040, 577, 'RELAY STATION 9  ·  RX MONITOR', { 'font-family': "'DejaVu Sans Mono', monospace", 'font-size': 9.5, 'letter-spacing': 2.1, 'text-anchor': 'middle', fill: '#7f99ad', opacity: 0.9 });
  for (const [x, c] of [[896, '#7fe3d4'], [1184, '#ffc46b']]) {
    s += circle(x, 576, 3.8, { fill: c, opacity: 0.85 });
    s += circle(x, 576, 9, { fill: c, opacity: 0.16, filter: 'url(#sig-blur-tiny)' });
  }
  // corner screws
  for (const [x, y] of [[878, 88], [1202, 88], [878, 598], [1202, 598]]) {
    s += circle(x, y, 4.2, { fill: '#1a2c3a', stroke: '#4a6578', 'stroke-width': 1 });
    s += line(x - 2, y - 1.5, x + 2, y + 1.5, { stroke: '#7f9cb0', 'stroke-width': 1.1, opacity: 0.55 });
  }
  return s;
}

export function carrierScope(ctx) {
  const { t, dur, W, H } = ctx;
  let w = '';
  // desk/background
  w += rect(-100, -100, W + 200, H + 200, { fill: 'url(#sig-desk-bg)' });
  // out-of-focus workshop behind
  w += ellipse(128, 596, 190, 110, { fill: 'url(#sig-glow-warm)', opacity: 0.22 });
  w += ellipse(1196, 660, 170, 100, { fill: 'url(#sig-glow-cool)', opacity: 0.18 });
  w += ellipse(86, 150, 120, 80, { fill: 'url(#sig-glow-red)', opacity: 0.14 });
  // hinted metal boxes / bokeh lights in the dark
  w += g('', rect(18, 560, 170, 150, { rx: 14, fill: '#081420', stroke: '#1c3142', 'stroke-width': 2 }) + circle(58, 604, 5, { fill: '#ffbd65', opacity: 0.6 }) + circle(78, 604, 5, { fill: '#58d9c8', opacity: 0.5 }) + rect(42, 630, 96, 32, { rx: 4, fill: '#041016', stroke: '#223b4c', 'stroke-width': 2 }), { filter: 'url(#sig-blur-soft)', opacity: 0.8 });
  w += ellipse(1150, 128, 160, 90, { fill: '#0e2233', opacity: 0.5, filter: 'url(#sig-blur-soft)' });
  // diagonal desktop light shaft
  w += path('M 0 548 L 1280 398 L 1280 470 L 0 632 Z', { fill: '#5e88a8', opacity: 0.045 });
  // desk front lip at the bottom
  w += path('M -60 664 C 280 642 900 636 1340 650 L 1340 800 L -60 800 Z', { fill: '#03080e', opacity: 0.86 });
  w += path('M -60 664 C 280 642 900 636 1340 650', { fill: 'none', stroke: '#43677f', 'stroke-width': 2, opacity: 0.32 });

  // main hardware
  const sc = drawScope(ctx, t);
  w += sc.svg;
  w += drawPanel(ctx, t, sc.lock, sc.distantAmp);
  // cable looping off the scope foot
  w += path('M 678 626 C 760 650 800 676 880 664', { fill: 'none', stroke: '#070f16', 'stroke-width': 9, 'stroke-linecap': 'round' });
  w += path('M 678 624 C 760 648 800 674 880 662', { fill: 'none', stroke: '#345268', 'stroke-width': 1.6, 'stroke-linecap': 'round', opacity: 0.5 });

  // floating dust in the glow
  for (let i = 0; i < 18; i++) {
    const px = 190 + ((hash(i * 3.9 + 1.2) * 900 + t * (3 + hash(i) * 6)) % 900);
    const py = 70 + ((hash(i * 7.3 + 2.1) * 560 + Math.sin(t * 0.35 + i * 1.7) * 16 - t * 2.5) % 560 + 560) % 560;
    const tw = 0.35 + 0.65 * Math.sin(t * (0.5 + hash(i * 2.1) * 0.8) + i * 2.4) ** 2;
    w += circle(px, py, 0.9 + hash(i * 2.6) * 1.5, { fill: '#d6f4f0', opacity: f(0.18 * tw, 3) });
  }

  const push = ease('inOutSine', clamp(t / dur));
  let out = camLocal(w, { W, H, cx: 636 + 10 * push, cy: 356 - 4 * push, zoom: 1.02 + 0.04 * push, t, seed: 5 });
  out += fadeOverlay(t, dur, 0.36, 0.36, W, H);
  return out;
}
