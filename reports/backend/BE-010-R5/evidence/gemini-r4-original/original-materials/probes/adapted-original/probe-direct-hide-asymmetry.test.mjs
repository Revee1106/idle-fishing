import assert from 'node:assert/strict';
import test from 'node:test';
import { commandConfig } from 'file:///E:/idle-fishing-review-be010-gemini-r4/tests/backend/be-008/fixtures.ts';
import { FakeLifecycle, flush, makeR2Env } from 'file:///E:/idle-fishing-review-be010-gemini-r4/tests/backend/be-010/r2-fixtures.ts';

test('P5A direct onHide() vs lifecycle.emit(HIDE): direct path leaves foreground anchor open in background', async t => {
  const cfg = commandConfig();
  for (const mode of ['lifecycle', 'direct']) {
    const lifecycle = mode === 'lifecycle' ? new FakeLifecycle() : undefined;
    const env = await makeR2Env(cfg, lifecycle ? { lifecycle } : {});
    t.after(() => env.dispose());

    const created = await env.begin({ kind: 'SPEED' });
    assert.ok(created.ok);
    const id = created.data.adRequestId;
    env.timers.runDelay(0);
    assert.ok((await env.app.tick()).ok);

    env.clock.advance(1_000);
    if (lifecycle) {
      lifecycle.emit('HIDE');
      await env.app.tick();
    } else {
      assert.ok((await env.app.onHide()).ok);
    }
    const hidden = await env.newest();
    assert.ok(hidden.offline, `${mode} opened offline session`);

    // Simulate background sleep: wall clock advances 120s (ad expired!), monotonic clock only +200ms,
    // and platform delivers monotonic-only result.
    env.clock.wall += 120_000;
    env.clock.mono += 200;
    env.ad.emit(id, {
      result: 'COMPLETED',
      receivedAtMonotonicMs: env.clock.monotonicNowMs(),
    });
    await flush(2);
    assert.ok((await env.app.onShow()).ok);
    await flush(4);
    const final = await env.newest();
    console.log(`P5A mode=${mode}`, JSON.stringify({
      status: final.ads.request.status,
      failureCode: final.ads.request.failureCode,
      completedAt: final.ads.request.completedAt,
    }));
  }
});
