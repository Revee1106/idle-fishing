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

**PF-1a（BE-009 业务时钟门禁，原样保留）**：`m, w` 必须为非负安全整数；`H - w ≤ tol`（`save-validation.ts:111` 与运行期 `sampleClock`）。违反时按 BE-009 原语义 `CLOCK_ERROR`：阻止该次业务提交/恢复，**不得**因本设计绕过、弱化或改写 high-water 保护。

**PF-1b（广告时间证据门禁，新增且仅作用于广告证据）**：`|(m - m0) - (w - w0)| ≤ tol`。违反时**只**关闭当前广告基座（封口 `active`/世代）、清 `suspended`、广告证据降级为 `UNPROVEN`；已登记回调保留固定结果；后续广告按 R4 `UNPROVEN` 契约；**普通业务推进不因 PF-1b 失败而额外阻断**。

**PF-2（广告世代单调有效）**：`m ≥ m0`；出现 `m < m0` 时广告基座失效（降级 `UNPROVEN`）；业务侧仍按 BE-009 的单调重置规则处理（两者结论可能不同，职责分离）。

**PF-3（两类门禁的分离，F07-04）**：

| 门禁 | 条件 | 失败后果 | 是否阻断业务 |
|---|---|---|---|
| **BE-009 业务时钟门禁** | `H - w > tol`（或样本非法） | `CLOCK_ERROR`；按 BE-009 阻止该次业务提交/恢复、设 `clockFrozen` 等既有处理 | **是**（原样，不得弱化） |
| **广告时间证据门禁**（新增） | `\|(m-m0)-(w-w0)\| > tol`（或 `m < m0` 使广告世代失效） | 只关闭广告基座/降级 `UNPROVEN`；已登记回调固定；后续广告走 R4 UNPROVEN | **否**（普通在线推进不受影响） |

- 两个条件可同时成立或只成立其一；实现必须先走 BE-009 门禁，再走广告证据门禁。
- `clockToleranceMs` 不扩大；BE-009 的 high-water 保护、三槽协议、离线结算零修改。
- 广告门禁失败**不得**被实现为新的 `CLOCK_ERROR`，也不得复用 `clockFrozen` 阻断业务。

**PF-3（游标不倒退）**：任何提交满足 `C_after ≥ C_before`（`save-validation.ts:511`）。

**PF-4（游标超前与初始偏差 e0）**：定义 `e0 = L0 - w0`。由 PF-1b：

```
L(m) - w = e0 + (m - m0) - (w - w0)  ∈ [e0 - tol, e0 + tol]
```

又 `C ≤ H`（`save-validation.ts:111`）且采纳样本满足 `H ≤ w + tol`，因此：

```
δ := C - L(m) ≤ (w + tol) - (w + e0 - tol) = 2·tol - e0
```

**结论（A2 修订）**：

1. `2·tol` **不是**可无条件成立的全局上界；它是 `e0 = 0` 时的特例。R4 的 `adBasis` 允许 `|L0 - w0| ≤ tol`，因此 `e0 ≠ 0`。
2. 一次合法 `project` 产生 `e0_new = e0_prev + [(m - m0) - (w - w0)]`，故 `|e0_new - e0_prev| ≤ tol`；**连续多次合法投影可以累计偏差**，不存在仅凭 PF-1b 推出的固定全局上界。
3. 设计不依赖 `δ` 的固定上界来保证广告正确性。广告正确性只要求：**创建、过期、接收映射、超时仲裁全部使用同一条 `L`**（见 `R5_B_DESIGN_BASELINE.md` 时间消费者矩阵）。`δ` 作为可追踪量记录，用于诊断与验收，不用于夹取或重开窗口。
4. 正式存档每次 `SHOW` 都由 `adBasis`（`|e0| ≤ tol`）或精确 `C == w`（`e0 = 0`）重新建立基座，因此 `e0` **不跨正式恢复世代累计**。自定义端口在 `project` 路径上可累计；若累计导致 PF-1b 无法成立（墙钟/单调差超容差），广告证据降级为 `UNPROVEN`，而不是继续使用不可证明的 `e0`。
5. 若 `δ > 0`，业务 `C` 超前广告直线 `L`；这是 AHEAD_GAP，不是错误（详见 §3.1）。若 `δ > 0` 大到 `expiresAt ≤ C`，广告仍在 `L` 上获得完整 `requestTimeoutMs`，因为所有广告消费者都使用 `L`；业务日/配额仍按业务 `C` 口径（§7）。

**PF-5（广告三元组同线）**：任何被创建并被接受回调的广告，`createdAt = L(m_b)`、`expiresAt = createdAt + requestTimeoutMs`、`completedAt = L(m_r)`，且满足 `createdAt ≤ C`（`save-validation.ts:159`）。三者由同一条 `L` 决定，`completedAt - createdAt = m_r - m_b` 严格成立。

---

## 3. 八类路径的逐项分析

| # | 路径 | `C` 与 `L` 的关系 | 合法动作 | 是否维持同一广告坐标 |
|---|---|---|---|---|
| 1 | **普通在线推进**（`sampleClock`→`runAdvance`） | `C ≤ L(m)`（上一次提交后 `C` 落后于直线） | `T(m)=L(m)`；提交后 `C=L(m)`；`createdAt=L(m_b)=C` | 是；`T=mapped` 恒等 |
| 2 | **广告接收后的 `advanceConfirmedTo(L(m_r))`** | 前台且无 offline 才执行（`application.ts:1022`）；`m_r ≤ m_now ⇒ L(m_r) ≤ L(m_now)` | `C ← max(C, L(m_r))`，仍满足 `C ≤ L(m_now)` | 是；`completedAt=L(m_r)` 落在 `[createdAt, expiresAt]` |
| 3 | **后台映射导致已确认游标超前** | `advanceConfirmedTo` 在 `offline≠undefined` 或 `!foreground` 时直接返回（L1022）；后台回调只登记 `pendingAdReceipt`，不改 `C` | 后台不推进 `C`；SHOW 时先按 BE-009 结算离线/世界，再在 `!offline` 分支结论回调 | 后台映射不直接改写业务坐标；恢复后按 §3.1 的 `AHEAD_GAP` 规则 |
| 4 | **同进程恢复收养（`adoptLoaded`）** | 同身份保留 `adTime`；若 `m < A.mono` 则 PF 失效；否则按 `δ = C - L(m) ≤ 2·tol - e0` 记录（`e0` 随基座携带） | 同身份**不重置**基座（修复 `R5-AUDIT-03`）；PF 不可采纳则降级 `UNPROVEN` | 是；旧 `anchors[]` 世代不回写 |
| 5 | **`WORLD_ONLY` 推进** | `worldTarget=max(C, worldAtSample)`；仅当 `worldTarget==worldAtSample` 且墙钟一致时建立 `adBasis`（L1480） | `adBasis` 合法 ⇒ 新 PF 于 `(worldAtSample, finishedMono)`；`adBasis=null`（`C>worldAtSample`）⇒ 从 `suspended` 投影，得到 `L_now`，与 `C` 的差按 §3.1 处理 | 是；`WORLD_ONLY` 只推进世界，不夹取广告时间 |
| 6 | **允许的墙钟偏差** | `PF-1a`：`H-w≤tol`；`PF-1b`：`|Δm-Δw|≤tol` | 前者越界 → BE-009 `CLOCK_ERROR`（业务阻断）；后者越界 → 仅广告 `UNPROVEN`（业务不阻断）；均不放大容差 | 是 |
| 7 | **单调时钟异常（`m < A.mono`）** | 广告 PF 直接失效（`invalidateForeground`，L265）；业务按 BE-009 | 关闭旧世代、清 `suspended`、广告降级 `UNPROVEN_CURSOR_ONLY`；业务用 `worldFallback` 相对推进；广告诚实 `AD_TIME_UNVERIFIED` | 不再产生 `completedAt`，不产生虚假坐标 |
| 8 | **数值边界** | `L/T` 必须安全整数 | 越界返回 `NUMERIC_LIMIT`，不夹取 | 是 |

### 3.1 `projectedLogical < C`（AHEAD_GAP）的合法转换

> 这里 `projectedLogical = L(m)`。这是 A1 方案中 `target ≠ mappedLogical` 的真实分支。

1. **先判定 PF 是否可采纳**（PF-1b/PF-2）。不可采纳 → `UNPROVEN_CURSOR_ONLY`（仅广告证据降级，见 §5），业务推进不受广告墙钟交叉校验影响。
2. PF 可采纳时，计算并记录 `δ = C - L(m)`（`δ` 可为负，表示业务游标落后）。
   - `δ ≤ 0`（常规落后）：业务 `T(m)=L(m)`；提交后 `C=L(m)`，`createdAt=L(m_b)=C`。
   - `δ > 0`（AHEAD_GAP）：业务 `T(m)=C`；广告仍取 `L(m)`。**不要求 `δ` 落在固定上界内**；只要求：
     (A1) PF-1b/PF-2 可采纳；
     (A2) `δ` 由**来源证明**解释：`advanceLedger` 连续链（`WORLD_ONLY` 终点/已登记回调映射/同身份收养）、已提交报告覆盖，或 `basisLedger` 记录的一次合法投影；仅数值 `δ≤2tol-e0` 匹配**不足**（见 `BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md` §5.2）；
     (A3) 全部广告消费者使用 `L`（`R5_B_DESIGN_BASELINE.md` §6）；
     (A4) `createdAt = L(m_b) ≤ C`（创建前 `dispatch` 已 `runAdvance(max(L,C))`，成立）。
3. **基座投影不重绑 wall**：`resume`/`project` 只按 `(logical, mono, wall_sample)` 建立新世代；`wall` 始终是建立时的真实采样，不会写成 `logical`，因此 `e0` 的变化可被测量：`e0_new = e0_prev + [(m-m0)-(w-w0)]`，单步 `|Δe0| ≤ tol`，多步可累计。正式恢复每次重锚，不跨世代累计；自定义端口累计到 PF-1b 失败即降级。
4. **偏移解释**：`δ` 必须能由已提交事务解释；无法解释的超前（如无报告/回调对应的 `C>a`）按 `BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md` §5.2 记录 `AHEAD_UNEXPLAINED` 并走恢复，不得回滚 `C` 或重写历史报告。
5. **降级条件**（只影响广告证据）：`m < m0`；`m/w` 非法；PF-1b 墙钟/单调差不成立；`L` 或 `expiresAt` 越安全整数；配置缺失。**不因** `δ` 数值大而降级，也不因广告墙钟校验失败阻断业务在线推进。

**新广告行为结论**：`projectedLogical < C` 时，广告不是"必须拒绝"，也不是"把 `createdAt` 拉到 `C`"；合法行为是**广告继续在已验证直线 `L` 上运行**，与业务游标保留可解释的 `δ`。PF 失效时**广告创建仍按 R4 成功**（`createdAt=C`），只是回调固定 `AD_TIME_UNVERIFIED`（§5），并按 §5 的证明事件恢复广告证据。

### 3.2 为什么不能对 `createdAt/expiresAt/completedAt` 做对齐

- `createdAt = C`（把游标写进广告）会在 `C = L + δ` 时使回调 `L(m_r) < createdAt`，合法 100ms 完成被误判过期；
- `expiresAt = createdAt + 60s + δ` 等于重开窗口（任务书禁止）；
- `completedAt` 夹取到 `expiresAt` 等于伪造完成时刻（`INV-T09` 禁止）。

因此唯一自洽解是：**广告三元组严格同线，业务游标允许保留可证明的小偏移**。

---

## 4. INV-T01～INV-T04 的条件化证明（A2 版）

### INV-T01（三元组同坐标）

- **前提**：广告在 `PF` 且 PF-1b/PF-2 成立时创建。
- **证明**：`createdAt=L(m_b)`、`completedAt=L(m_r)`、`expiresAt=createdAt+timeout` 均由唯一 `L` 定义；`completedAt-createdAt = m_r-m_b`，无夹取、无重开。
- **非前提**：PF 不成立时广告仍按 R4 创建（`createdAt=C`），但回调固定 `AD_TIME_UNVERIFIED`、不产生 `completedAt`，因此不存在"违反 T01 的三元组"；不得据此拒绝 `BEGIN_AD`。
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
2. **游标超前偏移**：`C - L(m) = δ ≤ 2·tol - e0`；`e0` 为当前基座的初始逻辑-墙钟偏差，按 PF-4 追踪，来源为已提交事务，禁止夹取或重写；
3. **后台时钟源差**：`away`/`project` 的墙钟与单调差 `≤ tol`（`ad-time.ts:63,76,97`）。

- 任何不属于以上三类的偏移都意味着 PF 失效，必须降级，而不是解释。
- **结论**：`CONDITIONAL_PROVEN`。

---

## 5. `UNPROVEN_CURSOR_ONLY` 的广告与业务行为（F03：保留 R4 公开契约）

| 项目 | 行为 |
|---|---|
| 业务推进 | `T(m) = max(worldFallback.logical + (m - worldFallback.mono), C)`，`worldFallback` 以 `C` 为逻辑原点的相对推进；不创造可信逻辑时刻 |
| 广告创建 | **允许**，保持 R4 公开语义：`BEGIN_AD` 成功，请求 `CREATED→SHOWING`；`id/seq` 正常分配，`createdAt = C`，`expiresAt = createdAt + requestTimeoutMs`（不夹取、不重开） |
| 活动窗口/看门狗 | 与 R4 相同：`createdMono` 取创建时采样；看门狗以 `expiresAt - createdAt` 为总窗口并在 `+5000ms` 兜底；正常超时按 `C > expiresAt`（UNPROVEN 下无合法广告证据，提前/延后超时都不产生奖励） |
| 接收证据登记 | `mapReceipt` 因无 `active` 且无 `away` 固定为 `AD_TIME_UNVERIFIED`；登记后不可变 |
| 不可信回调终态 | `FAILED / AD_TIME_UNVERIFIED`，`completedAt` 不存在，不消耗配额、不发奖、不写 AD 流水；`lastTerminalSeq` 正常推进 |
| 恢复条件 | 出现证明事件后**只影响新广告**；已登记旧回调不重解释（`INV-T08`） |
| 下一条广告 | 旧请求终态后即可 `BEGIN_AD`；若仍 UNPROVEN，仍按 R4 语义进入 `SHOWING` 并在回调时不可信失败；若已恢复 PF，则使用 `L` 正常发奖 |
| 是否永久拒绝 | 否；UNPROVEN 不阻断 `BEGIN_AD`，也不阻断普通业务 |

> PF 期创建的广告跨恢复世代如何继续：必须通过 `R5_B_DESIGN_BASELINE.md` §6.4 的 `lineageProven`；当前 PF 的 `L` 只有与请求原世代连续时才可使用，否则 `EVIDENCE_LOST`。

---

## 6. 数值与并发边界

- `L0, w0, e0, m0, C` 为安全整数；`L(m)`、`e0 + [(m-m0)-(w-w0)]`、`expiresAt` 越界返回 `NUMERIC_LIMIT`，不夹取。
- `m` 采样非安全整数或为负 → `CLOCK_ERROR`，**PF 广告证据**失效；BE-009 普通业务仍按其原有门禁处理（不额外附加广告墙钟交叉校验）。
- 同一 `m` 命中多个 anchor 世代（单调重置后重叠）→ `AD_TIME_UNVERIFIED`（`ad-time.ts:53-55`），不偏向新世代。
- `anchors[]` 上限 64，关闭世代保留精确 `[anchorMono, endMono)`；超限仅影响很旧回调（已超过 60s 窗口），不影响新广告。

---

## 7. 结论与剩余条件

- `R5-DESIGN-01` **设计闭环**：业务坐标与广告坐标的恒等关系被替换为"同一 `L` + 可证明的 `δ`"；`projectedLogical < C` 的合法转换与新广告行为已定义。
- 未采用：强制对齐 `createdAt=C`、重开窗口、夹取 `completedAt`、扩大容差、无条件绑定历史游标。
- 待 R5-B 实现验证：`e0/δ` 的记录与投影累计、AHEAD_GAP 分支、`UNPROVEN` 兼容与恢复门禁（见 `IMPLEMENTATION_ACCEPTANCE_PLAN.md` 的 `ACC-TIME-*`、`ACC-E0-*`、`ACC-ADV-*`、`ACC-UNPROVEN-*`）。
