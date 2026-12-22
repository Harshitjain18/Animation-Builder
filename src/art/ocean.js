// Ocean, waves, cliffs and the lighthouse headland.
import {
  W, H, TAU, clamp, lerp, remap, smoothstep, f, circle, ellipse, rect, path, line, polygon, g, lg, rg, clipPath, txy, noise1, hash, seededArray, mulberry32,
} from '../engine/core.js';

// closed wave band path
export function waveBandPath(t, { y = 700, amp = 20, freq = 0.007, speed = 1.2, phase = 0, x0 = -100, x1 = W + 100, bottom = H + 300, step = 36, fn = null }) {
  let top = '';
  for (let x = x0; x <= x1 + 0.1; x += step) {
    const yy = y + Math.sin(x * freq + t * speed + phase) * amp + Math.sin(x * freq * 0.43 - t * speed * 0.62 + phase * 1.9 + 1.1) * amp * 0.42 + (fn ? fn(x) : 0);
    top += `${x === x0 ? 'M' : 'L'} ${f(x)} ${f(yy)} `;
  }
  return `${top}L ${f(x1)} ${f(bottom)} L ${f(x0)} ${f(bottom)} Z`;
}

export function waveCrestPath(t, { y = 700, amp = 20, freq = 0.007, speed = 1.2, phase = 0, x0 = -100, x1 = W + 100, step = 30, fn = null }) {
  let top = '';
  for (let x = x0; x <= x1 + 0.1; x += step) {
    const yy = y + Math.sin(x * freq + t * speed + phase) * amp + Math.sin(x * freq * 0.43 - t * speed * 0.62 + phase * 1.9 + 1.1) * amp * 0.42 + (fn ? fn(x) : 0);
    top += `${x === x0 ? 'M' : 'L'} ${f(x)} ${f(yy)} `;
  }
  return top;
}

const FOAM_DEFS = seededArray(9041, 90, (r, i) => ({
  u: r(), layer: Math.floor(r() * 4), len: 14 + r() * 46, th: 1.8 + r() * 3.2, ph: r() * TAU, sp: 0.4 + r() * 0.8,
}));

export function stormSea({ t = 0, horizon = 610, intensity = 0.8, lit = 0, flash = 0, glowX = null, yShift = 0, uid = 'sea' }) {
  const hz = horizon + yShift;
  let s = '';
  // horizon haze
  s += rect(-50, hz - 14, W + 100, 36, { fill: '#39527a', opacity: 0.35, filter: 'url(#blur-soft)' });
  // bands from far to near
  const bands = [
    { dy: 4, amp: 7, freq: 0.0085, speed: 0.5, fill: '#1d3a5c', hi: '#6fa3c4', hiOp: 0.28 },
    { dy: 38, amp: 11, freq: 0.008, speed: 0.7, fill: '#163151', hi: '#6da5c6', hiOp: 0.25 },
    { dy: 84, amp: 16, freq: 0.0072, speed: 0.9, fill: '#112944', hi: '#7cb5d4', hiOp: 0.24 },
    { dy: 142, amp: 21, freq: 0.0065, speed: 1.05, fill: '#0d223c', hi: '#86c0dc', hiOp: 0.24 },
    { dy: 210, amp: 26, freq: 0.006, speed: 1.2, fill: '#0a1c33', hi: '#8fc8e4', hiOp: 0.22 },
    { dy: 292, amp: 32, freq: 0.0055, speed: 1.35, fill: '#08172b', hi: '#96d0eb', hiOp: 0.2 },
    { dy: 390, amp: 36, freq: 0.005, speed: 1.5, fill: '#061322', hi: '#a0d8f2', hiOp: 0.16 },
  ];
  const ampK = 0.65 + intensity * 0.55;
  bands.forEach((b, i) => {
    const opt = {
      y: hz + b.dy, amp: b.amp * ampK, freq: b.freq, speed: b.speed, phase: i * 1.31, step: 40,
      fn: i > 2 ? (x) => Math.sin(x * 0.0021 + i * 2 + t * 0.35) * (4 + i * 2) : null,
    };
    s += path(waveBandPath(t, opt), { fill: b.fill });
    s += path(waveCrestPath(t, { ...opt, step: 26 }), { fill: 'none', stroke: b.hi, 'stroke-width': i < 3 ? 2 : 2.8 + i * 0.3, 'stroke-linecap': 'round', opacity: f(b.hiOp * (0.75 + 0.25 * Math.sin(t * b.speed + i)), 3) });
    // inner shadow wave line a bit below crest
    const opt2 = { ...opt, y: opt.y + b.amp * 0.85, phase: opt.phase + 2.1 };
    s += path(waveCrestPath(t, { ...opt2, step: 40 }), { fill: 'none', stroke: '#030b17', 'stroke-width': 3, opacity: 0.22 });
  });
  // foam flecks on mid/near bands
  for (const fd of FOAM_DEFS) {
    const b = bands[3 + fd.layer];
    const yy = hz + b.dy + 14 + fd.u * 70;
    const xx = ((fd.u * 2330 + Math.sin(t * fd.sp + fd.ph) * 80 + t * 8) % (W + 200)) - 100;
    const waveY = yy + Math.sin(xx * b.freq + t * b.speed + fd.layer * 1.3) * b.amp * ampK * 0.8;
    const op = 0.1 + 0.28 * Math.abs(Math.sin(t * fd.sp * 1.4 + fd.ph)) * (0.4 + intensity * 0.6);
    s += ellipse(xx, waveY, fd.len * (0.6 + 0.4 * Math.sin(t * 0.7 + fd.ph)), fd.th, { fill: '#d6efff', opacity: f(op, 3) });
  }
  // lightning reflection shimmer
  if (flash > 0.02) {
    s += rect(-20, hz - 30, W + 40, 620, { fill: '#9dbcff', opacity: f(flash * 0.16, 3), style: 'mix-blend-mode:screen' });
  }
  // beacon glow reflections on water
  if (lit > 0.02 && glowX !== null) {
    for (let i = 0; i < 16; i++) {
      const yy = hz + 14 + i * 23 + Math.sin(t * 1.9 + i * 1.7) * 5;
      const ww = (50 + i * 20) * (0.55 + 0.45 * Math.sin(t * 2.2 + i * 1.1));
      const xx = glowX + Math.sin(t * 1.1 + i * 0.9) * (16 + i * 6);
      s += ellipse(xx, yy, ww * 0.6, 3.2 + i * 0.14, { fill: i < 7 ? '#ffe6a0' : '#ffd27a', opacity: f(lit * (0.55 - i * 0.026), 3) });
    }
  }
  return s;
}

export function calmSea({ t = 0, horizon = 700, sunX = 1220, sunGlow = 1, warm = 1, whaleShadow = 0, uid = 'calm' }) {
  const hz = horizon;
  const bands = [
    { dy: 2, amp: 3, freq: 0.006, speed: 0.35, fill: 'url(#sea-dawn-a)', top: '#ffe6ba', hiOp: 0.65 },
    { dy: 34, amp: 5, freq: 0.0055, speed: 0.45, fill: 'url(#sea-dawn-b)', top: '#ffd09c', hiOp: 0.5 },
    { dy: 86, amp: 8, freq: 0.005, speed: 0.55, fill: 'url(#sea-dawn-c)', top: '#f4a999', hiOp: 0.42 },
    { dy: 152, amp: 11, freq: 0.0046, speed: 0.65, fill: 'url(#sea-dawn-d)', top: '#b28bb9', hiOp: 0.35 },
    { dy: 236, amp: 14, freq: 0.0042, speed: 0.75, fill: 'url(#sea-dawn-e)', top: '#8f82c2', hiOp: 0.3 },
    { dy: 336, amp: 17, freq: 0.0038, speed: 0.85, fill: 'url(#sea-dawn-f)', top: '#7d83c4', hiOp: 0.24 },
  ];
  const defs = [
    lg('sea-dawn-a', [[0, '#ffdca6'], [1, '#f5a98d']]),
    lg('sea-dawn-b', [[0, '#f6ad94'], [1, '#d07f9d']]),
    lg('sea-dawn-c', [[0, '#d389a9'], [1, '#a676b4']]),
    lg('sea-dawn-d', [[0, '#a67cba'], [1, '#736fbd']]),
    lg('sea-dawn-e', [[0, '#6e74bf'], [1, '#4357a3']]),
    lg('sea-dawn-f', [[0, '#3f58a0'], [1, '#223a7d']]),
  ];
  let s = `<defs>${defs.join('')}</defs>`;
  // haze glow on horizon
  s += rect(-50, hz - 26, W + 100, 64, { fill: '#ffd9a0', opacity: f(0.35 * sunGlow, 3), filter: 'url(#blur-soft)' });
  // sun reflection column (under the bands' highlights, above fills? draw highlights later)
  bands.forEach((b, i) => {
    const opt = { y: hz + b.dy, amp: b.amp, freq: b.freq, speed: b.speed, phase: i * 0.8, step: 44 };
    s += path(waveBandPath(t, opt), { fill: b.fill });
    s += path(waveCrestPath(t, { ...opt, step: 30 }), { fill: 'none', stroke: b.top, 'stroke-width': i < 2 ? 2 : 2.6, 'stroke-linecap': 'round', opacity: f(b.hiOp * (0.7 + 0.3 * Math.sin(t * b.speed * 2 + i)), 3) });
    // darker trough accent
    s += path(waveCrestPath(t, { ...opt, y: opt.y + b.amp * 1.5, phase: opt.phase + 2.3, step: 44 }), { fill: 'none', stroke: '#2a2f7a', 'stroke-width': 3 + i * 0.4, opacity: 0.16 });
  });
  // golden sun road
  const road = g('',
    ellipse(sunX, hz + 4, 230, 18, { fill: '#fff1c2', opacity: f(0.6 * sunGlow, 3), filter: 'url(#blur-tiny)' }) +
    ellipse(sunX, hz + 10, 120, 16, { fill: '#fffbe8', opacity: f(0.8 * sunGlow, 3) })
  );
  s += road;
  for (let i = 0; i < 26; i++) {
    const u = i / 25;
    const yy = hz + 30 + Math.pow(u, 1.45) * 370;
    const spread = 90 + u * 360;
    const ww = (26 + u * 120) * (0.5 + 0.5 * Math.sin(t * 1.3 + i * 1.9));
    const xx = sunX + Math.sin(t * 0.75 + i * 1.7) * (10 + u * 30) + Math.sin(i * 2.4) * spread * 0.22;
    s += rect(xx - ww / 2, yy, ww, 3 + u * 4.5, { rx: 2, fill: i % 3 === 0 ? '#fffbe6' : '#ffe3a0', opacity: f((0.72 - u * 0.42) * sunGlow * (0.7 + 0.3 * Math.sin(t * 1.9 + i)), 3) });
  }
  // soft whale shadow on the sea (for finale scale)
  if (whaleShadow > 0.01) {
    s += ellipse(1330, hz + 118, 210, 20, { fill: '#343c8c', opacity: f(whaleShadow * 0.32, 3), filter: 'url(#blur-soft)' });
  }
  return s;
}

// Storm headland with the lighthouse plateau, cottage and crashing surf.
export function stormCliff({ t = 0, flash = 0, uid = 'cliff' }) {
  const base = '#111c30';
  const body = 'M 930,1100 C 990,1020 1050,930 1092,850 C 1120,790 1136,726 1190,686 C 1244,648 1320,634 1396,622 C 1452,612 1512,606 1572,602 L 1742,598 C 1806,588 1868,572 1950,578 L 1950,1100 Z';
  let s = '';
  // back rock face (lighter, cool)
  s += path(body, { fill: base });
  // lit planes / facets
  s += path('M 1190,686 C 1244,648 1320,634 1396,622 C 1452,612 1512,606 1572,602 L 1602,650 L 1490,720 L 1360,760 L 1240,820 L 1150,760 Z', { fill: '#1b2c47', opacity: 0.9 });
  s += path('M 1150,770 L 1240,820 L 1300,920 L 1210,1010 L 1110,950 L 1092,850 Z', { fill: '#1a2a43', opacity: 0.8 });
  s += path('M 1602,650 L 1700,620 L 1800,650 L 1860,770 L 1740,860 L 1620,800 L 1520,720 Z', { fill: '#17263f', opacity: 0.85 });
  s += path('M 1360,760 L 1490,720 L 1520,860 L 1420,1000 L 1300,920 Z', { fill: '#0e182b', opacity: 0.8 });
  s += path('M 1620,800 L 1740,860 L 1810,1010 L 1680,1080 L 1560,980 L 1520,860 Z', { fill: '#0c1527', opacity: 0.9 });
  s += path('M 1490,720 L 1602,650 L 1700,620 L 1800,650', { fill: 'none', stroke: '#5d7fa8', 'stroke-width': 3.5, opacity: 0.35 });
  s += path('M 1240,820 L 1360,760 L 1490,720', { fill: 'none', stroke: '#6b8fb8', 'stroke-width': 3, opacity: 0.3 });
  s += path('M 1300,920 L 1420,1000 L 1560,980', { fill: 'none', stroke: '#496790', 'stroke-width': 3, opacity: 0.25 });
  // crag cracks
  s += path('M 1190,686 L 1226,760 L 1180,830 L 1210,900 M 1400,630 L 1380,700 L 1430,760 M 1560,620 L 1580,710 L 1550,780 M 1700,610 L 1740,690 L 1700,760 M 1340,840 L 1380,930 L 1340,1010', {
    fill: 'none', stroke: '#060d1c', 'stroke-width': 4, 'stroke-linecap': 'round', opacity: 0.45,
  });
  // top grass / turf
  s += path('M 1400,620 C 1460,610 1520,604 1572,600 L 1742,597 C 1806,587 1868,571 1950,577 L 1950,594 C 1870,588 1810,604 1744,613 L 1572,616 C 1522,619 1462,624 1408,634 Z', { fill: '#213947' });
  // grass tufts
  const tufts = [[1436, 620], [1502, 609], [1556, 604], [1762, 600], [1800, 592], [1850, 584], [1904, 580], [1478, 614]];
  for (const [gx, gy] of tufts) {
    const sway = Math.sin(t * 2.2 + gx * 0.1) * 5;
    s += path(`M ${gx},${gy} q 4,-14 ${f(8 + sway)},-21 M ${gx + 6},${gy} q 7,-11 ${f(14 + sway)},-16 M ${gx - 5},${gy + 1} q -3,-11 ${f(-8 + sway)},-17`, {
      fill: 'none', stroke: '#335868', 'stroke-width': 3.2, 'stroke-linecap': 'round',
    });
  }
  // cottage tucked left of tower
  s += g('translate(1452 612)',
    rect(-60, -50, 118, 52, { fill: '#3a3e52' }) +
    path('M -72,-48 L -2,-96 L 68,-48 Z', { fill: '#2a2d47' }) +
    path('M -72,-48 L -2,-96 L 68,-48', { fill: 'none', stroke: '#5c6488', 'stroke-width': 3, opacity: 0.45 }) +
    rect(-26, -34, 26, 24, { rx: 2, fill: '#ffcf74' }) +
    line(-13, -34, -13, -10, { stroke: '#4c3a2e', 'stroke-width': 2.5 }) +
    line(-26, -22, 0, -22, { stroke: '#4c3a2e', 'stroke-width': 2.5 }) +
    rect(16, -40, 12, 42, { rx: 6, fill: '#1a2238' }) +
    rect(40, -72, 16, 34, { fill: '#363a50' }) +
    path('M 38,-74 L 48,-82 L 58,-74 Z', { fill: '#252842' })
  );
  // rocks at surf line
  s += path('M 1000,950 C 1030,916 1080,906 1118,930 C 1140,946 1150,978 1142,1010 L 1010,1030 Z', { fill: '#0d1729' });
  s += path('M 1040,1010 C 1080,990 1130,996 1166,1020 L 1160,1060 L 1020,1060 Z', { fill: '#0a1324' });
  // crashing surf at base
  for (let i = 0; i < 3; i++) {
    const u = (t * (0.28 + i * 0.05) + i * 0.37) % 1;
    const grow = Math.sin(Math.PI * Math.pow(u, 0.8));
    const cx = 1090 + i * 66;
    const cy = 910 + i * 52;
    s += path(`M ${cx - 60 - i * 14},${cy + 10} C ${cx - 36 - i * 10},${f(cy - 20 - grow * 44)} ${cx + 24 + i * 10},${f(cy - 26 - grow * 50)} ${cx + 64 + i * 14},${f(cy + 8)} C ${cx + 28},${f(cy + 22)} ${cx - 24},${f(cy + 22)} ${cx - 60 - i * 14},${cy + 10} Z`, {
      fill: '#d8eeff', opacity: f(0.2 + grow * 0.42, 3),
    });
    // spray droplets
    for (let k = 0; k < 5; k++) {
      const h1 = hash(i * 31 + k * 7 + 3);
      const px = cx - 50 + h1 * 110 + Math.sin(t * 2 + k) * 8;
      const py = cy - grow * (26 + h1 * 38) - k * 2;
      s += circle(px, py, 2 + h1 * 2.5, { fill: '#e3f3ff', opacity: f(grow * 0.6, 3) });
    }
  }
  // wet sheen
  s += ellipse(1078, 1000, 150, 28, { fill: '#7eb8dd', opacity: 0.12, filter: 'url(#blur-soft)' });
  if (flash > 0.02) {
    s += path(body, { fill: '#9ab8ff', opacity: f(flash * 0.14, 3), style: 'mix-blend-mode:screen' });
  }
  return s;
}

// A pair of distant sea stacks for depth in wide ocean shots.
export function seaStacks({ t = 0, horizon = 610, x = 360, scale = 1, opacity = 1, flash = 0 }) {
  const inner = g('translate(0 0)',
    path('M -70,420 L -50,160 C -46,86 -22,40 4,8 C 24,46 40,96 46,170 L 64,420 Z', { fill: '#0c1a2f' }) +
    path('M -12,30 C 2,64 14,116 18,182 L 36,418 L 64,418 L 46,170 C 40,96 24,46 4,8 Z', { fill: '#081323', opacity: 0.8 }) +
    path('M -44,190 C -28,140 -10,102 4,76', { fill: 'none', stroke: '#3c5b7d', 'stroke-width': 4, 'stroke-linecap': 'round', opacity: 0.4 }) +
    // foam ring
    ellipse(0, 420, 92, 15, { fill: '#d7efff', opacity: 0.35 + 0.15 * Math.sin(t * 2.1) }) +
    ellipse(-22, 414, 46, 8, { fill: '#ffffff', opacity: 0.24 + 0.12 * Math.sin(t * 2.8 + 1) })
  );
  return g(`translate(${f(x)} ${f(horizon - 420 * scale)}) scale(${f(scale, 4)})`, inner, { opacity: f(opacity, 3) });
}
