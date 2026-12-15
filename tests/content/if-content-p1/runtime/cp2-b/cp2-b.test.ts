/**
 * IF-CONTENT-P1-CONFIG · CP2-B 有限 L2 关键运行语义验证（B01–B10 入口）。
 *
 * 运行（每次使用全新证据目录）：
 *   CP2B_RUN=runNN node --test --test-reporter=spec tests/content/if-content-p1/runtime/cp2-b/cp2-b.test.ts
 *
 * 证据标签：E2E=真实初始化/合法命令/真实推进与结算；WHITEBOX=按冻结契约构造
 * 的合法前置状态/随机流/终态（构造理由与合法性证据逐例记录）。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIXED, RUN_ID, plain, sha256, readFixedRaw, createSimEnvironment, writeDiag,
  initState, command, advance, enableFishing, runFirstSuccessE2E,
  coreModels, computeCollectionDigests, computeContentHash,
} from './helpers.ts';
import { validateConfig } from '@idle-fishing/game-config';

// ---------------------------------------------------------------------------
// B01 真实实验配置装配（SIMULATOR）
// ---------------------------------------------------------------------------
test('B01 fixed experiment pack assembles with the real SIMULATOR pipeline', () => {
  const env = createSimEnvironment();
  const issues = env.validation.data.issues;
  assert.equal(issues.filter((issue) => issue.severity === 'ERROR').length, 0);
  assert.deepEqual(issues.map((issue) => issue.code), ['CFG_WARN_EXPERIMENT_PACK']);
  assert.equal(env.validation.data.manifest.version.configVersion, FIXED.configVersion);
  assert.equal(env.validation.data.manifest.version.engineVersion, FIXED.engineVersion);
  assert.equal(env.validation.data.manifest.contentHash, FIXED.contentHash);
  assert.equal(env.validation.data.config.contentHash, FIXED.contentHash);
  assert.equal(env.resolver.current().contentHash, FIXED.contentHash);
  for (const name of ['tryStart', 'advanceUntil', 'settleAttempt', 'applyCommand']) {
    assert.equal(typeof env.engine[name], 'function', `engine.${name}`);
  }

  const { configJson, manifestJson } = readFixedRaw();
  const release = validateConfig({ format: 'JSON_TEXT', manifestJson, configJson }, 'RELEASE');
  assert.equal(release.ok, false);
  assert.equal(release.error.issues.some((issue) => issue.code === 'CFG_RELEASE_EXPERIMENT'), true);

  writeDiag('B01', {
    id: 'B01', mode: 'E2E', expected: 'SIMULATOR ok, hashes pinned, resolver activated, RELEASE refused (REUSED_EVIDENCE CP2-A)',
    contentHash: env.resolver.current().contentHash, issues,
    releaseRefusal: { ok: release.ok, codes: release.ok ? [] : release.error.issues.map((issue) => issue.code) },
    reusedEvidence: 'evidence/cp2-a/diags/A02.json (CP2-A real RELEASE run)',
    run: RUN_ID,
  });
});

// ---------------------------------------------------------------------------
// B09 CP2A-OBS-02 补充：鱼缸单体重量上限降级独立反例
// ---------------------------------------------------------------------------
test('B09 tank.medium maxWeightG downgrade alone is rejected (CFG10_TANK_DOWNGRADE)', () => {
  const { configJson, manifestJson } = readFixedRaw();
  const parsed = JSON.parse(configJson);
  const variant = structuredClone(parsed);
  variant.tanks['tank.medium'].maxWeightG = 499;
  const manifest = JSON.parse(manifestJson);
  manifest.collections = computeCollectionDigests(variant);
  const hash = computeContentHash({ manifest, config: variant });
  variant.contentHash = hash;
  manifest.contentHash = hash;
  const result = validateConfig({ format: 'PARSED_PACK', pack: { manifest, config: variant } }, 'SIMULATOR');
  const issues = result.ok ? result.data.issues : result.error.issues;
  writeDiag('B09', {
    id: 'B09', mode: 'WHITEBOX', expected: 'CFG10_TANK_DOWNGRADE at /config/tanks/tank.medium/upgradeFromIds, no hash noise',
    mutation: { 'tank.medium.maxWeightG': 499, spaceUnits: '60', experiment: variant.experiment }, ok: result.ok, issues,
  });
  assert.equal(result.ok, false);
  assert.equal(Object.prototype.hasOwnProperty.call(result, 'data'), false);
  const target = issues.find((issue) => issue.code === 'CFG10_TANK_DOWNGRADE');
  assert.ok(target, `expected CFG10_TANK_DOWNGRADE: ${JSON.stringify(issues.map((i) => `${i.code}@${i.path}`))}`);
  assert.equal(target.path, '/config/tanks/tank.medium/upgradeFromIds');
  assert.equal(issues.some((issue) => issue.code.includes('HASH') || issue.code.includes('COUNT_MISMATCH')), false);
  assert.equal(variant.experiment, true);
  assert.deepEqual(plain(parsed.tanks['tank.medium']), { id: 'tank.medium', waterType: 'FRESH', allowedTags: [], maxWeightG: 3000, spaceUnits: '60', priceGold: '450', condition: { type: 'ALL', children: [] }, upgradeFromIds: ['tank.small'] }, 'fixed pack must keep 3000g');

  const control = validateConfig({ format: 'PARSED_PACK', pack: { manifest: JSON.parse(manifestJson), config: parsed } }, 'SIMULATOR');
  assert.equal(control.ok, true, 'original fixed pack must remain ok=true');
});

// ---------------------------------------------------------------------------
// B02 初始可玩路径（E2E）
// ---------------------------------------------------------------------------
test('B02 initial playable path reaches a real SUCCESS with zero free-bait cost', () => {
  const env = createSimEnvironment();
  let state = initState(env.config);
  assert.equal(state.gold, '0');
  assert.equal(state.level, '1');
  assert.deepEqual(state.ownedRods, ['rod.bamboo']);
  assert.deepEqual(state.ownedLines, ['line.nylon']);
  assert.equal(state.fishing.selection.regionId, 'region.pond');
  assert.equal(state.fishing.selection.positionId, 'pos.p1');
  assert.equal(state.fishing.selection.baitId, 'bait.free');
  assert.equal(state.warehouseTierId, 'wh.30');
  assert.equal(state.slotTierId, 'slot.1');
  assert.equal(state.fishing.policies.overflow, 'STOP');
  assert.equal(state.fishing.policies.replenish.enabled, false);
  assert.deepEqual(state.fishing.policies.sell, []);
  assert.equal(state.fishing.enabled, false);

  state = enableFishing(env, state);
  assert.equal(state.fishing.enabled, true);

  const run = runFirstSuccessE2E(env);
  assert.ok(run.settlement, `no SUCCESS within the deterministic seed budget: ${JSON.stringify(run.journal)}`);
  const settled = run.state;
  const settlement = run.settlement;
  const attemptId = settlement.attemptId;
  assert.equal(settlement.outcome, 'SUCCESS');
  assert.ok(Number(settlement.xp) > 0);

  const archiveEntry = Object.values(settled.archives).find((archive) => archive.fish.id === settlement.fishId);
  assert.ok(archiveEntry, 'settlement must create a catch archive');
  const fish = archiveEntry.fish;
  const species = env.config.species[fish.speciesId];
  const band = species.bands.find((entry) => entry.grade === fish.grade);
  assert.ok(band && fish.weightG >= band.minG && fish.weightG <= band.maxG, 'fish grade/weight must match a configured band');
  assert.ok(species.colors.some((color) => color.id === fish.colorId), 'fish color must be configured');
  const instance = Object.values(settled.fish).find((entry) => entry.id === settlement.fishId);
  assert.ok(instance, 'successful capture must own a fish instance');
  assert.equal(instance.owner.kind, 'WAREHOUSE');
  assert.equal(settled.stats.counts.successes, '1');
  assert.equal(settled.claims.includes(JSON.stringify(['achievement', 'ach.first.catch'])), true, 'first-catch achievement claim');
  assert.equal(settled.achievements.includes('ach.first.catch'), true);
  assert.ok((settled.gold === '5') || (Number(settled.gold) >= 5), 'first-catch 5 gold reward');

  const baitBuys = settled.ledger.filter((entry) => entry.reason === 'BAIT_BUY');
  assert.equal(baitBuys.length, 0, 'free bait must not create purchases');
  assert.deepEqual(Object.keys(settled.baitStock), [], 'free bait must not consume stock');
  assert.equal(settled.stats.counts.baitUsed, '0');
  assert.equal(settled.ads.request, undefined, 'no ad request is created');

  const beforeStop = settled.fishing.nextAttemptSeq;
  const stopped = command(env.engine, env.resolver, settled, { type: 'STOP_FISHING' }).state;
  assert.equal(stopped.fishing.enabled, false);
  const quiet = advance(env.engine, env.resolver, stopped, 120 * 1000).state;
  assert.equal(quiet.fishing.attempt, undefined, 'a stopped session must not open new attempts');
  assert.equal(quiet.fishing.nextAttemptSeq, beforeStop);

  writeDiag('B02', {
    id: 'B02', mode: 'E2E', journal: run.journal, seed: run.seed, settlement,
    fish: { id: fish.id, speciesId: fish.speciesId, populationId: fish.populationId, grade: fish.grade, weightG: fish.weightG, colorId: fish.colorId },
    archiveId: archiveEntry.id, gold: settled.gold, claims: settled.claims, achievements: settled.achievements,
    baitStock: settled.baitStock, baitUsed: settled.stats.counts.baitUsed, attemptId,
    policies: settled.fishing.policies, stoppedNoNewAttempt: true,
  });
});
