import assert from 'node:assert/strict';
import { createReadStream } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { createProductionFishingEngine } from '@idle-fishing/game-core/engine';
import { projectEnvironment } from '@idle-fishing/game-core/environment';
import { coreModels } from '@idle-fishing/game-core/models';
import type {
  AttemptSettlement, CommandEnvelope, Distribution, GoldEntry, Selection, VersionResolver,
} from '@idle-fishing/contracts';
import type { ConfigVersionResolver } from '@idle-fishing/game-config';
import { sha256, traceRoot, unwrap } from './fixed.ts';
import { marketFish } from './opening.ts';
import { scenarioPlayer, testState } from './positions.ts';
import { balances, newMemoryPlayer } from './runtime.ts';
import type { Seed, WriteEvent } from './runtime.ts';
import { until } from './save-scenarios.ts';

type Assets = ReturnType<typeof balances>;
type TraceRow = {
  kind: string;
  scenario?: string;
  before?: Assets;
  after?: Assets;
  entries?: GoldEntry[];
  settlements?: AttemptSettlement[];
  distribution?: Distribution;
};
type Track = {
  entries: Set<string>;
  terminals: Set<string>;
  fish: Set<string>;
  firstCatchRewards: number;
  cancels: number;
  revisions: number;
};

const isNat = (value: string) => /^(?:0|[1-9]\d*)$/.test(value);
const firstClaim = '["achievement","ach.first.catch"]';

async function inspectTrace(path: string, limit: bigint) {
  const actual = createInterface({ input: createReadStream(join(traceRoot, path)), crlfDelay: Infinity });
  const groups = new Map<string, Track>();
  const physical: AttemptSettlement[] = [];
  let zeroRecord = false;
  for await (const line of actual) {
    const row = JSON.parse(line) as TraceRow;
    if (row.kind === 'locked-fight' && row.distribution?.candidates.some(
      ({ speciesId, grades }) => speciesId === 'sp.qingyu' && !grades.some(({ grade, weight }) => grade === 'RECORD' && weight > 0),
    )) zeroRecord = true;
    if (!['advance', 'command-state'].includes(row.kind) || !row.before || !row.after) continue;
    const { before, after } = row;
    const label = row.scenario ?? 'sample';
    const tracked = groups.get(label) ?? {
      entries: new Set<string>(), terminals: new Set<string>(), fish: new Set<string>(),
      firstCatchRewards: 0, cancels: 0, revisions: 0,
    };
    groups.set(label, tracked);
    tracked.revisions += 1;
    assert(isNat(after.gold) && isNat(after.xp));
    for (const stock of Object.values(after.baitStock)) assert(isNat(stock) && BigInt(stock) <= limit);
    const allocated = Object.values(after.allocated).reduce((sum, item) => {
      assert(isNat(item));
      return sum + BigInt(item);
    }, 0n);
    assert.equal(allocated + BigInt(after.unspent), BigInt(after.pointsGranted), path + ' unspent points');
    assert.equal(new Set(after.claims).size, after.claims.length);
    assert(before.claims.every((claim) => after.claims.includes(claim)));
    const entries = row.entries ?? [];
    let gold = BigInt(before.gold);
    for (const entry of entries) {
      assert(!tracked.entries.has(entry.id), path + ' duplicated ledger id');
      tracked.entries.add(entry.id);
      gold += BigInt(entry.delta);
      assert.equal(gold, BigInt(entry.balanceAfter));
      assert(gold >= 0n);
    }
    assert.equal(gold, BigInt(after.gold), path + ' ledger close at ' + after.cursor);
    if (!before.claims.includes(firstClaim) && after.claims.includes(firstClaim)) {
      assert.equal(entries.filter(({ reason, delta }) => reason === 'ACHIEVEMENT' && delta === '5').length, 1);
      tracked.firstCatchRewards += 1;
      assert.equal(tracked.firstCatchRewards, 1);
    }
    const settlements = row.settlements ?? [];
    let xp = BigInt(before.xp);
    for (const terminal of settlements) {
      assert(!tracked.terminals.has(terminal.attemptId), path + ' duplicated terminal');
      tracked.terminals.add(terminal.attemptId);
      if (terminal.fishId) {
        assert(!tracked.fish.has(terminal.fishId), path + ' duplicated fish');
        tracked.fish.add(terminal.fishId);
      }
      if (terminal.failure === 'LINE_PHYSICAL' || terminal.failure === 'ROD_PHYSICAL') {
        assert.equal(terminal.xp, '0');
        assert.equal(terminal.goldDelta, '0');
        physical.push(terminal);
      }
      xp += BigInt(terminal.xp);
    }
    assert.equal(xp, BigInt(after.xp), path + ' XP close at ' + after.cursor);
    const cancelled = BigInt(after.counts.cancelled) - BigInt(before.counts.cancelled);
    assert.equal(BigInt(after.terminal) - BigInt(before.terminal), BigInt(settlements.length) + cancelled,
      path + ' terminal watermark at ' + after.cursor);
    tracked.cancels += Number(cancelled);
  }
  return {
    path, physical, zeroRecord,
    groups: [...groups].map(([label, { entries, terminals, fish, firstCatchRewards, cancels, revisions }]) => ({
      label, ledgerEntries: entries.size, terminals: terminals.size, fishIds: fish.size, firstCatchRewards, cancels, revisions,
    })),
  };
}

async function replay(versions: VersionResolver, seed: Seed, write: WriteEvent) {
  const player = await newMemoryPlayer(versions, seed, 'ifp1.s1.replay', write);
  const { app, observer } = player;
  await player.dispatch({ type: 'START_FISHING' });
  await until(player, () => marketFish(app.read).length > 0, 120_000, 'replay adjacent capture');
  const hit = observer.settlements.find(({ outcome }) => outcome === 'SUCCESS');
  assert(hit?.fishId);
  const before = sha256(JSON.stringify(player.state));
  const settled = createProductionFishingEngine().settleAttempt(player.state, hit.attemptId, versions);
  assert(!settled.ok);
  assert.equal(settled.error.code, 'STALE_COMMAND');
  assert.equal(sha256(JSON.stringify(player.state)), before);
  write({ kind: 'terminal-replay', hit, result: settled, identical: before });
  const meta = app.read.commandMetadata();
  const envelope: CommandEnvelope = {
    seq: meta.nextSeq, expectedRevision: meta.revision,
    command: { type: 'SELL_FISH', fishIds: [hit.fishId], confirmProtected: false },
  };
  const first = unwrap(await app.dispatch(envelope), 'original sale');
  assert(BigInt(first.goldDelta) > 0n);
  const soldState = sha256(JSON.stringify(player.state));
  const second = unwrap(await app.dispatch(envelope), 'command replay');
  assert.deepEqual(second, first);
  assert.equal(sha256(JSON.stringify(player.state)), soldState);
  const conflicting = await app.dispatch({ ...envelope, command: { type: 'STOP_FISHING' } });
  assert(!conflicting.ok);
  assert.equal(conflicting.error.code, 'COMMAND_CONFLICT');
  assert.equal(sha256(JSON.stringify(player.state)), soldState);
  write({ kind: 'command-replay', envelope, first, second, conflicting, identical: soldState });
  await until(player, () => player.state.fishing.attempt !== undefined, 60_000, 'actual cancellable cast');
  const beforeCancel = balances(player.state);
  await player.dispatch({ type: 'STOP_FISHING' });
  const afterCancel = balances(player.state);
  assert.equal(BigInt(afterCancel.counts.cancelled), BigInt(beforeCancel.counts.cancelled) + 1n);
  assert.equal(afterCancel.xp, beforeCancel.xp);
  assert.equal(afterCancel.gold, beforeCancel.gold);
  write({ kind: 'cancel-zero-xp', beforeCancel, afterCancel });
  return { beforeCancel, afterCancel, terminalError: settled.error.code, replay: first, commandConflict: conflicting.error.code };
}

async function zeroCandidates(versions: ConfigVersionResolver, seed: Seed, write: WriteEvent) {
  const config = versions.current();
  const player = await scenarioPlayer(versions, seed, write, testState(versions, seed));
  for (const id of ['offer.rod.surf','offer.line.carbon','offer.bait.shrimp']) {
    await player.dispatch({ type: 'BUY', offerId: id, quantity: '1' });
  }
  await player.dispatch({ type: 'UNLOCK_REGION', regionId: 'region.reservoir' });
  const free: Selection = {
    regionId: 'region.reservoir', positionId: 'pos.r5', rodId: 'rod.surf', lineId: 'line.carbon', baitId: 'bait.free',
  };
  await player.dispatch({ type: 'CHANGE_REGION', regionId: free.regionId, selection: free });
  async function castDistribution() {
    await player.dispatch({ type: 'START_FISHING' });
    const attempt = player.state.fishing.attempt;
    assert(attempt);
    const projection = projectEnvironment(config, player.state, free.regionId);
    const distribution = coreModels.distribution(attempt.cast, {
      config, environment: projection.snapshot, regionModifiers: projection.modifiers.map(({ modifier }) => modifier),
    }, player.state);
    await player.dispatch({ type: 'STOP_FISHING' });
    return { cast: attempt.cast, distribution };
  }
  const freeCast = await castDistribution();
  assert.equal(config.baits['bait.free'].speciesPreference.bySpecies['sp.guiyu'], 0);
  assert(!freeCast.distribution.candidates.some(({ speciesId, weight }) => speciesId === 'sp.guiyu' && weight > 0));
  const qingyu = freeCast.distribution.candidates.find(({ speciesId }) => speciesId === 'sp.qingyu');
  assert(qingyu && qingyu.weight > 0);
  assert(!qingyu.grades.some(({ grade, weight }) => grade === 'RECORD' && weight > 0));
  await player.dispatch({ type: 'CHANGE_SELECTION', selection: { ...free, baitId: 'bait.shrimp' } });
  const shrimp = await castDistribution();
  const adjacent = shrimp.distribution.candidates.find(({ speciesId }) => speciesId === 'sp.guiyu');
  assert(adjacent && adjacent.probability > 0 && adjacent.weight > 0);
  const result = { mode: 'A_CONTROLLED_FUNDS_AND_LEVEL', zeroSpecies: 'sp.guiyu', zeroGrade: 'sp.qingyu:RECORD', freeCast, shrimp, adjacent };
  write({ kind: 'zero-weight-contrast', result });
  return result;
}

export async function invariantSuite(versions: ConfigVersionResolver, seed: Seed, write: WriteEvent) {
  const limit = BigInt(versions.current().inventory.baitStockLimit);
  const paths = ['k1-m01/seed89-a.jsonl', 'k2-growth-89/trace.jsonl', 'k2-growth-1/trace.jsonl',
    'k3-m05-89-r1/trace.jsonl', 'k3-m06-89/trace.jsonl',
    ...['p1','p2','p3','p4','r1','r2','r3','r4','r5'].map((id) => 'k2-positions-89-r1/pos.' + id + '.jsonl')];
  const past = [];
  for (const path of paths) {
    const checked = await inspectTrace(path, limit);
    past.push(checked);
    write({ kind: 'trace-invariants', checked });
  }
  assert(past.flatMap(({ physical }) => physical).length > 0);
  assert(past.some(({ zeroRecord, path }) => zeroRecord && path.endsWith('pos.r5.jsonl')));
  return { status: 'M07_PASS', past, replay: await replay(versions, seed, write), zero: await zeroCandidates(versions, seed, write) };
}

