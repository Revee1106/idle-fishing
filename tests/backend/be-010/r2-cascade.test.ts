/**
 * BE-010-R2 / R1-ISS-06, RC, TV: a real multi-step legal cascade started by the
 * advertising reward, with ledger capacities 1, 2 and 3. The direct ad right
 * equals the locked value; every legal cascade step executes; assets and
 * statistics are conserved; the object water line is exact; the AD ledger entry
 * may be trimmed in the same transaction; ordinary commit and pending recovery
 * use the same deterministic recomputation.
 */
import assert from 'node:assert/strict';
import type { ConfigSnapshot, GameState } from '@idle-fishing/contracts';
import test from 'node:test';
import { applyAdReward } from '../../../packages/game-application/src/ad-reward.ts';
import { canonicalStringify } from '../../../packages/game-config/src/index.ts';
import { commandConfig } from '../be-008/fixtures.ts';
import {
  R2_EPOCH, R2_USAGE, attachReport, makeR2Env, versionResolver, type R2Env,
} from './r2-fixtures.ts';

const reportId = `${R2_EPOCH}:report:1`;

function cascadeConfig(capacity: number): ConfigSnapshot {
  return commandConfig(raw => {
    raw.inventory.maxLedgerEntries = capacity;
    raw.rods['rod.special'] = {
      ...raw.rods['rod.plus'], id: 'rod.special', nameKey: 'name.rod.special', isSpecial: true,
    };
    raw.achievements['ach.r2.1'] = {
      id: 'ach.r2.1', nameKey: 'ach.r2.1', visibility: 'NORMAL',
      condition: { type: 'STAT', key: 'successes', cmp: 'GTE', value: '0' }, rewardId: 'reward.r2.1',
    };
    raw.achievements['ach.r2.2'] = {
      id: 'ach.r2.2', nameKey: 'ach.r2.2', visibility: 'NORMAL',
      condition: { type: 'LEVEL', min: '2' }, rewardId: 'reward.r2.2',
    };
    raw.achievements['ach.r2.3'] = {
      id: 'ach.r2.3', nameKey: 'ach.r2.3', visibility: 'NORMAL',
      condition: { type: 'EQUIPMENT_OWNED', id: 'rod.special' }, rewardId: 'reward.r2.3',
    };
    raw.achievements['ach.r2.4'] = {
      id: 'ach.r2.4', nameKey: 'ach.r2.4', visibility: 'NORMAL',
      condition: { type: 'ACHIEVEMENT', id: 'ach.r2.3' }, rewardId: 'reward.r2.4',
    };
    raw.rewards['reward.r2.1'] = {
      id: 'reward.r2.1', items: [
        { type: 'XP', amount: '200' }, { type: 'GOLD', amount: '2' }, { type: 'BAIT', baitId: 'bait.consumable', count: '1' },
      ],
    };
    raw.rewards['reward.r2.2'] = {
      id: 'reward.r2.2', items: [{ type: 'EQUIPMENT', equipmentId: 'rod.special' }],
    };
    raw.rewards['reward.r2.3'] = {
      id: 'reward.r2.3', items: [{ type: 'GOLD', amount: '3' }, { type: 'XP', amount: '200' }],
    };
    raw.rewards['reward.r2.4'] = {
      id: 'reward.r2.4', items: [{ type: 'BAIT', baitId: 'bait.consumable', count: '2' }],
    };
  });
}

async function cascadeEnv(capacity: number): Promise<R2Env> {
  return makeR2Env(cascadeConfig(capacity), {
    seed: { mutate: state => { attachReport(state, cascadeConfig(capacity)); } },
  });
}

async function rewardOnce(env: R2Env): Promise<void> {
  const created = await env.begin({ kind: 'GOLD', reportId });
  assert.ok(created.ok, JSON.stringify(created));
  const id = created.data.adRequestId!;
  env.timers.runDelay(0);
  await env.app.tick();
  env.complete(id, 0);
  assert.ok((await env.app.tick()).ok);
  assert.equal(env.app.read.adStatus()?.status, 'REWARDED');
}

function completedSlot(states: GameState[]): GameState {
  const completed = states.find(state => state.ads.request?.status === 'COMPLETED');
  assert.ok(completed, 'the confirmed COMPLETED predecessor is still in the three slots');
  return completed;
}

for (const capacity of [1, 2, 3]) {
  test(`R2-06 CASCADE capacity ${capacity}: ad reward, achievement chain, exact conservation and retention`, async t => {
    const cfg = cascadeConfig(capacity);
    const env = await cascadeEnv(capacity);
    t.after(() => env.dispose());
    const before = (await env.newest())!;
    await rewardOnce(env);
    const after = (await env.newest())!;

    // Direct advertising right plus every legal cascade step.
    assert.deepEqual(after.achievements.sort(), ['ach.r2.1', 'ach.r2.2', 'ach.r2.3', 'ach.r2.4']);
    assert.ok(after.ownedRods.includes('rod.special'));
    assert.equal(after.baitStock['bait.consumable'], '3');
    assert.ok(BigInt(after.level) >= 3n, `the XP cascade levels the player (level ${after.level})`);
    // Assets and statistics are conserved end to end.
    const goldGain = BigInt(after.gold) - BigInt(before.gold);
    assert.equal(goldGain, 6n, 'ad 1 + achievement 2 + achievement 3');
    assert.equal(BigInt(after.stats.counts.goldIn) - BigInt(before.stats.counts.goldIn), 6n);
    assert.equal(BigInt(after.stats.counts.goldOut), BigInt(before.stats.counts.goldOut));
    // Allocation water line: exactly three gold entries were allocated.
    assert.equal(BigInt(after.nextObjectSeq) - BigInt(before.nextObjectSeq), 3n);
    // Exact R5 retention: A = min(B + N, C) with B = 0, N = 3.
    assert.equal(after.ledger.length, Math.min(3, capacity));
    const reasons = after.ledger.map(entry => entry.reason);
    if (capacity === 3) {
      assert.deepEqual(reasons, ['AD', 'ACHIEVEMENT', 'ACHIEVEMENT']);
      assert.equal(after.ledger[0].delta, '1', 'the AD entry is exactly the locked report value');
    } else {
      assert.ok(!reasons.includes('AD'), 'the AD entry may be trimmed by the same legal transaction');
    }
    for (const entry of after.ledger) {
      assert.ok(BigInt(entry.id.slice(`${R2_EPOCH}:gold:`.length)) < BigInt(after.nextObjectSeq));
    }
    // The repository accepts exactly the deterministic transform of the confirmed COMPLETED slot.
    const expected = applyAdReward(completedSlot(await allSlots(env)), versionResolver(cfg), R2_USAGE);
    assert.equal(canonicalStringify(after), canonicalStringify(expected));
    assert.ok((await env.send({ type: 'START_FISHING' })).ok, 'ordinary business continues');
    console.log(`R2-06 capacity ${capacity}`, JSON.stringify({
      ledger: reasons, gold: after.gold, nextSeq: after.nextObjectSeq, level: after.level,
    }));
  });
}

async function allSlots(env: R2Env): Promise<GameState[]> {
  return (await env.physical()).map(record => record.state);
}

test('R2-06 RECOVERY: an uncertain REWARDED candidate is verified on the recovery path too', async t => {
  const cfg = cascadeConfig(2);
  const seed = await cascadeEnv(2);
  // Replace the live port with one that performs the REWARDED write then reports uncertainty.
  let armed = true;
  const faulted = {
    read: (name: string) => seed.files.read(name),
    list: (name: string) => seed.files.list(name),
    remove: (name: string) => seed.files.remove(name),
    async write(name: string, text: string) {
      const isSlot = name.startsWith('save_slot_');
      if (armed && isSlot) {
        const status = (() => {
          try {
            const envelope = JSON.parse(text) as { payload: string };
            return (JSON.parse(envelope.payload) as GameState).ads.request?.status;
          } catch { return undefined; }
        })();
        if (status === 'REWARDED') {
          armed = false;
          await seed.files.write(name, text);
          throw new Error('injected: reward write returned uncertainty');
        }
      }
      await seed.files.write(name, text);
    },
  };
  const env = await seed.reopen({ files: faulted });
  t.after(() => env.dispose());
  const created = await env.begin({ kind: 'GOLD', reportId });
  assert.ok(created.ok, JSON.stringify(created));
  env.timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);
  env.complete(created.data.adRequestId!, 0);
  await env.app.tick();
  assert.equal(env.app.read.persistence().status, 'FROZEN');
  const recovered = await env.app.recoverSave({ mode: 'STANDARD' });
  assert.equal(recovered.outcome, 'RECOVERED_VALID', JSON.stringify(recovered));
  const after = (await env.newest())!;
  assert.equal(after.ads.request!.status, 'REWARDED');
  assert.deepEqual(after.achievements.sort(), ['ach.r2.1', 'ach.r2.2', 'ach.r2.3', 'ach.r2.4']);
  assert.equal(after.baitStock['bait.consumable'], '3');
  assert.equal(BigInt(after.gold), 106n);
  assert.equal(after.ledger.length, 2);
  const expected = applyAdReward(completedSlot(await allSlots(env)), versionResolver(cfg), R2_USAGE);
  assert.equal(canonicalStringify(after), canonicalStringify(expected),
    'the recovery path applies the same deterministic recomputation as an ordinary commit');
});

test('R2-06 FORGED: a plausible but non-transform REWARDED candidate is rejected', async t => {
  const cfg = cascadeConfig(3);
  const env = await makeR2Env(cfg, { seed: { mutate: state => { attachReport(state, cfg); } } });
  t.after(() => env.dispose());
  const created = await env.begin({ kind: 'GOLD', reportId });
  assert.ok(created.ok, JSON.stringify(created));
  const id = created.data.adRequestId!;
  env.timers.runDelay(0);
  await env.app.tick();
  env.complete(id, 0);
  assert.ok((await env.app.tick()).ok);
  const after = (await env.newest())!;
  const forged = JSON.parse(JSON.stringify(after)) as GameState;
  // Structurally valid extra gold that is not part of the formal transform.
  const seq = forged.nextObjectSeq;
  forged.nextObjectSeq = (BigInt(seq) + 1n).toString();
  forged.ledger.push({
    id: `${forged.saveEpoch}:gold:${seq}`, delta: '10',
    balanceAfter: (BigInt(forged.gold) + 10n).toString(), reason: 'EVENT', at: forged.cursorMs,
    configVersion: forged.version.configVersion,
  });
  forged.gold = (BigInt(forged.gold) + 10n).toString();
  forged.stats.counts.goldIn = (BigInt(forged.stats.counts.goldIn) + 10n).toString();
  forged.stateRevision = (BigInt(forged.stateRevision) + 1n).toString();
  const { ThreeSlotSaveRepository } = await import('../../../packages/game-application/src/index.ts');
  const { openNodeStore } = await import('../be-009/node-store.ts');
  const store = await openNodeStore(env.dir);
  const repo = new ThreeSlotSaveRepository({
    domain: env.domain, files: store.files, lock: store.lock, versions: versionResolver(cfg),
    newId: () => 'forged', usage: R2_USAGE,
    adRewardVerifier: () => false,
  });
  const load = await repo.load();
  assert.equal(load.kind, 'VALID');
  const result = await repo.commit(forged, load.kind === 'VALID' ? load.revision : '0');
  assert.equal(result.kind, 'FAILED', JSON.stringify(result));
  if (result.kind === 'FAILED') assert.match(result.detail, /advertising reward|ledger/i);
});
