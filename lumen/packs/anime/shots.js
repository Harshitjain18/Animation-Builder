// Shot composer for the built-in anime visual pack: staging, camera, weather, symbols,
// captions, title/end cards. Pure function of ctx; deterministic for every frame.
import {
  TAU, clamp, lerp, mix, shade, ease, f, esc, hash, noise1, smoothstep,
  path, ellipse, circle, rect, line, polygon, text,
} from '../../core/svg.js';
import { getPalette } from './palette.js';
import { drawBackdrop, weatherLayer } from './backdrops.js';
import { characterRig, speechAt, blinkAt } from './rig.js';
import { symbolSvg } from './symbols.js';
import { mapTiming } from './timing.js';

function seedOf(str) {
  let h = 0;
  const s = String(str || 'shot');
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) >>> 0;
  return (h % 10000) / 10000;
}

function cameraFor(framing, t, dur, seed, W, H, tm) {
  const active = !!(tm && tm.active);
  const p = active ? tm.prog : clamp(t / Math.max(0.001, dur));
  const e = active ? tm.prog : ease('inOutSine', p);
  let zoom = 1, dx = 0, dy = 0, rot = 0, shake = 0;
  if (framing === 'wide') { zoom = 1.02 + 0.05 * e; dx = (seed - 0.5) * 18 * e; }
  else if (framing === 'medium') { zoom = 1.03 + 0.06 * e; dx = (seed - 0.5) * 10 * e; }
  else if (framing === 'close') { zoom = 1.06 + 0.07 * e; dx = (seed - 0.5) * 8 * e; }
  else if (framing === 'two') { zoom = 1.02 + 0.05 * e; dy = -4 * e; }
  else if (framing === 'insert') { zoom = 1.02 + 0.06 * e; rot = (seed - 0.5) * 2.4; }
  else if (framing === 'action') {
    zoom = 1.12 - 0.09 * e;
    rot = (seed > 0.5 ? 1 : -1) * (3.4 + 1.2 * e);
    shake = 2.4 + 2.0 * Math.abs(Math.sin(t * 5.2 + seed * 3));
    dx = 12 * (e - 0.5);
  }
  if (active) {
    if (tm.windup > 0) {
      zoom *= 1 - 0.035 * tm.windup;
      dx -= (seed > 0.5 ? 1 : -1) * 16 * tm.windup;
      dy += 6 * tm.windup;
    }
    if (tm.phase === 'impact') {
      zoom *= 1 + 0.022 * (1 - tm.hit);
      shake += 4.2 * (1 - tm.hit);
    }
  }
  const camX = 640 + dx;
  const camY = 360 + dy;
  const k = Math.max(W / 1280, H / 720) * zoom;
  const shx = shake ? (noise1(t * 19 + seed * 17) - 0.5) * 2 * shake : 0;
  const shy = shake ? (noise1(t * 17 + seed * 31 + 40) - 0.5) * 2 * shake : 0;
  return `translate(${f(W / 2 + shx)} ${f(H / 2 + shy)}) rotate(${f(rot, 3)}) scale(${f(k, 5)}) translate(${f(-camX)} ${f(-camY)})`;
}

function stageCharacters(art, cast, framing) {
  const ids = Object.keys(cast);
  if (!ids.length) return [];
  const list = [];
  if (framing === 'two') {
    let pair = Array.isArray(art.pair) && art.pair.length >= 2 ? art.pair.filter((c) => cast[c]).slice(0, 2) : ids.slice(0, 2);
    if (pair.length < 2) return [];
    if (seedOf(pair.join('+')) > 0.5) pair = [pair[1], pair[0]];
    const staging = ['split', 'faceOff', 'overShoulder', 'apart'].includes(art.staging) ? art.staging : 'split';
    if (staging === 'faceOff') {
      // Tight mirrored two-shot: both faces larger and nearer the centre.
      list.push({ id: pair[0], x: 512, y: 420, scale: 1.02, flip: false });
      list.push({ id: pair[1], x: 768, y: 420, scale: 1.02, flip: true });
    } else if (staging === 'apart') {
      // Wide separation: smaller figures toward the edges, more negative space.
      list.push({ id: pair[0], x: 248, y: 482, scale: 0.64, flip: false });
      list.push({ id: pair[1], x: 1032, y: 482, scale: 0.64, flip: true });
    } else if (staging === 'overShoulder') {
      // Focus character stays on camera; the partner sits large in the left
      // foreground with their back to camera. Draw far first so the foreground overlaps.
      const focusId = art.focus && cast[art.focus] ? art.focus : null;
      const farId = focusId && pair.includes(focusId) ? focusId : pair[0];
      const fgId = farId === pair[0] ? pair[1] : pair[0];
      list.push({ id: farId, x: 820, y: 404, scale: 0.92, flip: true });
      list.push({ id: fgId, x: 236, y: 660, scale: 1.86, flip: false, back: true });
    } else {
      list.push({ id: pair[0], x: 356, y: 438, scale: 0.82, flip: false });
      list.push({ id: pair[1], x: 924, y: 438, scale: 0.82, flip: true });
    }
  } else if (framing === 'close') {
    const id = art.focus && cast[art.focus] ? art.focus : ids[0];
    const right = seedOf(id + 'close') > 0.45;
    list.push({ id, x: right ? 846 : 438, y: 292, scale: 1.52, flip: right });
  } else if (framing === 'wide') {
    const want = (Array.isArray(art.cast) && art.cast.length ? art.cast : []).filter((c) => cast[c]).slice(0, 3);
    const xs = want.length === 1 ? [608] : want.length === 2 ? [356, 916] : [256, 640, 1024];
    want.forEach((id, i) => list.push({ id, x: xs[i], y: 500, scale: 0.6, flip: i % 2 === 1 }));
  } else if (framing === 'action') {
    const id = art.focus && cast[art.focus] ? art.focus : ids[0];
    list.push({ id, x: 548, y: 392, scale: 0.84, flip: false });
  } else if (framing === 'insert') {
    return [];
  } else {
    const id = art.focus && cast[art.focus] ? art.focus : ids[0];
    const right = seedOf(id + 'med') > 0.5;
    list.push({ id, x: right ? 788 : 520, y: 376, scale: 0.95, flip: right });
  }
  return list;
}

// Per-character acting lookup: maps (gestures/gazes/eyeStates) win over the scalar
// shot default (gesture/gaze/eyes), which may itself be a { characterId: value } map.
function pickCharArt(art, id, maps, singles, fallback) {
  for (const k of maps) {
    const m = art[k];
    if (m && typeof m === 'object' && !Array.isArray(m) && typeof m[id] === 'string') return m[id];
  }
  for (const k of singles) {
    const v = art[k];
    if (typeof v === 'string') return v;
    if (v && typeof v === 'object' && !Array.isArray(v) && typeof v[id] === 'string') return v[id];
  }
  return fallback;
}

function speedLines(t, seed) {
  let s = '';
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * TAU + hash(i * 3.1 + seed * 9) * 0.12;
    const ca = Math.cos(a), sa = Math.sin(a);
    const r0 = 300 + hash(i * 7.3 + 2) * 140 + Math.sin(t * 12 + i) * 14;
    const r1 = r0 + 170 + hash(i * 2.7 + 4) * 230;
    const w = 2 + hash(i * 5.1) * 6;
    s += line(640 + ca * r0 * 1.25, 360 + sa * r0 * 0.85, 640 + ca * r1 * 1.25, 360 + sa * r1 * 0.85, {
      stroke: i % 5 === 0 ? '#ffffff' : '#0b0d18', 'stroke-width': f(w, 2),
      opacity: f(0.12 + hash(i + 3) * 0.18, 2), 'stroke-linecap': 'round',
    });
  }
  return s;
}

function impactLayer(tm, W, H, p, time, seed, focusX, focusY) {
  if (!tm.active || tm.phase !== 'impact' || !tm.flash) return '';
  const white = tm.flash.color === 'white';
  const decay = tm.flash.decay;
  const bg = white ? '#f8f9ff' : (time === 'day' ? '#0a0d18' : p.ink);
  const lineCol = white ? '#0b0c14' : '#ffffff';
  const op = (white ? 0.82 : 0.92) * (0.5 + 0.5 * decay);
  let s = rect(0, 0, W, H, { fill: bg, opacity: f(op, 3) });
  const cx = focusX ?? W * 0.5 + (seed - 0.5) * W * 0.12;
  const cy = focusY ?? H * 0.46;
  const R = Math.hypot(W, H);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * TAU + (hash(i * 3.7 + seed * 11) - 0.5) * 0.12;
    const r0 = (0.14 + hash(i * 5.3 + 1) * 0.16) * Math.min(W, H);
    const r1 = r0 + (0.4 + hash(i * 2.9 + 4) * 0.55) * R * 0.6;
    const w = 2 + hash(i * 7.1 + 2) * 6;
    s += line(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, cx + Math.cos(a) * r1, cy + Math.sin(a) * r1, {
      stroke: lineCol, 'stroke-width': f(w * (0.7 + 0.6 * decay), 2),
      opacity: f(0.4 + 0.45 * decay, 2), 'stroke-linecap': 'round',
    });
  }
  s += circle(cx, cy, Math.min(W, H) * (0.12 + 0.1 * (1 - tm.hit)), {
    fill: 'none', stroke: lineCol, 'stroke-width': f(4 * (0.6 + decay), 2), opacity: f(0.35 + 0.35 * decay, 2),
  });
  return s;
}

function captionLayer(caption, t, dur, W, H, p, time) {
  if (!caption) return '';
  const k = H / 720;
  const fin = smoothstep(0, 0.55, t);
  const fout = 1 - smoothstep(dur - 0.45, dur - 0.05, t);
  const a = fin * fout;
  if (a <= 0.01) return '';
  const x = Math.round(48 * k);
  const y = Math.round(58 * k);
  const fs = Math.round(14 * k);
  const col = time === 'day' ? p.ink : p.rim;
  const slide = (1 - fin) * -14 * k;
  return `<g opacity="${f(a, 3)}" transform="translate(${f(slide)} 0)">` +
    rect(x, y - 14 * k, 3 * k, 34 * k, { fill: col, opacity: 0.85 }) +
    text(x + 14 * k, y, caption.toUpperCase(), {
      'font-family': "'Lato', 'DejaVu Sans', sans-serif", 'font-size': fs, 'font-weight': 700,
      'letter-spacing': 3.2 * k, fill: col, opacity: 0.92,
    }) +
    line(x + 14 * k, y + 10 * k, x + 14 * k + Math.min(260 * k, 34 + caption.length * fs * 0.72), y + 10 * k, { stroke: col, 'stroke-width': 1.4, opacity: 0.45 }) +
    '</g>';
}

function cardLayer(card, t, dur, W, H, p, time) {
  if (!card) return '';
  const k = Math.min(W / 1280, H / 720);
  const e = smoothstep(0, 0.65, t);
  const out = 1 - smoothstep(dur - 0.3, dur - 0.02, t) * 0.0;
  const a = e * out;
  if (a <= 0.01) return '';
  const dark = time === 'day' ? '#0c1222' : p.ink;
  const light = time === 'night' ? '#f4f6ff' : '#fff8ec';
  const cx = W / 2;
  const cy = H / 2;
  const titleSize = Math.round(58 * k);
  const subSize = Math.round(17 * k);
  const ruleW = Math.min(W * 0.32, 360 * k) * (0.5 + 0.5 * e);
  let s = rect(0, 0, W, H, { fill: dark, opacity: f(0.62 * a, 3) });
  s += `<g opacity="${f(a, 3)}" transform="translate(0 ${f((1 - e) * 16 * k)})">`;
  s += text(cx, cy - 4 * k, String(card.text), {
    'text-anchor': 'middle', 'font-family': "'Lato', 'DejaVu Sans', sans-serif", 'font-size': titleSize,
    'font-weight': 700, 'letter-spacing': 7 * k, fill: light,
  });
  s += line(cx - ruleW / 2, cy + 26 * k, cx + ruleW / 2, cy + 26 * k, { stroke: light, 'stroke-width': 1.6, opacity: 0.6 });
  const dx = cx, dy = cy + 26 * k;
  s += polygon(`${dx},${dy - 5 * k} ${dx + 5 * k},${dy} ${dx},${dy + 5 * k} ${dx - 5 * k},${dy}`, { fill: light, opacity: 0.8 });
  if (card.sub) {
    s += text(cx, cy + 62 * k, String(card.sub), {
      'text-anchor': 'middle', 'font-family': "'Lato', 'DejaVu Sans', sans-serif", 'font-size': subSize,
      'font-weight': 400, 'letter-spacing': 4.5 * k, fill: light, opacity: 0.85,
    });
  }
  s += '</g>';
  return s;
}

const INTERIOR_SETTINGS = ['room', 'classroom', 'train'];

function motes(t, p, time, setting) {
  if (time === 'night') return '';
  let s = '';
  for (let i = 0; i < 16; i++) {
    const x = 80 + hash(i * 3.7 + 2) * 1120 + Math.sin(t * 0.4 + i * 1.3) * 16;
    const y = 140 + hash(i * 7.1 + 5) * 480 - ((t * (7 + (i % 4) * 3) + i * 53) % 420);
    const r = 1.2 + hash(i * 2.3) * 2.2;
    s += circle(x, y, r, { fill: p.rim, opacity: f(0.1 + hash(i + 4) * 0.16, 2) });
  }
  return s;
}

/**
 * Build the shot function bound to a normalized cast. Pack contract:
 * (ctx) => svgString where ctx = { t, lt, dur, shot, scene, tl, tg, W, H, style }.
 */
export function makeAnimeShot(cast) {
  return function animeShot(ctx) {
    const art = ctx.shot.art || {};
    const framing = art.framing || 'medium';
    const setting = art.setting || 'rooftop';
    const time = art.time || 'dusk';
    const weather = art.weather || 'none';
    const t = ctx.t;
    const tg = ctx.tg ?? t;
    const dur = Math.max(0.001, ctx.dur || ctx.shot.duration || 1);
    const W = ctx.W;
    const H = ctx.H;
    const p = getPalette(time);
    const seed = seedOf(ctx.shot.id || 'shot');
    const fps = ctx.tl?.meta?.fps || 24;
    const tm = mapTiming(art.timing, t, dur, fps);
    const animT = tm.active ? tm.te : tg;
    const cam = cameraFor(framing, t, dur, seed, W, H, tm);

    let world = '';
    let slip = [];
    let primaryId = null;
    let focusX = null, focusY = null;
    if (framing === 'insert') {
      world += drawBackdrop({ setting: 'abstract', time, weather: 'none', framing, t });
      world += rect(-420, -420, 2120, 1560, { fill: p.ink, opacity: 0.3 });
      const sym = art.symbol || (time === 'night' ? 'star' : time === 'day' ? 'bird' : 'petal');
      const accent = cast[art.focus]?.colors?.accent || p.rim;
      const symT = t + seed * 3;
      const sc = 1.25 + 0.15 * ease('outCubic', clamp(t / 0.9));
      world += `<g transform="translate(640 ${f(340 + Math.sin(t * 1.2) * 8)}) scale(${f(sc, 3)})">${symbolSvg(sym, symT, p, accent)}</g>`;
      world += `<g transform="translate(160 560) scale(0.34)">${symbolSvg(sym, symT + 1.7, p, accent)}</g>`;
    } else {
      world += drawBackdrop({ setting, time, weather, framing, t });
      if (!INTERIOR_SETTINGS.includes(setting)) world += motes(t, p, time, setting);
      // characters (back to front)
      slip = stageCharacters(art, cast, framing);
      primaryId = art.focus || slip[0]?.id || null;
      const fp = slip.find((s) => s.id === primaryId) || slip[0];
      if (fp) { focusX = (fp.x / 1280) * W; focusY = ((fp.y - 80) / 720) * H; }
      const pose = art.pose || (framing === 'action' ? 'run' : 'stand');
      for (const pl of slip) {
        const prof = cast[pl.id];
        if (!prof) continue;
        const outfit = art.outfits && typeof art.outfits === 'object' ? art.outfits[pl.id] : undefined;
        const char = outfit && outfit !== prof.outfit ? { ...prof, outfit } : prof;
        const expr = art.moods?.[pl.id] || prof.expression || 'neutral';
        const speech = speechAt(ctx, pl.id);
        const gesture = pickCharArt(art, pl.id, ['gestures'], ['gesture'], 'none');
        let gaze = pickCharArt(art, pl.id, ['gazes'], ['gaze'], 'camera');
        if (gaze === 'partner') {
          const other = slip.find((s2) => s2.id !== pl.id);
          gaze = other ? (other.x >= pl.x ? 'right' : 'left') : 'camera';
        }
        const eyes = pickCharArt(art, pl.id, ['eyeStates'], ['eyes'], 'auto');
        const rigOpt = {
          id: pl.id, char, palette: p, time, t, tg: animT, x: pl.x, y: pl.y, scale: pl.scale,
          flip: pl.flip, back: !!pl.back, expression: expr, pose, gesture, gaze, eyes, speech,
          windup: tm.active ? tm.windup : 0, drive: tm.active ? tm.drive : 0,
        };
        if (tm.smearU > 0 && pl.id === primaryId) {
          const dirx = pose === 'run' ? 1 : pose === 'reach' ? -1 : (seed > 0.5 ? 1 : -1);
          const diry = pose === 'run' ? -0.22 : 0;
          const span = 52 * tm.smearU;
          for (const [k, op] of [[0.55, 0.26], [1, 0.14]]) {
            world += `<g opacity="${op}" transform="translate(${f(-dirx * span * k)} ${f(-diry * span * k)})">` +
              characterRig({ ...rigOpt, noDefs: true }) + '</g>';
          }
        }
        world += characterRig(rigOpt);
      }
      if (framing === 'action') world += speedLines(t, seed);
      world += weatherLayer({ weather, time, setting, t, framing });
    }

    // screen-space overlays: impact flash + caption + card + soft cut fades
    let screen = impactLayer(tm, W, H, p, time, seed, focusX, focusY);
    screen += captionLayer(art.caption, t, dur, W, H, p, time);
    screen += cardLayer(art.card, t, dur, W, H, p, time);
    const fadeIn = (1 - smoothstep(0, 0.32, t)) * 0.5;
    const fadeOut = smoothstep(dur - 0.3, dur - 0.01, t) * 0.5;
    const fade = Math.max(fadeIn, fadeOut);
    if (fade > 0.004) screen += rect(-4, -4, W + 8, H + 8, { fill: '#02040c', opacity: f(fade, 3) });

    return `<g transform="${cam}">${world}</g>` + screen;
  };
}

export default makeAnimeShot;
