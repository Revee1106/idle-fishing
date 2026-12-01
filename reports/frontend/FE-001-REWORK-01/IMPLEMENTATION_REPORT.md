# FE-001-REWORK-01 Implementation Report

## 1. Task & Baseline Identity

- **Task**: `FE-001-REWORK-01` — Frontend Consolidated Remediation (closing all 13 defects `R1-01`–`R1-13` confirmed in Codex's independent `FE-001-R1` review)
- **Repository**: `https://github.com/Revee1106/idle-fishing.git`
- **Workspace**: `E:\idle-fishing-fe001`
- **Branch**: `dev/fe-001`
- **Base Frozen Candidate (`HEAD`, unchanged)**: `b930b71e0ae89bd7c08eb5df2d8fa2f6aeb41208` (`candidate/fe-001`)
- **Public Contract Handoff**: `250f377f9df3ce8d1a4312f097268a51f61965ec` (`handoff/be-001-contracts`)
- **Formal Design Baseline**: `94a306f2f1e1a4a8ae4d6b6e881a1c62dba44f26` (`baseline/v0.3-contract`)
- **Codex R1 Audit Archive**: `archive/fe-001-r1-review` @ `bff45e023e8446641eade50379213fca7d99ab7f` (48/48 manifest verified, read-only at `E:\idle-fishing-fe001-review-r1\reports\review\FE-001-R1\`)

## 2. Modified Files & Ownership Compliance

Only frontend-owned source and frontend test files were modified:

| File | Work Package(s) | Summary of Changes |
|---|---|---|
| `apps/game-client/assets/scripts/app/FormalAppController.ts` | A, B, C | Synchronous single-flight command/lifecycle locks (`commandInFlight`, `initInFlight`, `startNewGameInFlight`, `recoveryInFlight`) with exception-safe `try/catch/finally` release; live `ReadApi.commandMetadata()` & `ReadApi.persistence()` re-checks before every write/recovery/new-game call; live `ReadApi` revision authority without stale `CommandReply.revision` regression (supporting legal rev `0` new-epoch resets); strict 7-field corrupt-marker confirmation & `TX_STATE_CORRUPT` live validation; `canRecoverStandard` gate without bypassing corrupt confirmation; atomic `startNewGameInFlight` clear before `syncFromReadApi`; `activeReconfirmationPrompt` bound to active corrupt preview and cleared on recovery/`READY`/`DELETED`/epoch/reason change; `handlePlatformHide()`/`handlePlatformShow()` forwarding. |
| `apps/game-client/assets/scripts/ui/FormalShellView.ts` | A, B, C, D, E | `@ccclass('FormalShellNodeLifecycle')` `Component` attached to `this.node` so `view.node.destroy()` automatically detaches subscriptions, resize hooks, and platform lifecycle hooks; `RuntimeLifecycleProvider` bridge forwarding `HIDE`/`SHOW` without destroying shared controller/router; 6 real clickable buttons with strict `Button.interactable` + handler guards (`BtnFormalStartFishing`, `BtnFormalReports`, `BtnFormalConfirmCorrupt`, `BtnFormalStartNewGame`, `BtnFormalRecoverStandard`, `BtnFormalBack`); press-armed corrupt-marker confirmation (`TOUCH_START`/`MOUSE_DOWN`) invalidated immediately on preview change (0 requests sent on drift) plus rich distinguishable preview details (domain, generation/epoch, revision, short marker/slots digests, backend warning); mandatory route preemption from `reports` (`boot`/`recovery`/`deleted`) and clean stack unwind back to `home`; automatic `view.on('canvas-resize')` + `window` `resize` handling and real canvas safe-area offset & scale positioning; cached snapshot strings safe after node destroy. |
| `apps/game-client/assets/scripts/app/ShellNavigation.ts` | D | Per-mount `ActiveMountRecord` (`mountId`, `active`, `cleanups`) so exited or destroyed `ShellPageContext` instances stay permanently disposed even after navigating back to the same `pageId`, executing late `trackCleanup` immediately without polluting the new mount. |
| `apps/game-client/assets/scripts/app/ViewportSafeArea.ts` | E | Added pure `computeCanvasSafeTransform()` mapping CSS safe-area insets and `GameCanvas` bounding rect into Cocos Canvas local coordinates (`offsetX`, `offsetY`, `scale`), shared between `FormalShellView` and Node unit tests. |
| `tests/frontend/fe-001/fe001-shell.test.ts` | A–E | Added 7 targeted REWORK-01 regression tests (`23/23` total) covering single-flight serialization, sync throw & async rejection lock release, stale reply vs legal rev `0` reset, `startNewGame` retryable failure recovery, `canRecoverStandard` gate, incompatible freeze reason & stale confirmation blocking, `activeReconfirmationPrompt` clearing, platform `HIDE`/`SHOW` forwarding, permanent `ShellPageContext` disposal, and narrow/landscape `computeCanvasSafeTransform` geometry. |
| `tests/frontend/fe-001/verify-fe001-web.mjs` | C, D, E | Fixed S0 container lookup (`CodeFirstRoot`) so FE-001 screenshots have zero S0 bleed-through; changed default `--out-dir` to `reports/frontend/FE-001-REWORK-01/evidence` so frozen `reports/frontend/FE-001/` is untouched; added assertions for automatic landscape rotation, `reports` Back navigation, and direct `view.node.destroy()` auto-detachment. |

Zero modifications were made to:
- `docs/interfaces/`, `packages/contracts/`, `packages/game-config/`, `packages/game-core/`, `packages/game-application/`
- Root `package.json`, `package-lock.json`, `tsconfig*.json`, `Boot.scene`, `BootEntry.ts`, S0 test suites
- Historical `reports/frontend/FE-001/`, `reports/integration/`, or `E:\idle-fishing-fe001-review-r1\`

## 3. Architectural & Contract Guardrails Maintained

- **Contract consumption**: Production scripts consume `@idle-fishing/contracts` strictly via `import type`, verified by `FE001-CONTRACT-01` and `npm --prefix apps/game-client run typecheck`.
- **Production vs. Mock isolation**: `FormalAppEntry.ts` imports zero testing modules and stays explicitly `PRODUCTION_UNBOUND` fail-closed when `realApp === null`.
- **Notice semantics**: No global content-based deduplication was added; distinct `SUBSCRIPTION` and `COMMAND_REPLY` `BAIT_REWARD_OVERFLOW` events with identical `baitId`/counts both remain visible (`N15`).
- **Cocos Babel safety**: All `Set`/`Map` iterations use `Array.from(...)` (zero `[...set]` spreads).
- **Default S0 Boot**: `Boot.scene` and `BootEntry.ts` continue to boot `CodeFirstRoot` untouched (`W01`).
- **Git hard stop**: No `commit`, `push`, `merge`, or `candidate/fe-001` mutation was performed.
