// Weather overlay layer: storm lightning/rain, rain, snow and petals.
import { clamp, f, hash, path, ellipse, circle, line } from '../../../core/svg.js';
import { getPalette } from '../palette.js';
import { fullRect } from './shared.js';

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
