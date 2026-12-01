/**
 * BE-001-REWORK-03 regressions for the four R3 findings:
 * R3-N01 potential STAT reachability, R3-N02 curve endpoint clamping,
 * R3-N03 standard oneOf branch selection, R3-N04 probability bounds.
 *
 * These tests exercise the production validator directly; every assertion
 * fails with the full diagnostic list when expected and actual disagree.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Condition, ConfigIssue, ConfigValidation, GameConfig, StatKey } from '@idle-fishing/contracts';
import { cloneJson, makePack, mutatePack, rawParsed } from './config-fixtures.ts';
import { validateConfig, validateGameConfigShape, validateRawShape } from '../../../packages/game-config/src/index.ts';

const FORMAL = { experiment: false } as const;

function all(): Condition {
  return { type: 'ALL', children: [] };
}

function stat(cmp: 'EQ' | 'GTE' | 'LTE', value: string, key: StatKey = 'attempts'): Condition {
  return { type: 'STAT', key, cmp, value };
}

function run(mutator: (config: GameConfig) => void): ConfigValidation {
  return validateConfig(rawParsed(mutatePack(mutator, FORMAL)), 'RELEASE');
}

function issuesOf(result: ConfigValidation): readonly { path: string; code: string; severity: string }[] {
  return result.ok ? result.data.issues : result.error.issues;
}

function formatIssues(result: ConfigValidation): string {
  return issuesOf(result)
    .map((issue) => `${issue.severity}:${issue.code}@${issue.path}`)
    .join('; ');
}

function expectOk(result: ConfigValidation): void {
  assert.equal(result.ok, true, `expected ok, got ${formatIssues(result)}`);
}

function expectError(result: ConfigValidation, code: string, path?: string): void {
  const issues = issuesOf(result);
  assert.ok(
    issues.some((issue) => issue.severity === 'ERROR' && issue.code === code && (path === undefined || issue.path === path)),
    `expected ${code}${path === undefined ? '' : `@${path}`}, got ${formatIssues(result)}`
  );
}

function expectNoCode(result: ConfigValidation, code: string, path?: string): void {
  const issues = issuesOf(result);
  assert.ok(
    !issues.some((issue) => issue.code === code && (path === undefined || issue.path === path)),
    `did not expect ${code}${path === undefined ? '' : `@${path}`}, got ${formatIssues(result)}`
  );
}

function shapeOf(config: GameConfig): readonly ConfigIssue[] {
  return validateGameConfigShape(cloneJson(config), '/config');
}

function shapeCodes(issues: readonly ConfigIssue[]): string {
  return issues.map((issue) => `${issue.severity}:${issue.code}@${issue.path}`).join('; ');
}

function expectShapeIssue(issues: readonly ConfigIssue[], code: string, path?: string): void {
  assert.ok(
    issues.some((issue) => issue.severity === 'ERROR' && issue.code === code && (path === undefined || issue.path === path)),
    `expected ${code}${path === undefined ? '' : `@${path}`}, got ${shapeCodes(issues)}`
  );
}

function expectNoShapeCode(issues: readonly ConfigIssue[], code: string): void {
  assert.ok(
    !issues.some((issue) => issue.code === code),
    `did not expect ${code}, got ${shapeCodes(issues)}`
  );
}

function withConfig(mutator: (config: GameConfig) => void): GameConfig {
  const config = cloneJson(makePack(FORMAL).config);
  mutator(config);
  return config;
}

/** Adds an enabled non-initial position whose only population uses `eligibility`. */
function addGatedPosition(config: GameConfig, eligibility: Condition): void {
  config.regions['region.lake'] = {
    ...cloneJson(config.regions['region.pond']),
    id: 'region.lake',
    nameKey: 'name.region.lake',
    eventIds: [],
  };
  config.positions['position.lake.dock'] = {
    ...cloneJson(config.positions['position.pond.shore']),
    id: 'position.lake.dock',
    regionId: 'region.lake',
  };
  config.populations['population.lake.carp'] = {
    ...cloneJson(config.populations['population.pond.carp']),
    id: 'population.lake.carp',
    positionId: 'position.lake.dock',
    eligibility,
  };
}

/** Adds a heavy species (default 500s fight work) and an initial-position population. */
function addHeavySpecies(config: GameConfig, eligibility: Condition, fightMs = 500000): void {
  config.species['species.heavy'] = {
    ...cloneJson(config.species['species.carp']),
    id: 'species.heavy',
    nameKey: 'name.species.heavy',
    combat: {
      ...cloneJson(config.species['species.carp'].combat),
      fightBaseMs: { points: [{ x: 50, y: fightMs }, { x: 199, y: fightMs }] },
    },
  };
  config.populations['population.pond.heavy'] = {
    ...cloneJson(config.populations['population.pond.carp']),
    id: 'population.pond.heavy',
    speciesId: 'species.heavy',
    eligibility,
  };
}

// ---------------------------------------------------------------------------
// R3-N01: potential STAT reachability (CFG02 and CFG04 paths)
// ---------------------------------------------------------------------------

test('R3-N01 NOT(STAT attempts LTE 5) gated legal non-initial position keeps a non-empty pool', () => {
  const result = run((config) => {
    addGatedPosition(config, { type: 'NOT', child: stat('LTE', '5') });
  });
  expectOk(result);
});

test('R3-N01 NOT(STAT attempts LTE 0) gated legal non-initial position keeps a non-empty pool', () => {
  const result = run((config) => {
    addGatedPosition(config, { type: 'NOT', child: stat('LTE', '0') });
  });
  expectOk(result);
});

test('R3-N01 reachable NOT(STAT attempts LTE 0) heavy species is included in the fight work bound', () => {
  const result = run((config) => {
    config.timing.fight.maxWorkMs = 500000;
    addHeavySpecies(config, { type: 'NOT', child: stat('LTE', '0') });
  });
  expectError(result, 'CFG04_STAGE_WORK', '/config/timing/fight');
});

test('R3-N01 adjacent STAT atoms and bool combinators keep conservative potential reachability', () => {
  const satisfiable: Condition[] = [
    stat('GTE', '0'),
    stat('GTE', '1'),
    stat('GTE', '5'),
    stat('LTE', '0'),
    stat('LTE', '5'),
    stat('EQ', '0'),
    autoNot(stat('GTE', '1')),
    autoNot(stat('GTE', '5')),
    autoNot(stat('LTE', '0')),
    autoNot(stat('LTE', '5')),
    autoNot(stat('EQ', '0')),
    { type: 'ANY', children: [stat('GTE', '0')] },
    { type: 'ANY', children: [stat('LTE', '5')] },
    { type: 'ALL', children: [stat('GTE', '0'), stat('LTE', '5')] },
    { type: 'ALL', children: [stat('GTE', '0')] },
    { type: 'NOT', child: { type: 'ANY', children: [autoNot(stat('GTE', '0'))] } },
    { type: 'ALL', children: [] },
    { type: 'WEATHER', id: 'clear' },
    { type: 'DAY_PHASE', id: 'phase.day' },
    { type: 'EQUIPMENT_OWNED', id: 'rod.special' },
    { type: 'LEVEL', min: '1' },
    { type: 'LEVEL', min: '2' },
  ];
  for (const eligibility of satisfiable) {
    const result = run((config) => {
      addGatedPosition(config, cloneJson(eligibility));
    });
    expectNoCode(result, 'CFG02_EMPTY_POOL', '/config/positions/position.lake.dock');
    assert.equal(result.ok, true, `expected ok for ${JSON.stringify(eligibility)}, got ${formatIssues(result)}`);
  }

  const unsatisfiable: Condition[] = [
    autoNot(stat('GTE', '0')),
    { type: 'ANY', children: [] },
    { type: 'NOT', child: { type: 'ALL', children: [] } },
    { type: 'NOT', child: { type: 'LEVEL', min: '1' } },
  ];
  for (const eligibility of unsatisfiable) {
    const result = run((config) => {
      addGatedPosition(config, cloneJson(eligibility));
    });
    expectError(result, 'CFG02_EMPTY_POOL', '/config/positions/position.lake.dock');
  }
});

function autoNot(child: Condition): Condition {
  return { type: 'NOT', child };
}

test('R3-N01 weather, day phase and equipment growth conditions stay conservative on the fight bound', () => {
  for (const eligibility of [
    { type: 'WEATHER', id: 'clear' } as Condition,
    { type: 'DAY_PHASE', id: 'phase.night' } as Condition,
    { type: 'EQUIPMENT_OWNED', id: 'rod.special' } as Condition,
  ]) {
    const result = run((config) => {
      config.timing.fight.maxWorkMs = 500000;
      addHeavySpecies(config, cloneJson(eligibility));
    });
    expectError(result, 'CFG04_STAGE_WORK', '/config/timing/fight');
  }
});

test('R3-N01 truly unsatisfiable populations are still excluded from the fight work bound', () => {
  const result = run((config) => {
    config.timing.fight.maxWorkMs = 500000;
    addHeavySpecies(config, { type: 'NOT', child: { type: 'LEVEL', min: '1' } });
    addHeavySpecies2(config, { type: 'NOT', child: { type: 'ALL', children: [] } });
  });
  expectOk(result);
});

function addHeavySpecies2(config: GameConfig, eligibility: Condition): void {
  config.species['species.heavy2'] = {
    ...cloneJson(config.species['species.carp']),
    id: 'species.heavy2',
    nameKey: 'name.species.heavy2',
    combat: {
      ...cloneJson(config.species['species.carp'].combat),
      fightBaseMs: { points: [{ x: 50, y: 500000 }, { x: 199, y: 500000 }] },
    },
  };
  config.populations['population.pond.heavy2'] = {
    ...cloneJson(config.populations['population.pond.carp']),
    id: 'population.pond.heavy2',
    speciesId: 'species.heavy2',
    eligibility,
  };
}

test('R3-N01 real initial state evaluation is unchanged for STAT atoms', () => {
  const atStartTrue = run((config) => {
    config.populations['population.pond.carp'].eligibility = stat('LTE', '0');
  });
  expectOk(atStartTrue);

  const atStartFalse = run((config) => {
    config.populations['population.pond.carp'].eligibility = { type: 'NOT', child: stat('LTE', '0') };
  });
  expectError(atStartFalse, 'CFG02_NO_CATCHABLE_FISH', '/config/initial/positionId');
});

test('R3-N01 unknown is never treated as proven true for mandatory initial facts', () => {
  const result = run((config) => {
    config.regions['region.pond'].unlockCondition = { type: 'WEATHER', id: 'clear' };
  });
  expectError(result, 'CFG02_INITIAL_CONDITION', '/config/regions/region.pond/unlockCondition');
});

// ---------------------------------------------------------------------------
// R3-N02: piecewise curve max over the real weight interval (lerpCurve clamps)
// ---------------------------------------------------------------------------

function setFightCurve(config: GameConfig, points: Array<{ x: number; y: number }>): void {
  config.species['species.carp'].combat.fightBaseMs = { points };
}

// Basic reel work for the initial rod/line/position path is exactly 6000ms, so
// a curve maximum of 54000ms lands on the 60000ms fight.maxActiveMs boundary.

test('R3-N02 single-point curve entirely left of the species domain is clamped and rejected', () => {
  const result = run((config) => {
    config.timing.fight.maxWorkMs = 500000;
    setFightCurve(config, [{ x: 1, y: 500000 }]);
  });
  expectError(result, 'CFG04_STAGE_WORK', '/config/timing/fight');
});

test('R3-N02 single-point curve entirely right of the species domain is clamped and rejected', () => {
  const result = run((config) => {
    config.timing.fight.maxWorkMs = 500000;
    setFightCurve(config, [{ x: 500, y: 500000 }]);
  });
  expectError(result, 'CFG04_STAGE_WORK', '/config/timing/fight');
});

test('R3-N02 single-point constant curve below the domain stays legal within the hard limit', () => {
  const result = run((config) => {
    setFightCurve(config, [{ x: 1, y: 5000 }]);
  });
  expectOk(result);
});

test('R3-N02 clamped endpoint equal to the hard limit is legal and one millisecond over is rejected', () => {
  const equal = run((config) => {
    config.timing.fight.maxWorkMs = 100000;
    setFightCurve(config, [{ x: 1, y: 54000 }]);
  });
  expectNoCode(equal, 'CFG04_STAGE_WORK', '/config/timing/fight');
  expectOk(equal);

  const over = run((config) => {
    config.timing.fight.maxWorkMs = 100000;
    setFightCurve(config, [{ x: 1, y: 54001 }]);
  });
  expectError(over, 'CFG04_STAGE_WORK', '/config/timing/fight');
});

test('R3-N02 partially overlapping curve uses its interior peak', () => {
  const over = run((config) => {
    config.timing.fight.maxWorkMs = 100000;
    setFightCurve(config, [
      { x: 1, y: 1000 },
      { x: 100, y: 45000 },
      { x: 120, y: 60000 },
      { x: 500, y: 1000 },
    ]);
  });
  expectError(over, 'CFG04_STAGE_WORK', '/config/timing/fight');

  const within = run((config) => {
    setFightCurve(config, [
      { x: 1, y: 1000 },
      { x: 100, y: 40000 },
      { x: 500, y: 1000 },
    ]);
  });
  expectOk(within);
});

test('R3-N02 interval fully covering the curve scans every control point', () => {
  const result = run((config) => {
    config.timing.fight.maxWorkMs = 100000;
    setFightCurve(config, [
      { x: 100, y: 70000 },
      { x: 120, y: 70000 },
    ]);
  });
  expectError(result, 'CFG04_STAGE_WORK', '/config/timing/fight');
});

test('R3-N02 interior peak below the hard limit is legal', () => {
  const result = run((config) => {
    setFightCurve(config, [
      { x: 50, y: 1000 },
      { x: 120, y: 53000 },
      { x: 199, y: 1000 },
    ]);
  });
  expectOk(result);
});

test('R3-N02 smallest legal six-gram species interval evaluates interior peaks', () => {
  const result = run((config) => {
    const species = config.species['species.carp'];
    species.minWeightG = 50;
    species.maxWeightG = 55;
    species.bands = [
      { grade: 'TINY', minG: 50, maxG: 50, baseWeight: 1, shapeAlpha: 1 },
      { grade: 'SMALL', minG: 51, maxG: 51, baseWeight: 1, shapeAlpha: 1 },
      { grade: 'NORMAL', minG: 52, maxG: 52, baseWeight: 1, shapeAlpha: 1 },
      { grade: 'LARGE', minG: 53, maxG: 53, baseWeight: 1, shapeAlpha: 1 },
      { grade: 'GIANT', minG: 54, maxG: 54, baseWeight: 1, shapeAlpha: 1 },
      { grade: 'RECORD', minG: 55, maxG: 55, baseWeight: 1, shapeAlpha: 1 },
    ];
    config.timing.fight.maxWorkMs = 100000;
    setFightCurve(config, [
      { x: 50, y: 1000 },
      { x: 52, y: 54000 },
      { x: 55, y: 1000 },
    ]);
  });
  expectOk(result);

  const atLimit = run((config) => {
    const species = config.species['species.carp'];
    species.minWeightG = 50;
    species.maxWeightG = 55;
    species.bands = [
      { grade: 'TINY', minG: 50, maxG: 50, baseWeight: 1, shapeAlpha: 1 },
      { grade: 'SMALL', minG: 51, maxG: 51, baseWeight: 1, shapeAlpha: 1 },
      { grade: 'NORMAL', minG: 52, maxG: 52, baseWeight: 1, shapeAlpha: 1 },
      { grade: 'LARGE', minG: 53, maxG: 53, baseWeight: 1, shapeAlpha: 1 },
      { grade: 'GIANT', minG: 54, maxG: 54, baseWeight: 1, shapeAlpha: 1 },
      { grade: 'RECORD', minG: 55, maxG: 55, baseWeight: 1, shapeAlpha: 1 },
    ];
    config.timing.fight.maxWorkMs = 100000;
    setFightCurve(config, [{ x: 50, y: 54001 }]);
  });
  expectError(atLimit, 'CFG04_STAGE_WORK', '/config/timing/fight');
});

test('R3-N02 single-gram weight interval uses the clamped point value only', () => {
  const singleGram = (y: number): ((config: GameConfig) => void) => (config) => {
    const species = config.species['species.carp'];
    species.minWeightG = 50;
    species.maxWeightG = 50;
    species.bands = [
      { grade: 'TINY', minG: 50, maxG: 50, baseWeight: 1, shapeAlpha: 1 },
      { grade: 'SMALL', minG: 50, maxG: 50, baseWeight: 1, shapeAlpha: 1 },
      { grade: 'NORMAL', minG: 50, maxG: 50, baseWeight: 1, shapeAlpha: 1 },
      { grade: 'LARGE', minG: 50, maxG: 50, baseWeight: 1, shapeAlpha: 1 },
      { grade: 'GIANT', minG: 50, maxG: 50, baseWeight: 1, shapeAlpha: 1 },
      { grade: 'RECORD', minG: 50, maxG: 50, baseWeight: 1, shapeAlpha: 1 },
    ];
    config.timing.fight.maxWorkMs = 100000;
    setFightCurve(config, [{ x: 50, y }]);
  };
  // The malformed band layout is rejected by CFG03; this probe only observes
  // the fight-stage work result of a degenerate minX === maxX interval.
  const equal = run(singleGram(54000));
  expectNoCode(equal, 'CFG04_STAGE_WORK', '/config/timing/fight');
  const over = run(singleGram(54001));
  expectError(over, 'CFG04_STAGE_WORK', '/config/timing/fight');
});

test('R3-N02 legal zero extra fight work stays legal', () => {
  const result = run((config) => {
    setFightCurve(config, [{ x: 1, y: 0 }]);
  });
  expectOk(result);
  const flat = run((config) => {
    setFightCurve(config, [
      { x: 50, y: 0 },
      { x: 199, y: 0 },
    ]);
  });
  expectOk(flat);
});

test('R3-N02 normal work bounds and hard-limit rules are not loosened', () => {
  const equal = run((config) => {
    config.timing.fight.maxWorkMs = 100000;
    setFightCurve(config, [
      { x: 50, y: 54000 },
      { x: 199, y: 54000 },
    ]);
  });
  expectOk(equal);
  const over = run((config) => {
    config.timing.fight.maxWorkMs = 100000;
    setFightCurve(config, [
      { x: 50, y: 54001 },
      { x: 199, y: 54001 },
    ]);
  });
  expectError(over, 'CFG04_STAGE_WORK', '/config/timing/fight');
});

// ---------------------------------------------------------------------------
// R3-N03: standard oneOf branch selection for tagged unions
// ---------------------------------------------------------------------------

function addReward(config: GameConfig, id: string): void {
  config.rewards[id] = { id, items: [{ type: 'GOLD', amount: '10' }] };
}

test('R3-N03 valid EXTRA and DISCOVERY events sharing AFTER_SETTLEMENT are both accepted', () => {
  const result = run((config) => {
    addReward(config, 'reward.extra');
    addReward(config, 'reward.disc');
    config.events['event.extra'] = {
      id: 'event.extra',
      category: 'EXTRA',
      trigger: 'AFTER_SETTLEMENT',
      eligibility: all(),
      chance: 0.1,
      rewardId: 'reward.extra',
    };
    config.events['event.disc'] = {
      id: 'event.disc',
      category: 'DISCOVERY',
      trigger: 'AFTER_SETTLEMENT',
      eligibility: all(),
      chance: 0.1,
      rewardId: 'reward.disc',
    };
  });
  expectOk(result);
});

test('R3-N03 each EventDef branch has a legal passing sample', () => {
  const replacement = run((config) => {
    addReward(config, 'reward.rep');
    config.events['event.rep'] = {
      id: 'event.rep',
      category: 'REPLACEMENT',
      trigger: 'BEFORE_DRAW',
      eligibility: all(),
      chance: 0.1,
      rewardId: 'reward.rep',
      recoveryMs: 2500,
    };
  });
  expectOk(replacement);

  const environment = run(() => {});
  expectOk(environment);

  const shapes = withConfig((config) => {
    addReward(config, 'reward.extra');
    addReward(config, 'reward.disc');
    config.events['event.extra'] = {
      id: 'event.extra',
      category: 'EXTRA',
      trigger: 'AFTER_SETTLEMENT',
      eligibility: all(),
      chance: 0.1,
      rewardId: 'reward.extra',
    };
    config.events['event.disc'] = {
      id: 'event.disc',
      category: 'DISCOVERY',
      trigger: 'AFTER_SETTLEMENT',
      eligibility: all(),
      chance: 0.1,
      rewardId: 'reward.disc',
    };
    config.events['event.enc'] = {
      id: 'event.enc',
      category: 'ENCOUNTER',
      eligibility: all(),
      presentationKey: 'pres.1',
    };
  });
  const issues = shapeOf(shapes);
  assert.deepEqual(issues, [], `expected clean shapes, got ${shapeCodes(issues)}`);
});

test('R3-N03 wrong category is an unknown union tag', () => {
  const config = withConfig((c) => {
    c.events['event.bad'] = {
      id: 'event.bad',
      category: 'NOPE',
      eligibility: all(),
    } as unknown as GameConfig['events'][string];
  });
  const issues = shapeOf(config);
  expectShapeIssue(issues, 'SCHEMA_UNION_TAG', '/config/events/event.bad/category');
});

test('R3-N03 correct category with a wrong trigger falls back to full oneOf matching', () => {
  const config = withConfig((c) => {
    addReward(c, 'reward.disc');
    c.events['event.bad'] = {
      id: 'event.bad',
      category: 'DISCOVERY',
      trigger: 'BEFORE_DRAW',
      eligibility: all(),
      chance: 0.1,
      rewardId: 'reward.disc',
    } as unknown as GameConfig['events'][string];
  });
  const issues = shapeOf(config);
  expectShapeIssue(issues, 'SCHEMA_ONEOF', '/config/events/event.bad');
  expectNoShapeCode(issues, 'SCHEMA_UNION_TAG');
});

test('R3-N03 missing discriminator fields are rejected without a false tag report', () => {
  const missingTrigger = withConfig((c) => {
    addReward(c, 'reward.disc');
    c.events['event.bad'] = {
      id: 'event.bad',
      category: 'DISCOVERY',
      eligibility: all(),
      chance: 0.1,
      rewardId: 'reward.disc',
    } as unknown as GameConfig['events'][string];
  });
  const missingTriggerIssues = shapeOf(missingTrigger);
  expectShapeIssue(missingTriggerIssues, 'SCHEMA_ONEOF', '/config/events/event.bad');

  const missingCategory = withConfig((c) => {
    addReward(c, 'reward.disc');
    c.events['event.bad'] = {
      id: 'event.bad',
      trigger: 'AFTER_SETTLEMENT',
      eligibility: all(),
      chance: 0.1,
      rewardId: 'reward.disc',
    } as unknown as GameConfig['events'][string];
  });
  const missingCategoryIssues = shapeOf(missingCategory);
  expectShapeIssue(missingCategoryIssues, 'SCHEMA_ONEOF', '/config/events/event.bad');
});

test('R3-N03 cross-variant fields stay rejected without reordering branches', () => {
  const extraWithRecovery = withConfig((c) => {
    addReward(c, 'reward.extra');
    c.events['event.extra'] = {
      id: 'event.extra',
      category: 'EXTRA',
      trigger: 'AFTER_SETTLEMENT',
      eligibility: all(),
      chance: 0.1,
      rewardId: 'reward.extra',
      recoveryMs: 2500,
    } as unknown as GameConfig['events'][string];
  });
  expectShapeIssue(shapeOf(extraWithRecovery), 'SCHEMA_UNKNOWN_FIELD', '/config/events/event.extra/recoveryMs');

  const discoveryWithRegion = withConfig((c) => {
    addReward(c, 'reward.disc');
    c.events['event.disc'] = {
      id: 'event.disc',
      category: 'DISCOVERY',
      trigger: 'AFTER_SETTLEMENT',
      eligibility: all(),
      chance: 0.1,
      rewardId: 'reward.disc',
      regionId: 'region.pond',
    } as unknown as GameConfig['events'][string];
  });
  expectShapeIssue(shapeOf(discoveryWithRegion), 'SCHEMA_UNKNOWN_FIELD', '/config/events/event.disc/regionId');

  const encounterWithTrigger = withConfig((c) => {
    c.events['event.enc'] = {
      id: 'event.enc',
      category: 'ENCOUNTER',
      trigger: 'AFTER_SETTLEMENT',
      eligibility: all(),
      presentationKey: 'pres.1',
    } as unknown as GameConfig['events'][string];
  });
  expectShapeIssue(shapeOf(encounterWithTrigger), 'SCHEMA_UNKNOWN_FIELD', '/config/events/event.enc/trigger');
});

test('R3-N03 other discriminated unions keep standard oneOf semantics', () => {
  const rewards = withConfig((c) => {
    c.cosmetics['cosmetic.title'] = { id: 'cosmetic.title', kind: 'TITLE', nameKey: 'name.cosmetic.title' };
    c.discoveries['disc.one'] = {
      id: 'disc.one',
      hidden: false,
      condition: all(),
      unlockRegionIds: [],
      unlockPositionIds: [],
      logKey: 'log.one',
    };
    c.rewards['reward.all'] = {
      id: 'reward.all',
      items: [
        { type: 'GOLD', amount: '1' },
        { type: 'XP', amount: '1' },
        { type: 'BAIT', baitId: 'bait.consumable', count: '1' },
        { type: 'EQUIPMENT', equipmentId: 'rod.basic' },
        { type: 'DISCOVERY', discoveryId: 'disc.one' },
        { type: 'COSMETIC', cosmeticId: 'cosmetic.title' },
      ],
    };
  });
  const rewardIssues = shapeOf(rewards);
  assert.deepEqual(rewardIssues, [], `expected clean reward shapes, got ${shapeCodes(rewardIssues)}`);

  const unknownReward = withConfig((c) => {
    c.rewards['reward.bad'] = {
      id: 'reward.bad',
      items: [{ type: 'NOPE', amount: '1' } as unknown as GameConfig['rewards'][string]['items'][number]],
    };
  });
  expectShapeIssue(shapeOf(unknownReward), 'SCHEMA_UNION_TAG', '/config/rewards/reward.bad/items/0/type');

  const items = withConfig((c) => {
    c.offers['offer.rod'] = {
      id: 'offer.rod',
      item: { kind: 'ROD', id: 'rod.basic' },
      priceGold: '10',
      condition: all(),
      enabled: true,
    };
    c.offers['offer.line'] = {
      id: 'offer.line',
      item: { kind: 'LINE', id: 'line.basic' },
      priceGold: '10',
      condition: all(),
      enabled: true,
    };
  });
  const itemIssues = shapeOf(items);
  assert.deepEqual(itemIssues, [], `expected clean item refs, got ${shapeCodes(itemIssues)}`);

  const unknownItem = withConfig((c) => {
    c.offers['offer.bad'] = {
      id: 'offer.bad',
      item: { kind: 'NOPE', id: 'rod.basic' } as unknown as GameConfig['offers'][string]['item'],
      priceGold: '10',
      condition: all(),
      enabled: true,
    };
  });
  expectShapeIssue(shapeOf(unknownItem), 'SCHEMA_UNION_TAG', '/config/offers/offer.bad/item/kind');

  const modifiers = withConfig((c) => {
    const environment = c.events['event.env'] as Extract<GameConfig['events'][string], { category: 'ENVIRONMENT' }>;
    environment.modifiers = [
      { channel: 'ACTIVITY', factor: 1.1, regionId: 'region.pond' },
      { channel: 'PROHIBIT', regionId: 'region.pond', speciesId: 'species.carp' },
    ];
  });
  const modifierIssues = shapeOf(modifiers);
  assert.deepEqual(modifierIssues, [], `expected clean modifiers, got ${shapeCodes(modifierIssues)}`);

  const unknownModifier = withConfig((c) => {
    const environment = c.events['event.env'] as Extract<GameConfig['events'][string], { category: 'ENVIRONMENT' }>;
    environment.modifiers = [
      { channel: 'NOPE', regionId: 'region.pond' } as unknown as (typeof environment.modifiers)[number],
    ];
  });
  expectShapeIssue(shapeOf(unknownModifier), 'SCHEMA_UNION_TAG', '/config/events/event.env/modifiers/0/channel');

  const mixedCondition = withConfig((c) => {
    c.rods['rod.basic'].useCondition = { type: 'LEVEL', min: '1', children: [] } as unknown as Condition;
  });
  expectShapeIssue(shapeOf(mixedCondition), 'SCHEMA_UNKNOWN_FIELD', '/config/rods/rod.basic/useCondition/children');

  const rawText = validateRawShape({ format: 'JSON_TEXT', manifestJson: '{}', configJson: '{}' }, '');
  assert.deepEqual(rawText, [], `expected clean JSON_TEXT raw input, got ${shapeCodes(rawText)}`);
  const rawParsedShape = validateRawShape({ format: 'PARSED_PACK', pack: cloneJson(makePack(FORMAL)) }, '');
  assert.deepEqual(rawParsedShape, [], `expected clean PARSED_PACK raw input, got ${shapeCodes(rawParsedShape)}`);
  const rawUnknown = validateRawShape({ format: 'NOPE' }, '');
  expectShapeIssue(rawUnknown, 'SCHEMA_UNION_TAG', '/format');
});

test('R3-N03 condition depth and node budgets keep their exact boundaries', () => {
  const depth32 = ((): Condition => {
    let node: Condition = all();
    for (let index = 1; index < 32; index += 1) node = { type: 'NOT', child: node };
    return node;
  })();
  const atDepth = run((config) => {
    config.populations['population.pond.deep'] = {
      ...cloneJson(config.populations['population.pond.carp']),
      id: 'population.pond.deep',
      baseWeight: 0,
      eligibility: depth32,
    };
  });
  expectOk(atDepth);

  const depth33 = ((): Condition => {
    let node: Condition = all();
    for (let index = 1; index < 33; index += 1) node = { type: 'NOT', child: node };
    return node;
  })();
  const overDepth = run((config) => {
    config.populations['population.pond.deep'] = {
      ...cloneJson(config.populations['population.pond.carp']),
      id: 'population.pond.deep',
      baseWeight: 0,
      eligibility: depth33,
    };
  });
  expectError(overDepth, 'CFG05_CONDITION_DEPTH', '/config/populations/population.pond.deep/eligibility');

  const wide = (children: number): Condition => {
    const kids: Condition[] = [];
    for (let index = 0; index < children; index += 1) kids.push(stat('GTE', '0'));
    return { type: 'ALL', children: kids };
  };
  const atNodes = run((config) => {
    config.populations['population.pond.deep'] = {
      ...cloneJson(config.populations['population.pond.carp']),
      id: 'population.pond.deep',
      baseWeight: 0,
      eligibility: wide(1023),
    };
  });
  expectOk(atNodes);

  const overNodes = run((config) => {
    config.populations['population.pond.deep'] = {
      ...cloneJson(config.populations['population.pond.carp']),
      id: 'population.pond.deep',
      baseWeight: 0,
      eligibility: wide(1024),
    };
  });
  expectError(overNodes, 'CFG05_CONDITION_NODES', '/config/populations/population.pond.deep/eligibility');
});

// ---------------------------------------------------------------------------
// R3-N04: probability channel bounds require a positive maximum
// ---------------------------------------------------------------------------

test('R3-N04 speciesBounds, gradeBounds and colorBounds reject a zero maximum', () => {
  for (const channel of ['speciesBounds', 'gradeBounds', 'colorBounds'] as const) {
    const result = run((config) => {
      config.probability[channel] = { min: 0, max: 0 };
    });
    expectError(result, 'CFG03_BOUNDS', `/config/probability/${channel}`);
    for (const other of ['speciesBounds', 'gradeBounds', 'colorBounds'] as const) {
      if (other !== channel) expectNoCode(result, 'CFG03_BOUNDS', `/config/probability/${other}`);
    }
  }
});

test('R3-N04 zero lower bound with positive upper bound and positive equal bounds stay legal', () => {
  const zeroMin = run((config) => {
    config.probability.speciesBounds = { min: 0, max: 2 };
    config.probability.gradeBounds = { min: 0, max: 2 };
    config.probability.colorBounds = { min: 0, max: 2 };
  });
  expectOk(zeroMin);

  const equalPositive = run((config) => {
    config.probability.speciesBounds = { min: 2, max: 2 };
    config.probability.gradeBounds = { min: 2, max: 2 };
    config.probability.colorBounds = { min: 2, max: 2 };
  });
  expectOk(equalPositive);
});

test('R3-N04 negative and inverted channel bounds stay rejected with field paths', () => {
  for (const channel of ['speciesBounds', 'gradeBounds', 'colorBounds'] as const) {
    const negative = run((config) => {
      config.probability[channel] = { min: -1, max: 2 };
    });
    expectError(negative, 'CFG03_BOUNDS', `/config/probability/${channel}`);

    const inverted = run((config) => {
      config.probability[channel] = { min: 3, max: 2 };
    });
    expectError(inverted, 'CFG03_BOUNDS', `/config/probability/${channel}`);
  }
});

test('R3-N04 activity bounds stay closed and no other multiplier becomes strictly positive', () => {
  const activity = run((config) => {
    config.probability.activityBounds = { min: 0, max: 0 };
  });
  expectError(activity, 'CFG03_BOUNDS', '/config/probability/activityBounds');

  const timingActivity = run((config) => {
    config.timing.activity = { min: 0, max: 0 };
  });
  expectError(timingActivity, 'CFG04_DURATION_ORDER', '/config/timing/activity');

  const explicitZeros = run((config) => {
    config.populations['population.pond.zero'] = {
      ...cloneJson(config.populations['population.pond.carp']),
      id: 'population.pond.zero',
      baseWeight: 0,
    };
    config.species['species.carp'].bands[0].baseWeight = 0;
    config.populations['population.pond.carp'].gradeMultipliers = { LARGE: 0 };
    addReward(config, 'reward.zero');
    config.events['event.zero'] = {
      id: 'event.zero',
      category: 'EXTRA',
      trigger: 'AFTER_SETTLEMENT',
      eligibility: all(),
      chance: 0,
      rewardId: 'reward.zero',
    };
  });
  expectOk(explicitZeros);
});
