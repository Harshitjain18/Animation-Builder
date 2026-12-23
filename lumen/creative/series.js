// Series bible: data-level reuse across episodes/films (recurring cast, look, sound).
// Pure ESM, no Node APIs. `applySeriesBible(rawKit, rawBible)` merges defaults into a
// Creative Kit before `normalizeCreativeKit` validates the result; episode values win.
import { CreativeError } from './kit.js';

const SLUG_RE = /^[a-z0-9][a-z0-9_-]*$/;
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

function deepMerge(base, over) {
  if (!isObj(over)) return base;
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) {
    out[k] = isObj(v) && isObj(out[k]) ? deepMerge(out[k], v) : v;
  }
  return out;
}

/** Validate the shape of a series bible. Unknown fields are ignored by the kit. */
export function normalizeSeriesBible(raw) {
  if (!isObj(raw)) throw new CreativeError(['series: expected a plain object']);
  const problems = [];
  if (typeof raw.slug !== 'string' || !SLUG_RE.test(raw.slug)) {
    problems.push(`series.slug: required lowercase letters/digits/_/- (got ${JSON.stringify(raw.slug)})`);
  }
  if (raw.title !== undefined && typeof raw.title !== 'string') problems.push('series.title: expected a string');
  if (raw.cast !== undefined) {
    if (!isObj(raw.cast)) problems.push('series.cast: expected { characterId: {...} }');
    else for (const [id, entry] of Object.entries(raw.cast)) {
      if (!isObj(entry)) problems.push(`series.cast.${id}: expected an object`);
    }
  }
  for (const k of ['format', 'style', 'audio', 'delivery']) {
    if (raw[k] !== undefined && !isObj(raw[k])) problems.push(`series.${k}: expected an object`);
  }
  if (problems.length) throw new CreativeError(problems);
  return { ...raw, title: raw.title || raw.slug };
}

const mergeCast = (baseCast, overCast) => {
  const out = {};
  for (const [id, entry] of Object.entries(baseCast || {})) out[id] = { ...entry };
  for (const [id, entry] of Object.entries(overCast || {})) out[id] = { ...(out[id] || {}), ...entry };
  return out;
};

/**
 * Merge a series bible into a raw Creative Kit without mutating either input.
 * Cast entries merge per character (episode fields win); style/audio/format/delivery
 * deep-merge with episode values winning. Scenes, slug, title and logline come from
 * the kit.
 */
export function applySeriesBible(rawKit, rawBible) {
  const bible = normalizeSeriesBible(rawBible);
  if (!isObj(rawKit)) throw new CreativeError(['kit: expected a plain object']);
  const out = {
    ...rawKit,
    style: deepMerge(bible.style || {}, isObj(rawKit.style) ? rawKit.style : {}),
    audio: deepMerge(bible.audio || {}, isObj(rawKit.audio) ? rawKit.audio : {}),
    format: { ...(bible.format || {}), ...(isObj(rawKit.format) ? rawKit.format : {}) },
    delivery: deepMerge(bible.delivery || {}, isObj(rawKit.delivery) ? rawKit.delivery : {}),
  };
  if (isObj(rawKit.cast) || isObj(bible.cast)) out.cast = mergeCast(bible.cast, isObj(rawKit.cast) ? rawKit.cast : undefined);
  else if (rawKit.cast !== undefined) out.cast = rawKit.cast; // let the kit report the bad shape
  // Score pack/config needs a per-key merge so an episode can override just one field.
  const bScore = bible.audio?.score;
  const eScore = rawKit.audio?.score;
  if (isObj(bScore) && isObj(eScore)) {
    out.audio.score = {
      ...bScore, ...eScore,
      ...(isObj(bScore.config) || isObj(eScore.config)
        ? { config: { ...(isObj(bScore.config) ? bScore.config : {}), ...(isObj(eScore.config) ? eScore.config : {}) } }
        : {}),
    };
  }
  return out;
}
