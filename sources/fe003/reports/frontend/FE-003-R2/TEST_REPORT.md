# FE-003-R2 测试汇总报告 (`TEST_REPORT.md`)

- **执行时间**：2026-12-07
- **执行环境**：Windows (`win32/x64`)、Node.js `v24.20.0` (V8 `13.6.233.17-node.53`)、TypeScript `5.9.3`、Cocos Creator `3.8.8`、Google Chrome Headless + CDP
- **总体实测结论**：本轮全部必验非平台门禁 **0 失败**；已交付平台占位/外部依赖边界按任务要求明确保留 `NOT_RUN` / `BLOCKED`。

## 1. 红测复现基线（改动 R1 代码前于 `6126fa4` / `bca3026` 实测）

| 检查项 | 命令 | PASS | FAIL | 退出码 | 证据 |
|---|---|---|---|---|---|
| R2-01 Chrome 探针隔离红测 | `node tests/frontend/fe-003-r2/verify-fe003-r2-chrome.mjs --label=RED_BASELINE_6126fa4 --out=...` | 3 | 7 | 1 | [r2-01-red-chrome.json](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/r2-01-red-chrome.json) |
| R2-02 运行时来源闭环红测 | `node --test tests/frontend/fe-003-r2/r2-02-provenance.test.mjs` | 2 | 4 | 1 | [r2-02-red-provenance.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/r2-02-red-provenance.log) |
| R2-04 `fe-002-r2` 前置缺失红测 | `node tests/frontend/fe-002-r2/run-fe002-r2-tests.mjs` | 5 | 1 | 1 | [r2-04-red-fe002-r2.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/r2-04-red-fe002-r2.log) |

## 2. R2 定点专项绿测

| 检查项 | 命令 | PASS | FAIL | 退出码 | 证据 |
|---|---|---|---|---|---|
| **R2-01 Chrome 探针隔离 10 项绿测** | `node tests/frontend/fe-003-r2/verify-fe003-r2-chrome.mjs --label=FINAL_GREEN_R2` | 10 | 0 | 0 | [r2-01-green-chrome.json](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/r2-01-green-chrome.json) |
| **R2-02 运行时可信来源闭环 6 项绿测** | `node --test tests/frontend/fe-003-r2/r2-02-provenance.test.mjs` | 6 | 0 | 0 | [r2-02-green-provenance.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/r2-02-green-provenance.log) |
| **R2-04 `1d7e7e8` 负向候选重建与审计核实** | `node tests/frontend/fe-003-r2/recover-r2-04-candidate.mjs` | 1/1（审计负向如期 exit 1） | 0 | 0 | [r2-04-historical-candidate-recovery.json](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/r2-04-historical-candidate-recovery.json) |

## 3. 前端 Node 全量回归（总计 `136 + 6 = 142` 测试项，0 失败）

| 套件 | 命令 | PASS | FAIL | 退出码 | 证据 |
|---|---|---|---|---|---|
| `fe-000` | `node tests/frontend/fe-000/run-node-tests.mjs` | 36 | 0 | 0 | [node-fe-000.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/node-fe-000.log) |
| `fe-001` | `node tests/frontend/fe-001/run-fe001-tests.mjs` | 32 | 0 | 0 | [node-fe-001.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/node-fe-001.log) |
| `fe-002` | `node tests/frontend/fe-002/run-fe002-tests.mjs` | 19 | 0 | 0 | [node-fe-002.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/node-fe-002.log) |
| `fe-002-r1` | `node tests/frontend/fe-002-r1/run-fe002-r1-tests.mjs` | 11 | 0 | 0 | [node-fe-002-r1.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/node-fe-002-r1.log) |
| **`fe-002-r2`（含恢复后的 `NEW-06-02`）** | `node tests/frontend/fe-002-r2/run-fe002-r2-tests.mjs` | **6** | **0** | **0** | [node-fe-002-r2.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/node-fe-002-r2.log) |
| `fe-002-r3` | `node tests/frontend/fe-002-r3/run-fe002-r3-tests.mjs` | 5 | 0 | 0 | [node-fe-002-r3.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/node-fe-002-r3.log) |
| `fe-002-r4` | `node tests/frontend/fe-002-r4/run-fe002-r4-tests.mjs` | 5 | 0 | 0 | [node-fe-002-r4.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/node-fe-002-r4.log) |
| `fe-002-r5` | `node tests/frontend/fe-002-r5/run-fe002-r5-tests.mjs` | 3 | 0 | 0 | [node-fe-002-r5.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/node-fe-002-r5.log) |
| `fe-003` | `node tests/frontend/fe-003/run-fe003-tests.mjs` | 6 | 0 | 0 | [node-fe-003.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/node-fe-003.log) |
| **`fe-003-r1`（含 R2-03 Case 4B）** | `node tests/frontend/fe-003-r1/run-fe003-r1-tests.mjs` | **13** | **0** | **0** | [node-fe-003-r1.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/node-fe-003-r1.log) |

## 4. Chrome E2E、Cocos 6 目标、隔离审计与 WeChat 静态审核

| 项 | 命令 | 实测结果 | 退出码 | 证据 |
|---|---|---|---|---|
| 严格 TypeScript 检查 | `npm --prefix apps/game-client run typecheck` | PASS | 0 | [typecheck.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/typecheck.log) |
| 6 个 Cocos Creator 构建 | `node apps/game-client/scripts/build-cocos.mjs <target>` | `web-mobile`, `wechatgame`, `web-mobile-fe003-dev`, `web-mobile-fe002-dev`, `web-mobile-fe001-dev`, `web-mobile-s0` 全部成功 | 0 | [build-web-mobile.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/build-web-mobile.log) 等 6 份 |
| 4 目标构建隔离审计 | `node tests/frontend/fe-002-r1/audit-build-isolation.mjs --targets=web-mobile,web-mobile-fe002-dev,wechatgame,web-mobile-fe003-dev` | **OVERALL: PASS**（`web-mobile` `25`/`2,646,626B`、`fe002-dev` `25`/`2,655,775B`、`wechatgame` `37`/`2,558,567B`、`fe003-dev` `25`/`2,667,612B`） | 0 | [03-isolation-audit.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/03-isolation-audit.log) |
| R1-02/03/04 Chrome 7 项（含真实在途事务关闭） | `node tests/frontend/fe-003-r1/verify-fe003-r1-chrome.mjs --out-dir=...` | **7/7 PASS** | 0 | [chrome-r1.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/chrome-r1.log) |
| FE-003 Chrome 持久化 25 项 | `node tests/frontend/fe-003/verify-fe003-chrome-persistence.mjs` | **25/25 PASS** | 0 | [chrome-fe003-25.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/chrome-fe003-25.log) |
| FE-002 Web 14 项 | `node tests/frontend/fe-002/verify-fe002-web.mjs` | **14/14 PASS** | 0 | [chrome-fe002-14.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/chrome-fe002-14.log) |
| FE-002-R1 真鼠标操作 | `node tests/frontend/fe-002-r1/probe-real-ui-player-ops.mjs` | **PASS**（350->340） | 0 | [chrome-real-mouse.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/chrome-real-mouse.log) |
| FE-002-R1 损坏标记并发漂移 | `node tests/frontend/fe-002-r1/probe-p1-03-corrupt-drift.mjs` | **PASS**（`recovered=RUNNING`） | 0 | [chrome-corrupt-drift.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/chrome-corrupt-drift.log) |
| FE-001 Web 11 项 | `node tests/frontend/fe-001/verify-fe001-web.mjs` | **11/11 PASS** | 0 | [chrome-fe001-11.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/chrome-fe001-11.log) |
| S0 / FE-000 Web 40 项 | `node tests/frontend/fe-000/verify-web-build.mjs` | **40/40 PASS** | 0 | [chrome-fe000-40.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/chrome-fe000-40.log) |
| 微信静态产物审计 | `node tests/frontend/fe-000/verify-wechat-build.mjs` | **10/10 PASS**（37 文件 / `2,558,567` B） | 0 | [wechat-build-audit.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/wechat-build-audit.log) |
| Control A vs Control B + 7 探针 | `node tests/frontend/fe-003-r1/run-r1-06-historical-control.mjs --out-root=...` | A：`8/8` Node（含 `fe-002-r2` `6/6`）+ Web `14/14` + 真鼠标 + 7/7 探针；B：7/7 探针 PASS | 0 | [r1-06-control.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/r1-06-control.log) |

## 5. 后端与联合契约基线（总计 `1,059` 测试项，0 失败）

| 套件 | PASS | FAIL | 退出码 | 证据 |
|---|---:|---:|---:|---|
| `npm run verify` (`be-000`) | 82 | 0 | 0 | [be-verify.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/be-verify.log) |
| `npm run verify:be001` | 199 | 0 | 0 | [be-verify-be001.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/be-verify-be001.log) |
| `npm run verify:be002` | 155 | 0 | 0 | [be-verify-be002.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/be-verify-be002.log) |
| `npm run verify:be003` | 40 | 0 | 0 | [be-verify-be003.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/be-verify-be003.log) |
| `npm run verify:be004` | 64 | 0 | 0 | [be-verify-be004.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/be-verify-be004.log) |
| `npm run verify:be005` | 25 | 0 | 0 | [be-verify-be005.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/be-verify-be005.log) |
| `npm run verify:be006` | 45 | 0 | 0 | [be-verify-be006.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/be-verify-be006.log) |
| `npm run verify:be007` | 60 | 0 | 0 | [be-verify-be007.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/be-verify-be007.log) |
| `npm run verify:be008` | 137 | 0 | 0 | [be-verify-be008.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/be-verify-be008.log) |
| `npm run verify:be009` | 246 | 0 | 0 | [be-verify-be009.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/be-verify-be009.log) |
| `tests/integration/curve-consistency.test.ts` | 6 | 0 | 0 | [be-curve-consistency.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/be-curve-consistency.log) |
| 最终 `--strict-cache` 校验与审计 | PASS | 0 | 0 | [sync-strict-cache.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/sync-strict-cache.log) |

注：上述 `npm run verify:be004` 会在 `packages/game-core/dist/` 中产出一个便携验证文件导致随后的 `--strict-cache` 拒绝旧缓存（属 R2-02 预期拦截），随后的 `sync-be009-runtime.mjs --build` 已干净重建恢复可信缓存，并由 `sync-strict-cache.log` 与 `03-isolation-audit.log` 终审 `PASS`。

## 6. 未运行 / 阻塞门禁（保留边界）

- 微信 L5 / L6 真机与开发者工具真机验证：`NOT_RUN`。
- 微信可靠跨实例存储锁：`BLOCKED`（继续 fail-closed，`lock: null`）。
- 真实广告 SDK：`NOT_RUN`。
- `ISS-005` 正式配置包与 `IF-012` 联调：`OPEN` / `NOT_RUN`。
