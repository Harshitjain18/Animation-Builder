// Shrine foliage mass and stone lantern props.
import { mix, shade, f, path, ellipse, circle, rect, line, hash } from '../../../../core/svg.js';

export function forestMass(p, cx, cy, rx, ry, seed, time) {
  let s = ellipse(cx, cy + ry * 0.08, rx * 1.02, ry * 0.94, { fill: shade(p.foliage, -0.26) });
  // trunk silhouettes
  for (let k = 0; k < 3; k++) {
    const tx = cx - rx * 0.45 + k * rx * 0.46 + (hash(seed * 5.1 + k) - 0.5) * 26;
    const tw = 15 + hash(seed * 2.3 + k) * 9;
    s += path(`M ${f(tx - tw)} ${f(cy + ry * 0.95)} C ${f(tx - tw * 0.7)} ${f(cy + ry * 0.4)} ${f(tx - tw * 0.5)} ${f(cy)} ${f(tx - tw * 0.3)} ${f(cy - ry * 0.4)} L ${f(tx + tw * 0.3)} ${f(cy - ry * 0.4)} C ${f(tx + tw * 0.5)} ${f(cy)} ${f(tx + tw * 0.7)} ${f(cy + ry * 0.4)} ${f(tx + tw)} ${f(cy + ry * 0.95)} Z`, { fill: mix(p.ink, p.foliage, 0.28) });
  }
  // leaf puffs
  for (let i = 0; i < 16; i++) {
    const u = (hash(seed * 7.13 + i * 3.71) - 0.5) * 1.45;
    const v = (hash(seed * 3.37 + i * 5.93) - 0.5) * 1.2;
    const px = cx + u * rx, py = cy + v * ry;
    const r = (0.22 + hash(seed * 2.17 + i * 1.9) * 0.18) * rx;
    const col = i % 5 === 0 ? mix(p.foliage, p.hillFar, 0.26) : i % 5 === 1 ? shade(p.foliage, -0.2) : p.foliage;
    s += ellipse(px, py, r, r * 0.8, { fill: col });
  }
  // top-right lit puffs + rim crescents
  for (let i = 0; i < 6; i++) {
    const a = -0.9 + i * 0.36;
    const px = cx + Math.cos(a) * rx * 0.68 - rx * 0.08;
    const py = cy + Math.sin(a) * ry * 0.62 - ry * 0.02;
    const r = rx * (0.16 + (i % 3) * 0.05);
    s += ellipse(px, py, r, r * 0.72, { fill: mix(p.foliage, p.hillFar, 0.34), opacity: 0.78 });
    s += path(`M ${f(px - r * 0.1)} ${f(py - r * 0.62)} C ${f(px + r * 0.5)} ${f(py - r * 0.56)} ${f(px + r * 0.86)} ${f(py - r * 0.12)} ${f(px + r * 0.9)} ${f(py + r * 0.2)}`, { fill: 'none', stroke: p.rim, 'stroke-width': 2.6, opacity: time === 'night' ? 0.26 : 0.2, 'stroke-linecap': 'round' });
  }
  return s;
}

export function shrineLantern(p, x, baseY, time, scale = 1) {
  let s = `<g transform="translate(${x} ${baseY}) scale(${scale})">`;
  s += ellipse(0, 4, 50, 11, { fill: p.ink, opacity: 0.42 });
  s += path('M -38 0 L 38 0 L 31 -14 L -31 -14 Z', { fill: p.stoneShade });
  s += rect(-24, -28, 48, 14, { rx: 3, fill: p.stone });
  s += path('M -15 -28 L 15 -28 L 11 -92 L -11 -92 Z', { fill: p.stone });
  s += path('M 2 -28 L 15 -28 L 11 -92 L 3 -92 Z', { fill: p.stoneShade, opacity: 0.76 });
  s += line(-7, -34, -6, -86, { stroke: p.rim, 'stroke-width': 2.4, opacity: 0.24 });
  s += rect(-28, -106, 56, 16, { rx: 4, fill: p.stone });
  s += rect(-28, -96, 56, 6, { rx: 2, fill: p.stoneShade, opacity: 0.82 });
  s += rect(-23, -154, 46, 46, { rx: 3, fill: p.stoneShade });
  s += rect(-15, -146, 30, 30, { rx: 2, fill: p.window, opacity: time === 'day' ? 0.45 : 0.96 });
  s += rect(-15, -146, 30, 9, { fill: p.sunGlow, opacity: 0.5 });
  s += line(0, -144, 0, -118, { stroke: p.stoneShade, 'stroke-width': 2.8, opacity: 0.85 });
  s += line(-14, -131, 14, -131, { stroke: p.stoneShade, 'stroke-width': 2.4, opacity: 0.7 });
  s += rect(-17, -148, 34, 34, { rx: 2, fill: 'none', stroke: p.stone, 'stroke-width': 3 });
  s += path('M -42 -152 C -31 -174 -14 -184 0 -186 C 14 -184 31 -174 42 -152 C 25 -161 -25 -161 -42 -152 Z', { fill: p.stone });
  s += path('M -42 -152 C -25 -161 25 -161 42 -152 L 39 -145 C 23 -154 -23 -154 -39 -145 Z', { fill: p.stoneShade, opacity: 0.85 });
  s += path('M -34 -160 C -18 -170 4 -174 18 -170', { fill: 'none', stroke: p.rim, 'stroke-width': 2.4, opacity: 0.24, 'stroke-linecap': 'round' });
  s += circle(0, -188, 7, { fill: p.stone });
  const gl = time === 'day' ? 0.24 : 0.86;
  s += ellipse(0, -128, 86, 82, { fill: `url(#an-windowglow-${time})`, opacity: gl * 0.8 });
  s += ellipse(0, -128, 38, 30, { fill: p.window, opacity: 0.36 });
  s += '</g>';
  return s;
}
