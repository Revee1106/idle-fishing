# FE-001-REWORK-01 Issue Report

## 1. Open Defects in FE-001-REWORK-01

- **P0 Open**: `0`
- **P1 Open**: `0`
- **P2 Open**: `0`
- **P3 Open**: `0`

All 13 defects (`R1-01`–`R1-13`) confirmed by Codex's `FE-001-R1` audit are closed and backed by automated Node and real-Chrome evidence (`DEFECT_CLOSURE_MATRIX.md`).

## 2. Non-Blocking Environmental & Boundary Observations

1. **Real `ApplicationApi` Backend Binding (Expected Boundary)**:
   - `BE-001` backend implementation is intentionally outside `FE-001-REWORK-01` scope. `FormalAppEntry.ts` remains strictly `PRODUCTION_UNBOUND` (fail-closed, zero silent mock fallback) when `realApp === null` and accepts any real `ApplicationApi` implementation via `createProductionAppShell(realApp)` (verified by `FE001-ISOLATION-01`, `N16`, `W02`).
2. **S0 `T09` Real WeChat Rewarded Video Ad (Approved Deferral from GATE-01)**:
   - Unchanged from `GATE-01` (`CONDITIONAL_PASS`): stub ad suite passes (`5/5`), while real WeChat `adUnitId` verification remains deferred until commercial/pre-release testing.
3. **S0 `verify-web-build.mjs` Default Evidence Path (Operational Note)**:
   - Running the unmodified S0 command `node tests/frontend/fe-000/verify-web-build.mjs` writes its screenshots by default to `reports/integration/FE-000-R1-INTEGRATION-REWORK-06/evidence/web-rework06/`. Per ownership and historical-evidence preservation rules, `verify-web-build.mjs` was not altered and those historical S0 files were immediately restored to `HEAD` via `git checkout --`.
4. **Extreme Asymmetric Narrow Viewport Metric (`320x568, left=70`)**:
   - In `W15` (`320x568, left=70, top=35, bottom=20`), all rendered toolbar buttons sit strictly inside `[70, 320] x [35, 548]` (`start.a.x=79.31, reports.z.x=310.69, start.a.y=189.76`) and remain pointer-clickable (`click('Reports')` succeeds). The purely analytical `ViewportSafeArea.ts` flag `buttonsReachable` evaluates `48 * 0.347 = 16.66 < 18` (`false`) at this 250px usable width, accurately signaling sub-18px scaled height without affecting rendered containment or pointer hit-testing.
