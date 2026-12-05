# FE-002-R3 Pending Retry Lifecycle Report (`NEW-03`)

## 1. Confirmed Defect (`FE002-R2-F01`)

On commit `f90abf1`, `retainAndPruneRetryRecord` unconditionally cleared `this.activeRetryRecords` whenever `res.ok === true`. When `seq 1` succeeded, `seq 2` failed with `SAVE_UNCERTAIN`, `recoverStandard()` rolled persistence back to `nextSeq = '2'`, and the caller replayed `seq 1`'s historical handle (`retryCommand(history)`):
- `FormalAppController` evicted `seq 2` (`pendingUncertain: true`) from `activeRetryRecords` and replaced `lastCommand` with `seq 1`.
- Re-running Codex's `retry-extra.mjs` reproduced this RED failure (`EXIT=1`, `evidence/red/new-03-retry-extra-red.log`).

## 2. Root-Cause Fix (`FormalAppController.ts`)

1. **Separated Recent Receipt vs. Pending Uncertain Retry State**:
   - Kept `state.lastCommand` as the feedback for the latest command operation.
   - Added `state.pendingRetryCommand: PendingRetryCommandContext | null` (`seq`, `expectedRevision`, `commandType`, `envelope`, `retryHandle`) and `retryPendingCommand()` on `FormalAppController`.
   - Callers never need to hold an external JS reference to `seq 2` across `recoverStandard()` or historical replays.
2. **Authoritative Release Predicate (`retainAndPruneRetryRecord`)**:
   - An unresolved `pendingUncertain` record stays retained across historical idempotent replays (`res.ok === true` with `recordSeq < pendingSeq`), `BUSY` / `NOT_RUNNING` transient blocks, failed/rejected commands, and untrusted envelope rejections.
   - Released ONLY when:
     - the pending record itself reaches a definitive non-transient outcome (`res.ok === true` or deterministic rejection such as `COMMAND_CONFLICT`),
     - a newer committed `READY` transaction supersedes it (`res.ok === true && recordSeq >= existingSeq && snap.meta.nextSeq > existingSeq`), or
     - `revokeAllRetryContexts()` invalidates the session on delete / `startNewGame` / generation-epoch drift / `destroy`.

## 3. Red vs. Green Comparison (Real BE-008 Engine)

### 3.1 Codex `retry-extra.mjs` Comparison
- **RED (`f90abf1`, `evidence/red/new-03-retry-extra-red.log`)**: `EXIT=1` (`afterReplay` evicted `seq 2`).
- **GREEN (`34a4158`, `evidence/green/new-03-retry-extra-green.log`)**: `EXIT=0`:
  - `1200` commands (`30` passed, `1170` deterministic failures): `max = 1`, `refs = 48`, `collected = 48`.
  - `3000` commands (`30` passed, `2970` deterministic failures): `max = 1`, `refs = 118`, `collected = 118`.
  - `historical-retry`:
    - `beforeReplay`: `[{"seq":"2","pending":true,"sessionRevoked":false}]`
    - `afterReplay`: `[{"seq":"2","pending":true,"sessionRevoked":false},{"seq":"1","pending":false,"sessionRevoked":false}]`
    - `final` (after `seq 2` retry): `[{"seq":"2","pending":false,"sessionRevoked":false}]` (`goldDelta: "-10"`, `revision: "2"`).

### 3.2 Dedicated R3 Verification (`R3-01-01..04`, `evidence/green/06-fe002-r3-node.log`)
- **`R3-01-01`**: Reproduces `seq 1` (`gold='290'`) -> `seq 2` `SAVE_UNCERTAIN` -> `FROZEN` rejection -> `recoverStandard()` -> `3x` `seq 1` historical replays (`pendingRetryCommand.seq === '2'` preserved) -> untrusted replay rejected -> `controller.retryPendingCommand()` succeeds cleanly (`gold='280'`, `revision='2'`, `nextSeq='3'`, `pendingRetryCommand=null`, `retained=1`), plus `COMMAND_CONFLICT` release when a separate `dispatchCommand` consumed `seq 3` on BE-008.
- **`R3-01-02`**: Verifies frozen immutable `pendingRetryCommand.envelope` retries safely via `dispatchCommandWithEnvelope`.
- **`R3-01-03`**: Verifies delete + `startNewGame` revokes both old pending and old historical handles with `0` `app.dispatch` calls (`STALE_COMMAND`, `gold='300'`, `retained=0`).
- **`R3-01-04`**: Verifies `3,000` continuous commands maintain `max=1` and GC reclaim `>= 80%` sampled `WeakRef` handles (`118/118` in `retry-extra`).
