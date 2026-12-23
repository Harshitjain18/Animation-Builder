// Time-of-day ambient tint and character color ramp derivation.
import { mix } from '../../../core/svg.js';

export function characterColors(char, p, time) {
  const amb = time === 'night' ? 0.1 : time === 'dusk' ? 0.03 : 0;
  const lit = (hex) => (amb ? mix(hex, p.hillFar, amb) : hex);
  const c = char.colors;
  const skin = lit(c.skin);
  const hair = lit(c.hair);
  const outfit = lit(c.outfit);
  const accent = lit(c.accent);
  const cols = {
    skin,
    skinShade: mix(skin, mix(c.line, '#c95a78', 0.6), 0.24),
    skinDeep: mix(skin, mix(c.line, '#8f3558', 0.5), 0.44),
    skinLight: mix(skin, '#fff8f0', 0.34),
    hair,
    hairHi: mix(hair, '#ffffff', 0.3),
    hairSh: mix(hair, '#000000', 0.3),
    hairDeep: mix(hair, c.line, 0.46),
    hairTint: mix(hair, p.rim, 0.24),
    eye: lit(c.eye),
    eyeMid: mix(lit(c.eye), '#ffffff', 0.2),
    eyeDeep: mix(lit(c.eye), '#140d24', 0.6),
    eyeGlow: mix(lit(c.eye), '#ffffff', 0.62),
    eyeRing: mix(lit(c.eye), '#120c20', 0.72),
    lash: mix(c.line, '#0b0712', 0.3),
    lidShade: mix(skin, c.line, 0.26),
    outfit,
    outfitDark: mix(outfit, c.line, 0.24),
    outfitDeep: mix(outfit, c.line, 0.46),
    outfitLight: mix(outfit, '#ffffff', 0.42),
    outfitWarm: mix(outfit, p.rim, 0.28),
    accent,
    accentDark: mix(accent, c.line, 0.3),
    accentLight: mix(accent, '#ffffff', 0.42),
    rim: lit(p.rim),
    line: c.line,
  };
  return cols;
}
