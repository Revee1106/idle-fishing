import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Condition, ConfigValidation, GameConfig } from '@idle-fishing/contracts';
import { mutatePack, rawParsed } from './config-fixtures.ts';
import { validateConfig } from '../../../packages/game-config/src/index.ts';

type Mutator = (config: GameConfig) => void;
type RodDef = GameConfig['rods'][string];
type RewardDef = GameConfig['rewards'][string];
type AchievementDef = GameConfig['achievements'][string];
type TankDef = GameConfig['tanks'][string];

function all(): Condition {
  return { type: 'ALL', children: [] };
}

function run(mutator: Mutator): ConfigValidation {
  return validateConfig(rawParsed(mutatePack(mutator)), 'DEVELOPMENT');
}

function issuesOf(result: ConfigValidation): readonly { path: string; code: string; severity: string }[] {
  return result.ok ? result.data.issues : result.error.issues;
}

function codes(result: ConfigValidation): string[] {
  return issuesOf(result).map((issue) => issue.code);
}

function expectError(mutator: Mutator, code: string, pathPrefix?: string): void {
  const result = run(mutator);
  const issues = issuesOf(result);
  assert.equal(result.ok, false, `expected ${code}`);
  assert.ok(
    issues.some((issue) => issue.code === code && (pathPrefix === undefined || issue.path.startsWith(pathPrefix))),
    `expected ${code}${pathPrefix ?? ''}, got ${issues.map((issue) => `${issue.code}@${issue.path}`).join('; ')}`
  );
}

test('CFG-01 baseline fixture is a valid experimental configuration', () => {
  const result = run(() => {});
  assert.equal(result.ok, true);
  assert.deepEqual(codes(result), ['CFG_WARN_EXPERIMENT_PACK']);
});

test('CFG-T01a dictionary key must equal the object id', () => {
  expectError((config) => {
    config.baits['bait.alias'] = { ...config.baits['bait.free']! };
  }, 'CFG01_ID_KEY_MISMATCH', '/config/baits/bait.alias/id');
});

test('CFG-T01b missing references are reported with JSON Pointer paths', () => {
  expectError((config) => {
    config.initial.rodId = 'rod.missing';
  }, 'REF_MISSING', '/config/initial/rodId');
  expectError((config) => {
    config.positions['position.pond.shore']!.regionId = 'region.missing';
  }, 'REF_MISSING', '/config/positions/position.pond.shore/regionId');
});

test('CFG-T01c normal rods cannot have luck; special rods cannot be sold in offers', () => {
  expectError((config) => {
    config.rods['rod.basic']!.statBonus.luck = '1';
  }, 'CFG01_NORMAL_ROD_LUCK');
  expectError((config) => {
    config.offers['offer.special'] = {
      id: 'offer.special',
      item: { kind: 'ROD', id: 'rod.special' },
      priceGold: '10',
      condition: all(),
      enabled: true,
    };
  }, 'CFG01_SPECIAL_ROD_OFFER');
});

test('CFG-T01d condition references are validated', () => {
  expectError((config) => {
    const offer = config.offers['offer.bait']! as unknown as { condition: Condition };
    offer.condition = { type: 'REGION_UNLOCKED', id: 'region.missing' };
  }, 'REF_MISSING', '/config/offers/offer.bait/condition/id');
});

test('CFG-T05a region unlock cycles are rejected', () => {
  expectError((config) => {
    config.regions['region.pond']!.unlockCondition = { type: 'REGION_UNLOCKED', id: 'region.pond' };
  }, 'CFG05_UNLOCK_CYCLE');
});

test('CFG-T05b reward conversion cycles are rejected', () => {
  expectError((config) => {
    config.rewards['reward.a'] = {
      id: 'reward.a',
      items: [{ type: 'EQUIPMENT', equipmentId: 'rod.special', duplicateRewardId: 'reward.b' }],
    };
    config.rewards['reward.b'] = {
      id: 'reward.b',
      items: [{ type: 'EQUIPMENT', equipmentId: 'rod.special', duplicateRewardId: 'reward.a' }],
    };
  }, 'CFG05_REWARD_CYCLE');
});

test('CFG-T05c condition depth and node budgets are enforced', () => {
  expectError((config) => {
    let node: unknown = { type: 'LEVEL', min: '1' };
    for (let i = 0; i < 40; i += 1) node = { type: 'ALL', children: [node] };
    (config.rods['rod.basic']! as unknown as { useCondition: unknown }).useCondition = node;
  }, 'CFG05_CONDITION_DEPTH');
});

test('CFG-T02 initial pond, free bait and catchability rules', () => {
  const baseline = run(() => {});
  assert.equal(codes(baseline).some((code) => code.startsWith('CFG02_')), false);

  expectError((config) => {
    config.baits['bait.free2'] = {
      ...config.baits['bait.free']!,
      id: 'bait.free2',
    };
  }, 'CFG02_FREE_BAIT_COUNT');

  expectError((config) => {
    config.positions['position.pond.shore']!.hidden = true;
  }, 'CFG02_INITIAL_UNREACHABLE');

  expectError((config) => {
    config.populations['population.pond.carp']!.baseWeight = 0;
  }, 'CFG02_EMPTY_POOL');

  const weatherEmpty = run((config) => {
    for (const profile of Object.values(config.environment)) {
      for (const factors of Object.values(profile.byDay)) factors.prohibited = true;
      for (const factors of Object.values(profile.byWeather)) factors.prohibited = true;
    }
  });
  assert.equal(weatherEmpty.ok, true, 'recoverable weather emptiness is allowed statically');
});

test('CFG-T03 weight bands, references and normal color rules', () => {
  expectError((config) => {
    config.species['species.carp']!.bands[2]!.minG = 82;
  }, 'CFG03_BAND_GAP');

  expectError((config) => {
    config.species['species.carp']!.bands.splice(3, 1);
  }, 'CFG03_BAND_COUNT');

  const zeroReference = run((config) => {
    config.species['species.carp']!.referenceG = 0;
  });
  assert.equal(zeroReference.ok, false, 'zero reference weight must be rejected');

  expectError((config) => {
    config.species['species.carp']!.colors[0]!.baseWeight = 0;
  }, 'CFG03_NORMAL_COLOR_WEIGHT');

  expectError((config) => {
    config.species['species.carp']!.colors[0]!.priceMultiplier = 2;
  }, 'CFG03_NORMAL_COLOR_PRICE');
});

test('CFG-T04 timing, triangle, curves and node ordering', () => {
  expectError((config) => {
    config.timing.triangle.mode = 0.9;
  }, 'CFG04_TRIANGLE_MEAN');

  expectError((config) => {
    config.timing.prepare.maxActiveMs = 0;
  }, 'CFG04_ZERO_DURATION');

  expectError((config) => {
    config.capture.sustainProgress = 0.9;
  }, 'CFG04_NODE_ORDER');

  expectError((config) => {
    const combat = config.species['species.carp']!.combat;
    combat.hookDifficulty.points = [{ x: 199, y: 0.5 }, { x: 50, y: 0.1 }];
  }, 'CFG04_CURVE_ORDER');

  expectError((config) => {
    config.timing.wait.maxWorkMs = 1;
  }, 'CFG04_WAIT_WORK');
});

test('CFG-T06 day phases, weather and environment events', () => {
  expectError((config) => {
    config.world.dayPhases[1]!.startMinute = 730;
  }, 'CFG06_DAY_PHASE_GAP');

  expectError((config) => {
    config.weather['weather.pond']!.initial.clear = 0;
  }, 'CFG06_WEATHER_WEIGHT');

  expectError((config) => {
    const event = config.events['event.env'] as unknown as { durationGameMs: number };
    event.durationGameMs = 0;
  }, 'CFG06_EVENT_DURATION');

  expectError((config) => {
    const event = config.events['event.env'] as unknown as { regionId: string };
    event.regionId = 'region.missing';
  }, 'CFG01_EVENT_SCOPE');
});

test('CFG-T07 offers and warehouse/slot chains', () => {
  expectError((config) => {
    config.offers['offer.bait2'] = {
      ...config.offers['offer.bait']!,
      id: 'offer.bait2',
    };
  }, 'CFG07_DUPLICATE_OFFER');

  expectError((config) => {
    config.offers['offer.bait']!.priceGold = '11';
  }, 'CFG07_REFERENCE_PRICE');

  expectError((config) => {
    config.warehouse['warehouse.2'] = { id: 'warehouse.2', previousId: 'warehouse.0', capacity: 60, costGold: '100' };
  }, 'CFG07_CHAIN_FORK');

  expectError((config) => {
    config.warehouse['warehouse.1']!.capacity = 10;
  }, 'CFG07_CHAIN_CAPACITY');
});

test('CFG-T08 offline tiers, ad extension and bait supply limits', () => {
  expectError((config) => {
    config.offline.tiers[0]!.allowanceMs = 32_400_000;
  }, 'CFG08_OFFLINE_START');

  expectError((config) => {
    config.ads.extensionMs = 20 * 3_600_000;
  }, 'CFG08_AD_EXTENSION_CAP');

  expectError((config) => {
    config.ads.baitSupply['bait.consumable'] = { count: '1', quotaGroup: 'group.high', dailyLimit: 2 };
    config.baits['bait.consumable']!.adSupplyTier = 'tier.high';
  }, 'CFG08_BAIT_DAILY_LIMIT');

  expectError((config) => {
    config.ads.baitSupply['bait.free'] = { count: '1', quotaGroup: 'group.high', dailyLimit: 1 };
    config.baits['bait.free']!.adSupplyTier = 'tier.high';
  }, 'CFG08_BAIT_SUPPLY_KIND');
});

test('CFG-T09 reset economics and safe integer ranges', () => {
  expectError((config) => {
    config.economy.resetMultiplier = 1;
  }, 'CFG09_RESET_MULTIPLIER');

  const fractional = run((config) => {
    config.economy.resetMultiplier = 2.5;
  });
  assert.equal(fractional.ok, false, 'non-integer multiplier must be rejected');

  expectError((config) => {
    config.economy.resetCapGold = '500';
  }, 'CFG09_RESET');
});

test('CFG-T10 aquarium space, tank upgrades, achievements and pity targets', () => {
  expectError((config) => {
    config.species['species.carp']!.aquariumSpace.points = [{ x: 50, y: 5 }, { x: 199, y: 1 }];
  }, 'CFG10_AQUARIUM_SPACE');

  expectError((config) => {
    config.tanks['tank.a'] = {
      id: 'tank.a', waterType: 'FRESH', allowedTags: [], maxWeightG: 100, spaceUnits: '10', priceGold: '0', condition: all(), upgradeFromIds: [],
    } as TankDef;
    config.tanks['tank.b'] = {
      id: 'tank.b', waterType: 'FRESH', allowedTags: [], maxWeightG: 200, spaceUnits: '5', priceGold: '0', condition: all(), upgradeFromIds: ['tank.a'],
    } as TankDef;
  }, 'CFG10_TANK_DOWNGRADE');

  expectError((config) => {
    config.tanks['tank.a'] = {
      id: 'tank.a', waterType: 'FRESH', allowedTags: [], maxWeightG: 100, spaceUnits: '10', priceGold: '0', condition: all(), upgradeFromIds: ['tank.b'],
    } as TankDef;
    config.tanks['tank.b'] = {
      id: 'tank.b', waterType: 'FRESH', allowedTags: [], maxWeightG: 100, spaceUnits: '10', priceGold: '0', condition: all(), upgradeFromIds: ['tank.a'],
    } as TankDef;
  }, 'CFG10_TANK_CYCLE');

  expectError((config) => {
    config.rewards['reward.x'] = { id: 'reward.x', items: [{ type: 'GOLD', amount: '1' }] } as RewardDef;
    config.achievements['ach.a'] = {
      id: 'ach.a', nameKey: 'name.ach.a', visibility: 'NORMAL', condition: all(), rewardId: 'reward.x', stageGroup: 'group', stageOrder: 1,
    } as AchievementDef;
    config.achievements['ach.b'] = {
      id: 'ach.b', nameKey: 'name.ach.b', visibility: 'NORMAL', condition: all(), rewardId: 'reward.x', stageGroup: 'group', stageOrder: 1,
    } as AchievementDef;
  }, 'CFG10_ACHIEVEMENT_STAGE');

  expectError((config) => {
    config.pity['pity.rod'] = {
      id: 'pity.rod', eligible: all(), targetEquipmentId: 'rod.basic', curve: { points: [{ x: 0, y: 1 }] }, maxMultiplier: 2,
    };
  }, 'CFG10_PITY_TARGET');

  expectError((config) => {
    config.pity['pity.none'] = {
      id: 'pity.none', eligible: all(), curve: { points: [{ x: 0, y: 1 }] }, maxMultiplier: 2,
    };
  }, 'CFG10_PITY_TARGET');
});

test('CFG-T12c Nat levels compare numerically, not lexicographically', () => {
  const ordered = run((config) => {
    config.offline.tiers = [
      { minLevel: '1', allowanceMs: 28_800_000 },
      { minLevel: '2', allowanceMs: 43_200_000 },
      { minLevel: '10', allowanceMs: 86_400_000 },
    ];
  });
  assert.equal(ordered.ok, true);

  expectError((config) => {
    config.offline.tiers = [
      { minLevel: '1', allowanceMs: 28_800_000 },
      { minLevel: '10', allowanceMs: 43_200_000 },
      { minLevel: '2', allowanceMs: 86_400_000 },
    ];
  }, 'CFG08_OFFLINE_ORDER');
});
