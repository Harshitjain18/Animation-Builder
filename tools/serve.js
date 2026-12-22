// Lumen Studio dev/preview server: serves the project root so the studio, audio master,
// manifest and waveform are all reachable with the same relative paths used by the film.
// usage: node tools/serve.js [--port 4321] [--host 127.0.0.1] [--no-build]
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as esbuild from 'esbuild';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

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

export async function buildStudioBundle() {
  const outfile = path.join(ROOT, 'studio', 'studio.bundle.js');
  const rtUrl = path.join(ROOT, 'src', 'browser', 'runtime.js').split(path.sep).join('/');
  const mainUrl = path.join(ROOT, 'src', 'studio', 'main.js').split(path.sep).join('/');
  const entry = [
    `import { initRuntime } from ${JSON.stringify(rtUrl)};`,
    `window.__LUMEN_INIT__ = initRuntime;`,
    `import ${JSON.stringify(mainUrl)};`,
  ].join('\n');
  const result = await esbuild.build({
    stdin: { contents: entry, resolveDir: ROOT, loader: 'js', sourcefile: 'lumen-studio-legacy-entry.js' },
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: ['chrome110'],
    minify: false,
    legalComments: 'none',
    outfile,
    metafile: true,
    logLevel: 'silent',
  });
  const bytes = (result.metafile?.outputs?.[path.relative(process.cwd(), outfile)]?.bytes) ?? fs.statSync(outfile).size;
  return { outfile, bytes };
}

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

function createServer() {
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
      if (pathname === '/' || pathname === '') {
        res.writeHead(302, { Location: '/studio/' + u.search });
        res.end();
        return;
      }
      let filePath = path.normalize(path.join(ROOT, pathname));
      if (!filePath.startsWith(ROOT + path.sep) && filePath !== ROOT) {
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        res.end('Forbidden');
        return;
      }
      if (pathname === '/favicon.ico' && !fs.existsSync(filePath)) {
        res.writeHead(204, { 'Cache-Control': 'public, max-age=86400' });
        res.end();
        return;
      }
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
        const idx = path.join(filePath, 'index.html');
        if (!fs.existsSync(idx)) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('No index.html in ' + pathname);
          return;
        }
        filePath = idx;
        stat = fs.statSync(filePath);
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

async function main() {
  const argv = process.argv.slice(2);
  const opt = (name, def) => {
    const i = argv.indexOf('--' + name);
    if (i < 0) return def;
    return argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true;
  };
  const port = parseInt(opt('port', process.env.PORT || '4321'), 10);
  const host = String(opt('host', '127.0.0.1'));
  if (!argv.includes('--no-build')) {
    const t0 = Date.now();
    const { outfile, bytes } = await buildStudioBundle();
    console.log(`[serve] built ${path.relative(ROOT, outfile)} (${(bytes / 1024).toFixed(1)} KB) in ${Date.now() - t0} ms`);
  }
  const server = createServer();
  server.listen(port, host, () => {
    console.log(`[serve] Lumen Studio → http://${host}:${port}/studio/  (root: ${ROOT})`);
    console.log('[serve] press Ctrl+C to stop');
  });
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') console.error(`[serve] port ${port} is already in use — try --port ${port + 1}`);
    else console.error('[serve] error', err);
    process.exit(1);
  });
  const stop = () => { server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 300).unref(); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => { console.error('[serve] fatal', err); process.exit(1); });
}

export { createServer };
