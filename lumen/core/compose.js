// Film-agnostic frame composer.
// Pure function of time: renderFrame(t, tl, registry, opt) -> standalone SVG string.
// No DOM, no filesystem, no network, no clock, no Math.random.
import { clamp, rect, text, esc } from './svg.js';

export const DEFAULT_STYLE = {
  background: '#03050c',
  vignette: 0.55,
  finish: true,
  subtitles: {
    fontFamily: "'Lato', 'DejaVu Sans', sans-serif",
    fontSize: 43,
    fontWeight: 600,
    lineHeight: 56,
    baselineY: 988,
    centerX: 960,
    barFill: '#02040a',
    barOpacity: 0.34,
    barPadX: 150,
    barMaxWidth: 1500,
    barPadY: 46,
    barTopOffset: 40,
    fill: '#fbfcff',
    stroke: '#05070d',
    strokeWidth: 6,
    strokeOpacity: 0.72,
    lead: 0.06,
    tail: 0.42,
    fadeIn: 0.16,
    fadeOut: 0.26,
    fallbackDuration: 4,
  },
};

export function resolveStyle(style = {}) {
  return {
    ...DEFAULT_STYLE,
    ...style,
    subtitles: { ...DEFAULT_STYLE.subtitles, ...(style.subtitles || {}) },
  };
}

export function shotAt(tl, t) {
  const tc = clamp(t, 0, tl.duration - 1e-6);
  const lastScene = tl.scenes[tl.scenes.length - 1];
  for (const scene of tl.scenes) {
    for (const shot of scene.shots) {
      if (tc < shot.end || shot === lastScene.shots[lastScene.shots.length - 1]) {
        return { scene, shot };
      }
    }
  }
  return { scene: lastScene, shot: lastScene.shots[lastScene.shots.length - 1] };
}

// Bottom-centre subtitles with a soft scrim bar. Styling is data (style.subtitles).
export function subtitleOverlay(tl, t, opt = {}) {
  const { show = true, style: rawStyle } = opt;
  if (!show) return '';
  const s = resolveStyle(rawStyle).subtitles;
  for (const c of tl.cues) {
    const end = c.end ?? c.start + s.fallbackDuration;
    if (t < c.start - s.lead || t > end + s.tail) continue;
    const a = Math.min(clamp((t - (c.start - s.lead)) / s.fadeIn), clamp((end + s.tail - t) / s.fadeOut));
    if (a <= 0.01) continue;
    const raw = c.subtitle || c.text;
    const lines = String(raw).split('\n');
    const fs = s.fontSize;
    const lh = s.lineHeight;
    const y0 = s.baselineY - (lines.length - 1) * lh;
    const maxLen = Math.max(...lines.map((l) => l.length));
    const barW = Math.min(s.barMaxWidth, maxLen * fs * 0.52 + s.barPadX);
    const barH = lines.length * lh + s.barPadY;
    const top = y0 - s.barTopOffset;
    let out = `<g opacity="${a.toFixed(3)}">`;
    out += rect(s.centerX - barW / 2, top, barW, barH, { rx: barH / 2, fill: s.barFill, opacity: s.barOpacity });
    lines.forEach((ln, i) => {
      out += `<text x="${s.centerX}" y="${y0 + i * lh}" text-anchor="middle" font-family="${s.fontFamily}" font-size="${fs}" font-weight="${s.fontWeight}" letter-spacing="0.4" fill="${s.fill}" stroke="${s.stroke}" stroke-width="${s.strokeWidth}" stroke-opacity="${s.strokeOpacity}" stroke-linejoin="round" paint-order="stroke" style="filter: drop-shadow(0 2px 3px rgba(0,0,0,.55))">${esc(ln)}</text>`;
    });
    out += '</g>';
    return out;
  }
  return '';
}

export function renderShot(registry, scene, shot, tl, lt, opt = {}) {
  const style = resolveStyle(opt.style);
  const W = tl.meta.width;
  const H = tl.meta.height;
  const fn = registry.shots[shot.kind];
  const t = clamp(lt, 0, shot.duration);
  const ctx = {
    t, lt, dur: shot.duration, shot, scene, tl, tg: shot.start + t,
    W, H, quality: opt.quality || 'high', style,
  };
  let body;
  if (!fn) {
    const msg = `Missing shot kind: ${esc(shot.kind)}`;
    const anchorX = Math.round(W / 2);
    const anchorY = Math.round(H / 2);
    body = rect(0, 0, W, H, { fill: '#1a1020' }) + text(anchorX, anchorY, msg, { 'text-anchor': 'middle', 'font-size': 48 });
  } else {
    body = fn(ctx);
  }
  const finish = opt.finish !== false && style.finish !== false;
  if (finish && style.vignette > 0) {
    body += rect(0, 0, W, H, { fill: 'url(#vignette-frame)', opacity: style.vignette });
  }
  return body;
}

export function renderFrame(t, tl, registry, opt = {}) {
  const style = resolveStyle(opt.style);
  const { scene, shot } = shotAt(tl, t);
  const lt = clamp(t - shot.start, 0, shot.duration);
  const W = tl.meta.width;
  const H = tl.meta.height;
  let body = renderShot(registry, scene, shot, tl, lt, { ...opt, style });
  for (const overlay of registry.overlays) {
    body += overlay({ t, lt, W, H, scene, shot, tl, opt, style }) || '';
  }
  const subs = subtitleOverlay(tl, t, { show: opt.subtitles !== false, style });
  const transparent = opt.transparent ? ' style="background:transparent"' : '';
  const needsVignette = style.vignette > 0;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"${transparent}>` +
    `<defs>${registry.globalDefs()}` +
    (needsVignette ? '<radialGradient id="vignette-frame" cx="50%" cy="48%" r="72%"><stop offset="0.58" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.62"/></radialGradient>' : '') +
    `</defs>` +
    `<rect width="${W}" height="${H}" fill="${style.background}"/>` +
    body + subs +
    `</svg>`
  );
}

export function renderFrameHtml(t, tl, registry, opt = {}) {
  const W = opt.width || tl.meta.width;
  const H = opt.height || tl.meta.height;
  return `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#000;overflow:hidden}svg{display:block;width:${W}px;height:${H}px}</style></head><body>${renderFrame(t, tl, registry, opt)}</body></html>`;
}

export default renderFrame;
