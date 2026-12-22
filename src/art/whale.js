// Astra — the sky-whale. A fully procedural, articulated vector creature:
// body silhouette, clipped belly + pleats, star constellations, articulated
// pectoral fins and flukes, blinking eye, and a colour-tint system for calves.
import {
  TAU, clamp, lerp, f, circle, ellipse, rect, path, line, g, lg, rg, clipPath, seededArray, mulberry32, hash, noise1, txy,
} from '../engine/core.js';
import { star4 } from './atmosphere.js';

const BODY_D = 'M -470,26 C -466,-10 -438,-44 -386,-74 C -338,-102 -294,-122 -238,-134 C -170,-158 -80,-158 10,-134 C 92,-112 158,-78 220,-48 C 268,-25 302,-8 336,0 L 336,34 C 296,48 250,76 196,102 C 120,140 30,170 -70,174 C -180,178 -280,160 -356,126 C -410,102 -452,68 -466,44 C -470,38 -472,32 -470,26 Z';
const BELLY_D = 'M -472,30 C -430,86 -350,128 -240,152 C -130,174 40,170 170,118 C 250,86 300,56 338,28 L 338,180 L -472,180 Z';
const FIN_BACK_D = 'M -16,-6 C 24,22 84,70 142,120 C 102,132 48,118 10,88 C -20,64 -30,30 -32,6 Z';
const FIN_FRONT_D = 'M 0,0 C 44,14 112,64 176,130 C 130,138 68,130 24,104 C -8,84 -24,46 -22,16 Z';

const SPOTS = seededArray(3107, 46, (r) => ({
  x: -440 + r() * 700,
  y: -105 + r() * 245,
  r: 1.2 + Math.pow(r(), 2) * 4.6,
  ph: r() * TAU,
  sp: 0.5 + r() * 1.6,
  gold: r() > 0.8,
}));

const PALETTES = {
  adult: {
    top: '#152569', mid: '#28459e', edge: '#4d86d6',
    bellyTop: '#3c84c0', bellyMid: '#63b8dd', bellyBot: '#a9e8ee',
    finTop: '#26499e', finBot: '#3f78ca', finEdge: '#86d8ff',
    rim: '#8fe2ff', star: '#aef4ff', accent: '#ffd57a', eye: '#ffc95e', fine: '#bdeeff',
  },
  calfA: {
    top: '#33256f', mid: '#5b3fa8', edge: '#8f73e2',
    bellyTop: '#b070b8', bellyMid: '#e09ccb', bellyBot: '#ffd6e9',
    finTop: '#4e399e', finBot: '#7c61cf', finEdge: '#f3bdff',
    rim: '#ffc4f4', star: '#ffe3ad', accent: '#ffd57a', eye: '#ffd27a', fine: '#f3d3ff',
  },
  calfB: {
    top: '#143c6d', mid: '#1f6aa2', edge: '#47b5d2',
    bellyTop: '#3f9fb4', bellyMid: '#8adbd6', bellyBot: '#defff4',
    finTop: '#1b5a95', finBot: '#2f8dbb', finEdge: '#a9f7ff',
    rim: '#a9f7ff', star: '#fff1b0', accent: '#ffd57a', eye: '#ffd27a', fine: '#d3fbff',
  },
};

function whaleEye(eye, t, uid, pal) {
  // eye centred at (-350,-10)
  const ex = -350;
  const ey = -10;
  if (eye === 'happy') {
    return path(`M ${ex - 19},${ey + 3} Q ${ex},${ey - 18} ${ex + 19},${ey + 3}`, { fill: 'none', stroke: '#d9f6ff', 'stroke-width': 6.5, 'stroke-linecap': 'round' });
  }
  if (eye === 'blink' || eye === 'soft') {
    return path(`M ${ex - 18},${ey} Q ${ex},${ey + (eye === 'soft' ? 10 : 6)} ${ex + 18},${ey}`, { fill: 'none', stroke: '#d9f6ff', 'stroke-width': 6, 'stroke-linecap': 'round' });
  }
  const look = Math.sin(t * 0.55) * 2.4;
  return g('',
    ellipse(ex, ey, 21, 22, { fill: '#0a1438', stroke: '#7cc9ea', 'stroke-width': 2.2, opacity: 0.92 }) +
    circle(ex + look, ey + 1, 11.5, { fill: pal.eye }) +
    circle(ex + look, ey + 1.5, 6.4, { fill: '#101638' }) +
    circle(ex + look - 4.5, ey - 4, 4.2, { fill: '#ffffff' }) +
    circle(ex + look + 4, ey + 5, 2, { fill: '#fff8dc', opacity: 0.9 }) +
    path(`M ${ex - 23},${ey - 8} Q ${ex},${ey - 31} ${ex + 23},${ey - 7}`, { fill: 'none', stroke: '#c7ecff', 'stroke-width': 4, 'stroke-linecap': 'round', opacity: 0.7 })
  );
}

export function drawWhale(opt = {}) {
  const {
    x = 0, y = 0, scale = 1, rot = 0, t = 0, swim = 1.15, swimPhase = 0, eye = 'open',
    glow = 1, uid = 'w', tint = 'adult', flip = false, aura = 1, sing = 0, opacity = 1,
    detail = 1, blink = 0,
  } = opt;
  const pal = PALETTES[tint] || PALETTES.adult;
  const sp = t * swim + swimPhase;
  const tailAngle = Math.sin(sp) * 10.5;
  const tailAngle2 = Math.sin(sp - 0.8) * 7;
  const finAngle = Math.sin(sp - 0.7) * 9;
  const finBackAngle = Math.sin(sp - 1.6) * 8;
  const bobY = Math.sin(sp * 0.7 + 1) * 7;

  const defs = [
    lg(`wh-body-${uid}`, [[0, pal.top], [0.45, pal.mid], [0.82, pal.edge], [1, pal.mid]], { x1: 0.25, y1: 0, x2: 0.55, y2: 1 }),
    lg(`wh-belly-${uid}`, [[0, pal.bellyTop], [0.5, pal.bellyMid], [1, pal.bellyBot]], { x1: 0, y1: 0, x2: 0.15, y2: 1 }),
    lg(`wh-fin-${uid}`, [[0, pal.finTop], [0.65, pal.finBot], [1, pal.finEdge]], { x1: 0, y1: 0, x2: 0.8, y2: 1 }),
    lg(`wh-fluke-${uid}`, [[0, pal.mid], [0.6, pal.finTop], [1, pal.top]], { x1: 0.1, y1: 0, x2: 0.8, y2: 1 }),
    rg(`wh-aura-${uid}`, [[0, pal.rim, 0.42], [0.42, pal.edge, 0.2], [0.72, pal.mid, 0.07], [1, pal.mid, 0]]),
    rg(`wh-sing-${uid}`, [[0, '#ffffff', 0.95], [0.25, pal.rim, 0.6], [0.6, pal.accent, 0.2], [1, pal.accent, 0]]),
    clipPath(`wh-clip-${uid}`, path(BODY_D)),
  ];

  const eyeShut = blink > 0.55 ? 'blink' : eye;
  const tail = g(`translate(336 17) rotate(${f(tailAngle, 3)})`,
    // tail stock
    path('M -14,-22 C 40,-24 92,-34 150,-52 L 162,-30 C 124,-8 66,10 -8,24 Z', { fill: `url(#wh-fluke-${uid})` }) +
    // flukes (upper and lower lobe in a swept crescent)
    g(`rotate(${f(tailAngle2, 3)} 100 0)`,
      path('M 82,-4 C 128,-30 160,-86 222,-122 C 214,-74 190,-24 154,16 C 132,38 92,46 58,44 C 42,42 30,36 20,24 L 82,-4 Z', { fill: `url(#wh-fluke-${uid})` }) +
      path('M 90,-2 C 132,-34 168,-78 214,-112', { fill: 'none', stroke: pal.rim, 'stroke-width': 3.2, 'stroke-linecap': 'round', opacity: 0.42 }) +
      path('M 132,-22 C 148,-44 170,-58 191,-68', { fill: 'none', stroke: pal.rim, 'stroke-width': 3, 'stroke-linecap': 'round', opacity: 0.3 }) +
      // sparkle tip
      star4(196, -96, 9, 15, pal.star, 0.85 * glow, true)
    )
  );

  const dorsal = path('M 14,-132 C 34,-172 68,-194 106,-186 C 88,-170 70,-146 58,-118 Z', { fill: `url(#wh-fin-${uid})` }) +
    path('M 26,-143 C 44,-170 68,-182 92,-182', { fill: 'none', stroke: pal.rim, 'stroke-width': 3, 'stroke-linecap': 'round', opacity: 0.4 });

  const farFin = g(`translate(-152 52) rotate(${f(finBackAngle, 3)}) scale(0.88)`,
    path('M 0,0 C 40,16 100,62 154,118 C 110,124 60,112 22,88 C -6,68 -20,36 -18,14 Z', { fill: pal.top, opacity: 0.82 }) +
    path('M 8,12 C 50,36 100,78 140,110', { fill: 'none', stroke: pal.rim, 'stroke-width': 2.4, 'stroke-linecap': 'round', opacity: 0.22 })
  );

  // ---- body overlays clipped to silhouette
  const overlays = [];
  overlays.push(path(BELLY_D, { fill: `url(#wh-belly-${uid})`, opacity: 0.96 }));
  // belly pleats (throat grooves)
  for (let i = 0; i < 8; i++) {
    const off = i * 17;
    overlays.push(path(
      `M ${f(-446 + i * 6)},${f(42 + off * 0.3)} C ${f(-396 + i * 10)},${f(92 + off)} ${f(-306 + i * 16)},${f(136 + off * 0.5)} ${f(-210 + i * 22)},${f(158 - i * 5)}`,
      { fill: 'none', stroke: pal.top, 'stroke-width': 3, 'stroke-linecap': 'round', opacity: f(0.26 - i * 0.018, 3) }
    ));
  }
  // soft top highlight band
  overlays.push(path(
    'M -438,-30 C -382,-86 -300,-118 -226,-130 C -150,-152 -64,-146 12,-122 C 90,-100 152,-68 214,-40',
    { fill: 'none', stroke: pal.rim, 'stroke-width': 16, 'stroke-linecap': 'round', opacity: 0.12 }
  ));
  // star freckles
  for (const s of SPOTS) {
    // keep them inside the rough body silhouette (clip handles precise edge)
    const tw = 0.55 + 0.45 * Math.sin(t * s.sp + s.ph);
    const col = s.gold ? pal.accent : pal.star;
    overlays.push(circle(s.x, s.y, s.r * (0.8 + 0.25 * tw), { fill: col, opacity: f(clamp((0.32 + 0.5 * tw) * glow, 0, 1), 3) }));
    if (s.r > 3.6) overlays.push(circle(s.x, s.y, s.r * 2.7, { fill: col, opacity: f(0.1 * tw * glow, 3) }));
  }
  // constellation
  const C = [[-256, -70], [-178, -106], [-94, -112], [-16, -94], [54, -72], [124, -56], [194, -34]];
  let conLines = '';
  for (let i = 0; i < C.length - 1; i++) conLines += line(C[i][0], C[i][1], C[i + 1][0], C[i + 1][1], { stroke: pal.star, 'stroke-width': 2.2, 'stroke-linecap': 'round', opacity: 0.48 });
  const branch = [[-178, -106], [-216, -46], [-150, -16], [-94, -112]];
  for (let i = 0; i < branch.length - 1; i++) conLines += line(branch[i][0], branch[i][1], branch[i + 1][0], branch[i + 1][1], { stroke: pal.star, 'stroke-width': 1.8, 'stroke-linecap': 'round', opacity: 0.36 });
  const branch2 = [[54, -72], [84, 2], [144, 12], [124, -56]];
  for (let i = 0; i < branch2.length - 1; i++) conLines += line(branch2[i][0], branch2[i][1], branch2[i + 1][0], branch2[i + 1][1], { stroke: pal.star, 'stroke-width': 1.8, 'stroke-linecap': 'round', opacity: 0.36 });
  overlays.push(conLines);
  const conPulse = 0.72 + 0.28 * Math.sin(t * 1.6 + 0.4);
  for (let i = 0; i < C.length; i++) {
    const [cx, cy] = C[i];
    const tw = 0.75 + 0.25 * Math.sin(t * 2.1 + i * 1.9);
    overlays.push(star4(cx, cy, (9 + (i % 3) * 2.4) * tw, 0, pal.accent, conPulse, true));
    overlays.push(circle(cx, cy, 15, { fill: 'none', stroke: pal.star, 'stroke-width': 1.4, opacity: 0.28 }));
  }
  // the golden heart-mark (the fallen star's family crest)
  const heartX = -126;
  const heartY = 44;
  const hp = 0.8 + 0.2 * Math.sin(t * 2.4);
  overlays.push(circle(heartX, heartY, 34, { fill: `url(#wh-sing-${uid})`, opacity: f(0.45 * hp * glow, 3) }));
  overlays.push(path('M 0,12 C -26,-6 -30,-26 -14,-32 C -5,-35 0,-28 0,-22 C 0,-28 5,-35 14,-32 C 30,-26 26,-6 0,12 Z', {
    fill: 'none', stroke: pal.accent, 'stroke-width': 3.4, 'stroke-linejoin': 'round', opacity: 0.85,
  }).replace('<path ', `<path transform="translate(${heartX} ${heartY})" `));
  overlays.push(star4(heartX, heartY - 4, 9 * hp, 0, '#fff6d2', 0.95, true));

  // rim light along back
  overlays.push(path(
    'M -458,-8 C -420,-56 -360,-88 -300,-112 C -220,-144 -120,-154 -30,-136 C 56,-118 134,-82 200,-50 C 258,-24 300,-6 334,0',
    { fill: 'none', stroke: pal.rim, 'stroke-width': 5.5, 'stroke-linecap': 'round', opacity: 0.42 }
  ));
  // subtle body surface streak
  overlays.push(path('M -286,32 C -200,8 -90,2 20,16', { fill: 'none', stroke: pal.fine, 'stroke-width': 3, 'stroke-linecap': 'round', opacity: 0.2 }));

  const body = path(BODY_D, { fill: `url(#wh-body-${uid})`, stroke: pal.top, 'stroke-width': 2 }) +
    g('', overlays.join(''), { 'clip-path': `url(#wh-clip-${uid})` }) +
    // mouth line (drawn after overlays so it reads over the belly)
    path('M -464,32 C -430,58 -378,70 -314,70 C -290,69 -268,62 -248,50', { fill: 'none', stroke: pal.fine, 'stroke-width': 5, 'stroke-linecap': 'round', opacity: 0.62 }) +
    path('M -252,44 C -244,46 -240,54 -242,62', { fill: 'none', stroke: pal.fine, 'stroke-width': 4, 'stroke-linecap': 'round', opacity: 0.45 }) +
    whaleEye(eyeShut, t, uid, pal) +
    // tiny barnacle-like star clusters near jaw
    star4(-420, 54, 6, 10, pal.star, 0.55 * glow, false) +
    star4(-394, 74, 4, 0, pal.accent, 0.5 * glow, false);

  // near pectoral fin (in front of body, clipped? no, drawn over)
  const nearFin = g(`translate(-226 80) rotate(${f(finAngle + 4, 3)})`,
    path(FIN_FRONT_D, { fill: `url(#wh-fin-${uid})`, stroke: pal.top, 'stroke-width': 2, 'stroke-linejoin': 'round' }) +
    path('M 4,10 C 46,26 104,72 158,122', { fill: 'none', stroke: pal.rim, 'stroke-width': 3.2, 'stroke-linecap': 'round', opacity: 0.42 }) +
    path('M 18,28 C 50,48 88,78 124,108', { fill: 'none', stroke: pal.rim, 'stroke-width': 2.2, 'stroke-linecap': 'round', opacity: 0.25 }) +
    path('M 20,92 C 60,110 98,120 132,122', { fill: 'none', stroke: pal.top, 'stroke-width': 3, 'stroke-linecap': 'round', opacity: 0.3 }) +
    star4(34, 34, 6, 20, pal.star, 0.6 * glow, false)
  );

  // singing ripples (used when sing > 0)
  let singSvg = '';
  if (sing > 0.01) {
    for (let i = 0; i < 4; i++) {
      const u = ((t * 0.5 + i / 4) % 1 + 1) % 1;
      const rr = 70 + u * 270;
      singSvg += ellipse(-430, 55, rr * 0.7, rr * 0.42, { fill: 'none', stroke: pal.rim, 'stroke-width': 4 * (1 - u), opacity: f((1 - u) * 0.5 * sing, 3) });
    }
    singSvg += circle(-440, 50, 60, { fill: `url(#wh-sing-${uid})`, opacity: f(0.75 * sing, 3) });
  }

  const auraEl = aura > 0.01
    ? ellipse(-20, 20, 610, 300, { fill: `url(#wh-aura-${uid})`, opacity: f(aura * 0.9, 3) }) + ellipse(-40, 0, 390, 160, { fill: `url(#wh-sing-${uid})`, opacity: f(aura * 0.16 * glow, 3) })
    : '';

  const inner = auraEl + tail + farFin + dorsal + body + nearFin + singSvg;
  const sx = flip ? -scale : scale;
  return `<defs>${defs.join('')}</defs>` +
    g(`translate(${f(x)} ${f(y + bobY)}) rotate(${f(rot, 3)}) scale(${f(sx, 5)} ${f(scale, 5)})`, inner, { opacity: f(opacity, 3) });
}
