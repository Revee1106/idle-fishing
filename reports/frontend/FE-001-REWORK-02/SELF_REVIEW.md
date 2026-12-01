# FE-001-REWORK-02 Adversarial Self-Review (`SELF_REVIEW.md`)

## 1. Review Scope & Method

After completing the initial REWORK-02 implementation and passing the full 18-command regression suite, a line-by-line adversarial code audit was conducted against the actual `git diff` of:
- `apps/game-client/assets/scripts/app/FormalAppController.ts`
- `apps/game-client/assets/scripts/ui/FormalShellView.ts`

The audit systematically attempted to falsify all six target risk vectors specified in Section 11 of the task mandate.

## 2. Six-Vector Falsification Results

### Vector 1: Can an old operation still release a new operation's ownership?
- **Audit**: Inspected every `acquireOperation`, `releaseOperation`, `isOperationOwner`, and `finally` block across `initialize()`, `dispatchCommand()`, `recoverStandard()`, `confirmCorruptMarkerRecovery()`, `startNewGame()`, and `destroy()`.
- **Finding**: No old operation can clear a successor's lock because `releaseOperation(opToken)` strictly checks `this.activeOp?.token === opToken` and `this.activeInitPromise?.token === opToken`. Each operation acquires a unique monotonic `opToken` (`++this.nextOpToken`).
- **Additional Hardening Applied (Finding SR-01)**:
  - During falsification of `dispatchCommand`, `recoverStandard`, and `confirmCorruptMarkerRecovery`, we found a narrow hypothetical window: `releaseOperation(opToken)` had been placed *before* `convertCommandReplyNotices(res.data)` and post-recovery `this.app.read.persistence()` / `resolveActiveReconfirmationKey(...)`. If `read.persistence()` or notice conversion threw after `releaseOperation(opToken)`, the `catch` block would observe `wasOwner === false` and skip `syncFromReadApi()`, leaving `this.state.*InFlight === true` until an external update arrived.
  - **Fix**: Moved `convertCommandReplyNotices(res.data)` and post-recovery `read.persistence()` + `resolveActiveReconfirmationKey(...)` *before* `this.releaseOperation(opToken)` so zero fallible calls sit between `releaseOperation(opToken)` and `syncFromReadApi(...)`.

### Vector 2: Can any exception path cause permanent lock?
- **Audit**: Checked sync throw and async rejection paths across `app.initialize()`, `app.dispatch()`, `app.recoverSave()`, `app.startNewGame()`, plus subscriber exceptions inside `updateState()` and `destroy()` mid-flight.
- **Finding**: Every throw/rejection path enters `catch` while still owning `opToken`, releases ownership via `releaseOperation(opToken)`, publishes refreshed unlocked state via `syncFromReadApi()` (unless destroyed), and keeps `finally { this.releaseOperation(opToken); }` as an owned idempotent safety net. `initialize()` guards `activeInitPromise` assignment with `if (this.isOperationOwner(opToken))` so even a synchronous throw inside `appRef.initialize()` never caches a dead promise.
- **Verdict**: No permanent-lock path found.

### Vector 3: Can a cancelled confirmation gesture be resurrected by compatibility events or re-entering?
- **Audit**: Inspected Cocos Creator 3.8.8 `cc.js` (`_simulateEventTouch`, `Button._onTouchMove`, `NodeEventProcessor._handleMouseMove`, `PointerEventDispatcher` priority 1 vs `input` priority 0) and traced mouse, native touch, and dynamically toggled emulated touch sequences in Chrome.
- **Findings**:
  1. **Caught during E2E & fixed**: When Chrome toggles `Emulation.setTouchEmulationEnabled` mid-session after Cocos boot, Chrome delays synthesizing compatibility `mousedown`/`mouseup` until `touchend`. A `touchStart -> visibilitychange(HIDE -> SHOW) -> touchEnd` sequence would otherwise synthesize `mousedown/mouseup` after `HIDE`. Fixed by tracking guarded Web DOM `GameCanvas` `touchstart`/`touchend`/`touchcancel` (`domTouchActive`, `domTouchHandledByCocos`, `domTouchInvalidated`, `suppressNextCompatMouse`) so invalidated emulated touches suppress their delayed synthetic compatibility mouse pair without affecting native touch, real mouse clicks, or WeChat Mini Game.
  2. **Additional Hardening Applied (Finding SR-02)**: During falsification of the same emulated-touch path under `A -> B -> A` preview drift, `controller.subscribe` only invalidated `this.activeConfirmGesture` when non-null. If an emulated touch was held down while preview drifted `A -> B -> A` before `touchend`, `domTouchInvalidated` was not set.
  - **Fix**: Tracked `lastObservedCorruptPreviewKey` in `FormalShellView` so whenever `this.domTouchActive` is true and either the observed preview changes or the confirm gate becomes invalid, `this.domTouchInvalidated = true` is immediately set.
- **Verdict**: Moving back inside the button, preview `A -> B -> A`, paired `TOUCH_START` + `MOUSE_DOWN`, `touchCancel`, canvas leave, window blur/pointercancel, platform `HIDE`, and view destroy/remount can none of them resurrect a cancelled gesture.

### Vector 4: Are there any remaining real-time gate omissions?
- **Audit**: Audited all 6 buttons in `FormalShellView.ts` and all write methods in `FormalAppController.ts`:
  - `dispatchCommand` -> live `read.commandMetadata()` (`RUNNING`) & `read.persistence()` (`READY`).
  - `recoverStandard` -> live `read.persistence()` via shared `isStandardRecoveryEligible()` (`FROZEN && reason !== 'TX_STATE_CORRUPT'`).
  - `confirmCorruptMarkerRecovery` -> live `read.persistence()` (`FROZEN && TX_STATE_CORRUPT && canConfirmRecovery && confirmationsMatch`).
  - `startNewGame` -> live `read.commandMetadata()` & `read.persistence()` (`DELETED && DELETED`).
  - `initialize` -> `destroyed`, `app`, `activeInitPromise`, `hasActiveOperation()`.
  - `BtnFormalReports` / `BtnFormalBack` -> pure navigation only (zero `ApplicationApi` writes).
- **Verdict**: Zero omitted real-time gates.

### Vector 5: Can a stale recovery receipt overwrite the current preview via any other override path?
- **Audit**: Searched the entire `FormalAppController.ts` for `override` and `corruptMarkerPreview`.
- **Finding**: `overrideCorruptPreview` has been completely removed from `SyncOverrides`. `syncFromReadApi()` exclusively sets `corruptMarkerPreview = extractActiveCorruptPreview(persistence)`. Both `recoverStandard()` and `confirmCorruptMarkerRecovery()` share `resolveActiveReconfirmationKey()`, which requires `previewsExactlyMatch(result.corruptMarkerPreview, livePreview)` across full identity & 7-field confirmation binding before activating `activeReconfirmationPrompt`.
- **Verdict**: No bypass or alternate override path exists.

### Vector 6: Did any of the 9 previously closed R1 defects regress?
- **Audit & Post-Hardening Re-Verification**: After applying SR-01 and SR-02, rebuilt both `web-mobile` and `wechatgame` and re-ran all verification suites:
  - Contracts: `3/3 PASS`
  - FE-001 Node: `28/28 PASS`
  - Client Typecheck: `0 errors`
  - FE-001 Chrome E2E: `9/9 PASS`
  - R1 Original `node-review.mjs` (`N01–N20`): `20/20 PASS`
  - R1 Original `chrome-review.mjs` (`W01–W21`): `21/21 PASS`
  - R2 Original `delta-node.mjs` (`X01–X04`): `4/4 PASS`
  - R2 Original `delta-chrome.mjs` (`XW01–XW12` + `W01/W02`): `14/14 PASS`
  - R2 Original `delta-platform.mjs` (`Y01–Y03` + `W01/W02`): `5/5 PASS`
  - S0 Node: `36/36 PASS`
  - S0 Chrome: `40/40 PASS`
  - WeChat Static Audit: `10/10 PASS`
  - S0 Backend Verify: `82/82 PASS`
- **Verdict**: Zero regressions detected across all 9 previously closed R1 defects or S0 baseline.
