# BE-010-R5-A2-F07-R4 · RV6 19 项发现追踪矩阵（CP0 建立）

- 固定候选（反例基线，不改写）：`b1531e9117e9c9fbc6562c6eb09fb63b1f0fdd7f`。
- 来源：RV1～RV6 主控预审事件（归档 `3d8cbfa` 及其历史链），逐项保留原编号、原等级与原证据引用。
- 本矩阵只做追踪与 CP0 状态登记；最终关闭由 GPT-6.2 主控复核，执行者自验不构成关闭。
- 等级沿用 RV6 汇总：8 项建议 P1、11 项阻塞 P2；去重后的根因归入 WP-A～WP-F。

## 1. 总览

| # | ID | 等级 | WP | CP0 状态 |
|---|---|---|---|---|
| 1 | RV1-P1-01 | P1 | A | `CP1_MODEL_FIXED`（`RV1-FIFO-01` + `RV1-FIFO-MUT-STALE`） |
| 2 | RV1-P2-01 | P2 | B | `CP1_MODEL_FIXED`（统一事务 + `TX-TAIL-01`） |
| 3 | RV1-P2-02 | P2 | A | `CP1_MODEL_FIXED`（MIGRATE 门禁 + INV-T16 强化；陈旧 restore 负控制检出） |
| 4 | RV2-P1-01 | P1 | C | `CP2_MODEL_FIXED`（入口样本同一性；`CP2-TARGET-*`） |
| 5 | RV2-P1-02 | P1 | D | `CP2_MODEL_FIXED`（异步来源身份；`CP2-ASYNC-ID-01`） |
| 6 | RV2-P2-01 | P2 | D | `CP2_MODEL_FIXED`（NEWGEN 全量清理；`CP2-NEWGEN-01`） |
| 7 | RV2-P2-02 | P2 | F | `CP4_ORACLE_EXTENDED`（T17/T18 + 合法中间态 + tail 覆盖；截断等价证明） |
| 8 | RV3-P2-01 | P2 | F | `CP4_ENUM_EXTENDED`（10 seeds / 50 万执行 / 四结果/RECOVER/DELETE/NEWGEN/CRASH；深度 6 样本） |
| 9 | RV3-P2-02 | P2 | A | `CP1_MODEL_FIXED`（单一 FIFO 执行者 + `FIFO-ORDER-01`） |
| 10 | RV3-P2-03 | P2 | B | `CP1_MODEL_FIXED`（`TX-AD-01/02` 合法中间态 + INV-T18） |
| 11 | RV3-P2-04 | P2 | F | `CP4_NONVACUOUS`（8 项定向探针 + 场景正向前提/合法对照；主套件正向 16/16） |
| 12 | RV4-P1-01 | P1 | C | `CP2_MODEL_FIXED`（建档门禁 + 零写入；`CP2-HIDEGATE-01`） |
| 13 | RV4-P1-02 | P1 | C | `CP2_MODEL_FIXED`（证据降级；`CP2-EVID-DEGRADE-01/LEGAL-01`） |
| 14 | RV4-P1-03 | P1 | D | `CP2_MODEL_FIXED`（孤儿 CREATED 有界终态；`CP2-ORPHAN-01`） |
| 15 | RV4-P2-01 | P2 | A | `CP4_MODEL_FIXED`（每次 SHOW 入队 + `POS-RETRY-CLOCK-01` 纠正重试） |
| 16 | RV4-P2-02 | P2 | E | `CP3_MODEL_FIXED`（业务日滚动；`CP3-DAYROLL-*`） |
| 17 | RV5-P1-01 | P1 | A | `CP1_FROZEN_COMPAT_SCENARIOS_PASS`（`FRZ-E/F/C-01`） |
| 18 | RV5-P1-02 | P1 | C | `CP2_MODEL_FIXED`（away 存活窗口；`CP2-AWAY-*`） |
| 19 | RV5-P2-01 | P2 | E | `CP3_DOCS_UNIFIED`（契约追踪修正 + 唯一入口/优先序） |

动态 RED 证据：`evidence/rv6-rework/cp0/rv6-cp0-probes.json`、`probe-run.log`、`model-tests.log`。CP1 模型修复与冻结兼容证据：`evidence/rv6-rework/cp1/rv6-cp1-verify.json`（10/10 场景通过；主套件 9/9）。CP2 时间/证据/异步证据：`evidence/rv6-rework/cp2/rv6-cp2-verify.json`（11/11 场景通过）。CP3 业务日/冻结关系证据：`evidence/rv6-rework/cp3/rv6-cp3-verify.json`（4/4 场景通过）。

## 2. WP-A 生命周期、FIFO 与恢复责任

### 2.1 RV1-P1-01（P1，RED_REPRODUCED_DYNAMIC）

- 原发现：旧 restore 在新 HIDE/SHOW 到达后仍完成 RESUME→CONCLUDE→MIGRATE，清除 tail 并发布 RUNNING；随后未消费 claim 在非法边界上开启新 offline/新额度。
- 原证据：`R5_B_DESIGN_BASELINE.md:155`、`BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md:110-111,147`、`STATE_TRANSITION_SPEC.md:135-142`、`r4-model.ts` 通知/ensureOwnership/resumeAdTime/推进/RESUME-CONCLUDE-MIGRATE。
- CP0 复现：探针 A 逐步快照（`migratePreVersion=6`、`restore.showVersion=4`、未消费 claim v5、`showTasks=[6]`；MIGRATE 后 tail 清除、RUNNING；DEQUEUE_HIDE 生成 `1:offline:2`，startedAt=4900）。
- 关闭条件（CP1）：tail 释放与 RUNNING 发布必须同时满足：当前生命周期版本匹配、对应恢复任务完成、全部相关 claim 合法处置、世界尾物理确认、迁移/广告顺序合规；新增独立 oracle 与负控制。合法对照：新 SHOW→合法 RUNNING→新 HIDE 正常建档。

### 2.2 RV1-P2-02（P2，STATIC_CONFIRMED）

- 原发现：规范/代码/oracle 不一致：restore 的 MIGRATE 先清 tail 再 runMigrate、再发布 RUNNING；INV-T14/T16 不校验当前版本/全部 pending claim/persistedThrough/持久化确认。
- CP0 证据：`r4-model.ts` MIGRATE 分支（`if (s.visible && !s.offline) s.tail = undefined; runMigrate(s); ...`）；`invariants.ts` INV-T16 仅检查清除后的 `visible/RUNNING/!offline`；探针 A 显示候选不变量 0 违例。
- 关闭条件（CP1）：统一规范/模型/oracle；迁移顺序、持久化确认与发布边界须有独立负控制（尾未持久化、版本不匹配、claim 未消费均须检出）。

### 2.3 RV3-P2-02（P2，STATIC_CONFIRMED）

- 原发现：DEQUEUE_SHOW 不检查既有 restore/pendingFinal，直接替换 `s.restore`；DEQUEUE_HIDE 也可在 restore 活跃时执行；无单一 FIFO 执行任务。
- CP0 证据：`r4-model.ts` DEQUEUE_SHOW（`s.restore = {...}`）、DEQUEUE_HIDE 无 FIFO 互斥；`STATE_TRANSITION_SPEC.md` §3。
- 关闭条件（CP1）：单一 FIFO 执行任务所有权；通知到达与任务开始分离；显式拒绝/不可达并行出队；保留真实同步通知窗口。

### 2.4 RV4-P2-01（P2，STATIC_CONFIRMED）

- 原发现：时钟纠正后的重复 SHOW 无合法重试出口：`enqueueShow` 仅在 `!visible` 时入队；CE-06 停在 `phase=ERROR`，recoverSave 只接受 FROZEN，TICK/CMD 被拒，永久阻塞普通命令/新广告。
- CP0 证据：`r4-model.ts` enqueueShow 可见性翻转条件；CE-06 场景终态（scenarios.ts）；固定 `application.ts:1365–1371` 重复 SHOW 仍入队尝试 restore。
- 关闭条件（CP1）：通知去重与恢复任务去重分离；时钟纠正后有界重试；不重复建档/报告/收益/额度。

### 2.5 RV5-P1-01（P1，COMPATIBILITY_PATH_IDENTIFIED）

- 原发现：候选把“同进程 RECOVER 永不合成 offline”扩大为普遍规则，与冻结测试 `:213–232`（failed HIDE→recover 需产生 offline 候选）及 `:298–329 realHide=false`（普通失败恢复需合成）冲突。
- CP0 结论：用恢复责任分类 A–H 精确共存（C/D→tail；E→claim 接管；F→冻结合成；A/B→原会话；H→已接受冷启动限制），无需修改冻结规则/原测试；详见 `RV6_CP0_FROZEN_COMPAT_ANALYSIS.md`。
- 关闭条件（CP1）：模型 `FRZ-E-01/FRZ-F-01/FRZ-A-01/FRZ-C-01` 场景分别证明与冻结断言一致；判别器与 oracle 独立可判定；CP4 与冻结测试逐字对照。

## 3. WP-B 物理事务与持久化确认

### 3.1 RV1-P2-01（P2，STATIC_CONFIRMED）

- 原发现：WORLD_ONLY/tail 的提交失败/不确定/隐藏交错未建模：模型 START 直接 `advanceWorldOnly` 并更新 `persistedThrough`；事件域只有 `FINAL_IO`；枚举只含 OK/UNCERTAIN_APPLIED。
- CP0 证据：`r4-model.ts` START 分支；`types.ts` 事件域；`enumerator.ts` FINAL_IO 候选；`engine-common.ts` `advanceWorldOnly` 无候选/确认分离。
- 关闭条件（CP1）：统一抽象事务模型（候选/写盘请求/结果/未确认/恢复裁决）；tail 推进失败不得提前更新 persistedThrough；四结果 + RECOVER VALID/NONE/CRASH 覆盖。

### 3.2 RV3-P2-03（P2，RED_REPRODUCED_DYNAMIC）

- 原发现：COMPLETED/REWARDED 在同一转换内完成（`processReceipt` 先 COMPLETED 后立即 REWARDED、`commitCompletedReward` 同时递增计数）；无广告两类提交结果事件；迁移直接修改 configVersion，无提交中 HIDE/失败交错。
- CP0 复现：探针 B：`RECEIPT` 后的首个 `TICK` 同时 `completed +1`、`rewarded +1`；候选不变量 0 违例（INV-T13 允许 `dr===dc`）。
- 关闭条件（CP1）：两次独立物理提交阶段、身份绑定、故障恢复、恰一次奖励 oracle；合法中间态（COMPLETED 已确认、REWARDED 未开始/失败/不确定）可表达且可恢复；迁移提交与 HIDE 交错。

## 4. WP-C 时间坐标、门禁与广告证据

### 4.1 RV2-P1-01（P1，STATIC_CONFIRMED）

- 原发现：恢复入口严格采样与首次 LOCK 采样分离；LOCK 用另一步 wall，不重验 highWater/startedAt；可低于 settledUntil 或扩大 OFFLINE 视界。
- CP0 证据：`r4-model.ts` START 校验当步 `w`；LOCK `min(w, deadline)` 不引用 `snapWall/已验证样本`；固定 `restoreForeground` 使用同一次入口采样。
- 关闭条件（CP2）：首次 target 锁定绑定同一合法采样证据（或等价性证明）；`target >= settledUntil`、`target <= deadline` 不可变；锁定间回拨/前跳负控制。

### 4.2 RV4-P1-01（P1，RED_REPRODUCED_DYNAMIC）

- 原发现：CE-07（C=1000、H=10000、tol=2000、首次出队 wall=7500）第一次应失败且零非法写入；候选直接建档并消费 claim，第二次 NO_TASK。
- CP0 复现：探针 C：HIDE 时 `H-w=3000>tol`；首次 DEQUEUE_HIDE 消费 claim（OWNED）并建档 `1:offline:1`；候选不变量 0 违例。
- 关闭条件（CP2）：所有建档路径保留冻结业务采样门禁（含 a 不可证明时的当步样本检查与零写入）；时钟纠正后合法重试完成建档；相邻合法对照。

### 4.3 RV4-P1-02（P1，STATIC_CONFIRMED）

- 原发现：已观察墙钟/单调交叉偏差 > tol 后，普通业务仍可继续，但广告证据未降级：`sampleClock` 不标记 broken、`adClockNow` 无墙钟交叉校验、`mapReceipt` 可用 PF 旧直线接受无墙钟回调并奖励。
- CP0 证据：`r4-model.ts` sampleClock/invalidateForeground/adClockNow/mapReceipt；`TIME_COORDINATE_PROOF.md` PF-1b/PF-5。
- 关闭条件（CP2）：业务采样与广告证据门禁分离；观察到失证即标记请求 lineage/broken、处置在途请求与看门狗；已登记回调优先且不可重解释；合法偏差对照。

### 4.4 RV5-P1-02（P1，STATIC_CONFIRMED）

- 原发现：SHOW 已通知、业务 restore 未完成时 away 证据仍有效（固定 `ad-time.ts:133–174`）；候选 `mapReceipt` 要求前台 PF 或后台 away，遗漏“可见但 restore 未完成、away 仍有效”的窗口，direct/provider 回调会被误判 `AD_TIME_UNVERIFIED`。
- CP0 证据：`mapReceipt` 分支条件、`resumeAdTime` 时序；冻结 `r4-time-evidence.test.ts:298–329` 在 final 提交屏障内投递回调并要求 `expiresAt−1/=/+1` 判定。
- 关闭条件（CP2）：平台可见性与证据责任分离；匹配恢复任务与 away 终止时刻；覆盖屏障前/中/后、双入口、合法与失证对照。

## 5. WP-D 异步身份与活性

### 5.1 RV2-P1-02（P1，STATIC_CONFIRMED）

- 原发现：RECEIPT/LAUNCH/WATCHDOG 不携带来源请求/epoch 身份；旧档请求 A→DELETE→NEWGEN→新档 B 活跃时，A 的延迟回调可被映射到 B 并奖励。
- CP0 证据：`types.ts` 事件域无来源身份；`r4-model.ts` RECEIPT 仅比较当前 request；`GEN-01` 仅覆盖新档无 session。
- 关闭条件（CP2）：异步事件绑定 epoch/requestId/任务所有者（必要时进程/世代）；旧来源在 B 活跃时拒绝且不影响 B 的计时/映射/奖励/session/watchdog；合法 B 回调对照。

### 5.2 RV2-P2-01（P2，STATIC_CONFIRMED）

- 原发现：NEWGEN 不清 `advanceLedger/basisLedger/notifications/hideQueue/showTasks/restore` 等运行历史；旧链与新链断裂，INV-T10 误报合法新档。
- CP0 证据：`r4-model.ts` NEWGEN 分支清理清单；`GEN-01` 终态残留旧 ledger。
- 关闭条件（CP2）：跨 epoch 清理或显式 epoch 作用域；旧队列/诊断/迁移请求归属明确；同档时钟世代变化不清配额/报告。

### 5.3 RV4-P1-03（P1，STATIC_CONFIRMED）

- 原发现：冷启动后遗留 CREATED 请求无合法 launch 所有者，永久 `AD_IN_PROGRESS`，阻断普通命令/新广告。
- CP0 证据：`r4-model.ts` CREATED/arbitrate 分支；固定 `concludeAdsOnRecovery` 对 CREATED/SHOWING 的 `AD_ABANDONED` 行为。
- 关闭条件（CP2）：区分同进程合法待启动任务与冷启动孤儿；有界终态出口；已登记回调与终结请求的边界；不阻塞新命令/广告。

## 6. WP-E 冻结业务规则与文档一致性

### 6.1 RV4-P2-02（P2，STATIC_CONFIRMED）

- 原发现：`quota.day` 只在 BEGIN_AD/奖励提交时更新，TICK/CMD/OFFLINE/WORLD_ONLY 等确认推进不滚动业务日；违反 `quotaDay = businessDay(cursor)`。
- CP0 证据：`engine-common.ts` `advanceTo` 不碰 quota；`r4-model.ts` quota 更新点；固定 `save-validation.ts:111–113`、`engine/world.ts:29–64`。
- 关闭条件（CP3）：所有合法确认推进同步滚动业务日；保留活动请求发起日与冻结裁剪；跨午夜无广告/活动广告/已完成未发奖/恢复/新档对照。

### 6.2 RV5-P2-01（P2，STATIC_CONFIRMED）

- 原发现：文档冲突：`CONTRACT_TRACEABILITY §2` 错写 `cursorMs<=deadline`；`LIFECYCLE §7` 旧“再合成”与新尾规则并存；`OPEN_DECISIONS §1` 混合 OBS-02 与已接受限制；微步骤统计 24 与实际 22；截断跳过与 EVIDENCE_BLOCKED 冲突；唯一入口/矩阵/验收不一致。
- CP0 证据：七份设计文档与实际模型/冻结源逐条对照（本次分析）。
- 关闭条件（CP3）：唯一权威入口与全部详细规范/矩阵/验收一致；错误条款标废止并给优先顺序；不新增第二权威入口；历史报告原样保留。

## 7. WP-F 独立 Oracle、负控制与组合验证

### 7.1 RV2-P2-02（P2，STATIC_CONFIRMED）

- 原发现（延续 MR2-P2-01）：创建时证据不完整（累计器以源等式替代、完整 acc 未表达）；ONLINE/AD_MAPPING 未被分段逻辑显式拒绝；ledger 截断直接 `continue`；INV-T15 未等价于冻结校验；分段端点存在性可被空洞报告满足。
- CP0 证据：`invariants.ts` 分段/创建时校验与 `:66` 截断跳过；`ReportRec` 不含完整 acc；探针 A/B 证明尾释放与两次提交盲区。
- 关闭条件（CP4，WP-F 贯穿）：oracle 独立前后态、完整源会话/分段/累计器/身份、截断 `EVIDENCE_BLOCKED`；合法中间态不误拒、未确认结果不提前当事实。

### 7.2 RV3-P2-01（P2，STATIC_CONFIRMED）

- 原发现：枚举事件域缺 DELETE/NEWGEN；FINAL_IO 仅 OK/UNCERTAIN_APPLIED；RECOVER 仅 VALID；无时钟回拨/mono reset 组合种子；无在途广告/已锁 offline/待确认提交/迁移种子；测试 eventMask 排除 FINAL_IO；必验深样本不含出队/提交。
- CP0 证据：`enumerator.ts` candidates/eventMask；`enumeration.json` 三组 nodeLimitHit=true。
- 关闭条件（CP4）：可达种子、事件域、调度、微步骤、剪枝依据；四种 IO、RECOVER VALID/NONE、DELETE/NEWGEN、CRASH、时钟边界、活动广告、在途 offline、已锁 target、FINAL/tail 待确认、两次提交中间态、迁移在途、重复/四次翻转；统计与截断如实披露。

### 7.3 RV3-P2-04（P2，STATIC_CONFIRMED）

- 原发现：正向触发仅终态谓词（T04 前提为假、T05/T12 空列表 every 恒真、T16 仅终态）；mutation 以任意断言失败即算检出，不能证明目标不变量被独立检出。
- CP0 证据：`negative-controls.ts` runPositives/runMutations 逻辑；探针 A/B/C 均 0 违例。
- 关闭条件（CP4）：每个 INV 的适用前提真实命中、目标 oracle 检出记录、预期拒绝码、零非法写入、合法后续行为；相邻合法对照；手工注入不得混入合法轨迹。

## 8. 历史关联（不重复计数）

- 原 MR2-P1-01 → RV2-P1-01/P2-02 覆盖；MR2-P1-02 → RV2-P1-02/P2-01；MR2-P1-03 → RV2-P2-02（身份部分）；MR2-P2-01 → RV2-P2-02。
- 原 MR3-P1-01 → RV5-P1-01 + RV1 系列；MR3-P2-01 → RV1-P2-01 + RV5-P1-01。
- 原 12 REV / 16 INV / G01–G10 状态沿 RV4（REV12 补充 RV5）保留；CP4 全量回归，不以新增场景替代原断言。
- OBS-01/02/03/OBS-REW-01、MODEL_PARTIAL、NOT_RUN、G01 历史授权缺口按原记录保留，本轮不关闭、不追溯治愈。
