// Browser runtime shared by the headless renderer and the interactive studio.
// Bundled with esbuild into dist/runtime.js; exposes window.LumenRuntime.
import { compileScreenplay, attachVoiceManifest } from '../engine/timeline.js';
import { film } from '../../film/the_last_light.js';
import { renderFrame, renderShot, shotAt, globalDefs } from '../film/render.js';
import { SHOTS } from '../film/shots.js';
import { W, H } from '../engine/core.js';

export function buildBrowserTimeline(voiceManifest = null) {
  const tl = compileScreenplay(film);
  if (voiceManifest) attachVoiceManifest(tl, voiceManifest);
  return tl;
}

export function initRuntime(voiceManifest = null) {
  const tl = buildBrowserTimeline(voiceManifest);
  const runtime = {
    W, H, tl, film,
    duration: tl.duration,
    fps: tl.meta.fps,
    frameCount: tl.frameCount,
    renderFrame: (t, opt = {}) => renderFrame(t, tl, opt),
    shotAt: (t) => shotAt(tl, t),
    SHOTS,
    version: '1.0.0',
  };
  if (typeof window !== 'undefined') window.LumenRuntime = runtime;
  return runtime;
}

export { renderFrame, renderShot, shotAt, globalDefs, SHOTS, W, H, film };
