/**
 * BE-010-R2 / PRECHECK-04, M4, R1-ISS-01: real three-slot write faults on the
 * Node FilePort adapter. Same-process recovery keeps the trusted receipt;
 * cold start honestly loses the unpersisted memory evidence. Confirmed
 * COMPLETED is always paid, confirmed REWARDED is never paid twice.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { FilePort } from '@idle-fishing/contracts';
import { historyPath, slots, transactionPath } from '../../../packages/game-application/src/save-format.ts';
import { adSupplyConfig } from '../be-008/fixtures.ts';
import { R2_EPOCH, attachReport, flush, makeR2Env, type R2Env } from './r2-fixtures.ts';

const cfg = adSupplyConfig();
const reportId = `${R2_EPOCH}:report:1`;

type FaultMode = 'marker' | 'slot-before' | 'slot-after' | 'history' | 'remove';
type Target = 'COMPLETED' | 'REWARDED';

function decodeStatus(text: string): string | undefined {
  try {
    const envelope = JSON.parse(text) as { payload?: unknown };
    if (typeof envelope.payload !== 'string') return undefined;
    const state = JSON.parse(envelope.payload) as { ads?: { request?: { status?: string } } };
    return state.ads?.request?.status;
  } catch {
    return undefined;
  }
}

function faultPort(base: FilePort) {
  const control = {
    armed: false,
    mode: 'slot-before' as FaultMode,
    target: 'COMPLETED' as Target,
    fired: false,
    markersSinceArm: 0,
    markerNth: 1,
    sawTargetSlot: false,
  };
  const arm = (mode: FaultMode, target: Target, markerNth = 1): void => {
    control.armed = true;
    control.mode = mode;
    control.target = target;
    control.fired = false;
    control.markersSinceArm = 0;
    control.markerNth = markerNth;
    control.sawTargetSlot = false;
  };
  const files: FilePort = {
    read: (name) => base.read(name),
    list: (name) => base.list(name),
    async write(name, text) {
      if (control.armed && !control.fired && name === transactionPath) {
        control.markersSinceArm += 1;
        if (control.mode === 'marker' && control.markersSinceArm === control.markerNth) {
          control.fired = true;
          throw new Error('injected: write-ahead marker was not confirmed');
        }
      }
      const isSlot = slots.includes(name as typeof slots[number]);
      const status = isSlot ? decodeStatus(text) : undefined;
      if (isSlot && control.armed && !control.fired && status === control.target) {
        if (control.mode === 'slot-before') {
          control.fired = true;
          throw new Error('injected: candidate write rejected');
        }
        if (control.mode === 'slot-after') {
          control.fired = true;
          await base.write(name, text);
          throw new Error('injected: complete write returned uncertainty');
        }
        control.sawTargetSlot = true;
      }
      if (control.armed && !control.fired && control.sawTargetSlot && name === historyPath &&
          (control.mode === 'history' || control.mode === 'remove')) {
        if (control.mode === 'history') {
          control.fired = true;
          throw new Error('injected: history write rejected');
        }
      }
      await base.write(name, text);
    },
    async remove(name) {
      if (control.armed && !control.fired && control.sawTargetSlot && name === transactionPath &&
          control.mode === 'remove') {
        control.fired = true;
        throw new Error('injected: transaction cleanup rejected');
      }
      await base.remove(name);
    },
  };
  return { files, control, arm, disarm: (): void => { control.armed = false; } };
}

interface AdEnv {
  readonly env: R2Env;
  readonly control: ReturnType<typeof faultPort>['control'];
  readonly arm: ReturnType<typeof faultPort>['arm'];
  readonly disarm: () => void;
  dispose(): Promise<void>;
}

async function goldEnv(): Promise<AdEnv> {
  const dirEnv = await makeR2Env(cfg, { seed: { mutate: state => { attachReport(state, cfg); } } });
  const controller = faultPort(dirEnv.files);
  const env = await dirEnv.reopen({ files: controller.files });
  return {
    env, control: controller.control, arm: controller.arm, disarm: controller.disarm,
    dispose: async () => { await env.dispose(); },
  };
}

async function started(kit: AdEnv): Promise<string> {
  const created = await kit.env.begin({ kind: 'GOLD', reportId });
  assert.ok(created.ok, JSON.stringify(created));
  const id = created.data.adRequestId!;
  kit.env.timers.runDelay(0);
  assert.ok((await kit.env.app.tick()).ok);
  assert.equal(kit.env.app.read.adStatus()?.status, 'SHOWING');
  return id;
}

function rewardInvariants(env: R2Env, expectedGold: number): void {
  assert.equal(Number(env.app.read.player().gold), expectedGold, 'the locked report value is paid exactly once');
  const ad = env.app.read.adStatus()!;
  assert.equal(ad.status, 'REWARDED');
  assert.equal(ad.target.kind, 'GOLD');
}

async function newestStatus(env: R2Env): Promise<string | undefined> {
  return (await env.newest())?.ads.request?.status;
}

const scenarios: { mode: FaultMode; target: Target; persisted: string; pays: boolean; reason: string }[] = [
  { mode: 'marker', target: 'COMPLETED', persisted: 'SHOWING', pays: true, reason: 'IO_UNAVAILABLE' },
  { mode: 'slot-before', target: 'COMPLETED', persisted: 'SHOWING', pays: true, reason: 'SAVE_UNCERTAIN' },
  { mode: 'slot-after', target: 'COMPLETED', persisted: 'COMPLETED', pays: true, reason: 'SAVE_UNCERTAIN' },
  { mode: 'history', target: 'COMPLETED', persisted: 'COMPLETED', pays: true, reason: 'SAVE_UNCERTAIN' },
  { mode: 'remove', target: 'COMPLETED', persisted: 'COMPLETED', pays: true, reason: 'SAVE_UNCERTAIN' },
  { mode: 'slot-before', target: 'REWARDED', persisted: 'COMPLETED', pays: true, reason: 'SAVE_UNCERTAIN' },
  { mode: 'slot-after', target: 'REWARDED', persisted: 'REWARDED', pays: false, reason: 'SAVE_UNCERTAIN' },
  { mode: 'history', target: 'REWARDED', persisted: 'REWARDED', pays: false, reason: 'SAVE_UNCERTAIN' },
  { mode: 'remove', target: 'REWARDED', persisted: 'REWARDED', pays: false, reason: 'SAVE_UNCERTAIN' },
];

for (const scenario of scenarios) {
  const label = `${scenario.target} ${scenario.mode}`;
  test(`R2-02 ${label}: real three-slot fault, same-process recovery, exactly-once reward`, async t => {
    const kit = await goldEnv();
    t.after(() => kit.dispose());
    const id = await started(kit);
    // Marker faults of REWARDED need the second marker after the COMPLETED one.
    kit.arm(scenario.mode, scenario.target, scenario.target === 'REWARDED' ? 2 : 1);
    kit.env.complete(id, 0);
    await kit.env.app.tick();
    await flush(4);
    const persistence = kit.env.app.read.persistence();
    assert.equal(persistence.status, 'FROZEN', JSON.stringify(persistence));
    assert.equal(persistence.status === 'FROZEN' ? persistence.reason : '', scenario.reason);
    assert.equal(await newestStatus(kit.env), scenario.persisted,
      'the confirmed physical predecessor is the last complete slot');
    assert.equal(kit.env.ad.targets.length, 1, 'the SDK is never replayed');

    kit.disarm();
    const recovered = await kit.env.app.recoverSave({ mode: 'STANDARD' });
    assert.equal(recovered.outcome, 'RECOVERED_VALID', JSON.stringify(recovered));
    await flush(4);
    assert.equal(kit.env.app.read.persistence().status, 'READY');
    rewardInvariants(kit.env, 101);
    assert.equal(kit.env.ad.targets.length, 1, 'recovery never calls show again');
    assert.equal(kit.env.app.read.player().gold, '101');
    const ledger = (await kit.env.newest())!.ledger.filter(entry => entry.reason === 'AD');
    assert.equal(ledger.length, 1, 'one AD ledger entry');

    // Normal business continues and a reopen stays idempotent.
    assert.ok((await kit.env.send({ type: 'START_FISHING' })).ok);
    const reopened = await kit.env.reopen();
    assert.equal(reopened.app.read.adStatus()?.status, 'REWARDED');
    assert.equal(reopened.app.read.player().gold, '101');
    assert.equal((await reopened.app.initialize()).ok, true);
    assert.equal(reopened.app.read.player().gold, '101');
    console.log(`R2-02 ${label}`, JSON.stringify({
      physical: scenario.persisted, persistedAtFreeze: scenario.reason, pays: scenario.pays,
      gold: kit.env.app.read.player().gold, calls: kit.env.ad.targets.length,
    }));
  });
}

test('R2-02 COLD: a physically confirmed COMPLETED is paid on cold start without new evidence', async t => {
  const kit = await goldEnv();
  t.after(() => kit.dispose());
  const id = await started(kit);
  kit.arm('slot-after', 'COMPLETED');
  kit.env.complete(id, 0);
  await kit.env.app.tick();
  await flush(4);
  assert.equal(kit.env.app.read.persistence().status, 'FROZEN');
  kit.disarm();
  // A fresh instance has no in-memory receipt; the confirmed COMPLETED still pays
  // once the pending transaction is legally recovered.
  const cold = await kit.env.reopen();
  assert.equal(cold.app.read.persistence().status, 'FROZEN');
  const recovered = await cold.app.recoverSave({ mode: 'STANDARD' });
  assert.equal(recovered.outcome, 'RECOVERED_VALID', JSON.stringify(recovered));
  assert.equal(cold.app.read.adStatus()?.status, 'REWARDED');
  assert.equal(cold.app.read.player().gold, '101');
  assert.equal((await cold.app.initialize()).ok, true);
  assert.equal(cold.app.read.player().gold, '101', 'cold recovery never pays twice');
  assert.equal((await cold.newest())!.ledger.filter(entry => entry.reason === 'AD').length, 1);
});

test('R2-02 COLD: an unwritten COMPLETED candidate loses its memory evidence and terminates legally', async t => {
  const kit = await goldEnv();
  t.after(() => kit.dispose());
  const id = await started(kit);
  kit.arm('slot-before', 'COMPLETED');
  kit.env.complete(id, 0);
  await kit.env.app.tick();
  await flush(4);
  assert.equal(kit.env.app.read.persistence().status, 'FROZEN');
  kit.disarm();
  const cold = await kit.env.reopen();
  assert.equal(cold.app.read.persistence().status, 'FROZEN');
  const recovered = await cold.app.recoverSave({ mode: 'STANDARD' });
  assert.equal(recovered.outcome, 'RECOVERED_VALID', JSON.stringify(recovered));
  assert.equal(cold.app.read.adStatus()?.status, 'FAILED');
  assert.equal(cold.app.read.adStatus()?.failureCode, 'AD_ABANDONED');
  assert.equal(cold.app.read.player().gold, '100', 'no reward without confirmed completion');
  assert.equal(cold.ad.targets.length, 0, 'cold start never replays the platform');
});

test('R2-02 ORDINARY: a failed ordinary commit freezes, recovers and the command can be retried', async t => {
  const kit = await goldEnv();
  t.after(() => kit.dispose());
  const controller = faultPort(kit.env.files);
  const env = await kit.env.reopen({ files: controller.files });
  // The ordinary command commit writes the next write-ahead marker.
  controller.control.armed = true;
  controller.control.mode = 'marker';
  controller.control.markerNth = 1;
  const failed = await env.send({ type: 'START_FISHING' });
  assert.equal(failed.ok, false, JSON.stringify(failed));
  assert.equal(env.app.read.persistence().status, 'FROZEN');
  controller.disarm();
  const recovered = await env.app.recoverSave({ mode: 'STANDARD' });
  assert.equal(recovered.outcome, 'RECOVERED_VALID', JSON.stringify(recovered));
  assert.equal(env.app.read.persistence().status, 'READY');
  const retried = await env.send({ type: 'START_FISHING' });
  assert.ok(retried.ok, JSON.stringify(retried));
  console.log('R2-02 ORDINARY', JSON.stringify({ recovery: recovered.outcome, retry: retried.ok }));
});
