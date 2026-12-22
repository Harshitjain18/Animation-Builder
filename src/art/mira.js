// Mira — the young lighthouse keeper. A fully code-drawn vector rig:
// origin at the feet (ground contact), ~452 units tall, facing the viewer.
// Pose: armL / armR are raw SVG rotations (degrees) around each shoulder;
// positive swings a hand toward screen-left, negative toward screen-right.
import {
  TAU, clamp, lerp, f, circle, ellipse, rect, path, line, g, lg, rg, txy, hash, noise1,
} from '../engine/core.js';

export const MIRA = {
  coat: '#F7C247',
  coatDark: '#D99B2B',
  coatLight: '#FFE18A',
  hair: '#16294A',
  hairHi: '#3E6A99',
  skin: '#F8BE98',
  skinShade: '#E29D78',
  scarf: '#E9574F',
  scarfDark: '#C23C46',
  boot: '#1C2A48',
  eye: '#9A5526',
};

const STAR5 = (() => {
  let pts = '';
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? 10 : 4.4;
    pts += `${f(Math.cos(a) * r)},${f(Math.sin(a) * r)} `;
  }
  return pts.trim();
})();

function mouth(shape, amp, smile, idleSmile = true) {
  // Returns SVG for mouth at local (0, 39)
  const active = amp > 0.06 && shape;
  if (!active) {
    const s = clamp(smile, -1, 1);
    const d = s >= 0
      ? `M -15,${f(-1 - s * 2)} Q 0,${f(5 + s * 10)} 15,${f(-1 - s * 2)}`
      : `M -13,${f(4 + s * 0.5)} Q 0,${f(6 - (-s) * 5)} 13,${f(4 + s * 0.5)}`;
    return path(d, { fill: 'none', stroke: '#58212E', 'stroke-width': 4.2, 'stroke-linecap': 'round' });
  }
  if (shape === 'M') {
    return g('',
      ellipse(0, 1, 11, 2.6, { fill: '#58212E' }) +
      path('M -14,1 Q 0,7 14,1', { fill: 'none', stroke: '#6B2C38', 'stroke-width': 3, 'stroke-linecap': 'round' })
    );
  }
  const spec = {
    A: { w: 15, h: 22, tb: 3 },
    E: { w: 19, h: 11, tb: 1.5 },
    O: { w: 10.5, h: 20, tb: 2 },
    U: { w: 8.5, h: 13, tb: 1.2 },
    F: { w: 15, h: 6.5, tb: 0.5 },
  }[shape] || { w: 12, h: 9, tb: 1 };
  const w = spec.w * (0.86 + 0.18 * amp);
  const h = spec.h * (0.22 + 0.78 * amp);
  const d = `M ${f(-w)},0 Q 0,${f(-spec.tb)} ${f(w)},0 Q 0,${f(h * 2)} ${f(-w)},0 Z`;
  let s = path(d, { fill: '#4B1A28', stroke: '#3B1520', 'stroke-width': 2.4, 'stroke-linejoin': 'round' });
  if (h > 6.5) {
    // tongue
    s += ellipse(0, h * 1.42, w * 0.52, h * 0.4, { fill: '#E86E75' });
    // upper teeth on wide shapes
    if (shape === 'A' || shape === 'E' || shape === 'F') {
      s += path(`M ${f(-w * 0.78)},0.8 Q 0,${f(-spec.tb + 1.2)} ${f(w * 0.78)},0.8 L ${f(w * 0.68)},3.3 Q 0,1.7 ${f(-w * 0.68)},3.3 Z`, { fill: '#FFF6EA' });
    }
  }
  // lower lip highlight
  s += path(`M ${f(-w * 0.5)},${f(h * 1.62)} Q 0,${f(h * 2 + 1.5)} ${f(w * 0.5)},${f(h * 1.62)}`, { fill: 'none', stroke: '#7A3343', 'stroke-width': 2, 'stroke-linecap': 'round', opacity: 0.55 });
  return s;
}

function eye(cx, cy, open, look, uid, browSide) {
  if (open < 0.16) {
    return path(`M ${f(cx - 17)},${f(cy + 3)} Q ${f(cx)},${f(cy + 10)} ${f(cx + 17)},${f(cy + 3)}`, {
      fill: 'none', stroke: '#2A2236', 'stroke-width': 4.4, 'stroke-linecap': 'round',
    });
  }
  const lx = (look?.x ?? 0) * 4.5;
  const ly = (look?.y ?? 0) * 3.2;
  const ry = 20.5 * (0.35 + 0.65 * open);
  const clip = `meye-${uid}-${browSide}`;
  let s = `<clipPath id="${clip}"><ellipse cx="${cx}" cy="${cy}" rx="15.5" ry="${f(ry)}"/></clipPath>`;
  s += ellipse(cx, cy, 15.8, ry, { fill: '#FFFDF7', stroke: '#34273C', 'stroke-width': 2.6 });
  s += g(`translate(${f(lx)} ${f(ly)})`,
    `<g clip-path="url(#${clip})">` +
      circle(cx, cy, 11.2, { fill: MIRA.eye }) +
      circle(cx, cy + 1, 10.2, { fill: 'none', stroke: '#6E3A1C', 'stroke-width': 2.2, opacity: 0.8 }) +
      circle(cx, cy + 0.5, 5.4, { fill: '#241720' }) +
      circle(cx - 3.8, cy - 4.2, 3.4, { fill: '#FFFFFF' }) +
      circle(cx + 4.2, cy + 4.6, 1.7, { fill: '#FFE8CC', opacity: 0.9 }) +
    '</g>'
  );
  // upper lash line
  s += path(`M ${f(cx - 17.5)},${f(cy - 4)} Q ${f(cx - 2)},${f(cy - 25.5)} ${f(cx + 17)},${f(cy - 6)}`, {
    fill: 'none', stroke: '#292036', 'stroke-width': 4.6, 'stroke-linecap': 'round',
  });
  return s;
}

export function drawMira(opt = {}) {
  const {
    x = 0, y = 0, scale = 1, t = 0,
    armL = 9, armR = -9, headTilt = 0, lean = 0, bob = 0,
    eyeOpen = 1, brow = 0, browRaise = 0, smile = 0.35, look = { x: 0, y: 0 },
    mouthShape = null, mouthAmp = 0, wind = 0.15, faceLight = 0,
    uid = 'm', flip = false, shadow = 0, sleeveLift = null, headDx = 0, headDy = 0,
  } = opt;

  const breathe = Math.sin(t * 1.7) * 1.4;
  const tilt = headTilt + Math.sin(t * 0.9 + 0.6) * 0.9;
  const scarfPhase = t * (2.2 + wind * 5.2);

  // scarf tails flow behind the body (screen-left, as if wind comes from the right)
  const flow1 = wind * 95 + 28;
  const flow2 = wind * 62 + 18;
  const w1 = Math.sin(scarfPhase) * (8 + wind * 18);
  const w2 = Math.sin(scarfPhase * 1.25 + 1.2) * (7 + wind * 15);
  const tails =
    path(`M -32,-258 C ${f(-32 - flow2 * 0.6)},${f(-258 + 12 + w2 * 0.5)} ${f(-32 - flow2)},${f(-244 - w2)} ${f(-32 - flow2 * 1.55)},${f(-226 + w2)} L ${f(-32 - flow2 * 1.35)},${f(-206 + w2 * 0.8)} C ${f(-32 - flow2 * 0.8)},${f(-224 + w2 * 0.6)} ${f(-32 - flow2 * 0.4)},${f(-236)} -20,-246 Z`, {
      fill: MIRA.scarfDark,
    }) +
    path(`M -30,-254 C ${f(-30 - flow1 * 0.55)},${f(-252 + w1 * 0.5)} ${f(-30 - flow1)},${f(-238 + w1)} ${f(-30 - flow1 * 1.42)},${f(-212 - w1 * 0.6)} L ${f(-30 - flow1 * 1.2)},${f(-193 - w1 * 0.5)} C ${f(-30 - flow1 * 0.75)},${f(-212 - w1 * 0.4)} ${f(-30 - flow1 * 0.35)},${f(-230)} -18,-246 Z`, {
      fill: MIRA.scarf,
    }) +
    path(`M -36,-240 C ${f(-36 - flow1 * 0.5)},${f(-236 + w1 * 0.4)} ${f(-36 - flow1 * 0.8)},${f(-224 + w1 * 0.9)} ${f(-36 - flow1 * 1.1)},${f(-208 + w1)}`, {
      fill: 'none', stroke: '#FF9A8E', 'stroke-width': 3, 'stroke-linecap': 'round', opacity: 0.55,
    });

  const hood = path('M -64,-270 C -90,-254 -92,-212 -78,-190 L 78,-190 C 92,-212 90,-254 64,-270 C 36,-286 -36,-286 -64,-270 Z', { fill: '#DEA434' }) +
    path('M -64,-270 C -84,-255 -88,-224 -80,-202', { fill: 'none', stroke: '#F4C55B', 'stroke-width': 5, 'stroke-linecap': 'round', opacity: 0.6 });

  const legs =
    path('M -48,-126 L -14,-126 L -18,-40 L -50,-40 Z', { fill: '#22314F' }) +
    path('M 14,-126 L 48,-126 L 50,-40 L 18,-40 Z', { fill: '#2A3A5C' }) +
    path('M -36,-122 L -30,-122 L -34,-48 L -40,-48 Z', { fill: '#3B5280', opacity: 0.45 }) +
    path('M 28,-122 L 34,-122 L 38,-48 L 32,-48 Z', { fill: '#3B5280', opacity: 0.35 });

  const boots =
    path('M -54,-50 L -10,-50 L -8,-18 C -2,-6 2,-2 -2,4 L -58,4 C -64,4 -64,-4 -60,-12 C -56,-22 -54,-32 -54,-50 Z', { fill: MIRA.boot }) +
    path('M 10,-50 L 54,-50 C 54,-32 56,-22 60,-12 C 64,-4 64,4 58,4 L 2,4 C -2,-2 2,-6 8,-18 Z', { fill: '#223456' }) +
    rect(-62, -2, 64, 9, { rx: 4, fill: '#0F182D' }) +
    rect(-2, -2, 66, 9, { rx: 4, fill: '#0F182D' }) +
    path('M -52,-42 L -14,-42', { stroke: '#38517C', 'stroke-width': 4, 'stroke-linecap': 'round', opacity: 0.8 }) +
    path('M 14,-42 L 50,-42', { stroke: '#3D5784', 'stroke-width': 4, 'stroke-linecap': 'round', opacity: 0.8 }) +
    path('M -50,-14 C -36,-19 -22,-19 -12,-14', { fill: 'none', stroke: '#36507A', 'stroke-width': 3, 'stroke-linecap': 'round', opacity: 0.55 }) +
    path('M 14,-14 C 24,-19 38,-19 50,-14', { fill: 'none', stroke: '#3D5784', 'stroke-width': 3, 'stroke-linecap': 'round', opacity: 0.55 });

  const coat =
    path('M -50,-270 C -26,-284 26,-284 50,-270 L 88,-112 C 64,-92 -64,-92 -88,-112 Z', { fill: `url(#mira-coat-${uid})` }) +
    path('M 16,-278 L 50,-270 L 88,-112 C 74,-102 52,-96 34,-93 Z', { fill: '#C98E29', opacity: 0.55 }) +
    path('M -42,-268 L -80,-116 C -70,-110 -60,-106 -50,-104 L -28,-272 Z', { fill: '#FFE08A', opacity: 0.5 }) +
    path('M -88,-112 C -64,-92 64,-92 88,-112 L 86,-102 C 62,-82 -62,-82 -86,-102 Z', { fill: '#D1932A' }) +
    path('M -2,-264 L -2,-100', { stroke: '#C88C27', 'stroke-width': 3.5, 'stroke-linecap': 'round', opacity: 0.75 }) +
    // buttons
    circle(8, -224, 6.2, { fill: '#8E5B1E' }) + circle(6.5, -225.5, 2.2, { fill: '#FFE6A6', opacity: 0.8 }) +
    circle(8, -186, 6.2, { fill: '#8E5B1E' }) + circle(6.5, -187.5, 2.2, { fill: '#FFE6A6', opacity: 0.8 }) +
    circle(8, -148, 6.2, { fill: '#8E5B1E' }) + circle(6.5, -149.5, 2.2, { fill: '#FFE6A6', opacity: 0.8 }) +
    // pockets
    path('M -62,-164 L -24,-168 L -27,-142 Q -44,-136 -58,-142 Z', { fill: '#EAB23C', stroke: '#B77D20', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }) +
    path('M -62,-164 L -24,-168', { stroke: '#FFE08A', 'stroke-width': 4, 'stroke-linecap': 'round', opacity: 0.75 }) +
    path('M 30,-169 L 66,-164 L 62,-141 Q 48,-135 34,-142 Z', { fill: '#D99E2F', stroke: '#AB7520', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }) +
    path('M 30,-169 L 66,-164', { stroke: '#F6CB68', 'stroke-width': 4, 'stroke-linecap': 'round', opacity: 0.65 }) +
    // rain sheen
    path('M -58,-252 C -66,-218 -72,-176 -78,-132', { fill: 'none', stroke: '#FFF2C4', 'stroke-width': 6, 'stroke-linecap': 'round', opacity: 0.28 });

  const collar =
    path('M -38,-276 L -6,-256 L -22,-238 L -52,-262 Z', { fill: '#E0A631' }) +
    path('M 38,-276 L 6,-256 L 22,-238 L 52,-262 Z', { fill: '#D19628' });

  const neck = rect(-11, -300, 22, 40, { fill: MIRA.skinShade }) + rect(-11, -300, 22, 16, { fill: '#C98766', opacity: 0.55 });

  const scarf =
    path('M -43,-280 C -22,-264 22,-264 43,-280 L 46,-259 C 22,-242 -22,-242 -46,-259 Z', { fill: `url(#mira-scarf-${uid})` }) +
    path('M -32,-272 C -12,-260 14,-260 34,-272', { fill: 'none', stroke: '#FF9388', 'stroke-width': 3.5, 'stroke-linecap': 'round', opacity: 0.6 }) +
    path('M -22,-254 C -6,-246 10,-246 26,-254', { fill: 'none', stroke: '#B43340', 'stroke-width': 3, 'stroke-linecap': 'round', opacity: 0.55 }) +
    // knot
    ellipse(-37, -257, 15, 13, { fill: '#D94847' }) +
    ellipse(-40, -260, 6, 4, { fill: '#FF8D82', opacity: 0.6 }) +
    path('M -45,-250 C -48,-244 -48,-240 -47,-236', { fill: 'none', stroke: '#B93941', 'stroke-width': 4, 'stroke-linecap': 'round' });

  // ---- head local coords: centre (0,0), wrapper places at (0,-342) tilted around neck
  const head = [];
  // back hair
  head.push(path(
    'M -81,-14 C -88,-70 -52,-114 0,-116 C 52,-114 88,-70 81,-14 C 85,14 88,44 74,60 C 60,70 48,58 42,42 L -42,42 C -48,58 -60,70 -74,60 C -88,44 -85,14 -81,-14 Z',
    { fill: MIRA.hair }
  ));
  head.push(path('M -80,-10 C -84,20 -78,50 -62,62', { fill: 'none', stroke: '#2E527C', 'stroke-width': 5, 'stroke-linecap': 'round', opacity: 0.5 }));
  // ears (small, partly hidden)
  head.push(ellipse(-61, 14, 9, 13, { fill: '#E9A782' }) + ellipse(61, 14, 9, 13, { fill: '#E9A782' }));
  // face
  head.push(path(
    'M -60,-16 C -62,-66 -38,-88 0,-88 C 38,-88 62,-66 60,-16 C 60,26 40,63 0,69 C -40,63 -60,26 -60,-16 Z',
    { fill: `url(#mira-skin-${uid})` }
  ));
  // chin shadow
  head.push(path('M -34,52 C -20,64 20,64 34,52 C 22,67 -22,67 -34,52 Z', { fill: '#D48D6B', opacity: 0.55 }));
  // cheeks
  head.push(ellipse(-39, 26, 14, 8, { fill: '#F28B7E', opacity: 0.38 }) + ellipse(39, 26, 14, 8, { fill: '#F28B7E', opacity: 0.38 }));
  // freckles
  for (const [fx, fy] of [[-15, 17], [-7, 21], [7, 21], [15, 17], [-31, 19], [30, 19], [0, 12]]) {
    head.push(circle(fx, fy, 1.5, { fill: '#C57B5C', opacity: 0.55 }));
  }
  // nose
  head.push(path('M 1,9 Q 7,19 1,22', { fill: 'none', stroke: '#BD7A5F', 'stroke-width': 2.8, 'stroke-linecap': 'round' }));
  // bangs (over forehead)
  head.push(path(
    'M -68,-28 C -68,-82 -34,-108 6,-106 C 50,-104 76,-66 72,-24 C 60,-44 42,-59 18,-65 C -8,-56 -42,-52 -68,-28 Z',
    { fill: MIRA.hair }
  ));
  head.push(path('M 8,-104 C 44,-102 70,-72 71,-30 C 63,-48 48,-62 26,-70 C 20,-82 16,-92 8,-104 Z', { fill: '#11203C' }));
  head.push(path('M -62,-34 C -58,-72 -32,-96 0,-99', { fill: 'none', stroke: MIRA.hairHi, 'stroke-width': 7, 'stroke-linecap': 'round', opacity: 0.6 }));
  head.push(path('M 16,-97 C 36,-92 52,-82 62,-64', { fill: 'none', stroke: MIRA.hairHi, 'stroke-width': 5, 'stroke-linecap': 'round', opacity: 0.45 }));
  // side lock on viewer-right
  head.push(path('M 66,-52 C 82,-28 88,16 76,54 C 70,66 56,64 52,52 C 64,28 68,-4 66,-52 Z', { fill: '#1A3054' }));
  head.push(path('M 72,8 C 74,24 72,40 66,52', { fill: 'none', stroke: '#3A5F8E', 'stroke-width': 4, 'stroke-linecap': 'round', opacity: 0.5 }));
  // star hair clip
  head.push(g('translate(52 -46) rotate(14)', `<polygon points="${STAR5}" fill="#FFD566" stroke="#D89A2B" stroke-width="1.8" stroke-linejoin="round"/>` + circle(-2.5, -3, 2, { fill: '#FFF4C8', opacity: 0.85 })));
  // eyes, brows, mouth (drawn above bangs for clean readability)
  head.push(eye(-25, -6, eyeOpen, look, uid, 'L') + eye(25, -6, eyeOpen, look, uid, 'R'));
  const bO = -41 + brow * 6 - browRaise;
  const bI = -41 - brow * 7 - browRaise;
  const bM = -42 - browRaise - 1;
  head.push(path(`M -44,${f(bO)} Q -27,${f(bM)} -10,${f(bI)}`, { fill: 'none', stroke: '#1B2C49', 'stroke-width': 5.6, 'stroke-linecap': 'round' }));
  head.push(path(`M 44,${f(bO)} Q 27,${f(bM)} 10,${f(bI)}`, { fill: 'none', stroke: '#1B2C49', 'stroke-width': 5.6, 'stroke-linecap': 'round' }));
  head.push(g('translate(0 39)', mouth(mouthShape, mouthAmp, smile)));
  // warm face light when near the lamp
  if (faceLight > 0.01) {
    head.push(path(
      'M -60,-16 C -62,-66 -38,-88 0,-88 C 38,-88 62,-66 60,-16 C 60,26 40,63 0,69 C -40,63 -60,26 -60,-16 Z',
      { fill: `url(#glow-gold)`, opacity: f(faceLight * 0.5, 3), style: 'mix-blend-mode:screen' }
    ));
  }
  // eyes / mouth are under bangs; ensure bangs don't cover brows: bangs bottom sits around -46..-60, brows at -42..-45 — fine
  const headG = g(`rotate(${f(tilt, 3)} 0 -286) translate(${f(headDx, 2)} ${f(-342 + headDy + breathe * 0.6, 2)})`, head.join(''));

  // ---- arms
  function arm(side) {
    const isLeft = side === 'L';
    const sx = isLeft ? -47 : 47;
    const sy = -250;
    const ang = isLeft ? armL : armR;
    const fill = isLeft ? '#F8C54E' : '#EFB53E';
    const sleeve = path('M -16,0 C -20,28 -19,64 -17,88 L 17,88 C 19,64 20,28 16,0 Z', { fill }) +
      path(isLeft ? 'M -12,6 C -15,32 -14,60 -13,82' : 'M 12,6 C 15,32 14,60 13,82', { fill: 'none', stroke: '#FFE18A', 'stroke-width': 4, 'stroke-linecap': 'round', opacity: 0.45 }) +
      rect(-18.5, 82, 37, 13, { rx: 5, fill: '#D3972B' }) +
      ellipse(0, 108, 15, 16, { fill: MIRA.skin }) +
      ellipse(-4, 105, 6, 6, { fill: '#FFD9BC', opacity: 0.55 }) +
      path('M -12,112 Q 0,122 12,112', { fill: 'none', stroke: '#D89373', 'stroke-width': 2.4, 'stroke-linecap': 'round', opacity: 0.7 });
    return g(`translate(${sx} ${sy}) rotate(${f(ang, 2)})`, sleeve);
  }

  let inner =
    tails + hood + legs + boots + coat + collar + neck + scarf + headG + arm('L') + arm('R');

  // ground contact shadow
  let sh = '';
  if (shadow > 0) {
    sh = ellipse(0, 4, 108, 17, { fill: '#000000', opacity: f(0.32 * shadow, 3), filter: 'url(#blur-tiny)' });
  }
  const rot = lean;
  const sc = flip ? -scale : scale;
  return `<defs>
    ${lg(`mira-coat-${uid}`, [[0, '#FFD866'], [0.55, '#F8C347'], [1, '#E9AB36']])}
    ${lg(`mira-skin-${uid}`, [[0, '#FFD3B3'], [0.7, '#F8BE98'], [1, '#F1AE88']])}
    ${lg(`mira-scarf-${uid}`, [[0, '#F4675C'], [1, '#D8434A']])}
  </defs>` +
    g(`translate(${f(x)} ${f(y + bob)}) rotate(${f(rot, 3)}) scale(${f(sc, 4)} ${f(scale, 4)})`, sh + inner);
}
