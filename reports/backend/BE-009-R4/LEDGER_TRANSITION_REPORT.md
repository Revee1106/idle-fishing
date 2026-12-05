# BE-009-R4 流水相邻事务报告（R4-02 / FR-006）

## 1. 缺陷与原始红证据

R3 复审 R3-QA-01：一次真实离线结算产生 +11、+13 两笔金币；容量 3 正常，容量 1 时严格状态校验通过但仓库以 `ledger aggregate mismatch` 拒绝，应用返回 `SAVE_IO`，金币停在 100。原始红证据：`evidence/pre-r4-r3-independent-probes.log`（`SETTLEMENT ledgerLimit:1` → FAILED/SAVE_IO）。

根因：旧 `checkLedgerTransition` 要求“候选中仍可见的新入账/出账”分别精确等于完整事务的 `goldIn/goldOut` 增量；同一事务新增条目超过容量时，前部新条目已合法淘汰，可见明细必然小于完整增量。

## 2. 实现

`packages/game-application/src/save-validation.ts`：

1. 留存旧后缀逐字段不变（原规则保持）。
2. 新条目必须为 `<saveEpoch>:gold:<正整数>`，序号 ≥ 旧 `nextObjectSeq` 且严格递增。
3. 由 `before/after.nextObjectSeq` 与可见的新坦克/离线会话，推断本事务全部新增金币序号；可见新条目必须是这些序号中**最后一段**（追加顺序）。
4. 可见数 == 新增总数：`goldIn/goldOut` 增量必须与可见明细**精确相等**（无裁剪可解释差额；等额虚增收支被拒绝）。
5. 可见数 < 新增总数：可见收支不得超过累计增量；被裁剪净额 = 首条可见新流水的期初余额 − 旧尾部余额（旧尾部不存在时为旧金币），必须等于 `(goldIn−visibleIn) − (goldOut−visibleOut)`。金币守恒、连续后缀与末笔余额由既有严格校验保证。
6. `save-repository.commit` 增加提交级容量检查：留存流水不得超过候选状态自身版本的 `maxLedgerEntries`（应用提交前已按该配置裁剪；迁移后同样）。

未删除 `checkLedgerTransition`，未跳过聚合，未放宽为不等式，未降低已确认流水不可变约束，未增大正式容量或改变离线结算/收益。

## 3. 验收

| 用例 | 断言 | 结果 |
|---|---|---|
| R4-LEDGER-01（容量 3/2/1） | 真实引擎 + ApplicationApi + 文件；金币 100→124、goldIn+24、留存长度 min(2,容量)、末笔 124、COMMITTED、无 SAVE_IO、重开 124 | PASS |
| R4-LEDGER-02 | 已有旧流水 + 本次新增超过容量：金币 90→114、留存 1 条且末笔 114、严格有效 | PASS |
| R4-LEDGER-03 | 离线自动出售批量 + 单节点检查点：多次提交、容量 1、最终流水后缀闭合、报告生成 | PASS |
| R4-LEDGER-04 | 控制样本：同事务 +10/−4 合法；无裁剪尾段却等额虚增收支 → 拒绝 | PASS |
| R4-LEDGER-05 | 已确认流水改写、非法删除、超容量、非法新流水身份 | 全部 FAILED，原文件不变 |
| R3 独立边界探针 | 容量 3/容量 1/不同时间戳损坏 | **1/3 → 3/3**（`evidence/r3-boundaries-r4.log`） |

## 4. 可观测边界

被合法裁剪的新条目已不在磁盘上，其**收入/支出方向拆分**不可独立恢复；R4 固定其净额（由首条可见新流水的期初余额与旧尾部余额唯一确定）、可见后缀的精确收支、新增序号集合与追加顺序，并在无裁剪时要求精确等式。该边界与“完整事务累计增量 + 有限留存后缀”的要求一致。

## 5. 证据

- `tests/backend/be-009/r4-ledger-transition.test.ts`
- `evidence/r3-boundaries-r4.log`
- `evidence/verify-be009.txt`（163 项）
