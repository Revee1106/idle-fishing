/**
 * Convert the tsc spike and formal environment ESM outputs to Cocos assets.
 *
 * Cocos Creator 3.8 asset-db treats plain .js assets as CommonJS, which breaks
 * ESM files using import/export. Renaming to .mjs and rewriting relative
 * specifiers was verified against Cocos Creator 3.8.8 web-mobile (see
 * reports/backend/BE-000/SHARED_MODULE_HANDOFF.md). This does not imply
 * WeChat real-device or other platform support.
 */
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const DIST = new URL('../dist/', import.meta.url);
const COCOS = new URL('cocos/', DIST);

const RELATIVE_SPECIFIER = /(from\s*["']|import\s*\(\s*["'])(\.{1,2}\/[^"']+)\.js(["'])/g;
const REMAINING_JS_SPECIFIER = /(?:from\s*["']|import\s*\(\s*["'])\.{1,2}\/[^"']+\.js["']/;
const DECLARATION_SPECIFIER = /(from\s*["']|import\s*\(\s*["'])(\.{1,2}\/[^"']+)\.(?:ts|js)(["'])/g;
const REMAINING_TS_SPECIFIER = /(?:from\s*["']|import\s*\(\s*["'])\.{1,2}\/[^"']+\.ts["']/;

async function emit(directory, selected) {
  const source = new URL(directory, DIST);
  const output = new URL(directory, COCOS);
  await mkdir(output, { recursive: true });
  const names = selected ?? await readdir(source);
  let emitted = 0;
  let declarations = 0;
  for (const name of names) {
    if (name.endsWith('.d.ts')) {
      const text = await readFile(new URL(name, source), 'utf8');
      const outName = name.replace(/\.d\.ts$/, '.d.mts');
      const converted = text.replace(DECLARATION_SPECIFIER, '$1$2.mjs$3');
      if (REMAINING_TS_SPECIFIER.test(converted)) {
        throw new Error(`unconverted relative .ts specifier remains in ${outName}`);
      }
      await writeFile(new URL(outName, output), converted, 'utf8');
      declarations += 1;
      continue;
    }
    if (!name.endsWith('.js')) continue;
    const text = await readFile(new URL(name, source), 'utf8');
    const outName = name.slice(0, -3) + '.mjs';
    const converted = text.replace(RELATIVE_SPECIFIER, '$1$2.mjs$3');
    if (REMAINING_JS_SPECIFIER.test(converted)) {
      throw new Error(`unconverted relative .js specifier remains in ${outName}`);
    }
    if (/\brequire\s*\(|\bmodule\.exports\b/.test(converted)) {
      throw new Error(`CJS syntax found in ${outName}`);
    }
    await writeFile(new URL(outName, output), converted, 'utf8');
    emitted += 1;
  }

  if (emitted === 0 || emitted !== declarations) {
    throw new Error(`missing JS or declaration artifacts in ${fileURLToPath(source)}; run "npm run build" first`);
  }
  console.log(`cocos artifacts: ${emitted} .mjs + ${declarations} .d.mts -> ${fileURLToPath(output)}`);
}

await rm(new URL('spike/', COCOS), { recursive: true, force: true });
await emit('spike/');
await emit('environment/');
await emit('random/', ['random-api.js', 'random-api.d.ts', 'streams.js', 'streams.d.ts',
  'xoshiro.js', 'xoshiro.d.ts', 'utf8.js', 'utf8.d.ts']);
await emit('math/', ['draw.js', 'draw.d.ts']);
await emit('./', ['faults.js', 'faults.d.ts']);
