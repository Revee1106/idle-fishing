/**
 * BE-002-B P2 real ConfigApi regression for the unified stage-work wiring
 * (B-D02 scheme A + B-D04 WorkBound + B-D06 quantization + CFG08 ad precheck).
 *
 * Every case builds a complete configuration fixture, reseals the manifest
 * (recomputed collection digests and contentHash) and runs the real RELEASE
 * validation entry — not the isolated private helpers.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Condition, ConfigIssue, ConfigValidation, GameConfig } from '@idle-fishing/contracts';
import { cloneJson, makeConfig, rawJson, sealConfig } from './config-fixtures.ts';
import { validateConfig } from '../../../packages/game-config/src/index.ts';
import { ratio, roundMicro } from '../../../packages/game-core/src/math/index.ts';

const LARGE = 1e12;

function all(): Condition {
  return { type: 'ALL', children: [] };
}

interface Outcome {
  result: ConfigValidation;
  errors: ConfigIssue[];
}

function run(edit: (config: GameConfig) => void): Outcome {
  const config = makeConfig({ experiment: false });
  edit(config);
  const pack = sealConfig(config);
  const result = validateConfig(rawJson(pack), 'RELEASE');
  const errors = (result.ok ? result.data.issues : result.error.issues).filter((issue) => issue.severity === 'ERROR');
  return { result, errors };
}

function expectOk(outcome: Outcome): void {
  assert.equal(
    outcome.result.ok,
    true,
    `expected ok, got ${outcome.errors.map((issue) => `${issue.code}@${issue.path}:${issue.message}`).join('; ')}`
  );
}

function expectSingleError(outcome: Outcome, code: string, path: string, reason?: RegExp): ConfigIssue {
  assert.equal(outcome.result.ok, false, `expected ${code}@${path}, got success`);
  assert.deepEqual(
    outcome.errors.map((issue) => [issue.code, issue.path]),
    [[code, path]],
    `expected only ${code}@${path}, got ${outcome.errors.map((issue) => `${issue.code}@${issue.path}`).join('; ')}`
  );
  const issue = outcome.errors[0]!;
  if (reason !== undefined) {
    assert.match(issue.message, reason, `${code}@${path} message ${JSON.stringify(issue.message)}`);
  }
  return issue;
}

function hasError(outcome: Outcome, code: string, path: string, reason?: RegExp): void {
  assert.equal(outcome.result.ok, false, `expected ${code}@${path}, got success`);
  assert.ok(
    outcome.errors.some(
      (issue) => issue.code === code && issue.path === path && (reason === undefined || reason.test(issue.message))
    ),
    `expected ${code}@${path}${reason ? ` matching ${reason}` : ''}, got ${outcome.errors.map((issue) => `${issue.code}@${issue.path}:${issue.message}`).join('; ')}`
  );
}

function widen(config: GameConfig, stage: 'cast' | 'prepare' | 'fight'): void {
  Object.assign(config.timing[stage], { minWorkMs: 0, maxWorkMs: LARGE, maxActiveMs: LARGE });
}

function addReplacement(config: GameConfig, recoveryMs: number): void {
  config.rewards['reward.event'] = { id: 'reward.event', items: [{ type: 'GOLD', amount: '1' }] };
  config.events['event.replace'] = {
    id: 'event.replace',
    category: 'REPLACEMENT',
    trigger: 'BEFORE_DRAW',
    eligibility: all(),
    chance: 0.5,
    rewardId: 'reward.event',
    claimKey: 'claim.replace',
    recoveryMs,
  };
}

function addHeavyPopulation(config: GameConfig, heavy: { sustainN: number; eligibility: Condition }): void {
  const carp = config.species['species.carp']!;
  const species = cloneJson(carp);
  species.id = 'species.heavy';
  species.nameKey = 'name.species.heavy';
  species.combat.sustainN = heavy.sustainN;
  for (const point of species.combat.fightBaseMs.points) point.y = 500_000;
  config.species['species.heavy'] = species;
  const population = cloneJson(config.populations['population.pond.carp']!);
  population.id = 'population.pond.heavy';
  population.speciesId = 'species.heavy';
  population.eligibility = heavy.eligibility;
  config.populations['population.pond.heavy'] = population;
}

const UNQUANTIZABLE = /unquantizable/;
const OVER_TIME = /over-time/;
const UNCERTIFIED = /uncertified/;

test('control configuration still validates', () => {
  expectOk(run(() => {}));
});

test('three stages with 1e12 ms raw work are rejected as unquantizable (was falsely accepted)', () => {
  const cast = run((config) => {
    widen(config, 'cast');
    config.attributes.castAgility.maxEffect = 0;
    for (const rod of Object.values(config.rods)) Object.assign(rod, { castBaseMs: LARGE, castMsPerM: 0 });
  });
  expectSingleError(cast, 'CFG04_STAGE_WORK', '/config/timing/cast', UNQUANTIZABLE);

  const prepare = run((config) => {
    widen(config, 'prepare');
    config.attributes.prepareAgility.maxEffect = 0;
    config.timing.prepareMs.SUCCESS = LARGE;
  });
  expectSingleError(prepare, 'CFG04_STAGE_WORK', '/config/timing/prepare', UNQUANTIZABLE);

  const fight = run((config) => {
    widen(config, 'fight');
    config.attributes.reelAgility.maxEffect = 0;
    config.attributes.fightStrength.maxEffect = 0;
    for (const point of config.species['species.carp']!.combat.fightBaseMs.points) point.y = LARGE - 6000;
  });
  expectSingleError(fight, 'CFG04_STAGE_WORK', '/config/timing/fight', UNQUANTIZABLE);
});

test('derived sub-micro work stays legal and matches the core roundMicro channel', () => {
  for (const stage of ['cast', 'prepare'] as const) {
    const outcome = run((config) => {
      const channel = config.attributes[stage === 'cast' ? 'castAgility' : 'prepareAgility'];
      Object.assign(channel, { k: 1, maxEffect: 0.9999999 });
      config.attributes.initial.agility = '1000000000000';
      config.timing[stage].minWorkMs = 0;
      if (stage === 'cast') {
        for (const rod of Object.values(config.rods)) Object.assign(rod, { castBaseMs: 1, castMsPerM: 0 });
      } else {
        for (const key of Object.keys(config.timing.prepareMs)) {
          (config.timing.prepareMs as Record<string, number>)[key] = 1;
        }
      }
    });
    expectOk(outcome);

    // Cross-check the configuration-side positive-zero promotion against the
    // production runtime quantizer on the same derived value.
    const config = makeConfig({ experiment: false });
    const channel = config.attributes[stage === 'cast' ? 'castAgility' : 'prepareAgility'];
    Object.assign(channel, { k: 1, maxEffect: 0.9999999 });
    config.attributes.initial.agility = '1000000000000';
    const rod = config.rods[config.initial.rodId]!;
    const agility = BigInt(config.attributes.initial.agility) + BigInt(rod.statBonus.agility);
    // Doc 16 agility reduction with the frozen production ratio.
    const derived = 1 * (1 - channel.maxEffect * ratio(String(agility), channel.k));
    assert.ok(derived > 0 && derived < 0.5e-6, `${stage} derived=${derived}`);
    assert.equal(roundMicro(derived), '1', `${stage} core roundMicro must promote to 1 micro`);
  }
});

test('a legitimate huge finite bound is still clampable and passes', () => {
  const outcome = run((config) => {
    config.attributes.reelAgility.maxEffect = 0;
    config.timing.reelBaseMps = 1e-301; // basic ~ 5e304 ms, clamped to maxWorkMs=60000
  });
  expectOk(outcome);
});

test('four duration-order errors keep their own field paths without stage-work duplication', () => {
  for (const stage of ['cast', 'wait', 'fight', 'prepare'] as const) {
    const outcome = run((config) => {
      config.timing[stage].minRealMs = config.timing[stage].maxActiveMs + 1;
    });
    expectSingleError(outcome, 'CFG04_DURATION_ORDER', `/config/timing/${stage}/minRealMs`);
  }
});

test('budget equality is legal and one micro over the budget is over-time', () => {
  const equal = run((config) => {
    config.timing.cast.maxActiveMs = 1000;
    for (const rod of Object.values(config.rods)) Object.assign(rod, { castBaseMs: 1000, castMsPerM: 0 });
  });
  expectOk(equal);

  const over = run((config) => {
    config.timing.cast.maxActiveMs = 1000;
    for (const rod of Object.values(config.rods)) Object.assign(rod, { castBaseMs: 1000, castMsPerM: 1e-6 / 3 });
  });
  expectSingleError(over, 'CFG04_STAGE_WORK', '/config/timing/cast', OVER_TIME);
});

test('large active budgets and schema-invalid bounds keep their rules', () => {
  expectOk(
    run((config) => {
      config.timing.cast.maxActiveMs = Number.MAX_SAFE_INTEGER;
    })
  );
  const fractional = run((config) => {
    config.timing.fight.minWorkMs = 4e-7; // not a valid millisecond integer
  });
  assert.equal(fractional.result.ok, false);
  assert.ok(
    fractional.errors.some((issue) => issue.code === 'SCHEMA_TYPE' && issue.path === '/config/timing/fight/minWorkMs'),
    `schema must keep rejecting fractional bounds: ${fractional.errors.map((issue) => issue.code).join(',')}`
  );
});

test('the ad speed multiplier is rejected when it exceeds the micro range', () => {
  const unsafe = run((config) => {
    config.ads.speedMultiplier = 1e10;
  });
  expectSingleError(unsafe, 'CFG08_AD_SPEED', '/config/ads/speedMultiplier', /micro quantization range/);

  const legal = run((config) => {
    config.ads.speedMultiplier = 1.234567;
  });
  expectOk(legal);
});

test('replacement recovery keeps the exact integer conversion rule', () => {
  const exact = run((config) => {
    widen(config, 'fight');
    addReplacement(config, LARGE);
  });
  expectOk(exact);

  const over = run((config) => {
    widen(config, 'fight');
    config.timing.fight.maxActiveMs = LARGE - 1;
    addReplacement(config, LARGE);
  });
  expectSingleError(over, 'CFG04_RECOVERY_WORK', '/config/events/event.replace/recoveryMs');
});

test('physically overloaded but reachable fish count toward the complete fight bound', () => {
  const physicalFailure = run((config) => {
    config.timing.fight.maxWorkMs = 200_000;
    addHeavyPopulation(config, { sustainN: 10_000, eligibility: all() });
  });
  expectSingleError(physicalFailure, 'CFG04_STAGE_WORK', '/config/timing/fight', OVER_TIME);

  const permanentlyIneligible = run((config) => {
    config.timing.fight.maxWorkMs = 200_000;
    addHeavyPopulation(config, { sustainN: 10_000, eligibility: { type: 'NOT', child: all() } });
  });
  expectOk(permanentlyIneligible);
});

test('a reachable physically-losing TEMP_POPULATION counts toward the complete fight bound', () => {
  const outcome = run((config) => {
    config.timing.fight.maxWorkMs = 200_000;
    const carp = config.species['species.carp']!;
    const heavy = cloneJson(carp);
    heavy.id = 'species.temp.heavy';
    heavy.nameKey = 'name.species.temp.heavy';
    heavy.combat.sustainN = 10_000;
    for (const point of heavy.combat.fightBaseMs.points) point.y = 500_000;
    config.species['species.temp.heavy'] = heavy;
    const population = cloneJson(config.populations['population.pond.carp']!);
    population.id = 'population.temp.heavy';
    population.speciesId = 'species.temp.heavy';
    population.eligibility = all();
    const event = config.events['event.env'] as Extract<GameConfig['events'][string], { category: 'ENVIRONMENT' }>;
    event.modifiers = [{ channel: 'TEMP_POPULATION', regionId: 'region.pond', population }];
  });
  expectSingleError(outcome, 'CFG04_STAGE_WORK', '/config/timing/fight', OVER_TIME);
});

test('the frozen fight curve boundaries: 54000 equal, 54001 over, 500000 legally clamped', () => {
  const equal = run((config) => {
    config.timing.fight.maxWorkMs = 100_000;
    for (const point of config.species['species.carp']!.combat.fightBaseMs.points) point.y = 54_000;
  });
  expectOk(equal);

  const over = run((config) => {
    config.timing.fight.maxWorkMs = 100_000;
    for (const point of config.species['species.carp']!.combat.fightBaseMs.points) point.y = 54_001;
  });
  expectSingleError(over, 'CFG04_STAGE_WORK', '/config/timing/fight', OVER_TIME);

  const clamped = run((config) => {
    config.timing.fight.maxWorkMs = 500_000;
    config.timing.fight.maxActiveMs = 500_000;
    for (const point of config.species['species.carp']!.combat.fightBaseMs.points) point.y = 500_000;
  });
  expectOk(clamped);
});

test('a non-finite CAST upper bound is unreachable in the canonical JSON domain (documented)', () => {
  // The canonical encoder rejects integer-valued numbers above 2^53-1, and
  // every binary64 with |x| >= 2^52 is integer-valued. Configurable numeric
  // inputs are therefore bounded by Number.MAX_SAFE_INTEGER (or by fractional
  // values below 2^52), and castBaseMs + castMsPerM * distanceM <= ~8.1e31,
  // far below binary64 overflow. The CAST fail-closed path is therefore only
  // exercisable at the function level; the REAL-ENTRY fail-closed evidence is
  // the FIGHT basic-work division path above (reelBaseMps = 5e-324 yields an
  // uncertified bound that a tiny maxWorkMs must not mask).
  assert.ok(Number.MAX_SAFE_INTEGER * Number.MAX_SAFE_INTEGER < Number.MAX_VALUE);
  assert.ok(Number.MAX_SAFE_INTEGER + Number.MAX_SAFE_INTEGER < Number.MAX_VALUE);
});

test('an uncertified fight bound is not masked by a tiny maxWorkMs clamp', () => {
  const overflowBasic = run((config) => {
    config.timing.fight.maxWorkMs = 100;
    config.timing.reelBaseMps = 5e-324; // 1000*L/reelBaseMps overflows to Infinity
  });
  expectSingleError(overflowBasic, 'CFG04_STAGE_WORK', '/config/timing/fight', UNCERTIFIED);
});

test('multi-path certification is order-independent in both species insertion orders', () => {
  // One species has an inverted weight domain, so its curve maximum cannot be
  // certified while the other remains valid. The verdict, code, path and the
  // uncertified species diagnostic must not depend on dictionary order.
  const build = (reverse: boolean) => (config: GameConfig) => {
    const carp = config.species['species.carp']!;
    const broken = cloneJson(carp);
    broken.id = 'species.broken';
    broken.nameKey = 'name.species.broken';
    broken.minWeightG = 1000;
    const steady = cloneJson(carp);
    steady.id = 'species.steady';
    steady.nameKey = 'name.species.steady';
    const speciesOrder: Array<[string, GameConfig['species'][string]]> = [
      ['species.broken', broken],
      ['species.steady', steady],
    ];
    const populationOrder: Array<[string, string]> = [
      ['population.pond.broken', 'species.broken'],
      ['population.pond.steady', 'species.steady'],
    ];
    if (reverse) {
      speciesOrder.reverse();
      populationOrder.reverse();
    }
    for (const [id, species] of speciesOrder) config.species[id] = cloneJson(species);
    for (const [id, speciesId] of populationOrder) {
      const population = cloneJson(config.populations['population.pond.carp']!);
      population.id = id;
      population.speciesId = speciesId;
      config.populations[id] = population;
    }
  };
  const forward = run(build(false));
  const reversed = run(build(true));
  hasError(forward, 'CFG04_STAGE_WORK', '/config/timing/fight', UNCERTIFIED);
  hasError(reversed, 'CFG04_STAGE_WORK', '/config/timing/fight', UNCERTIFIED);
  const normalize = (outcome: Outcome): string[] =>
    outcome.errors.map((issue) => `${issue.code}@${issue.path}:${issue.message}`).sort();
  assert.deepEqual(normalize(forward), normalize(reversed), 'path order must not change the certified verdict or diagnostics');
});
