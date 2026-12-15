import assert from 'node:assert/strict';
import { createProductionFishingEngine } from '@idle-fishing/game-core/engine';
import type { GameState, GoldEntry, Policies } from '@idle-fishing/contracts';
import { unwrap } from '../fixed.ts';
import { bagWord, buy, contextFor, controlledState, endpoint, fishWith, prime } from './content.ts';
import { domain } from './domain.ts';
import type { Domain, Pack, Player } from './domain.ts';
import type { Evidence } from './observation.ts';

export type BoundaryCase = 'C03' | 'C04' | 'C05' | 'C06' | 'C07' | 'C08';
export interface DiagnosticRun {
  write: Evidence;
  guard(time: number, count: number): void;
  domain(): void;
}

type Observed = { kind?: string; origin?: string; entries?: GoldEntry[]; settlements?: number; retainedNewTerminals?: number;
  settlement?: { attemptId: string; outcome: string; goldDelta: string; referenceBaitGold: string };
  mode?: string };

function fixture(pack: Pack, name: string, run: DiagnosticRun) {
  run.domain();
  const byReason = new Map<string, number>();
  let maxTerminals = 0;
  let retainedRed = false;
  let maxReference = 0n;
  let money: Observed['settlement'];
  const write: Evidence = event => {
    const row = event as Observed;
    for (const entry of row.entries ?? []) byReason.set(entry.reason, (byReason.get(entry.reason) ?? 0) + 1);
    if (row.kind === 'advance' && row.mode === 'OFFLINE' && row.settlements !== undefined) {
      maxTerminals = Math.max(maxTerminals, row.settlements);
      if (row.settlements > (row.retainedNewTerminals ?? 0)) retainedRed = true;
    }
    if (row.settlement?.outcome === 'REPLACEMENT') money = row.settlement;
    if (row.settlement) {
      const reference = BigInt(row.settlement.referenceBaitGold);
      if (reference > maxReference) maxReference = reference;
    }
    run.write(event);
  };
  return {
    environment: domain(pack, 89, 'ifp1.s2.' + name, write),
    get maxTerminals() { return maxTerminals; },
    get retainedRed() { return retainedRed; },
    get maxReference() { return maxReference; },
    get money() { return money; },
    counts: byReason,
  };
}

async function policy(player: Player, patch: Partial<Policies>) {
  const policies = { ...player.app.read.policies(), ...patch };
  unwrap(await player.dispatch({ type: 'SET_POLICIES', policies }), 'controlled policies');
}

async function off(player: Player, target: number, environment: Domain, run: DiagnosticRun) {
  unwrap(await player.app.onHide(), 'registered offline start');
  environment.clock.advanceTo(target);
  unwrap(await player.app.onShow(), 'registered offline end');
  run.guard(target, environment.observer.totals.terminals);
  const reports = unwrap(player.app.read.reports({ limit: 10 }), 'actual offline report');
  assert.equal(reports.items.length, 1);
  return reports.items[0];
}

async function longWindow(pack: Pack, run: DiagnosticRun) {
  const positive = fixture(pack, 'C03.sell', run);
  const player = await positive.environment.start();
  await policy(player, { overflow: 'SELL_NEW', retain: [], sell: [] });
  await fishWith(player, {});
  const report = await off(player, 28_800_000, positive.environment, run);
  assert(positive.maxTerminals > 50 && positive.retainedRed, 'no real retained-terminal RED witness');
  assert((positive.counts.get('AUTO_SALE') ?? 0) > 0);
  run.write({ kind: 'old-terminal-diff-red', maxObservedSlice: positive.maxTerminals, actual: report });
  const negative = fixture(pack, 'C03.stop', run);
  const stopped = await negative.environment.start();
  await fishWith(stopped, {});
  const stopReport = await off(stopped, 28_800_000, negative.environment, run);
  assert.equal(stopped.app.read.fishing().pauseReason, 'WAREHOUSE_FULL');
  assert.equal(stopped.app.read.inventory().count, 30);
  run.write({ kind: 'stop-neighbor', actual: stopReport });
}

async function ledgerWindow(pack: Pack, run: DiagnosticRun) {
  const f = fixture(pack, 'C04.ledger', run);
  const player = await prime(f.environment, controlledState(pack, 8, 89, '20000'));
  await policy(player, { overflow: 'SELL_NEW', retain: [],
    sell: [{ id: 'diag.sell.weight', enabled: true, predicate: { type: 'WEIGHT', minG: 1 } }],
    replenish: { enabled: true, batch: 1, reserveGold: '0', onInsufficient: 'STOP' } });
  await fishWith(player, { baitId: 'bait.worm' });
  const before = await f.environment.repository.load();
  assert(before.kind === 'VALID');
  const report = await off(player, 28_800_000, f.environment, run);
  const after = await f.environment.repository.load();
  assert(after.kind === 'VALID');
  const oldIds = new Set((before.state as GameState).ledger.map(row => row.id));
  const oldDiff = (after.state as GameState).ledger.filter(row => !oldIds.has(row.id));
  const observed = [...f.counts.values()].reduce((sum, count) => sum + count, 0);
  assert(observed > 1000 && oldDiff.length < observed, 'no production cross-window cash RED witness');
  assert((f.counts.get('BAIT_BUY') ?? 0) > 0 && (f.counts.get('AUTO_SALE') ?? 0) > 0);
  run.write({ kind: 'old-ledger-diff-red', observed, legacyRetained: oldDiff.length,
    byReason: Object.fromEntries(f.counts), report, preWindowEntries: (before.state as GameState).ledger.length,
    postWindowEntries: (after.state as GameState).ledger.length });
}

async function payments(pack: Pack, run: DiagnosticRun) {
  const manual = fixture(pack, 'C05.manual', run);
  const buyer = await prime(manual.environment, controlledState(pack, 1, 89, '20'));
  await buy(buyer, 'offer.bait.worm');
  await fishWith(buyer, { baitId: 'bait.worm' });
  manual.environment.clock.advanceTo(70_000);
  unwrap(await buyer.app.tick(), 'one paid attempt');
  const fish = unwrap(buyer.app.read.fish({ sort: 'TIME_DESC', limit: 20 }), 'manual fish').items[0];
  assert(fish && !fish.manualLocked);
  unwrap(await buyer.dispatch({ type: 'SELL_FISH', fishIds: [fish.id], confirmProtected: fish.protected }), 'manual sale');
  run.guard(70_000, manual.environment.observer.totals.terminals);
  assert.equal(manual.counts.get('BAIT_BUY'), 1);
  assert.equal(manual.counts.get('SALE'), 1);
  assert.equal(manual.maxReference, 2n);
  const automatic = fixture(pack, 'C05.automatic', run);
  const auto = await prime(automatic.environment, controlledState(pack, 1, 89, '30'));
  await policy(auto, { retain: [], sell: [{ id: 'diag.sell.weight', enabled: true, predicate: { type: 'WEIGHT', minG: 1 } }],
    replenish: { enabled: true, batch: 1, reserveGold: '0', onInsufficient: 'STOP' } });
  await fishWith(auto, { baitId: 'bait.worm' });
  const report = await off(auto, 240_000, automatic.environment, run);
  assert((automatic.counts.get('BAIT_BUY') ?? 0) > 1);
  assert((automatic.counts.get('AUTO_SALE') ?? 0) > 0);
  assert.equal(automatic.maxReference, 2n);
  run.write({ kind: 'cash-neighbors', manual: Object.fromEntries(manual.counts), auto: Object.fromEntries(automatic.counts), report });
}

async function colorsAndLoads(pack: Pack, run: DiagnosticRun) {
  const f = fixture(pack, 'C06.p1', run);
  const player = await f.environment.start();
  await fishWith(player, {});
  const observed = contextFor(f.environment, pack.config);
  const { candidates, attempt, ctx } = observed;
  const candidate = candidates.get('pop.p1.jiyu');
  assert(candidate, 'fixed P1 crucian unavailable');
  const min = endpoint(candidate, 'NORMAL', 'normal', 'min', attempt, ctx);
  const max = endpoint(candidate, 'NORMAL', 'normal', 'max', attempt, ctx);
  const gold = endpoint(candidate, 'NORMAL', 'gold.crucian', 'min', attempt, ctx);
  const band = pack.config.species['sp.jiyu'].bands.find(row => row.grade === 'NORMAL');
  assert.equal(min.fish.weightG, band?.minG);
  assert.equal(max.fish.weightG, band?.maxG);
  assert.equal(min.fish.weightG, gold.fish.weightG);
  assert.deepEqual(min.combat, gold.combat);
  assert.deepEqual(min.result, gold.result);
  assert(min.result.physicalPass);
  const heavy = candidates.get('pop.p1.wulie');
  assert(heavy);
  const overloaded = endpoint(heavy, 'GIANT', 'normal', 'max', attempt, ctx);
  assert.equal(overloaded.result.physicalPass, false, 'pre-registered illegal physical load did not fail');
  run.guard(0, 0);
  run.write({ kind: 'model-boundaries', mode: 'CONTROLLED_PUBLIC_MODELS', cells: observed.cells, min, max, gold, overloaded });
}

async function reservoir(pack: Pack, run: DiagnosticRun) {
  async function observation(baitId: string) {
    const f = fixture(pack, 'C07.' + baitId, run);
    const player = await prime(f.environment, controlledState(pack, 10, 89, '20000'));
    await buy(player, 'offer.line.carbon');
    await buy(player, 'offer.rod.surf');
    if (baitId === 'bait.shrimp') await buy(player, 'offer.bait.shrimp');
    unwrap(await player.dispatch({ type: 'UNLOCK_REGION', regionId: 'region.reservoir' }), 'controlled reservoir unlock');
    await fishWith(player, { regionId: 'region.reservoir', positionId: 'pos.r5', rodId: 'rod.surf', lineId: 'line.carbon', baitId });
    const { attempt, ctx, cells, dist, candidates } = contextFor(f.environment, pack.config);
    run.guard(0, 0);
    run.write({ kind: 'r5-distribution', baitId, cast: attempt.cast, environment: ctx.environment, cells, dist });
    return candidates;
  }
  const free = await observation('bait.free');
  const shrimp = await observation('bait.shrimp');
  const qingyu = free.get('pop.r5.qingyu');
  assert(qingyu && qingyu.probability > 0);
  assert(!qingyu.grades.some(row => row.grade === 'RECORD' && row.weight > 0));
  assert(qingyu.grades.some(row => row.grade === 'GIANT' && row.weight > 0));
  assert.equal(free.get('pop.r5.guiyu')?.probability ?? 0, 0);
  assert((shrimp.get('pop.r5.guiyu')?.probability ?? 0) > 0);
}

async function moneyBag(pack: Pack, run: DiagnosticRun) {
  const f = fixture(pack, 'C08.bag', run);
  const state = controlledState(pack, 1, 89, '0');
  bagWord(state, pack, run.write);
  const player = await prime(f.environment, state);
  await fishWith(player, {});
  f.environment.clock.advanceTo(70_000);
  unwrap(await player.app.tick(), 'controlled event attempt');
  assert(f.money);
  assert.equal(f.money.goldDelta, '20');
  assert.equal(f.counts.get('EVENT'), 1);
  const loaded = await f.environment.repository.load();
  assert(loaded.kind === 'VALID');
  const duplicate = createProductionFishingEngine().settleAttempt(loaded.state as GameState, f.money.attemptId, pack.resolver);
  assert(!duplicate.ok);
  run.guard(70_000, f.environment.observer.totals.terminals);
  run.write({ kind: 'money-bag-replay', actual: f.money, duplicate });
}

export const diagnosticCases = {
  C03: longWindow, C04: ledgerWindow, C05: payments, C06: colorsAndLoads, C07: reservoir, C08: moneyBag,
} as const;
