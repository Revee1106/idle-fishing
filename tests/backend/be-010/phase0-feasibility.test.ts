import assert from 'node:assert/strict';
import test from 'node:test';
import { mapAdReceipt } from '../../../packages/game-application/src/ad-time.ts';

const anchor = { generation: 1, anchorLogical: 1_000, anchorMono: 10_000, wall: 1_700_000_000_000 };

test('Phase 0 TIME: a foreground receipt maps exactly through its anchor generation', () => {
  const mapping = mapAdReceipt(
    { result: 'COMPLETED', receivedAtMonotonicMs: 10_250, receivedAtWallMs: 1_700_000_000_250 },
    [anchor], undefined, 50, 0,
  );
  assert.deepEqual(mapping, { ok: true, logical: 1_250 });
});

test('Phase 0 TIME: a background receipt maps exactly through the offline interval', () => {
  const mapping = mapAdReceipt(
    { result: 'COMPLETED', receivedAtWallMs: 1_700_000_000_400, receivedAtMonotonicMs: 10_400 },
    [], { sessionId: 's', startedAt: 1_000, allowanceMs: 500, startWall: 1_700_000_000_000, startMono: 10_000 }, 50, 0,
  );
  assert.deepEqual(mapping, { ok: true, logical: 1_400 });
});

test('Phase 0 TIME: the offline fishing allowance is not an ad-validity bound', () => {
  const mapping = mapAdReceipt(
    { result: 'COMPLETED', receivedAtWallMs: 1_700_000_000_900 },
    [], { sessionId: 's', startedAt: 1_000, allowanceMs: 100, startWall: 1_700_000_000_000, startMono: 10_000 }, 50, 0,
  );
  assert.deepEqual(mapping, { ok: true, logical: 1_900 });
});

test('Phase 0 TIME: a receipt outside every anchor interval is not mapped from the foreground', () => {
  const closed = { generation: 1, anchorLogical: 1_000, anchorMono: 10_000, wall: 1_700_000_000_000, endMono: 10_200 };
  assert.deepEqual(
    mapAdReceipt(
      { result: 'COMPLETED', receivedAtMonotonicMs: 10_250, receivedAtWallMs: 1_700_000_000_250 },
      [closed], undefined, 50, 0,
    ),
    { ok: false, reason: 'AD_TIME_UNVERIFIED' },
  );
});

test('Phase 0 TIME: missing or inconsistent evidence never fabricates a logical time', () => {
  assert.deepEqual(
    mapAdReceipt({ result: 'COMPLETED' }, [anchor], undefined, 50, 0),
    { ok: false, reason: 'AD_TIME_UNVERIFIED' },
  );
  assert.deepEqual(
    mapAdReceipt(
      { result: 'COMPLETED', receivedAtMonotonicMs: 10_250, receivedAtWallMs: 1_700_000_002_000 },
      [anchor], undefined, 50, 0,
    ),
    { ok: false, reason: 'AD_TIME_UNVERIFIED' },
  );
  assert.deepEqual(
    mapAdReceipt(
      { result: 'COMPLETED', receivedAtMonotonicMs: 10_250, receivedAtWallMs: 1_700_000_000_250 },
      [anchor], undefined, 50, 1_700_000_001_000,
    ),
    { ok: false, reason: 'AD_TIME_UNVERIFIED' },
  );
});

test('Phase 0 TIME: a receipt after expiresAt is mapped (never clamped) and rejected by the caller', () => {
  const expiresAt = 1_100;
  const mapping = mapAdReceipt(
    { result: 'COMPLETED', receivedAtMonotonicMs: 10_250, receivedAtWallMs: 1_700_000_000_250 },
    [anchor], undefined, 50, 0,
  );
  assert.ok(mapping.ok);
  assert.ok(mapping.logical > expiresAt);
});

test('Phase 0 TIME: an anchor rebuild keeps earlier evidence mappable through the old generation', () => {
  const rebuilt = { generation: 2, anchorLogical: 2_000, anchorMono: 20_000, wall: 1_700_000_010_000 };
  const mapping = mapAdReceipt(
    { result: 'COMPLETED', receivedAtMonotonicMs: 10_250, receivedAtWallMs: 1_700_000_000_250 },
    [anchor, rebuilt], undefined, 50, 0,
  );
  assert.deepEqual(mapping, { ok: true, logical: 1_250 });
});
