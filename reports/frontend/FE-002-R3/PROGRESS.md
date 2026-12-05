# FE-002-R3 Progress & Handoff Status

- **Status**: `FE-002_R3_READY_FOR_REVIEW`
- **Branch**: `dev/fe-002`
- **Remediation Start Commit**: `f90abf15707bf9de3916d55e282c9459f5e038b8`
- **Code & Test Commit**: `34a4158`
- **Frozen BE-008 Baseline**: `90fb179b029bbe3a894118bfe2fd93d53eacec3d`

## Completed Scope
- **`R3-01 / NEW-03` (`FE002-R2-F01`)**: Separated `pendingRetryCommand` from `lastCommand` in `FormalAppController`, added `retryPendingCommand()`, and refined `retainAndPruneRetryRecord` so pending `SAVE_UNCERTAIN` contexts survive historical idempotent replays and failing/stale commands while remaining bounded `O(1)` (`max=1` across 3,000 normal commands, `118/118` sampled `WeakRef` reclaimed). Verified with Codex `retry-extra.mjs` (`RED EXIT=1` → `GREEN EXIT=0`) and `R3-01-01..04`.
- **`R3-02 / NEW-06` (`FE002-R2-F02`, `F03`)**: Moved single-target `outDir` clearing before sync/toolchain checks after safe target/path validation in `build-cocos.mjs`, eliminated `process.exit` inside `try/finally` in `prepare-cc-declarations.mjs`, and tightened `NEW-06-01/02` precondition assertions in `fe002-r2-tests.mjs`. Verified with Codex `failure-boundaries.mjs` (`RED` → `GREEN` all 10 cases) and `R3-02-01`.
- **Full Regressions & Cold Start**: All 109/109 Node tests (`36 + 32 + 19 + 11 + 6 + 5`), cold `typecheck` & consecutive 3-target builds in `E:\fe-r3-cold`, 5/5 main Cocos builds, Chrome `14/14`, S0 `40/40`, FE-001 `11/11`, WeChat `8/8` + `10/10`, `probe-p1-02-review` `9/9`, real-mouse `P1-03` drift & `ui-player-ops`, and BE-008 `146/73` (`18e45170...`) PASS.

## Deferred / NOT_RUN (Preserved)
- `NEW-05` and `ORIG-03..07` remain deferred.
- WeChat DevTools live runtime, Android/iOS physical devices, BE-009, BE-010, ISS-005, and IF-012 remain `NOT_RUN`.
