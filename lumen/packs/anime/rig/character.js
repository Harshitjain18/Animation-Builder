// Character bust assembly: composes appearance, hair, outfit, face, eyes and light.
import { clamp, mix, f, path, ellipse, line, lg } from '../../../core/svg.js';
import { FACE, BODY, MOODS, GAZE_VEC } from './constants.js';
import { strSeed, blinkAt } from './acting.js';
import { drawEye } from './eyes.js';
import { drawMouth } from './mouth.js';
import { hairBack, sideFalls, hairFront } from './hair.js';
import { torsoOutfit } from './outfits/index.js';
import { armForPose, gestureLayer } from './arms.js';
import { backView } from './back.js';
import { characterColors } from './appearance.js';

/**
 * Draw one character bust. Returns an SVG <g> positioned at (x, y) with head centre there.
 * opt: { id, char, palette, time, t, tg, x, y, scale, flip, back, expression, pose, gesture,
 *        gaze, eyes, speech, windup, drive, rimSide, noDefs }
 */
export function characterRig(opt) {
  const { id, char, palette: p, time = 'dusk', tg = 0, x = 640, y = 360, scale = 1, flip = false } = opt;
  const pose = opt.pose || 'stand';
  const expression = MOODS[opt.expression] ? opt.expression : 'neutral';
  const mood = MOODS[expression] || MOODS.neutral;
  const uid = String(id).replace(/[^A-Za-z0-9_-]/g, '') || 'char';
  const seed = (strSeed(id) % 997) / 997;
  const speech = opt.speech || { talking: false, amp: 0, shape: null };

  const cols = characterColors(char, p, time);


  let sway = Math.sin(tg * 1.7 + seed * 6.28) * 2.2;
  if (pose === 'run') sway += 4.2;
  if (pose === 'turn') sway += 2.4;
  if (pose === 'walk') sway += Math.sin(tg * 4.2 + seed * 6.28 + 0.6) * 3.0;
  if (pose === 'bow') sway += 6.0 + Math.sin(tg * 3.1 + seed * 5) * 2.2;
  const bob = Math.sin(tg * 1.45 + seed * 4.1) * 2.2;

  const windup = clamp(Number(opt.windup) || 0, 0, 1);
  const drive = clamp(Number(opt.drive) || 0, 0, 1);
  sway += 4.0 * drive - 3.4 * windup;
  let rot = 0, dx = 0, dy = 0;
  if (pose === 'lookUp') { rot = -3.5; dy = -8; }
  else if (pose === 'turn') { rot = 3.2; dx = -6; }
  else if (pose === 'run') { rot = 7; dx = 10; dy = -4; }
  else if (pose === 'reach') { rot = -2; dx = -4; }
  else if (pose === 'walk') {
    const ph = tg * 4.2 + seed * 6.28;
    rot = 2.4 * Math.sin(ph);
    dx = 6 * Math.sin(tg * 2.1 + seed * 4.1);
    dy = -4 * Math.abs(Math.sin(ph));
  } else if (pose === 'bow') { rot = 4; dy = 18; }
  if (drive !== 0 || windup !== 0) {
    // Anticipation pulls opposite the action; the drive follows through into contact.
    const vec = pose === 'run' ? { x: 20, y: -4, r: 3 }
      : pose === 'reach' ? { x: -8, y: -2, r: -2 }
      : pose === 'turn' ? { x: -10, y: 0, r: 2 }
      : pose === 'walk' ? { x: 8, y: -2, r: 1.5 }
      : pose === 'bow' ? { x: 0, y: 16, r: 3 }
      : { x: 0, y: -2, r: 1 };
    const k = drive - windup;
    dx += vec.x * k;
    dy += vec.y * k + 4 * windup;
    rot += vec.r * k + 2 * windup;
  }
  // Gaze: optional world-space direction override ('partner' is resolved in shots.js).
  const gaze = opt.gaze && GAZE_VEC[opt.gaze] ? opt.gaze : 'camera';
  const gv = GAZE_VEC[gaze];
  let look;
  if (gaze !== 'camera') {
    look = { x: flip ? -gv.x : gv.x, y: gv.y };
    dx += gv.x * 4;
    dy += gv.y * 3;
    rot += gv.x * 1.2 + gv.y * 1.2;
  } else {
    look = pose === 'lookUp' ? { x: 0, y: -1 } : pose === 'turn' ? { x: 1, y: 0 } : { x: 0, y: 0 };
  }
  // Eyelid state: auto follows the blinking/mood rig; others override openness.
  const eyeMode = ['auto', 'half', 'narrow', 'wide', 'closed'].includes(opt.eyes) ? opt.eyes : 'auto';
  const blinkMul = eyeMode === 'half' ? 0.55 : eyeMode === 'narrow' ? 0.42 : eyeMode === 'wide' ? 1.2 : 1;
  const blink = eyeMode === 'closed' ? 0 : blinkAt(tg, seed * 10 + 1.3) * blinkMul;
  const browLid = eyeMode === 'half' ? 1 : eyeMode === 'narrow' ? 2 : eyeMode === 'closed' ? 1 : 0;
  const browWide = eyeMode === 'wide' ? -3 : 0;
  const hairStyle = char.hair || 'long';
  const outfitStyle = char.outfit || 'sailor';

  if (opt.back) {
    const s = backView(hairStyle, char, cols, outfitStyle, sway, seed, tg, p, time);
    return `<g transform="translate(${f(x + dx)} ${f(y + dy + bob)}) rotate(${f(rot, 2)}) scale(${f(flip ? -scale : scale, 4)} ${f(scale, 4)})">${s}</g>`;
  }

  // per-character defs: eye clips, face/body clips, iris gradients
  const irisStops = [[0, cols.eyeDeep], [0.32, cols.eye], [0.66, cols.eyeMid], [0.88, cols.eyeGlow], [1, mix(cols.eyeGlow, '#ffffff', 0.35)]];
  let defs =
    `<clipPath id="an-eye-${uid}-r"><ellipse cx="0" cy="0" rx="27" ry="30.5"/></clipPath>` +
    `<clipPath id="an-eye-${uid}-l"><ellipse cx="0" cy="0" rx="27" ry="30.5"/></clipPath>` +
    `<clipPath id="an-face-${uid}"><path d="${FACE}"/></clipPath>` +
    `<clipPath id="an-body-${uid}"><path d="${BODY}"/></clipPath>` +
    lg(`an-iris-${uid}-r`, irisStops) +
    lg(`an-iris-${uid}-l`, irisStops);

  let s = '';
  // ---- behind body: hair back + ponytail / twin tails (shared follow-through sway)
  const tailAng = 2.8 * Math.sin(tg * 1.9 + seed * 5);
  s += `<g transform="rotate(${f(sway * 0.5, 2)} 0 -70)">${hairBack(hairStyle, cols, tailAng)}</g>`;

  // ---- neck + cast shadow from the chin
  s += path('M -26 100 L -30 172 C -12 186 12 186 30 172 L 26 100 Z', { fill: cols.skin });
  s += path('M -26 102 Q 0 132 26 102 L 26 96 L -26 96 Z', { fill: cols.skinDeep, opacity: 0.5 });
  s += path('M 12 104 C 20 116 24 130 24 146 C 28 126 26 110 20 100 Z', { fill: cols.skinShade, opacity: 0.5 });

  // ---- torso outfit + pose arm + gesture layer
  s += torsoOutfit(outfitStyle, cols, uid);
  s += armForPose(pose, cols, sway);
  const gesture = opt.gesture || 'none';
  if (gesture !== 'none') s += gestureLayer(gesture, cols, tg, seed, pose, sway);

  // ---- side locks over the shoulders, then face
  s += sideFalls(hairStyle, cols, sway);
  // ears (with inner shade)
  for (const sx of [-1, 1]) {
    s += ellipse(95 * sx, 14, 14, 22, { fill: cols.skin });
    s += ellipse(97 * sx, 16, 7, 12, { fill: cols.skinShade, opacity: 0.6 });
  }
  s += path(FACE, { fill: cols.skin });
  // clipped face shading: fringe cast shadow, left-side cool cel shadow, cheek light
  s += `<g clip-path="url(#an-face-${uid})">` +
    path('M -98 -34 C -72 -48 -38 -54 0 -48 C 38 -54 72 -48 98 -34 L 98 -140 L -98 -140 Z', { fill: cols.skinShade, opacity: 0.5 }) +
    path('M -94 -24 C -86 10 -82 42 -76 68 C -70 88 -58 104 -44 116 C -58 100 -66 78 -68 48 C -70 16 -76 -16 -84 -42 Z', { fill: cols.skinShade, opacity: 0.58 }) +
    path('M -54 112 C -36 128 -16 134 0 136 C -20 138 -42 126 -54 112 Z', { fill: cols.skinDeep, opacity: 0.26 }) +
    path('M 56 24 C 72 34 82 48 86 64 C 80 48 72 36 58 28 Z', { fill: cols.rim, opacity: 0.28 }) +
    '</g>';
  // blush + hatch strokes
  const blushOp = f(clamp(mood.blush + (speech.talking ? 0.06 : 0), 0, 0.6), 2);
  for (const sx of [-1, 1]) {
    s += ellipse(60 * sx, 48, 20, 8.5, { fill: '#ff8fa3', opacity: blushOp });
    s += ellipse(57 * sx, 45, 10, 3.4, { fill: '#ffd0d8', opacity: blushOp * 0.8 });
  }
  if (clamp(mood.blush, 0, 0.6) > 0.18) {
    for (const bx of [-60, 60]) for (let k = -1; k <= 1; k++) {
      s += line(bx + k * 7 - 3, 51, bx + k * 7 + 3, 43, { stroke: '#ff6f8b', 'stroke-width': 1.6, opacity: 0.5, 'stroke-linecap': 'round' });
    }
  }
  // nose
  s += path('M 2 44 L 6 55 L -1 58', { fill: 'none', stroke: cols.skinDeep, 'stroke-width': 2.2, opacity: 0.58, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  s += line(-1, 55, 1, 57, { stroke: cols.skinLight, 'stroke-width': 1.6, opacity: 0.6, 'stroke-linecap': 'round' });
  // eyes
  s += drawEye(uid, 'l', mood, blink, cols, look, eyeMode);
  s += drawEye(uid, 'r', mood, blink, cols, look, eyeMode);
  // brows: tapered stroke with a subtle inner shadow
  const browPath = 'M -26 3 C -15 -6 10 -7 26 -1';
  const browCol = mix(cols.hair, cols.line, 0.3);
  const browY = -46 + mood.browY + browLid + browWide;
  for (const [sx, rr] of [[-1, 1], [1, -1]]) {
    s += `<g transform="translate(${42 * sx} ${f(browY, 1)}) rotate(${f(mood.browRot * rr, 1)})">` +
      path(browPath, { fill: 'none', stroke: browCol, 'stroke-width': 5.4, 'stroke-linecap': 'round' }) +
      path('M 2 -1 C 12 -4 20 -3 24 0', { fill: 'none', stroke: cols.hairHi, 'stroke-width': 1.6, opacity: 0.35, 'stroke-linecap': 'round' }) +
      '</g>';
  }
  // mouth + lower lip hint
  s += drawMouth(expression, speech, cols);
  s += path('M -7 93 Q 0 96 7 93', { fill: 'none', stroke: cols.skinDeep, 'stroke-width': 2, opacity: 0.42, 'stroke-linecap': 'round' });
  s += ellipse(0, 96, 5, 2.2, { fill: '#ffffff', opacity: 0.22 });

  // ---- front hair: sculpted cap + tapered fringe locks + gloss + ahoge
  s += hairFront(hairStyle, cols, char.ahoge, sway);

  // ---- key-side rim light (sun/moon side, right edge before flip)
  const rimOp = time === 'night' ? 0.62 : time === 'day' ? 0.34 : 0.52;
  s += path('M 70 -138 C 106 -120 124 -86 126 -44 C 122 -88 102 -118 64 -134 Z', { fill: p.rim, opacity: rimOp });
  s += path('M 102 -64 C 114 -38 118 -14 116 6 C 110 -16 104 -38 92 -58 Z', { fill: p.rim, opacity: rimOp * 0.7 });
  s += path('M 86 20 C 92 38 89 62 76 82 C 84 58 86 38 82 22 Z', { fill: p.rim, opacity: rimOp * 0.8 });
  s += path('M 150 182 C 178 198 194 230 202 282 C 190 240 170 212 142 192 Z', { fill: p.rim, opacity: rimOp * 0.75 });
  s += path('M 108 240 C 140 266 168 294 188 330 C 162 304 136 280 104 256 Z', { fill: cols.outfitLight, opacity: 0.26 });

  return `<g transform="translate(${f(x + dx)} ${f(y + dy + bob)}) rotate(${f(rot, 2)}) scale(${f(flip ? -scale : scale, 4)} ${f(scale, 4)})">${opt.noDefs ? '' : `<defs>${defs}</defs>`}${s}</g>`;
}
