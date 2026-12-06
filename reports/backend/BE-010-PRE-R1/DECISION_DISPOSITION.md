# BE-010-PRE-R1 · 设计决议处置记录

- 依据：项目负责人对 BE-010-PRE 的审核结论与本轮授权。
- 状态口径：**APPROVED**=负责人已明确方向；**CONFIRMED**=确认原建议；**PENDING**=仍需负责人最终确认（不得标记为已批准）。

## 1. D-01～D-16 处置

| 编号 | 原问题 | 本轮处置 | 状态 | 落地影响 |
|---|---|---|---|---|
| **D-01** | 内部端口 `beginAd` 与"应用分配请求 ID + 先持久化 CREATED"冲突 | **采用 A**：正式播放端口使用公共 `AdProvider`；应用分配 `epoch:ad:nextSeq` 并先持久化 CREATED；退役 `beginAd` | **APPROVED** | `game-application` 装配 + BE-008 夹具/断言迁移（D-07） |
| **D-02** | `show()` 无接收时间/错误码 | **原则采用 A**：应用在回调到达点记录可信接收时间；现有 `AdProvider.show` + `ClockProvider` 在配合 D-17 后足够，**无需公共契约调整**；若 D-17 被否，则升级为 CONTRACT_BLOCKED 并采用 §CONTRACT_FEASIBILITY 的最小调整 | **APPROVED** | 应用侧 `AdPlaybackSession`/`AdArbiter` |
| **D-03** | 后台/离线回调一律失败 | **采用修订方案**：后台状态本身不是失败；有可信完成时间证据的明确成功回调，生命周期补算后正常发奖；仅无法验证时间时 `AD_TIME_UNVERIFIED` | **APPROVED（修订）** | 见 `CALLBACK_TIME_AND_ARBITRATION_SPEC.md` |
| **D-04** | 活动窗口是否含 COMPLETED | **采用 A**：`CREATED/SHOWING/COMPLETED` 均为活动窗口 | **APPROVED** | 准入与 `adOptions`/`BEGIN_AD` |
| **D-05** | 活动期间的命令准入 | **拟采用 C**：阻断全部玩家新写命令；允许已有自动钓鱼、内部奖励、tick、只读查询、生命周期。**以负责人最终确认为准** | **PENDING（产品选择）** | 见 `AD_COMMAND_ADMISSION_MATRIX.md`（R1 修订） |
| **D-06** | 终态字段严格性 | **有条件采用 A**：新增 `REWARDED⇒completedAt`、`FAILED⇒failureCode` 等；核查证明**真实历史存档无 ad request**，不拒绝原正式合法存档 | **APPROVED（条件已满足）** | 见 §2 兼容核查 |
| **D-07** | BE-008 旧阶段广告测试迁移 | **采用 A**：仅批准列明断言迁移；保留原冻结基线/原测试/历史结果；**本轮不改测试** | **APPROVED** | 见 `LEGACY_TEST_MIGRATION_PLAN.md` |
| **D-08** | 失败诊断码命名空间 | **采用 A**：广告失败用稳定内部 `Id`（`AD_EXPIRED/AD_UNAVAILABLE/AD_CANCELLED/AD_TIME_UNVERIFIED/AD_ABANDONED` 等），不新增公共 `ErrorCode` | **APPROVED** | `request.failureCode` |
| **D-09** | COMPLETED 与 REWARDED 提交方式 | **采用 A**：必须分别进行真实物理提交；可在同一逻辑处理批次内连续完成 | **APPROVED** | 事务边界/恢复测试 |
| **D-10** | 单条请求保留 | **采用 A**：保留最近一条请求，不新增历史集合 | **APPROVED** | `AdState` |
| **D-11** | GOLD 播放期间报告过期 | **确认 A**：领取资格以发起时为准；合法请求期间过期不影响按时完成的领取 | **CONFIRMED** | 报告保留/资格 |
| **D-12** | RESET 期间属性命令 | **采用 A**：阻断主动属性分配与普通属性重置 | **APPROVED** | 准入（D-05 C 已覆盖） |
| **D-13** | SPEED 已有加速倍率 | **确认 A**：保留原倍率，只追加时长 | **CONFIRMED** | `world.speedAt` 语义 |
| **D-14** | COMPLETED 旧配置缺失 | **采用 A**：冻结（`VERSION_UNSUPPORTED`），不按当前配置重算 | **APPROVED** | 恢复矩阵 |
| **D-15** | 有效结果优先于超时 | **批准业务目标**：有效接收结果优先；**不得破坏已冻结 FIFO**；实现方式见 D-17 | **APPROVED（目标）** | 仲裁任务模型 |
| **D-16** | 广告结果通知 | **采用 A**：现有订阅 + `ReadApi` 读取，不新增公共通知类型 | **APPROVED** | 前端消费 |

## 2. D-06 兼容核查（证据）

| 对象 | 事实 | 结论 |
|---|---|---|
| 真实 R1 历史存档 | `tests/backend/be-009/fixtures/r1-real-12-buy/save_slot_*.json` 的 `ads` 仅含 `lastTerminalSeq/nextOfflineExtensionMs/nextSeq/quotaDay/speedMultiplier/speedUntil/usedByDay`，**无 `request`** | 新增终态字段规则不影响真实历史存档 |
| BE-008 正式实现的存档 | `BEGIN_AD` 只交接协调器、不写 `ads.request`（BE8-ISS-07），故正式 BE-008 存档无请求 | 不影响 |
| BE-009 冻结夹具 | 仅 `retention.test.ts:58-61` 构造 `SHOWING`（非终态，直调 `trimSaveHistory`，不经过 `validateSaveState`） | 不触发新终态规则；不修改测试 |
| 终态请求夹具 | 全仓测试**未构造** `REWARDED/FAILED/CANCELLED` 请求 | 新规则不破坏现有测试 |
| 历史证据 | 不修改任何历史存档/日志 | 兼容性由代码与夹具事实证明 |

> D-06 条件满足：新增规则只约束新产生的终态请求；真实正式存档与现有测试均不受影响。

## 3. 新增最小裁决事项（尚未批准）

| 编号 | 事项 | 建议 | 不批准的后果 |
|---|---|---|---|
| **D-17** | **广告超时归属**：将 `AD_EXPIRED` 终态从 `game-core.world.expireRights` 迁移到应用层 `AdArbiter`（核心不再自动失败广告；仍处理 speed 到期与业务日）。目的是在不破坏 FIFO 的前提下兑现"有效结果优先" | 批准；属内部实现调整，不改公共契约/存档格式 | 若禁止，则 `AdProvider` 现有接口无法确定性兑现 D-15，需按 `CONTRACT_FEASIBILITY_REPORT.md` 升级为 `CONTRACT_BLOCKED` 并调整公共契约（`peekResult`/deadline） |
| **D-18** | **SHOWING 跨过期且平台 promise 未决时的 BAIT 预留**：冻结 `baitReservation` 对 pending 过期即释放。若随后收到"墙钟有效但逻辑已过期"的 BAIT 完成，且容量已被占用 | 正常路径在过期边界前处理有效回调；病态迟到有效 BAIT 若无法入账 → 确定性冻结（不静默少发/不超限） | 若不接受冻结，则需修改冻结 `baitReservation` 语义或新增持久化字段（更大的改动） |
| **D-19** | **后台可信完成时间的逻辑表示**：墙钟已证明有效，但无法精确还原逻辑接收时刻时的 `completedAt` 取值 | `completedAt = min(expiresAt, max(createdAt, cursorAtRecovery))`，附诊断 `AD_COMPLETION_TIME_INFERRED`；合法性由墙钟截止证据决定，夹取仅作表示，不用于合法化非法回调 | 若不接受，需持久化 wall/logical 锚点（schema 变更） |

> D-05、D-17 为实现前置；D-18/D-19 影响边界行为，建议一并裁决。未批准前不得进入 BE-010 编码。

## 4. 状态汇总

- **APPROVED/CONFIRMED**：D-01、D-02、D-03（修订）、D-04、D-06（条件满足）、D-07、D-08、D-09、D-10、D-11、D-12、D-13、D-14、D-15（目标）、D-16。
- **PENDING**：D-05 最终产品选择；D-17、D-18、D-19 最小裁决。
- 因此本轮最终状态为 `BE-010_PRE_R1_DESIGN_DECISION_REQUIRED`。
