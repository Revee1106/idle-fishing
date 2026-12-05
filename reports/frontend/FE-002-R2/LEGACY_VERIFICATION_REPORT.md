# FE-002-R2 Historical Web Verification Report (`NEW-04`)

## 1. Root Cause Confirmed on `5ada1ef`

Both historical browser scripts hardcoded `apps/game-client/build/web-mobile`, which was repurposed in FE-002/R1 as the formal isolated `MainGame.scene` distribution build (which intentionally excludes `Boot.scene`, `BootEntry.ts`, `MockApplicationApi.ts`, and `FormalShellView.ts`):
- `node tests/frontend/fe-000/verify-web-build.mjs`: failed with `EXIT=1` (`Timed out waiting for BootEntry ready`, `evidence/red/new-04-fe000-default-red.log`).
- `node tests/frontend/fe-001/verify-fe001-web.mjs`: failed with `EXIT=1` (`Timed out waiting for BootEntry ready`, `evidence/red/new-04-fe001-default-red.log`).

## 2. Clean Target Separation (Zero Contamination of Formal Builds)

- **Formal `web-mobile` and `wechatgame`**: `FORMAL_CORE_ASSETS` in `apps/game-client/scripts/build-cocos.mjs` is untouched; formal targets still strip all S0/FE-001/FE-002-dev/mock assets and pass `audit-build-isolation.mjs` (`0` forbidden modules/markers, `PRODUCTION_UNBOUND`).
- **FE-000 S0 Web E2E (`tests/frontend/fe-000/verify-web-build.mjs`)**:
  - Now defaults to `apps/game-client/build/web-mobile-s0` (while supporting `--build-dir=<path>` and `VERIFY_WEB_BUILD_DIR`) and validates up front that `src/settings.json` launches `Boot.scene`.
  - Executed against freshly built `web-mobile-s0` (`evidence/green/s0-web-e2e.log`): **40/40 PASS** (`EXIT=0`), zero console errors, zero uncaught exceptions.
- **FE-001 Web E2E (`tests/frontend/fe-001/verify-fe001-web.mjs`)**:
  - Added dedicated dev-only Cocos build configuration `apps/game-client/build-configs/buildConfig_web-mobile_fe001_dev.json` (`web-mobile-fe001-dev`) in `build-cocos.mjs` so FE-001 Web E2E can build and verify `Boot.scene` + `FormalShellView` + `FormalAppEntry` + `MockApplicationApi` without polluting `web-mobile`, `wechatgame`, `web-mobile-s0`, or `web-mobile-fe002-dev`.
  - `verify-fe001-web.mjs` now defaults to `apps/game-client/build/web-mobile-fe001-dev` (while supporting `--build-dir=<path>` / `VERIFY_FE001_BUILD_DIR` for any build including historical baseline `85964bb`) and checks `Boot.scene` before launching Chrome.
  - Executed against freshly built `web-mobile-fe001-dev` (`evidence/green/fe001-web.log`): **11/11 PASS** (`EXIT=0`), `consoleErr=0, pageErr=0`.
