# BE-010-R5-A2 · 生命周期状态转换设计（设计收口，非 FROZEN）

- **阶段状态**：`BE-010_R5_A_DESIGN_READY_FOR_REVIEW`（设计收口完成，**非 FROZEN / 非 FINAL**）
- **整体 R5-A 门禁**：原 `BLOCKED_MISSING_ORIGINAL_REVIEW_EVIDENCE` 已关闭（原 `61/61` 证据摘要 + 原探针复跑一致）
- **固定 R4 基线**：`1f45ee0294db8131a9160644ef4409f6498b8119`（源码 `5d380120cdb4b39801c2265f0858feb801f1a508`）
- **A2 新增**：§5 规则替换（DESIGN-03）、§6 时间基座恢复矩阵（DESIGN-02）、§7 后台责任失败出口（DESIGN-05）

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
| 7 | **后台区间结算责任** (`backgroundResponsibility`) | `NONE \| COVERED_BY_REPORT \| OWNED_BY_OFFLINE_SESSION(sessionId) \| PENDING_HIDE_COMMIT(version) \| FROZEN_RECOVERY_REQUIRED` | **核心不变量载体（INV-T06 / INV-T12）**：`!platformVisible` 时（非 `DELETED`/`INITIALIZING`）必须由物理 `offline`、已提交报告覆盖、活跃 `PENDING` 或 `FROZEN_RECOVERY_REQUIRED` 之一承担。**队列历史与版本号不是责任证据。** |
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
     2. 若当前 `platformVisible === true`，将 `platformVisible` 置为 `false`，递增 `notificationVersion`，更新统一时间基座为 `BACKGROUND_AWAY`（保存 `suspended` 与 `away`，若存在有效前台）；若已为 `false`，`flippedVisibility = false`。**通知阶段不做任何"是否说明"判定，也不替换为空操作**；
     3. 始终向 FIFO 队列入队携带 `(version, sampledMono, sampledWall, sampledLogical=a)` 的真实 `hideTask(notification)`，并同步创建 `PENDING_HIDE_COMMIT` 责任。
2. **准则 L2（FIFO 执行时重检实时物理状态与责任）**：
   - `hideTask(notification)` 出队执行时，基于**当下最新**的 `this.state`、`this.persistenceValue`、**已到达 SHOW 的采样 `b`**、`lastCompletedShowVersion` 与**已提交报告覆盖**决定动作：
     - **不得**以 `notification.version !== this.currentVersion` 作为跳过建档的依据。更新的 `SHOW` 只用于 `showTask` 的"最新 SHOW"仲裁。
     - **不得假设排在后面的 `showTask` 已完成责任接管**：若 `lastCompletedShowVersion < latestShow.version`，`hideTask` 必须先保证责任。仅当真实零区间（`a`、`b` 可证明且 `b<=a`）或 `realCovered(a,b)` 时才可跳过；`b<=start` 不足以证明零；否则必须建档。
     - 若 `state.offline !== undefined`：**必须经 `reuseOrClassify` 验证**（`offline.startedAt <= a`，或 `startedAt > a` 时由来源链/报告解释）后才复用；不生成新报告、不追加新额度。仅存在 `offline` 不足以证明覆盖，不可解释时走 `AHEAD_UNEXPLAINED`。
     - 若 `state.offline === undefined` 且 `persistence === 'READY'`：按 §5.5 `ensureOwnership` 计算 `start`；`a` 可证明且 `a > C` 时先 `runAdvance(a)`（上限为通知 `a`，绝不用出队时刻）；`a` 不可证明时仅用 BE-009 wall 门禁的 `start=max(C,sampledWall)`，不做 ONLINE 推进。若 `showTask` 已完成且无 owner/覆盖 → `AHEAD_UNEXPLAINED`；否则 **必须** `openOffline(start)` 并提交，责任转移至 `OWNED_BY_OFFLINE_SESSION(newId)`。
     - **`a==C` 不是零时间证据**：只有 `a`、`b` 可证明且 `b<=a`，或 `realCovered(a,b)` 才是零/已结算；`b<=start` 不足。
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

> **统一前提**：下表中所有"复用已有 `offline`"均须满足 `BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md` §2 的 `reuseOrClassify`：`offline.startedAt <= a`，或 `startedAt > a` 时由来源链解释**且** `realCovered(a,startedAt)`；不可解释 → `AHEAD_UNEXPLAINED`（失败关闭）。所有"跳过"仅限**真实零区间 `b<=a`** 或 `realCovered(a,b)`；`b<=start`/`a==C` 不构成零时间，1ms/3s/65s 必须建档。

| # | HIDE 到达阶段 | 1. 通知同步阶段动作 | 2. FIFO `hideTask` 执行时重检 | 3. 是否复用已有离线会话 | 4. 是否承担新后台区间 | 5. 是否允许跳过建档 | 6. 跳过必要条件 | 7. 下次 `SHOW` 合法恢复路径 | 8. 如何防重/防漏/防错 |
|---|---|---|---|---|---|---|---|---|---|
| 1 | **正常前台 (`RUNNING`, `IDLE` 任务空闲)** | `visible=false`, `version++`, 采样 `(mono,wall)`, 基座转 `BACKGROUND_AWAY`（更新 `away`）, 入队 `hideTask(v)` | 检查 `visible===false`, `persistence===READY`, `state.offline===undefined` | 否 | **是**（新建会话） | 否（除非时钟/写盘失败） | 不可跳过 | 正常 `restoreForeground` 补算至下次 `SHOW` 并出报告 | 先按 `HIDE` 采样推进到 `HIDE` 时刻再 `openOffline`，不重算前景 |
| 2 | **HIDE 任务等待中（前一个 `HIDE` 尚在排队或未完成）** | 仅见 `visible` 已为 `false`（`flipped=false`）；`away` 保留首条 HIDE 证据不覆写；可入队 `hideTask`（或带去重标记） | 检查 `state.offline !== undefined` 或已有 `PENDING_HIDE_COMMIT` 已由前驱 `hideTask` 完成 | 是（由首个 `hideTask` 已建） | 否（同一连续后台区间） | **是**（返回 `NO_CHANGE`） | 前一 `HIDE` 已建成真实 `offline` 会话且期间无 `SHOW` | 保持唯一 `offline` 会话至 `SHOW` 统一结算 | 绝不叠加两次额度或关闭原会话 |
| 3 | **离线会话创建提交中（第一个 `hideTask` 正在 `commitCandidate(session)`）** | `visible` 已为 `false`，`away` 保持不变 | 第二条 `hideTask` 出队时见 `state.offline !== undefined` | 是 | 否（同一后台区间） | **是**（返回 `NO_CHANGE`） | 前驱 `hideTask` 已成功落盘 `offline`（若前驱写失败冻结则返回冻结错误） | 下次 `SHOW` 按冻结/正常路径恢复 | 不重复分配 `offline` seq |
| 4 | **SHOW 等待中（`onShow` 已入队但尚未开始执行，前面有阻塞任务）** | `visible: true -> false`, `version++`, 基座重回 `BACKGROUND_AWAY`（注意：此时前次 `SHOW` 未执行 `resume`，若旧 `away` 仍在或由当前采样延续） | 先排队的 `showTask(v_show)` 先执行，看到 `v_show !== currentVersion`（`!visible`）；若已到 `OFFLINE` 之前直接交接；再执行的 `hideTask(v_hide)` 检查 `state.offline` | 若 `showTask` 未删除 `offline` 则**复用**；若无 `offline`（异常补救）则新建 | 若曾恢复并提交最终报告后则新建；否则合并入原未结离线区间 | 仅当 `state.offline !== undefined` 时跳过新建 | 物理 `state.offline` 仍存在且已覆盖当前时刻 | 若最终跳过未结算则下次 `SHOW` 继续原 `offline`；若建新会话则按新会话算 | `showTask` 看到 `v_show !== currentVersion` 不得切到 `RUNNING` 或误删 `active` |
| 5 | **OFFLINE 推进中 (`RECOVERING_OFFLINE` 检查点循环中)** | `visible=false`, `version++`, 基座转 `BACKGROUND_AWAY`, 入队 `hideTask(v)` | `advanceOffline('OFFLINE')` 每次提交后检查 `!platformVisible` 并 `break`；置 `BACKGROUND` 保留 `offline`。随后 `hideTask` 见 `state.offline !== undefined` | **是**（强制复用原 `offline`，不结清、不发报告） | 由原会话继续承担（剩余额度内） | **是**（跳过新建，返回 `{ok:true}` 或内部交接） | `state.offline !== undefined` 且已锁定原 `deadline` | 下次 `SHOW` 从 `settledUntil` 续算，原 `target` 规则遵从 BE-009（`LIFE-T01/T03`：`pausedMs` 归并） | 绝不重开 `allowance`，绝不提前发双份报告 |
| 6 | **WORLD_ONLY 推进中 (`RECOVERING_WORLD` 推进至恢复时刻中)** | 同 #5 | `advanceOffline('WORLD_ONLY')` 提交后因 `!platformVisible` `break`；保持 `offline`（含 `lostMs` 边界）。随后 `hideTask` 见 `state.offline !== undefined` | **是** | 由原会话继续承担（超过 `deadline` 计入 `lostMs`） | **是**（跳过新建） | `state.offline !== undefined` 仍存在 | 下次 `SHOW` 继续 `WORLD_ONLY` 到新 `SHOW` 时刻后再发唯一报告 | 不重算已完成 `OFFLINE` 部分，不漏掉两段 `SHOW` 之间的世界时间 |
| 7 | **最终报告提交前（`WORLD_ONLY` 已完成，尚未调用 `commitCandidate(final)`）** | `visible=false`, `version++`, 基座转 `BACKGROUND_AWAY`, 入队 `hideTask(v)` | `restoreForeground` 在 L1487 入口前（构造 `final` 前）即因 `!platformVisible` 返回 `BACKGROUND`；`final` 未创建 | **是** | 由原会话继续承担 | **是**（跳过新建） | `state.offline !== undefined` 仍存在 | 下次 `SHOW` 继续推进世界后发唯一报告 | 绝不丢失 `SHOW #1` 到 `SHOW #2` 间的时间差 |
| 8 | **最终报告提交中（`commitCandidate(final)` 的 IO barrier 内）** | `visible=false`, `version++`, 依据此刻采样建立新 `away`（注意：此时已推进到 `final.cursorMs` 坐标，见下节基座联动）, 入队 `hideTask(v)` | `restoreForeground` 在 `commitCandidate(final)` 返回后检测到 `!platformVisible`：停在 `PENDING_HIDE_COMMIT`，不跑 `concludeAds`/`upgradeConfig`。随后 `hideTask` 出队见 `state.offline === undefined` | **否**（旧 `offline` 已正式结清并生成报告 #1） | **是**（**必须**由 `hideTask` 新建 `offline #2` 承接本段 65s 后台） | **禁止无条件跳过**；仅当真实零 `b<=a` 或 `realCovered(a,b)` | 下次 `SHOW` 发现真实 `offline #2`，完整结算 65s 后台、生成报告 #2；广告收尾与迁移按 §7 顺序 | 报告 #1 与报告 #2 严格分割、零重叠、零遗漏；活跃广告保留 `SHOWING` 至下次 `SHOW` |
| 9 | **最终报告已提交（`commitCandidate(final)` 已返回，正准备调 `concludeAdsOnRecovery` 前）** | 同 #8 | 同 #8 | 否 | **是**（必须新建 `offline #2`） | **禁止跳过** | 同 #8 | 同 #8 | 同 #8 |
| 10 | **广告 `COMPLETED` 提交中（`concludeAdsOnRecovery` 或 `adResultTask` 写 `COMPLETED` 期间）** | `visible=false`, `version++`, 更新 `away`（以接收/当前逻辑基座映射）, 入队 `hideTask(v)` | **先让出等待当前队列中的 `commitCandidate(completed)` 完成**；若在 `restoreForeground` 内，`concludeAdsOnRecovery` 完成后看到 `!platformVisible`，不再跑 `upgradeSaveConfiguration`，停在 `PENDING_HIDE_COMMIT`；紧接着 `hideTask` 出队见 `state.offline === undefined` | 否 | **是**（必须新建 `offline #2`） | **禁止无条件跳过** | 同 #8 | 同一 FIFO 任务连续完成 `COMPLETED→REWARDED`（两次独立物理提交）；持久化失败时由 `recoverSave` 以 `COMPLETED` 前态确定性重放；迁移在收尾后 | **不重复发奖**（`COMPLETED` 已落盘），**不漏掉后台 65s**，遵守“先旧配置收尾后迁移”顺序 |
| 11 | **广告 `REWARDED` 提交中（`concludeAdsOnRecovery` 或 `adResultTask` 写 `REWARDED` 期间）** | 同 #10 | `REWARDED` 物理提交完成后，若在 `restoreForeground` 内因 `!platformVisible` 暂停后续迁移；随后 `hideTask` 出队见 `state.offline === undefined` 新建 `offline #2` | 否 | **是**（必须新建 `offline #2`） | **禁止跳过** | 同 #8 | 下次 `SHOW` 补算 `offline #2` 并完成后续迁移（无未结广告） | 不重放发奖（`REWARDED` 终态单调），不漏算后台 |
| 12 | **版本迁移中（`upgradeSaveConfiguration` / `MIGRATING` 提交中）** | `visible=false`, `version++`, 入队 `hideTask(v)`（**绝不因 `runState===MIGRATING` 短路**） | `upgradeSaveConfiguration` 提交返回后，`restoreForeground` 看到 `!platformVisible` 停在 `PENDING_HIDE_COMMIT`；随后 `hideTask` **必须允许在 `PENDING_HIDE_COMMIT` 状态执行**（修复 `DP-B2` 阻塞），以新配置创建 `offline #2` | 否 | **是**（必须新建 `offline #2`） | **禁止跳过** | 同 #8 | 下次 `SHOW` 按新版本结算 `offline #2` | 修复 `R5-AUDIT-01`（`DP-B2`） |
| 13 | **存档冻结期间（`persistence === 'FROZEN'`）** | `visible=false`, `version++`, 更新 `platformVisible=false` 供恢复检查, 入队 `hideTask(v)`（保存状态诊断不写盘） | `hideTask` 见 `persistence === 'FROZEN'`，拒绝写入新会话并返回存储错误（`SAVE_IO` / `SAVE_UNCERTAIN` 等） | 冻结不改写槽位 | 责任登记为 `FROZEN_RECOVERY_REQUIRED` | 是（物理禁止写入） | `persistence.status === 'FROZEN'` | 用户调用 `recoverSave` 恢复时，`restoreForeground(true)` 看到 `!state.offline && wall > state.cursorMs` 依法合成离线会话并推进结算，或当仍 `!platformVisible` 时保持后台 | 绝对不绕过 BE-009 冻结门禁；恢复时通过 `synthesize` 追平冻结期间的后台时间 |
| 14 | **恢复期间（`recoverSave` 正在执行三槽扫描或 `restoreForeground(true)`）** | `visible=false`, `version++`, 入队 `hideTask(v)` | `recoverSave` 内部执行的 `restoreForeground(true)` 按其当前所在的子阶段遵循规则 #5～#12（报告前中断复用原/合成会话；报告后中断由紧跟的 `hideTask` 建 `offline #2`） | 按所属子阶段（#5～#12）决定 | 若在报告/收敛之后则新建 `offline #2` | 按 #5～#12 条件 | 按 #5～#12 条件 | 下次 `SHOW` 正常恢复并收尾 | 既不丢 `recoverSave` 期间的后台区间，也不破坏三槽恢复原子性 |

---

## 5. `HIDE -> SHOW` 交错补充规则（A2 修正：不得按版本跳过真实区间）

> A1 曾提出"`hideTask(v1)` 只要发现 `currentVersion !== v1` 就跳过建档，交给 `showTask(v2)` 用 `WORLD_ONLY` 追平"。该规则在 `v1→v2` 之间经过数十秒时会把**真实后台区间**当作已被 `SHOW` 覆盖，而 `showTask` 的 `synthesize=false` 路径并不会为它建立 `offline` 会话（`application.ts:1422/1439`），因此可能静默遗漏结算责任。**A1 §5 该规则作废。**

A2 的权威规则见 [BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md](BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md)：

1. `hideTask` **不得**因 `currentVersion !== hideVersion` 跳过建档；版本只用于 `showTask` 的"最新 SHOW"仲裁。
2. `hideTask` 的执行顺序（完整算法见所有权矩阵 §5.5；三阶段交接）：
   - `persistence === FROZEN` → `FROZEN_RECOVERY_REQUIRED`；
   - 已有 `state.offline` → **必须** `reuseOrClassify`（`startedAt<=a` 或来源链/报告解释），不得仅凭存在即返回；
   - 无 `offline`：`a` 可证明且 `a>C` 先 `runAdvance(a)`；`C>a` 必须 `explainAhead`（来源链/报告；数值 δ 不足）；不可解释 → `AHEAD_UNEXPLAINED`（冻结 `SAVE_UNCERTAIN` → `recoverSave`）；
   - `a` 不可证明：BE-009 wall 门禁通过才 `start=max(C,sampledWall)`，否则 `CLOCK_ERROR`；不做 ONLINE；
   - 跳过条件仅"真实零 `b<=a`"或 `realCovered(a,b)`；`b<=start`/`a==C` 不跳过；`showTask` 未完成时必须先建档。
3. `showTask` 若发现 `PENDING` 尚未物理建档，必须在本任务内完成建档后再走 `restoreForeground`；不得依赖"队列曾经有 `hideTask`"。
4. `HIDE→SHOW→HIDE`：以 SHOW1 是否已提交最终报告并发布 `RUNNING` 区分 bg1/前台/bg2；恢复中断复用旧会话（BE-009 `LIFE-T01/T03`）；报告已提交后再 HIDE 必须新会话；已发布 `RUNNING` 后为真正前台。

0ms/1ms/3s/65s 的逐项判定与报告规则见所有权矩阵 §3–§4。该修正同时关闭 `BE10-R4-QA-02` 与 `R5-AUDIT-01` 的"被跳过后台区间"路径。

---

## 6. 时间基座恢复矩阵（R5-DESIGN-02）

### 6.1 模式

- `PROVEN_FOREGROUND`（PF）：`active + anchors[]` 有效，广告可创建/判定。
- `BACKGROUND_AWAY`（BA）：`suspended + away` 有效；广告回调仅能由 `away` 映射，映射失败即 `AD_TIME_UNVERIFIED`。
- `UNPROVEN_CURSOR_ONLY`（UN）：`worldFallback` 仅做相对推进；广告证据不可信（回调固定 `AD_TIME_UNVERIFIED`），但**仍允许 `BEGIN_AD`**，按 R4 契约进入 `CREATED→SHOWING`（`createdAt=C`、`expiresAt=createdAt+requestTimeoutMs`），最终 `FAILED`、无 `completedAt`、无配额/奖励/AD 流水。

### 6.2 事件 × 模式转换

| 事件 \ 模式 | PF | BA | UN |
|---|---|---|---|
| 冷启动（新实例/新世代 `adoptLoaded`） | `clear()` → UN | → UN | 保持 UN |
| 同进程 `recoverSave`（同身份） | 保留 PF/anchors；`m<A.mono` → UN | 保留 `suspended/away` | 保持；若有 `adBasis` → PF |
| 单调重置 `m<A.mono` | `invalidateForeground` → UN（旧世代关闭） | `project` 失败 → UN | 保持 UN |
| 墙钟异常（超容差） | 业务门 `ERROR`，不采样 | 同左 | 同左 |
| 墙钟恢复但无证明事件 | PF 继续（PF-1） | **不升级** | **不升级**（"时钟看起来正常"不是证据） |
| failed-HIDE（CLOCK/IO） | → BA；`away` 仅映射成功才建立；责任 PENDING | 保持 BA；责任 PENDING | 保持 UN；责任 PENDING |
| 正常 HIDE | → BA；`suspended=active` | 重复 HIDE 不覆盖首证据 | 保持 UN（不伪造 away） |
| 正常 SHOW（`resume`） | 版本匹配 + `project` 成功 → PF（新世代）；失败 → UN | `project(suspended)` 成功 → PF；失败 → UN | 无源 → UN；仅 `adBasis`/精确 `C==w` → PF |
| 自定义端口 SHOW（无 `restoreForeground`） | `C==wall && target==wall` → PF；否则 UN | `project` 成功 → PF；否则 UN | 保持 UN 直到证明事件 |
| `WORLD_ONLY` 完成 | `adBasis` 合法 → PF；`adBasis=null` → UN 或 `δ≤2tol` 保留 PF | 由 `resume` 决定 | 保持 |
| 后台回调登记 | 模式不变，映射固定 | 由 `away` 映射；失败固定不可信 | 无 `away` → 固定不可信 |
| 新世代/删除 | `clear()` → UN / DELETED | 同左 | 同左 |

### 6.3 `UN → 正常广告` 的必要条件（非永久拒绝）

1. 出现合法证明来源（新建存档、正式 `adBasis`、精确 `C==w`、自定义端口对齐首建、同身份 `suspended` 的 `project` 成功）；
2. 旧 `anchors` 世代关闭，新世代不重叠；
3. 已登记回调的 `mapping` 不重算（`INV-T08`）；
4. 只对证明事件**之后**的新广告生效，不追溯。

R4 原探针 `IND-C1`/`IND-C2`/`IND-D1` 已证明"mono 重置后广告回调不可信、HIDE→SHOW 后可恢复"与"不可信回调不重解释"；R5-B 补 `ACC-UNPROVEN-*`。

**为什么不是永久拒绝**：任何一次合法 `HIDE→SHOW` 都会按 `BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md` 建立/复用离线会话，并由 `restoreForeground` 的 `adBasis` 或 `C==w` 精确证明重建 `PF`；即使 `Δ=0`，`C==w` 也提供同刻证明。因此 `UNPROVEN` 只持续到下一次可证明的恢复事件，不构成"永久拒绝广告"。

**F03（UNPROVEN 下的公开业务契约）**：`UNPROVEN` **不拒绝 `BEGIN_AD`**。请求仍按 R4 进入 `CREATED→SHOWING`，`createdAt = C`，`expiresAt = createdAt + requestTimeoutMs`；回调在登记时固定为 `AD_TIME_UNVERIFIED`，终态 `FAILED`，`completedAt` 不存在，不消耗配额、不发奖；看门狗与正常超时保持 R4 语义（超时按 `C > expiresAt`）。恢复只影响**新**广告，旧回调不重解释。原测试 `tests/backend/be-010/r4-time-evidence.test.ts:358-381` 保持通过。

---

## 7. 后台责任状态失败出口（R5-DESIGN-05）

| 事件 | 责任状态 | 物理确认 | 重试/恢复 |
|---|---|---|---|
| 正常提交 | `OWNED_BY_OFFLINE_SESSION(id)` | `state.offline` 落盘 | 下次 SHOW 结算 |
| `CLOCK_ERROR` | 保持 `PENDING_HIDE_COMMIT` | 无写盘 | 时钟恢复后重采；进程重启由 `initialize` 的 `wall>cursor` 合成 |
| `SAVE_IO` | `FROZEN_RECOVERY_REQUIRED` | 写失败，无新槽 | `recoverSave` → `restoreForeground(true)` 合成 |
| `SAVE_UNCERTAIN` | `FROZEN_RECOVERY_REQUIRED` | **可能已落盘** | `recoverSave` 先读物理最新槽：已有 `offline` → 复用；否则合成；不重复 id |
| 持久化 `FROZEN` | `FROZEN_RECOVERY_REQUIRED` | 原槽保留 | 仅合法 `recoverSave`，不绕门禁 |
| 新 SHOW | `PENDING` → `showTask` 内建档后结算；`OWNED` → 正常结算 | 见 `restoreForeground` | 不依赖队列历史 |
| 重复 HIDE | 合并到同一 `PENDING`/`OWNED` | 保留最早采样 | 不重复额度/报告 |
| 删除 | `DELETED` | 清理通知与 `offline` | 不再建档 |
| 新世代 | `NONE` / `UN` | `clear()` | 旧责任作废（身份隔离） |
| 进程重启 | 由持久化推导 | 物理槽 | 正式端口：`initialize` 时 `wall>cursor` 合成；自定义端口：保持 `OFFLINE_SETTLING` 既有门禁 |
| `recoverSave` | `OWNED` 或 `FROZEN` | 三槽扫描 | `adoptLoaded` 不重置同身份基座（修复 `R5-AUDIT-03`） |

**防重复**：`sessionId = epoch:offline:nextObjectSeq`；失败提交不推进 `state`；`SAVE_UNCERTAIN` 由物理裁决；不因写失败重复分配身份。**不得**以"队列中曾有 hideTask"作为已处理证据。

**`AHEAD_UNEXPLAINED` 执行出口**：`hideTask`/`showTask` 遇到 `C>a` 且**来源链/报告**均不能解释时（数值 `δ` 匹配不足），不建档、不改 `C`、不改报告；记录诊断并复用既有 `SAVE_UNCERTAIN` 冻结 → `recoverSave`；恢复物理成功也不清除诊断。这是失败关闭，不是正常调度路径。

**恢复期广告仲裁**：见 `R5_B_DESIGN_BASELINE.md` §6.4；PF 期创建的广告在 PF 尚未重建时**禁止**用 `C > expiresAt` 判定过期，必须用 `adClockNow` 证据链。
