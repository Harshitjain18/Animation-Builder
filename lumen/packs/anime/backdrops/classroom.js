// Classroom setting: window wall, chalkboard, desks, clock and dust motes.
import { mix, shade, f, path, ellipse, circle, rect, line, polygon, hash } from '../../../core/svg.js';
import { fullRect } from './shared.js';

export function classroom(t, p, time, weather) {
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
