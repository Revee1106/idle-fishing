# FE-001-REWORK-02 Implementation Report

## 1. Task & Baseline Identity

- **Task**: `FE-001-REWORK-02` — 四项定点缺陷整改（关闭 R2 独立复验中仍开放的 `R2-01` / `R1-01`、`R2-02` / `R1-02`、`R2-03` / `R1-05`、`R2-04` / `R1-13` 及其直接关联不变量）
- **Executor**: Gemini High (Frontend Development Engineer)
- **Repository**: `https://github.com/Revee1106/idle-fishing.git`
- **Independent Workspace**: `E:\idle-fishing-fe001-rework02` (`core.autocrlf=false`, `core.longpaths=true`)
- **Local Branch**: `dev/fe-001`
- **Fixed Development Baseline (`HEAD`, unchanged)**: `e59922025a16107b6b5019a43f09d090e81190da` (`candidate/fe-001-rework01` & remote `dev/fe-001`)
- **Original FE-001 Candidate**: `b930b71e0ae89bd7c08eb5df2d8fa2f6aeb41208`
- **R1 Audit Archive**: `bff45e023e8446641eade50379213fca7d99ab7f` (`archive/fe-001-r1-review`)
- **R2 Audit Archive**: `1be7f55b97bf61f3e51e0163ea3e84a595a86094` (`archive/fe-001-r2-review`)
  - Extracted via `git archive` to read-only scratch copy (zero merge into dev branch).
  - Verified `reports/review/FE-001-R2/EVIDENCE_MANIFEST.sha256` SHA-256 = `5808ae519dea8af8ff8bceb1769571738135b5485e71938e08056c27426e0371` (**62 files**, **61/61 raw-byte evidence matches**).
- **Public Contract Handoff**: `250f377f9df3ce8d1a4312f097268a51f61965ec`
- **Formal Design Baseline**: `94a306f2f1e1a4a8ae4d6b6e881a1c62dba44f26`

## 2. File Ownership & Modified Files

Only authorized frontend source and frontend FE-001 test files were modified:

| File | Work Package | Summary of Targeted Changes |
|---|---|---|
| `apps/game-client/assets/scripts/app/FormalAppController.ts` | A (`R2-01`), B3 (`R2-03`), C (`R2-04`) | Replaced bare shared in-flight booleans with monotonic owned operation tokens (`ActiveOperationOwner = { token, kind }`, `activeInitPromise = { token, promise }`, `acquireOperation` / `releaseOperation` / `isOperationOwner`), releasing ONLY the active owner before `syncFromReadApi()` so synchronous subscriber re-entry keeps its new lock and old `finally` blocks never clear a successor's lock; pre-computed `commandNotices` and post-recovery `liveAfter`/`reconfirmKey` before releasing ownership so hypothetical read/parse faults still unwind cleanly in `catch`; unified `isStandardRecoveryEligible(persistence)` (`status === 'FROZEN' && reason !== 'TX_STATE_CORRUPT'`) between `canRecoverStandard` and `recoverStandard()` with live `ReadApi.persistence()` re-check; deleted `overrideCorruptPreview` from `SyncOverrides` so `corruptMarkerPreview` is always derived solely from live `ReadApi.persistence()`; added `previewsExactlyMatch()` + `resolveActiveReconfirmationKey()` comparing full preview identity & 7-field confirmation binding so late/obsolete `CONCURRENT_RECOVERY_STATE_CHANGED` receipts never overwrite live targets or revive stale prompts; upgraded `computeCorruptPreviewKey()` to `JSON.stringify([...])` with full 7-field binding. |
| `apps/game-client/assets/scripts/ui/FormalShellView.ts` | B1/B2 (`R2-02`) | Replaced bare armed fields with full one-shot `CorruptConfirmGesture` state machine binding `gestureId`, `viewInstanceId`, input `source`, `touchId`, `sawTouchStart`/`sawMouseDown`, `previewKey`, `confirmation`, and irreversible `status: 'ARMED' | 'CANCELLED' | 'CONSUMED'`; wired both node-level (`TOUCH_START/MOVE/CANCEL`, `MOUSE_DOWN/MOVE/LEAVE`) and Cocos cross-platform `input`-level (`TOUCH_MOVE/END/CANCEL`, `MOUSE_MOVE/UP`) hit-test revocation (`UITransform.hitTest(location, windowId)`), plus platform `HIDE` (`RuntimeLifecycleProvider`), `controller.subscribe` preview/gate invalidation, viewport resize, `dispose()` teardown, and guarded Web DOM defense-in-depth (`window blur`/`pointercancel`, `GameCanvas mouseleave`, and emulated-touch compatibility mouse suppression when a DOM touch is invalidated by `HIDE`/preview drift before synthetic `mousedown`); verified zero DOM-only breakage on WeChat static build. |
| `tests/frontend/fe-001/fe001-shell.test.ts` | A, B3, C | Preserved all 23 existing tests and added 5 comprehensive zero-backend-gate `ControlledApi` regression tests (`28/28` total) covering `X01` & all A3 sync re-entry boundaries (success/failure/sync throw/async reject/recovery<->command/init promise/double `DELETED` `BUSY`/destroy), `X02` live standard recovery gating (`TX_STATE_CORRUPT`/`READY`/`DELETED`/valid `STANDARD`), and `X04` + all C1–C3 projection authority boundaries (live `B` vs `C`, generation change, non-drift failure, `READY`/`DELETED`, standard & corrupt recovery paths). |
| `tests/frontend/fe-001/verify-fe001-web.mjs` | B1/B2, B3 | Preserved all 6 original Web E2E assertions, updated default `--out-dir` to `reports/frontend/FE-001-REWORK-02/evidence/fe-web` (keeping `FE-001-REWORK-01/` untouched), and added 3 real Chrome CDP pointer & touch regression suites (`9/9` total) using a zero-backend-gate `ControlledApi` inside the compiled Web bundle covering mouse leave+reenter, canvas leave, mouse+`HIDE`, valid normal mouse click, touch leave+reenter, `touchCancel`, touch+`HIDE`, fresh touch exact credential, stale standard recovery button under silent `TX_STATE_CORRUPT`, and valid standard recovery click. |

Zero modifications were made to:
- `packages/` (`contracts`, `game-core`, `game-config`, `game-application`)
- `docs/`, `config/`, root `package.json`, `package-lock.json`, `tsconfig*.json`
- `ShellNavigation.ts`, `ViewportSafeArea.ts`, `FormalAppEntry.ts`, `Boot.scene`, `BootEntry.ts`, and all S0 source & test files
- Frozen `reports/frontend/FE-001/`, `reports/frontend/FE-001-REWORK-01/`, `reports/integration/`, and all other historical workspaces

## 3. Root Causes & Architectural Invariants

### 3.1 Work Package A (`R2-01` / `R1-01` — Async Operation Ownership)
- **Root Cause**: `FormalAppController` previously stored bare booleans (`commandInFlight`, `initInFlight`, `recoveryInFlight`, `startNewGameInFlight`) and unconditionally reset them in `finally`. When Command A (`seq=4`) cleared `commandInFlight = false` and invoked `syncFromReadApi()`, a synchronous subscriber dispatched Command B (`seq=5`), setting `commandInFlight = true`; Command A's `finally` then unconditionally set `commandInFlight = false`, letting Command C also dispatch with duplicate `seq=5` (`[4, 5, 5]`).
- **Invariant Enforced**:
  - Single owned slot `activeOp: { token: number; kind: 'INIT' | 'COMMAND' | 'RECOVERY' | 'NEW_GAME' } | null` and owned `activeInitPromise: { token: number; promise } | null`.
  - `releaseOperation(token)` mutates `activeOp` / `activeInitPromise` **only** when `token` matches the current owner.
  - All fallible pre-publication work (`convertCommandReplyNotices`, post-recovery `read.persistence()`, `resolveActiveReconfirmationKey`) executes **before** `releaseOperation(opToken)`, which executes **immediately before** `syncFromReadApi()`.
  - `publishOperationStarted(kind)` disables all 4 `can*` gates atomically and re-checks `!this.destroyed && this.isOperationOwner(opToken)` before invoking `ApplicationApi`.
  - `updateState()` checks `if (this.destroyed) break` inside listener iteration so destruction during callback stops further publication.

### 3.2 Work Package B (`R2-02` / `R1-02` & `R2-03` / `R1-05` — Recovery Authorization)
- **Root Cause (`R2-02`)**:
  - Cocos Creator 3.8.8 `Button._onTouchMove` updates visual scale on leave/reenter but preserves `this._pressed = true` and still emits `Button.EventType.CLICK` on release inside the button.
  - Furthermore, Cocos `NodeEventProcessor._handleMouseMove` only emits `Node.EventType.MOUSE_LEAVE` if `previousMouseIn` was already `true` (a direct press without prior hover never fires `MOUSE_LEAVE`).
  - Therefore `FormalShellView` previously only cancelled on `TOUCH_CANCEL` or preview drift, allowing press -> drag to `(1, 1)` -> drag back -> release (`XW03`) to emit a valid confirmation.
- **Invariant Enforced (`R2-02`)**:
  - Every press creates an owned one-shot `CorruptConfirmGesture` (`gestureId`, `viewInstanceId`, `source`, `touchId`, `sawTouchStart`, `sawMouseDown`, `previewKey`, `confirmation`, `status`).
  - Both node-level (`TOUCH_MOVE`, `MOUSE_MOVE`, `MOUSE_LEAVE`, `TOUCH_CANCEL`) and global Cocos `input`-level (`TOUCH_MOVE`, `MOUSE_MOVE`, `TOUCH_END`, `TOUCH_CANCEL`, `MOUSE_UP`) listeners continuously check `UITransform.hitTest(location, windowId)`. Leaving the button permanently marks `status = 'CANCELLED'` and nulls `confirmation`.
  - Paired compatibility events from the same physical press (`TOUCH_START` + `MOUSE_DOWN`) deduplicate via `sawTouchStart`/`sawMouseDown` and can never double-arm or resurrect a cancelled gesture.
  - Preview change (`A -> B -> A`), gate invalidation, platform `HIDE`, viewport resize, canvas leave, window blur/pointercancel, and view `dispose()`/`onDestroy` all permanently invalidate the active gesture.
  - All node, `input`, `view`, `platformLifecycle`, and guarded Web DOM listeners detach idempotently in `dispose()`.
- **Root Cause (`R2-03`)**: `recoverStandard()` previously checked only `livePersistence.status !== 'FROZEN'`, omitting `livePersistence.reason !== 'TX_STATE_CORRUPT'`.
- **Invariant Enforced (`R2-03`)**: Both `canRecoverStandard` and `recoverStandard()` share `isStandardRecoveryEligible(persistence) = persistence.status === 'FROZEN' && persistence.reason !== 'TX_STATE_CORRUPT'`. On live mismatch, `recoverStandard()` sends 0 `recoverSave` requests, calls `syncFromReadApi()` to refresh UI projection, and returns `FAILED` (`TX_STATE_CORRUPT` or `PENDING_RECOVERY_REQUIRED`) without auto-converting to `CONFIRM_CORRUPT_MARKER` or auto-replaying.

### 3.3 Work Package C (`R2-04` / `R1-13` — Recovery Projection Authority)
- **Root Cause**: `confirmCorruptMarkerRecovery()` and `recoverStandard()` passed `overrideCorruptPreview: result.corruptMarkerPreview ?? extractActiveCorruptPreview(liveAfter)` into `syncFromReadApi()`, allowing an obsolete async reply carrying preview `B` to overwrite live `ReadApi` preview `C` and reactivate a prompt for `B`.
- **Invariant Enforced**:
  - Removed `overrideCorruptPreview` completely from `SyncOverrides`. `syncFromReadApi()` derives `corruptMarkerPreview` solely from live `persistence`.
  - `resolveActiveReconfirmationKey(liveAfter, result)` activates `activeReconfirmationPrompt` **only** when `result` is `FAILED / CONCURRENT_RECOVERY_STATE_CHANGED`, live `ReadApi` is `FROZEN / TX_STATE_CORRUPT` with a confirmable `livePreview`, and `previewsExactlyMatch(result.corruptMarkerPreview, livePreview)` verifies exact equality of `canConfirmRecovery`, `domain`, `identity.generation`, `identity.epoch`, `corruptMarkerSha256`, `verifiedRevision`, `slotsSnapshotSha256`, and all 7 `confirmation` binding fields (never comparing physical revision order).
  - Historical `lastRecovery` remains cleanly separated from live `activeReconfirmationPrompt`.

## 4. Contract, Build & Guardrail Compliance

- **Public Contracts**: `@idle-fishing/contracts` consumed strictly via `import type`; `npm run verify:contracts` **3/3 PASS**.
- **Production vs. Mock Isolation**: `FormalAppEntry.ts` untouched, zero mock imports, fail-closed `PRODUCTION_UNBOUND` verified in both Node and compiled Web bundle (`W02`).
- **Default S0 Boot**: Untouched (`W01` PASS in all Chrome suites; S0 Node **36/36**, S0 Chrome **40/40**, WeChat static audit **10/10**, Backend **82/82**).
- **Hard Stop**: Zero `commit`, `push`, `merge`, branch movement, or `FE-002` work performed.
