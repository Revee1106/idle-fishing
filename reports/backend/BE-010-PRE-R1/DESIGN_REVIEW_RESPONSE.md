# BE-010-PRE-R1 · 审核意见回应

- 针对 BE-010-PRE 候选 `3b41078` 的审核结论与五项必修，逐项说明本轮处理。
- 权威修订文档：`CALLBACK_TIME_AND_ARBITRATION_SPEC.md`、`AD_TRANSITION_AND_REWARD_INVARIANTS.md`、`LEGACY_TEST_MIGRATION_PLAN.md`、`CONTRACT_FEASIBILITY_REPORT.md`。
- **R2 取代（BE-010-PRE-R2）**：本文的最终状态与 D-17/D-18/D-19 采纳结论已被 `../BE-010-PRE-R2/` 取代；R2 最终为 `BE-010_PRE_R2_CONTRACT_BLOCKED`。

---

## 必修一 · 后台回调与时间仲裁

**审核要求**：记录实际接收时刻而非处理时刻；后台/切换/锚点重建本身不导致失败；可信证据不因锚点变化失效；仅无法验证时 `AD_TIME_UNVERIFIED`；`completedAt` 合法；到期含 `expiresAt`；不夹取合法化；保留 BE-009 时钟规则；有限仲裁；保持 FIFO；不回退已确认终态。

**本轮处理**：

1. 新增 `CALLBACK_TIME_AND_ARBITRATION_SPEC.md`：
   - 定义墙钟截止证据 `deadlineWallMs = startedWallMs + requestTimeoutMs`，在 `show()` promise 结算点采样，**与队列处理时刻、前后台状态无关**。
   - `COMPLETED` 有效性：`wallMs <= deadlineWallMs`（包含），非法/回拨 → `AD_TIME_UNVERIFIED`/`CLOCK_ERROR`。
   - `completedAt` 表示：前台用单调锚点换算；后台用 D-19 保守表示；**合法性由墙钟决定，夹取仅作表示**。
   - 删除"后台一律失败"（D-03 修订）。
2. 新增仲裁任务模型（`AdPlaybackSession` + `AdArbiter` + 看门狗），并需要 **D-17**：广告超时终态从核心 `expireRights` 迁至应用，核心不再自动失败广告。
3. 九类场景（回调先到、超时先入队、提交等待中回调、前台→后台、后台完成、onShow 同刻、离线跨期、锚点重建、销毁/删除/新世代）逐条给出确定性裁决；FIFO 只追加、不插队。
4. 已同步修订：
   - `BE-010-PRE/AD_TRANSACTION_SPEC.md` §D03.2/§D03.3/§D04（就地 `R1 修订`）。
   - `BE-010-PRE/AD_RECOVERY_MATRIX.md` C-07。
   - `BE-010-PRE/ACCEPTANCE_MATRIX.md` M5-03/M5-04 并新增 M5-11～M5-14。

**结论**：D-17 已作为 D-15 的内部实现机制采纳；现有 `AdProvider/ClockProvider` 足够，无公共契约变更。若实现阶段发现核心不得退出广告自动超时，再升级为 `CONTRACT_BLOCKED` 并采用 `peekResult` 最小调整（见 `CONTRACT_FEASIBILITY_REPORT.md`）。

---

## 必修二 · 状态转换及预留

**审核要求**：CREATED 确认后才播放；说明 SHOWING 时机与极快回调；启动前核对实例/请求/生命周期；重放不重播；每请求最多一次播放；COMPLETED 独立提交；COMPLETED 后唯一正常终态 REWARDED；不得因发奖失败降级 FAILED；COMPLETED 不受播放期限；BAIT 预留持续；GOLD 报告不裁剪；修正 COMPLETED→FAILED 矛盾与 `baitReservation` 描述。

**本轮处理**：

1. `AD_TRANSITION_AND_REWARD_INVARIANTS.md` §1 给出唯一有效状态机：
   - 删除 `COMPLETED→FAILED`。
   - 增加 `CREATED→COMPLETED`（极快回调先于 SHOWING）。
   - `SHOWING` 为独立观测任务；极快回调时 no-op，不回退状态。
   - 启动前核对实例/epoch/generation/requestId/运行态。
   - 每请求一次播放；命令重放返回回执。
   - `COMPLETED` 独立物理提交；唯一正常终态 `REWARDED`；发奖失败保持 `COMPLETED` 并冻结/恢复。
2. `AD_TRANSITION_AND_REWARD_INVARIANTS.md` §1.5 按冻结 `start.ts:30-48` 实际行为更正：
   - `COMPLETED` 预留**不因过期释放**；仅 `CREATED/SHOWING` 过期释放。
   - 废止 PRE 文档中"COMPLETED 或已过期 → 0"的错误描述。
3. `BE-010-PRE/AD_STATE_TRANSITION_MATRIX.md` 已就地修订：删除 `COMPLETED→FAILED`，更新状态字段表与预留列。
4. `BE-010-PRE/AD_REWARD_AND_RESERVATION_SPEC.md` §3 已就地更正预留语义。
5. GOLD 报告保留：`save-retention.ts:51-57` 已覆盖 CREATED/SHOWING/COMPLETED；文档确认。

---

## 必修三 · 事务不变量与奖励级联

**审核要求**：区分广告直接奖励、合法级联、普通推进、合法裁剪；不得把广告奖励等同整笔金币增量；GOLD 直接奖励=锁值且一条 AD 流水；统计与整体一致；级联用正式引擎；留存符合 R5；AD 流水可能被合法裁剪；不能放弃可验证性；给出输入/变换/输出；不足时提交最小内部验证方案；不得扩大为永久全量账本；补六类测试。

**本轮处理**：

1. `AD_TRANSITION_AND_REWARD_INVARIANTS.md` §2 定义 `T_ad`（输入前态 → 确定性变换 → 输出候选），明确四类变化分离。
2. GOLD：直接奖励 = `request.reward`；恰好一条 AD 流水**创建**；可被 R5 同事务裁剪；统计与完整事务一致。
3. 可验证性：推荐 **`AdRewardRecomputeVerifier`**（确定性重算 + 精确比较，类似 BE-009 D04 检查点），不新增持久化字段、不做永久全量账本；退化组合校验（AD 条目存在或 R5 后缀+余额连续）作为成本妥协。
4. 补充测试规格 RC-01～RC-06（成就金币、鱼饵/XP 级联、容量 1/2/3、AD 流水被裁剪、失败/取消与结算同批、非广告变化不误判）。
5. `BE-010-PRE/AD_PERSISTENCE_INVARIANTS.md` 已就地修订 T-AD-05/T-AD-10，删除"`after.gold-before.gold==reward`"。

---

## 必修四 · 离线扩展不变量

**审核要求**：维持 19 规则；发奖按当前永久额度与剩余空间封顶；离线会话总额度不超上限并一次性消耗；不得新增"升级即裁剪已存临时额度"；不得把合法升级判为损坏；修订 S-AD-17；增加升级前后/消耗/迁移对照。

**本轮处理**：

1. `AD_TRANSITION_AND_REWARD_INVARIANTS.md` §4：
   - 保留 `min(maxOfflineMs - permanentNow, old + duration)` 与 `allowance=min(permanent+extension,max)`、一次性消耗。
   - **废止** S-AD-17 的 `nextOfflineExtensionMs <= maxOfflineMs - permanentNow`（升级后误判）。
   - 保留 `0 <= nextOfflineExtensionMs <= maxOfflineMs`（S-AD-14）。
   - 增加"请求前/播放中升级/发奖后升级/下次离线/配置迁移"对照表。
2. `BE-010-PRE/AD_PERSISTENCE_INVARIANTS.md` 已就地修订 S-AD-17。
3. 明确：若未来要"持续额度归一化/升级即裁剪"，必须另行产品裁决；本轮不采用。

---

## 必修五 · 命令准入及历史测试迁移

**审核要求**：按最终 D-05 更新 19 类矩阵；合法历史命令幂等重放不得误判；保持序号/回执/拒绝协议；自动补货/事件/成就遵守预留；D-07 提供精确断言变更表；本轮不改测试；D-06 核查真实旧档/合成夹具/真实历史区别。

**本轮处理**：

1. `BE-010-PRE/AD_COMMAND_ADMISSION_MATRIX.md` 已按 **D-05 C（已批准）** 更新：阻断活动期间**全部 19 类玩家新写命令**；允许已有自动钓鱼、自动出售、自动补货、事件/成就奖励、tick、只读查询、生命周期与合法幂等重放。
2. 明确幂等重放优先于活动窗口 gate：同 seq+hash 返回存储回执，不返回 `AD_IN_PROGRESS`；新命令才受 gate 约束。
3. 自动补货/事件/成就继续遵守 `baitReservation`。
4. `LEGACY_TEST_MIGRATION_PLAN.md` 提供 M-01～M-12 精确表（文件:行、旧断言、旧语义、新预期、依据、保留验证、历史影响）；本轮不改测试。
5. D-06 兼容核查：真实 R1 存档无 `ads.request`；BE-008 正式实现不持久化请求；现有测试无终态请求 → 新规则不拒绝真实合法存档。

---

## §8 设计一致性（七类冲突）

| 冲突 | 统一后唯一预期 | 处理位置 |
|---|---|---|
| 后台回调一律失败 vs 正常恢复发奖 | 后台不是失败条件；墙钟证据有效即发奖 | 仲裁 spec §1.4/§4；PRE D03.2/C-07/M5-04 修订 |
| COMPLETED→FAILED vs 保留完成权益 | 删除 COMPLETED→FAILED；发奖失败保持 COMPLETED 并冻结 | 不变量 §1.1/§1.4；状态矩阵修订 |
| 活动命令允许范围不一致 | D-05 C：阻断全部玩家新写；仅自动钓鱼/内部/查询/生命周期 | 准入矩阵（R1 修订） |
| COMPLETED 过期后预留是否释放 | COMPLETED 预留持续至发奖；仅 pending 过期释放 | 不变量 §1.5；奖励 spec §3 |
| 精确广告奖励 vs 合法级联金额 | 直接奖励=锁值；整笔含合法级联；确定性重算验证 | 不变量 §2 |
| 完整新增流水 vs 有限留存流水 | AD 流水可被 R5 裁剪；验证接受合法裁剪 | 不变量 §2.3 |
| 日配额合法裁剪 vs 历史连续性 | 只保留当前/前一日/活动发起日；不要求完整历史 | 不变量 §5；状态矩阵 §5 |

详细对照见 `DESIGN_CONSISTENCY_CHECK.md`。

---

## 最新授权九项必修映射

| # | 必修事项 | 解决位置 |
|---|---|---|
| 1 | 后台回调可信时间证据及超时仲裁 | `CALLBACK_TIME_AND_ARBITRATION_SPEC.md` §1～§4（墙钟截止证据、AdArbiter、九场景） |
| 2 | COMPLETED 不得降级为 FAILED | `AD_TRANSITION_AND_REWARD_INVARIANTS.md` §1.1/§1.4；PRE 状态矩阵 S7 |
| 3 | COMPLETED 超过原播放期限仍保留 BAIT 预留与 GOLD 报告 | 同上 §1.3/§1.5；PRE `AD_REWARD_AND_RESERVATION_SPEC.md` §3；`save-retention.ts` 规则 |
| 4 | 广告直接奖励与合法成就级联的事务验证 | 同上 §2（`T_ad`、`AdRewardRecomputeVerifier`、RC-01～RC-06） |
| 5 | BE-009 有限流水裁剪与广告奖励验证兼容 | 同上 §2.3/§2.4（AD 流水可裁剪、后缀/余额连续）；M8-11 |
| 6 | 离线临时额度与后续等级提升的合法关系 | 同上 §4（废止过严 S-AD-17；升级不裁剪）；M7-09/M7-10 |
| 7 | 全部玩家新写命令的统一准入规则 | PRE `AD_COMMAND_ADMISSION_MATRIX.md`（19 条，D-05 C）；不暂停挂机 |
| 8 | 历史测试迁移与合法旧档兼容 | `LEGACY_TEST_MIGRATION_PLAN.md` M-01～M-12；D-06 兼容证据 |
| 9 | 全部设计文档之间的规则一致性 | `DESIGN_CONSISTENCY_CHECK.md`（七类冲突统一） |

## 结论

- 五项必修及最新九项必修均已处理；D-01～D-16 已全部处置。
- **D-03/D-05 已由负责人正式批准**；D-02/D-06/D-07/D-15 的附加约束继续有效。
- **D-17**（广告超时归属）、**D-18**（SHOWING 迟到有效 BAIT 边界）、**D-19**（后台完成时间表示）作为内部设计机制采纳，不改公共契约/持久化格式/版本。
- R1 曾判定 **`BE-010_PRE_R1_DESIGN_READY_FOR_REVIEW`**；该状态已被 **BE-010-PRE-R2** 取代（R2 判 `CONTRACT_BLOCKED`）。D-17/D-18/D-19 的采纳已撤销。
