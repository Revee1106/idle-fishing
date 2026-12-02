/**
 * BE-002-B joint curve consistency: game-core and game-config must each run
 * their own real production implementation over the shared golden vectors in
 * tests/fixtures/curve-golden.json and agree bit-for-bit (Object.is), including
 * signed zero, static maxima and failure semantics.
 *
 * The two packages deliberately share no arithmetic code: game-core evaluates
 * lerpCurve from packages/game-core/src/math/numeric.ts, game-config evaluates
 * piecewiseYAtConfig/maxPiecewiseYInRangeConfig from its private curve.ts.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { lerpCurve } from '../../packages/game-core/src/math/index.ts';
import { maxPiecewiseYInRangeConfig, piecewiseYAtConfig } from '../../packages/game-config/src/curve.ts';
import { validateConfig } from '../../packages/game-config/src/index.ts';
import { makePack, mutatePack, rawParsed } from '../backend/be-001/config-fixtures.ts';
import type { GameConfig } from '@idle-fishing/contracts';

interface PointBits {
  xBits: string;
  yBits: string;
}
interface QueryVector {
  id: string;
  points: PointBits[];
  xBits: string;
  frozenExpect: { kind: 'value'; bits: string };
  independentReference: { kind: 'value'; bits: string };
  acceptedLimit: boolean;
  note: string | null;
}
interface RangeVector {
  id: string;
  points: PointBits[];
  minXBits: string;
  maxXBits: string;
  frozenExpect: { kind: 'value'; bits: string };
  acceptedLimit: boolean;
}
interface NonFiniteVector {
  id: string;
  points: PointBits[];
  xBits?: string;
  minXBits?: string;
  maxXBits?: string;
  coreExpect: string | null;
}
interface SignZeroVector {
  id: string;
  points: PointBits[];
  xBits?: string;
  minXBits?: string;
  maxXBits?: string;
  expect: 'minus0' | 'plus0';
}
interface ScanVector {
  id: string;
  points: PointBits[];
  xsBits: string[];
  direction: 'increasing' | 'decreasing' | 'none';
  staticMaxBits: string;
  acceptsBelowReference: boolean;
}
interface CurveGolden {
  schema: string;
  queries: QueryVector[];
  ranges: RangeVector[];
  nonFinite: NonFiniteVector[];
  signZero: SignZeroVector[];
  scans: ScanVector[];
}

const golden = JSON.parse(
  readFileSync(new URL('../fixtures/curve-golden.json', import.meta.url), 'utf8')
) as CurveGolden;

const view = new DataView(new ArrayBuffer(8));
const parseBits = (bits: string): number => {
  view.setBigUint64(0, BigInt('0x' + bits));
  return view.getFloat64(0);
};
const floatBits = (value: number): string => {
  view.setFloat64(0, value);
  return view.getBigUint64(0).toString(16).padStart(16, '0');
};
const toPoints = (points: PointBits[]): Array<{ x: number; y: number }> =>
  points.map((point) => ({ x: parseBits(point.xBits), y: parseBits(point.yBits) }));

function rangeSamples(minX: number, maxX: number, count = 65): number[] {
  const samples: number[] = [];
  const span = maxX - minX;
  for (let index = 0; index < count; index += 1) {
    const t = index / (count - 1);
    const x = Number.isFinite(span) ? minX + span * t : minX * (1 - t) + maxX * t;
    samples.push(x);
  }
  samples[0] = minX;
  samples[count - 1] = maxX;
  return samples;
}

test('both packages reproduce the frozen query goldens bit-for-bit', () => {
  assert.equal(golden.schema, 'curve-golden-v1');
  assert.ok(golden.queries.length >= 62);
  for (const vector of golden.queries) {
    const points = toPoints(vector.points);
    const x = parseBits(vector.xBits);
    const core = lerpCurve({ points }, x);
    const config = piecewiseYAtConfig(points, x);
    assert.equal(floatBits(core), vector.frozenExpect.bits, `core ${vector.id} ${vector.note ?? ''}`);
    assert.equal(config, core, `config ${vector.id} must agree with core`);
    assert.ok(Object.is(config, core), `config ${vector.id} must be Object.is-equal`);
    if (vector.acceptedLimit) {
      assert.ok(Object.is(core, 0), `${vector.id} keeps the accepted anchor +0`);
    }
  }
});

test('signed zero is preserved identically by both packages', () => {
  for (const vector of golden.signZero) {
    if (vector.xBits === undefined) continue;
    const points = toPoints(vector.points);
    const x = parseBits(vector.xBits);
    const expected = vector.expect === 'minus0' ? '8000000000000000' : '0000000000000000';
    const core = lerpCurve({ points }, x);
    const config = piecewiseYAtConfig(points, x);
    assert.equal(floatBits(core), expected, `core ${vector.id}`);
    assert.ok(config !== null && Object.is(config, core), `config ${vector.id} signed zero`);
  }
});

test('failure semantics split correctly: core faults, config returns null, schema rejects non-finite', () => {
  const expand = (bits: string): number =>
    bits === 'INF' ? Number.POSITIVE_INFINITY : bits === '-INF' ? Number.NEGATIVE_INFINITY : parseBits(bits);
  for (const vector of golden.nonFinite) {
    const points = vector.points.map((point) => ({ x: expand(point.xBits), y: expand(point.yBits) }));
    if (vector.xBits !== undefined) {
      assert.throws(
        () => lerpCurve({ points }, expand(vector.xBits!)),
        (error: unknown) => (error as { code?: string }).code === 'INVALID_ARGUMENT',
        `core ${vector.id} must fault`
      );
      assert.equal(piecewiseYAtConfig(points, expand(vector.xBits!)), null, `config ${vector.id} must be null`);
    } else {
      assert.equal(
        maxPiecewiseYInRangeConfig(points, expand(vector.minXBits!), expand(vector.maxXBits!)),
        null,
        `config static max ${vector.id} must be null`
      );
    }
  }

  // Non-finite control points never become valid configuration input.
  const pack = makePack({ experiment: false });
  const config = JSON.parse(JSON.stringify(pack.config)) as GameConfig;
  (config.species['species.carp']!.combat.fightBaseMs.points[1] as { y: number }).y = Number.POSITIVE_INFINITY;
  const result = validateConfig({ format: 'PARSED_PACK', pack: { manifest: pack.manifest, config } }, 'RELEASE');
  assert.equal(result.ok, false);
  const issues = result.ok ? result.data.issues : result.error.issues;
  assert.ok(
    issues.some((issue) => issue.code === 'SCHEMA_TYPE' && issue.path.endsWith('/fightBaseMs/points/1/y')),
    `non-finite curve input must stay a schema error: ${issues.map((issue) => issue.code).join(',')}`
  );
});

test('config static maxima match the frozen goldens and cover runtime samples', () => {
  for (const vector of golden.ranges) {
    const points = toPoints(vector.points);
    const minX = parseBits(vector.minXBits);
    const maxX = parseBits(vector.maxXBits);
    const staticMax = maxPiecewiseYInRangeConfig(points, minX, maxX);
    assert.equal(staticMax === null ? 'null' : floatBits(staticMax), vector.frozenExpect.bits, `static ${vector.id}`);
    for (const x of rangeSamples(minX, maxX)) {
      const config = piecewiseYAtConfig(points, x);
      assert.notEqual(config, null, `${vector.id} runtime sample must be evaluable`);
      assert.ok(config! <= staticMax!, `${vector.id} runtime ${config} exceeds static max ${staticMax} at ${x}`);
      // The core implementation must agree with the configuration twin.
      const core = lerpCurve({ points }, x);
      assert.ok(Object.is(core, config), `${vector.id} core/config disagree at ${x}`);
    }
  }
});

test('monotonic scans agree across packages and stay under the static maximum', () => {
  for (const scan of golden.scans) {
    const points = toPoints(scan.points);
    const values: number[] = [];
    for (const bits of scan.xsBits) {
      const x = parseBits(bits);
      const core = lerpCurve({ points }, x);
      const config = piecewiseYAtConfig(points, x);
      assert.notEqual(config, null, `${scan.id} sample must be evaluable`);
      assert.ok(Object.is(core, config), `${scan.id} core/config disagree at ${x}`);
      values.push(config!);
    }
    for (let index = 1; index < values.length; index += 1) {
      if (scan.direction === 'increasing') {
        assert.ok(values[index]! >= values[index - 1]!, `${scan.id} must be non-decreasing`);
      } else if (scan.direction === 'decreasing') {
        assert.ok(values[index]! <= values[index - 1]!, `${scan.id} must be non-increasing`);
      }
    }
    const staticMax = maxPiecewiseYInRangeConfig(points, parseBits(scan.xsBits[0]!), parseBits(scan.xsBits[scan.xsBits.length - 1]!));
    assert.notEqual(staticMax, null, `${scan.id} static max must evaluate`);
    assert.equal(floatBits(staticMax!), scan.staticMaxBits, `${scan.id} frozen static max`);
    for (const value of values) assert.ok(value <= staticMax!, `${scan.id} sample ${value} exceeds static max ${staticMax}`);
  }
});

test('the configuration entry keeps existing curve field codes for real packs', () => {
  const formal = { experiment: false } as const;
  const valid = validateConfig(
    rawParsed(
      mutatePack((config) => {
        config.species['species.carp']!.combat.fightBaseMs = {
          points: [{ x: 50, y: 5000 }, { x: 120, y: 53000 }, { x: 199, y: 20000 }],
        };
      }, formal)
    ),
    'RELEASE'
  );
  assert.equal(valid.ok, true, (valid.ok ? valid.data.issues : valid.error.issues).map((issue) => issue.code).join(','));

  const negative = validateConfig(
    rawParsed(
      mutatePack((config) => {
        config.species['species.carp']!.combat.fightBaseMs = { points: [{ x: 50, y: -1 }, { x: 199, y: 20000 }] };
      }, formal)
    ),
    'RELEASE'
  );
  assert.equal(negative.ok, false);
  const issues = negative.ok ? negative.data.issues : negative.error.issues;
  assert.ok(
    issues.some((issue) => issue.code === 'CFG04_CURVE_Y' && issue.path === '/config/species/species.carp/combat/fightBaseMs/points/0/y'),
    `expected CFG04_CURVE_Y, got ${issues.map((issue) => `${issue.code}@${issue.path}`).join('; ')}`
  );
});
