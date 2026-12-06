# FE-D04：存档、恢复与用户交互全流程矩阵（Save & Recovery UI Matrix）

本文响应 `FE-003-PRE` §8（FE-D04），逐项定义 BE-009 正式持久化接入后的 13 类核心用户流程、不变量约束与现有 UI 核查结论。

---

## 1. 13 类核心用户流程矩阵

| # | 流程场景 | 后端状态与持久化行为（BE-009） | 控制器行为（`FormalAppController`） | 可观察 UI 行为（`MainGameShellView` / 面板） |
| ---: | --- | --- | --- | --- |
| 1 | **首次启动与真实建档** | `load()` 确认空域 → `beginEpoch` → 写 `save_generation.json`、真实初始状态至 slot 0、回读校验、`save_history_meta.json`、清标 → `RUNNING / READY`（`physicalRevision=1`, `stateRevision=0`） | `initialize()` 共享并发 Promise，完成后全量从 `ReadApi` 投影；禁止初始化期间发业务指令 | 先显示 `boot` 路由，成功后切至 `home`（垂钓主面板），展示初始金币/装备/物理版本 `rev=1` |
| 2 | **正常购买、钓鱼、保存与重开** | 玩家命令（如 `BUY`、`START_FISHING`）与 `mustCommit` 结算经 `ThreeSlotSaveRepository.commit()` 轮转三槽并确认提交后发布回执；刷新重开 `initialize()` 读取最高已确认有效槽 | 单在途命令串行化；**仅在后端 `commit` 返回 `COMMITTED` 后**更新已确认余额/背包；重开后重新同步 `ReadApi` | 未确认前按钮置忙且不提前加钱/加饵；重开后金币、鱼饵、鱼获、等级、逻辑与物理版本与关闭前完全一致 |
| 3 | **前后台切换** | `onHide()` 推进前台时间并持久化离线会话 → `BACKGROUND`；重复 `HIDE` 无副作用 | `MainGameShellView.platformLifecycle` 先暂停 `GameForegroundTicker`，再调 `handlePlatformHide()` | 切后台停止前台 `tick`；切回前台恢复 `ticker` 并进入 `onShow()` |
| 4 | **离线结算与报告展示（D01 C01）** | `onShow()` 锁离线目标、分片补算、确认落盘 `OfflineReport` 后发布 `RUNNING/READY` + `STATE_CHANGED`；`onShow()` 返回 `Result<void>` | 收到 `ApplicationUpdate` 及 `onShow()` 结算后刷新 `read.reports()`（权威唯一来源）；查看/翻页/关闭报告纯只读 | `SaveAndReportsPanel` 展示离线报告明细（时长/尝试/金币/鱼饵溢出/广告锁值）；重复查看或重开均不二次发奖 |
| 5 | **存储不可用** | `FilePort` 抛 `STORAGE_UNAVAILABLE` 或 `SaveDomainLock` 缺失 → `FROZEN`（`IO_UNAVAILABLE` / `LOCK_UNAVAILABLE` / `PARTIAL_IO_UNAVAILABLE`），**绝不判为 `EMPTY`** | `canDispatchBusinessCommands = false`，`canRecoverStandard = true`（视具体 reason），`recommendedRoute = 'recovery'` | 强制切至 `reports`/`recovery` 视图，展示冻结原因、`confirmedFloor` 与可选只读备份；不自动建新号 |
| 6 | **存档损坏** | 三槽/历史全损报 `SAVE_CORRUPT` / `HISTORY_STATE_CORRUPT`；`TX_STATE_CORRUPT` 且有合格槽时附带 `corruptMarkerPreview` | 冻结全部业务命令；开放对应恢复或 `FROZEN` 态合法两步删除 | 展示损坏诊断与下限；无确认凭证时禁用损坏恢复按钮，不提供“强制清标绕过”按钮 |
| 7 | **存档版本不支持 / 迁移失败** | `VERSION_UNSUPPORTED` / `MIGRATION_FAILED` → `FROZEN` | 禁止写命令，不自动覆盖高版本存档 | 展示版本不支持/迁移失败提示；允许只读查看诊断或由玩家显式二次确认删除 |
| 8 | **时间异常（D01 C02）** | 启动/恢复/推进检测到墙钟 `< highWaterMs`（或超容差）→ `CLOCK_ERROR`；恢复返回 `{ outcome: 'FAILED', reason: 'CLOCK_ERROR' }` 且**不覆盖原 `persistence()` 冻结诊断与预览** | `lastRecovery.reason = 'CLOCK_ERROR'`；保留原 `corruptMarkerPreview` 与 `activeReconfirmationPreviewKey`；推进冻结期间不发收益 | 展示“设备时间异常，请校正时间后重试”；原冻结诊断与确认上下文保留；校正时间后可直接重试同一合法恢复 |
| 9 | **普通恢复（含 D03 首提交跨刷新恢复）** | `recoverSave({ mode: 'STANDARD' })` 锁内重扫、必要时执行零收益写验证检查点（首提交已确认仅清标失败推进至 `physicalRevision=2`）→ `RECOVERED_VALID` | 严格禁止用于 `TX_STATE_CORRUPT`；完成后刷新 `ReadApi`，**保留同一世代内仍有效的 `pendingRetryCommand`** | 恢复至 `RUNNING/READY` 后可继续操作，或对原未决命令调用 `retryPendingCommand()` |
| 10 | **受控损坏标记确认恢复（含漂移重确认）** | `recoverSave({ mode: 'CONFIRM_CORRUPT_MARKER', confirmation })` 锁内复核 7 字段绑定；状态漂移返回 `CONCURRENT_RECOVERY_STATE_CHANGED` + 新预览；无有效槽返回 `CORRUPT_MARKER_NO_VALID_SAVE` | 保持 FE-002-R1 `P1-03` 全链路校验：弹窗捕获不可变副本，漂移自动关闭过期弹窗并展示新预览要求重新核对 | 弹窗完整展示 domain、generation/epoch、verifiedRevision、marker/slots 摘要与警告；禁止篡改 token 或静默复用旧确认 |
| 11 | **两步删除确认（含 `FROZEN` 态与 FR-001 锁内有效期复核）** | `requestDelete()` 锁内采集 `evidenceHash` 签发一次性限时 `DeleteChallenge`；`confirmDelete(token)` 在锁内写墓碑前再查有效期与时钟回拨，过期/回拨返回 `CONFIRM_REQUIRED` 零删除；成功写墓碑并清旧槽后进 `DELETED` | 支持 `READY` 与 `FROZEN` 态发起删除；成功后调用 `revokeAllRetryContexts()` 清空全部旧世代重试句柄；失败清空已消费 challenge | 二次危险弹窗展示 domain/identity/revision/evidenceHash/expiresAt；返回 `CONFIRM_REQUIRED` 时提示过期并引导重新点击发起删除，不自动重试旧 token |
| 12 | **删除后显式新建游戏** | `DELETED + DELETED` 下重开 `initialize()` 仍返回 `DELETED` 不自动建档；仅玩家主动调 `startNewGame()` 才 `beginEpoch` 分配新世代新 epoch 并完成首提交 | `canStartNewGame` 严格仅在 `DELETED && DELETED` 为 `true`；新建成功后再次调用 `revokeAllRetryContexts()` 保证世代彻底隔离 | 强制停留在 `deleted` 状态页，仅 `BtnSaveStartNewGame` 可点击；点击后创建新世代进入 `RUNNING/READY` |
| 13 | **实例销毁与迟到结果** | `recoveryOwner.isDestroyed()` 触发：首写前返回 `CANCELLED_DESTROYED`（0 副作用）；已开始写则安全收尾返回 `COMPLETED_AFTER_DESTROY` | `destroy()` 置销毁标记、解绑订阅、撤销重试上下文；忽略所有迟到回调与状态发布 | 已销毁视图绝不重新激活或弹窗 |

---

## 2. 关键交互不变量核实

1. **物理 revision 与业务 `stateRevision` 严格区分**：
   - `player`/`commandMetadata().revision` 为业务 `stateRevision`（零收益恢复检查点、D03 首提交清标恢复、D04 兼容检查点**不递增**业务 `stateRevision`）；
   - `persistence.revision`（`READY` 态）为指定世代内的物理提交序号（每次真实落盘递增，如 D03 首提交恢复后物理版本为 `2` 而业务版本仍为 `0`）。
   - `SaveAndReportsPanel.ts:249,253` 已分列展示“逻辑版本：`rev=${s.revision}`”与“物理版本=`${per.revision}`”，符合 BE-009 语义。
2. **`SAVE_UNCERTAIN` → `recoverStandard` → `retryPendingCommand` 联动**：
   - 发生 `SAVE_UNCERTAIN` 时，后端冻结写入，前端 `FormalAppController` 将该命令登记为 `pendingUncertain = true`（权威未决记录最多 1 条），并按 FE-002-R5 规则用 `WeakMap<object, { record, kind }>` 维护全部等价句柄与信封；
   - 用户执行 `recoverStandard()` 恢复至 `RUNNING/READY`（同世代、同 epoch）后，控制器不撤销同世代有效未决记录；
   - 随后用户调用 `retryPendingCommand()`（或持有的任一合法等价句柄/信封）向 BE-009 幂等重放：若上次不确定写入实际已落盘，BE-009 返回缓存回执且**不二次扣费**；若上次未落盘，BE-009 执行并落盘一次。
3. **现有 UI 与确认弹窗充足性核查**：
   - `ConfirmDialog.ts` 与 `SaveAndReportsPanel.ts` 已具备保护鱼、损坏标记受控恢复（含漂移重确认）与两步删档弹窗及离线报告分页渲染；
   - **需在 FE-003 实施阶段微调的 3 处文案/交互**：
     1. 当 `confirmDelete` 返回 `CONFIRM_REQUIRED` 时，弹窗/面板明确提示“删除确认已过期或时钟异常，请重新发起删除”；
     2. 当 `lastRecovery.reason === 'CLOCK_ERROR'` 时，`SaveAndReportsPanel` 通过已有的 `formatSaveFailure('CLOCK_ERROR')`（已落入 `ERROR_CODE_TEXT.CLOCK_ERROR`）清晰提示校正设备时间，并保持恢复按钮与损坏预览可见；
     3. 去除 `SaveAndReportsPanel.ts`（`:81, :271, :307, :311`）与 `ErrorMessages.ts`（`:102`）中“待 BE-009 接入/H02 限制”的旧阶段静态提示（仅在 BE-009 集成版本更新）。
