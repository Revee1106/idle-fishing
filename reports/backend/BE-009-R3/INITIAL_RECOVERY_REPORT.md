# BE-009-R3 首提交恢复报告（R3-01 / D03）

固定整改起点 `fde3bdb1d2d580ebccd2eb662dfe1c7aa7d6e95c`，BE-009 原 R1 基线 `7dbb21b13ec333242cce7400554e3ebe568b568b`。所有验证使用真实 Node 文件与真实物理槽。

## 1. 复审缺陷（红证据）

`reports/backend/BE-009-R3/evidence/r3-01-red-r2-boundaries.log`（R2 复审 16 项探针，路径适配至本工作区）中 `INITIAL B` 失败：首提交槽与可信历史已确认 revision 1、仅清标失败时，同实例恢复再次写入另一槽 revision 1；`physicalWrites=[["save_slot_1.json","1",…]]`、`observedRevisions=["1","1",null]`、结果 `RECOVERED_VALID/revision 1`。跨刷新（模式 C）为 revision 2。与审核结论 `BE009-R2-F01` 一致。

## 2. 修复

- `save-repository.ts` 首提交分支顺序改为：先 `trustedFirstCandidate`（事务/目标槽/可信历史/hash 全部一致）→ 正常零收益检查点（revision+1）；`trusted` 不成立但已存在可信历史 → 冻结 `CONCURRENT_RECOVERY_STATE_CHANGED`，绝不回退到内存首候选；仅当无任何可信历史/完整槽时，才允许同实例内存候选执行首次提交（revision 1）。
- `writeCandidate(previous=null)` 增加确认下限保护：存在可信历史、事务指向已确认 revision、或存在不同 revision/hash 的完整槽时拒绝首候选写入（对所有调用路径生效）。
- 恢复时钟门禁改为按实际可采纳候选判定（见下文第 4 节与 F04 报告）；无效墙钟仍整体 `CLOCK_ERROR`。
- 恢复失败后的诊断使用同锁新扫描（见 F05 报告）。

## 3. 测试与验收映射

新增 `tests/backend/be-009/r3-first-commit.test.ts`：

| 用例 | 场景 | 结果 |
| --- | --- | --- |
| D03-R3-01 (A) | 同页未确认首候选（槽写入被拒）恢复 | revision 1，仅写一个 rev1 槽，业务状态深等 |
| D03-R3-02 (B) | 同页已确认首候选（清标失败），内存候选仍在 | revision 2，物理仅写 rev2，历史 rev2，业务/资产/RNG/命令水位深等 |
| D03-R3-03 (C) | 跨刷新已确认首候选 | revision 2 |
| D03-R3-04 | 已确认历史但证据冲突（历史 candidate 被改） | FAILED，零写入，不复用 revision 1 |
| D03-R3-05 | 已确认历史但目标槽缺失 | FAILED，零写入 |

既有 D03-T01～T07 全部通过（含真实子进程退出 76、清标/槽/历史故障与重试、时钟回拨拒绝）。R2 复审探针 `INITIAL A/B/C` 在本轮全部 16/16 通过（`r3-01-green-r2-boundaries.log`）。

## 4. 相关修复（F04/F05）

- **F04**：恢复时钟门禁只对“锁内实际会采纳的候选”应用 strict highWater。无事务/历史绑定的本世代更高槽返回真实 `REVISION_REGRESSION_PENDING_RECOVERY`，不再误报 `CLOCK_ERROR`；最高不支持版本保持 `UNSUPPORTED` 诊断。见 `FR-004-R3-01` 与 `CLOCK` 探针。
- **F05**：检查点写实新历史后清标失败等“已发生物理变化”的失败，改用同锁新扫描返回真实 `confirmedFloor/backupRevision`。`FR-005-R3-01` 验证应用视图从 1/1 更新为 2/2，重试成功。

## 5. 既有测试语义修正登记

`tests/backend/be-009/application.test.ts` 的 `SAVE-T15 clear` 分支原期望 revision 1（`SAVE_UNCERTAIN` 后同实例恢复）。该场景正是 R2 审核 F01 的重复占用已确认 revision 1；按 D03 正式要求改为 revision 2。其余故障分支（write/history/readback，历史未确认）仍为 revision 1。此修改是收紧语义，不是放宽断言；证据见 `r3-verify-be009.log`（145/145）与 `r3-first-commit` 用例。

## 6. 结论

D03 / BE009-R2-F01 关闭。无新增公共契约；无 schema/engine 版本变化。
