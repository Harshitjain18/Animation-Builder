// Project-driven verification suite (Lumen v2).
//
// Every check is derived from the loaded project state (manifest, timeline, delivery,
// audio config) and the artifacts under its outDir. Nothing here is specific to one film.
// Usage: lumen check <slug> [--strict] [--only timeline,svg,voice,audio,delivery,build]
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { renderFrame, shotAt } from './core/compose.js';
import { buildSrt } from './core/srt.js';
import { outputsValid } from './core/cache.js';
import { validateEpisodeLayout, buildEpisodeReport } from './creative/episode.js';

export const CHECK_SECTIONS = ['timeline', 'svg', 'voice', 'audio', 'delivery', 'build'];

function ffprobe(file, extra = []) {
  const args = ['-v', 'error', ...extra, '-show_entries',
    'format=duration,size,bit_rate:stream=codec_name,codec_type,width,height,r_frame_rate,nb_frames,sample_rate,channels',
    '-of', 'json', file];
  const p = spawnSync('ffprobe', args, { encoding: 'utf8' });
  try { return JSON.parse(p.stdout); } catch { return null; }
}

function fmtDur(s) {
  return Number.isInteger(s) ? `${s.toFixed(0)}s` : `${s}s`;
}

export function runChecks(state, opts = {}) {
  const strict = !!opts.strict;
  const only = opts.only ? new Set(String(opts.only).split(',').map((s) => s.trim()).filter(Boolean)) : null;
  const quiet = !!opts.quiet;
  const project = state.project;
  const tl = state.tl;
  const paths = state.paths;
  const { width: W, height: H, fps } = tl.meta;
  const expect = project.checks?.expect || {};
  const delivery = project.delivery || {};
  const nonSilent = (c) => !(tl.cast?.[c.speaker]?.silent);
  let pass = 0, fail = 0, warn = 0;
  const failures = [];
  const warnings = [];

  const show = (sec) => !only || only.has(sec);
  const section = (sec, title) => { if (!quiet && show(sec)) console.log(`\n${title}`); };
  function ok(name, cond, detail = '', sec = '') {
    if (sec && !show(sec)) return cond;
    if (cond) {
      pass++;
      if (!quiet) console.log(`  ✓ ${name}${detail ? ' — ' + detail : ''}`);
    } else {
      fail++;
      failures.push(name);
      if (!quiet) console.log(`  ✗ ${name}${detail ? ' — ' + detail : ''}`);
    }
    return !!cond;
  }
  function skip(name, detail = '', sec = '') {
    if (sec && !show(sec)) return;
    if (strict) {
      fail++;
      failures.push(name);
      if (!quiet) console.log(`  ✗ ${name} (strict)${detail ? ' — ' + detail : ''}`);
    } else {
      warn++;
      warnings.push(name);
      if (!quiet) console.log(`  ~ ${name}${detail ? ' — ' + detail : ''}`);
    }
  }

  // ================================================================== 1. timeline
  section('timeline', '1. Timeline & screenplay');
  const flat = tl.scenes.flatMap((s) => s.shots.map((shot) => ({ scene: s, shot })));
  if (expect.duration !== undefined) {
    ok(`duration is ${fmtDur(expect.duration)}`, Math.abs(tl.duration - expect.duration) < 1e-6, `${tl.duration}s`, 'timeline');
  } else ok('duration is positive', tl.duration > 0, `${tl.duration}s`, 'timeline');
  if (expect.width !== undefined || expect.height !== undefined) {
    const w = expect.width ?? W;
    const h = expect.height ?? H;
    ok(`${w}×${h} @ ${expect.fps ?? fps}fps`, W === w && H === h && (expect.fps === undefined || fps === expect.fps), `${W}×${H} @ ${fps}fps`, 'timeline');
  }
  ok('frame count matches duration × fps', tl.frameCount === Math.round(tl.duration * fps), `${tl.frameCount} frames`, 'timeline');
  if (expect.scenes !== undefined || expect.shots !== undefined || expect.cues !== undefined || expect.sfxEvents !== undefined) {
    const e = expect;
    ok(`${e.scenes ?? tl.scenes.length} scenes, ${e.shots ?? flat.length} shots`,
      (e.scenes === undefined || tl.scenes.length === e.scenes) && (e.shots === undefined || flat.length === e.shots),
      `${tl.scenes.length}/${flat.length}`, 'timeline');
    ok(`${e.cues ?? tl.cues.length} dialogue cues, ${e.sfxEvents ?? tl.sfx.length} SFX events`,
      (e.cues === undefined || tl.cues.length === e.cues) && (e.sfxEvents === undefined || tl.sfx.length === e.sfxEvents),
      `${tl.cues.length}/${tl.sfx.length}`, 'timeline');
  }
  ok('all shot kinds implemented by visual packs',
    flat.every(({ shot }) => state.registry.has(shot.kind)),
    [...new Set(flat.map((f) => f.shot.kind))].join(', '), 'timeline');
  ok('scenes and shots are contiguous to the end',
    flat.every((f, i) => Math.abs(f.shot.start - (i ? flat[i - 1].shot.end : 0)) < 1e-6) &&
    Math.abs(flat.at(-1).shot.end - tl.duration) < 1e-6, '', 'timeline');
  const episode = project.episode;
  if (episode) {
    const epProblems = validateEpisodeLayout(tl, episode);
    ok('episode segments cover the timeline contiguously', epProblems.length === 0,
      epProblems.length ? epProblems.slice(0, 3).join('; ') : `${episode.segments.length} segments`, 'timeline');
    if (episode.targetDuration) {
      const delta = Math.abs(tl.duration - episode.targetDuration);
      const tol = Math.max(1, episode.targetDuration * 0.02);
      ok(`episode runtime is within tolerance of ${fmtDur(episode.targetDuration)} target`, delta <= tol,
        `${tl.duration}s (${delta.toFixed(2)}s off, tolerance ${tol.toFixed(2)}s)`, 'timeline');
    }
  }
  ok('every cue has speaker, text and subtitle',
    tl.cues.every((c) => c.speaker && tl.cast?.[c.speaker] && c.text && c.subtitle), '', 'timeline');
  const hasVoice = fs.existsSync(paths.voiceManifest);
  if (hasVoice) {
    ok('voice manifest attached without timing problems',
      Array.isArray(tl.voiceProblems) && tl.voiceProblems.length === 0,
      (tl.voiceProblems || []).join('; ') || '0 problems', 'timeline');
    ok('every spoken cue has audio path, end time and 30 Hz envelope',
      tl.cues.filter(nonSilent).every((c) => c.audio && c.end > c.start && Array.isArray(c.envelope) && c.envelope.length > 10), '', 'timeline');
    ok('no cue overruns its shot',
      tl.cues.every((c) => {
        const sh = tl.scenes[c.sceneIndex]?.shots[c.shotIndex];
        return sh && ((c.end ?? c.start) <= sh.end + 1e-6);
      }), '', 'timeline');
  } else skip('voice manifest attached without timing problems', 'voice not built yet', 'timeline');

  // ================================================================== 2. svg
  section('svg', '2. Pure SVG renderer');
  if (show('svg')) {
    const defs = state.registry.globalDefs();
    ok('global SVG defs build', defs.length > 500, `${(defs.length / 1024).toFixed(1)} KB`, 'svg');
    let boundaryBad = 0;
    for (const { shot } of flat) {
      const at = shotAt(tl, shot.start + 0.0001);
      if (at.shot.kind !== shot.kind) boundaryBad++;
    }
    ok('shotAt resolves every shot boundary', boundaryBad === 0, '', 'svg');
    let renderOk = 0, detOk = 0, cleanOk = 0;
    const sampleSizes = [];
    for (const { shot } of flat) {
      const t = shot.start + Math.min(1.5, shot.duration * 0.35);
      const svg = renderFrame(t, tl, state.registry, { style: state.style });
      const svg2 = renderFrame(t, tl, state.registry, { style: state.style });
      const valid = svg.startsWith(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"`) && svg.endsWith('</svg>') && svg.length > 2000;
      if (valid) renderOk++;
      if (svg === svg2) detOk++;
      const clean = !/<image\b/i.test(svg) && !/data:image/i.test(svg) && !/<foreignObject\b/i.test(svg) &&
        !/(?:href|src)\s*=\s*["'](?!#)/i.test(svg) && !/url\(\s*["']?https?:/i.test(svg);
      if (clean) cleanOk++;
      sampleSizes.push(`${shot.kind}:${(svg.length / 1024).toFixed(0)}KB`);
    }
    ok(`all ${flat.length} shots render valid ${W}×${H} SVG`, renderOk === flat.length, sampleSizes.join(' '), 'svg');
    ok('renderFrame is deterministic (repeat calls equal)', detOk === flat.length, '', 'svg');
    ok('no raster images, foreignObject, or external resources', cleanOk === flat.length, '', 'svg');
    if (tl.cues.length) {
      const cue = tl.cues[0];
      const tc = cue.start + Math.min(0.8, (cue.end ? cue.end - cue.start : 2) * 0.4);
      const sOn = renderFrame(tc, tl, state.registry, { subtitles: true, style: state.style });
      const sOff = renderFrame(tc, tl, state.registry, { subtitles: false, style: state.style });
      ok('subtitles toggle changes output inside a cue', sOn.length > sOff.length && sOn.includes('<text'), `+${sOn.length - sOff.length} chars`, 'svg');
      // find a quiet moment outside every cue's subtitle window
      let gap = null;
      const spans = tl.cues.map((c) => [c.start - 0.25, (c.end ?? c.start + 4) + 0.55]).sort((a, b) => a[0] - b[0]);
      let cur = 0.05;
      for (const [a, b] of spans) {
        if (a - cur > 0.15) { gap = (cur + a) / 2; break; }
        cur = Math.max(cur, b);
      }
      if (gap === null && cur < tl.duration - 0.15) gap = (cur + tl.duration) / 2;
      if (gap !== null) {
        const gOn = renderFrame(gap, tl, state.registry, { subtitles: true, style: state.style });
        const gOff = renderFrame(gap, tl, state.registry, { subtitles: false, style: state.style });
        ok('subtitles OFF output identical outside cues', gOn === gOff, `gap at ${gap.toFixed(2)}s`, 'svg');
      } else {
        ok('subtitles OFF output identical outside cues', true, 'no cue-free gap in this film', 'svg');
      }
    }
  }

  // ================================================================== 3. voice
  section('voice', '3. Synthesized voice');
  const vm = hasVoice ? JSON.parse(fs.readFileSync(paths.voiceManifest, 'utf8')) : null;
  if (vm) {
    const spoken = tl.cues.filter(nonSilent);
    const manifestIds = Object.keys(vm.cues || {});
    ok('voice manifest covers every spoken cue', spoken.every((c) => vm.cues[c.id]) && manifestIds.length === spoken.length,
      `${manifestIds.length}/${spoken.length} cues`, 'voice');
    let wavOk = 0;
    const bad = [];
    for (const c of spoken) {
      const m = vm.cues[c.id];
      const p = m ? path.join(state.outDir, m.file) : null;
      if (p && fs.existsSync(p)) {
        const b = fs.readFileSync(p);
        if (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WAVE' && b.length > 4000) wavOk++;
        else bad.push(c.id);
      } else bad.push(c.id);
    }
    ok(`${spoken.length} synthesized voice WAVs exist (RIFF/WAVE)`, wavOk === spoken.length, bad.length ? `bad: ${bad.join(',')}` : `${wavOk} files`, 'voice');
    ok('word/viseme timing present for every cue', spoken.every((c) => vm.cues[c.id]?.words?.length > 0 && vm.cues[c.id].words.every((w) => Array.isArray(w.vis) && w.vis.length > 0)), '', 'voice');
    ok('envelope present and in [0,1] for every cue', spoken.every((c) => {
      const e = vm.cues[c.id]?.envelope;
      return Array.isArray(e) && e.length > 10 && e.every((v) => v >= 0 && v <= 1);
    }), '', 'voice');
    if (fs.existsSync(paths.voiceMeta)) {
      const meta = JSON.parse(fs.readFileSync(paths.voiceMeta, 'utf8'));
      ok('voice_meta records a provider for every speaker',
        Object.keys(vm.cast || {}).filter((k) => !vm.cast[k].silent).every((k) => meta.providers?.[k]),
        Object.entries(meta.providers || {}).map(([k, v]) => `${k}=${v}`).join(', '), 'voice');
    } else skip('voice_meta.json present', 'not generated', 'voice');
  } else {
    for (const n of ['voice manifest covers every spoken cue', 'synthesized voice WAVs exist', 'word/viseme timing present', 'envelope present'])
      skip(n, 'voice not built yet', 'voice');
  }

  // ================================================================== 4. audio
  section('audio', '4. Soundtrack master');
  if (fs.existsSync(paths.masterWav)) {
    const b = fs.readFileSync(paths.masterWav);
    ok('master WAV exists (RIFF)', b.subarray(0, 4).toString() === 'RIFF' && b.length > 200000, `${(b.length / 1e6).toFixed(1)} MB`, 'audio');
    if (fs.existsSync(paths.audioReport)) {
      const rep = JSON.parse(fs.readFileSync(paths.audioReport, 'utf8'));
      const tgt = project.audio?.mix?.targets || {};
      const targetI = tgt.lufs ?? -16.0;
      const targetTP = tgt.tp ?? -1.5;
      const I = rep.final_ebur128?.I, TP = rep.final_ebur128?.TP, snr = rep.mean_dialogue_snr_db;
      const minSnr = project.checks?.minDialogueSnr ?? 7;
      ok(`master loudness within 1.5 LU of ${targetI} LUFS, TP ≤ ${Math.min(-1.0, targetTP + 0.5).toFixed(1)} dBFS`,
        I !== undefined && Math.abs(I - targetI) <= 1.5 && TP <= targetTP + 0.5,
        `I=${I} LUFS, LRA=${rep.final_ebur128?.LRA}, TP=${TP} dBFS`, 'audio');
      if (tl.cues.some(nonSilent)) {
        ok(`dialogue sits ≥ ${minSnr} dB over the ducked bed`, typeof snr === 'number' && snr >= minSnr, `mean SNR ${snr > 0 ? '+' : ''}${snr} dB`, 'audio');
      } else {
        ok('no spoken dialogue — dialogue SNR check not applicable', true, 'silent / instrumental film', 'audio');
      }
      ok('report matches timeline scenes and SFX count',
        rep.scenes?.length === tl.scenes.length && rep.sfx_events?.length === tl.sfx.length,
        `${rep.scenes?.length} scenes, ${rep.sfx_events?.length} sfx events`, 'audio');
      // Score structure: scene alignment with the compiled timeline, then an RMS
      // dynamics envelope across scenes (quiet/loud contrast so the score follows the cut).
      const repScenes = Array.isArray(rep.scenes) ? rep.scenes : [];
      const aligned = repScenes.length === tl.scenes.length && tl.scenes.every((sc, i) => {
        const r = repScenes[i];
        return !!r && r.id === sc.id && Math.abs(Number(r.start) - sc.start) <= 0.05 && Math.abs(Number(r.end) - sc.end) <= 0.05;
      });
      ok('audio report scenes align with timeline scenes', aligned,
        aligned ? `${tl.scenes.length} scene(s) match id/start/end` : 'scene ids or boundaries differ by > 0.05s', 'audio');
      const levels = repScenes.map((r) => (r && typeof r.music_db === 'number' ? r.music_db : null));
      const numericLevels = levels.filter((v) => v !== null);
      const finiteLevels = numericLevels.every((v) => Number.isFinite(v));
      if (!numericLevels.length) {
        ok('score dynamics follow the scenes (RMS envelope)', true, 'no score levels reported — not applicable', 'audio');
      } else if (levels.length >= 2 && levels.every((v) => v !== null)) {
        const loud = Math.max(...numericLevels);
        const quiet = Math.min(...numericLevels);
        const spread = loud - quiet;
        ok('score dynamics follow the scenes (RMS envelope)', finiteLevels && loud > -50 && spread >= 0.5,
          finiteLevels ? `music ${quiet.toFixed(1)}..${loud.toFixed(1)} dB, spread ${spread.toFixed(1)} dB` : 'non-finite score level', 'audio');
      } else {
        ok('score dynamics follow the scenes (RMS envelope)', finiteLevels,
          finiteLevels ? `${numericLevels.length}/${levels.length} scene level(s) finite` : 'non-finite score level', 'audio');
      }
      ok('master is 48 kHz stereo', rep.sampleRate === 48000 && rep.channels === 2, `${rep.sampleRate} Hz, ${rep.channels} ch`, 'audio');
    } else skip('audio_report.json present', 'missing', 'audio');
    ok('loudness curve + waveform JSON present', (() => {
      if (!fs.existsSync(paths.loudness) || !fs.existsSync(paths.waveform)) return false;
      try {
        const lc = JSON.parse(fs.readFileSync(paths.loudness, 'utf8'));
        const wf = JSON.parse(fs.readFileSync(paths.waveform, 'utf8'));
        return lc.t?.length > 10 && lc.M?.length === lc.t.length && wf.peaks?.length > 100;
      } catch { return false; }
    })(), '', 'audio');
    ok('sfx schedule matches compiled events', (() => {
      try {
        const ev = JSON.parse(fs.readFileSync(paths.sfxSchedule, 'utf8'));
        return Array.isArray(ev) && ev.length === tl.sfx.length;
      } catch { return false; }
    })(), tl.sfx.length ? `${tl.sfx.length} events` : '', 'audio');
  } else {
    for (const n of ['master WAV exists (RIFF)', 'master loudness in target range', 'dialogue SNR above floor', 'loudness curve + waveform JSON present'])
      skip(n, 'master not built yet', 'audio');
  }

  // ================================================================== 5. delivery
  section('delivery', '5. Studio & deliverables');
  if (delivery.srt !== false) {
    if (fs.existsSync(paths.srt)) {
      const text = fs.readFileSync(paths.srt, 'utf8');
      const n = (text.match(/^\d+\r?$/gm) || []).length;
      const arrows = (text.match(/-->/g) || []).length;
      const expected = buildSrt(tl);
      ok(`SRT has ${tl.cues.length} timed cues`, n === tl.cues.length && arrows === tl.cues.length && text.replace(/\r\n/g, '\n').length > 20,
        `${n} cues, ${Buffer.byteLength(text)} bytes`, 'delivery');
      ok('SRT matches compiler output', text === expected, '', 'delivery');
    } else skip('SRT generated', 'missing', 'delivery');
  }
  if (episode) {
    if (fs.existsSync(paths.episodeReport)) {
      let rep = null;
      try { rep = JSON.parse(fs.readFileSync(paths.episodeReport, 'utf8')); } catch { /* reported below */ }
      const expected = buildEpisodeReport(tl, episode, project);
      const same = rep && rep.slug === expected.slug && rep.duration === expected.duration &&
        rep.frames === expected.frames &&
        JSON.stringify(rep.segments) === JSON.stringify(expected.segments) &&
        JSON.stringify(rep.chapters) === JSON.stringify(expected.chapters);
      ok('episode report matches timeline segments and chapters', !!same,
        rep ? `${expected.segments.length} segments, ${expected.chapters.length} chapters` : 'invalid JSON', 'delivery');
    } else skip('episode report generated', 'missing', 'delivery');
  }
  if (fs.existsSync(paths.studioBundle)) {
    const b = fs.readFileSync(paths.studioBundle, 'utf8');
    const okBundle = b.length > 50000 && /LumenRuntime/.test(b) && !/\bfrom\s+["']\.\.?\//.test(b);
    ok('studio bundle exists and is self-contained', okBundle, `${(b.length / 1024).toFixed(0)} KB`, 'delivery');
    const idx = path.join(paths.studioDir, 'index.html');
    if (fs.existsSync(idx)) {
      const html = fs.readFileSync(idx, 'utf8');
      ok('studio page is project-branded with master audio path',
        html.includes(`Lumen Studio — ${project.title}`) && html.includes(`../audio/${project.slug}_master.wav`), '', 'delivery');
    } else skip('studio/index.html present', 'missing', 'delivery');
  } else skip('studio bundle built', 'studio/studio.bundle.js missing', 'delivery');

  if (delivery.poster !== false) {
    for (const [label, p, minBytes] of [['poster.png', paths.posterPng, 50000], ['poster.jpg', paths.posterJpg, 10000]]) {
      if (fs.existsSync(p)) ok(`${label} exists`, fs.statSync(p).size > minBytes, `${(fs.statSync(p).size / 1024).toFixed(0)} KB`, 'delivery');
      else skip(`${label} not generated`, 'missing', 'delivery');
    }
  }
  if (Array.isArray(delivery.stills)) {
    const missing = [];
    for (const t of delivery.stills) {
      const tc = parseFloat(String(t)).toFixed(2).padStart(5, '0');
      const f = path.join(paths.stillsDir, `still_${tc}.jpg`);
      if (!fs.existsSync(f) || fs.statSync(f).size < 5000) missing.push(`still_${tc}.jpg`);
    }
    ok(`${delivery.stills.length} story stills exist`, missing.length === 0, missing.length ? `missing: ${missing.join(', ')}` : '', 'delivery');
  }
  if (fs.existsSync(paths.mp4)) {
    let info = ffprobe(paths.mp4);
    if (info) {
      const v = info.streams?.find((s) => s.codec_type === 'video');
      const a = info.streams?.find((s) => s.codec_type === 'audio');
      const dur = parseFloat(info.format?.duration || '0');
      let nbFrames = parseInt(v?.nb_frames, 10);
      if (!Number.isFinite(nbFrames)) {
        const info2 = ffprobe(paths.mp4, ['-count_frames']);
        const v2 = info2?.streams?.find((s) => s.codec_type === 'video');
        nbFrames = parseInt(v2?.nb_read_frames, 10);
      }
      ok(`final MP4: ${W}×${H} H.264, ${fps} fps, ${tl.frameCount} frames, ${tl.duration} s`,
        v?.codec_name === 'h264' && v?.width === W && v?.height === H && v?.r_frame_rate === `${fps}/1` &&
        nbFrames === tl.frameCount && Math.abs(dur - tl.duration) < 0.2,
        `${v?.codec_name} ${v?.width}x${v?.height} ${v?.r_frame_rate} ${nbFrames} frames, ${dur.toFixed(3)} s`, 'delivery');
      ok('final MP4: stereo AAC 48 kHz audio stream',
        a?.codec_name === 'aac' && Number(a?.sample_rate) === 48000 && a?.channels === 2,
        `${a?.codec_name} ${a?.sample_rate}Hz ${a?.channels}ch`, 'delivery');
      ok('final file size sane', Number(info.format?.size) > 100000 && Number(info.format?.size) < 600e6,
        `${(Number(info.format?.size || 0) / 1e6).toFixed(1)} MB`, 'delivery');
    } else ok('final MP4 is probeable by ffprobe', false, paths.mp4, 'delivery');
  } else skip('final MP4 rendered', 'missing', 'delivery');

  // ================================================================== 6. build manifest
  section('build', '6. Build manifest & docs');
  if (fs.existsSync(paths.buildManifest)) {
    try {
      const m = JSON.parse(fs.readFileSync(paths.buildManifest, 'utf8'));
      const stages = Object.keys(m.stages || {});
      const valid = stages.length > 0 && stages.every((k) => /^[0-9a-f]{64}$/.test(String(m.stages[k].fingerprint || '')));
      ok('build_manifest.json records fingerprinted stages', valid, stages.join(', '), 'build');
      const stale = stages.filter((k) => !outputsValid(state.outDir, m.stages[k]));
      ok('recorded stage outputs are present and unchanged in size', stale.length === 0, stale.length ? `stale: ${stale.join(', ')}` : '', 'build');
    } catch {
      ok('build_manifest.json is valid JSON', false, '', 'build');
    }
  } else skip('build_manifest.json present', 'missing', 'build');
  if (fs.existsSync(path.join(state.root, 'docs', 'SYSTEM_PLAN.md'))) {
    ok('docs/SYSTEM_PLAN.md exists', true, '', 'build');
  } else skip('docs/SYSTEM_PLAN.md exists', 'missing', 'build');
  if (fs.existsSync(path.join(state.root, 'out', 'experiments', 'voice_bakeoff.json'))) {
    ok('out/experiments/voice_bakeoff.json exists', true, '', 'build');
  } else skip('out/experiments/voice_bakeoff.json exists', 'missing', 'build');

  const summary = { pass, fail, warn, failures, warnings };
  if (!quiet) {
    console.log(`\n${fail === 0 ? 'PASS' : 'FAIL'} — ${pass} passed, ${fail} failed, ${warn} skipped${fail ? ':\n  ' + failures.join('\n  ') : ''}`);
  }
  return summary;
}
