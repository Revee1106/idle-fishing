# BE-010-R5-A2 · 强制内部不变量验证矩阵（设计收口）

- **阶段状态**：`BE-010_R5_A_DESIGN_READY_FOR_REVIEW`（设计收口完成，**非 FROZEN / 非 FINAL**）
- **整体 R5-A 门禁**：原 `BLOCKED_MISSING_ORIGINAL_REVIEW_EVIDENCE` 已关闭
- **固定 R4 基线**：`1f45ee0294db8131a9160644ef4409f6498b8119`（源码 `5d380120cdb4b39801c2265f0858feb801f1a508`）

---

## 1. INV-T01 ～ INV-T10 逐条设计证明矩阵（§9）

> 结论标记说明：`CONDITIONAL_PROVEN` 表示条件已在 [TIME_COORDINATE_PROOF.md](TIME_COORDINATE_PROOF.md)、[LIFECYCLE_TRANSITION_DESIGN.md](LIFECYCLE_TRANSITION_DESIGN.md) §6–§7、[BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md](BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md) 中显式列出，且原始探针/红测已覆盖；`PROVEN` 表示由 BE-009 冻结字段与结构性质直接成立。`INV-T01～T10` 未发现规则冲突（无需 `DESIGN_BLOCKED`）。R5-B 实现仍需逐条落地验证。

| 不变量编号 | 强制规则内容 | 设计保障机制 | 形式化/设计证明依据 | 需防范的失效模式 | R5-B 对应验证用例（见验收方案） | 当前状态 |
|---|---|---|---|---|---|---|
| **INV-T01** | 广告 `createdAt`、`expiresAt`、`completedAt` 使用同一逻辑时间坐标。 | 方案 B 单一基座：`PROVEN_FOREGROUND` 下只有一份 `active = { logical, mono, wall }`；`sampleClock()` 驱动 `BEGIN_AD` 推进 `cursorMs` 至 `active.logical + (mono - active.mono)` 作为 `createdAt`；`expiresAt = createdAt + requestTimeoutMs`；`mapReceipt` 对 `(mono, wall)` 映射出 `active.logical + (mono_r - active.mono)` 作为 `completedAt`。 | 同一 `(active.logical, active.mono)` 原点决定的线性函数 $L(m) = \text{active.logical} + (m - \text{active.mono})$ 同时用于 `BEGIN_AD` 时刻与 `onResult` 时刻，故 $\text{completedAt} - \text{createdAt} = m_r - m_b$ 恒成立，误差严格为 `0ms`。若当前为 `UNPROVEN_CURSOR_ONLY`，则 `active = undefined`，回调判 `AD_TIME_UNVERIFIED`（不产生虚假 `completedAt`）。 | 任一路径在 `resume` 后偷偷调用旧 `resetWorldAnchor()` 导致 `sampleClock` 与 `mapReceipt` 分叉。 | `ACC-TIME-01..07`（覆盖 0ms～65s IO barrier 后新开广告 100ms 完成与边界过期） | `CONDITIONAL_PROVEN` |
| **INV-T02** | 业务游标可暂时落后，但异步提交期间的时间差不得被永久丢弃。 | 1. 新开局 `createGameRecord` 将唯一基座定在提交前的 `(initialMono, at)`；2. `restoreForeground` 将唯一基座定在 `WORLD_ONLY` 前已验证 `(worldAtSample, finishedMono, finishedWall)`（或同步投影），提交报告/迁移/广告收尾后**不重置**原点 `mono`；3. `dispatch`/`tick`/`hide` 通过 `sampleClock()` 沿同一条直线自动把异步 IO 期间流逝的 $\Delta m$ 追平。 | 设异步提交跨度为 $[m_1, m_2]$，基座固定于 $(L_1, m_1)$。提交结束时虽然 `state.cursorMs = L_1`，但下一次调用 `sampleClock()` 在 $m_2$（或之后 $m_3$）采样时得到 $L_1 + (m_3 - m_1) = L_1 + (m_2 - m_1) + (m_3 - m_2)$，提交期耗时 $(m_2 - m_1)$ 被完整保留并兑现，永不丢失。 | 在 `await commitCandidate` 之后用滞后的 `state.cursorMs` 配合最新 `mono` 调用重建锚点。 | `ACC-TIME-01..07`、`ACC-REC-01..04`（`0/1/3000/59999/60000/60001/65000ms` barrier 注入） | `CONDITIONAL_PROVEN` |
| **INV-T03** | 业务锚点重建必须证明逻辑时间与采样时刻对应。 | 仅有 4 种合法途径可建立或重建 `PROVEN_FOREGROUND` 基座：<br>(1) 新建存档：`(at, initialMono, at)` 同刻采样；<br>(2) 自定义端口首建且无滞后：`next.cursorMs === clock.wall && clock.target === clock.wall`；<br>(3) 从仍连续有效的 `suspended` 经单调/墙钟双校验 `project()` 重建；<br>(4) `formalSave` 完整 `restoreForeground` 在 `worldTarget === worldAtSample` 且墙钟容差内由 `adBasis` 建立。<br>其余场景（冷加载、`mono` 回退、`project()` 失败、`cursorMs > projectedLogical`）均只允许 `UNPROVEN_CURSOR_ONLY`。 | 每种途径都在创建时刻证明了 `logical === realTime(mono, wall)`；无法证明时禁止生成 `active`，只允许 `worldFallback` 做不发广告的相对推进。 | 历史 `cursorMs` 或超出直线的 `cursorMs` 被直接配对到当前 `mono` 建立 `PROVEN_FOREGROUND`。 | `ACC-CUSTOM-01..03`、`ACC-CLOCK-01..03`、`r4-time-evidence` 冷游标负例 | `CONDITIONAL_PROVEN` |
| **INV-T04** | 广告时间证据与业务推进之间的偏移必须可以依据冻结语义解释。 | 仅允许两种合法偏移且皆有冻结语义对应：<br>(1) **IO/节流未推进偏移**：`state.cursorMs < L(nowMono)`，因为异步写盘/自动保存节流尚未推进游标，下一次 `runAdvance` 即消除；<br>(2) **后台休眠单调滞后 / 墙钟差偏移**：后台期间单调停滞或合法墙钟微小波动，导致 `away` 映射值或 `restoreForeground` 墙钟终点不同于单纯前次 `mono` 差；此时依据 D-03/D-19（后台使用可信墙钟+单调交叉验证）与 BE-009（恢复使用有效墙钟）合理解释，且不强行将不可比段并入同一 `active`（若 `projectedLogical < confirmedCursorMs` 退回 `UNPROVEN_CURSOR_ONLY`）。 | 消除非法偏移（即因双轨原点不同产生的虚假滞后），仅留存可由 BE-009/BE-010 冻结条款逐条解释的未落盘滞后与后台时钟源差异。 | 未解释的偏移使同一时刻出现两个互相矛盾的前台时间参考。 | `ACC-LIFE-01..06`、`ACC-AD-01..06` | `CONDITIONAL_PROVEN` |
| **INV-T05** | 生命周期事件处理必须保留通知身份，并在队列执行时重新判断实际状态。 | `onHide()`/`onShow()` 与 `LifecycleProvider` 均生成携带 `{ eventId, version, kind, sampledMono, sampledWall }` 的通知并入队真实任务 `hideTask(notification)` / `showTask(notification)`；**废除 `onHide` 在 `OFFLINE_SETTLING` 时的空操作短路**，也废除 `restoreForeground` 尾部抢占设态阻塞 `hideTask`。队列出队时重新检查 `currentVersion`、`platformVisible`、`state.offline` 与 `persistenceValue`。 | 任何已到达的 `HIDE` 都以完整任务对象进入 FIFO；只有出队时检查确认“已存在更晚的 `SHOW`（`currentVersion !== notification.version`）”或“已有物理 `state.offline` 会话承担当前后台区间”才安全复用或跳过，不会在排队前误判未来的队列终点状态。 | 通知时基于瞬时 `runStateValue`（`OFFLINE_SETTLING`/`MIGRATING`）预设空操作或使后续任务报 `NO_CHANGE`。 | `ACC-LIFE-01..10`（direct/provider 覆盖报告/广告收尾/迁移各窗口 HIDE） | `CONDITIONAL_PROVEN` |
| **INV-T06** | 每段合法后台时间区间必须存在明确结算责任，不能静默遗漏。 | 建立后台责任不变量：`!platformVisible` 时（非 `DELETED`/`INITIALIZING`）必处于以下之一：<br>(a) `state.offline !== undefined`（`OWNED_BY_OFFLINE_SESSION`）；<br>(b) 队列中存在待执行的 `hideTask(currentVersion)`（`PENDING_HIDE_COMMIT`）；<br>(c) `persistence === 'FROZEN'`（`FROZEN_RECOVERY_REQUIRED`，下次恢复走 `synthesize`）。<br>报告提交后到达的 `HIDE` 促使后续 `hideTask` 立即开启新 `offline #2` 承接新后台区间。 | 在所有 14 种 HIDE 到达阶段矩阵中逐一证明：报告提交前打断→保留旧 `offline`；报告提交时刻或之后到达→旧 `offline` 已成报告 #1，新 `hideTask` 在同/次队列建立 `offline #2`。绝不出现“队列为空 + `!platformVisible` + `offline === undefined` + `READY`”的孤立态。 | `BACKGROUND + offline===undefined` 且无后继 `hideTask` 导致下一次 `SHOW` 跳过补算。 | `ACC-LIFE-04..09`（含 `DP-B1`/`DP-B2` 绿测化与报告数量/区间覆蓋全断言） | `CONDITIONAL_PROVEN` |
| **INV-T07** | 恢复完成后，正常玩家命令及新广告可继续运行。 | `restoreForeground` 在无挂起 `!platformVisible` 打断时完整执行旧配置补算 → 广告收尾 → 配置迁移 → 开放 `RUNNING` + 有效时间基座；恢复后的 `BEGIN_AD`、`START_FISHING` 等均在统一坐标上推进，新广告 100ms 合法完成并 `REWARDED`，下一条广告可正常接续。 | 新广告 `createdAt` 精确落在恢复完成后的真实逻辑时间，`expiresAt = createdAt + 60000`，不会因滞后错位在 100ms 过期；普通命令校验 `seq`/`revision`/`RUNNING`/`READY` 全通。 | 恢复后仍残留 `BACKGROUND`、`OFFLINE_SETTLING`、`active === undefined` 或滞后 `anchorLogicalMs`。 | 全部 `ACC-*` 用例末尾均强制执行新广告 + `START_FISHING` 连续性断言 | `CONDITIONAL_PROVEN` |
| **INV-T08** | 已经登记的可信或不可信接收判定保持不可变。 | 沿用 R4 正确设计：`registerAdResult()` 瞬间采样当刻 `highWaterMs` 并调用当前 `adTime.map()`，将 `{ requestId, result, highWaterMs, mapping }` 不可变固化在 `pendingAdReceipt`；任何后续 `HIDE`/`SHOW`/恢复重建/时钟恢复**禁止**重算 `pendingAdReceipt.mapping`。`completedAt` 写入 `COMPLETED` 后受 `save-validation.ts:693` 物理锁死保护。 | 回调交付瞬间的 `(mapping.ok, mapping.logical | reason)` 只由交付当刻有效证据决定；恢复阶段 `concludeAdsOnRecovery` 仅消费既有 `pendingAdReceipt`。 | 恢复完成后用新的 `active` 掩盖早前的 `AD_TIME_UNVERIFIED` 或改写已登记的 `completedAt`。 | `ACC-AD-01..03` + 原 R4 不可变性回归用例 | `CONDITIONAL_PROVEN` |
| **INV-T09** | 异常时间不能通过夹取、重开有效期或未经证明的时间基座掩盖。 | 1. `mapAdReceipt` 保留无 clamp 精确映射；2. `createAdRequest` 不重开 `expiresAt`；3. `resume` 严格检查 `project(...) >= state.cursorMs` 及 `highWaterMs - wall <= tolerance`；4. 失败时诚实退回 `UNPROVEN_CURSOR_ONLY`（`AD_TIME_UNVERIFIED`）或 `CLOCK_ERROR`；5. 正常超时仍在 `expiresAt + 1` 返回 `AD_EXPIRED`。 | 对异常场景（冷加载游标滞后、单调重置、墙钟回拨超容差、真实超时 `expiresAt+1`）的数学路径无任何容差放大或数值夹取分支。 | 为消除 `DP-A1..A4` 错误而擅自修改 `expiresAt`、夹取 `completedAt` 或把冷游标绑进 `PROVEN_FOREGROUND`。 | `ACC-TIME-05..07`、`ACC-CLOCK-01..03`、`ACC-CUSTOM-01` | `CONDITIONAL_PROVEN` |
| **INV-T10** | BE-009 的物理存档及离线结算冻结规则保持不变。 | R5 修改严格限定于 `packages/game-application/src/ad-time.ts`、`application.ts` 与测试，**零修改** `save-repository.ts`、`save-format.ts`、`save-validation.ts`、`save-retention.ts`、`save-migration.ts`、`ad-reward.ts`、`packages/game-core/`、`packages/contracts/`、`config/`。`LIFE-T01/T03`、`R5` 裁剪、`T_ad` 重算与三槽事务完全不变。 | 不修改三槽协议、对象分配序列与 `validateSaveTransition` 校验，因此所有 BE-009 246 项不变量在结构上天然不变。 | 为绕过报告后 `HIDE` 问题擅自改写 `offline` 会话跨报告合并规则或放宽 `validateSaveTransition`。 | 全量 `npm run verify:be009` (246/246) + `verify` + BE-001～BE-008 + BE-010 140 项回归 | `CONDITIONAL_PROVEN` |

---

## 2. R5-A2 修订与新增不变量

### 2.1 对 T01～T10 的修订

| 编号 | A2 修订 |
|---|---|
| `INV-T01` | 三元组同线的**前提**是广告仅在 `PROVEN_FOREGROUND` 创建；`createdAt=L(m_b)`、`completedAt=L(m_r)`，不再依赖 `cursorMs`。AHEAD_GAP 时 `δ` 保留，不改三元组。 |
| `INV-T02` | `target=max(L,C)`；`C` 的落盘滞后与 `C` 的超前（`δ≤2tol`）都不被丢弃；禁止提交后重绑基座。 |
| `INV-T04` | 三类合法偏移：落盘滞后、`δ≤2·tol`（`H` 约束）、后台墙钟/单调差 `≤tol`；其余一律降级 `UNPROVEN`。 |
| `INV-T05` | `hideTask` 不得以 `currentVersion !== hideVersion` 跳过建档；版本仅用于 `showTask` 仲裁（`LIFECYCLE_TRANSITION_DESIGN.md` §5）。 |
| `INV-T06` | 责任证据 = 物理 `offline` / 已提交报告覆盖 / 活跃 `PENDING`；**队列历史不是证据**；0ms 仅在 `b<=a && C>=a` 且无未覆盖区间时跳过（所有权矩阵 §2）。 |
| `INV-T07` | `UNPROVEN` 下广告被拒是**有界条件窗口**，由证明事件恢复；不是永久拒绝，也不因"时钟后来正常"自动升级（§6.3）。 |
| `INV-T08` | 原探针 `IND-C2`/`IND-D1` PASS：不可信回调不重解释、已登记映射跨恢复不可变。 |
| `INV-T09` | 新增禁止：把 `createdAt` 拉到 `cursorMs`；`δ` 必须保留可证明，不得夹取/重开/放宽容差。 |
| `INV-T10` | 本阶段零生产源码修改（`git diff` 仅 `reports/`），BE-009 三槽与离线规则不变。 |

### 2.2 新增不变量

| 编号 | 内容 | 证明/保障 | 验收 |
|---|---|---|---|
| **INV-T11（持续时间坐标）** | PF 可采纳时 `C-L(m) ≤ 2·tol`；广告三元组严格同线；`target` 与 `mapped` 的差仅允许为可解释 `δ` | `TIME_COORDINATE_PROOF.md` PF-1..PF-5 | `ACC-TIME-01..08`、`ACC-ADV-01..03` |
| **INV-T12（责任证据）** | 后台区间结算责任只能由物理 `offline`、已提交报告覆盖或活跃 `PENDING` 证明；队列历史、版本号、墙钟"正常"均不构成证据 | 所有权矩阵 §2、§6；`LIFECYCLE` §7 | `ACC-INTERVAL-01..10`、`ACC-LIFE-*` |
| **INV-T13（广告事务原子性）** | 广告事务一开始（`advanceConfirmedTo`/`COMPLETED` 提交）就必须连续完成 `COMPLETED→REWARDED`；`UNCERTAIN` 由恢复以 `COMPLETED` 前态确定性重放一次 | `DESIGN_REVIEW_RESPONSE.md` §5 | `ACC-AD-01..08`、`ACC-UNCERTAIN-01..03` |
| **INV-T14（迁移门控）** | 存在未结 `offline` 或活体广告（`activeAdPending`）时不得开始配置迁移；报告窗口 `HIDE` 必须停在 `PENDING_HIDE_COMMIT` | `DESIGN_REVIEW_RESPONSE.md` §5.2；`DP-A2-AUDIT02` | `ACC-MIGRATE-01..03`、`r2-version` 5/5 |
