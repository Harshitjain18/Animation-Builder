// Build the Studio UI for a project into <outDir>/studio:
//   studio.bundle.js  self-contained IIFE (runtime + project + injected window.__LUMEN__)
//   index.html        studio/index.html with project title + audio master path
// The bundle can be served by `lumen serve <slug>` or any static server.
import fs from 'fs';
import path from 'path';
import { buildStudioBundle } from '../render/bundle.js';

function escHtml(s) {
  return String(s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

export function writeStudioIndex(state, outFile) {
  let html = fs.readFileSync(path.join(state.root, 'studio', 'index.html'), 'utf8');
  const title = state.project.title || state.project.slug;
  const slug = state.project.slug;
  html = html.replace(/<title>[^<]*<\/title>/, `<title>Lumen Studio — ${escHtml(title)}</title>`);
  html = html.replace(/(<div class="hdr-title">)([\s\S]*?)(<span id="hdrScene">)/, `$1${escHtml(title)} $3`);
  html = html.replace(/<audio id="audio" src="[^"]*"/, `<audio id="audio" src="../audio/${escHtml(slug)}_master.wav"`);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, html);
  return outFile;
}

export async function buildStudio(state) {
  const outDir = state.paths.studioDir;
  fs.mkdirSync(outDir, { recursive: true });
  const res = await buildStudioBundle(state, state.paths.studioBundle);
  const html = writeStudioIndex(state, path.join(outDir, 'index.html'));
  return { ...res, html };
}
