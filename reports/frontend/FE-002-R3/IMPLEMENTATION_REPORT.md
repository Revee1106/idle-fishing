# FE-002-R3 Implementation Report

## 0. Scope & Baselines

- **Task**: FE-002-R3 (`AUTHORIZED` for Gemini Neon High)
- **Workspace**: `E:\idle-fishing-frontend` (branch `dev/fe-002`)
- **Remediation Start Commit**: `f90abf15707bf9de3916d55e282c9459f5e038b8`
- **Code & Test Commit**: `34a4158`
- **Frozen BE-008 Baseline**: `90fb179b029bbe3a894118bfe2fd93d53eacec3d` (`146` files / `73` `.mjs` modules, `combinedManifestSha256=18e45170a07527915ed6707895a9c152a44c9e6f8b495bdcfee86e2853e60a0f`)
- **Strict Scope**: Targeted remediation of `NEW-03` (`FE002-R2-F01`) and `NEW-06` (`FE002-R2-F02`, `FE002-R2-F03`) only. Zero modifications to `packages/`, `config/`, `docs/`, `tests/backend/`, `reports/backend/`, historical `reports/frontend/FE-002/`, `FE-002-R1/`, `FE-002-R2/`, root `package.json`, root `tsconfig*.json`, or `package-lock.json`. Zero BE-009 integration.

---

## 1. Targeted Fixes

### 1.1 `R3-01 / NEW-03`: Distinct Pending Retry Context & Lifecycle (`FormalAppController.ts`)
- Added `PendingRetryCommandContext` and `readonly pendingRetryCommand: PendingRetryCommandContext | null` to `ShellViewState` in `apps/game-client/assets/scripts/app/FormalAppController.ts` so `lastCommand` (latest command receipt) and `pendingRetryCommand` (unresolved `SAVE_UNCERTAIN` retry context) are explicitly separated.
- Added `getActivePendingRetryRecord()`, `buildPendingRetryCommandView()`, and `retryPendingCommand()` so controllers retain and expose the original immutable `envelope` and `retryHandle` across `recoverStandard()`, historical idempotent replays, and non-settling failures without requiring external callers to retain a JS reference.
- Refactored `retainAndPruneRetryRecord(record, snap, res)`:
  - Non-pending historical/deterministic records remain bounded (`1` latest settled record, GC-friendly `WeakMap` + O(1) `RetrySessionToken` revocation).
  - Unresolved `pendingUncertain` records are preserved across other commands' `ok: true` historical replays, failures, `BUSY` / `NOT_RUNNING` transient blocks, and stale replays; they are cleared only when:
    1. `record === existing` settles with a definitive non-transient outcome (`res.ok === true` or deterministic non-transient error such as `COMMAND_CONFLICT` / business rejection),
    2. another committed transaction (`res.ok === true`, `recordSeq >= existingSeq`, `snap.persistence.status === 'READY'`, `snap.meta.nextSeq > existingSeq`) supersedes it authoritatively, or
    3. `revokeAllRetryContexts()` revokes the session on delete / `startNewGame` / generation-epoch change / `destroy`.

### 1.2 `R3-02 / NEW-06`: Fail-Closed Build & Declaration Cleanup (`build-cocos.mjs`, `prepare-cc-declarations.mjs`, `fe002-r2-tests.mjs`)
- **`apps/game-client/scripts/build-cocos.mjs`**:
  - Rejects unknown/unsafe targets and validates `outDir` strictly inside `apps/game-client/build/` BEFORE touching any files (`exit 2`).
  - Clears **only the validated target's** previous `outDir` upfront BEFORE sync script verification/execution, Cocos CLI existence check, staging, Cocos build, and post-build audits.
  - Wraps the entire sync, toolchain check, staging, Cocos invocation, artifact copy, and audit pipeline in a unified `try / catch / finally`: `catch` removes any partial/failed `outDir` and preserves exact non-zero exit status, while `finally` removes `.build-staging/<target>`. Sibling build targets are never disturbed.
- **`apps/game-client/scripts/prepare-cc-declarations.mjs`**:
  - Removed all `process.exit(...)` calls inside `ensureBe008RuntimeAndDeclarations()`, `resolveCocosExe()`, and `generateRealCocosDeclarations()`, replacing them with thrown errors carrying `.exitCode`.
  - Uses atomic staged declaration publish (`.staging` rename) plus `catch` removal of `temp/declarations` and `finally` cleanup of `.build-staging/typecheck-decl` and `.staging`, setting `process.exitCode` at the outermost top-level `catch`.
- **`tests/frontend/fe-002-r2/fe002-r2-tests.mjs`**:
  - Replaced silent early `return` on missing build prerequisites in `NEW-06-01` and `NEW-06-02` with explicit `assert.ok(...)` precondition assertions so missing artifacts fail closed.

### 1.3 New Dedicated R3 Suite (`tests/frontend/fe-002-r3/`)
- Created `tests/frontend/fe-002-r3/run-fe002-r3-tests.mjs` and `tests/frontend/fe-002-r3/fe002-r3-tests.mjs` (strict TS compile + `--expose-gc`, `5/5` tests PASS covering `R3-01-01..04` real BE-008 tests and `R3-02-01` complete 10-case build/declaration fault matrix + invalid-target pre-guard).
