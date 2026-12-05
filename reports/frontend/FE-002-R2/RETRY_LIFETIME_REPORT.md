# FE-002-R2 Retry Lifecycle & Memory Report (`NEW-03`)

## 1. Root Cause Confirmed on `5ada1ef`

In `5ada1ef`, `FormalAppController` stored every issued `InternalRetryRecord` inside a strong `Set<InternalRetryRecord>` (`activeRetryRecords`), only clearing entries on delete/new-game/destroy. Within a single generation, `activeRetryRecords.size` scaled linearly `1:1` with executed commands:
- **Red Probe (`evidence/red/new-03-retry-growth-red.json`)**:
  - `N = 200`: `records = 200`, `heapDeltaBytes = 1,233,360`, `recordsAfterNewGame = 0`
  - `N = 800`: `records = 800`, `heapDeltaBytes = 1,268,704`, `recordsAfterNewGame = 0`
  - `N = 1,200`: `records = 1,200`, `heapDeltaBytes = 808,360`, `recordsAfterNewGame = 0`

## 2. Lifecycle & Memory Architecture (`FormalAppController.ts`)

1. **Generation-Level Revocation Token (`RetrySessionToken`)**:
   - Controller holds `currentRetrySession: { revoked: boolean }` and binds it onto each `InternalRetryRecord` stored in `retryContexts: WeakMap<object, InternalRetryRecord>`.
   - `revokeAllRetryContexts()` flips `this.currentRetrySession.revoked = true` and allocates a new `{ revoked: false }` token in **O(1)** time, immediately revoking all handles/envelopes issued during that session—even if dropped from `activeRetryRecords` and still referenced externally.
2. **Bounded Active Retention (`retainAndPruneRetryRecord`)**:
   - `activeRetryRecords` retains only at most:
     - the latest command record, plus
     - any unresolved `SAVE_UNCERTAIN` / `DISPATCH_EXCEPTION` / `FROZEN` record (evicted once retried/committed or superseded by a newer committed command).
   - Once the controller replaces `state.lastCommand` with a newer command, `FormalAppController` holds zero strong references to older handles/envelopes, allowing V8 GC to reclaim `WeakMap` keys immediately.
3. **Preserved Semantic Guarantees (`ORIG-02`)**:
   - Same-generation caller-held older `retryHandle` (`seq = 1` replayed after `seq = 2..5`) routes to BE-008 `app.dispatch` and returns authentic backend `STALE_COMMAND` (`NEW-03-02`).
   - Same-generation `SAVE_UNCERTAIN -> FROZEN -> recoverStandard() -> retryCommand(handle)` replays safely once (`NEW-03-03`).
   - Cross-generation (`confirmDelete -> startNewGame`), destroy, generation drift, tampered envelope, unknown origin, and cross-controller attempts fail with 0 `app.dispatch` calls (`fe-002-r1` 11/11 PASS + `NEW-03-02`).

## 3. Green Verification Results (`evidence/green/new-03-retry-growth-green.json`)

Executed with Node `--expose-gc` on compiled `FormalAppController.js`:

| Command Count (`N`) | Retained Records (`getRetainedRetryRecordCount()`) | Heap Delta (bytes) | Records After `startNewGame()` | WeakRef Dropped Handles GC |
| --- | --- | --- | --- | --- |
| `200` | **1** | `1,139,200` | `0` | >= 80% reclaimed (`NEW-03-01` PASS) |
| `800` | **1** | `841,568` | `0` | - |
| `1,200` | **1** | `182,256` | `0` | >= 80% reclaimed (`NEW-03-01` PASS) |
| `3,000` | **1** | `381,608` | `0` | >= 80% reclaimed (`NEW-03-01` PASS) |
