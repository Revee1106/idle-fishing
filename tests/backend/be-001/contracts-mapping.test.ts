import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const FROZEN = new URL('../../../docs/interfaces/contracts.ts', import.meta.url);
const PACKAGE_SOURCE = new URL('../../../packages/contracts/src/index.ts', import.meta.url);
const PACKAGE_JSON = new URL('../../../packages/contracts/package.json', import.meta.url);

test('CONTRACT-A1 package source is a byte-for-byte mapping of the frozen contract', async () => {
  const [frozen, packaged] = await Promise.all([readFile(FROZEN), readFile(PACKAGE_SOURCE)]);
  assert.ok(frozen.length > 0, 'frozen contract must not be empty');
  assert.deepEqual(
    packaged,
    frozen,
    'packages/contracts/src/index.ts must equal docs/interfaces/contracts.ts byte-for-byte'
  );
});

test('CONTRACT-A2 contract package has no runtime or platform dependency', async () => {
  const text = await readFile(PACKAGE_SOURCE, 'utf8');
  assert.equal(/^\s*import\s/m.test(text), false, 'contracts must not import any module');
  assert.equal(/\brequire\s*\(/.test(text), false, 'contracts must not use require()');
  assert.equal(/\bnode:/.test(text), false, 'contracts must not reference node: builtins');
  assert.equal(/\bwx\s*\./.test(text), false, 'contracts must not reference WeChat APIs');
  assert.equal(/\bcc\s*\./.test(text), false, 'contracts must not reference Cocos APIs');
  assert.equal(/Date\s*\.\s*now|Math\s*\.\s*random/.test(text), false, 'contracts must not read clocks or randomness');
});

test('CONTRACT-A3 package metadata exposes one sealed type entry', async () => {
  const meta = JSON.parse(await readFile(PACKAGE_JSON, 'utf8')) as {
    name: string;
    type: string;
    types: string;
    exports: Record<string, { types: string; import: string }>;
  };
  assert.equal(meta.name, '@idle-fishing/contracts');
  assert.equal(meta.type, 'module');
  assert.equal(meta.types, './dist/index.d.ts');
  assert.deepEqual(Object.keys(meta.exports), ['.']);
  assert.equal(meta.exports['.']!.types, './dist/index.d.ts');
  assert.equal(meta.exports['.']!.import, './dist/index.js');
});
