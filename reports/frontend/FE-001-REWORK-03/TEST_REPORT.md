# FE-001-REWORK-03 测试报告（TEST_REPORT）

## 1. 执行环境与原则

- **工作区**：`E:\idle-fishing-fe001-rework03`（`HEAD=5ff399fce381f9e59a09e75b86d15a637c10045c`，分支 `dev/fe-001`）
- **验证时机**：所有 23 项命令均在最终源码定稿（含自审 Q5 `onWebCanvasTouchCancel` 加固与新增测试）之后重新完整执行；执行 Cocos 构建前均已清除环境变量 `ELECTRON_RUN_AS_NODE`。
- **退出码透明声明**：Cocos Creator 3.8.8 CLI 成功构建时的原始退出码为 `36`，仓库包装脚本完成构建产物完整性检查后返回退出码 `0`；下表严格分别记录两者。
- **边界声明**：本报告中的所有自动化测试均运行在受控 `ApplicationApi` 测试替身 / 本地无头 Chrome Web 构建 / WeChat 小游戏静态打包产物之上，**不代表真实后端盘面集成已运行，也不代表真实微信小游戏真机/开发者工具已验证**。

---

## 2. 13 项工程构建与回归命令实测结果

| 序号 | 命令 | Wrapper 退出码 | Cocos 原始退出码 | 核心结果 / 计数 | 原始日志 |
| ---: | --- | ---: | ---: | --- | --- |
| 01 | `npm ci --ignore-scripts --no-audit --no-fund` | `0` | N/A | `added 5 packages in 3s` | `evidence/logs/01-npm-ci.log` |
| 02 | `npm run build:contracts` | `0` | N/A | `@idle-fishing/contracts` 编译成功 | `evidence/logs/02-build-contracts.log` |
| 03 | `npm run verify:contracts` | `0` | N/A | **3/3 PASS** (`fail=0`) | `evidence/logs/03-verify-contracts.log` |
| 04 | `npm run build:cocos` | `0` | N/A | `9 .mjs + 9 .d.mts` 产物生成成功 | `evidence/logs/04-build-cocos.log` |
| 05 | `node tests/frontend/fe-001/run-fe001-tests.mjs` | `0` | N/A | **32/32 PASS**（原 28 项 + 本轮新增 4 项，`fail=0`） | `evidence/logs/05-fe001-node-tests.log` |
| 06 | `npm --prefix apps/game-client run build:web` | `0` | `36` | `36 files, 2195.95 KB (2248650 bytes)`，产物校验 PASS | `evidence/logs/06-build-web.log` |
| 07 | `npm --prefix apps/game-client run typecheck` | `0` | N/A | `0 errors`（Cocos `tsconfig.typecheck.json`） | `evidence/logs/07-typecheck.log` |
| 08 | `node tests/frontend/fe-001/verify-fe001-web.mjs --out-dir=reports/frontend/FE-001-REWORK-03/evidence/fe-web` | `0` | N/A | **11/11 PASS**（原 9 项 + 本轮新增 2 项，`consoleErr=0, pageErr=0`） | `evidence/logs/08-fe001-web-e2e.log` |
| 09 | `npm --prefix apps/game-client run test:frontend` | `0` | N/A | **36/36 PASS**（S0 前端 Node 回归，`fail=0, containerFail=0`） | `evidence/logs/09-s0-frontend-node.log` |
| 10 | `node tests/frontend/fe-000/verify-web-build.mjs --out-dir=reports/frontend/FE-001-REWORK-03/evidence/s0-web` | `0` | N/A | **40/40 PASS**（S0 真实 Chrome E2E 含双标签页/恢复/24h 基准，`consoleErr=0, pageErr=0`） | `evidence/logs/10-s0-web-e2e.log` |
| 11 | `npm --prefix apps/game-client run build:wechat` | `0` | `36` | `41 files, 2107.41 KB (2157987 bytes)`（主包 34 文件 + 分包 7 文件） | `evidence/logs/11-build-wechat.log` |
| 12 | `npm --prefix apps/game-client run verify:wechat` | `0` | N/A | **10/10 PASS**（仅限静态构建产物审计，非真机验证） | `evidence/logs/12-verify-wechat.log` |
| 13 | `npm run verify` | `0` | N/A | **82/82 PASS**（S0 后端/核心校验，`fail=0`） | `evidence/logs/13-s0-backend-verify.log` |

---

## 3. 原有测试与本轮新增测试拆分统计

### 3.1 FE-001 Node 测试（`tests/frontend/fe-001/fe001-shell.test.ts`）

- **原有保留测试**：**28 / 28 PASS**（零删改、零降标）
- **本轮新增测试**：**4 / 4 PASS**（套件 `FE-001-REWORK-03 Unified Operation Lifecycle Regression Suite (R3-01..R3-03)`）
  1. `R3-01 / Z01, Z02, Z07, Z08`: 覆盖 4 个业务入口在 `publishOperationStarted` 同步通知期间的状态漂移（`FROZEN->READY`、`FROZEN->TX_STATE_CORRUPT`、`seq/revision/identity` 漂移、确认凭据/预览漂移、`DELETED->RUNNING`）、通知内 `destroy()`、通知后 `ReadApi` 抛错以及正常正对照派发。
  2. `R3-02 / Z03 & Z09`: 覆盖 `dispatchCommand` 完成期单次瞬态 `getCommandMetadata` 异常、`recoverStandard` 完成期第 2 次瞬态 `getPersistenceStatus` 异常及 `startNewGame` 完成期瞬态读取异常，验证内部释放锁 + UI 同步解锁 + 写闸门精确恢复。
  3. `R3-02 Persistent ReadApi Fault`: 覆盖完成期持续 `ReadApi` 故障下的安全收口（释放锁 `inFlight=false`、4 写闸门全闭合 `false`、保留真实 `lastCommand` 回执、显式 `READ_PROJECTION_UNAVAILABLE`、零无限重试/自动重发、读恢复后可重新操作）。
  4. `R3-03 / Z06 & C02`: 覆盖 `initialize()` 在开始通知内同步重入与并发异步重入在成功、业务失败、同步抛错、销毁以及跨操作互斥（`INIT` 期间拒绝 `dispatchCommand`）场景下共享唯一底层调用与最终结果。
- **合计**：**32 / 32 PASS**（`0 fail`）

### 3.2 FE-001 真实 Chrome E2E（`tests/frontend/fe-001/verify-fe001-web.mjs`）

- **原有保留断言**：**9 / 9 PASS**（含生产未绑定入口、竖屏/横屏安全区与溢流提示、并发漂移重预览、删除态开新档、销毁零残留、R2-02 鼠标/触摸取消与合法确认、R2-03 过期标准恢复拦截、零控制台/页面错误）
- **本轮新增断言**：**2 / 2 PASS**
  1. `fe001_web_rework03_r3_04_cancelled_touch_without_compat_allows_next_two_mouse_clicks`：触摸漂移取消且未触发派生 compat mouse 后，连续两次独立真实鼠标点击均精确触发确认（`3 -> 3 -> 4 -> 5`，两次 7 字段凭据全匹配，DOM 追踪记录 `touchstart(true), touchmove(true), touchend(true), mousedown(false), mouseup(false), mousedown(false), mouseup(false)`）。
  2. `fe001_web_rework03_r3_04_cancelled_stationary_touch_suppresses_compat_then_allows_mouse_and_touch`：静止触摸在按钮内被动态预览漂移取消并触发浏览器派生兼容性鼠标事件（`mousedown(true), mouseup(true)`），验证该派生事件被精确抑制（`5 -> 5`），且紧随其后的独立鼠标点击（`5 -> 6`）与新触摸点击（`6 -> 7`）均正常成功且 7 字段凭据精确匹配。
- **合计**：**11 / 11 PASS**（`consoleErr=0, pageErr=0`）

---

## 4. 12 份原样复跑的 R1 / R2 / R3 独立审核脚本清单与核验结果

所有 12 份文件均直接提取自 `archive/fe-001-r3-review`（`5fe53f4f809b1031a1bb4d222bf2221c685bad85`），未做任何字节修改（12/12 与归档 SHA-256 逐字节一致）：

| 文件名 | 角色 | SHA-256（与 R3 归档 100% 匹配） | 执行结果 | 原始日志 / JSON 证据 |
| --- | --- | --- | --- | --- |
| `evidence/cdp-transport.mjs` | 公共 CDP 工具模块 | `c9af5907a1af69c1972b8f8446503b7f4f5d77464c90aa28a12170c8bb24c5d3` | 导入依赖 | — |
| `evidence/controlled-api.mjs` | 公共受控 API 工具模块 | `62d091f8e5124b48cc1fd9be97d02e354bc2ce0eb60fc6a8a54e17e412749724` | 导入依赖 | — |
| `evidence/node-review.mjs` | R1 Node 套件 | `ee8903b344568a30c593cd01574fbb3d83a42378bc1b22fe8fda2fe7b9390e39` | **20/20 PASS** (exit 0) | `evidence/logs/14-r1-node-review.log` |
| `evidence/chrome-review.mjs` | R1 Chrome 套件 | `019c2f722f19c84dce2aa1cd0ff9d4f2d15a2efa16c13a95765f64dd430ebf41` | **21/21 PASS** (exit 0) | `evidence/logs/15-r1-chrome-review.log`<br>`evidence/chrome-review.json` |
| `evidence/delta-node.mjs` | R2 Delta Node 套件 | `a89896f211b4ae9d6d12548765f0f85bf2457c572cadaa89cf6645c88f9b1ba6` | **4/4 PASS** (exit 0) | `evidence/logs/16-r2-delta-node.log` |
| `evidence/delta-chrome.mjs` | R2 Delta Chrome 套件 | `36361b4e1be9ed1f096c3dbf973021261cbf88acd72f04a3fa8c96e3158a3bca` | **14/14 PASS** (exit 0) | `evidence/logs/17-r2-delta-chrome.log`<br>`evidence/delta-chrome.json` |
| `evidence/delta-platform.mjs` | R2 Delta Platform 套件 | `9a171ce1586af962e28f7dc4ff48e139e425637a10b15c056ae079fe312799df` | **5/5 PASS** (exit 0) | `evidence/logs/18-r2-delta-platform.log`<br>`evidence/delta-platform.json` |
| `evidence/focused-node.mjs` | R3 Focused Node 套件 | `2dcdec691ae9bd391f635fe77e41a0f8c2667e7acb21d8869a96dadbc7c6c83c` | **10/10 PASS** (exit 0) | `evidence/logs/19-r3-focused-node.log` |
| `evidence/controls.mjs` | R3 Controls 套件 | `2dd4d84baedff27a82bc74186e32682c85ad17214a2c8ab90a13095d4b550013` | **3/3 PASS** (exit 0) | `evidence/logs/20-r3-controls.log` |
| `evidence/failure-reentry.mjs` | R3 Failure Reentry 套件 | `475a7550f51c84fb7539889d6a18275c4d0779e6b92a53dc1106040d4c18fd79` | **1/1 PASS** (exit 0) | `evidence/logs/21-r3-failure-reentry.log` |
| `evidence/focused-web.mjs` | R3 Focused Web 套件 | `0855e9717aa6693bc2b0daf0cc1477c50af1b2e0188f20b6838d74429943c9e1` | **7/7 PASS** (exit 0) | `evidence/logs/22-r3-focused-web.log`<br>`evidence/focused-web.json` |
| `evidence/gesture-trace.mjs` | R3 Gesture Trace 套件 | `17de40865a9da34f8280b81381e237ada8f6dd3d4ad8f904cb6ff66566fafb2c` | **8/8 PASS** (exit 0) | `evidence/logs/23-r3-gesture-trace.log`<br>`evidence/gesture-trace.json` |

---

## 5. 基线失败复现留证

在未做任何修改的 `5ff399fce381f9e59a09e75b86d15a637c10045c` 基线上已完整复现 R3 审核发现的所有失败项并保存原始日志：
- `evidence/baseline-repro/baseline-focused-node.log`：`3 pass / 7 fail`（`Z01`, `Z02`, `Z03`, `Z06`, `Z07`, `Z08`, `Z09` FAIL；`Z04-READY`, `Z04-DELETED`, `Z05` PASS）
- `evidence/baseline-repro/baseline-focused-web.log` & `.json`：`G05` FAIL（`n=1, after=1`）
- `evidence/baseline-repro/baseline-gesture-trace.log` & `.json`：`G05` FAIL（`n=1, after=1`）与 `G06` FAIL（`n=1, after=1`，`dom.trace = [["touchstart",true],["touchmove",true],["touchend",true],["mousedown",false],["mouseup",false]]`）
