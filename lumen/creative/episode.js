// Episode compiler: turns an episode manifest (series bible + ordered segments + optional
// title/end cards) into a normal project manifest the film-agnostic engine understands.
// Pure ESM, no Node APIs. Episode-level descriptors are checked by lumen/checks.js.
import { normalizeCreativeKit, CreativeError } from './kit.js';
import { normalizeSeriesBible, applySeriesBible } from './series.js';
import { manifestFromKit } from './project.js';
import { compileScreenplay } from '../core/timeline.js';

export const EPISODE_SEGMENT_KINDS = ['title', 'op', 'act', 'interlude', 'eyecatch', 'ed', 'preview', 'credits'];

const SLUG_RE = /^[a-z0-9][a-z0-9_-]*$/;
const ID_RE = /^[A-Za-z_][A-Za-z0-9_-]*$/;
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const round6 = (v) => Math.round(v * 1e6) / 1e6;

function makeCard(card, id, kind, path, problems) {
  if (!isObj(card)) { problems.push(`${path}: expected { text, sub?, duration? } or false`); return null; }
  if (typeof card.text !== 'string' || !card.text.trim()) problems.push(`${path}.text: non-empty string required`);
  if (card.sub !== undefined && typeof card.sub !== 'string') problems.push(`${path}.sub: expected a string`);
  const duration = card.duration === undefined ? 3 : card.duration;
  if (typeof duration !== 'number' || !Number.isFinite(duration) || duration <= 0) {
    problems.push(`${path}.duration: must be a positive number of seconds`);
  }
  if (card.id !== undefined && (typeof card.id !== 'string' || !ID_RE.test(card.id))) {
    problems.push(`${path}.id: invalid scene id ${JSON.stringify(card.id)}`);
  }
  const sceneId = typeof card.id === 'string' && ID_RE.test(card.id) ? card.id : id;
  return {
    scene: {
      id: sceneId, title: typeof card.text === 'string' ? card.text.trim() : 'Card',
      setting: 'abstract', time: 'night', weather: 'none',
      shots: [{
        id: `${sceneId}_card`, framing: 'wide', duration,
        card: { text: typeof card.text === 'string' ? card.text.trim() : '', ...(typeof card.sub === 'string' ? { sub: card.sub } : {}) },
      }],
    },
    desc: { id: sceneId, title: typeof card.text === 'string' ? card.text.trim() : id, kind },
  };
}

/**
 * defineEpisodeProject(raw) -> project manifest with `episode` descriptor.
 *
 * raw: { slug, title?, logline?, series?: bible, format?, cast?, style?, audio?,
 *        delivery?, checks?, outDir?, targetDuration?, titleCard?, endCard?,
 *        segments: [{ id, title?, kind?, duration?, cast?, scenes: [...] }] }
 */
export function defineEpisodeProject(raw) {
  if (!isObj(raw)) throw new CreativeError(['episode: expected a plain object']);
  const problems = [];
  const slug = raw.slug;
  if (typeof slug !== 'string' || !SLUG_RE.test(slug)) problems.push(`slug: required, lowercase letters/digits/_/- (got ${JSON.stringify(slug)})`);
  for (const k of ['title', 'logline', 'outDir']) {
    if (raw[k] !== undefined && typeof raw[k] !== 'string') problems.push(`episode.${k}: expected a string`);
  }
  if (raw.targetDuration !== undefined && (typeof raw.targetDuration !== 'number' || !Number.isFinite(raw.targetDuration) || raw.targetDuration <= 0)) {
    problems.push('targetDuration: must be a positive number of seconds');
  }
  if (raw.series !== undefined) {
    try { normalizeSeriesBible(raw.series); } catch (e) { if (e instanceof CreativeError) problems.push(...e.problems); else throw e; }
  }
  const segmentsIn = raw.segments;
  if (!Array.isArray(segmentsIn) || !segmentsIn.length) problems.push('segments: define at least one segment [{ id, title?, kind?, scenes: [...] }]');
  const segIds = new Set();
  const kindExtra = ['title', 'credits'];
  const cards = [];
  for (const [key, id, kind] of [['titleCard', 'title_card', 'title'], ['endCard', 'end_card', 'credits']]) {
    if (raw[key] === undefined || raw[key] === false) continue;
    const card = makeCard(raw[key], id, kind, key, problems);
    if (card) cards.push({ key, kind, ...card });
  }

  // Merge segment-level cast contributions (in order); top-level episode cast wins.
  let mergedCast = {};
  const mergeCastEntries = (cast, path) => {
    if (cast === undefined) return;
    if (!isObj(cast)) { problems.push(`${path}: expected { characterId: {...} }`); return; }
    for (const [cid, entry] of Object.entries(cast)) {
      if (!ID_RE.test(cid)) problems.push(`${path}.${cid}: character id must be letters/digits/_/-`);
      if (!isObj(entry)) { problems.push(`${path}.${cid}: expected an object`); continue; }
      mergedCast[cid] = { ...(mergedCast[cid] || {}), ...entry };
    }
  };
  const rawTopCast = isObj(raw.cast) ? raw.cast : undefined;
  if (raw.cast !== undefined && !isObj(raw.cast)) problems.push('cast: expected { characterId: {...} }');

  const flatScenes = [];
  const sceneOwners = [];
  const sceneIds = new Set();
  const shotIds = new Set();
  const layout = [];
  const noteScene = (scRaw, owner) => {
    const idx = flatScenes.length;
    const sid = isObj(scRaw) && scRaw.id !== undefined ? scRaw.id : `scene${idx + 1}`;
    if (sceneIds.has(sid)) problems.push(`${owner}: duplicate scene id "${sid}"`);
    sceneIds.add(sid);
    if (isObj(scRaw) && Array.isArray(scRaw.shots)) {
      scRaw.shots.forEach((shRaw, shi) => {
        if (!isObj(shRaw)) return;
        const id = shRaw.id !== undefined ? shRaw.id : `${sid}_s${shi + 1}`;
        if (shotIds.has(id)) problems.push(`${owner}: duplicate shot id "${id}"`);
        shotIds.add(id);
      });
    }
    flatScenes.push(scRaw);
    sceneOwners.push(owner);
    return idx;
  };

  const pushCard = (card) => {
    const owner = `${card.key} ("${card.scene.id}")`;
    const idx = noteScene(card.scene, owner);
    layout.push({ ...card.desc, sceneStart: idx, sceneEnd: idx, sceneIds: [card.scene.id] });
  };
  if (cards.some((c) => c.kind === 'title')) pushCard(cards.find((c) => c.kind === 'title'));

  const segmentIn = Array.isArray(segmentsIn) ? segmentsIn : [];
  segmentIn.forEach((seg, i) => {
    const sp = `segments[${i}]`;
    if (!isObj(seg)) { problems.push(`${sp}: expected an object`); return; }
    const sid = seg.id;
    if (typeof sid !== 'string' || !ID_RE.test(sid)) problems.push(`${sp}.id: invalid segment id ${JSON.stringify(sid)} (letters/digits/_/-)`);
    else if (segIds.has(sid)) problems.push(`${sp}.id: duplicate segment id "${sid}"`);
    if (typeof sid === 'string') segIds.add(sid);
    if (seg.title !== undefined && typeof seg.title !== 'string') problems.push(`${sp}.title: expected a string`);
    if (seg.kind !== undefined && !EPISODE_SEGMENT_KINDS.includes(seg.kind) && !kindExtra.includes(seg.kind)) {
      problems.push(`${sp}.kind: unknown kind "${seg.kind}" (use ${EPISODE_SEGMENT_KINDS.join(' | ')})`);
    }
    if (seg.duration !== undefined && (typeof seg.duration !== 'number' || !Number.isFinite(seg.duration) || seg.duration <= 0)) {
      problems.push(`${sp}.duration: must be a positive number of seconds`);
    }
    mergeCastEntries(seg.cast, `${sp}.cast`);
    if (!Array.isArray(seg.scenes) || !seg.scenes.length) problems.push(`${sp}.scenes: define at least one scene`);
    const owner = `segment "${sid ?? `#${i + 1}`}"`;
    const start = flatScenes.length;
    const ids = [];
    for (const scRaw of Array.isArray(seg.scenes) ? seg.scenes : []) {
      const idx = noteScene(scRaw, owner);
      ids.push(isObj(scRaw) && scRaw.id !== undefined ? scRaw.id : `scene${idx + 1}`);
    }
    if (Array.isArray(seg.scenes) && seg.scenes.length) {
      layout.push({
        id: typeof sid === 'string' ? sid : `segment${i + 1}`,
        title: typeof seg.title === 'string' && seg.title.trim() ? seg.title.trim() : sid,
        kind: seg.kind || 'act',
        declaredDuration: seg.duration,
        sceneStart: start, sceneEnd: flatScenes.length - 1, sceneIds: ids,
      });
    }
  });
  if (cards.some((c) => c.kind === 'credits')) pushCard(cards.find((c) => c.kind === 'credits'));
  mergeCastEntries(rawTopCast, 'cast');

  if (problems.length) throw new CreativeError(problems);

  // Assemble a raw kit from the flattened scenes and merged cast; series defaults first.
  const merged = { ...raw, cast: mergedCast, scenes: flatScenes };
  delete merged.series;
  delete merged.segments;
  delete merged.titleCard;
  delete merged.endCard;
  delete merged.targetDuration;
  const withSeries = raw.series !== undefined ? applySeriesBible(merged, raw.series) : merged;
  let kit;
  try {
    kit = normalizeCreativeKit(withSeries);
  } catch (e) {
    if (!(e instanceof CreativeError)) throw e;
    const mapped = e.problems.map((p) => {
      const m = /^scenes\[(\d+)\]/.exec(p);
      return m && sceneOwners[Number(m[1])] ? `${sceneOwners[Number(m[1])]}: ${p}` : p;
    });
    throw new CreativeError(mapped);
  }
  const tl = compileScreenplay(kit.screenplay);
  const segments = layout.map((e, order) => {
    const first = tl.scenes[e.sceneStart];
    const last = tl.scenes[e.sceneEnd];
    const start = first.start;
    const end = last.end;
    const duration = round6(end - start);
    return {
      id: e.id, title: e.title, kind: e.kind, order,
      start: round6(start), end: round6(end), duration,
      ...(e.declaredDuration !== undefined ? { declaredDuration: e.declaredDuration } : {}),
      scenes: e.sceneIds,
      scene_range: [e.sceneStart, e.sceneEnd],
      shots: tl.scenes.slice(e.sceneStart, e.sceneEnd + 1).reduce((n, s) => n + s.shots.length, 0),
      cues: tl.cues.filter((c) => c.sceneIndex >= e.sceneStart && c.sceneIndex <= e.sceneEnd).length,
    };
  });
  const durationProblems = [];
  for (const s of segments) {
    if (s.declaredDuration !== undefined && Math.abs(s.declaredDuration - s.duration) > 0.002) {
      durationProblems.push(`segment "${s.id}": declared duration ${s.declaredDuration}s != compiled ${s.duration}s`);
    }
  }
  if (durationProblems.length) throw new CreativeError(durationProblems);

  const manifest = manifestFromKit(kit);
  manifest.episode = {
    version: 1,
    series: raw.series?.slug || null,
    targetDuration: raw.targetDuration ?? null,
    totalDuration: tl.duration,
    segments,
  };
  return manifest;
}

/** Deterministic episode report written by the compile stage / `lumen episode`. */
export function buildEpisodeReport(tl, episode, project) {
  return {
    generatedBy: 'lumen/creative/episode.js',
    slug: project.slug,
    title: project.title,
    series: episode?.series ?? null,
    format: { width: tl.meta.width, height: tl.meta.height, fps: tl.meta.fps },
    duration: tl.duration,
    frames: tl.frameCount,
    scenes: tl.scenes.length,
    shots: tl.scenes.reduce((n, s) => n + s.shots.length, 0),
    cues: tl.cues.length,
    sfxEvents: tl.sfx.length,
    targetDuration: episode?.targetDuration ?? null,
    segments: (episode?.segments || []).map((s) => ({
      id: s.id, title: s.title, kind: s.kind,
      start: s.start, end: s.end, duration: s.duration,
      scenes: s.scenes, shots: s.shots, cues: s.cues,
    })),
    chapters: (tl.chapters || []).map((c) => ({
      id: c.id, title: c.title, label: c.label || '',
      start: c.start, end: c.end, duration: round6(c.end - c.start),
    })),
  };
}

/** Validate compiled timeline boundaries against the episode descriptor. */
export function validateEpisodeLayout(tl, episode) {
  const problems = [];
  const segs = episode?.segments;
  if (!Array.isArray(segs) || !segs.length) return ['episode: no segments'];
  const eps = 1e-6;
  if (episode.totalDuration !== undefined && Math.abs(episode.totalDuration - tl.duration) > eps) {
    problems.push(`episode totalDuration ${episode.totalDuration}s != timeline ${tl.duration}s`);
  }
  let cursor = 0;
  let sceneCursor = 0;
  for (const seg of segs) {
    if (!(seg.duration > 0) || !(seg.end > seg.start)) problems.push(`segment "${seg.id}": non-positive duration`);
    if (Math.abs(seg.start - cursor) > eps) problems.push(`segment "${seg.id}": starts at ${seg.start}s, expected ${cursor}s`);
    const [a, b] = Array.isArray(seg.scene_range) ? seg.scene_range : [];
    if (a !== sceneCursor) problems.push(`segment "${seg.id}": scene range starts at ${a}, expected ${sceneCursor}`);
    const first = tl.scenes[a], last = tl.scenes[b];
    if (!first || !last) problems.push(`segment "${seg.id}": scene_range does not resolve`);
    else {
      if (Math.abs(seg.start - first.start) > eps) problems.push(`segment "${seg.id}": start ${seg.start}s != scene ${first.id} start ${first.start}s`);
      if (Math.abs(seg.end - last.end) > eps) problems.push(`segment "${seg.id}": end ${seg.end}s != scene ${last.id} end ${last.end}s`);
    }
    sceneCursor = Array.isArray(seg.scene_range) ? b + 1 : sceneCursor;
    cursor = seg.end;
  }
  if (Math.abs(cursor - tl.duration) > eps) problems.push(`segments end at ${cursor}s, timeline duration is ${tl.duration}s`);
  if (sceneCursor !== tl.scenes.length) problems.push(`segments cover ${sceneCursor}/${tl.scenes.length} scenes`);
  let ccur = 0;
  for (const ch of tl.chapters || []) {
    if (Math.abs(ch.start - ccur) > eps) problems.push(`chapter "${ch.id}": starts at ${ch.start}s, expected ${ccur}s`);
    ccur = ch.end;
  }
  if (Math.abs(ccur - tl.duration) > eps) problems.push(`chapters end at ${ccur}s, timeline duration is ${tl.duration}s`);
  return problems;
}
