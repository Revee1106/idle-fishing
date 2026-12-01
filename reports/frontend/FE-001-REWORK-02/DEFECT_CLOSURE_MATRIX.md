# FE-001-REWORK-02 Defect Closure Matrix

## 1. Original 13 Defects (`R1-01` – `R1-13`) & Four R2 Open Defects (`R2-01` – `R2-04`)

| R1 ID | R2 ID | Priority | Scope | Pre-REWORK-02 Status | Post-REWORK-02 Status (Dev Self-Verification) | Code Location | Verification Evidence |
|---|---|---|---|---|---|---|---|
| `R1-01` | `R2-01` | P1 | Async command & operation ownership under sync subscriber re-entry | OPEN (FAIL in `X01`: `[4, 5, 5]`) | **FIXED_PENDING_REVIEW** (`X01` PASS: `[4, 5]`) | `FormalAppController.ts` (`ActiveOperationOwner`, `acquireOperation`, `releaseOperation`, `initialize`, `dispatchCommand`, `recoverStandard`, `confirmCorruptMarkerRecovery`, `startNewGame`, `destroy`) | `evidence/logs/16-r2-delta-node.log` (`X01`), `evidence/logs/14-r1-node-review.log` (`N01/N02`), `evidence/logs/15-r1-chrome-review.log` (`W03`), `evidence/logs/05-fe001-node-tests.log` (R2-01 tests) |
| `R1-02` | `R2-02` | P1 | One-shot corrupt-marker confirmation gesture revocation on pointer leave/reenter, canvas leave, touch leave/cancel, HIDE, drift | OPEN (FAIL in `XW03`: 1 request sent) | **FIXED_PENDING_REVIEW** (`XW03` PASS: 0 requests; valid mouse & touch clicks = 1 exact credential) | `FormalShellView.ts` (`CorruptConfirmGesture`, node + Cocos `input` `hitTest`, `MOUSE_LEAVE`, `TOUCH_CANCEL`, `HIDE`, guarded DOM compat suppression) | `evidence/delta-chrome.json` (`XW02–XW05`), `evidence/delta-platform.json` (`Y02`), `evidence/chrome-review.json` (`W05–W07`), `evidence/fe-web/fe001-web-e2e-results.json` (mouse + touch gesture checks) |
| `R1-03` | — | P2 | Live `ReadApi` revision authority & legal rev `0` reset | CLOSED | **PRESERVED** | `FormalAppController.ts` (`syncFromReadApi`) | `evidence/logs/14-r1-node-review.log` (`N03`), `evidence/logs/05-fe001-node-tests.log` (`R1-03`) |
| `R1-04` | — | P1 | Init/new-game/command/recovery cross-operation & live precondition gates | CLOSED | **PRESERVED** | `FormalAppController.ts` (`hasActiveOperation`, live `commandMetadata`/`persistence` checks) | `evidence/logs/14-r1-node-review.log` (`N06/N13/N18/N19`), `evidence/logs/16-r2-delta-node.log` (`X03`) |
| `R1-05` | `R2-03` | P2 | Standard recovery real-time eligibility gate (`FROZEN && reason !== TX_STATE_CORRUPT`) | OPEN (FAIL in `X02` & `Y01`: 1 `STANDARD` sent) | **FIXED_PENDING_REVIEW** (`X02` & `Y01` PASS: 0 requests; `XW06` PASS: 1 `STANDARD`) | `FormalAppController.ts` (`isStandardRecoveryEligible`, `recoverStandard`) | `evidence/logs/16-r2-delta-node.log` (`X02`), `evidence/delta-platform.json` (`Y01`), `evidence/delta-chrome.json` (`XW06`), `evidence/fe-web/fe001-web-e2e-results.json` (`r2_03`) |
| `R1-06` | — | P2 | Platform HIDE/SHOW deduplication & FIFO forwarding | CLOSED | **PRESERVED** | `FormalShellView.ts`, `FormalAppController.ts` | `evidence/chrome-review.json` (`W18`), `evidence/delta-chrome.json` (`XW11`), `evidence/delta-platform.json` (`Y03`) |
| `R1-07` | — | P2 | Disabled button `interactable=false` blocks pointer interaction | CLOSED | **PRESERVED** | `FormalShellView.ts` (`render`, click guards) | `evidence/chrome-review.json` (`W08/W09`) |
| `R1-08` | — | P2 | Double `DELETED` `startNewGame` single-flight & `BUSY` retry | CLOSED | **PRESERVED** | `FormalAppController.ts` (`startNewGame`) | `evidence/logs/14-r1-node-review.log` (`N11/N12`), `evidence/chrome-review.json` (`W12/W13`), `evidence/logs/05-fe001-node-tests.log` |
| `R1-09` | — | P2 | Reports re-entry, real Back & mandatory status route preemption | CLOSED | **PRESERVED** | `FormalShellView.ts`, `ShellNavigation.ts` (untouched) | `evidence/chrome-review.json` (`W04/W05/W11/W14`), `evidence/delta-chrome.json` (`XW07`) |
| `R1-10` | — | P2 | 3-viewport real safe-area containment & automatic rotation | CLOSED | **PRESERVED** | `FormalShellView.ts`, `ViewportSafeArea.ts` (untouched) | `evidence/chrome-review.json` (`W15–W17`), `evidence/delta-chrome.json` (`XW01/XW08–XW10`) |
| `R1-11` | — | P2 | Root node direct destroy auto-detachment & async isolation | CLOSED | **PRESERVED** | `FormalShellView.ts`, `FormalAppController.ts` | `evidence/logs/14-r1-node-review.log` (`N14/N15`), `evidence/chrome-review.json` (`W19/W20`), `evidence/delta-chrome.json` (`XW12`), `evidence/delta-platform.json` (`Y02/Y03`) |
| `R1-12` | — | P2 | Per-mount `ShellPageContext` permanent disposal | CLOSED | **PRESERVED** | `ShellNavigation.ts` (untouched) | `evidence/logs/14-r1-node-review.log` (`N17`), `evidence/chrome-review.json` (`W04`), `evidence/logs/05-fe001-node-tests.log` (`R1-12`) |
| `R1-13` | `R2-04` | P2 | Recovery projection authority (live `ReadApi` vs late recovery receipt preview) | OPEN (FAIL in `X04`: displayed `test-token-b`, prompt `true`) | **FIXED_PENDING_REVIEW** (`X04` PASS: displayed `test-token-c`, prompt `false`; `N09` & `W21` preserved) | `FormalAppController.ts` (removed `overrideCorruptPreview`, added `previewsExactlyMatch` & `resolveActiveReconfirmationKey`) | `evidence/logs/16-r2-delta-node.log` (`X04`), `evidence/logs/14-r1-node-review.log` (`N09`), `evidence/chrome-review.json` (`W21`), `evidence/logs/05-fe001-node-tests.log` (R2-04 test) |

## 2. Before vs. After Comparison for All 5 Baseline Failures

All 5 baseline failures were first reproduced verbatim on untouched `HEAD = e59922025a16107b6b5019a43f09d090e81190da` using the exact byte-for-byte R2 scripts before any source edits:

| Case ID | Defect | Baseline (`e5992202`) Actual Result | Baseline Failure Log | Post-Fix Actual Result | Post-Fix Evidence |
|---|---|---|---|---|---|
| `X01` | `R2-01` | **FAIL**: `actual=['4','5','5']`, `expected=['4','5']` | `evidence/baseline-repro/baseline-delta-node.log` | **PASS**: `['4','5']` | `evidence/logs/16-r2-delta-node.log` |
| `X02` | `R2-03` | **FAIL**: `actual=[{method:'recoverSave',arg:{mode:'STANDARD'}}]`, `expected=[]` | `evidence/baseline-repro/baseline-delta-node.log` | **PASS**: `[]` (0 calls) | `evidence/logs/16-r2-delta-node.log` |
| `X04` | `R2-04` | **FAIL**: `actual=['test-token-b',true]`, `expected=['test-token-c',false]` | `evidence/baseline-repro/baseline-delta-node.log` | **PASS**: `['test-token-c',false]` | `evidence/logs/16-r2-delta-node.log` |
| `XW03` | `R2-02` | **FAIL**: 1 `CONFIRM_CORRUPT_MARKER` sent (token `test-token-a`) | `evidence/baseline-repro/baseline-delta-chrome.log`, `baseline-delta-chrome.json` | **PASS**: `[]` (0 requests) | `evidence/logs/17-r2-delta-chrome.log`, `evidence/delta-chrome.json` |
| `Y01` | `R2-03` | **FAIL**: 1 `STANDARD` sent despite silent `TX_STATE_CORRUPT` | `evidence/baseline-repro/baseline-delta-platform.log`, `baseline-delta-platform.json` | **PASS**: `requests=[]` (0 requests) | `evidence/logs/18-r2-delta-platform.log`, `evidence/delta-platform.json` |

## 3. R1 Original 41 Independent Counterexamples (`N01–N20`, `W01–W21`)

All 4 original R1 scripts were executed byte-for-byte unchanged (`MATCH_ARCHIVE=true` against `1be7f55b`):
- **Node `node-review.mjs` (`N01–N20`)**: **20/20 PASS** (`evidence/logs/14-r1-node-review.log`)
- **Chrome `chrome-review.mjs` (`W01–W21`)**: **21/21 PASS** (`evidence/logs/15-r1-chrome-review.log`, `evidence/chrome-review.json`)

## 4. R2 Original 19 Incremental Checks (+ 4 Startup Checks)

All 3 R2 delta scripts were executed byte-for-byte unchanged (`MATCH_ARCHIVE=true` against `1be7f55b`):
- **Node `delta-node.mjs` (`X01–X04`)**: **4/4 PASS** (`evidence/logs/16-r2-delta-node.log`)
  - `X01` PASS, `X02` PASS, `X03` PASS, `X04` PASS
- **Chrome `delta-chrome.mjs` (`XW01–XW12` + `W01`/`W02` startup)**: **12/12 incremental PASS** + **2/2 startup PASS** (`evidence/logs/17-r2-delta-chrome.log`, `evidence/delta-chrome.json`)
  - `W01` PASS, `W02` PASS, `XW01-portrait` PASS, `XW02` PASS, `XW03` PASS, `XW04` PASS, `XW05` PASS, `XW06` PASS, `XW07` PASS, `XW08-narrow` PASS, `XW09` PASS, `XW10-landscape` PASS, `XW11` PASS, `XW12` PASS
- **Platform `delta-platform.mjs` (`Y01–Y03` + `W01`/`W02` startup)**: **3/3 incremental PASS** + **2/2 startup PASS** (`evidence/logs/18-r2-delta-platform.log`, `evidence/delta-platform.json`)
  - `W01` PASS, `W02` PASS, `Y01` PASS, `Y02` PASS, `Y03` PASS

## 5. Newly Added Developer Invariant Regression Coverage

- **FE-001 Node Suite (`fe001-shell.test.ts`, 23 original + 5 new = 28/28 PASS)**:
  1. `R2-01 / X01`: sync subscriber re-entry on command success & failure preserves new lock (`['4','5']`, `['4','5','6']`, then latest `nextSeq='7'` with zero auto-replay).
  2. `R2-01 Adjacent`: sync throw, async rejection, command->recovery sync re-entry, recovery->command sync re-entry, double `DELETED` `BUSY` retry + `startNewGame` failure/success sync re-entry, destroy with pending receipt.
  3. `R2-01 Adjacent (Init)`: `initialize()` shared promise ownership + subscriber sync retry after init failure preserving 2nd init promise without clobbering.
  4. `R2-03 / X02`: `recoverStandard()` live re-read blocking silent transitions to `TX_STATE_CORRUPT`, `READY`, and `DELETED` (0 calls, live projection refresh, no auto-switch to corrupt confirm) + valid `STANDARD` dispatch (1 call).
  5. `R2-04 / X04 & C1–C3`: live `C` vs late drift `B` (`X04`), live `B` vs exact drift `B` (`N09`), same revision different generation (`gen=1` vs `gen=2`), non-drift `IO_UNAVAILABLE` with historical preview, live `READY`, live `DELETED`, and `recoverStandard` projection authority parity.
- **FE-001 Chrome E2E (`verify-fe001-web.mjs`, 6 original + 3 new = 9/9 PASS)**:
  1. `fe001_web_rework02_r2_02_mouse_leave_reenter_and_valid_click`: real mouse leave+reenter (`0`), canvas `mouseleave` (`0`), mouse+`HIDE` (`0`), valid normal mouse click (`1` with exact 7-field credential).
  2. `fe001_web_rework02_r2_02_touch_leave_reenter_cancel_hide_and_fresh_touch`: real touch leave+reenter (`0` new), `touchCancel` (`0` new), touch+`HIDE` (`0` new), fresh touch tap (`1` new with exact 7-field credential).
  3. `fe001_web_rework02_r2_03_stale_standard_blocked_and_valid_standard_dispatched`: real press on `RecoverStandard` during silent `IO_UNAVAILABLE -> TX_STATE_CORRUPT` (`0` new, button flips `interactable=false`) + valid `STANDARD` click (`1` new, `mode='STANDARD'`).
