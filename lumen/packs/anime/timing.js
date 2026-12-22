// Timing-token interpreter for the built-in anime pack.
//
// A shot may carry `art.timing = { hold, anticipation, impact, smear, hitAt }` in seconds.
// This module turns the wall clock `t` into:
//   - `te`      effective animation clock (frozen during hold/anticipation and hit-stop,
//               ease-in-cubic through the action, ease-out through the settle)
//   - `prog`    0..1 camera/shot progression (same phase shape, arrives at 0.8 on contact)
//   - `windup`  0..1 anticipation pull-back factor
//   - `drive`   0..1 action drive factor (0 before the action, 1 from contact onward)
//   - `flash`   deterministic white/black impact frame descriptor while in hit-stop
//   - `smearU`  0..1 progress inside the smear window [hitAt - smear, hitAt)
//
// Pure, deterministic, no clock/random. Kit validation lives in lumen/creative/kit.js;
// this module defensively clamps direct-manifest input so the pack can never emit NaN.
import { clamp, ease } from '../../core/svg.js';

export const DEFAULT_HIT_FRACTION = 0.42;
export const SMEAR_TRUE_SECONDS = 0.12;
export const TIMING_KEYS = ['hold', 'anticipation', 'impact', 'smear', 'hitAt'];

const num = (v, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);

export function resolveTiming(raw, dur) {
  const d = Math.max(0.001, num(dur, 0.001));
  const r = raw && typeof raw === 'object' ? raw : {};
  const active = r.hold > 0 || r.anticipation > 0 || r.impact > 0 ||
    r.smear === true || Number(r.smear) > 0 || Number.isFinite(Number(r.hitAt));
  const hold = clamp(num(r.hold), 0, d);
  const anticipation = clamp(num(r.anticipation), 0, Math.max(0, d - hold));
  const a0 = hold + anticipation;
  const impact = clamp(num(r.impact), 0, Math.max(0, d - a0));
  const hitAt = clamp(Number.isFinite(Number(r.hitAt)) ? Number(r.hitAt) : d * DEFAULT_HIT_FRACTION, a0, d);
  const impactFit = Math.min(impact, Math.max(0, d - hitAt));
  const smearRaw = r.smear === true ? SMEAR_TRUE_SECONDS : num(r.smear);
  const smear = clamp(smearRaw, 0, hitAt);
  return { active, hold, anticipation, impact: impactFit, smear, hitAt, a0 };
}

/**
 * Map wall-clock time t (seconds, 0..dur) to timing state.
 * Returns { active, ...resolveTiming, te, phase, phaseT, phaseP, prog, windup, drive,
 *           hit, flash, smearU }.
 */
export function mapTiming(raw, t, dur, fps = 24) {
  const tm = resolveTiming(raw, dur);
  const d = Math.max(0.001, num(dur, 0.001));
  const x = clamp(num(t), 0, d);
  const base = { ...tm, dur: d, te: x, phase: 'action', phaseT: x, phaseP: clamp(x / d), prog: clamp(x / d), windup: 0, drive: 0, hit: 0, flash: null, smearU: 0 };
  if (!tm.active) return { ...base, phase: 'free' };
  const { hold, anticipation, impact, hitAt, a0 } = tm;
  const actionDur = Math.max(0, hitAt - a0);
  const settleStart = hitAt + impact;
  const settleDur = Math.max(0, d - settleStart);
  let te = 0, phase, phaseT, phaseP, prog = 0, windup = 0, drive = 0, hit = 0, flash = null;

  if (x < hold) {
    phase = 'hold'; phaseT = x; phaseP = hold > 0 ? x / hold : 0;
    te = 0; prog = 0;
  } else if (x < a0) {
    phase = 'anticipation'; phaseT = x - hold; phaseP = anticipation > 0 ? phaseT / anticipation : 1;
    te = 0; prog = 0; windup = ease('inOutSine', phaseP);
  } else if (x < hitAt) {
    phase = 'action'; phaseT = x - a0; phaseP = actionDur > 0 ? phaseT / actionDur : 1;
    const u = ease('inCubic', phaseP);
    te = actionDur * u;
    drive = u;
    prog = 0.8 * u;
    windup = 1 - ease('outCubic', clamp(phaseP / 0.45));
  } else if (x < settleStart) {
    phase = 'impact'; phaseT = x - hitAt; phaseP = impact > 0 ? phaseT / impact : 1;
    te = actionDur; prog = 0.8; drive = 1; hit = phaseP;
    const f = Math.max(0, Math.floor(phaseT * fps + 1e-6));
    flash = {
      frame: f,
      color: f % 2 === 0 ? 'white' : 'black',
      decay: clamp(1 - phaseT / Math.max(0.001, impact), 0, 1),
    };
  } else {
    phase = 'settle'; phaseT = x - settleStart; phaseP = settleDur > 0 ? phaseT / settleDur : 1;
    const u = ease('outCubic', phaseP);
    te = actionDur + settleDur * u;
    drive = 1;
    prog = 0.8 + 0.2 * u;
    hit = 1;
  }
  let smearU = 0;
  if (tm.smear > 0 && x >= hitAt - tm.smear && x < hitAt) {
    smearU = clamp((x - (hitAt - tm.smear)) / tm.smear, 0, 1);
  }
  return { ...tm, dur: d, te, phase, phaseT, phaseP, prog, windup, drive, hit, flash, smearU };
}

export default mapTiming;
