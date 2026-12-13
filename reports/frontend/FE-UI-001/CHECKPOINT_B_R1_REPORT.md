# FE-UI-001 / CHECKPOINT-B-R1 · 跨分页批量出售定点整改交付报告

**本地实现状态**：`FE_UI_001_CHECKPOINT_B_R1_LOCAL_READY / CODEX_SYNC_PENDING`  
**日期**：2026-12-13 Asia/Taipei  
**规范分支**：`dev/fe-ui-001`  
**接手固定基线（HEAD）**：`d9c5fb6c9d5673c6fe0f59827fcae9af616ae7c2`（`FE-UI-001-CODEX-CHECKPOINT-B-R1-HANDOFF-01`）  
**主控授权归档**：`9e8e5f2faaa2350f93479b630c15c060eb1a0491`（`FE-UI-001-OWNER-B-R1-AUTH-01`）  
**原固定代码候选**：`39e3219a7b188890a1d4965131ef8475d553675c`  
**执行模型及会话**：Gemini Neon High（宿主 Model Selection：`Gemini 4 Neon (High)`，会话 `169ea1b6-a633-4257-986d-ce402b8b66d4`，任务专属额度 UNKNOWN；作为唯一 UI、图像、交互及表现层实现者执行 Checkpoint B-R1，Codex 为唯一 Git 提交与推送者，本会话不承担独立审核职责）

---

## 1. 缺陷根因与整改说明（`FE-UI-001-B-R1-01`）

### 1.1 根因确认
原候选 `39e3219a7b188890a1d4965131ef8475d553675c` 的 [WarehousePanel.ts](file:///E:/idle-fishing-fe-ui-001/apps/game-client/assets/scripts/ui/panels/WarehousePanel.ts) 存在两处单页截断及一处确认态复核缺口：
1. `toggleBatchSelectCommon()` 仅执行一次 `queryFish({ owner: { kind: 'WAREHOUSE' }, rarity: 'COMMON', limit: 20, sort: 'TIME_DESC' })`，忽略 `res.data.nextCursor`，当鱼护通过合法档位（如 25 格 `warehouse.1`、60 格 `warehouse.2`）扩容后，首 20 条普通鱼之后的合格鱼获完全无法被选中；若首 20 条均为锁定/策略保护/异色，甚至会误报「暂无可批售普通鱼」。
2. `requestBatchSell()` 在点击「批量出售」打开确认弹窗前也仅读取首 20 条普通鱼构造 `liveMap`，会把已在后页被选中的合格鱼误丢弃。
3. 确认弹窗 `onConfirm` 回调直接派发打开弹窗时捕获的 `ids`，缺少确认执行瞬间按当前实时状态重新校验「原确认集合 ID、资格、单鱼报价及可执行态」的二次防御；确认后 `render(s)` 与局部清理也需严格按真实成交回执 `fishIds` 同步。

### 1.2 整改架构（不扩分页上限、不改后端/契约/共享 `ConfirmDialog`）
1. 新增同级纯前端辅助模块 [WarehouseBatchSellHelper.ts](file:///E:/idle-fishing-fe-ui-001/apps/game-client/assets/scripts/ui/panels/WarehouseBatchSellHelper.ts)（含 Cocos `.meta` 文件，唯一 UUID `cca112e9-721e-4e2e-8a1b-8eeadbd15b3e`）：
   - `collectAllCommonWarehouseFish(queryFish, options?)`：固定请求 `{ owner: { kind: 'WAREHOUSE' }, rarity: 'COMMON', limit: 20, sort: 'TIME_DESC' }`，原样透传 opaque `nextCursor` 直至无下一页；单次扫描仅在全部页面完成且 `revision`、`total`、唯一 ID、游标完整闭环后才统一发布结果。
   - **一致性与故障防护**：遇到 `STALE_REVISION` 或跨页 `page.revision` 变化时立即丢弃当次全部临时页结果并从第一页重启（默认有界上限 `DEFAULT_MAX_STALE_REVISION_RETRIES = 3`）；遇到查询失败、重复/循环 `nextCursor`、空游标、带游标的空页、重复鱼获 ID、跨页 `total` 漂移或总条数不足即终止 (`nextCursor === undefined` 但 `allById.size !== total`) 等情况时 fail-closed 退出，绝不将部分页结果当作完整结果。
   - `verifyBatchSelectionAgainstScan()`：只与原有 `batchSelectedFish` ID 集合求交集，绝不自动把后捕获的新鱼纳入原批选。
   - `createConfirmedBatchSnapshot()` / `verifyConfirmedBatchSnapshot()`：锁定弹窗打开时刻的 `confirmedIds`、`confirmedPricesById` 与 `confirmedTotalGold` 快照；玩家点击确认按钮瞬间重新全分页扫描，仅当原确认集合每条鱼仍在鱼护且可售资格与单鱼报价完全一致时，才派发一笔完整的 `SELL_FISH({ fishIds, confirmProtected: false })`；若确认集合中有鱼被锁定/策略保护/移缸/售出或报价发生变化，立即阻止原确认派发，同步剔除不可售条目（仍不纳入新鱼）并在有剩余可售鱼时重新弹出最新确认弹窗，若全部失效则安全取消。
2. 更新 [WarehousePanel.ts](file:///E:/idle-fishing-fe-ui-001/apps/game-client/assets/scripts/ui/panels/WarehousePanel.ts)：
   - 保留原有全部节点名称、`getSummarySnapshot()` 既有字段（新增只读 `batchSelectedIds` 便于精确断言，原字段语义与名称不变）、展示分页 `STALE_REVISION` 重置机制及 `B03` 既有资格判断表达式；仅清理 `SELL_FISH` 回执实际成交的 `fishIds`，指令未成功时不提前抹除选中状态。

---

## 2. 实际修改与新增文件清单

经 `git status --short` 与白名单核对，本轮仅涉及下列文件：

### 修改文件（3 个）
1. [WarehousePanel.ts](file:///E:/idle-fishing-fe-ui-001/apps/game-client/assets/scripts/ui/panels/WarehousePanel.ts)：接入跨分页扫描、打开弹窗前/最终确认前双阶段全分页复核、确认窗口状态变更拦截与重确认、以及按实际 `SELL_FISH` 回执同步批选集合。
2. [run-fe-ui-001-tests.mjs](file:///E:/idle-fishing-fe-ui-001/tests/frontend/fe-ui-001/run-fe-ui-001-tests.mjs)：同步 `runtime-dist`、启用 Node 测试 `'cc'` shim hook（`--import cc-test-loader.mjs`）并纳入 `fe-ui-001-checkpoint-b-r1.test.js`（保留原 11 项测试全量执行）。
3. [tsconfig.json](file:///E:/idle-fishing-fe-ui-001/tests/frontend/fe-ui-001/tsconfig.json)：为 Node 严格测试编译映射 `"cc"` 至本地测试类型声明并纳入 `fe-ui-001-checkpoint-b-r1.test.ts`（不修改 `fe-ui-001-checkpoint-a.test.ts` 与 `fe-ui-001-checkpoint-b.test.ts`）。

### 新增文件（7 个）
1. [WarehouseBatchSellHelper.ts](file:///E:/idle-fishing-fe-ui-001/apps/game-client/assets/scripts/ui/panels/WarehouseBatchSellHelper.ts)：纯前端跨分页全选扫描、游标一致性校验、确认快照比对与失败文案辅助模块。
2. [WarehouseBatchSellHelper.ts.meta](file:///E:/idle-fishing-fe-ui-001/apps/game-client/assets/scripts/ui/panels/WarehouseBatchSellHelper.ts.meta)：Cocos Creator 3.8.8 TypeScript 元数据（`ver: "4.0.24"`, 唯一 UUID `cca112e9-721e-4e2e-8a1b-8eeadbd15b3e`）。
3. [fe-ui-001-checkpoint-b-r1.test.ts](file:///E:/idle-fishing-fe-ui-001/tests/frontend/fe-ui-001/fe-ui-001-checkpoint-b-r1.test.ts)：B-R1 真实 UI 行为测试（第一组隔离分页/异常替身 `BR1-T01~T07` + 第二组未修改 BE-009 冻结引擎 25/60 格真实交互 E2E `BR1-T08`）。
4. [cc-test-shim.d.ts](file:///E:/idle-fishing-fe-ui-001/tests/frontend/fe-ui-001/cc-test-shim.d.ts)：仅用于 `tests/frontend/fe-ui-001/` 的 `'cc'` 最小类型声明。
5. [cc-test-shim.mjs](file:///E:/idle-fishing-fe-ui-001/tests/frontend/fe-ui-001/cc-test-shim.mjs)：仅用于 `tests/frontend/fe-ui-001/` 的最小内存 `Node/Button/Label/Sprite` 测试桩，使 Node 测试可直接实例化并实点真实 `WarehousePanel` 与 `ConfirmDialog`。
6. [cc-test-loader.mjs](file:///E:/idle-fishing-fe-ui-001/tests/frontend/fe-ui-001/cc-test-loader.mjs)：Node 24 `registerHooks` 同步模块解析钩子（仅由 `run-fe-ui-001-tests.mjs` 传入）。
7. [CHECKPOINT_B_R1_REPORT.md](file:///E:/idle-fishing-fe-ui-001/reports/frontend/FE-UI-001/CHECKPOINT_B_R1_REPORT.md)：本交付报告。

---

## 3. BR1-01 ~ BR1-08 逐项完成情况

| 检查项 | 要求要点 | 完成状态 | 本轮验证与实现依据 |
| --- | --- | --- | --- |
| **BR1-01** | 固定 `WAREHOUSE`/`COMMON`/`TIME_DESC`/`limit:20` 原样透传 `nextCursor` 至无下一页；公开字段严格过滤；不硬编码仓容/扩页上限 | **DONE** | `WarehouseBatchSellHelper.ts` + `BR1-T01`（`limit <= 20` 强校验下通过 0/1/20/21/25/50/51/60/65 条）+ `BR1-T02`（含真实 BE-009 `maxPageSize=50` 边界与 `limit:51` 拒绝验证） |
| **BR1-02** | 全选与出售前复核覆盖全部分页；与当前展示筛选/排序/页码无关；复核仅求交不纳入新增鱼；报价与唯一 ID 集合一致 | **DONE** | `BR1-T03`（首 20 条均不合规、第 2 页 3 条合格全选出售）、`BR1-T04`（切换展示为 `TANK`/`UNCOMMON`/`WEIGHT_DESC` 且含 `COMMON + RECORD` 体型鱼获仍精确批选 35 条）、`BR1-T07 (b)` |
| **BR1-03** | 遵循 `STALE_REVISION` 重读第一页、不混合 revision、有界重试；异常/重复游标、空页带游标、缺条/重复 ID 安全退出 | **DONE** | `BR1-T05`（第 2 页 `STALE_REVISION` 剔除旧版临时鱼、跨页 revision 漂移整轮重读）、`BR1-T06`（6 类异常在全选与确认瞬间双阶段验证） |
| **BR1-04** | 手动锁、策略保护、异色、非普通、鱼缸鱼均排除（含跨页与边界）；0 合格无命令；取消不变资产 | **DONE** | `BR1-T01 (0条)`、`BR1-T04`、`BR1-T07 (a)`、`BR1-T08`（真实 25/60 格含锁鱼与入缸鱼保留） |
| **BR1-05** | 打开确认弹窗后新增鱼不扩批；确认前重验 ID/资格/报价/可执行态，变动时阻止原提交并重确认；无关 revision 推进且集合报价不变时可执行单笔 `SELL_FISH(..., confirmProtected:false)` | **DONE** | `BR1-T07 (b)(c)(d)(e)(f)` + `BR1-T08`（真实引擎开窗期间再钓入 1 条新鱼触发 `revision` 前进，原批次完整成交且新鱼留存） |
| **BR1-06** | 任意分页/复核/校验失败绝不派发部分或未确认 `SELL_FISH`，不降级为仅选首 20 条 | **DONE** | `BR1-T06` 验证全选与确认两阶段均派发 `0` 条命令且展示明确失败弹窗 |
| **BR1-07** | 先在原代码形成 RED，再整改形成 GREEN；隔离覆盖多档与真实冻结 BE-009 引擎闭环 | **DONE（本地闭环；真实 Chrome 25 格留 Codex 验证）** | 外部证据 `red-run.log`（11 pass / 8 fail）与 `green-run.log`（19 pass / 0 fail）；`BR1-T08` 在未修改 BE-009 引擎中合法完成 `8 -> 25 -> 60` 格扩容、移动鱼缸、锁定及 >20 / >=42 条跨页成交 |
| **BR1-08** | 保留原有 11 项 FE-UI-001 专项与历史回归不弱化 | **DONE** | `fe-ui-001` 19/19 PASS（含原 Checkpoint A 7 项与 Checkpoint B 4 项零改动通过）；历史 7 组回归 120/120 PASS；`fe-002-r2/r3/r4` 交 Codex 运行 |

---

## 4. RED / GREEN 原始证据摘要

> 完整原始 UTF-8 日志保存在仓库外证据目录 `E:\idle-fishing-fe-ui-001-evidence\checkpoint-b-r1\`（不纳入 Git）：
> - RED 日志：`E:\idle-fishing-fe-ui-001-evidence\checkpoint-b-r1\red-run.log`
> - GREEN 日志：`E:\idle-fishing-fe-ui-001-evidence\checkpoint-b-r1\green-run.log`

### 4.1 修改 `WarehousePanel.ts` 前真实 RED 结果
运行命令：`node tests/frontend/fe-ui-001/run-fe-ui-001-tests.mjs`（针对 `d9c5fb6c9d5673c6fe0f59827fcae9af616ae7c2` 原样未改 `WarehousePanel.ts`）：
- 总计：`tests 19` | `pass 11`（原 Checkpoint A 7 项 + Checkpoint B 4 项全部通过） | `fail 8`（新增 `BR1-T01 ~ BR1-T08` 全部复现截断缺陷失败）：
  - `BR1-T01`: `Count 21: full cross-page batch select must include all 21 eligible fish` -> `actual: 20, expected: 21`
  - `BR1-T02`: `20 !== 60`
  - `BR1-T03`: `0 !== 3`（第 1 页全不可售、第 2 页有 3 条可售时直接遗漏为 0）
  - `BR1-T04`: `17 !== 35`（45 条多页混合鱼护仅查首 20 条遗漏后页合格鱼）
  - `BR1-T05`: `20 !== 25`
  - `BR1-T06`: `mid-pagination query error (NOT_RUNNING on page 2): must not leave partial selection` -> `20 !== 0`
  - `BR1-T07`: `20 !== 25`
  - `BR1-T08`: 真实 BE-009 引擎 25 格扩容鱼护 `19 !== 22`（首 20 条含锁鱼、共 22 条跨页可售鱼时漏选 3 条）

### 4.2 修改后最终 GREEN 结果
同一测试脚本 `fe-ui-001-checkpoint-b-r1.test.ts` 未作改动重跑：
- 总计：`tests 19` | `pass 19` | `fail 0` | `skipped 0`（`duration_ms 922.6451`，退出码 `0`）。

---

## 5. 全量校验、回归与外部隔离构建结果

### 5.1 类型检查（最后一次代码修改后执行）
- `npm run typecheck:cocos`：退出码 `0`（**PASS**）
- `npm --prefix apps/game-client run typecheck`：退出码 `0`（**PASS**）

### 5.2 前端自动化回归（最后一次代码修改后执行，均将旧版报告重定向至 `E:\idle-fishing-fe-ui-001-evidence\checkpoint-b-r1\legacy-reports`）
- `tests/frontend/fe-ui-001/run-fe-ui-001-tests.mjs`：**19/19 PASS**（退出码 `0`）
- `tests/frontend/fe-000/run-node-tests.mjs`：**36/36 PASS**（退出码 `0`）
- `tests/frontend/fe-001/run-fe001-tests.mjs`：**32/32 PASS**（退出码 `0`）
- `tests/frontend/fe-002/run-fe002-tests.mjs`：**19/19 PASS**（退出码 `0`）
- `tests/frontend/fe-002-r1/run-fe002-r1-tests.mjs`：**11/11 PASS**（退出码 `0`）
- `tests/frontend/fe-002-r5/run-fe002-r5-tests.mjs`：**3/3 PASS**（退出码 `0`）
- `tests/frontend/fe-003/run-fe003-tests.mjs`：**6/6 PASS**（退出码 `0`）
- `tests/frontend/fe-003-r1/run-fe003-r1-tests.mjs`：**13/13 PASS**（退出码 `0`）

### 5.3 外部隔离 Cocos Creator 3.8.8 构建与静态检查
通过 `E:\idle-fishing-fe-ui-001-evidence\b-r1-local-build\run-local-build.mjs` 在外部目录构建（零写入仓库 `apps/game-client/build/`）：

| 目标平台 | Cocos 退出码 | 耗时 (ms) | staged 文件数 | 隔离审计 (`audit-build-isolation.mjs`) | 文件数 / 字节 / Digest (SHA-256) |
| --- | --- | --- | --- | --- | --- |
| `web-mobile-fe003-dev` | `36` | `79389` | `347` | **PASS**（结构隔离，未做 Layer-3 完整来源记录校验） | `143` / `4031063` / `1203e35f6ce3f4c0922096c33717623aef24befaa249b1d11a462968c5363cf8` |
| `web-mobile` | `36` | `77849` | `345` | **PASS**（结构隔离，未做 Layer-3 完整来源记录校验） | `143` / `4009294` / `977d75c8511ec0747118b0fb928aca739eddd42ec4f4c444eecd8647777eb2d6` |
| `wechatgame` | `36` | `78575` | `351` | **PASS**（结构隔离，未做 Layer-3 完整来源记录校验） | `155` / `3921240` / `69d563f9c414c8cbe82f4852bcd99c4fff941e71c29d0b8ba0c2168d7760e333` |

- `verify-wechat-build.mjs`：**PASS（10/10）**，`mainKB = 3826.8`（< `4096 KB`），`subpackageKB = 2.54`。

### 5.4 受保护边界零差异核验
`git diff --name-only HEAD -- packages config docs apps/simulator tests/backend tests/integration tests/fixtures apps/game-client/scripts apps/game-client/assets/resources apps/game-client/assets/scripts/app apps/game-client/assets/scripts/bootstrap apps/game-client/assets/scripts/platform apps/game-client/assets/scripts/testing apps/game-client/assets/scripts/ui/ConfirmDialog.ts apps/game-client/assets/scripts/ui/MainGameShellView.ts apps/game-client/assets/scripts/ui/GameTheme.ts apps/game-client/assets/scripts/ui/CodeFirstFactory.ts package.json package-lock.json reports tests/frontend/fe-ui-001/fe-ui-001-checkpoint-a.test.ts tests/frontend/fe-ui-001/fe-ui-001-checkpoint-b.test.ts` 输出为空（**0 差异**）。

---

## 6. 未完成事项与已知限制（`NOT_RUN` / 待 Codex 接手）

1. **Codex 提交态工程验证（`NOT_RUN`）**：
   - `npm ci`、基于提交态干净 detached HEAD 的正式 `build-cocos.mjs` 与 Layer-3 `verify-build-artifacts.mjs` 来源完整校验、160 文件 BE-009 指纹比对。
2. **Codex 真实浏览器复验（`NOT_RUN`）**：
   - 真实浏览器（含 25 格真实扩容鱼护逐条清点/跨页批量出售/取消/满仓恢复及三尺寸操作复验）与 `fe-002-r2` / `fe-002-r3` / `fe-002-r4` 浏览器套件由 Codex 在固定新候选上运行。
3. **历史保留事项（继续保留）**：
   - `web-mobile-fe001-dev` 退出码 34、`web-mobile-s0` 未构建、`favicon 404`、微信开发者工具与真机实测、完整性能与 Checkpoint D 全量终验；`BE-010` 保持暂停。
4. **Git 同步状态**：本工作区仅完成本地修改与验证，未执行 `git commit`、`push`、`merge` 或 `tag`，现移交 Codex 原样收件。
