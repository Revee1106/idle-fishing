# FE-002-R3 Test Verification Report

- **Target Commit**: `34a4158` (`dev/fe-002`, parent `f90abf15707bf9de3916d55e282c9459f5e038b8`)
- **Frozen BE-008 Baseline**: `90fb179b029bbe3a894118bfe2fd93d53eacec3d` (`146` files / `73` `.mjs` modules / `18e45170a07527915ed6707895a9c152a44c9e6f8b495bdcfee86e2853e60a0f`)

## 1. Pre-Fix RED Reproduction (`reports/frontend/FE-002-R3/evidence/red/`)

| Issue | Reused Review Script | Observed RED Failure | Evidence |
| --- | --- | --- | --- |
| `NEW-03` (`FE002-R2-F01`) | `FE-002-R2-REVIEW/evidence/retry-extra.mjs` on `f90abf1` | `EXIT=1`: `AssertionError: idempotent replay of the older success must keep the newer unresolved retry record` | `evidence/red/new-03-retry-extra-red.log`, `.json` |
| `NEW-06` (`FE002-R2-F02`) | `FE-002-R2-REVIEW/evidence/failure-boundaries.mjs` on `f90abf1` | `sync-absent` (`exit=1`), `sync-fails` (`exit=7`), `cocos-tool-missing` (`exit=3`): `previousOutputExists=true`, `unchangedBundle=true`, standalone `auditOfResidualOutput=0` | `evidence/red/new-06-fault-results-red.json`, `new-06-fault-red.log` |
| `NEW-06` (`FE002-R2-F03`) | `FE-002-R2-REVIEW/evidence/failure-boundaries.mjs` (`declaration-cli-failure`) | `EXIT=9`: `stageExists=true` (`.build-staging/typecheck-decl` leaked because `process.exit` skipped `finally`) | `evidence/red/new-06-fault-results-red.json` |

## 2. Node Verification Suites (`reports/frontend/FE-002-R3/evidence/green/`)

| Suite | Command | Pass / Total | Exit | Evidence |
| --- | --- | --- | --- | --- |
| BE-008 Sync | `node apps/game-client/scripts/sync-be008-runtime.mjs` | `146/73` (`18e45170...`) | 0 | `evidence/green/00-be008-sync.log` |
| Client Typecheck | `npm --prefix apps/game-client run typecheck` | PASS | 0 | `evidence/green/01-typecheck.log` |
| FE-000 Node | `node tests/frontend/fe-000/run-node-tests.mjs` | **36 / 36** | 0 | `evidence/green/02-fe000-node.log` |
| FE-001 Node | `node tests/frontend/fe-001/run-fe001-tests.mjs` | **32 / 32** | 0 | `evidence/green/03-fe001-node.log` |
| FE-002 Node | `node tests/frontend/fe-002/run-fe002-tests.mjs` | **19 / 19** | 0 | `evidence/green/04-fe002-node.log` |
| FE-002-R1 Node | `node tests/frontend/fe-002-r1/run-fe002-r1-tests.mjs` | **11 / 11** | 0 | `evidence/green/05-fe002-r1-node.log` |
| FE-002-R2 Node | `node tests/frontend/fe-002-r2/run-fe002-r2-tests.mjs` | **6 / 6** (`NEW-06-01/02` fail-closed prereqs) | 0 | `evidence/green/05b-fe002-r2-node.log` |
| **FE-002-R3 Node** | `node tests/frontend/fe-002-r3/run-fe002-r3-tests.mjs` | **5 / 5** (`R3-01-01..04`, `R3-02-01`) | 0 | `evidence/green/06-fe002-r3-node.log` |

**Total Node Suites**: `109 / 109` PASS (`0` skipped, `0` failed).

## 3. Reused Review Probes, Builds, Chrome & WeChat Verification

| Check | Scope / Command | Outcome | Exit | Evidence |
| --- | --- | --- | --- | --- |
| Codex `retry-extra.mjs` (GREEN) | Real BE-008: 1200/3000 WeakRef + `seq 1` replay after `seq 2` uncertain | **PASS** (`afterReplay` retains `seq 2`, 118/118 GC) | 0 | `evidence/green/new-03-retry-extra-green.log`, `.json` |
| Codex `failure-boundaries.mjs` (GREEN) | 8 build faults + 2 declaration faults | **PASS** (`previousOutputExists=false`, `stageExists=false`, `auditOfResidualOutput=1`, `publishedDeclarations=false`) | 0 | `evidence/green/new-06-fault-green.log`, `.json` |
| Codex `probe-p1-02-review.mjs` | Real BE-008 9-item replay/drift/late-receipt probe | **9 / 9 PASS** | 0 | `evidence/green/probe-p1-02-review.log`, `.json` |
| Cold Worktree (`E:\fe-r3-cold` at `34a4158`) | `npm ci` -> cold `typecheck` -> BE-008 build/sync -> consecutive `dev->web->wechat` -> isolation audit | **PASS** (all steps `EXIT=0`) | 0 | `evidence/cold-start/01..05-*` |
| Main Workspace Cocos Builds | All 5 targets (`web-mobile-fe002-dev`, `web-mobile`, `wechatgame`, `web-mobile-s0`, `web-mobile-fe001-dev`) | **5 / 5 PASS** | 0 | `evidence/green/build-*.log` |
| Isolation Audit (Main & Negative) | 3 targets + archived `1d7e7e8` negative self-test | Main **PASS** (`exit=0`); `1d7e7e8` **FAIL** (`exit=1`) | 0 / 1 | `evidence/green/audit-build-isolation.log`, `audit-old-candidate-neg.log` |
| FE-002 Chrome E2E | `verify-fe002-web.mjs` | **14 / 14 PASS**, 14 screenshots | 0 | `evidence/green/chrome-fe002-14.log`, `chrome14-web/` |
| FE-000 S0 Web E2E | `verify-web-build.mjs` (`build/web-mobile-s0`) | **40 / 40 PASS** | 0 | `evidence/green/s0-web-e2e.log`, `s0-web-e2e/` |
| FE-001 Web E2E | `verify-fe001-web.mjs` (`build/web-mobile-fe001-dev`) | **11 / 11 PASS**, 0 errors | 0 | `evidence/green/fe001-web.log`, `fe001-web/` |
| WeChat Static / Builtin | `audit-fe002-wechat.mjs` + `verify-wechat-build.mjs` | **8 / 8** + **10 / 10 PASS** | 0 | `evidence/green/wechat-static-8.log`, `wechat-builtin-10.log` |
| P1-03 Drift & Player Ops UI | Real Chrome mouse `Input.dispatchMouseEvent` | **PASS** (A→B→C drift + buy 350→340) | 0 | `evidence/green/probe-p1-03-green.log`, `probe-real-ui-player-ops.log` |

## 4. Explicitly `NOT_RUN`

- WeChat DevTools live runtime & Android/iOS physical devices (`NOT_RUN`).
- BE-009, BE-010, ISS-005, IF-012 release integration (`NOT_RUN`, out of scope).
