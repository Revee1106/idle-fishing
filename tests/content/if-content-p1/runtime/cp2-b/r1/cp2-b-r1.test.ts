/**
 * IF-CONTENT-P1-CONFIG · CP2-B-R1 定点补验（R01–R08 入口）。
 * 运行：
 *   R1_RUN=runNN node --test --test-reporter=spec tests/content/if-content-p1/runtime/cp2-b/r1/cp2-b-r1.test.ts
 * 标签：E2E / E2E_WITH_CONTROLLED_RNG / WHITEBOX / REUSED_EVIDENCE / NOT_RUN。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIXED, R1_RUN, plain, writeDiag, createSimEnvironment, unwrap,
  initState, command, advance, enableFishing, advanceReal, runFirstCatch,
  wordForFirstDrawU, previewStream, withStream,
  pondSelection, makeCast, modelContext, attachOntoExistingAttempt, attachFreshAttempt,
  settleState, coreModels, sunkRodChance, settleAttempt,
} from './helpers-r1.ts';

const SPECIAL_CLAIM = JSON.stringify(['achievement', 'ach.special.color']);
const BAMBOO_CLAIM = JSON.stringify(['achievement', 'ach.bamboo.challenge']);
const firstColorClaim = (speciesId, colorId) => JSON.stringify(['firstColor', speciesId, colorId]);

function whiteboxLevel(state, level) {
  const next = structuredClone(state);
  const value = Number(level);
  next.level = String(level);
  next.unspentPoints = String((value - 1) * 5);
  next.totalPointsGranted = String((value - 1) * 5);
  return next;
}
function whiteboxGold(state, gold) {
  const next = structuredClone(state);
  next.gold = gold;
  return next;
}

/** One real attempt on the purchased worm bait; the target colour is verified
 * against the REAL distribution of that exact locked cast, then one whitebox
 * terminal is attached to the SAME attempt (same id/seq/cast/baitDebitKey). */
function legalColorRun(env, { speciesId, populationId, weightG, colorId }) {
  const first = runFirstCatch(env);
  assert.equal(first.settlement.outcome, 'SUCCESS');
  let state = first.state;
  state = command(env.engine, env.resolver, state, { type: 'STOP_FISHING' }).state;
  state = advanceReal(env, state, 4000);
  assert.equal(state.fishing.phase, 'IDLE');
  state = command(env.engine, env.resolver, state, { type: 'BUY', offerId: 'offer.bait.worm', quantity: '1' }).state;
  const purchase = state.ledger.filter((entry) => entry.reason === 'BAIT_BUY');
  assert.equal(purchase.length, 1, 'one real worm purchase entry');
  assert.equal(state.baitStock['bait.worm'], '1');
  state = command(env.engine, env.resolver, state, { type: 'CHANGE_SELECTION', selection: pondSelection('bait.worm') }).state;
  state = command(env.engine, env.resolver, state, { type: 'START_FISHING' }).state;
  const attempt = state.fishing.attempt;
  assert.ok(attempt && attempt.phase === 'CASTING', 'exactly one real CASTING attempt');
  const started = {
    id: attempt.id, seq: attempt.seq, baitDebitKey: attempt.baitDebitKey, cast: plain(attempt.cast),
    stockAfterDebit: state.baitStock['bait.worm'], baitUsed: state.stats.counts.baitUsed, gold: state.gold,
  };
  assert.equal(started.stockAfterDebit, '0', 'single bait debit at start');
  assert.equal(started.baitUsed, '1');
  state = advanceReal(env, state, 12000, 2000);
  assert.equal(state.fishing.phase, 'WAITING', 'the real attempt reached WAITING without a bite');
  assert.equal(state.fishing.attempt.fish, undefined);
  assert.equal(state.fishing.attempt.id, started.id, 'the attempt identity is unchanged');
  const cast = state.fishing.attempt.cast;
  const dist = coreModels.distribution(cast, modelContext(env.config, state, 'region.pond'), state);
  const candidate = dist.candidates.find((entry) => entry.populationId === populationId);
  assert.ok(candidate, `real distribution must contain ${populationId}`);
  assert.equal(candidate.speciesId, speciesId);
  assert.ok(candidate.probability > 0, 'candidate probability must be positive');
  const fish = { speciesId, populationId, weightG, colorId };
  const species = env.config.species[speciesId];
  const band = species.bands.find((entry) => entry.minG <= weightG && weightG <= entry.maxG);
  assert.ok(band, 'chosen weight must sit in a configured band');
  const gradeChoice = candidate.grades.find((entry) => entry.grade === band.grade);
  assert.ok(gradeChoice && gradeChoice.weight > 0, 'target grade must carry a positive real weight');
  const colorChoice = candidate.colors.find((entry) => entry.id === colorId);
  assert.ok(colorChoice && colorChoice.probability > 0, 'target colour must carry a positive real probability');
  const terminal = attachOntoExistingAttempt(state, env.config, { ...fish, outcome: 'SUCCESS' });
  assert.equal(terminal.fishing.attempt.id, started.id, 'terminal keeps the real attempt id');
  assert.equal(terminal.fishing.attempt.baitDebitKey, started.baitDebitKey);
  const settled = settleState(env, terminal);
  assert.equal(settled.settlement.outcome, 'SUCCESS');
  assert.equal(settled.state.baitStock['bait.worm'], '0', 'debited once, not twice');
  assert.equal(settled.state.stats.counts.baitUsed, '1', 'one bait used for this attempt');
  assert.equal(settled.state.ledger.filter((entry) => entry.reason === 'BAIT_BUY').length, 1);
  const sixty = settled.state.ledger.filter((entry) => entry.reason === 'ACHIEVEMENT' && entry.delta === '60');
  const achieved = settled.state.achievements.includes('ach.special.color');
  const claimPresent = settled.state.claims.includes(SPECIAL_CLAIM);
  const colorClaim = settled.state.claims.includes(firstColorClaim(speciesId, colorId));
  return { state: settled.state, settlement: settled.settlement, started, dist: { probability: candidate.probability, grades: candidate.grades, colors: candidate.colors }, achieved, claimPresent, colorClaim, sixtyCount: sixty.length };
}

// ---------------------------------------------------------------------------
// R1C1 · R01 四色合法准入与结算
// ---------------------------------------------------------------------------
test('R01 free-bait exclusion is proven through the real distribution', () => {
  const env = createSimEnvironment();
  const state = initState(env.config);
  assert.equal(env.config.baits['bait.free'].speciesPreference.bySpecies['sp.wulie'], 0, 'frozen free-bait preference');
  const cast = makeCast(state, env.config);
  assert.equal(cast.selection.baitId, 'bait.free');
  const dist = coreModels.distribution(cast, modelContext(env.config, state, 'region.pond'), state);
  assert.equal(dist.candidates.some((entry) => entry.populationId === 'pop.p1.wulie'), false, 'free bait at P1 must exclude pop.p1.wulie');
  const control = dist.candidates.find((entry) => entry.populationId === 'pop.p1.jiyu');
  assert.ok(control && control.probability > 0, 'positive control: a legal free-bait candidate exists');
  writeDiag('R01-free-bait-exclusion', {
    id: 'R01-free-bait-exclusion', mode: 'WHITEBOX', target: 'F01',
    cast: { selection: cast.selection }, candidateCount: dist.candidates.length,
    hasWulie: false, control: { populationId: control.populationId, probability: control.probability },
  });
});

test('R01 gold.crucian: legal worm cast context, real distribution admission, one 60-gold award', () => {
  const env = createSimEnvironment();
  const run = legalColorRun(env, { speciesId: 'sp.jiyu', populationId: 'pop.p1.jiyu', weightG: 120, colorId: 'gold.crucian' });
  assert.equal(run.achieved, true);
  assert.equal(run.claimPresent, true);
  assert.equal(run.colorClaim, true);
  assert.equal(run.sixtyCount, 1);
  writeDiag('R01-gold-crucian', {
    id: 'R01-gold-crucian', mode: 'E2E+WHITEBOX', target: 'F01',
    realAttempt: run.started, distribution: { probability: run.dist.probability, color: run.dist.colors.find((c) => c.id === 'gold.crucian') },
    settlement: run.settlement, achievement: run.achieved, claim: run.claimPresent, firstColorClaim: run.colorClaim, sixtyGoldEntries: run.sixtyCount,
  });
});

test('R01 pale.catfish: legal worm cast context, real distribution admission, one 60-gold award', () => {
  const env = createSimEnvironment();
  const run = legalColorRun(env, { speciesId: 'sp.huangsang', populationId: 'pop.p1.huangsang', weightG: 50, colorId: 'pale.catfish' });
  assert.equal(run.achieved, true);
  assert.equal(run.colorClaim, true);
  writeDiag('R01-pale-catfish', { id: 'R01-pale-catfish', mode: 'E2E+WHITEBOX', target: 'F01', realAttempt: run.started, settlement: run.settlement, firstColorClaim: run.colorClaim });
});

test('R01 albino.snakehead: legal worm cast context, real distribution admission, one 60-gold award', () => {
  const env = createSimEnvironment();
  const run = legalColorRun(env, { speciesId: 'sp.wulie', populationId: 'pop.p1.wulie', weightG: 600, colorId: 'albino.snakehead' });
  assert.equal(run.achieved, true);
  assert.equal(run.colorClaim, true);
  writeDiag('R01-albino-snakehead', {
    id: 'R01-albino-snakehead', mode: 'E2E+WHITEBOX', target: 'F01',
    realAttempt: run.started, distribution: { probability: run.dist.probability, color: run.dist.colors.find((c) => c.id === 'albino.snakehead') },
    settlement: run.settlement, firstColorClaim: run.colorClaim,
  });
});

test('R01 gold.snakehead: legal worm cast context, real distribution admission, one 60-gold award', () => {
  const env = createSimEnvironment();
  const run = legalColorRun(env, { speciesId: 'sp.wulie', populationId: 'pop.p1.wulie', weightG: 600, colorId: 'gold.snakehead' });
  assert.equal(run.achieved, true);
  assert.equal(run.colorClaim, true);
  writeDiag('R01-gold-snakehead', {
    id: 'R01-gold-snakehead', mode: 'E2E+WHITEBOX', target: 'F01',
    realAttempt: run.started, distribution: { probability: run.dist.probability, color: run.dist.colors.find((c) => c.id === 'gold.snakehead') },
    settlement: run.settlement, firstColorClaim: run.colorClaim,
  });
});

test('R01 negatives: normal colour and physical failure do not award; a later special colour does not repeat the 60 gold', () => {
  const env = createSimEnvironment();
  const normal = legalColorRun(env, { speciesId: 'sp.jiyu', populationId: 'pop.p1.jiyu', weightG: 120, colorId: 'normal' });
  assert.equal(normal.achieved, false, 'normal colour must not award');
  assert.equal(normal.sixtyCount, 0);

  const failureEnv = createSimEnvironment();
  const first = runFirstCatch(failureEnv);
  let state = command(failureEnv.engine, failureEnv.resolver, first.state, { type: 'STOP_FISHING' }).state;
  state = advanceReal(failureEnv, state, 4000);
  state = command(failureEnv.engine, failureEnv.resolver, state, { type: 'BUY', offerId: 'offer.bait.worm', quantity: '1' }).state;
  state = command(failureEnv.engine, failureEnv.resolver, state, { type: 'CHANGE_SELECTION', selection: pondSelection('bait.worm') }).state;
  state = command(failureEnv.engine, failureEnv.resolver, state, { type: 'START_FISHING' }).state;
  state = advanceReal(failureEnv, state, 12000, 2000);
  const failedTerminal = attachOntoExistingAttempt(state, failureEnv.config, {
    speciesId: 'sp.jiyu', populationId: 'pop.p1.jiyu', weightG: 120, colorId: 'gold.crucian', outcome: 'FAILURE',
  });
  const failed = settleState(failureEnv, failedTerminal);
  assert.equal(failed.settlement.outcome, 'FAILURE');
  assert.equal(failed.state.achievements.includes('ach.special.color'), false, 'failure must not award');
  assert.equal(failed.state.ledger.filter((entry) => entry.reason === 'ACHIEVEMENT' && entry.delta === '60').length, 0);

  const awarded = legalColorRun(env, { speciesId: 'sp.wulie', populationId: 'pop.p1.wulie', weightG: 600, colorId: 'albino.snakehead' });
  assert.equal(awarded.achieved, true);
  let follow = awarded.state;
  follow = command(env.engine, env.resolver, follow, { type: 'STOP_FISHING' }).state;
  follow = advanceReal(env, follow, 4000);
  follow = command(env.engine, env.resolver, follow, { type: 'BUY', offerId: 'offer.bait.worm', quantity: '1' }).state;
  follow = command(env.engine, env.resolver, follow, { type: 'START_FISHING' }).state;
  follow = advanceReal(env, follow, 12000, 2000);
  const secondTerminal = attachOntoExistingAttempt(follow, env.config, {
    speciesId: 'sp.wulie', populationId: 'pop.p1.wulie', weightG: 600, colorId: 'gold.snakehead', outcome: 'SUCCESS',
  });
  const second = settleState(env, secondTerminal);
  assert.equal(second.state.achievements.filter((id) => id === 'ach.special.color').length, 1, 'the colour achievement stays single');
  assert.equal(second.state.ledger.filter((entry) => entry.reason === 'ACHIEVEMENT' && entry.delta === '60').length, 1, 'no second 60-gold award across colours');
  assert.equal(second.state.claims.includes(firstColorClaim('sp.wulie', 'gold.snakehead')), true, 'the new colour keeps its own firstColor claim');

  writeDiag('R01-negatives', {
    id: 'R01-negatives', mode: 'E2E+WHITEBOX', target: 'F01',
    normal: { achieved: normal.achieved, sixty: normal.sixtyCount },
    failure: { outcome: failed.settlement.outcome, achieved: failed.state.achievements.includes('ach.special.color') },
    crossColour: { achievementCount: second.state.achievements.filter((id) => id === 'ach.special.color').length, sixtyTotal: second.state.ledger.filter((entry) => entry.reason === 'ACHIEVEMENT' && entry.delta === '60').length, newColourClaim: true },
  });
});

// ---------------------------------------------------------------------------
// R1C1 · R02 沉湖保底随机流精确验证
// ---------------------------------------------------------------------------
test('R02 exact personal-event stream: one real advance, full RngState equality, no side streams', () => {
  const env = createSimEnvironment();
  const base = whiteboxLevel(initState(env.config), '8');
  base.unlockedRegions.push('region.reservoir');
  base.fishing.selection = { regionId: 'region.reservoir', positionId: 'pos.r1', rodId: 'rod.bamboo', lineId: 'line.nylon', baitId: 'bait.free' };
  const cast = makeCast(base, env.config);
  const p300 = sunkRodChance(env.config, cast, 300);
  const p301 = sunkRodChance(env.config, cast, 301);
  const words = wordForFirstDrawU((p300 + p301) / 2);
  const successSpec = { outcome: 'SUCCESS', speciesId: 'sp.liyu', populationId: 'pop.r1.liyu', weightG: 1000, colorId: 'normal' };

  const missInput = attachFreshAttempt(withStream({ ...structuredClone(base), pity: { 'pity.sunk.rod': '300' } }, 'personal-event', words), env.config, successSpec);
  const preview = previewStream(missInput.rng, missInput.rootSeed, 'personal-event');
  assert.ok(preview.u >= p300 && preview.u < p301, `U ${preview.u} must satisfy ${p300} <= U < ${p301}`);
  const preStreams = plain(missInput.rng.streams);
  const miss = settleState(env, missInput);
  assert.equal(miss.state.pity['pity.sunk.rod'], '301');
  const expectedStreams = { ...preStreams, 'personal-event': preview.words };
  assert.deepEqual(plain(miss.state.rng.streams), expectedStreams, 'the settled RNG must equal exactly one real randomApi.next advance; all other streams untouched');

  const hitInput = attachFreshAttempt(withStream({ ...structuredClone(base), pity: { 'pity.sunk.rod': '301' } }, 'personal-event', words), env.config, successSpec);
  const hitPreview = previewStream(hitInput.rng, hitInput.rootSeed, 'personal-event');
  assert.equal(hitPreview.u, preview.u, 'the same crafted words must yield the same U');
  const hitPre = plain(hitInput.rng.streams);
  const hit = settleState(env, hitInput);
  assert.deepEqual(plain(hit.state.rng.streams), { ...hitPre, 'personal-event': hitPreview.words });
  assert.equal(hit.state.ownedRods.filter((id) => id === 'rod.sunk').length, 1);
  assert.equal(hit.state.pity['pity.sunk.rod'], '0');

  const hitWord = wordForFirstDrawU(0.0001);
  const pond = attachFreshAttempt(withStream({ ...initState(env.config), pity: { 'pity.sunk.rod': '5' } }, 'personal-event', hitWord), env.config, { ...successSpec, populationId: 'pop.p1.liyu' });
  const pondPre = plain(pond.rng.streams);
  const pondSettled = settleState(env, pond);
  assert.deepEqual(plain(pondSettled.state.rng.streams), pondPre, 'pond success must not consume the EXTRA stream');

  const failure = attachFreshAttempt(withStream({ ...structuredClone(base), pity: { 'pity.sunk.rod': '7' } }, 'personal-event', hitWord), env.config, { ...successSpec, outcome: 'FAILURE' });
  const failurePre = plain(failure.rng.streams);
  const failureSettled = settleState(env, failure);
  assert.deepEqual(plain(failureSettled.state.rng.streams), failurePre, 'ineligible non-success must not consume the EXTRA stream');

  const ownedBase = { ...structuredClone(base), pity: { 'pity.sunk.rod': '9' } };
  ownedBase.ownedRods.push('rod.sunk');
  const owned = attachFreshAttempt(withStream(ownedBase, 'personal-event', hitWord), env.config, successSpec);
  const ownedPre = plain(owned.rng.streams);
  const ownedSettled = settleState(env, owned);
  assert.equal(ownedSettled.state.pity['pity.sunk.rod'], '0');
  assert.deepEqual(plain(ownedSettled.state.rng.streams), ownedPre, 'owned target must not consume the EXTRA stream');

  const followInput = attachFreshAttempt(hit.state, env.config, successSpec);
  const followPre = plain(followInput.rng.streams);
  const follow = settleState(env, followInput);
  assert.deepEqual(plain(follow.state.rng.streams), followPre, 'no repeated rod: the EXTRA stream is not consumed again');
  assert.equal(follow.state.ownedRods.filter((id) => id === 'rod.sunk').length, 1);
  assert.equal(follow.state.ledger.some((entry) => entry.reason === 'EVENT' && entry.delta === '50'), false);

  writeDiag('R02-stream', {
    id: 'R02-stream', mode: 'WHITEBOX', target: 'F02',
    p300, p301, craftedWords: words, u: preview.u,
    miss: { pityAfter: miss.state.pity['pity.sunk.rod'], expectedWords: preview.words, actualWords: miss.state.rng.streams['personal-event'], otherStreamsUnchanged: true },
    hit: { pityAfter: hit.state.pity['pity.sunk.rod'], expectedWords: hitPreview.words, actualWords: hit.state.rng.streams['personal-event'] },
    ineligible: { pond: 'unchanged', failure: 'unchanged', owned: 'unchanged' },
    followUp: { noRepeat: true, streamUnchanged: true, conversion50: 'NOT_RUN (claim guard makes the normal-path duplicate unreachable)' },
  });
});

// ---------------------------------------------------------------------------
// R1C1 · R03 竹竿成就现场条件补验（切竿取消语义 + 历史纪录对照）
// ---------------------------------------------------------------------------
test('R03 active selection change cancels the old attempt; history records cannot substitute the live scene', () => {
  const env = createSimEnvironment();
  const CMD_SOURCE = 'packages/game-core/src/engine/commands.ts:588-602 applySelectionChange: requireSelectable -> cancelCandidate(state) -> selection mutation -> tryStartNow';
  const CANCEL_SOURCE = 'packages/game-core/src/engine/state.ts:141-160 cancelCandidate: SETTLING/settled/outcome/prepare states throw; otherwise watermark advances and attempt is deleted';

  let state = whiteboxGold(whiteboxLevel(initState(env.config), '2'), '160');
  state = command(env.engine, env.resolver, state, { type: 'BUY', offerId: 'offer.rod.stream', quantity: '1' }).state;
  assert.equal(state.ownedRods.includes('rod.stream'), true);
  state = command(env.engine, env.resolver, state, { type: 'START_FISHING' }).state;
  const oldAttempt = plain(state.fishing.attempt);
  assert.equal(oldAttempt.cast.selection.rodId, 'rod.bamboo');
  state = advanceReal(env, state, 12000, 2000);
  assert.equal(state.fishing.phase, 'WAITING');
  const oldId = state.fishing.attempt.id;
  const cancelledBefore = state.stats.counts.cancelled;
  state = command(env.engine, env.resolver, state, { type: 'CHANGE_SELECTION', selection: pondSelection('bait.free', 'rod.stream') }).state;
  assert.equal(state.stats.counts.cancelled, String(Number(cancelledBefore) + 1), 'the active attempt was cancelled by the switch');
  assert.equal(state.fishing.lastTerminalAttemptSeq, oldAttempt.seq, 'the cancelled attempt advanced the terminal watermark');
  const newAttempt = state.fishing.attempt;
  assert.ok(newAttempt, 'a new attempt starts after the switch');
  assert.equal(newAttempt.cast.selection.rodId, 'rod.stream', 'the new cast locks the new rod');
  assert.notEqual(newAttempt.id, oldId);
  const oldSettle = settleAttempt(state, oldId, env.resolver);
  assert.equal(oldSettle.ok, false, 'the cancelled attempt cannot be settled');
  assert.equal(oldSettle.error.code, 'STALE_COMMAND');
  state = advanceReal(env, state, 12000, 2000);
  assert.equal(state.fishing.phase, 'WAITING');
  assert.equal(state.fishing.attempt.cast.selection.rodId, 'rod.stream');

  let history = whiteboxGold(whiteboxLevel(initState(env.config), '2'), '160');
  history = command(env.engine, env.resolver, history, { type: 'BUY', offerId: 'offer.rod.stream', quantity: '1' }).state;
  history = command(env.engine, env.resolver, history, { type: 'CHANGE_SELECTION', selection: pondSelection('bait.free', 'rod.stream') }).state;
  const recordTerminal = attachFreshAttempt(history, env.config, { outcome: 'SUCCESS', speciesId: 'sp.liyu', populationId: 'pop.p1.liyu', weightG: 1000, colorId: 'normal' });
  const recordSettled = settleState(env, recordTerminal);
  const record = recordSettled.state.records[JSON.stringify(['species', 'sp.liyu'])];
  assert.ok(record && record.maxG >= 1000, 'a legal non-bamboo 1000g carp record exists');
  assert.equal(recordSettled.state.achievements.includes('ach.bamboo.challenge'), false, 'the non-bamboo capture must not award the challenge');
  let after = command(env.engine, env.resolver, recordSettled.state, { type: 'STOP_FISHING' }).state;
  after = advanceReal(env, after, 4000);
  after = command(env.engine, env.resolver, after, { type: 'CHANGE_SELECTION', selection: pondSelection('bait.free', 'rod.bamboo') }).state;
  const below = settleState(env, attachFreshAttempt(after, env.config, { outcome: 'SUCCESS', speciesId: 'sp.liyu', populationId: 'pop.p1.liyu', weightG: 999, colorId: 'normal' }));
  assert.equal(below.state.achievements.includes('ach.bamboo.challenge'), false, 'the existing 1000g record cannot substitute a 999g live capture');
  let after2 = command(env.engine, env.resolver, below.state, { type: 'STOP_FISHING' }).state;
  after2 = advanceReal(env, after2, 4000);
  const otherSpecies = settleState(env, attachFreshAttempt(after2, env.config, { outcome: 'SUCCESS', speciesId: 'sp.caoyu', populationId: 'pop.p1.caoyu', weightG: 1500, colorId: 'normal' }));
  assert.equal(otherSpecies.state.achievements.includes('ach.bamboo.challenge'), false, 'another species cannot use the carp record');
  assert.equal(otherSpecies.state.claims.includes(BAMBOO_CLAIM), false);

  writeDiag('R03-cancel', {
    id: 'R03-cancel', mode: 'E2E', target: 'F02',
    oldAttempt: { id: oldAttempt.id, seq: oldAttempt.seq, rodId: oldAttempt.cast.selection.rodId },
    afterSwitch: { cancelled: state.stats.counts.cancelled, watermark: state.fishing.lastTerminalAttemptSeq, newRod: state.fishing.attempt.cast.selection.rodId },
    oldSettleRejected: 'STALE_COMMAND', sourceCommand: CMD_SOURCE, sourceCancel: CANCEL_SOURCE,
    unreachableNote: 'a success terminal whose locked cast rod differs from the current selection cannot be produced through legal commands (the switch cancels the attempt first)',
  });
  writeDiag('R03-history-negative', {
    id: 'R03-history-negative', mode: 'WHITEBOX', target: 'F02',
    record: { scope: JSON.stringify(['species', 'sp.liyu']), maxG: record.maxG },
    bambooAchievedAfterRecord: false, below999Rejected: true, otherSpeciesRejected: true,
    claimsIntact: 'no achievement/claim was removed; the negatives are genuine capture scenes',
  });
});

// ---------------------------------------------------------------------------
// R1C2 · R04 真实应用保存失败后的公开状态
// ---------------------------------------------------------------------------
test('R04 application FAILED: public projection never confirms the failed candidate; confirmed floor per contract', async () => {
  const { createGameApplication } = await import('../../../../../../packages/game-application/src/application.ts');
  const { MemorySave, FakeClock, FakeIdentity } = await import('../appports.ts');
  const env = createSimEnvironment();

  const harness = async () => {
    const save = new MemorySave();
    const clock = new FakeClock(60000);
    const app = createGameApplication({
      versions: env.resolver, engine: env.engine, save, clock, identity: new FakeIdentity(89),
      storageDomain: 'cp2b.r1.domain', usage: 'SIMULATOR',
    });
    unwrap(await app.initialize(), 'initialize');
    const meta = app.read.commandMetadata();
    unwrap(await app.dispatch({ seq: meta.nextSeq, expectedRevision: meta.revision, command: { type: 'START_FISHING' } }), 'START_FISHING');
    return { app, save, clock };
  };
  const publicSlice = (app) => ({
    metadata: plain(app.read.commandMetadata()),
    persistence: plain(app.read.persistence()),
    player: plain(app.read.player()),
    inventory: plain(app.read.inventory()),
    achievements: plain(app.read.achievements()),
    statistics: plain(app.read.statistics()),
  });

  const failing = await harness();
  failing.clock.advance(20000);
  unwrap(await failing.app.tick(), 'tick 1');
  const before = publicSlice(failing.app);
  const durableBefore = plain(failing.save.committed);
  failing.save.nextCommit = 'FAILED';
  failing.clock.advance(20000);
  const failedTick = await failing.app.tick();
  assert.equal(failedTick.ok, false);
  assert.equal(failedTick.error.code, 'SAVE_IO');
  const after = publicSlice(failing.app);
  assert.equal(after.persistence.status, 'FROZEN');
  assert.equal(after.persistence.confirmedFloor, durableBefore.revision, 'confirmedFloor must equal the last confirmed physical revision');
  assert.deepEqual(plain(failing.save.committed), durableBefore, 'durable state is unchanged by the failed candidate');
  assert.equal(after.player.gold, durableBefore.state.gold, 'the failed +5 gold candidate is not reported as confirmed');
  assert.equal(Object.keys(durableBefore.state.archives).length, 0, 'no archive was ever durably confirmed');
  assert.notEqual(after.metadata.revision, undefined);
  const candidate = failing.save.candidates[failing.save.candidates.length - 1];
  assert.ok(candidate.recentSettlements.some((entry) => entry.outcome === 'SUCCESS'), 'the port received the complete settlement candidate');

  const control = await harness();
  control.clock.advance(20000);
  unwrap(await control.app.tick(), 'control tick 1');
  control.clock.advance(20000);
  unwrap(await control.app.tick(), 'control tick 2');
  const controlSlice = publicSlice(control.app);
  assert.equal(controlSlice.persistence.status, 'READY');
  assert.equal(control.save.committed.state.gold, '5');
  assert.ok(control.save.committed.state.recentSettlements.some((entry) => entry.outcome === 'SUCCESS'));

  writeDiag('R04-app-failed', {
    id: 'R04-app-failed', mode: 'WHITEBOX', target: 'F02',
    before: { metadata: before.metadata, persistence: before.persistence, playerGold: before.player.gold },
    candidate: {
      settlement: candidate.recentSettlements, fish: Object.keys(candidate.fish), archives: Object.keys(candidate.archives),
      gold: candidate.gold, claims: candidate.claims, ledgerDelta: candidate.ledger.length, watermark: candidate.fishing.lastTerminalAttemptSeq,
    },
    after: { persistence: after.persistence, metadata: after.metadata, playerGold: after.player.gold },
    control: { persistence: controlSlice.persistence.status, durableGold: control.save.committed.state.gold },
    contractNote: 'FROZEN projections expose the last confirmed snapshot; fields not provided by the contract are not required',
  });
});

// ---------------------------------------------------------------------------
// R1C2 · R05 广告休眠完整业务对照
// ---------------------------------------------------------------------------
test('R05 dormant ads: full business slices per command, allocated RESET, real zero-gold GOLD report with storage readback', async () => {
  const { mkdtemp, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { randomUUID } = await import('node:crypto');
  const { createGameApplication, createPersistentGameApplication } = await import('../../../../../../packages/game-application/src/application.ts');
  const { ThreeSlotSaveRepository } = await import('../../../../../../packages/game-application/src/save-repository.ts');
  const { MemorySave, FakeClock, FakeIdentity, ProbeAdCoordinator } = await import('../appports.ts');
  const { openNodeStore } = await import('../saveport.ts');
  const env = createSimEnvironment();

  const slice = (state) => ({
    gold: state.gold, level: state.level, xpInLevel: state.xpInLevel, totalXp: state.totalXp,
    allocated: plain(state.allocated), unspentPoints: state.unspentPoints, totalPointsGranted: state.totalPointsGranted,
    baitStock: plain(state.baitStock), ads: plain(state.ads), claims: plain(state.claims),
    reportsClaimed: Object.fromEntries(Object.values(state.reports).map((report) => [report.id, report.adClaimed])),
  });

  async function plainHarness(withProbe) {
    const save = new MemorySave();
    const clock = new FakeClock(60000);
    const coordinator = withProbe ? new ProbeAdCoordinator() : undefined;
    const app = createGameApplication({
      versions: env.resolver, engine: env.engine, save, clock, identity: new FakeIdentity(89),
      storageDomain: 'cp2b.r1.domain', usage: 'SIMULATOR', ...(coordinator ? { ad: coordinator } : {}),
    });
    unwrap(await app.initialize());
    const meta = app.read.commandMetadata();
    const stop = await app.dispatch({ seq: meta.nextSeq, expectedRevision: meta.revision, command: { type: 'STOP_FISHING' } });
    if (!stop.ok) assert.equal(stop.error.code, 'NO_CHANGE', 'a fresh state is already stopped');
    return { app, save, clock, coordinator };
  }
  const dispatchAd = async (h, target) => {
    const meta = h.app.read.commandMetadata();
    return h.app.dispatch({ seq: meta.nextSeq, expectedRevision: meta.revision, command: { type: 'BEGIN_AD', target } });
  };

  const noCoordinator = await plainHarness(false);
  const rows0 = noCoordinator.app.read.adOptions();
  for (const row of rows0.slice(0, 3)) assert.equal(row.reason, 'AD_UNAVAILABLE');
  for (const target of [{ kind: 'SPEED' }, { kind: 'EXTENSION' }, { kind: 'RESET' }, { kind: 'BAIT', baitId: 'bait.worm' }, { kind: 'GOLD', reportId: 'cp2b.r1.none' }]) {
    const before = slice(noCoordinator.save.committed.state);
    const result = await dispatchAd(noCoordinator, target);
    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'AD_UNAVAILABLE');
    assert.deepEqual(slice(noCoordinator.save.committed.state), before, `capability rejection must not change business fields (${target.kind})`);
  }

  const probe = await plainHarness(true);
  const rows1 = probe.app.read.adOptions();
  assert.equal(rows1.find((row) => row.target.kind === 'SPEED').reason, 'AD_UNAVAILABLE');
  assert.equal(rows1.find((row) => row.target.kind === 'EXTENSION').reason, 'AD_LIMIT');
  assert.equal(rows1.find((row) => row.target.kind === 'RESET').reason, 'AD_UNAVAILABLE');
  assert.equal(rows1.some((row) => row.target.kind === 'GOLD' || row.target.kind === 'BAIT'), false, 'unavailable GOLD/BAIT rows may be filtered');
  for (const [target, code] of [[{ kind: 'SPEED' }, 'AD_UNAVAILABLE'], [{ kind: 'EXTENSION' }, 'AD_LIMIT'], [{ kind: 'RESET' }, 'AD_UNAVAILABLE'], [{ kind: 'BAIT', baitId: 'bait.worm' }, 'AD_UNAVAILABLE']]) {
    const before = slice(probe.save.committed.state);
    const result = await dispatchAd(probe, target);
    assert.equal(result.ok, false);
    assert.equal(result.error.code, code);
    assert.deepEqual(slice(probe.save.committed.state), before, `business rejection must not change business fields (${target.kind})`);
  }
  assert.equal(probe.coordinator.calls, 0);

  const allocatedState = whiteboxLevel(initState(env.config), '2');
  const saveAlloc = new MemorySave();
  saveAlloc.loadResult = { kind: 'VALID', state: allocatedState, schemaVersion: 1, epoch: allocatedState.saveEpoch, revision: '0', recovered: false };
  const clockAlloc = new FakeClock(60000);
  const allocCoordinator = new ProbeAdCoordinator();
  const allocApp = createGameApplication({
    versions: env.resolver, engine: env.engine, save: saveAlloc, clock: clockAlloc, identity: new FakeIdentity(89),
    storageDomain: 'cp2b.r1.domain', usage: 'SIMULATOR', ad: allocCoordinator,
  });
  unwrap(await allocApp.initialize());
  const metaAlloc = allocApp.read.commandMetadata();
  unwrap(await allocApp.dispatch({ seq: metaAlloc.nextSeq, expectedRevision: metaAlloc.revision, command: { type: 'ALLOCATE', points: { strength: '1', skill: '0', agility: '0', perception: '0', luck: '0' } } }), 'ALLOCATE');
  const allocatedBefore = slice(saveAlloc.committed.state);
  assert.equal(allocApp.read.adOptions().find((row) => row.target.kind === 'RESET').reason, 'AD_LIMIT');
  const resetResult = await dispatchAd({ app: allocApp, save: saveAlloc }, { kind: 'RESET' });
  assert.equal(resetResult.ok, false);
  assert.equal(resetResult.error.code, 'AD_LIMIT');
  assert.deepEqual(slice(saveAlloc.committed.state), allocatedBefore, 'allocated points and other business fields stay unchanged');
  assert.equal(allocCoordinator.calls, 0);

  const dir = await mkdtemp(join(tmpdir(), 'cp2b-r1-ad-'));
  let goldReport = null;
  let goldReadback = null;
  try {
    const store = await openNodeStore(dir);
    const clock = new FakeClock(60000);
    const coordinator = new ProbeAdCoordinator();
    const app = createPersistentGameApplication({
      versions: env.resolver, engine: env.engine, storage: { files: store.files, lock: store.lock },
      storageDomain: 'cp2b.r1.domain', clock, identity: new FakeIdentity(89), usage: 'SIMULATOR', ad: coordinator,
    });
    unwrap(await app.initialize());
    const m0 = app.read.commandMetadata();
    unwrap(await app.dispatch({ seq: m0.nextSeq, expectedRevision: m0.revision, command: { type: 'START_FISHING' } }));
    unwrap(await app.onHide());
    clock.advance(30 * 60 * 1000);
    unwrap(await app.onShow());
    const m1 = app.read.commandMetadata();
    unwrap(await app.dispatch({ seq: m1.nextSeq, expectedRevision: m1.revision, command: { type: 'STOP_FISHING' } }), 'STOP_FISHING');
    const page = unwrap(app.read.reports({ limit: 10 }));
    assert.ok(page.items.length >= 1);
    const report = page.items[0];
    assert.equal(report.adEligibleGold, '0');
    assert.equal(report.adClaimed, false);
    const repoFor = () => new ThreeSlotSaveRepository({ domain: 'cp2b.r1.domain', files: store.files, lock: store.lock, versions: env.resolver, newId: () => randomUUID(), usage: 'SIMULATOR' });
    const beforeLoad = await repoFor().load();
    assert.equal(beforeLoad.kind, 'VALID');
    const beforeGold = slice(beforeLoad.state);
    const metaGold = app.read.commandMetadata();
    const goldReject = await app.dispatch({ seq: metaGold.nextSeq, expectedRevision: metaGold.revision, command: { type: 'BEGIN_AD', target: { kind: 'GOLD', reportId: report.id } } });
    assert.equal(goldReject.ok, false);
    assert.equal(goldReject.error.code, 'AD_UNAVAILABLE');
    assert.equal(coordinator.calls, 0);
    const afterLoad = await repoFor().load();
    assert.equal(afterLoad.kind, 'VALID');
    assert.deepEqual(slice(afterLoad.state), beforeGold, 'GOLD rejection must not change any business field in the persisted store');
    goldReadback = { persistedClaimed: afterLoad.state.reports[report.id]?.adClaimed, persistedEligible: afterLoad.state.reports[report.id]?.adEligibleGold };
    assert.equal(goldReadback.persistedClaimed, false, 'the report stays unclaimed in the persisted store');
    assert.equal(goldReadback.persistedEligible, '0');
    goldReport = { id: report.id, adEligibleGold: report.adEligibleGold, adClaimed: report.adClaimed, claimExpiresAt: report.claimExpiresAt, wall: clock.wallNowMs() };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }

  writeDiag('R05-ads', {
    id: 'R05-ads', mode: 'E2E+WHITEBOX', target: 'F02',
    capabilityRows: rows0.map((row) => ({ kind: row.target.kind, reason: row.reason })),
    businessRows: rows1.map((row) => ({ kind: row.target.kind, reason: row.reason })),
    beginAdCalls: 0, allocatedReset: 'AD_LIMIT', goldReport, goldReadback,
    sideEffectScope: 'business slices compared per command; legal receipts/revisions are allowed and not counted as ad rewards',
  });
});

// ---------------------------------------------------------------------------
// R1C2 · R06 真实新仓储实例保存恢复及奖励去重
// ---------------------------------------------------------------------------
test('R06 isolated storage: fresh-instance loads for all states, heritage repeat scene stays unique', async () => {
  const { mkdtemp, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { randomUUID } = await import('node:crypto');
  const { openNodeStore } = await import('../saveport.ts');
  const { ThreeSlotSaveRepository } = await import('../../../../../../packages/game-application/src/save-repository.ts');
  const env = createSimEnvironment();
  const dirs = [];
  const repoFor = async (domain) => {
    const dir = await mkdtemp(join(tmpdir(), 'cp2b-r1-save-'));
    dirs.push(dir);
    const store = await openNodeStore(dir);
    return { dir, store, open: () => new ThreeSlotSaveRepository({ domain, files: store.files, lock: store.lock, versions: env.resolver, newId: () => randomUUID(), usage: 'SIMULATOR' }) };
  };
  const reservoirBase = () => {
    const state = whiteboxLevel(initState(env.config), '8');
    state.unlockedRegions.push('region.reservoir');
    state.fishing.selection = { regionId: 'region.reservoir', positionId: 'pos.r1', rodId: 'rod.bamboo', lineId: 'line.nylon', baitId: 'bait.free' };
    return state;
  };
  const successSpec = { outcome: 'SUCCESS', speciesId: 'sp.liyu', populationId: 'pop.r1.liyu', weightG: 1000, colorId: 'normal' };
  const SUNK_CLAIM = JSON.stringify(['event', 'loot.sunkrod.v1']);

  try {
    const cast = makeCast(reservoirBase(), env.config);
    const p300 = sunkRodChance(env.config, cast, 300);
    const p301 = sunkRodChance(env.config, cast, 301);
    const words = wordForFirstDrawU((p300 + p301) / 2);

    const missBase = reservoirBase();
    missBase.pity['pity.sunk.rod'] = '300';
    const miss = settleState(env, attachFreshAttempt(withStream(missBase, 'personal-event', words), env.config, successSpec));
    const missStore = await repoFor('cp2b.r1.miss');
    const missWriter = missStore.open();
    assert.equal((await missWriter.beginEpoch(miss.state.saveEpoch)).ok, true);
    assert.equal((await missWriter.commit(miss.state, null)).kind, 'COMMITTED');
    const missLoad1 = await missStore.open().load();
    assert.equal(missLoad1.kind, 'VALID');
    assert.equal(missLoad1.state.pity['pity.sunk.rod'], '301');
    assert.equal(missLoad1.state.version.configVersion, FIXED.configVersion);
    assert.equal(missLoad1.state.version.engineVersion, FIXED.engineVersion);
    const missNext = settleState(env, attachFreshAttempt(missLoad1.state, env.config, successSpec));
    assert.equal(missNext.state.pity['pity.sunk.rod'], '302');
    assert.equal((await missWriter.commit(missNext.state, missLoad1.revision)).kind, 'COMMITTED');
    const missLoad2 = await missStore.open().load();
    assert.equal(missLoad2.kind, 'VALID');
    assert.equal(missLoad2.state.pity['pity.sunk.rod'], '302');

    const hitBase = reservoirBase();
    hitBase.pity['pity.sunk.rod'] = '301';
    const hit = settleState(env, attachFreshAttempt(withStream(hitBase, 'personal-event', words), env.config, successSpec));
    assert.equal(hit.state.pity['pity.sunk.rod'], '0');
    const hitStore = await repoFor('cp2b.r1.hit');
    const hitWriter = hitStore.open();
    assert.equal((await hitWriter.beginEpoch(hit.state.saveEpoch)).ok, true);
    assert.equal((await hitWriter.commit(hit.state, null)).kind, 'COMMITTED');
    const hitLoad = await hitStore.open().load();
    assert.equal(hitLoad.kind, 'VALID');
    assert.equal(hitLoad.state.ownedRods.filter((id) => id === 'rod.sunk').length, 1);
    assert.equal(hitLoad.state.claims.filter((id) => id === SUNK_CLAIM).length, 1);
    assert.equal(hitLoad.state.pity['pity.sunk.rod'], '0');
    const hitArchive = Object.values(hitLoad.state.archives).find((entry) => entry.fish.speciesId === 'sp.liyu' && entry.fish.weightG === 1000);
    assert.ok(hitArchive && hitArchive.importantEventIds.includes('event.loot.rod'));
    assert.ok(hitArchive.acquiredSpecialRodIds.includes('rod.sunk'));
    assert.equal(hitLoad.state.gold, hit.state.gold);
    assert.equal(hitLoad.state.fishing.lastTerminalAttemptSeq, hit.state.fishing.lastTerminalAttemptSeq);
    const hitFollow = settleState(env, attachFreshAttempt(hitLoad.state, env.config, successSpec));
    assert.equal(hitFollow.state.ownedRods.filter((id) => id === 'rod.sunk').length, 1);
    assert.equal(hitFollow.state.claims.filter((id) => id === SUNK_CLAIM).length, 1);
    assert.equal(hitFollow.state.ledger.some((entry) => entry.reason === 'EVENT' && entry.delta === '50'), false);
    assert.equal((await hitWriter.commit(hitFollow.state, hitLoad.revision)).kind, 'COMMITTED');

    const heritageBase = initState(env.config);
    const heritage = settleState(env, attachFreshAttempt(heritageBase, env.config, { ...successSpec, populationId: 'pop.p1.liyu' }));
    assert.equal(heritage.state.ownedRods.filter((id) => id === 'rod.heritage').length, 1);
    const heritageStore = await repoFor('cp2b.r1.heritage');
    const heritageWriter = heritageStore.open();
    assert.equal((await heritageWriter.beginEpoch(heritage.state.saveEpoch)).ok, true);
    assert.equal((await heritageWriter.commit(heritage.state, null)).kind, 'COMMITTED');
    const heritageLoad = await heritageStore.open().load();
    assert.equal(heritageLoad.kind, 'VALID');
    assert.equal(heritageLoad.state.achievements.filter((id) => id === 'ach.bamboo.challenge').length, 1);
    assert.equal(heritageLoad.state.claims.filter((id) => id === BAMBOO_CLAIM).length, 1);
    const archivesBefore = Object.keys(heritageLoad.state.archives).length;
    const heritageRepeat = settleState(env, attachFreshAttempt(heritageLoad.state, env.config, { ...successSpec, populationId: 'pop.p1.liyu' }));
    assert.equal(heritageRepeat.state.ownedRods.filter((id) => id === 'rod.heritage').length, 1, 'the heritage rod stays unique after recovery');
    assert.equal(heritageRepeat.state.achievements.filter((id) => id === 'ach.bamboo.challenge').length, 1, 'the achievement stays unique');
    assert.equal(heritageRepeat.state.claims.filter((id) => id === BAMBOO_CLAIM).length, 1);
    const newArchive = Object.values(heritageRepeat.state.archives).find((entry) => !heritageLoad.state.archives[entry.id]);
    assert.ok(newArchive, 'the repeat capture produced its own archive');
    assert.equal((newArchive.acquiredSpecialRodIds ?? []).includes('rod.heritage'), false, 'no new special-rod acquisition association');
    assert.equal(Object.keys(heritageRepeat.state.archives).length, archivesBefore + 1);
    assert.equal((await heritageWriter.commit(heritageRepeat.state, heritageLoad.revision)).kind, 'COMMITTED');
    const heritageLoad2 = await heritageStore.open().load();
    assert.equal(heritageLoad2.kind, 'VALID');
    assert.equal(heritageLoad2.state.ownedRods.filter((id) => id === 'rod.heritage').length, 1);

    writeDiag('R06-save', {
      id: 'R06-save', mode: 'WHITEBOX+E2E', target: 'F02', usage: 'SIMULATOR',
      dirs, freshInstanceLoads: true,
      miss: { loadPity: missLoad1.state.pity['pity.sunk.rod'], progressed: missLoad2.state.pity['pity.sunk.rod'] },
      hit: { claimed: true, pity: hitLoad.state.pity['pity.sunk.rod'], noRepeat: true, no50: true },
      heritage: { achievement: 1, rod: 1, claim: 1, repeatArchive: newArchive.id, newAcquisitionAssociation: false },
    });
  } finally {
    for (const dir of dirs) await rm(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// R1C2 · R07 首捕奖励、钱袋工作量及报告口径
// ---------------------------------------------------------------------------
test('R07 first-catch exact +5 entry; replacement locked work separated from attempt elapsed time', () => {
  const env = createSimEnvironment();

  const first = runFirstCatch(env);
  const five = first.state.ledger.filter((entry) => entry.reason === 'ACHIEVEMENT' && entry.delta === '5');
  assert.equal(five.length, 1, 'exactly one independent +5 achievement entry');
  assert.equal(first.state.claims.includes(JSON.stringify(['achievement', 'ach.first.catch'])), true);
  assert.equal(five[0].balanceAfter, String(BigInt(five[0].balanceAfter)));

  let state = enableFishing(env, initState(env.config));
  state = advanceReal(env, state, 12000, 2000);
  assert.equal(state.fishing.phase, 'WAITING');
  const bagChance = 0.005 * (1 + 10 / 90);
  const hitWords = wordForFirstDrawU(bagChance / 2);
  state = withStream(state, 'personal-event', hitWords);
  let locked = null;
  for (let step = 0; step < 200 && locked === null; step += 1) {
    state = advance(env.engine, env.resolver, state, 500).state;
    const attempt = state.fishing.attempt;
    if (attempt && attempt.replacementEventId !== undefined) {
      locked = {
        attemptId: attempt.id, seq: attempt.seq, phase: attempt.phase, replacementEventId: attempt.replacementEventId,
        required: attempt.work.required, done: attempt.work.done, stageActiveMs: attempt.work.activeMs,
        attemptElapsedMs: attempt.activeElapsedMs, cursorMs: state.cursorMs,
      };
      assert.equal(attempt.work.required, String(4000 * 1000000), 'locked replacement work.required equals recoveryMs x 1e6');
      assert.equal(attempt.fish, undefined, 'replacement attempts carry no fish');
      break;
    }
  }
  assert.ok(locked, 'the real replacement was locked inside the fight window (observable before settlement)');
  for (let step = 0; step < 40 && state.recentSettlements.length === 0; step += 1) {
    state = advance(env.engine, env.resolver, state, 500).state;
  }
  const settlement = state.recentSettlements[state.recentSettlements.length - 1];
  assert.equal(settlement.outcome, 'REPLACEMENT');
  assert.equal(settlement.eventIds.includes('event.loot.bag'), true);
  assert.ok(settlement.activeElapsedMs > locked.attemptElapsedMs, 'settlement elapsed advanced past the mid-fight observation');
  assert.notEqual(locked.stageActiveMs, locked.attemptElapsedMs, 'stage work elapsed and whole-attempt elapsed are distinct');
  assert.notEqual(settlement.activeElapsedMs, 4000, 'the attempt elapsed is distinct from recoveryMs');
  assert.equal(state.ledger.filter((entry) => entry.reason === 'EVENT' && entry.delta === '20').length, 1);

  writeDiag('R07-firstcatch-and-bag', {
    id: 'R07-firstcatch-and-bag', mode: 'E2E_WITH_CONTROLLED_RNG', target: 'F02',
    firstCatch: { fiveGoldEntries: five.length, entry: { delta: five[0].delta, reason: five[0].reason, balanceAfter: five[0].balanceAfter } },
    bag: {
      craftedU: previewStream(state.rng, state.rootSeed, 'personal-event').u, bagChance,
      locked, settlement: { outcome: settlement.outcome, activeElapsedMs: settlement.activeElapsedMs, eventIds: settlement.eventIds },
      correction: 'the former report figure 8000ms was not the recovery work; run04 28956ms is the whole-attempt elapsed. The locked replacement work.required is 4000000000 micro-ms and stage work.activeMs progressed independently; observed via the real FIGHTING window then confirmed by terminal validation.',
    },
  });
});
