# FE-001-REWORK-02 UI & Real Chrome Pointer/Touch Verification

## 1. Test Methodology

All UI, viewport, safe-area, mouse, and touch assertions were executed in real headless Google Chrome (`chrome.exe`) via Chrome DevTools Protocol (`Input.dispatchMouseEvent`, `Input.dispatchTouchEvent`, `Emulation.setDeviceMetricsOverride`, `Emulation.setTouchEmulationEnabled`) against the freshly compiled official Cocos Creator 3.8.8 Web build (`apps/game-client/build/web-mobile`, 36 files / 2,241,914 bytes), using an independent zero-backend-gate `ControlledApi` recorder injected through `createProductionAppShell`.

## 2. Real Chrome Pointer & Touch Authorization Evidence (`R2-02`, `R2-03`)

### 2.1 R2 Verbatim Independent Scripts (`delta-chrome.json` & `delta-platform.json`)

| Case | Gesture / Sequence (Real Chrome CDP) | Expected `recoverSave` Delta | Observed `recoverSave` Delta | Actual Credential / Payload | Status |
|---|---|---:|---:|---|---|
| `XW02` | Mouse press on `A` -> preview `A -> B -> A` -> mouse release on `A` | 0 | **0** | `[]` | **PASS** |
| `XW03` | Mouse press on `A` -> drag to `(1, 1)` -> drag back to button -> release (no new press) | 0 | **0** | `[]` | **PASS** |
| `XW04` | Touch `touchStart` on `A` -> `touchCancel` | 0 | **0** | `[]` | **PASS** |
| `XW05` | Fresh `touchStart` on `A` -> `touchEnd` | +1 | **+1** | `mode="CONFIRM_CORRUPT_MARKER"`, `token="test-token-a"`, full 7-field `binding` (`domain="idle_fishing_formal"`, `identity={generation:"1",epoch:"review-a"}`, `expectedCorruptMarkerSha256="a"*64`, `expectedValidRevision="5"`, `expectedSlotsSnapshotSha256="c"*64`) exact match | **PASS** |
| `XW06` | Real mouse click on `BtnFormalRecoverStandard` under `IO_UNAVAILABLE` | +1 | **+1** | `mode="STANDARD"` | **PASS** |
| `Y01` | Mouse press on `BtnFormalRecoverStandard` (`IO_UNAVAILABLE`) -> silent live mutation to `TX_STATE_CORRUPT` (no publish) -> release | 0 | **0** | `[]` (`buttonBefore.interactable=true`, `requests=[]`) | **PASS** |
| `Y02` | Mouse press on `A` -> `view.node.destroy()` -> remount `FormalShellView` -> mouse release | 0 | **0** | `[]` | **PASS** |

### 2.2 Developer Real Chrome E2E Suite (`fe-web/fe001-web-e2e-results.json`)

| Case | Gesture / Sequence (Real Chrome CDP) | Expected Delta | Observed Delta | Credential / State Check | Status |
|---|---|---:|---:|---|---|
| Mouse leave + reenter | `mousePressed(target)` -> `mouseMoved(1, 1)` -> `mouseMoved(target)` -> `mouseReleased(target)` | 0 | **0** | `afterMouseLeaveReenterCount=0` | **PASS** |
| Canvas `mouseleave` | `mousePressed(target)` -> `GameCanvas mouseleave` -> `mouseReleased(target)` | 0 | **0** | `afterCanvasLeaveCount=0` | **PASS** |
| Mouse + platform `HIDE` | `mousePressed(target)` -> `visibilitychange(hidden -> visible)` -> `mouseReleased(target)` | 0 | **0** | `afterMouseHideCount=0` | **PASS** |
| Valid normal mouse click | `mousePressed(target)` -> `mouseReleased(target)` | +1 | **+1** | `afterValidMouseClickCount=1`, `credentialExactMatch=true` (`token="web-tok-a"`, full 7-field binding) | **PASS** |
| Touch leave + reenter | `touchStart(target)` -> `touchMove(1, 1)` -> `touchMove(target)` -> `touchEnd` | 0 | **0** | `baseTouchCount=1`, `afterTouchLeaveReenter=1` | **PASS** |
| Touch cancel | `touchStart(target)` -> `touchCancel` | 0 | **0** | `afterTouchCancel=1` | **PASS** |
| Touch + platform `HIDE` | `touchStart(target)` -> `visibilitychange(hidden -> visible)` -> `touchEnd` | 0 | **0** | `afterTouchHide=1` (cancelled & synthetic compat mouse suppressed) | **PASS** |
| Fresh touch click | `touchStart(target)` -> `touchEnd` | +1 | **+1** | `afterFreshTouchCount=2`, `credentialExactMatch=true` (`token="web-tok-a"`, full 7-field binding) | **PASS** |
| Stale standard recovery button | `mousePressed(RecoverStandard)` -> silent `TX_STATE_CORRUPT` -> `mouseReleased` | 0 | **0** | `beforeStaleStd=2`, `afterStaleStd=2`, `stdInteractableBefore=true`, `stdInteractableAfterRefresh=false` | **PASS** |
| Valid standard recovery click | Restore `IO_UNAVAILABLE` -> `mousePressed(RecoverStandard)` -> `mouseReleased` | +1 | **+1** | `afterValidStdCount=3`, `validStdMode="STANDARD"` | **PASS** |

## 3. Three-Viewport Safe-Area Geometry & Screenshots

All 6 toolbar buttons (`BtnFormalStartFishing`, `BtnFormalReports`, `BtnFormalConfirmCorrupt`, `BtnFormalStartNewGame`, `BtnFormalRecoverStandard`, `BtnFormalBack`) remain strictly contained inside the injected asymmetric CSS safe rectangle across all 3 viewports, with automatic landscape orientation switch verified before injecting explicit landscape insets (`XW09`, `W16`):

| Viewport & Screenshot | Injected Safe Rect L/T/R/B (CSS px) | 6-Button Bounding Box L/T/R/B (CSS px) | Verdict |
|---|---|---|---|
| Portrait `390x844` — `evidence/XW01-portrait.png` | `[0, 47, 390, 810]` | `[14.52, 269.78, 375.48, 362.15]` | **PASS** |
| Narrow `320x568` — `evidence/XW08-narrow.png` | `[70, 35, 320, 548]` | `[79.31, 189.76, 310.69, 248.97]` | **PASS** |
| Landscape `844x390` — `evidence/XW10-landscape.png` | `[44, 0, 800, 369]` | `[279.04, 58.77, 564.96, 131.94]` | **PASS** |

Additional captured real Chrome screenshots:
- `evidence/default-s0.png`, `evidence/portrait-preview-A.png`, `evidence/portrait-release-after-drift.png`, `evidence/narrow-safe-insets.png`, `evidence/landscape-real-pointer.png` (from R1 `chrome-review.mjs`)
- `evidence/fe-web/fe001-web-portrait-home-overflow.png`, `evidence/fe-web/fe001-web-portrait-corrupt-drift.png`, `evidence/fe-web/fe001-web-landscape-reports-overflow.png`, `evidence/fe-web/fe001-web-rework02-gesture-and-gate.png` (from `verify-fe001-web.mjs`)
- `evidence/s0-web/r1-green-overview.png`, `r1-green-platform.png`, `r1-green-perf24h.png`, `r1-green-modal.png`, `r5-recovery-overlay.png` (from S0 `verify-web-build.mjs`)

## 4. Platform Scope Boundary

All UI screenshots and pointer/touch records above were collected on **real Chrome Web build**. Real WeChat Mini Game runtime / device UI interaction remains **NOT_RUN**; `verify:wechat` (`10/10 PASS`) verifies static bundle structure and forbidden-API absence only.
