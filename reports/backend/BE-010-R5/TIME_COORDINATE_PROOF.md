# BE-010-R5-A2 · 持续时间坐标一致性证明（R5-DESIGN-01）

- **阶段状态**：`BE-010_R5_A_DESIGN_READY_FOR_REVIEW`（设计已收口，**非 FROZEN**）
- **固定 R4 基线**：`1f45ee0294db8131a9160644ef4409f6498b8119`
- **适用方案**：统一逻辑时间协调器（方案 B），不改契约、三槽协议、冻结数值

---

## 1. 符号与基础定义

| 符号 | 定义 |
|---|---|
| `PF` | `PROVEN_FOREGROUND`：存在唯一可验证前台基座 `A = { logical:L0, mono:m0, wall:w0 }` |
| `L(m)` | 前台逻辑坐标：`L(m) = L0 + (m - m0)`，要求 `m ≥ m0` |
| `C` | 已确认业务游标 `state.cursorMs`（不可倒退） |
| `m_b / m_r` | 创建广告 / 接收回调时的单调采样 |
| `tol` | 冻结配置 `clockToleranceMs`（不放宽） |
| `H` | 持久化 `state.clock.highWaterMs`（BE-009 冻结字段） |
| `T(m)` | 业务推进目标：`T(m) = max(L(m), C)` |

**A1 结论修正**：`T(m)` 与广告映射 `L(m)` 不是无条件恒等。A1 曾以 `createdAt = C = T(m) = L(m)` 给出恒等证明，该等式仅在 `C ≤ L(m)` 时成立。本轮明确区分**业务推进坐标（取 max）**与**广告时间坐标（严格取 L）**，并对 `C > L(m)` 定义合法状态。

---

## 2. PROVEN_FOREGROUND 的持续不变量（非仅 resume 时刻）

**PF-1（样本可采纳）**：`m, w` 为非负安全整数；`H - w ≤ tol`（BE-009 原校验，不放宽）；`|(m - m0) - (w - w0)| ≤ tol`。

**PF-2（单调有效）**：`m ≥ m0`；出现 `m < m0` 时 PF 立即失效（不是"容忍"，而是降级，见 §5）。

**PF-3（游标不倒退）**：任何提交满足 `C_after ≥ C_before`（`save-validation.ts:511`）。

**PF-4（游标超前受 highWater 约束）**：`C ≤ H`（`save-validation.ts:111`）；而采纳样本满足 `H ≤ w + tol`，且基座建立时 `L0` 与 `w0` 处于同一墙钟纪元，PF-1 给出 `L(m) ≥ w - tol`。因此：

```
C - L(m) ≤ H - (w - tol) ≤ (w + tol) - (w - tol) = 2·tol
```

即：**在 PF 可采纳的持续区间内，业务游标最多超前逻辑直线 `2·tol`，不可能出现 3s/65s 级超前**。超过该界的唯一原因只能是 PF 已不可采纳（单调重置/墙钟异常），此时必须降级为 `UNPROVEN_CURSOR_ONLY`，不得继续当作 PF 使用。

**PF-5（广告三元组同线）**：任何被创建并被接受回调的广告，`createdAt = L(m_b)`、`expiresAt = createdAt + requestTimeoutMs`、`completedAt = L(m_r)`，且满足 `createdAt ≤ C`（`save-validation.ts:159`）。三者由同一条 `L` 决定，`completedAt - createdAt = m_r - m_b` 严格成立。

---

## 3. 八类路径的逐项分析

| # | 路径 | `C` 与 `L` 的关系 | 合法动作 | 是否维持同一广告坐标 |
|---|---|---|---|---|
| 1 | **普通在线推进**（`sampleClock`→`runAdvance`） | `C ≤ L(m)`（上一次提交后 `C` 落后于直线） | `T(m)=L(m)`；提交后 `C=L(m)`；`createdAt=L(m_b)=C` | 是；`T=mapped` 恒等 |
| 2 | **广告接收后的 `advanceConfirmedTo(L(m_r))`** | 前台且无 offline 才执行（`application.ts:1022`）；`m_r ≤ m_now ⇒ L(m_r) ≤ L(m_now)` | `C ← max(C, L(m_r))`，仍满足 `C ≤ L(m_now)` | 是；`completedAt=L(m_r)` 落在 `[createdAt, expiresAt]` |
| 3 | **后台映射导致已确认游标超前** | `advanceConfirmedTo` 在 `offline≠undefined` 或 `!foreground` 时直接返回（L1022）；后台回调只登记 `pendingAdReceipt`，不改 `C` | 后台不推进 `C`；SHOW 时先按 BE-009 结算离线/世界，再在 `!offline` 分支结论回调 | 后台映射不直接改写业务坐标；恢复后按 §3.1 的 `AHEAD_GAP` 规则 |
| 4 | **同进程恢复收养（`adoptLoaded`）** | 同身份保留 `adTime`；若 `m < A.mono` 则 PF 失效；否则 `C - L(m) ≤ 2·tol` | 同身份**不重置**基座（修复 `R5-AUDIT-03`）；PF 不可采纳则降级 `UNPROVEN` | 是；旧 `anchors[]` 世代不回写 |
| 5 | **`WORLD_ONLY` 推进** | `worldTarget=max(C, worldAtSample)`；仅当 `worldTarget==worldAtSample` 且墙钟一致时建立 `adBasis`（L1480） | `adBasis` 合法 ⇒ 新 PF 于 `(worldAtSample, finishedMono)`；`adBasis=null`（`C>worldAtSample`）⇒ 从 `suspended` 投影，得到 `L_now`，与 `C` 的差按 §3.1 处理 | 是；`WORLD_ONLY` 只推进世界，不夹取广告时间 |
| 6 | **允许的墙钟偏差** | `|(m-m0)-(w-w0)| ≤ tol`，`H-w ≤ tol` | 仅在该界内维持 PF；越界即 `CLOCK_ERROR`/`UNPROVEN`，不放大容差 | 是 |
| 7 | **单调时钟异常（`m < A.mono`）** | PF 直接失效（`invalidateForeground`，L265） | 关闭旧世代、清 `suspended`、降级 `UNPROVEN_CURSOR_ONLY`；业务用 `worldFallback` 相对推进；广告诚实 `AD_TIME_UNVERIFIED` | 不再产生 `completedAt`，不产生虚假坐标 |
| 8 | **数值边界** | `L/T` 必须安全整数 | 越界返回 `NUMERIC_LIMIT`，不夹取 | 是 |

### 3.1 `projectedLogical < C`（AHEAD_GAP）的合法转换

> 这里 `projectedLogical = L(m)`。这是 A1 方案中 `target ≠ mappedLogical` 的真实分支。

1. **先判定 PF 是否可采纳**（PF-1/PF-2）。不可采纳 → `UNPROVEN_CURSOR_ONLY`，见 §5。
2. PF 可采纳时，由 PF-4 得 `δ = C - L(m) ≤ 2·tol`。此时：
   - 业务推进：`T(m) = max(L(m), C) = C`，**不倒退、不跳跃**；
   - 广告坐标：**仍取 `L(m)`**，不得写成 `max`，也不得把 `C` 强行当作逻辑时刻；
   - 新广告创建条件：`createdAt = L(m_b) ≤ C`（满足 `save-validation.ts:159`），`expiresAt = createdAt + timeout`，回调映射仍为 `L(m_r)`；窗口长度不被扣减。
3. **偏移解释**：`δ` 属于 `INV-T04` 的"已确认游标超前偏移"，其来源必须是可解释的已提交事务（`WORLD_ONLY` 的墙钟终点、已登记回调的映射、`adoptLoaded` 的同身份收养），且被 `H` 与 `tol` 双重约束。**不得**通过修改 `createdAt/expiresAt/completedAt` 或扩大 `tol` 让 `δ=0`。
4. 若 `δ > 2·tol`（说明 PF 资料本身不可采纳），一律按 §5 降级，**禁止**以 `max` 掩盖。

**新广告行为结论**：`projectedLogical < C` 时，广告不是"必须拒绝"，也不是"把 `createdAt` 拉到 `C`"；合法行为是**广告继续在已验证直线 `L` 上运行**，与业务游标保留可解释的 `δ`。只有 PF 失效时才拒绝广告（`AD_TIME_UNVERIFIED`），并按 §6 恢复。

### 3.2 为什么不能对 `createdAt/expiresAt/completedAt` 做对齐

- `createdAt = C`（把游标写进广告）会在 `C = L + δ` 时使回调 `L(m_r) < createdAt`，合法 100ms 完成被误判过期；
- `expiresAt = createdAt + 60s + δ` 等于重开窗口（任务书禁止）；
- `completedAt` 夹取到 `expiresAt` 等于伪造完成时刻（`INV-T09` 禁止）。

因此唯一自洽解是：**广告三元组严格同线，业务游标允许保留可证明的小偏移**。

---

## 4. INV-T01～INV-T04 的条件化证明（A2 版）

### INV-T01（三元组同坐标）

- **前提**：广告在 `PF` 且 PF-1/PF-2 成立时创建。
- **证明**：`createdAt=L(m_b)`、`completedAt=L(m_r)`、`expiresAt=createdAt+timeout` 均由唯一 `L` 定义；`completedAt-createdAt = m_r-m_b`，无夹取、无重开。
- **非前提**：PF 不成立时不得创建广告；已登记但不可信的回调固定为 `AD_TIME_UNVERIFIED`，不产生 `completedAt`，故不存在"违反 T01 的三元组"。
- **结论**：`CONDITIONAL_PROVEN`（条件明确、可验收）。

### INV-T02（异步时间差不被永久丢弃）

- **证明**：基座 `(L0,m0)` 在 IO 之前固定；IO 结束时 `C` 可能仍为旧值，但直线继续以 `m` 前进；下一次采样 `T(m)=max(L(m),C)=L(m)`，于是 IO 期间的 `Δm=m-m0-(C-L0)` 全部计入 `C`。AHEAD_GAP 时 `C` 本就不落后，不存在丢弃。
- **反例排除**：任何"提交后用滞后 `C` 配新 `m` 重建基座"的写法均被禁止（这正是 R4 的 `resetWorldAnchor` 缺陷）。
- **结论**：`PROVEN`（结构性质）。

### INV-T03（锚点重建必须有证据）

合法重建仅 5 条，其余一律 `UNPROVEN`：

| 证据源 | 采样关系 | 说明 |
|---|---|---|
| 新建存档 `createGameRecord` | `(at, m0, at)` 同刻 | 首提交耗时由直线保留，不用提交后 `m` 重绑 |
| 正式 `restoreForeground` 的 `adBasis` | `(worldAtSample, finishedMono, finishedWall)` 且 `worldTarget==worldAtSample`、墙钟 ≤tol | L1476–1483 原逻辑 |
| `!offline` 分支精确证明 | `C == w`（严格相等，不放宽）瞬时 | 无时间差的真实同刻 |
| 自定义端口首建对齐 | `next.C == wall && target == wall` | 冻结既有规则 |
| 同身份收养后的 `suspended` 投影 | `project()` 全部校验通过 | 不重置基座 |

- **结论**：`CONDITIONAL_PROVEN`；条件即上表。

### INV-T04（偏移可解释）

允许且仅允许三类偏移：

1. **落盘滞后偏移**：`L(m) - C = Δm_io ≥ 0`，由下一 `runAdvance` 兑现；
2. **游标超前偏移**：`C - L(m) = δ ≤ 2·tol`，由 `H`（BE-009 冻结字段）与 `tol` 约束，来源为已提交事务；
3. **后台时钟源差**：`away`/`project` 的墙钟与单调差 `≤ tol`（`ad-time.ts:63,76,97`）。

- 任何不属于以上三类的偏移都意味着 PF 失效，必须降级，而不是解释。
- **结论**：`CONDITIONAL_PROVEN`。

---

## 5. `UNPROVEN_CURSOR_ONLY` 的广告与业务行为

| 项目 | 行为 |
|---|---|
| 业务推进 | `T(m) = max(worldFallback.logical + (m - worldFallback.mono), C)`，`worldFallback` 以 `C` 为逻辑原点的相对推进；不创造可信逻辑时刻 |
| 广告创建 | 拒绝，返回 `AD_TIME_UNVERIFIED`（不生成 `createdAt`） |
| 已登记回调 | 保持登记时固定的不可信结论（`INV-T08`），**绝不**因后续时钟恢复而重解释 |
| 恢复条件 | 必须出现新的**证明事件**（见 `LIFECYCLE_TRANSITION_DESIGN.md` §6 矩阵）：合法 `HIDE→SHOW` 的 `project` 成功、正式恢复中的 `adBasis`、新建存档、或精确 `C==w`；仅"墙钟看起来正常"不足以恢复 |
| 是否永久拒绝 | 否。正常 HIDE→SHOW / 下次合法恢复即可重建 PF；拒绝窗口只覆盖"没有合法证明"的区间 |

---

## 6. 数值与并发边界

- `L0, m0, C` 为安全整数；`L(m)`、`expiresAt` 越界返回 `NUMERIC_LIMIT`，不夹取。
- `m` 采样非安全整数或为负 → `CLOCK_ERROR`，PF 失效。
- 同一 `m` 命中多个 anchor 世代（单调重置后重叠）→ `AD_TIME_UNVERIFIED`（`ad-time.ts:53-55`），不偏向新世代。
- `anchors[]` 上限 64，关闭世代保留精确 `[anchorMono, endMono)`；超限仅影响很旧回调（已超过 60s 窗口），不影响新广告。

---

## 7. 结论与剩余条件

- `R5-DESIGN-01` **设计闭环**：业务坐标与广告坐标的恒等关系被替换为"同一 `L` + 可证明的 `δ`"；`projectedLogical < C` 的合法转换与新广告行为已定义。
- 未采用：强制对齐 `createdAt=C`、重开窗口、夹取 `completedAt`、扩大容差、无条件绑定历史游标。
- 待 R5-B 实现验证：PF-4 的 `2·tol` 界、AHEAD_GAP 分支、`UNPROVEN` 恢复门禁（见 `IMPLEMENTATION_ACCEPTANCE_PLAN.md` 的 `ACC-TIME-*`、`ACC-ADV-*`、`ACC-UNPROVEN-*`）。
