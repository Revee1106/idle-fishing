/**
 * One-shot local LAN evidence collector for BE-002 FINAL-02 real-device acceptance export.
 * Strictly for test-harness evidence collection (NOT a game server or production dependency).
 *
 * Usage:
 *   node tests/frontend/be-002-final/receive-device-evidence.mjs [--host=0.0.0.0] [--port=18902] [--out=<dir>]
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');

const hostArg = process.argv.find((a) => a.startsWith('--host='));
const portArg = process.argv.find((a) => a.startsWith('--port='));
const outArg = process.argv.find((a) => a.startsWith('--out='));

const host = hostArg ? hostArg.slice('--host='.length) : '0.0.0.0';
const port = portArg ? Number(portArg.slice('--port='.length)) : 18902;
const outDir = outArg
  ? path.resolve(repoRoot, outArg.slice('--out='.length))
  : path.join(repoRoot, 'apps/game-client/build/be002-project/device-received');

const ALLOWED_FILES = new Set([
  'runtime-metadata.json',
  'target-raw.json',
  'environment-performance.json',
  'error-log.json',
]);

function fnv1aHex(str) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

fs.mkdirSync(outDir, { recursive: true });

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-BE002-FNV1A');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://127.0.0.1:${port}`);
  if (req.method === 'GET' && url.pathname === '/ping') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, outDir }));
    return;
  }

  if (req.method === 'POST' && url.pathname === '/upload') {
    const fileName = url.searchParams.get('file') || '';
    if (!ALLOWED_FILES.has(fileName)) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: `Disallowed file: ${fileName}` }));
      return;
    }

    const chunks = [];
    let totalBytes = 0;
    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > 5 * 1024 * 1024) {
        res.writeHead(413);
        res.end('Payload too large');
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const buf = Buffer.concat(chunks);
        const text = buf.toString('utf8');
        const expectedFnv = String(req.headers['x-be002-fnv1a'] || '').trim().toLowerCase();
        const actualFnv = fnv1aHex(text);
        if (expectedFnv && expectedFnv !== actualFnv) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: `FNV1A mismatch: expected ${expectedFnv}, got ${actualFnv}` }));
          return;
        }
        JSON.parse(text); // verify valid UTF-8 JSON
        const fullPath = path.join(outDir, fileName);
        fs.writeFileSync(fullPath, text, 'utf8');
        const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
        console.log(`[BE002 Collector] RECEIVED ${fileName} (${buf.length} B, fnv1a=${actualFnv}, sha256=${sha256.slice(0, 16)}...) -> ${fullPath}`);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, file: fileName, bytes: buf.length, fnv1a: actualFnv, sha256 }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: String(err) }));
      }
    });
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ ok: false, error: 'Not found' }));
});

server.listen(port, host, () => {
  console.log(`[BE002 Collector] Listening on http://${host}:${port} -> saving to ${outDir}`);
});
