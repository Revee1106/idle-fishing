# BE-010-R5-A2-F07-R4 · 生命周期状态转换设计（R5-DESIGN-02/05；RV6 CP1 修订）

- **状态**：`BE-010_F07_R4_DESIGN_CANDIDATE`（待独审；非 FROZEN）
- **基线**：R4 `1f45ee02…`；详细算法见 [STATE_TRANSITION_SPEC.md](F07-R4/STATE_TRANSITION_SPEC.md)
- **取代**：A1 §5 版本跳过、A2 §3 L2、F07-R1..R3 冲突条款（基线 §14）

---

## 1. 八个正交维度

| # | 维度 | 取值 | 职责 |
|---|---|---|---|
| 1 | `platformVisible` | boolean | 仅在通知同步翻转；不得短路 FIFO |
| 2 | `Notification` | `{version, kind, mono, wall, logical?}` | 翻转递增版本；通知瞬间固定采样；队列保序 |
| 3 | `activeTaskPhase` | `IDLE…SAVE_RECOVERING/DELETING` + `restore.step` | 精确到 `await` 子步骤（START…MIGRATE） |
| 4 | `confirmedState` | `{cursorMs, offline?, ads.request?, stateRevision}` | 三槽已确认权威状态 |
| 5 | `offlineSessionState` | NONE / OPEN_UNTARGETED / TARGET_LOCKED / FINAL_COMMITTED | 物理 `offline` 阶段 |
| 6 | `persistenceState` | READY / FROZEN(reason) / DELETED；`clockFrozen` | 写盘与时钟门禁 |
| 7 | `backgroundResponsibility` | NONE / OWNED(session) / PENDING_HIDE_COMMIT(claim) / COVERED_BY_REPORT / **CLAIM_TAKEOVER**（RV6 E：未落盘 HIDE 建档，按原公式重建同一会话） / **RECOVERY_TAIL** / FROZEN_RECOVERY_REQUIRED | INV-T06/T12/T16 载体；`RECOVERY_TAIL` 只推进世界，不建 offline/不发收益；`CLAIM_TAKEOVER` 复用原建档意图、不新增额度 |
| 11 | `fifoTask` | `taskOrder[]` / `exec?` | 单一 FIFO 执行者（RV6 WP-A）：最旧任务先出队，至多一个执行中；乱序 `FIFO_ORDER`、执行中 `BUSY` |
| 12 | `pendingTx/txLog` | 候选/写盘结果/确认日志 | 统一物理事务（RV6 WP-B）：`OK / IO_FAIL / UNCERTAIN_APPLIED / UNCERTAIN_NOT_APPLIED`；确认前不得推进账本或发布终态 |
| 8 | `timeBaseState` | PF / BA / UN + ledgers | 与 TIME_COORDINATE_PROOF 联动 |
| 9 | `commitOutcome` | OK / IO_FAIL / UNCERTAIN_APPLIED / UNCERTAIN_NOT_APPLIED | 物理提交与结果分离（MR3）；HIDE 可插入任一提交窗口 |
| 10 | `identity` | `nextSeq`（广告）/ `nextObjectSeq`（会话/报告）/ `epoch` | session/report 唯一与世代隔离（MR2-P1-02/03） |

## 2. 合法中间态 vs 非法孤立终态

| 形态 | 条件 | 合法性 | 消解 |
|---|---|---|---|
| `PENDING_HIDE_COMMIT` | `!visible ∧ offline===undefined ∧ 未消费 claim/hideQueue>0`（或 restore 正在收尾） | 合法过渡 | `hideTask` 建档或 `showTask` 接管 |
| `ORPHANED_BACKGROUND` | `!visible ∧ offline===undefined ∧ 无 claim/队列` | **非法（R4 缺陷）** | R5 设计通过"每次翻转 HIDE 必建 claim + 通知期无 NOOP"结构性消除 |

## 3. 核心准则

**L1（通知期无短路）**：`onHide` 永远同步翻转、采样、建 claim、入队真实 `hideTask`；任何 `runState` 下都不得替换为空操作。
**L2（出队重检）**：
- `hideTask` 不得以 `version !== currentVersion` 跳过建档（版本只用于 SHOW 仲裁）；
- claim 的 `b` 与其**配对的第一条** SHOW 绑定（REV-10）；
- 已有 `offline` 必须经 `reuseOrClassify`（业务轴 `startedAt<=C` 或来源解释）后才复用；
- `a` 可证明且 `a>C` 先 `runAdvance(a)`（当次采样过在线门禁）；`a` 不可证明 `start=C` 不推进；`C>a` 必须 `explainAhead` 来源；
- 零时间仅同轴 `b<=a` 或 `realCovered(a,b)`。
**L3（restore 子步骤严格顺序与可见性边界）**：
- `commit(final)` 之前检测 `!visible`：中止后续（不删 `offline`、不发报告、不结论广告、不迁移），`BACKGROUND`；会话保留（冻结 R4 行为）；
- `commit(final)` 返回 `OK` 后检测 `!visible`（HIDE 在写盘窗口到达）：保留已落盘报告；**暂停** `conclude`/`migrate`；`BACKGROUND`；建立 `recoveryTail(POST_FINAL_COMMITTED)`，**不得**由 `hideTask` 新开 offline；
- `commit(final)` 返回 `UNCERTAIN_APPLIED`：`FROZEN`；同进程 `RECOVER` 采纳后建立 `recoveryTail(UNCERTAIN_ADOPTED)`，不建 offline/额度/收益/第二报告；
- `commit(final)` 返回 `IO_FAIL/UNCERTAIN_NOT_APPLIED`：会话保留、`FROZEN`，恢复后重试/结算；
- 同进程 `RECOVER` 按**恢复责任分类**选择（RV5-P1-01 / RV6 CP0，见 `F07-R4/RV6_CP0_FROZEN_COMPAT_ANALYSIS.md`）：已确认 final 且内存 `recoveryTail` 存活 → 只推进 `WORLD_ONLY`（C/D）；真实 HIDE 的建档未落盘且 claim 未消费 → **claim 接管**按原冻结公式重建该会话（E）；无 claim 的普通在线写盘失败 → 保留冻结同进程合成（F）；已有 offline → 继续原会话（A/B）；冷启动 `CRASH` 保留已接受的冻结合成（H）。**禁止**把“无 offline 的同进程恢复”一律归入 tail，也禁止在 C/D 场景合成 offline；
- `RESUME` 先于 `CONCLUDE`（REV-08）；
- 迁移在 `CONCLUDE` 之后、且仅在显式请求时。

**L4（单一 FIFO 执行者与合法 RUNNING 边界，RV6 WP-A）**
- 每条 HIDE/SHOW 通知进入全局 `taskOrder`（`taskSeq` 递增）；`DEQUEUE_HIDE/DEQUEUE_SHOW` 只能取最旧任务；`exec` 存在时返回 `BUSY`，队首类型不匹配返回 `FIFO_ORDER`。通知仍可在 restore 的物理事务窗口到达，不以禁止通知规避竞态。
- restore 的 `MIGRATE` 只有在以下全部成立时才可释放 tail 并发布 `RUNNING`：`restore.showVersion === version`、`taskOrder` 为空、`exec === undefined`、全部 claim 已处置、`tail.persistedThrough >= cursor`（或该转换自身以 `WORLD_ONLY` 持久化了整段）、迁移/广告顺序满足 §L3。否则停在 `BACKGROUND`，保留 tail/会话，由后续 FIFO 任务继续。
- 迁移提交在飞行中收到 HIDE/SHOW：迁移在校验通过时已提交，物理确认后生效；`RUNNING` 发布仍须满足上一条；HIDE 任务随后按 FIFO 执行。

## 4. HIDE 在 14 个阶段的转换矩阵

> 统一前提：所有"复用"须 `reuseOrClassify`；所有"跳过"仅真实零/覆盖；1ms/3s/65s 必须建档。restore 子步骤可被通知插入。

| # | HIDE 到达阶段 | 通知同步 | hideTask 出队重检 | 复用 | 承担新区间 | 允许跳过 | 下次 SHOW 路径 | 防重/防漏 |
|---|---|---|---|---|---|---|---|---|
| 1 | 正常前台 RUNNING | 翻转/采样/claim/入队 | 门禁→推进到 a→openOffline(C 或 a) | 否 | 是 | 否 | 正常 restore | 先按 a 推进再建档 |
| 2 | 前一 hideTask 等待 | 翻转已发生 | claim 已存在；前一任务建档 → 复用 | 是 | 否 | 真实零/覆盖 | 唯一会话至 SHOW | 不重复额度 |
| 3 | 建档提交中 | 同上 | 见 offline → 复用 | 是 | 否 | 真实零/覆盖 | 正常 | 不重复 seq |
| 4 | SHOW 等待中 | 再次翻转 v++（新 claim） | 前 showTask 先执行；无 offline 则按 claim 建档 | 视 offline | 视情况 | 仅零/覆盖 | 继续原会话或新会话 | showTask 不做陈旧版本恢复 |
| 5 | OFFLINE 推进中 | 翻转/claim | `advanceOffline` 检测 `!visible` 停止；offline 保留 | 是 | 由原会话 | 真实零/覆盖 | 从 settledUntil 续算 | 不重开额度 |
| 6 | WORLD_ONLY 推进中 | 同上 | 同上（保留 offline） | 是 | 由原会话 | 真实零/覆盖 | 继续 WORLD_ONLY | 不重算 OFFLINE |
| 7 | FINAL 提交前 | 翻转/claim | restore 入口检测 `!visible` 返回 BACKGROUND；final 未创建 | 是 | 由原会话 | 真实零/覆盖 | 续算后发唯一报告 | 不丢时间差 |
| 8 | FINAL 提交中（IO 窗口） | 翻转/claim；**不**同步重建 away | 提交返回 `OK`/`UNCERTAIN_APPLIED` 且 `!visible` → 报告保留、建立 `recoveryTail`；`hideTask` **不得**新建 offline | 否 | **否（tail）** | 仅零/覆盖 | 下次 SHOW 先 WORLD_ONLY 尾，再 RUNNING | 报告 #1 不回滚；不新开额度/收益 |
| 9 | FINAL 已提交、conclude 前 | 同上 | 同上（tail 承担隐藏时间） | 否 | 否（tail） | 仅零/覆盖 | 同上 | 同上 |
| 10 | 广告 COMPLETED 提交中 | 同上 | 先让 `advanceConfirmedTo/COMPLETED/REWARDED` 串行完成；再判定 tail/建档 | 否 | 视 tail | 仅零/覆盖 | 同一任务连续完成 | 不重复发奖 |
| 11 | 广告 REWARDED 提交中 | 同上 | REWARDED 完成后判定 tail/建档 | 否 | 视 tail | 仅零/覆盖 | 下次 SHOW 补算 | 终态单调 |
| 12 | 配置迁移中 | 同上（绝不因 MIGRATING 短路） | 迁移完成后停在 PENDING；hideTask 允许在 PENDING 建档 | 否 | 是 | 仅零/覆盖 | 新配置结算 | 修复 DP-B2/AUDIT-01 |
| 13 | 存档冻结 FROZEN | 翻转/采样/claim/入队（不写盘） | `FROZEN_RECOVERY_REQUIRED` | 冻结不改槽 | 责任登记 | 物理禁止 | 同进程 RECOVER：按 A–H 分类（tail / claim 接管 / 冻结同进程合成）；冷启动：冻结合成（已接受限制） | 不绕门禁 |
| 14 | recoverSave 进行中 | 同上 | 按所属子阶段（#5–#12） | 按子阶段 | 按子阶段（final 采纳 → tail；E/F → 接管/合成） | 按子阶段 | 正常恢复；tail 在下次 SHOW 完成 WORLD_ONLY 尾 | 不丢 recover 期间区间 |

## 5. HIDE/SHOW 交错补充规则

1. 版本仅用于"showTask 是否仍为最新 SHOW"的**恢复仲裁**；**绝不**用于 hideTask 跳过建档。
2. claim↔SHOW 按版本配对（REV-10）；`showTask(vShow)` 只消费 `version < vShow` 的 claim，并用配对 SHOW 的 `b`。
3. `HIDE→SHOW→HIDE`：以 SHOW1 是否已提交最终报告并发布 RUNNING 区分 bg1/前台/bg2；恢复中断复用旧会话（BE-009 LIFE-T01/T03）；报告已提交后再 HIDE 必须新会话；已 RUNNING 后为真正前台。
4. restore 中断：`ADV_OFFLINE/ADV_WORLD/FINAL` 后的 `!visible` 检查点（L3）保证报告前后行为可判定；模型 `CE-10` 证据。

0ms/1ms/3s/65s 的逐项判定见所有权矩阵 §4；模型 CE-10/LC-01/LC-10B 覆盖。

## 6. 时间基座恢复矩阵（R5-DESIGN-02）

### 6.1 模式

- PF：`active+anchors` 有效；广告可创建/判定。
- BA：`suspended+away` 有效；回调仅 `away` 可映射。
- UN：`fallback` 仅相对推进；`BEGIN_AD` 仍成功（§5 基线契约），回调固定不可信。

### 6.2 事件 × 模式转换

| 事件 \ 模式 | PF | BA | UN |
|---|---|---|---|
| 冷启动（新实例） | `clear()` → UN | → UN | 保持 |
| 同进程 recoverSave（同身份） | 保留基座；`m<active.m` → UN | 保留 `suspended/away` | 若有 `adBasis` → PF |
| 单调重置 | `invalidateForeground` → UN（在途 PROVEN `broken`） | `project` 失败 → UN | 保持 |
| 墙钟异常（在线/恢复分档） | 在线 `CLOCK_ERROR` / 恢复 `ERROR+clockFrozen`；不采样 | 同左 | 同左 |
| 墙钟恢复但无证明事件 | PF 继续 | **不升级** | **不升级** |
| failed-HIDE（CLOCK/IO） | → BA；claim 保留；责任 PENDING | 保持 | 保持 |
| 正常 HIDE | → BA；`suspended=active`；`away` | 重复 HIDE 不覆盖首证据 | 保持（不伪造 away） |
| 正常 SHOW（`resume`） | 版本匹配 + `project` 成功 → PF | `project(suspended)` → PF；失败 → UN | 仅 `adBasis`/精确 `C==w` → PF |
| 自定义端口 SHOW | 精确 `C==w && target==w` → PF | `project` 成功 → PF | 保持 |
| `WORLD_ONLY` 完成 | `adBasis` 合法 → PF；否则 UN | 由 `resume` 决定 | 保持 |
| 后台回调登记 | 模式不变，映射固定 | `away` 映射；失败固定不可信 | 无 `away` → 不可信 |
| 新世代/删除 | `clear()` → UN / DELETED | 同左 | 同左 |

### 6.3 UN → 正常广告的必要条件

1. 合法证明来源（新建存档、正式 `adBasis`、精确 `C==w`、自定义精确首建对齐、同身份 `suspended` 投影成功）；
2. 旧 `anchors` 关闭、新世代不重叠；
3. 已登记回调不重算（INV-T08）；
4. 只对证明事件**之后**的新广告生效。

### 6.4 精确首建对齐（REV-05）

自定义端口/无锚加载后首条 `BEGIN_AD`：当入口样本满足 `target==w_b==C`（同刻）且提交在同一样本内完成时，请求 `born=PROVEN`，首建对齐用**同一样本**建立 PF；`launchAdPlayback` 不改写出生标记。既有 `ad-flow.test.ts` 的 `GOLD/BAIT/RESET/DUPLICATE` 语义保持（模型 CE-05/LC-04）。

## 7. 后台责任失败出口（R5-DESIGN-05）

| 事件 | 责任状态 | 物理确认 | 重试/恢复 |
|---|---|---|---|
| 正常提交 | OWNED(session) | `offline` 落盘 | 下次 SHOW 结算 |
| `CLOCK_ERROR`（在线门禁） | PENDING 保留 | 无写盘 | **每次重试重新采样**（REV-07）；恢复后建档 |
| `SAVE_IO/SAVE_UNCERTAIN` | FROZEN_RECOVERY_REQUIRED | 可能已落盘 | `recoverSave` 物理裁决后再合成；不重复 id |
| 持久化 FROZEN | FROZEN_RECOVERY_REQUIRED | 原槽保留 | 仅合法 `recoverSave` |
| 新 SHOW | PENDING→showTask 接管后结算 | 见 restore | 不依赖队列历史 |
| 重复 HIDE/SHOW | 合并/NO_CHANGE | 保留最早采样 | 不重复额度/报告 |
| 删除/新世代 | DELETED/NONE | 清内存态 | 身份隔离 |
| 进程重启 | 持久化推导 | 物理槽 | 正式端口 `synthesize`；自定义端口既有门禁 |
| `recoverSave` | OWNED/FROZEN | 三槽扫描 | 同身份不重置基座（R5-AUDIT-03） |
| `recoverSave` | OWNED / CLAIM_TAKEOVER / RECOVERY_TAIL / FROZEN | 三槽扫描 | 同身份不重置基座（R5-AUDIT-03）；final 已确认（tail 存活）→ tail；未落盘 HIDE claim → 接管；普通失败 → 冻结同进程合成（RV5-P1-01） |
| 同进程恢复：真实 HIDE 建档失败（E） | `CLAIM_TAKEOVER` | 原失败会话按冻结公式重建（同一 `nextObjectSeq` 意图） | 恢复成功后 `LOCK/ADV/FINAL` 正常完成；不得产生第二额度（冻结测试 `:213–232`） |
| 同进程恢复：普通在线写盘失败（F） | OWNED（合成） | 无 offline 且 `wall>cursor` 时按冻结合成建档 | 与冻结 `:298–329 realHide=false` 一致；不误用于 C/D |
| 同进程恢复：重复 SHOW（时钟纠正） | 重新采样重试 | 无写盘（首败） | 通知去重 ≠ 任务去重：每个 SHOW 入队一次尝试；建档/报告/收益/额度不重复（RV4-P2-01） |
| 正常 COMMITTED 后 SHOW（无 offline） | RECOVERY_TAIL | `WORLD_ONLY` 尾提交 | 下一次 SHOW 先推进并持久化；不建 offline/不发收益（MR3-P2-01） |
| 同进程 UNCERTAIN 采纳（隐藏） | RECOVERY_TAIL | 无新 offline/额度 | 采纳后不合成；tail 在下次 SHOW 完成 WORLD_ONLY 尾（MR3-P1-01） |
| `AHEAD_UNEXPLAINED` | 冻结+诊断保留 | 不建档/不改 C | 进程内 `PENDING_RECOVERY_REQUIRED`；重启限制显式 |
| 前台 `EVIDENCE_LOST`（PROVEN 无证据） | `AD_ABANDONED` 有界终态 | 一次终态提交 | REV-04；不无限 `SHOWING` |
| 看门狗 | 仅平台未决兜底 | 冻结不写 | 基座失效撤销，不用 `C` 兜底 |

**防重复**：`sessionId=epoch:offline:nextObjectSeq`；失败提交不推进 `state`；`SAVE_UNCERTAIN` 物理裁决；同 id 不重复分配。**不得**以"队列中曾有 hideTask"作为已处理证据。

## 8. 与 R4 源码冻结行为的一致性

- `onHide/onShow`、`hideTask` 的 `sampleClock` 门禁、`restoreForeground` 的零回拨门禁、`concludeAdsOnRecovery` 的 `AD_ABANDONED`/重放、`advanceConfirmedTo` 的 `offline/!foreground` 早退均保持 R4 语义；R5 变化的仅是内部仲裁顺序/证据优先级（`RESUME` 先行、请求直线、claim 配对），公开契约零变更（CONTRACT_TRACEABILITY）。
