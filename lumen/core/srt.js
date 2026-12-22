// SRT subtitle writer: identical timing envelope to the burned-in subtitle overlay.
import fs from 'fs';
import path from 'path';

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
    const next = cues[i + 1];
    const rawEnd = (c.end ?? c.start + 4) + 0.32;
    const end = Math.min(next ? next.start - 0.04 : tl.duration, rawEnd);
    const text = (c.subtitle || c.text || '').split('\n').join('\r\n');
    blocks.push(`${i + 1}\r\n${srtTime(start)} --> ${srtTime(end)}\r\n${text}\r\n`);
  });
  return blocks.join('\r\n');
}

export function writeSrt(tl, outPath) {
  const srt = buildSrt(tl);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, srt, 'utf8');
  return { outPath, cues: tl.cues.length, bytes: Buffer.byteLength(srt) };
}
