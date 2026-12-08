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

## 2. 三阶段责任交接与 `PENDING_HIDE_COMMIT` 生命周期（F07-R2 统一）

### 2.1 三个阶段

1. **通知同步（`onHide`）**：
   - `platformVisible=false`、`version++`、`adTime.hide(...)`；
   - 固定 `a`（PF 时 `L(m)`；否则 `undefined`）与 `sampledWall`；
   - **立即创建 `pendingClaim`**（含 `version/a/explainAhead`），责任从此刻起存在；
   - 入队真实 `hideTask`。通知阶段不做任何"是否跳过"判断，也不替换为空操作。
2. **`hideTask` 出队**：
   - 只依据"已发生的通知"（`latestShow` 是否已到达/已由 `showTask` 完成）+ 物理状态 + `pendingClaim` 判定；
   - **不得假设排在后面的 `showTask` 已完成责任接管**；若 `showTask` 尚未完成，`hideTask` 必须先保证责任不会消失；
   - 需要 `b` 时只能取**已到达 SHOW 通知**的 `b`，不得等待未来采样。
3. **`showTask` 出队**：
   - 若仍存在未消费的 `pendingClaim`，先用本次 SHOW 的 `b` 执行同一 `ensureOwnership`；
   - 再 `restoreForeground`（BE-009 结算）；
   - 完成后记录 `lastCompletedShowVersion`，清除对应 claim。

### 2.2 `PENDING_HIDE_COMMIT` 生命周期

| 时机 | 动作 |
|---|---|
| 创建 | `onHide` 同步创建，责任立即生效 |
| 保留 | `hideTask` 未执行、`CLOCK_ERROR` 无写盘、或 `SAVE_*` 失败（转 `FROZEN_RECOVERY_REQUIRED`） |
| 消费 | `hideTask`/`showTask` 成功建立 `offline`（转 `OWNED`）、证明真实零时间、或证明报告/会话覆盖（转 `COVERED`） |
| 清除 | 消费完成；删除/新世代；`AHEAD_UNEXPLAINED` 转冻结责任 |
| 禁止 | 仅因队列里曾有 `hideTask`、或 `version` 变化就清除 |

### 2.3 唯一执行规则

`hideTask` 出队时按以下顺序（**`a==C` 本身不是零时间证据**）：

1. `persistence === 'FROZEN'` → `FROZEN_RECOVERY_REQUIRED`（claim 转冻结责任）。
2. `state.offline !== undefined` → `reuseOrClassify(offline, a, C)`：
   - `offline.startedAt <= a`（`a` 不可证明时 `<= C`）→ `OWNED`；
   - `offline.startedAt > a`：`[a,offline.startedAt)` 必须由**来源链**（§5.2）或报告覆盖解释；可解释 → `OWNED`；否则 `AHEAD_UNEXPLAINED`。
3. 计算 `start`：
   - `a` 可证明且 `a > C` → `runAdvance(a)`（只结算 `[C,a)` 前台），`start = a`；
   - `a` 可证明且 `a <= C`：
     - `C > a` 必须 `explainAhead(a,C)`（来源链/报告）；数值 `δ` 匹配但无来源 → `AHEAD_UNEXPLAINED`；
     - `start = C`；
   - `a` 不可证明：**唯一规则** = 若 BE-009 wall 门禁通过（`H - sampledWall <= tol`），`start = max(C, sampledWall)`，标记 `HIDE_SAMPLE_UNPROVEN`，**不做 ONLINE 推进**；门禁失败 → `CLOCK_ERROR`（claim 保留）。**不得**再把 `a undefined` 送 `classifyAhead`。
4. 判定是否需要建档（**真实时间与业务坐标分离**）：
   - `showTask` **尚未完成**（`lastCompletedShowVersion < latestShow.version`）：`hideTask` 必须保证责任：
     - **真实零区间**：仅当 `a` 可证明、`b` 可证明且 `b <= a` → `NO_TIME_SKIP`；
     - `b` 可证明且 `start > b`：`[a,b]` 无法从 `start` 结算，必须 `realCovered(a,b)`（已提交报告/已结会话）→ `COVERED`；否则 `AHEAD_UNEXPLAINED`（`explainAhead` 只解释坐标，**不能**代替覆盖）；
     - `a` 可证明且 `start > a`（`C>a`）：`[a,start)` 必须 `realCovered(a,start)`；否则 `AHEAD_UNEXPLAINED`；
     - `a` 不可证明：不得判零；`b` 可证明且 `start > b` → `AHEAD_UNEXPLAINED`；否则 **必须 `openOffline(start)`**；
     - 其余（`b>a` 且 `start<=b`，或 `b` 不可证明）→ **必须 `openOffline(start)`**；`showTask` 随后结算 `[start,b]`。
   - `showTask` **已完成**且无 `offline`：
     - `a` 可证明、`b` 可证明且 `b <= a` → `NO_TIME_SKIP`；
     - `a` 可证明、`b` 可证明且 `realCovered(a,b)` → `COVERED`；
     - 否则 → `AHEAD_UNEXPLAINED`（本应由 `showTask` 拥有，出现即不一致）。
   - 无 SHOW 通知（仍在后台）：**必须建档**（无法证明未来零时间）。

> **零时间定义（唯一）**：真实零区间 = `a` 与 `b` 均可证明且 `b <= a`。`start` 是业务会话起点，**不是**真实区间终点；`b<=start` 不能证明零时间（尤其 `C>a` 时 `start=C>a`）。`explainAhead` 只解释业务坐标偏移，**不**证明真实后台区间已结算；`b>a` 必须有已提交报告/已结会话覆盖 `[a,b]`。`a==C` 同样不是零证据；1ms/3s/65s 一律不得跳过。

**`realCovered(x,y)`**：仅指已提交报告 `R.startedAt<=x && R.endedAt>=y`，或已存在且其结算链覆盖 `[x,y]` 的 `offline` 会话（打开中的会话以其 `startedAt<=x` 且 SHOW 将结算到 `y` 为条件）。**`advanceLedger`/`basisLedger` 不是 `realCovered`。**

**关键否定规则**：

- `notification.version` 差异不是跳过条件；版本只用于 `showTask` 的"最新 SHOW"仲裁与 `lastCompletedShowVersion` 判定。
- 队列历史不是结算证据；证据是物理 `offline`、已提交报告覆盖、已到达 SHOW 样本 `b` 证明的真实零区间、或活跃 `PENDING`。
- `WORLD_ONLY` 只属于已存在 `offline` 会话的世界追赶，不是通用替代。

---

## 3. 主矩阵：真实区间与责任归属

> 约定：`Δ = b - a`；`C0` 为 HIDE 时的已确认游标；`allowance` 按 BE-009 `openOffline` 计算（等级额度 + 扩展，封顶 `offline.maxMs`）。

| # | 场景 | 通知时序 | 真实区间 | 责任归属 | 归入原会话？ | 新会话？ | 允许跳过？ | 推进依据（OFFLINE / WORLD_ONLY / 前台） | 额度与收益 | 防重 / 防漏 |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 正常前台 HIDE | HIDE 时无 offline | `[C0, b]`，`Δ>0` | `hideTask` 建档 | 否 | **是** | 否 | 会话内 `OFFLINE` 至 `deadline`，其后 `WORLD_ONLY` 至 `b` | `openOffline` 原规则；报告在 SHOW 结清时生成一次 | `offline` 存在且 `startedAt<=a` 才复用；`checkpoint` 单调 |
| 2 | HIDE/SHOW 同队列等待，Δ=0 | HIDE 先入队，SHOW 紧随，`a`、`b` 均可证明且 `b<=a` | `[a,b]`（零） | `NO_TIME_SKIP` / `COVERED` | — | 否 | **仅真实零或覆盖允许** | 无（无时间） | 无报告、无收益 | 以 `b<=a` 或 `realCovered(a,b)` 确认；`b<=start`/`a==C` 不足 |
| 3 | 同队列等待，Δ=1ms | 同上 | `[a, a+1]` | 必须建档/复用 | 否 | **是**（若无覆盖） | 否 | `OFFLINE`（1ms 在额度内） | 会话结算；报告可为 0 收益但 `startedAt/endedAt` 精确 | 1ms 不得被"版本已过期"吞掉 |
| 4 | 同队列等待，Δ=3s | 同上 | `[a, a+3000]` | 必须建档/复用 | 否 | **是** | 否 | `OFFLINE` | 3s 收益按 BE-009 | 同上 |
| 5 | 同队列等待，Δ=65s | 同上 | `[a, a+65000]` | 必须建档/复用 | 否 | **是** | 否 | `OFFLINE` 至 `deadline`，剩余 `WORLD_ONLY`；超 `deadline` 计 `lostMs` | 收益按额度；世界推进完整 | 不把 65s 丢弃；`lostMs` 不产生收益但不丢世界时间 |
| 6 | 已有 offline 会话 | 第二次 HIDE 落在同一后台 | `[a, b]` 落入 `[offline.startedAt, …]` | `OWNED_BY_OFFLINE_SESSION` | **是** | 否 | 允许复用（非跳过结算） | 原会话继续 | 不追加额度；SHOW 时只出一份报告 | 绝不重复 `openOffline`/重复 seq |
| 7 | 原 offline 已结清（报告已提交） | 报告提交后再次 HIDE | `[endedAt, b]` | 新责任 | 否 | **是** | 否（`Δ>0`） | `OFFLINE` → `WORLD_ONLY` | 新额度（BE-009 每次会话独立）；新报告 | 报告 `#1` 与新会话零重叠；`startedAt = C = endedAt` |
| 8 | 新后台责任尚未物理建档 | `hideTask` 已入队但未执行 / 写盘失败 | `[a, b]` | `PENDING_HIDE_COMMIT` | 否 | 待建 | 仅 §2.3 的零/覆盖 | 建档后同 #1 | 同上 | 活跃 `PENDING` 未被队列丢弃；失败冻结后由 `recoverSave` 接管 |
| 9 | 最终报告提交期间短区间（0–1ms） | HIDE 在 `commitCandidate(final)` 内，SHOW 紧随 | `[endedAt, endedAt+1]` | 新责任（报告已提交） | 否 | **是**（Δ=1ms）；Δ=0 需 `b<=a`/覆盖 | Δ=0 仅真实零或 `realCovered`；Δ=1ms 不允许 | `OFFLINE`（1ms） | 报告 `#2` | 报告 `#1` 已落盘不回滚 |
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
| 2 | `C = a` | 游标对齐；**不等于 b==a** | 仅 `b<=a` 为零；`b>a` 时若 `start<=b` 建档，`start>b` 需 `realCovered(a,b)` 否则 `AHEAD` | OWNED / 零 / 冻结 |
| 3 | `C > a` 且可解释 | `explainAhead` 来源链/报告/投影（**只解释坐标**） | 不作为零证据；`start=C`；`b<=a` 才零；`b>a` 且 `start>b` 需 `realCovered(a,b)` | OWNED / 冻结 |
| 4 | `C > a` 且不可解释 | `explainAhead=UNEXPLAINED` | `AHEAD_UNEXPLAINED_BRANCH`：不建档、不改 `C`、冻结 `SAVE_UNCERTAIN` → `recoverSave` | 失败关闭；诊断上报 |
| 5 | 已有 `offline` 且覆盖 `a` | `offline.startedAt <= a` | 复用；不改额度 | OWNED（原会话） |
| 6 | 已有 `offline` 但不覆盖 `a` | `offline.startedAt > a` | 需 `explainAhead` **且** `realCovered(a,startedAt)`；否则 `AHEAD_UNEXPLAINED` | OWNED / 失败关闭 |
| 7 | 报告覆盖 `[a,b]` | `R.startedAt<=a && R.endedAt>=b` | 零/覆盖判定：`b<=a` 零；`realCovered(a,b)` 覆盖；否则按 `start` 建档或冻结 | COVERED / OWNED / 冻结 |
| 8 | `HIDE→SHOW→HIDE` | 见 §5.3 | bg1 复用/结清；bg2 按 SHOW1 完成度 | 一份或两份报告，按阶段 |
| 9 | SHOW 未完成最终报告时再 HIDE | 仍属 bg1 | 复用原 `offline`；HIDE2 不新建 | 一份合并报告（BE-009） |
| 10 | SHOW 已提交报告但未发布 RUNNING 时再 HIDE | 报告已闭、bg2 新起 | 从 `max(R_end,a)` 建档 | 报告 #2 |
| 11 | 已发布 RUNNING 后 HIDE | 真正前台 | ONLINE 至 `a`，再建档 | 报告 #2 |
| 12 | `Δ=0 / 1ms / 3s / 65s` | 零仅 `b<=a`；`b>a` 必须 `realCovered` 或 `start<=b` 建档；`a==C`/`b<=start` 不足 | `openOffline(start)`；会话内 `OFFLINE`→`WORLD_ONLY` | 真零可零报告；其余一份报告 |

---

## 4. 0 / 1ms / 3s / 65s 的合法合并与跳过判定表

| Δ | 是否可跳过 | 合法条件 | 责任动作 |
|---|---|---|---|
| 0ms | 是 | **真实零区间：`a`、`b` 均可证明且 `b <= a`**；或 `b>a` 但 `realCovered(a,b)` | 不建档、不报告 |
| 0ms（`a==C` 或 `b<=start` 但 `b>a`） | 否 | 业务坐标对齐/超前不等于真实零时间 | **必须建档**；`start>b` 且无 `realCovered` → `AHEAD_UNEXPLAINED` |
| 1ms | 否 | 只能合并进已有会话（`offline.startedAt <= a` 或 `realCovered`） | 建档或复用 |
| 3s | 否 | 同上 | 建档或复用 |
| 65s | 否 | 同上 | 建档；`OFFLINE`+`WORLD_ONLY`，超额度 `lostMs` |

> **`b` 是 SHOW 通知逻辑，不是业务游标 `C`**。`b>a` 即真实后台 >0；`start>C` 的偏移由 `explainAhead` 解释，但**不能**替代 `realCovered`。`hideTask` 不知道未来 `b` 时必须先建档。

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

### 5.2 `C` 与 `a` 的关系与 `C>a` 的来源证明（P1-02/P1-03）

| 关系 | 业务含义 | 动作 |
|---|---|---|
| `C < a` | HIDE 采样时业务游标仍落后（IO/未落盘） | `runAdvance(a)` 结算 `[C,a)` 前台；会话 `startedAt = a` |
| `C = a` | 通知时刻游标对齐 | 直接开会话 `startedAt = C`（除非真实零 `b<=a` 或 `realCovered(a,b)`；**不推出 `b==a`**） |
| `C > a` | 业务坐标超前于 HIDE 逻辑采样 | 必须 `explainAhead(a,C)` 成功才可从 `C` 建档；否则 `AHEAD_UNEXPLAINED` |

**`a` 不可证明的单一规则**：不做 `classifyAhead`；仅当 BE-009 wall 门禁通过（`H - sampledWall <= tol`）时 `start=max(C,sampledWall)` 并标记 `HIDE_SAMPLE_UNPROVEN`；门禁失败 → `CLOCK_ERROR`，claim 保留。**不得伪造 `a`，不得用不可信时间做 ONLINE 推进。**

**`explainAhead(a,C)` 来源链**（数值匹配本身**不是**证明）：

内部维护 `advanceLedger`（内存环形，不持久化、不改契约）：每次推进 `C` 记录
`{seq, from, to, mode, evidenceId}`，`mode ∈ {OFFLINE_REPORT, WORLD_ONLY, AD_MAPPING, ADOPT, CREATE, ONLINE}`。

`explainAhead(a,C)` 仅在以下情况返回 `EXPLAINED`：

1. **已提交推进链**：存在连续条目覆盖 `(a,C]`，且每条 `mode` 属于 `{OFFLINE_REPORT, WORLD_ONLY, AD_MAPPING, ADOPT}`，或 `ONLINE` 的 `to == L(m)` 且不产生 `C>L`；返回证据 id 列表。
2. **已提交报告覆盖**：存在 `R` 满足 `R.startedAt <= a && R.endedAt >= C`（报告可持久化，跨重启仍可用）。
3. **合法基座投影来源**：`basisLedger` 记录 `{generation,parent,source,oldL@mono,newL}`；若一次合法 `project`/`adBasis`/精确 `C==w` 把 `L` 从 `≥C` 合法降低到当前 `L`，且该投影之后没有未记录的 `C` 推进，则 `C>a` 由该投影来源解释；返回 `EXPLAINED_PROJECTION(gen,source)`。
4. 数值 `δ = C - L(m_hide) ≤ 2·tol - e0` 只是**必要条件**：若没有 1/2/3 的来源，即使数值成立也返回 `UNEXPLAINED`。

不允许的来源：

- 仅有 `δ/e0` 关系、无 `advanceLedger`/报告/`basisLedger` 投影证据；
- 合法 `project`/`adBasis` 只改变 `L`：只有 `basisLedger` 明确记录"该投影把 `L` 从 `≥C` 降至当前 `L` 且其后无 `C` 推进"时才能解释 `C>a`；它**不能**解释实际 `C` 的推进；
- 进程重启后 `advanceLedger`/`basisLedger` 丢失：只有报告覆盖 2 可继续解释；否则 `AHEAD_UNEXPLAINED`（失败关闭）。

**反例（必须冻结）**：`C=65000, a=2000, L=2000, 2·tol-e0=3000`——数值关系成立，但 `advanceLedger` 无 63000ms 的合法推进、无报告覆盖 → `UNEXPLAINED`；不得因 `C-L≤2·tol-e0` 而复用。

**反例（本轮 P1-01）**：`a=2000, C=65000, explainAhead=EXPLAINED_PROJECTION, b=3000`。`b>a` 表示真实后台 1000ms；`start=65000>b`，不能从 `start` 结算 `[a,b]`；`explainAhead` 只解释坐标，不能替代 `realCovered(a,b)`。若没有已提交报告/会话覆盖 → **`AHEAD_UNEXPLAINED`**，绝不能因 `b<=start`（3000<=65000）判零。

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

### 5.5 算法（三阶段交接 + 来源证明 + AHEAD_UNEXPLAINED）

```
explainAhead(a, C):
  if a == undefined or C <= a: return NOT_AHEAD
  if exists report R: R.startedAt <= a and R.endedAt >= C:
      return EXPLAINED_REPORT([R.id])
  chain = walk advanceLedger backwards from to=C to from<=a
          with contiguous entries and mode in
          {OFFLINE_REPORT, WORLD_ONLY, AD_MAPPING, ADOPT, ONLINE(only to==L)}
  if chain found: return EXPLAINED_CHAIN(evidenceIds)
  proj = last legal basisLedger entry lowering L from >=C to current L
         with no later unrecorded C advance
  if proj found: return EXPLAINED_PROJECTION(proj.generation, proj.source)
  return UNEXPLAINED        # δ/e0 numeric match alone is NOT accepted

reuseOrClassify(offline, a, C):
  aEff = (a != undefined ? a : C)
  if offline.startedAt <= aEff: return REUSE          # 会话已从更早处拥有
  if explainAhead(aEff, offline.startedAt) != UNEXPLAINED
     and realCovered(aEff, offline.startedAt): return REUSE
  return AHEAD_UNEXPLAINED    # 坐标解释 ≠ 真实覆盖

ensureOwnership(claim, b, showDone):
  # 返回 OWNED / SKIPPED_ZERO / COVERED / AHEAD / CLOCK_ERROR
  C = state.cursorMs; a = claim.a
  if state.offline != null:
      if reuseOrClassify(offline, a, C) == REUSE: return OWNED
      return AHEAD
  if a == undefined:
      if not wallGateOk(claim.sampledWall): return CLOCK_ERROR   # claim 保留
      start = max(C, claim.sampledWall); aProven = false; diag HIDE_SAMPLE_UNPROVEN
  else if a > C:
      adv = ONLINE runAdvance(a); if not adv.ok: return adv      # claim 保留
      start = a; aProven = true
  else:
      if C > a and explainAhead(a, C) == UNEXPLAINED: return AHEAD
      start = C; aProven = true

  zero = aProven and b != undefined and b <= a        # 真实零区间只看 [a,b]
  if zero: return SKIPPED_ZERO

  if showDone:
      if aProven and b != undefined and realCovered(a, b): return COVERED
      return AHEAD
  if b != undefined and start > b:
      if aProven and realCovered(a, b): return COVERED
      return AHEAD                    # [a,b] 在 start 之前，无法从 C 结算
  if aProven and start > a and not realCovered(a, start):
      return AHEAD                    # [a,start) 无真实覆盖
  session = openOffline(start); commit(session) or FROZEN
  return OWNED

hideTask(claim, latestShow, lastCompletedShowVersion):
  if persistence == FROZEN: claim -> FROZEN_RECOVERY_REQUIRED; return STORAGE_ERROR
  showDone = latestShow != null and lastCompletedShowVersion >= latestShow.version
  b = (latestShow != null and latestShow.version > claim.version) ? latestShow.b : undefined
  r = ensureOwnership(claim, b, showDone)
  if r == AHEAD: return AHEAD_UNEXPLAINED_BRANCH(claim)
  if r == CLOCK_ERROR: return r              # claim 保留
  claim.consume(r)                           # OWNED/SKIPPED_ZERO/COVERED
  return OK

showTask(show):
  for claim in pendingClaims with claim.version < show.version:
      r = ensureOwnership(claim, show.b, true)   # 在 restore 前接管
      if r == AHEAD: return AHEAD_UNEXPLAINED_BRANCH(claim)
      if r == CLOCK_ERROR: return r              # 留给下一次 SHOW
      claim.consume(r)
  restoreForeground(...)                         # BE-009 结算
  lastCompletedShowVersion = show.version
```

**关键差别（相对上一轮）**：

- **真实零区间 = `b <= a`**（不是 `b<=start`）；`start` 是业务会话起点，`C>a` 时可能远大于 `a`。
- `b>a` 必须 `realCovered(a,b)` 或 `start<=b` 时由新会话覆盖 `[start,b]`，且 `[a,start)` 有真实覆盖；`explainAhead` 只解释坐标，不能代替覆盖。
- `a==C` **不**产生 `SKIPPED_ZERO`。
- `hideTask` 发现 `showTask` 尚未完成时，**必须**先拥有责任；`showTask` 随后结算。
- `a undefined` 只有 wall-fallback 一条路径，不再进入 `explainAhead`；不得判零。

**`AHEAD_UNEXPLAINED` 终态（P2-01）**：

```
AHEAD_UNEXPLAINED_BRANCH(claim):
  diagnostic = { reason, a: claim.a, C, confirmedRevision, ledgerTail }
  telemetry.record('AHEAD_UNEXPLAINED', diagnostic)
  responsibility = AHEAD_UNEXPLAINED            # 进程内保留
  freezePersistence('SAVE_UNCERTAIN')           # 仅失败关闭，不新增错误码/协议
  PENDING claim 保持未清除；responsibility 转 AHEAD_UNEXPLAINED（pending=true，不清除诊断）

recoverTask():
  repoResult = save.recover(...)                # 物理层可能成功
  if responsibility == AHEAD_UNEXPLAINED:
      # 在 adoptLoaded/restoreForeground 之前拦截
      persistence 保持 FROZEN('SAVE_UNCERTAIN'); runState = ERROR
      return { outcome: 'FAILED', reason: 'PENDING_RECOVERY_REQUIRED' }
      # 不开放业务、不新建会话、不宣称覆盖；保留 diagnostic 与 PENDING 责任
      # 只有设计方数据修复/版本升级，或进程重启（内存诊断丢失，见剩余风险）才解除
```

> **说明**：`SAVE_UNCERTAIN` 只是失败关闭的恢复入口，不能把"物理槽读取成功"等同于"AHEAD 偏移已解释"。R5-B 必须把该诊断上报；若重启后诊断丢失，属于已知内存态限制，需在设计冻结时确认是否接受。

### 5.6 HIDE/SHOW 四个采样时刻

| 时刻 | 取值 | 用途 | 禁止 |
|---|---|---|---|
| HIDE 通知采样 `a` | `onHide` 同步映射 | ONLINE 推进上限、区间起点、责任判定 | 不得用出队时刻替代 |
| HIDE 出队采样 `(m_x,w_x)` | `hideTask` 执行时 | `openOffline` 参数合法性、诊断 | 不得作为 ONLINE 目标或 HIDE 时刻 |
| SHOW 通知采样 `b` | `onShow` 同步映射 | SHOW 结算目标/覆盖审计 | 不得用于 `hideTask` 跳过 |
| SHOW 出队采样 | `showTask` 执行时 | 恢复参数/诊断 | 不得回写 `b` |

**版本规则**：`showTask` 使用 `notification.version` 只做"我是否仍是最新 SHOW"的仲裁（防止陈旧 SHOW 覆盖新 HIDE）；**不得**用 `notification.version !== currentVersion` 跳过 `hideTask` 的建档职责。

### 5.7 冷启动裁决（AHEAD_UNEXPLAINED 进程重启，P2-01）

**确定规则**（不修改三槽协议/公共契约）：

1. 冷启动**不假设**此前 AHEAD 偏移已解释；`AHEAD_UNEXPLAINED`、`advanceLedger`/`basisLedger`、PENDING 均为内存态，重启后不可重建。
2. 只按持久化证据恢复：
   - `state.offline` 存在 → 按 BE-009 结算；
   - 无 `offline` 且 `wall>cursor` → 正式端口 `synthesize`（BE-009 原语义）；
   - 活动广告请求 → R4 冷启动终态（无内存 session 的 `SHOWING` → `AD_ABANDONED`；已持久化 `COMPLETED` → `concludeAdsOnRecovery` 按固定前态确定性重放）；不因重启发放未证明奖励。
3. 冷启动必须记录 `COLD_START_DIAGNOSTIC`（`revision`、`cursor`、`highWater`、`activeAd`、`offline`），供平台/负责人关联；**不声称**旧偏移已解释。
4. **明确限制**：失败关闭保证仅在**进程生命周期内**成立。冻结期间不写新状态，因此重启从最后一次一致存档恢复；被冻结的后台区间可能被 BE-009 `synthesize` 计入离线收益，或在 `wall<=cursor` 时不被补算；不会追溯广告奖励，不会重复报告。
5. 影响与接受：在不新增持久化标记的前提下无法跨重启保留诊断；若项目负责人要求跨重启失败关闭，必须正式修改存档协议（本阶段禁止）。当前设计将该限制显式交给冻结裁决，不标记为 PASS。

### 5.8 wall fallback 的前向跳变边界（P2-02）

仅当 `a` 不可证明且 `H - sampledWall <= tol`（BE-009 原门禁）时使用 `start=max(C,sampledWall)`。**不新增容差、不扩大 `clockToleranceMs`、不新增业务时钟规则。**

| 墙钟情形 | BE-009 判定 | 本设计行为 |
|---|---|---|
| 回拨 `sampledWall < H - tol` | `CLOCK_ERROR` | 不 fallback、不写盘；claim 保留 |
| 正常向前 `sampledWall >= H - tol` | 通过 | `start=max(C,sampledWall)`；不做 ONLINE |
| 大幅向前跳变 | BE-009 未禁止（highWater 保护只针对回拨） | 仍按同一规则取 `start`；若 `b` 可证明且 `start>b` → `AHEAD_UNEXPLAINED`（不伪造区间）；若 `b` 不可证明 → 建档，后续 SHOW 按 BE-009 `min(wall,deadline)` 结算；不新增上限/拒绝规则 |

> 前向跳变不会被"拒绝"或"截断"；唯一安全阀是真实零/覆盖判定：`start>b` 且无 `realCovered` 时失败关闭。离线收益仍完全由 BE-009 公式裁决。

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
