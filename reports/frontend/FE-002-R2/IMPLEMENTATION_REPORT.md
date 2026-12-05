# FE-002-R2 Implementation Report

## 0. Scope & Baselines

- **Task**: FE-002-R2 (Authorized for Gemini Neon High)
- **Workspace**: `E:\idle-fishing-frontend` (branch `dev/fe-002`)
- **Remediation Start Commit**: `5ada1ef4b951a55e0129f0b494d29de85141c24e`
- **Original FE-002 Candidate**: `1d7e7e89145a3798fce03beed9ffad5b39eb9b6c`
- **Code/Test Commit**: `7b70cac`
- **Frozen BE-008 Baseline**: `90fb179b029bbe3a894118bfe2fd93d53eacec3d` (`combinedManifestSha256=18e45170a07527915ed6707895a9c152a44c9e6f8b495bdcfee86e2853e60a0f`, 146 files / 73 `.mjs` modules)
- **Boundary Compliance**: Zero modifications to `packages/`, `config/`, `docs/`, `tests/backend/`, `reports/backend/`, `reports/frontend/FE-002/`, `reports/frontend/FE-002-R1/`, root `package.json`, root `tsconfig*.json`, or `package-lock.json`. Zero BE-009 integration. `ORIG-01`, `ORIG-02`, `ORIG-08` remain intact; `NEW-05` and `ORIG-03..07` remain deferred per authorization.

---

## 1. Summary of Implemented Fixes

### 1.1 R2-01 / NEW-01 (P1): Clean-Checkout Cocos Build Reproducibility
- Removed `/assets/scripts/runtime-dist.meta` from `apps/game-client/.gitignore` while keeping `/assets/scripts/runtime-dist/` ignored (no compiled `.mjs` payloads committed).
- Versioned stable Cocos directory metadata `apps/game-client/assets/scripts/runtime-dist.meta` (`ver: "1.2.0"`, `importer: "directory"`, `uuid: "0eb909ad-3d19-43bd-a75f-2202a3d27b4b"`).
- Updated `apps/game-client/scripts/sync-be008-runtime.mjs` with `ensureRuntimeDistMetadata()` to validate `runtime-dist.meta` schema/UUID and deterministically generate SHA-256-derived UUID v4 directory `.meta` files inside `assets/scripts/runtime-dist/`.

### 1.2 R2-02 / NEW-02 (P2): Automated Real-Toolchain Client Typecheck Preparation
- Created `apps/game-client/scripts/prepare-cc-declarations.mjs`, wired into `apps/game-client/package.json`'s `typecheck` script (`node scripts/prepare-cc-declarations.mjs && node ../../node_modules/typescript/bin/tsc --noEmit -p tsconfig.typecheck.json`).
- Automatically runs `sync-be008-runtime.mjs` when BE-008 workspace `.d.ts` / `runtime-dist/` `.d.mts` files are absent.
- When `apps/game-client/temp/declarations/` (`cc.d.ts`, `cc.env.d.ts`, `cc.custom-macro.d.ts`, `jsb.d.ts`) is absent or its referenced engine `.d.ts` path does not exist, invokes real Cocos Creator 3.8.8 CLI on an isolated `.build-staging/typecheck-decl` formal scene staging copy and copies real generated `temp/declarations/` into `apps/game-client/temp/declarations/` (deleting staging in `finally`).
- Never fabricates fake `cc.d.ts` and never commits `temp/`; fails closed with exit code 1 when `COCOS_CREATOR_EXE` is missing.
- Updated `apps/game-client/scripts/build-cocos.mjs` to also propagate `stagingDir/temp/declarations` when generated during builds.

### 1.3 R2-03 / NEW-03 (P2): Bounded Retry Lifecycle in `FormalAppController`
- Replaced unbounded per-command retention in `apps/game-client/assets/scripts/app/FormalAppController.ts` with a generation-scoped revocation token `RetrySessionToken` (`currentRetrySession: { revoked: boolean }`) bound into every `InternalRetryRecord` stored in `retryContexts: WeakMap<object, InternalRetryRecord>`.
- `revokeAllRetryContexts()` flips `this.currentRetrySession.revoked = true` and rotates to a fresh `{ revoked: false }` in O(1), immediately invalidating all same-generation handles (including externally held ones) without keeping an unbounded strong `Set`.
- Added `retainAndPruneRetryRecord(record, snap, res)` so `activeRetryRecords` retains only at most 1 current/latest command record plus any unresolved `SAVE_UNCERTAIN` record across `recoverStandard()`, pruning resolved/stale records on commit or supersession. Added `getRetainedRetryRecordCount()` and cleared `lastCommand: null` in `destroy()`.
- Verified via `NEW-03-01..03` and 200/800/1,200/3,000 command probes: `retainedRecords === 1` throughout, `recordsAfterNewGame === 0`, dropped handles GC-reclaimed via `WeakRef`, caller-held same-gen historical handles route to authentic BE-008 `STALE_COMMAND`, and `SAVE_UNCERTAIN` recovery replay continues working cleanly.

### 1.4 R2-04 / NEW-04 (P2): Historical Web Verification Runners Restored
- Updated `tests/frontend/fe-000/verify-web-build.mjs`: supports `--build-dir=<path>` / `VERIFY_WEB_BUILD_DIR`, defaults to `apps/game-client/build/web-mobile-s0`, and fails fast with a clear diagnostic before launching Chrome if missing or if aimed at formal `MainGame.scene`.
- Added dev/historical FE-001 build configuration `apps/game-client/build-configs/buildConfig_web-mobile_fe001_dev.json` and `web-mobile-fe001-dev` staging target in `apps/game-client/scripts/build-cocos.mjs` (strictly isolated from formal `web-mobile` and `wechatgame`, whose `FORMAL_CORE_ASSETS` allowlists remain unchanged).
- Updated `tests/frontend/fe-001/verify-fe001-web.mjs`: supports `--build-dir=<path>` / `VERIFY_FE001_BUILD_DIR`, defaults to `apps/game-client/build/web-mobile-fe001-dev`, and fails fast before launching Chrome if missing or aimed at formal `MainGame.scene`.

### 1.5 R2-05 / NEW-06 (P3): Build Safety & Audit Hardening
- `tests/frontend/fe-002-r1/audit-build-isolation.mjs`: synchronized `FORBIDDEN_FORMAL_MARKERS` with all modules in `FORBIDDEN_FORMAL_MODULES`, adding `DevRuntimePorts`, `ExperimentalAdProvider`, `PlatformVerificationSuite`, `BrowserFilePort`, `WeChatClockProvider`, `WeChatFilePort`, `SingleWriterSaveCoordinator`, `OverviewPage`, `PlatformPage`, `PageRouter`, `ResponsiveCanvas`, `FormalShellView`, and `SharedCoreBridge`.
- `apps/game-client/scripts/build-cocos.mjs`:
  - Moved `stageIsolatedProject(target, stagingDir)` inside `try { ... } finally { fs.rmSync(stagingDir, ...); }` so staging/allowlist failures clean `.build-staging/<target>`.
  - Cleared `outDir` before build and on any raw build or post-build audit failure so stale artifacts never remain.
  - Made missing `sync-be008-runtime.mjs` and missing `audit-build-isolation.mjs` fail closed (never silently skipped).
