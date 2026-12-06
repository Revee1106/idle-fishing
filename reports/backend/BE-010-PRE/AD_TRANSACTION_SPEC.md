# BE-010-PRE · 正式广告事务规范（AD-D01～AD-D06）

- 依据：`docs/interfaces/19-平台适配存档广告与版本接口.md` §8/§9、`17` CMD19、`18` §3/§6/§10/§11、`20` AD-T01～AD-T08。
- 标注约定：**【已批准】** 直接来自 15～23 号冻结文档；**【建议】** 本轮设计提出、尚未获负责人批准，登记于 `DESIGN_DECISIONS_REQUIRED.md`。
- **R1 修订（BE-010-PRE-R1）**：D03.2/D03.3/D04 已按 `../BE-010-PRE-R1/` 收口；冲突时以 R1 为准。权威：`CALLBACK_TIME_AND_ARBITRATION_SPEC.md`、`AD_TRANSITION_AND_REWARD_INVARIANTS.md`。
- **R2 取代（BE-010-PRE-R2）**：本文 §D03.2/D03.3 的时间判定已被 `../BE-010-PRE-R2/FINAL_CALLBACK_AND_TIMEOUT_SPEC.md` 取代；不再使用 `startedWallMs + requestTimeoutMs` 或夹取。R2 最终为 `BE-010_PRE_R2_CONTRACT_BLOCKED`。

---

## AD-D01 · 请求创建及外部播放（H04）

### D01.1 正式请求身份与锁定字段

**【已批准】**（19 §8.1）

- 请求身份由**应用层**分配：`id = `${saveEpoch}:ad:${ads.nextSeq}``，`seq = ads.nextSeq`，随后 `ads.nextSeq += 1`。
- 请求创建时锁定：

| 字段 | 来源 |
|---|---|
| `target` | 玩家命令参数（`SPEED/EXTENSION/RESET` 或 `GOLD{reportId}` 或 `BAIT{baitId}`） |
| `createdAt` | 命令生效后的已接受逻辑业务时间 `cursorMs` |
| `expiresAt` | `createdAt + config.ads.requestTimeoutMs` |
| `quotaDay` | `businessDay(createdAt)`（UTC+8） |
| `quotaGroup` | `SPEED/EXTENSION/RESET` 各自；`BAIT` 取 `config.ads.baitSupply[baitId].quotaGroup`；`GOLD` 无日配额（使用报告一次性键） |
| `configVersion` | 当前 `state.version.configVersion` |
| `reward` | `GOLD`：`report.adRewardGold`；`BAIT`：`min(supply.count, limit - stock - 有效预留)`；`SPEED/EXTENSION/RESET` 无 |
| `durationMs` | `SPEED`：`config.ads.speedDurationMs`；`EXTENSION`：`min(config.ads.extensionMs, 剩余空间)` |
| `status` | `CREATED` |

- 初始候选还必须把 `ads.nextSeq` 前进，并生成命令成功回执（`adRequestId=request.id`）。

### D01.2 BEGIN_AD 时序（建议实现形态）

```mermaid
sequenceDiagram
    participant UI
    participant Q as Application FIHO 队列
    participant R as SaveRepository(三槽)
    participant P as AdProvider(平台)
    participant Q2 as Application 内部回调任务
    UI->>Q: dispatch(BEGIN_AD, seq, expectedRevision)
    Q->>Q: 运行态/seq/revision/推进至当刻
    Q->>Q: 能力投影 isAvailable(target)（同步只读）
    Q->>Q: 无活动请求(CREATED/SHOWING/COMPLETED) + adBusinessQualification
    Q->>Q: 构造 CREATED + nextSeq+1 + 回执
    Q->>R: commit(CREATED)
    R-->>Q: COMMITTED
    Q-->>UI: Result<CommandReply{adRequestId}>（阶段=已持久化 CREATED）
    Note over Q: 释放队列后，在队列外启动 SDK
    Q->>P: show(requestId, target)（不 await 阻塞队列）
    Q->>Q2: 入队内部任务 persist SHOWING
    P-->>Q2: 回调 COMPLETED/CANCELLED/FAILED + 接收时刻样本
    Q2->>Q2: 采样接收时刻/校验 (见 D03)
    Q2->>R: commit(SHOWING 或直接 COMPLETED/终态)
    Q2->>R: commit(COMPLETED)
    Q2->>R: commit(REWARDED + 权益/配额/流水)
    Q-->>UI: subscribe(ApplicationUpdate) + read.adStatus()/read.reports()
```

关键顺序（**【建议】**，遵循 19 §6/§8）：

1. **必须在队列内**完成校验、请求构造、CREATED 持久化与回执。
2. `show()` 必须在 CREATED 提交成功之后、在**队列之外**调用，避免 SDK 等待阻塞业务队列。
3. `SHOWING` 在 `show()` 调用发起后作为独立内部任务持久化；**不得**把 SHOWING 当作"可重播"的授权。若极快回调先于 SHOWING 保存，允许 `CREATED→COMPLETED`，SHOWING 任务变为 no-op（R1 修订；见 R1 不变量 §1.2）。
4. 回调通过内部任务重新入队；队列外只做时钟采样与结果封装，不改业务状态。
5. 启动 SDK 前必须核对实例未销毁、epoch/generation 未变、`requestId` 仍为当前请求、运行态允许且请求仍为 `CREATED`；每个请求最多一次播放；命令重放（同 seq+hash）只返回存储回执，不再启动 SDK（R1 修订）。

### D01.3 命令成功回执的含义

- 成功回执表示：**请求已分配身份、`CREATED` 已持久化确认、SDK 启动已调度**。
- **不表示**：播放完成、观看成功、奖励到账。
- 奖励到账以 `REWARDED` 提交成功并经 `subscribe`/`read` 可观测为准。

### D01.4 启动失败与重放

- `show()` 抛错 / promise reject / 返回 `FAILED`：作为失败回调入队；若 `CREATED` 已持久化，需提交 `FAILED` 终态（释放预留、不扣配额、不发奖）。
- 若失败终态提交本身不确定：按 BE-009 恢复；恢复时 `CREATED/SHOWING` 无可验证完成 → `FAILED`，**不重播**（19 §8.2）。
- 命令 seq 重放：同 seq+hash 返回已存回执（`application.ts:708-728`），不新分配请求、不重复启动 SDK。
- 请求重放防护：`AdState.request` 单条 + `seq/lastTerminalSeq/nextSeq` 已在校验中强制（`save-validation.ts:151-165`）。

### D01.5 事务边界

| # | 事务 | 内容 | 持久化 |
|---|---|---|---|
| T1 | BEGIN_AD | 校验 + `AdRequest{CREATED}` + `nextSeq+1` + 命令回执 | 必须 COMMITTED 才启动 SDK |
| T2 | SHOWING | `request.status=SHOWING` | 独立提交；失败不重播 |
| T3 | COMPLETED | `status=COMPLETED, completedAt=receiptLogical` | 独立提交 |
| T4 | REWARDED | 权益 + 配额 + 终态 + 流水/统计/成就 | 原子提交 |
| T5 | 失败终态 | `FAILED/CANCELLED + failureCode + lastTerminalSeq` | 原子提交 |
| T6 | 超时 | `expireRights` 在 `expiresAt+1` 置 FAILED | 由推进事件提交 |

> **【建议】** `REWARDED` 可由 `COMPLETED` 同一逻辑批次连续提交，但仍必须分别产生可恢复的中间态，且 `COMPLETED` 不得携带奖励资产变化。

---

## AD-D02 · 成功记录及发奖（H05）

### D02.1 方案可行性

`CREATED → SHOWING → COMPLETED → REWARDED` 在现有契约下**可行**：

- `AdState.request` 可保留 `COMPLETED`，`save-validation.ts:160` 已要求 `COMPLETED ⇒ completedAt`。
- `completedAt ∈ [createdAt, expiresAt]` 已校验（`:159`）。
- `baitReservation` 已把 `COMPLETED` 视为仍预留（`start.ts:33-34,41-44`），奖励前空间不会被其他入库吞掉。
- `activeAdPending` 已把 `COMPLETED` 纳入版本迁移阻断（`save-migration.ts:97-100`）。
- `GoldEntry.reason` 已含 `'AD'`（`contracts.ts:110`）。

### D02.2 COMPLETED 的持久化内容

`AdRequest` 保持锁定字段不变，仅写：

- `status='COMPLETED'`
- `completedAt = receiptLogical`（见 D03）
- 不写任何资产、配额、报告标记、`lastTerminalSeq`、`REWARDED`。

### D02.3 发奖事务（REWARDED）

**【已批准】**（19 §8.3）+ **【建议】** 具体不变量：

一次原子提交必须同时包含：

1. 权益效果（按目标类型，见 `AD_REWARD_AND_RESERVATION_SPEC.md`）。
2. **成功配额**：`usedByDay[request.quotaDay][request.quotaGroup] += 1`；**GOLD 不计日配额**。
3. `request.status='REWARDED'`，`ads.lastTerminalSeq=request.seq`。
4. GOLD：`report.adClaimed=true`（`reward == report.adRewardGold`）。
5. GOLD：写**恰好一条** `GoldEntry{reason:'AD', delta=+reward, balanceAfter}`，并累加 `stats.goldIn`；不得写 0 值 AD 流水。
6. 合法成就/统计级联（复用引擎 FIFO 级联；配置禁止广告专属成就）。
7. `stateRevision += 1`（由提交路径统一处理）。

> 发奖**使用请求锁定值**，不重算报告净额/不重算供给量；`EXTENSION` 按当前剩余空间封顶（见 §4）。

### D02.4 发奖失败与不确定提交

- **确定失败**（如校验不变量不成立、配置不可解）：不得部分入账；保持 `COMPLETED`，进入冻结/诊断（`INVARIANT_VIOLATION` / `VERSION_UNSUPPORTED`），不得静默降级为零奖励。
- **不确定提交**：按 BE-009 §4 扫描确认。
  - 若确认 `REWARDED` 已落盘 → 采纳，**不重复发奖**。
  - 若确认未落盘且 `COMPLETED` 仍在 → 重新执行一次发奖（幂等由 `request.seq + lastTerminalSeq + status` 保证）。
- 禁止把"已观看"直接转为"已到账"；奖励只在 `REWARDED` 提交后发布。

### D02.5 重启恢复

- 加载/恢复后若 `request.status === 'COMPLETED'`：在开放玩家命令前，必须执行**一次**发奖任务。
- 发奖前不得进入 `RUNNING` 接受玩家资产命令；`COMPLETED` 视为未完成广告事务（与 `activeAdPending` 一致）。
- 若 `request.configVersion` 不可解 → `VERSION_UNSUPPORTED` 冻结；若 GOLD 报告缺失 → 候选非法（校验 `:161`），冻结而非发奖。

### D02.6 幂等与历史回执

- `adStatus()` 可重复读取 `REWARDED`，不触发发奖。
- 重复/迟到回调：`requestId` 不等于当前请求，或 `seq <= lastTerminalSeq` → 忽略（19 §8.2）。
- 命令重放：返回存储回执，不产生第二次请求或奖励。

### D02.7 奖励级联与金币流水

- GOLD 奖励写 AD 流水并进入统计与成就级联（同一候选事务）。
- 不得产生广告专属成就（配置 CFG08 禁止）。
- BAIT/SPEED/EXTENSION/RESET 不发金币流水；RESET 也不写金币流水（无扣款）。
- **R1 修订**：广告直接奖励（锁值）不等于整笔事务金币增量；合法级联可能追加金币/鱼饵/XP；AD 流水可能被 R5 同事务合法裁剪。验证方法见 `../BE-010-PRE-R1/AD_TRANSITION_AND_REWARD_INVARIANTS.md` §2。

---

## AD-D03 · 时间、超时及配额

### D03.1 时间来源

| 字段 | 来源 | 规则 |
|---|---|---|
| `createdAt` | 命令生效后的 `cursorMs` | 逻辑业务时间 |
| `expiresAt` | `createdAt + requestTimeoutMs` | 安全整数校验 |
| `completedAt` | 回调**接收时刻**对应的已接受逻辑时间 | 见 D03.2；必须 `∈[createdAt,expiresAt]` |
| `quotaDay` | `businessDay(createdAt)` | UTC+8，不随设备时区 |
| 奖励生效 | `REWARDED` 提交时的 `cursorMs` | 不追溯已结算区间 |

**不得**用原始 `Date.now()` 直接写业务字段（15 §3、19 §2）。

### D03.2 回调到达 vs 队列处理

**【已批准】**：回调有效性与"接收有效时刻"绑定；若在有效期内到达但队列稍晚处理，按记录的完成时刻判有效，不凭空延长（19 §8.2）。

**【已批准/R1 修订】**：回调有效性由**接收时刻的墙钟截止证据**决定，与队列处理时刻、后台/前台、锚点重建无关。原"后台/离线一律保守失败"废止。

1. 在 `show()` promise 的 `.then`（回调到达点，**队列外**）采样 `receivedWallMs` 与 `receivedMonoMs`，记录到内存播放会话。
2. `COMPLETED` 时间有效当且仅当：`receivedWallMs` 为合法非负安全整数、`>= startedWallMs`、`<= deadlineWallMs = startedWallMs + requestTimeoutMs`（**包含**），且未处于墙钟回拨。
3. 合法性仅由墙钟证据决定；`completedAt` 写逻辑时间并必须落在 `[createdAt, expiresAt]`。前台用单调锚点换算；后台/锚点重建时按 D-19 保守表示（`min(expiresAt, max(createdAt, cursorAtProcessing))`，诊断 `AD_COMPLETION_TIME_INFERRED`）。**不得**用夹取把非法回调变成合法。
4. 后台、前后台切换、锚点重建**本身不导致失败**；有可信证据的明确成功回调在生命周期补算后正常发奖。仅 `wallMs` 非法/回拨/无法验证时 `AD_TIME_UNVERIFIED`/`CLOCK_ERROR`。
5. `COMPLETED` 可晚于 `expiresAt` 才被处理（奖励可延迟），但 `completedAt` 不得越过 `expiresAt`；`COMPLETED` 不再受播放期限限制。

### D03.3 成功回调与超时同存的裁决

**【已批准目标 / R1 修订】**：有效成功回调优先于超时，且**不破坏已冻结 FIFO**。

- 到期边界：`completedAt <= expiresAt` 有效；超时从 `expiresAt + 1` 开始。
- 广告超时终态由应用 `AdArbiter` 负责（D-17，已采纳）；核心不再自动失败广告。推进越过 `expiresAt` 前先检查内存接收证据；`promiseState=PENDING` 时不写超时终态。
- 回调/看门狗作为内部任务**追加到队尾**，不插队玩家命令、生命周期、删除、恢复；"优先"通过"未决期间不提交超时 + 推进前检查已到证据"实现，而非重排队列。
- 只要存在可验证的墙钟有效成功回调，该请求必须完成并进入 COMPLETED/REWARDED；进程崩溃丢失回调则按 FAILED（无重播）。

### D03.4 到期边界

- 有效：`completedAt <= expiresAt`。
- 超时：从 `expiresAt + 1` 起判 `AD_EXPIRED`（与 `world.ts` 一致）。
- `createdAt <= expiresAt`；`requestTimeoutMs` 必须为正（配置校验）。

### D03.5 时钟异常

- 启动/恢复严格比较 `wall` 与 `highWater`；异常返回 `CLOCK_ERROR`（23 §3 C02）。
- 时钟冻结期间：不推进、不发奖、不刷新配额、不清故障标记；请求保留，恢复后按超时/有效规则处理。

### D03.6 配额与业务日

- 业务日固定 UTC+8（`config.ads.quotaTimezoneOffsetMinutes = 480`，21 §5）。
- **仅成功发奖**消耗配额；`FAILED/CANCELLED/超时`不消耗。
- 跨日成功计入**请求发起日** `request.quotaDay`（E10 / 19 §8.3）。
- 活动请求（含 `COMPLETED`）的发起日配额计数不得被日裁剪删除（`world.ts:79-82` 已保留 `activeDay`）。
- `quotaDay` 只前进不回退（`save-validation.ts:510`）。

### D03.7 BAIT 预留跨日与 COMPLETED

- **R1 修订（按冻结 `start.ts:30-48`）**：`CREATED/SHOWING` 在 `cursorMs > expiresAt` 后释放预留；**`COMPLETED` 无论是否超过 `expiresAt` 均持续预留**，直到 `REWARDED/FAILED/CANCELLED`。原"COMPLETED 或已过期 → 0"描述废止。
- 跨日不变（预留按请求状态判定，与会话日无关）。
- 日裁剪必须保留活动请求发起日计数，直至请求终止。
- SHOWING 跨过期但平台 promise 未决的 BAIT 边界见 R1 D-18。

---

## AD-D04 · 活动广告准入与资源预留

完整的 19 条 Command 逐项矩阵见 `AD_COMMAND_ADMISSION_MATRIX.md`。要点：

- **活动窗口（已批准 D-04）**：`status ∈ {CREATED, SHOWING, COMPLETED}`，直到 `REWARDED/FAILED/CANCELLED`。
- **允许（R1 修订，D-05 已批准 C）**：只读查询（无副作用、无 seq）、正常时间推进/tick、**已有**自动钓鱼与自动结算、自动出售、内部奖励/成就/补货（遵守预留）、平台生命周期 `onHide/onShow`、内部广告回调、合法历史命令幂等重放、BE-009 恢复/受控删除。
- **拒绝**：活动期间**全部玩家新写命令**（含 `START/STOP/RESUME_FISHING`、`CHANGE_SELECTION/REGION`、`RESTORE_PREFERRED_BAIT`、`SET_POLICIES`、`ALLOCATE`、`RESET`、`BUY`、`UNLOCK_REGION`、`EXPAND_*`、`SET_FISH_LOCK`、`SELL_FISH`、`BUY_TANK`、`UPGRADE_TANK`、`MOVE_FISH`、第二个 `BEGIN_AD`），返回 `AD_IN_PROGRESS`。
- **幂等重放**：同 seq+hash 的历史命令重放**优先于**活动窗口 gate，返回原存储回执，不判为新的活动期间写命令。
- **命令回执与 seq**：活动窗口内的正常业务拒绝保留已合法推进状态、消费 seq、记录拒绝回执（17 §1）。
- **BAIT 锁定值/预留**：创建时 `reward=min(supply.count, limit-stock-有效预留)`；所有真实入库路径（购买、自动补货、成就/事件/鱼饵奖励、离线检查点）都必须按同一 `baitReservation` 边界执行；`REWARDED/CANCELLED/FAILED` 释放预留（`REWARDED` 是"兑现预留"，不是"再扣预留"）。
- **GOLD 与报告保留**：活动 GOLD 请求（CREATED/SHOWING/COMPLETED）引用的报告不得裁剪（`save-retention.ts:51-57`）；`REWARDED` 后 `adClaimed=true` 方可进入正常裁剪窗口。
- **RESET 播放期间**：禁止 `ALLOCATE`/`RESET`/`CHANGE_SELECTION` 等改变属性或资产的操作；钓鱼继续；`unspent` 不参与返还，返还的是 `allocated`。
- **不新增经济规则**：所有数值/资格/公式沿用配置与 19 §8。

---

## AD-D05 · 生命周期、恢复及版本

详细矩阵见 `AD_RECOVERY_MATRIX.md`。原则：

- `CREATED`/`SHOWING` 跨进程退出 → 无可验证完成 → `FAILED`，**不重播**。
- `COMPLETED` 已保存未发奖 → 恢复后**发奖一次**，不重播 SDK。
- 发奖提交不确定 → 三槽扫描确认；已 REWARDED 不重发，未 REWARDED 重试一次。
- 迟到/重复/非当前回调 → 忽略。
- 前后台/离线：先完成生命周期补算/恢复，再处理奖励；权益自实际发奖时刻生效。
- 删除存档/新世代：旧请求与回调随旧 epoch 隔离；旧回调不得写入新世代。
- 实例销毁：回调任务检查 owner，已销毁不再写状态。
- 配置切换：`activeAdPending`（含 COMPLETED）阻断迁移；必须先发奖或失败终止；已生效 SPEED 保持锁定倍率至到期。
- 旧版依赖缺失：非终态请求的 `configVersion` 必须可解，否则 `VERSION_UNSUPPORTED` 冻结，不丢弃/不伪造。
- **不改变** BE-009 三槽协议、D03 首提交恢复、D04 兼容检查点、C04 边界。

---

## AD-D06 · 广告状态与事务不变量

详细见 `AD_PERSISTENCE_INVARIANTS.md`。总原则：

- **单状态验证**：`validateSaveStateWithIdentity` 的扩展，校验请求序号/锁字段/终态/报告/配额/权益范围。
- **相邻事务验证**：`validateSaveTransition` 的扩展，校验锁字段不可变、终态单调、`REWARDED` 与权益/配额/流水一一对应、保留预留边界。
- **复用而非重定义**：对象身份中的金币/坦克/离线会话/报告规则保持 BE-009 冻结；**广告请求使用 `ads.nextSeq`，不走 `nextObjectSeq` 对象身份规则**（两套水位独立）。
- 所有持久化采纳入口（普通 commit、pending 恢复、兼容检查点、迁移、adoptLoaded）都必须执行扩展后的状态与相邻事务校验。
