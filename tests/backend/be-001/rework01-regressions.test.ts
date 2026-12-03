import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Condition, ConfigRawInput, ConfigValidation, GameConfig } from '@idle-fishing/contracts';
import { cloneJson, makePack, mutatePack, rawParsed } from './config-fixtures.ts';
import {
  canonicalStringify,
  ConfigVersionResolver,
  CONFIG_RAW_INPUT_SCHEMA,
  CONFIG_PACK_INPUT_SCHEMA,
  CONFIG_MANIFEST_SCHEMA,
  GAME_CONFIG_SCHEMA,
  JSON_SCHEMA_DEFS,
  JsonSchemaValidator,
  validateConfig,
  validateConfigForTesting,
  versionKey,
} from '../../../packages/game-config/src/index.ts';

type Mutator = (config: GameConfig) => void;

function all(): Condition {
  return { type: 'ALL', children: [] };
}

function run(mutator: Mutator, experiment = true): ConfigValidation {
  return validateConfig(rawParsed(mutatePack(mutator, { experiment })), experiment ? 'DEVELOPMENT' : 'RELEASE');
}

function issuesOf(result: ConfigValidation): readonly { path: string; code: string; severity: string }[] {
  return result.ok ? result.data.issues : result.error.issues;
}

function has(result: ConfigValidation, code: string, pathPrefix?: string): boolean {
  return issuesOf(result).some((issue) => issue.code === code && (pathPrefix === undefined || issue.path.startsWith(pathPrefix)));
}

function rawWith(mutate: (config: GameConfig) => void): ConfigRawInput {
  const pack = makePack();
  const config = cloneJson(pack.config);
  mutate(config);
  return { format: 'PARSED_PACK', pack: { manifest: pack.manifest, config } };
}

test('R01-STRICT negative zero yields a structured issue instead of an exception', () => {
  const raw = rawWith((config) => {
    (config.timing.wait as unknown as Record<string, unknown>)['minWorkMs'] = -0;
  });
  const result = validateConfig(raw, 'RELEASE');
  assert.equal(result.ok, false);
  assert.equal(has(result, 'SCHEMA_NUMBER', '/config/timing/wait/minWorkMs'), true);

  const jsonText = JSON.stringify(makePack().config).replace('"minWorkMs":0', '"minWorkMs":-0');
  const fromText = validateConfig(
    { format: 'JSON_TEXT', manifestJson: JSON.stringify(makePack().manifest), configJson: jsonText },
    'DEVELOPMENT'
  );
  assert.equal(fromText.ok, false);
  assert.equal(has(fromText, 'SCHEMA_NUMBER'), true);
});

test('R01-STRICT sparse arrays are rejected and never serialized as invalid JSON', () => {
  const sparse: string[] = [];
  sparse[1] = 'tag.x';
  assert.throws(() => canonicalStringify(sparse), /sparse array/);
  const raw = rawWith((config) => {
    config.species['species.carp']!.compatibilityTags = sparse;
  });
  const result = validateConfig(raw, 'RELEASE');
  assert.equal(result.ok, false);
  assert.equal(has(result, 'SCHEMA_SPARSE'), true);
});

test('R01-STRICT non-plain objects, undefined elements, bigint and cycles are rejected', () => {
  const dateRaw = rawWith((config) => {
    (config as unknown as Record<string, unknown>)['cosmetics'] = new Date();
  });
  assert.equal(validateConfig(dateRaw, 'RELEASE').ok, false);

  const mapRaw = rawWith((config) => {
    (config as unknown as Record<string, unknown>)['cosmetics'] = new Map();
  });
  assert.equal(validateConfig(mapRaw, 'RELEASE').ok, false);

  const undefinedElement = rawWith((config) => {
    (config.species['species.carp']!.compatibilityTags as unknown[]).push(undefined);
  });
  assert.equal(validateConfig(undefinedElement, 'RELEASE').ok, false);

  const bigintRaw = rawWith((config) => {
    (config.economy as unknown as Record<string, unknown>)['minSaleGold'] = 1n;
  });
  assert.equal(validateConfig(bigintRaw, 'RELEASE').ok, false);

  const cycle = makePack();
  const cyclic: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  cyclic['self'] = cyclic;
  cyclic['id'] = 'x';
  const cyclicRaw: ConfigRawInput = { format: 'PARSED_PACK', pack: { manifest: cycle.manifest, config: { ...cycle.config, cosmetics: cyclic } } };
  const cycleResult = validateConfig(cyclicRaw, 'RELEASE');
  assert.equal(cycleResult.ok, false);
  assert.equal(has(cycleResult, 'SCHEMA_CYCLE'), true);
});

test('R01-STRICT raw/pack/top-level extra fields and dangerous keys are rejected', () => {
  const pack = makePack();
  const parsedExtra = validateConfig(
    { format: 'PARSED_PACK', extraTopLevel: 1, pack: { manifest: pack.manifest, config: pack.config, extraPackField: 2 } } as unknown as ConfigRawInput,
    'RELEASE'
  );
  assert.equal(parsedExtra.ok, false);
  assert.equal(has(parsedExtra, 'SCHEMA_UNKNOWN_FIELD', '/extraTopLevel'), true);
  assert.equal(has(parsedExtra, 'SCHEMA_UNKNOWN_FIELD', '/pack/extraPackField'), true);

  const jsonExtra = validateConfig(
    { format: 'JSON_TEXT', manifestJson: '{}', configJson: '{}', extra: true } as unknown as ConfigRawInput,
    'RELEASE'
  );
  assert.equal(jsonExtra.ok, false);

  const dangerous = rawWith((config) => {
    const dict: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
    dict['__proto__'] = 1;
    (config as unknown as Record<string, unknown>)['cosmetics'] = dict;
  });
  const dangerousResult = validateConfig(dangerous, 'RELEASE');
  assert.equal(dangerousResult.ok, false);
  assert.equal(has(dangerousResult, 'FORBIDDEN_KEY'), true);
});

test('R01-SCHEMA exported schemas are standard JSON Schema and drive validation', () => {
  for (const schema of [GAME_CONFIG_SCHEMA, CONFIG_MANIFEST_SCHEMA, CONFIG_PACK_INPUT_SCHEMA, CONFIG_RAW_INPUT_SCHEMA]) {
    assert.equal(schema['$schema'], 'https://json-schema.org/draft/2020-12/schema');
    assert.ok(schema['$defs'] !== undefined);
    assert.equal(typeof JSON.stringify(schema), 'string');
  }
  for (const [name, node] of Object.entries(JSON_SCHEMA_DEFS)) {
    const record = node as Record<string, unknown>;
    if (Array.isArray(record.oneOf)) {
      const branches = record.oneOf as Array<Record<string, unknown>>;
      assert.ok(branches.length > 0, `${name} oneOf must have branches`);
      for (const branch of branches) assert.ok(branch['$ref'] !== undefined || branch.properties !== undefined, `${name} oneOf branch`);
    }
    if (record.type === 'object') {
      assert.ok('additionalProperties' in record, `${name} object must set additionalProperties`);
    }
  }
  const validator = new JsonSchemaValidator(JSON_SCHEMA_DEFS);
  const pack = makePack();
  assert.deepEqual(validator.validate(CONFIG_RAW_INPUT_SCHEMA, { format: 'PARSED_PACK', pack }, ''), []);
  const extra = validator.validate(CONFIG_RAW_INPUT_SCHEMA, { format: 'PARSED_PACK', pack, xtra: 1 }, '');
  assert.ok(extra.some((issue) => issue.code === 'SCHEMA_UNKNOWN_FIELD'));
});

test('R01-VER registration and activation are separated and failures have no side effects', () => {
  const v1 = makePack({ experiment: false, configVersion: 'cfg.v1' });
  const v2 = makePack({ experiment: false, configVersion: 'cfg.v2' });
  const resolver = new ConfigVersionResolver('RELEASE');
  assert.equal(resolver.register(v1).ok, true);
  assert.equal(resolver.activate(v1.manifest.version).ok, true);
  assert.equal(resolver.current().version.configVersion, 'cfg.v1');

  assert.equal(resolver.register(v2).ok, true);
  assert.equal(resolver.current().version.configVersion, 'cfg.v1', 'registration must not switch current');

  const forged = cloneJson(v2);
  forged.config.initial.rodId = 'rod.missing';
  const beforeSize = resolver.size();
  const rejected = resolver.register(forged as unknown as never);
  assert.equal(rejected.ok, false);
  assert.equal(resolver.size(), beforeSize);
  assert.equal(resolver.current().version.configVersion, 'cfg.v1');

  const missing = resolver.activate({ schemaVersion: 1, configVersion: 'cfg.nope', engineVersion: 'engine.v0.3' });
  assert.equal(missing.ok, false);
  assert.equal(resolver.current().version.configVersion, 'cfg.v1');
});

test('R01-VER RELEASE resolver rejects manifest/config experiment mismatch and forged packs', () => {
  const pack = makePack({ experiment: false });
  const forged = cloneJson(pack);
  forged.config.experiment = true;
  const resolver = new ConfigVersionResolver('RELEASE');
  const rejected = resolver.register(forged as unknown as never);
  assert.equal(rejected.ok, false);
  assert.equal(resolver.size(), 0);
});

test('R01-VER version keys are structured and cannot collide', () => {
  assert.notEqual(
    versionKey({ schemaVersion: 1, configVersion: 'cfg.a.b', engineVersion: 'engine.c' }),
    versionKey({ schemaVersion: 1, configVersion: 'cfg.a', engineVersion: 'engine.b.c' })
  );
});

test('R01-LEG formal mapping is empty; fixture mappings stay in the non-release test entry', () => {
  const legacyPack = makePack({ experiment: false, legacyRulesetVersion: 'legacy.ruleset.v0.2' });
  assert.equal(validateConfig(rawParsed(legacyPack), 'RELEASE').ok, false);
  assert.equal(
    validateConfigForTesting(rawParsed(legacyPack), 'DEVELOPMENT', { 'legacy.ruleset.v0.2': 'engine.v0.3' }).ok,
    true
  );
});

test('R01-SNAP issues and snapshots are deeply frozen', () => {
  const okResult = validateConfig(rawParsed(makePack()), 'DEVELOPMENT');
  assert.equal(okResult.ok, true);
  if (!okResult.ok) return;
  assert.equal(Object.isFrozen(okResult.data.issues), true);
  for (const issue of okResult.data.issues) assert.equal(Object.isFrozen(issue), true);
  assert.equal(Object.isFrozen(okResult.data.config.species), true);

  const bad = validateConfig(rawWith((config) => { config.initial.rodId = 'rod.missing'; }), 'RELEASE');
  assert.equal(bad.ok, false);
  if (bad.ok) return;
  assert.equal(Object.isFrozen(bad.error.issues), true);
  for (const issue of bad.error.issues) assert.equal(Object.isFrozen(issue), true);
});

test('R01-COND deep condition input is rejected by the depth guard without crashing', () => {
  const result = run((config) => {
    let node: unknown = { type: 'LEVEL', min: '1' };
    for (let i = 0; i < 600; i += 1) node = { type: 'ALL', children: [node] };
    (config.rods['rod.basic']! as unknown as { useCondition: unknown }).useCondition = node;
  });
  assert.equal(result.ok, false);
  assert.ok(has(result, 'SCHEMA_DEPTH') || has(result, 'CFG05_CONDITION_DEPTH'));
});

test('R01-COND condition scope matrix: population allows CURRENT_*, region unlock rejects FISH_*', () => {
  const populationContext = run((config) => {
    config.populations['population.pond.carp']!.eligibility = { type: 'CURRENT_REGION', id: 'region.pond' };
  });
  assert.equal(populationContext.ok, true);

  const regionContext = run((config) => {
    config.regions['region.pond']!.unlockCondition = { type: 'FISH_WEIGHT', cmp: 'GTE', weightG: 100 };
  });
  assert.equal(regionContext.ok, false);
  assert.equal(has(regionContext, 'CFG05_CONDITION_SCOPE'), true);
});

test('R01-COND encounter allows FISH_* but not OUTCOME; discovery rejects ELIGIBLE_ATTEMPTS', () => {
  const encounter = run((config) => {
    config.events['event.enc'] = {
      id: 'event.enc', category: 'ENCOUNTER', eligibility: { type: 'FISH_SPECIES', id: 'species.carp' }, presentationKey: 'present',
    };
  });
  assert.equal(encounter.ok, true);

  const encounterOutcome = run((config) => {
    config.events['event.enc'] = {
      id: 'event.enc', category: 'ENCOUNTER', eligibility: { type: 'OUTCOME', value: 'SUCCESS' }, presentationKey: 'present',
    };
  });
  assert.equal(encounterOutcome.ok, false);
  assert.equal(has(encounterOutcome, 'CFG05_CONDITION_SCOPE'), true);

  const discovery = run((config) => {
    config.discoveries['discovery.x'] = {
      id: 'discovery.x', hidden: true, condition: { type: 'ELIGIBLE_ATTEMPTS', pityId: 'pity.x', min: '1' },
      unlockRegionIds: [], unlockPositionIds: [], logKey: 'log.x',
    };
  });
  assert.equal(discovery.ok, false);
  assert.equal(has(discovery, 'CFG05_CONDITION_SCOPE'), true);
});

test('R01-COND TEMP_POPULATION is validated like a normal population', () => {
  const result = run((config) => {
    const envEvent = config.events['event.env'] as unknown as { modifiers: unknown[] };
    envEvent.modifiers.push({
      channel: 'TEMP_POPULATION',
      regionId: 'region.pond',
      population: {
        id: 'population.temp', positionId: 'position.pond.shore', speciesId: 'species.carp',
        baseWeight: -5, activityMultiplier: 1, gradeMultipliers: {}, colorMultipliers: {},
        environmentProfileId: 'env.pond', eligibility: { type: 'REGION_UNLOCKED', id: 'region.missing' },
      },
    });
  });
  assert.equal(result.ok, false);
  assert.equal(has(result, 'CFG03_NEGATIVE_WEIGHT'), true);
  assert.equal(has(result, 'REF_MISSING'), true);
});

test('R01-RES discrete resolution: moderate alpha passes, extreme alpha is rejected, single-gram passes', () => {
  const moderate = run((config) => { config.species['species.carp']!.bands[0]!.shapeAlpha = 1000; });
  assert.equal(moderate.ok, true);
  const extreme = run((config) => { config.species['species.carp']!.bands[0]!.shapeAlpha = 9e15; });
  assert.equal(extreme.ok, false);
  assert.equal(has(extreme, 'CFG03_RESOLUTION'), true);
  const single = run((config) => {
    const species = config.species['species.carp']!;
    species.bands = [
      { grade: 'TINY', minG: 50, maxG: 50, baseWeight: 1, shapeAlpha: 1 },
      { grade: 'SMALL', minG: 51, maxG: 80, baseWeight: 1, shapeAlpha: 1 },
      { grade: 'NORMAL', minG: 81, maxG: 100, baseWeight: 1, shapeAlpha: 1 },
      { grade: 'LARGE', minG: 101, maxG: 130, baseWeight: 1, shapeAlpha: 1 },
      { grade: 'GIANT', minG: 131, maxG: 160, baseWeight: 1, shapeAlpha: 1 },
      { grade: 'RECORD', minG: 161, maxG: 199, baseWeight: 1, shapeAlpha: 1 },
    ];
  });
  assert.equal(single.ok, true);
});

test('R01-ECO zero weights and zero activity remain legal when not the only population', () => {
  function zeroPopulation(config: GameConfig, colorId: string): void {
    config.populations['population.pond.zero'] = {
      id: 'population.pond.zero', positionId: 'position.pond.shore', speciesId: 'species.carp',
      baseWeight: 0, activityMultiplier: 0, gradeMultipliers: { TINY: 0 }, colorMultipliers: { [colorId]: 0 },
      environmentProfileId: 'env.pond', eligibility: all(),
    };
  }

  const original = run((config) => zeroPopulation(config, 'normal'));
  assert.equal(original.ok, false);
  assert.equal(has(original, 'CFG03_NORMAL_COLOR_WEIGHT', '/config/populations/population.pond.zero/colorMultipliers/normal'), true);

  const result = run((config) => {
    const colors = config.species['species.carp'].colors;
    colors.push({ ...colors[0], id: 'gold' });
    zeroPopulation(config, 'gold');
  });
  assert.equal(result.ok, true);
});

test('R01-ECO legal zero values (initial gold, fail XP cap) are accepted', () => {
  const result = run((config) => {
    config.initial.gold = '0';
    config.growth.failXpCap = '0';
    config.species['species.carp']!.xp.milestoneXp = { RECORD: '0' };
  });
  assert.equal(result.ok, true);
});

test('R01-ECO physical limit equality is accepted', () => {
  const result = run((config) => {
    const combat = config.species['species.carp']!.combat;
    combat.referenceG = 50;
    combat.sustainN = 100;
    combat.burstExtraN = 0;
    combat.sustainExponent = 0;
    combat.burstExponent = 0;
    config.rods['rod.basic']!.capacityN = 100;
    config.lines['line.basic']!.capacityN = 100;
  });
  assert.equal(result.ok, true);
});

test('R01-SHOP disabled historical offers may coexist with one enabled offer', () => {
  const result = run((config) => {
    config.offers['offer.bait.old'] = {
      id: 'offer.bait.old', item: { kind: 'BAIT', id: 'bait.consumable' }, priceGold: '999',
      condition: all(), enabled: false,
    };
  });
  assert.equal(result.ok, true);
});

test('R01-AD all premium baits may share one daily group with limit 1', () => {
  const result = run((config) => {
    config.baits['bait.consumable2'] = { ...cloneJson(config.baits['bait.consumable']!), id: 'bait.consumable2' };
    config.baits['bait.consumable']!.adSupplyTier = 'tier.premium';
    config.baits['bait.consumable2']!.adSupplyTier = 'tier.premium';
    config.ads.baitSupply = {
      'bait.consumable': { count: '1', quotaGroup: 'group.premium', dailyLimit: 1 },
      'bait.consumable2': { count: '1', quotaGroup: 'group.premium', dailyLimit: 1 },
    };
  });
  assert.equal(result.ok, true);
});

test('R01-EQUIP equipment rewards cover rods/lines/reusable baits; pity targets only special rods', () => {
  const equipment = run((config) => {
    config.rewards['reward.line'] = { id: 'reward.line', items: [{ type: 'EQUIPMENT', equipmentId: 'line.basic' }] };
    config.rewards['reward.reuse'] = { id: 'reward.reuse', items: [{ type: 'EQUIPMENT', equipmentId: 'bait.reusable' }] };
    config.rewards['reward.rod'] = { id: 'reward.rod', items: [{ type: 'EQUIPMENT', equipmentId: 'rod.special' }] };
  });
  assert.equal(equipment.ok, true);

  const consumableReward = run((config) => {
    config.rewards['reward.bad'] = { id: 'reward.bad', items: [{ type: 'EQUIPMENT', equipmentId: 'bait.consumable' }] };
  });
  assert.equal(consumableReward.ok, false);

  const specialPity = run((config) => {
    config.pity['pity.rod'] = {
      id: 'pity.rod', eligible: all(), targetEquipmentId: 'rod.special',
      curve: { points: [{ x: 0, y: 1 }, { x: 10, y: 2 }] }, maxMultiplier: 2,
    };
  });
  assert.equal(specialPity.ok, true);

  const linePity = run((config) => {
    config.pity['pity.line'] = {
      id: 'pity.line', eligible: all(), targetEquipmentId: 'line.basic',
      curve: { points: [{ x: 0, y: 1 }, { x: 10, y: 2 }] }, maxMultiplier: 2,
    };
  });
  assert.equal(linePity.ok, false);
});

test('R01-SPEED speedMultiplier = 1 is legal', () => {
  const result = run((config) => { config.ads.speedMultiplier = 1; });
  assert.equal(result.ok, true);
});

test('R01-PATH byWeather negative activity reports the exact byWeather pointer', () => {
  const result = run((config) => {
    config.environment['env.pond']!.byWeather['clear']!.activity = -1;
  });
  assert.equal(result.ok, false);
  assert.equal(has(result, 'CFG03_NEGATIVE_WEIGHT', '/config/environment/env.pond/byWeather/clear/activity'), true);
});

test('R01-INI initial geometry equality at the physical limit is legal', () => {
  const result = run((config) => {
    config.lines['line.basic']!.lengthM = 5 / 0.9;
  });
  assert.equal(result.ok, true);
});
