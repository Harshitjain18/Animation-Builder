// Built-in anime visual pack: factory binds a normalized cast into the shot library.
// A pack is plain data + pure functions: { id, version, defs(), shots: { anime } }.
import { animeDefs } from './palette.js';
import { makeAnimeShot } from './shots.js';
import { SYMBOL_NAMES } from './symbols.js';

export const ANIME_PACK_VERSION = '1.0.0';

/**
 * Create the built-in anime pack for a cast. Accepts either the normalized cast map or
 * a whole normalized creative kit (anything with `.cast`).
 */
export function createAnimePack(castOrKit = {}) {
  const cast = castOrKit && typeof castOrKit.cast === 'object' ? castOrKit.cast : castOrKit || {};
  return {
    id: 'anime',
    version: ANIME_PACK_VERSION,
    defs: animeDefs,
    shots: { anime: makeAnimeShot(cast) },
  };
}

export { SYMBOL_NAMES, animeDefs, makeAnimeShot };
export default createAnimePack;
