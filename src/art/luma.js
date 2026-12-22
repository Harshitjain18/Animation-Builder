// Luma — the fallen star-seed. Tiny, warm, alive.
import { TAU, clamp, lerp, f, circle, ellipse, path, line, g, rg, rgba, noise1, hash } from '../engine/core.js';
import { star4 } from './atmosphere.js';

export function drawLuma(opt = {}) {
  const {
    x = 0, y = 0, scale = 1, t = 0, glow = 1, face = true, tail = 0, tailAngle = 160,
    uid = 'luma', pulseSpeed = 2.6, orbit = 0, pale = 0,
  } = opt;
  const pulse = 0.88 + 0.12 * Math.sin(t * pulseSpeed);
  const rot = Math.sin(t * 0.9) * 8;
  const defs = [
    rg(`luma-halo-${uid}`, [[0, '#FFFBE8', 0.98], [0.18, '#FFE794', 0.8], [0.45, '#FFC24D', 0.34], [0.75, '#FF9B3D', 0.1], [1, '#FF9B3D', 0]]),
    rg(`luma-core-${uid}`, [[0, '#FFFFFF'], [0.55, '#FFF2BC'], [1, '#FFCF63']], { cx: '42%', cy: '40%', r: '65%' }),
    rg(`luma-cyan-${uid}`, [[0, '#F4FDFF', 0.95], [0.25, '#9CEEFF', 0.62], [0.55, '#5F8CFF', 0.22], [1, '#5F8CFF', 0]]),
  ];

  let trail = '';
  if (tail > 0.01) {
    const ta = (tailAngle * Math.PI) / 180;
    for (let i = 0; i < 9; i++) {
      const u = (i + 1) / 9;
      const dist = u * 115 * tail * (0.8 + 0.3 * Math.sin(t * 5 + i));
      const px = Math.cos(ta) * dist + Math.sin(t * 6 + i * 1.3) * 8 * u;
      const py = -Math.sin(ta) * dist + Math.cos(t * 4.7 + i * 0.9) * 7 * u;
      const sz = (1 - u * 0.7) * 5.2;
      trail += star4(px, py, sz, t * 90 + i * 40, i % 2 ? '#FFE38A' : '#FFF7D8', (1 - u) * 0.65 * tail, false);
      trail += circle(px, py, sz * 1.6, { fill: '#FFD36B', opacity: 0.16 * (1 - u) * tail });
    }
  }

  // orbiting sparkle ring (drawn when orbit > 0)
  let ring = '';
  if (orbit > 0.01) {
    for (let i = 0; i < 8; i++) {
      const a = t * 1.3 + (i / 8) * TAU;
      const r = 46 + 8 * Math.sin(t * 2 + i);
      const sx = Math.cos(a) * r * orbit;
      const sy = Math.sin(a) * r * 0.55 * orbit;
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 3 + i * 1.7));
      ring += circle(sx, sy, 2.4 + tw * 1.8, { fill: i % 2 ? '#FFE9A8' : '#FFFFFF', opacity: f(0.55 * tw * orbit, 3) });
    }
  }

  const rays = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + rot * 0.4;
    const r1 = 23 + 3 * Math.sin(t * 3 + i);
    const r2 = 40 + 9 * Math.sin(t * 4 + i * 1.9);
    rays.push(line(Math.cos(a) * r1, Math.sin(a) * r1, Math.cos(a) * r2, Math.sin(a) * r2, {
      stroke: i % 2 ? '#FFF3C4' : '#FFE38A', 'stroke-width': i % 2 ? 2.2 : 3.2, 'stroke-linecap': 'round',
      opacity: f(0.42 + 0.3 * Math.sin(t * 5 + i), 3),
    }));
  }

  const body = g(`rotate(${f(rot)} 0 0)`,
    star4(0, 0, 33 * pulse, 0, '#FFE173', 0.96, false) +
    star4(0, 0, 21 * pulse, 45, '#FFF6D2', 0.95, false) +
    circle(0, 0, 14.5 * pulse, { fill: `url(#luma-core-${uid})` }) +
    (face ? g('translate(0 1.5)',
      circle(-4.6, 0, 1.5, { fill: '#8B5A22' }) + circle(4.6, 0, 1.5, { fill: '#8B5A22' }) +
      path('M -3.2,4.2 Q 0,7.2 3.2,4.2', { fill: 'none', stroke: '#8B5A22', 'stroke-width': 1.5, 'stroke-linecap': 'round' })
    ) : '')
  );

  const halo = circle(0, 0, 92 * (0.92 + 0.1 * Math.sin(t * pulseSpeed)), { fill: `url(#${pale ? `luma-cyan-${uid}` : `luma-halo-${uid}`})`, opacity: f(clamp(glow), 3) });
  const inner = halo + circle(0, 0, 36, { fill: `url(#${pale ? `luma-cyan-${uid}` : `luma-halo-${uid}`})`, opacity: f(clamp(glow * 0.85), 3) }) + rays.join('') + trail + body + ring;

  return `<defs>${defs.join('')}</defs>` + g(`translate(${f(x)} ${f(y)}) scale(${f(scale, 4)})`, inner);
}
