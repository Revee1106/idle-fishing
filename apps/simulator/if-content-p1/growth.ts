import assert from 'node:assert/strict';
import type { ConfigVersionResolver } from '@idle-fishing/game-config';
import { checkInitial, marketFish, nextAllocation } from './opening.ts';
import { balances, newMemoryPlayer, openingMs, stepMs, timeLimits } from './runtime.ts';
import type { Seed, WriteEvent } from './runtime.ts';

const reservoirId = 'region.reservoir';
const purchaseId = 'offer.rod.stream';

export async function grow(versions: ConfigVersionResolver, seed: Seed, write: WriteEvent) {
  const started = performance.now();
  const player = await newMemoryPlayer(versions, seed, 'ifp1.s1.grow.' + seed, write);
  const { app, clock, observer } = player;
  const first = player.initial;
  const slotCapacity = versions.current().slots[first.slotTierId].capacity;
  checkInitial(player, slotCapacity);
  write({ kind: 'initial', seed, mode: 'B', slotCapacity, state: first });
  const milestones = [openingMs, 3_600_000, 28_800_000];
  const windows: ReturnType<typeof balances>[] = [];
  let previousCount = 0;
  let firstLevelMs: number | null = null;
  let firstSaleMs: number | null = null;
  type Milestone = { at: number; activeMs: number; level: string; before: string; after: string };
  let purchase: Milestone | null = null;
  let unlock: Milestone | null = null;
  let saleInReservoir: { at: number; fishIds: string[]; gold: string; goldAfter: string } | null = null;
  let exitReason = 'COMPLETE';

  try {
    await player.dispatch({ type: 'START_FISHING' });
    for (;;) {
      const elapsed = performance.now() - started;
      const effective = Number(app.read.statistics().counts.fishingMs);
      const left = Math.min(timeLimits.naturalMs - clock.now, timeLimits.activeMs - effective);
      if (left <= 0 || Number(player.state.fishing.lastTerminalAttemptSeq) >= timeLimits.terminals ||
          elapsed >= timeLimits.wallMs) {
        exitReason = left <= 0 ? (clock.now >= timeLimits.naturalMs ? 'NATURAL_LIMIT' : 'ACTIVE_LIMIT')
          : elapsed >= timeLimits.wallMs ? 'WALL_LIMIT' : 'TERMINAL_LIMIT';
        break;
      }
      const beforeCount = observer.settlements.length;
      await player.tick(Math.min(stepMs, left, (milestones[windows.length] ?? timeLimits.naturalMs) - clock.now));
      const view = app.read.player();
      if (view.level !== '1' && firstLevelMs === null) {
        firstLevelMs = observer.settlements[beforeCount]?.at ?? clock.now;
      }
      if (Number(player.state.fishing.lastTerminalAttemptSeq) >= timeLimits.terminals ||
          performance.now() - started >= timeLimits.wallMs) {
        exitReason = Number(player.state.fishing.lastTerminalAttemptSeq) >= timeLimits.terminals ? 'TERMINAL_LIMIT' : 'WALL_LIMIT';
        break;
      }

      if (view.unspent !== '0') {
        await player.dispatch({ type: 'ALLOCATE', points: nextAllocation(view.unspent, view.allocated) });
      }
      const inventory = app.read.inventory();
      if (inventory.count !== previousCount) {
        const allowed = marketFish(app.read);
        if (allowed.length > 0) {
          const ids = allowed.map(({ id }) => id);
          const reservoirIds = ids.filter((id) => {
            const instance = player.state.fish[id];
            return instance && player.state.archives[instance.archiveId]?.cast.selection.regionId === reservoirId;
          });
          const reply = await player.dispatch({ type: 'SELL_FISH', fishIds: ids, confirmProtected: false });
          assert(BigInt(reply.goldDelta) > 0n);
          firstSaleMs ??= clock.now;
          if (reservoirIds.length > 0) {
            const soldFor = allowed.filter(({ id }) => reservoirIds.includes(id))
              .reduce((sum, fish) => sum + BigInt(fish.saleGold), 0n);
            saleInReservoir = { at: clock.now, fishIds: reservoirIds, gold: String(soldFor), goldAfter: app.read.player().gold };
          }
        }
        previousCount = app.read.inventory().count;
      }

      if (!purchase) {
        const offer = app.read.offers().find(({ id }) => id === purchaseId);
        if (offer?.eligible && offer.canAfford && !offer.owned) {
          const before = app.read.player();
          assert.equal(offer.price, '160');
          const reply = await player.dispatch({ type: 'BUY', offerId: purchaseId, quantity: '1' });
          assert.equal(reply.goldDelta, '-160');
          assert(app.read.inventory().rods.includes('rod.stream'));
          purchase = {
            at: clock.now, activeMs: Number(app.read.statistics().counts.fishingMs),
            level: before.level, before: before.gold, after: app.read.player().gold,
          };
          const selection = { ...app.read.fishing().selection, rodId: 'rod.stream' };
          assert(app.read.admission(selection).allowed);
          await player.dispatch({ type: 'CHANGE_SELECTION', selection });
          write({ kind: 'growth-checkpoint', after: 'first-purchase', state: player.state });
        }
      }

      if (purchase && !unlock) {
        const region = app.read.regions().find(({ id }) => id === reservoirId);
        const before = app.read.player();
        if (region?.eligible && !region.unlocked && BigInt(before.gold) >= BigInt(region.cost)) {
          assert(BigInt(before.level) >= 8n);
          assert.equal(region.cost, '600');
          const reply = await player.dispatch({ type: 'UNLOCK_REGION', regionId: reservoirId });
          assert.equal(reply.goldDelta, '-600');
          unlock = {
            at: clock.now, activeMs: Number(app.read.statistics().counts.fishingMs),
            level: before.level, before: before.gold, after: app.read.player().gold,
          };
          const selection = { ...app.read.fishing().selection, regionId: reservoirId, positionId: 'pos.r1' };
          assert(app.read.admission(selection).allowed);
          await player.dispatch({ type: 'CHANGE_REGION', regionId: reservoirId, selection });
          write({ kind: 'growth-checkpoint', after: 'reservoir-switch', state: player.state });
        }
      }

      if (clock.now === milestones[windows.length]) {
        const window = balances(player.state);
        windows.push(window);
        write({ kind: 'milestone', window });
      }
      if (saleInReservoir && purchase && unlock) break;
      if (app.read.fishing().phase === 'PAUSED' && previousCount === inventory.capacity && marketFish(app.read).length === 0) {
        exitReason = 'WAREHOUSE_NO_ELIGIBLE_SALE';
        break;
      }
    }
    assert(clock.now <= timeLimits.naturalMs);
    assert(Number(app.read.statistics().counts.fishingMs) <= timeLimits.activeMs);
    assert(Number(player.state.fishing.lastTerminalAttemptSeq) <= timeLimits.terminals);
    const firstSuccess = observer.settlements.find(({ outcome }) => outcome === 'SUCCESS');
    const firstCatchEntries = observer.ledger.filter(({ attemptId }) => firstSuccess && attemptId === firstSuccess.attemptId);
    const gains = observer.ledger.reduce<Record<string, bigint>>((total, item) => {
      total[item.reason] = (total[item.reason] ?? 0n) + BigInt(item.delta);
      return total;
    }, {});
    const saleCount = observer.ledger.filter(({ reason }) => reason === 'SALE').length;
    const opening = windows.find(({ cursor }) => cursor === openingMs) ?? null;
    const start = observer.settlements.filter(({ at }) => at <= openingMs);
    const summary = {
      status: saleInReservoir && purchase && unlock ? 'COMPLETE' : 'NOT_OBSERVED',
      mode: 'B', seed, exitReason, firstCatchMs: firstSuccess?.at ?? null, firstLevelMs, firstSaleMs,
      firstCatchEntries, purchase, unlock, saleInReservoir, saleCount, windows,
      opening,
      openingOutcomes: start.map(({ at, outcome, xp, activeElapsedMs, referenceBaitGold }) =>
        ({ at, outcome, xp, activeElapsedMs, referenceBaitGold })),
      goldDeltas: Object.fromEntries(Object.entries(gains).map(([event, sum]) => [event, String(sum)])),
      final: balances(player.state), elapsedMs: Math.round(performance.now() - started),
      reservoirWitnesses: saleInReservoir ? observer.settlements.filter(({ fishId }) =>
        fishId && saleInReservoir!.fishIds.includes(fishId)) : [],
    };
    write({ kind: 'end', summary });
    return summary;
  } catch (error) {
    write({ kind: 'anomaly', state: player.state });
    throw error;
  }
}
