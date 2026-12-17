/**
 * Read-API projection · real V2 read through a bound application, deep-copy and
 * zero-side-effect guarantees, NOT_RUNNING / UNSUPPORTED_FEATURE gates, slot
 * order, in-flight and reserved-slot derivation, plus a labelled white-box
 * projection of an attempt-bearing state.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { CatchFilterView, GameState } from '@idle-fishing/contracts';
import { canonicalStringify } from '../../../../packages/game-config/src/index.ts';
import { createProductionFishingEngine } from '../../../../packages/game-core/src/engine/index.ts';
import { createReadApi } from '../../../../packages/game-application/src/views.ts';
import type { ReadAccess } from '../../../../packages/game-application/src/views.ts';
import {
  createFilterBoundPersistentApplication, resetFilterSaveBindingRegistry,
} from '../../../../packages/game-application/src/filter-save-binding.ts';
import {
  unwrap, V2_VERSION, clone, clockAt, identityProvider, memoryLock, memoryStore, v1Initial, v2Initial, v2Pack,
  versionsV1, versionsV2,
} from './fixtures.ts';

function accessOf(state: GameState | null, config: unknown): ReadAccess {
  return {
    state: () => state,
    config: () => config as never,
    runState: () => 'RUNNING',
    persistence: () => ({ status: 'READY', identity: { generation: '1', epoch: 'epoch.cp1' }, revision: '1' }),
    nextSeq: () => '2',
  };
}

test('READ-1: real bound V2 application projects the committed filter state', async () => {
  resetFilterSaveBindingRegistry();
  const store = memoryStore();
  const pack = v2Pack('AUTOMATED_TEST');
  const created = createFilterBoundPersistentApplication({
    versions: versionsV2(),
    engine: createProductionFishingEngine(),
    storageDomain: 'cp1-read',
    usage: 'AUTOMATED_TEST',
    clock: clockAt(pack.config.world.anchorRealMs),
    identity: identityProvider,
    adapter: { physicalRoot: 'E:\\synthetic-host\\read-v2', files: store.files, domain: 'cp1-read', lock: memoryLock() },
    controlled: { newRoot: 'E:\\synthetic-host\\read-v2' },
    expectedVersion: { ...V2_VERSION },
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const app = created.data.app;
  unwrap(await app.initialize());

  const before = canonicalStringify([...store.data.entries()]);
  const read = app.read.catchFilter();
  assert.equal(read.ok, true);
  if (!read.ok) return;
  const view = read.data;
  assert.equal(view.revision, '0');
  assert.deepEqual(view.presets, []);
  assert.deepEqual(view.active, { mode: 'OFF' });
  assert.equal(view.inFlight, undefined);
  assert.equal(view.reservedSlots, 0);
  assert.deepEqual(view.limits, { maxPresets: 6, maxRules: 8, maxBodyBytes: 4096 });
  // Deep copy: mutating the returned view never reaches the committed state.
  (view.limits as { maxPresets: number }).maxPresets = 999;
  const again = app.read.catchFilter();
  assert.equal(again.ok, true);
  if (again.ok) assert.equal(again.data.limits.maxPresets, 6);
  // Zero side effects: no file bytes changed and no revision movement.
  assert.equal(canonicalStringify([...store.data.entries()]), before);
  assert.equal(app.read.commandMetadata().revision, '0');
  resetFilterSaveBindingRegistry();
});

test('READ-2: white-box projection of draft/active/in-flight (labelled non-closed-loop)', () => {
  const pack2 = versionsV2().current();
  const state = clone(v2Initial());
  const body = { protectSpecial: true, rules: [{ minG: 2000 }] };
  state.fishing.catchFilter = {
    nextVersion: '9',
    presets: [
      { slot: 1, version: '6', body },
      { slot: 3, version: '7', body: { protectSpecial: false, rules: [] } },
    ],
    active: { mode: 'KEEP', preset: { slot: 1, version: '5', body }, confirmedEmpty: false },
  };
  state.fishing.phase = 'WAITING';
  state.fishing.attempt = {
    id: 'attempt.cp1.1', seq: '1', activeElapsedMs: 0,
    cast: {
      selection: { ...state.fishing.selection },
      stats: { strength: '0', skill: '0', agility: '0', perception: '0', luck: '0' },
      level: '1', version: { ...V2_VERSION }, requiredLineM: 0, baitReferenceGold: '0', startedAt: 0,
    },
    phase: 'WAITING', work: { done: '0', required: '1000', activeMs: 0, emptyMs: 0 },
    baitDebitKey: 'bait.debit.1', settled: false,
    filterAtCast: { mode: 'OFF' },
  } as GameState['fishing']['attempt'];
  state.fishing.nextAttemptSeq = '2';
  state.fishing.lastTerminalAttemptSeq = '0';

  const api = createReadApi(accessOf(state, pack2));
  const result = api.catchFilter();
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const view: CatchFilterView = result.data;
  assert.deepEqual(view.presets.map(preset => preset.slot), [1, 3], 'slots are projected ascending');
  assert.deepEqual(view.active, state.fishing.catchFilter.active);
  assert.deepEqual(view.inFlight, { mode: 'OFF' }, 'the in-flight copy includes the OFF snapshot');
  assert.equal(view.reservedSlots, 1, 'an unresolved attempt reserves one slot');
  assert.equal(view.revision, state.stateRevision);
  // Deep copies on every branch.
  (view.presets[0]!.body.rules[0] as { minG: number }).minG = 1;
  (view.active as { preset: { body: { protectSpecial: boolean } } }).preset.body.protectSpecial = false;
  assert.equal((state.fishing.catchFilter!.presets[0]!.body.rules[0] as { minG: number }).minG, 2000);
  assert.equal((state.fishing.catchFilter!.active as { preset: { body: { protectSpecial: boolean } } }).preset.body.protectSpecial, true);
});

test('READ-3: no readable state is NOT_RUNNING; a ready V1 save is UNSUPPORTED_FEATURE', () => {
  const empty = createReadApi(accessOf(null, null));
  const notRunning = empty.catchFilter();
  assert.equal(notRunning.ok, false);
  if (!notRunning.ok) assert.equal(notRunning.error.code, 'NOT_RUNNING');

  const v1config = versionsV1('SIMULATOR').current();
  const v1Read = createReadApi(accessOf(v1Initial(), v1config)).catchFilter();
  assert.equal(v1Read.ok, false);
  if (!v1Read.ok) assert.equal(v1Read.error.code, 'UNSUPPORTED_FEATURE');
});

test('READ-4: reads consume no clock, RNG or persistence (bytes identical after N reads)', () => {
  const pack2 = versionsV2().current();
  const state = clone(v2Initial());
  state.rng.streams.probe = [1, 2, 3, 4];
  const config = pack2;
  const api = createReadApi(accessOf(state, config));
  const before = canonicalStringify(state);
  for (let index = 0; index < 5; index += 1) {
    const result = api.catchFilter();
    assert.equal(result.ok, true);
  }
  assert.equal(canonicalStringify(state), before, 'projection must not mutate the published state');
});
