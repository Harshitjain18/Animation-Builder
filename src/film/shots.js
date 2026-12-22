// Shot direction for THE LAST LIGHT. Each shot is a pure function of local time.
// This is the "director" layer: staging, camera, performances, lighting and transitions.
import {
  W, H, TAU, clamp, lerp, remap, smoothstep, window01, pulse, ease, f, circle, ellipse, rect, path, line,
  polygon, g, lg, rg, text, esc, camera, strikeCurve, txy, hash, noise1, seededArray, mulberry32,
} from '../engine/core.js';
import {
  starField, moon, aurora, auroraRibbonLite, shootingStar, stormClouds, softClouds, rain, lightning,
  sparkleBurst, dustMotes, star4, boltPoly,
} from '../art/atmosphere.js';
import { stormSea, calmSea, stormCliff, seaStacks, waveBandPath, waveCrestPath } from '../art/ocean.js';
import { drawLighthouse, drawBeam, lanternCentre } from '../art/lighthouse.js';
import { drawLampRoom, drawLamp, LAMP_ROOM } from '../art/lamp.js';
import { galleryBackground, windStreaks, swirlLines } from '../art/gallery.js';
import { drawMira } from '../art/mira.js';
import { drawPip } from '../art/pip.js';
import { drawLuma } from '../art/luma.js';
import { drawWhale } from '../art/whale.js';

// ============================================================ performance helpers
export function blinkAt(t, seed = 1, period = 3.4) {
  const p = period + hash(seed * 3.71 + 0.3) * 1.5;
  const off = hash(seed * 9.13 + 1.7) * p;
  const u = (((t + off) % p) + p) % p;
  const dur = 0.13;
  if (u < dur) return 1 - 0.94 * Math.sin((u / dur) * Math.PI);
  // occasional quick double-blink
  const u2 = (((t + off + 0.24) % p) + p) % p;
  if (hash(Math.floor((t + off) / p) + seed * 5.1) > 0.72 && u2 < dur * 0.8) return 1 - 0.9 * Math.sin((u2 / (dur * 0.8)) * Math.PI);
  return 1;
}

export function speechAt(ctx, speaker) {
  const { shot, tg } = ctx;
  for (const c of shot.dialogue || []) {
    if (c.speaker !== speaker) continue;
    const dur = c.envelope ? c.envelope.length / (c.envRate || 30) : 0;
    if (!c.envelope || tg < c.start - 0.04 || tg > c.start + dur + 0.06) continue;
    const lt = tg - c.start;
    const fi = clamp(lt * (c.envRate || 30), 0, c.envelope.length - 1);
    const i0 = Math.floor(fi);
    const i1 = Math.min(c.envelope.length - 1, i0 + 1);
    const amp = lerp(c.envelope[i0] ?? 0, c.envelope[i1] ?? 0, fi - i0);
    let shape = null;
    if (c.words) {
      for (const w of c.words) {
        if (lt >= w.start - 0.01 && lt <= w.end + 0.035) {
          const p = clamp((lt - w.start) / Math.max(0.04, w.end - w.start));
          for (const seg of w.vis || []) {
            if (p >= seg[1] - 0.001 && p <= seg[2] + 0.001) {
              shape = seg[0];
              break;
            }
          }
          if (!shape && w.vis && w.vis.length) shape = w.vis[Math.min(w.vis.length - 1, Math.floor(p * w.vis.length))][0];
          break;
        }
      }
    }
    return { talking: amp > 0.07, amp, shape: shape || 'A', cue: c, lt };
  }
  return { talking: false, amp: 0, shape: null, cue: null, lt: 0 };
}

function talkParams(ctx, speaker) {
  const sp = speechAt(ctx, speaker);
  return { mouthShape: sp.talking ? sp.shape : null, mouthAmp: sp.talking ? sp.amp : 0, talking: sp.talking, sp };
}

function localCue(shot, idx) {
  const c = shot.dialogue && shot.dialogue[idx];
  if (!c) return { s: 0, e: 0, dur: 0 };
  const s = c.start - shot.start;
  const dur = c.end !== undefined ? c.end - c.start : (c.envelope ? c.envelope.length / (c.envRate || 30) : 0);
  return { s, e: s + dur, dur, cue: c };
}

function track(t, keys, easeName = 'inOutSine') {
  if (t <= keys[0][0]) return { x: keys[0][1], y: keys[0][2] };
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (t <= b[0]) {
      const u = ease(easeName, (t - a[0]) / Math.max(1e-6, b[0] - a[0]));
      return { x: lerp(a[1], b[1], u), y: lerp(a[2], b[2], u) };
    }
  }
  const l = keys[keys.length - 1];
  return { x: l[1], y: l[2] };
}

export function titleDefs() {
  return [
    rg('title-scrim', [[0, '#040812', 0.74], [0.55, '#040812', 0.46], [1, '#040812', 0]]),
    lg('title-gold', [[0, '#fff9e6'], [0.48, '#ffe4a6'], [1, '#f2b35c']], { x1: 0, y1: 0, x2: 0, y2: 1 }),
    `<filter id="title-shadow" x="-20%" y="-40%" width="140%" height="180%"><feDropShadow dx="0" dy="6" stdDeviation="12" flood-color="#000" flood-opacity="0.65"/></filter>`,
  ].join('');
}

function openingTitle(t) {
  const a = window01(t, 5.45, 8.55, 0.65);
  if (a <= 0.001) return '';
  const rise = (1 - ease('outCubic', clamp((t - 5.45) / 1.5))) * 22;
  const spread = lerp(12, 17, ease('outCubic', clamp((t - 5.45) / 2.4)));
  const inner = ellipse(960, 505, 870, 320, { fill: 'url(#title-scrim)' }) +
    // overline
    line(750, 392, 846, 392, { stroke: '#c8a76a', 'stroke-width': 1.5, opacity: 0.7 }) +
    line(1074, 392, 1170, 392, { stroke: '#c8a76a', 'stroke-width': 1.5, opacity: 0.7 }) +
    star4(862, 392, 7, 0, '#f4cf8f', 0.9, false) + star4(1058, 392, 7, 0, '#f4cf8f', 0.9, false) +
    text(960, 400, 'L U M E N   P R E S E N T S', { 'font-family': "'Lato'", 'font-size': 23, 'font-weight': 600, 'letter-spacing': 6, 'text-anchor': 'middle', fill: '#d7c7a4' }) +
    // main title
    text(960, 528, 'THE LAST LIGHT', {
      'font-family': "'C059', 'Liberation Serif', serif", 'font-size': 112, 'font-weight': 700,
      'letter-spacing': spread, 'text-anchor': 'middle', fill: 'url(#title-gold)', filter: 'url(#title-shadow)',
    }) +
    // divider
    line(864, 568, 944, 568, { stroke: '#d8b371', 'stroke-width': 1.5, opacity: 0.7 }) +
    star4(960, 568, 12, 0, '#ffe4a6', 0.95, true) +
    line(976, 568, 1056, 568, { stroke: '#d8b371', 'stroke-width': 1.5, opacity: 0.7 }) +
    text(960, 618, 'A  C O D E - M A D E  S H O R T  F I L M', { 'font-size': 24, 'font-weight': 600, 'letter-spacing': 5, 'text-anchor': 'middle', fill: '#eef2f8' }) +
    text(960, 664, 'Every frame, every voice, every note — written in code.', { 'font-size': 25, 'font-style': 'italic', 'letter-spacing': 1.2, 'text-anchor': 'middle', fill: '#b9c8dc' });
  return g(`translate(0 ${f(rise, 2)})`, inner, { opacity: f(a, 3) });
}

// ============================================================ 1. STORM WIDE
export function stormWide(ctx) {
  const { t, dur } = ctx;
  const strikes = [
    { at: 0.9, x: 545, seed: 1107, intensity: 1.0 },
    { at: 4.2, x: 1255, seed: 2319, intensity: 0.82 },
  ];
  const flash = strikeCurve(t, strikes.map((s) => s.at), 0.88);
  const push = ease('inOutSine', clamp(t / dur));
  const cam = { cx: 960 + 130 * push, cy: 540 + 14 * push, zoom: 1.0 + 0.085 * push, t, shake: flash * 12 + (0.9 + 1.2 * flash) * smoothstep(0, 1, t), seed: 3 };

  let w = '';
  w += rect(-400, -400, W + 800, H + 800, { fill: 'url(#sky-storm-sea)' });
  w += stormClouds({ t, opacity: 0.97, yShift: 10, tint: flash });
  if (flash > 0.02) {
    w += ellipse(545, 250, 540, 240, { fill: '#d5e3ff', opacity: f(flash * 0.3, 3), filter: 'url(#blur-med)' });
    w += ellipse(1255, 310, 450, 200, { fill: '#c2d6ff', opacity: f(flash * 0.22, 3), filter: 'url(#blur-med)' });
  }
  // lightning bolts behind cloud silhouettes? draw above clouds, below horizon haze
  w += lightning({ t, strikes, yTop: 110, yBot: 640, spread: 165 });
  w += stormSea({ t, horizon: 642, intensity: 0.95, flash, uid: 'wideSea' });
  w += seaStacks({ t, horizon: 648, x: 255, scale: 1.06, opacity: 0.92 });
  w += seaStacks({ t, horizon: 652, x: 500, scale: 0.64, opacity: 0.8 });
  w += stormCliff({ t: t + 2, flash });
  w += drawLighthouse({ x: 1565, y: 601, height: 442, lit: 0, t, uid: 'lhWide' });
  // foreground waves
  w += path(waveBandPath(t, { y: 1000, amp: 34, freq: 0.0048, speed: 1.45, phase: 0.7, bottom: H + 500 }), { fill: '#030d1a' });
  w += path(waveCrestPath(t, { y: 1000, amp: 34, freq: 0.0048, speed: 1.45, phase: 0.7, step: 26 }), { fill: 'none', stroke: '#a8dcf5', 'stroke-width': 4.5, 'stroke-linecap': 'round', opacity: 0.3 });
  // rain
  w += rain({ t, intensity: 0.85, count: 150, angle: -17, opacity: 0.45, speed: 1500, color: '#bcd9ff', seed: 1 });
  w += rain({ t: t + 1.3, intensity: 1.0, count: 120, angle: -22, opacity: 0.55, speed: 2250, color: '#e6f3ff', seed: 2 });

  let out = camera(w, cam);
  if (flash > 0.02) out += rect(0, 0, W, H, { fill: '#b7ccff', opacity: f(flash * 0.1, 3), style: 'mix-blend-mode:screen' });
  // distant rain veil in front of camera
  out += rain({ t: t * 1.3, intensity: 1, count: 70, angle: -20, opacity: 0.32, speed: 2700, color: '#d9ecff', seed: 9 });
  out += openingTitle(t);
  out += rect(0, 0, W, H, { fill: '#000', opacity: f(1 - smoothstep(0, 1.0, t), 3) });
  out += rect(0, 0, W, H, { fill: '#000', opacity: f(smoothstep(dur - 1.1, dur - 0.15, t), 3) });
  return out;
}

// ============================================================ 2a. LAMP ROOM — TALK
export function lampRoomTalk(ctx) {
  const { t, dur, shot, tg } = ctx;
  const c1 = localCue(shot, 0); // Mira
  const c2 = localCue(shot, 1); // Pip
  const c3 = localCue(shot, 2); // Mira
  const strikes = [2.6, 6.9, 10.1];

  // ---------- Mira performance
  const mTalk = talkParams(ctx, 'mira');
  const pTalk = talkParams(ctx, 'pip');
  let mEye = 1;
  let mBrow = 0.1;
  let mBrowR = 0;
  let mSmile = 0.2;
  let mLook = { x: 0.45, y: -0.1 };
  let mArmL = 11;
  let mArmR = -14;
  let mTilt = -2;
  let mHeadDx = 0;
  // opening: looking sadly at the dark lamp
  if (t < 0.7) {
    mLook = { x: 0.62, y: -0.32 };
    mBrow = 0.5; mBrowR = 0.3; mSmile = -0.15; mEye = 0.86; mTilt = 3;
    mArmL = 9; mArmR = -8;
  } else if (t < c1.e + 0.25) {
    // Mira speaks line 1, turning to Pip
    mLook = { x: 0.55, y: 0.02 };
    mBrow = 0.5; mBrowR = 0.25; mSmile = -0.12; mEye = 0.92; mTilt = -3;
    const gest = Math.sin(clamp((t - c1.s) / c1.dur) * Math.PI);
    mArmR = -18 - 34 * gest;
    mArmL = 10 + 6 * Math.sin(t * 1.3);
  } else if (t < c2.s - 0.15) {
    // listens, still worried
    mLook = { x: 0.58, y: 0 };
    mBrow = 0.35; mBrowR = 0.3; mSmile = 0.05; mTilt = lerp(-3, 4, smoothstep(c1.e, c1.e + 0.6, t));
    mArmR = lerp(-18, -34, smoothstep(c1.e, c1.e + 0.5, t));
  } else if (t < c2.e + 0.35) {
    // listens to Pip's long correction; amusement grows
    const u = clamp((t - c2.s) / c2.dur);
    mLook = { x: 0.56, y: 0.0 };
    mBrow = lerp(0.35, -0.1, smoothstep(0.35, 0.85, u));
    mBrowR = lerp(0.35, 0.05, u);
    mSmile = lerp(0.0, 0.55, smoothstep(0.45, 0.9, u));
    mTilt = 5 + Math.sin(t * 1.1) * 2;
    mArmL = 12; mArmR = -30;
  } else if (t < c3.s - 0.2) {
    // resolve building
    const u = smoothstep(c2.e + 0.35, c3.s, t);
    mLook = { x: lerp(0.56, 0.8, u), y: lerp(0, -0.28, u) };
    mBrow = lerp(-0.1, -0.42, u); mBrowR = 0.1; mSmile = lerp(0.55, 0.42, u);
    mTilt = lerp(5, -2, u);
    mArmR = lerp(-30, -62, u);
    mArmL = lerp(12, 22, u);
  } else if (t < c3.e + 0.3) {
    // "Then tonight, we light it." — determined, pointing up toward the lamp
    const u = smoothstep(c3.s - 0.2, c3.s + 0.45, t);
    mLook = { x: lerp(0.35, 0.72, smoothstep(c3.s + 0.2, c3.e, t)), y: -0.22 };
    mBrow = -0.55; mBrowR = 0.18; mSmile = 0.48; mTilt = 3;
    mArmR = lerp(-62, -96, u) + Math.sin(t * 2.2) * 3;
    mArmL = 30; // fist on hip-ish
    mHeadDx = 2;
  } else {
    // hold the determined pose, enjoy Pip's cheer
    const u = smoothstep(c3.e + 0.3, dur, t);
    mLook = { x: lerp(0.72, 0.45, u), y: lerp(-0.22, -0.18, u) };
    mBrow = -0.4; mBrowR = 0.2; mSmile = 0.62; mTilt = 2 - u * 3;
    mArmR = -90 + Math.sin(t * 1.4) * 4; mArmL = 26;
  }
  mEye = Math.min(mEye, blinkAt(t + 2, 1.3));
  const mira = drawMira({
    x: 652, y: 946, scale: 0.96, t, uid: 'm1',
    armL: mArmL, armR: mArmR, headTilt: mTilt, look: mLook, eyeOpen: mEye,
    brow: mBrow, browRaise: mBrowR, smile: mSmile, wind: 0.12, faceLight: 0.2, shadow: 0.75,
    mouthShape: mTalk.mouthShape, mouthAmp: mTalk.mouthAmp, headDx: mHeadDx,
  });

  // ---------- Pip performance
  let pEye = 'normal';
  let pLook = { x: -0.5, y: 0.05 };
  let pArmL = 28;
  let pArmR = -30;
  let pTilt = -2;
  let pBob = Math.sin(t * 2.3 + 0.4) * 7;
  let pX = 1040;
  let pY = 606;
  if (t < c1.s - 0.35) {
    pLook = { x: 0.1, y: -0.35 }; pEye = 'normal'; pArmL = 26; pArmR = -26;
  } else if (t < c1.e + 0.2) {
    // listening to Mira
    pLook = { x: -0.55, y: 0.05 }; pEye = t > c1.s + 1.2 ? 'normal' : 'blink'; pTilt = -4;
    pArmL = 24; pArmR = -24;
  } else if (t < c2.s - 0.25) {
    // "processing" before correcting her: quick eye scan + antenna glow
    pEye = t < c2.s - 0.5 ? 'scan' : 'normal';
    pLook = { x: -0.55, y: 0.05 };
    const ready = 1 - smoothstep(c2.s - 0.45, c2.s - 0.25, t);
    pTilt = -4 - ready * 3; pArmL = 26 + ready * 8; pArmR = -26 - ready * 8;
  } else if (t < c2.e + 0.2) {
    // Pip speaks
    pLook = { x: -0.52, y: 0.02 };
    pEye = 'normal';
    const g1 = Math.sin(t * 3.1); const g2 = Math.sin(t * 2.3 + 1);
    pArmL = 34 + 30 * (0.5 + 0.5 * Math.sin((t - c2.s) * 2.4));
    pArmR = -40 - 34 * (0.5 + 0.5 * Math.sin((t - c2.s) * 2.1 + 1.2));
    pTilt = -4 + g1 * 2.4;
    pBob += g2 * 5;
    pY -= 4 * Math.abs(Math.sin((t - c2.s) * 1.7));
  } else if (t < c3.s - 0.2) {
    // listens, hopeful
    pLook = { x: -0.55, y: 0 }; pEye = t > c2.e + 0.9 ? 'happySoft' : 'normal';
    pTilt = 2; pArmL = 28; pArmR = -28;
  } else if (t < c3.e + 0.4) {
    // Pip lights up with enthusiasm during Mira's line, then cheers
    pLook = { x: -0.4, y: -0.15 };
    const cheer = smoothstep(c3.s + 0.75, c3.s + 1.05, t);
    pEye = cheer > 0.5 ? 'happy' : 'normal';
    pArmL = 28 + 68 * cheer; pArmR = -28 - 68 * cheer;
    pBob += -10 * cheer + Math.sin(t * 7) * 4 * cheer;
    pTilt = 2 - 7 * cheer + Math.sin(t * 6) * 3 * cheer;
    pY -= 12 * cheer;
  } else {
    // celebratory hover-spin
    const u = clamp((t - (c3.e + 0.4)) / Math.max(0.3, dur - (c3.e + 0.4)));
    pEye = 'happy'; pLook = { x: -0.3, y: -0.2 };
    pArmL = 92 + Math.sin(t * 6) * 8; pArmR = -92 + Math.sin(t * 6 + 1) * 8;
    pTilt = Math.sin(t * 4.2) * 8; pBob += -14 - 8 * Math.sin(u * Math.PI);
    pX += Math.sin(t * 2.6) * 8;
  }
  const pip = drawPip({
    x: pX, y: pY, scale: 0.98, t, uid: 'p1', eye: pEye, look: pLook, armL: pArmL, armR: pArmR,
    tilt: pTilt, bob: pBob, charge: 0.2,
  });

  const cam = { cx: 930 + 34 * ease('inOutSine', t / dur), cy: 548 - 4 * ease('inOutSine', t / dur), zoom: 1.012 + 0.062 * ease('inOutSine', t / dur), t };
  const room = drawLampRoom({ t: t + 11.5, strikes, lampLit: 0, luma: 0, characters: pip + mira });
  let out = camera(room, cam);
  out += rect(0, 0, W, H, { fill: '#03060d', opacity: f(0.35 * (1 - smoothstep(0, 0.45, t)), 3) });
  return out;
}

// ============================================================ 2b. LAMP ROOM — LUMA
export function lampRoomLuma(ctx) {
  const { t, dur, shot, tg } = ctx;
  const c5 = localCue(shot, 0); // Pip
  const c6 = localCue(shot, 1); // Mira
  const strikes = [1.5, 6.5];

  // Luma flight path
  let lx; let ly;
  if (t < 1.7) {
    const u = ease('outCubic', clamp((t - 0.15) / 1.55));
    const p = track(u, [[0, 1140, 250], [0.45, 990, 420], [0.8, 1080, 530], [1, 1210, 510]]);
    lx = p.x; ly = p.y + Math.sin(t * 6) * 14;
  } else if (t < 3.5) {
    // playful curve around Pip
    const u = (t - 1.7) / 1.8;
    const ang = -1.1 + u * TAU * 0.95;
    const rad = 128 - 24 * u;
    lx = 1060 + Math.cos(ang) * rad;
    ly = 560 + Math.sin(ang) * rad * 0.62;
  } else if (t < 5.6) {
    const p = track(t, [[3.5, 990, 590], [4.3, 1300, 500], [5.0, 1480, 560], [5.6, 1512, 536]], 'inOutSine');
    lx = p.x; ly = p.y;
  } else {
    // hovering near and orbiting the crystal
    const u = t - 5.6;
    const a = -0.4 + u * 0.9;
    lx = 1512 + Math.cos(a) * 52 + Math.sin(u * 1.7) * 10;
    ly = 540 + Math.sin(a) * 34;
  }
  const lumaNearLamp = smoothstep(4.2, 6.4, t);
  const lumaGlow = 0.72 + 0.2 * Math.sin(t * 3.2) + 0.22 * lumaNearLamp;

  // Mira
  const mTalk = talkParams(ctx, 'mira');
  const pTalk = talkParams(ctx, 'pip');
  let mLook = { x: 0.5, y: -0.3 };
  let mBrow = 0.1; let mBrowR = 0.2; let mSmile = 0.35; let mEye = 1; let mTilt = 0;
  let mArmL = 10; let mArmR = -10; let mLean = 0;
  if (t < 0.45) {
    mLook = { x: 0.3, y: -0.25 }; mBrow = -0.05; mBrowR = 0.1; mSmile = 0.35; mArmR = -18;
  } else if (t < 3.55) {
    // notices Luma; follows its flight with widening eyes
    const u = smoothstep(0.45, 1.1, t);
    mLook = { x: 0.55, y: -0.45 + 0.25 * smoothstep(1.0, 2.3, t) };
    mBrow = 0.15; mBrowR = lerp(0.2, 0.65, u) + 0.1 * Math.sin(t * 3.0);
    mSmile = lerp(0.35, 0.6, u);
    mEye = lerp(1, 1.06, u);
    mTilt = lerp(0, -7, u) + Math.sin(t * 1.8) * 2;
    mArmL = 12 + 16 * smoothstep(1.4, 2.2, t) * (0.5 + 0.5 * Math.sin(t * 2.2));
    mArmR = -18 - 22 * smoothstep(1.2, 2.0, t);
    mLean = 1.5 * u;
  } else if (t < c6.e + 0.5) {
    const u = smoothstep(3.55, 4.1, t);
    mLook = { x: lerp(0.6, 0.25, smoothstep(c6.s + c6.dur * 0.55, c6.e, t)), y: -0.22 };
    mBrow = 0.05; mBrowR = 0.45; mSmile = 0.62; mTilt = -4;
    mArmR = lerp(-40, -88, u) + Math.sin(t * 2.4) * 3;
    mArmL = 14; mLean = 2;
  } else {
    const u = smoothstep(c6.e + 0.5, dur, t);
    mLook = { x: lerp(0.55, 0.7, u), y: -0.18 };
    mBrow = 0.12; mBrowR = 0.4; mSmile = 0.68; mTilt = -3 + 2 * u;
    mArmR = lerp(-88, -52, u); mArmL = 12; mLean = 2 - u;
  }
  mEye = Math.min(mEye, blinkAt(t + 6.1, 2.2));
  const mira = drawMira({
    x: 652, y: 946, scale: 0.96, t, uid: 'm2', armL: mArmL, armR: mArmR, headTilt: mTilt, look: mLook,
    eyeOpen: mEye, brow: mBrow, browRaise: mBrowR, smile: mSmile, wind: 0.1, faceLight: 0.25 + 0.35 * lumaNearLamp, shadow: 0.75,
    mouthShape: mTalk.mouthShape, mouthAmp: mTalk.mouthAmp, lean: mLean,
  });

  // Pip tracks Luma
  let pEye = 'normal'; let pLook = { x: 0.35, y: -0.3 }; let pArmL = 28; let pArmR = -30; let pTilt = 0; let pBob = Math.sin(t * 2.3 + 1.2) * 7; let pX = 1040; let pY = 606;
  if (t < 0.5) {
    pLook = { x: 0.3, y: -0.25 }; pEye = 'scan';
  } else if (t < 1.8) {
    // "Incoming object"
    const u = smoothstep(0.5, 0.9, t);
    pEye = t < 0.95 ? 'scan' : 'wide';
    pLook = { x: 0.25, y: -0.45 * (1 - u) };
    pArmR = -30 - 64 * smoothstep(0.7, 1.1, t);
    pArmL = 28 + 12 * u;
    pTilt = 3 * u;
  } else if (t < c5.e + 0.15) {
    // "Tiny. Very sparkly." — tracks Luma circling nearby, amused
    pEye = t > 2.4 ? 'normal' : 'wide';
    pLook = { x: clamp((lx - pX) / 160, -1, 1), y: clamp((ly - pY) / 160, -1, 1) };
    pTilt = pLook.x * 9;
    pArmR = -60 + pLook.x * 20; pArmL = 34 + Math.sin(t * 4.2) * 8;
    pBob += Math.sin(t * 5.1) * 4;
    if (t > 2.35 && t < 2.65) { pEye = 'happy'; pTilt = -6; }
  } else if (t < 3.6) {
    pEye = 'happy'; pLook = { x: clamp((lx - pX) / 160, -1, 1), y: clamp((ly - pY) / 160, -1, 1) };
    pTilt = -5 + Math.sin(t * 3) * 3; pArmL = 46; pArmR = -46; pBob += -6;
  } else if (t < c6.e + 0.4) {
    // listens to Mira, then points at the lamp
    pEye = 'normal';
    if (t < c6.s + 0.9) { pLook = { x: -0.55, y: 0.05 }; pTilt = -3; pArmL = 28; pArmR = -28; }
    else {
      pLook = { x: 0.55, y: -0.2 };
      const u = smoothstep(c6.s + 0.9, c6.s + 1.35, t);
      pArmR = -30 - 62 * u; pArmL = 28; pTilt = 4 * u;
    }
  } else {
    pEye = 'happy'; pLook = { x: 0.4, y: -0.15 };
    pArmR = -70 + Math.sin(t * 2.4) * 8; pArmL = 34; pTilt = 3 + Math.sin(t * 2.1) * 3; pBob += -4;
    pX += 10 * smoothstep(c6.e + 0.4, dur, t);
  }
  const pip = drawPip({
    x: pX, y: pY, scale: 0.98, t, uid: 'p2', eye: pEye, look: pLook, armL: pArmL, armR: pArmR, tilt: pTilt,
    bob: pBob, charge: 0.25 + 0.4 * lumaNearLamp,
  });

  const luma = drawLuma({
    x: lx, y: ly, scale: 0.92, t, uid: 'lumaIn', glow: lumaGlow, face: true, tail: 0.8 * (1 - smoothstep(1.6, 3.2, t)),
    tailAngle: 155, orbit: 0.45 + 0.25 * smoothstep(1.6, 2.4, t), pulseSpeed: 3.1,
  });

  const zoom = 1.44 + 0.16 * ease('inOutSine', t / dur);
  const cam = { cx: 1098, cy: 588 - 14 * ease('inOutSine', t / dur), zoom, t };
  const room = drawLampRoom({
    t: t + 23, strikes, lampLit: 0.06 * lumaNearLamp, luma: 0.48 * lumaNearLamp, characters: pip + mira + luma,
  });
  let out = camera(room, cam);
  // soft warm flare near the lamp as Luma approaches
  if (lumaNearLamp > 0.01) {
    const pos = worldToScreen(LAMP_ROOM.lampX, LAMP_ROOM.lampCenterY, cam);
    out += circle(pos.x, pos.y, 380 * (1 + 0.08 * Math.sin(t * 3)), { fill: 'url(#glow-gold)', opacity: f(lumaNearLamp * 0.32, 3), style: 'mix-blend-mode:screen' });
  }
  out += rect(0, 0, W, H, { fill: '#000', opacity: f(smoothstep(dur - 0.28, dur, t) * 0.0, 3) });
  return out;
}

// convert world coords to screen coords for a camera descriptor (matches core.camera)
export function worldToScreen(wx, wy, cam) {
  const { cx = W / 2, cy = H / 2, zoom = 1, dx = 0, dy = 0, rot = 0 } = cam || {};
  const x = (wx - cx) * zoom;
  const y = (wy - cy) * zoom;
  const a = (rot * Math.PI) / 180;
  return { x: W / 2 + dx + x * Math.cos(a) - y * Math.sin(a), y: H / 2 + dy + x * Math.sin(a) + y * Math.cos(a) };
}

// ============================================================ 3. GALLERY ACTION
export function galleryAction(ctx) {
  const { t, dur, shot } = ctx;
  const strikes = [
    { at: 0.5, x: 250, seed: 4107, intensity: 1.0 },
    { at: 5.8, x: 1640, seed: 7319, intensity: 0.85 },
  ];
  const flash = strikeCurve(t, [0.5, 5.8], 0.82);
  const gust = window01(t, 3.1, 6.15, 0.5);
  const lampLit = smoothstep(11.0, 11.68, t);
  const nearLamp = smoothstep(8.8, 10.9, t);
  const lumaFade = 1 - smoothstep(10.95, 11.15, t);
  const lampC = { x: 760, y: 660 - 404 * 0.72 };

  // ---------------- Luma path
  let lp;
  if (t < 2.2) lp = { x: 880 + Math.sin(t * 3.1) * 4, y: 779 + Math.sin(t * 4.3) * 6 };
  else if (t < 3.5) lp = track(t, [[2.2, 880, 779], [2.8, 906, 648], [3.5, 948, 552]], 'inOutCubic');
  else if (t < 8.6) lp = { x: 952 + Math.sin(t * 1.7) * 26 + Math.sin(t * 5.3) * 8, y: 552 + Math.sin(t * 2.4) * 18 + Math.cos(t * 4.7) * 5 };
  else {
    lp = track(t, [[8.6, 952, 552], [9.3, 905, 498], [10.0, 812, 432], [10.72, 770, 386], [10.95, lampC.x, lampC.y]], 'inOutCubic');
    if (t >= 10.95) lp = { x: lampC.x, y: lampC.y };
  }
  const lumaScale = lerp(0.86, 0.4, smoothstep(10.3, 10.95, t));

  // ---------------- Mira
  const mTalk = talkParams(ctx, 'mira');
  const pTalk = talkParams(ctx, 'pip');
  let mLook = { x: -0.12, y: -0.72 }; let mBrow = -0.1; let mBrowR = 0.35; let mSmile = 0.3; let mEye = 1; let mTilt = -2;
  let mArmL = -24; let mArmR = 24; let mLean = 0; let extraO = 0;
  const c7s = 0.8; const c7e = 2.9; const c9s = 7.0; const c9e = 9.12;
  if (t < c7s) {
    mLook = { x: -0.12, y: -0.72 }; mBrow = -0.05; mBrowR = 0.35; mSmile = 0.32; mTilt = -2;
    mArmL = -24 + Math.sin(t * 3) * 1.5; mArmR = 24 - Math.sin(t * 3) * 1.5;
  } else if (t < c7e + 0.15) {
    const u = clamp((t - c7s) / (c7e - c7s));
    mLook = { x: lerp(-0.15, 0.12, smoothstep(0.35, 0.95, u)), y: lerp(0.42, -0.55, smoothstep(0.3, 0.8, u)) };
    mBrow = -0.18; mBrowR = 0.25; mSmile = 0.45; mTilt = lerp(2, -5, smoothstep(0.2, 0.8, u));
    const up = smoothstep(0.42, 0.92, u);
    mArmL = lerp(-24, 110, up); mArmR = lerp(24, -110, up);
    mLean = -1.5 * up;
  } else if (t < 3.3) {
    // Luma floats up out of her hands
    mLook = { x: 0.05, y: -0.6 }; mBrow = -0.05; mBrowR = 0.55; mSmile = 0.68; mTilt = -5;
    mArmL = 110 + Math.sin(t * 3.5) * 4; mArmR = -110 - Math.sin(t * 3.5) * 4;
  } else if (t < 5.9) {
    // gust takes Pip!
    const u = smoothstep(3.3, 3.75, t);
    mLook = { x: 0.86, y: 0.02 }; mBrow = 0.55; mBrowR = 0.55; mSmile = 0.05; mTilt = 5; mEye = 1.04;
    mArmL = lerp(106, 96, u);
    mArmR = -96 - 10 * Math.sin(t * 5.5) + 6 * flash;
    mLean = 5.5 * u + Math.sin(t * 6) * 0.6;
    extraO = 0.42;
  } else if (t < c9s) {
    // Pip recovers; relief
    const u = smoothstep(5.9, 6.5, t);
    mLook = { x: 0.8, y: 0.02 }; mBrow = lerp(0.55, 0.18, u); mBrowR = 0.35; mSmile = lerp(0.1, 0.72, u); mTilt = 4;
    mArmL = lerp(96, 50, u); mArmR = lerp(-100, -52, u); mLean = lerp(5.5, 1.5, u);
  } else if (t < c9e + 0.35) {
    // "Gotcha! Now, let's light it up!" — lift Luma skyward
    const u = smoothstep(c9s, c9s + 0.5, t);
    mLook = { x: lerp(0.55, -0.3, u), y: lerp(-0.3, -0.75, u) };
    mBrow = -0.5; mBrowR = 0.25; mSmile = 0.58; mTilt = lerp(2, -6, u); mEye = 1.03;
    mArmL = lerp(50, 142, u); mArmR = lerp(-52, -142, u); mLean = lerp(1.5, -2, u);
  } else {
    // watching Luma rise into the lamp
    const u = smoothstep(c9e + 0.35, 10.6, t);
    const dx = lp.x - 880; const dy = lp.y - 640;
    mLook = { x: clamp(dx / 320, -0.8, 0.4), y: clamp(dy / 360, -0.85, 0.2) };
    mBrow = lerp(-0.5, -0.1, u); mBrowR = lerp(0.25, 0.6, u); mSmile = 0.68; mTilt = -7; mEye = 1.06;
    mArmL = lerp(142, 62, u) + Math.sin(t * 2.2) * 3; mArmR = lerp(-142, -86, u) + Math.sin(t * 2.2 + 1) * 3;
    mLean = lerp(-2, -3, u);
    extraO = smoothstep(11.1, 11.45, t) * 0.4;
  }
  mEye = Math.min(mEye, blinkAt(t + 3.3, 4.4));
  const mira = drawMira({
    x: 880, y: 934, scale: 0.92, t, uid: 'm3', armL: mArmL, armR: mArmR, headTilt: mTilt, look: mLook,
    eyeOpen: mEye, brow: mBrow, browRaise: mBrowR, smile: mSmile, wind: 0.85, faceLight: 0.25 + 0.7 * lampLit,
    shadow: 0.55, lean: mLean, mouthShape: mTalk.talking ? mTalk.mouthShape : extraO > 0.05 ? 'O' : null,
    mouthAmp: mTalk.talking ? mTalk.mouthAmp * 1.04 : extraO,
  });

  // ---------------- Pip
  let pX = 1150; let pY = 632; let pTilt = 0; let pEye = 'normal'; let pLook = { x: -0.35, y: -0.45 };
  let pArmL = 28; let pArmR = -28; let pBob = Math.sin(t * 2.4 + 0.8) * 7; let pScale = 0.92;
  const gustU = clamp((t - 3.25) / 2.65);
  if (t < 3.1) {
    pLook = { x: -0.3, y: -0.45 }; pEye = 'normal';
    pArmL = 98 + Math.sin(t * 2.2) * 6; pArmR = -30;
    pTilt = -4 + Math.sin(t * 1.5) * 2;
  } else if (t < 5.95) {
    const g = Math.sin(Math.PI * gustU);
    pX = 1150 + 112 * g - 24 * Math.sin(Math.PI * gustU * 2) * g;
    pY = 632 - 96 * g + 26 * Math.sin(gustU * Math.PI * 3.2) * g;
    pTilt = -520 * ease('inOutCubic', gustU) + Math.sin(t * 11) * 6 * g;
    pEye = gustU < 0.55 ? 'wide' : (Math.sin(t * 16) > 0 ? 'squint' : 'wide');
    pLook = { x: Math.sin(t * 10) * 0.6, y: 0.1 };
    pArmL = 46 + 62 * Math.sin(t * 14);
    pArmR = -46 - 62 * Math.sin(t * 14 + 1.2);
    pBob = Math.sin(t * 9) * 4;
    pScale = 0.92 + 0.03 * g;
  } else if (t < c9s - 0.1) {
    // recover with a wobble
    const u = smoothstep(5.95, 6.55, t);
    pX = lerp(1150, 1150, u); pY = 632;
    pEye = u > 0.65 ? 'happySoft' : 'normal';
    pLook = { x: -0.55, y: 0.08 }; pTilt = -12 * (1 - u) * Math.sin((t - 5.95) * 12) * 0.8;
    pArmL = 34 + 18 * Math.sin(t * 9) * (1 - u); pArmR = -34 - 18 * Math.sin(t * 9 + 1) * (1 - u);
  } else if (t < 10.5) {
    // watching Luma lift off, cheering
    pLook = { x: -0.5, y: -0.35 }; pEye = t > c9s + 0.55 ? 'happy' : 'normal';
    pArmL = 96 + Math.sin(t * 5) * 8; pArmR = -34; pTilt = -5 + Math.sin(t * 3.1) * 2;
    pBob = Math.sin(t * 3.4) * 7 - 5;
  } else {
    // lamp ignites!
    const u = smoothstep(10.5, 11.2, t);
    pLook = { x: -0.5, y: -0.35 }; pEye = u > 0.35 ? 'wide' : 'happy';
    if (t > 11.12) pEye = 'happy';
    pArmL = 112 + Math.sin(t * 8) * 10; pArmR = -112 + Math.sin(t * 8 + 1) * 10;
    pTilt = -7 + Math.sin(t * 5) * 4; pBob = -8 + Math.sin(t * 5.2) * 8; pX = 1150 - 60 * u; pY = 632 - 18 * u;
  }
  if (pEye === 'normal' && blinkAt(t + 1.7, 8.3) < 0.35) pEye = 'blink';
  const pip = drawPip({
    x: pX, y: pY, scale: pScale, t, uid: 'p3', eye: pEye, look: pLook, armL: pArmL, armR: pArmR, tilt: pTilt,
    bob: pBob, charge: 0.25 + 0.6 * lampLit + 0.2 * nearLamp,
  });

  const gustSwirl = swirlLines({ x: pX, y: pY, t, radius: 118, intensity: gust, color: '#e0f2ff' });

  // Luma drawn last
  const luma = lumaFade > 0.01
    ? g('', drawLuma({
      x: lp.x, y: lp.y, scale: lumaScale, t, uid: 'luma3', glow: 0.85 + 0.2 * lampLit, face: lumaScale > 0.5,
      tail: 0.45 * (1 - smoothstep(9.5, 10.6, t)), tailAngle: 200, orbit: 0.5, pulseSpeed: 3.4,
    }), { opacity: f(lumaFade, 3) })
    : '';

  // ---------------- compose
  const lumaGlowLamp = clamp(0.62 * nearLamp + lampLit, 0, 1.3);
  const beamAngle = -22 - 45 * smoothstep(11.15, 12.0, t) + 8 * Math.sin(t * 2.1);
  const beamOpacity = smoothstep(11.22, 11.72, t) * 0.85;
  const bg = galleryBackground({ t, strikes, lampLit, luma: lumaGlowLamp, beamAngle, beamOpacity });
  const backRain = rain({ t, intensity: 0.65, count: 95, angle: -20, opacity: 0.3, speed: 1450, color: '#bcd9ff', seed: 12 });
  const frontRain = rain({ t: t + 0.6, intensity: 1.0, count: 130, angle: -24, opacity: 0.52, speed: 2050, color: '#e3f1ff', seed: 13 });
  const wind = windStreaks({ t: t * 0.9, intensity: 0.45 + 0.85 * gust + 0.4 * lampLit, count: 15, opacity: 0.3 });

  // contact shadow for Mira on the wet deck
  const contact = ellipse(880, 940, 96, 15, { fill: '#020812', opacity: 0.45, filter: 'url(#blur-tiny)' });

  // world composition
  let world = bg + backRain + contact + pip + mira + gustSwirl + luma + wind + frontRain;

  const push = ease('inOutSine', clamp(t / dur));
  const ignite = smoothstep(9.6, 11.8, t);
  const cam = {
    cx: 960 - 44 * ignite, cy: 574 - 22 * ignite, zoom: 1.025 + 0.045 * push + 0.14 * ignite,
    t, shake: flash * 10 + 7 * pulse(t, 11.55, 0.35) + 2 * gust, seed: 7 + 0,
  };
  let out = camera(world, cam);
  // lightning tint
  if (flash > 0.02) out += rect(0, 0, W, H, { fill: '#b9ccff', opacity: f(flash * 0.09, 3), style: 'mix-blend-mode:screen' });
  // lamp ignition glow over characters
  if (lampLit > 0.005) {
    const sc = worldToScreen(lampC.x, lampC.y, cam);
    out += circle(sc.x, sc.y, 760, { fill: 'url(#glow-gold)', opacity: f(clamp(lampLit, 0, 1) * 0.8, 3), style: 'mix-blend-mode:screen' });
    out += circle(sc.x, sc.y, 260, { fill: 'url(#glow-gold)', opacity: f(clamp(lampLit, 0, 1) * 0.9, 3), style: 'mix-blend-mode:screen' });
    // expanding light rings
    for (let i = 0; i < 3; i++) {
      const u = clamp((t - 11.05 - i * 0.12) / 0.85);
      if (u > 0 && u < 1) {
        out += circle(sc.x, sc.y, 80 + u * 980, { fill: 'none', stroke: '#fff2c2', 'stroke-width': f(16 * (1 - u), 2), opacity: f((1 - u) * 0.55, 3), filter: 'url(#blur-tiny)' });
      }
    }
  }
  // whiteout at the very end (leads into sky reveal)
  out += rect(0, 0, W, H, { fill: '#fffdf4', opacity: f(smoothstep(11.52, 11.94, t), 3) });
  return out;
}

// ============================================================ effects helpers for the sky
function nightSeaReflections({ t, horizon = 880, moonX = 1570, sunX = null, cool = 0.5, warm = 0.3 }) {
  let s = '';
  // aurora / night-colour reflection bands
  for (let i = 0; i < 7; i++) {
    const yy = horizon + 22 + i * 28;
    const ww = 500 + i * 90;
    s += ellipse(1080 + Math.sin(t * 0.5 + i) * 60, yy, ww * 0.6, 6 + i * 1.2, { fill: i % 2 ? '#4f8cff' : '#63e0dc', opacity: f(cool * (0.2 - i * 0.02), 3), filter: 'url(#blur-soft)' });
  }
  // moon road
  for (let i = 0; i < 15; i++) {
    const yy = horizon + 10 + i * 13;
    const ww = (22 + i * 8) * (0.5 + 0.5 * Math.sin(t * 1.7 + i * 1.3));
    s += rect(moonX + Math.sin(t * 0.9 + i * 1.1) * (6 + i * 2.4) - ww / 2, yy, ww, 3 + i * 0.25, { rx: 2, fill: '#fff2c8', opacity: f((0.55 - i * 0.03) * (0.7 + 0.3 * Math.sin(t * 2 + i)), 3) });
  }
  return s;
}

// ============================================================ 4a. SKY REVEAL
export function skyReveal(ctx) {
  const { t, dur } = ctx;
  const clear = smoothstep(0.72, 5.35, t);
  const gapX = 1085;
  const gapY = 470;
  const gapR = 12 + 2550 * clear;
  const maskDefs = `<radialGradient id="sky-gap-grad" gradientUnits="userSpaceOnUse" cx="${gapX}" cy="${gapY}" r="${f(gapR, 1)}"><stop offset="0" stop-color="#000"/><stop offset="0.56" stop-color="#000"/><stop offset="1" stop-color="#fff"/></radialGradient>` +
    `<mask id="sky-gap-mask" maskUnits="userSpaceOnUse" x="-400" y="-400" width="${W + 800}" height="${H + 800}"><rect x="-400" y="-400" width="${W + 800}" height="${H + 800}" fill="url(#sky-gap-grad)"/></mask>`;

  // ---------------- clear night world (revealed through the parting storm)
  let clearW = rect(-400, -400, W + 800, H + 800, { fill: 'url(#sky-night)' });
  clearW += rect(-400, -400, W + 800, 360, { fill: '#02040f', opacity: 0.38 });
  clearW += starField({ t, opacity: 0.96, maxY: 850, bright: 1.05 });
  clearW += aurora({ t, opacity: 0.9, y: 140, scale: 1.05 });
  clearW += moon({ x: 1575, y: 204, r: 92, opacity: 1, glow: 1 });
  clearW += softClouds({ t, seed: 31, count: 5, y0: 560, y1: 760, color: '#31497a', hi: '#a6b9f0', opacity: 0.42, speed: 6, scale: 1.15 });
  clearW += shootingStar({ t, x: 360, y: 230, dx: 380, dy: 92, start: 4.7, period: 4, seed: 2 });
  // night sea + reflections
  clearW += stormSea({ t, horizon: 862, intensity: 0.32, flash: 0, uid: 'nightRevSea', glowX: 330, lit: 0.55 });
  clearW += nightSeaReflections({ t, horizon: 864, moonX: 1575, cool: 0.6, warm: 0.4 });
  // sea horizon haze
  clearW += rect(-100, 852, W + 200, 26, { fill: '#a8c3f0', opacity: 0.22, filter: 'url(#blur-soft)' });

  // ---------------- storm world (masked away by the parting clouds)
  let stormW = rect(-400, -400, W + 800, H + 800, { fill: 'url(#sky-storm-sea)' });
  stormW += stormClouds({ t: t + 18, opacity: 0.98, yShift: 16 });
  // cloud-edge flash glow at the opening
  stormW += ellipse(gapX, gapY, 120 + gapR * 0.72, 90 + gapR * 0.55, { fill: 'none', stroke: '#ffe4a6', 'stroke-width': 34, opacity: f(0.3 * clear * (1 - clear) * 4, 3), filter: 'url(#blur-med)' });
  stormW += stormSea({ t, horizon: 862, intensity: 0.88, flash: 0, uid: 'stormRevSea' });
  stormW += rain({ t: t + 3, intensity: 0.85, count: 130, angle: -19, opacity: 0.4, speed: 1600, color: '#bdd9ff', seed: 17 });

  // ---------------- whale arrival
  const wu = ease('outCubic', clamp((t - 6.35) / 3.1));
  const wOn = smoothstep(6.25, 6.95, t);
  const wx = lerp(1430, 1035, wu);
  const wy = lerp(205, 438, wu) + Math.sin(t * 0.9 + 0.4) * 8 * wOn;
  const wS = lerp(0.4, 0.95, wu);
  const wRot = lerp(-15, -3, wu) + Math.sin(t * 0.6) * 1.2 * wOn;
  const wEye = t > 8.45 ? 'happy' : 'open';
  const wSing = smoothstep(7.1, 7.9, t) * 0.85;
  let whaleW = '';
  if (wOn > 0.001) {
    const cAU = ease('outCubic', clamp((t - 7.3) / 2.8));
    whaleW += g('', drawWhale({
      x: lerp(1650, 1390, cAU), y: lerp(140, 262, cAU) + Math.sin(t * 1.0 + 1) * 10, scale: lerp(0.14, 0.27, cAU),
      flip: false, tint: 'calfA', t, swim: 1.35, swimPhase: 1.2, eye: 'happy', glow: 0.85, uid: 'rcA', aura: 0.8, rot: -6 + 3 * Math.sin(t * 0.7 + 1),
    }), { opacity: f(smoothstep(7.2, 8.0, t), 3) });
    whaleW += g('', drawWhale({
      x: lerp(1500, 1140, cAU), y: lerp(80, 148, cAU) + Math.sin(t * 1.2 + 2) * 8, scale: lerp(0.12, 0.2, cAU),
      flip: false, tint: 'calfB', t, swim: 1.5, swimPhase: 2.4, eye: 'happy', glow: 0.8, uid: 'rcB', aura: 0.7, rot: -9 + 3 * Math.sin(t * 0.8 + 2),
    }), { opacity: f(smoothstep(7.7, 8.5, t), 3) });
    whaleW += g('', drawWhale({
      x: wx, y: wy, scale: wS, flip: false, tint: 'adult', t, swim: 1.0, swimPhase: 0.45, eye: wEye,
      glow: lerp(0.5, 1.0, wu), uid: 'rAstra', aura: 1.0 + 0.15 * wSing, rot: wRot, sing: wSing,
    }), { opacity: f(wOn, 3) });
  }

  // ---------------- lighthouse + beam foreground
  const lhX = 292; const lhBase = 1178; const lhH = 652;
  const lc = lanternCentre(lhX, lhBase, lhH);
  const lh = drawLighthouse({ x: lhX, y: lhBase, height: lhH, lit: 1, litGlow: 1, t, uid: 'lhRev' });
  const burst = pulse(t, 0.18, 0.42) + 0.5 * pulse(t, 0.55, 0.3);
  const beamOp = clamp(smoothstep(0.05, 0.55, t) * 0.95, 0, 1);
  const beamAngle = -31 + 8 * Math.sin(t * 0.55 + 0.4);
  const beams = drawBeam({ cx: lc.x, cy: lc.y, angle: beamAngle, length: 2050, spread: 0.075, opacity: beamOp, width: 1.45, uid: 'rev', t, scale: 1 });

  // ---------------- compose world
  let w = clearW + g('', '<defs>' + maskDefs + '</defs>' + stormW, { mask: 'url(#sky-gap-mask)' });
  // starlight / aurora haze edge where storm parts (adds depth)
  w += moon({ x: 1575, y: 204, r: 92, opacity: 0.25 * clear, glow: 0.4 });
  w += whaleW;
  w += lh;
  // golden burst & beams (screen space kept in world coords, then camera)
  w += circle(lc.x, lc.y, 500, { fill: 'url(#glow-gold)', opacity: f(clamp(0.35 + burst, 0, 1), 3), style: 'mix-blend-mode:screen' });
  w += beams;
  // sparkles around the revealed sky
  w += sparkleBurst({ t, x: 1380, y: 610, r: 150, count: 12, seed: 4, t0: 4.7, life: 1.9, opacity: 0.85 });
  w += sparkleBurst({ t, x: 840, y: 280, r: 180, count: 14, seed: 9, t0: 7.6, life: 2.4, opacity: 0.9 });
  w += sparkleBurst({ t, x: 1250, y: 520, r: 210, count: 16, seed: 15, t0: 8.5, life: 2.2, opacity: 0.85 });
  w += dustMotes({ t, x: 120, y: 520, w: 900, h: 500, count: 26, color: '#ffe9b0', opacity: 0.4, seed: 4 });

  // camera tilts up while the sky opens
  const tilt = ease('inOutCubic', clamp((t - 0.65) / 5.1));
  const cam = {
    cx: 960 + 26 * tilt, cy: 602 - 58 * tilt, zoom: 1.045 - 0.04 * tilt, t,
    shake: 15 * pulse(t, 0.08, 0.33) + 5 * pulse(t, 0.42, 0.22) + 10 * pulse(t, 0.74, 0.25), seed: 11,
  };
  let out = camera(w, cam);

  // screen-space overlays
  out += rect(0, 0, W, H, { fill: '#fffdf5', opacity: f(1 - smoothstep(0, 0.95, t), 3) }); // carry-over whiteout from ignition
  out += circle(960, 470, 900, { fill: 'url(#glow-gold)', opacity: f(0.22 * burst, 3), style: 'mix-blend-mode:screen' });
  // golden flash on the reveal crest
  out += rect(0, 0, W, H, { fill: '#ffeec2', opacity: f(0.3 * pulse(t, 4.6, 0.5), 3), style: 'mix-blend-mode:screen' });
  return out;
}

// ============================================================ 4b. WHALE ENCOUNTER
function skyPlatform(t) {
  const yBase = (x) => 986 - 0.055 * x + 0.00011 * x * x;
  // ---- lantern room edge at far left (framing)
  let pillar = rect(-60, 250, 128, 790, { fill: '#0a1729', stroke: '#06101e', 'stroke-width': 4 }) +
    path('M 20,360 L 62,360 L 70,742 L 14,742 Z', { fill: '#ffdf8d', opacity: 0.72 }) +
    path('M 20,360 L 30,360 L 26,742 L 14,742 Z', { fill: '#fff8de', opacity: 0.5 }) +
    line(44, 290, 44, 742, { stroke: '#0a1729', 'stroke-width': 9 }) + line(0, 742, 70, 742, { stroke: '#0a1729', 'stroke-width': 12 }) +
    path('M -60,250 C 10,220 96,240 110,300 L 110,332 L -60,318 Z', { fill: '#12243a' });
  // warm glow from the lantern glass
  pillar += circle(40, 560, 380, { fill: 'url(#lr-warm-pool)', opacity: 0.75, style: 'mix-blend-mode:screen' });

  // ---- railing behind characters
  const railX0 = -40; const railX1 = 842;
  const pathOf = (fn, step = 46) => {
    let d = '';
    for (let x = railX0; x <= railX1 + 0.1; x += step) d += `${x === railX0 ? 'M' : 'L'} ${f(x)} ${f(fn(x))} `;
    return d;
  };
  let rail = '';
  for (let x = 10; x <= railX1; x += 82) {
    const yb = yBase(x) - 4;
    const yt = yBase(x) - 150;
    rail += line(x, yb, x, yt, { stroke: '#0b1a2c', 'stroke-width': 6, 'stroke-linecap': 'round' }) + line(x - 1.5, yb, x - 1.5, yt, { stroke: '#3e6a90', 'stroke-width': 1.8, opacity: 0.5 });
  }
  rail += path(pathOf((x) => yBase(x) - 150), { fill: 'none', stroke: '#0a182b', 'stroke-width': 11, 'stroke-linecap': 'round' }) +
    path(pathOf((x) => yBase(x) - 153), { fill: 'none', stroke: '#5d8bb2', 'stroke-width': 2.6, 'stroke-linecap': 'round', opacity: 0.6 }) +
    path(pathOf((x) => yBase(x) - 78), { fill: 'none', stroke: '#0a182b', 'stroke-width': 6 }) +
    path(pathOf((x) => yBase(x) - 4), { fill: 'none', stroke: '#081424', 'stroke-width': 11 });

  // ---- deck
  let deckPath = '';
  for (let x = -100; x <= 1230; x += 40) deckPath += `${x === -100 ? 'M' : 'L'} ${f(x)} ${f(yBase(x))} `;
  deckPath += 'L 1230 1400 L -100 1400 Z';
  const deck = path(deckPath, { fill: 'url(#gal-deck)' }) +
    path(pathOf((x) => yBase(x), 40), { fill: 'none', stroke: '#74a6cf', 'stroke-width': 4, opacity: 0.42 });
  // wet sheen + warm/cool reflections on the deck
  let wet = '';
  wet += ellipse(300, 1002, 310, 30, { fill: 'url(#lr-warm-pool)', opacity: 0.75, style: 'mix-blend-mode:screen' });
  wet += ellipse(700, 1020, 300, 28, { fill: 'url(#gal-puddle-cyan)', opacity: 0.65 });
  for (let i = 0; i < 7; i++) {
    const h = hash(i * 7.7 + 2);
    wet += ellipse(140 + h * 760, 988 + h * 58, 50 + h * 80, 3.2, { fill: i % 2 ? '#ffe6aa' : '#9fdcff', opacity: 0.22 + 0.12 * Math.sin(t * 2 + i) });
  }
  // tiny pebbles / bolts
  for (let i = 0; i < 8; i++) wet += circle(80 + i * 122, 968 + i * 7 + (i % 2) * 5, 4, { fill: '#203a55', opacity: 0.6 });

  return pillar + rail + deck + wet;
}

function songMotes(t, sing, x0, y0) {
  if (sing <= 0.01) return '';
  let s = '';
  for (let i = 0; i < 22; i++) {
    const h1 = hash(i * 13.1 + 2.2); const h2 = hash(i * 7.7 + 5.5);
    const u = ((t * (0.24 + h2 * 0.14) + h1) % 1 + 1) % 1;
    const px = x0 - u * 520 + Math.sin(u * 9 + i * 1.3 + t * 0.6) * 70 * (0.4 + u);
    const py = y0 - u * 210 + Math.sin(u * 12 + i * 2.1 + t * 0.8) * 46 - 40 * Math.sin(u * Math.PI);
    const op = Math.sin(Math.PI * Math.pow(u, 0.75)) * sing;
    const sz = 5 + h2 * 8;
    s += star4(px, py, sz, t * 50 + i * 35, i % 3 === 0 ? '#ffe2a0' : i % 3 === 1 ? '#aef3ff' : '#ffffff', f(clamp(op, 0, 1), 3), true);
    s += circle(px, py, sz * 1.6, { fill: i % 2 ? '#ffe2a0' : '#aef3ff', opacity: f(op * 0.16, 3), filter: 'url(#blur-tiny)' });
  }
  return s;
}

export function whaleEncounter(ctx) {
  const { t, dur, shot } = ctx;
  const c11 = localCue(shot, 0); // Mira
  const c12 = localCue(shot, 1); // Pip
  const c13 = localCue(shot, 2); // Mira
  const singStart = 12.62;
  const sing = smoothstep(singStart, singStart + 0.45, t) * 0.95 + 0.3 * window01(t, 1.25, 2.8, 0.35);
  const blinkA = blinkAt(t + 0.3, 5.6); // whale blink-ish

  // ---------------- sky
  let w = '';
  w += rect(-400, -400, W + 800, H + 800, { fill: 'url(#sky-night)' });
  w += rect(-400, -400, W + 800, 340, { fill: '#02040f', opacity: 0.35 });
  w += starField({ t, opacity: 0.95, maxY: 870, bright: 1.03, drift: t * 3 });
  w += aurora({ t: t + 2.2, opacity: 0.84, y: 88, scale: 1.1 });
  w += moon({ x: 1668, y: 174, r: 86, opacity: 1, glow: 1.08 });
  w += shootingStar({ t, x: 420, y: 118, dx: 400, dy: 96, start: 3.8, period: 10, seed: 5 });
  w += shootingStar({ t, x: 760, y: 90, dx: 280, dy: 72, start: 8.9, period: 10, seed: 8 });
  // low clouds near horizon
  w += softClouds({ t, seed: 77, count: 6, y0: 780, y1: 872, color: '#33477a', hi: '#a497ff', opacity: 0.5, speed: 5, scale: 1.3 });
  // night sea
  w += stormSea({ t, horizon: 880, intensity: 0.3, flash: 0, uid: 'encSea' });
  w += nightSeaReflections({ t, horizon: 882, moonX: 1668, cool: 0.65, warm: 0.5 });
  w += rect(-100, 866, W + 200, 28, { fill: '#a8c3f0', opacity: 0.2, filter: 'url(#blur-soft)' });

  // ---------------- whales
  const driftX = 16 * Math.sin(t * 0.23) - t * 0.5;
  const astraX = 1108 + driftX;
  const astraY = 448 + 12 * Math.sin(t * 0.42 + 0.5);
  const astraEye = t > singStart + 0.08 ? 'happy' : blinkA < 0.35 ? 'blink' : 'open';
  const calves = [];
  calves.push(g('', drawWhale({
    x: 1548 + 28 * Math.sin(t * 0.3 + 1), y: 258 + 15 * Math.sin(t * 0.6 + 0.5), scale: 0.3,
    flip: false, tint: 'calfA', t, swim: 1.45, swimPhase: 1.2, eye: t > singStart + 0.2 ? 'happy' : 'open', glow: 0.9,
    uid: 'eCalfA', aura: 0.85, rot: -4 + 3 * Math.sin(t * 0.5 + 1),
  }), { opacity: 0.96 }));
  calves.push(g('', drawWhale({
    x: 1282 + 22 * Math.sin(t * 0.34 + 2), y: 142 + 10 * Math.sin(t * 0.7 + 1), scale: 0.215,
    flip: true, tint: 'calfB', t, swim: 1.6, swimPhase: 2.4, eye: t > singStart + 0.2 ? 'happy' : 'open', glow: 0.85,
    uid: 'eCalfB', aura: 0.8, rot: 4 + 3 * Math.sin(t * 0.45 + 2),
  }), { opacity: 0.93 }));

  const astra = drawWhale({
    x: astraX, y: astraY, scale: 1.08, flip: false, tint: 'adult', t, swim: 1.0, swimPhase: 0.4, eye: astraEye,
    glow: 0.95 + 0.05 * sing, uid: 'eAstra', aura: 1.02 + 0.12 * sing, rot: -2 + 1.2 * Math.sin(t * 0.3), sing,
  });
  // song pulse halo behind whale mouth
  let songGlow = '';
  if (sing > 0.01) {
    songGlow = circle(astraX - 470, astraY + 45, 260, { fill: 'url(#glow-gold)', opacity: f(0.45 * sing, 3), style: 'mix-blend-mode:screen' }) +
      songMotes(t, sing, astraX - 450, astraY + 55);
  }
  // floating sparkles between whale and children
  let skySparkles = '';
  for (let i = 0; i < 12; i++) {
    const h1 = hash(i * 3.3 + 1); const h2 = hash(i * 9.1 + 4);
    const px = 520 + h1 * 1000 + Math.sin(t * 0.5 + i) * 24;
    const py = 260 + h2 * 380 + Math.cos(t * 0.6 + i * 1.7) * 16;
    const tw = 0.5 + 0.5 * Math.sin(t * (1.1 + h2) + i * 2.2);
    skySparkles += star4(px, py, 5 + h1 * 7, t * 20 + i * 30, i % 3 ? '#fff0c4' : '#aef3ff', f((0.35 + 0.45 * tw) * (0.7 + 0.3 * sing), 3), true);
  }

  // ---------------- foreground platform & characters
  const platform = skyPlatform(t);
  // characters
  const mTalk = talkParams(ctx, 'mira');
  const pTalk = talkParams(ctx, 'pip');
  let mLook = { x: 0.65, y: -0.62 }; let mBrow = 0.15; let mBrowR = 0.6; let mSmile = 0.55; let mTilt = 4; let mEye = 1.03;
  let mArmL = 10; let mArmR = -12; let mLean = 0; let mExtraO = 0; let mExtraShape = null;
  if (t < c11.s) {
    mLook = { x: 0.65, y: -0.62 }; mBrow = 0.15; mBrowR = 0.65; mSmile = 0.55; mTilt = 5; mEye = 1.05; mArmL = 10; mArmR = -14;
  } else if (t < c11.e + 0.3) {
    const u = clamp((t - c11.s) / c11.dur);
    mLook = { x: 0.62, y: -0.58 }; mBrow = 0.26; mBrowR = 0.35; mSmile = 0.46; mTilt = 4 + Math.sin(u * Math.PI) * 2; mEye = 1.02;
    mArmR = -18 - 34 * Math.sin(Math.PI * u); mArmL = 11;
  } else if (t < c12.s - 0.15) {
    mLook = { x: 0.78, y: 0.02 }; mBrow = 0.15; mBrowR = 0.4; mSmile = 0.55; mTilt = 2; mEye = 1.02; mArmR = -18;
  } else if (t < c12.e + 0.35) {
    // listens to Pip's analysis, glancing between him and the whale
    const toWhale = smoothstep(5.4, 6.2, t) * (1 - smoothstep(8.3, 8.8, t));
    mLook = { x: lerp(0.8, 0.65, toWhale), y: lerp(0.04, -0.55, toWhale) };
    mBrow = 0.12; mBrowR = 0.35 + 0.2 * Math.sin(t * 1.7) * toWhale; mSmile = 0.58 + 0.12 * smoothstep(4.2, 5.2, t);
    mTilt = lerp(2, 5, toWhale) + Math.sin(t * 1.2) * 1.2; mEye = 1.03; mArmR = -20; mArmL = 11;
  } else if (t < c13.s - 0.25) {
    // thoughtful pause, hand to heart
    const u = smoothstep(c12.e + 0.35, c13.s - 0.1, t);
    mLook = { x: 0.63, y: -0.58 }; mBrow = 0.22; mBrowR = 0.3; mSmile = lerp(0.65, 0.55, u); mTilt = 4; mEye = 1.02;
    mArmR = lerp(-20, 18, u); mArmL = 10;
  } else if (t < c13.e + 0.3) {
    // "We'll keep it shining for you. Promise."
    const u = smoothstep(c13.s - 0.1, c13.s + 0.85, t);
    mLook = { x: 0.64, y: -0.55 }; mBrow = 0.22; mBrowR = 0.28; mSmile = 0.72; mTilt = 4; mEye = 1.03;
    mArmR = lerp(18, -64, u); mArmL = 12; mLean = 1.2;
  } else {
    // whale sings; Mira waves, beaming
    mLook = { x: 0.64, y: -0.55 }; mBrow = 0.22; mBrowR = 0.38; mSmile = 0.86; mTilt = 5; mEye = 1.04;
    const wave = smoothstep(c13.e + 0.3, singStart + 0.35, t);
    mArmR = lerp(-64, -112, wave) + Math.sin(t * 4.6) * 11 * wave; mArmL = 13; mLean = 1.0;
    mExtraShape = 'O'; mExtraO = 0.22;
  }
  mEye = Math.min(mEye, blinkAt(t + 4.9, 6.2));
  const mira = drawMira({
    x: 322, y: 982, scale: 0.66, t, uid: 'm4', armL: mArmL, armR: mArmR, headTilt: mTilt, look: mLook, eyeOpen: mEye,
    brow: mBrow, browRaise: mBrowR, smile: mSmile, wind: 0.34, faceLight: 0.34, shadow: 0.5, lean: mLean,
    mouthShape: mTalk.talking ? mTalk.mouthShape : mExtraShape, mouthAmp: mTalk.talking ? mTalk.mouthAmp : mExtraO,
  });

  let pEye = 'wide'; let pLook = { x: 0.65, y: -0.5 }; let pArmL = 28; let pArmR = -28; let pTilt = 2;
  let pX = 592; let pY = 706; let pBob = Math.sin(t * 2.2 + 0.5) * 6; let pScale = 0.68;
  if (t < c12.s - 0.15) {
    pEye = t > 2.3 ? 'normal' : 'wide'; pLook = { x: 0.65, y: -0.5 }; pTilt = 3; pArmL = 28; pArmR = -28;
  } else if (t < c12.e + 0.25) {
    // Pip's analysis
    const lt = t - c12.s;
    if (lt < 0.7) { pEye = 'scan'; pLook = { x: 0.5, y: -0.4 }; pTilt = -3; }
    else if (lt < 2.0) { pEye = 'normal'; pLook = { x: 0.65, y: -0.5 }; pTilt = 2; }
    else if (lt < 2.85) { pEye = 'wide'; pLook = { x: 0.68, y: -0.52 }; pTilt = 5; pBob += -6 * Math.abs(Math.sin(lt * 6)); }
    else if (lt < 4.2) { pEye = 'scan'; pLook = { x: 0.4 + Math.sin(lt * 5) * 0.35, y: -0.5 }; pTilt = Math.sin(lt * 4.2) * 7; }
    else if (lt < 4.95) { pEye = 'wide'; pLook = { x: 0.45, y: -0.72 }; pTilt = -6; pBob += -8; }
    else { pEye = 'normal'; pLook = { x: -0.75, y: 0.05 }; pTilt = -2; }
    pArmL = 30 + 20 * (0.5 + 0.5 * Math.sin(lt * 3.3)); pArmR = -30 - 20 * (0.5 + 0.5 * Math.sin(lt * 2.7 + 1));
    const shrug = window01(lt, 5.1, 6.0, 0.25);
    pArmL += 34 * shrug; pArmR -= 34 * shrug; if (shrug > 0.2) pEye = 'normal';
  } else if (t < c13.s - 0.25) {
    pEye = 'normal'; pLook = { x: -0.75, y: 0.05 }; pTilt = -3; pArmL = 28; pArmR = -28;
  } else if (t < c13.e + 0.3) {
    const toWhale = smoothstep(c13.s + 0.6, c13.s + 1.3, t);
    pEye = t > c13.e - 0.35 ? 'happySoft' : 'normal';
    pLook = { x: lerp(-0.7, 0.62, toWhale), y: lerp(0.05, -0.5, toWhale) }; pTilt = lerp(-3, 3, toWhale); pArmL = 28; pArmR = -28;
  } else {
    // whale song! Pip joins the wave
    const wv = smoothstep(c13.e + 0.3, singStart + 0.3, t);
    pEye = 'happy'; pLook = { x: 0.62, y: -0.5 };
    pArmL = lerp(28, 106, wv) + Math.sin(t * 5.2) * 10 * wv; pArmR = -32; pTilt = 4 + Math.sin(t * 2.6) * 3;
    pBob = Math.sin(t * 3.0) * 7 - 6 * wv; pY -= 6 * wv;
  }
  if (pEye === 'normal' && blinkAt(t + 2.4, 9.4) < 0.35) pEye = 'blink';
  const pip = drawPip({
    x: pX, y: pY, scale: pScale, t, uid: 'p4', eye: pEye, look: pLook, armL: pArmL, armR: pArmR, tilt: pTilt,
    bob: pBob, charge: 0.35 + 0.3 * sing,
  });

  const chars = ellipse(322, 986, 78, 12, { fill: '#020812', opacity: 0.45, filter: 'url(#blur-tiny)' }) + pip + mira;

  let world = w + calves.join('') + songGlow + astra + skySparkles + platform + chars;
  // soft cloud wisps drifting in front of the whale's tail / lower sky
  world += softClouds({ t: t + 3, seed: 91, count: 3, y0: 730, y1: 840, color: '#3d4f88', hi: '#a495ff', opacity: 0.28, speed: 7, scale: 1.55 });
  world += dustMotes({ t, x: 600, y: 400, w: 1100, h: 420, count: 22, color: '#ffe9b0', opacity: 0.3 + 0.2 * sing, seed: 6 });

  const push = ease('inOutSine', clamp(t / dur));
  const cam = { cx: 982 + 46 * push, cy: 566 - 30 * push, zoom: 1.022 + 0.062 * push, t, dx: 0, dy: 0 };
  let out = camera(world, cam);
  // golden song wash
  if (sing > 0.01) {
    const sc = worldToScreen(astraX - 250, astraY, cam);
    out += circle(sc.x, sc.y, 720, { fill: 'url(#glow-gold)', opacity: f(0.18 * sing, 3), style: 'mix-blend-mode:screen' });
  }
  // fade to black for the scene transition
  out += rect(0, 0, W, H, { fill: '#03040c', opacity: f(smoothstep(dur - 0.62, dur - 0.04, t), 3) });
  return out;
}

// ============================================================ 5. DAWN FINALE
function endCard(t, dur) {
  const a = window01(t, 8.15, 12.15, 0.8);
  if (a <= 0.001) return '';
  const rise = (1 - ease('outCubic', clamp((t - 8.15) / 1.4))) * 16;
  const inner = ellipse(960, 512, 940, 358, { fill: 'url(#title-scrim)' }) +
    rect(0, 0, W, H, { fill: '#0a0c1c', opacity: 0.36 }) +
    star4(960, 402, 9, 0, '#ffe4a6', 0.9, true) +
    text(960, 470, 'THE LAST LIGHT', {
      'font-family': "'C059', 'Liberation Serif', serif", 'font-size': 98, 'font-weight': 700,
      'letter-spacing': 12, 'text-anchor': 'middle', fill: 'url(#title-gold)', filter: 'url(#title-shadow)',
    }) +
    line(730, 518, 890, 518, { stroke: '#d8b371', 'stroke-width': 1.5, opacity: 0.7 }) +
    star4(960, 518, 10, 0, '#ffe4a6', 0.95, true) +
    line(1030, 518, 1190, 518, { stroke: '#d8b371', 'stroke-width': 1.5, opacity: 0.7 }) +
    text(960, 578, 'Made entirely with code.', { 'font-size': 36, 'font-weight': 500, 'letter-spacing': 4, 'text-anchor': 'middle', fill: '#fff8ea' }) +
    text(960, 634, 'SVG frames   ·   synthesized voices   ·   procedural score', { 'font-size': 24, 'letter-spacing': 3, 'text-anchor': 'middle', fill: '#d3deee' }) +
    text(960, 712, 'L U M E N   E N G I N E', { 'font-size': 20, 'font-weight': 700, 'letter-spacing': 8, 'text-anchor': 'middle', fill: '#e2bd7d' });
  return g(`translate(0 ${f(rise, 2)})`, inner, { opacity: f(a, 3) });
}

export function dawnFinale(ctx) {
  const { t, dur } = ctx;
  const rise = ease('inOutSine', clamp(t / dur));
  const sunX = 1232;
  const sunY = lerp(728, 694, ease('inOutSine', clamp(t / 10.5)));
  const warmth = smoothstep(0, 3.5, t);

  let w = '';
  w += rect(-400, -400, W + 800, H + 800, { fill: 'url(#sky-dawn)' });
  w += rect(-400, -400, W + 800, 260, { fill: '#0c1340', opacity: 0.3 });
  w += starField({ t, opacity: 0.32 * (1 - smoothstep(0, 4.8, t)), maxY: 430, bright: 0.8, warm: false });

  // sun halo + slow rotating god rays
  w += circle(sunX, sunY, 690, { fill: 'url(#sun-halo)', opacity: 0.95 });
  let rays = '';
  for (let i = 0; i < 11; i++) {
    const base = 196 + i * 14.6 + Math.sin(t * 0.22 + i * 1.3) * 2.2;
    const a0 = (base - 1.7) * Math.PI / 180;
    const a1 = (base + 1.7) * Math.PI / 180;
    const len = 1500;
    const x0 = sunX + Math.cos(a0) * len; const y0 = sunY + Math.sin(a0) * len;
    const x1 = sunX + Math.cos(a1) * len; const y1 = sunY + Math.sin(a1) * len;
    const op = 0.055 + 0.045 * Math.sin(t * 0.5 + i * 2.1);
    rays += polygon(`${sunX},${sunY} ${f(x0)},${f(y0)} ${f(x1)},${f(y1)}`, { fill: '#ffe6b0', opacity: f(Math.max(0, op), 3) });
  }
  w += g('', rays, { style: 'mix-blend-mode:screen' });
  w += circle(sunX, sunY, 84, { fill: 'url(#dawn-sun)' });
  w += circle(sunX, sunY, 102, { fill: 'none', stroke: '#fff0c4', 'stroke-width': 10, opacity: 0.35, filter: 'url(#blur-soft)' });

  // high clouds
  w += softClouds({ t, seed: 41, count: 7, y0: 310, y1: 560, color: '#ff9f9a', hi: '#ffe2b8', opacity: 0.48, speed: 5.5, scale: 1.25 });
  w += softClouds({ t: t + 2.2, seed: 52, count: 6, y0: 560, y1: 680, color: '#9c6ea8', hi: '#ffc4a8', opacity: 0.45, speed: 8, scale: 1.5 });
  // thin streaks across the sun
  w += path('M 760,704 C 960,690 1180,698 1400,712', { fill: 'none', stroke: '#ffe2bd', 'stroke-width': 13, 'stroke-linecap': 'round', opacity: 0.32, filter: 'url(#blur-tiny)' }) +
    path('M 1040,668 C 1160,660 1280,662 1400,672', { fill: 'none', stroke: '#fff0d2', 'stroke-width': 8, 'stroke-linecap': 'round', opacity: 0.28, filter: 'url(#blur-tiny)' });

  // calm sea
  w += calmSea({ t, horizon: 730, sunX, sunGlow: 1, whaleShadow: 0.3 });
  w += seaStacks({ t, horizon: 738, x: 176, scale: 0.5, opacity: 0.4, flash: 0 });
  w += seaStacks({ t, horizon: 738, x: 300, scale: 0.3, opacity: 0.32, flash: 0 });

  // right headland + lighthouse
  const lhX = 1704; const lhBase = 810; const lhH = 402;
  w += path('M 1400,900 C 1470,864 1548,832 1622,820 C 1694,808 1760,790 1832,792 C 1880,793 1930,784 2000,790 L 2000,990 L 1400,990 Z', { fill: 'url(#dawn-headland)' });
  w += path('M 1420,886 C 1484,856 1552,828 1622,818 C 1694,806 1760,788 1832,790 C 1880,791 1930,782 1980,788', { fill: 'none', stroke: '#ffc99b', 'stroke-width': 4, 'stroke-linecap': 'round', opacity: 0.62 });
  w += g('translate(1550 812)', path('M -46,16 L -34,-22 L 4,-42 L 42,-20 L 50,16 Z', { fill: '#3a356e', opacity: 0.9 }) + path('M -34,-22 L 4,-42 L 16,-10 L -22,4 Z', { fill: '#4c4684', opacity: 0.8 }));
  w += drawLighthouse({ x: lhX, y: lhBase, height: lhH, lit: 1, litGlow: 1, t, uid: 'lhDawn' });
  const lc = lanternCentre(lhX, lhBase, lhH);
  const dawnBeamAngle = -4 + 14 * Math.sin(t * 0.33 + 0.7);
  w += drawBeam({ cx: lc.x, cy: lc.y, angle: dawnBeamAngle, length: 1950, spread: 0.075, opacity: 0.5, width: 1.15, uid: 'dawn', t, scale: 1 });
  w += circle(lc.x, lc.y, 260, { fill: 'url(#glow-gold)', opacity: 0.55, style: 'mix-blend-mode:screen' });

  // whale family flying toward the sunrise
  const wx = lerp(690, 900, rise) + 10 * Math.sin(t * 0.32);
  const wy = lerp(420, 362, rise) + 10 * Math.sin(t * 0.46 + 0.5);
  w += g('', drawWhale({
    x: wx - 190, y: wy + 118, scale: 0.34, flip: true, tint: 'calfB', t, swim: 0.92, swimPhase: 2.2, eye: 'happy', glow: 0.85,
    uid: 'dCalfB', aura: 0.8, rot: -2 + 2 * Math.sin(t * 0.4 + 1), sing: 0,
  }), { opacity: 0.95 });
  w += g('', drawWhale({
    x: wx + 268, y: wy - 92, scale: 0.42, flip: true, tint: 'calfA', t, swim: 0.86, swimPhase: 1.1, eye: 'happy', glow: 0.9,
    uid: 'dCalfA', aura: 0.85, rot: -3 + 2.2 * Math.sin(t * 0.35), sing: 0,
  }), { opacity: 0.96 });
  w += drawWhale({
    x: wx, y: wy, scale: 0.68, flip: true, tint: 'adult', t, swim: 0.72, swimPhase: 0.3, eye: 'happy', glow: 1.0,
    uid: 'dAstra', aura: 1.05, rot: -3 + 1.6 * Math.sin(t * 0.3), sing: 0.5 * (1 - smoothstep(1.8, 5.2, t)),
  });
  // clouds drifting in front of the whales' tails
  w += softClouds({ t: t + 5, seed: 63, count: 5, y0: 636, y1: 706, color: '#ffcfae', hi: '#fff2d6', opacity: 0.42, speed: 10, scale: 1.3 });
  // floating gold motes / sparkles
  w += dustMotes({ t, x: 420, y: 180, w: 1320, h: 600, count: 28, color: '#fff0c0', opacity: 0.55, seed: 2 });
  for (let i = 0; i < 10; i++) {
    const h1 = hash(i * 3.9 + 1.1); const h2 = hash(i * 8.1 + 3.7);
    const px = 480 + h1 * 1080 + Math.sin(t * 0.4 + i) * 30;
    const py = 180 + h2 * 420 + Math.cos(t * 0.5 + i * 1.4) * 12;
    const tw = 0.5 + 0.5 * Math.sin(t * (1.0 + h2) + i * 2.4);
    w += star4(px, py, 5 + h1 * 6, t * 24 + i * 30, i % 3 ? '#fff3cf' : '#ffd9a0', f(0.3 + 0.45 * tw, 3), true);
  }

  // foreground ledge
  const ledge = path('M -90,936 C 120,916 322,936 500,992 C 600,1024 690,1060 764,1130 L -90,1130 Z', { fill: 'url(#dawn-ledge)' }) +
    path('M -90,936 C 120,916 322,936 500,992 C 600,1024 690,1060 764,1130', { fill: 'none', stroke: '#ffc58f', 'stroke-width': 5, opacity: 0.65 });
  // Mira & Pip
  const mTalk = talkParams(ctx, 'mira');
  const blinkM = blinkAt(t + 7.6, 11.2);
  const mArmR = -128 + 13 * Math.sin(t * 4.3);
  const mira = drawMira({
    x: 302, y: 956, scale: 0.68, t, uid: 'm5', armL: 10 + Math.sin(t * 1.6) * 2, armR: mArmR, headTilt: 4 + Math.sin(t * 1.1) * 1.5,
    look: { x: 0.64, y: -0.55 }, eyeOpen: Math.min(1.02, blinkM), brow: 0.15, browRaise: 0.28, smile: 0.82, wind: 0.52,
    faceLight: 0.55, shadow: 0.45, mouthShape: mTalk.talking ? mTalk.mouthShape : null, mouthAmp: mTalk.talking ? mTalk.mouthAmp : 0,
  });
  let pEye = 'happy';
  if (blinkAt(t + 4.2, 14.8) < 0.3) pEye = 'blink';
  const pip = drawPip({
    x: 566, y: 704 - 4 * Math.sin(t * 1.7), scale: 0.7, t, uid: 'p5', eye: pEye, look: { x: 0.62, y: -0.5 },
    armL: 116 + 11 * Math.sin(t * 4.6 + 1), armR: -28, tilt: 4 + 3 * Math.sin(t * 2.1), bob: Math.sin(t * 2.2) * 7,
    charge: 0.45, thruster: 0.75,
  });
  const shadow = ellipse(302, 960, 80, 12, { fill: '#101332', opacity: 0.4, filter: 'url(#blur-tiny)' });
  // foreground grass & flowers (overlap feet slightly)
  let grass = '';
  const tufts = [[-20, 944], [70, 928], [150, 928], [240, 940], [400, 966], [470, 986], [540, 1012], [640, 1050]];
  for (let i = 0; i < tufts.length; i++) {
    const [gx, gy] = tufts[i];
    const sw = Math.sin(t * 2.1 + i * 1.3) * 6;
    grass += path(`M ${gx - 14},${gy + 66} q -6,-34 ${f(-14 + sw)},-52 M ${gx},${gy + 68} q 2,-40 ${f(6 + sw)},-64 M ${gx + 14},${gy + 66} q 10,-30 ${f(22 + sw)},-46 M ${gx - 28},${gy + 72} q -12,-20 ${f(-22 + sw)},-34`, {
      fill: 'none', stroke: i % 2 ? '#20264f' : '#2c2c5e', 'stroke-width': 5, 'stroke-linecap': 'round',
    });
    if (i % 2 === 0) {
      grass += line(gx + 6 + sw * 0.4, gy + 6, gx + 8 + sw * 0.7, gy - 14, { stroke: '#3d3a70', 'stroke-width': 3 }) +
        circle(gx + 8 + sw * 0.7, gy - 17, 6.5, { fill: '#ffd58a' }) + circle(gx + 8 + sw * 0.7, gy - 17, 2.6, { fill: '#ff9f7a' });
    }
  }

  let world = w + ledge + shadow + pip + mira + grass;
  const cam = { cx: 982 - 44 * rise, cy: 554 - 8 * rise, zoom: 1.058 - 0.058 * rise, t };
  let out = camera(world, cam);
  // warm overlay + fades
  out += rect(0, 0, W, H, { fill: '#ffd9a0', opacity: f(0.05 * warmth, 3), style: 'mix-blend-mode:screen' });
  out += endCard(t, dur);
  out += rect(0, 0, W, H, { fill: '#03040c', opacity: f(1 - smoothstep(0, 0.85, t), 3) });
  out += rect(0, 0, W, H, { fill: '#03040c', opacity: f(smoothstep(dur - 1.05, dur - 0.04, t), 3) });
  return out;
}

export function sceneDefs() {
  return [
    rg('dawn-sun', [[0, '#fffbe9'], [0.55, '#ffe191'], [1, '#ffb65b']], { cx: '45%', cy: '42%', r: '62%' }),
    lg('dawn-headland', [[0, '#5b4a88'], [0.35, '#3a3570'], [1, '#1c2252']], { x1: 0, y1: 0, x2: 0.2, y2: 1 }),
    lg('dawn-ledge', [[0, '#232856'], [0.5, '#171c44'], [1, '#0c1030']], { x1: 0, y1: 0, x2: 0.1, y2: 1 }),
  ].join('');
}

export const SHOTS = {
  stormWide,
  lampRoomTalk,
  lampRoomLuma,
  galleryAction,
  skyReveal,
  whaleEncounter,
  dawnFinale,
};
