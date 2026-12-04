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

const rawText = fs.readFileSync(path.resolve(logFile), 'utf8').replace(/\r\n/g, '\n');
const files = new Map();

// Match multi-line chunks safely (pretty-printed JSON contains newlines)
const markerRe =
  /\[BE002_EXPORT_(BEGIN|CHUNK|END)\|([^\]]+)\]/g;
const markers = [];
for (const m of rawText.matchAll(markerRe)) {
  markers.push({ kind: m[1], meta: m[2], start: m.index, end: m.index + m[0].length });
}

for (let i = 0; i < markers.length; i++) {
  const cur = markers[i];
  if (cur.kind === 'BEGIN') {
    const bm = cur.meta.match(/^([^|]+)\|chars=(\d+)\|bytes=(\d+)\|chunks=(\d+)\|fnv1a=([0-9a-f]{8})$/);
    if (bm) {
      files.set(bm[1], {
        expectedChars: Number(bm[2]),
        expectedBytes: Number(bm[3]),
        expectedChunks: Number(bm[4]),
        expectedFnv1a: bm[5],
        chunks: new Map(),
        ended: false,
      });
    }
  } else if (cur.kind === 'CHUNK') {
    const cm = cur.meta.match(/^([^|]+)\|(\d+)\/(\d+)$/);
    if (cm) {
      const rec = files.get(cm[1]);
      if (rec) {
        const nextStart = i + 1 < markers.length ? markers[i + 1].start : rawText.length;
        // Strip only the trailing newline (and optional DevTools log prefix on the next marker's line)
        let body = rawText.slice(cur.end, nextStart);
        const lastNl = body.lastIndexOf('\n');
        if (lastNl !== -1 && i + 1 < markers.length) {
          body = body.slice(0, lastNl);
        }
        rec.chunks.set(Number(cm[2]), body);
      }
    }
  } else if (cur.kind === 'END') {
    const em = cur.meta.match(/^([^|]+)\|fnv1a=([0-9a-f]{8})$/);
    if (em) {
      const rec = files.get(em[1]);
      if (rec && rec.expectedFnv1a === em[2]) rec.ended = true;
    }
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
