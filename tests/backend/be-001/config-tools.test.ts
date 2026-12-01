import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  canonicalStringify,
  deepFreeze,
  isNat,
  isSigned,
  isValidId,
  parseStrictJson,
  sha256HexFromBytes,
  sha256HexUtf8,
  sortIssues,
  utf8Bytes,
} from '../../../packages/game-config/src/index.ts';

test('TOOL-01 SHA-256 matches published vectors and node:crypto', () => {
  assert.equal(sha256HexUtf8(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(sha256HexUtf8('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  for (const sample of ['idle-fishing', '黄金鲤鱼', 'line1\nline2\tend', '']) {
    const expected = createHash('sha256').update(sample, 'utf8').digest('hex');
    assert.equal(sha256HexUtf8(sample), expected, sample);
    assert.equal(sha256HexFromBytes(utf8Bytes(sample)), expected, sample);
  }
});

test('TOOL-02 canonical JSON sorts keys by UTF-16 and keeps array order', () => {
  assert.equal(canonicalStringify({ b: 1, a: [2, { d: 1, c: 2 }] }), '{"a":[2,{"c":2,"d":1}],"b":1}');
  const astral = '\ud800\udc00';
  const bmpHigh = '\ue000';
  assert.equal(canonicalStringify({ [bmpHigh]: 1, [astral]: 2 }), `{"${astral}":2,"${bmpHigh}":1}`);
  assert.equal(canonicalStringify(['b', 'a']), '["b","a"]');
  assert.throws(() => canonicalStringify({ x: Number.MAX_SAFE_INTEGER + 1 }), /Nat/);
  assert.throws(() => canonicalStringify({ x: Number.NaN }), /finite/);
  assert.throws(() => canonicalStringify({ x: -0 }), /negative zero/);
  assert.throws(() => canonicalStringify({ x: undefined }), /undefined/);
  assert.throws(() => canonicalStringify(JSON.parse('{"__proto__":1}')), /forbidden key/);
});

test('TOOL-03 UTF-8 byte lengths for ASCII, CJK and emoji', () => {
  assert.equal(utf8Bytes('abc').length, 3);
  assert.equal(utf8Bytes('鱼').length, 3);
  assert.equal(utf8Bytes('🐟').length, 4);
  assert.throws(() => utf8Bytes('\ud800'), /lone high surrogate/);
});

test('TOOL-04 strict JSON parser rejects duplicate keys before building objects', () => {
  const dup = parseStrictJson('{"a":{"x":1,"x":2}}', '/configJson');
  assert.equal(dup.ok, false);
  if (dup.ok) return;
  assert.equal(dup.issues.length, 1);
  assert.equal(dup.issues[0]!.code, 'JSON_DUPLICATE_KEY');
  assert.equal(dup.issues[0]!.path, '/configJson/a/x');

  const ok = parseStrictJson('{"a":{"x":1},"b":[true,null,"s",1.5]}', '/configJson');
  assert.equal(ok.ok, true);
  const bad = parseStrictJson('{"a":1,}', '/configJson');
  assert.equal(bad.ok, false);
});

test('TOOL-05 ID, Nat and Signed guards reject non-canonical forms', () => {
  assert.equal(isValidId('region.pond'), true);
  assert.equal(isValidId('__proto__'), true, 'pattern matches; forbidden-key checks are separate');
  assert.equal(isValidId('bad key'), false);
  assert.equal(isNat('0'), true);
  assert.equal(isNat('01'), false);
  assert.equal(isNat('-1'), false);
  assert.equal(isSigned('-1'), true);
  assert.equal(isSigned('-0'), false);
  assert.equal(isSigned('+1'), false);
  assert.equal(isSigned('007'), false);
});

test('TOOL-06 issue sorting is stable by path then code; deepFreeze is recursive', () => {
  const sorted = sortIssues([
    { path: '/b', code: 'Z', message: '', severity: 'ERROR' },
    { path: '/a', code: 'B', message: '', severity: 'ERROR' },
    { path: '/a', code: 'A', message: '', severity: 'ERROR' },
  ]);
  assert.deepEqual(sorted.map((issue) => `${issue.path}:${issue.code}`), ['/a:A', '/a:B', '/b:Z']);

  const frozen = deepFreeze({ a: { b: [1, 2] } });
  assert.equal(Object.isFrozen(frozen), true);
  assert.equal(Object.isFrozen(frozen.a), true);
  assert.equal(Object.isFrozen(frozen.a.b), true);
});
