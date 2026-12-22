// One-command build for "The Last Light".
//   node tools/build.js [--workers 2] [--skip-render] [--use-cache] [--skip-stills] [--strict-check]
// Steps: compile -> synthesize voice -> build/master audio -> studio bundle -> SRT -> poster/stills
//        -> render + mux final MP4 -> verify.
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { ROOT } from './timeline.js';
import { buildStudioBundle } from './serve.js';
import { writeSrt } from './srt.js';

const argv = process.argv.slice(2);
const has = (f) => argv.includes('--' + f);
const opt = (f, def) => {
  const i = argv.indexOf('--' + f);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : def;
};
const WORKERS = String(opt('workers', '2'));
const SKIP_RENDER = has('skip-render');
const SKIP_STILLS = has('skip-stills');
const USE_CACHE = has('use-cache');
let stage = '';
const timings = [];

function run(cmd, args, label = `${cmd} ${args.slice(0, 3).join(' ')}`) {
  stage = label;
  console.log(`\n[build] ▸ ${label}`);
  const t0 = Date.now();
  const r = spawnSync(cmd, args, { cwd: ROOT, stdio: 'inherit', env: { ...process.env, PYTHONUNBUFFERED: '1' } });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${label} exited with status ${r.status}`);
  const sec = (Date.now() - t0) / 1000;
  timings.push({ step: label, seconds: +sec.toFixed(1) });
  return sec;
}

async function step(label, fn) {
  stage = label;
  console.log(`\n[build] ▸ ${label}`);
  const t0 = Date.now();
  const r = await fn();
  const sec = (Date.now() - t0) / 1000;
  timings.push({ step: label, seconds: +sec.toFixed(1) });
  return r;
}

function shotTimes(tl) {
  return tl.scenes.flatMap((s) => s.shots.map((shot) => shot.start + Math.min(1.5, shot.duration * 0.35)));
}

function pngToJpg(pngPath, jpgPath, q = 2) {
  run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', pngPath, '-q:v', String(q), jpgPath], `convert ${path.basename(jpgPath)}`);
}

async function main() {
  const tAll = Date.now();
  fs.mkdirSync(path.join(ROOT, 'out'), { recursive: true });
  fs.mkdirSync(path.join(ROOT, 'out', 'stills'), { recursive: true });

  // 1. compile screenplay
  run(process.execPath, ['tools/compile.js'], 'compile screenplay');

  // 2. voice (flite + per-character DSP)
  run('python3', ['src/audio/build_voice.py', 'out/timeline.base.json', 'out'], 'synthesize voices (flite + DSP)');

  // 3. audio (procedural score, ambience, SFX, ducking, loudnorm master)
  const audioArgs = ['src/audio/build_audio.py', ...(USE_CACHE ? ['--use-cache'] : [])];
  run('python3', audioArgs, 'build & master soundtrack');

  // 4. studio bundle
  await step('bundle Lumen Studio', async () => {
    const { outfile, bytes } = await buildStudioBundle();
    console.log(`[build] studio bundle ${(bytes / 1024).toFixed(1)} KB -> ${path.relative(ROOT, outfile)}`);
  });

  // 5. SRT
  await step('write SRT subtitles', async () => {
    const r = writeSrt();
    console.log(`[build] ${r.cues} cues -> ${path.relative(ROOT, r.outPath)}`);
  });

  // 6. poster + stills
  if (!SKIP_STILLS) {
    await step('render poster & stills (headless Chrome)', async () => {
      run(process.execPath, ['tools/still.js', '77.0', '--nosubs', '--dir', 'out', '--name', 'poster_tmp'], 'render poster');
      const posterPng = path.join(ROOT, 'out', 'poster_tmp_77.00.png');
      fs.renameSync(posterPng, path.join(ROOT, 'out', 'poster.png'));
      pngToJpg(path.join(ROOT, 'out', 'poster.png'), path.join(ROOT, 'out', 'poster.jpg'));
      // Story-beat stills: clean frame at 77.0, subtitles on for spoken beats (same as the film).
      const times = ['3.0', '15.0', '23.8', '35.0', '40.4', '45.0', '49.2', '56.5', '63.0', '69.5', '77.0'];
      run(process.execPath, ['tools/still.js', ...times, '--dir', 'out/stills', '--name', 'still'], 'render 11 story stills');
      for (const t of times) {
        const tc = parseFloat(t).toFixed(2).padStart(5, '0');
        const png = path.join(ROOT, 'out', 'stills', `still_${tc}.png`);
        const jpg = path.join(ROOT, 'out', 'stills', `still_${tc}.jpg`);
        if (fs.existsSync(png)) {
          pngToJpg(png, jpg);
          fs.unlinkSync(png);
        }
      }
    });
  } else {
    console.log('\n[build] skipping poster/stills (--skip-stills)');
  }

  // 7. final render + mux
  if (!SKIP_RENDER) {
    run(process.execPath, ['tools/render.js', '--workers', WORKERS, '--mux', '--clean'], `render final film (${WORKERS} worker${WORKERS === '1' ? '' : 's'})`);
  } else {
    console.log('\n[build] skipping final render (--skip-render)');
  }

  // 8. verify
  await step('verify build', async () => {
    const srtPath = path.join(ROOT, 'out', 'the_last_light.srt');
    const mp4 = path.join(ROOT, 'out', 'the_last_light.mp4');
    const checks = {
      timeline: fs.existsSync(path.join(ROOT, 'out', 'timeline.base.json')),
      voice_manifest: fs.existsSync(path.join(ROOT, 'out', 'audio', 'voice_manifest.json')),
      master_wav: fs.existsSync(path.join(ROOT, 'out', 'audio', 'the_last_light_master.wav')),
      studio_bundle: fs.existsSync(path.join(ROOT, 'studio', 'studio.bundle.js')),
      srt: fs.existsSync(srtPath),
      poster: fs.existsSync(path.join(ROOT, 'out', 'poster.jpg')),
      final_mp4: fs.existsSync(mp4),
    };
    if (checks.final_mp4) {
      const p = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size:stream=codec_name,codec_type,width,height,r_frame_rate,nb_frames,sample_rate,channels', '-of', 'json', mp4], { encoding: 'utf8' });
      try {
        const info = JSON.parse(p.stdout);
        const v = info.streams.find((s) => s.codec_type === 'video');
        const a = info.streams.find((s) => s.codec_type === 'audio');
        console.log(`[build] final: ${v.codec_name} ${v.width}x${v.height} ${v.r_frame_rate} ${v.nb_frames} frames + ${a?.codec_name} ${a?.sample_rate}Hz ${a?.channels}ch, ${(Number(info.format.size) / 1e6).toFixed(1)} MB, ${Number(info.format.duration).toFixed(2)} s`);
      } catch { console.warn('[build] could not parse ffprobe output'); }
    }
    console.log('[build] artifacts:', Object.entries(checks).map(([k, v]) => `${k}=${v ? 'ok' : 'missing'}`).join(' '));
    if (!SKIP_RENDER && !checks.final_mp4) throw new Error('final MP4 missing after render');
    // full smoke tests (non-strict so a --skip-render build still reports cleanly)
    run(process.execPath, ['tools/test.js'], 'run smoke tests');
  });

  const total = (Date.now() - tAll) / 1000;
  console.log('\n[build] complete in ' + total.toFixed(1) + 's');
  for (const t of timings) console.log(`  ${String(t.seconds).padStart(6)}s  ${t.step}`);
}

main().catch((err) => {
  console.error(`\n[build] FAILED during "${stage}": ${err.message}`);
  process.exit(1);
});
