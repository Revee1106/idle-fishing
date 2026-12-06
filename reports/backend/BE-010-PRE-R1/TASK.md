# BE-010-PRE-R1 · 广告事务设计收口

- 任务编号：BE-010-PRE-R1
- 执行者：DeepSeek
- 状态：设计修订（不实现生产代码）
- 日期：2026-12-06
- 分支：`dev/be-010`
- 修订起点：`3b4107863206cf4bd78786c40e2e0aeb5a33138a`（BE-010-PRE 候选）
- BE-009 冻结归档：`f152de61fd5a4adeba14991e5dc3489d92eb0105`
- BE-009 冻结代码：`03c64fc6e1057c9cee8c813450d1b43b447384f4`

## 1. 授权范围

仅授权：设计修订、设计一致性收口、验收矩阵修订、设计决议处置记录。

不授权：生产代码、公共契约、持久化格式、正式配置、历史测试、前端修改；不合并 `main`；不启动 BE-010 编码。

## 2. 本轮目标

按审核决议处置 D-01～D-16，完成五项必修：

1. 后台回调与时间仲裁（AD-D03 / D-03 / D-15）。
2. 状态转换及预留（含 COMPLETED 语义与 `baitReservation` 实际行为）。
3. 事务不变量与奖励级联（区分直接奖励、级联、普通推进、合法裁剪）。
4. 离线扩展不变量（EXTENSION，不得新增升级后裁剪已存临时额度）。
5. 命令准入及历史测试迁移（D-05 采用 C；D-07 精确迁移表）。

并完成 §8 设计一致性验收，消除七类冲突。

## 3. 本目录交付物

| 文档 | 作用 |
|---|---|
| `TASK.md` | 本任务记录 |
| `DESIGN_REVIEW_RESPONSE.md` | 对审核意见的逐项回应 |
| `DECISION_DISPOSITION.md` | D-01～D-16 处置 + 新增最小裁决 |
| `CALLBACK_TIME_AND_ARBITRATION_SPEC.md` | 可信时间证据与确定性仲裁 |
| `AD_TRANSITION_AND_REWARD_INVARIANTS.md` | 状态转换修订、奖励事务分解与级联/裁剪 |
| `LEGACY_TEST_MIGRATION_PLAN.md` | BE-008 旧阶段广告断言精确迁移表 |
| `CONTRACT_FEASIBILITY_REPORT.md` | AdProvider/ClockProvider/内部任务模型可行性 |
| `DESIGN_CONSISTENCY_CHECK.md` | 冲突清单与统一后单一预期 |
| `DESIGN_SUMMARY.md` | 收口摘要与最终状态 |

## 4. 权威关系

- **`BE-010-PRE-R1/` 为 R1 权威修订**；`BE-010-PRE/` 保留为历史可追溯材料。
- PRE 文档中与本目录冲突的段落已在原文件就地标注 `R1 修订` 并改为一致规则，不再作为有效规则。
- 所有文档对同一场景只保留一套正式预期（见 `DESIGN_CONSISTENCY_CHECK.md`）。

## 5. 最终状态

见 `DESIGN_SUMMARY.md`。D-03/D-05 已由负责人正式批准；D-17/D-18/D-19 作为内部设计机制采纳；无剩余产品裁决、无 `CONTRACT_BLOCKED`。

本轮最终判定：**`BE-010_PRE_R1_DESIGN_READY_FOR_REVIEW`**（历史；已被 `BE-010-PRE-R2` 取代，R2 为 `BE-010_PRE_R2_CONTRACT_BLOCKED`）。
