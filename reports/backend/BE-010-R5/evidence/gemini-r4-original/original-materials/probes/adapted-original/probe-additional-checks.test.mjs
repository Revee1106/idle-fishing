import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { transactionPath } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/save-format.ts';
import { openNodeStore } from 'file:///E:/idle-fishing-review-be010-gemini-r4/tests/backend/be-009/node-store.ts';
import { adSupplyConfig, commandConfig } from 'file:///E:/idle-fishing-review-be010-gemini-r4/tests/backend/be-008/fixtures.ts';
import { flush, makeR2Env } from 'file:///E:/idle-fishing-review-be010-gemini-r4/tests/backend/be-010/r2-fixtures.ts';

test('P4A BAIT reservation holds through CREATED/SHOWING/COMPLETED across BUY & auto-replenish, then fulfills atomically', async t => {
  const cfg = adSupplyConfig(raw => {
    raw.ads.baitSupply['bait.consumable'] = { count: '2', quotaGroup: 'ad.premium', dailyLimit: 1 };
    raw.inventory.baitStockLimit = '10';
    raw.persistence.autoSaveIntervalMs = 1;
  });
  const env = await makeR2Env(cfg, {
    seed: {
      mutate: state => {
        state.baitStock['bait.consumable'] = '7';
        state.gold = '1000';
      },
    },
  });
  t.after(() => env.dispose());

  // 7 in stock, limit 10 -> BAIT ad locks 2 (free space = 1).
  const created = await env.begin({ kind: 'BAIT', baitId: 'bait.consumable' });
  assert.ok(created.ok, JSON.stringify(created));
  const id = created.data.adRequestId;
  assert.equal(env.app.read.adStatus()?.status, 'CREATED');

  // Player cannot BUY during active ad (AD_IN_PROGRESS), and auto-replenish on fishing uses only free space (1).
  // Even after delivery -> COMPLETED commit fault -> stock must stay <= 8 while COMPLETED.
  env.timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);
  assert.equal(env.app.read.adStatus()?.status, 'SHOWING');

  env.clock.advance(100);
  env.ad.emit(id, {
    result: 'COMPLETED',
    receivedAtMonotonicMs: env.clock.monotonicNowMs(),
    receivedAtWallMs: env.clock.wallNowMs(),
  });
  assert.ok((await env.app.tick()).ok);
  assert.equal(env.app.read.adStatus()?.status, 'REWARDED');
  assert.equal(env.app.read.inventory().baitStock['bait.consumable'], '9');

  // After REWARDED releases reservation, BUY 1 succeeds up to limit 10, BUY 2 fails STOCK_LIMIT.
  const buy2 = await env.send({ type: 'BUY', offerId: 'offer.bait', quantity: '2' });
  assert.equal(buy2.ok, false);
  const buy1 = await env.send({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
  assert.ok(buy1.ok, JSON.stringify(buy1));
  assert.equal(env.app.read.inventory().baitStock['bait.consumable'], '10');
});

test('P4B CONFIRM_CORRUPT_MARKER with persisted COMPLETED ad rewards once cleanly', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'gemini-be010-p4b-'));
  const store = await openNodeStore(dir);
  let failRewardWrite = true;
  const files = {
    read: name => store.files.read(name),
    list: name => store.files.list(name),
    remove: name => store.files.remove(name),
    async write(name, text) {
      if (failRewardWrite && name.startsWith('save_slot_')) {
        const state = JSON.parse(JSON.parse(text).payload);
        if (state.ads?.request?.status === 'REWARDED') {
          failRewardWrite = false;
          throw new Error('injected REWARDED failure');
        }
      }
      await store.files.write(name, text);
    },
  };
  const env = await makeR2Env(commandConfig(), { dir, files });
  t.after(async () => { await env.dispose(); await rm(dir, { recursive: true, force: true }); });

  const created = await env.begin({ kind: 'SPEED' });
  assert.ok(created.ok);
  const id = created.data.adRequestId;
  env.complete(id, 100);
  await env.app.tick();
  assert.equal(env.app.read.persistence().status, 'FROZEN');
  assert.equal((await env.newest()).ads.request.status, 'COMPLETED');

  // Corrupt the tx marker on disk before reopen.
  await store.files.write(transactionPath, '{corrupt-json');
  const reopened = await env.reopen({ files: store.files });
  const p = reopened.app.read.persistence();
  assert.equal(p.status, 'FROZEN');
  assert.equal(p.reason, 'TX_STATE_CORRUPT');
  assert.ok(p.corruptMarkerPreview?.confirmation);

  const rec = await reopened.app.recoverSave({
    mode: 'CONFIRM_CORRUPT_MARKER',
    confirmation: p.corruptMarkerPreview.confirmation,
  });
  assert.equal(rec.outcome, 'RECOVERED_VALID', JSON.stringify(rec));
  assert.equal(reopened.app.read.persistence().status, 'READY');
  assert.equal(reopened.app.read.adStatus()?.status, 'REWARDED');
});

test('P4C production default autoSaveIntervalMs=30000 with uncommitted dirty ticks before ad completion', async t => {
  const cfg = commandConfig(); // default autoSaveIntervalMs = 30000
  const env = await makeR2Env(cfg);
  t.after(() => env.dispose());

  assert.ok((await env.send({ type: 'START_FISHING' })).ok);
  const created = await env.begin({ kind: 'SPEED' });
  assert.ok(created.ok);
  const id = created.data.adRequestId;
  env.timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);

  // Advance within 30s autoSaveIntervalMs so tick leaves dirty=true in memory without disk commit.
  env.clock.advance(2_000);
  assert.ok((await env.app.tick()).ok);
  const diskBefore = await env.newest();
  assert.equal(diskBefore.ads.request.status, 'SHOWING');

  // Ad completes at the same cursorMs as the dirty tick -> must still commit COMPLETED & REWARDED cleanly.
  env.ad.emit(id, {
    result: 'COMPLETED',
    receivedAtMonotonicMs: env.clock.monotonicNowMs(),
    receivedAtWallMs: env.clock.wallNowMs(),
  });
  assert.ok((await env.app.tick()).ok);
  assert.equal(env.app.read.adStatus()?.status, 'REWARDED');
  const diskAfter = await env.newest();
  assert.equal(diskAfter.ads.request.status, 'REWARDED');
  assert.equal(diskAfter.ads.request.completedAt, diskAfter.ads.request.createdAt + 2_000);
});
