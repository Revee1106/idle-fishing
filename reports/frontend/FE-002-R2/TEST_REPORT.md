# FE-002-R2 Test Verification Report

- **Commit Under Test**: `7b70cac` (`dev/fe-002`)
- **Tooling**: Node `v24.20.0`, TypeScript `5.9.3`, Cocos Creator `3.8.8`, Chrome DevTools Protocol headless Chrome

## 1. Pre-Fix RED Reproduction Evidence (`reports/frontend/FE-002-R2/evidence/red/`)

| Issue | Command / Probe | Observed RED Result | Evidence |
| --- | --- | --- | --- |
| `NEW-01` | Clean worktree `5ada1ef`: `node apps/game-client/scripts/build-cocos.mjs web-mobile` | `EXIT=1` — `Missing allowlisted asset for target=web-mobile: ... runtime-dist.meta` | `evidence/red/new-01-clean-build-red.log` |
| `NEW-02` | Clean worktree `5ada1ef`: `npm --prefix apps/game-client run typecheck` | `EXIT=2` — `Cannot find module 'cc'`, `@idle-fishing/contracts`, `@idle-fishing/game-core`, `../runtime-dist/...` | `evidence/red/new-02-clean-typecheck-red.log` |
| `NEW-03` | `1,200`-cmd probe on `5ada1ef` `FormalAppController` | `N=200 -> 200`, `N=800 -> 800`, `N=1200 -> 1200` `activeRetryRecords`, `+808 KB..+1.27 MB` heap delta | `evidence/red/new-03-retry-growth-red.json`, `.log` |
| `NEW-04` | `verify-web-build.mjs` & `verify-fe001-web.mjs` on default `build/web-mobile` | Both `EXIT=1` — `Timed out waiting for BootEntry ready` | `evidence/red/new-04-fe000-default-red.log`, `new-04-fe001-default-red.log` |
| `NEW-06` | Old `audit-build-isolation.mjs` on formal build copy injected with `DevRuntimePorts` | `EXIT=0` (`OVERALL: PASS` leak) | `evidence/red/new-06-marker-bypass-red.log`, `.json` |
| `NEW-06` | Staging leftover check after `NEW-01` throw before `try/finally` | `stagingLeftoverExists=True` | `evidence/red/new-06-staging-leak-red.log` |

## 2. Node Verification Suites (`reports/frontend/FE-002-R2/evidence/green/`)

| Suite | Command | Pass / Total | Exit | Evidence |
| --- | --- | --- | --- | --- |
| Client Typecheck | `npm --prefix apps/game-client run typecheck` | PASS | 0 | `evidence/green/01-typecheck.log` |
| FE-000 Node | `node tests/frontend/fe-000/run-node-tests.mjs` | **36 / 36** | 0 | `evidence/green/02-fe000-node.log` |
| FE-001 Node | `node tests/frontend/fe-001/run-fe001-tests.mjs` | **32 / 32** | 0 | `evidence/green/03-fe001-node.log` |
| FE-002 Node | `node tests/frontend/fe-002/run-fe002-node.log` (`run-fe002-tests.mjs`) | **19 / 19** | 0 | `evidence/green/04-fe002-node.log` |
| FE-002-R1 Node | `node tests/frontend/fe-002-r1/run-fe002-r1-tests.mjs` | **11 / 11** | 0 | `evidence/green/05-fe002-r1-node.log` |
| FE-002-R2 Node | `node tests/frontend/fe-002-r2/run-fe002-r2-tests.mjs` | **6 / 6** | 0 | `evidence/green/06-fe002-r2-node.log` |

## 3. Cocos Builds, Chrome E2E, WeChat Static & UI Probes (`evidence/green/`, `evidence/cold-start/`)

| Check | Command Summary | Result | Exit | Evidence |
| --- | --- | --- | --- | --- |
| Cold Worktree Builds | Clean detached worktree `E:\fe-r2-cold` (`7b70cac`), `npm ci`, independent & consecutive builds | All 4 cold (`web-mobile`, `web-mobile-fe002-dev`, `wechatgame`, `web-mobile-s0`) + 3 consecutive + isolation audit **PASS** | 0 | `evidence/cold-start/01..09-*` |
| Main Workspace Builds | Sequential builds for all 5 targets (`web-mobile-fe002-dev`, `web-mobile`, `wechatgame`, `web-mobile-s0`, `web-mobile-fe001-dev`) | 5 / 5 **PASS** (status=36 + artifact/isolation audits) | 0 | `evidence/green/build-*.log` |
| Isolation Audit (3 Targets) | `audit-build-isolation.mjs --targets=web-mobile,web-mobile-fe002-dev,wechatgame` | **PASS** (main + cold worktree) | 0 | `evidence/green/audit-build-isolation.log`, `.json` |
| FE-002 Chrome E2E | `node tests/frontend/fe-002/verify-fe002-web.mjs` (copied to R2 evidence; `FE-002/` restored untouched) | **14 / 14 PASS**, 14 screenshots | 0 | `evidence/green/chrome-fe002-14.log`, `chrome14-web/` |
| FE-000 S0 Web E2E | `node tests/frontend/fe-000/verify-web-build.mjs` (`build/web-mobile-s0`) | **40 / 40 PASS** | 0 | `evidence/green/s0-web-e2e.log`, `s0-web-e2e/` |
| FE-001 Web E2E | `node tests/frontend/fe-001/verify-fe001-web.mjs` (`build/web-mobile-fe001-dev`) | **11 / 11 PASS**, 0 console/page errors | 0 | `evidence/green/fe001-web.log`, `fe001-web/` |
| WeChat Static / Builtin | `audit-fe002-wechat.mjs` + `verify-wechat-build.mjs` | **8 / 8** static + **10 / 10** built-in PASS | 0 | `evidence/green/wechat-static-8.log`, `wechat-builtin-10.log` |
| P1-03 Drift UI | `probe-p1-03-corrupt-drift.mjs --mode=green` | **PASS** (`recovered=RUNNING`) | 0 | `evidence/green/probe-p1-03-green.log`, `ui-p1-03/` |
| Real UI Player Ops | `probe-real-ui-player-ops.mjs` (copied to R2 evidence; `FE-002-R1/` restored untouched) | **PASS** (`PRODUCTION_UNBOUND` + fishing/shop 350->340) | 0 | `evidence/green/probe-real-ui-player-ops.log`, `ui-player-ops/` |

## 4. Explicitly NOT_RUN

- WeChat DevTools live runtime and Android/iOS physical device runs (`NOT_RUN` — static & built-in bundle audits do not substitute for DevTools/device execution).
- BE-009 real 3-slot persistence & offline, BE-010 real ads, ISS-005 official content, IF-012 release gates (`NOT_RUN` — out of scope for FE-002-R2).
