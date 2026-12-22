// Generate out/the_last_light.srt from the compiled + voice-attached timeline.
// usage: node tools/srt.js [--out out/the_last_light.srt]
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { ROOT, loadTimeline } from './timeline.js';

function srtTime(t) {
  const ms = Math.max(0, Math.round(t * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const r = ms % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(r).padStart(3, '0')}`;
}

export function buildSrt(tl) {
  const cues = tl.cues.slice().sort((a, b) => a.start - b.start);
  const blocks = [];
  cues.forEach((c, i) => {
    const start = c.start;
    // Match the on-screen subtitle envelope: it stays up briefly after the voice ends (0.32s),
    // but never overlaps the next speaker.
    const next = cues[i + 1];
    const rawEnd = c.end + 0.32;
    const end = Math.min(next ? next.start - 0.04 : tl.duration, rawEnd);
    const text = (c.subtitle || c.text || '').split('\n').join('\r\n');
    blocks.push(`${i + 1}\r\n${srtTime(start)} --> ${srtTime(end)}\r\n${text}\r\n`);
  });
  return blocks.join('\r\n');
}

export function writeSrt(outPath = path.join(ROOT, 'out', 'the_last_light.srt')) {
  const tl = loadTimeline();
  const srt = buildSrt(tl);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, srt, 'utf8');
  return { outPath, cues: tl.cues.length, bytes: Buffer.byteLength(srt) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const i = argv.indexOf('--out');
  const out = i >= 0 ? path.resolve(ROOT, argv[i + 1]) : undefined;
  const r = writeSrt(out);
  console.log(`[srt] ${r.cues} cues, ${r.bytes} bytes -> ${path.relative(ROOT, r.outPath)}`);
}
