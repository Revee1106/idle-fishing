# BE-009 冻结基线

- 冻结分支：`dev/be-009`
- **正式冻结代码 SHA：`03c64fc6e1057c9cee8c813450d1b43b447384f4`**
- 冻结归档提交：`03c64fc…` 的直接子提交（引入本目录的提交；完整 SHA 见本轮交付记录与 `git log -- reports/backend/BE-009-FINAL`）
- 冻结归档提交不替代正式验收代码 SHA。

## 1. 基线对照

| 基线 | 完整 SHA | 说明 |
|---|---|---|
| 正式冻结代码 | `03c64fc6e1057c9cee8c813450d1b43b447384f4` | `origin/dev/be-009` HEAD |
| R6 代码/测试交付候选 | `32fcd63630f8dd2f83aa9e1ca1daa255c0b5c916` | `32fcd63..03c64fc` 仅 `reports/backend/BE-009-R6/` 文档差异 |
| R6 整改起点（R5 终点） | `686c7da15ef7cdec9e02bf98862927c3760999d3` | 领先 4 提交、落后 0 |
| R4 对照 | `22105606cc9fa717fa3cbd1b62b5e7db31d5a21a` | — |
| 真实 R1 历史写入基线 | `7dbb21b13ec333242cce7400554e3ebe568b568b` | 独立 R1 克隆 |
| BE-008 冻结基线 | `90fb179b029bbe3a894118bfe2fd93d53eacec3d` | R6 未修改 `game-core` |
| `main` 已知基线 | `6115f52e95866e577ac1424a8be8d8ab74c34253` | 本轮不变 |

远端：`https://github.com/Revee1106/idle-fishing.git`（`origin`）。

## 2. 冻结范围（R5 → R6：`686c7da..03c64fc`）

生产代码改动仅限 `packages/game-application/src/` 下 7 个文件（+190 / −58）：

- `application.ts`、`index.ts`、`save-format.ts`、`save-migration.ts`、`save-repository.ts`、`save-retention.ts`、`save-validation.ts`

新增 3 个专项测试：

- `tests/backend/be-009/r6-object-identity.test.ts`（9）
- `tests/backend/be-009/r6-compat-authorization.test.ts`（13）
- `tests/backend/be-009/r6-allocation-attribution.test.ts`（14）

以下范围**无 R6 差异**：`packages/contracts`、`docs`、`config`、`apps`、`package.json`、`package-lock.json`、`tsconfig*.json`、`packages/game-core`、`packages/game-config`；除上述 3 个 `r6-*` 文件外，历史测试无改动。

版本常量保持不变（经独立审核固定）：`schemaVersion = 1`、`engineVersion = engine.v0.3`、`configVersion = cfg.v0.3.0`。BE-008 核心业务未被改变。

## 3. 冻结规则说明：legacy 目标槽不可验证时（OBS-01 补充）

> 本节为冻结归档新增说明，用于补齐 `OBJECT_IDENTITY_AND_TRANSITION_SPEC.md` §9 入口表未单列的规则；**不改写**原历史规范、处置文档或审核证据。

在 legacy 相关的 pending 事务恢复中（`save-repository.ts` 目标槽保护检查段，当前冻结代码为 `:575-589`），若事务标记的目标槽**已存在**，但既不是"未写入的空槽"，也不是"`revision <= expectedRevision` 的未动过旧槽"，且不满足 `targetRevision + tx.candidate` 的验证，则 `recoverScan` **直接返回冻结** `FROZEN (CONCURRENT_RECOVERY_STATE_CHANGED)`，而**不**用前态下限检查点推进确认历史。

- 该规则已在 `DESIGN_DISPOSITION.md` §3、`COMPATIBILITY_AUTHORIZATION_REPORT.md` §3、`ISSUE_REPORT.md` B2 中阐明，并由 `r6-compat-authorization.test.ts` 的 `R6-CP-08` / `R6-CP-09` 实测覆盖。
- 其目的：阻止利用无法验证的目标槽绕过授权或推进确认历史；只允许"由前一次确认槽原始物理 payload 重算、逐字段相等"的确定性兼容检查点被采纳。
- 保守边界：在旋转槽位下，极端损坏形状可能停留在冻结状态，需走人工确认/受控删除流程（`ISSUE_REPORT.md` B2）。
- 本补充仅为文档完整性记录（P3），无实际行为偏差，不影响持久化一致性与故障恢复能力。

## 4. 对象身份与分配基线

共享水位 `nextObjectSeq` 全仓仅 **4 处**分配（冻结代码核实）：

| 分配函数 | 源码位置 | 对象类型 | ID 格式 |
|---|---|---|---|
| `recordGold` | `packages/game-core/src/engine/gold.ts:45, 58` | 金币流水 | `<epoch>:gold:<seq>` |
| `recordPurchase` | `packages/game-core/src/engine/start.ts:85, 91` | 金币流水 | `<epoch>:gold:<seq>` |
| `cmdBuyTank` | `packages/game-core/src/engine/commands.ts:886-887` | 坦克实例 | `<epoch>:tank:<seq>` |
| `openOffline` | `packages/game-application/src/application.ts:912-913` | 离线会话 | `<epoch>:offline:<seq>` |

- 报告（`reports[*]`）不消耗新序号，仅以 `report.sessionId` 引用离线会话序号。
- 身份校验：`validateObjectIdentity` / `validateSaveStateWithIdentity`（`save-validation.ts`）；相邻事务归属：`checkLedgerTransition`（`S = N + T + O`）。
- 合法历史裁剪缺口不被拒绝、不重编号。

## 5. 实际持久化采纳入口（冻结代码）

| 入口 | 源码位置 | 校验 |
|---|---|---|
| 正常 `load` | `save-format.ts:124-125`（`decodeSlot`） | `validateSaveStateWithIdentity`（strict + 身份） |
| D04 兼容 `load` | `save-format.ts:132-137` → `save-validation.ts:335-479` → `save-repository.ts:261-269` | `validateSaveState` 前置 + `validateObjectIdentity` → 确定调整 → 身份后置 |
| 初始 `commit` | `save-repository.ts:389-403`（`expectedRevision === null`） | 身份 + 版本容量 |
| 普通 `commit` | `save-repository.ts:389-403` | 身份 + 完整 `validateSaveTransition` |
| 普通 pending 恢复 | `save-repository.ts:625-634`（`recoverScan`） | 完整 `validateSaveTransition(..., { ledgerCapacity })` |
| 兼容检查点 / 已确认未清标 | `save-repository.ts:543-557, 575-589, 618-624` | `authorizedCompatCheckpoint` + 目标槽冻结 |
| corrupt marker 确认恢复 | `save-repository.ts:562-571` | 已通过 strict+身份的 VALID 槽零收益检查点 |
| 配置迁移 | `save-migration.ts:130-136` | 身份 + `validateSaveTransition` |
| Schema 迁移 | `save-migration.ts:78` / `save-format.ts:115-122` | 身份 + 不可变字段检查 |
| D03 首提交恢复 | `save-repository.ts:521-534, 594-595` | `trustedFirstCandidate` + 零收益检查点 |
| 应用层状态采纳 | `application.ts:482-489`（`adoptLoaded`） | `validateSaveStateWithIdentity` 二次验证 |

## 6. 冻结边界声明

- `C04` 保持 `ACCEPTED_BOUNDARY`。
- `H04`、`H05` 移交 BE-010；`H06`、`ISS-006/007/008/009` 保持原状态。
- 平台门禁保持 `NOT_RUN`（见 `DEFERRED_ITEMS.md` §4）。
- 本轮未合并 `main`、未创建 tag、未启动 BE-010。
