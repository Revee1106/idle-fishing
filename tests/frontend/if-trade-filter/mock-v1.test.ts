import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import type {
  CatchFilterView,
  ErrorCode,
  PersistenceView,
  ReadApi,
  Result,
  RunState,
} from '@idle-fishing/contracts';
import {
  ERROR_CODE_TEXT,
  formatErrorCode,
} from '../../../apps/game-client/assets/scripts/app/ErrorMessages';
import { MockApplicationApi } from '../../../apps/game-client/assets/scripts/testing/MockApplicationApi';

function assertCatchFilterError(
  read: ReadApi,
  expectedCode: 'NOT_RUNNING' | 'UNSUPPORTED_FEATURE'
): void {
  const result: Result<CatchFilterView> = read.catchFilter();
  assert.equal(result.ok, false);
  if (result.ok) {
    assert.fail('V1 MockApplicationApi must never fake a V2 CatchFilterView');
  }
  assert.equal(result.error.code, expectedCode);
  assert.equal(result.error.retryable, false);
}

describe('IF-TRADE-FILTER DEC-01 V1 frontend compatibility', () => {
  it('returns NOT_RUNNING with zero side effects when mock has no readable state', () => {
    const cases: ReadonlyArray<{
      readonly label: string;
      readonly runState?: RunState;
      readonly persistence?: PersistenceView;
    }> = [
      { label: 'default INITIALIZING' },
      { label: 'MIGRATING', runState: 'MIGRATING', persistence: { status: 'INITIALIZING' } },
      { label: 'OFFLINE_SETTLING', runState: 'OFFLINE_SETTLING', persistence: { status: 'INITIALIZING' } },
      {
        label: 'RECOVERING + FROZEN',
        runState: 'RECOVERING',
        persistence: {
          status: 'FROZEN',
          reason: 'PENDING_RECOVERY_REQUIRED',
          confirmedFloor: '1',
        },
      },
      { label: 'DELETED + DELETED', runState: 'DELETED', persistence: { status: 'DELETED' } },
      {
        label: 'ERROR + FROZEN',
        runState: 'ERROR',
        persistence: {
          status: 'FROZEN',
          reason: 'SAVE_CORRUPT',
          confirmedFloor: '1',
        },
      },
      {
        label: 'RUNNING without READY persistence',
        runState: 'RUNNING',
        persistence: { status: 'INITIALIZING' },
      },
    ];

    for (const scenario of cases) {
      const mock = new MockApplicationApi(
        scenario.runState || scenario.persistence
          ? {
              initialRunState: scenario.runState,
              initialPersistence: scenario.persistence,
            }
          : undefined
      );
      const read: ReadApi = mock.read;
      const metaBefore = read.commandMetadata();
      const persistenceBefore = read.persistence();

      assertCatchFilterError(read, 'NOT_RUNNING');

      assert.equal(mock.calls.length, 0, `${scenario.label}: catchFilter must not record write calls`);
      assert.deepEqual(read.commandMetadata(), metaBefore, `${scenario.label}: metadata must stay unchanged`);
      assert.deepEqual(read.persistence(), persistenceBefore, `${scenario.label}: persistence must stay unchanged`);
    }
  });

  it('returns UNSUPPORTED_FEATURE when V1 mock is ready and toggles across lifecycle transitions', async () => {
    const mock = new MockApplicationApi();
    const read: ReadApi = mock.read;

    assertCatchFilterError(read, 'NOT_RUNNING');

    const initResult = await mock.initialize();
    assert.equal(initResult.ok, true);

    const callsAfterInit = mock.calls.length;
    const metaAfterInit = read.commandMetadata();
    const persistenceAfterInit = read.persistence();

    assertCatchFilterError(read, 'UNSUPPORTED_FEATURE');
    assert.equal(mock.calls.length, callsAfterInit);
    assert.deepEqual(read.commandMetadata(), metaAfterInit);
    assert.deepEqual(read.persistence(), persistenceAfterInit);

    const hideResult = await mock.onHide();
    assert.equal(hideResult.ok, true);
    assert.equal(read.commandMetadata().runState, 'BACKGROUND');
    assertCatchFilterError(read, 'UNSUPPORTED_FEATURE');

    const showResult = await mock.onShow();
    assert.equal(showResult.ok, true);
    assert.equal(read.commandMetadata().runState, 'RUNNING');
    assertCatchFilterError(read, 'UNSUPPORTED_FEATURE');

    const deleteChallenge = await mock.requestDelete();
    assert.equal(deleteChallenge.ok, true);
    if (!deleteChallenge.ok) {
      assert.fail('requestDelete must succeed in ready mock');
    }
    const deleteResult = await mock.confirmDelete(deleteChallenge.data.token);
    assert.equal(deleteResult.ok, true);
    assertCatchFilterError(read, 'NOT_RUNNING');

    const newGameResult = await mock.startNewGame();
    assert.equal(newGameResult.ok, true);
    assertCatchFilterError(read, 'UNSUPPORTED_FEATURE');
  });

  it('maps FILTER_VERSION_CONFLICT in ERROR_CODE_TEXT and formatErrorCode', () => {
    const code: ErrorCode = 'FILTER_VERSION_CONFLICT';
    const text = ERROR_CODE_TEXT[code];
    assert.equal(typeof text, 'string');
    assert.ok(text.trim().length > 0);
    assert.equal(formatErrorCode(code), text);
    assert.notEqual(formatErrorCode(code), `操作失败（${code}）`);
  });
});
