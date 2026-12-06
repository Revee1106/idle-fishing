/**
 * BE-008 R1 remediation tests (red-first).
 *
 * R1-01: repeated initialize()/recoverSave() must never roll back published
 *        business progress or resurrect a deleted/unauthorized generation.
 * R1-02: public write entries must not distinguish undisclosed hidden content
 *        from unknown IDs.
 * R1-03: ReadApi.adOptions must reflect the real advertising capability and
 *        legal bait qualification.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type {
  ApplicationUpdate, ConfigSnapshot, GameState, LoadResult, ReadApi, Result,
} from '@idle-fishing/contracts';
import { createReadApi } from '../../../packages/game-application/src/index.ts';
import {
  advanceBy, advanceTo, appHarness, commandConfig, adSupplyConfig, FakeAdProvider, freshState,
  installBaitReservation, runCommand, selectionFor, waitingState,
} from './fixtures.ts';

function deep<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function loads(save: { calls: string[] }): number {
  return save.calls.filter((call) => call === 'load').length;
}

function validSnapshot(save: { committed: { epoch: string; revision: string; state: GameState } | null }): LoadResult {
  const committed = save.committed!;
  return {
    kind: 'VALID',
    state: deep(committed.state),
    schemaVersion: 1,
    epoch: committed.epoch,
    revision: committed.revision,
    recovered: false,
  };
}

async function ready(cfg = commandConfig()) {
  const h = appHarness(cfg);
  const init = await h.app.initialize();
  assert.ok(init.ok, JSON.stringify(init));
  return h;
}

async function dispatch(
  h: ReturnType<typeof appHarness>, command: import('@idle-fishing/contracts').Command,
) {
  const meta = h.app.read.commandMetadata();
  return h.app.dispatch({ seq: meta.nextSeq, expectedRevision: meta.revision, command });
}

// ---------------------------------------------------------------------------
// R1-01: initialize / recoverSave coordination
// ---------------------------------------------------------------------------

test('R1-01A a healthy RUNNING/READY initialize returns the live status without reloading', async () => {
  const h = await ready();
  assert.ok((await dispatch(h, { type: 'BUY', offerId: 'offer.rod.plus', quantity: '1' })).ok);
  h.save.loadResult = validSnapshot(h.save);
  const before = h.app.read.commandMetadata();
  const loadCount = loads(h.save);
  const begun = h.save.begunEpochs.length;
  const updates: ApplicationUpdate[] = [];
  h.app.subscribe((update) => updates.push(update));

  const again = await h.app.initialize();
  assert.ok(again.ok, JSON.stringify(again));
  assert.equal(again.data.state, 'RUNNING');
  assert.equal(again.data.revision, before.revision);
  assert.equal(h.app.read.commandMetadata().revision, before.revision);
  assert.equal(h.app.read.player().gold, '20');
  assert.equal(loads(h.save), loadCount, 'a healthy initialize never reloads the repository');
  assert.equal(h.save.begunEpochs.length, begun, 'no new generation is created');
  assert.equal(updates.length, 0, 'a no-op initialize publishes nothing');

  const p1 = h.app.initialize();
  const p2 = h.app.initialize();
  assert.equal(p1, p2, 'concurrent initialize calls still share one task');
  assert.ok((await p1).ok);
});

test('R1-01B published but not-yet-autosaved progress survives a repeated initialize', async () => {
  const h = await ready();
  assert.ok((await dispatch(h, { type: 'START_FISHING' })).ok);
  h.clock.advance(500);
  assert.ok((await h.app.tick()).ok);
  const before = {
    meta: h.app.read.commandMetadata(),
    fishing: h.app.read.fishing(),
    fishingMs: h.app.read.statistics().counts.fishingMs,
    gold: h.app.read.player().gold,
    commits: h.save.commitCount,
    loads: loads(h.save),
    physical: deep(h.save.committed!.state),
  };
  assert.equal(before.fishing.phase, 'WAITING');
  assert.ok(before.fishing.progress > 0, 'uncommitted work is published');
  assert.ok(Number(before.fishingMs) > 0);

  // The repository now exposes only the last confirmed physical slot.
  h.save.loadResult = validSnapshot(h.save);
  const updates: ApplicationUpdate[] = [];
  h.app.subscribe((update) => updates.push(update));

  const again = await h.app.initialize();
  assert.ok(again.ok, JSON.stringify(again));
  assert.equal(again.data.state, 'RUNNING');
  assert.equal(again.data.revision, before.meta.revision);
  assert.equal(loads(h.save), before.loads, 'no reload overwrote the published progress');
  assert.equal(updates.length, 0);
  const fishing = h.app.read.fishing();
  assert.equal(fishing.phase, 'WAITING', 'the published phase was not rolled back');
  assert.ok(fishing.progress >= before.fishing.progress, 'work progress was preserved');
  assert.equal(h.app.read.statistics().counts.fishingMs, before.fishingMs);
  assert.equal(h.app.read.player().gold, before.gold);

  // The monotonic anchor is not reset: time keeps accumulating from the live cursor.
  h.clock.advance(200);
  assert.ok((await h.app.tick()).ok);
  assert.ok(Number(h.app.read.statistics().counts.fishingMs) > Number(before.fishingMs),
    'the clock anchor survived the repeated initialize');
  assert.ok(h.app.read.fishing().progress >= fishing.progress);
});

test('R1-01C a healthy recoverSave is rejected without touching the repository or state', async () => {
  const h = await ready();
  assert.ok((await dispatch(h, { type: 'START_FISHING' })).ok);
  const before = {
    meta: h.app.read.commandMetadata(),
    fishing: h.app.read.fishing(),
    commits: h.save.commitCount,
    recovers: h.save.calls.filter((call) => call.startsWith('recover')).length,
  };
  const updates: ApplicationUpdate[] = [];
  h.app.subscribe((update) => updates.push(update));

  const recovered = await h.app.recoverSave({ mode: 'STANDARD' });
  assert.equal(recovered.outcome, 'FAILED');
  if (recovered.outcome === 'FAILED') assert.equal(recovered.reason, 'CONCURRENT_RECOVERY_STATE_CHANGED');
  assert.equal(h.save.calls.filter((call) => call.startsWith('recover')).length, before.recovers,
    'healthy recovery never invokes the repository recovery port');
  assert.deepEqual(h.app.read.commandMetadata(), { ...before.meta });
  assert.deepEqual(h.app.read.fishing(), before.fishing);
  assert.equal(h.save.commitCount, before.commits);
  assert.equal(updates.length, 0);
});

test('R1-01D a genuinely frozen persistence still recovers through the repository port', async () => {
  const h = await ready();
  h.save.nextCommit = 'FAILED';
  const failed = await dispatch(h, { type: 'BUY', offerId: 'offer.rod.plus', quantity: '1' });
  assert.equal(failed.ok, false);
  assert.equal(h.app.read.persistence().status, 'FROZEN');
  const recovered = await h.app.recoverSave({ mode: 'STANDARD' });
  assert.equal(recovered.outcome, 'RECOVERED_VALID');
  assert.equal(h.app.read.persistence().status, 'READY');
  assert.equal(h.app.read.commandMetadata().runState, 'RUNNING');
  assert.equal(h.app.read.player().gold, '100');
  const retry = await dispatch(h, { type: 'BUY', offerId: 'offer.rod.plus', quantity: '1' });
  assert.ok(retry.ok, JSON.stringify(retry));
});

test('R1-01E an unconfirmed first commit survives repeated initialize and recovers once', async () => {
  const h = appHarness(commandConfig());
  h.save.nextCommit = 'UNCERTAIN';
  const init = await h.app.initialize();
  assert.equal(init.ok, false);
  if (!init.ok) assert.equal(init.error.code, 'SAVE_UNCERTAIN');
  assert.equal(h.save.begunEpochs.length, 1);
  const begun = h.save.begunEpochs.length;
  const loadCount = loads(h.save);
  const updates: ApplicationUpdate[] = [];
  h.app.subscribe((update) => updates.push(update));

  const again = await h.app.initialize();
  assert.ok(again.ok, JSON.stringify(again));
  assert.equal(again.data.state, 'ERROR', 'the first-commit recovery gate stays visible');
  assert.equal(h.save.begunEpochs.length, begun, 'a repeated initialize never authorizes another generation');
  assert.equal(loads(h.save), loadCount, 'a repeated initialize never re-reads and clears the pending candidate');
  assert.equal(updates.length, 0);

  let captured: GameState | undefined;
  h.save.recoverWith = (options) => {
    const candidate = options.mode === 'STANDARD' ? options.initialCommitState : undefined;
    captured = candidate === undefined ? undefined : deep(candidate);
    if (candidate === undefined) return { outcome: 'FAILED', reason: 'INITIAL_COMMIT_STATE_UNAVAILABLE' };
    return {
      outcome: 'RECOVERED_VALID',
      save: {
        kind: 'VALID', state: deep(candidate), schemaVersion: 1,
        epoch: candidate.saveEpoch, revision: '1', recovered: true,
      },
    };
  };
  const recovered = await h.app.recoverSave({ mode: 'STANDARD' });
  assert.equal(recovered.outcome, 'RECOVERED_VALID');
  assert.ok(captured, 'the same-epoch first-commit candidate was handed to the repository');
  assert.equal(h.app.read.persistence().status, 'READY');
  assert.equal(h.app.read.commandMetadata().runState, 'RUNNING');
  assert.equal(h.save.begunEpochs.length, begun);
  const start = await dispatch(h, { type: 'START_FISHING' });
  assert.ok(start.ok, JSON.stringify(start));
});

test('R1-01F initialize after DELETED never resurrects an older valid snapshot', async () => {
  const h = await ready();
  assert.ok((await dispatch(h, { type: 'BUY', offerId: 'offer.rod.plus', quantity: '1' })).ok);
  const oldSnapshot = validSnapshot(h.save);
  const challenge = await h.app.requestDelete();
  assert.ok(challenge.ok);
  assert.ok((await h.app.confirmDelete(challenge.data.token)).ok);
  assert.equal(h.app.read.commandMetadata().runState, 'DELETED');
  h.save.loadResult = oldSnapshot;
  const loadCount = loads(h.save);

  const reinit = await h.app.initialize();
  assert.ok(reinit.ok);
  assert.equal(reinit.data.state, 'DELETED');
  assert.equal(h.app.read.commandMetadata().runState, 'DELETED');
  assert.deepEqual(h.app.read.persistence(), { status: 'DELETED' });
  assert.equal(loads(h.save), loadCount, 'the deleted state is reported without reading old slots');
});

// ---------------------------------------------------------------------------
// R1-02: public write probes must not disclose hidden content
// ---------------------------------------------------------------------------

function hiddenRegionConfig(): ConfigSnapshot {
  return commandConfig((raw) => {
    raw.regions['region.river'].hidden = true;
  });
}

function hiddenPositionConfig(): ConfigSnapshot {
  return commandConfig((raw) => {
    raw.positions['position.river.bank'].hidden = true;
  });
}

function assertSameProbe(hidden: Result<unknown>, unknown: Result<unknown>): void {
  assert.equal(hidden.ok, false);
  assert.equal(unknown.ok, false);
  if (!hidden.ok && !unknown.ok) assert.equal(hidden.error.code, 'NOT_FOUND');
  assert.deepEqual(hidden, unknown, 'undisclosed and unknown content share the exact public result');
}

test('R1-02A a hidden region, hidden position and unowned special rod match unknown IDs in write commands', () => {
  const hiddenRegion = hiddenRegionConfig();
  const state = freshState(hiddenRegion);
  assertSameProbe(
    runCommand(state, hiddenRegion, { type: 'CHANGE_SELECTION', selection: { ...selectionFor(hiddenRegion), regionId: 'region.river' } }),
    runCommand(state, hiddenRegion, { type: 'CHANGE_SELECTION', selection: { ...selectionFor(hiddenRegion), regionId: 'region.unknown' } }),
  );
  assertSameProbe(
    runCommand(state, hiddenRegion, {
      type: 'CHANGE_REGION', regionId: 'region.river',
      selection: { ...selectionFor(hiddenRegion), regionId: 'region.river' },
    }),
    runCommand(state, hiddenRegion, {
      type: 'CHANGE_REGION', regionId: 'region.unknown',
      selection: { ...selectionFor(hiddenRegion), regionId: 'region.unknown' },
    }),
  );
  assertSameProbe(
    runCommand(state, hiddenRegion, { type: 'UNLOCK_REGION', regionId: 'region.river' }),
    runCommand(state, hiddenRegion, { type: 'UNLOCK_REGION', regionId: 'region.unknown' }),
  );

  const hiddenPosition = hiddenPositionConfig();
  const unlocked = freshState(hiddenPosition);
  unlocked.unlockedRegions.push('region.river');
  const toHidden = { ...selectionFor(hiddenPosition), regionId: 'region.river', positionId: 'position.river.bank' };
  const toUnknown = { ...selectionFor(hiddenPosition), regionId: 'region.river', positionId: 'position.river.unknown' };
  assertSameProbe(
    runCommand(unlocked, hiddenPosition, { type: 'CHANGE_SELECTION', selection: toHidden }),
    runCommand(unlocked, hiddenPosition, { type: 'CHANGE_SELECTION', selection: toUnknown }),
  );

  const base = commandConfig();
  const plain = freshState(base);
  assertSameProbe(
    runCommand(plain, base, { type: 'CHANGE_SELECTION', selection: { ...selectionFor(base), rodId: 'rod.special' } }),
    runCommand(plain, base, { type: 'CHANGE_SELECTION', selection: { ...selectionFor(base), rodId: 'rod.unknown' } }),
  );
});

test('R1-02B a failed hidden probe keeps the attempt, work, bait and RNG untouched', () => {
  const cfg = commandConfig();
  const state = waitingState(cfg);
  const attemptId = state.fishing.attempt!.id;
  const work = deep(state.fishing.attempt!.work);
  const rng = deep(state.rng);
  const stock = deep(state.baitStock);
  const hidden = runCommand(state, cfg, { type: 'CHANGE_SELECTION', selection: { ...selectionFor(cfg), rodId: 'rod.special' } });
  assert.equal(hidden.ok, false);
  assert.equal(state.fishing.attempt!.id, attemptId);
  assert.deepEqual(state.fishing.attempt!.work, work);
  assert.deepEqual(state.rng, rng);
  assert.deepEqual(state.baitStock, stock);
  const progressed = advanceBy(cfg, state, 300);
  assert.equal(progressed.fishing.attempt!.id, attemptId, 'the original attempt continues');
});

test('R1-02C discovered regions and owned special rods keep their normal legal behavior', () => {
  const hiddenRegion = hiddenRegionConfig();
  const discovered = freshState(hiddenRegion);
  discovered.unlockedRegions.push('region.river');
  const moved = runCommand(discovered, hiddenRegion, {
    type: 'CHANGE_SELECTION',
    selection: { ...selectionFor(hiddenRegion), regionId: 'region.river', positionId: 'position.river.bank' },
  });
  assert.ok(moved.ok, JSON.stringify(moved));
  assert.equal(moved.data.state.fishing.selection.regionId, 'region.river');

  const base = commandConfig();
  const owned = freshState(base);
  owned.ownedRods.push('rod.special');
  const equipped = runCommand(owned, base, {
    type: 'CHANGE_SELECTION', selection: { ...selectionFor(base), rodId: 'rod.special' },
  });
  assert.ok(equipped.ok, JSON.stringify(equipped));
  assert.equal(equipped.data.state.fishing.selection.rodId, 'rod.special');

  const ordinary = runCommand(freshState(base), base, {
    type: 'CHANGE_SELECTION', selection: { ...selectionFor(base), rodId: 'rod.plus' },
  });
  assert.equal(ordinary.ok, false);
  if (!ordinary.ok) assert.equal(ordinary.error.code, 'NOT_OWNED', 'public-but-unowned equipment still reports NOT_OWNED');
});

// ---------------------------------------------------------------------------
// R1-03: advertising availability projection
// ---------------------------------------------------------------------------

function readWithCapability(
  state: GameState, cfg: ConfigSnapshot, capability: ((target: import('@idle-fishing/contracts').AdTarget) => boolean) | null,
  runState: import('@idle-fishing/contracts').RunState = 'RUNNING',
  persistence: import('@idle-fishing/contracts').PersistenceView = {
    status: 'READY', identity: { generation: '1', epoch: state.saveEpoch }, revision: '1',
  },
): ReadApi {
  return createReadApi({
    state: () => state,
    config: () => cfg,
    runState: () => runState,
    persistence: () => persistence,
    nextSeq: () => '1',
    ...(capability === null ? {} : { adCapability: capability }),
  });
}

function optionOf(options: ReturnType<ReadApi['adOptions']>, kind: string) {
  return options.find((option) => option.target.kind === kind);
}

test('R1-03A without an advertising coordinator nothing is executable', async () => {
  const h = await ready();
  const options = h.app.read.adOptions();
  for (const option of options) assert.equal(option.available, false, JSON.stringify(option));
  assert.equal(optionOf(options, 'SPEED')!.reason, 'AD_UNAVAILABLE');
  const command = await dispatch(h, { type: 'BEGIN_AD', target: { kind: 'SPEED' } });
  assert.equal(command.ok, false);
  if (!command.ok) assert.equal(command.error.code, 'AD_UNAVAILABLE');
});

test('R1-03B an explicitly unavailable coordinator rejects both previews and commands', async () => {
  const ad = new FakeAdProvider();
  ad.mode = 'UNAVAILABLE';
  const configured = appHarness(commandConfig(), { ad });
  assert.ok((await configured.app.initialize()).ok);
  const options = configured.app.read.adOptions();
  for (const option of options) assert.equal(option.available, false, JSON.stringify(option));
  assert.equal(optionOf(options, 'SPEED')!.reason, 'AD_UNAVAILABLE');
  const command = await dispatch(configured, { type: 'BEGIN_AD', target: { kind: 'SPEED' } });
  assert.equal(command.ok, false);
  if (!command.ok) assert.equal(command.error.code, 'AD_UNAVAILABLE');
  assert.equal(ad.targets.length, 0, 'the unavailable capability never reached beginAd');
});

test('R1-03C an available test capability keeps the real business eligibility assertions', async () => {
  const ad = new FakeAdProvider();
  const h = appHarness(commandConfig(), { ad });
  assert.ok((await h.app.initialize()).ok);
  const options = h.app.read.adOptions();
  assert.equal(optionOf(options, 'SPEED')!.available, true);
  assert.equal(optionOf(options, 'EXTENSION')!.available, true);
  const reset = optionOf(options, 'RESET')!;
  assert.equal(reset.available, false);
  assert.equal(reset.reason, 'AD_UNAVAILABLE', 'no allocated points is a business gap');
  const command = await dispatch(h, { type: 'BEGIN_AD', target: { kind: 'SPEED' } });
  assert.ok(command.ok, JSON.stringify(command));
  h.timers.runDelay(0);
  assert.equal(command.data.adRequestId, ad.requestIds[0]);
  assert.equal(ad.targets.length, 1);
});

test('R1-03D non-runnable states never advertise executable options', async () => {
  const ad = new FakeAdProvider();
  const backgrounded = appHarness(commandConfig(), { ad });
  assert.ok((await backgrounded.app.initialize()).ok);
  assert.ok((await backgrounded.app.onHide()).ok);
  const backgroundOptions = backgrounded.app.read.adOptions();
  assert.equal(optionOf(backgroundOptions, 'SPEED')!.available, false);
  assert.equal(optionOf(backgroundOptions, 'SPEED')!.reason, 'NOT_RUNNING');

  const settling = appHarness(commandConfig(), { ad });
  assert.ok((await settling.app.initialize()).ok);
  assert.ok((await settling.app.onHide()).ok);
  assert.ok((await settling.app.onShow()).ok);
  assert.equal(settling.app.read.commandMetadata().runState, 'OFFLINE_SETTLING');
  assert.equal(optionOf(settling.app.read.adOptions(), 'SPEED')!.available, false);

  const frozen = appHarness(commandConfig(), { ad });
  assert.ok((await frozen.app.initialize()).ok);
  frozen.save.nextCommit = 'FAILED';
  const failed = await dispatch(frozen, { type: 'START_FISHING' });
  assert.equal(failed.ok, false);
  assert.equal(frozen.app.read.persistence().status, 'FROZEN');
  assert.equal(optionOf(frozen.app.read.adOptions(), 'SPEED')!.available, false);
});

test('R1-03E business gaps still surface their real reasons', async () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  const capable = () => true;
  const reset = optionOf(readWithCapability(state, cfg, capable).adOptions(), 'RESET')!;
  assert.equal(reset.available, false);
  assert.equal(reset.reason, 'AD_UNAVAILABLE');

  state.unspentPoints = '3';
  state.totalPointsGranted = '3';
  state.allocated.strength = '3';
  state.unspentPoints = '0';
  const allocated = optionOf(readWithCapability(state, cfg, capable).adOptions(), 'RESET')!;
  assert.equal(allocated.available, true);

  state.ads.usedByDay[state.ads.quotaDay] = { SPEED: 6 };
  const limited = optionOf(readWithCapability(state, cfg, capable).adOptions(), 'SPEED')!;
  assert.equal(limited.available, false);
  assert.equal(limited.reason, 'AD_LIMIT');
});

test('R1-03F premium bait ads require legal unlock and normal obtainability', async () => {
  const obtainable = adSupplyConfig();
  const state = freshState(obtainable);
  const baitOption = optionOf(readWithCapability(state, obtainable, () => true).adOptions(), 'BAIT')!;
  assert.equal(baitOption.available, true);
  assert.equal(baitOption.rewardPreview, '5');

  const lockedCfg = adSupplyConfig((raw) => {
    raw.baits['bait.consumable'].useCondition = { type: 'LEVEL', min: '99' };
  });
  const lockedState = freshState(lockedCfg);
  const lockedOption = optionOf(readWithCapability(lockedState, lockedCfg, () => true).adOptions(), 'BAIT')!;
  assert.equal(lockedOption.available, false);
  assert.equal(lockedOption.reason, 'AD_UNAVAILABLE');

  const unoffered = adSupplyConfig((raw) => {
    raw.offers['offer.bait'].enabled = false;
  });
  const unofferedState = freshState(unoffered);
  const unofferedOption = optionOf(readWithCapability(unofferedState, unoffered, () => true).adOptions(), 'BAIT')!;
  assert.equal(unofferedOption.available, false);
  assert.equal(unofferedOption.reason, 'AD_UNAVAILABLE');

  const ad = new FakeAdProvider();
  const lockedHarness = appHarness(lockedCfg, { ad });
  assert.ok((await lockedHarness.app.initialize()).ok);
  const rejected = await dispatch(lockedHarness, { type: 'BEGIN_AD', target: { kind: 'BAIT', baitId: 'bait.consumable' } });
  assert.equal(rejected.ok, false);
  if (!rejected.ok) assert.equal(rejected.error.code, 'AD_UNAVAILABLE');
  assert.equal(ad.targets.length, 0, 'an unqualified bait never reaches beginAd');

  const okHarness = appHarness(obtainable, { ad });
  assert.ok((await okHarness.app.initialize()).ok);
  const accepted = await dispatch(okHarness, { type: 'BEGIN_AD', target: { kind: 'BAIT', baitId: 'bait.consumable' } });
  assert.ok(accepted.ok, JSON.stringify(accepted));
  okHarness.timers.runDelay(0);
  assert.deepEqual(ad.targets, [{ kind: 'BAIT', baitId: 'bait.consumable' }]);
});

test('R1-03G stock capacity, quota and active requests block bait ads correctly', () => {
  const cfg = adSupplyConfig();
  const capable = () => true;

  const full = freshState(cfg);
  full.baitStock['bait.consumable'] = cfg.inventory.baitStockLimit;
  const fullOption = optionOf(readWithCapability(full, cfg, capable).adOptions(), 'BAIT')!;
  assert.equal(fullOption.available, false);
  assert.equal(fullOption.reason, 'STOCK_LIMIT');

  const exclusive = freshState(cfg);
  exclusive.ads.usedByDay[exclusive.ads.quotaDay] = { 'ad.premium': 1 };
  const quotaOption = optionOf(readWithCapability(exclusive, cfg, capable).adOptions(), 'BAIT')!;
  assert.equal(quotaOption.available, false);
  assert.equal(quotaOption.reason, 'AD_LIMIT');

  const active = freshState(cfg);
  installBaitReservation(active, cfg, 'bait.consumable', '5');
  const activeOption = optionOf(readWithCapability(active, cfg, capable).adOptions(), 'BAIT')!;
  assert.equal(activeOption.available, false);
  assert.equal(activeOption.reason, 'AD_IN_PROGRESS');
});

test('R1-03H one hundred ad previews change no asset, quota, RNG or save state', () => {
  const cfg = adSupplyConfig();
  const state = freshState(cfg);
  const before = deep(state);
  const read = readWithCapability(state, cfg, () => true);
  for (let round = 0; round < 100; round += 1) {
    read.adOptions();
    read.adStatus();
  }
  assert.deepEqual(state, before, 'ad previews never mutate the authority state');
});
