// Shared timeline loader for Node tooling: compiles screenplay and (when available) attaches voice data.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { compileScreenplay, attachVoiceManifest } from '../src/engine/timeline.js';
import { film } from '../film/the_last_light.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function loadTimeline({ fresh = true } = {}) {
  const tl = compileScreenplay(film);
  const vmPath = path.join(ROOT, 'out', 'audio', 'voice_manifest.json');
  if (fs.existsSync(vmPath)) {
    const manifest = JSON.parse(fs.readFileSync(vmPath, 'utf8'));
    const problems = attachVoiceManifest(tl, manifest);
    if (problems.length) console.warn('voice timing problems:\n  ' + problems.join('\n  '));
  }
  return tl;
}
