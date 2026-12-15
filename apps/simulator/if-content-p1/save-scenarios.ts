import assert from 'node:assert/strict';
import type { Command, GameState, ReadApi, VersionResolver } from '@idle-fishing/contracts';
import { unwrap } from './fixed.ts';
import { marketFish } from './opening.ts';
import { persistentDomain } from './persistent.ts';
import type { PersistentPlayer } from './persistent.ts';
import { balances, stepMs } from './runtime.ts';
import type { Seed, WriteEvent } from './runtime.ts';

const backgroundMs = 28_800_000;
const warehouseFish = (read: ReadApi) => unwrap(read.fish({ owner: { kind: 'WAREHOUSE' }, limit: 50, sort: 'TIME_DESC' }), 'warehouse').items;

export async function until(
  player: Pick<PersistentPlayer, 'clock' | 'tick'>, predicate: () => boolean, timeLimit: number, note: string,
) {
  const end = player.clock.now + timeLimit;
  while (!predicate() && player.clock.now < end) await player.tick(Math.min(stepMs, end - player.clock.now));
  assert(predicate(), note + ': not observed within ' + timeLimit + ' virtual ms');
}

async function rejected(player: PersistentPlayer, command: Command, reason: string, write: WriteEvent) {
  const meta = player.app.read.commandMetadata();
  const envelope = { seq: meta.nextSeq, expectedRevision: meta.revision, command };
  const result = await player.app.dispatch(envelope);
  write({ kind: 'rejected-command', at: player.clock.now, envelope, result });
  assert(!result.ok);
  assert.equal(result.error.code, reason);
}

async function ensureFishing(player: PersistentPlayer) {
  const status = player.app.read.fishing();
  if (status.phase === 'PAUSED') await player.dispatch({ type: 'RESUME_FISHING' });
  else if (!status.enabled) await player.dispatch({ type: 'START_FISHING' });
}

async function warehouseRun(versions: VersionResolver, seed: Seed, auto: boolean, emit: WriteEvent) {
  const label = auto ? 'auto-warehouse' : 'stop-warehouse';
  const pauses = new Set<string>();
  const write: WriteEvent = (event) => {
    const row = event as { after?: { pause?: string } };
    if (row.after?.pause) pauses.add(row.after.pause);
    emit({ ...event, scenario: label });
  };
  const domain = await persistentDomain(label, versions, seed, write);
  const player = await domain.open();
  const { app, clock } = player;
  const initial = app.read.policies();
  assert.equal(initial.overflow, 'STOP');
  assert.equal(initial.replenish.enabled, false);
  await player.dispatch({ type: 'START_FISHING' });
  await until(player, () => warehouseFish(app.read).length > 0, 120_000, 'first guaranteed live sample');
  const locked = warehouseFish(app.read)[0].id;
  await player.dispatch({ type: 'SET_FISH_LOCK', fishId: locked, locked: true });
  if (auto) {
    await player.dispatch({
      type: 'SET_POLICIES',
      policies: {
        ...initial, overflow: 'SELL_NEW',
        retain: [{ id: 's1.keep.new.color', enabled: true, predicate: { type: 'FIRST_COLOR' } }],
      },
    });
  }
  const entered = clock.now;
  unwrap(await app.onHide(), 'enter background');
  const onHide = await domain.confirmed();
  assert(onHide.state.offline);
  assert.equal(onHide.state.offline.startedAt, entered);
  write({ kind: 'on-hide', entered, bounds: onHide.state.offline });
  clock.advance(backgroundMs);
  unwrap(await app.onShow(), '8h onShow');
  const ended = await domain.confirmed();
  const report = Object.values(ended.state.reports).find(({ sessionId }) => sessionId === onHide.state.offline?.id);
  assert(report);
  assert.equal(report.startedAt, entered);
  assert.equal(report.endedAt, entered + backgroundMs);
  assert.equal(ended.state.cursorMs, entered + backgroundMs);
  assert.equal(ended.state.offline, undefined);
  const view = app.read.inventory();
  assert.equal(view.count, view.capacity);
  assert.equal(Object.values(ended.state.fish).filter(({ owner }) => owner.kind === 'WAREHOUSE').length, view.capacity);
  assert(ended.state.fish[locked]?.manualLocked);
  assert(warehouseFish(app.read).some(({ id, manualLocked }) => id === locked && manualLocked));
  const after = { state: balances(ended.state), physicalRevision: ended.revision, inventory: view, report, pauses: [...pauses], locked };
  write({ kind: '8h-result', ...after });

  if (auto) {
    assert.equal(app.read.policies().overflow, 'SELL_NEW');
    assert(BigInt(report.acc.newFishAutoSaleGold) > 0n);
    assert(BigInt(report.acc.goldIn) >= BigInt(report.acc.newFishAutoSaleGold));
    assert(BigInt(ended.state.gold) > BigInt(onHide.state.gold));
    assert(player.observer.ledger.some(({ reason, autoSale }) => reason === 'AUTO_SALE' && autoSale.origin === 'NEW_CATCH'));
    await domain.close();
    return { ...after, auto, manualRecovery: null };
  }

  assert(pauses.has('WAREHOUSE_FULL') || after.state.pause === 'WAREHOUSE_FULL');
  assert.equal(report.acc.newFishAutoSaleGold, '0');
  assert.equal(view.pending, undefined);
  const frozenAttempts = app.read.statistics().counts.attempts;
  await player.tick(15_000);
  assert.equal(app.read.statistics().counts.attempts, frozenAttempts);
  const full = warehouseFish(app.read);
  for (const fish of full) {
    if (!fish.manualLocked) await player.dispatch({ type: 'SET_FISH_LOCK', fishId: fish.id, locked: true });
  }
  assert.equal(warehouseFish(app.read).filter(({ manualLocked }) => manualLocked).length, view.capacity);
  const other = full.find(({ id }) => id !== locked)!;
  const goldLocked = app.read.player().gold;
  await rejected(player, { type: 'SELL_FISH', fishIds: [other.id], confirmProtected: false }, 'FISH_PROTECTED', write);
  assert.equal(app.read.player().gold, goldLocked);
  assert.equal(app.read.inventory().count, view.capacity);
  await player.dispatch({ type: 'SET_FISH_LOCK', fishId: other.id, locked: false });
  const sale = await player.dispatch({ type: 'SELL_FISH', fishIds: [other.id], confirmProtected: false });
  assert(BigInt(sale.goldDelta) > 0n);
  assert.equal(app.read.inventory().count, view.capacity - 1);
  await ensureFishing(player);
  await until(player, () => BigInt(app.read.statistics().counts.successes) > BigInt(ended.state.stats.counts.successes), 120_000, 'catch after manual sale');
  const resumedSuccesses = app.read.statistics().counts.successes;
  unwrap(await app.onHide(), 'commit restored catch');
  const resumed = await domain.confirmed();
  assert.equal(resumed.state.stats.counts.successes, resumedSuccesses);
  assert(resumed.state.fish[locked]?.manualLocked);
  assert(!resumed.state.fish[other.id]);
  const manualRecovery = { sale, removedFishId: other.id, before: after.state, after: balances(resumed.state), revision: resumed.revision };
  write({ kind: 'manual-recovery', ...manualRecovery });
  await domain.close();
  return { ...after, auto, manualRecovery };
}

async function paidBait(versions: VersionResolver, seed: Seed, emit: WriteEvent) {
  const write: WriteEvent = (event) => emit({ ...event, scenario: 'paid-bait' });
  const domain = await persistentDomain('paid-bait', versions, seed, write);
  const player = await domain.open();
  const { app } = player;
  const initial = app.read.policies();
  assert.equal(initial.replenish.enabled, false);
  if (initial.replenish.onInsufficient !== 'STOP') {
    await player.dispatch({ type: 'SET_POLICIES', policies: { ...initial, replenish: { ...initial.replenish, onInsufficient: 'STOP' } } });
  }
  await player.dispatch({ type: 'START_FISHING' });
  await until(player, () => BigInt(app.read.player().gold) >= 4n, 120_000, 'normal funding for two worms');
  await player.dispatch({ type: 'STOP_FISHING' });
  const available = app.read.player().gold;
  const purchase = await player.dispatch({ type: 'BUY', offerId: 'offer.bait.worm', quantity: '2' });
  assert.equal(purchase.goldDelta, '-4');
  assert.equal(app.read.inventory().baitStock['bait.worm'], '2');
  await player.dispatch({ type: 'CHANGE_SELECTION', selection: { ...app.read.fishing().selection, baitId: 'bait.worm' } });
  await ensureFishing(player);
  await until(player, () => app.read.fishing().pauseReason === 'NO_BAIT', 300_000, 'paid bait depleted and stopped');
  const empty = await domain.confirmed();
  assert.equal(empty.state.baitStock['bait.worm'] ?? '0', '0');
  assert.equal(empty.state.stats.counts.baitUsed, '2');
  assert.equal(empty.state.fishing.policies.replenish.enabled, false);
  const count = empty.state.stats.counts.attempts;
  const balance = empty.state.gold;
  await rejected(player, { type: 'RESUME_FISHING' }, 'NO_BAIT', write);
  await player.tick(10_000);
  assert.equal(app.read.statistics().counts.attempts, count);
  assert.equal(app.read.player().gold, balance);
  await player.dispatch({ type: 'CHANGE_SELECTION', selection: { ...app.read.fishing().selection, baitId: 'bait.free' } });
  await ensureFishing(player);
  await until(player, () => BigInt(app.read.statistics().counts.successes) > BigInt(empty.state.stats.counts.successes), 120_000, 'free bait restored and caught');
  const resumedSuccesses = app.read.statistics().counts.successes;
  unwrap(await app.onHide(), 'commit restored catch');
  const resumed = await domain.confirmed();
  assert.equal(resumed.state.stats.counts.successes, resumedSuccesses);
  assert.equal(resumed.state.stats.counts.baitUsed, '2');
  assert.equal(resumed.state.baitStock['bait.worm'] ?? '0', '0');
  assert.equal(resumed.state.fishing.selection.baitId, 'bait.free');
  assert(player.observer.ledger.filter(({ reason }) => reason === 'BAIT_BUY').length === 1);
  const result = { initialCash: available, purchase, depleted: balances(empty.state), resumed: balances(resumed.state), finalRevision: resumed.revision };
  write({ kind: 'paid-bait-result', result });
  await domain.close();
  return result;
}

export async function warehouseSuite(versions: VersionResolver, seed: Seed, write: WriteEvent) {
  const stop = await warehouseRun(versions, seed, false, write);
  const auto = await warehouseRun(versions, seed, true, write);
  const bait = await paidBait(versions, seed, write);
  return { status: 'M05_PASS', stop, auto, bait };
}

function confirmedAssets(state: GameState) {
  return {
    gold: state.gold, xp: state.totalXp, level: state.level, allocated: state.allocated,
    unspent: state.unspentPoints, granted: state.totalPointsGranted, claims: state.claims, achievements: state.achievements,
    fish: state.fish, baitStock: state.baitStock, ledger: state.ledger, water: state.fishing.lastTerminalAttemptSeq,
    ownedRods: state.ownedRods, ownedLines: state.ownedLines, reports: state.reports,
  };
}

export async function recoverySuite(versions: VersionResolver, seed: Seed, write: WriteEvent) {
  const domain = await persistentDomain('restart', versions, seed, write);
  let player = await domain.open();
  await player.dispatch({ type: 'START_FISHING' });
  await until(player, () => marketFish(player.app.read).length > 0, 120_000, 'initial confirmed catch');
  const saleId = marketFish(player.app.read)[0].id;
  const sale = await player.dispatch({ type: 'SELL_FISH', fishIds: [saleId], confirmProtected: false });
  assert(BigInt(sale.goldDelta) > 0n);
  await until(player, () => marketFish(player.app.read).length > 0, 120_000, 'second confirmed catch');
  const retained = marketFish(player.app.read)[0].id;
  await player.dispatch({ type: 'SET_FISH_LOCK', fishId: retained, locked: true });
  const first = await domain.confirmed();
  assert(first.state.fish[retained]?.manualLocked);
  assert(!first.state.fish[saleId]);
  unwrap(await player.app.onHide(), 'recovery hide');
  const savedHide = await domain.confirmed();
  const pending = savedHide.state.offline;
  assert(pending);
  const at = domain.clock.now;
  const interval = 180_000;
  domain.clock.advance(interval);
  unwrap(await player.app.onShow(), 'recovery show');
  const firstShow = await domain.confirmed();
  const report = Object.values(firstShow.state.reports).find(({ sessionId }) => sessionId === pending.id);
  assert(report && report.startedAt === at && report.endedAt === at + interval);
  assert(firstShow.state.fish[retained]?.manualLocked);
  assert(!firstShow.state.fish[saleId]);
  assert(BigInt(firstShow.state.gold) >= BigInt(savedHide.state.gold));
  assert.equal(BigInt(firstShow.state.totalXp) - BigInt(savedHide.state.totalXp), BigInt(report.acc.xp));
  assert.equal(BigInt(firstShow.state.fishing.lastTerminalAttemptSeq) - BigInt(savedHide.state.fishing.lastTerminalAttemptSeq),
    BigInt(report.acc.completedAttempts));
  assert.equal(report.acc.fishingMs + report.acc.pausedMs + report.acc.lostMs, interval);
  assert.equal(firstShow.state.cursorMs, at + interval);
  assert.equal(firstShow.state.offline, undefined);
  assert(firstShow.state.claims.every((claim, index, claims) => claims.indexOf(claim) === index));
  const snapshot = confirmedAssets(firstShow.state);
  unwrap(await player.app.onShow(), 'repeat show same clock');
  assert.deepEqual(confirmedAssets((await domain.confirmed()).state), snapshot);
  const comparisons = [];
  for (let index = 0; index < 2; ++index) {
    player = await domain.open();
    const loaded = await domain.confirmed();
    assert.equal(loaded.state.cursorMs, at + interval);
    assert.deepEqual(confirmedAssets(loaded.state), snapshot);
    assert.equal(player.app.read.player().gold, snapshot.gold);
    assert.equal(player.app.read.player().level, snapshot.level);
    assert.equal(unwrap(player.app.read.reports({ limit: 20 }), 'reopened reports').items.length, Object.keys(snapshot.reports).length);
    const ads = player.app.read.adOptions();
    assert(ads.every(({ available }) => !available));
    comparisons.push({ revision: loaded.revision, cursor: loaded.state.cursorMs, sameConfirmedAssets: true, ads });
  }
  const result = {
    status: 'M06_PASS', loaded: 'VALID', first: { ...balances(first.state), revision: first.revision, epoch: first.epoch },
    hidden: { ...balances(savedHide.state), revision: savedHide.revision, offline: pending },
    after: { ...balances(firstShow.state), revision: firstShow.revision, epoch: firstShow.epoch },
    comparisons, retained, saleId, report, finishedInterval: interval, unchangedRepeatShow: true,
  };
  write({ kind: 'recovery-result', result });
  await domain.close();
  return result;
}

