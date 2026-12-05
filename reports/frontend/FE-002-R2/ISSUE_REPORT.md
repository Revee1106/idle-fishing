# FE-002-R2 Issue & Closure Report

Preserves unique Codex review identifiers (`ORIG-01..08`, `NEW-01..06`) without renumbering.

| Issue ID | Severity | Scope in FE-002-R2 | Status | Evidence Summary |
| --- | --- | --- | --- | --- |
| `ORIG-01` | P1 | Preserved from R1 | **CLOSED** (Preserved) | Formal `web-mobile` & `wechatgame` isolation audits PASS; cold-start + archived `1d7e7e8` negative self-test FAIL as expected. |
| `ORIG-02` | P1 | Preserved + bounded under `NEW-03` | **CLOSED** (Preserved) | `fe-002-r1` 11/11 PASS + `NEW-03-02` cross-gen O(1) revocation with 0 `app.dispatch` calls. |
| `ORIG-08` | P1 | Preserved from R1 | **CLOSED** (Preserved) | `probe-p1-03-corrupt-drift --mode=green` PASS; `fe-002-r1` 11/11 PASS. |
| `NEW-01` | **P1** | Fixed (`R2-01`) | **FIXED / VERIFIED** | Red: clean worktree `5ada1ef` failed on missing `runtime-dist.meta` (`exit=1`). Green: versioned `runtime-dist.meta` + deterministic subdirectory metas; all cold builds (`web-mobile`, `web-mobile-fe002-dev`, `wechatgame`, `web-mobile-s0`) + consecutive order `exit=0`. |
| `NEW-02` | P2 | Fixed (`R2-02`) | **FIXED / VERIFIED** | Red: clean worktree `5ada1ef` `typecheck` failed `Cannot find module 'cc'` (`exit=2`). Green: `prepare-cc-declarations.mjs` prepares real BE-008 + Cocos 3.8.8 `cc.d.ts` before any build (`exit=0`), and fails closed (`exit=1`) if `COCOS_CREATOR_EXE` missing. |
| `NEW-03` | P2 | Fixed (`R2-03`) | **FIXED / VERIFIED** | Red: 1,200 commands retained `1200` `activeRetryRecords`. Green: 200/800/1,200/3,000 commands stay `retainedRecords=1`, drop to `0` on `startNewGame()`, `WeakRef` proves GC of dropped handles, `SAVE_UNCERTAIN` recovery replay intact. |
| `NEW-04` | P2 | Fixed (`R2-04`) | **FIXED / VERIFIED** | Red: `fe-000` & `fe-001` failed `Timed out waiting for BootEntry ready` on formal `web-mobile` (`exit=1`). Green: `fe-000` defaults to `web-mobile-s0` (40/40 PASS), `fe-001` defaults to `web-mobile-fe001-dev` (11/11 PASS). |
| `NEW-06` | P3 | Fixed (`R2-05`) | **FIXED / VERIFIED** | Red: injecting `DevRuntimePorts` passed old audit (`exit=0`); pre-build failure left `.build-staging/web-mobile`. Green: audit rejects `DevRuntimePorts` et al. (`exit=1`); staging failure cleans `.build-staging` & `outDir`; missing audit script fails closed (`exit=1`) & clears `outDir`. |
| `NEW-05` | P2 | Out of scope (Deferred) | **DEFERRED** | Formal `wechatgame` still includes unreachable legacy `spike-pack`; tracked for IF-012 pre-release cleanup. |
| `ORIG-03..07` | P2 | Out of scope (Deferred) | **DEFERRED** | Historical FE-002 P2 items intentionally untouched per FE-002-R2 scope boundary. |
