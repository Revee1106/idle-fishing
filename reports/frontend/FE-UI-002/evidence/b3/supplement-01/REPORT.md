# FE-UI-002-B3-SUPPLEMENT-01 定点补证与勘误报告

- **任务 ID**：`FE-UI-002-B3-SUPPLEMENT-01`
- **日期**：`2026-12-22`（Asia/Taipei, `+08:00`）
- **执行角色**：原公司机 `Gemini Neon High`（宿主 `SH-WANGWENJIE10`，会话 `999ebcef-7720-47f1-96b9-b2e1dc068ef9`）；无游戏源码修改权限；综合独审 `UNASSIGNED`
- **固定远端与提交基线**：
  - `origin/main`：`3845f911eab7eb7ee9e1163aa9ce63c12786900e`
  - 原 B3 交付 HEAD：`feb9f5f7b4d15f71e80eea97e8f60efa2e17b34a`
  - 本轮授权 HEAD：`e3422d5f5e6656e1f26dd02f7730510c30232066`
  - 接手登记提交（`HANDOFF-B3-SUPPLEMENT-01`）：`ad4814292c342af646e4fa8f5ee684c58de4f29e`
  - 补证测试提交：`a73e2d86790b7942550a71411faacd5e2a7a7528`
  - **固定 B3 游戏源码 SHA（零改动）**：`12dd6666c23eb57f7d326798a6d055134a3d1f28`

---

## 1. 逐项结论总表

| 编号 | 范围 | 结论 | 关键证据 / 用例 |
|---|---|---|---|
| `B3-GAP-01` | 购缸与升级（`B3-03`） | **`PASS`** | `B3-SUPP-01A`（UI 桩并发/取消/中途中止/禁用）+ `B3-SUPP-01B`（真实 BE-009 `SAVE-B3-SUPP-01B` `INSUFFICIENT_GOLD`/恢复/`NO_TANK_SLOT`/非法升级引擎拒绝） |
| `B3-GAP-02` | 鱼获归属与保护（`B3-04`） | **`PASS`** | `B3-SUPP-02`（鱼护 + 水族馆双入口、唯一 `fishId` 归属、锁定保护、连点/换缸/过期、`TANK_FULL` 与 `WAREHOUSE_FULL` 腾位后同鱼重试、`TANK_INCOMPATIBLE` 与固定配置不可达超重证明） |
| `B3-GAP-03` | 同档完整闭环（`B3-08`） | **`FAIL`（复现真实产品缺陷 `DEFECT-B3-SUPP-01`，源码未改）** | `B3-SUPP-03`（`SAVE-B3-SUPP-03-LOOP`）未弱化真实复现 `AquariumPanel.ts:638-642` 未重绘导致的按钮卡禁用；诊断对照 `B3-SUPP-03-DIAG`（`SAVE-B3-SUPP-03-DIAG`）确认经前台 `tick()` 刷新后步骤 4～9 与主页同步/金流账目无数据或结算缺陷 |
| `B3-OBS-01` | 试玩副本 `526/526` vs `525/526` 勘误 | **`PASS`（已核实并勘误）** | 只读核验 `output/wechatgame-v1-dev`（`526` 文件）vs `devtools-project`（`527` 文件，`525/526` 匹配 + `1` 差异 + `1` 额外）及 T1→T2→T3 完整时间线 |

---

## 2. 执行命令、缓存核验与退出码

- **唯一测试命令**：`node tests/frontend/fe-ui-002/run-fe-ui-002-b3-tests.mjs --no-build`
- **入口改动**：仅在 `tests/frontend/fe-ui-002/run-fe-ui-002-b3-tests.mjs` 增加 `process.argv.includes('--no-build')` 透传给 `sync-be009-runtime.mjs`；保留默认行为与全部既有校验；未修改被调用脚本。
- **可信缓存核验**：**`[FE-003 Sync] PASS (VERIFIED_TRUSTED_BUILD_CACHE)`**
  - `inputDigestSha256`: `34cbdd583e1228c4cba686961903acb86516e0a9963f659323e0fa30a9623b67`
  - `combinedManifestSha256`: `3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9`
  - `contractsDistIndexDtsSha256`: `cfa162f62ee73fe429cb97a256ccf1b9c38a73dc08140822ef54c39abc928781`
  - 未回退重建，未重跑游戏、引擎或任何包体构建。
- **时间与退出码**：
  - 开始：`2026-12-22T05:35:16Z`（`2026-12-22 13:35:16 +08:00`）
  - 结束：`2026-12-22T05:36:00Z`（`duration_ms 13703.4938`）
  - **退出码：`1`**（`13` 项：`12 PASS`、`1 FAIL`、`0 cancelled`、`0 skipped`；唯一失败项为故意未弱化的真实产品缺陷复现用例 `B3-SUPP-03`）
- **脱敏原始日志**：[b3-supplement-01-test-run.txt](b3-supplement-01-test-run.txt)

---

## 3. 证据类型严格区分

| 证据类别 | 对应测试 / 资料 | 用途与边界 |
|---|---|---|
| **真实未修改 BE-009 引擎结算** | `B3-SUPP-01B`（`SAVE-B3-SUPP-01B`）、`B3-SUPP-02` Part B（`SAVE-B3-SUPP-02`）、`B3-SUPP-03`（`SAVE-B3-SUPP-03-LOOP`）、`B3-SUPP-03-DIAG`（`SAVE-B3-SUPP-03-DIAG`）、既有 8 项中真实引擎用例 | 证明真实余额、扣款、拒绝码、唯一归属、锁定保护、空间与金流闭合；**独立新测试档，绝不与微信 Session S1 拼接** |
| **UI 桩派发 / 并发护栏** | `B3-SUPP-01A`、`B3-SUPP-02` Part A、既有 `B3-02/03/04` 并发桩用例 | 仅证明控件取消零派发、回执前连点拦截、`localCommandInFlight` 防重、中途中止与过期选择防静默替代；**不用于证明资产结算** |
| **微信开发者工具手工实测** | 历史原交付 `evidence/b3/`（Session S1） | 本轮**未重跑**微信试玩，原截图与证据原样保留未改动 |

---

## 4. `B3-GAP-01..03` 断言位置与结果明细

源文件：`tests/frontend/fe-ui-002/fe-ui-002-b3-aquarium-collection.test.ts`（`describe` 起始于第 `1072` 行；原有 `8` 项用例未删未弱化）。

### 4.1 `B3-GAP-01`（购缸与升级）— **`PASS`**

- **`B3-SUPP-01A` [UI STUB]（`L1073–1199`）**：
  - `BUY_TANK`：打开 `购买观赏鱼缸确认` → 点击真实 `BtnDialogCancel` 断言 `0` 派发；重新打开 → 真实 `BtnDialogConfirm` 第 1 次点击立即隐藏弹层（`overlay.active === false`，清空 `onConfirmCb`），紧接第 2 次直接触发 `BtnDialogConfirm` 被拦截，第 3 次点击 `BtnBuyTank` 被 `localCommandInFlight` 拦截 → 共 `3` 次输入仅产生 **`1` 次** `{ type: 'BUY_TANK', typeId: 'tank.basic', slot: 1 }` 派发；确认期间图录变更移除目标型号后点击确认 → `0` 新增派发并提示 `目标鱼缸型号已变动`。
  - `UPGRADE_TANK`：选中非合法目标 `tank.salt` 时 `BtnUpgradeTank.interactable === false`（`0` 派发）；切至 `tank.premium` 后验证 `BtnDialogCancel` `0` 派发；回执前连续 `3` 次输入（`2× BtnDialogConfirm` + `1× BtnUpgradeTank`）仅产生 **`1` 次** `{ type: 'UPGRADE_TANK', tankId: 'tank-owned-1', typeId: 'tank.premium' }` 派发；确认期间目标鱼缸被移除 → `0` 新增派发并提示 `当前鱼缸状态已变更`。
- **`B3-SUPP-01B` [REAL ENGINE `SAVE-B3-SUPP-01B`]（`L1200–1344`）**：
  - 初始金币 `300`，自然垂钓 `6` 条后解锁 `achievement.catch1`（`+50`）与 `achievement.complex`（`+50`）→ `400` 金币（与 `300 + statistics.goldIn` 完全相等）。
  - 合法调用 `BUY`（`offer.rod.plus`/`offer.line.plus`/`offer.reusable`/`offer.bait`）将金币合法降至 `< 30`，满足空槽 `#1` 与 `condition=ALL` 前置；点击 `BtnBuyTank` + 快速连点 `2× BtnDialogConfirm` → `nextSeq` 仅增 `1`，实收 **`INSUFFICIENT_GOLD`**，提示 `金币不足`，金币 `0` 误扣，`tanks.length === 0`。
  - 合法售鱼恢复金币 `>= 30`，购入 `tank.basic`（`slot: 1`）+ 连点确认 → `nextSeq` 仅增 `1`，实扣 **`-30` 金币**。
  - 在 `slot.0` 已满（`1/1`）且金币 `>= 50`（足买 `40` 金 `tank.salt`）时触发购买 → 实收 **`NO_TANK_SLOT`**，金币 `0` 误扣，`tanks.length === 1`。
  - 合法花销至金币 `< 100`，对 `tank.basic` 发起升级 `tank.premium` + 连点确认 → `nextSeq` 仅增 `1`，实收 **`INSUFFICIENT_GOLD`**，提示 `金币不足`，金币 `0` 误扣，缸型仍为 `tank.basic`。
  - 合法售鱼恢复金币 `>= 100` 后升级至 `tank.premium` + 连点确认 → `nextSeq` 仅增 `1`，实扣 **`-100` 金币**，容量 `totalSpace === '20'`。
  - 非法升级双层区分：UI 对 `tank.salt` 禁用 `BtnUpgradeTank`（`interactable === false`）；直接向真实引擎派发 `UPGRADE_TANK(tank.premium -> tank.salt)` → `ok === false` 且带非空错误码，金币 `0` 误扣，缸型维持 `tank.premium`。
  - 账目闭合：`goldInitial + goldIn - goldOut === finalGold`。

### 4.2 `B3-GAP-02`（鱼获归属与保护）— **`PASS`**

- **`B3-SUPP-02`（`L1345–1673`）**：
  - **Part A [UI STUB]**：覆盖 `WarehousePanel` `BtnWhMove` 与 `AquariumPanel` `BtnMoveTankFishOut` 回执前连点（均严格 `1` 次 `MOVE_FISH`，参数与所选 `fishId`/`destination` 精确一致）；覆盖 `BtnAqSlot_0`↔`BtnAqSlot_1` 换缸重置选中鱼；覆盖 `selectedTankFishId` 过期时提示 `已不在当前鱼缸` 且 `0` 派发（禁止静默替换为 `f-t1-B`）。
  - **Part B [REAL ENGINE `SAVE-B3-SUPP-02`]**：
    - 入口一（`WarehousePanel`）：对 `F1` 执行 `BtnWhLock`（`manualLocked=true, protected=true`）→ 点击 `BtnWhMove` 移入 `tank.basic` → 全分页扫描断言 `F1` 在鱼护+全部鱼缸中**出现次数 === 1**（唯一归属 `TANK`），锁定与保护保持 `true`，鱼护 `-1`，`usedSpace >= 1`。
    - 入口二（`AquariumPanel`）：选中 `F1` 卡片点击 `BtnMoveTankFishOut` → 唯一归属 `WAREHOUSE`，锁定保护保持 `true`，鱼护恢复原数、`usedSpace === 0`；再通过 `BtnMoveWarehouseFishToTank` 移回 `TANK` → 唯一归属与锁定保护保持不变。
    - **`TANK_FULL` 腾位后同鱼重试**：向 `tank.basic`（`5` 格）连续移入至触发真实 `TANK_FULL`，记录被拒鱼 `overflowFishId`（仍唯一在 `WAREHOUSE`）→ 移出缸内鱼腾空空间 → 以**完全相同的 `overflowFishId`** 重试移入 → `ok === true`，唯一归属 `TANK`。
    - **`WAREHOUSE_FULL` 腾位后同鱼重试**：保持 `retFishId` 在缸内，自然垂钓填满鱼护 `8/8`（若出现 `pending` 则先合法售出以保持 `pending === null && count === 8`）→ 对 `retFishId` 执行移出被拒 **`WAREHOUSE_FULL`**（仍唯一在 `TANK`）→ 合法售出另 1 条未锁定鱼护鱼（`!== retFishId`）降至 `7/8` → 以**完全相同的 `retFishId`** 重试移出 → `ok === true`，鱼护 `8/8`、缸 `0` 条、`retFishId` 唯一归属 `WAREHOUSE`。
    - **水域不兼容 vs 超重可达性明确区分**：合法赚取并扩槽 `slot.1` 后购入 `tank.salt`（`SALT`），切至 `BtnAqSlot_1` 尝试移入淡水鱼 → 实收 **`TANK_INCOMPATIBLE`** 且鱼仍唯一在 `WAREHOUSE`。同时直接核验固定不可变 `DevConfigFixture.ts` 边界：`max(species.maxWeightG) = 199g < min(tank.maxWeightG) = 250g`，**证实超重拒绝在当前固定配置下自然不可达**（未改配置、未伪造通过）。
    - 账目闭合：`goldInitial + goldIn - goldOut === finalGold`。

### 4.3 `B3-GAP-03`（同档完整闭环）— **`FAIL`（复现真实产品缺陷 `DEFECT-B3-SUPP-01`）**

- **`B3-SUPP-03` [REAL ENGINE `SAVE-B3-SUPP-03-LOOP`]（`L1674–1818`）**：
  - 按 `主页自然垂钓 → 鱼护锁定 → 水族馆购缸` 顺序执行完毕后，等待 `waitIdle(bundle)` 并连续刷新微任务（确保 `localCommandInFlight` 已归零）。
  - 在**不调用额外 `tick()`、不手动 `panel.render()`** 的情况下点击 `BtnMoveWarehouseFishToTank`，稳定复现失败：
    - `AssertionError [ERR_ASSERTION]: Button "BtnMoveWarehouseFishToTank" must be interactable (false !== true)`
- **诊断对照 `B3-SUPP-03-DIAG` [DIAGNOSTIC POST-TICK ONLY]（`L1819–1962`）**：
  - 声明：**不豁免 `B3-SUPP-03` 缺陷**。
  - 在独立新档 `SAVE-B3-SUPP-03-DIAG` 上于 `BUY_TANK`、`MoveIn`、`MoveOut` 后各显式调用一次 `await bundle.controller.tick()` 模拟线上 `GameForegroundTicker`（250ms 间隔），完整跑通全部 9 步：
    1. 主页自然垂钓（`>= 2` 条，`300 → 350` 金，`achievement.catch1` `+50`）
    2. 鱼护页锁定目标鱼
    3. 水族馆购入 `tank.basic`（`350 → 320` 金）
    4. 移入目标鱼（唯一归属 `TANK`，锁定保护保留，鱼护 `-1`）
    5. 图鉴页（含已发现 `species.carp`，排除 `species.hidden`）
    6. 钓鱼纪录页（首行可见，无 `{"` 或 `scope` 键泄露）
    7. 纪录历史弹层（保留原始不透明 `scopeKey`，正文无 `{"` 或 `rewardBaselineG`）
    8. 水族馆移回目标鱼（唯一归属 `WAREHOUSE`，锁定保护保留，缸 `0` 条/`0` 空间，鱼护恢复）
    9. 返回主页（`route === 'home'`，`home.warehouseCount === state.inventory.count`，`home.gold === '320'`，顶栏 `MainHeaderTitle === '320'`，`goldIn='50'`, `goldOut='30'`, `300 + 50 - 30 === 320`）
  - **结论**：除 `DEFECT-B3-SUPP-01`（命令结束后未主动重绘）外，下游归属、保护、图鉴、纪录、历史、账目及主页同步全部 **`0` 缺陷**。

---

## 5. 新发现产品缺陷报告：`DEFECT-B3-SUPP-01`（未修改源码）

- **位置**：`apps/game-client/assets/scripts/ui/panels/AquariumPanel.ts` 第 `638–642` 行（`runGuardedCommand`）
- **现象**：水族馆发出 `BUY_TANK` / `UPGRADE_TANK` / `MOVE_FISH` 并在回执完成、`localCommandInFlight` 在 `.finally()` 中重置为 `false` 后，操作按钮（`BtnMoveWarehouseFishToTank`、`BtnMoveTankFishOut`、`BtnBuyTank`、`BtnUpgradeTank`）仍保持 `interactable === false`，直至下一次外部触发 `render()`。
- **根因**：
  - `FormalAppController.dispatchCommand()` 在 Promise 决议进入调用方 `.finally()` **之前**同步清空 `commandInFlight` 并通知订阅者；因此 `AquariumPanel.render()` 在 `localCommandInFlight` 仍为 `true` 时执行，将按钮置为禁用。
  - 随后的 `.finally()` 仅写 `this.localCommandInFlight = false;`，**漏掉了重绘调用**（对比：`WarehousePanel.ts:728-734` 与 `ShopPanel.ts:395` 均在 `.finally()` 末尾显式调用 `this.render(latest)`）。
- **实际运行影响**：
  - 在 `enableAutoTicker: true`（线上正常前台，250ms 间隔）时，`GameForegroundTicker` 的下一次 `controller.tick()` 会通过 `FormalAppController.ts:1451`（`this.syncFromReadApi({})`）触发重绘，约有 **0～250ms 短暂假禁用窗口**；
  - 在关闭自动 ticker 或后台停刷场景下，按钮将**持续卡禁用**直至切页或再次操作触发重绘。
- **处置状态**：严格遵守本轮无源码修改权限，**未修改 `AquariumPanel.ts`**，已保留 `B3-SUPP-03` 未弱化失败用例作为证据，提请主控复核与项目负责人裁决是否另行授权定点修复。

---

## 6. `B3-OBS-01` 试玩副本一致性核验与勘误

针对原 [evidence/b3/b3-wx-v1-dev-summary.txt](../b3-wx-v1-dev-summary.txt) 第 `13` 行记录 **`526/526 matched (0 diffs)`** 与原 [B3-REPORT.md](../../B3-REPORT.md) §6.1 及 `DELIVERY-B3-01` 记录 **`525/526`** 的差异，本轮已对留存原现场与执行转录做纯只读核验（未改旧文、未重建、未重制副本，不含测试 AppID）：

### 6.1 完整可核证时间线

| 时点 | 事实与证据来源 | `output/wechatgame-v1-dev` | `devtools-project` | 差异说明 |
|---|---|---|---|---|
| **T0** `2026-12-21 15:20–15:22 +08:00` | `wx-v1-dev` 隔离构建与验证落盘（`records/build-record.json` `279,512 B` `15:20:41`，`records/verify-report.json` `4,037 B` `15:22:17`） | `526` 文件；`project.config.json` = `463 B`（`15:20:28`，`touristappid`） | 尚未创建 | 原始构建产物保持 `touristappid` |
| **T1** `2026-12-21 ~16:15–16:16 +08:00` | 会话记录原样复制 `output/wechatgame-v1-dev` → `devtools-project` 并逐文件 SHA-256 校验（写入 `b3-wx-v1-dev-summary.txt:13`） | `526` 文件 | `526` 文件（此时仍为 `touristappid`） | **`526/526 matched (0 diffs)`**（配置替换**前**快照） |
| **T2** `2026-12-21 ~17:04 +08:00` | 因 `touristappid` 触发开发者工具 `2.01.2510280` 落回小程序欢迎页，仅从 `b3-before/devtools-project` 复制 `project.config.json` 与 `project.private.config.json` 至仓库外 `b3-after/.../devtools-project` | **未改动**：仍为 `526` 文件、`touristappid` | **`527` 文件**：含替换后的 `project.config.json`（含开发测试 AppID，已脱敏）及新增 `project.private.config.json`（`622 B`） | 相对 `526` 个原始输出文件变为 **`525/526` 匹配**、`1` 差异（`project.config.json`）、`1` 额外（`project.private.config.json`） |
| **T3** `2026-12-22 09:49:54 +08:00`（本次实盘复核） | 开发者工具重开试玩副本并写入 `project.config.json` | **`526` 文件**；`project.config.json` = `463 B`、`15:20:28`、`isTourist=True` | **`527` 文件**；`project.config.json` = `1,338 B`、`2026-12-22 09:49:54`、`isTourist=False`；`project.private.config.json` = `622 B`、`2026-12-21 14:07:49` | **`MATCH=525 / OUT_COUNT=526 / DEV_COUNT=527`**，`DIFF=project.config.json`，`EXTRA=project.private.config.json` |

### 6.2 勘误结论

- **不存在产物篡改或源码不一致**：`output/wechatgame-v1-dev` 自构建完成（T0）起始终为 `526` 个文件且保留 `touristappid`；`devtools-project` 中其余 `525` 个运行文件与原始构建产物 SHA-256 100% 相同。
- **文本矛盾成因**：`b3-wx-v1-dev-summary.txt:13` 记录的是 **T1（配置替换前）** `526/526` 快照且后续未刷新；而 `B3-REPORT.md` §6.1 及 `DELIVERY-B3-01` 记录的是 **T2/T3（配置替换后）** 以 `output/` 的 `526` 为分母的 `525/526` 结果，并省略了 `devtools-project` 总文件数为 `527`（含 `project.private.config.json`）及 T1→T2 的切换时点。
- **原件保护**：原 `b3-wx-v1-dev-summary.txt` 与原 `evidence/b3/SHA256SUMS.txt` 保持字节不变，本勘误仅通过追加方式归档。

---

## 7. 固定游戏源码零改动与白名单核验

- `git diff --name-only 12dd6666c23eb57f7d326798a6d055134a3d1f28 -- apps/ packages/ config/`：空（`0` 改动）
- 相对原交付 `feb9f5f7b4d15f71e80eea97e8f60efa2e17b34a`，本轮仅变动以下白名单文件：
  1. `tests/frontend/fe-ui-002/run-fe-ui-002-b3-tests.mjs`（仅透传 `--no-build`）
  2. `tests/frontend/fe-ui-002/fe-ui-002-b3-aquarium-collection.test.ts`（仅增补 `B3-SUPP-01A/01B/02/03/03-DIAG`）
  3. `reports/frontend/FE-UI-002/TASK.md`（仅追加 `HANDOFF-B3-SUPPLEMENT-01`、`DELIVERY-B3-SUPPLEMENT-01`）
  4. `reports/frontend/FE-UI-002/B3-REPORT.md`（仅追加第 10 节）
  5. `reports/frontend/FE-UI-002/evidence/b3/supplement-01/{REPORT.md,b3-supplement-01-test-run.txt,SHA256SUMS.txt}`
- 未完成 / 待裁决事项：`DEFECT-B3-SUPP-01`（`AquariumPanel.ts:638-642`）待项目负责人决定是否另行授权修复；未同步事项：`NONE`（待本次最终提交推送及独立远端读回后确认）。
