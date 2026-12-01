# FE-001-REWORK-01 Test Report

## 1. Execution Environment

- **OS**: Windows (PowerShell + Node.js)
- **Workspace**: `E:\idle-fishing-fe001` (`dev/fe-001`, `HEAD = b930b71e0ae89bd7c08eb5df2d8fa2f6aeb41208`)
- **Engine**: Cocos Creator `3.8.8` (`web-mobile` & `wechatgame` real builds)
- **Browser**: Local Headless Chrome via CDP (zero external dependencies)

## 2. Full 13-Command Engineering Regression Gate

All 13 required engineering regression commands executed cleanly against the final REWORK-01 source tree with exit code `0`:

| # | Command | Target Gate | Actual Result | Exit Code | Evidence Log |
|---|---|---|---|---|---|
| 1 | `npm ci --ignore-scripts --no-audit --no-fund` | Clean install | 5 workspace packages synced in 1s | `0` | `evidence/01-npm-ci.log` |
| 2 | `npm run build:contracts` | Build `@idle-fishing/contracts` | Clean `tsc -p tsconfig.json` | `0` | `evidence/02-build-contracts.log` |
| 3 | `npm run verify:contracts` | `3/3` PASS | `3/3` PASS (`0` fail) | `0` | `evidence/03-verify-contracts.log` |
| 4 | `npm run build:cocos` | Build shared game-core `.mjs` | `9 .mjs + 9 .d.mts` emitted | `0` | `evidence/04-build-cocos.log` |
| 5 | `node tests/frontend/fe-001/run-fe001-tests.mjs` | `>= 16/16` PASS | `23/23` PASS (16 original + 7 new REWORK-01) | `0` | `evidence/05-fe001-node-tests.log` |
| 6 | `npm --prefix apps/game-client run build:web` | Real Cocos Web build | `36` files, `2161.31 KB`, raw status `36` SUCCESS | `0` | `evidence/07-build-web.log` |
| 7 | `npm --prefix apps/game-client run typecheck` | `0` TS errors | `0` errors | `0` | `evidence/08-typecheck.log` |
| 8 | `node tests/frontend/fe-001/verify-fe001-web.mjs` | `>= 6/6` PASS | `6/6` PASS (0 console errors, 0 page exceptions) | `0` | `evidence/09-fe001-web-e2e.log`, `evidence/fe001-web-e2e-results.json` |
| 9 | `npm --prefix apps/game-client run test:frontend` | `36/36` PASS | `36/36` PASS (`containerFail=0, procErr=0`) | `0` | `evidence/11-s0-test-frontend.log` |
| 10 | `node tests/frontend/fe-000/verify-web-build.mjs` | `40/40` PASS | `40/40` PASS (S0 `CodeFirstRoot` default boot & 24h perf intact) | `0` | `evidence/12-s0-verify-web-build.log` |
| 11 | `npm --prefix apps/game-client run build:wechat` | Real WeChat build | `10/10` audit PASS, raw status `36` SUCCESS | `0` | `evidence/13-build-wechat.log` |
| 12 | `npm --prefix apps/game-client run verify:wechat` | `10/10` PASS | `10/10` PASS (subpackage `spike-pack` valid) | `0` | `evidence/14-verify-wechat.log` |
| 13 | `npm run verify` | `82/82` PASS | `82/82` PASS (`0` fail) | `0` | `evidence/15-npm-run-verify.log` |

Note: Cocos CLI-modified editor metadata (`apps/game-client/settings/v2/packages/engine.json`, `information.json`) and S0 verifier default outputs (`reports/integration/FE-000-R1-INTEGRATION-REWORK-06/`) were restored via `git checkout --` after verification so zero unrelated historical files remain modified.

## 3. Codex R1 Independent Counterexample Regression (41/41 PASS, Zero Script Adaptation)

Codex's exact original independent review scripts (`controlled-api.mjs`, `cdp-transport.mjs`, `node-review.mjs`, `chrome-review.mjs`) were copied byte-for-byte from `E:\idle-fishing-fe001-review-r1\reports\review\FE-001-R1\evidence\` into `reports/frontend/FE-001-REWORK-01/evidence/` (identical 4-level directory depth) and executed **with zero modifications to any test code or assertions**.

### 3.1 Node Independent Suite (`N01`–`N20`): `20/20 PASS` (was `7/20 PASS, 13 FAIL`)

- Command: `node --test reports/frontend/FE-001-REWORK-01/evidence/node-review.mjs`
- Result: `20/20 PASS`, `0 FAIL` (`evidence/06-codex-node-review.log`)
- Previously failing 13 cases now **PASS**: `N01`, `N02`, `N03`, `N06`, `N07`, `N08`, `N10`, `N12`, `N13`, `N17`, `N18`, `N19`, `N20`
- Previously passing 7 cases remain **PASS**: `N04`, `N05`, `N09`, `N11`, `N14`, `N15`, `N16`

### 3.2 Chrome Real-UI Independent Suite (`W01`–`W21`): `21/21 PASS` (was `9/21 PASS, 12 FAIL`)

- Command: `node reports/frontend/FE-001-REWORK-01/evidence/chrome-review.mjs`
- Result: `21/21 PASS`, `0 FAIL` (`evidence/10-codex-chrome-review.log`, `evidence/chrome-review.json`)
- Previously failing 12 cases now **PASS**: `W05`, `W06`, `W08`, `W10`, `W11`, `W13`, `W14`, `W15`, `W16`, `W18`, `W19`, `W21`
- Previously passing 9 cases remain **PASS**: `W01`, `W02`, `W03`, `W04`, `W07`, `W09`, `W12`, `W17`, `W20`
- Script adaptation diff: **None (0 lines changed)**.

## 4. Newly Added REWORK-01 Regression Tests

Added 7 targeted tests in `tests/frontend/fe-001/fe001-shell.test.ts` (bringing FE-001 Node suite from `16` to `23` tests, `23/23 PASS`):

1. `R1-01 & Exception Safety`: single in-flight command serialization, synchronous throw lock release, asynchronous rejection lock release, and subsequent retry success.
2. `R1-03`: late `CommandReply` (`rev='11'`) preserves newer `ReadApi` projection (`rev='12'`), AND legal `DELETED -> startNewGame()` resets `revision` and `player.revision` cleanly to `'0'`.
3. `R1-08 & R1-05`: retryable `BUSY` failure and exception during `startNewGame()` both restore `startNewGameInFlight=false, canStartNewGame=true`; `canRecoverStandard` is `true` for non-`TX_STATE_CORRUPT` freezes and `false` for `TX_STATE_CORRUPT`.
4. `R1-02 & R1-13`: `IO_UNAVAILABLE` freeze with attached preview and stale confirmation credentials are blocked locally (`0` `recoverSave` calls); `activeReconfirmationPrompt` clears upon returning to `READY`.
5. `R1-06`: `handlePlatformHide()`/`handlePlatformShow()` forward to `ApplicationApi.onHide()`/`onShow()` and stop cleanly after `destroy()`.
6. `R1-12`: `ShellRouter` per-mount `mountId` ensures exited `ShellPageContext` stays permanently disposed after `back()` to the same `pageId` and executes late `trackCleanup` immediately.
7. `R1-10`: `computeCanvasSafeTransform()` verified mathematically for both narrow asymmetric portrait (`320x568, left=70, top=35, bottom=20`) and landscape (`844x390, left=44, right=44, bottom=21`).
