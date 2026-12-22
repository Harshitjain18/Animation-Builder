// Smoke tests for the Lumen pipeline + built artifacts.
// usage: node tools/test.js [--strict]    (--strict fails when optional artifacts are missing)
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { ROOT, loadTimeline } from './timeline.js';
import { renderFrame, shotAt, globalDefs } from '../src/film/render.js';
import { SHOTS } from '../src/film/shots.js';

const STRICT = process.argv.includes('--strict');
let pass = 0, fail = 0, warn = 0;
const failures = [];
const warnings = [];
function ok(name, cond, detail = '') {
  if (cond) { pass++; console.log(`  ✓ ${name}${detail ? ' — ' + detail : ''}`); }
  else { fail++; failures.push(name); console.log(`  ✗ ${name}${detail ? ' — ' + detail : ''}`); }
}
function skip(name, detail = '') {
  if (STRICT) { fail++; failures.push(name); console.log(`  ✗ ${name} (strict)${detail ? ' — ' + detail : ''}`); }
  else { warn++; warnings.push(name); console.log(`  ~ ${name}${detail ? ' — ' + detail : ''}`); }
}
function section(s) { console.log(`\n${s}`); }

// ------------------------------------------------------------------ 1. timeline
section('1. Timeline & screenplay');
const tl = loadTimeline();
ok('duration is 78.5s', Math.abs(tl.duration - 78.5) < 1e-6, `${tl.duration}s`);
ok('1884 frames @ 24fps', tl.frameCount === 1884 && tl.meta.fps === 24);
const flat = tl.scenes.flatMap((s) => s.shots.map((shot) => ({ scene: s, shot })));
ok('5 scenes, 7 shots', tl.scenes.length === 5 && flat.length === 7, `${tl.scenes.length}/${flat.length}`);
ok('14 dialogue cues, 26 SFX events', tl.cues.length === 14 && tl.sfx.length === 26, `${tl.cues.length}/${tl.sfx.length}`);
ok('all 7 shot kinds implemented', flat.every(({ shot }) => typeof SHOTS[shot.kind] === 'function'), flat.map((f) => f.shot.kind).join(', '));
ok('voice manifest attached without timing problems', Array.isArray(tl.voiceProblems) && tl.voiceProblems.length === 0, (tl.voiceProblems || []).join('; ') || '0 problems');
ok('every cue has audio end + 30 Hz envelope', tl.cues.every((c) => c.audio && c.end > c.start && Array.isArray(c.envelope) && c.envelope.length > 10));
ok('no cue overruns its shot', tl.cues.every((c) => {
  const it = flat.find((f) => f.shot.id === c.shotId);
  return it && c.end <= it.shot.end + 1e-6;
}));
ok('scenes are contiguous shots 0..78.5', flat.every((f, i) => Math.abs(f.shot.start - (i ? flat[i - 1].shot.end : 0)) < 1e-6) && Math.abs(flat.at(-1).shot.end - tl.duration) < 1e-6);

// ------------------------------------------------------------------ 2. SVG renderer
section('2. Pure SVG renderer');
ok('global defs build', globalDefs().length > 10000, `${(globalDefs().length / 1024).toFixed(1)} KB`);
let boundaryBad = 0;
for (const { shot } of flat) {
  const at = shotAt(tl, shot.start + 0.0001);
  if (at.shot.kind !== shot.kind) boundaryBad++;
}
ok('shotAt resolves every shot boundary', boundaryBad === 0);
let renderOk = 0, detOk = 0, cleanOk = 0;
const sampleSizes = [];
for (const { shot } of flat) {
  const t = shot.start + Math.min(1.5, shot.duration * 0.35);
  const svg = renderFrame(t, tl, {});
  const svg2 = renderFrame(t, tl, {});
  const valid = svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080"') && svg.endsWith('</svg>') && svg.length > 60000;
  if (valid) renderOk++;
  if (svg === svg2) detOk++;
  // no raster or external resources: only internal url(#...) references and no href/src to files
  const clean = !/<image\b/i.test(svg) && !/data:image/i.test(svg) && !/<foreignObject\b/i.test(svg) && !/(?:href|src)\s*=\s*["'](?!#)/i.test(svg);
  if (clean) cleanOk++;
  sampleSizes.push(`${shot.kind}:${(svg.length / 1024).toFixed(0)}KB`);
}
ok('all 7 shots render valid 1920x1080 SVG', renderOk === 7, sampleSizes.join(' '));
ok('renderFrame is deterministic (repeat calls equal)', detOk === 7);
ok('no raster images, foreignObject, or external resources', cleanOk === 7);

const cue = tl.cues[0];
const sOn = renderFrame(cue.start + 1, tl, { subtitles: true });
const sOff = renderFrame(cue.start + 1, tl, { subtitles: false });
ok('subtitles toggle changes output inside a cue', sOn.length > sOff.length && sOn.includes('one lighthouse kept watch'), `+${sOn.length - sOff.length} chars`);
ok('subtitles OFF output identical outside cues', renderFrame(8.8, tl, { subtitles: true }) === renderFrame(8.8, tl, { subtitles: false }));

// ------------------------------------------------------------------ 3. voice + audio
section('3. Synthesized voice & master soundtrack');
const vm = JSON.parse(fs.readFileSync(path.join(ROOT, 'out', 'audio', 'voice_manifest.json'), 'utf8'));
let wavOk = 0;
for (const c of tl.cues) {
  const p = path.join(ROOT, 'out', c.audio);
  if (fs.existsSync(p)) {
    const b = fs.readFileSync(p);
    if (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WAVE' && b.length > 20000) wavOk++;
  }
}
ok('14 synthesized voice WAVs exist', wavOk === 14 && Object.keys(vm.cues).length === 14, `${wavOk} valid RIFF/WAVE files`);
ok('word/viseme timing present for every cue', tl.cues.every((c) => vm.cues[c.id].words?.length > 0 && vm.cues[c.id].words.every((w) => Array.isArray(w.vis) && w.vis.length > 0)));
const master = path.join(ROOT, 'out', 'audio', 'the_last_light_master.wav');
if (fs.existsSync(master)) {
  const b = fs.readFileSync(master);
  ok('master WAV exists (RIFF)', b.subarray(0, 4).toString() === 'RIFF' && b.length > 15e6, `${(b.length / 1e6).toFixed(1)} MB`);
  const rep = JSON.parse(fs.readFileSync(path.join(ROOT, 'out', 'audio', 'audio_report.json'), 'utf8'));
  const I = rep.final_ebur128?.I, TP = rep.final_ebur128?.TP, snr = rep.mean_dialogue_snr_db;
  ok('master loudness ≈ -16 LUFS, TP ≤ -1 dBFS', I !== undefined && I >= -17 && I <= -15 && TP <= -1.0, `I=${I} LUFS, LRA=${rep.final_ebur128?.LRA}, TP=${TP} dBFS`);
  ok('dialogue sits ≥ 7 dB over the ducked bed', snr >= 7, `mean SNR ${snr > 0 ? '+' : ''}${snr} dB`);
  ok('loudness curve + waveform JSON present', fs.existsSync(path.join(ROOT, 'out', 'audio', 'loudness_curve.json')) && fs.existsSync(path.join(ROOT, 'out', 'audio', 'waveform.json')));
} else skip('master WAV not built yet');

// ------------------------------------------------------------------ 4. studio + outputs
section('4. Studio & built artifacts');
const bundle = path.join(ROOT, 'studio', 'studio.bundle.js');
if (fs.existsSync(bundle)) {
  const b = fs.readFileSync(bundle, 'utf8');
  ok('studio bundle exists and is self-contained', b.length > 100000 && /window\.LumenRuntime|__lumenStudio/.test(b) && !/\bfrom\s+["']\.\.?\//.test(b), `${(b.length / 1024).toFixed(0)} KB`);
} else skip('studio/studio.bundle.js not built (run npm run studio or build)');
const srt = path.join(ROOT, 'out', 'the_last_light.srt');
if (fs.existsSync(srt)) {
  const text = fs.readFileSync(srt, 'utf8');
  const n = (text.match(/^\d+\r?$/gm) || []).length;
  ok('SRT has 14 timed cues', n === 14 && /00:00:00,800 --> /.test(text), `${n} cues, ${Buffer.byteLength(text)} bytes`);
} else skip('SRT not generated');
for (const rel of ['out/poster.png', 'out/poster.jpg']) {
  if (fs.existsSync(path.join(ROOT, rel))) ok(`${rel} exists`, fs.statSync(path.join(ROOT, rel)).size > 100000, `${(fs.statSync(path.join(ROOT, rel)).size / 1024).toFixed(0)} KB`);
  else skip(`${rel} not generated`);
}
const mp4 = path.join(ROOT, 'out', 'the_last_light.mp4');
if (fs.existsSync(mp4)) {
  let info = null;
  try {
    const p = spawnSync('ffprobe', ['-v', 'error', '-count_frames', '-show_entries', 'format=duration,size,bit_rate:stream=codec_name,codec_type,width,height,r_frame_rate,nb_read_frames,sample_rate,channels', '-of', 'json', mp4], { encoding: 'utf8' });
    info = JSON.parse(p.stdout);
  } catch { /* handled below */ }
  const v = info?.streams?.find((s) => s.codec_type === 'video');
  const a = info?.streams?.find((s) => s.codec_type === 'audio');
  const dur = parseFloat(info?.format?.duration || '0');
  ok('final MP4: 1920×1080 H.264, 24 fps, 1884 frames, 78.5 s', v?.codec_name === 'h264' && v?.width === 1920 && v?.height === 1080 && v?.r_frame_rate === '24/1' && String(v?.nb_read_frames) === '1884' && Math.abs(dur - 78.5) < 0.15, `${v?.codec_name} ${v?.width}x${v?.height} ${v?.r_frame_rate} ${v?.nb_read_frames} frames, ${dur.toFixed(3)} s`);
  ok('final MP4: stereo AAC 48 kHz audio stream', a?.codec_name === 'aac' && Number(a?.sample_rate) === 48000 && a?.channels === 2, `${a?.codec_name} ${a?.sample_rate}Hz ${a?.channels}ch`);
  ok('final file size sane (20–200 MB)', info && Number(info.format.size) > 20e6 && Number(info.format.size) < 200e6, `${(Number(info?.format?.size || 0) / 1e6).toFixed(1)} MB`);
} else skip('out/the_last_light.mp4 not rendered yet');
for (const rel of ['README.md', 'docs/RESEARCH.md', 'out/experiments/render_bench.json', 'out/experiments/determinism.json', 'out/experiments/tts_voices.json', 'out/experiments/ducking.json', 'out/experiments/svg_profile.json']) {
  if (fs.existsSync(path.join(ROOT, rel))) ok(`${rel} exists`, fs.statSync(path.join(ROOT, rel)).size > 200, `${(fs.statSync(path.join(ROOT, rel)).size / 1024).toFixed(0)} KB`);
  else skip(`${rel} not generated`);
}

console.log(`\n${fail === 0 ? 'PASS' : 'FAIL'} — ${pass} passed, ${fail} failed, ${warn} skipped${fail ? ':\n  ' + failures.join('\n  ') : ''}`);
process.exit(fail === 0 ? 0 : 1);
