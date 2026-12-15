import assert from 'node:assert/strict';
import { createGameApplication } from '@idle-fishing/game-application';
import type { ConfigVersionResolver } from '@idle-fishing/game-config';
import { initializeState } from '@idle-fishing/game-core/engine';
import { projectEnvironment } from '@idle-fishing/game-core/environment';
import { coreModels, nextLevelXp } from '@idle-fishing/game-core/models';
import type { Attempt, Command, GameState, ModelContext, Modifier, Selection } from '@idle-fishing/contracts';
import { unwrap } from './fixed.ts';
import { marketFish } from './opening.ts';
import { balances, MemorySave, observeEngine, positionLimits, SimIdentity, stepMs, userControls, VirtualClock } from './runtime.ts';
import type { Seed, WriteEvent } from './runtime.ts';

export const positionIds = ['pos.p1','pos.p2','pos.p3','pos.p4','pos.r1','pos.r2','pos.r3','pos.r4','pos.r5'];
const reservoirId = 'region.reservoir';
type WitnessOrigin = 'A_LEGAL_GROWTH_SNAPSHOT' | 'A_CONTROLLED_FUNDS_AND_LEVEL';

export async function scenarioPlayer(
  versions: ConfigVersionResolver, seed: Seed, write: WriteEvent, state: GameState,
) {
  const save = new MemorySave();
  unwrap(await save.beginEpoch(state.saveEpoch), 'begin controlled epoch');
  assert.equal((await save.commit(state, null)).kind, 'COMMITTED');
  const clock = new VirtualClock();
  clock.advance(state.cursorMs);
  const identity = new SimIdentity(seed, 's1.probe');
  const observer = observeEngine(write);
  const app = createGameApplication({
    versions, save, clock, identity, engine: observer.engine, storageDomain: 'ifp1.s1.probe', usage: 'SIMULATOR',
  });
  assert.equal(unwrap(await app.initialize(), 'scenario initialize').state, 'RUNNING');
  return { app, clock, observer, ...userControls(app, clock, write), get state() { return observer.state ?? state; } };
}

export function testState(versions: ConfigVersionResolver, seed: Seed) {
  const config = versions.current();
  const state = initializeState(config, { playerId: 's1.test.player', saveEpoch: 's1.test.epoch', rootSeed: seed, at: 0 });
  let amount = 0n;
  for (let level = 1; level < 10; ++level) amount += BigInt(nextLevelXp(String(level), config));
  const { levels, unspent, ...growth } = coreModels.grantXp(state, String(amount), config);
  assert.equal(levels, '9');
  return { ...state, ...growth, unspentPoints: unspent, gold: '20000' };
}

function orderedPairs(player: Awaited<ReturnType<typeof scenarioPlayer>>, regionId: string, positionId: string) {
  const read = player.app.read;
  const items = read.equipmentCatalog();
  const offers = read.offers();
  const cost = (id: string) => Number(offers.find(({ item }) => item.id === id)?.price ?? 0);
  const rods = items.filter(({ kind, owned, eligible, id }) =>
    kind === 'ROD' && owned && eligible && !['rod.sunk','rod.heritage'].includes(id));
  const lines = items.filter(({ kind, owned, eligible }) => kind === 'LINE' && owned && eligible);
  return rods.flatMap((rod) => lines.map((line) => ({
    selection: { regionId, positionId, rodId: rod.id, lineId: line.id, baitId: 'bait.free' },
    cost: cost(rod.id) + cost(line.id), rodCost: cost(rod.id), lineCost: cost(line.id),
    loads: { rodN: rod.capacityN, lineN: line.capacityN, lengthM: line.lengthM, maxCastM: rod.maxCastM, maxDepthM: rod.maxDepthM },
  }))).sort((a, b) => a.cost - b.cost || a.selection.rodId.localeCompare(b.selection.rodId, 'en') ||
    a.selection.lineId.localeCompare(b.selection.lineId, 'en'));
}

async function buyGear(player: Awaited<ReturnType<typeof scenarioPlayer>>, region: string) {
  for (const offer of player.app.read.offers()) {
    if (offer.eligible && !offer.owned && ['ROD','LINE'].includes(offer.item.kind) &&
        !['rod.sunk','rod.heritage'].includes(offer.item.id)) {
      assert(offer.canAfford);
      await player.dispatch({ type: 'BUY', offerId: offer.id, quantity: '1' });
    }
  }
  if (region === reservoirId) await player.dispatch({ type: 'UNLOCK_REGION', regionId: reservoirId });
}

function biteContext(state: Readonly<GameState>, attempt: Attempt, versions: ConfigVersionResolver): ModelContext {
  const config = versions.current();
  const actual = attempt.fish?.environment;
  if (actual) {
    const modifiers = [...actual.activeEvents].sort().flatMap((id) => {
      const event = config.events[id];
      assert(event.category === 'ENVIRONMENT');
      return structuredClone(event.modifiers) as Modifier[];
    });
    return { config, environment: actual, regionModifiers: modifiers };
  }
  const projected = projectEnvironment(config, state, attempt.cast.selection.regionId);
  return { config, environment: projected.snapshot, regionModifiers: projected.modifiers.map(({ modifier }) => modifier) };
}

export async function examinePosition(
  versions: ConfigVersionResolver, seed: Seed, positionId: string, write: WriteEvent, growth?: GameState,
) {
  const started = performance.now();
  const config = versions.current();
  const position = config.positions[positionId];
  let origin: WitnessOrigin = 'A_CONTROLLED_FUNDS_AND_LEVEL';
  let player = growth ? await scenarioPlayer(versions, seed, write, growth) : undefined;
  let pair = player && orderedPairs(player, position.regionId, positionId)
    .find(({ selection }) => player!.app.read.admission(selection).allowed);
  if (player && pair) {
    origin = 'A_LEGAL_GROWTH_SNAPSHOT';
  } else {
    player = await scenarioPlayer(versions, seed, write, testState(versions, seed));
    await buyGear(player, position.regionId);
    pair = orderedPairs(player, position.regionId, positionId)
      .find(({ selection }) => player!.app.read.admission(selection).allowed);
  }
  const { app, clock, observer } = player;
  const probe = player;
  assert(pair, 'No eligible ordinary owned pair for ' + positionId);
  assert.equal(clock.now, player.state.cursorMs);
  if (app.read.fishing().enabled) await player.dispatch({ type: 'STOP_FISHING' });
  const { selection } = pair;
  const admission = app.read.admission(selection);
  assert(admission.allowed);
  const from = app.read.fishing().selection;
  if (from.regionId !== selection.regionId) {
    await player.dispatch({ type: 'CHANGE_REGION', regionId: selection.regionId, selection });
  } else if (from.positionId !== selection.positionId || from.rodId !== selection.rodId ||
      from.lineId !== selection.lineId || from.baitId !== selection.baitId) {
    await player.dispatch({ type: 'CHANGE_SELECTION', selection });
  }
  assert.deepEqual(app.read.fishing().selection, selection);
  const source = {
    positionId, seed, origin, geometry: { distanceM: position.distanceM, depthM: position.depthM }, pair,
    selectedGearOffers: Object.values(config.offers).filter(({ item }) => [selection.rodId, selection.lineId].includes(item.id)),
    admission, before: balances(player.state),
  };
  write({ kind: 'position-setup', ...source });

  const at = clock.now;
  const previousAttempts = Number(app.read.statistics().counts.attempts);
  const baselineBait = app.read.inventory().baitStock;
  await player.dispatch({ type: 'START_FISHING' });
  const handled = new Set<string>();
  const plans: { attemptId: string; fish: NonNullable<Attempt['fish']>; physicalPass: boolean; probability: number }[] = [];
  let sell: { fishId: string; gold: string; at: number; attemptId: string; xp: string } | null = null;
  let structural: object | null = null;
  let recordExcluded: boolean | undefined;
  try {
    while (clock.now - at < positionLimits.naturalMs && performance.now() - started < positionLimits.wallMs) {
      if (Number(app.read.statistics().counts.attempts) - previousAttempts >= positionLimits.attempts &&
          !player.state.fishing.attempt) break;
      await player.tick(Math.min(stepMs, positionLimits.naturalMs - (clock.now - at)));
      const attempt = player.state.fishing.attempt;
      if (attempt?.fish && attempt.fight && !handled.has(attempt.id)) {
        handled.add(attempt.id);
        const context = biteContext(player.state, attempt, versions);
        const distribution = coreModels.distribution(attempt.cast, context, player.state);
        const fish = attempt.fish;
        const candidate = distribution.candidates.find(({ populationId }) => populationId === fish.populationId);
        assert(candidate && candidate.weight > 0 && candidate.probability > 0);
        const grade = candidate.grades.find(({ grade }) => grade === fish.grade);
        const color = candidate.colors.find(({ id }) => id === fish.colorId);
        assert(grade && grade.weight > 0 && color && color.probability > 0);
        const plan = {
          attemptId: attempt.id, fish, physicalPass: attempt.fight.physicalPass, probability: attempt.fight.successProbability,
        };
        plans.push(plan);
        if (positionId === 'pos.r5') {
          const qingyu = distribution.candidates.find(({ speciesId }) => speciesId === 'sp.qingyu');
          if (qingyu) {
            assert.equal(config.populations[qingyu.populationId].gradeMultipliers.RECORD, 0);
            assert(!qingyu.grades.some(({ grade, weight }) => grade === 'RECORD' && weight > 0));
            assert(!(fish.speciesId === 'sp.qingyu' && fish.grade === 'RECORD'));
            recordExcluded = true;
          }
        }
        const witness = {
          plan, cast: attempt.cast, distribution, selectedCandidate: candidate, grade, color,
          combat: coreModels.combat(fish, config), fight: attempt.fight,
        };
        write({ kind: 'locked-fight', ...witness });
        if (plan.physicalPass && plan.probability > 0 && fish.colorId === 'normal') structural ??= witness;
      }
      const successful = observer.settlements.filter(({ outcome, fishId, attemptId }) =>
        outcome === 'SUCCESS' && fishId && plans.some((plan) => plan.attemptId === attemptId &&
          plan.physicalPass && plan.probability > 0 && plan.fish.colorId === 'normal'));
      const saleable = successful.length > 0 ? marketFish(app.read) : [];
      const hit = successful.find(({ fishId }) => saleable.some(({ id }) => id === fishId));
      if (hit?.fishId) {
        const reply = await player.dispatch({ type: 'SELL_FISH', fishIds: [hit.fishId], confirmProtected: false });
        assert(BigInt(reply.goldDelta) > 0n);
        sell = { fishId: hit.fishId, gold: reply.goldDelta, at: clock.now, attemptId: hit.attemptId, xp: hit.xp };
        break;
      }
    }
    const attempts = Number(app.read.statistics().counts.attempts) - previousAttempts;
    assert(attempts <= positionLimits.attempts, 'attempt budget exceeded');
    assert.deepEqual(app.read.inventory().baitStock, baselineBait);
    const summary = {
      ...source, attempts, naturalMs: clock.now - at, wallMs: Math.round(performance.now() - started),
      status: sell && (positionId !== 'pos.r5' || recordExcluded) ? 'NATURAL_SUCCESS'
        : structural ? 'STRUCTURAL_WITNESS / NATURAL_NOT_OBSERVED' : 'NOT_OBSERVED',
      sell, recordExcluded, plans, settlements: observer.settlements,
    };
    write({ kind: 'position-result', summary });
    return summary;
  } catch (error) {
    write({ kind: 'position-anomaly', positionId, state: probe.state });
    throw error;
  }
}

export async function geometryContrast(versions: ConfigVersionResolver, seed: Seed, write: WriteEvent) {
  const player = await scenarioPlayer(versions, seed, write, testState(versions, seed));
  const { app } = player;
  const baseline = app.read.fishing().selection;
  const checkRejected = async (selection: Selection, expected: string) => {
    const inventory = app.read.inventory();
    const gold = app.read.player().gold;
    const meta = app.read.commandMetadata();
    const command: Command = { type: 'CHANGE_SELECTION', selection };
    const envelope = { seq: meta.nextSeq, expectedRevision: meta.revision, command };
    const before = app.read.fishing().selection;
    const admission = app.read.admission(selection);
    assert(admission.reasons.includes(expected as (typeof admission.reasons)[number]));
    const reply = await app.dispatch(envelope);
    assert(!reply.ok);
    assert.equal(reply.error.code, expected);
    assert.deepEqual(app.read.fishing().selection, before);
    assert.deepEqual(app.read.inventory().baitStock, inventory.baitStock);
    assert.equal(app.read.player().gold, gold);
    write({ kind: 'rejected-selection', admission, envelope, reply, selectionStayed: before, goldStayed: gold, baitStayed: inventory.baitStock });
  };
  await checkRejected({ ...baseline, positionId: 'pos.p3' }, 'CAST_TOO_FAR');
  await player.dispatch({ type: 'BUY', offerId: 'offer.rod.stream', quantity: '1' });
  await player.dispatch({ type: 'BUY', offerId: 'offer.line.stretch', quantity: '1' });
  await player.dispatch({ type: 'BUY', offerId: 'offer.bait.worm', quantity: '1' });
  const short = { ...baseline, positionId: 'pos.p3', rodId: 'rod.stream', baitId: 'bait.worm' };
  assert.deepEqual(app.read.admission(short).reasons, ['LINE_TOO_SHORT']);
  await checkRejected(short, 'LINE_TOO_SHORT');
  const long = { ...short, lineId: 'line.stretch' };
  const admission = app.read.admission(long);
  assert(admission.allowed);
  const reply = await player.dispatch({ type: 'CHANGE_SELECTION', selection: long });
  write({ kind: 'accepted-selection', admission, reply, selection: app.read.fishing().selection });
}

