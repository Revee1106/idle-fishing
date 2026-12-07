# BE-010-R3 — 生命周期中间窗口与可信时间证据定点收口

> 本文为项目负责人下发的任务书原文归档。

## 0. 正式裁决

项目负责人已完成 BE-010-R2 交付预审。

最终候选：

`cea64a29400fddddc73cc8716ed6a1542203f274`

预审裁决：

**BE-010_R2_REWORK_REQUIRED**

R2-01、R2-02、R2-04、R2-05、R2-06、R2-07 已获得交付预审认可，不重新打开、不主动重构。

本轮仅处理 R2-03 剩余问题：

- NEW-01（P1）：HIDE 中间窗口使用不一致的逻辑时间基座。
- NEW-02：真实 HIDE 通知后、任务处理前的回调覆盖缺失。
- NEW-03：真实 SHOW 通知后、恢复完成前的回调覆盖缺失。

不重开 PRE，不改变 D-01～D-19，不重新设计广告奖励及持久化架构。

## 1. 工作区与基线

- 工作区：`E:\idle-fishing-backend`
- 分支：`dev/be-010`
- R3 整改起点：`cea64a29400fddddc73cc8716ed6a1542203f274`
- R1 候选：`1773b9ad3f70d0d307b724ad2e4adda63eb5af72`
- 原实施候选：`3f3a2b1f54fd563c6e2a986199fe3c72e5c2374d`
- Phase 0 设计冻结：`24e38e9e5f478dff8b07b26bc9c46b74153a645e`
- BE-009 冻结代码：`03c64fc6e1057c9cee8c813450d1b43b447384f4`
- BE-009 冻结归档：`f152de61fd5a4adeba14991e5dc3489d92eb0105`
- main：`6115f52e95866e577ac1424a8be8d8ab74c34253`

实施前核实本地与远端 SHA、工作树及受保护范围。

前端 dev/fe-003 正在独立实施 FE-003-R2，不属于本轮授权。

首先将本任务完整原文归档至：

`reports/backend/BE-010-R3/TASK.md`

单独提交并推送任务书，再开始业务整改。

## 2. R3-01 / NEW-01（P1）：一致的时间映射基座

### 2.1 源码发现

`packages/game-application/src/application.ts`：

- constructor 中 LifecycleProvider HIDE 监听器。
- closeCurrentAnchor。
- resetAnchors。
- pendingHideSample。
- offlineEvidence。
- openOffline。
- registerAdResult。
- mapReceipt。

当前 HIDE 通知采样 mono 和 wall，却直接使用 `state?.cursorMs` 作为同一时刻的 logical。

当 FIFO 中存在尚未完成的推进或存档事务时，已发布业务游标可能落后于 HIDE 通知。

此时在 HIDE 任务尚未处理的窗口内收到广告结果，会使用不一致的 pendingHideSample 进行映射。

R2 新增的接收时固定 mapping 机制可能进一步将该错误映射永久保留至恢复及发奖阶段。

示例（静态推导，必须实际红测）：

- 广告 createdAt=T，expiresAt=T+60000。
- 已发布 cursor=T+58000。
- HIDE 通知发生于 T+59000。
- HIDE 任务仍被前一事务阻塞。
- 平台回调实际接收于 T+60001。
- 现有映射可能得到 T+59001，而非 T+60001。
- 可能错误接纳过期广告。

### 2.2 强制整改原则

1. 参与映射的 logical、mono、wall 必须对应一致、可信、可验证的时间基座。
2. 不允许将已发布 cursor 无条件视为 HIDE 通知时刻的逻辑时间。
3. 不得通过处理时刻、当前游标、min/max/clamp 或重开广告有效期修正时间。
4. 无法唯一证明的时间必须按冻结设计返回 AD_TIME_UNVERIFIED。
5. 保持 R2 接收时固定可信映射及后续恢复不得覆盖有效证据的设计。
6. 同时核实 openOffline 在跨 await 的 IO 窗口内是否可能混用不同采样时刻的 wall/mono。
7. 核实 LifecycleProvider 通知路径与直接 ApplicationApi.onHide/onShow 路径均满足正式时间契约。
8. 核实重复 HIDE、重复 SHOW、单调重置、跨世代恢复及旧锚点证据的所有权边界。
9. 不得因本轮整改破坏 BE-009 已冻结的离线结算规则。

允许最小修改 application.ts、ad-time.ts 及对应专项测试。

如确实需要超出上述生产源码范围，先报告项目负责人，不得自行扩大授权。

### 2.3 必须执行的红绿测试

以固定 R2 SHA 的独立工作区执行红测，不接受仅用模拟纯函数代替应用级反例。

使用真实 ApplicationApi、ThreeSlotSaveRepository、物理临时文件、受控时钟和生命周期通知。

至少验证：

- 当前已发布 cursor 明显落后于 HIDE 通知逻辑时刻。
- HIDE 已通知但尚未处理时，在正式 expiresAt 前收到回调。
- 同窗口恰好 expiresAt 收到回调。
- 同窗口在 expiresAt+1 收到回调。
- 合法回调按精确逻辑时间发奖一次。
- 过期回调不得因游标滞后而错误发奖。
- 时间无法唯一验证时不伪造完成时间。
- 同进程故障恢复不得重新映射已经可信的回调。

红测必须记录实际采样值、锚点、已发布 cursor、通知时刻、接收时刻、映射结果、预期结果与实际物理广告终态。

若静态推导反例经真实测试无法复现，应报告确切原因及阻断路径，不得人为构造虚假红测。

## 3. R3-02 / NEW-02：真实 HIDE 中间窗口

当前 R2 `r2-lifecycle.test.ts` Case A 实际顺序为：

1. gate.hold。
2. tick 等待 IO。
3. env.deliver。
4. lifecycle.emit('HIDE')。
5. gate.release。

这不是 HIDE 已通知后收到回调的场景。

保留原测试，它仍然是有效的前台证据保留测试。

新增真正的顺序：

1. 使用真实 FilePort barrier 暂停 FIFO 中的在途事务。
2. 确认事务已进入指定 IO 边界。
3. 通知 HIDE。
4. 确认 HIDE 任务尚未开始或尚未建立正式离线会话。
5. 在上述窗口真实调用 AdProvider 的结果接收回调。
6. 核实回调登记时没有越队写入业务状态。
7. 释放 barrier，完成 HIDE 与后续 SHOW。
8. 核实准确 completedAt、广告终态、物理提交顺序、配额及奖励次数。

禁止仅以测试名称、注释、固定 sleep 推断已进入目标窗口。

必须具有可断言的事件顺序及事务 barrier 证据。

## 4. R3-03 / NEW-03：真实 SHOW 恢复中间窗口

当前 R2 Case B 在 HIDE 前已经完成回调登记。

保留该测试，但不得宣称其覆盖 SHOW 恢复进行中的新回调。

新增真实场景：

1. 广告进入活动状态。
2. 正常 HIDE，建立真实离线会话。
3. 通知 SHOW，启动离线恢复。
4. 使用真实 FilePort barrier 暂停离线补算或检查点提交。
5. 证明 SHOW 已通知、恢复仍未完成。
6. 在该窗口收到广告结果。
7. 核实回调证据登记、FIFO 顺序与玩家写入门禁。
8. 释放 barrier，完成旧配置离线补算及广告收尾。
9. 验证奖励只发放一次、completedAt 精确、不得追溯离线收益。

覆盖正常时钟及受控时间异常。

如期间发生锚点重建，不得丢失已经合法登记的证据，也不得将不可信证据重新解释为有效证据。

对 LifecycleProvider 通知与直接 ApplicationApi 生命周期入口分别给出真实调用路径证据。

## 5. 原有行为回归保护

R3 不修改已经认可的下列实现：

- REWARDED→REWARDED 终态连续性。
- checkQuotaTransition 及合法历史裁剪规则。
- 唯一 applyAdReward 确定性奖励计算。
- 真实 COMPLETED 与 REWARDED 独立物理提交。
- 三槽故障矩阵及冷启动语义。
- 五类广告权益及跨日配额。
- 旧配置恢复、发奖、迁移顺序。
- 看门狗身份隔离及原有效期。
- 删除及新世代广告状态隔离。

不以增加测试数量为目标，不改变冻结产品规则。

## 6. 回归门禁

必须执行：

- R3 新增红绿专项。
- 原 BE-010 92 项测试完整回归。
- 新增测试后的 verify:be010 完整验证。
- 干净构建后 Node/Cocos ESM 消费验证。
- BE-009 246 项回归。
- verify + BE-001～BE-008 历史回归。
- curve consistency。
- R2 交付中已执行的历史独立探针及容量矩阵。
- D02 正式语义。
- typecheck / typecheck:cocos。

原 19 项历史探针应保持真实结果，R-A10 按既有 D02 裁决处理，不修改旧断言。

所有 PASS、FAIL、PARTIAL、NOT_RUN、BLOCKED 和实际退出码均如实保留。

## 7. 交付要求

目录：

`reports/backend/BE-010-R3/`

至少包含：

- TASK.md
- IMPLEMENTATION_REPORT.md
- TIME_EVIDENCE_CORRECTNESS_REPORT.md
- LIFECYCLE_WINDOW_VERIFICATION.md
- ISSUE_CLOSURE_MATRIX.md
- ACCEPTANCE_MATRIX.md
- TEST_REPORT.md
- ISSUE_REPORT.md
- PROGRESS.md
- EVIDENCE_MANIFEST.md
- evidence/ 原始日志、红绿测试脚本及 SHA256SUMS.txt

三个整改项分别提供：

- 原候选红测或实际未覆盖证明。
- 生产源码修复位置。
- 新测试的实际事件顺序。
- 精确时间及物理状态证据。
- 绿测结果。
- 原 92 项及历史回归结果。

## 8. 禁止事项

- 不修改冻结设计、公共契约、正式数值配置。
- 不修改 BE-009 三槽协议及对象身份规则。
- 不修改前端或接入 FE-003。
- 不修改 main、其他冻结分支及历史证据。
- 不启动 BE-011。
- 不启动真实微信 SDK 或真机专项。
- 不创建冻结 tag。
- 不通过 rebase、amend 或 force push 覆盖历史。

平台限制维持 NOT_RUN，ISS-005、微信可靠锁及 IF-012 门禁不变。

## 9. 最终状态

仅当 P1 正确修复、两个真实生命周期中间窗口全部覆盖，且所有规定的非平台回归门禁完成时，允许报告：

**BE-010_R3_READY_FOR_REVIEW**

否则报告：

**BE-010_R3_REWORK_REQUIRED**

或：

**BE-010_R3_BLOCKED**

提交并正常推送 dev/be-010，报告完整候选 SHA、实际远端 SHA、工作树状态及受保护差异。

完成后停止，等待项目负责人预审。

不得自行宣布 FINAL_PASS 或冻结。
