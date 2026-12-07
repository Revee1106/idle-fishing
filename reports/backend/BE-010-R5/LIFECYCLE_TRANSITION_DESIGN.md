# BE-010-R5-A1 · 生命周期状态转换设计（PROVISIONAL）

- **阶段状态**：`BE-010_R5_A1_PROVISIONAL_DESIGN_READY`（初步设计，**非 FROZEN / 非 FINAL**）
- **整体 R5-A 门禁**：`BE-010_R5_A_EVIDENCE_BLOCKED`（`BLOCKED_MISSING_ORIGINAL_REVIEW_EVIDENCE`）
- **固定 R4 基线**：`1f45ee0294db8131a9160644ef4409f6498b8119`（源码 `5d380120cdb4b39801c2265f0858feb801f1a508`）

---

## 1. 为什么不能只用 `RUNNING / BACKGROUND / OFFLINE_SETTLING` 三态

R4 的 `BE10-R4-QA-02` 及派生缺陷 `R5-AUDIT-01` 暴露了一个根本建模错误：把“对外的只读业务运行态 `RunState`（`RUNNING / BACKGROUND / OFFLINE_SETTLING / MIGRATING / ...`）”同时当成了“内部协调器当前处于哪一个异步生命周期阶段”和“下一个入队任务是否应该跳过”的唯一依据。

必须显式区分 **8 个正交维度**：

| # | 维度 | 取值 / 类型 | 职责与所有权 |
|---|---|---|---|
| 1 | **平台当前可见性** (`platformVisible`) | `boolean` | 同步实时反映最近一次已到达的 `HIDE`/`SHOW` 通知（`onHide` 与 `LifecycleProvider('HIDE')` 设为 `false`，`onShow` 与 `LifecycleProvider('SHOW')` 设为 `true`）。注意：**通知同步修改此布尔值，绝不以此覆盖或短路 FIFO 队列语义**。 |
| 2 | **通知事件身份与版本** (`LifecycleNotification`) | `{ eventId, version, kind: 'HIDE'\|'SHOW', sampledMono, sampledWall, flippedVisibility }` | 每次可见性真实翻转递增 `version`；`sampledMono/sampledWall` 在通知抵达瞬间立即采样并固定（避免等待 FIFO 队列耗时污染事件采样时刻）。FIFO 任务携带创建时的 `version` 入队。 |
| 3 | **当前执行的 FIFO 任务及恢复子阶段** (`activeTaskPhase`) | `IDLE \| INITIALIZING \| CREATING_GAME \| DISPATCHING \| TICKING \| HIDING \| RECOVERING_TARGET \| RECOVERING_OFFLINE \| RECOVERING_WORLD \| RECOVERING_FINAL_REPORT \| RECOVERING_AD_CONCLUDE \| RECOVERING_MIGRATING \| SAVE_RECOVERING \| DELETING` | 精确表达异步 `await` 跨越到了哪一个物理提交阶段。当一个任务在两个 `await` 之间让出事件循环时，后续 `onHide`/`onShow` 根据实时 `platformVisible` 与排在队列中的顺序衔接，而不能靠粗粒度 `RunState` 猜测。 |
| 4 | **当前物理确认的业务状态** (`confirmedState`) | `{ cursorMs, offline?, ads.request?, version, stateRevision }` | 三槽仓库已确认提交的权威状态，唯一决定恢复起点与离线/世界结算对象。 |
| 5 | **当前离线会话状态** (`offlineSessionState`) | `NONE \| OPEN_UNTARGETED \| TARGET_LOCKED \| FINAL_REPORT_COMMITTED` | 物理 `state.offline` 存在性及阶段：`HIDE` 建档后为 `OPEN_UNTARGETED`；`SHOW` 锁目标后为 `TARGET_LOCKED`；`commitCandidate(final)` 成功删除 `final.offline` 并生成 `reports[id]` 后为 `FINAL_REPORT_COMMITTED`（即 `state.offline === undefined`）。 |
| 6 | **存档事务与持久化状态** (`persistenceState`) | `{ status: INITIALIZING\|READY\|FROZEN\|DELETED, txInFlight: boolean }` | 标记当前是否正在写盘或因 IO/时钟/冲突冻结。 |
| 7 | **后台区间结算责任** (`backgroundResponsibility`) | `NONE \| OWNED_BY_OFFLINE_SESSION(sessionId) \| PENDING_HIDE_COMMIT(hideVersion) \| FROZEN_RECOVERY_REQUIRED` | **核心不变量载体（INV-T06）**：只要 `platformVisible === false` 且非 `DELETED`/`INITIALIZING`，则必须属于后三者之一——要么已存在物理 `offline` 会话承担后台区间，要么队尾存在待执行的真实 `hideTask(hideVersion)` 负责创建新会话，要么因冻结在下次恢复时通过 `synthesize` 补建。 |
| 8 | **统一时间基座状态** (`timeBaseState`) | `PROVEN_FOREGROUND \| BACKGROUND_AWAY \| UNPROVEN_CURSOR_ONLY` | 与 [PROPOSED_TIME_MODEL.md](PROPOSED_TIME_MODEL.md) 联动，精确标识当前逻辑坐标是否有可验证证明及当前前台/后台区间的证明来源。 |

---

## 2. 合法的 `BACKGROUND + offline===undefined` 中间态 vs 非法孤立终态

按任务书 §7 要求，必须明确区分这两种状态：

| 形态 | 组成条件 | 合法性 | 如何产生与消解 |
|---|---|---|---|
| **合法事务中间态**（`PENDING_HIDE_COMMIT`） | `platformVisible === false`、`runStateValue === 'BACKGROUND'`、`confirmedState.offline === undefined`、且**FIFO 队列中已排入一个尚未结束的 `hideTask(version)`**（或刚结束当前 `restoreForeground` 正等待队列泵立即调度下一条 `hideTask`） | **合法（暂时过渡态）** | 例如 `restoreForeground` 正在执行 `RECOVERING_FINAL_REPORT`（已完成 `commitCandidate(final)`）或 `RECOVERING_AD_CONCLUDE` / `RECOVERING_MIGRATING` 时收到 `HIDE`：`restoreForeground` 看到 `!platformVisible` 后停止继续迁移/开放 `RUNNING`，置 `runStateValue = 'BACKGROUND'`；紧接着队列中已排队的 `hideTask` 立即出队执行，看到 `confirmedState.offline === undefined`，合法打开并提交新的 `offline` 会话，将责任转为 `OWNED_BY_OFFLINE_SESSION(newId)`。 |
| **非法孤立终态**（`ORPHANED_BACKGROUND`） | `platformVisible === false`、`runStateValue === 'BACKGROUND'`、`confirmedState.offline === undefined`、**且队列为空、没有任何 `hideTask` 将为其建档** | **非法（R4 缺陷）** | R4 中因 `onHide()` 通知期替换为空操作（L1290），或 `restoreForeground` L1514 抢先设 `BACKGROUND` 导致 `hideTask` L1298 报 `NO_CHANGE`（`DP-B2`），导致后台区间的结算责任完全蒸发。**R5 设计彻底消除此状态。** |

---

## 3. 核心设计准则（消除通知期短路与越权设态）

1. **准则 L1（禁止通知期 `NOOP` 短路）**：
   - `onHide()` 无论当前 `runStateValue` 是 `RUNNING`、`OFFLINE_SETTLING`、`MIGRATING` 还是 `INITIALIZING`，**绝对不允许在通知时替换成空操作 Lambda**。
   - 必须：
     1. 同步读取即时 `(mono, wall)`；
     2. 若当前 `platformVisible === true`，将 `platformVisible` 置为 `false`，递增 `notificationVersion`，更新统一时间基座为 `BACKGROUND_AWAY`（保存 `suspended` 与 `away`，若存在有效前台）；若已为 `false`，标记 `flippedVisibility = false`（仅作为真实连续重复 `HIDE` 的判定输入，仍需结合队列实时状态判断，或者若当前队列无待建档且物理已是 `BACKGROUND + offline` 才跳过）；
     3. 始终向 FIFO 队列入队携带 `(version, sampledMono, sampledWall)` 的真实 `hideTask(notification)`。
2. **准则 L2（FIFO 执行时重检实时物理状态与责任）**：
   - `hideTask(notification)` 出队执行时，基于**当下最新**的 `this.state`、`this.persistenceValue`、`this.platformVisible` 决定动作：
     - 若在排队期间又收到更新的 `SHOW` 导致 `notification.version !== this.currentVersion`（即 `platformVisible` 已回到 `true`）：说明本次 `HIDE` 已被更新的 `SHOW` 覆盖（`HIDE -> SHOW` 已结束该短暂后台），本次 `hideTask` 不再新开或错误关闭刚恢复的前台（注：若期间尚未经历任何 `restore`，该极短后台不漏算；详见 §4 矩阵）。
     - 若 `state.offline !== undefined`（前序 `restoreForeground` 因收到 `HIDE` 在报告提交前 `break` 退出）：**复用已有 `offline` 会话**，维持 `runStateValue = 'BACKGROUND'`，不生成新报告、不追加新额度，返回 `{ ok: true }`（与 BE-009 `LIFE-T01/T03` 完全兼容，或若之前已在 `BACKGROUND + offline` 的纯重复 `HIDE` 且未曾进入任何 `SHOW/SETTLING` 则返回 `NO_CHANGE`）。
     - 若 `state.offline === undefined` 且 `persistence === 'READY'` 且 `!platformVisible`（无论此时 `runStateValue` 为 `RUNNING`、`BACKGROUND` 过渡态还是刚结束 `MIGRATING`/`OFFLINE_SETTLING` 尾部）：**必须为本段新后台区间打开并提交新 `offline` 会话**（注意：当此前来自 `restoreForeground` 尾部转入时，绝不执行虚假的 `ONLINE` 推进；仅从 `state.cursorMs` 开启，或若此前来自普通 `RUNNING` 前台则先按 `sampleClock()` 推进至通知时刻再开会话），设置 `runStateValue = 'BACKGROUND'`，发布状态，责任转移至 `OWNED_BY_OFFLINE_SESSION(newId)`。
3. **准则 L3（`restoreForeground` 严格尊重子阶段边界与顺序）**：
   - 阶段 `commitCandidate(final)` **之前**（`RECOVERING_TARGET`、`RECOVERING_OFFLINE`、`RECOVERING_WORLD`）检测到 `!this.platformVisible`：立即中止后续阶段（不删除 `offline`、不发报告、不结论广告、不迁移），保持原 `offline` 会话，置 `runStateValue = 'BACKGROUND'`，等待后续 `hideTask` 幂等复用或下一次 `onShow`。
   - 阶段 `commitCandidate(final)` **之后**（`RECOVERING_FINAL_REPORT` 提交返回后、`RECOVERING_AD_CONCLUDE`、`RECOVERING_MIGRATING`）检测到 `!this.platformVisible`（或 `entryVersion !== currentVersion`）：
     1. 保持 `final.reports[id]` 已落盘的事实（绝不回滚或重算）；
     2. **立即暂停后续 `concludeAdsOnRecovery` 与 `upgradeSaveConfiguration`（保证不违反“先广告收尾、后配置迁移”顺序，修复 `R5-AUDIT-02`）**；
     3. 不调用 `resetWorldAnchor()`；把统一时间基座从 `final` 提交边界的精确坐标同步存入 `BACKGROUND_AWAY.suspended`（若有需要供下一次 `SHOW` 或 `hideTask` 使用）；
     4. 将 `runStateValue` 设为 `'BACKGROUND'`（此时处于合法过渡态 `PENDING_HIDE_COMMIT`），把新后台区间的建档责任明确交给已在 FIFO 队列中等待的 `hideTask`！
     5. `hideTask` 随即出队看到 `state.offline === undefined` 且 `runStateValue === 'BACKGROUND'（过渡态）`，**必须被允许合法创建新 `offline` 会话**，而不是被 `runStateValue !== 'RUNNING'` 拒之门外（修复 `DP-B1` 与 `DP-B2`）。

---

## 4. HIDE 在 14 个阶段到达的完整转换矩阵（§7 必答 1～8 项）

下表完整覆盖原任务书 §7 规定的全部 14 个到达阶段，逐一给出通知同步动作、FIFO 重检内容、是否复用/承担新区间/允许跳过、下次 `SHOW` 恢复路径及防重/防漏机制：

| # | HIDE 到达阶段 | 1. 通知同步阶段动作 | 2. FIFO `hideTask` 执行时重检 | 3. 是否复用已有离线会话 | 4. 是否承担新后台区间 | 5. 是否允许跳过建档 | 6. 跳过必要条件 | 7. 下次 `SHOW` 合法恢复路径 | 8. 如何防重/防漏/防错 |
|---|---|---|---|---|---|---|---|---|---|
| 1 | **正常前台 (`RUNNING`, `IDLE` 任务空闲)** | `visible=false`, `version++`, 采样 `(mono,wall)`, 基座转 `BACKGROUND_AWAY`（更新 `away`）, 入队 `hideTask(v)` | 检查 `visible===false`, `persistence===READY`, `state.offline===undefined` | 否 | **是**（新建会话） | 否（除非时钟/写盘失败） | 不可跳过 | 正常 `restoreForeground` 补算至下次 `SHOW` 并出报告 | 先按 `HIDE` 采样推进到 `HIDE` 时刻再 `openOffline`，不重算前景 |
| 2 | **HIDE 任务等待中（前一个 `HIDE` 尚在排队或未完成）** | 仅见 `visible` 已为 `false`（`flipped=false`）；`away` 保留首条 HIDE 证据不覆写；可入队 `hideTask`（或带去重标记） | 检查 `state.offline !== undefined` 或已有 `PENDING_HIDE_COMMIT` 已由前驱 `hideTask` 完成 | 是（由首个 `hideTask` 已建） | 否（同一连续后台区间） | **是**（返回 `NO_CHANGE`） | 前一 `HIDE` 已建成真实 `offline` 会话且期间无 `SHOW` | 保持唯一 `offline` 会话至 `SHOW` 统一结算 | 绝不叠加两次额度或关闭原会话 |
| 3 | **离线会话创建提交中（第一个 `hideTask` 正在 `commitCandidate(session)`）** | `visible` 已为 `false`，`away` 保持不变 | 第二条 `hideTask` 出队时见 `state.offline !== undefined` | 是 | 否（同一后台区间） | **是**（返回 `NO_CHANGE`） | 前驱 `hideTask` 已成功落盘 `offline`（若前驱写失败冻结则返回冻结错误） | 下次 `SHOW` 按冻结/正常路径恢复 | 不重复分配 `offline` seq |
| 4 | **SHOW 等待中（`onShow` 已入队但尚未开始执行，前面有阻塞任务）** | `visible: true -> false`, `version++`, 基座重回 `BACKGROUND_AWAY`（注意：此时前次 `SHOW` 未执行 `resume`，若旧 `away` 仍在或由当前采样延续） | 先排队的 `showTask(v_show)` 先执行，看到 `v_show !== currentVersion`（`!visible`）；若已到 `OFFLINE` 之前直接交接；再执行的 `hideTask(v_hide)` 检查 `state.offline` | 若 `showTask` 未删除 `offline` 则**复用**；若无 `offline`（异常补救）则新建 | 若曾恢复并提交最终报告后则新建；否则合并入原未结离线区间 | 仅当 `state.offline !== undefined` 时跳过新建 | 物理 `state.offline` 仍存在且已覆盖当前时刻 | 若最终跳过未结算则下次 `SHOW` 继续原 `offline`；若建新会话则按新会话算 | `showTask` 看到 `v_show !== currentVersion` 不得切到 `RUNNING` 或误删 `active` |
| 5 | **OFFLINE 推进中 (`RECOVERING_OFFLINE` 检查点循环中)** | `visible=false`, `version++`, 基座转 `BACKGROUND_AWAY`, 入队 `hideTask(v)` | `advanceOffline('OFFLINE')` 每次提交后检查 `!platformVisible` 并 `break`；置 `BACKGROUND` 保留 `offline`。随后 `hideTask` 见 `state.offline !== undefined` | **是**（强制复用原 `offline`，不结清、不发报告） | 由原会话继续承担（剩余额度内） | **是**（跳过新建，返回 `{ok:true}` 或内部交接） | `state.offline !== undefined` 且已锁定原 `deadline` | 下次 `SHOW` 从 `settledUntil` 续算，原 `target` 规则遵从 BE-009（`LIFE-T01/T03`：`pausedMs` 归并） | 绝不重开 `allowance`，绝不提前发双份报告 |
| 6 | **WORLD_ONLY 推进中 (`RECOVERING_WORLD` 推进至恢复时刻中)** | 同 #5 | `advanceOffline('WORLD_ONLY')` 提交后因 `!platformVisible` `break`；保持 `offline`（含 `lostMs` 边界）。随后 `hideTask` 见 `state.offline !== undefined` | **是** | 由原会话继续承担（超过 `deadline` 计入 `lostMs`） | **是**（跳过新建） | `state.offline !== undefined` 仍存在 | 下次 `SHOW` 继续 `WORLD_ONLY` 到新 `SHOW` 时刻后再发唯一报告 | 不重算已完成 `OFFLINE` 部分，不漏掉两段 `SHOW` 之间的世界时间 |
| 7 | **最终报告提交前（`WORLD_ONLY` 已完成，尚未调用 `commitCandidate(final)`）** | `visible=false`, `version++`, 基座转 `BACKGROUND_AWAY`, 入队 `hideTask(v)` | `restoreForeground` 在 L1487 入口前（构造 `final` 前）即因 `!platformVisible` 返回 `BACKGROUND`；`final` 未创建 | **是** | 由原会话继续承担 | **是**（跳过新建） | `state.offline !== undefined` 仍存在 | 下次 `SHOW` 继续推进世界后发唯一报告 | 绝不丢失 `SHOW #1` 到 `SHOW #2` 间的时间差 |
| 8 | **最终报告提交中（`commitCandidate(final)` 的 IO barrier 内）** | `visible=false`, `version++`, 依据此刻采样建立新 `away`（注意：此时已推进到 `final.cursorMs` 坐标，见下节基座联动）, 入队 `hideTask(v)` | `restoreForeground` 在 `commitCandidate(final)` 返回后检测到 `!platformVisible`：停在 `PENDING_HIDE_COMMIT`，不跑 `concludeAds`/`upgradeConfig`。随后 `hideTask` 出队见 `state.offline === undefined` | **否**（旧 `offline` 已正式结清并生成报告 #1） | **是**（**必须**由 `hideTask` 新建 `offline #2` 承接本段 65s 后台） | **绝对禁止跳过** | 仅当在 `hideTask` 执行前又收到更新的 `SHOW` 回到前台才可转为直接恢复 | 下次 `SHOW` 发现真实 `offline #2`，完整结算 65s 后台、生成报告 #2、并处理延期中的广告收尾与版本迁移 | 报告 #1 与报告 #2 严格分割、零重叠、零遗漏；活跃广告保留 `SHOWING` 至下次 `SHOW`（`r4-time-evidence` 用例仍通过） |
| 9 | **最终报告已提交（`commitCandidate(final)` 已返回，正准备调 `concludeAdsOnRecovery` 前）** | 同 #8 | 同 #8 | 否 | **是**（必须新建 `offline #2`） | **禁止跳过** | 同 #8 | 同 #8 | 同 #8 |
| 10 | **广告 `COMPLETED` 提交中（`concludeAdsOnRecovery` 或 `adResultTask` 写 `COMPLETED` 期间）** | `visible=false`, `version++`, 更新 `away`（以接收/当前逻辑基座映射）, 入队 `hideTask(v)` | **先让出等待当前队列中的 `commitCandidate(completed)` 完成**；若在 `restoreForeground` 内，`concludeAdsOnRecovery` 完成后看到 `!platformVisible`，不再跑 `upgradeSaveConfiguration`，停在 `PENDING_HIDE_COMMIT`；紧接着 `hideTask` 出队见 `state.offline === undefined` | 否 | **是**（必须新建 `offline #2`） | **禁止跳过** | 同 #8 | 下次 `SHOW` 补算 `offline #2`，随后 `concludeAdsOnRecovery` 发现 `COMPLETED` 依确定性 `applyAdReward` 发奖一次，再迁移 | **不重复发奖**（`COMPLETED` 已落盘），**不漏掉后台 65s**，遵守“先旧配置发奖后迁移”顺序 |
| 11 | **广告 `REWARDED` 提交中（`concludeAdsOnRecovery` 或 `adResultTask` 写 `REWARDED` 期间）** | 同 #10 | `REWARDED` 物理提交完成后，若在 `restoreForeground` 内因 `!platformVisible` 暂停后续迁移；随后 `hideTask` 出队见 `state.offline === undefined` 新建 `offline #2` | 否 | **是**（必须新建 `offline #2`） | **禁止跳过** | 同 #8 | 下次 `SHOW` 补算 `offline #2` 并完成后续迁移（无未结广告） | 不重放发奖（`REWARDED` 终态单调），不漏算后台 |
| 12 | **版本迁移中（`upgradeSaveConfiguration` / `MIGRATING` 提交中）** | `visible=false`, `version++`, 入队 `hideTask(v)`（**绝不因 `runState===MIGRATING` 短路**） | `upgradeSaveConfiguration` 提交返回后，`restoreForeground` 看到 `!platformVisible` 停在 `PENDING_HIDE_COMMIT`；随后 `hideTask` **必须允许在 `PENDING_HIDE_COMMIT` 状态执行**（修复 `DP-B2` 阻塞），以新配置创建 `offline #2` | 否 | **是**（必须新建 `offline #2`） | **禁止跳过** | 同 #8 | 下次 `SHOW` 按新版本结算 `offline #2` | 修复 `R5-AUDIT-01`（`DP-B2`） |
| 13 | **存档冻结期间（`persistence === 'FROZEN'`）** | `visible=false`, `version++`, 更新 `platformVisible=false` 供恢复检查, 入队 `hideTask(v)`（保存状态诊断不写盘） | `hideTask` 见 `persistence === 'FROZEN'`，拒绝写入新会话并返回存储错误（`SAVE_IO` / `SAVE_UNCERTAIN` 等） | 冻结不改写槽位 | 责任登记为 `FROZEN_RECOVERY_REQUIRED` | 是（物理禁止写入） | `persistence.status === 'FROZEN'` | 用户调用 `recoverSave` 恢复时，`restoreForeground(true)` 看到 `!state.offline && wall > state.cursorMs` 依法合成离线会话并推进结算，或当仍 `!platformVisible` 时保持后台 | 绝对不绕过 BE-009 冻结门禁；恢复时通过 `synthesize` 追平冻结期间的后台时间 |
| 14 | **恢复期间（`recoverSave` 正在执行三槽扫描或 `restoreForeground(true)`）** | `visible=false`, `version++`, 入队 `hideTask(v)` | `recoverSave` 内部执行的 `restoreForeground(true)` 按其当前所在的子阶段遵循规则 #5～#12（报告前中断复用原/合成会话；报告后中断由紧跟的 `hideTask` 建 `offline #2`） | 按所属子阶段（#5～#12）决定 | 若在报告/收敛之后则新建 `offline #2` | 按 #5～#12 条件 | 按 #5～#12 条件 | 下次 `SHOW` 正常恢复并收尾 | 既不丢 `recoverSave` 期间的后台区间，也不破坏三槽恢复原子性 |

---

## 5. `HIDE -> SHOW` 极短交错补充规则

考虑一种高频边界：在 #8（最终报告提交中）收到 `HIDE`（`v1`），然后尚未等报告提交完成、又立刻收到 `SHOW`（`v2`）：
- 队列顺序：`[restoreForeground(v0), hideTask(v1), showTask(v2)]`。
- 此时 `platformVisible` 已在 `v2` 回到 `true`。
- `restoreForeground(v0)` 提交完最终报告后看到 `this.currentVersion (v2) !== v0` **还是**应该在报告提交后让出，交由 `hideTask(v1)` 与 `showTask(v2)`？还是依据 `platformVisible === true`？
  - **关键区别**：在 `v1`（`HIDE`）和 `v2`（`SHOW`）之间可能已经过去了数十秒，且用户随后再次进入后台或发起了新广告。
  - 若 `restoreForeground(v0)` **统一**在 `commitCandidate(final)` 后检查 `if (this.adTime.version !== entryVersion || !this.platformVisible)`：
    - 若在报告后发现 `entryVersion !== currentVersion`（即便 `platformVisible` 已因 `v2` 回到 `true`），暂停本次收尾，保持 `PENDING_HIDE_COMMIT`；
    - 随后 `hideTask(v1)` 执行时看到 `this.currentVersion (v2) !== v1` 且 `platformVisible === true`（说明 `v1` 已被 `v2` 否定）：可在 `v1` 采样点与 `v2` 采样点之间无需强开无意义 0ms 离线会话，或者直接如果 `v2` 距离 `final.cursorMs` 仍有时间差则由 `showTask(v2)` 走 `WORLD_ONLY` / 恢复直线推进追平！
    - **更简洁且确定性更高的统一不变量**：
      - 若 `hideTask(v1)` **无论 `v2` 是否已入队**都仅检查：`if (this.currentVersion !== v1)`（即已有更新的 `SHOW(v2)`）→ 跳过建档，交由排在后面的 `showTask(v2)` 把时间轴从 `final.cursorMs` 用 `WORLD_ONLY` / 前台基座恢复至 `v2` 时刻（保证无空洞且无多余 0ms 报告）；
      - 若 `this.currentVersion === v1`（即确实停在后台 `!platformVisible`）→ `hideTask(v1)` 必建真实 `offline` 会话！
  - 验证：`r4-time-evidence.test.ts` 中 `HIDE -> SHOW -> HIDE` 与 `SECOND_HIDE_AT_REPORT` 两条测试均无 `v2` 覆盖 `v1` 的情况，且该设计同时覆盖 `HIDE -> SHOW` 快速抖动不产生多余空报告、也不遗漏时间差。
