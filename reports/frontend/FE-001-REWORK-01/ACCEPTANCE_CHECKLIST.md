# FE-001-REWORK-01 Acceptance Checklist

| # | Requirement | Status | Evidence |
|---|---|---|---|
| 1 | Verify `dev/fe-001` clean base `b930b71e0ae89bd7c08eb5df2d8fa2f6aeb41208` and Codex R1 archive `bff45e023e8446641eade50379213fca7d99ab7f` (48/48 manifest) before editing | `PASS` | Pre-dev verification completed; `HEAD` unchanged |
| 2 | Fix all 4 P1 defects (`R1-01`, `R1-02`, `R1-04`, `R1-05`) | `PASS` | `DEFECT_CLOSURE_MATRIX.md` |
| 3 | Fix all 9 P2 defects (`R1-03`, `R1-06`, `R1-07`, `R1-08`, `R1-09`, `R1-10`, `R1-11`, `R1-12`, `R1-13`) with zero deferrals | `PASS` | `DEFECT_CLOSURE_MATRIX.md` |
| 4 | Close all 13 original Codex Node failures (`N01`–`N20`: `20/20 PASS`) without modifying Codex assertions | `PASS` | `evidence/06-codex-node-review.log` |
| 5 | Close all 12 original Codex Chrome failures (`W01`–`W21`: `21/21 PASS`) without modifying Codex assertions | `PASS` | `evidence/10-codex-chrome-review.log`, `evidence/chrome-review.json` |
| 6 | Add targeted regression tests (exception lock release, stale reply vs legal rev `0` reset, node destroy, confirmation invalidation, safe-area math) | `PASS` | `tests/frontend/fe-001/fe001-shell.test.ts` (`23/23 PASS`), `evidence/05-fe001-node-tests.log` |
| 7 | Pass all 13 engineering regression commands (`npm ci`, `build:contracts`, `verify:contracts` 3/3, `build:cocos`, `fe-001` Node 23/23, `build:web`, `typecheck` 0 errors, `verify-fe001-web` 6/6, S0 `test:frontend` 36/36, S0 `verify-web-build` 40/40, `build:wechat`, `verify:wechat` 10/10, `npm run verify` 82/82) | `PASS` | `TEST_REPORT.md`, `evidence/01..15*.log` |
| 8 | Keep `@idle-fishing/contracts` consumption strictly `import type`, zero copied contract types, zero mock imports in production entry, zero global notice content-dedupe | `PASS` | `FE001-CONTRACT-01`, `FE001-ISOLATION-01`, `N15`, `N16`, `W02` |
| 9 | Keep default `Boot.scene` S0 `CodeFirstRoot` startup unchanged | `PASS` | `W01`, `evidence/default-s0.png`, `12-s0-verify-web-build.log` |
| 10 | Preserve ownership boundaries: zero changes to `docs/`, `packages/`, root configs/lockfiles, BE-001, S0 tests, `reports/frontend/FE-001/`, or `E:\idle-fishing-fe001-review-r1\` | `PASS` | `git status --short` verified |
| 11 | All newly created/edited text files use LF line endings; `EVIDENCE_MANIFEST.sha256` 100% raw-byte verified | `PASS` | `EVIDENCE_MANIFEST.sha256` |
| 12 | Hard stop: no `commit`, `push`, `merge`, `candidate/fe-001` move, formal PASS declaration, or `FE-002` work | `PASS` | `HEAD` remains `b930b71e0ae89bd7c08eb5df2d8fa2f6aeb41208` |
