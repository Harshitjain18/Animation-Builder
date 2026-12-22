// Procedural anime backdrops: sky, weather, rooftop, hill, room, street, abstract.
// Pure functions in design coordinates (1280x720 basis, drawn with generous bleed so
// cover-scaling/camera rotation never exposes edges). Deterministic: no clock/random.
import {
  TAU, clamp, lerp, mix, shade, f, path, ellipse, circle, rect, line, polygon, g,
  hash, noise1, seededArray, smoothstep,
} from '../../core/svg.js';
import { getPalette } from './palette.js';

const full = { x: -420, y: -420, w: 2120, h: 1560 };
const fullRect = (fill, extra = {}) => rect(full.x, full.y, full.w, full.h, { fill, ...extra });

// Stormy/rainy/snowy sky veil shared by exterior backdrops.
function weatherVeil(weather, p) {
  if (weather === 'storm') return fullRect(p.cloudShade, { opacity: 0.42 });
  if (weather === 'rain') return fullRect(p.cloudShade, { opacity: 0.28 });
  if (weather === 'snow') return fullRect(p.cloudShade, { opacity: 0.16 });
  return '';
}

// ---------------------------------------------------------------- shared sky pieces
function starField(t, p) {
  if (p.star <= 0.02) return '';
  const n = Math.round(88 * p.star);
  let s = '';
  for (let i = 0; i < n; i++) {
    const x = -200 + hash(i * 7.13 + 11) * 1680;
    const y = -200 + hash(i * 3.71 + 23) * 640;
    const r = 0.9 + hash(i * 5.17 + 2) * 1.9;
    const tw = 0.55 + 0.45 * Math.sin(t * (0.8 + hash(i) * 2.2) + i * 1.9);
    s += circle(x, y, r, { fill: i % 9 === 0 ? p.rim : '#ffffff', opacity: f(clamp((0.3 + 0.7 * tw) * p.star, 0, 1), 2) });
  }
  return s;
}

function sunMoon(t, p, time, x, y) {
  if (time === 'night') {
    let s = ellipse(x, y, 250, 250, { fill: `url(#an-sunglow-${time})`, opacity: 0.75 });
    s += circle(x, y, 50, { fill: p.sun });
    s += circle(x - 16, y - 10, 10, { fill: p.cloudShade, opacity: 0.3 });
    s += circle(x + 14, y + 16, 14, { fill: p.cloudShade, opacity: 0.24 });
    s += circle(x + 6, y - 22, 6, { fill: p.cloudShade, opacity: 0.22 });
    return s;
  }
  const day = time === 'day';
  const r = day ? 38 : 52;
  let s = ellipse(x, y, day ? 250 : 320, day ? 250 : 320, { fill: `url(#an-sunglow-${time})`, opacity: day ? 0.5 : 0.92 });
  s += circle(x, y, r, { fill: p.sun, opacity: 0.96 });
  s += circle(x, y, r + 18, { fill: p.sun, opacity: 0.16 });
  if (day) s += circle(x, y, r + 46, { fill: p.sun, opacity: 0.1 });
  return s;
}

function cloudShape(c, p, time, sway) {
  const { x, y, w, h } = c;
  let s = ellipse(x, y + h * 0.24, w * 0.56, h * 0.32, { fill: p.cloudShade, opacity: 0.5 });
  s += ellipse(x - w * 0.26 + sway, y, w * 0.3, h * 0.5, { fill: p.cloud });
  s += ellipse(x + sway * 0.6, y - h * 0.22, w * 0.34, h * 0.62, { fill: p.cloud });
  s += ellipse(x + w * 0.28 + sway, y, w * 0.3, h * 0.48, { fill: p.cloud });
  s += ellipse(x + w * 0.05, y + h * 0.1, w * 0.5, h * 0.34, { fill: p.cloud });
  if (time === 'dawn' || time === 'dusk') {
    s += ellipse(x, y + h * 0.3, w * 0.48, h * 0.14, { fill: p.horizon, opacity: 0.42 });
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

function birds(t, p, y = 250, n = 4) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const bx = ((((t * (14 + i * 3) + i * 310 + 120) % 1700) + 1700) % 1700) - 180;
    const by = y - i * 17 + Math.sin(t * 0.9 + i * 1.3) * 8;
    const flap = 8 + Math.sin(t * 5.2 + i * 1.7) * 5;
    s += path(`M ${f(bx - 16)} ${f(by)} Q ${f(bx - 6)} ${f(by - flap)} ${f(bx)} ${f(by)} Q ${f(bx + 6)} ${f(by - flap)} ${f(bx + 16)} ${f(by)}`, { fill: 'none', stroke: p.ink, 'stroke-width': 2.4, opacity: 0.5, 'stroke-linecap': 'round' });
  }
  return s;
}

function sky(t, p, time, sunX, sunY) {
  let s = fullRect(`url(#an-sky-${time})`);
  s += starField(t, p);
  s += sunMoon(t, p, time, sunX, sunY);
  s += clouds(t, p, time, 0);
  s += sunRays(t, p, time, sunX, sunY);
  s += clouds(t, p, time, 1);
  if (time !== 'night') s += birds(t, p, 210);
  return s;
}

// ---------------------------------------------------------------- skylines (rooftop / street)
function skyline(t, p, time, baseY) {
  let s = '';
  const far = seededArray(9101, 20, (r, i) => ({ x: -260 + i * 88 + r() * 24, w: 58 + r() * 48, h: 54 + r() * 118 }));
  const near = seededArray(9202, 14, (r, i) => ({ x: -240 + i * 122 + r() * 34, w: 82 + r() * 60, h: 70 + r() * 150 }));
  for (const b of far) s += rect(b.x, baseY - b.h, b.w, b.h + 140, { fill: p.far, opacity: 0.74 });
  for (let i = 0; i < near.length; i++) {
    const b = near[i];
    const top = baseY - b.h;
    s += rect(b.x, top, b.w, b.h + 140, { fill: p.mid, opacity: 0.95 });
    s += rect(b.x, top, b.w, 5, { fill: p.rim, opacity: 0.14 });
    if (time !== 'day') {
      for (let c = 0; c < 2; c++) {
        for (let r = 0; r < 4; r++) {
          const lit = hash(i * 13.7 + c * 5.1 + r * 3.3) > 0.42;
          if (!lit) continue;
          const flick = 0.55 + 0.4 * Math.sin(t * (0.5 + hash(i + r) * 1.1) + i + r * 2.1);
          s += rect(b.x + 14 + c * (b.w * 0.42), top + 16 + r * ((b.h - 22) / 4), b.w * 0.18, 9, { fill: p.window, opacity: f(clamp(flick, 0.3, 0.95), 2) });
        }
      }
    }
  }
  return s;
}

function waterTank(p, x, baseY, time) {
  let s = '';
  const rail = p.rail;
  for (const lx of [x + 34, x + 138]) s += rect(lx, baseY - 66, 12, 110, { fill: rail });
  s += line(x + 40, baseY - 6, x + 144, baseY - 62, { stroke: rail, 'stroke-width': 7 }) + line(x + 144, baseY - 6, x + 40, baseY - 62, { stroke: rail, 'stroke-width': 7 });
  s += rect(x, baseY - 200, 184, 140, { rx: 20, fill: p.near });
  s += path(`M ${x + 6} ${baseY - 196} L ${x + 92} ${baseY - 240} L ${x + 178} ${baseY - 196} Z`, { fill: p.mid });
  s += rect(x + 8, baseY - 190, 168, 8, { fill: p.rim, opacity: 0.2 });
  s += rect(x + 20, baseY - 130, 144, 4, { fill: rail, opacity: 0.6 }) + rect(x + 20, baseY - 86, 144, 4, { fill: rail, opacity: 0.6 });
  if (time === 'night') s += rect(x + 58, baseY - 178, 20, 10, { fill: p.window, opacity: 0.5 });
  return s;
}

function antenna(t, p, x, baseY, topY) {
  let s = line(x, baseY, x, topY, { stroke: p.rail, 'stroke-width': 8 });
  const len = baseY - topY;
  for (let i = 0; i < 4; i++) {
    const y = topY + 30 + i * (len * 0.16);
    const w = lerp(26, 62, i / 3);
    s += line(x - w, y, x + w, y, { stroke: p.rail, 'stroke-width': 6 });
    s += line(x - w, y, x, y - 20, { stroke: p.rail, 'stroke-width': 3.5 }) + line(x + w, y, x, y - 20, { stroke: p.rail, 'stroke-width': 3.5 });
  }
  const blink = 0.5 + 0.5 * Math.sin(t * 2.6);
  s += circle(x, topY, 18, { fill: p.sunGlow, opacity: f(0.25 + 0.3 * blink, 2) });
  s += circle(x, topY, 6, { fill: '#ff6e5e', opacity: f(0.65 + 0.35 * blink, 2) });
  return s;
}

// ---------------------------------------------------------------- rooftop
function rooftop(t, p, time, weather) {
  const hz = 430;
  let s = sky(t, p, time, 880, time === 'day' ? 130 : 368);
  s += weatherVeil(weather, p);
  s += skyline(t, p, time, 540);
  s += ellipse(880, hz, 640, 160, { fill: `url(#an-sunglow-${time})`, opacity: 0.48 });
  s += rect(-420, 558, 2120, 900, { fill: `url(#an-ground-${time})` });
  s += rect(-420, 554, 2120, 10, { fill: p.rail, opacity: 0.85 });
  for (let i = -6; i <= 6; i++) s += line(640 + i * 44, 564, 640 + i * 200, 1100, { stroke: p.rail, 'stroke-width': 2.5, opacity: 0.22 });
  for (const yy of [650, 768, 900]) s += line(-420, yy, 1700, yy, { stroke: p.rail, 'stroke-width': 2.5, opacity: 0.16 });

  // roof structures behind the railing
  s += waterTank(p, 1040, 552, time);
  s += antenna(t, p, 168, 552, 122);

  // railing: posts, rails, vertical bars
  const railTop = 412, railBot = 556, x0 = -260, x1 = 1540;
  let bars = '';
  for (let x = x0 + 18; x < x1; x += 34) bars += rect(x, railTop + 8, 5, railBot - railTop - 8, { fill: p.rail, opacity: 0.82 });
  s += bars;
  for (let x = x0; x <= x1; x += 176) {
    s += rect(x - 7, railTop - 6, 16, railBot - railTop + 12, { fill: p.rail });
    s += rect(x - 7, railTop - 6, 4, railBot - railTop + 12, { fill: p.rim, opacity: 0.18 });
  }
  s += rect(x0, railTop, x1 - x0, 13, { rx: 5, fill: p.rail }) + rect(x0, railTop, x1 - x0, 4, { rx: 2, fill: p.rim, opacity: 0.28 });
  s += rect(x0, 472, x1 - x0, 8, { rx: 3, fill: p.rail });
  s += rect(x0, railBot - 5, x1 - x0, 9, { fill: p.rail });

  // warm/cool roof glow + wet sheen when raining
  if (time !== 'day') s += ellipse(640, 668, 720, 90, { fill: `url(#an-windowglow-${time})`, opacity: 0.16 });
  if (weather === 'rain' || weather === 'storm') {
    s += rect(-420, 556, 2120, 900, { fill: '#9fc4ef', opacity: 0.05 });
    for (let i = 0; i < 7; i++) {
      const px = 120 + hash(i * 9.3 + 4) * 1040;
      const py = 640 + hash(i * 5.7 + 1) * 240;
      s += ellipse(px, py, 60 + hash(i) * 80, 9 + hash(i + 3) * 7, { fill: p.cloud, opacity: 0.12 });
      s += ellipse(px, py, 40 + hash(i) * 50, 5, { fill: 'none', stroke: p.rim, 'stroke-width': 2, opacity: 0.16 });
    }
  }
  return s;
}

// ---------------------------------------------------------------- hill
function tree(p, t, x, baseY, seed = 1) {
  let s = '';
  const sway = Math.sin(t * 0.9 + seed) * 1.2;
  let trunk = path(`M ${x - 20} ${baseY} C ${x - 14} ${baseY - 70} ${x - 22} ${baseY - 130} ${x - 8} ${baseY - 196} L ${x + 14} ${baseY - 196} C ${x + 22} ${baseY - 120} ${x + 18} ${baseY - 60} ${x + 26} ${baseY} Z`, { fill: mix(p.ink, p.foliage, 0.35) });
  trunk += path(`M ${x - 4} ${baseY - 140} C ${x + 28} ${baseY - 176} ${x + 58} ${baseY - 188} ${x + 80} ${baseY - 206}`, { fill: 'none', stroke: mix(p.ink, p.foliage, 0.35), 'stroke-width': 12, 'stroke-linecap': 'round' });
  trunk += path(`M ${x - 6} ${baseY - 168} C ${x - 40} ${baseY - 196} ${x - 62} ${baseY - 220} ${x - 78} ${baseY - 242}`, { fill: 'none', stroke: mix(p.ink, p.foliage, 0.35), 'stroke-width': 9, 'stroke-linecap': 'round' });
  s += trunk;
  const blobs = [
    [-74, -250, 62, 50], [-18, -292, 76, 58], [42, -280, 74, 56], [86, -242, 58, 46],
    [-40, -226, 68, 46], [16, -238, 72, 48], [0, -332, 54, 40], [-92, -210, 46, 36], [96, -208, 44, 34],
  ];
  let crown = '';
  for (const [bx, by, rx, ry] of blobs) crown += ellipse(bx, by, rx, ry, { fill: p.foliage });
  crown += ellipse(-18, -312, 46, 30, { fill: shade(p.foliage, 0.16), opacity: 0.75 });
  crown += ellipse(52, -300, 40, 26, { fill: shade(p.foliage, 0.12), opacity: 0.6 });
  crown += ellipse(8, -210, 72, 30, { fill: shade(p.foliage, -0.28), opacity: 0.7 });
  s += `<g transform="rotate(${f(sway, 2)} ${x} ${baseY - 190})">${crown}</g>`;
  return s;
}

function hill(t, p, time, weather, opt = {}) {
  let s = sky(t, p, time, 870, time === 'day' ? 140 : 356);
  s += weatherVeil(weather, p);
  s += path('M -420 462 C 40 424 220 404 460 448 C 590 472 700 470 820 438 C 980 398 1140 412 1700 460 L 1700 1200 L -420 1200 Z', { fill: p.hillFar, opacity: 0.88 });
  s += path('M -420 506 C 0 474 250 488 520 512 C 760 534 980 500 1200 474 C 1340 460 1460 470 1700 490 L 1700 1200 L -420 1200 Z', { fill: p.hill, opacity: 0.94 });
  s += path('M -420 562 C 60 530 260 556 520 590 C 720 616 920 580 1150 548 C 1330 524 1480 534 1700 558 L 1700 1200 L -420 1200 Z', { fill: p.foliage, opacity: 0.92 });
  s += ellipse(870, 440, 620, 130, { fill: `url(#an-sunglow-${time})`, opacity: 0.42 });
  const treeX = opt.treeX ?? 1100;
  s += tree(p, t, treeX, 600, 1.7);
  if (time === 'night' || time === 'dusk') {
    for (let i = 0; i < 12; i++) {
      const lx = 840 + hash(i * 4.1) * 260;
      const ly = 470 + hash(i * 7.3 + 2) * 36;
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 0.9 + i * 1.5));
      s += circle(lx, ly, 1.6 + hash(i) * 1.4, { fill: p.window, opacity: f(tw * 0.8, 2) });
    }
  }
  s += path('M -420 668 C 160 622 480 644 760 672 C 1000 696 1300 654 1700 672 L 1700 1200 L -420 1200 Z', { fill: p.near });
  // grass blades
  for (let i = 0; i < 58; i++) {
    const gx = -160 + hash(i * 3.17 + 5) * 1600;
    const gy = 696 + hash(i * 7.41 + 1) * 200;
    const gh = 30 + hash(i * 1.37 + 4) * 46;
    const sw = Math.sin(t * 1.8 + i * 0.73) * 11;
    const col = i % 3 === 0 ? mix(p.foliage, p.hillFar, 0.42) : i % 3 === 1 ? p.foliage : shade(p.foliage, -0.16);
    s += path(`M ${f(gx)} ${f(gy)} Q ${f(gx + sw * 0.3)} ${f(gy - gh * 0.6)} ${f(gx + sw)} ${f(gy - gh)}`, { fill: 'none', stroke: col, 'stroke-width': f(2.4 + hash(i) * 1.6, 2), 'stroke-linecap': 'round', opacity: 0.85 });
    if (time !== 'night' && i % 7 === 0) s += circle(gx + sw, gy - gh, 3.4, { fill: i % 14 === 0 ? p.sun : p.cloud, opacity: 0.9 });
  }
  if (time === 'night') {
    for (let i = 0; i < 16; i++) {
      const fx = 60 + hash(i * 5.3 + 9) * 1160;
      const fy = 560 + hash(i * 2.9 + 3) * 160 + Math.sin(t * 0.9 + i * 1.2) * 14;
      const pulse = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.4 + i * 2.1));
      s += circle(fx, fy, 9, { fill: '#fdf6a8', opacity: f(pulse * 0.22, 2) });
      s += circle(fx, fy, 2.8, { fill: '#fffbd0', opacity: f(pulse, 2) });
    }
  }
  return s;
}

// ---------------------------------------------------------------- room
function miniSky(t, p, time, w, h) {
  let s = rect(0, 0, w, h, { fill: `url(#an-sky-${time})` });
  s += starField(t, p);
  // window-local sun/moon (coordinates relative to window clip)
  if (time === 'night') {
    s += circle(w * 0.72, h * 0.24, 34, { fill: p.sun });
    s += circle(w * 0.72 - 10, h * 0.24 - 8, 8, { fill: p.cloudShade, opacity: 0.3 });
  } else {
    s += ellipse(w * 0.7, h * 0.36, 150, 150, { fill: `url(#an-sunglow-${time})`, opacity: 0.8 });
    s += circle(w * 0.7, h * 0.36, time === 'day' ? 26 : 34, { fill: p.sun });
  }
  for (let i = 0; i < 3; i++) {
    const cx = ((t * (6 + i * 3) + i * 190 + 80) % (w + 220)) - 110;
    const cy = 70 + i * 34;
    s += cloudShape({ x: cx, y: cy, w: 130 + i * 24, h: 30 + i * 6 }, p, time, Math.sin(t * 0.4 + i) * 4);
  }
  // far horizon roofs / hills at the bottom of the window
  s += path(`M 0 ${h * 0.78} C ${w * 0.2} ${h * 0.72} ${w * 0.38} ${h * 0.76} ${w * 0.55} ${h * 0.79} C ${w * 0.72} ${h * 0.82} ${w * 0.88} ${h * 0.76} ${w} ${h * 0.78} L ${w} ${h} L 0 ${h} Z`, { fill: p.hillFar, opacity: 0.85 });
  s += path(`M 0 ${h * 0.86} C ${w * 0.24} ${h * 0.8} ${w * 0.5} ${h * 0.88} ${w * 0.74} ${h * 0.84} C ${w * 0.88} ${h * 0.82} ${w * 0.96} ${h * 0.86} ${w} ${h * 0.86} L ${w} ${h} L 0 ${h} Z`, { fill: p.mid, opacity: 0.95 });
  if (time !== 'day') {
    for (let i = 0; i < 12; i++) {
      const lx = 24 + hash(i * 6.1) * (w - 40);
      const ly = h * 0.81 + hash(i * 2.7 + 1) * h * 0.12;
      s += rect(lx, ly, 8, 7, { fill: p.window, opacity: 0.7 });
    }
  }
  return s;
}

function room(t, p, time, weather, opt = {}) {
  let s = fullRect(`url(#an-interior-${time})`);
  // wall panel seams
  for (let x = 40; x < 1280; x += 190) s += line(x, -80, x, 600, { stroke: p.ink, 'stroke-width': 2, opacity: 0.12 });
  s += line(-80, 118, 1360, 118, { stroke: p.rim, 'stroke-width': 2, opacity: 0.1 });

  // floor
  s += rect(-420, 598, 2120, 620, { fill: shade(p.interiorShade, -0.16) });
  s += line(-420, 598, 1700, 598, { stroke: p.ink, 'stroke-width': 5, opacity: 0.5 });
  s += ellipse(660, 700, 470, 82, { fill: mix(p.interior, p.accent || p.interior, 0.05), opacity: 0.55 });

  // window with outside view
  const wx = 706, wy = 78, ww = 468, wh = 398;
  s += ellipse(wx + ww / 2, wy + wh / 2, ww * 0.78, wh * 0.78, { fill: `url(#an-windowglow-${time})`, opacity: time === 'night' ? 0.26 : 0.45 });
  s += `<clipPath id="an-room-win"><rect x="${wx}" y="${wy}" width="${ww}" height="${wh}" rx="5"/></clipPath>`;
  s += `<g clip-path="url(#an-room-win)"><g transform="translate(${wx} ${wy})">${miniSky(t, p, time, ww, wh)}</g>`;
  // glass sheen
  s += polygon(`${wx + 60},${wy} ${wx + 150},${wy} ${wx + 10},${wy + wh} ${wx - 60},${wy + wh}`, { fill: '#ffffff', opacity: 0.06 });
  s += '</g>';
  // frame
  s += rect(wx - 12, wy - 12, ww + 24, wh + 24, { rx: 8, fill: 'none', stroke: shade(p.interiorShade, -0.35), 'stroke-width': 22 });
  s += rect(wx - 4, wy - 4, ww + 8, wh + 8, { fill: 'none', stroke: p.rim, 'stroke-width': 2, opacity: 0.22 });
  s += rect(wx + ww / 2 - 6, wy, 12, wh, { fill: shade(p.interiorShade, -0.35) });
  s += rect(wx, wy + 152, ww, 10, { fill: shade(p.interiorShade, -0.35) });
  s += rect(wx - 34, wy + wh + 6, ww + 68, 22, { rx: 5, fill: shade(p.interiorShade, -0.28) });
  s += rect(wx - 34, wy + wh + 6, ww + 68, 5, { rx: 2, fill: p.rim, opacity: 0.25 });

  // curtains (sway gently)
  const csw = Math.sin(t * 0.8 + 0.6) * 10;
  const csw2 = Math.sin(t * 0.8 + 1.4) * 10;
  const curtainCol = mix(p.interiorShade, p.ink, 0.22);
  s += path(`M ${wx - 46} ${wy - 22} L ${wx + 42} ${wy - 22} C ${wx + 62 + csw} ${wy + 120} ${wx + 16 + csw} ${wy + 250} ${wx + 52 + csw} ${wy + wh + 44} L ${wx - 46} ${wy + wh + 44} Z`, { fill: curtainCol });
  s += path(`M ${wx + 2} ${wy - 10} C ${wx + 18 + csw} ${wy + 120} ${wx - 10 + csw} ${wy + 250} ${wx + 12 + csw} ${wy + wh + 34}`, { fill: 'none', stroke: p.rim, 'stroke-width': 3, opacity: 0.14 });
  s += path(`M ${wx + ww + 46} ${wy - 22} L ${wx + ww - 42} ${wy - 22} C ${wx + ww - 62 - csw2} ${wy + 120} ${wx + ww - 16 - csw2} ${wy + 250} ${wx + ww - 52 - csw2} ${wy + wh + 44} L ${wx + ww + 46} ${wy + wh + 44} Z`, { fill: curtainCol });
  s += path(`M ${wx + ww - 2} ${wy - 10} C ${wx + ww - 18 - csw2} ${wy + 120} ${wx + ww + 10 - csw2} ${wy + 250} ${wx + ww - 12 - csw2} ${wy + wh + 34}`, { fill: 'none', stroke: p.rim, 'stroke-width': 3, opacity: 0.14 });
  s += rect(wx - 58, wy - 34, ww + 116, 12, { rx: 6, fill: shade(p.interiorShade, -0.4) });

  // light shaft from the window to the floor
  s += polygon(`${wx + 30},${wy + wh + 10} ${wx + ww - 10},${wy + wh + 10} ${wx + ww + 190},${880} ${wx - 170},${880}`, { fill: p.beam, opacity: time === 'night' ? 0.09 : 0.16 });
  // dust motes in the beam
  for (let i = 0; i < 20; i++) {
    const u = hash(i * 3.3 + 2);
    const v = hash(i * 7.7 + 5);
    const mx = wx - 120 + u * (ww + 260) + Math.sin(t * 0.35 + i * 1.4) * 12;
    const my = wy + wh + 40 + v * 280 - ((t * (5 + (i % 4) * 2) + i * 31) % 260);
    s += circle(mx, my, 1.4 + hash(i) * 1.8, { fill: p.beam, opacity: f(0.16 + 0.22 * hash(i + 9), 2) });
  }

  // bookshelf (left)
  const bx = 24, by = 122, bw = 282, bh = 482;
  s += rect(bx, by, bw, bh, { rx: 6, fill: shade(p.interiorShade, -0.3) });
  const bookCols = [p.accent || p.window, p.window, p.rim, p.hillFar, p.hill, p.cloud, p.cloudShade, p.interior];
  for (let sh = 0; sh < 3; sh++) {
    const sy = by + 22 + sh * 152;
    s += rect(bx + 12, sy, bw - 24, 132, { fill: shade(p.interiorShade, -0.42) });
    s += rect(bx + 8, sy + 132, bw - 16, 12, { rx: 3, fill: mix(p.interior, p.ink, 0.35) });
    let bxCur = bx + 22;
    for (let i = 0; i < 11; i++) {
      const w = 12 + hash(sh * 31 + i * 7.1) * 14;
      const h = 78 + hash(sh * 17 + i * 3.9) * 44;
      if (bxCur + w > bx + bw - 20) break;
      const col = bookCols[Math.floor(hash(sh * 13 + i * 5.3) * bookCols.length)];
      s += rect(bxCur, sy + 132 - h, w, h, { rx: 2, fill: col, opacity: 0.82 });
      s += rect(bxCur + 2, sy + 132 - h + 8, w - 4, 4, { fill: p.ink, opacity: 0.25 });
      bxCur += w + 3;
    }
  }
  // wall picture frame above desk
  s += rect(392, 156, 170, 128, { rx: 4, fill: shade(p.interiorShade, -0.25), stroke: p.rim, 'stroke-width': 3, opacity: 0.95 });
  s += rect(404, 168, 146, 104, { fill: `url(#an-sky-${time})` });
  s += circle(512, 204, 16, { fill: p.sun, opacity: 0.9 });
  s += path('M 404 252 C 438 226 468 244 496 238 C 520 234 540 244 550 250 L 550 272 L 404 272 Z', { fill: p.hill, opacity: 0.9 });

  // desk + lamp + books + mug (lower left)
  s += rect(64, 508, 520, 26, { rx: 6, fill: mix(p.interior, p.ink, 0.4) });
  s += rect(84, 534, 480, 112, { fill: shade(p.interiorShade, -0.12) });
  s += rect(104, 534, 12, 150, { fill: shade(p.interiorShade, -0.34) }) + rect(532, 534, 12, 150, { fill: shade(p.interiorShade, -0.34) });
  s += rect(64, 508, 520, 5, { fill: p.rim, opacity: 0.22 });
  // lamp
  s += ellipse(214, 504, 46, 9, { rx: 3, fill: shade(p.interiorShade, -0.45) });
  s += path('M 214 500 C 208 462 222 428 246 404', { fill: 'none', stroke: shade(p.interiorShade, -0.45), 'stroke-width': 9, 'stroke-linecap': 'round' });
  s += path('M 210 392 L 286 392 L 306 430 L 190 430 Z', { fill: mix(p.window, p.ink, 0.35) });
  s += ellipse(248, 438, 84, 60, { fill: `url(#an-windowglow-${time})`, opacity: 0.75 });
  s += path('M 192 430 L 304 430 L 380 540 L 116 540 Z', { fill: p.window, opacity: 0.1 });
  s += ellipse(248, 432, 52, 12, { fill: p.window, opacity: 0.5 });
  // books on desk
  for (let i = 0; i < 3; i++) s += rect(396 + i * 6, 492 - i * 14, 108 - i * 10, 13, { rx: 3, fill: bookCols[(i + 2) % bookCols.length], opacity: 0.9 });
  // mug with steam
  s += rect(340, 478, 34, 30, { rx: 6, fill: p.cloud, opacity: 0.85 }) + path('M 374 486 C 390 486 390 502 374 502', { fill: 'none', stroke: p.cloud, 'stroke-width': 5, opacity: 0.85 });
  for (let i = 0; i < 2; i++) {
    const sy2 = 462 - ((t * 18 + i * 46) % 90);
    s += path(`M ${352 + i * 10} ${f(sy2)} C ${342 + i * 10} ${f(sy2 - 14)} ${364 + i * 10} ${f(sy2 - 26)} ${352 + i * 10} ${f(sy2 - 40)}`, { fill: 'none', stroke: p.cloud, 'stroke-width': 3, opacity: f(0.22 * (1 - (462 - sy2) / 90), 2), 'stroke-linecap': 'round' });
  }
  return s;
}

// ---------------------------------------------------------------- street
function facade(side, p, time, t) {
  // side = -1 (left) or +1 (right); inner edge x = 640 + side*170 at y 300..560
  const dir = side;
  const xIn = 640 + dir * 170;
  const xOut = 640 + dir * 940;
  const topIn = 286, topOut = -260, botIn = 562, botOut = 1080;
  const quad = (u0, u1, v0, v1) => {
    const X = (u) => 640 + dir * (170 + u * 940);
    const topY = (u) => lerp(topIn, topOut, u);
    const botY = (u) => lerp(botIn, botOut, u);
    const Y = (u, v) => lerp(topY(u), botY(u), v);
    return `${f(X(u0))},${f(Y(u0, v0))} ${f(X(u1))},${f(Y(u1, v0))} ${f(X(u1))},${f(Y(u1, v1))} ${f(X(u0))},${f(Y(u0, v1))}`;
  };
  let s = polygon(quad(0, 1, 0, 1), { fill: side < 0 ? p.mid : shade(p.mid, -0.06) });
  // roofline + edge trim
  s += line(640 + dir * 170, topIn, 640 + dir * 1110, topOut, { stroke: p.rim, 'stroke-width': 4, opacity: 0.22 });
  s += line(xIn, botIn, xIn, topIn, { stroke: p.rim, 'stroke-width': 4, opacity: 0.18 });
  // windows on a perspective grid
  const cols = 6, rows = 5;
  for (let c = 0; c < cols; c++) {
    const u0 = 0.08 + c * 0.15, u1 = u0 + 0.088;
    for (let r = 0; r < rows; r++) {
      const v0 = 0.08 + r * 0.17, v1 = v0 + 0.1;
      const lit = hash(c * 17.3 + r * 5.9 + (side < 0 ? 3.1 : 9.7)) > (time === 'day' ? 0.75 : 0.4);
      const flick = 0.55 + 0.35 * Math.sin(t * (0.4 + hash(c + r) * 0.8) + c * 1.3 + r);
      s += polygon(quad(u0, u1, v0, v1), { fill: lit ? p.window : shade(p.mid, -0.34), opacity: lit ? f(clamp(flick, 0.35, 0.92), 2) : 0.8 });
    }
  }
  // ground floor glow band
  s += polygon(quad(0, 1, 0.88, 1), { fill: p.ink, opacity: 0.45 });
  if (time !== 'day') {
    for (let i = 0; i < 4; i++) {
      const u = 0.14 + i * 0.22;
      s += polygon(quad(u, u + 0.1, 0.9, 0.98), { fill: p.window, opacity: 0.55 });
    }
  }
  return s;
}

function lampPost(p, time, x, baseY, topY, dir = 1) {
  let s = line(x, baseY, x, topY, { stroke: p.rail, 'stroke-width': 10, 'stroke-linecap': 'round' });
  s += path(`M ${x} ${topY} Q ${x} ${topY - 34} ${x + dir * 46} ${topY - 34}`, { fill: 'none', stroke: p.rail, 'stroke-width': 9, 'stroke-linecap': 'round' });
  const lx = x + dir * 52, ly = topY - 26;
  s += rect(lx - 20, ly - 6, 40, 14, { rx: 6, fill: p.rail });
  const on = time !== 'day';
  if (on) {
    s += ellipse(lx, ly + 22, 150, 130, { fill: `url(#an-windowglow-${time})`, opacity: 0.7 });
    s += polygon(`${lx - 14},${ly + 8} ${lx + 14},${ly + 8} ${lx + 70},${baseY} ${lx - 70},${baseY}`, { fill: p.window, opacity: 0.1 });
    s += ellipse(lx, ly + 6, 16, 8, { fill: p.window, opacity: 0.9 });
  } else {
    s += ellipse(lx, ly + 6, 14, 7, { fill: p.cloud, opacity: 0.8 });
  }
  return { svg: s, lx, ly };
}

function street(t, p, time, weather) {
  let s = sky(t, p, time, 690, time === 'day' ? 72 : 150);
  s += weatherVeil(weather, p);
  // distant buildings in the gap
  s += skyline(t, p, time, 560);
  // road
  s += polygon('430,560 850,560 1570,1050 -290,1050', { fill: `url(#an-ground-${time})` });
  // crosswalk stripes (horizontal bars widening toward viewer)
  for (let i = 0; i < 7; i++) {
    const y = 606 + i * 24 + i * i * 0.8;
    const h = 9 + i * 1.6;
    const cx = 640;
    const half = 178 + i * 36;
    s += polygon(`${cx - half},${f(y)} ${cx + half},${f(y)} ${cx + half + 8},${f(y + h)} ${cx - half - 8},${f(y + h)}`, { fill: p.cloud, opacity: 0.34 + i * 0.02 });
  }
  // lane dash
  for (let i = 0; i < 6; i++) {
    const y = 590 + i * 52 + i * i * 4;
    const w = 4 + i * 2.4;
    s += rect(640 - w / 2, y, w, 18 + i * 8, { fill: p.window, opacity: 0.4 });
  }
  // facades
  s += facade(-1, p, time, t);
  s += facade(1, p, time, t);
  // curb lines
  s += line(470, 566, -250, 1040, { stroke: p.rail, 'stroke-width': 9, opacity: 0.6 });
  s += line(810, 566, 1530, 1040, { stroke: p.rail, 'stroke-width': 9, opacity: 0.6 });

  // wet reflections
  if (weather === 'rain' || weather === 'storm') {
    s += polygon('430,560 850,560 1570,1040 -290,1040', { fill: '#a9cdf5', opacity: 0.07 });
    for (let i = 0; i < 8; i++) {
      const rx = 200 + hash(i * 8.3 + 2) * 880;
      const ry = 640 + hash(i * 3.7 + 5) * 260;
      s += ellipse(rx, ry, 60 + hash(i) * 90, 8 + hash(i + 4) * 6, { fill: p.window, opacity: 0.1 });
    }
  }

  // vending machine on the right sidewalk
  const vx = 838, vy = 432;
  s += rect(vx, vy, 96, 128, { rx: 5, fill: shade(p.mid, -0.2), stroke: p.rail, 'stroke-width': 3 });
  s += rect(vx + 8, vy + 10, 80, 62, { rx: 3, fill: p.window, opacity: 0.88 });
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
    s += rect(vx + 13 + c * 18, vy + 16 + r * 18, 11, 12, { rx: 1.5, fill: r === 1 ? '#ff7b6e' : r === 2 ? '#6fc7ff' : '#ffd27a', opacity: 0.85 });
  }
  s += rect(vx + 8, vy + 80, 80, 34, { rx: 3, fill: shade(p.mid, -0.4) });
  s += rect(vx + 66, vy + 92, 12, 16, { rx: 2, fill: p.rim, opacity: 0.5 });
  s += ellipse(vx + 48, vy + 70, 120, 110, { fill: `url(#an-windowglow-${time})`, opacity: time === 'day' ? 0.3 : 0.7 });

  // street lamps
  const L1 = lampPost(p, time, 372, 650, 288, 1);
  const L2 = lampPost(p, time, 936, 664, 300, -1);
  s += L1.svg + L2.svg;
  // vertical sign on the left facade
  s += rect(430, 196, 44, 158, { rx: 5, fill: shade(p.mid, -0.25), stroke: p.rim, 'stroke-width': 2, opacity: 0.95 });
  for (let i = 0; i < 4; i++) {
    s += rect(440, 208 + i * 34, 24, 22, { rx: 3, fill: i % 2 ? p.window : p.rim, opacity: 0.8 });
    s += line(446, 214 + i * 34, 458, 214 + i * 34, { stroke: p.ink, 'stroke-width': 2.5, opacity: 0.5 });
    s += line(452, 208 + i * 34, 452, 228 + i * 34, { stroke: p.ink, 'stroke-width': 2.5, opacity: 0.5 });
  }
  s += ellipse(452, 270, 80, 130, { fill: `url(#an-windowglow-${time})`, opacity: 0.32 });

  // utility pole + wires on the right
  s += rect(1012, 46, 12, 690, { fill: p.rail });
  s += rect(974, 88, 88, 8, { fill: p.rail }) + rect(982, 128, 72, 7, { fill: p.rail });
  s += path('M 1018 96 Q 800 150 468 128', { fill: 'none', stroke: p.ink, 'stroke-width': 2.5, opacity: 0.55 });
  s += path('M 1018 108 Q 810 190 470 176', { fill: 'none', stroke: p.ink, 'stroke-width': 2.5, opacity: 0.45 });
  s += path('M 1012 130 Q 1120 190 1400 170', { fill: 'none', stroke: p.ink, 'stroke-width': 2.5, opacity: 0.45 });

  // atmospheric haze at the vanishing point
  s += ellipse(640, 520, 260, 120, { fill: `url(#an-sunglow-${time})`, opacity: 0.35 });
  return s;
}

// ---------------------------------------------------------------- abstract
function abstractBg(t, p, time, opt = {}) {
  let s = fullRect(`url(#an-sky-${time})`);
  // giant disc
  s += ellipse(930, 252, 430, 430, { fill: `url(#an-sunglow-${time})`, opacity: 0.85 });
  s += circle(930, 252, 172, { fill: p.sun, opacity: time === 'night' ? 0.9 : 0.86 });
  s += circle(930, 252, 206, { fill: 'none', stroke: p.rim, 'stroke-width': 3, opacity: 0.35 });
  s += circle(930, 252, 250, { fill: 'none', stroke: p.rim, 'stroke-width': 2, opacity: 0.16 });
  // concentric rings lower-left
  for (let i = 0; i < 5; i++) {
    s += circle(170, 660, 120 + i * 74, { fill: 'none', stroke: i % 2 ? p.sunGlow : p.rim, 'stroke-width': 2.5, opacity: 0.22 - i * 0.03 });
  }
  // diagonal bands
  s += polygon('-420,840 560,-160 790,-160 -420,1120', { fill: p.mid, opacity: 0.5 });
  s += polygon('1000,-160 1700,560 1700,760 760,-160', { fill: p.skyLow, opacity: 0.3 });
  // horizon band
  s += rect(-420, 566, 2120, 600, { fill: p.near, opacity: 0.66 });
  s += path('M -420 566 C 100 540 380 580 640 566 C 920 550 1180 590 1700 560 L 1700 1200 L -420 1200 Z', { fill: p.near, opacity: 0.55 });
  // halftone dots bottom-right
  for (let r = 0; r < 6; r++) for (let c = 0; c < 8; c++) {
    s += circle(980 + c * 34 + (r % 2) * 17, 590 + r * 26, 3.5 - r * 0.35, { fill: p.rim, opacity: 0.22 });
  }
  // floating shards
  for (let i = 0; i < 9; i++) {
    const sx = 120 + hash(i * 4.7 + 1) * 1040;
    const sy = 120 + hash(i * 6.3 + 2) * 480 + Math.sin(t * 0.7 + i * 1.4) * 16;
    const sz = 12 + hash(i * 2.9 + 3) * 22;
    const rot = t * (10 + hash(i) * 20) + i * 47;
    const kind = i % 3;
    const fill = kind === 0 ? p.skyLow : kind === 1 ? p.rim : p.sunGlow;
    if (kind === 0) s += polygon(`${-sz},0 0,${-sz * 1.3} ${sz},0 0,${sz * 1.3}`, { fill, opacity: 0.28, transform: `translate(${f(sx)} ${f(sy)}) rotate(${f(rot, 1)})` });
    else if (kind === 1) s += circle(sx, sy, sz * 0.8, { fill: 'none', stroke: fill, 'stroke-width': 3, opacity: 0.3 });
    else s += polygon(`0,${-sz} ${sz},${sz * 0.8} ${-sz},${sz * 0.8}`, { fill, opacity: 0.22, transform: `translate(${f(sx)} ${f(sy)}) rotate(${f(rot, 1)})` });
  }
  if (time !== 'night') s += birds(t, p, 190, 5);
  return s;
}

// ---------------------------------------------------------------- classroom
function classroom(t, p, time, weather) {
  let s = fullRect(`url(#an-interior-${time})`);
  // wainscot + wall seams
  s += rect(-420, 474, 2120, 130, { fill: shade(p.interiorShade, -0.14) });
  s += line(-420, 474, 1700, 474, { stroke: p.rim, 'stroke-width': 3, opacity: 0.2 });
  for (let x = -140; x < 1600; x += 260) s += line(x, 150, x, 474, { stroke: p.ink, 'stroke-width': 2, opacity: 0.12 });
  // floor
  s += rect(-420, 600, 2120, 620, { fill: shade(p.interiorShade, -0.22) });
  for (let i = 0; i < 7; i++) s += line(-260 + i * 300, 600, -520 + i * 390, 1100, { stroke: p.ink, 'stroke-width': 2, opacity: 0.13 });

  // left windows with a view of sky, hills and a tree
  const frameCol = shade(p.interiorShade, -0.38);
  for (let wi = 0; wi < 2; wi++) {
    const wx = 34 + wi * 200, wy = 108, ww = 166, wh = 320;
    s += `<clipPath id="an-classroom-win-${wi}"><rect x="${wx}" y="${wy}" width="${ww}" height="${wh}" rx="4"/></clipPath>`;
    s += `<g clip-path="url(#an-classroom-win-${wi})">`;
    s += rect(wx, wy, ww, wh, { fill: `url(#an-sky-${time})` });
    if (time === 'night') {
      s += circle(wx + ww * 0.68, wy + 70, 20, { fill: p.sun });
      for (let i = 0; i < 10; i++) s += circle(wx + hash(i * 3.1 + wi * 7) * ww, wy + hash(i * 5.7 + 2) * wh * 0.6, 1.4, { fill: '#ffffff', opacity: 0.62 });
    } else {
      s += circle(wx + ww * 0.66, wy + 84, 24, { fill: p.sun, opacity: 0.92 });
    }
    s += path(`M ${wx} ${f(wy + wh * 0.74)} C ${wx + ww * 0.3} ${f(wy + wh * 0.62)} ${wx + ww * 0.6} ${f(wy + wh * 0.76)} ${wx + ww} ${f(wy + wh * 0.68)} L ${wx + ww} ${wy + wh} L ${wx} ${wy + wh} Z`, { fill: p.hillFar, opacity: 0.85 });
    s += ellipse(wx + ww * 0.28, wy + wh * 0.72, 54, 44, { fill: p.foliage });
    s += ellipse(wx + ww * 0.44, wy + wh * 0.62, 40, 36, { fill: p.foliage });
    s += rect(wx + ww * 0.29, wy + wh * 0.78, 12, 64, { fill: mix(p.ink, p.foliage, 0.3) });
    s += '</g>';
    s += rect(wx - 9, wy - 9, ww + 18, wh + 18, { rx: 6, fill: 'none', stroke: frameCol, 'stroke-width': 14 });
    s += rect(wx + ww / 2 - 4, wy, 8, wh, { fill: frameCol });
    s += rect(wx, wy + wh * 0.45, ww, 8, { fill: frameCol });
    s += rect(wx - 16, wy + wh + 4, ww + 32, 16, { rx: 4, fill: shade(p.interiorShade, -0.3) });
  }
  // window light shaft
  s += polygon('40,430 390,430 640,980 -140,980', { fill: p.beam, opacity: time === 'night' ? 0.07 : 0.14 });

  // chalkboard with chalk sketches
  const bx = 470, by = 126, bw = 650, bh = 278;
  s += rect(bx - 16, by - 16, bw + 32, bh + 32, { rx: 6, fill: mix(p.interiorShade, p.ink, 0.4) });
  s += rect(bx, by, bw, bh, { fill: mix('#1f3f36', p.interiorShade, 0.25) });
  s += rect(bx, by, bw, bh, { fill: 'none', stroke: p.ink, 'stroke-width': 3, opacity: 0.25 });
  s += rect(bx - 16, by + bh + 14, bw + 32, 14, { rx: 4, fill: mix(p.interiorShade, p.ink, 0.32) });
  const chalk = mix(p.rim, '#ffffff', 0.45);
  s += circle(bx + 92, by + 74, 34, { fill: 'none', stroke: chalk, 'stroke-width': 3, opacity: 0.42 });
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    s += line(bx + 92 + Math.cos(a) * 44, by + 74 + Math.sin(a) * 44, bx + 92 + Math.cos(a) * 58, by + 74 + Math.sin(a) * 58, { stroke: chalk, 'stroke-width': 3, opacity: 0.38, 'stroke-linecap': 'round' });
  }
  const chalkLines = [[180, 62, 250], [180, 96, 190], [180, 132, 280], [480, 70, 110], [480, 108, 150], [480, 146, 90], [180, 196, 200], [480, 196, 240]];
  for (const [ox, oy, w] of chalkLines) s += line(bx + ox, by + oy, bx + ox + w, by + oy + Math.sin(ox + oy) * 4, { stroke: chalk, 'stroke-width': 3, opacity: 0.34, 'stroke-linecap': 'round' });
  s += path(`M ${bx + 190} ${by + 170} q 20 -14 40 0 t 40 0 t 40 0`, { fill: 'none', stroke: chalk, 'stroke-width': 3, opacity: 0.36 });
  s += path(`M ${bx + 500} ${by + 164} l 24 24 l -24 24`, { fill: 'none', stroke: chalk, 'stroke-width': 3, opacity: 0.36 });
  // wall clock above the board
  const cx = bx + bw - 40, cy = by - 44;
  s += circle(cx, cy, 28, { fill: '#f4f1e8', stroke: frameCol, 'stroke-width': 5 });
  s += line(cx, cy, cx + Math.cos(t * 0.5 - 1.2) * 13, cy + Math.sin(t * 0.5 - 1.2) * 13, { stroke: p.ink, 'stroke-width': 3.5, 'stroke-linecap': 'round' });
  s += line(cx, cy, cx + Math.cos(t * 1.7 - 0.4) * 19, cy + Math.sin(t * 1.7 - 0.4) * 19, { stroke: p.ink, 'stroke-width': 2.4, 'stroke-linecap': 'round' });
  s += circle(cx, cy, 3, { fill: p.ink });

  // desks in two rows (chairs behind each desk)
  const deskWood = mix(p.interior, p.window, 0.18);
  const deskEdge = shade(deskWood, -0.35);
  const rows = [
    { y: 548, xs: [392, 648, 904], w: 170, h: 14, leg: 62, ch: 74 },
    { y: 640, xs: [292, 654, 1016], w: 220, h: 18, leg: 86, ch: 92 },
  ];
  for (const row of rows) {
    for (const dx of row.xs) {
      s += rect(dx + row.w * 0.24, row.y - row.ch, row.w * 0.52, row.ch * 0.56, { rx: 6, fill: shade(p.interiorShade, -0.36) });
      s += rect(dx + row.w * 0.28, row.y - row.ch * 0.48, 8, row.ch * 0.9, { fill: deskEdge });
      s += rect(dx + row.w * 0.66, row.y - row.ch * 0.48, 8, row.ch * 0.9, { fill: deskEdge });
      s += rect(dx, row.y, row.w, row.h, { rx: 4, fill: deskWood });
      s += rect(dx, row.y, row.w, 4, { fill: p.rim, opacity: 0.24 });
      s += rect(dx + 12, row.y + row.h, 10, row.leg, { fill: deskEdge });
      s += rect(dx + row.w - 22, row.y + row.h, 10, row.leg, { fill: deskEdge });
      s += rect(dx + 20, row.y + row.h + row.leg * 0.5, row.w - 40, 5, { fill: deskEdge, opacity: 0.8 });
    }
  }
  // dust motes in the window shaft
  for (let i = 0; i < 14; i++) {
    const mx = 40 + hash(i * 3.7 + 1) * 430 + Math.sin(t * 0.4 + i) * 10;
    const my = 460 + hash(i * 5.3 + 2) * 260 - ((t * (6 + (i % 3) * 3) + i * 37) % 230);
    s += circle(mx, my, 1.4 + hash(i) * 1.8, { fill: p.beam, opacity: f(0.14 + 0.2 * hash(i + 5), 2) });
  }
  if (weather === 'rain' || weather === 'storm') {
    for (let i = 0; i < 18; i++) {
      const rwx = 48 + hash(i * 4.1 + 3) * 344;
      const rwy = 120 + ((hash(i * 6.3 + 1) * 300 + t * (140 + hash(i) * 80)) % 310);
      s += line(rwx, rwy, rwx - 4, rwy + 20, { stroke: '#cfe4ff', 'stroke-width': 2, opacity: 0.28, 'stroke-linecap': 'round' });
    }
  }
  return s;
}

// ---------------------------------------------------------------- train
function train(t, p, time, weather) {
  let s = fullRect(`url(#an-interior-${time})`);
  // ceiling + luggage rack rail
  s += path('M -420 96 C 200 34 1080 34 1700 96 L 1700 -420 L -420 -420 Z', { fill: shade(p.interiorShade, -0.2) });
  s += rect(-420, 62, 2120, 10, { fill: p.rim, opacity: 0.16 });
  for (let x = -100; x < 1500; x += 220) s += path(`M ${x} 96 q 110 -20 220 0`, { fill: 'none', stroke: p.rail, 'stroke-width': 6, opacity: 0.7 });

  // long window band with scrolling countryside
  const wx = 96, wy = 150, ww = 1088, wh = 258;
  s += `<clipPath id="an-train-win"><rect x="${wx}" y="${wy}" width="${ww}" height="${wh}" rx="18"/></clipPath>`;
  s += `<g clip-path="url(#an-train-win)">`;
  s += rect(wx, wy, ww, wh, { fill: `url(#an-sky-${time})` });
  if (time === 'night') {
    for (let i = 0; i < 26; i++) s += circle(wx + hash(i * 4.3 + 1) * ww, wy + hash(i * 2.9 + 4) * wh * 0.55, 1.5, { fill: '#ffffff', opacity: 0.65 });
    s += circle(wx + ww * 0.78, wy + 56, 27, { fill: p.sun });
  } else {
    s += ellipse(wx + ww * 0.74, wy + 90, 190, 190, { fill: `url(#an-sunglow-${time})`, opacity: 0.8 });
    s += circle(wx + ww * 0.74, wy + 90, 34, { fill: p.sun });
  }
  const off = ((t * 190) % 680 + 680) % 680;
  for (const ox of [-off, 680 - off]) {
    s += path(`M ${f(wx + ox)} ${f(wy + wh * 0.72)} C ${f(wx + ox + 150)} ${f(wy + wh * 0.42)} ${f(wx + ox + 310)} ${f(wy + wh * 0.8)} ${f(wx + ox + 470)} ${f(wy + wh * 0.56)} C ${f(wx + ox + 560)} ${f(wy + wh * 0.44)} ${f(wx + ox + 640)} ${f(wy + wh * 0.6)} ${f(wx + ox + 700)} ${f(wy + wh * 0.7)} L ${f(wx + ox + 700)} ${f(wy + wh + 20)} L ${f(wx + ox)} ${f(wy + wh + 20)} Z`, { fill: p.hillFar, opacity: 0.85 });
    s += path(`M ${f(wx + ox)} ${f(wy + wh * 0.86)} C ${f(wx + ox + 180)} ${f(wy + wh * 0.66)} ${f(wx + ox + 360)} ${f(wy + wh * 0.94)} ${f(wx + ox + 700)} ${f(wy + wh * 0.78)} L ${f(wx + ox + 700)} ${f(wy + wh + 20)} L ${f(wx + ox)} ${f(wy + wh + 20)} Z`, { fill: p.hill, opacity: 0.95 });
    s += rect(wx + ox + 160, wy + 130, 8, wh, { fill: p.rail, opacity: 0.7 });
    s += rect(wx + ox + 500, wy + 146, 7, wh, { fill: p.rail, opacity: 0.7 });
  }
  s += polygon(`${wx + 80},${wy} ${wx + 150},${wy} ${wx + 40},${wy + wh} ${wx - 30},${wy + wh}`, { fill: '#ffffff', opacity: 0.06 });
  s += polygon(`${wx + 760},${wy} ${wx + 800},${wy} ${wx + 690},${wy + wh} ${wx + 650},${wy + wh}`, { fill: '#ffffff', opacity: 0.05 });
  s += '</g>';
  // window frame + dividers
  const frameCol = shade(p.interiorShade, -0.36);
  s += rect(wx - 14, wy - 14, ww + 28, wh + 28, { rx: 24, fill: 'none', stroke: frameCol, 'stroke-width': 24 });
  for (let i = 1; i < 4; i++) s += rect(wx + (ww / 4) * i - 7, wy, 14, wh, { fill: frameCol });
  s += rect(wx - 24, wy + wh + 6, ww + 48, 20, { rx: 5, fill: shade(p.interiorShade, -0.3) });

  // hanging straps sway with the car
  for (let i = 0; i < 8; i++) {
    const sx = 160 + i * 138;
    const swing = (Math.sin(t * 1.9 + i * 0.8) * 0.16 + 0.05) * 57.3;
    s += `<g transform="rotate(${f(swing, 2)} ${sx} 104)">` +
      line(sx, 104, sx, 188, { stroke: p.rim, 'stroke-width': 4, opacity: 0.6 }) +
      circle(sx, 204, 16, { fill: 'none', stroke: p.rim, 'stroke-width': 5, opacity: 0.7 }) + '</g>';
  }

  // bench seats + aisle
  const seat = mix(p.accent || p.window, p.interior, 0.55);
  const seatDk = shade(seat, -0.3);
  for (const side of [0, 1]) {
    const baseY = side === 0 ? 566 : 744;
    s += rect(-420, baseY, 2120, 140, { fill: seatDk });
    s += rect(-420, baseY, 2120, 24, { fill: seat, opacity: 0.9 });
    for (let i = 0; i < 5; i++) {
      const sx = 150 + i * 250;
      s += path(`M ${sx} ${baseY} C ${sx + 16} ${baseY + 30} ${sx + 150} ${baseY + 30} ${sx + 166} ${baseY} Z`, { fill: seat, opacity: 0.85 });
    }
  }
  s += rect(-420, 676, 2120, 70, { fill: shade(p.interiorShade, -0.16) });
  s += line(-420, 676, 1700, 676, { stroke: p.rim, 'stroke-width': 2, opacity: 0.14 });
  if (time !== 'day') s += ellipse(640, 420, 700, 260, { fill: `url(#an-windowglow-${time})`, opacity: 0.16 });
  // rain droplets on the glass
  if (weather === 'rain' || weather === 'storm') {
    for (let i = 0; i < 16; i++) {
      const rx = wx + 20 + hash(i * 4.7 + 2) * (ww - 40);
      const ry = wy + 16 + ((hash(i * 5.9 + 4) * (wh - 40) + t * (30 + hash(i) * 24)) % (wh - 30));
      s += line(rx, ry, rx - 4, ry + 18, { stroke: '#d6e8ff', 'stroke-width': 2, opacity: 0.26, 'stroke-linecap': 'round' });
    }
  }
  return s;
}

// ---------------------------------------------------------------- shrine
function shrine(t, p, time, weather) {
  let s = sky(t, p, time, 840, time === 'day' ? 120 : 340);
  s += weatherVeil(weather, p);
  // forested hills
  s += path('M -420 430 C -40 360 240 390 500 420 C 760 448 1040 370 1700 410 L 1700 1200 L -420 1200 Z', { fill: p.hillFar, opacity: 0.9 });
  s += path('M -420 486 C 100 440 360 470 620 478 C 900 486 1160 430 1700 464 L 1700 1200 L -420 1200 Z', { fill: p.foliage, opacity: 0.94 });
  // stone approach + steps
  s += polygon('520,720 760,720 860,560 640,560', { fill: shade(p.ground, 0.12) });
  s += polygon('560,640 800,640 840,560 640,560', { fill: shade(p.ground, 0.2) });
  for (let i = 0; i < 4; i++) s += line(566 + i * 8, 690 - i * 34, 780 - i * 4, 690 - i * 34, { stroke: p.ink, 'stroke-width': 3, opacity: 0.3 });
  // torii gate
  const red = mix('#c9463c', p.skyMid, time === 'night' ? 0.34 : 0.1);
  const redDk = shade(red, -0.32);
  let o = '';
  o += rect(398, 262, 28, 330, { fill: red });
  o += rect(854, 262, 28, 330, { fill: red });
  o += rect(424, 494, 432, 22, { fill: redDk });
  o += rect(380, 236, 520, 30, { rx: 8, fill: redDk });
  o += path('M 340 232 C 480 206 800 206 940 232 L 924 252 C 800 228 480 228 356 252 Z', { fill: red });
  o += rect(414, 432, 16, 86, { fill: redDk, opacity: 0.8 }) + rect(854, 432, 16, 86, { fill: redDk, opacity: 0.8 });
  o += rect(620, 310, 66, 92, { rx: 4, fill: shade(p.interiorShade, 0.1), stroke: p.rim, 'stroke-width': 2, opacity: 0.9 });
  for (let i = 0; i < 3; i++) o += line(636, 332 + i * 22, 670, 332 + i * 22, { stroke: p.rim, 'stroke-width': 3, opacity: 0.5 });
  // stone lanterns
  for (const lx of [180, 1100]) {
    o += rect(lx - 18, 592, 36, 78, { rx: 4, fill: p.mid });
    o += rect(lx - 28, 560, 56, 26, { rx: 5, fill: p.far });
    o += rect(lx - 20, 526, 40, 38, { rx: 4, fill: p.mid });
    o += rect(lx - 26, 510, 52, 12, { rx: 3, fill: p.far });
    o += ellipse(lx, 548, 16, 14, { fill: p.window, opacity: time === 'night' ? 0.95 : 0.6 });
    o += ellipse(lx, 548, 86, 78, { fill: `url(#an-windowglow-${time})`, opacity: time === 'night' ? 0.72 : 0.25 });
  }
  // ground in front of the gate
  s += path('M -420 656 C 80 624 360 648 640 650 C 940 652 1280 616 1700 640 L 1700 1200 L -420 1200 Z', { fill: p.near });
  s += o;
  // forest canopy framing the edges
  s += ellipse(-60, 430, 230, 300, { fill: p.foliage });
  s += ellipse(80, 520, 190, 240, { fill: shade(p.foliage, 0.08), opacity: 0.9 });
  s += ellipse(1340, 440, 240, 310, { fill: p.foliage });
  s += ellipse(1210, 540, 190, 240, { fill: shade(p.foliage, 0.06), opacity: 0.9 });
  // hanging paper lanterns
  s += path('M 404 232 Q 420 300 500 286 M 876 232 Q 860 300 780 286', { fill: 'none', stroke: p.ink, 'stroke-width': 3, opacity: 0.6 });
  for (const [lx, ly] of [[500, 292], [780, 292]]) {
    const sw = Math.sin(t * 1.5 + lx) * 0.08 * 57.3;
    s += `<g transform="rotate(${f(sw, 2)} ${lx} ${ly})">` +
      ellipse(lx, ly + 26, 17, 24, { fill: p.window, stroke: redDk, 'stroke-width': 3, opacity: 0.95 }) +
      ellipse(lx, ly + 26, 60, 56, { fill: `url(#an-windowglow-${time})`, opacity: 0.5 }) +
      rect(lx - 10, ly + 48, 20, 7, { rx: 2, fill: redDk }) + '</g>';
  }
  return s;
}

// ---------------------------------------------------------------- seaside
function seaside(t, p, time, weather) {
  const horizon = 396;
  let s = sky(t, p, time, 860, time === 'day' ? 120 : 296);
  s += weatherVeil(weather, p);
  // distant islands / headlands
  s += path('M -420 404 C -140 372 60 368 250 398 C 330 410 420 408 520 400 L 520 420 L -420 420 Z', { fill: p.hillFar, opacity: 0.8 });
  s += path('M 1010 400 C 1120 368 1280 356 1700 390 L 1700 420 L 1010 420 Z', { fill: p.hillFar, opacity: 0.75 });
  // sea
  s += rect(-420, horizon, 2120, 660, { fill: mix(p.skyLow, p.skyMid, 0.45) });
  s += rect(-420, horizon, 2120, 660, { fill: `url(#an-ground-${time})`, opacity: 0.28 });
  // sun/moon glitter path
  const gx = 860;
  for (let i = 0; i < 18; i++) {
    const gy = horizon + 12 + i * 13;
    const gw = 24 + i * 9 + Math.sin(t * 2.2 + i * 1.3) * 10;
    const gxp = gx + Math.sin(t * 1.1 + i * 0.9) * (8 + i * 1.4);
    s += line(gxp - gw, gy, gxp + gw, gy, { stroke: time === 'day' ? '#ffffff' : p.rim, 'stroke-width': f(2.2 + i * 0.16, 2), opacity: f(clamp((time === 'night' ? 0.5 : 0.42) - i * 0.016, 0.08, 0.5), 2), 'stroke-linecap': 'round' });
  }
  // rolling wave rows
  for (let row = 0; row < 7; row++) {
    const wy = horizon + 26 + row * row * 12 + row * 26;
    const amp = 5 + row * 2.6;
    const seg = 190 - row * 12;
    const shift = ((t * (28 + row * 16)) % seg + seg) % seg;
    let d = '';
    for (let x = -360 - seg + shift; x < 1740; x += seg) {
      d += `M ${f(x)} ${f(wy)} q ${f(seg * 0.25)} ${f(-amp)} ${f(seg * 0.5)} 0 t ${f(seg * 0.5)} 0 `;
    }
    s += path(d, { fill: 'none', stroke: row % 2 ? p.cloud : p.rim, 'stroke-width': f(2.4 + row * 0.5, 2), opacity: f(0.16 + row * 0.035, 2), 'stroke-linecap': 'round' });
    if (row > 1) {
      const fx = (((t * (24 + row * 10) + row * 320) % 1500) + 1500) % 1500 - 220;
      s += path(`M ${f(fx)} ${f(wy + 10)} q 60 ${f(-amp - 5)} 130 0`, { fill: 'none', stroke: '#ffffff', 'stroke-width': 4, opacity: 0.3, 'stroke-linecap': 'round' });
    }
  }
  // beach
  const sand = mix('#e6cfa6', p.ground, time === 'night' ? 0.62 : 0.26);
  s += path('M -420 652 C -60 618 260 648 560 676 C 860 704 1200 640 1700 662 L 1700 1200 L -420 1200 Z', { fill: sand });
  s += path('M -420 652 C -60 618 260 648 560 676 C 860 704 1200 640 1700 662 L 1700 690 C 1200 668 860 730 560 704 C 260 678 -60 648 -420 682 Z', { fill: '#ffffff', opacity: 0.36 });
  s += path('M -420 740 C 120 700 420 742 720 770 C 1020 798 1360 736 1700 754 L 1700 1200 L -420 1200 Z', { fill: shade(sand, -0.14) });
  if (weather === 'rain' || weather === 'storm') s += rect(-420, horizon, 2120, 700, { fill: '#a9cdf5', opacity: 0.06 });
  // rocks + grass tufts
  for (const [rx, ry, rr] of [[92, 700, 56], [176, 726, 38], [1140, 704, 62], [1238, 722, 40]]) {
    s += ellipse(rx, ry, rr, rr * 0.62, { fill: mix(p.near, p.mid, 0.3) });
    s += ellipse(rx - rr * 0.2, ry - rr * 0.18, rr * 0.55, rr * 0.28, { fill: p.rim, opacity: 0.14 });
  }
  for (let i = 0; i < 26; i++) {
    const gxp = -200 + hash(i * 4.7 + 3) * 1680;
    const gyp = 710 + hash(i * 6.1 + 5) * 130;
    const gh = 22 + hash(i * 2.3 + 1) * 28;
    const sw = Math.sin(t * 1.8 + i * 0.7) * 8;
    s += path(`M ${f(gxp)} ${f(gyp)} Q ${f(gxp + sw * 0.4)} ${f(gyp - gh * 0.6)} ${f(gxp + sw)} ${f(gyp - gh)}`, { fill: 'none', stroke: mix(p.foliage, p.hill, 0.35), 'stroke-width': 2.6, opacity: 0.75, 'stroke-linecap': 'round' });
  }
  // breakwater posts on the right
  for (let i = 0; i < 4; i++) s += rect(1030 + i * 54, 470 + i * 12, 16, 80 + i * 8, { fill: p.rail, opacity: 0.8 });
  if (time !== 'night' && weather === 'none') s += birds(t, p, 240, 3);
  return s;
}

// ---------------------------------------------------------------- nightcity
function nightcity(t, p, time, weather) {
  let s = sky(t, p, time, 340, time === 'day' ? 110 : 300);
  s += weatherVeil(weather, p);
  s += skyline(t, p, time, 552);
  const signs = ['#ff5f8f', '#58d6ff', '#ffc95c', '#b88cff'];
  const towers = [
    [120, 286, 152, 420, 0], [300, 214, 132, 500, 1], [466, 318, 158, 380, 2],
    [652, 236, 148, 470, 3], [832, 296, 150, 400, 0], [1012, 200, 136, 510, 1], [1174, 300, 140, 390, 2],
  ];
  for (let ti = 0; ti < towers.length; ti++) {
    const [bx, by, bw, bh, ci] = towers[ti];
    const tint = signs[ci];
    s += rect(bx, by, bw, bh, { fill: shade(p.near, -0.06 + (ti % 2) * 0.1) });
    s += rect(bx, by, bw, 5, { fill: tint, opacity: 0.5 });
    s += rect(bx, by + 5, 4, bh, { fill: p.rim, opacity: 0.12 });
    const cols = Math.floor((bw - 24) / 26);
    const rows = Math.min(8, Math.floor((560 - by - 34) / 34));
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      if (hash(ti * 17.3 + c * 5.9 + r * 3.1 + 1) < 0.46) continue;
      const flick = 0.55 + 0.32 * Math.sin(t * (0.5 + hash(ti + c + r) * 0.9) + c * 1.2 + r * 1.8);
      s += rect(bx + 14 + c * 26, by + 24 + r * 34, 12, 18, { fill: (ti + c * 3 + r) % 5 === 0 ? tint : p.window, opacity: f(clamp(flick, 0.3, 0.92), 2) });
    }
    const left = ti % 2 === 0;
    const sx = left ? bx + 10 : bx + bw - 34;
    const on = Math.sin(t * (1.7 + ti * 0.43) + ti * 2.3) > -0.78;
    if (on) {
      s += rect(sx - 9, by + 54, 42, 108, { rx: 6, fill: tint, opacity: 0.16 });
      s += rect(sx, by + 64, 24, 88, { rx: 5, fill: tint, opacity: 0.82 });
      for (let k = 0; k < 3; k++) s += rect(sx + 5, by + 74 + k * 24, 14, 12, { rx: 2, fill: '#14162a', opacity: 0.6 });
      s += ellipse(sx + 12, by + 108, 74, 92, { fill: `url(#an-windowglow-${time})`, opacity: 0.34 });
    }
  }
  // street-level glowing storefronts with awnings
  const storeCols = ['#ffb45e', '#5fe0d0', '#ff86a8', '#e8d48b', '#8ab6ff'];
  for (let i = 0; i < 10; i++) {
    const sx = -60 + i * 152;
    const sh = 36 + hash(i * 4.7 + 2) * 26;
    const col = storeCols[i % storeCols.length];
    const fl = 0.7 + 0.22 * Math.sin(t * (0.8 + hash(i) * 1.1) + i);
    s += rect(sx, 590 - sh, 104, sh, { rx: 4, fill: shade(p.mid, -0.14) });
    s += rect(sx + 8, 598 - sh, 88, sh - 18, { rx: 3, fill: col, opacity: f(fl * 0.62, 2) });
    s += ellipse(sx + 52, 606, 104, 82, { fill: `url(#an-windowglow-${time})`, opacity: 0.2 });
    s += polygon(`${sx - 4},${590 - sh} ${sx + 108},${590 - sh} ${sx + 96},${576 - sh} ${sx + 8},${576 - sh}`, { fill: i % 2 ? signs[i % signs.length] : shade(p.rail, 0.1) });
  }
  // wet street + neon reflections
  s += rect(-420, 600, 2120, 720, { fill: `url(#an-ground-${time})` });
  s += rect(-420, 600, 2120, 8, { fill: p.rail, opacity: 0.9 });
  if (weather === 'rain' || weather === 'storm' || time === 'night') {
    for (let i = 0; i < 14; i++) {
      const rx = 40 + hash(i * 7.3 + 4) * 1200;
      const ry = 636 + hash(i * 4.1 + 2) * 240;
      const col = i % 3 === 0 ? signs[i % signs.length] : p.window;
      const rw = 46 + hash(i * 2.9 + 1) * 80;
      s += ellipse(rx, ry, rw, 7 + hash(i + 3) * 6, { fill: col, opacity: 0.13 });
      s += ellipse(rx, ry, rw * 0.6, 3.5, { fill: col, opacity: 0.1 });
    }
  }
  // traffic light + overhead cables
  s += rect(636, 380, 8, 222, { fill: p.rail });
  s += rect(614, 352, 52, 22, { rx: 7, fill: p.rail });
  const tl = Math.floor(t / 2.6) % 2;
  s += circle(628, 363, 5.5, { fill: '#ff5a5a', opacity: tl === 0 ? 0.95 : 0.2 });
  s += circle(652, 363, 5.5, { fill: '#5cff9d', opacity: tl === 1 ? 0.95 : 0.2 });
  s += path('M -420 188 Q 300 250 740 196 Q 1120 150 1700 214', { fill: 'none', stroke: p.ink, 'stroke-width': 3, opacity: 0.6 });
  s += path('M -420 226 Q 380 292 820 232 Q 1180 190 1700 252', { fill: 'none', stroke: p.ink, 'stroke-width': 2.4, opacity: 0.45 });
  return s;
}

// ---------------------------------------------------------------- public API
export function drawBackdrop(opt) {
  const { setting = 'rooftop', time = 'dusk', weather = 'none', framing = 'medium', t = 0 } = opt;
  const p = getPalette(time);
  const o = { treeX: framing === 'two' ? 1186 : 1100 };
  switch (setting) {
    case 'hill': return hill(t, p, time, weather, o);
    case 'room': return room(t, p, time, weather, o);
    case 'street': return street(t, p, time, weather);
    case 'abstract': return abstractBg(t, p, time, o);
    case 'classroom': return classroom(t, p, time, weather);
    case 'train': return train(t, p, time, weather);
    case 'shrine': return shrine(t, p, time, weather);
    case 'seaside': return seaside(t, p, time, weather);
    case 'nightcity': return nightcity(t, p, time, weather);
    case 'rooftop':
    default: return rooftop(t, p, time, weather);
  }
}

export function weatherLayer(opt) {
  const { weather = 'none', time = 'dusk', setting = 'rooftop', t = 0, framing = 'medium' } = opt;
  if (weather === 'none') return '';
  const p = getPalette(time);
  const seedBase = weather === 'rain' ? 1 : weather === 'snow' ? 2 : 3;
  let s = '';
  if (weather === 'storm') {
    // dense wind-driven rain
    for (let i = 0; i < 150; i++) {
      const x0 = -260 + hash(i * 3.71 + 4) * 1820;
      const y0 = hash(i * 7.13 + 9) * 1140;
      const sp = 1250 + hash(i * 5.3 + 2) * 640;
      const y = ((y0 + t * sp) % 1160) - 200;
      const x = x0 + y * -0.42 + Math.sin(i) * 5;
      const len = 26 + hash(i * 2.9 + 4) * 44;
      s += line(x, y, x - len * 0.42, y + len, { stroke: p.cloud, 'stroke-width': f(1.5 + hash(i) * 1.7, 2), opacity: f(0.2 + hash(i + 3) * 0.3, 2), 'stroke-linecap': 'round' });
    }
    // fast gust streaks
    for (let i = 0; i < 14; i++) {
      const gx = (((t * (420 + hash(i) * 260) + i * 260) % 1800) + 1800) % 1800 - 260;
      const gy = 120 + hash(i * 4.3 + 2) * 480 + Math.sin(t * 2 + i) * 18;
      const gl = 90 + hash(i * 2.1) * 130;
      s += path(`M ${f(gx)} ${f(gy)} q ${f(gl * 0.5)} ${f(-12 - hash(i) * 8)} ${f(gl)} 0`, { fill: 'none', stroke: p.cloud, 'stroke-width': f(2.4 + hash(i) * 1.8, 2), opacity: 0.16, 'stroke-linecap': 'round' });
    }
    const groundSplash = !['room', 'classroom', 'train', 'abstract'].includes(setting);
    if (groundSplash && framing !== 'close') {
      for (let i = 0; i < 16; i++) {
        const sp2 = (t * (2.4 + hash(i) * 1.6) + hash(i * 3.3)) % 1;
        const sx = 60 + hash(i * 5.9 + 2) * 1160;
        const sy = 640 + hash(i * 8.1 + 4) * Math.min(190, 100 + 190 * (i / 16));
        s += ellipse(sx, sy, 9 + sp2 * 30, 2 + sp2 * 7, { fill: 'none', stroke: p.cloud, 'stroke-width': 2.2, opacity: f((1 - sp2) * 0.45, 2) });
      }
    }
    // deterministic lightning: a strike window every 3.1 s on most cycles
    const cycle = 3.1;
    const k = Math.floor(t / cycle);
    const ph = t - k * cycle;
    if (hash(k * 7.13 + 4.7) > 0.25 && ph < 0.34) {
      const fl = Math.pow(1 - ph / 0.34, 1.5) * (0.55 + 0.45 * Math.abs(Math.sin(ph * 46)));
      s += fullRect('#dce9ff', { opacity: f(clamp(fl * 0.48, 0, 0.58), 3) });
      if (ph < 0.22) {
        const bx = -120 + hash(k * 3.7 + 1.3) * 1480;
        const op = clamp((1 - ph / 0.22) * 1.2, 0, 0.95);
        let bxp = bx, byp = -160, d = `M ${f(bxp)} ${f(byp)}`;
        for (let j = 0; j < 7; j++) {
          bxp += (hash(k * 5.1 + j * 2.3 + 1) - 0.5) * 120 + 16;
          byp += 58 + hash(k * 3.3 + j * 1.7) * 46;
          d += ` L ${f(bxp)} ${f(byp)}`;
        }
        s += path(d, { fill: 'none', stroke: '#9fc4ff', 'stroke-width': 12, opacity: f(op * 0.3, 2), 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
        s += path(d, { fill: 'none', stroke: '#eaf3ff', 'stroke-width': 4.5, opacity: f(op, 2), 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
        s += circle(bx, -120, 78, { fill: '#dce9ff', opacity: f(op * 0.14, 2) });
      }
    }
    return s;
  }
  if (weather === 'rain') {
    const groundRain = !['room', 'classroom', 'train', 'abstract'].includes(setting);
    for (let i = 0; i < 100; i++) {
      const x0 = -240 + hash(i * 3.71 + seedBase) * 1780;
      const y0 = hash(i * 7.13 + 9) * 1100;
      const sp = 900 + hash(i * 5.3 + 2) * 520;
      const y = ((y0 + t * sp) % 1120) - 180;
      const x = x0 + (y * -0.22) + Math.sin(i) * 4;
      const len = 18 + hash(i * 2.9 + 4) * 30;
      s += line(x, y, x - len * 0.22, y + len, { stroke: p.cloud, 'stroke-width': f(1.1 + hash(i) * 1.3, 2), opacity: f(0.16 + hash(i + 3) * 0.26, 2), 'stroke-linecap': 'round' });
    }
    for (let i = 0; i < 22; i++) {
      const x0 = -260 + hash(i * 9.3 + 21) * 1820;
      const y0 = hash(i * 4.1 + 8) * 1200;
      const sp = 1250 + hash(i * 6.7 + 2) * 420;
      const y = ((y0 + t * sp) % 1200) - 200;
      const x = x0 - y * 0.24;
      const len = 40 + hash(i) * 34;
      s += line(x, y, x - len * 0.24, y + len, { stroke: p.cloud, 'stroke-width': f(2.6 + hash(i + 1) * 1.6, 2), opacity: 0.22, 'stroke-linecap': 'round' });
    }
    if (groundRain && framing !== 'close') {
      for (let i = 0; i < 12; i++) {
        const ph = (t * (2.2 + hash(i) * 1.4) + hash(i * 3.3)) % 1;
        const sx = 120 + hash(i * 5.9 + 2) * 1040;
        const sy = 650 + hash(i * 8.1 + 4) * Math.min(170, 90 + 170 * (i / 12));
        s += ellipse(sx, sy, 8 + ph * 26, 2 + ph * 6, { fill: 'none', stroke: p.cloud, 'stroke-width': 2, opacity: f((1 - ph) * 0.4, 2) });
      }
    }
  } else if (weather === 'snow') {
    for (let i = 0; i < 96; i++) {
      const x0 = -240 + hash(i * 5.17 + 3) * 1780;
      const y0 = hash(i * 3.31 + 7) * 1160;
      const sp = 38 + hash(i * 7.7 + 1) * 54;
      const y = ((y0 + t * sp) % 1160) - 200;
      const x = x0 + Math.sin(t * (0.5 + hash(i) * 0.7) + i * 1.3) * (10 + hash(i) * 20);
      const r = 1.4 + hash(i * 2.3 + 6) * 3.2;
      s += circle(x, y, r, { fill: '#ffffff', opacity: f(0.5 + hash(i) * 0.42, 2) });
    }
    for (let i = 0; i < 20; i++) {
      const x0 = -220 + hash(i * 8.9 + 11) * 1740;
      const sp = 60 + hash(i * 4.3) * 40;
      const y = ((hash(i * 2.1 + 9) * 1160 + t * sp) % 1160) - 200;
      const x = x0 + Math.sin(t * 0.6 + i * 1.9) * 24;
      s += circle(x, y, 4.5 + hash(i) * 3.4, { fill: '#ffffff', opacity: 0.3 });
    }
  } else if (weather === 'petals') {
    const petalCol = time === 'night' ? '#d9a0bd' : '#ffc2d4';
    for (let i = 0; i < 38; i++) {
      const x0 = -240 + hash(i * 4.13 + 5) * 1800;
      const sp = 46 + hash(i * 6.1 + 2) * 70;
      const y = ((hash(i * 3.7 + 8) * 1100 + t * sp) % 1100) - 180;
      const x = x0 + Math.sin(t * 0.8 + i * 1.1) * 26 - ((t * 20 + i * 40) % 180);
      const rot = t * (40 + hash(i) * 80) + i * 53;
      const sc = 0.6 + hash(i * 2.7 + 4) * 0.9;
      s += path('M 0 -7 C 7 -9 10 -2 5 3 C 0 6 -7 4 -7 -1 Z', { fill: petalCol, opacity: 0.82, transform: `translate(${f(x)} ${f(y)}) rotate(${f(rot, 1)}) scale(${f(sc, 2)})` });
    }
  }
  return s;
}

export function symbolPalette(time) {
  return getPalette(time);
}

export default drawBackdrop;
