// Lip-sync viseme mapping, speech envelopes and blink timing.
import { clamp, lerp, hash } from '../../../core/svg.js';

// Legacy TTS visemes (lumen/audio/voice.py VOWELS) mapped onto Rhubarb mouth shapes.
// A pressed (M/B/P), B clenched teeth, C open, D wide, E round, F puckered,
// G teeth on lower lip (F/V), H tongue, X idle rest.
export const RHUBARB_FROM_LEGACY = { A: 'D', E: 'B', O: 'E', U: 'F', F: 'G', M: 'A' };
const RHUBARB_SHAPES = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'X'];

function strSeed(id) {
  let h = 0;
  const s = String(id || 'x');
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) >>> 0;
  return h;
}
export { strSeed };

// Lip-sync state for a speaker from the compiled cue's envelope + viseme words.
export function speechAt(ctx, speaker) {
  const { shot, tg } = ctx;
  for (const c of shot.dialogue || []) {
    if (c.speaker !== speaker) continue;
    if (!c.envelope) continue;
    const rate = c.envRate || 30;
    const dur = c.envelope.length / rate;
    if (tg < c.start - 0.04 || tg > c.start + dur + 0.06) continue;
    const lt = tg - c.start;
    const fi = clamp(lt * rate, 0, c.envelope.length - 1);
    const i0 = Math.floor(fi);
    const i1 = Math.min(c.envelope.length - 1, i0 + 1);
    const amp = lerp(c.envelope[i0] ?? 0, c.envelope[i1] ?? 0, fi - i0);
    let shape = null;
    if (c.words) {
      for (const w of c.words) {
        if (lt >= w.start - 0.01 && lt <= w.end + 0.035) {
          const p = clamp((lt - w.start) / Math.max(0.04, w.end - w.start));
          for (const seg of w.vis || []) {
            if (p >= seg[1] - 0.001 && p <= seg[2] + 0.001) { shape = seg[0]; break; }
          }
          if (!shape && w.vis && w.vis.length) shape = w.vis[Math.min(w.vis.length - 1, Math.floor(p * w.vis.length))][0];
          break;
        }
      }
    }
    let outShape = shape || 'C';
    if (c.visemeSet === 'rhubarb') {
      if (!RHUBARB_SHAPES.includes(outShape)) outShape = RHUBARB_FROM_LEGACY[outShape] || 'C';
    } else {
      outShape = RHUBARB_FROM_LEGACY[outShape] || (RHUBARB_SHAPES.includes(outShape) ? outShape : 'C');
    }
    return { talking: amp > 0.07, amp, shape: outShape, cue: c, lt, dur };
  }
  return { talking: false, amp: 0, shape: null, cue: null, lt: 0, dur: 0 };
}

export function blinkAt(t, seed = 1, period = 4.2) {
  const p = period + hash(seed * 3.71 + 0.3) * 1.6;
  const off = hash(seed * 9.13 + 1.7) * p;
  const u = (((t + off) % p) + p) % p;
  const d = 0.13;
  if (u < d) return 1 - 0.94 * Math.sin((u / d) * Math.PI);
  return 1;
}
