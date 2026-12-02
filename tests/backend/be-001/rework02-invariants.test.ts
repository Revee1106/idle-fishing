import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Condition, ConfigRawInput, ConfigValidation, GameConfig } from '@idle-fishing/contracts';
import { cloneJson, makePack, mutatePack, rawParsed } from './config-fixtures.ts';
import {
  ConfigVersionResolver,
  inspectConfig,
  pointer,
  validateConfig,
  validateConfigForTesting,
} from '../../../packages/game-config/src/index.ts';

const FORMAL = { experiment: false } as const;

function all(): Condition {
  return { type: 'ALL', children: [] };
}

function run(mutator: (config: GameConfig) => void): ConfigValidation {
  return validateConfig(rawParsed(mutatePack(mutator, FORMAL)), 'RELEASE');
}

function issuesOf(result: ConfigValidation): readonly { path: string; code: string; severity: string; message: string }[] {
  return result.ok ? result.data.issues : result.error.issues;
}

function has(result: ConfigValidation, code: string, path?: string): boolean {
  return issuesOf(result).some((issue) => issue.code === code && (path === undefined || issue.path === path));
}

function expectError(result: ConfigValidation, code: string, path?: string): void {
  const issues = issuesOf(result);
  assert.equal(result.ok, false, `expected ${code}, got success`);
  assert.ok(
    issues.some((issue) => issue.code === code && (path === undefined || issue.path === path)),
    `expected ${code}${path === undefined ? '' : `@${path}`}, got ${issues.map((issue) => `${issue.code}@${issue.path}`).join('; ')}`
  );
}

function errorCodes(result: ConfigValidation): string[] {
  return issuesOf(result).filter((issue) => issue.severity === 'ERROR').map((issue) => issue.code);
}

function defineOwn(target: object, key: string, value: unknown): void {
  Object.defineProperty(target, key, { value, enumerable: true, configurable: true, writable: true });
}

type EnvironmentEvent = Extract<GameConfig['events'][string], { category: 'ENVIRONMENT' }>;

function environmentEvent(config: GameConfig): EnvironmentEvent {
  return config.events['event.env'] as EnvironmentEvent;
}

function nullProtoClone(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(nullProtoClone);
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
    for (const key of Object.keys(value)) out[key] = nullProtoClone((value as Record<string, unknown>)[key]);
    return out;
  }
  return value;
}

// ---------------------------------------------------------------------------
// R2-N01 / D01: registered snapshots cannot be replaced through any wrapper.
// ---------------------------------------------------------------------------
test('R2-N01 first and idempotent registration wrappers are deeply frozen and cannot change current()', () => {
  const a = makePack({ experiment: false, configVersion: 'cfg.a' });
  const b = makePack({ experiment: false, configVersion: 'cfg.b' });
  const resolver = new ConfigVersionResolver('RELEASE');
  const first = resolver.register(a);
  assert.equal(first.ok, true);
  if (!first.ok) return;
  assert.equal(Object.isFrozen(first.data), true);
  assert.equal(Object.isFrozen(first.data.manifest), true);
  assert.equal(Object.isFrozen(first.data.config), true);
  assert.equal(Object.isFrozen((first.data as unknown as { issues: unknown }).issues), true);
  assert.equal(resolver.activate(a.manifest.version).ok, true);
  const before = resolver.current().version.configVersion;

  assert.throws(() => { (first.data as { config: unknown }).config = b.config; }, TypeError);
  assert.throws(() => { (first.data as { manifest: unknown }).manifest = b.manifest; }, TypeError);
  assert.throws(() => { (first.data as unknown as { issues: unknown }).issues = []; }, TypeError);
  assert.throws(() => { (first.data.config.economy as { minSaleGold: string }).minSaleGold = '999'; }, TypeError);

  const second = resolver.register(a);
  assert.equal(second.ok, true);
  if (!second.ok) return;
  assert.equal(Object.isFrozen(second.data), true);
  assert.throws(() => { (second.data as { config: unknown }).config = b.config; }, TypeError);

  assert.equal(resolver.current().version.configVersion, before);
  assert.equal(resolver.get(a.manifest.version)!.version.configVersion, 'cfg.a');
  assert.equal(resolver.getManifest()!.contentHash, a.manifest.contentHash);
  assert.equal(resolver.get(b.manifest.version), undefined);
  assert.equal(resolver.activate(b.manifest.version).ok, false);
  assert.equal(resolver.current().version.configVersion, before);
});

test('R2-N01 caller input, failed registration and explicit activation stay isolated', () => {
  const a = makePack({ experiment: false, configVersion: 'cfg.a' });
  const b = makePack({ experiment: false, configVersion: 'cfg.b' });
  const resolver = new ConfigVersionResolver('RELEASE');
  assert.equal(resolver.register(a).ok, true);
  assert.equal(resolver.activate(a.manifest.version).ok, true);
  assert.equal(resolver.register(b).ok, true, 'another legal history pack may be registered without activation');
  assert.equal(resolver.current().version.configVersion, 'cfg.a');

  a.config.economy.minSaleGold = '77';
  assert.equal(resolver.current().economy.minSaleGold, '1', 'caller input is not retained');

  const forged = cloneJson(b);
  forged.config.initial.rodId = 'rod.missing';
  const size = resolver.size();
  assert.equal(resolver.register(forged as unknown as never).ok, false);
  assert.equal(resolver.size(), size);
  assert.equal(resolver.current().version.configVersion, 'cfg.a');

  assert.equal(resolver.get(a.manifest.version)!.version.configVersion, 'cfg.a');
  assert.equal(resolver.get(b.manifest.version)!.version.configVersion, 'cfg.b');
  assert.equal(resolver.activate(b.manifest.version).ok, true);
  assert.equal(resolver.current().version.configVersion, 'cfg.b');
  assert.equal(resolver.get(a.manifest.version)!.version.configVersion, 'cfg.a');
});

test('R2-N01 validateConfig returns a frozen complete wrapper', () => {
  const result = validateConfig(rawParsed(makePack(FORMAL)), 'RELEASE');
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(Object.isFrozen(result.data), true);
  assert.throws(() => { (result.data as { config: unknown }).config = makePack(FORMAL).config; }, TypeError);
});

// ---------------------------------------------------------------------------
// R2-N02 / D05: Schema declarations and input own properties.
// ---------------------------------------------------------------------------
test('R2-N02 inherited property names are unknown fields on fixed objects', () => {
  for (const name of ['toLocaleString', 'toString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf', 'propertyIsEnumerable']) {
    const result = run((config) => {
      (config.initial as unknown as Record<string, unknown>)[name] = 'label';
    });
    expectError(result, 'SCHEMA_UNKNOWN_FIELD', `/config/initial/${name}`);
  }
});

test('R2-N02 dangerous fixed-object keys are rejected', () => {
  for (const name of ['__proto__', 'constructor', 'prototype']) {
    const pack = makePack(FORMAL);
    const config = cloneJson(pack.config);
    defineOwn(config.initial, name, 'label');
    const result = validateConfig({ format: 'PARSED_PACK', pack: { manifest: pack.manifest, config } }, 'RELEASE');
    assert.equal(result.ok, false, name);
    assert.ok(
      has(result, 'FORBIDDEN_KEY', `/config/initial/${name}`) || has(result, 'SCHEMA_UNKNOWN_FIELD', `/config/initial/${name}`),
      name
    );
  }
});

test('R2-N02 required fields are checked on input own properties only', () => {
  const result = run((config) => {
    delete (config.initial as unknown as Record<string, unknown>)['gold'];
  });
  expectError(result, 'SCHEMA_REQUIRED', '/config/initial/gold');

  const pack = makePack(FORMAL);
  const nullProto = nullProtoClone(pack.config) as Record<string, unknown>;
  delete (nullProto['initial'] as Record<string, unknown>)['gold'];
  const nullResult = validateConfig(
    { format: 'PARSED_PACK', pack: { manifest: pack.manifest, config: nullProto as unknown as GameConfig } },
    'RELEASE'
  );
  expectError(nullResult, 'SCHEMA_REQUIRED', '/config/initial/gold');
});

test('R2-N02 dictionary keys keep their own-property semantics, including safe inherited names', () => {
  const safeNames = ['toLocaleString', 'toString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf', 'propertyIsEnumerable'];
  const result = run((config) => {
    for (const name of safeNames) {
      config.cosmetics[name] = { id: name, kind: 'TITLE', nameKey: 'name.cosmetic' };
    }
  });
  assert.equal(result.ok, true, `safe dictionary keys rejected: ${errorCodes(result).join(',')}`);

  const pack = makePack(FORMAL);
  const config = cloneJson(pack.config);
  defineOwn(config.cosmetics, '__proto__', { id: '__proto__', kind: 'TITLE', nameKey: 'name.cosmetic' });
  defineOwn(config.cosmetics, 'constructor', { id: 'constructor', kind: 'TITLE', nameKey: 'name.cosmetic' });
  defineOwn(config.cosmetics, 'prototype', { id: 'prototype', kind: 'TITLE', nameKey: 'name.cosmetic' });
  defineOwn(config.cosmetics, 'a~/b', { id: 'a~/b', kind: 'TITLE', nameKey: 'name.cosmetic' });
  const bad = validateConfig({ format: 'PARSED_PACK', pack: { manifest: pack.manifest, config } }, 'RELEASE');
  assert.equal(bad.ok, false);
  assert.ok(has(bad, 'FORBIDDEN_KEY', '/config/cosmetics/__proto__'));
  assert.ok(has(bad, 'FORBIDDEN_KEY', '/config/cosmetics/constructor'));
  assert.ok(has(bad, 'FORBIDDEN_KEY', '/config/cosmetics/prototype'));
  assert.ok(has(bad, 'ID_INVALID', '/config/cosmetics/a~0~1b'));
});

test('R2-N02 null-prototype configuration keeps the same schema semantics', () => {
  const pack = makePack(FORMAL);
  const config = nullProtoClone(pack.config);
  const result = validateConfig(
    { format: 'PARSED_PACK', pack: { manifest: pack.manifest, config: config as GameConfig } },
    'RELEASE'
  );
  assert.equal(result.ok, true, errorCodes(result).join(','));
});

// ---------------------------------------------------------------------------
// R2-N03 / D07: initial facts.
// ---------------------------------------------------------------------------
test('R2-N03 initial selection is not a discovery', () => {
  const rejected = run((config) => {
    config.rods['rod.basic']!.useCondition = { type: 'POSITION_DISCOVERED', id: config.initial.positionId };
  });
  expectError(rejected, 'CFG02_INITIAL_CONDITION', '/config/rods/rod.basic/useCondition');

  const current = run((config) => {
    config.rods['rod.basic']!.useCondition = { type: 'REGION_UNLOCKED', id: config.initial.regionId };
  });
  assert.equal(current.ok, true, errorCodes(current).join(','));

  const emptyAny = run((config) => {
    config.regions['region.pond']!.unlockCondition = { type: 'ANY', children: [] };
  });
  expectError(emptyAny, 'CFG02_INITIAL_CONDITION', '/config/regions/region.pond/unlockCondition');

  const notEmptyAll = run((config) => {
    config.regions['region.pond']!.unlockCondition = { type: 'NOT', child: all() };
  });
  expectError(notEmptyAll, 'CFG02_INITIAL_CONDITION', '/config/regions/region.pond/unlockCondition');

  const notEmptyAny = run((config) => {
    config.regions['region.pond']!.unlockCondition = {
      type: 'NOT',
      child: { type: 'ANY', children: [] },
    };
  });
  assert.equal(notEmptyAny.ok, true, errorCodes(notEmptyAny).join(','));
});

test('R2-N03 every initial fact leaf matches the documented initialization', () => {
  const result = run((config) => {
    config.populations['population.pond.carp']!.eligibility = {
      type: 'ALL',
      children: [
        { type: 'LEVEL', min: '1' },
        { type: 'REGION_UNLOCKED', id: config.initial.regionId },
        { type: 'EQUIPMENT_OWNED', id: config.initial.rodId },
        { type: 'EQUIPMENT_OWNED', id: config.initial.lineId },
        { type: 'CURRENT_REGION', id: config.initial.regionId },
        { type: 'CURRENT_POSITION', id: config.initial.positionId },
        { type: 'CURRENT_BAIT', id: config.initial.freeBaitId },
        { type: 'CURRENT_ROD', id: config.initial.rodId },
        { type: 'SPECIES_COUNT', min: 0 },
        { type: 'STAT', key: 'attempts', cmp: 'EQ', value: '0' },
        { type: 'NOT', child: { type: 'POSITION_DISCOVERED', id: config.initial.positionId } },
      ],
    };
  });
  assert.equal(result.ok, true, errorCodes(result).join(','));
});

test('R2-N03 zero-start counters satisfy closed bounds but never open lower bounds', () => {
  const satisfied = run((config) => {
    config.populations['population.pond.carp']!.eligibility = {
      type: 'ALL',
      children: [
        { type: 'STAT', key: 'attempts', cmp: 'LTE', value: '5' },
        { type: 'STAT', key: 'attempts', cmp: 'EQ', value: '0' },
      ],
    };
  });
  assert.equal(satisfied.ok, true, errorCodes(satisfied).join(','));

  const unmet = run((config) => {
    config.populations['population.pond.carp']!.eligibility = {
      type: 'ALL',
      children: [{ type: 'STAT', key: 'attempts', cmp: 'GTE', value: '1' }],
    };
  });
  expectError(unmet, 'CFG02_NO_CATCHABLE_FISH', '/config/initial/positionId');
});

// ---------------------------------------------------------------------------
// R2-N04 / D07: static eligibility for the initial ecology.
// ---------------------------------------------------------------------------
test('R2-N04 structurally false eligibility cannot satisfy initial catchability', () => {
  const result = run((config) => {
    config.populations['population.pond.carp']!.eligibility = { type: 'NOT', child: all() };
  });
  expectError(result, 'CFG02_NO_CATCHABLE_FISH', '/config/initial/positionId');
  assert.ok(has(result, 'CFG02_EMPTY_POOL'));

  const nested = run((config) => {
    config.populations['population.pond.carp']!.eligibility = {
      type: 'ALL',
      children: [{ type: 'ANY', children: [] }, all()],
    };
  });
  expectError(nested, 'CFG02_NO_CATCHABLE_FISH', '/config/initial/positionId');

  const contradiction = run((config) => {
    config.populations['population.pond.carp']!.eligibility = {
      type: 'ALL',
      children: [
        { type: 'LEVEL', min: '1' },
        { type: 'NOT', child: { type: 'LEVEL', min: '1' } },
      ],
    };
  });
  expectError(contradiction, 'CFG02_NO_CATCHABLE_FISH', '/config/initial/positionId');
});

test('R2-N04 initial facts exclude impossible state conditions but keep dynamic weather/day', () => {
  for (const condition of [
    { type: 'LEVEL', min: '99' },
    { type: 'POSITION_DISCOVERED', id: 'position.pond.shore' },
    { type: 'REGION_UNLOCKED', id: 'region.other' },
    { type: 'EQUIPMENT_OWNED', id: 'rod.special' },
    { type: 'CURRENT_REGION', id: 'region.other' },
    { type: 'SPECIES_COUNT', min: 1 },
  ] as Condition[]) {
    const result = run((config) => {
      config.populations['population.pond.carp']!.eligibility = condition;
    });
    expectError(result, 'CFG02_NO_CATCHABLE_FISH', '/config/initial/positionId');
  }

  const dynamic = run((config) => {
    config.populations['population.pond.carp']!.eligibility = {
      type: 'ALL',
      children: [
        { type: 'WEATHER', id: 'clear' },
        { type: 'DAY_PHASE', id: 'phase.night' },
      ],
    };
  });
  assert.equal(dynamic.ok, true, 'weather/day-phase emptiness is recoverable and must not be permanent');

  const alwaysTrue = run((config) => {
    config.populations['population.pond.carp']!.eligibility = {
      type: 'ALL',
      children: [all(), { type: 'NOT', child: { type: 'ANY', children: [] } }],
    };
  });
  assert.equal(alwaysTrue.ok, true, errorCodes(alwaysTrue).join(','));
});

test('R2-N04 a false population does not hide another legal fish; other positions are checked too', () => {
  const legal = run((config) => {
    const species = cloneJson(config.species['species.carp']!);
    config.species['species.other'] = { ...species, id: 'species.other', nameKey: 'name.species.other' };
    config.populations['population.pond.false'] = {
      ...cloneJson(config.populations['population.pond.carp']!),
      id: 'population.pond.false',
      eligibility: { type: 'NOT', child: all() },
    };
    config.populations['population.pond.other'] = {
      ...cloneJson(config.populations['population.pond.carp']!),
      id: 'population.pond.other',
      speciesId: 'species.other',
      eligibility: all(),
    };
  });
  assert.equal(legal.ok, true, errorCodes(legal).join(','));

  const emptyOther = run((config) => {
    config.regions['region.lake'] = {
      ...cloneJson(config.regions['region.pond']!),
      id: 'region.lake',
      nameKey: 'name.region.lake',
      eventIds: [],
    };
    config.positions['position.lake.dock'] = {
      ...cloneJson(config.positions['position.pond.shore']!),
      id: 'position.lake.dock',
      regionId: 'region.lake',
    };
    const species = cloneJson(config.species['species.carp']!);
    config.species['species.lake'] = { ...species, id: 'species.lake', nameKey: 'name.species.lake' };
    config.populations['population.lake.false'] = {
      ...cloneJson(config.populations['population.pond.carp']!),
      id: 'population.lake.false',
      positionId: 'position.lake.dock',
      speciesId: 'species.lake',
      eligibility: {
        type: 'ALL',
        children: [
          { type: 'LEVEL', min: '1' },
          { type: 'NOT', child: { type: 'LEVEL', min: '1' } },
        ],
      },
    };
  });
  expectError(emptyOther, 'CFG02_EMPTY_POOL', '/config/positions/position.lake.dock');

  const temporary = run((config) => {
    config.populations['population.pond.carp']!.eligibility = { type: 'WEATHER', id: 'clear' };
  });
  assert.equal(temporary.ok, true, 'temporary weather emptiness is legal');
});

// ---------------------------------------------------------------------------
// R2-N05 / D08: stable discrete resolution and real endpoints.
// ---------------------------------------------------------------------------
function resolutionPack(alpha: number, n = 11) {
  return mutatePack((config) => {
    const species = config.species['species.carp']!;
    species.bands[5]!.minG = 161;
    species.bands[5]!.maxG = 161 + n - 1;
    species.bands[5]!.shapeAlpha = alpha;
    species.maxWeightG = 161 + n - 1;
  }, FORMAL);
}

function resolutionResult(alpha: number, n = 11): ConfigValidation {
  return validateConfig(rawParsed(resolutionPack(alpha, n)), 'RELEASE');
}

function sampleIndex(n: number, alpha: number, u: number): number {
  return Math.min(n - 1, Math.floor(n * Math.pow(u, alpha)));
}

test('R2-N05 certified threshold distinguishes both sides of 2^-53', () => {
  // BE-002-B revision: the span is decided by the B-D01 certified classifier
  // (exact binary64 decoding + BigInt fixed-point atanh intervals), not by the
  // log-domain double helper. The original conflict evidence stays: the double
  // formula lands in the last bucket for 858477780502745 while the exact span
  // is below 2^-53, so the configuration must reject it.
  const accepted = [1, 0.5, 2, 1000, 858477780502743, 858477780502744];
  for (const alpha of accepted) {
    const result = resolutionResult(alpha);
    assert.equal(result.ok, true, `alpha=${alpha}: ${errorCodes(result).join(',')}`);
    assert.deepEqual(errorCodes(result), [], `alpha=${alpha} must not carry unrelated errors`);
  }
  const rejected = [0.01, 1e-300, 9e15, 858477780502745, 1073097225628430];
  for (const alpha of rejected) {
    const result = resolutionResult(alpha);
    expectError(result, 'CFG03_RESOLUTION', '/config/species/species.carp/bands/5/shapeAlpha');
    assert.deepEqual(errorCodes(result), ['CFG03_RESOLUTION'], `alpha=${alpha} must fail only on resolution`);
  }
});

test('R2-N05 X01/X02: exact binary64 counterexamples are rejected at the real config entry', () => {
  const bandPath = '/config/species/species.carp/bands/5/shapeAlpha';
  // X01 (n = 2): the middle double is the ISS-007 exact counterexample that
  // the old double helper accepted.
  assert.equal(resolutionResult(6243314768165358, 2).ok, true);
  expectError(resolutionResult(6243314768165359, 2), 'CFG03_RESOLUTION', bandPath);
  expectError(resolutionResult(6243314768165360, 2), 'CFG03_RESOLUTION', bandPath);

  // X02 (n = 11): 858477780502744 is the largest accepted double;
  // 858477780502744.9 parses to the real double .875 (old mis-accept) and
  // 858477780502745 is the canonical counterexample.
  assert.equal(resolutionResult(858477780502744, 11).ok, true);
  expectError(resolutionResult(858477780502744.9, 11), 'CFG03_RESOLUTION', bandPath);
  expectError(resolutionResult(858477780502745, 11), 'CFG03_RESOLUTION', bandPath);

  // X02 (n = 100): old mis-reject now accepted, old mis-accept now rejected.
  const n100Accept = resolutionResult(0.12535577716556084, 100);
  assert.equal(n100Accept.ok, true, errorCodes(n100Accept).join(','));
  expectError(resolutionResult(90525377609554.86, 100), 'CFG03_RESOLUTION', bandPath);
});

test('R2-N05 single-gram and safe-integer ranges remain legal', () => {
  const single = resolutionResult(9e15, 1);
  assert.equal(single.ok, true, errorCodes(single).join(','));
  const safeN = resolutionResult(1, 9007199254740736);
  assert.equal(safeN.ok, true, errorCodes(safeN).join(','));
});

test('R2-N05 U=0 and U=1-2^-53 reach the configured endpoints', () => {
  const uMax = 1 - 2 ** -53;
  assert.equal(sampleIndex(11, 1, 0), 0);
  assert.equal(sampleIndex(11, 1, uMax), 10);
  assert.equal(sampleIndex(11, 0.5, uMax), 10);
  assert.equal(sampleIndex(11, 2, uMax), 10);
  assert.equal(sampleIndex(11, 1000, uMax), 10);
  assert.equal(sampleIndex(11, 858477780502743, uMax), 10);
  // Diagnostic only, never a configuration pass condition: the legacy float
  // expression happens to land in the last bucket for this alpha even though
  // the exact theoretical span is below 2^-53. The certified classifier
  // rejects the configuration; the legacy sampling formula is unchanged.
  assert.equal(sampleIndex(11, 858477780502745, uMax), 10);
  expectError(resolutionResult(858477780502745), 'CFG03_RESOLUTION');
});

// ---------------------------------------------------------------------------
// R2-N06 / D08: per-field Bounds domains.
// ---------------------------------------------------------------------------
test('R2-N06 negative and zero activity bounds are rejected, legal zero lower bounds remain', () => {
  const negativeActivity = run((config) => {
    config.probability.activityBounds = { min: -2, max: -1 };
  });
  expectError(negativeActivity, 'CFG03_BOUNDS', '/config/probability/activityBounds');

  const negativeTiming = run((config) => {
    config.timing.activity = { min: -1, max: 1 };
  });
  expectError(negativeTiming, 'CFG04_DURATION_ORDER', '/config/timing/activity');

  const reversedTiming = run((config) => {
    config.timing.activity = { min: 2, max: 1 };
  });
  expectError(reversedTiming, 'CFG04_DURATION_ORDER', '/config/timing/activity');

  for (const key of ['speciesBounds', 'gradeBounds', 'colorBounds'] as const) {
    const result = run((config) => {
      config.probability[key] = { min: -1, max: 2 };
    });
    expectError(result, 'CFG03_BOUNDS', `/config/probability/${key}`);
  }

  const zeroLower = run((config) => {
    config.probability.activityBounds = { min: 0, max: 1.2 };
    config.timing.activity = { min: 0, max: 1.2 };
    config.probability.speciesBounds = { min: 0, max: 2 };
  });
  assert.equal(zeroLower.ok, true, errorCodes(zeroLower).join(','));
});

// ---------------------------------------------------------------------------
// R2-N07 / D09: normal-speed stage completability and recovery work.
// ---------------------------------------------------------------------------
test('R2-N07 cast work equality passes and one millisecond over the cap fails', () => {
  const equality = run((config) => {
    config.timing.cast.minWorkMs = 5000;
    config.timing.cast.maxWorkMs = 5000;
    config.timing.cast.maxActiveMs = 5000;
  });
  assert.equal(equality.ok, true, errorCodes(equality).join(','));

  const over = run((config) => {
    config.timing.cast.minWorkMs = 5001;
    config.timing.cast.maxWorkMs = 5001;
    config.timing.cast.maxActiveMs = 5000;
  });
  expectError(over, 'CFG04_STAGE_WORK', '/config/timing/cast');
});

test('R2-N07 actual base work above the cap fails even when maxWorkMs is larger; clamped work passes', () => {
  const actualTooLong = run((config) => {
    config.rods['rod.basic']!.castBaseMs = 5001;
    config.timing.cast.minWorkMs = 100;
    config.timing.cast.maxWorkMs = 1_000_000;
    config.timing.cast.maxActiveMs = 5000;
  });
  expectError(actualTooLong, 'CFG04_STAGE_WORK', '/config/timing/cast');

  const adOnly = run((config) => {
    config.rods['rod.basic']!.castBaseMs = 5001;
    config.timing.cast.minWorkMs = 100;
    config.timing.cast.maxWorkMs = 1_000_000;
    config.timing.cast.maxActiveMs = 5000;
    config.ads.speedMultiplier = 2;
  });
  expectError(adOnly, 'CFG04_STAGE_WORK', '/config/timing/cast');

  const clamped = run((config) => {
    config.rods['rod.basic']!.castBaseMs = 100_000;
    config.timing.cast.minWorkMs = 100;
    config.timing.cast.maxWorkMs = 5000;
    config.timing.cast.maxActiveMs = 5000;
  });
  assert.equal(clamped.ok, true, 'legal maxWorkMs clamping must remain allowed');

  const largeMaxWork = run((config) => {
    config.timing.fight.maxWorkMs = 100_000_000;
  });
  assert.equal(largeMaxWork.ok, true, 'maxWorkMs above maxActiveMs is legal when real work fits');
});

test('R2-N07 prepare and fight upper bounds and replacement recovery are checked', () => {
  const prepare = run((config) => {
    config.timing.prepare.maxActiveMs = 2499;
  });
  expectError(prepare, 'CFG04_STAGE_WORK', '/config/timing/prepare');

  const fight = run((config) => {
    config.timing.fight.minWorkMs = 60001;
    config.timing.fight.maxWorkMs = 60001;
    config.timing.fight.maxActiveMs = 60000;
  });
  expectError(fight, 'CFG04_STAGE_WORK', '/config/timing/fight');

  const recoveryOk = run((config) => {
    config.rewards['reward.event'] = { id: 'reward.event', items: [{ type: 'GOLD', amount: '1' }] };
    config.events['event.replace'] = {
      id: 'event.replace',
      category: 'REPLACEMENT',
      trigger: 'BEFORE_DRAW',
      eligibility: all(),
      chance: 0.5,
      rewardId: 'reward.event',
      claimKey: 'claim.replace',
      recoveryMs: 2500,
    };
  });
  assert.equal(recoveryOk.ok, true, errorCodes(recoveryOk).join(','));

  const recoveryBad = run((config) => {
    config.rewards['reward.event'] = { id: 'reward.event', items: [{ type: 'GOLD', amount: '1' }] };
    config.events['event.replace'] = {
      id: 'event.replace',
      category: 'REPLACEMENT',
      trigger: 'BEFORE_DRAW',
      eligibility: all(),
      chance: 0.5,
      rewardId: 'reward.event',
      claimKey: 'claim.replace',
      recoveryMs: 60001,
    };
  });
  expectError(recoveryBad, 'CFG04_RECOVERY_WORK', '/config/events/event.replace/recoveryMs');
});

test('R2-N07 permanently ineligible populations contribute no fight work', () => {
  const addHeavy = (config: GameConfig, eligibility: Condition) => {
    const species = cloneJson(config.species['species.carp']!);
    config.timing.fight.maxWorkMs = 200_000;
    config.species['species.heavy'] = {
      ...species,
      id: 'species.heavy',
      nameKey: 'name.species.heavy',
      combat: { ...species.combat, fightBaseMs: { points: [{ x: 50, y: 500_000 }, { x: 199, y: 500_000 }] } },
    };
    config.populations['population.pond.heavy'] = {
      ...cloneJson(config.populations['population.pond.carp']!),
      id: 'population.pond.heavy',
      speciesId: 'species.heavy',
      eligibility,
    };
  };

  const deadPath = run((config) => addHeavy(config, { type: 'NOT', child: all() }));
  assert.equal(deadPath.ok, true, errorCodes(deadPath).join(','));

  const livePath = run((config) => addHeavy(config, all()));
  expectError(livePath, 'CFG04_STAGE_WORK', '/config/timing/fight');

  // BE-002-B B-D02 scheme A revision (approved R2-N07 change): a physically
  // overloaded fish can still enter FIGHTING, so its complete work counts.
  // The old ok:true expectation is replaced by CFG04_STAGE_WORK/over-time.
  const overloaded = run((config) => {
    addHeavy(config, all());
    const heavy = config.species['species.heavy']!;
    config.species['species.heavy'] = { ...heavy, combat: { ...heavy.combat, sustainN: 10_000 } };
  });
  expectError(overloaded, 'CFG04_STAGE_WORK', '/config/timing/fight');
  assert.ok(
    issuesOf(overloaded).some(
      (issue) => issue.code === 'CFG04_STAGE_WORK' && issue.path === '/config/timing/fight' && /over-time/.test(issue.message)
    ),
    `expected the over-time diagnostic, got ${issuesOf(overloaded).map((issue) => `${issue.code}:${issue.message}`).join('; ')}`
  );
});

// ---------------------------------------------------------------------------
// R2-N08 / D10: complete temporary-population references.
// ---------------------------------------------------------------------------
function tempPack(mutator: (config: GameConfig) => void) {
  return mutatePack(mutator, FORMAL);
}

test('R2-N08 temporary population outer region, inner position and water must resolve', () => {
  const missingRegion = validateConfig(
    rawParsed(
      tempPack((config) => {
        environmentEvent(config).modifiers = [{
          channel: 'TEMP_POPULATION',
          regionId: 'region.absent',
          population: {
            ...cloneJson(config.populations['population.pond.carp']!),
            id: 'population.temp',
          },
        }];
      })
    ),
    'RELEASE'
  );
  expectError(missingRegion, 'REF_MISSING', '/config/events/event.env/modifiers/0/regionId');

  const mismatchedRegion = validateConfig(
    rawParsed(
      tempPack((config) => {
        config.regions['region.lake'] = {
          ...cloneJson(config.regions['region.pond']!),
          id: 'region.lake',
          nameKey: 'name.region.lake',
          eventIds: [],
        };
        environmentEvent(config).modifiers = [{
          channel: 'TEMP_POPULATION',
          regionId: 'region.lake',
          population: {
            ...cloneJson(config.populations['population.pond.carp']!),
            id: 'population.temp',
          },
        }];
      })
    ),
    'RELEASE'
  );
  expectError(mismatchedRegion, 'CFG01_EVENT_SCOPE', '/config/events/event.env/modifiers/0/regionId');

  const wrongPosition = validateConfig(
    rawParsed(
      tempPack((config) => {
        config.regions['region.lake'] = {
          ...cloneJson(config.regions['region.pond']!),
          id: 'region.lake',
          nameKey: 'name.region.lake',
          eventIds: [],
        };
        config.positions['position.lake.dock'] = {
          ...cloneJson(config.positions['position.pond.shore']!),
          id: 'position.lake.dock',
          regionId: 'region.lake',
        };
        const species = cloneJson(config.species['species.carp']!);
        config.species['species.temp'] = { ...species, id: 'species.temp', nameKey: 'name.species.temp' };
        environmentEvent(config).modifiers = [{
          channel: 'TEMP_POPULATION',
          regionId: 'region.pond',
          population: {
            ...cloneJson(config.populations['population.pond.carp']!),
            id: 'population.temp',
            positionId: 'position.lake.dock',
            speciesId: 'species.temp',
          },
        }];
      })
    ),
    'RELEASE'
  );
  expectError(wrongPosition, 'CFG01_EVENT_SCOPE', '/config/events/event.env/modifiers/0/population/positionId');

  const water = validateConfig(
    rawParsed(
      tempPack((config) => {
        const species = cloneJson(config.species['species.carp']!);
        config.species['species.temp'] = { ...species, id: 'species.temp', nameKey: 'name.species.temp', waterType: 'SALT' };
        environmentEvent(config).modifiers = [{
          channel: 'TEMP_POPULATION',
          regionId: 'region.pond',
          population: {
            ...cloneJson(config.populations['population.pond.carp']!),
            id: 'population.temp',
            speciesId: 'species.temp',
          },
        }];
      })
    ),
    'RELEASE'
  );
  expectError(water, 'CFG02_WATER_MISMATCH', '/config/events/event.env/modifiers/0/population/speciesId');
});

test('R2-N08 legal temporary population and overlap/id uniqueness rules', () => {
  const legal = validateConfig(
    rawParsed(
      tempPack((config) => {
        const species = cloneJson(config.species['species.carp']!);
        config.species['species.temp'] = { ...species, id: 'species.temp', nameKey: 'name.species.temp' };
        environmentEvent(config).modifiers = [{
          channel: 'TEMP_POPULATION',
          regionId: 'region.pond',
          population: {
            ...cloneJson(config.populations['population.pond.carp']!),
            id: 'population.temp',
            speciesId: 'species.temp',
            eligibility: all(),
          },
        }];
      })
    ),
    'RELEASE'
  );
  assert.equal(legal.ok, true, errorCodes(legal).join(','));

  const overlap = validateConfig(
    rawParsed(
      tempPack((config) => {
        environmentEvent(config).modifiers = [{
          channel: 'TEMP_POPULATION',
          regionId: 'region.pond',
          population: {
            ...cloneJson(config.populations['population.pond.carp']!),
            id: 'population.temp',
          },
        }];
      })
    ),
    'RELEASE'
  );
  expectError(overlap, 'CFG01_TEMP_OVERLAP', '/config/events/event.env/modifiers/0/population/speciesId');

  const duplicateId = validateConfig(
    rawParsed(
      tempPack((config) => {
        const species = cloneJson(config.species['species.carp']!);
        config.species['species.temp'] = { ...species, id: 'species.temp', nameKey: 'name.species.temp' };
        const temp = {
          ...cloneJson(config.populations['population.pond.carp']!),
          id: 'population.temp',
          speciesId: 'species.temp',
        };
        environmentEvent(config).modifiers = [
          { channel: 'TEMP_POPULATION', regionId: 'region.pond', population: temp },
          { channel: 'TEMP_POPULATION', regionId: 'region.pond', population: { ...cloneJson(temp) } },
        ];
      })
    ),
    'RELEASE'
  );
  expectError(duplicateId, 'CFG01_DUPLICATE_ID', '/config/events/event.env/modifiers/1/population/id');

  const scope = validateConfig(
    rawParsed(
      tempPack((config) => {
        const species = cloneJson(config.species['species.carp']!);
        config.species['species.temp'] = { ...species, id: 'species.temp', nameKey: 'name.species.temp' };
        environmentEvent(config).modifiers = [{
          channel: 'TEMP_POPULATION',
          regionId: 'region.pond',
          population: {
            ...cloneJson(config.populations['population.pond.carp']!),
            id: 'population.temp',
            speciesId: 'species.temp',
            eligibility: { type: 'FISH_WEIGHT', cmp: 'GTE', weightG: 100 },
          },
        }];
      })
    ),
    'RELEASE'
  );
  expectError(scope, 'CFG05_CONDITION_SCOPE', '/config/events/event.env/modifiers/0/population/eligibility');
});

// ---------------------------------------------------------------------------
// R2-N09 / D17: JSON Pointer construction for dynamic paths.
// ---------------------------------------------------------------------------
test('R2-N09 raw shell, pack and dynamic dictionary keys are escaped', () => {
  const pack = makePack(FORMAL);
  const raw = { format: 'PARSED_PACK', pack, 'a~/b': 1 } as unknown as ConfigRawInput;
  const inspected = inspectConfig(raw, 'RELEASE');
  assert.ok(inspected.some((issue) => issue.code === 'SCHEMA_UNKNOWN_FIELD' && issue.path === '/a~0~1b'));
  const validated = validateConfig(raw, 'RELEASE');
  expectError(validated, 'SCHEMA_UNKNOWN_FIELD', '/a~0~1b');

  const jsonRaw = {
    format: 'JSON_TEXT',
    manifestJson: JSON.stringify(pack.manifest),
    configJson: JSON.stringify(pack.config),
    'x/y~z': 1,
  } as unknown as ConfigRawInput;
  expectError(validateConfig(jsonRaw, 'RELEASE'), 'SCHEMA_UNKNOWN_FIELD', '/x~1y~0z');

  const packExtra = {
    format: 'PARSED_PACK',
    pack: { manifest: pack.manifest, config: pack.config, 'a~/b': 1 },
  } as unknown as ConfigRawInput;
  expectError(validateConfig(packExtra, 'RELEASE'), 'SCHEMA_UNKNOWN_FIELD', '/pack/a~0~1b');

  const dict = cloneJson(pack.config);
  (dict.cosmetics as Record<string, unknown>)['a~/b'] = { id: 'a~/b', kind: 'TITLE', nameKey: 'name.x' };
  (dict.initial as unknown as Record<string, unknown>)['c~/d'] = 1;
  const dictResult = validateConfig({ format: 'PARSED_PACK', pack: { manifest: pack.manifest, config: dict } }, 'RELEASE');
  assert.ok(has(dictResult, 'ID_INVALID', '/config/cosmetics/a~0~1b'));
  assert.ok(has(dictResult, 'SCHEMA_UNKNOWN_FIELD', '/config/initial/c~0~1d'));

  const env = cloneJson(pack.config);
  (env.environment['env.pond']!.byDay as Record<string, unknown>)['e~/f'] = cloneJson(env.environment['env.pond']!.byDay['phase.day']);
  const envResult = validateConfig({ format: 'PARSED_PACK', pack: { manifest: pack.manifest, config: env } }, 'RELEASE');
  assert.ok(has(envResult, 'ID_INVALID', '/config/environment/env.pond/byDay/e~0~1f'));

  assert.equal(pointer('', 'a~/b'), '/a~0~1b');
  assert.equal(pointer('/config', 'x/y~z'), '/config/x~1y~0z');
});

// ---------------------------------------------------------------------------
// R2-N10 / D04: public validation surface and RELEASE mapping isolation.
// ---------------------------------------------------------------------------
test('R2-N10 low-level injected executor is not a public package export', async () => {
  const api = (await import('../../../packages/game-config/src/index.ts')) as unknown as Record<string, unknown>;
  assert.equal(api['runConfigValidation'], undefined);
  assert.equal(typeof api['validateConfigForTesting'], 'function');
  assert.equal(typeof api['validateConfig'], 'function');
  assert.equal(typeof api['inspectConfig'], 'function');
});

test('R2-N10 RELEASE always uses the formal empty mapping and the test entry refuses RELEASE', () => {
  const legacy = makePack({ experiment: false, legacyRulesetVersion: 'legacy.ruleset.v0.2' });
  const release = validateConfig(rawParsed(legacy), 'RELEASE');
  expectError(release, 'LEGACY_RULESET_UNMAPPED', '/manifest/legacyRulesetVersion');

  const fixture = validateConfigForTesting(rawParsed(legacy), 'DEVELOPMENT', {
    'legacy.ruleset.v0.2': 'engine.v0.3',
  });
  assert.equal(fixture.ok, true);

  const testingRelease = validateConfigForTesting(rawParsed(legacy), 'RELEASE', {
    'legacy.ruleset.v0.2': 'engine.v0.3',
  });
  expectError(testingRelease, 'USAGE_INVALID');

  if (!fixture.ok) return;
  const releaseResolver = new ConfigVersionResolver('RELEASE');
  assert.equal(releaseResolver.register(fixture.data).ok, false);
  assert.equal(releaseResolver.size(), 0);
});

test('R2-N10 normal RELEASE validation and registration stay consistent', () => {
  const pack = makePack(FORMAL);
  const validated = validateConfig(rawParsed(pack), 'RELEASE');
  assert.equal(validated.ok, true);
  if (!validated.ok) return;
  const resolver = new ConfigVersionResolver('RELEASE');
  assert.equal(resolver.register(validated.data).ok, true);
  assert.equal(resolver.activate(pack.manifest.version).ok, true);
  assert.equal(resolver.current().version.configVersion, pack.config.version.configVersion);
});
