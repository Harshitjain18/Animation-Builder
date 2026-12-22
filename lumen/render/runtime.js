// Browser runtime factory shared by the headless renderer, still generator and Studio.
// Bundle entry: import project from '<project.mjs>'; initRuntime(project, voiceManifest).
import { compileScreenplay, attachVoiceManifest } from '../core/timeline.js';
import { createVisualRegistry } from '../core/registry.js';
import { renderFrame, renderShot, shotAt, subtitleOverlay, resolveStyle, DEFAULT_STYLE } from '../core/compose.js';

export function buildRuntime(projectModule, voiceManifest = null) {
  const project = projectModule && projectModule.default ? projectModule.default : projectModule;
  const sp = project.screenplay;
  const screenplay = {
    ...sp,
    meta: {
      ...sp.meta,
      ...(project.meta || {}),
      slug: project.slug,
      title: project.title,
      logline: project.logline || sp.logline || '',
    },
  };
  const tl = compileScreenplay(screenplay);
  if (voiceManifest) attachVoiceManifest(tl, voiceManifest);
  const registry = createVisualRegistry(project.packs || []);
  const style = resolveStyle(project.style || {});
  const runtime = {
    slug: project.slug,
    title: project.title,
    project,
    tl,
    registry,
    style,
    duration: tl.duration,
    fps: tl.meta.fps,
    frameCount: tl.frameCount,
    width: tl.meta.width,
    height: tl.meta.height,
    renderFrame: (t, opt = {}) => renderFrame(t, tl, registry, { style, ...opt }),
    renderShot: (scene, shot, lt, opt = {}) => renderShot(registry, scene, shot, tl, lt, { style, ...opt }),
    shotAt: (t) => shotAt(tl, t),
    SHOTS: registry.shots,
    version: '2.0.0',
  };
  return runtime;
}

export function initRuntime(projectModule, voiceManifest = null) {
  const rt = buildRuntime(projectModule, voiceManifest);
  if (typeof window !== 'undefined') window.LumenRuntime = rt;
  return rt;
}

export { renderFrame, renderShot, shotAt, subtitleOverlay, DEFAULT_STYLE };
