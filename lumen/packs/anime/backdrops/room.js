// Interior room setting: window view, curtains, bookshelf, desk lamp and dust motes.
import { mix, shade, f, path, ellipse, circle, rect, line, polygon, hash } from '../../../core/svg.js';
import { fullRect } from './shared.js';
import { starField, cloudShape } from './sky.js';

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

export function room(t, p, time, weather, opt = {}) {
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
