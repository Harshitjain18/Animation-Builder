// Creative project compiler: turns a creator-facing Creative Kit into a regular project
// manifest that the film-agnostic engine already understands. Pure ESM (no Node APIs)
// so the same module is bundled for Chrome/Studio and imported by Node tooling.
import { normalizeCreativeKit } from './kit.js';
import { createAnimePack, ANIME_PACK_VERSION } from '../packs/anime/index.js';

/**
 * defineCreativeProject(rawKit) -> project manifest
 *
 * The manifest has the same shape as hand-written v2 projects
 * (slug/title/logline/screenplay/packs/style/audio/delivery/checks/outDir) plus a
 * `creative` descriptor. No engine code knows about creative kits; the engine only sees
 * a normal manifest whose visual pack is the built-in anime pack bound to the cast.
 */
export function defineCreativeProject(rawKit) {
  return manifestFromKit(normalizeCreativeKit(rawKit));
}

/** Build a normal project manifest from an already-normalized Creative Kit. */
export function manifestFromKit(kit) {
  return {
    slug: kit.slug,
    title: kit.title,
    logline: kit.logline,
    outDir: kit.outDir,
    screenplay: kit.screenplay,
    packs: [createAnimePack(kit.cast)],
    style: kit.style,
    audio: kit.audio,
    delivery: kit.delivery,
    checks: kit.checks,
    studio: kit.studio,
    creative: {
      source: 'creative-kit',
      kitVersion: 1,
      pack: 'anime',
      packVersion: ANIME_PACK_VERSION,
    },
  };
}

export default defineCreativeProject;
