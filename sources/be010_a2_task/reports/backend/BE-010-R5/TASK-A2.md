# BE-010-R5-A2 — 原始独立证据恢复与统一时间模型设计收口

## 0. 正式裁决及授权条件

项目负责人已完成 R5-A1 阶段性交付预审。

认可：

`BE-010_R5_A1_PROVISIONAL_DESIGN_READY`

但完整 R5-A 证据门禁仍为：

`BE-010_R5_A_EVIDENCE_BLOCKED`

原则认可方案 B：统一逻辑时间协调器。

尚未批准最终内部设计，尚未授权 R5-B 生产代码实施。

本任务在公司电脑完成工程同步、确认原始 Gemini R4 独立审核材料可访问之后执行。

## 1. 固定基线

开发分支：dev/be-010。

R5-A1 最终交付：

`67b5e2821b1a6d8425407ef4b905cbf9025bced4`

原 R5-A 任务书提交：

`716352a31a8077c55466e4bf80c8cb39b8ad7dd0`

生产源码及红测固定基线：

`1f45ee0294db8131a9160644ef4409f6498b8119`

R4 实际源码提交：

`5d380120cdb4b39801c2265f0858feb801f1a508`

受保护基线继续沿用原 TASK-A.md。

开始前完成安全同步、工作区状态检查及实际远端核验。

首先将本任务原文归档至：

`reports/backend/BE-010-R5/TASK-A2.md`

单独提交并正常推送。

不得改写 TASK-A.md、TASK-A1-HOME.md。

## 2. 延续原任务

必须读取：

- TASK-A.md。
- TASK-A1-HOME.md。
- R5-A1 全部设计文档。
- R5_A2_PENDING_ITEMS.md。
- NEW_DESIGN_PROBE 全部源码及实际日志。
- BE-010 FINAL_DESIGN_SPEC.md。
- BE-009 冻结规则及后续移交材料。

原 R5-A 未完成门禁全部继续有效。

本任务新增五项设计收口要求，不替换原任务。

## 3. 恢复 Gemini 原始独立审核证据

审核工作区：

`E:\idle-fishing-review-be010-gemini-r4`

审核输出目录：

`E:\idle-fishing-review-output\BE-010-R4-FINAL-REVIEW-GEMINI`

核实：

- 原始候选 SHA。
- 原始报告、问题清单、闭环矩阵。
- TIME_EVIDENCE_CODE_REVIEW.md。
- INDEPENDENT_PROBE_REPORT.md。
- TEST_VERIFICATION.md。
- P3_MIGRATION_DISPOSITION.md。
- probes/。
- evidence/。
- SHA256SUMS.txt。

完整验证原 61 项证据摘要。

在独立固定 R4 SHA 环境中完整复跑原 `probe-r4-independent.test.mjs`。

核实 IND-A1～A4、IND-B1 direct/provider 及其他原始测试。

不得修改原始业务断言，不得覆盖原审核目录。

如需路径适配，记录实际差异。

将原始材料及复跑证据归档至：

`reports/backend/BE-010-R5/evidence/gemini-r4-original/`

保留原始材料与本轮复跑结果的独立来源身份。

不可将 A1 NEW_DESIGN_PROBE 冒充原始独立探针。

## 4. A1 新增发现处置

R5-AUDIT-01 已有 DP-B2 红测证据支持，纳入正式整改范围。

R5-AUDIT-02、03、04 目前属于具有源码依据的待验证发现。

补充最小独立验证，明确：

- 是否为冻结设计下的真实缺陷。
- 是否属于正式支持的业务路径。
- 是否已被其他问题覆盖。
- 是否需要新增正式整改项。
- 具体严重级别与验收门禁。

R5-AUDIT-01 的迁移场景应明确与 BE10-OBS-A 热切配置观察项的区别。

不得无理由重新打开 BE10-OBS-A。

## 5. R5-DESIGN-01：持续时间坐标一致性

A1 方案中的：

`target = max(projectedLogical, state.cursorMs)`

与：

`mappedLogical = projectedLogical`

并非无条件恒等。

必须明确 PROVEN_FOREGROUND 的持续不变量，而不是仅在 resume() 时检查。

完整分析：

- 普通在线推进。
- 广告接收后的 advanceConfirmedTo。
- 后台映射导致已确认游标超前。
- 同进程恢复收养。
- WORLD_ONLY 推进。
- 允许的墙钟偏差。
- 单调时钟异常。
- 数值边界。

当 projectedLogical 小于已确认 cursorMs 时，定义合法状态转换及新广告创建行为。

不得采用未经证明的强制对齐。

不得通过修改 createdAt、expiresAt、completedAt 或扩大容差掩盖矛盾。

重新给出 INV-T01～INV-T04 的条件化证明。

## 6. R5-DESIGN-02：不可信状态的合法恢复

补齐 PROVEN_FOREGROUND、BACKGROUND_AWAY、UNPROVEN_CURSOR_ONLY 的完整状态转换矩阵。

重点说明：

- 冷启动。
- 单调重置。
- 墙钟异常后恢复。
- failed-HIDE 后恢复。
- 正常 SHOW。
- recoverSave。
- 自定义端口。
- 新世代。

明确每种合法可信基座的证明来源。

明确从 UNPROVEN_CURSOR_ONLY 恢复正常广告能力的必要条件。

不能通过永久拒绝后续所有广告来实现时间安全。

也不能因为后续时钟正常，就重新解释之前已经固定的不可信回调。

分别验证旧回调判定不可变、新广告在具有合法证据时能够正常运行。

## 7. R5-DESIGN-03：真实后台区间不能因通知过期而遗漏

重新审查 LIFECYCLE_TRANSITION_DESIGN.md §5。

禁止仅依据 currentVersion !== hideVersion 就认定真实后台区间无须处理。

必须覆盖：

- HIDE 和 SHOW 同时等待前序任务。
- 两通知之间经过 0ms、1ms、3s、65s。
- HIDE→SHOW→HIDE。
- 最终报告提交期间的短暂及长时间后台区间。
- 已存在 offline 会话。
- 原 offline 已结清。
- 新后台责任尚未物理建档。

为每个区间明确：

- 真实通知起止时间。
- 业务结算责任。
- 是否归入原会话。
- 是否需要新会话。
- 是否允许合法合并或跳过。
- OFFLINE / WORLD_ONLY / 前台推进的适用依据。
- 离线额度及收益规则。
- 如何防止重复结算与遗漏收益。

不得将 WORLD_ONLY 作为所有被跳过后台区间的通用替代处理。

不得自行制定新的离线额度规则或强制每次 HIDE 生成新报告。

以 BE-009 冻结语义为唯一权威。

## 8. R5-DESIGN-04：广告物理事务与生命周期交接

逐一审查 HIDE 发生于：

- advanceConfirmedTo。
- COMPLETED 写入前。
- COMPLETED 写入中。
- COMPLETED 确认后、REWARDED 写入前。
- REWARDED 写入中。
- 奖励提交不确定。
- 恢复中重算奖励。
- 配置迁移提交。

明确当前已开始的广告事务在哪些边界可以暂停，哪些边界必须安全完成。

必须维持：

- D-09 两次物理提交。
- D-15 FIFO 仲裁及终态不可撤销。
- D-18 活动广告预留。
- applyAdReward 的确定性前态。
- rewardAt 冻结语义。
- 不重复发奖。
- 不追溯收益。
- 旧配置补算→广告收尾→配置迁移顺序。

对于 A1 文档中建议延期 COMPLETED 发奖的路径，必须提供冻结设计依据及完整的物理状态转换论证。

不得仅根据平台可见性，在任意异步提交之后改变既有广告事务语义。

如必须修改三槽协议、确定性奖励规则或冻结产品规则才能成立，报告 DESIGN_BLOCKED，不自行扩大授权。

## 9. R5-DESIGN-05：后台责任状态的完整失败出口

补齐 PENDING_HIDE_COMMIT 及其他后台责任状态转换。

覆盖：

- 正常提交。
- CLOCK_ERROR。
- SAVE_IO。
- SAVE_UNCERTAIN。
- 持久化 FROZEN。
- 新 SHOW。
- 重复 HIDE。
- 删除。
- 新世代。
- 进程重启。
- recoverSave。

明确每条路径的责任归属、物理确认条件、重试及恢复条件。

特别区分：

- 时间证据不可信。
- 游戏运行状态异常。
- 持久化冻结。
- 已确认离线会话。
- 尚待执行的后台建档任务。

不得仅因为队列中曾经存在 hideTask，就认为后台区间一定得到处理。

不得因写盘失败重复创建离线会话或重复分配身份。

## 10. 完善设计级证明及 R5-B 验收方案

结合原始 Gemini 探针、A1 新增红测与五项设计收口要求，更新：

- ROOT_CAUSE_ANALYSIS.md。
- TIME_MODEL_ANALYSIS.md。
- LIFECYCLE_TRANSITION_DESIGN.md。
- PROPOSED_TIME_MODEL.md。
- INVARIANT_VERIFICATION_MATRIX.md。
- IMPLEMENTATION_ACCEPTANCE_PLAN.md。
- DESIGN_ISSUE_REPORT.md。
- EVIDENCE_MANIFEST.md。
- R5_A2_PENDING_ITEMS.md。
- PROGRESS.md。

额外生成：

- DESIGN_REVIEW_RESPONSE.md。
- ORIGINAL_PROBE_REPRODUCTION_REPORT.md。
- TIME_COORDINATE_PROOF.md。
- BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md。

逐条回应 R5-DESIGN-01～05。

不得将尚未证明的条件直接标记为 SATISFIED。

验收方案必须包含原 Gemini 独立探针、A1 八项设计验证、R5-AUDIT 已确认缺陷及新增设计边界。

保留全部原 140 项 BE-010 回归。

不能只断言广告最终状态。

同时检查实际逻辑时间、物理 cursor、报告覆盖区间、离线收益、额度、身份、奖励前态、配额及后续业务可用性。

## 11. 交付及保护范围

本阶段仍然是设计与红测阶段。

允许新增设计级测试、独立验证脚本、原始证据及报告。

禁止：

- 修改生产源码。
- 修改原有测试断言。
- 修改公共契约。
- 修改正式配置。
- 修改 BE-009 三槽协议。
- 修改冻结设计原文。
- 修改前端。
- 自行进入 R5-B。
- 合并 main。
- 创建冻结 tag。
- 启动 BE-011。

A1 已归档的原始证据及日志必须保持不变。

后续新证据使用独立文件及可追溯摘要。

## 12. 最终裁决

只有以下条件全部满足，才允许报告：

`BE-010_R5_A_DESIGN_READY_FOR_REVIEW`

条件：

1. 原始 Gemini R4 独立复审材料完整恢复。
2. 原始独立探针真实复跑。
3. 两项原 P1 根因完成核实。
4. R5-AUDIT-01～04 完成实际处置。
5. R5-DESIGN-01～05 完成设计闭环。
6. INV-T01～INV-T10 具有充分设计依据。
7. R5-B 验收方案完整。
8. 不存在未解决的冻结规则冲突。
9. 生产源码及受保护范围零修改。

否则按实际情况报告：

- BE-010_R5_A_DESIGN_BLOCKED
- BE-010_R5_A_EVIDENCE_BLOCKED

完成后提交并正常推送 dev/be-010。

报告任务书 SHA、最终交付 SHA、实际远端 SHA、原始证据核验、红测结果、五项设计回应及剩余风险。

随后停止，等待项目负责人完整设计审核。

DESIGN_READY_FOR_REVIEW 不等于设计冻结，不得自行实施 R5-B。
