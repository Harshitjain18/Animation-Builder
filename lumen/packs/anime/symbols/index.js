// Insert / accent symbol dispatch: snow, petal, letter, star, bird, lantern.
import { snow } from './snow.js';
import { petal } from './petal.js';
import { letter } from './letter.js';
import { star } from './star.js';
import { birdSymbol } from './bird.js';
import { lantern } from './lantern.js';

export function symbolSvg(name, t, palette, accent) {
  switch (name) {
    case 'snow': return snow(t, palette);
    case 'letter': return letter(t, palette);
    case 'star': return star(t, palette, accent);
    case 'bird': return birdSymbol(t, palette, accent);
    case 'lantern': return lantern(t, palette, accent);
    case 'petal':
    default: return petal(t, palette);
  }
}

export const SYMBOL_NAMES = ['snow', 'petal', 'letter', 'star', 'bird', 'lantern'];
