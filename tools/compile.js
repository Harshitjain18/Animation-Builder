// Compile the screenplay into out/timeline.base.json (no audio dependencies yet).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { compileScreenplay } from '../src/engine/timeline.js';
import { film } from '../film/the_last_light.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export function compile() {
  const tl = compileScreenplay(film);
  fs.mkdirSync(path.join(ROOT, 'out'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'out', 'timeline.base.json'), JSON.stringify(tl, null, 1));
  console.log(`screenplay compiled: ${tl.scenes.length} scenes, ${tl.scenes.reduce((n, s) => n + s.shots.length, 0)} shots, ${tl.cues.length} cues, ${tl.duration.toFixed(2)}s (${tl.frameCount} frames @ ${tl.meta.fps}fps)`);
  return tl;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) compile();
