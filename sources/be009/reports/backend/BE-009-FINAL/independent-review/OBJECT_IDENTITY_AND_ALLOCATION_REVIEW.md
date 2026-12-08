# 对象身份与事务分配归属复审（R6-01 / R6-03）

- 固定候选：`03c64fc6e1057c9cee8c813450d1b43b447384f4`
- 裁决：**R6-01 CLOSED** · **R6-03 CLOSED**

---

## 1. `nextObjectSeq` 全仓实际分配路径核查

在固定候选源码中执行全局引用检索（`packages/*/src`），确认 `nextObjectSeq` 仅在以下 **4 处**推进：

| 分配函数 | 源码路径与行号 | 生成对象类型 | ID 格式 |
|---|---|---|---|
| `recordGold` | `packages/game-core/src/engine/gold.ts:45, 58` | 金币流水 `GoldEntry` | `<saveEpoch>:gold:<seq>` |
| `recordPurchase` | `packages/game-core/src/engine/start.ts:85, 91` | 金币流水 `GoldEntry`（购饵） | `<saveEpoch>:gold:<seq>` |
| `cmdBuyTank` | `packages/game-core/src/engine/commands.ts:886-887` | 坦克实例 `TankInstance` | `<saveEpoch>:tank:<seq>` |
| `openOffline` | `packages/game-application/src/application.ts:912-913` | 离线会话 `OfflineSession` | `<saveEpoch>:offline:<seq>` |

核实以下对象**不**消耗 `nextObjectSeq`：

- 初始预置状态：`packages/game-core/src/engine/state.ts:75, 86, 89` 初始化 `tanks = {}`、`ledger = []`、`reports = {}`、无 `offline`，`nextObjectSeq = '1'`，不占用水位序号。
- 坦克生命周期：`tanks` 字典全仓仅 `commands.ts:888` 一处写入；`cmdUpgradeTank`（`commands.ts:893` 起）仅原地修改 `typeId`，不存在坦克删除或改槽路径。
- 离线会话与报告：`openOffline`（在 `hideTask` 或 `restoreForeground` 合成离线时调用）后均立即单独 `commitCandidate`，而 `showTask` / `restoreForeground` 关闭离线会话并写入 `final.reports[id]`（`application.ts:1044-1060`）时，仅派生 `id = <epoch>:report:<sessionSeq>` 并引用 `sessionId = session.id`，不分配新序号、也不会在同一事务内同时完成“开会话 + 关会话”。

---

## 2. 存量对象身份校验（R6-01）

`save-validation.ts:222-262` 实现 `validateObjectIdentity` 与 `validateSaveStateWithIdentity`：

1. 强制 `BigInt(state.nextObjectSeq) > 0n`；
2. 逐项检查 `ledger`（`<epoch>:gold:<seq>`）、`tanks`（键 `=== tank.id === <epoch>:tank:<seq>`）、`offline` 及 `reports[*].sessionId`（`<epoch>:offline:<seq>`），要求序号为无前导零十进制正整数且严格小于 `nextObjectSeq`；
3. 使用单次事务内的全局 `owners` 映射校验同一共享序号不被两类真实对象或两个同类别对象重复占用；`reports[*].sessionId` 占用对应离线会话序号且由 `checkTimeline`（137-149 行）保证同一会话至多一份报告及 `report.sessionId !== offline?.id`，不触发自冲突；
4. 合法历史裁剪留下的序号缺口不被拒绝或重编号。

采纳接入点覆盖：

- 严格读取 `decodeSlot`（`save-format.ts:124`）及 Schema 迁移路径（`save-format.ts:120`、`save-migration.ts:78`）；
- D04 兼容前置校验（`save-validation.ts:346-350`）与规范化后置校验 `finishLegacyLedger`（476 行）；
- `ThreeSlotSaveRepository.commit`（`save-repository.ts:389`）；
- 配置迁移双阶段（`save-migration.ts:130, 134`）；
- `GameApplication.adoptLoaded`（`application.ts:483`）。

### 独立实测（R6-01）

- 原探针 `d04-watermark.test.mjs`（[probe-d04-watermark.log](evidence/probe-d04-watermark.log)）：
  - `D04_VALID_GOLD_ID`（`nextObjectSeq="12"`，留存 `gold:9, gold:11`）：`VALID`，调整后 `revision="2"`，后续正式 `BUY` 成功（`goldDelta="-10"`）。
  - `D04_UNALLOCATED_GOLD_ID`（仅将 `nextObjectSeq` 改为 `"11"`）：返回 `CORRUPT`，`historyRevision="1"`、`sameFiles=true`，彻底阻止未分配序号进入业务。
- `r6-object-identity.test.ts`（9/9 通过，[r6-object-identity.log](evidence/r6-object-identity.log)）：覆盖 `ID-01` 至 `ID-09/10`，涵盖超水位 ID、错误类别/世代、坦克与金币冲突、会话与金币冲突、报告引用会话、初始预置档、合法裁剪缺口及真实 R1 五文件兼容续跑。

---

## 3. 相邻事务分配归属与 R5 精确保留依赖（R6-03）

`checkLedgerTransition`（`save-validation.ts:573-684`）实现逐序号归属：

1. 校验 `afterNext >= beforeNext` 且 `afterNext - beforeNext <= MAX_SEQUENCE_SCAN`（1,000,000）。
2. 校验 `before.tanks` 中所有坦克在 `after.tanks` 中键、`id`、`slot` 均保持连续不可变；所有新增坦克必须满足 `tank.id === key`、格式 `<epoch>:tank:<seq>`、且在 `[beforeNext, afterNext)` 内唯一认领。
3. 校验 `before.offline` 与 `after.offline` 并存时 `id` 不变；新开启离线会话必须满足 `<epoch>:offline:<seq>` 并在 `[beforeNext, afterNext)` 内唯一认领。
4. 校验新增报告必须引用本事务被关闭的 `before.offline.id`，不计入新分配。
5. `[beforeNext, afterNext)` 内未被 `claimed` 认领的序号集合构成 `allocated`（即本次真实新增金币流水 `N`，含合法裁剪部分），且所有可见新金币流水序号不得落入 `claimed` 并必须构成 `allocated` 的连续后缀。
6. 在归属完成后，由 R5 精确保留公式校核：
   - `retained === min(B, max(0, C - N))`
   - `newEntries.length === min(N, C)`
   - `A = retained + newEntries.length = min(B + N, C)`
   - 可见新流水与被裁剪净额通过首笔留存前余额与总聚合差额 `goldIn - goldOut` 闭环验证。

### 独立实测（R6-03）

- 原探针 `pending-and-allocations.test.mjs` 中的 `MALFORMED_NEW_TANK`（[probe-pending-and-allocations.log](evidence/probe-pending-and-allocations.log) 第 9 行）：`result: "FAILED"`, `reason: "tanks.identity"`, `sameFiles: true`, `revision: "1"`, `tanks: []`。
- `r6-allocation-attribution.test.ts`（14/14 通过，[r6-allocation-attribution.log](evidence/r6-allocation-attribution.log)）：
  - 正向路径验证：`AL-01` 付费购坦克（扣费+分配 2 个序号）、`AL-02` 零价坦克（仅分配坦克 1 个序号）、`AL-03` 升级既有坦克（零新坦克分配）、`AL-09/10` 离线会话开启（分配 1）及关闭生成报告（不增分配）、`AL-11` 金币+坦克混合、`AL-12` 零收益检查点、`AL-13` 容量 1 正常裁剪。
  - 负向样本验证：`AL-04` 不可归属新坦克、`AL-05` 低于区间下界、`AL-06` 超出水位、`AL-07/08` 坦克/会话与金币共享序号、`AL-14` 既有坦克消失、`AL-15` 既有会话被替换，均严格拒绝且未写入文件。
- R5 保留矩阵与关联回归：`r5-retention-matrix.test.ts` **29/29**、R4 `retention-and-d04` **9/9**（含容量 3→1 配置缩容）、R3 `independent-boundaries` **3/3**、R2 `capacity2-independent` **2/2**、真实自动出售与奖励级联 **2/2** 全部通过。
