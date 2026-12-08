# FE-003 历史全量回归与 BE-008 对照报告（Historical Regression Report）

---

## 1. BE-009 合并后全量后端基线回归

| 校验套件 | 实际结果 | 证据日志 |
| --- | --- | --- |
| `npm run verify:be009`（contracts/config/core/application/cocos + TS 消费者 + 实测用例） | **`246/246 PASS`**（exit 0，终审复测同样 exit 0） | [`01-verify-be009.log`](evidence/01-verify-be009.log)、[`17-final-gates-and-diffs.log`](evidence/17-final-gates-and-diffs.log) |
| 历史后端 `verify` + `verify:be001`～`verify:be008` + 曲线一致性校验 | **全部 exit 0** | [`04-be-historical-813.log`](evidence/04-be-historical-813.log) |

---

## 2. BE-009 运行时下全部 9 套前端 Node 回归（123/123 PASS）

日志：[`evidence/10-all-node-regression.log`](evidence/10-all-node-regression.log)（及 [`evidence/08-fe003-node.log`](evidence/08-fe003-node.log)）

| 套件 | 命令 | 用例结果 | 与 BE-008/FE-002 对比变化 |
| --- | --- | --- | --- |
| **FE-000** | `node tests/frontend/fe-000/run-node-tests.mjs` | **36/36 PASS** | 未改动断言；同步层适配无关 |
| **FE-001** | `node tests/frontend/fe-001/run-fe001-tests.mjs` | **32/32 PASS** | `tsconfig.json` `exclude` 增加 `Fe003DevBootEntry.ts` |
| **FE-002** | `node tests/frontend/fe-002/run-fe002-tests.mjs` | **19/19 PASS** | 仅 runner 切换至 `sync-be009-runtime.mjs`；因 `createIsolatedDevGameApplication` 使用兼容 `createGameApplication`，原 `B11` 仍保持通过 |
| **FE-002-R1** | `node tests/frontend/fe-002-r1/run-fe002-r1-tests.mjs` | **11/11 PASS** | 仅 runner 切换至 `sync-be009-runtime.mjs` |
| **FE-002-R2** | `node tests/frontend/fe-002-r2/run-fe002-r2-tests.mjs` | **6/6 PASS** | 仅 runner 与临时故障桩脚本名切换至 `sync-be009-runtime.mjs` |
| **FE-002-R3** | `node tests/frontend/fe-002-r3/run-fe002-r3-tests.mjs` | **5/5 PASS** | 同上（保留全部 pre-build/build/audit/decl 失败清理语义） |
| **FE-002-R4** | `node tests/frontend/fe-002-r4/run-fe002-r4-tests.mjs` | **5/5 PASS** | 同上（覆盖 20/100 轮同命令反复 `SAVE_UNCERTAIN`） |
| **FE-002-R5** | `node tests/frontend/fe-002-r5/run-fe002-r5-tests.mjs` | **3/3 PASS** | 同上（覆盖 20/20、100/100 等价句柄与信封 GC、1200/3000 边界） |
| **历史前端 Node 小计** | — | **117/117 PASS** | **零退化** |
| **FE-003 新增 Node** | `node tests/frontend/fe-003/run-fe003-tests.mjs` | **6/6 PASS** | 新增 BE-009 `ThreeSlotSaveRepository` 与门禁/适配器测试 |
| **前端 Node 总计** | — | **123/123 PASS** | **全部退出码 0** |

---

## 3. BE-009 运行时下浏览器、真鼠标与微信包回归

| 校验脚本 | 结果 | 关键观测指标 | 证据 |
| --- | --- | --- | --- |
| `verify-fe002-web.mjs` | **14/14 PASS** | `14` 截图，0 console/page error；含 `DEC-05`/`DEC-07` 正式入口 `PRODUCTION_UNBOUND`（`FORMAL_CONTENT_CONFIG_MISSING`）验证 | [`11-verify-fe002-web.log`](evidence/11-verify-fe002-web.log) |
| `probe-real-ui-player-ops.mjs` | **PASS** | 真鼠标 `START_FISHING` → 捕获 1 条（`gold=350`, `rev=15`）→ 购饵后 `gold=340` | [`12-probe-real-ui-player-ops.log`](evidence/12-probe-real-ui-player-ops.log) |
| `probe-p1-03-corrupt-drift.mjs` | **PASS** | UI 损坏漂移 A→B→C 重确认闭环 `recovered=RUNNING` | [`13-probe-p1-03-corrupt-drift.log`](evidence/13-probe-p1-03-corrupt-drift.log) |
| `verify-wechat-build.mjs` | **PASS** | 微信包 `37` 文件、`2,550,129` 字节，分包 `spike-pack` 完整 | [`14-verify-wechat-build.log`](evidence/14-verify-wechat-build.log) |
| `verify-fe001-web.mjs` | **11/11 PASS** | 横竖屏/刘海安全区/触摸与鼠键事件/`consoleErr=0, pageErr=0` | [`15-verify-fe001-web.log`](evidence/15-verify-fe001-web.log) |
| `verify-web-build.mjs`（S0 回归） | **40/40 PASS** | 真实多标签并发、A02/A03、R5-01～03、`T06` 24h、0 错误 | [`16-verify-s0-web.log`](evidence/16-verify-s0-web.log)、[`s0-web-regression-results.json`](evidence/s0-web-regression-results.json) |
| `npm --prefix apps/game-client run typecheck` | **PASS** | `ELECTRON_RUN_AS_NODE` 清除后 strict `tsc --noEmit` exit 0 | [`17-final-gates-and-diffs.log`](evidence/17-final-gates-and-diffs.log) |

---

## 4. `DEC-02` / `DEC-07` 允许迁移与保留对照记录

1. **`sync-be008-runtime.mjs` 调用路径适配（`DEC-02`）**：在 `run-fe002*.mjs`（6 个测试入口）及 `fe002-r2/r3/r4-tests.mjs`（3 处临时隔离目录故障桩）显式更新为 `sync-be009-runtime.mjs`，全部故障场景覆盖与隔离断言保持 100% 等价。
2. **`verify-fe002-web.mjs` 正式入口断言适配（`DEC-05` / `DEC-07`）**：支持 `FE002_WEB_EVIDENCE_DIR` 环境变量以避免污染冻结 `reports/frontend/FE-002/` 历史产物；在具备全套 Web 平台端口的 Chrome 下断言因 `ISS-005` 保持 `PRODUCTION_UNBOUND`（并由 `verify-fe003-chrome-persistence.mjs` 独立覆盖缺锁/缺 IDB/缺加密能力逐项拒绝）。
3. **`B11` 与真实 BE-009 `onShow()` 说明（`DEC-07`）**：实测发现 `fe002-real-engine-e2e.test.ts` 调用的 `createIsolatedDevGameApplication` 仍走 `BE-008` 兼容路径 `createGameApplication`（不启用 `ThreeSlotSaveRepository`），因此 `B11` 原生无需改写即持续 `19/19 PASS`；而真实 BE-009 `createPersistentGameApplication` 的 `onShow()` 完成离线结算转为 `RUNNING/READY` 与生成可查询离线报告、以及结算在途期间阻断业务命令（`OFFLINE_SETTLING` / `BUSY`），均已在 [`fe003-node-persistence.test.ts`](../../../tests/frontend/fe-003/fe003-node-persistence.test.ts) 与 Chrome `P05` 中完整验证通过。
4. **BE-008 历史基线完整性对照（[`18-be008-control-check.log`](evidence/18-be008-control-check.log)）**：已核实 `dev/fe-002`（`3a3d2a5b`）与 `66b70242` 代码/测试 diff 为 `0`，`apps/game-client/scripts/sync-be008-runtime.mjs` 相对 `66b70242` 保持原样未改动；独立工作树复核时因共享 `node_modules/@idle-fishing/*` 工作区链接指向已合入 BE-009 的 `packages/`，故以冻结分支 SHA 与归档 [`reports/frontend/FE-002-FINAL/FROZEN_BASELINE.md`](../FE-002-FINAL/FROZEN_BASELINE.md) 对照确认无漂移并已清理临时 worktree。
