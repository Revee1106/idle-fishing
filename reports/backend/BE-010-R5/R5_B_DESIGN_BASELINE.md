# BE-010-R5-B · 待审批内部设计基线（唯一入口）

- **状态**：`BE-010_R5_A2_F07_DESIGN_REWORK_READY_FOR_REVIEW`（**待冻结裁决，未授权实施**）
- **固定 R4 基线**：`1f45ee0294db8131a9160644ef4409f6498b8119`
- **上位依据**：`reports/backend/BE-010/FINAL_DESIGN_SPEC.md`（D-01..D-19、§2、§3、§6）与 BE-009 冻结三槽/离线规则。本文件**不得**与之冲突；冲突时以上位文件为准并报告。
- **专项引用**：
  - 时间证明：[TIME_COORDINATE_PROOF.md](TIME_COORDINATE_PROOF.md)
  - 生命周期：[LIFECYCLE_TRANSITION_DESIGN.md](LIFECYCLE_TRANSITION_DESIGN.md) §5–§7
  - 后台责任：[BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md](BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md)
  - 不变量：[INVARIANT_VERIFICATION_MATRIX.md](INVARIANT_VERIFICATION_MATRIX.md)
  - 复审回执：[DESIGN_REVIEW_RESPONSE.md](DESIGN_REVIEW_RESPONSE.md)
  - 验收：[IMPLEMENTATION_ACCEPTANCE_PLAN.md](IMPLEMENTATION_ACCEPTANCE_PLAN.md)

---

## 1. 最终时间协调器状态

替代 R4 的 `anchorLogicalMs/anchorMonoMs + 独立 AdTimeEvidence`：

```
LogicalTimeCoordinator {
  mode: 'PROVEN_FOREGROUND' | 'BACKGROUND_AWAY' | 'UNPROVEN_CURSOR_ONLY'
  active?:    { logical, mono, wall, e0 }        // 仅 PF
  anchors:    { generation, anchorLogical, anchorMono, wall, endMono? }[]  // ≤64
  suspended?: { logical, mono, wall, e0 }        // HIDE 时的 PF 快照
  away?:      { sessionId, startedAt, allowanceMs, startWall, startMono }
  worldFallback?: { logical, mono }              // 仅 UNPROVEN 的相对推进
}
```

- `e0 = L0 - w0` 显式保存；**不再假定 e0=0**。
- `mode` 只由证明事件切换；时钟"看起来正常"不触发升级。
- 业务坐标 `C` 与广告坐标 `L` 分离：业务 `T=max(L,C)`，广告严格 `L`。

---

## 2. 投影与证据关系

```
L(m) = L0 + (m - m0)
L(m) - w = e0 + (m - m0) - (w - w0)
BE-009 业务时钟门禁: m,w 安全整数 且 H - w ≤ tol        -> 违反: CLOCK_ERROR（原样，阻断业务）
广告证据门禁:      PF-2 且 |Δm - Δw| ≤ tol              -> 违反: 仅广告降级 UNPROVEN
δ = C - L(m) ≤ 2·tol - e0        （关系，不是固定上界）
```

- **两类门禁严格分离（F07-04）**：`H-w>tol` 属于 BE-009，继续 `CLOCK_ERROR`；`|Δm-Δw|>tol` 只表示广告时间证据不可信，关闭广告基座、固定已登记回调、后续广告走 R4 UNPROVEN；普通业务推进不因广告门禁失败被额外阻断。`clockToleranceMs` 不扩大。
- `2·tol` 仅是 `e0=0` 特例；**不**据此设合法性阈值，**不**改为 `3·tol`，**不**扩大 `clockToleranceMs`。
- `project` 不重绑 `wall`：`e0_new = e0_prev + [(m-m0)-(w-w0)]`，`|Δe0|≤tol`；多步可累计。正式存档每次 `SHOW` 由 `adBasis`（`|e0|≤tol`）或精确 `C==w`（`e0=0`）重锚，不跨世代累计。
- 业务与广告职责分离：广告 `PF-1` 失败只降级**广告证据**；BE-009 允许的普通在线推进不因广告墙钟交叉校验失败而被额外阻断。

---

## 3. 合法基座来源（穷举）

| 来源 | 采样关系 | e0 |
|---|---|---|
| `createGameRecord` | `(at, m0, at)` 同刻 | 0 |
| 正式 `restoreForeground` 的 `adBasis` | `(worldAtSample, finishedMono, finishedWall)`，`worldTarget==worldAtSample`，`|wall-worldAtSample|≤tol` | `≤tol` |
| `!offline` 分支精确证明 | `C == w`（严格相等） | 0 |
| 自定义端口首建对齐 | `C==wall && target==wall` | 0 |
| 同身份收养后的 `suspended` `project` | 单步 `|Δm-Δw|≤tol` | 继承+Δ |
| `WORLD_ONLY` 的 `adBasis` | 同正式恢复 | `≤tol` |

其余一律 `UNPROVEN_CURSOR_ONLY`。

---

## 4. AHEAD_GAP 合法性条件

`δ = C - L(m) > 0` 时：

1. PF-1/PF-2 可采纳（否则广告证据降级）。
2. `δ` 可由已提交事务解释：`WORLD_ONLY` 终点、已登记回调映射、同身份收养、合法 `project`/`e0`。
3. 全部广告消费者使用 `L`（§6）。
4. `createdAt = L(m_b) ≤ C`（`dispatch` 已 `runAdvance(max(L,C))`）。
5. 不回滚 `C`、不重写历史报告、不把 `createdAt` 拉到 `C`。

不满足 1 或无法解释 2 → 广告 `UNPROVEN`/`AHEAD_UNEXPLAINED` + 恢复；**不**因此阻断普通业务。

---

## 5. UNPROVEN 兼容规则（F03，冻结契约）

| 项 | 规则 |
|---|---|
| `BEGIN_AD` | **成功**；`CREATED→SHOWING`；`id/seq` 正常 |
| `createdAt` | `C`（业务坐标） |
| `expiresAt` | `createdAt + requestTimeoutMs` |
| 接收登记 | 固定 `AD_TIME_UNVERIFIED`（无 `active`/`away`） |
| 终态 | `FAILED`，`completedAt` 不存在，无奖励/配额/AD 流水 |
| 正常超时 | `C > expiresAt`（R4 语义） |
| 看门狗 | `expiresAt-createdAt + 5000ms` 兜底；不写终态若冻结 |
| 恢复 | 只影响新广告；旧回调不重解释 |
| 下一条广告 | 旧终态后即可再次 `BEGIN_AD` |

原测试 `tests/backend/be-010/r4-time-evidence.test.ts:358-381` 必须保持绿测。

---

## 6. 时间消费者统一矩阵（F06）

> 原则：**广告有效期/证据/仲裁统一使用广告坐标 `L`；业务日与 GOLD 资格统一使用业务坐标 `C`**。

| # | 消费者（R4 位置） | 坐标 | PF 规则 | UNPROVEN 规则 | 后台/恢复 |
|---|---|---|---|---|---|
| 1 | `BEGIN_AD` 采样（`dispatchTask` L787） | 业务+广告 | 先 `runAdvance(max(L,C))`，再建请求 | 先 `runAdvance(worldFallback)`，再建请求 | 不允许前台广告 |
| 2 | `createAdRequest`（L849） | 两者 | 校验/读 `C`/`ads.quotaDay`；定时戳取 `L` | 定时戳取 `C` | 恢复中由 `conclude` 处理 |
| 3 | `createdAt`（L871） | 广告 | `L(m_b)` | `C` | — |
| 4 | `expiresAt`（L872） | 广告 | `createdAt + timeout`，含端点 | 同左 | — |
| 5 | `adCreatedMono`（L916） | 广告 | `m_b` | 当前 `mono` | — |
| 6 | `registerAdResult`（L975） | 广告 | 立即固定 `mapping`（`adTime.map`） | 固定 `UNVERIFIED` | 后台经 `away`；失败固定 |
| 7 | `mapReceipt`（L996） | 广告 | `L(m_r)`；唯一世代/墙钟校验 | `UNVERIFIED` | 同左 |
| 8 | `advanceConfirmedTo`（L1018） | 业务 | 仅前台且无 `offline`；`C←max(C,mapping.logical)` | 不执行（无合法映射） | 后台/恢复不调用 |
| 9 | 正常超时仲裁（L1170） | 广告 | `adClockNow > expiresAt`（PF 时 `L(m)`） | `C > expiresAt`（R4） | `offline`/`!foreground` 不仲裁；恢复期用 §6.4 的 `adClockNow`，**禁止**用超前 `C` |
| 10 | `armAdWatchdog`（L960） | 广告 | `total=expiresAt-createdAt`；`elapsed=m-m_b`；基座失效/单调重置时撤销，不用 `C` 兜底 | `elapsed=m-createdMono`（R4） | — |
| 11 | 看门狗兜底（L1069） | 广告 | 到达则 `AD_ABANDONED`；基座失效/冻结/非 READY 不写 | 同左（R4） | — |
| 12 | `completedAt`（L1135） | 广告 | `=mapping.logical=L(m_r)` | 不存在 | 已落盘不可改 |
| 13 | `rewardAt`（`ad-reward.ts:45`） | 业务 | `=COMPLETED 前态 C`（先 `advanceConfirmedTo`） | 不适用 | 恢复重放同值 |
| 14 | `quotaDay`（L910） | 业务 | `=state.ads.quotaDay`（`businessDay(C)`） | 同左 | 同左 |
| 15 | GOLD 资格（`ad-policy.ts:128`） | 业务 | `report.claimExpiresAt > C`（D-11） | 同左 | 同左 |

### 6.1 超时仲裁不提前终止合法广告的证明

- PF 下 `expiresAt = L(m_b)+timeout`，仲裁用 `L(m)`，二者同线，`L(m) > expiresAt ⇔ m-m_b > timeout`，与真实经过一致；`C` 的超前不参与。
- UNPROVEN 下 `bornCursor` 广告不存在可信映射，`C > expiresAt` 只决定无证据请求的超时终态；PF 期创建的广告证据链按 §6.4 处理，不复用此条。
- `offline`/`!foreground` 时仲裁不执行，避免后台误杀；恢复时 `concludeAdsOnRecovery` 按登记映射/`away` 处理。
- 看门狗只兜底平台未决，延迟 `timeout+5000ms`，与 D-17 一致。**基座失效（单调重置/广告证据门禁失败）时撤销看门狗，不得用 `C` 兜底**；由 §6.4 的 SHOW 收尾分支给出确定性终态。
- **恢复窗口（F07-03）**：`restoreForeground` 内 PF 尚未重建时，**不得**用 `C > expiresAt` 判定 PF 期创建的广告。必须用 §6.4 的 `adClockNow`（请求自身锚点/`away`/`suspended` 证据链）；证据链可用且未过期 → 保留 `SHOWING` 并延后到 PF 重建；证据链不可用 → `EVIDENCE_LOST`，在本次 SHOW 收尾以 `AD_ABANDONED` 终结（不是 `AD_EXPIRED`），不无限保留。已登记回调始终先按固定 `mapping` 处理（D-15）。

### 6.2 跨业务日与 GOLD

- `quotaDay`、`usedByDay`、GOLD `claimExpiresAt` 均以 `C` 为业务日口径；广告窗口以 `L` 为广告时间口径。`e0/δ` 记录两者差，但不把业务日规则搬到 `L`，也不反之。
- 跨日场景必须分别断言 `request.quotaDay == businessDay(C_at_creation)` 与 `report.claimExpiresAt` 边界。

### 6.3 SDK 延迟与异步提交

- `createdAt` 在请求创建采样时固定；SDK 启动延迟、`persistAdShowing` 的异步提交耗时只消耗窗口，**不顺延/不重开**（D-02）。
- 若创建后进入后台，回调按 `away` 固定映射；窗口仍以 `createdAt/expiresAt` 为准。

---

### 6.4 恢复期与 AHEAD_GAP 的广告仲裁（F07-03）

#### 6.4.1 请求来源标记（内部，不持久化、不改公开契约）

- **绑定时刻 = `createAdRequest`（`BEGIN_AD` 命令执行）**，不是 `launchAdPlayback`：
  - 创建时 adTime 为 PF 且 `L` 可采纳 → `bornProven`，同时记录 `creationAnchor = {L_b, m_b, wall_b, generation}` 与 `adCreatedMono=m_b`；
  - 创建时不是 PF → `bornCursor`（R4 契约，`createdAt=C`）。
- **不可变性**：请求一生保持出生标记。创建时 UNPROVEN 的请求，之后即使恢复 PF，也永远 `bornCursor`，回调固定 `UNVERIFIED`；创建时 PF 的请求，即使 SDK 启动延迟/期间发生生命周期变化，也保持 `bornProven`（启动不得改写标记）。
- 新 PF 只影响之后**新创建**的广告。
- 标记/快照保存在内存 `adRequestBasis`（按 `requestId`）；进程重启后丢失 → 按 R4 冷启动路径。
- **不修改** `AdRequest`/`AdPlaybackResult`/存档结构。
- `adCreatedMono` 必须在 `createAdRequest` 记录（与 `createdAt` 同刻采样），不得等 SDK 启动。

#### 6.4.2 `adClockNow(request)`：请求自身证据链 + 跨世代连续性

```
adClockNow(req):
  1. away 存在、属于该请求的 HIDE 区间、且 HIDE 时请求未 broken、墙钟/highWater 合法
       -> away.startedAt + (w - away.startWall)        # 后台/恢复期优先
  2. 请求的原始 anchor 世代仍覆盖 m 且墙钟合法
       -> anchorLogical + (m - anchorMono)
  3. 当前 mode == PROVEN_FOREGROUND 且 lineageProven(req, currentGeneration)
       -> L_current(m)
  4. suspended 属于请求 lineage 且 project(m,w) 成功
       -> projectedLogical
  5. 否则 -> undefined（EVIDENCE_LOST）
```

**禁止**用业务 `C` 作为 `adClockNow`。`C` 只在 `bornCursor`（R4 UNPROVEN 契约）中使用。

**跨世代连续性地证明（`lineageProven`）**：

- 每个基座世代记录 `{generation, parent, source, L0, m0, wall0}`；请求记录 `creationGeneration`。
- 只有以下边是"连续"的，否则该请求 `broken`：
  1. `project(suspended)` 从请求同一 lineage 的基座投影；
  2. 正式 `adBasis`：新基座在 `finishedMono` 的逻辑值与**请求直线在同刻的延伸值**之差 `≤ tol`；
  3. 精确 `C==w`：`|C - reqL(m)| ≤ tol`；
  4. 同身份 `adoptLoaded` 保留原基座（不变则连续）。
- `createGameRecord`/新世代：旧请求不继承（新 PF 只服务新请求）。
- 任一边不满足 → 该请求 `broken=true`，不得使用当前 `L`；只能由 `away` 继续；`away` 清除后仍 broken → `EVIDENCE_LOST`。
- `resume` 清除 `away/suspended` 后，在途 `bornProven` 请求只能沿 `lineageProven` 的当前 `L` 或原 anchor 继续；两者都不可用 → `EVIDENCE_LOST → AD_ABANDONED`。
- **反例**：恢复后新 `adBasis` 的 `e0` 与请求直线不一致（例如新 L=2000 vs 请求直线应为 65000）→ 不得因 `mode==PF` 就用 2000；请求 `broken` → `EVIDENCE_LOST → AD_ABANDONED`，避免把已过期广告错误保留/发奖。

> 实现要求（内部，不持久化）：`launchAdPlayback` 不改写出生标记；`createAdRequest` 时记录 `born*`、`creationAnchor`、`adCreatedMono`；基座切换时对每个在途 `bornProven` 请求计算并保存 `lineageProven`。不得写入存档或公开类型。若快照缺失（进程重启），按冷启动 R4 处理。

#### 6.4.3 仲裁状态表

| 状态 | 已登记回调 | 无回调，`bornProven` | 无回调，`bornCursor` |
|---|---|---|---|
| **PF** | 先按固定 `mapping` 处理（D-15），永不改判 | `adClockNow`（away/anchor/lineage L）：`>expiresAt` → `AD_EXPIRED`；否则保留；`broken`/`undefined` → `EVIDENCE_LOST` | 不适用（PF 下新建即 `bornProven`） |
| **BACKGROUND_AWAY** | 登记后延后到 SHOW/`conclude`；不重复仲裁 | 不做正常超时；看门狗仅在单调连续时按 R4 兜底；基座失效则撤销 | 同 R4 看门狗 |
| **恢复中，PF 未重建**（`conclude`） | 先处理回调 | `adClockNow` 同上；`undefined` → `EVIDENCE_LOST`，在本次 SHOW 收尾统一 `AD_ABANDONED` | `C > expiresAt` → `AD_EXPIRED`（R4） |
| **UNPROVEN**（PF 期广告后基座失效） | 先按登记时固定的 `mapping` 处理（可信则完成，不可信则 `FAILED`），不改判 | 无回调 → `EVIDENCE_LOST` → SHOW 收尾 `AD_ABANDONED` | `C > expiresAt`（R4） |
| **冷启动**（无内存 session） | 无内存回调 | **`AD_ABANDONED`**（R4，不用 `C` 过期） | 同左 |

#### 6.4.4 反例验证（任务书给定）

```
createdAt=1000, timeout=60000, expiresAt=61000
C=65000, L(m)=2000
```

| 路径 | 结果 |
|---|---|
| 旧设计：恢复期 `C > expiresAt` | `65000>61000` → 误判 `AD_EXPIRED`（**错误**：广告仅经过 1000ms） |
| 新设计：`adClockNow=2000` | `2000>61000` 为假 → **保留 `SHOWING`**；PF 重建后仅当 `L>61000` 才过期 |
| `adClockNow` 不可用 | `EVIDENCE_LOST` → 本次 SHOW 收尾 `AD_ABANDONED`（证据不可恢复，非"过期"），不无限保留 |
| 真实后台已使广告钟到达 65000 | `65000>61000` → `AD_EXPIRED`（正确） |

#### 6.4.5 可执行级伪代码

```
arbitrate(req, ctx):                    // tick 或 conclude；foreground && READY && offline==null
  if req.terminal: return
  if pendingReceipt(req): processReceipt(req); return       // D-15：有效结果优先
  if req.bornCursor:                                        // R4 UNPROVEN 契约
      if ctx.C > req.expiresAt: terminate(AD_EXPIRED); return
      return
  now = adClockNow(req, ctx)
  if now === undefined: markEvidenceLost(req); return        // 不在此时用 C 过期
  if now > req.expiresAt: terminate(AD_EXPIRED)              // 严格 >，含端点
  // else keep SHOWING；等 PF 重建后的下一次仲裁

onShowRestoreEnd(req):
  if req.terminal or pendingReceipt(req): return             // 回调优先
  if markEvidenceLost(req): terminate(AD_ABANDONED)          // 单次、确定性收尾
```

- `AD_ABANDONED` 只在"证据不可恢复且无已登记回调"时使用；**不是** `AD_EXPIRED`，不改变 `expiresAt` 语义。
- 已登记回调（可信或不可信）一律先处理，跨恢复不改判（INV-T08）。
- 仲裁点唯一：前台 `tick`、`concludeAdsOnRecovery`、看门狗；终态守卫防重复；`offline`/`!foreground` 不做正常超时。
- 看门狗：`bornProven` 且单调连续时按 `total+5000ms` 兜底；基座失效时撤销（不用 `C`）；`bornCursor` 维持 R4。
- `COMPLETED`、`REWARDED` 仍是两次独立物理提交，同一 FIFO 任务连续完成；失败走冻结恢复。

## 7. 后台区间责任算法（F04 摘要）
权威细节见 [BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md](BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md) §2–§5。

- 责任证据：物理 `offline` / 已提交报告覆盖 `realCovered` / **真实零区间 `b<=a`** / 活跃 `PENDING` / `FROZEN_RECOVERY_REQUIRED`；**版本号与队列历史不是证据**。
- **三阶段**：`onHide` 同步创建 `PENDING`；`hideTask` 出队先保证责任（即使 `platformVisible` 已为 true，若 `showTask` 未完成也不得假设其接管）；`showTask` 先消费遗留 PENDING 再结算，并记录 `lastCompletedShowVersion`。
- `onHide` 固定 `a = sampledLogical`；`hideTask` 出队另采样仅用于建档与诊断；`a` 是 ONLINE 推进上限。
- `a==C` **不是**零时间：真实零 = `a`、`b` 可证明且 `b<=a`；`b>a` 必须 `realCovered(a,b)` 或 `start<=b` 且 `[a,start)` 有真实覆盖；1ms/3s/65s 一律不得跳过。
- `C<a`：`runAdvance(a)` 结算 `[C,a)`；`C=a`：开会话（除非真实零/覆盖）；`C>a`：必须 `explainAhead` 来源链/报告（数值 `δ/e0` 不足），否则 `AHEAD_UNEXPLAINED`；`explainAhead` 不替代 `realCovered`。
- **`a` 不可证明的唯一规则**：BE-009 wall 门禁通过才 `start=max(C,sampledWall)`，否则 `CLOCK_ERROR`；不伪造 `a`、不做 ONLINE。**前向跳变不新增拒绝/上限**：仍按 BE-009 接受墙钟；若 `start>b` 且无 `realCovered` → `AHEAD_UNEXPLAINED`。
- **冷启动裁决（P2-01）**：冷启动不假设旧 AHEAD 已解释，也不重建内存 ledger；只按持久化 `offline`/报告与 BE-009 `synthesize` 恢复；活动广告按 R4 终态，不发未证明奖励；记录 `COLD_START_DIAGNOSTIC`。失败关闭仅限进程生命周期；跨重启保留诊断需修改存档协议（禁止），此限制交冻结裁决。
- `AHEAD_UNEXPLAINED`：不建档、不改 `C`、不改报告；冻结 `SAVE_UNCERTAIN`。`recoverSave` 物理成功**不代表**偏移已解释：在 `adoptLoaded`/`restoreForeground` 之前拦截，保持 FROZEN/诊断/PENDING，返回 `PENDING_RECOVERY_REQUIRED`，不静默恢复业务（重启丢失为已知内存态限制）。
- `HIDE1→SHOW1→HIDE2`：SHOW1 未提交最终报告 → 仍属 bg1；报告已提交 → 新会话从 `max(endedAt,a)`；已发布 RUNNING → 真正前台。
- 最终报告窗口：`[R_end,a]` 前台（可证明时），`[a,b]` 后台，新会话 `startedAt=max(R_end,a)`；必须同时断言 `offline` 边界、`acc/lostMs`、额度与金额。
- 0ms 仅真实零 `b<=a` 或 `realCovered(a,b)` 时跳过；`b<=start` 不足；不新增额度、不强制每次 HIDE 出新报告。

---

## 8. 广告事务交接（F06/F05）

- **两次独立物理提交**：`COMPLETED`、`REWARDED`；同一 FIFO 业务任务内连续完成；不是单一物理原子事务。
- 允许在**事务开始前**暂停（结果已登记但 `adResultTask` 未开始 → `!foreground`/`offline` 时早退，保留下一次 `SHOW` 收尾）。
- 事务一旦开始（`advanceConfirmedTo`/`COMPLETED`）：必须连续完成；可见性不改变已开始事务。
- `UNCERTAIN/SAVE_IO`：`freezePersistence`；`recoverSave` 先物理裁决，再以 `COMPLETED` 前态 `applyAdReward` 确定性重放一次。
- 不重复发奖、不追溯、`completedAt` 固定、`rewardAt=前态 C`、`request.reward` 锁定（D-09/D-15/D-18/§6）。
- 拒绝 A1 的"延期 COMPLETED"（会改变 D-09/§2.6 语义）；如未来需要，须设计方正式改规则。

---

## 9. 迁移门控

`upgradeSaveConfiguration` 开始前必须同时满足：

1. `state.offline === undefined`；
2. `!activeAdPending(state)`（无 `CREATED/SHOWING/COMPLETED`）；
3. 报告窗口已结束（无 `PENDING_HIDE_COMMIT` 的 `HIDE`）。

否则：停在 `PENDING_HIDE_COMMIT`/`BACKGROUND`，由 `hideTask` 建档；下次 `SHOW` 按"旧配置补算 → 广告收尾 → 迁移 → 开放命令"继续。修复 `R5-AUDIT-02`（`DP-A2-AUDIT02` 红测：无门控时 `FROZEN/MIGRATION_FAILED`）。保留 `BE10-OBS-A` 的 `MIGRATION_FAILED` 守卫，不重新打开热切配置支持。

---

## 10. 持久化失败出口

见 [DESIGN_REVIEW_RESPONSE.md](DESIGN_REVIEW_RESPONSE.md) §6 与 [LIFECYCLE_TRANSITION_DESIGN.md](LIFECYCLE_TRANSITION_DESIGN.md) §7：`CLOCK_ERROR` 保持 `PENDING`；`SAVE_IO/SAVE_UNCERTAIN/FROZEN` → `FROZEN_RECOVERY_REQUIRED`；`recoverSave` 先物理裁决（可能已落盘）再合成；同一 `id` 不重复分配；`SAVE_UNCERTAIN` 不双开会话。

---

## 11. INV-T01～T14

以 [INVARIANT_VERIFICATION_MATRIX.md](INVARIANT_VERIFICATION_MATRIX.md) 为唯一口径：T01 同坐标；T02 时间差不丢弃；T03 基座有证明；T04 偏移可解释；T05 通知身份+出队重检；T06 区间责任；T07 恢复后业务连续；T08 已登记判定不可变；T09 不夹取；T10 BE-009 不变；T11 持续时间坐标；T12 责任证据；T13 事务连续完成；T14 迁移门控。

---

## 12. R5-B 实施边界

- 允许改：`packages/game-application/src/ad-time.ts`、`application.ts`；新增/调整测试（不修改原断言）。
- 禁止改：`packages/contracts/`、`docs/`、`config/`、`packages/game-core/`、`packages/game-config/`、`save-*.ts`、`ad-reward.ts`、`ad-policy.ts`、BE-009 三槽、前端、历史报告。
- 公开契约：零新增错误码；`BEGIN_AD`/`AdProvider` 语义不变；不新增公共类型。

---

## 13. 新增验收场景（设计阶段，不伪造 R5-B 绿测）

- `ACC-E0-*`：非零 `e0`、正负容差、重复投影累计、PF-1 失败降级。
- `ACC-EXP-*`：AHEAD_GAP 下 `expiresAt-1/expiresAt/expiresAt+1`。
- `ACC-UNPROVEN-*`：R4 冷加载自定义端口契约、超时/看门狗、恢复后新广告。
- `ACC-CELL-*`：`C<a/C=a/C>a`。
- `ACC-INTERVAL-*`：长任务后 HIDE/SHOW 同时出队、`HIDE1→SHOW1(中断)→HIDE2→SHOW2`。
- `ACC-CROSSDAY-*`：跨业务日与 GOLD 资格。
- `ACC-SDK-*`：SDK 延迟/异步提交只消耗窗口。
- 原 `GATE-ORIGINAL`、`GATE-A1`、`GATE-A2`、`GATE-REG140` 全部保留。

---

## 14. 已作废的历史规则

| 来源 | 作废规则 | 替代 |
|---|---|---|
| A1 `LIFECYCLE` §3 L2 | 更新 `SHOW` 可覆盖 `HIDE` 并跳过新会话 | 责任证据判定（§7） |
| A1 `LIFECYCLE` §5 | `currentVersion !== hideVersion` 即跳过建档 | 禁止；仅报告/会话覆盖或 0ms |
| A1 `LIFECYCLE` #8/#9 | 新 `SHOW` 到达即可直接恢复（模糊） | 覆盖检查 + `hideTask` 建档 |
| A1 `LIFECYCLE` #10 | `COMPLETED` 后由下次 `SHOW` 发奖 | 同一任务连续完成；失败走恢复 |
| A2 `TIME_COORDINATE_PROOF` PF-4 | `C-L≤2·tol` 全局上界 | `δ≤2·tol-e0` 关系；e0 追踪 |
| A2 `PROPOSED` §3.3 / `UNPROVEN` | `δ>2·tol` 或 `UNPROVEN` 直接拒绝/降级 | 按 PF 可采纳性；UNPROVEN 保留 R4 广告契约 |
| A2 `BACKGROUND` §5 | `hideTask` 用出队 `sampleClock()` 作推进目标 | 通知固定 `a` 为上限 |
| A2 `DESIGN_REVIEW_RESPONSE` §5 | "物理原子事务" | 两次独立提交、同一 FIFO 任务连续完成 |
| A2 `R5_B` §6.1 (F07 前) | 恢复期无回调 live `SHOWING` 按 `C` 判定 | `adClockNow` 证据链；`C` 仅 `bornCursor`（§6.4） |
| A2 `BACKGROUND` §5.5 (F07 前) | `if (offline != null) return OK` | `reuseOrClassify`（`startedAt<=a` 或 `explainAhead` 来源链/报告） |
| A2 `BACKGROUND` §5 (F07 前) | `hideTask` 用未来 `b`/出队采样判定跳过 | 不依赖 `b`；通知 `a` 为 ONLINE 上限；`b` 仅 SHOW 结算 |
| F07-R1 `BACKGROUND` §2/§5.5 | `platformVisible=true && a==C` → NO_TIME_SKIP | 真实零 `b<=a` 或 `realCovered`；`a==C`/`b<=start` 不跳过 |
| F07-R1 `BACKGROUND` §5.5 | `a undefined → classifyAhead` 与 `a undefined → wall fallback` 并存 | 唯一规则：BE-009 wall 门禁的 wall-fallback，否则 `CLOCK_ERROR` |
| F07-R1 `BACKGROUND` §5.5 | `C-L(m_hide)` 匹配 `δ/e0` 即视为可解释 | 必须 `explainAhead` 来源链/报告；数值匹配不足 |
| F07-R1 `R5_B` §6.4 | `bornProven` 在 `launchAdPlayback` 记录 | 绑定 `createAdRequest`；启动不得改写 |
| F07-R1 `R5_B` §6.4 | 当前 `mode==PF` 直接使用 `L(m)` | 必须 `lineageProven(req,currentGeneration)`；否则 `EVIDENCE_LOST` |
