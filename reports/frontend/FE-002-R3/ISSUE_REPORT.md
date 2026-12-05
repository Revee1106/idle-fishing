# FE-002-R3 Issue & Closure Report

Preserves Codex unique issue identifiers (`ORIG-01..08`, `NEW-01..06`, `FE002-R2-F01..F03`).

| Issue ID | Severity | Scope in FE-002-R3 | Status | Verification Evidence |
| --- | --- | --- | --- | --- |
| `NEW-03` (`FE002-R2-F01`) | P2 | Fixed (`R3-01`) | **FIXED / VERIFIED** | Red: Codex `retry-extra.mjs` failed (`EXIT=1`, seq 2 evicted on seq 1 replay). Green: `retry-extra.mjs` passes (`EXIT=0`), `R3-01-01..04` pass (`pendingRetryCommand` & `retryPendingCommand()` retain/replay seq 2 across 3x seq 1 replays & failures; 3,000 cmds keep `max=1` & GC reclaim 118/118). |
| `NEW-06` (`FE002-R2-F02`, `F03`) | P2 / P3 | Fixed (`R3-02`) | **FIXED / VERIFIED** | Red: Codex `failure-boundaries.mjs` showed `previousOutputExists: true`, `auditOfResidualOutput: 0` for `sync-absent`/`sync-fails`/`cocos-tool-missing`, and `stageExists: true` for `declaration-cli-failure`. Green: all 10 failure cases exit non-zero, `previousOutputExists: false`, `stageExists: false`, `publishedDeclarations: false`, standalone audit `exit=1`. |
| `NEW-01`, `NEW-02`, `NEW-04` | P1 / P2 | Preserved CLOSED | **CLOSED** (Preserved) | Cold clean worktree (`E:\fe-r3-cold` at `34a4158`): cold `typecheck` PASS, consecutive 3-target builds & isolation audit PASS, S0 40/40 PASS, FE-001 11/11 PASS. |
| `ORIG-01`, `ORIG-02`, `ORIG-08` | P1 | Preserved CLOSED | **CLOSED** (Preserved) | Isolation audit 3 targets PASS, archived `1d7e7e8` FAIL; `fe-002-r1` 11/11 PASS; `probe-p1-02-review` 9/9 PASS; real-mouse `P1-03` A→B→C drift PASS. |
| `NEW-05`, `ORIG-03..07` | P2 | Out of scope | **DEFERRED** | Preserved untouched per formal authorization. |
| WeChat DevTools, Android/iOS, BE-009/010, ISS-005, IF-012 | - | Downstream Gates | **NOT_RUN** | Static & built-in WeChat audits pass; live runtime and backend/content gates remain downstream. |
