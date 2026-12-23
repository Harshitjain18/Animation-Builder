// Node-side project loader. Resolves a project manifest (from a slug or path), compiles its
// screenplay, builds the visual registry and attaches the voice manifest when present.
// Pure data + ESM: the browser runtime compiles the same project module with esbuild.
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { compileScreenplay, attachVoiceManifest } from './timeline.js';
import { createVisualRegistry } from './registry.js';
import { resolveStyle } from './compose.js';

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export function resolveProjectDir(ref) {
  const candidates = [];
  if (path.isAbsolute(ref) || ref.startsWith('.')) candidates.push(path.resolve(process.cwd(), ref));
  else candidates.push(path.join(REPO_ROOT, 'projects', ref), path.resolve(process.cwd(), ref));
  for (const c of candidates) {
    const dir = fs.existsSync(c) && fs.statSync(c).isFile() ? path.dirname(c) : c;
    if (fs.existsSync(path.join(dir, 'project.mjs'))) return dir;
  }
  throw new Error(`Project not found: "${ref}" (looked in ${candidates.join(', ')})`);
}

export function outputPaths(project, outDirAbs) {
  const slug = project.slug;
  const out = outDirAbs;
  const audioDir = path.join(out, 'audio');
  return {
    outDir: out,
    audioDir,
    voiceDir: path.join(audioDir, 'voice'),
    stemsDir: path.join(audioDir, 'stems'),
    voiceManifest: path.join(audioDir, 'voice_manifest.json'),
    voiceMeta: path.join(audioDir, 'voice_meta.json'),
    audioReport: path.join(audioDir, 'audio_report.json'),
    masterWav: path.join(audioDir, `${slug}_master.wav`),
    premasterWav: path.join(audioDir, 'premaster.wav'),
    waveform: path.join(audioDir, 'waveform.json'),
    loudness: path.join(audioDir, 'loudness_curve.json'),
    sfxSchedule: path.join(audioDir, 'sfx_schedule.json'),
    timelineBase: path.join(out, 'timeline.base.json'),
    episodeReport: path.join(out, 'reports', 'episode.json'),
    srt: path.join(out, `${slug}.srt`),
    mp4: path.join(out, `${slug}.mp4`),
    videoOnly: path.join(out, `${slug}_video.mp4`),
    posterPng: path.join(out, 'poster.png'),
    posterJpg: path.join(out, 'poster.jpg'),
    stillsDir: path.join(out, 'stills'),
    framesDir: path.join(out, 'frames'),
    reportsDir: path.join(out, 'reports'),
    renderReport: path.join(out, 'reports', 'render.json'),
    buildManifest: path.join(out, 'build_manifest.json'),
    studioDir: path.join(out, 'studio'),
    studioBundle: path.join(out, 'studio', 'studio.bundle.js'),
  };
}

export function projectScreenplay(project) {
  const sp = project.screenplay;
  return {
    ...sp,
    meta: {
      ...sp.meta,
      ...(project.meta || {}),
      slug: project.slug,
      title: project.title,
      logline: project.logline || sp.logline || '',
    },
  };
}

export async function loadProject(ref, opts = {}) {
  const dir = resolveProjectDir(ref);
  const manifestPath = path.join(dir, 'project.mjs');
  const raw = await import(pathToFileURL(manifestPath).href);
  const project = raw.default || raw.project;
  if (!project || !project.slug) throw new Error(`Invalid project manifest: ${manifestPath}`);
  if (!project.screenplay) throw new Error(`Project ${project.slug} has no screenplay`);
  const screenplay = projectScreenplay(project);
  const tl = compileScreenplay(screenplay);
  const registry = createVisualRegistry(project.packs || []);
  const missing = [];
  for (const sc of tl.scenes) for (const sh of sc.shots) if (!registry.has(sh.kind)) missing.push(sh.kind);
  if (missing.length) throw new Error(`Project ${project.slug}: shot kinds without a visual pack: ${[...new Set(missing)].join(', ')}`);
  const outOverride = opts.outDir || process.env.LUMEN_OUT_DIR;
  const outDir = outOverride
    ? path.resolve(REPO_ROOT, outOverride)
    : (path.isAbsolute(project.outDir || '') ? project.outDir : path.join(REPO_ROOT, project.outDir || path.join('out', project.slug)));
  const paths = outputPaths(project, outDir);
  let manifest = null;
  if (opts.attachVoiceManifest !== false && fs.existsSync(paths.voiceManifest)) {
    manifest = JSON.parse(fs.readFileSync(paths.voiceManifest, 'utf8'));
    attachVoiceManifest(tl, manifest);
  }
  return {
    ref, dir, manifestPath, project, screenplay, tl, registry, style: resolveStyle(project.style || {}),
    outDir, paths, voiceManifest: manifest, root: REPO_ROOT,
  };
}

export function saveTimelineBase(state) {
  const tl = { ...state.tl };
  // strip voice-derived fields by recompiling the screenplay
  const base = compileScreenplay(state.screenplay);
  fs.mkdirSync(path.dirname(state.paths.timelineBase), { recursive: true });
  fs.writeFileSync(state.paths.timelineBase, JSON.stringify(base, null, 1));
  return base;
}
