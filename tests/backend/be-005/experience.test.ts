import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ConfigSnapshot, RecordEntry, XpProfile } from '@idle-fishing/contracts';
import * as models from '../../../packages/game-core/src/models/index.ts';
import { fault, state } from '../be-004/fixtures.ts';
import { allFlags, config, failed, noFlags, plannedFish, speciesId, terminal } from './fixtures.ts';

const scopeKey = JSON.stringify(['species', speciesId]);

function record(maxG: number, baseline = maxG): RecordEntry {
  return { scopeKey, maxG, minG: 100, maxFishId: 'fish.max', minFishId: 'fish.min',
    maxTies: '1', minTies: '1', rewardBaselineG: baseline, milestones: [] };
}

function flatXp(baseXp = '100') {
  return config((raw) => Object.assign(raw.species[speciesId].xp, { baseXp, weightExponent: 0 }));
}

function recordConfig() {
  return config((raw) => {
    const species = raw.species[speciesId];
    species.maxWeightG = 11_000;
    species.bands[5].maxG = 11_000;
    species.xp.milestoneXp = { LARGE: '50', GIANT: '150', RECORD: '500' };
  });
}

test('M07-01 RELEASE XP uses the reference override; color adds 20 separately', () => {
  const cfg = config();
  const fish = plannedFish(cfg);
  const fishBefore = structuredClone(fish);
  assert.equal(models.xpNormal(fish, cfg), '200');
  const attempt = terminal(cfg, fish);
  const before = structuredClone(attempt);
  assert.deepEqual(models.xpSettlement(attempt, noFlags, undefined, [], cfg), {
    total: '220', parts: { normal: '200', color: '20' }, newClaimKeys: [], recordBaselineG: 100,
  });
  assert.deepEqual(fish, fishBefore);
  assert.deepEqual(attempt, before);
});

test('M07-01 XP clamps each bound and uses minimum 1 with zero configured base', () => {
  const low = config((raw) => { raw.species[speciesId].xp.referenceG = 10_000; });
  const high = config((raw) => { raw.species[speciesId].xp.referenceG = 1; });
  const zero = flatXp('0');
  const fallback = config((raw) => { delete raw.species[speciesId].xp.referenceG; });
  assert.equal(models.xpNormal(plannedFish(low), low), '30');
  assert.equal(models.xpNormal(plannedFish(high), high), '500');
  assert.equal(models.xpNormal(plannedFish(zero), zero), '1');
  assert.equal(models.xpNormal(plannedFish(fallback), fallback), '100');
});

test('M07-01 large XP is precise and invalid or overflowing inputs throw typed faults', () => {
  const cfg = config((raw) => { raw.species[speciesId].xp.baseXp = '9007199254740993123456789'; });
  const fish = plannedFish(cfg);
  assert.equal(models.xpNormal(fish, cfg), '18014398509481986246913578');
  assert.throws(() => models.xpNormal({ ...fish, weightG: 100.5 }, cfg), fault('INVALID_ARGUMENT'));
  assert.throws(() => models.xpNormal({ ...fish, weightG: 200 }, cfg), fault('INVALID_ARGUMENT'));
  assert.throws(() => models.xpNormal({ ...fish, speciesId: 'species.missing' }, cfg), fault('CONFIG_INVALID'));
  const species = cfg.species[speciesId];
  function injectXp(fields: Partial<XpProfile>): ConfigSnapshot {
    return { ...cfg, species: { ...cfg.species, [speciesId]: { ...species, xp: { ...species.xp, ...fields } } } };
  }
  assert.throws(() => models.xpNormal(fish, injectXp({ baseXp: '01' })), fault('INVALID_ARGUMENT'));
  assert.throws(() => models.xpNormal(fish, injectXp({ weightExponent: Number.MAX_VALUE })), fault('NUMERIC_LIMIT'));
  assert.throws(() => models.xpNormal(fish, injectXp({ referenceG: Number.NaN })), fault('CONFIG_INVALID'));
});

test('M07-02 failure XP uses the actual first terminal node, independent of elapsed time and overrun', () => {
  const cfg = flatXp();
  const attempt = failed(cfg);
  attempt.fight.nodes.push({ id: 'late', kind: 'STRENGTH', work: '95', failure: 'STRENGTH' });
  const variants = [attempt, { ...attempt, activeElapsedMs: 9999, work: { ...attempt.work, done: '95', activeMs: 9000 } }];
  for (const input of variants) {
    const before = structuredClone(input);
    assert.deepEqual(models.xpSettlement(input, allFlags, undefined, [], cfg), {
      total: '6', parts: { failure: '6' }, newClaimKeys: [],
    });
    assert.deepEqual(input, before);
  }
});

test('M07-02 failure XP is floored, supports large base experience and respects the exact cap', () => {
  const huge = '9007199254740993123456789';
  const cfg = config((raw) => {
    Object.assign(raw.species[speciesId].xp, { baseXp: huge, weightExponent: 0 });
    raw.growth.failXpCap = '900719925474099312345678';
  });
  assert.equal(models.xpSettlement(failed(cfg), allFlags, undefined, [], cfg).total, '576460752303423559901234');
  const atCap = config((raw) => {
    Object.assign(raw.species[speciesId].xp, { baseXp: huge, weightExponent: 0 });
    raw.growth.failXpCap = '90071992547409931234567';
  });
  assert.equal(models.xpSettlement(failed(atCap), noFlags, undefined, [], atCap).total, '90071992547409931234567');
  const noBaseXp = flatXp('0');
  assert.equal(models.xpSettlement(failed(noBaseXp), noFlags, undefined, [], noBaseXp).total, '0');
});

test('M07-02 zero-progress and all non-fish outcomes return no fish reward', () => {
  const cfg = flatXp();
  for (const outcome of ['CANCELLED', 'EMPTY', 'REPLACEMENT'] as const) {
    const result = models.xpSettlement(terminal(cfg, plannedFish(cfg), outcome), allFlags, undefined, [], cfg);
    assert.deepEqual(result, { total: '0', parts: {}, newClaimKeys: [] });
  }
  for (const attempt of [failed(cfg, '0'), failed(cfg, '0', '0')]) {
    assert.deepEqual(models.xpSettlement(attempt, allFlags, undefined, [], cfg), {
      total: '0', parts: { failure: '0' }, newClaimKeys: [],
    });
  }
  const overloaded = failed(cfg, '5');
  overloaded.fight.physicalPass = false;
  overloaded.fight.successProbability = 0;
  overloaded.fight.nodes.push({ id: 'sustain', kind: 'SUSTAIN', work: '50', failure: 'LINE_PHYSICAL' });
  assert.equal(models.xpSettlement(overloaded, allFlags, undefined, [], cfg).total, '0');
  assert.deepEqual(models.xpSettlement(overloaded, allFlags, undefined, [], cfg).newClaimKeys, []);
});

test('M07-02 missing terminal facts, mismatched failure and impossible progress are rejected', () => {
  const cfg = flatXp();
  const attempt = failed(cfg);
  for (const bad of [
    { ...attempt, fish: undefined }, { ...attempt, fight: undefined }, { ...attempt, failure: undefined },
    { ...attempt, failure: 'STRENGTH' as const },
    { ...attempt, outcome: undefined }, { ...attempt, work: { ...attempt.work, done: '79' } },
    { ...attempt, work: { ...attempt.work, done: '101' } }, failed(cfg, '1', '0'),
  ]) {
    assert.throws(() => models.xpSettlement(bad, noFlags, undefined, [], cfg), fault('INVALID_ARGUMENT'));
  }
  const badVersion = { ...attempt, cast: { ...attempt.cast, version: { ...attempt.cast.version, configVersion: 'cfg.old' } } };
  assert.throws(() => models.xpSettlement(badVersion, noFlags, undefined, [], cfg), fault('VERSION_UNSUPPORTED'));
});

test('M07-03 ordinary record XP follows the carried baseline through consecutive record updates', (t) => {
  const cfg = recordConfig();
  let prior: RecordEntry | undefined;
  const observed = [];
  for (const grams of [10_000, 10_001, 10_099, 10_100, 10_101, 10_201]) {
    const xp = models.xpSettlement(terminal(cfg, plannedFish(cfg, grams)), noFlags, prior, [], cfg);
    // The fixture caller simulates the later transaction's record data only.
    // M07 neither modifies the input record nor performs that transaction.
    const baseline = xp.recordBaselineG ?? prior?.rewardBaselineG;
    assert.ok(baseline !== undefined);
    observed.push([grams, xp.parts.record ?? '0', baseline]);
    prior = record(grams, baseline);
    prior.milestones = ['LARGE', 'GIANT', 'RECORD'];
  }
  assert.deepEqual(observed, [[10000, '0', 10000], [10001, '0', 10000], [10099, '0', 10000],
    [10100, '19', 10100], [10101, '0', 10100], [10201, '19', 10201]]);
  t.diagnostic(JSON.stringify({ ordinaryRecordChain: observed }));
});

test('M07-03 record flags, ties and missing or mismatched history do not produce incorrect rewards', () => {
  const cfg = recordConfig();
  const attempt = terminal(cfg, plannedFish(cfg, 10_000));
  for (const prior of [record(10_001, 9_000), record(10_000, 9_000)]) {
    const before = structuredClone(prior);
    const result = models.xpSettlement(attempt, allFlags, prior, [], cfg);
    assert.equal(result.parts.record, undefined);
    assert.equal(result.recordBaselineG, undefined);
    assert.deepEqual(prior, before);
  }
  for (const prior of [{ ...record(10_000), scopeKey: '["global"]' },
    { ...record(10_000), rewardBaselineG: undefined }, record(10_000, 10_001)]) {
    assert.throws(() => models.xpSettlement(attempt, noFlags, prior, [], cfg), fault('INVARIANT_VIOLATION'));
  }
  const zero = config((raw) => { raw.growth.recordRewardXp = '0'; });
  assert.equal(models.xpSettlement(terminal(zero), noFlags, record(99), [], zero).recordBaselineG, undefined);
});

test('M07-04 first rewards use stable keys, deduplicate against claims and ignore normal color', (t) => {
  const cfg = config();
  const attempt = terminal(cfg);
  const result = models.xpSettlement(attempt, allFlags, undefined, [], cfg);
  assert.equal(result.total, '261');
  assert.deepEqual(result.parts, { normal: '200', color: '20', firstSpecies: '11', firstRegion: '13', firstColor: '17' });
  assert.deepEqual(result.newClaimKeys, ['["firstSpecies","species.carp"]', '["firstRegion","region.pond","species.carp"]',
    '["firstColor","species.carp","gold"]']);
  const claims = Object.freeze([...result.newClaimKeys, result.newClaimKeys[0]]);
  assert.equal(models.xpSettlement(attempt, allFlags, undefined, claims, cfg).total, '220');
  assert.equal(models.xpSettlement(terminal(cfg, plannedFish(cfg, 100, 'normal')), allFlags,
    undefined, [], cfg).parts.firstColor, undefined);
  const missing = config((raw) => { raw.species[speciesId].xp.firstColorXp = {}; });
  assert.equal(models.xpSettlement(terminal(missing), allFlags, undefined, [], missing).parts.firstColor, undefined);
  t.diagnostic(JSON.stringify({ firstRewards: result }));
});

test('M07-04 RECORD fills configured milestones in ascending order and respects persisted histories', (t) => {
  const cfg = recordConfig();
  const attempt = terminal(cfg, plannedFish(cfg, 10_000));
  const result = models.xpSettlement(attempt, noFlags, undefined, [], cfg);
  const keys = ['["milestone","species.carp","LARGE"]', '["milestone","species.carp","GIANT"]', '["milestone","species.carp","RECORD"]'];
  assert.deepEqual(result.newClaimKeys, keys);
  assert.deepEqual([result.parts.milestoneLARGE, result.parts.milestoneGIANT, result.parts.milestoneRECORD], ['50', '150', '500']);
  assert.equal(result.parts.record, undefined);
  assert.equal(result.recordBaselineG, 10_000);
  const prior = record(10_000);
  prior.milestones = ['GIANT'];
  assert.deepEqual(models.xpSettlement(attempt, noFlags, prior, Object.freeze([keys[0]]), cfg).newClaimKeys, [keys[2]]);
  assert.deepEqual(models.xpSettlement(attempt, noFlags, prior, Object.freeze(keys), cfg).newClaimKeys, []);
  assert.deepEqual(prior.milestones, ['GIANT']);
  const partial = config((raw) => { raw.species[speciesId].xp.milestoneXp = { LARGE: '0', RECORD: '500' }; });
  const incomplete = models.xpSettlement(terminal(partial, plannedFish(partial, 169)), noFlags, undefined, [], partial);
  assert.deepEqual(incomplete.newClaimKeys, [keys[0], keys[2]]);
  assert.equal(incomplete.parts.milestoneLARGE, '0');
  t.diagnostic(JSON.stringify({ milestones: result, partial: incomplete }));
});

test('M07-05 growth retains overflow XP, awards exact points and leaves allocated stats alone', () => {
  const cfg = config();
  const player = state(cfg);
  Object.assign(player, { xpInLevel: '90', totalXp: '90071992547409931',
    unspentPoints: '90071992547409932', totalPointsGranted: '90071992547409932' });
  const before = structuredClone(player);
  assert.deepEqual(models.grantXp(player, '250', cfg), { level: '3', xpInLevel: '40', totalXp: '90071992547410181',
    unspent: '90071992547409942', totalPointsGranted: '90071992547409942', levels: '2' });
  assert.equal(models.grantXp(player, '10', cfg).xpInLevel, '0');
  assert.equal(models.grantXp(player, '9', cfg).levels, '0');
  assert.deepEqual(player, before);
});

test('M07-05 exact transaction limit passes, additional level is atomic, and zero grant normalizes', (t) => {
  const cfg = config((raw) => {
    raw.growth.maxLevelUpsPerTransaction = 2;
    raw.attributes.pointsPerLevel = '9007199254740993';
  });
  const player = { ...state(cfg), unspentPoints: '0', totalPointsGranted: '0' };
  const before = structuredClone(player);
  const exact = models.grantXp(player, '599', cfg);
  assert.deepEqual(exact, { level: '3', xpInLevel: '299', totalXp: '599', unspent: '18014398509481986',
    totalPointsGranted: '18014398509481986', levels: '2' });
  assert.throws(() => models.grantXp(player, '600', cfg), fault('NUMERIC_LIMIT'));
  assert.deepEqual(player, before);
  const oldCurve = config((raw) => { raw.version.configVersion = 'cfg.v0.2.9'; raw.growth.nextLevelA = 1000; });
  const saved = { ...player, version: oldCurve.version, xpInLevel: '340', totalXp: '340' };
  assert.equal(models.grantXp(saved, '0', oldCurve).xpInLevel, '340');
  assert.equal(models.grantXp(saved, '0', cfg).xpInLevel, '40');
  assert.equal(models.grantXp(saved, '0', cfg).totalXp, '340');
  t.diagnostic(JSON.stringify({ exact, beyondLimit: 'NUMERIC_LIMIT', normalized: models.grantXp(saved, '0', cfg) }));
});

test('M07-05 invalid Nat or level and nonfinite continuous work fail without artificial player caps', () => {
  const cfg = config();
  const player = state(cfg);
  assert.throws(() => models.grantXp(player, '-1', cfg), fault('INVALID_ARGUMENT'));
  assert.throws(() => models.grantXp({ ...player, level: '0' }, '0', cfg), fault('INVALID_ARGUMENT'));
  assert.throws(() => models.grantXp({ ...player, level: '9007199254740992' }, '0', cfg), fault('NUMERIC_LIMIT'));
  const overflow = { ...cfg, growth: { ...cfg.growth, nextLevelB: Number.MAX_VALUE } };
  assert.throws(() => models.grantXp({ ...player, level: '2' }, '0', overflow), fault('NUMERIC_LIMIT'));
  const bigFinite = config((raw) => { raw.growth.nextLevelA = 2; raw.growth.nextLevelB = 53; });
  assert.equal(models.grantXp({ ...player, level: '2' }, '18014398509481984', bigFinite).level, '3');
  const atLeastOne = config((raw) => { raw.growth.nextLevelA = Number.MIN_VALUE; });
  assert.equal(models.grantXp(player, '1', atLeastOne).level, '2');
});
