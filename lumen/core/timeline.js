// Compiles a declarative screenplay into an absolute-time timeline.
// Pure and shared by Node tooling and (if needed) the browser studio.
import { W, H } from './svg.js';

export function compileScreenplay(sp) {
  const meta = { width: W, height: H, fps: 24, ...sp.meta };
  let t = 0;
  let cueN = 0;
  const cues = [];
  const sfx = [];
  const scenes = [];
  const chapters = [];

  sp.scenes.forEach((sc, si) => {
    const sceneStart = t;
    const shots = [];
    sc.shots.forEach((sh, shi) => {
      const dur = Number(sh.duration);
      if (!(dur > 0)) throw new Error(`Shot ${sh.id} needs a positive duration`);
      const start = t;
      const end = start + dur;
      const dialogue = (sh.dialogue || []).map((d) => {
        const cue = {
          ...d,
          id: d.id || `c${String(++cueN).padStart(2, '0')}`,
          at: d.at ?? 0,
          start: start + (d.at ?? 0),
          sceneId: sc.id,
          shotId: sh.id,
          sceneIndex: si,
          shotIndex: shi,
        };
        if (!(cue.start + 0.05 <= end)) throw new Error(`Cue ${cue.id} starts outside shot ${sh.id}`);
        cues.push(cue);
        return cue;
      });
      (sh.sfx || []).forEach((s) => {
        const ev = { ...s, at: start + (s.at ?? 0), sceneId: sc.id, shotId: sh.id };
        if (ev.at > end + 1e-6) throw new Error(`sfx at ${ev.at} outside shot ${sh.id}`);
        sfx.push(ev);
      });
      shots.push({ ...sh, start, end, duration: dur, index: shi, dialogue });
      t = end;
    });
    const sceneEnd = t;
    (sc.sfx || []).forEach((s) => {
      const ev = { ...s, at: sceneStart + (s.at ?? 0), sceneId: sc.id };
      if (ev.at > sceneEnd + 1e-6) throw new Error(`sfx at ${ev.at} outside scene ${sc.id}`);
      sfx.push(ev);
    });
    scenes.push({
      ...sc,
      index: si,
      start: sceneStart,
      end: sceneEnd,
      duration: sceneEnd - sceneStart,
      shots,
    });
    chapters.push({ id: sc.id, title: sc.title || sc.id, label: sc.label || '', start: sceneStart, end: sceneEnd });
  });

  const total = Math.round(t * meta.fps * 1e6) / 1e6; // keep exact-ish
  const duration = Number(t.toFixed(6));
  return {
    meta,
    cast: sp.cast,
    title: sp.title,
    scenes,
    cues,
    sfx,
    chapters,
    music: sp.music || [],
    duration,
    frameCount: Math.round(duration * meta.fps),
  };
}

// Validate audio manifest (TTS durations) against the screenplay timing.
export function attachVoiceManifest(timeline, manifest) {
  const problems = [];
  for (const cue of timeline.cues) {
    const m = manifest.cues[cue.id];
    if (!m) {
      problems.push(`missing voice for ${cue.id}`);
      continue;
    }
    cue.audio = m.file;
    cue.end = cue.start + m.duration;
    cue.speechStart = m.speechStart;
    cue.speechEnd = m.speechEnd;
    cue.envelope = m.envelope;
    cue.envRate = m.envRate;
    cue.words = m.words;
    cue.duration = m.duration;
    const shot = timeline.scenes[cue.sceneIndex].shots[cue.shotIndex];
    const margin = shot.end - cue.end;
    cue.overflow = margin < 0 ? -margin : 0;
    if (margin < 0) {
      problems.push(
        `cue ${cue.id} (${cue.speaker}) overruns shot ${shot.id} by ${margin.toFixed(2)}s: "${cue.text}"`
      );
    } else if (margin < 0.25) {
      cue.tight = true;
    }
  }
  timeline.voiceProblems = problems;
  timeline.voice = manifest;
  return problems;
}
