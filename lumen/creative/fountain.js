// Fountain subset importer: plain screenplay text -> raw Creative Kit object.
//
// Supported subset: title page (Title / Logline / Slug), scene headings
// (INT./EXT. LOCATION - TIME [- WEATHER]), action paragraphs, character cues
// (UPPERCASE or @forced, extensions/parentheticals stripped) and dialogue.
// Ignored by design: notes [[...]], boneyard /* ... */, sections #, synopses =,
// page breaks ===, transitions, centered text >...<.
//
// Shots are generated per scene: one establishing `wide` (carrying the scene's opening
// action as its caption when present), then one `medium`/`close` shot per dialogue line,
// sized estimateSpeech(text) + 1.6 s. Pure ESM, no Node APIs.
import { SETTINGS, SETTING_ALIASES, estimateSpeech } from './kit.js';

export class FountainError extends Error {
  constructor(problems) {
    super(`Fountain import has ${problems.length} problem(s):\n  - ${problems.join('\n  - ')}`);
    this.name = 'FountainError';
    this.problems = problems;
  }
}

const SLUG_RE = /^[a-z0-9][a-z0-9_-]*$/;
const KNOWN_TITLE_KEYS = new Set([
  'title', 'logline', 'slug', 'author', 'authors', 'credit', 'date', 'draft date',
  'contact', 'copyright', 'notes', 'revision', 'source', 'based on',
]);
// Place names checked in order (multi-word / more specific phrases first).
const LOCATION_HINTS = [
  ['train station', 'street'], ['night city', 'nightcity'], ['class room', 'classroom'],
  ['sea side', 'seaside'], ['roof top', 'rooftop'],
  ['rooftop', 'rooftop'], ['roof', 'rooftop'], ['nightcity', 'nightcity'],
  ['classroom', 'classroom'], ['seaside', 'seaside'], ['beach', 'seaside'], ['shore', 'seaside'],
  ['shrine', 'shrine'], ['temple', 'shrine'], ['train', 'train'],
  ['hill', 'hill'], ['field', 'hill'], ['meadow', 'hill'],
  ['street', 'street'], ['station', 'street'], ['alley', 'street'], ['crossing', 'street'], ['city', 'street'],
  ['room', 'room'], ['interior', 'room'], ['bedroom', 'room'], ['apartment', 'room'], ['hall', 'room'],
  ['abstract', 'abstract'],
];
const TIME_WORDS = {
  dawn: 'dawn', sunrise: 'dawn', morning: 'dawn',
  day: 'day', daytime: 'day', noon: 'day', afternoon: 'day',
  dusk: 'dusk', sunset: 'dusk', evening: 'dusk',
  night: 'night', midnight: 'night',
};
const WEATHER_WORDS = {
  rain: 'rain', rainy: 'rain', raining: 'rain',
  storm: 'storm', stormy: 'storm', thunderstorm: 'storm',
  snow: 'snow', snowy: 'snow', snowing: 'snow',
  petals: 'petals', petal: 'petals', blossom: 'petals', blossoms: 'petals',
  clear: 'none',
};
const FILLER_WORDS = new Set([
  'continuous', 'later', 'moment', 'moments', 'same', 'time', 'then', 'next', 'still',
]);
const HEADING_RE = /^(INT\.?\/EXT\.?|EXT\.?\/INT\.?|INT|EXT|EST)[\.\s]/i;

function titleCase(s) {
  return String(s).toLowerCase().replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function words(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function resolveLocation(raw) {
  const text = words(raw);
  if (!text) return null;
  const direct = SETTING_ALIASES[text] || text;
  if (SETTINGS.includes(direct)) return direct;
  const padded = ` ${text} `;
  for (const [phrase, setting] of LOCATION_HINTS) {
    if (padded.includes(` ${phrase} `)) return setting;
  }
  return null;
}

function slugify(s) {
  return String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 48);
}

function isSceneHeading(s) {
  return HEADING_RE.test(String(s).trim());
}

function isTransition(s) {
  const t = String(s).trim();
  if (/^>.*<$/.test(t)) return true;
  if (/^(FADE (IN|OUT|TO BLACK)|CUT TO BLACK)[:.]?$/i.test(t)) return true;
  if (/^FADE (IN|OUT):?$/i.test(t)) return true;
  return /^[A-Z][A-Z0-9 .'’_-]*(TO:|OUT\.)$/.test(t);
}

function parseTitlePage(lines, start) {
  let i = start;
  const entries = [];
  let end = start;
  // Blank lines between fields are allowed (common in Fountain title pages).
  while (i < lines.length) {
    const t = lines[i].text.trim();
    if (!t) { i++; continue; }
    const m = /^([A-Za-z][A-Za-z ]*):\s*(.*)$/.exec(lines[i].text);
    if (!m) break;
    entries.push({ key: m[1].trim().toLowerCase().replace(/\s+/g, ' '), value: m[2].trim(), no: lines[i].no });
    i++; end = i;
  }
  if (!entries.length || !entries.some((e) => KNOWN_TITLE_KEYS.has(e.key))) return null;
  return { entries, end };
}

function parseSceneHeading(line, no, fallbackTime, problems, warnings) {
  const m = /^(?:INT\.?\/EXT\.?|EXT\.?\/INT\.?|INT|EXT|EST)[\.\s]+(.+)$/i.exec(line);
  if (!m) return null;
  const parts = m[1].split(/\s+[-–—]\s+/).map((s) => s.trim()).filter(Boolean);
  const locationRaw = parts.shift() || '';
  const setting = resolveLocation(locationRaw);
  if (!setting) {
    problems.push(`line ${no}: unknown location "${locationRaw}" (use ${SETTINGS.concat(Object.keys(SETTING_ALIASES)).join(', ')})`);
    return null;
  }
  const tokens = parts.join(' ').split(/[\s,]+/).map((s) => s.toLowerCase()).filter(Boolean);
  let time = null, timeExplicit = false, weather = null;
  const unrecognized = [];
  for (const tok of tokens) {
    if (TIME_WORDS[tok]) { time = TIME_WORDS[tok]; timeExplicit = true; continue; }
    if (WEATHER_WORDS[tok]) { weather = weather === 'storm' && WEATHER_WORDS[tok] === 'rain' ? 'storm' : WEATHER_WORDS[tok]; continue; }
    if (FILLER_WORDS.has(tok)) continue;
    unrecognized.push(tok);
  }
  if (unrecognized.length) warnings.push(`line ${no}: ignored scene heading token(s) ${unrecognized.map((t) => `"${t}"`).join(', ')}`);
  if (!timeExplicit) {
    time = fallbackTime;
    if (!fallbackTime) { time = 'dusk'; warnings.push(`line ${no}: scene heading has no time of day; using dusk`); }
  }
  if (!weather) weather = 'none';
  return { setting, time, weather };
}

function stripCueDecorations(s) {
  let raw = s.replace(/\^\s*$/, '');
  raw = raw.replace(/\([^)]*\)/g, ' ');
  return raw.replace(/\s+/g, ' ').trim();
}

function parseCharacterCue(clean) {
  const forced = clean.startsWith('@');
  let raw = forced ? clean.slice(1) : clean;
  raw = stripCueDecorations(raw).replace(/^@+/, '').trim();
  if (!raw) return null;
  const name = raw === raw.toUpperCase() ? titleCase(raw) : raw;
  return { name };
}

function isCharacterCue(clean, lines, i) {
  if (clean.startsWith('@')) return true;
  // Parenthetical extensions may be mixed case, e.g. "HINA (softly)"; strip before testing.
  const core = clean.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
  if (!core || core.length > 40) return false;
  if (!/^[A-Z][A-Z0-9 .'’_-]*$/.test(core)) return false;
  if (!/[A-Z]{2,}/.test(core)) return false;
  if (/TO:$/.test(core) || /^(FADE|CUT|SMASH|DISSOLVE|MATCH|INT|EXT|EST)\b/.test(core)) return false;
  const next = lines[i + 1];
  if (!next || !next.text.trim()) return false;
  const nt = next.text.trim();
  if (isSceneHeading(nt) || nt.startsWith('/*') || /^#{1,6}\s/.test(nt)) return false;
  return true;
}

function castId(name) {
  let id = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  if (!id) id = 'char';
  if (!/^[a-z_]/.test(id)) id = `c_${id}`;
  return id;
}

function addCast(name, cast) {
  const id = castId(name);
  if (!cast[id]) cast[id] = { name, role: Object.keys(cast).length === 0 ? 'lead' : 'support' };
  return id;
}

/**
 * Parse a Fountain screenplay subset into a raw Creative Kit.
 * Returns { title, logline, slug, cast, scenes, warnings }.
 * Throws FountainError with line-numbered problems when the script cannot be imported.
 */
export function parseFountain(text) {
  if (typeof text !== 'string') throw new FountainError(['expected Fountain text as a string']);
  const problems = [];
  const warnings = [];
  const rawLines = text.replace(/\r\n?/g, '\n').split('\n');
  const lines = rawLines.map((raw, idx) => ({ text: raw.replace(/\t/g, '    '), no: idx + 1 }));

  // ---------------------------------------------------------------- title page
  let first = 0;
  while (first < lines.length && !lines[first].text.trim()) first++;
  const tp = parseTitlePage(lines, first);
  let title = '', logline = '', slug = '', slugLine = null;
  let bodyStart = first;
  if (tp) {
    for (const e of tp.entries) {
      if (e.key === 'title') title = e.value;
      else if (e.key === 'logline') logline = e.value;
      else if (e.key === 'slug') { slug = e.value; slugLine = e.no; }
      else if (!KNOWN_TITLE_KEYS.has(e.key)) warnings.push(`line ${e.no}: title page field "${e.key}" ignored`);
    }
    bodyStart = tp.end;
  }
  if (!title && slug) title = titleCase(slug);
  if (!title) problems.push('title page: missing "Title:" (or "Slug:")');
  if (title && !slug) slug = slugify(title);
  if (slug && !SLUG_RE.test(slug)) {
    problems.push(`${slugLine ? `line ${slugLine}` : 'title page'}: invalid slug "${slug}" (lowercase letters/digits/_/- only)`);
    slug = '';
  } else if (title && !slug && !slugLine) {
    problems.push(`title page: cannot derive a slug from title "${title}" (add "Slug: ...")`);
  } else if (title && !slug && slugLine) {
    // explicit but empty Slug: line — derive instead of failing the whole import
    slug = slugify(title);
    if (!slug) problems.push(`title page: cannot derive a slug from title "${title}" (add "Slug: ...")`);
    else warnings.push(`line ${slugLine}: empty Slug ignored; derived "${slug}" from title`);
  }

  // ---------------------------------------------------------------- body
  const cast = {};
  const scenes = [];
  let current = null;
  let boneyard = false;
  let prevTime = null;
  let i = bodyStart;

  while (i < lines.length) {
    const cleanRaw = lines[i].text.trim();
    const no = lines[i].no;

    if (boneyard) {
      if (cleanRaw.includes('*/')) boneyard = false;
      i++; continue;
    }
    if (cleanRaw.startsWith('/*')) {
      if (!cleanRaw.includes('*/', 2)) boneyard = true;
      i++; continue;
    }
    if (!cleanRaw) { i++; continue; }
    const clean = cleanRaw.replace(/\/\*.*?\*\//g, '').replace(/\[\[[^\]]*\]\]/g, '').trim();
    if (!clean) { i++; continue; }
    if (/^#{1,6}\s/.test(clean) || /^={3,}$/.test(clean) || /^=/.test(clean) || /^>.*<$/.test(clean)) { i++; continue; }

    let line = clean;
    const forcedAction = line.startsWith('!');
    if (forcedAction) { line = line.slice(1).trim(); if (!line) { i++; continue; } }

    if (!forcedAction && isSceneHeading(line)) {
      const parsed = parseSceneHeading(line, no, prevTime, problems, warnings);
      if (parsed) {
        prevTime = parsed.time;
        current = { setting: parsed.setting, time: parsed.time, weather: parsed.weather, actions: [], dialog: [] };
        scenes.push(current);
      }
      i++; continue;
    }
    if (!forcedAction && isTransition(line)) { i++; continue; }

    if (!forcedAction && current && isCharacterCue(line, lines, i)) {
      const cue = parseCharacterCue(line);
      if (cue) {
        let j = i + 1;
        while (j < lines.length && lines[j].text.trim() !== '') {
          const nt = lines[j].text.trim();
          if (isSceneHeading(nt) || /^#{1,6}\s/.test(nt) || nt.startsWith('/*')) break;
          j++;
        }
        const parts = [];
        for (let k = i + 1; k < j; k++) {
          let dl = lines[k].text.replace(/\[\[[^\]]*\]\]/g, '').trim();
          dl = dl.replace(/\s*\^\s*$/, '').trim(); // dual-dialogue marker
          if (!dl || /^\(.*\)$/.test(dl)) continue;
          dl = dl.replace(/^\s*\([^)]*\)\s*/, '').replace(/\s+/g, ' ').trim();
          if (dl) parts.push(dl);
        }
        const textD = parts.join(' ').trim();
        if (!textD) {
          problems.push(`line ${no}: character cue "${cue.name}" has no dialogue text`);
        } else {
          const id = addCast(cue.name, cast);
          current.dialog.push({ speaker: id, text: textD, line: lines[j - 1]?.no ?? no });
        }
        i = j; continue;
      }
    }

    if (current) {
      const para = [];
      let j = i;
      while (j < lines.length) {
        const t = lines[j].text.trim();
        if (!t) break;
        if (t.startsWith('/*') || t.startsWith('[[') || /^#{1,6}\s/.test(t) || /^={3,}$/.test(t) || /^=/.test(t)) break;
        if (isSceneHeading(t)) break;
        if (isTransition(t)) break;
        if (!forcedAction && t.startsWith('@')) break;
        if (t.startsWith('!')) { para.push(t.slice(1).trim()); j++; continue; }
        para.push(t.replace(/\[\[[^\]]*\]\]/g, '').trim());
        j++;
      }
      const textA = para.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
      if (textA) current.actions.push({ text: textA, line: no });
      i = Math.max(j, i + 1); continue;
    }

    warnings.push(`line ${no}: ignored text before the first scene heading`);
    i++;
  }

  if (!scenes.length) problems.push('no scene headings found (expected e.g. "INT. CLASSROOM - NIGHT")');
  if (problems.length) throw new FountainError(problems);
  if (!Object.keys(cast).length) {
    warnings.push('no character dialogue found; the Creative Kit needs at least one cast entry before building');
  }

  // ---------------------------------------------------------------- raw kit
  const usedIds = new Map();
  const rawScenes = scenes.map((sc) => {
    const n = (usedIds.get(sc.setting) || 0) + 1;
    usedIds.set(sc.setting, n);
    const id = n === 1 ? sc.setting : `${sc.setting}${n}`;
    const speakers = [...new Set(sc.dialog.map((d) => d.speaker))];
    const opening = sc.actions[0]?.text;
    const caption = opening ? (opening.length > 90 ? `${opening.slice(0, 87).trimEnd()}...` : opening) : undefined;
    const shots = [{
      framing: 'wide',
      duration: 3.0,
      ...(speakers.length ? { cast: speakers } : {}),
      ...(caption ? { caption } : {}),
    }];
    sc.dialog.forEach((d, di) => {
      shots.push({
        framing: di % 2 === 0 ? 'medium' : 'close',
        duration: +(estimateSpeech(d.text) + 1.6).toFixed(2),
        focus: d.speaker,
        dialogue: [{ speaker: d.speaker, text: d.text }],
      });
    });
    return { id, setting: sc.setting, time: sc.time, weather: sc.weather, shots };
  });

  return { title, logline, slug, cast, scenes: rawScenes, warnings };
}

export default parseFountain;
