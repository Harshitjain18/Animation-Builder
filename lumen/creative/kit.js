// Creative Kit: the creator-facing contract for Lumen projects.
//
// A creator writes creative decisions (cast, look, scenes, shots, dialogue, sound
// direction) as one plain object. `normalizeCreativeKit` validates and fills defaults;
// `lumen/creative/project.js` turns it into a normal project manifest + compiled timeline.
// Pure ESM, no Node APIs: the same module runs in build tooling and in the browser bundle.
import { compileScreenplay } from '../core/timeline.js';
import { DEFAULT_STYLE } from '../core/compose.js';

export const FRAMINGS = ['wide', 'medium', 'close', 'two', 'insert', 'action'];
export const SETTINGS = ['rooftop', 'hill', 'room', 'street', 'abstract', 'classroom', 'train', 'shrine', 'seaside', 'nightcity'];
export const SETTING_ALIASES = { station: 'street', field: 'hill', city: 'street', interior: 'room' };
export const INTERIOR_SETTINGS = ['room', 'classroom', 'train'];
export const TIMES = ['dawn', 'day', 'dusk', 'night'];
export const WEATHERS = ['none', 'rain', 'snow', 'petals', 'storm'];
export const HAIR_STYLES = ['long', 'bob', 'short', 'ponytail', 'twin'];
export const OUTFITS = ['sailor', 'coat', 'hoodie', 'dress', 'shirt'];
export const EXPRESSIONS = ['neutral', 'soft', 'smile', 'resolve', 'sad', 'surprise', 'angry'];
export const POSES = ['stand', 'lookUp', 'turn', 'reach', 'run', 'walk', 'point', 'bow'];
export const GESTURES = ['none', 'wave', 'point', 'handOnHip', 'bothArms', 'handToHeart'];
export const GAZES = ['camera', 'partner', 'left', 'right', 'up', 'down'];
export const EYES = ['auto', 'half', 'narrow', 'wide', 'closed'];
export const STAGING = ['split', 'faceOff', 'overShoulder', 'apart'];
export const SYMBOLS = ['snow', 'petal', 'letter', 'star', 'bird', 'lantern'];
export const ROLES = ['lead', 'support', 'narrator'];
export const TIMING_KEYS = ['hold', 'anticipation', 'impact', 'smear', 'hitAt'];

const SLUG_RE = /^[a-z0-9][a-z0-9_-]*$/;
const ID_RE = /^[A-Za-z_][A-Za-z0-9_-]*$/;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const BUILTIN_CHAINS = ['narrator', 'mira', 'pip'];
const DEFAULT_COLORS = {
  skin: '#f6d7c3', hair: '#2a2740', eye: '#5b7bd5',
  outfit: '#e9e4f2', accent: '#e2607a', line: '#221a2d',
};

export class CreativeError extends Error {
  constructor(problems) {
    super(`Creative kit has ${problems.length} problem(s):\n  - ${problems.join('\n  - ')}`);
    this.name = 'CreativeError';
    this.problems = problems;
  }
}

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const titleCase = (s) => String(s).replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

function hexSum(id) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h;
}

export function estimateSpeech(text, wps = 2.35) {
  const words = String(text).trim().split(/\s+/).filter(Boolean).length;
  return +(words / wps + 0.55).toFixed(2);
}

export function wrapSubtitle(text, maxChars = 40) {
  const trimmed = String(text).trim();
  if (trimmed.includes('\n')) return trimmed;
  const raw = trimmed.replace(/\s+/g, ' ');
  if (raw.length <= maxChars) return raw;
  const words = raw.split(' ');
  let best = null;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ');
    const b = words.slice(i).join(' ');
    const score = Math.max(a.length, b.length) + Math.abs(a.length - b.length) * 0.35;
    if (!best || score < best.score) best = { score, lines: [a, b] };
  }
  // Keep two readable lines; three-line subtitle cards are harder to read at speed.
  return best ? best.lines.join('\n') : raw;
}

export function parseVoiceSpec(voice) {
  if (voice === undefined || voice === null) return { provider: 'piper', voice: 'en_US-lessac-high', lengthScale: 1.02 };
  if (typeof voice === 'string') {
    const m = /^([a-z][a-z0-9_-]*):(.+)$/i.exec(voice.trim());
    if (!m) throw new Error(`voice string "${voice}" must be "provider:voice" (e.g. "piper:en_US-lessac-high")`);
    return { provider: m[1].toLowerCase(), voice: m[2] };
  }
  if (!isObj(voice)) throw new Error('voice must be a string or object');
  const out = { ...voice };
  if (!out.provider) out.provider = 'piper';
  if (!out.voice) throw new Error('voice.voice is required');
  return out;
}

function deriveAmbience(setting, time, weather) {
  const interior = INTERIOR_SETTINGS.includes(setting);
  const amb = {};
  if (interior) amb.roomTone = 0.22 + (time === 'night' ? 0.06 : 0);
  else if (setting === 'seaside') {
    amb.waves = weather === 'storm' ? 0.5 : 0.3;
    amb.airy = 0.16;
    if (time === 'night' || weather !== 'none') amb.wind = weather === 'storm' ? 0.46 : 0.26;
  } else {
    amb.wind = time === 'night' || weather !== 'none' ? 0.26 : 0.16;
    amb.airy = 0.16;
  }
  if (weather === 'rain') {
    amb.rain = interior ? 0.24 : 0.42;
    if (interior) amb.muffle = true; else amb.wind = 0.34;
  }
  if (weather === 'storm') {
    // Heavier rain than plain rain; seaside adds a storm swell via `seaStorm`.
    amb.rain = interior ? 0.34 : 0.58;
    if (interior) amb.muffle = true; else amb.wind = 0.46;
    if (setting === 'seaside') amb.seaStorm = true;
  }
  if (time === 'night' && !interior) amb.night = 0.18;
  return amb;
}

function ambienceTarget(setting, time, weather) {
  let db = INTERIOR_SETTINGS.includes(setting) ? -32.0 : setting === 'seaside' ? -29.5 : -30.0;
  if (weather === 'rain') db += 1.0;
  if (weather === 'storm') db += 1.6;
  if (time === 'night') db -= 1.0;
  return +db.toFixed(1);
}

function deepMerge(base, over) {
  if (!isObj(over)) return base;
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) {
    out[k] = isObj(v) && isObj(out[k]) ? deepMerge(out[k], v) : v;
  }
  return out;
}

function scaleSubtitles(width, height) {
  const k = height / 1080;
  const s = DEFAULT_STYLE.subtitles;
  return {
    ...s,
    fontSize: +(s.fontSize * k).toFixed(2),
    lineHeight: +(s.lineHeight * k).toFixed(2),
    baselineY: Math.round(s.baselineY * k),
    centerX: Math.round(width / 2),
    barPadX: +(s.barPadX * k).toFixed(2),
    barMaxWidth: +(s.barMaxWidth * k).toFixed(2),
    barPadY: +(s.barPadY * k).toFixed(2),
    barTopOffset: +(s.barTopOffset * k).toFixed(2),
    strokeWidth: +(s.strokeWidth * k).toFixed(2),
  };
}

function normalizeSetting(setting, problems, path) {
  const raw = setting ?? 'rooftop';
  if (typeof raw !== 'string') { problems.push(`${path}: setting must be a string`); return 'rooftop'; }
  const mapped = SETTING_ALIASES[raw] || raw;
  if (!SETTINGS.includes(mapped)) {
    problems.push(`${path}: unknown setting "${raw}" (use ${SETTINGS.join(' | ')}; aliases: ${Object.keys(SETTING_ALIASES).join(', ')})`);
    return 'rooftop';
  }
  return mapped;
}

function normalizeEnum(value, allowed, fallback, label, path, problems) {
  if (value === undefined || value === null) return fallback;
  if (!allowed.includes(value)) { problems.push(`${path}: unknown ${label} "${value}" (use ${allowed.join(' | ')})`); return fallback; }
  return value;
}

const round3 = (v) => Math.round(v * 1000) / 1000;

// Timing tokens are seconds relative to the shot start. `smear: true` means 0.12 s.
// Returns undefined when omitted; otherwise a normalized {hold, anticipation, impact,
// smear, hitAt} object (default hitAt = 42% of the shot).
function normalizeTiming(raw, duration, path, problems) {
  if (raw === undefined || raw === null) return undefined;
  if (!isObj(raw)) {
    problems.push(`${path}: expected an object { hold, anticipation, impact, smear, hitAt } in seconds`);
    return undefined;
  }
  const out = { hold: 0, anticipation: 0, impact: 0, smear: 0, hitAt: 0 };
  let ok = true;
  for (const k of ['hold', 'anticipation', 'impact']) {
    const v = raw[k];
    if (v === undefined) continue;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) {
      problems.push(`${path}.${k}: must be a non-negative number of seconds`);
      ok = false;
    } else out[k] = round3(v);
  }
  if (raw.smear === true) out.smear = 0.12;
  else if (raw.smear === false || raw.smear === undefined || raw.smear === null) out.smear = 0;
  else if (typeof raw.smear === 'number' && Number.isFinite(raw.smear) && raw.smear >= 0) out.smear = round3(raw.smear);
  else {
    problems.push(`${path}.smear: must be a boolean or a non-negative number of seconds`);
    ok = false;
  }
  if (raw.hitAt === undefined || raw.hitAt === null) {
    if (Number.isFinite(duration) && duration > 0) out.hitAt = round3(duration * 0.42);
  } else if (typeof raw.hitAt !== 'number' || !Number.isFinite(raw.hitAt) || raw.hitAt <= 0) {
    problems.push(`${path}.hitAt: must be a positive number of seconds`);
    ok = false;
  } else out.hitAt = round3(raw.hitAt);
  if (Number.isFinite(duration) && duration > 0) {
    const a0 = out.hold + out.anticipation;
    if (a0 >= duration) {
      problems.push(`${path}: hold + anticipation (${round3(a0)}s) must be less than the shot duration (${duration}s)`);
    } else if (ok) {
      if (out.hitAt + 1e-9 < a0) {
        problems.push(`${path}.hitAt: ${out.hitAt}s must be at or after hold + anticipation (${round3(a0)}s)`);
      }
      if (out.hitAt + out.impact > duration + 1e-9) {
        problems.push(`${path}: hitAt + impact (${round3(out.hitAt + out.impact)}s) exceeds the shot duration (${duration}s)`);
      }
      if (out.smear > out.hitAt + 1e-9) {
        problems.push(`${path}.smear: ${out.smear}s cannot be longer than hitAt (${out.hitAt}s)`);
      }
    }
  }
  return out;
}

function normalizeCast(rawCast, rawChains, problems) {
  if (!isObj(rawCast) || !Object.keys(rawCast).length) {
    problems.push('cast: define at least one character, e.g. cast: { hina: { ... } }');
    return {};
  }
  const cast = {};
  for (const [id, raw0] of Object.entries(rawCast)) {
    const path = `cast.${id}`;
    if (!ID_RE.test(id)) problems.push(`${path}: character id must be letters/digits/_/-`);
    const raw = isObj(raw0) ? raw0 : {};
    if (!isObj(raw0)) problems.push(`${path}: character entry must be an object`);
    let voice;
    let silent = !!raw.silent;
    if (!silent) {
      try { voice = parseVoiceSpec(raw.voice); } catch (e) { problems.push(`${path}: ${e.message}`); voice = { provider: 'piper', voice: 'en_US-lessac-high' }; }
    }
    const colors = { ...DEFAULT_COLORS, ...(isObj(raw.colors) ? raw.colors : {}) };
    for (const [k, v] of Object.entries(colors)) {
      if (typeof v !== 'string' || !HEX_RE.test(v)) problems.push(`${path}.colors.${k}: expected #rrggbb, got ${JSON.stringify(v)}`);
    }
    const chain = raw.chain;
    if (typeof chain === 'string' && !BUILTIN_CHAINS.includes(chain) && !isObj(rawChains?.[chain])) {
      problems.push(`${path}.chain: unknown chain "${chain}" (built-in: ${BUILTIN_CHAINS.join(', ')}; or define audio.voice.chains.${chain})`);
    } else if (chain !== undefined && chain !== null && typeof chain !== 'string' && !isObj(chain)) {
      problems.push(`${path}.chain: expected a name or object`);
    }
    if (voice && !silent && typeof voice.voice !== 'string') problems.push(`${path}.voice.voice: expected a voice name`);
    let role = 'lead';
    if (raw.role !== undefined && raw.role !== null) {
      if (ROLES.includes(raw.role)) role = raw.role;
      else problems.push(`${path}.role: unknown role "${raw.role}" (use ${ROLES.join(' | ')})`);
    }
    const entry = {
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : titleCase(id),
      role,
      colors,
      hair: normalizeEnum(raw.hair, HAIR_STYLES, 'long', 'hair style', `${path}.hair`, problems),
      outfit: normalizeEnum(raw.outfit, OUTFITS, 'sailor', 'outfit', `${path}.outfit`, problems),
      ahoge: raw.ahoge !== undefined ? !!raw.ahoge : ['short', 'ponytail', 'twin'].includes(raw.hair),
      expression: normalizeEnum(raw.expression, EXPRESSIONS, 'neutral', 'expression', `${path}.expression`, problems),
      silent,
    };
    if (voice && !silent) entry.voice = voice;
    if (chain !== undefined) entry.chain = chain;
    if (raw.reverb !== undefined) entry.reverb = raw.reverb;
    cast[id] = entry;
  }
  return cast;
}

/**
 * Validate + normalize a creative kit. Throws CreativeError listing every problem found.
 * Returns a new plain object; input is never mutated.
 */
export function normalizeCreativeKit(rawKit) {
  const problems = [];
  if (!isObj(rawKit)) throw new CreativeError(['kit: expected a plain object']);
  const kit = rawKit;
  const slug = kit.slug;
  if (typeof slug !== 'string' || !SLUG_RE.test(slug)) problems.push(`slug: required, lowercase letters/digits/_/- (got ${JSON.stringify(slug)})`);
  const title = typeof kit.title === 'string' && kit.title.trim() ? kit.title.trim() : titleCase(slug || 'Untitled');
  const logline = typeof kit.logline === 'string' ? kit.logline.trim() : '';
  const f = isObj(kit.format) ? kit.format : {};
  const width = f.width ?? 1280, height = f.height ?? 720, fps = f.fps ?? 24;
  for (const [k, v] of Object.entries({ width, height, fps })) {
    if (!Number.isFinite(v) || v <= 0) problems.push(`format.${k}: must be a positive number`);
  }
  if (Number.isFinite(width) && width % 2) problems.push('format.width: H.264 output requires an even width');
  if (Number.isFinite(height) && height % 2) problems.push('format.height: H.264 output requires an even height');
  if (Number.isFinite(fps) && (fps < 1 || fps > 60)) problems.push('format.fps: must be between 1 and 60');
  const sampleRate = f.sampleRate ?? 48000;
  const aspect = f.aspect || (Math.abs(width / height - 16 / 9) < 0.01 ? '16:9' : `${width}:${height}`);

  const chains = kit.audio?.voice?.chains;
  const cast = normalizeCast(kit.cast, chains, problems);

  const audioIn = isObj(kit.audio) ? kit.audio : {};
  const scenesIn = Array.isArray(kit.scenes) ? kit.scenes : [];
  if (!scenesIn.length) problems.push('scenes: define at least one scene');
  const sceneIds = new Set();
  const shotIds = new Set();
  const scenes = [];
  const ambienceTargets = {};
  const maxSubChars = Math.max(24, Math.round(width / 32));
  // Costume continuity: scene-level `outfits` change a character's outfit for that
  // scene and every later scene until changed again; shot-level `outfits` override a
  // single shot without persisting. Each shot receives the full outfit snapshot.
  const outfitState = {};
  for (const [id, c] of Object.entries(cast)) outfitState[id] = c.outfit;

  const readOutfits = (raw, path, base) => {
    const out = { ...base };
    if (raw === undefined) return out;
    if (!isObj(raw)) { problems.push(`${path}: expected { characterId: outfit }`); return out; }
    for (const [c, outfit] of Object.entries(raw)) {
      if (!cast[c]) { problems.push(`${path}: unknown character "${c}"`); continue; }
      const okOutfit = normalizeEnum(outfit, OUTFITS, undefined, 'outfit', `${path}.${c}`, problems);
      if (okOutfit) out[c] = okOutfit;
    }
    return out;
  };

  scenesIn.forEach((scRaw, si) => {
    const sp = `scenes[${si}]`;
    if (!isObj(scRaw)) { problems.push(`${sp}: expected an object`); return; }
    const sid = scRaw.id ?? `scene${si + 1}`;
    if (typeof sid !== 'string' || !ID_RE.test(sid)) problems.push(`${sp}.id: invalid scene id ${JSON.stringify(sid)}`);
    if (sceneIds.has(sid)) problems.push(`${sp}.id: duplicate scene id "${sid}"`);
    sceneIds.add(sid);
    const setting = normalizeSetting(scRaw.setting ?? (String(scRaw.label || '').trim().toUpperCase().startsWith('INT') ? 'room' : 'rooftop'), problems, `${sp}.setting`);
    const time = normalizeEnum(scRaw.time, TIMES, 'dusk', 'time of day', `${sp}.time`, problems);
    const weather = normalizeEnum(scRaw.weather, WEATHERS, 'none', 'weather', `${sp}.weather`, problems);
    const ambience = isObj(scRaw.ambience) ? { ...scRaw.ambience } : deriveAmbience(setting, time, weather);
    ambienceTargets[sid] = typeof scRaw.ambienceTarget === 'number' ? scRaw.ambienceTarget : ambienceTarget(setting, time, weather);
    const sceneOutfits = readOutfits(scRaw.outfits, `${sp}.outfits`, outfitState);
    for (const [c, o] of Object.entries(sceneOutfits)) outfitState[c] = o;
    const shotsIn = Array.isArray(scRaw.shots) ? scRaw.shots : [];
    if (!shotsIn.length) problems.push(`${sp}.shots: define at least one shot`);
    const shots = [];

    shotsIn.forEach((shRaw, shi) => {
      const shp = `${sp}.shots[${shi}]`;
      if (!isObj(shRaw)) { problems.push(`${shp}: expected an object`); return; }
      const id = shRaw.id ?? `${sid}_s${shi + 1}`;
      if (typeof id !== 'string' || !ID_RE.test(id)) problems.push(`${shp}.id: invalid shot id ${JSON.stringify(id)}`);
      if (shotIds.has(id)) problems.push(`${shp}.id: duplicate shot id "${id}"`);
      shotIds.add(id);
      const duration = Number(shRaw.duration);
      if (!Number.isFinite(duration) || duration <= 0) problems.push(`${shp}.duration: must be a positive number of seconds`);
      const framing = normalizeEnum(shRaw.framing, FRAMINGS, 'medium', 'framing', `${shp}.framing`, problems);
      const shTime = normalizeEnum(shRaw.time, TIMES, time, 'time of day', `${shp}.time`, problems);
      const shWeather = normalizeEnum(shRaw.weather, WEATHERS, weather, 'weather', `${shp}.weather`, problems);
      let staging = 'split';
      if (shRaw.staging !== undefined) {
        if (framing !== 'two') problems.push(`${shp}.staging: only valid when framing is "two"`);
        else staging = normalizeEnum(shRaw.staging, STAGING, 'split', 'staging', `${shp}.staging`, problems);
      }
      const outfits = readOutfits(shRaw.outfits, `${shp}.outfits`, outfitState);

      const listed = (name) => {
        const arr = shRaw[name];
        if (arr === undefined) return [];
        if (!Array.isArray(arr)) { problems.push(`${shp}.${name}: expected an array of character ids`); return []; }
        for (const c of arr) if (!cast[c]) problems.push(`${shp}.${name}: unknown character "${c}" (cast: ${Object.keys(cast).join(', ')})`);
        return arr.filter((c) => cast[c]);
      };
      let castList = listed('cast');
      let pair = listed('pair');
      if (framing === 'two') {
        if (pair.length === 0) pair = castList.length >= 2 ? castList.slice(0, 2) : Object.keys(cast).slice(0, 2);
        if (pair.length < 2) problems.push(`${shp}.pair: "two" framing needs two characters in the kit cast`);
      }
      let focus = shRaw.focus;
      if (focus !== undefined && !cast[focus]) problems.push(`${shp}.focus: unknown character "${focus}"`);
      if (focus === undefined && ['medium', 'close', 'action'].includes(framing)) {
        const firstDialogue = Array.isArray(shRaw.dialogue) ? shRaw.dialogue.find((d) => isObj(d) && cast[d.speaker] && !cast[d.speaker].silent) : null;
        focus = firstDialogue?.speaker || pair[0] || firstOf(castList) || Object.keys(cast)[0];
      }
      if (framing === 'wide' && castList.length === 0) castList = [];
      if (focus && !castList.includes(focus)) castList = [focus, ...castList];
      if (framing === 'two') castList = [...new Set([...pair, ...castList])];

      const moods = {};
      if (typeof shRaw.expression === 'string') {
        const exp = normalizeEnum(shRaw.expression, EXPRESSIONS, 'neutral', 'expression', `${shp}.expression`, problems);
        const targets = framing === 'two' ? pair : focus ? [focus] : castList;
        for (const c of targets) if (c) moods[c] = exp;
      }
      if (shRaw.expressions !== undefined) {
        if (!isObj(shRaw.expressions)) problems.push(`${shp}.expressions: expected { characterId: expression }`);
        else for (const [c, ex] of Object.entries(shRaw.expressions)) {
          if (!cast[c]) { problems.push(`${shp}.expressions: unknown character "${c}"`); continue; }
          moods[c] = normalizeEnum(ex, EXPRESSIONS, cast[c].expression || 'neutral', 'expression', `${shp}.expressions.${c}`, problems);
        }
      }
      // Gaze / eyelids / gestures: scalar shot defaults plus per-character maps.
      // `gaze` and `eyes` also accept a {characterId: value} map directly, matching
      // how creators think about `expressions`.
      const gesture = normalizeEnum(shRaw.gesture, GESTURES, 'none', 'gesture', `${shp}.gesture`, problems);
      const gestures = {};
      if (shRaw.gestures !== undefined) {
        if (!isObj(shRaw.gestures)) problems.push(`${shp}.gestures: expected { characterId: gesture }`);
        else for (const [c, g] of Object.entries(shRaw.gestures)) {
          if (!cast[c]) { problems.push(`${shp}.gestures: unknown character "${c}"`); continue; }
          gestures[c] = normalizeEnum(g, GESTURES, 'none', 'gesture', `${shp}.gestures.${c}`, problems);
        }
      }
      let gaze = 'camera';
      const gazes = {};
      const readGazeMap = (map, label) => {
        if (!isObj(map)) { problems.push(`${shp}.${label}: expected { characterId: gaze }`); return; }
        for (const [c, g] of Object.entries(map)) {
          if (!cast[c]) { problems.push(`${shp}.${label}: unknown character "${c}"`); continue; }
          gazes[c] = normalizeEnum(g, GAZES, 'camera', 'gaze', `${shp}.${label}.${c}`, problems);
        }
      };
      if (isObj(shRaw.gaze)) readGazeMap(shRaw.gaze, 'gaze');
      else gaze = normalizeEnum(shRaw.gaze, GAZES, 'camera', 'gaze', `${shp}.gaze`, problems);
      if (shRaw.gazes !== undefined) readGazeMap(shRaw.gazes, 'gazes');
      let eyes = 'auto';
      const eyeStates = {};
      const readEyeMap = (map, label) => {
        if (!isObj(map)) { problems.push(`${shp}.${label}: expected { characterId: eyes }`); return; }
        for (const [c, e] of Object.entries(map)) {
          if (!cast[c]) { problems.push(`${shp}.${label}: unknown character "${c}"`); continue; }
          eyeStates[c] = normalizeEnum(e, EYES, 'auto', 'eyes', `${shp}.${label}.${c}`, problems);
        }
      };
      if (isObj(shRaw.eyes)) readEyeMap(shRaw.eyes, 'eyes');
      else eyes = normalizeEnum(shRaw.eyes, EYES, 'auto', 'eyes', `${shp}.eyes`, problems);
      if (shRaw.eyeStates !== undefined) readEyeMap(shRaw.eyeStates, 'eyeStates');
      const pose = normalizeEnum(shRaw.pose, POSES, framing === 'action' ? 'run' : 'stand', 'pose', `${shp}.pose`, problems);
      const symbol = shRaw.symbol === undefined ? undefined : normalizeEnum(shRaw.symbol, SYMBOLS, undefined, 'insert symbol', `${shp}.symbol`, problems);
      const timing = normalizeTiming(shRaw.timing, duration, `${shp}.timing`, problems);

      let dialogue = [];
      let cursor = typeof shRaw.dialogueStart === 'number' ? shRaw.dialogueStart : 0.65;
      const gap = typeof shRaw.dialogueGap === 'number' ? shRaw.dialogueGap : 0.45;
      const rawDialogue = Array.isArray(shRaw.dialogue) ? shRaw.dialogue : [];
      rawDialogue.forEach((d, di) => {
        const dp = `${shp}.dialogue[${di}]`;
        if (!isObj(d)) { problems.push(`${dp}: expected an object`); return; }
        if (!d.speaker || !cast[d.speaker]) { problems.push(`${dp}.speaker: unknown character ${JSON.stringify(d.speaker)}`); return; }
        if (typeof d.text !== 'string' || !d.text.trim()) { problems.push(`${dp}.text: dialogue text is required`); return; }
        let at = d.at;
        let auto = false;
        if (at === undefined || at === null) {
          at = +cursor.toFixed(2);
          auto = true;
        }
        if (!Number.isFinite(at) || at < 0) { problems.push(`${dp}.at: must be a non-negative number of seconds`); return; }
        if (Number.isFinite(duration) && at >= duration - 0.1) problems.push(`${dp}.at: starts at ${at}s but shot ${id} is only ${duration}s long`);
        const est = estimateSpeech(d.text);
        if (auto && Number.isFinite(duration) && at + est > duration - 0.35) {
          problems.push(`${dp}: auto-timed line needs ~${est}s from ${at}s, past shot ${id}'s ${duration}s; increase duration, shorten the line, or set an explicit "at"`);
        }
        cursor = at + est + gap;
        const entry = {
          speaker: d.speaker,
          at,
          text: d.text.trim(),
          subtitle: typeof d.subtitle === 'string' && d.subtitle.trim() ? d.subtitle : wrapSubtitle(d.text, maxSubChars),
          ...(d.id ? { id: d.id } : {}),
        };
        dialogue.push(entry);
      });

      const sfx = [];
      const rawSfx = Array.isArray(shRaw.sfx) ? shRaw.sfx : [];
      rawSfx.forEach((s, xi) => {
        const xp = `${shp}.sfx[${xi}]`;
        if (!isObj(s) || typeof s.type !== 'string' || !s.type) { problems.push(`${xp}: expected { type, at?, ... }`); return; }
        const at = s.at ?? 0;
        if (!Number.isFinite(at) || at < 0) problems.push(`${xp}.at: must be a non-negative number`);
        else if (Number.isFinite(duration) && at > duration + 1e-6) problems.push(`${xp}.at: ${at}s is outside shot ${id} (${duration}s)`);
        sfx.push({ ...s, at });
      });

      let card;
      if (shRaw.card !== undefined) {
        if (typeof shRaw.card === 'string') card = { text: shRaw.card };
        else if (isObj(shRaw.card) && typeof shRaw.card.text === 'string') card = { text: shRaw.card.text, sub: shRaw.card.sub };
        else problems.push(`${shp}.card: expected a string or { text, sub? }`);
      }

      shots.push({
        id, kind: 'anime', framing, duration: Number.isFinite(duration) ? duration : 4,
        dialogue, sfx,
        art: {
          framing, setting, time: shTime, weather: shWeather,
          focus: focus || null, pair, cast: castList, moods, pose, staging, outfits,
          gesture, gestures, gaze, gazes, eyes, eyeStates,
          symbol, card, caption: typeof shRaw.caption === 'string' ? shRaw.caption : undefined,
          ...(timing ? { timing } : {}),
        },
      });
    });

    scenes.push({
      id: sid,
      title: typeof scRaw.title === 'string' && scRaw.title.trim() ? scRaw.title.trim() : titleCase(sid),
      label: typeof scRaw.label === 'string' && scRaw.label.trim() ? scRaw.label.trim() : `${INTERIOR_SETTINGS.includes(setting) ? 'INT' : 'EXT'}. ${titleCase(sid).toUpperCase()} — ${time.toUpperCase()}`,
      setting, time, weather, ambience,
      shots,
    });
  });

  if (problems.length) throw new CreativeError(problems);

  const screenplay = {
    title, logline,
    meta: { width, height, fps, sampleRate, aspect, slug },
    cast,
    scenes,
  };

  // Compile once to derive timeline-backed defaults (duration, stills, checks).
  const base = compileScreenplay({ ...screenplay, meta: { ...screenplay.meta, slug } });

  const audioInScore = audioIn.score;
  let score;
  if (audioInScore === false) score = undefined;
  else if (isObj(audioInScore) && audioInScore.pack) score = { pack: audioInScore.pack, config: { ...(audioInScore.config || {}) } };
  else {
    const scoreCfg = { tempo: 76, key: 'D', ...(isObj(audioInScore) ? audioInScore : {}) };
    score = { pack: 'preset:anime', config: scoreCfg };
  }
  const audio = {
    ...(score ? { score } : {}),
    ...(audioIn.sfx ? { sfx: audioIn.sfx } : {}),
    voice: { alignment: 'auto', ...(isObj(audioIn.voice) ? audioIn.voice : {}) },
    ambienceTargets,
    mix: deepMerge({ targets: { lufs: -16.0, tp: -1.5, lra: 9 } }, audioIn.mix || {}),
  };
  if (audioIn.impacts) audio.impacts = audioIn.impacts;

  const midStills = base.scenes.map((s) => +(s.start + s.duration * 0.55).toFixed(2));
  const deliveryIn = isObj(kit.delivery) ? kit.delivery : {};
  const stills = Array.isArray(deliveryIn.stills) ? deliveryIn.stills.map(Number).filter(Number.isFinite) : midStills;
  const poster = deliveryIn.poster === false ? false
    : deliveryIn.poster === undefined ? { at: +Math.max(0, base.duration - 1.0).toFixed(2), nosubs: true } : deliveryIn.poster;
  const delivery = {
    srt: deliveryIn.srt !== false,
    poster,
    stills,
    stillsSubtitles: deliveryIn.stillsSubtitles ?? false,
  };

  const styleIn = isObj(kit.style) ? kit.style : {};
  const style = deepMerge({
    background: '#04060f', vignette: 0.42, finish: true,
    subtitles: scaleSubtitles(width, height),
  }, styleIn);
  if (isObj(styleIn.subtitles)) style.subtitles = deepMerge(scaleSubtitles(width, height), styleIn.subtitles);

  const checksIn = isObj(kit.checks) ? kit.checks : {};
  const checks = {
    ...checksIn,
    expect: {
      width, height, fps, duration: base.duration,
      scenes: base.scenes.length, shots: base.scenes.reduce((n, s) => n + s.shots.length, 0),
      cues: base.cues.length, sfxEvents: base.sfx.length,
      ...(checksIn.expect || {}),
    },
    minDialogueSnr: checksIn.minDialogueSnr ?? 7,
  };

  return {
    slug, title, logline,
    format: { width, height, fps, sampleRate, aspect },
    cast,
    scenes,
    audio,
    delivery,
    style,
    checks,
    studio: isObj(kit.studio) ? kit.studio : {},
    outDir: typeof kit.outDir === 'string' ? kit.outDir : `out/${slug}`,
    screenplay,
    baseDuration: base.duration,
  };
}

function firstOf(arr) { return arr && arr.length ? arr[0] : null; }

export default normalizeCreativeKit;
