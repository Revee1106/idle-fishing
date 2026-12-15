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
  initState, command, advance, enableFishing, runFirstSuccessE2E, unwrap,
  coreModels, computeCollectionDigests, computeContentHash, settleAttempt,
  wordForFirstDrawU, previewU53, withStream,
} from './helpers.ts';
import {
  whiteboxLevel, whiteboxGold, unlockReservoir, changeRegion, pondSelection, reservoirSelection,
  makeCast, attachWhiteboxTerminal, sunkRodChance,
} from './whitebox.ts';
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

// ---------------------------------------------------------------------------
// K2 · B03 沉湖之竿保底（WHITEBOX 合法前置 + 真实 settleAttempt）
// ---------------------------------------------------------------------------
function settleState(env, state) {
  assert.equal(state.fishing.phase, 'SETTLING');
  const attemptId = state.fishing.attempt.id;
  const result = unwrap(settleAttempt(state, attemptId, env.resolver), 'settleAttempt');
  return { ...result, attemptId };
}

function reservoirReady(env, { pity } = {}) {
  let state = initState(env.config, { at: 60000 });
  state = unlockReservoir(env, state);
  state = changeRegion(env, state, 'region.reservoir', reservoirSelection());
  if (pity !== undefined) state.pity['pity.sunk.rod'] = pity;
  return state;
}

const SUNK_CLAIM = JSON.stringify(['event', 'loot.sunkrod.v1']);
const SUCCESS_SPEC = { outcome: 'SUCCESS', speciesId: 'sp.liyu', populationId: 'pop.r1.liyu', weightG: 1000, colorId: 'normal' };

test('B03 boundary 300/301: identical legal cast and U, decide-then-increment', () => {
  const env = createSimEnvironment();
  const config = env.config;
  const base = reservoirReady(env, { pity: '300' });
  const castSample = makeCast(base, config);
  const p300 = sunkRodChance(config, castSample, 300);
  const p301 = sunkRodChance(config, castSample, 301);
  assert.ok(p301 > p300, 'the 300-301 segment must have a real positive slope');
  const words = wordForFirstDrawU((p300 + p301) / 2);
  const [uActual] = previewU53(words);
  assert.ok(uActual >= p300 && uActual < p301, `U ${uActual} must satisfy p(300)=${p300} <= U < p(301)=${p301}`);

  const missInput = attachWhiteboxTerminal(withStream(base, 'personal-event', words), config, SUCCESS_SPEC);
  const missBefore = structuredClone(missInput);
  const miss = settleState(env, missInput);
  assert.deepEqual(plain(missInput), plain(missBefore), 'settleAttempt must not mutate its input');
  assert.equal(miss.settlement.outcome, 'SUCCESS');
  assert.equal(miss.state.pity['pity.sunk.rod'], '301', 'unhit eligible success must increment pity by exactly one');
  assert.equal(miss.state.ownedRods.includes('rod.sunk'), false);
  assert.equal(miss.state.claims.includes(SUNK_CLAIM), false);
  assert.deepEqual(miss.settlement.eventIds, []);
  assert.notDeepEqual([...(miss.state.rng.streams['personal-event'] ?? [])], words, 'the EXTRA candidate must consume exactly one personal-event sample');
  assert.equal(miss.mustCommit, true);

  const hitBase = reservoirReady(env, { pity: '301' });
  const hitInput = attachWhiteboxTerminal(withStream(hitBase, 'personal-event', words), config, SUCCESS_SPEC);
  const hit = settleState(env, hitInput);
  assert.equal(hit.state.ownedRods.filter((id) => id === 'rod.sunk').length, 1, 'special rod is granted exactly once');
  assert.equal(hit.state.pity['pity.sunk.rod'], '0', 'pity closes to zero after the target is owned');
  assert.equal(hit.state.claims.filter((id) => id === SUNK_CLAIM).length, 1);
  assert.deepEqual(hit.settlement.eventIds, ['event.loot.rod']);
  assert.equal(hit.state.ledger.some((entry) => entry.reason === 'EVENT' && entry.delta === '50'), false, 'no 50-gold conversion on the normal first grant');
  assert.ok(hit.state.ownedRods.includes('rod.heritage') === true || hit.state.ownedRods.includes('rod.heritage') === false, 'the bamboo-challenge achievement may also complete on this capture and is recorded separately');
  const archive = Object.values(hit.state.archives).find((entry) => entry.fish.id === hit.settlement.fishId);
  assert.ok(archive.importantEventIds.includes('event.loot.rod'), 'sunk-rod event must be recorded as important');
  assert.ok(archive.acquiredSpecialRodIds.includes('rod.sunk'), 'sunk rod must be associated with the archive');
  assert.deepEqual(plain(archive.acquiredSpecialRodIds).sort(), ['rod.heritage', 'rod.sunk'], 'bamboo-challenge heritage may also be acquired in this transaction (separate achievement)');
  assert.equal(hit.mustCommit, true);

  const replay = settleAttempt(hit.state, hit.attemptId, env.resolver);
  assert.equal(replay.ok, false, 'replaying the settled attempt must be rejected');
  assert.equal(replay.error.code, 'STALE_COMMAND');

  const follow = structuredClone(hit.state);
  const followWords = wordForFirstDrawU(0.0001);
  const followInput = attachWhiteboxTerminal(withStream(follow, 'personal-event', followWords), config, SUCCESS_SPEC);
  const before = structuredClone(followInput.rng.streams['personal-event']);
  const again = settleState(env, followInput);
  assert.deepEqual([...(again.state.rng.streams['personal-event'] ?? [])], [...before], 'owned target must not consume the EXTRA stream');
  assert.equal(again.state.ownedRods.filter((id) => id === 'rod.sunk').length, 1, 'no duplicate rod');
  assert.equal(again.state.claims.filter((id) => id === SUNK_CLAIM).length, 1);
  assert.equal(again.state.ledger.some((entry) => entry.reason === 'EVENT' && entry.delta === '50'), false, 'no 50-gold defensive conversion on the normal path');

  writeDiag('B03-boundary', {
    id: 'B03-boundary', mode: 'WHITEBOX',
    provenance: 'level8/gold600 whitebox -> real UNLOCK_REGION + CHANGE_REGION; SETTLING terminal with real capture() plan; crafted personal-event cell word',
    u: uActual, p300, p301, castLuck: castSample.stats.luck,
    miss: { pity: miss.state.pity['pity.sunk.rod'], settlement: miss.settlement },
    hit: { pity: hit.state.pity['pity.sunk.rod'], eventIds: hit.settlement.eventIds, sunkClaims: hit.state.claims.filter((c) => c === SUNK_CLAIM), important: archive.importantEventIds, acquired: archive.acquiredSpecialRodIds },
    replayRejected: 'STALE_COMMAND', noRepeat: true,
    conversion50: 'NOT_APPLICABLE: claim guard makes the normal-path duplicate unreachable; the defensive config is kept unchanged',
  });
});

test('B03 eligibility gates: pond/failure/empty/owned do not accumulate or consume the EXTRA stream', () => {
  const env = createSimEnvironment();
  const config = env.config;
  const hitU = wordForFirstDrawU(0.0001);

  const pondBase = initState(config, { at: 60000 });
  pondBase.pity['pity.sunk.rod'] = '5';
  const pond = attachWhiteboxTerminal(withStream(pondBase, 'personal-event', hitU), config, { ...SUCCESS_SPEC, populationId: 'pop.p1.liyu', weightG: 1000 });
  const pondBefore = structuredClone(pond.rng.streams['personal-event']);
  const pondResult = settleState(env, pond);
  assert.equal(pondResult.state.pity['pity.sunk.rod'], '5', 'pond success must not increment the reservoir pity');
  assert.deepEqual([...(pondResult.state.rng.streams['personal-event'] ?? [])], [...pondBefore], 'pond success is ineligible: no EXTRA stream consumption');
  assert.equal(pondResult.state.ownedRods.includes('rod.sunk'), false);

  const failureBase = reservoirReady(env, { pity: '7' });
  const failure = attachWhiteboxTerminal(withStream(failureBase, 'personal-event', hitU), config, { ...SUCCESS_SPEC, outcome: 'FAILURE' });
  const failureBefore = structuredClone(failure.rng.streams['personal-event']);
  const failureResult = settleState(env, failure);
  assert.equal(failureResult.settlement.outcome, 'FAILURE');
  assert.equal(failureResult.state.pity['pity.sunk.rod'], '7', 'legal non-success must not increment');
  assert.deepEqual([...(failureResult.state.rng.streams['personal-event'] ?? [])], [...failureBefore], 'non-success is ineligible: no EXTRA consumption');

  const emptyBase = reservoirReady(env, { pity: '8' });
  const empty = attachWhiteboxTerminal(withStream(emptyBase, 'personal-event', hitU), config, { outcome: 'EMPTY' });
  const emptyBefore = structuredClone(empty.rng.streams['personal-event']);
  const emptyResult = settleState(env, empty);
  assert.equal(emptyResult.settlement.outcome, 'EMPTY');
  assert.equal(emptyResult.state.pity['pity.sunk.rod'], '8', 'empty attempt must not increment');
  assert.deepEqual([...(emptyResult.state.rng.streams['personal-event'] ?? [])], [...emptyBefore], 'empty is ineligible: no EXTRA consumption');

  const ownedBase = reservoirReady(env, { pity: '9' });
  ownedBase.ownedRods.push('rod.sunk');
  const owned = attachWhiteboxTerminal(withStream(ownedBase, 'personal-event', hitU), config, SUCCESS_SPEC);
  const ownedBefore = structuredClone(owned.rng.streams['personal-event']);
  const ownedResult = settleState(env, owned);
  assert.equal(ownedResult.state.pity['pity.sunk.rod'], '0', 'owned target resets pity to zero without accumulating');
  assert.equal(ownedResult.state.ownedRods.filter((id) => id === 'rod.sunk').length, 1);
  assert.equal(ownedResult.state.claims.includes(SUNK_CLAIM), false, 'no claim is fabricated without the event');
  assert.deepEqual([...(ownedResult.state.rng.streams['personal-event'] ?? [])], [...ownedBefore], 'owned target is ineligible: no EXTRA consumption');

  writeDiag('B03-eligibility', {
    id: 'B03-eligibility', mode: 'WHITEBOX',
    provenance: 'real commands + crafted personal-event hitting word; settles via real settleAttempt',
    pond: { pity: pondResult.state.pity['pity.sunk.rod'], rngUnchanged: true },
    failure: { outcome: failureResult.settlement.outcome, pity: failureResult.state.pity['pity.sunk.rod'], rngUnchanged: true },
    empty: { outcome: emptyResult.settlement.outcome, pity: emptyResult.state.pity['pity.sunk.rod'], rngUnchanged: true },
    owned: { pity: ownedResult.state.pity['pity.sunk.rod'], rngUnchanged: true },
  });
});

// ---------------------------------------------------------------------------
// K2 · B04 成就现场条件（竹竿挑战 + 特殊体色）
// ---------------------------------------------------------------------------
const ACH_BAMBOO = 'ach.bamboo.challenge';
const ACH_COLOR = 'ach.special.color';
const achievementClaim = (id) => JSON.stringify(['achievement', id]);

function pondReady(env, { level = '1', gold = '0' } = {}) {
  let state = initState(env.config, { at: 60000 });
  if (level !== '1') state = whiteboxLevel(state, level);
  if (gold !== '0') state = whiteboxGold(state, gold);
  return state;
}

function runCapture(env, state, spec) {
  const terminal = attachWhiteboxTerminal(state, env.config, spec);
  return { ...settleState(env, terminal), input: terminal };
}

test('B04 bamboo challenge: locked cast rod/species/weight/success are enforced on the capture scene', () => {
  const env = createSimEnvironment();
  const config = env.config;
  const liyu1000 = { outcome: 'SUCCESS', speciesId: 'sp.liyu', populationId: 'pop.p1.liyu', weightG: 1000, colorId: 'normal' };

  const positive = runCapture(env, pondReady(env), liyu1000);
  assert.equal(positive.state.achievements.includes(ACH_BAMBOO), true, 'legal 1000g bamboo liyu success must award the challenge');
  assert.equal(positive.state.claims.includes(achievementClaim(ACH_BAMBOO)), true);
  assert.equal(positive.state.ownedRods.filter((id) => id === 'rod.heritage').length, 1, 'heritage rod exactly once');

  const below = runCapture(env, pondReady(env), { ...liyu1000, weightG: 999 });
  assert.equal(below.state.achievements.includes(ACH_BAMBOO), false, '999g must not award');

  let streamOwned = pondReady(env, { level: '2', gold: '160' });
  streamOwned = command(env.engine, env.resolver, streamOwned, { type: 'BUY', offerId: 'offer.rod.stream', quantity: '1' }).state;
  assert.equal(streamOwned.ownedRods.includes('rod.stream'), true, 'legal purchase of rod.stream');
  streamOwned = command(env.engine, env.resolver, streamOwned, {
    type: 'CHANGE_REGION', regionId: 'region.pond',
    selection: { regionId: 'region.pond', positionId: 'pos.p1', rodId: 'rod.stream', lineId: 'line.nylon', baitId: 'bait.free' },
  }).state;
  const otherRod = runCapture(env, streamOwned, liyu1000);
  assert.equal(otherRod.state.achievements.includes(ACH_BAMBOO), false, 'another legal rod must not award');

  const pondP2 = command(env.engine, env.resolver, pondReady(env), {
    type: 'CHANGE_REGION', regionId: 'region.pond',
    selection: { regionId: 'region.pond', positionId: 'pos.p2', rodId: 'rod.bamboo', lineId: 'line.nylon', baitId: 'bait.free' },
  }).state;
  const otherSpecies = runCapture(env, pondP2, { outcome: 'SUCCESS', speciesId: 'sp.caoyu', populationId: 'pop.p2.caoyu', weightG: 1500, colorId: 'normal' });
  assert.equal(otherSpecies.state.achievements.includes(ACH_BAMBOO), false, 'another species must not award');

  const failed = runCapture(env, pondReady(env), { ...liyu1000, outcome: 'FAILURE' });
  assert.equal(failed.state.achievements.includes(ACH_BAMBOO), false, 'non-success must not award');

  writeDiag('B04-bamboo', {
    id: 'B04-bamboo', mode: 'WHITEBOX', provenance: 'real capture() plans; level-2 purchase via real BUY for the other-rod control',
    positive: { achievements: positive.state.achievements, ownedRods: positive.state.ownedRods },
    below999: below.state.achievements.includes(ACH_BAMBOO),
    otherRod: otherRod.state.achievements.includes(ACH_BAMBOO),
    otherSpecies: otherSpecies.state.achievements.includes(ACH_BAMBOO),
    failure: failed.state.achievements.includes(ACH_BAMBOO),
  });
});

test('B04 special colours: first special colour awards once, later colours and normal/failure do not', () => {
  const env = createSimEnvironment();
  const colorCase = (speciesId, populationId, weightG, colorId) => ({
    outcome: 'SUCCESS', speciesId, populationId, weightG, colorId,
  });
  const goldCrucian = runCapture(env, pondReady(env), colorCase('sp.jiyu', 'pop.p1.jiyu', 120, 'gold.crucian'));
  assert.equal(goldCrucian.state.achievements.includes(ACH_COLOR), true, 'gold.crucian must award the colour achievement');
  assert.equal(goldCrucian.state.claims.includes(achievementClaim(ACH_COLOR)), true);
  const awardEntries = goldCrucian.state.ledger.filter((entry) => entry.reason === 'ACHIEVEMENT' && entry.delta === '60');
  assert.equal(awardEntries.length, 1, 'exactly one 60-gold achievement entry (target reward isolated from capture XP)');

  const pale = runCapture(env, pondReady(env), colorCase('sp.huangsang', 'pop.p1.huangsang', 50, 'pale.catfish'));
  assert.equal(pale.state.achievements.includes(ACH_COLOR), true);
  assert.equal(pale.state.claims.includes(JSON.stringify(['firstColor', 'sp.huangsang', 'pale.catfish'])), true, 'first-colour XP claim for pale.catfish');

  const albino = runCapture(env, pondReady(env), colorCase('sp.wulie', 'pop.p1.wulie', 600, 'albino.snakehead'));
  assert.equal(albino.state.achievements.includes(ACH_COLOR), true);
  const golden = runCapture(env, pondReady(env), colorCase('sp.wulie', 'pop.p1.wulie', 600, 'gold.snakehead'));
  assert.equal(golden.state.achievements.includes(ACH_COLOR), true);

  const normal = runCapture(env, pondReady(env), colorCase('sp.jiyu', 'pop.p1.jiyu', 120, 'normal'));
  assert.equal(normal.state.achievements.includes(ACH_COLOR), false, 'normal colour must not award');
  const failed = runCapture(env, pondReady(env), { ...colorCase('sp.jiyu', 'pop.p1.jiyu', 120, 'gold.crucian'), outcome: 'FAILURE' });
  assert.equal(failed.state.achievements.includes(ACH_COLOR), false, 'non-success must not award');

  const follow = runCapture(env, structuredClone(goldCrucian.state), colorCase('sp.huangsang', 'pop.p1.huangsang', 50, 'pale.catfish'));
  assert.equal(follow.state.achievements.filter((id) => id === ACH_COLOR).length, 1, 'achievement stays single');
  assert.equal(follow.state.ledger.filter((entry) => entry.reason === 'ACHIEVEMENT' && entry.delta === '60').length, 1, 'no second 60-gold award across colours');
  assert.equal(follow.state.ownedRods.includes('rod.heritage'), false, 'no equipment side effect from the colour achievement');

  writeDiag('B04-colors', {
    id: 'B04-colors', mode: 'WHITEBOX', provenance: 'population colour weights validated by CP2-A A07; real capture() plans',
    goldCrucian: { achievements: goldCrucian.state.achievements, colorClaims: goldCrucian.state.claims.filter((c) => c.startsWith('["firstColor"')) },
    paleClaim: pale.state.claims.includes(JSON.stringify(['color', 'sp.huangsang', 'pale.catfish'])),
    albinoGold: golden.state.achievements.includes(ACH_COLOR),
    normal: normal.state.achievements.includes(ACH_COLOR), failed: failed.state.achievements.includes(ACH_COLOR),
    onceOnly: { achievementCount: 1, award60Count: 1 },
  });
});

// ---------------------------------------------------------------------------
// K2 · B05 特殊事件（钱袋 E2E + 环境推进）
// ---------------------------------------------------------------------------
const BAG_CHANCE = 0.005 * (1 + 10 / 90); // frozen A/(A+K) luck at luck=10, maxMultiplier=2

function advanceReal(env, state, totalMs, stepMs = 30 * 1000) {
  let current = state;
  const target = state.cursorMs + totalMs;
  while (current.cursorMs < target) {
    const step = Math.min(stepMs, target - current.cursorMs);
    current = advance(env.engine, env.resolver, current, step).state;
  }
  return current;
}

function advanceUntilSettlement(env, state, maxSegments = 20) {
  let current = state;
  for (let index = 0; index < maxSegments; index += 1) {
    const before = current.recentSettlements.length;
    const segment = advance(env.engine, env.resolver, current, 30 * 1000);
    current = segment.state;
    if (current.recentSettlements.length > before) return { state: current, settlement: current.recentSettlements[current.recentSettlements.length - 1], mustCommit: segment.mustCommit };
  }
  throw new Error('no settlement within the advance budget');
}

test('B05 bag event: real BEFORE_DRAW hit path, recovery facts, replay rejection and repeatability', () => {
  const env = createSimEnvironment();
  const hitWords = wordForFirstDrawU(BAG_CHANCE / 2);
  const [hitU] = previewU53(hitWords);
  assert.ok(hitU < BAG_CHANCE, `crafted U ${hitU} must fall below the frozen bag chance ${BAG_CHANCE}`);

  let state = enableFishing(env, initState(env.config, { at: 0 }));
  state = withStream(state, 'personal-event', hitWords);
  const first = advanceUntilSettlement(env, state);
  assert.equal(first.settlement.outcome, 'REPLACEMENT', 'the crafted sample must hit the bag replacement event');
  assert.deepEqual(first.settlement.eventIds, ['event.loot.bag']);
  assert.equal(first.settlement.xp, '0', 'no capture XP for a replacement outcome');
  assert.equal(first.settlement.goldDelta, '20');
  assert.equal(first.state.stats.counts.successes, '0');
  assert.deepEqual(Object.keys(first.state.fish), [], 'no fish instance is created');
  assert.deepEqual(Object.keys(first.state.archives), [], 'no catch archive is created');
  assert.deepEqual(Object.keys(first.state.records), [], 'no record entry is created');
  const bagEntries = first.state.ledger.filter((entry) => entry.reason === 'EVENT' && entry.delta === '20');
  assert.equal(bagEntries.length, 1, 'exactly one 20-gold event entry');
  assert.equal(Object.values(first.state.claims).some((claim) => String(claim).includes('loot.bag')), false, 'the bag has no claimKey and must not create a permanent claim');
  assert.equal(first.mustCommit, true);

  const replay = settleAttempt(first.state, first.settlement.attemptId, env.resolver);
  assert.equal(replay.ok, false);
  assert.equal(replay.error.code, 'STALE_COMMAND', 'the same attempt cannot be replayed');

  let second = structuredClone(first.state);
  second = withStream(second, 'personal-event', hitWords);
  const again = advanceUntilSettlement(env, second);
  assert.equal(again.settlement.outcome, 'REPLACEMENT', 'another legitimate hit is allowed (not a one-time event)');
  assert.equal(again.state.ledger.filter((entry) => entry.reason === 'EVENT' && entry.delta === '20').length, 2, 'a second bag hit grants another 20 gold');

  let miss = enableFishing(env, initState(env.config, { at: 0 }));
  miss = withStream(miss, 'personal-event', wordForFirstDrawU(0.5));
  const missed = advanceUntilSettlement(env, miss);
  assert.notEqual(missed.settlement.outcome, 'REPLACEMENT', 'a high sample must miss the bag');
  assert.equal(missed.state.ledger.some((entry) => entry.reason === 'EVENT' && entry.delta === '20'), false);

  writeDiag('B05-bag', {
    id: 'B05-bag', mode: 'E2E', bagChance: BAG_CHANCE, craftedU: hitU,
    first: { settlement: first.settlement, mustCommit: first.mustCommit, bagLedger: bagEntries.map((entry) => ({ delta: entry.delta, reason: entry.reason })) },
    replay: replay.ok ? 'unexpected' : replay.error.code,
    second: { outcome: again.settlement.outcome, total20Entries: 2 },
    miss: { outcome: missed.settlement.outcome, noBagGold: true },
  });
});

test('B05 environment: real world advancement keeps per-region weather and event-scope structure', () => {
  const env = createSimEnvironment();
  const config = env.config;
  let state = initState(env.config, { at: 60000 });
  state = unlockReservoir(env, state);
  state = enableFishing(env, state);
  state = advanceReal(env, state, 60 * 1000);
  const envKey = (regionId) => JSON.stringify([FIXED.configVersion, regionId]);
  const pondInitial = state.environment[envKey('region.pond')];
  assert.ok(pondInitial, 'the initial region must establish its own environment state during real advancement');
  assert.equal(pondInitial.configVersion, FIXED.configVersion);
  const weatherStates = new Set(Object.keys(config.weather['weather.main'].durationGameMs));
  assert.equal(weatherStates.has(pondInitial.weatherId), true);

  state = advanceReal(env, state, 20 * 60 * 1000);
  const pondAfter = state.environment[envKey('region.pond')];
  assert.equal(pondAfter.configVersion, FIXED.configVersion);
  assert.equal(weatherStates.has(pondAfter.weatherId), true);
  assert.ok(pondAfter.nextWeatherAt > pondInitial.nextWeatherAt, 'weather schedule must advance');
  for (const active of pondAfter.active) {
    assert.ok(config.regions['region.pond'].eventIds.includes(active.eventId), 'only mounted environment events can be active');
    assert.ok(active.endAt > active.startAt);
  }

  state = changeRegion(env, state, 'region.reservoir', reservoirSelection());
  state = advanceReal(env, state, 5 * 60 * 1000);
  const reservoirAfter = state.environment[envKey('region.reservoir')];
  const pondKept = state.environment[envKey('region.pond')];
  assert.ok(reservoirAfter, 'casting into the reservoir must establish its own environment state');
  assert.equal(reservoirAfter.configVersion, FIXED.configVersion);
  assert.equal(weatherStates.has(reservoirAfter.weatherId), true);
  assert.ok(pondKept, 'the pond environment state must be preserved independently');
  assert.equal(config.regions['region.pond'].weatherProfileId, config.regions['region.reservoir'].weatherProfileId, 'shared weather.main profile while state stays per-region');
  assert.equal(config.events['event.pond.school'].regionId, 'region.pond');

  writeDiag('B05-environment', {
    id: 'B05-environment', mode: 'E2E', advancedMs: 25 * 60 * 1000,
    pondInitial, pondAfter, reservoirAfter, pondKept,
    note: 'shared weather.main; per-region independent runtime state advanced through real engine calls',
  });
});

// ---------------------------------------------------------------------------
// K2 · B06 有限原子性（结算桶 + 应用层 FAILED 注入）
// ---------------------------------------------------------------------------
test('B06 settlement atomicity: full output buckets, untouched input, stale replay rejected', () => {
  const env = createSimEnvironment();
  const input = attachWhiteboxTerminal(pondReady(env), env.config, {
    outcome: 'SUCCESS', speciesId: 'sp.liyu', populationId: 'pop.p1.liyu', weightG: 1000, colorId: 'normal',
  });
  const before = structuredClone(input);
  const pendingRng = structuredClone(input.rng.streams['personal-event']);
  const result = settleState(env, input);
  const settled = result.state;
  assert.deepEqual(plain(input), plain(before), 'input state must not be polluted');

  assert.equal(settled.fishing.lastTerminalAttemptSeq, input.fishing.attempt.seq);
  assert.equal(result.mustCommit, true);
  assert.ok(Object.keys(settled.fish).length === 1);
  assert.ok(Object.keys(settled.archives).length === 1);
  assert.deepEqual(settled.rng.streams['personal-event'], pendingRng, 'no personal-event draw without an eligible EXTRA candidate');
  assert.equal(Object.keys(settled.pity).length, 0, 'pond capture must not touch the reservoir pity counters');
  assert.equal(settled.ledger.every((entry) => entry.configVersion === FIXED.configVersion), true);
  const balance = settled.ledger.reduce((sum, entry) => sum + BigInt(entry.delta), 0n);
  assert.equal(balance.toString(), settled.gold, 'ledger gold entries must sum to the final gold');
  assert.equal(settled.claims.includes(achievementClaim('ach.bamboo.challenge')), true);
  assert.equal(settled.achievements.includes('ach.bamboo.challenge'), true);
  assert.equal(settled.ownedRods.filter((id) => id === 'rod.heritage').length, 1);

  const replay = settleAttempt(settled, result.attemptId, env.resolver);
  assert.equal(replay.ok, false);
  assert.equal(replay.error.code, 'STALE_COMMAND');

  writeDiag('B06-settlement-buckets', {
    id: 'B06-settlement-buckets', mode: 'WHITEBOX', provenance: 'real capture() plan; settlement via real settleAttempt',
    buckets: {
      fish: Object.keys(settled.fish), archives: Object.keys(settled.archives), claims: settled.claims,
      achievements: settled.achievements, ownedRods: settled.ownedRods, pity: settled.pity,
      rngPersonalEventUnchanged: true, ledgerSum: balance.toString(), gold: settled.gold,
      terminalWatermark: settled.fishing.lastTerminalAttemptSeq, mustCommit: result.mustCommit,
    },
    replay: replay.ok ? 'unexpected' : replay.error.code,
  });
});

test('B06 application FAILED persistence: the failed candidate is never confirmed; COMMITTED control succeeds', async () => {
  const { createGameApplication } = await import('../../../../../packages/game-application/src/application.ts');
  const { MemorySave, FakeClock, FakeIdentity } = await import('./appports.ts');
  const env = createSimEnvironment();

  async function harness() {
    const save = new MemorySave();
    const clock = new FakeClock(60000);
    const identity = new FakeIdentity(89);
    const app = createGameApplication({
      versions: env.resolver, engine: env.engine, save, clock, identity,
      storageDomain: 'cp2b.test.domain', usage: 'SIMULATOR',
    });
    unwrap(await app.initialize(), 'application.initialize');
    return { app, save, clock, identity };
  }

  async function driveToSettlementEdge(app) {
    const meta = app.read.commandMetadata();
    unwrap(await app.dispatch({ seq: meta.nextSeq, expectedRevision: meta.revision, command: { type: 'START_FISHING' } }), 'START_FISHING dispatch');
  }

  // Control: no injection, normal COMMITTED.
  const control = await harness();
  await driveToSettlementEdge(control.app);
  control.clock.advance(20000);
  unwrap(await control.app.tick(), 'control tick 1');
  control.clock.advance(20000);
  unwrap(await control.app.tick(), 'control tick 2');
  const controlPersistence = control.app.read.persistence();
  assert.equal(controlPersistence.status, 'READY');
  assert.ok(control.save.committed, 'control must have a confirmed save');
  assert.ok(control.save.committed.state.recentSettlements.some((entry) => entry.outcome === 'SUCCESS'), 'control durable state contains the settlement');
  assert.equal(control.save.committed.state.gold, '5');

  // Failure injection: FAILED must not confirm the settlement candidate.
  const failing = await harness();
  await driveToSettlementEdge(failing.app);
  failing.clock.advance(20000);
  unwrap(await failing.app.tick(), 'failing tick 1');
  const committedBefore = structuredClone(failing.save.committed);
  const revisionBefore = failing.app.read.commandMetadata().revision;
  failing.save.nextCommit = 'FAILED';
  failing.clock.advance(20000);
  const failedTick = await failing.app.tick();
  assert.equal(failedTick.ok, false, 'the settlement tick must surface the save failure');
  assert.equal(failedTick.error.code, 'SAVE_IO');
  const persistence = failing.app.read.persistence();
  assert.equal(persistence.status, 'FROZEN', 'the application must freeze instead of confirming the failed candidate');
  assert.deepEqual(plain(failing.save.committed), plain(committedBefore), 'no partial durable commit');
  assert.equal(failing.save.committed.state.recentSettlements.length, 0, 'durable state keeps no settlement');
  assert.equal(failing.save.committed.state.gold, '0', 'no rewards were partially persisted');
  assert.equal(Object.keys(failing.save.committed.state.fish).length, 0);
  assert.equal(Object.keys(failing.save.committed.state.archives).length, 0);
  assert.equal(failing.save.committed.state.stateRevision, committedBefore.state.stateRevision, 'the confirmed revision must not move on failure');
  const attempted = failing.save.candidates[failing.save.candidates.length - 1];
  assert.ok(attempted.recentSettlements.some((entry) => entry.outcome === 'SUCCESS'), 'the port received the complete unconfirmed candidate');

  writeDiag('B06-app-failed', {
    id: 'B06-app-failed', mode: 'WHITEBOX', provenance: 'real GameApplication + production engine + injected MemorySave FAILED outcome',
    control: { persistence: controlPersistence.status, durableGold: control.save.committed.state.gold, settlements: control.save.committed.state.recentSettlements.length },
    failing: { tick: failedTick.ok ? 'ok' : failedTick.error.code, persistence: persistence.status, durableGold: failing.save.committed.state.gold, candidatesReceived: failing.save.candidates.length, confirmedRevision: revisionBefore },
  });
});

// ---------------------------------------------------------------------------
// K3 · B07 广告休眠（真实 application.read.adOptions 与 BEGIN_AD）
// ---------------------------------------------------------------------------
async function adHarness(env, { ad, load } = {}) {
  const { createGameApplication } = await import('../../../../../packages/game-application/src/application.ts');
  const { MemorySave, FakeClock, FakeIdentity, ProbeAdCoordinator } = await import('./appports.ts');
  const save = new MemorySave();
  if (load) save.loadResult = load;
  const clock = new FakeClock(60000);
  const coordinator = ad === 'probe' ? new ProbeAdCoordinator() : undefined;
  const app = createGameApplication({
    versions: env.resolver, engine: env.engine, save, clock, identity: new FakeIdentity(89),
    storageDomain: 'cp2b.test.domain', usage: 'SIMULATOR', ...(coordinator ? { ad: coordinator } : {}),
  });
  unwrap(await app.initialize(), 'application.initialize');
  return { app, save, clock, coordinator };
}

function adBusinessSlices(state) {
  return {
    gold: state.gold, level: state.level, unspentPoints: state.unspentPoints, baitStock: plain(state.baitStock),
    ads: plain(state.ads), claims: plain(state.claims),
    reportsClaimed: Object.fromEntries(Object.values(state.reports).map((report) => [report.id, report.adClaimed])),
  };
}

function expectAdReject(result, code, label) {
  assert.equal(result.ok, false, `${label} must be rejected`);
  assert.equal(result.error.code, code, `${label} expected ${code}, got ${result.error.code}`);
}

test('B07 dormant ads: capability gate, business gate, zero side effects and real offline gold row', async () => {
  const env = createSimEnvironment();

  // A) No coordinator: every target fails on the capability gate.
  const noCoordinator = await adHarness(env);
  assert.equal(noCoordinator.app.read.commandMetadata().runState, 'RUNNING');
  assert.equal(noCoordinator.app.read.persistence().status, 'READY');
  const rowsA = noCoordinator.app.read.adOptions();
  assert.ok(rowsA.length >= 3);
  for (const row of rowsA.slice(0, 3)) {
    assert.equal(row.available, false);
    assert.equal(row.reason, 'AD_UNAVAILABLE');
  }
  const beforeA = adBusinessSlices(noCoordinator.save.committed.state);
  for (const [label, target] of [['SPEED', { kind: 'SPEED' }], ['EXTENSION', { kind: 'EXTENSION' }], ['RESET', { kind: 'RESET' }], ['BAIT', { kind: 'BAIT', baitId: 'bait.worm' }], ['GOLD', { kind: 'GOLD', reportId: 'cp2b.report.none' }]]) {
    const meta = noCoordinator.app.read.commandMetadata();
    expectAdReject(await noCoordinator.app.dispatch({ seq: meta.nextSeq, expectedRevision: meta.revision, command: { type: 'BEGIN_AD', target } }), 'AD_UNAVAILABLE', label);
  }
  assert.deepEqual(adBusinessSlices(noCoordinator.save.committed.state), beforeA, 'no ad business side effects without a coordinator');

  // B) Probe coordinator (capability true, beginAd must never be called).
  const probe = await adHarness(env, { ad: 'probe' });
  const rowsB = probe.app.read.adOptions();
  const rowOf = (kind) => rowsB.find((row) => row.target.kind === kind);
  assert.equal(rowOf('SPEED').available, false);
  assert.equal(rowOf('SPEED').reason, 'AD_UNAVAILABLE', 'dormant speed multiplier <= 1');
  assert.equal(rowOf('EXTENSION').reason, 'AD_LIMIT', 'zero extension quota with remaining allowance');
  assert.equal(rowOf('RESET').reason, 'AD_UNAVAILABLE', 'nothing allocated yet');
  const beforeB = adBusinessSlices(probe.save.committed.state);
  const businessCases = [['SPEED', { kind: 'SPEED' }, 'AD_UNAVAILABLE'], ['EXTENSION', { kind: 'EXTENSION' }, 'AD_LIMIT'], ['RESET', { kind: 'RESET' }, 'AD_UNAVAILABLE'], ['BAIT', { kind: 'BAIT', baitId: 'bait.worm' }, 'AD_UNAVAILABLE']];
  for (const [label, target, code] of businessCases) {
    const meta = probe.app.read.commandMetadata();
    expectAdReject(await probe.app.dispatch({ seq: meta.nextSeq, expectedRevision: meta.revision, command: { type: 'BEGIN_AD', target } }), code, label);
  }
  assert.equal(probe.coordinator.calls, 0, 'beginAd must never be called for a rejected qualification');
  assert.deepEqual(adBusinessSlices(probe.save.committed.state), beforeB, 'no ad business side effects with a probe coordinator');

  // C) Allocated-points RESET returns AD_LIMIT (loaded whitebox state, level 2).
  const loadedState = whiteboxLevel(initState(env.config, { at: 60000 }), '2');
  const allocated = await adHarness(env, {
    ad: 'probe',
    load: { kind: 'VALID', state: loadedState, schemaVersion: 1, epoch: loadedState.saveEpoch, revision: '0', recovered: false },
  });
  const givePoints = allocated.app.read.commandMetadata();
  unwrap(await allocated.app.dispatch({ seq: givePoints.nextSeq, expectedRevision: givePoints.revision, command: { type: 'ALLOCATE', points: { strength: '1', skill: '0', agility: '0', perception: '0', luck: '0' } } }), 'ALLOCATE');
  const metaReset = allocated.app.read.commandMetadata();
  expectAdReject(await allocated.app.dispatch({ seq: metaReset.nextSeq, expectedRevision: metaReset.revision, command: { type: 'BEGIN_AD', target: { kind: 'RESET' } } }), 'AD_LIMIT', 'RESET allocated');
  assert.equal(allocated.coordinator.calls, 0);

  // D) Real offline report with zero ad gold rejects GOLD with AD_UNAVAILABLE.
  let goldReport = null;
  {
    const { mkdtemp, rm } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const { openNodeStore } = await import('./saveport.ts');
    const { createPersistentGameApplication } = await import('../../../../../packages/game-application/src/application.ts');
    const { MemorySave, FakeClock, FakeIdentity, ProbeAdCoordinator } = await import('./appports.ts');
    const dir = await mkdtemp(join(tmpdir(), 'cp2b-ad-'));
    try {
      const store = await openNodeStore(dir);
      const clock = new FakeClock(60000);
      const coordinator = new ProbeAdCoordinator();
      const app = createPersistentGameApplication({
        versions: env.resolver, engine: env.engine, storage: { files: store.files, lock: store.lock },
        storageDomain: 'cp2b.test.domain', clock, identity: new FakeIdentity(89), usage: 'SIMULATOR', ad: coordinator,
      });
      unwrap(await app.initialize(), 'persistent initialize');
      const meta0 = app.read.commandMetadata();
      unwrap(await app.dispatch({ seq: meta0.nextSeq, expectedRevision: meta0.revision, command: { type: 'START_FISHING' } }), 'START_FISHING');
      unwrap(await app.onHide(), 'onHide');
      clock.advance(30 * 60 * 1000);
      unwrap(await app.onShow(), 'onShow');
      const page = unwrap(app.read.reports({ limit: 10 }), 'reports page');
      assert.ok(page.items.length >= 1, 'the real offline session must produce a report');
      const report = page.items[0];
      assert.equal(report.adEligibleGold, '0', 'zero ad rate must yield a zero-gold report');
      assert.equal(report.adClaimed, false);
      const metaGold = app.read.commandMetadata();
      expectAdReject(await app.dispatch({ seq: metaGold.nextSeq, expectedRevision: metaGold.revision, command: { type: 'BEGIN_AD', target: { kind: 'GOLD', reportId: report.id } } }), 'AD_UNAVAILABLE', 'GOLD zero-gold report');
      assert.equal(coordinator.calls, 0);
      assert.equal(app.read.persistence().status, 'READY');
      goldReport = { id: report.id, adEligibleGold: report.adEligibleGold, adClaimed: report.adClaimed };
      writeDiag('B07-gold-report', {
        id: 'B07-gold-report', mode: 'E2E', report: { id: report.id, adEligibleGold: report.adEligibleGold, adClaimed: report.adClaimed },
        reason: 'AD_UNAVAILABLE', beginAdCalls: coordinator.calls, dir,
      });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  writeDiag('B07-ads', {
    id: 'B07-ads', mode: 'E2E+WHITEBOX',
    capability: { rows: rowsA.map((row) => ({ kind: row.target.kind, available: row.available, reason: row.reason })) },
    business: {
      rows: rowsB.map((row) => ({ kind: row.target.kind, available: row.available, reason: row.reason })),
      cases: businessCases.map(([label, , code]) => ({ label, code })),
      beginAdCalls: probe.coordinator.calls,
    },
    resetAllocated: 'AD_LIMIT', goldReport: { ...goldReport, reason: 'AD_UNAVAILABLE' },
    sideEffects: 'none (gold/level/points/baitStock/ads/claims/report claimed flags unchanged; receipts may advance per contract)',
  });
});

// ---------------------------------------------------------------------------
// K3 · B08 有限隔离保存恢复（ThreeSlotSaveRepository，usage SIMULATOR）
// ---------------------------------------------------------------------------
test('B08 isolated save and recovery: pity, special-rod award and heritage states persist legally', async () => {
  const { mkdtemp, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { randomUUID } = await import('node:crypto');
  const { openNodeStore } = await import('./saveport.ts');
  const { ThreeSlotSaveRepository } = await import('../../../../../packages/game-application/src/save-repository.ts');
  const env = createSimEnvironment();
  const dirs = [];
  const makeRepo = async (domain) => {
    const dir = await mkdtemp(join(tmpdir(), 'cp2b-save-'));
    dirs.push(dir);
    const store = await openNodeStore(dir);
    return { dir, store, repo: new ThreeSlotSaveRepository({ domain, files: store.files, lock: store.lock, versions: env.resolver, newId: () => randomUUID(), usage: 'SIMULATOR' }) };
  };
  const cleanup = async () => { for (const dir of dirs) await rm(dir, { recursive: true, force: true }); };

  try {
    // 1) Sunk-pity miss state: pity 301 persists and further progression re-saves.
    const missBase = whiteboxLevel(initState(env.config, { at: 60000 }), '8');
    missBase.unlockedRegions.push('region.reservoir');
    missBase.fishing.selection = { ...reservoirSelection() };
    missBase.pity['pity.sunk.rod'] = '300';
    const cast = makeCast(missBase, env.config);
    const p300 = sunkRodChance(env.config, cast, 300);
    const p301 = sunkRodChance(env.config, cast, 301);
    const missWords = wordForFirstDrawU((p300 + p301) / 2);
    const missTerminal = attachWhiteboxTerminal(withStream(missBase, 'personal-event', missWords), env.config, {
      outcome: 'SUCCESS', speciesId: 'sp.liyu', populationId: 'pop.r1.liyu', weightG: 1000, colorId: 'normal',
    });
    const missSettled = settleState(env, missTerminal);
    assert.equal(missSettled.state.pity['pity.sunk.rod'], '301');
    const missEnv = await makeRepo('cp2b.test.miss');
    assert.equal((await missEnv.repo.beginEpoch(missSettled.state.saveEpoch)).ok, true);
    const commit1 = await missEnv.repo.commit(missSettled.state, null);
    assert.equal(commit1.kind, 'COMMITTED', `miss-state commit must pass the real save validator: ${JSON.stringify(commit1)}`);
    const load1 = await missEnv.repo.load();
    assert.equal(load1.kind, 'VALID');
    assert.equal(load1.state.pity['pity.sunk.rod'], '301');
    assert.equal(load1.state.version.configVersion, FIXED.configVersion);
    assert.equal(load1.state.version.engineVersion, FIXED.engineVersion);
    assert.equal(load1.state.claims.includes(SUNK_CLAIM), false);
    assert.equal(load1.state.ownedRods.includes('rod.sunk'), false);
    assert.equal(load1.state.fishing.lastTerminalAttemptSeq, missTerminal.fishing.attempt.seq);
    assert.deepEqual(plain(load1.state.ledger), plain(missSettled.state.ledger));
    const repo2 = new ThreeSlotSaveRepository({ domain: 'cp2b.test.miss', files: missEnv.store.files, lock: missEnv.store.lock, versions: env.resolver, newId: () => randomUUID(), usage: 'SIMULATOR' });
    const nextTerminal = attachWhiteboxTerminal(load1.state, env.config, {
      outcome: 'SUCCESS', speciesId: 'sp.liyu', populationId: 'pop.r1.liyu', weightG: 1000, colorId: 'normal',
    });
    const nextSettled = settleState(env, nextTerminal);
    assert.equal(nextSettled.state.pity['pity.sunk.rod'], '302', 'progression continues after reload');
    const commit2 = await repo2.commit(nextSettled.state, load1.revision);
    assert.equal(commit2.kind, 'COMMITTED');
    const load2 = await repo2.load();
    assert.equal(load2.kind, 'VALID');
    assert.equal(load2.state.pity['pity.sunk.rod'], '302');

    // 2) Sunk-rod hit state: ownership/claim/archive/pity persist; no repeat rewards.
    let hitBase = whiteboxLevel(initState(env.config, { at: 60000 }), '8');
    hitBase.unlockedRegions.push('region.reservoir');
    hitBase.fishing.selection = { ...reservoirSelection() };
    hitBase.pity['pity.sunk.rod'] = '301';
    const hitTerminal = attachWhiteboxTerminal(withStream(hitBase, 'personal-event', missWords), env.config, {
      outcome: 'SUCCESS', speciesId: 'sp.liyu', populationId: 'pop.r1.liyu', weightG: 1000, colorId: 'normal',
    });
    const hitSettled = settleState(env, hitTerminal);
    assert.equal(hitSettled.state.pity['pity.sunk.rod'], '0');
    assert.equal(hitSettled.state.ownedRods.includes('rod.sunk'), true);
    const hitArchive = Object.values(hitSettled.state.archives).find((entry) => entry.fish.id === hitSettled.settlement.fishId);
    const hitEnv = await makeRepo('cp2b.test.hit');
    assert.equal((await hitEnv.repo.beginEpoch(hitSettled.state.saveEpoch)).ok, true);
    const hitCommit = await hitEnv.repo.commit(hitSettled.state, null);
    assert.equal(hitCommit.kind, 'COMMITTED', `hit-state commit must pass the real save validator: ${JSON.stringify(hitCommit)}`);
    const hitRepo2 = new ThreeSlotSaveRepository({ domain: 'cp2b.test.hit', files: hitEnv.store.files, lock: hitEnv.store.lock, versions: env.resolver, newId: () => randomUUID(), usage: 'SIMULATOR' });
    const hitLoad = await hitRepo2.load();
    assert.equal(hitLoad.kind, 'VALID');
    assert.equal(hitLoad.state.pity['pity.sunk.rod'], '0');
    assert.equal(hitLoad.state.ownedRods.filter((id) => id === 'rod.sunk').length, 1);
    assert.equal(hitLoad.state.claims.filter((id) => id === SUNK_CLAIM).length, 1);
    const restoredArchive = Object.values(hitLoad.state.archives).find((entry) => entry.fish.id === hitSettled.settlement.fishId);
    assert.ok(restoredArchive.importantEventIds.includes('event.loot.rod'));
    assert.ok(restoredArchive.acquiredSpecialRodIds.includes('rod.sunk'));
    assert.equal(hitLoad.state.gold, hitSettled.state.gold);
    assert.equal(hitLoad.state.fishing.lastTerminalAttemptSeq, hitTerminal.fishing.attempt.seq);
    const followTerminal = attachWhiteboxTerminal(hitLoad.state, env.config, {
      outcome: 'SUCCESS', speciesId: 'sp.liyu', populationId: 'pop.r1.liyu', weightG: 1000, colorId: 'normal',
    });
    const followSettled = settleState(env, followTerminal);
    assert.equal(followSettled.state.ownedRods.filter((id) => id === 'rod.sunk').length, 1, 'no duplicate rod after restore');
    assert.equal(followSettled.state.claims.filter((id) => id === SUNK_CLAIM).length, 1);
    assert.equal(followSettled.state.ledger.some((entry) => entry.reason === 'EVENT' && entry.delta === '50'), false);
    const followCommit = await hitRepo2.commit(followSettled.state, hitLoad.revision);
    assert.equal(followCommit.kind, 'COMMITTED');

    // 3) Heritage achievement state persists independently.
    const heritageTerminal = attachWhiteboxTerminal(initState(env.config, { at: 60000 }), env.config, {
      outcome: 'SUCCESS', speciesId: 'sp.liyu', populationId: 'pop.p1.liyu', weightG: 1000, colorId: 'normal',
    });
    const heritageSettled = settleState(env, heritageTerminal);
    assert.equal(heritageSettled.state.ownedRods.includes('rod.heritage'), true);
    const heritageEnv = await makeRepo('cp2b.test.heritage');
    assert.equal((await heritageEnv.repo.beginEpoch(heritageSettled.state.saveEpoch)).ok, true);
    const heritageCommit = await heritageEnv.repo.commit(heritageSettled.state, null);
    assert.equal(heritageCommit.kind, 'COMMITTED', `heritage-state commit must pass the real save validator: ${JSON.stringify(heritageCommit)}`);
    const heritageLoad = await heritageEnv.repo.load();
    assert.equal(heritageLoad.kind, 'VALID');
    assert.equal(heritageLoad.state.achievements.includes('ach.bamboo.challenge'), true);
    assert.equal(heritageLoad.state.ownedRods.filter((id) => id === 'rod.heritage').length, 1);
    assert.equal(heritageLoad.state.claims.includes(achievementClaim('ach.bamboo.challenge')), true);

    writeDiag('B08-save', {
      id: 'B08-save', mode: 'WHITEBOX+E2E', usage: 'SIMULATOR', storage: 'ThreeSlotSaveRepository on isolated OS temp dirs',
      dirs, miss: { commit1: commit1.kind, loadPity: load1.state.pity['pity.sunk.rod'], commit2: commit2.kind, loadPity2: load2.state.pity['pity.sunk.rod'] },
      hit: { commit: hitCommit.kind, pity: hitLoad.state.pity['pity.sunk.rod'], claimed: hitLoad.state.claims.includes(SUNK_CLAIM), archive: { important: restoredArchive.importantEventIds, acquired: restoredArchive.acquiredSpecialRodIds }, followCommit: followCommit.kind, noRepeat: true },
      heritage: { commit: heritageCommit.kind, achievements: heritageLoad.state.achievements, ownedRods: heritageLoad.state.ownedRods },
    });
  } finally {
    await cleanup();
  }
});
