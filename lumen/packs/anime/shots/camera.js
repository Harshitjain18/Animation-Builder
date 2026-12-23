// Deterministic shot seeds and framing-driven camera transforms.
import { clamp, ease, f, noise1 } from '../../../core/svg.js';

export function seedOf(str) {
  let h = 0;
  const s = String(str || 'shot');
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) >>> 0;
  return (h % 10000) / 10000;
}

export function cameraFor(framing, t, dur, seed, W, H, tm) {
  const active = !!(tm && tm.active);
  const p = active ? tm.prog : clamp(t / Math.max(0.001, dur));
  const e = active ? tm.prog : ease('inOutSine', p);
  let zoom = 1, dx = 0, dy = 0, rot = 0, shake = 0;
  if (framing === 'wide') { zoom = 1.02 + 0.05 * e; dx = (seed - 0.5) * 18 * e; }
  else if (framing === 'medium') { zoom = 1.03 + 0.06 * e; dx = (seed - 0.5) * 10 * e; }
  else if (framing === 'close') { zoom = 1.06 + 0.07 * e; dx = (seed - 0.5) * 8 * e; }
  else if (framing === 'two') { zoom = 1.02 + 0.05 * e; dy = -4 * e; }
  else if (framing === 'insert') { zoom = 1.02 + 0.06 * e; rot = (seed - 0.5) * 2.4; }
  else if (framing === 'action') {
    zoom = 1.12 - 0.09 * e;
    rot = (seed > 0.5 ? 1 : -1) * (3.4 + 1.2 * e);
    shake = 2.4 + 2.0 * Math.abs(Math.sin(t * 5.2 + seed * 3));
    dx = 12 * (e - 0.5);
  }
  if (active) {
    if (tm.windup > 0) {
      zoom *= 1 - 0.035 * tm.windup;
      dx -= (seed > 0.5 ? 1 : -1) * 16 * tm.windup;
      dy += 6 * tm.windup;
    }
    if (tm.phase === 'impact') {
      zoom *= 1 + 0.022 * (1 - tm.hit);
      shake += 4.2 * (1 - tm.hit);
    }
  }
  const camX = 640 + dx;
  const camY = 360 + dy;
  const k = Math.max(W / 1280, H / 720) * zoom;
  const shx = shake ? (noise1(t * 19 + seed * 17) - 0.5) * 2 * shake : 0;
  const shy = shake ? (noise1(t * 17 + seed * 31 + 40) - 0.5) * 2 * shake : 0;
  return `translate(${f(W / 2 + shx)} ${f(H / 2 + shy)}) rotate(${f(rot, 3)}) scale(${f(k, 5)}) translate(${f(-camX)} ${f(-camY)})`;
}
