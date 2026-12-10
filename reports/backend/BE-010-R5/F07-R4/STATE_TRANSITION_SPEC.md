# BE-010-R5-A2-F07-R4 · 状态与事件转换规范（R5-B 待审批设计详细算法）

- **地位**：唯一设计入口 [R5_B_DESIGN_BASELINE.md](../R5_B_DESIGN_BASELINE.md) 引用的详细算法说明；不另立竞争权威。
- **实现参照**：`model/src/r4-model.ts`（可执行候选参考模型）、`model/src/engine-common.ts`（容器操作）、`model/src/invariants.ts`（独立判定器）。
- **基线**：R3 设计候选 `71fd39334a3b7da2ac527095d08a06cd82634ef2`；R4 参考源码 `5d380120cdb4b39801c2265f0858feb801f1a508`（BE-010 R4）、BE-009 冻结 `03c64fc6e1057c9cee8c813450d1b43b447384f4`。
- **状态**：`BE-010_F07_R4_DESIGN_CANDIDATE`（待独审；非冻结、非 R5-B 实施）。

---

## 1. 坐标与类型（模块 A）

| 坐标 | 定义 | 来源 | 禁止 |
|---|---|---|---|
| `MonoMs` | 平台单调毫秒，进程世代 `monoGen` 内可比 | `ClockProvider.monotonicNowMs` | 与墙钟/业务游标直接相减 |
| `WallMs` | 平台墙钟毫秒 | `ClockProvider.wallNowMs` | 未过门禁即作为广告证据 |
| `LogicalMs`（广告）`L` | `L(m) = L0 + (m - m0)`，每个基座世代精确 | PF 基座 / `adBasis` / 精确 `C==w` | 用业务 `C` 冒充 `L` |
| `BusinessMs`（业务）`C` | `state.cursorMs`，不倒退 | 已确认物理提交 | 回滚、篡改、回写历史报告 |
| `Δduration` vs `timestamp` | 窗口/时长只用同轴差；时间戳只在同轴比较 | — | 跨轴比较（R3 REV-02B 缺陷） |
| `e0` | `e0 = L0 - w0`，显式保存 | 基座建立时 | 假定 `e0=0`；扩大 `tol` |

配置：`tol = clockToleranceMs`（fixture 2000，不扩大）、`timeout = ads.requestTimeoutMs`（fixture 60000）、额度 `allowance`、`maxMs`。所有值取自冻结配置；模型参数化，不写死正式数值。

## 2. 状态域

### 2.1 生命周期八维（与 LIFECYCLE_TRANSITION_DESIGN §1 一致）

1. `platformVisible`（通知同步翻转）。
2. `Notification = {version(仅翻转递增), kind, mono, wall, logical?}`；通知队列保序。
3. `restore.step ∈ {START, SYNTH, LOCK, ADV_OFFLINE, ADV_WORLD, FINAL, RESUME, CONCLUDE, MIGRATE}`：restore 不是原子操作，每个子步骤可被新通知插入。
4. `cursor/highWater`：已确认物理状态。
5. `offline {id, startedAt, allowance, deadline, settledUntil, target?}`。
6. `persistence ∈ {READY, FROZEN(reason)}`；`clockFrozen`。
7. `claims[]`：HIDE 责任记录 `{version, a?, wall, mono, consumed, outcome}`；`hideQueue` / `showTasks`：FIFO 任务；`lastCompletedShowVersion`。
8. `time: {mode ∈ PF|BA|UN, active?, suspended?, away?, anchors[], gen, fallback?}` 与 `basisLedger`。
9. `reports[]`：`{id, startedAt, endedAt, deadline, adRewardGold(锁值), claimExpiresAt, adClaimed}`；`claimExpiresAt - endedAt = ads.goldClaimWindowMs`。
10. **最小资格状态（MR-P2-03）**：`quota {day(业务日高水位，只前进), usedByDay{day → {SPEED:n}}}`；`quotaDay = businessDay(C) = floor((C + quotaTimezoneOffsetMinutes*60000)/86400000)`（E10 固定 UTC+8）。SPEED 按**发起日**计数并受 `speedDailyLimit`；GOLD 以 `reportId` 一次性键（`adClaimed`）且**不占**日配额；GOLD 资格以发起时业务 `C` 为准（D-11：`claimExpiresAt > C`）。

### 2.2 广告请求

`request {id(epoch:ad:seq), status(CREATED→SHOWING→COMPLETED→REWARDED | FAILED/CANCELLED), createdAt, expiresAt, born ∈ PROVEN|CURSOR, anchor?, createdMono, broken?, quotaDay, completedAt?, failureCode?, mappingSource?}`；`session {settled, startedMono, startedWall}`；`receipt/pendingReceipt {mapping(登记固定), highWater}`；`watchdog {dueMono}`；`rewards {gold, quota, completed, rewarded}` 摘要计数。

### 2.3 内存来源账本（不持久化）

`advanceLedger {from, to, mode ∈ ONLINE|OFFLINE_REPORT|WORLD_ONLY|AD_MAPPING}`（`CREATE/ADOPT` 预留）；`basisLedger {gen, source, oldL, newL, atMono, C}`。两者仅是 `explainAhead` 的来源证据，**不是** `realCovered`。

## 3. 事件域与 FIFO 规则

| 类别 | 事件 | 备注 |
|---|---|---|
| 通知（同步） | `HIDE(m,w)` / `SHOW(m,w)` | 翻转 `visible`/`version`；HIDE 建 `claim` 与（PF 时）`away`；SHOW 记录 `b` 并压入 `showTasks` |
| 外部命令 | `TICK` / `CMD` / `BEGIN_AD(target)` | 仅 `RUNNING + READY + 队列空` 时执行；活动广告期间 `CMD` 返回 `AD_IN_PROGRESS`（D-05） |
| 广告平台 | `LAUNCH` / `RECEIPT(result,m?,w?)` / `WATCHDOG(due)` | `RECEIPT` 登记时**同步固定** `mapping`（INV-T08） |
| 队列微步骤 | `DEQUEUE_HIDE` / `DEQUEUE_SHOW` / `RESTORE_STEP` | restore 子步骤显式可达 |
| 恢复 | `RECOVER(recovered)` / `CRASH` | 同进程恢复 / 冷启动；冷启动不继承任何内存证据 |
| 治理 | `MIGRATE` / `DELETE` / `NEWGEN` | 迁移为显式请求；删除/新世代隔离 |

FIFO：命令在队列非空时拒绝 `BUSY`（等价于真实 FIFO 中排在任务之后）；通知可在 restore 子步骤之间到达（模型以事件序表达，审核反例 `commit(final)` 期间 HIDE 对应 `FINAL` 后 `!visible` 分支）。

## 4. 关键转换

### 4.1 采样与推进 `sampleClock(m,w)`

1. 安全整数校验；BE-009 在线门禁：`H - w > tol → CLOCK_ERROR`（业务阻断，原样）。
2. PF：`m < active.m` 时 `invalidateForeground(m)`（关闭 active 世代、清 `suspended`、在途 PROVEN 请求 `broken=true`、`mode=UN`、`fallback={C,m}`）。
3. PF：`target = max(L(m), C)`；UN/BA：`target = max(fallback.C + (m - fallback.m), C)`。
4. 命令/`TICK` 在任务入口固定 `(m,w)`；推进到 `target` 后创建广告**使用入口样本**（REV-09）。

### 4.2 HIDE 通知（`onHide`，同步）

- 仅当 `visible=true` 翻转：`visible=false; version++`。
- PF 且样本可采纳（`m≥m0 ∧ H-w≤tol ∧ |Δm-Δw|≤tol`）：`a=L(m)`；`suspended=active`；`away={startedAt:a, startWall:w, startMono:m, claimVersion}`；关闭 active；`mode=BA`。
- PF 但样本不可采纳：`suspended=active`；`away=undefined`；关闭 active；`mode=BA`。
- 其余（BA/UN）：保持首条 `away`（不覆盖）；`mode` 不变。
- 记录 `claim{version, a?, wall, mono, consumed:false}`；`hideQueue++`。通知期**不做**跳过判断，不替换为空操作。

### 4.3 `hideTask`（`DEQUEUE_HIDE`）——责任判定 `ensureOwnership`

```
ensureOwnership(claim, bShow, showDone=false):
  FROZEN → FROZEN（claim 保留）
  offline 存在:
      offline.startedAt <= C            → OWNED（复用；业务轴）
      offline.startedAt >  C:
          explainAhead(C, offline.startedAt)=UNEXPLAINED → AHEAD
          否则 → OWNED
  真实零（仅 L 轴）：claim.a 与 bShow 均可证明且 bShow <= claim.a → ZERO
  a 可证明:
      a > C: BE-009 当次采样门禁（H-wX>tol → CLOCK_ERROR，claim 保留）→ runAdvance(a,'ONLINE')；start=a
      a < C: explainAhead(a, C)=UNEXPLAINED → AHEAD；否则 start=C
  a 不可证明:
      diag HIDE_SAMPLE_UNPROVEN；start=C（不做 ONLINE、不用 sampledWall 当起点）
  openOffline(start=C 或 a)（BE-009：startedAt<=settledUntil<=cursor）
```

- `explainAhead(a,C)`：仅接受 ①已提交报告覆盖 `[a,C]`；②`advanceLedger` 连续链（`OFFLINE_REPORT/WORLD_ONLY/AD_MAPPING`，`ONLINE` 仅作为已记账在线推进）；③`basisLedger` 最近一次把 `L` 从 `≥C` 降到当前值的合法投影且其后 `C` 未动。**数值 `δ/e0` 匹配本身不是来源**。
- `AHEAD` → `AHEAD_UNEXPLAINED`：不建档、不改 `C`、不改报告；`freeze(SAVE_UNCERTAIN)`；进程内 `recoverSave` 返回 `PENDING_RECOVERY_REQUIRED`，不静默恢复（R3-P2-01 保留）。

### 4.4 `showTask`（`DEQUEUE_SHOW`）——接管与恢复

1. 对每个 `claim.version < vShow` 且未消费的 claim，以**同一** `ensureOwnership` 接管（`showDone` 语义被**删除**——REV-01 修复）；`AHEAD` → 冻结；`CLOCK_ERROR` → 保留给下一次 SHOW（重试重新采样——REV-07）。
2. 正式端口进入 `restore` 子步骤机；自定义端口仅执行 `resume`（`C==w` 精确证明在此前 `BEGIN_AD` 内完成，见 §4.6）。
3. `restore` 子步骤（正式端口）：
   - `START`：**零回拨门禁** `w >= highWater`（否则 `CLOCK_ERROR`、`phase=ERROR`、`clockFrozen=true`、offline 保留）；冷启动合成 `openOffline(C)`。
   - `LOCK`：**结算视界单调锁定（MR-P1-01）** `target = max(target_prev, min(w, deadline))`：首次为 `min(w, deadline)`；同一未完成 restore 被 `HIDE` 中断后会话保留，下一次 `SHOW` 恢复时必须把视界**向前扩展**到本次采样（不超 `deadline`、不回退）。旧行为（锁定一次后不再更新）仅保留为负控制 MUT-10。
   - `ADV_OFFLINE`：结算 `[C, target)`；**管线中途到达的 `SHOW` 采样参与视界（MR-P1-01）**：对 `startedAt < wall ≤ 本次采样 w` 的后台期 `SHOW` 通知，`target = max(target, min(wall, deadline))` 后再推进——保证第二段后台区间由 `OFFLINE_REPORT` 覆盖（所有权矩阵 §5.4“OFFLINE 至 deadline，其后 WORLD_ONLY 至 b”），合法恢复尾仍为 `WORLD_ONLY`。`!visible` → `BACKGROUND`（保留 offline，责任在会话内，下一次 SHOW 继续）。
   - `ADV_WORLD`：`worldAtSample = snapWall + (m - snapMono)`；`worldTarget = max(C, worldAtSample)`；`adBasis` 仅当 `worldTarget==worldAtSample ∧ |w-worldAtSample|≤tol`；`!visible` → `BACKGROUND`。
   - `FINAL`：
     - **可见**：生成报告 `{startedAt=session.startedAt, endedAt=C, deadline, adRewardGold 锁值, claimExpiresAt=C+goldClaimWindowMs, adClaimed=false}`，删除 `offline`；报告不可变、不可重叠、不可回写。
     - **隐藏（REW-01 候选修订，待主控/设计负责人复核）**：**不得**终结区间——保留会话与 `offline` 责任 → `BACKGROUND`；其后 `HIDE` 复用同一会话，下一次可见恢复时把两段后台合并为**一份**非重叠报告（与 CE-10 冻结语义一致）。旧行为（隐藏态清会话并出报告）保留为负控制 MUT-09。
   - **结算覆盖断言（MR-P1-01，独立 oracle INV-T10）**：报告的 `[startedAt, endedAt]` 必须被留存 `advanceLedger` 精确平铺（无空洞、无重叠）；报告中最新 `SHOW` 墙钟采样之前（且 ≤ `deadline`）的后台段必须由 `OFFLINE_REPORT` 覆盖；`WORLD_ONLY` 只允许作为 SHOW 之后的恢复尾。仅断言报告 `startedAt/endedAt` 不构成结算覆盖证明。
   - `RESUME`（**先于 CONCLUDE**——REV-08 修复）：`resumeAdTime(vShow, m, w, adBasis)`。
   - `CONCLUDE`：广告仲裁（§4.8）。
   - `MIGRATE`：仅当 `migrateRequested`；门控见 §4.11（不因 REW-01 修订改变冻结迁移门控）；`phase = visible ? RUNNING : BACKGROUND`。

### 4.5 `resumeAdTime`（基座恢复）

`source = basis ?? active ?? suspended`；`project(source,m,w)` 要求 `m≥source.m ∧ H-w≤tol ∧ |Δm-Δw|≤tol`：
- 成功且（`basis` 提供或当前无 active）→ 关闭旧世代，`active={L,m,w}`，`anchors.push(gen)`，`mode=PF`；`basisLedger` 记录。
- 失败 → `suspended=source`、`mode=UN`、`fallback={C,m}`。
- 匹配的 SHOW 完成业务转换时清除 `away`；不匹配版本不执行（showTask 版本仲裁只影响恢复/接管，不影响已建档责任）。

### 4.6 `BEGIN_AD`（请求创建、出生证据、首建对齐）

0. **资格门控（MR-P2-03，冻结经济；拒绝时零写入）**：业务日 `day = businessDay(C)`（UTC+8）；`day < quota.day` → 拒绝（日期高水位不可回退）；SPEED：`usedByDay[day].SPEED < speedDailyLimit` 否则 `AD_LIMIT`，接受时 `quota.day = max(quota.day, day)`；GOLD：必须携带 `reportId`，报告存在且 `adRewardGold>0`（否则 `AD_UNAVAILABLE`）、`!adClaimed`（否则 `ALREADY_CLAIMED`）、`claimExpiresAt > C`（否则 `AD_EXPIRED`），锁定 `reportRef/goldReward`；模型仅建模 SPEED/GOLD 两类资格，BAIT/RESET/EXTENSION 组配额标 `MODEL_PARTIAL`（R5-B 验收）。
1. 入口样本 `(m_b,w_b)` 在 `runAdvance` **之前**采样（`createdAt` 与 `adCreatedMono` 同刻——REV-09）。
2. 出生判定（`createAdRequest` 绑定、不可变）：
   - PF 且入口样本可采纳 → `born=PROVEN, anchor={L:L(m_b),m:m_b,w:w_b}`；
   - 否则若 `target==w_b==cursor`（精确同刻 `C==w`）→ `born=PROVEN, anchor={L:w_b,m:m_b,w:w_b}`，并记录 `EXACT_ALIGN_BIRTH`。该规则覆盖**自定义端口首条对齐**：提交与基座建立在同一 FIFO 任务、同一样本内完成（REV-05 修复）；`launchAdPlayback` 不改写标记；
   - 否则 `born=CURSOR`（R4 UNPROVEN 契约）。
3. `createdAt = anchor.L`（PROVEN）或 `C`（CURSOR）；`expiresAt = createdAt + timeout`；`createdAt ≤ cursor` 由推进保证（`save-validation.ts:159`）。
4. `LAUNCH`：创建 `session`、`status=SHOWING`、`watchdog.dueMono = createdMono + (expiresAt-createdAt) + 5000`。

### 4.7 `RECEIPT`（登记）`mapReceipt`

- 登记瞬间同步计算并固定 `mapping`；之后任何恢复/重建不重算（INV-T08）。
- `born=CURSOR` → `UNVERIFIED`。
- `born=PROVEN`：
  1. **前台**（`visible ∧ PF ∧ !broken ∧ m_r ≥ anchor.m`）：`L_req(m_r)=anchor.L+(m_r-anchor.m)`；若带墙钟，校验 `H-w_r≤tol ∧ |(m_r-anchor.m)-(w_r-anchor.w)|≤tol`；失败 → `UNVERIFIED`。
  2. **后台**（`!visible ∧ away`）：`startedAt + (w_r - startWall)`；要求 `H-w_r≤tol`、`offset≥0`、可比时 `|offset-(m_r-startMono)|≤tol`（与冻结 `mapAdReceipt` 一致；`mono` 重置后仅墙钟门禁——`r4-time-evidence` reset 语义）。
  3. 其余 → `UNVERIFIED`。
- `mapping.logical ∈ [createdAt, expiresAt]` 由处理阶段强制（严格端点：`expiresAt` 含、`expiresAt+1` 过期）。

### 4.8 仲裁 `arbitrate`（前台唯一入口：tick / 命令后 / restore CONCLUDE）

1. 有 `pendingReceipt` 且前台无 offline → 处理：非 `COMPLETED` → `FAILED/CANCELLED`；`!mapping.ok` → `FAILED(AD_TIME_UNVERIFIED)`；越窗 → `AD_EXPIRED`；否则 `advanceConfirmedTo(mapping.logical)`（仅前台无 offline），提交 `COMPLETED`，再提交 `REWARDED`（两次独立物理提交、同一 FIFO 任务；`rewardAt=前态 C`）。
2. 无待处理回调、请求活动：
   - `born=CURSOR`：`C > expiresAt → AD_EXPIRED`（R4 语义）。
   - `born=PROVEN` 且有 `session`（平台在途）：`adClockNow`（前台请求直线；后台 `away` 墙钟）；`undefined → AD_ABANDONED`（**有界终态**，REV-04 修复）；`>expiresAt → AD_EXPIRED`；否则保留。
   - 正式端口、无 session 且 `SHOWING`（冷启动/恢复尾）：`AD_ABANDONED`；`CREATED` 未启动**不**在此终结。
3. 后台（`!visible` 或 `offline` 存在）不做正常超时仲裁（D-15/冻结语义）。

### 4.9 看门狗

`due = createdMono + (expiresAt-createdAt) + 5000`；基座失效/单调重置**撤销**（不用 `C` 兜底）；触发时 `clockFrozen`/非 READY 不写终态；仅终止未 settle 的在途 `session` → `AD_ABANDONED`。

### 4.10 持久化失败出口

`SAVE_IO/SAVE_UNCERTAIN/CONFLICT` → `freeze`；`recoverSave`：仅从 `FROZEN` 接纳；物理裁决（`recovered: VALID|NONE`）；`AHEAD_UNEXPLAINED` 存在 → `PENDING_RECOVERY_REQUIRED`（保持冻结与诊断）；`RECOVERED_VALID` → 同身份 `adoptLoaded`（**不重置**基座；`m<active.m` 降级 UN）→ 正式端口 restore（`synth=true`）。

### 4.11 迁移门控（REV-11 拆分）

```
migrateGate:
  !visible ∨ 未消费 claim ∨ hideQueue>0  → DEFER（停在 PENDING/BACKGROUND；下次 SHOW 继续）
  offline 存在                            → DEFER（先结算）
  activeAdPending                         → FAILED（BE10-OBS-A 守卫原样保留）
  否则                                     → OK（提交新配置）
```
`MIGRATE` 仅在显式配置变更请求时执行；restore 尾部仅在请求存在时尝试。`DELETE/NEWGEN`：清空广告/时间内存态并隔离 epoch；新世代首提交耗时由创建锚点直线保留（不重绑）。

## 5. 与 R3 基线的差异（12 项缺陷修复锚点）

| 缺陷 | R3 行为（解释器复现） | R4 规则 | 模型证据 |
|---|---|---|---|
| REV-01 | `showTask(showDone=true)` 自冻结 | §4.4 接管无 showDone | CE-01 / MUT-01 |
| REV-02 | `start>b` 跨轴 + `realCovered(a,start)` 死代码 | §4.3 业务轴起点/报告覆盖分离 | CE-02A/B / MUT-03 |
| REV-03 | `start=max(C,sampledWall)` 违反冻结校验 | `start=C`；a 不可证明只记录诊断 | CE-03 / MUT-02 |
| REV-04 | 前台 EVIDENCE_LOST 无终态 | `AD_ABANDONED` 有界终态 | CE-04 / MUT-04 |
| REV-05 | 首建对齐前绑定 bornCursor | 精确 `C==w` 出生证明 + 同任务对齐 | CE-05 / MUT-05 |
| REV-06 | 恢复门禁误用 `H-w≤tol` | 在线容差 / 恢复零回拨两档 | CE-06 / MUT-06 |
| REV-07 | 重试复用不可变 `claim.wall` | 每次重试重新采样 | CE-07 |
| REV-08 | CONCLUDE 先于 RESUME 且用新 L | RESUME 先行；前台用请求直线 | CE-08 |
| REV-09 | `m_b` 采样时机未锁 | 入口样本绑定 createdAt | CE-09 |
| REV-10 | 最新 SHOW 标量错配 | claim 配对 + restore 中断保留责任 | CE-10 |
| REV-11 | 门控合并绕过守卫 | §4.11 拆分支 | CE-11 |
| REV-12 | 消费者/冷启动/自评缺口 | 见 CONTRACT_TRACEABILITY / INV 矩阵 | 全文档 |

## 6. 模型抽象与限制（不得冒充生产）

- 模型不实现真实引擎/经济/存储：offline 结算以 `advanceTo(OFFLINE_REPORT)` 摘要，奖励以 `rewards` 计数；`COMPLETED/REWARDED` 以顺序提交计数表达。
- 时间参数化为离散事件；异步 `await` 内的竞态以"通知到达序 + restore 子步骤"等价建模；真实 Node 单线程事件循环时序仍须 R5-B 实测（OPEN_DECISIONS）。
- `advanceLedger/basisLedger` 有界截断（32/16），仅影响极早来源链；超界保守地视为不可解释（冻结方向安全）。
- 未建模：真实微信 SDK、文件系统锁、24h 性能、Cocos 适配、平台数据清除——全部 `NOT_RUN`。
