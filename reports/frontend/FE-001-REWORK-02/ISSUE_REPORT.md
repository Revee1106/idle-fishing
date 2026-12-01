# FE-001-REWORK-02 Issue & Unverified Boundary Report

## 1. Open Implementation Defects in Scope

**None (0 open defects in `FE-001-REWORK-02` scope).**

All four R2 defects (`R2-01` / `R1-01`, `R2-02` / `R1-02`, `R2-03` / `R1-05`, `R2-04` / `R1-13`) and all five reproduced baseline failures (`X01`, `X02`, `X04`, `XW03`, `Y01`) have been fixed, verified with zero regressions across R1 (41/41), R2 (19/19 + 4/4 startup), and all 13 engineering regression commands, and are ready for independent targeted re-verification.

## 2. Issues Found & Resolved During REWORK-02 Execution

| ID | Discovery Stage | Summary | Resolution |
|---|---|---|---|
| `DEV-R2-01` | Cocos `typecheck` | `Input.EventType.MOUSE_LEAVE` is not a key of Cocos 3.8.8 `_cocos_input_input__InputEventMap` | Removed global `input.on(Input.EventType.MOUSE_LEAVE)` while retaining `Node.EventType.MOUSE_LEAVE`, global `MOUSE_MOVE`/`TOUCH_MOVE` `hitTest`, and guarded `GameCanvas` `mouseleave`. `typecheck` passed with 0 errors. |
| `DEV-R2-02` | Real Chrome E2E (`touch + HIDE`) | When `Emulation.setTouchEmulationEnabled` is toggled mid-session after Cocos boot, Chrome delays synthetic `mousedown`/`mouseup` until `touchend`, bypassing Cocos-only `HIDE` cancellation | Added guarded Web DOM `GameCanvas` `touchstart`/`touchend`/`touchcancel` tracking (`domTouchActive`, `domTouchHandledByCocos`, `domTouchInvalidated`, `suppressNextCompatMouse`) so invalidated emulated touches suppress their delayed synthetic compatibility mouse click without affecting native touch, mouse, or WeChat builds. |
| `SR-01` | Adversarial Self-Review | `releaseOperation(opToken)` ran before `convertCommandReplyNotices` and post-recovery `read.persistence()`, creating a hypothetical fault window if those threw | Moved both reads/conversions before `releaseOperation(opToken)` so any fault unwinds cleanly in `catch` while still owner; rebuilt & re-verified all suites. |
| `SR-02` | Adversarial Self-Review | In `controller.subscribe`, emulated-touch `A -> B -> A` preview drift before `touchend` did not mark `domTouchInvalidated` when `activeConfirmGesture === null` | Tracked `lastObservedCorruptPreviewKey` so preview/gate changes during active DOM touch immediately mark `domTouchInvalidated = true`; rebuilt & re-verified all suites. |

## 3. Unverified External Boundaries (Retained As-Is, Not Claimed Passed)

| Boundary | Status | Notes |
|---|---|---|
| Real backend `ApplicationApi` live integration | `NOT_RUN` | Backend `ApplicationApi` live wiring is outside `FE-001-REWORK-02` scope; `FormalAppEntry` remains strictly `PRODUCTION_UNBOUND` when `realApp === null`. |
| FE-001 real WeChat Mini Game device / DevTools runtime | `NOT_RUN` | `verify:wechat` (`10/10 PASS`) checks static build output only and does NOT equate to real device verification. |
| `T09` real rewarded video ads | `BLOCKED` | Deferred per approved `GATE-01` decision; unchanged. |
| Formal release isolation & real device performance | `NOT_RUN` | Retained at existing project gate; unchanged. |
| Backend FIFO actual disk commit semantics | Out of Scope | Owned by backend (`packages/game-application`); frontend only enforces single-flight UI ownership and forwards lifecycle events in order. |

## 4. Design Rulings Required

**None.** All four items were pure `IMPLEMENTATION_DEFECT` fixes governed directly by frozen Docs 15, 17, 19, 20 and `docs/interfaces/contracts.ts`.
