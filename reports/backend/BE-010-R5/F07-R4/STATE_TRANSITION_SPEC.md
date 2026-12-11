# BE-010-R5-A2-F07-R4 · 状态与事件转换规范（R5-B 待审批设计详细算法；RV6 CP1 修订）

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
5. `offline {id, startedAt, allowance, deadline, settledUntil, target?, acc:{fishingMs,pausedMs,lostMs}}`。**target 一次性锁定、不可变**（冻结 `save-validation.ts:518-526`）；`settledUntil <= min(target,deadline)`；`acc.fishingMs+acc.pausedMs = settledUntil-startedAt`；`acc.lostMs = max(0, cursor-deadline)`（存在 offline 时）。
6. `persistence ∈ {READY, FROZEN(reason)}`；`clockFrozen`；`pendingTx/txLog`：统一的物理事务候选与结果（`kind ∈ OFFLINE_CREATE|LOCK|OFFLINE_ADVANCE|WORLD_TAIL|FINAL|AD_COMPLETED|AD_REWARDED|MIGRATE`，`outcome ∈ OK|IO_FAIL|UNCERTAIN_APPLIED|UNCERTAIN_NOT_APPLIED`），见 §4.12。
7. `claims[]`：HIDE 责任记录 `{version, a?, wall, mono, consumed, outcome ∈ OWNED|ZERO|COVERED|TAIL}`；`hideQueue` / `showTasks`：兼容的任务计数；**RV6 WP-A**：`taskOrder[{kind,version,seq}]` 为全局 FIFO 队列，`exec?` 为当前唯一执行任务。
7a. **`recoveryTail`（同进程内存态，不持久化）**：`{reason ∈ POST_FINAL_COMMITTED|UNCERTAIN_ADOPTED, reportId?, originCursor, claimVersion?, persistedThrough}`。表示“final 已物理确认但尚未建立合法 RUNNING 边界”的剩余责任；只允许 `WORLD_ONLY` 推进，不建 offline、不发额度、不发钓鱼收益、不出第二份报告（MR3-P1-01/P2-01）。
7b. **身份序列**：`nextSeq`（广告）与 `nextObjectSeq`（离线会话/报告）完全独立；`session.id=epoch:offline:n`，`n=nextObjectSeq` 原子递增；`report.id=epoch:report:n` 由会话 id 派生（MR2-P1-03）。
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
| 队列微步骤 | `DEQUEUE_HIDE` / `DEQUEUE_SHOW` / `RESTORE_STEP` / `FINAL_IO` / `TX_IO(kind,outcome)` | restore 子步骤与物理提交结果显式可达（最终报告、离线建档/锁定/推进、世界尾、广告两次提交、迁移的关键写盘窗口） |
| 恢复 | `RECOVER(recovered)` / `CRASH` | `RECOVER` 为同进程恢复：按 RV6 A–H 分类（A/B 原会话；C/D tail；E claim 接管；F 冻结同进程合成）；`CRASH` 为冷启动：保留已接受的冻结合成路径，不继承任何内存证据 |
| 治理 | `MIGRATE` / `DELETE` / `NEWGEN` | 迁移为显式请求；删除/新世代隔离 |

FIFO（RV6 WP-A）：每条通知进入 `taskOrder`；`DEQUEUE_*` 只能取队首且类型匹配（否则 `FIFO_ORDER`），`exec` 存在时返回 `BUSY`；命令在任务/事务未完成时拒绝 `BUSY`；通知可在 restore 子步骤之间到达，但旧 restore 不得在版本落后/队列非空/claim 未处置时清除 tail 或发布 `RUNNING`（`TAIL_RELEASE_DEFERRED`）。

## 4. 关键转换

### 4.1 采样与推进 `sampleClock(m,w)`

1. 安全整数校验；BE-009 在线门禁：`H - w > tol → CLOCK_ERROR`（业务阻断，原样）。RV4-P1-02：PF 下观察到 `|Δm-Δw|>tol` 时，将在途 PROVEN 请求标记 `broken` 并记录 `CLOCK_CROSS_DEGRADED`，但不阻断业务推进。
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
  recoveryTail 存在且无 offline → TAIL（消费 claim；不建 offline/额度/收益）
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
  物理事务：STAGED 模式返回 TX_PENDING；claim 仅在 `TX_IO(OFFLINE_CREATE,OK)` 时消费
```

- `explainAhead(a,C)`：仅接受 ①已提交报告覆盖 `[a,C]`；②`advanceLedger` 连续链（`OFFLINE_REPORT/WORLD_ONLY/AD_MAPPING`，`ONLINE` 仅作为已记账在线推进）；③`basisLedger` 最近一次把 `L` 从 `≥C` 降到当前值的合法投影且其后 `C` 未动。**数值 `δ/e0` 匹配本身不是来源**。
- `AHEAD` → `AHEAD_UNEXPLAINED`：不建档、不改 `C`、不改报告；`freeze(SAVE_UNCERTAIN)`；进程内 `recoverSave` 返回 `PENDING_RECOVERY_REQUIRED`，不静默恢复（R3-P2-01 保留）。

### 4.4 `showTask`（`DEQUEUE_SHOW`）——接管与恢复

1. 对每个 `claim.version < vShow` 且未消费的 claim，以**同一** `ensureOwnership` 接管（`showDone` 语义被**删除**——REV-01 修复）；`AHEAD` → 冻结；`CLOCK_ERROR` → 保留给下一次 SHOW（重试重新采样——REV-07）。若 `recoveryTail` 存在，claim 以 `TAIL` 消费（不建 offline）。
2. 正式端口进入 `restore` 子步骤机；自定义端口仅执行 `resume`（`C==w` 精确证明在此前 `BEGIN_AD` 内完成，见 §4.6）。
3. `restore` 子步骤（正式端口）：
   - `START`：**零回拨门禁** `w >= highWater`（否则 `CLOCK_ERROR`、`phase=ERROR`、`clockFrozen=true`、offline 保留）。
     - `synth='COLD'`（仅冷启动 `CRASH`）：保留冻结 `synthesize` 路径（无 offline 且 `wall>cursor` 时 `openOffline(C)`；跨重启限制已由负责人接受）。
     - `synth='RECOVER'`（同进程 `RECOVER`）：按 RV6 分类决策——
       - `recoveryTail` 存活（C/D）：可见 → `WORLD_ONLY` 推进到本次采样并以事务提交 `persistedThrough`；隐藏 → 只保留 tail（不写盘、不推进、不建 offline），`BACKGROUND`；
       - 无 tail、存在未消费 HIDE claim（E）：`CLAIM_TAKEOVER`——按原 `openOffline(start=C)` 公式重建同一会话（物理事务），claim 在确认时消费；不新增额度；
       - 无 tail、无 claim、`wall>cursor`（F）：保留冻结同进程合成（`OFFLINE_CREATE` 事务）；
       - 无 tail、无 claim、`wall==cursor`：不合成，直接 `RESUME`。
       - 禁止把“无 offline 的同进程恢复”一律归入 tail（RV5-P1-01）。
     - 正常 SHOW（`synth=false`）：无 offline 且 `wall>cursor` 时同样先 `WORLD_ONLY` 推进并**持久化**恢复尾（MR3-P2-01），不得跳过；不得把恢复尾计为 `OFFLINE` 收益。
   - `LOCK`：**冻结一次性锁定**——`target===undefined` 时 `target=min(w,deadline)`；已存在 `target` 时**不再修改**（撤回 R4 候选的单调扩展；冻结 `save-validation.ts:518-526`）。旧候选行为仅保留为负控制 MUT-10。
   - `ADV_OFFLINE`：结算 `[C, target]`（不越过 `target`=冻结 `advance.ts:25-30`）；到达 target 后结算停止；**不得**把后续 SHOW 的 wall 并入 OFFLINE 视界。`!visible` → `BACKGROUND`（保留 offline 与会话责任，下一次 SHOW 继续）。
   - `ADV_WORLD`：`worldAtSample = snapWall + (m - snapMono)`；`worldTarget = max(C, worldAtSample)`；`adBasis` 仅当 `worldTarget==worldAtSample ∧ |w-worldAtSample|≤tol`；`WORLD_ONLY` 不改变 `acc.fishingMs/pausedMs`；`cursor>deadline` 时 `acc.lostMs=max(0,cursor-deadline)`；`!visible` → `BACKGROUND`。
   - `FINAL`：生成报告候选并做**两次裁决**：
     - `COMMIT_RESULT=OK`：报告落盘；可见 → `RESUME`；`!visible`（HIDE 在写盘窗口到达）→ 报告保留、`BACKGROUND`，并建立 `recoveryTail(POST_FINAL_COMMITTED)`（绑定该报告），**不得**新开 offline。
     - `COMMIT_RESULT=UNCERTAIN_APPLIED`：物理候选已落盘、history 未确认 → `FROZEN`；同进程 `RECOVER(VALID)` 采纳后按 `UNCERTAIN_ADOPTED` 建立 `recoveryTail`；**禁止**合成新 offline/额度/收益/第二报告。
     - `COMMIT_RESULT=IO_FAIL / UNCERTAIN_NOT_APPLIED`：保持 `offline` 与会话，`FROZEN`；恢复后重试或按冻结语义结算；报告未生成。
     - 隐藏且报告未提交（`!visible` 在 FINAL 前）：保留会话（与冻结 R4 `!foreground` 分支一致），下一次可见恢复继续结算至冻结 target，其后 WORLD_ONLY。
   - **结算覆盖断言（冻结口径，INV-T10/T16）**：报告 `[startedAt, endedAt]` = `OFFLINE_REPORT[startedAt, settledUntil]` + `WORLD_ONLY[settledUntil, endedAt]`；`settledUntil<=min(target,deadline)`；`WORLD_ONLY` 不产生个人收益；target 不可变；仅断言报告首尾不构成覆盖证明；ledger 截断导致无法核验时 → `EVIDENCE_BLOCKED`（不得静默 PASS）。
   - `RESUME`（**先于 CONCLUDE**——REV-08 修复）：`resumeAdTime(vShow, m, w, adBasis)`。
   - `CONCLUDE`：广告仲裁（§4.8）。
   - `MIGRATE`：仅当 `migrateRequested`；门控见 §4.11；**RV6 WP-A**：仅当 `restore.showVersion===version ∧ taskOrder为空 ∧ 全部 claim 已消费 ∧ tail.persistedThrough>=cursor` 时才清除 tail 并 `phase = visible ? RUNNING : BACKGROUND`；否则 `BACKGROUND` 并保留 tail（`TAIL_RELEASE_DEFERRED`）。迁移在飞行中收到 HIDE/SHOW 时，已提交的迁移按物理结果生效，但 RUNNING 发布仍须满足上述条件。

### 4.4.1 `recoveryTail`（MR3-P1-01 / MR3-P2-01）

```
tail = { reason, reportId?, originCursor, claimVersion?, persistedThrough }
```

| 事件 \ 状态 | 建立 | 推进/持久化 | 终止 |
|---|---|---|---|
| final `OK` + `!visible`（写盘窗口 HIDE） | `POST_FINAL_COMMITTED`，绑定 reportId/endedAt/cursor | 下一次 SHOW 先 `WORLD_ONLY` 至采样并提交 | 可见 SHOW 完成 `RUNNING` 边界后清除 |
| `RECOVER(VALID)` 采纳 final 候选 + `!visible` | `UNCERTAIN_ADOPTED`，绑定 reportId/originCursor | 同上；恢复时**不**建 offline、不结算 OFFLINE | 同上 |
| `RECOVER(VALID)` + 可见 + tail 存活（C/D） | tail 保持；`WORLD_ONLY` 到采样并事务提交后 `RUNNING` | 提交后再 `conclude/upgrade/resume` | `RUNNING` 建立后清除 |
| `RECOVER(VALID)` + 未落盘 HIDE claim（E） | `CLAIM_TAKEOVER`：按原冻结公式重建会话并消费 claim | `LOCK/ADV_OFFLINE/ADV_WORLD/FINAL` 正常事务链 | 报告确认且合法 `RUNNING` 后 |
| `RECOVER(VALID)` + 无 claim 的普通在线失败（F） | 冻结同进程合成（`wall>cursor`） | 同上 | 同上 |
| SHOW（tail 存在） | 不变 | `WORLD_ONLY` 到 `max(C, worldTarget)`；提交成功且仍 `!visible` → 保留 tail；提交失败 → `FROZEN` | 可见且 `RUNNING` 建立 |
| HIDE（tail 存在，未 RUNNING） | 不新建 offline；claim 以 `TAIL` 消费 | 不写盘 | tail 保留 |
| 合法 `RUNNING` 后新的 HIDE | tail 已清除 | — | 按 §4.3/§4.4 正常 `openOffline(C)` 建立新会话 |
| CRASH | 内存 tail 丢失 | 冷启动按已接受的冻结合成规则（`synth='COLD'`） | 明确不作为严格跨重启保证 |

- 幂等：`WORLD_ONLY` 目标取 `max(cursor, sample)`；重复 SHOW 不重复推进；不产生报告/奖励/额度。
- 广告与迁移：`tail` 不绑定、不消费、不改写广告 claim/已登记回调；活动广告仍由 `RESUME→CONCLUDE`（§4.8）按冻结语义仲裁。`MIGRATE` 门控在 `tail` 存在时 **DEFER**（§4.11），`tail` 不因迁移被隐式清除。
- 终止条件：只有“可见 + 世界尾已持久化 + `RUNNING` 已建立”才清除 tail；其后新 HIDE 才可建立下一份合法 offline。
- 旧行为负控制：`MUT-11 recoverSynthesizesOffline`、`MUT-12 skipWorldTail`。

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
  2. **`away` 存活**（SHOW 通知不结束 away，匹配 `resume` 才结束——RV5-P1-02）：`startedAt + (w_r - startWall)`；要求 `H-w_r≤tol`、`offset≥0`、可比时 `|offset-(m_r-startMono)|≤tol`（与冻结 `mapAdReceipt` 一致；`mono` 重置后仅墙钟门禁——`r4-time-evidence` reset 语义）；`broken` 请求固定不可信。
  3. 其余 → `UNVERIFIED`。
- `mapping.logical ∈ [createdAt, expiresAt]` 由处理阶段强制（严格端点：`expiresAt` 含、`expiresAt+1` 过期）。

### 4.8 仲裁 `arbitrate`（前台唯一入口：tick / 命令后 / restore CONCLUDE）

1. 有 `pendingReceipt` 且前台无 offline → 处理：非 `COMPLETED` → `FAILED/CANCELLED`；`!mapping.ok` → `FAILED(AD_TIME_UNVERIFIED)`；越窗 → `AD_EXPIRED`；否则 `advanceConfirmedTo(mapping.logical)`（仅前台无 offline），提交 `COMPLETED`，再提交 `REWARDED`（两次独立物理提交、同一 FIFO 任务；`rewardAt=前态 C`）。**RV6 WP-B**：`stagedTx` 下先 `AD_COMPLETED` 待确认（合法中间态 `completed+1, rewarded+0`），确认后仅再暂存 `AD_REWARDED`；`REWARDED` 未确认不得发奖，重复恢复不得重复发奖；`COMPLETED` 已确认时保留 receipt 只用于证据，不再重跑第一次提交。
2. 无待处理回调、请求活动：
   - `born=CURSOR`：`C > expiresAt → AD_EXPIRED`（R4 语义）。
   - `born=PROVEN` 且有 `session`（平台在途）：`adClockNow`（前台请求直线；后台 `away` 墙钟）；`undefined → AD_ABANDONED`（**有界终态**，REV-04 修复）；`>expiresAt → AD_EXPIRED`；否则保留。
   - 正式端口、无 session 且 `SHOWING`（冷启动/恢复尾）：`AD_ABANDONED`；`CREATED` 未启动**不**在此终结。
3. 后台（`!visible` 或 `offline` 存在）不做正常超时仲裁（D-15/冻结语义）。

### 4.9 看门狗

`due = createdMono + (expiresAt-createdAt) + 5000`；基座失效/单调重置**撤销**（不用 `C` 兜底）；触发时 `clockFrozen`/非 READY 不写终态；仅终止未 settle 的在途 `session` → `AD_ABANDONED`。

### 4.10 持久化失败出口

`SAVE_IO/SAVE_UNCERTAIN/CONFLICT` → `freeze`；`recoverSave`：仅从 `FROZEN` 接纳；物理裁决（`recovered: VALID|NONE`）；`AHEAD_UNEXPLAINED` 存在 → `PENDING_RECOVERY_REQUIRED`（保持冻结与诊断）；`RECOVERED_VALID` → 同身份 `adoptLoaded`（**不重置**基座；`m<active.m` 降级 UN）。
- **同进程 `RECOVER`**：正式端口 restore 使用 `synth='RECOVER'`，按 §4.4 START 的 A–H 分类决策：tail 存活 → 仅 WORLD_ONLY；未落盘 HIDE claim → claim 接管重建；无 claim 普通失败 → 冻结同进程合成；已有 offline → 继续原会话。该分类同时满足冻结测试 `r4-time-evidence.test.ts:213–232`（E）与 `:298–329 realHide=false`（F），并拒绝 MR3-P1-01 的 BACKGROUND 合成（C/D）。
- **冷启动 `CRASH`**：正式端口 restore 使用 `synth='COLD'`，保留冻结 `synthesize` 路径（负责人已接受的跨重启限制；不新增持久化字段、不宣称严格保证）。
- 恢复后的 `tail`/责任绑定与 §4.4.1 一致；`SAVE_UNCERTAIN` 不双开会话、不重复报告。

### 4.11 迁移门控（REV-11 拆分）

```
migrateGate:
  !visible ∨ 未消费 claim ∨ hideQueue>0  → DEFER（停在 PENDING/BACKGROUND；下次 SHOW 继续）
  offline 存在                            → DEFER（先结算）
  activeAdPending                         → FAILED（BE10-OBS-A 守卫原样保留）
  否则                                     → OK（提交新配置）
```
`MIGRATE` 仅在显式配置变更请求时执行；restore 尾部仅在请求存在时尝试。

**`DELETE/NEWGEN`（MR2-P1-02 修订）**：
- `DELETE` 仅在 `RUNNING + READY` 受理；进入已确认 `DELETED` 状态前保留原存档语义；删档授权门禁不改。
- `NEWGEN` **必须**以已确认 `DELETED` 为前置（`FROZEN`/未删档不得绕过）；新 epoch 初始化：清空 `reports`、`quota(usedByDay/day)`、`rewards`、`nextSeq`、`nextObjectSeq`、`lastTerminalSeq`、广告/时间内存态、`claims`、`recoveryTail`；旧 `reportId`、旧回调、旧 watchdog、旧离线会话一律无效。
- **同档时钟世代变化**（mono 重置/崩溃恢复）只重置广告时间基座，不清配额/报告；同档 `quota.day` 只前进、跨午夜奖励归发起日。
- 新档同日按新档配额规则重新开始；跨删档反刷限制如需新增，属产品规则变更，本轮不做。

### 4.12 统一物理事务模型（MR3 / RV6 WP-B）

事务状态：`confirmed snapshot`（已确认快照）→ `candidate`（待提交候选）→ `write request`（物理写盘）→ `result`（`OK/IO_FAIL/UNCERTAIN_APPLIED/UNCERTAIN_NOT_APPLIED`）→ `unconfirmed on-disk`（结果未知）→ `recovery adjudication`（`RECOVER(VALID/NONE)` 或 `CRASH` 后的最终裁决）。未确认结果不得提前更新账本、释放责任或发布终态；候选超过一次未处置时不得提交下一同类事务。

| 事务 | 候选内容 | 确认后的效果 | 失败/未落盘 | 不确定且已落盘 |
|---|---|---|---|---|
| `OFFLINE_CREATE` | `start=C`、同一 `nextObjectSeq` 意图、claim 索引 | 建会话、消费 claim | 保留 claim/无会话、`FROZEN` | 采纳后建会话；claim 仅消费一次 |
| `LOCK` | `target=min(w,deadline)` | target 一次性固定 | 会话保留未锁、`FROZEN` | 采纳后 target 固定 |
| `OFFLINE_ADVANCE` | 结算至 `target` | `settledUntil/acc` 前进 | 保留已确认进度 | 采纳后前进；不重复累计 |
| `WORLD_TAIL` | `max(cursor, worldTarget)` | 推进世界、`tail.persistedThrough` 前进 | `persistedThrough` 不前进；`RUNNING` 禁发 | 采纳后推进一次；重复恢复不重复 |
| `FINAL` | 不可变报告候选 | 报告落盘/删除 offline | 保留会话、`FROZEN` | 采纳后报告存在 + tail |
| `AD_COMPLETED` | `logical/completedAt/mapping` | `status=COMPLETED`、`completed+1` | 保留 receipt/`SHOWING` | 采纳后 `COMPLETED` |
| `AD_REWARDED` | 锁定奖励 | `REWARDED`、`rewarded/gold/quota` 恰一次 | 保留 `COMPLETED`（合法中间态） | 采纳后发奖一次；重复恢复不重复 |
| `MIGRATE` | 新 `configVersion` | 版本前进、`MIGRATED` | 保留旧版本/`MIGRATION_FAILED` | 采纳后版本前进一次 |

- **两次广告提交禁止合并为一个原子计数**：`stagedTx` 下 `AD_COMPLETED` 与 `AD_REWARDED` 是两次独立事务；`completed+1, rewarded=0` 是合法中间态。`AUTO`（原子等价）模式也必须在 `txLog` 中记录两条独立确认；INV-T18 检查计数变化必须有对应事务。
- HIDE/SHOW 可插入任一提交窗口：提交返回后必须重新检查 `visible`；写盘成功但 `!visible` 不得进入 `RUNNING`；迁移在飞行中收到 HIDE/SHOW 时，已提交事务按物理结果生效，`RUNNING` 发布仍须满足 §4.4 L4 边界。
- 重复提交幂等：同一 `id`/`revision` 不重复分配；已确认报告不回滚、不覆盖；`WORLD_ONLY` 推进取 `max(cursor, sample)`；`tail` 清除须 `persistedThrough` 已确认（§4.4 L4）。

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
| REV-10 | 最新 SHOW 标量错配 | claim 配对 + restore 中断保留责任；target 冻结一次性锁定；第二段隐藏区间 WORLD_ONLY | CE-10 / MR2-P1-01 / MR3 |
| REV-11 | 门控合并绕过守卫 | §4.11 拆分支 | CE-11 |
| REV-12 | 消费者/冷启动/自评缺口 | 见 CONTRACT_TRACEABILITY / INV 矩阵 | 全文档 |

## 6. 模型抽象与限制（不得冒充生产）

- 模型不实现真实引擎/经济/存储：offline 结算以 `advanceTo(OFFLINE_REPORT)` 摘要并维护最小 `acc{fishingMs,pausedMs,lostMs}`；奖励以 `rewards` 计数。`AUTO` 模式下 `COMPLETED/REWARDED` 在同一转换内连续完成，但 `txLog` 记录两次独立提交；`STAGED`（`stagedTx`）模式显式暴露 `COMPLETED-only` 中间态。`WORLD_ONLY` 只推进 `cursor`，仅在超过 `deadline` 时累计 `lostMs`。
- 关键物理提交以统一事务结果维度建模（OK/IO_FAIL/UNCERTAIN_APPLIED/UNCERTAIN_NOT_APPLIED，§4.12）；真实三槽裁决与文件锁仍属 R5-B。
- `recoveryTail`、ledger/claim 均为内存态；跨重启丢失按已接受限制处理。
- 时间参数化为离散事件；异步 `await` 内的竞态以"通知到达序 + restore 子步骤"等价建模；真实 Node 单线程事件循环时序仍须 R5-B 实测（OPEN_DECISIONS）。
- `advanceLedger/basisLedger` 有界截断（32/16），仅影响极早来源链；超界保守地视为不可解释（冻结方向安全）。
- 未建模：真实微信 SDK、文件系统锁、24h 性能、Cocos 适配、平台数据清除——全部 `NOT_RUN`。
