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

对任意真实后台区间 `[a, b]`（`a = HIDE 采样逻辑`，`b = 下一次 SHOW 采样逻辑`）：

1. `persistence.status === 'FROZEN'` → `FROZEN_RECOVERY_REQUIRED`（不写盘；恢复时按 BE-009 `synthesize`）。
2. `state.offline !== undefined` 且 `offline.startedAt <= a` → `OWNED_BY_OFFLINE_SESSION`；**不新建、不重开额度**。
3. 已提交报告覆盖：存在 `reports[id]` 使 `startedAt <= a && b <= endedAt` → `COVERED_BY_REPORT`；合法跳过（区间已被真实结算）。
4. `state.offline === undefined` 且无报告覆盖 → `PENDING_HIDE_COMMIT`：必须由 `hideTask`（或防御性地由 `showTask`）建立**新的** `offline` 会话，`startedAt = 当前 C`，随后由下一次 SHOW 按 BE-009 结算。
5. 仅当 `b <= a`（真实持续时间为 0）且不存在未覆盖的 `[C0, a)` 时间 → 允许 `NO_TIME_SKIP`。

> `a` 是 **`onHide` 通知瞬间固定的逻辑采样**（§5.1），不是出队时的 `sampleClock()`；`[C,a)` 的 ONLINE 推进上限就是 `a`，`a` 之后一律后台。若通知时 `a` 不可证明，不得伪造；责任保持 `PENDING`/由恢复期的 `synthesize` 从持久化游标处理（§5.2）。

**关键否定规则**：

- `notification.version` 与 `currentVersion` 不同**不是**跳过条件；版本只用于防止陈旧 `SHOW` 覆盖新 `HIDE`，不用于否定真实时间区间。
- 队列里"曾经存在 `hideTask`"**不是**结算证据；证据只能是物理 `offline`、已提交报告覆盖，或仍活跃的 `PENDING` 责任。
- `WORLD_ONLY` 不是被跳过后台区间的通用替代；它只属于某个已存在的 `offline` 会话在 `deadline` 之后的世界追赶。

---

## 3. 主矩阵：真实区间与责任归属

> 约定：`Δ = b - a`；`C0` 为 HIDE 时的已确认游标；`allowance` 按 BE-009 `openOffline` 计算（等级额度 + 扩展，封顶 `offline.maxMs`）。

| # | 场景 | 通知时序 | 真实区间 | 责任归属 | 归入原会话？ | 新会话？ | 允许跳过？ | 推进依据（OFFLINE / WORLD_ONLY / 前台） | 额度与收益 | 防重 / 防漏 |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 正常前台 HIDE | HIDE 时无 offline | `[C0, b]`，`Δ>0` | `hideTask` 建档 | 否 | **是** | 否 | 会话内 `OFFLINE` 至 `deadline`，其后 `WORLD_ONLY` 至 `b` | `openOffline` 原规则；报告在 SHOW 结清时生成一次 | 物理 `offline` 存在即复用；`checkpoint` 单调 |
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

## 4. 0 / 1ms / 3s / 65s 的合法合并与跳过判定表

| Δ | 是否可跳过 | 合法条件 | 责任动作 |
|---|---|---|---|
| 0ms | 是 | `b <= a` **且** `C >= a`（长任务已把业务推进到通知时刻）**且**无未覆盖的 `[C0, a)` | 不建档、不报告 |
| 0ms（`C < a`） | 否 | — | 必须建档（否则 `[C, a)` 未来会被当作前台推进而错算） |
| 1ms | 否 | 只能合并进已有会话（若 `offline.startedAt <= a`） | 建档或复用 |
| 3s | 否 | 同上 | 建档或复用 |
| 65s | 否 | 同上 | 建档；`OFFLINE`+`WORLD_ONLY`，超额度 `lostMs` |

> 说明：`Δ=1ms/3s/65s` 的"可合并"仅指并入**已存在且覆盖该区间**的会话，不指并入一份已经提交的报告。已提交报告无法被追加（BE-009 报告不可变），因此报告后的区间必须新会话。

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

**ONLINE 推进上限**：仅当 `a` 可证明且 `a > C` 时，执行 `runAdvance(a)`，把 `[C,a)` 作为前台在线结算；之后一律从 `max(C,a)` 开后台会话。`a` 不可证明（UNPROVEN）→ 不做 ONLINE 推进，直接从 `C` 开会话并记录 `HIDE_SAMPLE_UNPROVEN`（等价 BE-009 `synthesize` 的保守语义）。这样真实 65s 后台驻留（`a` 之后）不会被误算为前台。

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

### 5.5 算法

```
hideTask(notification):
  if persistence == FROZEN: return STORAGE_ERROR
  if state.offline != null:                       # HIDE1/HIDE2 连续后台
      return OK (reuse; no allowance, no report)
  a = notification.sampledLogical
  if a != undefined and a > C:
      advance = ONLINE runAdvance(a)              # 只结算 [C,a)
      if not advance.ok: return advance           # 责任保持 PENDING/FROZEN
  start = (a != undefined ? max(C,a) : C)         # a 不可证明时从 C 起（诊断）
  if coveredByReportOrSession(start, b): return OK
  if b <= start and no uncovered: return OK       # 真实 0ms
  session = openOffline(start)                    # BE-009 原函数
  commit(session) or FROZEN
  runState = BACKGROUND
```

```
showTask(notification):
  if state.offline == null and pendingClaim and not covered:
      ensureOwnershipAsAbove()                    # 不依赖队列历史
  restoreForeground(...)                          # BE-009 结算
```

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
