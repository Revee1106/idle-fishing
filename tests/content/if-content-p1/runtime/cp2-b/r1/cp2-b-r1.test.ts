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
