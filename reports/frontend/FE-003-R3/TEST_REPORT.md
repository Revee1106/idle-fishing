# TEST_REPORT — FE-003-R3 完整测试与回归报告

## 1. 测试执行总览

- 候选代码提交：`c27b7ae0f41a05e489c2cb3e11e893fcc99d32e3`（`dev/fe-003`）
- 运行环境：Windows / Node `v24.20.0` / npm `11.4.2` / TypeScript `5.9.3` / Cocos Creator `3.8.8` / Chrome Headless
- 历史报告保护：统一通过 `tests/frontend/fe-003-r3/redirect-legacy-reports.cjs` 将历史测试脚本对 `reports/frontend/FE-000..FE-003-R2` 的写入重定向至 `reports/frontend/FE-003-R3/evidence/redirected-reports/`，确保未改写任何历史报告或证据。

## 2. RED 基线记录（整改前 `20f2e374...` / `b02cf486...`）

| 门禁 | 执行命令 | 结果 | 原始证据 |
|---|---|---|---|
| R3-01 RED（OBS-04 B2） | `node tests/frontend/fe-003-r3/probe-r3-01-red.mjs` | 复现缺口：`save_slot_` → `save_slotX_` 后 `audit-build-isolation.mjs` 返回 `exit=0 / PASS`；`fe003-artifact-provenance-web-mobile.json` 不存在 | `evidence/red/r3-01-red-baseline.json`、`r3-01-red-obs04-b2-audit.json` |
| R3-02 RED（Chrome Dev） | `node tests/frontend/fe-003-r3/verify-fe003-r3-dev-recovery-owner.mjs --mode=red` | 复现缺陷：`redLock` 与 `redScan` 均在销毁控制器后仍返回 `RECOVERED_VALID` 且 `diskUnchanged=false` | `evidence/red/r3-02-red-chrome.json` |

## 3. R3 定点新增验证（GREEN）

| 门禁 | 用例/断言数 | 结果 | 耗时 | 原始证据 |
|---|---|---|---|---|
| `r3-01-artifact-provenance.test.mjs`（独立克隆 + 独立 `npm ci` + 真实 Cocos 构建） | 11 用例（覆盖 §3.4 10 场景 + API 无写导出 + Cocos 失败阻断 + 纯文档后代提交 + `.creator/` 变更检测） | **11/11 PASS** | 3846.6s | `evidence/green/r3-01-artifact-provenance.log` |
| `verify-build-artifacts.mjs`（全部 6 个构建目标） | 6 目标 | **6/6 PASS** | 19.2s | `evidence/green/verify-build-artifacts-all6.json`、`logs/C12-verify-build-artifacts-all6.log` |
| `verify-formal-artifact-gate-control.mjs`（当前构建目录正负对照） | 7 对照断言 | **7/7 PASS** | 42.1s | `evidence/green/formal-artifact-gate-control.json`、`logs/C13-formal-artifact-gate-ctrl.log` |
| `verify-fe003-r3-dev-recovery-owner.mjs --mode=green` | 8 Chrome 断言 | **8/8 PASS** | 120.5s | `evidence/green/r3-02-green-chrome.json`、`logs/H03-r3-02-dev-recovery-owner.log` |

## 4. 构建、类型检查与来源门禁（`c27b7ae0...`，TASK §6.1）

| 步骤 | 命令 | 退出码 | 耗时 | 摘要 | 日志 |
|---|---|---|---|---|---|
| `C00-build-web-mobile` | `node apps/game-client/scripts/build-cocos.mjs web-mobile` | 0 | 270.3s | 25 文件 / 2,646,625 B / `d44497d9...` | `logs/C00-build-web-mobile.log` |
| `C01-build-wechatgame` | `node apps/game-client/scripts/build-cocos.mjs wechatgame` | 0 | 302.5s | 37 文件 / 2,558,572 B / `9c1230a6...` | `logs/C01-build-wechatgame.log` |
| `C02-build-fe003-dev` | `node apps/game-client/scripts/build-cocos.mjs web-mobile-fe003-dev` | 0 | 314.3s | 25 文件 / 2,668,397 B / `0c423e04...` | `logs/C02-build-fe003-dev.log` |
| `C03-build-fe002-dev` | `node apps/game-client/scripts/build-cocos.mjs web-mobile-fe002-dev` | 0 | 304.2s | 25 文件 / 2,655,783 B / `0198b7e2...` | `logs/C03-build-fe002-dev.log` |
| `C04-build-fe001-dev` | `node apps/game-client/scripts/build-cocos.mjs web-mobile-fe001-dev` | 0 | 349.6s | 36 文件 / 2,785,902 B / `8f41359e...` | `logs/C04-build-fe001-dev.log` |
| `C05-build-s0` | `node apps/game-client/scripts/build-cocos.mjs web-mobile-s0` | 0 | 243.5s | 36 文件 / 2,216,325 B / `4de701e1...` | `logs/C05-build-s0.log` |
| `C06-typecheck-cocos` | `npm run typecheck:cocos` | 0 | 22.8s | PASS | `logs/C06-typecheck-cocos.log` |
| `C07-typecheck-client` | `npm --prefix apps/game-client run typecheck` | 0 | 22.4s | PASS | `logs/C07-typecheck-client.log` |
| `C08-isolation-audit-4targets` | `audit-build-isolation.mjs`（4 目标，结构层） | 0 | 5.4s | `OVERALL: PASS`，`finalArtifactIntegrityVerified=false` | `logs/C08-isolation-audit-4targets.log` |
| `C09-wechat-static-audit` | `verify-wechat-build.mjs` | 0 | 0.4s | 10/10 PASS | `logs/C09-wechat-static-audit.log` |
| `C10-sync-build` | `sync-be009-runtime.mjs --build` | 0 | 54.6s | 160/80/80、`3353d7f4...`、`cfa162f6...` | `logs/C10-sync-build.log` |
| `C11-sync-strict-cache` | `sync-be009-runtime.mjs --strict-cache` | 0 | 2.0s | `VERIFIED_TRUSTED_BUILD_CACHE` | `logs/C11-sync-strict-cache.log` |

## 5. 前端 Node 回归（11 套件共 142 项，TASK §6.2）

| 步骤 | 套件 | 通过 / 总数 | 跳过 / 失败 | 耗时 | 日志 |
|---|---|---|---|---|---|
| `N00-fe000` | `tests/frontend/fe-000/run-node-tests.mjs` | 36 / 36 | 0 / 0 | 109.6s | `logs/N00-fe000.log` |
| `N01-fe001` | `tests/frontend/fe-001/run-fe001-tests.mjs` | 32 / 32 | 0 / 0 | 5.0s | `logs/N01-fe001.log` |
| `N02-fe002` | `tests/frontend/fe-002/run-fe002-tests.mjs` | 19 / 19 | 0 / 0 | 8.9s | `logs/N02-fe002.log` |
| `N03-fe002-r1` | `tests/frontend/fe-002-r1/run-fe002-r1-tests.mjs` | 11 / 11 | 0 / 0 | 6.4s | `logs/N03-fe002-r1.log` |
| `N04-fe002-r2` | `tests/frontend/fe-002-r2/run-fe002-r2-tests.mjs` | 6 / 6 | 0 / 0 | 16.0s | `logs/N04-fe002-r2.log` |
| `N05-fe002-r3` | `tests/frontend/fe-002-r3/run-fe002-r3-tests.mjs` | 5 / 5 | 0 / 0 | 40.6s | `logs/N05-fe002-r3.log` |
| `N06-fe002-r4` | `tests/frontend/fe-002-r4/run-fe002-r4-tests.mjs` | 5 / 5 | 0 / 0 | 23.6s | `logs/N06-fe002-r4.log` |
| `N07-fe002-r5` | `tests/frontend/fe-002-r5/run-fe002-r5-tests.mjs` | 3 / 3 | 0 / 0 | 27.3s | `logs/N07-fe002-r5.log` |
| `N08-fe003` | `tests/frontend/fe-003/run-fe003-tests.mjs` | 6 / 6 | 0 / 0 | 11.1s | `logs/N08-fe003.log` |
| `N09-fe003-r1` | `tests/frontend/fe-003-r1/run-fe003-r1-tests.mjs` | 13 / 13 | 0 / 0 | 311.6s | `logs/N09-fe003-r1.log` |
| `N10-r2-02-provenance` | `tests/frontend/fe-003-r2/r2-02-provenance.test.mjs` | 6 / 6 | 0 / 0 | 461.0s | `logs/N10-r2-02-provenance.log` |
| **合计** | **11 套件** | **142 / 142** | **0 / 0** | — | — |

## 6. Chrome 实测、OBS-05 与历史负向控制（TASK §6.2 / §6.3）

| 步骤 | 套件 | 通过 / 总数 | 耗时 | 证据 |
|---|---|---|---|---|
| `H00-fe003-persistence-25` | `verify-fe003-chrome-persistence.mjs` | 25 / 25 PASS | 480.7s | `logs/H00-fe003-persistence-25.log`、`redirected-reports/FE-003/evidence/chrome/fe003-chrome-persistence-report.json` |
| `H01-r2-01-10` | `verify-fe003-r2-chrome.mjs` | 10 / 10 PASS | 17.2s | `evidence/green/r2-01-green.json` |
| `H02-r1-7` | `verify-fe003-r1-chrome.mjs`（含 `R1_02_formal_maingame_zero_prod_db`） | 7 / 7 PASS | 130.6s | `evidence/green/r1-chrome/fe003-r1-chrome-report.json` |
| `H03-r3-02-dev-recovery-owner` | `verify-fe003-r3-dev-recovery-owner.mjs --mode=green` | 8 / 8 PASS | 120.5s | `evidence/green/r3-02-green-chrome.json` |
| `H04-obs05-lifecycle` | 归档 `512f0f66...` 原 `obs05-lifecycle.mjs` | 18 / 18 PASS | 7.2s | `evidence/green/obs05-lifecycle.json` |
| `X01-hist-1d7e7e8-negative` | `audit-build-isolation.mjs --build-root=E:\idle-fishing-review-output\FE-002-R1\candidate\apps\game-client\build` | exit 1（预期 FAIL） | 1.1s | `evidence/green/hist-1d7e7e8-audit.json` |

## 7. 未受影响范围（TASK §6.4）

- 后端 `packages/`、`docs/`、`config/`、`tests/backend/`、`apps/simulator/` 及根配置 `package.json`、`package-lock.json`、`tsconfig*.json` 保持与冻结基线 `03c64fc6...` / `f152de61...` 零差异；前端运行时消费验证（`sync-be009-runtime`、`typecheck:cocos`、142 项 Node 与全部 Chrome 套件）已全量通过，既有独立审核的 1059 项后端回归基线保持未改变。
