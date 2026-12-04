/**
 * BE-008 dist consumption proof: the Node dist chain and the emitted Cocos ESM
 * chain must run the same real application protocol with identical results.
 * This does NOT claim a WeChat real-device run.
 */
import assert from 'node:assert/strict';
import * as nodeApplication from '@idle-fishing/game-application';
import * as nodeEngine from '@idle-fishing/game-core/engine';
import * as cocosApplication from '../../../packages/game-application/dist/cocos/index.mjs';
import * as cocosEngine from '../../../packages/game-core/dist/cocos/engine/index.mjs';
import { commandConfig, versionsFor } from './fixtures.ts';

class DistClock {
  constructor(start) {
    this.wall = start;
    this.mono = 0;
  }
  wallNowMs() {
    return this.wall;
  }
  monotonicNowMs() {
    return this.mono;
  }
  advance(ms) {
    this.wall += ms;
    this.mono += ms;
  }
}

class DistIdentity {
  constructor() {
    this.counter = 0;
  }
  newId() {
    this.counter += 1;
    return `dist.id.${this.counter}`;
  }
  seed32() {
    return 89;
  }
}

class DistSave {
  constructor() {
    this.loadResult = { kind: 'EMPTY' };
    this.revision = 0n;
    this.committed = null;
    this.commitCount = 0;
  }
  async beginEpoch(epoch) {
    this.epoch = epoch;
    this.revision = 0n;
    this.committed = null;
    return { ok: true, data: undefined };
  }
  async load() {
    return this.loadResult;
  }
  async commit(state) {
    this.commitCount += 1;
    this.revision += 1n;
    this.committed = {
      epoch: state.saveEpoch,
      revision: this.revision.toString(),
      state: JSON.parse(JSON.stringify(state)),
    };
    return { kind: 'COMMITTED', revision: this.revision.toString() };
  }
  async recover() {
    if (!this.committed) return { outcome: 'FAILED', reason: 'IO_UNAVAILABLE' };
    return {
      outcome: 'RECOVERED_VALID',
      save: {
        kind: 'VALID', state: JSON.parse(JSON.stringify(this.committed.state)), schemaVersion: 1,
        epoch: this.committed.epoch, revision: this.committed.revision, recovered: false,
      },
    };
  }
  async clear() {
    return { ok: true, data: undefined };
  }
}

function unwrap(result) {
  assert.ok(result.ok, JSON.stringify(result));
  return result.data;
}

async function run(runtime, engineRuntime, label) {
  const cfg = commandConfig();
  const clock = new DistClock(cfg.world.anchorRealMs);
  const save = new DistSave();
  const app = runtime.createGameApplication({
    versions: versionsFor(cfg),
    engine: engineRuntime.createProductionFishingEngine(),
    save,
    clock,
    identity: new DistIdentity(),
    storageDomain: `dist.domain.${label}`,
  });
  const init = unwrap(await app.initialize());
  assert.equal(init.state, 'RUNNING');
  assert.equal(app.read.persistence().status, 'READY');

  const meta = app.read.commandMetadata();
  const buyEnvelope = {
    seq: meta.nextSeq,
    expectedRevision: meta.revision,
    command: { type: 'BUY', offerId: 'offer.bait', quantity: '2' },
  };
  const buy = unwrap(await app.dispatch(buyEnvelope));
  assert.equal(buy.goldDelta, '-20');
  const replay = unwrap(await app.dispatch(JSON.parse(JSON.stringify(buyEnvelope))));
  assert.deepEqual(replay, buy, 'the stored receipt is replayed without a second charge');

  const meta2 = app.read.commandMetadata();
  const start = unwrap(await app.dispatch({
    seq: meta2.nextSeq, expectedRevision: meta2.revision, command: { type: 'START_FISHING' },
  }));
  assert.equal(start.changed, true);
  clock.advance(2500);
  assert.ok((await app.tick()).ok);

  const page = app.read.fish({ limit: 5, sort: 'TIME_DESC' });
  assert.ok(page.ok);
  const ad = await app.dispatch({
    seq: app.read.commandMetadata().nextSeq,
    expectedRevision: app.read.commandMetadata().revision,
    command: { type: 'BEGIN_AD', target: { kind: 'SPEED' } },
  });
  assert.equal(ad.ok, false);
  assert.equal(ad.error.code, 'AD_UNAVAILABLE');

  return {
    label,
    player: app.read.player(),
    statistics: app.read.statistics().counts,
    fishIds: page.data.items.map((item) => item.id),
    buyReply: buy,
    commits: save.commitCount,
    revision: app.read.commandMetadata().revision,
  };
}

const node = await run(nodeApplication, nodeEngine, 'node');
const cocos = await run(cocosApplication, cocosEngine, 'cocos');
cocos.label = node.label;
assert.deepEqual(cocos, node);

console.log(JSON.stringify({
  nodeDist: 'PASS',
  cocosEsmLoadedByNode: 'PASS',
  application: 'REAL',
  settlement: 'REAL',
  buyReply: node.buyReply,
  gold: node.player.gold,
  successes: node.statistics.successes,
  fishIds: node.fishIds,
  commits: node.commits,
  revision: node.revision,
}, null, 2));
