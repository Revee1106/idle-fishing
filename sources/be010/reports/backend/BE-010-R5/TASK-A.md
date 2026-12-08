# BE-010-R5-A — 统一逻辑时间模型与生命周期转换设计收口

## 0. 正式裁决

Gemini 已完成 BE-010-R4 独立复审。

候选：

`1f45ee0294db8131a9160644ef4409f6498b8119`

正式裁决：

**BE-010_R4_INDEPENDENT_REVIEW_REWORK_REQUIRED**

原 BE10-FINAL-QA-01、QA-02、QA-03 均已 CLOSED，不重新打开。

原 P3 热切配置问题正式接受为非阻断防御守卫观察项 BE10-OBS-A。

新增阻断缺陷：

- BE10-R4-QA-01（P1）：业务推进锚点与广告接收时间证据在异步提交及部分恢复路径中失步。
- BE10-R4-QA-02（P1）：最终离线报告提交期间的 HIDE 被提前处理为空操作，造成后续后台区间缺少业务结算责任，导致新广告时间错误。

本轮不允许继续采用针对单个失败用例进行局部补丁的方式。

正式授权 R5-A：设计收口与红测验证。

尚未授权 R5-B 生产代码实施。

## 1. 固定环境与基线

开发工作区：

`E:\idle-fishing-backend`

分支：

`dev/be-010`

固定 R5 起点：

`1f45ee0294db8131a9160644ef4409f6498b8119`

参考提交：

- R4 实际源码：`5d380120cdb4b39801c2265f0858feb801f1a508`
- R3：`e283ad8dbd0ec8e49f6e95af106f46c51b11c751`
- BE-009 冻结代码：`03c64fc6e1057c9cee8c813450d1b43b447384f4`
- BE-009 冻结归档：`f152de61fd5a4adeba14991e5dc3489d92eb0105`
- main：`6115f52e95866e577ac1424a8be8d8ab74c34253`

首先核实本地 HEAD、实际远端、工作树和受保护范围。

将本任务原文归档至：

`reports/backend/BE-010-R5/TASK-A.md`

单独提交并正常推送。

本轮允许提交任务书、设计报告、独立红测脚本及证据。

不得修改任何生产源码、公共契约、正式配置及现有测试断言。

## 2. 独立复审材料

原审核工作区：

`E:\idle-fishing-review-be010-gemini-r4`

原审核输出目录：

`E:\idle-fishing-review-output\BE-010-R4-FINAL-REVIEW-GEMINI`

必须读取：

- REVIEW_REPORT.md
- ISSUE_LIST.md
- ISSUE_CLOSURE_MATRIX.md
- TIME_EVIDENCE_CODE_REVIEW.md
- INDEPENDENT_PROBE_REPORT.md
- TEST_VERIFICATION.md
- P3_MIGRATION_DISPOSITION.md
- ACCEPTANCE_CHECKLIST.md
- EVIDENCE_MANIFEST.md
- probes/
- evidence/

重点读取原始：

`probe-r4-independent.test.mjs`

及其对应实际运行日志。

不得修改原审核目录及证据。

复制原探针至独立临时工作区执行；如需适配路径，记录实际差异，保留全部业务断言。

## 3. 权威设计依据

必须完整核对：

- BE-010/FINAL_DESIGN_SPEC.md
- BE-010/CONTRACT_CHANGE_RECORD.md
- BE-010-R3/TASK.md
- BE-010-R4/TASK.md
- BE-010-R4/TIME_EVIDENCE_DESIGN.md
- BE-009-FINAL/FROZEN_BASELINE.md
- BE-009-FINAL/BE-010_HANDOFF.md
- BE-009-FINAL/DEFERRED_ITEMS.md
- 相关冻结时间、离线、恢复及命令规则。

本轮只允许调整内部时间模型实现方案。

不重新制定广告有效期、离线收益、数值经济或持久化规则。

## 4. 第一阶段：原始缺陷复现

以固定 R4 SHA 的独立工作区完整复跑 Gemini 原始独立探针。

至少明确：

### QA-01

- IND-A1：recoverSave 提交过程中时间推进 3 秒。
- IND-A2：普通 onShow 最终报告提交过程中时间推进 65 秒。
- IND-A3：自定义端口 HIDE 失败后经过 65 秒，再 SHOW。
- IND-A4：新开局首次提交过程中时间推进 65 秒。

### QA-02

- IND-B1 direct。
- IND-B1 provider。
- 最终报告写盘窗口接收 HIDE。
- 后台继续经过 65 秒。
- 下一次 SHOW 后新开广告。
- 新广告仅 100ms 后完成。

记录真实：

- 时间采样。
- 物理已确认 cursor。
- 业务锚点。
- 广告时间证据。
- 生命周期事件顺序。
- 物理 revision。
- createdAt / expiresAt / completedAt。
- 最终广告状态及失败原因。
- 后台离线会话是否存在。
- 游戏世界推进区间。

不得修改 R4 生产代码来制造红测。

若发现与原报告不一致的实际结果，如实记录并分析。

## 5. 第二阶段：完整时间模型梳理

输出：

`reports/backend/BE-010-R5/TIME_MODEL_ANALYSIS.md`

不得仅分析两个报错位置。

必须覆盖以下全部时间来源及使用方：

1. ClockProvider.monotonicNowMs。
2. ClockProvider.wallNowMs。
3. cursorMs。
4. clock.highWaterMs。
5. clock.lastWallMs。
6. anchorLogicalMs。
7. anchorMonoMs。
8. resetWorldAnchor。
9. sampleClock。
10. AdTimeEvidence.active。
11. AdTimeEvidence.suspended。
12. AdTimeEvidence.away。
13. anchors 有效区间及世代。
14. resumeAdTime。
15. createAdRequest。
16. registerAdResult。
17. completedAt。
18. rewardAt。
19. expiresAt。
20. 看门狗及超时仲裁。

对每个时间量明确：

- 语义。
- 所属逻辑坐标。
- 创建时机。
- 更新时机。
- 数据来源。
- 有效区间。
- 是否跨 await。
- 是否允许落后。
- 是否允许重建。
- 失效条件。
- 恢复条件。
- 身份及世代归属。

重点区分：

业务游标滞后，不等于业务逻辑时间停止。

业务推进与广告证据职责独立，不等于可以拥有相互不一致的逻辑时间坐标。

## 6. 第三阶段：全部锚点重建路径审查

逐一分析 resetWorldAnchor、resumeAdTime、AdTimeEvidence.resume 等实际调用路径。

至少包含：

- 新建存档。
- 首次物理提交。
- 删除后新建存档。
- adoptLoaded。
- initialize。
- recoverSave。
- 同进程存档恢复。
- 冷启动恢复。
- 普通 onHide/onShow。
- 自定义存档端口。
- 重复 HIDE/SHOW。
- HIDE 失败后的 SHOW。
- 恢复中再次 HIDE。
- 最终离线报告提交。
- 广告奖励收尾提交。
- 版本迁移提交。
- 单调时钟重置。
- 墙钟异常及恢复。

对每条路径明确：

- 是否可以建立可信时间基座。
- 逻辑时间对应的原始采样时刻。
- 中途 IO 消耗的时间如何归属。
- 世界推进如何处理该时间差。
- 新广告如何使用同一时间坐标。
- 已登记广告回调如何保持不可变。
- 无可信证据时如何合法处理。

必须说明哪些行为属于 BE-009 冻结语义，哪些属于 BE-010 内部新增机制。

## 7. 第四阶段：生命周期状态转换设计

输出：

`reports/backend/BE-010-R5/LIFECYCLE_TRANSITION_DESIGN.md`

不能只使用 RUNNING、BACKGROUND、OFFLINE_SETTLING 三个状态表达全部情况。

应明确区分：

- 平台当前可见性。
- 通知事件身份与版本。
- 当前正在执行的 FIFO 任务。
- 当前物理确认的业务状态。
- 当前离线会话状态。
- 存档事务是否在途。
- 后台区间是否具有明确结算责任。
- 广告时间证据状态。

为合法组合建立转换矩阵。

至少覆盖 HIDE 在下列阶段到达：

- 正常前台。
- HIDE 任务等待中。
- 离线会话创建提交中。
- SHOW 等待中。
- OFFLINE 推进中。
- WORLD_ONLY 推进中。
- 最终报告提交前。
- 最终报告提交中。
- 最终报告已提交。
- 广告 COMPLETED 提交中。
- 广告 REWARDED 提交中。
- 版本迁移中。
- 存档冻结期间。
- 恢复期间。

分别明确：

1. 通知同步阶段应完成什么。
2. FIFO 实际处理阶段应重新检查什么。
3. 是否允许复用已有离线会话。
4. 是否需要承担新的后台区间。
5. 是否允许跳过操作。
6. 跳过操作的必要条件。
7. 下一次 SHOW 的合法恢复路径。
8. 如何避免重复报告、重复收益或遗漏时间区间。

不得仅在通知时根据 runState 决定后续任务永久为空操作。

不得将 BACKGROUND + offline 不存在一律认定为非法；应区分合法事务中间态与已经遗漏结算责任的终态。

## 8. 第五阶段：提出 R5 内部设计

输出：

`reports/backend/BE-010-R5/PROPOSED_TIME_MODEL.md`

至少比较三种可能方案：

A. 保留两类时间锚点，但建立严格的共同逻辑时间坐标及转换约束。

B. 建立统一逻辑时间基座，由业务推进与广告证据分别使用。

C. 其他能够满足冻结规则的最小内部方案。

不要求机械选择其中某一种。

必须说明：

- 各方案正确性。
- 对 BE-009 的影响。
- 对 R4 已关闭缺陷的影响。
- 异步 IO 边界的处理。
- 生命周期交错的处理。
- 可测试性。
- 实现复杂度。
- 风险及失败模式。
- 推荐方案与放弃其他方案的理由。

推荐方案不得依赖：

- 修改广告有效期。
- 重开广告计时窗口。
- 使用处理时刻替代接收时刻。
- 强行将 completedAt 夹取至有效期。
- 无条件将历史 cursor 绑定至当前采样。
- 无条件将墙钟视为可信业务时间。
- 拒绝所有恢复期间回调。
- 通过扩大异常容差掩盖时间偏差。
- 修改持久化协议。
- 修改冻结的离线收益规则。

## 9. 强制内部不变量

设计必须明确满足：

INV-T01：广告 createdAt、expiresAt、completedAt 使用同一逻辑时间坐标。

INV-T02：业务游标可暂时落后，但异步提交期间的时间差不得被永久丢弃。

INV-T03：业务锚点重建必须证明逻辑时间与采样时刻对应。

INV-T04：广告时间证据与业务推进之间的偏移必须可以依据冻结语义解释。

INV-T05：生命周期事件处理必须保留通知身份，并在队列执行时重新判断实际状态。

INV-T06：每段合法后台时间区间必须存在明确结算责任，不能静默遗漏。

INV-T07：恢复完成后，正常玩家命令及新广告可继续运行。

INV-T08：已经登记的可信或不可信接收判定保持不可变。

INV-T09：异常时间不能通过夹取、重开有效期或未经证明的时间基座掩盖。

INV-T10：BE-009 的物理存档及离线结算冻结规则保持不变。

逐条给出设计上的证明依据。

如果存在不能同时满足的规则，报告具体冲突及 DESIGN_BLOCKED。

## 10. R5-B 实施验收方案

本阶段只制定测试方案，不实施生产代码。

输出：

`reports/backend/BE-010-R5/IMPLEMENTATION_ACCEPTANCE_PLAN.md`

至少包含以下验证维度。

### 异步时间差

在实际 IO barrier 内分别推进：

- 0ms。
- 1ms。
- 3000ms。
- 59999ms。
- 60000ms。
- 60001ms。
- 65000ms。

### 广告阶段

分别验证：

- 恢复前已有活动广告。
- 恢复期间收到结果。
- 恢复完成后新发起广告。
- 新广告发起后 100ms 合法完成。
- 正常过期。
- 下一条广告。

### 生命周期组合

- direct 与 provider 两条入口。
- HIDE→SHOW→HIDE。
- 重复 SHOW/HIDE。
- 最终报告、奖励收尾及迁移提交窗口。
- HIDE 失败后恢复。
- 冷启动及同进程恢复。
- 新世代及删除。

### 必须断言

不能只检查 REWARDED 或 FAILED。

必须检查：

- 真实 createdAt。
- 精确 expiresAt。
- 精确 completedAt。
- 业务逻辑时间与证据坐标的关系。
- 物理 cursor。
- 广告物理终态。
- 奖励及配额次数。
- 业务流水。
- 离线会话及报告数量。
- 离线区间覆盖情况。
- 不重复结算。
- 不遗漏合法结算责任。
- 后续业务连续性。
- 下一条新广告可用性。

计划应合理组合关键边界，不要求无意义地执行全部笛卡尔积。

后续实施必须保留原 140 项 BE-010 测试及全部独立审核探针。

## 11. P3 与其他已关闭问题

以下结论正式保留：

- BE10-FINAL-QA-01～03 CLOSED。
- BE10-OBS-A 非阻断迁移守卫观察项。
- 历史 R-A10 按 D02 正式裁决保留原失败。
- BE-009、FE-002 保持冻结。
- 平台及真机门禁继续 NOT_RUN。

不得因 R5-A 重新打开无关经济规则、广告奖励计算或三槽协议。

## 12. 交付目录

`reports/backend/BE-010-R5/`

本阶段至少交付：

- TASK-A.md
- ROOT_CAUSE_ANALYSIS.md
- TIME_MODEL_ANALYSIS.md
- LIFECYCLE_TRANSITION_DESIGN.md
- PROPOSED_TIME_MODEL.md
- INVARIANT_VERIFICATION_MATRIX.md
- IMPLEMENTATION_ACCEPTANCE_PLAN.md
- DESIGN_ISSUE_REPORT.md
- PROGRESS.md
- EVIDENCE_MANIFEST.md
- evidence/ 原始红测、运行日志、实际时间采样及 SHA-256 清单。

所有源码位置应以实际固定 R4 SHA 为准。

原独立探针及原审核日志必须保持来源可追溯。

## 13. 权限与停止条件

本阶段允许：

- 只读生产源码分析。
- 独立临时构建。
- 原始独立探针复跑。
- 新增设计级红测。
- 设计文档及证据归档。
- 单独提交并推送 R5-A 报告。

禁止：

- 修改生产源码。
- 修改现有测试断言。
- 修改正式配置与公共契约。
- 修改冻结设计原文。
- 修改 BE-009 三槽协议。
- 修改前端。
- 修改历史审核证据。
- 合并 main。
- 创建冻结 tag。
- 启动 BE-011。
- 自行进入 R5-B。

最终状态选择：

- BE-010_R5_A_DESIGN_READY_FOR_REVIEW
- BE-010_R5_A_DESIGN_BLOCKED
- BE-010_R5_A_EVIDENCE_BLOCKED

完成后正常提交及推送 dev/be-010，报告任务书 SHA、设计交付 SHA、实际远端 SHA、原始缺陷复现结果、推荐设计、受保护差异和剩余风险。

随后停止，等待项目负责人设计审核及 R5-B 正式实施授权。
