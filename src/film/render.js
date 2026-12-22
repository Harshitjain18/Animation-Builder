// Frame renderer: composes global defs + the active shot + overlays into a standalone SVG string.
// Pure function of absolute time t -> SVG markup. No DOM, no canvas, no images.
import { W, H, clamp, ease, rect, text, g, esc } from '../engine/core.js';
import { atmosphereDefs } from '../art/atmosphere.js';
import { lighthouseDefs } from '../art/lighthouse.js';
import { lampRoomDefs } from '../art/lamp.js';
import { galleryDefs } from '../art/gallery.js';
import { SHOTS, titleDefs, sceneDefs } from './shots.js';

let _defsCache = null;
export function globalDefs() {
  if (_defsCache) return _defsCache;
  _defsCache = [
    atmosphereDefs(),
    lighthouseDefs(),
    lampRoomDefs(),
    galleryDefs(),
    titleDefs(),
    sceneDefs(),
  ].join('\n');
  return _defsCache;
}

export function shotAt(tl, t) {
  const tc = clamp(t, 0, tl.duration - 1e-6);
  for (const scene of tl.scenes) {
    for (const shot of scene.shots) {
      if (tc < shot.end || shot === tl.scenes[tl.scenes.length - 1].shots.at(-1)) {
        return { scene, shot };
      }
    }
  }
  const scene = tl.scenes[tl.scenes.length - 1];
  return { scene, shot: scene.shots[scene.shots.length - 1] };
}

// subtitles: bottom-centre, max 2 lines, crisp 1px dark stroke for legibility over any background
export function subtitleOverlay(tl, t, opt = {}) {
  const { show = true } = opt;
  if (!show) return '';
  for (const c of tl.cues) {
    const end = c.end ?? c.start + 4;
    if (t < c.start - 0.06 || t > end + 0.42) continue;
    const a = Math.min(clamp((t - (c.start - 0.06)) / 0.16), clamp((end + 0.42 - t) / 0.26));
    if (a <= 0.01) continue;
    const raw = c.subtitle || c.text;
    const lines = raw.split('\n');
    const fs = 43;
    const lh = 56;
    const baseY = 988;
    let y0 = baseY - (lines.length - 1) * lh;
    // soft dark scrim bar behind the subtitle for contrast
    const maxLen = Math.max(...lines.map((l) => l.length));
    const barW = Math.min(1500, maxLen * fs * 0.52 + 150);
    const barH = lines.length * lh + 46;
    const barY = y0 - 40;
    let out = `<g opacity="${a.toFixed(3)}">`;
    out += rect(960 - barW / 2, barY, barW, barH, { rx: barH / 2, fill: '#02040a', opacity: 0.34 });
    lines.forEach((ln, i) => {
      out += `<text x="960" y="${y0 + i * lh}" text-anchor="middle" font-family="'Lato', 'DejaVu Sans', sans-serif" font-size="${fs}" font-weight="600" letter-spacing="0.4" fill="#fbfcff" stroke="#05070d" stroke-width="6" stroke-opacity="0.72" stroke-linejoin="round" paint-order="stroke" style="filter: drop-shadow(0 2px 3px rgba(0,0,0,.55))">${esc(ln)}</text>`;
    });
    out += '</g>';
    return out;
  }
  return '';
}

// Render a specific shot at local time lt (used by the studio scrubber + QA stills).
export function renderShot(scene, shot, tl, lt, opt = {}) {
  const fn = SHOTS[shot.kind];
  const t = clamp(lt, 0, shot.duration);
  const ctx = {
    t, lt, dur: shot.duration, shot, scene, tl, tg: shot.start + t,
    W, H, quality: opt.quality || 'high',
  };
  let body;
  if (!fn) {
    body = rect(0, 0, W, H, { fill: '#1a1020' }) + text(960, 540, `Missing shot kind: ${esc(shot.kind)}`, { 'text-anchor': 'middle', 'font-size': 48 });
  } else {
    body = fn(ctx);
  }
  // subtle film grain + vignette (skipped for fast/preview mode)
  const finish = opt.finish !== false;
  if (finish) {
    body += rect(0, 0, W, H, { fill: 'url(#vignette-frame)', opacity: 0.55 });
  }
  return body;
}

// Main entry. t is absolute film time in seconds.
export function renderFrame(t, tl, opt = {}) {
  const { scene, shot } = shotAt(tl, t);
  const lt = clamp(t - shot.start, 0, shot.duration);
  const body = renderShot(scene, shot, tl, lt, opt);
  const subs = subtitleOverlay(tl, t, { show: opt.subtitles !== false });
  const transparent = opt.transparent ? ' style="background:transparent"' : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"${transparent}>` +
    `<defs>${globalDefs()}<radialGradient id="vignette-frame" cx="50%" cy="48%" r="72%"><stop offset="0.58" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.62"/></radialGradient></defs>` +
    `<rect width="${W}" height="${H}" fill="#03050c"/>` +
    body + subs +
    `</svg>`
  );
}

export function renderFrameHtml(t, tl, opt = {}) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#000;overflow:hidden}svg{display:block;width:${opt.width || W}px;height:${opt.height || H}px}</style></head><body>${renderFrame(t, tl, opt)}</body></html>`;
}

export default renderFrame;
