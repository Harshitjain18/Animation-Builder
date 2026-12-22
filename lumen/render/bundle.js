// Build the browser runtime bundle for a project: runtime + project manifest (screenplay,
// visual packs, style) + voice manifest, bundled into one self-contained IIFE.
import * as esbuild from 'esbuild';
import path from 'path';
import { pathToFileURL } from 'url';

export async function buildRuntimeBundle(state, opts = {}) {
  const manifest = JSON.stringify(state.voiceManifest || null);
  const runtimePath = path.join(state.root, 'lumen', 'render', 'runtime.js');
  const projectPath = state.manifestPath;
  const entry = [
    `import { initRuntime } from ${JSON.stringify(runtimePath)};`,
    `import project from ${JSON.stringify(projectPath)};`,
    `initRuntime(project, ${manifest});`,
  ].join('\n');
  const result = await esbuild.build({
    stdin: { contents: entry, resolveDir: state.dir, loader: 'js', sourcefile: 'lumen-project-entry.js' },
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: ['chrome120'],
    write: false,
    minify: false,
    legalComments: 'none',
  });
  return result.outputFiles[0].text;
}

// Bundle the Studio UI for a project: injects the project manifest + a window.__LUMEN__
// config (title, audio master URL, manifest URLs, shot titles) so one UI serves all films.
export async function buildStudioBundle(state, outfile) {
  const rtBundle = await buildRuntimeBundle(state);
  const project = state.project;
  const paths = state.paths;
  const rel = (p) => path.relative(state.root, p).split(path.sep).join('/');
  const shotTitles = {};
  for (const sc of state.tl.scenes) {
    for (const sh of sc.shots) {
      const scTitle = (sc.title || sc.name || sc.id || '');
      shotTitles[sh.kind] = { name: sh.title || scTitle || sh.kind, sub: sh.subtitle || scTitle };
    }
  }
  const cfg = {
    slug: project.slug,
    title: project.title || project.slug,
    logline: project.logline || '',
    audioBase: '../audio/',
    masterFile: `${project.slug}_master.wav`,
    studio: project.studio || {},
    shotTitles,
    delivery: project.delivery || {},
  };
  const entry = [
    `window.__LUMEN__ = ${JSON.stringify(cfg)};`,
    `window.__LUMEN_STUDIO_CFG__ = window.__LUMEN__;`,
    rtBundle,
    `import ${JSON.stringify(path.join(state.root, 'src', 'studio', 'main.js'))};`,
  ].join('\n');
  const result = await esbuild.build({
    stdin: { contents: entry, resolveDir: state.root, loader: 'js', sourcefile: 'lumen-studio-entry.js' },
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: ['chrome110'],
    minify: false,
    legalComments: 'none',
    write: false,
  });
  const fs = await import('fs');
  fs.mkdirSync(path.dirname(outfile), { recursive: true });
  fs.writeFileSync(outfile, result.outputFiles[0].text);
  return { outfile, bytes: Buffer.byteLength(result.outputFiles[0].text), runtimeBytes: Buffer.byteLength(rtBundle) };
}
