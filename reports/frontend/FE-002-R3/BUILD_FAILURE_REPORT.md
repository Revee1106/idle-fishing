# FE-002-R3 Build & Declaration Failure-Closure Report (`NEW-06`)

## 1. Confirmed Defects (`FE002-R2-F02`, `FE002-R2-F03`)

On commit `f90abf1`:
1. **`FE002-R2-F02` (`build-cocos.mjs`)**: Sync script checks, `sync-be008-runtime.mjs` execution, and `CocosCreator.exe` path validation ran BEFORE `fs.rmSync(outDir, ...)`. When any of those failed, an existing valid formal build at `apps/game-client/build/web-mobile` remained untouched on disk and passed standalone `audit-build-isolation.mjs` (`auditOfResidualOutput: 0`, `evidence/red/new-06-fault-results-red.json`).
2. **`FE002-R2-F03` (`prepare-cc-declarations.mjs`)**: Internal functions called `process.exit(...)` inside `try { ... } finally { ... }`, bypassing the `finally` block and leaving `.build-staging/typecheck-decl` behind (`stageExists: true`, `evidence/red/new-06-fault-results-red.json`).

## 2. Implemented Failure-Closure Guarantees

1. **`apps/game-client/scripts/build-cocos.mjs`**:
   - Validates `CONFIG_MAP[target]`, `outName` (rejecting path separators / traversal), `outDir` containment under `apps/game-client/build`, and `configPath` BEFORE touching any files (`exit 2`).
   - Clears ONLY the validated target's `outDir` (`fs.rmSync(outDir, ...)`) BEFORE sync, Cocos CLI check, staging, Cocos build, and audits.
   - Executes sync, Cocos CLI check, staging, Cocos build, artifact copy, and audits inside unified `try / catch / finally`: `catch` removes `outDir` and propagates the exact failure exit code; `finally` always cleans `.build-staging/<target>`. Sibling build targets are never touched.
2. **`apps/game-client/scripts/prepare-cc-declarations.mjs`**:
   - Never calls `process.exit(...)` inside helpers; throws errors with `.exitCode`, stages declaration copies via `.staging` rename, clears `temp/declarations` on catch, cleans `.staging` and `.build-staging/typecheck-decl` in `finally`, and sets `process.exitCode` at the top-level `catch`.

## 3. Red vs. Green Fault Injection Matrix (`failure-boundaries.mjs` & `R3-02-01`)

| Fault Case | RED (`f90abf1`) | GREEN (`34a4158`) |
| --- | --- | --- |
| `invalid-target` (`../escape`) | — | `exit=2`, valid `web-mobile` & sibling `wechatgame` preserved |
| `sync-absent` | `exit=1`, `previousOutputExists=true`, `auditOfResidualOutput=0` | `exit=1`, `previousOutputExists=false`, `stageExists=false`, `auditOfResidualOutput=1`, sibling intact |
| `sync-fails` (exit 7) | `exit=7`, `previousOutputExists=true`, `auditOfResidualOutput=0` | `exit=7`, `previousOutputExists=false`, `stageExists=false`, `auditOfResidualOutput=1`, sibling intact |
| `cocos-tool-missing` | `exit=3`, `previousOutputExists=true`, `auditOfResidualOutput=0` | `exit=3`, `previousOutputExists=false`, `stageExists=false`, `auditOfResidualOutput=1`, sibling intact |
| `missing-asset` (`MainGame.scene` omitted) | `exit=1`, `previousOutputExists=false`, `stageExists=false` | `exit=1`, `previousOutputExists=false`, `stageExists=false`, `auditOfResidualOutput=1`, sibling intact |
| `raw-cocos-failure` (controlled exit 9) | `exit=9`, `previousOutputExists=false`, `stageExists=false` | `exit=9`, `previousOutputExists=false`, `stageExists=false`, `auditOfResidualOutput=1`, sibling intact |
| `audit-absent` | `exit=1`, `previousOutputExists=false`, `stageExists=false` | `exit=1`, `previousOutputExists=false`, `stageExists=false`, `auditOfResidualOutput=1`, sibling intact |
| `audit-failure` (controlled exit 12) | `exit=1`, `previousOutputExists=false`, `stageExists=false` | `exit=1`, `previousOutputExists=false`, `stageExists=false`, `auditOfResidualOutput=1`, sibling intact |
| `marker` (`DevRuntimePorts` injected) | `exit=1`, `previousOutputExists=false`, `stageExists=false` | `exit=1`, `previousOutputExists=false`, `stageExists=false`, `auditOfResidualOutput=1`, sibling intact |
| `declaration-tool-missing` | `exit=1`, `stageExists=false`, `publishedDeclarations=false` | `exit=1`, `stageExists=false`, `publishedDeclarations=false` |
| `declaration-cli-failure` (exit 9 + partial file) | `exit=9`, **`stageExists=true`**, `publishedDeclarations=false` | `exit=9`, **`stageExists=false`**, `publishedDeclarations=false` |

Evidence logs: `evidence/red/new-06-fault-results-red.json`, `evidence/green/new-06-fault-results-green.json`, and `evidence/green/06-fe002-r3-node.log` (`R3-02-01`).
