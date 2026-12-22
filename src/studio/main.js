// Lumen Studio — interactive, audio-driven browser preview of a Lumen project (default:
// "The Last Light"). Bundled by lumen/studio/build.js or tools/serve.js into an IIFE.
// Everything on screen is produced live by renderFrame(t) -> pure SVG. No bitmaps.
//
// Configuration comes from `window.__LUMEN__` (injected by the v2 bundle): title, audio
// base URL, master filename, shot titles. Without it the legacy defaults below apply.

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pad = (n, w = 2) => String(n).padStart(w, '0');

function fmtClock(s) {
  s = Math.max(0, s || 0);
  const m = Math.floor(s / 60);
  const sec = s - m * 60;
  return `${pad(m)}:${sec.toFixed(2).padStart(5, '0')}`;
}

const LEGACY_SHOT_TITLES = {
  stormWide:         { name: 'The Dark Tower',        sub: 'Wide establishing shot' },
  lampRoomTalk:      { name: 'The Keeper & Pip',      sub: 'Lamp room dialogue' },
  lampRoomLuma:      { name: 'Luma Awakens',          sub: 'Star-seed finds the lamp' },
  galleryAction:     { name: 'The Climb',             sub: 'Mira & Pip on the gallery' },
  skyReveal:         { name: 'The Sky Opens',         sub: 'Lamp beam & cloud break' },
  whaleEncounter:    { name: 'Astra, the Sky Whale',  sub: 'Whale song & promise' },
  dawnFinale:        { name: 'Dawn & End Card',       sub: 'The promise kept' },
};

// Config is read at boot time, not module-evaluation time: bundlers hoist imported module
// code above the entry's `window.__LUMEN__ = ...` assignment.
let CFG = {};
let SHOT_TITLES = LEGACY_SHOT_TITLES;
let AUDIO_BASE = '../out/audio/';
let MASTER_FILE = 'the_last_light_master.wav';
let PROJECT_SLUG = 'the_last_light';
let PROJECT_TITLE = 'The Last Light';
function applyConfig() {
  CFG = (typeof window !== 'undefined' && window.__LUMEN__) || {};
  SHOT_TITLES = (CFG.shotTitles && Object.keys(CFG.shotTitles).length) ? CFG.shotTitles : LEGACY_SHOT_TITLES;
  AUDIO_BASE = CFG.audioBase || '../out/audio/';
  MASTER_FILE = CFG.masterFile || 'the_last_light_master.wav';
  PROJECT_SLUG = CFG.slug || 'the_last_light';
  PROJECT_TITLE = CFG.title || 'The Last Light';
}

const state = {
  t: 0,
  playing: false,
  rate: 1,
  subs: true,
  muted: false,
  audioMode: true,
  scrubbing: false,
  wasPlaying: false,
  fallbackAnchor: 0,
  fallbackPerf: 0,
  lastFrame: -1,
  renderSerial: 0,
  shotKey: '',
  chapterId: '',
  lastMarkup: '',
  audioLastT: 0,
  audioStallAt: 0,
  ready: false,
};

let rt = null;
let tl = null;
let flat = [];
let cast = {};
let audio = null;
let toastTimer = 0;
let peaks = [];
let peaksLoading = false;
let timelineLayout = { w: 0, h: 0 };

const stage = $('stage');
const loading = $('loading');
const audioEl = $('audio');
audio = audioEl;

// ------------------------------------------------------------------ helpers
function currentChapter(t) {
  return tl.chapters.find((c) => t >= c.start && t < c.end) || tl.chapters[tl.chapters.length - 1];
}
function currentFlatIndex(t) {
  for (let i = 0; i < flat.length; i++) if (t < flat[i].shot.end) return i;
  return flat.length - 1;
}
function castOf(id) {
  const c = cast[id];
  return { name: c?.name || id, color: c?.color || '#ffd166' };
}
function flashToast(msg, ms = 1800) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

// ------------------------------------------------------------------ transport
function syncAudioToState() {
  if (!audio) return;
  try {
    audio.playbackRate = state.rate;
    audio.muted = state.muted;
    if (Math.abs(audio.currentTime - state.t) > 0.04) audio.currentTime = state.t;
  } catch { /* metadata not ready yet */ }
}

function anchorFallback() {
  state.fallbackAnchor = state.t;
  state.fallbackPerf = performance.now();
}

function seek(t, { keepPlaying = true } = {}) {
  state.t = clamp(t, 0, tl.duration - 0.001);
  if (!keepPlaying && state.playing) pausePlayback();
  if (state.playing || state.audioMode) syncAudioToState();
  anchorFallback();
  state.lastFrame = -1;
  drawTransportTime();
  if (state.ready) renderNow(state.t, { force: true });
}

function playPlayback() {
  if (state.playing) return;
  if (state.t >= tl.duration - 0.06) state.t = 0;
  state.playing = true;
  anchorFallback();
  setPlayButton(true);
  if (audio && state.audioMode) {
    try {
      audio.currentTime = state.t;
      audio.playbackRate = state.rate;
      audio.muted = state.muted;
      state.audioLastT = state.t;
      state.audioStallAt = performance.now();
      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          // Headless/blocked media: keep the film moving with a performance.now() clock.
          state.audioMode = false;
          anchorFallback();
        });
      }
    } catch {
      state.audioMode = false;
      anchorFallback();
    }
  } else {
    anchorFallback();
  }
}

function pausePlayback() {
  if (!state.playing) return;
  state.playing = false;
  if (audio) { try { audio.pause(); } catch {} }
  setPlayButton(false);
}

function setPlayButton(playing) {
  $('btnPlay').textContent = playing ? '❚❚' : '▶';
  $('btnPlay').title = playing ? 'Pause (Space)' : 'Play (Space)';
}

function togglePlay() {
  state.playing ? pausePlayback() : playPlayback();
}

function toggleSubs(force) {
  state.subs = force === undefined ? !state.subs : !!force;
  const b = $('btnSubs');
  b.classList.toggle('on', state.subs);
  b.setAttribute('aria-pressed', String(state.subs));
  b.textContent = state.subs ? 'CC Subtitles' : 'CC Off';
  state.lastFrame = -1;
  redrawAtCurrent();
}

function toggleMute(force) {
  state.muted = force === undefined ? !state.muted : !!force;
  if (audio) audio.muted = state.muted;
  const b = $('btnAudio');
  b.classList.toggle('on', !state.muted);
  b.setAttribute('aria-pressed', String(!state.muted));
  b.textContent = state.muted ? '✕ Muted' : '♪ Sound';
}

function setRate(rate) {
  const tNow = state.t;
  state.rate = rate;
  if (audio) { try { audio.playbackRate = rate; } catch {} }
  document.querySelectorAll('#rateSeg button').forEach((b) => b.classList.toggle('active', parseFloat(b.dataset.rate) === rate));
  anchorFallback();
  state.t = tNow;
}

function jumpShot(delta) {
  const i = currentFlatIndex(state.t + 0.0001);
  const next = clamp(i + delta, 0, flat.length - 1);
  seek(flat[next].shot.start);
  checkEnded();
}

function checkEnded() {
  if (state.t >= tl.duration - 0.001) {
    pausePlayback();
    state.t = tl.duration - 0.001;
    state.lastFrame = -1;
    redrawAtCurrent();
  }
}

// ------------------------------------------------------------------ rendering
function drawTransportTime() {
  const c = currentChapter(state.t);
  $('tcNow').textContent = fmtClock(state.t);
  $('cornerTc').textContent = fmtClock(state.t);
  $('cornerLabel').textContent = c?.label || c?.title || '';
  const f = currentFlatIndex(state.t);
  const item = flat[f];
  const meta = SHOT_TITLES[item.shot.kind] || { name: item.shot.kind, sub: '' };
  $('cornerShot').textContent = `${pad(f + 1)} / ${pad(flat.length)} · ${meta.name}`;
  $('playhead').style.left = `${(state.t / tl.duration) * 100}%`;
}

function renderNow(t, { force = false } = {}) {
  const frame = clamp(Math.floor(t * tl.meta.fps + 1e-6), 0, tl.frameCount - 1);
  if (!force && frame === state.lastFrame) {
    drawTransportTime();
    return;
  }
  const t0 = performance.now();
  const svg = rt.renderFrame(t, { subtitles: state.subs });
  state.lastMarkup = svg;
  stage.innerHTML = svg;
  const dt = performance.now() - t0;
  state.lastFrame = frame;
  state.renderSerial++;

  const { scene, shot } = rt.shotAt(t);
  const nodes = stage.querySelectorAll('*').length;
  $('inspFrame').textContent = `#${pad(frame, 4)}`;
  $('inspScene').textContent = scene.title || scene.id;
  $('inspShot').textContent = `${SHOT_TITLES[shot.kind]?.name || shot.kind} · ${shot.id}`;
  $('inspLocal').textContent = `+${(t - shot.start).toFixed(2)}s / ${shot.duration.toFixed(2)}s`;
  $('inspSvg').textContent = `${(svg.length / 1024).toFixed(1)} KB`;
  $('inspNodes').textContent = String(nodes);
  $('inspPerf').textContent = `${dt.toFixed(1)} ms`;

  const shotKey = `${shot.id}@${shot.start.toFixed(3)}`;
  const chapterId = currentChapter(t)?.id;
  if (shotKey !== state.shotKey) {
    state.shotKey = shotKey;
    updateShotUI(t, scene, shot);
  }
  if (chapterId !== state.chapterId) {
    state.chapterId = chapterId;
    updateChapterUI(chapterId);
  }
  updateSpeakingCue(t);
  drawTransportTime();
}

function updateShotUI(t, scene, shot) {
  const c = tl.chapters.find((x) => x.id === scene.id);
  $('hdrScene').textContent = `— ${c?.title || scene.title || scene.id}`;
  const f = currentFlatIndex(t);
  document.querySelectorAll('#shotList .shot').forEach((el) => el.classList.toggle('active', parseInt(el.dataset.index, 10) === f));

  // Dialogue card: every cue belonging to this shot
  const cues = tl.cues.filter((q) => q.start >= shot.start - 0.001 && q.start < shot.end - 0.001);
  const box = $('lines');
  box.innerHTML = '';
  if (!cues.length) {
    box.innerHTML = '<div class="footnote">No dialogue in this shot — music, ambience and sound design carry the scene.</div>';
  } else {
    for (const q of cues) {
      const cc = castOf(q.speaker);
      const row = document.createElement('div');
      row.className = 'line-row';
      row.dataset.cue = q.id;
      const end = q.end ?? q.start + 4;
      row.innerHTML = `<span class="dot" style="color:${cc.color};background:${cc.color}"></span>` +
        `<span class="who" style="color:${cc.color}">${escapeHtml(cc.name)}</span>` +
        `<span class="txt">${escapeHtml(q.text)}</span>` +
        `<span class="tt">${fmtClock(q.start).slice(0, 5)}</span>`;
      row.title = `${cc.name}: ${q.text}  [${q.start.toFixed(2)}s – ${end.toFixed(2)}s]`;
      row.style.cursor = 'pointer';
      row.addEventListener('click', () => seek(q.start));
      box.appendChild(row);
    }
  }
}

function updateChapterUI(id) {
  document.querySelectorAll('#chapters .chip').forEach((el) => el.classList.toggle('active', el.dataset.id === id));
}

function updateSpeakingCue(t) {
  document.querySelectorAll('#lines .line-row').forEach((el) => {
    const q = tl.cues.find((c) => c.id === el.dataset.cue);
    if (!q) return;
    const end = q.end ?? q.start + 4;
    const active = t >= q.start - 0.05 && t <= end + 0.25;
    el.style.opacity = active ? '1' : '0.56';
    el.style.background = active ? 'rgba(255, 213, 138, .06)' : 'transparent';
  });
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

function redrawAtCurrent() {
  if (!state.ready) return;
  renderNow(state.t, { force: true });
}

// ------------------------------------------------------------------ studio chrome
function buildChips() {
  const box = $('chapters');
  box.innerHTML = '';
  tl.chapters.forEach((c, i) => {
    const b = document.createElement('button');
    b.className = 'chip';
    b.dataset.id = c.id;
    b.innerHTML = `<span>${pad(i + 1)}</span> ${escapeHtml(c.title)} <i>${fmtClock(c.start).slice(0, 5)} · ${(c.end - c.start).toFixed(1)}s</i>`;
    b.title = c.label || c.title;
    b.addEventListener('click', () => { seek(c.start); checkEnded(); });
    box.appendChild(b);
  });
}

function buildShotList() {
  const box = $('shotList');
  box.innerHTML = '';
  flat.forEach((item, i) => {
    const meta = SHOT_TITLES[item.shot.kind] || { name: item.shot.kind, sub: item.scene.title };
    const el = document.createElement('div');
    el.className = 'shot';
    el.dataset.index = String(i);
    el.innerHTML = `<div class="num">${i + 1}</div>` +
      `<div><div class="nm">${escapeHtml(meta.name)}</div><div class="sub">${escapeHtml(item.scene.title)} · local 0–${item.shot.duration.toFixed(1)}s</div></div>` +
      `<div class="dur">${fmtClock(item.shot.start).slice(0, 5)}</div>`;
    el.title = `${item.shot.kind} — click to jump`;
    el.addEventListener('click', () => { seek(item.shot.start); checkEnded(); });
    box.appendChild(el);
  });
  $('shotCount').textContent = `${flat.length} shots · ${tl.scenes.length} scenes`;
}

function updateBadges() {
  $('badgeMeta').textContent = `${tl.meta.width}×${tl.meta.height} · ${tl.meta.fps} fps · ${tl.duration.toFixed(1)}s`;
  const total = document.querySelector('.timecode span');
  if (total) total.textContent = ` / ${fmtClock(tl.duration)}`;
}

// ------------------------------------------------------------------ timeline canvas
async function loadWaveform() {
  if (peaks.length || peaksLoading) return;
  peaksLoading = true;
  try {
    const res = await fetch(`${AUDIO_BASE}waveform.json`, { cache: 'no-cache' });
    if (res.ok) {
      const j = await res.json();
      const arr = Array.isArray(j) ? j : j.peaks;
      if (Array.isArray(arr) && arr.length > 16) { peaks = arr; drawTimeline(); return; }
    }
  } catch { /* fall through to decoding audio */ }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const res = await fetch(`${AUDIO_BASE}${MASTER_FILE}`);
    if (!res.ok) return;
    const buf = await res.arrayBuffer();
    const ac = new AC();
    const decoded = await ac.decodeAudioData(buf);
    const N = 2400;
    const out = new Float32Array(N);
    const chs = decoded.numberOfChannels;
    const len = decoded.length;
    const per = Math.max(1, Math.floor(len / N));
    for (let c = 0; c < chs; c++) {
      const data = decoded.getChannelData(c);
      for (let i = 0; i < N; i++) {
        const a = Math.floor(i * len / N);
        const b = Math.min(len, a + per);
        let m = 0;
        for (let k = a; k < b; k += 4) { const v = Math.abs(data[k]); if (v > m) m = v; }
        if (m > out[i]) out[i] = m;
      }
    }
    let mx = 0.0001;
    for (let i = 0; i < N; i++) if (out[i] > mx) mx = out[i];
    peaks = Array.from(out, (v) => Math.min(1, v / mx));
    if (ac.state !== 'running' && ac.close) ac.close().catch(() => {});
    drawTimeline();
  } catch { /* waveform is optional */ }
  finally { peaksLoading = false; }
}

function timelineGeometry() {
  const wrap = $('tlWrap');
  const w = wrap.clientWidth, h = wrap.clientHeight;
  return { w, h };
}

function drawTimeline() {
  const canvas = $('tlCanvas');
  const { w, h } = timelineGeometry();
  if (w < 4 || h < 4 || !tl) return;
  timelineLayout = { w, h };
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const dur = tl.duration;
  const X = (t) => (t / dur) * w;

  // 1) chapter bands + titles
  const bandBottom = 23;
  tl.chapters.forEach((c, i) => {
    const x0 = X(c.start), x1 = X(c.end);
    ctx.fillStyle = i % 2 ? 'rgba(110, 231, 255, .035)' : 'rgba(255, 213, 138, .035)';
    ctx.fillRect(x0, 0, x1 - x0, bandBottom);
    ctx.strokeStyle = 'rgba(148, 177, 224, .22)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(Math.round(x0) + 0.5, 0); ctx.lineTo(Math.round(x0) + 0.5, h); ctx.stroke();
    const label = `${pad(i + 1)}  ${c.title.toUpperCase()}`;
    ctx.font = '700 9.5px Lato, system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(233, 238, 251, .78)';
    ctx.save();
    ctx.beginPath(); ctx.rect(x0 + 6, 0, Math.max(0, x1 - x0 - 10), bandBottom); ctx.clip();
    ctx.fillText(label, x0 + 7, bandBottom / 2 + 0.5);
    ctx.restore();
  });
  ctx.strokeStyle = 'rgba(148, 177, 224, .14)';
  ctx.beginPath(); ctx.moveTo(0, bandBottom + 0.5); ctx.lineTo(w, bandBottom + 0.5); ctx.stroke();

  // 2) dialogue cue lane
  const cueTop = 29, cueH = 21;
  for (const c of tl.cues) {
    const cc = castOf(c.speaker);
    const x0 = X(c.start), x1 = Math.max(X(c.end ?? c.start + 4), x0 + 5);
    const active = state.t >= c.start - 0.05 && state.t <= (c.end ?? c.start + 4) + 0.3;
    ctx.save();
    roundRect(ctx, x0 + 1, cueTop, Math.max(2, x1 - x0 - 2), cueH, 4);
    ctx.fillStyle = hexA(cc.color, active ? 0.42 : 0.20);
    ctx.fill();
    ctx.strokeStyle = hexA(cc.color, active ? 0.95 : 0.62);
    ctx.lineWidth = active ? 1.3 : 1;
    ctx.stroke();
    ctx.fillStyle = cc.color;
    ctx.fillRect(x0 + 1, cueTop + 1, 2.5, cueH - 2);
    const text = (c.subtitle || c.text || '').replace(/\n/g, ' ');
    ctx.font = '600 9.5px Lato, system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = active ? '#ffffff' : 'rgba(233, 238, 251, .82)';
    ctx.beginPath(); ctx.rect(x0 + 4, cueTop, Math.max(0, x1 - x0 - 8), cueH); ctx.clip();
    ctx.fillText(text, x0 + 8, cueTop + cueH / 2 + 0.5);
    ctx.restore();
  }

  // 3) SFX lane: stems + dots
  const sfxY = 59;
  ctx.strokeStyle = 'rgba(110, 231, 255, .18)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, sfxY + 0.5); ctx.lineTo(w, sfxY + 0.5); ctx.stroke();
  const sfx = tl.sfx || [];
  for (const s of sfx) {
    const x = X(s.at);
    const playing = state.t >= s.at && state.t <= s.at + (s.dur || 0.8);
    ctx.strokeStyle = hexA('#6ee7ff', playing ? 0.9 : 0.4);
    ctx.beginPath(); ctx.moveTo(x + 0.5, sfxY - 5); ctx.lineTo(x + 0.5, sfxY + 5); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, sfxY, playing ? 3.2 : 2.3, 0, Math.PI * 2);
    ctx.fillStyle = '#6ee7ff';
    ctx.globalAlpha = playing ? 1 : 0.72;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // 4) waveform lane
  const waveTop = 70, waveBottom = h - 10;
  const mid = (waveTop + waveBottom) / 2;
  const half = Math.max(4, (waveBottom - waveTop) / 2);
  if (peaks.length) {
    const step = 2;
    const n = peaks.length;
    for (let x = 0; x < w; x += step) {
      const i0 = Math.floor((x / w) * n);
      const i1 = Math.min(n, Math.ceil(((x + step) / w) * n));
      let m = 0;
      for (let i = i0; i < i1; i++) if (peaks[i] > m) m = peaks[i];
      const bh = Math.max(0.6, Math.pow(m, 0.82) * half * 0.92);
      const played = x / w <= state.t / dur;
      ctx.fillStyle = played ? 'rgba(255, 213, 138, .55)' : 'rgba(160, 180, 220, .42)';
      ctx.fillRect(x, mid - bh, step - 0.6, bh * 2);
    }
  } else {
    ctx.fillStyle = 'rgba(160, 180, 220, .25)';
    ctx.font = '9px Lato, system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('loading waveform…', 10, mid);
  }
  ctx.strokeStyle = 'rgba(148, 177, 224, .10)';
  ctx.beginPath(); ctx.moveTo(0, mid + 0.5); ctx.lineTo(w, mid + 0.5); ctx.stroke();
}

function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function hexA(hex, a) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '');
  if (!m) return `rgba(255,255,255,${a})`;
  return `rgba(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}, ${a})`;
}

function bindTimeline() {
  const wrap = $('tlWrap');
  const fromEvent = (e) => {
    const r = wrap.getBoundingClientRect();
    return clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1) * tl.duration;
  };
  wrap.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    wrap.setPointerCapture(e.pointerId);
    state.scrubbing = true;
    state.wasPlaying = state.playing;
    if (state.playing) pausePlayback();
    seek(fromEvent(e), { keepPlaying: false });
    drawTimeline();
  });
  wrap.addEventListener('pointermove', (e) => {
    if (!state.scrubbing) return;
    seek(fromEvent(e), { keepPlaying: false });
    drawTimeline();
  });
  const endScrub = (e) => {
    if (!state.scrubbing) return;
    state.scrubbing = false;
    try { wrap.releasePointerCapture(e.pointerId); } catch {}
    if (state.wasPlaying && state.t < tl.duration - 0.08) playPlayback();
  };
  wrap.addEventListener('pointerup', endScrub);
  wrap.addEventListener('pointercancel', endScrub);
}

// ------------------------------------------------------------------ frame exports
function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function savePng() {
  const svg = state.lastMarkup;
  if (!svg) return;
  const tc = fmtClock(state.t).replace(/[:.]/g, '-');
  flashToast('Rendering 1920×1080 PNG…', 1200);
  try {
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.decoding = 'async';
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error('SVG image load failed'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = tl.meta.width; canvas.height = tl.meta.height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#03050c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url);
    const png = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!png) throw new Error('PNG encoding failed');
    const pngName = `${PROJECT_SLUG}_${tc}.png`;
    downloadBlob(png, pngName);
    flashToast(`Saved ${pngName}`);
  } catch (err) {
    flashToast('PNG export failed — try Copy SVG');
  }
}

async function copySvg() {
  const svg = state.lastMarkup;
  if (!svg) return;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(svg);
    } else {
      const ta = document.createElement('textarea');
      ta.value = svg; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    flashToast(`Copied ${(svg.length / 1024).toFixed(1)} KB of SVG markup`);
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = svg; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
      flashToast(`Copied ${(svg.length / 1024).toFixed(1)} KB of SVG markup`);
    } catch { flashToast('Clipboard unavailable'); }
  }
}

// ------------------------------------------------------------------ main loop
let lastLoopNow = 0;
function loop(now) {
  requestAnimationFrame(loop);
  if (!state.ready) return;
  lastLoopNow = now;
  if (state.playing) {
    if (audio && state.audioMode) {
      const at = audio.currentTime;
      if (audio.ended || at >= tl.duration - 0.02) {
        state.t = tl.duration - 0.001;
        pausePlayback();
        renderNow(state.t, { force: true });
        drawTimeline();
        return;
      }
      // If media is blocked or stalled before it ever advances, switch to the silent clock.
      if (at > state.audioLastT + 0.001) {
        state.audioLastT = at;
        state.audioStallAt = now;
      } else if (now - state.audioStallAt > 1600) {
        state.audioMode = false;
        state.t = at;
        anchorFallback();
        flashToast('Audio stalled — switching to the silent clock');
        return;
      }
      state.t = at;
    } else {
      const elapsed = (now - state.fallbackPerf) / 1000;
      state.t = state.fallbackAnchor + elapsed * state.rate;
      if (state.t >= tl.duration - 0.02) {
        state.t = tl.duration - 0.001;
        pausePlayback();
        renderNow(state.t, { force: true });
        drawTimeline();
        return;
      }
    }
    renderNow(state.t);
    drawTimeline();
  }
}

// ------------------------------------------------------------------ boot
async function boot() {
  applyConfig();
  const params = new URLSearchParams(location.search);
  const startT = parseFloat(params.get('t'));
  const subsParam = params.get('subs');
  state.subs = !(subsParam === '0' || subsParam === 'false');

  if (window.LumenRuntime) {
    // v2 bundle: runtime + project + voice manifest were initialised before this script ran
    rt = window.LumenRuntime;
  } else {
    // legacy bundle: main.js fetches the published manifest and calls the injected initRuntime
    let manifest = null;
    try {
      const res = await fetch(`${AUDIO_BASE}voice_manifest.json`, { cache: 'no-cache' });
      if (res.ok) manifest = await res.json();
    } catch { /* voice manifest is optional; animation degrades gracefully */ }
    if (typeof window.__LUMEN_INIT__ !== 'function') throw new Error('Lumen runtime initialiser missing');
    rt = window.__LUMEN_INIT__(manifest);
  }
  tl = rt.tl;
  if (audio && CFG.audioBase) {
    try { audio.src = `${AUDIO_BASE}${MASTER_FILE}`; audio.load(); } catch {}
  }
  if (CFG.title) {
    document.title = `Lumen Studio — ${PROJECT_TITLE}`;
    const ht = document.querySelector('.hdr-title');
    if (ht && $('hdrScene')) ht.childNodes[0].nodeValue = `${PROJECT_TITLE} `;
  }
  cast = tl.cast || {};
  flat = [];
  tl.scenes.forEach((scene, si) => {
    scene.shots.forEach((shot, ki) => flat.push({ scene, shot, si, ki, index: flat.length }));
  });

  buildChips();
  buildShotList();
  updateBadges();
  $('btnSubs').classList.toggle('on', state.subs);
  $('btnSubs').textContent = state.subs ? 'CC Subtitles' : 'CC Off';

  bindTimeline();
  // Transport buttons
  $('btnStart').addEventListener('click', () => { seek(0); checkEnded(); });
  $('btnPrev').addEventListener('click', () => jumpShot(-1));
  $('btnPlay').addEventListener('click', togglePlay);
  $('btnNext').addEventListener('click', () => jumpShot(1));
  document.querySelectorAll('#rateSeg button').forEach((b) => b.addEventListener('click', () => setRate(parseFloat(b.dataset.rate))));
  $('btnSubs').addEventListener('click', () => toggleSubs());
  $('btnAudio').addEventListener('click', () => toggleMute());
  $('btnPng').addEventListener('click', savePng);
  $('btnSvg').addEventListener('click', copySvg);

  // Audio element lifecycle
  if (audio) {
    audio.addEventListener('error', () => {
      state.audioMode = false;
      flashToast('Audio file unavailable — running on the silent clock');
    });
    audio.addEventListener('ended', () => {
      if (!state.playing) return;
      state.t = tl.duration - 0.001;
      pausePlayback();
      renderNow(state.t, { force: true });
    });
  }

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.code === 'Space') { e.preventDefault(); togglePlay(); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const step = e.shiftKey ? 5 : 1;
    switch (e.key) {
      case 'ArrowLeft': e.preventDefault(); seek(state.t - step); checkEnded(); break;
      case 'ArrowRight': e.preventDefault(); seek(state.t + step); checkEnded(); break;
      case '[': e.preventDefault(); jumpShot(-1); break;
      case ']': e.preventDefault(); jumpShot(1); break;
      case 's': case 'S': toggleSubs(); break;
      case 'm': case 'M': toggleMute(); break;
      case 'Home': e.preventDefault(); seek(0); checkEnded(); break;
      case 'End': e.preventDefault(); seek(tl.duration - 0.001); checkEnded(); break;
      default: break;
    }
  });

  // Resize handling
  let resizeRaf = 0;
  const onResize = () => {
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => drawTimeline());
  };
  if (window.ResizeObserver) new ResizeObserver(onResize).observe($('tlWrap'));
  window.addEventListener('resize', onResize);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => drawTimeline()).catch(() => {});

  state.ready = true;
  state.t = Number.isFinite(startT) ? clamp(startT, 0, tl.duration - 0.001) : 0;
  drawTransportTime();
  renderNow(state.t, { force: true });
  state.lastFrame = -1; // first rAF redraws and sizes the canvas after layout settles
  loading.classList.add('hide');
  drawTimeline();
  loadWaveform();

  // small QA / automation surface
  window.__lumenStudio = {
    state, runtime: rt, timeline: tl,
    seek: (t) => { seek(t); checkEnded(); },
    play: playPlayback, pause: pausePlayback,
    toggleSubs, toggleMute, drawTimeline,
    getMarkup: () => state.lastMarkup,
  };
}

function redrawAtCurrentSafe() {
  if (state.ready) redrawAtCurrent();
}

requestAnimationFrame(loop);
// Defer boot to a microtask so the whole bundle (config assignment + runtime init in v2,
// __LUMEN_INIT__ in the legacy bundle) has finished evaluating before the studio starts.
Promise.resolve().then(() => boot()).catch((err) => {
  console.error('[studio] boot failed', err);
  if (loading) loading.textContent = 'Studio failed to load — see console';
  flashToast('Studio failed to load — see console', 5000);
});
