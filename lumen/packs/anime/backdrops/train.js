// Train interior setting: scrolling window band, straps, bench seats and rain droplets.
import { mix, shade, f, path, ellipse, circle, rect, line, polygon, hash } from '../../../core/svg.js';
import { fullRect } from './shared.js';

export function train(t, p, time, weather) {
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
