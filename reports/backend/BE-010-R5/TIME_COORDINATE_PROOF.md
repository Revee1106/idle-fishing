# BE-010-R5-A2-F07-R4 · 持续时间坐标一致性证明（R5-DESIGN-01；RV6 CP2 修订）

- **状态**：`BE-010_F07_R4_DESIGN_CANDIDATE`（待独审；非 FROZEN）
- **基线**：R4 `1f45ee02…`（源码 `5d380120…`）；BE-009 冻结 `03c64fc6…`
- **适用**：统一逻辑时间协调器（方案 B）；不改契约、三槽协议、冻结数值
- **取代**：F07-R3 及更早 PF 条款（见基线 §14 作废表）

---

## 1. 符号与基础定义

| 符号 | 定义 |
|---|---|
| `PF` | 存在唯一可验证前台基座 `A={L0,m0,w0}` |
| `L(m)` | `L0 + (m - m0)`，要求 `m ≥ m0`（同一单调世代） |
| `C` | 已确认业务游标 `state.cursorMs`（不倒退） |
| `m_b/m_r` | 创建广告 / 接收回调的单调采样 |
| `tol` | 冻结 `clockToleranceMs`（不扩大） |
| `H` | 已确认 `clock.highWaterMs` |
| `T(m)` | 业务推进目标 `max(L(m), C)` |
| `HIDE a` | 通知瞬间的 `sampledLogical`（PF→`L(m)`；BA→`project(suspended)`；UN→`undefined`） |
| `SHOW b` | 通知瞬间的 `sampledLogical`（同轴定义，仅用于**L 轴**零判定） |

**核心分离（REV-02 修复）**：`a`、`b` 属于广告逻辑轴 `L`；`C` 属于业务轴。两轴仅通过 `e0/δ` 关系换算，**禁止直接比较**（`start>b` 是 R3 缺陷）。真实零判定只用同轴 `b<=a`。

## 2. 门禁（REV-06 修复：两档业务门禁 + 一条广告门禁）

### PF-1a（BE-009 在线门禁，原样保留）

`sampleClock`（tick、命令、hideTask 的 ONLINE 推进）：`m,w` 非负安全整数且 `H - w ≤ tol`；违反 → `CLOCK_ERROR`（业务阻断、`clockFrozen` 等既有语义）。容许 ≤tol 的墙钟回拨。

### PF-1a-R（BE-009 恢复/删除门禁，原样保留）

正式 `restoreForeground`、自定义端口 `showTask` 墙钟检查、三槽 `recoveryClockValid`、删档授权：**零回拨** `w >= H`（容差 0）。依据：`application.ts:1428`、`save-repository.ts:516`、`CLOCK-R01`（回拨 1ms 即 `CLOCK_ERROR`）。恢复门禁**不得**被写成 `H-w≤tol`（R3 REV-06 缺陷）。

### PF-1b（广告时间证据门禁，仅作用于广告证据）

`|(m-m0) - (w-w0)| ≤ tol`；`m < m0` 使广告基座失效。违反 → 只关闭广告基座（`active` 封口、清 `suspended`、在途 PROVEN 请求 `broken`、后续广告 `UNPROVEN`）；已登记回调固定；**普通业务推进不受影响**，不复用 `clockFrozen`、不新增 `CLOCK_ERROR`。

### PF-2（游标不倒退）

任何提交 `C_after ≥ C_before`（`save-validation.ts` 冻结校验）。

### PF-2b（恢复入口采样与首次 target 同一性，RV2-P1-01）

正式恢复在 `restore` 入口固定一次 `(m_e, w_e)`：门禁 `w_e >= H`、建档/合成判定、首次 `target=min(w_e, deadline)` 全部使用该样本；`LOCK` 子步骤携带的 m/w 只是微步骤时间标注，不得用于重新决定 target。若恢复期间观察到 `w_e < H`，进入既有 `ERROR/clockFrozen`；若 `LOCK` 子步骤样本回拨或前跳，target 保持不变且必须满足 `target >= settledUntil`、`target <= deadline`。模型证据：`evidence/rv6-rework/cp2/` 的 `CP2-TARGET-ROLLBACK-01/JUMP-01`。

### PF-2c（在途广告证据降级与 away 存活，RV4-P1-02 / RV5-P1-02）

1. 业务采样观察到 `|Δm-Δw| > tol`（PF 基座存在）时，普通业务继续；在途 PROVEN 请求标记 `broken`，后续前台直线与 away 墙钟均不得再服务该请求（有界终态由仲裁/看门狗完成）。
2. `away` 责任由匹配的 `resume` 结束，而不是 SHOW 通知本身；在可见但 restore 未完成的窗口内，已登记回调仍可按 `away` 墙钟轴映射（带 `H-w<=tol`、`offset>=0` 与可比的 mono 交叉校验）。
3. 严格窗口端点：映射 `logical <= expiresAt` 含等号；`expiresAt+1` 过期。模型证据：`CP2-EVID-DEGRADE-01/LEGAL-01`、`CP2-AWAY--1/0/+1`。

### PF-3（门禁执行顺序）

先 PF-1a（业务门禁），再 PF-1b（广告门禁），二者结论互不替代。

## 3. PF-4：游标超前与初始偏差 `e0`

`e0 = L0 - w0`。由 PF-1b：

```
L(m) - w = e0 + (m-m0) - (w-w0) ∈ [e0 - tol, e0 + tol]
```

又 `C ≤ H`（冻结字段）且在线采纳样本满足 `H ≤ w + tol`，故：

```
δ := C - L(m) ≤ (w + tol) - (w + e0 - tol) = 2·tol - e0
```

**结论（终版）**：

1. `2·tol` 不是全局上界（仅 `e0=0` 特例）；不机械改为 `3·tol`；不扩大 `tol`。
2. 一次合法 `project`：`e0_new = e0_prev + [(m-m0)-(w-w0)]`，单步 `|Δe0|≤tol`，**可累计**；正式恢复每次 SHOW 重锚（`adBasis` 或精确 `C==w`），不跨世代累计；自定义端口累计到 PF-1b 失败即降级。
3. 设计不依赖 `δ` 上界保证广告正确性；正确性只要求创建/过期/映射/仲裁使用**同一广告直线**。
4. **可达性约束（CE-02A/B 校验）**：任何通过 BE-009 门禁的可达状态满足 `C ≤ H ≤ w_hide + tol`，且 `bWall ≥ H`（恢复门禁）。因此"`C` 巨幅超前、`b` 远小于 `C`"的构造（如 `C=65000, wall≈2000`）在冻结门禁下**不可达**；模型枚举（第 6 节）未出现该组合。可达的 AHEAD 由已提交事务（`WORLD_ONLY`/`AD_MAPPING`/报告/投影）解释。

### PF-5（广告三元组同线，条件化严格）

- **前台单调连续路径**（请求创建世代可用、无单调重置）：`createdAt=L_req(m_b)`、`expiresAt=createdAt+timeout`、`completedAt=L_req(m_r)`，`completedAt-createdAt = m_r-m_b` **严格成立**；窗口端点 `expiresAt` 含、`expiresAt+1` → `AD_EXPIRED`。
- **后台墙钟路径**（`away`，含 `mono` 重置）：`completedAt = away.startedAt + (w_r - startWall)`；受 `H-w_r≤tol` 与（可比时）`|offset-(m_r-startMono)|≤tol` 约束，与单调直线偏差 ≤tol。该容差是 BE-010 冻结 `mapAdReceipt` 语义（`r4-time-evidence` reset 用例锁定），**不扩大**且显式列为已知边界（OPEN_DECISIONS）。
- **跨恢复世代**：前台回调优先使用请求**创建世代直线**（`m` 单调可比时）；新基座 `L_gen2` **不**直接服务旧请求（R3 缺陷）；`lineage` 偏差 >tol → 请求 `broken` → `EVIDENCE_LOST` → `AD_ABANDONED`。

## 4. 八类路径逐项分析

| # | 路径 | 关系 | 合法动作 | 保持同一广告坐标 |
|---|---|---|---|---|
| 1 | 普通在线推进 | `C ≤ L(m)` | `T=L(m)`；提交后 `C=L(m)` | 是 |
| 2 | 回调后 `advanceConfirmedTo(L(m_r))` | 仅前台且无 `offline` | `C←max(C,L(m_r))` | 是 |
| 3 | 后台映射 | `advanceConfirmedTo` 直接返回 | 回调只登记；SHOW 结算后处理 | 后台不推进 `C` |
| 4 | 同进程收养（`adoptLoaded` 同身份） | 保留基座；`m<active.m` → UN | 不重置；旧 `anchors` 不回写 | 是 |
| 5 | `WORLD_ONLY` 推进 | `worldTarget=max(C, worldAtSample)` | 仅当 `worldTarget==worldAtSample` 且墙钟 ≤tol 建立 `adBasis`；否则 `project(suspended)` | 是 |
| 6 | 允许的墙钟偏差 | 在线 `H-w≤tol`；恢复 `w≥H`；广告 `|Δm-Δw|≤tol` | 三档分别处理（§2） | 是 |
| 7 | 单调重置 `m<A.mono` | 广告 PF 失效 → UN；在途 PROVEN `broken` | 业务按 BE-009；广告诚实 `UNVERIFIED` | 不产生虚假坐标 |
| 8 | 数值边界 | 安全整数 | 越界 `NUMERIC_LIMIT`，不夹取 | 是 |

### 4.1 AHEAD_GAP 的合法转换

1. PF-1b/PF-2 可采纳（否则广告证据降级）。
2. 记录 `δ=C-L(m)`；`δ>0` 时业务 `T=C`、广告取 `L`。
3. `δ` 必须有来源：报告覆盖 / `advanceLedger` 链 / `basisLedger` 投影（`BACKGROUND` §5.2）；数值不足。
4. `createdAt=L(m_b)≤C` 由 `dispatch` 前 `runAdvance(max(L,C))` 保证。
5. 无法解释 → `AHEAD_UNEXPLAINED`（不建档/不改 C/不改报告；冻结恢复，进程内不静默解除）。

### 4.2 为什么不对 `createdAt/expiresAt/completedAt` 做对齐

`createdAt=C` 会使合法回调 `L(m_r)<createdAt` 被误判过期；`expiresAt=createdAt+60s+δ` 等于重开窗口；`completedAt` 夹取到 `expiresAt` 等于伪造完成时刻（INV-T09）。唯一自洽解：广告三元组同线、业务游标保留可解释偏移。

## 5. `UNPROVEN_CURSOR_ONLY` 行为（F03）

见基线 §5；要点：`BEGIN_AD` 仍成功（`createdAt=C`）、登记即 `AD_TIME_UNVERIFIED`、终态 `FAILED` 无 `completedAt`/配额/流水；正常超时 `C>expiresAt`；看门狗 R4 语义；恢复只影响新广告。冻结测试 `r4-time-evidence:358-381` 保持绿。

## 6. 时间边界与数值

- 端点：`expiresAt-1`/`expiresAt` 合法；`expiresAt+1` → `AD_EXPIRED`（严格 `>`，D-17/§2.3）。模型 `CE-08` 验证：真实 63.4s 且墙钟慢漂 2500ms 的请求在 R4 规则下 `AD_EXPIRED`（R3 会发光）。
- 门禁边界：在线 `tol-1` 通过 / `tol+1` → `CLOCK_ERROR`；恢复 `H-1` → `CLOCK_ERROR` / `H` 通过（`CE-06`、MUT-06）。
- 安全整数：`L/expiresAt/e0` 越界 → `NUMERIC_LIMIT`，不夹取。
- 同一 `m` 命中多个 anchor 世代（重置重叠）→ `UNVERIFIED`，不偏向新世代。

## 7. 结论与剩余条件

- `R5-DESIGN-01` 设计闭环（两档门禁、两轴分离、请求直线、来源证明）；模型层 INV-T01/T02/T04/T09/T11 全部正向触发，无违例（`model/evidence/`）。
- 未采用：强制对齐 `C`、重开窗口、夹取、扩大容差、跨世代新 L 服务旧请求、恢复期用 `C` 判过期。
- 待 R5-B 实测：`ACC-E0/EXP/ADV/UNPROVEN`、`ACC-F07-LINEAGE/BORN/GATE`（验收计划 §5–§7）。
