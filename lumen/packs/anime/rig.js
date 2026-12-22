// Character bust rig for the built-in anime visual pack.
// Pure SVG, deterministic, no external assets. Local origin = head centre; face spans
// y -124..134 and the torso continues to y ~430 (the caller positions/scales the bust).
import { clamp, lerp, mix, shade, f, path, ellipse, circle, rect, line, hash } from '../../core/svg.js';

const FACE = 'M 0 -124 C 52 -124 92 -92 94 -34 C 96 12 88 52 66 84 C 44 112 20 130 0 134 C -20 130 -44 112 -66 84 C -88 52 -96 12 -94 -34 C -92 -92 -52 -124 0 -124 Z';

const MOODS = {
  neutral: { eye: 1, browY: 0, browRot: 0, blush: 0.12, mouth: 'neutral' },
  soft: { eye: 0.8, browY: 1, browRot: -2, blush: 0.26, mouth: 'soft' },
  smile: { eye: 0.94, browY: -1, browRot: -3, blush: 0.32, mouth: 'smile' },
  resolve: { eye: 0.76, browY: 3, browRot: 12, blush: 0.08, mouth: 'resolve' },
  sad: { eye: 0.9, browY: -2, browRot: -12, blush: 0.16, mouth: 'sad' },
  surprise: { eye: 1.1, browY: -8, browRot: -4, blush: 0.16, mouth: 'surprise', irisScale: 0.84 },
  angry: { eye: 0.7, browY: 4, browRot: 15, blush: 0.1, mouth: 'angry' },
};

// Legacy TTS visemes (lumen/audio/voice.py VOWELS) mapped onto Rhubarb mouth shapes.
// A pressed (M/B/P), B clenched teeth, C open, D wide, E round, F puckered,
// G teeth on lower lip (F/V), H tongue, X idle rest.
export const RHUBARB_FROM_LEGACY = { A: 'D', E: 'B', O: 'E', U: 'F', F: 'G', M: 'A' };
const RHUBARB_SHAPES = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'X'];
const GAZE_VEC = {
  camera: { x: 0, y: 0 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 },
  up: { x: 0, y: -1 }, down: { x: 0, y: 1 },
};

function strSeed(id) {
  let h = 0;
  const s = String(id || 'x');
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) >>> 0;
  return h;
}

// Lip-sync state for a speaker from the compiled cue's envelope + viseme words.
export function speechAt(ctx, speaker) {
  const { shot, tg } = ctx;
  for (const c of shot.dialogue || []) {
    if (c.speaker !== speaker) continue;
    if (!c.envelope) continue;
    const rate = c.envRate || 30;
    const dur = c.envelope.length / rate;
    if (tg < c.start - 0.04 || tg > c.start + dur + 0.06) continue;
    const lt = tg - c.start;
    const fi = clamp(lt * rate, 0, c.envelope.length - 1);
    const i0 = Math.floor(fi);
    const i1 = Math.min(c.envelope.length - 1, i0 + 1);
    const amp = lerp(c.envelope[i0] ?? 0, c.envelope[i1] ?? 0, fi - i0);
    let shape = null;
    if (c.words) {
      for (const w of c.words) {
        if (lt >= w.start - 0.01 && lt <= w.end + 0.035) {
          const p = clamp((lt - w.start) / Math.max(0.04, w.end - w.start));
          for (const seg of w.vis || []) {
            if (p >= seg[1] - 0.001 && p <= seg[2] + 0.001) { shape = seg[0]; break; }
          }
          if (!shape && w.vis && w.vis.length) shape = w.vis[Math.min(w.vis.length - 1, Math.floor(p * w.vis.length))][0];
          break;
        }
      }
    }
    let outShape = shape || 'C';
    if (c.visemeSet === 'rhubarb') {
      if (!RHUBARB_SHAPES.includes(outShape)) outShape = RHUBARB_FROM_LEGACY[outShape] || 'C';
    } else {
      outShape = RHUBARB_FROM_LEGACY[outShape] || (RHUBARB_SHAPES.includes(outShape) ? outShape : 'C');
    }
    return { talking: amp > 0.07, amp, shape: outShape, cue: c, lt, dur };
  }
  return { talking: false, amp: 0, shape: null, cue: null, lt: 0, dur: 0 };
}

export function blinkAt(t, seed = 1, period = 4.2) {
  const p = period + hash(seed * 3.71 + 0.3) * 1.6;
  const off = hash(seed * 9.13 + 1.7) * p;
  const u = (((t + off) % p) + p) % p;
  const d = 0.13;
  if (u < d) return 1 - 0.94 * Math.sin((u / d) * Math.PI);
  return 1;
}

function drawEye(uid, side, mood, blink, cols, look, lidMode = 'auto') {
  const er = clamp(mood.eye * blink, 0, 1.3);
  const isc = (mood.irisScale || 1) * (lidMode === 'wide' ? 1.08 : 1);
  const lx = side === 'r' ? look.x : -look.x;
  const ix = lx * 5;
  const iy = look.y * 5;
  const clipId = `an-eye-${uid}-${side}`;
  const mirror = side === 'l' ? ' scale(-1 1)' : '';
  const cx = side === 'r' ? 42 : -42;
  if (er < 0.18) {
    return `<g transform="translate(${cx} 14)${mirror}">` +
      path('M -26 2 C -12 14 10 14 26 2', { fill: 'none', stroke: cols.line, 'stroke-width': 5, 'stroke-linecap': 'round' }) +
      '</g>';
  }
  const r = (v) => f(v, 1);
  const lowerLid = lidMode === 'narrow'
    ? path('M -21 25 C -10 31 10 31 21 25', { fill: 'none', stroke: cols.line, 'stroke-width': 3.2, opacity: 0.75, 'stroke-linecap': 'round' })
    : '';
  return `<g transform="translate(${cx} 14)${mirror}">` +
    `<g transform="scale(1 ${f(er, 3)})">` +
    ellipse(0, 0, 26, 30, { fill: '#fffdf8' }) +
    `<g clip-path="url(#${clipId})">` +
    ellipse(ix, 2 + iy, 20 * isc, 25 * isc, { fill: cols.eye }) +
    ellipse(ix, 14 + iy, 20 * isc, 15 * isc, { fill: cols.eyeDeep, opacity: 0.85 }) +
    ellipse(ix, 2 + iy, 8.5 * isc, 13 * isc, { fill: '#1b1324' }) +
    circle(ix - 7, -9 + iy, 6 * isc, { fill: '#ffffff', opacity: 0.96 }) +
    circle(ix + 8, 10 + iy, 3.2 * isc, { fill: '#ffffff', opacity: 0.78 }) +
    ellipse(ix, 18 + iy, 10 * isc, 4.5 * isc, { fill: cols.eyeGlow, opacity: 0.72 }) +
    '</g>' +
    path('M -29 -6 C -28 -30 -10 -37 6 -34 C 20 -32 29 -22 31 -8 C 24 -23 10 -29 -3 -29 C -15 -29 -23 -20 -29 -6 Z', { fill: cols.line }) +
    path('M 23 -23 L 36 -31 L 32 -14 Z', { fill: cols.line }) +
    path('M -18 27 C -8 32 8 32 18 27', { fill: 'none', stroke: cols.line, 'stroke-width': 2.2, opacity: 0.4, 'stroke-linecap': 'round' }) +
    '</g>' + lowerLid + '</g>';
}

function drawMouth(expression, speech, cols) {
  const lip = cols.line;
  const inner = '#5a2438';
  const tongue = '#d96a7e';
  if (speech && speech.talking) {
    const op = 0.55 + 0.45 * clamp(speech.amp, 0, 1);
    const shape = speech.shape || 'C';
    const open = (rx, ry) => {
      const h = ry * op;
      let s = ellipse(0, 78 + h * 0.25, rx, h, { fill: inner, stroke: lip, 'stroke-width': 3 });
      if (h > 6) s += ellipse(0, 80 + h * 0.55, rx * 0.62, h * 0.38, { fill: tongue, opacity: 0.85 });
      return s;
    };
    // Rhubarb-style mouth shapes (A-H, X rest).
    if (shape === 'A') {
      return path('M -16 78 Q 0 80 16 78', { fill: 'none', stroke: lip, 'stroke-width': 4.2, 'stroke-linecap': 'round' }) +
        path('M -10 73 Q 0 75 10 73', { fill: 'none', stroke: lip, 'stroke-width': 2, opacity: 0.45, 'stroke-linecap': 'round' });
    }
    if (shape === 'B') {
      const h = 3 + 3 * op;
      return path(`M -18 ${f(78 - h)} Q 0 ${f(75 - h)} 18 ${f(78 - h)} L 17 ${f(78 + h)} Q 0 ${f(81 + h)} -17 ${f(78 + h)} Z`, { fill: '#fffdf8', stroke: lip, 'stroke-width': 2.6, 'stroke-linejoin': 'round' }) +
        line(-13, 79, 13, 79, { stroke: lip, 'stroke-width': 1.3, opacity: 0.4 }) +
        line(-13, 80 + h * 0.35, 13, 80 + h * 0.35, { stroke: lip, 'stroke-width': 1.2, opacity: 0.28 });
    }
    if (shape === 'C') return open(15, 11);
    if (shape === 'D') return open(19, 16);
    if (shape === 'E') return open(12.5, 14);
    if (shape === 'F') return open(8.5, 10);
    if (shape === 'G') {
      return path('M -14 72 L 14 72 L 11 85 Q 0 89 -11 85 Z', { fill: inner, stroke: lip, 'stroke-width': 3 }) +
        rect(-10, 72.5, 20, 5, { rx: 1.5, fill: '#fffdf8' });
    }
    if (shape === 'H') {
      const h = 11 + 3 * op;
      let s = ellipse(0, 78 + h * 0.25, 18, h, { fill: inner, stroke: lip, 'stroke-width': 3 });
      s += ellipse(0, 75 + h * 0.8, 10, h * 0.42, { fill: tongue, opacity: 0.9 });
      s += line(-7, 69 + h * 0.9, -1, 74 + h * 0.9, { stroke: '#fffdf8', 'stroke-width': 1.6, opacity: 0.5, 'stroke-linecap': 'round' });
      return s;
    }
    return path('M -13 78 Q 0 81 13 78', { fill: 'none', stroke: lip, 'stroke-width': 3.6, 'stroke-linecap': 'round' });
  }
  switch (expression) {
    case 'smile':
      return path('M -20 73 Q 0 93 20 73 Q 0 83 -20 73 Z', { fill: inner, stroke: lip, 'stroke-width': 3, 'stroke-linejoin': 'round' });
    case 'soft':
      return path('M -12 75 Q 0 83 12 75', { fill: 'none', stroke: lip, 'stroke-width': 3.4, 'stroke-linecap': 'round' });
    case 'sad':
      return path('M -11 82 Q 0 75 11 82', { fill: 'none', stroke: lip, 'stroke-width': 3.2, 'stroke-linecap': 'round' });
    case 'surprise':
      return ellipse(0, 80, 7, 9, { fill: inner, stroke: lip, 'stroke-width': 3 });
    case 'angry':
      return path('M -14 81 Q 0 73 14 81', { fill: 'none', stroke: lip, 'stroke-width': 3.6, 'stroke-linecap': 'round' });
    case 'resolve':
      return path('M -13 78 L 13 77', { fill: 'none', stroke: lip, 'stroke-width': 4, 'stroke-linecap': 'round' });
    default:
      return path('M -12 77 Q 0 82 12 77', { fill: 'none', stroke: lip, 'stroke-width': 3.4, 'stroke-linecap': 'round' });
  }
}

function hairBack(style, cols) {
  const h = cols.hair;
  const sh = cols.hairSh;
  if (style === 'bob') {
    return path('M -114 -56 C -150 0 -148 92 -118 140 C -92 162 -54 150 -36 120 L 36 120 C 54 150 92 162 118 140 C 148 92 150 0 114 -56 Z', { fill: h }) +
      path('M -114 60 C -108 100 -94 128 -70 142 C -98 138 -122 110 -126 66 Z', { fill: sh, opacity: 0.55 });
  }
  if (style === 'short') {
    return path('M -110 -60 C -136 -10 -132 56 -108 92 C -88 104 -64 90 -56 64 L 56 64 C 64 90 88 104 108 92 C 132 56 136 -10 110 -60 Z', { fill: h }) +
      path('M 108 40 C 116 68 112 84 98 96 C 122 86 130 60 124 20 Z', { fill: sh, opacity: 0.5 });
  }
  // long + ponytail/twin share a soft back mass
  return path('M -112 -60 C -148 -10 -156 110 -142 236 C -136 292 -110 322 -78 310 L -40 286 L 40 286 L 80 312 C 110 324 138 294 144 238 C 158 110 148 -10 112 -60 Z', { fill: h }) +
    path('M 110 30 C 130 106 132 206 110 288 C 140 274 156 200 148 112 C 144 76 134 44 120 18 Z', { fill: sh, opacity: 0.5 });
}

function sideFalls(style, cols, sway) {
  const h = cols.hair;
  const hi = cols.hairHi;
  let s = '';
  if (style === 'long') {
    const lock = path('M -94 -44 C -112 20 -124 110 -118 200 C -114 268 -100 316 -84 350 C -72 300 -76 230 -74 160 C -72 88 -76 24 -68 -26 C -78 -42 -88 -46 -94 -44 Z', { fill: h }) +
      path('M -104 40 C -112 100 -114 170 -106 240', { fill: 'none', stroke: hi, 'stroke-width': 5, opacity: 0.4, 'stroke-linecap': 'round' });
    s += `<g transform="rotate(${f(sway * 0.6, 2)} -90 -40)">${lock}</g>`;
    s += `<g transform="scale(-1 1) rotate(${f(sway * 0.5, 2)} -90 -40)">${lock}</g>`;
  } else if (style === 'bob') {
    const lock = path('M -96 -42 C -114 8 -118 66 -104 108 C -94 130 -78 140 -68 128 C -76 96 -78 50 -70 8 C -78 -20 -88 -36 -96 -42 Z', { fill: h });
    s += `<g transform="rotate(${f(sway * 0.4, 2)} -90 -40)">${lock}</g>`;
    s += `<g transform="scale(-1 1) rotate(${f(sway * 0.4, 2)} -90 -40)">${lock}</g>`;
  } else {
    const lock = path('M -98 -40 C -114 0 -114 44 -102 70 C -94 84 -82 86 -76 74 C -82 48 -82 12 -74 -14 C -80 -28 -90 -36 -98 -40 Z', { fill: h });
    s += `<g transform="rotate(${f(sway * 0.4, 2)} -92 -40)">${lock}</g>`;
    s += `<g transform="scale(-1 1) rotate(${f(sway * 0.4, 2)} -92 -40)">${lock}</g>`;
  }
  return s;
}

function torsoOutfit(style, cols) {
  const base = cols.outfit;
  const dk = cols.outfitDark;
  const dp = cols.outfitDeep;
  const lt = cols.outfitLight;
  const ac = cols.accent;
  const acD = cols.accentDark;
  const skin = cols.skin;
  const line = cols.line;
  const body = 'M -46 148 C -94 154 -150 176 -178 214 C -196 240 -206 320 -214 430 L 214 430 C 206 320 196 240 178 214 C 150 176 94 154 46 148 Z';
  let s = path(body, { fill: base });
  // soft cel shadow on the right side of the torso
  s += path('M 46 148 C 94 154 150 176 178 214 C 196 240 206 320 214 430 L 118 430 C 126 320 116 232 84 186 C 68 164 58 152 46 148 Z', { fill: dk, opacity: 0.6 });

  if (style === 'sailor') {
    s += path('M -46 148 C -90 154 -140 172 -166 204 L -112 250 L 0 300 L 112 250 L 166 204 C 140 172 90 154 46 148 Z', { fill: dk });
    s += path('M -40 152 L 0 268 L 40 152 Z', { fill: skin });
    s += path('M -46 148 L -108 178 L -70 224 L -4 274', { fill: 'none', stroke: lt, 'stroke-width': 5, opacity: 0.75, 'stroke-linejoin': 'round' });
    s += path('M 46 148 L 108 178 L 70 224 L 4 274', { fill: 'none', stroke: lt, 'stroke-width': 5, opacity: 0.75, 'stroke-linejoin': 'round' });
    s += path('M -42 288 L 0 274 L -16 322 Z', { fill: ac });
    s += path('M 42 288 L 0 274 L 16 322 Z', { fill: ac });
    s += path('M -8 314 L -26 358 L -6 352 Z', { fill: acD });
    s += path('M 8 314 L 26 358 L 6 352 Z', { fill: acD });
    s += circle(0, 288, 15, { fill: ac, stroke: acD, 'stroke-width': 2 });
  } else if (style === 'coat') {
    s += path('M -46 148 C -86 154 -128 170 -156 196 L -70 420 L -40 420 L -8 260 Z', { fill: lt, opacity: 0.9 });
    s += path('M 46 148 C 86 154 128 170 156 196 L 70 420 L 40 420 L 8 260 Z', { fill: lt, opacity: 0.78 });
    s += path('M -24 152 L 0 266 L 24 152 Z', { fill: ac });
    s += path('M 0 152 L 0 420', { stroke: dp, 'stroke-width': 4, opacity: 0.55 });
    s += circle(-10, 320, 8, { fill: acD }) + circle(-10, 376, 8, { fill: acD });
    s += path('M -46 146 C -96 152 -148 174 -176 210 L -150 224 C -126 190 -88 168 -44 160 Z', { fill: dk });
    s += path('M 46 146 C 96 152 148 174 176 210 L 150 224 C 126 190 88 168 44 160 Z', { fill: dk });
  } else if (style === 'hoodie') {
    s += path('M -74 150 C -98 106 -60 84 0 92 C 60 84 98 106 74 150 C 40 170 -40 170 -74 150 Z', { fill: dk });
    s += path('M -84 356 L 84 356 L 96 428 L -96 428 Z', { fill: dk, opacity: 0.55 });
    s += path('M -16 158 C -22 210 -20 258 -14 292', { fill: 'none', stroke: lt, 'stroke-width': 5, 'stroke-linecap': 'round' });
    s += path('M 16 158 C 22 210 20 258 14 292', { fill: 'none', stroke: lt, 'stroke-width': 5, 'stroke-linecap': 'round' });
    s += circle(-14, 296, 7, { fill: ac }) + circle(14, 296, 7, { fill: ac });
  } else if (style === 'dress') {
    s += path('M -44 150 C -26 196 26 196 44 150 Z', { fill: skin });
    s += path('M -20 162 C -10 174 10 174 20 162', { fill: 'none', stroke: cols.skinShade, 'stroke-width': 2, opacity: 0.5 });
    s += ellipse(-152, 228, 54, 66, { fill: lt });
    s += ellipse(152, 228, 54, 66, { fill: lt });
    s += rect(-160, 344, 320, 22, { rx: 8, fill: ac });
    s += path('M 0 356 L -34 396 L -8 400 L 0 372 L 8 400 L 34 396 Z', { fill: acD });
    s += circle(0, 356, 13, { fill: ac, stroke: acD, 'stroke-width': 2 });
  } else {
    // shirt + tie
    s += path('M -42 150 L -6 190 L -34 208 Z', { fill: lt });
    s += path('M 42 150 L 6 190 L 34 208 Z', { fill: lt });
    s += path('M 0 190 L 0 420', { stroke: dp, 'stroke-width': 3, opacity: 0.45 });
    s += path('M -8 188 L 0 208 L 8 188 L 15 282 L 0 302 L -15 282 Z', { fill: ac });
    s += circle(0, 236, 5, { fill: acD, opacity: 0.6 }) + circle(0, 346, 7, { fill: acD }) + circle(0, 392, 7, { fill: acD });
  }
  s += path(body, { fill: 'none', stroke: line, 'stroke-width': 3, opacity: 0.28 });
  return s;
}

function reachArm(cols, ang) {
  const sleeve = 'M -140 236 C -180 200 -220 150 -236 92';
  return `<g transform="rotate(${f(ang, 2)} -140 236)">` +
    path(sleeve, { fill: 'none', stroke: cols.outfitDark, 'stroke-width': 58, 'stroke-linecap': 'round' }) +
    path(sleeve, { fill: 'none', stroke: cols.outfit, 'stroke-width': 52, 'stroke-linecap': 'round' }) +
    circle(-236, 92, 29, { fill: cols.outfitLight, stroke: cols.outfitDark, 'stroke-width': 2 }) +
    circle(-246, 60, 27, { fill: cols.skin }) +
    ellipse(-220, 54, 10, 17, { fill: cols.skin, transform: 'rotate(24 -220 54)' }) +
    '</g>';
}

function pointArm(cols) {
  const sleeve = 'M 156 236 C 218 222 276 208 326 202';
  return path(sleeve, { fill: 'none', stroke: cols.outfitDark, 'stroke-width': 56, 'stroke-linecap': 'round' }) +
    path(sleeve, { fill: 'none', stroke: cols.outfit, 'stroke-width': 50, 'stroke-linecap': 'round' }) +
    circle(330, 200, 27, { fill: cols.outfitLight, stroke: cols.outfitDark, 'stroke-width': 2 }) +
    circle(356, 198, 25, { fill: cols.skin }) +
    path('M 368 188 L 404 184', { fill: 'none', stroke: cols.skin, 'stroke-width': 16, 'stroke-linecap': 'round' });
}

function armForPose(pose, cols, sway) {
  if (pose === 'reach') return reachArm(cols, sway * 1.6);
  if (pose === 'point') return pointArm(cols);
  if (pose === 'run') {
    const sleeve = 'M 156 236 C 206 252 224 300 200 340';
    return path(sleeve, { fill: 'none', stroke: cols.outfitDark, 'stroke-width': 54, 'stroke-linecap': 'round' }) +
      path(sleeve, { fill: 'none', stroke: cols.outfit, 'stroke-width': 48, 'stroke-linecap': 'round' }) +
      circle(198, 344, 27, { fill: cols.outfitLight, stroke: cols.outfitDark, 'stroke-width': 2 }) +
      circle(186, 376, 26, { fill: cols.skin });
  }
  return '';
}

// Hand/arm gesture layers, drawn over the torso after the pose arm and before the face.
function gestureLayer(gesture, cols, tg, seed, pose, sway) {
  if (!gesture || gesture === 'none') return '';
  if (gesture === 'wave') {
    const ang = Math.sin(tg * 7.2 + seed * 6.28) * 14;
    const sleeve = 'M 156 236 C 196 204 230 162 246 108';
    return `<g transform="rotate(${f(ang, 2)} 156 236)">` +
      path(sleeve, { fill: 'none', stroke: cols.outfitDark, 'stroke-width': 56, 'stroke-linecap': 'round' }) +
      path(sleeve, { fill: 'none', stroke: cols.outfit, 'stroke-width': 50, 'stroke-linecap': 'round' }) +
      circle(248, 102, 27, { fill: cols.outfitLight, stroke: cols.outfitDark, 'stroke-width': 2 }) +
      circle(256, 68, 26, { fill: cols.skin }) +
      path('M 238 52 L 226 30', { fill: 'none', stroke: cols.skin, 'stroke-width': 10, 'stroke-linecap': 'round' }) +
      path('M 256 46 L 256 22', { fill: 'none', stroke: cols.skin, 'stroke-width': 10, 'stroke-linecap': 'round' }) +
      path('M 274 52 L 288 32', { fill: 'none', stroke: cols.skin, 'stroke-width': 10, 'stroke-linecap': 'round' }) +
      '</g>';
  }
  if (gesture === 'point') return pose === 'point' ? '' : pointArm(cols);
  if (gesture === 'handOnHip') {
    const upper = 'M 156 236 C 208 244 246 282 246 326';
    const fore = 'M 244 326 C 234 366 198 392 162 398';
    return path(upper, { fill: 'none', stroke: cols.outfitDark, 'stroke-width': 54, 'stroke-linecap': 'round' }) +
      path(upper, { fill: 'none', stroke: cols.outfit, 'stroke-width': 48, 'stroke-linecap': 'round' }) +
      path(fore, { fill: 'none', stroke: cols.outfitDark, 'stroke-width': 50, 'stroke-linecap': 'round' }) +
      path(fore, { fill: 'none', stroke: cols.outfit, 'stroke-width': 44, 'stroke-linecap': 'round' }) +
      circle(150, 400, 25, { fill: cols.skin });
  }
  if (gesture === 'bothArms') {
    const ang = sway * 1.2;
    return reachArm(cols, ang) + `<g transform="scale(-1 1)">${reachArm(cols, ang)}</g>`;
  }
  if (gesture === 'handToHeart') {
    const upper = 'M 156 236 C 186 294 132 330 62 310';
    const fore = 'M 62 310 C 44 302 30 294 16 286';
    return path(upper, { fill: 'none', stroke: cols.outfitDark, 'stroke-width': 54, 'stroke-linecap': 'round' }) +
      path(upper, { fill: 'none', stroke: cols.outfit, 'stroke-width': 48, 'stroke-linecap': 'round' }) +
      path(fore, { fill: 'none', stroke: cols.outfitDark, 'stroke-width': 46, 'stroke-linecap': 'round' }) +
      path(fore, { fill: 'none', stroke: cols.outfit, 'stroke-width': 40, 'stroke-linecap': 'round' }) +
      circle(6, 282, 25, { fill: cols.skin }) +
      ellipse(-6, 262, 8, 15, { fill: cols.skin, transform: 'rotate(-26 -6 262)' });
  }
  return '';
}

// Back-of-head view for over-the-shoulder staging: hair, shoulders and outfit from
// behind (no face). Uses the same sway/tail motion so it sits naturally in the rig.
function backView(hairStyle, char, cols, outfit, sway, seed, tg, p, time) {
  let s = '';
  const body = 'M -46 148 C -94 154 -150 176 -178 214 C -196 240 -206 320 -214 430 L 214 430 C 206 320 196 240 178 214 C 150 176 94 154 46 148 Z';
  s += path(body, { fill: cols.outfit });
  s += path('M 46 148 C 94 154 150 176 178 214 C 196 240 206 320 214 430 L 128 430 C 136 320 124 230 92 186 C 74 162 60 152 46 148 Z', { fill: cols.outfitDark, opacity: 0.55 });
  if (outfit === 'sailor' || outfit === 'coat') {
    s += path('M -82 164 C -48 150 -22 152 0 166 C 22 152 48 150 82 164 L 100 232 C 54 250 -54 250 -100 232 Z', { fill: cols.outfitDark });
    if (outfit === 'sailor') s += path('M -96 220 C -54 238 54 238 96 220', { fill: 'none', stroke: cols.outfitLight, 'stroke-width': 5, opacity: 0.7 });
  } else if (outfit === 'hoodie') {
    s += path('M -74 160 C -92 108 -44 88 0 96 C 44 88 92 108 74 160 C 40 178 -40 178 -74 160 Z', { fill: cols.outfitDark });
  } else if (outfit === 'dress') {
    s += path('M -60 160 C -30 196 30 196 60 160 L 44 144 L -44 144 Z', { fill: cols.skinShade, opacity: 0.9 });
  } else {
    s += path('M -58 158 C -30 148 30 148 58 158 L 70 214 C 30 230 -30 230 -70 214 Z', { fill: cols.outfitLight, opacity: 0.75 });
  }
  s += path(body, { fill: 'none', stroke: cols.line, 'stroke-width': 3, opacity: 0.28 });
  s += path('M -27 96 L -34 172 C -14 184 14 184 34 172 L 27 96 Z', { fill: cols.skin });
  s += path('M -27 100 Q 0 128 27 100 L 27 94 L -27 94 Z', { fill: cols.skinDeep, opacity: 0.5 });
  // hair falling over the back
  s += `<g transform="rotate(${f(sway * 0.5, 2)} 0 -70)">`;
  s += hairBack(hairStyle, cols);
  if (hairStyle === 'ponytail') {
    s += `<g transform="rotate(${f(2.6 * Math.sin(tg * 1.9 + seed * 5), 2)} 82 -70)">` +
      path('M 74 -84 C 142 -112 196 -70 204 -8 C 214 70 196 170 164 258 C 158 200 166 132 158 76 C 150 22 120 -8 76 -30 Z', { fill: cols.hair }) +
      path('M 188 20 C 198 78 190 148 170 210 C 190 164 204 92 200 28 Z', { fill: cols.hairHi, opacity: 0.35 }) +
      '</g>';
  } else if (hairStyle === 'twin') {
    const tail = path('M -88 -80 C -150 -110 -190 -50 -192 24 C -194 96 -176 168 -150 240 C -150 176 -158 106 -150 50 C -142 2 -118 -26 -82 -34 Z', { fill: cols.hair }) +
      path('M -176 60 C -180 110 -172 160 -158 200', { fill: 'none', stroke: cols.hairHi, 'stroke-width': 5, opacity: 0.35, 'stroke-linecap': 'round' });
    s += `<g transform="rotate(${f(2.8 * Math.sin(tg * 1.9 + seed * 5), 2)} -86 -64)">${tail}</g>`;
    s += `<g transform="scale(-1 1)"><g transform="rotate(${f(2.8 * Math.sin(tg * 1.9 + seed * 5 + 0.7), 2)} -86 -64)">${tail}</g></g>`;
  }
  // crown of the head seen from behind
  s += path('M -116 -6 C -124 -88 -76 -148 0 -150 C 76 -148 124 -88 116 -6 C 112 56 72 98 0 102 C -72 98 -112 56 -116 -6 Z', { fill: cols.hair });
  s += path('M -78 -84 C -42 -122 42 -124 82 -88 C 44 -108 -40 -106 -78 -84 Z', { fill: cols.hairHi, opacity: 0.5 });
  for (const [x0, x1] of [[-58, -46], [-20, -16], [20, 16], [58, 46]]) {
    s += path(`M ${x0} -50 C ${x0 + 6} 2 ${x1 - 4} 46 ${x1} 88`, { fill: 'none', stroke: cols.hairSh, 'stroke-width': 4, opacity: 0.4, 'stroke-linecap': 'round' });
  }
  if (hairStyle === 'ponytail') {
    s += ellipse(86, -66, 15, 23, { fill: cols.accent, stroke: cols.accentDark, 'stroke-width': 2, transform: 'rotate(30 86 -66)' });
  } else if (hairStyle === 'twin') {
    s += ellipse(-92, -64, 15, 21, { fill: cols.accent, stroke: cols.accentDark, 'stroke-width': 2, transform: 'rotate(-28 -92 -64)' });
    s += ellipse(92, -64, 15, 21, { fill: cols.accent, stroke: cols.accentDark, 'stroke-width': 2, transform: 'rotate(28 92 -64)' });
  }
  s += '</g>';
  if (char.ahoge) {
    s += `<g transform="rotate(${f(sway * 2.2, 2)} 0 -138)">` +
      path('M -2 -142 C -14 -178 10 -196 30 -172 C 14 -178 2 -166 8 -140 Z', { fill: cols.hair }) +
      path('M 4 -146 C 0 -166 10 -180 22 -176', { fill: 'none', stroke: cols.hairHi, 'stroke-width': 3.5, opacity: 0.5, 'stroke-linecap': 'round' }) +
      '</g>';
  }
  const rimOp = time === 'night' ? 0.62 : time === 'day' ? 0.34 : 0.52;
  s += path('M 70 -136 C 106 -114 124 -76 126 -30 C 120 -76 100 -110 64 -132 Z', { fill: p.rim, opacity: rimOp });
  s += path('M 150 182 C 178 198 194 230 202 282 C 190 240 170 212 142 192 Z', { fill: p.rim, opacity: rimOp * 0.75 });
  return s;
}

/**
 * Draw one character bust. Returns an SVG <g> positioned at (x, y) with head centre there.
 * opt: { id, char, palette, time, t, tg, x, y, scale, flip, back, expression, pose, gesture,
 *        gaze, eyes, speech, windup, drive, rimSide }
 */
export function characterRig(opt) {
  const { id, char, palette: p, time = 'dusk', tg = 0, x = 640, y = 360, scale = 1, flip = false } = opt;
  const pose = opt.pose || 'stand';
  const expression = MOODS[opt.expression] ? opt.expression : 'neutral';
  const mood = MOODS[expression] || MOODS.neutral;
  const uid = String(id).replace(/[^A-Za-z0-9_-]/g, '') || 'char';
  const seed = (strSeed(id) % 997) / 997;
  const speech = opt.speech || { talking: false, amp: 0, shape: null };

  const amb = time === 'night' ? 0.1 : time === 'dusk' ? 0.03 : 0;
  const lit = (hex) => (amb ? mix(hex, p.hillFar, amb) : hex);
  const c = char.colors;
  const skin = lit(c.skin);
  const cols = {
    skin,
    skinShade: mix(skin, c.line, 0.16),
    skinDeep: mix(skin, c.line, 0.3),
    hair: lit(c.hair),
    hairHi: mix(lit(c.hair), '#ffffff', 0.26),
    hairSh: mix(lit(c.hair), '#000000', 0.3),
    eye: c.eye,
    eyeDeep: mix(c.eye, '#160f22', 0.55),
    eyeGlow: mix(c.eye, '#ffffff', 0.55),
    outfit: lit(c.outfit),
    outfitDark: mix(lit(c.outfit), c.line, 0.24),
    outfitDeep: mix(lit(c.outfit), c.line, 0.42),
    outfitLight: mix(lit(c.outfit), '#ffffff', 0.42),
    accent: lit(c.accent),
    accentDark: mix(lit(c.accent), c.line, 0.28),
    line: c.line,
  };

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
  const outfit = char.outfit || 'sailor';

  if (opt.back) {
    const s = backView(hairStyle, char, cols, outfit, sway, seed, tg, p, time);
    return `<g transform="translate(${f(x + dx)} ${f(y + dy + bob)}) rotate(${f(rot, 2)}) scale(${f(flip ? -scale : scale, 4)} ${f(scale, 4)})">${s}</g>`;
  }

  // clip paths for eye irises + face shading
  let defs = `<clipPath id="an-eye-${uid}-r"><ellipse cx="0" cy="0" rx="25.5" ry="29"/></clipPath>` +
    `<clipPath id="an-eye-${uid}-l"><ellipse cx="0" cy="0" rx="25.5" ry="29"/></clipPath>` +
    `<clipPath id="an-face-${uid}"><path d="${FACE}"/></clipPath>`;

  let s = '';
  // ---- behind body: hair back + ponytail / twin tails
  s += `<g transform="rotate(${f(sway * 0.5, 2)} 0 -70)">`;
  s += hairBack(hairStyle, cols);
  if (hairStyle === 'ponytail') {
    s += `<g transform="rotate(${f(2.6 * Math.sin(tg * 1.9 + seed * 5), 2)} 82 -70)">` +
      path('M 74 -84 C 142 -112 196 -70 204 -8 C 214 70 196 170 164 258 C 158 200 166 132 158 76 C 150 22 120 -8 76 -30 Z', { fill: cols.hair }) +
      path('M 188 20 C 198 78 190 148 170 210 C 190 164 204 92 200 28 Z', { fill: cols.hairHi, opacity: 0.35 }) +
      '</g>';
    s += ellipse(86, -66, 15, 23, { fill: cols.accent, stroke: cols.accentDark, 'stroke-width': 2, transform: 'rotate(30 86 -66)' });
  } else if (hairStyle === 'twin') {
    const tail = path('M -88 -80 C -150 -110 -190 -50 -192 24 C -194 96 -176 168 -150 240 C -150 176 -158 106 -150 50 C -142 2 -118 -26 -82 -34 Z', { fill: cols.hair }) +
      path('M -176 60 C -180 110 -172 160 -158 200', { fill: 'none', stroke: cols.hairHi, 'stroke-width': 5, opacity: 0.35, 'stroke-linecap': 'round' });
    s += `<g transform="rotate(${f(2.8 * Math.sin(tg * 1.9 + seed * 5), 2)} -86 -64)">${tail}</g>`;
    s += `<g transform="scale(-1 1)"><g transform="rotate(${f(2.8 * Math.sin(tg * 1.9 + seed * 5 + 0.7), 2)} -86 -64)">${tail}</g></g>`;
    s += ellipse(-92, -64, 15, 21, { fill: cols.accent, stroke: cols.accentDark, 'stroke-width': 2, transform: 'rotate(-28 -92 -64)' });
    s += ellipse(92, -64, 15, 21, { fill: cols.accent, stroke: cols.accentDark, 'stroke-width': 2, transform: 'rotate(28 92 -64)' });
  }
  s += '</g>';

  // ---- neck
  s += path('M -26 100 L -30 168 C -12 180 12 180 30 168 L 26 100 Z', { fill: cols.skin });
  s += path('M -26 102 Q 0 128 26 102 L 26 96 L -26 96 Z', { fill: cols.skinDeep, opacity: 0.45 });

  // ---- torso + arms
  s += torsoOutfit(outfit, cols);
  s += armForPose(pose, cols, sway);
  const gesture = opt.gesture || 'none';
  if (gesture !== 'none') s += gestureLayer(gesture, cols, tg, seed, pose, sway);

  // ---- face
  s += ellipse(-95, 12, 14, 22, { fill: cols.skin }) + ellipse(95, 12, 14, 22, { fill: cols.skin });
  s += path(FACE, { fill: cols.skin });
  // forehead shade + side shade clipped to face
  s += `<g clip-path="url(#an-face-${uid})">` +
    path('M -100 -40 C -70 -8 -30 4 0 4 C 30 4 70 -8 100 -40 L 100 -130 L -100 -130 Z', { fill: cols.skinShade, opacity: 0.55 }) +
    path('M 70 20 C 88 44 90 76 74 100 C 84 74 82 46 66 24 Z', { fill: cols.skinDeep, opacity: 0.28 }) +
    '</g>';
  // blush
  const blushOp = f(clamp(mood.blush + (speech.talking ? 0.06 : 0), 0, 0.6), 2);
  s += ellipse(-60, 46, 19, 8, { fill: '#ff8fa3', opacity: blushOp }) + ellipse(60, 46, 19, 8, { fill: '#ff8fa3', opacity: blushOp });
  if (blushOp > 0.18) {
    for (const bx of [-60, 60]) for (let k = -1; k <= 1; k++) {
      s += line(bx + k * 7 - 3, 50, bx + k * 7 + 3, 42, { stroke: '#ff6f8b', 'stroke-width': 1.6, opacity: 0.5, 'stroke-linecap': 'round' });
    }
  }
  // nose
  s += path('M 2 46 L 5 55 L -1 57', { fill: 'none', stroke: cols.skinDeep, 'stroke-width': 2, opacity: 0.55, 'stroke-linecap': 'round' });
  // eyes
  s += drawEye(uid, 'l', mood, blink, cols, look, eyeMode);
  s += drawEye(uid, 'r', mood, blink, cols, look, eyeMode);
  // brows
  const browPath = 'M -24 0 C -10 -6 10 -6 24 0';
  const browCol = mix(cols.hair, cols.line, 0.35);
  const browY = -44 + mood.browY + browLid + browWide;
  s += `<g transform="translate(-42 ${f(browY, 1)}) rotate(${f(mood.browRot, 1)})">` +
    path(browPath, { fill: 'none', stroke: browCol, 'stroke-width': 5, 'stroke-linecap': 'round' }) + '</g>';
  s += `<g transform="translate(42 ${f(browY, 1)}) rotate(${f(-mood.browRot, 1)})">` +
    path(browPath, { fill: 'none', stroke: browCol, 'stroke-width': 5, 'stroke-linecap': 'round' }) + '</g>';
  // mouth
  s += drawMouth(expression, speech, cols);
  s += path('M -6 92 Q 0 95 6 92', { fill: 'none', stroke: cols.skinDeep, 'stroke-width': 2, opacity: 0.45, 'stroke-linecap': 'round' });

  // ---- front hair: side locks (over shoulders), cap, fringe strands, ahoge
  s += sideFalls(hairStyle, cols, sway);
  s += path('M -104 -30 C -112 -102 -64 -148 0 -148 C 64 -148 112 -102 104 -30 C 100 -56 88 -78 72 -90 C 48 -76 24 -66 0 -62 C -24 -66 -48 -76 -72 -90 C -88 -78 -100 -56 -104 -30 Z', { fill: cols.hair });
  s += path('M -74 -104 C -44 -128 40 -130 78 -100 C 42 -116 -38 -114 -74 -104 Z', { fill: cols.hairHi, opacity: 0.62 });
  s += path('M 48 -118 C 68 -108 84 -94 92 -76 C 82 -96 66 -110 46 -116 Z', { fill: cols.hairHi, opacity: 0.45 });
  const strands = [
    'M -98 -48 C -92 -12 -84 18 -70 46 C -72 12 -78 -26 -86 -56 Z',
    'M -62 -82 C -56 -44 -42 -12 -30 8 C -34 -24 -42 -58 -48 -86 Z',
    'M -18 -70 C -14 -34 -6 -4 4 20 C 0 -16 -4 -48 -6 -76 Z',
    'M 22 -74 C 34 -42 46 -14 52 10 C 52 -18 44 -50 38 -78 Z',
    'M 68 -88 C 84 -54 94 -16 92 22 C 102 -12 102 -48 94 -68 Z',
  ];
  for (const st of strands) s += path(st, { fill: cols.hair });
  s += path('M 36 -74 C 44 -44 44 -16 38 6 C 42 -22 36 -50 28 -70 Z', { fill: cols.hairHi, opacity: 0.32 });
  if (char.ahoge) {
    s += `<g transform="rotate(${f(sway * 2.2, 2)} 0 -138)">` +
      path('M -2 -142 C -14 -178 10 -196 30 -172 C 14 -178 2 -166 8 -140 Z', { fill: cols.hair }) +
      path('M 4 -146 C 0 -166 10 -180 22 -176', { fill: 'none', stroke: cols.hairHi, 'stroke-width': 3.5, opacity: 0.5, 'stroke-linecap': 'round' }) +
      '</g>';
  }

  // ---- rim light (sun/moon side, right edge before flip)
  const rimOp = time === 'night' ? 0.62 : time === 'day' ? 0.34 : 0.52;
  s += path('M 72 -138 C 106 -120 124 -86 126 -44 C 122 -88 102 -118 66 -134 Z', { fill: p.rim, opacity: rimOp });
  s += path('M 86 18 C 93 38 89 62 76 82 C 84 58 86 38 82 22 Z', { fill: p.rim, opacity: rimOp * 0.8 });
  s += path('M 150 182 C 178 198 194 230 202 282 C 190 240 170 212 142 192 Z', { fill: p.rim, opacity: rimOp * 0.75 });

  return `<g transform="translate(${f(x + dx)} ${f(y + dy + bob)}) rotate(${f(rot, 2)}) scale(${f(flip ? -scale : scale, 4)} ${f(scale, 4)})">${opt.noDefs ? '' : `<defs>${defs}</defs>`}${s}</g>`;
}

export { MOODS };
