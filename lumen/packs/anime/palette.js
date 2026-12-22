// Time-of-day palettes + SVG defs for the built-in anime visual pack.
// Pure data + pure functions: runs identically in build tooling and the browser bundle.
import { mix, shade, lg, rg } from '../../core/svg.js';

const BASE = {
  dawn: {
    skyTop: '#1c2852', skyMid: '#7d5a8f', skyLow: '#f59d86', horizon: '#ffe2ad',
    sun: '#fff6dc', sunGlow: '#ffb56e', cloud: '#f7c9be', cloudShade: '#8d6d98',
    far: '#4a4172', mid: '#2a2a56', near: '#13152f', window: '#ffd891',
    ground: '#29233e', groundShade: '#18172c', rail: '#1b1930', rim: '#ffd7a1',
    interior: '#3a3048', interiorShade: '#231f36', beam: '#ffdba6', star: 0.3,
    hill: '#3e4f66', hillFar: '#6f668f', foliage: '#27314a', ink: '#151020',
  },
  day: {
    skyTop: '#2f7fd6', skyMid: '#6bb5ee', skyLow: '#c4e6ff', horizon: '#eef8ff',
    sun: '#fffdf0', sunGlow: '#fff3c9', cloud: '#ffffff', cloudShade: '#b8d1ec',
    far: '#8ba7c8', mid: '#5f7da8', near: '#33476e', window: '#fff0bf',
    ground: '#5d6374', groundShade: '#3e4355', rail: '#38445d', rim: '#fff2c6',
    interior: '#8a7a72', interiorShade: '#5d5159', beam: '#fff2c9', star: 0,
    hill: '#67a46c', hillFar: '#8ec4b1', foliage: '#2d6451', ink: '#182030',
  },
  dusk: {
    skyTop: '#241d4c', skyMid: '#83477f', skyLow: '#ff8d6c', horizon: '#ffd08a',
    sun: '#fff0c8', sunGlow: '#ff9d63', cloud: '#f7b3a8', cloudShade: '#714d87',
    far: '#594177', mid: '#342a5b', near: '#181530', window: '#ffd27f',
    ground: '#2d2440', groundShade: '#1a162e', rail: '#1c1832', rim: '#ffc78f',
    interior: '#4d3549', interiorShade: '#2e2238', beam: '#ffc58a', star: 0.15,
    hill: '#3a4a61', hillFar: '#755b8a', foliage: '#232c44', ink: '#170f26',
  },
  night: {
    skyTop: '#050a1f', skyMid: '#0e1a44', skyLow: '#1b3163', horizon: '#2e4c7e',
    sun: '#f5f1d8', sunGlow: '#a9c3ef', cloud: '#2d4170', cloudShade: '#141f45',
    far: '#182650', mid: '#0e1836', near: '#070c1e', window: '#ffd47e',
    ground: '#111529', groundShade: '#090c1b', rail: '#090e20', rim: '#bcd3ff',
    interior: '#252941', interiorShade: '#14172c', beam: '#bcd3ff', star: 1,
    hill: '#182a3e', hillFar: '#24375e', foliage: '#0e2030', ink: '#070912',
  },
};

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

export const PALETTE_NAMES = Object.keys(BASE);

// Gradients + filters shared by every anime-pack shot. Namespaced `an-` so multiple
// packs can coexist in one registry without id collisions.
export function animeDefs() {
  const out = [];
  for (const name of PALETTE_NAMES) {
    const p = getPalette(name);
    out.push(lg(`an-sky-${name}`, [[0, p.skyTop], [0.4, p.skyMid], [0.7, p.skyLow], [0.9, p.horizon], [1, p.horizon]]));
    out.push(rg(`an-sunglow-${name}`, [[0, p.sunGlow, 0.85], [0.35, p.sunGlow, 0.38], [0.7, p.sunGlow, 0.1], [1, p.sunGlow, 0]]));
    out.push(lg(`an-ground-${name}`, [[0, p.ground], [1, p.groundShade]]));
    out.push(lg(`an-interior-${name}`, [[0, p.interior], [0.65, p.interiorShade], [1, dark(p.interiorShade, 0.25)]]));
    out.push(rg(`an-windowglow-${name}`, [[0, p.window, 0.8], [0.5, p.window, 0.28], [1, p.window, 0]]));
  }
  out.push('<filter id="an-blur-soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="6"/></filter>');
  out.push('<filter id="an-blur-tiny" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2"/></filter>');
  return out.join('\n');
}
