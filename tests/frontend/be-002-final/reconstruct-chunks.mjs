/**
 * Utility to reconstruct and verify chunked console dumps produced by Be002AcceptanceEntry
 * ([BE002_EXPORT_BEGIN|...] / [BE002_EXPORT_CHUNK|...] / [BE002_EXPORT_END|...]).
 * Usage:
 *   node tests/frontend/be-002-final/reconstruct-chunks.mjs <console-dump.log> <output-dir>
 */
import fs from 'node:fs';
import path from 'node:path';

function fnv1aHex(str) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

const [logFile, outDir] = process.argv.slice(2);
if (!logFile || !outDir) {
  console.error('Usage: node reconstruct-chunks.mjs <console-dump.log> <output-dir>');
  process.exit(2);
}

const lines = fs.readFileSync(path.resolve(logFile), 'utf8').split(/\r?\n/);
const files = new Map();

for (const line of lines) {
  const begin = line.match(/\[BE002_EXPORT_BEGIN\|([^|]+)\|chars=(\d+)\|bytes=(\d+)\|chunks=(\d+)\|fnv1a=([0-9a-f]{8})\]/);
  if (begin) {
    files.set(begin[1], {
      expectedChars: Number(begin[2]),
      expectedBytes: Number(begin[3]),
      expectedChunks: Number(begin[4]),
      expectedFnv1a: begin[5],
      chunks: new Map(),
      ended: false,
    });
    continue;
  }
  const chunk = line.match(/\[BE002_EXPORT_CHUNK\|([^|]+)\|(\d+)\/(\d+)\](.*)$/);
  if (chunk) {
    const rec = files.get(chunk[1]);
    if (rec) rec.chunks.set(Number(chunk[2]), chunk[4]);
    continue;
  }
  const end = line.match(/\[BE002_EXPORT_END\|([^|]+)\|fnv1a=([0-9a-f]{8})\]/);
  if (end) {
    const rec = files.get(end[1]);
    if (rec && rec.expectedFnv1a === end[2]) rec.ended = true;
  }
}

fs.mkdirSync(path.resolve(outDir), { recursive: true });
let ok = true;
for (const [name, rec] of files.entries()) {
  if (!rec.ended || rec.chunks.size !== rec.expectedChunks) {
    console.error(`[Reconstruct] FAIL ${name}: ended=${rec.ended}, chunks=${rec.chunks.size}/${rec.expectedChunks}`);
    ok = false;
    continue;
  }
  let full = '';
  for (let i = 1; i <= rec.expectedChunks; i++) {
    if (!rec.chunks.has(i)) {
      console.error(`[Reconstruct] FAIL ${name}: missing chunk ${i}`);
      ok = false;
      break;
    }
    full += rec.chunks.get(i);
  }
  const actualFnv = fnv1aHex(full);
  const actualBytes = Buffer.byteLength(full, 'utf8');
  if (full.length !== rec.expectedChars || actualBytes !== rec.expectedBytes || actualFnv !== rec.expectedFnv1a) {
    console.error(
      `[Reconstruct] FAIL ${name}: checksum/length mismatch chars=${full.length}/${rec.expectedChars} bytes=${actualBytes}/${rec.expectedBytes} fnv1a=${actualFnv}/${rec.expectedFnv1a}`
    );
    ok = false;
    continue;
  }
  JSON.parse(full); // validate UTF-8 JSON integrity
  const dst = path.join(path.resolve(outDir), name);
  fs.writeFileSync(dst, full, 'utf8');
  console.log(`[Reconstruct] OK ${name} (${actualBytes} UTF-8 bytes, fnv1a=${actualFnv}) -> ${dst}`);
}

process.exit(ok && files.size > 0 ? 0 : 1);
