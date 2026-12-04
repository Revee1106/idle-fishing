/**
 * Convert the game-config ESM output to Cocos assets (same verified rename
 * strategy as game-core). Type-only contract imports disappear in emit.
 */
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const DIST = new URL('../dist/', import.meta.url);
const COCOS = new URL('cocos/', DIST);

const RELATIVE_SPECIFIER = /(from\s*["']|import\s*\(\s*["'])(\.{1,2}\/[^"']+)\.js(["'])/g;
const REMAINING_JS_SPECIFIER = /(?:from\s*["']|import\s*\(\s*["'])\.{1,2}\/[^"']+\.js["']/;
const DECLARATION_SPECIFIER = /(from\s*["']|import\s*\(\s*["'])(\.{1,2}\/[^"']+)\.(?:ts|js)(["'])/g;
const REMAINING_TS_SPECIFIER = /(?:from\s*["']|import\s*\(\s*["'])\.{1,2}\/[^"']+\.ts["']/;

async function emit(name) {
  if (name.endsWith('.d.ts')) {
    const text = await readFile(new URL(name, DIST), 'utf8');
    const outName = name.replace(/\.d\.ts$/, '.d.mts');
    const converted = text.replace(DECLARATION_SPECIFIER, '$1$2.mjs$3');
    if (REMAINING_TS_SPECIFIER.test(converted)) {
      throw new Error(`unconverted relative .ts specifier remains in ${outName}`);
    }
    await writeFile(new URL(outName, COCOS), converted, 'utf8');
    return 'declaration';
  }
  if (!name.endsWith('.js')) return 'skip';
  const text = await readFile(new URL(name, DIST), 'utf8');
  const outName = name.slice(0, -3) + '.mjs';
  const converted = text.replace(RELATIVE_SPECIFIER, '$1$2.mjs$3');
  if (REMAINING_JS_SPECIFIER.test(converted)) {
    throw new Error(`unconverted relative .js specifier remains in ${outName}`);
  }
  if (/(?:from\s*["']|import\s*\(\s*["'])@idle-fishing\//.test(converted)) {
    throw new Error(`bare workspace specifier remains in ${outName}`);
  }
  if (/\brequire\s*\(|\bmodule\.exports\b/.test(converted)) {
    throw new Error(`CJS syntax found in ${outName}`);
  }
  await writeFile(new URL(outName, COCOS), converted, 'utf8');
  return 'module';
}

await rm(COCOS, { recursive: true, force: true });
await mkdir(COCOS, { recursive: true });
const names = await readdir(DIST);
let modules = 0;
let declarations = 0;
for (const name of names) {
  const kind = await emit(name);
  if (kind === 'module') modules += 1;
  if (kind === 'declaration') declarations += 1;
}
if (modules === 0 || modules !== declarations) {
  throw new Error(`missing JS or declaration artifacts in ${fileURLToPath(DIST)}; run "npm run build" first`);
}
console.log(`cocos artifacts: ${modules} .mjs + ${declarations} .d.mts -> ${fileURLToPath(COCOS)}`);
