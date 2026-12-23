// Layered far ridge + near tower skyline with roof furniture and lit window grids.
import { clamp, shade, mix, f, path, ellipse, circle, rect, line, hash, seededArray } from '../../../core/svg.js';

function towerRoof(kind, x, top, w, p, time) {
  const rail = p.rail;
  let s = '';
  if (kind === 0) {
    // stepped parapet + water tank on legs
    s += rect(x + w * 0.16, top - 10, w * 0.68, 10, { fill: shade(p.mid, -0.18) });
    const tx = x + w * 0.62, tw = Math.max(18, w * 0.24);
    s += rect(tx, top - 34, tw, 26, { rx: 4, fill: p.near });
    s += path(`M ${f(tx - 3)} ${f(top - 33)} L ${f(tx + tw / 2)} ${f(top - 46)} L ${f(tx + tw + 3)} ${f(top - 33)} Z`, { fill: p.rail });
    s += line(tx + 3, top - 9, tx + 3, top - 2, { stroke: rail, 'stroke-width': 2.5 }) + line(tx + tw - 3, top - 9, tx + tw - 3, top - 2, { stroke: rail, 'stroke-width': 2.5 });
  } else if (kind === 1) {
    // mast + crossbars + red beacon
    const ax = x + w * 0.5;
    s += line(ax, top, ax, top - 46, { stroke: rail, 'stroke-width': 3.2 });
    s += line(ax - 13, top - 36, ax + 13, top - 36, { stroke: rail, 'stroke-width': 2.5 });
    s += line(ax - 9, top - 25, ax + 9, top - 25, { stroke: rail, 'stroke-width': 2.2 });
    s += circle(ax, top - 48, 10, { fill: '#ff6e5e', opacity: 0.2 });
    s += circle(ax, top - 48, 3.4, { fill: '#ff7b6e', opacity: 0.9 });
  } else if (kind === 2) {
    // rooftop AC plant + vent pipe
    s += rect(x + 10, top - 16, w * 0.3, 16, { rx: 2, fill: p.mid });
    s += rect(x + 14, top - 12, w * 0.1, 8, { fill: p.near });
    s += rect(x + w * 0.72, top - 26, 5, 26, { fill: rail });
    s += path(`M ${f(x + w * 0.72 - 5)} ${f(top - 26)} L ${f(x + w * 0.72 + 5)} ${f(top - 26)}`, { stroke: rail, 'stroke-width': 4, 'stroke-linecap': 'round' });
  } else {
    // sloped roof + dormer
    s += path(`M ${f(x - 4)} ${f(top)} L ${f(x + w * 0.5)} ${f(top - 26)} L ${f(x + w + 4)} ${f(top)} Z`, { fill: shade(p.mid, -0.14) });
    s += path(`M ${f(x + 2)} ${f(top - 2)} L ${f(x + w * 0.5)} ${f(top - 23)}`, { stroke: p.rim, 'stroke-width': 2, opacity: 0.16 });
    s += rect(x + w * 0.36, top - 14, w * 0.2, 12, { fill: p.far, opacity: 0.8 });
  }
  // occasional window scan lines / balcony bands on body
  if (time !== 'day') s += rect(x + w * 0.38, top + 8, w * 0.24, 4, { fill: p.window, opacity: 0.18 });
  return s;
}

export function skyline(t, p, time, baseY) {
  let s = '';
  const far = seededArray(9101, 22, (r, i) => ({ x: -280 + i * 82 + r() * 26, w: 54 + r() * 52, h: 70 + r() * 140, roof: Math.floor(r() * 4), seed: i }));
  const near = seededArray(9202, 15, (r, i) => ({ x: -260 + i * 114 + r() * 34, w: 80 + r() * 64, h: 76 + r() * 166, roof: Math.floor(r() * 4), seed: i + 40 }));
  // far ridge: hazy, low contrast, simple silhouettes with roofline variation
  for (const b of far) {
    const top = baseY - b.h + 46;
    s += rect(b.x, top, b.w, b.h + 180, { fill: p.far, opacity: 0.62 });
    if (b.roof % 2 === 0) s += rect(b.x + b.w * 0.2, top - 9, b.w * 0.5, 9, { fill: p.far, opacity: 0.62 });
    else s += path(`M ${f(b.x)} ${f(top)} L ${f(b.x + b.w * 0.5)} ${f(top - 16)} L ${f(b.x + b.w)} ${f(top)} Z`, { fill: p.far, opacity: 0.62 });
    if (time !== 'day' && b.seed % 3 !== 0) {
      s += rect(b.x + b.w * 0.25, top + 14, 7, 6, { fill: p.window, opacity: 0.32 });
      s += rect(b.x + b.w * 0.6, top + 30, 7, 6, { fill: p.window, opacity: 0.24 });
    }
  }
  // mid haze band separating ridge from near towers
  s += rect(-420, baseY - 30, 2120, 150, { fill: `url(#an-haze-${time})`, opacity: 0.75 });
  // near towers: form shading, roof furniture, lit window grid
  for (let i = 0; i < near.length; i++) {
    const b = near[i];
    const top = baseY - b.h;
    // main body + cool shadow face (right third) + roof trim
    s += rect(b.x, top, b.w, b.h + 190, { fill: p.mid });
    s += rect(b.x + b.w * 0.68, top, b.w * 0.32, b.h + 190, { fill: mix(p.mid, p.ink, 0.28), opacity: 0.7 });
    s += rect(b.x, top, b.w, 5, { fill: p.rim, opacity: 0.18 });
    s += line(b.x + 1, top, b.x + 1, top + b.h + 160, { stroke: p.rim, 'stroke-width': 2, opacity: 0.12 });
    s += line(b.x + b.w * 0.16, top, b.x + b.w * 0.16, top + b.h + 160, { stroke: p.ink, 'stroke-width': 2, opacity: 0.16 });
    // floor ledges
    for (let fyy = top + 26; fyy < top + b.h + 40; fyy += 45) {
      s += line(b.x, fyy, b.x + b.w, fyy, { stroke: p.ink, 'stroke-width': 2, opacity: 0.14 });
    }
    s += towerRoof(b.roof, b.x, top, b.w, p, time);
    // window grid: framed recesses + warm/cool lit panes with tiny sill highlight
    const cols = 2, rows = Math.max(2, Math.min(5, Math.floor((b.h - 8) / 38)));
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const wx = b.x + 14 + c * (b.w * 0.44);
        const ww = Math.max(11, b.w * 0.2);
        const wy = top + 18 + r * ((b.h - 14) / rows);
        const wh = 13;
        const roll = hash(i * 13.7 + c * 5.1 + r * 3.3 + 0.7);
        s += rect(wx - 2, wy - 2, ww + 4, wh + 4, { fill: p.ink, opacity: 0.38 });
        if (roll > (time === 'day' ? 0.55 : 0.38)) {
          const flick = 0.58 + 0.36 * Math.sin(t * (0.5 + hash(i + r) * 1.1) + i + r * 2.1);
          const warm = hash(i * 3.1 + r * 7.9 + c) > 0.28;
          s += rect(wx, wy, ww, wh, { fill: warm ? p.window : p.rim, opacity: f(clamp(flick, 0.34, 0.95), 2) });
          s += rect(wx, wy, ww, 3.4, { fill: '#ffffff', opacity: 0.2 });
          if (warm && roll > 0.76) s += ellipse(wx + ww / 2, wy + wh / 2, ww * 1.4, wh * 1.6, { fill: `url(#an-windowglow-${time})`, opacity: 0.36 });
        } else {
          s += rect(wx, wy, ww, wh, { fill: shade(p.mid, -0.34), opacity: 0.9 });
          s += line(wx + ww * 0.2, wy + 2, wx + ww * 0.2, wy + wh - 2, { stroke: p.rim, 'stroke-width': 1.4, opacity: 0.14 });
        }
        s += line(wx - 3, wy + wh + 3, wx + ww + 3, wy + wh + 3, { stroke: p.rim, 'stroke-width': 1.8, opacity: 0.14 });
      }
    }
  }
  // low mist + warm street bloom at the base
  s += rect(-420, baseY + 12, 2120, 150, { fill: `url(#an-haze-${time})`, opacity: 0.5 });
  s += ellipse(640, baseY + 14, 760, 64, { fill: `url(#an-windowglow-${time})`, opacity: 0.2 });
  return s;
}
