import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Command, CommitResult, Result } from '@idle-fishing/contracts';
import { base64urlDecode, base64urlEncode, createReadApi } from '../../../packages/game-application/src/index.ts';
import { pauseFishing } from '../../../packages/game-core/src/engine/index.ts';
import {
  appHarness, commandConfig, expectCommand, fightingState, freshState, installFish,
  runCommand, selectionFor, unwrap, type AppHarness,
} from './fixtures.ts';

function code(result: Result<unknown>, expected: string) {
  assert.equal(result.ok, false, JSON.stringify(result));
  if (!result.ok) assert.equal(result.error.code, expected);
}

async function ready() {
  const h = appHarness(commandConfig());
  unwrap(await h.app.initialize());
  return h;
}

function submit(h: AppHarness, command: Command) {
  const { nextSeq, revision } = h.app.read.commandMetadata();
  return h.app.dispatch({ seq: nextSeq, expectedRevision: revision, command });
}

function holdCommit(h: AppHarness) {
  const commit = h.save.commit.bind(h.save);
  let entered!: () => void;
  let release!: (failure?: CommitResult) => void;
  const waiting = new Promise<void>((resolve) => { entered = resolve; });
  const gate = new Promise<CommitResult | undefined>((resolve) => { release = resolve; });
  h.save.commit = async (candidate, expected) => {
    h.save.commit = commit;
    entered();
    return await gate ?? await commit(candidate, expected);
  };
  return { waiting, release };
}

test('TA-01 a pending or uncertain player commit cannot publish balances, ownership or command metadata', async () => {
  const h = await ready();
  const before = {
    player: h.app.read.player(),
    metadata: h.app.read.commandMetadata(),
    inventory: h.app.read.inventory(),
  };
  const hold = holdCommit(h);
  const pending = submit(h, { type: 'BUY', offerId: 'offer.rod.plus', quantity: '1' });
  await hold.waiting;
  const whilePending = {
    player: h.app.read.player(),
    metadata: h.app.read.commandMetadata(),
    inventory: h.app.read.inventory(),
  };
  hold.release({ kind: 'UNCERTAIN', detail: 'test pending slot' });
  code(await pending, 'SAVE_UNCERTAIN');
  assert.deepEqual(whilePending, before);
  assert.deepEqual(h.app.read.player(), before.player);
  assert.deepEqual(h.app.read.inventory(), before.inventory);
  assert.deepEqual(h.app.read.commandMetadata(), before.metadata);
  assert.equal(h.app.read.persistence().status, 'FROZEN');
});

test('TA-02 a real first-catch checkpoint exposes no fish or XP before commit confirmation', async () => {
  const h = await ready();
  unwrap(await submit(h, { type: 'START_FISHING' }));
  const before = h.app.read.player();
  const stats = h.app.read.statistics();
  const hold = holdCommit(h);
  h.clock.advance(2100);
  const pending = h.app.tick();
  await hold.waiting;
  const whilePending = unwrap(h.app.read.fish({ limit: 10, sort: 'TIME_DESC' }));
  const player = h.app.read.player();
  hold.release();
  unwrap(await pending);
  assert.equal(whilePending.total, 0);
  assert.deepEqual(player, before);
  assert.equal(h.app.read.statistics().counts.successes, '1');
  assert.equal(stats.counts.successes, '0');
  assert.equal(h.save.committed?.state.stats.counts.successes, '1');
});

test('TA-03 a queued command uses its validated input snapshot even if the caller changes the envelope', async () => {
  const h = await ready();
  const hold = holdCommit(h);
  const first = submit(h, { type: 'START_FISHING' });
  await hold.waiting;
  const envelope = {
    seq: '2', expectedRevision: '1',
    command: { type: 'BUY' as const, offerId: 'offer.bait', quantity: '1' },
  };
  const queued = h.app.dispatch(envelope);
  envelope.command.quantity = '2';
  hold.release();
  unwrap(await first);
  assert.equal(unwrap(await queued).goldDelta, '-10');
  assert.equal(h.app.read.player().gold, '90');
  assert.equal(h.save.committed?.state.baitStock['bait.consumable'], '1');
});

test('TA-04 a backwards resume clock cannot commit an offline target below the session start', async () => {
  const h = await ready();
  unwrap(await h.app.onHide());
  const revision = h.app.read.commandMetadata().revision;
  const commits = h.save.commitCount;
  h.clock.jumpWall(-1);
  code(await h.app.onShow(), 'CLOCK_ERROR');
  assert.equal(h.save.commitCount, commits);
  assert.equal(h.app.read.commandMetadata().runState, 'BACKGROUND');
  assert.equal(h.app.read.commandMetadata().revision, revision);
  assert.equal(h.save.committed?.state.offline?.target, undefined);
});

test('TA-05 an undisclosed region or special rod matches an unknown id in direct read probes', () => {
  const cfg = commandConfig((raw) => { raw.regions['region.river'].hidden = true; });
  const state = freshState(cfg);
  const read = createReadApi({
    state: () => state, config: () => cfg, runState: () => 'RUNNING',
    persistence: () => ({ status: 'READY', identity: { generation: '1', epoch: state.saveEpoch }, revision: '1' }),
    nextSeq: () => '1',
  });
  const hiddenRegion = read.encyclopedia({ limit: 10, regionId: 'region.river' });
  const unknownRegion = read.encyclopedia({ limit: 10, regionId: 'region.unknown' });
  code(hiddenRegion, 'NOT_FOUND');
  assert.deepEqual(hiddenRegion, unknownRegion);
  assert.ok(cfg.rods['rod.special'].isSpecial);
  const selection = selectionFor(cfg);
  assert.deepEqual(read.admission({ ...selection, rodId: 'rod.special' }),
    read.admission({ ...selection, rodId: 'rod.unknown' }));
});

test('TA-06 cursors reject additional or nonmatching sort-key fields', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  for (const id of ['fish.a', 'fish.b']) installFish(state, cfg, { id, weightG: 100, catchAt: state.cursorMs });
  const read = createReadApi({
    state: () => state, config: () => cfg, runState: () => 'RUNNING',
    persistence: () => ({ status: 'READY', identity: { generation: '1', epoch: state.saveEpoch }, revision: '1' }),
    nextSeq: () => '1',
  });
  const request = { limit: 1, sort: 'TIME_DESC' } as const;
  const first = unwrap(read.fish(request));
  const cursor = JSON.parse(base64urlDecode(first.nextCursor!));
  for (const key of [{ ...cursor.k, extra: true }, { ...cursor.k, t: 1 }]) {
    code(read.fish({ ...request, cursor: base64urlEncode(JSON.stringify({ ...cursor, k: key })) }), 'INVALID_ARGUMENT');
  }
  assert.deepEqual(unwrap(read.fish({ ...request, cursor: first.nextCursor! })).items.map(({ id }) => id), ['fish.b']);
});

test('TA-07 batch sale qualifies a gold achievement at the actual intermediate wallet event', () => {
  const cfg = commandConfig((raw) => {
    raw.species['species.carp'].price = { baseGold: '100', referenceG: 100, weightExponent: 0 };
    raw.rewards['reward.intermediate'] = { id: 'reward.intermediate', items: [{ type: 'GOLD', amount: '25' }] };
    raw.achievements['achievement.intermediate'] = {
      id: 'achievement.intermediate', nameKey: 'name.achievement.intermediate', visibility: 'NORMAL',
      condition: { type: 'STAT', key: 'goldIn', cmp: 'EQ', value: '100' },
      rewardId: 'reward.intermediate',
    };
  });
  const state = freshState(cfg);
  for (const id of ['fish.a', 'fish.b']) installFish(state, cfg, { id, weightG: 100, catchAt: state.cursorMs });
  const { state: sold, reply } = expectCommand(state, cfg, {
    type: 'SELL_FISH', fishIds: ['fish.b', 'fish.a'], confirmProtected: false,
  });
  assert.deepEqual(sold.achievements, ['achievement.intermediate']);
  assert.deepEqual(sold.ledger.map(({ delta }) => delta), ['100', '100', '25']);
  assert.equal(reply.goldDelta, '225');
  assert.deepEqual(sold.rng, state.rng);
});

test('TA-08 changing gear cannot bypass a storage or clock pause on the active attempt', () => {
  const cfg = commandConfig();
  const fighting = fightingState(cfg);
  const command = { type: 'CHANGE_SELECTION', selection: selectionFor(cfg, 'bait.consumable') } as const;
  for (const reason of ['STORAGE_ERROR', 'CLOCK_ERROR'] as const) {
    const paused = pauseFishing(fighting, reason);
    const before = structuredClone(paused);
    code(runCommand(paused, cfg, command), reason === 'CLOCK_ERROR' ? 'CLOCK_ERROR' : 'LOCKED');
    assert.deepEqual(paused, before);
  }
});


test('TA-09 a rejected command keeps a confirmed same-call catch and publishes its advancement income once', async () => {
  const h = await ready();
  const policy = h.app.read.policies();
  policy.sell = [{ id: 'sell.carp', enabled: true, predicate: { type: 'SPECIES', ids: ['species.carp'] } }];
  unwrap(await submit(h, { type: 'SET_POLICIES', policies: policy }));
  unwrap(await submit(h, { type: 'START_FISHING' }));
  const before = h.app.read.player().gold;
  h.clock.advance(2100);
  const meta = h.app.read.commandMetadata();
  const envelope = {
    seq: meta.nextSeq, expectedRevision: meta.revision,
    command: { type: 'BUY' as const, offerId: 'offer.unknown', quantity: '1' },
  };
  const rejected = await h.app.dispatch(envelope);
  code(rejected, 'NOT_FOUND');
  assert.equal(h.app.read.statistics().counts.successes, '1');
  assert.ok(BigInt(h.app.read.player().gold) > BigInt(before));
  const saved = h.save.committed!;
  const gold = h.app.read.player().gold;
  assert.deepEqual(await h.app.dispatch(envelope), rejected);
  assert.equal(h.save.committed, saved);
  assert.equal(h.app.read.player().gold, gold);
});

test('TA-10 uncertain deletion blocks writes and leaves the last confirmed state visible', async () => {
  const h = await ready();
  const challenge = unwrap(await h.app.requestDelete());
  h.save.clearResult = { ok: false, error: { code: 'SAVE_UNCERTAIN', retryable: false } };
  code(await h.app.confirmDelete(challenge.token), 'SAVE_UNCERTAIN');
  assert.equal(h.app.read.persistence().status, 'FROZEN');
  const writes = h.save.commitCount;
  code(await submit(h, { type: 'START_FISHING' }), 'SAVE_UNCERTAIN');
  assert.equal(h.save.commitCount, writes);
  assert.equal(h.app.read.fishing().enabled, false);
});

test('TA-11 stale delete observations cannot be used to sign a fresh challenge', async () => {
  const h = await ready();
  const persistence = h.app.read.persistence();
  assert.equal(persistence.status, 'READY');
  if (persistence.status !== 'READY') return;
  h.evidence.observe = async () => ({
    ok: true, data: { identity: persistence.identity, revision: '999', evidenceHash: '0'.repeat(64) },
  });
  code(await h.app.requestDelete(), 'CONFIRM_REQUIRED');
  assert.equal(h.save.calls.includes('clear'), false);
});

test('TA-12 player policy references do not distinguish an undisclosed species from an unknown id', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  function setPolicy(id: string) {
    return runCommand(state, cfg, {
      type: 'SET_POLICIES',
      policies: {
        ...state.fishing.policies,
        retain: [{ id: 'retain.fish', enabled: true, predicate: { type: 'SPECIES', ids: [id] } }],
      },
    });
  }
  const hidden = setPolicy('species.hidden');
  code(hidden, 'NOT_FOUND');
  assert.deepEqual(hidden, setPolicy('species.unknown'));
  assert.ok(setPolicy('species.carp').ok);
});



test('TA-13 at the exact preparation boundary a player command runs before the next cast starts', async () => {
  const h = await ready();
  unwrap(await submit(h, { type: 'START_FISHING' }));
  h.clock.advance(2300);
  const reply = unwrap(await submit(h, { type: 'BUY', offerId: 'offer.bait', quantity: '1' }));
  const final = h.save.committed!.state;
  assert.equal(final.stats.counts.successes, '1');
  assert.equal(final.ledger[final.ledger.length - 1]?.reason, 'BAIT_BUY');
  assert.equal(final.fishing.attempt?.seq, '2');
  assert.equal(final.fishing.attempt?.cast.startedAt, final.cursorMs);
  assert.equal(reply.goldDelta, '-10');
});

test('TA-14 release initialization rejects an experimental resolver before invoking storage', async () => {
  const h = appHarness(commandConfig());
  const experimental = { ...h.cfg, experiment: true };
  h.versions.current = () => experimental;
  code(await h.app.initialize(), 'CONFIG_INVALID');
  assert.deepEqual(h.save.calls, []);
  code(await submit(h, { type: 'START_FISHING' }), 'NOT_RUNNING');
});



test('TA-15 command reward overflow never publishes, commits or consumes a command sequence', async () => {
  const cfg = commandConfig((raw) => {
    raw.growth.maxLevelUpsPerTransaction = 1;
    raw.rewards['reward.xp30'] = { id: 'reward.xp30', items: [{ type: 'XP', amount: '30' }] };
    raw.achievements['achievement.owned'] = {
      id: 'achievement.owned', nameKey: 'name.achievement.owned', visibility: 'NORMAL',
      condition: { type: 'EQUIPMENT_OWNED', id: 'rod.plus' }, rewardId: 'reward.xp30',
    };
    raw.achievements['achievement.spend'] = {
      id: 'achievement.spend', nameKey: 'name.achievement.spend', visibility: 'NORMAL',
      condition: { type: 'STAT', key: 'goldOut', cmp: 'GTE', value: '80' }, rewardId: 'reward.xp30',
    };
  });
  const h = appHarness(cfg);
  unwrap(await h.app.initialize());
  const confirmed = h.save.committed;
  const metadata = h.app.read.commandMetadata();
  code(await submit(h, { type: 'BUY', offerId: 'offer.rod.plus', quantity: '1' }), 'NUMERIC_LIMIT');
  assert.equal(h.save.committed, confirmed);
  assert.deepEqual(h.app.read.commandMetadata(), metadata);
  assert.equal(h.app.read.player().gold, '100');
  assert.equal(h.app.read.inventory().rods.includes('rod.plus'), false);
});
