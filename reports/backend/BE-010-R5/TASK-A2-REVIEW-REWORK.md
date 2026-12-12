# BE-010-R5-A2 — 项目负责人设计复审定点修订

## 0. 正式裁决

固定 A2 交付：

`85acf5e5d5ac878c070ff813aeb77af6dd16c05c`

项目负责人已完成实际 GitHub 源码及设计文档审核。

正式裁决：

`BE-010_R5_A_DESIGN_REVIEW_REWORK_REQUIRED`

认可：

- 原始 Gemini 探针复跑结果。
- R5-AUDIT-01～04 纳入正式整改范围。
- 方案 B 统一逻辑时间协调器的架构方向。
- 后台区间结算责任机制。
- 已开始广告任务连续完成 COMPLETED→REWARDED 的方向。
- 持久化失败后遵循 BE-009 冻结恢复协议。

本次仅授权定点设计修订与远端证据补齐。

不重新开展完整 A1/A2，不重新比较三种总体方案，不进入 R5-B。

## 1. 任务归档及固定范围

工作区：

`E:\idle-fishing-backend`

分支：

`dev/be-010`

固定起点：

`85acf5e5d5ac878c070ff813aeb77af6dd16c05c`

原生产源码基线：

`1f45ee0294db8131a9160644ef4409f6498b8119`

首先将本任务原文归档至：

`reports/backend/BE-010-R5/TASK-A2-REVIEW-REWORK.md`

单独提交并正常推送。

原 TASK-A.md、TASK-A1-HOME.md、TASK-A2.md 保持不变。

## 2. R5-A2-F01：补齐实际远端证据

项目负责人已经比较实际远端 Git 文件树与证据摘要清单。

确认缺失：

- Gemini 原始证据清单 61 项中缺失 33 项。
- 原探针复跑清单 8 项中缺失 4 项。
- A2 新增红测清单 6 项中缺失 3 项。

合计缺失 40 项，均为 .log 文件。

对应目录：

- evidence/gemini-r4-original/original-materials/
- evidence/gemini-r4-original/reproduction/
- evidence/design-probes-a2/

重点包括：

- probe-r4-independent.test.log
- probe-r4-independent.repro.log
- probe-r4-independent.repro-run2.log
- probe-r4-independent.failed-first-attempt.log
- environment.log
- design-probes-a2.log
- design-probes-a2.run2.log
- baseline-check-a2.log
- 原始 verify 系列日志。

检查实际 Git ignore 规则。

优先从现有本地真实原始文件补齐，不重新生成日志冒充原件。

必要时使用精确目录级 .gitattributes、.gitignore 或对明确的证据文件执行 git add -f。

不得改变全局 Git 配置。

提交后实际核对：

1. 原始文件 SHA-256。
2. Git 提交对象实际字节。
3. 新远端文件树是否存在全部清单路径。
4. 从远端独立恢复后的逐文件摘要。

最终必须分别达到：

- Gemini 原始 61/61。
- reproduction 8/8。
- design-probes-a2 6/6。
- A1 原始证据保持不变。

注意原始材料可能包含 BOM、LF 或 CRLF，必须保持原始字节。

若原文件确实缺失，如实报告，不得伪造。

## 3. R5-A2-F02：修正时间偏差数学证明

TIME_COORDINATE_PROOF.md 中 PF-4 推导遗漏初始逻辑时间与墙钟偏差。

定义：

`e0 = L0 - w0`

则：

`L(m) - w = e0 + (m-m0) - (w-w0)`

根据现有 PF-1 只能推出：

`L(m) >= w + e0 - tol`

结合 `C <= H <= w + tol`，得到：

`C - L(m) <= 2*tol - e0`

不能无条件推出 `C-L(m)<=2*tol`。

实际 R4 的 adBasis 允许 logical 与 wall 存在容差内偏移，因此 e0 不一定为 0。

必须修订：

- TIME_COORDINATE_PROOF.md。
- PROPOSED_TIME_MODEL.md。
- INVARIANT_VERIFICATION_MATRIX.md。
- IMPLEMENTATION_ACCEPTANCE_PLAN.md。

重点明确：

1. 初始偏差的来源与允许条件。
2. 基座投影后是否重新绑定 wall。
3. 连续多次合法投影是否累计偏差。
4. 每次 HIDE/SHOW 与跨世代恢复的偏差证明。
5. AHEAD_GAP 合法性的实际条件。
6. 不可信证据的降级条件。
7. 安全整数边界。

不得机械把 2*tol 改为 3*tol 或扩大 clockToleranceMs。

2*tol 属于待证明的内部推导，不是必须保留的冻结产品参数。

如果无法证明固定全局上界，可以采用可验证的实际证据关系与明确的状态转换，但必须符合 BE-009/BE-010 冻结规则。

同时保持业务推进合法性与广告证据可信性之间的职责区别。

不得仅因广告墙钟交叉验证失败，就额外阻断原 BE-009 允许的普通在线推进。

## 4. R5-A2-F03：保持 UNPROVEN 状态的历史业务契约

实际 R4 原测试：

`tests/backend/be-010/r4-time-evidence.test.ts:358-381`

要求：

- 冷加载历史滞后游标。
- BEGIN_AD 成功。
- 请求进入 SHOWING。
- 不可信接收证据最终使请求 FAILED。
- failureCode=AD_TIME_UNVERIFIED。
- completedAt 不存在。
- 不产生配额消耗。

A2 当前文档要求 UNPROVEN 状态下直接拒绝广告创建，这与原必验测试存在明确冲突。

项目负责人裁决：

保留冻结的公开业务行为和原测试断言。

不得新增公共错误码，不得私自改变 BEGIN_AD 的公开语义，不得修改原 R4 测试绕过该问题。

重新设计 UNPROVEN 状态下：

- 广告创建。
- 请求身份及活动窗口。
- 接收证据登记。
- 不可信回调终态。
- 看门狗。
- 后续合法证明事件恢复。
- 下一条新广告可用性。

必须保证不可信广告不发奖，同时维持原有合法业务路径。

恢复后不得重解释此前已登记的不可信回调。

如果发现确实无法满足现有冻结契约，报告 DESIGN_BLOCKED，提交具体冲突，不自行修改规则。

## 5. R5-A2-F04：统一后台区间责任算法

保留 A2 已批准原则：

- 版本号不能独立否定后台区间责任。
- 物理 offline、已提交报告覆盖、活跃 PENDING 是责任证据。
- 不因 HIDE 入队就宣称区间已结算。
- 不扩大离线额度。
- 不重复发报告。

但必须消除以下实施歧义。

### 5.1 通知采样与实际处理采样

hideTask(notification) 必须明确：

- 通知时固定的 mono、wall、logical。
- 出队时的新采样。
- 两者各自用途。
- 如何把普通 ONLINE 推进限制在应归属前台的时间。
- 如何避免将真实 65s 后台驻留错误作为前台时间处理。

不得仅调用一个语义不明确的 sampleClock() 就认为推进目标等于 HIDE 通知时刻。

### 5.2 游标已超过通知时刻

覆盖 C<a、C=a、C>a。

对于 C>a：

- 明确已提交区间的实际业务模式。
- 明确是否已经合法覆盖。
- 不得简单从 C 新建 offline 后宣称完整覆盖 [a,b]。
- 不得回滚物理 cursor 或重写历史报告。
- 如冻结规则无法解释既有超前推进，明确报告设计冲突。

### 5.3 多事件交错

准确区分：

- HIDE1→SHOW1 的真实后台区间。
- SHOW1→HIDE2 的前台或恢复区间。
- HIDE2→SHOW2 的第二后台区间。

不得将 SHOW1→HIDE2 无条件归类为第二后台区间。

保留 BE-009 允许恢复中断后复用旧 offline 会话的冻结规则。

明确何时合法复用，何时必须建立新会话。

### 5.4 最终报告提交窗口

明确：

- 原报告真实 endedAt。
- HIDE 采样时刻。
- 报告提交完成时刻。
- 新后台会话起点。
- 新旧会话之间时间的业务归属。

同时验证世界时间、离线收益、额度与报告语义。

不能仅凭报告首尾无缝相接证明收益正确。

## 6. R5-A2-F05：清除文档之间的实施冲突

当前 A2 文档中仍保留若干 A1 旧规则。

至少核对：

### LIFECYCLE_TRANSITION_DESIGN.md

- §3 L2 仍描述更新 SHOW 可以覆盖 HIDE 并跳过新会话。
- 第 8、9 场景仍保留新 SHOW 到达即可直接恢复的模糊条件。
- 第 10 场景仍描述 COMPLETED 后由下次 SHOW 发奖。

必须明确由 A2 最新规则替代，删除实施歧义。

### INVARIANT_VERIFICATION_MATRIX.md

旧表与 A2 修订表存在冲突：

- cursorMs>projectedLogical 时直接降级，或允许 AHEAD_GAP。
- 版本过期作为 HIDE 跳过依据，或禁止。
- PENDING 仅由队列任务存在证明，或由活跃结算责任证明。

必须合并成一份一致的最终矩阵。

### PROPOSED_TIME_MODEL.md

- 部分恢复路径仍要求 projectedLogical>=cursorMs。
- 后续 AHEAD_GAP 又允许 cursorMs 超前。

统一判断顺序和合法条件。

### IMPLEMENTATION_ACCEPTANCE_PLAN.md

不得同时保留与最终方案冲突的验收条件。
明确报告数量、区间覆盖及物理游标的断言应根据具体冻结场景确定。

并非每个场景都必须无条件生成一份新报告。

异步写盘后的物理 cursor 也不要求通过无限追加提交追平实时钟。

## 7. R5-A2-F06：全部广告时间消费者一致性

补充时间消费者统一矩阵。

至少覆盖：

- BEGIN_AD 采样。
- createAdRequest。
- createdAt。
- expiresAt。
- adCreatedMono。
- registerAdResult。
- mapReceipt。
- advanceConfirmedTo。
- 正常超时仲裁。
- armAdWatchdog。
- 看门狗兜底。
- completedAt。
- rewardAt。
- quotaDay。
- GOLD 领取资格判断。

R4 当前正常超时仲裁使用：

`state.cursorMs > request.expiresAt`

如果 AHEAD_GAP 下广告 createdAt 使用 L(m)，而业务 cursor 可能超前，则必须证明超时仲裁不会提前终止合法广告。

不得仅修复创建和接收时刻，遗漏其他时间消费者。

明确：

1. 普通推进的业务游标。
2. 广告有效期判断坐标。
3. 回调证据映射坐标。
4. 不可信时间时的仲裁规则。
5. 跨锚点世代、后台和恢复时的合法时间关系。
6. 跨业务日及 GOLD 领取资格口径。
7. SDK 延迟与异步提交耗时如何计入窗口。

维持 D-02、D-03、D-09、D-11、D-15、D-17、D-18、D-19。

不得修改冻结经济规则或公共契约。

特别注意：

广告事务的 COMPLETED 与 REWARDED 是两个独立物理提交，不应描述为一个物理原子事务。

正确语义是同一 FIFO 业务任务内连续完成；持久化失败后由冻结恢复协议裁决。

## 8. 最终设计权威与验收补充

生成：

`reports/backend/BE-010-R5/R5_B_DESIGN_BASELINE.md`

该文件为本次待审批的 R5-B 唯一内部设计入口，引用其他专项文档的有效章节。

不得与原 BE-010 FINAL_DESIGN_SPEC.md 或 BE-009 冻结规则冲突。

其中明确：

- 最终时间协调器状态。
- 时间投影与证据关系。
- 合法基座来源。
- AHEAD_GAP 的条件。
- UNPROVEN 兼容规则。
- 时间消费者统一矩阵。
- 后台区间责任算法。
- 广告事务交接。
- 迁移门控。
- 持久化失败出口。
- INV-T01～T14。
- R5-B 实施边界。
- 新增验收场景。
- 已作废的 A1/A2 历史规则。

特别补充以下必验场景：

- 非零初始偏差 e0。
- 正负容差边界及重复投影。
- 合法业务推进但广告时间证据不足。
- AHEAD_GAP 下 expiresAt-1、expiresAt、expiresAt+1。
- 原 R4 冷加载自定义端口测试保持不变。
- HIDE 与 SHOW 在长任务后同时出队。
- C<a、C=a、C>a。
- 前后台多个交错区间。
- 跨业务日与 GOLD 资格边界。

本阶段只需要设计证明、必要的固定 R4 验证及验收方案。

不要求在尚未实施的 R5-B 上伪造绿测。

## 9. 交付

新增：

- TASK-A2-REVIEW-REWORK.md
- A2_REVIEW_REWORK_REPORT.md
- R5_B_DESIGN_BASELINE.md
- REMOTE_EVIDENCE_VERIFICATION.md

更新存在冲突的现有 R5 设计文档。

补齐真实原始日志。

保留原 A1/A2 提交与证据来源身份。

逐条给出 R5-A2-F01～F06 的处置依据。

不需要重复执行已经完成且证据有效的全部 A1/A2 测试。

## 10. 权限与最终状态

禁止：

- 修改生产源码。
- 修改原有测试断言。
- 修改公共契约。
- 修改正式配置。
- 修改冻结设计原文。
- 修改 BE-009 三槽协议。
- 修改前端。
- 自行实施 R5-B。
- 合并 main。
- 创建冻结 tag。
- 启动 BE-011。

正常提交并推送 dev/be-010。

最终状态：

- BE-010_R5_A_DESIGN_READY_FOR_REVIEW
- BE-010_R5_A_DESIGN_BLOCKED
- BE-010_R5_A_EVIDENCE_BLOCKED

必须实际确认远端所有必需证据文件均存在并通过摘要核验。

报告任务书 SHA、最终 SHA、实际远端 SHA、六项修订结果、远端证据完整性与剩余风险。

完成后停止，等待项目负责人设计冻结裁决及 R5-B 正式授权。



## 11. 2026-12-09 项目负责人授权：F07-R3 独立设计审核

- **事件 ID**：`BE-010-R5-A2-F07-R3-REVIEW-AUTH-01`
- **事件类型**：项目负责人授权 / 独立设计审核启动授权（角色任命尚未完成）。
- **授权时间**：2026-12-09（Asia/Taipei；具体时分 UNKNOWN）。
- **授权依据**：项目负责人在本对话明确指示：“确认并授权 BE-010 F07-R3 与 FE-003 R3 两项独立审核并行”。
- **任务/范围**：BE-010-R5-A2-F07-R3；仅对第三轮最新设计候选及其相对 F07-R2 的设计差异进行独立只读审核。
- **固定审核候选**：`71fd39334a3b7da2ac527095d08a06cd82634ef2`（`dev/be-010` 当前 HEAD）；前版对照 `51d53c94cdf589cf3ca5fa58d13f7c3398c75106`。
- **唯一设计入口**：`reports/backend/BE-010-R5/R5_B_DESIGN_BASELINE.md`，Blob `538c587562c7a8165d98e9e1f098dc9a328af597`；F07 报告 Blob `7584e740d0379e85e732896eee188d653ba5952a`。
- **规范分支及授权时基线**：`dev/be-010 @ 71fd39334a3b7da2ac527095d08a06cd82634ef2`。
- **允许事项**：只读检查固定候选、设计文档、原始证据及其相对前版差异；在隔离环境进行非破坏性验证；形成独立审核报告和证据。
- **禁止事项**：修改候选设计/生产源码/测试/公共契约/配置；代替设计者整改；启动 R5-B；冻结设计；合并 main；创建 tag；启动其他任务。
- **拟定审核报告路径**：`reports/backend/BE-010-R5/F07_R3_INDEPENDENT_REVIEW_REPORT.md`（由后续正式任命的审核者按授权产出）。
- **审核者任命**：UNASSIGNED；本次负责人授权确认审核范围与并行安排，但未在本消息中指定审核模型。
- **实际设计执行模型/设计者模型**：UNKNOWN（当前远端任务材料未能证明 F07-R3 实际由哪个模型执行；GitHub commit author 不能代替模型身份）。
- **模型额度快照**：UNKNOWN。
- **项目主控/归档责任**：GPT-6.2（当前会话；实际平台子档位及额度 UNKNOWN），仅负责本授权事件归档与基线核验，不参与本轮独立设计审核结论。
- **独立性处置**：在负责人明确指定审核模型并确认其未参与该候选设计/修改前，不得开始正式审核；主控不得自行任命。
- **已完成工作**：只读恢复、最新候选和前版差异定位；尚未执行审核。
- **未完成工作**：审核者正式任命、实际平台选型核验、额度记录、审核报告。
- **当次交接确认**：负责人已确认本轮审核授权；“从最后核验 SHA 至接手不存在未同步撤销/缩权/角色变更及关键决定，未同步事项 NONE”的明确声明尚未取得，待补充。
- **当前状态**：`AUTHORIZED_PENDING_REVIEWER_APPOINTMENT`；审核 `NOT_STARTED`。本授权不构成 R5-B、设计冻结或合并授权。



## 12. 2026-12-09 模型角色任命：Gemini 4 Neon High 独立设计审核者

- **事件 ID**：`BE-010-R5-A2-F07-R3-REVIEWER-ASSIGN-01`
- **关联授权事件**：`BE-010-R5-A2-F07-R3-REVIEW-AUTH-01`
- **任务 ID**：`BE-010-R5-A2-F07-R3`
- **事件类型**：项目负责人直接任命独立审核者。
- **任命时间**：2026-12-09（Asia/Taipei；具体时分 UNKNOWN）。
- **任命依据**：项目负责人本对话明确指定：“BE010审核由Gemini 4 Neon High执行”。
- **原审核角色**：UNASSIGNED（此前授权记录只确认审核范围，审核者尚未任命）。
- **新审核者（负责人指定模型）**：`Gemini 4 Neon High`。
- **身份核验来源**：项目负责人本次明确确认实际平台/模型选型；审核会话 ID、执行时模型自述及运行路由证据尚未产生，执行时由审核者如实补充。不得将指定名称与尚未发生的实际执行记录混为一谈。
- **模型额度快照**：UNKNOWN。
- **审核角色**：独立设计审核者。
- **责任范围**：只读审核 F07-R3 最新设计候选及相对 F07-R2 的全部相关差异；检查唯一设计入口、专项设计文档、冻结契约兼容性、数学/状态转换/后台责任/广告时间消费者证明、原始证据及验收方案；按固定候选形成独立审核报告，明确 DEFECT/OBSERVATION/NOT_RUN/证据限制。
- **允许权限**：只读检查固定候选及其证据；在独立隔离环境执行不改变候选的非破坏性验证；新增独立审核报告及其审核证据（按本任务归档路径）。
- **禁止权限**：修改设计候选、生产源码、测试断言、公共契约、正式配置、历史证据；代替实现者整改；启动 R5-B；设计冻结；合并 main；创建 tag；启动其他任务。
- **固定设计候选**：`71fd39334a3b7da2ac527095d08a06cd82634ef2`。
- **前版对照候选**：`51d53c94cdf589cf3ca5fa58d13f7c3398c75106`。
- **唯一设计入口**：`reports/backend/BE-010-R5/R5_B_DESIGN_BASELINE.md`，Blob `538c587562c7a8165d98e9e1f098dc9a328af597`。
- **最新 F07 报告**：`reports/backend/BE-010-R5/F07_REWORK_REPORT.md`，Blob `7584e740d0379e85e732896eee188d653ba5952a`。
- **规范分支**：`dev/be-010`。
- **任命归档前分支 HEAD / 交接基线**：`77e8681385f6944f007d93a7b1be48eb2f1a92c5`（包含前一授权事件归档；不是设计候选 SHA）。
- **实际设计执行模型/代理/会话**：UNKNOWN。远端任务书、F07-R3 报告、PROGRESS 和 Git 提交元数据未证明本候选实际由谁设计/修改；不得从历史 DeepSeek 后端安排或 Git author 推断。
- **原设计执行者及新审核者独立关系**：因原设计执行者 UNKNOWN，独立性尚未完成核验。负责人已指定审核者，但正式审核开始门禁保持 `PENDING_INDEPENDENCE_VERIFICATION`；查明审核者/同一代理是否参与候选设计或修改前，不得出具独立审核结论。若发生实际参与冲突，立即停止并请负责人重新任命。
- **模型额度/剩余额度**：UNKNOWN。
- **项目主控及归档者**：GPT-6.2（当前会话；平台子档位/额度 UNKNOWN）；仅负责远端只读恢复、角色归档与同步核验，不代替独立设计审核。
- **已完成工作**：远端恢复；固定设计候选/前版/设计入口确认；本次角色任命及归档。
- **未完成工作**：核实 F07-R3 实际设计执行者与 Gemini 4 Neon High 的参与历史；审核者执行会话身份声明；独立设计审核及报告。
- **审核报告目标路径**：`reports/backend/BE-010-R5/F07_R3_INDEPENDENT_REVIEW_REPORT.md`。
- **独立审核关系影响**：当前未被证明受损，但也未被证明满足；保持待核验，不降级标准。
- **本次未同步事项**：未取得负责人对自最后核验 SHA 至本次接手不存在未同步撤销/缩权/角色变更及关键决定的明确 NONE 确认；在后续审核执行前须补齐 PM-002 §5 确认。
- **当前状态**：`REVIEWER_ASSIGNED_PENDING_INDEPENDENCE_AND_HANDOFF_CONFIRMATION`；审核 `NOT_STARTED`。本事件不改变 R5-B 未授权、设计未冻结的状态。



## 13. 2026-12-09 设计执行者身份补证及跨会话交接确认

- **事件 ID**：`BE-010-R5-A2-F07-R3-DESIGNER-IDENTITY-AND-HANDOFF-CONFIRM-01`
- **关联事件**：`BE-010-R5-A2-F07-R3-REVIEW-AUTH-01`、`BE-010-R5-A2-F07-R3-REVIEWER-ASSIGN-01`。
- **事件类型**：项目负责人身份确认、独立性核验解除、PM-002 §5 接手确认。
- **确认时间**：2026-12-09（Asia/Taipei；具体时分 UNKNOWN）。
- **确认依据**：项目负责人在本对话明确确认：“BE-010 F07-R3 实际设计执行模型是Deepseek 4.1Flash 1017，确认未同步事项为NONE”。
- **F07-R3 实际设计执行模型**：`DeepSeek 4.1 Flash 1017`。这是项目负责人直接确认，不是从历史后端分工或 Git author 推断。
- **Gemini 4 Neon High 审核任命**：沿用事件 `BE-010-R5-A2-F07-R3-REVIEWER-ASSIGN-01`，不变。
- **独立性结论**：负责人确认的实际设计模型 DeepSeek 4.1 Flash 1017 与负责人指定的独立审核模型 Gemini 4 Neon High 不同；现有参与记录未显示 Gemini 4 Neon High 参与该候选设计/修改。审核者仍须在实际审核会话声明其参与历史；若发现同一代理/实例实际参与设计或修改，立即停止并重新任命。当前独立性门禁解除，可进入正式只读审核。
- **PM-002 §5 当次交接确认**：负责人明确确认从最后核验远端 SHA `0388bab335208ce42089fd194608c6220f51f75f` 至本次接手，不存在未同步撤销、缩权、角色/授权变更及影响本任务的关键决定；未同步事项 `NONE`。
- **固定设计候选**：`71fd39334a3b7da2ac527095d08a06cd82634ef2`（不变）。
- **前版对照候选**：`51d53c94cdf589cf3ca5fa58d13f7c3398c75106`（不变）。
- **当前审核者**：Gemini 4 Neon High；审核者会话 ID、执行时自述/路由证据及额度快照尚未产生，均记 `UNKNOWN`，须在审核报告中如实补充。
- **规范分支及本事件归档前 HEAD**：`dev/be-010 @ 0388bab335208ce42089fd194608c6220f51f75f`。
- **允许事项**：按既有审核授权只读审查固定候选及证据，在隔离环境进行非破坏性验证，新增独立审核报告和审核证据。
- **禁止事项**：修改候选设计、生产源码、测试、公共契约、配置或历史证据；实施整改；启动 R5-B；设计冻结；合并 main；创建 tag；启动其他任务。
- **已完成**：设计者身份由负责人确认；独立性门禁核验；交接 NONE 确认。
- **未完成**：Gemini 4 Neon High 实际审核及报告；模型额度快照（UNKNOWN）。
- **当前状态**：`REVIEW_READY_FOR_INDEPENDENT_REVIEW`；本事件不构成设计冻结或 R5-B 授权。

## 2026-12-09 家庭电脑工程同步收件与审核前置状态

- 事件 ID：`BE-010-F07-R3-HOME-ENGINEERING-HANDOFF-01`；任务：BE-010-R5-A2-F07-R3。类型：工程交接收件、前置阻塞确认；非新增授权。
- 时间：2026-12-09（Asia/Taipei，具体时分 UNKNOWN）。来源：项目负责人本对话转交 Codex 家庭电脑工程同步报告摘要；主控 GPT-6.2 复核 GitHub 远端。Codex 平台可见模型 GPT-6，精确子型号、档位及额度 UNKNOWN；报告称未切换模型。主控本会话子档位及额度 UNKNOWN。
- 交接前核验：main `e91c378c6051a9a2974a8b537e51598c281bdb0d`；dev/be-010 `e0a4b3fd51d9cc1288cdcb85d34afbe5064a42ac`；dev/fe-003 `ed676594e55c13761457df3818151fb158e8b6d6`；远端 52 个分支。固定设计候选 `71fd39334a3b7da2ac527095d08a06cd82634ef2` 不变，至交接前 HEAD 的三个提交只追加本任务书治理记录。
- Codex 报告：三个正式开发工作区已同步至上述 HEAD，均 clean、0 ahead/behind；独立审核克隆 E:\idle-fishing-review-be010-f07-r3 为固定候选 detached HEAD，clean，旧审核目录保留 31 个未跟踪文件；3207 个历史材料及生成文件前后哈希一致。上述本地结果为 Codex 报告，主控未实地复跑。
- Codex 报告：原 Gemini R4 文件摘要 61/61、复跑材料 8/8、A1 原始证据 4/4、A2 证据 6/6；A1 1 PASS/7 FAIL、A2 0 PASS/3 FAIL 为历史预期 RED；F07-R3 无生产运行时绿测。离线包预检 330 个按快照计数路径、4431727 字节，尚未组包/上传。原报告路径 E:\idle-fishing-sync-20261209-home\HOME_WORKSPACE_SYNC_REPORT.md、EVIDENCE_CHECK_REPORT.md、REVIEW_PREREQUISITES.md、BE010_OFFLINE_PACKAGE_INVENTORY.tsv；本次仅保存用户交付摘要与远端核验结果，未取得本地原始文件。
- 主控接受工程报告的 `WORKSPACE_SYNC_READY`；保留本任务 `BE010_F07_R3_REVIEW_PREREQUISITES_PARTIAL`。正式独审尚未执行；指定 Gemini 4 Neon High，设计者 DeepSeek 4.1 Flash 1017，均不变。此前已归档的授权、任命和交接确认保留。
- 阻塞与恢复条件：PM-002 §4.4 要求离线只读方式、禁止仓库写入、固定材料、预授权代归档人及路径、失效条件与当次实际平台/交接确认，须在正式离线审核前完成归档及远端核验。现有在线审核授权不得自动推定上述离线例外已满足。建议由负责人明确授权 Codex 打包及代归档；本事件不构成该授权。
- Codex 报告已知未同步事项 NONE；主控本次新增记录须远端复核后才视为同步。未启动独审、R5-B、整改、冻结、合并或 tag；不修改候选及原始证据。后续独审产物与接手声明必须实际归档、核验后方可进入裁决。

## 2026-12-09 离线只读审核及唯一代归档执行者授权

- 事件 ID：`BE-010-F07-R3-OFFLINE-REVIEW-PROXY-AUTH-01`；任务 ID：BE-010-R5-A2-F07-R3。类型：负责人正式授权、审核执行方式调整及代归档角色分配。关联既有 REVIEW-AUTH-01、REVIEWER-ASSIGN-01、DESIGNER-IDENTITY-AND-HANDOFF-CONFIRM-01、HOME-ENGINEERING-HANDOFF-01；不撤销既有审核范围，不变更审核模型或候选；离线审核者直接写仓库的权限由本事件明确禁止。
- 时间：2026-12-09（Asia/Taipei，具体时分 UNKNOWN）。授权人：项目负责人。原文依据：“确认接受家庭电脑工程同步报告，未同步事项为 NONE。”“授权 Gemini 4 Neon High 以离线只读方式执行 BE-010 F07-R3 独立设计审核，固定候选不变，禁止修改仓库及实施业务。”“授权 Codex 生成完整离线审核资料包，并担任 BE-010 本轮离线审核的唯一代归档执行者，负责原样归档 Gemini 接手声明、审核报告及必要证据至 dev/be-010 对应专项目录，不得修改审核结论。”“本次不授权业务开发、整改、冻结、合并 main 或创建 tag。两项独立审核的指定模型及固定候选保持不变。”
- PM-002 §5：负责人本次接受工程同步报告并确认未同步事项 NONE，适用于本次离线审核及 Codex 定点准备/代归档交接；归档前最后核验 dev/be-010 `c90d2d9fa3b22fd7401e2adfb6391c33c02acbc2`，main `e91c378c6051a9a2974a8b537e51598c281bdb0d`。归档后以实际核验的新 HEAD 及本事件为交接凭证，确认之后如有撤销、缩权、变更、关键漂移或再次中断须重新核对。
- 审核者：原/新均为负责人指定 Gemini 4 Neon High，执行方式由原审核安排变更为离线只读；设计者 DeepSeek 4.1 Flash 1017 不变；模型额度、具体执行会话及可见自述 UNKNOWN。负责人本次明确指定离线执行平台选型；实际启动时核对选型与自述及参与历史，不将未启动会话冒充已核实运行。Gemini 若曾实质设计/修改该候选或实际模型不符，停止正式审核。
- 代归档角色：原 NONE（未指定离线代归档人），新唯一 Codex，原因是 Gemini 无 GitHub 直接访问能力；前次工程报告平台可见 GPT-6，当前实际执行模型、子档位、会话、额度待 Codex 本次自述/核验，UNKNOWN 不猜测。主控 GPT-6.2 负责本次授权归档与远端复核，不替代审核或 Codex 代归档。
- 固定审核候选 `71fd39334a3b7da2ac527095d08a06cd82634ef2`；F07-R2 对照 `51d53c94cdf589cf3ca5fa58d13f7c3398c75106`；R4 审核基线 `1f45ee0294db8131a9160644ef4409f6498b8119`、源码基线 `5d380120cdb4b39801c2265f0858feb801f1a508`；BE-009 冻结代码 `03c64fc6e1057c9cee8c813450d1b43b447384f4`；DESIGN-001 冻结 `b3b1e8d755b4149929449ff717f57409d24d3b72`。治理入口来自上述 main，任务授权来自 dev/be-010 实际核验 HEAD。唯一设计入口 R5_B_DESIGN_BASELINE.md Blob `538c587562c7a8165d98e9e1f098dc9a328af597`；F07_REWORK_REPORT.md Blob `7584e740d0379e85e732896eee188d653ba5952a`。
- Gemini 允许：在固定快照材料上只读设计审查、独立静态推演、可行的隔离非破坏性检查、形成接手声明及原始独审报告/证据并交给 Codex；按原审核任务核查 F07-R3 修订、INV-T01～T14、后台责任、时间消费者、R4/冻结契约、原始证据和 R5-B 验收计划。未实际运行、实时远端与本地未实测事项明确 NOT_RUN。禁止直接写入仓库/提交/push、修改设计或代码/测试/契约/配置/历史证据、实施整改或 R5-B、冻结、合并、tag、扩大任务。
- Codex 允许（准备阶段）：以只读固定快照导出完整离线审核材料，核验来源、文件清单、原始证据和 SHA-256，生成仓库外 ZIP、离线入口及身份/授权核验凭证；保留旧审核工作区和候选，不上传第三方平台，由负责人转交指定 Gemini。
- Codex 允许（报告返回后）：唯一代归档者，原样归档 Gemini 的接手声明至 `reports/backend/BE-010-R5/F07_R3_REVIEW_HANDOFF_DECLARATION.md`，原始审核报告至既定 `reports/backend/BE-010-R5/F07_R3_INDEPENDENT_REVIEW_REPORT.md`，必要原始证据及逐文件摘要至新增专用目录 `reports/backend/BE-010-R5/evidence/independent-f07-r3/`；在现有本任务书追加必要的代归档事件/引用，不改原历史。仅在 dev/be-010 按 PM-002 §4.3 固定父 SHA 正常非强制提交并独立核验远端。上述具体新增文件名/目录为落实负责人已授权专项目录的最小实施路径，不另立权威任务书。若路径已存在或并发变更，停止冲突写入并核实，不覆盖。
- Codex 禁止：代写/润色/修改 Gemini 结论、替代独审、修改候选、历史证据、公共契约或业务代码，向其他分支写入，冻结、合并 main、tag；打包阶段不提交/推送业务分支。
- 验收及停止：包需包括可追溯固定候选/对照/冻结依赖、正式治理与本事件及实际远端核验结果、原始证据及校验清单；缺必需材料、摘要不符、授权/实际模型不符、独立性冲突即阻断正式离线审核。接手声明须在 Gemini 开始前形成（身份/选型来源/额度/参与历史/候选/授权/未同步事项），随报告原样交回。授权限本轮固定候选，候选变化、授权撤销/缩权、角色或依赖变更、冲突、终止本轮即停止并核实；未经负责人另行授权不得启动下一轮或后续实施。未同步产物标 GITHUB_SYNC_PENDING，原始声明、报告与必要证据实际远端核验前不得据其作最终裁决。
- 已完成：家庭工程同步报告获负责人接受，既有固定候选、证据和审核者归档不变；本事件归档后离线方式与代归档预授权门禁具备。未完成：Codex 本地组包及核验、Gemini 实际接手声明及正式审核、报告代归档。当前工程前置仍 `BE010_F07_R3_REVIEW_PREREQUISITES_PARTIAL`（待组包验证），正式审核 NOT_STARTED；R5-B 未授权，设计未冻结。

## 2026-12-09 离线审核包工程交付收件与主控验收

- 事件 ID：`BE-010-F07-R3-OFFLINE-PACKAGE-RECEIPT-01`；任务 BE-010-R5-A2-F07-R3。类型：工程准备交付、证据与状态记录，非新增授权。来源：负责人本对话转交 Codex 定点准备报告；主控 GPT-6.2 远端复核。时间 2026-12-09 Asia/Taipei，具体时分 UNKNOWN。
- 关联授权：BE-010-F07-R3-OFFLINE-REVIEW-PROXY-AUTH-01，归档提交 `371ee2266b071159afca9901c1f4e7d023327ff2`。主控实际核验归档前远端 dev/be-010 为该 SHA、main `e91c378c6051a9a2974a8b537e51598c281bdb0d`、dev/fe-003 `64bd885784ceadeaac29d68e321514cd0a106875`，共 52 个分支；固定设计候选 `71fd39334a3b7da2ac527095d08a06cd82634ef2` 不变。
- Codex 报告执行者平台可见 GPT-6，精确子型号/档位/会话/额度 UNKNOWN；指定审核者 Gemini 4 Neon High、实际设计者 DeepSeek 4.1 Flash 1017、唯一代归档者 Codex 均不变。两处隔离克隆固定 detached HEAD 且受控文件零差异；旧审核目录 67 文件及前端六历史构建目标 185 文件摘要一致。主控未直接访问家庭电脑或重新计算本地 ZIP 摘要，以下本地数据为 Codex 报告而非主控独立复测。
- ZIP：`E:\idle-fishing-review-packages\BE-010-F07-R3\BE-010-F07-R3-GEMINI-OFFLINE-REVIEW.zip`；2972055 字节、664 文件；报告 SHA-256 `35098f5c194d257a1189affb6e3316da50c9babcb0cef669b9f339a925ee3213`。独立解压复核 639 个固定 Git 来源文件、663 项包内摘要、授权完整性及必需文件可读性通过；首次 Windows 长路径失败后以扩展路径在新目录复核，ZIP 未改变。原 Gemini R4 61/61、复跑 8/8、A1 4/4、A2 6/6 均为文件摘要核验；历史 A1 1 PASS/7 FAIL、A2 0 PASS/3 FAIL，F07-R3 生产运行时绿测 NOT_RUN。
- 原始本地报告：E:\idle-fishing-sync-20261209-home\review-preparation\REVIEW_PREPARATION_REPORT.md、BE010_OFFLINE_PACKAGE_REPORT.md、BE010_OFFLINE_PACKAGE_INVENTORY.tsv、REMOTE_HEADS_FINAL.txt、SHA256SUMS.txt、logs/；包内入口 00_START_HERE.md、01_REVIEW_TASK.md、02_AUTHORIZATION_AND_HANDOFF.md 及 templates/F07_R3_REVIEW_HANDOFF_DECLARATION.md。主控仅收到摘要，原件未直接归档，不能声称已复核 ZIP 字节或原始日志。
- 主控工程验收：接受 `BE010_F07_R3_OFFLINE_PACKAGE_READY`，不代表独审通过。当前待项目负责人核实实际选用 Gemini 4 Neon High、当次无未同步撤销/缩权/角色授权变化并转交包；Gemini 须先核对离线授权、固定材料、独立性并形成接手声明，满足 PM-002 §4.4 方可正式审查。当前尚无接手声明/审核产物，正式独审 NOT_STARTED。此次仅追加交付记录，包中授权 HEAD 是固定历史凭证，并未被撤销/改写；后续交接应附本次实际远端核验 SHA，不因纯追加记录重生成原包。
- 未同步事项：Codex 报告 NONE（本次新事件远端核验后才算同步）；不改变既有独审及代归档授权范围，未启动 R5-B、整改、设计冻结、合并、tag。Gemini 原始声明及报告返回后仅由预授权 Codex 原样代归档，实际远端核验前不得裁决或冻结。

## 2026-12-09 本地项目访问能力确认与代归档资源风险

- 事件 ID：`BE-010-F07-R3-LOCAL-ACCESS-AND-ARCHIVER-RISK-01`；任务 BE-010-R5-A2-F07-R3。类型：负责人确认工程访问方式、现有代归档资源风险；非独审角色/候选变更或新写权限授权。时间 2026-12-09 Asia/Taipei，具体时分 UNKNOWN。负责人原文：“codex额度已用完，需要切换到deepseek 4.1flash 1017接手继续完成剩下的前端审核。另外，不管是codex、gemini还是deepseek，都拥有访问本地项目的权限，后续不需要再打离线包”。
- 归档前实际 dev/be-010 `3e8c4520627a6dbae77a5efb476a587a2ca87ff7`、main `e91c378c6051a9a2974a8b537e51598c281bdb0d`；固定设计候选 `71fd39334a3b7da2ac527095d08a06cd82634ef2` 不变。Gemini 4 Neon High 审核者、DeepSeek 4.1 Flash 1017 实际设计者不变；实际 BE 审核执行进度及额度 UNKNOWN（未取得本次本机产物）。
- 后续材料默认直接从本地项目、固定 Git 对象及隔离克隆读取，不重复生成离线 ZIP；既有 ZIP 及原始证据保留。本地读取能力不等于远端访问或写入权限。已有离线只读授权及禁止候选/仓库写入边界不自动改变，已验证离线包可作为历史备用材料；如需改为在线独审自行归档，必须按 PM-002 明确变更既有授权和单一写入者并核验。
- 原唯一代归档者 Codex 当前额度 EXHAUSTED（负责人告知），可用性暂时受限；原角色不自动移交。负责人指定 DeepSeek 仅接手剩余前端审核，不授予 BE 代归档权限，且 DeepSeek 为本 BE 候选设计者，不得担任其独审者。BE 报告后续归档存在资源阻塞风险；如 Codex 尚不可用，须由负责人另行明确指定合规代归档者或明确允许 Gemini 在验证 GitHub 能力后按既定报告/证据路径自行归档。不得据此扩大 BE 审核范围、启动整改/实施、冻结、合并/tag。
- 既有授权、工程包 READY 与独立审核标准保持不变。本次未获取 Gemini 实际报告，不宣称 BE 审核已完成或已启动。若已经生成未同步产物须原样保全并报告 GITHUB_SYNC_PENDING；目前本机状态 UNKNOWN。后续交接不重新打包，仍依 PM-002 §2/§4/§5 执行。

## 2026-12-09 Gemini 离线独审收件及归档阻塞

- 事件 ID：`BE-010-F07-R3-INDEPENDENT-REVIEW-RECEIPT-01`；任务 BE-010-R5-A2-F07-R3。类型：独审交付收件、主控只读初核与同步阻塞，非最终裁决、非授权变更。时间 2026-12-09 Asia/Taipei，具体时分 UNKNOWN。依据：负责人本对话转交 Gemini 原始交付文本（接手声明、独审报告、静态推演及摘要日志）；收到的原始粘贴附件 SHA-256 `4ff33e75c86c397f8720a7796b1fc306a8a4cba0f18682144d1792770c3ad22c`，仅为收到文本字节的摘要，不声称为各原始 Markdown 文件的独立摘要。
- 实际远端核验：dev/be-010 `bdd2ec7650e3ebd0ad5bdd40f66bc01a24c96b0a`、main `e91c378c6051a9a2974a8b537e51598c281bdb0d`、dev/fe-003 `bf7178b370aa565992febf5a2907a772adc6ff23`，52 heads；固定设计候选 `71fd39334a3b7da2ac527095d08a06cd82634ef2` 不变；既定接手声明及正式独审报告尚未出现在专项目录。原离线授权 `371ee2266b071159afca9901c1f4e7d023327ff2` 保留。
- 收件所载审核者：Gemini 4 Neon High，会话 38d9a902-0c06-4fdd-b28a-069f44d5688f；额度 UNKNOWN；报告自述实际平台选型、负责人确认 NONE、未参与候选设计/修改；开始时间 2026-12-09T22:44:28+08:00。设计者 DeepSeek 4.1 Flash 1017 不变；主控 GPT-6.2，仅收件及只读初核。实际平台元数据与本地 ZIP 原件未由主控直接复测。
- 收件所载独审建议 `BE-010_F07_R3_INDEPENDENT_REVIEW_REWORK_REQUIRED`，6 P1、6 P2、2 OBS，F07-R3 生产运行时/实时 GitHub 等 NOT_RUN；为审核者建议，尚非负责人裁决。主控初核固定设计原文确认 showTask 在 restore 前传 showDone=true、realCovered 与 explainAhead 分支相冲、无证据 wall fallback 的 start 与 R4 物理存档时间约束冲突、前台 EVIDENCE_LOST 无明确终态出口、出生标记与 R4 首次锚点建立顺序存在设计兼容缺口、恢复门禁与在线门禁表述混用。精确反例可达性及严重级别、全部 P2、引用行号（如 R4 save-validation.ts 实际 offline.timeline 约束在 129–130 附近而报告引用 125）仍需在原件归档后完整复核，不能将全部缺陷自动定案。
- 同步状态 `GITHUB_SYNC_PENDING`：原唯一获授权代归档人 Codex 额度 EXHAUSTED；负责人尚未批准新的代归档人或 Gemini 自行归档。此事件仅为主控收件及阻塞记录，不代替原始声明/报告/证据归档，未修改或代写审核结论。待负责人明确授权 Gemini 自行在原有路径原样归档并验证远端能力，或指定其他合规代归档者。路径仍为 F07_R3_REVIEW_HANDOFF_DECLARATION.md、F07_R3_INDEPENDENT_REVIEW_REPORT.md、evidence/independent-f07-r3/，及本任务书必要事件引用。原件应保留字节、来源、哈希及 NOT_RUN；若无法核验继续阻断。
- 当前 `REVIEW_DELIVERED_PENDING_ARCHIVE`（收件状态描述），R5-B 未授权、设计未冻结；不启动 F07-R4 返工，不作最终裁决，不修改候选、源码、冻结契约、main 或 tag。待原始交付实际远端核验及主控复核后提交负责人裁决。

## 2026-12-09 Gemini 自行归档授权及 BE-010 F07-R3 独立审核原始产物归档

- 事件 ID：`BE-010-F07-R3-SELF-ARCHIVE-AUTH-AND-DELIVERY-01`；任务 ID：`BE-010-R5-A2-F07-R3`。类型：授权变更（撤销本轮尚未执行的 Codex 唯一代归档安排，改由 Gemini 4 Neon High 担任唯一归档执行者）及本轮独立审核原始交付物同提交归档（依 PM-002 §4.3、§4.4、§5）。
- 时间：`2026-12-09T23:38:59+08:00`（UTC+08:00，负责人授权时间）。授权人：项目负责人。原文依据：“授权 Gemini 4 Neon High 自行完成 BE-010 F07-R3 本轮独立审核原始接手声明、审核报告及必要证据的 GitHub 归档。撤销本轮尚未执行的 Codex 唯一代归档安排，改由 Gemini 担任本轮独立审核交付材料的唯一归档执行者。仅允许写入 dev/be-010 原授权审核报告、接手声明、独立审核证据路径及必要任务事件记录。不得修改原始审核结论、候选设计、生产代码、冻结契约或历史证据。未同步事项除本次已披露的审核交付外为 NONE。不授权 F07-R4 整改、R5-B 实施、设计冻结、合并 main 或创建 tag。”
- 基线与固定父提交核验：归档前实测远端 `dev/be-010` HEAD `8b6f66308024cd92a42c73d39bbfc199bf5bfb78`，`main` HEAD `e91c378c6051a9a2974a8b537e51598c281bdb0d`，固定审核候选 `71fd39334a3b7da2ac527095d08a06cd82634ef2`（未改动），前版 F07-R2 `51d53c94cdf589cf3ca5fa58d13f7c3398c75106`，原离线授权归档 `371ee2266b071159afca9901c1f4e7d023327ff2`（其中 Codex 唯一代归档安排由本事件撤销，其余原审核范围、固定候选与独立性要求保持不变）。
- 角色与会话身份：独立审核者及本轮唯一归档执行者 `Gemini 4 Neon High`（平台选型元数据 `Gemini 4 Neon (High)`，会话 `38d9a902-0c06-4fdd-b28a-069f44d5688f`，额度 `UNKNOWN`，未参与候选设计或修改）；实际设计者 `DeepSeek 4.1 Flash 1017`；项目主控 `GPT-6.2`；原 Codex 代归档安排已撤销。
- 原样归档产物清单（均为 UTF-8 无 BOM / LF，原始审核结论、行号引用与表述未作事后篡改，前次主控收件初核提及的行号差异等复核细节保留原样待主控及负责人复核）：
  - `reports/backend/BE-010-R5/F07_R3_REVIEW_HANDOFF_DECLARATION.md`（`5191` 字节，SHA-256 `f8886f02afd5976cec53ff5e37f585da73ea5a25d0e9217f91f6551bee34b7ca`）
  - `reports/backend/BE-010-R5/F07_R3_INDEPENDENT_REVIEW_REPORT.md`（`56971` 字节，SHA-256 `6970d8504ca586c53ce6ef841f10dc594bc2231450e350ffcc3eb6422df84617`）
  - `reports/backend/BE-010-R5/evidence/independent-f07-r3/INDEPENDENT_DERIVATION_AND_COUNTEREXAMPLES.md`（`13065` 字节，SHA-256 `c23677126c00406a9c656eee35d8520e0ed47f69afc772ee4fa9de3dbca3982d`）
  - `reports/backend/BE-010-R5/evidence/independent-f07-r3/PACKAGE_INTEGRITY_VERIFICATION.txt`（`1209` 字节，SHA-256 `82b6a431a27caa07a640aea904dd3e5a925c71921f1f3c1bcfb118c89e788152`）
  - `reports/backend/BE-010-R5/evidence/independent-f07-r3/SHA256SUMS.txt`（`474` 字节，SHA-256 `8f08f3de2648854cf714929f662647dff9b295d50c2883119118b19f6a8675de`）
- 审核结论与证据边界：独审报告建议 `BE-010_F07_R3_INDEPENDENT_REVIEW_REWORK_REQUIRED`（6 P1 / 6 P2 / 2 OBS），结论依据静态设计推演与固定 R4/BE-009 源码对照（`STATIC_DERIVATION`）；离线资料包字节核验（ZIP SHA-256 匹配、`04_SHA256SUMS.txt` 663/663、`03_SOURCE_MANIFEST.tsv` 639/639）仅证明文件完整性，不代表任何生产运行时测试通过；F07-R3 生产运行时测试、平台/微信 SDK/真机与 24h 性能均保持 `NOT_RUN`。
- 门禁与状态：本提交以固定父 SHA `8b6f66308024cd92a42c73d39bbfc199bf5bfb78` 非强制推送至 `dev/be-010` 并经独立远端读回核验后，解除本轮审核交付的 `GITHUB_SYNC_PENDING`，进入项目主控 **GPT-6.2** 完整复核及项目负责人正式裁决门禁（当前状态描述 `REVIEW_ARCHIVED_AWAITING_RULING`）；未授权 F07-R4 整改、R5-B 实施、设计冻结、合并 `main` 或创建 tag。

## 2026-12-09 F07-R3 独审归档验收与主控复核建议

- 事件 ID：`BE-010-F07-R3-MAIN-CONTROLLER-REVIEW-01`；任务 BE-010-R5-A2-F07-R3。时间 2026-12-09 Asia/Taipei，具体时分 UNKNOWN。角色：项目主控 GPT-6.2（子档位/额度 UNKNOWN）；独审 Gemini 4 Neon High（报告会话 38d9a902-0c06-4fdd-b28a-069f44d5688f，额度 UNKNOWN）；实际设计者 DeepSeek 4.1 Flash 1017。依据：负责人转交 Gemini 原样归档交付报告及远端 SELF-ARCHIVE-AUTH-AND-DELIVERY-01；本事件为主控复核建议，不是负责人最终裁决或新增授权。
- 主控实际远端核验：dev/be-010 `21d582bc6e54f62707de5970d5755b944e5fd48a`，固定父 `8b6f66308024cd92a42c73d39bbfc199bf5bfb78`，main `e91c378c6051a9a2974a8b537e51598c281bdb0d`，52 heads。该提交恰新增五个独审归档文件并纯追加本任务书（15 行、0 删除）；六个实际 Git Blob 与 Gemini 交付清单一致。固定候选 `71fd39334a3b7da2ac527095d08a06cd82634ef2` 至归档 HEAD 的差异仅上述专项归档及任务书；无候选设计或生产代码变化。已核对负责人授权原文，Codex 原代归档安排撤销，Gemini 唯一归档执行已完成。Gemini 报告本地与远端 SHA-256 6/6 MATCH；主控独立读取远端文件、Blob、提交差异、内容和 SHA256SUMS，未在本机复算原始本地文件字节摘要，亦未重跑 ZIP 或运行时测试。本轮独审交付 GITHUB_SYNC_PENDING 解除。
- 独审原报告 `F07_R3_INDEPENDENT_REVIEW_REPORT.md`（Blob fae79e838be05b443145b1843dc8ee7524ef72ed）；声明 `F07_R3_REVIEW_HANDOFF_DECLARATION.md`（Blob b0b7aa9f351ad8d6ced8a3657d1158dbcf7ee723）；反例集 `evidence/independent-f07-r3/INDEPENDENT_DERIVATION_AND_COUNTEREXAMPLES.md`（Blob 7a2666eedbeb5acc1c8753dc9d60694b40b890ee）。保留原建议 BE-010_F07_R3_INDEPENDENT_REVIEW_REWORK_REQUIRED、6 P1 / 6 P2 / 2 OBS，STATIC_DERIVATION 和全部 NOT_RUN。
- 主控设计复核（固定 F07-R3 文档、R4 源码 5d380120cdb4b39801c2265f0858feb801f1a508、BE-009 冻结源码 03c64fc6e1057c9cee8c813450d1b43b447384f4）：REV-01 接受 P1，BACKGROUND §5.5 实际 L263–265 与 L284–290 矛盾，未建档且非零未覆盖的 claim 在 restore 前被当作 showDone，需修复责任接管；不泛化为所有 SHOW。REV-02 接受 P1，L224–235、L266–270 及 realCovered 定义与 ACC-F07-AHEAD-01..03 冲突；坐标偏差、实际覆盖和合法游标超前须分别证明，反例的全部具体可达条件待参考模型验证，不可把所有 C>a 判成错误。REV-03 接受 P1，L250–252、271 要求不推进却以 max(C,wall) 开档；冻结 save-validation.ts L129–130 限定 settledUntil<=cursorMs，冻结 application.ts L909 从当前 cursor 起算。报告引用的 L125 等存在行号偏差，不改变冲突；UNPROVEN 路径的 b 安全阀可达性须证明，不擅自修改冻结规则。
- REV-04 接受 P1，基线 §6.1、§6.4.3、§6.4.5 及 ACC-F07-WATCHDOG-01 在前台缺证、无回调、无 SHOW 时无明确有界终态；不得发无证奖励或用 C 冒充广告钟。REV-05 接受为 P1 设计兼容门禁，R4 application.ts L784–795、L822–833 首次锚点顺序与不可变 bornCursor 设计未收口；对齐自定义端口应保持既有行为、滞后未证明端口仍固定缺证。报告预测回归失败并非本轮实测 RED，需证明新设计的采样、建锚及提交顺序。REV-06 接受 P1 契约门禁，冻结 BE-009 application.ts L958/L986、save-repository.ts L513、CLOCK-R01 明示恢复严格 wall>=H；设计 PF-1a 与 §5.8 不能一律替换为在线容差。保留 R4/BE-009 原路径语义；尚无实现破坏冻结代码的事实。
- REV-07 接受 P2：L251 反复检验不可变旧 sampledWall 与生命周期 §7 时钟恢复后重采冲突，需分离通知证据和重试采样；与 REV-01 联合验收。REV-08 接受 P2：PF-5 严格同线证明与 §6.4.2 允许跨世代差值 <=tol、使用新 L 存在不一致；R4 ad-time.ts L69–79 away 分支在有效可比单调采样下有交叉校验，设计未显式闭合；精确过期反例及实际可达性需验证，不擅自决定新的广告容差策略。REV-09 接受 P2：创建快照必须与 runAdvance、物理提交和 HIDE 竞态有确定顺序，不能任意在 await 后重采或重绑，原报告预测须以模型验收。REV-10 接受 P2：全局 latestShow 与 claim 通知配对缺口、LIFECYCLE §4 #8 未确认提交时的 away 归属需闭合；不强制每次 HIDE 单独生成报告，合法合并规则仍遵冻结设计。REV-11 接受 P2：基线 §9 否则分支笼统延后却同时声明保留 MIGRATION_FAILED，必须区分真正后台延后和前台活跃事务守卫；R4 save-migration.ts L110–111 已核实，非已实际绕过。REV-12 接受 P2 文档/证据闭环任务：自定义端口 initialize 不走正式恢复（R4 application.ts L443–458）、INV-T10 无条件 PROVEN 失当，完整消费者覆盖与设计入口/验收一致性应修订；报告所称精确遗漏数量未独立穷举核实，不据此新增冻结规则。
- 主控建议保留全部 12 个审核 ID 及原等级作为返工追踪项，不降低验收；复核支持退回设计（无需所有预测性运行时反例均实测即可阻止设计冻结）。OBS-01 冗余 COMPLETED 写盘仅非阻塞观察，不自动授权修改；OBS-02 跨重启内存态证据丢失及历史文档编号问题分别保留，涉及持久化协议或业务收益风险的接受与否须负责人独立裁决，当前不得视为已接受。原 R4/A1/A2 证据及生产/真机/SDK/性能 NOT_RUN 保留。
- 主控建议：下一轮若获负责人明确授权，采用 F07-R4 系统性设计收口，按时间坐标/冻结约束、后台责任状态机、广告请求生命周期、契约与验收四模块处理；建议以独立可执行的设计级参考模型在隔离目录证明最小反例、相邻合法对照、事件交错、不变量及状态可达性，不能作为生产实现绿测，不能变更被冻结规则或业务源码。该建议并非已批准设计规则、执行任务书或角色任命。设计执行者及独审者须后续明确授权，考虑 DeepSeek 当前 FE-003 独审，不擅自开始并发新任务。
- 当前状态：`REVIEW_ARCHIVED_AWAITING_OWNER_RULING`（主控建议 REWORK_REQUIRED）；F07-R4 未授权，R5-B 未授权，设计未冻结。下一门禁：负责人正式裁决及另行授权范围，才可归档新任务书/安排设计返工。main、候选、历史独审材料均不修改。FE-003 最新远端为 `b71524c56175843d0cb82f88bc9500a84a029e7a`，仅观察其独立推进，本次不裁决或修改 FE-003。

## 2026-12-10 F07-R3 负责人正式裁决及 F07-R4 任务书编制授权

- 事件 ID：`BE-010-F07-R3-OWNER-RULING-AND-R4-TASK-AUTH-01`；任务 BE-010-R5-A2-F07-R3 / 后续同专项轮次 BE-010-R5-A2-F07-R4。类型：负责人最终裁决、后续设计验证策略批准及限于任务书编制的授权。时间 2026-12-10 Asia/Taipei（主控记录时钟 00:02:28+08:00，原授权具体时分 UNKNOWN）。负责人原文：“接受 BE-010 F07-R3 独立审核报告及项目主控复核建议。正式裁决 BE-010_F07_R3_REWORK_REQUIRED。保留全部 6 项 P1、6 项 P2、2 项 OBS 及所有 NOT_RUN 和历史证据限制。同意下一轮采用系统性设计收口及可执行设计级参考模型的整改策略，要求项目主控制定 F07-R4 正式任务书及验收标准。本次仅授权主控制定任务书，不启动 F07-R4 实际整改，不授权 R5-B 实施、修改冻结契约、设计冻结、合并 main 或创建 tag。FE-003 R3 继续按既有授权完成独立审核。”
- 正式裁决：`BE-010_F07_R3_REWORK_REQUIRED`。固定设计候选 `71fd39334a3b7da2ac527095d08a06cd82634ef2` 不通过、不冻结；独审归档 `21d582bc6e54f62707de5970d5755b944e5fd48a`；主控复核 `84d132983cb69fbeb2d78fc905c6ddaf1c0681a3`。保留 REV-01..12 原级别与证据限制，OBS-01/02 不自动关闭，不默认接受跨进程风险；原所有 NOT_RUN、延期、历史证据缺口保留。独审及主控原件不得改写。
- 归档前实际远端 dev/be-010 `84d132983cb69fbeb2d78fc905c6ddaf1c0681a3`，main `e91c378c6051a9a2974a8b537e51598c281bdb0d`，dev/fe-003 `434b73ad89d1f52b50bfc00b40a07bc16dc3220a`，52 heads；原 R4 源码 `5d380120cdb4b39801c2265f0858feb801f1a508`、BE-009 冻结 `03c64fc6e1057c9cee8c813450d1b43b447384f4`、DESIGN-001 冻结 `b3b1e8d755b4149929449ff717f57409d24d3b72` 不变。
- 本次唯一编制及归档责任人：项目主控 GPT-6.2（具体档位/额度/会话 ID UNKNOWN）；职责仅编制 F07-R4 正式任务书和验收标准，归档于 dev/be-010 同专项现有权威任务书及其引用的轮次任务书 `reports/backend/BE-010-R5/TASK-F07-R4.md`。这是沿用现有 BE-010 R5-A2 持久指针的轮次登记，不新设竞争性任务、分支或 main 指针；动态授权与裁决仍只追加本任务书。新轮次任务书只规定待授权执行范围，不是启动授权。
- 原 R3 设计者 DeepSeek 4.1 Flash 1017 与独审者 Gemini 4 Neon High 的历史角色不改；本轮独审交付归档已完成，R4 设计执行者、独立审核者均 UNASSIGNED，实际模型/额度 UNKNOWN；不得将原角色自动继承为新任命。FE-003 R3 原有审核授权继续有效，本事件不写入或改变其候选、角色、进度或范围。
- 编制要求：系统性设计收口，独立可执行设计级参考模型及可判定验收，覆盖全部 12 项缺陷及相邻合法对照、INV-T01..T14、历史反例、冻结兼容性、事件交错和证据身份；不得把参考模型通过等同于生产运行时通过。编制者不得实施模型、修订候选设计、运行正式整改或修改生产源码/原测试/冻结契约；只允许写本事件与正式轮次任务书及其必要引用。遇到归档冲突/漂移停止并核实。完成编制并远端核验后停止，待负责人另行明确启动授权、实际设计者及随后独审者任命；设计冻结、R5-B 实施、main 合并、tag 均另需授权。
- 状态：R3 正式 REWORK_REQUIRED；F07-R4 `TASK_SPEC_AUTHORIZED_NOT_STARTED`（仅任务书编制授权）；本次裁决/授权同步完成后才进入任务书编制，编制后仍不得执行设计整改。已知本轮 BE 独审交付同步完成；其他会话/本机未同步事项不推定为 NONE，R4 实际接手须按 PM-002 §5 另行核实。

## 2026-12-10 F07-R4 正式任务书编制完成（待启动授权）

- 事件 ID：`BE-010-F07-R4-TASK-SPEC-READY-01`；任务 BE-010-R5-A2-F07-R4。依据 BE-010-F07-R3-OWNER-RULING-AND-R4-TASK-AUTH-01；归档前实际父 SHA `3f7d7303cca54fc1ba44bc54566114eddb160dda`，main `e91c378c6051a9a2974a8b537e51598c281bdb0d`。项目主控 GPT-6.2 完成任务书编制；子档位、会话、额度 UNKNOWN。未实施整改。
- 唯一轮次静态任务书 [TASK-F07-R4.md](TASK-F07-R4.md)，Git Blob `9126df6c7d1eda917505d7632b84fd78082ca33d`，沿用既有 BE-010 专项入口及规范 dev/be-010；动态授权、任命及状态仍在本文件追加。任务书定义 4 模块、12 项缺陷、14 不变量、独立参考模型、事件枚举/负控制、10 项送审门禁和保护范围；具体工程下限、目录与报告名是负责人授权的任务书编制内容，不构成已批准的新产品规则。
- 当前 `BE-010_F07_R4_TASK_SPEC_READY_AWAITING_EXECUTION_AUTHORIZATION`；正式 R3 REWORK_REQUIRED 不变。设计执行者与独审者均 UNASSIGNED；设计整改、模型实现及运行验证 NOT_STARTED/NOT_RUN；R5-B、冻结、main 合并、tag 未授权。待负责人明确接受任务书、指定设计执行者/启动范围、按 §5 核对当次交接并归档，才能执行。未来独审者须另行直接任命。
- 本次只新增静态任务书及本事件，保留全部历史。已知 BE 本次编制同步以远端读回为准；未核实其他执行者本机在途材料，不将其状态推定 NONE。FE-003 R3 继续原授权，不写入该分支。完成后停止。


## 2026-12-10 F07-R4 负责人启动授权、角色任命及交接确认（BE-010-F07-R4-START-AUTH-AND-ROLE-01）

- **事件 ID / 任务**：`BE-010-F07-R4-START-AUTH-AND-ROLE-01`；`BE-010-R5-A2-F07-R4`。事件类型：负责人执行授权、设计执行者任命、主控角色确认、当次交接确认。
- **授权及确认时间**：2026-12-10（Asia/Taipei；精确时分 UNKNOWN）。授权人：项目负责人。负责人本次原文：“确认 F07-R4 从 dev/be-010 @ 4c71cb57fdcb90f370f792612fdaf424dc852ef7 接手，未同步撤销、缩权、角色或授权变更及影响任务的关键决定均为 NONE。按建议指定 DeepSeek 4.1 Flash 1017 为唯一设计执行者，GPT-6.2 担任主控；独立审核者暂不任命，后续由我另行直接授权。授权启动 F07-R4 任务书规定的设计整改和可执行参考模型工作，不授权 R5-B、冻结、合并 main 或创建 tag。”
- **当次交接凭证**：负责人明确确认任务 ID、接手基线、执行模型、角色、范围及已知未同步事项；确认从最后核验远端 `dev/be-010 @ 4c71cb57fdcb90f370f792612fdaf424dc852ef7` 至本次接手不存在尚未归档的撤销、缩权、角色/授权变更或影响本任务的关键决定，已知未同步事项为 `NONE`。确认来源为本次对话负责人直接指令，不以历史记忆或交出者声明代替。
- **接手前远端基线**：`dev/be-010` = `4c71cb57fdcb90f370f792612fdaf424dc852ef7`；`main` = `e91c378c6051a9a2974a8b537e51598c281bdb0d`；`dev/fe-003` = `1df727d46759f5e0427a20c6e6f21c13722fa571`；`docs/pm-002` = `60874b585a9324f0ac11bd87fb6224c41fc8b261`；`docs/pm-003` = `8b60237efc4043feb224d09b599a90641d1ae54d`。本次完整 API 分页核对得到 52 个远端 heads。main 的 `PROJECT_CONTEXT.md` blob `c8869e6a394407baec54a3947d755eb2c1c4dce8`、`AGENTS.md` blob `7df50f6c47bc30f1f20ee1bf48b733ec4b1dc360`；PM-002 治理协议冻结身份与 §2/§3/§4/§5 约束已核对。
- **固定任务与依赖**：静态轮次任务书 `reports/backend/BE-010-R5/TASK-F07-R4.md` Git Blob `9126df6c7d1eda917505d7632b84fd78082ca33d`；本事件归档前动态任务书 Blob `5e5ccbf39d2e70e4885ba1c93df649f70da93720`。固定待整改设计候选（R3）`71fd39334a3b7da2ac527095d08a06cd82634ef2`；R3 原始独立审核归档 `21d582bc6e54f62707de5970d5755b944e5fd48a`；主控复核 `84d132983cb69fbeb2d78fc905c6ddaf1c0681a3`；原 BE-010 R4 参考基线 `1f45ee0294db8131a9160644ef4409f6498b8119`，其生产源码 `5d380120cdb4b39801c2265f0858feb801f1a508`；BE-009 冻结基线 `03c64fc6e1057c9cee8c813450d1b43b447384f4`。不得改变这些固定身份。
- **设计执行者任命（唯一）**：原执行者 `UNASSIGNED` → 新任命 `DeepSeek 4.1 Flash 1017`。任命依据为负责人本次直接指定并接受主控建议；此前 DeepSeek 在 F07-R3 的历史设计角色不自动延续，本事件构成本轮新的独立任命。责任：严格依 `TASK-F07-R4.md` 完成系统性设计整改、独立可执行设计级参考模型/验证器/事件枚举、规定的文档与原始证据，并完成 R4-G01～G10 送审自验。唯一写入范围按任务书 §7/§8：七份指定待审批设计文档及 `reports/backend/BE-010-R5/F07-R4/` 下模型、报告、证据；不得与其他执行者并行写同一文件。指定型号由负责人确认；实际运行会话/路由/平台身份的执行者自述及可核验证据尚待真实接手，当前为 `NOT_STARTED`；会话/实例 ID、额度状态 `UNKNOWN`，不得把任命记作已执行。
- **项目主控任命**：`GPT-6.2` 担任本轮项目主控；本次实际主控模型自述 GPT-6.2，具体思考档位/额度/会话 ID `UNKNOWN`。职责：任务边界与基线管理、执行过程主控、设计预审、缺陷裁决、交付证据核查及送审状态判断；不替代 DeepSeek 进行候选设计/模型实现，不承担独立审核。其本次任务书编制者角色历史保留，不视为永久岗位绑定。
- **独立审核者**：`UNASSIGNED`，本次明确暂不任命。后续必须由项目负责人另行直接指定并授权固定候选、审核范围及执行者；审核者不得实质参与本轮设计/模型实现。F07-R3 的历史独审者身份不自动继承为 R4 任命；GPT-6.2 主控预审、DeepSeek 自测均不得表述为独立审核。
- **授权范围**：启动并执行静态任务书 `TASK-F07-R4.md` 定义的系统性设计整改与可执行设计级参考模型工作，按其 §2～§10 的目标、必验项、交付件和 R4-G01～G10 验收；执行者写入权限严格按 §7/§8。任务固定在既有规范分支 `dev/be-010`，动态事件继续仅追加本文件。先由实际执行会话从归档后的最新远端 HEAD 恢复，按 PM-002 §5 核实本次接手及工作区，再开展任何文件写入。
- **明确禁止**：不授权 R5-B、生产实现/业务代码修改、公共契约/冻结规则修改、原测试断言修改、前端修改、设计冻结、代码冻结、合并 main、创建 tag、BE-011、FE-004 或任何任务书外事项；不授权 GPT-6.2 代替设计执行者实现，不授权任何模型自任独立审核者。
- **角色/模型记录**：本轮设计执行者 DeepSeek 4.1 Flash 1017；主控 GPT-6.2；独立审核者 UNASSIGNED。两模型额度均 `UNKNOWN`；DeepSeek 实际运行身份、路由、会话及接手时额度须由执行者在实际会话中声明/核验，未核验前不得伪报。角色按本轮任命生效，不形成永久模型岗位。
- **完成/未完成**：已完成：远端恢复、任务书及冻结依赖核对、PM-002 §5 负责人当次交接确认、F07-R4 启动授权与角色任命。未完成：本轮设计整改、参考模型实现/执行、模型验证、原始证据、R4-G01～G10 自验、候选提交及独立审核。设计/模型实现和运行验证此前均 `NOT_STARTED/NOT_RUN`；当前主控通过 GitHub 连接器只读检查，未检查任何本地工作区/未提交文件，工作区状态 `NOT_RUN`，实际执行者必须在其工作区自行核验。
- **交接基线与下一门禁**：负责人本次确认绑定的接手基线为 `4c71cb57fdcb90f370f792612fdaf424dc852ef7`。本事件归档将产生新的远端 HEAD；实际设计执行会话必须从提交后独立读回的最新 `dev/be-010` HEAD 恢复任务文件及静态任务书，声明实际模型/路由/额度/会话并核验本地工作区。该新会话的 PM-002 §5 接手确认须绑定实际最新 HEAD；在该接手声明及必要确认完成并远端归档前，状态保持 `EXECUTION_AUTHORIZED_HANDOFF_PENDING`，不得开始设计写入。
- **独立性影响**：本轮新任命 DeepSeek 为设计执行者，因此其不得担任本候选独立审核者；GPT-6.2 的主控预审不构成独立审核。后续独审资源须由负责人直接任命，保持审核者与本候选设计/模型实现的实质独立。
- **状态及停止条件**：R3 最终状态仍为 `BE-010_F07_R3_REWORK_REQUIRED`，原 6 项 P1、6 项 P2、2 项 OBS、全部 NOT_RUN、历史证据缺口与延期原样保留。F07-R4 当前状态 `BE-010_F07_R4_EXECUTION_AUTHORIZED_HANDOFF_PENDING`（授权已归档；待实际设计执行者按新远端 HEAD 完成接手门禁）。若发现授权撤销/缩权、远端漂移、任务书或固定基线身份变化、文件所有权冲突、工作区有未解释改动、必要证据缺失或 GitHub 同步失败，停止受影响动作并按 PM-002 记录；同步失败标记 `GITHUB_SYNC_PENDING`。仅在满足 R4-G01～G10 后才可报告 `BE-010_F07_R4_DESIGN_READY_FOR_REVIEW`，不等于独审通过或冻结。
- **归档边界**：本次只追加本事件至 `TASK-A2-REVIEW-REWORK.md`；不修改 `TASK-F07-R4.md`、PROGRESS、候选设计、生产源码、测试、契约、配置、main 或其他分支。单父正常提交，预期父 SHA 为 `4c71cb57fdcb90f370f792612fdaf424dc852ef7`；提交后独立读回核验事件内容、Blob、提交及远端 HEAD。归档权限不扩大为其他实施/冻结/合并权限。

## 2026-12-10 F07-R4 主控送审前核查阻塞（非完整独审）

- 事件 ID：`BE-010-F07-R4-MAIN-CONTROLLER-PREFLIGHT-BLOCK-01`；任务 BE-010-R5-A2-F07-R4；主控 GPT-6.2；时间 2026-12-10 Asia/Taipei（具体时分 UNKNOWN）。依据负责人要求开始主控复核及逐步明确执行者、任务、提示词、交付和实际进度。后续按可见任务交接推进，不声称后台执行；本事件不修改冻结 PM-002 协议。
- 固定设计候选及归档前 dev/be-010 实际 HEAD `70aff75ba9e3b9db8bec4b63e8944c9ca7a4f8fe`，main `e91c378c6051a9a2974a8b537e51598c281bdb0d`，dev/fe-003 `1df727d46759f5e0427a20c6e6f21c13722fa571`。设计者 DeepSeek 4.1 Flash 1017（负责人确认选型，宿主 QoderCN，自述/会话/额度 UNKNOWN）；独审 UNASSIGNED。接手声明及候选实际远端存在，设计者自验 READY 作为原始历史保留。
- 已确认送审证据问题 PC-01（G05/G10 证据不一致）：F07-R4/MODEL_VERIFICATION_REPORT.md 环境记载 Node v24.22.1，实际归档 evidence/environment.json 与 model-verification.log 为 v24.20.0。须核对真实运行环境及证据来源，不能只改数值掩盖差异。
- PC-02（G07 阻塞覆盖证据）：TASK-F07-R4.md §5.4/L107/L109 要求重复及四次 HIDE/SHOW 交错和关键必验组合；enumerator.ts L182 判定仅 hides+shows>=4，证据两组 deepSample 为 TICK×2+HIDE×4，无 SHOW。maxExternalDepth=6 是外部事件深度，maxSteps=6 本身不是违规，不据此判源码与日志不同版；节点预算耗尽已披露，不必穷尽无意义笛卡尔积，但必验路径必须证明。现有深样本不足以验收四次实际交错。须独立计数真实翻转/配对、保存六外部事件及 IO 障碍可达轨迹、按必验矩阵补足或 BLOCKED。
- PC-03（G07 待证明的去重/覆盖门禁）：enumerator.ts L67–83 stateKey 省略 restore.snapWall/snapMono/basis/showVersion、offline.settledUntil/deadline、请求锚点、claim 样本等；L157–159 仅比较 external，不记录总微步骤预算、crash/migrate 历史限制。需证明等价或修正并给能区分后续行为的对照；未实测存在可达漏检，不直接宣称生产缺陷。事件域 L45–63 主要同步推进，需提供 §5.4 其他种子、时钟边界、失败/不确定物理提交、冷启动、新世代等必验轨迹的明确映射。
- PC-04（G06/G04 待补证明）：invariants.ts L103–107 INV-T08 仅同状态比较 receipt/pendingReceipt.mapping，不能单独证明跨转换同时改写的映射保持不变；L137–139 INV-T14 检查 MIGRATED 与 FROZEN/MIGRATION_FAILED 同时出现，不直接检查实际迁移前态活动广告、未消费 claim/offline 等门控；negative-controls.ts L159–165、L198 等负/正探针只覆盖狭义条件。须用独立前后态判定器及有效负控制验证原不变量语义，区分模型抽象限制。现有6个 mutation 的检出日志保留，不推翻全部已有效测试。
- 主控裁决建议：`BE-010_F07_R4_REWORK_REQUIRED`（送审前门禁 G07 未获充分证明；G05/G06/G10 需补证；非负责人正式最终裁决，非完整缺陷等级裁定）。其他门禁未完成全面主控复核，不能宣称 G01..10 全 PASS，未独立复跑模型或重算全清单，运行验证 NOT_RUN。保留原 12 REV、14 INV、2 OBS、全部历史证据及 NOT_RUN。参考模型结果不是运行时结果。
- 下一步建议：由原设计者 DeepSeek 完成上述四项定点补证/必要模型修订，严格遵守原 TASK-F07-R4.md 及文件白名单，不扩大到生产代码；由负责人确认恢复执行、固定接手基线及未同步事项，主控另行归档启动/接手后方可写入。当前设计者已停止，未新增执行授权，不任命独审。主控本次只核查并追加本记录；不修改候选、模型、历史材料、main、冻结或 tag。当前状态 `PRE_REVIEW_BLOCKED_AWAITING_OWNER_REWORK_CONFIRMATION`。

## 2026-12-10 F07-R4 PC-01～PC-04 定点整改恢复授权（BE-010-F07-R4-PC01-04-TARGETED-REWORK-AUTH-01）

- **事件/任务/性质**：`BE-010-F07-R4-PC01-04-TARGETED-REWORK-AUTH-01`；`BE-010-R5-A2-F07-R4`。类型：负责人明确授权恢复 F07-R4 送审前定点补证整改、设计执行角色确认及受限任务交接；不是新轮次任务书，不是独立审核任命、最终裁决、冻结或生产实施授权。
- **负责人授权依据**：2026-12-10（Asia/Taipei，精确时分 UNKNOWN），授权人项目负责人。负责人在主控提出“由 DeepSeek 4.1 Flash 1017 完成 PC-01～PC-04 四项定点补证/必要模型修订，严格遵守原 TASK-F07-R4.md 和文件白名单，不扩大到生产代码；需先完成恢复执行授权及当次交接门禁”的直接上下文中回复原文：**“确认授权”**。本事件按该紧邻上下文解释为批准下列明确、有限的整改范围，不扩大为原 F07-R4 全新实施或任何其他任务。
- **本次远端基线**：归档前实际 `dev/be-010` = `16ee500776452fc7082ac6d8c2d458736746f7df`；`main` = `e91c378c6051a9a2974a8b537e51598c281bdb0d`；`dev/fe-003` = `1df727d46759f5e0427a20c6e6f21c13722fa571`；`docs/pm-002` = `60874b585a9324f0ac11bd87fb6224c41fc8b261`；`docs/pm-003` = `8b60237efc4043feb224d09b599a90641d1ae54d`；远端 heads 共 52。main 根 `PROJECT_CONTEXT.md` Blob `c8869e6a394407baec54a3947d755eb2c1c4dce8`、`AGENTS.md` Blob `7df50f6c47bc30f1f20ee1bf48b733ec4b1dc360`；PM-002 冻结治理协议 Blob `f21c65aba54f8b405b6f7fd2e969926d7bdee226`。已按 main 唯一入口及 AGENTS 导航读取，并核对 PM-002 §5。
- **固定候选及基线关系**：待整改的原 F07-R4 候选固定为 `70aff75ba9e3b9db8bec4b63e8944c9ca7a4f8fe`，不得改写或替换其历史身份；主控预审阻塞记录提交 `16ee500776452fc7082ac6d8c2d458736746f7df`，其中记录 PC-01～PC-04。当前工作从 `dev/be-010 @ 16ee500776452fc7082ac6d8c2d458736746f7df` 向前产生新的定点整改提交；新候选必须明确声明其父链包含固定候选 `70aff75...` 和主控阻塞记录，不得将新候选冒充原候选。静态验收任务书 `reports/backend/BE-010-R5/TASK-F07-R4.md` Blob `9126df6c7d1eda917505d7632b84fd78082ca33d` 不变。
- **设计执行者（唯一）**：本轮指定 `DeepSeek 4.1 Flash 1017`，从此前已任命的 F07-R4 设计执行角色延续；本事件将其工作状态从主控预审阻塞停止转为待重新接手。选择原因：PC-01～PC-04 均直接针对其 F07-R4 设计交付中的参考模型、验证器、枚举器与证据；其负责解释/修正本候选，不得审核自身修改。实际宿主/会话代理此前报告为 QoderCN（Qoder Desktop，Windows/Git Bash），但本轮模型真实路由/自述、会话 ID、额度状态均 `UNKNOWN`；不得把宿主名称等同模型身份。执行会话必须在接手时如实声明。
- **项目主控**：`GPT-6.2`；责任为核对范围、归档授权、主控复核及送审门禁裁决；不替代 DeepSeek 修改模型或生成整改证据，不担任本候选独立审核者。模型额度/思考档位/会话 ID `UNKNOWN`。
- **独立审核者**：`UNASSIGNED`。负责人尚未直接任命 F07-R4 定点整改后候选的独立审核者；本次不任命、不预留为既定人选。DeepSeek 不得审核自己的修改；GPT-6.2 主控预审不等于独立审核。后续审核者须由负责人另行直接指定及授权。
- **允许执行的具体范围（仅 PC-01～PC-04）**：
  1. **PC-01 环境/证据身份**：真实复跑参考模型，以执行 shell 实测 Node 版本为准，记录 `node --version`、精确命令、UTC/本地时间、退出码、源码/模型文件 Git Blob 身份；解释宿主版本与 shell 版本差异。重建本轮新证据，不覆盖/改写旧证据，不得只编辑报告版本号伪装一致。
  2. **PC-02 生命周期交错覆盖**：修正深样本选择/覆盖判定，区分重复 HIDE/SHOW 通知与真实可见性翻转；实际产生并保存至少包含 `HIDE1→SHOW1→HIDE2→SHOW2` 的真实交错，连同至少两个其他外部事件达到任务书 §5.4 的不少于六个外部事件深度；显式展开关键 enqueue/dequeue/IO/confirm/receipt 等内部微步骤与障碍窗口，restore 不得原子化。为 formal/custom 等必要种子给出逐事件轨迹及断言结果；预算不足必须 BLOCKED，不得降低覆盖门槛。
  3. **PC-03 枚举去重/剪枝可靠性**：审计 `stateKey`、节点步数/剩余预算、crash/migrate 一次性额度及事件历史约束；对 restore 快照、offline deadline/settledUntil、请求出生锚点、receipt/pendingReceipt、通知/claim、物理事务阶段等所有可能影响未来延拓或断言的字段，补全键或提供可复核的保守等价性证明。输出去重前后可区分状态对照、剪枝理由、必验场景映射及资源/不可达统计。不得因状态键弱化而静默丢失合法延拓。
  4. **PC-04 独立不变量 oracle**：检查 INV-T01～T14 全部断言是否独立、强度充分；特别为 INV-T08 从原始独立坐标/receipt 样本重算映射并检出 receipt 与 pendingReceipt 同时被错误双写，为 INV-T14 检查迁移前态活动广告、未消费 claim/offline、队列/restore/事务责任门控；增加相应有效负控制，保留原 MUT-01～06 并提供真实拒绝证据。预期不得由被测转换函数反向生成；不得以错误状态注入冒充合法路径。
  5. 重新执行全部参考模型测试、全部 INV-T01～14 正向/违例探针、全部负控制、原 REV-01～12 与合法对照回归，重新生成本轮原始证据及摘要，按 TASK-F07-R4.md §5.4、§8、§9 重新自验 R4-G01～G10。明确区分模型 PASS、历史证据、实际生产运行时 `NOT_RUN`。
- **文件写入白名单/唯一责任**：严格沿用 `TASK-F07-R4.md` §7/§8：七份指定待审批设计文档（`R5_B_DESIGN_BASELINE.md`、`PROPOSED_TIME_MODEL.md`、`TIME_COORDINATE_PROOF.md`、`BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md`、`LIFECYCLE_TRANSITION_DESIGN.md`、`INVARIANT_VERIFICATION_MATRIX.md`、`IMPLEMENTATION_ACCEPTANCE_PLAN.md`）及 `reports/backend/BE-010-R5/F07-R4/` 内的模型、报告、新证据。优先仅修改完成 PC-01～PC-04 所必需的白名单文件；如认为必须扩大到其他文件，先停止并向主控/负责人提出，不得自行扩大。动态授权台账 `TASK-A2-REVIEW-REWORK.md` 由 GPT-6.2 作为唯一事件归档者维护；DeepSeek 不得修改本文件。不得并行覆盖他人文件。
- **明确禁止事项**：生产源码/业务实现、`packages/contracts/` 公共契约、冻结规则、原测试断言、根配置/锁文件、前端、其他任务文件、历史审核原件/历史证据、main、其他分支均不得修改；不得实施 R5-B、BE-011、FE-004；不得设计/代码冻结、合并 main、创建 tag；不得更改 R4 任务书验收下限、不得将有界枚举宣称完备、不得将模型通过宣称生产运行时通过。
- **验收与完成条件**：PC-01～PC-04 每项均须有真实根因、实现/证明、正向/负向对照、可重跑命令、退出码、逐事件轨迹/摘要及源文件 Blob 身份；§5.4 所有指定可达种子/事件/时间边界/微步骤障碍窗口均有实际轨迹或明确 BLOCKED；INV-T01～14 独立 oracle 与正/违例探针完整；旧六项 mutation 与新增负控制实际拒绝；REV-01～12 无回归；全套模型测试 exit 0；R4-G01～G10 逐项重验。任何必要路径未覆盖、oracle 弱化、合法反例失败、证据来源不一致或预算不足，不得报告 READY，按实际状态 BLOCKED/REWORK_REQUIRED。
- **固定授权边界/后续授权**：本次只恢复 PC-01～PC-04 的 F07-R4 设计级定点补证整改；不代表 F07-R4 全部内容重新开放任意设计，也不改变任何冻结产品规则。独立审核者任命、设计冻结、R5-B 生产实施、代码冻结、合并 main、创建 tag、BE-011、FE-004 均须负责人分别另行授权。
- **PM-002 §5 接手门禁（尚待完成）**：负责人本次原文仅为“确认授权”，明确授权范围如上；它没有逐字确认从当前最新 `dev/be-010 @ 16ee500776452fc7082ac6d8c2d458736746f7df` 至实际执行接手时不存在未同步撤销/缩权/角色授权变更及影响任务的关键决定，也没有声明该新 SHA 下已知未同步事项为 `NONE`。因此本事件只归档授权，不伪造当次接手确认。执行者当前工作区 clean/ahead/behind/stash 情况来自此前只读预核报告（其报告为 clean、HEAD 与 16ee500776452fc7082ac6d8c2d458736746f7df 一致），本主控未独立访问其本地工作区，当前工作区状态 `NOT_RUN`。负责人必须针对归档后最新远端 HEAD 另行确认 NONE；随后 DeepSeek 会话核对最新 HEAD、固定候选、任务书、文件所有权及本地工作区，并声明实际模型/宿主/额度/会话后，主控追加正式接手事件。该确认和事件完成前保持 `AUTHORIZED_HANDOFF_PENDING`，不得开始任何文件写入/模型运行/证据生成。
- **完成/未完成与停止条件**：已完成：负责人 PC-01～PC-04 定点整改授权；主控核对 main/AGENTS、PM-002 §5、任务书、固定候选和当前远端 refs。未完成：负责人针对最新 SHA 的 NONE 确认、DeepSeek 新接手声明/本地工作区复核、PC-01～PC-04 实际整改、模型复跑、新证据、G01～G10 重新自验、主控复核及后续独立审核。发现远端漂移、撤销/缩权、文件所有权冲突、工作区未提交材料、证据不足或授权范围不清时停止；GitHub 写入/读回失败标记 `GITHUB_SYNC_PENDING`。当前状态 `BE-010_F07_R4_PC01_04_AUTHORIZED_HANDOFF_PENDING`。
- **归档动作边界**：本事件只纯追加至本文件；预期父提交 `16ee500776452fc7082ac6d8c2d458736746f7df`，单父正常提交、非 force；不修改固定候选、任务书、PROGRESS、生产代码、测试、契约、配置、main 或其他分支。提交后须独立远端读回验证本事件内容、文件 Blob、父链和实际远端 HEAD。归档权限不扩大为实施、独审、冻结或合并权限。

## 2026-12-10 F07-R4 PC-01～PC-04 主控接手确认（BE-010-F07-R4-PC01-04-MASTER-HANDOFF-ACCEPTED-01）

- **任务/状态**：`BE-010-R5-A2-F07-R4`；事件 `BE-010-F07-R4-PC01-04-MASTER-HANDOFF-ACCEPTED-01`。状态更新为 `BE-010_F07_R4_PC01_04_MASTER_HANDOFF_ACCEPTED_LOCAL_FAST_FORWARD_PENDING`。本事件关闭负责人确认门禁并接受 DeepSeek 的只读接手核验报告；不表示 PC-01～PC-04 已开始或完成。
- **负责人 §5 当次确认（明确证据）**：在主控明确询问“请确认：从上述最新 SHA 到本次 DeepSeek 接手，没有未同步的撤销、缩权、角色或授权变更及影响任务的关键决定，未同步事项为 NONE”后，项目负责人于 2026-12-10（Asia/Taipei，精确时分 UNKNOWN）直接回复原文 **“确认”**。该回复明确绑定当时最新 `dev/be-010 @ 14c1a3df7552993c84b59dbfd76b2e607ef0fd5f`，视为负责人确认：从该 SHA 至本次接手，没有未同步撤销、缩权、角色/授权变更或影响本任务的关键决定，未同步事项 `NONE`。此前 DeepSeek 报告将其列为缺失，是因为报告形成时未纳入随后收到的负责人确认；现已由本事件纠正。
- **授权依据**：负责人此前已明确“确认授权”，主控已将其有限解释归档为 `BE-010-F07-R4-PC01-04-TARGETED-REWORK-AUTH-01`（本文件前一事件）。允许唯一设计执行者 DeepSeek 4.1 Flash 1017 仅对 PC-01～PC-04 执行 F07-R4 设计级定点补证/必要模型修订，严格遵守静态任务书 `TASK-F07-R4.md` 的文件白名单与验收标准。禁止生产源码、公共契约、原测试断言、冻结规则、历史证据、前端、R5-B、设计冻结、main 合并、tag、BE-011、FE-004。
- **当次远端基线**：`dev/be-010` 当前 HEAD `14c1a3df7552993c84b59dbfd76b2e607ef0fd5f`；固定原始候选 `70aff75ba9e3b9db8bec4b63e8944c9ca7a4f8fe` 为其祖先。主控预审归档及授权事件均在该基线历史中。静态任务书 Blob `9126df6c7d1eda917505d7632b84fd78082ca33d`。main 当前 HEAD `e91c378c6051a9a2974a8b537e51598c281bdb0d`，本事件不改变 main。
- **角色/模型**：唯一设计整改执行者为 `DeepSeek 4.1 Flash 1017`（由负责人确认的执行模型任命延续）；宿主/代理由执行者报告为 QoderCN / Qoder Desktop / Windows 10 / Git Bash；真实路由自述、会话 ID、额度均 `UNKNOWN`，不得推测。项目主控 `GPT-6.2` 负责治理归档及后续主控复核。独立审核者 `UNASSIGNED`，必须由负责人另行直接任命。模型角色不因本事件永久绑定其他任务。
- **DeepSeek 只读预核报告核验**：执行者报告本地路径 `E:\\idle-fishing-backend`，分支 `dev/be-010`，本地 HEAD `16ee500776452fc7082ac6d8c2d458736746f7df`；`origin/dev/be-010` 为本事件基线 `14c1a3df7552993c84b59dbfd76b2e607ef0fd5f`，本地落后 1 提交（该提交仅追加本授权事件）；工作区 clean，staged/unstaged/untracked 均 0，stash 0，无 merge/rebase/cherry-pick/bisect/am 状态。固定候选存在且为远端基线祖先；任务书、七份设计文档及 28 个 F07-R4 专项文件归属核验通过；报告称受保护路径零差异。以上本地事实由执行者报告提供，主控未直接连接该本地工作区，故标记 `EXECUTOR_REPORTED`，不伪称主控独立实测。
- **剩余本地门禁**：执行者必须在开始任何写入/模型运行前，先核实本地工作区仍 clean 且仍为 `16ee500...`、behind exactly 1；然后只允许对 `origin/dev/be-010` 执行 fast-forward-only 同步到本事件基线 `14c1a3df7552993c84b59dbfd76b2e607ef0fd5f`，禁止 reset、rebase、force、覆盖或丢弃材料。同步后复核本地 HEAD 与远端完全一致、工作区 clean、无 stash/未完成操作，并生成新的本轮 PC-01～PC-04 接手声明，记录本地与远端完整 SHA、文件所有权、模型/宿主/额度/会话披露及未同步事项 `NONE`。若发现额外提交、工作区变化、ahead、冲突或非预期差异，立即停止并向主控报告，不得自动处理。
- **执行门禁**：本事件完成后，负责人远端 §5 确认门禁已满足，主控接受只读接手报告。执行者完成上述唯一允许的 fast-forward 与新接手声明后，可在既有授权内开始 PC-01～PC-04 整改，无需再次申请这四项整改授权。接手声明必须放在 `reports/backend/BE-010-R5/F07-R4/` 白名单目录内新文件，不得改写历史接手声明或本动态任务书；本动态任务书仍由 GPT-6.2 唯一维护。
- **未完成事项**：PC-01～PC-04 实际整改 `NOT_STARTED`；参考模型复跑 `NOT_RUN`；新证据未生成；REV-01～12 回归、INV-T01～14、负控制及 R4-G01～G10 重新自验 `PENDING`；主控后续复核未完成；独立审核者未任命；生产运行时、平台、真机、SDK、24h 验证仍按原任务书 `NOT_RUN`。本事件不降低或覆盖原有 6 P1、6 P2、2 OBS、历史证据限制或生产验证缺口。
- **停止条件**：发现远端 HEAD 漂移、负责人授权撤销/缩权、工作区非 clean、额外本地提交、文件所有权冲突、必验路径无法覆盖、oracle/证据不足、资源预算耗尽、生产/冻结路径受到影响时立即停止并标记 BLOCKED/REWORK_REQUIRED；不得宣称设计 READY。任何 GitHub 写入/读回失败标记 `GITHUB_SYNC_PENDING`。
- **归档边界**：本事件仅纯追加本文件，预期父提交 `14c1a3df7552993c84b59dbfd76b2e607ef0fd5f`，单父正常提交；不改其他文件、候选、静态任务书、设计文档、代码、测试、配置、main 或其他分支。归档后独立远端读回验证文件 Blob、事件内容、父链及实际分支 HEAD。

## 2026-12-10 F07-R4 本地快进目标补充（BE-010-F07-R4-PC01-04-HANDOFF-SYNC-TARGET-CORRECTION-01）

- 本记录是对上一事件中“本地落后 1 提交”及“快进至授权事件基线”的时间边界补充，不撤销、不改写历史。前一只读报告形成时，远端为 `14c1a3d...`，本地 `16ee500...` 确实 behind 1；随后 GPT-6.2 又在 `dev/be-010` 追加并核验了主控接手事件提交 `46e76e7806764ae75a3522b88d429e7c90ac79a5`。
- 因此执行者下一次接手时的**当前预期最新远端目标**为 `dev/be-010 @ 46e76e7806764ae75a3522b88d429e7c90ac79a5`；若本地仍为 `16ee500776452fc7082ac6d8c2d458736746f7df`，预期 behind 为 **2**，分别为授权事件 `14c1a3d...` 和主控接手事件 `46e76e7...`，ahead 为 0。不得将“behind 1”当作当前值。
- 执行者须重新 fetch 并实测当前远端 HEAD；只有本地仍 clean、无 stash/未完成操作、ahead=0，且唯有这两个预期治理提交可快进时，才允许 `git merge --ff-only origin/dev/be-010`（或等价严格 fast-forward-only 操作）到**届时实际最新远端 HEAD**。若远端再前进，应先停止并向主控报告，不得自行假设新增提交安全。禁止 reset/rebase/force/覆盖。
- 快进后再次核验本地 HEAD=实际 origin/dev/be-010、工作区 clean、无 stash/未完成 Git 操作；随后在 F07-R4 专项目录新增本轮接手声明，记录实际最新 SHA 和模型/宿主披露。只有完成上述检查和声明后，才可依既有 PC-01～PC-04 授权开始整改。
- 本补充只追加动态任务书；不修改候选、任务书验收标准、代码或其他文件。若远端核验/推送失败，标记 `GITHUB_SYNC_PENDING` 并停止。

## 2026-12-10 F07-R4 最终接手同步基线澄清（BE-010-F07-R4-FINAL-HANDOFF-SYNC-BASELINE-01）

- 前一补充记录中的同步目标 `46e76e7...` 随后又追加了同步目标澄清提交 `dda3fcdb52aa69df8af09f4e4fcbd69fc9809fe4`，因此不再将前一记录中的 behind=2 作为当前值。本事件为最终操作指引，优先级高于前述本地同步数量描述。
- DeepSeek 最近一次只读报告所述本地 HEAD 为 `16ee500776452fc7082ac6d8c2d458736746f7df`。从该 SHA 至本事件父提交 `dda3fcdb52aa69df8af09f4e4fcbd69fc9809fe4` 的已知远端治理提交为：`14c1a3df...`（定点整改授权）、`46e76e78...`（主控接手确认）、`dda3fcdb...`（同步目标澄清）；本事件自身再追加一条最终同步指引。因此若本地仍停留在 `16ee500...` 且无其他变化，本事件提交后将落后 4 个提交。该数量仅为报告基线下的预期，不替代实时核验。
- **唯一有效操作要求**：执行者不得依赖任何旧报告中的 behind 数字或旧同步目标。接手时必须重新 fetch，读取当时 `origin/dev/be-010` 的实际完整 HEAD；确认本地 clean、无 stash、无未完成 Git 操作、ahead=0，并用 `git log --oneline --decorate HEAD..origin/dev/be-010` 检查全部待快进提交。只有所有待快进提交均为本任务相关的治理追加记录且无其他变化时，才可使用 `git merge --ff-only origin/dev/be-010`。若存在未知提交、非预期文件、ahead、工作区变更或任何冲突，停止报告，不得同步或覆盖。
- 快进后要求本地 HEAD 与刚刚实测的 `origin/dev/be-010` 完全相同、工作区 clean、stash=0、无未完成 Git 操作；在 `reports/backend/BE-010-R5/F07-R4/` 新建本轮 PC-01～PC-04 接手声明，记录该**实际最终 SHA**、父链、文件所有权、模型/宿主/额度/会话披露和未同步事项 `NONE`。之后可在已归档授权范围内开始整改。
- 本事件仅追加动态任务书，不修改其他文件。此后不再为同一同步目标反复追加记录；如远端在执行者 fetch 后再次变化，按上段规则停止并报告。

## 2026-12-10 F07-R4 PC-01～PC-04 主控复核裁决（BE-010-F07-R4-PC01-04-MASTER-REVIEW-REWORK-01）

- **任务/事件/性质**：`BE-010-R5-A2-F07-R4`；事件 `BE-010-F07-R4-PC01-04-MASTER-REVIEW-REWORK-01`。类型：整改候选主控复核、Gate 裁决及状态更新；不是独立审核、负责人 FINAL_PASS、设计冻结或 R5-B 授权。
- **主控与执行角色**：主控复核者 GPT-6.2；本轮整改执行者仍为负责人此前指定的 DeepSeek 4.1 Flash 1017（QoderCN/Qoder Desktop 宿主；真实路由、会话 ID、额度 UNKNOWN）。独立审核者 `UNASSIGNED`，本事件不任命。
- **固定候选与远端基线**：交付候选 `f61fcd72823d2a1fc83dc2a9cd5b954a7e74be4e`，直接父 `7198d86a9f303a11deb2e60385100cf7f0f4d5f8`；复核前实际 `dev/be-010` HEAD 与候选一致。固定原始 F07-R4 候选 `70aff75ba9e3b9db8bec4b63e8944c9ca7a4f8fe` 仍为祖先。main `e91c378c6051a9a2974a8b537e51598c281bdb0d` 未变。
- **主控复核报告**：`reports/backend/BE-010-R5/F07-R4/PC01_04_MASTER_REVIEW_REPORT.md`。报告逐项记录远端身份、证据、PC-01～PC-04、MR-P1-01、MR-P2-01～05、R4-G01～G10、保留事项及下一步。
- **交付核验**：27 files、+14,142/-164，变更均在 F07-R4 专项目录；原始证据 SHA256 清单 11/11 MATCH；固定候选祖先关系成立；main 未改。该交付核验不等于语义审核 PASS。
- **主控发现**：MR-P1-01：IL-01/REW-01 最终报告区间大于 OFFLINE_REPORT ledger 覆盖，根因是后续 SHOW 未更新已锁定的 offline.target；这是离线结算语义 P1。MR-P2-01：stateKey 未纳入路径覆盖自动机状态。MR-P2-02：DP-09/10 节点预算键差异为手工记录而非实际 Node key 可执行断言。MR-P2-03：§5.4 跨业务日/GOLD 未建模却将 G07 自评 PASS。MR-P2-04：STATE_TRANSITION_SPEC 未同步 REW-01，OPEN_DECISIONS 未同步 OBS-03/OBS-REW-01。MR-P2-05：缺少 completedAt 首次置位但无前态 pendingReceipt 的专门负控制。
- **PC 裁决**：PC-01 CLOSED；PC-02 真实交错覆盖子项 CLOSED（但路径语义另有 MR-P1-01）；PC-03 PARTIAL/REWORK_REQUIRED；PC-04 PARTIAL。不得把报告的 9/9 mutation、18/18 probes、14/14 positives 或模型命令 exit 0 扩大解释为上述语义问题已关闭。
- **Gate 裁决**：G01 PASS；G02 REWORK_REQUIRED；G03 PASS（未发现冻结契约改动，OBS 保留）；G04 REWORK_REQUIRED；G05 REWORK_REQUIRED；G06 PARTIAL；G07 BLOCKED；G08 PASS（生产测试仍 NOT_RUN）；G09 REWORK_REQUIRED；G10 PASS。
- **当前正式任务状态**：`BE-010_F07_R4_REWORK_REQUIRED`。不报告 `DESIGN_READY_FOR_REVIEW`，不报告独立审核 PASS 或 FINAL_PASS。F07-R3 原裁决及其 6 P1/6 P2/2 OBS、历史证据限制保持。
- **保留项**：OBS-01/02/03/REW-01；`MODEL_PARTIAL`（GOLD 跨业务日）；R5-B、direct/provider 真实入口、微信 SDK、真机、24h 性能、平台数据清除均 `NOT_RUN`。独立审核者仍 `UNASSIGNED`。
- **授权边界**：建议 DeepSeek 在原 PC-01～PC-04 定点整改授权及白名单内修复模型、验证器、报告/矩阵/状态规范/未决清单与新证据；不得修改生产代码、冻结契约、原测试断言、前端或历史证据。R5-B、设计冻结、代码冻结、main 合并、tag、BE-011、FE-004 仍未授权。
- **下一门禁**：本事件使 `dev/be-010` HEAD 前进。下一次 DeepSeek 接手前，负责人须按 PM-002 §5 针对本事件提交后的实际最新 SHA 确认无未同步撤销、缩权、角色/授权变更及影响任务的关键决定（无则 NONE）；执行者重新核验本地工作区和远端基线后方可继续。未完成该确认前只读。
- **停止声明**：本次仅主控复核与归档；未修改模型/测试/生产/契约/冻结规则/历史证据；未启动独立审核、R5-B、冻结、main 合并或 tag。归档失败/读回不一致须标记 `GITHUB_SYNC_PENDING` 并停止。

## 2026-12-10 F07-R4 MR-P1/P2 交付收件与跨会话恢复记录（BE-010-F07-R4-MR-P1P2-DELIVERY-RECEIPT-01）

- 任务 BE-010-R5-A2-F07-R4；项目主控 GPT-6.2（档位/会话/额度 UNKNOWN）；记录日期 2026-12-10 Asia/Taipei，精确时分 UNKNOWN。负责人要求到家后核查 DeepSeek 是否推送，并准备新对话继续。此事件仅收件、补录已发生确认及交接索引，不是主控语义复核通过、独审或新增执行授权。
- 负责人此前针对 `dev/be-010 @ a8b9f7e247c1df460677dc495709ac2d7467ac7d` 的当次交接确认：主控明确询问从该 SHA 至下一次 DeepSeek 接手是否没有未同步撤销、缩权、角色/授权变更及影响任务的关键决定、未同步事项 NONE；负责人原文回复“确认”。该确认在交付前已于聊天发生，但本主控未在执行前完成动态台账远端归档；现如实补录历史，不倒签、不宣称此前归档门禁已及时完成，不追溯授予新增权限。执行者实际接手声明 `F07-R4/PC01_04_MR_REWORK_HANDOFF_DECLARATION.md`（Blob fb549959796ed78136bbe77ecafafc5e4ea63deb，声明时间 2026-12-10T16:16:26+08:00）记载负责人直接下达任务、基线 a8b9f7e、NONE、ff-only、本地 clean；本地事实为 EXECUTOR_REPORTED，主控未访问 E:。本次归档时独立核实上述声明存在、历史授权及主控报告范围一致。新会话须保留此前归档时序偏差，按 PM-002 裁决其影响，不得默认为违规执行已被追溯治愈。
- 实际远端收件：dev/be-010 `0ddc4faef9d007a72a7d943acf788b874ed232f4`；其父 `614c51e4d97a68e8380852888a01bf37f34ec8b9` 为整改交付提交（2026-12-10 17:34:50 +08:00，父 a8b9f7e）；HEAD 为三份被 *.log ignore 排除的原始日志补档（17:35:55 +08:00），不改模型。主控实际 compare 从 a8b9f7e 到 HEAD ahead 2、behind 0、36 个文件，均限原授权 F07-R4 目录和四份允许的设计文档；未改生产代码/静态或动态任务书/前端/main。原 70aff75、f61fcd7 候选保留。main `e91c378c6051a9a2974a8b537e51598c281bdb0d`、dev/fe-003 `1df727d46759f5e0427a20c6e6f21c13722fa571`，52 heads。
- 实际读取交付报告 `F07-R4/PC01_04_REWORK_REPORT.md`（Blob b0d56bc4f3874403b1c5e0b1fbee81f9f0863d09，§10 最新轮次）、`F07-R4/MODEL_VERIFICATION_MATRIX.md`（3dc84d8735e589c94523d70491bcf0b64bc504ea）、`F07-R4/OPEN_DECISIONS_AND_LIMITS.md`（0bf8d3de1b571f9823da9c9758c51615cd7e6f53）、`F07-R4/evidence/rework-mr-p1p2/SHA256SUMS.txt`（8ee1517b7356beef140da9d2c82ea4fbcc708a17，11 条）、run-commands.txt 与 model-tests.log。执行者自报 MR-P1-01 及 MR-P2-01..05 修订、23/23 场景、10/10 mutation、26/26 探针、14/14 正向、2/2 合法对照、29/29 边界、15/15 去重对照、9/9 Node tests、三命令 exit 0；BFS/DFS 有界且 nodeLimitHit=true。实际日志存在且与摘要口径相符；主控本次未逐字节复算 11 项摘要/源码 Blob、未独立复跑模型、未完成缺陷语义核查，不宣称全部门禁 PASS。
- 保留 OBS-01/02/03/OBS-REW-01；冷启动风险与墙钟容差待负责人裁决，REW-01 结算延续为待审候选；真实经济公式及其余配额组 MODEL_PARTIAL、原 await/物理事务等模型限制，全部 R5-B runtime/平台/真机/SDK/24h 等 NOT_RUN 保留。新报告的历史章节与最新 §10 分开，不把旧自评当新结论。执行者 DeepSeek 4.1 Flash 1017（负责人指定；QoderCN 宿主，实际路由/会话/额度 UNKNOWN）；独立审核者 UNASSIGNED。主控状态为 `MR_P1P2_REWORK_DELIVERED_AWAITING_MASTER_REVIEW`（收件状态，前次 REWORK_REQUIRED 尚未被通过裁决替代）。
- 新对话恢复：从实际远端 main PROJECT_CONTEXT.md、AGENTS、治理/任务指针进入本文件及 TASK-F07-R4.md；固定本轮候选 `0ddc4faef9d007a72a7d943acf788b874ed232f4`，归档 HEAD 另行实时核实。先只读恢复、按 PM-002 §5 取得当次负责人交接确认再开展依赖工作。主控重点独立验证 MR-P1-01 ledger 覆盖（含原冻结 deadline/allowance/损失与中断合并语义）、MR-P2-01..05、全部 G01..10、原始清单/源码身份、实际覆盖与去重证明、oracle 独立性及归档时序偏差。按实际能力给出执行者、任务、完整可复制提示词、交付物、停止条件和真实进度，不声称后台工作。无需离线包；家庭工作区实际状态未知，若需本地测试由具备权限模型按独立授权准备，不覆盖旧材料。未获得独审任命、设计冻结、R5-B、main 合并、tag、FE-004 等授权。本事件只追加本文件，其他内容零改，正常单父条件更新，远端读回核验。


## 2026-12-10 F07-R4 MR-P1/P2 新会话主控接手（BE-010-F07-R4-MR-P1P2-MASTER-HANDOFF-01）

- 任务 BE-010-R5-A2-F07-R4；日期 2026-12-10 Asia/Taipei（精确时分 UNKNOWN）；前序 BE-010-F07-R4-MR-P1P2-DELIVERY-RECEIPT-01。原主控 GPT-6.2 → 本新会话 GPT-6.2，职责延续，仅主控复核和专项归档，非独审。模型自述与负责人当次确认一致；具体平台子档位、实例 ID、额度 UNKNOWN。DeepSeek 4.1 Flash 1017 为本轮原设计整改执行者，实际路由/额度 UNKNOWN；独审 UNASSIGNED，关系不变。
- 负责人本次明确原文：“确认本次 BE-010-R5-A2-F07-R4 接手基线为 dev/be-010 @ 777d145bd022ebfb2d835b391b487b010ce53c2f，固定审核候选为 0ddc4faef9d007a72a7d943acf788b874ed232f4。确认实际主控模型 GPT-6.2，从最后核验至本次接手无未同步撤销、缩权、角色或授权变更及影响本任务的关键决定，未同步事项为 NONE。现有主控复核授权仍有效，允许在原动态任务书追加本次接手记录并核验远端，继续既有范围内的主控复核。不授权新整改、独立审核任命、R5-B、FE-004、冻结、合并 main 或创建 tag。”
- 实际接手前重新枚举 52 heads；main e91c378c6051a9a2974a8b537e51598c281bdb0d，dev/be-010 777d145bd022ebfb2d835b391b487b010ce53c2f，dev/fe-003 1df727d46759f5e0427a20c6e6f21c13722fa571，dev/be-009 f152de61fd5a4adeba14991e5dc3489d92eb0105。固定审核候选 0ddc4faef9d007a72a7d943acf788b874ed232f4，整改 614c51e4d97a68e8380852888a01bf37f34ec8b9；BE-009 冻结代码 03c64fc6e1057c9cee8c813450d1b43b447384f4，R4 基线 1f45ee0294db8131a9160644ef4409f6498b8119 / 源码 5d380120cdb4b39801c2265f0858feb801f1a508。固定候选后仅本台账治理追加，不移动审核对象。
- 已完成只读核验：a8b9f7e→614c51e 33文件，614c51e→0ddc4fa 3日志，0ddc4fa→777d145 仅本台账新增9行；原候选范围内未见生产、契约、配置、原测试、前端差异；新证据清单原始字节 SHA256 11/11 MATCH，source-identity Git Blob 26/26 MATCH。执行者测试结果仍属其证据，主控独立复跑 NOT_RUN；家庭 Windows 工作区 NOT_RUN。保留原 R3 6 P1/6 P2、INV-T01..14、R4-G01..10，OBS-01/02/03/OBS-REW-01、MODEL_PARTIAL、NOT_RUN 及历史证据限制。
- 前次确认的归档时序偏差按收件事件原样保留，不追溯治愈；在 G01 单独评价。当前任务状态 MR_P1P2_REWORK_DELIVERED_AWAITING_MASTER_REVIEW，既有 REWORK_REQUIRED 裁决未被替代。本次接手已获负责人确认 NONE；接手事件远端读回成功后才开展正式主控复核。不得将本记录解释为新的整改授权、独审任命或通过裁决。
- 余项：逐项审 MR-P1-01 / MR-P2-01..05、原 REV/INV、冻结兼容性、R4-G01..10；必要本地隔离执行另行安排，保护材料，不冒充已复跑。主控仅在已授权范围内追加本权威任务书及必要复核记录；禁止更改候选、生产、测试、公共契约、配置、冻结规则、历史证据、前端、其他分支、main、tag；不启动新整改、独审、R5-B、BE-011、FE-004。发现远端漂移/撤销/缩权/权限不符或同步失败停止相应动作，标 GITHUB_SYNC_PENDING。
- 本事件唯一归档文件为本动态任务书，固定父 777d145bd022ebfb2d835b391b487b010ce53c2f，单父正常提交、expected_sha 条件非 force 更新 dev/be-010，保留历史前缀。提交后重新读取远端 ref、父链、实际 diff 和文件内容；实际归档 SHA 由外部读回证明，不自引用。


## 2026-12-10 F07-R4 MR-P1/P2 主控第二次复核裁决（BE-010-F07-R4-MR-P1P2-MASTER-REVIEW-02）

### 身份、范围和证据

- 任务 BE-010-R5-A2-F07-R4；前序 BE-010-F07-R4-MR-P1P2-MASTER-HANDOFF-01。2026-12-10 Asia/Taipei，精确时分 UNKNOWN；主控 GPT-6.2，具体档位/额度/实例 UNKNOWN；设计整改执行者 DeepSeek 4.1 Flash 1017（原指定，真实路由/额度 UNKNOWN）；独审 UNASSIGNED。负责人当次确认已归档 b54f84fe751d8eb615b0e4446578c543e60b0345，单父非 force、原前缀一致、仅本文件新增11行，52 heads 实际读回，main e91c378c6051a9a2974a8b537e51598c281bdb0d、dev/fe-003 1df727d46759f5e0427a20c6e6f21c13722fa571 均未变。本事件只作原授权内主控裁决及记录，不授权新的整改或独审。
- 固定审核候选 0ddc4faef9d007a72a7d943acf788b874ed232f4；设计整改提交 614c51e4d97a68e8380852888a01bf37f34ec8b9；前次裁决 a8b9f7e247c1df460677dc495709ac2d7467ac7d；冻结 BE-009 03c64fc6e1057c9cee8c813450d1b43b447384f4；BE-010 R4 源码 5d380120cdb4b39801c2265f0858feb801f1a508。主控已比对原始证据 SHA256 11/11、源码/设计 Git Blob 26/26、36文件候选变更白名单。读取最新报告 §10、静态任务书及 G01..10、原 F07-R3 独审、当前模型相关源码、冻结相关源码和原始场景/枚举/负控制/去重证据。证据分类 REMOTE_BYTE_IDENTITY_CHECK / ARCHIVED_MODEL_EVIDENCE / STATIC_DERIVATION；未在 Node 运行完整候选/冻结测试，未实测家庭工作区，生产、SDK、真机、24h 均 NOT_RUN。不宣称完成原12缺陷/14 INV 的全量独立逐项复验；已存在决定性阻塞，足以作不通过裁决，剩余检验须后续补齐。

### 阻塞发现（本次主控编号 MR2）

1. **MR2-P1-01 / MR-P1-01 未关闭：持久化 target 锁不可变冲突。** 固定候选 F07-R4/model/src/r4-model.ts:389–425 的 LOCK、ADV_OFFLINE 都允许同一会话将已锁定 target 向上改值；R5_B_DESIGN_BASELINE.md §7、STATE_TRANSITION_SPEC.md §4.4 也明确采用该语义。BE-009 冻结 packages/game-application/src/save-validation.ts:518–524，BE-010 R4 同文件:520–526 均要求 (a.target === undefined || a.target === b.target)，并冻结 id、startedAt、allowanceMs、deadline、extensionMs。BE-009 application.ts:1014–1027 仅在 target 未设置时持久化锁；engine/advance.ts:14–32 要求 settledUntil === min(cursorMs,deadline)，不能推进到已锁 target 以外。执行者真实 REW-01 轨迹（scenario-traces.json）与 scenarios.ts:651–696：同一会话 startedAt=2000、deadline=3602000，第一次 LOCK=2700，OFFLINE 至2700，WORLD 至2900，HIDE 使 FINAL 保留原会话，SHOW2 后 LOCK=6200，OFFLINE 至6200。冻结锁比较 2700===6200 为 false，而候选单调比较为 true。不是 deadline 内就合法。即使将目标改称内存视界，也必须证明实际物理 target、settledUntil、acc、世界推进及提交符合冻结约束，不能仅改命名。engine-common.ts:9–19 仅更新 cursor/ledger/highWater，没有模拟真实 settledUntil 或 acc.fishingMs/pausedMs/lostMs；冻结 save-validation.ts:126–134 另要求 accumulator 与已结算时间、超 deadline 损失一致。保持冻结协议、不重复经济、不漏结算与报告所有权的设计尚未证明。不得未经负责人批准改冻结校验、存档格式、原测试或 allowance；不自动选择变更产品语义。若不可兼容，列出约束冲突及可选方案交负责人裁决。反例为执行者原始轨迹+冻结源码静态推导，不冒充运行真实保存。
2. **MR2-P1-02 / MR-P2-03 未关闭：NEWGEN 错误继承旧档经济资格和报告。** 固定 R4 application.ts:645–671 只允许确认 DELETED 后 startNewGame，createGameRecord:561–601 创建新 epoch 并调用 initializeState；game-core/src/engine/state.ts:43–89 明确新档 reports={}、usedByDay={}、quotaDay=businessDay(at)、nextSeq/nextObjectSeq='1'。同一存档配额高水位与跨新存档隔离不能混同。模型 r4-model.ts:692–719 的 DELETE/NEWGEN 没清 reports、quota 等，且 NEWGEN 不要求删除前置；boundary.ts:241–261 BND-13a 把同日新档仍 AD_LIMIT 写成预期，GEN-01 的 scenarios.ts:606–628 明确要求旧报告在新 epoch 仍 adClaimed=true；已归档 GEN-01 final epoch=2 仍含 seed:gold:gen01。BEGIN_AD:566–574 仅按 reportId 查找，未限制旧 epoch；从 REW-01 未领报告终态经 DELETE→NEWGEN 后再用旧 reportId 的合法新档流程，在模型中旧报告仍可被查到（静态推导，未执行新增轨迹）。这是模型隔离语义与冻结实现冲突，不是生产已发生缺陷；不能以防重复领旧报告为由继承旧档数据。须区分同档恢复/同档换时钟世代与真实删档新开局；正式配额跨删档若要另设规则须负责人单独决定，不在本轮擅改。
3. **MR2-P1-03 / MR-P2-03 未关闭：报告 ID 与会话 ID 不唯一，GOLD 一次性键失效。** 原始 scenario-traces.json LC-10B final 含两个 report.id=1:report:1，区间分别[1100,1500]、[1500,6000]，nextSeq=1，invariantViolations=[]。模型 engine-common.ts:51–60 使用广告 nextSeq 建 offline.id 未递增，r4-model.ts:451–455 用当前 nextSeq 生成 report.id；两次离线间无广告即可碰撞，且会话期间有广告时报告 ID 也可能偏离会话身份。冻结 BE-009 application.ts:909–919 使用独立 nextObjectSeq 并递增；1044–1055 从 session.id 派生 report.id；save-validation.ts:136–149 要求 ID 与 session 一一对应。候选数组 find(reportId) 只能定位首个重复 ID，不能正确独立领取第二份报告。实际归档数据已显示碰撞，不需要把模型绿测误作冻结语义正确。要求后续使用独立身份序列/会话派生报告键，逐报告独立领取、重复领取、跨世代、同会话中断续算与恢复对照；不改生产协议。
4. **MR2-P2-01 / INV-T10 覆盖 oracle 不充分。** invariants.ts:60–84 先检查区间平铺，后仅检查存在某个 OFFLINE_REPORT 段 e.to>=min(latestShowWall,deadline)。以 REW-01 [2000,6400]、required=6000 构造平铺 [2000,6000] WORLD_ONLY、[6000,6200] OFFLINE_REPORT、[6200,6400] WORLD_ONLY：其 endpoint 子谓词为 true，但 SHOW2 前的隐藏段完全没有 OFFLINE_REPORT。此次独立计算已核对上述子谓词，非全模型执行。另在 ledger 缺失/截断时 :66 直接跳过报告校验。oracle 必须依据真实 HIDE/SHOW 与已确认锁、各段实际结算/丢失/尾部模式、会话身份推导；端点存在性与总区间平铺不能替代覆盖或冻结锁检查。历史已披露截断继续保留，必要证据不可得时不得判 PASS。

### 原 MR 整改逐项复核

| 原项 | 本次结论 | 依据 |
| --- | --- | --- |
| MR-P1-01 | REWORK_REQUIRED | MR2-P1-01；MR2-P2-01，模型目标扩展冲突 |
| MR-P2-01 | STATIC_CONFIRMED / FULL_RERUN_PENDING | enumerator.ts:88–115 真正将 external/flipSeq/nonFlipExt 入键，isDeepEligible:205–207 及 DP-12..14 原证据可定位；人工构造键对只证明函数差异，不证明所有可达轨迹或整个 G07 |
| MR-P2-02 | STATIC_CONFIRMED / FULL_RERUN_PENDING | dedup-proof.ts:240–283 调用实际 stateKeyV1/V2、budgetAllows、candidates，DP-09/10 不再手写结论，原始 JSON 对照匹配；未独立运行 |
| MR-P2-03 | REWORK_REQUIRED | 同日/跨日发起日、GOLD 窗口及不占配额的设计方向和 BND-09..12 证据存在；MR2-P1-02/03，BND-13/GEN-01 错误预期；真实经济/其余组配额仍 MODEL_PARTIAL |
| MR-P2-04 | PARTIAL | REW-01 待审及 OBS-03/OBS-REW-01 已入清单，但权威文件和 G03 自评仍把冲突候选当成兼容设计，须处理 MR2-P1-01/02/03；未决规则不得自动接受 |
| MR-P2-05 | STATIC_CONFIRMED / FULL_RERUN_PENDING（限定原负控制） | invariants.ts:140–146、192–205 增加 PROVEN、首次置位与前态 pendingReceipt/mapping 关联，原始 PRB-T01b/c 检出且两个合法终态未误拒；不扩展为全部 oracle 通过。仍需验证消费确实清除及 receipt.result=COMPLETED 等相邻条件 |

### R4-G01～G10 当前主控门禁矩阵

| Gate | 当前裁决 | 证据范围 |
| --- | --- | --- |
| G01 | PARTIAL / GOVERNANCE_DEVIATION_RETAINED | 本次接手已按 §5 归档，文件白名单与固定 SHA 成立；上一轮事前确认未及时远端登记，不追溯治愈，待负责人明确处理 |
| G02 | REWORK_REQUIRED | 4项本次发现；原12项矩阵仅执行者自评，不宣称全部独立关闭 |
| G03 | DESIGN_BLOCKED | MR2-P1-01/02/03 直接违反冻结源码约束，候选不能作为兼容实施基线 |
| G04 | REWORK_REQUIRED | 中断续算、真实报告身份和新档隔离未闭环 |
| G05 | REWORK_REQUIRED | 已归档绿测建立在与冻结冲突的模型语义/预期上；独立全量复跑 NOT_RUN |
| G06 | REWORK_REQUIRED | INV-T10 缺少冻结锁/充分覆盖，LC-10B 重复报告 ID 未检出；14 INV 全量独立复验尚未完成 |
| G07 | BLOCKED | G03/G05 前置不成立；§5.4 跨新档/真实资格边界错误；三组原枚举 formal 400001/depth7/steps7、custom 150005/depth6/steps6、DFS 150001/depth8/steps24 均 nodeLimitHit=true，0 invariantFailures 为原 oracle 范围，不能认证全部组合 |
| G08 | PARTIAL / HISTORICAL_EVIDENCE_RETAINED | 前次证据与生产受保护路径未被本次改动；原历史测试和 BE-009 246/R4 140 回归要求保留，未重新核验全部历史摘要/运行生产套件 |
| G09 | REWORK_REQUIRED | REW-01 及新档经济语义与冻结冲突；保留所有 OBS/未决事项，不能据同步文档视为已通过 |
| G10 | PASS（本轮固定候选交付身份与新证据） | 11/11 SHA256 原始字节、26/26 Git Blob、36 文件范围及候选后仅治理追加；本次裁决提交后另作远端读回。G10 不覆盖 G01 历史时序偏差或 G05 语义有效性 |

- **主控裁决 BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED（冻结兼容性）**；MR_P1P2_REWORK_DELIVERED_AWAITING_MASTER_REVIEW 的交付待审阶段得到本次不通过裁决，原 REWORK_REQUIRED 继续有效，不宣称设计 READY、独审 PASS、负责人 FINAL_PASS 或冻结。MR2 新发现为 3 P1、1 P2，属本次设计级审核问题；未宣称完整缺陷穷举。OBS-01/02/03/OBS-REW-01、MODEL_PARTIAL（真实经济、其余配额组、await 竞态、三槽事务）、原12缺陷/14 INV、历史证据限制与全部生产/平台/真机/SDK/24h/数据清除 NOT_RUN 原样保留。
- **下一门禁/建议（非授权）**：不直接将上述冲突再交实现者盲目补丁。建议负责人先授权单独的冻结兼容性定点设计分析，固定 0ddc4fa 候选及冻结依赖，先论证真实不可变锁、报告身份、累计器及中断结算所有权是否可在现有协议内兼容；若不能，列出最小方案、玩家收益影响、存档兼容/独审影响供负责人裁决，不改规则。另将新档隔离、报告 ID 与 oracle 作为必验设计问题，后续完整复核/独立复跑及独审任命须按门禁。Codex 家庭只读预核可由负责人安排；家庭工作区及隔离复跑仍 NOT_RUN。未授权任何新整改、独审角色、R5-B、BE-011、FE-004、设计/代码冻结、main 合并、tag。当前主控停止依赖后续阶段，待负责人确认下一步，不把建议当执行授权。
- 归档：本事件完整复核记录及裁决仅追加本动态任务书，目标 dev/be-010，预期父 b54f84fe751d8eb615b0e4446578c543e60b0345，正常单父、条件非 force、保留历史，不改其他文件。已知未同步事项 NONE（当次确认范围；新事件需远端核验后才成立）。提交后实际远端及事件读回失败标 GITHUB_SYNC_PENDING；不自引用本提交 SHA。


## 2026-12-10 冻结协议兼容性专项设计分析授权（BE-010-F07-R4-FROZEN-COMPAT-ANALYSIS-AUTH-01）

- 任务 BE-010-R5-A2-F07-R4，前序 BE-010-F07-R4-MR-P1P2-MASTER-REVIEW-02；项目负责人当次原文：“接受本轮主控 REWORK_REQUIRED / DESIGN_BLOCKED 裁决，保留 MR2-P1-01～03、MR2-P2-01 及全部历史观察、证据限制和未完成事项。授权 GPT-6.2 在现有 BE-010 F07-R4 范围内开展冻结协议兼容性专项设计分析，优先保持 BE-009 冻结规则，论证离线锁、恢复中断、累计器、报告身份及新存档世代隔离，并制定后续整改方案和验收标准。允许专项设计分析及必要治理归档，不授权修改生产源码、冻结协议、公共契约或原测试，不启动 DeepSeek 新整改、独立审核、R5-B、FE-004、冻结、合并 main 或创建 tag。” 日期 2026-12-10 Asia/Taipei，精确时分 UNKNOWN。
- 同一连续会话 GPT-6.2 为主控及本次唯一分析/归档执行者，具体档位、额度、实例 UNKNOWN；原 DeepSeek 4.1 Flash 1017 设计执行者身份仅历史延续，不启动新整改；独审 UNASSIGNED。分析原因：先解冻结契约与候选结算语义的冲突，防止再以错误模型自证。无新增其他角色，无独立审核关系改变。
- 当次实际远端 52 heads，main e91c378c6051a9a2974a8b537e51598c281bdb0d，dev/be-010 36d2657a9ebf044d30872f5f5f905f7668826a3f，dev/fe-003 1df727d46759f5e0427a20c6e6f21c13722fa571，dev/be-009 f152de61fd5a4adeba14991e5dc3489d92eb0105；固定候选 0ddc4faef9d007a72a7d943acf788b874ed232f4，BE-009 冻结代码 03c64fc6e1057c9cee8c813450d1b43b447384f4，BE-010 R4 源码 5d380120cdb4b39801c2265f0858feb801f1a508。承接已归档当次接手 b54f84fe751d8eb615b0e4446578c543e60b0345 及裁决 36d2657a9ebf044d30872f5f5f905f7668826a3f；未切换会话/模型，本次明确授权，不推测未知离线事件。历史时序偏差保留，负责人接受不通过裁决不等于追溯治愈。
- 权限：只读冻结规则/源码/测试/候选证据，静态推导方案及反例、提出后续任务书与验收标准（建议稿，不授权执行），在本动态任务书追加授权、分析结果及必要状态；不改变固定设计候选或正式规则，不启动 Codex 本地执行、DeepSeek 整改、独审、R5-B、BE-011、FE-004，不改生产/契约/配置/原测试/历史证据、main 或其他分支，不冻结、不合并、不打 tag。若现有冻结规则不能同时满足所需收益语义，列出冲突及替代方案，等待负责人决策，不自行批准例外。任何后续实施、模型整改、独审任命、冻结或合并均须独立授权。
- 验收：逐条对照真实不可变 target/会话身份/deadline/allowance/settledUntil/acc/lostMs/报告及新世代初始化，给出可证或不可证的中断状态及最小反例；区分现行冻结语义、候选新语义、待裁决选项，给出可执行验收矩阵与停止条件。原 MR2 四项、原12缺陷/14 INV/G01..10、所有 OBS、MODEL_PARTIAL、NOT_RUN、历史证据缺口保持。家庭工作区、真实生产执行与完整模型复跑仍 NOT_RUN；不得将静态分析当作通过。状态 BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED；专项分析 AUTHORIZED_PENDING_ARCHIVE，归档读回成功后开展。
- 归档仅本文件追加，固定父 36d2657a9ebf044d30872f5f5f905f7668826a3f，单父条件非 force 更新 dev/be-010；核验原前缀、实际 diff、父链、远端 HEAD，异常停止并标 GITHUB_SYNC_PENDING。分析完成后归档结果并停止待负责人决策。


## 2026-12-10 冻结协议兼容性专项分析结果及待裁决方案（BE-010-F07-R4-FROZEN-COMPAT-ANALYSIS-RESULT-01）

- 前序 BE-010-F07-R4-FROZEN-COMPAT-ANALYSIS-AUTH-01，授权归档 d26ae9b8cff0a23e2d839d92cc845b94f50aba0b 已实际远端读回；负责人接受上一轮 REWORK_REQUIRED/DESIGN_BLOCKED，未授权新整改。分析者 GPT-6.2（具体档位/额度/实例 UNKNOWN），同一会话，独审 UNASSIGNED，DeepSeek 原历史角色不变；日期 2026-12-10 Asia/Taipei，精确时分 UNKNOWN。固定候选 0ddc4faef9d007a72a7d943acf788b874ed232f4，冻结 BE-009 03c64fc6e1057c9cee8c813450d1b43b447384f4、R4 源码 5d380120cdb4b39801c2265f0858feb801f1a508；main e91c378c6051a9a2974a8b537e51598c281bdb0d，FE 1df727d46759f5e0427a20c6e6f21c13722fa571，52 heads。仅静态设计分析/原文与原始证据读取，不冒充生产/模型复跑，不修改冻结规则、候选或业务。家庭工作区 NOT_RUN。

### FC-01 结算锁与经济语义（确认现有冻结约束，不作新产品决策）

- BE-009 冻结 docs/interfaces/19-平台适配存档广告与版本接口.md:22,79–87 明确：首次 SHOW 锁目标，补算中 HIDE/SHOW 原会话不重开，未确实恢复在线不增加额度，目标锁定至完成仅推进世界不发钓鱼收益。docs/baseline-v0.2/03-挂机与结算规则.md:15–21,43 规定会话锁定额度、超额无收益、世界推进、同初始状态/随机/配置/时间线一致；06-经济成长与商业化.md:31,46–47,53–59 规定永久升级仅下次生效、广告额度及每会话 GOLD 口径。决定性原冻结 tests/backend/be-009/application.test.ts:93–125 LIFE-T01/T03：第一次 SHOW=起点+6000ms，结算中 HIDE；第二次 SHOW=起点+15000ms，原测试明确断言一份报告、acc.pausedMs=6000、endedAt=起点+15000。故不变 target 是正确行为，不能将第二段全部 OFFLINE_REPORT 当作必然正确；此前主控 MR-P1-01 的“扩展至最新 SHOW”整改要求偏离冻结规则，主控如实纠正，不将责任全归设计执行者，不抹去历史裁决。MR2-P1-01 和 MR2-P2-01 保留，直到真正兼容整改获审。原 MUT-10 反例语义不能继续作候选正确性的判据；保留历史原件，后续新负控制应检测任意已确认 target 改值以及跳过未完成的锁内结算。
- 物理关系：S=startedAt、A=allowanceMs、D=S+A、P=settledUntil、C=cursor、T=首次锁 target；锁前 P=S，锁后 S≤P≤T≤D 且 P≤C；同会话已确认 T 不得修改/清除，A/D/extensionMs/身份固定。save-validation.ts:126–149,518–524（BE009）及 R4:520–526；真实 engine/advance.ts:14–32,35–52,75–125：仅 OFFLINE 结算推进 P，累计 fishingMs+pausedMs=P-S；lostMs=max(0,C-D)（尚有会话时），T 至 D 的 WORLD_ONLY 恢复耗时既不是离线收益也不是超额度损失。真实 OFFLINE 调用还要求 P=min(C,D)，所以 C>T 且 P=T 时绝不再调用 OFFLINE（R4 application.ts:1538–1559 已跳过 cursor≥target 的阶段）。不能通过重新分类 ledger、重置 cursor、扩大 allowance、改名 target、先发收益后写盘或修改冻结校验绕过。P<T 时只从真实已确认检查点至 T，不能先 WORLD_ONLY 越过 T；确认/不确定恢复后以可信持久快照为准。
- REW-01 静态数值对照（沿原轨迹坐标，不冒充实际新运行）：S=2000,T=2700,D=3602000；首段 OFFLINE[2000,2700]，WORLD[2700,2900]，HIDE2=3000，SHOW2=6000，原轨迹恢复终点 C=6400。推荐冻结方向：保留 T=2700、P=2700，WORLD[2900,6400]，单份报告[2000,6400]，fishingMs+pausedMs=700，lostMs=0，恢复非收益3700ms，绝不新发额度。旧候选把结算时长记为4000ms，额外3300ms与冻结测试冲突。实际实现锁采样以原有效 SHOW 任务入口/恢复时间来源及冻结校验为准，不能把示例2700作为新固定采样规则。收益/鱼获/XP/累计器必须真实引擎计算，不承诺仅靠 ledger 推导金额。

### FC-02 最终报告 IO 边界（未决，必须区分提交与有效在线）

- R4 application.ts:1418–1518：先锁/补算/世界推进，检查 foreground，再构造 final 删除 offline、生成不可变报告，await commitCandidate(final)，再 concludeAds/upgradeConfig，最后依据 foreground 运行态。冻结 docs/interfaces/19:79–87 要求确认后公开、未恢复在线不重开会话；原候选 BACKGROUND_INTERVAL_OWNERSHIP_MATRIX §5.4 / LIFECYCLE §4 #8–9 在 final 已确认但未 RUNNING 时开新会话，原 F07_R3_INDEPENDENT_REVIEW_REPORT.md:121,239 曾将其视为 IND-B1 方向，不能因此当作冻结规则。该冲突此前未充分分离。必须覆盖三种结果：HIDE 在 final 提交前，保留原会话，停止后续工作；HIDE 在提交中，未确认不能提前认定报告存在或开启新额度，确知失败仍按旧快照，不确定冻结等真实 recover；若报告确认且 HIDE 已发生，不能回滚报告或恢复已删除 session，且尚无真正在线边界不能擅自分配下一份额度。
- 方案 A（推荐待负责人裁决）：保持一次性 T 和已有收益规则；报告尚未提交时保留原会话；final 已确认但未有效 RUNNING 时，在同进程以显式临时 RECOVERY_TAIL 责任（持久报告ID/endedAt、已确认 C、通知版本/配对、当前是否有未消费 claim、确认状态）管理后续无个人收益的 WORLD_ONLY 推进，不回写已确认报告、不建新 offline、不消耗或发放下一次额度，不丢弃真实时间；下一次可见恢复先完成世界推进、已登记广告仲裁/旧配置门控及持久确认，再建立有效在线边界/公开 RUNNING；其后真实 HIDE 才能按冻结 openOffline 建新会话。真实 world-only 引擎在无 offline 时可调用（advance.ts:14–17,42–52,81–120），但尾部接管、广告/迁移顺序、时钟恢复、旧报告不可变与错误/不确定出口需本地真实证据验证。RECOVERY_TAIL 是提议的内存责任，不是假装还存在原物理 offline；是对“final 不可逆而尚未 RUNNING”的解释方案，非已批准设计，保留 OBS-REW-01。
- A 的已知限制：若 final 已确认、尚未有效 RUNNING 就进程死亡，存档可与“已有效 RUNNING 但无后续写入而崩溃”的场景完全相同。两者均只有已确认报告和 offline=undefined，同一可信 C；当前无持久化恢复尾标记，冷启动按冻结接口19:85 和 R4 application.ts:1439–1444 synthesize 新会话。无法仅凭同一存档区分两条历史，不能同时保证跨重启绝不新增额度与正常前台崩溃离线补算；已有 OBS-02 冷启动限制不能默认为已接受。本轮不改协议、不声称严格跨重启闭环。需要负责人明确是否接受在原冻结合成规则下该冷启动风险，并明确同进程尾部解释；如不接受则设计继续阻塞。方案 B：另行立项设计持久恢复阶段/边界标记及迁移、三槽验证和重审，才可能跨重启区分；涉及冻结存档契约，当前禁止。方案 C：将 final 确认或提交前的候选点定义成新会话有效边界，即使未实际 RUNNING 也允许新额度，可能诱发恢复反复切后台重复额度、改变冻结产品语义，且需处理 commit 不确定；不推荐、不授权。若要求第二段隐藏继续发钓鱼收益（扩 T 或等价分段）同样需要另行规则/协议变更，不能作为当前修复。

### FC-03 报告身份、存档隔离与 oracle 约束（现行冻结规则）

- MR2-P1-03：按 BE009 application.ts:909–919,1044–1055 / R4:1346–1355,1492–1504 以同 epoch 的 nextObjectSeq 分配 session.id=epoch:offline:n，原子递增，报告 id=epoch:report:n 从 session.id 派生；绝不复用广告 nextSeq，禁止已确认报告被覆盖或重复出具。同一会话重复 SHOW/中断/恢复只产生一个报告；相邻真正新会话在无广告时仍不同ID；每份符合条件报告独立 GOLD 一次，重复领取拒绝，GOLD不占普通日配额，锁定发起时资格（FINAL_DESIGN_SPEC D-11，ad-policy.ts:127–128，ad-reward.ts:72–74）。金额依真实 config/offlineGold，模型占位不作正式经济值；不得继承假定无损经济。
- MR2-P1-02：同档时钟世代变化、崩溃恢复、真实删档重开三类事件必须拆开；R4 application.ts:561–633,645–671 新档只由确认 DELETED 或 EMPTY 初始化，FROZEN 不得绕过，engine/state.ts:43–90 新 epoch 的 reports/usedByDay/广告与对象 seq 重新初始化，旧 epoch 回调、watchdog、句柄、报告键无效。same-save quota.day=businessDay(C)（save-validation.ts:112；engine/world.ts:59–67 前进及裁剪），跨午夜奖励归发起日；同档时钟重建/恢复不重置配额。新档同日可按新档配额规则申请，旧报告不可读取或领取；非跨账户防刷规则，若新增跨删档限制须另行产品授权。BND-13a/b 与 GEN-01 的错误预期须替换为冻结语义，保留历史证据。oracle 按 epoch 判定单调性，不把跨新档合法归零误判为同档回退；独立奖励统计若保留只作为测试外部计数，不进入新档状态。
- MR2-P2-01：将结算责任与收益资格分离。oracle 从初始已确认状态、独立读取冻结约束、原始通知/IO确认、会话锁与实际 engine 进度计算应覆盖区间；逐段验证无洞/重叠、正确 epoch/session 和 mode、锁内已确认 OFFLINE/累积、锁后 WORLD_ONLY、deadline 后 lostMs、报告ID/acc/金额关系，不能只查任意 endpoint 或简单报告首尾；截断/缺失必要来源必须显式 EVIDENCE_BLOCKED 或采用能证明不丢信息的摘要，不能静默跳过后自评 PASS。补充 T01 消费真实 COMPLETED pendingReceipt、终态清理，保留已静态核验的去重键与负控制有效子项；不扩展为所有 INV 已通过。

### FC-04 后续建议任务及最低验收（草案，不授权）

- 建议先 Codex 仅在独立固定克隆/临时目录运行原冻结测试及最小真实接口/引擎探针（需负责人独立授权，实际本地环境先核验，禁止改原测试/源码/历史），然后 GPT-6.2 依据结果和负责人对 A/冷启动的决策拟定定点整改任务，后续 DeepSeek 是否执行另行授权。固定候选不动；不把 Codex 工程验证当独审。建议验收 ID：FC-T01 原 LIFE-T01/T03 逐字不变通过（6000/15000）；FC-T02 锁未定/已锁未完成/已达T/世界尾后再次HIDE，T及A/D不变、同一报告，比较真实 acc/金币/鱼获/XP/RNG/游标；FC-T03 T< D、T=D、deadline±1/24h上限、广告 extension只消费一次、升级只下次生效、lostMs精确；FC-T04 final 提交前/中/后、COMMITTED/FAILED/UNCERTAIN落盘/未落盘、四次翻转与direct/provider、迁移与广告事务在途，未确认不发奖/开新额度、已确认不回滚报告；FC-T05 若方案A批准：同进程恢复尾责任、WORLD_ONLY无个人收益、不重新建档，实际在线后HIDE建新会话；重启两条不可区分历史分别实证并记录风险/停止，不宣称未批准限制已关闭；FC-T06 连续两会话无广告、插广告、重启/失败恢复，真实 nextObjectSeq/报告键唯一，两个GOLD分别领取一次、重复领取拒绝且不占配额；FC-T07 同档跨午夜、回调归发起日、同档时间世代变化不清配额、真实删除→新档同日及跨日、旧报告/回调不可用，新档初始化；FC-T08 oracle 锁改值、漏算锁内段、锁后误发收益、额度超发/累计器/报告ID错误、旧世代泄漏及 ledger 截断均检出或明确 BLOCKED，合法 WORLD_ONLY 尾不误拒，保留原 MR-P2-01/02/05 有效证据；FC-T09 原12 REV/14 INV、G01..10 全量重验及真实历史 246/140 回归要求不降，新增测试不能替代原断言。真实生产复跑、平台/SDK/真机/24h仍按原门禁；本次均 NOT_RUN。输出命令/环境/退出码/可重复轨迹/原始摘要、真实候选与冻结 Blob、实际确认状态与不确定恢复路径、范围 diff；任何不可达、证据缺、约束冲突或授权漂移即停止，不报 READY。
- **专项结论：FROZEN_COMPAT_ANALYSIS_COMPLETE / OWNER_DECISION_REQUIRED；任务仍 BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED。** 已明确旧锁规则和三个可定向修复方向，未解决 final-commit 恢复尾及冷启动歧义，不宣称全部可兼容。方案A仅主控建议，未生效；B/C未授权。MR2-P1-01..03、MR2-P2-01、原12 REV/14 INV/G01..10、原 REWORK_REQUIRED、历史归档时序偏差、OBS-01/02/03/OBS-REW-01、MODEL_PARTIAL、NOT_RUN 全部保留。G01历史偏差未治愈，其他门禁沿前次裁决不升级。当前停止，等待负责人决定最终报告边界及冷启动限制、是否授权独立本地工程验证；不启动 DeepSeek/独审/R5-B/FE-004，不改生产/契约/原测试/候选/其他分支/main/tag。不宣称项目发行可用。
- 归档仅本动态任务书追加，固定父 d26ae9b8cff0a23e2d839d92cc845b94f50aba0b，正常单父条件非 force 更新 dev/be-010；提交前后核验实际 diff、原前缀、父链、远端 HEAD 及候选后仅治理追加。若读回失败 GITHUB_SYNC_PENDING，停止依赖阶段；实际提交 SHA 由外部读回提供。


## 2026-12-10 负责人接受方案 A、授权 Codex 冻结协议真实行为专项验证（BE-010-F07-R4-OWNER-DECISION-02 / BE-010-F07-R4-CODEX-ROLE-AUTH-01）

### 1. 负责人决策与授权原文

项目负责人于 2026-12-10（Asia/Taipei，精确时分 UNKNOWN）明确：

> 原则同意方案 A，保持 BE-009 冻结存档协议、一次性 target 锁定及现有收益规则。接受 RECOVERY_TAIL 作为待工程验证的同进程责任设计方向，并接受现有冻结冷启动合成规则导致的已披露特殊跨重启风险，不将其解释为严格跨重启保证。授权 GPT-6.2 归档本次决策，并安排 Codex 执行冻结协议真实行为专项验证，保护家庭电脑已有材料，不修改生产源码、原测试、冻结协议或公共契约。验证完成后由主控裁决，不自动启动 DeepSeek 整改、独立审核、R5-B、FE-004、冻结、合并或 tag。

决策解释及边界：
- 接受 FC-01/FC-02 中方案 A 的设计方向：BE-009 冻结协议、一次性 target、原额度与收益语义不变；RECOVERY_TAIL 仅作为待真实工程验证的同进程责任设计方向，不是已经批准的正式设计、生产实现或新协议。
- 明确接受现行冻结冷启动合成规则导致的已披露特殊跨重启风险；不承诺、不要求本轮证明严格跨重启区分。不得借此扩展离线额度、修改已确认 target、改变报告或存档格式。
- 保留 MR2-P1-01～03、MR2-P2-01、原 12 REV / 14 INV / G01–G10、全部历史观察、证据限制、历史归档时序偏差、MODEL_PARTIAL、NOT_RUN 与未完成事项；不因本决策关闭任何缺陷或门禁。
- 本事件是方案 A 的负责人决策及 Codex 工程验证授权，不是整改通过、独立审核通过、设计冻结、代码冻结或发行批准。

### 2. 角色分配与交接

- 任务/子任务：`BE-010-F07-R4-FROZEN-COMPAT-CODEX-VALIDATION-01`，作为 BE-010-R5-A2-F07-R4 现有专项任务的子任务，共用规范分支 `dev/be-010` 及本动态任务书，不创建竞争性任务入口或新分支。
- 主控/设计裁决/任务制定/报告接收：GPT-6.2，角色保持不变；实际档位、会话实例、额度 UNKNOWN。负责保护冻结规则、定义验证范围、审查 Codex 证据并作出后续主控裁决；不执行本次本地 Windows 工程验证，不因安排 Codex 而转移主控权。
- 工程验证执行者：原角色 UNASSIGNED → Codex（由负责人明确指定）。实际 Codex 产品入口、底层模型/版本、档位、会话/实例标识、额度及本地执行环境在接手声明中据实填写；当前均 UNKNOWN，不得推测。角色仅为只读冻结协议真实行为验证及隔离探针执行，不是生产实现者、设计冻结者或独立审核者。
- 分配原因：本任务要求在负责人家庭电脑的实际 Windows 工程环境中检查既有工作区并运行固定提交上的真实测试、持久化与恢复边界验证；Codex 适合承担本地工程核验。该原因不表示 GPT-6.2 或 Codex 具有当前本地电脑访问能力。
- 已完成：GPT-6.2 只读恢复 main 项目上下文、AGENTS.md、PM-002 治理协议、最新任务分支和冻结源码/测试；完成冻结兼容性静态分析；负责人接受方案 A 并授权本子任务。
- 未完成：Codex 身份/平台/额度自述、实际家庭工作区状态快照、隔离克隆、原测试执行、临时探针、报告与日志交付、主控证据裁决。
- 独立审核者保持 UNASSIGNED。Codex 的工程验证不构成独立审核，不改变原实现/审核关系；不得让 Codex 对自己的验证报告作独立审核 PASS。
- 此新授权仅在本任务范围内覆盖前序事件中“不得启动 Codex 本地执行”的限制；不扩大为任何源码整改、测试修改、仓库写入、DeepSeek 执行、独立审核、R5-B、FE-004、冻结、main 合并或 tag 授权。

### 3. 固定基线与交接 SHA

授权前实际远端读取（2026-12-10）：
- 完整 heads 数量：52。
- `main`：`e91c378c6051a9a2974a8b537e51598c281bdb0d`。
- `dev/be-010`：`35580b2e35131c53396a1e778e8741c844d2d126`（本事件归档前父提交）。
- `dev/be-009`：`f152de61fd5a4adeba14991e5dc3489d92eb0105`。
- `dev/fe-003`：`1df727d46759f5e0427a20c6e6f21c13722fa571`。
- BE-010 固定设计候选：`0ddc4faef9d007a72a7d943acf788b874ed232f4`。
- BE-010 R4 固定源码：`5d380120cdb4b39801c2265f0858feb801f1a508`。
- BE-009 正式冻结代码：`03c64fc6e1057c9cee8c813450d1b43b447384f4`。
- main 正式恢复入口：`PROJECT_CONTEXT.md`；当次读取 main SHA 为上列 main。AGENTS.md、PM-002 治理协议及对应任务书按当次远端固定 SHA 读取。

本事件归档前父 SHA 是上列 `35580b2e35131c53396a1e778e8741c844d2d126`；归档提交实际 SHA 及归档后远端 `dev/be-010` HEAD 由后续独立读回记录，不自引用。Codex 必须以归档后的最终核验 SHA 作为交接基线；如果当前远端 `dev/be-010` 与该交接 SHA 不一致，或固定候选/冻结代码不可取得，停止并报告，不擅自选择更新候选。

### 4. Codex 允许范围

1. 对负责人家庭电脑中可识别的 Idle Fishing 工作区进行只读盘点：路径、分支、HEAD、upstream、ahead/behind、工作区状态、stash 数量。已知历史目录 `E:\idle-fishing`、`E:\idle-fishing-backend`、`E:\idle-fishing-frontend`、`E:\idle-fishing-review` 仅为历史线索，不假定当前电脑必然存在或内容相同；先检查存在性，缺失记 NOT_FOUND/NOT_RUN，不新建、不覆盖。
2. 在全新、独立、临时目录中建立隔离克隆/工作树，分别固定检出 BE-009 `03c64fc6e1057c9cee8c813450d1b43b447384f4` 和 BE-010 R4 `5d380120cdb4b39801c2265f0858feb801f1a508`。所有 npm install、build 产物和临时探针只能在隔离目录中发生。临时根目录必须先检查不存在；不得复用、覆盖或清理任何既有目录。
3. 只读阅读冻结规则、R4 源码、原测试和专项分析记录；执行固定 SHA 原有验证命令。冻结代码 `package.json` 已核验存在 `verify:be009` 脚本；R4 源码 `package.json` 已核验存在 `verify:be010` 脚本。预期命令分别为 `npm ci` 后 `npm run verify:be009`、`npm ci` 后 `npm run verify:be010`；执行前核对实际固定提交中的 package.json 与 Node/npm 版本。环境、依赖或网络问题如实记 BLOCKED/NOT_RUN，不修改 package-lock 或全局 npm/Git 配置。
4. 在隔离克隆/临时副本中创建一次性探针，读取真实物理三槽/存档状态，验证最终报告 IO 前、中、后 HIDE/SHOW 的行为、确定成功/失败/不确定且实际落盘/未落盘的恢复路径、target/累计器/报告 ID/存档世代，以及 WORLD_ONLY 无 offline 的行为。可使用原 FilePort barrier、Node 子进程或等价可复现方式；必须证明实际执行顺序和持久状态，不用 sleep、名称或模拟器自述替代证据。
5. 对照 FC-T01～FC-T09 逐项报告。优先验证原 BE-009 LIFE-T01/T03 6000ms/15000ms 行为不变；已确认 target 不可变；锁内未完成段不被跳过；锁后恢复尾不产生个人钓鱼收益；恢复耗时不被误记为 lostMs；报告身份与对象序列唯一；同档恢复不重置配额；真实删除新世代不继承旧状态；不确定写入按可信物理持久化结果恢复。
6. 输出原始日志、可重复命令、退出码、物理存档摘要、探针源码、逐项结果和 SHA-256 清单。报告与日志只写入新建的隔离输出目录，不写入现有工作区或 GitHub 仓库。完成后把完整报告/接手声明交还 GPT-6.2，由主控审阅及另行决定是否归档。

### 5. 明确禁止事项

- 禁止修改任何既有工作区内容；禁止在其内 checkout/switch/pull/fetch/reset/clean/stash/pop/rebase/amend/commit/push，禁止覆盖或删除用户文件。
- 禁止修改生产源码、原测试、冻结协议、公共契约、正式配置、固定候选、历史证据或任何原文件。允许的临时探针必须位于新建隔离副本/临时目录，且不得被提交。
- 禁止在 `dev/be-010`、`main` 或其他远端分支创建提交、推送、改写 refs、创建 PR/issue/tag、合并或更新状态索引。Codex 不负责 GitHub 归档。
- 禁止启动 DeepSeek 新整改、独立审核、R5-B、FE-004、设计/代码冻结、main 合并或 tag；不得把 Codex 验证结论自行解释为整改授权或独审 PASS。
- 不得修改 target、离线额度、经济收益、报告 ID 规则、存档世代协议或测试 oracle 以使探针通过；不得把 NOT_RUN 改 PASS。
- 若必须改生产源码/原测试/冻结协议/公共契约才能验证，或隔离环境无法安全建立，立即停止并报告 BLOCKED，不自行修复。

### 6. 最低验收（FC-T01～FC-T09）

- FC-T01：BE-009 原 LIFE-T01/T03 原断言不改，真实执行并保留 6s/15s 及单报告、pausedMs=6000 结果。
- FC-T02：锁未定、已锁未完成、达到 T、WORLD_ONLY 尾及再次 HIDE；确认 T/A/D/会话身份不变，报告唯一，真实 acc/金币/鱼获/XP/RNG/cursor 逐项对照。
- FC-T03：T<D、T=D、deadline 边界、最大额度、广告 extension 一次性消费、永久升级仅下次生效、lostMs 精确。
- FC-T04：final 提交前/中/后 HIDE/SHOW；COMMITTED、FAILED、UNCERTAIN 且已落盘/未落盘；多次生命周期翻转、direct/provider 入口、迁移/广告事务在途；未确认不发奖/开新额度，已确认报告不回滚。
- FC-T05：在隔离探针中验证 RECOVERY_TAIL 作为待验证的同进程责任方向、WORLD_ONLY 无个人收益、在线边界后 HIDE 才能开新会话；对跨重启不可区分历史只证明并记录现有风险，不提出或实现持久化协议扩展，不宣称严格跨重启保证。
- FC-T06：连续两个真实离线会话（无广告/有广告/重启/失败恢复）报告 ID、sessionId、nextObjectSeq 唯一；各自 GOLD 仅领取一次，重复领取拒绝且不占普通日配额。
- FC-T07：同档跨午夜、回调归发起日、同档时钟世代变化不清配额；真实删除→新存档同日/跨日，旧报告/回调不可用且新世代初始化正确。
- FC-T08：临时 oracle 对锁改值、漏算锁内段、锁后误发收益、额度超发、累计器/报告 ID 错误、旧世代泄漏、ledger 截断能检出或明确 BLOCKED；合法 WORLD_ONLY 尾不误拒。
- FC-T09：核对原 12 REV、14 INV、G01–G10 和历史 246/140 回归要求未被降低；新增探针不能替代原测试。平台/SDK/真机/24h 项继续 NOT_RUN，除非本任务在明确可用环境中实际验证，不能以本地 Node 测试冒充平台通过。

### 7. 停止条件、交付和状态

- 执行前须由负责人对本次接手明确确认：从最终归档交接 SHA 至 Codex 实际接手，不存在尚未归档的撤销、缩权、角色/授权变更及影响本任务的关键决定；若有则先列明并处理。该确认未取得前，Codex 仅可只读核对身份、基线和本地工作区，不运行正式验证/探针。
- 固定 refs、交接 SHA、负责人确认、工作区安全性或必要证据任一不满足，停止受影响部分；不猜测、不回退到现有工作区。
- 报告任务状态只可为 CODEX_VALIDATION_PASS / CODEX_VALIDATION_REWORK_REQUIRED / CODEX_VALIDATION_BLOCKED，并逐项标注 PASS/FAIL/BLOCKED/NOT_RUN；这些是工程验证子任务状态，不改变 BE-010 主任务状态。
- 当前正式任务仍 `BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED`；Codex 子任务初始状态 `AUTHORIZED_PENDING_ARCHIVE`，远端核验后为 `AUTHORIZED_PENDING_HANDOFF_CONFIRMATION / NOT_STARTED`。不代表 Codex 已接手或已开始。
- Codex 完成报告即停止。GPT-6.2 收件后独立核对原始日志、身份、固定 SHA、物理证据及验收结果，再作主控裁决。后续是否授权整改、由谁实施、是否独审均由负责人另行决定。


### 8. 归档读回与 Codex 接手基线回执（BE-010-F07-R4-CODEX-VALIDATION-ARCHIVE-RECEIPT-01）

- 授权/角色/任务书归档提交：`6e5a00857cfc62a88951f4ff06ad5995147b871f`，父提交 `35580b2e35131c53396a1e778e8741c844d2d126`，单父正常提交，diff 仅本文件新增 79 行、删除 0 行。
- 远端 `dev/be-010` 已实际读回为 `6e5a00857cfc62a88951f4ff06ad5995147b871f`；本文件 Blob `ba4d7d310d85b92cab2d3b187c37d480e74dd841`；原文件内容完整前缀保留，授权原文/事件/任务范围读回一致。
- 同次远端 refs 完整枚举 52 heads；`main` `e91c378c6051a9a2974a8b537e51598c281bdb0d`、`dev/be-009` `f152de61fd5a4adeba14991e5dc3489d92eb0105`、`dev/fe-003` `1df727d46759f5e0427a20c6e6f21c13722fa571` 均未变化。固定设计候选 `0ddc4faef9d007a72a7d943acf788b874ed232f4`、BE-010 R4 源码 `5d380120cdb4b39801c2265f0858feb801f1a508`、BE-009 冻结代码 `03c64fc6e1057c9cee8c813450d1b43b447384f4` 未变。
- 唯一变更路径 `reports/backend/BE-010-R5/TASK-A2-REVIEW-REWORK.md`，无生产源码、原测试、冻结协议、公共契约、配置、候选、其他任务、main 或其他分支改动；未创建 issue/PR/tag，未合并。
- 同步状态：`GITHUB_SYNC_PENDING = NONE`（仅本次授权及任务归档范围）。正式 BE-010 任务仍 `BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED`；Codex 验证子任务为 `AUTHORIZED_PENDING_HANDOFF_CONFIRMATION / NOT_STARTED`。
- 依据 PM-002 §5 通用确认门禁，负责人尚未明确声明从交接 SHA `6e5a00857cfc62a88951f4ff06ad5995147b871f` 至 Codex 实际接手期间无未同步撤销、缩权、角色/授权变化及影响本任务的关键决定。因此 Codex 尚不得运行正式验证或临时探针；仅可在后续接手确认前只读核对身份、基线和本地工作区。当前没有可直接启动负责人本机 Codex 的 ChatGPT 工具通道；执行材料由主控提供给负责人在本地 Codex 应用/CLI 中使用，不能声称已发送、接手或开始。
- Codex 实际模型/版本/平台/路由/会话/额度均 UNKNOWN，须由执行者接手声明补齐；独审仍 UNASSIGNED。授权人、任务范围、停止条件和禁止事项按本节前文保持有效；任何新增变更先归档并重新核验。
- 本回执以外部实际 GitHub 查询记录归档提交 SHA，不自引用；Codex 的唯一接手基线为本次授权归档提交 `6e5a00857cfc62a88951f4ff06ad5995147b871f`。后续若分支前进，必须先检查任务依赖及授权仍有效，未经负责人确认不得自动跟随新 HEAD。

### 9. 负责人跨模型接手确认（BE-010-F07-R4-CODEX-HANDOFF-CONFIRM-01）

- 确认时间：2026-12-10（Asia/Taipei；精确时分 UNKNOWN）。
- 确认人：项目负责人；确认依据：负责人在 GPT-6.2 主控明确询问后直接回复“确认”，其确认对象为下列完整陈述：
  > 自 `7cc31f1a0559e82263cd68d115a782887b4ca3ea` 至 Codex 实际接手期间，没有尚未归档的撤销、缩权、角色/授权变更及影响本任务的关键决定，未同步事项为 NONE。
- 适用任务：`BE-010-F07-R4-FROZEN-COMPAT-CODEX-VALIDATION-01`。
- 固定交接 SHA：`7cc31f1a0559e82263cd68d115a782887b4ca3ea`。该确认不允许自动跟随后续分支 HEAD。
- 确认结果：PM-002 §5 通用跨会话/跨模型交接确认门禁已满足；在本事件实际远端归档核验通过后，Codex 可在上述固定基线及既有授权边界内开始本地工程验证。
- 负责人确认未同步事项：`NONE`（限上述任务、固定交接 SHA 至 Codex 实际接手这一交接窗口；不代表对其他任务、其他分支或未知且未告知事项作保证）。
- 当前 Codex 状态：`AUTHORIZED / HANDOFF_CONFIRMED / NOT_STARTED`。确认本身不表示 Codex 已实际接手、已运行命令或已完成验证；Codex 身份/平台/模型/版本/额度仍待执行者自述。
- 该确认不扩大任务范围，不授权任何生产源码、原测试、冻结协议、公共契约或配置修改，不授权仓库写入、DeepSeek 整改、独立审核、R5-B、FE-004、冻结、合并 main 或 tag。
- 若实际接手前发生新的撤销、缩权、角色/授权变化、影响本任务的关键决定、分支/固定依赖漂移或再次中断，本确认即不适用于变化后的接手；须停止正式验证并重新取得/归档确认。只读核对仍可按原授权执行。
- 本事件归档提交 SHA 及远端核验 HEAD 由后续外部读回回执记录，不自引用。

### 10. 接手确认后的最终工程交接基线澄清（BE-010-F07-R4-CODEX-HANDOFF-BASELINE-CLARIFICATION-01）

为避免将“确认窗口起点”误作“最新任务书 HEAD”，明确以下 SHA 的身份：

- `7cc31f1a0559e82263cd68d115a782887b4ca3ea`：负责人确认无未同步撤销/缩权/角色/授权/关键决定的**确认窗口起点**，亦为本次 Codex 角色授权与任务范围首次完整归档基线。
- `974d98686ff8d3de39dafe466eb6d5a267a59350`：负责人交接确认事件的**归档提交**，已实际读回，确认内容为 NONE；不是本节归档后的最终分支 HEAD。
- 本节所在提交：在前述确认窗口内追加的纯治理基线澄清。其实际提交 SHA 通过本节提交完成后的外部 GitHub 读回确定，禁止在提交内容中自引用。

Codex 实际启动前的唯一分支检查方式：
1. 读取本任务书所在的实际远端 `dev/be-010` HEAD，必须等于本节所在提交的外部核验 SHA；该 SHA 应由 GPT-6.2 在交付给 Codex 的启动指令中明确提供。
2. 同时确认该 HEAD 的祖先链包含 `974d98686ff8d3de39dafe466eb6d5a267a59350` 及 `7cc31f1a0559e82263cd68d115a782887b4ca3ea`，任务书包含本节及负责人确认原文。
3. 固定设计候选、BE-010 R4 源码、BE-009 冻结代码仍必须分别精确等于本任务 §3 已列 SHA；不得以任务分支 HEAD 代替业务候选 SHA。
4. 若实际 `dev/be-010` HEAD 与 GPT-6.2 提供的本节提交 SHA 不一致，或有任何无法解释的额外提交、确认窗口内出现新的撤销/缩权/角色/授权变化/关键决定、固定依赖漂移，Codex 停止正式验证，报告 BLOCKED 并请求主控/负责人复核；不得自行 rebase、更新固定 SHA 或跟随新 HEAD。
5. `7cc31f1a...` 与 `974d9868...` 是历史确认窗口/事件锚点，不再要求当前分支 HEAD 等于它们；它们必须保留为本次确认的祖先证据。负责人原确认仍仅适用于从 `7cc31f1a...` 至 Codex 实际接手的窗口，新的撤销或关键变更使其失效。

本节仅澄清交接 SHA 身份及执行前核验方式，不变更负责人授权范围、任务验收、固定候选、冻结规则、源码、原测试或公共契约；不构成新的实施、整改、独审、冻结、合并或 tag 授权。


## 2026-12-10 Codex 冻结协议真实行为专项验证报告收件（BE-010-F07-R4-CODEX-VALIDATION-DELIVERY-RECEIPT-01）

### 1. 收件状态与证据来源边界

- 任务：`BE-010-F07-R4-FROZEN-COMPAT-CODEX-VALIDATION-01`，隶属 `BE-010-R5-A2-F07-R4`。
- 收件时间：2026-12-10 23:37（Asia/Taipei，按本次会话时间）；主控 GPT-6.2。
- 执行者报告状态：`CODEX_VALIDATION_REWORK_REQUIRED`。
- 主控当前状态：`MASTER_EVIDENCE_REVIEW_PENDING`。以下运行结果、数字、Git diff 与哈希复核均为负责人本条消息转述的 Codex 交付摘要（`EXECUTOR_REPORTED`），GPT-6.2 尚未取得/读取本地报告、原始日志、轨迹和 SHA256SUMS；不将收件摘要冒充主控独立验证、复跑或最终缺陷裁决。
- 执行者实际模型/产品入口/版本/平台路由/会话 ID/额度：UNKNOWN（待从接手声明与原始报告核验）；原先指定角色 Codex 工程验证执行者不变；GPT-6.2 主控；独立审核者 UNASSIGNED。Codex 本轮任务到报告交付为止，不自动接续任何整改。
- 本地交付目录（仅负责人/Codex 机器可见，尚未归档到 GitHub）：`E:\idle-fishing-f07-validation-1796915908264\output\`。
- 报告：`output/VALIDATION_REPORT.md`；清单：`output/SHA256SUMS`；关键反例：`output/economic-impact/traces/uncertain-final-active-fishing.json`；证据目录为整个 `output/`。当前主控环境不能直接读取负责人 Windows 的 `E:\` 路径，须由负责人上传原件/完整压缩包后复核。
- 固定交接任务分支基线：`dev/be-010 @ 1a4a231f90f1ada470312fb05c1914611f872290`。固定设计候选 `0ddc4faef9d007a72a7d943acf788b874ed232f4`；BE-010 R4 源码 `5d380120cdb4b39801c2265f0858feb801f1a508`；BE-009 冻结代码 `03c64fc6e1057c9cee8c813450d1b43b447384f4`。执行者报告两套固定源码 Git 差异均为空（待主控核验）。
- 负责人此前已确认交接窗口未同步事项 NONE，确认事件 `974d98686ff8d3de39dafe466eb6d5a267a59350`；本次接手任务基线澄清 `1a4a231f90f1ada470312fb05c1914611f872290`。

### 2. 执行者报告的验证结果（未由主控复算）

| 范围 | 执行者报告结果 | 主控当前状态 |
|---|---|---|
| BE-009 原始测试，含未修改 LIFE-T01/T03 | 246/246 PASS | EXECUTOR_REPORTED，待日志/命令核验 |
| BE-010 R4 原始测试 | 140/140 PASS | EXECUTOR_REPORTED，待日志/命令核验 |
| FC-T01～FC-T04 | PASS | EXECUTOR_REPORTED，待逐项证据复核 |
| FC-T05 | FAIL | EXECUTOR_REPORTED，关键阻塞，优先复核 |
| FC-T06～FC-T09 | PASS | EXECUTOR_REPORTED，待逐项证据复核 |
| 固定源码 Git diff | 两套均为空 | EXECUTOR_REPORTED，待源码身份/命令核验 |
| SHA-256 | 1,242 个交付文件已独立复核 | EXECUTOR_REPORTED，待取得清单及逐项复算 |

执行者另报告：探针早期夹具和断言问题均保留在原始日志并完成定点复跑；WORLD_ONLY 可在无 offline 对象时经正式三槽仓库提交并保留报告、个人收益、广告状态及对象序列；两个崩溃断点重启前物理文件逐字节相同，独立冷启动结果相同。上述均待读取对应原始证据，不因摘要而视为主控 PASS。

### 3. FC-T05 重大失败摘要与初步风险处置

负责人转述的关键轨迹：

1. R4 最终报告槽已实际写入磁盘，但写入调用返回 `UNCERTAIN`。
2. 同进程恢复时应用仍处于 `BACKGROUND`，却新开出一份 8 小时离线额度。
3. 真实引擎与物理存档记录了额外 `120,000 ms` 钓鱼、`525` 金币和 `525` XP。
4. 原报告保持完好，后续 SHOW 又生成第二份报告。
5. 反例轨迹据报位于 `output/economic-impact/traces/uncertain-final-active-fishing.json`。

初步主控风险判断（尚待原始证据复核）：
- 这与负责人已接受的“特殊跨重启不可区分历史”不是同一风险。负责人接受跨重启限制，不等于接受同进程仍在 BACKGROUND 时再次获得离线额度。
- 若物理槽确已提交且同进程仍以旧恢复状态合成新离线会话，可能同时违反“未真正恢复在线不得开启下一份离线额度”、单次报告/会话身份唯一及经济收益不重复约束。
- 额外 120,000ms、525 金币和 525 XP 使其成为经济完整性高优先级阻塞候选；正式缺陷编号、P 等级、根因、可达性与影响范围须由主控读取原始轨迹/源码/日志后确定，不在本收件事件中臆定。
- 原报告完好及第二份报告产生的具体身份、两个报告是否均持久化、各自 report/session ID、奖励领取状态、nextObjectSeq 与三槽状态，全部列入主控复核。
- 本失败不关闭、不替代原 MR2-P1-01～03、MR2-P2-01，也不自动撤销方案 A；它表明方案 A 当前尚未被证明成立。RECOVERY_TAIL 仍仅为待验证设计方向。
- 跨重启两条历史逐字节相同的结果与负责人已接受的限制相符；不得把它扩大解释为对同进程 FC-T05 的豁免。

### 4. 下一步主控复核清单

收到原始文件后 GPT-6.2 必须：
1. 核验 Codex 实际身份/平台/模型/版本/额度自述、接手确认、执行起止、固定 SHA 与远端依赖。
2. 逐条复算 `SHA256SUMS` 全部 1,242 项，核对文件数量、路径、重复/缺失、大小及哈希算法；确认清单自身是否有独立外部摘要。
3. 读取完整 `VALIDATION_REPORT.md`、原始命令日志、探针源文件、所有轨迹、三槽原始文件/提交前后快照、UNCERTAIN 注入实现和恢复日志；核验报告引用与实际文件一致。
4. 重点重建 FC-T05 的完整时间线：final slot 物理写入前后状态、commitCandidate 的真实返回、uncertain 来源、应用 lifecycle、BACKGROUND 期间调用栈、恢复函数、offline 对象生成条件、target/allowance/deadline、cursor/settledUntil、acc、鱼获/金币/XP/RNG、报告 ID、session ID、对象序列、报告/GOLD 状态及每次三槽提交。
5. 证明第二份报告是否由真实正式流程持久化，而不是探针夹具伪造；核对第一次报告内容未变、第二份报告的区间是否与第一份重叠或产生额外收益。
6. 复核 FC-T01～04、FC-T06～09 的正反例和实际物理证据，确认夹具早期问题与定点复跑之间的关联、修复范围及是否存在断言弱化。
7. 比对两套固定源码实际 Git tree/Blob 与指定 SHA；确认没有任何源码/测试/配置修改，验证 246/246、140/140 的确来自原固定提交和未修改命令。
8. 在取得足够证据前，维持 `CODEX_VALIDATION_REWORK_REQUIRED`（执行者报告状态）及主控 `MASTER_EVIDENCE_REVIEW_PENDING`；不把 8 项摘要 PASS 扩大为整体验收通过。
9. 复核后另行出具主控裁决及后续任务建议。不得直接把主控审阅转成 DeepSeek 实施授权。

### 5. 当前门禁与未授权事项

- Codex 工程验证交付：执行者报告已完成；主控原件收件/独立复核未完成。
- BE-010 F07-R4 正式状态继续 `BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED`；此前 REWORK_REQUIRED 裁决不被替代。
- 方案 A 已由负责人原则接受，但 RECOVERY_TAIL 设计正确性/可实现性尚未通过本次 FC-T05 真实验证。
- 保留全部历史观察、证据限制、历史归档时序偏差、OBS-01/02/03/OBS-REW-01、MODEL_PARTIAL、NOT_RUN、原 12 REV/14 INV/G01–G10 及原缺陷状态；不得因新回归摘要自动关闭。
- 未授权：生产源码、原测试、冻结协议、公共契约、配置修改；DeepSeek 新整改；独立审核任命；R5-B；FE-004；设计/代码冻结；合并 main；创建 tag。
- 本次事件只在 GPT-6.2 唯一维护的动态任务书追加收件记录，不写入 Codex 本地交付物，不修改候选、代码、测试、冻结文件或其他任务/分支。
- 待办：负责人将 `output/` 原始交付目录打包上传当前对话，至少包括完整 `VALIDATION_REPORT.md`、`SHA256SUMS`、FC-T05 原始 trace、探针源码、全部运行日志、物理三槽存档快照与对应证据；上传前不得编辑/重生成原件。收到后 GPT-6.2 执行主控复核。

本事件只记录报告收件和待复核状态；不代表 Codex 验证结果已由 GPT-6.2 独立确认，不构成整改授权、独立审核 PASS、FINAL_PASS、冻结或发行批准。


## 2026-12-10 Codex 原始验证证据包收件与 GitHub 同步门禁（BE-010-F07-R4-CODEX-VALIDATION-EVIDENCE-SYNC-01）

### 1. 收件原件与 GPT-6.2 完整性预检

- 收件方式：负责人将 Codex 原始交付 ZIP 上传当前 GPT-6.2 对话，用于转交复核；该聊天附件不是项目正式归档，不替代 GitHub。
- 上传文件名：`output.zip`；字节数：`2,968,912`；ZIP 文件 SHA-256：`05705a00f815f821c2b6e72b5140e2218f8504df6a15827f7197f3e3581d25a3`。
- ZIP 内含 `1,500` 个 ZIP 条目（含目录项），`1,243` 个文件；展开数据共 `30,231,862` 字节。原 `SHA256SUMS` 含 `1,242` 条唯一文件记录，覆盖除清单自身外全部文件；GPT-6.2 已对上传 ZIP 中的 1,242 个被清单覆盖文件逐项 SHA-256 复算，结果 `1242/1242 MATCH`，无重复清单路径、无格式异常、无 ZIP 路径穿越项。清单本身不自含摘要，ZIP 外层 SHA-256 已单独记录。
- 预检未发现常见私钥标记或 GitHub PAT / 明文 token 形式；这不等于对所有可能敏感信息作完整审查。
- 此预检只证明当前上传 ZIP 与其内部清单一致，不证明 Codex 所有测试断言充分、物理轨迹正确或执行结果已由主控认可。GPT-6.2 尚未完成实质主控审核。
- 报告身份：`output/VALIDATION_REPORT.md`；关键反例：`output/economic-impact/traces/uncertain-final-active-fishing.json`；全部 1,242 项原始文件保持原字节，不在聊天/预检中修改。

### 2. 正式 GitHub 归档路径与同步状态

- 规范分支：`dev/be-010`。
- 当前已核实分支基线（本事件追加前）：`08a8fab425375672884298bb0d3415451cdd464b`。
- 静态任务书 `TASK-F07-R4.md` §6.5 明确要求原始命令、退出码、环境、基线/候选轨迹、枚举/统计、负控制、复跑原日志、Git 差异和 SHA256SUMS 放在 `reports/backend/BE-010-R5/F07-R4/evidence/`；本专项唯一归档子目录确定为：
  `reports/backend/BE-010-R5/F07-R4/evidence/frozen-compat-codex-validation/`。
- 在本次基线树中已确认该目标子目录尚不存在，不覆盖任何已有证据或材料。
- 上传 ZIP 的完整性预检已完成；但 GPT-6.2 当前执行环境无法从会话附件直接向 GitHub 传输 1,242 个原始文件（本地容器无法连接 github.com，GitHub 连接器没有本地附件二进制上传/目录同步能力）。因此没有谎报文件已上传。
- 当前状态：`GITHUB_SYNC_PENDING`。聊天附件只作为临时传输副本；在完整 1,242 项原始文件及 `SHA256SUMS` 实际提交到上述 GitHub 路径、推送并从远端读回核验之前，主控不得开始依赖完整原始证据的正式实质审核/最终裁决。
- 需要在家庭电脑由 Codex 对原始目录 `E:\idle-fishing-f07-validation-1796915908264\output\` 执行一次纯归档事务。Codex 只可在全新、唯一临时克隆中操作；禁止使用/清理/覆盖 `E:\idle-fishing`、`E:\idle-fishing-backend`、`E:\idle-fishing-frontend`、`E:\idle-fishing-review` 或任何既有 61 个工作区；不得改原始输出目录、生产源码、原测试、设计候选、冻结协议、公共契约或任何既有证据。
- Codex 应先核实 `dev/be-010` 当前 HEAD 精确等于本事件提交完成后 GPT-6.2 另行提供的固定 SHA；若分支漂移、原始目录缺失、源文件数/字节/哈希与本 ZIP 已核实基线不符、目标路径冲突或有任何既有工作区风险，立即停止并报告，不得自动跟随 HEAD、rebase、覆盖或 force push。
- 归档只复制 ZIP 的 `output/` 内容到目标目录，保留相对路径与每个文件原始字节（含原 `SHA256SUMS`）；不把 ZIP 容器本身放入证据目录。执行前后各复算 1,242 条 SHA-256，核实额外的 `SHA256SUMS` 清单本身存在；提交仅新增目标子目录内文件，零修改/删除既有路径；单父正常提交、fast-forward 推送，完成后提供 commit SHA、远端 HEAD、tree/file 清单、逐项摘要结果和 clean 临时工作区证明。
- Codex 不得修改本动态任务书；最终归档结果由 GPT-6.2 在远端独立读回后追加本文件，记录归档提交 SHA 与逐文件核验结果。

### 3. 状态与门禁

- Codex 执行者报告状态：`CODEX_VALIDATION_REWORK_REQUIRED`。
- F07-R4 既有正式主控状态：`BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED`，不变。
- 本地 ZIP 预检：`1242/1242 SHA256 MATCH`；实质审核：`NOT_STARTED / BLOCKED_ON_GITHUB_SYNC`。
- 原 FC-T05 重大失败、其余八项执行者报告 PASS、BE-009 246/246、BE-010 R4 140/140 等均仍为 `EXECUTOR_REPORTED`，不得因文件完整性通过而升级为主控核验结论。
- 继续保留 MR2-P1-01～03、MR2-P2-01、全部历史观察/证据限制、OBS-01/02/03/OBS-REW-01、MODEL_PARTIAL、NOT_RUN 及历史归档时序偏差。
- 本事件仅登记证据包收件、完整性预检和 GitHub 同步阻塞；不授权新整改、独立审核、R5-B、FE-004、生产源码/原测试/冻结协议/公共契约修改、设计/代码冻结、main 合并或 tag。


## 2026-12-11 GPT-6.2 主控复核 Codex 冻结协议真实行为验证与最终裁决（BE-010-F07-R4-CODEX-VALIDATION-MASTER-REVIEW-01）

### 1. 接手、角色与固定身份

- 任务：BE-010-R5-A2-F07-R4；子任务：BE-010-F07-R4-FROZEN-COMPAT-CODEX-VALIDATION-01。
- 记录日期：2026-12-11（Asia/Taipei；精确时分 UNKNOWN）。
- 主控及本次复核者：GPT-6.2；档位、实例及额度 UNKNOWN。主控角色未变。
- 工程验证执行者：Codex Desktop 0.174.0-alpha.17；模型自述 GPT-6；精确子型号、后端路由、推理档位和额度 UNKNOWN。角色仅为本次只读真实行为验证，不是独立审核者。
- DeepSeek 4.1 Flash 1017 保持历史设计执行者身份，本次未被重新分配整改任务。
- 独立审核者仍 UNASSIGNED。Codex 工程验证不构成独立审核，不改变实现/审核关系。
- 固定设计候选 0ddc4faef9d007a72a7d943acf788b874ed232f4；BE-010 R4 源码 5d380120cdb4b39801c2265f0858feb801f1a508；BE-009 冻结代码 03c64fc6e1057c9cee8c813450d1b43b447384f4。

### 2. Codex 证据归档回执

- Codex 原始验证证据目录：reports/backend/BE-010-R5/F07-R4/evidence/frozen-compat-codex-validation/。
- Codex 证据归档提交：6aac6a7ec5d6dbf546448965f362a5804d5a81f7；唯一父提交 31e8e83e16302aa355cb3ee5822e8de5cbf55755；归档后 dev/be-010 已实际读回一致。
- GPT-6.2 独立读取完整 Git Tree，parent/head 两个递归树均未截断：新增 1,243 文件、既有文件修改 0、删除 0。
- 远端 SHA256SUMS 有 1,242 条唯一路径，无重复项。Codex 报告称本地与远端 1,242/1,242 SHA-256 匹配及 1,243/1,243 文件读回匹配。GPT-6.2 已读取远端报告、清单、关键轨迹、物理槽、原始日志和 source-integrity.tsv；没有在本环境重新下载并逐一重算全部 1,242 个远端文件的 SHA-256，不将 Codex 的全量复算冒充主控复算。
- 主控复核报告新增路径：reports/backend/BE-010-R5/F07-R4/FROZEN_COMPAT_CODEX_MASTER_REVIEW.md。
- 主控复核报告提交：990afa7892909308cc326fd1045596284d451a58，父提交 6aac6a7ec5d6dbf546448965f362a5804d5a81f7；报告 Blob SHA 397b5daa6010be500934ca435606d4b5b42b9a65。报告已从远端读回。
- 本节所在动态任务书提交为本报告提交后的独立后续提交；其 SHA 以本次提交完成后的远端读回为准，不在本节自引用。

### 3. 原始回归及专项矩阵

- BE-009 原始测试日志：246/246 PASS，0 FAIL，exit 0，包含未修改 LIFE-T01/T03。
- BE-010 R4 原始测试日志：140/140 PASS，0 FAIL，exit 0。
- source-integrity.tsv 记录两套固定 checkout 的 package.json / package-lock.json 哈希 MATCH，git diff --exit-code HEAD 均 exit 0 / CLEAN。
- Codex 报告 FC-T01～FC-T04、FC-T06～FC-T09 为 PASS，FC-T05 为 FAIL。GPT-6.2 重点读取 FC-T05 物理证据及其源码路径；未独立重跑全部九组探针或完整候选模型，不将其余执行者 PASS 升级为全量独立审核结论。
- probe-run-03.log 首轮 14/16，两个 FC-T03 子项因 fixture 不满足生产配置约束而失败；原日志保留。probe-fc03.log 使用合法 fixture 定点复跑 2/2 PASS。probe-economic.log 1/1 PASS 表示探针成功重现缺陷，不表示产品行为通过。

### 4. 主控新发现

**MR3-P1-01 / P1 / OPEN：同进程 UNCERTAIN final 采纳后，在 BACKGROUND 状态错误开启新离线会话。**

- 物理证据：final 候选 revision 14 已写入 slot 1，history 仍为 revision 13，transaction marker 指向 targetRevision 14，写入结果为 UNCERTAIN。
- recoverSave(STANDARD) 同进程恢复后，revision 18 仍为 BACKGROUND，却持久化 offline:54；startedAt=1700000120000、target=1700000240000、allowanceMs=28,800,000、deadline=1700028920000。
- 新会话真实引擎累计 fishingMs=120,000、goldIn=525、xp=525；个人金币 649→1174，总 XP 564→1089。
- 原 report:1 保持完整；后续 SHOW 在 revision 19 持久化 report:54。两份报告区间相邻不重叠，ID 唯一。本缺陷不是同一时间段重复结算或 report ID 碰撞，而是在没有真正恢复在线边界时错误创建第二会话和第二份离线额度。
- 固定 R4 application.ts 中 recoverTask 在 RECOVERED_VALID 后调用 restoreForeground(true)；restoreForeground 在检查后台状态前先执行合成 offline 的分支，随后才在离线推进后发现 foreground=false 并回到 BACKGROUND。
- 此行为违反负责人接受的方案 A：未有效 RUNNING 前应由 RECOVERY_TAIL 负责 WORLD_ONLY，不得建新 offline、开新额度或产生钓鱼收益。

**MR3-P2-01 / P2 / OPEN：已确认 final 的正常提交路径遗漏 WORLD_ONLY 恢复尾。**

- final-committed 轨迹中，物理 cursor=1700000006000；后续 SHOW wall=1700000009000 后运行态进入 RUNNING，但 history/三个 slot digest 未变化。
- FC-T05 记录 3,000 ms WORLD_ONLY catch-up 未持久化。
- 单独 WORLD_ONLY 探针证明无 offline 对象时可由真实引擎及正式三槽仓库提交；但生产生命周期尚未接入该责任。
- 不得把遗漏尾部改记为 OFFLINE 钓鱼收益，也不得通过新建 offline 补偿。

### 5. 已接受的跨重启限制

负责人已接受现行冻结冷启动合成规则导致的特殊跨重启不可区分风险。Codex 两个进程历史的 generation、history、三个 slot 原始 digest 相同；独立冷启动结果一致。该项记为 ACCEPTED_LIMITATION，不修改 BE-009 存档协议，不增加持久化恢复标记，不声称严格跨重启保证。

此接受仅覆盖上述特殊跨重启限制，绝不豁免 MR3-P1-01 同进程 BACKGROUND 新开额度。

### 6. 原问题与历史记录保留

- MR2-P1-01：候选设计允许修改已确认 target，与冻结不可变约束冲突，OPEN。
- MR2-P1-02：候选模型 NEWGEN 旧档报告/经济资格隔离问题，OPEN。
- MR2-P1-03：候选模型 report/session 身份分配及 GOLD 一次性键碰撞问题，OPEN。
- MR2-P2-01：独立 oracle 对生命周期、结算责任和 ledger 截断覆盖证明不足，OPEN。
- Codex FC-T06/07 是固定 R4 运行时证据，不是候选模型全量重新验证，不得用来关闭上述 MR2 项。
- 原 12 REV、14 INV、OBS-01/02/03/OBS-REW-01、MODEL_PARTIAL、所有历史证据限制、历史归档时序偏差及 NOT_RUN 均继续保留。负责人接受的特殊跨重启限制不等于关闭所有 OBS-02 内容。

### 7. R4-G01～G10 主控复核结论

| Gate | 主控结果 |
| --- | --- |
| G01 | PASS（本次接手与固定基线；历史归档时序偏差保留，不追溯治愈） |
| G02 | REWORK_REQUIRED（原 MR2 项及新增 MR3 缺陷未关闭） |
| G03 | PASS（本次未改 BE-009 冻结协议、公共契约、生产源码或原测试；原始 246/140 回归通过） |
| G04 | REWORK_REQUIRED（BACKGROUND 恢复新开 offline；COMMITTED 路径遗漏 WORLD_ONLY 尾） |
| G05 | NOT_REVERIFIED / MODEL_PARTIAL（候选模型全量重验 NOT_RUN） |
| G06 | REWORK_REQUIRED（负控制摘要不替代完整 INV 重验；新生命周期反例尚未被充分约束） |
| G07 | REWORK_REQUIRED（FC-T05 真实组合路径失败；原枚举 nodeLimitHit=true 等限制保留） |
| G08 | PASS（限固定原始回归及历史证据可追溯；平台/SDK/真机/24h 等仍 NOT_RUN） |
| G09 | PARTIAL / DESIGN_BLOCKED（新反例已归档，后续获授权设计修订须同步权威设计入口、状态机、矩阵及验收映射） |
| G10 | PASS（证据归档 1,243 新增、0 修改、0 删除，远端读回） |

### 8. 主控裁决及门禁

正式状态维持：**BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED**。

Codex 子任务：CODEX_VALIDATION_REWORK_REQUIRED，已完成交付并由 GPT-6.2 复核。主控未给出设计 READY、独立审核 PASS、负责人 FINAL_PASS 或冻结裁决。

下一步建议是修订 RECOVERY_TAIL 同进程责任设计及模型，并分别修复 MR2 项和 MR3 项；但本次不启动该工作。DeepSeek 新整改、独立审核、R5-B、FE-004、设计/代码冻结、合并 main、创建 tag 均未授权。当前不任命下一执行模型；等待负责人另行授权后再按额度及独立审核关系动态分配。

本次 GPT-6.2 仅完成只读证据复核、主控裁决报告和动态任务书归档。未修改生产源码、BE-009 冻结协议、公共契约、原测试、候选模型或前端；未启动其他模型整改。

本事件归档后，GITHUB_SYNC_PENDING = NONE（仅本次报告/动态任务书归档范围）。main、dev/be-009、dev/fe-003 均未被本次主控归档修改。


## 2026-12-11 Opus 5.5 限定设计子任务分配与授权（BE-010-F07-R4-MR3-P1-01-OPUS-DESIGN-ASSIGNMENT-01）

### 1. 负责人授权与任务身份

- 负责人原始授权依据（2026-12-11 当前对话）：“我opus5.5还有少量额度，你可以先拆一部分量少的比较困难的，我先让opus5.5设计”；随后明确要求提供可执行提示词。
- 任务 ID：`BE-010-F07-R4-MR3-P1-01-DESIGN`；归属主任务：`BE-010-R5-A2-F07-R4`。
- 分配时间：2026-12-11 09:18（Asia/Taipei；具体执行启动时间待 Opus 回报）。
- 分配者/项目主控：GPT-6.2；模型额度 UNKNOWN。
- 新执行者：Opus 5.5（按负责人指定模型名称；实际平台选型、供应商路由、精确实例/子型号待执行时核验，未核实前不得声称已验证）。额度状态：负责人报告“少量”；精确剩余额度 UNKNOWN。
- 原 F07-R4 设计/模型候选执行者：DeepSeek 4.1 Flash 1017（历史候选执行角色保留；本事件不向其分配新任务，也不撤销其历史贡献）。
- Opus 新角色：仅作为 MR3-P1-01 的限定设计方案贡献者；不担任项目主控、生产实现者、独立审核者或最终裁决者。
- 独立审核者仍为 UNASSIGNED；Opus 参与本子任务设计后，不得审核本子任务自身产出的设计或由其修改的候选。独立审核关系不得被本分配改变。

### 2. 固定交接基线

- 本次分配前规范分支：`dev/be-010`。
- 本次分配前完整远端 HEAD：`d655481180d3b67cd9bf956ae51097e231af9ace`。
- 固定设计候选：`0ddc4faef9d007a72a7d943acf788b874ed232f4`。
- BE-010 R4 固定生产源码：`5d380120cdb4b39801c2265f0858feb801f1a508`。
- BE-009 冻结代码：`03c64fc6e1057c9cee8c813450d1b43b447384f4`。
- Codex 原始专项验证证据归档：`6aac6a7ec5d6dbf546448965f362a5804d5a81f7`。
- GPT-6.2 主控复核报告：`990afa7892909308cc326fd1045596284d451a58`。
- 当前动态任务书：`reports/backend/BE-010-R5/TASK-A2-REVIEW-REWORK.md`。
- 当前状态：`BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED`；`MR3-P1-01` 与 `MR3-P2-01` OPEN；原 `MR2-P1-01～03`、`MR2-P2-01` 均保留。

### 3. 授权范围（仅设计分析）

Opus 仅获准对 **MR3-P1-01：同进程 UNCERTAIN final 采纳后，在仍为 BACKGROUND 时错误开启新 offline/新额度并产生钓鱼收益** 进行小范围、高难度设计分析，并形成一份明确标注为非权威、待 GPT-6.2 主控复核的设计提案。

唯一允许新增的交付文件：
`reports/backend/BE-010-R5/F07-R4/OPUS_MR3_P1_01_RECOVERY_TAIL_DESIGN_PROPOSAL.md`

允许：
- 只读检查已固定源码、模型、任务书、状态转换规范、验证轨迹和物理存档证据。
- 分析同进程 RECOVERY_TAIL 的责任状态、所有者、开始/结束边界、状态转换、HIDE/SHOW/恢复中断交错、三槽提交不确定结果和防止重复/遗漏的必要条件。
- 提出最小状态机、伪代码、关键不变量、反例轨迹、设计级验收矩阵、明确假设与未解决问题。
- 将正常 COMMITTED 路径的 WORLD_ONLY 尾部（MR3-P2-01）作为接口边界/相邻风险说明，但不得扩展为解决 MR3-P2-01 的独立设计任务。
- 引用实际读取到的文件路径、固定 SHA、代码行号/函数及证据路径；无法核验处标 UNKNOWN/NOT_VERIFIED。

### 4. 明确禁止

- 不得修改生产源码、原测试、参考模型源码、公共契约、配置、BE-009 冻结协议、冻结代码或任何已批准基线。
- 不得修改 `STATE_TRANSITION_SPEC.md`、`R5_B_DESIGN_BASELINE.md`、原任务书、主控报告、问题矩阵或其他权威文件；不得关闭/改写 MR2/MR3 缺陷。
- 不得处理 MR3-P2-01 的完整修复设计；不得重新打开或扩大负责人已接受的特殊跨重启限制，不得宣称严格跨重启保证。
- 不得更改一次性 target 锁定、allowance/deadline/extension 规则、现有离线收益规则、报告合并规则或广告资格规则。
- 不得执行生产实现、DeepSeek 新整改、Codex 工程验证、独立审核、R5-B、FE-004、设计冻结、代码冻结、合并 main、创建 tag。
- 不得将 Opus 设计提案视为正式设计、负责人决策、任务通过或实现授权。
- 不得修改本动态任务书；该文件由 GPT-6.2 主控唯一维护。

### 5. 交付与 Git 要求

- 唯一规范分支：`dev/be-010`。
- Opus 开始前必须确认实际远端 HEAD 精确等于本事件归档提交完成后由 GPT-6.2 提供的完整 SHA；若分支漂移必须停止，不得自动跟随或重基。
- 仅新增上述唯一提案文件；不得修改或删除任何已有文件。
- 工作完成后必须正常提交 Git 并推送 `dev/be-010`；不得 amend、rebase、force push 或创建其他分支/tag。
- 推送后必须重新读取远端 SHA，确认远端 HEAD 与本地提交一致；检查 clean 工作区，并报告完整提交 SHA、唯一父提交 SHA、文件变更清单、测试/检查结果（本任务不应修改或运行生产测试）、模型身份及额度（未知填写 UNKNOWN）。
- 若 Opus 环境不能访问 GitHub、权限不足、基线漂移或无法安全提交推送，必须标记 `GITHUB_SYNC_PENDING`，提供完整提案和待归档说明；不得声称已同步。

### 6. 完成状态与后续门禁

- 当前已完成：任务范围拆分、Opus 设计贡献者角色与边界定义、固定交接基线登记。
- 当前未完成：Opus 实际设计执行、提案文件交付、Git 提交/推送、GPT-6.2 主控复核。
- Opus 交付后由 GPT-6.2 复核并决定是否采纳、要求补充或拒绝；不自动进入 DeepSeek 实现阶段。
- DeepSeek 新整改、独立审核任命、R5-B、FE-004、冻结、main 合并、tag 仍需分别取得负责人授权。


### 7. 增量归档与额度中断交接补充（BE-010-F07-R4-MR3-P1-01-OPUS-CHECKPOINT-01）

- 负责人本次要求原文：“提示词里再增加一部分内容，由于我不确定额度够不够，让他过程中留档，万一额度不足以完成时，其他模型可以接手”。日期 2026-12-11 Asia/Taipei，精确时分 UNKNOWN。授权依据为本条对既有 Opus 专项任务的明确补充。主控 GPT-6.2 不变；指定设计贡献者 Opus 5.5 不变，实际选型待核验、额度少量（负责人自述）且精确额度 UNKNOWN；不任命继任者，不改变独审关系。当前尚无 Opus 执行或交付证据。
- 本补充仅改变前述 §5 的交付节奏及同一文件的后续写入方式：允许在唯一交付文件 OPUS_MR3_P1_01_RECOVERY_TAIL_DESIGN_PROPOSAL.md 内分阶段保存并正常提交推送，第一笔只新增该文件，后续检查点允许更新该文件但须保留可追溯的检查点历史；不新增其他文件，不改动态任务书、候选、冻结规则、生产、测试或其他权威文件。所有检查点仍为非批准草案；原设计范围和禁止事项不变。
- 执行前按 PM-002 §5 核对负责人当次确认：自本补充归档完成后实际远端 HEAD 至实际接手，无未同步撤销、缩权、角色/授权变化或影响任务的关键决定，未同步事项 NONE；并核验实际选型 Opus 5.5。当前确认尚未取得，状态 AUTHORIZED_PENDING_HANDOFF_CONFIRMATION / NOT_STARTED，确认及其必要远端归档前只读，不开始设计或写入提案。本次补充归档 SHA 由外部读回提供，不自引用。
- 检查点顺序建议 CP0：接手声明、来源索引、已知限制、工作清单；CP1：冻结约束、真实反例与源码根因；CP2：最小责任状态及 UNCERTAIN 采纳/未采纳转换；CP3：伪代码、HIDE/SHOW/重复恢复交错与反例；CP4：不变量、负控制、验收矩阵与相邻问题边界，最终自查。优先尽早形成 CP0、CP1；任一关键子结论完成或准备长分析前即保存，不得等全部完成才写档。每阶段按实际进展增量提交、非 force 推送并读回，上一笔经核验的自有检查点作为下一笔父基线；如额外远端变更、权限冲突或核验不符，停止，保留原件，不自行 rebase/覆盖。开始前和每笔提交前确认授权有效及工作区安全。
- 同一提案文件内始终保留可恢复的交接区：任务/实际模型/实例或 UNKNOWN、时间、额度状态、固定业务 SHA 与来源定位、阶段编号与 DRAFT_IN_PROGRESS / PAUSED_QUOTA / READY_FOR_MASTER_REVIEW 等交付状态、已完成与未完成清单、已证实事实/暂定推论/被否决方案及理由、具体转换和伪代码（有则保存）、未验证假设、开放问题、原始证据定位、下一步最小动作、禁止事项及独审影响；最新实际提交和远端读回结果在外部报告或下一次检查点记录，不自引用。保留历史阶段记录，避免用最终摘要替代证据。
- 若额度不足或预见上下文中断，优先停止扩展分析，立即写入当前真实结果及未完成项，标 PAUSED_QUOTA（或实际原因），正常提交、推送、读回后停止。若突然终止无法操作，以最后一次已核验的远端检查点为恢复材料，未提交分析不得假定存在；若推送失败标 GITHUB_SYNC_PENDING 并报告本地 SHA、路径、待同步内容及恢复条件。不得把部分完成、暂停或自评通过当作设计完成。
- 继任模型由负责人或其明确授权的主控另行分配，接手前须按 PM-002 归档角色变更、实际模型、额度、已完成/未完成、交接完整 SHA、未同步事项及独审关系，并远端核验；继任者从 main PROJECT_CONTEXT.md、现有动态任务书、最后核验的提案检查点及固定依赖恢复，不重做已有充分证据的工作，不自动继承前一模型的未验证推论，不自动执行。设计参与者均不得充当其参与候选的独立审核者。
- 本补充不授权 MR3-P2-01 全量设计、MR2 改动、任何模型实现、独审、R5-B、FE-004、冻结、合并或 tag。正式父任务仍 BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED。主控仅在全部设计交付后按原门禁复核；过程检查点可用于恢复，不构成通过或批准。归档范围仅本动态任务书追加，保留全部历史。


## 2026-12-11 Opus 5.5 额度耗尽后 DeepSeek 接手 F07-R4 全部剩余设计（BE-010-F07-R4-DEEPSEEK-DESIGN-TAKEOVER-01）

### 1. 负责人授权与交接事实

- 负责人本次明确授权原话（2026-12-11，Asia/Taipei，精确时分 UNKNOWN）：“可以，我不知道opus进行到哪里了，目前额度也用完了，你直接给我提示词，让deepseek接手”。本事件据此记录 DeepSeek 接手及完成 F07-R4 剩余设计工作的授权。
- 原专项任务：\`BE-010-R5-A2-F07-R4\`；沿用既有规范分支 \`dev/be-010\` 和动态任务书，不创建新任务分支或竞争性状态账本。
- 前任限定设计贡献者：Claude Opus 5.5 Medium（用户截图中可见模型选择）；界面报错 \`Third-party quota reached\` / \`Baseline model quota reached\`，用户确认额度已耗尽。精确供应商路由、会话 ID、剩余额度、最后本地工作区状态 UNKNOWN。
- Opus 原定交付文件 \`reports/backend/BE-010-R5/F07-R4/OPUS_MR3_P1_01_RECOVERY_TAIL_DESIGN_PROPOSAL.md\` 在本次主控对实际远端 \`dev/be-010 @ 399e53c5956373478fc56eaf0741e086f4e05209\` 的读取中返回 NOT_FOUND；因此**没有可确认的已推送 Opus 检查点**。此事实不证明 Opus 没有本地/未推送草稿。GPT-6.2 未检查家庭电脑或 Opus 本地工作区，记为 \`NOT_RUN\`；Opus 已完成工作及未推送内容一律 \`UNKNOWN\`，不得猜测或补写。
- 新执行者：负责人指定 \`DeepSeek 4.1 Flash 1017\`。本事件角色为本轮 F07-R4 **唯一剩余设计与设计级参考模型执行者**，实际运行模型/路由/会话须由 DeepSeek 在接手时据实声明；未核验前标 \`DESIGNATED_MODEL / ACTUAL_IDENTITY_PENDING\`。额度状态 \`UNKNOWN\`。
- 项目主控继续为 \`GPT-6.2\`；实际额度 UNKNOWN。独立审核者继续 \`UNASSIGNED\`。DeepSeek 不得担任自己参与设计/模型修改候选的独立审核者。Opus 因额度耗尽不再承担本轮活动任务；其历史参与记录保留。
- 本次为明确的角色变更及剩余设计范围重新分配，不把 DeepSeek 的旧执行身份当成永久岗位；旧 Opus 子任务分配历史不覆盖、不删除。

### 2. 交接基线与固定依赖

- 本次分配前完整远端 HEAD：\`dev/be-010 @ 399e53c5956373478fc56eaf0741e086f4e05209\`；父提交为 \`cb72fc9ab0d67488591e353daf634fd4502cd7ae\`。
- 本次读取的 \`main\` HEAD：\`e91c378c6051a9a2974a8b537e51598c281bdb0d\`；\`dev/be-009\`：\`f152de61fd5a4adeba14991e5dc3489d92eb0105\`；\`dev/fe-003\`：\`1df727d46759f5e0427a20c6e6f21c13722fa571\`。远端 refs API 返回 52 个 heads。
- 固定 F07-R4 设计候选：\`0ddc4faef9d007a72a7d943acf788b874ed232f4\`。
- 固定 BE-010 R4 生产源码：\`5d380120cdb4b39801c2265f0858feb801f1a508\`。
- 固定 BE-009 冻结代码：\`03c64fc6e1057c9cee8c813450d1b43b447384f4\`；\`dev/be-009\` 归档 HEAD 不得冒充冻结代码 SHA。
- 原 F07-R3 候选：\`71fd39334a3b7da2ac527095d08a06cd82634ef2\`。
- F07-R3 原始独立审核报告：\`reports/backend/BE-010-R5/F07_R3_INDEPENDENT_REVIEW_REPORT.md\`，Blob \`fae79e838be05b443145b1843dc8ee7524ef72ed\`。
- F07-R4 静态任务书：\`reports/backend/BE-010-R5/TASK-F07-R4.md\`，Blob \`9126df6c7d1eda917505d7632b84fd78082ca33d\`。
- GPT-6.2 最新主控复核：\`reports/backend/BE-010-R5/F07-R4/FROZEN_COMPAT_CODEX_MASTER_REVIEW.md\`，Blob \`397b5daa6010be500934ca435606d4b5b42b9a65\`（其文件提交身份仍按实际 Git 历史读取）。
- Codex 冻结兼容验证证据归档：\`6aac6a7ec5d6dbf546448965f362a5804d5a81f7\`。
- 本动态任务书路径：\`reports/backend/BE-010-R5/TASK-A2-REVIEW-REWORK.md\`；本事件只追加本文件。原始 12 REV、14 INV、R4-G01～G10、全部历史观察、证据限制和 NOT_RUN 继续有效。

### 3. 本次负责人授权的完整剩余设计范围

DeepSeek 接手并完成 F07-R4 仍未解决的全部设计与设计级参考模型工作，严格限于原 \`TASK-F07-R4.md\` §2～§10 的设计/模型交付范围及本事件明确纳入的最新主控问题：

1. **MR3-P1-01**：同进程 UNCERTAIN final 被物理恢复采纳后仍处于 BACKGROUND，错误创建新 offline/新额度并产生额外钓鱼收益；设计 RECOVERY_TAIL 责任模型及合法在线边界。
2. **MR3-P2-01**：final 正常 COMMITTED 后下一次 SHOW 未将 3,000ms WORLD_ONLY 恢复尾推进并持久化；必须与 P1 责任分离且不得把 WORLD_ONLY 计入离线收益。
3. **MR2-P1-01**：候选设计允许同会话修改已确认 target，与 BE-009 / BE-010 R4 不可变 target 约束冲突。
4. **MR2-P1-02**：NEWGEN 旧档报告/经济资格隔离不足；必须区分同档恢复、时钟世代变化与真实删除后新开局。
5. **MR2-P1-03**：报告/会话身份分配及 GOLD 一次性键存在碰撞风险。
6. **MR2-P2-01**：独立 oracle 对真实生命周期、HIDE/SHOW、锁、OFFLINE/WORLD_ONLY 责任、累计器、报告身份和 ledger 截断的判定覆盖不足。
7. 重新审查并闭环原 F07-R3 独审提出的 **12 项 REV（原 6 P1、6 P2）** 与 **14 项 INV-T01～T14**，保持每项原始缺陷身份、原反例、相邻合法对照、历史处置和证据边界；不因新问题修复自动关闭历史问题。
8. 重新审查 F07-R4 全部 **R4-G01～G10**，按固定任务书要求形成可复现的设计级参考模型、独立 oracle、负控制、事件枚举/覆盖证据、文档与未来工程验收映射。原任务已完成部分可复用，但须核对源码/模型/证据身份和真实覆盖，不得盲信执行者自评。
9. 整合时间坐标、生命周期责任、广告请求证据、报告合并、存档恢复、经济累计器、跨业务日/GOLD 资格和冻结兼容性，形成一致且可判定的唯一待审批设计。

以上是设计及设计级参考模型工作，不是生产业务实现。

### 4. 设计方向及不可修改约束

- 负责人已接受方案 A：保持 BE-009 冻结存档协议、一次性 target 锁定及现有收益规则。
- 负责人接受 \`RECOVERY_TAIL\` 作为**待工程验证的同进程责任设计方向**；不是已冻结规则或实现事实。
- 负责人接受现有冻结冷启动合成规则造成的已披露特殊跨重启风险；不得将其解释为严格跨重启保证，不得通过修改 BE-009 协议在本轮解决。
- 必须保持 BE-009 冻结代码 \`03c64fc6e1057c9cee8c813450d1b43b447384f4\` 的三槽存档、恢复/删除、校验、revision 和确认语义；不得修改冻结源码、协议、原测试或公共契约。
- 保持一次性 target 锁定、allowance/deadline/extension 规则、现有离线收益公式、报告身份/合并规则及广告资格规则。若发现必须修改冻结规则/产品规则才能满足设计，停止并标 \`DESIGN_BLOCKED / OWNER_DECISION_REQUIRED\`，不得自行改规则。
- 现有 OBS-01/02/03/OBS-REW-01、MODEL_PARTIAL、全部历史证据限制、历史归档时序偏差和 NOT_RUN 必须保留；负责人接受的特殊跨重启限制只按其精确范围记录，不推定其他 OBS 已关闭。
- MR2/MR3 项目只有在逐项给出反例、修订、合法对照、oracle 与证据后，才可由 DeepSeek 标记为设计层已处理；最终缺陷关闭及门禁裁决由 GPT-6.2 主控复核，不能自评裁决。

### 5. 执行者唯一写入范围

严格沿用 \`TASK-F07-R4.md\` §7～§8 既有白名单，不扩大：

- 七份待审批设计文档：\`reports/backend/BE-010-R5/R5_B_DESIGN_BASELINE.md\`、\`PROPOSED_TIME_MODEL.md\`、\`TIME_COORDINATE_PROOF.md\`、\`BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md\`、\`LIFECYCLE_TRANSITION_DESIGN.md\`、\`INVARIANT_VERIFICATION_MATRIX.md\`、\`IMPLEMENTATION_ACCEPTANCE_PLAN.md\`。
- F07-R4 专项目录中的设计报告、状态转换规范、契约追踪、缺陷矩阵、模型验证报告、未决事项，以及 \`F07-R4/model/\` 下的设计级模型/验证器/测试和 \`F07-R4/evidence/\` 下本轮新生成的原始证据。
- \`R5_B_DESIGN_BASELINE.md\` 继续作为**唯一设计入口**；其他文档为被其明确引用的支持材料，不得新建竞争性权威入口。
- \`reports/backend/BE-010-R5/TASK-A2-REVIEW-REWORK.md\` 是 GPT-6.2 主控维护的动态任务书，DeepSeek 不得修改；\`TASK-F07-R4.md\` 是静态验收任务书，DeepSeek 不得修改或降低验收标准。
- \`FROZEN_COMPAT_CODEX_MASTER_REVIEW.md\`、\`PC01_04_MASTER_REVIEW_REPORT.md\`、原 F07-R3 独审报告、历史原始证据和既有审核报告均只读；不得改写历史报告。
- 禁止修改生产源码（包括 \`packages/game-*\`、\`apps/\`）、生产/原始测试（包括 \`tests/backend/\`、\`tests/frontend/\`、\`tests/integration/\`）、\`packages/contracts/\`、\`docs/\`、\`config/\`、根构建/锁文件、前端文件、BE-009 冻结协议/代码/原测试及其他任务文件。
- 模型源码和测试仅可在 \`reports/backend/BE-010-R5/F07-R4/model/\` 下；不得加入生产构建或生产依赖。只读运行既有冻结测试可在隔离临时工作区进行，不得改原测试。

### 6. Opus 未知进度及本地材料保护

- 远端不存在 Opus 原定提案文件；本地未推送材料状态 \`UNKNOWN / NOT_RUN\`，不得宣称 Opus 没有任何工作，也不得虚构检查点。
- DeepSeek 在任何写操作前，必须非破坏性检查其可访问的相关本地工作区：当前分支、HEAD、ahead/behind、status、untracked、stash，以及 Opus 可能留下的目标文件/草稿。不得 reset、clean、checkout 覆盖、stash drop、删除、改名覆盖或批量格式化。
- 若发现疑似 Opus 未提交/未推送材料：原位只读检查，记录路径、大小、时间、SHA-256、Git 状态和来源；不得覆盖或移动原件。仅可复制到独立临时审阅区用于读取，且复制不等于正式归档/可信证据。核对后决定是否把可验证内容吸收进本轮设计；保留来源与不确定性。
- 若本地工作区有其他未提交改动或无法安全隔离，停止对该工作区写入；使用独立临时 clone/worktree 从固定远端基线开展工作，不得覆盖家庭电脑已有材料。GPT-6.2 未检查本地状态，当前为 \`NOT_RUN\`。

### 7. 增量检查点与 Git 同步（强制）

采用 CP0～CP4 增量归档；有价值的结论形成后立即保存，不得等待全部设计完成：

- CP0：接手声明、来源索引、实际模型/额度、工作区保护结果、Opus 远端/本地材料状态、固定 SHA、已完成/待办清单。
- CP1：固定源码调用链、所有 MR2/MR3 与原 12 REV 根因/证据、BE-009 冻结约束和已接受限制。
- CP2：RECOVERY_TAIL 与 WORLD_ONLY/offline 分离的统一责任模型、target/session/report 身份、NEWGEN 隔离和经济累计器规则、状态转换表。
- CP3：完整伪代码、事务确认/UNCERTAIN、HIDE/SHOW/重复恢复/中断/迁移交错、独立 oracle、不变量与负控制。
- CP4：事件枚举、覆盖/去重证明、14 INV 与 12 REV 矩阵、R4-G01～G10 逐项自验、文档一致性、未来 R5-B 验收映射和最终交接。

每个检查点：
1. 更新允许的交付文件，保留之前的有价值内容和证据历史；
2. 检查实际变更路径、文件所有权及受保护路径零差异；
3. 在 \`dev/be-010\` 最新已核验 HEAD 上正常单父提交；
4. 推送远端，不得 amend/rebase/force push；
5. 独立重新读取远端分支 HEAD、提交和变更文件，确认一致；
6. 报告完整 commit SHA、parent SHA、远端 HEAD、文件变更和 clean 状态；
7. 再进入下一检查点。

如果远端 HEAD 漂移、预期 SHA 不符、提交冲突、授权/角色发生变化或工作区存在未解释改动，停止并报告；不得自动跟随、rebase、覆盖或 force push。

额度不足/上下文即将中断时，优先把当前有效成果、已验证事实、假设、未决问题和下一步最小动作写入既有交付文件，标记 \`PAUSED_QUOTA\`，提交、推送、读回后停止。若无法同步，标 \`GITHUB_SYNC_PENDING\`，提供本地 SHA/路径/待同步内容，不得虚报。

### 8. 接手确认门禁（PM-002 §5）

本次负责人已明确授权 DeepSeek 接手及完整剩余设计范围，但没有在本条消息中明确声明从最新远端 HEAD 至实际接手无未同步撤销/缩权/角色/授权变更及其他关键决定为 NONE。因此：

- DeepSeek 启动后先只读核验 main、PM-002、完整 refs、dev/be-010 和所有固定依赖；核实指定模型的实际运行身份。
- 先只读检查本地工作区及 Opus 材料，不进行设计文档/模型写入。
- 向负责人展示本次交接凭证，明确询问：“是否确认自 \`dev/be-010 @ 399e53c5956373478fc56eaf0741e086f4e05209\` 最后核验至本次 DeepSeek 接手，无未同步撤销、缩权、角色/授权变更及影响本任务的关键决定；未同步事项是否为 NONE？”负责人确认前保持 \`AUTHORIZED_PENDING_HANDOFF_CONFIRMATION / READ_ONLY\`。
- 如负责人列出未同步事项，逐项核对、追加到本动态任务书并远端核验；若授权撤销/缩权，立即停止受影响工作。不得把当前远端 HEAD 仍一致当成没有聊天外或离线变更的证明。
- 获得负责人确认且必要事件完成远端归档后，方可开始 CP0 设计留档和后续工作。

### 9. 独立审核关系与完成门禁

- DeepSeek 为本轮设计及设计级模型执行者，不是独立审核者；GPT-6.2 为项目主控/预审者，不是独立审核者。
- 独立审核者保持 \`UNASSIGNED\`，必须由负责人之后另行直接指定。Opus 已实质参与本候选设计，也不得审核本候选。
- 只有完成全部获授权设计/模型交付并满足原任务书 R4-G01～G10 后，DeepSeek 才可报告候选 \`BE-010_F07_R4_DESIGN_READY_FOR_REVIEW\`；若有必要缺口/约束冲突则如实 \`REWORK_REQUIRED / DESIGN_BLOCKED / MODEL_BLOCKED / EVIDENCE_BLOCKED\`。不得为通过 Gate 降低原验收。
- 本轮结束后停止，交 GPT-6.2 主控复核；不自动进入独立审核或任何后续实施。

### 10. 明确禁止及停止条件

本事件不授权：生产源码修改、原始/生产测试修改、BE-009 冻结协议/代码/公共契约修改、正式产品规则或数值变更、R5-B 生产实施、FE-004、独立审核、设计/代码冻结、main 合并、tag、其他任务或分支。

若设计必须改变冻结协议、公共契约、产品规则或超出 §5 白名单，立即停止并给出最小冲突及待负责人裁决项，不得自行扩权。

本事件归档范围仅为在原动态任务书追加本角色/范围/交接事件；不修改静态任务书、生产源码、原测试、冻结协议、公共契约、前端、main 或其他分支。当前父任务仍 \`BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED\`。本事件归档后，接手确认未完成前不得进入依赖本次角色变更的实质设计阶段。


## 2026-12-11 DeepSeek 接手确认：未同步事项 NONE（BE-010-F07-R4-DEEPSEEK-HANDOFF-NONE-CONFIRMATION-01）

### 1. 负责人明确确认

- 负责人于 2026-12-11（Asia/Taipei；精确时分 UNKNOWN）在当前项目对话中直接回复：**“确认NONE”**。
- 该确认对应的完整门禁范围为：自 dev/be-010 @ 0c224e8a3202604f4923e7308e2a176a46049f40 最后核验至本次 DeepSeek 接手，无未同步撤销、缩权、角色/授权变更及影响本任务的关键决定；未同步事项为 NONE。
- 确认依据为负责人本人直接确认，不是 DeepSeek 从仓库状态推断。DeepSeek 之前报告“存在未同步事项”的唯一来源是上一轮接手确认界面/选项值；DeepSeek 已明确撤回该判断，承认没有独立证据支持。
- 该确认解除本事件的接手只读门禁。它不扩大原任务范围，不授权任何生产实施、独立审核、冻结、合并、tag 或其他任务。

### 2. 接手核验报告状态

- DeepSeek 已报告其只读核验：远端 dev/be-010 @ 0c224e8a3202604f4923e7308e2a176a46049f40；main、dev/be-009、dev/fe-003 与固定依赖 SHA 一致；52 个 heads 已枚举；7 个固定 SHA 均可读。
- DeepSeek 报告可访问的五个本地工作区均 clean，无 stash、未跟踪文件、未推送提交或悬空提交；Opus 设计提案远端 NOT_FOUND。家庭电脑其他位置未检查，保持 NOT_RUN / UNKNOWN。
- 上述本地检查结果属于 DeepSeek 的执行者报告，本主控未直接检查用户本地设备；不得扩大解释为所有本地路径均不存在 Opus 材料。
- DeepSeek 报告已建立独立只读工作区 E:/idle-fishing-f07r4-ds，detached @ 0c224e8。该路径及本地状态由执行者自报，主控未直接访问核验。
- DeepSeek 指定模型为 DeepSeek 4.1 Flash 1017；其自报宿主 QoderCN / Qoder Desktop，底层实际模型身份、供应商路由、会话额度 UNKNOWN。主控不将宿主名称视为底层模型身份的独立证明。

### 3. 门禁解除及后续状态

- 接手确认：PASS。
- 未同步事项：NONE。
- 接手只读门禁：解除。
- DeepSeek 可在原授权白名单及既有任务范围内从 CP0 归档/核验继续，随后执行 CP1～CP4 剩余设计和设计级参考模型工作；必须遵守原增量检查点、Git 提交、推送、远端读回要求。
- 本次确认不等于 CP0 设计成果已由主控验收，也不等于设计通过。CP0 的具体完成情况及证据仍须由 DeepSeek 提交，GPT-6.2 后续复核。
- 角色保持：GPT-6.2 主控；DeepSeek 4.1 Flash 1017 为本轮设计及设计级模型执行者；独立审核者 UNASSIGNED；Opus 5.5 因额度耗尽暂停，不再承担本轮活动任务。
- 父任务状态仍为 BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED，直至完整设计交付并经 GPT-6.2 主控裁决。所有历史观察、证据限制、NOT_RUN、MODEL_PARTIAL、归档时序偏差及已接受跨重启限制继续保留。

### 4. 授权边界再次确认

- 允许：原 F07-R4 任务书白名单内的设计文档、设计级模型、模型测试及证据增量更新；CP0～CP4 阶段性提交和推送 dev/be-010。
- 禁止：生产源码、生产/原始测试、BE-009 冻结协议/代码/测试、公共契约、产品规则、前端、main、其他任务分支；禁止 R5-B 生产实施、FE-004、独立审核、冻结、合并 main、创建 tag。
- 如遇冻结协议、公共契约、产品规则冲突或写入白名单外文件，立即停止并提交主控裁决，不得自行扩权。

本事件仅追加负责人接手确认及门禁解除记录，保留之前的待确认记录和完整历史，不覆盖、不删除任何既有授权记录。


## 2026-12-11 F07-R4 MR2/MR3 交付收件与 RV0 工程身份核验（BE-010-F07-R4-MR2-MR3-MASTER-RV0-RECEIPT-01）

- 负责人提供 DeepSeek CP0～CP4 完成报告与续作回执，并说明：“我查看了下，当时deepseek因为网络波动中断过，我让他继续任务，这是继续任务的回执”。记录日期 2026-12-11 Asia/Taipei；精确时分 UNKNOWN。本事件确认补充提交来源与收件身份，不推断新的生产实施授权、独审任命或负责人最终裁决。
- 主控 GPT-6.2；设计执行者指定 DeepSeek 4.1 Flash 1017（执行者自报宿主 QoderCN/Qoder Desktop，底层实际型号/路由/会话额度 UNKNOWN）；独审 UNASSIGNED。Opus 因额度暂停，未发现远端交付或已核实实质贡献；此前“已实质参与”措辞不准确，改为参与历史/实质贡献 UNKNOWN，后续独立性须核验，不直接任命。
- 固定候选 CP4 6ed58cd21287b464fa48a3c90e6c1da2c6e1568d，最终收件候选 b1531e9117e9c9fbc6562c6eb09fb63b1f0fdd7f（直接单父 CP4）。CP0 ccc680e205241a6f560f3b28956171dd87fa2cf5 → CP1 0bd84c66f71287fe368d39badf109bcee00498ec → CP2 9147b74232ce70707a1161e38c7c3630350e08a1 → CP3 ccf42dee65b1d44df93de25a638661bb04956ea3 → CP4 → 最终候选；首父为 7eca5c0272abcd2d9a425b9e81dbdabe8211076d。补充提交含 GEN-01 场景强化与原始日志补齐，非纯文档归档；审核必须固定最终候选，不以 CP4 代替。
- 实际远端 52 heads；main e91c378c6051a9a2974a8b537e51598c281bdb0d，dev/be-009 f152de61fd5a4adeba14991e5dc3489d92eb0105，dev/fe-003 1df727d46759f5e0427a20c6e6f21c13722fa571 均不变。7eca5c0 至 CP4 36 文件 +16896/-436；至最终候选 39 文件 +17907/-437；CP4 后变更15文件。路径均在既有设计/模型/证据范围。最终候选完整递归树未截断、3832 个 blob 文件；与固定 R4 源码 5d380120cdb4b39801c2265f0858feb801f1a508 的完整树比较，packages/config/docs/tests/apps 零差异。source-identity 15/15 Git Blob 匹配；evidence/rework-mr2-mr3/ 12 文件存在（清单覆盖11项）。FINAL_HANDOFF_REPORT.md Blob fe3869aaff5e3d8d2c94dbaaecbb957721e2172a，DESIGN_EXECUTION_CHECKPOINTS.md Blob 8526ae751ba4d0f0b12c5ab8ff9ce6655889630f，报告已实际读回。
- DeepSeek 报告 11/11 SHA256 字节复算、30/30 文档链接、模型/测试全量复跑、工作区 clean 等；当前主控只核验上述远端身份、树及文件存在性，尚未独立复算该11项 SHA256、执行模型或检查本地工作区/全部链接（NOT_RUN）。不以文件身份证明模型正确。网络中断后继续的具体会话/接手确认时序尚未独立核验，不推定违例或已通过。
- RV0 工程身份核验完成；正式主控审核接手及关键裁决待负责人对本次固定候选和实际归档 HEAD 的 PM-002 §5 确认；之前的 NONE 适用于 DeepSeek 既往接手，非本次主控复核凭证。RV1～RV6 尚未执行；候选执行者自评 DESIGN_READY_FOR_REVIEW 已收件，父任务仍 BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED，未经主控复核不得升级。
- 保留所有 MR2/MR3、原12 REV/14 INV、候选新增T15/T16、G01～G10、历史 OBS、证据限制、MODEL_PARTIAL、NOT_RUN；不启动独审、生产实现、R5-B、FE-004、冻结、main 合并或 tag。此次仅主控追加收件与只读 RV0 核验，不修改候选。

### 历史主控证据口径纠正（追加，非追溯改写）

- 对 31e8e83e16302aa355cb3ee5822e8de5cbf55755 中 BE-010-F07-R4-CODEX-VALIDATION-EVIDENCE-SYNC-01 的收件陈述进行更正：主控此前关于已实际收到并检查 output.zip、ZIP 字节数/外层哈希/条目数、亲自完成1242/1242逐文件 SHA256 复算及路径/敏感信息预检的断言没有实际可核验的附件检查依据，撤回这些作为主控已核验事实的表述，标 NOT_VERIFIED；不以当前远端文件存在追溯证明先前 ZIP 检查。原记录保留。真实证据来源为执行者交付报告及 6aac6a7ec5d6dbf546448965f362a5804d5a81f7 远端树、清单和已读取的原始材料；主控未完成全1242项独立复算。静态任务书证据目录条款为 §8，不是原事件写的 §6.5。
- 原 Codex 只读工程验证授权明确禁止提交/推送；后来证据归档 6aac6a7... 已实际发生并被读回，但本次尚未找到负责人明确追加的 Codex 写入/代归档授权，不把实际归档或主控指令当作事前授权。另 990afa7892909308cc326fd1045596284d451a58 新增主控复核文件的路径单独写入授权未明确核实。两项列 G01 历史治理偏差/授权证据缺口，待负责人处置；不删除真实证据、不回滚、不追溯治愈、不影响证据作为风险线索使用。
- 990afa7 后的历史主控 G01/G03/G08/G10 PASS 仅限该次接手/固定源码及 Codex 证据归档的已核范围，不能替代 36d2657a9ebf044d30872f5f5f905f7668826a3f 的候选门禁结论；G01 历史偏差保留，G03 当时仍存在 target/newgen 等冻结语义冲突，G08 仅部分证据，G10 只证明归档身份/范围而非全量主控复算。MR3-P2-01 的3秒为在线边界未确认 WORLD_ONLY 责任，不据此断言永久丢失。上一轮主控的实质结论足以判不通过，但不等于全项审计完成。
- 当前最终候选需重新验证，不能以历史纠正宣布技术问题关闭或追加新缺陷。上述纠正与收件均为既有动态记录内的必要追加，保留原授权和历史材料；实际归档 SHA 由外部远端读回报告。


## 2026-12-11 主控 RV1～RV6 接手确认（BE-010-F07-R4-MASTER-RV1-HANDOFF-01）

- 关联事件：BE-010-F07-R4-MR2-MR3-MASTER-RV0-RECEIPT-01；负责人本次对话明确要求继续固定候选审核，确认候选 b1531e9、当次主控接手其他未同步事项 NONE，并随后指示“那你开始审核RV1吧”“继续完成 r1”。日期 2026-12-11 Asia/Taipei；精确时分 UNKNOWN。既有主控角色不变，实际模型自述 GPT-6.2，平台子档位、额度、会话 ID UNKNOWN；设计者 DeepSeek，独审 UNASSIGNED，不构成独审任命。
- 固定候选 b1531e9117e9c9fbc6562c6eb09fb63b1f0fdd7f；归档前 dev/be-010 HEAD 3b0ef341dfe8808828276b31d409ef2fff385e60，直接父为固定候选；main e91c378c6051a9a2974a8b537e51598c281bdb0d，dev/be-009 f152de61fd5a4adeba14991e5dc3489d92eb0105，dev/fe-003 1df727d46759f5e0427a20c6e6f21c13722fa571；实际 refs 52。固定生产源码 5d380120cdb4b39801c2265f0858feb801f1a508；BE-009 冻结 03c64fc6e1057c9cee8c813450d1b43b447384f4。
- 原 RV0 工程身份核验完成；RV1～RV6 尚未完成，上一会话只读预检发现状态规范 §4.4.1 与 §4.11 迁移门控疑点，未裁决缺陷。本地工作区/测试复跑 NOT_RUN（连接器直接访问远端）。
- 允许主控按既有任务书及原授权进行固定候选设计预审、只读模型与证据核对、非破坏性验证及在本动态任务书追加必要审核记录；按 RV1～RV6 顺序推进，不逐阶段重复确认。RV1 重点 RECOVERY_TAIL。禁止修改候选、生产源码、测试、冻结协议、公共契约、产品规则、其他任务；不启动独审、R5-B、FE-004、冻结、main 合并或 tag。若出现授权变化、远端非预期漂移、冻结冲突或必要证据阻塞，按 PM-002 停止受影响工作。
- 父任务维持 BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED，直到主控复核并正式归档后续裁决。保留原缺陷、观察、历史证据限制及 NOT_RUN。负责人确认其他未同步事项 NONE；本接手记录须远端读回后解除该接手同步阻塞，实际归档提交由外部核验记录，不自引用。


## 2026-12-11 RV1 RECOVERY_TAIL 主控专项复核（BE-010-F07-R4-MASTER-RV1-RESULT-01）

- 角色 GPT-6.2 主控设计预审，非独审；固定候选 b1531e9117e9c9fbc6562c6eb09fb63b1f0fdd7f；接手归档 bd2b5d7a9077d1cfdaee9430e7de1cdcc7812384 已从实际远端读回；归档前 HEAD 同上。实际独立复跑、生产工程、工作区 NOT_RUN。本阶段采用固定源码静态路径推演及远端已生成场景轨迹核对，不把执行者运行证据冒充主控复跑。
- 原 MR3-UNCERTAIN 场景（scenarios.ts:763-804，evidence/rework-mr2-mr3/scenario-traces.json）记录一份报告 [12000,13500]、OFFLINE [12000,13300]、WORLD_ONLY [13300,13500] 与 [13500,27200]、nextObjectSeq=2、零广告奖励、原 claim OWNED / 后续 TAIL，最终 RUNNING；MR3-COMMITTED（807-842）记录一份报告 [1100,1600]、尾 [1600,4900] WORLD_ONLY、后续 TAIL，最终 RUNNING；两条报告轨迹 oracle 零违例。原路径静态方向合理，但两条终态仍有 hideQueue=1，非实际队列完全排空证明，不作缺陷正式关闭。
- RV1-P1-01（新增，建议 P1，STATIC_COUNTEREXAMPLE / OPEN）：旧 restore 在新 HIDE/SHOW 到达后仍能清除 tail 并发布 RUNNING，未消费的旧尾期间 claim 被转为新 offline。源：R5_B_DESIGN_BASELINE.md:155、BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md:110-111,147、STATE_TRANSITION_SPEC.md:135-142；模型 r4-model.ts:52-85（通知）、160-203（ensureOwnership）、132-135（resumeAdTime 版本不匹配直接 return）、412-414（推进）、503-522（RESUME/CONCLUDE/MIGRATE，无版本/claim/持久化门禁）。具体静态反例：取 MR3-COMMITTED 原事件前14步（含 START，C=4900，tail 存在，restore.showVersion=4，phase BACKGROUND）；追加 HIDE(m=1250,w=4950)、SHOW(m=1275,w=4975)，version=6、claim v5 未消费、time.mode=BA、claim.a 未证明；继续旧 RESTORE_STEP RESUME(1300,5000) 因版本不匹配跳过 resume，但外层仍转 CONCLUDE；CONCLUDE(1400,5100) 无广告；MIGRATE(1500,5200) 仅检查 visible && !offline，清 tail、phase=RUNNING，即使 hideQueue/claim/新 SHOW 仍待处理。再 DEQUEUE_HIDE(1550,5250) 找到 v5，因 tail 已无、a 未证明，openOffline(C=4900)，nextObjectSeq 2→3，分配新额度，违反“只有合法 RUNNING 后的新 HIDE 才可建新 offline”。此为源码逐步推演，不是实际执行输出；未声称已产生第二份报告或具体经济损失。需新增该交错及正常合法 RUNNING 后 HIDE 对照；合法边界须证明当前版本、尾提交和全部该边界之前 claim 责任，而非只看 visible。
- RV1-P2-01（新增，建议阻塞 P2，MODEL_EVIDENCE_GAP / OPEN）：规范 §4.4.1、§4.12 声称 WORLD_ONLY 尾提交失败/UNCERTAIN/隐藏交错可裁决；模型 START 直接调用 advanceWorldOnly 并更新 persistedThrough（r4-model.ts:412-414；engine-common.ts:13-25,80-88），没有待提交尾候选、确认结果、失败/采纳/未采纳/重复恢复路径。types.ts:144-147 只有 FINAL_IO，r4-model.ts:585-613 四结果只处理 final；enumerator.ts:71-76 仅枚举 final OK/UNCERTAIN_APPLIED。MUT-12 只能检测跳过推进，不证明真实尾提交失败安全。要求设计级模型明确 confirmed cursor 与候选、物理裁决四结果、HIDE/SHOW 与重复恢复，覆盖已确认尾不重复、未确认尾不提前 RUNNING；不改变冻结三槽协议。真实存储验证仍 R5-B NOT_RUN。
- RV1-P2-02（新增，建议阻塞 P2，SPEC_ORACLE_GAP / OPEN）：STATE_TRANSITION_SPEC.md:141-142 要求 tail 存在 DEFER、合法 RUNNING 后清除，§4.11 伪代码漏 tail。实际 migrateGate r4-model.ts:356-361 有 tail DEFER，不能据此断言直接迁移缺少守卫；但恢复 MIGRATE 步先清 tail 再 runMigrate，再设置 RUNNING（503-522），可绕过尾门禁；INV-T14 invariants.ts:311-328 未检查 prev.tail，INV-T16:365-386 只核对清除后 visible/RUNNING/!offline，未验证当前版本、全部 pending claim、persistedThrough 或持久化确认，不能独立检出 RV1-P1-01。要求统一规范/代码/oracle；迁移顺序、持久化和发布边界须有独立负控制，不以同状态自证。
- 补充观察（未单列正式缺陷）：FINAL_IO UNCERTAIN_APPLIED 立即标记 POST_FINAL_COMMITTED 并加入 reports（r4-model.ts:585-604），RECOVER 不改已有 tail.reason（400-410,719-726），与规范 UNCERTAIN_ADOPTED 采纳时绑定有差异；需在 RV1 缺陷整改或后续事务复核区分物理落盘与 history 确认。processReceipt 可能以 AD_MAPPING 推进（r4-model.ts:315-321）而 INV-T16 要求 tail 只 WORLD_ONLY；尚未构造可达轨迹，不认定新缺陷。冷启动合成例外仍按负责人已接受范围保留，不扩大保证。
- RV1 阶段结论：RV1_STATIC_REWORK_REQUIRED / 动态复跑 NOT_RUN。原 MR3-P1-01、MR3-P2-01 保持 OPEN，不能据原两场景通过关闭；新增三项为主控预审发现，非独审或负责人最终裁决；父任务仍 BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED。其余 MR2、12 REV、16 INV、历史 OBS、MODEL_PARTIAL、NOT_RUN 及 G01～G10 保留。RV2～RV6 未执行；不启动整改、独审、R5-B、FE-004、冻结、main 合并或 tag。本阶段仅追加动态任务书，固定候选未改。


## 2026-12-11 RV2 MR2 四项冻结兼容性主控专项复核（BE-010-F07-R4-MASTER-RV2-RESULT-01）

- 负责人当前对话指令“继续 RV2”，沿用已归档 RV1～RV6 接手及范围；主控 GPT-6.2，非独审，额度/子档位 UNKNOWN。固定候选 b1531e9117e9c9fbc6562c6eb09fb63b1f0fdd7f；前阶段归档 11f738b4c23271840c5cd33f5868c3cf60a55f79 已从实际远端读回；52 heads，main e91c378c6051a9a2974a8b537e51598c281bdb0d、dev/be-009 f152de61fd5a4adeba14991e5dc3489d92eb0105、dev/fe-003 1df727d46759f5e0427a20c6e6f21c13722fa571 不变。直接读取固定 R4 生产源码 5d380120cdb4b39801c2265f0858feb801f1a508 与候选设计、模型及已有轨迹；BE-009 冻结依赖 03c64fc6e1057c9cee8c813450d1b43b447384f4 不变。实际模型复跑、生产执行、本地工作区 NOT_RUN。
- MR2-P1-01：撤回单调扩展，r4-model.ts LOCK（约425-436）仅 target 未定义才赋值、settleOffline 限制 horizon；MR2-TARGET 实际远端轨迹 OFFLINE_REPORT[2000,8100]、WORLD_ONLY[8100,17500]、唯一报告 target/settledUntil=8100、hideQueue=0、oracle 零违例。对照固定 application.ts:1415-1470（恢复入口 wall/mono、严格高水位、同一 wall 锁 target）、save-validation.ts:123-130,518-526、advance.ts:15-30，原已锁 target 变更路径方向正确，但首次锁定采样仍有新增反例，原问题 PARTIAL / OPEN。
- RV2-P1-01（建议 P1，STATIC_COUNTEREXAMPLE / OPEN，关联 MR2-P1-01）：候选将恢复入口严格采样与首次 LOCK 使用的 wall 分离，LOCK 不重验高水位/startedAt。固定 R4 restoreForeground 同一次入口采样 wall 验证后用 min(wall,deadline) 锁定；候选 r4-model.ts:381-436 START 校验当步 w，LOCK 直接 min(另一步 w,deadline)，不使用 snapWall 或已验证样本。静态反例：合法 HIDE/DEQUEUE_HIDE 后 C=startedAt=highWater=2000；SHOW/DEQUEUE_SHOW/START 样本 w=3000，严格门禁通过；LOCK 时 w=1999（回拨），target=1999，违反 target>=settledUntil=2000，模型却继续 ADV_OFFLINE；或 LOCK w=5000 将已验证入口3000后的2000ms扩大为 OFFLINE 视界。前者直接违反冻结校验，后者在冻结入口口径下扩大收益窗口。INV-T10 可检出前者但不能证明拒绝转换；后者需要固定入口采样来源断言。需统一入口样本身份，若重新采样必须符合冻结语义并重新裁决，不得自行改变额度规则。
- MR2-P1-02：GEN-01 已读回，新 epoch=2，reports/usedByDay/rewards/序列清空，旧 reportId 被 AD_UNAVAILABLE 拒绝，旧 RECEIPT 在无新 session 时 NO_SESSION。MR2-SAMEGEN 保留 SPEED=1、epoch=1，但该场景 reports 本来为空、结束于 CRASH 事件，不能证明有报告的完整冷启动/同进程恢复。固定 application.ts:645-671 仅 DELETED+DELETED 可新建且 FROZEN 不得绕过；engine/state.ts:43-90 初始化新存档。候选 NEWGEN 仅检查 deleted，回调与历史证据隔离不足，原问题 OPEN。
- RV2-P1-02（建议阻塞 P1，MODEL_CONTRACT_GAP / OPEN，关联 MR2-P1-02）：冻结 application.ts:938-955,975-977 通过回调闭包捕获原 requestId 并比较当前 session.requestId。候选 types.ts:135-155 的 RECEIPT/LAUNCH/WATCHDOG 事件不携带来源请求身份或 epoch，r4-model.ts:681-706 RECEIPT 仅比较当前 request 与当前 session。GEN-01:622-650 仅在新档无 session 时注入无身份回调。旧档请求A→DELETE→NEWGEN→新档 BEGIN_AD B→LAUNCH B→A 延迟回调（样本合法且落在B窗内）→TICK，候选事件无法表达来源 A，按 B 登记并可奖励 B；实际冻结源码应在登记前拒绝 A。不能宣称生产已发生串档，此为候选可表达性/转换缺陷。需建模原始 requestId/epoch 或等价不可伪造来源，覆盖新 session 已活跃的旧回调/旧 watchdog/旧 launch、B 合法回调对照。
- RV2-P2-01（建议阻塞 P2，STATIC_COUNTEREXAMPLE / OPEN）：NEWGEN r4-model.ts:782-822 不清 advanceLedger/basisLedger/notifications/hideQueue/showTasks/restore 等运行历史；GEN-01 原始远端终态确有旧 epoch 的 advanceLedger [17000,17300] ONLINE 而新 cursor=60000。续加 TICK(m=420,w=60020) 合法 PF 推进 [60000,60020]，旧链与新链断裂，INV-T10 误报合法新档；旧证据也不应作为新档 explainAhead 的来源（后者尚未构造具体接受反例）。要求跨 epoch 清理或显式 epoch 作用域、旧队列/诊断/迁移请求的冻结语义归属，不能以清空 reports/claims 代替全部证明。续作反例静态推演，未执行。
- MR2-P1-03：openOffline 独立 nextObjectSeq、reportIdFor 从 session 派生；MR2-IDENTITY 远端轨迹报告 1:report:1/2、会话 1:offline:1/2、nextObjectSeq=3，原无广告相邻会话碰撞已在模型定向路径消除。固定 application.ts:1349-1360,1492-1508 使用 Nat/BigInt 序列及 saveEpoch，save-validation.ts:110-149 强制同 epoch 前缀、序号非零且小于 nextObjectSeq、报告 session 与活跃 offline 不重复。候选模型数值序列为抽象，真实 Nat/持久化复验 NOT_RUN。INV-T15 缺少当前 offline 与报告 session 不重复及 epoch 前缀完整检查，归入下项 oracle 缺陷；MR2-P1-03 原路径 STATIC_PASS / 动态及关闭待 RV3/RV6，不宣称冻结。
- RV2-P2-02（建议阻塞 P2，ORACLE_GAP / OPEN，延续 MR2-P2-01，不重复计算为两个独立根因）：invariants.ts:72-116 创建时只对 prev.offline 且 reports 长度增加且最后报告 fromSession=true 校验，并以源累计器等式代替报告携带累计器证明（types.ts ReportRec 未表达完整 acc）；ledger 截断条件直接 continue，与 STATE_TRANSITION_SPEC.md §4.4 要求 EVIDENCE_BLOCKED 冲突。分段逻辑对 ONLINE/AD_MAPPING 未显式拒绝（例：OFFLINE[100,200]、ONLINE[200,250]、WORLD_ONLY[250,300]，报告 startedAt=100/settledUntil=200/endedAt=300，连续端点、offlineEnd=200、sawWorld=true，仍能通过该分段判定）；INV-T15:330-365 未检测活跃 offline.id 与已有 report.sessionId 重复或跨 epoch id 前缀，非生产校验等价。需在 RV3 专门复核负控制、真实覆盖、创建时完整证据及截断失败关闭，保持经济抽象边界，不将模型替代生产存档验证。
- RV2 阶段结论：RV2_STATIC_REWORK_REQUIRED；建议新增 P1 2 项、阻塞 P2 2 项（RV2-P2-02 属原 MR2-P2-01 延续，最终汇总需去重）；MR2-P1-01/02 与 MR2-P2-01 OPEN，MR2-P1-03 原路径通过但最终关闭待复核。RV1 三项及 MR3 两项仍 OPEN。所有历史 OBS、MODEL_PARTIAL、NOT_RUN、12 REV/16 INV、G01～G10 继续保留；不启动整改、独审、R5-B、FE-004、冻结、main 合并或 tag。下一 RV3 为模型/oracle/负控制；仅追加动态任务书，不改固定候选。


## 2026-12-11 RV3 参考模型、Oracle、负控制及枚举主控专项复核（BE-010-F07-R4-MASTER-RV3-RESULT-01）

- 负责人本次对话指令：“好的，只要设计上不受前一项影响，就继续审核”。沿用已归档 RV1～RV6 接手及主控预审范围，不扩大权限；本阶段可在同一未修改候选上独立核验覆盖与模型表达，不要求 RV1/RV2 先整改。依赖已知缺陷的通过结论保持 BLOCKED。主控 GPT-6.2，非独审，额度/子档位 UNKNOWN。固定候选 b1531e9117e9c9fbc6562c6eb09fb63b1f0fdd7f；实际归档前 dev/be-010 e3cdae3c0b743f7e9c55d2da85dfc4a13bf87c08；52 heads，main e91c378c6051a9a2974a8b537e51598c281bdb0d、dev/be-009 f152de61fd5a4adeba14991e5dc3489d92eb0105、dev/fe-003 1df727d46759f5e0427a20c6e6f21c13722fa571 不变。直接读候选静态任务书 §5.1–5.4/§9、MODEL_VERIFICATION_MATRIX/REPORT、OPEN_DECISIONS_AND_LIMITS、model/src、model/test/model.test.ts、原始 enumeration.json/negative-controls.json；本主控未执行候选模型或生产测试，本地 NOT_RUN。
- 可保留成果：执行者报告 28 定向场景、15 mutations、34 probes、16 positives、2 legal controls 通过，实际读回 negative-controls.json 的 15 mutation 结果、16 positive 结果和2合法对照均为真；不把存档结果冒充本次复跑。stateKeyV2 含 full state、通知/账本、restore/offline/广告证据、步数/事件预算及 flipSeq/nonFlipExt；DP-09/10/12–14 引用实际 budgetAllows/candidates/isDeepEligible，方向合理，尚非完备性证明。既有模型经济抽象/平台限制保留。
- RV3-P2-01（建议阻塞 P2，ENUM_DOMAIN_GAP / OPEN，关联 G05/G07）：enumerator.ts candidates()（约50–82）没有 DELETE、NEWGEN 事件，FINAL_IO 只生成 OK 与 UNCERTAIN_APPLIED，不生成 IO_FAIL/UNCERTAIN_NOT_APPLIED；RECOVER 只生成 VALID，不生成 NONE；普通事件增量多为同向 m/w，未覆盖时钟回拨/mono reset 组合；种子只有初始 PF/UN/AHEAD，不包含明确在途广告/已锁 offline/待确认提交/迁移种子。更直接的缺口：run-all.ts、gen-evidence.ts:55、model.test.ts lifecycle DFS 的 eventMask 只有 TICK/HIDE/SHOW/DEQUEUE_HIDE/DEQUEUE_SHOW/RESTORE_STEP，排除 FINAL_IO。实际 enumeration.json formalV2 executed=400002/maxExternal=7/maxSteps=7、customV2 150005/6/6、lifecycleDfsV2 150003/8/22；三组 nodeLimitHit=true、invariantFailures=0；formalV2 FINAL_PENDING=4、lifecycleDfsV2 FINAL_PENDING=20979，但三组均无 REPORT 覆盖计数。首个三组深样本仅 TICK 和四次 HSHS 通知，不含出队/提交，虽满足6外部事件下限，却非提交窗口组合证据；定向 MR3/IL01 有 final 成功等覆盖但不能填补全部失败/交错必验域。不是要求无限枚举或简单增加预算；须可判定的事件域、在途可达种子、受控子模型及联合路径，所有必验域有实际定向或有界穷举证据；节点截断继续披露。OPEN_DECISIONS 已披露边界，不能以披露替代 G07 通过。
- RV3-P2-02（建议阻塞 P2，FIFO_MODEL_GAP / OPEN）：STATE_TRANSITION_SPEC.md §3 与静态任务书 §4B/5.4 规定 FIFO 与异步提交微步骤；r4-model.ts DEQUEUE_SHOW（约541–566）未检查已有 restore/pendingFinal，直接替换 s.restore；enumerator.ts:71–73 同时提供 DEQUEUE_SHOW 与 RESTORE_STEP；DEQUEUE_HIDE 同样可在 restore 活跃时执行。静态路径：正常 HIDE/SHOW 恢复至 FINAL_WAIT；期间同步 HIDE2/SHOW2 入队；旧 final 尚无结果时选择 DEQUEUE_SHOW2，覆盖旧 restore 为 START 而 pendingFinal 仍存，旧队列任务不再有唯一执行位置。真实冻结 FIFO 允许通知同步到达但下一队列任务必须等当前任务退出，不能以非法并行出队轨迹作为合法系统覆盖。该缺口与 RV1-P1-01 的合法通知交错反例不同（RV1 不要求提前出队）。需单一 FIFO 任务所有权、事件到达与任务开始分离；显式阻止或标记不可达的并行出队，校验源队列顺序，保留真实同步通知窗口；不通过禁止通知掩盖 RV1。
- RV3-P2-03（建议阻塞 P2，TRANSACTION_MODEL_GAP / OPEN，关联 G05/G06/G07、REV-09/11/12、INV-T13/14）：r4-model.ts processReceipt（约305–330）在同一次 step 内连续设置 COMPLETED/REWARDED，commitCompletedReward 同时递增两个计数；types.ts Event 无两类广告提交结果事件，runMigrate 直接修改 configVersion；不存在实际可达的“COMPLETED 已确认而 REWARDED 失败/不确定”“迁移提交中 HIDE/失败”设计级确认窗口。invariants.ts T13: dr!==dc 直接违例，反而不能容纳合法的独立物理确认中间态（例如 dr=0,dc=1）；后续 dr=1,dc=0 同理。任务书 §3.4/5.1/5.4 明确两次物理提交与失败裁决须在设计级模型表达，OPEN_DECISIONS §2 已披露计数抽象，不能以未来真实三槽测试替代必须的抽象事务阶段。需显式候选/确认阶段、身份绑定、故障恢复及恰一次奖励 oracle；迁移确认/失败和 HIDE 交错；真实三槽和引擎仍 R5-B NOT_RUN。尾写盘缺口沿用 RV1-P2-01 不重复计数。
- RV3-P2-04（建议阻塞 P2，NONVACUOUS_VERIFICATION_GAP / OPEN，关联 G06）：negative-controls.ts:535–571 runPositives 仅以终态谓词、场景断言、全程无违例判定 16/16；T04 正向谓词 !AHEAD_UNEXPLAINED && READY 使应验证的前提 AHEAD_UNEXPLAINED 为假；T05/T12 every 在空列表亦真（未据此断言实际样本为空），T16 仅终态无 tail/offline 且一报告。runMutations:40–58 以场景任意断言失败或任意 INV 违例视为 detected，原15项已检测但不可据此声称每个目标 INV 独立检出；runLegalControls 两项只筛 T01/T08；scenarios.ts:26–38 记录 rejectedCount 和逐步拒绝，run-all/model.test 多数只消费 final 和 invariants，未普遍逐事件断言预期拒绝/接受。需要实际适用前提命中记录、目标不变量的正负对照、拒绝码/零写入/合法下一步断言；如 T04 正向应有真实 AHEAD 未解释→FROZEN 合法失败关闭、已解释→正常推进对照。RV2-P2-02 的分段/截断/身份 oracle 缺陷继续使用原 ID，不重复归入本项。不得把手工违规注入状态冒充可达事件轨迹。
- RV3 阶段裁决 RV3_STATIC_REWORK_REQUIRED / G05-G07 不满足；新增建议阻塞 P2 4 项（最终按根因去重），无新增已执行动态反例或已证实生产缺陷。RV1、RV2 未关闭，仍使用同一候选继续 RV4 原 REV/INV 审查；依赖 RV1–3 修复的闭环结论标 BLOCKED，仅独立静态可判定部分继续。保留历史 OBS、MODEL_PARTIAL、NOT_RUN、12 REV/16 INV、原 G01–G10；不改候选、生产、测试、契约，不启动整改/独审/R5-B/FE-004/冻结/main 合并/tag。仅追加本动态任务书。


## 2026-12-11 RV4 原 REV 与 INV 主控专项复核（BE-010-F07-R4-MASTER-RV4-RESULT-01）

- 负责人指令“好的，继续”，沿用已归档 RV1～RV6 主控预审及可独立继续的规则；GPT-6.2，非独审，额度/子档位 UNKNOWN。固定候选 b1531e9117e9c9fbc6562c6eb09fb63b1f0fdd7f，归档前 dev/be-010 8ea8553fa526d65738cb5a550bb559b024efc2ea，实际远端52 heads，main e91c378c6051a9a2974a8b537e51598c281bdb0d、dev/be-009 f152de61fd5a4adeba14991e5dc3489d92eb0105、dev/fe-003 1df727d46759f5e0427a20c6e6f21c13722fa571 不变。直接读候选 R5_B_DESIGN_BASELINE、TIME_COORDINATE_PROOF、LIFECYCLE、BACKGROUND、STATE_TRANSITION_SPEC、INVARIANT/DEFECT_CLOSURE_MATRIX、r4-model.ts、invariants.ts、scenarios.ts、engine-common.ts、远端 CE-01..11（含02A/B）轨迹；对照固定生产源码 5d380120cdb4b39801c2265f0858feb801f1a508 application.ts、ad-time.ts、save-validation.ts（RV2已读）、game-core/engine/world.ts。未执行模型、生产测试、本地工作区检查，NOT_RUN。
- RV4-P1-01（建议 P1，FROZEN_GATE_CONFLICT / OPEN，REV-03/06/07）：固定 application.ts:1292–1324 hideTask 在任何开档前 sampleClock，合法在线门禁 H-w<=tol；候选 LIFECYCLE §8声称保留，§7 CLOCK_ERROR 必须 PENDING/零写入；STATE §4.3 与 r4-model.ts:160–203 只在 a>C 时检查当次墙钟，无证 a 则直接 openOffline(C)。实际 CE-07 seed C=1000,H=10000，HIDE w=7000，首个 DEQUEUE_HIDE w=7500，H-w=2500>tol=2000，仍开档并消耗 claim；下一 DEQUEUE_HIDE 返回 NO_TASK。远端 scenario-traces.json 显示 HIDE_SAMPLE_UNPROVEN、报告[1000,11000]、oracle 零违例，实际测试不是“失败后纠正重试”。保持未证明 a 时 start=C 的正确方向，但建档前必须保留冻结业务采样门禁、非法样本/数值检查与零写入，不以跳过 ONLINE 推进为免检依据；修正 CE-07 及合法对照。模型开档行为由源码静态推导，原轨迹拒绝码已读回，不称生产发生。
- RV4-P1-02（建议 P1，EVIDENCE_INVALIDATION_GAP / OPEN，REV-04/08、T01/03/07/08/11）：基线 §1 PF-1b 明确 |Δm-Δw|>tol 只降级广告证据/在途请求 broken，不阻断业务；TIME_COORDINATE_PROOF PF-5 lineage偏差失证后不得以新基座服务旧请求。r4-model.ts:91–117 sampleClock 只检查回拨与 m<active.m，未对已观察的正向墙钟交叉偏差降级；:254–271 adClockNow 前台也无墙钟交叉校验；:232–240 mapReceipt 在未携带墙钟时仅凭 PF 和旧请求直线接受。静态反例 seed C=H=w=1000,m=0；BEGIN_AD(SPEED,m100,w1100)、LAUNCH(150,1150)、TICK(1000,100000)（墙钟正跳，在线业务门禁合法；偏差98000>tol，仍 PF、!broken），RECEIPT(COMPLETED,m1100,无w)、TICK(1200,100200)；模型可把旧请求映射到2100并奖励，违背已观察失证不能继续用旧证据的候选规则。此为设计级静态推演，未复跑、不断言生产已发错奖。须把业务连续推进与证据降级分离、标记请求 lineage/broken、按规范处置看门狗，并测已登记回调优先与合法偏差对照。
- RV4-P1-03（建议 P1，ORPHAN_CREATED_LIVENESS / OPEN，REV-04、T07）：固定 application.ts:1174–1217 concludeAdsOnRecovery 对 CREATED/SHOWING 均在前台且无活跃 session 时 AD_ABANDONED；候选 STATE §4.8“CREATED 未启动不终结”及 r4-model.ts:333–353 对所有 PROVEN CREATED 无 session 保留，没有区分仍有合法 launch 任务与冷启动丢失任务。静态反例 seedPF，BEGIN_AD(m100,w1100) 已确认 CREATED、未 LAUNCH；CRASH(m100,w1100) 清平台内存，正式 START（w=C 无 synth）、RESUME、CONCLUDE、MIGRATE 后 RUNNING，无 session/watchdog/真实延迟 launch 任务；之后即使 TICK 超过 expiresAt，PROVEN CREATED 无 alive 分支仍不结束，CMD/BEGIN_AD 持续 AD_IN_PROGRESS。不得把枚举器任意提供 LAUNCH 当作冷启动后存在调度凭证。要求显式 launch 所有者与进程/epoch 绑定，冷启动/失去调度所有者后有界终态；保留同进程合法 pre-launch 任务及已登记回调对照。与 RV2 旧回调身份缺陷关联但不同根因。
- RV4-P2-01（建议阻塞 P2，RETRY_LIVENESS_GAP / OPEN，REV-01/06/07/10）：r4-model.ts:79–89 enqueueShow 只在 visible=false 翻转时增加 showTasks；固定 application.ts:1365–1371 onShow 即使重复通知也入队并尝试 restore，ad-time.ts:133–138 仅版本不递增。CE-06 原轨迹停在 phase ERROR、persistence READY、visible=true、clockFrozen=true、无 restore；此时纠正 wall 后重复 SHOW 不能入队，DEQUEUE_SHOW→NO_TASK；RECOVER 只接受 persistence FROZEN（约719），TICK/CMD 非RUNNING拒绝，无法从同一次可见恢复失败中恢复，除非新HIDE/SHOW或重启。静态扩展反例；区分通知版本去重与合法重试任务，确保不重建会话、不重复报告但恢复可继续。CE-06 断言 offline!==undefined || reports.length>=0 恒真后半，未真正验证原档保留；归入本项及 RV3-P2-04 验证缺口，不重复另立ID。
- RV4-P2-02（建议阻塞 P2，BUSINESS_DAY_INVARIANT_GAP / OPEN，REV-12/T10/T13）：固定 save-validation.ts:111–113 要求 ads.quotaDay===businessDay(cursorMs)，engine/world.ts:29–64 在所有推进边界滚动日水位并保留活动请求发起日。候选 engine-common.ts:13–25 advanceTo 只更新 cursor/highWater，quota.day 仅 BEGIN_AD 和 commitCompletedReward 更新；INV-T13 检查不回退及 SPEED 限额，不检验 day 与 C 恒等。静态可达：seedPF C=UTC+8午夜前1ms，TICK 推进至午夜，无广告，quota.day 仍旧日；OFFLINE/WORLD_ONLY 同类。违反最小设计级业务日约束，不是要求复制完整经济；BND跨日广告奖励用例不能证明普通推进。要求每类确认推进的日滚动、冻结规则保留活动日与裁剪、跨日无广告/活动广告/恢复对照；完整真实经济 R5-B NOT_RUN。
- 额外待核观察（不计独立缺陷）：固定 ad-time.ts:169–174 在 active 缺失时使用 away；候选 mapReceipt 要求 !visible 且 away，因此 SHOW 通知到达、restore尚未resume期间的可信回调是否被误拒需对照冻结 D-15/原测试及同步可见性语义，RV5 追踪。候选 ordinary SHOW 无 offline 时 WORLD_ONLY 推进的合法前台零区间对照仍需补齐；不提前判断生产行为。
- REV-01 PARTIAL（CE-01 正路径已读回，RV4-P2-01/RV3-P2-02）；02 PARTIAL（CE-02A/B 来源链正例，RV2-P2-02/ RV3-P2-04 证据不足）；03 REWORK_REQUIRED（RV4-P1-01）；04 REWORK_REQUIRED（RV4-P1-02/03）；05 PARTIAL（CE-05 精确首建对齐有效，RV3-P2-03/RV4-P1-02及其他冻结目标尚待证据）；06 REWORK_REQUIRED（严格恢复方向正确，RV2-P1-01/RV4-P1-01/ RV4-P2-01）；07 REWORK_REQUIRED（CE-07 实际非重试，RV4-P1-01/P2-01）；08 REWORK_REQUIRED（CE-08 原超窗正确，RV4-P1-02）；09 BLOCKED（CE-09 同入口数值通过，RV3-P2-03 事务窗口缺失）；10 REWORK_REQUIRED（RV1、RV2-P1-01、RV3-P2-02）；11 BLOCKED（CE-11 守卫正例，RV1-P2-02/RV3-P2-03）；12 BLOCKED（RV2/3/4 证据及消费者追踪，RV5 继续）。这些是主控复核阶段矩阵，不替代原缺陷正式裁决。
- INV-T01 BLOCKED（RV4-P1-02/RV3-P2-03）；T02 PARTIAL（单调路径，确认阶段不足）；T03 PARTIAL（锚点结构、失证缺口）；T04 BLOCKED（RV3-P2-04/RV2-P2-02）；T05 BLOCKED（RV3-P2-02/RV4-P2-01）；T06 BLOCKED（RV1/RV4-P1-01）；T07 FAIL（RV4-P1-03）；T08 BLOCKED（RV4-P1-02/RV2-P1-02）；T09 PARTIAL（窗口恒等/首锁门禁缺口）；T10 FAIL（RV2-P1-01/P2-02/RV4-P2-02）；T11 BLOCKED（RV4-P1-02及RV3）；T12 BLOCKED（RV1/3/4）；T13 FAIL（RV3-P2-03/RV4-P2-02）；T14 BLOCKED（RV1-P2-02/RV3-P2-03）；T15 BLOCKED（RV2-P1-02/P2-01/P2-02，独立对象序列原路径保留）；T16 FAIL（RV1）。原定向轨迹的实际零违例不等于完整不变量证明。
- RV4 阶段裁决 RV4_STATIC_REWORK_REQUIRED；建议新增 P1 3项、阻塞P2 2项，累计16发现项（P1 6/P2 10，最终按根因去重，非最终缺陷数）。前序 RV1–3 结果均保留；未修复依赖仍 BLOCKED。继续 RV5 文档/证据/治理门禁可独立判定部分，不启动整改或独审；不改固定候选、生产、测试、契约，不启动 R5-B/FE-004/冻结/main合并/tag。仅追加动态任务书。


## 2026-12-11 RV5 冻结契约、文档、风险与门禁主控复核（BE-010-F07-R4-MASTER-RV5-RESULT-01）

- 负责人指令“继续吧”“结论呢”，沿用已归档 RV1～RV6 主控预审范围，GPT-6.2，非独审，额度/子档位 UNKNOWN。固定候选 b1531e9117e9c9fbc6562c6eb09fb63b1f0fdd7f，归档前 dev/be-010 5ca3bc7a44d28fa6b6a2421e12257cfd70f6b98a；实际远端52 heads，main e91c378c6051a9a2974a8b537e51598c281bdb0d、dev/be-009 f152de61fd5a4adeba14991e5dc3489d92eb0105、dev/fe-003 1df727d46759f5e0427a20c6e6f21c13722fa571 不变。已比较候选与固定生产5d380120cdb4b39801c2265f0858feb801f1a508完整递归树，均未截断，packages/config/docs/tests/apps及根目录文件零差异；模型源码15/15 Git blob一致；rework-mr2-mr3 12文件齐备（含11项SHA256清单自身）。本主控未独立复算11项原字节SHA256、未复跑模型或生产、未访问本地工作区，NOT_RUN。上一归档尝试未实际更新远端，本次重新核对原HEAD后追加，不虚报此前同步。
- RV5-P1-01（建议P1，FROZEN_TEST_CONFLICT / OPEN）：负责人 OWNER-DECISION-02 接受A的核心为已确认final未合法RUNNING的尾及特殊跨重启限制。候选 R5_B_DESIGN_BASELINE §7、STATE §4.4/4.10、OPEN_DECISIONS 将同进程RECOVER永不合成offline扩大为普遍规则，未区分已确认final、真实HIDE建档IO_FAIL未落盘/claim PENDING、普通在线故障恢复。固定 tests/backend/be-010/r4-time-evidence.test.ts:213–232 direct/provider 明确failWrite后HIDE无offline/FROZEN、SHOW、recoverSave，hold(state=>state.offline!==undefined) 并验证可信回调；:298–329 realHide=false/true × expiresAt−1/=/+1 等待恢复报告候选且断言 persisted.offline 存在，realHide=false原tick失败也依赖既有合成路径。固定 application.ts:1439–1454 为原行为。若无offline一律WORLD_ONLY/tail，原测试候选窗口不能到达或断言失败；属于静态契约对照，非实际运行。真正未完成HIDE可考虑claim接管而非无源合成，须证明等价；若普通在线恢复与方案A实质冲突，标DESIGN_BLOCKED/OWNER_DECISION_REQUIRED，禁止修改冻结测试或擅自扩展收益/协议。不同于RV1已确认final的责任释放缺陷。
- RV5-P1-02（建议P1，FROZEN_RECEIPT_COMPATIBILITY / OPEN，确认RV4待核观察）：固定 ad-time.ts:133–174 SHOW只改变visible/version，active缺失时仍使用away直到匹配resume；候选 STATE §4.7/r4-model.ts:232–251 要求前台PF且visible或后台away且!visible，遗漏SHOW已通知、业务restore未完成且away仍有效的回调。原 r4-time-evidence.test.ts:298–329 realHide=true 在恢复最终报告提交barrier内deliver，要求expiresAt−1/=正常完成、+1过期；候选visible=true/mode=BA/away存在会登记UNVERIFIED。须分离平台可见性与证据责任、匹配恢复任务和away终止时刻，保持容差与已登记映射不可变，补direct/provider及合法/失证对照。不与RV4-P1-02已观察墙钟失证重复。
- RV5-P2-01（建议阻塞P2，SPEC_TRACEABILITY_CONFLICT / OPEN）：CONTRACT_TRACEABILITY §2 错写 offline.startedAt<=settledUntil<=cursorMs<=deadline；固定save-validation.ts:123–130只要求settledUntil<=cursorMs且<=deadline，cursor可越deadline，lostMs=max(0,cursor-deadline)。LIFECYCLE §7 旧“再合成”与新RECOVER永不合成/重复recoverSave条目并存；R5_B §7最终报告窗口新会话start=max(R_end,a)须限定合法RUNNING后。OPEN_DECISIONS §1混合OBS-02诊断丢失与已接受的特殊尾跨重启风险，后者的授权不可扩大；§2称微步骤24达成但实际lifecycle maxSteps22，截断跳过与EVIDENCE_BLOCKED冲突（后者引用RV2-P2-02）。FINAL_HANDOFF G01–10全PASS为执行者历史自评，不等于当前主控门禁；原21消费者清单非穷尽证明。保持历史文件/提交，不覆盖权威冲突；逐条统一实际冻结断言、规范、模型、ACC、风险身份及状态。原GATE-ORIGINAL11/A1 8/A2 3/REG140/BE009 246和运行时NOT_RUN保留。
- G01 PARTIAL（本次身份/接手/保护范围通过，历史时序偏差、Codex证据写入/990afa7路径授权证据缺口保留）；G02 REWORK_REQUIRED；G03 DESIGN_BLOCKED（冻结文件零改但语义与原测试冲突）；G04 REWORK_REQUIRED；G05 REWORK_REQUIRED（必要模型场景缺口）；G06 REWORK_REQUIRED；G07 REWORK_REQUIRED；G08 PARTIAL（计划及历史保留，原ZIP/1242项主控复算已撤回NOT_VERIFIED，运行时未重验）；G09 DESIGN_BLOCKED；G10 PARTIAL（完整SHA、树、15/15 blob、证据文件清单已核，11项独立原字节复算未完成）。不抹除实际历史证据，不追溯治愈治理偏差。
- RV5_STATIC_REWORK_REQUIRED / DESIGN_BLOCKED。新增建议P1 2项、阻塞P2 1项，累计19发现项（P1 8/P2 11，RV6根因去重前）；原MR2/MR3、12REV/16INV、OBS、MODEL_PARTIAL、NOT_RUN继续保留，特殊跨重启ACCEPTED_LIMITATION仅原范围。下阶段RV6汇总主控裁决、根因归并及建议整改范围，不自动授权实施；未启动DeepSeek/独审/R5-B/FE-004/冻结/main合并/tag。仅追加本动态任务书，不改固定候选、生产、测试或契约。


## 2026-12-11 RV6 主控预审最终裁决与系统性整改建议（BE-010-F07-R4-MASTER-RV6-RULING-01）

- 负责人原文：“可以，如果当前审核结果已经必须要修改后才能继续后续审核，那就开始修复”。本次按其条件先完成不依赖修改的 RV6 汇总。当前固定候选已不具备后续独立送审条件，必须整改。本记录保存负责人条件式启动意向；不扩大为生产实施权限，不自行任命/恢复设计执行者，不以本建议替代具体任务授权、实际模型/额度/唯一写入者及 PM-002 接手门禁。GPT-6.2 主控（非独审、额度/档位 UNKNOWN）；DeepSeek 4.1 Flash 1017 为已停止的候选设计执行者，下一执行者待负责人确认，独审 UNASSIGNED。
- 固定审核对象 b1531e9117e9c9fbc6562c6eb09fb63b1f0fdd7f，归档前 dev/be-010 7af5d484180cb4a2a85d0c90f10c5f65c35c77c5；重新枚举52 heads，main e91c378c6051a9a2974a8b537e51598c281bdb0d、dev/be-009 f152de61fd5a4adeba14991e5dc3489d92eb0105、dev/fe-003 1df727d46759f5e0427a20c6e6f21c13722fa571 不变。RV0 3b0ef341dfe8808828276b31d409ef2fff385e60，接手 bd2b5d7a9077d1cfdaee9430e7de1cdcc7812384，RV1 11f738b4c23271840c5cd33f5868c3cf60a55f79，RV2 e3cdae3c0b743f7e9c55d2da85dfc4a13bf87c08，RV3 8ea8553fa526d65738cb5a550bb559b024efc2ea，RV4 5ca3bc7a44d28fa6b6a2421e12257cfd70f6b98a，RV5 7af5d484180cb4a2a85d0c90f10c5f65c35c77c5；逐阶段结论均在本台账保留。RV6仅汇总，不复跑模型或生产。
- **主控预审裁决 BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED；RV0–RV6 COMPLETE（主控静态审核范围）；19项发现均OPEN，8项建议P1、11项阻塞P2，归入6个工作包，不是19个独立根因，也不与原MR2/MR3和REV数量机械相加。** 设计者的 DESIGN_READY_FOR_REVIEW 自评作为历史收件保留，不作为当前状态；独审、负责人FINAL_PASS、设计冻结、R5-B均未获通过或授权。MR2-P1-03独立对象序列原碰撞路径STATIC_PASS，其他完整关闭仍待复验；原12REV/16INV状态沿RV4（REV12补充RV5），G01/G08/G10 PARTIAL，G03/G09 DESIGN_BLOCKED，G02/G04/G05/G06/G07 REWORK_REQUIRED。
- WP-A 生命周期/FIFO/恢复责任（P1×2/P2×3）：RV1-P1-01、RV1-P2-02、RV3-P2-02、RV4-P2-01、RV5-P1-01。先以实际冻结测试建立恢复分类表：未确认final保留旧offline；确认final未合法RUNNING归tail；真实HIDE建档失败保留claim且须恢复责任；普通在线故障恢复按冻结测试处理；特殊冷启动仅已接受范围。明确唯一FIFO执行者、同步通知与出队、版本/claim/合法RUNNING发布门槛、重复SHOW重试、迁移顺序；禁止全称“同进程永不合成offline”在未完成冻结兼容论证前成为批准规则。对 r4-time-evidence.test.ts:213–232/298–329 的原候选屏障逐个证明；若真实契约与方案A不可同时满足，提交最小冲突及选项，OWNER_DECISION_REQUIRED，禁止擅改测试或收益。保留RV1反例的合法通知交错。
- WP-B 物理事务与确认（P2×2）：RV1-P2-01、RV3-P2-03。一个统一的抽象事务模型区分候选、已写未确认、已确认快照；建档、LOCK、OFFLINE、WORLD_ONLY/tail、FINAL、COMPLETED、REWARDED、迁移等关键提交显式分阶段；四种结果OK/IO_FAIL/UNCERTAIN_APPLIED/UNCERTAIN_NOT_APPLIED，RECOVER VALID/NONE和CRASH；仅确认后释放责任/更新账本/发布终态，保证幂等。不得把两次广告提交合并成计数原子步骤，不新增真实三槽协议字段或复制引擎。
- WP-C 时钟与广告证据（P1×4）：RV2-P1-01、RV4-P1-01、RV4-P1-02、RV5-P1-02。入口样本绑定首次不可变target，所有建档保留冻结门禁；在线业务采样与广告证据合法性分离；已观察失证不可静默复活，保留已登记映射；区分同步SHOW可见与away责任结束，保留冻结恢复窗口可信回调。测试 H-1/H/H+1、tol±1、锁定间回拨/前跳、mono reset/可比性、前后台/恢复屏障、expiresAt±1、已登记先后、合法普通业务不误拒；不得扩大容差、夹取/顺延广告窗口。
- WP-D 异步身份与活性（P1×2/P2×1）：RV2-P1-02、RV2-P2-01、RV4-P1-03。用明确 epoch/requestId/任务所有权表达到达的旧launch/receipt/watchdog，活动新请求时仍拒绝旧来源；区分同进程可合法启动CREATED与冷启动孤儿；有界终态；新档清理或隔离账本、队列、通知及诊断，保留同档时钟世代变化的配额/报告。确认删除门禁不改。
- WP-E 冻结业务与文档一致（P2×2）：RV4-P2-02、RV5-P2-01。所有确认推进同步滚动业务日，保留活动发起日及冻结裁剪语义；正确区分 settledUntil<=cursor 与 settledUntil<=deadline、lostMs、target、报告及序列。统一唯一待审批入口和详细规范、生命周期/所有权/契约矩阵、oracle/ACC/限制披露；逐一对照真实冻结断言与原消费者，历史文件与自评原样保留。特殊尾冷启动风险 ACCEPTED_LIMITATION 仅原范围，其他OBS不自动关闭。
- WP-F 独立oracle和验证（P2×3）：RV2-P2-02（原MR2-P2-01延续）、RV3-P2-01、RV3-P2-04。独立前后态断言、报告创建时完整来源/分段/累计器/身份、截断EVIDENCE_BLOCKED，检出确认边界/跨epoch/合法中间态问题；正向适用前提真实命中、相邻合法对照、目标负控制、逐步拒绝码和零写入检查。枚举合法可达种子、独立子域+联合交错、明确调度/事件域、四种IO、DELETE/NEWGEN/时钟边界及覆盖计数，预算截断如实披露；不能以单纯增大节点数或已有15/34/16测试全绿替代原TASK-F07-R4 §5.4门禁。原19项全部可追溯，已有合法通过路径保留，不重复计算根因。
- 建议下一整改执行顺序：CP0 接手、复核19项源反例及冻结冲突（RV5-P1-01先行，必要时停请负责人裁决）；CP1 WP-A/B 联合状态及事务语义、先红测再修；CP2 WP-C/D 时钟及异步身份；CP3 WP-E 经济最小摘要和唯一权威文档同步；WP-F 在每个CP同步维护独立验证，CP4 全量回归/证据/门禁。各CP仅建议里程碑，不另开规范分支/竞争记录；任何未解决冻结冲突、必要覆盖缺口、授权漂移、无法真实复跑均停止相应交付，不报READY。每项保留原反例、修正后同输入、相邻合法路径、独立oracle实际检出及原始逐事件证据；完整复验MR2/MR3、12REV/16INV、G01–10、历史OBS/NOT_RUN。原GATE-ORIGINAL11/A1 8/A2 3/REG140/BE009 246不得降，未来真实R5-B及平台SDK/真机/24h等NOT_RUN，不把模型代替生产。原定点有效成果（一次性target方向、独立对象序列、已确认final的tail思路、两档门禁/请求直线方向、已有有效负控制与去重键）保留，不要求推倒重来。
- 建议继续同F07-R4专项和dev/be-010，不创建未经授权的新任务ID；待负责人确认实际整改执行者及明确范围后，按 TASK-F07-R4 §7 白名单制定/确认正式整改执行条款、固定起点为本RV6归档后的实际远端HEAD并确认未同步变更、角色和唯一写入权；设计候选仍b153...作为反例基线。允许范围仅待审批七份设计文档及F07-R4模型、测试、报告和新证据，历史原件/动态任务书由主控维护。严禁生产代码/冻结协议/配置/原测试/契约/其他分支/main/tag、R5-B、FE-004、独审任命或冻结。不得以本建议稿为实际写入授权。当前下一步 REWORK_SCOPE_AND_EXECUTOR_CONFIRMATION_REQUIRED，不启动设计执行。
- 证据限制：本阶段与RV1–5为静态主控审核；已有执行者轨迹与源文件实际读回，新增反例未动态复跑；RV5 保护范围零差异/15源blob/12证据文件核验有效，11项独立SHA256未复算，历史ZIP/1242主控断言撤回NOT_VERIFIED，历史G01授权缺口继续保留。不得把主控预审与异模型独立审核混淆。仅追加本文件，实际远端读回后才解除本次归档同步门禁。


## 2026-12-11 负责人授权 RV6 系统性设计整改与 DeepSeek 接手确认（BE-010-F07-R4-RV6-SYSTEMATIC-REWORK-OWNER-AUTH-01）

- 任务：BE-010-R5-A2-F07-R4（既有专项，规范分支 dev/be-010，唯一动态权威记录为本文件）。事件类型：整改执行授权、执行者分配/恢复、PM-002 §5 当次交接确认。时间 2026-12-11 21:41 Asia/Taipei（会话提供时间）。依据：负责人本次直接原文：“授权 DeepSeek 4.1 Flash 1017 按 RV6 的 WP-A～WP-F、CP0～CP4 执行系统性设计整改，接手基线为 3d8cbfaa4730b0ddddf080a463073124d28626dc，未同步变更 NONE。仅限原设计与参考模型白名单，不授权生产实施、独审、冻结或合并。请完成授权归档并提供完整执行提示词。”
- 前序事件 BE-010-F07-R4-MASTER-RV6-RULING-01 已归档于 3d8cbfaa4730b0ddddf080a463073124d28626dc。实际远端接手确认前52 heads，dev/be-010=3d8cbfaa4730b0ddddf080a463073124d28626dc，main=e91c378c6051a9a2974a8b537e51598c281bdb0d，dev/be-009=f152de61fd5a4adeba14991e5dc3489d92eb0105，dev/fe-003=1df727d46759f5e0427a20c6e6f21c13722fa571。负责人明确 NONE，适用于指定 DeepSeek 本次系统性整改接手范围；本授权记录本身为已知治理追加，不改变其确认的候选与技术依赖。接手时实际远端应为本事件归档提交（完整SHA由外部读回提供）或经确认的仅治理追加；若出现其他漂移、未同步变更、撤销或缩权则停止重核。
- 角色：原设计执行者 DeepSeek 4.1 Flash 1017 已停止/待授权；现负责人直接重新授权同一指定模型作为本轮唯一设计与参考模型执行者。理由：延续已完成设计和模型，按RV6根因系统整改；非固定岗位。实际运行模型/供应商路由/宿主/会话ID/剩余额度 UNKNOWN，待接手据实自述，不伪造平台证明。GPT-6.2 继续项目主控及唯一动态任务书写入者（实际自述GPT-6.2、子档位/额度 UNKNOWN）；负责预审、门禁、裁决和必要归档，不代替实现者、不作独审。独立审核者 UNASSIGNED，独立关系不变。原 Opus/Gemini/Codex 历史角色和证据保留，FE-003 不受影响。
- 固定身份：授权基线 3d8cbfaa4730b0ddddf080a463073124d28626dc；原待整改技术候选 b1531e9117e9c9fbc6562c6eb09fb63b1f0fdd7f（保留不改历史）；R4生产源码5d380120cdb4b39801c2265f0858feb801f1a508，原R4审核基线1f45ee0294db8131a9160644ef4409f6498b8119，BE-009冻结代码03c64fc6e1057c9cee8c813450d1b43b447384f4，R3设计候选71fd39334a3b7da2ac527095d08a06cd82634ef2。原 TASK-F07-R4.md §3–9 验收及冻结约束继续有效；本事件追加RV6整改执行授权，不替换/降低历史任务标准。
- 允许执行：RV6 WP-A～WP-F 的19项OPEN发现（8建议P1/11阻塞P2）及其MR2/MR3、原12REV/16INV关联回归；CP0复核原反例和冻结兼容性，CP1联合生命周期/FIFO及物理确认，CP2时间证据及异步身份，CP3业务日/契约/文档，CP4全量回归与交付，WP-F贯穿。先固定原候选的可复现RED/证据缺口，再修订设计级模型及独立oracle；允许只读冻结源码/原测试及必要非破坏性隔离验证，严格区分实际复跑与历史及模型结果；不得实施生产。实际各CP检查点可正常提交推送dev/be-010白名单并独立读回，无需逐CP向负责人重申请相同授权，但发现冻结规则冲突、无法证明必验路径或必须扩权须停止受影响阶段。CP0须首先解决RV5-P1-01的范围冲突，无法兼容则DESIGN_BLOCKED/OWNER_DECISION_REQUIRED，不能自行改冻结产品规则、原测试、接受新风险。保留负责人已接受的特殊跨重启限制精确范围，不扩张为所有同进程恢复或全部OBS-02豁免。
- 唯一写入范围按原TASK-F07-R4 §7/8：reports/backend/BE-010-R5/ 下 R5_B_DESIGN_BASELINE.md、PROPOSED_TIME_MODEL.md、TIME_COORDINATE_PROOF.md、BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md、LIFECYCLE_TRANSITION_DESIGN.md、INVARIANT_VERIFICATION_MATRIX.md、IMPLEMENTATION_ACCEPTANCE_PLAN.md；以及 F07-R4/ 下本轮待审批设计细节、模型源码/测试、执行者报告、新原始证据与接手/检查点声明。不得覆盖历史报告/原始证据/独审材料；本动态任务书仍由主控唯一追加，静态TASK-F07-R4.md不改。可沿用此前已允许的接手声明方式，在F07-R4/新增唯一的本轮接手声明文件并正常提交、远端读回，作为执行者当次实际接手凭证，引用本授权事件；不得另立权威授权或状态账本。检查点报告由执行者记录事实及自验，主控后续在本台账追加裁决。禁止所有生产源码、公共契约、冻结三槽及产品规则、原测试、根构建/锁文件、正式配置、docs、apps、前端/其他任务、main及其他分支、独审目录写入；禁止R5-B/BE-011/FE-004、独审任命或代写、冻结、合并、tag、force push、amend/rebase已发布历史、未经许可新增依赖或覆盖既有用户工作区。仅本专项设计白名单获授权。
- 接手门禁：DeepSeek 先从实际main PROJECT_CONTEXT.md、AGENTS.md、PM-002及现有任务导航恢复，核对52 heads当前值、完整SHA、授权及RV6、固定源/测试、真实本地worktree/分支/HEAD/clean/ahead/behind/stash/未推送与其他工作区；使用隔离且可确认的设计工作区，不覆盖任何未知成果，必要时仅快进至已核验授权归档HEAD。实际执行者/宿主/额度声明据实，记录本授权及负责人NONE、基线与剩余任务；将新接手声明同步至白名单F07-R4/并核验后才开始CP0。当前主控未访问Windows本地工作区，NOT_RUN。已完成负责人任命/授权/NONE与本次远端基线核对；实际DeepSeek接手/整改/复跑/新候选均NOT_STARTED/NOT_RUN。
- 送审验收：19项逐条保留编号、原证据、复现或诚实不可达/缺证理由、修复、相邻合法对照、独立oracle负控制、原始逐事件轨迹、实际命令/退出码/环境、固定源码身份与原字节SHA256；原MR2/MR3、12REV/16INV、R4-G01–G10全部重验，不以新增场景替代原断言。必验事件域、真实FIFO/四种IO/RECOVER/跨世代/四次翻转和两其他外部事件、内部微步骤与原§5.4覆盖标准不降。原 GATE-ORIGINAL11/A1 8/A2 3/REG140/BE009 246 保留；所有R5-B运行时/SDK/真机/24h等NOT_RUN，历史ZIP/1242独立复算撤回、G01历史授权证据缺口、OBS及其他MODEL_PARTIAL不得掩盖或追溯治愈。候选后完整远端SHA/单父链/白名单diff/受保护路径零差异/新证据逐项摘要及独立读回；未满足必要模型门禁不可报READY。执行者自验不等于主控/独审通过。完成后停止，等待主控复核；独审任命、设计冻结、生产实施、代码冻结、合并与tag必须另行授权。
- 状态：BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED；本轮 SYSTEMATIC_REWORK_AUTHORIZED_HANDOFF_PENDING，授权已明确，实际执行须接手凭证远端核验后开始。停止条件：远端漂移、未同步关键变更、权限/所有权冲突、非clean或未知本地成果、冻结冲突、不可满足验收、运行环境/额度/证据缺失；同步失败标GITHUB_SYNC_PENDING，保留成果和完整交接任务，不越门禁。仅追加本文件，固定父3d8cbfaa4730b0ddddf080a463073124d28626dc，正常单父提交、expected_sha非force更新dev/be-010；归档后独立核验实际diff、历史前缀、事件内容和远端HEAD。无其他业务或治理文件修改。


## 2026-12-12 RV6 系统性整改交付收件与主控初步核验（BE-010-F07-R4-RV6-REWORK-MASTER-RECEIPT-01）

- 负责人本次提交 DeepSeek CP0～CP4 完成交接摘要；时间 2026-12-12 00:04 Asia/Taipei（会话提供）。依据上次 OWNER-AUTH-01 授权及本轮交接收件，主控 GPT-6.2（额度/子档位 UNKNOWN，非独审）核验远端材料。执行者指定 DeepSeek 4.1 Flash 1017，声明 QoderCN/Windows10/Git Bash/Node v24.20.0，实际路由、会话、额度 UNKNOWN；其自报已停止，独审 UNASSIGNED。实际本地工作区主控 NOT_RUN。收件不是负责人裁决或新整改授权。
- 固定新交付候选 737c4eb8635ba94441b8dacd7d777298f0a5453f（父 dca31c3af1994f0ff7a1a75426591aeb5173ef3d）；实际52 heads，main e91c378c6051a9a2974a8b537e51598c281bdb0d、dev/be-009 f152de61fd5a4adeba14991e5dc3489d92eb0105、dev/fe-003 1df727d46759f5e0427a20c6e6f21c13722fa571。已逐个核验授权 f3225d2f1134a9dd1d264624638d322c48d6e94e → 接手7f260cd0d7170b0d8acead0169deadd7f82c654f → CP0 1a65fc3465646e800e5681e348549df9cedcab3b → 补日志7027a53f6a6d59c6d93a9a89a58fbcefb7edf4f3 → CP1 6f28eaae6860422be47740a9e252c0b33796022c → CP2 90a7c1834fb27f26ae35c829c1ec2535d9b74473 → CP3 dca31c3... → CP4 737c4eb... 的7段单父链全部一致。实际完整递归树未截断；本轮授权归档至候选变更66个blob路径（含新增，18既有文件变更），白名单外0，动态/静态任务书未改；对固定R4生产5d380120...保护路径及根文件零差异。报告称自b1531e9变更53文件，与本轮66路径口径不一致，需按精确端点及diff过滤重算（不据此指认越权）。实际F07-R4/下8份RV6命名报告/声明及cp0..cp4证据目录存在，未复算全部证据SHA256/源身份；未独立运行模型或生产。G01/G08历史缺口保留。
- 读取 RV6_FINAL_HANDOFF_REPORT、RV6_REWORK_HANDOFF_DECLARATION、RV6_CP0_FROZEN_COMPAT_ANALYSIS、TASK-F07-R4 §5.2–5.4/7、r4-model.ts、rv6-enumerate.ts、rv6-verify.ts、invariants.ts、cp4/rv6-cp4-enumeration.json。执行者自验 DESIGN_READY_FOR_REVIEW 作为收件历史保留；CP0三项动态RED、CP1 10/10、CP2 11/11、CP3 4/4、CP4 8/8及9/9为执行者报告，本主控未复跑。A–H恢复分类方向合理，解决全称禁止同进程合成的设计冲突，但FRZ-E-01/F-01未包含广告或恢复屏障内回调，F以MIGRATE失败替代原tick写盘失败，不能据此关闭RV5-P1-01/02；须继续原冻测试语义联合复核。
- 初步阻塞 PR-01（关联RV3-P2-01/G07，旧缺陷复验未通过，非新增独立根因）：实际cp4枚举500000尝试/0 oracle违例，10 seeds每seed50000，maxExternal=4,maxSteps=4,deepSamples=0；DFS120000尝试0样本；原BFS formal/custom各3个HSHS样本 external=steps=6，无内部微步骤。扩展枚举脚本:133–142先step后无条件计event/IO/RECOVER，拒绝也计入（各seed拒绝17213～21023），:171–178 clockRollback用TICK/RECEIPT存在替代实际回拨判定、txFourOutcomes只检验某计数>0；:38–89仅两个STAGED seeds，其余AUTO；实际txOutcomes只有AD_REWARDED/OFFLINE_CREATE/MIGRATE，未见AD_COMPLETED/LOCK/OFFLINE_ADVANCE/WORLD_TAIL。不能将尝试次数等同合法执行、四结果计数等同必验联合窗口。原任务§5.4明确深度或必要组合未达到列BLOCKED，披露预算不能使G07 PASS。应以受控分域+联合路径证明，不要求盲目扩预算。
- 初步阻塞 PR-02（关联RV1-P2-01/RV3-P2-03/T18）：r4-model.ts:988–1005 TX_IO 对UNCERTAIN_APPLIED直接applyTxPayload，:271–303更新实际工作状态cursor/报告相关责任/奖励/配置等，随后freeze；:1115–1140 RECOVER(VALID)仅清FROZEN/队列并继续，没有独立已确认快照与物理候选的明确采纳步骤，CRASH亦保留工作状态。FINAL_IO:953–975同类先更新reports/offline/tail；T18:457–467明确允许UNCERTAIN_APPLIED增加rewarded计数。报告自述确认分离，但需证明未确认物理候选与已确认公开状态确实分离、NONE不错误采用、重复恢复恰一次；目前不能关闭原事务模型缺陷。此为静态读码，非生产故障证实。
- 初步阻塞 PR-03（关联RV1-P1-01/RV1-P2-02/RV3-P2-02）：r4-model.ts:830–861 MIGRATE已增加当前version/claim/队列门禁，但:resumeAfterTx 约347–375 AD_REWARDED确认若restore.step=MIGRATE直接发布RUNNING并清restore/exec，绕开该共同门禁；MIGRATE确认分支亦直接发布phase并在部分条件清tail，不完整重验新通知。需以恢复中已登记广告、COMPLETED/REWARDED间HIDE/SHOW、旧版本完成时实际联合序列核验；静态疑点，不称已动态复现。
- 初步阻塞 PR-04（关联RV2-P1-02/RV4-P1-03）：r4-model.ts:1079–1113 LAUNCH/RECEIPT/WATCHDOG requestId仍可选，缺省默认当前请求；LAUNCH仅检查CREATED、不检查orphaned或合法调度所有权，CRASH:1151–1182标orphaned但不阻止其后LAUNCH。旧来源显式id的拒绝改善保留，仍需验证省略来源和冷启动前后事件域合法性，不把任意模型事件当真实调度凭证。静态疑点待复核。
- 当前收件状态 SYSTEMATIC_REWORK_DELIVERED_MASTER_REVIEW_PENDING / PRE_REVIEW_BLOCKED（G07明确未达验收；其余PR为初步静态阻塞线索，尚未完成19项逐项关闭裁决）。父任务 BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED 不升级；保留8P1/11P2及历史MR/REV/INV、G01..10、OBS、MODEL_PARTIAL、NOT_RUN。主控下一步固定737c4eb...按CP0/事务/FIFO/时钟身份/oracle分域复核，不盲目再做全域重复审核；执行者已停止，不启动新整改/独审/R5-B/FE-004/冻结/main合并/tag。仅追加本动态任务书；实际新归档SHA由远端读回核验，不改候选和业务。


### 2026-12-12 收件证据补充核验（BE-010-F07-R4-RV6-REWORK-MASTER-RECEIPT-EVIDENCE-02）

- 关联既有收件事件 BE-010-F07-R4-RV6-REWORK-MASTER-RECEIPT-01，实际已归档于 856d340ea55fbf855db2c6d65b520076eb84807b；本次条件写入前发现远端由固定候选 737c4eb8635ba94441b8dacd7d777298f0a5453f 前进至该收件提交，重新核对其单父、仅本动态任务书变更、历史前缀完整和事件内容后，依PM-002 §4.3避免重复归档。仅追加本次新增独立证据核验，固定候选不变。
- 实际完整树比对：从授权归档 f3225d2 至候选66变更路径，均在执行者白名单内；从原b1531e9至候选67路径（多本主控动态台账治理追加），报告53文件统计口径需修正。保护路径及根文件零差异、旧证据目录未改。未核验实际Windows本地工作区。
- CP4 FINAL_HANDOFF_REPORT §11列11份文本证据已逐文件按远端读回UTF-8内容独立复算SHA256，11/11 MATCH（散列实现经标准abc向量自检）；本次并非复算历史ZIP/1242，也未完成CP0–CP3所有证据摘要。source-identity.txt所列12个无路径hash按报告顺序核查：7个原始Git blob直接匹配，5个文件 types.ts/r4-model.ts/invariants.ts/scenarios.ts/enumerator.ts 原始CRLF Git blob分别eb5bb472552cb34995f1992806da297b5f1e4b39/d40057d24f551f0b92ceee36c19677c73e496109/bf428d5be7e66f927356a30f3778f18e320105dd/5e052f3c2e319e7b41e77b40a1cf8b38bf7f0e67/9b3010733a02181847c2d2979c95ce1cbea3dc3a，逐文件实际原字节Git blob SHA1重算匹配远端；转LF后精确匹配清单819dbee/7809e7d/4e6c250/5e770f9/c649bfc。故为换行口径差异，12/12内容身份可对应，不认定实质源码漂移；原Git blob声明应区分实际远端blob、归一化摘要及路径。未复跑候选模型/生产。
- 补充初筛 PR-05（沿用RV2-P2-02/G06，非新增独立计数）：当前invariants.ts:74–125仍以prev.offline且新报告fromSession为创建验证条件、仅验证源acc，留存ledger不覆盖起点直接continue，未拒绝ONLINE/AD_MAPPING混入报告覆盖，tileOk=false亦直接continue。原OFFLINE[100,200]+ONLINE[200,250]+WORLD_ONLY[250,300]反例仍无明确拒绝条件；创建时有限字段核验不是完整覆盖等价证明。静态残留，动态复跑NOT_RUN。
- 补充初筛 PR-06（沿用RV3-P2-04/G06）：rv6-cp4-verify.ts的POS-T17-T18-CLEAN仅base()空初态checkInvariants，没有活跃执行者/事务的适用前提命中；新增目标负探针为有效改进但不替代原16项非空正向、相邻合法对照及逐事件oracle。rv6-enumerate.ts约194–231定向DFS未见调用checkInvariants；无样本已披露，不据此声明该DFS存在实际漏检反例。G06/G07不足以通过，原PR-01..04保留，当前状态PRE_REVIEW_BLOCKED / MASTER_REVIEW_PENDING，未启动新整改、独审、R5-B、冻结、合并或tag。原19项不关闭，完整工作包复审尚未完成；下一步固定737c4eb8635ba94441b8dacd7d777298f0a5453f完成实际业务及验证复核。仅追加本文件，保留历史前缀，归档后重新读回。


## 2026-12-12 RR1 WP-A/WP-B 定向主控复审（BE-010-F07-R4-RV6-REWORK-MASTER-RR1-RESULT-01）

- 负责人本次同会话指令“那就开始复审吧”，沿用既有GPT-6.2主控职责、固定新候选及RR0收件/复审安排，不授权任何生产实施、设计者再整改或独审。时间2026-12-12 Asia/Taipei（会话约07:54），模型自述GPT-6.2，额度/子档位UNKNOWN，DeepSeek已交付停止，独审UNASSIGNED。固定审核对象 737c4eb8635ba94441b8dacd7d777298f0a5453f；实际归档前dev/be-010 6e704a12c31e178a48510fcb51059cefede59a6a，重新枚举52 heads，main e91c378c6051a9a2974a8b537e51598c281bdb0d、dev/be-009 f152de61fd5a4adeba14991e5dc3489d92eb0105、dev/fe-003 1df727d46759f5e0427a20c6e6f21c13722fa571 未变。RR0已归档收件856d340与补证6e704a1。固定候选不随治理追加变化。
- 实际读回 RV6_CP1_REPORT、当前model/src/rv6-verify.ts、cp1/rv6-cp1-verify.json、cp4/rv6-cp4-probes.json、r4-model.ts/types.ts/invariants.ts关键转换，以及固定R4生产5d380120的application.ts:313–366、1296–1365、1470–1565、1567–1614；对照原冻结r4-time-evidence.test.ts:213–232/298–329（RR0已读）。CP1原始JSON确有10/10 PASS终态摘要，RV1-FIFO-01原报告cursor5500/报告1/nextObjectSeq2、突变offline:2；CP4源码已改入口采样导致当前rv6-verify断言cursor5400，不把CP1旧轨迹当最终候选实际轨迹。当前CP4回归日志为执行者报告，CP1场景脚本run生成recs但scenario未将recs保存至results（即便RV6_FULL_TRACE开关也无实际填充），现有CP1 JSON无逐步recs。CP4 POS-RETRY-CLOCK-01 原始结果报告[1100,2400]、target2000，纠正后恢复一份报告。主控未独立执行模型/生产/本地工作区，新增反例为静态推导，不称动态复现或生产故障。
- RR1-01（原RV1-P2-01/RV3-P2-03及PR-02，未关闭；物理确认语义阻塞）：固定 application.ts:313–320 freezePersistence 将state恢复confirmed；:339–361只有COMMITTED更新confirmed/state/revision，UNCERTAIN冻结；:1607–1614由RECOVERED_VALID adoptLoaded后恢复。当前model/types.ts:126–176只有单套cursor/offline/reports/rewards/config与pendingTx/txLog，无独立confirmed快照及不确定物理候选。r4-model.ts:954–1007 FINAL_IO及TX_IO的UNCERTAIN_APPLIED直接push report/delete offline或applyTxPayload，再freeze；applyTxPayload:272–305会推进cursor、消费claim、完成广告、奖励或迁移；RECOVER:1115–1141 VALID仅解除FROZEN并清队列，NONE保留已经提前应用的状态。TX-AD-02（rv6-verify.ts）甚至在UNCERTAIN_APPLIED后且RECOVER前断言request COMPLETED、completed=1，T18:457–467允许未确认UNCERTAIN_APPLIED增加rewarded，故这是明确模型/测试语义冲突而非仅证据不足。静态扩展：STAGED正常广告至AD_COMPLETED OK，AD_REWARDED UNCERTAIN_APPLIED，在RECOVER之前已加rewarded/quota且终态REWARDED；随后RECOVER NONE仍留此状态，不能表达旧confirmed COMPLETED与新物理候选分别存在。FINAL同理提前删除旧offline。未宣称用户实际已获错奖；需分离confirmed/physicalCandidate/uncertain及其采纳，独立oracle校验未确认不改确认事实、NONE保持原确认状态、VALID按真实身份选择/采纳，覆盖四结果及CRASH。STAGED确有COMPLETED-only有效中间态，AUTO默认仍同一转换完成两次提交，仅记录两个日志；须以单一权威事务语义或实际细化等价证明覆盖，不将日志拆分当物理边界。保留TX-AD-01/TX-TAIL-01确定失败/未落盘成功重试成果。
- RR1-02（原RV3-P2-02及PR-03，未关闭；FIFO事务所有权阻塞）：r4-model.ts:50–55 fifoBusy包含pendingTx，但:880/905 DEQUEUE_HIDE/SHOW只检查exec；:1010–1077普通TICK经arbitrate stagePendingTx而不创建exec；:246–268 ensureOwnership可直接覆盖pendingTx，:985–987 TX_IO只检查tx.kind。合法前缀（STAGED seedPF）：BEGIN_AD SPEED m100/w1100，LAUNCH150/1150，RECEIPT COMPLETED250/1250，TICK300/1300→pending AD_COMPLETED、exec无；HIDE400/1400合法通知；DEQUEUE_HIDE450/1450不应允许却可推进ONLINE至1400并将pendingTx覆盖成OFFLINE_CREATE，原TX_IO AD_COMPLETED随后NO_PENDING_TX。先前合法通知不等于允许下一任务在前一FIFO事务在途时出队，此为模型非法调度被接受的静态反例，不宣称真实FIFO会这样执行。相同风险包括RESTORE_STEP重复提交当前阶段及DELETE仅phase/persistence门禁清掉pendingTx（后者待并入RR2异步身份复核）。要求普通命令、广告仲裁、恢复、迁移/删除等所有物理事务拥有唯一任务/事务身份，通知可同步到达但下一任务不能覆盖在途，IO结果匹配唯一实例而不只kind，重复/过时结果和非法出队零写入，独立oracle验证前后态不丢失事务。原FIFO-ORDER-01乱序拒绝及旧restore互相覆盖修复保留，不足关闭全部FIFO。
- RR1-03（原RV1-P1-01/RV1-P2-02及PR-03，部分修复但未关闭；统一RUNNING/迁移出口）：r4-model.ts:830–861正常MIGRATE步校验showVersion、taskOrder、pendingClaims，原RV1-FIFO-01路径有改善；但:347–376 resumeAfterTx AD_REWARDED若restore.step=MIGRATE直接visible?RUNNING:BACKGROUND并清restore/exec，不重验版本/队列/claim，tail也不释放；MIGRATE确认出口只验tailCovered再清tail并发布，未重验同步新HIDE/SHOW后的版本。静态扩展：取可见final确认后带已登记合法广告回调的恢复，RESUME→CONCLUDE(STAGED)→restore=MIGRATE且AD_COMPLETED待确认，TX_IO AD_COMPLETED OK→待AD_REWARDED；期间HIDE→SHOW合法同步通知（旧restore版本、新claim/队列），TX_IO AD_REWARDED OK直接RUNNING、清exec/restore、tail仍在，绕过正常MIGRATE门禁。未动态复现，不宣称已重复额度。INV-T16:405–440主要检查tail清除，不检tail仍存在的非法RUNNING发布；T17仅检查restore/exec匹配及队列序，不能替代共同发布前态oracle。另 migrateGate:615–625把恢复任务自身exec和tail视为DEFER，正常restore MIGRATE:845–858调用runMigrate后直接发布RUNNING并清tail，若migrateRequested=true则实际迁移会延期（并非证明永远无法经外部MIGRATE再次执行）；固定application.ts:1510–1535先concludeAds、upgradeSaveConfiguration成功才发布RUNNING；须明确可证明的合法DEFER例外、恢复任务自身执行权与其他任务区分，避免为了tail守卫永远挡住当前合法迁移。原TX-MIG-01只测直接迁移+HIDE，未覆盖恢复管线广告/迁移确认出口联合交错。要求统一可重入的publishRunning判别、合法后续任务恢复、不绕过迁移/广告失败门禁，覆盖新HIDE/SHOW到达于各确认窗口及所有端口。
- RV5-P1-01：A–H分类方向认可，原全称禁用同进程合成撤回；FRZ-E/F/C可建立一份合法报告的执行者摘要有效，但FRZ-E/F均无活动广告及屏障中回调，F用MIGRATE IO_FAIL替代原TICK失败（实际模型TICK直接advanceTo，无ONLINE物理故障事件）；原冻结测试realHide=false/true × expiresAt±1的真实联动尚无等价证明。CP0分类判别器按“有final报告”与“无final报告”写法不足区分已合法RUNNING后存在历史报告，实际代码以surviving tail为依据较合理，需以已有历史报告+新普通故障对照明确，不把所有历史报告当尾。此项PARTIAL/BLOCKED，当前不要求负责人改冻结规则。RV4-P2-01原时钟纠正重复SHOW反例在cp4 POS-RETRY-CLOCK-01读回报告通过，源码每SHOW入队、START纠正clockFrozen方向一致，标SCOPED_MODEL_EVIDENCE_PASS（非主控动态复跑、非全部正式关闭）；原成果保留。
- RR1七项阶段矩阵：RV1-P1-01 PARTIAL（原特定路径改善，事务出口RR1-03）；RV1-P2-01 REWORK_REQUIRED（RR1-01）；RV1-P2-02 REWORK_REQUIRED（RR1-03）；RV3-P2-02 REWORK_REQUIRED（RR1-02）；RV3-P2-03 REWORK_REQUIRED（RR1-01/02）；RV4-P2-01 SCOPED_MODEL_EVIDENCE_PASS（最终闭环待RR4）；RV5-P1-01 PARTIAL/BLOCKED（E/F联合证据缺口）。以上3个核心阻塞均映射已有19发现，不新增独立P级计数或宣称全部关闭。G03/G04/G05/G06/G07尚不满足，父任务 BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED；阶段RR1_REWORK_REQUIRED。保留MR2/MR3、原12REV/16INV、新T17/T18、历史OBS、MODEL_PARTIAL、NOT_RUN、G01/G08/G10历史证据限制。下一RR2可在同一固定候选上对独立时钟/身份路径进行静态复审，依赖事务通过的结论保持BLOCKED；不启动DeepSeek新整改、独审、R5-B、FE-004、冻结、main合并/tag。本阶段仅追加本动态任务书，候选未改，远端实际归档SHA外部读回证明。


## 2026-12-12 RR2 WP-C/WP-D 定向主控复审（BE-010-F07-R4-RV6-REWORK-MASTER-RR2-RESULT-01）

- 负责人同会话指令“继续下一阶段”，沿用已归档主控复审范围，GPT-6.2（非独审、额度/子档位 UNKNOWN），DeepSeek 已交付停止，独审 UNASSIGNED；不扩张任何授权。固定候选 737c4eb8635ba94441b8dacd7d777298f0a5453f，归档前实际 dev/be-010 16a6170a7f6ef0788fa9bbb5ab4aecb318982aff；完整枚举52 heads，main e91c378c6051a9a2974a8b537e51598c281bdb0d、dev/be-009 f152de61fd5a4adeba14991e5dc3489d92eb0105、dev/fe-003 1df727d46759f5e0427a20c6e6f21c13722fa571 未变。RR1阻塞保留，不将其依赖项判通过。读取 RV6_CP2_REPORT、rv6-cp2-verify.ts、cp2/rv6-cp2-verify.json、当前 r4-model/types/engine-common/invariants，TIME_COORDINATE_PROOF、PROPOSED_TIME_MODEL、R5_B_DESIGN_BASELINE、STATE_TRANSITION_SPEC，固定生产5d380120的ad-time.ts:80–214、application.ts:1174–1220/1418–1470及RR1已读1470–1535/1296–1365。CP2原始JSON确有11/11 PASS终态摘要，非本主控动态复跑；未独立复算CP2全部SHA256、未运行模型/生产/Windows工作区，NOT_RUN。CP4已独立核验11摘要及模型身份的RR0证据保留。
- 原RV2-P1-01：CP2-TARGET-ROLLBACK/JUMP原始结果均 target=settledUntil=3000, endedAt=3400；源码 START 646–659 与 LOCK 739–752 同用r.snapWall，原入口样本被后续锁定采样改变的反例得到修复，标SCOPED_MODEL_EVIDENCE_PASS（最终关闭待RR4）。仍须补物理确认及高水位联动：固定application.ts:1459–1465首次LOCK同时更新highWater/lastWall至入口wall；当前AUTO LOCK及STAGED applyTxPayload LOCK仅设置target，不更新highWater，可能在LOCK确认后、ADV_OFFLINE前接受较低的恢复样本，尤其wall远超deadline且target受裁剪的情况。此为静态待核的冻结高水位缺口，归RR1确认机制及本项关联，不额外计新P1；一次性target方向保留。
- RR2-01（原RV4-P1-01，REWORK_REQUIRED）：当前ensureOwnership约195–255仅在a>C或a不可证明时检查H-wX>tol；a==C或a<C且可解释时直接建档。静态扩展合法前缀seedPF C=H=1000,m0,w1000；TICK(m9000,w10000)→C=H=10000；HIDE(m9000,w10000)→a=C=10000；DEQUEUE_HIDE(m9100,w7500)→H-w=2500>tol2000，仍直接openOffline，违反固定application.ts:1303–1307所有实际开档前sampleClock。现模型也未在ensureOwnership验证mX/wX安全整数；例如C=H=a=1000的真实HIDE后负wall可能直接建档。SHOW接管使用历史通知样本而非当前出队样本（r4-model:389–400），建档后才执行START严格门禁，需统一当前执行采样及责任保留/零非法写入。CP2-HIDEGATE-01原无证路径确已改善：首次cursor1000/offline无、纠正后报告[1000,11400] target11000；不得据此称所有分支通过。要求a<C/a=C/a>C/a不可证明、非法数值、tol±1、HIDE与SHOW接管、合法ZERO/TAIL/已有offline路径分别明确是否需建档门禁；不为无建档操作新增无关限制。
- RR2-02（原RV4-P1-02，PARTIAL/REWORK_REQUIRED）：CP2-EVID-DEGRADE-01原结果FAILED/AD_ABANDONED/CLOCK_CROSS_DEGRADED、合法750ms对照REWARDED completedAt2100；原正向墙跳TICK路径已改善。TIME_COORDINATE_PROOF §PF-1b line38明确超容差只关闭广告基座（active封口、清suspended、在途PROVEN broken、后续UNPROVEN、已登记回调固定、业务不阻断）。但r4-model:105–128 degradeAdEvidence仅置当前request.broken与diag，sampleClock继续保留PF/active，后续可再次从原失证基座创建PROVEN；HIDE:61–81非法投影时仍保留suspended，不置在途broken；resumeAdTime:157–176投影失败保留source且不标broken；adClockNow:475–489前台只核m与anchor，无墙钟交叉校验。需区分业务时钟与广告证据真正失效、全部观察入口、合法重新建立及旧请求lineage不可复活；不要求已登记可信回调被重判。此为源码/设计语义差异，未执行扩展反例，不称已发生错误发奖。原失证路径保留。
- RR2-03（原RV5-P1-02，PARTIAL/BLOCKED）：实际CP2-AWAY--1/0/+1原始结果61099/61100 REWARDED、61101 FAILED/AD_EXPIRED，source均AWAY_WALL；当前mapReceipt:459–471确已移除!visible要求，原SHOW通知后FINAL等待时的回调误拒得到改善。然CP2脚本均在FINAL_IO之前投递回调，且仅一个抽象wall-only入口；当前applyRestoreStep:811–826先RESUME（resumeAdTime清away），再CONCLUDE、MIGRATE，固定application.ts:1509–1518先final commit、concludeAds、upgrade、最后resumeAdTime。若合法回调到达当前提前RESUME与CONCLUDE/后续物理提交之间，旧away已清且wall-only无前台mono，可能被登记UNVERIFIED；需与真实冻结屏障/可达调度对照，不能把静态疑点称动态故障。固定ad-time.ts:140–160明确basis===undefined才回退active/suspended，显式null代表不可证明；当前resumeAdTime:161 basis??active??suspended与其不同（候选PROPOSED/STATE亦写此规则），必须论证冻结兼容/失证不可复活，若有产品契约冲突需负责人裁决。结合RR1事务和RV5-P1-01的E/F路径，补direct/provider及真实HIDE/普通在线故障、FINAL确认前后、广告仲裁/提交/迁移屏障与有效/失证对照，保留原端点修复。
- RR2-04（原RV2-P1-02及RV4-P1-03，REWORK_REQUIRED/PARTIAL）：types.ts:186–193 LAUNCH/RECEIPT/WATCHDOG requestId可选；r4-model:1079–1113仅有值时验证，缺省默认当前请求/session/watchdog。CP2-ASYNC-ID-01旧显式ID回调/看门狗均STALE_ASYNC_EVENT，B REWARDED，方向保留；将同一场景旧A的RECEIPT省略requestId（事件域允许）后B可被登记/settled，后续TICK用B的创建线映射并发奖，原来源不可追踪。若主张缺省为测试简写，必须在适配层显式绑定且不允许原始状态机/枚举默认当前请求，证明所有真实事件合法来源。LAUNCH只查CREATED、不查orphaned/启动任务/进程所有者/恢复状态；CRASH标orphaned后若旧LAUNCH在恢复仲裁前到达，仍可创建live session并置SHOWING，使arbitrate:549的orphaned&&!session关闭条件绕开。CP2-ORPHAN-01冷启无延迟launch路径确报告旧孤儿终结、新CREATED；尚未覆盖旧启动任务、同档非冷启失去调度所有者及合法pre-launch对照。普通PROVEN CREATED无session的arbitrate:584–589仍无明确有界终态/真实待启动任务凭证。须显式epoch/requestId/进程及任务所有者、不可伪造的合法来源域、缺源拒绝和零写入；RR1事务实例匹配及DELETE清除在途pendingTx归同一所有权问题，不重复增加P级数量。不指称真实生产已经发生跨档奖励。
- 原RV2-P2-01：当前NEWGEN:1218–1264明确清advanceLedger/basisLedger/notifications/diag/txLog/reports/quota/claims/restore相关内存、lastCompletedShowVersion/migrateRequested等，CP2-NEWGEN-01原始摘要epoch2，后续ledger仅ONLINE[3000,3100]；原MR2-SAMEGEN保留方向。CP2-NEWGEN使用手工deleted fixture（旧报告endedAt1600而seed cursor1000），是清理定向测试，不是完整可达删除/物理确认轨迹；CP2-ASYNC-ID提供实际DELETE/NEWGEN前缀但无全部历史字段。原旧账本污染路径标SCOPED_MODEL_EVIDENCE_PASS，最终关闭仍待合法可达历史+确认删除/新档以及同档时钟世代对照（依赖RR1事务身份），不因为version/taskSeq单调保留就认定跨档污染。
- RR2阶段七项：RV2-P1-01 SCOPED_MODEL_EVIDENCE_PASS（原反例，确认/高水位待核）；RV4-P1-01 REWORK_REQUIRED；RV4-P1-02 PARTIAL/REWORK_REQUIRED；RV5-P1-02 PARTIAL/BLOCKED；RV2-P1-02 REWORK_REQUIRED；RV2-P2-01 SCOPED_MODEL_EVIDENCE_PASS（原隔离反例）；RV4-P1-03 PARTIAL/REWORK_REQUIRED。四组残留映射原19项，不新计数。阶段 RR2_REWORK_REQUIRED / DESIGN_BLOCKED，父任务不升级，尚未最终关闭原项；RR1与RR0限制、MR2/MR3/12REV/16INV+T17/T18、OBS、MODEL_PARTIAL、NOT_RUN均保留。下一RR3独立审WP-E/F冻结经济/文档与Oracle/覆盖，依赖已知缺陷的通过结论BLOCKED，随后RR4汇总；不启动DeepSeek新整改、独审、R5-B/FE-004、冻结、合并或tag。仅追加本动态任务书，固定候选及业务不改，远端读回后方完成本阶段归档。


## 2026-12-12 RR3 WP-E/WP-F 定向主控复审（BE-010-F07-R4-RV6-REWORK-MASTER-RR3-RESULT-01）

- 负责人同会话指令“继续复审”，沿用已归档主控复审范围；实际主控GPT-6.2（非独审，额度/档位UNKNOWN），DeepSeek已交付停止，独审UNASSIGNED；不扩大授权。固定候选 737c4eb8635ba94441b8dacd7d777298f0a5453f，归档前实际dev/be-010 7e9dc75609ed10ab2da92df3e9d3e6a6657d86a2；重新枚举52 heads，main e91c378c6051a9a2974a8b537e51598c281bdb0d、dev/be-009 f152de61fd5a4adeba14991e5dc3489d92eb0105、dev/fe-003 1df727d46759f5e0427a20c6e6f21c13722fa571 不变。RR0–RR2原记录有效，固定候选不随治理追加变动。本轮实际读回RV6_CP3_REPORT、rv6-cp3-verify.ts及cp3/rv6-cp3-verify.json、RV6_FINAL_HANDOFF_REPORT、TASK-F07-R4 §5.1–5.4/§9、CONTRACT_TRACEABILITY、OPEN_DECISIONS_AND_LIMITS、R5_B_DESIGN_BASELINE、LIFECYCLE_TRANSITION_DESIGN、INVARIANT_VERIFICATION_MATRIX、STATE_TRANSITION_SPEC、invariants.ts、negative-controls.ts、enumerator.ts、rv6-enumerate.ts及cp4枚举JSON；对照固定R4 5d380120的packages/game-application/src/save-validation.ts:110–149/512/551起及packages/game-core/src/engine/world.ts:29–64。未独立运行模型/生产/Windows工作区，新增反例静态推导，不称动态复现；CP3全证据SHA256未独立复算，CP4十一摘要RR0独立复算有效。
- RR3-01（原RV4-P2-02，PARTIAL/REWORK_REQUIRED）：CP3原始JSON四项均PASS，TICK cursor1728057601000/day20001，OFFLINE afterCursor1728057601000/day20001，AD day20001/usedByDay20000:SPEED1，FROZEN-INEQ report[1000,3400] deadline2000/settledUntil=target2000/lostMs1400。保留原业务日滚动、发起日归属、冻结关系修复。当前step统一max(quota.day,businessDay(cursor))在非拒绝转换后执行；invariants T13只检落后/单调，非冻结save-validation:112的严格等式。T13对已确认物理事实依赖RR1-01。CP3-DAYROLL-AD普通TICK已先跨午夜，不能单独证明AD_MAPPING本身跨日，且未覆盖STAGED COMPLETED-only/失败恢复跨午夜。固定world.ts:29–64日边界裁剪保留当日/前日/活跃CREATED/SHOWING或COMPLETED发起日；模型未表达裁剪，INV-T15约376–377同档usedByDay从非空变空一律flag，可能误拒合法裁剪（例如仅第D日SPEED记录，无活动请求，跨至D+2日），应按实际保留键/日边界/活动请求判断，不把合法清理当跨世代污染。此非新增真实经济实现范围；补最小冻结摘要、等式、受控失败和合法裁剪对照，不要求完整经济引擎/其余配额组，原MODEL_PARTIAL保留。
- RR3-02（原RV5-P2-01，PARTIAL/REWORK_REQUIRED）：CONTRACT_TRACEABILITY:28–29已纠正cursor<=deadline错误，BASELINE §14已有唯一权威及历史优先序，A–H分类和历史maxSteps22更正有效；但BASELINE:154/161、STATE §4.4/4.12、LIFECYCLE:21/45明确截断EVIDENCE_BLOCKED/未确认不得推进/采纳后建tail，与实际模型直接跳过截断及UNCERTAIN_APPLIED提前应用（RR1-01/RR3-03）不一致。TIME_COORDINATE_PROOF PF-1b要求关闭active/清suspended，模型保留PF（RR2-02）。OPEN_DECISIONS:18同时披露截断直接跳过、:25仍要求EVIDENCE_BLOCKED；§1/§32对诊断丢失、离线收益限制、编号的描述需区分负责人已批准的特定跨重启范围与其他未决OBS，不把所有跨重启路径一概接受。BASELINE:156最终报告窗口仍需明确合法RUNNING前提；保留历史文档原件，当前入口引用链及模型/矩阵/验收/风险逐条对齐，不得仅更改报告状态掩盖实际缺口。此前RR2-03的显式null与undefined恢复证据语义冲突一并收口。此项为原文档缺陷延续，不重复计数。
- RR3-03（原RV2-P2-02、关联PR-05/G06，REWORK_REQUIRED）：实际invariants.ts:74–125在prev.offline且新报告fromSession才校验源字段，保留ledger起点缺失直接continue；只处理OFFLINE_REPORT/WORLD_ONLY，其他模式仍更新cur；tileOk=false直接continue。静态故意错误状态探针：报告[100,300] settledUntil=200 target=200，连续ledger OFFLINE_REPORT[100,200]+ONLINE[200,250]+WORLD_ONLY[250,300]，对应prev.offline字段及acc均合法，现遍历offlineEnd=200/sawWorld=true/cur=300无目标违例；AD_MAPPING替代ONLINE同理。此为NEGATIVE_CONTROL oracle探针，不冒充真实可达生产路径；另在报告创建前ledger已截断时，无经独立证明的完整历史，源acc等式不证明每段mode/无重叠。当前INV-T15:354–389独立report/session序列检查有改进，但活动offline.id与报告sessionId重复无明确排除，epoch前缀检查不完整；固定save-validation.ts:139明确report.sessionId!==offline?.id。新增同源活动offline/已有报告、非本epoch、fromSession错误逃逸、多个报告一次新增、截断及合法证明保留等目标探针，按完整覆盖/持久证明/实际不可判定EVIDENCE_BLOCKED分类；不能把合法历史后续截断一律当运行时错误。MR2-P1-03原身份序列方向保留。原RV2-P2-02未关闭。
- RR3-04（原RV3-P2-01/G07，REWORK_REQUIRED）：实际cp4 JSON totals500000 attempts/0 oracle违例、10 seeds各50000/nodeLimitHit all-seeds，逐seed拒绝计数合计186816，未标拒绝313184（不等于有效转换）；扩展maxExternal=4/maxSteps=4/deepSamples=0/deepInterleaving=false；DFS120000尝试无样本；另域formal/custom各3条HSHS样本external=steps=6，未证明内部IO/confirm/dequeue。实际txOutcomes只有AD_REWARDED、OFFLINE_CREATE、MIGRATE，未见LOCK/OFFLINE_ADVANCE/WORLD_TAIL/AD_COMPLETED四结果联合覆盖。rv6-enumerate.ts:120–180对拒绝仍累计event/outcome及覆盖计数，txFourOutcomes只要求任意非零，clockRollback只判断TICK与RECEIPT键；:194–243 DFS无checkInvariants、无实际命中样本。seed build不核拒绝与目标seed谓词，runSeed固定formal，8 AUTO/2 STAGED；enumerator.ts:50–90有实际新增四结果/DELETE/NEWGEN等事件域，保留改进，但默认异步事件省来源、在pendingTx无exec时仍可生成出队（关联RR1/2），不可把非法调度算作有效覆盖。stateKeyV2纳入新事务/队列字段，尚需复验新增字段与剪枝等价。原静态任务书§5.4硬性要求>=6外部事件、4次H/S及2其他外部事件且关键微步骤、可达种子、有效联合交错、双入口、真实时间边界等；必要覆盖未达须BLOCKED，公开截断不能使G07 PASS。建议按窗口分域+目标联合交错、精确前置/结果/有效确认/拒绝计数、逐事件oracle及样本轨迹，而非机械扩大预算。原15 mutation/34 probe/16 positive/30+边界等有效结果不否定。
- RR3-05（原RV3-P2-04/G06，REWORK_REQUIRED）：negative-controls.ts:535–571旧16项positive runner仍用终态predicate+scenario断言+全局零违例；T04 predicate为无AHEAD_UNEXPLAINED且READY，未命中必须冻结的适用前提；T05/T12 every无非空要求（不称实际轨迹必为空）；T16终态无tail/offline/报告1不证明合法释放的全部前置；T10仅端点，未验证完整模式覆盖。runMutations:35–53允许任意场景断言或任意INV失败算检出，目标检测应按实际机制分开记录。CP4新8探针原始结果PASS，负探针按目标inv检查有进步，但POS-T17-T18-CLEAN仅初始状态clean，未命中活跃FIFO/物理待确认前提。CP1/2/3证据为终态摘要，不能自动等价全逐事件记录；保留已有有效执行结果，新增逐步适用谓词/命中次数、真实合法前后态、针对目标违例/相邻合法对照、拒绝码及零写入/下一步活性，防止通过降低断言或扩大拒绝取得假绿。G06未满足。
- RR3五项阶段矩阵：RV4-P2-02 PARTIAL（原滚动通过/冻结裁剪及确认待补）；RV5-P2-01 PARTIAL（部分文档修订有效，规则不一致未关闭）；RV2-P2-02 REWORK_REQUIRED；RV3-P2-01 REWORK_REQUIRED；RV3-P2-04 REWORK_REQUIRED。均映射原19项，不另计P级数量。状态 RR3_REWORK_REQUIRED / DESIGN_BLOCKED；RR0–RR3均已完成阶段复审，19项原发现均有阶段判断，尚未完成RR4最终裁决/正式关闭；父任务BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED。G06/G07明确不通过，G03/G04/G05/G09受前述阻塞；保留原MR2/MR3、12REV/16INV及T17/T18、OBS、MODEL_PARTIAL、NOT_RUN、历史证据缺口，原GATE-ORIGINAL11/A1 8/A2 3/REG140/BE009 246不降。下一步RR4汇总全部残留与已修复范围、明确最小必要整改方案和待授权事项；不启动设计者返工、独审、生产实施、冻结、合并、tag。仅追加本动态台账，不改候选和业务。实际远端读回后完成本阶段归档。


## 2026-12-12 RR4 主控最终复审裁决与最小必要整改建议（BE-010-F07-R4-RV6-REWORK-MASTER-RR4-RULING-01）

- 负责人同会话指令“继续”，沿用已归档RR0–RR4主控复审权限；GPT-6.2主控（非独审、额度/档位UNKNOWN），DeepSeek 4.1 Flash 1017已交付停止，独审UNASSIGNED。此指令不构成新整改启动、角色恢复或实施授权。固定候选 737c4eb8635ba94441b8dacd7d777298f0a5453f，归档前实际dev/be-010 3f81b942fde8adbfa70a9617fd8d6bb1b461e313；重新枚举52 heads，main e91c378c6051a9a2974a8b537e51598c281bdb0d、dev/be-009 f152de61fd5a4adeba14991e5dc3489d92eb0105、dev/fe-003 1df727d46759f5e0427a20c6e6f21c13722fa571 不变。RR0收件856d340ea55fbf855db2c6d65b520076eb84807b及补证6e704a12c31e178a48510fcb51059cefede59a6a；RR1 16a6170a7f6ef0788fa9bbb5ab4aecb318982aff；RR2 7e9dc75609ed10ab2da92df3e9d3e6a6657d86a2；RR3 3f81b942fde8adbfa70a9617fd8d6bb1b461e313。实际重新读回上述阶段事件矩阵、固定候选RV6_DEFECT_TRACKING_MATRIX与TASK-F07-R4 §9。RR4仅汇总，不称独立动态复跑。
- **主控裁决 BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED；RR0–RR4 COMPLETE（主控静态复审及证据核验范围）；NOT_READY_FOR_INDEPENDENT_REVIEW。** 执行者自验DESIGN_READY_FOR_REVIEW作为历史候选报告保留，不接受为当前状态。原19项按原级别及原范围裁决：1项CLOSED_SCOPED_MODEL（P2），1项EVIDENCE_PENDING（P2），17项REWORK_REQUIRED或PARTIAL/BLOCKED（8P1、9P2）；仍18项OPEN（8P1/10P2）。此为主控对具体设计/模型缺陷的范围内裁决，不是独审通过、负责人FINAL_PASS或生产验收。RR1–RR3衍生问题按原ID关联，既不重复增加计数也不遗漏验收。
- 19项最终矩阵（原编号、等级不变）：RV1-P1-01 PARTIAL（常规MIGRATE原反例改善，所有RUNNING出口仍需统一，RR1-03）；RV1-P2-01 REWORK_REQUIRED（确认快照/tail，RR1-01）；RV1-P2-02 REWORK_REQUIRED（迁移门禁和异步完成出口，RR1-03）；RV2-P1-01 PARTIAL（同入口样本原反例通过，LOCK确认/高水位联动待补，RR2）；RV2-P1-02 REWORK_REQUIRED（可选异步来源/所有权，RR2-04）；RV2-P2-01 EVIDENCE_PENDING（NEWGEN原账本清理方向及定向原证据通过，缺可达完整历史/确认删除/新档与同档世代对照，依赖M1/M2，不预设必须重写清理）；RV2-P2-02 REWORK_REQUIRED（完整模式覆盖/截断/身份，RR3-03）；RV3-P2-01 REWORK_REQUIRED（有效联合覆盖，RR3-04）；RV3-P2-02 REWORK_REQUIRED（在途普通事务无完整所有权，RR1-02）；RV3-P2-03 REWORK_REQUIRED（两次提交/确认及AUTO等价，RR1-01/02）；RV3-P2-04 REWORK_REQUIRED（非空/目标验证，RR3-05）；RV4-P1-01 REWORK_REQUIRED（a<=C等分支门禁，RR2-01）；RV4-P1-02 PARTIAL（原TICK失证改善，基座及全入口失效，RR2-02）；RV4-P1-03 PARTIAL（冷启关闭原轨迹改善，孤儿仍可被启动，RR2-04）；RV4-P2-01 CLOSED_SCOPED_MODEL（仅原重复SHOW时钟纠正后无重试出口：当前enqueueShow每次入队，CP4 POS-RETRY-CLOCK-01原始证据报告[1100,2400]/target2000一份，与冻结重复SHOW入队一致，保留重复通知/零额外报告及真实运行时回归；不把其关闭扩至其他FIFO/发布/事务缺陷，模型未主控动态复跑）；RV4-P2-02 PARTIAL（原业务日滚动/发起日通过，确认等式/裁剪/跨日故障，RR3-01）；RV5-P1-01 PARTIAL/BLOCKED（A–H分类有效，E/F与冻结恢复屏障联动，RR1/RR2）；RV5-P1-02 PARTIAL/BLOCKED（原away端点通过，完整窗口及证据切换，RR2-03）；RV5-P2-01 PARTIAL（不等式/唯一入口/历史优先序有效，确认/截断/失证等矛盾仍在，RR3-02）。
- 原MR2-P1-01目标采样部分有效、确认与覆盖未关闭；MR2-P1-02跨档身份未关闭；MR2-P1-03独立序列及原报告碰撞反例有效，完整身份oracle未闭环；MR2-P2-01独立覆盖未关闭；MR3-P1-01及MR3-P2-01确认后tail方向有效，确认和释放未闭环。原12REV/16INV+T17/T18均保留各历史证据与待复验要求，不能以本次范围内关闭自动关闭关联REV/INV或全部MR。G01 PARTIAL（本次授权/身份/链/白名单通过，历史治理证据缺口保留）；G02 REWORK_REQUIRED；G03 DESIGN_BLOCKED；G04 REWORK_REQUIRED；G05 REWORK_REQUIRED（执行者命令通过但必要场景/等价性未证明）；G06 REWORK_REQUIRED；G07 MODEL_BLOCKED；G08 PARTIAL（历史来源/回归计划保留，既有未核验材料不追溯治愈）；G09 DESIGN_BLOCKED；G10 PARTIAL（本次候选及CP4 11/11 SHA256、12源码内容身份核验通过，原始blob与归一化口径、53 vs 66/67文件计数差异待更正，CP0–CP3全摘要未独立复算）。OBS-01/02/03/OBS-REW-01、特定已接受冷启动限制、MODEL_PARTIAL、NOT_RUN及历史ZIP/1242主控复算撤回NOT_VERIFIED全部保留；原GATE-ORIGINAL11/A1 8/A2 3/REG140/BE009 246及未来真实平台/生产门禁不得降。
- 下一轮建议仅修残留机制，不再次要求完整CP0–CP4推倒重做。不设新规范任务ID/分支，不改本次固定候选。M1（物理确认）：单一权威事务语义，明确confirmed、working（若必要）、candidate、实际物理未确认、恢复裁决与事务实例；UNCERTAIN_APPLIED不得提前发布确认游标/额度/报告/奖励/claim消费，RECOVER NONE保留确认事实，VALID/CRASH按真实持久身份裁决；LOCK同时保持冻结highWater/lastWall、target一次性；普通在线故障、offline、WORLD_ONLY/tail、FINAL、AD_COMPLETED/REWARDED、迁移均表达关键确认窗，不能用日志拆分代替两次提交。AUTO若保留只能作为有明确细化证明的快捷执行器，不作为规避必要STAGED故障交错的另一套语义。关联RV1-P2-01/RV3-P2-03/RV2-P1-01，及RV5-P1-01、RV4-P2-02依赖。
- M2（任务与身份）：所有事务/恢复/广告启动/回调/看门狗均有唯一真实所有权（epoch/requestId/必要进程或任务实例）；来源缺失不能由状态机默认绑定当前对象，若测试简写需在合法适配层绑定；通知可到达但不可覆盖在途事务；IO结果按实例而非kind；统一完成/失败/取消/恢复、合法RUNNING发布、迁移与tail释放。当前任务自身不是其迁移的无条件阻塞；处理新H/S到达于AD_REWARDED/迁移确认窗口；孤儿不可重新启动，合法启动任务不误拒；删除/新档合法可达历史及确认隔离，保留RV4-P2-01重试回归。关联RV1-P1-01/P2-02、RV3-P2-02、RV2-P1-02/P2-01、RV4-P1-03；RR1-02/03、RR2-04。真实删除冻结协议不变。
- M3（时间/证据生命周期）：所有真实建档统一合法执行样本门禁（a<C/=/>C/不可证明、tol边界及非法样本），不改变ZERO/TAIL/既有offline无建档路径；保留入口样本绑定及一次性target；业务推进与广告证据分离，所有失证入口统一封口/lineage不可复活、合法新证据建立及已登记回调不可变；匹配恢复任务按真实冻结窗口结束away，区别显式null/省略basis；联合真实HIDE建档失败与普通在线失败的E/F路径及direct/provider、expiresAt±1/等号、FINAL/广告/迁移提交前中后。关联RV4-P1-01/P1-02、RV5-P1-01/P1-02及RV2-P1-01。A–H分类保留，不重新决定已授权特殊跨重启风险；若实际冻结冲突无法消解，停止并OWNER_DECISION_REQUIRED。
- M4（独立验证/冻结摘要/文档，贯穿前三包）：先独立定义前置和期望并在固定737c4eb重现残留RED或说明不可达/证据缺口，不改旧轨迹；独立确认前后态、完整报告分段/源累计器及身份（活动offline与report互斥）、无非法模式、必要截断EVIDENCE_BLOCKED或保存完整创建证明；严格quota.day等式及旧日合法裁剪/活动发起日保留，未确认不消费；每条INV含真实适用前提、合法前后态、目标负控制、拒绝码/零非法写入/后续活性。§5.4六外部事件四次真实翻转及二其他事件、关键内部微步骤、所有相关四结果和恢复/世代/时钟边界，按可达窗口分域+联合交错，不仅增加预算；实际覆盖与拒绝/无变化/合法转换分开统计，DFS亦逐步oracle；校验去重与剪枝、双入口规范。保留15 mutation/34 probe/16 positives/2 legal/原边界与去重及新增定向证据，有效旧断言不降低；所有18项及已关闭1项回归，MR2/MR3、12REV、16+2INV、G01–10逐项重验。更新唯一当前设计入口/规范/模型/矩阵/验收及风险，原报告/证据历史不覆写；修正证据文件统计及实际远端blob路径与可选归一化hash口径。关联RV2-P2-02、RV3-P2-01/P2-04、RV4-P2-02、RV5-P2-01及全部关联验证。
- 建议执行门禁顺序（非新授权）：先固定可执行残留验收与原候选RED/合法对照（M4先行）；再M1/M2联合确定单一确认/所有权契约，完成模型和逐步独立oracle；再M3及冻结业务摘要；最后M4完成联合覆盖/文档一致/证据交付。无需重新设计已有效一次性target、独立序列、A–H分类、旧通知配对/重试、原端点、清理、业务日滚动；仅必要关联修改。无法满足硬门禁如实BLOCKED，不得用新的自评或更多测试数替代。建议在下一次正式授权后，由负责人指定实际执行模型；可沿用DeepSeek但非本次任命，模型额度UNKNOWN；先确认实际接手/未同步变更/唯一写入者/固定远端，按既有白名单，主控动态台账不由设计者修改。可以由负责人另行指定异模型只读定向验收标准复核，但不视为正式独审，未获授权不得安排。禁止生产源码、冻结测试、契约、其他分支、R5-B/FE-004、冻结/合并/tag；不降低原任务书门禁。当前 REWORK_SCOPE_AND_EXECUTOR_CONFIRMATION_REQUIRED，下一轮尚未授权或启动。主控本次决策为既有权限内范围关闭与建议整改分组，不是负责人授权/裁决。
- 证据边界：RR0真实远端链与完整树、CP4 11/11摘要和12源码内容身份核验已做；RR1–RR3实际源码/执行者原始结果读回及静态反例推导；未主控独立执行候选模型、生产测试、本地工作区、CP0–CP3全摘要。不得宣称新静态反例动态复现或生产已出现事故。此次仅追加本动态台账，固定候选与原业务未改；归档后条件非force更新并实际远端读回。


## 2026-12-12 负责人授权 Gemini 对 RR4 整改验收标准只读专项复核（BE-010-F07-R4-RR4-ACCEPTANCE-CRITERIA-REVIEW-OWNER-AUTH-01）

- 任务 BE-010-R5-A2-F07-R4（既有专项；非新增规范任务/分支）。负责人原文：“授权 Gemini Hydrogen High 对 RR4 的 M1～M4 整改验收标准进行只读专项复核，不参与设计或模型实现，不视为正式独审。固定候选737c4eb8635ba94441b8dacd7d777298f0a5453f，接手基线2fd91d3fb707afaf57d122658332ef172d6228a5，未同步变更NONE。请归档授权并准备完整审核材料。” 时间2026-12-12 Asia/Taipei，具体时分UNKNOWN。依据RR4裁决事件 BE-010-F07-R4-RV6-REWORK-MASTER-RR4-RULING-01；旧DeepSeek设计执行已停止，本次不恢复其执行权、不撤改历史记录。
- 角色分配：验收标准专项复核者 NONE→负责人指定 Gemini Hydrogen High；目的为在新整改前识别验收标准自身的缺口/歧义/假绿风险，非设计者、非实现者、非正式独审。实际运行自述、宿主、会话、额度UNKNOWN；指定名称不等于实际平台选择核验，离线开始前由负责人在实际平台确认已选择指定档位并无新的未同步变更，复核者如实记来源，已确认NONE不因同一已知授权治理追加要求重复核准。已知型号不符/未能确认实际选型、未同步关键事件或材料不足，按PM-002 §2/4.4/5只读核对材料、停止实质复核。GPT-6.2继续主控、唯一动态台账写入者，依据既有归档职责承担本次离线声明及报告的原样代归档（在本文件追加事件/原文或受控证据引用，不授权Gemini写仓库或独审目录）；如原始附件另需未获授权的写入路径，先获负责人明确授权；原始报告未实际归档前GITHUB_SYNC_PENDING。正式独审仍UNASSIGNED，未来资格另按实质参与史及负责人直接任命核验，本次复核不预先保证其独立资格。
- 固定候选 737c4eb8635ba94441b8dacd7d777298f0a5453f，授权/交接基线 2fd91d3fb707afaf57d122658332ef172d6228a5；实际完整枚举52 heads，dev/be-010=2fd91d3fb707afaf57d122658332ef172d6228a5，main=e91c378c6051a9a2974a8b537e51598c281bdb0d，dev/be-009=f152de61fd5a4adeba14991e5dc3489d92eb0105，dev/fe-003=1df727d46759f5e0427a20c6e6f21c13722fa571；原反例b1531e9117e9c9fbc6562c6eb09fb63b1f0fdd7f、R4生产5d380120cdb4b39801c2265f0858feb801f1a508、R4审核1f45ee0294db8131a9160644ef4409f6498b8119、BE009冻结03c64fc6e1057c9cee8c813450d1b43b447384f4，原TASK-F07-R4 §3–9门禁不变。RR0–RR4已完成，1原范围关闭/1待补证/17整改或关联阻塞，18 OPEN (8P1/10P2)。实际授权归档HEAD由外部读回提供，不移动技术候选。未检查本地工作区NOT_RUN。
- 允许：对RR4建议M1–M4/S1–S4及其19项映射、原冻结源码/测试/契约、任务书及现有模型/报告/证据进行只读静态标准复核，提出可判定的验收条款、预期前置/事件/确认观察/合法对照/负控制/覆盖与停止条件建议，指出不充分、过严、冲突、不可证明或不必要的标准；不要求正式候选通过、不新增产品规则、不选择实现算法、不写模型或生产代码、不替代后续真实运行时验证。可对固定材料做非破坏性阅读、散列/静态比对；不能据未执行检查宣称动态复跑。禁止GitHub写入、候选修改、设计/模型/测试实现、正式独审或独审PASS、代主控关闭缺陷、R5-B/FE-004、冻结/合并/tag、权限扩大或降低既有硬门禁。没有授权DeepSeek启动M1–M4整改。
- 离线材料按固定SHA准备，含main治理导航、授权/RR0–RR4台账、原任务书、固定候选设计模型/证据、R4冻结源与测试、BE009冻结约束及相关原反例材料；材料必须标明实际来源、完整SHA/路径、字节身份与可用性；若直接下载/打包受限可交付只读本地打包步骤及固定来源，不能冒称已取得离线原件。Gemini开始前形成接手声明随报告返回，不要求本人推送；负责人平台选择及本次NONE确认仍适用，若发生后续未知事件则停止并核对。报告须给出M1–M4逐项充分性/缺口矩阵、19项追踪（已关闭项回归、待补证不预设改动）、G01–G10和原§5.4硬门禁覆盖、每个新增建议的明确依据/必要性/可观察标准/相邻合法对照、冻结冲突和待负责人裁决、材料缺失及NOT_RUN；不得以全绿摘要或扩大枚举预算代替真实覆盖。建议结论 ACCEPTANCE_CRITERIA_SUFFICIENT / ACCEPTANCE_CRITERIA_REWORK_REQUIRED / ACCEPTANCE_CRITERIA_EVIDENCE_BLOCKED（仅专项报告标签）。任何建议需主控复核及必要负责人批准，不自行成为正式规则或新执行授权。
- 当前状态：父任务 BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED；本次 ACCEPTANCE_CRITERIA_REVIEW_AUTHORIZED_HANDOFF_PENDING；实际Gemini接手/复核/报告NOT_STARTED，待返回原始声明及报告，由主控归档核验后才能据此制定最终整改验收和申请新执行授权。停止：远端关键漂移、实际角色不符、材料不完整影响判定、冻结契约冲突、授权撤销/缩权、归档失败；GITHUB_SYNC_PENDING按实际披露。仅追加本动态任务书；不改候选、生产代码、其他分支或tag。


## 2026-12-12 验收标准专项复核模型不匹配停止及本地材料核验收件（BE-010-F07-R4-RR4-ACCEPTANCE-CRITERIA-REVIEW-MODEL-MISMATCH-STOP-01）

- 负责人在本会话转交下列只读门禁停止报告，未授权变更执行模型。依据已归档授权 BE-010-F07-R4-RR4-ACCEPTANCE-CRITERIA-REVIEW-OWNER-AUTH-01（72bd3af47926002f00153c4098e9ac6b7270ec80）及 PM-002 §2/4.4/5，GPT-6.2 主控（额度/档位UNKNOWN）仅进行收件、停止记录及代归档。指定专项复核者仍为 Gemini Hydrogen High（尚未实际接手）；实际门禁核验会话报告为 Gemini 4 Neon (High)，Antigravity 平台选择通知为其报告的证据来源，额度UNKNOWN，实际选型由执行者报告，主控未直接观察宿主。原/新角色分配无变化，未发生Neon授权；正式独审UNASSIGNED，DeepSeek停止，均不变。日期2026-12-12 Asia/Taipei，具体时分UNKNOWN。停止理由为实际运行模型与事前授权不符；不将事后确认回填为事前授权。
- 主控实际重新枚举52 heads，归档前 dev/be-010=72bd3af47926002f00153c4098e9ac6b7270ec80，main=e91c378c6051a9a2974a8b537e51598c281bdb0d，dev/be-009=f152de61fd5a4adeba14991e5dc3489d92eb0105，dev/fe-003=1df727d46759f5e0427a20c6e6f21c13722fa571。读回授权任务书blob=f97bdcbc1f73b7d701bd5f87519ff0bf03d7fc30，与执行者报告一致。固定技术候选737c4eb8635ba94441b8dacd7d777298f0a5453f不变。报告称收到提示词为Neon，而主控上一条交付提示词称Hydrogen；两者差异来源未核实，不推定负责人已改派或故意变更。实际型号不符本身足以停止。主控未检查用户本地工作区；本地状态、命令及材料存在性均为下列执行者报告，不冒称本主控实际执行。报告首次核验命令exit1，后续报告全部8个固定对象存在，不将初次命令失败掩盖或擅自断定原因。
- 本地材料读取方式修正：负责人已明确Gemini可以直接读取本地目录，无需默认离线打包。授权允许读取固定材料的范围不变；经报告全部固定Git对象存在，旧工作区/跟踪ref不阻断固定对象只读复核，不要求Gemini fetch、切换、修改工作区。需要的新增授权/停止归档对象可由具备权限的工程同步者只读补齐；不得用陈旧工作区HEAD代替固定候选。直接读取本地固定对象不等于实时远端核验；本轮主控另行核验远端。此为已知交接方式纠正，不扩张写权限。
- 裁决：STOPPED_BEFORE_SUBSTANTIVE_REVIEW / MODEL_MISMATCH_BLOCKED，专项技术复核 NOT_STARTED / NOT_ISSUED；父任务 BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED，原19项裁决、18 OPEN、G01–G10、OBS/MODEL_PARTIAL/NOT_RUN均不改变。仅收件归档原报告，未启动复核、整改、独审、冻结、合并或tag。归档读回完成后本停止报告及接手声明GITHUB_SYNC_PENDING解除（原报告自身历史待同步表述保留）。下一门禁：负责人明确确认切回Hydrogen或改派Neon。切回Hydrogen不必重新授权同一范围，但须核实实际平台选型、当次接手确认与最新归档基线；改派Neon须明确新授权，记录旧/新执行者及变更原因，正式归档读回后才能启动。不擅自代负责人选择。新会话使用当前实际远端基线（本停止归档提交由外部读回报告提供），固定技术候选仍737c4eb；若本地缺新增对象，由具备权限者同步，不擅自用旧授权材料隐去本次停止。下列为负责人转交的报告正文原样保存，附运行摘要；主控不将其作为技术复核结论。

### 执行者转交运行摘要（原文）

Ran verify Git worktrees and SHAs · Exited with code 1
Ran inspect refs, worktree status, and R5 file tree
Ran read main governance docs from fixed main SHA
Ran check TASK-A2 line count, model/evidence trees, and ref ancestry
Ran read DECISION_LEDGER relevant entries and PM-002 protocol
Ran read tail of TASK-A2-REVIEW-REWORK.md (RV6, RR0-RR4, auth)
Ran read RR0-RR4 and Owner Auth in TASK-A2-REVIEW-REWORK.md
Ran read exact commit 72bd3af (Owner Auth)
Ran read full RR0-RR4 diff in TASK-A2-REVIEW-REWORK.md
Ran search Hydrogen vs Neon model references in repo
Ran check latest commits across all refs and read full PM-002 protocol
Ran read PM-002 sections 2, 3, and 4
Ran read exact text of PM-002 section 2
Ran inspect local refs containing 72bd3af and worktree HEADs
Ran check FETCH_HEAD entry for dev/be-010
Ran verify workspace status, commit chain, and required files

### 执行者报告正文（原文）

# BE-010-R5-A2-F07-R4 验收标准专项复核——治理门禁阻断与停止报告（只读核验）

> **执行状态**：`STOPPED_BEFORE_SUBSTANTIVE_REVIEW / MODEL_MISMATCH_BLOCKED`  
> **专项复核实质结论**：`NOT_ISSUED`（未启动实质复核，不签发 `ACCEPTANCE_CRITERIA_SUFFICIENT` / `ACCEPTANCE_CRITERIA_REWORK_REQUIRED` / `ACCEPTANCE_CRITERIA_EVIDENCE_BLOCKED` 实质结论）  
> **父任务状态**：维持 `BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED`（不变）

---

## 1. 触发强制停止的核心事实：实际模型与远端已归档授权指定模型不符

在执行只读上下文恢复与授权归档核对时，核实到**硬停止条件已触发**（同时命中 PM-002 §2、§5、授权归档 `72bd3af4` 停止条款及本次提示词 §12）：

| 核验维度 | 实际核实内容 | 权威来源 |
|---|---|---|
| 远端授权归档指定模型 | **`Gemini Hydrogen High`**（负责人原文：“授权 Gemini Hydrogen High 对 RR4 的 M1～M4 整改验收标准进行只读专项复核……”；角色分配：`NONE → 负责人指定 Gemini Hydrogen High`） | `git show 72bd3af47926002f00153c4098e9ac6b7270ec80:reports/backend/BE-010-R5/TASK-A2-REVIEW-REWORK.md`（事件 `BE-010-F07-R4-RR4-ACCEPTANCE-CRITERIA-REVIEW-OWNER-AUTH-01`） |
| 项目模型池定义 | `Gemini：Neon High、Hydrogen High` —— 明确为**两个不同模型**，并非同一模型的别名或缩写 | `git show e91c378c6051a9a2974a8b537e51598c281bdb0d:DECISION_LEDGER.md` |
| 本次提示词指定模型 | **`Gemini Neon High`**，且同时引用 `72bd3af47926002f00153c4098e9ac6b7270ec80`、`BE-010-F07-R4-RR4-ACCEPTANCE-CRITERIA-REVIEW-OWNER-AUTH-01` 及 `负责人未同步变更确认：NONE` | 本次用户提示词 §1 |
| 本会话实际运行模型 | **Gemini 4 Neon (High)**（对应项目口径 `Gemini Neon High`） | 宿主平台模型选择变更通知（见下文接手声明） |

### 触发的强制规则原文

1. **PM-002 治理协议 §2（`e91c378c6051a9a2974a8b537e51598c281bdb0d:reports/project-governance/PM-002/GOVERNANCE_PROTOCOL.md`）**：
   > “已知实际模型与指定模型不符时**立即停止受影响执行**，须负责人重新明确分配并远端归档后才可开展新执行；不得把事后确认回填为事前授权。”
2. **PM-002 治理协议 §5**：
   > 通用确认门禁要求确认“从最后核验远端 SHA 到本次接手不存在尚未归档的撤销、缩权、**角色/授权变更**及影响本任务的关键决定”。若负责人意图已由 `Gemini Hydrogen High` 变更为 `Gemini Neon High`，则存在尚未归档的角色/授权变更，与 `未同步变更：NONE` 矛盾；若无变更意图，则是本会话实际选型与已授权指定模型不符。
3. **授权归档 `72bd3af47926002f00153c4098e9ac6b7270ec80`（`BE-010-F07-R4-RR4-ACCEPTANCE-CRITERIA-REVIEW-OWNER-AUTH-01`）**：
   > “已知型号不符/未能确认实际选型、未同步关键事件或材料不足，按 PM-002 §2/4.4/5 **只读核对材料、停止实质复核**。”
   > “停止：远端关键漂移、**实际角色不符**、材料不完整影响判定、冻结契约冲突、授权撤销/缩权、归档失败；”
4. **本次提示词 §12**：
   > “如果实际模型与指定模型不符、材料缺失、授权发生变化或冻结规则冲突影响判定，**停止受影响范围并如实报告**。”

据此，本会话仅完成**只读治理核验与本地材料完整性检查**，**立即停止实质专项复核**，不执行 M1–M4 / 19 项缺陷 / S1–S4 / G01–G10 实质评估，不产生未经合规事前授权的技术复核结论。

---

## 2. 接手与身份自述声明（仅限本次只读门禁核验）

- **任务 ID**：`BE-010-R5-A2-F07-R4`（RR4 整改验收标准只读专项复核）
- **原归档指定模型（`72bd3af4`）**：`Gemini Hydrogen High`
- **本次提示词称谓**：`Gemini Neon High`
- **实际运行模型自述**：Gemini 4 Neon (High)（人类可读名称；与 `Gemini Hydrogen High` 不符）
- **平台选型确认来源**：本地 Antigravity 宿主环境发送的平台设置变更通知，指示本会话模型选择为 Gemini 4 Neon (High)
- **宿主与工作环境**：Windows 本地工作区 [E:/idle-fishing](file:///E:/idle-fishing)（会话 ID `ed1392ed-6b38-46a8-88f6-a9304658345d`）
- **额度状态**：`UNKNOWN`（模型侧不可查询实际额度余额）
- **历史参与披露**：当前会话为全新只读会话，未对 `737c4eb8635ba94441b8dacd7d777298f0a5453f` 候选或任何生产/设计/模型文件进行过设计、修改或写入；项目历史台账显示 `Gemini 4 Neon High` 曾于 2026-12-09 被任命为 `F07-R3` 独立设计审核者（见 `TASK-A2-REVIEW-REWORK.md` §12），具体后续正式独审资格仍按 PM-002 §2 另行核验。
- **权限与写操作声明**：严格只读；本会话**未修改任何文件**、**未执行任何 Git 写操作/切换分支/fetch/push**、**未运行模型/生产测试**、**未启动 DeepSeek 整改**、**未关闭任何缺陷**。

---

## 3. 本地工作区、Git 对象与材料完整性只读核验结果

依据 `72bd3af4` 中“只读核对材料、停止实质复核”的要求，已完成本地仓库、关联 worktree 及全部固定 Git 对象的只读存在性核验（全部通过 `git cat-file` / `git rev-parse` / `git show` / `git ls-tree` 直接读取固定对象，未假定工作区 HEAD 即为候选）：

### 3.1 本地工作区状态（只读）

| 工作区路径 | 当前分支与 HEAD | 洁净度与 Stash | 备注 |
|---|---|---|---|
| [E:/idle-fishing](file:///E:/idle-fishing) | `main` @ `e91c378c6051a9a2974a8b537e51598c281bdb0d` | clean，0 stash | 与固定 main 治理基线一致 |
| [E:/idle-fishing-backend](file:///E:/idle-fishing-backend) | `dev/be-010` @ `e0a4b3fd51d9cc1288cdcb85d34afbe5064a42ac` | clean，0 stash | 落后本地 `origin/dev/be-010` 55 commits（未切换、未修改） |
| 本地远端跟踪引用 `refs/remotes/origin/dev/be-010` | `f3225d2f1134a9dd1d264624638d322c48d6e94e` | 只读检查 | 落后于授权归档 `72bd3af4` 14 个提交；`72bd3af4` 等对象已存在于本地 `.git` 对象库中，但当前无本地命名引用指向 `72bd3af4`。本会话严格只读，**未联网核实实时 GitHub 远端 HEAD（`NOT_RUN`）** |

### 3.2 全部 8 个固定 Git 对象存在性与单父链核验

| 对象角色 | 固定 SHA | 本地对象库状态 | 提交摘要（`git show -s`） |
|---|---|---|---|
| main 治理基线 | `e91c378c6051a9a2974a8b537e51598c281bdb0d` | **OK (`commit`)** | `docs: register PM-003 persistent task pointer` (2026-12-09 11:06:15 +0800) |
| 当前审核候选 | `737c4eb8635ba94441b8dacd7d777298f0a5453f` | **OK (`commit`)** | `feat(be-010): RV6 CP4 full regression and final design delivery` (2026-12-12 00:02:06 +0800) |
| 负责人确认的接手基线 | `2fd91d3fb707afaf57d122658332ef172d6228a5` | **OK (`commit`)** | `docs(be-010): archive RR4 ruling and targeted remediation proposal` (2026-12-12 08:08:17 +0800) |
| 授权归档 | `72bd3af47926002f00153c4098e9ac6b7270ec80` | **OK (`commit`)** | `docs(be-010): authorize Gemini read-only acceptance criteria review` (2026-12-12 08:12:28 +0800) |
| 原反例候选 | `b1531e9117e9c9fbc6562c6eb09fb63b1f0fdd7f` | **OK (`commit`)** | `test(be-010): harden F07-R4 NEWGEN isolation and archive raw evidence logs` (2026-12-11 14:13:33 +0800) |
| R4 冻结生产源码 | `5d380120cdb4b39801c2265f0858feb801f1a508` | **OK (`commit`)** | `fix(backend): prove the first new ad clock on custom save ports` (2026-12-07 15:17:30 +0800) |
| R4 原审核基线 | `1f45ee0294db8131a9160644ef4409f6498b8119` | **OK (`commit`)** | `docs(backend): archive BE-010-R4 verification and delivery evidence` (2026-12-07 15:37:08 +0800) |
| BE-009 冻结代码 | `03c64fc6e1057c9cee8c813450d1b43b447384f4` | **OK (`commit`)** | `docs(be-009-r6): record delivery candidate and final review status` (2026-12-06 00:25:38 +0800) |

- **祖先链核验**：`f3225d2f...` →（7段 RV6 CP0–CP4 单父提交）→ `737c4eb8...` →（6段 RR0–RR4 治理追加单父提交）→ `2fd91d3f...` →（单父授权归档）→ `72bd3af4...`，共 14 段单父链完整连续；`737c4eb8..72bd3af4` 仅变更 `reports/backend/BE-010-R5/TASK-A2-REVIEW-REWORK.md`（+79 行），未移动技术候选。

### 3.3 必备材料本地存在性核验（未缺失）

- **固定 main (`e91c378c`)**：`PROJECT_CONTEXT.md`、`AGENTS.md`、`DEVELOPMENT_STATUS.md`、`DEVELOPMENT_PLAN.md`、`DECISIONS.md`、`DECISION_LEDGER.md`、`ISSUES.md`、`reports/project-governance/PM-002/GOVERNANCE_PROTOCOL.md` —— **8/8 存在**（已读取治理规则与授权判定相关条款）。
- **授权归档 (`72bd3af4`)**：`reports/backend/BE-010-R5/TASK-A2-REVIEW-REWORK.md`（blob `f97bdcbc1f73b7d701bd5f87519ff0bf03d7fc30`）—— **存在**（已逐字核对 `BE-010-F07-R4-RR4-ACCEPTANCE-CRITERIA-REVIEW-OWNER-AUTH-01` 及 RR4 摘要）。
- **固定审核候选 (`737c4eb8`)**：
  - `reports/backend/BE-010-R5/` 下 8 份核心设计/任务书文档 —— **8/8 存在**；
  - `reports/backend/BE-010-R5/F07-R4/` 下 12 份 RV6/CP0–CP3/契约/缺陷/MR2–MR3 文档 —— **12/12 存在**；
  - `F07-R4/model/` 共 **21 个文件**存在；`F07-R4/evidence/rv6-rework/` 共 **34 个文件**存在。
- **固定冻结源码基线**：R4 生产基线 `5d380120` 下 `packages/` 与 `tests/` 共 **382 个文件**存在；BE-009 冻结基线 `03c64fc6` 下 `packages/` 与 `tests/` 共 **363 个文件**存在。

> **结论**：本地材料**无缺失**；本轮唯一阻断项为**指定模型与实际运行模型不符及对应授权归档不一致**。

---

## 4. 未执行事项（`NOT_RUN` / `NOT_STARTED`）

因触发 PM-002 §2 强制停止，以下全部实质复核工作**未开始**：
- 固定候选 `737c4eb8`、原反例 `b1531e91`、R4 生产 `5d380120` 与 BE-009 `03c64fc6` 的技术内容精读与契约追踪；
- M1～M4 验收标准充分性矩阵、19 项缺陷验收覆盖矩阵、S1～S4 阶段门禁评估、过度约束分析、G01～G10 与 §5.4 覆盖评估及验收标准修订建议；
- 任何动态运行/测试复跑与实时 GitHub 远端 HEAD 网络查询。

---

## 5. 待同步事项与恢复路径（提交项目负责人与主控 GPT-6.2）

- **待同步事项**：本次只读停止报告与接手声明尚未写入仓库（本角色无仓库写入权限，交由主控 `GPT-6.2` 按需归档，`GITHUB_SYNC_PENDING`）。本地工作区无任何改动。
- **负责人待裁决事项（二选一恢复）**：
  1. **路径 A（维持原授权 `Gemini Hydrogen High`）**：
     - 负责人在实际平台切换至 **`Gemini Hydrogen High`** 启动新会话，将提示词中的模型称谓更正为 `Gemini Hydrogen High`，继续沿用已归档授权 `72bd3af47926002f00153c4098e9ac6b7270ec80`（`BE-010-F07-R4-RR4-ACCEPTANCE-CRITERIA-REVIEW-OWNER-AUTH-01`）执行本次只读专项复核。
  2. **路径 B（负责人改派 **`Gemini 4 Neon (High)` / `Gemini Neon High`** 执行）**：
     - 负责人明确发出角色/授权变更指令（引用并更新 `BE-010-F07-R4-RR4-ACCEPTANCE-CRITERIA-REVIEW-OWNER-AUTH-01` 的指定模型为 `Gemini 4 Neon (High)` / `Gemini Neon High`）；
     - 由主控 `GPT-6.2` 将该变更事件追加归档至 `dev/be-010` 并完成远端核验（不得以事后确认回填为事前授权）；
     - 归档核验完成后，携新的授权归档远端 HEAD、新授权事件 ID 与当次未同步变更 `NONE` 确认重新发起本轮只读专项复核（本地全部 8 个固定 Git 对象及材料已核验就绪）。


## 2026-12-12 负责人变更验收标准专项复核者为 Gemini Neon High（BE-010-F07-R4-RR4-ACCEPTANCE-CRITERIA-REVIEW-OWNER-AUTH-02）

- 任务 BE-010-R5-A2-F07-R4（既有专项、规范分支 dev/be-010）；负责人原文：“授权将本轮 RR4 的 M1～M4 验收标准只读专项复核者由 Gemini Hydrogen High 变更为 Gemini Neon High，实际平台选择 Gemini 4 Neon (High)，接手基线54a82629393809eb80266be8167ec7c1c93ea654，固定候选不变，未同步变更NONE。其他授权边界不变。请归档模型变更并提供完整执行提示词，直接读取本地目录，无需打包。” 时间2026-12-12 Asia/Taipei，具体时分UNKNOWN。依 PM-002 §2/3/4.3/4.4/5；前授权 BE-010-F07-R4-RR4-ACCEPTANCE-CRITERIA-REVIEW-OWNER-AUTH-01（72bd3af47926002f00153c4098e9ac6b7270ec80），本事件仅替代其中专项复核者及其实际选型确认、接手基线；其余范围、验收、禁止、代归档安排和停止条件延续。原历史不覆盖；停止事件 BE-010-F07-R4-RR4-ACCEPTANCE-CRITERIA-REVIEW-MODEL-MISMATCH-STOP-01（54a82629393809eb80266be8167ec7c1c93ea654）保留，不追溯授权此前Neon只读核验。
- 角色变更：原指定 Gemini Hydrogen High（未实际接手实质复核）→新指定 Gemini Neon High；实际平台选择 Gemini 4 Neon (High) 由负责人本次明确确认，上一停止会话亦报告 Antigravity 平台选择通知（仅历史报告）；新接手实际会话自述/宿主及额度尚待报告，UNKNOWN。原因：原指定模型与实际平台模型不符导致门禁停止，负责人现在明确改派实际选型继续同一只读专项。GPT-6.2 主控及动态台账唯一写入者/离线原始报告代归档者不变，DeepSeek 已交付停止且未获新整改授权，正式独立审核者仍 UNASSIGNED。专项验收标准复核非正式独审、非设计或实现；未来独审资格另按实际参与历史核验，不因本次模型变更降低标准。旧会话只完成治理及材料只读核验，未启动M1–M4/S1–S4/19项/G01–G10实质评估，未出具技术结论。
- 固定技术候选737c4eb8635ba94441b8dacd7d777298f0a5453f不变；接手基线 54a82629393809eb80266be8167ec7c1c93ea654，负责人本次确认未同步变更NONE。主控归档前实际枚举52 heads，dev/be-010=54a82629393809eb80266be8167ec7c1c93ea654，main=e91c378c6051a9a2974a8b537e51598c281bdb0d，dev/be-009=f152de61fd5a4adeba14991e5dc3489d92eb0105，dev/fe-003=1df727d46759f5e0427a20c6e6f21c13722fa571；原停止归档blob cb5982e67ce3c5304d446526cbd7fcb48c610883，原授权及停止事件均存在。其余依赖：原RR4裁决2fd91d3fb707afaf57d122658332ef172d6228a5、反例b1531e9117e9c9fbc6562c6eb09fb63b1f0fdd7f、R4生产5d380120cdb4b39801c2265f0858feb801f1a508、R4审核1f45ee0294db8131a9160644ef4409f6498b8119、BE009冻结03c64fc6e1057c9cee8c813450d1b43b447384f4。本授权归档SHA由实际远端读回另行提供；同一已知治理追加不要求重复负责人确认NONE，若出现新的未告知关键事件则停止核对。父任务 BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED；19项原裁决不变，18 OPEN（8P1/10P2）。
- 执行方式：直接读取本地 E:/idle-fishing 及 E:/idle-fishing-backend 关联Git对象，默认无需打包。此前执行者已报告原8固定对象及必备材料存在、工作区clean，但当前新增停止与授权对象仍须实际核验；主控未直接检查本地环境，NOT_RUN。不得以陈旧工作区HEAD/本地origin跟踪ref冒充实时远端或固定候选；Gemini不得fetch、切换、修改工作区或进行任何Git写操作。若缺最新治理对象，报告确切SHA，由具备授权的工程同步者仅补齐必要对象，随后按固定SHA只读读取。无需强制快进业务工作区。主控负责远端实际读回。
- 权限、验收和停止：沿用AUTH-01全文及TASK-F07-R4 §3–9。允许对RR4 M1–M4/S1–S4、19项映射、原冻结源码/契约/测试及模型证据作只读静态验收标准充分性、过度约束及可判定性复核；可建议可观察的前置/事件/断言/合法对照/目标负控制/覆盖与停止条件，不选择具体实现算法，不写设计、模型、测试或生产代码，不改变正式规则、不降原硬门禁、不关闭缺陷、不正式独审。输出接手声明及原始报告，由主控原样代归档、实际读回后方可依赖。报告结论限定 ACCEPTANCE_CRITERIA_SUFFICIENT / ACCEPTANCE_CRITERIA_REWORK_REQUIRED / ACCEPTANCE_CRITERIA_EVIDENCE_BLOCKED；治理门禁阻断时仅停止报告，不签发实质结论。实际身份不符、关键材料缺失、授权撤销/缩权或冻结冲突影响判定时停止受影响范围。禁止GitHub写入、启动DeepSeek整改、R5-B/FE-004、冻结、合并、tag。未归档声明/报告按实际标GITHUB_SYNC_PENDING；归档本授权不是实质复核完成。
- 当前恢复状态：MODEL_MISMATCH_BLOCKED的原指定模型不符授权阻断由本次负责人明确改派及远端归档核验解除，转为 ACCEPTANCE_CRITERIA_REVIEW_AUTHORIZED_HANDOFF_PENDING；新Neon接手及实质复核尚未开始，需核验新归档对象及实际身份后执行。原停止事件和历史未执行事实保留。后续整改验收标准批准、设计者执行授权、正式独审、冻结及合并分别另行裁决。本次仅追加此动态任务书，不改变技术候选及其他分支。


## 2026-12-12 Neon 专项复核原始报告收件（BE-010-F07-R4-RR4-ACCEPTANCE-CRITERIA-REVIEW-NEON-RECEIPT-01）

- 依据 AUTH-02（5625bf475119fab79b67b060a15233d30cb56bcc），负责人转交本次专项复核完整原始报告及接手声明。指定 Gemini Neon High，报告实际自述 Gemini 4 Neon (High)，负责人事前确认选型，报告另述 Antigravity 平台通知，额度 UNKNOWN；本主控未直接观察本地宿主/会话。报告会话与停止记录同一 ID，已在 AUTH-02 生效后完成本次实质工作（按报告），不追溯授权前次只读门禁核验。主控 GPT-6.2、正式独审 UNASSIGNED、DeepSeek 停止不变。负责人本次未新增执行授权。日期 2026-12-12 Asia/Taipei，约09:12收件，具体完成时刻 UNKNOWN。
- 实际重新核验52 heads，归档前 dev/be-010=5625bf475119fab79b67b060a15233d30cb56bcc，main=e91c378c6051a9a2974a8b537e51598c281bdb0d，dev/be-009=f152de61fd5a4adeba14991e5dc3489d92eb0105，dev/fe-003=1df727d46759f5e0427a20c6e6f21c13722fa571；固定候选737c4eb8635ba94441b8dacd7d777298f0a5453f不变。报告10固定对象及本地材料可读、工作区clean为执行者证据；主控本地NOT_RUN。报告实质结论 ACCEPTANCE_CRITERIA_REWORK_REQUIRED，主控收件，不等于接受全部建议；原19项/18 OPEN、父任务 BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED 不变。报告自述10P1/6P2，但16条逐项标题实际12P1/4P2，保留原文，待主控裁决等级/边界，不能增加原缺陷计数。未动态复跑、未运行生产测试。下一门禁为主控复核ACR逐项建议、冻结冲突及最终验收标准，之后负责人另行批准及授权；不启动DeepSeek、独审、R5-B/FE-004、冻结/合并/tag。
- 原始附件为负责人提交的文本，107989字节、617行、CRLF、SHA256 58f651e20c7735f311e1bc88ef7eb6caf843db1efa60a759b19732d0f55d0225（直接读取原附件计算并与重构CRLF全文独立复算一致）。以下原文边界内完整保留原始字符、换行和内容，不更正原报告。归档读回后本报告同步阻塞解除，主控技术裁决尚待完成。

### 原始报告开始

Ran verify new stop and AUTH-02 commits locally
Ran read RR0 and RR1 full text
Ran read RR2, RR3, and RR4 full text
Ran read TASK-F07-R4.md from fixed candidate
Analyzed output.txt:L1-45
Analyzed output.txt:L1-50
Analyzed output.txt:L1-163
Ran read RV6 ruling and systematic rework authorization
Ran read RV6 defect matrix, CP0 analysis, and open decisions
Ran read STATE_TRANSITION_SPEC and CONTRACT_TRACEABILITY
Ran read R5_B_DESIGN_BASELINE, INV matrix, and acceptance plan
Ran count model file lines and read types.ts
Ran read invariants.ts with line numbers
Ran read rv6-enumerate.ts and enumerator.ts with line numbers
Analyzed output.txt:L60-470
Analyzed output.txt:L75-400
Ran read negative-controls.ts with line numbers
Ran read r4-model.ts lines 1-630
Ran read r4-model.ts lines 631-end
Ran read rv6 verify scripts and dedup-proof.ts
Ran read frozen ad-time.ts, world.ts, save-retention.ts
Ran read frozen application.ts critical lifecycle and persistence blocks
Ran read frozen save-validation.ts and r4-time-evidence.test.ts
Ran read application.ts ad conclusion and hideTask
Ran read application.ts restoreForeground in full
Ran read ad-time.ts second half and save-validation transition checks
Ran read frozen deleteSave and BEGIN_AD/launch code
Ran read frozen receipt registration and checkAdAdjacentTransition
Ran read onHide, registerAdResult, and direct/provider test harness
Ran read deleteSave, lifecycle provider wiring, and r4-time-evidence tests

# BE-010-R5-A2-F07-R4 · RR4 整改验收标准只读专项复核报告

> **最终专项结论**：**`ACCEPTANCE_CRITERIA_REWORK_REQUIRED`**  
> （仅评价 RR4 拟定 M1～M4 / S1～S4 整改验收标准自身的充分性、可判定性与边界准确性；**不等于**固定技术候选 `737c4eb8` 已通过审核，不改变父任务 `BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED`，不构成新执行授权或正式独立审核。）

---

## 1. 接手声明及最新授权核验

- **任务 ID**：`BE-010-R5-A2-F07-R4`（规范分支 `dev/be-010`）
- **角色定位**：RR4 整改验收标准只读专项复核者（非设计者、非模型/生产实现者、非正式独立审核者；正式独立审核者仍为 `UNASSIGNED`；项目主控仍为 `GPT-6.2`；DeepSeek 4.1 Flash 1017 已停止且未获新整改授权）
- **指定模型与实际运行身份**：
  - 原 `AUTH-01`（`72bd3af4`）指定模型：`Gemini Hydrogen High`（已被 `AUTH-02` 正式替代，原停止记录 `54a82629` 作为历史保留）
  - 最新 `AUTH-02`（`5625bf47`）指定模型：**`Gemini Neon High`**
  - 实际模型自述：**Gemini 4 Neon (High)**（人类可读名称，与 `AUTH-02` 指定模型及平台确认一致，未触发模型不匹配停止）
  - 平台选型确认来源：(1) 项目负责人在 `AUTH-02` 原文及本次会话中明确确认实际平台选择 `Gemini 4 Neon (High)`；(2) 本地 Antigravity 宿主平台设置变更通知同步指示本会话运行模型为 Gemini 4 Neon (High)
- **宿主与会话标识**：Windows 本地工作区 [E:/idle-fishing](file:///E:/idle-fishing)，Antigravity 会话 ID `ed1392ed-6b38-46a8-88f6-a9304658345d`
- **模型额度**：`UNKNOWN`（模型侧无法读取实际额度余额）
- **权威授权核验**：已直接通过 `git show` 读回 `5625bf475119fab79b67b060a15233d30cb56bcc:reports/backend/BE-010-R5/TASK-A2-REVIEW-REWORK.md`，核实：
  - 停止归档：`54a82629393809eb80266be8167ec7c1c93ea654`（父 `72bd3af4...`，事件 `BE-010-F07-R4-RR4-ACCEPTANCE-CRITERIA-REVIEW-MODEL-MISMATCH-STOP-01`）
  - 新授权归档：`5625bf475119fab79b67b060a15233d30cb56bcc`（父 `54a82629...`，事件 `BE-010-F07-R4-RR4-ACCEPTANCE-CRITERIA-REVIEW-OWNER-AUTH-02`）
  - 固定技术候选：`737c4eb8635ba94441b8dacd7d777298f0a5453f`（未移动）
  - 负责人未同步变更确认：`NONE`（接手基线 `54a82629393809eb80266be8167ec7c1c93ea654`，截至主控核验 `GITHUB_SYNC_PENDING: NONE`）
- **历史参与披露**：本会话严格只读，未参与 `737c4eb8` 候选的设计、模型或代码修改；项目历史记录显示 `Gemini 4 Neon High` 曾于 2026-12-09 担任 `F07-R3` 独立设计审核者（`TASK-A2-REVIEW-REWORK.md` §12）及早期前端阶段角色（`DECISION_LEDGER.md`）。本轮不预先宣称具备后续正式独审资格。
- **权限与禁止声明**：严格只读；未修改任何设计/模型/测试/生产/配置文件，未执行 `fetch`/`pull`/`checkout`/`commit`/`push`/任何 Git 写入，未降低硬门禁，未关闭任何缺陷，未启动 DeepSeek/R5-B/FE-004。本报告交付后，在主控 `GPT-6.2` 完成远端归档核验前属于 `GITHUB_SYNC_PENDING`。

---

## 2. 实际本地对象、工作区及材料核验

### 2.1 工作区只读状态（[E:/idle-fishing](file:///E:/idle-fishing) & [E:/idle-fishing-backend](file:///E:/idle-fishing-backend)）

- [E:/idle-fishing](file:///E:/idle-fishing)：`main` @ `e91c378c6051a9a2974a8b537e51598c281bdb0d`，工作区 clean，0 stash。
- [E:/idle-fishing-backend](file:///E:/idle-fishing-backend)：linked worktree，`dev/be-010` @ `e0a4b3fd51d9cc1288cdcb85d34afbe5064a42ac`，工作区 clean，0 stash（落后本地 `origin/dev/be-010` 55 commits；未动工作区）。
- 本地远端跟踪引用 `refs/remotes/origin/dev/be-010` 位于 `f3225d2f1134a9dd1d264624638d322c48d6e94e`；全部 10 个固定 Git 对象均已存在于本地 `.git` 对象库，全程以 `git show <SHA>:<path>` / `git diff` / `git ls-tree` 只读读取，未联网查询实时 GitHub 远端（实时远端核验标记 `NOT_RUN`）。

### 2.2 全部 10 个固定 Git 对象核验

| 对象 | 完整 SHA | 本地状态 | 验证结果 |
|---|---|---|---|
| main 治理基线 | `e91c378c6051a9a2974a8b537e51598c281bdb0d` | `OK [commit]` | 8/8 必读治理文档存在并已核验 |
| 固定技术候选 | `737c4eb8635ba94441b8dacd7d777298f0a5453f` | `OK [commit]` | 设计文档、F07-R4 报告、21 个 `model/` 文件、34 个 `evidence/rv6-rework/` 文件完整 |
| RR4 主控裁决 | `2fd91d3fb707afaf57d122658332ef172d6228a5` | `OK [commit]` | 单父链连续，RR0–RR4 全部读取 |
| 原 Hydrogen 授权归档 | `72bd3af47926002f00153c4098e9ac6b7270ec80` | `OK [commit]` | 父 `2fd91d3f...`，仅追加 `TASK-A2-REVIEW-REWORK.md` |
| 模型不匹配停止归档 | `54a82629393809eb80266be8167ec7c1c93ea654` | `OK [commit]` | 父 `72bd3af4...`，仅追加 `TASK-A2-REVIEW-REWORK.md` |
| 最新 Neon 授权归档 | `5625bf475119fab79b67b060a15233d30cb56bcc` | `OK [commit]` | 父 `54a82629...`，仅追加 `TASK-A2-REVIEW-REWORK.md` |
| 原反例候选 | `b1531e9117e9c9fbc6562c6eb09fb63b1f0fdd7f` | `OK [commit]` | 存在，RV1–RV6 对应基线已核对 |
| R4 固定生产源码 | `5d380120cdb4b39801c2265f0858feb801f1a508` | `OK [commit]` | 382 个 `packages/`+`tests/` 文件；重点源码与测试已直接读回 |
| R4 原审核基线 | `1f45ee0294db8131a9160644ef4409f6498b8119` | `OK [commit]` | 存在 |
| BE-009 冻结基线 | `03c64fc6e1057c9cee8c813450d1b43b447384f4` | `OK [commit]` | 363 个 `packages/`+`tests/` 文件存在 |

---

## 3. 专项复核范围与证据分类

本报告严格区分以下六类信息来源：

1. **实际读取的冻结源码事实（`5d380120`）**：`packages/game-application/src/application.ts`（`:313-367`, `:545-675`, `:815-1735`）、`ad-time.ts`（全文 `:1-195`）、`save-validation.ts`（`:109-175`, `:505-660`）、`save-retention.ts`（全文 `:1-63`）、`packages/game-core/src/engine/world.ts`（`:29-71`）、`tests/backend/be-010/r4-time-evidence.test.ts`（`:1-115`, `:200-381`）。
2. **实际读取的候选设计与模型源码事实（`737c4eb8`）**：`TASK-F07-R4.md`、`R5_B_DESIGN_BASELINE.md`、`INVARIANT_VERIFICATION_MATRIX.md`、`IMPLEMENTATION_ACCEPTANCE_PLAN.md`、`F07-R4/STATE_TRANSITION_SPEC.md`、`CONTRACT_TRACEABILITY.md`、`OPEN_DECISIONS_AND_LIMITS.md`、`RV6_DEFECT_TRACKING_MATRIX.md`、`model/src/{types.ts, invariants.ts, r4-model.ts, enumerator.ts, rv6-enumerate.ts, negative-controls.ts, dedup-proof.ts, rv6-verify.ts}`。
3. **实际读取的治理与主控裁决事实（`e91c378c` / `5625bf47`）**：`PROJECT_CONTEXT.md`、`AGENTS.md`、`DECISION_LEDGER.md`、`ISSUES.md`、`PM-002/GOVERNANCE_PROTOCOL.md`、`TASK-A2-REVIEW-REWORK.md`（方案 A 决策、RV6、RR0–RR4、AUTH-01/STOP-01/AUTH-02）。
4. **本轮静态推导**：基于上述源码与规范逐行交叉比对推导出的 Oracle 自证漏洞、边界遗漏、过度约束与阶段门禁缺口。
5. **原执行者历史运行证据**：DeepSeek CP0–CP4 报告及 JSON 摘要（按历史自验材料对待，不视为本轮独立复跑）。
6. **本轮未执行项（`NOT_RUN`）**：模型动态复跑、生产测试运行、真实三槽存储故障注入、真实微信 SDK/真机/24h 性能、实时 GitHub 网络查询。

---

## 4. M1～M4 验收充分性矩阵

| 机制包 | RR4 当前拟定标准核心方向 | 充分性裁决 | 已覆盖的有效方向 | 关键缺口 / 歧义 / 假绿风险（对应 ACR） |
|---|---|---|---|---|
| **M1：物理事务与确认快照** | 分离 `confirmed`/候选/物理未确认；`UNCERTAIN_APPLIED` 不提前发布；`RECOVER VALID/NONE` 与 `CRASH` 按持久身份裁决；`LOCK` 保 `highWater/lastWall` 与一次性 `target`；`AD_COMPLETED`/`REWARDED` 双提交；`AUTO` 需细化证明 | **PARTIAL / 需修订** | 抓住了 `r4-model` 单态混写、`UNCERTAIN_APPLIED` 提前改状态、`T18` 宽容未确认及日志冒充双提交的核心根因 | 1. 未定义 **`confirmed` / `persisted` / `pendingTx` 三层可观察断言**，且未断言 `RECOVER(NONE)` 后 `persistence` 必须维持 `FROZEN`（冻结 `application.ts:1607-1666`）；<br>2. 缺少 **`ONLINE_ADVANCE`（`TICK` 物理提交）** 明确纳入事务集合，导致 `FRZ-F` 被迫用 `MIGRATE` 替身；<br>3. 未给出 `AUTO` 等价证明的可判定标准（双模拟投影 + 禁止计入故障/交错覆盖）；<br>4. 未明确 `LOCK`/`FINAL` 的 `lastWallMs <= highWaterMs` 与 `lastWallMs = max(lastWallMs, entryWall)` 断言。（`ACR-001`, `ACR-002`） |
| **M2：统一任务所有权与异步身份** | 所有事务/恢复/广告启动/回调/看门狗具唯一所有权；缺省来源不可默认绑定；通知可到达但不覆盖在途；IO 按实例绑定；统一 `publishRunning` 与迁移/tail 释放；孤儿不可重启；保留 `RV4-P2-01` 回归 | **PARTIAL / 需修订** | 准确识别 `RR1-02`/`RR1-03`/`RR2-04`（`pendingTx` 被覆盖、`AD_REWARDED` 出口绕开 `MIGRATE` 门禁、缺省 `requestId`、孤儿被旧 `LAUNCH` 复活） | 1. 未明确区分**同步平台通知/回调登记允许在 `pendingTx` 在途到达入队** vs **FIFO 任务执行互斥**，易引发过度拒绝假绿或阻断冻结合法事件；<br>2. 缺少针对 `CREATED` 无 `session` 三态的精确区分凭证（`pendingLaunch` 合法待启动 vs `CRASH` 孤儿 vs 同进程恢复后在途 timer）；<br>3. 未明确 `DELETE` 于在途 `pendingTx` / 冻结态 `requestDelete`（`application.ts:1684`）的合法/拒绝边界；<br>4. 恢复内嵌 `MIGRATE` vs 外部直接 `MIGRATE`（`OBS-03`）及 `!foreground` 时 `application.ts:1512` 行为缺少可判定边界。（`ACR-003`, `ACR-004`, `ACR-005`, `ACR-016`） |
| **M3：统一时间证据生命周期** | 全建档路径统一门禁（`a<C/=/>C`/不可证明、`tol` 边界、非法值）；业务推进与广告证据分离；全失证入口封口且旧 lineage 不可复活；匹配恢复任务结束 `away`；区别 `null`/省略 `basis`；联合 E/F 路径、双入口与 `expiresAt±1` | **PARTIAL / 需修订** | 准确指出 `ensureOwnership` 漏检 `a<=C`、`degradeAdEvidence` 保留 `PF`、`RESUME` 早于 `CONCLUDE/MIGRATE` 及 `basis??` 混用 `null`/`undefined` | 1. **两档建档门禁易混淆**：未分开规定 `hideTask` 在线门禁（`H - w <= tol`，`application.ts:1304`）与 `restoreForeground` 恢复零回拨门禁（`w >= H`，`application.ts:1428`）；<br>2. 未将冻结 `r4-time-evidence.test.ts:213-232, 235-260, 296-331, 332-356` 的真实屏障轨迹固化为必验联动基线；<br>3. 冻结 `ad-time.ts:150` 在 `basis===undefined` 且投影失败时实际保留 `this.suspended = source`，新设计要求清 `suspended` 需显式验证与冻结测试兼容（否则标 `OWNER_DECISION_REQUIRED`）；<br>4. 缺“已合法 `RUNNING` 持历史报告 + 普通写盘失败”归 F 类而非 C/D 类 tail 的判别对照。（`ACR-006`, `ACR-007`, `ACR-008`） |
| **M4：独立 Oracle、经济摘要与联合覆盖（最高优先级）** | 先在 `737c4eb` 复现残留 RED；独立前后态/覆盖/截断 `EVIDENCE_BLOCKED`/身份互斥；严格 `quota.day` 等式与合法裁剪；每条 INV 非空前提+目标负控制+合法对照；§5.4 分域+联合交错、分开统计拒绝/无变化/有效转换、DFS 逐步 Oracle、去重/剪枝与文档口径一致 | **REWORK_REQUIRED（存在多处严重 Oracle 漏检与过度约束）** | 方向完全正确，已经点出 `rv6-enumerate` 伪覆盖、`POSITIVES` 空洞和 `invariants.ts` `ONLINE` 混入问题 | **实查源码新发现 5 处高危 Oracle 假绿漏洞 + 1 处过度约束 + 覆盖口径缺陷**：<br>1. `INV-T14` 信任模型自写 `cleanAtSubmit===1`（`invariants.ts:337`）；<br>2. `INV-T04` 仅查模型自写 `diag.includes('AHEAD_UNEXPLAINED')`（`:312`）；<br>3. `INV-T16`（`:411`）与 `INV-T07`（`:479`）用永不清空的 `diag.includes('COLD_START')` 豁免，导致一次冷启后同档永久绕过检查；<br>4. `INV-T01` 漏检 `PROVEN` 的 `createdAt<=cursor`（`:172-180`）且 wall-only 回调跳过 `AWAY_WALL` 核验（`:193`）；<br>5. `INV-T15`（`:380-381`）把合法日边界配额裁剪/报告保留裁剪判违例（过度约束，冲突 `world.ts:60-67` / `save-validation.ts:554-599`）；<br>6. `rv6-enumerate` 硬编码 `'formal'` 漏跑 `'custom'`，未定义二维 `(txKind, outcome)` 必达矩阵与非拒绝有效转换口径，且 `checkInvariants` 缺少事件/拒绝参数。（`ACR-009`～`ACR-014`） |

---

## 5. 原 19 项缺陷验收覆盖矩阵

| # | 原缺陷 ID（等级） | RR4 裁决 | 归属包 | 阶段 | 当前 RR4 验收标准 | 充分性 | 缺失前置/观察点与必补对照/负控制 | 过度约束风险 | 冻结依据（`5d380120`） | R5-B 运行时验证 |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `RV1-P1-01` (P1) | `PARTIAL` | M2 | S1→S2→S4 | 统一可重入 `publishRunning` 覆盖所有完成出口 | **不足** | 缺 `FINAL→CONCLUDE→AD_COMPLETED→AD_REWARDED` 窗口插入新 `HIDE`/`SHOW` 后重验版本/claim/队列的明确前置与负控制；缺修复 `INV-T16` 冷启绕过 | 不可为防止陈旧恢复而拒绝在途合法 `HIDE`/`SHOW` 通知 | `application.ts:1508-1518` | 真实异步队列 + 写盘屏障插入 `onHide`/`onShow` |
| 2 | `RV1-P2-01` (P2) | `REWORK_REQUIRED` | M1 | S1→S2 | `confirmed`/候选分离；`UNCERTAIN_APPLIED` 不提前发布；`RECOVER` 按真实持久身份裁决 | **不足** | 缺三层状态（`confirmed`/`persisted`/`pendingTx`）可观察谓词；缺断言 `RECOVER(NONE)` 维持 `FROZEN` 不得切 `READY` | 模型只需抽象三态，不要求真实三槽文件/原子重命名 | `application.ts:315-366, 1607-1666` | 真实三槽 `SAVE_UNCERTAIN` 落盘/未落盘 + `recoverSave` |
| 3 | `RV1-P2-02` (P2) | `REWORK_REQUIRED` | M2 | S1→S2 | 统一迁移门禁与 `tail` 释放顺序；`exec` 自身不死锁迁移 | **不足** | 缺 `INV-T14` 禁用自报 `cleanAtSubmit` 标志的硬规定；缺 `OBS-03`（排队 `SHOW` 时直接 vs 恢复内嵌迁移）显式归口 | 勿无依据收紧冻结 `migrateGate` 破坏 `r2-version.test.ts` | `application.ts:1512-1535`、`save-migration.ts:111` | `r2-version.test.ts` 5/5 + 迁移写盘中 `HIDE`/`SHOW` |
| 4 | `RV2-P1-01` (P1) | `PARTIAL` | M1+M3 | S1→S2→S3 | 保留入口样本绑定与一次性 `target`；补 `LOCK` 物理确认与高水位联动 | **不足** | 缺 `LOCK` 确认同步更新 `highWater=max(H,entryW)` **与** `lastWall=max(lastWall,entryW)` 且 `lastWall<=highWater` 断言；缺 `entryW > deadline` 裁剪 target 但 `highWater` 仍推至 `entryW` 后拦截低墙钟恢复的负控制 | 无（全为冻结源码强制字段） | `application.ts:1459-1465`、`save-validation.ts:111, 520-526` | `LIFE-T01/T03` + 锁后回拨拦截实测 |
| 5 | `RV2-P1-02` (P1) | `REWORK_REQUIRED` | M2 | S1→S2 | 所有异步事件带不可伪造 `epoch/requestId`/实例身份；缺源状态机必拒 | **不足** | 缺明确区分“状态机强制来源字段”与“测试适配层绑定”；缺验证缺源/旧源事件在 `enumerator` 不再生成默认绑定且零写入 | 适配器可提供便捷构造，不得限制测试可读性 | `application.ts:928-993, 1069-1084` | 真实 `AdProvider` 延迟旧回调与旧 timer |
| 6 | `RV2-P2-01` (P2) | `EVIDENCE_PENDING` | M2+M4 | S1→S2→S4 | 不预设重写清理逻辑；补合法可达历史 + 确认删除/新档 + 同档世代对照 | **不足（缺精准补证标准）** | 须禁止手工拼接非法历史夹具（如 `endedAt>cursor`）；须覆盖 `READY` 与 `FROZEN` 态删除边界、旧档延迟回调/IO 拒绝、同档 `CRASH` 保留 `reports`/`usedByDay`/序列 | **严禁预设重写 NEWGEN 清理实现**；不要求模型实现加密 token 哈希 | `application.ts:645-675, 1675-1735`、`r4-time-evidence.test.ts:270-294` | 两阶段 `requestDelete`/`confirmDelete`/`startNewGame` |
| 7 | `RV2-P2-02` (P2) | `REWORK_REQUIRED` | M4 | S1→S4 | 完整分段覆盖禁止 `ONLINE`/`AD_MAPPING` 混入；截断 `EVIDENCE_BLOCKED` 或创建证明；活动 `offline` 与 `report` 互斥 | **不足** | 缺 `tileOk=false` 立即报错（禁 `continue`）；缺多报告同步差集校验、`fromSession=false` 运行期逃逸防线、`epoch:` 前缀全量校验 | 创建时已独立验证的报告，后续远期滚动截断不判运行时错误 | `save-validation.ts:114-150` | 真实报告与 `advanceUntil` 分段核验 |
| 8 | `RV3-P2-01` (P2) | `REWORK_REQUIRED` | M4 | S1→S4 | §5.4 深度与微步骤联合、四结果/时钟边界、分域+联合交错、DFS 逐步 Oracle、区分拒绝/有效转换 | **不足** | 缺强制 `formal` + `custom` 双端口枚举；缺二维 `(txKind, outcome)` 有效命中表；缺种子构建零拒绝核验；缺 `stateKey` 随新字段同步更新证明 | 不要求全笛卡尔积穷举；允许有界可证明分域+联合域 | `TASK-F07-R4.md §5.4` | N/A（设计模型探索门禁；R5-B 跑定向 `ACC-*`） |
| 9 | `RV3-P2-02` (P2) | `REWORK_REQUIRED` | M2 | S1→S2 | 单一 FIFO 执行者覆盖全部事务；IO 结果按 `txId` 绑定；在途不可被覆盖 | **不足** | 缺明确“同步通知/回调登记允许在途入队，仅任务出队互斥”；缺 `RESTORE_STEP` 重复提交与 `DELETE` 撞在途 `pendingTx` 的定向负控制 | 不可用全局 `BUSY` 拒绝冻结允许的 `onHide`/`onShow`/`registerAdResult` | `application.ts:975-993, 1276-1294, 1360-1364` | 真实 `SerialQueue` 全命令排队并发测试 |
| 10 | `RV3-P2-03` (P2) | `REWORK_REQUIRED` | M1 | S1→S2 | `AD_COMPLETED` 与 `AD_REWARDED` 两次真实物理提交与独立故障恢复；`AUTO` 需细化证明 | **不足** | 缺 `AD_COMPLETED` 确认后、未确认 `AD_REWARDED` 前插入 `HIDE`/`SHOW`/`CRASH`/`IO_FAIL`/`UNCERTAIN_*` 全矩阵；缺禁止 `AUTO` 计入四结果覆盖指标 | 允许保留带双模拟投影证明的 `AUTO` 快捷探索器 | `application.ts:1128-1157, 1181-1197`、`save-validation.ts:602-660` | 真实三槽双写盘 + 故障注入恢复 |
| 11 | `RV3-P2-04` (P2) | `REWORK_REQUIRED` | M4 | S1→S4 | 每条 INV 非空正向前提+合法对照+目标负控制+拒绝码/零写入/活性 | **不足** | 缺量化 `applicableHits >= 1` 门禁；缺拆分 `ORACLE_TARGET_DETECTED` vs `SCENARIO_ONLY`；缺封堵 `INV-T04`/`T07`/`T14`/`T16`/`T01` 5 处 Oracle 漏检 | 负控制按目标机制精确对应，无需重复构造冗余探针 | `TASK-F07-R4.md §5.3` | R5-B 对应 `ACC-*` 断言与负例 |
| 12 | `RV4-P1-01` (P1) | `REWORK_REQUIRED` | M3 | S1→S3 | 所有真实建档路径受时钟门禁约束（`a<C/=/>C`/不可证明、`tol` 边界、非法值），不影响无建档路径 | **不足** | 缺区分 **`hideTask` 在线门禁 (`H-w<=tol`)** 与 **`restoreForeground` 恢复门禁 (`w>=H`)** 两档阈值；缺区分通知样本 vs 出队执行样本 | 不得给 `ZERO`/`TAIL`/已有 `offline` 复用路径新增无关门禁 | `application.ts:1304-1315, 1326-1358, 1426-1444` | `CLOCK-R01` + `hideTask` 边界实测 |
| 13 | `RV4-P1-02` (P1) | `PARTIAL` | M3 | S1→S3 | 业务推进与广告证据分离；全失证入口封口且旧 lineage 不可复活；新基座合法重建；已登记回调不可变 | **不足** | 缺枚举全部 7 个证据观察入口；缺显式核验 `ad-time.ts:150` `suspended` 清理对既有测试的兼容性（冲突时 `OWNER_DECISION_REQUIRED`）；缺验证失证不产生 `CLOCK_ERROR` | 失证不得阻断冻结允许的普通 `TICK`/`CMD` | `ad-time.ts:91-175`、`application.ts:986-1002` | `r4-time-evidence.test.ts` + 前台单调重置/墙跳测试 |
| 14 | `RV4-P1-03` (P1) | `PARTIAL` | M2 | S1→S2 | 孤儿不可被旧 `LAUNCH` 重启；合法待启动 `CREATED` 不误拒；有界终态 | **不足** | 缺三态区分凭证（活跃 `pendingLaunch` vs `CRASH` 孤儿 vs 同进程恢复）；缺旧进程 `LAUNCH` 到达于 `CRASH` 后恢复仲裁前的目标负控制 | 不要求在 `FROZEN`/离线未恢复态强行提前终止，须明示公平前提 | `application.ts:928-958, 1198-1211`、`r4-time-evidence.test.ts:262-268` | 冷启动 `reopen()` + 延迟 `timers` 测试 |
| 15 | `RV4-P2-01` (P2) | **`CLOSED_SCOPED_MODEL`** | M2（回归保护） | S2→S4 | 保留原 `POS-RETRY-CLOCK-01` 回归；不重开 | **需补回归护栏** | 补 `STAGED` 下时钟失败零物理写入、纠正后重试恰一份报告、成功后多余重复 `SHOW` 幂等零新增报告的回归断言 | **严禁擅自重开本已关闭项** | `application.ts:1360-1370, 1428-1435`、`r4-time-evidence.test.ts:207-210` | 真实重复 `onShow()` + 时钟恢复测试 |
| 16 | `RV4-P2-02` (P2) | `PARTIAL` | M3+M4 | S1→S3→S4 | 严格 `quota.day === businessDay(cursor)`；未确认不消费；旧日合法裁剪/活跃发起日保留；跨午夜恢复 | **不足（含过度约束）** | 补 `STAGED` `COMPLETED`-only 跨午夜至 D+1/D+2 保留发起日 D；补 `save-validation.ts:554-660` 邻接不变量；**同步移除 `invariants.ts:381` 误拒合法裁剪的过度约束** | 完整经济公式、BAIT/RESET/EXTENSION 真实数值仍属 `MODEL_PARTIAL` / R5-B | `save-validation.ts:112, 151-167, 554-660`、`engine/world.ts:59-69` | `verify:be009` + 跨午夜真实配额/奖励结算 |
| 17 | `RV5-P1-01` (P1) | `PARTIAL / BLOCKED` | M1+M3 | S1→S2→S3 | 保留 A–H 分类与已接受特殊跨重启范围；补 E/F 与冻结恢复屏障及活动广告/回调联动 | **不足** | 须以真实 `ONLINE_ADVANCE` 失败取代 `MIGRATE` 替身复刻 `r4-time-evidence.test.ts:296-331`（`realHide=false/true × offset∈{-1,0,+1}`）；补“已 `RUNNING` 持历史报告 + 普通写盘失败 → F 类非 tail”对照 | **不得扩大负责人已接受的特殊跨重启风险**；不改 `SaveEnvelope` | `application.ts:1439-1455`、`r4-time-evidence.test.ts:213-232, 296-331` | 真实三槽 `r4-time-evidence.test.ts` 全绿 |
| 18 | `RV5-P1-02` (P1) | `PARTIAL / BLOCKED` | M3 | S1→S3 | 匹配恢复任务按冻结顺序结束 `away`；区别 `null`/省略 `basis`；覆盖 `FINAL`/广告/迁移窗口及双入口 | **不足** | 须把冻结顺序 `FINAL → CONCLUDE → MIGRATE → RUNNING → RESUME` 固化为可观察窗口验收；补 wall-only 回调在 `INV-T01` 的独立公式核验；覆盖 `direct`/`provider` 入口等价规范 | 模型层双入口可共享内核转换，但须独立校验入口规范（如 `provider` 经 `lifecycle.emit`+`tick`） | `application.ts:1508-1518`、`ad-time.ts:140-175`、`r4-time-evidence.test.ts:332-356` | 真实 `direct` + `provider` 写盘屏障测试 |
| 19 | `RV5-P2-01` (P2) | `PARTIAL` | M4 | S4 | 统一唯一入口/规范/模型/矩阵/验收/风险口径；修正证据统计与路径/hash 口径；不覆写历史 | **不足** | 缺机械双向一致性检查表（尤其消除 `OPEN_DECISIONS` 截断跳过 vs `EVIDENCE_BLOCKED`、恢复顺序、`basis=null`、`AUTO` 定位四处自相矛盾）；明确文件计数精确端点 | 保留历史提交与原报告原样，不得追溯改写历史 | `TASK-F07-R4.md §4D, §8` | 文档与 R5-B 验收计划最终对齐 |

---

## 6. S1～S4 阶段门禁矩阵评估

主控建议的 **S1 → S2 → S3 → S4** 执行顺序**总体合理且依赖方向正确**（先锚定独立验收与原候选 RED，再联合收口 M1/M2 的状态与所有权骨架，再做 M3 时间证据与最小业务摘要，最后做 M4 联合覆盖与文档闭环）。但需补充以下可执行的进入/退出/停止门禁以防止阶段滑坡：

| 阶段 | 进入条件 | 必需输入 | 可执行任务边界 | 可观察交付结果 | 退出条件（硬门禁） | 停止条件（阻断下一阶段） | 易遗漏的阶段间联合验证 |
|---|---|---|---|---|---|---|---|
| **S1：固定独立验收、原候选 RED 与合法对照** | 负责人正式授权下一轮整改并完成远端归档核验；执行者接手声明已同步；修订后验收标准经主控批准 | 固定候选 `737c4eb8`、冻结源码 `5d380120`、`03c64fc6`、批准的 ACR 修订条款 | **仅**建立独立验收规范/探针/独立 Oracle 谓词清单，在固定 `737c4eb8` 上复现 RR1–RR3 残留 RED 及合法对照；**不改** `737c4eb8` 模型转换代码 | 1. 残留 RED 复现清单（逐条映射 RR1-01..03、RR2-01..04、RR3-01..05 及 5 处新 Oracle 漏洞）；<br>2. 不可达/证据缺口诚实声明；<br>3. 冻结的 S1 验收契约（后续阶段禁止单方面降标） | 全部已知可复现残留均在 `737c4eb8` 真实 RED（输出精确失败断言/目标 INV），相邻合法对照均明确预期；独立 Oracle 不再信任模型自报标志 | 1. 无法在 `737c4eb8` 复现某主控反例且未给出精确静态不可达证明；<br>2. 验收谓词仍依赖被测模型内部标志或调用模型转换求期望 | **防自改测试漂移**：S1 产出必须锁定为 S2–S4 的回归基线；若 S2/S3 发现 S1 某条款本身有误，必须显式提交变更说明由主控确认，禁止静默修改断言 |
| **S2：联合整改 M1 + M2（物理确认与任务所有权）** | S1 退出门禁全满足；`confirmed`/`persisted`/`pendingTx` 与任务/异步凭证模型契约确定 | S1 冻结验收契约、`application.ts` 提交/恢复/队列/删除源码 | 统一物理提交三态、`ONLINE_ADVANCE` 与全部核心事务、`STAGED` 权威语义（及 `AUTO` 投影证明）、单一 FIFO 执行者、异步实例凭证、统一 `publishRunning` 与迁移/tail 出口、`DELETE`/`NEWGEN` 确认隔离 | 1. S2 转换模型与更新后独立 Oracle（含 `ev`/`rejected` 签名）；<br>2. M1+M2 定向正/负/合法对照全绿原始逐事件轨迹（含 `RV4-P2-01` 回归与 `RV2-P2-01` 补证轨迹）；<br>3. S1 对应 M1/M2 RED 全部转 GREEN | M1/M2 全部目标负控制由目标 INV 检出；`RECOVER(NONE)` 维持 `FROZEN`；`AD_COMPLETED`/`REWARDED` 双提交及 4 种 IO 结果全通过；`LOCK` 含 `highWater`/`lastWall`；`ONLINE_ADVANCE` 可用；`RV4-P2-01` 回归绿 | 1. 仍保留未确认提前应用或 `RECOVER(NONE)` 解除冻结；<br>2. 同期破坏同步 `HIDE`/`SHOW`/`RECEIPT` 合法到达；<br>3. `restore` 步骤顺序仍未对齐冻结 `FINAL→CONCLUDE→MIGRATE→RUNNING→RESUME` 骨架 | **S2→S3 关键接口**：S2 必须暴露 `ONLINE_ADVANCE` 物理事务与正确的 `restore` 阶段顺序，否则 S3 的 `RV5-P1-01`（E/F 路径）与 `RV5-P1-02`（`away` 存活窗口）将再次被迫使用替身事件或返工 S2 |
| **S3：整改 M3 + 最小冻结业务摘要** | S2 退出门禁全满足且 S2 回归全绿 | S2 模型与 Oracle、冻结 `ad-time.ts`/`save-validation.ts`/`world.ts`/`r4-time-evidence.test.ts` | 统一 `hideTask` 在线门禁与 `restoreForeground` 零回拨门禁；7 观察入口广告证据降级与隔离重建；`basis===null` vs `undefined`；冻结 E/F 与 `away` 窗口联动；严格 `quota.day`、合法日裁剪与 `COMPLETED`-only 跨午夜 | 1. S3 修订模型与独立 Oracle（已移除 `invariants.ts:380-381` 假红）；<br>2. M3 与最小业务摘要全场景逐事件轨迹（含 `realHide∈{false,true} × offset∈{-1,0,+1}` 与 `direct`/`provider` 入口校验）；<br>3. S2 回归零退化 | S1 对应 M3 与业务摘要 RED 全转 GREEN；`ad-time.ts:150` 与 `OBS-03` 均已对齐冻结或显式触发裁决；无新增 `CLOCK_ERROR` 误阻断普通业务 | 1. 发现与冻结测试（`r4-time-evidence.test.ts`/`r2-version.test.ts`/`GATE-REG140`）不可消解冲突 → 立即停并标 `OWNER_DECISION_REQUIRED`；<br>2. 扩大已接受特殊跨重启范围或引入真实经济/三槽实现 | **S2+S3 联合交错**：必须交叉验证“失证/回拨 + `STAGED` 物理提交失败 + 同步 `HIDE`/`SHOW` + 已登记回调”的组合，避免 M1/M2 与 M3 各自单测绿但联合交错失败 |
| **S4：M4 联合覆盖、全量回归、文档与证据闭环** | S2/S3 退出门禁全满足；全部 18 OPEN 项与已关闭 `RV4-P2-01` 定向验证通过 | S1–S3 模型/Oracle/证据、原 12 REV/16+2 INV/MR2/MR3/15 MUT/34 probe/16 pos 资产 | §5.4 双端口（`formal`+`custom`）分域+联合交错枚举；更新 `stateKey` 与 `dedup-proof`；全量原资产回归；唯一入口/规范/模型/矩阵/风险双向对齐；修正证据清单/文件计数/blob 路径口径 | 1. 完整覆盖报告（拆 `attempted`/`rejected`/`noop`/`effective`、二维 `(txKind, outcome)` 矩阵、含微步骤的深度 6+ 样本、DFS 逐步 Oracle 0 违例）；<br>2. 19 项 + 12 REV + 18 INV + G01–G10 追踪表；<br>3. 完整 `SHA256SUMS` 与带路径的 `source-identity.txt` | 任一必验覆盖桶 > 0 且无违例；全部 `INV-T01..T18` `applicableHits >= 1`；全部负控制目标检出；文档-模型-Oracle 零矛盾；白名单外零 diff；受保护路径零 diff | 1. 任一必验覆盖桶为 0 或节点预算耗尽导致必验组合未达 → 强制报 `MODEL_BLOCKED`，严禁报 `READY`；<br>2. 存在未修正的文档与模型/冻结源码矛盾；<br>3. 试图用扩大预算或删除旧断言换绿 | **全链路端到端一致性**：S4 必须把 S1 冻结的原始验收脚本、原历史回归资产（15 MUT/34 probe/16 pos/boundary/dedup）与新增 M1–M4 联合测试在**同一最终源码快照**上一次全量跑通并留存单一源身份 |

---

## 7. 新增 ACR 发现及可判定修订建议

本轮专项复核共识别 **16 项** 验收标准问题（**10 项 P1、6 项 P2**），均按固定 SHA 与代码行号给出可判定修订条款：

### ACR-001（P1 · 验收不足 · M1）
| 字段 | 内容 |
|---|---|
| ID | `ACR-001` |
| 级别建议 | P1 |
| 类型 | 验收不足 / 假绿风险 |
| 对应原缺陷 | `RV1-P2-01`, `RV3-P2-03`, `RV2-P1-01` |
| 对应机制 | M1 |
| 依据 | `5d380120:packages/game-application/src/application.ts:315-366, 1459-1465, 1507, 1607-1666`；`5d380120:save-validation.ts:111`；`737c4eb8:model/src/r4-model.ts:954-1007, 1115-1141` |
| 当前标准问题 | RR4 要求分离 `confirmed` 与候选、`RECOVER NONE` 保留确认事实，但未定义 **`confirmed` / `persisted` / `pendingTx` 三层可观察谓词**，未断言 `RECOVER(NONE)` 后 `persistence` 仍必须为 `FROZEN`（不得切回 `READY`），且未明确 `LOCK`/`FINAL` 确认后 `clock.lastWallMs = max(lastWallMs, entryWall)` 与 `lastWallMs <= highWaterMs` 的可判定断言。 |
| 风险 | 模型可在 `UNCERTAIN_APPLIED` 时提前改公开状态，或让 `RECOVER(NONE)` 解除冻结却保留旧/脏状态（如 `r4-model.ts:1115-1141`），或漏更新 `lastWallMs` 违反 `save-validation.ts:111`，仍以“终态一致”通过验收。 |
| 修订建议 | 验收必须显式检查三层抽象状态：(1) 提交发出但未收 `TX_IO`、`TX_IO(IO_FAIL)`、`TX_IO(UNCERTAIN_*)` 后，`confirmed` 视图（cursor/highWater/lastWall/offline/reports/request/quota/rewards/configVersion）**逐字段严格等于提交前快照**；(2) `UNCERTAIN_APPLIED` 仅更新抽象 `persisted` 槽位并置 `persistence='FROZEN'`；`IO_FAIL`/`UNCERTAIN_NOT_APPLIED` 保持 `persisted === confirmed` 并置 `FROZEN`；(3) `RECOVER(VALID)` 将 `confirmed` 采纳为 `persisted`（即 `UNCERTAIN_APPLIED` 采纳新快照、`IO_FAIL`/`UNCERTAIN_NOT_APPLIED` 恢复旧快照）并解除 `FROZEN`；(4) `RECOVER(NONE)` 后 `persistence` **必须维持 `FROZEN`**，`confirmed` 不变；(5) `LOCK` 确认同步断言 `highWater === max(pre.highWater, entryWall)`、`lastWall === max(pre.lastWall, entryWall)`、`lastWall <= highWater`、`target === min(entryWall, deadline)`。 |
| 合法前置 | `STAGED` 模式，任意活跃已确认状态 `S0`（含 `offline` 待锁、`FINAL` 待提交、或 `AD_COMPLETED` 已确认待 `AD_REWARDED`）。 |
| 输入及事件序列 | (A) 触发事务入栈 → `TX_IO(txId, UNCERTAIN_APPLIED)` → 检查中间态 → `RECOVER(NONE)` → 检查仍冻结 → `RECOVER(VALID)`；(B) 同样前缀 → `TX_IO(txId, UNCERTAIN_NOT_APPLIED)` → `RECOVER(VALID)`；(C) `offline.target===undefined`, `entryW > deadline` → `LOCK` `OK` → 后续以 `w < entryW` 触发恢复。 |
| 预期观察 | (A) `UNCERTAIN_APPLIED` 后 `confirmed===S0`、`persisted===candidate`、`FROZEN`；`RECOVER(NONE)` 后仍 `FROZEN`、`confirmed===S0`；`RECOVER(VALID)` 后 `confirmed===candidate`、`READY`；(B) `RECOVER(VALID)` 后 `confirmed===S0`（未采用候选）；(C) `LOCK` 后 `target===deadline`、`highWater===entryW`、`lastWall===entryW`，后续 `w < entryW` 恢复报 `CLOCK_ERROR`。 |
| 目标负控制 | 注入 `UNCERTAIN_APPLIED` 直接写 `confirmed` / `RECOVER(NONE)` 切 `READY` / `LOCK` 不更新 `highWater` 或 `lastWall` → 独立 Oracle 分别报 `INV-T18` / `INV-T10`。 |
| 相邻合法对照 | `TX_IO(txId, OK)` 立即使 `confirmed===persisted===candidate` 且保持 `READY`；`w === entryW` 的后续恢复成功通过。 |
| 适用阶段 | S1（定义并复现 RED）→ S2（修复验证）→ S4（联合覆盖） |
| 边界 | 模型必验（抽象三态与状态机语义）；真实三槽物理写盘与崩溃盘恢复归 R5-B 生产运行时必验。 |

---

### ACR-002（P1 · 验收不足/歧义 · M1）
| 字段 | 内容 |
|---|---|
| ID | `ACR-002` |
| 级别建议 | P1 |
| 类型 | 验收不足 / 歧义 |
| 对应原缺陷 | `RV3-P2-03`, `RV1-P2-01`, `RV5-P1-01` |
| 对应机制 | M1 |
| 依据 | `5d380120:application.ts:1004-1033, 1128-1157, 1234-1268`；`5d380120:r4-time-evidence.test.ts:296-331`；`737c4eb8:model/src/r4-model.ts:532-536` |
| 当前标准问题 | RR4 未将 `ONLINE_ADVANCE`（普通 `TICK`/命令写盘）显式列入必须具备物理确认边界的事务类型（导致现有模型 `FRZ-F` 用 `MIGRATE IO_FAIL` 冒充 `TICK` 失败），也未对 `AUTO` 模式的“明确细化证明”给出可判定数学/可执行条件。 |
| 风险 | 设计者可能再次跳过普通在线写盘失败建模（使 `realHide=false` 冻结测试无法在模型中建立真实等价），或用 `AUTO` 的日志数量与批量枚举充当物理双提交/故障覆盖。 |
| 修订建议 | 1. 明确核心事务清单至少包含：`ONLINE_ADVANCE`、`OFFLINE_CREATE`、`LOCK`、`OFFLINE_ADVANCE`、`WORLD_TAIL`、`FINAL`、`AD_SHOWING`（或明确标注 `BEGIN_AD/SHOWING` 确认点）、`AD_COMPLETED`、`AD_REWARDED`、`AD_TERMINAL_FAIL`、`MIGRATE`、`DELETE_CONFIRM`、`NEWGEN_INIT`（对可合并为无状态风险的非核心提交须显式说明抽象边界，但 `ONLINE_ADVANCE` 不可省略）；<br>2. 若保留 `AUTO` 执行器，必须满足两条硬门禁：(a) **投影等价核验**：抽样+全部定向场景下，`AUTO` 轨迹与对应 `STAGED` 全 `OK` 展开轨迹的 `confirmed` 终态及关键中间状态全等；(b) **覆盖隔离**：`AUTO` 执行不得计入“四结果”“提交中交错”“两次广告提交独立恢复”等 M1/§5.4 覆盖指标。 |
| 合法前置 | `STAGED` 模式，前台 `RUNNING`/`READY`，带活跃 `SHOWING` 广告请求。 |
| 输入及事件序列 | (A) `TICK` 触发 `ONLINE_ADVANCE` → `TX_IO(txId, IO_FAIL)` → 冻结 → `RECOVER(VALID)`（模拟 `r4-time-evidence.test.ts:306-328` `realHide=false`）；(B) `RECEIPT(COMPLETED)` → `AD_COMPLETED` `OK` → 立即检查 `COMPLETED`-only 中间态 → 注入 `HIDE` 或 `CRASH` 或 `AD_REWARDED` `IO_FAIL`/`UNCERTAIN_APPLIED`/`UNCERTAIN_NOT_APPLIED` → `RECOVER(VALID)` 完成第二次提交恰一次。 |
| 预期观察 | (A) `ONLINE_ADVANCE` 失败后 `confirmed` 游标未推、`persistence==='FROZEN'`，恢复按冻结规则合成建档并处理屏障回调；(B) `AD_COMPLETED` `OK` 后 `status==='COMPLETED'`, `completedAt` 已锁定、`rewards.rewarded===0`、`quota` 未增；第二次提交 `OK` 或 `UNCERTAIN_APPLIED+RECOVER(VALID)` 后 `status==='REWARDED'`、`rewards.rewarded===1`、`quota` 恰增 1。 |
| 目标负控制 | 在单一步骤内跳过 `AD_COMPLETED` 确认态直接 `SHOWING→REWARDED`，或 `AD_COMPLETED` 未确认即允许发起 `AD_REWARDED`，或 `AD_REWARDED` 失败重试双发奖励 → 独立 Oracle 报 `INV-T13`/`INV-T18`。 |
| 相邻合法对照 | `STAGED` 全 `OK` 展开的 `AD_COMPLETED` → `AD_REWARDED` 最终 `confirmed` 与 `AUTO` 快捷展开完全一致且 0 违例。 |
| 适用阶段 | S1 → S2 → S4 |
| 边界 | 模型必验（设计级事务边界与 `AUTO` 投影等价）；真实存储写盘次数与 `OBS-01` 冗余写入观察留待 R5-B。 |

---

### ACR-003（P1 · 验收不足 · M2）
| 字段 | 内容 |
|---|---|
| ID | `ACR-003` |
| 级别建议 | P1 |
| 类型 | 验收不足 / 误拒风险 |
| 对应原缺陷 | `RV3-P2-02`, `RV1-P1-01`, `RV1-P2-02` |
| 对应机制 | M2 |
| 依据 | `5d380120:application.ts:975-993, 1276-1294, 1360-1364, 1675-1710`；`737c4eb8:model/src/r4-model.ts:246-268, 880, 905, 985-987, 1199-1215` |
| 当前标准问题 | RR4 要求“通知可到达但不可覆盖在途事务、IO 结果按实例而非 kind”，但未明确区分**同步平台事件（`HIDE`/`SHOW`/`RECEIPT` 登记）在 `pendingTx` 在途时必须允许到达**与**FIFO 队列任务出队/覆盖在途必须被拒**的精确边界；同时缺少针对 `DELETE` 在 `pendingTx` 在途或 `FROZEN` 态到达的明确判定规则。 |
| 风险 | 要么设计者为了防覆盖把在途期 `HIDE`/`SHOW`/`RECEIPT` 全部拒收（违背冻结契约，造成假绿），要么遗漏 `DELETE` 或 `RESTORE_STEP` 覆盖/绕过在途 `pendingTx` 的路径。 |
| 修订建议 | 验收必须明确四条可判定规则：(1) `pendingTx` 在途时，`HIDE`/`SHOW` 同步通知与合法 `RECEIPT` 登记**必须被接受**（更新 `visible`/`version`/`notifications`/`claims`/`pendingReceipt` 并入队），**严禁**拒绝为 `BUSY`，且**不得**改动或清除 `pendingTx`；(2) `pendingTx` 在途时，任何新的 FIFO 任务出队（`DEQUEUE_HIDE`/`DEQUEUE_SHOW`）、重复 `RESTORE_STEP`、普通 `TICK`/`CMD`/`BEGIN_AD`/`MIGRATE`/`DELETE` 执行**必须拒绝（返回明确拒绝码）且零状态写入**；(3) `TX_IO` 必须校验 `ev.txId === state.pendingTx.txId`（不匹配时拒绝且零写入，即使 `kind` 相同）；(4) 明确模型对冻结 `application.ts:1684`（`FROZEN` 态允许 `requestDelete` 经 FIFO 排队）的建模边界：若支持冻结态删档，须经过独立 FIFO/确认步骤且不得跳过未完成在途 IO。 |
| 合法前置 | `STAGED` 模式，任意在途 `pendingTx(txId=T1)`（包括 `AD_COMPLETED`、`AD_REWARDED`、`FINAL`、`OFFLINE_CREATE`、`MIGRATE`）。 |
| 输入及事件序列 | (A) `TICK` 挂起 `AD_COMPLETED(T1)` → 同步 `HIDE`（合法入队）→ 尝试 `DEQUEUE_HIDE`（必须拒）→ 尝试 `DELETE`（必须拒）→ 尝试 `TX_IO(txId=T_WRONG, kind=AD_COMPLETED, OK)`（必须拒）→ `TX_IO(txId=T1, OK)` → 正常继续；(B) `FINAL` 在途 → 同步 `HIDE` + 同步 `RECEIPT` → `FINAL_IO(T_FINAL, OK)` → 后续任务按 FIFO 顺序消费。 |
| 预期观察 | 同步通知与回调登记成功入队/登记，不覆盖 `pendingTx`；所有非法出队/错 `txId` IO/抢占 `DELETE` 均返回明确拒绝码、前后快照零非法变化；随后 `T1` 正常完成且排队任务可被后续合法出队推进（活性成立）。 |
| 目标负控制 | 注入 `DEQUEUE_HIDE` 只查 `exec` 不查 `pendingTx` / `TX_IO` 只比 `kind` 不比 `txId` / `DELETE` 覆盖在途 `pendingTx` → 独立 Oracle 报 `INV-T17`/`INV-T18`。 |
| 相邻合法对照 | `T1` 完成后，`DEQUEUE_HIDE` 与 `DELETE` 按 FIFO 队列顺序成功执行。 |
| 适用阶段 | S1 → S2 → S4 |
| 边界 | 模型必验；真实 `SerialQueue` 异步调度与两阶段 `deleteEvidence` 校验归 R5-B。 |

---

### ACR-004（P1 · 验收不足 · M2）
| 字段 | 内容 |
|---|---|
| ID | `ACR-004` |
| 级别建议 | P1 |
| 类型 | 验收不足 |
| 对应原缺陷 | `RV2-P1-02`, `RV4-P1-03` |
| 对应机制 | M2 |
| 依据 | `5d380120:application.ts:928-958, 975-993, 1069-1084, 1198-1211`；`737c4eb8:model/src/types.ts:186-193`；`r4-model.ts:548-589, 1079-1113, 1151-1182` |
| 当前标准问题 | RR4 指出 `requestId` 缺省与 `CRASH` 后孤儿可被旧 `LAUNCH` 重启，但未定义 **`CREATED` 无 `session` 三态的精确所有权凭证** 与 **状态机强制来源 vs 测试适配层** 的明确红线。 |
| 风险 | 若仅靠 `orphaned: boolean` 阻挡 `LAUNCH`，仍可能漏掉“同档跨 `CRASH`/旧进程延迟 `LAUNCH`/`WATCHDOG`/`RECEIPT` 撞新请求”或“枚举器仍生成缺省来源事件”的假绿。 |
| 修订建议 | 1. 状态机事件契约中，`LAUNCH`、`RECEIPT`、`WATCHDOG` **必须强制携带** `(epoch, processInstance, requestId)`（对 `LAUNCH` 另含 `launchToken` 或等价启动任务身份）；缺失任意必要来源字段时，状态机**一律拒绝（零写入）**，绝不允许默认绑定当前 `s.request`；<br>2. 若定向可读性测试需要简写，仅允许位于状态机外部的测试 helper 从当前已知句柄显式填充，且枚举器不得使用无源事件；<br>3. 显式建模 `pendingLaunch?: { epoch, processInstance, requestId }`：`BEGIN_AD` 确认时登记、`LAUNCH` 消费、`CRASH`/`DELETE`/`NEWGEN`/请求终态清除；<br>4. 仲裁时区分：(a) `CREATED` 且存在匹配 `pendingLaunch` → 合法待启动，**不得误杀**；(b) `CREATED` 且无匹配 `pendingLaunch`（冷启动/孤儿）→ 在正式端口可见且无在途确认/回调时有界终结为 `AD_ABANDONED`；(c) `CRASH` 递增 `processInstance`，旧进程的延迟 `LAUNCH`/`RECEIPT`/`WATCHDOG` 全部因 `processInstance` 不匹配被拒绝零写入。 |
| 合法前置 | (A) `BEGIN_AD` 已确认、`CREATED`、`pendingLaunch` 存在；(B) 随后发生 `CRASH`（`processInstance` 递增，`pendingLaunch` 清除）；(C) `DELETE` → `NEWGEN` 开启 `epoch+1` 新广告 `B`。 |
| 输入及事件序列 | (1) 前置 (A) + 正常 `TICK`（不得误杀）→ 匹配 `LAUNCH` → 正常 `SHOWING`；(2) 前置 (B) + 旧进程 `LAUNCH(oldProc, reqA)`（必拒）→ 恢复仲裁 → `reqA` 终结 `AD_ABANDONED`；(3) 前置 (C) + 缺省 `requestId` 的 `RECEIPT`（必拒）+ 旧 `epoch` 的 `RECEIPT`/`WATCHDOG`/`LAUNCH`（全必拒）→ 新档 `B` 正常完成。 |
| 预期观察 | (1) `reqA` 存活并正常进入 `SHOWING`；(2) 旧 `LAUNCH` 返回 `STALE_ASYNC_EVENT`、零写入，随后 `reqA` 有界终结 `AD_ABANDONED`；(3) 缺源与跨档事件全被拒且零写入，`B` 独立 `REWARDED`。 |
| 目标负控制 | 注入 `LAUNCH` 忽略 `processInstance`/`pendingLaunch`、或 `RECEIPT` 缺省 `requestId` 自动绑定当前 `s.request` → 负控制目标断言与独立 Oracle 必检出。 |
| 相邻合法对照 | 合法同进程 `BEGIN_AD → TICK(未超时) → LAUNCH(matched) → RECEIPT(matched) → REWARDED` 全程通过。 |
| 适用阶段 | S1 → S2 → S4 |
| 边界 | 模型必验（异步来源与进程实例隔离语义）；真实 JS 定时器与微信 SDK 回调对象回收归 R5-B。 |

---

### ACR-005（P2 · 验收不足/歧义 · M2）
| 字段 | 内容 |
|---|---|
| ID | `ACR-005` |
| 级别建议 | P2 |
| 类型 | 验收不足 / 歧义 |
| 对应原缺陷 | `RV1-P1-01`, `RV1-P2-02`（关联 `OBS-03`） |
| 对应机制 | M2 |
| 依据 | `5d380120:application.ts:1201, 1508-1535`；`737c4eb8:model/src/r4-model.ts:347-376, 613-636, 830-861`；`737c4eb8:OPEN_DECISIONS_AND_LIMITS.md` §4 #15 (`OBS-03`) |
| 当前标准问题 | RR4 要求“当前任务自身不是其迁移的无条件阻塞；处理新 H/S 到达于 `AD_REWARDED`/迁移确认窗口”，但未给出**恢复管线内嵌 `MIGRATE` 与外部直接 `MIGRATE` 的精确门禁定义**，也未明确当 `FINAL` 后到达新 `HIDE`（`!visible`）时 `upgradeSaveConfiguration` 是否应 `DEFER`（注意原冻结 `application.ts:1512` 在 `!foreground` 时未跳 `upgradeSaveConfiguration`，而设计基线要求 `!visible` 延后迁移）。 |
| 风险 | 整改后要么出现恢复内嵌迁移永远被自身 `exec`/`tail` 阻挡（假 `DEFER`），要么在 `FINAL`→`CONCLUDE`→`MIGRATE` 窗口收到新 `HIDE`/`SHOW` 后绕过统一 `publishRunning` 提前发布 `RUNNING` 或释放 `tail`。 |
| 修订建议 | 验收明确 3 条可判定规则：(1) **恢复内嵌 `MIGRATE`**：当且仅当 `visible && 匹配当前 version && 无未消费 claim && 无更晚排队任务 && 无活跃广告 && tail 已覆盖待释放` 时允许提交迁移，**不得因当前恢复任务自身的 `exec` 或待本步释放的 `tail` 而死锁**；(2) **确认窗口新通知**：若在 `FINAL` 确认、`AD_COMPLETED`/`AD_REWARDED` 确认或 `MIGRATE` 提交在途期间到达新 `HIDE`/`SHOW`（`version` 变更或 `!visible` 或新增未消费 claim/排队任务），任何完成出口均**不得释放 `tail` 或发布 `RUNNING`**，必须退回 `BACKGROUND`/`OFFLINE_SETTLING` 并交由 FIFO 下一任务接管；(3) **`OBS-03` 显式归口**：在文档与验收矩阵中明确直接 `MIGRATE` 遇排队 `SHOW` 拒绝 vs 恢复内嵌 `MIGRATE` 门禁的精确关系（若需改变冻结直接迁移行为须标 `OWNER_DECISION_REQUIRED`）。 |
| 合法前置 | 恢复管线已确认 `FINAL`、`migrateRequested=true`、且存在已登记合法广告回调（或无广告）。 |
| 输入及事件序列 | (A) 正常可见恢复（无新通知）→ `FINAL OK` → `CONCLUDE(AD_COMPLETED OK → AD_REWARDED OK)` → 内嵌 `MIGRATE OK` → 合法 `RUNNING` + `tail` 清除；(B) 在 `AD_COMPLETED OK` 后、`AD_REWARDED OK` 前插入 `HIDE` → `SHOW`（新版本 + 新 claim）→ `AD_REWARDED OK`；(C) 在 `MIGRATE` 提交在途期间插入 `HIDE` → `MIGRATE OK`。 |
| 预期观察 | (A) 迁移成功、`configVersion` 递增、`tail` 释放、`RUNNING`；(B) `AD_REWARDED OK` 确认奖励，但**不**释放 `tail`、**不**发布 `RUNNING`、**不**绕过新 `HIDE`/`SHOW` 排队任务；(C) 迁移提交按提交时合法门禁确认（或冻结失败），确认后因 `!visible` 切 `BACKGROUND`、保留 `tail` 不发布 `RUNNING`。 |
| 目标负控制 | 注入 `AD_REWARDED` 确认分支或 `MIGRATE` 确认分支直接 `phase='RUNNING'; tail=undefined` 而不重验 `version/claims/taskOrder` → 独立 Oracle 报 `INV-T16`/`INV-T17`。 |
| 相邻合法对照 | 窗口 (B) 后继续执行排队 `DEQUEUE_HIDE → DEQUEUE_SHOW → RESTORE` 完成合法 `WORLD_TAIL` 确认、迁移与 `RUNNING` 发布。 |
| 适用阶段 | S1 → S2 → S4 |
| 边界 | 模型必验；真实 `migrateConfiguration` 数据结构迁移与 `r2-version.test.ts` 归 R5-B。 |

---

### ACR-006（P1 · 验收不足 · M3）
| 字段 | 内容 |
|---|---|
| ID | `ACR-006` |
| 级别建议 | P1 |
| 类型 | 验收不足 / 歧义 |
| 对应原缺陷 | `RV4-P1-01`, `RV2-P1-01` |
| 对应机制 | M3 |
| 依据 | `5d380120:application.ts:1296-1358, 1418-1466`；`5d380120:save-repository.ts:516`；`737c4eb8:model/src/r4-model.ts:195-255, 389-400` |
| 当前标准问题 | RR4 概括为“所有真实建档统一合法执行样本门禁（`a<C/=/>C`/不可证明、`tol` 边界及非法样本）”，但未显式区分冻结源码中**两类真实建档入口的不同时钟门禁阈值**：`hideTask` 建档前调用 `sampleClock()`（在线门禁 `H - w <= tol`，`application.ts:1304`），而 `restoreForeground` 接管/合成建档执行恢复零回拨门禁（`w >= H`，`application.ts:1428`）。 |
| 风险 | 若验收未把两档阈值分开规定，实现者可能把 `hideTask` 收紧成 `w >= H`（过度拒绝合法 `0 < H - w <= tol` 在线建档），或把 `restoreForeground` 放松成 `H - w <= tol`（直接违反 `CLOCK-R01` / `REV-06`）。 |
| 修订建议 | 验收必须分开校验两条建档门禁矩阵：<br>1. **`DEQUEUE_HIDE`（`hideTask`）实际建档路径**：对 `a < C`、`a === C`、`a > C`、`a === undefined` 四类分支，执行样本 `(m_exec, w_exec)` **一律**受在线门禁约束：`SAFE(m_exec) && SAFE(w_exec) && (H - w_exec <= tol)`；校验 `H - w_exec ∈ {tol-1, tol, tol+1}` 及 `m_exec < 0` / 非安全整数；超限或非法时必须 `CLOCK_ERROR`、**零写入**（不消费 claim、不建 `offline`、不递增 `nextObjectSeq`、不推进 `cursor`/`highWater`）；合法时 `a <= C` 仍以确认 `C` 为 `startedAt`（不强推 `cursor`），`a > C` 至多以通知上限 `a` 推进 `ONLINE` 后建档；<br>2. **`SHOW` 接管 / `SYNTH`（`restoreForeground`）实际建档路径**：入口单一执行样本 `(m_entry, w_entry)` **一律**受恢复零回拨门禁约束：`SAFE(m_entry) && SAFE(w_entry) && w_entry >= H`；校验 `w_entry ∈ {H-1, H, H+1}` 及非法样本；失败时 `clockFrozen=true`、`phase='ERROR'`、零写入；<br>3. **无建档对照路径**：`ZERO`（真实零区间）、`TAIL`（`recoveryTail` 存活）、已有 `offline` 复用不得因新增建档门禁而被错误阻断或重复建档。 |
| 合法前置 | 分别构造 `a < C`、`a === C`、`a > C`、`a === undefined`（均为可达前缀，含 `seedPF` 正常 `TICK` 后 `HIDE`）。 |
| 输入及事件序列 | (A) `TICK(m9000,w10000)` → `HIDE(m9000,w10000)`（`a===C===10000`）→ `DEQUEUE_HIDE(m9100, w=10000-tol-1)`（拒）→ 时钟纠正 `DEQUEUE_HIDE(m9200, w=10000-tol)`（合法建档）；(B) `HIDE` 建档失败留未消费 claim → `SHOW` → `DEQUEUE_SHOW` 入口 `w = H - 1`（拒）→ 纠正 `w = H` / `H + 100`（合法接管并锁定同一 `entryW`）。 |
| 预期观察 | (A) `tol+1` 回拨与负/非安全整数均拒且零写入，`tol` 边界成功建档 `startedAt===10000`；(B) `H-1` 拒且 `clockFrozen=true`、零写入，`w>=H` 接管成功且 `target` 绑定同一入口样本。 |
| 目标负控制 | 注入 `ensureOwnership` 仅在 `a > C` 或 `a === undefined` 时验门禁（放过 `a === C` 回拨或负 wall），或 `restore` 用 `tol` 替代 `w >= H` → 目标探针必检出。 |
| 相邻合法对照 | `H - w_exec === tol` 的 `hideTask` 建档成功；`w_entry === H` 的 `restore` 接管成功；`TAIL` 存活时的 `DEQUEUE_HIDE` 消费为 `TAIL` 不新建档。 |
| 适用阶段 | S1 → S3 → S4 |
| 边界 | 模型必验；真实平台时钟采样异常处理与 `CLOCK-R01` 回归归 R5-B。 |

---

### ACR-007（P1 · 验收不足/潜在冻结冲突 · M3）
| 字段 | 内容 |
|---|---|
| ID | `ACR-007` |
| 级别建议 | P1 |
| 类型 | 验收不足 / 潜在冻结契约差异 |
| 对应原缺陷 | `RV4-P1-02`, `RV5-P1-02` |
| 对应机制 | M3 |
| 依据 | `5d380120:packages/game-application/src/ad-time.ts:91-175`；`737c4eb8:TIME_COORDINATE_PROOF.md` §PF-1b；`737c4eb8:model/src/r4-model.ts:61-81, 105-128, 157-176, 475-489` |
| 当前标准问题 | RR4 要求“所有失证入口统一封口/lineage 不可复活、合法新证据建立及已登记回调不可变”，但未列出全部 7 个证据观察入口的逐项断言，且未揭示冻结 `ad-time.ts:150` 的实际行为差异：当 `basis === undefined` 且 `project` 失败时，原 `ad-time.ts:150` 写 `this.suspended = source ?? undefined`（保留了旧 `suspended`），而新设计（`PF-1b`）要求清 `suspended` 防止后续复活。 |
| 风险 | 1. 仅修 `TICK` 失证会再次漏掉 `HIDE`/`SHOW(resumeAdTime)`/`adClockNow`/`CMD`/`BEGIN_AD`/`RECEIPT` 的失证入口；<br>2. 若 S3 在未核实原测试兼容性的情况下修改 `ad-time.ts:150` 语义（或反向迁就旧代码允许失证复活），会在设计基线或 R5-B 引发契约冲突。 |
| 修订建议 | 1. **全入口失证矩阵**：验收必须分别在 `TICK`、`CMD`、`BEGIN_AD`、`HIDE`、`resumeAdTime`、`RECEIPT` 登记、`adClockNow` 7 个观察入口触发广告证据失效（`|Δm-Δw| > tol`、`m < anchor.m`、`H - w > tol` 或投影失败），并统一断言：(a) `active` 封口并清空、`mode` 离开 `PF`、`suspended` 清空（避免旧失证基座复活）；(b) 依赖旧基座且**尚未登记可信回调**的在途 `PROVEN` 请求进入失证状态（有界终结 `AD_ABANDONED`）；(c) **已登记的可信回调**（`pendingReceipt.mapping.ok===true`）不受后续失证影响、保持不可变并可继续完成提交；(d) 普通业务（`TICK`/`CMD`）**不**因此产生 `CLOCK_ERROR` 或阻断；<br>2. **合法重建与 lineage 隔离**：经合法来源（`createGameRecord` / 有效 `adBasis` / `!offline && C===w` / 自定义同任务 `C===w && target===w`）建立的新基座只服务新请求，**严禁复活**已标记失证的旧请求；<br>3. **`basis === null` vs `undefined` 精确对照**：显式 `basis === null`（如恢复 `adBasis` 校验失败）必须遵循冻结 `ad-time.ts:147` 绝不回退 `active/suspended`；对于 `basis === undefined` 且投影失败清 `suspended` 是否影响冻结测试（`r4-time-evidence.test.ts` / `GATE-REG140`），须在 S3 明确论证兼容性，若存在任何原测试冲突立即标 **`OWNER_DECISION_REQUIRED`**。 |
| 合法前置 | 活跃 `PF` 基座 + 在途 `PROVEN` 广告请求（分别构造“无已登记回调”与“已有已登记可信回调”两组前置）。 |
| 输入及事件序列 | (A) `TICK` 注入 `|Δm-Δw| = tol + 1`（合法墙前跳、非回拨）→ 验证失证后新 `BEGIN_AD` 落入 `UNPROVEN` 且普通 `TICK` 成功；(B) 同上失证后，经合法 `SHOW` 重建新基座 → 尝试用旧请求完成回调（必须不可复活）→ 新请求正常 `REWARDED`；(C) `HIDE` 样本投影失败 → `SHOW(resumeAdTime, basis=null)` → 验证 `suspended` 不复活且不退回旧基座；(D) 先登记可信 `RECEIPT` → 再触发单调重置失证 → 仲裁仍按已登记回调 `REWARDED`。 |
| 预期观察 | (A) 普通业务不报错、旧请求有界 `AD_ABANDONED`、后续新请求 `born==='CURSOR'`；(B) 旧请求不复活、新请求正常完成；(C) `mode==='UN'`、无旧基座复活；(D) 已登记回调不可变、正常 `REWARDED`。 |
| 目标负控制 | 注入 `degradeAdEvidence` 保留 `PF/active`、或 `resumeAdTime` 用 `basis ?? active ?? suspended` 把显式 `null` 回退到旧基座、或失证顺带阻断普通 `TICK` → 目标负控制必检出。 |
| 相邻合法对照 | `|Δm-Δw| === tol`（合法容差边界内）的 `TICK`/`HIDE`/`SHOW` 保持 `PF` 基座有效，请求正常 `REWARDED`。 |
| 适用阶段 | S1 → S3 → S4 |
| 边界 | 模型必验；`ad-time.ts` 生产代码修改与全量 `GATE-REG140` 回归归 R5-B。 |

---

### ACR-008（P1 · 验收不足 · M3）
| 字段 | 内容 |
|---|---|
| ID | `ACR-008` |
| 级别建议 | P1 |
| 类型 | 验收不足 |
| 对应原缺陷 | `RV5-P1-01`, `RV5-P1-02` |
| 对应机制 | M3（联动 M1/M2） |
| 依据 | `5d380120:application.ts:1439-1519`；`5d380120:tests/backend/be-010/r4-time-evidence.test.ts:213-232, 235-260, 296-356`；`737c4eb8:model/src/r4-model.ts:811-826` |
| 当前标准问题 | 现有候选把恢复顺序颠倒为 `FINAL → RESUME → CONCLUDE → MIGRATE`，且 CP1/CP2 测试未在 `FINAL` 确认后与 `CONCLUDE`/`MIGRATE` 之间投递回调，也未用真实 `ONLINE_ADVANCE` 失败复刻冻结 `r4-time-evidence.test.ts:296-331`（`realHide=false/true × offset∈{-1,0,+1}`），同时缺少“已合法 `RUNNING` 持历史报告 + 普通写盘失败”归 F 类而非 C/D 类 tail 的对照。 |
| 风险 | 合法 wall-only 回调在 `FINAL` 提交后、`CONCLUDE`/`MIGRATE` 完成前到达时可能因 `away` 被提前清除而误判 `AD_TIME_UNVERIFIED`；或者 E/F 恢复分类与历史报告混淆导致误建 tail 或误禁冻结恢复。 |
| 修订建议 | 将以下 **4 组冻结源码直接对应的联动场景** 设为 M3 强制验收条款：<br>1. **冻结恢复步骤顺序与 `away` 存活窗口**：验证 `FINAL` 提交前/中/后 → `CONCLUDE`（含 `AD_COMPLETED` / `AD_REWARDED` 提交窗）→ `MIGRATE` 提交窗 全程 `away` 保持存活；仅在匹配当前 `version` 的恢复任务完成全部提交并发布 `RUNNING` 时执行 `resumeAdTime` 结束 `away`；分别测试 `both`/`mono`/`wall-only` 三类回调在 `FINAL` 前、中、后及 `CONCLUDE`→`MIGRATE` 窗口到达，配 `expiresAt + {-1, 0, +1}` 端点对照；<br>2. **真实 `E`/`F` 冻结联动（`r4-time-evidence.test.ts:213-232, 296-331`）**：(a) `realHide=true` 建档写盘失败（`OFFLINE_CREATE IO_FAIL`）→ `SHOW` → `RECOVER(VALID)` 合成建档屏障中投递回调 × `expiresAt±1`/等号；(b) `realHide=false` 普通在线写盘失败（**真实 `ONLINE_ADVANCE IO_FAIL`**，禁止用 `MIGRATE` 替身！）→ `RECOVER(VALID)` 报告提交屏障中投递回调 × `expiresAt±1`/等号；<br>3. **`direct` vs `provider` 双入口规范对照（`r4-time-evidence.test.ts:332-356`）**：在 `FINAL` 提交中第二次 `HIDE` 后投递回调，分别经 `direct`（直接入队 `HIDE`/`SHOW`）与 `provider`（生命周期事件 + 驱动 `TICK` 调度）双入口验证回调保留与后续 `SHOW` 精确 `completedAt`；<br>4. **历史报告 vs 恢复尾判别对照**：存档已完成合法恢复并进入 `RUNNING`（存在历史报告 `R1`、`tail===undefined`），之后发生普通 `ONLINE_ADVANCE IO_FAIL` → `RECOVER(VALID)` 必须归入 F 类允许冻结恢复，绝不可因 `reports.length > 0` 误归 C/D 类 `RECOVERY_TAIL`。 |
| 合法前置 | 正式端口 `STAGED` 模式，带活跃 `SHOWING` 广告（及场景 4 的已完结历史报告 `R1`）。 |
| 输入及事件序列 | 见上述 4 组冻结对照序列（含 `offset ∈ {-1, 0, +1}`、`receiptKind ∈ {both, wall-only}`、`entry ∈ {direct, provider}`）。 |
| 预期观察 | 1. `offset ∈ {-1, 0}` 在 `FINAL` 前/中/后及 `CONCLUDE` 前均映射为 `AWAY_WALL` 精确值并 `REWARDED`，`offset === +1` 准确 `AD_EXPIRED`；2. E/F 均合法生成一份报告且回调正确归属；3. 第二次 `HIDE` 在 `FINAL` 期保留已登记回调；4. 历史报告+普通写盘失败走 F 类而非误判 `RECOVERY_TAIL`。 |
| 目标负控制 | 注入 `RESUME` 先于 `CONCLUDE/MIGRATE` 清除 `away` 后投递 wall-only 回调 → 回调误落 `AD_TIME_UNVERIFIED`（目标探针检出）；注入以 `reports.length > 0` 替代 `tail !== undefined` 判别 C/D → 场景 4 检出。 |
| 相邻合法对照 | 匹配 `version` 的恢复完整发布 `RUNNING` 后，`away` 已清除，后续前台回调走 `FRONT_LINEAR`（新 `PF` 基座）。 |
| 适用阶段 | S1 → S3 → S4 |
| 边界 | 模型必验（设计级窗口顺序、A–H 分类与双入口语义规范）；真实 `FakeLifecycle` 与文件 `FilePort` hold 屏障测试归 R5-B。 |

---

### ACR-009（P1 · Oracle 独立性严重漏洞 · M4 最高优先级）
| 字段 | 内容 |
|---|---|
| ID | `ACR-009` |
| 级别建议 | P1 |
| 类型 | 验收不足 / 假绿风险（Oracle 独立性破损） |
| 对应原缺陷 | `RV2-P2-02`, `RV3-P2-04`, `RV1-P2-02` |
| 对应机制 | M4（贯穿 M1–M3） |
| 依据 | `737c4eb8:model/src/invariants.ts:172-200, 311-314, 334-352, 410-443, 460-482`；`5d380120:save-validation.ts:159` |
| 当前标准问题 | 实查固定候选 `invariants.ts` 发现 **5 处 RR4 尚未完全列明的高危 Oracle 自证/绕过漏洞**：<br>1. `INV-T14`（`:337`）信任模型自写标志 `prev.pendingTx.payload.cleanAtSubmit === 1`，直接跳过所有开放责任检查；<br>2. `INV-T04`（`:312`）仅在模型自写 `s.diag.includes('AHEAD_UNEXPLAINED')` 时检查 `FROZEN`，不独立计算 `cursor - L(m)` 与来源解释；<br>3. `INV-T16`（`:411`）的 `coldStart = s.diag.includes('COLD_START') && s.time.gen !== prev.time.gen` 与 `INV-T07`（`:479`）的 `s.diag.includes('COLD_START')` 因 `diag` 同档永不清空，一次冷启动后即**永久豁免**同档后续任意 `time.gen` 变化时的非法 `tail` 释放和 `SHOWING` 无会话违例；<br>4. `INV-T01` 漏检 `born==='PROVEN'` 的 `createdAt <= cursor`（`:172-180`，违反冻结 `save-validation.ts:159`），且 `AWAY_WALL` 核验错加 `&& receiptMono !== undefined`（`:193`），导致 wall-only 回调完全逃逸 `completedAt` 公式核验；<br>5. `checkInvariants(s, cfg, prev)` 缺少事件 `ev` 与拒绝结果 `rejected` 参数，无法独立校验“拒绝事件零非法写入”及准确识别当次事件是否为 `CRASH`。 |
| 风险 | 即使下一轮修复了 `r4-model.ts`，只要这 5 处 Oracle 漏洞留在 `invariants.ts`，后续模型或回归引入的严重缺陷（带开放责任迁移、无来源超前不冻结、冷启后非法清 tail、wall-only 错算 `completedAt`、拒绝事件偷偷改状态）仍将全部“0 违例假绿”。 |
| 修订建议 | 将独立 Oracle 签名升级为 `checkTransition(pre, ev, stepResult, cfg)` 并强制以下 5 条硬规则：<br>1. **禁止信任模型自报诊断/通过标志**：删除 `cleanAtSubmit` 信任，改为在 `MIGRATE` 入栈步独立校验 `pre` 无开放责任，并在确认步核验 `txId` 匹配；<br>2. **独立 `INV-T04` 重算**：当 `confirmed.time.mode === 'PF'` 且独立计算的 `confirmed.cursor > L(m)` 时，由 Oracle 独立验证来源链/投影账本可解释，不可解释而未 `FROZEN` 直接判 `INV-T04` 违例；<br>3. **事件级冷启动豁免**：仅当当次事件 `ev.k === 'CRASH'` 时才允许冷启动内存态清零豁免，严禁读取历史累积 `s.diag.includes('COLD_START')`；<br>4. **补全 `INV-T01`**：对 `PROVEN` 与 `CURSOR` 统一校验 `req.createdAt <= confirmed.cursor`；`AWAY_WALL` 公式核验移除 `receiptMono !== undefined` 条件，只要 `receiptWall !== undefined` 即强制核验 `completedAt === away.startedAt + (receiptWall - away.startWall)`（并将 `away` 快照保留至消费核验点）；<br>5. **统一拒绝零写入检查**：当 `stepResult.rejected !== undefined` 时，Oracle 必须断言 `deepEqual(pre, stepResult.s)`（禁止任何字段静默变更）。 |
| 合法前置 | 分别构造上述 5 类前置（含一次已完成的 `CRASH` 后的合法恢复带 `tail` 场景、wall-only 后台回调场景、开放责任待迁移场景）。 |
| 输入及事件序列 | 针对每条漏洞各建 1 个故意损坏的 `NEGATIVE_CONTROL` 探针直接送入独立 Oracle。 |
| 预期观察 | 5 个损坏探针分别被目标 `INV-T14`、`INV-T04`、`INV-T16`/`INV-T07`、`INV-T01`、拒绝零写入检查 100% 检出；不依赖任何模型 `diag` 字符串。 |
| 目标负控制 | (1) 开放责任下强设 `cleanAtSubmit=1` 入栈迁移；(2) 无解释 `cursor > L` 但不写 `AHEAD_UNEXPLAINED`；(3) `CRASH` 后同档新 `tail` 在非法边界被释放且 `time.gen` 递增；(4) `AWAY_WALL` wall-only (`m=undefined`) 篡改 `completedAt`；(5) `PROVEN` `createdAt > cursor`；(6) 返回 `rejected` 但悄悄递增 `nextSeq`。 |
| 相邻合法对照 | `CRASH` 当步清除内存 `tail` 合法；合法 wall-only `AWAY_WALL` 回调通过 `INV-T01`；合法无开放责任 `MIGRATE` 通过 `INV-T14`；有完整来源解释的 `AHEAD` 通过 `INV-T04`。 |
| 适用阶段 | **S1（必须先修 Oracle 并在固定 `737c4eb8` 上验证检出！）** → S2/S3/S4 全程生效 |
| 边界 | 本轮设计级模型 Oracle 必验（M4 最高优先级核心门禁）。 |

---

### ACR-010（P1 · 验收不足 · M4）
| 字段 | 内容 |
|---|---|
| ID | `ACR-010` |
| 级别建议 | P1 |
| 类型 | 验收不足 |
| 对应原缺陷 | `RV2-P2-02` |
| 对应机制 | M4 |
| 依据 | `737c4eb8:model/src/invariants.ts:74-125, 354-384`；`5d380120:save-validation.ts:114-150` |
| 当前标准问题 | RR4 要求拒绝 `ONLINE`/`AD_MAPPING` 混入报告覆盖、截断标 `EVIDENCE_BLOCKED` 或保存创建证明、活动 `offline` 与报告互斥，但对照 `invariants.ts:74-125` 仍缺 4 条具体可判定约束：`tileOk=false` 静默 `continue`、单步多报告只查最后一条、运行期 `fromSession=false` 伪造报告逃逸、以及 `${epoch}:` 前缀校验。 |
| 风险 | 任何不连续覆盖、混入非法模式、或多份报告/假 `fromSession=false` 逃逸都能继续绕过 `INV-T10`/`INV-T15`。 |
| 修订建议 | 1. 报告覆盖遍历中，只要 `e.from !== cur` 或 `e.mode ∉ {'OFFLINE_REPORT', 'WORLD_ONLY'}`（明确拒绝 `ONLINE`、`AD_MAPPING` 等），**必须立即 `flag('INV-T10', ...)`，禁止 `continue` 静默跳过**；<br>2. **截断双态语义**：在报告**创建当步**若 `advanceLedger` 起点 `> r.startedAt`（创建前即截断、无法验证分段覆盖），必须显式输出 **`EVIDENCE_BLOCKED`**（不得静默 `continue` 报绿）；仅当报告在创建当步已通过独立完整分段核验并附带不可篡改的创建期覆盖证明后，后续远期 ledger 滚动截断才允许作为合法历史裁剪不判运行时错误；<br>3. 对比 `s.reports` 与 `prev.reports` 的**全部新增差集**（而非只查末尾元素）；运行期新增报告必须满足 `fromSession === true`（`fromSession === false` 仅允许存在于初始种子）；<br>4. 显式执行冻结 `save-validation.ts:114-149` 断言：`∀r ∈ confirmed.reports`，`r.sessionId !== confirmed.offline?.id`，且 `r.id` 以 `${confirmed.epoch}:report:` 开头、`r.sessionId` 以 `${confirmed.epoch}:offline:` 开头。 |
| 合法前置 | (A) 正常 `FINAL` 确认生成新报告；(B) 报告创建后经过足够多后续 `TICK` 使 `advanceLedger` 发生合法历史滚动截断。 |
| 输入及事件序列 | 正常 `HIDE → SHOW → LOCK → OFFLINE → WORLD_ONLY → FINAL OK` → 校验创建期分段覆盖 → 再执行超过 ledger 容量（>32 条）的合法 `TICK` 触发远期滚动截断。 |
| 预期观察 | 创建当步完整覆盖核验 PASS 并记录创建期证明；远期合法滚动截断后不报运行时错、不丢创建证明；任何混入 `ONLINE`/`AD_MAPPING`、缺口/重叠、活动 `offline` 同 `sessionId`、运行期 `fromSession=false`、跨 `epoch` 前缀或创建前已截断均被准确检出/阻断。 |
| 目标负控制 | 6 个定向负探针：(1) `[100,200] OFFLINE + [200,250] ONLINE + [250,300] WORLD_ONLY`；(2) `AD_MAPPING` 替 `ONLINE`；(3) 缺口 `[100,180] + [200,300]`；(4) `offline.id === report.sessionId`；(5) 运行期新增 `fromSession=false` 报告；(6) 创建当步 `advanceLedger` 起点 `> r.startedAt` → 必报 `EVIDENCE_BLOCKED`。 |
| 相邻合法对照 | `OFFLINE_REPORT[startedAt, settledUntil] + WORLD_ONLY[settledUntil, endedAt]` 连续无重叠报告（含 `settledUntil===startedAt` 零离线或 `settledUntil===endedAt` 零尾边界）及创建后远期截断均 PASS。 |
| 适用阶段 | S1（修复 Oracle 并验证 6 负探针）→ S4（全量回归） |
| 边界 | 模型必验（设计级覆盖证明）；生产级 `validateAccumulator`/`trimLedger` 校验归 R5-B。 |

---

### ACR-011（P1 · 验收不足 + 过度约束纠正 · M4）
| 字段 | 内容 |
|---|---|
| ID | `ACR-011` |
| 级别建议 | P1 |
| 类型 | 验收不足 + 过度约束（与冻结源码冲突） |
| 对应原缺陷 | `RV4-P2-02`（关联 `RV2-P2-01`） |
| 对应机制 | M4（联动 M3） |
| 依据 | `5d380120:packages/game-application/src/save-validation.ts:112, 151-167, 554-660`；`5d380120:packages/game-core/src/engine/world.ts:59-69`；`5d380120:save-retention.ts:51-58`；`737c4eb8:model/src/invariants.ts:297-309, 380-381` |
| 当前标准问题 | 1. **验收不足**：当前模型和 Oracle 未校验冻结 `save-validation.ts:112` 严格等式 `confirmed.quota.day === businessDay(confirmed.cursor)`、`save-validation.ts:151-167` 的 `nextSeq/lastTerminalSeq` 精确关系及 `request` 锁定字段不可变，且缺少 `STAGED` `COMPLETED`-only 跨午夜（D → D+1/D+2）恢复验证；<br>2. **过度约束**：原 `invariants.ts:381`（“同档 `usedByDay` 从非空变空即违例”）直接与冻结 `engine/world.ts:60-67`（跨 2 日且无活跃请求时合法裁剪全部旧日）冲突；`:380` 亦未考虑 `save-retention.ts:51-58` 已关闭报告保留策略。 |
| 风险 | 不修过度约束会导致引入冻结合法日裁剪后出现**假红**；不补严格等式与 `COMPLETED`-only 跨午夜会放过配额提前消费或未确认改写 `quotaDay` 的缺陷。 |
| 修订建议 | 1. 严格断言：`confirmed.quota.day === businessDay(confirmed.cursor, 480)`，且未确认推进不得提前改写 `confirmed.quota.day`；<br>2. 直接采用冻结 `save-validation.ts:554-599` 的精确邻接配额裁剪规则：`retainedQuotaDays(after) = {day, day-1} ∪ (activeRequest ∈ {CREATED,SHOWING,COMPLETED} ? {activeRequest.quotaDay} : ∅)`；仅当 `retained` 内的日期键消失、或留存日期内已存在配额组消失、或非 `COMPLETED→REWARDED` 确认步发生额度增量时判违例；**移除 `invariants.ts:381` “不得变空”的一刀切规则**；<br>3. 同步纳入 `save-validation.ts:151-167, 626-660` 广告序列与请求锁不变量（活跃时 `req.seq === lastTerminalSeq+1 && nextSeq === req.seq+1`；终态/无请求时 `nextSeq === lastTerminalSeq+1`；同 `id` 请求 `createdAt/expiresAt/target/quotaDay` 不可变）；<br>4. 明确标注完整经济计算与 BAIT/RESET/EXTENSION 真实数值仍属 `MODEL_PARTIAL` / R5-B，不扩大本轮范围。 |
| 合法前置 | `STAGED` 模式，UTC+8 业务日 D 临近午夜（如 `23:59:50`），`SPEED` 当日已用 1 次。 |
| 输入及事件序列 | (A) 业务日 D 发起 `SPEED` → `AD_COMPLETED OK`（仍在日 D）→ `HIDE`/`SHOW` 或推进跨至 D+2（无新发起）→ 恢复执行 `AD_REWARDED OK`；(B) 业务日 D 无活跃请求、推进至 D+2 → 校验日 D 配额被合法整日裁剪使 `usedByDay` 变空；(C) 业务日 D `AD_REWARDED` `IO_FAIL` → 校验 `usedByDay[D]` 不增。 |
| 预期观察 | (A) 跨至 D+2 时因存在活跃 `COMPLETED` 请求，日 D 键**保留不被裁剪**，`AD_REWARDED OK` 后 `usedByDay[D].SPEED` 恰增至 2、`quota.day === D+2`；(B) 日 D 合法裁剪后 `usedByDay` 为 `{}` 且 Oracle **0 违例**；(C) `IO_FAIL` 后配额零消费。 |
| 目标负控制 | (1) `quota.day` 滞后于 `businessDay(confirmed.cursor)`；(2) 跨至 D+1 时错误裁剪前日 D 或活跃发起日；(3) `AD_COMPLETED` 步提前消费配额；(4) 同档非日滚步骤清空当日 `usedByDay` → 独立 Oracle 必检出。 |
| 相邻合法对照 | 日 D 推至 D+1 保留 `{D, D+1}`；推至 D+2（无活跃 D 请求）合法裁剪 D；GOLD 领取只翻 `report.adClaimed` 不触碰 `usedByDay`。 |
| 适用阶段 | S1（修订 Oracle 规则）→ S3（实现与验证）→ S4（联合回归） |
| 边界 | 最小冻结资格与邻接裁剪为本轮模型必验；完整经济与其余配额组为 R5-B 运行时必验。 |

---

### ACR-012（P1 · 验收不足 · M4）
| 字段 | 内容 |
|---|---|
| ID | `ACR-012` |
| 级别建议 | P1 |
| 类型 | 验收不足 / 假绿风险 |
| 对应原缺陷 | `RV3-P2-04` |
| 对应机制 | M4 |
| 依据 | `737c4eb8:model/src/negative-controls.ts:36-56, 533-572`；`737c4eb8:model/src/rv6-cp4-verify.ts` (`POS-T17-T18-CLEAN`) |
| 当前标准问题 | 现有正向测试存在多处适用前提未命中（空洞通过，如 `POS-T17-T18-CLEAN` 仅测空初态、`T04` 测无 `AHEAD` 场景、`T05`/`T12` `every` 允许空数组），且 `runMutations`（`negative-controls.ts:43-52`）把“任意场景断言报错或任意 INV 失败”统统算作负控制成功。 |
| 风险 | 既无法证明不变量代码被真正触发，也无法证明是独立 Oracle（而非脆弱的场景终态断言）检出了目标缺陷；更可能通过扩大拒绝使不变量永远不被命中而“全绿”。 |
| 修订建议 | 建立三条可机审的非空与目标检出硬门禁：<br>1. **正向非空门禁（全 18 条 `INV-T01..T18`）**：每条 INV 必须绑定至少 1 条可达轨迹，并输出统计 **`applicableHits >= 1`**（明确记录该 INV 的前提谓词在轨迹中真实命中的步骤号与次数，例如 T04 必命中 `PF && cursor > L(m)`、T05/T12 必命中 `claims.length >= 1`、T17 必命中 `exec !== undefined && taskOrder.length >= 1`、T18 必命中 `pendingTx !== undefined` 及确认跃迁），同时全轨迹逐步 Oracle 0 违例；<br>2. **目标负控制精确归因**：每个 Mutation 与 Violation Probe 必须显式声明 `expectedInv`（及 `expectedDetailPattern`）；结果必须分栏报告 **`oracleTargetDetected`**（目标 INV 命中）与 **`scenarioDetected`**；**仅当 `oracleTargetDetected === true` 才算 Oracle 负控制通过**（若仅因其他无关 INV 或仅场景断言失败，不得记为目标检出）；<br>3. **拒绝三元组门禁**：每条拒绝用例必须同时断言 `(rejected === expectedCode, deepEqual(pre, post), subsequentLegalEventSucceeds)`，防止靠过度拒绝换取零违例。 |
| 合法前置 | 全部 18 条 `INV-T01..T18` 各自真实可达的前置状态。 |
| 输入及事件序列 | 运行全套正向触发套件 + 原 15 Mutation + 新增 M1–M4 目标 Mutation/Probe + 相邻合法对照套件。 |
| 预期观察 | 18/18 INV `applicableHits >= 1` 且 0 违例；100% 负控制 `oracleTargetDetected === true` 且命中声明的 `expectedInv`；100% 拒绝用例满足三元组。 |
| 目标负控制 | 构造“禁用目标 INV 检查函数但保留场景断言”或“用空初态替代活跃状态跑正向”的元校验 → 门禁脚本必须明确判定 FAIL。 |
| 相邻合法对照 | 同一前置下不注入 mutation 的合法序列全步 0 违例且正向完成目标业务结果。 |
| 适用阶段 | S1（定义门禁与 18 条适用谓词）→ S4（全量验收） |
| 边界 | 本轮设计级模型验证器必验。 |

---

### ACR-013（P1 · 验收不足 · M4 最高优先级 §5.4 联合覆盖）
| 字段 | 内容 |
|---|---|
| ID | `ACR-013` |
| 级别建议 | P1 |
| 类型 | 验收不足 / 假绿风险 |
| 对应原缺陷 | `RV3-P2-01`（关联 `R4-G07`） |
| 对应机制 | M4 |
| 依据 | `737c4eb8:TASK-F07-R4.md §5.4`；`737c4eb8:model/src/rv6-enumerate.ts:25-34, 91-268`；`737c4eb8:model/src/enumerator.ts:55-120`；`dedup-proof.ts` |
| 当前标准问题 | 实查 `rv6-enumerate.ts` 暴露 7 处覆盖统计失真，RR4 已点出其中大部分，但仍需固化为**不可绕过的结构化覆盖验收协议**：<br>1. `rv6-enumerate.ts:139` 硬编码 `'formal'` 端口，扩展枚举完全未跑 `'custom'` 端口；<br>2. `eventCounts`/`ioOutcomes`/`txOutcomes`/`recover` 混计被拒绝尝试与无变化尝试；<br>3. `txFourOutcomes` 仅判 `some(x > 0)`，漏检绝大多数事务的四结果；<br>4. `clockRollback` 仅查 `TICK` 和 `RECEIPT` 事件键存在，未测实际数值边界；<br>5. 深度 6 样本来自无微步骤旧域（`external===steps===6`），而扩展域 `maxExternal=4, deepSamples=0`；<br>6. `dfsDeep`（`:209-236`）未调用 `checkInvariants`；<br>7. `build()`（`:25-34`）不校验种子构建过程零拒绝与目标种子谓词；且 M1–M3 新增状态字段后 `stateKey` 与 `dedup-proof` 必须重证。 |
| 风险 | 下一轮可能通过微调预算或构造孤立浅层种子继续输出“50 万次 / 0 违例 / flags 全 true”的虚假覆盖报告，再次掩盖跨模块联合交错缺陷。 |
| 修订建议 | 制定 **§5.4 可证明分域 + 联合交错硬性覆盖合同（不要求盲目全笛卡尔积）**：<br>1. **四栏精确计数**：所有事件、IO、恢复、深度统计强制分列 `attempted` / `rejected` / `noop` / `effectiveTransition`，**仅 `effectiveTransition` 计入达标**；<br>2. **二维事务结果覆盖矩阵**：对核心事务族（`ONLINE_ADVANCE`, `OFFLINE_CREATE`, `LOCK`, `OFFLINE_ADVANCE`, `WORLD_TAIL`, `FINAL`, `AD_COMPLETED`, `AD_REWARDED`, `MIGRATE`）均在真实 `STAGED` 在途前置下要求 4 种结果（`OK`, `IO_FAIL`, `UNCERTAIN_APPLIED`, `UNCERTAIN_NOT_APPLIED`）的 `effectiveTransition >= 1`，且 `RECOVER(VALID)`、`RECOVER(NONE)` 在真实 `FROZEN` 前置下均 `>= 1`；<br>3. **数值边界真实命中计数**：分别统计 `H-w ∈ {tol-1, tol, tol+1}`、`w ∈ {H-1, H, H+1}`、单调重置 `m < anchor.m`、`expiresAt + {-1, 0, +1}`、跨业务日、非法/非安全整数的真实有效命中；<br>4. **含微步骤的深度联合样本（双端口）**：`formal` 与 `custom` 双端口**均**须产出满足 `external >= 6`、`flipSeq` 含真实 `H→S→H→S` 4 次可见性翻转、`nonFlipExternal >= 2`、且**同轨迹真实包含内部微步骤**（`steps > external`，至少覆盖 `DEQUEUE_*` + `RESTORE_STEP` + `TX_IO`/`FINAL_IO` + `RECEIPT`）的样本轨迹，并额外设置**受控联合交错域**覆盖 `STAGED` 提交窗 × `HIDE/SHOW` × `RECEIPT` × `RECOVER`/`CRASH` × `DELETE`/`NEWGEN`；<br>5. **全路径逐步 Oracle**：包括 BFS、定向 DFS、种子构建 `build()`（附加种子零拒绝与前置谓词断言）在内的**每一步**均必须执行独立 Oracle，发现违例立即记录最小反例；<br>6. **去重/剪枝同步重证**：将 M1–M3 新增全部状态读点纳入 `stateKey` 并更新 `dedup-proof`；若任何必验桶计数为 0 或预算耗尽导致必验组合未达，脚本退出码与报告状态必须强制标 **`MODEL_BLOCKED`**，严禁宣称 `READY`。 |
| 合法前置 | 经零拒绝+前置谓词校验的可达种子集合（覆盖 `formal`/`custom` 对齐、合法偏移、未证明自定义、`AD-SHOWING`、`AD-COMPLETED`、`OFFLINE-LOCKED`、`FINAL-PENDING`、`TAIL-PENDING`、`MIGRATE-IN-FLIGHT`、`FROZEN`）。 |
| 输入及事件序列 | 运行分域枚举 + 联合交错枚举 + 双端口定向深度探索。 |
| 预期观察 | 全部必验覆盖桶 `effectiveTransition >= 1`；双端口均有含真实微步骤的深度 ≥6（4 翻转 + ≥2 其他外部）样本；DFS 与 BFS 均 0 Oracle 违例；`nodeLimitHit` 如实披露为“有界探索、非全空间完备证明”。 |
| 目标负控制 | 注入一个只在“第 2 次 HIDE/SHOW 交错 + `STAGED` 提交窗”才触发的缺陷（如陈旧 `AD_REWARDED` 发布 `RUNNING`）→ 联合交错域必须在逐步 Oracle 中真实检出并输出最小反例轨迹。 |
| 相邻合法对照 | 修复后同一联合交错域 0 违例且全覆盖桶达标。 |
| 适用阶段 | S1（冻结覆盖矩阵与检验脚本规范）→ S4（最终执行与证据归档） |
| 边界 | 设计级模型覆盖门禁（原 `TASK-F07-R4.md §5.4` 硬要求）；允许可证明分域，不要求全空间笛卡尔积。 |

---

### ACR-014（P2 · 过度约束清理 · M1/M3/M4）
| 字段 | 内容 |
|---|---|
| ID | `ACR-014` |
| 级别建议 | P2 |
| 类型 | 过度约束 |
| 对应原缺陷 | `RV4-P2-02`, `RV3-P2-01`, `RV3-P2-02`, `RV5-P1-01` |
| 对应机制 | M1 / M3 / M4 |
| 依据 | `5d380120:engine/world.ts:59-69`、`save-retention.ts:51-58`、`application.ts:975-993, 1276-1294, 1360-1364`；`5625bf47:TASK-A2-REVIEW-REWORK.md`（方案 A 负责人决策）；`737c4eb8:TASK-F07-R4.md §2, §5.4` |
| 当前标准问题 | 若不显式划清过度约束红线，下一轮极易在 6 处出现过度要求：同档 `usedByDay`/`reports` 不可变空；在途 `pendingTx` 期间拒收合法同步通知/回调登记；要求无分域全笛卡尔积或禁用等价 `AUTO` 探索；将完整经济/真实三槽/SDK/真机塞入设计模型；扩大已接受的特殊跨重启限制；把不可追溯治愈的历史缺口（G01/G08 历史）设为新模型永久死锁。 |
| 风险 | 造成合法冻结行为误红、过度拒绝型假绿、或无依据扩大本轮设计级模型范围导致无限返工。 |
| 修订建议 | 在下一轮验收标准中明文写入 **6 条非目标/不阻断边界**（完整 A–F 分类见第 8 节）。 |
| 合法前置 | 见第 8 节各项对应合法冻结场景。 |
| 输入及事件序列 | (1) 跨 2 业务日合法裁剪旧日 `usedByDay`；(2) `pendingTx` 在途到达同步 `HIDE`/`SHOW`/`RECEIPT`；(3) 冷启动 `CRASH` 触发已接受的特殊跨重启路径。 |
| 预期观察 | 上述 3 类合法/已接受行为均不被错误拒收或误报违例。 |
| 目标负控制 | 仅对非法裁剪保留日、非法覆盖在途 `pendingTx`、同进程误用冷启动合成报违例。 |
| 相邻合法对照 | 严格区分同进程 `RECOVERY_TAIL`（必保）与已接受的跨重启冷启动合成（明确标注 `ACCEPTED_LIMITATION`）。 |
| 适用阶段 | S1（写入验收契约边界条款）→ S2–S4 全程遵守 |
| 边界 | 明确区分 B 类模型必验 vs C 类等价抽象 vs D/E 类未来运行时/超范围。 |

---

### ACR-015（P2 · 阶段门禁与证据口径 · S1～S4 / M4）
| 字段 | 内容 |
|---|---|
| ID | `ACR-015` |
| 级别建议 | P2 |
| 类型 | 不可判定 / 证据缺口 |
| 对应原缺陷 | `RV5-P2-01`（关联 `R4-G09`, `R4-G10`） |
| 对应机制 | M4 / S1～S4 |
| 依据 | `5625bf47:TASK-A2-REVIEW-REWORK.md`（RR0 补证 `6e704a1`、RR3-02、RR4）；`737c4eb8:OPEN_DECISIONS_AND_LIMITS.md:18, 25` |
| 当前标准问题 | 1. S1 缺少防 S2–S4 悄悄放宽断言的锁机制；<br>2. S2→S3 缺少 `ONLINE_ADVANCE` 与 `restore` 顺序骨架接口检查点；<br>3. S4 缺少文档-模型-Oracle 双向机械核对与统一文件计数/源码身份口径（消除 `53 vs 66/67` 与无路径裸 hash/CRLF 歧义）。 |
| 风险 | 再次出现文档宣称 `EVIDENCE_BLOCKED` 而代码直接 `continue`、证据摘要路径/行数对不上、或检查点后移导致前期轨迹失效。 |
| 修订建议 | 1. S1 交付冻结版验收规格清单与 `737c4eb8` RED 基线日志，后续改动须显式列变更表由主控审查；<br>2. S4 证据清单强制包含：(a) `diff` 文件计数明确标明精确双端点（如 `f3225d2..CANDIDATE` 与 `737c4eb..CANDIDATE` 分别计数）；(b) `source-identity.txt` 每行含 `完整仓库路径 + 原始字节 Git blob SHA1 + 换行口径(CRLF/LF) + 可选 LF 规范化摘要`；(c) 文档一致性逐条核对表（核查 `R5_B_DESIGN_BASELINE`、`STATE_TRANSITION_SPEC`、`LIFECYCLE_TRANSITION_DESIGN`、`TIME_COORDINATE_PROOF`、`OPEN_DECISIONS_AND_LIMITS`、`INVARIANT_VERIFICATION_MATRIX` 与 `invariants.ts`/`r4-model.ts` 零自相矛盾）；(d) 逐事件 `recs` 轨迹真实写入所有场景 JSON 证据（修复 `rv6-verify.ts:55-62` 定义了 `recs` 字段但未填充的问题）。 |
| 合法前置 | S4 最终候选冻结快照。 |
| 输入及事件序列 | 运行最终一键复现脚本生成全量日志、逐事件轨迹 JSON、覆盖报告、`source-identity.txt` 与 `SHA256SUMS.txt`（不含自身摘要）。 |
| 预期观察 | 全部文本证据 SHA256 与原始字节 Git blob 一一可独立复算；所有场景 JSON 含完整逐事件 `recs`；文档条款与模型代码零冲突。 |
| 目标负控制 | 任意删去一个 `recs` 数组、漏列路径、或保留一条与代码相悖的文档条款 → S4 核对门禁直接阻断送审。 |
| 相邻合法对照 | 历史旧证据目录与历史报告保持原字节零修改。 |
| 适用阶段 | S1（锁定规则）→ S4（最终门禁校验） |
| 边界 | 本轮设计交付与证据归档门禁（`R4-G09`/`R4-G10`）。 |

---

### ACR-016（P2 · 补证与回归护栏 · M2/M4）
| 字段 | 内容 |
|---|---|
| ID | `ACR-016` |
| 级别建议 | P2 |
| 类型 | 验收不足 |
| 对应原缺陷 | `RV2-P2-01`（`EVIDENCE_PENDING`）、`RV4-P2-01`（`CLOSED_SCOPED_MODEL`） |
| 对应机制 | M2 / M4 |
| 依据 | `5d380120:application.ts:645-675, 1360-1370, 1675-1735`、`r4-time-evidence.test.ts:207-210, 270-294`；`737c4eb8:model/src/r4-model.ts:1198-1263` |
| 当前标准问题 | 1. 对待补证项 `RV2-P2-01`，RR4 提出需“合法可达历史+确认删除/新档与同档世代对照”，但未明确禁止手工拼接非法夹具及需要验证的全部旧档残留字段集合；<br>2. 对已关闭项 `RV4-P2-01`，缺少在 M1/M2 统一队列与 `STAGED` 事务整改后防止退化的最小回归护栏。 |
| 风险 | `RV2-P2-01` 可能继续以手工夹具补证无法闭环；`RV4-P2-01` 可能在重构 `DEQUEUE_SHOW` 与 `STAGED` 确认时意外退化。 |
| 修订建议 | 1. **`RV2-P2-01` 补证闭环（不预设重写 NEWGEN 清理实现）**：从 `seedPF` 合法可达事件流完整积累 `reports`、`usedByDay`、`advanceLedger`、`basisLedger`、`notifications`、`claims`、`diag`、`txLog`、已终态广告、`lastCompletedShowVersion`、`migrateRequested` → 执行受控确认删除（含 `READY` 态删档及 `DELETE` 撞在途 `pendingTx` 拒绝对照）→ `NEWGEN` 确认 → 验证全部 12 项历史/内存状态清零、新 `epoch` 独立、旧档延迟 `RECEIPT`/`LAUNCH`/`WATCHDOG`/`TX_IO` 全拒零写入 → 再配相邻对照：同档 `CRASH`（时钟世代变化）保留 `reports`/`usedByDay`/`nextObjectSeq`/`nextSeq`/`lastTerminalSeq`；<br>2. **`RV4-P2-01` 回归保护（维持已关闭，不重开）**：保留原 `POS-RETRY-CLOCK-01`，并在 `STAGED` 模式下加验：(a) 时钟失败零物理写入；(b) 纠正后重复 `SHOW` 恢复恰一份合法报告；(c) 恢复完成后多余重复 `SHOW` 幂等、零额外报告、零额外推进。 |
| 合法前置 | (A) `seedPF` 经真实事件积累完整历史状态；(B) `STAGED` 模式 `HIDE` 建档后 `SHOW` 遇时钟回拨。 |
| 输入及事件序列 | (A) 完整历史积累 → `DELETE` 确认 → `NEWGEN` 确认 → 投递旧档延迟异步事件 → 新档正常开展业务；对照同档 `CRASH` 后恢复；(B) `HIDE` → `DEQUEUE_HIDE OK` → `SHOW1(回拨)` → `DEQUEUE_SHOW1`（`CLOCK_ERROR`）→ `SHOW2(纠正)` → `DEQUEUE_SHOW2` 完成恢复 → `SHOW3(重复)` → `DEQUEUE_SHOW3`。 |
| 预期观察 | (A) 新档全量隔离零污染，同档 `CRASH` 不丢 `reports`/`usedByDay`/序列；(B) 仅产生 1 份合法报告，时钟失败零写入，`SHOW3` 幂等。 |
| 目标负控制 | 注入 `NEWGEN` 保留任意一项旧账本/报告/配额（`MUT-13` 扩展），或 `CRASH` 清空 `usedByDay`（`MUT-15`），或重复 `SHOW` 合并吞掉纠正后重试 → 目标负控制必检出。 |
| 相邻合法对照 | 未 `DELETE` 时直接 `NEWGEN` 返回 `NOT_DELETED` 且零写入；合法 `DELETE → NEWGEN` 新建首条广告 `REWARDED`。 |
| 适用阶段 | S2（护栏回归）→ S4（完整补证交付） |
| 边界 | 模型必验（设计级隔离与重试语义）；真实两阶段 `deleteEvidence`/token 哈希校验归 R5-B。 |

---

## 8. 过度约束专项分析（A–F 六分类）

按要求将本轮涉及的所有关键要求归类为 **A–F** 六类，明确划出“禁止放宽的硬门禁”与“禁止误扩大的过度约束”：

| 类别 | 定义 | 具体条目清单 |
|---|---|---|
| **A. 冻结契约强制要求** | 来自 `5d380120` / `03c64fc6` 源码、公共契约与 `FINAL_DESIGN_SPEC`，不可更改 | 1. 公共接口/错误码/`AdProvider`/`SaveEnvelope`/三槽协议/原测试断言零修改；<br>2. 两档时钟门禁：`hideTask`/在线 `H-w<=tol`，`restoreForeground`/删档/恢复 `w>=H`（`CLOCK-R01`）；<br>3. `offline.target` 一次性锁定、`settledUntil<=min(target,deadline)`、`cursor` 可越 `deadline`、`lostMs=max(0,cursor-deadline)`、`LOCK` 更新 `highWater`/`lastWall` 且 `lastWall<=highWater`；<br>4. `ads.quotaDay === businessDay(cursorMs)`（UTC+8）、`retainedQuotaDays` 合法日边界裁剪（`world.ts:60-67`、`save-validation.ts:554-599`）、`AD_COMPLETED`→`AD_REWARDED` 双物理提交、序列 `nextSeq`/`lastTerminalSeq` 邻接不变量；<br>5. 同步 `onHide`/`onShow`/`registerAdResult` 允许在写盘期间到达；已登记回调不可事后重判；`report.sessionId !== offline?.id`；<br>6. 合法 `A–H` 恢复分类与负责人已接受的特殊跨重启限制精确范围（不扩大、不改 `SaveEnvelope`）。 |
| **B. 本轮设计级模型必验** | F07-R4 参考模型与独立 Oracle 必须可执行证明的内容 | 1. `confirmed`/`persisted`/`pendingTx` 三层物理事务分离（含 `ONLINE_ADVANCE`）与 4 种 IO 结果、`RECOVER(VALID/NONE)` 语义；<br>2. 单一 FIFO 执行者互斥、实例级 `txId`、强制来源凭证（`epoch/processInstance/requestId/pendingLaunch`）、统一 `publishRunning`；<br>3. 全建档两档门禁、7 观察入口广告失证与隔离重建、冻结恢复顺序与 `away` 存活窗口、`direct`/`provider` 入口规范、`expiresAt±1`/等号；<br>4. 无自证漏洞的独立逐步 Oracle（`INV-T01..T18` 非空前提 `applicableHits>=1` + 目标负控制 + 拒绝三元组 + 截断 `EVIDENCE_BLOCKED`）；<br>5. §5.4 双端口可证明分域+联合交错（含微步骤的深度 6+ 样本、二维 `(txKind, outcome)` 矩阵、有效/拒绝分列统计、更新后 `dedup-proof`）；<br>6. 原 19 项（18 OPEN + 1 已关闭回归）、12 REV、MR2/MR3 及全部既有有效验证资产回归。 |
| **C. 可证明的等价抽象** | 允许在设计级模型中采用的抽象，不得过度要求实现细节 | 1. **物理存储抽象**：用 `confirmed`/`persisted`/`pendingTx` 三状态 + 4 种 IO 结果等价抽象三槽原子提交，无需在模型中模拟三槽文件 JSON/哈希/rename；<br>2. **经济摘要抽象**：用 UTC+8 `quotaDay`、`SPEED` 发起日计数、`GOLD` 报告 `adClaimed` 一次性键、`adRewardGold` 占位值抽象经济规则；<br>3. **`AUTO` 快捷执行器**：若保留，经双模拟投影证明与 `STAGED` 全 `OK` 等价即可作辅助探索（但严禁计入故障/交错覆盖）；<br>4. **§5.4 分域探索**：允许按可达窗口做可证明的子域分解 + 受控联合交错域，**不要求**无意义全空间笛卡尔积穷举；<br>5. **双入口模型抽象**：`direct`/`provider` 可共用核心状态转换，仅需在入口适配层显式区分并验证两者的调度/事件时序差异；<br>6. **删档挑战抽象**：模型只需表达“确认删除后才允许 `NEWGEN`”及 `READY`/`FROZEN` 边界，无需实现真实 `evidenceHash`/加密 token。 |
| **D. R5-B 生产运行时必验** | 必须留到未来获授权的 R5-B 真实代码与测试阶段验证，本轮保持 `NOT_RUN` | 1. 真实三槽 `SaveRepository` 原子写盘、崩溃盘恢复、`SAVE_UNCERTAIN`/`CONFLICT`/`CORRUPT_MARKER` 物理故障注入；<br>2. 真实 `GameApplication` + `SerialQueue` + `FakeLifecycle` + `FakeAdProvider` 的 `GATE-ORIGINAL 11`、`GATE-A1 8`、`GATE-A2 3`、`GATE-REG140`、`verify:be009 246/246` 与 `r4-time-evidence.test.ts` 全绿；<br>3. 真实完整经济公式、BAIT/RESET/EXTENSION 配额组与真实 `offlineGold` 数值核算；<br>4. 真实 `trimSaveHistory`/`trimLedger`/`archiveProtected` 与 `migrateConfiguration` 数据迁移。 |
| **E. 超出当前授权范围** | 本轮与 R5-B 初期均严禁纳入或扩大 | 1. 生产源码（含 `application.ts`/`ad-time.ts`）、公共契约、配置、原测试的任何修改；<br>2. 真实微信小游戏 SDK、真机文件系统、Android/iOS 真机、24h 性能/内存压测、`ISS-005`、可靠存储锁、`IF-012`、FE-004、正式发行隔离；<br>3. 试图通过修改 `SaveEnvelope` 持久化 `tail`/`diag`/`advanceLedger` 来消除已接受的特殊跨重启风险；<br>4. 试图在下一轮整改中伪造/补齐历史已定案的治理缺口（G01 历史授权时序、G08 历史 ZIP/1242 撤回）。 |
| **F. 需要负责人裁决（`OWNER_DECISION_REQUIRED`）** | 发现的潜在冻结冲突或未决设计口径，不得由模型/设计者自行拍板 | 1. **`ad-time.ts:150` `suspended` 保留 vs 清理**：冻结源码在 `basis === undefined` 且 `project` 失败时保留 `this.suspended = source`，而新设计 `PF-1b` 为杜绝失证复活要求清空 `suspended`。若 S3 核验发现两者在任何冻结测试中冲突，需负责人裁决；<br>2. **`OBS-03` 迁移队列非对称**：直接 `MIGRATE` 遇排队 `SHOW` 拒绝 vs 恢复内嵌 `MIGRATE` 允许带排队 `SHOW` 迁移，是否维持现状或收紧需负责人确认；<br>3. **`application.ts:1512` `!foreground` 时 `upgradeSaveConfiguration` 行为**：冻结源码在 `FINAL` 后若已 `!foreground`，`concludeAdsOnRecovery` 早退但 `upgradeSaveConfiguration` 未检查 `!foreground`，设计模型将其改为 `DEFER` 是否视为允许的 R5-B 行为修正，需主控/负责人确认；<br>4. **历史 `G01`/`G08` 缺口在最终送审时的放行口径**：明确以“本轮新增交付 100% 满足 + 历史缺口显式留档不追溯治愈”作为 `G01`/`G08` 复审条件（避免死锁）。 |

---

## 9. G01～G10 门禁覆盖评估

| Gate | RR4 当前状态 | 结合 ACR-001～016 后的充分性评估与必补条款 |
|---|---|---|
| **R4-G01 基线权限** | `PARTIAL`（历史缺口保留） | 充分性满足，须明确下一轮仅验收本轮授权/身份/接手/白名单/受保护路径零 diff，历史缺口留档不构成无解死锁（`ACR-014`）。 |
| **R4-G02 缺陷追踪** | `REWORK_REQUIRED` | 需补充全部 19 项（18 OPEN + `RV4-P2-01` 回归保护 + `RV2-P2-01` 可达历史补证）与原 12 REV、MR2/MR3 的一一映射，禁止手工非法夹具（`ACR-016`）。 |
| **R4-G03 契约** | `DESIGN_BLOCKED` | 必须补齐 4 处与冻结源码直接挂钩的验收点：`hideTask` vs `restoreForeground` 两档阈值（`ACR-006`）、`LOCK`/`FINAL` 的 `lastWall`（`ACR-001`）、`FINAL→CONCLUDE→MIGRATE→RUNNING→RESUME` 顺序（`ACR-008`）、`retainedQuotaDays` 合法日裁剪（`ACR-011`），以及 `F` 类 3 处待确认点。 |
| **R4-G04 状态/坐标** | `REWORK_REQUIRED` | 需通过 `ACR-001`～`ACR-008` 补齐三层事务状态、异步实例凭证、7 入口失证封口与统一 `publishRunning` 规格。 |
| **R4-G05 模型** | `REWORK_REQUIRED` | 必须要求 `STAGED` 为权威事务语义、补 `ONLINE_ADVANCE`、验证 `AUTO` 投影等价且与覆盖统计隔离，并在所有场景 JSON 中保存真实逐事件 `recs`（`ACR-002`, `ACR-015`）。 |
| **R4-G06 不变量/负控制** | `REWORK_REQUIRED` | **当前最大缺口所在**：必须先修 `invariants.ts` 的 5 处 Oracle 漏洞（`ACR-009`）、补报告覆盖与截断 `EVIDENCE_BLOCKED`（`ACR-010`）、去 `usedByDay` 过度约束（`ACR-011`），并实行 `applicableHits >= 1` + `oracleTargetDetected` + 拒绝三元组（`ACR-012`）。 |
| **R4-G07 组合覆盖** | `MODEL_BLOCKED` | 必须按 `ACR-013` 补齐双端口（`formal`+`custom`）、四栏计数、二维 `(txKind, outcome)` 矩阵、含微步骤深度 6+ 样本、DFS 逐步 Oracle、种子零拒绝及同步更新 `dedup-proof`。 |
| **R4-G08 历史/回归计划** | `PARTIAL`（历史缺口保留） | 充分性基本满足；须显式确保原 15 MUT / 34 probe / 16 pos / boundary / dedup / CP0–CP4 有效断言零削减，且严格区分历史、模型与未来 R5-B（`NOT_RUN`）。 |
| **R4-G09 文档与风险** | `DESIGN_BLOCKED` | 需在 S4 增加文档-模型-Oracle 双向机械核对表，彻底消除 `OPEN_DECISIONS` 截断口径、恢复顺序、`basis=null`、`AUTO` 定位四处自相矛盾（`ACR-015`）。 |
| **R4-G10 远端交付** | `PARTIAL` | 须在 S4 强制双端点文件计数、带完整仓库路径与 CRLF/LF 口径的 `source-identity.txt`、完整逐文件 `SHA256SUMS.txt`（`ACR-015`）。 |

---

## 10. 原任务书 §5.4 组合覆盖要求评估

对照 `737c4eb8:reports/backend/BE-010-R5/TASK-F07-R4.md §5.4` 的硬性验收下限，逐项核验当前 RR4 拟定标准与缺口：

| §5.4 硬性要求 | RR4 标准覆盖情况 | 评估与可判定修订要求（`ACR-013`） |
|---|---|---|
| 可达种子（对齐/偏移/未证明自定义/在途 offline/活动广告/恢复/迁移窗口） | 方向已提，但未规范种子合法性核验与 `custom` 端口 | 强制 `build()` 逐步零拒绝+零违例+目标前置谓词断言；必须包含 `formal` 与 `custom` 两类端口种子。 |
| 深度 ≥6 外部事件（含 ≥4 次真实 `HIDE`/`SHOW` 翻转 + ≥2 其他外部事件）且含关键内部微步骤 | 已指出当前样本缺微步骤、扩展域 `maxExternal=4` | **严禁**“深度样本来自旧无微步骤域、故障样本来自浅层域”的拼凑；必须产出**同轨迹内** `external >= 6`、`H→S→H→S` 4 翻转、`nonFlipExternal >= 2` 且 `steps > external`（真实含 `DEQUEUE_*` + `RESTORE_STEP` + `TX_IO`/`FINAL_IO` + `RECEIPT`）的双端口样本。 |
| 关键时间边界（`0/1/100/300/3000/59999/60000/60001/65000ms`、`tol±1`/等号、`H±1`/等号、非法值、单调重置、跨业务日/GOLD） | 已提时钟边界，但缺少与事件名脱钩的数值命中指标 | 禁止用“发过 `TICK` 和 `RECEIPT`”判 `clockRollback=true`；必须记录每个数值边界的真实有效命中次数 `>= 1`。 |
| 四种事务结果、`RECOVER(VALID/NONE)`、`CRASH`、`DELETE`/`NEWGEN` | 已指出仅覆盖 3 种 `txKind` | 必须展开为 **9 核心事务 × 4 结果 = 36 格二维覆盖矩阵**，每格在真实 `STAGED` 在途前置下 `effectiveTransition >= 1`；`RECOVER(VALID/NONE)` 在真实 `FROZEN` 前置下均 `>= 1`。 |
| `direct`/`provider` 双入口语义等价 | 仅在 M3 提及，未纳入 M4 覆盖检查 | 模型层可共享转换，但必须分别验证 `direct` 与 `provider` 入口适配规范（尤其 `FINAL` 屏障第二次 `HIDE` 与 `provider` 经 `tick` 推进时序）。 |
| 去重/剪枝依据、统计拆解与有界披露 | 已要求分开统计拒绝/无变化/有效、检验去重 | 必须拆四栏计数；M1–M3 新增全部读点同步更新 `stateKey` 与 `dedup-proof`；DFS 全步调用 Oracle；任何必验桶为 0 强制 `MODEL_BLOCKED`。 |
| 不要求无意义全笛卡尔积 | 已明确允许分域+联合交错 | **确认保持**：以“可证明子域 + 受控联合交错域”满足 §5.4，不通过盲目扩大节点预算冒充覆盖。 |

---

## 11. 必须保留的已有修复及验证资产

下一轮整改与验收**不得删减、不得降低断言、不得回退**以下已有效资产：

1. **已验证有效的设计机制方向**：
   - `offline.target` 一次性锁定与不可变（`MR2-P1-01`、`CP2-TARGET-*` 同入口样本绑定方向）；
   - 独立对象身份序列 `nextObjectSeq` 与 `sessionId → reportId` 派生（`MR2-P1-03`）；
   - `A–H` 恢复责任分类框架与负责人已接受的特殊跨重启限制边界（`BE-010-F07-R4-OWNER-DECISION-02`）；
   - 重复 `SHOW` 入队与时钟纠正后重试出口（**已关闭项 `RV4-P2-01` / `POS-RETRY-CLOCK-01`**，仅增补回归护栏）；
   - `away` 存活不再要求 `!visible` 导致的 `FINAL` 前回调端点修复（`CP2-AWAY--1/0/+1`）；
   - `NEWGEN` 既有清理清单方向（`RV2-P2-01` 待补证，不预设重写）；
   - 业务日 UTC+8 滚动、SPEED 发起日归属与 GOLD `reportId` 一次性键方向（`CP3-DAYROLL-*`、`CP3-FROZEN-INEQ`）；
   - `CONTRACT_TRACEABILITY` 已纠正的 `settledUntil<=min(target,deadline)` 不等式与 `R5_B_DESIGN_BASELINE` 唯一入口/历史优先序。
2. **必须保留的验证与历史资产**：
   - 原 `12 REV`（`REV-01..12`）、`16 INV`（`INV-T01..T16`）+ 新增 `INV-T17`/`T18`、原 `MR2/MR3` 全部发现；
   - 原 `15 mutations`（`MUT-01..15`）、`34 violation probes`、`16 positive cases`、`2 legal controls`、`boundary.ts`（30+ 边界）、`dedup-proof.ts`（14 对）及 CP0–CP4 已有效的定向场景；
   - 原历史证据与未来 R5-B 回归基线：`GATE-ORIGINAL 11`、`GATE-A1 8`、`GATE-A2 3`、`GATE-REG140`、`verify:be009 246/246`、原 Gemini R4 61/61、复跑 8/8、A1 4/4、A2 6/6；
   - 全部已登记历史保留项：`OBS-01`/`OBS-02`/`OBS-03`/`OBS-REW-01`、`MODEL_PARTIAL`、`NOT_RUN`、`G01`/`G08` 历史缺口。

---

## 12. 下一轮最小必要验收标准修订建议（可直接供主控吸收）

在向负责人申请下一轮整改执行授权前，建议 GPT-6.2 主控将以下 **8 条最小必要修订** 合并入最终验收标准（不新增多余开发范围）：

1. **先补独立 Oracle 5 处防假绿补丁（`ACR-009`）**：升级 `checkTransition(pre, ev, stepResult, cfg)`；删除 `INV-T14` 对 `cleanAtSubmit` 的信任；独立重算 `INV-T04`；将 `INV-T16`/`INV-T07` 冷启豁免限定为当次 `ev.k === 'CRASH'`；补 `INV-T01` 对 `PROVEN` 的 `createdAt<=cursor` 与 wall-only `AWAY_WALL` 核验；强制拒绝事件零写入检查。
2. **明确 M1 三层事务状态与全事务集合（`ACR-001`, `ACR-002`）**：要求可观察区分 `confirmed`/`persisted`/`pendingTx`；明文规定 `RECOVER(NONE)` 保持 `FROZEN`；纳入 `ONLINE_ADVANCE`（不再用 `MIGRATE` 冒充 `TICK` 失败）；补 `LOCK`/`FINAL` 的 `lastWall` 断言；为 `AUTO` 加上投影等价证明与覆盖隔离规则。
3. **划清 M2 同步到达 vs FIFO 互斥与异步三态凭证（`ACR-003`, `ACR-004`, `ACR-005`）**：允许同步 `HIDE`/`SHOW`/`RECEIPT` 在 `pendingTx` 在途到达入队，禁止 FIFO 出队/错 `txId` IO/`DELETE` 覆盖在途；强制 `(epoch, processInstance, requestId, pendingLaunch)` 来源凭证；统一 `publishRunning` 与恢复内嵌迁移门禁。
4. **拆分 M3 两档建档门禁并固化冻结屏障顺序（`ACR-006`, `ACR-007`, `ACR-008`）**：明文分开 `hideTask`（`H-w<=tol`）与 `restoreForeground`（`w>=H`）；枚举 7 观察入口失证；固化冻结 `FINAL→CONCLUDE→MIGRATE→RUNNING→RESUME` 顺序、`r4-time-evidence.test.ts` 真实 `E`/`F` 及 `direct`/`provider` 联动用例、以及“历史报告+普通失败 → F 类”对照。
5. **收口报告覆盖与合法配额裁剪（`ACR-010`, `ACR-011`）**：`tileOk=false` 与 `ONLINE`/`AD_MAPPING` 立即判违例；报告创建当步截断必报 `EVIDENCE_BLOCKED`（创建期验证后远期截断合法）；执行严格 `quota.day === businessDay(cursor)`、`retainedQuotaDays` 合法裁剪与 `save-validation.ts:151-167` 广告序列邻接不变量；**删除 `invariants.ts:381` 过度约束**。
6. **实行非空与目标检出机审合同（`ACR-012`）**：18 条 INV 全部 `applicableHits >= 1`；负控制以 `oracleTargetDetected === true` 判定；拒绝事件全验三元组。
7. **实行 §5.4 双端口结构化覆盖协议（`ACR-013`）**：`formal`+`custom` 双端口、四栏计数、9×4 二维 `(txKind, outcome)` 有效命中、含真实微步骤深度 6+ 样本、受控联合交错域、DFS 逐步 Oracle、同步 `dedup-proof`、必验桶为 0 强制 `MODEL_BLOCKED`。
8. **锁紧 S1–S4 阶段切换与交付口径（`ACR-014`, `ACR-015`, `ACR-016`）**：S1 先锁独立验收与 `737c4eb8` RED 基线；S2→S3 核验 `ONLINE_ADVANCE` 与 `restore` 顺序骨架；补 `RV2-P2-01` 可达历史补证与 `RV4-P2-01` 回归护栏；S4 强制逐事件 `recs`、双端点文件计数、带路径 `source-identity.txt` 与文档-模型双向核对表；同时明文排除 6 类过度约束。

---

## 13. 材料缺失、未执行事项及待负责人裁决事项

### 13.1 材料缺失
- **无关键材料缺失**。本轮所需的 10 个固定 Git 对象、`main` 治理材料、`5625bf47` 动态任务书、`737c4eb8` 候选文档/模型/证据、`5d380120` 冻结生产源码与测试、`03c64fc6` BE-009 冻结基线全部在本地验证可读。

### 13.2 本轮未执行事项（`NOT_RUN`）
- 实时 GitHub 远端网络查询（`NOT_RUN`，本地严格只读未执行 `fetch`）；
- 候选模型动态复跑、S1 探针动态执行、生产测试/隔离复跑（`NOT_RUN`，本轮严格只读静态专项复核）；
- 真实三槽存储故障注入、真实微信广告 SDK/时间采样、Android/iOS 真机、24h 性能与内存压测、平台数据清除、正式发行隔离、`ISS-005`、`IF-012`（均维持 `NOT_RUN`）；
- CP0–CP3 全部历史证据逐文件独立 SHA256 复算及历史 ZIP/1242 复算（维持既有历史状态，本轮 `NOT_RUN`）。

### 13.3 待负责人裁决事项（`OWNER_DECISION_REQUIRED`）
1. **批准修订后的验收标准并决定是否启动下一轮执行授权**：审定本报告 `ACR-001`～`ACR-016` 修订条款后，由主控 `GPT-6.2` 形成最终整改验收标准，再由负责人另行明确授权执行模型与写入范围。
2. **三项潜在冻结边界确认（见第 8 节 F 类）**：
   - `ad-time.ts:150` 在 `basis === undefined` 且 `project` 失败时清理 `suspended`（防旧失证基座复活）与原冻结源码保留 `suspended` 的边界（若 S3 核验与任何冻结测试冲突则必须由负责人裁决）；
   - `OBS-03`（直接 `MIGRATE` vs 恢复内嵌 `MIGRATE` 遇排队 `SHOW` 的非对称）是否维持现状或收紧；
   - `application.ts:1512` 在 `FINAL` 后已 `!foreground` 时执行 `upgradeSaveConfiguration` vs 设计改为 `DEFER` 的 R5-B 行为边界确认。
3. **历史 `G01`/`G08` 缺口放行口径**：确认下一轮交付在满足“本轮新增交付零缺口 + 历史缺口显式留档”前提下，不被历史不可追溯项永久阻断送审。

---

## 14. 最终专项结论

**`ACCEPTANCE_CRITERIA_REWORK_REQUIRED`**

- **裁决理由**：RR4 提出的 M1～M4 / S1～S4 总体整改方向与工作包划分准确，抓住了 `737c4eb8` 候选的主要残余缺陷，但当前拟定验收标准在 **M4 独立 Oracle 防假绿（发现 `invariants.ts` 5 处未封堵的自证/绕过漏洞）**、**M1 三层确认语义与 `RECOVER(NONE)`/`ONLINE_ADVANCE`/`lastWall` 边界**、**M2 同步通知到达 vs FIFO 互斥与异步实例凭证**、**M3 两档建档阈值区分与冻结屏障联动**、**§5.4 双端口二维覆盖合同**、以及 **过度约束清理（尤其 `invariants.ts:381` 与冻结日裁剪冲突）** 上仍存在 10 项 P1 与 6 项 P2 级缺口/歧义（`ACR-001`～`ACR-016`）。若不先按第 12 节修订验收标准即启动下一轮整改，仍有较高概率产生新一轮假绿或阶段返工。
- **状态与交付声明**：
  - 本结论**仅针对 RR4 整改验收标准本身**，不代表 `737c4eb8` 候选通过审核，不关闭任何既有缺陷，不构成正式独立审核或新执行授权；
  - 本会话严格只读，未修改本地任何文件或 Git 引用；
  - 完整接手声明与本原始报告现交由项目负责人转交 `GPT-6.2` 主控进行原样代归档与远端核验（归档完成前本报告为 `GITHUB_SYNC_PENDING`）。

### 原始报告结束


## 2026-12-12 Neon 验收标准专项复核主控处置与下一轮验收修订建议（BE-010-F07-R4-RR4-ACCEPTANCE-CRITERIA-REVIEW-MASTER-DISPOSITION-01）

- 依据 AUTH-02、Neon 原报告收件 8252c5a918f0e3e8d97f050d57ca6e1c9406e25b（事件 BE-010-F07-R4-RR4-ACCEPTANCE-CRITERIA-REVIEW-NEON-RECEIPT-01），GPT-6.2 主控接受专项结论 ACCEPTANCE_CRITERIA_REWORK_REQUIRED；本次不是正式独审、不是候选技术通过、不是负责人批准新执行。本轮专项复核实质已完成，实际执行者报告 Gemini 4 Neon (High)，负责人事前选型确认，额度UNKNOWN，主控未直接观察本地宿主/工作区。原报告全文107989 bytes/617行/CRLF，SHA256 58f651e20c7735f311e1bc88ef7eb6caf843db1efa60a759b19732d0f55d0225 已原样归档并远端读回。报告正文实际12条P1/4条P2，原摘要10/6统计差异保留；ACR是验收标准发现，非新设计缺陷计数，不采纳其等级作为原RV等级变更。原19项=1范围关闭/1待补证/17整改或关联阻塞，18 OPEN(8P1/10P2)，父任务BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED不变。固定候选737c4eb8635ba94441b8dacd7d777298f0a5453f；归档前实际dev/be-010=8252c5a918f0e3e8d97f050d57ca6e1c9406e25b；同轮已枚举52 heads，main e91c378c6051a9a2974a8b537e51598c281bdb0d、BE009 f152de61fd5a4adeba14991e5dc3489d92eb0105、FE003 1df727d46759f5e0427a20c6e6f21c13722fa571未变。实际交叉读取固定R4 5d380120 application.ts:313–367/975–1003/1180–1234/1289–1467/1504–1537/1600–1674/1680–1735、ad-time.ts:1–175、save-validation.ts:150–175/550–612、save-retention.ts:1–63、候选invariants.ts:170–205/270–352/405–482、r4-model.ts:1115–1144/1265–1285及TASK-F07-R4 §5–9。静态抽查关键条款，不宣称全量动态复跑或每项引用逐字复核。
- ACR-001 修订采纳：以可观测确认/未确认候选/持久身份及真实恢复结果为约束，允许等价抽象，不强制真实三槽或永远单物理槽。冻结commitCandidate FAILED/UNCERTAIN均回到confirmed；VALID按实际adoptLoaded结果且后续恢复仍可因CLOCK_ERROR或新失败阻塞，不能无条件要求业务READY/RUNNING。NONE表示无可确认恢复结果时不得擅自解除冻结；当前候选1115–1120已经保留冻结，属新增回归断言而非已证实NONE解冻缺陷。LOCK确认以同一入口wall更新target、高水位/lastWall；FINAL按冻结最后wall及实际确认推进。IO_FAIL等简化结果注明物理假设，不把未知/冲突伪装为确定旧盘。同步通知/诊断不等于已确认业务事实。
- ACR-002 采纳方向：普通ONLINE_ADVANCE及必要确认点必须真实表达，FRZ-F不得用MIGRATE失败替身；核心事务族覆盖与AD_COMPLETED/REWARDED两阶段不可合并掩盖故障；允许等价事件/数据结构、DELETE/NEWGEN及其他不同协议按其真实结果域验证，不强迫每个事件同一IO域。AUTO若保留必须是同一权威转换的快捷投影，有可核验细化依据、全定向全OK等价，不能用于物理故障/交错覆盖；抽样本身非一般等价证明。
- ACR-003 修订采纳：同步H/S和满足来源/活跃未登记条件的回调可在写盘窗口合法到达；重复/无效通知或旧回调可幂等/忽略。冻结registerAdResult:975–993仅接受匹配且未settled session，登记和enqueue分离。新任务请求可合法入队等待，实际非法出队/抢占不得覆盖在途事务，不能全局BUSY拒收；对不可达调度拒绝或明示不可达，合法等待不强制公开错误码。旧/重复IO匹配唯一实例、零非法确认变化。FROZEN requestDelete允许经队列挑战及确认，不能把DELETE请求与执行混淆；保持真实删除协议及必要摘要。
- ACR-004 修订采纳：必须可验证绑定保存epoch/请求身份/实际进程或任务来源，缺必要凭证不默认当前请求，测试helper显式绑定；pendingLaunch/processInstance/launchToken字段名仅可选设计表达，允许等价能力或所有权证明。区分真实待启动、孤儿、合法在途回调，活性有公平条件，不强制冻结/隐藏时终态；不新增公共错误码。
- ACR-005 部分采纳：对每次迁移提交入口独立验实际冻结门禁、持久确认及正确顺序，统一RUNNING/tail释放重新核验生命周期版本、责任、队列、确认、当前可见性；恢复任务自身不得死锁。冻结application.ts:1507–1518明确final→conclude→upgrade→按foreground设置runState→resumeAdTime→publish，1512没有foreground检查；不能把新H/S导致不得发布RUNNING等同于不得提交已合法迁移；OBS-03现有直接/内嵌排队非对称保留并证明边界。若需更改已冻结行为，提交最小冲突对照 OWNER_DECISION_REQUIRED，不先强制visible/空队列/无活跃广告作为所有迁移的通用新规则。
- ACR-006 修订采纳：真实hideTask建档前在线sampleClock（H-w<=tol及合法值）；正式restoreForeground入口严格w>=H及合法mono，保留已存在offline、TAIL/ZERO各自适用门禁而非一律免除整个恢复门禁。补a<C/=/>C/不可证明与相邻边界、真实执行样本及同一LOCK入口，失败保留责任且无非法确认写入；允许合法clockFrozen/ERROR/diag变更，重试按真实队列/SHOW接管，不强制已消费任务直接再次出队。
- ACR-007 有条件采纳：所有实际可观察证据入口覆盖、依赖旧失证证据不可无依据复活、已登记可信映射不可改，业务合法推进不因纯广告失证阻断；7个入口按真实前提与可用样本分域，不能把仅有mono或wall-only的有效映射强行要求不存在的双轴字段，也不能把非法业务时钟的CLOCK_ERROR判错。冻结ad-time.ts:140–175明确undefined回退active/suspended而null不回退、project失败保留source于suspended；需要证明失证lineage隔离与冻结兼容，不能无条件要求每个观察入口清所有suspended/away或关闭所有已登记请求。若具体冻结行为与设计必要语义实质冲突才OWNER_DECISION_REQUIRED，先不改冻结规则。
- ACR-008 修订采纳：E/F真实ONLINE_ADVANCE/OFFLINE_CREATE故障、已有历史报告≠恢复tail、冻结屏障/直接及provider入口、时间端点、FINAL/CONCLUDE/双提交/迁移窗口均验证真实可达前提。按冻结1507–1518 runState assignment后resumeAdTime再publish；匹配SHOW证据切换与合法RUNNING责任独立检查，不把冻结顺序简写成对外RUNNING已经发布再resume；若新HIDE或版本不匹配则遵循相应合法边界。wall-only/both/mono按真实来源有效性（冻结ad-time.ts:1–90后台无wall不当然可证），合法登记后可排队等待后续仲裁，过期/失证/重复按真实语义，不要求所有窗口立即REWARDED。已登记回调不可重判。
- ACR-009 优先采纳并加强：实际invariants.ts:305–309 T04依赖自报diag；:334–352 T14信任cleanAtSubmit且以MIGRATED首次出现判断，须逐次确认迁移非仅第一次；:405–443 T16历史COLD_START与世代变化豁免、:472–482 T07历史COLD_START豁免，不能由累积诊断决定当前事件合法性，使用事件与有来源的恢复责任证据（非机械要求所有豁免只在CRASH同一步，合法恢复过渡需说明）。:170–200 T01/T11 PROVEN创建时间与wall-only公式覆盖不全，冻结save-validation:159统一createdAt<=cursor；公式、身份、有效性、高水位均从登记时独立证据核验。oracle可取pre/event/result/post/config及历史提交/登记证据；不能调用被测转换算期望、信任模型自报diag/cleanAtSubmit/日志代替物理确认。拒绝事件断言预期原因及无非法业务/确认/责任改动，而非所有字段deepEqual（合法诊断、冻结、ERROR、入队等按事件规范明确）；对真正无副作用的陈旧事件/非法调度要求零变化。逐步合法后续活性按公平前提。
- ACR-010 修订采纳：完整源会话、全部报告新增差集、累计器/身份/epoch、OFFLINE_REPORT+WORLD_ONLY连续责任，ONLINE/AD_MAPPING混入及真实缺口/重叠须检出；创建前证据不足EVIDENCE_BLOCKED或完整等价证明，已核验创建证据后的滚动截断合法。fromSession=false不可绕过运行期创建检查，但从实际持久恢复采纳历史报告应独立按持久身份及原始证明验证，不机械等同当前新建报告。合法零区间及合法裁剪对照。
- ACR-011 修订采纳：quota.day严格等式，确认前不消费，保留发起日及COMPLETED锁、日边界合法裁剪，按save-validation:550–612实际规则（存续日全部旧组保留，不仅retained日；未保留日可合法整日裁剪，非许可增量拒绝）核验。终态序列/请求锁按151–167/邻接规则。另核实save-retention:51–58允许裁剪超过maxClosedReports的已领取或过期且非活跃GOLD引用报告，不能把同档报告全部消失无条件判错，也不能任意删除；保留未闭合/受保护报告，按真实阶段/配置或等价模型说明。跨D+2与COMPLETED及奖励场景须真实可达，公平或存储阻塞前提明确；MODEL_PARTIAL不扩完整经济。
- ACR-012 修订采纳：每条INV及必要子谓词真实非空触发、目标violation probe及合法对照；原15 mutation保留，明确区分scenarioDetected及oracleTargetDetected，原以场景检测为目的的mutation不强制机械对应某INV，宣称Oracle负控制者必须命中目标，其他失败不计。每条拒绝按约定原因/无非法变更/合法后续行为核验，不强制合法冻结、阻塞、无公平条件立刻成功。
- ACR-013 修订采纳：formal/custom及direct/provider入口区别，真实可达种子/合法前缀（允许有明确合法拒绝的前缀并验证其后态，不必所有构建步骤一概零拒绝）；§5.4深度>=6外部、4真实翻转+2其他与关键内部微步骤同轨迹，联合故障窗和子域分解证明、逐步Oracle含DFS、更新stateKey/dedup。建议9核心提交族×4结果36格作为适用矩阵，按实际协议/端口判定，确实不可达需有冻结依据及主控核验，不许漏掉应达桶；拒绝边界和RECOVER NONE等合法无变化结果须有独立命中桶，不强制effectiveTransition>0。区分attempt/reject/noop/effective、物理结果命中、目标前置及真实数值；必验组合未达即BLOCKED，预算耗尽不等于证明。原§5.4下限/参数域不降，不强制无意义全笛卡尔积或每条样本必须含所有事件族。
- ACR-014 采纳：保留冻结允许行为、等价抽象、历史缺口及未来真实运行时范围，禁止扩大冷启动接受范围、经济/三槽/SDK/真机等。G01/G08历史缺口不能追溯治愈，不自动作为所有无依赖新工作永久阻断；具体送审仍按原门禁判断，依赖缺证需阻断；若需要调整硬门禁/接受风险由负责人另行决定，主控不自行宣布历史缺口放行。
- ACR-015 采纳：S1验收谓词/覆盖/RED/合法对照固定版本并主控审核，后续修改须显式差异及批准，禁止静默降标。真实逐事件recs、统一最终源码身份及完整证据摘要、精确diff双端点、原始blob与LF规范化区分、文档-模型-Oracle-冻结双向追踪；不改历史证据。S1先定义独立检查器/探针，不能修改固定原候选转换；若报告反例不可达/错误须静态证明或等价反例，保留原文，不伪造RED。
- ACR-016 修订采纳：可达完整历史与确认删除/新档隔离，字段按实际epoch/内存或业务持久语义，不要求全局单调身份序列归零或每个历史字段可同时存在；保留NEWGEN有效清理，不预设重写。RV4-P2-01原范围关闭保持，时钟失败无非法写入、纠正重复SHOW合法重试、同等前提无额外报告/奖励/责任；不将合法后续业务时钟推进一概禁止。
- 推荐执行S1→S2→S3→S4：S1仅在另行授权后建立独立验收、在737c4eb固定候选上复现真实RED及合法对照（修正不可达/缺证分列），优先ACR009/010/012/013/015；主控先核验S1固定标准与证据再进入S2，不允许设计者自行降低验收；S2单一确认和所有权、ONLINE_ADVANCE、双提交、恢复顺序骨架、旧档身份与已关闭回归；S3两档门禁、全证据生命周期、冻结E/F联合及经济摘要，S2/S3联合交错；S4全量同一候选回归、覆盖及文档证据。原18 OPEN和1回归、12REV、16+2INV、MR2/MR3、15mutation/34probe/16positive/2 legal/边界/去重及历史计划全部保留。G01–G10状态仍RR4裁决，未实际验收通过。原GATE-ORIGINAL11/A1 8/A2 3/REG140/BE009 246、OBS、MODEL_PARTIAL、NOT_RUN、历史授权/ZIP缺口保留。
- 对报告四类待负责人裁决：建议现在不预先修改冻结契约。suspended与失证兼容、OBS-03、hidden迁移按冻结现状及合法发布分离设计，具体无法兼容时提交最小反例、影响与选项再请求OWNER_DECISION_REQUIRED；历史G01/G08分离本轮新证据与历史缺口，原门禁不自动放宽。此处为主控修订建议，不是负责人批准冻结修改或放行。状态 ACCEPTANCE_CRITERIA_REWORK_REQUIRED / REVISED_CRITERIA_OWNER_APPROVAL_PENDING；Neon专项结束，未改派正式独审，DeepSeek下一轮仍未授权。下一步负责人批准上述修订原则并明确指定下一轮执行模型、S1范围/白名单及停止条件后归档正式执行任务；不直接启动S2–S4依赖阶段。不修改静态TASK-F07-R4、设计、模型、生产、其他分支，不冻结/合并/tag。本轮只追加动态台账，读回后同步完成。


## 2026-12-12 RR4-S1 正式任务书与负责人执行授权（BE-010-F07-R4-RR4-S1-OWNER-AUTH-01）

### 1. 授权及角色

- 任务ID BE-010-R5-A2-F07-R4；本次为既有任务内 RR4-S1 阶段，不是新规范任务/分支。原专项入口 TASK-F07-R4.md 不修改，本章是该任务的 S1 正式范围与授权追加记录，唯一动态权威台账仍为本文件。依 PM-002 §1–5、原任务书 §5–9、RR4 及 ACR 主控处置。
- 负责人直接授权原文：“批准主控对 ACR-001～016 的修订原则，授权 DeepSeek 4.1 Flash 1017 仅执行 S1 独立验收体系建设及固定候选 RED/合法对照验证。接手基线829c4ae59a20f17caeddcd647bc8673c5757d238，固定技术候选737c4eb8635ba94441b8dacd7d777298f0a5453f，未同步变更NONE。不授权修改模型转换逻辑、S2～S4、生产实施、正式独审、冻结或合并。请制定正式任务书、归档授权并提供完整执行提示词。” 时间2026-12-12 Asia/Taipei，具体时分UNKNOWN。依据主控事件 BE-010-F07-R4-RR4-ACCEPTANCE-CRITERIA-REVIEW-MASTER-DISPOSITION-01（829c4ae59a20f17caeddcd647bc8673c5757d238）；此前 Neon 专项复核完成，原报告8252c5a918f0e3e8d97f050d57ca6e1c9406e25b，授权历史AUTH-01/STOP-01/AUTH-02、RR0–RR4保留。负责人批准主控修订原则（不是逐字接受Neon原建议），不改变冻结规则或放行历史门禁。
- 角色分配：原 S1 执行者 NONE（DeepSeek 原RV6设计工作已交付停止）→指定 DeepSeek 4.1 Flash 1017 为唯一 S1 验收规范/隔离验证工具执行者。理由：按已批准RR4/ACR建立独立于原转换实现的可证伪验证工具，减少后续返工。实际运行模型自述、平台路由/宿主/会话、额度 UNKNOWN，接手时据实填报，不用历史身份冒充实际身份。原设计者历史身份不变，本次所写独立Oracle仅指算法/期望独立，不是异模型正式独审。GPT-6.2主控（非正式独审，额度/子档位UNKNOWN）唯一动态任务书写入者及S1主控预审者；Neon已结束本次专项，不授权其另行实施/正式独审。独审仍UNASSIGNED，实际参与史继续约束未来任命。S1验收规范工具尚未建设，动态验证NOT_RUN；不得将本授权扩大为恢复RV6原设计执行权限。
- 实际归档前52 heads，dev/be-010=829c4ae59a20f17caeddcd647bc8673c5757d238，main=e91c378c6051a9a2974a8b537e51598c281bdb0d，dev/be-009=f152de61fd5a4adeba14991e5dc3489d92eb0105，dev/fe-003=1df727d46759f5e0427a20c6e6f21c13722fa571；完整树4437项、未截断；指定新目录/文件前缀无碰撞。负责人确认NONE适用于本次指定DeepSeek/S1接手，授权归档本身为已知治理追加，不重复索取相同确认。实际归档SHA外部读回提供。技术候选737c4eb8635ba94441b8dacd7d777298f0a5453f固定；原反例b1531e9117e9c9fbc6562c6eb09fb63b1f0fdd7f；R3设计71fd39334a3b7da2ac527095d08a06cd82634ef2；R4生产5d380120cdb4b39801c2265f0858feb801f1a508；R4原审核1f45ee0294db8131a9160644ef4409f6498b8119；BE009冻结03c64fc6e1057c9cee8c813450d1b43b447384f4。RR4裁决2fd91d3fb707afaf57d122658332ef172d6228a5，Neon原报告8252c5a918f0e3e8d97f050d57ca6e1c9406e25b，主控修订829c4ae59a20f17caeddcd647bc8673c5757d238。父任务 BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED，原19项（1原范围关闭、1待补证、17整改/关联阻塞，18 OPEN即8P1/10P2）不改变。G01–G10状态仍RR4裁决。

### 2. 目标、边界与唯一写入权限

- S1只建立验收合同、独立Oracle、探针/适配与可重复运行工具、原候选实际RED/合法对照及覆盖基线；不修改原转换代码、不修复原模型、不创建新技术候选语义、不选择S2/S3实现算法。以已批准ACR主控限定为准；不能用Neon原文中过度约束覆盖主控处置。所有既有代码和设计、静态任务书、旧测试/Oracle/枚举器/证据均只读原样保留。允许新工具导入/调用固定原模型作为被测对象，独立期望不得调用同一转换算答案。可作外部只读适配（例如事件/字段投影、固定输入、观察快照），禁止在适配器替原模型补上缺失事务、改写返回状态、修正时钟/身份、篡改结果或以影子实现冒充旧模型。故意坏状态仅标NEGATIVE_CONTROL，绝不算合法可达证据。
- DeepSeek 唯一允许提交**新增文件**（均相对于本授权归档SHA）：reports/backend/BE-010-R5/F07-R4/RR4_S1_HANDOFF_DECLARATION.md（接手声明）；F07-R4/model/acceptance-s1/**（隔离验收合同/矩阵/Oracle/测试/运行器/说明，完整路径均在 reports/backend/BE-010-R5/ 下）；F07-R4/evidence/rr4-s1/**（新增原始证据）；F07-R4/RR4_S1_DELIVERY_REPORT.md（阶段交付或阻塞报告）。指定目录归属已核无碰撞。上述是本轮完整白名单，已有文件不得修改/删除/重命名（本轮新文件在后续正常追加提交内可修订并保留版本）。不得创建竞争授权台账；动态TASK-A2-REVIEW-REWORK.md仅主控追加，TASK-F07-R4.md不修改。本阶段验收文件是供S2–S4复用的待主控核验规范，不成为新的产品/设计入口。禁止修改既有model/src/**、model/test/**、model/README.md、既有设计文档、旧证据/报告、independent-review/**、生产/packages/contracts/docs/config/apps/tests/根构建及锁文件/其他任务、main或其他远端分支。禁止新增依赖、修改全局配置、强推、amend/rebase已发布提交、创建tag、合并、冻结、S2–S4、R5-B、BE-011、FE-004、正式独审及关闭任何原缺陷。只允许本阶段正常提交和推送dev/be-010及必要隔离本地工程操作。
- 不要求实际三槽/完整经济/SDK/真机/24h，不改变已接受特殊跨重启限制或OBS-03，按冻结行为和主控处置处理。若确需冻结契约改变或原门禁调整，给出精确冲突、来源、相邻对照，OWNER_DECISION_REQUIRED，不自行裁决。G01/G08历史缺口、原ZIP/1242撤回及其他OBS/NOT_RUN保留，不能冒称追溯治愈或自行放行。资源不足不降低§5.4标准。

### 3. 接手前置（执行前强制）

- 从实际远端main的PROJECT_CONTEXT.md恢复并读AGENTS.md、DEVELOPMENT_STATUS.md/DEVELOPMENT_PLAN.md、DECISIONS.md/ISSUES.md/DECISION_LEDGER.md、PM-002协议及对应专项；实际完整枚举heads、固定main及dev/be-010，读本授权归档及RR0–RR4/Neon报告/ACR主控处置，核实原任务与所有依赖Git对象。远端应为本授权归档或经核验的仅本次已知治理追加；任何未知漂移/撤销/缩权/未同步变更停止，不使用旧授权覆盖。
- 使用本地 E:/idle-fishing 主仓库及已存在关联工作区，历史执行目录 E:/idle-fishing-f07r4-ds 仅为检查线索，不假定存在/可写；检查 worktree list、实际路径、分支、HEAD、上游、clean、stash、ahead/behind、未推送/未跟踪成果、并发写入。只在已确认的专用工作区安全同步到本授权归档；必要 fetch、仅安全快进，不强制覆盖、reset丢弃、切换他人工作区、清理未知文件或创建另一远端分支；同分支已有worktree时不可抢占，冲突停止。隔离固定候选运行可用只读git show/脱离分支临时工作树/临时快照（不覆写现有文件），原技术源码身份必须复核；不把本地跟踪ref当实时远端。当前主控未检查Windows本机，NOT_RUN。
- 实际接手声明写入唯一新增 RR4_S1_HANDOFF_DECLARATION.md，记录授权事件/来源、负责人NONE、日期/时区、实际模型可见自述与平台选型/路由证据来源、宿主/实例/额度UNKNOWN如无法获知、当前工作区/全量refs及关键SHA/依赖、已完成与剩余、白名单/禁止、独立性与风险。已知实际型号不符立即停止；身份未知如实记录，不冒称选型已核实。按PM-002 §2/5确认本次执行身份、授权有效与实际工作区；必要时请负责人核对真实平台选型，不重复请求已有有效NONE。接手声明作为单独正常单父提交推送并实际读回，先完成归档再开始实质S1。失败标GITHUB_SYNC_PENDING，停止依赖动作。

### 4. S1 正式工作包与验收合同（5个交付）

**S1-01 验收规范与追踪矩阵。** 在 model/acceptance-s1/ 建立 ACCEPTANCE_SPEC.md（唯一S1待审批验收规范）、TRACEABILITY_MATRIX.md、COVERAGE_CONTRACT.md，机器可读矩阵可配套JSON/TS。每条唯一验收ID记录冻结SHA/路径/函数或行、主控处置及原RV/ACR/REV/INV/MR/Gate映射、真实前置/输入/事件时序及适用谓词、独立期望的来源、确认前中后观察、拒绝原因及允许的状态变化、目标坏例和相邻合法对照、有界活性及公平假设、实际可运行阶段、证据路径、缺口/停止条件。19项原RV全部逐项映射（18 OPEN、RV4-P2-01回归，RV2-P2-01仅补证不预设重写），16 ACR逐项映射以主控裁决为准；RR1-01..03/RR2-01..04/RR3-01..05与ACR009五组新Oracle漏检（含各子探针）分别覆盖。保留原12REV/16+2INV/MR2/MR3、15mutation/34probe/16positive/2legal/边界与去重既有资产，标出保留与新增关系；原§5.4全矩阵、G01–G10及未来GATE-ORIGINAL11/A1 8/A2 3/REG140/BE009 246、OBS/MODEL_PARTIAL/NOT_RUN映射不得降。区分冻结强制/本轮模型必验/等价抽象/未来runtime/超范围/待裁决。已批准修订原则为约束，S1最终具体规范由主控审后固定版本；后续变更须明确差异、理由、主控批准，涉及冻结或硬门禁变更另请负责人；严禁随被测实现静默改断言。

**S1-02 独立Oracle及元验证。** 新模块接受原始前态/事件/真实结果/后态/配置及独立采集的历史提交、回调登记与创建期证据（可使用等价接口）；深拷贝保留原始观察，Oracle不得调用被测转换或借模型自报diag、cleanAtSubmit、txLog作为唯一合法性证明。重点：T04独立AHEAD来源；T14逐次迁移提交前门禁与确认身份（非MIGRATED首次出现）；T16/T07事件/有来源恢复责任，不能历史COLD_START永久豁免；T01/T11 PROVEN/CURSOR createdAt<=确认cursor、按登记时真实证据独立核验wall-only/both/mono有效映射（含证据缺口与后续不可变）；拒绝事件按实际契约验证允许的诊断/ERROR/FROZEN/排队和不允许的确认/业务/责任变化，确实陈旧或无副作用事件严格零变化，不全字段一刀切；T10/T15完整报告差集、源身份/累积、活动offline互斥、连续模式及区间、创建前截断EVIDENCE_BLOCKED或等价证明、恢复采纳历史与新建区别、合法滚动/保留裁剪；T13严格业务日/确认配额/发起日/锁/序列及合法日键裁剪、报告保护；T17/T18独立任务/确认身份，未确认不释放责任/发奖。其他INV同样覆盖必要子谓词、真实适用前提、正向和目标负控制。若旧模型缺失事件字段/确认层，独立验收规范定义未来可观测语义和适配边界，旧模型返回MISSING_RULE/EVIDENCE_BLOCKED，不伪造该字段或补做转换。可在明确标NEGATIVE_CONTROL的合成观察上自验Oracle，但不得称原候选可达轨迹。对目标检查器被禁用、空前提、无关错误、假绿覆盖的元负控制必须实际检出；区分oracleTargetDetected和scenarioDetected，保留原场景型mutation意义，不强制其都由某INV检出。Oracle自身验证不等同正式独审。

**S1-03 固定原候选RED与合法对照。** 实际运行未改动的737c4eb8635ba94441b8dacd7d777298f0a5453f，记录每个RR残留及ACR009子探针的复核结果：REPRODUCED_RED（实际可达输入/目标失败）、ORACLE_GAP_CONFIRMED（旧Oracle漏检而独立检查检出，坏状态注入与可达模型缺陷分列）、MISSING_RULE（原模型缺必要可观察事件/字段/语义）、EVIDENCE_BLOCKED（缺必要证明）、REFUTED_OR_UNREACHABLE（精确反证/修正等价输入）、ALREADY_SATISFIED（保留回归，实际验证通过）或NOT_RUN（原因）；不以报告文本/预期失败字符串冒充运行。对所有可达且可执行的残留实际跑RED与相邻合法对照；错误ID/身份/事务窗口等必须有独立期望和真实结果。原候选合法对照若失败，如实列 MODEL_LEGAL_FAILURE 并定位，不修改原模型使其变绿，也不把误拒当Oracle通过；若标准自身误判，按冻结依据修正工具并记录差异。无法重现不能随意标不可达，须给精确因果或待核证据；不可达/缺规则/缺证分列，设计必要性待S2/S3映射。RECOVER(NONE)当前已保冻结，作为回归不假造RED。原合法控制、已关闭重复SHOW及NEWGEN已有有效方向回归/补证，原固定资产能在现有工具链运行者实际复跑；不运行生产实现测试冒充S1模型验收。原既有15 mutation/34 probe/16 positive/2 legal/边界/dedup保留，精确记录实际运行与未运行；不修改历史断言。S1成功是独立工具元验证与基线证据可审，不是旧候选全绿。

**S1-04 核心机制定向验收条款。** 按已批准ACR-001–016主控处置完整展开：M1 确认可观察分离、四结果/RECOVER VALID/NONE/CRASH按真实持久身份、普通ONLINE_ADVANCE非MIGRATE替身、LOCK同入口target/H/lastWall、FINAL及两次广告提交、AUTO等价与覆盖隔离；M2 合法同步通知/回调登记与FIFO执行分离、实例级IO及异步请求来源（允许等价所有权，不锁死字段名）、旧源拒绝、冷启孤儿与合法待启动、合法删除请求排队/确认与新档/同档、迁移提交门禁和RUNNING/tail释放分离；M3 在线hideTask H-w<=tol与恢复w>=H不同门禁及a各分支、适用无新建档路径、失证全实际入口及新/旧lineage、已登记回调不变、null/undefined、匹配恢复结束away与冻结顺序、E/F实际失败/历史报告非tail、direct/provider和到期三端点；M4完整报告/合法裁剪、业务日等式、发起日与确认边界、独立Oracle、非空正向/目标负控制及文档证据。冻结潜在冲突（suspended保留、OBS-03、hidden迁移）保持现状，区分迁移提交和合法RUNNING发布，必要无法兼容才OWNER_DECISION_REQUIRED。不能要求无来源事件合法、非法业务时钟不报错、所有合法回调立即发奖、所有拒绝全状态相等、全字段全局清零或所有事务相同IO域。S1仅定义这些验收谓词/轨迹和适配，原模型无法表达的记录缺口，不实施M1/M2/M3。

**S1-05 覆盖合同、基线计量、完整证据。** 按原TASK-F07-R4 §5.4给出未来S4必须实际达标的有限域及明确分域/联合窗口方案、formal/custom两端口和direct/provider入口、可达种子与前置谓词、同轨迹>=6外部事件/至少4真实H/S翻转及>=2其他外部/关键内部微步骤，必要长反例完整跑；每个时间数值边界（0/1/100/300/3000/59999/60000/60001/65000、真实配置、tol/H、非法值/偏移/mono/业务日/GOLD）、故障/恢复/删除/新档/队列/广告/迁移窗；9核心提交族×4结果建议适用矩阵（每格注明实际前置、预期类别、适用性、最小轨迹及依据，真实不适用须主控核验，不能自行删桶），其他实际协议另建适用矩阵；拒绝、noop、effective、物理结果及前置真实命中分别统计，不用尝试次数充当覆盖。BFS/DFS/种子构建逐步独立Oracle（允许前置轨迹中的合法拒绝且验证），去重/剪枝按实际读点及等价性；验证覆盖计量工具的元负例（假命中、空前提、拒绝被混计、无微步骤深度、遗漏端口/目标窗口等）。在原候选上能执行的定向/计数实际运行；旧缺陷造成深度/组合不达标须明确缺口，不强制S1在未修复模型上实现S4全量覆盖，不以预算扩张替代证明；S4既有硬下限不降。记录逐事件原始前/事件/后/结果、真实适用hits、期望/实际目标ID、执行命令/退出码/环境/端口/seed/输入域/预算/耗时、失败最小轨迹、源身份、逐文件SHA256（不自含摘要）、完整Git blob及原字节/CRLF/LF口径。原日志被.gitignore忽略时仅可对明确白名单证据文件git add -f，禁止修改全局/根配置或提交缓存。保护原历史证据。

### 5. 交付件、检查点及退出门禁

- 建议目录内交付 README.md（精确可复现命令、现有工具链、不新增依赖）、ACCEPTANCE_SPEC.md、TRACEABILITY_MATRIX.md、COVERAGE_CONTRACT.md、独立Oracle/探针/适配/运行器及机器可读矩阵；evidence/rr4-s1/ 原始命令/日志、逐事件轨迹、Oracle元验证、基线分类、覆盖基线、source-identity.txt、SHA256SUMS.txt；根于F07-R4/的 RR4_S1_HANDOFF_DECLARATION.md 与 RR4_S1_DELIVERY_REPORT.md。以上文件组织是本阶段允许的设计选择，可在相同白名单内合理细分但不得遗漏内容。
- H0接手声明远端读回后开始；W1先固定验收规范/追踪/适用边界，W2独立Oracle与元负控，W3原候选RED/合法对照与真实覆盖基线，W4交付/核验。W1–W4均属同一S1授权可顺序执行，不是S2–S4，无需每步再次授权；关键检查点正常非force提交、推送、核对实际远端，若阻塞记录实际停止位置。W1验收版本与后续改动有明确diff及理由；交付固定最终版本供主控审核；不得自行宣布冻结。
- S1-EXIT-01 工程与权限：H0有效/远端可核验/身份声明；单父链、完整SHA、已存在文件零改动、授权归档后仅白名单新增，固定737c4eb8635ba94441b8dacd7d777298f0a5453f原模型/设计/旧证据原blob不变，保护范围相对R4/BE009适用基线零漂移；所有其他远端refs保持（外部并发需披露核验）；工作区clean或如实阻塞；精确diff双端点（授权归档→交付；固定候选→交付区分仅治理追加与S1新增）。
- S1-EXIT-02 规范与映射：19 RV/16 ACR/RR1–3残留/ACR009子探针/原12REV/18INV/MR/Gate/历史与runtime全部追踪，必要子前提/期望/正负对照/合法阻塞、主控限定及覆盖合同无静默缺口；未知/不可达/未执行有准确依据。不得把原报告ACR等级统计差异改变原缺陷计数。
- S1-EXIT-03 独立检查器：元验证真实通过；所有声称目标Oracle负控命中指定目标、适用前提与实际观察有证据；坏注入和合法轨迹分列；相邻合法对照不被验收工具误拒，原候选合法失败单列。不存在以模型自报标志、无关断言、空前提、全面拒绝、伪造观察取得通过。
- S1-EXIT-04 基线：所有可执行残留实际运行分类；可达真实RED与相邻合法对照、已通过原反例回归、原Oracle漏检/独立检出可重现；缺事件/不可达/证明不足保留精确证据和后续验收映射；不得假造红测。原必需覆盖未达到仅如实列旧候选缺口，不作为S1工具失败本身；若S1未能建立可判定标准、关键分类无依据或工具元验证失败，不得报S1_READY。
- S1-EXIT-05 证据：实际运行与NOT_RUN分离、原始逐事件记录/命令/退出码/源身份/覆盖计数、SHA256及实际远端读回一致；所有本阶段证据来自同一未变原候选与明确验收工具版本。实际交付报告列每个退出门禁、所有阻塞/未执行、固定技术候选及S1工具交付SHA（不混淆）、归档SHA/实际远端HEAD、下一门禁与GITHUB_SYNC_PENDING。
- 执行者可报告 S1_READY_FOR_MASTER_REVIEW（仅S1产物可审、非S1通过/非设计READY）、S1_REWORK_REQUIRED、S1_EVIDENCE_BLOCKED、OWNER_DECISION_REQUIRED 或 GITHUB_SYNC_PENDING；按实际阻塞选择，可并列原因。主控验收后另行记录 S1 裁决；本授权不允许执行者自行批准S1或启动S2。原候选预期RED允许存在；父任务继续 DESIGN_BLOCKED，不能宣称G01–G10已通过或任何原缺陷关闭。
- 停止条件：未知远端变化/未同步撤销缩权/身份不符、工作区冲突/权限越界、原候选或冻结保护漂移、确需改模型才能执行（记录MISSING_RULE而非改写，能分离的S1工作可继续）、冻结冲突影响判定、关键验收不能完成/工具链不可用/额度耗尽、GitHub同步失败。停止受影响范围；对可分离只读/本轮已授权工作遵守PM-002，不跨下一门禁。同步失败保留本地合法成果及完整归档任务，不许强推。交付后立即停止，等待GPT-6.2主控审核及负责人另行授权S2；S3/S4/生产/独审/冻结/合并/tag均需相应单独授权。
- 当前状态 RR4_S1_AUTHORIZED_HANDOFF_PENDING；已完成负责人原则批准、指定执行模型、固定基线核验及本授权归档准备；实际DeepSeek接手、S1工具与运行均NOT_STARTED/NOT_RUN。仅主控追加本台账，正常单父提交/expected_sha非force推送dev/be-010并实际读回后授权生效。无main/业务/原模型/设计改动。



## 2026-12-12 负责人可玩版本优先策略与 RR4 S1 暂停（BE-010-F07-R4-RR4-S1-OWNER-PAUSE-01）

- 负责人原文：“确认上述项目开发策略调整授权。请完成正式归档，重新制定 BE-010 最小必要修复方案及完整可玩版本开发路线。”所确认范围：完整可玩版本优先；暂停 RR4 S1、保留现有成果及历史证据；主控制定 BE-010 最小必要修复方案、前后端联调/可玩版本路线、缺陷延期及防过度工程化规则；正式变更归档。明确不直接授权生产代码修改、解除冻结、合并或 tag。日期 2026-12-12 Asia/Taipei，精确时分 UNKNOWN。
- 自负责人确认起暂停 S1 实质执行、测试建设与普通提交/推送；既有 BE-010-F07-R4-RR4-S1-OWNER-AUTH-01 保留历史，其执行权暂停，非取消历史成果。原指定 DeepSeek 4.1 Flash 1017 保持历史身份，当前实际接手/本地运行、额度、工作区均 UNKNOWN/NOT_RUN；请负责人通知执行者立即停止，保留工作区、未提交及已提交成果，回报最后本地 SHA、未同步清单与已完成/剩余，禁止清理、强推或自行继续。远端未见 S1 接手或交付提交，不推定本地未执行。GPT-6.2 为原主控及唯一动态任务书归档者，子档位/额度 UNKNOWN；独审 UNASSIGNED。无新实施者任命。
- 固定归档前远端 dev/be-010=9c36ec64383d313db1d6fcca30371972c8dfc407；main=e91c378c6051a9a2974a8b537e51598c281bdb0d；BE009=f152de61fd5a4adeba14991e5dc3489d92eb0105；FE003=1df727d46759f5e0427a20c6e6f21c13722fa571。固定技术候选737c4eb8635ba94441b8dacd7d777298f0a5453f、R4生产5d380120cdb4b39801c2265f0858feb801f1a508、BE009冻结03c64fc6e1057c9cee8c813450d1b43b447384f4不变。旧19项、18 OPEN、G01–G10、OBS/MODEL_PARTIAL/NOT_RUN及历史证据原样保留，不以策略调整冒称关闭或通过。
- 状态：RR4_S1_PAUSED_BY_OWNER；父任务仍 BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED（原技术裁决保留）。允许主控进行最小方案/路线规划与必要归档，不允许任何生产实施、原模型整改、S2–S4、正式独审、冻结、合并或 tag。具体方案、验收变更、正式延期/冻结规则冲突处置、联调执行与治理制度生效均需独立候选和对应后续明确授权/裁决；不得用可玩优先自动绕过既有门禁。当前停止条件：未知远端漂移、并发写入、范围冲突、同步失败；仅允许必要暂停/交接归档。旧授权恢复须负责人另行明确确认并归档。


## 2026-12-12 可玩优先 · BE-010 最小必要修复方案（BE-010-PLAYABLE-FIRST-MIN-SCOPE-PROPOSAL-01）

- 依据负责人 BE-010-F07-R4-RR4-S1-OWNER-PAUSE-01（ea391455a34a6551b6d9c2b74aeb48fc504dc4e4）及 PM-004-OWNER-STRATEGY-01（docs/pm-004/reports/project-governance/PM-004/TASK.md @ 7236032696c584d869bd25a7c790d9f79c122329）。当前主控 GPT-6.2 仅规划及归档；未任命实施/独审者。状态 MIN_SCOPE_PROPOSED / OWNER_SCOPE_DECISION_REQUIRED；RR4 S1 保持暂停，父任务 DESIGN_BLOCKED 与原技术裁决不变；不授权 R5-B、生产修改、S2–S4、冻结、合并、tag。此方案是待批准的范围与设计建议，不取代旧 R5_B_DESIGN_BASELINE、冻结契约、原硬门禁。无运行验证，本地、真机 NOT_RUN。
- 两条路线解耦：内部可玩优先直接用 FE-003 R3 代码 c27b7ae0f41a05e489c2cb3e11e893fcc99d32e3（负责人限定 R3_FINAL_PASS 归档 1df727d46759f5e0427a20c6e6f21c13722fa571）及其已集成 BE-009 冻结 03c64fc6e1057c9cee8c813450d1b43b447384f4，先运行现有 Fe003Dev 隔离 Web 场景；广告不可用、不伪造发奖。正式入口有 ISS-005 / 平台可靠锁门禁，不绕过，不把开发夹具当正式配置。另线 BE-010 广告在实际启用前完成最小必要修复；当前不得把已知缺陷 R4 生产接入正式玩家游戏。BE-010 起始评估依赖固定 R4 源码 5d380120cdb4b39801c2265f0858feb801f1a508 / 审核 1f45ee0294db8131a9160644ef4409f6498b8119；技术模型737c4eb8635ba94441b8dacd7d777298f0a5453f只读参考，不把模型作为生产依赖。历史有效测试、原反例和旧模型全保留。

### 1. 核心机制（建议合并为三个生产工作包，实施前另行批准具体设计及基线）

A. 生命周期/离线：复用 BE-009 已有串行应用队列、事务确认与离线 session/target；通知可同步到达但不抢占任务，恢复过程中新的 HIDE/SHOW 必须保留责任，不允许旧恢复把新后台区间吞掉或抢先发布 RUNNING；每段按冻结规则唯一归属，区分 OFFLINE 与 WORLD_ONLY，既不多发也不遗漏应结算区间；确认前不显示已持久化结果；普通前台、失败后合法恢复、重复 SHOW 有界重试。先以实际生产 R4 QA-02 与正常 BE-009 对照复现；选择最小修复，避免新增通用事务引擎/重写三槽。若目标/区间、恢复顺序或已有冻结契约冲突，提交最小差异及玩家损失由负责人裁决，不先放宽。
B. 广告时间/身份：修复 R4 QA-01 两套时间锚点漂移，广告有效期使用同一可信请求时间证据（发起与回调同一坐标或可验证映射）；避免将滞后游戏游标直接重绑当前时钟；有效期端点按已批准契约，正常恢复窗口的有效回调不得因 visible 变化误拒；已登记的可信结果不因后续时钟变化重判。复用 requestId/epoch、唯一活跃请求、真实来源所有权，旧档/迟到/重复回调不得污染新档或重复发奖；冷启动失去证据的孤儿请求按已有边界终止，不能永久占用广告。业务时钟异常使用既有恢复门禁，纯广告失证不得冻结钓鱼；提示广告奖励无法确认/可重新尝试，不承诺未持久确认的回调跨强杀恢复。以现有契约为准，禁止以单纯放宽超时/删除时间门禁掩盖问题。
C. 发奖/配额：复用已冻结广告资格与存档机制，保持 COMPLETED→REWARDED 两次独立确认、锁定奖励及一次性身份；确认失败/不确定按实际物理恢复，完成后重试恰一次；早退/错误/未证完播不发奖不占额度；SPEED 不追溯已结算区间，GOLD 依报告锁值/一次领取，BAIT/RESET/EXTENSION 保留资格与库存/额度规则，UTC+8 业务日与发起日归属及合法裁剪不改。配置热切非首版主动功能，首版正常运行不触发热切；合法迁移/已有冻结规则继续保护，若建议修改必须先裁决。禁止重写 M01–M08/核心引擎/BE-009、增加服务器或反作弊基础设施。本次不承诺用特定字段/算法，允许最简单满足业务的实现。

### 2. 原19项逐项产品必要性（阶段建议，不改原技术级别、关闭状态或现有门禁）

A 必须在相应功能启用前实测解决：RV1-P1-01 结算责任及旧恢复发布；RV1-P2-01 实际确认/未确认区分；RV2-P1-01 同入口样本及目标锁定；RV2-P1-02 请求来源与档案隔离；RV3-P2-02 串行任务所有权；RV3-P2-03 广告两次提交/故障恢复；RV4-P1-03 孤儿广告终止；RV4-P2-02 跨日配额；RV5-P1-02 恢复期间合法回调。9项，采用 A/B/C 核心机制合并验收；首个广告关闭的内部版仍须真实验证普通离线与存档，不放行已确认丢档/正常玩法卡死。
B 有限支持：RV1-P2-02 迁移顺序，首版不主动热切但保留冻结合法迁移门禁；RV2-P2-01 NEWGEN 隔离以真实删除/重开与旧回调验证，原待补证不预设重写；RV4-P1-01 时钟异常安全拒绝、校正后重试；RV4-P1-02 仅广告失证降级、已登记证据保留；RV5-P1-01 极端失败组合采用已确认档安全、有界恢复/既有允许的未确认进度损失，保留 A–H 冻结合法路径，不能因简化而拒绝普通可恢复场景。5项；具体支持边界及冲突另由负责人批准。
C 工程证明建议延期：RV2-P2-02 完整抽象区间/来源/截断证明；RV3-P2-01 大规模模型枚举和深层交错覆盖；RV3-P2-04 全套 oracle 元验证/负控覆盖；RV5-P2-01 多文档逐字一致性（保留唯一权威说明及必要冲突修正）。4项；仅延期证明工作，不延期对应真实业务正确性，保留关键正负对照及独立审核。ACR-001～016 为验收体系发现，关联原机制的实际业务断言保留；工具/证明层不另起全量建设。原 RV4-P2-01 CLOSED_SCOPED_MODEL 保留原范围及实际生产回归。原 RV 18 OPEN、旧 M1–M4/S1–S4 与全部既有硬门禁仍在；本表是延期申请依据而非已批准延期，需负责人针对替代验收/旧任务处置裁决。新实际高风险反例不能以本表自动忽略。

### 3. 替代验收建议（不宣称已执行）

先在固定生产 R4 复跑实际 QA-01/02 原失败及合法对照，定位真实行为；已知非生产模型缺口映射为风险而非强制生产 RED。最小实际测试：T01 正常建档/挂机/关开重读，T02 HIDE→SHOW→HIDE→SHOW 在恢复保存期间交错（唯一离线责任、无重复/遗漏应得收益），T03 失败/不确定存档并合法重试（已确认状态不丢、无重复结算），T04 普通广告有效/早退/失败及资格不满足，五类型各有合法奖励与拒绝对照；T05 QA-01 真实58秒回调+3秒保存延迟及65秒恢复偏差（有效/端点/超时），T06 恢复中回调及重复/迟到，T07 删除重开和旧请求隔离、冷启动孤儿释放，T08 COMPLETED 已确认但 REWARDED 失败/不确定/重开恢复、恰一次，T09 跨 UTC+8 日界及 GOLD 报告过期/锁值、SPEED 不追溯，T10 非法时钟及校正、业务可继续而广告失证，T11 正常版本迁移及失败（若原范围要求，非首版热切），T12 真实微信 SDK 完播/早退、真实 onHide/onShow、Android/iOS 目标真机和可靠存储端口（商业化/发行门禁）。按真实前置选最少覆盖代表性故障/合法路径，观察实际存档/金币/鱼/配额/回执而非仅日志；不要求重建全独立抽象 oracle，但测试期望须独立于被测实现，不以自评代替独审。保留并执行适用既有有效生产回归，包括 BE009 246、R4 140、原 QA 探针；若旧断言确实与批准的简化规则冲突，另行列出冻结变更及批准后才更新，不偷偷删测试。核心业务失败、正常玩家收益异常、已确认进度损失、不可恢复卡死、广告启用后有效完播错误均阻塞对应阶段。未验证广告直接关闭，不将开发模拟当真实发奖。独审必须与实际设计/实现参与关系分离，按新任务固定候选授权。

### 4. 建议执行顺序与退出门禁

(1) RR4 S1 暂停交接：负责人通知本机 DeepSeek 停止，最后本地/未推送成果另行核对并按授权归档，不丢弃；(2) 负责人可独立授权 P0 工程运行，优先实际游戏截图和玩法缺口，非本轮实施；(3) 主控以 R4 与 BE009 冻结实际源码/原探针为基线形成短设计差异，列冻结冲突、A/B/C 合并测试、原18项延期/保留表；(4) 负责人批准替代范围及验收、明确原任务处置/冻结冲突、指定实施者和唯一文件白名单后方可开展最小修复；(5) 固定生产候选、独立业务审核、实际平台广告门禁和最终裁决；冻结/合并另授权。建议每轮只针对玩家损失，连续两轮同根因不收口则先评估简化/隔离/延期，非自动放行。P0 不依赖广告模型；P1–P5 路线见 PM-004。当前仅方案交付待裁决，不改变旧模型、生产、冻结、测试、配置或 FE/main；没有新代码候选、测试运行、独审结论。未同步本地成果未知；已知远端策略及暂停归档以外部读回核验。
