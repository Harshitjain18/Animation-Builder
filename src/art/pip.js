// Pip — a hovering maintenance robot with a single expressive lens eye.
// Origin is the centre of the body (~170 units tall including antenna/thruster).
// armL / armR are raw SVG rotations around each shoulder; positive swings toward screen-left.
import { TAU, clamp, lerp, f, circle, ellipse, rect, path, line, g, lg, rg, txy, noise1 } from '../engine/core.js';

export const PIP = {
  shell: '#E8F0F6',
  shellMid: '#BCCEDD',
  shellDark: '#8FA6BA',
  ink: '#14263B',
  ink2: '#223B57',
  cyan: '#67EAFF',
  cyanDeep: '#2D9CFF',
  orange: '#FF9848',
};

function pipEye(eye, look, t, open = 1, charge = 0, uid = 'p') {
  const lx = (look?.x ?? 0) * 6;
  const ly = (look?.y ?? 0) * 5;
  const pulse = 0.88 + 0.12 * Math.sin(t * 4.2);
  let s = '';
  if (eye === 'happy') {
    s += path('M -19,-20 Q 0,-44 19,-20', { fill: 'none', stroke: PIP.cyan, 'stroke-width': 8, 'stroke-linecap': 'round' });
    s += path('M -19,-20 Q 0,-44 19,-20', { fill: 'none', stroke: PIP.cyan, 'stroke-width': 16, 'stroke-linecap': 'round', opacity: 0.32, filter: 'url(#blur-tiny)' });
    s += circle(0, -23, 30, { fill: `url(#pip-glow-${uid})`, opacity: 0.4 });
    return s;
  }
  if (eye === 'happySoft') {
    s += path('M -16,-19 Q 0,-34 16,-19', { fill: 'none', stroke: PIP.cyan, 'stroke-width': 7, 'stroke-linecap': 'round' });
    s += circle(0, -22, 24, { fill: `url(#pip-glow-${uid})`, opacity: 0.32 });
    return s;
  }
  if (eye === 'blink') {
    s += path('M -17,-21 Q 0,-14 17,-21', { fill: 'none', stroke: PIP.cyan, 'stroke-width': 6.5, 'stroke-linecap': 'round' });
    s += circle(0, -21, 22, { fill: `url(#pip-glow-${uid})`, opacity: 0.25 });
    return s;
  }
  if (eye === 'scan') {
    const sx = Math.sin(t * 2.3) * 14;
    s += ellipse(0, -22, 20, 5.5, { fill: PIP.cyan });
    s += circle(sx, -22 + Math.sin(t * 4.0) * 1.5, 4, { fill: '#ffffff' });
    s += line(sx - 20, -22, sx + 20, -22, { stroke: '#B7F7FF', 'stroke-width': 2, opacity: 0.8 });
    s += circle(0, -22, 28, { fill: `url(#pip-glow-${uid})`, opacity: 0.32 });
    return s;
  }
  const wide = eye === 'wide' || eye === 'surprised';
  const squint = eye === 'squint' || eye === 'determined';
  const R = wide ? 21 : squint ? 15 : 17.5;
  const ry = squint ? 12 : R * (0.5 + 0.5 * open);
  s += circle(0, -22, R + 11, { fill: `url(#pip-glow-${uid})`, opacity: f(0.48 + charge * 0.35, 3) });
  s += ellipse(0, -22, R, ry, { fill: `url(#pip-lens-${uid})` });
  s += ellipse(0, -22, R, ry, { fill: 'none', stroke: '#B6F7FF', 'stroke-width': 2.2, opacity: 0.75 });
  // inner aperture ring
  s += ellipse(0, -22, R * 0.56, ry * 0.56, { fill: 'none', stroke: '#0D355E', 'stroke-width': 2, opacity: 0.55 });
  // pupil
  s += ellipse(lx, -22 + ly, wide ? 5.6 : 6.4, Math.min(ry * 0.72, wide ? 6.6 : 7), { fill: '#06203B' });
  // highlights
  s += circle(lx - R * 0.32, -22 + ly - ry * 0.32, R * 0.19, { fill: '#FFFFFF', opacity: 0.95 });
  s += circle(lx + R * 0.3, -22 + ly + ry * 0.3, R * 0.09, { fill: '#DFFBFF', opacity: 0.85 });
  if (squint) {
    // lowered eyelid wedge for determination
    s += path(`M ${-R - 3},${-22 - ry - 2} L ${R + 3},${-22 - ry - 2} L ${R + 3},${-22 - ry + 10} Q 0,${-22 - ry - 1} ${-R - 3},${-22 - ry + 10} Z`, { fill: '#0E1E33' });
  }
  // scanline glint drifting across the lens
  const gl = ((t * 0.5) % 1) * 2 - 1;
  s += line(-R * 0.8, -22 + gl * ry * 0.8, R * 0.8, -22 + gl * ry * 0.8, { stroke: '#CFFBFF', 'stroke-width': 1.4, opacity: 0.18 });
  return s;
}

export function drawPip(opt = {}) {
  const {
    x = 0, y = 0, scale = 1, t = 0, tilt = 0, armL = 28, armR = -28,
    eye = 'normal', look = { x: 0, y: 0 }, bob = null, uid = 'p', charge = 0,
    thruster = 1, flip = false, dim = 0, eyeOpen = 1, shadow = 0,
  } = opt;
  const useBob = bob === null ? Math.sin(t * 2.3 + 0.5) * 6.5 : bob;
  const flame = 0.72 + 0.28 * Math.sin(t * 17) + 0.1 * noise1(t * 23);
  const fl2 = 0.7 + 0.3 * Math.sin(t * 13 + 1.3);

  const defs = [
    lg(`pip-shell-${uid}`, [[0, '#F8FBFD'], [0.45, '#E1EBF3'], [1, '#AABFD2']], { x1: 0.1, y1: 0, x2: 0.85, y2: 1 }),
    lg(`pip-visor-${uid}`, [[0, '#0C1C30'], [1, '#1A3350']]),
    rg(`pip-glow-${uid}`, [[0, '#D6FCFF', 0.95], [0.35, '#63E7FF', 0.5], [0.7, '#2D9CFF', 0.16], [1, '#2D9CFF', 0]]),
    rg(`pip-lens-${uid}`, [[0, '#F0FEFF'], [0.3, '#8BF0FF'], [0.7, '#31B8FF'], [1, '#1E70E0']], { cx: '50%', cy: '48%', r: '58%' }),
    lg(`pip-flame-${uid}`, [[0, '#FFFFFF', 0.95], [0.35, '#8DF2FF', 0.8], [0.75, '#3FA6FF', 0.35], [1, '#3FA6FF', 0]]),
    lg(`pip-orange-${uid}`, [[0, '#FFB25E'], [1, '#F27B32']]),
  ];

  // thruster flames
  const thrusters = g('',
    ellipse(0, 70, 43, 13, { fill: '#8A9FB4', opacity: 0.55 }) +
    rect(-21, 62, 42, 19, { rx: 6, fill: '#2A3D55' }) +
    rect(-16, 64, 32, 6, { rx: 3, fill: '#FF9848', opacity: 0.9 }) +
    // central flame
    g('', path(`M -17,80 C -15,${f(98 + flame * 16)} -5,${f(108 + flame * 24)} 0,${f(114 + flame * 30)} C 5,${f(108 + flame * 24)} 15,${f(98 + flame * 16)} 17,80 Z`, { fill: `url(#pip-flame-${uid})` }), { opacity: f(thruster, 3) }) +
    g('', path(`M -8,80 C -7,${f(92 + flame * 10)} -2,${f(98 + flame * 14)} 0,${f(102 + flame * 18)} C 2,${f(98 + flame * 14)} 7,${f(92 + flame * 10)} 8,80 Z`, { fill: '#FFFFFF', opacity: 0.85 }), { opacity: f(thruster * flame, 3) }) +
    // side stabilizer nozzles
    g('', path(`M -48,42 Q -52,${f(59 + fl2 * 12)} -44,${f(72 + fl2 * 12)} Q -36,${f(58 + fl2 * 10)} -37,42 Z`, { fill: `url(#pip-flame-${uid})`, opacity: f(0.7 * thruster, 3) })) +
    g('', path(`M 48,42 Q 52,${f(59 + fl2 * 12)} 44,${f(72 + fl2 * 12)} Q 36,${f(58 + fl2 * 10)} 37,42 Z`, { fill: `url(#pip-flame-${uid})`, opacity: f(0.7 * thruster, 3) })) +
    ellipse(0, 125, 46, 11, { fill: `url(#pip-glow-${uid})`, opacity: f(0.36 * thruster, 3) })
  );

  // antenna
  const antPulse = 0.7 + 0.3 * Math.sin(t * 3.3);
  const antenna = g('',
    line(0, -72, 0, -100, { stroke: '#34495F', 'stroke-width': 5.5, 'stroke-linecap': 'round' }) +
    path('M 12,-78 Q 22,-92 14,-102', { fill: 'none', stroke: '#34495F', 'stroke-width': 4, 'stroke-linecap': 'round' }) +
    circle(14, -103, 4, { fill: PIP.cyan }) +
    // ear bolts
    circle(-55, -6, 12, { fill: '#2A3D55' }) + circle(-55, -6, 5.5, { fill: PIP.orange }) +
    circle(55, -6, 12, { fill: '#2A3D55' }) + circle(55, -6, 5.5, { fill: PIP.orange })
  );

  const shell = path(
    'M -48,-56 Q -48,-76 -28,-76 L 28,-76 Q 48,-76 48,-56 L 57,22 Q 60,58 30,66 L -30,66 Q -60,58 -57,22 Z',
    { fill: `url(#pip-shell-${uid})`, stroke: '#7C95AB', 'stroke-width': 3 }
  ) +
    // bottom orange bumper
    path('M -57,26 Q -59,58 -30,66 L 30,66 Q 58,58 57,26 L 40,30 Q 39,48 20,50 L -20,50 Q -40,48 -40,30 Z', { fill: `url(#pip-orange-${uid})`, opacity: 0.96 }) +
    // top highlight
    path('M -36,-64 Q 0,-76 36,-64', { fill: 'none', stroke: '#FFFFFF', 'stroke-width': 6, 'stroke-linecap': 'round', opacity: 0.7 }) +
    // visor
    rect(-39, -53, 78, 58, { rx: 21, fill: `url(#pip-visor-${uid})`, stroke: '#5D7B97', 'stroke-width': 3 }) +
    rect(-34, -49, 24, 5, { rx: 2.5, fill: '#B6D7EC', opacity: 0.24 }) +
    // status LEDs
    rect(22, -46, 5, 5, { rx: 1.5, fill: PIP.cyan, opacity: f(0.65 + 0.35 * Math.sin(t * 5), 3) }) +
    rect(29, -46, 5, 5, { rx: 1.5, fill: PIP.orange, opacity: f(0.55 + 0.45 * Math.sin(t * 3.7 + 1), 3) }) +
    // belly panel + power icon
    rect(-27, 21, 54, 23, { rx: 8, fill: '#1D3047', opacity: 0.92 }) +
    circle(-12, 32.5, 7.5, { fill: 'none', stroke: PIP.cyan, 'stroke-width': 2.6 }) +
    line(-12, 26.5, -12, 32.5, { stroke: PIP.cyan, 'stroke-width': 2.6, 'stroke-linecap': 'round' }) +
    rect(-1, 27, 20, 3.2, { rx: 1.6, fill: '#9DB6CB', opacity: 0.7 }) +
    rect(-1, 33, 13, 3.2, { rx: 1.6, fill: '#9DB6CB', opacity: 0.45 }) +
    // bolts
    circle(-44, 54, 2.6, { fill: '#C46E2C' }) + circle(44, 54, 2.6, { fill: '#C46E2C' }) +
    // eye
    g('translate(0 0)', pipEye(eye, look, t, eyeOpen, charge, uid));

  // arms
  function arm(side) {
    const isL = side === 'L';
    const sx = isL ? -54 : 54;
    const sy = 10;
    const ang = isL ? armL : armR;
    const sgn = isL ? -1 : 1;
    const inner = path(`M 0,0 C ${sgn * 6},10 ${sgn * 12},20 ${sgn * 18},28`, { fill: 'none', stroke: '#31465E', 'stroke-width': 7, 'stroke-linecap': 'round' }) +
      circle(sgn * 18, 28, 6.5, { fill: PIP.orange, stroke: '#22374E', 'stroke-width': 2 }) +
      path(`M ${sgn * 18},28 L ${sgn * 26},46`, { fill: 'none', stroke: '#31465E', 'stroke-width': 7, 'stroke-linecap': 'round' }) +
      // claw
      path(`M ${sgn * 22},48 Q ${sgn * 16},58 ${sgn * 22},64`, { fill: 'none', stroke: '#263A52', 'stroke-width': 5.5, 'stroke-linecap': 'round' }) +
      path(`M ${sgn * 30},48 Q ${sgn * 36},58 ${sgn * 30},64`, { fill: 'none', stroke: '#263A52', 'stroke-width': 5.5, 'stroke-linecap': 'round' }) +
      circle(sgn * 26, 46, 5, { fill: '#7C95AB' });
    return g(`translate(${sx} ${sy}) rotate(${f(ang, 2)})`, inner);
  }

  let aura = '';
  if (charge > 0.01) {
    aura = circle(0, -10, 110, { fill: `url(#pip-glow-${uid})`, opacity: f(charge * 0.45, 3), style: 'mix-blend-mode:screen' });
  }
  const body = g('', thrusters + antenna + arm('L') + shell + arm('R') + aura);
  let shadowEl = '';
  if (shadow > 0) shadowEl = ellipse(0, 160, 72, 14, { fill: '#000', opacity: f(shadow * 0.25, 3), filter: 'url(#blur-tiny)' });

  return `<defs>${defs.join('')}
    <filter id="pip-blur-${uid}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="6"/></filter>
  </defs>` +
    g(`translate(${f(x)} ${f(y + useBob)}) rotate(${f(tilt, 3)}) scale(${f(flip ? -scale : scale, 4)} ${f(scale, 4)})`, shadowEl + body);
}
