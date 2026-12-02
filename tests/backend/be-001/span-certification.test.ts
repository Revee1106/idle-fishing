/**
 * BE-002-B B-D01: production certified span classifier regression.
 *
 * Verifies the migrated package-private certifier against:
 *  - the 13 required binary64 boundary vectors (X01/X02) with their frozen
 *    labels;
 *  - the archived 4602-point independent oracle (compare-4602.csv), reused as
 *    a regression set for the production classifier;
 *  - the approved fail-closed budget mapping (UNRESOLVED -> BUDGET_EXHAUSTED).
 *
 * The configuration-entry behaviour of these vectors is covered by the
 * R2-N05/X01/X02 tests in rework02-invariants.test.ts.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { certifySpan, spanRejectionReason, type SpanCertificate } from '../../../packages/game-config/src/span.ts';

const bitsView = new DataView(new ArrayBuffer(8));

function parseIntBigInt(text: string): number {
  bitsView.setBigUint64(0, BigInt('0x' + text));
  return bitsView.getFloat64(0);
}

/** Exact C99/Python 0x1.xxxxp+e hex float -> binary64. */
function parseHexFloat(hex: string): number {
  const match = /^0x([01])\.([0-9a-f]+)p([+-]\d+)$/.exec(hex);
  if (!match) throw new Error('bad hex float ' + hex);
  let m = BigInt('0x' + match[1] + match[2]);
  let e = Number(match[3]) - 4 * match[2].length;
  while (m !== 0n && (m & 1n) === 0n) {
    m >>= 1n;
    e += 1;
  }
  if (m === 0n) return 0;
  const bitLength = m.toString(2).length;
  const binaryExp = bitLength - 1 + e;
  if (binaryExp >= -1022) {
    const significand = m << BigInt(53 - bitLength);
    const pattern = (BigInt(binaryExp + 1023) << 52n) | (significand - (1n << 52n));
    return parseIntBigInt(pattern.toString(16));
  }
  const fraction = m << BigInt(e + 1074);
  return parseIntBigInt(fraction.toString(16));
}

const REQUIRED = [
  { id: 'ISS007-a', n: 2, alphaHex: '0x1.62e42fefa39eep+52', expect: 'ACCEPT' },
  { id: 'ISS007-b', n: 2, alphaHex: '0x1.62e42fefa39efp+52', expect: 'REJECT' },
  { id: 'ISS007-c', n: 2, alphaHex: '0x1.62e42fefa39f0p+52', expect: 'REJECT' },
  { id: 'ISS008-a', n: 11, alphaHex: '0x1.8663f793c46c0p+49', expect: 'ACCEPT' },
  { id: 'ISS008-b', n: 11, alphaHex: '0x1.8663f793c46c8p+49', expect: 'REJECT' },
  { id: 'ISS008-c', n: 11, alphaHex: '0x1.e7fcf578b5870p+49', expect: 'REJECT' },
  { id: 'P019-n2-A', n: 2, alphaHex: '0x1.62e42fefa39efp+52', expect: 'REJECT' },
  { id: 'P019-n2-B', n: 2, alphaHex: '0x1.3521cfb2b78c1p-6', expect: 'REJECT' },
  { id: 'P019-n11-A', n: 11, alphaHex: '0x1.8663f793c46c7p+49', expect: 'REJECT' },
  { id: 'P019-n11-B', n: 11, alphaHex: '0x1.0b5af6308ac3bp-4', expect: 'REJECT' },
  { id: 'P019-n100-A', n: 100, alphaHex: '0x1.495453e6fd4b7p+46', expect: 'REJECT' },
  { id: 'P020-n100-B', n: 100, alphaHex: '0x1.00ba879a53736p-3', expect: 'ACCEPT' },
  { id: 'P019-n1000-A', n: 1000, alphaHex: '0x1.064670d979b6fp+43', expect: 'REJECT' },
] as const;

test('B-D01 required binary64 boundary vectors keep their frozen verdicts', () => {
  for (const vector of REQUIRED) {
    const alpha = parseHexFloat(vector.alphaHex);
    const certificate = certifySpan(1, vector.n, alpha);
    assert.equal(certificate.verdict, vector.expect, `${vector.id} alpha=${alpha}`);
    assert.equal(certificate.n, String(vector.n), vector.id);
  }
});

test('B-D01 stable rejection diagnostics and the fail-closed budget mapping', () => {
  const firstBelow = certifySpan(1, 2, parseHexFloat('0x1.3521cfb2b78c1p-6'));
  assert.equal(firstBelow.verdict, 'REJECT');
  assert.equal(firstBelow.reason, 'FIRST_BELOW');
  assert.equal(spanRejectionReason(firstBelow), 'FIRST_BELOW');

  const lastBelow = certifySpan(1, 2, parseHexFloat('0x1.62e42fefa39efp+52'));
  assert.equal(lastBelow.verdict, 'REJECT');
  assert.equal(lastBelow.reason, 'LAST_BELOW');
  assert.equal(spanRejectionReason(lastBelow), 'LAST_BELOW');

  const accepted = certifySpan(1, 11, 1);
  assert.equal(accepted.verdict, 'ACCEPT');
  assert.equal(spanRejectionReason(accepted), null);

  // Test-only tiny budget: the production budget (128..4096) is fixed, but the
  // mapping from an exhausted budget to the fail-closed diagnostic is
  // contractual and is verified here on an otherwise certifiable span.
  const starved = certifySpan(1, 11, 858477780502744, { startBits: 8, maxBits: 64 });
  assert.equal(starved.verdict, 'UNRESOLVED');
  assert.equal(spanRejectionReason(starved), 'BUDGET_EXHAUSTED');

  // BOTH_BELOW is a defensive combination; the stable external identifiers
  // must both remain present when it occurs.
  assert.equal(
    spanRejectionReason({ verdict: 'REJECT', reason: 'BOTH_BELOW', n: '2', first: null, last: null }),
    'FIRST_BELOW+LAST_BELOW'
  );
});

test('B-D01 degenerate and safe-integer domains stay accepted', () => {
  assert.equal(certifySpan(161, 161, 5e-324).verdict, 'ACCEPT');
  assert.equal(certifySpan(161, 161, 1.7976931348623157e308).verdict, 'ACCEPT');
  assert.equal(certifySpan(1, Number.MAX_SAFE_INTEGER, 1).verdict, 'ACCEPT');
  // Field-level band inversion stays with CFG03_BAND_RANGE: n <= 1 is the
  // degenerate accept, not an OUT_OF_DOMAIN rejection.
  assert.equal(certifySpan(3, 2, 1).verdict, 'ACCEPT');
  assert.equal(certifySpan(3, 3, 1).verdict, 'ACCEPT');
});

test('B-D01 rejects illegal weight endpoints with OUT_OF_DOMAIN (defence in depth)', () => {
  const illegal: Array<[number, number, string]> = [
    [0, 2, 'minG=0'],
    [-1, 2, 'minG<0'],
    [1, 0, 'maxG=0'],
    [1, -5, 'maxG<0'],
    [1.5, 2, 'fractional minG'],
    [1, 2.5, 'fractional maxG'],
    [Number.NaN, 2, 'NaN minG'],
    [1, Number.NaN, 'NaN maxG'],
    [Number.POSITIVE_INFINITY, 2, 'infinite minG'],
    [2 ** 53, 2 ** 53 + 2, 'unsafe minG'],
    [1, 2 ** 53, 'unsafe maxG'],
  ];
  for (const [minG, maxG, label] of illegal) {
    const certificate = certifySpan(minG, maxG, 1);
    assert.equal(certificate.verdict, 'REJECT', label);
    assert.equal(certificate.reason, 'OUT_OF_DOMAIN', label);
    assert.equal(spanRejectionReason(certificate), 'OUT_OF_DOMAIN', label);
  }
  // alpha is irrelevant once the weight domain is illegal.
  assert.equal(certifySpan(0, 0, 1).verdict, 'REJECT');
  // Alpha field errors are a separate defensive rejection.
  assert.equal(certifySpan(1, 2, Number.NaN).reason, 'ALPHA_NOT_POSITIVE_FINITE');
  assert.equal(certifySpan(1, 2, 0).reason, 'ALPHA_NOT_POSITIVE_FINITE');
});

test('B-D01 certified classifier reproduces the archived 4602-point oracle', () => {
  const csv = readFileSync(new URL('./golden/span-oracle-4602.csv', import.meta.url), 'utf8');
  const lines = csv.trim().split(/\r?\n/);
  assert.equal(lines[0], 'idx,n,alpha,kind,exactAccept,certVerdict,certReason,firstMethod,firstBits,lastMethod,lastBits,currentAccept,match');
  const failures: string[] = [];
  let checked = 0;
  for (let index = 1; index < lines.length; index += 1) {
    const columns = lines[index]!.split(',');
    const id = columns[0]!;
    const n = Number(columns[1]);
    const alpha = Number(columns[2]);
    const exactAccept = columns[4] === 'true';
    const certifiedExpect = columns[5] as 'ACCEPT' | 'REJECT' | 'UNRESOLVED';
    const certificate: SpanCertificate = certifySpan(1, n, alpha);
    checked += 1;
    if (certificate.verdict !== certifiedExpect) {
      failures.push(`${id}: n=${n} alpha=${columns[2]} got=${certificate.verdict} want=${certifiedExpect}`);
    }
    if ((certificate.verdict === 'ACCEPT') !== exactAccept) {
      failures.push(`${id}: exactAccept mismatch got=${certificate.verdict}`);
    }
  }
  assert.equal(checked, 4602);
  assert.deepEqual(failures.slice(0, 5), [], `${failures.length} oracle mismatches`);
});
