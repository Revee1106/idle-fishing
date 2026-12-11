# BE-010-R5-A2-F07-R4 · 后台区间结算责任矩阵（R5-DESIGN-03；RV6 CP1 修订）

- **状态**：`BE-010_F07_R4_DESIGN_CANDIDATE`（待独审；非 FROZEN）
- **权威语义**：BE-009 冻结离线/世界规则；本文件只定义"谁负责哪段后台时间"，不新增额度/经济/报告规则
- **取代**：A1/A2/F07-R1..R3 中与本文件冲突的条款（基线 §14）

---

## 1. 通知与责任记录（内部内存结构）

```
LifecycleNotification = { version, kind:'HIDE'|'SHOW', mono, wall, logical? }
  // version 仅可见性翻转递增；logical(a/b) 是通知瞬间的同轴映射（PF/BA 可证明；UN 为 undefined）
Claim = { version, a?, wall, mono, consumed, outcome?: 'OWNED'|'ZERO'|'COVERED' }
  // 每次翻转 HIDE 创建；重复 HIDE 不新建（仅入队 hideTask）
```

- `a` 仅用于**责任判定与 ONLINE 推进上限**；不写持久化、不改广告证据。
- `b` 仅用于 SHOW 结算/覆盖审计；`hideTask` **不得**依赖未来 `b`。
- 出队采样 `(m_x,w_x)` 只用于建档参数合法性（BE-009 在线门禁）与诊断。
- 重复 HIDE：不覆盖首条 `away`/`claim`；重复 SHOW：不重结报告。

## 2. 三阶段交接（F07-R2 原则保留，R4 修正实现缺陷）

1. **通知同步（`onHide`）**：`visible=false; version++`；PF 可采纳时建立 `a/suspended/away`；**立即创建 claim**；入队 `hideTask`。通知期不做任何"是否跳过"判断，**绝不替换为空操作**。
2. **`hideTask` 出队**：基于"已到达通知 + 物理状态 + claim"判定；`showTask` 尚未完成时也必须先保证责任；`a` 可证明且 `a>C` 时先做 ONLINE 推进（当次采样过 BE-009 在线门禁）。
3. **`showTask` 出队**：先以**同一 `ensureOwnership`** 接管所有 `version < vShow` 的未消费 claim（REV-01：**没有** `showDone` 快捷语义），再执行 restore 子步骤；完成后记录 `lastCompletedShowVersion`。

## 3. 唯一责任判定算法 `ensureOwnership`（终版）

```
ensureOwnership(claim, bShow):
  persistence == FROZEN                     → FROZEN（claim 保留）
  recoveryTail 存在（未建立合法 RUNNING）    → TAIL（消费 claim；不建 offline、不开额度、不发收益）
  offline 存在:
      offline.startedAt <= C                → OWNED（业务轴复用）
      offline.startedAt >  C                → explainAhead(C, offline.startedAt)
                                              UNEXPLAINED → AHEAD；否则 OWNED
  # 真实零：仅同轴（L）判定
  claim.a 与 bShow 均可证明 且 bShow <= claim.a → ZERO
  # 业务轴起点（BE-009：openOffline startedAt = cursorMs）
  claim.a 可证明:
      a > C: 当次采样过在线门禁（H-wX>tol → CLOCK_ERROR，claim 保留）
             → runAdvance(a,'ONLINE')；start=a
      a = C: start=C
      a < C: explainAhead(a,C)=UNEXPLAINED → AHEAD；否则 start=C
  claim.a 不可证明:
      diag HIDE_SAMPLE_UNPROVEN；start=C；不做 ONLINE 推进
  openOffline(start)  # 冻结校验：startedAt<=settledUntil<=cursor<=highWater
  # RV6 WP-B：建档为物理事务；STAGED 模式返回 TX_PENDING，claim 仅在 TX_IO(OK) 时消费
```

出队由**单一 FIFO 执行者**约束：`taskOrder` 队首类型必须匹配当前 `DEQUEUE_*`（否则 `FIFO_ORDER`），`exec` 存在时拒绝出队（`BUSY`）；restore 的 `MIGRATE` 在版本落后/队列非空/claim 未处置时不得清 tail 或发布 `RUNNING`（LIFECYCLE §3 L4）。

**关键否定规则（R4 修正）**：

- **禁止** `start > b` 跨轴比较（`start` 为业务轴，`b` 为广告轴）——R3 REV-02B。
- **禁止** `C>a` 时要求 `realCovered(a,C)` 作为建档条件（跨轴且会使来源链死代码）——R3 REV-02A；业务轴超前只要求 `explainAhead` 来源。
- **禁止** `a==undefined` 时 `start=max(C,sampledWall)`（违反 `save-validation.ts:130`）——R3 REV-03；起点恒为 `C`。
- **禁止**重试复用不可变 `claim.wall`（每次重试重新采样）——R3 REV-07。
- `a==C` 不是零时间；`b<=start` 不是零时间；零只由 `b<=a` 或 `realCovered(a,b)`（业务轴报告/已结会话）判定。
- `offline.startedAt > C` 的复用需 `explainAhead(C, startedAt)`（业务轴来源）；`realCovered` 仅在报告覆盖场景使用。

## 4. 主矩阵：真实区间与责任归属

约定：`Δ=b-a`（L 轴）；`C0` 为 HIDE 时业务游标；`allowance` 按 BE-009（等级额度+扩展，封顶 `offline.maxMs`）。

| # | 场景 | 通知时序 | 真实区间 | 责任归属 | 归入原会话？ | 新会话？ | 允许跳过？ | 推进依据 | 额度与收益 | 防重/防漏 |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 正常前台 HIDE | 无 offline | `[C0,b]` | `hideTask` 建档 | 否 | 是 | 否 | 会话内 OFFLINE 至 deadline，其后 WORLD_ONLY 至 b | 原规则；报告 SHOW 结清一次 | `offline.startedAt<=C` 才复用 |
| 2 | 同队列 HIDE/SHOW，Δ=0 | `a,b` 可证明且 `b<=a` | 零 | ZERO | — | 否 | **仅真实零** | 无 | 无报告/收益 | 同轴 `b<=a` |
| 3 | 同队列 Δ=1ms | 同上 | `[a,a+1]` | 必须建档/复用 | 否 | 是（无覆盖） | 否 | OFFLINE | 会话结算 | 1ms 不得被版本吞 |
| 4 | 同队列 Δ=3s | 同上 | `[a,a+3s]` | 必须建档/复用 | 否 | 是 | 否 | OFFLINE | BE-009 | 同上 |
| 5 | 同队列 Δ=65s | 同上 | `[a,a+65s]` | 必须建档/复用 | 否 | 是 | 否 | OFFLINE+WORLD_ONLY；超 deadline 记 lostMs | 额度内收益；世界完整 | 不丢 65s |
| 6 | 已有 offline | 第二 HIDE 落同后台 | `[a,b]` ⊂ 会话 | OWNED_BY_OFFLINE_SESSION | 是 | 否 | 复用（非跳过） | 原会话 | SHOW 只出一份报告 | 不重复额度/seq |
| 7 | 原 offline 已结清 | 报告后再次 HIDE | `[endedAt,b]` | 新责任 | 否 | 是 | 否 | OFFLINE→WORLD_ONLY | 新额度/新报告 | `startedAt=C>=endedAt` |
| 8 | 未物理建档 | hideTask 未执行/写失败 | `[a,b]` | PENDING_HIDE_COMMIT | 否 | 待建 | 仅零/覆盖 | 建档后同 #1 | 同上 | 活跃 PENDING 不丢 |
| 9 | 报告提交期短区间 | HIDE 在 FINAL 内，SHOW 紧随 | `[endedAt,endedAt+1]` | 新责任 | 否 | Δ=1ms 是；Δ=0 需 b<=a/覆盖 | Δ=0 仅零/覆盖 | OFFLINE | 报告 #2 | 报告 #1 不回滚 |
| 10 | 报告提交期长区间 | 同上，65s | `[endedAt,endedAt+65s]` | 新责任 | 否 | 是 | 否 | OFFLINE+WORLD_ONLY | 报告 #2 | 修复 IND-B1 |
| 11 | `HIDE→SHOW→HIDE` | 依次入队 | `[h1,s1]`、`[s1,h2]` | 两段 | 第一段归会话1 | 第二段视 SHOW1 完成度 | 各段按 Δ | 会话1/新会话 | 两报告无重叠 | SHOW 只结自己版本 |
| 12 | 同上但 SHOW1 在 advanceOffline 中被打断 | 会话1未结清 | `[h1,h2]` 连续后台 | OWNED（会话1） | 是 | 否 | 否 | 会话1继续 | 一份合并报告 | BE-009 LIFE-T01/T03 |
| 13 | 重复 HIDE（无 SHOW） | HIDE×N | `[h_first,b]` | 首会话 | 是 | 否 | 后续复用 | 原会话 | 一份报告 | 不重复额度 |
| 14 | 重复 SHOW（无新 HIDE） | SHOW×N | 无新后台 | 无 | — | 否 | NO_CHANGE | — | 无 | 不重结报告 |
| 15 | 恢复中再次 HIDE（offline 存在） | recover 内 | 原会话延长 | OWNED | 是 | 否 | 否 | 原会话 | 一份报告 | 恢复原子性 |
| 16 | 恢复中再次 HIDE（报告已提交） | 报告后 | `[endedAt,h2]` | 新责任 | 否 | 是 | 否 | OFFLINE/WORLD_ONLY | 新报告 | 修复 R5-AUDIT-01 |

## 5. 关键子算法

### 5.1 `reuseOrClassify(offline, C)`

`offline.startedAt <= C` → `REUSE`（会话已从业务点之前拥有，`[C,b]` 由 SHOW 结算）；`startedAt > C` → `explainAhead(C, startedAt)` 非 `UNEXPLAINED` → `REUSE`；否则 `AHEAD_UNEXPLAINED`。**业务轴判定，不与 `a` 比较。**

### 5.2 `explainAhead(a, C)`（来源证明）

```
if a==undefined or C<=a: NOT_AHEAD
if ∃R: R.startedAt<=a && R.endedAt>=C: EXPLAINED_REPORT
chain = advanceLedger 反向连续链覆盖 (a,C]，mode ∈ {OFFLINE_REPORT,WORLD_ONLY,AD_MAPPING,ADOPT}
        （ONLINE 条目仅作为已记账在线推进参与，且不产生 C>L）
if chain: EXPLAINED_CHAIN
proj = basisLedger 最近一次把 L 从 >=C 合法降到当前 L，且其后 C 未推进
if proj: EXPLAINED_PROJECTION
else: UNEXPLAINED   # 数值 δ/e0 匹配本身不是来源
```

- 重启后 `advanceLedger/basisLedger` 丢失：仅报告覆盖可解释；否则 `AHEAD_UNEXPLAINED`（失败关闭）。
- 反例（必须冻结）：`C=65000, a=2000` 且无来源——即使 `δ` 数值成立也 `UNEXPLAINED`；但该输入在 BE-009 门禁下不可达（`TIME_COORDINATE_PROOF` §3）。

### 5.3 多事件交错（claim 配对，REV-10）

- 每个 claim 与**其后第一条** `SHOW` 通知（version 递增序）配对决定 `b`；`hideTask` 不得使用"最新 SHOW"标量。
- `showTask(vShow)` 只接管 `version < vShow` 的 claim，并以该 SHOW 的 `b`（若其为配对 SHOW）或配对 SHOW 的 `b` 判定。
- `SHOW1→HIDE2` 归属：SHOW1 未提交 `final`（含 restore 子步骤中中断）→ 仍属 bg1（复用/合并）；已提交 `final` 但未 RUNNING → 由 `recoveryTail` 承担（不建新会话）；已发布 RUNNING → 真正前台（先 `runAdvance(a2)`）。
- restore 子步骤间收到 `HIDE`：`ADV_OFFLINE/ADV_WORLD/FINAL` 后检测 `!visible` → `BACKGROUND`（保留 offline 或已落盘报告），不开放 RUNNING；新区间由随后 `hideTask`/`recoveryTail` 承担。
- **冻结 target 锁定（MR2-P1-01 重构）**：
  - 首次 SHOW 写入 `target=min(w1,deadline)` 后**不可变**（`save-validation.ts:518-526`、`advance.ts:25-30`）。
  - `OFFLINE_REPORT` 只结算到 `target`；被 `HIDE` 中断后会话保留，下一次 `SHOW` 继续 `OFFLINE` 至同一 `target`（不越过、不重开额度、不新增会话）。
  - `target` 之后的隐藏/恢复时间由 `WORLD_ONLY` 推进到本次 SHOW 采样：**只推进世界，不产生个人钓鱼收益**（LIFE-T01/T03：target=+6000、第二次 SHOW=+15000、一份报告、`pausedMs=6000`、`endedAt=+15000`）。
  - 报告区间 = `OFFLINE[startedAt,settledUntil]` + `WORLD_ONLY[settledUntil,endedAt]`；`settledUntil<=min(target,deadline)`；`WORLD_ONLY` 不得被改写为 OFFLINE 收益。
  - 旧 R4 候选的“LOCK 单调扩展、隐藏段必须 OFFLINE 覆盖”**撤回**，仅保留为负控制 `MUT-10 lockExtendsTarget`。

### 5.4 最终报告提交窗口

设：报告 #1 `R_end=final.cursorMs`；HIDE 通知 `a`；提交完成墙钟 `w_c`；下次 SHOW `b`。

1. `[R_end, a]`（`a>R_end` 且可证明）归前台，先 `runAdvance(a)`；`[a,b]` 归第二后台；`a<=R_end` 时后台从 `R_end` 起。
2. 新会话起点 `max(R_end, a)`（可证明）；否则 `R_end` + 诊断。
3. `report2.startedAt >= report1.endedAt`；报告不可追加/重叠。
4. 世界/收益：OFFLINE 至 `target`（不越 target），其后 WORLD_ONLY 至 `b`；超 deadline 记 `lostMs`；额度与金额按 BE-009。**不能仅凭首尾相接证明正确**；R5-B 必须同时断言 `offline.startedAt/deadline/settledUntil/target`、`acc.fishingMs/pausedMs/lostMs`、报告金额与配额。报告覆盖 = OFFLINE 段 + WORLD_ONLY 段；仅报告首尾或端点存在不构成覆盖证明；ledger 截断导致不可核验 → `EVIDENCE_BLOCKED`。
5. `a` 不可证明：从 `R_end` 起按恢复语义处理，记录诊断；不得跳过。
6. 正常 COMMITTED final 后的下一次 SHOW：必须先以 `WORLD_ONLY` 推进并持久化 `[R_end, b]` 恢复尾，再建立 RUNNING 边界；不得把恢复尾计为 OFFLINE 收益、不得新开 offline 补偿（MR3-P2-01）。

### 5.5 冷启动裁决（P2-01 保留）

1. 冷启动不假设旧 AHEAD 已解释；`AHEAD_UNEXPLAINED`、ledger、PENDING 均为内存态。
2. 只按持久化证据恢复：`state.offline` → BE-009 结算；无 `offline` 且 `wall>cursor` 时：
   - **冷启动（`CRASH`）**：正式端口 `synthesize`（负责人已接受的跨重启限制；不改三槽协议）；
   - **同进程 `RECOVER`（RV5-P1-01 分类）**：
     - A/B：已确认快照有 `offline` → 继续原会话，不 tail、不第二会话；
     - C/D：final 已确认（内存 `recoveryTail` 存活）→ 只建立/保留 `recoveryTail`（绑定已确认报告/cursor/claim），不建 offline、不发额度/收益/第二报告；下一次 SHOW 先 `WORLD_ONLY` 推进并持久化恢复尾（MR3-P1-01/P2-01）；
     - E：真实 HIDE 的建档未落盘且存在未消费 claim → **claim 接管**：按原 `openOffline(start=C)` 公式重建同一会话（同一 `nextObjectSeq` 意图），不新增额度；对应冻结测试 `:213–232`；
     - F：无 claim 且无 final 尾的普通在线写盘失败 → 保留冻结同进程合成（`wall>cursor` 时建 offline）；对应冻结测试 `:298–329 realHide=false`；
     - 禁止把 A–F 一律处理成“合成”或“tail”；判别依靠已确认快照 + 同进程 claim/tail/pendingFinal 证据。
   活动广告按端口区分：
   - 正式端口：无内存 session 的 `SHOWING` → `AD_ABANDONED`；已持久化 `COMPLETED` → `concludeAdsOnRecovery` 按前态重放一次；
   - 自定义端口：`initialize` 不调用 `restoreForeground(true)`，请求保持持久态 `SHOWING`；前台超时按 `C>expiresAt`、回调 `UNVERIFIED`（R4 公开行为）。
3. 记录 `COLD_START_DIAGNOSTIC`（revision/cursor/highWater/activeAd/offline）。
4. **显式限制**：失败关闭仅限进程生命周期；跨重启保留诊断需修改三槽协议（禁止）。被冻结区间可能由 BE-009 `synthesize` 重新计入或被跳过（`wall<=cursor`）；不追溯广告奖励、不重复报告。该限制交负责人冻结裁决（OPEN_DECISIONS）。
5. 重启后模型证据：`model/evidence/scenario-traces.json` 的 `CRASH` 覆盖；`AD_ABANDONED` 行为与冻结测试一致。

## 6. 反重复与反遗漏核对

| 风险 | 防护 |
|---|---|
| 重复额度 | 同一 `offline` 存在时只复用；`openOffline` 仅在 `offline===undefined` 且无 `recoveryTail`；同进程 E/F 只重建/合成一次并复用同一 `nextObjectSeq` 意图，C/D 不建离线 |
| 重复报告 | 报告只在 FINAL 删除 `offline` 时生成一次；不可变 |
| 重复身份 | `sessionId=epoch:offline:nextObjectSeq`；失败提交不推进 `state`；`SAVE_UNCERTAIN` 物理裁决 |
| 时间空洞 | 会话 `startedAt` 恒等于当前确认 `C`；`[C,a)` 由 ONLINE 推进覆盖 |
| 时间重叠 | SHOW 只结自己版本之前的连续会话；报告覆盖检查 |
| 收益遗漏 | `WORLD_ONLY` 完整推进到 b；超 target 只记 lostMs（不产生钓鱼收益） |
| 收益追溯 | 已结报告不补算；只新建会话 |
| 队列历史冒充证据 | 版本/队列仅用于仲裁，责任由物理证据/活跃 PENDING 判定 |

## 7. 结论

`R5-DESIGN-03` 设计闭环（MR2/MR3/RV6 CP1 修订后）：责任由物理 `offline` / 已提交报告覆盖（业务轴）/ 活跃 `PENDING` / `recoveryTail` / **claim 接管**判定；`start=C` 永保冻结校验；真实零仅同轴 `b<=a`；`C>a` 只按来源链解释；1ms/3s/65s 一律建档或复用；不新增额度、不强制每次 HIDE 出报告。冻结 `target` 一次性锁定不可变：OFFLINE 只结算到 target，其后 WORLD_ONLY 只推进世界（LIFE-T01/T03）；final 已确认的 C/D 由 `recoveryTail` 承担，E 由 claim 接管、F 保留冻结同进程合成，只有合法 RUNNING 后的新 HIDE 才建立下一会话；tail 释放须通过当前版本、空 FIFO、claim 处置与 `persistedThrough` 确认（LIFECYCLE §3 L4）。模型证据：`F07-R4/RV6_CP0_FROZEN_COMPAT_ANALYSIS.md`、`evidence/rv6-rework/cp0/`、`evidence/rv6-rework/cp1/`；旧 R4 候选的 monotonic LOCK 与“一律合成/一律 tail”行为仅作为负控制。
