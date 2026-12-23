// Shot composer for the built-in anime visual pack: staging, camera, weather, symbols,
// captions, title/end cards. Pure function of ctx; deterministic for every frame.
import { clamp, ease, f, rect, smoothstep } from '../../../core/svg.js';
import { getPalette } from '../palette.js';
import { drawBackdrop, weatherLayer } from '../backdrops.js';
import { characterRig, speechAt } from '../rig.js';
import { symbolSvg } from '../symbols.js';
import { mapTiming } from '../timing.js';
import { seedOf, cameraFor } from './camera.js';
import { stageCharacters, pickCharArt } from './staging.js';
import { speedLines, impactLayer, captionLayer, cardLayer, INTERIOR_SETTINGS, motes } from './layers.js';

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
