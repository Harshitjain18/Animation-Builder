// Time-of-day palettes + SVG defs for the built-in anime visual pack.
// Pure data + pure functions: runs identically in build tooling and the browser bundle.
// Every time of day carries the full key set (sky/cloud/land/sea/interior/ink) so pack
// code can rely on it; new keys are additive to the original 20-key contract.
import { mix, shade, lg, rg } from '../../core/svg.js';

const BASE = {
  dawn: {
    skyDeep: '#101a44', skyTop: '#263672', skyMid: '#7e5c9e', skyLow: '#f59693', horizon: '#ffe4b4',
    sun: '#fff8e4', sunGlow: '#ffb874', cloud: '#fad6ca', cloudShade: '#7c6396', cloudHi: '#fff0dc',
    far: '#55507e', mid: '#2d2c5c', near: '#151632', window: '#ffdc96', haze: '#f8c2b0',
    ground: '#2d2644', groundShade: '#1a1832', rail: '#1c1a32', rim: '#ffd9a6',
    interior: '#413452', interiorShade: '#261f3c', beam: '#ffdfae', star: 0.3,
    hill: '#465670', hillFar: '#7e709e', foliage: '#293655', ink: '#151020',
    sea: '#3d4e84', seaDeep: '#151e48', seaFoam: '#ffebe2',
    stone: '#635c7e', stoneShade: '#343050', wood: '#704854', woodShade: '#3b283a',
    neon: '#ff9ab0', silk: '#ecabb8',
  },
  day: {
    skyDeep: '#1f63c4', skyTop: '#2f86e0', skyMid: '#66b4f0', skyLow: '#b9e2ff', horizon: '#f0f9ff',
    sun: '#fffdf0', sunGlow: '#fff0c0', cloud: '#ffffff', cloudShade: '#a9c7e8', cloudHi: '#ffffff',
    far: '#8eaacb', mid: '#5e7eac', near: '#33476e', window: '#fff0bf', haze: '#cfe6ff',
    ground: '#5d6576', groundShade: '#3d4356', rail: '#38445d', rim: '#fff2c6',
    interior: '#8d7c70', interiorShade: '#5e5259', beam: '#fff2c9', star: 0,
    hill: '#63a26b', hillFar: '#8ec4b1', foliage: '#2b644f', ink: '#182030',
    sea: '#2f86c8', seaDeep: '#124a88', seaFoam: '#ffffff',
    stone: '#8e8f9c', stoneShade: '#5a5e72', wood: '#8a6048', woodShade: '#4d3428',
    neon: '#ff9a7a', silk: '#f4b6c2',
  },
  dusk: {
    skyDeep: '#1a1440', skyTop: '#3a2466', skyMid: '#8a3f84', skyLow: '#f0707a', horizon: '#ffd08a',
    sun: '#fff3d0', sunGlow: '#ffa468', cloud: '#f9b6b0', cloudShade: '#6b4886', cloudHi: '#ffe3c4',
    far: '#6c4e88', mid: '#3b2d64', near: '#1c1838', window: '#ffd27f', haze: '#ffb08a',
    ground: '#2f2547', groundShade: '#1a1632', rail: '#1d1934', rim: '#ffc78f',
    interior: '#513752', interiorShade: '#2e2238', beam: '#ffc58a', star: 0.2,
    hill: '#3f4d6a', hillFar: '#7d5f92', foliage: '#252f4c', ink: '#170f26',
    sea: '#4b4b82', seaDeep: '#1a1c44', seaFoam: '#ffe2cc',
    stone: '#6a5c82', stoneShade: '#3a3054', wood: '#7a4a50', woodShade: '#42283a',
    neon: '#ff86a8', silk: '#f0a8b8',
  },
  night: {
    skyDeep: '#050818', skyTop: '#0a1230', skyMid: '#142255', skyLow: '#1f3470', horizon: '#2f4f8a',
    sun: '#fff4d4', sunGlow: '#9fbff5', cloud: '#2c3e6e', cloudShade: '#141d42', cloudHi: '#5a76b0',
    far: '#1a2a58', mid: '#101c40', near: '#080e22', window: '#ffd47e', haze: '#2d4a86',
    ground: '#121730', groundShade: '#090d1c', rail: '#0a1024', rim: '#bcd3ff',
    interior: '#272c4a', interiorShade: '#141830', beam: '#bcd3ff', star: 1,
    hill: '#182a44', hillFar: '#263c68', foliage: '#0e2138', ink: '#070912',
    sea: '#18325e', seaDeep: '#070f28', seaFoam: '#cfe0ff',
    stone: '#3a4666', stoneShade: '#1c2238', wood: '#3a2f4e', woodShade: '#1d1830',
    neon: '#7fb8ff', silk: '#4a5a90',
  },
};

export const PALETTE_NAMES = Object.keys(BASE);
export const PALETTE_KEYS = Object.keys(BASE.dusk);

export function getPalette(time) {
  return BASE[time] || BASE.dusk;
}

export function tint(hex, other, amount) {
  return mix(hex, other, amount);
}

export function dark(hex, amount = 0.2) {
  return shade(hex, -amount);
}

export function light(hex, amount = 0.2) {
  return shade(hex, amount);
}

// Gradients + filters shared by every anime-pack shot. Namespaced `an-` so multiple
// packs can coexist in one registry without id collisions.
export function animeDefs() {
  const out = [];
  for (const name of PALETTE_NAMES) {
    const p = getPalette(name);
    out.push(lg(`an-sky-${name}`, [
      [0, p.skyDeep], [0.2, p.skyTop], [0.46, p.skyMid], [0.7, p.skyLow], [0.88, p.horizon], [1, p.horizon],
    ]));
    out.push(rg(`an-sunglow-${name}`, [[0, p.sunGlow, 0.92], [0.3, p.sunGlow, 0.5], [0.62, p.sunGlow, 0.16], [1, p.sunGlow, 0]]));
    out.push(lg(`an-ground-${name}`, [[0, p.ground], [0.62, p.groundShade], [1, p.near]]));
    out.push(lg(`an-interior-${name}`, [[0, p.interior], [0.62, p.interiorShade], [1, dark(p.interiorShade, 0.28)]]));
    out.push(rg(`an-windowglow-${name}`, [[0, p.window, 0.85], [0.45, p.window, 0.3], [1, p.window, 0]]));
    out.push(lg(`an-water-${name}`, [
      [0, mix(p.skyLow, p.sea, 0.42)], [0.16, p.sea], [0.58, p.seaDeep], [1, mix(p.seaDeep, p.near, 0.42)],
    ]));
    out.push(lg(`an-haze-${name}`, [[0, p.haze, 0], [0.55, p.haze, 0.34], [1, p.haze, 0]]));
    out.push(lg(`an-ink-${name}`, [[0, p.ink, 0], [1, p.ink, 0.72]]));
  }
  out.push(rg('an-glow-warm', [[0, '#fff1cc', 0.95], [0.34, '#ffc474', 0.55], [0.7, '#ff9a5a', 0.16], [1, '#ff9a5a', 0]]));
  out.push(rg('an-glow-cool', [[0, '#eef5ff', 0.9], [0.4, '#9cc4ff', 0.4], [1, '#9cc4ff', 0]]));
  out.push('<filter id="an-blur-soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="6"/></filter>');
  out.push('<filter id="an-blur-tiny" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2"/></filter>');
  return out.join('\n');
}
