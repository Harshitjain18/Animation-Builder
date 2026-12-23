// Shared design-space frame and exterior weather veil for procedural backdrops.
import { rect } from '../../../core/svg.js';

const full = { x: -420, y: -420, w: 2120, h: 1560 };

export const fullRect = (fill, extra = {}) => rect(full.x, full.y, full.w, full.h, { fill, ...extra });

// Stormy/rainy/snowy sky veil shared by exterior backdrops.

export function weatherVeil(weather, p) {
  if (weather === 'storm') return fullRect(p.cloudShade, { opacity: 0.42 });
  if (weather === 'rain') return fullRect(p.cloudShade, { opacity: 0.28 });
  if (weather === 'snow') return fullRect(p.cloudShade, { opacity: 0.16 });
  return '';
}

