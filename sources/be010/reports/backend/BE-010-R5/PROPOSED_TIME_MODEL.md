# BE-010-R5-A2 · 统一逻辑时间模型候选方案比较与推荐设计（设计收口，非 FROZEN）

- **阶段状态**：`BE-010_R5_A_DESIGN_READY_FOR_REVIEW`（设计收口完成，**非 FROZEN / 非 FINAL**）
- **整体 R5-A 门禁**：原 `BLOCKED_MISSING_ORIGINAL_REVIEW_EVIDENCE` 已关闭
- **固定 R4 基线**：`1f45ee0294db8131a9160644ef4409f6498b8119`（源码 `5d380120cdb4b39801c2265f0858feb801f1a508`）
- **A2 修订**：§3.2 恒等式条件化、§3.3 AHEAD_GAP 重定义、新增 §4 恢复矩阵与 §5 广告事务交接

---

## 1. 三种候选内部方案设计概述（§8）

### 方案 A：保留两类时间锚点，建立严格共同逻辑坐标及同步契约
- **结构**：继续保留 `GameApplication.anchorLogicalMs/anchorMonoMs` 与 `AdTimeEvidence.active`，但要求每次修改任一锚点时强制校验 `anchorLogicalMs - active.logical === anchorMonoMs - active.mono`，并在 `createGameRecord`、`restoreForeground`、`showTask`、`adoptLoaded` 全部改写为成对传参调用（同步同一 `(logical, mono)` 原点）。
- **核心缺点**：架构上仍维持两份并行、易各自漂移的状态机（双份字段、双套生命周期更新函数）；任何新增代码或异步路径只要少同步一处，就会再次复发 `QA-01` 的双轨失步。

### 方案 B（推荐，A2 收口）：建立统一逻辑时间基座，业务推进与广告证据共用同一坐标投影
- **结构**：将离散、易失步的 `anchorLogicalMs/anchorMonoMs` 与 `AdTimeEvidence.active` **合并为单一权威内存对象——统一逻辑时间协调器（`LogicalTimeCoordinator` / 演进后的 `AdTimeEvidence`）**，明确区分三种互斥的逻辑时间状态：
  1. `PROVEN_FOREGROUND`：持有唯一共享的 `active: { logical, mono, wall }` 与不可变历史世代 `anchors[]`（最多 64 代）。`sampleClock()` 与 `mapReceipt()` 读取**同一份** `(active.logical, active.mono)`；
  2. `BACKGROUND_AWAY`：持有进入后台前的可信挂起快照 `suspended?: ProvenBasis`（用于失败 `HIDE` 恢复及过渡期续算）和后台证据 `away?: AdOfflineEvidence`（用于后台回调映射）；
  3. `UNPROVEN_CURSOR_ONLY`：仅持有相对业务推进兜底游标 `worldAnchor: { logical, mono }`，`active = undefined`（不可用于任何广告时间证明）。仅在冷加载未完成正式世界恢复、自定义端口历史滞后游标、或同进程单调时钟重置后使用。
- **核心优势**：从数据结构层面彻底消灭“业务推进直线”与“广告证据直线”指向不同逻辑时刻的可能；同时天然支持业务游标 `state.cursorMs` 在 IO barrier 期间暂时滞后于直线，下一次命令/tick/广告自动沿同一直线追平。

### 方案 C：每次物理提交后零 IO 差值自旋追平循环（Post-Commit Catch-up Loop）
- **结构**：保留 `resetWorldAnchor()` 与 `resumeAdTime()` 原状，但在每次物理 `commitCandidate()` 返回后，若 `clock.monotonicNowMs() > commitStartMono`，再同步调用一次 `runAdvance()` + `commitCandidate()` 把 `cursorMs` 推进到 commit 结束时刻。
- **核心缺点**：
  1. **无限写放大与边界悖论**：第二次 `commitCandidate()` 自身也需要异步 IO，IO 期间单调时钟仍在推进，永远无法“零耗时”收敛；
  2. **破坏 BE-009 报告终点语义**：`restoreForeground` 生成 `report.endedAt = final.cursorMs` 后，不应为平白消解 IO 耗时再额外追加一次物理写盘；
  3. **仍不解决 `DP-A3`（自定义端口 `HIDE` 失败后 65s 无写盘路径）与 `QA-02` 遗漏后台结算**。

---

## 2. 九维度方案对比矩阵（§8 必答）

| 评估维度 | 方案 A（双锚点+同步契约） | 方案 B（统一逻辑时间基座 — **推荐**） | 方案 C（提交后追平循环） |
|---|---|---|---|
| **1. 正确性** | 条件满足时正确，但仍依赖全部调用点手工保持双状态一致，易遗漏 `R5-AUDIT-03/04` 类隐蔽路径 | **结构性正确（By Construction）**：业务与广告共享唯一 `(logical, mono)` 原点，数学上不可能产生坐标撕裂 | **不正确**：第二次提交仍会产生新 IO 差值；且无法覆盖 `DP-A3` 与 `QA-02` |
| **2. 对 BE-009 的影响** | 零协议影响 | **零协议影响**：不改三槽、不改 `SaveEnvelope`、不改 `offline` 规则、不改 `validateSaveTransition` | 在 `restoreForeground` 后额外增加 `commit` 会改变预期物理提交次数与报告后行为 |
| **3. 对 R4 已关闭缺陷的影响** | 需逐一核对不破坏 `QA-01..03` 修复 | **全部原生保留**：`anchors[]` 世代防篡改、`away` 映射、`registerAdResult` 固定、`custom port` 冷游标拒信全部保持 | 可能因多余写盘干扰故障注入测试（`r4-time-evidence` 预期物理提交次数/barrier 条件） |
| **4. 异步 IO 边界处理** | 须手工保存 IO 前后采样分别传给两个函数 | **天然免疫**：基座直接绑定初始/采样时的 `(logical, mono)`，IO 耗时由该同一条直线自然覆盖，无需在 IO 结束时重绑 | 无法消除末次 IO 耗时 |
| **5. 生命周期交错处理** | 仍须额外叠加完整的生命周期状态机 | **天然联动**：`PROVEN_FOREGROUND ↔ BACKGROUND_AWAY` 与 8 维生命周期模型（`PENDING_HIDE_COMMIT`、`hideTask` 重检）一一对应 | 与生命周期交错正交且可能因额外写盘放大竞态窗口 |
| **6. 可测试性** | 需在测试中同时断言两套内部锚点一致性 | **极高**：单一状态机状态（`mode`、`active`/`suspended`/`away`/`worldAnchor`）可直观测并受控单测 | 高耦合、写盘次数随测试异步延迟变化 |
| **7. 实现复杂度** | 中（修改分散在 7+ 调用点且须维护校验断言） | **中低且内聚**：收敛在 `ad-time.ts`（统一协调类）+ `application.ts`（消除 `anchorLogicalMs`/`anchorMonoMs`） | 中高（循环收敛阈值、重入冻结处理复杂） |
| **8. 风险及失败模式** | 某路径漏传参数导致回归 | 需谨慎处理“后台 wall-drifted 回调使 `state.cursorMs > projectedLogical`”的边界（见 §3.4 防护规则） | 存在无限循环/频繁写盘风险、损坏原报告结构 |
| **9. 处置结论** | **放弃**：未从数据模型上消除双轨根因 | **推荐（A2 收口）**：满足全部 `INV-T01～T10` 且无禁区依赖 | **放弃**：不满足正确性且引入写盘副作用 |

---

## 3. 推荐方案 B 详细内部设计（A2 收口）

### 3.1 核心状态模型（替代 `anchorLogicalMs` / `anchorMonoMs` + 孤立 `AdTimeEvidence`）

在 `packages/game-application/src/ad-time.ts` 中将 `AdTimeEvidence` 升级为统一时间协调器（对 `application.ts` 内部提供统一投影与证据服务，不改变任何公共导出契约）：

```ts
export type TimeCoordinateMode =
  | 'UNPROVEN_CURSOR_ONLY' // 仅相对推进：active=undefined, 广告严格 AD_TIME_UNVERIFIED
  | 'PROVEN_FOREGROUND'    // 已证明前台：active & anchors 有效，业务与广告共用 active
  | 'BACKGROUND_AWAY';     // 后台挂起：active=undefined, suspended & away 有效

// 内部统一状态成员（同一时间只存在与当前 mode 匹配的有效数据）：
// - worldFallback: { logical: Ms; mono: Ms }  仅在 UNPROVEN_CURSOR_ONLY 下用于计算相对增量
// - active: AdTimeBasis | undefined          在 PROVEN_FOREGROUND 下唯一有效；与 anchors[last] 对应
// - anchors: AdAnchorSample[]                不可变前台世代历史（上限 64），仅在 active 确立时追加
// - suspended: AdTimeBasis | undefined       在 hide() 时保存最后一个 PROVEN_FOREGROUND.active
// - away: AdOfflineEvidence | undefined      在 hide() 映射成功时建立，匹配 SHOW 完成时清除
```

### 3.2 统一读取与推进投影（`sampleClock` 与 `mapReceipt` 同源）

1. **业务推进采样 `sampleClock()`**：
   - 校验 `mono >= 0`、`wall >= 0`、`highWaterMs - wall <= tolerance`（保留 BE-009 原校验，**不放宽容差**）。
   - 若 `mode === 'PROVEN_FOREGROUND'`：
     - 若 `mono < active.mono`（单调时钟重置）：调用 `invalidateOnMonotonicReset(mono, state.cursorMs)`，**同时**封口/移除不可比 `active`、清空 `suspended` 并降级为 `UNPROVEN_CURSOR_ONLY`（`worldFallback = { logical: state.cursorMs, mono }`）。
     - 否则：`target = Math.max(active.logical + (mono - active.mono), state.cursorMs)`。
   - 若 `mode === 'UNPROVEN_CURSOR_ONLY'`：
     - 若 `worldFallback` 缺失或 `mono < worldFallback.mono`：重设 `worldFallback = { logical: state.cursorMs, mono }`。
     - 计算 `target = Math.max(worldFallback.logical + (mono - worldFallback.mono), state.cursorMs)`。
   - 若 `mode === 'BACKGROUND_AWAY'`（仅在 `hideTask` 推进至 `HIDE` 瞬间或失败 `HIDE` 期间可能发生）：
     - 若 `hideSample` 存在或 `suspended` 存在且可投影：使用统一 `projectedLogical`（不凭空倒退）；若不可投影且已无 `active`，则仅用 `state.cursorMs`（不伪造前景时间）。
   - **关键不变量（A2 条件化）**：业务推进取 `target = max(L(m), state.cursorMs)`；广告坐标严格取 `L(m)`。两者**仅在 `state.cursorMs ≤ L(m)` 时恒等**：
     $$\text{target}=L(m),\qquad \text{mappedLogical}=L(m),\qquad \text{createdAt}=L(m_b)$$
     由于 `dispatch`/`tick`/`BEGIN_AD` 提交前执行 `runAdvance(target, ...)`，在 `cursorMs ≤ L(m)` 的常规场景下 `createdAt = cursorMs = target = mappedLogical`。
     当 `cursorMs > L(m)`（AHEAD_GAP）时，业务 `target = cursorMs`，而广告仍取 `L(m)`；该偏移 `δ = cursorMs - L(m)` 由 `INV-T04` 解释，且 `createdAt = L(m_b) ≤ cursorMs` 满足 `save-validation.ts:159`。**不得**把 `createdAt` 拉到 `cursorMs`，也不得把 `target` 压到 `L`。完整证明见 [TIME_COORDINATE_PROOF.md](TIME_COORDINATE_PROOF.md)。

2. **IO 跨越零丢失原则（解决 `IND-A1/A2/A4` 与 `DP-A1/A2/A4`）**：
   - **`createGameRecord`（新开局 / 删档重开，`DP-A4`）**：
     - 在 `beginEpoch` 前采样 `(initialMono, at)`（L576–577）。
     - `commit(initial, null)` 返回后，**直接确立 `PROVEN_FOREGROUND` 为 `{ logical: at, mono: initialMono, wall: at }`**，**禁止调用 `resetWorldAnchor()` 用提交后 `mono` 覆盖 `initialMono`**！
     - 结果：即便首提交耗时 65,000ms，新建立的统一直线是 `{ logical: at, mono: 0 }`。随后立即 `BEGIN_AD` 时，`sampleClock()` 读 `mono = 65000`，算出 `target = at + 65000`，`runAdvance` 将 `cursorMs` 推进至 `at + 65000`，`createdAt = at + 65000`，与 100ms 后的完成时刻 `at + 65100` 完全同坐标！
   - **`restoreForeground`（恢复与最终报告提交，`DP-A1` & `DP-A2`）**：
     - 在 `WORLD_ONLY` 之前采样的 `(mono, wall)` 定义了报告时刻的逻辑目标 `worldAtSample`（或 `worldTarget`）。注意：若 `worldTarget === worldAtSample` 且 `Math.abs(finishedWall - worldAtSample) <= tolerance`，则 `{ logical: worldAtSample, mono: finishedMono, wall: finishedWall }` 是已经证明对应同一时刻的基准！
     - `WORLD_ONLY` → `commitCandidate(final)` → `concludeAdsOnRecovery` → `upgradeSaveConfiguration` 依次完成后（期间若未再次 `HIDE` 且 `platformVisible === true`）：
       - **禁止调用无参 `resetWorldAnchor()`（即禁止把 `final.cursorMs` 绑到后置 `mono`）**。
       - 如果 `adBasis` 合法有效：直接以 **`adBasis` 原点（`mono = finishedMono, logical = worldAtSample`）** 建立唯一 `PROVEN_FOREGROUND`（`active` + 新 `anchors` 世代），或以 `(nowMono, nowWall)` 沿 `adBasis` 投影得 `projectedLogical`。**不再要求 `projectedLogical >= state.cursorMs`**：若 `projectedLogical < C`，按 AHEAD_GAP 记录 `δ = C - projectedLogical`（PF-4），业务不被回退、广告仍取 `L`；若 `projectedLogical ≥ C` 则为常规落后。
       - **注意细节**：沿 `adBasis` 投影得 `(projectedLogical, nowMono, nowWall)` 与直接把 `active` 设为 `{ logical: projectedLogical, mono: nowMono, wall: nowWall }` 是**同一条直线**（因为 `projectedLogical + (futureMono - nowMono) === adBasis.logical + (nowMono - adBasis.mono) + (futureMono - nowMono)`）！R4 之所以错，是因为 L1516 把 `AdTimeEvidence` 设在了 `projectedLogical` 处，而 L1515 却把 `anchorLogicalMs` 设在了滞后的 `final.cursorMs` 处！在方案 B 中，统一协调器只有这**一个** `(projectedLogical, nowMono)`，因此 **0ms 失步**！
   - **自定义端口 `HIDE` 失败后 `SHOW`（`DP-A3`）** & **`BACKGROUND + !offline` 返回 `RUNNING`**：
     - 在 `showTask` 与 `restoreForeground` 中，**禁止先调用 `resetWorldAnchor()` 绑定滞后 `state.cursorMs`**。
     - 统一调用协调器的 `resume(...)`：
       - 若从 `suspended`（`PROVEN_FOREGROUND` 挂起基座）成功投影：协调器进入 `PROVEN_FOREGROUND`，唯一的 `(logical, mono)` 原点即 `{ logical: projectedLogical, mono, wall }`。**不再要求 `projectedLogical >= C`**：`projectedLogical < C` 按 AHEAD_GAP 记录 `δ`；`projectedLogical ≥ C` 为常规落后。下一次 `dispatch` / `BEGIN_AD` / `tick` 沿此坐标推进，广告不会被 65s 滞后错杀。
       - 若无 `suspended` 或投影失败（冷加载自定义端口、`mono` 回退或时钟漂移）：协调器保持/进入 `UNPROVEN_CURSOR_ONLY`（`worldFallback = { logical: C, mono }`），`active = undefined`；此时 **R4 公开行为保持不变**：`BEGIN_AD` 仍成功并进入 `SHOWING`，回调固定 `AD_TIME_UNVERIFIED`，`completedAt` 不存在，不消耗配额（守住 `r4-time-evidence.test.ts:358-381`）。

### 3.3 防护边界：`C` 与 `L(m)` 的判断顺序（A2 统一）

统一判断顺序（**不是**按 `δ` 数值分档）：

1. 先判定 PF 可采纳：`m ≥ m0`、样本为安全整数、`H - w ≤ tol`、`|(m-m0)-(w-w0)| ≤ tol`。
   - 不可采纳 → 广告证据进入 `UNPROVEN_CURSOR_ONLY`；**业务推进仍按 BE-009 原门禁**，不因广告墙钟交叉校验失败额外阻断。
2. PF 可采纳时计算 `δ = C - L(m)` 并记录 `e0 = L0 - w0`（`δ ≤ 2·tol - e0` 只是关系，不是合法性阈值）。
   - `δ ≤ 0`：常规落后，`target = L(m)`。
   - `δ > 0`：AHEAD_GAP。业务 `target = C`；广告仍取 `L`；`createdAt = L(m_b) ≤ C`。
3. 广告合法性只要求：`createdAt = L`、`expiresAt = createdAt + requestTimeoutMs`、接收映射 = `L`、超时仲裁 = `L`（UNPROVEN 用 R4 的 `C > expiresAt`）。
4. 只有 PF-1/PF-2 失败、安全整数越界、配置缺失才降级；**不因 `δ` 大、不因 `e0` 非零而降级**。

**关于 `e0` 与累计**：`resume/project` 不把 `wall` 重写为 `logical`，`e0_new = e0_prev + [(m-m0)-(w-w0)]`，单步 `|Δe0| ≤ tol`；正式存档每次 SHOW 由 `adBasis`（`|e0|≤tol`）或精确 `C==w`（`e0=0`）重锚，因此不跨正式恢复世代累计。自定义端口多次 `project` 可累计；累计到 PF-1 不成立即降级，不使用不可证明的 `e0`。**不声称固定全局上界**，也不为此扩大 `clockToleranceMs`。

**禁止**：把 `active.logical` 或 `createdAt` 篡改为 `C`、把 `completedAt` 夹取到 `expiresAt`、放大 `tol`、用 `max` 掩盖坐标问题。`DP-A2-AUDIT04` 的 `lag=65100ms` 是旧 `resetWorldAnchor` 把 `C` 与 `L` 拆成两轨的实际后果。

### 3.4 `adoptLoaded()` 的同身份 vs 换代处理（A2 确认，修复 `R5-AUDIT-03`）

- 同身份（`epoch + generation` 一致）：**不得**调用 `resetWorldAnchor()` 重置统一基座；保留 `mode/active/anchors/suspended/away`。若 `m < active.mono` 则按 §3.3 第 3 档降级。`DP-A2-AUDIT03`（自定义端口同进程 `recoverSave`，`lag=66100ms`）证明 R4 的 L557 无条件重置是真实缺陷。
- 跨身份/冷加载：`clear()` → `UNPROVEN_CURSOR_ONLY`。

### 3.5 新增：恢复矩阵与广告事务交接

- `R5-DESIGN-02` 的完整模式转换见 `LIFECYCLE_TRANSITION_DESIGN.md` §6。
- `R5-DESIGN-04` 的广告物理事务阶段见 `DESIGN_REVIEW_RESPONSE.md` §5：**事务开始前可暂停；一旦开始（`advanceConfirmedTo`/`COMPLETED`），在同一 FIFO 任务内连续完成 `COMPLETED→REWARDED`（两次独立物理提交，不是单一原子事务）**；不接受 A1 的"延期 COMPLETED"路径。
- `F07-03` 的恢复期仲裁见 `R5_B_DESIGN_BASELINE.md` §6.4：PF 期广告在 PF 未重建时只用 `adClockNow` 证据链，禁止用超前 `C` 判过期。
- `F07-04` 的两类门禁见 `TIME_COORDINATE_PROOF.md` PF-1a/1b：BE-009 `CLOCK_ERROR` 原样保留；广告证据门禁失败只降级广告。

### 3.5 禁止清单核查（§8 必核）

方案 B **完全不依赖**以下任何被禁止手段：
1. 不修改广告有效期 `requestTimeoutMs`；
2. 不重开或顺延广告计时窗口（`createdAt` 仍锁定在 `BEGIN_AD` 真实逻辑时刻，`expiresAt = createdAt + requestTimeoutMs`）；
3. 不使用队列处理时刻替代接收时刻（`registerAdResult` 瞬间固定不可变映射）；
4. 不将 `completedAt` 夹取至有效期；
5. 不将历史 `cursorMs` 无条件绑定至当前采样（`UNPROVEN_CURSOR_ONLY` 严禁升级为 `PROVEN_FOREGROUND`）；
6. 不将未验证墙钟直接视为可信业务时间（`PROVEN_FOREGROUND` 前台增量仅用单调增量 + 容差墙钟防漂移校验）；
7. 不拒绝恢复期间合法回调（保留 `registerAdResult` 与 `adResultTask` 恢复续算）；
8. 不扩大 `clockToleranceMs` 掩盖时间偏差；
9. 不修改 BE-009 三槽持久化协议或 `SaveEnvelope`；
10. 不修改冻结的离线收益、经济公式或奖励裁剪规则。
