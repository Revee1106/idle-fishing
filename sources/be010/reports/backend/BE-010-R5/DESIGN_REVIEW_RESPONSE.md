# BE-010-R5-A2 · 设计审核回执（R5-DESIGN-01～05 与审计处置）

- **阶段状态**：`BE-010_R5_A_DESIGN_READY_FOR_REVIEW`（设计收口完成，**非 FROZEN / 非 FINAL**）
- **固定 R4 基线**：`1f45ee0294db8131a9160644ef4409f6498b8119`
- **原 R5-A 门禁**：`BLOCKED_MISSING_ORIGINAL_REVIEW_EVIDENCE` 已关闭（原 61 项证据摘要 `61/61 OK`；原探针真实复跑 `11 项 / 5 pass / 6 fail`，与原始日志逐项一致）
- **证据**：`evidence/gemini-r4-original/`、`evidence/design-probes-a1/`、`evidence/design-probes-a2/`

---

## 1. R5-AUDIT-01～04 实际处置

| 编号 | 是否为冻结设计下的真实缺陷 | 是否正式支持路径 | 是否被其他问题覆盖 | 是否新增正式整改项 | 严重级别 | 验收门禁 |
|---|---|---|---|---|---|---|
| `R5-AUDIT-01` | **是**（`DP-B2` 红测：`hide2=NO_CHANGE`、`offline=null`、`lag=65500`、`AD_EXPIRED`） | 是：正式 `ThreeSlotSaveRepository` 的冷启动/恢复迁移 + 生命周期 `HIDE` | 与 `BE10-R4-QA-02` 同源，但触发点不同（`MIGRATING` 尾部 vs `OFFLINE_SETTLING` 通知期空操作）；不互相覆盖 | 纳入 `QA-02` 生命周期收口，不单列新编号；由准则 L1/L2/L3 修复 | **P1**（同一冻结门禁） | `ACC-LIFE-06`（`DP-B2` 绿测化）+ `ACC-MIGRATE-01` |
| `R5-AUDIT-02` | **是**（`DP-A2-AUDIT02` 红测：`FROZEN/MIGRATION_FAILED`、`adStatus=SHOWING`、旧配置留存） | 是：冷启动/恢复升级在 `initialize`/`recoverSave` 中执行，属正式迁移窗口；不是 P3 的运行中热切 | 与 `QA-02` 共享报告窗口，但后果是**迁移顺序/冻结**，`QA-02` 是**后台区间遗漏**；不覆盖 | **是**，新增整改项 `R5-AUDIT-02`（L3 增加 `!foreground`/活体广告门控） | **P2**（强制冻结与恢复，业务中断；无数据丢失） | `ACC-MIGRATE-02`（`DP-A2-AUDIT02` 绿测化）+ `r2-version` 5/5 回归 |
| `R5-AUDIT-03` | **是**（`DP-A2-AUDIT03` 红测：`lag=66100ms`、`AD_EXPIRED`） | 是：`createGameApplication` + 自定义 `SaveRepository` + `recoverSave` 的公开路径 | 与 `QA-01` 同根（双轨），但入口是 `adoptLoaded` 且 `formalSave=null`；`IND-A3` 只覆盖 `CLOCK_ERROR` 失败，不覆盖同进程收养 | **是**，新增整改项 `R5-AUDIT-03`（同身份不重置基座） | **P2**（单次恢复后广告窗口被吞，业务可继续） | `ACC-CUSTOM-04`（`DP-A2-AUDIT03` 绿测化） |
| `R5-AUDIT-04` | **是**（`DP-A2-AUDIT04` 红测：`lag=65100ms`、`cursor=3000` vs `wall=68100`、`AD_EXPIRED`） | 是：报告窗口 `HIDE` + 后台登记回调 + 下一次 `SHOW`（正式 `ThreeSlotSaveRepository`） | 属 `QA-01` 在 `!offline` 分支的同源表现；`IND-B1` 不覆盖"后台回调先登记"的变体；`AUDIT-04` 的 `mono` 旧采样是放大器 | **是**，新增验收项 `ACC-AUDIT-04`；修复归入统一协调器（移除提交后重绑） | **P2**（与 `QA-01` 合并计级，不单独升 P1） | `ACC-AUDIT-04`（`DP-A2-AUDIT04` 绿测化） |

**与 `BE10-OBS-A` 的区别**：`BE10-OBS-A` 是"运行中热切配置 + 活体广告 → `MIGRATION_FAILED` 防御守卫"，正式路径不支持热切，故保持**非阻断观察项**，不重开。`R5-AUDIT-01` 是**生命周期所有权被 `runStateValue` 抢设导致 `hideTask` 被 `NO_CHANGE` 杀死**，与配置热切无关；`R5-AUDIT-02` 是**正式升级窗口中缺少前台/活体广告门控**。两者均不以 `BE10-OBS-A` 为整改依据。

**AUDIT-04 的定量边界**：PF 可采纳时 `δ = C - L(m) ≤ 2·tol - e0`，其中 `e0 = L0 - w0` 随基座携带（`TIME_COORDINATE_PROOF.md` §2 PF-4）。`DP-A2-AUDIT04` 的 65s 差异来自 `L` 与 `C` 的双轨原点，而不是 `mono` 旧采样单独造成。

---

## 2. R5-DESIGN-01 回应（持续时间坐标一致性）

完整证明见 [TIME_COORDINATE_PROOF.md](TIME_COORDINATE_PROOF.md)。要点：

1. **PF 持续不变量**：`PF-1..PF-5`。`L(m)-w = e0 + Δm - Δw`，故 `L(m) ≥ w + e0 - tol`；结合 `C ≤ H ≤ w + tol` 得 `δ = C - L(m) ≤ 2·tol - e0`。**不声称固定全局上界**；`e0` 由基座携带，单次 `project` 变化 `≤tol`，正式恢复重锚。
2. **业务与广告职责分离**：业务 `T=max(L,C)`；广告严格取 `L`。A1 的 `target=mappedLogical` 只在 `δ≤0` 时成立；`δ>0` 时保留 `δ`，不强制对齐。
3. `projectedLogical < C` 的合法转换：PF 可采纳 → 继续使用 `L` 创建/判定广告（`createdAt ≤ C` 由 `save-validation.ts:159` 保证），`δ` 由 `INV-T04` 解释；只有 PF 不可采纳（`m<m0`、PF-1 失败、数值越界、配置缺失）才把**广告证据**降级为 `UNPROVEN_CURSOR_ONLY`，业务推进不受广告墙钟交叉校验额外阻断。
4. 未采用任何禁止手段；`INV-T01..T04` 以 `CONDITIONAL_PROVEN` 给出，条件在文中显式列出。

---

## 3. R5-DESIGN-02 回应（不可信状态的合法恢复）

### 3.1 模式与合法证据源

| 模式 | 有效成员 | 可信基座证明来源 |
|---|---|---|
| `PROVEN_FOREGROUND` | `active`、`anchors[]` | (1) 新建存档同刻 `(at,m0,at)`；(2) 正式恢复的 `adBasis`（`worldTarget==worldAtSample` 且墙钟 ≤tol）；(3) 精确 `C==w` 的同刻（严格相等，不放宽）；(4) 自定义端口首建对齐 `C==wall && target==wall`；(5) 同身份收养后 `suspended` 的 `project()` 成功 |
| `BACKGROUND_AWAY` | `suspended`、`away` | 仅来自一次 `PROVEN_FOREGROUND` 的 `hide()`；`away` 由 `anchors` + 墙钟/`highWater` 映射成功才建立 |
| `UNPROVEN_CURSOR_ONLY` | `worldFallback` | 无广告证明；仅相对推进 |

### 3.2 状态转换矩阵

| 事件 \ 当前状态 | `PROVEN_FOREGROUND` | `BACKGROUND_AWAY` | `UNPROVEN_CURSOR_ONLY` |
|---|---|---|---|
| **冷启动（`adoptLoaded`，新实例/新世代）** | `clear()` → `UNPROVEN`（`worldFallback={C,m}`） | 同左 | 保持 `UNPROVEN` |
| **同进程 `recoverSave`（同身份）** | 保留模式与 `anchors`；若 `m<A.mono` → `UNPROVEN` | 保留 `suspended/away` | 保持；若恢复给出 `adBasis` 则按 `PF` 重建 |
| **单调重置（`m < A.mono`）** | `invalidateForeground` → `UNPROVEN`；旧世代关闭 | `project` 失败 → `UNPROVEN` | 保持 `UNPROVEN`（重置 `worldFallback`） |
| **墙钟回拨超容差（`CLOCK_ERROR`）** | 业务门关闭（`ERROR`），模式不变但不采样 | 同左 | 同左；恢复后重新采样 |
| **墙钟恢复后正常采样** | PF 继续（`PF-1` 校验） | 不自动升级；必须经 `SHOW` | **不自动升级**（仅"看起来正常"不算证据） |
| **failed-HIDE（CLOCK/存储失败）** | → `BACKGROUND_AWAY`（`suspended` 保留；`away` 仅在映射成功时建立） | 保持 `BACKGROUND_AWAY`；责任 `PENDING_HIDE_COMMIT` | 保持；责任 `PENDING_HIDE_COMMIT` |
| **正常 `HIDE`** | → `BACKGROUND_AWAY`；`away` 建立或 `undefined` | 重复 `HIDE` 不覆盖首条证据 | 保持 `UNPROVEN`（不伪造 `away`） |
| **正常 `SHOW`（`resume`）** | 若 `version` 匹配且 `project` 成功 → `PF`（新世代）；否则 → `UNPROVEN` | `project(suspended)` 成功 → `PF`；失败 → `UNPROVEN`（`suspended` 保留） | `project` 无源 → 保持 `UNPROVEN`；仅当正式恢复给出 `adBasis` 或 `C==w` 的精确证明才进入 `PF` |
| **自定义端口 `SHOW`（无 `restoreForeground`）** | 若 `C==wall && target==wall` → `PF`；否则 → `UNPROVEN` | `project` 成功 → `PF`；否则 `UNPROVEN` | 保持 `UNPROVEN`，直到对齐写入/证明事件 |
| **新世代/删除** | `clear()` → `UNPROVEN`（或 `DELETED`） | 同左 | 同左 |
| **`WORLD_ONLY` 结束** | 由 `adBasis` 重建 `PF`；`adBasis=null` → `UNPROVEN`，或按 `δ`/PF 可采纳性保留 `PF` | 由 `resume` 决定 | 保持 |
| **后台回调登记** | 不改变模式；固定 `mapping` | 由 `away` 映射；失败固定 `AD_TIME_UNVERIFIED` | 无 `away` → 固定 `AD_TIME_UNVERIFIED` |

### 3.3 `UNPROVEN` 的公开业务契约与恢复条件（F03）

**公开契约不变**：`UNPROVEN` 下 `BEGIN_AD` 仍成功，请求 `CREATED→SHOWING`，`createdAt=C`、`expiresAt=createdAt+requestTimeoutMs`；回调在登记时固定为 `AD_TIME_UNVERIFIED`，终态 `FAILED`、`completedAt` 不存在、不消耗配额、不发奖；看门狗与正常超时保持 R4（超时按 `C > expiresAt`）。原 `r4-time-evidence.test.ts:358-381` 不受影响。

恢复为 PF 后**只影响新广告**；旧回调不重解释。必要条件是出现 §3.1 中至少一种证明来源，并满足：

1. 出现 §3.1 中至少一种**证明来源**，建立新的 `PROVEN_FOREGROUND` 世代（`active` 与 `anchors[]` 同刻写入）；
2. 旧锚点世代关闭（`close(mono)`），新世代不与旧世代重叠（重叠回调仍 `AD_TIME_UNVERIFIED`）；
3. 已登记的旧回调 `pendingAdReceipt.mapping` **不重算**（`INV-T08`）；已写入的 `COMPLETED/REWARDED/FAILED` 不回写；
4. 证明事件之后创建的新广告才使用新 `L`；`createdAt/expiresAt` 不追溯。

**非永久拒绝的证明**：任何合法 `HIDE→SHOW` 都会先经 `hideTask` 建立/复用离线会话，再由 `restoreForeground` 的 `adBasis`（长区间）或精确 `C==w`（0ms 同刻）重建 `PF`；因此 `UNPROVEN` 至多持续到下一次可证明的恢复事件。`IND-C1` 已实测该恢复路径。

**验证**：原探针 `IND-C1`（mono 重置后新单先 `AD_TIME_UNVERIFIED`，HIDE→SHOW 后精确 `REWARDED`）、`IND-C2`（不可信回调在时钟恢复 + HIDE→SHOW 后仍 `AD_TIME_UNVERIFIED`）、`IND-D1`（已登记映射跨恢复不可变）均 `PASS`；A1 `DP-A1..A4`/`DP-B1` 为恢复失败方向的红测。R5-B 需补 `ACC-UNPROVEN-01..04` 覆盖墙钟恢复/自定义端口/新世代。

---

## 4. R5-DESIGN-03 回应（真实后台区间不得遗漏）

完整矩阵见 [BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md](BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md)。A1 §5 的"`currentVersion !== hideVersion` 可跳过建档"规则**作废**，替换为责任判定：

- 责任证据 = 物理 `state.offline` / 已提交报告覆盖 / 活跃 `PENDING_HIDE_COMMIT`；版本只用于 `SHOW` 仲裁。
- 0ms 仅在**真实零区间 `b<=a`** 或 `realCovered(a,b)` 时允许跳过；`b<=start`/`a==C` 不足；1ms/3s/65s 一律建档或复用已有覆盖会话（F07-R3 修订）。
- 报告提交窗口后的区间必须新会话；报告不可追加；`WORLD_ONLY` 只属于会话内的世界追赶，不作为通用替代。
- 不新增离线额度/收益规则；不强制每次 `HIDE` 出新报告；重复 `HIDE` 复用同一会话。

---

## 5. R5-DESIGN-04 回应（广告物理事务与生命周期交接）

### 5.1 事务阶段与 HIDE 边界

| HIDE 到达阶段 | 是否已开始物理事务 | 允许暂停？ | 必须安全完成？ | 处理 |
|---|---|---|---|---|
| 结果已登记、`adResultTask` 尚未开始 | 否（仅内存 `pendingAdReceipt` 固定） | **是**（暂停"开始"） | 否 | `!foreground`/`offline` 时任务早退（`application.ts:1099`），保留固定映射，下一次 `SHOW` 由 `concludeAdsOnRecovery` 继续；不新增语义，R4 已有该延期路径 |
| `advanceConfirmedTo` 提交中 | 是（已开始） | 否 | **是** | FIFO 串行：`hideTask` 排在其后；本任务连续完成 `COMPLETED→REWARDED`（两次独立提交） |
| `COMPLETED` 写入前（同一任务已推进） | 是 | 否 | **是** | 同上；不得因可见性回滚 |
| `COMPLETED` 写入中 | 是 | 否 | **是** | IO 完成后继续 |
| `COMPLETED` 已确认、`REWARDED` 写入前 | 是 | **否** | **是** | 同一任务立即写 `REWARDED`；**不采纳 A1 的"延期 COMPLETED/发奖"路径**（见 §5.2） |
| `REWARDED` 写入中 | 是 | 否 | **是** | 完成后 `hideTask` 才执行 |
| 奖励提交 `UNCERTAIN/SAVE_IO` | 是（不确定） | 否（冻结） | 由恢复完成 | `freezePersistence`；`recoverSave` 先按物理最新槽裁决，再以 `COMPLETED` 前态确定性重放一次 |
| 恢复中重算奖励 | 是（`COMPLETED` 已持久化） | 不适用 | 是 | `applyAdReward(COMPLETED)` 确定性；`request.reward` 已锁定；不重复 |
| 配置迁移提交中 | 迁移本身 | 否（迁移原子） | **是** | 迁移前已保证无 `offline`、无活体广告（L3 + `activeAdPending` 守卫）；`hideTask` 在迁移后建档 |

### 5.2 冻结依据与拒绝 A1 延期路径

- **D-09 两次物理提交**：`COMPLETED` 与 `REWARDED` 为两次独立提交；本设计让同一任务连续完成，不拆分、不延迟，保持 D-09 与 D-15 的 FIFO 仲裁与终态不可撤销。
- **D-18 活动广告预留**：`reward` 在创建时锁定，`applyAdReward` 使用 `COMPLETED` 前态与锁定奖励，确定性可重放。
- **`rewardAt` 冻结**：按 `FINAL_DESIGN_SPEC.md` §6，`rewardAt = before.cursorMs`（已确认 `COMPLETED` 物理前态）；它由先执行的 `advanceConfirmedTo(mapping.logical)` 决定，不在发奖或迁移时用处理时刻重算。
- **FINAL_DESIGN_SPEC §2.6 顺序**：旧配置补算 → 广告收尾 → 配置迁移 → 开放命令。A2 在 L3 中新增"存在活体广告/未结 offline 时不得开始迁移"，从结构上保证顺序；`DP-A2-AUDIT02` 证明 R4 缺失该门控。
- **为什么不能"延期 COMPLETED 发奖"**：`COMPLETED` 的写入是广告事务的确定性前态；把 `COMPLETED` 本身延期到下一次 `SHOW`，会让 `completedAt` 与业务游标/离线结算的相对顺序变得依赖平台可见性，超出冻结语义授权。A2 结论：**只能在事务开始前暂停；一旦开始，就在同一 FIFO 业务任务内连续完成两次独立物理提交（`COMPLETED`、`REWARDED`），不是单一原子事务**；任一提交失败由 `recoverSave` 按冻结协议以 `COMPLETED` 前态确定性重放。若未来要求延迟 `COMPLETED`，需设计方正式修改 D-09/§2.6，本阶段不扩大授权。
- **不追溯收益**：迁移不重算旧奖励；报告 `adRewardGold` 与 `adClaimed` 不可变。

---

## 6. R5-DESIGN-05 回应（后台责任状态的完整失败出口）

### 6.1 责任状态

| 状态 | 判定 | 物理确认条件 |
|---|---|---|
| `NONE` | 前台或已结清 | 无 `offline`，无待处理 `PENDING` |
| `PENDING_HIDE_COMMIT` | 已到达 `HIDE` 但未物理建档 | 无 `offline`，存在活跃通知/claim（内存） |
| `OWNED_BY_OFFLINE_SESSION(id)` | 已建档 | 物理 `state.offline.id == id` |
| `COVERED_BY_REPORT` | 已结算 | 已提交报告 `[startedAt,endedAt]` 覆盖区间 |
| `FROZEN_RECOVERY_REQUIRED` | 冻结/不确定 | `persistence.status == FROZEN` |
| `DELETED` | 已删除 | 物理删除完成 |

### 6.2 失败出口矩阵

| 事件 | 责任归属 | 物理确认 | 重试 / 恢复 |
|---|---|---|---|
| 正常提交 | `OWNED(id)` | `offline` 落盘 | 下一次 `SHOW` 结算 |
| `CLOCK_ERROR`（采样非法/回拨） | 保持 `PENDING`（不写盘） | 无新槽位 | 时钟恢复后下一次采样/`SHOW` 重试；进程重启后由 `initialize`/`recoverSave` 的 `wall>cursor` 合成 |
| `SAVE_IO` | `FROZEN_RECOVERY_REQUIRED` | 无新槽位（写失败） | `recoverSave` 扫描；`restoreForeground(true)` 合成 |
| `SAVE_UNCERTAIN` | `FROZEN_RECOVERY_REQUIRED` | **可能已落盘** | `recoverSave` 读取物理最新槽：若已有 `offline` → `OWNED`；否则合成；不重复分配 id |
| 持久化 `FROZEN`（配置/校验） | `FROZEN_RECOVERY_REQUIRED` | 原槽保留 | 仅合法 `recoverSave`；不绕过门禁 |
| 新 `SHOW` | 若 `PENDING` → `showTask` 内建档后结算；若 `OWNED` → 正常结算 | 见 `restoreForeground` | 不依赖"队列曾有 hideTask" |
| 重复 `HIDE` | 合并到同一 `PENDING`/`OWNED` | 最早采样保留 | 不重复额度/报告 |
| 删除 | `DELETED` | 清除通知与 `offline` | 不再建档 |
| 新世代 | `NONE`/`UNPROVEN` | `clear()` | 旧责任作废（身份隔离） |
| 进程重启 | 由持久化推导：`offline` → `OWNED`；否则 `wall>cursor` 时由 `initialize`（正式端口）合成 | 物理槽 | 自定义端口：保持 `OFFLINE_SETTLING` 门禁（既有行为），不新增结算 |
| `recoverSave` | `OWNED` 或 `FROZEN` | 三槽扫描 | 事务前态恢复；`adoptLoaded` 不重置同身份基座 |

**防重复**：`sessionId` 由 `epoch:offline:nextObjectSeq` 决定；失败提交不推进 `state`；恢复按物理最新槽裁决，已存在 `offline` 且 `startedAt<=a`（或报告/`δ` 可解释）才复用；不因写失败重复分配身份或重复创建会话。

---

## 7. 证明状态与剩余风险

| 项目 | 状态 |
|---|---|
| 原始证据恢复（61 项 + 原探针复跑） | `SATISFIED` |
| `QA-01/QA-02` 根因复核 | `SATISFIED`（原探针 + A1/A2 红测） |
| `R5-AUDIT-01..04` 处置 | `SATISFIED`（01/02/03/04 均有实测红测） |
| `R5-DESIGN-01..05` 设计闭环 | `SATISFIED`（证明条件显式） |
| `INV-T01..T10` | `CONDITIONAL_PROVEN` / `PROVEN`，见不变量矩阵 |
| R5-B 验收方案 | `SATISFIED`（含原 140 项与全部探针） |
| 冻结规则冲突 | 无；`DESIGN-04` 未采用越权延期路径 |
| 生产源码/契约/配置/测试断言 | 零修改 |

**剩余风险（进入 R5-B 前需实现验证）**：

1. `PF-4` 的关系 `δ ≤ 2·tol - e0` 依赖 `e0` 追踪与 BE-009 `highWater/tol` 原校验；R5-B 必须用 `ACC-E0-*` 证明不放大容差、不假定 `e0=0`。
2. `AHEAD_GAP` 分支在真实平台很少出现，需构造 `WORLD_ONLY` + 墙钟漂移用例验证 `createdAt ≤ cursor` 与回调不被误判。
3. `UNPROVEN` 恢复门禁必须证明"仅时钟正常不升级"；`IND-C2`/`IND-D1` 已给出现有证据，R5-B 补自定义端口与新世代。
4. `hideTask` 在 `PENDING` 期间写失败后，`recoverSave` 的首要动作需保证"先物理裁决、后合成"，避免 `SAVE_UNCERTAIN` 双开。
5. 平台真机、微信 SDK、24h 性能等门禁仍 `NOT_RUN`，不因本设计改变。
