# FE-002-R2 Clean-Checkout Build & Typecheck Report

## 1. Cold-Start Worktree Environment

- **Clean Detached Worktree**: `E:\fe-r2-cold` checked out at `7b70cac`
- **Pre-Cold Verification** (`evidence/cold-start/00-pre-cold-state.json`):
  - `hasNodeModules: false`
  - `hasRuntimeDist: false`
  - `hasTemp: false`
  - `hasLibrary: false`
  - `hasBuild: false`
  - `hasRuntimeDistMeta: true` (versioned in Git via `apps/game-client/assets/scripts/runtime-dist.meta`, UUID `0eb909ad-3d19-43bd-a75f-2202a3d27b4b`)

## 2. Cold-Start `typecheck` Verification (`NEW-02`)

1. **Pre-fix baseline (`5ada1ef`)**: `npm --prefix apps/game-client run typecheck` exited `2` (`Cannot find module 'cc'`, `@idle-fishing/contracts`, `@idle-fishing/game-core`, `../runtime-dist/...`), logged at `evidence/red/new-02-clean-typecheck-red.log`.
2. **Missing toolchain negative test (`7b70cac`)**: `COCOS_CREATOR_EXE=Z:\nonexistent\CocosCreator.exe npm --prefix apps/game-client run typecheck` failed closed with `EXIT=1` without writing any fabricated `cc.d.ts` (`evidence/cold-start/02-new02-missing-toolchain-fail.log`).
3. **Cold-start PASS (`7b70cac`, before any Cocos build)**: `npm ci` followed directly by `npm --prefix apps/game-client run typecheck` ran `prepare-cc-declarations.mjs`, synced BE-008 declarations, invoked real `C:\ProgramData\cocos\editors\Creator\3.8.8\CocosCreator.exe` in `.build-staging/typecheck-decl` to generate real `temp/declarations/` (`cc.d.ts`, `cc.env.d.ts`, `cc.custom-macro.d.ts`, `jsb.d.ts`), deleted `.build-staging/typecheck-decl`, and passed `tsc --noEmit -p tsconfig.typecheck.json` with `EXIT=0` (`evidence/cold-start/03-new02-clean-typecheck-pass.log`).

## 3. BE-008 Runtime Artifact Fingerprint Parity

Both `E:\idle-fishing-frontend` and `E:\fe-r2-cold` built BE-008 from frozen commit `90fb179b029bbe3a894118bfe2fd93d53eacec3d` and synchronized unmodified `.mjs`/`.d.mts` modules via `sync-be008-runtime.mjs`:
- Synced files: `146` (`73` `.mjs` modules; `18` legacy spike files excluded)
- `combinedManifestSha256`: `18e45170a07527915ed6707895a9c152a44c9e6f8b495bdcfee86e2853e60a0f` (100% byte-identical across main and cold worktree)

## 4. Independent & Consecutive Cold-Start Cocos Builds (`NEW-01`)

### 4.1 Independent Cold Builds (cleaned `temp/`, `library/`, `build/`, `.build-staging/` before each target)

| Target | Build Command | Exit | Evidence |
| --- | --- | --- | --- |
| `web-mobile` | `node apps/game-client/scripts/build-cocos.mjs web-mobile` | 0 | `evidence/cold-start/05-cold-web-mobile.log` |
| `web-mobile-fe002-dev` | `node apps/game-client/scripts/build-cocos.mjs web-mobile-fe002-dev` | 0 | `evidence/cold-start/05-cold-web-mobile-fe002-dev.log` |
| `wechatgame` | `node apps/game-client/scripts/build-cocos.mjs wechatgame` | 0 | `evidence/cold-start/05-cold-wechatgame.log` |
| `web-mobile-s0` | `node apps/game-client/scripts/build-cocos.mjs web-mobile-s0` | 0 | `evidence/cold-start/05-cold-web-mobile-s0.log` |

### 4.2 Consecutive Order (`web-mobile-fe002-dev` -> `web-mobile` -> `wechatgame`) & Cold-vs-Main Digest Comparison

| Target | Cold Files / Bytes | Main Files / Bytes | Cold Digest (SHA-256) | Main Digest (SHA-256) | Differing Files | Isolation Audit |
| --- | --- | --- | --- | --- | --- | --- |
| `web-mobile` | 25 / 2,539,048 | 25 / 2,539,045 | `76f292be679cc8f1610f9d78adcc5ed2c3fe9be710358695c99c7e4cf639a626` | `b95e2181068e2fe9af3171bfd2ac66f9419fdaea61757a48ab19529cfd593c52` | `assets/main/index.js` only (24/25 files identical) | PASS (`MainGame.scene`, 0 violations) |
| `web-mobile-fe002-dev` | 25 / 2,569,712 | 25 / 2,569,714 | `5bc19f74ccb4f733fcf4c15869f86aa2a3e055293114efd868830c315c89fe64` | `e7bdfef325f8231cf4b711d0a1d539d31dab6461658518ed7d55ad060089097b` | `assets/main/index.js` only (24/25 files identical) | PASS (`Fe002Dev.scene`) |
| `wechatgame` | 37 / 2,450,996 | 37 / 2,450,995 | `bbeaf0803479a238c5a9239faf6b16d972cbf1119d59b36fe40bea83be412f1a` | `91e8c83faa1872f60879647e8bf6a70875f203437f74dc3f15a88615ad81f0dc` | `assets/main/index.js` only (36/37 files identical) | PASS (`MainGame.scene`, 0 violations) |

**Root cause of single-file `assets/main/index.js` variance (1-3 bytes)**: Cocos Creator SystemJS bundle serialization emits freshly generated `.mjs` virtual chunk hashes/order inside `assets/main/index.js` when importing `.mjs` files inside `runtime-dist/`. Scene JSON, bundle configs, `src/settings.json`, textures, BE-008 `.mjs` sources, asset dependencies, and formal isolation invariants are completely unchanged. Full file-by-file manifests are archived in `evidence/cold-start/09-cold-vs-main-manifests.json`.

## 5. Build Safety Hardening (`NEW-06`)

- **Marker sync**: `DevRuntimePorts` injection into formal `web-mobile` copy bypassed old audit (`EXIT=0`, `evidence/red/new-06-marker-bypass-red.log`) and now fails (`EXIT=1`, `NEW-06-01` PASS).
- **Pre-build staging & stale build cleanup**: Missing allowlisted asset (`NEW-06-03`) exits non-zero, cleans `.build-staging/web-mobile`, and deletes pre-existing `build/web-mobile`.
- **Missing audit script fail-closed**: Temporarily removing `audit-build-isolation.mjs` in `E:\fe-r2-cold` caused `build-cocos.mjs web-mobile` to fail (`EXIT=1`), delete `build/web-mobile` (`outExistsAfterFail=False`), and clean `.build-staging/web-mobile` (`stagingExistsAfterFail=False`, `evidence/cold-start/10-new06-missing-audit-failclosed.log`).
- **Archived `1d7e7e8` negative self-test**: Audit on archived old candidate outputs continues to FAIL as required (`NEW-06-02` PASS).
