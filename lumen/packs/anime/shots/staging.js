// Character placement for two-shots, singles, inserts and action frames.
import { seedOf } from './camera.js';

export function stageCharacters(art, cast, framing) {
  const ids = Object.keys(cast);
  if (!ids.length) return [];
  const list = [];
  if (framing === 'two') {
    let pair = Array.isArray(art.pair) && art.pair.length >= 2 ? art.pair.filter((c) => cast[c]).slice(0, 2) : ids.slice(0, 2);
    if (pair.length < 2) return [];
    if (seedOf(pair.join('+')) > 0.5) pair = [pair[1], pair[0]];
    const staging = ['split', 'faceOff', 'overShoulder', 'apart'].includes(art.staging) ? art.staging : 'split';
    if (staging === 'faceOff') {
      // Tight mirrored two-shot: both faces larger and nearer the centre.
      list.push({ id: pair[0], x: 512, y: 420, scale: 1.02, flip: false });
      list.push({ id: pair[1], x: 768, y: 420, scale: 1.02, flip: true });
    } else if (staging === 'apart') {
      // Wide separation: smaller figures toward the edges, more negative space.
      list.push({ id: pair[0], x: 248, y: 482, scale: 0.64, flip: false });
      list.push({ id: pair[1], x: 1032, y: 482, scale: 0.64, flip: true });
    } else if (staging === 'overShoulder') {
      // Focus character stays on camera; the partner sits large in the left
      // foreground with their back to camera. Draw far first so the foreground overlaps.
      const focusId = art.focus && cast[art.focus] ? art.focus : null;
      const farId = focusId && pair.includes(focusId) ? focusId : pair[0];
      const fgId = farId === pair[0] ? pair[1] : pair[0];
      list.push({ id: farId, x: 820, y: 404, scale: 0.92, flip: true });
      list.push({ id: fgId, x: 236, y: 660, scale: 1.86, flip: false, back: true });
    } else {
      list.push({ id: pair[0], x: 356, y: 438, scale: 0.82, flip: false });
      list.push({ id: pair[1], x: 924, y: 438, scale: 0.82, flip: true });
    }
  } else if (framing === 'close') {
    const id = art.focus && cast[art.focus] ? art.focus : ids[0];
    const right = seedOf(id + 'close') > 0.45;
    list.push({ id, x: right ? 846 : 438, y: 292, scale: 1.52, flip: right });
  } else if (framing === 'wide') {
    const want = (Array.isArray(art.cast) && art.cast.length ? art.cast : []).filter((c) => cast[c]).slice(0, 3);
    const xs = want.length === 1 ? [608] : want.length === 2 ? [356, 916] : [256, 640, 1024];
    want.forEach((id, i) => list.push({ id, x: xs[i], y: 500, scale: 0.6, flip: i % 2 === 1 }));
  } else if (framing === 'action') {
    const id = art.focus && cast[art.focus] ? art.focus : ids[0];
    list.push({ id, x: 548, y: 392, scale: 0.84, flip: false });
  } else if (framing === 'insert') {
    return [];
  } else {
    const id = art.focus && cast[art.focus] ? art.focus : ids[0];
    const right = seedOf(id + 'med') > 0.5;
    list.push({ id, x: right ? 788 : 520, y: 376, scale: 0.95, flip: right });
  }
  return list;
}

// Per-character acting lookup: maps (gestures/gazes/eyeStates) win over the scalar
// shot default (gesture/gaze/eyes), which may itself be a { characterId: value } map.
export function pickCharArt(art, id, maps, singles, fallback) {
  for (const k of maps) {
    const m = art[k];
    if (m && typeof m === 'object' && !Array.isArray(m) && typeof m[id] === 'string') return m[id];
  }
  for (const k of singles) {
    const v = art[k];
    if (typeof v === 'string') return v;
    if (v && typeof v === 'object' && !Array.isArray(v) && typeof v[id] === 'string') return v[id];
  }
  return fallback;
}
