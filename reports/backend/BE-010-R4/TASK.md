# BE-010-R4 — 广告时间证据生命周期统一与独立审核缺陷整改

## 0. 正式裁决

BE-010 最终候选已由 Gemini Neon High 完成独立质量验收。

候选：

`e283ad8dbd0ec8e49f6e95af106f46c51b11c751`

独立审核裁决：

**BE-010_INDEPENDENT_REVIEW_REWORK_REQUIRED**

项目负责人认可以下三项缺陷：

- BE10-FINAL-QA-01（P1）：恢复期间历史游标被错误绑定到当前时间，导致广告完成时间映射错误及过期广告错误发奖。
- BE10-FINAL-QA-02（P2）：HIDE 失败后 SHOW 提前返回，导致前台锚点永久关闭。
- BE10-FINAL-QA-03（P2）：两条生命周期入口时间证据处理不一致，直接入口后台回调可能错误发奖。

三项均阻断 BE-010 最终冻结。

本轮正式授权 BE-010-R4 整改。

不重新打开已冻结的产品设计，不重新实施广告奖励、配额、存档事务等已经完成的功能。

## 1. 固定基线与环境

- 开发工作区：`E:\idle-fishing-backend`
- 开发分支：`dev/be-010`
- R4 起点：`e283ad8dbd0ec8e49f6e95af106f46c51b11c751`
- R3 任务书：`7092c60563176a8afe41c19bd407dfcbc62216fe`
- R2：`cea64a29400fddddc73cc8716ed6a1542203f274`
- R1：`1773b9ad3f70d0d307b724ad2e4adda63eb5af72`
- 原实施候选：`3f3a2b1f54fd563c6e2a986199fe3c72e5c2374d`
- Phase 0 设计冻结：`24e38e9e5f478dff8b07b26bc9c46b74153a645e`
- BE-009 冻结代码：`03c64fc6e1057c9cee8c813450d1b43b447384f4`
- BE-009 冻结归档：`f152de61fd5a4adeba14991e5dc3489d92eb0105`
- main：`6115f52e95866e577ac1424a8be8d8ab74c34253`

开始前核实实际远端、本地 HEAD、工作树及保护范围。

首先将本任务完整原文归档至：

`reports/backend/BE-010-R4/TASK.md`

单独提交并正常推送任务书，再开始实际整改。

禁止修改前端独立开发分支。

## 2. 必须读取的独立审核材料

Gemini 独立审核环境：

`E:\idle-fishing-review-be010-gemini`

独立审核输出目录：

`E:\idle-fishing-review-output\BE-010-FINAL-REVIEW-GEMINI`

读取：

- REVIEW_REPORT.md
- ISSUE_LIST.md
- ISSUE_CLOSURE_MATRIX.md
- TEST_VERIFICATION.md
- probes/
- evidence/

重点读取原始探针：

- probe-synthetic-recovery-window.test.mjs
- probe-anchor-gaps.test.mjs
- probe-direct-hide-asymmetry.test.mjs
- probe-additional-checks.test.mjs

必须核实原探针对应候选 SHA、实际断言、运行方式、日志及预期结果。

只读原审核目录。

将需要执行的探针复制到独立开发测试环境，不修改原始审核脚本、报告或日志。

如材料缺失，报告具体缺失项，不得以自行构造的替代脚本冒充原独立审核探针。

权威设计依据仍为：

`reports/backend/BE-010/FINAL_DESIGN_SPEC.md`

以及相关冻结决议。

## 3. R4 实施前设计检查

本轮允许对广告时间证据管理进行有限内部重构，不强制在现有三个出错位置分别打补丁。

先完成内部时间模型梳理，归档：

`reports/backend/BE-010-R4/TIME_EVIDENCE_DESIGN.md`

至少说明：

1. 游戏业务推进游标的职责。
2. 广告前台时间锚点的职责。
3. 后台时间证据的职责。
4. 生命周期通知时间与队列处理时间的区别。
5. 已登记回调与尚未登记回调的证据归属。
6. 同进程恢复与冷启动恢复的区别。
7. 锚点建立、关闭、失效、重建及清理条件。
8. 重复与交错生命周期事件的处理方式。
9. 存档世代与广告请求身份边界。
10. 恢复期间何时存在可信时间证据，何时必须拒绝映射。

允许调整内部实现结构，但必须满足以下冻结规则，不得借此重新制定产品语义：

- D-02：可信接收时间。
- D-03：后台本身不是失败。
- D-09：COMPLETED 与 REWARDED 分离。
- D-15：可信结果与超时的 FIFO 仲裁。
- D-17：应用负责广告超时。
- D-19：精确映射，禁止夹取和处理时刻替代。

若发现必须变更公共契约、持久化协议或冻结产品语义才能解决的问题，停止扩大实现范围并报告 DESIGN_BLOCKED。

## 4. R4-01：修复 QA-01（P1）

### 4.1 原始缺陷

`adoptLoaded()` 加载历史存档后调用 `resetAnchors()`。

历史 cursorMs 被绑定至当前 mono/wall，产生并不对应同一真实时刻的广告时间基座。

`restoreForeground(true)` 合成离线会话时存在同类问题。

Gemini 已通过真实 ApplicationApi、ThreeSlotSaveRepository 及 FilePort barrier 复现。

其中 expiresAt+1 的实际过期回调被错误判为 REWARDED。

### 4.2 强制实现原则

- 区分业务世界推进锚点与广告接收时间证据。
- 加载历史存档不得自动生成可供广告回调使用的可信时间锚点。
- 合成离线会话不得自动成为可信广告时间证据。
- logical、mono、wall 必须对应一致且可验证的时间基座。
- 同进程存档恢复应保留仍然有效、属于当前身份和请求的真实时间证据。
- 不允许恢复操作覆盖有效证据或制造新的虚假证据。
- 已登记的可信映射保持不可变。
- 新到达的回调必须根据其真实接收时刻及有效证据进行判断。
- 无法唯一证明时返回 AD_TIME_UNVERIFIED。
- 可证明已过期时必须返回 AD_EXPIRED。
- 不允许通过一律拒绝恢复期间的回调解决问题。
- 不允许使用当前游标、恢复处理时刻、min/max/clamp 或重开有效期代替精确映射。

### 4.3 必验场景

原 Gemini P1A、P1B、P1C 探针必须完整复跑。

覆盖：

- 合成离线会话写盘中间窗口。
- 离线推进后、最终报告落盘中间窗口。
- 真实 HIDE 建档后，SHOW 冻结并同进程恢复窗口。
- 存档收养后、恢复尚未完成的真实窗口。
- 恢复期间仍活动的广告。
- 已登记可信回调与恢复中才登记的回调分别验证。
- expiresAt-1、expiresAt、expiresAt+1。
- 恢复持续过程中真实时钟继续推进，而非所有采样保持不变。
- 多次恢复、锚点重建及物理提交故障。

必须断言精确 completedAt、最终物理广告状态、奖励次数、配额、业务流水及后续业务连续性。

不能仅检查最终状态为 REWARDED。

## 5. R4-02：修复 QA-02（P2）

### 5.1 原始缺陷

LifecycleProvider HIDE 通知关闭活动前台锚点。

后续 hideTask 因 CLOCK_ERROR 等原因退出，尚未建立离线会话。

SHOW 在 RUNNING 且无 offline 的情况下提前返回，没有验证当前前台广告时间锚点是否有效。

导致恢复后的正常广告回调被错误拒绝。

### 5.2 实现要求

- RUNNING 不等同于可信前台锚点有效。
- 真正重复 SHOW 可以保持已有有效锚点。
- 对失败的 HIDE、未完成的后台转换、无效锚点等场景，SHOW 必须执行正确的证据状态恢复。
- 恢复锚点必须依据可验证的时间关系，不能用历史 cursor 与当前采样强行配对。
- 修复后正常前台广告能够继续获得合法奖励。
- 时钟仍异常时不得生成可信证据。
- 不改变冻结存档、业务运行状态及恢复错误分类。

### 5.3 必验场景

复跑 Gemini 原 probe-anchor-gaps.test.mjs。

补充：

- HIDE 时墙钟异常，随后恢复正常并 SHOW。
- HIDE 因存储错误失败。
- HIDE 未建立离线会话。
- 连续重复 SHOW。
- HIDE 失败期间有广告结果到达。
- SHOW 后新的合法回调。
- 时钟持续异常时的合法拒绝。
- 恢复正常后业务命令及广告可继续运行。

必须覆盖真实生命周期入口及直接 ApplicationApi 入口。

## 6. R4-03：修复 QA-03（P2）

### 6.1 原始缺陷

LifecycleProvider 通知路径会关闭前台锚点并采样 HIDE 时间。

直接 ApplicationApi.onHide() 路径未执行等价时间证据转换。

后台期间仅提供单调时钟的广告结果，可能错误使用仍然开放的前台锚点。

### 6.2 实现要求

统一两条生命周期入口的内部时间证据处理。

包括：

- 前台至后台的通知采样。
- 活动前台锚点关闭。
- 后台时间证据建立。
- SHOW 恢复与锚点重新建立。
- 重复事件处理。
- 事件交错及证据所有权。
- 错误路径。
- 新世代清理。

不能让 LifecycleProvider 路径经两次通知处理而重复采样或覆盖原证据。

不能仅在 mapAdReceipt 中增加一个全局判断，导致本来合法的前台接收证据在后续后台处理时失效。

后台仅有单调时钟且无法证明真实接收逻辑时间时，按冻结规则返回 AD_TIME_UNVERIFIED。

### 6.3 必验场景

完整复跑原 probe-direct-hide-asymmetry.test.mjs。

以相同初始状态、时钟、广告请求和生命周期顺序分别调用两条入口。

验证：

- 后台实际经过 120s、单调时钟仅推进 200ms、仅含单调时间的结果。
- 墙钟与单调时钟均正常的合法后台结果。
- 不可信墙钟。
- 单调时钟重置。
- 正常跨越有效期。
- 到期前、恰好到期、到期后 1ms。
- 回调登记后才 HIDE。
- HIDE 通知后、任务处理前登记回调。
- SHOW 恢复进行中登记回调。

两条入口在等价条件下必须产生等价的业务判定。

## 7. 生命周期组合验证

本轮不能只关闭三个单独反例。

新增组合验证，证明统一后的内部时间证据生命周期成立。

至少包含：

1. HIDE → SHOW → HIDE，前序恢复仍在途。
2. HIDE → HIDE，两次通知之间实际经过不同时间。
3. SHOW → SHOW，恢复未完成。
4. HIDE 失败 → SHOW → 正常广告。
5. 存储冻结 → recoverSave → 广告回调。
6. 已有真实离线会话 → 恢复失败 → 再次恢复。
7. 回调登记 → 恢复重建锚点 → 正常发奖。
8. 不可信回调登记 → 恢复正常，不得重新解释为可信。
9. 删除或新世代 → 旧回调与旧时间证据隔离。
10. 冷启动丢失内存证据，保留既有合法终止语义。

使用真实 ApplicationApi、ThreeSlotSaveRepository、临时物理 FilePort、受控时钟及可断言的事件 barrier。

禁止通过测试直接修改候选内部状态来冒充真实生命周期。

## 8. 红绿证据

首先在固定 R3 SHA：

`e283ad8dbd0ec8e49f6e95af106f46c51b11c751`

的独立对照环境复现 Gemini 三项发现。

归档原探针、实际运行命令、退出码和红测日志。

完成整改后，使用相同业务断言执行绿测。

原 Gemini 独立探针不得被弱化、删除或替换。

确有必要进行运行路径适配时，必须记录逐项差异，证明业务断言未改变。

同时执行 R4 自己新增的组合测试。

红绿证据应包含：

- 实际事件顺序。
- 采样 mono/wall。
- 已确认业务 cursor。
- 时间证据身份与有效区间。
- 预期接收逻辑时间。
- 实际 completedAt。
- 广告终态。
- 配额与奖励次数。
- 实际物理存档状态。
- 后续业务可运行性。

不得为了生成红测而修改原候选生产代码。

## 9. 实现范围

允许：

- `packages/game-application/src/application.ts`
- `packages/game-application/src/ad-time.ts`
- 必要的内部广告时间证据辅助模块。
- BE-010 新增专项测试。
- R4 交付报告与证据。

允许最小内部结构调整，但不得修改公共导出契约及冻结产品规则。

禁止：

- 修改 BE-009 三槽持久化协议。
- 修改已认可的 applyAdReward、配额和奖励连续性规则。
- 修改核心引擎经济规则。
- 修改正式配置。
- 修改公共契约、schemaVersion、engineVersion。
- 修改历史报告与独立审核证据。
- 修改前端。
- 修改 main 或冻结分支。
- 启动 BE-011。

如果实际需要修改上述禁止范围，先报告项目负责人，不得自行扩大授权。

## 10. 全量回归门禁

必须保留并执行：

- 原 BE-010 105 项专项。
- 新增 R4 专项。
- Gemini 三项缺陷原始独立探针。
- Gemini 额外三项通过探针。
- 清理 packages/*/dist 后完整构建。
- Node/Cocos ESM 消费。
- BE-009 246 项。
- verify + BE-001～BE-008 历史业务回归。
- 曲线一致性。
- R5 六项探针及 29 项矩阵。
- R4/R3/R2 历史独立探针。
- 容量 2、业务流水、真实 R1 旧档。
- D02 正式语义。
- SAVE-T06。
- typecheck / typecheck:cocos。

原 19 项历史探针仍按既有 D02 裁决处理 R-A10，不修改原断言。

如发现其他回归失败，必须单独报告。

所有实际计数、退出码、FAIL、PARTIAL、BLOCKED、NOT_RUN 如实登记。

## 11. 平台边界

原已批准的平台延期项目继续保持 NOT_RUN。

不因本轮代码整改宣称：

- 真实微信广告 SDK 通过。
- 真实微信时间采样通过。
- 真机文件系统通过。
- Android/iOS 真机通过。
- 24h 性能通过。
- 平台数据彻底清除通过。
- 发行专项通过。

ISS-005、微信可靠存储锁、IF-012 状态不变。

## 12. 交付目录

`reports/backend/BE-010-R4/`

至少包含：

- TASK.md
- TIME_EVIDENCE_DESIGN.md
- IMPLEMENTATION_REPORT.md
- ISSUE_CLOSURE_MATRIX.md
- RECOVERY_TIME_EVIDENCE_REPORT.md
- LIFECYCLE_ENTRY_EQUIVALENCE_REPORT.md
- LIFECYCLE_COMBINATION_REPORT.md
- INDEPENDENT_PROBE_REGRESSION_REPORT.md
- ACCEPTANCE_MATRIX.md
- TEST_REPORT.md
- ISSUE_REPORT.md
- PROGRESS.md
- EVIDENCE_MANIFEST.md
- evidence/ 原始红绿日志、探针、物理状态及 SHA256SUMS.txt

逐项关闭 BE10-FINAL-QA-01～03。

报告内部结构调整及未调整范围。

如存在剩余缺陷，不得宣称全部关闭。

## 13. 最终裁决与停止条件

仅当三项独立审核缺陷关闭、组合验证及全部必验非平台门禁完成时，允许报告：

**BE-010_R4_READY_FOR_REVIEW**

否则按实际情况报告：

- BE-010_R4_REWORK_REQUIRED
- BE-010_R4_BLOCKED
- BE-010_R4_DESIGN_BLOCKED

完成后正常提交并推送 dev/be-010。

报告：

- 任务书归档 SHA。
- 最终候选 SHA。
- 实际远端 SHA。
- 受保护差异。
- 工作树状态。
- 三项原独立探针红绿结果。
- 组合验证结果。
- 完整历史回归。
- 剩余风险。

不得 amend、rebase、force push、创建冻结 tag、合并 main 或启动 BE-011。

完成后停止，等待项目负责人预审及 Gemini 独立复审。

不得自行宣布 FINAL_PASS。