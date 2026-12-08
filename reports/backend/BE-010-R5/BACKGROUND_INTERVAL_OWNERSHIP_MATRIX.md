# BE-010-R5-A2 · 后台区间结算责任矩阵（R5-DESIGN-03）

- **阶段状态**：`BE-010_R5_A_DESIGN_READY_FOR_REVIEW`
- **权威语义**：BE-009 冻结离线/世界规则；本文件只定义"谁负责哪段后台时间"，不新增额度、经济或报告规则
- **取代**：`LIFECYCLE_TRANSITION_DESIGN.md`（A1）§5 中"`currentVersion !== hideVersion` 即可跳过建档"的规则

---

## 1. 通知记录（设计新增，内部内存结构）

```
LifecycleNotification = {
  version: number,                 // 可见性真实翻转序号
  kind: 'HIDE' | 'SHOW',
  sampledMono: Ms,
  sampledWall: Ms,
  sampledLogical: Ms | undefined,  // 通知瞬间按当前时间基座映射；PF 不可采纳时 undefined
  supersededBy?: number
}
```

`sampledLogical` 只用于**责任判定**，不写入持久化、不改变广告证据。

---

## 2. 责任判定权威顺序（取代版本比较）

> 判定分两个时刻：**`hideTask` 出队时**只需证明"当前 HIDE 区间已被拥有/可以拥有"；**SHOW 结算时**才使用下一次 SHOW 采样 `b` 计算覆盖与报告。`hideTask` **不依赖未来 `b`**，不得因尚未收到 SHOW 而拒绝建档。

`hideTask` 出队时的判定顺序：

1. `persistence.status === 'FROZEN'` → `FROZEN_RECOVERY_REQUIRED`（不写盘）。
2. `state.offline !== undefined` → 执行 `reuseOrClassify(offline, a, C)`：
   - `offline.startedAt <= a`（或 `a` 不可证明且 `offline.startedAt <= C`）→ `OWNED_BY_OFFLINE_SESSION`；**不新建、不重开额度**；
   - `offline.startedAt > a`：`[a, offline.startedAt)` 必须由已提交报告覆盖或 `δ/e0` 解释；可解释 → 复用；否则 `AHEAD_UNEXPLAINED`（§5.6）；
   - **不得仅凭 `offline != null` 就返回 OK**。
3. 无 `offline` 且 `C >= a`（或 `a` 不可证明）→ `classifyAhead(C, a)`：
   - `EXPLAINED_BY_REPORT`：存在已提交报告 `R` 满足 `R.startedAt <= a && R.endedAt >= C`；
   - `EXPLAINED_BY_DELTA`：PF 可采纳，`C>a` 由 `δ/e0` 解释（`TIME_COORDINATE_PROOF.md` PF-4）；
   - `UNEXPLAINED` → `AHEAD_UNEXPLAINED`（§5.6），**不得**从 `C` 新建会话并宣称 `[a,C]` 已覆盖。
4. 仍处于后台（`platformVisible === false`）→ `PENDING_HIDE_COMMIT`：`hideTask` **必须建立**新 `offline`（`startedAt` 按 §5.5），责任转为 `OWNED_BY_OFFLINE_SESSION`。
5. 已回到前台（`platformVisible === true`）且无 `offline`：
   - 若 `a` 可证明且 `a == C`（或 `[a,C]` 被报告覆盖）→ `NO_TIME_SKIP`（无未来后台，0ms）；
   - 否则 → `AHEAD_UNEXPLAINED`（本应由 `showTask` 已拥有，出现即不一致，进入 §5.6）。

> `a` 是 **`onHide` 通知瞬间固定的逻辑采样**（§5.1），不是出队时的 `sampleClock()`；`[C,a)` 的 ONLINE 推进上限就是 `a`，`a` 之后一律后台。若通知时 `a` 不可证明，不得伪造；用 `sampledWall` 作为 BE-009 恢复语义的起算下界（§5.2），或保持 `PENDING`。

**关键否定规则**：

- `notification.version` 与 `currentVersion` 不同**不是**跳过条件；版本只用于 `showTask` 的"最新 SHOW"仲裁。
- 队列里"曾经存在 `hideTask`"**不是**结算证据；证据只能是物理 `offline`、已提交报告覆盖，或活跃 `PENDING` 责任。
- `WORLD_ONLY` 不是被跳过后台区间的通用替代；它只属于某个已存在的 `offline` 会话在 `deadline` 之后的世界追赶。

---

## 3. 主矩阵：真实区间与责任归属

> 约定：`Δ = b - a`；`C0` 为 HIDE 时的已确认游标；`allowance` 按 BE-009 `openOffline` 计算（等级额度 + 扩展，封顶 `offline.maxMs`）。

| # | 场景 | 通知时序 | 真实区间 | 责任归属 | 归入原会话？ | 新会话？ | 允许跳过？ | 推进依据（OFFLINE / WORLD_ONLY / 前台） | 额度与收益 | 防重 / 防漏 |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 正常前台 HIDE | HIDE 时无 offline | `[C0, b]`，`Δ>0` | `hideTask` 建档 | 否 | **是** | 否 | 会话内 `OFFLINE` 至 `deadline`，其后 `WORLD_ONLY` 至 `b` | `openOffline` 原规则；报告在 SHOW 结清时生成一次 | `offline` 存在且 `startedAt<=a` 才复用；`checkpoint` 单调 |
| 2 | HIDE/SHOW 同队列等待，Δ=0 | HIDE 先入队，SHOW 紧随，前序长任务使 `C≥a` | `[a,a]` | `COVERED_BY_REPORT` 或 `NO_TIME_SKIP` | — | 否 | **仅此时允许** | 无（无时间） | 无报告、无收益 | 以 `C≥a` 与报告覆盖双重确认 |
| 3 | 同队列等待，Δ=1ms | 同上 | `[a, a+1]` | 必须建档/复用 | 否 | **是**（若无覆盖） | 否 | `OFFLINE`（1ms 在额度内） | 会话结算；报告可为 0 收益但 `startedAt/endedAt` 精确 | 1ms 不得被"版本已过期"吞掉 |
| 4 | 同队列等待，Δ=3s | 同上 | `[a, a+3000]` | 必须建档/复用 | 否 | **是** | 否 | `OFFLINE` | 3s 收益按 BE-009 | 同上 |
| 5 | 同队列等待，Δ=65s | 同上 | `[a, a+65000]` | 必须建档/复用 | 否 | **是** | 否 | `OFFLINE` 至 `deadline`，剩余 `WORLD_ONLY`；超 `deadline` 计 `lostMs` | 收益按额度；世界推进完整 | 不把 65s 丢弃；`lostMs` 不产生收益但不丢世界时间 |
| 6 | 已有 offline 会话 | 第二次 HIDE 落在同一后台 | `[a, b]` 落入 `[offline.startedAt, …]` | `OWNED_BY_OFFLINE_SESSION` | **是** | 否 | 允许复用（非跳过结算） | 原会话继续 | 不追加额度；SHOW 时只出一份报告 | 绝不重复 `openOffline`/重复 seq |
| 7 | 原 offline 已结清（报告已提交） | 报告提交后再次 HIDE | `[endedAt, b]` | 新责任 | 否 | **是** | 否（`Δ>0`） | `OFFLINE` → `WORLD_ONLY` | 新额度（BE-009 每次会话独立）；新报告 | 报告 `#1` 与新会话零重叠；`startedAt = C = endedAt` |
| 8 | 新后台责任尚未物理建档 | `hideTask` 已入队但未执行 / 写盘失败 | `[a, b]` | `PENDING_HIDE_COMMIT` | 否 | 待建 | 仅 §2 条件 3/5 | 建档后同 #1 | 同上 | 活跃 `PENDING` 未被队列丢弃；失败冻结后由 `recoverSave` 接管 |
| 9 | 最终报告提交期间短区间（0–1ms） | HIDE 在 `commitCandidate(final)` 内，SHOW 紧随 | `[endedAt, endedAt+1]` | 新责任（报告已提交） | 否 | **是**（Δ=1ms）；Δ=0 见 #2 | Δ=0 允许；Δ=1ms 不允许 | `OFFLINE`（1ms） | 报告 `#2` | 报告 `#1` 已落盘不回滚 |
| 10 | 最终报告提交期间长区间（65s） | 同上，后台 65s | `[endedAt, endedAt+65000]` | 新责任 | 否 | **是** | 否 | `OFFLINE`+`WORLD_ONLY` | 报告 `#2` 覆盖 65s | 直接修复 `IND-B1` |
| 11 | `HIDE→SHOW→HIDE` | 三个通知依次入队 | `[h1,s1]`、`[s1,h2]` | 两段责任 | 第一段落入会话1；第二段在会话1结清后新建 | 第二段**是** | 各段按 `Δ` | 会话1 `OFFLINE`；会话2 `OFFLINE` | 两份报告，无重叠 | `showTask` 必须按 `version` 只结清自己的 `HIDE` 世代 |
| 12 | `HIDE→SHOW→HIDE` 且 SHOW 在 `advanceOffline` 中被打断 | 会话1未结清 | `[h1, h2]` 连贯后台 | `OWNED_BY_OFFLINE_SESSION`（会话1） | **是** | 否 | 否 | 会话1继续；后续 SHOW 统一结清 | 一份报告覆盖 `[h1, h2]` | 用户可见的两次 HIDE 之间未回到前台，按一次连续后台处理（BE-009） |
| 13 | 重复 HIDE（无 SHOW） | HIDE×N | `[h_first, b]` | 首个会话 | 是 | 否 | 后续 HIDE 复用 | 原会话 | 一份报告 | 不重复额度、不重复 seq |
| 14 | 重复 SHOW（无新 HIDE） | SHOW×N | 无新后台 | 无 | — | 否 | 是（`NO_CHANGE`） | — | 无 | 第二次 SHOW 不得重结报告 |
| 15 | 恢复中再次 HIDE（offline 存在） | `recoverSave`/`restoreForeground` 内 | 原会话区间延长 | `OWNED_BY_OFFLINE_SESSION` | 是 | 否 | 否 | 原会话 | 一份报告 | 恢复原子性不被破坏 |
| 16 | 恢复中再次 HIDE（报告已提交） | 同上，报告后 | `[endedAt, h2]` | 新责任 | 否 | **是**（由后续 `hideTask`） | 否 | `OFFLINE`/`WORLD_ONLY` | 新报告 | 修复 `R5-AUDIT-01`：不允许 `runStateValue` 抢设导致 `NO_CHANGE` |

---

## 3.1 F07-02 必覆盖场景与执行分支

| # | 场景 | 判定 | 执行 | 责任/报告 |
|---|---|---|---|---|
| 1 | `C < a` | HIDE 采样时游标落后 | `runAdvance(a)`（仅 `[C,a)` 前台）→ `openOffline(a)` | OWNED；SHOW 出报告 |
| 2 | `C = a` | 已对齐 | 直接 `openOffline(C)` | OWNED |
| 3 | `C > a` 且可解释 | 报告覆盖 或 `δ/e0` | 不推进 ONLINE；`openOffline(C)` | OWNED；`[a,C]` 不计额外离线 |
| 4 | `C > a` 且不可解释 | `classifyAhead=UNEXPLAINED` | `AHEAD_UNEXPLAINED_BRANCH`：不建档、不改 `C`、冻结 `SAVE_UNCERTAIN` → `recoverSave` | 失败关闭；诊断上报 |
| 5 | 已有 `offline` 且覆盖 `a` | `offline.startedAt <= a` | 复用；不改额度 | OWNED（原会话） |
| 6 | 已有 `offline` 但不覆盖 `a` | `offline.startedAt > a` | 若 `[a,startedAt)` 由报告/`δ` 解释 → 复用；否则 `AHEAD_UNEXPLAINED` | OWNED / 失败关闭 |
| 7 | 报告覆盖 `[a,C]` | `R.startedAt<=a && R.endedAt>=C` | 前台已回：跳过（0 未来后台）；仍在后台：从 `C` 建档 | COVERED / OWNED |
| 8 | `HIDE→SHOW→HIDE` | 见 §5.3 | bg1 复用/结清；bg2 按 SHOW1 完成度 | 一份或两份报告，按阶段 |
| 9 | SHOW 未完成最终报告时再 HIDE | 仍属 bg1 | 复用原 `offline`；HIDE2 不新建 | 一份合并报告（BE-009） |
| 10 | SHOW 已提交报告但未发布 RUNNING 时再 HIDE | 报告已闭、bg2 新起 | 从 `max(R_end,a)` 建档 | 报告 #2 |
| 11 | 已发布 RUNNING 后 HIDE | 真正前台 | ONLINE 至 `a`，再建档 | 报告 #2 |
| 12 | `Δ=0 / 1ms / 3s / 65s` | `Δ=0` 且 `C>=a` 且无未覆盖才跳过；其余必须建档/复用 | `openOffline`；会话内 `OFFLINE`→`WORLD_ONLY` | 0ms 可零报告；其余一份报告 |

---

## 4. 0 / 1ms / 3s / 65s 的合法合并与跳过判定表

| Δ | 是否可跳过 | 合法条件 | 责任动作 |
|---|---|---|---|
| 0ms | 是 | `b <= a` **且** `C >= a`（长任务已把业务推进到通知时刻）**且**无未覆盖的 `[C0, a)` | 不建档、不报告 |
| 0ms（`C < a`） | 否 | — | 必须建档（否则 `[C, a)` 未来会被当作前台推进而错算） |
| 1ms | 否 | 只能合并进已有会话（若 `offline.startedAt <= a`） | 建档或复用 |
| 3s | 否 | 同上 | 建档或复用 |
| 65s | 否 | 同上 | 建档；`OFFLINE`+`WORLD_ONLY`，超额度 `lostMs` |

> 说明：`Δ` 在 **SHOW 结算时**由 `b - a` 计算；`hideTask` 出队时不知道 `b`，只负责"拥有当前区间"（§2、§5.5）。`Δ=1ms/3s/65s` 的"可合并"仅指并入**已存在且覆盖该区间**的会话，不指并入一份已经提交的报告。已提交报告无法被追加（BE-009 报告不可变），因此报告后的区间必须新会话。

---

## 5. `hideTask` / `showTask` 的统一算法（F04）

### 5.1 通知采样与实际处理采样

`onHide()` 在通知瞬间固定并随 `hideTask` 入队：

| 字段 | 来源 | 用途 |
|---|---|---|
| `sampledMono / sampledWall` | 通知瞬间采样 | `adTime.hide()` 的 `away` 证据；诊断 |
| `sampledLogical = a` | 通知瞬间按当前模式映射（PF→`L(m)`；BA→`project(suspended)`；UN→`undefined`） | **决定普通 ONLINE 推进的上限**；区间归属；报告审计 |
| `version` | 可见性翻转序号 | `showTask` 的"最新 SHOW"仲裁；**不是**跳过依据 |

`hideTask` 出队时**重新采样** `(m_x, w_x)`，仅用于：`openOffline` 参数合法性、`runStateValue` 发布、诊断；**绝不**用 `w_x/m_x` 反推 HIDE 时刻，也绝不把出队时刻当作在线推进目标。

**ONLINE 推进上限**：仅当 `a` 可证明且 `a > C` 时，执行 `runAdvance(a)`，把 `[C,a)` 作为前台在线结算；之后一律从 `max(C,a)` 开后台会话。`a` 不可证明（UNPROVEN）→ 不做 ONLINE 推进；用 `sampledWall` 作为 BE-009 恢复语义的起算下界 `start = max(C, sampledWall)`（墙钟必须通过 BE-009 highWater 门禁），并记录 `HIDE_SAMPLE_UNPROVEN`。这样真实 65s 后台驻留（`a` 之后）不会被误算为前台，也不会因未来采样缺失而放弃建档责任。

### 5.2 `C` 与 `a` 的三种关系

| 关系 | 业务含义 | 动作 |
|---|---|---|
| `C < a` | HIDE 采样时业务游标仍落后（IO/未落盘） | `runAdvance(a)` 结算 `[C,a)` 前台；会话 `startedAt = a` |
| `C = a` | 通知时刻已对齐 | 直接开会话 `startedAt = C` |
| `C > a` | 业务坐标超前于 HIDE 逻辑采样 | **不回滚 `C`、不重写报告**；先判定 `[a,C]` 的解释：若 `C` 来自已提交报告/离线推进（`R.endedAt >= C && R.startedAt <= a`）或 `δ=C-L(m)` 的坐标偏移（`TIME_COORDINATE_PROOF.md` PF-4），则该段已由合法事务覆盖；会话从 `C` 开始。若两者都不能解释，记录 `AHEAD_UNEXPLAINED` 并按冻结恢复处理，**不**声称从 `C` 新建会话即可覆盖 `[a,C]` |

> `C > a` 的常见合法原因：`a` 由滞后 `L` 映射，而 `C` 由墙钟/报告终点推进，二者差正是 `δ/e0`；这不是真实时间空洞，不需要额外补算。**禁止**为了"覆盖 `[a,C]`"而重开额度或追加伪造报告。若 `AHEAD_UNEXPLAINED` 无法在 BE-009 冻结语义下解释（既无报告/会话覆盖，也不属于 `δ/e0`），R5-B 必须报告设计冲突并停止该路径，不得回滚 `C`、改写历史报告或静默放行。

### 5.3 多事件交错（HIDE1→SHOW1→HIDE2→SHOW2）

区分标准是 **SHOW1 是否已经把最终报告提交并发布 `RUNNING`**：

| SHOW1 完成度（HIDE2 到达时） | SHOW1→HIDE2 归属 | 处理 |
|---|---|---|
| SHOW1 未提交 `commitCandidate(final)`（在 TARGET/OFFLINE/WORLD 阶段） | 不是新前台；仍属 **bg1** | 复用原 `offline`，HIDE2 不新建会话（BE-009 `LIFE-T01/T03`，`IND-B2`）；后续 SHOW2 统一结清一份报告 |
| SHOW1 已提交最终报告（`offline` 已删除）但尚未发布 `RUNNING` | SHOW1→HIDE2 的 `[endedAt, a2]` 为**已过报告的短前台/提交尾** | 新会话从 `max(endedAt, a2)` 开始；报告 #1 不回滚 |
| SHOW1 已发布 `RUNNING` 后才 HIDE2 | SHOW1→HIDE2 是**真正前台在线** | 普通 ONLINE 推进到 `a2`；会话从 `a2` 开始 |

**规则**：不得把 SHOW1→HIDE2 无条件归为第二后台；也不得因版本更新把 bg1 判为已结束。复用旧会话仅在"物理 `offline` 仍存在且覆盖 `[a2,…]`"时合法。

### 5.4 最终报告提交窗口

设：报告 #1 真实终点 `R_end = final.cursorMs`；HIDE 通知逻辑 `a`；提交完成墙钟 `w_c`；下次 SHOW 逻辑 `b`。

1. **归属**：`[R_end, a]`（当 `a > R_end` 且 `a` 可证明）归前台，先 `runAdvance(a)`；`[a, b]` 归第二后台。若 `a <= R_end`，后台从 `R_end` 起。
2. **新会话起点**：`max(R_end, a)`（可证明时）；否则 `R_end` + `HIDE_SAMPLE_UNPROVEN` 诊断。
3. **报告**：#1 `endedAt = R_end`；#2 `startedAt = 新会话起点`，必须满足 `report2.startedAt >= report1.endedAt`；报告不可追加、不可重叠。
4. **世界/收益**：`OFFLINE` 至 `deadline`，其后 `WORLD_ONLY` 至 `b`；超 `deadline` 记 `lostMs`；额度与 `adEligibleGold/adRewardGold` 按 BE-009。**不能仅凭首尾相接证明正确**，R5-B 必须同时断言 `offline.startedAt/deadline/settledUntil`、`acc.fishingMs/lostMs`、报告金额与配额。
5. **不可证明 `a`**：从 `R_end` 起按恢复语义处理，记录诊断；不得跳过。

### 5.5 算法（AHEAD_UNEXPLAINED 已进入执行分支）

```
classifyAhead(C, a):
  if a == undefined:            return UNEXPLAINED
  if C <= a:                    return NOT_AHEAD
  if exists report R: R.startedAt <= a and R.endedAt >= C:
                                return EXPLAINED_BY_REPORT
  if PF-1b/PF-2 admissible at hide and C - L(m_hide) matches δ/e0:
                                return EXPLAINED_BY_DELTA
  return UNEXPLAINED

reuseOrClassify(offline, a, C):
  aEff = (a != undefined ? a : C)
  if offline.startedAt <= aEff: return REUSE
  if classifyAhead(offline.startedAt, aEff) != UNEXPLAINED: return REUSE
  return AHEAD_UNEXPLAINED

AHEAD_UNEXPLAINED_BRANCH(reason):
  # 不新建 offline、不宣称 [a,C] 已覆盖、不回滚 C、不改报告
  telemetry.record('AHEAD_UNEXPLAINED', {confirmedFloor, reason})
  freezePersistence('SAVE_UNCERTAIN')     # 复用既有 FROZEN/recoverSave 路径，不新增错误码/协议
  return fail('SAVE_UNCERTAIN', 'AHEAD_UNEXPLAINED')

hideTask(notification):
  if persistence == FROZEN:                   return STORAGE_ERROR
  a = notification.sampledLogical
  C = state.cursorMs
  if state.offline != null:
      r = reuseOrClassify(offline, a, C)
      if r == REUSE:                          return OK      # no allowance, no report
      return AHEAD_UNEXPLAINED_BRANCH('offline-not-cover')
  if a == undefined:
      if not wallGateOk(notification.sampledWall): return CLOCK_ERROR
      start = max(C, notification.sampledWall)             # BE-009 恢复语义下界
      diag HIDE_SAMPLE_UNPROVEN
  else if a > C:
      advance = ONLINE runAdvance(a)                       # 只结算 [C,a)
      if not advance.ok:                      return advance
      start = state.cursorMs                               # == a
  else:
      start = C
      cls = classifyAhead(C, a)
      if cls == UNEXPLAINED:                  return AHEAD_UNEXPLAINED_BRANCH('cursor-ahead')
  if platformVisible == true:
      # SHOW 已执行；当前 HIDE 不应再拥有未来后台
      if a != undefined and a >= C and reportCovers(a, C): return OK   # 0ms / 已结清
      return AHEAD_UNEXPLAINED_BRANCH('visible-without-owner')
  session = openOffline(start)                             # BE-009 原函数
  commit(session) or FROZEN
  runState = BACKGROUND
```

```
showTask(notification):
  if state.offline == null and pendingClaim and not covered:
      # 防御：HIDE 任务未建档/异常；用同一 ensureOwnership 逻辑（含 AHEAD_UNEXPLAINED 分支）
      ensureOwnershipAsAbove()
  restoreForeground(...)                                  # BE-009 结算（使用 SHOW 采样 b）
```

**`AHEAD_UNEXPLAINED` 语义**：`[a,C]` 无法由已提交报告/离线事务或 `δ/e0` 解释，属于冻结规则无法归因的状态。设计选择**失败关闭**：不写新会话、不宣称覆盖、不改历史；通过既有 `SAVE_UNCERTAIN` 冻结进入 `recoverSave`。R5-B 必须同时上报诊断；若恢复仍无法解释，报告设计冲突，不得静默放行。

### 5.6 HIDE/SHOW 四个采样时刻

| 时刻 | 取值 | 用途 | 禁止 |
|---|---|---|---|
| HIDE 通知采样 `a` | `onHide` 同步映射 | ONLINE 推进上限、区间起点、责任判定 | 不得用出队时刻替代 |
| HIDE 出队采样 `(m_x,w_x)` | `hideTask` 执行时 | `openOffline` 参数合法性、诊断 | 不得作为 ONLINE 目标或 HIDE 时刻 |
| SHOW 通知采样 `b` | `onShow` 同步映射 | SHOW 结算目标/覆盖审计 | 不得用于 `hideTask` 跳过 |
| SHOW 出队采样 | `showTask` 执行时 | 恢复参数/诊断 | 不得回写 `b` |

**版本规则**：`showTask` 使用 `notification.version` 只做"我是否仍是最新 SHOW"的仲裁（防止陈旧 SHOW 覆盖新 HIDE）；**不得**用 `notification.version !== currentVersion` 跳过 `hideTask` 的建档职责。

---

## 6. 反重复与反遗漏核对

| 风险 | 防护 |
|---|---|
| 重复额度 | 同一 `offline` 会话存在时 `hideTask` 只复用；`openOffline` 只在 `offline === undefined` 时调用 |
| 重复报告 | 报告只在 `restoreForeground` 删除 `offline` 时生成一次；`REWARDED`/报告不可变 |
| 重复身份 | `sessionId = epoch:offline:nextObjectSeq`；失败的 commit 不推进 `state`，重试仍取同一 `nextObjectSeq`；`SAVE_UNCERTAIN` 由 `recoverSave` 扫描物理槽裁决，不盲目重开 |
| 时间空洞 | 会话 `startedAt` 恒等于当前确认 `C`；任何 `[C, a)` 缺口都会随会话覆盖 |
| 时间重叠 | 报告覆盖检查 + `offline` 存在复用；`showTask` 只结清自己版本之前的连续会话 |
| 收益遗漏 | `WORLD_ONLY` 完整推进到 `b`；超额度只按 BE-009 记 `lostMs`，不丢世界时间 |
| 收益追溯 | 不允许把已结清报告后的时间补算进旧报告；只新建会话 |

---

## 7. 结论

`R5-DESIGN-03` 设计闭环：**责任由物理 `offline` / 已提交报告覆盖 / 活跃 `PENDING` 三者判定，版本比较不再作为跳过依据**；0ms 仅在没有真实时间且游标已到位时才允许跳过；1ms/3s/65s 一律建档或复用；不新增额度规则、不强制每次 HIDE 出报告、不以 `WORLD_ONLY` 替代被跳过的区间。R5-B 需以 `ACC-LIFE-*`、`ACC-INTERVAL-*` 验证。
