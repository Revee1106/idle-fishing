/**
 * BE-009-R6-02: compatibility authorization for pending recovery. A D04
 * compatibility checkpoint is authorized only as the exact deterministic
 * adjustment of the previous physical payload; no other ledger or state change
 * may ride on a legacy marker. Normal pending transactions keep the full
 * adjacent-transaction rules.
 */
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { ConfigSnapshot, FilePort, GameState } from '@idle-fishing/contracts';
import { ThreeSlotSaveRepository } from '../../../packages/game-application/src/index.ts';
import {
  generationPath, historyPath, makeEnvelope, slots, transactionPath, writeMetadata, writeReadBack,
} from '../../../packages/game-application/src/save-format.ts';
import { validateSaveState, validateSaveStateCompat, validateSaveTransition } from '../../../packages/game-application/src/save-validation.ts';
import { canonicalStringify } from '../../../packages/game-config/src/index.ts';
import { initializeState } from '../../../packages/game-core/src/engine/index.ts';
import { recordGold } from '../../../packages/game-core/src/engine/gold.ts';
import { commandConfig, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from './node-store.ts';

const domain = 'r6-compat-authorization';
const epoch = 'r6.compat';
const owner = { isDestroyed: () => false };
const recovery = { owner, mode: 'STANDARD' } as const;

function config(limit: number): ConfigSnapshot {
  return commandConfig(raw => { raw.inventory.maxLedgerEntries = limit; });
}

function fresh(cfg: ConfigSnapshot, nextSeq?: string): GameState {
  const state = initializeState(cfg, { playerId: 'r6', saveEpoch: epoch, rootSeed: 42, at: cfg.world.anchorRealMs });
  if (nextSeq !== undefined) state.nextObjectSeq = nextSeq;
  return state;
}

function add(state: GameState, cfg: ConfigSnapshot, ...deltas: bigint[]): void {
  for (const delta of deltas) {
    recordGold(state, { config: cfg, reason: delta < 0n ? 'BAIT_BUY' : 'EVENT', delta });
  }
}

/** Frozen R1 comparator: timestamp, then lexicographic entry id, keep the tail. */
function r1Trim(state: GameState, cfg: ConfigSnapshot): void {
  const limit = cfg.inventory.maxLedgerEntries;
  if (state.ledger.length > limit) {
    state.ledger.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    state.ledger.splice(0, state.ledger.length - limit);
  }
}

function legacySample(cfg: ConfigSnapshot): GameState {
  const wide = config(30);
  const state = fresh(cfg);
  for (let index = 0; index < 8; index += 1) {
    recordGold(state, { config: wide, reason: 'EVENT', delta: 5n }).at -= 1;
  }
  add(state, wide, 5n, 0n, 5n);
  r1Trim(state, cfg);
  return state;
}

async function harness(t: test.TestContext, cfg: ConfigSnapshot) {
  const directory = await mkdtemp(join(tmpdir(), 'be009-r6-compat-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const store = await openNodeStore(directory);
  const versions = versionsFor(cfg);
  const repository = (files: FilePort = store.files) =>
    new ThreeSlotSaveRepository({ ...store, files, domain, versions, newId: randomUUID });
  const hashes = async (): Promise<string> => JSON.stringify(await Promise.all(
    (await readdir(directory)).sort().map(async name =>
      [name, createHash('sha256').update(await readFile(join(directory, name))).digest('hex')])));
  const history = async () => JSON.parse((await store.files.read(historyPath)) ?? 'null').body as { revision: string };
  return { store, repository, hashes, history };
}

async function writeConfirmed(store: Awaited<ReturnType<typeof openNodeStore>>, state: GameState, revision = '1'): Promise<string> {
  await writeMetadata(store.files, domain, generationPath, { generation: '1', epoch: state.saveEpoch, retired: [] });
  const envelope = makeEnvelope(state, revision);
  await writeReadBack(store.files, slots[0], canonicalStringify(envelope));
  await writeMetadata(store.files, domain, historyPath, {
    generation: '1', epoch: state.saveEpoch, revision, candidate: envelope.sha256,
  });
  return envelope.sha256;
}

async function preparePending(
  store: Awaited<ReturnType<typeof openNodeStore>>, candidate: GameState,
  expectedRevision = '1', targetRevision = '2',
): Promise<void> {
  const envelope = makeEnvelope(candidate, targetRevision);
  await writeReadBack(store.files, slots[1], canonicalStringify(envelope));
  await writeMetadata(store.files, domain, transactionPath, {
    generation: '1', epoch: candidate.saveEpoch, expectedRevision, targetRevision,
    slot: 1, candidate: envelope.sha256, requiresWriteVerification: true,
  });
}

async function attempt(
  context: Awaited<ReturnType<typeof harness>>, candidate: GameState,
): Promise<{ outcome: string; reason?: string; stable: boolean; revision: string; save?: GameState }> {
  await preparePending(context.store, candidate);
  const snapshot = await context.hashes();
  const load = await context.repository().load();
  assert.equal(load.kind === 'FROZEN' ? load.reason : load.kind, 'PENDING_RECOVERY_REQUIRED');
  const result = await context.repository().recover(recovery);
  const stable = (await context.hashes()) === snapshot;
  const history = await context.history();
  return {
    outcome: result.outcome,
    ...(result.outcome === 'FAILED' ? { reason: result.reason } : {}),
    stable, revision: history.revision,
    ...(result.outcome === 'RECOVERED_VALID' ? { save: result.save.state as GameState } : {}),
  };
}

function adjusted(cfg: ConfigSnapshot): { raw: GameState; state: GameState } {
  const raw = legacySample(cfg);
  assert.equal(validateSaveState(raw, versionsFor(cfg)).ok, false);
  const compat = validateSaveStateCompat(raw, versionsFor(cfg));
  assert.equal(compat.ok, true);
  if (!compat.ok) throw new Error('expected the D04 sample to be recognized');
  assert.equal(compat.legacy?.mode, 'REORDER');
  return { raw, state: compat.data };
}

test('R6-CP-01: the exact D04 reorder recovers and preserves every entry', async t => {
  const cfg = config(2);
  const { raw, state } = adjusted(cfg);
  assert.deepEqual(state.ledger.map(entry => entry.id), [`${epoch}:gold:9`, `${epoch}:gold:11`]);
  const context = await harness(t, cfg);
  await writeConfirmed(context.store, raw);
  const result = await attempt(context, structuredClone(state));
  assert.equal(result.outcome, 'RECOVERED_VALID');
  assert.equal(result.revision, '3');
  assert.deepEqual(result.save?.ledger.map(entry => [entry.id, entry.delta]), [
    [`${epoch}:gold:9`, '5'], [`${epoch}:gold:11`, '5'],
  ]);
  assert.equal(result.save?.gold, '150');
});

test('R6-CP-02: an exact D04 clear-prefix recovers only the authorized result', async t => {
  const cfg = config(3);
  const raw = fresh(cfg);
  add(raw, config(1000), ...Array.from({ length: 12 }, () => 1n));
  r1Trim(raw, cfg);
  assert.equal(validateSaveState(raw, versionsFor(cfg)).ok, false);
  const compat = validateSaveStateCompat(raw, versionsFor(cfg));
  assert.equal(compat.ok, true);
  if (!compat.ok) return;
  assert.equal(compat.legacy?.mode, 'CLEAR_PREFIX');
  assert.deepEqual(compat.data.ledger, []);
  const context = await harness(t, cfg);
  await writeConfirmed(context.store, raw);
  const result = await attempt(context, structuredClone(compat.data));
  assert.equal(result.outcome, 'RECOVERED_VALID');
  assert.deepEqual(result.save?.ledger, []);
  assert.equal(result.save?.gold, raw.gold);
});

test('R6-CP-03: the D04 reorder may not drop an additional retained entry', async t => {
  const cfg = config(2);
  const { raw, state } = adjusted(cfg);
  const cut = structuredClone(state);
  cut.ledger.shift();
  assert.equal(validateSaveState(cut, versionsFor(cfg)).ok, true, 'the cut is a structurally valid state');
  assert.throws(() => validateSaveTransition(state, cut, { ledgerCapacity: 2 }), /ledger retention count/);
  const context = await harness(t, cfg);
  await writeConfirmed(context.store, raw);
  const result = await attempt(context, cut);
  assert.deepEqual({ outcome: result.outcome, stable: result.stable, revision: result.revision },
    { outcome: 'FAILED', stable: true, revision: '1' });
});

test('R6-CP-04: a rewritten retained detail is rejected without advancing history', async t => {
  const cfg = config(2);
  const { raw, state } = adjusted(cfg);
  const rewrite = structuredClone(state);
  rewrite.ledger[0].delta = '6';
  rewrite.ledger[0].balanceAfter = '151';
  rewrite.ledger[1].balanceAfter = '156';
  rewrite.gold = '156';
  rewrite.stats.counts.goldIn = (BigInt(rewrite.stats.counts.goldIn) + 1n).toString();
  const context = await harness(t, cfg);
  await writeConfirmed(context.store, raw);
  const result = await attempt(context, rewrite);
  assert.deepEqual({ outcome: result.outcome, stable: result.stable, revision: result.revision },
    { outcome: 'FAILED', stable: true, revision: '1' });
});

test('R6-CP-05: no other field may change through the D04 checkpoint', async t => {
  const cfg = config(2);
  const { raw, state } = adjusted(cfg);
  const mutations: [string, (draft: GameState) => void][] = [
    ['gold', draft => { draft.gold = (BigInt(draft.gold) + 1n).toString(); }],
    ['goldIn', draft => { draft.stats.counts.goldIn = (BigInt(draft.stats.counts.goldIn) + 1n).toString(); }],
    ['rng', draft => { draft.rng.streams['r6.extra'] = [1, 0, 0, 0]; }],
    ['paidResets', draft => { draft.paidResets = (BigInt(draft.paidResets) + 1n).toString(); }],
    ['command', draft => { draft.lastClientCommandSeq = (BigInt(draft.lastClientCommandSeq) + 1n).toString(); }],
    ['clock', draft => { draft.clock.highWaterMs += 1; }],
    ['asset', draft => { draft.claims = [...draft.claims, 'claim.r6.extra']; }],
  ];
  for (const [label, mutate] of mutations) {
    const context = await harness(t, cfg);
    await writeConfirmed(context.store, raw);
    const candidate = structuredClone(state);
    mutate(candidate);
    const result = await attempt(context, candidate);
    assert.deepEqual({ outcome: result.outcome, stable: result.stable, revision: result.revision },
      { outcome: 'FAILED', stable: true, revision: '1' }, label);
  }
});

test('R6-CP-06: a normal pending business transaction still recovers fully', async t => {
  const cfg = config(3);
  const versions = versionsFor(cfg);
  const base = fresh(cfg);
  add(base, cfg, 10n, -4n);
  const context = await harness(t, cfg);
  await writeConfirmed(context.store, base);
  const candidate = structuredClone(base);
  add(candidate, cfg, 11n);
  const result = await attempt(context, candidate);
  assert.equal(result.outcome, 'RECOVERED_VALID');
  assert.equal(result.revision, '3');
  assert.deepEqual(result.save?.ledger.map(entry => entry.delta), ['10', '-4', '11']);
  assert.equal(result.save?.gold, '117');
  assert.equal(validateSaveState(result.save, versions).ok, true);
});

test('R6-CP-07: a normal pending candidate may not drop a retained entry', async t => {
  const cfg = config(3);
  const base = fresh(cfg);
  add(base, cfg, 10n, -4n);
  const context = await harness(t, cfg);
  await writeConfirmed(context.store, base);
  const overtrim = structuredClone(base);
  overtrim.ledger.shift();
  overtrim.gold = base.ledger[1].balanceAfter;
  overtrim.stats.counts.goldIn = '0';
  overtrim.stats.counts.goldOut = '4';
  assert.equal(validateSaveState(overtrim, versionsFor(cfg)).ok, true);
  const result = await attempt(context, overtrim);
  assert.deepEqual({ outcome: result.outcome, stable: result.stable, revision: result.revision },
    { outcome: 'FAILED', stable: true, revision: '1' });
});

for (const fault of ['slot', 'history', 'clear'] as const) {
  test(`R6-CP-08: a compat ${fault} failure stays frozen and recovers without asset change`, async t => {
    const cfg = config(3);
    const raw = fresh(cfg);
    add(raw, config(1000), ...Array.from({ length: 12 }, () => 1n));
    r1Trim(raw, cfg);
    const context = await harness(t, cfg);
    await writeConfirmed(context.store, raw);
    let armed = true;
    const failing: FilePort = {
      ...context.store.files,
      async write(name, text) {
        if (armed && fault === 'slot' && (slots as readonly string[]).includes(name)) throw new Error('slot failure');
        if (armed && fault === 'history' && name === historyPath) throw new Error('history failure');
        await context.store.files.write(name, text);
      },
      async remove(name) {
        if (armed && fault === 'clear' && name === transactionPath) throw new Error('clear failure');
        await context.store.files.remove(name);
      },
    };
    const first = await context.repository(failing).load();
    assert.notEqual(first.kind, 'VALID');
    armed = false;
    const reopened = await context.repository().load();
    assert.equal(reopened.kind === 'FROZEN' ? reopened.reason : reopened.kind, 'PENDING_RECOVERY_REQUIRED');
    const recovered = await context.repository().recover(recovery);
    assert.equal(recovered.outcome, 'RECOVERED_VALID');
    if (recovered.outcome !== 'RECOVERED_VALID') return;
    assert.equal((recovered.save.state as GameState).gold, raw.gold);
    assert.deepEqual((recovered.save.state as GameState).ledger, []);
    assert.equal(await context.store.files.read(transactionPath), null);
  });
}

test('R6-CP-09: an already confirmed compat candidate with a stale marker is only checkpointed', async t => {
  const cfg = config(2);
  const { raw, state } = adjusted(cfg);
  const context = await harness(t, cfg);
  const sha = await writeConfirmed(context.store, raw);
  const envelope = makeEnvelope(state, '2');
  await writeReadBack(context.store.files, slots[1], canonicalStringify(envelope));
  await writeMetadata(context.store.files, domain, historyPath, {
    generation: '1', epoch: state.saveEpoch, revision: '2', candidate: envelope.sha256,
  });
  await writeMetadata(context.store.files, domain, transactionPath, {
    generation: '1', epoch: state.saveEpoch, expectedRevision: '1', targetRevision: '2',
    slot: 1, candidate: envelope.sha256, requiresWriteVerification: true,
  });
  assert.notEqual(sha, envelope.sha256);
  const pending = await context.repository().load();
  assert.equal(pending.kind === 'FROZEN' ? pending.reason : pending.kind, 'PENDING_RECOVERY_REQUIRED');
  const recovered = await context.repository().recover(recovery);
  assert.equal(recovered.outcome, 'RECOVERED_VALID');
  if (recovered.outcome !== 'RECOVERED_VALID') return;
  assert.equal(recovered.save.revision, '3');
  assert.deepEqual((recovered.save.state as GameState).ledger.map(entry => entry.id), [`${epoch}:gold:9`, `${epoch}:gold:11`]);
  assert.equal(await context.store.files.read(transactionPath), null);
});

test('R6-CP-10: only the pending side carrying a legacy marker is frozen', async t => {
  const cfg = config(2);
  const { raw, state } = adjusted(cfg);
  const context = await harness(t, cfg);
  await writeConfirmed(context.store, state, '1');
  const envelope = makeEnvelope(raw, '2');
  await writeReadBack(context.store.files, slots[1], canonicalStringify(envelope));
  await writeMetadata(context.store.files, domain, transactionPath, {
    generation: '1', epoch: raw.saveEpoch, expectedRevision: '1', targetRevision: '2',
    slot: 1, candidate: envelope.sha256, requiresWriteVerification: true,
  });
  const before = await context.hashes();
  const pending = await context.repository().load();
  assert.equal(pending.kind === 'FROZEN' ? pending.reason : pending.kind, 'PENDING_RECOVERY_REQUIRED');
  const recovered = await context.repository().recover(recovery);
  assert.deepEqual({ outcome: recovered.outcome, stable: (await context.hashes()) === before, revision: (await context.history()).revision },
    { outcome: 'FAILED', stable: true, revision: '1' });
});

test('R6-CP-11: an exact compat checkpoint may not append extra gold', async t => {
  const cfg = config(2);
  const { raw, state } = adjusted(cfg);
  const candidate = structuredClone(state);
  candidate.ledger.push({
    id: `${epoch}:gold:12`, at: candidate.cursorMs, delta: '1', balanceAfter: (BigInt(candidate.gold) + 1n).toString(),
    reason: 'EVENT', configVersion: candidate.version.configVersion,
  });
  candidate.gold = (BigInt(candidate.gold) + 1n).toString();
  candidate.nextObjectSeq = '13';
  candidate.stats.counts.goldIn = (BigInt(candidate.stats.counts.goldIn) + 1n).toString();
  assert.equal(validateSaveState(candidate, versionsFor(cfg)).ok, true);
  const context = await harness(t, cfg);
  await writeConfirmed(context.store, raw);
  const result = await attempt(context, candidate);
  assert.deepEqual({ outcome: result.outcome, stable: result.stable, revision: result.revision },
    { outcome: 'FAILED', stable: true, revision: '1' });
});
