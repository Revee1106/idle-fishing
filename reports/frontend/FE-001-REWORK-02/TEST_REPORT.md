# FE-001-REWORK-02 Test Report

## 1. Execution Environment

- **OS**: Windows 10 (`win32`)
- **Workspace**: `E:\idle-fishing-fe001-rework02` (`HEAD = e59922025a16107b6b5019a43f09d090e81190da`, branch `dev/fe-001`, `core.autocrlf=false`, `core.longpaths=true`)
- **Toolchain**:
  - Node.js `v24.20.0`, npm `11.4.2`, TypeScript `5.9.3`
  - Cocos Creator `3.8.8`: `C:\ProgramData\cocos\editors\Creator\3.8.8\CocosCreator.exe`
  - Google Chrome: `C:\Program Files\Google\Chrome\Application\chrome.exe`
- **Build & Typecheck Order**: Official Web build (`build:web`) generated `apps/game-client/temp/declarations/cc.d.ts` prior to running `npm --prefix apps/game-client run typecheck`.
- **Self-Review Re-Verification**: After applying two adversarial self-review hardening edits (`FormalAppController.ts` pre-release reads & `FormalShellView.ts` `lastObservedCorruptPreviewKey`), all builds (Web & WeChat) and all dependent verification suites were cleanly re-executed against the final source bytes.

## 2. Engineering Regression Matrix (13 Commands)

| # | Command | Wrapper Exit | Cocos Raw Exit | Actual Result | Log |
|---|---|---:|---:|---|---|
| 1 | `npm ci --ignore-scripts --no-audit --no-fund` | 0 | N/A | Dependencies installed cleanly | `evidence/logs/01-npm-ci.log` |
| 2 | `npm run build:contracts` | 0 | N/A | `@idle-fishing/contracts` compiled | `evidence/logs/02-build-contracts.log` |
| 3 | `npm run verify:contracts` | 0 | N/A | **3/3 PASS** | `evidence/logs/03-verify-contracts.log` |
| 4 | `npm run build:cocos` | 0 | N/A | 9 `.mjs` + 9 `.d.mts` emitted | `evidence/logs/04-build-cocos.log` |
| 5 | `node tests/frontend/fe-001/run-fe001-tests.mjs` | 0 | N/A | **28/28 PASS** (23 original + 5 REWORK-02) | `evidence/logs/05-fe001-node-tests.log` |
| 6 | `npm --prefix apps/game-client run build:web` | 0 | **36** | 36 files, 2,189.37 KB (2,241,914 bytes) | `evidence/logs/06-build-web.log` |
| 7 | `npm --prefix apps/game-client run typecheck` | 0 | N/A | **0 errors** | `evidence/logs/07-typecheck.log` |
| 8 | `node tests/frontend/fe-001/verify-fe001-web.mjs --out-dir=reports/frontend/FE-001-REWORK-02/evidence/fe-web` | 0 | N/A | **9/9 PASS** (6 original + 3 REWORK-02), `consoleErr=0, pageErr=0` | `evidence/logs/08-fe001-web-e2e.log` |
| 9 | `npm --prefix apps/game-client run test:frontend` | 0 | N/A | **36/36 PASS** (`fail=0, skip=0, todo=0, containerFail=0, procErr=0`) | `evidence/logs/09-s0-frontend-node.log` |
| 10 | `node tests/frontend/fe-000/verify-web-build.mjs --out-dir=reports/frontend/FE-001-REWORK-02/evidence/s0-web` | 0 | N/A | **40/40 PASS**, `consoleErr=0, pageErr=0`, golden match `true` | `evidence/logs/10-s0-web-e2e.log` |
| 11 | `npm --prefix apps/game-client run build:wechat` | 0 | **36** | 41 files, 2,100.83 KB (2,151,251 bytes) | `evidence/logs/11-build-wechat.log` |
| 12 | `npm --prefix apps/game-client run verify:wechat` | 0 | N/A | **10/10 PASS** (static audit only; not real device) | `evidence/logs/12-verify-wechat.log` |
| 13 | `npm run verify` | 0 | N/A | **82/82 PASS** | `evidence/logs/13-s0-backend-verify.log` |

> Note on Cocos CLI exit code: `CocosCreator.exe --build` returns raw exit code `36` on successful build completion in 3.8.8; the project wrapper `apps/game-client/scripts/build-cocos.mjs` validates raw exit code `36` and artifact completeness before exiting `0`. Both codes are recorded distinctly above.

## 3. Independent R1 & R2 Review Suites (Byte-for-Byte Verbatim Scripts)

All 7 scripts copied into `reports/frontend/FE-001-REWORK-02/evidence/` match `archive/fe-001-r2-review` (`1be7f55b97bf61f3e51e0163ea3e84a595a86094`) with **zero byte modifications** (`MATCH_ARCHIVE=true`):

| Script | Archive SHA-256 | Exit | Actual Result | Output / Log |
|---|---|---:|---|---|
| `controlled-api.mjs` | `62d091f8e5124b48cc1fd9be97d02e354bc2ce0eb60fc6a8a54e17e412749724` | — | Verbatim helper (`MATCH_ARCHIVE=true`) | `evidence/controlled-api.mjs` |
| `cdp-transport.mjs` | `c9af5907a1af69c1972b8f8446503b7f4f5d77464c90aa28a12170c8bb24c5d3` | — | Verbatim helper (`MATCH_ARCHIVE=true`) | `evidence/cdp-transport.mjs` |
| `node-review.mjs` | `ee8903b344568a30c593cd01574fbb3d83a42378bc1b22fe8fda2fe7b9390e39` | 0 | **20/20 PASS** (`N01–N20`) | `evidence/logs/14-r1-node-review.log` |
| `chrome-review.mjs` | `019c2f722f19c84dce2aa1cd0ff9d4f2d15a2efa16c13a95765f64dd430ebf41` | 0 | **21/21 PASS** (`W01–W21`) | `evidence/logs/15-r1-chrome-review.log`, `evidence/chrome-review.json` |
| `delta-node.mjs` | `a89896f211b4ae9d6d12548765f0f85bf2457c572cadaa89cf6645c88f9b1ba6` | 0 | **4/4 PASS** (`X01–X04`) | `evidence/logs/16-r2-delta-node.log` |
| `delta-chrome.mjs` | `36361b4e1be9ed1f096c3dbf973021261cbf88acd72f04a3fa8c96e3158a3bca` | 0 | **12/12 incremental PASS** (`XW01–XW12`) + **2/2 startup PASS** (`W01`, `W02`) | `evidence/logs/17-r2-delta-chrome.log`, `evidence/delta-chrome.json` |
| `delta-platform.mjs` | `9a171ce1586af962e28f7dc4ff48e139e425637a10b15c056ae079fe312799df` | 0 | **3/3 incremental PASS** (`Y01–Y03`) + **2/2 startup PASS** (`W01`, `W02`) | `evidence/logs/18-r2-delta-platform.log`, `evidence/delta-platform.json` |

## 4. Baseline Reproduction Evidence (Pre-Fix `e5992202`)

Executed prior to any code edits:
- `evidence/baseline-repro/baseline-delta-node.log` (exit `1`): `X01` FAIL (`['4','5','5']`), `X02` FAIL (`[STANDARD]`), `X03` PASS, `X04` FAIL (`['test-token-b', true]`).
- `evidence/baseline-repro/baseline-delta-chrome.log` & `baseline-delta-chrome.json` (exit `1`): `XW03` FAIL (`1` `CONFIRM_CORRUPT_MARKER` with `test-token-a`).
- `evidence/baseline-repro/baseline-delta-platform.log` & `baseline-delta-platform.json` (exit `1`): `Y01` FAIL (`1` `STANDARD`).

## 5. Unverified External Boundaries (Unchanged)

- Real backend `ApplicationApi` live integration: **NOT_RUN**
- FE-001 real WeChat Mini Game device / WeChat DevTools runtime: **NOT_RUN** (static build audit 10/10 does NOT substitute for real device verification)
- `T09` real rewarded video ads: **BLOCKED**
- Formal release isolation & real device performance: **NOT_RUN** (retained at existing gate)
- Backend FIFO actual disk commit semantics: out of frontend scope for this task
