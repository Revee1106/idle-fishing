/**
 * Convert the game-application ESM output to Cocos assets.
 *
 * Relative specifiers become `.mjs`; the two runtime workspace dependencies
 * are rewritten to the sibling Cocos artifacts so Cocos never sees a bare
 * package specifier. This is the same verified rename strategy as game-core
 * and does not imply WeChat real-device validation.
 */
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const DIST = new URL('../dist/', import.meta.url);
const COCOS = new URL('cocos/', DIST);

const RELATIVE_SPECIFIER = /(from\s*["']|import\s*\(\s*["'])(\.{1,2}\/[^"']+)\.js(["'])/g;
const REMAINING_JS_SPECIFIER = /(?:from\s*["']|import\s*\(\s*["'])\.{1,2}\/[^"']+\.js["']/;
const DECLARATION_SPECIFIER = /(from\s*["']|import\s*\(\s*["'])(\.{1,2}\/[^"']+)\.(?:ts|js)(["'])/g;
const REMAINING_TS_SPECIFIER = /(?:from\s*["']|import\s*\(\s*["'])\.{1,2}\/[^"']+\.ts["']/;

const BARE_REWRITES = [
  ['@idle-fishing/game-core/engine', '../../../game-core/dist/cocos/engine/index.mjs'],
  ['@idle-fishing/game-core/models', '../../../game-core/dist/cocos/models/index.mjs'],
  ['@idle-fishing/game-core/environment', '../../../game-core/dist/cocos/environment/index.mjs'],
  ['@idle-fishing/game-core/math', '../../../game-core/dist/cocos/math/index.mjs'],
  ['@idle-fishing/game-core/faults', '../../../game-core/dist/cocos/faults.mjs'],
  ['@idle-fishing/game-config', '../../../game-config/dist/cocos/index.mjs'],
];

function rewriteBare(text) {
  let result = text;
  for (const [bare, target] of BARE_REWRITES) {
    result = result.split(`from '${bare}'`).join(`from '${target}'`);
    result = result.split(`from "${bare}"`).join(`from "${target}"`);
  }
  return result;
}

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
  let converted = text.replace(RELATIVE_SPECIFIER, '$1$2.mjs$3');
  converted = rewriteBare(converted);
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
