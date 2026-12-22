// Lumen Studio preview server (project-agnostic).
//   /               -> 302 /studio/
//   /studio/*       -> <outDir>/studio/*
//   /audio/*        -> <outDir>/audio/*   (relative ../audio/ from the studio page)
//   /media/*        -> <outDir>/*         (poster, mp4, srt, stills)
// Supports HTTP Range for audio/video, so the browser can seek the master WAV and MP4.
import http from 'http';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { loadProject } from '../core/project.js';
import { buildStudio } from './build.js';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.srt': 'text/plain; charset=utf-8',
  '.vtt': 'text/vtt; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

function parseRange(header, size) {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(header).trim());
  if (!m) return null;
  let start, end;
  if (m[1] === '' && m[2] === '') return null;
  if (m[1] === '') {
    const suffix = parseInt(m[2], 10);
    if (!Number.isFinite(suffix) || suffix <= 0) return { invalid: true };
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = parseInt(m[1], 10);
    end = m[2] === '' ? size - 1 : parseInt(m[2], 10);
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) return { invalid: true };
  end = Math.min(end, size - 1);
  return { start, end };
}

function mapRoute(outDir, pathname) {
  const root = path.resolve(outDir);
  let rel;
  if (pathname === '/' || pathname === '') return { redirect: '/studio/' };
  if (pathname === '/studio' || pathname === '/studio/') return { file: path.join(root, 'studio', 'index.html') };
  if (pathname.startsWith('/studio/')) rel = path.join('studio', ...pathname.slice('/studio/'.length).split('/').filter(Boolean));
  else if (pathname.startsWith('/audio/')) rel = path.join('audio', ...pathname.slice('/audio/'.length).split('/').filter(Boolean));
  else if (pathname.startsWith('/media/')) rel = pathname.slice('/media/'.length).split('/').filter(Boolean).join(path.sep);
  else rel = pathname.slice(1).split('/').filter(Boolean).join(path.sep);
  const file = path.normalize(path.join(root, rel));
  if (!file.startsWith(root + path.sep) && file !== root) return { forbidden: true };
  return { file };
}

export function createProjectServer(state, opts = {}) {
  return http.createServer((req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain' });
        res.end('Method Not Allowed');
        return;
      }
      const u = new URL(req.url, 'http://localhost');
      let pathname;
      try { pathname = decodeURIComponent(u.pathname); } catch { pathname = u.pathname; }
      if (pathname === '/favicon.ico') {
        res.writeHead(204, { 'Cache-Control': 'public, max-age=86400' });
        res.end();
        return;
      }
      const route = mapRoute(state.outDir, pathname);
      if (route.redirect) {
        res.writeHead(302, { Location: route.redirect + u.search });
        res.end();
        return;
      }
      if (route.forbidden) {
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        res.end('Forbidden');
        return;
      }
      let filePath = route.file;
      let stat;
      try { stat = fs.statSync(filePath); } catch {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found: ' + pathname);
        return;
      }
      if (stat.isDirectory()) {
        if (!pathname.endsWith('/')) {
          res.writeHead(302, { Location: pathname + '/' + u.search });
          res.end();
          return;
        }
        filePath = path.join(filePath, 'index.html');
        try { stat = fs.statSync(filePath); } catch {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('No index.html in ' + pathname);
          return;
        }
      }
      const ext = path.extname(filePath).toLowerCase();
      const type = MIME[ext] || 'application/octet-stream';
      const isMedia = ['.wav', '.mp3', '.ogg', '.mp4', '.webm'].includes(ext);
      const headers = {
        'Content-Type': type,
        'Accept-Ranges': 'bytes',
        'Cache-Control': isMedia ? 'public, max-age=3600' : 'no-cache',
        'Cross-Origin-Resource-Policy': 'same-origin',
      };
      const range = parseRange(req.headers.range, stat.size);
      if (range && range.invalid) {
        res.writeHead(416, { ...headers, 'Content-Range': `bytes */${stat.size}` });
        res.end();
        return;
      }
      if (range) {
        const len = range.end - range.start + 1;
        headers['Content-Range'] = `bytes ${range.start}-${range.end}/${stat.size}`;
        headers['Content-Length'] = String(len);
        res.writeHead(206, headers);
        if (req.method === 'HEAD') { res.end(); return; }
        fs.createReadStream(filePath, { start: range.start, end: range.end }).pipe(res);
        return;
      }
      headers['Content-Length'] = String(stat.size);
      res.writeHead(200, headers);
      if (req.method === 'HEAD') { res.end(); return; }
      fs.createReadStream(filePath).pipe(res);
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Server error: ' + err.message);
    }
  });
}

export async function startStudioServer(ref, opts = {}) {
  const loadOpts = opts.outDir ? { outDir: opts.outDir } : {};
  let state = await loadProject(ref, loadOpts);
  if (!opts.noBuild) {
    const t0 = Date.now();
    const r = await buildStudio(state);
    state = await loadProject(ref, loadOpts); // reload voice manifest/timeline if it appeared
    console.log(`[serve] built ${path.relative(state.root, r.outfile)} (${(r.bytes / 1024).toFixed(1)} KB) in ${Date.now() - t0} ms`);
  } else if (!fs.existsSync(state.paths.studioBundle)) {
    const r = await buildStudio(state);
    console.log(`[serve] studio bundle missing; built ${(r.bytes / 1024).toFixed(1)} KB`);
  }
  const port = parseInt(opts.port || process.env.PORT || '4321', 10);
  const host = String(opts.host || '127.0.0.1');
  const server = createProjectServer(state, opts);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, resolve);
  });
  console.log(`[serve] Lumen Studio (${state.project.slug}) → http://${host}:${port}/studio/  (outDir: ${path.relative(state.root, state.outDir) || '.'})`);
  console.log('[serve] press Ctrl+C to stop');
  return server;
}

export function attachShutdown(server) {
  const stop = () => { server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 300).unref(); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
